import { AudioManager } from './Audio';

export type VoiceCharacterId =
  | 'elfie'
  | 'rashia'
  | 'murph'
  | 'shopkeeper'
  | 'narrator'
  | 'grinch'
  | 'arthur'
  | 'baker'
  | 'child_1'
  | 'child_2'
  | 'caroler'
  | 'villager_1'
  | 'villager_2'
  | 'elder'
  | 'townsfolk';

export type VoiceEmotion =
  | 'neutral'
  | 'warm'
  | 'ill'
  | 'weary'
  | 'playful'
  | 'thoughtful'
  | 'excited'
  | 'determined'
  | 'sleepy'
  | 'relieved';

export interface SpeakOptions {
  speaker?: string;
  text: string;
  thought?: boolean;
  narration?: boolean;
  emotion?: VoiceEmotion;
  /** Optional explicit line id from scripts/voice/voice-script.json */
  voiceId?: string;
  /** Optional explicit pre-recorded audio URL */
  audioUrl?: string;
  /** Slightly softer mix for ambient/non-blocking lines */
  ambient?: boolean;
}

export interface VoiceManifest {
  version: number;
  /** Maps line IDs (e.g. "elfie_greet_01") -> public audio URL (e.g. "/audio/dialogue/elfie/elfie_greet_01.mp3") */
  byId: Record<string, string>;
  /** Maps "character::normalized text" -> public audio URL for automatic zero-config matching */
  byText: Record<string, string>;
  /** Optional scene -> list of audio URLs for zero-latency preloading */
  scenes?: Record<string, string[]>;
}

const VOICE_ENABLED_KEY = 'paschia-voice-enabled';
const DIALOGUE_VOLUME_KEY = 'paschia-dialogue-volume';

/** Normalizes dialogue text into a stable lookup key matching manifest.json. */
export function normalizeVoiceTextKey(character: VoiceCharacterId, text: string): string {
  const cleaned = text
    .toLowerCase()
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u201C\u201D]/g, '"')
    .replace(/[\u2014\u2013]/g, '-')
    .replace(/\s+/g, ' ')
    .trim();
  return `${character}::${cleaned}`;
}

/**
 * Studio Pre-Recorded Voice Acting Manager for "A Christmas Story":
 * - Plays ONLY pre-generated or human-recorded studio audio assets from /audio/dialogue/
 * - NEVER falls back to window.speechSynthesis or robotic OS/browser TTS
 * - If a line's audio asset is missing, displays dialogue silently and logs once in dev mode
 * - Caches decoded AudioBuffers and supports scene preloading for zero playback latency
 * - Routes through AudioManager.dialogueBus with crisp fade-in/fade-out and automatic BGM ducking
 * - Guarantees zero overlap: stops any active voice immediately on advance, skip, clear, or scene change
 */
export class VoiceManager {
  private enabled = true;
  private volume = 0.9;
  private playbackToken = 0;
  private activeSpeaker: VoiceCharacterId | null = null;
  private activeEmotion: VoiceEmotion = 'neutral';
  private speaking = false;
  private activeSource: AudioBufferSourceNode | null = null;
  private activeGain: GainNode | null = null;
  private analyser: AnalyserNode | null = null;
  private analyserData: Uint8Array<ArrayBuffer> | null = null;
  private smoothedSpeechLevel = 0;
  private readonly bufferCache = new Map<string, AudioBuffer>();
  private readonly pendingLoads = new Map<string, Promise<AudioBuffer | null>>();
  private readonly loggedMissing = new Set<string>();
  private manifest: VoiceManifest = { version: 1, byId: {}, byText: {} };
  private manifestLoaded = false;
  private manifestPromise: Promise<void>;
  private readonly listeners = new Set<(speaking: boolean, speaker: VoiceCharacterId | null) => void>();

  constructor(private readonly audio: AudioManager) {
    this.restoreSettings();
    this.manifestPromise = this.loadManifest();
  }

  private restoreSettings() {
    try {
      const savedEnabled = localStorage.getItem(VOICE_ENABLED_KEY);
      if (savedEnabled === '0') this.enabled = false;
      else if (savedEnabled === '1') this.enabled = true;

      const savedVol = localStorage.getItem(DIALOGUE_VOLUME_KEY);
      if (savedVol !== null) {
        const parsed = Number(savedVol);
        if (Number.isFinite(parsed)) {
          this.volume = Math.max(0, Math.min(1, parsed));
        }
      }
    } catch {
      // Ignore storage access failures in private browsing
    }
    this.audio.setDialogueVolume(this.enabled ? this.volume : 0);
  }

