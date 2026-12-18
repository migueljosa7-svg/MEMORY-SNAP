import * as THREE from 'three';
import { GAME, TABLE_SURFACE_Y } from './state.js';

// Geometrías compartidas para evitar crear/destruir geometrías en cada ráfaga
const SHARED_PARTICLE_GEO = new THREE.OctahedronGeometry(0.1, 0);
const HC_COLORS = [0xff0055, 0xff4d94, 0xc90a28];
const CALM_COLORS = [0xf1c40f, 0x2ecc71, 0x3498db];

export function spPart3D(count, type) {
    if (!GAME.scene) return;
    const isHc = type === 'hc';
    const palette = isHc ? HC_COLORS : CALM_COLORS;

    for (let i = 0; i < count; i++) {
        const colorHex = palette[Math.floor(Math.random() * palette.length)];
        const material = new THREE.MeshStandardMaterial({
            color: colorHex,
            emissive: isHc ? 0x550018 : 0x1a1a00,
            roughness: 0.32,
            metalness: 0.35,
            transparent: true,
            opacity: 1
        });

        const particle = new THREE.Mesh(SHARED_PARTICLE_GEO, material);
        particle.castShadow = true;
        particle.position.set(
            (Math.random() - 0.5) * 6.5,
            1.8 + Math.random() * 2.5,
            (Math.random() - 0.5) * 4.5
        );
        particle.userData = {
            vx: (Math.random() - 0.5) * 6.8,
            vy: 1.5 + Math.random() * 3.8,
            vz: (Math.random() - 0.5) * 5.6,
            rx: (Math.random() - 0.5) * 8,
            ry: (Math.random() - 0.5) * 8,
            life: 1,
            decay: Math.random() * 0.45 + 0.35,
            baseScale: isHc ? 1.15 : 0.85
        };
        particle.scale.setScalar(particle.userData.baseScale);

        GAME.scene.add(particle);
        GAME.particleMeshes.push(particle);
    }
}

export function updateParticlesAnimation(dt) {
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
        p.scale.setScalar(Math.max(0.01, d.life * (d.baseScale || 1)));

        if (d.life <= 0) {
            GAME.scene.remove(p);
            if (p.material) p.material.dispose();
            return false;
        }
        return true;
    });
}