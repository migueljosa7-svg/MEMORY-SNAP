import * as THREE from 'three';
import { GAME, TABLE_SURFACE_Y, getCanvasSize } from './state.js';

const lookTarget = new THREE.Vector3(0, -0.35, 0);

export function createStagePBR() {
    if (!GAME.scene) return;
    if (GAME.stageGroup) {
        GAME.scene.remove(GAME.stageGroup);
    }

    GAME.stageGroup = new THREE.Group();

    const topGeo = new THREE.BoxGeometry(16, 0.5, 11);
    const topMat = new THREE.MeshStandardMaterial({
        color: 0x3a2e2e,
        roughness: 0.62,
        metalness: 0.12
    });
    GAME.tableTopMesh = new THREE.Mesh(topGeo, topMat);
    GAME.tableTopMesh.position.set(0, TABLE_SURFACE_Y - 0.25, 0);
    GAME.tableTopMesh.receiveShadow = true;
    GAME.stageGroup.add(GAME.tableTopMesh);

    const trimGeo = new THREE.BoxGeometry(16.35, 0.14, 11.35);
    const trimMat = new THREE.MeshStandardMaterial({
        color: 0x252d37,
        roughness: 0.35,
        metalness: 0.6
    });
    GAME.tableTrimMesh = new THREE.Mesh(trimGeo, trimMat);
    GAME.tableTrimMesh.position.set(0, TABLE_SURFACE_Y - 0.45, 0);
    GAME.tableTrimMesh.receiveShadow = true;
    GAME.stageGroup.add(GAME.tableTrimMesh);

    const pillarGeo = new THREE.CylinderGeometry(0.36, 0.42, 8.8, 16);
    const pillarMat = new THREE.MeshStandardMaterial({
        color: 0x2a313b,
        roughness: 0.48,
        metalness: 0.35
    });
    const pillarCoords = [
        [-7.4, 2.3, -4.8],
        [7.4, 2.3, -4.8],
        [-7.4, 2.3, 4.2],
        [7.4, 2.3, 4.2]
    ];
    pillarCoords.forEach(([px, py, pz]) => {
        const pillar = new THREE.Mesh(pillarGeo, pillarMat);
        pillar.position.set(px, py, pz);
        pillar.castShadow = true;
        pillar.receiveShadow = true;
        GAME.stageGroup.add(pillar);
    });

    const flashGeo = new THREE.PlaneGeometry(36, 24);
    const flashMat = new THREE.MeshBasicMaterial({
        color: 0xff004c,
        transparent: true,
        opacity: 0,
        depthWrite: false
    });
    GAME.cutFlashMesh = new THREE.Mesh(flashGeo, flashMat);
    GAME.cutFlashMesh.position.set(0, 1.5, 3.5);
    GAME.stageGroup.add(GAME.cutFlashMesh);

    GAME.scene.add(GAME.stageGroup);
}

export function applyAtmosphere(hardcore, immediate = false) {
    if (!GAME.scene) return;
    const targetBg = new THREE.Color(hardcore ? 0x12030b : 0xede6d8);
    const targetFog = new THREE.Color(hardcore ? 0x1a0410 : 0xede6d8);

    if (immediate || !GAME.scene.background) {
        GAME.scene.background = targetBg.clone();
    } else {
        GAME.scene.background.lerp(targetBg, 0.08);
    }

    if (!GAME.scene.fog) {
        GAME.scene.fog = new THREE.Fog(targetFog.getHex(), 9, 28);
    } else if (immediate) {
        GAME.scene.fog.color.copy(targetFog);
    } else {
        GAME.scene.fog.color.lerp(targetFog, 0.08);
    }

    if (GAME.ambientLight) {
        const targetAmb = hardcore ? 0.45 : 0.72;
        GAME.ambientLight.intensity += (targetAmb - GAME.ambientLight.intensity) * (immediate ? 1 : 0.12);
        GAME.ambientLight.color.lerp(new THREE.Color(hardcore ? 0xff4d79 : 0xffffff), immediate ? 1 : 0.12);
    }

    if (GAME.keyLight) {
        const targetKey = hardcore ? 1.25 : 0.95;
        GAME.keyLight.intensity += (targetKey - GAME.keyLight.intensity) * (immediate ? 1 : 0.12);
        GAME.keyLight.color.lerp(new THREE.Color(hardcore ? 0xff1e56 : 0xfff8eb), immediate ? 1 : 0.12);
    }

    if (GAME.hcLight) {
        const targetHc = hardcore ? 3.2 : 0.0;
        GAME.hcLight.intensity += (targetHc - GAME.hcLight.intensity) * (immediate ? 1 : 0.15);
    }

    if (GAME.tableTopMesh && GAME.tableTopMesh.material) {
        GAME.tableTopMesh.material.color.lerp(
            new THREE.Color(hardcore ? 0x240914 : 0x3a2e2e),
            immediate ? 1 : 0.1
        );
    }

    if (GAME.tableTrimMesh && GAME.tableTrimMesh.material) {
        GAME.tableTrimMesh.material.color.lerp(
            new THREE.Color(hardcore ? 0xff0055 : 0x252d37),
            immediate ? 1 : 0.1
        );
    }
}

