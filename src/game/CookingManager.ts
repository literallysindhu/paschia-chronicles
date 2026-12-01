import { allIngredientsGathered, flags, StoryFlags } from '../data/flags';
import cookSoupJson from '../data/quests/cookSoup.json';

export type ChopIngredientId = 'potatoes' | 'carrots' | 'leeks' | 'mushrooms';
export type AddBowlId = 'potatoes' | 'carrots' | 'leeks' | 'mushrooms' | 'thyme';

export type KitchenStationId =
  | 'firebox'
  | 'woodBox'
  | 'matches'
  | 'waterBucket'
  | 'prepCounter'
  | 'mortar'
  | 'soupPot'
  | 'servingTray';

export const CHOP_INGREDIENTS: readonly ChopIngredientId[] = [
  'potatoes',
  'carrots',
  'leeks',
  'mushrooms'
] as const;

export const ADD_BOWLS: readonly AddBowlId[] = [
  'potatoes',
  'carrots',
  'leeks',
  'mushrooms',
  'thyme'
] as const;

export const CHOP_TAPS_REQUIRED = 6;
export const THYME_CRUSHES_REQUIRED = 4;

export interface CookingState {
  /**
   * 0 = Ready to start (intro not played yet)
   * 1 = Light the wood stove
   * 2 = Fill the pot with water
   * 3 = Wash & chop 4 veggies (6 taps each, free order)
   * 4 = Crush winter thyme (4 taps)
   * 5 = Add 5 prepared bowls to the pot (free order)
   * 6 = Stir the soup (~4s hold E)
   * 7 = Simmer cutscene
   * 8 = Taste -> memory cutscene -> taste again (soupHasJoy)
   * 9 = Ladle soup into bowl & pick up
   * 10 = Carrying Rashia's Soup (ready for TODO next-quest feeding!)
   */
  step: number;
  introPlayed: boolean;
  fireboxOpen: boolean;
  kindlingPlaced: boolean;
  logsPlaced: number;
  stoveLit: boolean;
  iceCracked: boolean;
  waterLevel: number;
  chopCounts: Record<ChopIngredientId, number>;
  thymeCrushes: number;
  addedBowls: AddBowlId[];
  stirProgress: number;
  simmerDone: boolean;
  tastedEmpty: boolean;
  memoryDone: boolean;
  soupHasJoy: boolean;
  bowlFilled: boolean;
  carryingSoup: boolean;
}

export interface StationPromptInfo {
  available: boolean;
  mode: 'tap' | 'hold' | 'hint';
  text: string;
  rawPrompt: boolean;
  holdDurationSec?: number;
}

export interface CookingActionOutcome {
  changed: boolean;
  stepCompleted?: number;
  hint?: string;
  sfx?:
    | 'doorCreak'
    | 'woodPlace'
    | 'matchStrike'
    | 'iceCrack'
    | 'waterPour'
    | 'knifeChop'
    | 'pestleCrush'
    | 'potSplash'
    | 'bowlClink'
    | 'receivedChime';
  thought?: string;
  triggerSimmerCutscene?: boolean;
  triggerMemoryCutscene?: boolean;
  triggerKnifeAnim?: boolean;
  triggerHerbPuff?: boolean;
  triggerSparkPuff?: boolean;
  rashiaBark?: 'afterStoveLit' | 'afterAddPot' | 'afterJoy';
  pickedUpSoup?: boolean;
}

export function createDefaultCookingState(): CookingState {
  return {
    step: 0,
    introPlayed: false,
    fireboxOpen: false,
    kindlingPlaced: false,
    logsPlaced: 0,
    stoveLit: false,
    iceCracked: false,
    waterLevel: 0,
    chopCounts: { potatoes: 0, carrots: 0, leeks: 0, mushrooms: 0 },
    thymeCrushes: 0,
    addedBowls: [],
    stirProgress: 0,
    simmerDone: false,
    tastedEmpty: false,
    memoryDone: false,
    soupHasJoy: false,
    bowlFilled: false,
    carryingSoup: false
  };
}

/**
 * Single source of truth for the entire 9-step Rashia's Kitchen cooking quest.
 * Strictly gated, forgiving (free-order chopping & bowl adding, impossible to fail),
 * debounced against double-presses, and self-repairing on save/load.
 */
export class CookingManager {
  state: CookingState = createDefaultCookingState();
  private lastTapMs = 0;

  reset() {
    this.state = createDefaultCookingState();
    this.lastTapMs = 0;
  }

