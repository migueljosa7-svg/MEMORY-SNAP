import * as THREE from "three";
/*
 * src/game.js - MEMORY SNAP
 * Bucle Canvas + punteros + hand cursor + sistema de niveles/daño
 */

const GAME = {
  scene: null,
  camera: null,
  renderer: null,
  raycaster: null,
  pointer: new THREE.Vector2(),
  canvas: document.getElementById('game-canvas'),
  cards: [],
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
  pos: null,
  off: { x: 0, y: 0 },
  particles: [],
  particleMeshes: [],
  handGroup: null,
  fingerMeshes: [],
  thumbMesh: null,
  palmMesh: null,
  wristMesh: null,
  shadowPlane: null,
  clock: new THREE.Clock(),
  colors: [
    { bg: '#ffffff', accent: '#3498db' },
    { bg: '#fef9e7', accent: '#e67e22' },
    { bg: '#eafaf1', accent: '#27ae60' },
    { bg: '#fdedec', accent: '#e74c3c' },
    { bg: '#f4ecf7', accent: '#8e44ad' }
  ]
};

GAME.colors = [
  { bg: 0xffffff, accent: 0x3498db },
  { bg: 0xfef9e7, accent: 0xe67e22 },
  { bg: 0xeafaf1, accent: 0x27ae60 },
  { bg: 0xfdedec, accent: 0xe74c3c },
  { bg: 0xf4ecf7, accent: 0x8e44ad }
];

GAME.exp = {
  happy: { e: false, s: true },
  shocked: { e: true, s: false }
};
GAME.levels = window.LEVELS || [
  { rows: 2, cols: 3, total: 6, pairs: 3, previewMs: 1200, maxHandDamage: 3 },
  { rows: 3, cols: 4, total: 12, pairs: 6, previewMs: 1500, maxHandDamage: 4 },
  { rows: 4, cols: 4, total: 16, pairs: 8, previewMs: 1800, maxHandDamage: 4 },
  { rows: 4, cols: 5, total: 20, pairs: 10, previewMs: 2000, maxHandDamage: 5 }
];

function initThree() {
  const canvas = GAME.canvas;
  GAME.scene = new THREE.Scene();
  GAME.scene.background = new THREE.Color(0xf5f0e8);
  GAME.scene.fog = new THREE.Fog(0xf5f0e8, 2, 15);
  GAME.camera = new THREE.PerspectiveCamera(45, canvas.clientWidth / canvas.clientHeight, 0.1, 100);
  GAME.camera.position.set(0, 3, 8);
  GAME.camera.lookAt(0, 0, 0);
  GAME.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
  GAME.renderer.setSize(canvas.clientWidth, canvas.clientHeight);
  GAME.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  GAME.renderer.shadowMap.enabled = true;
  GAME.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  GAME.raycaster = new THREE.Raycaster();
  GAME.pointer = new THREE.Vector2();
  const ambientLight = new THREE.AmbientLight(0xffffff, 0.6);
  GAME.scene.add(ambientLight);
  const dirLight = new THREE.DirectionalLight(0xffffff, 0.8);
  dirLight.position.set(5, 10, 5);
  dirLight.castShadow = true;
  dirLight.shadow.mapSize.width = 1024;
  dirLight.shadow.mapSize.height = 1024;
  dirLight.shadow.camera.near = 0.5;
  dirLight.shadow.camera.far = 20;
  GAME.scene.add(dirLight);
  const fillLight = new THREE.DirectionalLight(0x4040ff, 0.3);
  fillLight.position.set(-5, 5, -5);
  GAME.scene.add(fillLight);
  const shadowGeo = new THREE.PlaneGeometry(20, 20);
  const shadowMat = new THREE.ShadowMaterial({ color: 0x000000, opacity: 0.2, transparent: true });
  GAME.shadowPlane = new THREE.Mesh(shadowGeo, shadowMat);
  GAME.shadowPlane.rotation.x = -Math.PI / 2;
  GAME.shadowPlane.position.y = -2.5;
  GAME.shadowPlane.receiveShadow = true;
  GAME.scene.add(GAME.shadowPlane);
  canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); });
  canvas.addEventListener('webglcontextrestored', () => { initThree(); initGame(); });
}

