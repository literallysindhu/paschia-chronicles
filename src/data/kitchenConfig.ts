import * as THREE from 'three';
import { Vec2 } from './townLayout';

/**
 * Configurable local-space layout & named anchors for Sindhu's Kitchen (relative to cottage center [cx, 0, cz]).
 * Adjust staging positions here without changing gameplay or story logic.
 */
export const KITCHEN_CONFIG = {
  /** 4.8m x 5.8m open-archway kitchen wing on the east side of Sindhu's revamped two-storey cottage (clear of the back loft). */
  kitchenZone: {
    center: [4.85, 1.4, -0.3] as const,
    size: [4.8, 2.8, 5.8] as const
  },
  /** Where Sindhu stands while working at the counter in Step 5. */
  sindhuWorkPosition: [5.45, 0.78, -0.75] as const,
  /** Where Sindhu lies collapsed on the floor by the fireplace in Step 7. */
  sindhuCollapsePosition: [4.55, 0.56, 0.65] as const,
  /** Stone fireplace focal point on the north kitchen wall. */
  fireplacePosition: [4.6, 0, 2.18] as const,
  /** Cold chimney destination for Sindhu's rising golden dissolve particles. */
  chimneyTopPosition: [4.6, 5.4, 2.08] as const,
  /** Story-critical matching ceramic mugs side by side on the kitchen counter. */
  mugAnchorLeft: [6.36, 1.09, -1.04] as const,
  mugAnchorRight: [6.36, 1.09, -0.66] as const,
  /** Folded paper note tucked under the left mug (hidden & non-interactable in Phase 1). */
  noteAnchor: [6.31, 0.985, -1.04] as const,
  /** Small round table near the south kitchen window. */
  tablePosition: [4.05, 0, -2.45] as const,
  /** Winter boots tucked beside the cottage entrance door. */
  doorBootsPosition: [1.3, 0.08, -6.85] as const
} as const;

export interface KitchenAnchors {
  kitchenZoneCenter: THREE.Vector3;
  kitchenZoneSize: THREE.Vector3;
  sindhuWorkPosition: THREE.Vector3;
  sindhuCollapsePosition: THREE.Vector3;
  fireplacePosition: THREE.Vector3;
  chimneyTopPosition: THREE.Vector3;
  mugAnchorLeft: THREE.Vector3;
  mugAnchorRight: THREE.Vector3;
  noteAnchor: THREE.Vector3;
  tablePosition: THREE.Vector3;
  doorBootsPosition: THREE.Vector3;
  isInsideKitchenZone(point: THREE.Vector3): boolean;
}

export function getKitchenAnchors(cottagePos: Vec2): KitchenAnchors {
  const [cx, cz] = cottagePos;
  const toWorld = (v: readonly [number, number, number]) => new THREE.Vector3(cx + v[0], v[1], cz + v[2]);

  const kitchenZoneCenter = toWorld(KITCHEN_CONFIG.kitchenZone.center);
  const kitchenZoneSize = new THREE.Vector3(...KITCHEN_CONFIG.kitchenZone.size);
  const halfX = kitchenZoneSize.x / 2;
  const halfZ = kitchenZoneSize.z / 2;

  return {
    kitchenZoneCenter,
    kitchenZoneSize,
    sindhuWorkPosition: toWorld(KITCHEN_CONFIG.sindhuWorkPosition),
    sindhuCollapsePosition: toWorld(KITCHEN_CONFIG.sindhuCollapsePosition),
    fireplacePosition: toWorld(KITCHEN_CONFIG.fireplacePosition),
    chimneyTopPosition: toWorld(KITCHEN_CONFIG.chimneyTopPosition),
    mugAnchorLeft: toWorld(KITCHEN_CONFIG.mugAnchorLeft),
    mugAnchorRight: toWorld(KITCHEN_CONFIG.mugAnchorRight),
    noteAnchor: toWorld(KITCHEN_CONFIG.noteAnchor),
    tablePosition: toWorld(KITCHEN_CONFIG.tablePosition),
    doorBootsPosition: toWorld(KITCHEN_CONFIG.doorBootsPosition),
    isInsideKitchenZone(point: THREE.Vector3) {
      return (
        Math.abs(point.x - kitchenZoneCenter.x) <= halfX &&
        Math.abs(point.z - kitchenZoneCenter.z) <= halfZ
      );
    }
  };
}

