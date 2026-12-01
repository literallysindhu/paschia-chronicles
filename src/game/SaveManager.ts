import { HiddenNoteState, InventoryItem, PhaseTwoState, StoryFlags } from '../data/flags';
import { CookingState, createDefaultCookingState } from './CookingManager';
import { createDefaultWaterState, WaterState } from './WaterSystem';

export const STOLEN_CHRISTMAS_FILE = 'stolen christmas';
export const SOUP_CHECKPOINT_FILE = 'checkpoint: soup-conversation';
export const SOUP_DELIVERED_CHECKPOINT_FILE = 'checkpoint: soup-delivered';
export const SAVE_SCHEMA_VERSION = 3;
const STORAGE_KEY = 'paschia-save-directory-v1';
const SCHEMA_VERSION_KEY = 'paschia-save-schema-version';

const PRESERVED_LOCAL_KEYS = new Set<string>([
  'paschia-audio-muted',
  'paschia-audio-volume',
  'paschia-music-muted',
  'paschia-music-volume',
  SCHEMA_VERSION_KEY
]);

const PRESERVED_SESSION_KEYS = new Set<string>([
  'paschia-owner-unlocked',
  'paschia-owner-lockout-until',
  'paschia-owner-fails'
]);

/**
 * One-time automatic wipe for browsers that still hold pre-release test saves or old debug keys.
 * Runs on boot; once SAVE_SCHEMA_VERSION is stored, subsequent saves persist normally until
 * SAVE_SCHEMA_VERSION is bumped in a future release. Audio volume/mute preferences are preserved.
 */
export function migrateAndWipeLegacySavesIfNeeded(): boolean {
  try {
    const rawVer = localStorage.getItem(SCHEMA_VERSION_KEY);
    const parsedVer = rawVer !== null ? Number(rawVer) : 0;
    if (Number.isFinite(parsedVer) && parsedVer >= SAVE_SCHEMA_VERSION) {
      return false;
    }

    // Clear all game save/state/debug keys from localStorage while preserving audio preferences
    const localKeysToRemove: string[] = [];
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      if (!k || PRESERVED_LOCAL_KEYS.has(k)) continue;
      if (/^(paschia|christmas|grinch|rashia|murph|kitchen|cooking|perf|debug|warmth|choice)/i.test(k) || k === STORAGE_KEY) {
        localKeysToRemove.push(k);
      }
    }
    for (const k of localKeysToRemove) {
      localStorage.removeItem(k);
    }

    // Clear any game state/debug keys from sessionStorage (preserve owner-mode session flags)
    const sessionKeysToRemove: string[] = [];
    for (let i = 0; i < sessionStorage.length; i++) {
      const k = sessionStorage.key(i);
      if (!k || PRESERVED_SESSION_KEYS.has(k)) continue;
      if (/^(paschia|christmas|grinch|rashia|murph|kitchen|cooking|perf|debug|warmth|choice)/i.test(k)) {
        sessionKeysToRemove.push(k);
      }
    }
    for (const k of sessionKeysToRemove) {
      sessionStorage.removeItem(k);
    }

    // Best-effort cleanup of any legacy IndexedDB databases created by the game
    if (typeof indexedDB !== 'undefined' && typeof indexedDB.databases === 'function') {
      void indexedDB.databases().then(dbs => {
        for (const db of dbs) {
          if (db.name && /^(paschia|christmas|a-christmas-story)/i.test(db.name)) {
            try {
              indexedDB.deleteDatabase(db.name);
            } catch {
              // ignore browser restrictions
            }
          }
        }
      }).catch(() => {});
    }

    localStorage.setItem(SCHEMA_VERSION_KEY, String(SAVE_SCHEMA_VERSION));
    return true;
  } catch {
    return false;
  }
}

export interface SavePlayerState {
  x: number;
  y: number;
  z: number;
  yaw: number;
  inCottage: boolean;
  inRashiaHouse?: boolean;
}

export interface SaveRecord {
  id: string;
  name: string;
  savedAt: string;
  phase: 1 | 2;
  chapterLabel: string;
  flags: StoryFlags;
  inventory?: InventoryItem[];
  hiddenNote: HiddenNoteState;
  phaseTwo: PhaseTwoState;
  cooking?: CookingState;
  water?: WaterState;
  player: SavePlayerState;
  warmth: number;
}

