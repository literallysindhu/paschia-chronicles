import * as THREE from 'three';
import { UI, DialogueLine } from '../ui/UI';
import { AudioManager } from './Audio';
import { NpcExpression, NpcGestureName, PropSlot } from '../entities/NpcExpression';
import { NpcExpressionState } from './Textures';
import { fade } from './Fx';

export interface CutsceneShot {
  id: string;
  position: [number, number, number];
  lookAt: [number, number, number];
  fov?: number;
}

export type CutsceneStep =
  | {
      type: 'cameraMove';
      position: [number, number, number];
      lookAt: [number, number, number];
      fov?: number;
      duration: number;
      easing?: 'linear' | 'inOutCubic' | 'outCubic';
      async?: boolean;
    }
  | { type: 'dialogue'; lineId: string }
  | { type: 'expression'; npc: string; state: NpcExpressionState; fade?: number }
  | { type: 'gesture'; npc: string; name: NpcGestureName }
  | { type: 'spawnProp'; prop: string; position: [number, number, number] }
  | { type: 'attachProp'; prop: string; npc: string; slot?: PropSlot; duration?: number }
  | { type: 'detachProp'; prop: string }
  | { type: 'npcWalk'; npc: string; pathId: string; speed: number; background?: boolean }
  | { type: 'wait'; duration: number }
  | { type: 'sfx'; name: string }
  | { type: 'music'; action: 'duck' | 'swell' | 'goldenSwell' | 'restore'; level?: number; duration?: number }
  | { type: 'vignette'; mode: 'warm' | 'none' }
  | { type: 'golden'; text: string; duration: number }
  | { type: 'fade'; visible: boolean; duration: number }
  | { type: 'toast'; text: string; duration?: number }
  | { type: 'callback'; name: string };

export interface CutsceneDefinition {
  id: string;
  goldenText?: string;
  toastText?: string;
  lines: Record<string, DialogueLine>;
  shots?: CutsceneShot[];
  steps: CutsceneStep[];
}

export interface CutsceneContext {
  scene: THREE.Scene;
  camera: THREE.PerspectiveCamera;
  ui: UI;
  audio: AudioManager;
  npcs: Record<string, NpcExpression>;
  getProp(name: string): THREE.Object3D | undefined;
  startNpcWalk(npcId: string, pathId: string, speed: number): Promise<void>;
  callbacks: Record<string, () => void>;
  onSkipToEndState: () => void;
}

interface CameraTween {
  fromPos: THREE.Vector3;
  toPos: THREE.Vector3;
  fromQuat: THREE.Quaternion;
  toQuat: THREE.Quaternion;
  fromFov: number;
  toFov: number;
  elapsed: number;
  duration: number;
  easing: 'linear' | 'inOutCubic' | 'outCubic';
  resolve?: () => void;
}

/**
 * Reusable data-driven Cutscene Director.
 * Supports smooth eased camera moves, FOV changes, subtle handheld sway, letterbox bars,
 * expressions/gestures, prop staging, audio cues, warm vignette, toasts, and hold-E skip.
 */
export class CutsceneDirector {
  private active = false;
  private runId = 0;
  private age = 0;
  private baseCameraPos = new THREE.Vector3();
  private baseCameraQuat = new THREE.Quaternion();
  // MUST be a Camera (NOT Object3D!): Camera.lookAt() aims -Z at target, whereas Object3D.lookAt() aims +Z (180 deg backwards!).
  private readonly lookDummy = new THREE.PerspectiveCamera();
  private defaultFov = 68;
  private cameraTween: CameraTween | null = null;
  private activeContext: CutsceneContext | null = null;
  private activeDef: CutsceneDefinition | null = null;

  // Hold-E (1.0s) to skip state
  private holdingE = false;
  private skipHoldTime = 0;
  private skipped = false;
  private skipResolver: (() => void) | null = null;

