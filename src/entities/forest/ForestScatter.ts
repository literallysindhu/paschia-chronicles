import * as THREE from 'three';
import {
  distanceToForestPath,
  distanceToFrozenRiver,
  FOREST_CONFIG,
  sampleForestTerrainHeight,
  TRAIL_CURVE,
  WOOD_TUNING
} from '../../data/forestConfig';
import { SolidRegistry } from '../../game/Collision';
import { getPineMaps, getSnowMaps, getStoneWallMaps, getWoodMaps } from '../../game/Textures';

export interface ForestScatterResult {
  group: THREE.Group;
  snowFloorMat: THREE.MeshStandardMaterial;
  sunShaftMats: THREE.MeshBasicMaterial[];
  update(dt: number, elapsed: number, playerPos: THREE.Vector3, isPlayerInForest: boolean, warmth: number): void;
  setWarmth(warmth: number): void;
  onBirdFlush?: () => void;
}

interface PerchedBird {
  group: THREE.Group;
  wingL: THREE.Mesh;
  wingR: THREE.Mesh;
  perchPos: THREE.Vector3;
  state: 'perched' | 'flying' | 'returning';
  vel: THREE.Vector3;
  timer: number;
  phase: number;
}

interface BranchSnowPuff {
  x: number;
  y: number;
  z: number;
  vy: number;
  age: number;
  life: number;
}

function seeded01(seed: number): number {
  const x = Math.sin(seed * 127.1 + 311.7) * 43758.5453;
  return x - Math.floor(x);
}

/**
 * Injects a world-up normal snow blend into any MeshStandardMaterial so snow sits
 * naturally on upward-facing branches, rocks, logs, and stumps (no uniformly white models!).
 */