  cloneState(): CookingState {
    return {
      ...this.state,
      chopCounts: { ...this.state.chopCounts },
      addedBowls: [...this.state.addedBowls]
    };
  }

  /** Restores saved cooking state and repairs any inconsistent fields instead of crashing. */
  loadAndRepair(raw?: Partial<CookingState>): void {
    const def = createDefaultCookingState();
    if (!raw || typeof raw !== 'object') {
      this.state = def;
      return;
    }

    let repaired = false;
    const step = typeof raw.step === 'number' && Number.isFinite(raw.step) ? Math.max(0, Math.min(10, Math.floor(raw.step))) : 0;
    const next: CookingState = {
      step,
      introPlayed: Boolean(raw.introPlayed) || step >= 1,
      fireboxOpen: Boolean(raw.fireboxOpen) || step >= 2,
      kindlingPlaced: Boolean(raw.kindlingPlaced) || step >= 2,
      logsPlaced: Math.max(0, Math.min(2, Number(raw.logsPlaced ?? 0) || 0)),
      stoveLit: Boolean(raw.stoveLit) || step >= 2,
      iceCracked: Boolean(raw.iceCracked) || step >= 3,
      waterLevel: Math.max(0, Math.min(1, Number(raw.waterLevel ?? 0) || 0)),
      chopCounts: {
        potatoes: Math.max(0, Math.min(CHOP_TAPS_REQUIRED, Number(raw.chopCounts?.potatoes ?? 0) || 0)),
        carrots: Math.max(0, Math.min(CHOP_TAPS_REQUIRED, Number(raw.chopCounts?.carrots ?? 0) || 0)),
        leeks: Math.max(0, Math.min(CHOP_TAPS_REQUIRED, Number(raw.chopCounts?.leeks ?? 0) || 0)),
        mushrooms: Math.max(0, Math.min(CHOP_TAPS_REQUIRED, Number(raw.chopCounts?.mushrooms ?? 0) || 0))
      },
      thymeCrushes: Math.max(0, Math.min(THYME_CRUSHES_REQUIRED, Number(raw.thymeCrushes ?? 0) || 0)),
      addedBowls: Array.isArray(raw.addedBowls)
        ? (raw.addedBowls.filter((b): b is AddBowlId => ADD_BOWLS.includes(b as AddBowlId)) as AddBowlId[])
        : [],
      stirProgress: Math.max(0, Math.min(1, Number(raw.stirProgress ?? 0) || 0)),
      simmerDone: Boolean(raw.simmerDone) || step >= 8,
      tastedEmpty: Boolean(raw.tastedEmpty) || step >= 9,
      memoryDone: Boolean(raw.memoryDone) || step >= 9,
      soupHasJoy: Boolean(raw.soupHasJoy) || step >= 9,
      bowlFilled: Boolean(raw.bowlFilled) || step >= 10,
      carryingSoup: Boolean(raw.carryingSoup) || step >= 10
    };

    // Enforce consistent prerequisites for any restored step
    if (next.step >= 2) {
      if (!next.stoveLit || next.logsPlaced < 2) repaired = true;
      next.fireboxOpen = true;
      next.kindlingPlaced = true;
      next.logsPlaced = 2;
      next.stoveLit = true;
    }
    if (next.step >= 3) {
      if (next.waterLevel < 1) repaired = true;
      next.iceCracked = true;
      next.waterLevel = 1;
    }
    if (next.step >= 4) {
      for (const id of CHOP_INGREDIENTS) {
        if (next.chopCounts[id] < CHOP_TAPS_REQUIRED) repaired = true;
        next.chopCounts[id] = CHOP_TAPS_REQUIRED;
      }
    }
    if (next.step >= 5) {
      if (next.thymeCrushes < THYME_CRUSHES_REQUIRED) repaired = true;
      next.thymeCrushes = THYME_CRUSHES_REQUIRED;
    }
    if (next.step >= 6) {
      if (next.addedBowls.length < ADD_BOWLS.length) repaired = true;
      next.addedBowls = [...ADD_BOWLS];
    }
    if (next.step >= 7) {
      if (next.stirProgress < 1) repaired = true;
      next.stirProgress = 1;
    }
    if (next.step >= 8) {
      next.simmerDone = true;
    }
    if (next.step >= 9) {
      next.tastedEmpty = true;
      next.memoryDone = true;
      next.soupHasJoy = true;
    }
    if (next.step >= 10) {
      next.bowlFilled = true;
      next.carryingSoup = true;
    }

    if (repaired) {
      console.warn(`[CookingManager] Repaired inconsistent saved cooking state to step ${next.step}.`);
    }
    this.state = next;
  }

