import * as THREE from 'three';
import { genCards, createCardMeshes, positionCards, showPreview, flipCard, updateCardsAnimation } from './cards.js';
import { createHand, updateHandDamage, updateHandAnimation } from './hand.js';
/*
 * src/game.js - MEMORY SNAP
 * Escena 3D con mesa PBR, animaciones interpoladas a 60 FPS, mano articulada,
 * partículas con gravedad/rebote y modo Hardcore (CUT)
 */

const TABLE_SURFACE_Y = -1.75;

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
  handPokeTimer: 0,
  cameraShake: 0,
  isHardcore: false,
  hoveredIndex: -1,
  gamePaused: false,
  levelStarted: false,
  animRunning: false,
  particleMeshes: [],
  stageGroup: null,
  tableTopMesh: null,
  tableTrimMesh: null,
  cutFlashMesh: null,
  cutFlashOpacity: 0,
  handGroup: null,
  fingerMeshes: [],
  thumbMesh: null,
  palmMesh: null,
  wristMesh: null,
  ambientLight: null,
  keyLight: null,
  rimLight: null,
  hcLight: null,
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
    positionCards(true);
  }
}

function createStagePBR() {
  if (!GAME.scene) return;
  if (GAME.stageGroup) {
    GAME.scene.remove(GAME.stageGroup);
  }

  GAME.stageGroup = new THREE.Group();

  // Superficie principal de mesa PBR
  const topGeo = new THREE.BoxGeometry(16, 0.5, 11);
  const topMat = new THREE.MeshStandardMaterial({
    color: 0x3b2f2f,
    roughness: 0.62,
    metalness: 0.12
  });
  GAME.tableTopMesh = new THREE.Mesh(topGeo, topMat);
  GAME.tableTopMesh.position.set(0, TABLE_SURFACE_Y - 0.25, 0);
  GAME.tableTopMesh.receiveShadow = true;
  GAME.stageGroup.add(GAME.tableTopMesh);

  // Marco / moldura de la mesa
  const trimGeo = new THREE.BoxGeometry(16.35, 0.14, 11.35);
  const trimMat = new THREE.MeshStandardMaterial({
    color: 0x1e293b,
    roughness: 0.35,
    metalness: 0.65
  });
  GAME.tableTrimMesh = new THREE.Mesh(trimGeo, trimMat);
  GAME.tableTrimMesh.position.set(0, TABLE_SURFACE_Y - 0.45, 0);
  GAME.tableTrimMesh.receiveShadow = true;
  GAME.stageGroup.add(GAME.tableTrimMesh);

  // Pilares ambientales de fondo
  const pillarGeo = new THREE.BoxGeometry(0.65, 8.5, 0.65);
  const pillarMat = new THREE.MeshStandardMaterial({
    color: 0x262d36,
    roughness: 0.5,
    metalness: 0.4
  });
  const pillarCoords = [
    [-7.4, 2.2, -4.8],
    [7.4, 2.2, -4.8],
    [-7.4, 2.2, 4.2],
    [7.4, 2.2, 4.2]
  ];
  pillarCoords.forEach(([px, py, pz]) => {
    const pillar = new THREE.Mesh(pillarGeo, pillarMat);
    pillar.position.set(px, py, pz);
    pillar.castShadow = true;
    pillar.receiveShadow = true;
    GAME.stageGroup.add(pillar);
  });

  // Plano de flash dramático para CUT / Hardcore
  const flashGeo = new THREE.PlaneGeometry(36, 24);
  const flashMat = new THREE.MeshBasicMaterial({
    color: 0xff004c,
    transparent: true,
    opacity: 0,
    depthWrite: false
  });
  GAME.cutFlashMesh = new THREE.Mesh(flashGeo, flashMat);
  GAME.cutFlashMesh.position.set(0, 1.5, 3.5);
  GAME.stageGroup.add(GAME.cutFlashMesh);

  GAME.scene.add(GAME.stageGroup);
}

