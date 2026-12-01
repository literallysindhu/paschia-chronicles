import * as THREE from 'three';
import {
  distanceToFrozenRiver,
  FOREST_CONFIG,
  RIVER_CURVE
} from '../../data/forestConfig';
import { SolidRegistry } from '../../game/Collision';
import { getGlowHaloTexture, getStoneWallMaps, getWoodMaps } from '../../game/Textures';
import { createLayeredIceMaterial, IceSurfaceQuery, ThinIceZone } from './IceSurface';
import { buildHybridWaterfall, WaterfallResult } from './Waterfall';

export interface ForestWaterSystemResult {
  group: THREE.Group;
  waterfall: WaterfallResult;
  /** Environmental discovery: large icicle on the Frozen Pond shore that cracks open the lake ice. */
  iceHoleInteractable: THREE.Object3D;
  isIceHoleCracked(): boolean;
  crackIceHole(): boolean;
  /** Plays the animated icicle fracture (vibration, splitting fragments, opening reveal) over ~1.4s. */
  playIcicleFracture(onCracked?: () => void): boolean;
  /** Restores broken/intact state immediately (used on save-load and new-game reset). */
  setIceHoleCrackedImmediate(cracked: boolean): void;
  sampleIceSurface(pos: THREE.Vector3): IceSurfaceQuery;
  update(dt: number, elapsed: number, warmth: number): void;
}

/**
 * Priority 2: Unified Pinewhistle Wood Water System.
 * - Winding Frozen River along RIVER_CURVE crossing the trail twice:
 *   1) Wooden Plank Bridge at (-14, 178) with arched deck & solid guardrails
 *   2) Stepping-Stone & Thick-Ice Crossing at (36, 158)
 * - Walkable Frozen Pond at (20, 184) with reeds, wooden dock, Murph paw prints, and thin-ice soft-barrier patches
 * - Hybrid Frozen-and-Flowing Waterfall at (-16, 194)
 * - Optional interactive ice-cracking pool at (26.2, 177.8)
 * - Subtle breath/steam wisps rising over unfrozen stream water
 */
