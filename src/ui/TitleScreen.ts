import * as THREE from 'three';
import { AudioManager } from '../game/Audio';
import { VoiceManager } from '../game/VoiceManager';

const MASTER_VOLUME_KEY = 'paschia-master-volume';
const MUSIC_MUTED_KEY = 'paschia-music-muted';
const MUSIC_VOLUME_KEY = 'paschia-music-volume';
const SFX_VOLUME_KEY = 'paschia-sfx-volume';
const AMBIENT_VOLUME_KEY = 'paschia-ambient-volume';

export type TitleStoryPhase = 'initial' | 'star-theft' | 'colour-restoration' | 'completed';

/**
 * Live 3D Cinematic Title Screen for "A Christmas Story":
 * - Composes an elevated storybook overlook of the actual Three.js Paschia village & Christmas Tree
 * - Ultra-subtle idle drift + smooth mouse parallax (respecting prefers-reduced-motion)
 * - Story-aware warmth/mood derived from existing SaveManager progression
 * - Minimal typographic storybook menu (BEGIN, CONTINUE, SETTINGS, ABOUT) with keyboard & mouse support
 * - Smooth cinematic 3D camera glide into Paschia on BEGIN / CONTINUE (no abrupt cut or duplicate scene)
 * - Lightweight transparent foreground sparkle layer on #title-canvas
 */
export class TitleScreen {
  private readonly menuEl: HTMLElement;
  private readonly canvas: HTMLCanvasElement;
  private readonly ctx: CanvasRenderingContext2D;
  private readonly modalEl: HTMLElement;
  private readonly modalTitleEl: HTMLElement;
  private readonly modalBodyEl: HTMLElement;
  private readonly modalCloseBtn: HTMLButtonElement;
  private readonly settingsModalEl: HTMLElement | null;
  private readonly settingsCloseBtn: HTMLButtonElement | null;
  private readonly settingsMasterInput: HTMLInputElement | null;
  private readonly settingsMasterVal: HTMLElement | null;
  private readonly settingsMusicToggle: HTMLButtonElement | null;
  private readonly settingsVolumeInput: HTMLInputElement | null;
  private readonly settingsVolumeVal: HTMLElement | null;
  private readonly settingsSfxInput: HTMLInputElement | null;
  private readonly settingsSfxVal: HTMLElement | null;
  private readonly settingsAmbientInput: HTMLInputElement | null;
  private readonly settingsAmbientVal: HTMLElement | null;
  private readonly settingsVoiceToggle: HTMLButtonElement | null;
  private readonly settingsDialogueInput: HTMLInputElement | null;
  private readonly settingsDialogueVal: HTMLElement | null;
  private readonly settingsOpenSavesBtn: HTMLButtonElement | null;
  private readonly musicBtn: HTMLButtonElement;

  private active = true;
  private rafId = 0;
  private viewW = window.innerWidth;
  private viewH = window.innerHeight;
  private dpr = Math.min(window.devicePixelRatio || 1, 1.5);

  private mouseX = 0;
  private mouseY = 0;
  private smoothMouseX = 0;
  private smoothMouseY = 0;
  private elapsed = 0;
  private reducedMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
  private themeStarted = false;
  private storyPhase: TitleStoryPhase = 'initial';

  // Live 3D camera transition state
  private transitioning = false;
  private transitionElapsed = 0;
  private readonly TRANSITION_DURATION = 1.65;
  // Elevated 3/4 rule-of-thirds overlook: title & menu in left negative space, glowing Paschia & Christmas Tree on right!
  private readonly baseCamPos = new THREE.Vector3(-7.5, 9.2, 24.5);
  private readonly baseLookAt = new THREE.Vector3(2.2, 4.6, 62.0);
  private readonly targetEntryPos = new THREE.Vector3(0.0, 1.85, 2.0);
  private readonly targetEntryLook = new THREE.Vector3(0.0, 2.1, 32.0);
  private readonly scratchCamPos = new THREE.Vector3();
  private readonly scratchLookAt = new THREE.Vector3();
  private readonly transitionStartPos = new THREE.Vector3();
  private readonly transitionStartLook = new THREE.Vector3();

  // Delicate foreground atmospheric sparkles near the title & edges (typed arrays, zero GC)
  private readonly SPARKLE_COUNT = 34;
  private spX = new Float32Array(34);
  private spY = new Float32Array(34);
  private spR = new Float32Array(34);
  private spPhase = new Float32Array(34);
  private spVy = new Float32Array(34);
  private spVx = new Float32Array(34);