  /** Jump directly to any cooking step (0..10) with 100% consistent state (for F3 debug). */
  setDebugStep(targetStep: number) {
    const clamped = Math.max(0, Math.min(10, Math.floor(targetStep)));
    const fresh = createDefaultCookingState();
    fresh.step = clamped;
    fresh.introPlayed = clamped >= 1;
    this.loadAndRepair(fresh);
  }

  markIntroPlayed() {
    this.state.introPlayed = true;
    if (this.state.step === 0) {
      this.state.step = 1;
    }
  }

  getMissingIngredientsList(f: StoryFlags = flags): string[] {
    const names = cookSoupJson.ingredientNames;
    const missing: string[] = [];
    if (!f.hasThyme) missing.push(names.thyme);
    if (!f.hasCarrots) missing.push(names.carrots);
    if (!f.hasLeeks) missing.push(names.leeks);
    if (!f.hasPotatoes) missing.push(names.potatoes);
    if (!f.hasMushrooms) missing.push(names.mushrooms);
    return missing;
  }

  getNextUnchopped(): ChopIngredientId | undefined {
    return CHOP_INGREDIENTS.find(id => this.state.chopCounts[id] < CHOP_TAPS_REQUIRED);
  }

  getNextUnaddedBowl(): AddBowlId | undefined {
    return ADD_BOWLS.find(id => !this.state.addedBowls.includes(id));
  }

  getChoppedCount(): number {
    return CHOP_INGREDIENTS.filter(id => this.state.chopCounts[id] >= CHOP_TAPS_REQUIRED).length;
  }

  /** Returns the current sub-objective display string ("Step n of 9: ...") or completion string. */
  getObjectiveLabel(): string {
    const s = this.state.step;
    if (s <= 0) return cookSoupJson.objectives.goToKitchen;
    if (s >= 10) return cookSoupJson.objectives.takeToRashia;
    const label = cookSoupJson.stepLabels[s - 1] ?? '';
    return cookSoupJson.objectives.stepFormat.replace('{step}', String(s)).replace('{label}', label);
  }

  /** Local warmth level (0..1) inside Rashia's kitchen & bedroom derived strictly from step. */
  getLocalKitchenWarmth(): number {
    if (this.state.soupHasJoy || this.state.step >= 9) return 1.0;
    if (this.state.simmerDone || this.state.step >= 8) return 0.72;
    if (this.state.step >= 5) return 0.52;
    if (this.state.stoveLit || this.state.step >= 2) return 0.36;
    return 0.0;
  }

