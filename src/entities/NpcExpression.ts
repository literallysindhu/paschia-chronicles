import * as THREE from 'three';
import { Character3D } from './Character3D';
import { getGlowHaloTexture, NpcExpressionState } from '../game/Textures';

export type NpcGestureName =
  | 'nod'
  | 'bow'
  | 'wave'
  | 'shrug'
  | 'hand-to-chest'
  | 'lean-forward'
  | 'turn-to-face'
  | 'hop-of-joy';

export type PropSlot = 'left' | 'right';

interface PropTween {
  prop: THREE.Object3D;
  slot: PropSlot;
  fromWorld: THREE.Vector3;
  elapsed: number;
  duration: number;
  resolve: () => void;
}

/**
 * Reusable 3D NPC Expression, Articulated Gesture, Real 3D Hand-Prop & Waypoint-Walk controller
 * built directly on top of Character3D.
 * Props attach directly into the character's 3D left & right mitten palms so handles never float!
 */
export class NpcExpression {
  readonly sprite: Character3D;
  readonly npcId: 'arthur' | 'shopkeeper' | 'rashia';
  readonly basePosition = new THREE.Vector3();

  private readonly scene: THREE.Scene;
  private readonly happyAura?: THREE.Sprite;
  private readonly attachedProps = new Map<THREE.Object3D, PropSlot>();
  private propTweens: PropTween[] = [];

  private state: NpcExpressionState;
  private age = 0;
  private walkPhase = 0;
  private walkSpeedMultiplier = 1;
  private readonly defaultYaw: number;

  private gesture: { name: NpcGestureName; elapsed: number; duration: number } | null = null;
  private walkState: {
    path: THREE.Vector3[];
    segment: number;
    speed: number;
    stepTimer: number;
    onStep?: (pos: THREE.Vector3) => void;
    resolve: (arrived: boolean) => void;
  } | null = null;

  constructor(
    scene: THREE.Scene,
    npcId: 'arthur' | 'shopkeeper' | 'rashia',
    initialPosition: THREE.Vector3,
    initialState: NpcExpressionState,
    existingChar?: Character3D
  ) {
    this.scene = scene;
    this.npcId = npcId;
    this.state = initialState;
    this.basePosition.copy(initialPosition);
    // Arthur faces the Shopkeeper across the counter; Shopkeeper faces Arthur & customers
    this.defaultYaw = npcId === 'arthur' ? 0.72 : npcId === 'rashia' ? -Math.PI * 0.5 : -2.65;

    this.sprite = existingChar ?? new Character3D(npcId);
    if (!existingChar) {
      this.sprite.position.copy(initialPosition);
      this.sprite.rotation.y = this.defaultYaw;
      scene.add(this.sprite);
    }
    this.sprite.setNpcExpression(npcId, initialState);

    // Faint warm golden glow around Arthur when happy
    if (npcId === 'arthur') {
      this.happyAura = new THREE.Sprite(
        new THREE.SpriteMaterial({
          map: getGlowHaloTexture('rgba(255,232,162,0.48)', 'rgba(255,196,92,0.16)'),
          transparent: true,
          opacity: 0,
          depthWrite: false,
          blending: THREE.AdditiveBlending
        })
      );
      this.happyAura.scale.set(2.3, 2.5, 1);
      this.happyAura.visible = false;
      scene.add(this.happyAura);
    }
  }

  getExpression(): NpcExpressionState {
    return this.state;
  }

  isWalking(): boolean {
    return this.walkState !== null;
  }

  setWalkSpeedMultiplier(mult: number) {
    this.walkSpeedMultiplier = Math.max(0, mult);
  }

  setVisible(visible: boolean) {
    this.sprite.visible = visible;
    if (this.happyAura) this.happyAura.visible = visible && this.state === 'happy';
    if (visible) this.sprite.setOpacity(1);
  }