function getActiveLevel() {
  return GAME.levelConfig || GAME.levels[GAME.levelIndex] || GAME.levels[0];
}

function getPE(e) {
  const src = e.touches && e.touches.length > 0 ? e.touches[0] : e;
  const rect = GAME.canvas.getBoundingClientRect();
  return {
    x: ((src.clientX - rect.left) / rect.width) * 2 - 1,
    y: -((src.clientY - rect.top) / rect.height) * 2 + 1
  };
}

function getGridMetrics() {
  const l = getActiveLevel();
  const marginX = 20;
  const marginY = 20;
  const gap = 8;
  const aw = GAME.canvas.width - marginX * 2;
  const ah = GAME.canvas.height - marginY * 2;

  const cw = Math.floor(aw / l.cols - gap);
  const ch = Math.floor(ah / l.rows - gap);
  const cardSize = Math.min(cw, ch);

  const totalGridWidth = cardSize * l.cols + gap * (l.cols + 1);
  const totalGridHeight = cardSize * l.rows + gap * (l.rows + 1);
  const startX = marginX + (aw - totalGridWidth) / 2;
  const startY = marginY + (ah - totalGridHeight) / 2;
  return { l, cardSize, gap, startX, startY };




}


function getCardRect(c) {
  const idx = GAME.cards.indexOf(c);
  const { l, cardSize, gap, startX, startY } = getGridMetrics();
  const col = idx % l.cols;
  const row = Math.floor(idx / l.cols);
  return {
    x: startX + col * (cardSize + gap),
    y: startY + row * (cardSize + gap),
    w: cardSize,
    h: cardSize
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
      expr: 'happy',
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

function createCardMesh(card, index) {
  const l = getActiveLevel();
  const size = 1.4;
  const group = new THREE.Group();

  // Cara frontal (volteada)
  const faceGeo = new THREE.BoxGeometry(size, size * 1.4, 0.1);
  const faceMat = new THREE.MeshStandardMaterial({ color: GAME.colors[card.colorIdx].bg, roughness: 0.3, metalness: 0.1 });
  const faceMesh = new THREE.Mesh(faceGeo, faceMat);
  faceMesh.castShadow = true;
  faceMesh.receiveShadow = true;
  group.add(faceMesh);

  // Cara trasera
  const backGeo = new THREE.BoxGeometry(size, size * 1.4, 0.1);
  const backMat = new THREE.MeshStandardMaterial({ color: 0x3498db, roughness: 0.4, metalness: 0.1 });
  const backMesh = new THREE.Mesh(backGeo, backMat);
  backMesh.castShadow = true;
  backMesh.receiveShadow = true;
  backMesh.rotation.y = Math.PI;
  group.add(backMesh);

  // Borde brillante
  const edgeGeo = new THREE.BoxGeometry(size + 0.05, size * 1.4 + 0.05, 0.15);
  const edgeMat = new THREE.MeshStandardMaterial({ color: GAME.colors[card.colorIdx].accent, emissive: GAME.colors[card.colorIdx].accent, emissiveIntensity: 0.3 });
  const edgeMesh = new THREE.Mesh(edgeGeo, edgeMat);
  edgeMesh.position.z = 0.075;
  group.add(edgeMesh);

  // Símbolo en la cara
  const symGeo = new THREE.BoxGeometry(size * 0.4, size * 0.4, 0.02);
  const symMat = new THREE.MeshStandardMaterial({ color: GAME.colors[card.colorIdx].accent });
  const symMesh = new THREE.Mesh(symGeo, symMat);
  symMesh.position.z = 0.06;
  group.add(symMesh);

  group.userData = { card, index, faceUp: false };
  return group;
}

function createCardMeshes() {
  GAME.cardMeshes.forEach(m => GAME.scene.remove(m));
  GAME.cardMeshes = [];
  GAME.cards.forEach((card, i) => {
    const mesh = createCardMesh(card, i);
    GAME.scene.add(mesh);
    GAME.cardMeshes.push(mesh);
  });
}

function positionCards() {
  const l = getActiveLevel();
  const cardSize = 1.5;
  const gap = 0.2;
  const totalWidth = cardSize * l.cols + gap * (l.cols - 1);
  const totalHeight = cardSize * 1.4 * l.rows + gap * (l.rows - 1);
  const startX = -totalWidth / 2 + cardSize / 2;
  const startY = totalHeight / 2 - cardSize * 0.7;

  GAME.cardMeshes.forEach((mesh, i) => {
    const col = i % l.cols;
    const row = Math.floor(i / l.cols);
    const x = startX + col * (cardSize + gap);
    const y = startY - row * (cardSize * 1.4 + gap);
    mesh.position.set(x, y, 0);
    mesh.rotation.set(0, 0, 0);
    mesh.scale.set(1, 1, 1);
  });
}

function showPreview() {
  const l = getActiveLevel();
  GAME.levelStarted = false;
  GAME.cards.forEach((c, i) => {
    if (!c.matched) {
      c.faceUp = true;
      GAME.cardMeshes[i].rotation.y = Math.PI;
    }
  });
  setTimeout(() => {
    GAME.cards.forEach((c, i) => {
      if (!c.matched) {
        c.faceUp = false;
        GAME.cardMeshes[i].rotation.y = 0;
      }
    });
    GAME.levelStarted = true;
  }, l.previewMs || 1200);
}

function createFinger(parent, name, color, length, offsetX, offsetY, isThumb = false) {
  const group = new THREE.Group();
  group.name = name;

  const segCount = isThumb ? 2 : 3;
  const segLen = length / segCount;

  for (let i = 0; i < segCount; i++) {
    const segGeo = new THREE.BoxGeometry(0.18, segLen, 0.18);
    const segMat = new THREE.MeshStandardMaterial({ color, roughness: 0.4, metalness: 0.1 });
    const seg = new THREE.Mesh(segGeo, segMat);
    seg.castShadow = true;
    seg.receiveShadow = true;
    seg.position.y = -(i + 0.5) * segLen;
    seg.position.z = 0.05;
    group.add(seg);

    // Uña en el último segmento
    if (i === segCount - 1) {
      const nailGeo = new THREE.BoxGeometry(0.14, 0.06, 0.02);
      const nailMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.2, metalness: 0.1 });
      const nail = new THREE.Mesh(nailGeo, nailMat);
      nail.position.set(0, -segLen * 0.9, 0.11);
      group.add(nail);
      group.userData = { ...(group.userData || {}), nail };
    }

    if (i < segCount - 1) {
      const jointGeo = new THREE.SphereGeometry(0.1, 8, 8);
      const jointMat = new THREE.MeshStandardMaterial({ color: 0xe0e0e0 });
      const joint = new THREE.Mesh(jointGeo, jointMat);
      joint.position.y = -i * segLen;
      group.add(joint);
    }
  }

  group.position.set(offsetX, offsetY, 0);
  if (isThumb) group.rotation.z = Math.PI / 6;
  parent.add(group);
  return group;
}