function applyAtmosphere(hardcore, immediate = false) {
  if (!GAME.scene) return;
  const targetBg = new THREE.Color(hardcore ? 0x12030b : 0xede6d8);
  const targetFog = new THREE.Color(hardcore ? 0x1a0410 : 0xede6d8);

  if (immediate || !GAME.scene.background) {
    GAME.scene.background = targetBg.clone();
  } else {
    GAME.scene.background.lerp(targetBg, 0.08);
  }

  if (!GAME.scene.fog) {
    GAME.scene.fog = new THREE.Fog(targetFog.getHex(), 9, 28);
  } else if (immediate) {
    GAME.scene.fog.color.copy(targetFog);
  } else {
    GAME.scene.fog.color.lerp(targetFog, 0.08);
  }

  if (GAME.ambientLight) {
    const targetAmb = hardcore ? 0.45 : 0.72;
    GAME.ambientLight.intensity += (targetAmb - GAME.ambientLight.intensity) * (immediate ? 1 : 0.12);
    GAME.ambientLight.color.lerp(new THREE.Color(hardcore ? 0xff4d79 : 0xffffff), immediate ? 1 : 0.12);
  }

  if (GAME.keyLight) {
    const targetKey = hardcore ? 1.25 : 0.95;
    GAME.keyLight.intensity += (targetKey - GAME.keyLight.intensity) * (immediate ? 1 : 0.12);
    GAME.keyLight.color.lerp(new THREE.Color(hardcore ? 0xff1e56 : 0xfff8eb), immediate ? 1 : 0.12);
  }

  if (GAME.hcLight) {
    const targetHc = hardcore ? 3.2 : 0.0;
    GAME.hcLight.intensity += (targetHc - GAME.hcLight.intensity) * (immediate ? 1 : 0.15);
  }

  if (GAME.tableTopMesh && GAME.tableTopMesh.material) {
    GAME.tableTopMesh.material.color.lerp(
      new THREE.Color(hardcore ? 0x240914 : 0x3b2f2f),
      immediate ? 1 : 0.1
    );
  }

  if (GAME.tableTrimMesh && GAME.tableTrimMesh.material) {
    GAME.tableTrimMesh.material.color.lerp(
      new THREE.Color(hardcore ? 0xff0055 : 0x1e293b),
      immediate ? 1 : 0.1
    );
  }
}

function initThree() {
  const canvas = GAME.canvas;
  if (!canvas) return;

  const { width, height } = getCanvasSize();

  GAME.scene = new THREE.Scene();
  GAME.camera = new THREE.PerspectiveCamera(45, width / height, 0.1, 100);
  GAME.camera.position.set(0, 2.3, 9.8);
  GAME.camera.lookAt(0, -0.3, 0);

  if (!GAME.renderer) {
    GAME.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
    GAME.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    GAME.renderer.shadowMap.enabled = true;
    GAME.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    GAME.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    GAME.renderer.toneMappingExposure = 1.08;
  }
  GAME.renderer.setSize(width, height, false);

  GAME.raycaster = new THREE.Raycaster();
  GAME.pointer = new THREE.Vector2();

  GAME.ambientLight = new THREE.AmbientLight(0xffffff, 0.72);
  GAME.scene.add(GAME.ambientLight);

  GAME.keyLight = new THREE.DirectionalLight(0xfff8eb, 0.95);
  GAME.keyLight.position.set(4.5, 9.5, 6);
  GAME.keyLight.castShadow = true;
  GAME.keyLight.shadow.mapSize.width = 1024;
  GAME.keyLight.shadow.mapSize.height = 1024;
  GAME.keyLight.shadow.camera.near = 0.5;
  GAME.keyLight.shadow.camera.far = 25;
  GAME.scene.add(GAME.keyLight);

  GAME.rimLight = new THREE.DirectionalLight(0x6c8cff, 0.35);
  GAME.rimLight.position.set(-5, 4, -4);
  GAME.scene.add(GAME.rimLight);

  GAME.hcLight = new THREE.PointLight(0xff0055, 0, 18);
  GAME.hcLight.position.set(0, 2.2, 2.5);
  GAME.scene.add(GAME.hcLight);

  createStagePBR();
  applyAtmosphere(GAME.isHardcore, true);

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
    roughness: 0.3,
    metalness: 0.25
  });

  let geo;
  switch (type) {
    case 0:
      geo = new THREE.CylinderGeometry(0.24, 0.24, 0.06, 24);
      geo.rotateX(Math.PI / 2);
      break;
    case 1:
      geo = new THREE.BoxGeometry(0.42, 0.42, 0.06);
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
  mesh.position.z = 0.08;
  mesh.castShadow = true;
  return mesh;
}