  /** Returns exact action prompt or gentle out-of-order hint for every kitchen station. */
  getStationPrompt(station: KitchenStationId, f: StoryFlags = flags): StationPromptInfo {
    const hints = cookSoupJson.hints;
    const prompts = cookSoupJson.prompts;
    const names = cookSoupJson.ingredientNames;

    if (!allIngredientsGathered(f)) {
      const missing = this.getMissingIngredientsList(f);
      return {
        available: false,
        mode: 'hint',
        text: `${cookSoupJson.missingIngredientsPrefix}${missing.join(', ')}`,
        rawPrompt: true
      };
    }

    const s = this.state;
    if (s.step === 0) {
      return { available: false, mode: 'hint', text: 'Step into the kitchen to begin.', rawPrompt: true };
    }
    if (s.step >= 10) {
      return { available: false, mode: 'hint', text: cookSoupJson.objectives.takeToRashia, rawPrompt: true };
    }

    // STEP 1: LIGHT THE STOVE
    if (s.step === 1) {
      if (station === 'firebox') {
        if (!s.fireboxOpen) return { available: true, mode: 'tap', text: prompts.openFirebox, rawPrompt: false };
        if (!s.kindlingPlaced) return { available: false, mode: 'hint', text: hints.addKindlingFirst, rawPrompt: true };
        if (s.logsPlaced < 2) return { available: false, mode: 'hint', text: hints.addLogsFirst, rawPrompt: true };
        return { available: true, mode: 'hold', text: prompts.strikeMatch, rawPrompt: true, holdDurationSec: 1.0 };
      }
      if (station === 'woodBox') {
        if (!s.fireboxOpen) return { available: false, mode: 'hint', text: hints.openFireboxFirst, rawPrompt: true };
        if (!s.kindlingPlaced) return { available: true, mode: 'tap', text: prompts.placeKindling, rawPrompt: false };
        if (s.logsPlaced < 2) {
          return {
            available: true,
            mode: 'tap',
            text: prompts.placeLog.replace('{done}', String(s.logsPlaced)),
            rawPrompt: false
          };
        }
        return { available: false, mode: 'hint', text: hints.strikeMatchNow, rawPrompt: true };
      }
      if (station === 'matches') {
        if (!s.fireboxOpen) return { available: false, mode: 'hint', text: hints.openFireboxFirst, rawPrompt: true };
        if (!s.kindlingPlaced) return { available: false, mode: 'hint', text: hints.addKindlingFirst, rawPrompt: true };
        if (s.logsPlaced < 2) return { available: false, mode: 'hint', text: hints.addLogsFirst, rawPrompt: true };
        return { available: true, mode: 'hold', text: prompts.strikeMatch, rawPrompt: true, holdDurationSec: 1.0 };
      }
      return { available: false, mode: 'hint', text: hints.lightStoveFirst, rawPrompt: true };
    }

    // STEP 2: FILL THE POT
    if (s.step === 2) {
      if (station === 'waterBucket') {
        if (!s.iceCracked) return { available: true, mode: 'tap', text: prompts.crackIce, rawPrompt: false };
        return { available: true, mode: 'hold', text: prompts.fillPot, rawPrompt: true, holdDurationSec: 1.6 };
      }
      if (station === 'soupPot') {
        if (!s.iceCracked) return { available: false, mode: 'hint', text: hints.crackIceFirst, rawPrompt: true };
        return { available: true, mode: 'hold', text: prompts.fillPot, rawPrompt: true, holdDurationSec: 1.6 };
      }
      return { available: false, mode: 'hint', text: hints.fillPotFirst, rawPrompt: true };
    }

    // STEP 3: WASH AND CHOP (free order, 6 taps each)
    if (s.step === 3) {
      if (station === 'prepCounter') {
        const nextId = this.getNextUnchopped();
        if (nextId) {
          const taps = s.chopCounts[nextId];
          return {
            available: true,
            mode: 'tap',
            text: prompts.chopItem.replace('{name}', names[nextId]).replace('{taps}', String(taps)),
            rawPrompt: false
          };
        }
      }
      return { available: false, mode: 'hint', text: hints.chopFirst, rawPrompt: true };
    }

    // STEP 4: CRUSH THYME (4 taps)
    if (s.step === 4) {
      if (station === 'mortar') {
        return {
          available: true,
          mode: 'tap',
          text: prompts.crushThyme.replace('{taps}', String(s.thymeCrushes)),
          rawPrompt: false
        };
      }
      return { available: false, mode: 'hint', text: hints.crushThymeFirst, rawPrompt: true };
    }

    // STEP 5: ADD PREPARED BOWLS TO THE POT (free order)
    if (s.step === 5) {
      if (station === 'soupPot' || station === 'firebox') {
        const nextBowl = this.getNextUnaddedBowl();
        if (nextBowl) {
          return {
            available: true,
            mode: 'tap',
            text: prompts.addBowl.replace('{name}', names[nextBowl]).replace('{done}', String(s.addedBowls.length)),
            rawPrompt: false
          };
        }
      }
      return { available: false, mode: 'hint', text: hints.addBowlsFirst, rawPrompt: true };
    }

    // STEP 6: STIR (~4s hold E)
    if (s.step === 6) {
      if (station === 'soupPot') {
        return { available: true, mode: 'hold', text: prompts.stirPot, rawPrompt: true, holdDurationSec: 4.0 };
      }
      return { available: false, mode: 'hint', text: hints.stirFirst, rawPrompt: true };
    }

    // STEP 7: SIMMER CUTSCENE
    if (s.step === 7) {
      if (station === 'soupPot') {
        return { available: true, mode: 'tap', text: prompts.startSimmer, rawPrompt: false };
      }
      return { available: false, mode: 'hint', text: hints.simmerFirst, rawPrompt: true };
    }

    // STEP 8: THE MISSING JOY (taste -> memory cutscene -> taste again)
    if (s.step === 8) {
      if (station === 'soupPot') {
        if (!s.memoryDone) return { available: true, mode: 'tap', text: prompts.tasteFirst, rawPrompt: false };
        return { available: true, mode: 'tap', text: prompts.tasteAgain, rawPrompt: false };
      }
      return { available: false, mode: 'hint', text: hints.tasteFirst, rawPrompt: true };
    }

    // STEP 9: SERVE (fill bowl on tray, then pick up)
    if (s.step === 9) {
      if (station === 'soupPot' && !s.bowlFilled) {
        return { available: true, mode: 'tap', text: prompts.fillBowl, rawPrompt: false };
      }
      if (station === 'servingTray') {
        if (!s.bowlFilled) return { available: true, mode: 'tap', text: prompts.fillBowl, rawPrompt: false };
        return { available: true, mode: 'tap', text: prompts.pickupSoup, rawPrompt: false };
      }
      return { available: false, mode: 'hint', text: hints.serveAtTray, rawPrompt: true };
    }

    return { available: false, mode: 'hint', text: hints.alreadyDone, rawPrompt: true };
  }

