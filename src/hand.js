import * as THREE from 'three';
import { GAME } from './state.js';

function createFingerCartoon(parent, name, skinColor, length, radiusTop, radiusBottom, offsetX, offsetY, isThumb = false) {
    const group = new THREE.Group();
    group.name = name;
    group.userData = {
        isFinger: true,
        baseRotZ: isThumb ? Math.PI / 3.4 : 0,
        segments: [],
        joints: [],
        nail: null,
        wound: null
    };

    const segCount = isThumb ? 2 : 3;
    const segLen = length / segCount;

    for (let i = 0; i < segCount; i++) {
        const r0 = radiusBottom * (1 - i * 0.12);
        const r1 = radiusTop * (1 - i * 0.12);
        const segGeo = new THREE.CylinderGeometry(r1, r0, segLen * 0.88, 14);
        const segMat = new THREE.MeshStandardMaterial({
            color: skinColor,
            roughness: 0.42,
            metalness: 0.06
        });
        const seg = new THREE.Mesh(segGeo, segMat);
        seg.castShadow = true;
        seg.receiveShadow = true;
        seg.position.y = (i + 0.5) * segLen;
        seg.userData = { isFingerSegment: true, segIndex: i };
        group.add(seg);
        group.userData.segments.push(seg);

        // Nudillo / articulación redondeada estilo cartoon humano
        const jointGeo = new THREE.SphereGeometry(r0 * 1.04, 14, 14);
        const jointMat = new THREE.MeshStandardMaterial({
            color: 0xd9b392,
            roughness: 0.48,
            metalness: 0.05
        });
        const joint = new THREE.Mesh(jointGeo, jointMat);
        joint.castShadow = true;
        joint.position.y = i * segLen;
        joint.userData = { isJoint: true, segIndex: i };
        group.add(joint);
        group.userData.joints.push(joint);

        // Uña y herida de corte de uña en la punta
        if (i === segCount - 1) {
            const nailGeo = new THREE.CylinderGeometry(r1 * 0.72, r1 * 0.65, 0.09, 12, 1, false, -Math.PI * 0.35, Math.PI * 0.7);
            nailGeo.rotateY(Math.PI / 2);
            const nailMat = new THREE.MeshStandardMaterial({
                color: 0xfff5f5,
                roughness: 0.18,
                metalness: 0.1
            });
            const nail = new THREE.Mesh(nailGeo, nailMat);
            nail.position.set(0, (i + 0.78) * segLen, r1 * 0.42);
            nail.userData = { isNail: true };
            group.add(nail);
            group.userData.nail = nail;

            const woundGeo = new THREE.SphereGeometry(r1 * 0.68, 10, 10);
            const woundMat = new THREE.MeshStandardMaterial({
                color: 0xb80f24,
                roughness: 0.3,
                metalness: 0.1
            });
            const wound = new THREE.Mesh(woundGeo, woundMat);
            wound.position.set(0, (i + 0.88) * segLen, r1 * 0.15);
            wound.scale.set(1, 0.35, 0.85);
            wound.visible = false;
            wound.userData = { isWound: true };
            group.add(wound);
            group.userData.wound = wound;
        }
    }

    group.position.set(offsetX, offsetY, 0.04);
    group.rotation.z = group.userData.baseRotZ;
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
    GAME.handGroup.scale.set(0.78, 0.78, 0.78);
    GAME.scene.add(GAME.handGroup);

    const skinColor = 0xe8c3a3;

    // Muñeca orgánica
    const wristGeo = new THREE.CylinderGeometry(0.34, 0.39, 0.78, 16);
    wristGeo.scale(1.15, 1, 0.72);
    const wristMat = new THREE.MeshStandardMaterial({ color: skinColor, roughness: 0.45, metalness: 0.06 });
    GAME.wristMesh = new THREE.Mesh(wristGeo, wristMat);
    GAME.wristMesh.castShadow = true;
    GAME.wristMesh.receiveShadow = true;
    GAME.wristMesh.position.set(0, -0.78, 0);
    GAME.handGroup.add(GAME.wristMesh);

    // Palma redondeada cartoon
    const palmGeo = new THREE.SphereGeometry(0.54, 20, 18);
    palmGeo.scale(0.92, 0.96, 0.36);
    const palmMat = new THREE.MeshStandardMaterial({ color: skinColor, roughness: 0.45, metalness: 0.06 });
    GAME.palmMesh = new THREE.Mesh(palmGeo, palmMat);
    GAME.palmMesh.castShadow = true;
    GAME.palmMesh.receiveShadow = true;
    GAME.palmMesh.position.set(0, -0.02, 0);
    GAME.handGroup.add(GAME.palmMesh);

    // Pulgar (índice 0 en fingerMeshes)
    GAME.thumbMesh = createFingerCartoon(GAME.handGroup, 'thumb', skinColor, 0.62, 0.115, 0.095, -0.46, -0.14, true);
    GAME.fingerMeshes.push(GAME.thumbMesh);

    // 4 dedos principales (índices 1..4) con alturas naturales
    const fingerSpecs = [
        { x: -0.32, y: 0.36, len: 0.78, r: 0.102 }, // índice
        { x: -0.11, y: 0.41, len: 0.88, r: 0.106 }, // corazón
        { x: 0.10, y: 0.38, len: 0.81, r: 0.10 },  // anular
        { x: 0.30, y: 0.31, len: 0.64, r: 0.088 }   // meñique
    ];

    fingerSpecs.forEach((spec, i) => {
        const finger = createFingerCartoon(
            GAME.handGroup,
            `finger_${i + 1}`,
            skinColor,
            spec.len,
            spec.r * 0.86,
            spec.r,
            spec.x,
            spec.y,
            false
        );
        GAME.fingerMeshes.push(finger);
    });
}

