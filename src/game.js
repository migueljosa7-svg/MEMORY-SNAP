import * as THREE from 'three';

/*
 * src/game.js - MEMORY SNAP
 * Escena 3D con Three.js, punteros/raycasting, mano articulada y sistema de niveles/daño
 */

const GAME = {
  scene: null,
  camera: null,
  renderer: null,
  raycaster: null,
  pointer: null,
  canvas: document.getElementById('game-canvas'),
  cards: [],
  cardMeshes: [],
  flipped: [],
  matched: 0,
  moves: 0,
  handDamage: 0,
  levelIndex: 0,
  levelConfig: null,
  onLevelComplete: null,
  shaking: false,
  handShaking: false,
  gamePaused: false,
  levelStarted: false,
  animRunning: false,
  off: { x: 0, y: 0 },
  particleMeshes: [],
  handGroup: null,
  fingerMeshes: [],
  thumbMesh: null,
  palmMesh: null,
  wristMesh: null,
  shadowPlane: null,
  clock: new THREE.Clock(),
  colors: [
    { bg: 0xffffff, accent: 0x3498db },
    { bg: 0xfef9e7, accent: 0xe67e22 },
    { bg: 0xeafaf1, accent: 0x27ae60 },
    { bg: 0xfdedec, accent: 0xe74c3c },
    { bg: 0xf4ecf7, accent: 0x8e44ad }
  ],
  levels: window.LEVELS || [
    { rows: 2, cols: 3, total: 6, pairs: 3, previewMs: 1200, maxHandDamage: 3 },
    { rows: 3, cols: 4, total: 12, pairs: 6, previewMs: 1500, maxHandDamage: 4 },
    { rows: 4, cols: 4, total: 16, pairs: 8, previewMs: 1800, maxHandDamage: 4 },
    { rows: 4, cols: 5, total: 20, pairs: 10, previewMs: 2000, maxHandDamage: 5 }
  ]
};

let eventsBound = false;

function getCanvasSize() {
  const canvas = GAME.canvas;
  const width = Math.max(1, canvas.clientWidth || canvas.width || window.innerWidth);
  const height = Math.max(1, canvas.clientHeight || canvas.height || window.innerHeight);
  return { width, height };
}

function resizeCanvas() {
  const { width, height } = getCanvasSize();
  if (GAME.camera) {
    GAME.camera.aspect = width / height;
    GAME.camera.updateProjectionMatrix();
  }
  if (GAME.renderer) {
    GAME.renderer.setSize(width, height, false);
  }
  if (GAME.cardMeshes && GAME.cardMeshes.length > 0) {
    positionCards();
  }
}

function initThree() {
  const canvas = GAME.canvas;
  if (!canvas) return;

  const { width, height } = getCanvasSize();

  GAME.scene = new THREE.Scene();
  GAME.scene.background = new THREE.Color(0xf5f0e8);
  GAME.scene.fog = new THREE.Fog(0xf5f0e8, 8, 26);

  GAME.camera = new THREE.PerspectiveCamera(45, width / height, 0.1, 100);
  GAME.camera.position.set(0, 2.5, 9.5);
  GAME.camera.lookAt(0, 0, 0);

  if (!GAME.renderer) {
    GAME.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
    GAME.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    GAME.renderer.shadowMap.enabled = true;
    GAME.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  }
  GAME.renderer.setSize(width, height, false);

  GAME.raycaster = new THREE.Raycaster();
  GAME.pointer = new THREE.Vector2();

  const ambientLight = new THREE.AmbientLight(0xffffff, 0.7);
  GAME.scene.add(ambientLight);

  const dirLight = new THREE.DirectionalLight(0xffffff, 0.9);
  dirLight.position.set(4, 9, 6);
  dirLight.castShadow = true;
  dirLight.shadow.mapSize.width = 1024;
  dirLight.shadow.mapSize.height = 1024;
  dirLight.shadow.camera.near = 0.5;
  dirLight.shadow.camera.far = 25;
  GAME.scene.add(dirLight);

  const fillLight = new THREE.DirectionalLight(0x6c8cff, 0.35);
  fillLight.position.set(-4, 4, -4);
  GAME.scene.add(fillLight);

  const shadowGeo = new THREE.PlaneGeometry(30, 30);
  const shadowMat = new THREE.ShadowMaterial({ color: 0x000000, opacity: 0.18, transparent: true });
  GAME.shadowPlane = new THREE.Mesh(shadowGeo, shadowMat);
  GAME.shadowPlane.rotation.x = -Math.PI / 2;
  GAME.shadowPlane.position.y = -3.2;
  GAME.shadowPlane.receiveShadow = true;
  GAME.scene.add(GAME.shadowPlane);

  canvas.addEventListener('webglcontextlost', (e) => {
    e.preventDefault();
  });
  canvas.addEventListener('webglcontextrestored', () => {
    initThree();
    createHand();
    restartGame();
  });
}