function applyWorldUpSnowBlend(mat: THREE.MeshStandardMaterial, threshold: number = WOOD_TUNING.snowTopThreshold, strength = 0.82) {
  mat.onBeforeCompile = shader => {
    shader.uniforms.uSnowThresh = { value: threshold };
    shader.uniforms.uSnowStrength = { value: strength };
    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>\nvarying vec3 vWorldNormalSnow;`
      )
      .replace(
        '#include <worldpos_vertex>',
        `#include <worldpos_vertex>
         vec3 nObj = objectNormal;
         #ifdef USE_INSTANCING
           mat3 instMat = mat3(instanceMatrix);
           nObj = normalize(instMat * nObj);
         #endif
         vWorldNormalSnow = normalize(mat3(modelMatrix) * nObj);`
      );
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>\nuniform float uSnowThresh;\nuniform float uSnowStrength;\nvarying vec3 vWorldNormalSnow;`
      )
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
         float snowAmt = smoothstep(uSnowThresh, uSnowThresh + 0.34, vWorldNormalSnow.y) * uSnowStrength;
         diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.91, 0.95, 0.99), snowAmt);`
      );
  };
  mat.customProgramCacheKey = () => `world-up-snow-${threshold.toFixed(2)}-${strength.toFixed(2)}`;
}

/**
 * Priority 3 & 4: High-density InstancedMesh winter forest with 6 proximity chunks, 2-level tree LOD,
 * 5 pine variants, birches, berry bushes, shrubs, dead logs, mossy snow rocks, stumps, ferns,
 * volumetric light shafts, ice-dust sparkles, branch snow puffs, flushing birds, deer silhouette & rabbit tracks.
 */
export function buildForestScatter(solids: SolidRegistry): ForestScatterResult {
  const group = new THREE.Group();
  const snowMaps = getSnowMaps(14, 14);
  const pineMaps = getPineMaps(2, 2);
  const woodMaps = getWoodMaps(2, 2);
  const stoneMaps = getStoneWallMaps(2, 2);

  // 1. Displaced snow terrain mesh covering z in [89.5, 206] with seamless seam at z = 89.5
  const terrainW = 124;
  const terrainD = 120;
  const terrainGeo = new THREE.PlaneGeometry(terrainW, terrainD, 84, 84);
  terrainGeo.rotateX(-Math.PI / 2);
  const tPos = terrainGeo.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < tPos.count; i++) {
    const wx = tPos.getX(i);
    const wz = tPos.getZ(i) + 149.5;
    tPos.setY(i, sampleForestTerrainHeight(wx, wz));
  }
  terrainGeo.computeVertexNormals();

  const snowFloorMat = new THREE.MeshStandardMaterial({
    color: 0xe6eff8,
    map: snowMaps.map,
    bumpMap: snowMaps.bumpMap,
    bumpScale: 0.04,
    roughness: 0.9
  });
  const terrainMesh = new THREE.Mesh(terrainGeo, snowFloorMat);
  terrainMesh.position.set(0, 0, 149.5);
  terrainMesh.receiveShadow = true;
  group.add(terrainMesh);

  // Shared materials with world-up snow accumulation
  const pineFolMat = new THREE.MeshStandardMaterial({ color: 0x1e4c36, map: pineMaps.map, roughness: 0.88 });
  applyWorldUpSnowBlend(pineFolMat, 0.36, 0.86);

  const snowLadenFolMat = new THREE.MeshStandardMaterial({ color: 0x245840, map: pineMaps.map, roughness: 0.86 });
  applyWorldUpSnowBlend(snowLadenFolMat, 0.22, 0.94);

  const trunkMat = new THREE.MeshStandardMaterial({ color: 0x4b3120, map: woodMaps.map, roughness: 0.9 });
  applyWorldUpSnowBlend(trunkMat, 0.65, 0.55);

  const birchBarkMat = new THREE.MeshStandardMaterial({ color: 0xe6e2d8, roughness: 0.78 });
  const rockMat = new THREE.MeshStandardMaterial({ color: 0x5c6662, map: stoneMaps.map, roughness: 0.92 });
  applyWorldUpSnowBlend(rockMat, 0.42, 0.88);

  const logMat = new THREE.MeshStandardMaterial({ color: 0x563925, map: woodMaps.map, roughness: 0.9 });
  applyWorldUpSnowBlend(logMat, 0.45, 0.85);

  const shrubMat = new THREE.MeshStandardMaterial({ color: 0x3b352c, roughness: 0.92 });
  applyWorldUpSnowBlend(shrubMat, 0.52, 0.72);

  const berryMat = new THREE.MeshStandardMaterial({ color: 0xb82628, roughness: 0.45 });
  const fernMat = new THREE.MeshStandardMaterial({ color: 0x2f5a3e, roughness: 0.88, side: THREE.DoubleSide });
  applyWorldUpSnowBlend(fernMat, 0.55, 0.5);

  const lodConeMat = new THREE.MeshStandardMaterial({ color: 0x214c38, roughness: 0.9 });
  applyWorldUpSnowBlend(lodConeMat, 0.35, 0.8);

  // Build 6 spatial chunk centers around TRAIL_CURVE
  const chunkCount = WOOD_TUNING.chunkCount;
  const chunkCenters: THREE.Vector3[] = [];
  const chunkHighGroups: THREE.Group[] = [];
  const chunkLodGroups: THREE.Group[] = [];
  for (let c = 0; c < chunkCount; c++) {
    const pt = TRAIL_CURVE.getPoint((c + 0.5) / chunkCount);
    chunkCenters.push(pt.clone());
    const hg = new THREE.Group();
    const lg = new THREE.Group();
    group.add(hg, lg);
    chunkHighGroups.push(hg);
    chunkLodGroups.push(lg);
  }

  const getChunkIndex = (x: number, z: number): number => {
    let best = 0;
    let bestSq = Infinity;
    for (let c = 0; c < chunkCount; c++) {
      const dx = x - chunkCenters[c].x;
      const dz = z - chunkCenters[c].z;
      const dSq = dx * dx + dz * dz;
      if (dSq < bestSq) {
        bestSq = dSq;
        best = c;
      }
    }
    return best;
  };

  // Precompute protected clear-zones around EVERY signboard, map board, arch, lantern & ingredient spot!
  const protectedZones: Array<{ x: number; z: number; treeRadius: number; detailRadius: number }> = [
    { x: FOREST_CONFIG.archPosition[0], z: FOREST_CONFIG.archPosition[2], treeRadius: 5.4, detailRadius: 3.4 },
    { x: FOREST_CONFIG.flavourAnchors.mapBoard[0], z: FOREST_CONFIG.flavourAnchors.mapBoard[1], treeRadius: 4.8, detailRadius: 2.8 },
    { x: FOREST_CONFIG.flavourAnchors.scarecrowSign[0], z: FOREST_CONFIG.flavourAnchors.scarecrowSign[1], treeRadius: 4.6, detailRadius: 2.6 },
    { x: FOREST_CONFIG.flavourAnchors.heartStone[0], z: FOREST_CONFIG.flavourAnchors.heartStone[1], treeRadius: 3.6, detailRadius: 2.2 },
    { x: FOREST_CONFIG.flavourAnchors.stoneShrine[0], z: FOREST_CONFIG.flavourAnchors.stoneShrine[1], treeRadius: 3.8, detailRadius: 2.2 }
  ];
  for (const sp of FOREST_CONFIG.signposts) {
    protectedZones.push({ x: sp.position[0], z: sp.position[1], treeRadius: 4.6, detailRadius: 2.6 });
  }
  for (const [lx, lz] of FOREST_CONFIG.lanternPositions) {
    protectedZones.push({ x: lx, z: lz, treeRadius: 3.1, detailRadius: 1.8 });
  }
  const allIngredientStops = [
    FOREST_CONFIG.stops.herbMeadow.spots,
    FOREST_CONFIG.stops.oldGarden.spots,
    FOREST_CONFIG.stops.frozenPond.spots,
    FOREST_CONFIG.stops.rootGrove.spots,
    FOREST_CONFIG.stops.hearthcapGrove.spots
  ];
  for (const spotList of allIngredientStops) {
    for (const [ix, iz] of spotList) {
      protectedZones.push({ x: ix, z: iz, treeRadius: 2.8, detailRadius: 1.6 });
    }
  }

  const isInsideProtectedZone = (x: number, z: number, forDetail = false): boolean => {
    for (let i = 0; i < protectedZones.length; i++) {
      const zObj = protectedZones[i];
      const r = forDetail ? zObj.detailRadius : zObj.treeRadius;
      const dx = x - zObj.x;
      const dz = z - zObj.z;
      if (dx * dx + dz * dz < r * r) return true;
    }
    return false;
  };

  // Clear-zone validator: NEVER clip trees/rocks onto trail, river, pond, stop clearings, signboards, lanterns, or ingredients!
  const pond = FOREST_CONFIG.stops.frozenPond;
  const placedTreeCoords: Array<readonly [number, number]> = [];
  const isClearForTree = (x: number, z: number, minPathClear = 3.7, minTreeSpacing = 2.35): boolean => {
    if (z < 91.5 || z > 202 || Math.abs(x) > 53) return false;
    if (distanceToForestPath(x, z) < minPathClear) return false;
    if (distanceToFrozenRiver(x, z) < 4.4) return false;
    if (isInsideProtectedZone(x, z, false)) return false;
    const pdx = (x - pond.center[0]) / (pond.pondRadiusX + 3.2);
    const pdz = (z - pond.center[1]) / (pond.pondRadiusZ + 3.2);
    if (pdx * pdx + pdz * pdz < 1.0) return false;
    // Keep stop clearings open for readability
    if (Math.hypot(x - FOREST_CONFIG.stops.herbMeadow.center[0], z - FOREST_CONFIG.stops.herbMeadow.center[1]) < 6.5) return false;
    if (Math.hypot(x - FOREST_CONFIG.stops.oldGarden.center[0], z - FOREST_CONFIG.stops.oldGarden.center[1]) < 6.2) return false;
    if (Math.hypot(x - FOREST_CONFIG.stops.rootGrove.center[0], z - FOREST_CONFIG.stops.rootGrove.center[1]) < 5.5) return false;
    if (Math.hypot(x - FOREST_CONFIG.stops.hearthcapGrove.center[0], z - FOREST_CONFIG.stops.hearthcapGrove.center[1]) < 5.2) return false;
    if (Math.hypot(x - FOREST_CONFIG.stops.lookoutHill.center[0], z - FOREST_CONFIG.stops.lookoutHill.center[1]) < 5.8) return false;
    if (Math.hypot(x - FOREST_CONFIG.stops.streamBridge.waterfallPos[0], z - FOREST_CONFIG.stops.streamBridge.waterfallPos[1]) < 7.5) return false;
    // Enforce natural tree-to-tree spacing so trunks never spawn merged together!
    const minSq = minTreeSpacing * minTreeSpacing;
    for (let i = 0; i < placedTreeCoords.length; i++) {
      const dx = x - placedTreeCoords[i][0];
      const dz = z - placedTreeCoords[i][1];
      if (dx * dx + dz * dz < minSq) return false;
    }
    return true;
  };

  // Collect per-chunk transforms for 5 pine variants + birches
  type PineKind = 'tall' | 'young' | 'leaning' | 'snowLaden' | 'brokenTop';
  interface TreePlacement {
    x: number;
    y: number;
    z: number;
    scale: number;
    rotY: number;
    leanX: number;
    leanZ: number;
    tint: number;
    kind: PineKind | 'birch';
  }
  const chunkTrees: TreePlacement[][] = Array.from({ length: chunkCount }, () => []);
  const branchPuffOrigins: THREE.Vector3[] = [];

  const totalPines =
    WOOD_TUNING.pineCounts.tall +
    WOOD_TUNING.pineCounts.young +
    WOOD_TUNING.pineCounts.leaning +
    WOOD_TUNING.pineCounts.snowLaden +
    WOOD_TUNING.pineCounts.brokenTop;

  const pickPineKind = (idx: number): PineKind => {
    const c = WOOD_TUNING.pineCounts;
    if (idx < c.tall) return 'tall';
    if (idx < c.tall + c.young) return 'young';
    if (idx < c.tall + c.young + c.leaning) return 'leaning';
    if (idx < c.tall + c.young + c.leaning + c.snowLaden) return 'snowLaden';
    return 'brokenTop';
  };

  let placedPines = 0;
  for (let attempt = 0; attempt < 4200 && placedPines < totalPines; attempt++) {
    const rx = (seeded01(attempt * 13 + 3) * 2 - 1) * 52;
    const rz = 92 + seeded01(attempt * 17 + 7) * 109;
    if (!isClearForTree(rx, rz, 3.85)) continue;
    const kind = pickPineKind(placedPines);
    const y = sampleForestTerrainHeight(rx, rz);
    const baseScale =
      kind === 'tall' ? 1.15 + seeded01(attempt * 29) * 0.42 :
      kind === 'young' ? 0.58 + seeded01(attempt * 31) * 0.28 :
      kind === 'leaning' ? 0.92 + seeded01(attempt * 37) * 0.3 :
      kind === 'snowLaden' ? 0.96 + seeded01(attempt * 41) * 0.34 :
      0.85 + seeded01(attempt * 43) * 0.25;
    const leanX = kind === 'leaning' ? (seeded01(attempt * 53) - 0.5) * 0.28 : (seeded01(attempt * 53) - 0.5) * 0.05;
    const leanZ = kind === 'leaning' ? (seeded01(attempt * 59) - 0.5) * 0.28 : (seeded01(attempt * 59) - 0.5) * 0.05;
    const ci = getChunkIndex(rx, rz);
    chunkTrees[ci].push({
      x: rx,
      y,
      z: rz,
      scale: baseScale,
      rotY: seeded01(attempt * 61) * Math.PI * 2,
      leanX,
      leanZ,
      tint: 0.88 + seeded01(attempt * 67) * 0.24,
      kind
    });
    if (placedPines % 22 === 0 && distanceToForestPath(rx, rz) < 10) {
      branchPuffOrigins.push(new THREE.Vector3(rx, y + 3.4 * baseScale, rz));
    }
    if (distanceToForestPath(rx, rz) < 13) {
      solids.addCircle(new THREE.Vector3(rx, y + 1.2, rz), 0.36 * baseScale, 3.5);
    }
    placedTreeCoords.push([rx, rz]);
    placedPines++;
  }

  // Birches (concentrated in Birch Grove near x < 0, z < 122 + scattered)
  let placedBirches = 0;
  for (let attempt = 0; attempt < 1400 && placedBirches < WOOD_TUNING.birchCount; attempt++) {
    const inGrove = placedBirches < WOOD_TUNING.birchCount * 0.6;
    const rx = inGrove ? -30 + seeded01(attempt * 19 + 11) * 32 : (seeded01(attempt * 23 + 5) * 2 - 1) * 48;
    const rz = inGrove ? 92 + seeded01(attempt * 29 + 13) * 28 : 93 + seeded01(attempt * 31 + 17) * 98;
    if (!isClearForTree(rx, rz, 3.4, 1.85)) continue;
    const y = sampleForestTerrainHeight(rx, rz);
    const scale = 0.82 + seeded01(attempt * 37) * 0.42;
    chunkTrees[getChunkIndex(rx, rz)].push({
      x: rx,
      y,
      z: rz,
      scale,
      rotY: seeded01(attempt * 41) * Math.PI * 2,
      leanX: (seeded01(attempt * 43) - 0.5) * 0.08,
      leanZ: (seeded01(attempt * 47) - 0.5) * 0.08,
      tint: 0.92 + seeded01(attempt * 53) * 0.14,
      kind: 'birch'
    });
    if (distanceToForestPath(rx, rz) < 12) {
      solids.addCircle(new THREE.Vector3(rx, y + 1.1, rz), 0.24 * scale, 3.2);
    }
    placedTreeCoords.push([rx, rz]);
    placedBirches++;
  }

  // Shared geometries for high-detail & LOD trees
  const trunkGeo = new THREE.CylinderGeometry(0.16, 0.28, 2.2, 6);
  const tier1Geo = new THREE.ConeGeometry(1.55, 2.45, 7);
  const tier2Geo = new THREE.ConeGeometry(1.18, 2.15, 7);
  const tier3Geo = new THREE.ConeGeometry(0.78, 1.75, 7);
  const lodTreeGeo = new THREE.ConeGeometry(1.55, 5.4, 5);
  const birchTrunkGeo = new THREE.CylinderGeometry(0.09, 0.15, 4.6, 6);
  const birchCanopyGeo = new THREE.IcosahedronGeometry(0.95, 0);

  const dummy = new THREE.Object3D();
  const colorTmp = new THREE.Color();

  // Build InstancedMeshes per chunk (High-Detail + Low-Detail LOD)
  for (let c = 0; c < chunkCount; c++) {
    const trees = chunkTrees[c];
    const pines = trees.filter(t => t.kind !== 'birch');
    const snowPines = pines.filter(t => t.kind === 'snowLaden');
    const regPines = pines.filter(t => t.kind !== 'snowLaden');
    const birches = trees.filter(t => t.kind === 'birch');

    if (pines.length > 0) {
      // Trunks (shared for all pines in chunk)
      const trunkInst = new THREE.InstancedMesh(trunkGeo, trunkMat, pines.length);
      // Low-detail LOD silhouette (1 cone per pine, shown when chunk is > 46m away)
      const lodInst = new THREE.InstancedMesh(lodTreeGeo, lodConeMat, pines.length);
      for (let i = 0; i < pines.length; i++) {
        const t = pines[i];
        dummy.position.set(t.x, t.y + 1.0 * t.scale, t.z);
        dummy.rotation.set(t.leanX, t.rotY, t.leanZ);
        dummy.scale.set(t.scale, t.scale * (t.kind === 'brokenTop' ? 1.2 : 1.0), t.scale);
        dummy.updateMatrix();
        trunkInst.setMatrixAt(i, dummy.matrix);

        dummy.position.set(t.x, t.y + 2.8 * t.scale, t.z);
        dummy.scale.set(t.scale, t.scale, t.scale);
        dummy.updateMatrix();
        lodInst.setMatrixAt(i, dummy.matrix);
      }
      trunkInst.instanceMatrix.needsUpdate = true;
      lodInst.instanceMatrix.needsUpdate = true;
      chunkHighGroups[c].add(trunkInst);
      chunkLodGroups[c].add(lodInst);
    }

    const populatePineFoliage = (list: TreePlacement[], mat: THREE.MeshStandardMaterial) => {
      if (list.length === 0) return;
      const t1 = new THREE.InstancedMesh(tier1Geo, mat, list.length);
      const t2 = new THREE.InstancedMesh(tier2Geo, mat, list.length);
      const t3 = new THREE.InstancedMesh(tier3Geo, mat, list.length);
      for (let i = 0; i < list.length; i++) {
        const p = list[i];
        const s = p.scale;
        const broken = p.kind === 'brokenTop';
        colorTmp.setRGB(p.tint, p.tint, p.tint);

        dummy.position.set(p.x, p.y + 2.1 * s, p.z);
        dummy.rotation.set(p.leanX, p.rotY, p.leanZ);
        dummy.scale.set(s, s, s);
        dummy.updateMatrix();
        t1.setMatrixAt(i, dummy.matrix);
        t1.setColorAt(i, colorTmp);

        dummy.position.set(p.x + p.leanZ * 0.4, p.y + 3.45 * s, p.z - p.leanX * 0.4);
        dummy.scale.set(s, s, s);
        dummy.updateMatrix();
        t2.setMatrixAt(i, dummy.matrix);
        t2.setColorAt(i, colorTmp);

        if (broken) {
          dummy.position.set(0, -20, 0);
          dummy.scale.setScalar(0.001);
        } else {
          dummy.position.set(p.x + p.leanZ * 0.8, p.y + 4.6 * s, p.z - p.leanX * 0.8);
          dummy.scale.set(s, s, s);
        }
        dummy.updateMatrix();
        t3.setMatrixAt(i, dummy.matrix);
        t3.setColorAt(i, colorTmp);
      }
      t1.instanceMatrix.needsUpdate = true;
      t2.instanceMatrix.needsUpdate = true;
      t3.instanceMatrix.needsUpdate = true;
      if (t1.instanceColor) t1.instanceColor.needsUpdate = true;
      if (t2.instanceColor) t2.instanceColor.needsUpdate = true;
      if (t3.instanceColor) t3.instanceColor.needsUpdate = true;
      chunkHighGroups[c].add(t1, t2, t3);
    };

    populatePineFoliage(regPines, pineFolMat);
    populatePineFoliage(snowPines, snowLadenFolMat);

    if (birches.length > 0) {
      const bTrunks = new THREE.InstancedMesh(birchTrunkGeo, birchBarkMat, birches.length);
      const bCrowns = new THREE.InstancedMesh(birchCanopyGeo, shrubMat, birches.length);
      for (let i = 0; i < birches.length; i++) {
        const b = birches[i];
        dummy.position.set(b.x, b.y + 2.25 * b.scale, b.z);
        dummy.rotation.set(b.leanX, b.rotY, b.leanZ);
        dummy.scale.set(b.scale, b.scale, b.scale);
        dummy.updateMatrix();
        bTrunks.setMatrixAt(i, dummy.matrix);

        dummy.position.set(b.x, b.y + 4.4 * b.scale, b.z);
        dummy.scale.set(b.scale * 1.1, b.scale * 0.72, b.scale * 1.1);
        dummy.updateMatrix();
        bCrowns.setMatrixAt(i, dummy.matrix);
      }
      bTrunks.instanceMatrix.needsUpdate = true;
      bCrowns.instanceMatrix.needsUpdate = true;
      chunkHighGroups[c].add(bTrunks, bCrowns);
    }
  }

  // 2. Ground detail InstancedMeshes: rocks, logs, stumps, bare shrubs, berry bushes, ferns, branches, rabbit tracks
  const placeDetailInst = (
    count: number,
    geo: THREE.BufferGeometry,
    mat: THREE.Material,
    seedBase: number,
    yOffset: number,
    minScale: number,
    maxScale: number,
    minPathDist = 2.45,
    flatLay = false
  ) => {
    const inst = new THREE.InstancedMesh(geo, mat, count);
    let idx = 0;
    for (let a = 0; a < count * 5 && idx < count; a++) {
      const rx = (seeded01(a * 11 + seedBase) * 2 - 1) * 50;
      const rz = 92 + seeded01(a * 19 + seedBase) * 106;
      if (distanceToForestPath(rx, rz) < minPathDist || distanceToFrozenRiver(rx, rz) < 3.1 || isInsideProtectedZone(rx, rz, true)) continue;
      const pdx = (rx - pond.center[0]) / (pond.pondRadiusX + 1.5);
      const pdz = (rz - pond.center[1]) / (pond.pondRadiusZ + 1.5);
      if (pdx * pdx + pdz * pdz < 1.0) continue;
      const ry = sampleForestTerrainHeight(rx, rz);
      const sc = minScale + seeded01(a * 23 + seedBase) * (maxScale - minScale);
      dummy.position.set(rx, ry + yOffset * sc, rz);
      dummy.rotation.set(flatLay ? Math.PI / 2 : 0, seeded01(a * 29 + seedBase) * Math.PI * 2, flatLay ? seeded01(a * 31) * 0.12 : 0);
      dummy.scale.set(sc, sc * (flatLay ? 1 : 0.75 + seeded01(a * 37) * 0.4), sc);
      dummy.updateMatrix();
      inst.setMatrixAt(idx++, dummy.matrix);
    }
    inst.count = idx;
    inst.instanceMatrix.needsUpdate = true;
    group.add(inst);
    return inst;
  };

  placeDetailInst(WOOD_TUNING.rockCount, new THREE.DodecahedronGeometry(0.55, 0), rockMat, 101, 0.22, 0.55, 1.85, 2.6);
  placeDetailInst(WOOD_TUNING.logCount, new THREE.CylinderGeometry(0.18, 0.22, 2.6, 6), logMat, 202, 0.14, 0.7, 1.4, 3.0, true);
  placeDetailInst(WOOD_TUNING.stumpCount, new THREE.CylinderGeometry(0.28, 0.34, 0.62, 7), logMat, 303, 0.26, 0.7, 1.3, 2.8);
  placeDetailInst(WOOD_TUNING.shrubCount, new THREE.IcosahedronGeometry(0.45, 0), shrubMat, 404, 0.25, 0.6, 1.5, 2.35);
  placeDetailInst(WOOD_TUNING.berryBushCount, new THREE.DodecahedronGeometry(0.18, 0), berryMat, 505, 0.34, 0.75, 1.25, 2.35);
  placeDetailInst(WOOD_TUNING.fernCount, new THREE.ConeGeometry(0.38, 0.32, 5), fernMat, 606, 0.12, 0.6, 1.35, 2.3);
  placeDetailInst(WOOD_TUNING.branchCount, new THREE.CylinderGeometry(0.03, 0.045, 1.25, 5), trunkMat, 707, 0.04, 0.65, 1.3, 2.15, true);

  // Rabbit tracks in the snow leading off the trail
  const trackGeo = new THREE.CircleGeometry(0.055, 6);
  trackGeo.rotateX(-Math.PI / 2);
  const trackMat = new THREE.MeshBasicMaterial({ color: 0xa3b7cc, transparent: true, opacity: 0.45, depthWrite: false });
  placeDetailInst(70, trackGeo, trackMat, 808, 0.038, 0.85, 1.15, 2.1);

  // 3. Distant silhouette ridge line around the north/east/west horizon (layered atmospheric depth!)
  const ridgeInst = new THREE.InstancedMesh(lodTreeGeo, new THREE.MeshStandardMaterial({ color: 0x1a2740, roughness: 0.95 }), WOOD_TUNING.distantRidgeTrees);
  for (let i = 0; i < WOOD_TUNING.distantRidgeTrees; i++) {
    const ang = -Math.PI * 0.12 + (i / (WOOD_TUNING.distantRidgeTrees - 1)) * Math.PI * 1.24;
    const rad = 64 + (i % 4) * 5.5;
    const rx = Math.cos(ang) * rad;
    const rz = 148 + Math.sin(ang) * rad;
    const sc = 1.9 + (i % 5) * 0.45;
    dummy.position.set(rx, 2.5 * sc - 0.8, rz);
    dummy.rotation.set(0, i * 0.7, 0);
    dummy.scale.set(sc * 1.2, sc * 1.35, sc * 1.2);
    dummy.updateMatrix();
    ridgeInst.setMatrixAt(i, dummy.matrix);
  }
  ridgeInst.instanceMatrix.needsUpdate = true;
  group.add(ridgeInst);

  // 4. Volumetric light shafts (3 subtle additive cones through the canopy) + sparkling ice dust inside them!
  const sunShaftMats: THREE.MeshBasicMaterial[] = [];
  const shaftSpots: Array<[number, number, number]> = [
    [26, 0, 112],   // Sunny Clearing
    [20, 0, 182],   // Frozen Pond
    [-18, 0, 105]   // Birch Grove / Lookout Ridge
  ];
  const dustCount = 48;
  const dustGeo = new THREE.OctahedronGeometry(0.026, 0);
  const dustMat = new THREE.MeshBasicMaterial({ color: 0xdcf0ff, transparent: true, opacity: 0.72 });
  const dustInst = new THREE.InstancedMesh(dustGeo, dustMat, dustCount);
  dustInst.frustumCulled = false;
  group.add(dustInst);

  for (const [sx, , sz] of shaftSpots) {
    const sy = sampleForestTerrainHeight(sx, sz);
    const mat = new THREE.MeshBasicMaterial({
      color: 0xd4e6ff,
      transparent: true,
      opacity: WOOD_TUNING.sunShaftOpacity,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide
    });
    sunShaftMats.push(mat);
    const cone = new THREE.Mesh(new THREE.ConeGeometry(3.8, 13.5, 14, 1, true), mat);
    cone.position.set(sx, sy + 6.2, sz);
    cone.rotation.z = 0.22;
    cone.rotation.x = -0.14;
    group.add(cone);
  }

  // 5. Occasional drifting snow puffs falling off pine branches
  const puffCount = 18;
  const puffInst = new THREE.InstancedMesh(
    new THREE.SphereGeometry(0.06, 5, 4),
    new THREE.MeshBasicMaterial({ color: 0xf0f6ff, transparent: true, opacity: 0.65, depthWrite: false }),
    puffCount
  );
  puffInst.frustumCulled = false;
  group.add(puffInst);
  const branchPuffs: BranchSnowPuff[] = [];
  for (let i = 0; i < puffCount; i++) {
    branchPuffs.push({ x: 0, y: -20, z: 0, vy: -0.7, age: i * 0.45, life: 2.6 + (i % 4) * 0.5 });
  }

  // 6. Ambient Wildlife: 6 perched birds that take off when player gets close + distant deer silhouette!
  const birds: PerchedBird[] = [];
  const birdBodyGeo = new THREE.SphereGeometry(0.09, 7, 5);
  const birdWingGeo = new THREE.BoxGeometry(0.18, 0.02, 0.08);
  const cardinalMat = new THREE.MeshStandardMaterial({ color: 0xc9302c, roughness: 0.6 });
  const jayMat = new THREE.MeshStandardMaterial({ color: 0x457bb8, roughness: 0.6 });
  const birdSpots: Array<[number, number]> = [
    [16, 104], [34, 138], [28, 170], [-6, 180], [-36, 152], [-26, 114]
  ];
  for (let i = 0; i < birdSpots.length; i++) {
    const [bx, bz] = birdSpots[i];
    const by = sampleForestTerrainHeight(bx, bz) + 2.5 + (i % 2) * 0.7;
    const bg = new THREE.Group();
    const bMat = i % 2 === 0 ? cardinalMat : jayMat;
    const body = new THREE.Mesh(birdBodyGeo, bMat);
    const wingL = new THREE.Mesh(birdWingGeo, bMat);
    wingL.position.set(-0.1, 0.02, 0);
    const wingR = new THREE.Mesh(birdWingGeo, bMat);
    wingR.position.set(0.1, 0.02, 0);
    bg.add(body, wingL, wingR);
    bg.position.set(bx, by, bz);
    group.add(bg);
    birds.push({
      group: bg,
      wingL,
      wingR,
      perchPos: new THREE.Vector3(bx, by, bz),
      state: 'perched',
      vel: new THREE.Vector3(),
      timer: 0,
      phase: i * 1.4
    });
  }

  // Distant peaceful deer silhouette across the Frozen Pond
  const deerGroup = new THREE.Group();
  const deerMat = new THREE.MeshStandardMaterial({ color: 0x3b3536, roughness: 0.9 });
  const dBody = new THREE.Mesh(new THREE.CapsuleGeometry(0.28, 0.78, 4, 8), deerMat);
  dBody.rotation.z = Math.PI / 2;
  dBody.position.y = 0.95;
  const dNeck = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.15, 0.62, 6), deerMat);
  dNeck.position.set(0.45, 1.32, 0);
  dNeck.rotation.z = -0.35;
  const dHead = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.18, 0.18), deerMat);
  dHead.position.set(0.62, 1.62, 0);
  deerGroup.add(dBody, dNeck, dHead);
  for (const [lx, lz] of [[-0.32, -0.14], [-0.32, 0.14], [0.32, -0.14], [0.32, 0.14]] as [number, number][]) {
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.035, 0.92, 5), deerMat);
    leg.position.set(lx, 0.46, lz);
    deerGroup.add(leg);
  }
  const doePos = FOREST_CONFIG.stops.frozenPond.doePos;
  deerGroup.position.set(doePos[0], sampleForestTerrainHeight(doePos[0], doePos[1]), doePos[1]);
  deerGroup.rotation.y = -2.2;
  group.add(deerGroup);

  const result: ForestScatterResult = {
    group,
    snowFloorMat,
    sunShaftMats,
    setWarmth(warmth: number) {
      const bright = THREE.MathUtils.clamp(0.32 + warmth * 0.68, 0.28, 1);
      snowFloorMat.color.setHex(0xc4d3e6).lerp(new THREE.Color(0xedf4fc), bright);
      for (const m of sunShaftMats) {
        m.opacity = 0.03 + bright * (WOOD_TUNING.sunShaftOpacity - 0.02);
      }
    },
    update(dt: number, elapsed: number, playerPos: THREE.Vector3, isPlayerInForest: boolean, _warmth: number) {
      // Proximity chunk activation & 2-level tree LOD
      const activeSq = WOOD_TUNING.chunkActiveRadius * WOOD_TUNING.chunkActiveRadius;
      const lodSq = WOOD_TUNING.lodNearRadius * WOOD_TUNING.lodNearRadius;
      for (let c = 0; c < chunkCount; c++) {
        const dSq = chunkCenters[c].distanceToSquared(playerPos);
        const visible = !isPlayerInForest ? c === 0 || c === 5 : dSq < activeSq * 1.45;
        if (!visible) {
          chunkHighGroups[c].visible = false;
          chunkLodGroups[c].visible = false;
        } else if (dSq < lodSq) {
          chunkHighGroups[c].visible = true;
          chunkLodGroups[c].visible = false;
        } else {
          chunkHighGroups[c].visible = false;
          chunkLodGroups[c].visible = true;
        }
      }

      if (!isPlayerInForest) return;

      // Sparkling ice dust in the 3 canopy light shafts
      for (let i = 0; i < dustCount; i++) {
        const [sx, , sz] = shaftSpots[i % shaftSpots.length];
        const ang = elapsed * 0.4 + i * 1.1;
        const rad = 0.4 + (i % 7) * 0.42;
        const y = 0.6 + ((elapsed * 0.22 + i * 0.37) % 5.4);
        dummy.position.set(sx + Math.cos(ang) * rad, y, sz + Math.sin(ang) * rad);
        dummy.rotation.set(elapsed, ang, 0);
        dummy.scale.setScalar(0.65 + Math.sin(elapsed * 3.5 + i) * 0.35);
        dummy.updateMatrix();
        dustInst.setMatrixAt(i, dummy.matrix);
      }
      dustInst.instanceMatrix.needsUpdate = true;

      // Occasional drifting snow puffs falling from pine branches
      if (branchPuffOrigins.length > 0) {
        for (let i = 0; i < puffCount; i++) {
          const p = branchPuffs[i];
          p.age += dt;
          if (p.age >= p.life) {
            const orig = branchPuffOrigins[(i + Math.floor(elapsed)) % branchPuffOrigins.length];
            p.x = orig.x + Math.sin(i * 3.1) * 0.6;
            p.y = orig.y;
            p.z = orig.z + Math.cos(i * 2.7) * 0.6;
            p.age = 0;
          }
          const t = p.age / p.life;
          dummy.position.set(p.x + Math.sin(elapsed * 1.6 + i) * 0.25, p.y - t * 2.8, p.z);
          dummy.rotation.set(0, 0, 0);
          dummy.scale.setScalar(Math.sin(t * Math.PI) * 1.15);
          dummy.updateMatrix();
          puffInst.setMatrixAt(i, dummy.matrix);
        }
        puffInst.instanceMatrix.needsUpdate = true;
      }

      // Flushing branch birds when player walks close (< 8m)
      for (let i = 0; i < birds.length; i++) {
        const b = birds[i];
        if (b.state === 'perched') {
          b.wingL.rotation.z = 0;
          b.wingR.rotation.z = 0;
          if (playerPos.distanceToSquared(b.perchPos) < 8.0 * 8.0) {
            b.state = 'flying';
            b.timer = 0;
            const away = b.perchPos.clone().sub(playerPos).setY(0).normalize();
            b.vel.set(away.x * 5.2, 2.4, away.z * 5.2);
            result.onBirdFlush?.();
          }
        } else if (b.state === 'flying') {
          b.timer += dt;
          b.group.position.addScaledVector(b.vel, dt);
          b.vel.y = Math.max(0.2, b.vel.y - dt * 0.6);
          const flap = Math.sin(elapsed * 22 + b.phase) * 0.85;
          b.wingL.rotation.z = flap;
          b.wingR.rotation.z = -flap;
          if (b.timer > 3.8) {
            b.state = 'returning';
            b.timer = 0;
          }
        } else {
          b.group.position.lerp(b.perchPos, dt * 0.9);
          const flap = Math.sin(elapsed * 14 + b.phase) * 0.55;
          b.wingL.rotation.z = flap;
          b.wingR.rotation.z = -flap;
          if (b.group.position.distanceToSquared(b.perchPos) < 0.08) {
            b.group.position.copy(b.perchPos);
            b.state = 'perched';
          }
        }
      }

      // Gentle breathing / head sway on distant deer silhouette
      dHead.rotation.y = Math.sin(elapsed * 0.65) * 0.25;
    }
  };

  return result;
}
