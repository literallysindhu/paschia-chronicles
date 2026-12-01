import * as THREE from 'three';
import { PointerLockControls } from 'three/examples/jsm/controls/PointerLockControls.js';
import { EYE_HEIGHT } from '../config';
import { Collider, collide } from './Collision';
import { IceSurfaceQuery } from '../entities/forest/IceSurface';
import { WOOD_TUNING } from '../data/forestConfig';

const PLAYER_RADIUS = 0.28;
const COLLISION_SKIN = 0.02;

export type FloorHeightSampler = (position: THREE.Vector3, currentFootY: number) => number;
export type SurfacePhysicsSampler = (position: THREE.Vector3) => IceSurfaceQuery;

export class Player {
  controls: PointerLockControls;
  keys = new Set<string>();
  enabled = true;
  velocity = new THREE.Vector3();
  private footY = 0;
  private jumpHeight = 0;
  private jumpVelocity = 0;
  private jumpQueued = false;
  private iceVelX = 0;
  private iceVelZ = 0;
  private thinIceHintTimer = 0;
  private readonly fwdScratch = new THREE.Vector3();
  private readonly rightScratch = new THREE.Vector3();
  private readonly upVec = new THREE.Vector3(0, 1, 0);
  private readonly oldPosScratch = new THREE.Vector3();
  private readonly testPosScratch = new THREE.Vector3();

  constructor(camera: THREE.PerspectiveCamera, element: HTMLElement) {
    this.controls = new PointerLockControls(camera, element);
    camera.position.set(0, EYE_HEIGHT, 7);
    addEventListener('keydown', e => {
      this.keys.add(e.code);
      if (e.code === 'Space' && !e.repeat && this.enabled && this.controls.isLocked) {
        e.preventDefault();
        this.jumpQueued = true;
      }
    });
    addEventListener('keyup', e => this.keys.delete(e.code));
    addEventListener('blur', () => this.keys.clear());
  }

  /** Immediately aligns the player's vertical foot & eye height after teleports or debug jumps. */
  snapToFloor(sampleFloor?: FloorHeightSampler, explicitFootY?: number) {
    const p = this.controls.object.position;
    this.footY = explicitFootY ?? (sampleFloor ? sampleFloor(p, Math.max(0, p.y - EYE_HEIGHT)) : 0);
    p.y = this.footY + EYE_HEIGHT;
    this.jumpHeight = 0;
    this.jumpVelocity = 0;
    this.jumpQueued = false;
    this.iceVelX = 0;
    this.iceVelZ = 0;
    this.velocity.set(0, 0, 0);
  }