  private readonly letterboxTop = document.querySelector<HTMLElement>('#letterbox-top')!;
  private readonly letterboxBottom = document.querySelector<HTMLElement>('#letterbox-bottom')!;
  private readonly skipHint = document.querySelector<HTMLElement>('#skip-hint')!;
  private readonly skipFill = document.querySelector<HTMLElement>('#skip-fill')!;
  private readonly warmVignette = document.querySelector<HTMLElement>('#warm-vignette')!;
  private readonly toastEl = document.querySelector<HTMLElement>('#toast')!;
  private toastTimer?: number;

  constructor() {
    addEventListener('keydown', e => {
      if (e.code === 'KeyE' && this.active && !e.repeat) {
        this.holdingE = true;
      }
    });
    addEventListener('keyup', e => {
      if (e.code === 'KeyE') {
        this.holdingE = false;
        this.skipHoldTime = 0;
        this.skipFill.style.width = '0%';
      }
    });
  }

  isPlaying(): boolean {
    return this.active;
  }

  showToast(text: string, durationMs = 3400) {
    clearTimeout(this.toastTimer);
    this.toastEl.textContent = text;
    this.toastEl.classList.add('visible');
    this.toastTimer = window.setTimeout(() => {
      this.toastEl.classList.remove('visible');
    }, durationMs);
  }

  /** Cancels any active cutscene immediately (used on new run reset or menu interrupt). */
  cancel() {
    this.runId++;
    this.active = false;
    this.skipped = false;
    this.holdingE = false;
    this.skipHoldTime = 0;
    this.cameraTween = null;
    this.skipResolver = null;
    this.setLetterbox(false);
    this.warmVignette.classList.remove('active');
    this.skipHint.classList.remove('visible');
    this.skipFill.style.width = '0%';
    if (this.activeContext) {
      this.activeContext.camera.fov = this.defaultFov;
      this.activeContext.camera.updateProjectionMatrix();
      this.activeContext.ui.clearDialogue();
      this.activeContext.ui.golden.classList.remove('shown', 'visible');
    }
    this.activeContext = null;
    this.activeDef = null;
  }

  private setLetterbox(shown: boolean) {
    this.letterboxTop.classList.toggle('active', shown);
    this.letterboxBottom.classList.toggle('active', shown);
  }

  private waitInterruptible(sec: number, myRunId: number): Promise<void> {
    return new Promise(resolve => {
      let finished = false;
      const done = () => {
        if (finished) return;
        finished = true;
        if (this.skipResolver === done) this.skipResolver = null;
        resolve();
      };
      this.skipResolver = done;
      window.setTimeout(() => {
        if (myRunId !== this.runId || this.skipped) done();
        else done();
      }, Math.max(0, sec * 1000));
    });
  }

  private playSfx(audio: AudioManager, name: string) {
    switch (name) {
      case 'ladle': audio.playSoupLadle(); break;
      case 'bowlClink': audio.playBowlClink(); break;
      case 'clothRustle': audio.playClothRustle(); break;
      case 'handoffChime': audio.playHandoffChime(); break;
      case 'receivedChime': audio.playReceivedChime(); break;
      case 'heartbeat': audio.playHeartbeat(false); break;
      case 'doorCreak': audio.playDoorCreak(); break;
      case 'doorClose': audio.playDoorClose(); break;
      case 'snowStep': audio.playSnowFootstep(0.08); break;
      case 'rashiaCough': audio.playRashiaCough(); break;
      case 'colourWave': audio.playColourWaveMotif(); break;
    }
  }

