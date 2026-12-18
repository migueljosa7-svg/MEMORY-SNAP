import * as THREE from 'three';
import { GAME, TABLE_SURFACE_Y } from './state.js';

const SHARED_PARTICLE_GEO = new THREE.OctahedronGeometry(0.095, 0);
const HC_COLORS = [0xff0044, 0xc90a28, 0x7a0018];
const CALM_COLORS = [0xf1c40f, 0x2ecc71, 0x3498db];

export function spPart3D(count, type, origin = null) {
    if (!GAME.scene) return;
    const isHc = type === 'hc' || type === 'blood';
    const palette = isHc ? HC_COLORS : CALM_COLORS;

    for (let i = 0; i < count; i++) {
        const colorHex = palette[Math.floor(Math.random() * palette.length)];
        const material = new THREE.MeshStandardMaterial({
            color: colorHex,
            emissive: isHc ? 0x4a0010 : 0x1a1a00,
            roughness: 0.3,
            metalness: 0.25,
            transparent: true,
            opacity: 1
        });

        const particle = new THREE.Mesh(SHARED_PARTICLE_GEO, material);
        particle.castShadow = true;

        if (origin) {
            particle.position.set(
                origin.x + (Math.random() - 0.5) * 0.55,
                origin.y + (Math.random() - 0.5) * 0.45,
                origin.z + (Math.random() - 0.5) * 0.35
            );
        } else {
            particle.position.set(
                (Math.random() - 0.5) * 6.5,
                1.8 + Math.random() * 2.5,
                (Math.random() - 0.5) * 4.5
            );
        }

        const speed = type === 'blood' ? 4.2 : 6.8;
        particle.userData = {
            vx: (Math.random() - 0.5) * speed,
            vy: (type === 'blood' ? 1.2 : 1.5) + Math.random() * 3.4,
            vz: (Math.random() - 0.5) * speed * 0.85,
            rx: (Math.random() - 0.5) * 9,
            ry: (Math.random() - 0.5) * 9,
            life: 1,
            decay: Math.random() * 0.45 + 0.38,
            baseScale: type === 'blood' ? 0.65 : isHc ? 1.1 : 0.85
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
            d.vy = Math.abs(d.vy) * 0.45;
            d.vx *= 0.8;
            d.vz *= 0.8;
        }

        if (p.material) p.material.opacity = Math.max(0, d.life);
        p.scale.setScalar(Math.max(0.01, d.life * (d.baseScale || 1)));

        if (d.life <= 0) {
            GAME.scene.remove(p);
            if (p.material) p.material.dispose();
            return false;
        }
        return true;
    });
}