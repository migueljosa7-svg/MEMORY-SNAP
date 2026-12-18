import * as THREE from 'three';
import { GAME } from './state.js';

const FLESH_BASE = 0xf4bfa0;
const FLESH_SHADE = 0xd89b7a;
const FLESH_KNUCKLE = 0xe5a889;
const FLESH_BRUISE = 0x8e3b4e;
const FLESH_CUT_RAW = 0xb5172e;
const NAIL_COLOR = 0xfff3f0;
const OUTLINE_INK = 0x1b1116;

// Orden exacto: meñique (4), anular (3), pulgar (0), corazón (2), índice (1)
export const SEVER_ORDER = [4, 3, 0, 2, 1];

function attachOutline(mesh, geo, scale = 1.07) {
    const mat = new THREE.MeshBasicMaterial({
        color: OUTLINE_INK,
        side: THREE.BackSide
    });
    const outline = new THREE.Mesh(geo, mat);
    outline.scale.setScalar(scale);
    mesh.add(outline);
    return outline;
}

function createPhalanxCapsule(radiusBottom, radiusTop, length, colorHex) {
    const rMid = (radiusBottom + radiusTop) * 0.52;
    const geo = new THREE.CapsuleGeometry(rMid, Math.max(0.04, length - rMid * 1.4), 10, 14);
    const mat = new THREE.MeshStandardMaterial({
        color: colorHex,
        roughness: 0.44,
        metalness: 0.04
    });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    attachOutline(mesh, geo, 1.08);
    return mesh;
}

function createFingerOrganic(parent, name, length, rBase, rTip, offsetX, offsetY, isThumb = false) {
    const group = new THREE.Group();
    group.name = name;

    const segCount = isThumb ? 2 : 3;
    const segLen = length / segCount;

    const segments = [];
    const joints = [];
    let cursorY = 0;

    for (let i = 0; i < segCount; i++) {
        const t0 = i / segCount;
        const t1 = (i + 1) / segCount;
        const rb = THREE.MathUtils.lerp(rBase, rTip, t0);
        const rt = THREE.MathUtils.lerp(rBase, rTip, t1);

        const jointGeo = new THREE.SphereGeometry(rb * 0.96, 14, 14);
        jointGeo.scale(1.02, 0.88, 0.96);
        const jointMat = new THREE.MeshStandardMaterial({
            color: FLESH_KNUCKLE,
            roughness: 0.48,
            metalness: 0.04
        });
        const joint = new THREE.Mesh(jointGeo, jointMat);
        joint.position.set(0, cursorY, 0);
        joint.castShadow = true;
        attachOutline(joint, jointGeo, 1.07);
        group.add(joint);
        joints.push(joint);

        const seg = createPhalanxCapsule(rb, rt, segLen, FLESH_BASE);
        seg.position.set(0, cursorY + segLen * 0.5, 0);
        group.add(seg);
        segments.push(seg);

        cursorY += segLen;
    }

    const nailGeo = new THREE.SphereGeometry(rTip * 0.72, 14, 12);
    nailGeo.scale(0.95, 1.15, 0.35);
    const nailMat = new THREE.MeshStandardMaterial({
        color: NAIL_COLOR,
        roughness: 0.16,
        metalness: 0.08
    });
    const nail = new THREE.Mesh(nailGeo, nailMat);
    nail.position.set(0, cursorY - rTip * 0.65, rTip * 0.78);
    group.add(nail);

    const woundGeo = new THREE.SphereGeometry(rTip * 0.82, 12, 12);
    woundGeo.scale(1.08, 0.58, 0.88);
    const woundMat = new THREE.MeshStandardMaterial({
        color: FLESH_CUT_RAW,
        emissive: 0x3b030c,
        emissiveIntensity: 0.35,
        roughness: 0.28,
        metalness: 0.05
    });
    const wound = new THREE.Mesh(woundGeo, woundMat);
    wound.position.set(0, cursorY - rTip * 0.45, rTip * 0.45);
    wound.visible = false;
    group.add(wound);

    const baseRotZ = isThumb ? Math.PI / 3.2 : 0;
    group.position.set(offsetX, offsetY, 0.05);
    group.rotation.z = baseRotZ;

    group.userData = {
        isFinger: true,
        baseRotZ,
        fullLength: cursorY,
        segments,
        joints,
        nail,
        wound,
        tearAnim: 0
    };

    parent.add(group);
    return group;
}

