import * as THREE from 'three';
import { Vec2 } from './townLayout';

export interface FloorRegion {
  id: string;
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  /** Flat floor height, or ramp start/end heights along rampAxis. */
  height: number;
  rampAxis?: 'x' | 'z';
  heightStart?: number;
  heightEnd?: number;
}

/**
 * Data-driven dimensions, floor/stair/loft height regions, and named staging anchors
 * for Sindhu's revamped two-storey winter elf cottage (local coordinates relative to cottage center).
 */
export const COTTAGE_CONFIG = {
  dimensions: {
    width: 15.0,
    depth: 15.0,
    wallHeight: 6.6,
    roofRise: 3.6,
    loftFloorY: 3.2,
    groundFloorY: 0.08
  },
  anchors: {
    /** Hero Tree focal point: immediately framed when stepping through the front door. */
    heroTree: [0.35, 0.08, -0.35] as const,
    /** Sindhu greeting spot near the living room & Hero Tree. */
    sindhuGreeting: [-1.75, 0.08, -2.55] as const,
    /** Entry door inside spawn & outside porch arrival. */
    entryInside: [0, 0.08, -4.9] as const,
    entryOutside: [0, 0, -9.8] as const,
    /** Living room fireplace on the west wall. */
    livingFireplace: [-6.85, 0.08, -1.2] as const,
    livingRug: [-4.25, 0.095, -1.2] as const,
    sofa: [-2.65, 0.08, -1.2] as const,
    /** Dining table linking the living room, Hero Tree, and kitchen archway (under loft). */
    diningTable: [0.1, 0.08, 4.55] as const,
    /** Loft interactable lore spots (read-only, no flags). */
    loftBed: [5.45, 3.2, 5.75] as const,
    loftTelescope: [-4.15, 3.2, 3.45] as const,
    loftLetters: [-0.45, 3.2, 6.2] as const,
    loftPaperStar: [1.35, 3.2, 6.2] as const,
    loftWallMap: [2.4, 3.2, 7.12] as const
  },
  /**
   * Floor & stair ramp regions in local cottage coordinates.
   * Evaluated by Player's vertical ground-height sampler for smooth stair climbing with no falling off.
   */
  floorRegions: [
    // Ground floor across entire cottage interior
    { id: 'ground-main', minX: -7.35, maxX: 7.35, minZ: -7.35, maxZ: 7.35, height: 0.08 },
    // L-Shaped Staircase — Flight 1 along west wall going north (+Z), climbing 0.08 -> 2.00
    {
      id: 'stair-flight-1',
      minX: -7.25,
      maxX: -5.4,
      minZ: 1.5,
      maxZ: 5.4,
      height: 0.08,
      rampAxis: 'z',
      heightStart: 0.08,
      heightEnd: 2.0
    },
    // Mid-landing corner platform at y = 2.00
    { id: 'stair-landing', minX: -7.25, maxX: -5.35, minZ: 5.35, maxZ: 7.25, height: 2.0 },
    // L-Shaped Staircase — Flight 2 turning east (+X) up onto the loft, climbing 2.00 -> 3.20
    {
      id: 'stair-flight-2',
      minX: -5.4,
      maxX: -3.15,
      minZ: 5.45,
      maxZ: 7.25,
      height: 2.0,
      rampAxis: 'x',
      heightStart: 2.0,
      heightEnd: 3.2
    },
    // Second-floor Loft main deck (east of Flight 2)
    { id: 'loft-main', minX: -3.2, maxX: 7.25, minZ: 2.75, maxZ: 7.25, height: 3.2 },
    // Second-floor Loft west reading-nook balcony (south of Flight 2, overlooking living room & tree)
    { id: 'loft-balcony', minX: -5.35, maxX: -3.15, minZ: 2.75, maxZ: 5.48, height: 3.2 }
  ] as FloorRegion[],
  loftBounds: {
    center: [0.95, 3.2, 5.0] as const,
    size: [12.6, 0.18, 4.5] as const
  }
} as const;

export interface CottageAnchors {
  cottageCenter: THREE.Vector3;
  heroTree: THREE.Vector3;
  sindhuGreeting: THREE.Vector3;
  livingFireplace: THREE.Vector3;
  diningTable: THREE.Vector3;
  loftBed: THREE.Vector3;
  loftTelescope: THREE.Vector3;
  loftLetters: THREE.Vector3;
  loftPaperStar: THREE.Vector3;
  loftWallMap: THREE.Vector3;
  sampleFloorHeight(worldPos: THREE.Vector3, currentFootY: number): number;
  getFloorLabel(worldPos: THREE.Vector3, eyeHeight: number): 'Ground' | 'Loft';
}

export function createCottageAnchors(cottagePos: Vec2): CottageAnchors {
  const [cx, cz] = cottagePos;
  const toWorld = (v: readonly [number, number, number]) => new THREE.Vector3(cx + v[0], v[1], cz + v[2]);

  const sampleFloorHeight = (worldPos: THREE.Vector3, currentFootY: number): number => {
    const lx = worldPos.x - cx;
    const lz = worldPos.z - cz;
    // Outside cottage footprint -> ground level 0
    if (Math.abs(lx) > 7.45 || Math.abs(lz) > 7.45) return 0;

    let best = 0.08;
    const maxStepUp = 0.58;
    for (const r of COTTAGE_CONFIG.floorRegions) {
      if (lx < r.minX || lx > r.maxX || lz < r.minZ || lz > r.maxZ) continue;
      let h = r.height;
      if (r.rampAxis === 'z' && r.heightStart !== undefined && r.heightEnd !== undefined) {
        const t = THREE.MathUtils.clamp((lz - r.minZ) / (r.maxZ - r.minZ), 0, 1);
        h = THREE.MathUtils.lerp(r.heightStart, r.heightEnd, t);
      } else if (r.rampAxis === 'x' && r.heightStart !== undefined && r.heightEnd !== undefined) {
        const t = THREE.MathUtils.clamp((lx - r.minX) / (r.maxX - r.minX), 0, 1);
        h = THREE.MathUtils.lerp(r.heightStart, r.heightEnd, t);
      }
      if (h <= currentFootY + maxStepUp && h >= best) {
        best = h;
      }
    }
    return best;
  };

  return {
    cottageCenter: new THREE.Vector3(cx, 0, cz),
    heroTree: toWorld(COTTAGE_CONFIG.anchors.heroTree),
    sindhuGreeting: toWorld(COTTAGE_CONFIG.anchors.sindhuGreeting),
    livingFireplace: toWorld(COTTAGE_CONFIG.anchors.livingFireplace),
    diningTable: toWorld(COTTAGE_CONFIG.anchors.diningTable),
    loftBed: toWorld(COTTAGE_CONFIG.anchors.loftBed),
    loftTelescope: toWorld(COTTAGE_CONFIG.anchors.loftTelescope),
    loftLetters: toWorld(COTTAGE_CONFIG.anchors.loftLetters),
    loftPaperStar: toWorld(COTTAGE_CONFIG.anchors.loftPaperStar),
    loftWallMap: toWorld(COTTAGE_CONFIG.anchors.loftWallMap),
    sampleFloorHeight,
    getFloorLabel(worldPos: THREE.Vector3, eyeHeight: number) {
      return worldPos.y - eyeHeight >= 2.35 ? 'Loft' : 'Ground';
    }
  };
}

