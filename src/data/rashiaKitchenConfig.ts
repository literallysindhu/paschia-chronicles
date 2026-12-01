import * as THREE from 'three';

/**
 * Tunable visual & readability parameters for Rashia's Kitchen.
 * Adjust these directly to fine-tune interior bloom, soft cream outline, and icon pip scale.
 */
export const KITCHEN_VISUAL_CONFIG = {
  /** Soft cream outline opacity (low intensity, zero bloom). */
  outlineIntensity: 0.22,
  /** Gentle breathing pulse amplitude (10-15% max). */
  outlinePulseAmp: 0.12,
  /** Active-step outline only shows within this distance (meters). */
  outlineMaxDistance: 6.0,
  /** Interior UnrealBloomPass strength (~50% lower than outdoor 0.42). */
  bloomStrength: 0.18,
  /** High interior bloom threshold so only true light sources & joy soup bloom. */
  bloomThreshold: 1.08,
  /** Tighter interior bloom radius to prevent wall/prop washout. */
  bloomRadius: 0.36,
  /** Balanced interior tone-mapping exposure. */
  interiorExposure: 1.04,
  /** Single active-station icon pip scale (compact & unobtrusive). */
  pipScale: 0.28,
  /** Semi-transparent active-station icon pip opacity. */
  pipOpacity: 0.68,
  /** Icon pip hides smoothly once player is closer than this distance (meters). */
  pipHideDistance: 2.0
};

/** Stove origin in kitchen-local space (stove faces West with rotation.y = -PI/2). */
export const STOVE_LOCAL_ORIGIN = { x: 1.62, y: 0.08, z: 5.52 } as const;

/**
 * Single source of truth for the front-left burner plate center in kitchen-local space.
 * Stove plate sits at stove-local [-0.10, 0.90, +0.16] with cylinder height 0.028 (top = 0.914).
 * Under rotation.y = -PI/2: localX = stX - pz = 1.46, localY = 0.08 + 0.914 = 0.994, localZ = stZ + px = 5.42.
 */
export const STOVE_BURNER_CENTER_LOCAL = {
  x: STOVE_LOCAL_ORIGIN.x - 0.16,
  y: STOVE_LOCAL_ORIGIN.y + 0.9 + 0.014,
  z: STOVE_LOCAL_ORIGIN.z - 0.1
} as const;

export type KitchenBookmarkId = 'archway' | 'stove' | 'prep' | 'pantry' | 'table' | 'bedside';

export interface KitchenCameraBookmark {
  id: KitchenBookmarkId;
  label: string;
  position: THREE.Vector3;
  lookAt: THREE.Vector3;
}

export interface RashiaKitchenAnchors {
  origin: THREE.Vector3;
  // Kitchen wing spans local x in [-2.2, +2.2] (4.4m), z in [+3.0, +8.0] (5.0m), height 2.95m
  width: number;
  depth: number;
  height: number;
  archwayCenter: THREE.Vector3;
  kitchenZoneCenter: THREE.Vector3;
  kitchenZoneSize: THREE.Vector3;
  // Workflow triangle & clear walking lane (all stations >= 0.9m clearance, center lane >= 1.5m wide)
  walkingLaneCenter: THREE.Vector3;
  walkingLaneSize: THREE.Vector3;
  stationClearanceRadius: number;
  // Functional stations & fixed visible tool homes (~1.3x game-readable scale)
  stove: THREE.Vector3;
  pot: THREE.Vector3;
  spoonRail: THREE.Vector3;
  ladleRail: THREE.Vector3;
  stoveSpoonRest: THREE.Vector3;
  utensilCrock: THREE.Vector3;
  woodBox: THREE.Vector3;
  matches: THREE.Vector3;
  waterBucket: THREE.Vector3;
  waterBarrel: THREE.Vector3;
  potLidRest: THREE.Vector3;
  prepCounter: THREE.Vector3;
  rawBowl: THREE.Vector3;
  choppedBowl: THREE.Vector3;
  mortar: THREE.Vector3;
  pantryShelf: THREE.Vector3;
  table: THREE.Vector3;
  tray: THREE.Vector3;
  basketSpot: THREE.Vector3;
  backDoor: THREE.Vector3;
  // Murph bedside companion anchor (right beside Rashia's bed, visible through archway from the stove)
  murphBedsideSpot: THREE.Vector3;
  murphBedsideLookAt: THREE.Vector3;
  murphStoveSpot: THREE.Vector3;
  // F3 / Dev Tool visual inspection camera bookmarks
  cameraBookmarks: Record<KitchenBookmarkId, KitchenCameraBookmark>;
  isInsideKitchenZone(pos: THREE.Vector3): boolean;
  sampleFloorHeight(pos: THREE.Vector3): number;
}