function getActiveLevel() {
  return GAME.levelConfig || GAME.levels[GAME.levelIndex] || GAME.levels[0];
}

function getPE(e) {
  const src = e.touches && e.touches.length > 0 ? e.touches[0] : e;
  const rect = GAME.canvas.getBoundingClientRect();
  const w = Math.max(1, rect.width);
  const h = Math.max(1, rect.height);
  return {
    x: ((src.clientX - rect.left) / w) * 2 - 1,
    y: -((src.clientY - rect.top) / h) * 2 + 1
  };
}

function genCards() {
  const l = getActiveLevel();
  const pairs = l.pairs;
  GAME.cards = [];
  GAME.flipped = [];
  GAME.matched = 0;

  for (let i = 0; i < pairs; i++) {
    const base = {
      type: i % 5,
      colorIdx: i % GAME.colors.length,
      matched: false,
      faceUp: false
    };
    GAME.cards.push({ ...base });
    GAME.cards.push({ ...base });
  }

  for (let i = GAME.cards.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [GAME.cards[i], GAME.cards[j]] = [GAME.cards[j], GAME.cards[i]];
  }
}

function createSymbolMesh(type, accentColor) {
  const mat = new THREE.MeshStandardMaterial({
    color: type === 4 ? 0xe74c3c : accentColor,
    roughness: 0.35,
    metalness: 0.15
  });

  let geo;
  switch (type) {
    case 0:
      geo = new THREE.CylinderGeometry(0.24, 0.24, 0.05, 24);
      geo.rotateX(Math.PI / 2);
      break;
    case 1:
      geo = new THREE.BoxGeometry(0.42, 0.42, 0.05);
      break;
    case 2:
      geo = new THREE.ConeGeometry(0.28, 0.46, 3);
      break;
    case 3:
      geo = new THREE.OctahedronGeometry(0.26, 0);
      break;
    default:
      geo = new THREE.TorusGeometry(0.2, 0.07, 12, 24);
      break;
  }

  const mesh = new THREE.Mesh(geo, mat);
  mesh.position.z = 0.075;
  return mesh;
}

function createCardMesh(card, index) {
  const palette = GAME.colors[(card.colorIdx ?? 0) % GAME.colors.length];
  const width = 1.25;
  const height = 1.65;
  const group = new THREE.Group();

  // Cara frontal (visible cuando rotation.y === 0)
  const faceGeo = new THREE.BoxGeometry(width, height, 0.09);
  const faceMat = new THREE.MeshStandardMaterial({
    color: palette.bg,
    roughness: 0.35,
    metalness: 0.08
  });
  const faceMesh = new THREE.Mesh(faceGeo, faceMat);
  faceMesh.castShadow = true;
  faceMesh.receiveShadow = true;
  group.add(faceMesh);

  // Marco / acento en cara frontal
  const borderGeo = new THREE.BoxGeometry(width + 0.05, height + 0.05, 0.04);
  const borderMat = new THREE.MeshStandardMaterial({
    color: palette.accent,
    emissive: palette.accent,
    emissiveIntensity: 0.2,
    roughness: 0.3
  });
  const borderMesh = new THREE.Mesh(borderGeo, borderMat);
  borderMesh.position.z = -0.02;
  group.add(borderMesh);

  // Símbolo central en cara frontal
  const symMesh = createSymbolMesh(card.type, palette.accent);
  group.add(symMesh);

  // Cara trasera (visible cuando rotation.y === Math.PI)
  const backGeo = new THREE.BoxGeometry(width, height, 0.03);
  const backMat = new THREE.MeshStandardMaterial({
    color: 0x2c3e50,
    roughness: 0.45,
    metalness: 0.1
  });
  const backMesh = new THREE.Mesh(backGeo, backMat);
  backMesh.position.z = -0.055;
  backMesh.rotation.y = Math.PI;
  group.add(backMesh);

  group.userData = { card, index };
  return group;
}

