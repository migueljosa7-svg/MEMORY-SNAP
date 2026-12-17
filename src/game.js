/*
 * src/game.js - MEMORY SNAP (mínimo)
 * Bucle Canvas + punteras + hand cursor básico
*/

// Configuración del juego
const GAME = {
  canvas: document.getElementById('game-canvas'),
  ctx: null,
  cards: [],
  flipped: [],
  matched: 0,
  moves: 0,
  handDamage: 0,
  levelIndex: 0,
  shaking: false,
  particles: []
};

// Inicializar contexto
GAME.ctx = GAME.canvas.getContext('2d');
GAME.levels = window.LEVELS || [
  { rows: 2, cols: 3, total: 6, pairs: 3, previewMs: 1200, maxHandDamage: 3 },
  { rows: 3, cols: 4, total: 12, pairs: 6, previewMs: 1500, maxHandDamage: 4 },
  { rows: 4, cols: 4, total: 16, pairs: 8, previewMs: 1800, maxHandDamage: 4 }
];

// Generar cartas
function genCards() {
  const p = GAME.levels[GAME.levelIndex].pairs;
  GAME.cards = [];
  const syms = [];
  for (let i = 0; i < p; i++) {
    syms.push({ type: i % 6, matched: false, faceUp: false });
  }
  for (const s of syms) {
    GAME.cards.push({ ...s, faceUp: false });
    GAME.cards.push({ ...s, faceUp: false });
  }
  // Barajar
  for (let i = GAME.cards.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [GAME.cards[i], GAME.cards[j]] = [GAME.cards[j], GAME.cards[i]];
  }
}

// Preview
function showPreview() {
  GAME.cards.forEach(c => c.faceUp = true);
  setTimeout(() => GAME.cards.forEach(c => c.faceUp = false), 1200);
}

// Click en carta
function handleClick(px, py) {
  if (GAME.cards.length === 0) return;
  for (const c of GAME.cards) {
    if (c.matched || c.faceUp) continue;
    const r = getCardRect(c);
    if (px >= r.x && px <= r.x + r.w && py >= r.y && py <= r.y + r.h) {
      flipCard(c);
      return true;
    }
  }
  return false;
}

function getCardRect(c) {
  const idx = GAME.cards.indexOf(c);
  const col = idx % GAME.levels[GAME.levelIndex].cols;
  const row = Math.floor(idx / GAME.levels[GAME.levelIndex].cols);
  const gw = GAME.canvas.width / GAME.levels[GAME.levelIndex].cols;
  const gh = GAME.canvas.height / GAME.levels[GAME.levelIndex].rows;
  const x = col * gw; const y = row * gh;
  return { x, y, w: gw, h: gh };
}

function flipCard(c) {
  if (c.matched) return;
  if (GAME.flipped.length >= 2) return;
  if (c.faceUp) return;
  c.faceUp = true;
  GAME.flipped.push(c);
}

// Damage
function takedamage() {
  GAME.handDamage++;
  document.getElementById('hand-phase').textContent = GAME.handDamage;
  if (GAME.handDamage >= GAME.levels[GAME.levelIndex].maxHandDamage) {
    gameOver(false);
  }
}

// CUT button
document.getElementById('cut-btn').onclick = () => {
  if (window.soundEngine) window.soundEngine.snapCut();
  document.body.setAttribute('data-theme', 'hardcore');
  takedamage();
  setTimeout(() => document.body.setAttribute('data-theme', 'calm'), 1400);
};

// Reiniciar
function restartGame() {
  GAME.handDamage = 0;
  document.getElementById('hand-phase').textContent = 0;
  genCards(); showPreview(); document.getElementById('moves').textContent = 0;
}