  // Callbacks
  onOpenSaves?: () => void;

  // Bound listeners for clean disposal
  private readonly onResize: () => void;
  private readonly onMouseMove: (e: MouseEvent) => void;
  private readonly onKeyDown: (e: KeyboardEvent) => void;
  private readonly onVisibilityChange: () => void;
  private readonly onPointerDownUnlock: () => void;
  private lastFocusedBeforeModal: HTMLElement | null = null;
  private lastAvgFrameMs = 16.6;

  constructor(private readonly audio: AudioManager, private readonly voice?: VoiceManager) {
    this.menuEl = document.querySelector<HTMLElement>('#menu')!;
    this.canvas = document.querySelector<HTMLCanvasElement>('#title-canvas')!;
    this.ctx = this.canvas.getContext('2d')!;
    this.modalEl = document.querySelector<HTMLElement>('#title-info-modal')!;
    this.modalTitleEl = document.querySelector<HTMLElement>('#title-info-title')!;
    this.modalBodyEl = document.querySelector<HTMLElement>('#title-info-body')!;
    this.modalCloseBtn = document.querySelector<HTMLButtonElement>('#title-info-close')!;
    this.settingsModalEl = document.querySelector<HTMLElement>('#title-settings-modal');
    this.settingsCloseBtn = document.querySelector<HTMLButtonElement>('#title-settings-close');
    this.settingsMasterInput = document.querySelector<HTMLInputElement>('#settings-master-volume');
    this.settingsMasterVal = document.querySelector<HTMLElement>('#settings-master-volume-val');
    this.settingsMusicToggle = document.querySelector<HTMLButtonElement>('#settings-music-toggle');
    this.settingsVolumeInput = document.querySelector<HTMLInputElement>('#settings-music-volume');
    this.settingsVolumeVal = document.querySelector<HTMLElement>('#settings-music-volume-val');
    this.settingsSfxInput = document.querySelector<HTMLInputElement>('#settings-sfx-volume');
    this.settingsSfxVal = document.querySelector<HTMLElement>('#settings-sfx-volume-val');
    this.settingsAmbientInput = document.querySelector<HTMLInputElement>('#settings-ambient-volume');
    this.settingsAmbientVal = document.querySelector<HTMLElement>('#settings-ambient-volume-val');
    this.settingsVoiceToggle = document.querySelector<HTMLButtonElement>('#settings-voice-toggle');
    this.settingsDialogueInput = document.querySelector<HTMLInputElement>('#settings-dialogue-volume');
    this.settingsDialogueVal = document.querySelector<HTMLElement>('#settings-dialogue-volume-val');
    this.settingsOpenSavesBtn = document.querySelector<HTMLButtonElement>('#settings-open-saves');
    this.musicBtn = document.querySelector<HTMLButtonElement>('#title-music-btn')!;

    // Restore persisted mute & volume settings
    try {
      const savedMaster = localStorage.getItem(MASTER_VOLUME_KEY);
      if (savedMaster !== null) {
        const parsed = Number(savedMaster);
        if (Number.isFinite(parsed)) this.audio.setMasterVolume(Math.max(0, Math.min(1, parsed)));
      }
      const savedMuted = localStorage.getItem(MUSIC_MUTED_KEY);
      if (savedMuted === '1') this.audio.setTitleMuted(true);
      const savedVol = localStorage.getItem(MUSIC_VOLUME_KEY);
      if (savedVol !== null) {
        const parsed = Number(savedVol);
        if (Number.isFinite(parsed)) this.audio.setTitleVolume(Math.max(0, Math.min(1, parsed)));
      }
      const savedSfx = localStorage.getItem(SFX_VOLUME_KEY);
      if (savedSfx !== null) {
        const parsed = Number(savedSfx);
        if (Number.isFinite(parsed)) this.audio.setSfxVolume(Math.max(0, Math.min(1, parsed)));
      }
      const savedAmb = localStorage.getItem(AMBIENT_VOLUME_KEY);
      if (savedAmb !== null) {
        const parsed = Number(savedAmb);
        if (Number.isFinite(parsed)) this.audio.setAmbientVolume(Math.max(0, Math.min(1, parsed)));
      }
    } catch {
      // ignore storage errors
    }
    this.syncAudioUI();

    this.resizeCanvas();
    this.initSparkles();
    this.menuEl.classList.add('title-intro-done');

    this.onResize = () => {
      if (!this.active) return;
      this.resizeCanvas();
    };
    addEventListener('resize', this.onResize);

    this.onMouseMove = e => {
      if (!this.active || this.reducedMotion) return;
      this.mouseX = Math.max(-1, Math.min(1, (e.clientX / Math.max(1, this.viewW) - 0.5) * 2));
      this.mouseY = Math.max(-1, Math.min(1, (e.clientY / Math.max(1, this.viewH) - 0.5) * 2));
    };
    addEventListener('mousemove', this.onMouseMove, { passive: true });

    this.onVisibilityChange = () => {
      if (!this.active) return;
      if (document.hidden) cancelAnimationFrame(this.rafId);
      else this.startSparkleLoop();
    };
    document.addEventListener('visibilitychange', this.onVisibilityChange);

    this.onPointerDownUnlock = () => {
      if (!this.active) return;
      this.unlockMusicOnce();
    };
    this.menuEl.addEventListener('pointerdown', this.onPointerDownUnlock);

    const toggleMute = (e?: Event) => {
      e?.stopPropagation();
      if (!this.themeStarted) {
        this.themeStarted = true;
        this.audio.setTitleMuted(false);
        this.audio.startTitleTheme();
      } else {
        const nextMuted = !this.audio.isTitleMuted();
        this.audio.setTitleMuted(nextMuted);
        try {
          localStorage.setItem(MUSIC_MUTED_KEY, nextMuted ? '1' : '0');
        } catch {
          // ignore
        }
      }
      this.audio.playTitleButtonClick();
      this.syncAudioUI();
    };

    this.musicBtn.addEventListener('click', toggleMute);
    this.settingsMusicToggle?.addEventListener('click', toggleMute);

    this.settingsMasterInput?.addEventListener('input', () => {
      const vol = Math.max(0, Math.min(1, Number(this.settingsMasterInput!.value) / 100));
      this.audio.setMasterVolume(vol);
      try { localStorage.setItem(MASTER_VOLUME_KEY, vol.toFixed(2)); } catch { /* ignore */ }
      this.syncAudioUI();
    });

    this.settingsVolumeInput?.addEventListener('input', () => {
      const pct = Number(this.settingsVolumeInput!.value);
      const vol = Math.max(0, Math.min(1, pct / 100));
      this.audio.setTitleVolume(vol);
      if (vol > 0 && this.audio.isTitleMuted()) {
        this.audio.setTitleMuted(false);
        try { localStorage.setItem(MUSIC_MUTED_KEY, '0'); } catch { /* ignore */ }
      }
      if (!this.themeStarted && vol > 0) this.unlockMusicOnce();
      try {
        localStorage.setItem(MUSIC_VOLUME_KEY, vol.toFixed(2));
      } catch {
        // ignore
      }
      this.syncAudioUI();
    });

    this.settingsSfxInput?.addEventListener('input', () => {
      const vol = Math.max(0, Math.min(1, Number(this.settingsSfxInput!.value) / 100));
      this.audio.setSfxVolume(vol);
      try { localStorage.setItem(SFX_VOLUME_KEY, vol.toFixed(2)); } catch { /* ignore */ }
      this.syncAudioUI();
    });

    this.settingsAmbientInput?.addEventListener('input', () => {
      const vol = Math.max(0, Math.min(1, Number(this.settingsAmbientInput!.value) / 100));
      this.audio.setAmbientVolume(vol);
      try { localStorage.setItem(AMBIENT_VOLUME_KEY, vol.toFixed(2)); } catch { /* ignore */ }
      this.syncAudioUI();
    });

    this.settingsVoiceToggle?.addEventListener('click', e => {
      e.stopPropagation();
      if (this.voice) {
        this.voice.setEnabled(!this.voice.isEnabled());
      }
      this.audio.playTitleButtonClick();
      this.syncAudioUI();
    });

    this.settingsDialogueInput?.addEventListener('input', () => {
      const vol = Math.max(0, Math.min(1, Number(this.settingsDialogueInput!.value) / 100));
      if (this.voice) {
        this.voice.setVolume(vol);
        if (vol > 0 && !this.voice.isEnabled()) this.voice.setEnabled(true);
      } else {
        this.audio.setDialogueVolume(vol);
      }
      this.syncAudioUI();
    });

    this.settingsOpenSavesBtn?.addEventListener('click', e => {
      e.stopPropagation();
      this.audio.playTitleButtonClick();
      this.closeModals();
      this.onOpenSaves?.();
    });

    // Subtle chime feedback on menu hover
    this.menuEl.querySelectorAll<HTMLButtonElement>('.menu-actions button').forEach(btn => {
      btn.addEventListener('mouseenter', () => {
        if (this.active && !this.transitioning && this.themeStarted) {
          this.audio.playTitleButtonClick();
        }
      });
    });

    this.modalCloseBtn.addEventListener('click', e => {
      e.stopPropagation();
      this.closeModals();
    });
    this.modalEl.addEventListener('click', e => {
      if (e.target === this.modalEl) this.closeModals();
    });
    this.settingsCloseBtn?.addEventListener('click', e => {
      e.stopPropagation();
      this.closeModals();
    });
    this.settingsModalEl?.addEventListener('click', e => {
      if (e.target === this.settingsModalEl) this.closeModals();
    });

    this.onKeyDown = e => {
      if (!this.active || this.transitioning) return;
      this.unlockMusicOnce();

      if (this.isModalOpen()) {
        if (e.code === 'Escape') {
          e.preventDefault();
          this.closeModals();
        }
        return;
      }

      if (e.code === 'ArrowDown' || e.code === 'ArrowUp') {
        const btns = this.getVisibleMenuButtons();
        if (btns.length === 0) return;
        e.preventDefault();
        const curIdx = btns.indexOf(document.activeElement as HTMLButtonElement);
        const dir = e.code === 'ArrowDown' ? 1 : -1;
        const nextIdx = curIdx < 0 ? 0 : (curIdx + dir + btns.length) % btns.length;
        btns[nextIdx].focus();
        this.audio.playTitleButtonClick();
      } else if (e.code === 'Enter') {
        const btns = this.getVisibleMenuButtons();
        const activeBtn = document.activeElement as HTMLButtonElement | null;
        if (activeBtn && btns.includes(activeBtn)) {
          e.preventDefault();
          activeBtn.click();
        }
      }
    };
    addEventListener('keydown', this.onKeyDown);

    this.startSparkleLoop();
  }

