import * as THREE from 'three';
import { ForestIngredientFlagKey } from './flags';
export type Vec2 = readonly [number, number];
export type Vec3 = readonly [number, number, number];
export type WoodBiomeId =
  | 'clearing'
  | 'dense-pines'
  | 'riverbank'
  | 'waterfall'
  | 'pond'
  | 'ridge'
  | 'birch-grove';
export interface ForestStopConfig {
  id: string;
  label: string;
  biome: WoodBiomeId;
  curveU: number;
  center: Vec2;
  ingredientId?: 'thyme' | 'carrots' | 'leeks' | 'potatoes' | 'mushrooms';
  flagKey?: ForestIngredientFlagKey;
  spots?: ReadonlyArray<Vec2>;
}

export interface SignpostConfig {
  position: Vec2;
  rotationY: number;
  title: string;
  subtitle: string;
}
export const WOOD_TUNING = {
  trailWidth: 4.0,
  trailEdgeWidth: 0.75,
  trailSamples: 180,
  chunkCount: 6,
  chunkActiveRadius: 64,
  lodNearRadius: 46,
  maxActiveLanternLights: 6,
  pineCounts: {
    tall: 170,
    young: 145,
    leaning: 70,
    snowLaden: 120,
    brokenTop: 45
  },
  birchCount: 110,
  shrubCount: 160,
  berryBushCount: 65,
  rockCount: 125,
  logCount: 38,
  stumpCount: 44,
  fernCount: 110,
  branchCount: 90,
  distantRidgeTrees: 110,
  iceFrictionDamping: 1.85,
  iceAcceleration: 7.2,
  iceMaxSpeed: 3.75,
  thinIcePushStrength: 3.4,
  thinIceHintCooldown: 2.8,
  fogColorHex: 0x3b486b,
  fogNear: 28,
  fogFar: 132,
  lanternIntensity: 2.35,
  lanternDistance: 13.5,
  sunShaftOpacity: 0.085,
  snowTopThreshold: 0.42,
  waterfallAudioMaxDist: 34,
  riverAudioMaxDist: 22,
  ambienceMasterGain: 0.11
} as const;
export const LOOP_CONTROL_POINTS: ReadonlyArray<Vec3> = [
  [0, 0.0, 90],
  [10, 0.1, 98],
  [26, 0.35, 112],
  [37, 0.55, 132],
  [38, 0.25, 154],
  [26, 0.0, 174],
  [6, 0.0, 182],
  [-14, 0.0, 178],
  [-33, 0.65, 166],
  [-39, 1.35, 148],
  [-35, 0.75, 126],
  [-20, 1.25, 106],
  [-7, 0.35, 96]
];
export const RIVER_CONTROL_POINTS: ReadonlyArray<Vec3> = [
  [-16, -0.06, 194],
  [-14.5, -0.06, 185],
  [-14, -0.06, 178],
  [-6, -0.06, 169],
  [8, -0.06, 165],
  [24, -0.06, 163],
  [36, -0.06, 158],
  [46, -0.06, 150],
  [54, -0.06, 142]
];
export const TRAIL_CURVE = new THREE.CatmullRomCurve3(
  LOOP_CONTROL_POINTS.map(([x, y, z]) => new THREE.Vector3(x, y, z)),
  true,
  'centripetal',
  0.5
);

export const RIVER_CURVE = new THREE.CatmullRomCurve3(
  RIVER_CONTROL_POINTS.map(([x, y, z]) => new THREE.Vector3(x, y, z)),
  false,
  'centripetal',
  0.5
);

// Pre-sampled dense lookup tables for O(1)-fast distance & height sampling with zero per-frame allocations
const TRAIL_SAMPLES_XZ: Array<readonly [number, number, number]> = [];
for (let i = 0; i <= WOOD_TUNING.trailSamples; i++) {
  const p = TRAIL_CURVE.getPoint(i / WOOD_TUNING.trailSamples);
  TRAIL_SAMPLES_XZ.push([p.x, p.y, p.z]);
}

const RIVER_SAMPLES_XZ: Array<readonly [number, number]> = [];
for (let i = 0; i <= 72; i++) {
  const p = RIVER_CURVE.getPoint(i / 72);
  RIVER_SAMPLES_XZ.push([p.x, p.z]);
}