// Loop animación
function animate() {
  const ctx = GAME.ctx;
  ctx.fillStyle = '#f5f0e8'; ctx.fillRect(0, 0, GAME.canvas.width, GAME.canvas.height);

  GAME.cards.forEach(c => {
    if (c.matched) return;
    const r = getCardRect(c);
    if (c.faceUp) {
      ctx.fillStyle = '#e8f5e9'; ctx.fillRect(r.x, r.y, 70, 70);
      ctx.fillStyle = '#2c3e50'; ctx.fillRect(r.x + 10, r.y + 10, 5, 5);
      ctx.fillRect(r.x + 60, r.y + 10, 5, 5);
      ctx.fillRect(r.x + 10, r.y + 60, 5, 5);
      ctx.fillRect(r.x + 60, r.y + 60, 5, 5);
    } else {
      ctx.fillStyle = '#3498db'; ctx.fillRect(r.x, r.y, 70, 70);
    }
  });

  // Mano simple
  const mx = event.clientX - 50, my = event.clientY - 70;
  ctx.fillStyle = '#2c3e50'; ctx.fillRect(mx, my, 50, 30);

  requestAnimationFrame(animate);
}

requestAnimationFrame(animate);

// Init
/* Level 4 added */
// Touch prevention
function getPE(e) {
  return e.touches && e.touches.length > 0
    ? { x: e.touches[0].clientX, y: e.touches[0].clientY }
    : { x: e.clientX, y: e.clientY };
}

function checkMatch() {
  const [c1, c2] = G.flipped;
  if (!c1 || !c2) {
    G.flipped = [];
    return;
  }

  if (c1.t === c2.t && c1.c === c2.c) {
    c1.m = true;
    c2.m = true;
    G.matched.push({ c: c1, p: c2 });
    G.moves++;
    G.flipped = [];
    updateHUD();
    if (window.soundEngine) window.soundEngine.match();
    checkLC();
  } else {
    G.moves++;
    updateHUD();
    takeDamage();
    setTimeout(() => {
      c1.f = false;
      c2.f = false;
      G.flipped = [];
      updateHUD();
    }, 1200);
  }
}

function gameOver(v) {
  G.gamePaused = true;
  if (v) {
    playSound('win');
    shakeS(1.5);
    setTimeout(onLC, 2000);
  } else {
    actHM();
    setTimeout(() => {
      if (confirm('Fase completada. ¿Reiniciar?')) restartGame();
    }, 2000);
  }
}

function startA() {
  if (G.animRunning) return; // Evita duplicar bucles de animación
  G.animRunning = true;

  const c = G.canvas;
  const ctx = c.getContext('2d');

  function a() {
    ctx.fillStyle = '#f5f0e8';
    ctx.fillRect(0, 0, c.width, c.height);

    const sx = G.handShaking ? G.off.x : 0;
    const sy = G.handShaking ? G.off.y : 0;

    drawC(ctx, sx, sy);
    drawHC(ctx, sx, sy);

    if (c.parts) {
      c.parts = c.parts.filter(p => {
        p.life -= p.decay;
        p.x += p.vx;
        p.y += p.vy;
        return p.life > 0;
      });
      c.parts.forEach(p => {
        ctx.fillStyle = p.color;
        ctx.globalAlpha = p.life;
        ctx.fillRect(p.x - p.size / 2, p.y - p.size / 2, p.size, p.size);
      });
      ctx.globalAlpha = 1;
    }

    requestAnimationFrame(a);
  }

  requestAnimationFrame(a);
}

function drawC(ctx, sx = 0, sy = 0) {
  const l = G.levels[G.lvl];
  const aw = G.canvas.width - 40;
  const ah = G.canvas.height - 120;
  const cw = Math.floor(aw / l.c) * 0.9;
  const ch = Math.floor(ah / l.r) * 0.9;
  const g = Math.max(
    2,
    Math.min(
      (aw - cw * l.c) / (l.c + 1),
      (ah - ch * l.r) / (l.r + 1)
    )
  );
  const ox = (G.canvas.width - cw * l.c - g * (l.c + 1)) / 2;
  const oy = (G.canvas.height - ch * l.r - g * (l.r + 1)) / 2;

  G.cards.forEach((c, i) => {
    if (c.m) return;
    const col = i % l.c;
    const row = Math.floor(i / l.c);
    const x = ox + col * (cw + g) + sx;
    const y = oy + row * (ch + g) + sy;
    const expr = G.exp[c.e || 'happy'];
    const cs = G.colors[c.co % G.colors.length];

    if (c.f) {
      drawFU(ctx, x, y, c, cs, expr, cw, ch);
    } else {
      dCB(ctx, x, y, cs, cw, ch);
    }
  });
}

function dCB(ctx, x, y, cs, cw = 70, ch = 70) {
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
  drawSYM(ctx, c.t, x + cw / 2, y + ch / 2, Math.min(cw, ch) * 0.4);
  ctx.shadowColor = 'transparent';
}