  private getVisibleMenuButtons(): HTMLButtonElement[] {
    return Array.from(this.menuEl.querySelectorAll<HTMLButtonElement>('.menu-actions button')).filter(b => !b.hidden);
  }

  private unlockMusicOnce() {
    if (this.themeStarted) return;
    this.themeStarted = true;
    if (!this.audio.isTitleMuted()) {
      this.audio.startTitleTheme();
    }
    this.syncAudioUI();
  }

  private syncAudioUI() {
    const muted = this.audio.isTitleMuted();
    const masterPct = Math.round(this.audio.getMasterVolume() * 100);
    const pct = Math.round(this.audio.getTitleVolume() * 100);
    const sfxPct = Math.round(this.audio.getSfxVolume() * 100);
    const ambPct = Math.round(this.audio.getAmbientVolume() * 100);
    const voiceOn = this.voice ? this.voice.isEnabled() : true;
    const dlgPct = Math.round((this.voice ? this.voice.getVolume() : this.audio.getDialogueVolume()) * 100);
    this.musicBtn.classList.toggle('is-muted', muted);
    this.musicBtn.setAttribute('aria-pressed', String(!muted));
    this.musicBtn.setAttribute('title', muted ? 'Unmute music' : 'Mute music');
    this.musicBtn.setAttribute('aria-label', muted ? 'Unmute title music' : 'Mute title music');
    if (this.settingsMasterInput) this.settingsMasterInput.value = String(masterPct);
    if (this.settingsMasterVal) this.settingsMasterVal.textContent = `${masterPct}%`;
    if (this.settingsMusicToggle) {
      this.settingsMusicToggle.textContent = muted ? 'OFF' : 'ON';
      this.settingsMusicToggle.setAttribute('aria-pressed', String(!muted));
    }
    if (this.settingsVolumeInput) this.settingsVolumeInput.value = String(pct);
    if (this.settingsVolumeVal) this.settingsVolumeVal.textContent = `${pct}%`;
    if (this.settingsSfxInput) this.settingsSfxInput.value = String(sfxPct);
    if (this.settingsSfxVal) this.settingsSfxVal.textContent = `${sfxPct}%`;
    if (this.settingsAmbientInput) this.settingsAmbientInput.value = String(ambPct);
    if (this.settingsAmbientVal) this.settingsAmbientVal.textContent = `${ambPct}%`;
    if (this.settingsVoiceToggle) {
      this.settingsVoiceToggle.textContent = voiceOn ? 'ON' : 'OFF';
      this.settingsVoiceToggle.setAttribute('aria-pressed', String(voiceOn));
    }
    if (this.settingsDialogueInput) this.settingsDialogueInput.value = String(dlgPct);
    if (this.settingsDialogueVal) this.settingsDialogueVal.textContent = `${dlgPct}%`;
  }