/**
 * Data-driven spatial layout for Rashia's open 4.4m x 5.0m kitchen wing.
 * Every tool has a fixed, plain-sight home with strong contrast against its background:
 * - North wall (z = +7.4): Light pine prep counter under frosted window; dark walnut chopping board centered
 *   (raw bowl left, chopped bowl right); heavy dark-stone mortar & pale pestle to the RIGHT of the board ("THYME");
 *   sage-green pantry cupboard in NW corner ("SALT", "PEPPER", "BAY", "SUGAR").
 * - NE corner: Wooden water bucket with iron bands & ladle across rim ("WATER") between prep and stove.
 * - East wall: Utensil rail LEFT of stove at eye height (1.42m) holding large honey-wood spoon & iron ladle ("SPOON");
 *   dark cast-iron stove with brass trim, bright red enamel soup pot, red tea towel, stove-front spoon rest,
 *   utensil crock & woodbox on stove's RIGHT, red matchbox on shelf above woodbox ("MATCHES").
 * - West wall near archway: Walnut table on worn runner with clean bowl, tray, candle & tiny tabletop tree.
 * - SE corner: Coat hooks, red-trimmed apron, child's tiny stool, and frozen back door.
 */
export function getRashiaKitchenAnchors(originTuple: readonly [number, number, number]): RashiaKitchenAnchors {
  const ox = originTuple[0];
  const oy = originTuple[1];
  const oz = originTuple[2];

  const width = 4.4;
  const depth = 5.0;
  const height = 2.95;

  const archwayCenter = new THREE.Vector3(ox + 0.2, oy + 1.2, oz + 3.0);
  const kitchenZoneCenter = new THREE.Vector3(ox + 0.0, oy + 1.3, oz + 5.5);
  const kitchenZoneSize = new THREE.Vector3(4.1, 2.6, 4.6);

  const walkingLaneCenter = new THREE.Vector3(ox + 0.1, oy + 0.1, oz + 5.15);
  const walkingLaneSize = new THREE.Vector3(1.52, 0.05, 3.6);
  const stationClearanceRadius = 0.9;

  // East wall hearth zone (pot centered strictly on front-left stove burner plate!)
  const stove = new THREE.Vector3(ox + STOVE_LOCAL_ORIGIN.x, oy + 0.56, oz + STOVE_LOCAL_ORIGIN.z);
  const pot = new THREE.Vector3(
    ox + STOVE_BURNER_CENTER_LOCAL.x,
    oy + STOVE_BURNER_CENTER_LOCAL.y + 0.18,
    oz + STOVE_BURNER_CENTER_LOCAL.z
  );
  const potLidRest = new THREE.Vector3(ox + 1.72, oy + 1.0, oz + 5.06);
  // Utensil rail directly LEFT of the stove (north side when facing East wall) at eye height 1.42m against dark soot!
  const spoonRail = new THREE.Vector3(ox + 2.02, oy + 1.42, oz + 6.32);
  const ladleRail = new THREE.Vector3(ox + 2.02, oy + 1.42, oz + 6.52);
  const stoveSpoonRest = new THREE.Vector3(ox + 1.38, oy + 0.99, oz + 5.92);
  const utensilCrock = new THREE.Vector3(ox + 1.82, oy + 0.99, oz + 4.98);
  const woodBox = new THREE.Vector3(ox + 1.72, oy + 0.36, oz + 4.46);
  const matches = new THREE.Vector3(ox + 1.96, oy + 1.38, oz + 4.46);

  // NE corner between Prep Counter & Stove: Water Bucket on Stool + Lidded Water Barrel refill source beside it!
  const waterBucket = new THREE.Vector3(ox + 1.62, oy + 0.56, oz + 6.92);
  const waterBarrel = new THREE.Vector3(ox + 1.68, oy + 0.5, oz + 7.58);

  // North wall under large frosted window: Prep Counter (2.2m long, 0.92m tall, centered 0.70x0.45m board + bowls + mortar on RIGHT)
  const rawBowl = new THREE.Vector3(ox - 0.62, oy + 0.96, oz + 7.38);
  const prepCounter = new THREE.Vector3(ox - 0.06, oy + 0.96, oz + 7.38);
  const choppedBowl = new THREE.Vector3(ox + 0.48, oy + 0.96, oz + 7.38);
  const mortar = new THREE.Vector3(ox + 0.88, oy + 0.96, oz + 7.38);

  // NW corner: Painted sage-green pantry cupboard & labelled jars
  const pantryShelf = new THREE.Vector3(ox - 1.62, oy + 1.42, oz + 7.48);

  // West wall near archway: Walnut serving table, clean bowl & tray, candle & basket
  const table = new THREE.Vector3(ox - 1.42, oy + 0.78, oz + 4.92);
  const tray = new THREE.Vector3(ox - 1.32, oy + 0.84, oz + 5.02);
  const basketSpot = new THREE.Vector3(ox - 1.54, oy + 0.84, oz + 4.56);

  // SE corner: Coat hooks & frozen back door
  const backDoor = new THREE.Vector3(ox + 2.06, oy + 1.0, oz + 3.45);

  // Bedroom bedside mat right next to Rashia's bed
  const murphBedsideSpot = new THREE.Vector3(ox + 0.95, oy + 0.08, oz + 2.02);
  const murphBedsideLookAt = new THREE.Vector3(ox + 1.72, oy + 0.88, oz + 1.25);
  const murphStoveSpot = murphBedsideSpot.clone();

  const cameraBookmarks: Record<KitchenBookmarkId, KitchenCameraBookmark> = {
    archway: {
      id: 'archway',
      label: 'Archway Overview',
      position: new THREE.Vector3(ox + 0.08, oy + 1.62, oz + 2.55),
      lookAt: new THREE.Vector3(ox + 0.12, oy + 1.02, oz + 6.35)
    },
    stove: {
      id: 'stove',
      label: 'Stove & Stockpot',
      position: new THREE.Vector3(ox + 0.05, oy + 1.54, oz + 5.48),
      lookAt: new THREE.Vector3(ox + STOVE_BURNER_CENTER_LOCAL.x, oy + STOVE_BURNER_CENTER_LOCAL.y + 0.16, oz + STOVE_BURNER_CENTER_LOCAL.z)
    },
    prep: {
      id: 'prep',
      label: 'Chopping Board & Mortar',
      position: new THREE.Vector3(ox - 0.02, oy + 1.54, oz + 6.22),
      lookAt: new THREE.Vector3(ox - 0.02, oy + 0.96, oz + 7.38)
    },
    pantry: {
      id: 'pantry',
      label: 'Sage Pantry & Jars',
      position: new THREE.Vector3(ox - 0.55, oy + 1.52, oz + 6.12),
      lookAt: new THREE.Vector3(ox - 1.62, oy + 1.46, oz + 7.48)
    },
    table: {
      id: 'table',
      label: 'Serving Table',
      position: new THREE.Vector3(ox - 0.12, oy + 1.46, oz + 4.92),
      lookAt: new THREE.Vector3(ox - 1.42, oy + 0.94, oz + 4.92)
    },
    bedside: {
      id: 'bedside',
      label: 'Rashia & Murph Bedside',
      position: new THREE.Vector3(ox - 0.15, oy + 1.44, oz + 2.85),
      lookAt: new THREE.Vector3(ox + 1.4, oy + 0.78, oz + 1.55)
    }
  };

  return {
    origin: new THREE.Vector3(ox, oy, oz),
    width,
    depth,
    height,
    archwayCenter,
    kitchenZoneCenter,
    kitchenZoneSize,
    walkingLaneCenter,
    walkingLaneSize,
    stationClearanceRadius,
    stove,
    pot,
    spoonRail,
    ladleRail,
    stoveSpoonRest,
    utensilCrock,
    woodBox,
    matches,
    waterBucket,
    waterBarrel,
    potLidRest,
    prepCounter,
    rawBowl,
    choppedBowl,
    mortar,
    pantryShelf,
    table,
    tray,
    basketSpot,
    backDoor,
    murphBedsideSpot,
    murphBedsideLookAt,
    murphStoveSpot,
    cameraBookmarks,
    isInsideKitchenZone(pos: THREE.Vector3) {
      return (
        Math.abs(pos.x - kitchenZoneCenter.x) <= kitchenZoneSize.x * 0.5 &&
        Math.abs(pos.z - kitchenZoneCenter.z) <= kitchenZoneSize.z * 0.5
      );
    },
    sampleFloorHeight(_pos: THREE.Vector3) {
      return oy + 0.08;
    }
  };
}