  private async loadManifest(): Promise<void> {
    if (typeof fetch === 'undefined') {
      this.manifestLoaded = true;
      return;
    }
    try {
      const res = await fetch('/audio/dialogue/manifest.json', { cache: 'no-cache' });
      if (!res.ok) {
        this.manifestLoaded = true;
        return;
      }
      const contentType = res.headers.get('content-type') || '';
      if (!contentType.includes('application/json')) {
        this.manifestLoaded = true;
        return;
      }
      const data = (await res.json()) as Partial<VoiceManifest>;
      this.manifest = {
        version: data.version ?? 1,
        byId: data.byId ?? {},
        byText: data.byText ?? {},
        scenes: data.scenes ?? {}
      };
    } catch {
      // Manifest absent or empty — silent fallback remains active
    } finally {
      this.manifestLoaded = true;
    }
  }

  onSpeakingChange(cb: (speaking: boolean, speaker: VoiceCharacterId | null) => void): () => void {
    this.listeners.add(cb);
    return () => this.listeners.delete(cb);
  }

  private setSpeakingState(speaking: boolean, speaker: VoiceCharacterId | null) {
    if (this.speaking === speaking && this.activeSpeaker === speaker) return;
    this.speaking = speaking;
    this.activeSpeaker = speaking ? speaker : null;
    this.audio.setDialogueDuck(speaking);
    for (const cb of this.listeners) {
      try {
        cb(this.speaking, this.activeSpeaker);
      } catch {
        // Keep listeners resilient
      }
    }
  }

  isSpeaking(): boolean {
    return this.speaking;
  }

  getActiveSpeaker(): VoiceCharacterId | null {
    return this.activeSpeaker;
  }

  getActiveEmotion(): VoiceEmotion {
    return this.activeEmotion;
  }

  /**
   * Returns real-time normalized speech amplitude (0..1) from the live Web Audio AnalyserNode
   * for subtle, audio-synchronized lip-sync. Immediately returns 0 when silent, stopped, or muted.
   */
  getSpeechLevel(): number {
    if (!this.speaking || !this.enabled || !this.analyser || !this.analyserData) {
      this.smoothedSpeechLevel = 0;
      return 0;
    }
    this.analyser.getByteTimeDomainData(this.analyserData);
    let sumSq = 0;
    const len = this.analyserData.length;
    for (let i = 0; i < len; i++) {
      const sample = (this.analyserData[i] - 128) / 128;
      sumSq += sample * sample;
    }
    const rms = Math.sqrt(sumSq / len);
    // Noise gate below 0.018 so pauses between words close the mouth cleanly
    const gated = Math.max(0, (rms - 0.018) * 5.2);
    const clamped = Math.min(1, gated);
    const alpha = clamped > this.smoothedSpeechLevel ? 0.58 : 0.34;
    this.smoothedSpeechLevel += (clamped - this.smoothedSpeechLevel) * alpha;
    if (this.smoothedSpeechLevel < 0.02) this.smoothedSpeechLevel = 0;
    return this.smoothedSpeechLevel;
  }

  isEnabled(): boolean {
    return this.enabled;
  }

  setEnabled(enabled: boolean) {
    this.enabled = enabled;
    try {
      localStorage.setItem(VOICE_ENABLED_KEY, enabled ? '1' : '0');
    } catch {
      // Ignore storage errors
    }
    this.audio.setDialogueVolume(this.enabled ? this.volume : 0);
    if (!enabled) {
      this.stop();
    }
  }

  getVolume(): number {
    return this.volume;
  }

  setVolume(volume: number) {
    this.volume = Math.max(0, Math.min(1, volume));
    try {
      localStorage.setItem(DIALOGUE_VOLUME_KEY, String(this.volume));
    } catch {
      // Ignore storage errors
    }
    this.audio.setDialogueVolume(this.enabled ? this.volume : 0);
  }