export function initThree(onRestore) {
    const canvas = GAME.canvas;
    if (!canvas) return;

    const { width, height } = getCanvasSize();

    GAME.scene = new THREE.Scene();
    GAME.camera = new THREE.PerspectiveCamera(45, width / height, 0.1, 100);
    GAME.camera.position.set(0, 2.3, 9.8);
    lookTarget.set(0, -0.35, 0);
    GAME.camera.lookAt(lookTarget);

    if (!GAME.renderer) {
        GAME.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
        GAME.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
        GAME.renderer.shadowMap.enabled = true;
        GAME.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
        GAME.renderer.toneMapping = THREE.ACESFilmicToneMapping;
        GAME.renderer.toneMappingExposure = 1.08;
    }
    GAME.renderer.setSize(width, height, false);

    GAME.raycaster = new THREE.Raycaster();
    GAME.pointer = new THREE.Vector2();

    GAME.ambientLight = new THREE.AmbientLight(0xffffff, 0.72);
    GAME.scene.add(GAME.ambientLight);

    GAME.keyLight = new THREE.DirectionalLight(0xfff8eb, 0.95);
    GAME.keyLight.position.set(4.5, 9.5, 6);
    GAME.keyLight.castShadow = true;
    GAME.keyLight.shadow.mapSize.width = 1024;
    GAME.keyLight.shadow.mapSize.height = 1024;
    GAME.keyLight.shadow.camera.near = 0.5;
    GAME.keyLight.shadow.camera.far = 25;
    GAME.scene.add(GAME.keyLight);

    GAME.rimLight = new THREE.DirectionalLight(0x6c8cff, 0.35);
    GAME.rimLight.position.set(-5, 4, -4);
    GAME.scene.add(GAME.rimLight);

    GAME.hcLight = new THREE.PointLight(0xff0055, 0, 18);
    GAME.hcLight.position.set(0, 2.2, 2.5);
    GAME.scene.add(GAME.hcLight);

    createStagePBR();
    applyAtmosphere(GAME.isHardcore, true);

    canvas.addEventListener('webglcontextlost', (e) => {
        e.preventDefault();
    });
    canvas.addEventListener('webglcontextrestored', () => {
        if (typeof onRestore === 'function') onRestore();
    });
}

export function updateCameraAndFlash(dt, elapsed) {
    if (!GAME.camera) return;

    const px = GAME.pointer ? GAME.pointer.x : 0;
    const py = GAME.pointer ? GAME.pointer.y : 0;

    let shakeX = 0;
    let shakeY = 0;
    if (GAME.cameraShake > 0) {
        GAME.cameraShake = Math.max(0, GAME.cameraShake - dt * 1.4);
        shakeX = (Math.random() - 0.5) * GAME.cameraShake;
        shakeY = (Math.random() - 0.5) * GAME.cameraShake;
    }

    let desiredX = px * 0.65 + shakeX;
    let desiredY = (GAME.isHardcore ? 2.75 : 2.3) + py * 0.4 + Math.cos(elapsed * 1.4) * 0.04 + shakeY;
    let desiredZ = GAME.isHardcore ? 9.1 : 9.8;
    let desiredLookX = 0;
    let desiredLookY = -0.35;
    let desiredLookZ = 0;

    if (GAME.tearZoomTimer > 0) {
        GAME.tearZoomTimer = Math.max(0, GAME.tearZoomTimer - dt);
        const zoomCurve = Math.sin((GAME.tearZoomTimer / 0.85) * Math.PI);
        const focus = GAME.tearFocusPos || new THREE.Vector3(0, -1.0, 1.85);
        desiredX = focus.x * 0.65 + shakeX * 1.25;
        desiredY = focus.y + 0.55 + shakeY * 1.25;
        desiredZ = THREE.MathUtils.lerp(9.8, 4.9, zoomCurve);
        desiredLookX = THREE.MathUtils.lerp(0, focus.x * 0.7, zoomCurve);
        desiredLookY = THREE.MathUtils.lerp(-0.35, focus.y + 0.15, zoomCurve);
        desiredLookZ = THREE.MathUtils.lerp(0, focus.z * 0.5, zoomCurve);
    }

    const camLerp = Math.min(1, dt * 8.5);
    GAME.camera.position.x += (desiredX - GAME.camera.position.x) * camLerp;
    GAME.camera.position.y += (desiredY - GAME.camera.position.y) * camLerp;
    GAME.camera.position.z += (desiredZ - GAME.camera.position.z) * camLerp;

    lookTarget.x += (desiredLookX - lookTarget.x) * camLerp;
    lookTarget.y += (desiredLookY - lookTarget.y) * camLerp;
    lookTarget.z += (desiredLookZ - lookTarget.z) * camLerp;
    GAME.camera.lookAt(lookTarget);

    if (GAME.cutFlashMesh && GAME.cutFlashMesh.material) {
        GAME.cutFlashOpacity = Math.max(0, GAME.cutFlashOpacity - dt * 1.6);
        GAME.cutFlashMesh.material.opacity = GAME.cutFlashOpacity;
    }

    applyAtmosphere(GAME.isHardcore, false);
}