  /** Smoothly fades the 3D character out (e.g. stepping inside Crooked Cabin's open door). */
  async fadeOut(duration = 0.28): Promise<void> {
    const steps = Math.max(4, Math.round(duration / 0.025));
    for (let i = 1; i <= steps; i++) {
      if (!this.sprite.visible) return;
      this.sprite.setOpacity(Math.max(0, 1 - i / steps));
      await new Promise(r => setTimeout(r, 25));
    }
    this.setVisible(false);
    this.sprite.setOpacity(1);
  }

  /** Swaps the 3D character's facial expression & posture state. */
  setExpression(state: NpcExpressionState, _fade = 0.25) {
    this.state = state;
    this.sprite.setNpcExpression(this.npcId, state);
  }

  /** Plays an articulated 3D gesture clip (nod, bow, wave, shrug, hand-to-chest, lean-forward, hop-of-joy). */
  playGesture(name: NpcGestureName) {
    const durations: Record<NpcGestureName, number> = {
      nod: 0.45,
      bow: 0.72,
      wave: 0.7,
      shrug: 0.58,
      'hand-to-chest': 0.7,
      'lean-forward': 0.62,
      'turn-to-face': 0.45,
      'hop-of-joy': 0.56
    };
    this.gesture = { name, elapsed: 0, duration: durations[name] };
  }

  private getHandAnchor(slot: PropSlot): THREE.Group {
    return slot === 'left' ? this.sprite.handLeftAnchor : this.sprite.handRightAnchor;
  }

  /**
   * Smoothly glides a 3D prop from its current world position straight into the character's
   * real 3D left or right mitten anchor, then parents it directly to the hand so it swings naturally!
   */
  attachProp(prop: THREE.Object3D, slot: PropSlot = 'right', duration = 0): Promise<void> {
    this.propTweens = this.propTweens.filter(tw => {
      if (tw.prop === prop) {
        tw.resolve();
        return false;
      }
      return true;
    });

    const anchor = this.getHandAnchor(slot);
    if (duration <= 0.02) {
      anchor.add(prop);
      prop.position.set(0, 0, 0);
      prop.rotation.set(0, slot === 'right' ? Math.PI * 0.5 : 0, 0);
      prop.visible = true;
      this.attachedProps.set(prop, slot);
      return Promise.resolve();
    }

    const fromWorld = new THREE.Vector3();
    prop.getWorldPosition(fromWorld);
    this.scene.add(prop);
    prop.position.copy(fromWorld);
    prop.visible = true;

    return new Promise<void>(resolve => {
      this.propTweens.push({
        prop,
        slot,
        fromWorld,
        elapsed: 0,
        duration,
        resolve
      });
    });
  }

  detachProp(prop: THREE.Object3D, newParent?: THREE.Object3D) {
    this.propTweens = this.propTweens.filter(tw => {
      if (tw.prop === prop) {
        tw.resolve();
        return false;
      }
      return true;
    });
    this.attachedProps.delete(prop);
    if (newParent) newParent.add(prop);
    else if (prop.parent) prop.parent.remove(prop);
  }

  /**
   * Walks smoothly along a waypoint path in full 3D: turns body toward movement direction,
   * strides legs & swings arms while carrying props directly in 3D hands!
   */
  walkAlong(
    path: THREE.Vector3[],
    speed = 1.65,
    options?: { onStep?: (pos: THREE.Vector3) => void }
  ): Promise<boolean> {
    this.stopWalk();
    if (path.length < 2) return Promise.resolve(true);
    this.basePosition.set(path[0].x, this.basePosition.y, path[0].z);
    return new Promise<boolean>(resolve => {
      this.walkState = {
        path: path.map(p => p.clone()),
        segment: 0,
        speed,
        stepTimer: 0,
        onStep: options?.onStep,
        resolve
      };
    });
  }

  stopWalk() {
    if (this.walkState) {
      const done = this.walkState.resolve;
      this.walkState = null;
      done(false);
    }
  }

