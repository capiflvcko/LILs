import * as THREE from 'three';
import RAPIER from '@dimforge/rapier3d-compat';

const SPEED = 5;
// Match the town's pedestrians (1.96–2.14) while preserving the artwork's aspect ratio.
const PLAYER_HEIGHT = 2.05;
const ART_SCALE = PLAYER_HEIGHT / 4.8;
const FRONT_VIEW_YAW = 0.58;


type PlayerView = 'front' | 'back' | 'side';

function wrapAngle(angle: number) {
  return THREE.MathUtils.euclideanModulo(angle + Math.PI, Math.PI * 2) - Math.PI;
}

// Pixel bounds in the transparent 1536 × 1024 concept sheet.
// The side profile faces screen right. Each pose shares the same waist and sole line.
const poses = {
  front: { left: 46, right: 366, center: 205 },
  side: { left: 373, right: 592, center: 479 },
  back: { left: 604, right: 925, center: 765 }
};

const sheet = new Image();
export async function loadPlayerArt() {
  sheet.src = new URL('../../refs/main-character-redesign-concept.png', import.meta.url).href;
  await sheet.decode();
}

function createPlayerTexture(view: PlayerView, variant: 'idle' | 'step-left' | 'step-right') {
  const canvas = document.createElement('canvas');
  canvas.width = 240;
  canvas.height = 384;
  const ctx = canvas.getContext('2d')!;
  const { left, right, center } = poses[view];
  const step = variant === 'idle' ? 0 : variant === 'step-left' ? 1 : -1;
  // Shorter legs and a wider upper body match the small overworld portrait.
  const waist = 282;
  const width = (right - left) * 0.64;
  const x = 120 - (center - left) * 0.64;
  const legHeight = canvas.height - waist;
  if (view === 'side') {
    // Trace the street portrait in atlas coordinates, excluding its pavement and shadow.
    ctx.scale(1.68, 1.88);
    ctx.translate(-1150, -197);
    const jacket = new Path2D('M1193 223 L1200 214 1207 206 1221 199 1251 199 1263 205 1273 216 1278 224 1278 250 1273 253 1278 257 1276 273 1265 287 1269 306 1271 329 1260 336 1260 350 1240 361 1196 355 1178 343 1178 318 1191 293 1187 287 1188 273 1204 266 1193 255Z');
    const leg = new Path2D('M1193 347 L1241 349 1239 379 1245 385 1244 398 1239 403 1219 403 1196 391 1196 383 1200 362Z');
    for (const direction of [-1, 1]) {
      ctx.save();
      ctx.translate(1217, 350);
      ctx.rotate(step * direction * 0.36);
      ctx.translate(-1217, -350);
      ctx.clip(leg);
      if (direction < 0) ctx.filter = 'brightness(65%)';
      ctx.drawImage(sheet, 0, 0);
      ctx.restore();
    }
    ctx.clip(jacket);
    ctx.drawImage(sheet, 0, 0);
  } else {
    for (const dir of [-1, 1]) {
      const start = dir < 0 ? left : center;
      const w = dir < 0 ? center - left : right - center;
      const lift = step === dir ? 17 : 0;
      ctx.drawImage(sheet, start, 559, w, 400,
        120 + (start - center) * 0.64, waist - 5, w * 0.64, legHeight + 5 - lift);
    }
  }
  if (view !== 'side') {
    ctx.drawImage(sheet, left, 236, right - left, 335, x, 152, width, waist - 152);
    // Larger mask and a compact torso in the same proportions as the street view.
    ctx.drawImage(sheet, center - 80, 64, 160, 192, 31, 0, 178, 165);
  }
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.magFilter = THREE.NearestFilter;
  return map;
}

export class Player {
  public mesh: THREE.Group;
  public head: THREE.Object3D;
  private readonly world: RAPIER.World;
  private readonly body: RAPIER.RigidBody;
  private readonly collider: RAPIER.Collider;
  private readonly controller: RAPIER.KinematicCharacterController;
  private readonly spriteRig: THREE.Group;
  private readonly spriteMaterial: THREE.MeshBasicMaterial;
  private readonly shadow: THREE.Mesh;
  private readonly baseSpriteScale = new THREE.Vector3(3.15 * ART_SCALE, PLAYER_HEIGHT, 1);
  private readonly frameTextures = {
    front: {
      idle: createPlayerTexture('front', 'idle'),
      stepLeft: createPlayerTexture('front', 'step-left'),
      stepRight: createPlayerTexture('front', 'step-right')
    },
    back: {
      idle: createPlayerTexture('back', 'idle'),
      stepLeft: createPlayerTexture('back', 'step-left'),
      stepRight: createPlayerTexture('back', 'step-right')
    },
    side: {
      idle: createPlayerTexture('side', 'idle'),
      stepLeft: createPlayerTexture('side', 'step-left'),
      stepRight: createPlayerTexture('side', 'step-right')
    }
  };
  private direction = new THREE.Vector3();
  private keys: Record<string, boolean> = {};
  private bobTime = 0;
  private isMoving = false;
  private speedMultiplier = 1;
  private ridingSkateboard = false;
  private clickMoveTarget: THREE.Vector3 | null = null;
  private blockedFrames = 0;
  private activeView: PlayerView = 'front';
  private bodyYaw = FRONT_VIEW_YAW;
  private targetBodyYaw = FRONT_VIEW_YAW;
  private activeViewYaw = FRONT_VIEW_YAW;
  private sideMirror: 1 | -1 = 1;