// Progresión real:
// dmg 1..2 -> corta/arranca uñas (muestra herida en punta)
// dmg 3..4 -> corta dedos/falanges de derecha a izquierda (deja muñón corto)
// dmg >= 5 -> corta todos los dedos y deja muñón severo
export function updateHandDamage() {
    const dmg = GAME.handDamage;
    const skinBase = 0xe8c3a3;
    const cutWoundColor = 0x9e0b1f;

    if (GAME.wristMesh && GAME.wristMesh.material) {
        GAME.wristMesh.material.color.setHex(dmg >= 5 ? 0x6e1a24 : skinBase);
    }
    if (GAME.palmMesh && GAME.palmMesh.material) {
        GAME.palmMesh.material.color.setHex(dmg >= 5 ? 0x7a1c28 : skinBase);
    }

    const totalFingers = GAME.fingerMeshes.length;
    GAME.fingerMeshes.forEach((fingerGroup, idx) => {
        if (!fingerGroup || !fingerGroup.userData) return;
        const { nail, wound, segments, joints } = fingerGroup.userData;

        // Resetear estado antes de aplicar daño acumulado
        fingerGroup.visible = true;
        fingerGroup.scale.set(1, 1, 1);
        if (nail) {
            nail.visible = true;
            nail.material.color.setHex(0xfff5f5);
        }
        if (wound) {
            wound.visible = false;
            wound.material.color.setHex(cutWoundColor);
        }
        segments.forEach((s) => {
            s.visible = true;
            s.material.color.setHex(skinBase);
        });
        joints.forEach((j) => {
            j.visible = true;
            j.material.color.setHex(0xd9b392);
        });

        if (dmg >= 1) {
            // Cortar/arrancar uñas progresivamente
            const nailsCutCount = Math.min(totalFingers, dmg);
            if (idx >= totalFingers - nailsCutCount) {
                if (nail) nail.visible = false;
                if (wound) wound.visible = true;
            }
        }

        if (dmg >= 3) {
            // Cortar dedos/falanges desde los exteriores/meñique hacia dentro
            const cutOrder = [4, 3, 0, 2, 1];
            const fingersToSever = dmg >= 5 ? totalFingers : dmg - 2;
            const severRank = cutOrder.indexOf(idx);

            if (severRank !== -1 && severRank < fingersToSever) {
                if (dmg >= 5) {
                    // Corte profundo: deja solo un pequeño muñón
                    fingerGroup.scale.set(1, 0.25, 1);
                    if (nail) nail.visible = false;
                    if (wound) wound.visible = true;
                    segments.forEach((s, sIdx) => {
                        if (sIdx > 0) s.visible = false;
                        else s.material.color.setHex(cutWoundColor);
                    });
                    joints.forEach((j, jIdx) => {
                        if (jIdx > 0) j.visible = false;
                    });
                } else {
                    // Recorta el dedo a un muñón con herida en el corte
                    fingerGroup.scale.set(1, 0.45, 1);
                    if (nail) nail.visible = false;
                    if (wound) {
                        wound.visible = true;
                        wound.position.y = segments[0].position.y + 0.14;
                    }
                    segments.forEach((s, sIdx) => {
                        if (sIdx > 0) s.visible = false;
                        else s.material.color.setHex(0xc94a57);
                    });
                    joints.forEach((j, jIdx) => {
                        if (jIdx > 0) j.visible = false;
                    });
                }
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
        if (!finger || !finger.visible) return;
        const baseZ = finger.userData && finger.userData.baseRotZ ? finger.userData.baseRotZ : 0;
        const wave = Math.sin(elapsed * 4.5 + idx * 0.7) * 0.06;
        const flex = idx === 1 && GAME.handPokeTimer > 0 ? -0.35 : 0;
        finger.rotation.z = baseZ + wave + flex;
    });
}