  setStoryPhase(phase: TitleStoryPhase) {
    this.storyPhase = phase;
    this.menuEl.dataset.storyPhase = phase;
  }

  isTransitioning(): boolean {
    return this.transitioning;
  }

  isModalOpen(): boolean {
    return (
      this.modalEl.classList.contains('open') ||
      Boolean(this.settingsModalEl?.classList.contains('open'))
    );
  }

  openModal(title: string, body: string) {
    this.closeModals(true);
    this.lastFocusedBeforeModal = document.activeElement as HTMLElement | null;
    this.audio.playTitleButtonClick();
    this.modalTitleEl.textContent = title;
    this.modalBodyEl.innerHTML = '';
    for (const para of body.split('\n\n')) {
      const p = document.createElement('p');
      p.textContent = para;
      this.modalBodyEl.appendChild(p);
    }
    this.modalEl.classList.add('open');
    this.modalCloseBtn.focus();
  }

  openSettings() {
    if (!this.settingsModalEl) return;
    this.closeModals(true);
    this.lastFocusedBeforeModal = document.activeElement as HTMLElement | null;
    this.audio.playTitleButtonClick();
    this.syncAudioUI();
    this.settingsModalEl.classList.add('open');
    this.settingsCloseBtn?.focus();
  }

  closeModals(silent = false) {
    const wasOpen = this.isModalOpen();
    if (!wasOpen) return;
    if (!silent) this.audio.playTitleButtonClick();
    this.modalEl.classList.remove('open');
    this.settingsModalEl?.classList.remove('open');
    this.lastFocusedBeforeModal?.focus();
    this.lastFocusedBeforeModal = null;
  }

