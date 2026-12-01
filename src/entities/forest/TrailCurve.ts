import * as THREE from 'three';
import {
  distanceToFrozenRiver,
  FOREST_CONFIG,
  sampleForestTerrainHeight,
  TRAIL_CURVE,
  WOOD_TUNING
} from '../../data/forestConfig';
import { SolidRegistry } from '../../game/Collision';
import { createSignTexture, getGlowHaloTexture, getSnowMaps, getWoodMaps } from '../../game/Textures';
import { createWreath, pickWreathStyle } from '../Wreath';

export interface LanternEntry {
  pos: THREE.Vector3;
  glassMat: THREE.MeshStandardMaterial;
  halo: THREE.Sprite;
  baseBoost: number;
}

export interface TrailBuildResult {
  group: THREE.Group;
  trailSnowMat: THREE.MeshStandardMaterial;
  lanterns: LanternEntry[];
  /** Pool of max ~6 real PointLights dynamically reassigned to the closest lanterns around the player! */
  lanternLightPool: THREE.PointLight[];
  updateLanternPool(playerPos: THREE.Vector3, warmth: number): void;
}

/**
 * Priority 1: Single-source-of-truth closed CatmullRomCurve3 winter trail builder.
 * Generates:
 *  - Packed-snow ribbon mesh with slightly trampled recessed center and soft snow-bank edges
 *  - Instanced winter boot footprint decals following the loop
 *  - Wooden trail markers, lantern posts (pooled max 6 active PointLights), rope fences, and entrance arch
 *  - Solid colliders for every post and fence segment
 */