export const FOREST_CONFIG = {
  bounds: {
    minX: -54,
    maxX: 54,
    minZ: 88,
    maxZ: 204
  },
  archPosition: [0, 0, 90] as Vec3,
  archSpawn: [0, 1.6, 86.5] as Vec3,
  murphArchSpot: [1.8, 0, 92.2] as Vec3,
  pathWidth: WOOD_TUNING.trailWidth,

  // Derived from TRAIL_CURVE so minimap, full map (M), and debug wireframes share the exact loop
  loopWaypoints: TRAIL_SAMPLES_XZ.filter((_, i) => i % 3 === 0).map(([x, , z]) => [x, z] as Vec2),
  riverWaypoints: RIVER_SAMPLES_XZ.filter((_, i) => i % 2 === 0).map(([x, z]) => [x, z] as Vec2),

  approachPath: [
    [0, 74.2],
    [0, 82],
    [0, 90]
  ] as ReadonlyArray<Vec2>,

  stops: {
    birchLane: {
      id: 'birch-lane',
      label: 'Birch Grove',
      biome: 'birch-grove' as WoodBiomeId,
      curveU: 0.93,
      center: [-9, 98] as Vec2
    },
    herbMeadow: {
      id: 'herb-meadow',
      label: 'Sunny Clearing',
      biome: 'clearing' as WoodBiomeId,
      curveU: 0.14,
      center: [26, 112] as Vec2,
      ingredientId: 'thyme' as const,
      flagKey: 'hasThyme' as ForestIngredientFlagKey,
      spots: [
        [27.5, 108.5],
        [30.2, 111.0],
        [31.4, 114.6],
        [28.5, 116.8],
        [24.4, 115.6],
        [23.2, 108.2],
        [32.2, 109.2]
      ] as ReadonlyArray<Vec2>
    },
    oldGarden: {
      id: 'old-garden',
      label: 'Cabin Ruins Garden',
      biome: 'dense-pines' as WoodBiomeId,
      curveU: 0.22,
      center: [41, 134] as Vec2,
      ingredientId: 'carrots' as const,
      flagKey: 'hasCarrots' as ForestIngredientFlagKey,
      spots: [
        [40.4, 131.0],
        [42.6, 131.4],
        [40.2, 133.8],
        [42.5, 134.1],
        [40.4, 136.6],
        [42.6, 136.8]
      ] as ReadonlyArray<Vec2>
    },
    frozenPond: {
      id: 'frozen-pond',
      label: 'Frozen Pond',
      biome: 'pond' as WoodBiomeId,
      curveU: 0.40,
      center: [20, 184] as Vec2,
      pondRadiusX: 9.6,
      pondRadiusZ: 6.6,
      dockPos: [20, 177.2] as Vec2,
      iceHolePos: [26.2, 177.8] as Vec2,
      doePos: [23.5, 193.5] as Vec2,
      fawnPos: [25.8, 192.6] as Vec2,
      ingredientId: 'leeks' as const,
      flagKey: 'hasLeeks' as ForestIngredientFlagKey,
      // Frost Leeks along the frozen river & pond banks
      spots: [
        [32.6, 159.4],
        [34.2, 161.2],
        [13.4, 178.4],
        [15.6, 177.4],
        [23.8, 177.2],
        [26.4, 179.0]
      ] as ReadonlyArray<Vec2>
    },
    streamBridge: {
      id: 'stream-bridge',
      label: 'Waterfall & Bridge',
      biome: 'waterfall' as WoodBiomeId,
      curveU: 0.56,
      center: [-14, 178] as Vec2,
      streamX: -14,
      waterfallPos: [-16, 194] as Vec2,
      steppingStoneCrossing: [36, 158] as Vec2
    },
    rootGrove: {
      id: 'root-grove',
      label: 'Ridge Overlook',
      biome: 'ridge' as WoodBiomeId,
      curveU: 0.73,
      center: [-41, 148] as Vec2,
      heartStonePos: [-43.6, 148.2] as Vec2,
      ingredientId: 'potatoes' as const,
      flagKey: 'hasPotatoes' as ForestIngredientFlagKey,
      spots: [
        [-41.0, 146.2],
        [-40.2, 148.0],
        [-41.2, 149.8],
        [-42.8, 145.6],
        [-42.6, 150.4],
        [-39.4, 147.0]
      ] as ReadonlyArray<Vec2>
    },
    hearthcapGrove: {
      id: 'hearthcap-grove',
      label: 'Pine Hollow',
      biome: 'dense-pines' as WoodBiomeId,
      curveU: 0.82,
      center: [-36, 124] as Vec2,
      hollowLogPos: [-42.2, 127.0] as Vec2,
      owlPos: [-37.5, 4.4, 120.2] as Vec3,
      ingredientId: 'mushrooms' as const,
      flagKey: 'hasMushrooms' as ForestIngredientFlagKey,
      spots: [
        [-35.0, 121.5],
        [-38.0, 123.0],
        [-37.2, 126.0],
        [-34.0, 126.8],
        [-39.6, 124.2],
        [-33.0, 120.4]
      ] as ReadonlyArray<Vec2>
    },
    lookoutHill: {
      id: 'lookout-hill',
      label: 'Lookout Ridge',
      biome: 'birch-grove' as WoodBiomeId,
      curveU: 0.90,
      center: [-18, 105] as Vec2,
      benchPos: [-17.5, 102.2] as Vec2
    }
  },

  flavourAnchors: {
    mapBoard: [-3.4, 93.8] as Vec2,
    scarecrowSign: [38.2, 129.6] as Vec2,
    heartStone: [-43.0, 148.2] as Vec2,
    abandonedMitten: [11.8, 101.5] as Vec2,
    stoneShrine: [-24.5, 173.4] as Vec2
  },

  signposts: [
    { position: [3.6, 96.2], rotationY: -0.5, title: 'Sunny Clearing ->', subtitle: 'Winter Thyme' },
    { position: [34.2, 124.0], rotationY: -1.45, title: 'Cabin Ruins ->', subtitle: 'Golden Carrots' },
    { position: [34.2, 152.5], rotationY: -2.15, title: 'River Crossing ->', subtitle: 'Frost Leeks & Pond' },
    { position: [12.5, 178.5], rotationY: 2.95, title: '<- Waterfall Bridge', subtitle: 'Ridge Overlook' },
    { position: [-25.5, 172.0], rotationY: 2.35, title: 'Ridge Overlook ->', subtitle: 'Winter Potatoes' },
    { position: [-34.5, 136.0], rotationY: 1.55, title: 'Pine Hollow ->', subtitle: 'Hearthcap Mushrooms' },
    { position: [-22.8, 111.5], rotationY: 0.85, title: 'Birch Grove ->', subtitle: 'Back to Market' }
  ] as ReadonlyArray<SignpostConfig>,
  lanternPositions: [
    [-3.1, 91.5], [3.1, 91.5],
    [10.2, 101.2], [23.8, 110.2], [34.6, 125.0], [39.6, 142.0],
    [35.2, 156.5], [27.5, 171.2], [13.2, 179.4], [-3.5, 180.5],
    [-19.5, 175.8], [-32.5, 163.5], [-36.2, 148.0], [-36.0, 132.5],
    [-30.5, 118.5], [-19.2, 107.0], [-8.5, 98.2]
  ] as ReadonlyArray<Vec2>,
  garlandSpans: [
    { a: [-2.8, 93.2] as Vec2, b: [2.8, 93.2] as Vec2 },
    { a: [-11.4, 175.6] as Vec2, b: [-11.4, 180.6] as Vec2 }
  ]
} as const;
export function sampleNearestTrailPoint(x: number, z: number): { dist: number; y: number; u: number; px: number; pz: number } {
  let minSq = Infinity;
  let bestY = 0;
  let bestIdx = 0;
  let bestPx = 0;
  let bestPz = 90;
  const n = TRAIL_SAMPLES_XZ.length - 1;
  for (let i = 0; i < n; i++) {
    const [ax, ay, az] = TRAIL_SAMPLES_XZ[i];
    const [bx, by, bz] = TRAIL_SAMPLES_XZ[i + 1];
    const abx = bx - ax;
    const abz = bz - az;
    const lenSq = abx * abx + abz * abz;
    const t = lenSq > 1e-6 ? THREE.MathUtils.clamp(((x - ax) * abx + (z - az) * abz) / lenSq, 0, 1) : 0;
    const px = ax + abx * t;
    const pz = az + abz * t;
    const dx = x - px;
    const dz = z - pz;
    const dSq = dx * dx + dz * dz;
    if (dSq < minSq) {
      minSq = dSq;
      bestY = ay + (by - ay) * t;
      bestIdx = i + t;
      bestPx = px;
      bestPz = pz;
    }
  }
  return { dist: Math.sqrt(minSq), y: bestY, u: bestIdx / n, px: bestPx, pz: bestPz };
}
export function distanceToFrozenRiver(x: number, z: number): number {
  let minSq = Infinity;
  for (let i = 0; i < RIVER_SAMPLES_XZ.length - 1; i++) {
    const [ax, az] = RIVER_SAMPLES_XZ[i];
    const [bx, bz] = RIVER_SAMPLES_XZ[i + 1];
    const abx = bx - ax;
    const abz = bz - az;
    const lenSq = abx * abx + abz * abz;
    const t = lenSq > 1e-6 ? THREE.MathUtils.clamp(((x - ax) * abx + (z - az) * abz) / lenSq, 0, 1) : 0;
    const dx = x - (ax + abx * t);
    const dz = z - (az + abz * t);
    const dSq = dx * dx + dz * dz;
    if (dSq < minSq) minSq = dSq;
  }
  return Math.sqrt(minSq);
}
export function distanceToForestPath(x: number, z: number): number {
  const loopDist = sampleNearestTrailPoint(x, z).dist;
  const appZ = THREE.MathUtils.clamp(z, 74.2, 90);
  const appDist = Math.hypot(x, z - appZ);
  return Math.min(loopDist, appDist);
}
export function getWoodBiomeAt(x: number, z: number): WoodBiomeId {
  const pond = FOREST_CONFIG.stops.frozenPond;
  if (Math.hypot((x - pond.center[0]) / 13, (z - pond.center[1]) / 10) < 1.15) return 'pond';
  const wf = FOREST_CONFIG.stops.streamBridge.waterfallPos;
  if (Math.hypot(x - wf[0], z - wf[1]) < 22) return 'waterfall';
  if (distanceToFrozenRiver(x, z) < 11) return 'riverbank';
  if (x > 10 && z < 126) return 'clearing';
  if (x < -28 && z >= 136 && z <= 164) return 'ridge';
  if (x < -4 && z < 115) return 'birch-grove';
  return 'dense-pines';
}
export function sampleForestTerrainHeight(x: number, z: number): number {
  if (z <= 89.5) return 0;
  const brDx = Math.abs(x - (-14));
  const brDz = Math.abs(z - 178);
  if (brDx < 4.2 && brDz < 2.2) {
    const arch = Math.cos((brDx / 4.2) * Math.PI * 0.5);
    return 0.14 + arch * arch * 0.28;
  }
  const pond = FOREST_CONFIG.stops.frozenPond;
  const pondDx = (x - pond.center[0]) / (pond.pondRadiusX + 1.8);
  const pondDz = (z - pond.center[1]) / (pond.pondRadiusZ + 1.8);
  if (pondDx * pondDx + pondDz * pondDz < 1.0) return 0;
  const riverDist = distanceToFrozenRiver(x, z);
  if (riverDist < 3.4) return 0;
  const riverBankBlend = THREE.MathUtils.smoothstep(riverDist, 3.4, 7.2);
  const nearest = sampleNearestTrailPoint(x, z);
  const trailBlend = 1 - THREE.MathUtils.smoothstep(nearest.dist, 2.5, 9.5);
  const ridgeDist = Math.hypot(x - FOREST_CONFIG.stops.rootGrove.center[0], z - FOREST_CONFIG.stops.rootGrove.center[1]);
  const ridgeLift = ridgeDist < 13 ? Math.pow(Math.cos((ridgeDist / 13) * Math.PI * 0.5), 2) * 1.25 : 0;
  const hillDist = Math.hypot(x - FOREST_CONFIG.stops.lookoutHill.center[0], z - FOREST_CONFIG.stops.lookoutHill.center[1]);
  const hillLift = hillDist < 11 ? Math.pow(Math.cos((hillDist / 11) * Math.PI * 0.5), 2) * 1.35 : 0;
  const offPathWave =
    (Math.sin(x * 0.065) * Math.cos(z * 0.055) * 0.45 + Math.sin((x + z) * 0.04) * 0.35 + 0.45) *
    THREE.MathUtils.smoothstep(nearest.dist, 2.4, 7.2);
  const entryFade = THREE.MathUtils.smoothstep(z, 89.5, 96.5);
  const combined = Math.max(nearest.y * trailBlend + offPathWave * (1 - trailBlend * 0.65), ridgeLift, hillLift);
  return Math.max(0, combined * entryFade * riverBankBlend);
}
