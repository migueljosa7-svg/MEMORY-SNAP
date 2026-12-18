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
  GAME.handShaking = true;
  GAME.cameraShake = Math.max(GAME.cameraShake, isFingerCut ? 0.6 : 0.32);
  GAME.cutFlashOpacity = Math.max(GAME.cutFlashOpacity, isFingerCut ? 0.42 : 0.18);

  if (GAME.handGroup) {
    spPart3D(isFingerCut ? 28 : 12, 'blood', GAME.handGroup.position);
  }

  playSound(isFingerCut ? 'sc' : 'dmg');
  setTimeout(() => {
    GAME.handShaking = false;
  }, 450);

  updateHandDamage();

  if (GAME.handDamage >= maxDmg) {
    gameOver(false);
  }
}