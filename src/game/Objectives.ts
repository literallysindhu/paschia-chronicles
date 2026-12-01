import * as THREE from 'three';
import { allIngredientsGathered, getGatheredIngredientCount, PhaseTwoState, StoryFlags } from '../data/flags';
import rashiaSoupJson from '../data/quests/rashiaSoup.json';
import forestQuestJson from '../data/quests/forestIngredients.json';
import cookSoupJson from '../data/quests/cookSoup.json';

export type ObjectiveId =
  | 'cottage'
  | 'buy-ingredients'
  | 'deliver-ingredients'
  | 'none-before-theft'
  | 'go-kitchen'
  | 'complete'
  | 'p2-talk-townsfolk'
  | 'p2-go-rashia'
  | 'p2-inside-rashia'
  | 'p2-tell-shopkeeper'
  | 'p2-gather-ingredients'
  | 'p2-cook-soup'
  | 'p2-take-soup-rashia'
  | 'p2-wish-falling';

export type ObjectiveTarget =
  | 'cottage-door'
  | 'sindhu'
  | 'market'
  | 'kitchen'
  | 'hero-tree'
  | 'next-townsfolk'
  | 'rashia-door'
  | 'rashia-npc'
  | 'rashia-exit'
  | 'forest-arch'
  | 'nearest-ingredient'
  | 'rashia-kitchen-station';

export interface Objective {
  id: ObjectiveId;
  text: string;
  target?: ObjectiveTarget;
  hidden?: boolean;
  questTracker?: string;
}

export interface ObjectiveSnapshot {
  objective: Objective;
  changed: boolean;
  hint?: string;
}

export interface ObjectiveTargets {
  cottageDoor: THREE.Vector3;
  sindhu: THREE.Vector3;
  market: THREE.Vector3;
  kitchen: THREE.Vector3;
  heroTree: THREE.Vector3;
  nextTownsfolk?: THREE.Vector3;
  rashiaDoor?: THREE.Vector3;
  rashiaNpc?: THREE.Vector3;
  rashiaExit?: THREE.Vector3;
  forestArch?: THREE.Vector3;
  nearestIngredient?: THREE.Vector3;
  rashiaKitchenStation?: THREE.Vector3;
}

const objectives: Record<ObjectiveId, Objective> = {
  cottage: { id: 'cottage', text: 'Follow the trail to the cottage', target: 'cottage-door' },
  'buy-ingredients': { id: 'buy-ingredients', text: 'Buy hot chocolate ingredients at the market', target: 'market' },
  'deliver-ingredients': { id: 'deliver-ingredients', text: 'Bring the ingredients to Elfie', target: 'sindhu' },
  'none-before-theft': { id: 'none-before-theft', text: '', hidden: true },
  'go-kitchen': { id: 'go-kitchen', text: 'Go to the kitchen', target: 'kitchen' },
  complete: { id: 'complete', text: '', hidden: true },
  'p2-talk-townsfolk': { id: 'p2-talk-townsfolk', text: 'Talk to all the townsfolk of Paschia (0 / 8)', target: 'next-townsfolk' },
  'p2-go-rashia': { id: 'p2-go-rashia', text: rashiaSoupJson.objectives.findHouse, target: 'rashia-door' },
  'p2-inside-rashia': { id: 'p2-inside-rashia', text: rashiaSoupJson.objectives.findHouse, target: 'rashia-npc' },
  'p2-tell-shopkeeper': {
    id: 'p2-tell-shopkeeper',
    text: rashiaSoupJson.objectives.tellShopkeeper,
    target: 'market',
    questTracker: rashiaSoupJson.questTitle
  },
  'p2-gather-ingredients': {
    id: 'p2-gather-ingredients',
    text: `${forestQuestJson.objectives.gatherPrefix} (0/5)`,
    target: 'forest-arch',
    questTracker: forestQuestJson.questTitle
  },
  'p2-cook-soup': {
    id: 'p2-cook-soup',
    text: cookSoupJson.objectives.goToKitchen,
    target: 'rashia-door',
    questTracker: cookSoupJson.questTitle
  },
  'p2-take-soup-rashia': {
    id: 'p2-take-soup-rashia',
    text: cookSoupJson.objectives.takeToRashia,
    target: 'rashia-npc',
    questTracker: rashiaSoupJson.questTitle
  },
  'p2-wish-falling': {
    id: 'p2-wish-falling',
    text: 'Something is falling from the Hero Tree...',
    target: 'cottage-door',
    questTracker: rashiaSoupJson.questTitle
  }
};

export class ObjectiveManager {
  private currentId?: ObjectiveId;
  private lastGatherCount = -1;
  private lastCookingStep = -1;
  private idleAtTree = 0;
  private lastPosition?: THREE.Vector3;
  readonly futureWishQuestHooks = [
    'wish-carol',
    'wish-arthur',
    'wish-mayor',
    'wish-child',
    'wish-sindhu'
  ] as const;

  reset() {
    this.currentId = undefined;
    this.lastGatherCount = -1;
    this.lastCookingStep = -1;
    this.idleAtTree = 0;
    this.lastPosition = undefined;
  }

