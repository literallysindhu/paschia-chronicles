export type BgmTrackId =
  | 'stars-journey'
  | 'storybook'
  | 'cozy-cottage'
  | 'whispers-unknown'
  | 'snow-stopped'
  | 'glowing-warmth'
  | 'rashia-cottage';

export type BgmPriority = 'exploration' | 'location' | 'narrative' | 'cutscene' | 'opening';

const PRIORITY_RANK: Record<BgmPriority, number> = {
  exploration: 1,
  location: 2,
  narrative: 3,
  cutscene: 4,
  opening: 5
};

export interface BgmTrackMeta {
  id: BgmTrackId;
  title: string;
  url: string;
  defaultVolume: number;
  loop: boolean;
}

export const BGM_REGISTRY: Record<BgmTrackId, BgmTrackMeta> = {
  'stars-journey': {
    id: 'stars-journey',
    title: "The Star's Journey",
    url: '/audio/bgm/the-stars-journey.mp3',
    defaultVolume: 0.26,
    loop: true
  },
  storybook: {
    id: 'storybook',
    title: 'A Christmas Storybook',
    url: '/audio/bgm/a-christmas-storybook.mp3',
    defaultVolume: 0.2,
    loop: true
  },
  'cozy-cottage': {
    id: 'cozy-cottage',
    title: 'Cozy Cottage Christmas',
    url: '/audio/bgm/cozy-cottage-christmas.mp3',
    defaultVolume: 0.19,
    loop: true
  },
  'whispers-unknown': {
    id: 'whispers-unknown',
    title: 'Whispers of the Unknown',
    url: '/audio/bgm/whispers-of-the-unknown.mp3',
    defaultVolume: 0.2,
    loop: true
  },
  'snow-stopped': {
    id: 'snow-stopped',
    title: 'The Snow Has Stopped',
    url: '/audio/bgm/the-snow-has-stopped.mp3',
    defaultVolume: 0.19,
    loop: true
  },
  'glowing-warmth': {
    id: 'glowing-warmth',
    title: 'Glowing Window Warmth',
    url: '/audio/bgm/glowing-window-warmth.mp3',
    defaultVolume: 0.25,
    loop: true
  },
  'rashia-cottage': {
    id: 'rashia-cottage',
    title: "Rashia's Cottage BGM",
    url: '/audio/bgm/cozy-cottage-christmas.mp3',
    defaultVolume: 0.15,
    loop: true
  }
};

interface ActiveDeck {
  trackId: BgmTrackId;
  url: string;
  el: HTMLAudioElement;
  source?: MediaElementAudioSourceNode;
  gain?: GainNode;
  currentGain: number;
  targetGain: number;
  fadeRatePerSec: number;
}

/**
 * Streaming Web Audio BGM Controller with Priority Stack & Equal-Power Crossfades:
 * - Routes through AudioManager's musicBus (respecting Master, Music Volume, Mute & Dialogue Duck)
 * - Prevents duplicate playback and unnecessary restarts when the same audio URL is already playing
 * - Supports priority layers: opening > cutscene > narrative > location > exploration
 * - Uses smooth perceptual fades (1.8–3.2s) with zero clicks/pops and clean interruption handling
 */
export class BgmPlayer {
  private readonly layers = new Map<BgmPriority, { trackId: BgmTrackId; fadeSec: number }>();
  private readonly decks = new Map<string, ActiveDeck>();
  private activeUrl: string | null = null;
  private rafId = 0;
  private lastTickMs = 0;
  private unlocked = false;
  private muted = false;
  private volumeScale = 1.0;
  private getOutput: () => { ctx: AudioContext; bus: GainNode } | null;

  constructor(getOutput: () => { ctx: AudioContext; bus: GainNode } | null) {
    this.getOutput = getOutput;
  }

  /** Marks browser audio gesture unlocked and starts any pending highest-priority track. */
  unlock() {
    this.unlocked = true;
    this.syncResolvedTrack();
  }

  setMuted(muted: boolean) {
    this.muted = muted;
    this.syncResolvedTrack(0.35);
  }

  setVolumeScale(scale: number) {
    this.volumeScale = Math.max(0, Math.min(1, scale));
    this.syncResolvedTrack(0.2);
  }

  /** Preloads metadata/buffer header for a BGM track so transitions start immediately. */
  preloadTrack(trackId: BgmTrackId): Promise<void> {
    const meta = BGM_REGISTRY[trackId];
    if (!meta || typeof Audio === 'undefined') return Promise.resolve();
    const deck = this.ensureDeck(meta);
    if (deck.el.readyState >= 2) return Promise.resolve();
    return new Promise(resolve => {
      const done = () => {
        deck.el.removeEventListener('canplaythrough', done);
        deck.el.removeEventListener('loadeddata', done);
        deck.el.removeEventListener('error', done);
        resolve();
      };
      deck.el.addEventListener('canplaythrough', done, { once: true });
      deck.el.addEventListener('loadeddata', done, { once: true });
      deck.el.addEventListener('error', done, { once: true });
      deck.el.load();
      window.setTimeout(done, 1800);
    });
  }

  /** Sets the desired BGM track for a priority layer (e.g. 'location', 'cutscene', 'opening'). */
  setLayer(priority: BgmPriority, trackId: BgmTrackId, fadeSec?: number) {
    const defaultFade = priority === 'cutscene' || priority === 'opening' ? 2.6 : 2.1;
    const prev = this.layers.get(priority);
    if (prev && prev.trackId === trackId) return;
    this.layers.set(priority, { trackId, fadeSec: fadeSec ?? defaultFade });
    this.syncResolvedTrack(fadeSec ?? defaultFade);
  }