  constructor(world: RAPIER.World, spawn?: THREE.Vector3) {
    this.world = world;
    this.mesh = new THREE.Group();
    this.head = new THREE.Object3D();
    this.head.position.y = 0.92;
    this.mesh.add(this.head);

    this.shadow = new THREE.Mesh(
      new THREE.CircleGeometry(1.12 * ART_SCALE, 24),
      new THREE.MeshBasicMaterial({ color: 0x2d2319, transparent: true, opacity: 0.26 })
    );
    this.shadow.rotation.x = -Math.PI / 2;
    this.shadow.rotation.z = 0.55;
    this.shadow.position.set(0, -0.73, 0);
    this.mesh.add(this.shadow);

    const planeGeometry = new THREE.PlaneGeometry(this.baseSpriteScale.x, this.baseSpriteScale.y);
    planeGeometry.translate(0, this.baseSpriteScale.y / 2, 0);
    this.spriteRig = new THREE.Group();
    this.spriteMaterial = new THREE.MeshBasicMaterial({
      map: this.frameTextures.front.idle,
      alphaTest: 0.72,
      side: THREE.DoubleSide,
      toneMapped: false
    });
    this.spriteRig.add(new THREE.Mesh(planeGeometry, this.spriteMaterial));
    this.mesh.add(this.spriteRig);
    this.shadow.renderOrder = 18;

    const start = spawn ?? new THREE.Vector3(0, 1, 0);
    const bodyDesc = RAPIER.RigidBodyDesc.kinematicPositionBased().setTranslation(start.x, start.y, start.z);
    this.body = world.createRigidBody(bodyDesc);
    const colliderDesc = RAPIER.ColliderDesc.capsule(0.5, 0.24).setActiveCollisionTypes(
      RAPIER.ActiveCollisionTypes.ALL
    );
    this.collider = world.createCollider(colliderDesc, this.body);
    this.controller = world.createCharacterController(0.08);
    this.controller.setUp({ x: 0, y: 1, z: 0 });
    this.controller.setSlideEnabled(true);
    this.controller.enableAutostep(0.55, 0.4, false);

    window.addEventListener('keydown', e => (this.keys[e.key.toLowerCase()] = true));
    window.addEventListener('keyup', e => (this.keys[e.key.toLowerCase()] = false));
  }

  setPosition(pos: THREE.Vector3) {
    this.body.setTranslation({ x: pos.x, y: pos.y, z: pos.z }, true);
    this.body.setNextKinematicTranslation({ x: pos.x, y: pos.y, z: pos.z });
    this.mesh.position.copy(pos);
  }

  setClickMoveTarget(target: THREE.Vector3 | null) {
    this.clickMoveTarget = target ? target.clone() : null;
  }

  setSpeedMultiplier(multiplier: number) {
    this.speedMultiplier = multiplier;
  }

  setRidingSkateboard(riding: boolean) {
    this.ridingSkateboard = riding;
  }

  halt() {
    this.direction.set(0, 0, 0);
    this.isMoving = false;
    this.blockedFrames = 0;
    const current = this.body.translation();
    this.body.setNextKinematicTranslation({ x: current.x, y: current.y, z: current.z });
  }

  private isPressed(...keys: string[]) {
    return keys.some(key => this.keys[key]);
  }

  getFacingYaw() {
    return this.bodyYaw;
  }

  private updateSpriteView(cameraQuaternion?: THREE.Quaternion) {
    if (!cameraQuaternion) {
      return;
    }

    const playerToCamera = new THREE.Vector3(0, 0, 1).applyQuaternion(cameraQuaternion);
    playerToCamera.y = 0;
    if (playerToCamera.lengthSq() < 0.0001) {
      return;
    }

    playerToCamera.normalize();
    const yaw = Math.atan2(playerToCamera.x, playerToCamera.z);
    this.activeViewYaw = yaw;
    const relativeYaw = wrapAngle(yaw - this.bodyYaw);
    const absRelativeYaw = Math.abs(relativeYaw);

    if (absRelativeYaw <= Math.PI / 4) {
      this.activeView = 'front';

      this.sideMirror = 1;
      return;
    }

    if (absRelativeYaw >= (Math.PI * 3) / 4) {
      this.activeView = 'back';

      this.sideMirror = 1;
      return;
    }

    this.activeView = 'side';

    this.sideMirror = relativeYaw > 0 ? -1 : 1;
  }