  /** Maps any in-game speaker string into a consistent character voice identity. */
  resolveCharacter(speaker?: string, narration = false, thought = false): VoiceCharacterId {
    if (narration && !speaker) return 'narrator';
    const s = (speaker || '').trim().toLowerCase();
    if (!s) return thought ? 'grinch' : 'narrator';
    if (s.includes('elfie')) return 'elfie';
    if (s.includes('rashia')) return 'rashia';
    if (s.includes('murph')) return 'murph';
    if (s.includes('baker')) return 'baker';
    if (s === 'pip' || s.includes('child 1') || s.includes('child_1')) return 'child_1';
    if (s === 'mina' || s.includes('child 2') || s.includes('child_2')) return 'child_2';
    if (s === 'clara' || s.includes('caroler')) return 'caroler';
    if (s === 'henrik' || s.includes('villager 1') || s.includes('villager_1')) return 'villager_1';
    if (s === 'nora' || s.includes('villager 2') || s.includes('villager_2')) return 'villager_2';
    if (s.includes('old thomas') || s.includes('elder')) return 'elder';
    if (s.includes('shopkeeper') || s.includes('merchant')) return 'shopkeeper';
    if (s.includes('arthur')) return 'arthur';
    if (s.includes('narrator') || s.includes('story') || s.includes('memory')) return 'narrator';
    if (s === 'you' || s.startsWith('you ') || s.includes('grinch') || s.includes('thought')) return 'grinch';
    return 'townsfolk';
  }

  /** Preloads all voice clips belonging to a scene so dialogue plays with zero latency. */
  async preloadScene(sceneName: string): Promise<void> {
    if (!this.manifestLoaded) await this.manifestPromise;
    const urls = this.manifest.scenes?.[sceneName];
    if (!urls || urls.length === 0) return;
    const out = this.audio.getDialogueOutput();
    // Before first user gesture (suspended AudioContext), warm HTTP cache without blocking on decodeAudioData
    if (!out || out.ctx.state === 'suspended') {
      await Promise.all(
        urls.map(url =>
          fetch(url).then(r => r.arrayBuffer()).catch(() => undefined)
        )
      );
      return;
    }
    await Promise.all(urls.map(url => this.loadBuffer(url)));
  }

  /** Immediately stops any active studio voice line with a smooth, click-free fade-out. */
  stop(fadeSec = 0.14) {
    this.playbackToken++;

    if (this.activeSource) {
      const src = this.activeSource;
      const gain = this.activeGain;
      this.activeSource = null;
      this.activeGain = null;
      try {
        const out = this.audio.getDialogueOutput();
        if (gain && out && fadeSec > 0.005) {
          const now = out.ctx.currentTime;
          const tau = Math.max(0.015, fadeSec / 3.2);
          gain.gain.cancelScheduledValues(now);
          gain.gain.setTargetAtTime(0.0001, now, tau);
          window.setTimeout(() => {
            try { src.stop(); } catch { /* already stopped */ }
          }, Math.round(fadeSec * 1000) + 35);
        } else {
          src.stop();
        }
      } catch {
        // Already stopped
      }
    }

    this.smoothedSpeechLevel = 0;
    this.activeEmotion = 'neutral';
    this.setSpeakingState(false, null);
  }

  /**
   * Starts a long-form monologue audio track and returns a live clock handle synced directly
   * to AudioContext.currentTime (falls back smoothly to performance.now() if muted/unavailable).
   */
  async startTimedMonologue(
    audioUrl: string,
    fallbackDurationSec: number
  ): Promise<{
    getElapsedSec: () => number;
    isEnded: () => boolean;
    stop: (fadeSec?: number) => void;
    durationSec: number;
  }> {
    this.stop(0.12);
    const token = ++this.playbackToken;
    const wallStart = performance.now();
    let ended = false;

    const makeFallbackHandle = () => ({
      getElapsedSec: () => (performance.now() - wallStart) * 0.001,
      isEnded: () => ended || (performance.now() - wallStart) * 0.001 >= fallbackDurationSec,
      stop: () => {
        ended = true;
        if (token === this.playbackToken) this.stop(0.12);
      },
      durationSec: fallbackDurationSec
    });

    if (!this.enabled || this.volume <= 0.005) {
      return makeFallbackHandle();
    }

    const out = this.audio.getDialogueOutput();
    if (!out) return makeFallbackHandle();

    const buffer = await this.loadBuffer(audioUrl);
    if (!buffer || token !== this.playbackToken) {
      return makeFallbackHandle();
    }

    try {
      const source = out.ctx.createBufferSource();
      source.buffer = buffer;

      const gain = out.ctx.createGain();
      const startCtxTime = out.ctx.currentTime;
      gain.gain.setValueAtTime(0.0001, startCtxTime);
      gain.gain.setTargetAtTime(1.0, startCtxTime, 0.02);

      source.connect(gain);
      if (!this.analyser || this.analyser.context !== out.ctx) {
        this.analyser = out.ctx.createAnalyser();
        this.analyser.fftSize = 256;
        this.analyser.smoothingTimeConstant = 0.35;
        this.analyserData = new Uint8Array(new ArrayBuffer(this.analyser.fftSize));
        this.analyser.connect(out.bus);
      }
      gain.connect(this.analyser);

      this.activeSource = source;
      this.activeGain = gain;
      this.activeEmotion = 'thoughtful';
      this.setSpeakingState(true, 'grinch');

      source.onended = () => {
        ended = true;
        if (this.activeSource === source) {
          this.activeSource = null;
          this.activeGain = null;
        }
        if (token === this.playbackToken) {
          this.setSpeakingState(false, null);
        }
      };

      source.start(startCtxTime);
      const durationSec = buffer.duration;
      return {
        getElapsedSec: () => Math.max(0, out.ctx.currentTime - startCtxTime),
        isEnded: () => ended || token !== this.playbackToken || out.ctx.currentTime - startCtxTime >= durationSec,
        stop: (fadeSec = 0.16) => {
          ended = true;
          if (token === this.playbackToken) this.stop(fadeSec);
        },
        durationSec
      };
    } catch {
      return makeFallbackHandle();
    }
  }