export function buildForestTrail(solids: SolidRegistry): TrailBuildResult {
  const group = new THREE.Group();
  const snowMaps = getSnowMaps(10, 10);
  const woodMaps = getWoodMaps(2, 2);

  const trailSnowMat = new THREE.MeshStandardMaterial({
    color: 0xdbe6f2,
    map: snowMaps.map,
    bumpMap: snowMaps.bumpMap,
    bumpScale: 0.03,
    roughness: 0.88
  });
  const trampledEdgeMat = new THREE.MeshStandardMaterial({
    color: 0xc5d4e6,
    map: snowMaps.map,
    roughness: 0.92
  });
  const woodMat = new THREE.MeshStandardMaterial({
    color: 0x6f4b30,
    map: woodMaps.map,
    roughness: 0.84
  });
  const darkWoodMat = new THREE.MeshStandardMaterial({
    color: 0x4b301c,
    map: woodMaps.map,
    roughness: 0.86
  });
  const snowCapMat = new THREE.MeshStandardMaterial({
    color: 0xf0f6fc,
    roughness: 0.8
  });
  const ropeMat = new THREE.MeshStandardMaterial({
    color: 0x8d6e4c,
    roughness: 0.92
  });

  // 1. Packed-snow trail ribbon + slightly raised trampled snow edges along TRAIL_CURVE
  const samples = WOOD_TUNING.trailSamples;
  const halfW = WOOD_TUNING.trailWidth * 0.5;
  const edgeW = WOOD_TUNING.trailEdgeWidth;
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  const edgePositions: number[] = [];
  const edgeUvs: number[] = [];
  const edgeIndices: number[] = [];

  const up = new THREE.Vector3(0, 1, 0);
  const right = new THREE.Vector3();

  for (let i = 0; i <= samples; i++) {
    const u = i / samples;
    const pt = TRAIL_CURVE.getPoint(u % 1);
    const tan = TRAIL_CURVE.getTangent(u % 1).setY(0).normalize();
    right.crossVectors(tan, up).normalize();

    const lx = pt.x - right.x * halfW;
    const lz = pt.z - right.z * halfW;
    const rx = pt.x + right.x * halfW;
    const rz = pt.z + right.z * halfW;

    // Slight dip over river channels so the wooden bridge / stepping stones sit cleanly on top
    const overRiver = distanceToFrozenRiver(pt.x, pt.z) < 2.9;
    const yL = sampleForestTerrainHeight(lx, lz) + (overRiver ? -0.14 : 0.032);
    const yR = sampleForestTerrainHeight(rx, rz) + (overRiver ? -0.14 : 0.032);

    positions.push(lx, yL, lz, rx, yR, rz);
    uvs.push(0, u * 44, 1, u * 44);

    // Trampled outer berm strips (left & right)
    const olx = pt.x - right.x * (halfW + edgeW);
    const olz = pt.z - right.z * (halfW + edgeW);
    const orx = pt.x + right.x * (halfW + edgeW);
    const orz = pt.z + right.z * (halfW + edgeW);
    const yOL = sampleForestTerrainHeight(olx, olz) + (overRiver ? -0.18 : 0.015);
    const yOR = sampleForestTerrainHeight(orx, orz) + (overRiver ? -0.18 : 0.015);

    edgePositions.push(
      olx, yOL, olz,
      lx, yL + 0.025, lz,
      rx, yR + 0.025, rz,
      orx, yOR, orz
    );
    edgeUvs.push(0, u * 44, 1, u * 44, 0, u * 44, 1, u * 44);

    if (i < samples) {
      const base = i * 2;
      indices.push(base, base + 2, base + 1, base + 1, base + 2, base + 3);
      const eb = i * 4;
      // Left berm quad
      edgeIndices.push(eb, eb + 4, eb + 1, eb + 1, eb + 4, eb + 5);
      // Right berm quad
      edgeIndices.push(eb + 2, eb + 6, eb + 3, eb + 3, eb + 6, eb + 7);
    }
  }

  const trailGeo = new THREE.BufferGeometry();
  trailGeo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  trailGeo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  trailGeo.setIndex(indices);
  trailGeo.computeVertexNormals();
  const trailMesh = new THREE.Mesh(trailGeo, trailSnowMat);
  trailMesh.receiveShadow = true;
  group.add(trailMesh);

  const edgeGeo = new THREE.BufferGeometry();
  edgeGeo.setAttribute('position', new THREE.Float32BufferAttribute(edgePositions, 3));
  edgeGeo.setAttribute('uv', new THREE.Float32BufferAttribute(edgeUvs, 2));
  edgeGeo.setIndex(edgeIndices);
  edgeGeo.computeVertexNormals();
  const edgeMesh = new THREE.Mesh(edgeGeo, trampledEdgeMat);
  edgeMesh.receiveShadow = true;
  group.add(edgeMesh);

  // Market-to-Wood approach connector ribbon (z: 74.2 -> 90, zero seam!)
  const approachMesh = new THREE.Mesh(new THREE.PlaneGeometry(3.8, 16.5), trailSnowMat);
  approachMesh.rotation.x = -Math.PI / 2;
  approachMesh.position.set(0, 0.032, 82.1);
  approachMesh.receiveShadow = true;
  group.add(approachMesh);

  // 2. Instanced subtle boot-print decal trail along the loop
  const printCount = 150;
  const printGeo = new THREE.CircleGeometry(0.11, 8);
  printGeo.rotateX(-Math.PI / 2);
  const printMat = new THREE.MeshStandardMaterial({
    color: 0x9fb4cc,
    roughness: 0.96,
    transparent: true,
    opacity: 0.42,
    depthWrite: false
  });
  const printInst = new THREE.InstancedMesh(printGeo, printMat, printCount);
  const dummy = new THREE.Object3D();
  for (let i = 0; i < printCount; i++) {
    const u = i / printCount;
    const pt = TRAIL_CURVE.getPoint(u);
    if (distanceToFrozenRiver(pt.x, pt.z) < 3.1) {
      dummy.position.set(0, -10, 0);
      dummy.scale.setScalar(0.001);
    } else {
      const tan = TRAIL_CURVE.getTangent(u).setY(0).normalize();
      right.crossVectors(tan, up).normalize();
      const side = (i % 2 === 0 ? -1 : 1) * 0.22;
      const fx = pt.x + right.x * side;
      const fz = pt.z + right.z * side;
      const fy = sampleForestTerrainHeight(fx, fz) + 0.042;
      dummy.position.set(fx, fy, fz);
      dummy.rotation.set(0, Math.atan2(tan.x, tan.z), 0);
      dummy.scale.set(0.85, 1, 1.55);
    }
    dummy.updateMatrix();
    printInst.setMatrixAt(i, dummy.matrix);
  }
  printInst.instanceMatrix.needsUpdate = true;
  group.add(printInst);

  // 3. Entrance Timber Arch at (0, 90) with festive wreath
  const archGroup = new THREE.Group();
  archGroup.position.set(FOREST_CONFIG.archPosition[0], 0, FOREST_CONFIG.archPosition[2]);
  for (const sx of [-2.45, 2.45]) {
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.22, 4.1, 10), darkWoodMat);
    post.position.set(sx, 2.05, 0);
    post.castShadow = true;
    archGroup.add(post);
    solids.addCircle(new THREE.Vector3(sx, 1.6, 90), 0.34, 3.8);
  }
  const beam = new THREE.Mesh(new THREE.BoxGeometry(5.6, 0.34, 0.38), woodMat);
  beam.position.set(0, 4.02, 0);
  beam.castShadow = true;
  archGroup.add(beam);
  const snowBeam = new THREE.Mesh(new THREE.BoxGeometry(5.55, 0.14, 0.42), snowCapMat);
  snowBeam.position.set(0, 4.24, 0);
  archGroup.add(snowBeam);
  const archSignFrame = new THREE.Mesh(new THREE.BoxGeometry(3.56, 0.84, 0.1), darkWoodMat);
  archSignFrame.position.set(0, 3.48, -0.22);
  archGroup.add(archSignFrame);
  const archSign = new THREE.Mesh(
    new THREE.PlaneGeometry(3.4, 0.72),
    new THREE.MeshStandardMaterial({
      map: createSignTexture('PINEWHISTLE WOOD', 'Circular Winter Trail', '#4c301c', '#f8ebd0', '#e5b963'),
      roughness: 0.62
    })
  );
  archSign.position.set(0, 3.48, -0.275);
  archSign.rotation.y = Math.PI;
  archGroup.add(archSign);
  // Wreath mounted cleanly ABOVE the timber crossbeam so it never obscures the sign text!
  archGroup.add(createWreath({ position: [0, 4.38, -0.22], scale: 0.86, style: pickWreathStyle(2), seed: 501, frontPlusZ: false }));
  group.add(archGroup);

  // 4. Handcrafted Wooden Directional Signposts (rear-mounted post NEVER intersects or obscures the board!)
  const postGeo = new THREE.CylinderGeometry(0.052, 0.064, 1.84, 10);
  const finialGeo = new THREE.ConeGeometry(0.072, 0.14, 8);
  const frameBackGeo = new THREE.BoxGeometry(1.36, 0.52, 0.055);
  const facePlateGeo = new THREE.PlaneGeometry(1.26, 0.42);
  const arrowTipGeo = new THREE.ConeGeometry(0.24, 0.24, 3);
  const snowRollGeo = new THREE.CylinderGeometry(0.042, 0.054, 1.38, 8);
  const bracketMat = new THREE.MeshStandardMaterial({ color: 0x242a34, roughness: 0.48, metalness: 0.72 });

  for (const sp of FOREST_CONFIG.signposts) {
    const [sx, sz] = sp.position;
    const sy = sampleForestTerrainHeight(sx, sz);
    const sg = new THREE.Group();
    sg.position.set(sx, sy, sz);
    sg.rotation.y = sp.rotationY;

    // Proportional rear supporting post (z = -0.085, cleanly BEHIND the signboard!)
    const p = new THREE.Mesh(postGeo, darkWoodMat);
    p.position.set(0, 0.9, -0.085);
    p.castShadow = true;
    sg.add(p);

    const finial = new THREE.Mesh(finialGeo, woodMat);
    finial.position.set(0, 1.88, -0.085);
    sg.add(finial);

    // Wrought-iron rear mounting brackets connecting board to post
    for (const by of [1.34, 1.58]) {
      const brk = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.05, 0.07), bracketMat);
      brk.position.set(0, by, -0.045);
      sg.add(brk);
    }

    // Framed dark walnut signboard body (z = 0, front face at z = +0.028)
    const frame = new THREE.Mesh(frameBackGeo, darkWoodMat);
    frame.position.set(0, 1.46, 0);
    frame.castShadow = true;
    frame.receiveShadow = true;
    sg.add(frame);

    // Subtle directional arrow finial on left or right edge matching title direction
    const pointsLeft = sp.title.includes('<-');
    const pointsRight = sp.title.includes('->');
    if (pointsLeft || pointsRight) {
      const dir = pointsRight ? 1 : -1;
      const tip = new THREE.Mesh(arrowTipGeo, darkWoodMat);
      tip.position.set(dir * 0.78, 1.46, 0);
      tip.rotation.z = -dir * (Math.PI / 2);
      tip.scale.set(1, 1, 0.22);
      sg.add(tip);
    }

    // High-contrast readable front-facing sign plate (cleanly proud of frame, zero z-fighting)
    const signTex = createSignTexture(sp.title, sp.subtitle, '#4e311d', '#fff1d6', '#e2b562');
    const face = new THREE.Mesh(
      facePlateGeo,
      new THREE.MeshStandardMaterial({ map: signTex, roughness: 0.62 })
    );
    face.position.set(0, 1.46, 0.031);
    sg.add(face);

    // Soft rounded snow pillow resting naturally along the top edge (never obscuring text!)
    const cap = new THREE.Mesh(snowRollGeo, snowCapMat);
    cap.rotation.z = Math.PI / 2;
    cap.scale.set(0.85, 1, 1.15);
    cap.position.set(0, 1.745, 0.0);
    sg.add(cap);

    group.add(sg);
    solids.addCircle(new THREE.Vector3(sx, sy + 0.9, sz), 0.24, 1.85);
  }

  // 5. Lantern posts (pooled max 6 active real PointLights near player!)
  const lanterns: LanternEntry[] = [];
  const lanternPostGeo = new THREE.CylinderGeometry(0.065, 0.09, 2.7, 8);
  const lanternArmGeo = new THREE.BoxGeometry(0.55, 0.07, 0.07);
  const lanternGlassGeo = new THREE.CylinderGeometry(0.1, 0.085, 0.24, 8);
  const lanternCapGeo = new THREE.ConeGeometry(0.16, 0.14, 8);
  const ironMat = new THREE.MeshStandardMaterial({ color: 0x222832, roughness: 0.45, metalness: 0.72 });

  for (const [lx, lz] of FOREST_CONFIG.lanternPositions) {
    const ly = sampleForestTerrainHeight(lx, lz);
    const lg = new THREE.Group();
    lg.position.set(lx, ly, lz);
    const post = new THREE.Mesh(lanternPostGeo, darkWoodMat);
    post.position.y = 1.35;
    post.castShadow = true;
    lg.add(post);
    const arm = new THREE.Mesh(lanternArmGeo, darkWoodMat);
    arm.position.set(0.22, 2.6, 0);
    lg.add(arm);
    const glassMat = new THREE.MeshStandardMaterial({
      color: 0xfff0b0,
      emissive: 0xffc65c,
      emissiveIntensity: 1.4,
      roughness: 0.2
    });
    const glass = new THREE.Mesh(lanternGlassGeo, glassMat);
    glass.position.set(0.42, 2.38, 0);
    lg.add(glass);
    const cap = new THREE.Mesh(lanternCapGeo, ironMat);
    cap.position.set(0.42, 2.56, 0);
    lg.add(cap);
    const halo = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: getGlowHaloTexture(),
        transparent: true,
        opacity: 0.48,
        depthWrite: false,
        blending: THREE.AdditiveBlending
      })
    );
    halo.position.set(0.42, 2.38, 0);
    halo.scale.set(1.65, 1.65, 1);
    lg.add(halo);
    group.add(lg);
    solids.addCircle(new THREE.Vector3(lx, ly + 1.2, lz), 0.22, 2.6);
    lanterns.push({ pos: new THREE.Vector3(lx + 0.42, ly + 2.38, lz), glassMat, halo, baseBoost: 0 });
  }

  // Create fixed pool of max 6 PointLights reused dynamically for the nearest lanterns
  const lanternLightPool: THREE.PointLight[] = [];
  for (let i = 0; i < WOOD_TUNING.maxActiveLanternLights; i++) {
    const pl = new THREE.PointLight(0xffcb6e, WOOD_TUNING.lanternIntensity, WOOD_TUNING.lanternDistance, 1.6);
    pl.visible = false;
    group.add(pl);
    lanternLightPool.push(pl);
  }

  // 6. Rope fences at scenic overlooks & steep bank edges (solid colliders)
  const addRopeFence = (points: ReadonlyArray<readonly [number, number]>) => {
    const fencePostGeo = new THREE.CylinderGeometry(0.06, 0.07, 0.92, 7);
    for (let i = 0; i < points.length; i++) {
      const [px, pz] = points[i];
      const py = sampleForestTerrainHeight(px, pz);
      const post = new THREE.Mesh(fencePostGeo, darkWoodMat);
      post.position.set(px, py + 0.46, pz);
      group.add(post);
      solids.addCircle(new THREE.Vector3(px, py + 0.5, pz), 0.16, 1.0);
      if (i < points.length - 1) {
        const [nx, nz] = points[i + 1];
        const ny = sampleForestTerrainHeight(nx, nz);
        const a = new THREE.Vector3(px, py + 0.72, pz);
        const b = new THREE.Vector3(nx, ny + 0.72, nz);
        const mid = a.clone().lerp(b, 0.5);
        mid.y -= 0.08;
        const curve = new THREE.QuadraticBezierCurve3(a, mid, b);
        const rope = new THREE.Mesh(new THREE.TubeGeometry(curve, 8, 0.024, 5, false), ropeMat);
        group.add(rope);
        const segMid = new THREE.Vector3((px + nx) * 0.5, (py + ny) * 0.5 + 0.5, (pz + nz) * 0.5);
        const len = Math.hypot(nx - px, nz - pz);
        solids.addBox(segMid, new THREE.Vector3(0.18, 0.9, len), Math.atan2(nx - px, nz - pz));
      }
    }
  };
  // Rope fence along Ridge Overlook western drop & Lookout Ridge south rim
  addRopeFence([[-44.8, 152], [-45.4, 148], [-44.6, 144]]);
  addRopeFence([[-22.5, 100.8], [-18.5, 99.4], [-14.2, 99.6]]);

  // Pre-allocated scratch array for zero-GC lantern pool sorting
  const distPairs = lanterns.map((entry, idx) => ({ idx, distSq: 0, entry }));

  return {
    group,
    trailSnowMat,
    lanterns,
    lanternLightPool,
    updateLanternPool(playerPos: THREE.Vector3, warmth: number) {
      if (playerPos.z < 84) {
        for (let i = 0; i < lanternLightPool.length; i++) lanternLightPool[i].visible = false;
        return;
      }
      for (let i = 0; i < distPairs.length; i++) {
        distPairs[i].distSq = distPairs[i].entry.pos.distanceToSquared(playerPos);
      }
      distPairs.sort((a, b) => a.distSq - b.distSq);
      const baseInt = WOOD_TUNING.lanternIntensity * (0.42 + warmth * 0.58);
      for (let i = 0; i < lanternLightPool.length; i++) {
        const pl = lanternLightPool[i];
        const pair = distPairs[i];
        if (pair && pair.distSq < 42 * 42) {
          pl.visible = true;
          pl.position.copy(pair.entry.pos);
          pl.intensity = baseInt + pair.entry.baseBoost * 0.85;
        } else {
          pl.visible = false;
        }
      }
    }
  };
}
