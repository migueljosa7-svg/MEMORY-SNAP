/*
 * src/game.js - MEMORY SNAP
 * Bucle Canvas + punteros + hand cursor + sistema de niveles/daño
 */

const GAME = {
  canvas: document.getElementById('game-canvas'),
  ctx: null,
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
  exp: {
    happy: { e: false, s: true },
    shocked: { e: true, s: false }
  },
  colors: [
    { bg: '#ffffff', accent: '#3498db' },
    { bg: '#fef9e7', accent: '#e67e22' },
    { bg: '#eafaf1', accent: '#27ae60' },
    { bg: '#fdedec', accent: '#e74c3c' },
    { bg: '#f4ecf7', accent: '#8e44ad' }
  ]
};

GAME.ctx = GAME.canvas.getContext('2d');
GAME.levels = window.LEVELS || [
  { rows: 2, cols: 3, total: 6, pairs: 3, previewMs: 1200, maxHandDamage: 3 },
  { rows: 3, cols: 4, total: 12, pairs: 6, previewMs: 1500, maxHandDamage: 4 },
  { rows: 4, cols: 4, total: 16, pairs: 8, previewMs: 1800, maxHandDamage: 4 },
  { rows: 4, cols: 5, total: 20, pairs: 10, previewMs: 2000, maxHandDamage: 5 }
];

function resizeCanvas() {
  const maxW = Math.min(window.innerWidth - 32, 900);
  const maxH = Math.min(window.innerHeight - 130, 650);
  GAME.canvas.width = Math.max(300, maxW);
  GAME.canvas.height = Math.max(260, maxH);
}

function getActiveLevel() {
  return GAME.levelConfig || GAME.levels[GAME.levelIndex] || GAME.levels[0];
}

function getPE(e) {
  const src = e.touches && e.touches.length > 0
    ? e.touches[0]
    : (e.changedTouches && e.changedTouches.length > 0 ? e.changedTouches[0] : e);
  const rect = GAME.canvas.getBoundingClientRect();
  const scaleX = GAME.canvas.width / (rect.width || 1);
  const scaleY = GAME.canvas.height / (rect.height || 1);
  return {
    x: (src.clientX - rect.left) * scaleX,
    y: (src.clientY - rect.top) * scaleY
  };
}

function getGridMetrics() {
  const l = getActiveLevel();
  const aw = GAME.canvas.width - 40;
  const ah = GAME.canvas.height - 80;
  const cw = Math.floor(aw / l.cols) * 0.9;
  const ch = Math.floor(ah / l.rows) * 0.9;
  const g = Math.max(
    4,
    Math.min(
      (aw - cw * l.cols) / (l.cols + 1),
      (ah - ch * l.rows) / (l.rows + 1)
    )
  );
  const ox = (GAME.canvas.width - cw * l.cols - g * (l.cols + 1)) / 2;
  const oy = (GAME.canvas.height - ch * l.rows - g * (l.rows + 1)) / 2;
  return { l, cw, ch, g, ox, oy };
}

