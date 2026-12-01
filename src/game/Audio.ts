/**
 * Lightweight procedural Web Audio synthesizer for Phase 1.
 * Stubs BGM, chimes, heartbeat, and fleeing footsteps without requiring external audio files.
 * TODO(audio-assets): Replace synthesized cues/BGM with final .ogg/.mp3 tracks when art/audio assets land.
 */
import { BgmPlayer, BgmTrackId } from './BgmPlayer';

export type MusicMood =
  | 'village'
  | 'cottage'
  | 'market'
  | 'star-theft'
  | 'cold-morning'
  | 'forest'
  | 'rashia'
  | 'cooking'
  | 'memory'
  | 'restoration';

interface MoodScore {
  stepMs: number;
  melody: ReadonlyArray<number | null>;
  bass: ReadonlyArray<number | null>;
  padChord: ReadonlyArray<number>;
  voice: 'celesta' | 'musicbox' | 'pizzicato' | 'piano' | 'harp' | 'strings';
  sparkle: boolean;
  windLevel: number;
  gainScale: number;
}

// Cohesive original thematic scores built around the F-major / D-minor Paschia leitmotif
const MOOD_SCORES: Record<MusicMood, MoodScore> = {
  village: {
    stepMs: 740,
    melody: [
      349.23, 440.0, 523.25, 659.25, 587.33, 523.25, 440.0, 392.0,
      349.23, 440.0, 523.25, 698.46, 659.25, 587.33, 523.25, 440.0
    ],
    bass: [174.61, null, 220.0, null, 233.08, null, 196.0, null, 174.61, null, 261.63, null, 220.0, null, 174.61, null],
    padChord: [174.61, 220.0, 261.63],
    voice: 'celesta',
    sparkle: true,
    windLevel: 0.08,
    gainScale: 1.0
  },
  cottage: {
    stepMs: 840,
    melody: [
      523.25, 659.25, 587.33, 523.25, 440.0, null, 349.23, 440.0,
      523.25, 698.46, 659.25, 523.25, 440.0, 392.0, 349.23, null
    ],
    bass: [174.61, null, null, null, 220.0, null, null, null, 233.08, null, null, null, 196.0, null, 174.61, null],
    padChord: [174.61, 261.63, 349.23],
    voice: 'musicbox',
    sparkle: false,
    windLevel: 0.0,
    gainScale: 0.88
  },
  market: {
    stepMs: 540,
    melody: [
      349.23, 440.0, 523.25, 587.33, 698.46, 659.25, 587.33, 523.25,
      440.0, 523.25, 587.33, 659.25, 523.25, 440.0, 392.0, 349.23
    ],
    bass: [174.61, 261.63, 220.0, 261.63, 233.08, 293.66, 196.0, 261.63],
    padChord: [174.61, 220.0, 261.63, 329.63],
    voice: 'pizzicato',
    sparkle: true,
    windLevel: 0.05,
    gainScale: 1.05
  },
  'star-theft': {
    stepMs: 1160,
    melody: [
      349.23, null, 329.63, null, null, 293.66, null, 261.63,
      null, 293.66, null, null, 220.0, null, null, null
    ],
    bass: [146.83, null, null, null, 130.81, null, null, null, 116.54, null, null, null, 110.0, null, null, null],
    padChord: [146.83, 174.61, 220.0],
    voice: 'piano',
    sparkle: false,
    windLevel: 0.28,
    gainScale: 0.78
  },
  'cold-morning': {
    stepMs: 1040,
    melody: [
      293.66, null, 349.23, 440.0, null, 392.0, 349.23, null,
      293.66, null, 440.0, 523.25, null, 440.0, 349.23, null
    ],
    bass: [146.83, null, null, null, 174.61, null, null, null, 196.0, null, null, null, 146.83, null, null, null],
    padChord: [146.83, 220.0, 261.63],
    voice: 'piano',
    sparkle: false,
    windLevel: 0.18,
    gainScale: 0.82
  },
  forest: {
    stepMs: 700,
    melody: [
      293.66, 349.23, 440.0, 523.25, 587.33, 523.25, 440.0, null,
      329.63, 392.0, 440.0, 587.33, 523.25, 440.0, 349.23, null
    ],
    bass: [146.83, null, 220.0, null, 174.61, null, 220.0, null, 164.81, null, 220.0, null, 146.83, null, null, null],
    padChord: [146.83, 220.0, 329.63],
    voice: 'harp',
    sparkle: true,
    windLevel: 0.22,
    gainScale: 0.92
  },
  rashia: {
    stepMs: 880,
    melody: [
      349.23, 440.0, 523.25, null, 440.0, 392.0, 349.23, null,
      392.0, 440.0, 523.25, 587.33, 523.25, 440.0, 349.23, null
    ],
    bass: [174.61, null, null, null, 233.08, null, null, null, 196.0, null, null, null, 174.61, null, null, null],
    padChord: [174.61, 220.0, 261.63],
    voice: 'piano',
    sparkle: false,
    windLevel: 0.0,
    gainScale: 0.85
  },
  cooking: {
    stepMs: 660,
    melody: [
      349.23, 440.0, 523.25, 587.33, 523.25, 440.0, 392.0, 440.0,
      349.23, 440.0, 523.25, 698.46, 659.25, 587.33, 523.25, 440.0
    ],
    bass: [174.61, null, 261.63, null, 233.08, null, 196.0, null, 174.61, null, 220.0, null, 261.63, null, 174.61, null],
    padChord: [174.61, 220.0, 261.63, 349.23],
    voice: 'pizzicato',
    sparkle: true,
    windLevel: 0.0,
    gainScale: 0.92
  },
  memory: {
    stepMs: 920,
    melody: [
      698.46, 659.25, 587.33, 523.25, 440.0, null, 523.25, 587.33,
      698.46, 880.0, 783.99, 698.46, 659.25, 523.25, 440.0, null
    ],
    bass: [174.61, null, null, null, 220.0, null, null, null, 233.08, null, null, null, 174.61, null, null, null],
    padChord: [174.61, 220.0, 261.63, 349.23],
    voice: 'musicbox',
    sparkle: true,
    windLevel: 0.0,
    gainScale: 0.95
  },
  restoration: {
    stepMs: 680,
    melody: [
      349.23, 440.0, 523.25, 659.25, 698.46, 659.25, 587.33, 523.25,
      440.0, 523.25, 659.25, 698.46, 880.0, 783.99, 698.46, 523.25
    ],
    bass: [174.61, 261.63, 220.0, 261.63, 233.08, 293.66, 261.63, 174.61],
    padChord: [174.61, 220.0, 261.63, 349.23, 440.0],
    voice: 'strings',
    sparkle: true,
    windLevel: 0.04,
    gainScale: 1.12
  }
};

/**
 * Adaptive Cinematic Winter Soundtrack & Procedural SFX Engine for A Christmas Story.
 * Evolves a single cohesive F-major / D-minor leitmotif smoothly across 10 narrative &
 * environmental moods with dialogue ducking, persistent volume/mute settings, and story cues.
 */
export class AudioManager {
  private ctx?: AudioContext;
  private masterGain?: GainNode;
  private musicBus?: GainNode;
  private ambienceBus?: GainNode;
  private sfxBus?: GainNode;
  private dialogueBus?: GainNode;
  private bgmGain?: GainNode;
  private memoryMuffleFilter?: BiquadFilterNode;
  private bgmTimer?: number;
  private titleGain?: GainNode;
  private titleTimer?: number;
  private titleActive = false;
  private titleMuted = false;
  private masterVolume = 1.0;
  private titleVolume = 0.85;
  private sfxVolume = 0.85;
  private ambientVolume = 0.8;
  private dialogueVolume = 1.0;
  private titleNoteIdx = 0;
  private bgmActive = false;
  private activeMusicOwner: 'none' | 'title' | 'bgm' | 'storybook-intro' | 'opening-credits' = 'none';
  private noteIndex = 0;
  private currentMood: MusicMood = 'village';
  private dialogueDuck = false;
  private suspenseDuck = false;
  private eventDuck = false;
  private eventDuckTimer?: number;
  private cinematicAmbienceDuck = false;
  private cookingProgress = 0;
  private padTick = 0;
  private readonly sfxCooldowns = new Map<string, number>();
  private userUnlocked = false;
  readonly bgm: BgmPlayer;

  private static readonly DUCK_CONFIG = {
    dialogueMusic: 0.42,
    dialogueAmbience: 0.62,
    suspenseMusic: 0.34,
    eventMusic: 0.58,
    eventAmbience: 0.72,
    cinematicAmbience: 0.25
  } as const;

  constructor() {
    this.bgm = new BgmPlayer(() => {
      const ctx = this.ensureContext();
      if (!ctx || !this.musicBus) return null;
      return { ctx, bus: this.musicBus };
    });
    if (typeof window !== 'undefined') {
      const unlock = () => {
        this.userUnlocked = true;
        const ctx = this.ensureContext();
        if (ctx && ctx.state === 'suspended') {
          void ctx.resume().then(() => {
            this.refreshCategoryBuses(0.08);
            this.bgm.unlock();
          }).catch(() => {});
        } else {
          this.bgm.unlock();
        }
      };
      window.addEventListener('pointerdown', unlock, { passive: true });
      window.addEventListener('keydown', unlock, { passive: true });
      window.addEventListener('touchstart', unlock, { passive: true });
    }
  }

  /** Synchronously unlocks and resumes the AudioContext inside a user click/gesture event. */
  unlockFromGesture() {
    this.userUnlocked = true;
    const ctx = this.ensureContext();
    if (ctx && ctx.state === 'suspended') {
      void ctx.resume().then(() => {
        this.refreshCategoryBuses(0.06);
        this.bgm.unlock();
      }).catch(() => {});
    } else {
      this.bgm.unlock();
    }
  }

  /** Smoothly ramps an AudioParam from its true current computed value without ever snapping to 0.0001. */
  private rampParam(param: AudioParam, target: number, rampSec = 0.25) {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    const safeTarget = Math.max(0.0001, target);
    const tc = Math.max(0.015, rampSec / 3);
    param.cancelScheduledValues(now);
    param.setTargetAtTime(safeTarget, now, tc);
  }