function createCardMesh(card, index) {
  const palette = GAME.colors[(card.colorIdx ?? 0) % GAME.colors.length];
  const width = 1.22;
  const height = 1.62;
  const group = new THREE.Group();

  const faceGeo = new THREE.BoxGeometry(width, height, 0.09);
  const faceMat = new THREE.MeshStandardMaterial({
    color: palette.bg,
    roughness: 0.32,
    metalness: 0.12
  });
  const faceMesh = new THREE.Mesh(faceGeo, faceMat);
  faceMesh.castShadow = true;
  faceMesh.receiveShadow = true;
  group.add(faceMesh);

  const borderGeo = new THREE.BoxGeometry(width + 0.06, height + 0.06, 0.045);
  const borderMat = new THREE.MeshStandardMaterial({
    color: palette.accent,
    emissive: palette.accent,
    emissiveIntensity: 0.22,
    roughness: 0.28,
    metalness: 0.25
  });
  const borderMesh = new THREE.Mesh(borderGeo, borderMat);
  borderMesh.position.z = -0.02;
  group.add(borderMesh);

  const symMesh = createSymbolMesh(card.type, palette.accent);
  group.add(symMesh);

  const backGeo = new THREE.BoxGeometry(width, height, 0.035);
  const backMat = new THREE.MeshStandardMaterial({
    color: 0x263544,
    roughness: 0.42,
    metalness: 0.2
  });
  const backMesh = new THREE.Mesh(backGeo, backMat);
  backMesh.position.z = -0.055;
  backMesh.rotation.y = Math.PI;
  backMesh.castShadow = true;
  group.add(backMesh);

  group.userData = {
    card,
    index,
    basePos: new THREE.Vector3(),
    targetRotY: Math.PI,
    targetScale: 1
  };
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

function positionCards(snapImmediate = true) {
  const l = getActiveLevel();
  const cols = l.cols || 3;
  const rows = l.rows || 2;
  const stepX = 1.52;
  const stepY = 1.86;
  const totalWidth = (cols - 1) * stepX;
  const totalHeight = (rows - 1) * stepY;

  GAME.cardMeshes.forEach((mesh, i) => {
    const col = i % cols;
    const row = Math.floor(i / cols);
    const x = -totalWidth / 2 + col * stepX;
    const y = 0.25 + totalHeight / 2 - row * stepY;
    const card = GAME.cards[i];

    mesh.userData.basePos.set(x, y, 0);
    mesh.userData.targetRotY = card && card.faceUp ? 0 : Math.PI;
    mesh.userData.targetScale = card && card.matched ? 0.001 : 1;

    if (snapImmediate) {
      mesh.visible = !(card && card.matched);
      mesh.position.set(x, y, 0);
      mesh.rotation.set(0, mesh.userData.targetRotY, 0);
      mesh.scale.setScalar(mesh.userData.targetScale);
    }
  });
}

function showPreview() {
  const l = getActiveLevel();
  GAME.levelStarted = false;
  GAME.cards.forEach((c, i) => {
    if (!c.matched) {
      c.faceUp = true;
      if (GAME.cardMeshes[i]) {
        GAME.cardMeshes[i].userData.targetRotY = 0;
        GAME.cardMeshes[i].rotation.y = 0;
      }
    }
  });

  setTimeout(() => {
    GAME.cards.forEach((c, i) => {
      if (!c.matched) {
        c.faceUp = false;
        if (GAME.cardMeshes[i]) {
          GAME.cardMeshes[i].userData.targetRotY = Math.PI;
        }
      }
    });
    GAME.levelStarted = true;
  }, l.previewMs || 1200);
}

function createFinger(parent, name, color, length, offsetX, offsetY, isThumb = false) {
  const group = new THREE.Group();
  group.name = name;
  group.userData = { isFinger: true, baseRotZ: isThumb ? Math.PI / 4 : 0 };

  const segCount = isThumb ? 2 : 3;
  const segLen = length / segCount;

  for (let i = 0; i < segCount; i++) {
    const segGeo = new THREE.BoxGeometry(0.18, segLen * 0.9, 0.18);
    const segMat = new THREE.MeshStandardMaterial({ color, roughness: 0.38, metalness: 0.12 });
    const seg = new THREE.Mesh(segGeo, segMat);
    seg.castShadow = true;
    seg.receiveShadow = true;
    seg.position.y = (i + 0.5) * segLen;
    seg.userData = { isFingerSegment: true };
    group.add(seg);

    if (i === segCount - 1) {
      const nailGeo = new THREE.BoxGeometry(0.13, 0.08, 0.03);
      const nailMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.2, metalness: 0.15 });
      const nail = new THREE.Mesh(nailGeo, nailMat);
      nail.position.set(0, (i + 0.85) * segLen, 0.095);
      nail.userData = { isNail: true };
      group.add(nail);
    }

    if (i < segCount - 1) {
      const jointGeo = new THREE.SphereGeometry(0.105, 12, 12);
      const jointMat = new THREE.MeshStandardMaterial({ color: 0xd8b494, roughness: 0.42 });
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
  GAME.handGroup.position.set(0, -1.35, 1.8);
  GAME.handGroup.scale.set(0.76, 0.76, 0.76);
  GAME.scene.add(GAME.handGroup);

  const skinColor = 0xe0c0a0;

  const wristGeo = new THREE.BoxGeometry(0.65, 0.75, 0.35);
  const wristMat = new THREE.MeshStandardMaterial({ color: skinColor, roughness: 0.45 });
  GAME.wristMesh = new THREE.Mesh(wristGeo, wristMat);
  GAME.wristMesh.castShadow = true;
  GAME.wristMesh.position.set(0, -0.75, 0);
  GAME.handGroup.add(GAME.wristMesh);

  const palmGeo = new THREE.BoxGeometry(0.86, 0.85, 0.28);
  const palmMat = new THREE.MeshStandardMaterial({ color: skinColor, roughness: 0.45 });
  GAME.palmMesh = new THREE.Mesh(palmGeo, palmMat);
  GAME.palmMesh.castShadow = true;
  GAME.palmMesh.position.set(0, 0, 0);
  GAME.handGroup.add(GAME.palmMesh);

  GAME.thumbMesh = createFinger(GAME.handGroup, 'thumb', skinColor, 0.65, -0.48, -0.05, true);
  GAME.fingerMeshes.push(GAME.thumbMesh);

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
  GAME.handPokeTimer = 0.22;

  const idx = GAME.cards.indexOf(card);
  if (GAME.cardMeshes[idx]) {
    GAME.cardMeshes[idx].userData.targetRotY = 0;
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
    if (GAME.cardMeshes[idx1]) GAME.cardMeshes[idx1].userData.targetScale = 0.001;
    if (GAME.cardMeshes[idx2]) GAME.cardMeshes[idx2].userData.targetScale = 0.001;
    spPart3D(24, 'match');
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
        if (GAME.cardMeshes[idx1]) GAME.cardMeshes[idx1].userData.targetRotY = Math.PI;
      }
      if (!c2.matched) {
        c2.faceUp = false;
        if (GAME.cardMeshes[idx2]) GAME.cardMeshes[idx2].userData.targetRotY = Math.PI;
      }
      GAME.flipped = [];
      updateHUD();
    }, 950);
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
  GAME.cameraShake = Math.max(GAME.cameraShake, 0.35);
  if (window.soundEngine && typeof window.soundEngine.damage === 'function') {
    window.soundEngine.damage();
  }
  setTimeout(() => {
    GAME.handShaking = false;
  }, 450);
  updateHandDamage();
  const maxDmg = getActiveLevel()?.maxHandDamage ?? 5;
  if (GAME.handDamage >= maxDmg) gameOver(false);
}