export function buildForestWaterSystem(solids: SolidRegistry): ForestWaterSystemResult {
  const group = new THREE.Group();
  const woodMaps = getWoodMaps(2, 2);
  const stoneMaps = getStoneWallMaps(2, 2);

  const thickIceMat = createLayeredIceMaterial(false);
  const thinIceMat = createLayeredIceMaterial(true);

  const woodMat = new THREE.MeshStandardMaterial({ color: 0x6f4a2e, map: woodMaps.map, roughness: 0.82 });
  const darkWoodMat = new THREE.MeshStandardMaterial({ color: 0x482d1a, map: woodMaps.map, roughness: 0.86 });
  const stoneMat = new THREE.MeshStandardMaterial({ color: 0x767f8c, map: stoneMaps.map, roughness: 0.88 });
  const snowBankMat = new THREE.MeshStandardMaterial({ color: 0xedf4fc, roughness: 0.84 });
  const reedMat = new THREE.MeshStandardMaterial({ color: 0x7b6a48, roughness: 0.9 });

  // 1. Winding Frozen River ribbon along RIVER_CURVE
  const riverSegs = 64;
  const riverHalfW = 2.65;
  const rPos: number[] = [];
  const rUv: number[] = [];
  const rIdx: number[] = [];
  const up = new THREE.Vector3(0, 1, 0);
  const right = new THREE.Vector3();

  for (let i = 0; i <= riverSegs; i++) {
    const u = i / riverSegs;
    const pt = RIVER_CURVE.getPoint(u);
    const tan = RIVER_CURVE.getTangent(u).setY(0).normalize();
    right.crossVectors(tan, up).normalize();

    const widthJitter = riverHalfW + Math.sin(u * Math.PI * 5) * 0.45;
    rPos.push(
      pt.x - right.x * widthJitter, 0.025, pt.z - right.z * widthJitter,
      pt.x + right.x * widthJitter, 0.025, pt.z + right.z * widthJitter
    );
    rUv.push(0, u * 12, 1, u * 12);
    if (i < riverSegs) {
      const b = i * 2;
      rIdx.push(b, b + 2, b + 1, b + 1, b + 2, b + 3);
    }
  }
  const riverGeo = new THREE.BufferGeometry();
  riverGeo.setAttribute('position', new THREE.Float32BufferAttribute(rPos, 3));
  riverGeo.setAttribute('uv', new THREE.Float32BufferAttribute(rUv, 2));
  riverGeo.setIndex(rIdx);
  riverGeo.computeVertexNormals();
  const riverMesh = new THREE.Mesh(riverGeo, thickIceMat);
  group.add(riverMesh);

  // Snow drifts piled cleanly along both river banks (InstancedMesh = 1 draw call!)
  const driftCount = 46;
  const driftGeo = new THREE.SphereGeometry(1, 9, 7);
  const driftInst = new THREE.InstancedMesh(driftGeo, snowBankMat, driftCount);
  const dummy = new THREE.Object3D();
  for (let i = 0; i < driftCount; i++) {
    const u = (i + 0.5) / driftCount;
    const pt = RIVER_CURVE.getPoint(u);
    const tan = RIVER_CURVE.getTangent(u).setY(0).normalize();
    right.crossVectors(tan, up).normalize();
    const side = i % 2 === 0 ? -1 : 1;
    // Skip right on the trail bridge & stepping-stone crossing
    if (Math.hypot(pt.x - (-14), pt.z - 178) < 4.5 || Math.hypot(pt.x - 36, pt.z - 158) < 4.0) {
      dummy.position.set(0, -10, 0);
      dummy.scale.setScalar(0.01);
    } else {
      dummy.position.set(pt.x + right.x * side * 3.15, 0.14, pt.z + right.z * side * 3.15);
      dummy.rotation.set(0, Math.atan2(tan.x, tan.z), 0);
      dummy.scale.set(1.25 + (i % 3) * 0.35, 0.32 + (i % 2) * 0.12, 1.85);
    }
    dummy.updateMatrix();
    driftInst.setMatrixAt(i, dummy.matrix);
  }
  driftInst.instanceMatrix.needsUpdate = true;
  group.add(driftInst);

  // 2. Crossing 2: Wooden Plank Bridge at (-14, 178) with arched deck & solid railings
  const bridgeGroup = new THREE.Group();
  bridgeGroup.position.set(-14, 0, 178);
  const plankCount = 15;
  for (let i = 0; i < plankCount; i++) {
    const t = (i / (plankCount - 1)) * 2 - 1; // -1..1
    const bx = t * 3.9;
    const by = 0.14 + Math.cos(t * Math.PI * 0.5) ** 2 * 0.28;
    const plank = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.1, 3.8), i % 2 === 0 ? woodMat : darkWoodMat);
    plank.position.set(bx, by, 0);
    plank.castShadow = true;
    plank.receiveShadow = true;
    bridgeGroup.add(plank);
  }
  for (const rz of [-1.82, 1.82]) {
    for (const rx of [-3.6, -1.8, 0, 1.8, 3.6]) {
      const py = 0.14 + Math.cos((rx / 4.2) * Math.PI * 0.5) ** 2 * 0.28;
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.09, 1.05, 8), darkWoodMat);
      post.position.set(rx, py + 0.52, rz);
      bridgeGroup.add(post);
    }
    const rail = new THREE.Mesh(new THREE.BoxGeometry(7.6, 0.1, 0.1), woodMat);
    rail.position.set(0, 1.24, rz);
    bridgeGroup.add(rail);
    solids.addBox(new THREE.Vector3(-14, 0.9, 178 + rz), new THREE.Vector3(7.6, 1.2, 0.22), 0);
  }
  group.add(bridgeGroup);

  // 3. Crossing 1: Stepping-Stone & Walkable Ice Crossing at (36, 158)
  const steppingStones: Array<[number, number, number]> = [
    [35.2, 155.4, 0.65],
    [36.3, 156.6, 0.72],
    [35.6, 158.0, 0.76],
    [36.5, 159.3, 0.68],
    [35.5, 160.5, 0.62]
  ];
  for (const [sx, sz, sr] of steppingStones) {
    const st = new THREE.Mesh(new THREE.CylinderGeometry(sr, sr * 1.12, 0.18, 9), stoneMat);
    st.position.set(sx, 0.05, sz);
    st.receiveShadow = true;
    group.add(st);
  }

  // 4. Skate-able Frozen Pond at (20, 184) with reeds, wooden dock & Murph's paw prints!
  const pond = FOREST_CONFIG.stops.frozenPond;
  const [px, pz] = pond.center;
  const pondGeo = new THREE.CircleGeometry(1, 36);
  pondGeo.rotateX(-Math.PI / 2);
  pondGeo.scale(pond.pondRadiusX, 1, pond.pondRadiusZ);
  const pondMesh = new THREE.Mesh(pondGeo, thickIceMat);
  pondMesh.position.set(px, 0.028, pz);
  group.add(pondMesh);

  // Wooden dock jutting onto the south shore of the Frozen Pond
  const dockGroup = new THREE.Group();
  dockGroup.position.set(pond.dockPos[0], 0, pond.dockPos[1]);
  for (let i = 0; i < 6; i++) {
    const dp = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.1, 0.42), woodMat);
    dp.position.set(0, 0.16, i * 0.48);
    dp.receiveShadow = true;
    dockGroup.add(dp);
  }
  for (const dx of [-1.05, 1.05]) {
    for (const dz of [0.2, 2.3]) {
      const piling = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.1, 0.85, 8), darkWoodMat);
      piling.position.set(dx, 0.36, dz);
      dockGroup.add(piling);
    }
  }
  group.add(dockGroup);

  // Reeds poking through the frosted edges of the Frozen Pond (InstancedMesh)
  const reedCount = 72;
  const reedGeo = new THREE.CylinderGeometry(0.014, 0.022, 0.95, 5);
  const reedInst = new THREE.InstancedMesh(reedGeo, reedMat, reedCount);
  for (let i = 0; i < reedCount; i++) {
    const ang = (i / reedCount) * Math.PI * 2;
    const radJitter = 0.94 + (i % 5) * 0.03;
    const rx = px + Math.cos(ang) * pond.pondRadiusX * radJitter;
    const rz = pz + Math.sin(ang) * pond.pondRadiusZ * radJitter;
    // Leave dock entrance clear
    if (Math.hypot(rx - pond.dockPos[0], rz - pond.dockPos[1]) < 2.2) {
      dummy.position.set(0, -10, 0);
      dummy.scale.setScalar(0.01);
    } else {
      dummy.position.set(rx, 0.44, rz);
      dummy.rotation.set(((i % 5) - 2) * 0.08, ang, ((i % 3) - 1) * 0.1);
      dummy.scale.set(1, 0.75 + (i % 4) * 0.18, 1);
    }
    dummy.updateMatrix();
    reedInst.setMatrixAt(i, dummy.matrix);
  }
  reedInst.instanceMatrix.needsUpdate = true;
  group.add(reedInst);

  // Murph's tiny fox paw prints leading across the Frozen Pond!
  const pawCount = 24;
  const pawGeo = new THREE.CircleGeometry(0.055, 7);
  pawGeo.rotateX(-Math.PI / 2);
  const pawMat = new THREE.MeshBasicMaterial({ color: 0xe6f2ff, transparent: true, opacity: 0.65, depthWrite: false });
  const pawInst = new THREE.InstancedMesh(pawGeo, pawMat, pawCount);
  for (let i = 0; i < pawCount; i++) {
    const t = i / (pawCount - 1);
    const fx = THREE.MathUtils.lerp(px - 4.2, px + 5.2, t);
    const fz = pz - 2.6 + Math.sin(t * Math.PI * 1.6) * 2.1 + (i % 2 === 0 ? -0.09 : 0.09);
    dummy.position.set(fx, 0.04, fz);
    dummy.rotation.set(0, 0, 0);
    dummy.scale.set(1, 1, 1.35);
    dummy.updateMatrix();
    pawInst.setMatrixAt(i, dummy.matrix);
  }
  pawInst.instanceMatrix.needsUpdate = true;
  group.add(pawInst);

  // 5. Thin-ice soft barrier patches (visibly darker/clearer with extra cracks!)
  const thinZones: ThinIceZone[] = [
    { x: px + 3.6, z: pz + 2.8, radius: 2.35 },
    { x: px - 4.8, z: pz + 2.2, radius: 2.1 },
    { x: 6.5, z: 165.4, radius: 1.9 }
  ];
  for (const tz of thinZones) {
    const patch = new THREE.Mesh(new THREE.CircleGeometry(tz.radius, 20), thinIceMat);
    patch.rotation.x = -Math.PI / 2;
    patch.position.set(tz.x, 0.036, tz.z);
    group.add(patch);
  }

  // 6. Environmental discovery: Large Frozen-Lake Icicle near Frozen Pond shore (26.2, 177.8)
  const iceHoleGroup = new THREE.Group();
  iceHoleGroup.name = 'forest-ice-hole';
  iceHoleGroup.position.set(pond.iceHolePos[0], 0.04, pond.iceHolePos[1]);

  // Irregular frost-rimmed ice opening frame
  const holeRim = new THREE.Mesh(new THREE.RingGeometry(0.56, 0.88, 14), snowBankMat);
  holeRim.rotation.x = -Math.PI / 2;
  iceHoleGroup.add(holeRim);

  const intactCap = new THREE.Mesh(new THREE.CircleGeometry(0.62, 14), thinIceMat);
  intactCap.rotation.x = -Math.PI / 2;
  intactCap.position.y = 0.008;
  iceHoleGroup.add(intactCap);

  // Deep cold blue-green lake water revealed once the icicle fractures
  const openWater = new THREE.Mesh(
    new THREE.CircleGeometry(0.56, 16),
    new THREE.MeshStandardMaterial({
      color: 0x0d364d,
      emissive: 0x082538,
      emissiveIntensity: 0.45,
      roughness: 0.08,
      metalness: 0.35
    })
  );
  openWater.rotation.x = -Math.PI / 2;
  openWater.position.y = 0.004;
  openWater.visible = false;
  iceHoleGroup.add(openWater);

  // Sculpted crystalline icicle formation jutting naturally from the frozen lake edge
  const icicleCrystalMat = new THREE.MeshStandardMaterial({
    color: 0xcbeeff,
    emissive: 0x3b7ca8,
    emissiveIntensity: 0.22,
    roughness: 0.14,
    metalness: 0.12,
    transparent: true,
    opacity: 0.9
  });
  const icicleSpireGroup = new THREE.Group();
  icicleSpireGroup.position.set(0, 0.02, 0);

  const mainSpire = new THREE.Mesh(new THREE.ConeGeometry(0.24, 1.38, 7), icicleCrystalMat);
  mainSpire.position.set(0, 0.68, 0);
  mainSpire.rotation.set(0.08, 0.3, -0.06);
  mainSpire.castShadow = true;
  icicleSpireGroup.add(mainSpire);

  const sideSpires: Array<[number, number, number, number, number, number]> = [
    [-0.19, 0.36, 0.12, 0.11, 0.74, 0.24],
    [0.18, 0.31, -0.08, 0.1, 0.64, -0.22],
    [0.06, 0.26, 0.19, 0.085, 0.54, 0.16],
    [-0.1, 0.22, -0.17, 0.08, 0.46, -0.18]
  ];
  for (const [sx, sy, sz, sr, sh, rz] of sideSpires) {
    const sMesh = new THREE.Mesh(new THREE.ConeGeometry(sr, sh, 6), icicleCrystalMat);
    sMesh.position.set(sx, sy, sz);
    sMesh.rotation.set(rz * 0.45, sx * 4, rz);
    icicleSpireGroup.add(sMesh);
  }
  iceHoleGroup.add(icicleSpireGroup);

  // Pre-built broken stump + 8 animated fracture shards (reused cleanly, zero runtime allocations)
  const brokenStumpGroup = new THREE.Group();
  brokenStumpGroup.visible = false;
  for (let i = 0; i < 6; i++) {
    const ang = (i / 6) * Math.PI * 2 + 0.25;
    const jagged = new THREE.Mesh(new THREE.ConeGeometry(0.11, 0.24 + (i % 2) * 0.09, 5), icicleCrystalMat);
    jagged.position.set(Math.cos(ang) * 0.58, 0.09, Math.sin(ang) * 0.58);
    jagged.rotation.set(Math.sin(ang) * 0.38, ang, -Math.cos(ang) * 0.38);
    brokenStumpGroup.add(jagged);
  }
  iceHoleGroup.add(brokenStumpGroup);

  interface FractureShard {
    mesh: THREE.Mesh;
    startPos: THREE.Vector3;
    vel: THREE.Vector3;
    rotVel: THREE.Vector3;
    restPos: THREE.Vector3;
  }
  const fractureShards: FractureShard[] = [];
  const shardGeo = new THREE.OctahedronGeometry(0.1, 0);
  for (let i = 0; i < 8; i++) {
    const ang = (i / 8) * Math.PI * 2 + 0.18;
    const mesh = new THREE.Mesh(shardGeo, icicleCrystalMat);
    mesh.scale.set(1.25, 0.48 + (i % 3) * 0.25, 0.85);
    mesh.visible = false;
    iceHoleGroup.add(mesh);
    fractureShards.push({
      mesh,
      startPos: new THREE.Vector3(Math.cos(ang) * 0.12, 0.35 + (i % 4) * 0.22, Math.sin(ang) * 0.12),
      vel: new THREE.Vector3(Math.cos(ang) * (0.9 + (i % 3) * 0.25), 1.35 + (i % 2) * 0.55, Math.sin(ang) * (0.9 + (i % 3) * 0.25)),
      rotVel: new THREE.Vector3(4.2 + i * 0.7, 3.1 + i * 0.5, -3.6 - i * 0.4),
      restPos: new THREE.Vector3(Math.cos(ang) * (0.72 + (i % 3) * 0.14), 0.045, Math.sin(ang) * (0.72 + (i % 3) * 0.14))
    });
  }

  // Generous invisible interaction collider covering both the icicle spire and ice surface
  const hitProxy = new THREE.Mesh(
    new THREE.CylinderGeometry(0.68, 0.78, 1.55, 8),
    new THREE.MeshBasicMaterial({ visible: false })
  );
  hitProxy.position.y = 0.75;
  iceHoleGroup.add(hitProxy);
  group.add(iceHoleGroup);

  let iceHoleCracked = false;
  let fractureAnimating = false;
  let fractureElapsed = 0;
  let fractureCallback: (() => void) | undefined;
  const FRACTURE_SHAKE_SEC = 0.28;
  const FRACTURE_TOTAL_SEC = 1.38;

  const applyCrackedVisual = (cracked: boolean) => {
    iceHoleCracked = cracked;
    fractureAnimating = false;
    fractureElapsed = 0;
    fractureCallback = undefined;
    icicleSpireGroup.visible = !cracked;
    icicleSpireGroup.position.set(0, 0.02, 0);
    icicleSpireGroup.rotation.set(0, 0, 0);
    icicleSpireGroup.scale.setScalar(1);
    intactCap.visible = !cracked;
    openWater.visible = cracked;
    brokenStumpGroup.visible = cracked;
    for (let i = 0; i < fractureShards.length; i++) {
      const sh = fractureShards[i];
      sh.mesh.visible = cracked;
      if (cracked) {
        sh.mesh.position.copy(sh.restPos);
        sh.mesh.rotation.set(0.4 + i, i * 1.1, 0.2);
      }
    }
  };

  // 7. Hybrid Frozen-and-Flowing Waterfall at (-16, 194)
  const waterfall = buildHybridWaterfall(FOREST_CONFIG.stops.streamBridge.waterfallPos, solids);
  group.add(waterfall.group);

  // 8. Subtle breath/steam wisps rising over the unfrozen waterfall stream & cracked pool
  const steamTex = getGlowHaloTexture('rgba(232,245,255,0.28)', 'rgba(210,232,250,0.0)');
  const steamSprites: Array<{ sprite: THREE.Sprite; base: THREE.Vector3; phase: number }> = [];
  const steamBases = [
    new THREE.Vector3(-15.5, 0.15, 191.5),
    new THREE.Vector3(-14.2, 0.15, 186.5),
    new THREE.Vector3(pond.iceHolePos[0], 0.12, pond.iceHolePos[1])
  ];
  for (let i = 0; i < steamBases.length; i++) {
    const sp = new THREE.Sprite(
      new THREE.SpriteMaterial({ map: steamTex, transparent: true, opacity: 0.22, depthWrite: false })
    );
    sp.position.copy(steamBases[i]);
    sp.scale.set(1.1, 1.1, 1);
    group.add(sp);
    steamSprites.push({ sprite: sp, base: steamBases[i], phase: i * 1.9 });
  }

  return {
    group,
    waterfall,
    iceHoleInteractable: iceHoleGroup,
    isIceHoleCracked: () => iceHoleCracked,
    crackIceHole(): boolean {
      if (iceHoleCracked) return false;
      applyCrackedVisual(true);
      return true;
    },
    playIcicleFracture(onCracked?: () => void): boolean {
      if (iceHoleCracked || fractureAnimating) return false;
      iceHoleCracked = true;
      fractureAnimating = true;
      fractureElapsed = 0;
      fractureCallback = onCracked;
      for (let i = 0; i < fractureShards.length; i++) {
        fractureShards[i].mesh.visible = false;
        fractureShards[i].mesh.position.copy(fractureShards[i].startPos);
      }
      return true;
    },
    setIceHoleCrackedImmediate(cracked: boolean) {
      applyCrackedVisual(cracked);
    },
    sampleIceSurface(pos: THREE.Vector3): IceSurfaceQuery {
      if (pos.z < 140) return { onThickIce: false, onThinIce: false, pushX: 0, pushZ: 0 };

      // Check thin-ice soft barrier zones first
      for (let i = 0; i < thinZones.length; i++) {
        const tz = thinZones[i];
        const dx = pos.x - tz.x;
        const dz = pos.z - tz.z;
        const dist = Math.hypot(dx, dz);
        if (dist < tz.radius) {
          const inv = dist > 0.001 ? 1 / dist : 1;
          return {
            onThickIce: false,
            onThinIce: true,
            pushX: dx * inv,
            pushZ: dz * inv
          };
        }
      }

      // Check Frozen Pond thick ice (excluding wooden dock)
      const onDock = Math.abs(pos.x - pond.dockPos[0]) < 1.35 && pos.z >= pond.dockPos[1] - 0.4 && pos.z <= pond.dockPos[1] + 2.7;
      if (!onDock) {
        const ndx = (pos.x - px) / pond.pondRadiusX;
        const ndz = (pos.z - pz) / pond.pondRadiusZ;
        if (ndx * ndx + ndz * ndz < 0.96) {
          return { onThickIce: true, onThinIce: false, pushX: 0, pushZ: 0 };
        }
      }

      // Check Frozen River thick ice (excluding Wooden Plank Bridge deck)
      const onBridge = Math.abs(pos.x - (-14)) < 4.2 && Math.abs(pos.z - 178) < 2.1;
      if (!onBridge && distanceToFrozenRiver(pos.x, pos.z) < 2.55) {
        return { onThickIce: true, onThinIce: false, pushX: 0, pushZ: 0 };
      }

      return { onThickIce: false, onThinIce: false, pushX: 0, pushZ: 0 };
    },
    update(dt: number, elapsed: number, warmth: number) {
      thickIceMat.uniforms.uTime.value = elapsed;
      thickIceMat.uniforms.uWarmth.value = warmth;
      thinIceMat.uniforms.uTime.value = elapsed;
      thinIceMat.uniforms.uWarmth.value = warmth;
      waterfall.update(dt, elapsed, warmth);

      // Animate icicle fracture: vibration -> crystal shatter -> tumbling ice fragments -> open lake reveal
      if (fractureAnimating) {
        fractureElapsed += dt;
        if (fractureElapsed < FRACTURE_SHAKE_SEC) {
          const shake = Math.sin(fractureElapsed * 85) * 0.032 * (fractureElapsed / FRACTURE_SHAKE_SEC);
          icicleSpireGroup.position.set(shake, 0.02, -shake * 0.7);
          icicleSpireGroup.rotation.z = shake * 1.4;
        } else {
          const fallT = Math.min(1, (fractureElapsed - FRACTURE_SHAKE_SEC) / (FRACTURE_TOTAL_SEC - FRACTURE_SHAKE_SEC));
          if (icicleSpireGroup.visible && fallT > 0.04) {
            icicleSpireGroup.visible = false;
            intactCap.visible = false;
            openWater.visible = true;
            brokenStumpGroup.visible = true;
            for (let i = 0; i < fractureShards.length; i++) {
              fractureShards[i].mesh.visible = true;
            }
          }
          // Ballistic arc with gravity + smooth settle on snow rim
          const tSec = fractureElapsed - FRACTURE_SHAKE_SEC;
          const gravity = 5.4;
          for (let i = 0; i < fractureShards.length; i++) {
            const sh = fractureShards[i];
            const pxS = sh.startPos.x + sh.vel.x * tSec;
            const pyS = sh.startPos.y + sh.vel.y * tSec - 0.5 * gravity * tSec * tSec;
            const pzS = sh.startPos.z + sh.vel.z * tSec;
            if (pyS <= sh.restPos.y) {
              sh.mesh.position.lerp(sh.restPos, Math.min(1, dt * 10));
            } else {
              sh.mesh.position.set(pxS, pyS, pzS);
              sh.mesh.rotation.x += sh.rotVel.x * dt;
              sh.mesh.rotation.y += sh.rotVel.y * dt;
              sh.mesh.rotation.z += sh.rotVel.z * dt;
            }
          }
          if (fallT >= 1) {
            const cb = fractureCallback;
            applyCrackedVisual(true);
            cb?.();
          }
        }
      }

      for (let i = 0; i < steamSprites.length; i++) {
        const s = steamSprites[i];
        if (i === 2 && !iceHoleCracked) {
          s.sprite.visible = false;
          continue;
        }
        s.sprite.visible = true;
        const p = (elapsed * 0.28 + s.phase) % 1;
        s.sprite.position.set(s.base.x + Math.sin(elapsed * 0.8 + s.phase) * 0.2, s.base.y + p * 0.95, s.base.z);
        (s.sprite.material as THREE.SpriteMaterial).opacity = Math.sin(p * Math.PI) * 0.24;
      }
    }
  };
}