  /** Handles tap-E interactions with strict double-press protection (can bypass debounce in automated tests). */
  performTap(station: KitchenStationId, f: StoryFlags = flags, bypassDebounce = false): CookingActionOutcome {
    const now = performance.now();
    if (!bypassDebounce && now - this.lastTapMs < 110) {
      return { changed: false };
    }
    this.lastTapMs = now;

    const info = this.getStationPrompt(station, f);
    if (!info.available || info.mode !== 'tap') {
      return { changed: false, hint: info.mode === 'hint' ? info.text : undefined };
    }

    const s = this.state;

    // Step 1 taps
    if (s.step === 1) {
      if (station === 'firebox' && !s.fireboxOpen) {
        s.fireboxOpen = true;
        return { changed: true, sfx: 'doorCreak' };
      }
      if (station === 'woodBox' && s.fireboxOpen && !s.kindlingPlaced) {
        s.kindlingPlaced = true;
        return { changed: true, sfx: 'woodPlace' };
      }
      if (station === 'woodBox' && s.kindlingPlaced && s.logsPlaced < 2) {
        s.logsPlaced++;
        return { changed: true, sfx: 'woodPlace' };
      }
      return { changed: false };
    }

    // Step 2 tap: crack ice
    if (s.step === 2 && station === 'waterBucket' && !s.iceCracked) {
      s.iceCracked = true;
      return { changed: true, sfx: 'iceCrack' };
    }

    // Step 3 taps: wash & chop 4 ingredients (6 taps each)
    if (s.step === 3 && station === 'prepCounter') {
      const nextId = this.getNextUnchopped();
      if (!nextId) return { changed: false };
      s.chopCounts[nextId] = Math.min(CHOP_TAPS_REQUIRED, s.chopCounts[nextId] + 1);
      if (!this.getNextUnchopped()) {
        s.step = 4;
        return {
          changed: true,
          sfx: 'knifeChop',
          triggerKnifeAnim: true,
          stepCompleted: 3,
          thought: cookSoupJson.stepThoughts['3']
        };
      }
      return { changed: true, sfx: 'knifeChop', triggerKnifeAnim: true };
    }

    // Step 4 taps: crush winter thyme (4 taps)
    if (s.step === 4 && station === 'mortar') {
      s.thymeCrushes = Math.min(THYME_CRUSHES_REQUIRED, s.thymeCrushes + 1);
      if (s.thymeCrushes >= THYME_CRUSHES_REQUIRED) {
        s.step = 5;
        return {
          changed: true,
          sfx: 'pestleCrush',
          triggerHerbPuff: true,
          stepCompleted: 4,
          thought: cookSoupJson.stepThoughts['4']
        };
      }
      return { changed: true, sfx: 'pestleCrush', triggerHerbPuff: true };
    }

    // Step 5 taps: add 5 prepared bowls to the pot (free order)
    if (s.step === 5 && (station === 'soupPot' || station === 'firebox')) {
      const nextBowl = this.getNextUnaddedBowl();
      if (!nextBowl) return { changed: false };
      s.addedBowls.push(nextBowl);
      if (s.addedBowls.length >= ADD_BOWLS.length) {
        s.step = 6;
        return {
          changed: true,
          sfx: 'potSplash',
          stepCompleted: 5,
          thought: cookSoupJson.stepThoughts['5'],
          rashiaBark: 'afterAddPot'
        };
      }
      return { changed: true, sfx: 'potSplash' };
    }

    // Step 7 tap: launch simmer cutscene
    if (s.step === 7 && station === 'soupPot') {
      return { changed: true, triggerSimmerCutscene: true };
    }

    // Step 8 taps: taste empty -> launch memory cutscene -> taste again!
    if (s.step === 8 && station === 'soupPot') {
      if (!s.memoryDone) {
        s.tastedEmpty = true;
        return { changed: true, triggerMemoryCutscene: true };
      }
      s.soupHasJoy = true;
      s.step = 9;
      return {
        changed: true,
        sfx: 'receivedChime',
        stepCompleted: 8,
        thought: cookSoupJson.stepThoughts['8'],
        rashiaBark: 'afterJoy'
      };
    }

    // Step 9 taps: fill bowl -> pick up bowl!
    if (s.step === 9 && (station === 'soupPot' || station === 'servingTray')) {
      if (!s.bowlFilled) {
        s.bowlFilled = true;
        return { changed: true, sfx: 'bowlClink' };
      }
      s.carryingSoup = true;
      s.step = 10;
      return {
        changed: true,
        sfx: 'receivedChime',
        stepCompleted: 9,
        thought: cookSoupJson.stepThoughts['9'],
        pickedUpSoup: true
      };
    }

    return { changed: false };
  }