  async play(def: CutsceneDefinition, ctx: CutsceneContext): Promise<void> {
    this.cancel();
    const myRunId = ++this.runId;
    this.active = true;
    this.skipped = false;
    this.age = 0;
    this.activeContext = ctx;
    this.activeDef = def;
    this.defaultFov = ctx.camera.fov;

    const savedPos = ctx.camera.position.clone();
    const savedQuat = ctx.camera.quaternion.clone();
    this.baseCameraPos.copy(savedPos);
    this.baseCameraQuat.copy(savedQuat);

    this.setLetterbox(true);
    this.skipHint.classList.add('visible');

    try {
      for (const step of def.steps) {
        if (!this.active || myRunId !== this.runId || this.skipped) break;
        await this.executeStep(step, def, ctx, myRunId);
      }
    } catch (err) {
      console.warn(`[CutsceneDirector] Step failed in "${def.id}", jumping to end state:`, err);
      this.skipped = true;
    }

    if (myRunId !== this.runId) return;

    if (this.skipped) {
      ctx.ui.clearDialogue();
      ctx.ui.golden.classList.remove('shown', 'visible');
      ctx.audio.duckBgm(1, 0.5);
      ctx.onSkipToEndState();
      if (def.toastText) this.showToast(def.toastText, 3400);
    }

    // Restore player camera cleanly (facing back toward the stall/square) & slide letterbox out
    this.cameraTween = null;
    ctx.camera.fov = this.defaultFov;
    ctx.camera.updateProjectionMatrix();
    ctx.camera.position.copy(savedPos);
    ctx.camera.quaternion.copy(savedQuat);
    this.warmVignette.classList.remove('active');
    this.skipHint.classList.remove('visible');
    this.skipFill.style.width = '0%';
    this.setLetterbox(false);
    this.active = false;
    this.activeContext = null;
    this.activeDef = null;
  }

  private async executeStep(
    step: CutsceneStep,
    def: CutsceneDefinition,
    ctx: CutsceneContext,
    myRunId: number
  ): Promise<void> {
    switch (step.type) {
      case 'cameraMove': {
        const toPos = new THREE.Vector3(...step.position);
        // Reuse lightweight Object3D instead of ctx.camera.clone() (which deep-cloned cameraRig + 4 viewmodels + PointLight!)
        this.lookDummy.position.copy(toPos);
        this.lookDummy.lookAt(...step.lookAt);
        const tween: CameraTween = {
          fromPos: this.baseCameraPos.clone(),
          toPos,
          fromQuat: this.baseCameraQuat.clone(),
          toQuat: this.lookDummy.quaternion.clone(),
          fromFov: ctx.camera.fov,
          toFov: step.fov ?? ctx.camera.fov,
          elapsed: 0,
          duration: Math.max(0.05, step.duration),
          easing: step.easing ?? 'inOutCubic'
        };
        if (step.async) {
          this.cameraTween = tween;
          return;
        }
        await new Promise<void>(resolve => {
          tween.resolve = resolve;
          this.skipResolver = resolve;
          this.cameraTween = tween;
        });
        return;
      }

      case 'dialogue': {
        const line = def.lines[step.lineId];
        if (!line) {
          console.warn(`[CutsceneDirector] Missing dialogue lineId "${step.lineId}"`);
          return;
        }
        await new Promise<void>(resolve => {
          const finish = () => {
            if (this.skipResolver === finish) this.skipResolver = null;
            resolve();
          };
          this.skipResolver = finish;
          ctx.ui.say(line, finish, false);
        });
        return;
      }

      case 'expression': {
        ctx.npcs[step.npc]?.setExpression(step.state, step.fade ?? 0.25);
        return;
      }

      case 'gesture': {
        ctx.npcs[step.npc]?.playGesture(step.name);
        return;
      }

      case 'spawnProp': {
        const prop = ctx.getProp(step.prop);
        if (prop) {
          ctx.scene.add(prop);
          prop.position.set(...step.position);
          prop.visible = true;
        }
        return;
      }

      case 'attachProp': {
        const prop = ctx.getProp(step.prop);
        const npc = ctx.npcs[step.npc];
        if (prop && npc) {
          const dur = step.duration ?? 0;
          if (dur > 0.02) {
            await new Promise<void>(resolve => {
              let done = false;
              const finish = () => {
                if (done) return;
                done = true;
                if (this.skipResolver === finish) this.skipResolver = null;
                resolve();
              };
              this.skipResolver = finish;
              void npc.attachProp(prop, step.slot ?? 'right', dur).then(finish);
            });
          } else {
            void npc.attachProp(prop, step.slot ?? 'right', 0);
          }
        }
        return;
      }

      case 'detachProp': {
        const prop = ctx.getProp(step.prop);
        if (prop) {
          prop.visible = false;
          ctx.scene.add(prop);
        }
        return;
      }

      case 'npcWalk': {
        const walkPromise = ctx.startNpcWalk(step.npc, step.pathId, step.speed);
        if (!step.background) await walkPromise;
        return;
      }

      case 'wait': {
        await this.waitInterruptible(step.duration, myRunId);
        return;
      }

      case 'sfx': {
        this.playSfx(ctx.audio, step.name);
        return;
      }

      case 'music': {
        if (step.action === 'duck') ctx.audio.duckBgm(step.level ?? 0.25, step.duration ?? 0.6);
        else if (step.action === 'swell') ctx.audio.playStringsSwell(step.duration ?? 2.4);
        else if (step.action === 'goldenSwell') ctx.audio.playGoldenSwell(step.duration ?? 2.5);
        else if (step.action === 'restore') ctx.audio.duckBgm(1, step.duration ?? 0.8);
        return;
      }

      case 'vignette': {
        this.warmVignette.classList.toggle('active', step.mode === 'warm');
        return;
      }

      case 'golden': {
        ctx.ui.golden.textContent = step.text;
        ctx.ui.golden.classList.add('shown');
        await new Promise(r => requestAnimationFrame(r));
        ctx.ui.golden.classList.add('visible');
        await this.waitInterruptible(step.duration, myRunId);
        ctx.ui.golden.classList.remove('visible');
        if (!this.skipped && myRunId === this.runId) {
          await this.waitInterruptible(0.65, myRunId);
        }
        ctx.ui.golden.classList.remove('shown');
        return;
      }

      case 'fade': {
        await fade(ctx.ui.fade, step.visible, step.duration * 1000);
        return;
      }

      case 'toast': {
        this.showToast(step.text, (step.duration ?? 3.4) * 1000);
        return;
      }

      case 'callback': {
        ctx.callbacks[step.name]?.();
        return;
      }
    }
  }