export function createHand() {
    if (!GAME.scene) return;
    if (GAME.handGroup) {
        GAME.scene.remove(GAME.handGroup);
    }

    GAME.fingerMeshes = [];
    GAME.handGroup = new THREE.Group();
    GAME.handGroup.position.set(0, -1.25, 1.85);
    GAME.handGroup.scale.set(0.82, 0.82, 0.82);
    GAME.scene.add(GAME.handGroup);

    const wristGeo = new THREE.CylinderGeometry(0.32, 0.38, 0.82, 20);
    wristGeo.scale(1.12, 1, 0.76);
    const wristMat = new THREE.MeshStandardMaterial({
        color: FLESH_SHADE,
        roughness: 0.46,
        metalness: 0.04
    });
    GAME.wristMesh = new THREE.Mesh(wristGeo, wristMat);
    GAME.wristMesh.castShadow = true;
    GAME.wristMesh.receiveShadow = true;
    GAME.wristMesh.position.set(0, -0.82, 0);
    attachOutline(GAME.wristMesh, wristGeo, 1.05);
    GAME.handGroup.add(GAME.wristMesh);

    const palmGeo = new THREE.SphereGeometry(0.56, 24, 20);
    palmGeo.scale(0.95, 0.98, 0.42);
    const palmMat = new THREE.MeshStandardMaterial({
        color: FLESH_BASE,
        roughness: 0.42,
        metalness: 0.04
    });
    GAME.palmMesh = new THREE.Mesh(palmGeo, palmMat);
    GAME.palmMesh.castShadow = true;
    GAME.palmMesh.receiveShadow = true;
    GAME.palmMesh.position.set(0, -0.02, 0);
    attachOutline(GAME.palmMesh, palmGeo, 1.05);
    GAME.handGroup.add(GAME.palmMesh);

    // Índice 0: pulgar
    GAME.thumbMesh = createFingerOrganic(GAME.handGroup, 'thumb', 0.64, 0.125, 0.102, -0.46, -0.14, true);
    GAME.fingerMeshes.push(GAME.thumbMesh);

    // Índices 1..4: índice, corazón, anular, meñique
    const specs = [
        { x: -0.32, y: 0.35, len: 0.78, r0: 0.112, r1: 0.092 },
        { x: -0.11, y: 0.40, len: 0.88, r0: 0.116, r1: 0.095 },
        { x: 0.10, y: 0.37, len: 0.81, r0: 0.110, r1: 0.090 },
        { x: 0.30, y: 0.30, len: 0.64, r0: 0.098, r1: 0.080 }
    ];

    specs.forEach((s, i) => {
        const finger = createFingerOrganic(GAME.handGroup, `finger_${i + 1}`, s.len, s.r0, s.r1, s.x, s.y, false);
        GAME.fingerMeshes.push(finger);
    });
}

export function getFingerWorldFocus(fingerIndex) {
    const finger = GAME.fingerMeshes[fingerIndex];
    if (!finger || !GAME.handGroup) {
        return GAME.handGroup ? GAME.handGroup.position.clone() : new THREE.Vector3(0, -1.0, 1.85);
    }
    const worldPos = new THREE.Vector3();
    finger.getWorldPosition(worldPos);
    return worldPos;
}

export function triggerFingerTearAnim(fingerIndex) {
    const finger = GAME.fingerMeshes[fingerIndex];
    if (finger && finger.userData) {
        finger.userData.tearAnim = 0.75;
    }
}