  /** Completes a Hold-E station action cleanly (Step 1 match, Step 2 water ladle, Step 6 stir). */
  completeHold(station: KitchenStationId): CookingActionOutcome {
    const s = this.state;

    if (s.step === 1 && (station === 'matches' || station === 'firebox') && s.fireboxOpen && s.kindlingPlaced && s.logsPlaced >= 2) {
      s.stoveLit = true;
      s.step = 2;
      return {
        changed: true,
        sfx: 'matchStrike',
        triggerSparkPuff: true,
        stepCompleted: 1,
        thought: cookSoupJson.stepThoughts['1'],
        rashiaBark: 'afterStoveLit'
      };
    }

    if (s.step === 2 && (station === 'waterBucket' || station === 'soupPot') && s.iceCracked) {
      s.waterLevel = 1;
      s.step = 3;
      return {
        changed: true,
        sfx: 'waterPour',
        stepCompleted: 2,
        thought: cookSoupJson.stepThoughts['2']
      };
    }

    if (s.step === 6 && station === 'soupPot') {
      s.stirProgress = 1;
      s.step = 7;
      return {
        changed: true,
        sfx: 'bowlClink',
        stepCompleted: 6,
        thought: cookSoupJson.stepThoughts['6']
      };
    }

    return { changed: false };
  }

  completeSimmerCutscene(): CookingActionOutcome {
    if (this.state.step !== 7) return { changed: false };
    this.state.simmerDone = true;
    this.state.step = 8;
    return {
      changed: true,
      stepCompleted: 7,
      thought: cookSoupJson.stepThoughts['7']
    };
  }

  completeMemoryCutscene(): void {
    this.state.tastedEmpty = true;
    this.state.memoryDone = true;
    this.state.soupHasJoy = true;
  }

  /** Completes the currently active cooking step in one call (F3 debug shortcut). */
  completeCurrentStep(f: StoryFlags = flags): CookingActionOutcome {
    const s = this.state.step;
    if (s === 0) {
      this.markIntroPlayed();
      return { changed: true };
    }
    if (s === 1) {
      this.state.fireboxOpen = true;
      this.state.kindlingPlaced = true;
      this.state.logsPlaced = 2;
      return this.completeHold('matches');
    }
    if (s === 2) {
      this.state.iceCracked = true;
      return this.completeHold('waterBucket');
    }
    if (s === 3) {
      for (const id of CHOP_INGREDIENTS) this.state.chopCounts[id] = CHOP_TAPS_REQUIRED;
      this.state.step = 4;
      return { changed: true, stepCompleted: 3, thought: cookSoupJson.stepThoughts['3'] };
    }
    if (s === 4) {
      this.state.thymeCrushes = THYME_CRUSHES_REQUIRED;
      this.state.step = 5;
      return { changed: true, stepCompleted: 4, thought: cookSoupJson.stepThoughts['4'] };
    }
    if (s === 5) {
      this.state.addedBowls = [...ADD_BOWLS];
      this.state.step = 6;
      return { changed: true, stepCompleted: 5, thought: cookSoupJson.stepThoughts['5'], rashiaBark: 'afterAddPot' };
    }
    if (s === 6) {
      return this.completeHold('soupPot');
    }
    if (s === 7) {
      return this.completeSimmerCutscene();
    }
    if (s === 8) {
      this.completeMemoryCutscene();
      return this.performTap('soupPot', f, true);
    }
    if (s === 9) {
      this.state.bowlFilled = true;
      return this.performTap('servingTray', f, true);
    }
    return { changed: false };
  }
}