  /**
   * Plays a studio voice line and resolves when playback finishes (or is stopped early).
   * Returns { played: false } if no studio audio clip exists yet or voice is muted,
   * allowing cinematic subtitles to sync accurately to real audio or fall back to clean pacing.
   */
  async speakAndWait(options: SpeakOptions): Promise<{ played: boolean; durationMs: number; stoppedEarly: boolean }> {
    this.stop(0.1);
    if (!this.enabled || this.volume <= 0.005) {
      return { played: false, durationMs: 0, stoppedEarly: false };
    }
    const text = (options.text || '').trim();
    if (!text) return { played: false, durationMs: 0, stoppedEarly: false };

    const character = this.resolveCharacter(options.speaker, Boolean(options.narration), Boolean(options.thought));
    const token = ++this.playbackToken;

    if (!this.manifestLoaded) {
      await this.manifestPromise;
      if (token !== this.playbackToken) return { played: false, durationMs: 0, stoppedEarly: true };
    }

    const url = this.resolveUrl(character, text, options);
    if (!url) {
      this.logMissingAsset(character, text, options.voiceId);
      return { played: false, durationMs: 0, stoppedEarly: false };
    }

    const out = this.audio.getDialogueOutput();
    if (!out) return { played: false, durationMs: 0, stoppedEarly: false };

    const buffer = await this.loadBuffer(url);
    if (!buffer || token !== this.playbackToken) {
      return { played: false, durationMs: 0, stoppedEarly: token !== this.playbackToken };
    }

    const durationMs = Math.round(buffer.duration * 1000);
    return new Promise(resolve => {
      let settled = false;
      const finish = (stoppedEarly: boolean) => {
        if (settled) return;
        settled = true;
        resolve({ played: true, durationMs, stoppedEarly });
      };

      try {
        const source = out.ctx.createBufferSource();
        source.buffer = buffer;

        const gain = out.ctx.createGain();
        const now = out.ctx.currentTime;
        const targetGain = options.ambient ? 0.82 : 1.0;
        gain.gain.setValueAtTime(0.0001, now);
        gain.gain.setTargetAtTime(targetGain, now, 0.012);

        source.connect(gain);
        if (!this.analyser || this.analyser.context !== out.ctx) {
          this.analyser = out.ctx.createAnalyser();
          this.analyser.fftSize = 256;
          this.analyser.smoothingTimeConstant = 0.35;
          this.analyserData = new Uint8Array(new ArrayBuffer(this.analyser.fftSize));
          this.analyser.connect(out.bus);
        }
        gain.connect(this.analyser);

        this.activeSource = source;
        this.activeGain = gain;
        this.activeEmotion = options.emotion ?? 'neutral';
        this.setSpeakingState(true, character);

        // Safety timer in case stop() cancels the source externally
        const pollId = window.setInterval(() => {
          if (token !== this.playbackToken) {
            window.clearInterval(pollId);
            finish(true);
          }
        }, 45);

        source.onended = () => {
          window.clearInterval(pollId);
          if (this.activeSource === source) {
            this.activeSource = null;
            this.activeGain = null;
          }
          const stoppedEarly = token !== this.playbackToken;
          if (!stoppedEarly) {
            this.setSpeakingState(false, null);
          }
          finish(stoppedEarly);
        };

        source.start(now);
      } catch {
        if (token === this.playbackToken) {
          this.setSpeakingState(false, null);
        }
        finish(true);
      }
    });
  }