export function updateHandDamage() {
    const dmg = Math.max(0, Math.min(10, GAME.handDamage));
    const nailsCutCount = Math.min(5, dmg);
    const fingersCutCount = Math.max(0, Math.min(5, dmg - 5));

    if (GAME.wristMesh && GAME.wristMesh.material) {
        GAME.wristMesh.material.color.setHex(dmg >= 10 ? FLESH_BRUISE : FLESH_SHADE);
    }
    if (GAME.palmMesh && GAME.palmMesh.material) {
        GAME.palmMesh.material.color.setHex(dmg >= 10 ? FLESH_BRUISE : FLESH_BASE);
    }

    GAME.fingerMeshes.forEach((fingerGroup, idx) => {
        if (!fingerGroup || !fingerGroup.userData) return;
        const { nail, wound, segments, joints } = fingerGroup.userData;
        const rank = SEVER_ORDER.indexOf(idx);

        fingerGroup.visible = true;
        fingerGroup.scale.set(1, 1, 1);

        segments.forEach((seg) => {
            seg.visible = true;
            seg.scale.set(1, 1, 1);
            seg.material.color.setHex(FLESH_BASE);
        });
        joints.forEach((j) => {
            j.visible = true;
            j.material.color.setHex(FLESH_KNUCKLE);
        });
        if (nail) {
            nail.visible = true;
            nail.material.color.setHex(NAIL_COLOR);
        }
        if (wound) {
            wound.visible = false;
            wound.scale.set(1.05, 0.55, 0.85);
        }

        // 1 uña cortada por cada fallo del 1 al 5
        if (rank !== -1 && rank < nailsCutCount) {
            if (nail) nail.visible = false;
            if (wound && segments[segments.length - 1]) {
                wound.visible = true;
                wound.position.set(0, segments[segments.length - 1].position.y + 0.06, 0.05);
            }
        }

        // 1 dedo cortado por cada fallo del 6 al 10
        if (rank !== -1 && rank < fingersCutCount) {
            if (nail) nail.visible = false;

            segments.forEach((seg, sIdx) => {
                if (sIdx === 0) {
                    seg.visible = true;
                    seg.scale.set(1, 0.52, 1);
                    seg.material.color.setHex(FLESH_BRUISE);
                } else {
                    seg.visible = false;
                }
            });

            joints.forEach((j, jIdx) => {
                j.visible = jIdx === 0;
            });

            if (wound && segments[0]) {
                wound.visible = true;
                wound.scale.set(1.3, 0.78, 1.2);
                wound.position.set(0, segments[0].position.y + 0.07, 0.02);
            }
        }
    });
}

export function updateHandAnimation(dt, elapsed) {
    if (!GAME.handGroup) return;

    if (GAME.handPokeTimer > 0) {
        GAME.handPokeTimer = Math.max(0, GAME.handPokeTimer - dt);
    }

    const px = GAME.pointer ? GAME.pointer.x : 0;
    const py = GAME.pointer ? GAME.pointer.y : 0;
    const pokeBoost = GAME.handPokeTimer > 0 ? Math.sin((GAME.handPokeTimer / 0.24) * Math.PI) * 0.48 : 0;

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
        if (!finger || !finger.visible || !finger.userData) return;
        const baseZ = finger.userData.baseRotZ || 0;
        const wave = Math.sin(elapsed * 4.5 + idx * 0.7) * 0.06;
        const flex = idx === 1 && GAME.handPokeTimer > 0 ? -0.35 : 0;

        let tearTwist = 0;
        let tearStretch = 1;
        if (finger.userData.tearAnim > 0) {
            finger.userData.tearAnim = Math.max(0, finger.userData.tearAnim - dt);
            const p = finger.userData.tearAnim / 0.75;
            tearTwist = Math.sin(elapsed * 38) * 0.35 * p;
            tearStretch = 1 + Math.sin(p * Math.PI) * 0.22;
        }

        finger.rotation.z = baseZ + wave + flex + tearTwist;
        finger.scale.x = tearStretch;
    });
}