function createCardMeshes() {
  if (!GAME.scene) return;
  GAME.cardMeshes.forEach((m) => GAME.scene.remove(m));
  GAME.cardMeshes = [];

  GAME.cards.forEach((card, i) => {
    const mesh = createCardMesh(card, i);
    GAME.scene.add(mesh);
    GAME.cardMeshes.push(mesh);
  });
}

function positionCards() {
  const l = getActiveLevel();
  const cols = l.cols || 3;
  const rows = l.rows || 2;
  const stepX = 1.55;
  const stepY = 1.95;
  const totalWidth = (cols - 1) * stepX;
  const totalHeight = (rows - 1) * stepY;

  GAME.cardMeshes.forEach((mesh, i) => {
    const col = i % cols;
    const row = Math.floor(i / cols);
    const x = -totalWidth / 2 + col * stepX;
    const y = totalHeight / 2 - row * stepY;
    const card = GAME.cards[i];

    mesh.visible = !(card && card.matched);
    mesh.position.set(x, y, 0);
    mesh.rotation.set(0, card && card.faceUp ? 0 : Math.PI, 0);
    mesh.scale.set(1, 1, 1);
  });
}

function showPreview() {
  const l = getActiveLevel();
  GAME.levelStarted = false;
  GAME.cards.forEach((c, i) => {
    if (!c.matched) {
      c.faceUp = true;
      if (GAME.cardMeshes[i]) GAME.cardMeshes[i].rotation.y = 0;
    }
  });

  setTimeout(() => {
    GAME.cards.forEach((c, i) => {
      if (!c.matched) {
        c.faceUp = false;
        if (GAME.cardMeshes[i]) GAME.cardMeshes[i].rotation.y = Math.PI;
      }
    });
    GAME.levelStarted = true;
  }, l.previewMs || 1200);
}

function createFinger(parent, name, color, length, offsetX, offsetY, isThumb = false) {
  const group = new THREE.Group();
  group.name = name;
  group.userData = { isFinger: true };

  const segCount = isThumb ? 2 : 3;
  const segLen = length / segCount;

  for (let i = 0; i < segCount; i++) {
    const segGeo = new THREE.BoxGeometry(0.18, segLen * 0.92, 0.18);
    const segMat = new THREE.MeshStandardMaterial({ color, roughness: 0.4, metalness: 0.1 });
    const seg = new THREE.Mesh(segGeo, segMat);
    seg.castShadow = true;
    seg.receiveShadow = true;
    seg.position.y = (i + 0.5) * segLen;
    seg.userData = { isFingerSegment: true };
    group.add(seg);

    if (i === segCount - 1) {
      const nailGeo = new THREE.BoxGeometry(0.13, 0.08, 0.03);
      const nailMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.2, metalness: 0.1 });
      const nail = new THREE.Mesh(nailGeo, nailMat);
      nail.position.set(0, (i + 0.85) * segLen, 0.095);
      nail.userData = { isNail: true };
      group.add(nail);
    }

    if (i < segCount - 1) {
      const jointGeo = new THREE.SphereGeometry(0.1, 10, 10);
      const jointMat = new THREE.MeshStandardMaterial({ color: 0xd8b494, roughness: 0.45 });
      const joint = new THREE.Mesh(jointGeo, jointMat);
      joint.position.y = (i + 1) * segLen;
      joint.userData = { isJoint: true };
      group.add(joint);
    }
  }

  group.position.set(offsetX, offsetY, 0.05);
  if (isThumb) group.rotation.z = Math.PI / 4;
  parent.add(group);
  return group;
}