  /** Call once per frame from the main render loop to animate camera easing, handheld sway & hold-E skip. */
  update(dt: number) {
    if (!this.active || !this.activeContext) return;
    this.age += dt;
    const cam = this.activeContext.camera;

    // Hold E for 1.0s to skip entire cutscene cleanly to its END STATE
    if (this.holdingE && !this.skipped) {
      this.skipHoldTime += dt;
      const ratio = Math.min(1, this.skipHoldTime / 1.0);
      this.skipFill.style.width = `${Math.round(ratio * 100)}%`;
      if (ratio >= 1) {
        this.skipped = true;
        this.holdingE = false;
        this.skipHoldTime = 0;
        this.cameraTween = null;
        this.activeContext.ui.clearDialogue();
        const res = this.skipResolver;
        this.skipResolver = null;
        res?.();
        return;
      }
    }

    // Smooth camera position/orientation/FOV easing
    if (this.cameraTween) {
      const tw = this.cameraTween;
      tw.elapsed += dt;
      const rawT = Math.min(1, tw.elapsed / tw.duration);
      const t =
        tw.easing === 'linear'
          ? rawT
          : tw.easing === 'outCubic'
            ? 1 - Math.pow(1 - rawT, 3)
            : rawT < 0.5
              ? 4 * rawT * rawT * rawT
              : 1 - Math.pow(-2 * rawT + 2, 3) / 2;

      this.baseCameraPos.lerpVectors(tw.fromPos, tw.toPos, t);
      this.baseCameraQuat.slerpQuaternions(tw.fromQuat, tw.toQuat, t);
      if (Math.abs(tw.toFov - tw.fromFov) > 0.001) {
        cam.fov = THREE.MathUtils.lerp(tw.fromFov, tw.toFov, t);
        cam.updateProjectionMatrix();
      }

      if (rawT >= 1) {
        const done = tw.resolve;
        this.cameraTween = null;
        if (this.skipResolver === done) this.skipResolver = null;
        done?.();
      }
    }

    // Subtle organic handheld camera sway
    const swayX = Math.sin(this.age * 0.85) * 0.018;
    const swayY = Math.cos(this.age * 1.15) * 0.014;
    cam.position.set(this.baseCameraPos.x + swayX, this.baseCameraPos.y + swayY, this.baseCameraPos.z);
    cam.quaternion.copy(this.baseCameraQuat);
  }
}

