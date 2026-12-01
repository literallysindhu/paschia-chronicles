export interface StoryFlags {
  seenNarration: boolean;
  seenCottageEvilIntro: boolean;
  metSindhu: boolean;
  hasIngredients: boolean;
  sawMarketScene: boolean;
  ingredientsDelivered: boolean;
  starTaken: boolean;
  sindhuFaded: boolean;
  phaseOneComplete: boolean;
  // Phase 2 - "A Bowl for Rashia" quest flags (included in SaveManager)
  rashiaMet: boolean;
  storyConveyed: boolean;
  soupOffered: boolean;
  hasRecipeBook: boolean;
  // Phase 2 - "Ingredients from the Wood" forest gathering flags (persisted in SaveManager)
  hasThyme: boolean;
  hasCarrots: boolean;
  hasLeeks: boolean;
  hasPotatoes: boolean;
  hasMushrooms: boolean;
  // Phase 2 - "Cook the Soup" quest flags
  soupHasJoy: boolean;
  soupServed: boolean;
  soupDelivered: boolean;
  rashiaWishFallen: boolean;
}

export type ForestIngredientFlagKey =
  | 'hasThyme'
  | 'hasCarrots'
  | 'hasLeeks'
  | 'hasPotatoes'
  | 'hasMushrooms';

export const FOREST_INGREDIENT_FLAG_KEYS: readonly ForestIngredientFlagKey[] = [
  'hasThyme',
  'hasCarrots',
  'hasLeeks',
  'hasPotatoes',
  'hasMushrooms'
] as const;

/** Derived count of gathered forest soup ingredients (0..5). */
export function getGatheredIngredientCount(f: StoryFlags = flags): number {
  let count = 0;
  for (const key of FOREST_INGREDIENT_FLAG_KEYS) {
    if (f[key]) count++;
  }
  return count;
}

/** Derived check: true only when all 5 forest ingredients have been collected. */
export function allIngredientsGathered(f: StoryFlags = flags): boolean {
  return getGatheredIngredientCount(f) >= FOREST_INGREDIENT_FLAG_KEYS.length;
}

export interface InventoryItem {
  id: string;
  name: string;
  icon: string;
  description: string;
}

export interface HiddenNoteState {
  created: boolean;
  text: string;
  underMugIndex: number;
  /** Phase 1: strictly not visible and not interactable. */
  visible: boolean;
  interactable: boolean;
}

export interface PhaseTwoState {
  active: boolean;
  metMurph: boolean;
  talkedTownsfolk: string[];
  wonderedAboutMurph: boolean;
  enteredRashiaHouse: boolean;
  rashiaIntroPlayed: boolean;
  discoveredWishes: string[];
  exposureAttempts: number;
  collectedSpots: string[];
  forestCompletionPlayed: boolean;
  /** True once the player has cracked the Pinewhistle Wood icicle and seen the underwater reflection. */
  icicleReflectionSeen: boolean;
  /** Scene state (not a story flag): true once Murph has settled at Rashia's bedside during cooking. */
  murphAtBedside: boolean;
}

export const flags: StoryFlags = {
  seenNarration: false,
  seenCottageEvilIntro: false,
  metSindhu: false,
  hasIngredients: false,
  sawMarketScene: false,
  ingredientsDelivered: false,
  starTaken: false,
  sindhuFaded: false,
  phaseOneComplete: false,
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
};

export const inventory: InventoryItem[] = [];

export function addInventoryItem(item: InventoryItem) {
  if (!inventory.some(i => i.id === item.id)) {
    inventory.push({ ...item });
  }
}

export function hasInventoryItem(id: string): boolean {
  return inventory.some(i => i.id === id);
}

// TODO(ending-phase): Reveal and allow interacting with this hidden note under the mug during the ending sequence.
export const hiddenNote: HiddenNoteState = {
  created: false,
  text: 'For the Grinch',
  underMugIndex: 0,
  visible: false,
  interactable: false
};

export const phaseTwoState: PhaseTwoState = {
  active: false,
  metMurph: false,
  talkedTownsfolk: [],
  wonderedAboutMurph: false,
  enteredRashiaHouse: false,
  rashiaIntroPlayed: false,
  discoveredWishes: [],
  exposureAttempts: 0,
  collectedSpots: [],
  forestCompletionPlayed: false,
  icicleReflectionSeen: false,
  murphAtBedside: false
};

export const resetFlags = () => {
  Object.assign(flags, {
    seenNarration: false,
    seenCottageEvilIntro: false,
    metSindhu: false,
    hasIngredients: false,
    sawMarketScene: false,
    ingredientsDelivered: false,
    starTaken: false,
    sindhuFaded: false,
    phaseOneComplete: false,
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
  });
  inventory.length = 0;
  Object.assign(hiddenNote, {
    created: false,
    text: 'For the Grinch',
    underMugIndex: 0,
    visible: false,
    interactable: false
  });
  phaseTwoState.active = false;
  phaseTwoState.metMurph = false;
  phaseTwoState.talkedTownsfolk = [];
  phaseTwoState.wonderedAboutMurph = false;
  phaseTwoState.enteredRashiaHouse = false;
  phaseTwoState.rashiaIntroPlayed = false;
  phaseTwoState.discoveredWishes = [];
  phaseTwoState.exposureAttempts = 0;
  phaseTwoState.collectedSpots = [];
  phaseTwoState.forestCompletionPlayed = false;
  phaseTwoState.icicleReflectionSeen = false;
  phaseTwoState.murphAtBedside = false;
};
