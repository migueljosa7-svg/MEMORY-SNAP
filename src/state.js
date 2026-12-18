import * as THREE from 'three';

export const TABLE_SURFACE_Y = -1.75;

export const GAME = {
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
    combo: 0,
    moves: 0,
    handDamage: 0,
    levelIndex: 0,
    levelConfig: null,
    onLevelComplete: null,
    shaking: false,
    handShaking: false,
    handPokeTimer: 0,
    tearZoomTimer: 0,
    tearFocusPos: new THREE.Vector3(0, -0.9, 1.85),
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
        { rows: 2, cols: 3, total: 6, pairs: 3, previewMs: 1400, maxHandDamage: 10 },
        { rows: 3, cols: 4, total: 12, pairs: 6, previewMs: 1700, maxHandDamage: 10 },
        { rows: 4, cols: 4, total: 16, pairs: 8, previewMs: 2000, maxHandDamage: 10 },
        { rows: 4, cols: 5, total: 20, pairs: 10, previewMs: 2300, maxHandDamage: 10 }
    ]
};

export function getCanvasSize() {
    const canvas = GAME.canvas;
    const width = Math.max(1, canvas.clientWidth || canvas.width || window.innerWidth);
    const height = Math.max(1, canvas.clientHeight || canvas.height || window.innerHeight);
    return { width, height };
}

export function getActiveLevel() {
    return GAME.levelConfig || GAME.levels[GAME.levelIndex] || GAME.levels[0];
}

export function getPE(e) {
    const src = e.touches && e.touches.length > 0 ? e.touches[0] : e;
    const rect = GAME.canvas.getBoundingClientRect();
    const w = Math.max(1, rect.width);
    const h = Math.max(1, rect.height);
    return {
        x: ((src.clientX - rect.left) / w) * 2 - 1,
        y: -((src.clientY - rect.top) / h) * 2 + 1
    };
}

export function playSound(type) {
    if (!window.soundEngine) return;
    if (type === 'fl' && typeof soundEngine.flip === 'function') soundEngine.flip();
    else if (type === 'mt' && typeof soundEngine.match === 'function') soundEngine.match();
    else if (type === 'dmg' && typeof soundEngine.damage === 'function') soundEngine.damage();
    else if (type === 'sc' && typeof soundEngine.snapCut === 'function') soundEngine.snapCut();
    else if (type === 'win' && typeof soundEngine.win === 'function') soundEngine.win();
}

export function updateHUD() {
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