export type SaveSnapshot = Omit<SaveRecord, 'id' | 'name' | 'savedAt'>;

function slugify(name: string): string {
  return (
    name
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '') || 'save-file'
  );
}

function readRawDirectory(): SaveRecord[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((item): item is SaveRecord => Boolean(item && typeof item.name === 'string' && item.flags));
  } catch {
    return [];
  }
}

function writeRawDirectory(records: SaveRecord[]) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(records));
  } catch (err) {
    console.warn('[SaveManager] Failed to persist save directory:', err);
  }
}

/**
 * Local Save Directory manager supporting named chapter bookmarks (such as "stolen christmas"),
 * full Phase 1 & Phase 2 state restore, and portable .json save file export/import.
 */
export class SaveManager {
  readonly schemaWipedOnBoot: boolean;

  constructor() {
    this.schemaWipedOnBoot = migrateAndWipeLegacySavesIfNeeded();
  }

  list(): SaveRecord[] {
    return readRawDirectory().sort((a, b) => b.savedAt.localeCompare(a.savedAt));
  }

  getLatest(): SaveRecord | undefined {
    return this.list()[0];
  }

  getByName(name: string): SaveRecord | undefined {
    const key = name.trim().toLowerCase();
    return readRawDirectory().find(r => r.name.trim().toLowerCase() === key);
  }

  getById(id: string): SaveRecord | undefined {
    return readRawDirectory().find(r => r.id === id);
  }

  hasStolenChristmas(): boolean {
    return Boolean(this.getByName(STOLEN_CHRISTMAS_FILE));
  }

  save(name: string, snapshot: SaveSnapshot): SaveRecord {
    const cleanName = name.trim() || STOLEN_CHRISTMAS_FILE;
    const records = readRawDirectory();
    const existingIdx = records.findIndex(r => r.name.trim().toLowerCase() === cleanName.toLowerCase());
    const record: SaveRecord = {
      id: existingIdx >= 0 ? records[existingIdx].id : `${slugify(cleanName)}-${Date.now().toString(36)}`,
      name: cleanName,
      savedAt: new Date().toISOString(),
      phase: snapshot.phase,
      chapterLabel: snapshot.chapterLabel,
      flags: {
        seenNarration: Boolean(snapshot.flags.seenNarration),
        seenCottageEvilIntro: Boolean(snapshot.flags.seenCottageEvilIntro || snapshot.flags.metSindhu),
        metSindhu: Boolean(snapshot.flags.metSindhu),
        hasIngredients: Boolean(snapshot.flags.hasIngredients),
        sawMarketScene: Boolean(snapshot.flags.sawMarketScene),
        ingredientsDelivered: Boolean(snapshot.flags.ingredientsDelivered),
        starTaken: Boolean(snapshot.flags.starTaken),
        sindhuFaded: Boolean(snapshot.flags.sindhuFaded),
        phaseOneComplete: Boolean(snapshot.flags.phaseOneComplete),
        rashiaMet: Boolean(snapshot.flags.rashiaMet),
        storyConveyed: Boolean(snapshot.flags.storyConveyed),
        soupOffered: Boolean(snapshot.flags.soupOffered),
        hasRecipeBook: Boolean(snapshot.flags.hasRecipeBook),
        hasThyme: Boolean(snapshot.flags.hasThyme),
        hasCarrots: Boolean(snapshot.flags.hasCarrots),
        hasLeeks: Boolean(snapshot.flags.hasLeeks),
        hasPotatoes: Boolean(snapshot.flags.hasPotatoes),
        hasMushrooms: Boolean(snapshot.flags.hasMushrooms),
        soupHasJoy: Boolean(snapshot.flags.soupHasJoy),
        soupServed: Boolean(snapshot.flags.soupServed),
        soupDelivered: Boolean(snapshot.flags.soupDelivered),
        rashiaWishFallen: Boolean(snapshot.flags.rashiaWishFallen)
      },
      inventory: [...(snapshot.inventory ?? [])],
      hiddenNote: { ...snapshot.hiddenNote },
      phaseTwo: {
        active: snapshot.phaseTwo.active,
        metMurph: Boolean(snapshot.phaseTwo.metMurph),
        talkedTownsfolk: [...(snapshot.phaseTwo.talkedTownsfolk ?? [])],
        wonderedAboutMurph: Boolean(snapshot.phaseTwo.wonderedAboutMurph),
        enteredRashiaHouse: Boolean(snapshot.phaseTwo.enteredRashiaHouse),
        rashiaIntroPlayed: Boolean(snapshot.phaseTwo.rashiaIntroPlayed),
        discoveredWishes: [...snapshot.phaseTwo.discoveredWishes],
        exposureAttempts: snapshot.phaseTwo.exposureAttempts ?? 0,
        collectedSpots: [...(snapshot.phaseTwo.collectedSpots ?? [])],
        forestCompletionPlayed: Boolean(snapshot.phaseTwo.forestCompletionPlayed),
        icicleReflectionSeen: Boolean(snapshot.phaseTwo.icicleReflectionSeen),
        murphAtBedside: Boolean(snapshot.phaseTwo.murphAtBedside)
      },
      cooking: snapshot.cooking
        ? {
            ...snapshot.cooking,
            chopCounts: { ...snapshot.cooking.chopCounts },
            addedBowls: [...snapshot.cooking.addedBowls]
          }
        : createDefaultCookingState(),
      water: snapshot.water ? { ...snapshot.water } : createDefaultWaterState(),
      player: { ...snapshot.player },
      warmth: snapshot.warmth
    };

    if (existingIdx >= 0) records[existingIdx] = record;
    else records.push(record);

    writeRawDirectory(records);
    return record;
  }