  /**
   * Plays the pre-generated/studio voice asset for a dialogue line.
   * If no studio asset exists yet, remains cleanly silent and logs the missing line in dev mode.
   */
  speak(options: SpeakOptions) {
    this.stop(0.1);
    if (!this.enabled || this.volume <= 0.005) return;
    const text = (options.text || '').trim();
    if (!text) return;

    const character = this.resolveCharacter(options.speaker, Boolean(options.narration), Boolean(options.thought));
    const token = ++this.playbackToken;

    void this.playResolvedLine(character, text, options, token);
  }

  private resolveUrl(character: VoiceCharacterId, text: string, options: SpeakOptions): string | null {
    if (options.audioUrl) return options.audioUrl;
    if (options.voiceId) {
      if (this.manifest.byId[options.voiceId]) return this.manifest.byId[options.voiceId];
      const namespaced = `${character}/${options.voiceId}`;
      if (this.manifest.byId[namespaced]) return this.manifest.byId[namespaced];
    }
    const textKey = normalizeVoiceTextKey(character, text);
    if (this.manifest.byText[textKey]) return this.manifest.byText[textKey];
    return null;
  }

  private async playResolvedLine(
    character: VoiceCharacterId,
    text: string,
    options: SpeakOptions,
    token: number
  ) {
    if (!this.manifestLoaded) {
      await this.manifestPromise;
      if (token !== this.playbackToken) return;
    }

    const url = this.resolveUrl(character, text, options);
    if (!url) {
      this.logMissingAsset(character, text, options.voiceId);
      return;
    }

    const out = this.audio.getDialogueOutput();
    if (!out) return;

    const buffer = await this.loadBuffer(url);
    if (!buffer || token !== this.playbackToken) return;

    try {
      const source = out.ctx.createBufferSource();
      source.buffer = buffer;

      const gain = out.ctx.createGain();
      const now = out.ctx.currentTime;
      const targetGain = options.ambient ? 0.82 : 1.0;
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.setTargetAtTime(targetGain, now, 0.012);

      source.connect(gain);
      if (!this.analyser || this.analyser.context !== out.ctx) {
        this.analyser = out.ctx.createAnalyser();
        this.analyser.fftSize = 256;
        this.analyser.smoothingTimeConstant = 0.35;
        this.analyserData = new Uint8Array(new ArrayBuffer(this.analyser.fftSize));
        this.analyser.connect(out.bus);
      }
      gain.connect(this.analyser);

      this.activeSource = source;
      this.activeGain = gain;
      this.activeEmotion = options.emotion ?? 'neutral';
      this.setSpeakingState(true, character);

      source.onended = () => {
        if (this.activeSource === source) {
          this.activeSource = null;
          this.activeGain = null;
        }
        if (token === this.playbackToken) {
          this.setSpeakingState(false, null);
        }
      };

      source.start(now);
    } catch {
      if (token === this.playbackToken) {
        this.setSpeakingState(false, null);
      }
    }
  }

  private async loadBuffer(url: string): Promise<AudioBuffer | null> {
    const cached = this.bufferCache.get(url);
    if (cached) return cached;

    const existing = this.pendingLoads.get(url);
    if (existing) return existing;

    const task = (async (): Promise<AudioBuffer | null> => {
      const out = this.audio.getDialogueOutput();
      if (!out) return null;
      try {
        const res = await fetch(url);
        if (!res.ok) {
          this.logMissingAsset('narrator', `HTTP ${res.status} loading ${url}`, url);
          return null;
        }
        const arrayBuffer = await res.arrayBuffer();
        const decoded = await out.ctx.decodeAudioData(arrayBuffer);
        this.bufferCache.set(url, decoded);
        return decoded;
      } catch {
        return null;
      } finally {
        this.pendingLoads.delete(url);
      }
    })();

    this.pendingLoads.set(url, task);
    return task;
  }

  private logMissingAsset(character: VoiceCharacterId, text: string, voiceId?: string) {
    const key = voiceId || normalizeVoiceTextKey(character, text);
    if (this.loggedMissing.has(key)) return;
    this.loggedMissing.add(key);
    if (import.meta.env?.DEV) {
      const preview = text.length > 72 ? `${text.slice(0, 72)}...` : text;
      console.info(`[VoiceManager] Missing studio voice asset (${character}): "${preview}"`);
    }
  }
}