function createHand() {
  if (!GAME.scene) return;
  if (GAME.handGroup) {
    GAME.scene.remove(GAME.handGroup);
  }

  GAME.fingerMeshes = [];
  GAME.handGroup = new THREE.Group();
  GAME.handGroup.position.set(0, -1.8, 1.4);
  GAME.handGroup.scale.set(0.75, 0.75, 0.75);
  GAME.scene.add(GAME.handGroup);

  const skinColor = 0xe0c0a0;

  // Muñeca
  const wristGeo = new THREE.BoxGeometry(0.65, 0.75, 0.35);
  const wristMat = new THREE.MeshStandardMaterial({ color: skinColor, roughness: 0.5 });
  GAME.wristMesh = new THREE.Mesh(wristGeo, wristMat);
  GAME.wristMesh.castShadow = true;
  GAME.wristMesh.position.set(0, -0.75, 0);
  GAME.handGroup.add(GAME.wristMesh);

  // Palma
  const palmGeo = new THREE.BoxGeometry(0.86, 0.85, 0.28);
  const palmMat = new THREE.MeshStandardMaterial({ color: skinColor, roughness: 0.5 });
  GAME.palmMesh = new THREE.Mesh(palmGeo, palmMat);
  GAME.palmMesh.castShadow = true;
  GAME.palmMesh.position.set(0, 0, 0);
  GAME.handGroup.add(GAME.palmMesh);

  // Pulgar
  GAME.thumbMesh = createFinger(GAME.handGroup, 'thumb', skinColor, 0.65, -0.48, -0.05, true);
  GAME.fingerMeshes.push(GAME.thumbMesh);

  // 4 dedos
  const fingerSpacing = 0.22;
  const startX = -0.33;
  for (let i = 0; i < 4; i++) {
    const finger = createFinger(
      GAME.handGroup,
      `finger_${i}`,
      skinColor,
      0.85,
      startX + i * fingerSpacing,
      0.42,
      false
    );
    GAME.fingerMeshes.push(finger);
  }
}

function setGroupColor(group, hexColor) {
  if (!group) return;
  group.traverse((child) => {
    if (child.isMesh && child.material && child.material.color) {
      if (!(child.userData && child.userData.isNail)) {
        child.material.color.setHex(hexColor);
      }
    }
  });
}

function updateHandDamage() {
  const dmg = GAME.handDamage;
  const bodyColor = dmg >= 5 ? 0x3a1a1a : dmg >= 3 ? 0x7f0000 : 0xe0c0a0;

  if (GAME.wristMesh && GAME.wristMesh.material) GAME.wristMesh.material.color.setHex(bodyColor);
  if (GAME.palmMesh && GAME.palmMesh.material) GAME.palmMesh.material.color.setHex(bodyColor);

  GAME.fingerMeshes.forEach((fingerGroup, idx) => {
    if (!fingerGroup) return;
    fingerGroup.visible = dmg < 5 + idx ? dmg < 5 : false;
    if (dmg >= 5) {
      fingerGroup.visible = false;
      return;
    }
    fingerGroup.visible = true;
    setGroupColor(fingerGroup, bodyColor);

    fingerGroup.traverse((child) => {
      if (child.isMesh && child.userData && child.userData.isNail && child.material) {
        if (dmg >= idx + 1) {
          child.material.color.setHex(0xff0000);
          child.scale.set(0.5, 0.5, 1);
        } else {
          child.material.color.setHex(0xffffff);
          child.scale.set(1, 1, 1);
        }
      }
    });
  });
}

function flipCard(card) {
  if (!card || card.matched || card.faceUp || GAME.flipped.length >= 2 || GAME.gamePaused) return;
  card.faceUp = true;
  GAME.flipped.push(card);

  const idx = GAME.cards.indexOf(card);
  if (GAME.cardMeshes[idx]) {
    GAME.cardMeshes[idx].rotation.y = 0;
  }

  playSound('fl');
  updateHUD();

  if (GAME.flipped.length === 2) {
    checkMatch();
  }
}

function checkMatch() {
  const [c1, c2] = GAME.flipped;
  if (!c1 || !c2) {
    GAME.flipped = [];
    return;
  }

  GAME.moves++;
  const idx1 = GAME.cards.indexOf(c1);
  const idx2 = GAME.cards.indexOf(c2);

  if (c1.type === c2.type && c1.colorIdx === c2.colorIdx) {
    c1.matched = true;
    c2.matched = true;
    if (GAME.cardMeshes[idx1]) GAME.cardMeshes[idx1].visible = false;
    if (GAME.cardMeshes[idx2]) GAME.cardMeshes[idx2].visible = false;
    GAME.matched++;
    GAME.flipped = [];
    updateHUD();
    playSound('mt');
    checkLC();
  } else {
    updateHUD();
    takeDamage();
    setTimeout(() => {
      if (!c1.matched) {
        c1.faceUp = false;
        if (GAME.cardMeshes[idx1]) GAME.cardMeshes[idx1].rotation.y = Math.PI;
      }
      if (!c2.matched) {
        c2.faceUp = false;
        if (GAME.cardMeshes[idx2]) GAME.cardMeshes[idx2].rotation.y = Math.PI;
      }
      GAME.flipped = [];
      updateHUD();
    }, 1000);
  }
}

