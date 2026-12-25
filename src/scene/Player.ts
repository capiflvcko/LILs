import { createPlayerModel } from './PlayerModel';
import * as THREE from 'three';
import RAPIER from '@dimforge/rapier3d-compat';

const SPEED = 5;
// Match the town's pedestrians (1.96–2.14) while preserving the artwork's aspect ratio.
const PLAYER_HEIGHT = 2.05;
const ART_SCALE = PLAYER_HEIGHT / 4.8;
const FRONT_VIEW_YAW = 0.29;



function wrapAngle(angle: number) {
  return THREE.MathUtils.euclideanModulo(angle + Math.PI, Math.PI * 2) - Math.PI;
}

export class Player {
  public mesh: THREE.Group;
  public head: THREE.Object3D;
  private readonly world: RAPIER.World;
  private readonly body: RAPIER.RigidBody;
  private readonly collider: RAPIER.Collider;
  private readonly controller: RAPIER.KinematicCharacterController;
  private readonly model = createPlayerModel(PLAYER_HEIGHT);
  private readonly shadow: THREE.Mesh;
  private direction = new THREE.Vector3();
  private keys: Record<string, boolean> = {};
  private bobTime = 0;
  private isMoving = false;
  private speedMultiplier = 1;
  private ridingSkateboard = false;
  private clickMoveTarget: THREE.Vector3 | null = null;
  private blockedFrames = 0;
  private bodyYaw = FRONT_VIEW_YAW;
  private targetBodyYaw = FRONT_VIEW_YAW;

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

    this.mesh.add(this.model.root);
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

  update(cameraQuaternion?: THREE.Quaternion) {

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

    const walking = this.isMoving && !this.ridingSkateboard;
    const lift = this.ridingSkateboard ? 0.08 : 0;
    this.model.root.position.y = -0.73 + lift;
    this.model.animate(this.bodyYaw, this.bobTime, walking, this.ridingSkateboard);
    this.head.position.y = 0.92 + lift;
    (this.shadow.material as THREE.MeshBasicMaterial).opacity = this.ridingSkateboard ? 0.22 : 0.54;
  }
}
