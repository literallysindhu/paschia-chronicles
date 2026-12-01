export type SoupTintState = 'cold' | 'warm' | 'broth' | 'golden';

export interface WaterState {
  bucketIceCracked: boolean;
  /** Remaining ladles in the wooden bucket (0..6). Refillable anytime at the water barrel. */
  bucketLevel: number;
  /** Whether the player is currently holding a full ladle of water ready to pour into the pot. */
  ladleFull: boolean;
  /** Water ladles poured into the deep stockpot (0..5; fill line is at 4). */
  potWater: number;
  /** Smoothed visual heat level inside the stockpot (0..1). */
  potHeat: number;
  /** Deterministic visual soup tint driven by cooking step. */
  soupTint: SoupTintState;
}

export const WATER_FILL_LINE = 4;
export const WATER_MAX_POT = 5;
export const WATER_MAX_BUCKET = 6;

export function createDefaultWaterState(): WaterState {
  return {
    bucketIceCracked: false,
    bucketLevel: WATER_MAX_BUCKET,
    ladleFull: false,
    potWater: 0,
    potHeat: 0,
    soupTint: 'cold'
  };
}

export interface WaterActionResult {
  changed: boolean;
  message?: string;
  sfx?: 'iceCrack' | 'scoop' | 'pour' | 'splash';
  reachedFillLine?: boolean;
}

/**
 * Self-contained, clamped, save-persistent water & heat visual system for Rashia's Kitchen.
 * Works alongside CookingManager without modifying step order or StoryFlags.
 */
export class WaterSystem {
  state: WaterState = createDefaultWaterState();

  reset() {
    this.state = createDefaultWaterState();
  }

  cloneState(): WaterState {
    return { ...this.state };
  }

  /** Restores saved water state and clamps every numeric field so nothing can overflow or go negative. */
  loadAndClamp(raw?: Partial<WaterState>, cookingStep = 0, stoveLit = false): void {
    const def = createDefaultWaterState();
    const s: WaterState = {
      bucketIceCracked: Boolean(raw?.bucketIceCracked) || cookingStep >= 3,
      bucketLevel: Math.max(0, Math.min(WATER_MAX_BUCKET, Math.round(Number(raw?.bucketLevel ?? def.bucketLevel) || 0))),
      ladleFull: Boolean(raw?.ladleFull),
      potWater: Math.max(0, Math.min(WATER_MAX_POT, Math.round(Number(raw?.potWater ?? 0) || 0))),
      potHeat: Math.max(0, Math.min(1, Number(raw?.potHeat ?? 0) || 0)),
      soupTint: raw?.soupTint ?? 'cold'
    };
    if (cookingStep >= 3 && s.potWater < WATER_FILL_LINE) {
      s.potWater = WATER_FILL_LINE;
      s.bucketIceCracked = true;
      s.ladleFull = false;
    }
    if (cookingStep >= 9) s.soupTint = 'golden';
    else if (cookingStep >= 6) s.soupTint = 'broth';
    else if (stoveLit && s.potWater > 0) s.soupTint = 'warm';
    else s.soupTint = 'cold';
    this.state = s;
  }

  /** Aligns water state when jumping via F3 debug / dev tool step jumper. */
  syncForDebugStep(step: number, stoveLit: boolean, soupHasJoy: boolean) {
    if (step <= 1) {
      this.reset();
      return;
    }
    if (step === 2) {
      this.state = {
        bucketIceCracked: false,
        bucketLevel: WATER_MAX_BUCKET,
        ladleFull: false,
        potWater: 0,
        potHeat: 0.12,
        soupTint: 'cold'
      };
      return;
    }
    this.state.bucketIceCracked = true;
    this.state.ladleFull = false;
    this.state.potWater = Math.max(WATER_FILL_LINE, this.state.potWater);
    this.state.potHeat = step >= 7 ? 1.0 : step >= 5 ? 0.65 : stoveLit ? 0.35 : 0;
    this.state.soupTint = soupHasJoy ? 'golden' : step >= 6 ? 'broth' : 'warm';
  }