  reset(position: THREE.Vector3, state: NpcExpressionState) {
    this.stopWalk();
    for (const tw of this.propTweens) tw.resolve();
    this.propTweens = [];
    this.attachedProps.clear();
    this.walkSpeedMultiplier = 1;
    this.gesture = null;
    this.basePosition.copy(position);
    this.sprite.position.copy(position);
    this.sprite.rotation.set(0, this.defaultYaw, 0);
    this.sprite.setOpacity(1);
    this.setExpression(state, 0);
    this.setVisible(true);
    this.sprite.applyPose({});
  }

  update(dt: number, cameraPosition: THREE.Vector3, warmth = 1) {
    this.age += dt;
    if (!this.sprite.visible) return;

    // 1. Waypoint walking with smooth 3D turning & leg stride
    let walkAmount = 0;
    if (this.walkState) {
      const ws = this.walkState;
      const effectiveSpeed = ws.speed * this.walkSpeedMultiplier;
      const target = ws.path[ws.segment + 1];
      const dx = target.x - this.basePosition.x;
      const dz = target.z - this.basePosition.z;
      const dist = Math.hypot(dx, dz);
      const stepDist = effectiveSpeed * dt;

      if (dist > 0.01) {
        this.sprite.facePointXZ(target.x, target.z, Math.min(1, dt * 7.5));
      }

      if (dist <= stepDist) {
        this.basePosition.x = target.x;
        this.basePosition.z = target.z;
        ws.segment++;
        if (ws.segment >= ws.path.length - 1) {
          const done = ws.resolve;
          this.walkState = null;
          done(true);
        }
      } else if (stepDist > 0) {
        this.basePosition.x += (dx / dist) * stepDist;
        this.basePosition.z += (dz / dist) * stepDist;
      }

      walkAmount = this.walkSpeedMultiplier > 0.05 ? Math.min(1, this.walkSpeedMultiplier + 0.25) : 0;
      this.walkPhase += dt * (4.2 + effectiveSpeed * 2.6);
      ws.stepTimer += dt * walkAmount;
      if (ws.stepTimer >= 0.42) {
        ws.stepTimer = 0;
        ws.onStep?.(this.basePosition.clone());
      }
    } else if (this.npcId === 'shopkeeper') {
      // Shopkeeper subtly glances toward nearby player when not in motion
      const dist = cameraPosition.distanceTo(this.basePosition);
      if (dist < 4.5) {
        this.sprite.facePointXZ(cameraPosition.x, cameraPosition.z, Math.min(1, dt * 2.5));
      } else {
        let diff = this.defaultYaw - this.sprite.rotation.y;
        while (diff > Math.PI) diff -= Math.PI * 2;
        while (diff < -Math.PI) diff += Math.PI * 2;
        this.sprite.rotation.y += diff * Math.min(1, dt * 2.5);
      }
    }

    // 2. Per-state 3D posture, breathing & sigh
    const isSad = this.state === 'sad' || this.state === 'worried';
    const isHappy =
      this.state === 'happy' || this.state === 'warm-smile' || this.state === 'delighted' || this.state === 'grateful';
    const breathFreq = isSad ? 1.35 : isHappy ? 2.5 : 1.9;
    const sighDip = isSad && Math.sin(this.age * 0.45) > 0.92 ? -0.025 : 0;
    const breathY = Math.sin(this.age * breathFreq) * (isHappy ? 0.018 : 0.009) + sighDip;

    let torsoLeanX = isSad ? 0.1 : 0;
    let headPitchX = isSad ? 0.2 : isHappy ? -0.04 : 0;
    let headYawY = Math.sin(this.age * 0.9) * (isHappy ? 0.06 : 0.03);
    let hopY = 0;
    let waving = false;

    // 3. Articulated 3D gestures
    let gestureArmLeftX: number | null = null;
    let gestureArmRightX: number | null = null;
    let gestureArmSpread = 0;
    if (this.gesture) {
      this.gesture.elapsed += dt;
      const t = Math.min(1, this.gesture.elapsed / this.gesture.duration);
      const bell = Math.sin(t * Math.PI);
      switch (this.gesture.name) {
        case 'nod':
          headPitchX += bell * 0.34;
          break;
        case 'bow':
          torsoLeanX += bell * 0.38;
          headPitchX += bell * 0.22;
          break;
        case 'wave':
          waving = true;
          break;
        case 'shrug':
          gestureArmLeftX = -bell * 0.55;
          gestureArmRightX = -bell * 0.55;
          gestureArmSpread = bell * 0.36;
          headPitchX -= bell * 0.08;
          break;
        case 'hand-to-chest':
          gestureArmRightX = -bell * 1.15;
          torsoLeanX += bell * 0.08;
          break;
        case 'lean-forward':
          torsoLeanX += bell * 0.22;
          break;
        case 'turn-to-face':
          headYawY += bell * 0.24;
          break;
        case 'hop-of-joy':
          hopY = Math.sin(t * Math.PI) * 0.24;
          break;
      }
      if (t >= 1) this.gesture = null;
    }

    let holdingLeft = false;
    let holdingRight = false;
    this.attachedProps.forEach(slot => {
      if (slot === 'left') holdingLeft = true;
      if (slot === 'right') holdingRight = true;
    });

    this.sprite.position.set(this.basePosition.x, this.basePosition.y, this.basePosition.z);
    this.sprite.applyPose({
      walkPhase: this.walkPhase,
      walkAmount,
      breathY,
      torsoLeanX,
      headPitchX,
      headYawY,
      holdingLeft,
      holdingRight,
      waving,
      playfulHop: hopY,
      age: this.age
    });

    // Apply special gesture arm overrides (when not holding a prop in that hand)
    if (gestureArmLeftX !== null && !holdingLeft) {
      this.sprite.leftArmPivot.rotation.x = gestureArmLeftX;
      this.sprite.leftArmPivot.rotation.z = 0.08 + gestureArmSpread;
    }
    if (gestureArmRightX !== null && !holdingRight) {
      this.sprite.rightArmPivot.rotation.x = gestureArmRightX;
      this.sprite.rightArmPivot.rotation.z = -0.08 - gestureArmSpread;
    }

    // 4. Faint golden aura on happy Arthur (respects world warmth)
    if (this.happyAura) {
      const targetAura = this.state === 'happy' && warmth > 0.2 ? 0.5 * warmth : 0;
      const mat = this.happyAura.material as THREE.SpriteMaterial;
      mat.opacity = THREE.MathUtils.lerp(mat.opacity, targetAura, Math.min(1, dt * 3));
      this.happyAura.visible = mat.opacity > 0.02;
      this.happyAura.position.set(this.sprite.position.x, this.sprite.position.y + 1.15, this.sprite.position.z);
    }

    // 5. Smooth animated prop glide straight into the real 3D hand anchor!
    if (this.propTweens.length > 0) {
      const targetWorld = new THREE.Vector3();
      const remaining: PropTween[] = [];
      for (const tw of this.propTweens) {
        tw.elapsed += dt;
        const rawT = Math.min(1, tw.elapsed / tw.duration);
        const t = rawT < 0.5 ? 4 * rawT * rawT * rawT : 1 - Math.pow(-2 * rawT + 2, 3) / 2;
        const anchor = this.getHandAnchor(tw.slot);
        anchor.getWorldPosition(targetWorld);
        tw.prop.position.lerpVectors(tw.fromWorld, targetWorld, t);
        tw.prop.position.y += Math.sin(rawT * Math.PI) * 0.1;
        if (rawT >= 1) {
          anchor.add(tw.prop);
          tw.prop.position.set(0, 0, 0);
          tw.prop.rotation.set(0, tw.slot === 'right' ? Math.PI * 0.5 : 0, 0);
          this.attachedProps.set(tw.prop, tw.slot);
          tw.resolve();
        } else {
          remaining.push(tw);
        }
      }
      this.propTweens = remaining;
    }
  }
}