  /** Clears a priority layer (e.g. when a cutscene ends) and restores the next active layer. */
  clearLayer(priority: BgmPriority, fadeSec = 2.2) {
    if (!this.layers.has(priority)) return;
    this.layers.delete(priority);
    this.syncResolvedTrack(fadeSec);
  }

  /** Fades out all BGM layers cleanly. */
  stopAll(fadeSec = 1.2) {
    this.layers.clear();
    this.activeUrl = null;
    for (const deck of this.decks.values()) {
      deck.targetGain = 0;
      deck.fadeRatePerSec = 1 / Math.max(0.15, fadeSec);
    }
    this.ensureFadeLoop();
  }

  private getTopLayer(): { trackId: BgmTrackId; fadeSec: number } | null {
    let best: { rank: number; entry: { trackId: BgmTrackId; fadeSec: number } } | null = null;
    for (const [prio, entry] of this.layers.entries()) {
      const rank = PRIORITY_RANK[prio];
      if (!best || rank > best.rank) {
        best = { rank, entry };
      }
    }
    return best?.entry ?? null;
  }

  private ensureDeck(meta: BgmTrackMeta): ActiveDeck {
    const existing = this.decks.get(meta.url);
    if (existing) {
      this.connectDeckIfPossible(existing);
      return existing;
    }
    const el = new Audio(meta.url);
    el.loop = meta.loop;
    el.preload = 'auto';
    el.crossOrigin = 'anonymous';
    el.volume = 1.0;

    const deck: ActiveDeck = {
      trackId: meta.id,
      url: meta.url,
      el,
      currentGain: 0,
      targetGain: 0,
      fadeRatePerSec: 0.5
    };
    this.decks.set(meta.url, deck);
    this.connectDeckIfPossible(deck);
    return deck;
  }

  private connectDeckIfPossible(deck: ActiveDeck) {
    if (deck.source && deck.gain) return;
    const out = this.getOutput();
    if (!out) return;
    try {
      const source = out.ctx.createMediaElementSource(deck.el);
      const gain = out.ctx.createGain();
      gain.gain.value = deck.currentGain;
      source.connect(gain);
      gain.connect(out.bus);
      deck.source = source;
      deck.gain = gain;
    } catch {
      // Fallback to element volume if MediaElementSource cannot attach
    }
  }

  private syncResolvedTrack(overrideFadeSec?: number) {
    const top = this.getTopLayer();
    if (!top) {
      this.activeUrl = null;
      for (const deck of this.decks.values()) {
        deck.targetGain = 0;
        deck.fadeRatePerSec = 1 / Math.max(0.15, overrideFadeSec ?? 1.8);
      }
      this.ensureFadeLoop();
      return;
    }

    const meta = BGM_REGISTRY[top.trackId];
    if (!meta) return;
    const fadeSec = Math.max(0.2, overrideFadeSec ?? top.fadeSec);
    const targetDeck = this.ensureDeck(meta);
    const desiredVol = this.muted ? 0 : meta.defaultVolume * this.volumeScale;

    // Fade out every other deck smoothly
    for (const [url, deck] of this.decks.entries()) {
      if (url !== meta.url) {
        deck.targetGain = 0;
        deck.fadeRatePerSec = 1 / fadeSec;
      }
    }

    targetDeck.trackId = meta.id;
    targetDeck.targetGain = desiredVol;
    targetDeck.fadeRatePerSec = 1 / fadeSec;
    this.activeUrl = meta.url;

    if (this.unlocked && desiredVol > 0.001 && targetDeck.el.paused) {
      void targetDeck.el.play().catch(() => {
        // Autoplay policy will retry on next user gesture
      });
    }
    this.ensureFadeLoop();
  }

  private ensureFadeLoop() {
    if (this.rafId) return;
    this.lastTickMs = performance.now();
    const tick = (now: number) => {
      const dt = Math.min(0.08, Math.max(0.001, (now - this.lastTickMs) / 1000));
      this.lastTickMs = now;
      let anyMoving = false;

      for (const deck of this.decks.values()) {
        const diff = deck.targetGain - deck.currentGain;
        if (Math.abs(diff) > 0.002) {
          const step = Math.sign(diff) * Math.min(Math.abs(diff), deck.fadeRatePerSec * dt);
          deck.currentGain = Math.max(0, Math.min(1, deck.currentGain + step));
          anyMoving = true;
        } else {
          deck.currentGain = deck.targetGain;
        }

        // Perceptual equal-power curve (sin(x * pi/2) shaped for velvety crossfades)
        const curved = Math.sin(deck.currentGain * Math.PI * 0.5) * deck.currentGain;
        if (deck.gain) {
          deck.gain.gain.value = Math.max(0.0001, curved);
        } else {
          deck.el.volume = Math.max(0, Math.min(1, curved));
        }

        if (deck.currentGain <= 0.001 && deck.targetGain <= 0.001 && !deck.el.paused && deck.url !== this.activeUrl) {
          deck.el.pause();
        }
      }

      if (anyMoving) {
        this.rafId = requestAnimationFrame(tick);
      } else {
        this.rafId = 0;
      }
    };
    this.rafId = requestAnimationFrame(tick);
  }
}