  /** Step 2a: Tap E on the wooden bucket to crack the surface ice skin. */
  crackIce(): WaterActionResult {
    if (this.state.bucketIceCracked) {
      return { changed: false, message: 'The ice is already broken.' };
    }
    this.state.bucketIceCracked = true;
    return { changed: true, sfx: 'iceCrack' };
  }

  /** Step 2b: Hold E on the wooden bucket to scoop one full ladle of cold water. */
  scoopFromBucket(): WaterActionResult {
    if (!this.state.bucketIceCracked) {
      return { changed: false, message: 'Crack the ice on the water bucket first.' };
    }
    if (this.state.ladleFull) {
      return { changed: false, message: 'Your ladle is already full. Pour it into the red soup pot.' };
    }
    if (this.state.potWater >= WATER_MAX_POT) {
      return { changed: false, message: "That's plenty." };
    }
    if (this.state.bucketLevel <= 0) {
      return { changed: false, message: 'The bucket is empty. Hold E at the water barrel beside it to refill.' };
    }
    this.state.bucketLevel = Math.max(0, this.state.bucketLevel - 1);
    this.state.ladleFull = true;
    return { changed: true, sfx: 'scoop' };
  }

  /** Refill source: Hold E on the lidded water barrel beside the bucket so it can never run dry. */
  refillBucketFromBarrel(): WaterActionResult {
    if (this.state.bucketLevel >= WATER_MAX_BUCKET) {
      return { changed: false, message: 'The water bucket is already full.' };
    }
    this.state.bucketLevel = WATER_MAX_BUCKET;
    return { changed: true, sfx: 'pour', message: 'Refilled the water bucket.' };
  }

  /** Step 2c: Tap E at the red stockpot to pour the full ladle into the pot (fill line = 4, cap = 5). */
  pourIntoPot(): WaterActionResult {
    if (!this.state.ladleFull) {
      return { changed: false, message: 'Scoop water from the bucket first.' };
    }
    this.state.ladleFull = false;
    if (this.state.potWater >= WATER_MAX_POT) {
      return { changed: false, message: "That's plenty." };
    }
    const prev = this.state.potWater;
    this.state.potWater = Math.min(WATER_MAX_POT, prev + 1);
    const reachedFillLine = prev < WATER_FILL_LINE && this.state.potWater >= WATER_FILL_LINE;
    const extraMsg = this.state.potWater >= WATER_MAX_POT ? "That's plenty." : undefined;
    return {
      changed: true,
      sfx: 'splash',
      reachedFillLine,
      message: extraMsg
    };
  }

  /** Smoothly advances visual potHeat & deterministic soupTint every frame (zero allocations). */
  updateHeat(dt: number, stoveLit: boolean, cookingStep: number, addedBowlsCount: number, soupHasJoy: boolean) {
    let targetHeat = 0;
    if (stoveLit && this.state.potWater > 0) {
      if (cookingStep >= 7) targetHeat = 1.0;
      else if (cookingStep >= 6) targetHeat = 0.78;
      else if (addedBowlsCount > 0) targetHeat = 0.45 + (addedBowlsCount / 5) * 0.25;
      else targetHeat = 0.34;
    }
    this.state.potHeat += (targetHeat - this.state.potHeat) * Math.min(1, dt * 1.4);
    this.state.potHeat = Math.max(0, Math.min(1, this.state.potHeat));

    if (soupHasJoy) this.state.soupTint = 'golden';
    else if (addedBowlsCount > 0 || cookingStep >= 6) this.state.soupTint = 'broth';
    else if (stoveLit && this.state.potHeat > 0.2) this.state.soupTint = 'warm';
    else this.state.soupTint = 'cold';
  }
}