function createHand() {
  GAME.handGroup = new THREE.Group();
  GAME.handGroup.position.set(0, -1, 0);
  GAME.scene.add(GAME.handGroup);

  // Muñeca
  const wristGeo = new THREE.BoxGeometry(0.6, 0.8, 0.4);
  const wristMat = new THREE.MeshStandardMaterial({ color: 0xe0c0a0, roughness: 0.5 });
  GAME.wristMesh = new THREE.Mesh(wristGeo, wristMat);
  GAME.wristMesh.castShadow = true;
  GAME.wristMesh.receiveShadow = true;
  GAME.wristMesh.position.y = -0.5;
  GAME.handGroup.add(GAME.wristMesh);

  // Palma
  const palmGeo = new THREE.BoxGeometry(0.8, 1, 0.3);
  const palmMat = new THREE.MeshStandardMaterial({ color: 0xe0c0a0, roughness: 0.5 });
  GAME.palmMesh = new THREE.Mesh(palmGeo, palmMat);
  GAME.palmMesh.castShadow = true;
  GAME.palmMesh.receiveShadow = true;
  GAME.palmMesh.position.y = 0.3;
  GAME.handGroup.add(GAME.palmMesh);

  // Pulgar
  GAME.thumbMesh = createFinger(GAME.handGroup, 'thumb', 0xe0c0a0, 0.7, -0.4, 0.1, true);
  GAME.fingerMeshes.push(GAME.thumbMesh);

  // Cuatro dedos principales
  const fingerLength = 0.9;
  const fingerSpacing = 0.22;
  const startX = -0.33;
  for (let i = 0; i < 4; i++) {
    const finger = createFinger(GAME.handGroup, `finger${i}`, 0xe0c0a0, fingerLength, startX + i * fingerSpacing, 0.4, false);
    GAME.fingerMeshes.push(finger);
  }
}

