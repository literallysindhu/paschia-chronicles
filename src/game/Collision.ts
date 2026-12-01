import * as THREE from 'three';

export interface BoxCollider {
  kind: 'box';
  center: THREE.Vector3;
  size: THREE.Vector3;
  rotationY: number;
  // Precomputed fast-path fields (avoid per-step trig and half-extents math)
  halfX: number;
  halfZ: number;
  minY: number;
  maxY: number;
  cosY: number;
  sinY: number;
  broadR: number;
}

export interface CircleCollider {
  kind: 'circle';
  center: THREE.Vector3;
  radius: number;
  height: number;
  minY: number;
  maxY: number;
}

export type Collider = BoxCollider | CircleCollider;

export class SolidRegistry {
  readonly colliders: Collider[] = [];

  addBox(center: THREE.Vector3, size: THREE.Vector3, rotationY = 0): BoxCollider {
    const halfX = size.x * 0.5;
    const halfZ = size.z * 0.5;
    const halfY = size.y * 0.5;
    const collider: BoxCollider = {
      kind: 'box',
      center: center.clone(),
      size: size.clone(),
      rotationY,
      halfX,
      halfZ,
      minY: center.y - halfY,
      maxY: center.y + halfY,
      cosY: rotationY === 0 ? 1 : Math.cos(rotationY),
      sinY: rotationY === 0 ? 0 : Math.sin(rotationY),
      broadR: Math.hypot(halfX, halfZ)
    };
    this.colliders.push(collider);
    return collider;
  }

  addCircle(center: THREE.Vector3, radius: number, height: number): CircleCollider {
    const halfH = height * 0.5;
    const collider: CircleCollider = {
      kind: 'circle',
      center: center.clone(),
      radius,
      height,
      minY: center.y - halfH,
      maxY: center.y + halfH
    };
    this.colliders.push(collider);
    return collider;
  }
}

export function collide(position: THREE.Vector3, colliders: Collider[], radius = 0.28, eyeHeight = 1.6): boolean {
  const px = position.x;
  const pz = position.z;
  const bottom = position.y - eyeHeight;
  const top = position.y;
  const radiusSq = radius * radius;

  for (let i = 0, len = colliders.length; i < len; i++) {
    const collider = colliders[i];
    if (top < collider.minY || bottom > collider.maxY) continue;

    const dx = px - collider.center.x;
    const dz = pz - collider.center.z;

    if (collider.kind === 'circle') {
      const rSum = radius + collider.radius;
      if (dx * dx + dz * dz < rSum * rSum) return true;
      continue;
    }

    // Ultra-fast squared-distance broadphase rejection before local-space projection
    const broad = collider.broadR + radius;
    if (dx * dx + dz * dz > broad * broad) continue;

    let localX: number;
    let localZ: number;
    if (collider.rotationY === 0) {
      localX = dx;
      localZ = dz;
    } else {
      localX = collider.cosY * dx + collider.sinY * dz;
      localZ = -collider.sinY * dx + collider.cosY * dz;
    }

    const hx = collider.halfX;
    const hz = collider.halfZ;
    const nearestX = localX < -hx ? -hx : localX > hx ? hx : localX;
    const nearestZ = localZ < -hz ? -hz : localZ > hz ? hz : localZ;
    const ox = localX - nearestX;
    const oz = localZ - nearestZ;
    if (ox * ox + oz * oz < radiusSq) return true;
  }
  return false;
}
