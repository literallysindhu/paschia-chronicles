import * as THREE from 'three';
import { getKitchenTexture } from '../assets/manifest';

export type StoryMugVariant = 'ribbon-star' | 'plain';

/**
 * Story-critical matching ceramic mugs for Sindhu's kitchen counter.
 * Both retain a faint warm tint even in the dull state so they feel like the last warm thing in the room.
 */
export function createStoryMug(variant: StoryMugVariant): THREE.Group {
  const group = new THREE.Group();
  const tex = getKitchenTexture(variant === 'ribbon-star' ? 'kitchen-ceramic-star' : 'kitchen-ceramic-plain');

  const ceramic = new THREE.MeshStandardMaterial({
    color: variant === 'ribbon-star' ? 0xfaf0dc : 0xdcb995,
    map: tex,
    emissive: 0x7a4722,
    emissiveIntensity: 0.36,
    roughness: 0.28,
    metalness: 0.06
  });
  const rimMat = new THREE.MeshStandardMaterial({
    color: 0xf6eedf,
    emissive: 0x5c361a,
    emissiveIntensity: 0.26,
    roughness: 0.26
  });

  const body = new THREE.Mesh(new THREE.CylinderGeometry(0.115, 0.1, 0.21, 18), ceramic);
  group.add(body);

  const rim = new THREE.Mesh(new THREE.TorusGeometry(0.112, 0.013, 8, 18), rimMat);
  rim.rotation.x = Math.PI / 2;
  rim.position.y = 0.104;
  group.add(rim);

  const handle = new THREE.Mesh(new THREE.TorusGeometry(0.056, 0.015, 8, 14, Math.PI * 1.15), ceramic);
  handle.position.set(0.11, 0, 0);
  handle.rotation.z = -Math.PI * 0.55;
  group.add(handle);

  if (variant === 'ribbon-star') {
    // Raised small red ribbon band + tiny golden star medallion on front (-X faces player from counter)
    const ribbonMat = new THREE.MeshStandardMaterial({
      color: 0xc92c2c,
      emissive: 0x521210,
      emissiveIntensity: 0.3,
      roughness: 0.4
    });
    const band = new THREE.Mesh(new THREE.TorusGeometry(0.112, 0.012, 6, 18), ribbonMat);
    band.rotation.x = Math.PI / 2;
    band.position.y = 0.01;
    group.add(band);

    const starMat = new THREE.MeshStandardMaterial({
      color: 0xffe27a,
      emissive: 0xba8222,
      emissiveIntensity: 0.55,
      roughness: 0.25,
      metalness: 0.55
    });
    const starBadge = new THREE.Mesh(new THREE.OctahedronGeometry(0.026, 0), starMat);
    starBadge.position.set(-0.116, 0.012, 0);
    starBadge.scale.set(0.45, 1.15, 1.15);
    group.add(starBadge);
  }

  // Hot cocoa & marshmallows inside
  const cocoa = new THREE.Mesh(
    new THREE.CircleGeometry(0.102, 16),
    new THREE.MeshStandardMaterial({ color: 0x4b2616, emissive: 0x3b1a0c, emissiveIntensity: 0.28, roughness: 0.18 })
  );
  cocoa.rotation.x = -Math.PI / 2;
  cocoa.position.y = 0.092;
  group.add(cocoa);

  const marshMat = new THREE.MeshStandardMaterial({ color: 0xfff8ee, emissive: 0x4e3b24, emissiveIntensity: 0.2, roughness: 0.65 });
  for (const [mx, mz] of [[-0.032, 0.022], [0.026, -0.022], [0.012, 0.038]]) {
    const m = new THREE.Mesh(new THREE.CylinderGeometry(0.019, 0.019, 0.02, 8), marshMat);
    m.position.set(mx, 0.098, mz);
    group.add(m);
  }

  return group;
}

/** Standard cocoa mug used on decorative market stalls. */
export const createMug = () => createStoryMug('plain');