  /** Strictly derives the current Phase 1 or Phase 2 objective from story flags. */
  deriveId(flags: StoryFlags, phaseTwo?: PhaseTwoState, totalTownsfolk = 8): ObjectiveId {
    if (phaseTwo?.active) {
      if (flags.soupDelivered) return 'p2-wish-falling';
      if (flags.soupServed) return 'p2-take-soup-rashia';
      if (flags.hasRecipeBook && allIngredientsGathered(flags)) return 'p2-cook-soup';
      if (flags.hasRecipeBook || flags.soupOffered) return 'p2-gather-ingredients';
      if (flags.rashiaMet && !flags.storyConveyed) return 'p2-tell-shopkeeper';
      if (phaseTwo.enteredRashiaHouse) return 'p2-inside-rashia';
      if (phaseTwo.wonderedAboutMurph || phaseTwo.talkedTownsfolk.length >= totalTownsfolk) return 'p2-go-rashia';
      return 'p2-talk-townsfolk';
    }
    if (flags.sindhuFaded || flags.phaseOneComplete) return 'complete';
    if (flags.starTaken) return 'go-kitchen';
    if (flags.ingredientsDelivered) return 'none-before-theft';
    if (flags.hasIngredients && flags.sawMarketScene) return 'deliver-ingredients';
    if (flags.metSindhu) return 'buy-ingredients';
    return 'cottage';
  }

  update(
    flags: StoryFlags,
    position: THREE.Vector3,
    targets: ObjectiveTargets,
    dt: number,
    inCottage = false,
    phaseTwo?: PhaseTwoState,
    totalTownsfolk = 8,
    inRashiaHouse = false,
    cookingStep = 0,
    cookingLabel?: string
  ): ObjectiveSnapshot {
    const id = this.deriveId(flags, phaseTwo, totalTownsfolk);
    const gatherCount = getGatheredIngredientCount(flags);
    const changed =
      id !== this.currentId ||
      (id === 'p2-gather-ingredients' && gatherCount !== this.lastGatherCount) ||
      (id === 'p2-cook-soup' && cookingStep !== this.lastCookingStep);
    this.currentId = id;
    this.lastGatherCount = gatherCount;
    this.lastCookingStep = cookingStep;

    let hint: string | undefined;
    if (id === 'none-before-theft' && inCottage && position.distanceTo(targets.heroTree) < 4.5) {
      if (!this.lastPosition || this.lastPosition.distanceTo(position) < 0.045) this.idleAtTree += dt;
      else this.idleAtTree = 0;
      if (this.idleAtTree >= 20) hint = 'Something shines atop the tree...';
    } else {
      this.idleAtTree = 0;
    }
    this.lastPosition = position.clone();

    const base = objectives[id];
    let objective: Objective =
      id === 'cottage' && inCottage
        ? { ...base, target: 'sindhu' }
        : id === 'deliver-ingredients' && !inCottage
          ? { ...base, target: 'cottage-door' }
          : base;

    if (id === 'p2-talk-townsfolk' && phaseTwo) {
      const talked = phaseTwo.talkedTownsfolk.length;
      objective = {
        ...base,
        text: `Talk to all the townsfolk of Paschia (${talked} / ${totalTownsfolk})`,
        target: inCottage ? 'cottage-door' : 'next-townsfolk'
      };
    } else if (id === 'p2-inside-rashia') {
      objective = {
        ...base,
        target: inRashiaHouse ? 'rashia-npc' : 'rashia-door'
      };
    } else if (id === 'p2-tell-shopkeeper') {
      objective = {
        ...base,
        target: inRashiaHouse ? 'rashia-exit' : 'market'
      };
    } else if (id === 'p2-gather-ingredients') {
      const inForest = !inCottage && !inRashiaHouse && position.z > 87;
      const target: ObjectiveTarget | undefined = inRashiaHouse
        ? 'rashia-exit'
        : inCottage
          ? 'cottage-door'
          : inForest
            ? forestQuestJson.config.showWaypointToNearest
              ? 'nearest-ingredient'
              : undefined
            : 'forest-arch';
      objective = {
        ...base,
        text: `${forestQuestJson.objectives.gatherPrefix} (${gatherCount}/5)`,
        target
      };
    } else if (id === 'p2-cook-soup') {
      const target: ObjectiveTarget | undefined = inRashiaHouse
        ? 'rashia-kitchen-station'
        : inCottage
          ? 'cottage-door'
          : 'rashia-door';
      const stepText =
        inRashiaHouse && cookingStep >= 1 && cookingStep <= 9 && cookingLabel
          ? `Step ${cookingStep} of 9: ${cookingLabel}`
          : cookSoupJson.objectives.goToKitchen;
      objective = {
        ...base,
        text: stepText,
        target
      };
    } else if (id === 'p2-take-soup-rashia') {
      objective = {
        ...base,
        text: cookSoupJson.objectives.takeToRashia,
        target: inRashiaHouse ? 'rashia-npc' : 'rashia-door'
      };
    } else if (id === 'p2-wish-falling') {
      objective = {
        ...base,
        text: cookSoupJson.deliveryBeat.nextObjective,
        target: inCottage ? 'hero-tree' : inRashiaHouse ? 'rashia-exit' : 'cottage-door'
      };
    }

    return { objective, changed, hint };
  }
}
