import * as THREE from 'three';
import RAPIER from '@dimforge/rapier3d-compat';
import { Player, loadPlayerArt } from './Player';
import { loadWorld } from './World';
import { CameraManager } from './CameraManager';



function resizeRenderer(renderer: THREE.WebGLRenderer) {
  const width = Math.max(320, Math.floor(window.innerWidth));
  const height = Math.max(180, Math.floor(window.innerHeight));

  renderer.setSize(width, height, false);
  renderer.domElement.style.width = `${window.innerWidth}px`;
  renderer.domElement.style.height = `${window.innerHeight}px`;
}

export async function initScene() {
  await Promise.all([RAPIER.init(), loadPlayerArt()]);
  const scene = new THREE.Scene();
  const renderer = new THREE.WebGLRenderer({ antialias: false });
  renderer.setPixelRatio(Math.min(1.5, window.devicePixelRatio));
  resizeRenderer(renderer);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.BasicShadowMap;
  renderer.domElement.style.imageRendering = 'pixelated';
  document.body.appendChild(renderer.domElement);

  const gravity = { x: 0, y: -9.81, z: 0 };
  const rapierWorld = new RAPIER.World(gravity);

  const { spawn, tick, interaction } = await loadWorld(scene, rapierWorld);

  const player = new Player(rapierWorld, spawn);
  scene.add(player.mesh);

  const cameraManager = new CameraManager(player);

  window.addEventListener('resize', () => {
    cameraManager.handleResize();
    resizeRenderer(renderer);
  });

  return {
    scene,
    renderer,
    player,
    rapierWorld,
    cameraManager,
    worldTick: tick,
    worldInteraction: interaction
  };
}