function getCardRect(c) {
  const idx = GAME.cards.indexOf(c);
  const { l, cw, ch, g, ox, oy } = getGridMetrics();
  const col = idx % l.cols;
  const row = Math.floor(idx / l.cols);
  return {
    x: ox + col * (cw + g),
    y: oy + row * (ch + g),
    w: cw,
    h: ch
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

function showPreview() {
  const l = getActiveLevel();
  GAME.levelStarted = false;
  GAME.cards.forEach(c => {
    if (!c.matched) c.faceUp = true;
  });
  setTimeout(() => {
    GAME.cards.forEach(c => {
      if (!c.matched) c.faceUp = false;
    });
    GAME.levelStarted = true;
  }, l.previewMs || 1200);
}

function flipCard(c) {
  if (!c || c.matched || c.faceUp || GAME.flipped.length >= 2 || GAME.gamePaused) return;
  c.faceUp = true;
  GAME.flipped.push(c);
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
      if (!c1.matched) c1.faceUp = false;
      if (!c2.matched) c2.faceUp = false;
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
  GAME.off = {
    x: (Math.random() - 0.5) * 5,
    y: (Math.random() - 0.5) * 5
  };
  setTimeout(() => {
    GAME.handShaking = false;
    GAME.off = { x: 0, y: 0 };
  }, 500);

  const maxDmg = getActiveLevel()?.maxHandDamage ?? 5;
  if (GAME.handDamage >= maxDmg) {
    gameOver(false);
  }
}

function actHM() {
  document.body.setAttribute('data-theme', 'hardcore');
  const indicator = document.getElementById('theme-indicator');
  if (indicator) indicator.textContent = 'Tema: Hardcore';
  playSound('sc');
  shakeS(2.0);
  spPart(GAME.canvas.width / 2, GAME.canvas.height / 2, 50, 'hc');
  GAME.cards.forEach(c => {
    if (!c.matched) c.expr = 'shocked';
  });
  GAME.handDamage = getActiveLevel()?.maxHandDamage ?? 5;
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
      if (confirm('Fase fallida. ¿Reiniciar?')) {
        restartGame();
      }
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
  GAME.off = { x: 0, y: 0 };
  GAME.flipped = [];
  resizeCanvas();
  genCards();
  showPreview();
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

    if (p < 1) {
      requestAnimationFrame(step);
    } else {
      c.style.transform = '';
      GAME.shaking = false;
    }
  };

  requestAnimationFrame(step);
}

function spPart(x, y, count, type) {
  const cols = type === 'hc' ? ['#ff00ff', '#ff69b4'] : ['#f1c40f', '#ffd700'];
  for (let i = 0; i < count; i++) {
    GAME.particles.push({
      x,
      y,
      vx: (Math.random() - 0.5) * 8,
      vy: (Math.random() - 0.5) * 8,
      life: 1,
      decay: Math.random() * 0.02 + 0.01,
      size: Math.random() * 5 + 2,
      color: cols[Math.floor(Math.random() * cols.length)]
    });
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
  const { l, cw, ch, g, ox, oy } = getGridMetrics();

  // Depth offset for 3D effect based on row position
  const depthOffset = (row) => -row * 2;

  GAME.cards.forEach((c, i) => {
    if (c.matched) return;
    const col = i % l.cols;
    const row = Math.floor(i / l.cols);
    const x = ox + col * (cw + g) + sx;
    const y = oy + row * (ch + g) + sy;
    const expr = GAME.exp[c.expr || 'happy'];
    const cs = GAME.colors[(c.colorIdx ?? 0) % GAME.colors.length];
    const depth = GAME.handDamage > 0 ? GAME.handDamage * 0.5 : 0;

    // Add depth/press effect with shadow
    const shadowOffset = depth || 3;

    if (c.faceUp) {
      // 3D card face with shadow
      ctx.save();
      ctx.translate(x, y);
      // Perspective transform for 2.5D effect
      const perspective = 1000;
      const scale = perspective / (perspective + depth);
      ctx.scale(scale, scale);
      ctx.shadowColor = 'rgba(0,0,0,0.4)';
      ctx.shadowBlur = depth * 2 + 4;
      ctx.shadowOffsetX = 3;
      ctx.shadowOffsetY = shadowOffset;
      drawFU(ctx, 0, 0, c, cs, expr, cw * scale, ch * scale);
      ctx.restore();
    } else {
      // Card back with subtle depth shadow
      ctx.save();
      ctx.translate(x + cw / 2, y + ch / 2);
      if (depth) {
        ctx.shadowColor = 'rgba(0,0,0,0.3)';
        ctx.shadowBlur = depth * 2 + 2;
        ctx.shadowOffsetX = 2;
        ctx.shadowOffsetY = depth;
      }
      dCB(ctx, 0, 0, cs, cw, ch);
      ctx.restore();
    }
  });
}

function drawHC(ctx, sx = 0, sy = 0) {
  const p = GAME.pos;
  if (!p) return;

  const hx = p.x + sx - 50;
  const hy = p.y + sy - 70;
  const mx = 20, my = 20;
  const Mx = GAME.canvas.width - 130, My = GAME.canvas.height - 130;
  const fx = Math.max(mx, Math.min(Mx, hx));
  const fy = Math.max(my, Math.min(My, hy));

  const hs = Math.max(50, 130 - GAME.handDamage * 18);
  const fade = GAME.handDamage >= 5 ? 0.3 : 1;

  let hc;
  if (GAME.handDamage >= 5) hc = '#2a0a0a';
  else if (GAME.handDamage >= 4) hc = '#5a0000';
  else if (GAME.handDamage >= 3) hc = '#7f0000';
  else if (GAME.handDamage >= 2) hc = '#e74c3c';
  else hc = '#2c3e50';

  ctx.save();
  ctx.translate(fx, fy);
  ctx.globalAlpha = fade;
  ctx.fillStyle = hc;
  ctx.strokeStyle = '#34495e';
  ctx.lineWidth = 2;

  ctx.beginPath();
  ctx.ellipse(0, 0, hs * 0.5, hs * 0.35, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  const fc = Math.max(1, 5 - GAME.handDamage);
  const fs = hs / (fc + 1);
  const fw = hs * 0.07;
  const fl = hs * 0.5;

  for (let i = 0; i < fc; i++) {
    const fingerX = -hs * 0.4 + i * fs;
    ctx.beginPath();
    ctx.moveTo(fingerX, 0);
    ctx.lineTo(fingerX, -fl);
    ctx.lineTo(fingerX + fw * 0.6, -fl * 0.6);
    ctx.lineTo(fingerX + fw, -fl * 0.3);
    ctx.lineTo(fingerX + fw * 0.6, 0);
    ctx.closePath();
    ctx.fill();

    if (GAME.handDamage === 0) {
      ctx.fillStyle = '#fff';
      ctx.beginPath();
      ctx.moveTo(fingerX + fw * 0.2, -fl);
      ctx.lineTo(fingerX + fw * 0.8, -fl);
      ctx.lineTo(fingerX + fw / 2, -fl + 5);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = hc;
    }

    ctx.strokeStyle = 'rgba(255,255,255,0.2)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(fingerX, 0);
    ctx.lineTo(fingerX, -hs * 0.35);
    ctx.stroke();
  }

  ctx.beginPath();
  ctx.ellipse(0, hs * 0.25, hs * 0.4, 5, 0, 0, Math.PI * 2);
  ctx.fill();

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
    drawHC(ctx, sx, sy);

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