function checkLC() {
  const l = getActiveLevel();
  const remaining = GAME.cards.filter((c) => !c.matched).length;
  if (remaining === 0 && GAME.matched >= l.pairs) {
    GAME.gamePaused = true;
    playSound('win');
    shakeS(1.2);
    setTimeout(() => {
      if (typeof GAME.onLevelComplete === 'function') {
        GAME.onLevelComplete();
      } else if (GAME.levelIndex + 1 < GAME.levels.length) {
        GAME.levelIndex++;
        restartGame();
      } else {
        gameOver(true);
      }
    }, 1500);
  }
}

function takeDamage() {
  GAME.handDamage++;
  updateHUD();
  GAME.handShaking = true;
  setTimeout(() => {
    GAME.handShaking = false;
  }, 500);
  updateHandDamage();
  const maxDmg = getActiveLevel()?.maxHandDamage ?? 5;
  if (GAME.handDamage >= maxDmg) gameOver(false);
}

function actHM() {
  document.body.setAttribute('data-theme', 'hardcore');
  const indicator = document.getElementById('theme-indicator');
  if (indicator) indicator.textContent = 'Tema: Hardcore';
  playSound('sc');
  shakeS(2.0);
  spPart3D(50, 'hc');
  GAME.handDamage = getActiveLevel()?.maxHandDamage ?? 5;
  updateHandDamage();
  updateHUD();
}

function gameOver(won) {
  GAME.gamePaused = true;
  if (won) {
    playSound('win');
    shakeS(1.5);
    setTimeout(() => {
      if (confirm('¡Has completado todos los niveles! ¿Reiniciar?')) {
        GAME.levelIndex = 0;
        restartGame();
      }
    }, 1200);
  } else {
    actHM();
    setTimeout(() => {
      if (confirm('Fase fallida. ¿Reiniciar?')) restartGame();
    }, 1800);
  }
}

function restartGame() {
  document.body.setAttribute('data-theme', 'calm');
  const indicator = document.getElementById('theme-indicator');
  if (indicator) indicator.textContent = 'Tema: Calm';

  GAME.handDamage = 0;
  GAME.handShaking = false;
  GAME.shaking = false;
  GAME.gamePaused = false;
  GAME.moves = 0;
  GAME.flipped = [];
  GAME.off = { x: 0, y: 0 };

  genCards();
  createCardMeshes();
  positionCards();
  showPreview();
  updateHandDamage();
  updateHUD();
  startA();
}

function shakeS(intensity = 1) {
  const c = GAME.canvas;
  if (!c) return;
  const duration = 1400;
  const start = performance.now();
  GAME.shaking = true;

  const step = () => {
    const elapsed = performance.now() - start;
    const p = Math.min(elapsed / duration, 1);
    const ease = 1 - Math.pow(1 - p, 3);
    const x = (Math.random() - 0.5) * 20 * intensity * (1 - ease);
    const y = (Math.random() - 0.5) * 20 * intensity * (1 - ease);
    c.style.transform = `translate(${x}px, ${y}px)`;
    if (p < 1) {
      requestAnimationFrame(step);
    } else {
      c.style.transform = '';
      GAME.shaking = false;
    }
  };
  requestAnimationFrame(step);
}

function spPart3D(count, type) {
  if (!GAME.scene) return;
  const cols = type === 'hc' ? [0xff00ff, 0xff1744] : [0xf1c40f, 0xffd700];
  for (let i = 0; i < count; i++) {
    const geometry = new THREE.SphereGeometry(0.08, 6, 6);
    const material = new THREE.MeshBasicMaterial({ color: cols[Math.floor(Math.random() * cols.length)] });
    const particle = new THREE.Mesh(geometry, material);
    particle.position.set((Math.random() - 0.5) * 6, 2.5, (Math.random() - 0.5) * 4);
    particle.userData = {
      vx: (Math.random() - 0.5) * 0.08,
      vy: -0.04 - Math.random() * 0.03,
      vz: (Math.random() - 0.5) * 0.08,
      life: 1,
      decay: Math.random() * 0.015 + 0.01
    };
    GAME.scene.add(particle);
    GAME.particleMeshes.push(particle);
  }
}