  /**
   * Drives the live Three.js camera for the elevated Paschia overlook AND the smooth
   * cinematic glide into the village when BEGIN or CONTINUE is clicked.
   */
  updateCamera(camera: THREE.PerspectiveCamera, dt: number, aspect: number) {
    this.elapsed += dt;
    const smoothK = 1 - Math.exp(-3.2 * dt);
    this.smoothMouseX += (this.mouseX - this.smoothMouseX) * smoothK;
    this.smoothMouseY += (this.mouseY - this.smoothMouseY) * smoothK;

    // Adapt framing subtly on narrower viewports so the village & tree stay centered
    const narrowPad = aspect < 1.35 ? (1.35 - aspect) * 6.5 : 0;

    if (this.transitioning) {
      this.transitionElapsed = Math.min(this.TRANSITION_DURATION, this.transitionElapsed + dt);
      const u = this.transitionElapsed / this.TRANSITION_DURATION;
      // Smooth cubic ease-in-out glide into Paschia
      const ease = u < 0.5 ? 4 * u * u * u : 1 - Math.pow(-2 * u + 2, 3) / 2;
      this.scratchCamPos.lerpVectors(this.transitionStartPos, this.targetEntryPos, ease);
      this.scratchLookAt.lerpVectors(this.transitionStartLook, this.targetEntryLook, ease);
      camera.position.copy(this.scratchCamPos);
      camera.lookAt(this.scratchLookAt);
      return;
    }

    const driftX = this.reducedMotion ? 0 : Math.sin(this.elapsed * 0.14) * 1.15;
    const driftY = this.reducedMotion ? 0 : Math.sin(this.elapsed * 0.21) * 0.26;
    const parX = this.reducedMotion ? 0 : this.smoothMouseX * 1.45;
    const parY = this.reducedMotion ? 0 : -this.smoothMouseY * 0.45;

    this.scratchCamPos.set(
      this.baseCamPos.x + driftX + parX,
      this.baseCamPos.y + driftY + parY + narrowPad * 0.22,
      this.baseCamPos.z - narrowPad
    );
    this.scratchLookAt.set(
      this.baseLookAt.x + parX * 0.35,
      this.baseLookAt.y + parY * 0.25,
      this.baseLookAt.z
    );
    camera.position.copy(this.scratchCamPos);
    camera.lookAt(this.scratchLookAt);
  }

