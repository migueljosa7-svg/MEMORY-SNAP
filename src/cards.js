import * as THREE from 'three';
import { GAME, getActiveLevel, playSound, updateHUD } from './state.js';

const NEUTRAL_BACK_COLOR = 0x222731;
const NEUTRAL_FRAME_COLOR = 0x3a4250;
const OUTLINE_COLOR = 0x12151c;

function addToonOutline(parent, geo, scaleFactor = 1.04) {
    const mat = new THREE.MeshBasicMaterial({
        color: OUTLINE_COLOR,
        side: THREE.BackSide
    });
    const outline = new THREE.Mesh(geo, mat);
    outline.scale.setScalar(scaleFactor);
    parent.add(outline);
    return outline;
}

export function genCards() {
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
        color: type === 4 ? 0xe63946 : accentColor,
        roughness: 0.35,
        metalness: 0.15
    });

    let geo;
    switch (type) {
        case 0:
            geo = new THREE.CylinderGeometry(0.24, 0.24, 0.065, 24);
            geo.rotateX(Math.PI / 2);
            break;
        case 1:
            geo = new THREE.BoxGeometry(0.42, 0.42, 0.065);
            break;
        case 2:
            geo = new THREE.ConeGeometry(0.29, 0.48, 3);
            break;
        case 3:
            geo = new THREE.OctahedronGeometry(0.27, 0);
            break;
        default:
            geo = new THREE.TorusGeometry(0.2, 0.072, 12, 24);
            break;
    }

    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.z = 0.085;
    mesh.castShadow = true;
    addToonOutline(mesh, geo, 1.08);
    return mesh;
}

export function createCardMesh(card, index) {
    const palette = GAME.colors[(card.colorIdx ?? 0) % GAME.colors.length];
    const width = 1.22;
    const height = 1.62;
    const group = new THREE.Group();

    // Cara frontal con color y símbolo propios de cada carta
    const faceGeo = new THREE.BoxGeometry(width, height, 0.08);
    const faceMat = new THREE.MeshStandardMaterial({
        color: palette.bg,
        roughness: 0.36,
        metalness: 0.08
    });
    const faceMesh = new THREE.Mesh(faceGeo, faceMat);
    faceMesh.position.z = 0.015;
    faceMesh.castShadow = true;
    faceMesh.receiveShadow = true;
    group.add(faceMesh);

    const symMesh = createSymbolMesh(card.type, palette.accent);
    group.add(symMesh);

    // Marco y dorso 100% neutros en todas las cartas (sin revelar pareja)
    const frameGeo = new THREE.BoxGeometry(width + 0.05, height + 0.05, 0.05);
    const frameMat = new THREE.MeshStandardMaterial({
        color: NEUTRAL_FRAME_COLOR,
        roughness: 0.45,
        metalness: 0.2
    });
    const frameMesh = new THREE.Mesh(frameGeo, frameMat);
    frameMesh.position.z = -0.01;
    group.add(frameMesh);

    const backGeo = new THREE.BoxGeometry(width, height, 0.04);
    const backMat = new THREE.MeshStandardMaterial({
        color: NEUTRAL_BACK_COLOR,
        roughness: 0.5,
        metalness: 0.14
    });
    const backMesh = new THREE.Mesh(backGeo, backMat);
    backMesh.position.z = -0.04;
    backMesh.rotation.y = Math.PI;
    backMesh.castShadow = true;
    backMesh.receiveShadow = true;
    group.add(backMesh);

    // Emblema neutro en el dorso para dar textura sin dar pistas
    const emblemGeo = new THREE.RingGeometry(0.14, 0.21, 24);
    const emblemMat = new THREE.MeshStandardMaterial({
        color: 0x566275,
        roughness: 0.4,
        metalness: 0.25,
        side: THREE.DoubleSide
    });
    const emblemMesh = new THREE.Mesh(emblemGeo, emblemMat);
    emblemMesh.position.z = -0.063;
    emblemMesh.rotation.y = Math.PI;
    group.add(emblemMesh);

    addToonOutline(group, new THREE.BoxGeometry(width + 0.06, height + 0.06, 0.14), 1.02);

    group.userData = {
        card,
        index,
        basePos: new THREE.Vector3(),
        targetRotY: Math.PI,
        targetScale: 1
    };
    return group;
}

export function createCardMeshes() {
    if (!GAME.scene) return;
    GAME.cardMeshes.forEach((m) => GAME.scene.remove(m));
    GAME.cardMeshes = [];

    GAME.cards.forEach((card, i) => {
        const mesh = createCardMesh(card, i);
        GAME.scene.add(mesh);
        GAME.cardMeshes.push(mesh);
    });
}

export function positionCards(snapImmediate = true) {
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

export function showPreview() {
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

export function flipCard(card, callbacks) {
    if (!card || card.matched || card.faceUp || GAME.flipped.length >= 2 || GAME.gamePaused) return;
    card.faceUp = true;
    GAME.flipped.push(card);
    GAME.handPokeTimer = 0.24;

    const idx = GAME.cards.indexOf(card);
    if (GAME.cardMeshes[idx]) {
        GAME.cardMeshes[idx].userData.targetRotY = 0;
    }

    playSound('fl');
    updateHUD();

    if (GAME.flipped.length === 2) {
        checkMatch(callbacks);
    }
}

function checkMatch(callbacks) {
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
        if (callbacks && typeof callbacks.onMatch === 'function') callbacks.onMatch();
        GAME.matched++;
        GAME.flipped = [];
        updateHUD();
        playSound('mt');
        checkLC(callbacks);
    } else {
        updateHUD();
        if (callbacks && typeof callbacks.onMismatch === 'function') callbacks.onMismatch();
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

function checkLC(callbacks) {
    const l = getActiveLevel();
    const remaining = GAME.cards.filter((c) => !c.matched).length;
    if (remaining === 0 && GAME.matched >= l.pairs) {
        GAME.gamePaused = true;
        playSound('win');
        if (callbacks && typeof callbacks.onLevelWin === 'function') callbacks.onLevelWin();
    }
}

export function updateCardsAnimation(dt, elapsed) {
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