function playSound(type) {
  if (!window.soundEngine) return;
  if (type === 'fl' && typeof soundEngine.flip === 'function') soundEngine.flip();
  else if (type === 'mt' && typeof soundEngine.match === 'function') soundEngine.match();
  else if (type === 'sc' && typeof soundEngine.snapCut === 'function') soundEngine.snapCut();
  else if (type === 'win' && typeof soundEngine.win === 'function') soundEngine.win();
}

function updateHUD() {
  const l = getActiveLevel();
  const lvlEl = document.getElementById('level');
  const cardsEl = document.getElementById('cards-count');
  const movesEl = document.getElementById('moves');
  const handEl = document.getElementById('hand-phase');
  if (lvlEl) lvlEl.textContent = GAME.levelIndex + 1;
  if (cardsEl) cardsEl.textContent = l.total || GAME.cards.length;
  if (movesEl) movesEl.textContent = GAME.moves;
  if (handEl) handEl.textContent = GAME.handDamage;
}

function updateHandPositionFromPointer() {
  if (!GAME.handGroup || !GAME.pointer) return;
  const targetX = GAME.pointer.x * 3.5;
  const targetY = -1.6 + GAME.pointer.y * 2.0;
  const shakeOffsetX = GAME.handShaking ? (Math.random() - 0.5) * 0.25 : 0;
  const shakeOffsetY = GAME.handShaking ? (Math.random() - 0.5) * 0.25 : 0;

  GAME.handGroup.position.x += (targetX + shakeOffsetX - GAME.handGroup.position.x) * 0.25;
  GAME.handGroup.position.y += (targetY + shakeOffsetY - GAME.handGroup.position.y) * 0.25;
}

function startA() {
  if (GAME.animRunning) return;
  GAME.animRunning = true;

  function frame() {
    updateHandPositionFromPointer();

    if (GAME.particleMeshes.length > 0) {
      GAME.particleMeshes = GAME.particleMeshes.filter((p) => {
        p.userData.life -= p.userData.decay;
        p.position.x += p.userData.vx;
        p.position.y += p.userData.vy;
        p.position.z += p.userData.vz;
        if (p.userData.life <= 0) {
          GAME.scene.remove(p);
          return false;
        }
        return true;
      });
    }

    if (GAME.renderer && GAME.scene && GAME.camera) {
      GAME.renderer.render(GAME.scene, GAME.camera);
    }

    requestAnimationFrame(frame);
  }

  requestAnimationFrame(frame);
}

function bindEvents() {
  if (eventsBound || !GAME.canvas) return;
  eventsBound = true;

  GAME.canvas.addEventListener('pointermove', (e) => {
    const pt = getPE(e);
    if (GAME.pointer) GAME.pointer.set(pt.x, pt.y);
  });

  GAME.canvas.addEventListener('pointerdown', (e) => {
    const pt = getPE(e);
    if (GAME.pointer) GAME.pointer.set(pt.x, pt.y);

    if (!GAME.levelStarted || GAME.gamePaused || GAME.flipped.length >= 2) return;
    if (!GAME.raycaster || !GAME.camera || !GAME.pointer) return;

    GAME.raycaster.setFromCamera(GAME.pointer, GAME.camera);
    const intersects = GAME.raycaster.intersectObjects(GAME.cardMeshes, true);
    if (intersects.length > 0) {
      let current = intersects[0].object;
      while (current && (!current.userData || current.userData.index === undefined)) {
        current = current.parent;
      }
      if (current && current.userData && current.userData.index !== undefined) {
        flipCard(GAME.cards[current.userData.index]);
      }
    }
  });

  GAME.canvas.addEventListener('touchmove', (e) => e.preventDefault(), { passive: false });
  window.addEventListener('resize', resizeCanvas);
}

export function initGame(levelConfig, onLevelComplete) {
  if (levelConfig) {
    GAME.levelConfig = levelConfig;
    const foundIdx = GAME.levels.indexOf(levelConfig);
    if (foundIdx !== -1) GAME.levelIndex = foundIdx;
  }
  if (typeof onLevelComplete === 'function') {
    GAME.onLevelComplete = onLevelComplete;
  }

  initThree();
  createHand();
  bindEvents();
  resizeCanvas();
  restartGame();

  return {
    takeDamage,
    restart: restartGame,
    getState: () => GAME
  };
}