  /** Saves or updates the canonical Phase 1 completion milestone bookmark: "stolen christmas" right outside Sindhu's cottage. */
  saveStolenChristmasMilestone(
    existingWishes: string[] = [],
    playerPos?: SavePlayerState,
    metMurph = false
  ): SaveRecord {
    return this.save(STOLEN_CHRISTMAS_FILE, {
      phase: 2,
      chapterLabel: 'Phase 1 Complete: Ready for Phase 2',
      flags: {
        seenNarration: true,
        seenCottageEvilIntro: true,
        metSindhu: true,
        hasIngredients: true,
        sawMarketScene: true,
        ingredientsDelivered: true,
        starTaken: true,
        sindhuFaded: true,
        phaseOneComplete: true,
        rashiaMet: false,
        storyConveyed: false,
        soupOffered: false,
        hasRecipeBook: false,
        hasThyme: false,
        hasCarrots: false,
        hasLeeks: false,
        hasPotatoes: false,
        hasMushrooms: false,
        soupHasJoy: false,
        soupServed: false,
        soupDelivered: false,
        rashiaWishFallen: false
      },
      inventory: [],
      hiddenNote: {
        created: true,
        text: 'For the Grinch',
        underMugIndex: 0,
        visible: false,
        interactable: false
      },
      phaseTwo: {
        active: true,
        metMurph,
        talkedTownsfolk: [],
        wonderedAboutMurph: false,
        enteredRashiaHouse: false,
        rashiaIntroPlayed: false,
        discoveredWishes: [...existingWishes],
        exposureAttempts: 0,
        collectedSpots: [],
        forestCompletionPlayed: false,
        icicleReflectionSeen: false,
        murphAtBedside: false
      },
      // Stay right outside Sindhu's Cottage where the Grinch fled at the end of Phase 1 (never warp back to town entrance!)
      player: playerPos ?? {
        x: -38,
        y: 1.6,
        z: 25.4,
        yaw: Math.PI,
        inCottage: false
      },
      warmth: 0
    });
  }

  remove(id: string) {
    const next = readRawDirectory().filter(r => r.id !== id);
    writeRawDirectory(next);
  }

