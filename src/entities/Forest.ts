import * as THREE from 'three';
import { SolidRegistry } from '../game/Collision';
import {
  FOREST_CONFIG,
  sampleForestTerrainHeight,
  TRAIL_CURVE,
  Vec2
} from '../data/forestConfig';
import { ForestIngredientFlagKey } from '../data/flags';
import { createSignTexture, getStoneWallMaps, getWoodMaps } from '../game/Textures';
import forestQuestJson from '../data/quests/forestIngredients.json';
import { buildForestTrail, TrailBuildResult } from './forest/TrailCurve';
import { buildForestWaterSystem, ForestWaterSystemResult } from './forest/ForestWaterSystem';
import { buildForestScatter, ForestScatterResult } from './forest/ForestScatter';
import { IceSurfaceQuery } from './forest/IceSurface';
import { WoodAudio } from './forest/WoodAudio';

export type ForestIngredientId = 'thyme' | 'carrots' | 'leeks' | 'potatoes' | 'mushrooms';

export interface ForestIngredientSpot {
  spotId: string;
  ingredientId: ForestIngredientId;
  flagKey: ForestIngredientFlagKey;
  object: THREE.Group;
  position: THREE.Vector3;
  collected: boolean;
  setCollected(collected: boolean): void;
}

export interface ForestFlavourProp {
  id: 'mapBoard' | 'scarecrowSign' | 'heartStone' | 'abandonedMitten' | 'stoneShrine' | 'lookoutBench';
  object: THREE.Object3D;
  label: string;
  reach?: number;
}

interface GatherPuff {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  age: number;
  life: number;
}

interface LocalBloomWave {
  origin: THREE.Vector3;
  elapsed: number;
  duration: number;
  maxRadius: number;
  mesh: THREE.Mesh;
  mat: THREE.MeshBasicMaterial;
}

function createTrailMapBoardTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 384;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#f3e7cb';
  ctx.fillRect(0, 0, 512, 384);
  ctx.strokeStyle = '#6c4427';
  ctx.lineWidth = 14;
  ctx.strokeRect(10, 10, 492, 364);

  ctx.fillStyle = '#3b2414';
  ctx.font = 'bold 26px Georgia, serif';
  ctx.textAlign = 'center';
  ctx.fillText(forestQuestJson.woodName.toUpperCase(), 256, 48);
  ctx.font = 'italic 16px Georgia, serif';
  ctx.fillStyle = '#6b4528';
  ctx.fillText('Circular Winter Trail', 256, 72);

  // Project exact TRAIL_CURVE & RIVER_CURVE onto the trailhead map board
  const toBoard = (x: number, z: number): [number, number] => [
    256 + x * 3.85,
    336 - (z - 88) * 2.18
  ];

  // Frozen River
  ctx.strokeStyle = '#5fa4cf';
  ctx.lineWidth = 6;
  ctx.beginPath();
  FOREST_CONFIG.riverWaypoints.forEach(([rx, rz], i) => {
    const [bx, by] = toBoard(rx, rz);
    if (i === 0) ctx.moveTo(bx, by);
    else ctx.lineTo(bx, by);
  });
  ctx.stroke();

  // Frozen Pond
  const [px, py] = toBoard(FOREST_CONFIG.stops.frozenPond.center[0], FOREST_CONFIG.stops.frozenPond.center[1]);
  ctx.fillStyle = '#7ec2e4';
  ctx.beginPath();
  ctx.ellipse(px, py, 34, 18, 0, 0, Math.PI * 2);
  ctx.fill();

  // Closed Trail Loop
  ctx.strokeStyle = '#8c5a32';
  ctx.lineWidth = 6;
  ctx.beginPath();
  FOREST_CONFIG.loopWaypoints.forEach(([lx, lz], i) => {
    const [bx, by] = toBoard(lx, lz);
    if (i === 0) ctx.moveTo(bx, by);
    else ctx.lineTo(bx, by);
  });
  ctx.closePath();
  ctx.stroke();

  const stopDots: Array<[readonly [number, number], string, string]> = [
    [[0, 90], 'Arch', '#c92a2a'],
    [FOREST_CONFIG.stops.herbMeadow.center, 'Sunny Clearing', '#368a4d'],
    [FOREST_CONFIG.stops.oldGarden.center, 'Cabin Ruins', '#d98828'],
    [FOREST_CONFIG.stops.frozenPond.center, 'Frozen Pond', '#3c85b8'],
    [FOREST_CONFIG.stops.streamBridge.center, 'Waterfall Bridge', '#7d5232'],
    [FOREST_CONFIG.stops.rootGrove.center, 'Ridge Overlook', '#8a5a3a'],
    [FOREST_CONFIG.stops.hearthcapGrove.center, 'Pine Hollow', '#c83434'],
    [FOREST_CONFIG.stops.lookoutHill.center, 'Birch Grove', '#b88b32']
  ];
  ctx.font = 'bold 12px sans-serif';
  for (const [[sx, sz], label, col] of stopDots) {
    const [bx, by] = toBoard(sx, sz);
    ctx.fillStyle = col;
    ctx.beginPath();
    ctx.arc(bx, by, 7, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#2c1b0e';
    ctx.fillText(label, bx, by - 11);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Redesigned Pinewhistle Wood:
 * Orchestrates the closed CatmullRomCurve3 winter trail, winding frozen river (bridge + stepping stones),
 * skate-able Frozen Pond with thin-ice soft barriers & Murph paw prints, hybrid Waterfall,
 * 6-chunk InstancedMesh forest (5 pine variants, birches, world-up snow shader, wildlife),
 * zone-blended WoodAudio, 8 scenic stops, and all 5 gatherable soup ingredients.
 */
export class PinewhistleForest {
  readonly group = new THREE.Group();
  readonly ingredientSpots: ForestIngredientSpot[] = [];
  readonly flavourProps: ForestFlavourProp[] = [];
  readonly iceHoleInteractable: THREE.Object3D;

  onBirdChirp?: () => void;
  onOwlHoot?: () => void;
  onWoodpecker?: () => void;
  onStreamTrickle?: () => void;

  private readonly trail: TrailBuildResult;
  private readonly water: ForestWaterSystemResult;
  private readonly scatter: ForestScatterResult;
  private readonly woodAudio = new WoodAudio();

  private readonly sparkleOrigins: Array<{ pos: THREE.Vector3; spot: ForestIngredientSpot; phase: number }> = [];
  private readonly sparkleMesh: THREE.InstancedMesh;
  private readonly gatherPuffMesh: THREE.InstancedMesh;
  private readonly gatherPuffs: GatherPuff[] = [];
  private readonly bloomWaves: LocalBloomWave[] = [];
  private readonly dummy = new THREE.Object3D();

  private age = 0;
  private warmth = 0.35;
  private completionGlowTimer = 0;
  private ambienceTimer = 5.0;

  constructor(scene: THREE.Scene, solids: SolidRegistry) {
    scene.add(this.group);

    // Priority 1: Closed CatmullRomCurve3 trail ribbon, footprints, arch, signposts, lantern pool, rope fences
    this.trail = buildForestTrail(solids);
    this.group.add(this.trail.group);

    // Priority 2: Winding frozen river, bridge, stepping stones, Frozen Pond, thin-ice patches, Waterfall, ice hole
    this.water = buildForestWaterSystem(solids);
    this.group.add(this.water.group);
    this.iceHoleInteractable = this.water.iceHoleInteractable;

    // Priority 3 & 4: 6-chunk LOD InstancedMesh forest (5 pine variants, birches, snow-top shader, shafts, wildlife)
    this.scatter = buildForestScatter(solids);
    this.scatter.onBirdFlush = () => this.onBirdChirp?.();
    this.group.add(this.scatter.group);

    // 8 Scenic Stop landmarks & flavour interactables
    this.buildStopLandmarks(solids);

    // 5 Biome-tied Gatherable Soup Ingredients (hold E)
    this.buildIngredientSpots();

    // Instanced golden sparkles above uncollected ingredient tufts
    this.sparkleMesh = new THREE.InstancedMesh(
      new THREE.OctahedronGeometry(0.036, 0),
      new THREE.MeshBasicMaterial({ color: 0xffe796 }),
      Math.max(1, this.sparkleOrigins.length)
    );
    this.sparkleMesh.frustumCulled = false;
    this.group.add(this.sparkleMesh);

    // Instanced snow/soil gather puffs when holding E
    this.gatherPuffMesh = new THREE.InstancedMesh(
      new THREE.SphereGeometry(0.055, 6, 5),
      new THREE.MeshBasicMaterial({ color: 0xf4f8fc, transparent: true, opacity: 0.78, depthWrite: false }),
      28
    );
    this.gatherPuffMesh.frustumCulled = false;
    this.group.add(this.gatherPuffMesh);
    for (let i = 0; i < 28; i++) {
      this.gatherPuffs.push({ x: 0, y: -10, z: 0, vx: 0, vy: 0, vz: 0, age: 99, life: 1 });
    }
  }

  private buildStopLandmarks(solids: SolidRegistry) {
    const woodMaps = getWoodMaps(2, 2);
    const stoneMaps = getStoneWallMaps(2, 2);
    const woodMat = new THREE.MeshStandardMaterial({ color: 0x6f4a2e, map: woodMaps.map, roughness: 0.84 });
    const darkWoodMat = new THREE.MeshStandardMaterial({ color: 0x4b2f1c, map: woodMaps.map, roughness: 0.88 });
    const stoneMat = new THREE.MeshStandardMaterial({ color: 0x767d85, map: stoneMaps.map, roughness: 0.9 });
    const snowMat = new THREE.MeshStandardMaterial({ color: 0xf0f6fc, roughness: 0.82 });

    // 1. Handcrafted Double-Post Trailhead Map Kiosk (posts cleanly OUTSIDE readable board + mini pitched snow roof!)
    const [mx, mz] = FOREST_CONFIG.flavourAnchors.mapBoard;
    const my = sampleForestTerrainHeight(mx, mz);
    const mapBoardGroup = new THREE.Group();
    mapBoardGroup.position.set(mx, my, mz);
    mapBoardGroup.rotation.y = 0.42;
    for (const px of [-0.9, 0.9]) {
      const p = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.068, 2.08, 10), darkWoodMat);
      p.position.set(px, 1.04, 0);
      p.castShadow = true;
      mapBoardGroup.add(p);
      // Small knee brace supporting the kiosk roof
      const dir = px < 0 ? 1 : -1;
      const brace = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.06, 0.06), darkWoodMat);
      brace.position.set(px + dir * 0.12, 1.92, 0);
      brace.rotation.z = dir * 0.72;
      mapBoardGroup.add(brace);
    }
    // Framed backing board + recessed readable front map plate (zero post overlap!)
    const mapFrame = new THREE.Mesh(new THREE.BoxGeometry(1.66, 1.24, 0.075), darkWoodMat);
    mapFrame.position.set(0, 1.38, 0);
    mapFrame.castShadow = true;
    mapBoardGroup.add(mapFrame);
    const board = new THREE.Mesh(
      new THREE.PlaneGeometry(1.54, 1.12),
      new THREE.MeshStandardMaterial({ map: createTrailMapBoardTexture(), roughness: 0.62 })
    );
    board.position.set(0, 1.38, 0.042);
    mapBoardGroup.add(board);
    // Mini pitched gable roof over map kiosk with snow blanket
    for (const s of [-1, 1]) {
      const slope = new THREE.Mesh(new THREE.BoxGeometry(2.06, 0.07, 0.44), woodMat);
      slope.position.set(0, 2.15, s * 0.16);
      slope.rotation.x = s * 0.42;
      mapBoardGroup.add(slope);
      const sCap = new THREE.Mesh(new THREE.BoxGeometry(2.08, 0.055, 0.44), snowMat);
      sCap.position.set(0, 2.21, s * 0.16);
      sCap.rotation.x = s * 0.42;
      mapBoardGroup.add(sCap);
    }
    const ridge = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.065, 2.08, 8), snowMat);
    ridge.rotation.z = Math.PI / 2;
    ridge.position.set(0, 2.29, 0);
    mapBoardGroup.add(ridge);
    this.group.add(mapBoardGroup);
    solids.addBox(new THREE.Vector3(mx, my + 0.9, mz), new THREE.Vector3(1.85, 2.1, 0.42), 0.42);
    this.flavourProps.push({ id: 'mapBoard', object: mapBoardGroup, label: 'read the Pinewhistle Wood map board' });

    // 2. Cabin Ruins & Scarecrow at Old Garden (Golden Carrots)
    const [gx, gz] = FOREST_CONFIG.stops.oldGarden.center;
    const gy = sampleForestTerrainHeight(gx, gz);
    // Low stone cabin ruin walls framing the garden patch
    const ruinWall1 = new THREE.Mesh(new THREE.BoxGeometry(0.45, 1.35, 5.2), stoneMat);
    ruinWall1.position.set(gx + 3.1, gy + 0.68, gz);
    const ruinWall2 = new THREE.Mesh(new THREE.BoxGeometry(3.4, 1.05, 0.45), stoneMat);
    ruinWall2.position.set(gx + 1.5, gy + 0.52, gz + 2.5);
    this.group.add(ruinWall1, ruinWall2);
    solids.addBox(new THREE.Vector3(gx + 3.1, gy + 0.7, gz), new THREE.Vector3(0.55, 1.4, 5.3), 0);

    // Cheerful scarecrow with framed "Take what you need" sign mounted cleanly in front of post!
    const [sx, sz] = FOREST_CONFIG.flavourAnchors.scarecrowSign;
    const sy = sampleForestTerrainHeight(sx, sz);
    const scarecrow = new THREE.Group();
    scarecrow.position.set(sx, sy, sz);
    scarecrow.rotation.y = -0.7;
    const scPost = new THREE.Mesh(new THREE.CylinderGeometry(0.052, 0.064, 2.05, 8), darkWoodMat);
    scPost.position.y = 1.02;
    const scArms = new THREE.Mesh(new THREE.BoxGeometry(1.32, 0.08, 0.08), darkWoodMat);
    scArms.position.y = 1.52;
    const scHead = new THREE.Mesh(new THREE.SphereGeometry(0.19, 10, 8), new THREE.MeshStandardMaterial({ color: 0xd9b57e, roughness: 0.9 }));
    scHead.position.y = 1.86;
    const scSignFrame = new THREE.Mesh(new THREE.BoxGeometry(1.18, 0.44, 0.05), darkWoodMat);
    scSignFrame.position.set(0, 1.14, 0.1);
    const scSign = new THREE.Mesh(
      new THREE.PlaneGeometry(1.08, 0.36),
      new THREE.MeshStandardMaterial({ map: createSignTexture('Take what you need', 'Old Garden', '#4f311b', '#fff1d6', '#e2b562'), roughness: 0.62 })
    );
    scSign.position.set(0, 1.14, 0.13);
    const scSnow = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.04, 1.18, 6), snowMat);
    scSnow.rotation.z = Math.PI / 2;
    scSnow.position.set(0, 1.38, 0.1);
    scarecrow.add(scPost, scArms, scHead, scSignFrame, scSign, scSnow);
    this.group.add(scarecrow);
    solids.addCircle(new THREE.Vector3(sx, sy + 1, sz), 0.25, 2.1);
    this.flavourProps.push({ id: 'scarecrowSign', object: scarecrow, label: 'read the garden sign' });

    // 3. Carved Heart Stone at Ridge Overlook (Root Grove)
    const [hx, hz] = FOREST_CONFIG.flavourAnchors.heartStone;
    const hy = sampleForestTerrainHeight(hx, hz);
    const heartStone = new THREE.Mesh(new THREE.DodecahedronGeometry(0.72, 1), stoneMat);
    heartStone.position.set(hx, hy + 0.58, hz);
    heartStone.scale.set(1.1, 1.35, 0.85);
    this.group.add(heartStone);
    solids.addCircle(new THREE.Vector3(hx, hy + 0.6, hz), 0.72, 1.3);
    this.flavourProps.push({ id: 'heartStone', object: heartStone, label: 'inspect the carved heart stone' });

    // 4. Abandoned Mitten along Sunny Clearing path
    const [abx, abz] = FOREST_CONFIG.flavourAnchors.abandonedMitten;
    const aby = sampleForestTerrainHeight(abx, abz);
    const mitten = new THREE.Mesh(
      new THREE.SphereGeometry(0.16, 10, 8),
      new THREE.MeshStandardMaterial({ color: 0xc23232, roughness: 0.88 })
    );
    mitten.scale.set(1.2, 0.45, 1.5);
    mitten.position.set(abx, aby + 0.08, abz);
    this.group.add(mitten);
    this.flavourProps.push({ id: 'abandonedMitten', object: mitten, label: 'inspect the red mitten in the snow' });

    // 5. Mossy Stone Shrine near Waterfall Bridge
    const [shx, shz] = FOREST_CONFIG.flavourAnchors.stoneShrine;
    const shy = sampleForestTerrainHeight(shx, shz);
    const shrine = new THREE.Group();
    shrine.position.set(shx, shy, shz);
    const shBase = new THREE.Mesh(new THREE.BoxGeometry(0.85, 1.15, 0.75), stoneMat);
    shBase.position.y = 0.58;
    const shCap = new THREE.Mesh(new THREE.ConeGeometry(0.75, 0.52, 4), snowMat);
    shCap.position.y = 1.4;
    shCap.rotation.y = Math.PI / 4;
    shrine.add(shBase, shCap);
    this.group.add(shrine);
    solids.addCircle(new THREE.Vector3(shx, shy + 0.7, shz), 0.55, 1.6);
    this.flavourProps.push({ id: 'stoneShrine', object: shrine, label: 'examine the little stone lantern shrine' });

    // 6. Lookout Ridge Wooden Bench overlooking Paschia
    const [bx, bz] = FOREST_CONFIG.stops.lookoutHill.benchPos;
    const by = sampleForestTerrainHeight(bx, bz);
    const bench = new THREE.Group();
    bench.position.set(bx, by, bz);
    bench.rotation.y = -0.35;
    const seat = new THREE.Mesh(new THREE.BoxGeometry(1.75, 0.1, 0.55), woodMat);
    seat.position.y = 0.48;
    const back = new THREE.Mesh(new THREE.BoxGeometry(1.75, 0.52, 0.08), darkWoodMat);
    back.position.set(0, 0.78, 0.24);
    bench.add(seat, back);
    this.group.add(bench);
    solids.addBox(new THREE.Vector3(bx, by + 0.5, bz), new THREE.Vector3(1.8, 0.9, 0.65), -0.35);
    this.flavourProps.push({ id: 'lookoutBench', object: bench, label: 'rest at Lookout Ridge bench' });
  }

  private buildIngredientSpots() {
    const configs: Array<{
      id: ForestIngredientId;
      flagKey: ForestIngredientFlagKey;
      spots: ReadonlyArray<Vec2>;
      color: number;
      accent: number;
    }> = [
      { id: 'thyme', flagKey: 'hasThyme', spots: FOREST_CONFIG.stops.herbMeadow.spots, color: 0x3a8f58, accent: 0x9ce8b0 },
      { id: 'carrots', flagKey: 'hasCarrots', spots: FOREST_CONFIG.stops.oldGarden.spots, color: 0xe87b22, accent: 0x388246 },
      { id: 'leeks', flagKey: 'hasLeeks', spots: FOREST_CONFIG.stops.frozenPond.spots, color: 0x67b89c, accent: 0xe6f2ec },
      { id: 'potatoes', flagKey: 'hasPotatoes', spots: FOREST_CONFIG.stops.rootGrove.spots, color: 0xb88b56, accent: 0x6b4b2a },
      { id: 'mushrooms', flagKey: 'hasMushrooms', spots: FOREST_CONFIG.stops.hearthcapGrove.spots, color: 0xc93a34, accent: 0xf4e8d2 }
    ];

    for (const cfg of configs) {
      const mainMat = new THREE.MeshStandardMaterial({ color: cfg.color, roughness: 0.72 });
      const accMat = new THREE.MeshStandardMaterial({ color: cfg.accent, roughness: 0.78 });

      cfg.spots.forEach(([sx, sz], idx) => {
        const sy = sampleForestTerrainHeight(sx, sz);
        const spotGroup = new THREE.Group();
        spotGroup.position.set(sx, sy, sz);
        spotGroup.name = `ingredient-${cfg.id}-${idx}`;

        const visual = new THREE.Group();
        if (cfg.id === 'mushrooms') {
          for (let m = 0; m < 3; m++) {
            const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.045, 0.16, 6), accMat);
            const cap = new THREE.Mesh(new THREE.SphereGeometry(0.11, 9, 6, 0, Math.PI * 2, 0, Math.PI * 0.55), mainMat);
            const ox = (m - 1) * 0.14;
            const oz = (m % 2) * 0.1;
            stem.position.set(ox, 0.08, oz);
            cap.position.set(ox, 0.16, oz);
            visual.add(stem, cap);
          }
        } else if (cfg.id === 'carrots') {
          for (let c = 0; c < 3; c++) {
            const root = new THREE.Mesh(new THREE.ConeGeometry(0.055, 0.18, 7), mainMat);
            root.rotation.x = Math.PI;
            root.position.set((c - 1) * 0.13, 0.07, (c % 2) * 0.08);
            const tops = new THREE.Mesh(new THREE.ConeGeometry(0.09, 0.24, 6), accMat);
            tops.position.set((c - 1) * 0.13, 0.24, (c % 2) * 0.08);
            visual.add(root, tops);
          }
        } else if (cfg.id === 'leeks') {
          for (let l = 0; l < 3; l++) {
            const bulb = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.055, 0.18, 7), accMat);
            const leaf = new THREE.Mesh(new THREE.ConeGeometry(0.07, 0.34, 6), mainMat);
            bulb.position.set((l - 1) * 0.12, 0.1, (l % 2) * 0.09);
            leaf.position.set((l - 1) * 0.12, 0.3, (l % 2) * 0.09);
            visual.add(bulb, leaf);
          }
        } else if (cfg.id === 'potatoes') {
          for (let p = 0; p < 4; p++) {
            const spud = new THREE.Mesh(new THREE.DodecahedronGeometry(0.095, 1), mainMat);
            spud.scale.set(1.2, 0.78, 0.95);
            spud.position.set(((p % 2) - 0.5) * 0.2, 0.07, (Math.floor(p / 2) - 0.5) * 0.18);
            visual.add(spud);
          }
        } else {
          // Winter Thyme herb tuft
          for (let t = 0; t < 5; t++) {
            const sprig = new THREE.Mesh(new THREE.ConeGeometry(0.065, 0.28, 6), t % 2 === 0 ? mainMat : accMat);
            const a = (t / 5) * Math.PI * 2;
            sprig.position.set(Math.cos(a) * 0.1, 0.14, Math.sin(a) * 0.1);
            sprig.rotation.z = Math.cos(a) * 0.25;
            visual.add(sprig);
          }
        }
        spotGroup.add(visual);

        // Invisible generous raycast target sphere so holding E feels crisp & effortless
        const proxy = new THREE.Mesh(
          new THREE.SphereGeometry(0.45, 8, 6),
          new THREE.MeshBasicMaterial({ visible: false })
        );
        proxy.position.y = 0.25;
        spotGroup.add(proxy);

        this.group.add(spotGroup);

        const spot: ForestIngredientSpot = {
          spotId: `${cfg.id}-${idx}`,
          ingredientId: cfg.id,
          flagKey: cfg.flagKey,
          object: spotGroup,
          position: new THREE.Vector3(sx, sy, sz),
          collected: false,
          setCollected(c: boolean) {
            this.collected = c;
            visual.visible = !c;
            spotGroup.visible = !c;
          }
        };
        this.ingredientSpots.push(spot);
        this.sparkleOrigins.push({ pos: new THREE.Vector3(sx, sy + 0.35, sz), spot, phase: idx * 1.13 });
      });
    }
  }

  sampleIceSurface(pos: THREE.Vector3): IceSurfaceQuery {
    return this.water.sampleIceSurface(pos);
  }

  isIceHoleCracked(): boolean {
    return this.water.isIceHoleCracked();
  }

  crackIceHole(): boolean {
    return this.water.crackIceHole();
  }

  playIcicleFracture(onCracked?: () => void): boolean {
    return this.water.playIcicleFracture(onCracked);
  }

  setIceHoleCrackedImmediate(cracked: boolean) {
    this.water.setIceHoleCrackedImmediate(cracked);
  }

  syncCollectedSpots(collectedSpotIds: string[]) {
    const set = new Set(collectedSpotIds);
    for (const spot of this.ingredientSpots) {
      spot.setCollected(set.has(spot.spotId));
    }
  }

  triggerLocalBloom(origin: THREE.Vector3) {
    const mat = new THREE.MeshBasicMaterial({
      color: 0xffdf7e,
      transparent: true,
      opacity: 0.52,
      side: THREE.DoubleSide,
      depthWrite: false
    });
    const mesh = new THREE.Mesh(new THREE.RingGeometry(0.84, 1.0, 40), mat);
    mesh.rotation.x = -Math.PI / 2;
    mesh.position.set(origin.x, origin.y + 0.18, origin.z);
    this.group.add(mesh);
    this.bloomWaves.push({
      origin: origin.clone(),
      elapsed: 0,
      duration: 2.4,
      maxRadius: forestQuestJson.config.localBloomRadius,
      mesh,
      mat
    });
    for (const l of this.trail.lanterns) {
      if (l.pos.distanceTo(origin) <= forestQuestJson.config.localBloomRadius) {
        l.baseBoost = Math.min(1.0, l.baseBoost + 0.55);
      }
    }
  }

  triggerGatherPuff(origin: THREE.Vector3) {
    for (let i = 0; i < 10; i++) {
      const p = this.gatherPuffs[i % this.gatherPuffs.length];
      const a = Math.random() * Math.PI * 2;
      p.x = origin.x + Math.cos(a) * 0.16;
      p.y = origin.y + 0.12;
      p.z = origin.z + Math.sin(a) * 0.16;
      p.vx = Math.cos(a) * (0.45 + Math.random() * 0.55);
      p.vy = 0.8 + Math.random() * 0.85;
      p.vz = Math.sin(a) * (0.45 + Math.random() * 0.55);
      p.age = 0;
      p.life = 0.55 + Math.random() * 0.35;
    }
  }

  triggerCompletionGlow() {
    this.completionGlowTimer = 3.2;
  }

  getNearestUncollectedSpot(
    fromPos: THREE.Vector3,
    gatheredFlags: Record<ForestIngredientFlagKey, boolean>
  ): ForestIngredientSpot | undefined {
    let best: ForestIngredientSpot | undefined;
    let bestDist = Infinity;
    for (const spot of this.ingredientSpots) {
      if (spot.collected || gatheredFlags[spot.flagKey]) continue;
      const d = fromPos.distanceTo(spot.position);
      if (d < bestDist) {
        bestDist = d;
        best = spot;
      }
    }
    return best;
  }

  setWarmth(warmth: number) {
    this.warmth = THREE.MathUtils.clamp(warmth, 0, 1);
    const bright = THREE.MathUtils.clamp(0.32 + this.warmth * 0.68, 0.28, 1);
    this.trail.trailSnowMat.color.setHex(0xb8c8da).lerp(new THREE.Color(0xdbe6f2), bright);
    this.scatter.setWarmth(this.warmth);
    for (const l of this.trail.lanterns) {
      const intensity = Math.min(2.6, 0.75 + this.warmth * 1.65 + l.baseBoost * 0.9);
      l.glassMat.emissiveIntensity = intensity;
      (l.halo.material as THREE.SpriteMaterial).opacity = Math.min(0.82, 0.28 + this.warmth * 0.42 + l.baseBoost * 0.25);
    }
  }

  addDebugMarkers(debug: THREE.Group) {
    const pts = TRAIL_CURVE.getPoints(90).map(p => new THREE.Vector3(p.x, p.y + 0.35, p.z));
    debug.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), new THREE.LineBasicMaterial({ color: 0x62ff9a })));
  }

  update(dt: number, playerPos: THREE.Vector3, isPlayerInForest: boolean) {
    this.age += dt;

    // Update dynamic lantern pool (max 6 real PointLights active near player)
    this.trail.updateLanternPool(playerPos, this.warmth);

    // Update water shaders (ice Fresnel/sparkle, waterfall flow, plunge pool, steam wisps)
    this.water.update(dt, this.age, this.warmth);

    // Update chunk visibility, LOD, light-shaft ice dust, branch snow puffs, flushing birds & deer
    this.scatter.update(dt, this.age, playerPos, isPlayerInForest, this.warmth);

    // Update zone-blended WoodAudio (spatial waterfall falloff, clearing wind, pond hush)
    const wfProx = this.water.waterfall.getAudioProximity(playerPos);
    this.woodAudio.update(dt, playerPos, isPlayerInForest, wfProx);

    if (this.completionGlowTimer > 0) {
      this.completionGlowTimer = Math.max(0, this.completionGlowTimer - dt);
      const boost = Math.sin((this.completionGlowTimer / 3.2) * Math.PI) * 0.14;
      for (const mat of this.scatter.sunShaftMats) mat.opacity = 0.08 + boost;
    }

    // Ingredient sparkles
    for (let i = 0; i < this.sparkleOrigins.length; i++) {
      const s = this.sparkleOrigins[i];
      if (s.spot.collected) {
        this.dummy.position.set(0, -20, 0);
        this.dummy.scale.setScalar(0.001);
      } else {
        const lift = (this.age * 0.55 + s.phase) % 1.0;
        this.dummy.position.set(
          s.pos.x + Math.sin(this.age * 1.9 + s.phase) * 0.16,
          s.pos.y + lift * 0.72,
          s.pos.z + Math.cos(this.age * 1.7 + s.phase) * 0.16
        );
        this.dummy.rotation.set(this.age * 2, this.age * 1.5, 0);
        this.dummy.scale.setScalar(Math.sin(lift * Math.PI) * 1.15);
      }
      this.dummy.updateMatrix();
      this.sparkleMesh.setMatrixAt(i, this.dummy.matrix);
    }
    this.sparkleMesh.instanceMatrix.needsUpdate = true;

    // Gather puffs
    let puffDirty = false;
    for (let i = 0; i < this.gatherPuffs.length; i++) {
      const p = this.gatherPuffs[i];
      if (p.age < p.life) {
        p.age += dt;
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.z += p.vz * dt;
        p.vy -= 2.2 * dt;
        const sc = Math.max(0.001, (1 - p.age / p.life) * 1.25);
        this.dummy.position.set(p.x, p.y, p.z);
        this.dummy.scale.setScalar(sc);
        this.dummy.updateMatrix();
        this.gatherPuffMesh.setMatrixAt(i, this.dummy.matrix);
        puffDirty = true;
      } else if (p.y > -5) {
        p.y = -10;
        this.dummy.position.set(0, -10, 0);
        this.dummy.scale.setScalar(0.001);
        this.dummy.updateMatrix();
        this.gatherPuffMesh.setMatrixAt(i, this.dummy.matrix);
        puffDirty = true;
      }
    }
    if (puffDirty) this.gatherPuffMesh.instanceMatrix.needsUpdate = true;

    // Local colour bloom waves on ingredient pickup
    for (let i = this.bloomWaves.length - 1; i >= 0; i--) {
      const w = this.bloomWaves[i];
      w.elapsed += dt;
      const t = Math.min(1, w.elapsed / w.duration);
      const rad = THREE.MathUtils.lerp(0.6, w.maxRadius, 1 - (1 - t) * (1 - t));
      w.mesh.scale.setScalar(rad);
      w.mat.opacity = (1 - t) * 0.52;
      if (t >= 1) {
        this.group.remove(w.mesh);
        w.mesh.geometry.dispose();
        w.mat.dispose();
        this.bloomWaves.splice(i, 1);
      }
    }

    // Occasional distant owl hoot / stream trickle callbacks
    if (isPlayerInForest) {
      this.ambienceTimer -= dt;
      if (this.ambienceTimer <= 0) {
        this.ambienceTimer = 7.5 + Math.random() * 6.5;
        if (wfProx > 0.3) this.onStreamTrickle?.();
        else if (playerPos.x < -22) this.onOwlHoot?.();
        else this.onWoodpecker?.();
      }
    }
  }
}