function updateHandDamage() {
  const dmg = GAME.handDamage;
  GAME.fingerMeshes.forEach((finger, i) => {
    const nail = finger.userData.nail;
    if (!nail) return;

    if (dmg >= 5) {
      finger.visible = false;
    } else if (dmg === i + 1 || dmg === i + 2) {
      nail.material.color.set(0xff0000);
      nail.scale.set(0.3, 0.3, 1);
      nail.position.z = 0.15;
    } else {
      nail.material.color.set(0xffffff);
      nail.scale.set(1, 1, 1);
      nail.position.z = 0.11;
    }
  });

  if (dmg >= 5) {
    GAME.thumbMesh.visible = false;
    GAME.wristMesh.material.color.set(0x3a1a1a);
    GAME.palmMesh.material.color.set(0x3a1a1a);
    GAME.fingerMeshes.forEach(f => f.material.color.set(0x3a1a1a));
  } else if (dmg >= 3) {
    GAME.wristMesh.material.color.set(0x7f0000);
    GAME.palmMesh.material.color.set(0x7f0000);
  } else if (dmg >= 1) {
    GAME.wristMesh.material.color.set(0xf0c0a0);
    GAME.palmMesh.material.color.set(0xf0c0a0);
  }
}

function flipCard(card) {
  if (!card || card.matched || card.faceUp || GAME.flipped.length >= 2 || GAME.gamePaused) return;
  card.faceUp = true;
  GAME.flipped.push(card);
  const idx = GAME.cards.indexOf(card);
  if (GAME.cardMeshes[idx]) {
    GAME.cardMeshes[idx].rotation.y = Math.PI;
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
        if (GAME.cardMeshes[idx1]) GAME.cardMeshes[idx1].rotation.y = 0;
      }
      if (!c2.matched) {
        c2.faceUp = false;
        if (GAME.cardMeshes[idx2]) GAME.cardMeshes[idx2].rotation.y = 0;
      }
      GAME.flipped = [];
      updateHUD();
    }, 1200);
  }
}

function checkLC() {
  const l = getActiveLevel();
  const remaining = GAME.cards.filter(c => !c.matched).length;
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
  setTimeout(() => { GAME.handShaking = false; }, 500);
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
  spPart3D(GAME.canvas.width / 2, GAME.canvas.height / 2, 50, 'hc');
  GAME.cards.forEach(c => { if (!c.matched) c.expr = 'shocked'; });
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
    if (p < 1) { requestAnimationFrame(step); }
    else { c.style.transform = ''; GAME.shaking = false; }
  };
  requestAnimationFrame(step);
}