function actHM() {
  GAME.isHardcore = true;
  GAME.cutFlashOpacity = 0.55;
  GAME.cameraShake = Math.max(GAME.cameraShake, 0.75);
  document.body.setAttribute('data-theme', 'hardcore');
  const indicator = document.getElementById('theme-indicator');
  if (indicator) indicator.textContent = 'Tema: Hardcore';
  playSound('sc');
  shakeS(2.0);
  spPart3D(90, 'hc');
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
  GAME.isHardcore = false;
  GAME.cutFlashOpacity = 0;
  document.body.setAttribute('data-theme', 'calm');
  const indicator = document.getElementById('theme-indicator');
  if (indicator) indicator.textContent = 'Tema: Calm';

  GAME.handDamage = 0;
  GAME.handShaking = false;
  GAME.handPokeTimer = 0;
  GAME.shaking = false;
  GAME.cameraShake = 0;
  GAME.hoveredIndex = -1;
  GAME.gamePaused = false;
  GAME.moves = 0;
  GAME.flipped = [];

  genCards();
  createCardMeshes();
  positionCards(true);
  showPreview();
  updateHandDamage();
  updateHUD();
}

function shakeS(intensity = 1) {
  const c = GAME.canvas;
  if (!c) return;
  const duration = 1200;
  const start = performance.now();
  GAME.shaking = true;

  const step = () => {
    const elapsed = performance.now() - start;
    const p = Math.min(elapsed / duration, 1);
    const ease = 1 - Math.pow(1 - p, 3);
    const x = (Math.random() - 0.5) * 18 * intensity * (1 - ease);
    const y = (Math.random() - 0.5) * 18 * intensity * (1 - ease);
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
  const cols = type === 'hc' ? [0xff0055, 0xff4d94, 0x9d00ff] : [0xf1c40f, 0x2ecc71, 0x3498db];

  for (let i = 0; i < count; i++) {
    const geometry = new THREE.OctahedronGeometry(type === 'hc' ? 0.11 : 0.08, 0);
    const material = new THREE.MeshStandardMaterial({
      color: cols[Math.floor(Math.random() * cols.length)],
      emissive: type === 'hc' ? 0x660022 : 0x222200,
      roughness: 0.3,
      metalness: 0.4,
      transparent: true,
      opacity: 1
    });
    const particle = new THREE.Mesh(geometry, material);
    particle.castShadow = true;
    particle.position.set(
      (Math.random() - 0.5) * 6.5,
      1.8 + Math.random() * 2.5,
      (Math.random() - 0.5) * 4.5
    );
    particle.userData = {
      vx: (Math.random() - 0.5) * 6.5,
      vy: 1.5 + Math.random() * 3.5,
      vz: (Math.random() - 0.5) * 5.5,
      rx: (Math.random() - 0.5) * 8,
      ry: (Math.random() - 0.5) * 8,
      life: 1,
      decay: Math.random() * 0.45 + 0.35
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

function updateHover() {
  if (!GAME.raycaster || !GAME.camera || !GAME.pointer || GAME.cardMeshes.length === 0) {
    GAME.hoveredIndex = -1;
    return;
  }
  GAME.raycaster.setFromCamera(GAME.pointer, GAME.camera);
  const intersects = GAME.raycaster.intersectObjects(GAME.cardMeshes, true);
  if (intersects.length > 0) {
    let current = intersects[0].object;
    while (current && (!current.userData || current.userData.index === undefined)) {
      current = current.parent;
    }
    if (current && current.userData && current.userData.index !== undefined) {
      const card = GAME.cards[current.userData.index];
      GAME.hoveredIndex = card && !card.matched ? current.userData.index : -1;
      return;
    }
  }
  GAME.hoveredIndex = -1;
}

function updateCardsAnimation(dt, elapsed) {
  const lerpFactor = Math.min(1, dt * 11);

  GAME.cardMeshes.forEach((mesh, i) => {
    const card = GAME.cards[i];
    if (!card) return;

    const base = mesh.userData.basePos;
    const isHovered = GAME.hoveredIndex === i && GAME.levelStarted && !GAME.gamePaused && !card.matched;
    const liftZ = isHovered ? 0.35 : card.faceUp ? 0.14 : 0;
    const bobY = !card.matched ? Math.sin(elapsed * 2.2 + i * 0.65) * 0.03 : 0;

    mesh.position.x += (base.x - mesh.position.x) * lerpFactor;
    mesh.position.y += (base.y + bobY - mesh.position.y) * lerpFactor;
    mesh.position.z += (liftZ - mesh.position.z) * lerpFactor;

    const targetRotY = card.faceUp ? 0 : Math.PI;
    mesh.rotation.y += (targetRotY - mesh.rotation.y) * lerpFactor;

    const targetTiltX = isHovered ? -0.08 : 0;
    mesh.rotation.x += (targetTiltX - mesh.rotation.x) * lerpFactor;

    const targetScale = card.matched ? 0.001 : isHovered ? 1.06 : 1;
    const nextScale = mesh.scale.x + (targetScale - mesh.scale.x) * lerpFactor;
    mesh.scale.setScalar(nextScale);

    if (card.matched && nextScale <= 0.03) {
      mesh.visible = false;
    }
  });
}

function updateHandAnimation(dt, elapsed) {
  if (!GAME.handGroup) return;

  if (GAME.handPokeTimer > 0) {
    GAME.handPokeTimer = Math.max(0, GAME.handPokeTimer - dt);
  }

  const px = GAME.pointer ? GAME.pointer.x : 0;
  const py = GAME.pointer ? GAME.pointer.y : 0;
  const pokeBoost = GAME.handPokeTimer > 0 ? Math.sin((GAME.handPokeTimer / 0.22) * Math.PI) * 0.45 : 0;

  const targetX = px * 3.8 + (GAME.handShaking ? (Math.random() - 0.5) * 0.35 : 0);
  const targetY = -1.25 + py * 1.45 + Math.sin(elapsed * 3.4) * 0.05;
  const targetZ = 1.85 - pokeBoost;

  const follow = Math.min(1, dt * 14);
  GAME.handGroup.position.x += (targetX - GAME.handGroup.position.x) * follow;
  GAME.handGroup.position.y += (targetY - GAME.handGroup.position.y) * follow;
  GAME.handGroup.position.z += (targetZ - GAME.handGroup.position.z) * follow;

  GAME.handGroup.rotation.z += (-px * 0.24 - GAME.handGroup.rotation.z) * follow;
  GAME.handGroup.rotation.x += (-0.28 - pokeBoost * 0.35 - GAME.handGroup.rotation.x) * follow;

  GAME.fingerMeshes.forEach((finger, idx) => {
    if (!finger || !finger.visible) return;
    const baseZ = finger.userData && finger.userData.baseRotZ ? finger.userData.baseRotZ : 0;
    const wave = Math.sin(elapsed * 4.5 + idx * 0.7) * 0.06;
    const flex = idx === 1 && GAME.handPokeTimer > 0 ? -0.35 : 0;
    finger.rotation.z = baseZ + wave + flex;
  });
}

function updateParticlesAnimation(dt) {
  if (!GAME.scene || GAME.particleMeshes.length === 0) return;
  const gravity = -11.5;
  const floorY = TABLE_SURFACE_Y + 0.08;

  GAME.particleMeshes = GAME.particleMeshes.filter((p) => {
    const d = p.userData;
    d.life -= d.decay * dt;
    d.vy += gravity * dt;

    p.position.x += d.vx * dt;
    p.position.y += d.vy * dt;
    p.position.z += d.vz * dt;

    p.rotation.x += d.rx * dt;
    p.rotation.y += d.ry * dt;

    if (p.position.y <= floorY) {
      p.position.y = floorY;
      d.vy = Math.abs(d.vy) * 0.48;
      d.vx *= 0.82;
      d.vz *= 0.82;
    }

    if (p.material) {
      p.material.opacity = Math.max(0, d.life);
    }
    p.scale.setScalar(Math.max(0.01, d.life));

    if (d.life <= 0) {
      GAME.scene.remove(p);
      if (p.geometry) p.geometry.dispose();
      if (p.material) p.material.dispose();
      return false;
    }
    return true;
  });
}

function updateCameraAndFlash(dt, elapsed) {
  if (!GAME.camera) return;

  const px = GAME.pointer ? GAME.pointer.x : 0;
  const py = GAME.pointer ? GAME.pointer.y : 0;

  let shakeX = 0;
  let shakeY = 0;
  if (GAME.cameraShake > 0) {
    GAME.cameraShake = Math.max(0, GAME.cameraShake - dt * 1.6);
    shakeX = (Math.random() - 0.5) * GAME.cameraShake;
    shakeY = (Math.random() - 0.5) * GAME.cameraShake;
  }

  const desiredX = px * 0.65 + shakeX;
  const desiredY = (GAME.isHardcore ? 2.75 : 2.3) + py * 0.4 + Math.cos(elapsed * 1.4) * 0.04 + shakeY;
  const desiredZ = GAME.isHardcore ? 9.1 : 9.8;

  const camLerp = Math.min(1, dt * 6);
  GAME.camera.position.x += (desiredX - GAME.camera.position.x) * camLerp;
  GAME.camera.position.y += (desiredY - GAME.camera.position.y) * camLerp;
  GAME.camera.position.z += (desiredZ - GAME.camera.position.z) * camLerp;
  GAME.camera.lookAt(0, -0.35, 0);

  if (GAME.cutFlashMesh && GAME.cutFlashMesh.material) {
    GAME.cutFlashOpacity = Math.max(0, GAME.cutFlashOpacity - dt * 1.8);
    GAME.cutFlashMesh.material.opacity = GAME.cutFlashOpacity;
  }

  applyAtmosphere(GAME.isHardcore, false);
}

function startA() {
  if (GAME.animRunning) return;
  GAME.animRunning = true;
  GAME.clock.start();

  function frame() {
    const dt = Math.min(0.05, GAME.clock.getDelta());
    const elapsed = GAME.clock.elapsedTime;

    updateHover();
    updateCardsAnimation(dt, elapsed);
    updateHandAnimation(dt, elapsed);
    updateParticlesAnimation(dt);
    updateCameraAndFlash(dt, elapsed);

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
    if (window.soundEngine && typeof window.soundEngine.unlock === 'function') {
      window.soundEngine.unlock();
    }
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
  startA();

  return {
    takeDamage,
    triggerCut: actHM,
    restart: restartGame,
    getState: () => GAME
  };
}