  private ensureContext(): AudioContext | undefined {
    if (typeof window === 'undefined' || !window.AudioContext) return undefined;
    if (!this.ctx) {
      this.ctx = new AudioContext();
      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = this.masterVolume;
      this.masterGain.connect(this.ctx.destination);

      this.memoryMuffleFilter = this.ctx.createBiquadFilter();
      this.memoryMuffleFilter.type = 'lowpass';
      this.memoryMuffleFilter.frequency.value = 18000;
      this.memoryMuffleFilter.connect(this.masterGain);

      this.musicBus = this.ctx.createGain();
      this.musicBus.gain.value = this.computeMusicBusGain();
      this.musicBus.connect(this.memoryMuffleFilter);

      this.ambienceBus = this.ctx.createGain();
      this.ambienceBus.gain.value = this.computeAmbienceBusGain();
      this.ambienceBus.connect(this.masterGain);

      this.sfxBus = this.ctx.createGain();
      this.sfxBus.gain.value = this.sfxVolume * 1.45;
      this.sfxBus.connect(this.masterGain);

      this.dialogueBus = this.ctx.createGain();
      this.dialogueBus.gain.value = this.dialogueVolume;
      this.dialogueBus.connect(this.masterGain);

      this.bgmGain = this.ctx.createGain();
      this.bgmGain.gain.value = 0.0001;
      this.bgmGain.connect(this.musicBus);
    }
    if (this.ctx.state === 'suspended' && this.userUnlocked) {
      void this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  /** Returns the centralized SFX output node so every sound effect respects SFX & Master volume. */
  private getSfxOut(ctx: AudioContext): AudioNode {
    return this.sfxBus ?? ctx.destination;
  }

  /** Returns the centralized Ambience output node so every ambient loop respects Ambience, Ducking & Master volume. */
  private getAmbienceOut(ctx: AudioContext): AudioNode {
    return this.ambienceBus ?? ctx.destination;
  }

  /** Prevents identical sound effects from stacking excessively within cooldownMs. */
  private canPlaySfx(key: string, cooldownMs = 75): boolean {
    const now = performance.now();
    const prev = this.sfxCooldowns.get(key) ?? 0;
    if (now - prev < cooldownMs) return false;
    this.sfxCooldowns.set(key, now);
    return true;
  }

  private computeMusicBusGain(): number {
    if (this.titleMuted) return 0.0001;
    let g = this.titleVolume;
    if (this.dialogueDuck) g *= AudioManager.DUCK_CONFIG.dialogueMusic;
    if (this.suspenseDuck) g *= AudioManager.DUCK_CONFIG.suspenseMusic;
    if (this.eventDuck) g *= AudioManager.DUCK_CONFIG.eventMusic;
    return Math.max(0.0001, g);
  }

  private computeAmbienceBusGain(): number {
    let g = this.ambientVolume;
    if (this.dialogueDuck) g *= AudioManager.DUCK_CONFIG.dialogueAmbience;
    if (this.eventDuck) g *= AudioManager.DUCK_CONFIG.eventAmbience;
    if (this.cinematicAmbienceDuck) g *= AudioManager.DUCK_CONFIG.cinematicAmbience;
    return Math.max(0.0001, g);
  }

  private refreshCategoryBuses(rampSec = 0.25) {
    if (!this.ctx) return;
    if (this.masterGain) this.rampParam(this.masterGain.gain, this.masterVolume, rampSec);
    if (this.musicBus) this.rampParam(this.musicBus.gain, this.computeMusicBusGain(), rampSec);
    if (this.ambienceBus) this.rampParam(this.ambienceBus.gain, this.computeAmbienceBusGain(), rampSec);
    if (this.sfxBus) this.rampParam(this.sfxBus.gain, this.sfxVolume * 1.45, rampSec);
    if (this.dialogueBus) this.rampParam(this.dialogueBus.gain, this.dialogueVolume, rampSec);
  }

  private computeTargetBgmGain(): number {
    const score = MOOD_SCORES[this.currentMood];
    return Math.max(0.0001, 0.072 * score.gainScale);
  }

  private refreshBgmGain(rampSec = 0.45) {
    this.refreshCategoryBuses(rampSec);
    if (!this.ctx || !this.bgmGain || !this.bgmActive) return;
    this.rampParam(this.bgmGain.gain, this.computeTargetBgmGain(), rampSec);
  }

  /** Temporarily ducks background music & ambience so high-priority story/quest events stand out clearly. */
  duckForStoryEvent(durationMs = 1100) {
    this.eventDuck = true;
    this.refreshCategoryBuses(0.18);
    clearTimeout(this.eventDuckTimer);
    this.eventDuckTimer = window.setTimeout(() => {
      this.eventDuck = false;
      this.refreshCategoryBuses(0.55);
    }, durationMs);
  }

  /** Ducks or restores environmental ambience during cinematics or pause menus. */
  setCinematicAmbienceDuck(active: boolean, rampSec = 0.4) {
    if (this.cinematicAmbienceDuck === active) return;
    this.cinematicAmbienceDuck = active;
    this.refreshCategoryBuses(rampSec);
  }

  /** Stops all scene-specific ambient & temporary cinematic loops cleanly (for scene transitions, resets, and skips). */
  stopAllSceneLoops(fadeSec = 0.25) {
    this.setCookingLoops(false, 0);
    this.stopFrostAmbience(fadeSec);
    this.stopStorybookIntroAudio(fadeSec);
    this.stopForestBgm();
    this.suspenseDuck = false;
    this.eventDuck = false;
    this.cinematicAmbienceDuck = false;
    clearTimeout(this.eventDuckTimer);
    this.refreshCategoryBuses(fadeSec);
  }

  private moodToBgmTrack(mood: MusicMood): { trackId: BgmTrackId; priority: 'exploration' | 'location' | 'narrative'; fadeSec: number } {
    switch (mood) {
      case 'cottage':
        return { trackId: 'cozy-cottage', priority: 'location', fadeSec: 2.2 };
      case 'forest':
        return { trackId: 'whispers-unknown', priority: 'location', fadeSec: 2.2 };
      case 'rashia':
      case 'cooking':
      case 'memory':
        return { trackId: 'rashia-cottage', priority: 'location', fadeSec: 2.2 };
      case 'star-theft':
      case 'cold-morning':
        return { trackId: 'snow-stopped', priority: 'narrative', fadeSec: 2.6 };
      case 'restoration':
      case 'village':
      case 'market':
      default:
        return { trackId: 'storybook', priority: 'exploration', fadeSec: 2.2 };
    }
  }

  /** Temporarily overrides environmental/narrative music during a major emotional cutscene. */
  setCutsceneBgm(trackId: BgmTrackId, fadeSec = 2.6) {
    this.bgm.setLayer('cutscene', trackId, fadeSec);
  }

  /** Ends cutscene music override and smoothly restores the current location/narrative soundtrack. */
  clearCutsceneBgm(fadeSec = 2.2) {
    this.bgm.clearLayer('cutscene', fadeSec);
  }

  /** Smoothly transitions the adaptive soundtrack to a new environmental or emotional mood without abrupt restarts. */
  setMusicMood(mood: MusicMood, fadeSec = 2.2) {
    const changed = mood !== this.currentMood;
    this.currentMood = mood;
    if (!this.bgmActive) return;
    if (!changed) return;
    const mapped = this.moodToBgmTrack(mood);
    // Clear stale narrative/location layers when switching back to exploration/location
    if (mapped.priority === 'exploration') {
      this.bgm.clearLayer('location', fadeSec);
      this.bgm.clearLayer('narrative', fadeSec);
      this.bgm.setLayer('exploration', mapped.trackId, fadeSec);
    } else if (mapped.priority === 'location') {
      this.bgm.clearLayer('narrative', fadeSec);
      this.bgm.setLayer('location', mapped.trackId, fadeSec);
    } else {
      this.bgm.setLayer('narrative', mapped.trackId, Math.max(fadeSec, mapped.fadeSec));
    }
  }

  getMusicMood(): MusicMood {
    return this.currentMood;
  }

  /** Smoothly ducks background music and ambience during dialogue & choices so lines remain crystal-clear. */
  setDialogueDuck(active: boolean) {
    if (this.dialogueDuck === active) return;
    this.dialogueDuck = active;
    this.refreshCategoryBuses(0.32);
  }

  /** Progressively warms the kitchen soundtrack (0..1) as Rashia's soup comes together. */
  setCookingProgress(progress: number) {
    this.cookingProgress = Math.max(0, Math.min(1, progress));
  }

  private restartBgmScheduler() {
    clearInterval(this.bgmTimer);
    if (!this.bgmActive) return;
    const score = MOOD_SCORES[this.currentMood];
    const scheduleStep = () => {
      if (!this.bgmActive || !this.ctx || !this.bgmGain) return;
      const ctx = this.ctx;
      const now = ctx.currentTime;
      const sc = MOOD_SCORES[this.currentMood];
      const step = this.noteIndex++;
      const freq = sc.melody[step % sc.melody.length];
      const bassFreq = sc.bass[step % sc.bass.length];

      // 1. Melodic voice tailored to the active mood's instrumentation
      if (freq) {
        const osc = ctx.createOscillator();
        const env = ctx.createGain();
        const isMusicBox = sc.voice === 'musicbox' || sc.voice === 'celesta';
        osc.type = sc.voice === 'pizzicato' ? 'triangle' : isMusicBox ? 'sine' : 'triangle';
        const pitchMult = sc.voice === 'musicbox' && step % 4 === 0 ? 1.0 : 1.0;
        osc.frequency.setValueAtTime(freq * pitchMult, now);

        const attack = sc.voice === 'pizzicato' ? 0.012 : sc.voice === 'strings' ? 0.14 : 0.035;
        const release = sc.voice === 'pizzicato' ? 0.34 : sc.voice === 'harp' ? 0.85 : sc.voice === 'strings' ? 1.35 : 1.05;
        const peak = sc.voice === 'pizzicato' ? 0.62 : 0.72;

        env.gain.setValueAtTime(0.0001, now);
        env.gain.linearRampToValueAtTime(peak, now + attack);
        env.gain.exponentialRampToValueAtTime(0.0008, now + release);
        osc.connect(env);
        env.connect(this.bgmGain);
        osc.start(now);
        osc.stop(now + release + 0.06);

        // Delicate octave bell/celesta harmonic shimmer on sparkle moods (and progressive cooking warmth!)
        const doSparkle = sc.sparkle && (this.currentMood !== 'cooking' || this.cookingProgress > 0.35) && step % 2 === 0;
        if (doSparkle) {
          const bell = ctx.createOscillator();
          const bEnv = ctx.createGain();
          bell.type = 'sine';
          bell.frequency.setValueAtTime(freq * 2, now);
          const bellPeak = this.currentMood === 'restoration' ? 0.26 : this.currentMood === 'cooking' ? 0.1 + this.cookingProgress * 0.14 : 0.16;
          bEnv.gain.setValueAtTime(0.0001, now);
          bEnv.gain.linearRampToValueAtTime(bellPeak, now + 0.015);
          bEnv.gain.exponentialRampToValueAtTime(0.0005, now + 0.75);
          bell.connect(bEnv);
          bEnv.connect(this.bgmGain);
          bell.start(now);
          bell.stop(now + 0.8);
        }
      }

      // 2. Soft piano / pizzicato bass accompaniment
      if (bassFreq) {
        const bOsc = ctx.createOscillator();
        const bEnv = ctx.createGain();
        bOsc.type = sc.voice === 'pizzicato' ? 'triangle' : 'sine';
        bOsc.frequency.setValueAtTime(bassFreq, now);
        const bDur = sc.voice === 'pizzicato' ? 0.35 : 1.55;
        bEnv.gain.setValueAtTime(0.0001, now);
        bEnv.gain.linearRampToValueAtTime(0.36, now + 0.04);
        bEnv.gain.exponentialRampToValueAtTime(0.0008, now + bDur);
        bOsc.connect(bEnv);
        bEnv.connect(this.bgmGain);
        bOsc.start(now);
        bOsc.stop(now + bDur + 0.05);
      }

      // 3. Warm sustained orchestral string pad every 4 beats
      this.padTick++;
      if (this.padTick % 4 === 1) {
        const padGainScale =
          this.currentMood === 'restoration' ? 0.18 :
          this.currentMood === 'cooking' ? 0.06 + this.cookingProgress * 0.1 :
          0.11;
        for (const pFreq of sc.padChord) {
          const pOsc = ctx.createOscillator();
          const pEnv = ctx.createGain();
          pOsc.type = 'sine';
          pOsc.frequency.setValueAtTime(pFreq, now);
          pEnv.gain.setValueAtTime(0.0001, now);
          pEnv.gain.linearRampToValueAtTime(padGainScale, now + 0.8);
          pEnv.gain.exponentialRampToValueAtTime(0.0008, now + 3.2);
          pOsc.connect(pEnv);
          pEnv.connect(this.bgmGain);
          pOsc.start(now);
          pOsc.stop(now + 3.3);
        }
      }
    };

    scheduleStep();
    this.bgmTimer = window.setInterval(scheduleStep, score.stepMs);
  }

  startBgm() {
    const ctx = this.ensureContext();
    if (!ctx) return;
    if (this.titleActive) this.stopTitleTheme(0.9);
    if (this.activeMusicOwner === 'opening-credits') this.stopOpeningCreditsAudio(0.6);
    if (this.activeMusicOwner === 'storybook-intro') this.stopStorybookIntroAudio(0.8);
    this.activeMusicOwner = 'bgm';
    this.bgmActive = true;
    clearInterval(this.bgmTimer);
    this.bgmTimer = undefined;
    if (this.bgmGain) this.rampParam(this.bgmGain.gain, 0.0001, 0.2);
    this.refreshCategoryBuses(0.2);
    const mapped = this.moodToBgmTrack(this.currentMood);
    this.bgm.setLayer('exploration', 'storybook', 2.0);
    if (mapped.priority !== 'exploration') {
      this.bgm.setLayer(mapped.priority, mapped.trackId, mapped.fadeSec);
    }
  }

  /** Plays "The Star's Journey" across the title screen & opening reveal (fades out cleanly on game start). */
  startTitleTheme() {
    const ctx = this.ensureContext();
    if (!ctx) return;
    if (this.bgmActive) this.stopBgm(0.9);
    if (this.activeMusicOwner === 'opening-credits') this.stopOpeningCreditsAudio(0.6);
    if (this.activeMusicOwner === 'storybook-intro') this.stopStorybookIntroAudio(0.6);
    this.setCookingLoops(false, 0);
    this.activeMusicOwner = 'title';
    this.titleActive = true;
    clearInterval(this.titleTimer);
    this.titleTimer = undefined;
    this.refreshCategoryBuses(0.2);
    this.bgm.setLayer('opening', 'stars-journey', 1.8);
  }

  stopTitleTheme(fadeSec = 1.4) {
    this.titleActive = false;
    if (this.activeMusicOwner === 'title') this.activeMusicOwner = 'none';
    clearInterval(this.titleTimer);
    this.titleTimer = undefined;
    if (this.ctx && this.titleGain) {
      this.rampParam(this.titleGain.gain, 0.0001, fadeSec);
    }
    this.bgm.clearLayer('opening', fadeSec);
  }

  setTitleMuted(muted: boolean) {
    this.titleMuted = muted;
    this.bgm.setMuted(muted);
    this.refreshCategoryBuses(0.22);
  }

  setMasterVolume(volume: number) {
    this.masterVolume = Math.max(0, Math.min(1, volume));
    this.refreshCategoryBuses(0.12);
  }

  getMasterVolume(): number {
    return this.masterVolume;
  }

  setTitleVolume(volume: number) {
    this.titleVolume = Math.max(0, Math.min(1, volume));
    this.refreshCategoryBuses(0.12);
  }

  getTitleVolume(): number {
    return this.titleVolume;
  }

  setSfxVolume(volume: number) {
    this.sfxVolume = Math.max(0, Math.min(1, volume));
    this.refreshCategoryBuses(0.12);
  }

  getSfxVolume(): number {
    return this.sfxVolume;
  }

  setAmbientVolume(volume: number) {
    this.ambientVolume = Math.max(0, Math.min(1, volume));
    this.refreshCategoryBuses(0.12);
  }

  getAmbientVolume(): number {
    return this.ambientVolume;
  }

  setDialogueVolume(volume: number) {
    this.dialogueVolume = Math.max(0, Math.min(1, volume));
    this.refreshCategoryBuses(0.12);
  }

  getDialogueVolume(): number {
    return this.dialogueVolume;
  }

  /** Exposes the Web Audio context and dialogue bus for VoiceManager pre-recorded voice clips. */
  getDialogueOutput(): { ctx: AudioContext; bus: GainNode } | null {
    const ctx = this.ensureContext();
    if (!ctx || !this.dialogueBus) return null;
    return { ctx, bus: this.dialogueBus };
  }

  isTitleMuted(): boolean {
    return this.titleMuted;
  }

  playTitleButtonClick() {
    if (!this.canPlaySfx('ui-click', 65)) return;
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const env = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(660, now);
    osc.frequency.exponentialRampToValueAtTime(880, now + 0.08);
    env.gain.setValueAtTime(0.04, now);
    env.gain.exponentialRampToValueAtTime(0.0001, now + 0.12);
    osc.connect(env);
    env.connect(this.getSfxOut(ctx));
    osc.start(now);
    osc.stop(now + 0.14);
  }

  /** Subtly ducks cozy BGM and plays a sneaky low woodwind/pizzicato undertone during mischievous thoughts. */
  setBgmSuspense(active: boolean) {
    this.suspenseDuck = active;
    this.refreshBgmGain(0.45);
    const ctx = this.ensureContext();
    if (!ctx || this.titleMuted) return;
    const now = ctx.currentTime;
    if (active) {
      // Soft mysterious minor-third plucked undertone (playful, not scary)
      const notes = [196.0, 233.08, 220.0, 185.0];
      notes.forEach((freq, idx) => {
        const osc = ctx.createOscillator();
        const env = ctx.createGain();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(freq, now + idx * 0.42);
        env.gain.setValueAtTime(0.0001, now + idx * 0.42);
        env.gain.linearRampToValueAtTime(0.045 * this.sfxVolume, now + idx * 0.42 + 0.04);
        env.gain.exponentialRampToValueAtTime(0.0001, now + idx * 0.42 + 0.48);
        osc.connect(env);
        env.connect(this.getSfxOut(ctx));
        osc.start(now + idx * 0.42);
        osc.stop(now + idx * 0.42 + 0.52);
      });
    }
  }

  /** Delicate, playful 4-note curious pizzicato + bell accent for Murph (never interrupts BGM). */
  playMurphMotif() {
    const ctx = this.ensureContext();
    if (!ctx || this.titleMuted) return;
    const now = ctx.currentTime;
    const notes = [523.25, 659.25, 587.33, 783.99];
    notes.forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const env = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now + i * 0.11);
      env.gain.setValueAtTime(0.0001, now + i * 0.11);
      env.gain.linearRampToValueAtTime(0.042 * this.sfxVolume, now + i * 0.11 + 0.015);
      env.gain.exponentialRampToValueAtTime(0.0001, now + i * 0.11 + 0.34);
      osc.connect(env);
      env.connect(this.getSfxOut(ctx));
      osc.start(now + i * 0.11);
      osc.stop(now + i * 0.11 + 0.38);
    });
  }

  /** Subtle woodland harp & snow-bell accent for Pinewhistle Wood scenic stops. */
  playScenicStopAccent() {
    const ctx = this.ensureContext();
    if (!ctx || this.titleMuted) return;
    const now = ctx.currentTime;
    const notes = [440.0, 587.33, 698.46];
    notes.forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const env = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, now + i * 0.16);
      env.gain.setValueAtTime(0.0001, now + i * 0.16);
      env.gain.linearRampToValueAtTime(0.036 * this.sfxVolume, now + i * 0.16 + 0.03);
      env.gain.exponentialRampToValueAtTime(0.0001, now + i * 0.16 + 0.65);
      osc.connect(env);
      env.connect(this.getSfxOut(ctx));
      osc.start(now + i * 0.16);
      osc.stop(now + i * 0.16 + 0.7);
    });
  }

  /** Tactile soft parchment chime when opening or closing Rashia's Recipe Book. */
  playRecipeBookCue(opening: boolean) {
    const ctx = this.ensureContext();
    if (!ctx || this.titleMuted) return;
    const now = ctx.currentTime;
    const freqs = opening ? [523.25, 659.25] : [587.33, 440.0];
    freqs.forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const env = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now + i * 0.08);
      env.gain.setValueAtTime(0.0001, now + i * 0.08);
      env.gain.linearRampToValueAtTime(0.032 * this.sfxVolume, now + i * 0.08 + 0.015);
      env.gain.exponentialRampToValueAtTime(0.0001, now + i * 0.08 + 0.28);
      osc.connect(env);
      env.connect(this.getSfxOut(ctx));
      osc.start(now + i * 0.08);
      osc.stop(now + i * 0.08 + 0.32);
    });
  }

  /** Brief, playful comedic surprise sting for Sindhu's sudden cheerful "HI!" (never harsh or loud). */
  playComedicStartle() {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    // Quick upbeat pizzicato jump + bright bell pop
    const notes = [
      { f: 523.25, t: 0, dur: 0.12, g: 0.085, type: 'triangle' as OscillatorType },
      { f: 783.99, t: 0.045, dur: 0.22, g: 0.09, type: 'sine' as OscillatorType },
      { f: 1046.5, t: 0.08, dur: 0.34, g: 0.06, type: 'sine' as OscillatorType }
    ];
    for (const n of notes) {
      const osc = ctx.createOscillator();
      const env = ctx.createGain();
      osc.type = n.type;
      osc.frequency.setValueAtTime(n.f, now + n.t);
      env.gain.setValueAtTime(0.0001, now + n.t);
      env.gain.linearRampToValueAtTime(n.g, now + n.t + 0.015);
      env.gain.exponentialRampToValueAtTime(0.0001, now + n.t + n.dur);
      osc.connect(env);
      env.connect(this.getSfxOut(ctx));
      osc.start(now + n.t);
      osc.stop(now + n.t + n.dur + 0.03);
    }
  }

  /** Gently muffles BGM with a warm low-pass filter during Step 8 3D memory replays. */
  setMemoryMuffle(active: boolean) {
    if (active) {
      this.setMusicMood('memory', 0.65);
    }
    if (!this.ctx || !this.memoryMuffleFilter) return;
    const now = this.ctx.currentTime;
    this.memoryMuffleFilter.frequency.cancelScheduledValues(now);
    this.memoryMuffleFilter.frequency.setTargetAtTime(active ? 1150 : 18000, now, 0.25);
  }

  stopBgm(fadeSec = 0.8) {
    this.bgmActive = false;
    if (this.activeMusicOwner === 'bgm') this.activeMusicOwner = 'none';
    if (this.bgmTimer !== undefined) {
      clearInterval(this.bgmTimer);
      this.bgmTimer = undefined;
    }
    if (this.ctx && this.bgmGain) {
      this.rampParam(this.bgmGain.gain, 0.0001, fadeSec);
    }
    this.bgm.clearLayer('exploration', fadeSec);
    this.bgm.clearLayer('location', fadeSec);
    this.bgm.clearLayer('narrative', fadeSec);
    this.bgm.clearLayer('cutscene', fadeSec);
  }

  duckBgm(factor: number, durationSec = 0.6) {
    if (!this.ctx || !this.bgmGain || !this.bgmActive) return;
    const target = Math.max(0.0001, this.computeTargetBgmGain() * Math.max(0, Math.min(1, factor)));
    this.rampParam(this.bgmGain.gain, target, durationSec);
  }

  playObjectiveCue() {
    if (!this.canPlaySfx('objective-cue', 350)) return;
    const ctx = this.ensureContext();
    if (!ctx) return;
    this.duckForStoryEvent(550);
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(740, now);
    osc.frequency.exponentialRampToValueAtTime(987.77, now + 0.12);
    gain.gain.setValueAtTime(0.032, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.18);
    osc.connect(gain);
    gain.connect(this.getSfxOut(ctx));
    osc.start(now);
    osc.stop(now + 0.2);
  }

  playStarChime() {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const notes = [880, 1108.73, 1318.51, 1760];
    notes.forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      const t = now + i * 0.09;
      osc.frequency.setValueAtTime(freq, t);
      gain.gain.setValueAtTime(0.0001, t);
      gain.gain.linearRampToValueAtTime(0.045, t + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0008, t + 0.9);
      osc.connect(gain);
      gain.connect(this.getSfxOut(ctx));
      osc.start(t);
      osc.stop(t + 0.95);
    });
  }

  playHeartbeat(quiet = false) {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const peak = quiet ? 0.09 : 0.16;
    const beats = [
      { delay: 0, freq: 68, amp: peak },
      { delay: 0.2, freq: 54, amp: peak * 0.72 }
    ];
    for (const beat of beats) {
      const t = now + beat.delay;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(beat.freq, t);
      osc.frequency.exponentialRampToValueAtTime(32, t + 0.16);
      gain.gain.setValueAtTime(0.0001, t);
      gain.gain.linearRampToValueAtTime(beat.amp, t + 0.025);
      gain.gain.exponentialRampToValueAtTime(0.0008, t + 0.19);
      osc.connect(gain);
      gain.connect(this.getSfxOut(ctx));
      osc.start(t);
      osc.stop(t + 0.21);
    }
  }

  playFleeFootsteps(steps = 7) {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    for (let i = 0; i < steps; i++) {
      const t = now + i * 0.19;
      const bufferSize = Math.floor(ctx.sampleRate * 0.07);
      const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
      const data = buffer.getChannelData(0);
      for (let s = 0; s < bufferSize; s++) {
        data[s] = (Math.random() * 2 - 1) * Math.exp(-s / (bufferSize * 0.35));
      }
      const noise = ctx.createBufferSource();
      noise.buffer = buffer;

      const filter = ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.value = 320 + (i % 2) * 90;
      filter.Q.value = 1.4;

      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.14, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.08);

      noise.connect(filter);
      filter.connect(gain);
      gain.connect(this.getSfxOut(ctx));
      noise.start(t);
    }
  }

  /** Soft strings-like harmonic swell for the emotional market handoff. */
  playStringsSwell(durationSec = 2.4) {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const chord = [261.63, 329.63, 392.0, 523.25]; // Warm C major pad
    chord.forEach(freq => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, now);
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.linearRampToValueAtTime(0.022, now + durationSec * 0.45);
      gain.gain.exponentialRampToValueAtTime(0.0005, now + durationSec);
      osc.connect(gain);
      gain.connect(this.getSfxOut(ctx));
      osc.start(now);
      osc.stop(now + durationSec + 0.05);
    });
  }

  /** Radiant major-9th golden swell for the "Christmas is about giving" screen. */
  playGoldenSwell(durationSec = 2.5) {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const chord = [349.23, 440.0, 523.25, 659.25, 783.99];
    chord.forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      const t = now + i * 0.06;
      osc.frequency.setValueAtTime(freq, t);
      gain.gain.setValueAtTime(0.0001, t);
      gain.gain.linearRampToValueAtTime(0.028, t + durationSec * 0.35);
      gain.gain.exponentialRampToValueAtTime(0.0004, t + durationSec);
      osc.connect(gain);
      gain.connect(this.getSfxOut(ctx));
      osc.start(t);
      osc.stop(t + durationSec + 0.08);
    });
  }

  /** Single soft snow-crunch footstep attenuated by distance. */
  playSnowFootstep(volume = 0.09) {
    if (volume <= 0.005) return;
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const size = Math.floor(ctx.sampleRate * 0.065);
    const buffer = ctx.createBuffer(1, size, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < size; i++) {
      data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (size * 0.38));
    }
    const noise = ctx.createBufferSource();
    noise.buffer = buffer;
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = 620 + Math.random() * 180;
    filter.Q.value = 1.1;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(Math.min(0.14, volume), now);
    gain.gain.exponentialRampToValueAtTime(0.0008, now + 0.075);
    noise.connect(filter);
    filter.connect(gain);
    gain.connect(this.getSfxOut(ctx));
    noise.start(now);
  }

  playSoupLadle() {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(220, now);
    osc.frequency.exponentialRampToValueAtTime(360, now + 0.22);
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.04, now + 0.06);
    gain.gain.exponentialRampToValueAtTime(0.0008, now + 0.28);
    osc.connect(gain);
    gain.connect(this.getSfxOut(ctx));
    osc.start(now);
    osc.stop(now + 0.3);
  }

  playBowlClink() {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(1180, now);
    osc.frequency.exponentialRampToValueAtTime(920, now + 0.09);
    gain.gain.setValueAtTime(0.05, now);
    gain.gain.exponentialRampToValueAtTime(0.0008, now + 0.14);
    osc.connect(gain);
    gain.connect(this.getSfxOut(ctx));
    osc.start(now);
    osc.stop(now + 0.15);
  }

  playClothRustle() {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const size = Math.floor(ctx.sampleRate * 0.14);
    const buffer = ctx.createBuffer(1, size, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < size; i++) {
      data[i] = (Math.random() * 2 - 1) * Math.sin((i / size) * Math.PI);
    }
    const noise = ctx.createBufferSource();
    noise.buffer = buffer;
    const filter = ctx.createBiquadFilter();
    filter.type = 'highpass';
    filter.frequency.value = 1400;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.035, now);
    gain.gain.exponentialRampToValueAtTime(0.0008, now + 0.15);
    noise.connect(filter);
    filter.connect(gain);
    gain.connect(this.getSfxOut(ctx));
    noise.start(now);
  }

  playHandoffChime() {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    [659.25, 880, 1046.5].forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      const t = now + i * 0.08;
      osc.frequency.setValueAtTime(freq, t);
      gain.gain.setValueAtTime(0.001, t);
      gain.gain.linearRampToValueAtTime(0.038, t + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0006, t + 0.65);
      osc.connect(gain);
      gain.connect(this.getSfxOut(ctx));
      osc.start(t);
      osc.stop(t + 0.7);
    });
  }

  playReceivedChime() {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    [523.25, 659.25, 783.99, 1046.5].forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      const t = now + i * 0.06;
      osc.frequency.setValueAtTime(freq, t);
      gain.gain.setValueAtTime(0.001, t);
      gain.gain.linearRampToValueAtTime(0.035, t + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0006, t + 0.5);
      osc.connect(gain);
      gain.connect(this.getSfxOut(ctx));
      osc.start(t);
      osc.stop(t + 0.55);
    });
  }

  playDoorCreak() {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(160, now);
    osc.frequency.linearRampToValueAtTime(245, now + 0.28);
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = 320;
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.024, now + 0.06);
    gain.gain.exponentialRampToValueAtTime(0.0005, now + 0.32);
    osc.connect(filter);
    filter.connect(gain);
    gain.connect(this.getSfxOut(ctx));
    osc.start(now);
    osc.stop(now + 0.35);
  }

  playDoorClose() {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(110, now);
    osc.frequency.exponentialRampToValueAtTime(42, now + 0.14);
    gain.gain.setValueAtTime(0.09, now);
    gain.gain.exponentialRampToValueAtTime(0.0008, now + 0.16);
    osc.connect(gain);
    gain.connect(this.getSfxOut(ctx));
    osc.start(now);
    osc.stop(now + 0.18);
  }

  /** Shimmering magical stardust harp arpeggio when Murph materializes out of thin air. */
  playMagicAppearChime() {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const notes = [523.25, 659.25, 783.99, 987.77, 1174.66, 1567.98];
    notes.forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      const t = now + i * 0.085;
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, t);
      gain.gain.setValueAtTime(0.0001, t);
      gain.gain.linearRampToValueAtTime(0.048, t + 0.03);
      gain.gain.exponentialRampToValueAtTime(0.0005, t + 0.95);
      osc.connect(gain);
      gain.connect(this.getSfxOut(ctx));
      osc.start(t);
      osc.stop(t + 1.0);
    });
  }

  /** Cute bright little fox yip/chirp when Murph greets or calls out to guide you! */
  playFoxYip() {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    [0, 0.14].forEach((offset, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      const t = now + offset;
      osc.type = 'triangle';
      const base = i === 0 ? 740 : 860;
      osc.frequency.setValueAtTime(base, t);
      osc.frequency.exponentialRampToValueAtTime(base * 1.48, t + 0.055);
      osc.frequency.exponentialRampToValueAtTime(base * 1.12, t + 0.11);
      gain.gain.setValueAtTime(0.0001, t);
      gain.gain.linearRampToValueAtTime(0.045, t + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0006, t + 0.12);
      osc.connect(gain);
      gain.connect(this.getSfxOut(ctx));
      osc.start(t);
      osc.stop(t + 0.14);
    });
  }

  /** Cozy warm purr-trill & soft heart-chime when petting Murph and he nuzzles into your arms! */
  playFoxNuzzle() {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    // Soft warm harmonic swell + gentle rhythmic purr flutter
    const chord = [392.0, 493.88, 587.33, 783.99];
    chord.forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      const t = now + i * 0.07;
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, t);
      gain.gain.setValueAtTime(0.0001, t);
      gain.gain.linearRampToValueAtTime(0.032, t + 0.18);
      gain.gain.exponentialRampToValueAtTime(0.0005, t + 1.35);
      osc.connect(gain);
      gain.connect(this.getSfxOut(ctx));
      osc.start(t);
      osc.stop(t + 1.4);
    });
    // Gentle affectionate purr trill
    const purr = ctx.createOscillator();
    const lfo = ctx.createOscillator();
    const lfoGain = ctx.createGain();
    const purrGain = ctx.createGain();
    purr.type = 'triangle';
    purr.frequency.setValueAtTime(145, now);
    lfo.frequency.setValueAtTime(16, now);
    lfoGain.gain.setValueAtTime(0.015, now);
    purrGain.gain.setValueAtTime(0.024, now);
    purrGain.gain.exponentialRampToValueAtTime(0.0005, now + 1.15);
    lfo.connect(lfoGain);
    lfoGain.connect(purrGain.gain);
    purr.connect(purrGain);
    purrGain.connect(this.getSfxOut(ctx));
    purr.start(now);
    lfo.start(now);
    purr.stop(now + 1.2);
    lfo.stop(now + 1.2);
  }

  /** Soft procedural child cough fit (2 quiet coughs) for bedridden Rashia (swappable audio hook). */
  playRashiaCough(volume = 0.085) {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    [0, 0.24].forEach(offset => {
      const t = now + offset;
      const size = Math.floor(ctx.sampleRate * 0.12);
      const buffer = ctx.createBuffer(1, size, ctx.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < size; i++) {
        data[i] = (Math.random() * 2 - 1) * Math.sin((i / size) * Math.PI);
      }
      const noise = ctx.createBufferSource();
      noise.buffer = buffer;
      const filter = ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(680, t);
      filter.frequency.exponentialRampToValueAtTime(340, t + 0.11);
      filter.Q.value = 1.6;
      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.0005, t);
      gain.gain.linearRampToValueAtTime(volume, t + 0.025);
      gain.gain.exponentialRampToValueAtTime(0.0006, t + 0.12);
      noise.connect(filter);
      filter.connect(gain);
      gain.connect(this.getSfxOut(ctx));
      noise.start(t);
    });
  }

  /** Quiet soft sniffle between cough fits. */
  playRashiaSniffle(volume = 0.032) {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const size = Math.floor(ctx.sampleRate * 0.09);
    const buffer = ctx.createBuffer(1, size, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < size; i++) data[i] = (Math.random() * 2 - 1) * Math.sin((i / size) * Math.PI);
    const noise = ctx.createBufferSource();
    noise.buffer = buffer;
    const filter = ctx.createBiquadFilter();
    filter.type = 'highpass';
    filter.frequency.value = 1500;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(volume, now);
    gain.gain.exponentialRampToValueAtTime(0.0005, now + 0.09);
    noise.connect(filter);
    filter.connect(gain);
    gain.connect(this.getSfxOut(ctx));
    noise.start(now);
  }

  /** Low tense ominous drone when the Grinch is exposed by a bitter choice. */
  playExposureDrone(durationSec = 4.2) {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    [55, 82.41, 116.54].forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = idx === 0 ? 'sawtooth' : 'triangle';
      osc.frequency.setValueAtTime(freq, now);
      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 210;
      gain.gain.setValueAtTime(0.0005, now);
      gain.gain.linearRampToValueAtTime(idx === 0 ? 0.05 : 0.025, now + 0.8);
      gain.gain.exponentialRampToValueAtTime(0.0005, now + durationSec);
      osc.connect(filter);
      filter.connect(gain);
      gain.connect(this.getSfxOut(ctx));
      osc.start(now);
      osc.stop(now + durationSec + 0.05);
    });
  }

  /** Faint uneasy crowd murmur when townsfolk close in during Exposure. */
  playTownsfolkMurmur(durationSec = 2.6) {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const size = Math.floor(ctx.sampleRate * durationSec);
    const buffer = ctx.createBuffer(1, size, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < size; i++) {
      const mod = 0.5 + 0.5 * Math.sin(i / 2200) * Math.sin(i / 6100);
      data[i] = (Math.random() * 2 - 1) * mod;
    }
    const noise = ctx.createBufferSource();
    noise.buffer = buffer;
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = 310;
    filter.Q.value = 2.2;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0005, now);
    gain.gain.linearRampToValueAtTime(0.036, now + 0.6);
    gain.gain.exponentialRampToValueAtTime(0.0005, now + durationSec);
    noise.connect(filter);
    filter.connect(gain);
    gain.connect(this.getSfxOut(ctx));
    noise.start(now);
  }

  /** Soft returning winter music-box motif for the 0 -> 0.3 colour wave! */
  playColourWaveMotif() {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const notes = [392.0, 493.88, 587.33, 659.25, 783.99, 659.25, 587.33];
    notes.forEach((freq, i) => {
      const t = now + i * 0.34;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, t);
      gain.gain.setValueAtTime(0.0004, t);
      gain.gain.linearRampToValueAtTime(0.034, t + 0.04);
      gain.gain.exponentialRampToValueAtTime(0.0005, t + 1.1);
      osc.connect(gain);
      gain.connect(this.getSfxOut(ctx));
      osc.start(t);
      osc.stop(t + 1.15);
    });
  }

  /** Soft crisp parchment page flip sound for the Recipe Book overlay. */
  playPageFlip() {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const size = Math.floor(ctx.sampleRate * 0.14);
    const buffer = ctx.createBuffer(1, size, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < size; i++) data[i] = (Math.random() * 2 - 1) * Math.sin((i / size) * Math.PI);
    const noise = ctx.createBufferSource();
    noise.buffer = buffer;
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(1400, now);
    filter.frequency.exponentialRampToValueAtTime(2800, now + 0.12);
    filter.Q.value = 1.2;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.045, now);
    gain.gain.exponentialRampToValueAtTime(0.0005, now + 0.14);
    noise.connect(filter);
    filter.connect(gain);
    gain.connect(this.getSfxOut(ctx));
    noise.start(now);
  }

  // =========================================================================
  // PINEWHISTLE WOOD PROCEDURAL AMBIENT & GATHERING AUDIO (SWAPPABLE)
  // =========================================================================
  private forestTimer?: number;
  private forestPlaying = false;

  /** Unified forest soundtrack: routes cleanly into the single adaptive BGM ('forest' mood) with zero duplicate melody loops. */
  startForestBgm() {
    if (this.forestPlaying) return;
    this.forestPlaying = true;
    this.setMusicMood('forest', 1.1);
  }

  stopForestBgm() {
    this.forestPlaying = false;
    if (this.forestTimer) {
      clearInterval(this.forestTimer);
      this.forestTimer = undefined;
    }
  }

  playBirdChirp() {
    if (!this.canPlaySfx('bird-chirp', 600)) return;
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    for (let i = 0; i < 2; i++) {
      const t = now + i * 0.14;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(1950 + i * 280, t);
      osc.frequency.exponentialRampToValueAtTime(2650 + i * 240, t + 0.08);
      gain.gain.setValueAtTime(0.0004, t);
      gain.gain.linearRampToValueAtTime(0.016, t + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0004, t + 0.11);
      osc.connect(gain);
      gain.connect(this.getAmbienceOut(ctx));
      osc.start(t);
      osc.stop(t + 0.12);
    }
  }

  playOwlHoot() {
    if (!this.canPlaySfx('owl-hoot', 1200)) return;
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    for (const [offset, dur, f0, f1] of [[0, 0.28, 390, 340], [0.42, 0.45, 360, 310]] as [number, number, number, number][]) {
      const t = now + offset;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(f0, t);
      osc.frequency.exponentialRampToValueAtTime(f1, t + dur);
      gain.gain.setValueAtTime(0.0004, t);
      gain.gain.linearRampToValueAtTime(0.024, t + 0.06);
      gain.gain.exponentialRampToValueAtTime(0.0004, t + dur);
      osc.connect(gain);
      gain.connect(this.getAmbienceOut(ctx));
      osc.start(t);
      osc.stop(t + dur + 0.04);
    }
  }

  playWoodpeckerTap() {
    if (!this.canPlaySfx('woodpecker-tap', 900)) return;
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    for (let i = 0; i < 4; i++) {
      const t = now + i * 0.075;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'square';
      osc.frequency.setValueAtTime(720, t);
      osc.frequency.exponentialRampToValueAtTime(210, t + 0.035);
      gain.gain.setValueAtTime(0.014, t);
      gain.gain.exponentialRampToValueAtTime(0.0005, t + 0.04);
      osc.connect(gain);
      gain.connect(this.getAmbienceOut(ctx));
      osc.start(t);
      osc.stop(t + 0.045);
    }
  }

  playStreamTrickle() {
    if (!this.canPlaySfx('stream-trickle', 900)) return;
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const size = Math.floor(ctx.sampleRate * 0.85);
    const buffer = ctx.createBuffer(1, size, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < size; i++) data[i] = (Math.random() * 2 - 1) * Math.sin((i / size) * Math.PI);
    const src = ctx.createBufferSource();
    src.buffer = buffer;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = 1150;
    bp.Q.value = 2.6;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.012, now);
    gain.gain.exponentialRampToValueAtTime(0.0005, now + 0.85);
    src.connect(bp);
    bp.connect(gain);
    gain.connect(this.getAmbienceOut(ctx));
    src.start(now);
  }

  playGatherComplete() {
    if (!this.canPlaySfx('gather-complete', 350)) return;
    const ctx = this.ensureContext();
    if (!ctx) return;
    this.duckForStoryEvent(850);
    const now = ctx.currentTime;
    [523.25, 659.25, 783.99, 1046.5].forEach((freq, i) => {
      const t = now + i * 0.075;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, t);
      gain.gain.setValueAtTime(0.0005, t);
      gain.gain.linearRampToValueAtTime(0.036, t + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0005, t + 0.55);
      osc.connect(gain);
      gain.connect(this.getSfxOut(ctx));
      osc.start(t);
      osc.stop(t + 0.6);
    });
  }

  // =========================================================================
  // RASHIA'S KITCHEN COOKING SFX & LOOPS (ROUTED THROUGH AMBIENCE BUS)
  // =========================================================================
  private crackleTimer?: number;
  private bubbleTimer?: number;
  private bubbleIntensity = 0;

  setCookingLoops(stoveLit: boolean, bubbleLevel: number) {
    this.bubbleIntensity = Math.max(0, Math.min(1, bubbleLevel));
    if (stoveLit && !this.crackleTimer) {
      this.crackleTimer = window.setInterval(() => {
        if (!this.ctx) return;
        const now = this.ctx.currentTime;
        const size = Math.floor(this.ctx.sampleRate * 0.045);
        const buf = this.ctx.createBuffer(1, size, this.ctx.sampleRate);
        const d = buf.getChannelData(0);
        for (let i = 0; i < size; i++) d[i] = (Math.random() * 2 - 1) * Math.exp(-i / (size * 0.28));
        const src = this.ctx.createBufferSource();
        src.buffer = buf;
        const hp = this.ctx.createBiquadFilter();
        hp.type = 'highpass';
        hp.frequency.value = 1800 + Math.random() * 1400;
        const g = this.ctx.createGain();
        g.gain.value = 0.012 + Math.random() * 0.01;
        src.connect(hp);
        hp.connect(g);
        g.connect(this.getAmbienceOut(this.ctx));
        src.start(now);
      }, 460);
    } else if (!stoveLit && this.crackleTimer) {
      clearInterval(this.crackleTimer);
      this.crackleTimer = undefined;
    }

    if (this.bubbleIntensity > 0.05 && !this.bubbleTimer) {
      this.bubbleTimer = window.setInterval(() => {
        if (!this.ctx || this.bubbleIntensity <= 0.05) return;
        const now = this.ctx.currentTime;
        const osc = this.ctx.createOscillator();
        const g = this.ctx.createGain();
        osc.type = 'sine';
        const f0 = 260 + Math.random() * 180;
        osc.frequency.setValueAtTime(f0, now);
        osc.frequency.exponentialRampToValueAtTime(f0 * 1.9, now + 0.085);
        g.gain.setValueAtTime(0.0005, now);
        g.gain.linearRampToValueAtTime(0.014 * this.bubbleIntensity, now + 0.02);
        g.gain.exponentialRampToValueAtTime(0.0004, now + 0.095);
        osc.connect(g);
        g.connect(this.getAmbienceOut(this.ctx));
        osc.start(now);
        osc.stop(now + 0.1);
      }, 400);
    } else if (this.bubbleIntensity <= 0.05 && this.bubbleTimer) {
      clearInterval(this.bubbleTimer);
      this.bubbleTimer = undefined;
    }
  }

  playWoodPlace() {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(165, now);
    osc.frequency.exponentialRampToValueAtTime(78, now + 0.12);
    g.gain.setValueAtTime(0.06, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.14);
    osc.connect(g);
    g.connect(this.getSfxOut(ctx));
    osc.start(now);
    osc.stop(now + 0.15);
  }

  playMatchStrike() {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const size = Math.floor(ctx.sampleRate * 0.28);
    const buf = ctx.createBuffer(1, size, ctx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < size; i++) d[i] = (Math.random() * 2 - 1) * Math.sin((i / size) * Math.PI);
    const src = ctx.createBufferSource();
    src.buffer = buf;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(3200, now);
    bp.frequency.exponentialRampToValueAtTime(900, now + 0.26);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.04, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.28);
    src.connect(bp);
    bp.connect(g);
    g.connect(this.getSfxOut(ctx));
    src.start(now);
  }

  playIceCrack() {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    for (let i = 0; i < 3; i++) {
      const t = now + i * 0.04;
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(1400 - i * 260, t);
      osc.frequency.exponentialRampToValueAtTime(240, t + 0.07);
      g.gain.setValueAtTime(0.028, t);
      g.gain.exponentialRampToValueAtTime(0.0008, t + 0.08);
      osc.connect(g);
      g.connect(this.getSfxOut(ctx));
      osc.start(t);
      osc.stop(t + 0.09);
    }
  }

  /** Layered crystalline icicle fracture + tumbling ice fragments + quiet lake splash. */
  playIcicleFracture() {
    this.playIceCrack();
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const out = this.getSfxOut(ctx);

    // High crystalline fracture snaps
    const shardTimes = [0.06, 0.14, 0.25, 0.39, 0.56, 0.74];
    for (let i = 0; i < shardTimes.length; i++) {
      const t = now + shardTimes[i];
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'triangle';
      const baseFreq = 1950 + ((i * 437) % 1400);
      osc.frequency.setValueAtTime(baseFreq, t);
      osc.frequency.exponentialRampToValueAtTime(baseFreq * 0.52, t + 0.09);
      g.gain.setValueAtTime(0.022 * (1 - i * 0.1), t);
      g.gain.exponentialRampToValueAtTime(0.0006, t + 0.11);
      osc.connect(g);
      g.connect(out);
      osc.start(t);
      osc.stop(t + 0.12);
    }

    // Soft cold splash as fragments hit the opened water
    const splashAt = now + 0.42;
    const size = Math.floor(ctx.sampleRate * 0.45);
    const buf = ctx.createBuffer(1, size, ctx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < size; i++) {
      const env = Math.pow(1 - i / size, 1.8);
      d[i] = (Math.random() * 2 - 1) * env;
    }
    const src = ctx.createBufferSource();
    src.buffer = buf;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(920, splashAt);
    bp.frequency.exponentialRampToValueAtTime(340, splashAt + 0.42);
    bp.Q.value = 1.6;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.032, splashAt);
    g.gain.exponentialRampToValueAtTime(0.0008, splashAt + 0.44);
    src.connect(bp);
    bp.connect(g);
    g.connect(out);
    src.start(splashAt);
    src.stop(splashAt + 0.46);
  }

  /** Gentle, peaceful submerged water descent swell for the underwater lake perspective. */
  playUnderwaterPlunge() {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const out = this.getSfxOut(ctx);

    const size = Math.floor(ctx.sampleRate * 1.15);
    const buf = ctx.createBuffer(1, size, ctx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < size; i++) {
      const u = i / size;
      d[i] = (Math.random() * 2 - 1) * Math.sin(u * Math.PI);
    }
    const src = ctx.createBufferSource();
    src.buffer = buf;
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(420, now);
    lp.frequency.exponentialRampToValueAtTime(160, now + 1.1);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime(0.036, now + 0.35);
    g.gain.exponentialRampToValueAtTime(0.0008, now + 1.12);
    src.connect(lp);
    lp.connect(g);
    g.connect(out);
    src.start(now);
    src.stop(now + 1.15);
  }

  /** Delicate ascending underwater air bubbles (quiet, introspective, non-intrusive). */
  playUnderwaterBubbles() {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const out = this.getSfxOut(ctx);
    const offsets = [0.0, 0.24, 0.58, 0.94];
    for (let i = 0; i < offsets.length; i++) {
      const t = now + offsets[i];
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'sine';
      const f0 = 280 + i * 55;
      osc.frequency.setValueAtTime(f0, t);
      osc.frequency.exponentialRampToValueAtTime(f0 * 1.9, t + 0.13);
      g.gain.setValueAtTime(0.0005, t);
      g.gain.linearRampToValueAtTime(0.012, t + 0.03);
      g.gain.exponentialRampToValueAtTime(0.0005, t + 0.15);
      osc.connect(g);
      g.connect(out);
      osc.start(t);
      osc.stop(t + 0.16);
    }
  }

  /** Subtly muffles environmental audio & ducks ambience during the quiet underwater lake moment. */
  setUnderwaterAmbience(active: boolean) {
    this.setCinematicAmbienceDuck(active, 0.65);
    if (!this.ctx || !this.memoryMuffleFilter) return;
    const now = this.ctx.currentTime;
    this.memoryMuffleFilter.frequency.cancelScheduledValues(now);
    this.memoryMuffleFilter.frequency.setTargetAtTime(active ? 680 : 18000, now, 0.32);
  }

  playWaterPour() {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const size = Math.floor(ctx.sampleRate * 0.55);
    const buf = ctx.createBuffer(1, size, ctx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < size; i++) d[i] = (Math.random() * 2 - 1) * Math.sin((i / size) * Math.PI);
    const src = ctx.createBufferSource();
    src.buffer = buf;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(650, now);
    bp.frequency.linearRampToValueAtTime(1150, now + 0.5);
    bp.Q.value = 3.2;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.035, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.55);
    src.connect(bp);
    bp.connect(g);
    g.connect(this.getSfxOut(ctx));
    src.start(now);
  }

  playKnifeChop() {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(340, now);
    osc.frequency.exponentialRampToValueAtTime(110, now + 0.065);
    g.gain.setValueAtTime(0.065, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.075);
    osc.connect(g);
    g.connect(this.getSfxOut(ctx));
    osc.start(now);
    osc.stop(now + 0.08);
  }

  playPestleCrush() {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(220, now);
    osc.frequency.exponentialRampToValueAtTime(125, now + 0.11);
    g.gain.setValueAtTime(0.05, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.13);
    osc.connect(g);
    g.connect(this.getSfxOut(ctx));
    osc.start(now);
    osc.stop(now + 0.14);
  }

  playPotSplash() {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(240, now);
    osc.frequency.exponentialRampToValueAtTime(520, now + 0.12);
    g.gain.setValueAtTime(0.036, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.16);
    osc.connect(g);
    g.connect(this.getSfxOut(ctx));
    osc.start(now);
    osc.stop(now + 0.18);
  }

  playSpoonStir() {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(420, now);
    osc.frequency.linearRampToValueAtTime(510, now + 0.14);
    g.gain.setValueAtTime(0.018, now);
    g.gain.exponentialRampToValueAtTime(0.0008, now + 0.18);
    osc.connect(g);
    g.connect(this.getSfxOut(ctx));
    osc.start(now);
    osc.stop(now + 0.2);
  }

  /** Soft gentle weak giggle from Rashia when Murph keeps her warm at bedside. */
  playSoftGiggle() {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    [540, 640, 590].forEach((freq, i) => {
      const t = now + i * 0.11;
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, t);
      osc.frequency.exponentialRampToValueAtTime(freq * 1.12, t + 0.065);
      g.gain.setValueAtTime(0.0004, t);
      g.gain.linearRampToValueAtTime(0.016, t + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0004, t + 0.095);
      osc.connect(g);
      g.connect(this.getSfxOut(ctx));
      osc.start(t);
      osc.stop(t + 0.1);
    });
  }

  /** Warm affectionate fox chuff when petting Murph at Rashia's bedside. */
  playFoxChuff() {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const size = Math.floor(ctx.sampleRate * 0.16);
    const buf = ctx.createBuffer(1, size, ctx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < size; i++) d[i] = (Math.random() * 2 - 1) * Math.sin((i / size) * Math.PI);
    const src = ctx.createBufferSource();
    src.buffer = buf;
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 620;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.045, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.15);
    src.connect(lp);
    lp.connect(g);
    g.connect(this.getSfxOut(ctx));
    src.start(now);
  }

  /** Scooping water into the iron ladle from the wooden bucket. */
  playWaterScoop() {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(190, now);
    osc.frequency.exponentialRampToValueAtTime(460, now + 0.16);
    g.gain.setValueAtTime(0.04, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.2);
    osc.connect(g);
    g.connect(this.getSfxOut(ctx));
    osc.start(now);
    osc.stop(now + 0.22);
  }

  /** Soft metallic lid rattle during the rolling boil simmer beat. */
  playLidRattle() {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    for (let i = 0; i < 3; i++) {
      const t = now + i * 0.085;
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(760 + i * 95, t);
      osc.frequency.exponentialRampToValueAtTime(420, t + 0.055);
      g.gain.setValueAtTime(0.022, t);
      g.gain.exponentialRampToValueAtTime(0.0006, t + 0.065);
      osc.connect(g);
      g.connect(this.getSfxOut(ctx));
      osc.start(t);
      osc.stop(t + 0.07);
    }
  }

  private frostWindSrc?: AudioBufferSourceNode;
  private frostWindGain?: GainNode;
  private frostCrackleTimer?: number;

  /** Cold winter wind bed + subtle crystalline frost crackles for the Phase 1 -> Phase 2 freeze transition. */
  startFrostAmbience() {
    this.stopFrostAmbience(0.08);
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const len = Math.floor(ctx.sampleRate * 3.0);
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);
    let last = 0;
    for (let i = 0; i < len; i++) {
      last = last * 0.96 + (Math.random() * 2 - 1) * 0.08;
      data[i] = last * 2.2;
    }
    const src = ctx.createBufferSource();
    src.buffer = buf;
    src.loop = true;

    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(340, now);
    filter.frequency.linearRampToValueAtTime(620, now + 3.2);
    filter.Q.value = 1.9;

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(0.068, now + 1.8);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.getAmbienceOut(ctx));
    src.start(now);

    this.frostWindSrc = src;
    this.frostWindGain = gain;

    // Gentle intermittent crystalline ice ticks while freezing
    this.frostCrackleTimer = window.setInterval(() => {
      if (!this.ctx || !this.frostWindSrc) return;
      const t = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'sine';
      const base = 1850 + Math.random() * 1450;
      osc.frequency.setValueAtTime(base, t);
      osc.frequency.exponentialRampToValueAtTime(base * 0.62, t + 0.06);
      const peak = 0.006 + Math.random() * 0.007;
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(peak, t + 0.008);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.075);
      osc.connect(g);
      g.connect(this.getSfxOut(this.ctx));
      osc.start(t);
      osc.stop(t + 0.085);
    }, 420);
  }

  /** Cleanly fades out and disposes the frost freeze wind & crackle layer. */
  stopFrostAmbience(fadeSec = 0.65) {
    if (this.frostCrackleTimer !== undefined) {
      clearInterval(this.frostCrackleTimer);
      this.frostCrackleTimer = undefined;
    }
    const src = this.frostWindSrc;
    const gain = this.frostWindGain;
    this.frostWindSrc = undefined;
    this.frostWindGain = undefined;
    if (src && gain && this.ctx) {
      const now = this.ctx.currentTime;
      gain.gain.cancelScheduledValues(now);
      gain.gain.setValueAtTime(Math.max(0.0001, gain.gain.value), now);
      gain.gain.linearRampToValueAtTime(0.0001, now + Math.max(0.04, fadeSec));
      window.setTimeout(() => {
        try {
          src.stop();
          src.disconnect();
          gain.disconnect();
        } catch {
          // already stopped
        }
      }, Math.ceil(fadeSec * 1000) + 80);
    }
  }

  /** Solitary, delicate melancholic winter bell/piano accent for Chapter I title reveal. */
  playChapterOneAccent() {
    if (this.titleMuted) return;
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const vol = Math.max(0.0001, this.sfxVolume);
    // Sparse D-minor winter bell + soft low octave resonance
    [293.66, 587.33, 440.0].forEach((freq, i) => {
      const t = now + i * 0.22;
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = i === 1 ? 'sine' : 'triangle';
      osc.frequency.setValueAtTime(freq, t);
      const peak = (i === 1 ? 0.032 : 0.022) * vol;
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(peak, t + 0.035);
      g.gain.exponentialRampToValueAtTime(0.0002, t + 2.8);
      osc.connect(g);
      g.connect(this.getSfxOut(ctx));
      osc.start(t);
      osc.stop(t + 2.9);
    });
  }

  /** Crisp delicate ice crack + gentle morning thaw breath as frost melts outward into Phase 2. */
  playIceCrackThawCue() {
    if (this.titleMuted) return;
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const vol = Math.max(0.0001, this.sfxVolume);

    // Three cascading delicate crystalline fractures
    [0, 0.11, 0.24].forEach((offset, idx) => {
      const t = now + offset;
      const len = Math.floor(ctx.sampleRate * 0.09);
      const buf = ctx.createBuffer(1, len, ctx.sampleRate);
      const d = buf.getChannelData(0);
      for (let i = 0; i < len; i++) {
        d[i] = (Math.random() * 2 - 1) * Math.exp(-i / (len * 0.22));
      }
      const src = ctx.createBufferSource();
      src.buffer = buf;
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.value = 2200 + idx * 550;
      bp.Q.value = 3.2;
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.042 * vol, t);
      g.gain.exponentialRampToValueAtTime(0.0003, t + 0.09);
      src.connect(bp);
      bp.connect(g);
      g.connect(this.getSfxOut(ctx));
      src.start(t);
    });

    // Subtle crystalline shimmer chime on release
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(1174.66, now + 0.14);
    osc.frequency.exponentialRampToValueAtTime(1046.5, now + 0.95);
    g.gain.setValueAtTime(0.0001, now + 0.14);
    g.gain.linearRampToValueAtTime(0.02 * vol, now + 0.2);
    g.gain.exponentialRampToValueAtTime(0.0002, now + 1.35);
    osc.connect(g);
    g.connect(this.getSfxOut(ctx));
    osc.start(now + 0.14);
    osc.stop(now + 1.45);
  }

  /** Subtle, warm, hopeful Paschia leitmotif whisper for Chapter II title reveal. */
  playChapterTwoHopeCue() {
    if (this.titleMuted) return;
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const vol = Math.max(0.0001, this.sfxVolume);
    // Gentle F-major Paschia motif: F4 -> A4 -> C5 -> F5
    const notes = [349.23, 440.0, 523.25, 698.46];
    notes.forEach((freq, i) => {
      const t = now + i * 0.24;
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = i % 2 === 0 ? 'sine' : 'triangle';
      osc.frequency.setValueAtTime(freq, t);
      const peak = (i === 3 ? 0.034 : 0.024) * vol;
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(peak, t + 0.04);
      g.gain.exponentialRampToValueAtTime(0.0002, t + 2.2);
      osc.connect(g);
      g.connect(this.getSfxOut(ctx));
      osc.start(t);
      osc.stop(t + 2.3);
    });
  }

  // ============================================================================
  // STORYBOOK OPENING & CHRISTMAS LOADING SEQUENCE AUDIO
  // ============================================================================
  private introWindSrc?: AudioBufferSourceNode;
  private introWindGain?: GainNode;
  private introMusicTimer?: number;
  private introStepIdx = 0;
  private introPhase: 'letter' | 'tree' | 'cold' = 'letter';

  /** Starts cohesive gentle winter wind, subtle room/candle warmth, and sparse music-box loop for the storybook opening. */
  startStorybookIntroAudio() {
    this.stopStorybookIntroAudio(0.05);
    // Single-owner music enforcement: stop any title/gameplay music & cooking loops before intro begins
    if (this.titleActive) this.stopTitleTheme(0.35);
    if (this.bgmActive) this.stopBgm(0.35);
    this.setCookingLoops(false, 0);
    this.activeMusicOwner = 'storybook-intro';
    this.introPhase = 'letter';
    this.introStepIdx = 0;
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;

    // Gentle filtered winter wind outside the window
    const len = Math.floor(ctx.sampleRate * 3.0);
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const d = buf.getChannelData(0);
    let last = 0;
    for (let i = 0; i < len; i++) {
      last = last * 0.97 + (Math.random() * 2 - 1) * 0.06;
      d[i] = last * 2.0;
    }
    const src = ctx.createBufferSource();
    src.buffer = buf;
    src.loop = true;

    const lp = ctx.createBiquadFilter();
    lp.type = 'bandpass';
    lp.frequency.value = 390;
    lp.Q.value = 1.5;

    const wg = ctx.createGain();
    wg.gain.setValueAtTime(0.0001, now);
    wg.gain.linearRampToValueAtTime(0.042, now + 1.4);

    src.connect(lp);
    lp.connect(wg);
    wg.connect(this.getAmbienceOut(ctx));
    src.start(now);

    this.introWindSrc = src;
    this.introWindGain = wg;

    // Keep Stage 1 (Letter Writing) & Stage 2 (Letter Folding) intimate & quiet with wind + pen/fold SFX only.
    // "The Star's Journey" begins strictly when startOpeningStarJourneyMusic() is called as the star emerges!
    this.playIntroDistantBell(0.75);
  }

  /** Begins "The Star's Journey" at the exact moment the magical star escapes the letter and floats toward the player. */
  startOpeningStarJourneyMusic() {
    this.bgm.setLayer('opening', 'stars-journey', 1.6);
  }

  /** Evolves the storybook intro soundtrack mood seamlessly between 'letter', 'tree', and 'cold'. */
  setStorybookIntroPhase(phase: 'letter' | 'tree' | 'cold') {
    this.introPhase = phase;
    if (this.introWindGain && this.ctx) {
      const now = this.ctx.currentTime;
      const target = phase === 'cold' ? 0.056 : phase === 'tree' ? 0.032 : 0.042;
      this.introWindGain.gain.cancelScheduledValues(now);
      this.introWindGain.gain.linearRampToValueAtTime(target, now + 0.8);
    }
  }

  /** Cleanly stops and disposes all storybook opening audio loops. */
  stopStorybookIntroAudio(fadeSec = 0.45) {
    if (this.activeMusicOwner === 'storybook-intro') this.activeMusicOwner = 'none';
    if (this.introMusicTimer !== undefined) {
      clearInterval(this.introMusicTimer);
      this.introMusicTimer = undefined;
    }
    const src = this.introWindSrc;
    const gain = this.introWindGain;
    this.introWindSrc = undefined;
    this.introWindGain = undefined;
    if (src && gain && this.ctx) {
      const now = this.ctx.currentTime;
      gain.gain.cancelScheduledValues(now);
      gain.gain.setValueAtTime(Math.max(0.0001, gain.gain.value), now);
      gain.gain.linearRampToValueAtTime(0.0001, now + Math.max(0.04, fadeSec));
      window.setTimeout(() => {
        try {
          src.stop();
          src.disconnect();
          gain.disconnect();
        } catch {
          // already disposed
        }
      }, Math.ceil(fadeSec * 1000) + 70);
    }
  }

  /** Distant faint Christmas bell in the opening snowy night. */
  playIntroDistantBell(delaySec = 0) {
    if (this.titleMuted) return;
    const ctx = this.ensureContext();
    if (!ctx) return;
    const t = ctx.currentTime + delaySec;
    const vol = Math.max(0.0001, this.sfxVolume);
    [1046.5, 1567.98].forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, t);
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime((i === 0 ? 0.015 : 0.007) * vol, t + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 2.4);
      osc.connect(g);
      g.connect(this.getSfxOut(ctx));
      osc.start(t);
      osc.stop(t + 2.5);
    });
  }

  /** Sparse piano accent when a paragraph begins writing; shifts subtly darker on the ominous line. */
  playIntroParagraphAccent(ominous = false) {
    if (this.titleMuted) return;
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const vol = Math.max(0.0001, this.sfxVolume);
    const freqs = ominous ? [220.0, 261.63] : [349.23];
    freqs.forEach((freq, i) => {
      const t = now + i * 0.14;
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, t);
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime((ominous ? 0.022 : 0.014) * vol, t + 0.03);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 1.8);
      osc.connect(g);
      g.connect(this.getSfxOut(ctx));
      osc.start(t);
      osc.stop(t + 1.9);
    });
  }

  /** Delicate crystalline chime as the snowflake lands and melts into a golden spark. */
  playIntroSnowflakeChime() {
    if (this.titleMuted) return;
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const vol = Math.max(0.0001, this.sfxVolume);
    [1396.91, 1760.0, 2093.0].forEach((freq, i) => {
      const t = now + i * 0.09;
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, t);
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(0.018 * vol, t + 0.015);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.95);
      osc.connect(g);
      g.connect(this.getSfxOut(ctx));
      osc.start(t);
      osc.stop(t + 1.0);
    });
  }

  /** Soft sparkling shimmer as the golden spark traces the five-pointed star. */
  playIntroSparkShimmer() {
    if (this.titleMuted) return;
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const vol = Math.max(0.0001, this.sfxVolume);
    const notes = [880, 1046.5, 1318.5, 1567.98, 1760];
    notes.forEach((freq, i) => {
      const t = now + i * 0.12;
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, t);
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(0.014 * vol, t + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.72);
      osc.connect(g);
      g.connect(this.getSfxOut(ctx));
      osc.start(t);
      osc.stop(t + 0.78);
    });
  }

  /** Soft papery rustle as the parchment folds into an envelope. */
  playIntroPaperFold() {
    if (this.titleMuted) return;
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const vol = Math.max(0.0001, this.sfxVolume);
    const len = Math.floor(ctx.sampleRate * 0.24);
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) {
      d[i] = (Math.random() * 2 - 1) * Math.sin((i / len) * Math.PI);
    }
    const src = ctx.createBufferSource();
    src.buffer = buf;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = 1650;
    bp.Q.value = 1.4;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, now);
    g.gain.linearRampToValueAtTime(0.032 * vol, now + 0.04);
    g.gain.exponentialRampToValueAtTime(0.0002, now + 0.23);
    src.connect(bp);
    bp.connect(g);
    g.connect(this.getSfxOut(ctx));
    src.start(now);
  }

  /** Soft tiny glass ornament clink or delicate bell as tree decorations appear. */
  playIntroOrnamentBell(bell = false) {
    if (this.titleMuted) return;
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const vol = Math.max(0.0001, this.sfxVolume);
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'sine';
    const base = bell ? 1567.98 : 1180 + Math.random() * 260;
    osc.frequency.setValueAtTime(base, now);
    if (!bell) osc.frequency.exponentialRampToValueAtTime(base * 0.92, now + 0.14);
    g.gain.setValueAtTime(0.0001, now);
    g.gain.linearRampToValueAtTime((bell ? 0.022 : 0.011) * vol, now + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, now + (bell ? 0.95 : 0.22));
    osc.connect(g);
    g.connect(this.getSfxOut(ctx));
    osc.start(now);
    osc.stop(now + (bell ? 1.0 : 0.25));
  }

  /** Soft emotional crescendo chord + tiny delicate bell as "A CHRISTMAS STORY" completes its reveal. */
  playIntroTitleCrescendo() {
    if (this.titleMuted) return;
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const vol = Math.max(0.0001, this.titleVolume);
    // Warm F-major storybook chord pad swell (F3, C4, A4, C5, F5)
    [174.61, 261.63, 440.0, 523.25, 698.46].forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = i < 2 ? 'triangle' : 'sine';
      osc.frequency.setValueAtTime(freq, now);
      const peak = (i < 2 ? 0.016 : 0.014) * vol;
      g.gain.setValueAtTime(0.0001, now);
      g.gain.linearRampToValueAtTime(peak, now + 1.15);
      g.gain.exponentialRampToValueAtTime(0.0002, now + 4.4);
      osc.connect(g);
      g.connect(this.getSfxOut(ctx));
      osc.start(now);
      osc.stop(now + 4.5);
    });
    // Tiny crystalline bell accent at the crest
    this.playIntroDistantBell(0.45);
  }

  /** Star flicker sputter & quiet hollow tone when the Christmas tree star goes dark. */
  playIntroStarFlicker(finalDark = false) {
    if (this.titleMuted) return;
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const vol = Math.max(0.0001, this.sfxVolume);
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = finalDark ? 'triangle' : 'sine';
    osc.frequency.setValueAtTime(finalDark ? 293.66 : 987.77, now);
    osc.frequency.exponentialRampToValueAtTime(finalDark ? 110.0 : 620.0, now + (finalDark ? 0.65 : 0.12));
    g.gain.setValueAtTime(0.0001, now);
    g.gain.linearRampToValueAtTime((finalDark ? 0.036 : 0.016) * vol, now + 0.015);
    g.gain.exponentialRampToValueAtTime(0.0001, now + (finalDark ? 0.75 : 0.14));
    osc.connect(g);
    g.connect(this.getSfxOut(ctx));
    osc.start(now);
    osc.stop(now + (finalDark ? 0.8 : 0.16));
  }

  // ============================================================================
  // CINEMATIC OPENING CREDITS SOUNDSCAPE (STUDIO INTRO BEFORE TITLE SCREEN)
  // ============================================================================
  private creditsWindSrc?: AudioBufferSourceNode;
  private creditsWindGain?: GainNode;
  private creditsMusicTimer?: number;
  private creditsBeat = 0;

  /** Starts the atmospheric opening-credits soundscape: soft winter wind, distant bell, and evolving warm layers. */
  startOpeningCreditsAudio() {
    this.stopOpeningCreditsAudio(0.05);
    if (this.titleActive) this.stopTitleTheme(0.3);
    if (this.bgmActive) this.stopBgm(0.3);
    this.activeMusicOwner = 'opening-credits';
    this.creditsBeat = 0;
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;

    // Soft winter wind bed routed through ambienceBus
    const len = Math.floor(ctx.sampleRate * 3.0);
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const d = buf.getChannelData(0);
    let last = 0;
    for (let i = 0; i < len; i++) {
      last = last * 0.97 + (Math.random() * 2 - 1) * 0.055;
      d[i] = last * 1.85;
    }
    const src = ctx.createBufferSource();
    src.buffer = buf;
    src.loop = true;

    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = 360;
    bp.Q.value = 1.6;

    const wg = ctx.createGain();
    wg.gain.setValueAtTime(0.0001, now);
    wg.gain.linearRampToValueAtTime(0.044, now + 1.4);

    src.connect(bp);
    bp.connect(wg);
    wg.connect(this.getAmbienceOut(ctx));
    src.start(now);
    this.creditsWindSrc = src;
    this.creditsWindGain = wg;

    // Distant opening winter bell + delicate solitary note
    this.playIntroDistantBell(0.45);

    // Gradually building warm Christmas instrumental (F-major motif -> adds orchestral pad & bells)
    const melody = [
      349.23, null, 523.25, null,
      440.0, 523.25, 587.33, null,
      659.25, 587.33, 523.25, 440.0,
      523.25, 659.25, 698.46, 783.99
    ];
    const padChords: ReadonlyArray<ReadonlyArray<number>> = [
      [174.61, 261.63],
      [220.0, 329.63, 440.0],
      [233.08, 349.23, 440.0],
      [174.61, 261.63, 349.23, 440.0]
    ];

    this.creditsMusicTimer = window.setInterval(() => {
      if (!this.ctx || !this.creditsWindSrc || !this.musicBus) return;
      const t = this.ctx.currentTime;
      const step = this.creditsBeat++;
      const freq = melody[step % melody.length];

      if (freq) {
        const osc = this.ctx.createOscillator();
        const g = this.ctx.createGain();
        osc.type = step < 4 ? 'sine' : 'triangle';
        osc.frequency.setValueAtTime(freq, t);
        const level = step < 4 ? 0.022 : step < 8 ? 0.03 : 0.038;
        g.gain.setValueAtTime(0.0001, t);
        g.gain.linearRampToValueAtTime(level, t + 0.04);
        g.gain.exponentialRampToValueAtTime(0.0002, t + 1.5);
        osc.connect(g);
        g.connect(this.musicBus);
        osc.start(t);
        osc.stop(t + 1.6);

        // Subtle octave bell shimmer as the credits deepen (Shot 3+)
        if (step >= 6 && step % 2 === 0) {
          const bell = this.ctx.createOscillator();
          const bg = this.ctx.createGain();
          bell.type = 'sine';
          bell.frequency.setValueAtTime(freq * 2, t);
          bg.gain.setValueAtTime(0.0001, t);
          bg.gain.linearRampToValueAtTime(0.011, t + 0.02);
          bg.gain.exponentialRampToValueAtTime(0.00015, t + 0.95);
          bell.connect(bg);
          bg.connect(this.musicBus);
          bell.start(t);
          bell.stop(t + 1.0);
        }
      }

      // Warm orchestral string pad layer every 4 beats (from Shot 2 onward)
      if (step >= 3 && step % 4 === 0) {
        const chord = padChords[Math.min(padChords.length - 1, Math.floor(step / 4))];
        for (const pFreq of chord) {
          const pOsc = this.ctx.createOscillator();
          const pEnv = this.ctx.createGain();
          pOsc.type = 'sine';
          pOsc.frequency.setValueAtTime(pFreq, t);
          pEnv.gain.setValueAtTime(0.0001, t);
          pEnv.gain.linearRampToValueAtTime(0.012, t + 0.85);
          pEnv.gain.exponentialRampToValueAtTime(0.0002, t + 3.2);
          pOsc.connect(pEnv);
          pEnv.connect(this.musicBus);
          pOsc.start(t);
          pOsc.stop(t + 3.3);
        }
      }
    }, 760);
  }

  /** Soft emotional orchestral swell for the final expanding golden star transition into the Title Screen. */
  swellOpeningCreditsAudio() {
    if (!this.ctx || !this.musicBus) return;
    const now = this.ctx.currentTime;
    [174.61, 261.63, 349.23, 440.0, 523.25, 698.46].forEach((freq, i) => {
      const osc = this.ctx!.createOscillator();
      const g = this.ctx!.createGain();
      osc.type = i < 2 ? 'triangle' : 'sine';
      osc.frequency.setValueAtTime(freq, now);
      g.gain.setValueAtTime(0.0001, now);
      g.gain.linearRampToValueAtTime(i < 2 ? 0.018 : 0.014, now + 1.25);
      g.gain.exponentialRampToValueAtTime(0.0002, now + 3.8);
      osc.connect(g);
      g.connect(this.musicBus!);
      osc.start(now);
      osc.stop(now + 3.9);
    });
    this.playIntroDistantBell(0.35);
  }

  /** Cleanly fades out and disposes all opening-credits audio timers and wind nodes. */
  stopOpeningCreditsAudio(fadeSec = 0.55) {
    if (this.activeMusicOwner === 'opening-credits') this.activeMusicOwner = 'none';
    if (this.creditsMusicTimer !== undefined) {
      clearInterval(this.creditsMusicTimer);
      this.creditsMusicTimer = undefined;
    }
    const src = this.creditsWindSrc;
    const gain = this.creditsWindGain;
    this.creditsWindSrc = undefined;
    this.creditsWindGain = undefined;
    if (src && gain && this.ctx) {
      this.rampParam(gain.gain, 0.0001, fadeSec);
      window.setTimeout(() => {
        try {
          src.stop();
          src.disconnect();
          gain.disconnect();
        } catch {
          // already disposed
        }
      }, Math.ceil(fadeSec * 1000) + 90);
    }
  }
}