function spPart3D(x, y, count, type) {
  const cols = type === 'hc' ? [0xff00ff, 0xff69b4] : [0xf1c40f, 0xffd700];
  for (let i = 0; i < count; i++) {
    const geometry = new THREE.SphereGeometry(0.05, 4, 4);
    const material = new THREE.MeshBasicMaterial({ color: cols[Math.floor(Math.random() * cols.length)] });
    const particle = new THREE.Mesh(geometry, material);
    particle.position.set((Math.random() - 0.5) * 4, 2, (Math.random() - 0.5) * 4);
    particle.userData = {
      vx: (Math.random() - 0.5) * 0.1,
      vy: -0.05,
      vz: (Math.random() - 0.5) * 0.1,
      life: 1,
      decay: Math.random() * 0.02 + 0.01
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

function roundR(ctx, x, y, w, h, r) {
  const rad = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rad, y);
  ctx.lineTo(x + w - rad, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + rad);
  ctx.lineTo(x + w, y + h - rad);
  ctx.quadraticCurveTo(x + w, y + h, x + w - rad, y + h);
  ctx.lineTo(x + rad, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - rad);
  ctx.lineTo(x, y + rad);
  ctx.quadraticCurveTo(x, y, x + rad, y);
  ctx.closePath();
}

function dCB(ctx, x, y, cs, cw, ch) {
  ctx.fillStyle = cs.bg;
  ctx.strokeStyle = cs.accent;
  ctx.lineWidth = 2;
  roundR(ctx, x, y, cw, ch, 6);
  ctx.fill();
  ctx.stroke();

  const cx = x + cw / 2;
  const cy = y + ch / 2;
  const inner = Math.min(cw, ch) * 0.35;

  ctx.beginPath();
  ctx.moveTo(cx - inner / 2, cy - inner / 2);
  ctx.lineTo(cx + inner / 2, cy - inner / 2);
  ctx.lineTo(cx + inner / 2, cy + inner / 2);
  ctx.lineTo(cx - inner / 2, cy + inner / 2);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = cs.accent;
  const radius = Math.min(cw, ch) * 0.28;
  for (let a = 0; a < 4; a++) {
    const ang = (a * Math.PI) / 2 - Math.PI / 4;
    const px = cx + Math.cos(ang) * radius;
    const py = cy + Math.sin(ang) * radius;
    ctx.beginPath();
    ctx.arc(px, py, 4, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawEX(ctx, expr, cx, cy, w, h) {
  const es = 6;
  const mw = w * 0.6;
  const x1 = cx + 8, y1 = cy + 14;
  const x2 = cx + w - 8, y2 = cy + 14;

  if (expr && expr.e) {
    ctx.fillStyle = '#e74c3c';
    ctx.beginPath();
    ctx.arc(x1, y1, es * 1.5, 0, Math.PI * 2);
    ctx.arc(x2, y2, es * 1.5, 0, Math.PI * 2);
    ctx.fill();
  } else {
    ctx.strokeStyle = '#2c3e50';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(x1 - es / 2, y1);
    ctx.lineTo(x1 + es / 2, y1);
    ctx.moveTo(x2 - es / 2, y2);
    ctx.lineTo(x2 + es / 2, y2);
    ctx.stroke();
  }

  if (expr && expr.s) {
    ctx.fillStyle = '#2ecc71';
    ctx.beginPath();
    ctx.arc(cx + w / 2, cy + h - 8, mw / 2, 0, Math.PI);
    ctx.fill();
  } else {
    ctx.strokeStyle = '#e74c3c';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(cx + w / 2 - mw / 4, cy + h / 2);
    ctx.lineTo(cx + w / 2 + mw / 4, cy + h / 2);
    ctx.stroke();
  }
}

function drawSYM(ctx, t, cx, cy, size) {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.fillStyle = '#3498db';

  const sh = [
    () => {
      ctx.beginPath();
      ctx.arc(0, 0, size / 2, 0, Math.PI * 2);
      ctx.fill();
    },
    () => {
      ctx.fillRect(-size / 2, -size / 2, size, size);
    },
    () => {
      ctx.beginPath();
      ctx.moveTo(0, -size / 2);
      ctx.lineTo(size / 2, size / 2);
      ctx.lineTo(-size / 2, size / 2);
      ctx.closePath();
      ctx.fill();
    },
    () => {
      ctx.beginPath();
      ctx.moveTo(0, size / 2);
      ctx.lineTo(size / 4, 0);
      ctx.lineTo(-size / 4, 0);
      ctx.closePath();
      ctx.fill();
    },
    () => {
      ctx.fillStyle = '#e74c3c';
      ctx.beginPath();
      ctx.moveTo(0, -size / 2);
      ctx.bezierCurveTo(size / 2, -size / 4, size / 2, size / 4, 0, size / 2);
      ctx.bezierCurveTo(-size / 2, size / 4, -size / 2, -size / 4, 0, -size / 2);
      ctx.closePath();
      ctx.fill();
    }
  ];

  if (sh[t]) sh[t]();
  ctx.restore();
}

function drawFU(ctx, x, y, c, cs, expr, cw, ch) {
  ctx.fillStyle = cs.bg;
  ctx.strokeStyle = cs.accent;
  ctx.lineWidth = 2;
  roundR(ctx, x + 2, y + 2, cw - 4, ch - 4, 6);
  ctx.fill();
  ctx.stroke();

  ctx.shadowColor = 'rgba(0,0,0,0.3)';
  ctx.shadowBlur = 4;
  drawEX(ctx, expr, x + 5, y + 5, cw - 10, ch - 10);
  drawSYM(ctx, c.type, x + cw / 2, y + ch / 2, Math.min(cw, ch) * 0.4);
  ctx.shadowColor = 'transparent';
}

function drawC(ctx, sx = 0, sy = 0) {
  const { l, cardSize, gap, startX, startY } = getGridMetrics();

  GAME.cards.forEach((c, i) => {
    if (c.matched) return;
    const col = i % l.cols;
    const row = Math.floor(i / l.cols);
    const x = startX + col * (cardSize + gap) + sx;
    const y = startY + row * (cardSize + gap) + sy;
    const expr = GAME.exp[c.expr || 'happy'];
    const cs = GAME.colors[(c.colorIdx ?? 0) % GAME.colors.length];
    const depth = GAME.handDamage > 0 ? GAME.handDamage * 0.5 : 0;

    if (c.faceUp) {
      drawFU(ctx, x, y, c, cs, expr, cardSize, cardSize);
    } else {
      dCB(ctx, x, y, cs, cardSize, cardSize);
    }
  });
}

function drawHandCursor(ctx, sx = 0, sy = 0) {
  const p = GAME.pos;
  if (!p) return;

  const hx = p.x + sx;
  const hy = p.y + sy;
  const mx = 30, my = 30;
  const Mx = GAME.canvas.width - 220, My = GAME.canvas.height - 220;
  const fx = Math.max(mx, Math.min(Mx, hx));
  const fy = Math.max(my, Math.min(My, hy));

  const handSize = Math.max(55, 110 - GAME.handDamage * 14);
  const fade = GAME.handDamage >= 5 ? 0.35 : 1;

  let hc, nailColor, fingerDamaged = -1;

  if (GAME.handDamage >= 5) { hc = '#3a1a1a'; nailColor = '#2a0a0a'; fingerDamaged = 4; }
  else if (GAME.handDamage >= 4) { hc = '#5a0000'; nailColor = '#8b0000'; fingerDamaged = 3; }
  else if (GAME.handDamage >= 3) { hc = '#7f0000'; nailColor = '#a03030'; fingerDamaged = 2; }
  else if (GAME.handDamage === 2) { hc = '#e74c3c'; nailColor = '#c0392b'; fingerDamaged = 1; }
  else if (GAME.handDamage === 1) { hc = '#f0c0a0'; nailColor = '#e74c3c'; }
  else { hc = '#f0c0a0'; nailColor = '#fff'; }

  ctx.save();
  ctx.translate(fx, fy);
  ctx.globalAlpha = fade;

  // Sombra
  ctx.fillStyle = 'rgba(0,0,0,0.15)';
  ctx.beginPath();
  ctx.ellipse(0, handSize * 0.35, handSize * 0.55, handSize * 0.18, 0, 0, Math.PI * 2);
  ctx.fill();

  // Muñeca
  ctx.fillStyle = hc;
  ctx.strokeStyle = '#c89a70';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(-handSize * 0.35, handSize * 0.3);
  ctx.lineTo(handSize * 0.35, handSize * 0.3);
  ctx.lineTo(handSize * 0.25, handSize * 0.9);
  ctx.lineTo(-handSize * 0.25, handSize * 0.9);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Palma
  const palmW = handSize * 0.65, palmH = handSize * 0.55;
  ctx.beginPath();
  ctx.moveTo(-palmW * 0.5, handSize * 0.15);
  ctx.lineTo(palmW * 0.5, handSize * 0.15);
  ctx.bezierCurveTo(palmW * 0.7, handSize * 0.2, palmW * 0.7, -palmH * 0.3, palmW * 0.55, -palmH * 0.4);
  ctx.bezierCurveTo(palmW * 0.3, -palmH * 0.6, -palmW * 0.3, -palmH * 0.6, -palmW * 0.55, -palmH * 0.4);
  ctx.bezierCurveTo(-palmW * 0.7, -palmH * 0.3, -palmW * 0.7, handSize * 0.2, -palmW * 0.5, handSize * 0.15);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Líneas de palma
  ctx.strokeStyle = 'rgba(160,100,70,0.5)';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(-palmW * 0.3, handSize * 0.05);
  ctx.lineTo(palmW * 0.3, handSize * 0.05);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(0, handSize * 0.15);
  ctx.lineTo(0, -palmH * 0.35);
  ctx.stroke();

  // Dedo pulgar
  const thumbX = -palmW * 0.4;
  drawFingerHC(ctx, thumbX, -palmH * 0.1, handSize * 0.35, handSize * 0.12, hc, nailColor, GAME.handDamage >= 1 ? 1 : 0, GAME.handDamage === 1, true);

  // Cuatro dedos principales
  const fingerCount = Math.max(1, 5 - GAME.handDamage);
  const fingerSpacing = palmW * 0.65 / (fingerCount + 1);
  const fingerWidth = handSize * 0.09;
  const fingerLength = handSize * 0.5;
  const startX = -palmW * 0.35;

  for (let i = 0; i < fingerCount; i++) {
    const fx_pos = startX + i * fingerSpacing;
    const dmg = fingerDamaged === i ? GAME.handDamage : (GAME.handDamage > i ? GAME.handDamage : 0);
    drawFingerHC(ctx, fx_pos, -palmH * 0.35, fingerLength, fingerWidth, hc, nailColor, dmg, GAME.handDamage === i + 1, false);
  }

  // Partículas si daño máximo
  if (GAME.handDamage >= 5) {
    ctx.fillStyle = '#e74c3c';
    const t = performance.now() / 1000;
    for (let i = 0; i < 4; i++) {
      const px = (Math.random() - 0.5) * handSize;
      const py = handSize * 0.4 + Math.sin(t + i) * 3;
      ctx.beginPath();
      ctx.arc(px, py, 2 + Math.random() * 3, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  ctx.restore();
}

// Función auxiliar para dibujar un dedo con uña y articulaciones
function drawFingerHC(ctx, x, y, length, width, skinColor, nailColor, damageLevel, nailMissing = false, isThumb = false) {
  ctx.save();
  ctx.translate(x, y);

  let fingerColor = skinColor;
  if (damageLevel >= 5) fingerColor = '#3a1a1a';
  else if (damageLevel >= 4) fingerColor = '#5a0000';
  else if (damageLevel >= 3) fingerColor = '#7f0000';
  else if (damageLevel >= 2) fingerColor = '#e74c3c';

  ctx.fillStyle = fingerColor;
  ctx.strokeStyle = '#c89a70';
  ctx.lineWidth = 2;

  const seg1 = length * 0.4;
  const seg2 = length * 0.35;
  const seg3 = length * 0.25;

  // Sombra del dedo
  ctx.fillStyle = 'rgba(0,0,0,0.15)';
  ctx.beginPath();
  ctx.moveTo(width * 0.2, seg1 + 3);
  ctx.lineTo(width * 0.8, seg1 + seg2 + 3);
  ctx.lineTo(width * 0.8, seg1 + seg2 + seg3 + 3);
  ctx.lineTo(width * 0.2, seg1 + seg2 + seg3 + 3);
  ctx.closePath();
  ctx.fill();

  // Segmento base
  ctx.fillStyle = fingerColor;
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(width, 0);
  ctx.lineTo(width * 0.85, seg1);
  ctx.lineTo(width * 0.15, seg1);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Segmento medio
  ctx.beginPath();
  ctx.moveTo(width * 0.15, seg1);
  ctx.lineTo(width * 0.85, seg1);
  ctx.lineTo(width * 0.8, seg1 + seg2);
  ctx.lineTo(width * 0.2, seg1 + seg2);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Segmento punta
  ctx.beginPath();
  ctx.moveTo(width * 0.2, seg1 + seg2);
  ctx.lineTo(width * 0.8, seg1 + seg2);
  ctx.lineTo(width * 0.75, seg1 + seg2 + seg3 + 2);
  ctx.lineTo(width * 0.25, seg1 + seg2 + seg3 + 2);
  ctx.lineTo(width * 0.25, seg1 + seg2 + seg3 - 3);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Uña
  const nailTop = seg1 + seg2 + seg3 + 2;
  const nailW = width * 0.55;
  const nailH = width * 0.35;

  if (!nailMissing) {
    const nailGrad = ctx.createLinearGradient(0, nailTop - nailH, 0, nailTop);
    nailGrad.addColorStop(0, '#d1c4e9');
    nailGrad.addColorStop(1, nailColor);
    ctx.fillStyle = nailGrad;
    ctx.beginPath();
    ctx.moveTo(width * 0.22, nailTop - nailH);
    ctx.lineTo(width * 0.78, nailTop - nailH);
    ctx.lineTo(width * 0.75, nailTop - 1);
    ctx.lineTo(width * 0.25, nailTop - 1);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = 'rgba(255,255,255,0.4)';
    ctx.beginPath();
    ctx.arc(width * 0.35, nailTop - nailH * 0.7, width * 0.12, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = '#bdbdbd';
    ctx.lineWidth = 0.8;
    ctx.beginPath();
    ctx.moveTo(width * 0.22, nailTop - nailH);
    ctx.lineTo(width * 0.78, nailTop - nailH);
    ctx.lineTo(width * 0.75, nailTop - 1);
    ctx.lineTo(width * 0.25, nailTop - 1);
    ctx.closePath();
    ctx.stroke();
  } else {
    ctx.fillStyle = '#b71c1c';
    ctx.beginPath();
    ctx.moveTo(width * 0.22, nailTop - nailH);
    ctx.lineTo(width * 0.78, nailTop - nailH);
    ctx.lineTo(width * 0.75, nailTop);
    ctx.lineTo(width * 0.25, nailTop);
    ctx.closePath();
    ctx.fill();

    ctx.strokeStyle = '#ff0000';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(width * 0.3, nailTop - nailH * 0.3);
    ctx.lineTo(width * 0.7, nailTop - nailH * 0.3);
    ctx.stroke();

    ctx.fillStyle = '#ff5252';
    for (let s = 0; s < 3; s++) {
      const sx = width * 0.35 + Math.random() * width * 0.3;
      const sy = nailTop - nailH * 0.5 + Math.random() * nailH;
      ctx.beginPath();
      ctx.arc(sx, sy, 1.5, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  ctx.restore();
}

function startA() {
  if (GAME.animRunning) return;
  GAME.animRunning = true;

  const c = GAME.canvas;
  const ctx = GAME.ctx;

  function frame() {
    ctx.fillStyle = '#f5f0e8';
    ctx.fillRect(0, 0, c.width, c.height);

    const sx = GAME.handShaking ? GAME.off.x : 0;
    const sy = GAME.handShaking ? GAME.off.y : 0;

    drawC(ctx, sx, sy);
    drawHandCursor(ctx, sx, sy);

    if (GAME.particles.length > 0) {
      GAME.particles = GAME.particles.filter(p => {
        p.life -= p.decay;
        p.x += p.vx;
        p.y += p.vy;
        return p.life > 0;
      });
      GAME.particles.forEach(p => {
        ctx.fillStyle = p.color;
        ctx.globalAlpha = Math.max(0, p.life);
        ctx.fillRect(p.x - p.size / 2, p.y - p.size / 2, p.size, p.size);
      });
      ctx.globalAlpha = 1;
    }

    requestAnimationFrame(frame);
  }

  requestAnimationFrame(frame);
}

let eventsBound = false;
function bindEvents() {
  if (eventsBound) return;
  eventsBound = true;

  GAME.canvas.addEventListener('pointermove', e => {
    GAME.pos = getPE(e);
  });

  GAME.canvas.addEventListener('pointerdown', e => {
    const pt = getPE(e);
    GAME.pos = pt;
    if (!GAME.levelStarted || GAME.gamePaused || GAME.flipped.length >= 2) return;

    for (const c of GAME.cards) {
      if (c.matched || c.faceUp) continue;
      const r = getCardRect(c);
      if (pt.x >= r.x && pt.x <= r.x + r.w && pt.y >= r.y && pt.y <= r.y + r.h) {
        flipCard(c);
        break;
      }
    }
  });

  GAME.canvas.addEventListener('touchmove', e => e.preventDefault(), { passive: false });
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

  bindEvents();
  restartGame();

  return {
    takeDamage,
    restart: restartGame,
    getState: () => GAME
  };
}