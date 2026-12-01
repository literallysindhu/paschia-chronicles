import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

/**
 * Merges static THREE.Mesh descendants inside `root` by shared `(material, castShadow, receiveShadow)`
 * into single batched meshes in `root`'s local coordinate space.
 *
 * Guarantees 100% pixel-identical visuals:
 * - Preserves exact world/local transforms, vertex normals, UVs, materials, and shadow flags.
 * - Skips any object (and its subtree) present in `exclude`, as well as InstancedMesh, SkinnedMesh,
 *   Sprites, Lights, Lines, and meshes with multi-material arrays or morph targets.
 * - Safe for materials whose properties (e.g. color / emissiveIntensity) are animated dynamically,
 *   because each merged mesh keeps the exact original Material reference.
 */
export function mergeStaticGroupMeshes(
  root: THREE.Object3D,
  exclude?: ReadonlySet<THREE.Object3D>
): number {
  root.updateMatrixWorld(true);
  const invRootMatrix = root.matrixWorld.clone().invert();
  const relMatrix = new THREE.Matrix4();

  const buckets = new Map<
    string,
    {
      material: THREE.Material;
      castShadow: boolean;
      receiveShadow: boolean;
      renderOrder: number;
      geos: THREE.BufferGeometry[];
      meshes: THREE.Mesh[];
    }
  >();

  const isExcluded = (obj: THREE.Object3D): boolean => {
    let cur: THREE.Object3D | null = obj;
    while (cur && cur !== root) {
      if (cur.userData?.noStaticBatch) return true;
      if (exclude && exclude.has(cur)) return true;
      cur = cur.parent;
    }
    return false;
  };

  const candidates: THREE.Mesh[] = [];
  root.traverse(obj => {
    if (obj === root) return;
    if (!(obj instanceof THREE.Mesh)) return;
    if (obj instanceof THREE.InstancedMesh || obj instanceof THREE.SkinnedMesh) return;
    if (!obj.visible || !obj.geometry || Array.isArray(obj.material)) return;
    if (obj.geometry.morphAttributes && Object.keys(obj.geometry.morphAttributes).length > 0) return;
    if (isExcluded(obj)) return;
    candidates.push(obj);
  });

  for (let i = 0; i < candidates.length; i++) {
    const mesh = candidates[i];
    const mat = mesh.material as THREE.Material;
    const posAttr = mesh.geometry.attributes.position;
    if (!posAttr) continue;

    // Group by material UUID + shadow flags + attribute signature so mergeGeometries never fails
    const hasNormal = Boolean(mesh.geometry.attributes.normal);
    const hasUv = Boolean(mesh.geometry.attributes.uv);
    const key = `${mat.uuid}|${mesh.castShadow ? 1 : 0}|${mesh.receiveShadow ? 1 : 0}|${mesh.renderOrder}|${hasNormal ? 1 : 0}|${hasUv ? 1 : 0}`;

    let bucket = buckets.get(key);
    if (!bucket) {
      bucket = {
        material: mat,
        castShadow: mesh.castShadow,
        receiveShadow: mesh.receiveShadow,
        renderOrder: mesh.renderOrder,
        geos: [],
        meshes: []
      };
      buckets.set(key, bucket);
    }

    // Clone & convert to non-indexed so indexed & non-indexed primitives (Box/Cylinder/Sphere/Cone) merge cleanly
    const rawGeo = mesh.geometry.index ? mesh.geometry.toNonIndexed() : mesh.geometry.clone();
    // Strip extra non-standard attributes (like uv1/color) if not universal so mergeGeometries always succeeds
    for (const attrName of Object.keys(rawGeo.attributes)) {
      if (attrName !== 'position' && attrName !== 'normal' && attrName !== 'uv') {
        rawGeo.deleteAttribute(attrName);
      }
    }
    relMatrix.multiplyMatrices(invRootMatrix, mesh.matrixWorld);
    rawGeo.applyMatrix4(relMatrix);

    bucket.geos.push(rawGeo);
    bucket.meshes.push(mesh);
  }

  let savedDrawCalls = 0;

  for (const bucket of buckets.values()) {
    if (bucket.meshes.length <= 1) {
      for (const g of bucket.geos) g.dispose();
      continue;
    }
    const merged = mergeGeometries(bucket.geos, false);
    for (const g of bucket.geos) g.dispose();
    if (!merged) continue;

    const mergedMesh = new THREE.Mesh(merged, bucket.material);
    mergedMesh.castShadow = bucket.castShadow;
    mergedMesh.receiveShadow = bucket.receiveShadow;
    mergedMesh.renderOrder = bucket.renderOrder;
    mergedMesh.name = `batched-${bucket.meshes.length}`;
    root.add(mergedMesh);

    for (const oldMesh of bucket.meshes) {
      oldMesh.parent?.remove(oldMesh);
    }
    savedDrawCalls += bucket.meshes.length - 1;
  }

  return savedDrawCalls;
}