  /** Exports a save file as a downloadable JSON file so the player can keep it in a real OS folder too. */
  exportToFile(record: SaveRecord) {
    const blob = new Blob([JSON.stringify(record, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${slugify(record.name)}.paschia-save.json`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  /** Imports a previously exported .json save file into the Save Directory. */
  importFromJson(rawText: string): SaveRecord {
    const parsed = JSON.parse(rawText) as Partial<SaveRecord>;
    if (!parsed || typeof parsed.name !== 'string' || !parsed.flags) {
      throw new Error('Invalid Paschia save file.');
    }
    return this.save(parsed.name, {
      phase: parsed.phase === 2 ? 2 : 1,
      chapterLabel: parsed.chapterLabel ?? (parsed.phase === 2 ? 'Phase 2: Cold Paschia' : 'Phase 1'),
      flags: {
        seenNarration: Boolean(parsed.flags.seenNarration),
        seenCottageEvilIntro: Boolean(parsed.flags.seenCottageEvilIntro || parsed.flags.metSindhu),
        metSindhu: Boolean(parsed.flags.metSindhu),
        hasIngredients: Boolean(parsed.flags.hasIngredients),
        sawMarketScene: Boolean(parsed.flags.sawMarketScene),
        ingredientsDelivered: Boolean(parsed.flags.ingredientsDelivered),
        starTaken: Boolean(parsed.flags.starTaken),
        sindhuFaded: Boolean(parsed.flags.sindhuFaded),
        phaseOneComplete: Boolean(parsed.flags.phaseOneComplete),
        rashiaMet: Boolean(parsed.flags.rashiaMet),
        storyConveyed: Boolean(parsed.flags.storyConveyed),
        soupOffered: Boolean(parsed.flags.soupOffered),
        hasRecipeBook: Boolean(parsed.flags.hasRecipeBook),
        hasThyme: Boolean(parsed.flags.hasThyme),
        hasCarrots: Boolean(parsed.flags.hasCarrots),
        hasLeeks: Boolean(parsed.flags.hasLeeks),
        hasPotatoes: Boolean(parsed.flags.hasPotatoes),
        hasMushrooms: Boolean(parsed.flags.hasMushrooms),
        soupHasJoy: Boolean(parsed.flags.soupHasJoy),
        soupServed: Boolean(parsed.flags.soupServed),
        soupDelivered: Boolean(parsed.flags.soupDelivered),
        rashiaWishFallen: Boolean(parsed.flags.rashiaWishFallen)
      },
      inventory: Array.isArray(parsed.inventory) ? parsed.inventory : [],
      hiddenNote: {
        created: Boolean(parsed.hiddenNote?.created),
        text: parsed.hiddenNote?.text ?? 'For the Grinch',
        underMugIndex: parsed.hiddenNote?.underMugIndex ?? 0,
        visible: false,
        interactable: false
      },
      phaseTwo: {
        active: Boolean(parsed.phaseTwo?.active),
        metMurph: Boolean(parsed.phaseTwo?.metMurph),
        talkedTownsfolk: Array.isArray(parsed.phaseTwo?.talkedTownsfolk) ? parsed.phaseTwo!.talkedTownsfolk : [],
        wonderedAboutMurph: Boolean(parsed.phaseTwo?.wonderedAboutMurph),
        enteredRashiaHouse: Boolean(parsed.phaseTwo?.enteredRashiaHouse),
        rashiaIntroPlayed: Boolean(parsed.phaseTwo?.rashiaIntroPlayed),
        discoveredWishes: Array.isArray(parsed.phaseTwo?.discoveredWishes) ? parsed.phaseTwo!.discoveredWishes : [],
        exposureAttempts: typeof parsed.phaseTwo?.exposureAttempts === 'number' ? parsed.phaseTwo.exposureAttempts : 0,
        collectedSpots: Array.isArray(parsed.phaseTwo?.collectedSpots) ? parsed.phaseTwo!.collectedSpots : [],
        forestCompletionPlayed: Boolean(parsed.phaseTwo?.forestCompletionPlayed),
        icicleReflectionSeen: Boolean(parsed.phaseTwo?.icicleReflectionSeen),
        murphAtBedside: Boolean(parsed.phaseTwo?.murphAtBedside)
      },
      cooking: parsed.cooking,
      water: parsed.water,
      player: {
        x: typeof parsed.player?.x === 'number' ? parsed.player.x : 0,
        y: typeof parsed.player?.y === 'number' ? parsed.player.y : 1.6,
        z: typeof parsed.player?.z === 'number' ? parsed.player.z : -0.5,
        yaw: typeof parsed.player?.yaw === 'number' ? parsed.player.yaw : Math.PI,
        inCottage: Boolean(parsed.player?.inCottage),
        inRashiaHouse: Boolean(parsed.player?.inRashiaHouse)
      },
      warmth: typeof parsed.warmth === 'number' ? parsed.warmth : 1
    });
  }
}

