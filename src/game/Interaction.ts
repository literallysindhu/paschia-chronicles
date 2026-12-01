import * as THREE from 'three';
import { INTERACTION_REACH } from '../config';

export interface Interactable {
  object: THREE.Object3D;
  label: string | (() => string);
  /** If true, renders label verbatim instead of prefixing "Press E to ...". */
  rawPrompt?: boolean | (() => boolean);
  /** Optional custom reach distance (defaults to INTERACTION_REACH). */
  reach?: number;
  /** Optional debug identifier shown in F3 overlay. */
  debugId?: string;
  enabled?: () => boolean;
  onInteract: () => void;
}

/** Marks an Object3D and all its descendants as ignored by the interaction raycast. */
export function markIgnoreRaycast(root: THREE.Object3D) {
  root.traverse(node => {
    node.userData.ignoreRaycast = true;
  });
}

function isIgnoredForRaycast(object: THREE.Object3D): boolean {
  let node: THREE.Object3D | null = object;
  while (node) {
    if (node.userData?.ignoreRaycast === true) return true;
    node = node.parent;
  }
  return false;
}

export class InteractionSystem {
  items: Interactable[] = [];
  raycaster = new THREE.Raycaster();
  current?: Interactable;
  private readonly centerVec = new THREE.Vector2(0, 0);
  private readonly camPosScratch = new THREE.Vector3();
  private readonly objPosScratch = new THREE.Vector3();
  private readonly targetsScratch: THREE.Object3D[] = [];
  private readonly activeByObject = new Map<THREE.Object3D, Interactable>();
  private lastRaycastMs = 0;

  update(camera: THREE.Camera) {
    const now = performance.now();
    // 16 Hz raycast cadence: imperceptible for "Press E" prompts, 4x less CPU per second
    if (now - this.lastRaycastMs < 60) {
      if (this.current && (!this.current.object.visible || (this.current.enabled && !this.current.enabled()))) {
        this.current = undefined;
      }
      return this.current;
    }
    this.lastRaycastMs = now;

    this.raycaster.setFromCamera(this.centerVec, camera);
    this.raycaster.camera = camera;
    camera.getWorldPosition(this.camPosScratch);

    // Distance + enabled pre-filter with reusable buffers (zero per-frame allocations).
    // Populates activeByObject strictly from currently-enabled items in registration order,
    // so multi-phase interactables sharing the same Object3D (e.g. world.shop) never shadow each other.
    this.targetsScratch.length = 0;
    this.activeByObject.clear();
    for (let i = 0, len = this.items.length; i < len; i++) {
      const x = this.items[i];
      if (!x.object.visible) continue;
      if (x.enabled && !x.enabled()) continue;
      if (this.activeByObject.has(x.object)) continue;
      const maxReach = (x.reach ?? INTERACTION_REACH) + 3.5;
      x.object.getWorldPosition(this.objPosScratch);
      if (this.camPosScratch.distanceToSquared(this.objPosScratch) > maxReach * maxReach) continue;
      this.activeByObject.set(x.object, x);
      this.targetsScratch.push(x.object);
    }

    if (this.targetsScratch.length === 0) {
      this.current = undefined;
      return undefined;
    }

    const hits = this.raycaster.intersectObjects(this.targetsScratch, true);
    let matched: Interactable | undefined;
    for (let i = 0; i < hits.length; i++) {
      const hit = hits[i];
      if (isIgnoredForRaycast(hit.object)) continue;
      const item = this.findOwnerItem(hit.object);
      if (item && hit.distance <= (item.reach ?? INTERACTION_REACH)) {
        matched = item;
        break;
      }
    }
    this.current = matched;
    return this.current;
  }

  formatPrompt(item?: Interactable): string {
    if (!item) return '';
    const text = typeof item.label === 'function' ? item.label() : item.label;
    if (!text) return '';
    const isRaw = typeof item.rawPrompt === 'function' ? item.rawPrompt() : Boolean(item.rawPrompt);
    return isRaw ? text : `Press E to ${text}`;
  }

  private findOwnerItem(object: THREE.Object3D): Interactable | undefined {
    let node: THREE.Object3D | null = object;
    while (node) {
      const found = this.activeByObject.get(node);
      if (found) return found;
      node = node.parent;
    }
    return undefined;
  }

  use() {
    this.current?.onInteract();
  }
}