  update(cameraQuaternion?: THREE.Quaternion) {
    this.updateSpriteView(cameraQuaternion);
    this.direction.set(0, 0, 0);
    const current = this.body.translation();
    const hasManualInput =
      this.isPressed('arrowup', 'w') ||
      this.isPressed('arrowdown', 's') ||
      this.isPressed('arrowleft', 'a') ||
      this.isPressed('arrowright', 'd');

    if (hasManualInput && cameraQuaternion) {
      const forward = new THREE.Vector3(0, 0, -1).applyQuaternion(cameraQuaternion);
      const right = new THREE.Vector3(1, 0, 0).applyQuaternion(cameraQuaternion);

      forward.y = 0;
      right.y = 0;
      forward.normalize();
      right.normalize();

      if (this.isPressed('arrowup', 'w')) this.direction.add(forward);
      if (this.isPressed('arrowdown', 's')) this.direction.sub(forward);
      if (this.isPressed('arrowleft', 'a')) this.direction.sub(right);
      if (this.isPressed('arrowright', 'd')) this.direction.add(right);
    } else if (hasManualInput) {
      if (this.isPressed('arrowup', 'w')) this.direction.z -= 1;
      if (this.isPressed('arrowdown', 's')) this.direction.z += 1;
      if (this.isPressed('arrowleft', 'a')) this.direction.x -= 1;
      if (this.isPressed('arrowright', 'd')) this.direction.x += 1;
    } else if (this.clickMoveTarget) {
      this.direction.set(
        this.clickMoveTarget.x - current.x,
        0,
        this.clickMoveTarget.z - current.z
      );
      if (this.direction.lengthSq() < 0.2) {
        this.clickMoveTarget = null;
        this.direction.set(0, 0, 0);
      }
    }

    if (hasManualInput) {
      this.clickMoveTarget = null;
    }

    this.direction.normalize();
    const desiredStep = this.direction.clone().multiplyScalar(
      SPEED * this.speedMultiplier * this.world.timestep
    );

    this.controller.computeColliderMovement(this.collider, desiredStep, undefined, undefined, candidate => {
      if (candidate.handle === this.collider.handle) {
        return false;
      }

      const parentTag = candidate.parent()?.userData;
      return parentTag !== 'ground' && parentTag !== 'npc';
    });

    const correctedStep = this.controller.computedMovement();
    const correctedMovement = new THREE.Vector3(correctedStep.x, 0, correctedStep.z);
    const nextPosition = {
      x: current.x + correctedMovement.x,
      y: current.y,
      z: current.z + correctedMovement.z
    };
    this.body.setNextKinematicTranslation(nextPosition);

    this.isMoving = correctedMovement.lengthSq() > 0.00001;
    if (this.isMoving) {
      this.targetBodyYaw = Math.atan2(correctedMovement.x, correctedMovement.z);
    }
    this.bodyYaw = wrapAngle(this.bodyYaw + wrapAngle(this.targetBodyYaw - this.bodyYaw) * 0.22);

    if (this.clickMoveTarget && this.direction.lengthSq() > 0) {
      if (this.isMoving) {
        this.blockedFrames = 0;
      } else {
        this.blockedFrames += 1;
        if (this.blockedFrames > 8) {
          this.clickMoveTarget = null;
          this.blockedFrames = 0;
        }
      }
    } else {
      this.blockedFrames = 0;
    }
  }

  syncVisual() {
    const t = this.body.translation();
    this.mesh.position.set(t.x, t.y, t.z);

    if (this.isMoving) {
      this.bobTime += 0.28;
    } else {
      this.bobTime += 0.08;
    }

    const bobStrength = this.ridingSkateboard ? (this.isMoving ? 0.025 : 0.008) : this.isMoving ? 0.06 : 0.02;
    const rideLift = this.ridingSkateboard ? 0.08 : 0;
    const bob = Math.sin(this.bobTime) * bobStrength * ART_SCALE;
    const walkSway = this.isMoving ? Math.sin(this.bobTime * 0.5) * 0.03 : 0;
    const stridePhase = Math.sin(this.bobTime);
    const hipShift = this.isMoving ? stridePhase * 0.05 * ART_SCALE : 0;
    const walkTurn = this.isMoving ? stridePhase * 0.016 : 0;
    this.head.position.y = 0.92 + rideLift + bob * 0.35;
    this.head.position.x = -hipShift * 0.18;
    this.spriteRig.position.set(hipShift, -0.73 + rideLift + bob, walkSway);
    this.spriteRig.rotation.y = this.activeViewYaw + walkTurn;
    this.spriteRig.scale.set(
      this.activeView === 'side' ? this.sideMirror : 1,
      1 + (this.ridingSkateboard ? 0.02 : 0),
      1
    );
    this.shadow.scale.set(1 - Math.abs(bob) * 0.6, 0.94, 1);
    this.shadow.rotation.z = 0.55;
    (this.shadow.material as THREE.MeshBasicMaterial).opacity = this.ridingSkateboard ? 0.22 : 0.54;

    const activeFrames = this.frameTextures[this.activeView];
    const walking = this.isMoving && !this.ridingSkateboard;
    this.spriteMaterial.map = !walking || Math.abs(stridePhase) < 0.38
      ? activeFrames.idle
      : stridePhase > 0 ? activeFrames.stepLeft : activeFrames.stepRight;
  }
}