  update(
    dt: number,
    colliders: Collider[],
    sampleFloor?: FloorHeightSampler,
    sampleSurface?: SurfacePhysicsSampler,
    onThinIcePush?: () => void
  ) {
    if (!this.enabled || !this.controls.isLocked) {
      this.velocity.set(0, 0, 0);
      if (!this.controls.isLocked) {
        this.jumpQueued = false;
        this.jumpVelocity = 0;
        this.jumpHeight = 0;
        this.controls.object.position.y = this.footY + EYE_HEIGHT;
      }
      return;
    }
    const safeDt = Math.min(0.05, Math.max(0.001, dt));
    const forward = Number(this.keys.has('KeyW')) - Number(this.keys.has('KeyS'));
    const side = Number(this.keys.has('KeyD')) - Number(this.keys.has('KeyA'));
    const p = this.controls.object.position;

    if (this.jumpQueued && this.jumpHeight === 0) this.jumpVelocity = 4.8;
    this.jumpQueued = false;
    if (this.jumpVelocity !== 0 || this.jumpHeight > 0) {
      this.jumpVelocity -= 14 * safeDt;
      this.jumpHeight += this.jumpVelocity * safeDt;
      if (this.jumpHeight <= 0) {
        this.jumpHeight = 0;
        this.jumpVelocity = 0;
      }
    }

    if (this.thinIceHintTimer > 0) this.thinIceHintTimer = Math.max(0, this.thinIceHintTimer - safeDt);

    const surface = sampleSurface ? sampleSurface(p) : null;

    if (surface && (surface.onThickIce || surface.onThinIce)) {
      this.velocity.set(0, 0, 0);
      // Compute world-space XZ movement direction from camera facing
      this.controls.object.getWorldDirection(this.fwdScratch);
      this.fwdScratch.y = 0;
      if (this.fwdScratch.lengthSq() > 1e-5) this.fwdScratch.normalize();
      this.rightScratch.crossVectors(this.fwdScratch, this.upVec).normalize();

      const inputX = this.fwdScratch.x * forward + this.rightScratch.x * side;
      const inputZ = this.fwdScratch.z * forward + this.rightScratch.z * side;
      const inputLen = Math.hypot(inputX, inputZ);

      if (surface.onThinIce) {
        // Gentle soft-barrier pushback out of thin ice (no death, no game over)
        this.iceVelX = surface.pushX * WOOD_TUNING.thinIcePushStrength;
        this.iceVelZ = surface.pushZ * WOOD_TUNING.thinIcePushStrength;
        if (this.thinIceHintTimer <= 0) {
          this.thinIceHintTimer = WOOD_TUNING.thinIceHintCooldown;
          onThinIcePush?.();
        }
      } else {
        // Walkable thick ice: smooth reduced-friction glide & momentum decay
        if (inputLen > 0.01) {
          const nx = inputX / inputLen;
          const nz = inputZ / inputLen;
          const sprintBoost = this.keys.has('ShiftLeft') || this.keys.has('ShiftRight') ? 1.2 : 1;
          this.iceVelX += nx * WOOD_TUNING.iceAcceleration * sprintBoost * dt;
          this.iceVelZ += nz * WOOD_TUNING.iceAcceleration * sprintBoost * dt;
        }
        const damp = Math.exp(-WOOD_TUNING.iceFrictionDamping * dt);
        this.iceVelX *= damp;
        this.iceVelZ *= damp;
        const speed = Math.hypot(this.iceVelX, this.iceVelZ);
        const sprinting = this.keys.has('ShiftLeft') || this.keys.has('ShiftRight');
        const maxSpeed = WOOD_TUNING.iceMaxSpeed * (sprinting ? 1.16 : 1);
        if (speed > maxSpeed) {
          const s = maxSpeed / speed;
          this.iceVelX *= s;
          this.iceVelZ *= s;
        }
      }

      const moveDist = Math.hypot(this.iceVelX, this.iceVelZ) * dt;
      const steps = Math.max(1, Math.ceil(moveDist / 0.08));
      const dxStep = (this.iceVelX * dt) / steps;
      const dzStep = (this.iceVelZ * dt) / steps;

      for (let i = 0; i < steps; i++) {
        const oldX = p.x;
        const oldFootX = this.footY;
        p.x += dxStep;
        const nextFootX = sampleFloor ? sampleFloor(p, this.footY) : 0;
        this.testPosScratch.set(p.x, nextFootX + EYE_HEIGHT, p.z);
        if (collide(this.testPosScratch, colliders, PLAYER_RADIUS + COLLISION_SKIN)) {
          p.x = oldX;
          this.footY = oldFootX;
          this.iceVelX = 0;
        } else {
          this.footY = nextFootX;
        }

        const oldZ = p.z;
        const oldFootZ = this.footY;
        p.z += dzStep;
        const nextFootZ = sampleFloor ? sampleFloor(p, this.footY) : 0;
        this.testPosScratch.set(p.x, nextFootZ + EYE_HEIGHT, p.z);
        if (collide(this.testPosScratch, colliders, PLAYER_RADIUS + COLLISION_SKIN)) {
          p.z = oldZ;
          this.footY = oldFootZ;
          this.iceVelZ = 0;
        } else {
          this.footY = nextFootZ;
        }
      }
    } else {
      // Ease into and out of a walk so starts, stops, and direction changes feel deliberate.
      this.iceVelX *= Math.exp(-10 * dt);
      this.iceVelZ *= Math.exp(-10 * dt);

      this.controls.object.getWorldDirection(this.fwdScratch);
      this.fwdScratch.y = 0;
      if (this.fwdScratch.lengthSq() > 1e-5) this.fwdScratch.normalize();
      this.rightScratch.crossVectors(this.fwdScratch, this.upVec).normalize();
      let inputX = this.fwdScratch.x * forward + this.rightScratch.x * side;
      let inputZ = this.fwdScratch.z * forward + this.rightScratch.z * side;
      const inputLength = Math.hypot(inputX, inputZ);
      if (inputLength > 1) {
        inputX /= inputLength;
        inputZ /= inputLength;
      }

      const sprinting = this.keys.has('ShiftLeft') || this.keys.has('ShiftRight');
      const speed = sprinting ? 5.5 : 3.35;
      // Snappy responsive acceleration (zero sluggish input lag) with smooth stop glide
      const response = 1 - Math.exp(-(inputLength > 0 ? (sprinting ? 15 : 18) : 11) * safeDt);
      this.velocity.x += (inputX * speed - this.velocity.x) * response;
      this.velocity.z += (inputZ * speed - this.velocity.z) * response;
      if (Math.hypot(this.velocity.x, this.velocity.z) < 0.015 && inputLength === 0) {
        this.velocity.x = 0;
        this.velocity.z = 0;
      }

      const moveX = this.velocity.x * safeDt;
      const moveZ = this.velocity.z * safeDt;
      const steps = Math.max(1, Math.min(6, Math.ceil(Math.hypot(moveX, moveZ) / 0.1)));
      const dxStep = moveX / steps;
      const dzStep = moveZ / steps;

      for (let i = 0; i < steps; i++) {
        const oldX = p.x;
        const oldFootX = this.footY;
        p.x += dxStep;
        const nextFootX = sampleFloor ? sampleFloor(p, this.footY) : 0;
        this.testPosScratch.set(p.x, nextFootX + EYE_HEIGHT, p.z);
        if (collide(this.testPosScratch, colliders, PLAYER_RADIUS + COLLISION_SKIN)) {
          p.x = oldX;
          this.footY = oldFootX;
          this.velocity.x = 0;
        } else {
          this.footY = nextFootX;
        }

        const oldZ = p.z;
        const oldFootZ = this.footY;
        p.z += dzStep;
        const nextFootZ = sampleFloor ? sampleFloor(p, this.footY) : 0;
        this.testPosScratch.set(p.x, nextFootZ + EYE_HEIGHT, p.z);
        if (collide(this.testPosScratch, colliders, PLAYER_RADIUS + COLLISION_SKIN)) {
          p.z = oldZ;
          this.footY = oldFootZ;
          this.velocity.z = 0;
        } else {
          this.footY = nextFootZ;
        }
      }
    }

    // Smooth camera vertical easing on terrain, bridge, and stairs
    const targetY = this.footY + EYE_HEIGHT + this.jumpHeight;
    p.y = THREE.MathUtils.lerp(p.y, targetY, 1 - Math.exp(-16 * dt));
    if (Math.abs(p.y - targetY) < 0.002) p.y = targetY;
  }

  lock() {
    this.enabled = true;
    this.controls.lock();
  }

  unlock() {
    this.enabled = false;
    this.jumpQueued = false;
    this.jumpVelocity = 0;
    this.jumpHeight = 0;
    this.velocity.set(0, 0, 0);
    this.iceVelX = 0;
    this.iceVelZ = 0;
    this.controls.unlock();
  }
}
