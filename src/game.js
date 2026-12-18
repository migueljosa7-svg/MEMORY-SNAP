import {
  GAME,
  getActiveLevel,
  getCanvasSize,
  getPE,
  playSound,
  updateHUD
} from './state.js';
import { initThree, updateCameraAndFlash } from './stage.js';
import {
  genCards,
  createCardMeshes,
  positionCards,
  showPreview,
  flipCard,
  updateCardsAnimation
} from './cards.js';
import {
  createHand,
  updateHandDamage,
  updateHandAnimation,
  getFingerWorldFocus,
  triggerFingerTearAnim,
  SEVER_ORDER
} from './hand.js';
import { spPart3D, updateParticlesAnimation } from './particles.js';

let eventsBound = false;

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

const cardCallbacks = {
  onMatch: () => {
    GAME.combo = (GAME.combo || 0) + 1;
    const bonus = Math.min(GAME.combo * 10, 50);
    spPart3D(20 + bonus, 'match');
  },
  onMismatch: () => {
    GAME.combo = 0;
    takeDamage();
  },
  onLevelWin: () => {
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
};

function takeDamage() {
  const maxDmg = getActiveLevel()?.maxHandDamage ?? 10;
  GAME.handDamage = Math.min(maxDmg, GAME.handDamage + 1);
  updateHUD();

  const isFingerCut = GAME.handDamage > 5;
  const fingerSeverIdx = isFingerCut ? SEVER_ORDER[Math.min(4, GAME.handDamage - 6)] : -1;

  GAME.handShaking = true;
  GAME.cameraShake = Math.max(GAME.cameraShake, isFingerCut ? 0.65 : 0.32);
  GAME.cutFlashOpacity = Math.max(GAME.cutFlashOpacity, isFingerCut ? 0.45 : 0.18);

  if (isFingerCut && fingerSeverIdx !== -1) {
    GAME.tearFocusPos.copy(getFingerWorldFocus(fingerSeverIdx));
    GAME.tearZoomTimer = 0.85;
    triggerFingerTearAnim(fingerSeverIdx);
    spPart3D(34, 'blood', GAME.tearFocusPos);
  } else if (GAME.handGroup) {
    spPart3D(14, 'blood', GAME.handGroup.position);
  }

  playSound(isFingerCut ? 'sc' : 'dmg');
  setTimeout(() => {
    GAME.handShaking = false;
  }, 450);

  updateHandDamage();

  if (GAME.handDamage >= maxDmg) {
    setTimeout(() => gameOver(false), 750);
  }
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
  GAME.handDamage = getActiveLevel()?.maxHandDamage ?? 10;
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
      if (confirm('Te quedaste sin dedos. ¿Reiniciar?')) restartGame();
    }, 1800);
  }
}

function restartGame() {
  GAME.isHardcore = false;
  GAME.cutFlashOpacity = 0;
  GAME.tearZoomTimer = 0;
  document.body.setAttribute('data-theme', 'calm');
  const indicator = document.getElementById('theme-indicator');
  if (indicator) indicator.textContent = 'Tema: Calm';

  GAME.handDamage = 0;
  GAME.combo = 0;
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
        flipCard(GAME.cards[current.userData.index], cardCallbacks);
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

  initThree(() => {
    initThree();
    createHand();
    restartGame();
  });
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