function drawEX(ctx, expr, cx, cy, w, h) {
  const es = 6;
  const mw = w * 0.6;
  ctx.fillStyle = '#2c3e50';
  const x1 = cx + 8, y1 = cy + 14;
  const x2 = cx + w - 8, y2 = cy + 14;

  // Ojos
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

  // Boca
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

function roundR(ctx, x, y, w, h, r) {
  if (r > w / 2) r = w / 2;
  if (r > h / 2) r = h / 2;
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

function drawHC(ctx, sx = 0, sy = 0) {
  const p = G.pos;
  if (!p) return;

  const hx = p.x + sx - 50;
  const hy = p.y + sy - 70;
  const mx = 20, my = 20;
  const Mx = G.canvas.width - 130, My = G.canvas.height - 130;
  const fx = Math.max(mx, Math.min(Mx, hx));
  const fy = Math.max(my, Math.min(My, hy));

  const hs = Math.max(50, 130 - G.handDamage * 18);
  const fade = G.handDamage >= 5 ? 0.3 : 1;

  let hc;
  if (G.handDamage >= 5) hc = '#2a0a0a';
  else if (G.handDamage >= 4) hc = '#5a0000';
  else if (G.handDamage >= 3) hc = '#7f0000';
  else if (G.handDamage >= 2) hc = '#e74c3c';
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

  const fc = Math.max(1, 5 - G.handDamage);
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

    if (G.handDamage === 0) {
      ctx.fillStyle = '#fff';
      ctx.beginPath();
      ctx.moveTo(fingerX + fw * 0.2, -fl);
      ctx.lineTo(fingerX + fw * 0.8, -fl);
      ctx.quadraticCurveTo(fingerX + fw / 2, -fl + 2, fingerX + fw / 2, -fl + 2);
      ctx.lineTo(fingerX + fw / 2, -fl + 5);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = hc; // Restaurar color de la mano para el siguiente dedo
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

  if (G.handDamage === 1) {
    ctx.fillStyle = '#ff0000';
    ctx.globalAlpha = 0.5;
    ctx.beginPath();
    ctx.arc(-hs * 0.3, -hs * 0.35, 3, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 1;
  }

  if (G.handDamage >= 5) {
    ctx.strokeStyle = '#2a0a0a';
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(0, -hs * 0.55);
    ctx.stroke();

    ctx.fillStyle = '#2a0a0a';
    for (let i = 0; i < 2; i++) {
      const rx = (Math.random() - 0.5) * hs * 0.3;
      const ry = -hs * 0.2 + i * 6;
      ctx.beginPath();
      ctx.arc(rx, ry, 3, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  ctx.restore();
}

function actHM() {
  document.body.setAttribute('data-theme', 'hardcore');
  document.getElementById('theme-indicator').textContent = 'Tema: Hardcore';
  playSound('sc');
  shakeS(2.0);
  spPart(G.canvas.width / 2, G.canvas.height / 2, 50, 'hc');
  G.cards.forEach(c => {
    if (!c.m) c.e = 'shocked';
  });
  G.handDamage = 5;
  updateHUD();
}

function restartGame() {
  document.body.setAttribute('data-theme', 'calm');
  document.getElementById('theme-indicator').textContent = 'Tema: Calm';
  G.handDamage = 0;
  G.handShaking = false;
  G.gamePaused = false;
  G.off = { x: 0, y: 0 };
  G.matched = [];
  G.flipped = [];
  genCards();
  showP();
  updateHUD();
  startA();
}

function handleCutFunc() {
  playSound('sc');
  shakeS(1.4);
  document.body.setAttribute('data-theme', 'hardcore');
  document.getElementById('theme-indicator').textContent = 'Tema: Hardcore';
  spPart(G.canvas.width / 2, G.canvas.height / 2, 30, 'hc');
  G.cards.forEach(c => {
    if (!c.m) c.e = 'shocked';
  });
  takeDamage();
  setTimeout(() => {
    document.body.setAttribute('data-theme', 'calm');
    document.getElementById('theme-indicator').textContent = 'Tema: Calm';
  }, 1400);
}

function shakeS(i = 1) {
  const c = G.canvas;
  const d = 1400;
  const start = performance.now();

  const a = () => {
    const elapsed = performance.now() - start;
    const p = Math.min(elapsed / d, 1);
    const ease = 1 - Math.pow(1 - p, 3);
    const x = (Math.random() - 0.5) * 20 * i * (1 - ease);
    const y = (Math.random() - 0.5) * 20 * i * (1 - ease);
    c.style.transform = `translate(${x}px, ${y}px)`;

    if (p < 1) {
      requestAnimationFrame(a);
    } else {
      c.style.transform = '';
    }
  };

  requestAnimationFrame(a);
}

function spPart(x, y, c, t) {
  const el = G.canvas;
  if (!el.parts) el.parts = [];
  const cols = t === 'hc' ? ['#ff00ff', '#ff69b4'] : ['#f1c40f', '#ffd700'];

  for (let i = 0; i < c; i++) {
    el.parts.push({
      x: x,
      y: y,
      vx: (Math.random() - 0.5) * 8,
      vy: (Math.random() - 0.5) * 8,
      life: 1,
      decay: Math.random() * 0.02 + 0.01,
      size: Math.random() * 5 + 2,
      color: cols[Math.floor(Math.random() * cols.length)]
    });
  }
}

function playSound(t) {
  if (!window.soundEngine) return;
  if (t === 'fl') soundEngine.flip();
  else if (t === 'mt') soundEngine.match();
  else if (t === 'sc') soundEngine.snapCut();
  else soundEngine.win();
}

function updateHUD() {
  document.getElementById('level').textContent = G.lvl + 1;
  document.getElementById('cards-count').textContent = G.levels[G.lvl]?.t || 6;
  document.getElementById('moves').textContent = G.moves;
  document.getElementById('hand-phase').textContent = G.handDamage;
}

function checkLC() {
  const r = G.cards.filter(c => !c.m).length;
  if (r === 0 && G.matched.length === G.levels[G.lvl].p) {
    playSound('win');
    shakeS(1.2);
    setTimeout(onLC, 1500);
  }
}

function takeDamage() {
  G.handDamage++;
  updateHUD();
  G.handShaking = true;
  G.off = {
    x: (Math.random() - 0.5) * 5,
    y: (Math.random() - 0.5) * 5
  };
  setTimeout(() => {
    G.handShaking = false;
    G.off = { x: 0, y: 0 };
  }, 500);

  if (G.handDamage >= G.levels[G.lvl].mh) {
    gameOver(false);
  }
}

function checkCC(p) {
  if (!G.levelStarted) return null;
  for (const c of G.cards) {
    if (c.m || c.f) continue;
    const r = getCR(c);
    if (p.x >= r.x && p.x <= r.x + r.w && p.y >= r.y && p.y <= r.y + r.h) {
      return c;
    }
  }
  return null;
}

function getCR(c) {
  const i = G.cards.indexOf(c);
  const lvl = G.levels[G.lvl];
  const col = i % lvl.c;
  const row = Math.floor(i / lvl.c);
  const aw = G.canvas.width - 40;
  const ah = G.canvas.height - 120;
  const cw = Math.floor(aw / lvl.c) * 0.9;
  const ch = Math.floor(ah / lvl.r) * 0.9;
  const g = Math.max(
    2,
    Math.min(
      (aw - cw * lvl.c) / (lvl.c + 1),
      (ah - ch * lvl.r) / (lvl.r + 1)
    )
  );
  const ox = (G.canvas.width - cw * lvl.c - g * (lvl.c + 1)) / 2;
  const oy = (G.canvas.height - ch * lvl.r - g * (lvl.r + 1)) / 2;

  return {
    x: ox + col * (cw + g),
    y: oy + row * (ch + g),
    w: cw,
    h: ch
  };
}

function flipCard(c) {
  if (c.m || G.flipped.length >= 2 || c.f) return;
  c.f = true;
  G.flipped.push(c);
  updateHUD();
}

G.canvas.addEventListener('touchmove', e => {
  e.preventDefault();
}, { passive: false });

G.levels.push({ r: 4, c: 5, t: 20, p: 10, pm: 2000, mh: 5 });
document.getElementById('max-phase').textContent = G.levels[G.lvl].mh;

// Inicializar juego
genCards();
showP();