  /** Smooth cinematic 3D camera glide from the elevated overlook down into Paschia entrance. */
  async playTransition(): Promise<void> {
    if (this.reducedMotion) {
      this.setActive(false);
      return;
    }
    this.closeModals(true);
    this.transitionStartPos.copy(this.scratchCamPos.lengthSq() > 0.1 ? this.scratchCamPos : this.baseCamPos);
    this.transitionStartLook.copy(this.scratchLookAt.lengthSq() > 0.1 ? this.scratchLookAt : this.baseLookAt);
    this.transitioning = true;
    this.transitionElapsed = 0;
    this.menuEl.classList.add('title-transitioning');
    this.audio.stopTitleTheme(1.4);

    await new Promise<void>(resolve => {
      window.setTimeout(() => {
        this.setActive(false);
        this.menuEl.classList.remove('title-transitioning');
        this.transitioning = false;
        resolve();
      }, this.TRANSITION_DURATION * 1000);
    });
  }

  getAvgFrameMs(): number {
    return this.lastAvgFrameMs;
  }

  getQualityLevel(): number {
    return 2;
  }

  setActive(visible: boolean) {
    if (visible === this.active) return;
    this.active = visible;
    if (visible) {
      this.transitioning = false;
      this.resizeCanvas();
      if (this.themeStarted && !this.audio.isTitleMuted()) {
        this.audio.startTitleTheme();
      }
      this.startSparkleLoop();
    } else {
      cancelAnimationFrame(this.rafId);
      this.closeModals(true);
      this.audio.stopTitleTheme(0.8);
    }
  }

  dispose() {
    this.setActive(false);
    removeEventListener('resize', this.onResize);
    removeEventListener('mousemove', this.onMouseMove);
    removeEventListener('keydown', this.onKeyDown);
    document.removeEventListener('visibilitychange', this.onVisibilityChange);
    this.menuEl.removeEventListener('pointerdown', this.onPointerDownUnlock);
  }

  private resizeCanvas() {
    this.viewW = Math.max(320, window.innerWidth);
    this.viewH = Math.max(240, window.innerHeight);
    this.dpr = Math.min(window.devicePixelRatio || 1, 1.5);
    this.canvas.width = Math.round(this.viewW * this.dpr);
    this.canvas.height = Math.round(this.viewH * this.dpr);
  }

  private initSparkles() {
    for (let i = 0; i < this.SPARKLE_COUNT; i++) {
      this.spX[i] = Math.random();
      this.spY[i] = Math.random();
      this.spR[i] = 1.0 + Math.random() * 2.1;
      this.spPhase[i] = Math.random() * Math.PI * 2;
      this.spVy[i] = -(0.008 + Math.random() * 0.016);
      this.spVx[i] = (Math.random() - 0.5) * 0.006;
    }
  }

  private startSparkleLoop() {
    cancelAnimationFrame(this.rafId);
    let lastTs = performance.now();
    const tick = (now: number) => {
      if (!this.active) return;
      const rawMs = now - lastTs;
      lastTs = now;
      this.lastAvgFrameMs = this.lastAvgFrameMs * 0.92 + Math.min(50, rawMs) * 0.08;
      const dt = Math.min(0.05, Math.max(0.001, rawMs / 1000));

      const w = this.canvas.width;
      const h = this.canvas.height;
      const ctx = this.ctx;
      ctx.clearRect(0, 0, w, h);

      if (!this.reducedMotion) {
        const isCold = this.storyPhase === 'star-theft';
        const isCompleted = this.storyPhase === 'completed';
        const alphaMult = this.transitioning ? Math.max(0, 1 - this.transitionElapsed / 0.8) : 1;
        const count = isCompleted ? this.SPARKLE_COUNT : Math.round(this.SPARKLE_COUNT * 0.72);

        for (let i = 0; i < count; i++) {
          this.spX[i] = (this.spX[i] + this.spVx[i] * dt + 1) % 1;
          this.spY[i] = (this.spY[i] + this.spVy[i] * dt + 1) % 1;
          const tw = 0.25 + 0.75 * (0.5 + 0.5 * Math.sin(this.elapsed * 1.8 + this.spPhase[i]));
          const a = tw * (isCold ? 0.26 : isCompleted ? 0.55 : 0.4) * alphaMult;
          if (a < 0.02) continue;
          const px = this.spX[i] * w;
          const py = this.spY[i] * h;
          const r = this.spR[i] * this.dpr;
          ctx.fillStyle = isCold
            ? `rgba(210, 232, 255, ${a.toFixed(3)})`
            : `rgba(255, 236, 184, ${a.toFixed(3)})`;
          ctx.beginPath();
          ctx.arc(px, py, r, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      this.rafId = requestAnimationFrame(tick);
    };
    this.rafId = requestAnimationFrame(tick);
  }
}
