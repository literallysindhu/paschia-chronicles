import * as THREE from 'three';
import { SolidRegistry } from '../game/Collision';
import { Door } from './Door';
import { Character3D } from './Character3D';
import { NpcExpression } from './NpcExpression';
import { getKitchenTexture } from '../assets/manifest';
import { markIgnoreRaycast } from '../game/Interaction';
import { WATER_FILL_LINE, WATER_MAX_BUCKET, WATER_MAX_POT, WaterState } from '../game/WaterSystem';
import {
  createBraidedRugTexture,
  createChalkHeartTexture,
  createContactShadowTexture,
  createHandPaintedLabelTexture,
  createHearthTileTexture,
  createQuiltTexture,
  createSnowmanCrayonTexture,
  createStationIconTexture,
  getPlasterMaps,
  getStoneWallMaps,
  getWoodMaps,
  NpcExpressionState,
  StationIconKind
} from '../game/Textures';
import { getRashiaHouseAnchors, RashiaHouseAnchors } from '../data/rashiaHouseConfig';
import {
  getRashiaKitchenAnchors,
  KITCHEN_VISUAL_CONFIG,
  RashiaKitchenAnchors,
  STOVE_BURNER_CENTER_LOCAL
} from '../data/rashiaKitchenConfig';
import { ChopIngredientId, CHOP_TAPS_REQUIRED, CookingState, KitchenStationId } from '../game/CookingManager';

interface BreathPuff {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  age: number;
  life: number;
}

interface BurstParticle {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  age: number;
  life: number;
  kind: 'spark' | 'herb';
}

interface ChopSlicePiece {
  mesh: THREE.Mesh;
  vx: number;
  vy: number;
  vz: number;
  age: number;
  life: number;
}

interface AllowedEmissiveEntry {
  mat: THREE.MeshStandardMaterial;
  savedIntensity: number;
}

export interface KitchenFlavourItem {
  id: 'backDoor' | 'pantry' | 'breadBox' | 'washBasin' | 'mouseHole' | 'clock' | 'drawing' | 'apron';
  object: THREE.Object3D;
  label: string;
}

/** Helper that sets local position on a child mesh and adds it to parent (avoids chained .add().position bug!). */
function addChildAt<T extends THREE.Object3D>(parent: THREE.Object3D, child: T, x: number, y: number, z: number): T {
  child.position.set(x, y, z);
  parent.add(child);
  return child;
}

/**
 * Rashia's House: 5m x 6m bedroom joined via a wide 2.9m timber archway to the 4.4m x 5.0m Kitchen Wing.
 * All 19 required kitchen props sit cleanly on their surfaces with zero chained .add().position errors,
 * strict glow budget, soft cream outlines (no bloom), deep 0.40m x 0.36m red enamel stockpot with lid,
 * 0.70m x 0.45m dark walnut chopping board, water bucket + refill barrel, and animated boiling/swirl water visuals.
 */
export class RashiaHouseInterior {
  readonly group = new THREE.Group();
  readonly origin: THREE.Vector3;
  readonly anchors: RashiaHouseAnchors;
  readonly kitchenAnchors: RashiaKitchenAnchors;
  readonly entrySpawn: THREE.Vector3;
  readonly exitDoor: Door;
  readonly rashia: Character3D;
  readonly rashiaNpc: NpcExpression;
  readonly rashiaPosition: THREE.Vector3;

  readonly stationObjects: Record<KitchenStationId, THREE.Object3D>;
  readonly spoonRailInteractable = new THREE.Group();
  readonly waterBarrelInteractable = new THREE.Group();
  readonly flavourObjects: KitchenFlavourItem[] = [];

  private readonly quiltMesh: THREE.Mesh;
  private readonly quiltBaseY: number;
  private readonly quiltBaseScaleY = 1;
  private readonly rabbitGroup: THREE.Group;
  private readonly candleFlame: THREE.Mesh;
  private readonly candleLight: THREE.PointLight;
  private readonly bedroomFillLight: THREE.PointLight;
  private readonly interiorHemiLight: THREE.HemisphereLight;
  private readonly emberMats: THREE.MeshStandardMaterial[] = [];
  private readonly breathMesh: THREE.InstancedMesh;
  private readonly breathPuffs: BreathPuff[] = [];
  private readonly breathDummy = new THREE.Object3D();

  // Dynamic Kitchen Visuals
  private readonly fireboxDoorPivot = new THREE.Group();
  private readonly kindlingGroup = new THREE.Group();
  private readonly stoveLog1: THREE.Mesh;
  private readonly stoveLog2: THREE.Mesh;
  private readonly stoveFlameGroup = new THREE.Group();
  private readonly stoveLight: THREE.PointLight;
  private readonly kitchenWindowKeyLight: THREE.PointLight;
  private readonly kitchenCandleLight: THREE.PointLight;
  private readonly kitchenCandleFlame: THREE.Mesh;
  private readonly kitchenLanternLight: THREE.PointLight;
  private readonly kitchenLanternMat: THREE.MeshStandardMaterial;
  private readonly kitchenWindowGlassMat: THREE.MeshStandardMaterial;
  private readonly bedroomWindowGlassMat: THREE.MeshStandardMaterial;

  // Water Bucket & Barrel visuals
  private readonly bucketIceMesh: THREE.Mesh;
  private readonly bucketIceChunks = new THREE.Group();
  private readonly bucketWaterMesh: THREE.Mesh;

  // Deep Red Enamel Stockpot + Lid + Water Surface + Swirl + Splash + Bubbles
  private readonly potGroup = new THREE.Group();
  private readonly potLidGroup = new THREE.Group();
  private readonly potLiquidGroup = new THREE.Group();
  private readonly potLiquidMesh: THREE.Mesh;
  private readonly potLiquidMat: THREE.MeshStandardMaterial;
  private readonly potMeniscusRing: THREE.Mesh;
  private readonly potSwirlMesh: THREE.Mesh;
  private readonly potSwirlMat: THREE.MeshBasicMaterial;
  private readonly potSplashRing: THREE.Mesh;
  private readonly potVeggieBits: THREE.Mesh[] = [];
  private readonly bubbleMesh: THREE.InstancedMesh;
  private potSplashAge = 99;
  private potLidOn = false;
  private potLidRattle = false;
  private potStirActive = false;
  private potHeatVisual = 0;

  // Chopping Board & Mortar visuals
  private readonly rawBowlItems: Record<ChopIngredientId, THREE.Object3D>;
  private readonly boardVegItems: Record<ChopIngredientId, THREE.Group>;
  private readonly chopSlicePieces: ChopSlicePiece[] = [];
  private readonly choppedBowlFill: THREE.Group;
  private readonly crushedThymeFill: THREE.Group;
  private readonly knifeRestingGroup = new THREE.Group();
  private readonly pestleGroup = new THREE.Group();
  private readonly railSpoonGroup = new THREE.Group();
  private readonly ingredientBasketGroup: THREE.Group;
  private readonly traySoupFill: THREE.Mesh;
  private readonly traySoupMat: THREE.MeshStandardMaterial;
  private readonly trayBowlGroup: THREE.Group;

  // Mini tabletop Christmas tree
  private readonly miniTreeGroup = new THREE.Group();
  private readonly miniTreeBulbMats: THREE.MeshStandardMaterial[] = [];
  private readonly miniTreeStarMat: THREE.MeshStandardMaterial;
  private readonly bedsideWarmLight: THREE.PointLight;
  private readonly rashiaHeldBowl = new THREE.Group();
  private readonly rashiaBowlAttachPoint = new THREE.Group();
  private readonly lapTowelAnchor = new THREE.Group();
  private readonly bowlAttachDebugGroup = new THREE.Group();
  private readonly rashiaBowlSteam: THREE.Mesh[] = [];
  private bowlAttachState: 'inPlayerHands' | 'inTransit' | 'heldByRashia' | 'restingOnLap' | 'onBedsideTable' = 'inPlayerHands';
  private readonly handLScratch = new THREE.Vector3();
  private readonly handRScratch = new THREE.Vector3();
  private readonly midHandScratch = new THREE.Vector3();
  private readonly zeroVec = new THREE.Vector3();
  private rashiaSitProgress = 0; // 0 = lying (-0.82), 1 = supported at ~55 deg (-0.52)
  private rashiaSitTarget = 0;
  private rashiaSitDuration = 2.5;
  private rashiaHoldingSoup = false;
  private rashiaSipTarget = 0;
  private rashiaSipBlend = 0;
  private bowlHandoffAnim: {
    active: boolean;
    fromLocal: THREE.Vector3;
    elapsed: number;
    duration: number;
  } | null = null;

  // Soft Cream Outline Affordances
  private readonly stationOutlineGroups: Record<KitchenStationId, THREE.Group>;
  private readonly stationOutlineMats: Record<KitchenStationId, THREE.MeshBasicMaterial>;
  private readonly spoonOutlineGroup = new THREE.Group();
  private readonly spoonOutlineMat: THREE.MeshBasicMaterial;
  private spoonTargeted = false;
  private readonly activeIconSprite: THREE.Sprite;
  private readonly iconTextures: Record<StationIconKind, THREE.CanvasTexture>;
  private activeStation: KitchenStationId | null = null;
  private activeIconKind: StationIconKind | null = null;
  private activeHintBoosted = false;
  private targetedStation: KitchenStationId | null = null;
  private lookAroundActive = false;

  private pestleAnimTime = 0;
  private readonly clearanceOverlayGroup = new THREE.Group();
  private readonly allowedEmissiveEntries: AllowedEmissiveEntry[] = [];
  private lightingContrastMode = false;
  private glowAuditActive = false;

  // Instanced Particles
  private readonly steamMesh: THREE.InstancedMesh;
  private readonly steamPuffs: BreathPuff[] = [];
  private readonly burstMesh: THREE.InstancedMesh;
  private readonly burstParticles: BurstParticle[] = [];

  private age = 0;
  private coughTimer = 4.5;
  private sniffleTimer = 5.5;
  private giggleTimer = 14.0;
  private coughAnimTime = 0;
  private coughDuration = 1.65;
  private baseExpression: NpcExpressionState = 'sick';
  private murphAtBedside = false;
  private localWarmth = 0;
  private stoveLit = false;
  private steamIntensity = 0;
  private soupGolden = false;

  onCough?: () => void;
  onSniffle?: () => void;
  onGiggle?: () => void;

  constructor(scene: THREE.Scene, solids: SolidRegistry, originTuple: readonly [number, number, number]) {
    this.anchors = getRashiaHouseAnchors(originTuple);
    this.kitchenAnchors = getRashiaKitchenAnchors(originTuple);
    this.origin = this.anchors.origin.clone();
    this.group.position.copy(this.origin);
    scene.add(this.group);

    const w = this.anchors.width;   // 5.0m (x in [-2.5, +2.5])
    const d = this.anchors.depth;   // 6.0m (z in [-3.0, +3.0])
    const h = this.anchors.height;  // 2.95m
    const ox = this.origin.x;
    const oy = this.origin.y;
    const oz = this.origin.z;

    const plankMaps = getWoodMaps(3, 3);
    const fineWoodMaps = getWoodMaps(2, 2);
    const plasterMaps = getPlasterMaps(3, 2);
    const stoneMaps = getStoneWallMaps(2, 2);
    const quiltTex = createQuiltTexture();
    const snowmanTex = createSnowmanCrayonTexture();
    const contactShadowTex = createContactShadowTexture();

    const addContactShadow = (x: number, y: number, z: number, sx: number, sz: number, opacity = 0.42) => {
      const m = new THREE.Mesh(
        new THREE.PlaneGeometry(sx, sz),
        new THREE.MeshBasicMaterial({ map: contactShadowTex, transparent: true, opacity, depthWrite: false })
      );
      m.rotation.x = -Math.PI / 2;
      m.position.set(x, y, z);
      markIgnoreRaycast(m);
      this.group.add(m);
      return m;
    };

    // Materials (strict glow budget: emissive = 0 on all non-light props!)
    const bedroomFloorMat = new THREE.MeshStandardMaterial({ color: 0x706055, map: plankMaps.map, bumpMap: plankMaps.bumpMap, bumpScale: 0.03, roughness: 0.88 });
    const bedroomWallMat = new THREE.MeshStandardMaterial({ color: 0xc2ced9, map: plasterMaps.map, bumpMap: plasterMaps.bumpMap, bumpScale: 0.018, roughness: 0.92 });
    const wainscotMat = new THREE.MeshStandardMaterial({ color: 0x526476, map: plankMaps.map, roughness: 0.84 });

    const kitchenCreamWallMat = new THREE.MeshStandardMaterial({ color: 0xe6dac5, map: plasterMaps.map, bumpMap: plasterMaps.bumpMap, bumpScale: 0.024, roughness: 0.92 });
    const kitchenHoneyFloorMat = new THREE.MeshStandardMaterial({ color: 0xa27b50, map: plankMaps.map, bumpMap: plankMaps.bumpMap, bumpScale: 0.038, roughness: 0.84 });
    const kitchenPanelMat = new THREE.MeshStandardMaterial({ color: 0x594434, map: plankMaps.map, roughness: 0.86 });
    const walnutMat = new THREE.MeshStandardMaterial({ color: 0x422d20, map: fineWoodMaps.map, bumpMap: fineWoodMaps.bumpMap, bumpScale: 0.03, roughness: 0.8 });
    const pineTopMat = new THREE.MeshStandardMaterial({ color: 0xdcc094, map: fineWoodMaps.map, bumpMap: fineWoodMaps.bumpMap, bumpScale: 0.026, roughness: 0.74 });
    const honeySpoonMat = new THREE.MeshStandardMaterial({ color: 0xd49b56, map: fineWoodMaps.map, roughness: 0.64 });
    const birchPestleMat = new THREE.MeshStandardMaterial({ color: 0xe6cfa4, map: fineWoodMaps.map, roughness: 0.68 });
    const darkMortarMat = new THREE.MeshStandardMaterial({ color: 0x3b4048, map: stoneMaps.map, bumpMap: stoneMaps.bumpMap, bumpScale: 0.032, roughness: 0.86 });
    const sagePantryMat = new THREE.MeshStandardMaterial({ color: 0x62826c, map: fineWoodMaps.map, roughness: 0.78 });
    const paleWoodMat = new THREE.MeshStandardMaterial({ color: 0x8f7154, map: plankMaps.map, roughness: 0.8 });
    const stoneMat = new THREE.MeshStandardMaterial({ color: 0x626b75, map: stoneMaps.map, roughness: 0.92 });
    const darkIronMat = new THREE.MeshStandardMaterial({ color: 0x1f242c, roughness: 0.5, metalness: 0.72 });
    const brassMat = new THREE.MeshStandardMaterial({ color: 0xd8ab4c, roughness: 0.3, metalness: 0.82 });
    const copperMat = new THREE.MeshStandardMaterial({ color: 0xc47040, roughness: 0.32, metalness: 0.76 });
    const redEnamelMat = new THREE.MeshStandardMaterial({ color: 0xdc2222, roughness: 0.22, metalness: 0.14 });
    const redAccentMat = new THREE.MeshStandardMaterial({ color: 0xc42828, roughness: 0.84 });
    const creamCeramicMat = new THREE.MeshStandardMaterial({ color: 0xefe6d4, roughness: 0.44 });
    const darkPotInteriorMat = new THREE.MeshStandardMaterial({ color: 0x1b1e24, roughness: 0.65, metalness: 0.25, side: THREE.BackSide });
    const quiltMat = new THREE.MeshStandardMaterial({ map: quiltTex, roughness: 0.94 });
    const pillowMat = new THREE.MeshStandardMaterial({ color: 0xd9dfe6, roughness: 0.92 });

    // ALLOWED EMITTER 1: Window daylight glass
    this.bedroomWindowGlassMat = new THREE.MeshStandardMaterial({ map: getKitchenTexture('kitchen-frost-window'), color: 0xa6c8e6, emissive: 0x5c8ec2, emissiveIntensity: 0.72, roughness: 0.3 });
    this.kitchenWindowGlassMat = new THREE.MeshStandardMaterial({ map: getKitchenTexture('kitchen-frost-window'), color: 0xb6d6f0, emissive: 0x6e9ed0, emissiveIntensity: 0.78, roughness: 0.26 });
    this.allowedEmissiveEntries.push(
      { mat: this.bedroomWindowGlassMat, savedIntensity: 0.72 },
      { mat: this.kitchenWindowGlassMat, savedIntensity: 0.78 }
    );

    const addBox = (p: [number, number, number], size: [number, number, number], mat: THREE.Material, solid = false) => {
      const m = new THREE.Mesh(new THREE.BoxGeometry(...size), mat);
      m.position.set(...p);
      m.castShadow = true;
      m.receiveShadow = true;
      this.group.add(m);
      if (solid) solids.addBox(new THREE.Vector3(ox + p[0], p[1], oz + p[2]), new THREE.Vector3(...size), 0);
      return m;
    };

    // =========================================================================
    // 1. BEDROOM SHELL + WIDE 2.9m ARCHWAY
    // =========================================================================
    addBox([0, 0.04, 0], [w, 0.08, d], bedroomFloorMat, false);
    addBox([0, h + 0.08, 0], [w + 0.2, 0.16, d + 0.2], walnutMat, false);
    for (const bz of [-2.2, -0.75, 0.75, 2.2]) addBox([0, h - 0.1, bz], [w, 0.18, 0.2], walnutMat, false);

    const wallT = 0.22;
    addBox([-w / 2, h / 2, -2.025], [wallT, h, 1.95], bedroomWallMat, true);
    addBox([-w / 2, h / 2, 1.575], [wallT, h, 2.85], bedroomWallMat, true);
    addBox([-w / 2, 2.55, -0.45], [wallT, 0.8, 1.2], bedroomWallMat, false);
    addBox([-w / 2 + 0.12, 0.5, -2.025], [0.03, 0.95, 1.9], wainscotMat, false);
    addBox([-w / 2 + 0.12, 0.5, 1.575], [0.03, 0.95, 2.8], wainscotMat, false);
    addBox([w / 2, h / 2, 0], [wallT, h, d], bedroomWallMat, true);
    addBox([w / 2 - 0.12, 0.5, 0], [0.03, 0.95, d - 0.2], wainscotMat, false);
    addBox([0, h / 2, -d / 2], [w, h, wallT], bedroomWallMat, true);
    addBox([0, 0.5, -d / 2 + 0.12], [w - 0.2, 0.95, 0.03], wainscotMat, false);

    // Wide 2.90m archway (x in [-1.25, +1.65], z = +3.0)
    addBox([-1.875, h / 2, d / 2], [1.25, h, wallT], bedroomWallMat, true);
    addBox([2.075, h / 2, d / 2], [0.85, h, wallT], bedroomWallMat, true);
    addBox([0.2, 2.66, d / 2], [3.0, 0.58, wallT], bedroomWallMat, false);
    addBox([-1.26, 1.24, d / 2], [0.16, 2.48, 0.28], walnutMat, false);
    addBox([1.66, 1.24, d / 2], [0.16, 2.48, 0.28], walnutMat, false);
    addBox([0.2, 2.44, d / 2], [3.1, 0.18, 0.3], walnutMat, false);

    // Bedroom frosted window (FIXED: child positions set on child, NOT on winGroup!)
    const winGroup = new THREE.Group();
    winGroup.position.set(w / 2 - 0.14, 1.72, 1.25);
    winGroup.rotation.y = -Math.PI / 2;
    winGroup.add(new THREE.Mesh(new THREE.BoxGeometry(1.18, 1.12, 0.1), walnutMat));
    addChildAt(winGroup, new THREE.Mesh(new THREE.PlaneGeometry(1.02, 0.96), this.bedroomWindowGlassMat), 0, 0, 0.06);
    addChildAt(winGroup, new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.96, 0.035), walnutMat), 0, 0, 0.07);
    addChildAt(winGroup, new THREE.Mesh(new THREE.BoxGeometry(1.02, 0.045, 0.035), walnutMat), 0, 0, 0.07);
    addChildAt(winGroup, new THREE.Mesh(new THREE.BoxGeometry(1.3, 0.06, 0.16), paleWoodMat), 0, -0.58, 0.04);
    this.group.add(winGroup);

    const rug = addChildAt(
      this.group,
      new THREE.Mesh(new THREE.BoxGeometry(1.85, 0.018, 1.45), new THREE.MeshStandardMaterial({ map: getKitchenTexture('kitchen-rug'), color: 0x7c8a99, roughness: 0.96 })),
      -0.25, 0.089, 0.1
    );
    rug.receiveShadow = true;

    const murphMat = addChildAt(
      this.group,
      new THREE.Mesh(new THREE.CylinderGeometry(0.46, 0.48, 0.018, 18), new THREE.MeshStandardMaterial({ map: createBraidedRugTexture(), color: 0xe6cfa8, roughness: 0.96 })),
      0.95, 0.089, 2.02
    );
    murphMat.receiveShadow = true;

    // =========================================================================
    // 2. BEDROOM CONTENTS (BED, WATER-ONLY NIGHTSTAND, COLD HEARTH, WALL DETAILS)
    // =========================================================================
    addContactShadow(1.45, 0.084, 1.25, 2.05, 1.32, 0.45);
    addBox([1.45, 0.28, 1.25], [1.74, 0.32, 1.04], paleWoodMat, true);
    addBox([2.28, 0.68, 1.25], [0.1, 0.96, 1.08], walnutMat, false);
    addBox([0.62, 0.44, 1.25], [0.09, 0.48, 1.08], walnutMat, false);
    addBox([1.45, 0.48, 1.25], [1.62, 0.12, 0.96], new THREE.MeshStandardMaterial({ color: 0xc2cbd4, roughness: 0.95 }), false);
    const pillow = addChildAt(this.group, new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.12, 0.72), pillowMat), 1.98, 0.6, 1.25);
    pillow.rotation.z = 0.26;
    // Second propped back pillow so Rashia rests naturally at ~40 deg when sitting up for her soup
    const pillow2 = addChildAt(this.group, new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.13, 0.66), pillowMat), 2.1, 0.72, 1.25);
    pillow2.rotation.z = 0.78;

    this.quiltBaseY = 0.63;
    this.quiltMesh = addChildAt(this.group, new THREE.Mesh(new THREE.BoxGeometry(1.18, 0.18, 0.98), quiltMat), 1.22, this.quiltBaseY, 1.25);
    const quiltFold = addChildAt(this.group, new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 0.96, 10), new THREE.MeshStandardMaterial({ color: 0xc7d0d9, roughness: 0.92 })), 1.78, 0.69, 1.25);
    quiltFold.rotation.x = Math.PI / 2;

    // Stuffed rabbit
    this.rabbitGroup = new THREE.Group();
    const plushMat = new THREE.MeshStandardMaterial({ color: 0xc8beb3, roughness: 0.95 });
    const earInnerMat = new THREE.MeshStandardMaterial({ color: 0xc49ba0, roughness: 0.92 });
    const stitchMat = new THREE.MeshStandardMaterial({ color: 0x262222, roughness: 0.6 });
    const rBody = new THREE.Mesh(new THREE.SphereGeometry(0.082, 10, 8), plushMat);
    rBody.scale.set(0.95, 1.25, 0.85);
    this.rabbitGroup.add(rBody);
    addChildAt(this.rabbitGroup, new THREE.Mesh(new THREE.SphereGeometry(0.064, 10, 8), plushMat), 0.02, 0.11, 0);
    for (const side of [-1, 1]) {
      const ear = addChildAt(this.rabbitGroup, new THREE.Mesh(new THREE.CapsuleGeometry(0.017, 0.075, 4, 6), plushMat), 0.015, 0.19, side * 0.032);
      ear.rotation.set(side * 0.22, 0, 0.15);
      const earIn = addChildAt(this.rabbitGroup, new THREE.Mesh(new THREE.CapsuleGeometry(0.009, 0.05, 4, 5), earInnerMat), 0.005, 0.185, side * 0.032);
      earIn.rotation.copy(ear.rotation);
      addChildAt(this.rabbitGroup, new THREE.Mesh(new THREE.SphereGeometry(0.008, 6, 5), stitchMat), -0.036, 0.118, side * 0.024);
    }
    this.rabbitGroup.position.set(1.52, 0.77, 1.5);
    this.rabbitGroup.rotation.set(0.35, 0.2, 0.95);
    this.group.add(this.rabbitGroup);

    // Fever stool
    const stoolX = 1.98;
    const stoolZ = 2.24;
    addContactShadow(stoolX, 0.084, stoolZ, 0.56, 0.56, 0.36);
    addChildAt(this.group, new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 0.045, 14), paleWoodMat), stoolX, 0.44, stoolZ);
    for (const [lx, lz] of [[-0.12, -0.12], [0.12, -0.12], [-0.12, 0.12], [0.12, 0.12]] as [number, number][]) {
      addChildAt(this.group, new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.026, 0.42, 6), walnutMat), stoolX + lx, 0.23, stoolZ + lz);
    }
    solids.addCircle(new THREE.Vector3(ox + stoolX, 0.25, oz + stoolZ), 0.24, 0.55);
    addChildAt(this.group, new THREE.Mesh(new THREE.CylinderGeometry(0.115, 0.08, 0.085, 14), new THREE.MeshStandardMaterial({ color: 0xcbd5df, roughness: 0.42 })), stoolX, 0.505, stoolZ);
    const feverWater = addChildAt(this.group, new THREE.Mesh(new THREE.CircleGeometry(0.1, 14), new THREE.MeshStandardMaterial({ color: 0x7ba5c7, roughness: 0.14, transparent: true, opacity: 0.85 })), stoolX, 0.54, stoolZ);
    feverWater.rotation.x = -Math.PI / 2;
    const dampCloth = addChildAt(this.group, new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.022, 0.11), new THREE.MeshStandardMaterial({ color: 0x9fb5c7, roughness: 0.95 })), stoolX - 0.055, 0.555, stoolZ + 0.02);
    dampCloth.rotation.z = 0.28;

    // Nightstand (water only)
    const nsX = 1.45;
    const nsZ = -0.12;
    addContactShadow(nsX, 0.084, nsZ, 0.78, 0.78, 0.42);
    addBox([nsX, 0.34, nsZ], [0.58, 0.54, 0.58], walnutMat, true);
    addBox([nsX, 0.625, nsZ], [0.64, 0.04, 0.64], paleWoodMat, false);
    const glassMat = new THREE.MeshStandardMaterial({ color: 0xdff2ff, roughness: 0.1, transparent: true, opacity: 0.52 });
    addChildAt(this.group, new THREE.Mesh(new THREE.CylinderGeometry(0.052, 0.042, 0.145, 16, 1, true), glassMat), nsX - 0.1, 0.72, nsZ + 0.06);
    const glassRim = addChildAt(this.group, new THREE.Mesh(new THREE.TorusGeometry(0.052, 0.005, 8, 18), new THREE.MeshStandardMaterial({ color: 0xeaf6ff, roughness: 0.15 })), nsX - 0.1, 0.792, nsZ + 0.06);
    glassRim.rotation.x = Math.PI / 2;
    addChildAt(this.group, new THREE.Mesh(new THREE.CylinderGeometry(0.046, 0.039, 0.095, 14), new THREE.MeshStandardMaterial({ color: 0x8cc8ef, roughness: 0.15, transparent: true, opacity: 0.78 })), nsX - 0.1, 0.695, nsZ + 0.06);
    const jugMat = new THREE.MeshStandardMaterial({ color: 0xd1dde8, roughness: 0.34 });
    addChildAt(this.group, new THREE.Mesh(new THREE.CylinderGeometry(0.056, 0.084, 0.18, 14), jugMat), nsX + 0.11, 0.735, nsZ - 0.06);
    addChildAt(this.group, new THREE.Mesh(new THREE.CylinderGeometry(0.044, 0.056, 0.06, 12), jugMat), nsX + 0.11, 0.85, nsZ - 0.06);
    const jugHandle = addChildAt(this.group, new THREE.Mesh(new THREE.TorusGeometry(0.048, 0.011, 6, 12, Math.PI), jugMat), nsX + 0.175, 0.76, nsZ - 0.06);
    jugHandle.rotation.z = -Math.PI / 2;

    // Cold bedroom hearth
    const hx = 0.25;
    const hz = -2.65;
    addBox([hx, 1.45, hz], [1.45, 2.85, 0.56], stoneMat, true);
    addBox([hx, 0.45, hz + 0.18], [0.82, 0.76, 0.28], new THREE.MeshStandardMaterial({ color: 0x181c22 }), false);
    addBox([hx, 0.12, hz + 0.36], [1.62, 0.1, 0.46], stoneMat, false);
    addBox([hx, 1.16, hz + 0.32], [1.65, 0.1, 0.28], walnutMat, false);
    addChildAt(this.group, new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.34, 0.08, 12), new THREE.MeshStandardMaterial({ color: 0x5c626b, roughness: 0.98 })), hx, 0.17, hz + 0.2);
    for (const [ex, ez] of [[-0.08, 0.22], [0.05, 0.19], [0.11, 0.24], [-0.02, 0.26]] as [number, number][]) {
      const eMat = new THREE.MeshStandardMaterial({ color: 0x6b2818, emissive: 0xd44618, emissiveIntensity: 0.55, roughness: 0.85 });
      this.emberMats.push(eMat);
      this.allowedEmissiveEntries.push({ mat: eMat, savedIntensity: 0.55 });
      addChildAt(this.group, new THREE.Mesh(new THREE.DodecahedronGeometry(0.032, 0), eMat), hx + ex, 0.205, hz + ez);
    }
    const hearthKettle = addChildAt(this.group, new THREE.Mesh(new THREE.SphereGeometry(0.115, 12, 10), darkIronMat), hx + 0.22, 0.25, hz + 0.34);
    hearthKettle.scale.set(1, 0.78, 1);

    const basketX = -0.86;
    const basketZ = -2.42;
    const basketMat = new THREE.MeshStandardMaterial({ color: 0x7a5c3f, roughness: 0.9, side: THREE.DoubleSide });
    addChildAt(this.group, new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.18, 0.32, 14, 1, true), basketMat), basketX, 0.24, basketZ);
    const logBasketRim = addChildAt(this.group, new THREE.Mesh(new THREE.TorusGeometry(0.24, 0.018, 8, 16), walnutMat), basketX, 0.4, basketZ);
    logBasketRim.rotation.x = Math.PI / 2;
    solids.addCircle(new THREE.Vector3(ox + basketX, 0.24, oz + basketZ), 0.26, 0.45);

    const candleX = hx + 0.56;
    const candleZ = hz + 0.34;
    addChildAt(this.group, new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.032, 0.14, 10), new THREE.MeshStandardMaterial({ color: 0xe6dcc8 })), candleX, 1.28, candleZ);
    const bedCandleFlameMat = new THREE.MeshStandardMaterial({ color: 0xffe096, emissive: 0xffb347, emissiveIntensity: 1.8 });
    this.allowedEmissiveEntries.push({ mat: bedCandleFlameMat, savedIntensity: 1.8 });
    this.candleFlame = addChildAt(this.group, new THREE.Mesh(new THREE.ConeGeometry(0.018, 0.055, 8), bedCandleFlameMat), candleX, 1.38, candleZ);

    const frameGroup = addChildAt(this.group, new THREE.Group(), hx - 0.15, 1.38, hz + 0.34);
    frameGroup.add(new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.34, 0.03), walnutMat));
    const photoCanvas = document.createElement('canvas');
    photoCanvas.width = 128; photoCanvas.height = 160;
    const pctx = photoCanvas.getContext('2d')!;
    pctx.fillStyle = '#c4b8a6'; pctx.fillRect(0, 0, 128, 160);
    pctx.fillStyle = '#5c4e44';
    pctx.beginPath(); pctx.arc(40, 56, 14, 0, Math.PI * 2); pctx.fill();
    pctx.beginPath(); pctx.arc(88, 58, 13, 0, Math.PI * 2); pctx.fill();
    pctx.beginPath(); pctx.arc(64, 84, 11, 0, Math.PI * 2); pctx.fill();
    pctx.fillRect(24, 72, 32, 72); pctx.fillRect(72, 74, 30, 70); pctx.fillRect(50, 96, 28, 48);
    const photoTex = new THREE.CanvasTexture(photoCanvas);
    photoTex.colorSpace = THREE.SRGBColorSpace;
    addChildAt(frameGroup, new THREE.Mesh(new THREE.PlaneGeometry(0.22, 0.28), new THREE.MeshStandardMaterial({ map: photoTex })), 0, 0, 0.018);

    const drawingMesh = addChildAt(this.group, new THREE.Mesh(new THREE.PlaneGeometry(0.54, 0.68), new THREE.MeshStandardMaterial({ map: snowmanTex, roughness: 0.88 })), w / 2 - 0.125, 1.56, 2.38);
    drawingMesh.rotation.set(0, -Math.PI / 2, 0.03);

    const makeCalendarTex = () => {
      const calCanvas = document.createElement('canvas');
      calCanvas.width = 128; calCanvas.height = 160;
      const cctx = calCanvas.getContext('2d')!;
      cctx.fillStyle = '#ece8df'; cctx.fillRect(0, 0, 128, 160);
      cctx.fillStyle = '#476582'; cctx.fillRect(0, 0, 128, 42);
      cctx.fillStyle = '#f2f5f8'; cctx.font = 'bold 18px sans-serif'; cctx.textAlign = 'center';
      cctx.fillText('DECEMBER', 64, 28);
      cctx.strokeStyle = '#9aa6b2'; cctx.lineWidth = 1.5;
      for (let r = 0; r < 5; r++) {
        for (let c = 0; c < 6; c++) {
          const rx = 10 + c * 18; const ry = 54 + r * 19;
          cctx.strokeRect(rx, ry, 16, 16);
          if (r * 6 + c < 23) {
            cctx.strokeStyle = '#b04848';
            cctx.beginPath(); cctx.moveTo(rx + 3, ry + 3); cctx.lineTo(rx + 13, ry + 13); cctx.stroke();
            cctx.strokeStyle = '#9aa6b2';
          }
        }
      }
      const tex = new THREE.CanvasTexture(calCanvas);
      tex.colorSpace = THREE.SRGBColorSpace;
      return tex;
    };
    const calTex = makeCalendarTex();
    const bedCal = addChildAt(this.group, new THREE.Mesh(new THREE.PlaneGeometry(0.36, 0.45), new THREE.MeshStandardMaterial({ map: calTex })), -1.86, 1.58, d / 2 - 0.125);
    bedCal.rotation.y = Math.PI;

    const hookPeg = addChildAt(this.group, new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.02, 0.1, 8), walnutMat), -w / 2 + 0.16, 1.46, 0.45);
    hookPeg.rotation.z = Math.PI / 2;
    addChildAt(this.group, new THREE.Mesh(new THREE.BoxGeometry(0.035, 0.56, 0.08), new THREE.MeshStandardMaterial({ color: 0x8f4650, roughness: 0.94 })), -w / 2 + 0.19, 1.15, 0.44);

    const bootMat = new THREE.MeshStandardMaterial({ color: 0x4f382b, roughness: 0.85 });
    for (const [bx, bz, ry] of [[-2.14, 0.34, 0.18], [-2.12, 0.52, -0.1]] as [number, number, number][]) {
      const boot = addChildAt(this.group, new THREE.Group(), bx, 0.08, bz);
      boot.rotation.y = ry;
      addChildAt(boot, new THREE.Mesh(new THREE.CylinderGeometry(0.048, 0.052, 0.16, 10), bootMat), 0, 0.09, 0);
      addChildAt(boot, new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.065, 0.088), bootMat), 0.04, 0.035, 0);
    }

    addChildAt(this.group, new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.36, 0.085), paleWoodMat), w / 2 - 0.125, 1.48, 0.2);
    addChildAt(this.group, new THREE.Mesh(new THREE.CylinderGeometry(0.011, 0.011, 0.26, 8), new THREE.MeshStandardMaterial({ color: 0xd9e4ee })), w / 2 - 0.14, 1.5, 0.2);

    // =========================================================================
    // 3. OPEN KITCHEN WING (4.4m x 5.0m: x in [-2.2, +2.2], z in [+3.0, +8.0])
    // =========================================================================
    const kw = this.kitchenAnchors.width;
    const kd = this.kitchenAnchors.depth;
    const kzCenter = 5.5;
    addBox([0, 0.04, kzCenter], [kw, 0.08, kd], kitchenHoneyFloorMat, false);
    const plankVarMat = new THREE.MeshStandardMaterial({ color: 0x916b44, map: plankMaps.map, roughness: 0.86 });
    for (const px of [-1.2, 0.15, 1.05]) {
      const strip = addChildAt(this.group, new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.004, kd - 0.2), plankVarMat), px, 0.082, kzCenter);
      strip.receiveShadow = true;
    }
    addBox([0, h + 0.08, kzCenter], [kw + 0.2, 0.16, kd + 0.2], walnutMat, false);
    for (const bz of [4.1, 5.5, 6.9]) addBox([0, h - 0.1, bz], [kw, 0.18, 0.18], walnutMat, false);

    addBox([-kw / 2, h / 2, kzCenter], [wallT, h, kd], kitchenCreamWallMat, true);
    addBox([-kw / 2 + 0.125, 0.52, kzCenter], [0.025, 1.0, kd - 0.16], kitchenPanelMat, false);
    addBox([kw / 2, h / 2, kzCenter], [wallT, h, kd], kitchenCreamWallMat, true);
    addBox([kw / 2 - 0.125, 0.52, kzCenter], [0.025, 1.0, kd - 0.16], kitchenPanelMat, false);
    addBox([0, h / 2, 8.0], [kw, h, wallT], kitchenCreamWallMat, true);
    addBox([0, 0.52, 7.875], [kw - 0.16, 1.0, 0.025], kitchenPanelMat, false);

    // Distinct zone floors
    const archRug = addChildAt(this.group, new THREE.Mesh(new THREE.BoxGeometry(1.75, 0.014, 1.05), new THREE.MeshStandardMaterial({ map: createBraidedRugTexture(), roughness: 0.94 })), 0.2, 0.088, 3.62);
    archRug.receiveShadow = true;
    const hearthTiles = addChildAt(this.group, new THREE.Mesh(new THREE.BoxGeometry(1.42, 0.016, 1.85), new THREE.MeshStandardMaterial({ map: createHearthTileTexture(), roughness: 0.88 })), 1.38, 0.089, 5.52);
    hearthTiles.receiveShadow = true;
    const prepFloorStrip = addChildAt(this.group, new THREE.Mesh(new THREE.BoxGeometry(2.22, 0.012, 0.72), new THREE.MeshStandardMaterial({ color: 0xdec49b, map: fineWoodMaps.map, roughness: 0.76 })), 0.08, 0.087, 6.68);
    prepFloorStrip.receiveShadow = true;
    const tableRunner = addChildAt(this.group, new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.014, 1.68), new THREE.MeshStandardMaterial({ map: getKitchenTexture('kitchen-rug'), color: 0x9b7e68, roughness: 0.95 })), -0.78, 0.088, 4.92);
    tableRunner.receiveShadow = true;

    // North wall large frosted window above prep counter (FIXED: child positions set on children!)
    const kWin = addChildAt(this.group, new THREE.Group(), 0.08, 1.82, 7.86);
    kWin.rotation.y = Math.PI;
    kWin.add(new THREE.Mesh(new THREE.BoxGeometry(1.66, 1.18, 0.1), walnutMat));
    addChildAt(kWin, new THREE.Mesh(new THREE.PlaneGeometry(1.48, 1.0), this.kitchenWindowGlassMat), 0, 0, 0.06);
    addChildAt(kWin, new THREE.Mesh(new THREE.BoxGeometry(0.045, 1.0, 0.035), walnutMat), 0, 0, 0.07);
    addChildAt(kWin, new THREE.Mesh(new THREE.BoxGeometry(1.48, 0.045, 0.035), walnutMat), 0, 0, 0.07);
    addChildAt(kWin, new THREE.Mesh(new THREE.BoxGeometry(1.78, 0.06, 0.2), pineTopMat), 0, -0.6, 0.07);
    addChildAt(kWin, new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.048, 0.1, 10), new THREE.MeshStandardMaterial({ color: 0xb85a3a, roughness: 0.8 })), -0.52, -0.52, 0.11);
    addChildAt(kWin, new THREE.Mesh(new THREE.DodecahedronGeometry(0.08, 0), new THREE.MeshStandardMaterial({ color: 0x438854, roughness: 0.86 })), -0.52, -0.43, 0.11);
    const patchCream = new THREE.MeshStandardMaterial({ color: 0xebd8b8, roughness: 0.92 });
    for (const sx of [-0.79, 0.79]) {
      addChildAt(kWin, new THREE.Mesh(new THREE.BoxGeometry(0.22, 1.24, 0.05), redAccentMat), sx, 0, 0.08);
      addChildAt(kWin, new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.14, 0.058), patchCream), sx, -0.24, 0.082);
    }
    const appleStr = addChildAt(kWin, new THREE.Mesh(new THREE.CylinderGeometry(0.006, 0.006, 1.56, 6), walnutMat), 0, 0.68, 0.09);
    appleStr.rotation.z = Math.PI / 2;
    const appleSliceMat = new THREE.MeshStandardMaterial({ color: 0xd9a466, roughness: 0.85 });
    for (let a = -3; a <= 3; a++) {
      const slice = addChildAt(kWin, new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.042, 0.012, 10), appleSliceMat), a * 0.21, 0.62 - Math.abs(a) * 0.01, 0.095);
      slice.rotation.x = Math.PI / 2;
    }
    const paperStar = addChildAt(kWin, new THREE.Mesh(new THREE.OctahedronGeometry(0.068, 0), new THREE.MeshStandardMaterial({ color: 0xe6d6b4, roughness: 0.92 })), 0.36, 0.24, 0.11);
    paperStar.scale.set(1, 1, 0.25);

    // =========================================================================
    // NORTH WALL PREP COUNTER (2.20m LONG, 0.92m TALL, LIGHT PINE TOP)
    // LARGE 0.70m x 0.45m DARK WALNUT CHOPPING BOARD CENTERED + "CHOP" SIGN +
    // KNIFE + RAW BOWL (LEFT) + CHOPPED BOWL (RIGHT) + DARK STONE MORTAR (FAR RIGHT)
    // =========================================================================
    const pcX = 0.08;
    const pcZ = 7.42;
    addContactShadow(pcX, 0.084, pcZ - 0.04, 2.42, 0.98, 0.46);
    addBox([pcX, 0.44, pcZ], [2.2, 0.8, 0.74], walnutMat, true);
    for (const dx of [-0.68, 0.0, 0.68]) {
      addBox([pcX + dx, 0.66, pcZ - 0.375], [0.54, 0.18, 0.025], sagePantryMat, false);
      addChildAt(this.group, new THREE.Mesh(new THREE.SphereGeometry(0.02, 8, 6), brassMat), pcX + dx, 0.66, pcZ - 0.398);
    }
    // Bevelled pale pine countertop finishing cleanly at y = 0.92m
    addBox([pcX, 0.87, pcZ], [2.26, 0.042, 0.8], pineTopMat, false);
    addBox([pcX, 0.904, pcZ], [2.22, 0.032, 0.76], pineTopMat, false);

    // --- STATION: PREP COUNTER (SITS CLEANLY ON TOP OF COUNTER AT y = 0.920!) ---
    const prepGroup = addChildAt(this.group, new THREE.Group(), -0.06, 0.92, 7.38);

    const addCounterAO = (parent: THREE.Object3D, x: number, z: number, sx: number, sz: number) => {
      const ao = addChildAt(
        parent,
        new THREE.Mesh(new THREE.PlaneGeometry(sx, sz), new THREE.MeshBasicMaterial({ map: contactShadowTex, transparent: true, opacity: 0.34, depthWrite: false })),
        x, 0.002, z
      );
      ao.rotation.x = -Math.PI / 2;
      markIgnoreRaycast(ao);
    };
    addCounterAO(prepGroup, 0, 0, 0.78, 0.54);
    addCounterAO(prepGroup, -0.56, 0.0, 0.34, 0.34);
    addCounterAO(prepGroup, 0.54, 0.0, 0.34, 0.34);

    // LARGE 0.70m x 0.45m DARK WALNUT CHOPPING BOARD (contrasts starkly with pale pine countertop!)
    const choppingBoardGroup = addChildAt(prepGroup, new THREE.Group(), 0, 0, 0);
    const boardBase = addChildAt(choppingBoardGroup, new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.032, 0.45), walnutMat), 0, 0.016, 0);
    boardBase.castShadow = true;
    boardBase.receiveShadow = true;
    const boardTop = addChildAt(
      choppingBoardGroup,
      new THREE.Mesh(new THREE.BoxGeometry(0.65, 0.012, 0.4), new THREE.MeshStandardMaterial({ color: 0x5c3e2a, map: fineWoodMaps.map, roughness: 0.72 })),
      0, 0.036, 0
    );
    boardTop.receiveShadow = true;

    // Resting 1.3x Chef's Knife ON the chopping board (lifts into viewmodel during chop!)
    this.knifeRestingGroup.position.set(0.2, 0.056, -0.1);
    this.knifeRestingGroup.rotation.y = 0.32;
    addChildAt(this.knifeRestingGroup, new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.01, 0.058), new THREE.MeshStandardMaterial({ color: 0xdce4ee, metalness: 0.82, roughness: 0.22 })), -0.06, 0, 0);
    addChildAt(this.knifeRestingGroup, new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.028, 0.036), honeySpoonMat), 0.13, 0, 0);
    prepGroup.add(this.knifeRestingGroup);

    // Raw Ingredients Bowl (LEFT of chopping board: x = -0.56)
    const rawBowlGroup = addChildAt(prepGroup, new THREE.Group(), -0.56, 0, 0);
    const bowlWoodMat = new THREE.MeshStandardMaterial({ color: 0x7a4e2e, roughness: 0.74 });
    addChildAt(rawBowlGroup, new THREE.Mesh(new THREE.CylinderGeometry(0.155, 0.105, 0.11, 14), bowlWoodMat), 0, 0.055, 0);

    const potatoMat = new THREE.MeshStandardMaterial({ color: 0xc29860, roughness: 0.86 });
    const carrotMat = new THREE.MeshStandardMaterial({ color: 0xeb7f1c, roughness: 0.72 });
    const leekMat = new THREE.MeshStandardMaterial({ color: 0x4f9458, roughness: 0.78 });
    const leekWhiteMat = new THREE.MeshStandardMaterial({ color: 0xe6ebd8, roughness: 0.76 });
    const mushCapMat = new THREE.MeshStandardMaterial({ color: 0xb84038, roughness: 0.68 });
    const mushStemMat = new THREE.MeshStandardMaterial({ color: 0xe6dac4, roughness: 0.82 });

    const makeRawVegMesh = (kind: ChopIngredientId, scale = 1.0): THREE.Group => {
      const g = new THREE.Group();
      if (kind === 'potatoes') {
        const p1 = addChildAt(g, new THREE.Mesh(new THREE.SphereGeometry(0.068 * scale, 10, 8), potatoMat), 0, 0.055 * scale, 0);
        p1.scale.set(1.3, 0.85, 0.95);
      } else if (kind === 'carrots') {
        const c1 = addChildAt(g, new THREE.Mesh(new THREE.ConeGeometry(0.038 * scale, 0.22 * scale, 10), carrotMat), 0, 0.036 * scale, 0);
        c1.rotation.z = Math.PI / 2;
        const leaf = addChildAt(g, new THREE.Mesh(new THREE.ConeGeometry(0.028 * scale, 0.06 * scale, 6), leekMat), -0.12 * scale, 0.036 * scale, 0);
        leaf.rotation.z = -Math.PI / 2;
      } else if (kind === 'leeks') {
        const stalk = addChildAt(g, new THREE.Mesh(new THREE.CylinderGeometry(0.028 * scale, 0.032 * scale, 0.14 * scale, 10), leekWhiteMat), 0.05 * scale, 0.03 * scale, 0);
        stalk.rotation.z = Math.PI / 2;
        const greenTop = addChildAt(g, new THREE.Mesh(new THREE.CylinderGeometry(0.034 * scale, 0.028 * scale, 0.13 * scale, 10), leekMat), -0.08 * scale, 0.03 * scale, 0);
        greenTop.rotation.z = Math.PI / 2;
      } else {
        addChildAt(g, new THREE.Mesh(new THREE.CylinderGeometry(0.022 * scale, 0.026 * scale, 0.065 * scale, 8), mushStemMat), 0, 0.032 * scale, 0);
        const cap = addChildAt(g, new THREE.Mesh(new THREE.SphereGeometry(0.062 * scale, 10, 8), mushCapMat), 0, 0.072 * scale, 0);
        cap.scale.set(1.15, 0.62, 1.15);
      }
      return g;
    };

    const rawPot = addChildAt(rawBowlGroup, makeRawVegMesh('potatoes', 0.85), -0.04, 0.07, 0.03);
    const rawCar = addChildAt(rawBowlGroup, makeRawVegMesh('carrots', 0.82), 0.04, 0.08, -0.02);
    rawCar.rotation.y = 0.5;
    const rawLeek = addChildAt(rawBowlGroup, makeRawVegMesh('leeks', 0.82), 0, 0.09, -0.04);
    rawLeek.rotation.y = -0.4;
    const rawMush = addChildAt(rawBowlGroup, makeRawVegMesh('mushrooms', 0.9), 0.03, 0.07, 0.05);
    this.rawBowlItems = { potatoes: rawPot, carrots: rawCar, leeks: rawLeek, mushrooms: rawMush };

    // Real 3D Active Raw Vegetables placed RIGHT ON TOP OF THE CHOPPING BOARD during Step 3!
    const boardPot = addChildAt(prepGroup, makeRawVegMesh('potatoes', 1.35), -0.04, 0.042, 0.02);
    const boardCar = addChildAt(prepGroup, makeRawVegMesh('carrots', 1.35), -0.04, 0.042, 0.02);
    const boardLeek = addChildAt(prepGroup, makeRawVegMesh('leeks', 1.35), -0.04, 0.042, 0.02);
    const boardMush = addChildAt(prepGroup, makeRawVegMesh('mushrooms', 1.4), -0.04, 0.042, 0.02);
    [boardPot, boardCar, boardLeek, boardMush].forEach(g => { g.visible = false; });
    this.boardVegItems = { potatoes: boardPot, carrots: boardCar, leeks: boardLeek, mushrooms: boardMush };

    // Pooled sliced veggie pieces falling off the knife toward the chopped bowl!
    const sliceGeo = new THREE.BoxGeometry(0.046, 0.026, 0.046);
    for (let i = 0; i < 12; i++) {
      const m = new THREE.Mesh(sliceGeo, new THREE.MeshStandardMaterial({ color: 0xeb7f1c, roughness: 0.7 }));
      m.visible = false;
      markIgnoreRaycast(m);
      prepGroup.add(m);
      this.chopSlicePieces.push({ mesh: m, vx: 0, vy: 0, vz: 0, age: 99, life: 0.45 });
    }

    // Chopped Pieces Bowl (RIGHT of chopping board: x = +0.54)
    const choppedBowlGroup = addChildAt(prepGroup, new THREE.Group(), 0.54, 0, 0);
    addChildAt(choppedBowlGroup, new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.1, 0.105, 14), creamCeramicMat), 0, 0.052, 0);
    const bitColors = [0xc29860, 0xeb7f1c, 0x4f9458, 0xb84038, 0x458858];
    this.choppedBowlFill = addChildAt(choppedBowlGroup, new THREE.Group(), 0, 0.095, 0);
    for (let i = 0; i < 10; i++) {
      const chunk = addChildAt(
        this.choppedBowlFill,
        new THREE.Mesh(new THREE.BoxGeometry(0.042, 0.028, 0.042), new THREE.MeshStandardMaterial({ color: bitColors[i % 4], roughness: 0.7 })),
        ((i % 3) - 1) * 0.042, Math.floor(i / 4) * 0.022, (Math.floor(i / 2) % 2 - 0.5) * 0.052
      );
      chunk.visible = false;
    }

    // Dedicated invisible interaction box for prep counter (FIXED: position set on mesh, NOT prepGroup!)
    const prepHitbox = addChildAt(prepGroup, new THREE.Mesh(new THREE.BoxGeometry(1.16, 0.42, 0.68), new THREE.MeshBasicMaterial({ visible: false })), 0, 0.21, 0);
    prepHitbox.userData.isInteractVolume = true;

    // --- STATION: HEAVY DARK STONE MORTAR & PALE WOODEN PESTLE (RIGHT OF CHOPPING BOARD, y = 0.920!) ---
    const mortarGroup = addChildAt(this.group, new THREE.Group(), 0.88, 0.92, 7.38);
    addCounterAO(mortarGroup, 0, 0, 0.34, 0.34);

    const mortarCupGroup = addChildAt(mortarGroup, new THREE.Group(), 0, 0, 0);
    const mortarOuter = addChildAt(mortarCupGroup, new THREE.Mesh(new THREE.CylinderGeometry(0.115, 0.09, 0.155, 16), darkMortarMat), 0, 0.078, 0);
    mortarOuter.castShadow = true;
    const mortarRim = addChildAt(mortarCupGroup, new THREE.Mesh(new THREE.TorusGeometry(0.112, 0.016, 8, 18), darkMortarMat), 0, 0.155, 0);
    mortarRim.rotation.x = Math.PI / 2;
    const mortarHollow = addChildAt(mortarCupGroup, new THREE.Mesh(new THREE.CircleGeometry(0.092, 14), new THREE.MeshStandardMaterial({ color: 0x24282e, roughness: 0.95 })), 0, 0.135, 0);
    mortarHollow.rotation.x = -Math.PI / 2;

    this.pestleGroup.position.set(0.01, 0.14, 0);
    const pestleShaft = addChildAt(this.pestleGroup, new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.036, 0.24, 10), birchPestleMat), 0.03, 0.08, 0);
    pestleShaft.rotation.z = -0.36;
    pestleShaft.castShadow = true;
    mortarGroup.add(this.pestleGroup);

    const thymeMat = new THREE.MeshStandardMaterial({ color: 0x458c56, roughness: 0.85 });
    const mortarThyme = addChildAt(mortarGroup, new THREE.Mesh(new THREE.SphereGeometry(0.062, 8, 6), thymeMat), 0, 0.142, 0);
    mortarThyme.scale.set(1.2, 0.45, 1.1);
    addChildAt(mortarGroup, new THREE.Mesh(new THREE.ConeGeometry(0.072, 0.04, 8), thymeMat), -0.14, 0.02, -0.13);
    addChildAt(mortarGroup, new THREE.Mesh(new THREE.CylinderGeometry(0.072, 0.052, 0.055, 12), creamCeramicMat), 0.16, 0.028, -0.14);
    this.crushedThymeFill = addChildAt(mortarGroup, new THREE.Group(), 0.16, 0.052, -0.14);
    const crushedMound = addChildAt(this.crushedThymeFill, new THREE.Mesh(new THREE.SphereGeometry(0.055, 8, 6), thymeMat), 0, 0, 0);
    crushedMound.scale.set(1, 0.4, 1);
    this.crushedThymeFill.visible = false;

    const mortarHitbox = addChildAt(mortarGroup, new THREE.Mesh(new THREE.BoxGeometry(0.52, 0.42, 0.56), new THREE.MeshBasicMaterial({ visible: false })), 0, 0.2, 0);
    mortarHitbox.userData.isInteractVolume = true;

    // --- NW CORNER: PAINTED SAGE-GREEN PANTRY CUPBOARD (FIXED: sits at y = 0.08!) ---
    const pantryGroup = addChildAt(this.group, new THREE.Group(), -1.62, 0.08, 7.48);
    addContactShadow(-1.62, 0.084, 7.44, 1.12, 0.78, 0.45);
    const pantryCab = addChildAt(pantryGroup, new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.96, 0.58), sagePantryMat), 0, 0.48, 0);
    pantryCab.castShadow = true;
    addChildAt(pantryGroup, new THREE.Mesh(new THREE.BoxGeometry(0.98, 0.05, 0.64), pineTopMat), 0, 0.985, 0);
    addChildAt(pantryGroup, new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.52, 0.02), redAccentMat), 0, 0.54, -0.298);
    addChildAt(pantryGroup, new THREE.Mesh(new THREE.TorusGeometry(0.05, 0.014, 6, 12), redAccentMat), 0, 0.72, -0.308);
    addChildAt(pantryGroup, new THREE.Mesh(new THREE.BoxGeometry(0.98, 0.045, 0.3), sagePantryMat), 0, 1.56, 0.12);
    const jarSpecs: Array<{ x: number; color: number; label: string }> = [
      { x: -0.34, color: 0xebeef2, label: 'SALT' },
      { x: -0.11, color: 0x3b3532, label: 'PEPPER' },
      { x: 0.12, color: 0x528858, label: 'BAY' },
      { x: 0.35, color: 0xebd9b0, label: 'SUGAR' }
    ];
    for (const js of jarSpecs) {
      addChildAt(pantryGroup, new THREE.Mesh(new THREE.CylinderGeometry(0.072, 0.076, 0.2, 12), new THREE.MeshStandardMaterial({ color: js.color, roughness: 0.38 })), js.x, 1.68, 0.12);
      addChildAt(pantryGroup, new THREE.Mesh(new THREE.CylinderGeometry(0.076, 0.076, 0.028, 12), brassMat), js.x, 1.79, 0.12);
    }
    addChildAt(pantryGroup, new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.068, 0.15, 12), new THREE.MeshStandardMaterial({ color: 0x2f5b46, roughness: 0.38, metalness: 0.25 })), -0.26, 1.08, -0.02);
    addChildAt(pantryGroup, new THREE.Mesh(new THREE.CylinderGeometry(0.074, 0.074, 0.028, 12), redAccentMat), -0.26, 1.165, -0.02);
    const pantryHitbox = addChildAt(pantryGroup, new THREE.Mesh(new THREE.BoxGeometry(1.0, 1.9, 0.65), new THREE.MeshBasicMaterial({ visible: false })), 0, 0.95, 0);
    pantryHitbox.userData.isInteractVolume = true;
    solids.addBox(new THREE.Vector3(ox - 1.62, 0.56, oz + 7.48), new THREE.Vector3(0.98, 1.05, 0.64), 0);
    this.flavourObjects.push({ id: 'pantry', object: pantryGroup, label: 'check the pantry shelf' });

    const breadBox = addChildAt(this.group, new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.2, 0.24), pineTopMat), -1.42, 1.19, 7.48);
    this.flavourObjects.push({ id: 'breadBox', object: breadBox, label: 'check the bread box' });

    // --- NE CORNER: WATER BUCKET ON STOOL (y = 0.08!) + LIDDED WATER BARREL REFILL SOURCE ---
    const wtX = 1.62;
    const wtZ = 6.92;
    addContactShadow(wtX, 0.084, wtZ, 0.72, 0.72, 0.42);
    const waterGroup = addChildAt(this.group, new THREE.Group(), wtX, 0.08, wtZ);
    addChildAt(waterGroup, new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.28, 0.055, 14), pineTopMat), 0, 0.42, 0);
    for (const [lx, lz] of [[-0.16, -0.16], [0.16, -0.16], [-0.16, 0.16], [0.16, 0.16]] as [number, number][]) {
      addChildAt(waterGroup, new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.03, 0.4, 6), walnutMat), lx, 0.2, lz);
    }
    const bucketBody = addChildAt(waterGroup, new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.19, 0.39, 16), paleWoodMat), 0, 0.64, 0);
    bucketBody.castShadow = true;
    for (const by of [0.54, 0.74]) {
      const band = addChildAt(waterGroup, new THREE.Mesh(new THREE.TorusGeometry(0.222, 0.013, 6, 18), darkIronMat), 0, by, 0);
      band.rotation.x = Math.PI / 2;
    }
    this.bucketWaterMesh = addChildAt(waterGroup, new THREE.Mesh(new THREE.CircleGeometry(0.215, 16), new THREE.MeshStandardMaterial({ color: 0x5da4d6, roughness: 0.14 })), 0, 0.79, 0);
    this.bucketWaterMesh.rotation.x = -Math.PI / 2;
    this.bucketIceMesh = addChildAt(waterGroup, new THREE.Mesh(new THREE.CylinderGeometry(0.222, 0.222, 0.022, 16), new THREE.MeshStandardMaterial({ color: 0xdff2ff, roughness: 0.12, transparent: true, opacity: 0.78 })), 0, 0.805, 0);
    // Floating cracked ice chunks (shown once ice is cracked in Step 2!)
    this.bucketIceChunks.position.set(0, 0.795, 0);
    const chunkMat = new THREE.MeshStandardMaterial({ color: 0xe6f7ff, roughness: 0.14, transparent: true, opacity: 0.82 });
    for (const [cx, cz, ry] of [[-0.08, 0.05, 0.4], [0.07, -0.06, 1.1], [0.02, 0.09, 2.2], [-0.07, -0.08, 0.8]] as [number, number, number][]) {
      const ch = addChildAt(this.bucketIceChunks, new THREE.Mesh(new THREE.BoxGeometry(0.075, 0.014, 0.055), chunkMat), cx, 0, cz);
      ch.rotation.y = ry;
    }
    this.bucketIceChunks.visible = false;
    waterGroup.add(this.bucketIceChunks);

    // Iron ladle resting across bucket rim
    const rimLadleHandle = addChildAt(waterGroup, new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, 0.42, 8), darkIronMat), 0, 0.85, 0.08);
    rimLadleHandle.rotation.z = Math.PI / 2;
    addChildAt(waterGroup, new THREE.Mesh(new THREE.SphereGeometry(0.055, 10, 8, 0, Math.PI * 2, Math.PI * 0.45, Math.PI * 0.55), darkIronMat), -0.14, 0.82, 0.08);
    solids.addCircle(new THREE.Vector3(ox + wtX, 0.45, oz + wtZ), 0.3, 0.92);

    // LIDDED WATER BARREL REFILL SOURCE right beside the bucket (x = +1.68, z = +7.58, y = 0.08!)
    const brX = 1.68;
    const brZ = 7.58;
    addContactShadow(brX, 0.084, brZ, 0.74, 0.74, 0.44);
    this.waterBarrelInteractable.position.set(brX, 0.08, brZ);
    const barrelBody = addChildAt(this.waterBarrelInteractable, new THREE.Mesh(new THREE.CylinderGeometry(0.27, 0.25, 0.78, 16), walnutMat), 0, 0.39, 0);
    barrelBody.castShadow = true;
    for (const hy of [0.18, 0.42, 0.66]) {
      const hoop = addChildAt(this.waterBarrelInteractable, new THREE.Mesh(new THREE.TorusGeometry(0.268, 0.014, 6, 18), darkIronMat), 0, hy, 0);
      hoop.rotation.x = Math.PI / 2;
    }
    // Fitted wooden barrel lid + handle
    addChildAt(this.waterBarrelInteractable, new THREE.Mesh(new THREE.CylinderGeometry(0.275, 0.275, 0.04, 16), pineTopMat), 0, 0.8, 0);
    addChildAt(this.waterBarrelInteractable, new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.035, 0.035), walnutMat), 0, 0.835, 0);
    this.group.add(this.waterBarrelInteractable);
    solids.addCircle(new THREE.Vector3(ox + brX, 0.45, oz + brZ), 0.3, 0.92);

    // =========================================================================
    // EAST WALL HEARTH ZONE: UTENSIL RAIL + STOVE + DEEP RED STOCKPOT + LID + WOODBOX + MATCHES
    // =========================================================================
    const stX = 1.62;
    const stZ = 5.52;
    addBox([2.06, 1.42, 5.88], [0.07, 2.48, 2.02], new THREE.MeshStandardMaterial({ color: 0x2c2f35, map: stoneMaps.map, roughness: 0.94 }), false);
    addContactShadow(stX - 0.08, 0.092, stZ, 1.24, 1.54, 0.52);

    // Utensil rail LEFT of stove at eye height (1.42m) against dark soot wall
    const utensilRailBar = addChildAt(this.group, new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, 0.56, 8), brassMat), 2.01, 1.56, 6.42);
    utensilRailBar.rotation.x = Math.PI / 2;

    this.spoonRailInteractable.position.set(2.0, 1.42, 6.36);
    const spoonHitbox = addChildAt(this.spoonRailInteractable, new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.62, 0.46), new THREE.MeshBasicMaterial({ visible: false })), 0, 0, 0);
    spoonHitbox.userData.isInteractVolume = true;
    this.group.add(this.spoonRailInteractable);

    this.railSpoonGroup.position.set(2.0, 1.38, 6.32);
    const railSpoonHandle = addChildAt(this.railSpoonGroup, new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.019, 0.34, 8), honeySpoonMat), 0, 0.04, 0);
    const railSpoonBowl = addChildAt(this.railSpoonGroup, new THREE.Mesh(new THREE.SphereGeometry(0.056, 12, 8), honeySpoonMat), 0, -0.15, 0);
    railSpoonBowl.scale.set(0.42, 1.45, 1.05);
    addChildAt(this.railSpoonGroup, new THREE.Mesh(new THREE.TorusGeometry(0.022, 0.006, 6, 10), brassMat), 0, 0.19, 0);

    this.spoonOutlineMat = new THREE.MeshBasicMaterial({ color: 0xf4e8ce, side: THREE.BackSide, transparent: true, opacity: KITCHEN_VISUAL_CONFIG.outlineIntensity, depthWrite: false });
    for (const part of [railSpoonHandle, railSpoonBowl]) {
      const hull = new THREE.Mesh(part.geometry, this.spoonOutlineMat);
      hull.position.copy(part.position);
      hull.rotation.copy(part.rotation);
      hull.scale.copy(part.scale).multiplyScalar(1.12);
      this.spoonOutlineGroup.add(hull);
    }
    markIgnoreRaycast(this.spoonOutlineGroup);
    this.spoonOutlineGroup.visible = false;
    this.railSpoonGroup.add(this.spoonOutlineGroup);
    this.group.add(this.railSpoonGroup);

    // Iron Ladle hanging beside the spoon on the same rail
    const railLadleGroup = addChildAt(this.group, new THREE.Group(), 2.0, 1.38, 6.52);
    addChildAt(railLadleGroup, new THREE.Mesh(new THREE.CylinderGeometry(0.013, 0.015, 0.34, 8), darkIronMat), 0, 0.04, 0);
    const rLadleCup = addChildAt(railLadleGroup, new THREE.Mesh(new THREE.SphereGeometry(0.062, 12, 8), darkIronMat), -0.02, -0.15, 0);
    rLadleCup.scale.set(0.65, 0.85, 1.0);
    addChildAt(railLadleGroup, new THREE.Mesh(new THREE.TorusGeometry(0.022, 0.006, 6, 10), brassMat), 0, 0.19, 0);

    // CAST-IRON WOOD STOVE (faces WEST into the walking lane!)
    const stoveGroup = addChildAt(this.group, new THREE.Group(), stX, 0.08, stZ);
    stoveGroup.rotation.y = -Math.PI / 2;

    const stoveBody = addChildAt(stoveGroup, new THREE.Mesh(new THREE.BoxGeometry(1.18, 0.82, 0.78), darkIronMat), 0, 0.45, 0);
    stoveBody.castShadow = true;
    for (const [cx, cz] of [[-0.57, -0.37], [0.57, -0.37], [-0.57, 0.37], [0.57, 0.37]] as [number, number][]) {
      addChildAt(stoveGroup, new THREE.Mesh(new THREE.CylinderGeometry(0.052, 0.056, 0.84, 10), darkIronMat), cx, 0.45, cz);
      addChildAt(stoveGroup, new THREE.Mesh(new THREE.SphereGeometry(0.052, 8, 6), brassMat), cx, 0.04, cz);
    }
    addChildAt(stoveGroup, new THREE.Mesh(new THREE.BoxGeometry(1.26, 0.045, 0.86), darkIronMat), 0, 0.87, 0);
    const brassRail = addChildAt(stoveGroup, new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, 1.14, 8), brassMat), 0, 0.8, 0.45);
    brassRail.rotation.z = Math.PI / 2;
    markIgnoreRaycast(brassRail);
    const redTowel = addChildAt(stoveGroup, new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.36, 0.025), redAccentMat), 0.34, 0.63, 0.465);
    markIgnoreRaycast(redTowel);

    // Stove-front ceramic spoon rest + second wooden spoon
    const spoonRestGroup = addChildAt(stoveGroup, new THREE.Group(), -0.44, 0.892, 0.24);
    addChildAt(spoonRestGroup, new THREE.Mesh(new THREE.CylinderGeometry(0.082, 0.068, 0.018, 12), creamCeramicMat), 0, 0.009, 0);
    const restSpoonShaft = addChildAt(spoonRestGroup, new THREE.Mesh(new THREE.CylinderGeometry(0.011, 0.013, 0.24, 7), honeySpoonMat), 0.02, 0.026, 0);
    restSpoonShaft.rotation.set(0, 0.35, Math.PI / 2);
    const restSpoonHead = addChildAt(spoonRestGroup, new THREE.Mesh(new THREE.SphereGeometry(0.036, 8, 6), honeySpoonMat), -0.08, 0.026, -0.04);
    restSpoonHead.scale.set(1.25, 0.42, 0.9);

    // Utensil crock on stove right
    addChildAt(stoveGroup, new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.065, 0.19, 12), creamCeramicMat), 0.48, 0.99, -0.2);
    for (const [ux, rz] of [[-0.02, 0.16], [0.02, -0.18], [0, 0.05]] as [number, number][]) {
      const ut = addChildAt(stoveGroup, new THREE.Mesh(new THREE.CylinderGeometry(0.01, 0.012, 0.24, 6), honeySpoonMat), 0.48 + ux, 1.13, -0.2);
      ut.rotation.z = rz;
    }

    for (const [px, pz] of [[-0.1, 0.16], [0.24, -0.1]] as [number, number][]) {
      addChildAt(stoveGroup, new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 0.028, 16), new THREE.MeshStandardMaterial({ color: 0x16191f, roughness: 0.42, metalness: 0.78 })), px, 0.9, pz);
    }
    addChildAt(stoveGroup, new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.38, 0.04), new THREE.MeshStandardMaterial({ color: 0x2c323c, metalness: 0.65, roughness: 0.48 })), 0.26, 0.44, 0.4);
    addChildAt(stoveGroup, new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.024, 0.03), brassMat), 0.26, 0.56, 0.435);
    addChildAt(stoveGroup, new THREE.Mesh(new THREE.PlaneGeometry(0.22, 0.22), new THREE.MeshBasicMaterial({ map: createChalkHeartTexture(), transparent: true })), 0.26, 0.42, 0.425);

    addChildAt(stoveGroup, new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.36, 0.32), new THREE.MeshStandardMaterial({ color: 0x121316 })), -0.24, 0.44, 0.25);
    this.fireboxDoorPivot.position.set(-0.45, 0.44, 0.41);
    addChildAt(this.fireboxDoorPivot, new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.36, 0.04), new THREE.MeshStandardMaterial({ color: 0x2e3440, metalness: 0.68, roughness: 0.46 })), 0.21, 0, 0);
    addChildAt(this.fireboxDoorPivot, new THREE.Mesh(new THREE.SphereGeometry(0.026, 8, 6), brassMat), 0.36, 0, 0.032);
    stoveGroup.add(this.fireboxDoorPivot);

    this.kindlingGroup.position.set(-0.24, 0.32, 0.28);
    for (let k = 0; k < 5; k++) {
      const twig = addChildAt(this.kindlingGroup, new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.015, 0.24, 5), pineTopMat), (k - 2) * 0.04, 0.01, (k % 2) * 0.03);
      twig.rotation.set(0.2, k * 0.6, Math.PI / 2);
    }
    this.kindlingGroup.visible = false;
    stoveGroup.add(this.kindlingGroup);

    const logGeo = new THREE.CylinderGeometry(0.045, 0.048, 0.3, 8);
    this.stoveLog1 = addChildAt(stoveGroup, new THREE.Mesh(logGeo, walnutMat), -0.24, 0.38, 0.27);
    this.stoveLog1.rotation.z = Math.PI / 2;
    this.stoveLog1.visible = false;
    this.stoveLog2 = addChildAt(stoveGroup, new THREE.Mesh(logGeo, walnutMat), -0.22, 0.44, 0.29);
    this.stoveLog2.rotation.set(0, 0.28, Math.PI / 2);
    this.stoveLog2.visible = false;

    // ALLOWED EMITTER 2: Stove fire flames
    this.stoveFlameGroup.position.set(-0.24, 0.44, 0.32);
    const flameMat1 = new THREE.MeshStandardMaterial({ color: 0xff8c24, emissive: 0xff7014, emissiveIntensity: 1.9 });
    const flameMat2 = new THREE.MeshStandardMaterial({ color: 0xffe468, emissive: 0xffcb3b, emissiveIntensity: 2.2 });
    this.allowedEmissiveEntries.push({ mat: flameMat1, savedIntensity: 1.9 }, { mat: flameMat2, savedIntensity: 2.2 });
    for (let f = 0; f < 3; f++) {
      addChildAt(this.stoveFlameGroup, new THREE.Mesh(new THREE.ConeGeometry(0.068, 0.24, 7), f === 1 ? flameMat2 : flameMat1), (f - 1) * 0.08, 0.05, 0);
    }
    markIgnoreRaycast(this.stoveFlameGroup);
    this.stoveFlameGroup.visible = false;
    stoveGroup.add(this.stoveFlameGroup);

    addChildAt(stoveGroup, new THREE.Mesh(new THREE.CylinderGeometry(0.092, 0.092, 2.08, 12), darkIronMat), -0.34, 1.9, -0.22);
    const pipeCollar = addChildAt(stoveGroup, new THREE.Mesh(new THREE.TorusGeometry(0.1, 0.018, 8, 16), brassMat), -0.34, 0.92, -0.22);
    pipeCollar.rotation.x = Math.PI / 2;
    const sKettle = addChildAt(stoveGroup, new THREE.Mesh(new THREE.SphereGeometry(0.118, 12, 10), copperMat), 0.24, 0.99, -0.1);
    sKettle.scale.set(1, 0.8, 1);
    solids.addBox(new THREE.Vector3(ox + stX, 0.52, oz + stZ), new THREE.Vector3(0.86, 1.0, 1.22), 0);

    const potRackBar = addChildAt(this.group, new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 1.16, 8), brassMat), 1.98, 2.16, stZ);
    potRackBar.rotation.x = Math.PI / 2;
    for (const pz of [stZ - 0.36, stZ, stZ + 0.36]) {
      const pan = addChildAt(this.group, new THREE.Mesh(new THREE.CylinderGeometry(0.135, 0.12, 0.045, 14), copperMat), 1.97, 1.95, pz);
      pan.rotation.z = Math.PI / 2;
    }

    // =========================================================================
    // REBUILT DEEP RED ENAMEL STOCKPOT (0.40m WIDE x 0.36m TALL!) ON FRONT-LEFT PLATE
    // STRAIGHT TALL SIDES, CREAM RIM BAND, DARK INTERIOR, FILL-LINE SCRATCH, LOOP HANDLES,
    // FITTED LID, WATER SURFACE + SWIRL + SPLASH + BUBBLES, AND 0.60m INTERACTION SPHERE!
    // =========================================================================
    this.potGroup.position.set(
      STOVE_BURNER_CENTER_LOCAL.x,
      STOVE_BURNER_CENTER_LOCAL.y,
      STOVE_BURNER_CENTER_LOCAL.z
    );
    // Tall straight outer red enamel cylinder (0.40m diameter, 0.36m tall, emissive = 0!)
    const potOuter = addChildAt(this.potGroup, new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.195, 0.36, 24, 1, true), redEnamelMat), 0, 0.18, 0);
    potOuter.castShadow = true;
    // Soot & subtle chipping band near the base of the stockpot
    addChildAt(this.potGroup, new THREE.Mesh(new THREE.CylinderGeometry(0.199, 0.197, 0.045, 24, 1, true), new THREE.MeshStandardMaterial({ color: 0x262220, roughness: 0.92 })), 0, 0.024, 0);
    // Dark charcoal interior wall & floor (clearly visible when looking down at the stove!)
    addChildAt(this.potGroup, new THREE.Mesh(new THREE.CylinderGeometry(0.192, 0.188, 0.355, 22, 1, true), darkPotInteriorMat), 0, 0.18, 0);
    const potBase = addChildAt(this.potGroup, new THREE.Mesh(new THREE.CircleGeometry(0.192, 20), new THREE.MeshStandardMaterial({ color: 0x1a1d22, roughness: 0.7 })), 0, 0.012, 0);
    potBase.rotation.x = -Math.PI / 2;
    // Cream enamel rolled rim band at top of stockpot (y = 0.36m!)
    const potRim = addChildAt(this.potGroup, new THREE.Mesh(new THREE.TorusGeometry(0.2, 0.017, 10, 24), creamCeramicMat), 0, 0.36, 0);
    potRim.rotation.x = Math.PI / 2;
    // Faint silver fill-line scratch mark on the inner wall at 4/5 height (y = 0.27m!)
    const fillLineRing = addChildAt(this.potGroup, new THREE.Mesh(new THREE.TorusGeometry(0.188, 0.004, 6, 24), new THREE.MeshStandardMaterial({ color: 0x9aa4b0, roughness: 0.35, metalness: 0.7 })), 0, 0.27, 0);
    fillLineRing.rotation.x = Math.PI / 2;
    // Two sturdy riveted loop side handles
    for (const side of [-1, 1]) {
      const handle = addChildAt(this.potGroup, new THREE.Mesh(new THREE.TorusGeometry(0.062, 0.015, 8, 14, Math.PI), darkIronMat), 0, 0.27, side * 0.205);
      handle.rotation.set(0, Math.PI / 2, side * Math.PI * 0.5);
    }

    // Dynamic Water Surface + Meniscus + Swirl + Splash Ring inside the deep stockpot!
    this.potLiquidGroup.position.set(0, 0.04, 0);
    this.potLiquidGroup.visible = false;
    this.potLiquidMat = new THREE.MeshStandardMaterial({ color: 0x7cb6de, emissive: 0x000000, emissiveIntensity: 0, roughness: 0.16, transparent: true, opacity: 0.9 });
    this.potLiquidMesh = addChildAt(this.potLiquidGroup, new THREE.Mesh(new THREE.CircleGeometry(0.186, 20), this.potLiquidMat), 0, 0, 0);
    this.potLiquidMesh.rotation.x = -Math.PI / 2;
    this.potMeniscusRing = addChildAt(this.potLiquidGroup, new THREE.Mesh(new THREE.TorusGeometry(0.182, 0.006, 6, 24), new THREE.MeshStandardMaterial({ color: 0xd8eefc, roughness: 0.1, transparent: true, opacity: 0.55 })), 0, 0.004, 0);
    this.potMeniscusRing.rotation.x = Math.PI / 2;
    // Visible swirling soup vortex ring (shown while stirring in Step 6 & glowing golden in Step 8!)
    this.potSwirlMat = new THREE.MeshBasicMaterial({ color: 0xf4e4c2, transparent: true, opacity: 0, depthWrite: false });
    this.potSwirlMesh = addChildAt(this.potLiquidGroup, new THREE.Mesh(new THREE.RingGeometry(0.04, 0.145, 20, 1, 0, Math.PI * 1.45), this.potSwirlMat), 0, 0.008, 0);
    this.potSwirlMesh.rotation.x = -Math.PI / 2;
    markIgnoreRaycast(this.potSwirlMesh);
    // Splash ring expanding on water pour / ingredient drop
    this.potSplashRing = addChildAt(this.potLiquidGroup, new THREE.Mesh(new THREE.RingGeometry(0.04, 0.08, 16), new THREE.MeshBasicMaterial({ color: 0xe6f6ff, transparent: true, opacity: 0, side: THREE.DoubleSide, depthWrite: false })), 0, 0.012, 0);
    this.potSplashRing.rotation.x = -Math.PI / 2;
    markIgnoreRaycast(this.potSplashRing);
    this.potGroup.add(this.potLiquidGroup);

    // Floating chopped vegetable pieces inside the soup
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * Math.PI * 2;
      const bit = addChildAt(this.potGroup, new THREE.Mesh(new THREE.BoxGeometry(0.042, 0.024, 0.042), new THREE.MeshStandardMaterial({ color: bitColors[i % bitColors.length], roughness: 0.65 })), Math.cos(a) * (0.065 + (i % 2) * 0.048), 0.26, Math.sin(a) * (0.065 + (i % 2) * 0.048));
      bit.visible = false;
      this.potVeggieBits.push(bit);
    }

    // Instanced boiling bubbles rising inside the stockpot when heated!
    this.bubbleMesh = new THREE.InstancedMesh(new THREE.SphereGeometry(0.012, 6, 5), new THREE.MeshBasicMaterial({ color: 0xf2f8ff, transparent: true, opacity: 0.65 }), 14);
    this.bubbleMesh.frustumCulled = false;
    markIgnoreRaycast(this.bubbleMesh);
    this.potGroup.add(this.bubbleMesh);

    // GENEROUS 0.60m DIAMETER (0.32m RADIUS) INTERACTION SPHERE CENTERED ABOVE THE STOCKPOT!
    // Guarantees aiming anywhere at or above the stockpot hits soupPot cleanly on Step 2, 5, 6, 7, 8, 9!
    const potInteractSphere = addChildAt(
      this.potGroup,
      new THREE.Mesh(new THREE.SphereGeometry(0.32, 12, 10), new THREE.MeshBasicMaterial({ visible: false })),
      0, 0.24, 0
    );
    potInteractSphere.userData.isInteractVolume = true;
    this.group.add(this.potGroup);

    // FITTED RED ENAMEL STOCKPOT LID (rests on stove edge by default, placed automatically on pot during Step 7 Simmer!)
    this.potLidGroup.position.set(1.72, 0.99, 5.06);
    const lidDisc = addChildAt(this.potLidGroup, new THREE.Mesh(new THREE.CylinderGeometry(0.206, 0.21, 0.028, 22), redEnamelMat), 0, 0.014, 0);
    lidDisc.castShadow = true;
    const lidRim = addChildAt(this.potLidGroup, new THREE.Mesh(new THREE.TorusGeometry(0.208, 0.01, 8, 22), creamCeramicMat), 0, 0.014, 0);
    lidRim.rotation.x = Math.PI / 2;
    addChildAt(this.potLidGroup, new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.02, 0.045, 10), brassMat), 0, 0.045, 0);
    addChildAt(this.potLidGroup, new THREE.Mesh(new THREE.SphereGeometry(0.032, 10, 8), brassMat), 0, 0.072, 0);
    markIgnoreRaycast(this.potLidGroup);
    this.group.add(this.potLidGroup);

    // --- WOOD BOX ON STOVE'S RIGHT (y = 0.08!) + MATCHES SHELF + "MATCHES" SIGN ---
    const wbX = 1.72;
    const wbZ = 4.46;
    addContactShadow(wbX, 0.084, wbZ, 0.78, 0.88, 0.42);
    const woodBoxGroup = addChildAt(this.group, new THREE.Group(), wbX, 0.08, wbZ);
    addChildAt(woodBoxGroup, new THREE.Mesh(new THREE.BoxGeometry(0.58, 0.44, 0.72), walnutMat), 0, 0.22, 0);
    for (let r = 0; r < 2; r++) {
      for (let c = 0; c < 3; c++) {
        const l = addChildAt(woodBoxGroup, new THREE.Mesh(new THREE.CylinderGeometry(0.058, 0.062, 0.48, 7), paleWoodMat), 0, 0.46 + r * 0.095, -0.18 + c * 0.18);
        l.rotation.z = Math.PI / 2;
      }
    }
    solids.addBox(new THREE.Vector3(ox + wbX, 0.35, oz + wbZ), new THREE.Vector3(0.62, 0.62, 0.74), 0);

    const matchesGroup = addChildAt(this.group, new THREE.Group(), 1.96, 1.38, 4.46);
    addChildAt(matchesGroup, new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.045, 0.58), pineTopMat), 0, 0, 0);
    const matchBoxGroup = addChildAt(matchesGroup, new THREE.Group(), -0.02, 0.022, 0);
    addChildAt(matchBoxGroup, new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.075, 0.22), redAccentMat), 0, 0.038, 0);
    addChildAt(matchBoxGroup, new THREE.Mesh(new THREE.BoxGeometry(0.01, 0.062, 0.2), walnutMat), -0.072, 0.038, 0);
    const matchHitbox = addChildAt(matchesGroup, new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.36, 0.48), new THREE.MeshBasicMaterial({ visible: false })), 0, 0.08, 0);
    matchHitbox.userData.isInteractVolume = true;

    // --- SE CORNER: COAT HOOKS, APRON, TINY STOOL & FROZEN BACK DOOR (FIXED: sits at y = 0.08!) ---
    const backDoorGroup = addChildAt(this.group, new THREE.Group(), 2.06, 0.08, 3.45);
    backDoorGroup.rotation.y = -Math.PI / 2;
    addChildAt(backDoorGroup, new THREE.Mesh(new THREE.BoxGeometry(0.88, 2.02, 0.08), walnutMat), 0, 1.01, 0);
    addChildAt(backDoorGroup, new THREE.Mesh(new THREE.SphereGeometry(0.04, 8, 6), brassMat), -0.3, 1.0, 0.06);
    this.flavourObjects.push({ id: 'backDoor', object: backDoorGroup, label: 'try the back door' });

    const apronGroup = addChildAt(this.group, new THREE.Group(), 2.06, 1.35, 3.98);
    apronGroup.add(new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.62, 0.34), new THREE.MeshStandardMaterial({ color: 0x4f7396, roughness: 0.88 })));
    addChildAt(apronGroup, new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.14, 0.22), redAccentMat), -0.006, -0.1, 0);
    addChildAt(apronGroup, new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 0.04, 12), pineTopMat), -0.18, -1.04, -0.02);
    for (const [slx, slz] of [[-0.09, -0.09], [0.09, -0.09], [-0.09, 0.09], [0.09, 0.09]] as [number, number][]) {
      addChildAt(apronGroup, new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.018, 0.24, 6), walnutMat), -0.18 + slx, -1.16, -0.02 + slz);
    }
    this.flavourObjects.push({ id: 'apron', object: apronGroup, label: 'look at the hanging apron' });

    // --- WEST WALL NEAR ARCHWAY: SERVING TABLE, CLEAN BOWL & TRAY (FIXED: sits on table at y = 0.788!) ---
    const tbX = -1.42;
    const tbZ = 4.92;
    addContactShadow(tbX, 0.084, tbZ, 1.15, 1.56, 0.45);
    addBox([tbX, 0.74, tbZ], [0.84, 0.06, 1.24], walnutMat, true);
    addBox([tbX, 0.775, tbZ], [0.8, 0.025, 1.2], pineTopMat, false);
    for (const [lx, lz] of [[-0.34, -0.52], [0.34, -0.52], [-0.34, 0.52], [0.34, 0.52]] as [number, number][]) {
      addBox([tbX + lx, 0.39, tbZ + lz], [0.06, 0.68, 0.06], walnutMat, false);
    }
    for (const side of [-1, 1]) {
      const chZ = tbZ + side * 0.74;
      addContactShadow(tbX, 0.084, chZ, 0.54, 0.54, 0.34);
      addBox([tbX, 0.44, chZ], [0.42, 0.05, 0.4], walnutMat, false);
      addBox([tbX, 0.68, chZ + side * 0.18], [0.42, 0.48, 0.05], walnutMat, false);
    }
    // ALLOWED EMITTER 3: Table candle flame
    const kcX = tbX - 0.18;
    const kcZ = tbZ - 0.36;
    addChildAt(this.group, new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.034, 0.13, 8), new THREE.MeshStandardMaterial({ color: 0xefe4cc })), kcX, 0.85, kcZ);
    const kitCandleFlameMat = new THREE.MeshStandardMaterial({ color: 0xffe49c, emissive: 0xffb347, emissiveIntensity: 1.9 });
    this.allowedEmissiveEntries.push({ mat: kitCandleFlameMat, savedIntensity: 1.9 });
    this.kitchenCandleFlame = addChildAt(this.group, new THREE.Mesh(new THREE.ConeGeometry(0.018, 0.054, 7), kitCandleFlameMat), kcX, 0.94, kcZ);

    const trayGroup = addChildAt(this.group, new THREE.Group(), tbX + 0.1, 0.788, tbZ + 0.1);
    addCounterAO(trayGroup, 0, 0, 0.56, 0.66);
    addChildAt(trayGroup, new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.26, 0.014, 16), new THREE.MeshStandardMaterial({ map: createBraidedRugTexture(), color: 0xe6988a, roughness: 0.94 })), -0.02, 0.007, 0);
    addChildAt(trayGroup, new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.024, 0.54), walnutMat), 0, 0.022, 0);
    this.trayBowlGroup = addChildAt(trayGroup, new THREE.Group(), -0.02, 0.034, -0.05);
    addChildAt(this.trayBowlGroup, new THREE.Mesh(new THREE.CylinderGeometry(0.145, 0.095, 0.115, 16), creamCeramicMat), 0, 0.058, 0);
    this.traySoupMat = new THREE.MeshStandardMaterial({ color: 0xffc854, emissive: 0x000000, emissiveIntensity: 0, roughness: 0.2 });
    this.traySoupFill = addChildAt(this.trayBowlGroup, new THREE.Mesh(new THREE.CircleGeometry(0.132, 16), this.traySoupMat), 0, 0.104, 0);
    this.traySoupFill.rotation.x = -Math.PI / 2;
    this.traySoupFill.visible = false;
    addChildAt(trayGroup, new THREE.Mesh(new THREE.BoxGeometry(0.028, 0.014, 0.26), honeySpoonMat), 0.14, 0.04, 0.08);
    const trayHitbox = addChildAt(trayGroup, new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.4, 0.62), new THREE.MeshBasicMaterial({ visible: false })), 0, 0.18, 0);
    trayHitbox.userData.isInteractVolume = true;

    // Tiny tabletop Christmas tree
    this.miniTreeGroup.position.set(tbX - 0.14, 0.788, tbZ + 0.44);
    this.miniTreeGroup.rotation.z = 0.09;
    addChildAt(this.miniTreeGroup, new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.048, 0.09, 10), redAccentMat), 0, 0.045, 0);
    const miniPineMat = new THREE.MeshStandardMaterial({ color: 0x355c44, roughness: 0.88 });
    for (let t = 0; t < 3; t++) {
      addChildAt(this.miniTreeGroup, new THREE.Mesh(new THREE.ConeGeometry(0.13 - t * 0.032, 0.16, 10), miniPineMat), 0, 0.14 + t * 0.1, 0);
    }
    this.miniTreeStarMat = new THREE.MeshStandardMaterial({ color: 0xd9cfa8, emissive: 0xffcf54, emissiveIntensity: 0, roughness: 0.45 });
    addChildAt(this.miniTreeGroup, new THREE.Mesh(new THREE.OctahedronGeometry(0.038, 0), this.miniTreeStarMat), 0, 0.44, 0);
    for (let b = 0; b < 6; b++) {
      const bMat = new THREE.MeshStandardMaterial({ color: b % 2 === 0 ? 0xffd268 : 0xff6258, emissive: b % 2 === 0 ? 0xffbf38 : 0xff4638, emissiveIntensity: 0, roughness: 0.35 });
      this.miniTreeBulbMats.push(bMat);
      const ang = (b / 6) * Math.PI * 2;
      const rad = 0.1 - (b % 3) * 0.025;
      addChildAt(this.miniTreeGroup, new THREE.Mesh(new THREE.SphereGeometry(0.014, 6, 5), bMat), Math.cos(ang) * rad, 0.15 + (b % 3) * 0.085, Math.sin(ang) * rad);
    }
    this.group.add(this.miniTreeGroup);

    // Basket of gathered forest ingredients (FIXED: sits on table at y = 0.788!)
    this.ingredientBasketGroup = addChildAt(this.group, new THREE.Group(), tbX - 0.12, 0.788, tbZ - 0.1);
    addChildAt(this.ingredientBasketGroup, new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.115, 0.14, 12), basketMat), 0, 0.07, 0);
    for (let i = 0; i < 5; i++) {
      addChildAt(this.ingredientBasketGroup, new THREE.Mesh(new THREE.SphereGeometry(0.046, 8, 6), new THREE.MeshStandardMaterial({ color: bitColors[i] })), Math.cos(i * 1.25) * 0.06, 0.145, Math.sin(i * 1.25) * 0.06);
    }
    this.ingredientBasketGroup.visible = false;

    // West wall dressing & flavour props (FIXED: sits on floor at y = 0.08!)
    const basinGroup = addChildAt(this.group, new THREE.Group(), -1.78, 0.08, 6.38);
    addContactShadow(-1.78, 0.084, 6.38, 0.72, 0.72, 0.4);
    addChildAt(basinGroup, new THREE.Mesh(new THREE.BoxGeometry(0.54, 0.68, 0.54), walnutMat), 0, 0.34, 0);
    addChildAt(basinGroup, new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.14, 0.14, 14), copperMat), 0, 0.74, 0);
    solids.addBox(new THREE.Vector3(ox - 1.78, 0.42, oz + 6.38), new THREE.Vector3(0.58, 0.85, 0.58), 0);
    this.flavourObjects.push({ id: 'washBasin', object: basinGroup, label: 'inspect the copper wash basin' });

    const clockMesh = addChildAt(this.group, new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 0.05, 14), pineTopMat), -2.05, 1.92, 5.15);
    clockMesh.rotation.z = Math.PI / 2;
    this.flavourObjects.push({ id: 'clock', object: clockMesh, label: 'listen to the wall clock' });

    const kCal = addChildAt(this.group, new THREE.Mesh(new THREE.PlaneGeometry(0.34, 0.42), new THREE.MeshStandardMaterial({ map: calTex })), -2.065, 1.56, 3.75);
    kCal.rotation.y = Math.PI / 2;
    const kDrawing = addChildAt(this.group, new THREE.Mesh(new THREE.PlaneGeometry(0.44, 0.54), new THREE.MeshStandardMaterial({ map: snowmanTex })), -2.065, 1.56, 4.42);
    kDrawing.rotation.y = Math.PI / 2;
    this.flavourObjects.push({ id: 'drawing', object: kDrawing, label: "look at Rashia's drawing" });
    const mouseHole = addChildAt(this.group, new THREE.Mesh(new THREE.CircleGeometry(0.08, 10, 0, Math.PI), new THREE.MeshBasicMaterial({ color: 0x0d0e12 })), -2.06, 0.082, 3.55);
    mouseHole.rotation.y = Math.PI / 2;
    this.flavourObjects.push({ id: 'mouseHole', object: mouseHole, label: 'peek at the mouse-hole' });

    // ALLOWED EMITTER 4: Overhead lantern
    this.kitchenLanternMat = new THREE.MeshStandardMaterial({ color: 0xffe6ad, emissive: 0xffba58, emissiveIntensity: 0.95 });
    this.allowedEmissiveEntries.push({ mat: this.kitchenLanternMat, savedIntensity: 0.95 });
    addChildAt(this.group, new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.09, 0.24, 8), this.kitchenLanternMat), 0.1, 2.48, 5.45);

    this.stationObjects = {
      firebox: stoveGroup,
      woodBox: woodBoxGroup,
      matches: matchesGroup,
      waterBucket: waterGroup,
      prepCounter: prepGroup,
      mortar: mortarGroup,
      soupPot: this.potGroup,
      servingTray: trayGroup
    };

    // =========================================================================
    // 4. THIN SOFT CREAM OUTLINE HELPERS (ALL MARKED ignoreRaycast = true!)
    // =========================================================================
    this.stationOutlineGroups = {} as Record<KitchenStationId, THREE.Group>;
    this.stationOutlineMats = {} as Record<KitchenStationId, THREE.MeshBasicMaterial>;
    (Object.keys(this.stationObjects) as KitchenStationId[]).forEach(id => {
      const root = this.stationObjects[id];
      const outlineMat = new THREE.MeshBasicMaterial({
        color: 0xf4e8ce,
        side: THREE.BackSide,
        transparent: true,
        opacity: KITCHEN_VISUAL_CONFIG.outlineIntensity,
        depthWrite: false
      });
      const outlineGroup = new THREE.Group();
      root.children.forEach(child => {
        if (child instanceof THREE.Mesh && child.visible && !child.userData?.isInteractVolume && child.material && !(child.material instanceof THREE.MeshBasicMaterial && !child.material.visible)) {
          const hull = new THREE.Mesh(child.geometry, outlineMat);
          hull.position.copy(child.position);
          hull.rotation.copy(child.rotation);
          hull.scale.copy(child.scale).multiplyScalar(1.045);
          outlineGroup.add(hull);
        }
      });
      markIgnoreRaycast(outlineGroup);
      outlineGroup.visible = false;
      root.add(outlineGroup);
      this.stationOutlineGroups[id] = outlineGroup;
      this.stationOutlineMats[id] = outlineMat;
    });

    // =========================================================================
    // 5. LIGHTING (SCOPED HEMI + 4 REAL KITCHEN LIGHTS + BEDSIDE WARMTH)
    // =========================================================================
    this.interiorHemiLight = new THREE.HemisphereLight(0xb2c8e0, 0x6b5a4b, 0);
    this.group.add(this.interiorHemiLight);

    // Balanced interior lighting (cozy contrast without overexposing counters or walls!)
    const windowBlueLight = addChildAt(this.group, new THREE.PointLight(0x94c2ea, 2.5, 9.5, 1.2), 1.75, 1.85, 1.15);
    void windowBlueLight;
    this.bedroomFillLight = addChildAt(this.group, new THREE.PointLight(0xaac0d6, 2.0, 11.5, 1.15), 0.3, 2.5, 0.8);
    this.candleLight = addChildAt(this.group, new THREE.PointLight(0xffb86c, 1.5, 6.0, 1.38), candleX, 1.48, candleZ + 0.18);
    this.bedsideWarmLight = addChildAt(this.group, new THREE.PointLight(0xffcb82, 0, 4.8, 1.45), 1.32, 1.15, 1.72);
    this.kitchenWindowKeyLight = addChildAt(this.group, new THREE.PointLight(0xb8dcf6, 2.4, 8.2, 1.25), 0.08, 2.02, 7.05);
    this.stoveLight = addChildAt(this.group, new THREE.PointLight(0xff9b42, 0, 10.5, 1.28), 1.05, 1.36, 5.48);
    this.kitchenCandleLight = addChildAt(this.group, new THREE.PointLight(0xffc278, 1.65, 5.5, 1.35), kcX + 0.15, 1.14, kcZ + 0.1);
    this.kitchenLanternLight = addChildAt(this.group, new THREE.PointLight(0xb6c8da, 2.1, 10.5, 1.18), 0.1, 2.38, 5.45);

    // =========================================================================
    // 6. SINGLE SMALL SEMI-TRANSPARENT ICON PIP (IGNORED BY RAYCAST!)
    // =========================================================================
    this.iconTextures = {
      flame: createStationIconTexture('flame'),
      droplet: createStationIconTexture('droplet'),
      knife: createStationIconTexture('knife'),
      mortar: createStationIconTexture('mortar'),
      pot: createStationIconTexture('pot'),
      spoon: createStationIconTexture('spoon'),
      bowl: createStationIconTexture('bowl')
    };
    this.activeIconSprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.iconTextures.flame, transparent: true, opacity: 0, depthWrite: false }));
    this.activeIconSprite.scale.set(KITCHEN_VISUAL_CONFIG.pipScale, KITCHEN_VISUAL_CONFIG.pipScale, 1);
    this.activeIconSprite.visible = false;
    markIgnoreRaycast(this.activeIconSprite);
    this.group.add(this.activeIconSprite);

    // =========================================================================
    // 7. EXIT DOOR & BEDRIDDEN 3D RASHIA
    // =========================================================================
    this.exitDoor = new Door({
      id: 'rashia-interior-exit',
      position: new THREE.Vector3(ox - w / 2 + 0.12, 0.08, oz - 0.98),
      rotation: -Math.PI / 2,
      targetScene: 'town',
      targetSpawnId: 'rashia-porch',
      locked: false,
      lockedMessage: ''
    });
    scene.add(this.exitDoor.pivot);
    this.entrySpawn = this.anchors.doorSpawn.clone();

    this.rashiaPosition = new THREE.Vector3(ox + 1.92, oy + 0.96, oz + 1.25);
    this.rashia = new Character3D('rashia', 0.98);
    this.rashia.groundShadow.visible = false;
    this.rashia.position.set(ox + 1.32, oy + 0.36, oz + 1.25);
    this.rashia.rotation.set(0, -Math.PI / 2, 0);
    this.rashia.bodyRoot.rotation.x = -0.82;
    this.rashia.bodyRoot.position.set(0, 0, 0);
    this.rashia.leftLegPivot.visible = false;
    this.rashia.rightLegPivot.visible = false;
    this.rashia.leftArmPivot.rotation.set(-0.52, 0, -0.22);
    this.rashia.rightArmPivot.rotation.set(-0.48, 0, 0.16);
    // Generous invisible interaction volume so aiming at Rashia or her pillow/bed always registers E cleanly!
    const rashiaInteractSphere = new THREE.Mesh(
      new THREE.SphereGeometry(0.68, 10, 8),
      new THREE.MeshBasicMaterial({ visible: false })
    );
    rashiaInteractSphere.position.set(0, 0.72, 0.28);
    rashiaInteractSphere.userData.isInteractVolume = true;
    this.rashia.add(rashiaInteractSphere);

    // Named palm sockets on Rashia's hands so the bowl is cradled by both palms (never floating!)
    this.rashia.handLeftAnchor.name = 'handL_socket';
    this.rashia.handRightAnchor.name = 'handR_socket';

    // Folded cream-linen lap towel resting flush on top of the quilt at Rashia's lap
    this.lapTowelAnchor.position.set(1.56, 0.725, 1.25);
    const lapTowel = new THREE.Mesh(
      new THREE.BoxGeometry(0.32, 0.022, 0.28),
      new THREE.MeshStandardMaterial({ color: 0xefe5d2, roughness: 0.92 })
    );
    lapTowel.position.y = 0.011;
    this.lapTowelAnchor.add(lapTowel);
    this.lapTowelAnchor.visible = false;
    this.group.add(this.lapTowelAnchor);

    // Attach point dynamically synced to the midpoint of handL_socket & handR_socket when heldByRashia
    this.rashiaBowlAttachPoint.position.set(0, 0.74, 0.36);
    this.rashia.bodyRoot.add(this.rashiaBowlAttachPoint);

    // Held bowl of warm golden soup + resting wooden spoon + 3 gentle rising steam wisps
    const rBowlOuter = new THREE.Mesh(new THREE.CylinderGeometry(0.105, 0.066, 0.088, 14), creamCeramicMat);
    const rSoupMat = new THREE.MeshStandardMaterial({
      color: 0xf4c356,
      emissive: 0xd98c24,
      emissiveIntensity: 0.55,
      roughness: 0.25
    });
    const rSoupFill = new THREE.Mesh(new THREE.CylinderGeometry(0.092, 0.088, 0.014, 14), rSoupMat);
    rSoupFill.position.y = 0.032;
    const rBowlSpoon = new THREE.Mesh(new THREE.BoxGeometry(0.014, 0.01, 0.16), honeySpoonMat);
    rBowlSpoon.position.set(0.045, 0.056, -0.01);
    rBowlSpoon.rotation.set(-0.32, 0.38, 0.18);
    this.rashiaHeldBowl.add(rBowlOuter, rSoupFill, rBowlSpoon);
    const rSteamGeo = new THREE.SphereGeometry(0.017, 6, 5);
    const rSteamMat = new THREE.MeshBasicMaterial({ color: 0xfff0c8, transparent: true, opacity: 0.34, depthWrite: false });
    for (let i = 0; i < 3; i++) {
      const puff = new THREE.Mesh(rSteamGeo, rSteamMat);
      markIgnoreRaycast(puff);
      this.rashiaHeldBowl.add(puff);
      this.rashiaBowlSteam.push(puff);
    }
    this.rashiaHeldBowl.visible = false;
    this.rashiaBowlAttachPoint.add(this.rashiaHeldBowl);

    // F3 Debug overlay for bowl attach sockets, lap plane, and bowl bounding box (zero clip/hover check)
    const dbgSphereGeo = new THREE.SphereGeometry(0.032, 8, 6);
    const handLDbg = new THREE.Mesh(dbgSphereGeo, new THREE.MeshBasicMaterial({ color: 0x4bff8a, wireframe: true }));
    const handRDbg = new THREE.Mesh(dbgSphereGeo, new THREE.MeshBasicMaterial({ color: 0x4bff8a, wireframe: true }));
    handLDbg.name = 'dbg_handL';
    handRDbg.name = 'dbg_handR';
    const lapPlaneDbg = new THREE.Mesh(
      new THREE.PlaneGeometry(0.38, 0.34),
      new THREE.MeshBasicMaterial({ color: 0x58dcff, wireframe: true, side: THREE.DoubleSide })
    );
    lapPlaneDbg.rotation.x = -Math.PI / 2;
    lapPlaneDbg.position.set(1.56, 0.74, 1.25);
    const bowlBoxDbg = new THREE.Mesh(
      new THREE.BoxGeometry(0.22, 0.1, 0.22),
      new THREE.MeshBasicMaterial({ color: 0xffe066, wireframe: true })
    );
    bowlBoxDbg.name = 'dbg_bowlBox';
    this.bowlAttachDebugGroup.add(handLDbg, handRDbg, lapPlaneDbg, bowlBoxDbg);
    markIgnoreRaycast(this.bowlAttachDebugGroup);
    this.bowlAttachDebugGroup.visible = false;
    this.group.add(this.bowlAttachDebugGroup);

    scene.add(this.rashia);
    this.rashiaNpc = new NpcExpression(scene, 'rashia', this.rashia.position, 'sick', this.rashia);

    // =========================================================================
    // 8. INSTANCED PARTICLES (ALL MARKED ignoreRaycast = true!)
    // =========================================================================
    this.breathMesh = new THREE.InstancedMesh(new THREE.SphereGeometry(0.055, 7, 6), new THREE.MeshBasicMaterial({ color: 0xdcebf8, transparent: true, opacity: 0.3, depthWrite: false }), 14);
    this.breathMesh.frustumCulled = false;
    markIgnoreRaycast(this.breathMesh);
    this.group.add(this.breathMesh);
    for (let i = 0; i < 14; i++) {
      this.breathPuffs.push({ x: 0, y: 0, z: 0, vx: -0.18 - Math.random() * 0.1, vy: 0.08 + Math.random() * 0.08, vz: (Math.random() - 0.5) * 0.08, age: Math.random() * 1.9, life: 1.5 + Math.random() * 0.7 });
    }

    this.steamMesh = new THREE.InstancedMesh(new THREE.SphereGeometry(0.06, 6, 5), new THREE.MeshBasicMaterial({ color: 0xf4f7fb, transparent: true, opacity: 0.32, depthWrite: false }), 20);
    this.steamMesh.frustumCulled = false;
    markIgnoreRaycast(this.steamMesh);
    this.group.add(this.steamMesh);
    for (let i = 0; i < 20; i++) {
      this.steamPuffs.push({ x: 0, y: 0, z: 0, vx: 0, vy: 0.32 + Math.random() * 0.16, vz: 0, age: Math.random() * 1.5, life: 1.2 + Math.random() * 0.6 });
    }

    this.burstMesh = new THREE.InstancedMesh(new THREE.SphereGeometry(0.026, 5, 4), new THREE.MeshBasicMaterial({ color: 0x56b86a }), 24);
    this.burstMesh.frustumCulled = false;
    markIgnoreRaycast(this.burstMesh);
    this.group.add(this.burstMesh);
    for (let i = 0; i < 24; i++) {
      this.burstParticles.push({ x: 0, y: -10, z: 0, vx: 0, vy: 0, vz: 0, age: 99, life: 0.6, kind: 'herb' });
    }

    this.buildClearanceOverlay();
    markIgnoreRaycast(this.clearanceOverlayGroup);
    this.clearanceOverlayGroup.visible = false;
    this.group.add(this.clearanceOverlayGroup);
  }

  private buildClearanceOverlay() {
    const lane = this.kitchenAnchors.walkingLaneCenter;
    const lSize = this.kitchenAnchors.walkingLaneSize;
    addChildAt(this.clearanceOverlayGroup, new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.BoxGeometry(lSize.x, 0.08, lSize.z)), new THREE.LineBasicMaterial({ color: 0x4bff8a })), lane.x - this.origin.x, 0.14, lane.z - this.origin.z);
    const r = this.kitchenAnchors.stationClearanceRadius;
    const ringGeo = new THREE.RingGeometry(r - 0.025, r, 28);
    const ringMat = new THREE.MeshBasicMaterial({ color: 0x58dcff, side: THREE.DoubleSide });
    for (const s of [this.kitchenAnchors.stove, this.kitchenAnchors.waterBucket, this.kitchenAnchors.prepCounter, this.kitchenAnchors.mortar, this.kitchenAnchors.tray, this.kitchenAnchors.woodBox]) {
      const ring = addChildAt(this.clearanceOverlayGroup, new THREE.Mesh(ringGeo, ringMat), s.x - this.origin.x, 0.13, s.z - this.origin.z);
      ring.rotation.x = -Math.PI / 2;
    }
  }

  toggleClearanceOverlay(): boolean {
    this.clearanceOverlayGroup.visible = !this.clearanceOverlayGroup.visible;
    return this.clearanceOverlayGroup.visible;
  }

  toggleLightingContrastView(): boolean {
    this.lightingContrastMode = !this.lightingContrastMode;
    return this.lightingContrastMode;
  }

  setGlowAuditMode(active: boolean) {
    this.glowAuditActive = active;
    for (const entry of this.allowedEmissiveEntries) {
      entry.mat.emissiveIntensity = active ? 0 : entry.savedIntensity;
    }
    if (active) {
      this.potLiquidMat.emissiveIntensity = 0;
      this.traySoupMat.emissiveIntensity = 0;
      this.miniTreeStarMat.emissiveIntensity = 0;
      this.miniTreeBulbMats.forEach(m => { m.emissiveIntensity = 0; });
    }
  }

  setKnifeInHand(inHand: boolean) {
    this.knifeRestingGroup.visible = !inHand;
  }

  setSpoonInHand(inHand: boolean) {
    this.railSpoonGroup.visible = !inHand;
  }

  /** Sets whether the red enamel stockpot lid is resting on the stove edge or placed on the pot (with optional rattle!). */
  setPotLidOn(onPot: boolean, rattle = false) {
    this.potLidOn = onPot;
    this.potLidRattle = onPot && rattle;
    if (!onPot) {
      this.potLidGroup.position.set(1.72, 0.99, 5.06);
      this.potLidGroup.rotation.set(0, 0, 0);
    } else {
      this.potLidGroup.position.set(
        STOVE_BURNER_CENTER_LOCAL.x,
        STOVE_BURNER_CENTER_LOCAL.y + 0.365,
        STOVE_BURNER_CENTER_LOCAL.z
      );
    }
  }

  /** Enables visible swirling vortex ring inside the stockpot while stirring! */
  setPotStirVisual(stirring: boolean) {
    this.potStirActive = stirring;
  }

  /** Triggers expanding splash ring on water pour or ingredient splash! */
  triggerPotSplash() {
    this.potSplashAge = 0;
  }

  triggerChopSlices(kind: ChopIngredientId) {
    const col = kind === 'potatoes' ? 0xc29860 : kind === 'carrots' ? 0xeb7f1c : kind === 'leeks' ? 0x4f9458 : 0xb84038;
    let spawned = 0;
    for (let i = 0; i < this.chopSlicePieces.length && spawned < 3; i++) {
      const p = this.chopSlicePieces[i];
      if (p.age >= p.life) {
        (p.mesh.material as THREE.MeshStandardMaterial).color.setHex(col);
        p.mesh.position.set(-0.02 + (Math.random() - 0.5) * 0.08, 0.08, (Math.random() - 0.5) * 0.08);
        p.mesh.visible = true;
        p.vx = 0.58 + Math.random() * 0.36;
        p.vy = 0.65 + Math.random() * 0.35;
        p.vz = (Math.random() - 0.5) * 0.24;
        p.age = 0;
        p.life = 0.38 + Math.random() * 0.12;
        spawned++;
      }
    }
  }

  triggerPestleCrushAnim() {
    this.pestleAnimTime = 0.32;
  }

  setMurphAtBedside(active: boolean) {
    this.murphAtBedside = active;
    if (active) {
      this.baseExpression = 'small-smile';
      this.rashiaNpc.setExpression('small-smile', 0.25);
      this.coughTimer = 18 + Math.random() * 7;
      this.giggleTimer = 9 + Math.random() * 7;
    } else {
      this.baseExpression = 'sick';
      this.rashiaNpc.setExpression('sick', 0.25);
    }
  }

  setActiveAffordance(station: KitchenStationId | null, iconKind: StationIconKind | null, boosted = false) {
    this.activeStation = station;
    this.activeIconKind = iconKind;
    this.activeHintBoosted = boosted;
    if (iconKind) (this.activeIconSprite.material as THREE.SpriteMaterial).map = this.iconTextures[iconKind];
  }

  setTargetedStation(station: KitchenStationId | null, spoonHovered = false) {
    this.targetedStation = station;
    this.spoonTargeted = spoonHovered;
  }

  setLookAroundActive(active: boolean) {
    this.lookAroundActive = active;
  }

  private getLocalStationAnchor(station: KitchenStationId): THREE.Vector3 {
    const ka = this.kitchenAnchors;
    const worldAnchor =
      station === 'firebox' ? ka.stove :
      station === 'soupPot' ? ka.pot :
      station === 'woodBox' ? ka.woodBox :
      station === 'matches' ? ka.matches :
      station === 'waterBucket' ? ka.waterBucket :
      station === 'prepCounter' ? ka.prepCounter :
      station === 'mortar' ? ka.mortar :
      ka.tray;
    return this.breathDummy.position.set(worldAnchor.x - this.origin.x, worldAnchor.y - this.origin.y, worldAnchor.z - this.origin.z);
  }

  /** Synchronizes every kitchen prop, deep stockpot water level, bucket ice/level & mini tree from CookingState + WaterState. */
  syncCookingVisuals(state: CookingState, water?: WaterState) {
    this.stoveLit = state.stoveLit;
    this.soupGolden = state.soupHasJoy;
    this.localWarmth = state.soupHasJoy ? 1.0 : state.simmerDone ? 0.72 : state.step >= 5 ? 0.52 : state.stoveLit ? 0.36 : 0.0;

    // Step 1 stove visuals
    this.fireboxDoorPivot.rotation.y = state.fireboxOpen ? -1.45 : 0;
    this.kindlingGroup.visible = state.kindlingPlaced;
    this.stoveLog1.visible = state.logsPlaced >= 1;
    this.stoveLog2.visible = state.logsPlaced >= 2;
    this.stoveFlameGroup.visible = state.stoveLit;

    // Step 2 water bucket & deep stockpot level visuals (0..5 ladles, fill line at 4 = y 0.27m!)
    const iceCracked = water ? water.bucketIceCracked : state.iceCracked;
    const bucketFrac = water ? water.bucketLevel / WATER_MAX_BUCKET : 1.0;
    const potLadles = water ? water.potWater : Math.round(state.waterLevel * WATER_FILL_LINE);
    this.potHeatVisual = water ? water.potHeat : state.stoveLit && potLadles > 0 ? 0.5 : 0;

    this.bucketIceMesh.visible = !iceCracked;
    this.bucketIceChunks.visible = iceCracked && bucketFrac > 0.05;
    this.bucketWaterMesh.visible = bucketFrac > 0.02;
    this.bucketWaterMesh.position.y = 0.5 + bucketFrac * 0.29;
    this.bucketIceChunks.position.y = this.bucketWaterMesh.position.y + 0.006;

    this.potLiquidGroup.visible = potLadles > 0;
    const potY = 0.045 + (Math.min(WATER_MAX_POT, potLadles) / WATER_MAX_POT) * 0.275;
    this.potLiquidGroup.position.y = potY;

    // Step 3 chopping board vegetables
    const chopIds: ChopIngredientId[] = ['potatoes', 'carrots', 'leeks', 'mushrooms'];
    const activeVeg = state.step === 3 ? chopIds.find(id => state.chopCounts[id] < CHOP_TAPS_REQUIRED) : undefined;
    for (const id of chopIds) {
      const done = state.chopCounts[id] >= CHOP_TAPS_REQUIRED;
      this.rawBowlItems[id].visible = state.introPlayed && !done && activeVeg !== id;
      const bItem = this.boardVegItems[id];
      bItem.visible = activeVeg === id;
      if (activeVeg === id) {
        const remainingFrac = 1 - (state.chopCounts[id] / CHOP_TAPS_REQUIRED) * 0.45;
        bItem.scale.set(remainingFrac, 1, 1);
      }
    }

    const totalChops = state.chopCounts.potatoes + state.chopCounts.carrots + state.chopCounts.leeks + state.chopCounts.mushrooms;
    const filledBits = Math.floor((totalChops / 24) * this.choppedBowlFill.children.length);
    this.choppedBowlFill.children.forEach((child, idx) => {
      child.visible = idx < filledBits && state.addedBowls.length < 4;
    });

    // Step 4 crushed thyme bowl
    this.crushedThymeFill.visible = state.thymeCrushes >= 4 && !state.addedBowls.includes('thyme');

    // Step 5-8 pot veggies & tint (STRICTLY emissive = 0 until soupHasJoy!)
    const bowlsCount = state.addedBowls.length;
    this.potVeggieBits.forEach((bit, idx) => {
      bit.visible = idx < bowlsCount * 2;
      bit.position.y = potY - 0.008;
    });

    if (state.soupHasJoy) {
      this.potLiquidMat.color.setHex(0xf4be4c);
      this.potLiquidMat.emissive.setHex(0xd6841c);
      this.potLiquidMat.emissiveIntensity = this.glowAuditActive ? 0 : 0.68;
      this.traySoupMat.emissive.setHex(0xd6841c);
      this.traySoupMat.emissiveIntensity = this.glowAuditActive ? 0 : 0.65;
      this.steamIntensity = 0.92;
    } else if (bowlsCount > 0 || water?.soupTint === 'broth') {
      this.potLiquidMat.color.setHex(0xc48e4c);
      this.potLiquidMat.emissive.setHex(0x000000);
      this.potLiquidMat.emissiveIntensity = 0;
      this.traySoupMat.emissive.setHex(0x000000);
      this.traySoupMat.emissiveIntensity = 0;
      this.steamIntensity = state.stoveLit ? 0.48 + (bowlsCount / 5) * 0.48 : 0;
    } else {
      this.potLiquidMat.color.setHex(0x78aecf);
      this.potLiquidMat.emissive.setHex(0x000000);
      this.potLiquidMat.emissiveIntensity = 0;
      this.traySoupMat.emissive.setHex(0x000000);
      this.traySoupMat.emissiveIntensity = 0;
      this.steamIntensity = state.stoveLit && potLadles > 0 ? 0.32 : 0;
    }

    // Basket & serving tray
    this.ingredientBasketGroup.visible = state.introPlayed && state.addedBowls.length < 5;
    this.trayBowlGroup.visible = !state.carryingSoup;
    this.traySoupFill.visible = state.bowlFilled && !state.carryingSoup;

    // Mini tabletop Christmas tree
    this.miniTreeGroup.rotation.z = state.soupHasJoy ? 0.01 : 0.09;
    this.miniTreeStarMat.emissiveIntensity = state.soupHasJoy && !this.glowAuditActive ? 1.45 : 0;
    this.miniTreeBulbMats.forEach(m => { m.emissiveIntensity = state.soupHasJoy && !this.glowAuditActive ? 1.25 : 0; });

    // Natural progressive warmth on allowed lights only
    const lw = this.localWarmth;
    this.kitchenWindowGlassMat.color.setHex(0xb6d6f0).lerp(new THREE.Color(0xffe5b4), lw);
    this.kitchenWindowGlassMat.emissive.setHex(0x6e9ed0).lerp(new THREE.Color(0xffbe64), lw);
    if (!this.glowAuditActive) this.kitchenWindowGlassMat.emissiveIntensity = 0.78 + lw * 0.38;
    this.kitchenWindowKeyLight.color.setHex(0xb8dcf6).lerp(new THREE.Color(0xffe2b4), lw * 0.72);
    this.kitchenWindowKeyLight.intensity = 2.4 + lw * 0.65;
    this.kitchenLanternLight.color.setHex(0xb6c8da).lerp(new THREE.Color(0xffd896), lw);
    this.kitchenLanternLight.intensity = 2.1 + lw * 0.85;
    this.bedroomFillLight.color.setHex(0xaac0d6).lerp(new THREE.Color(0xffdba8), lw * 0.65);
    this.bedroomFillLight.intensity = 2.0 + lw * 0.65;
  }

  /**
   * Smoothly animates the pot soup from bland (0) through golden magical bloom (~0.68)
   * into its final rich, comforting homemade appearance (1.0) during the first-person realization.
   */
  setSoupTransformProgress(progress: number) {
    const t = Math.max(0, Math.min(1, progress));
    const blandColor = new THREE.Color(0x9c8b73);
    const richColor = new THREE.Color(0xf4be4c);
    this.potLiquidMat.color.lerpColors(blandColor, richColor, t);

    // Subtle golden glow peaks gently around t=0.68 as particles enter, then settles into natural warmth
    const peakGlow = t < 0.68 ? (t / 0.68) * 1.18 : 1.18 - ((t - 0.68) / 0.32) * 0.5;
    this.potLiquidMat.emissive.setHex(0xd6841c);
    this.potLiquidMat.emissiveIntensity = this.glowAuditActive ? 0 : Math.max(0, peakGlow);
    this.soupGolden = t > 0.35;
    this.steamIntensity = 0.24 + t * 0.72;

    // Gentle creamy swirl of visible soup ingredients across the surface
    const swirlAngle = t * Math.PI * 1.4;
    this.potVeggieBits.forEach((bit, idx) => {
      if (!bit.visible) return;
      const baseAngle = (idx / Math.max(1, this.potVeggieBits.length)) * Math.PI * 2;
      const r = 0.055 + (idx % 3) * 0.036;
      bit.position.x = Math.cos(baseAngle + swirlAngle) * r;
      bit.position.z = Math.sin(baseAngle + swirlAngle) * r;
    });
  }

  triggerKitchenBurst(kind: 'spark' | 'herb', worldPos: THREE.Vector3) {
    const lx = worldPos.x - this.origin.x;
    const ly = worldPos.y - this.origin.y;
    const lz = worldPos.z - this.origin.z;
    (this.burstMesh.material as THREE.MeshBasicMaterial).color.setHex(kind === 'spark' ? 0xffc852 : 0x4ea862);
    for (let i = 0; i < 14; i++) {
      const p = this.burstParticles[i];
      const a = Math.random() * Math.PI * 2;
      p.x = lx; p.y = ly + 0.08; p.z = lz;
      p.vx = Math.cos(a) * (0.38 + Math.random() * 0.55);
      p.vy = 0.5 + Math.random() * 0.65;
      p.vz = Math.sin(a) * (0.38 + Math.random() * 0.55);
      p.age = 0;
      p.life = 0.42 + Math.random() * 0.3;
      p.kind = kind;
    }
  }

  toggleBowlAttachDebug(): boolean {
    this.bowlAttachDebugGroup.visible = !this.bowlAttachDebugGroup.visible;
    return this.bowlAttachDebugGroup.visible;
  }

  /** Smoothly eases Rashia from lying to seated against 2 pillows (~55 deg) in 3 human stages over 2.5s. */
  startRashiaSitUp(duration = 2.5) {
    this.rashiaSitTarget = 1;
    this.rashiaSitDuration = Math.max(0.4, duration);
    this.lapTowelAnchor.visible = true;
  }

  /** Smoothly arcs the delivered soup bowl from the Grinch's hands right into Rashia's palms (<1s). */
  startBowlHandoffArc(fromWorldPos: THREE.Vector3, duration = 0.9) {
    this.rashiaHoldingSoup = true;
    this.bowlAttachState = 'inTransit';
    this.lapTowelAnchor.visible = true;
    this.rashiaBowlAttachPoint.add(this.rashiaHeldBowl);
    this.rashiaHeldBowl.visible = true;
    this.syncBowlAttachToHands();
    this.rashiaBowlAttachPoint.updateWorldMatrix(true, false);
    const localStart = this.rashiaBowlAttachPoint.worldToLocal(fromWorldPos.clone());
    this.rashiaHeldBowl.position.copy(localStart);
    this.bowlHandoffAnim = {
      active: true,
      fromLocal: localStart,
      elapsed: 0,
      duration: Math.max(0.25, duration)
    };
  }

  /** Smoothly blends Rashia lifting the bowl for a gentle sip (or resting it securely on her lap towel). */
  setRashiaSipping(sipping: boolean) {
    this.rashiaSipTarget = sipping ? 1 : 0;
    if (sipping) {
      this.bowlAttachState = 'heldByRashia';
      this.rashiaBowlAttachPoint.add(this.rashiaHeldBowl);
      this.rashiaHeldBowl.position.set(0, 0, 0);
    } else if (this.rashiaHoldingSoup) {
      this.bowlAttachState = 'restingOnLap';
      this.lapTowelAnchor.add(this.rashiaHeldBowl);
      this.rashiaHeldBowl.position.set(0, 0.066, 0);
      this.rashiaHeldBowl.rotation.set(0, 0, 0);
    }
  }

  /** Snaps cleanly to the final propped-up seated pose with bowl resting on lap towel (used on skip/reload). */
  setRashiaHoldingSoup(holding: boolean, sipping = false) {
    this.rashiaHoldingSoup = holding;
    this.rashiaSitTarget = holding ? 1 : 0;
    this.rashiaSitProgress = holding ? 1 : 0;
    this.rashiaSipTarget = holding && sipping ? 1 : 0;
    this.rashiaSipBlend = holding && sipping ? 1 : 0;
    this.bowlHandoffAnim = null;
    this.lapTowelAnchor.visible = holding;
    this.rashiaHeldBowl.visible = holding;
    if (holding && !sipping) {
      this.bowlAttachState = 'restingOnLap';
      this.lapTowelAnchor.add(this.rashiaHeldBowl);
      this.rashiaHeldBowl.position.set(0, 0.066, 0);
      this.rashiaHeldBowl.rotation.set(0, 0, 0);
    } else if (holding && sipping) {
      this.bowlAttachState = 'heldByRashia';
      this.rashiaBowlAttachPoint.add(this.rashiaHeldBowl);
      this.rashiaHeldBowl.position.set(0, 0, 0);
      this.rashiaHeldBowl.rotation.set(0, 0, 0);
    } else {
      this.bowlAttachState = 'inPlayerHands';
      this.rashiaBowlAttachPoint.add(this.rashiaHeldBowl);
      this.rashiaHeldBowl.position.set(0, 0, 0);
    }
    this.applyRashiaPoseImmediate();
  }

  private syncBowlAttachToHands() {
    this.rashia.updateMatrixWorld(true);
    this.rashia.handLeftAnchor.getWorldPosition(this.handLScratch);
    this.rashia.handRightAnchor.getWorldPosition(this.handRScratch);
    this.midHandScratch.addVectors(this.handLScratch, this.handRScratch).multiplyScalar(0.5);
    this.rashia.bodyRoot.worldToLocal(this.midHandScratch);
    this.rashiaBowlAttachPoint.position.set(
      this.midHandScratch.x,
      this.midHandScratch.y + 0.015,
      this.midHandScratch.z + 0.02
    );
  }

  private applyRashiaPoseImmediate() {
    const t = this.rashiaSitProgress;
    // 3-stage natural sick-child sit-up: (1) head lifts 0..0.32, (2) push up 0.25..0.72, (3) settle into 2 pillows 0.68..1.0
    const s1 = THREE.MathUtils.smoothstep(t, 0, 0.35);
    const s2 = THREE.MathUtils.smoothstep(t, 0.22, 0.78);
    const overshoot = Math.sin(THREE.MathUtils.clamp((t - 0.65) / 0.35, 0, 1) * Math.PI) * 0.03;
    const sip = this.rashiaSipBlend;

    const breath = Math.sin(this.age * 1.85) * 0.007;
    const headSway = Math.sin(this.age * 0.8) * 0.032;
    const tremble = this.bowlAttachState === 'inTransit' ? Math.sin(this.age * 20) * 0.016 : 0;

    // Final propped angle ~55 deg from flat (-0.52 rad) against the 2 stacked pillows
    this.rashia.bodyRoot.rotation.x = THREE.MathUtils.lerp(-0.82, -0.52, s2) + overshoot;
    this.rashia.bodyRoot.position.y = breath;
    this.rashia.headPivot.rotation.set(
      THREE.MathUtils.lerp(0.18, 0.06 + sip * 0.14, s1),
      THREE.MathUtils.lerp(0, 0.1 + headSway, s2),
      THREE.MathUtils.lerp(0, -0.05, s2)
    );

    // Elbows close to torso, forearms forward holding bowl low at belly/lap height (not high chest)
    const armLift = this.rashiaHoldingSoup ? 1 : s2 * 0.55;
    const pushPhase = Math.sin(THREE.MathUtils.clamp((t - 0.22) / 0.45, 0, 1) * Math.PI) * 0.24;
    this.rashia.leftArmPivot.rotation.set(
      THREE.MathUtils.lerp(-0.52, -0.78 - sip * 0.34, armLift) + pushPhase + tremble,
      0.14 * armLift,
      THREE.MathUtils.lerp(-0.22, -0.08, armLift)
    );
    this.rashia.rightArmPivot.rotation.set(
      THREE.MathUtils.lerp(-0.48, -0.78 - sip * 0.34, armLift) + pushPhase - tremble,
      -0.14 * armLift,
      THREE.MathUtils.lerp(0.16, 0.08, armLift)
    );

    if (this.bowlAttachState === 'heldByRashia' || this.bowlAttachState === 'inTransit') {
      this.syncBowlAttachToHands();
      this.rashiaBowlAttachPoint.rotation.x = -sip * 0.22;
    }
  }

  setExpression(state: NpcExpressionState) {
    this.baseExpression = state;
    if (this.coughAnimTime <= 0) this.rashiaNpc.setExpression(state, 0.2);
  }

  triggerCough(playAudio = true) {
    this.coughAnimTime = this.murphAtBedside ? 1.15 : this.coughDuration;
    this.coughTimer = this.murphAtBedside ? 18 + Math.random() * 7 : 8 + Math.random() * 4;
    this.rashiaNpc.setExpression('coughing', 0.14);
    if (playAudio) this.onCough?.();
  }

  addDebugMarkers(debug: THREE.Group) {
    const addPin = (pos: THREE.Vector3, color: number, radius = 0.2) => {
      const m = new THREE.Mesh(new THREE.SphereGeometry(radius, 8, 6), new THREE.MeshBasicMaterial({ color, wireframe: true }));
      m.position.copy(pos);
      debug.add(m);
    };
    addPin(this.anchors.bed, 0x8ad4ff, 0.26);
    addPin(this.anchors.nightstand, 0x62f5ff, 0.2);
    addPin(this.anchors.hearth, 0xff7b42, 0.22);
    addPin(this.anchors.doorSpawn, 0x62ff96, 0.22);
    addPin(this.kitchenAnchors.murphBedsideSpot, 0xff9238, 0.25);
    addPin(this.kitchenAnchors.stove, 0xff6238, 0.24);
    addPin(this.kitchenAnchors.pot, 0xff2828, 0.22);
    addPin(this.kitchenAnchors.spoonRail, 0xf2b968, 0.16);
    addPin(this.kitchenAnchors.waterBucket, 0x42b8ff, 0.2);
    addPin(this.kitchenAnchors.waterBarrel, 0x3894d6, 0.2);
    addPin(this.kitchenAnchors.prepCounter, 0x7bff6b, 0.22);
    addPin(this.kitchenAnchors.mortar, 0x38d97c, 0.18);
    addPin(this.kitchenAnchors.tray, 0xffe266, 0.2);
  }

  update(dt: number, playerPos: THREE.Vector3, isPlayerInside: boolean) {
    this.age += dt;
    this.exitDoor.update(dt);

    // Smooth Rashia sit-up, sipping, idle breathing/sway, bowl hand-off arc, and bowl steam wisps
    if (this.rashiaSitProgress !== this.rashiaSitTarget) {
      const step = dt / this.rashiaSitDuration;
      this.rashiaSitProgress =
        this.rashiaSitProgress < this.rashiaSitTarget
          ? Math.min(this.rashiaSitTarget, this.rashiaSitProgress + step)
          : Math.max(this.rashiaSitTarget, this.rashiaSitProgress - step);
    }
    if (this.rashiaSipBlend !== this.rashiaSipTarget) {
      const step = dt / 0.55;
      this.rashiaSipBlend =
        this.rashiaSipBlend < this.rashiaSipTarget
          ? Math.min(this.rashiaSipTarget, this.rashiaSipBlend + step)
          : Math.max(this.rashiaSipTarget, this.rashiaSipBlend - step);
    }
    if (this.rashiaSitProgress > 0.001 || this.rashiaHoldingSoup) {
      this.applyRashiaPoseImmediate();
    }
    if (this.bowlHandoffAnim?.active) {
      this.bowlHandoffAnim.elapsed += dt;
      const rawT = Math.min(1, this.bowlHandoffAnim.elapsed / this.bowlHandoffAnim.duration);
      const ease = rawT < 0.5 ? 4 * rawT * rawT * rawT : 1 - Math.pow(-2 * rawT + 2, 3) / 2;
      this.rashiaHeldBowl.position.lerpVectors(this.bowlHandoffAnim.fromLocal, this.zeroVec, ease);
      this.rashiaHeldBowl.position.y += Math.sin(rawT * Math.PI) * 0.14;
      if (rawT >= 1) {
        this.bowlHandoffAnim.active = false;
        this.bowlAttachState = 'heldByRashia';
        this.rashiaHeldBowl.position.set(0, 0, 0);
      }
    }
    if (this.bowlAttachDebugGroup.visible) {
      this.rashia.handLeftAnchor.getWorldPosition(this.handLScratch);
      this.rashia.handRightAnchor.getWorldPosition(this.handRScratch);
      const dbgL = this.bowlAttachDebugGroup.getObjectByName('dbg_handL');
      const dbgR = this.bowlAttachDebugGroup.getObjectByName('dbg_handR');
      const dbgB = this.bowlAttachDebugGroup.getObjectByName('dbg_bowlBox');
      if (dbgL) dbgL.position.copy(this.handLScratch).sub(this.origin);
      if (dbgR) dbgR.position.copy(this.handRScratch).sub(this.origin);
      if (dbgB && this.rashiaHeldBowl.visible) {
        this.rashiaHeldBowl.getWorldPosition(this.midHandScratch);
        dbgB.position.copy(this.midHandScratch).sub(this.origin);
      }
    }
    if (this.rashiaHeldBowl.visible) {
      for (let i = 0; i < this.rashiaBowlSteam.length; i++) {
        const p = (this.age * 0.52 + i * 0.33) % 1;
        this.rashiaBowlSteam[i].position.set(
          Math.sin(this.age * 1.9 + i * 2.1) * 0.025,
          0.05 + p * 0.15,
          Math.cos(this.age * 1.6 + i) * 0.025
        );
        this.rashiaBowlSteam[i].scale.setScalar(Math.sin(p * Math.PI) * 1.1);
      }
    }

    if (isPlayerInside) {
      const contrastBoost = this.lightingContrastMode ? 1.45 : 1.0;
      this.interiorHemiLight.intensity = (0.86 + this.localWarmth * 0.22) * contrastBoost;
      this.interiorHemiLight.color.setHex(0xb2c8e0).lerp(new THREE.Color(0xffe6be), this.localWarmth * 0.68);
    } else {
      this.interiorHemiLight.intensity = 0;
    }

    const flicker = 0.9 + Math.sin(this.age * 10.5) * 0.08 + Math.cos(this.age * 16.3) * 0.05;
    this.candleFlame.scale.set(0.95, flicker, 0.95);
    this.candleLight.intensity = 1.5 * flicker;
    this.kitchenCandleFlame.scale.set(0.95, flicker, 0.95);
    this.kitchenCandleLight.intensity = 1.65 * flicker;

    if (this.stoveLit) {
      const sFlicker = 0.9 + Math.sin(this.age * 13.5) * 0.1 + Math.cos(this.age * 19.2) * 0.05;
      this.stoveFlameGroup.scale.set(1, sFlicker, 1);
      const baseStoveIntensity = this.soupGolden ? 3.8 : this.localWarmth >= 0.7 ? 3.1 : 2.5;
      this.stoveLight.intensity = baseStoveIntensity * sFlicker;
    } else {
      this.stoveLight.intensity = 0;
    }

    this.bedsideWarmLight.intensity = this.murphAtBedside ? (this.soupGolden ? 2.4 : 1.35) : 0;

    if (!this.glowAuditActive) {
      for (let i = 0; i < this.emberMats.length; i++) {
        this.emberMats[i].emissiveIntensity = 0.36 + Math.sin(this.age * 1.6 + i * 1.4) * 0.14;
      }
    }

    // Animated water ripples, swirl vortex, splash ring, boiling bubbles & lid rattle!
    if (this.potLiquidGroup.visible) {
      const ripple = 1 + Math.sin(this.age * (2.5 + this.potHeatVisual * 5.0)) * (0.008 + this.potHeatVisual * 0.015);
      this.potLiquidMesh.scale.set(ripple, ripple, 1);

      // Swirl ring during stirring (Step 6) OR golden swirl during Joy (Step 8)!
      const showSwirl = this.potStirActive || this.soupGolden;
      this.potSwirlMat.opacity = showSwirl ? (this.soupGolden ? 0.58 : 0.44) : 0;
      this.potSwirlMat.color.setHex(this.soupGolden ? 0xffe484 : 0xf4e4c2);
      if (showSwirl) {
        this.potSwirlMesh.rotation.z -= dt * (this.potStirActive ? 5.2 : 1.6);
      }

      // Expanding splash ring on pour / ingredient drop
      if (this.potSplashAge < 0.45) {
        this.potSplashAge += dt;
        const st = Math.min(1, this.potSplashAge / 0.45);
        this.potSplashRing.scale.setScalar(0.5 + st * 1.85);
        (this.potSplashRing.material as THREE.MeshBasicMaterial).opacity = (1 - st) * 0.75;
      } else {
        (this.potSplashRing.material as THREE.MeshBasicMaterial).opacity = 0;
      }

      // Gentle floating bob on veggies inside simmering broth
      for (let i = 0; i < this.potVeggieBits.length; i++) {
        const bit = this.potVeggieBits[i];
        if (bit.visible) {
          bit.position.y = this.potLiquidGroup.position.y - 0.006 + Math.sin(this.age * 2.4 + i) * 0.005;
          if (this.potStirActive) {
            const ang = this.age * 2.6 + (i / this.potVeggieBits.length) * Math.PI * 2;
            const rad = 0.065 + (i % 2) * 0.045;
            bit.position.x = Math.cos(ang) * rad;
            bit.position.z = Math.sin(ang) * rad;
          }
        }
      }
    }

    // Rising bubbles inside heated stockpot
    const showBubbles = isPlayerInside && this.potLiquidGroup.visible && this.potHeatVisual > 0.22;
    const liquidTopY = this.potLiquidGroup.position.y;
    for (let i = 0; i < 14; i++) {
      if (!showBubbles) {
        this.breathDummy.scale.setScalar(0);
      } else {
        const speed = 0.35 + this.potHeatVisual * 0.75;
        const cycle = (this.age * speed + i * 0.31) % 1;
        const ang = i * 1.9 + this.age * 0.5;
        const rad = 0.03 + (i % 4) * 0.034;
        this.breathDummy.position.set(Math.cos(ang) * rad, 0.02 + cycle * Math.max(0.04, liquidTopY - 0.02), Math.sin(ang) * rad);
        this.breathDummy.scale.setScalar(Math.sin(cycle * Math.PI) * (0.65 + this.potHeatVisual * 0.65));
      }
      this.breathDummy.updateMatrix();
      this.bubbleMesh.setMatrixAt(i, this.breathDummy.matrix);
    }
    this.bubbleMesh.instanceMatrix.needsUpdate = true;

    // Gentle lid rattle during Step 7 rolling boil simmer (derived from single STOVE_BURNER_CENTER_LOCAL)!
    if (this.potLidOn) {
      if (this.potLidRattle) {
        this.potLidGroup.position.set(
          STOVE_BURNER_CENTER_LOCAL.x,
          STOVE_BURNER_CENTER_LOCAL.y + 0.365 + Math.abs(Math.sin(this.age * 22)) * 0.012,
          STOVE_BURNER_CENTER_LOCAL.z
        );
        this.potLidGroup.rotation.set(Math.sin(this.age * 18) * 0.035, 0, Math.cos(this.age * 21) * 0.035);
      } else {
        this.potLidGroup.position.set(
          STOVE_BURNER_CENTER_LOCAL.x,
          STOVE_BURNER_CENTER_LOCAL.y + 0.365,
          STOVE_BURNER_CENTER_LOCAL.z
        );
        this.potLidGroup.rotation.set(0, 0, 0);
      }
    }

    // Soft Cream Outline Highlights
    const cfg = KITCHEN_VISUAL_CONFIG;
    const pulseMult = 1 + Math.sin(this.age * 3.0) * cfg.outlinePulseAmp;
    (Object.keys(this.stationOutlineGroups) as KitchenStationId[]).forEach(id => {
      const grp = this.stationOutlineGroups[id];
      const mat = this.stationOutlineMats[id];
      if (!isPlayerInside) { grp.visible = false; return; }
      const isTgt = this.targetedStation === id;
      const isAct = this.activeStation === id;
      let show = false;
      let opacity = cfg.outlineIntensity;
      if (this.lookAroundActive) { show = true; opacity = cfg.outlineIntensity * 0.95; }
      else if (isTgt) { show = true; opacity = cfg.outlineIntensity * 1.12 * pulseMult; }
      else if (isAct) {
        const loc = this.getLocalStationAnchor(id);
        const dist = Math.hypot(playerPos.x - (this.origin.x + loc.x), playerPos.z - (this.origin.z + loc.z));
        if (dist <= cfg.outlineMaxDistance) {
          show = true;
          opacity = cfg.outlineIntensity * (this.activeHintBoosted ? 1.25 : 1.0) * pulseMult;
        }
      }
      grp.visible = show;
      mat.opacity = opacity;
    });

    const spoonRelevant =
      isPlayerInside &&
      this.railSpoonGroup.visible &&
      (this.spoonTargeted || this.lookAroundActive || (this.activeIconKind === 'spoon' && this.activeStation === 'soupPot'));
    this.spoonOutlineGroup.visible = spoonRelevant;
    this.spoonOutlineMat.opacity = cfg.outlineIntensity * (this.spoonTargeted ? 1.25 : 1.0) * pulseMult;

    // Single small semi-transparent active-station icon pip (hidden within 2m!)
    if (isPlayerInside && this.activeStation && this.activeIconKind) {
      const loc = this.getLocalStationAnchor(this.activeStation);
      const ax = loc.x, ay = loc.y, az = loc.z;
      const horizDist = Math.hypot(playerPos.x - (this.origin.x + ax), playerPos.z - (this.origin.z + az));
      const fadeFactor = THREE.MathUtils.clamp((horizDist - cfg.pipHideDistance) / 0.65, 0, 1);
      this.activeIconSprite.visible = fadeFactor > 0.02;
      this.activeIconSprite.scale.set(cfg.pipScale, cfg.pipScale, 1);
      this.activeIconSprite.position.set(ax, ay + 0.56 + Math.sin(this.age * 2.4) * 0.035, az);
      (this.activeIconSprite.material as THREE.SpriteMaterial).opacity = fadeFactor * cfg.pipOpacity;
    } else {
      this.activeIconSprite.visible = false;
    }

    // Pestle crush animation
    if (this.pestleAnimTime > 0) {
      this.pestleAnimTime = Math.max(0, this.pestleAnimTime - dt);
      const t = 1 - this.pestleAnimTime / 0.32;
      const lift = t < 0.45 ? Math.sin((t / 0.45) * Math.PI * 0.5) * 0.14 : Math.cos(((t - 0.45) / 0.55) * Math.PI * 0.5) * 0.14;
      this.pestleGroup.position.y = 0.14 + Math.max(0, lift);
      this.pestleGroup.rotation.z = t < 0.45 ? 0.12 : -0.18 * (1 - t);
    } else {
      this.pestleGroup.position.y = 0.14;
      this.pestleGroup.rotation.z = 0;
    }

    // Chopped veggie slices falling toward chopped bowl
    for (let i = 0; i < this.chopSlicePieces.length; i++) {
      const p = this.chopSlicePieces[i];
      if (p.age < p.life) {
        p.age += dt;
        p.vy -= 3.6 * dt;
        p.mesh.position.x += p.vx * dt;
        p.mesh.position.y = Math.max(0.05, p.mesh.position.y + p.vy * dt);
        p.mesh.position.z += p.vz * dt;
        p.mesh.rotation.x += dt * 7;
        p.mesh.rotation.z += dt * 6;
        if (p.age >= p.life) p.mesh.visible = false;
      }
    }

    // Rising pot & kettle steam particles (aligned to STOVE_BURNER_CENTER_LOCAL)
    const potLocalX = STOVE_BURNER_CENTER_LOCAL.x;
    const potLocalY = STOVE_BURNER_CENTER_LOCAL.y + 0.39;
    const potLocalZ = STOVE_BURNER_CENTER_LOCAL.z;
    (this.steamMesh.material as THREE.MeshBasicMaterial).color.setHex(this.soupGolden ? 0xffe8a3 : 0xf4f7fb);
    for (let i = 0; i < this.steamPuffs.length; i++) {
      const p = this.steamPuffs[i];
      if (!isPlayerInside || this.steamIntensity <= 0.05) {
        this.breathDummy.scale.setScalar(0);
      } else {
        p.age += dt;
        if (p.age >= p.life) {
          p.age = 0;
          const fromKettle = i >= 14;
          p.x = (fromKettle ? 1.72 : potLocalX) + (Math.random() - 0.5) * 0.12;
          p.y = fromKettle ? 1.15 : potLocalY;
          p.z = (fromKettle ? 5.76 : potLocalZ) + (Math.random() - 0.5) * 0.12;
        }
        p.y += p.vy * dt;
        const t = p.age / p.life;
        this.breathDummy.position.set(p.x + Math.sin(this.age * 2 + i) * 0.03, p.y, p.z);
        this.breathDummy.scale.setScalar(Math.max(0.001, Math.sin(t * Math.PI) * (0.7 + t * 0.8) * this.steamIntensity));
      }
      this.breathDummy.updateMatrix();
      this.steamMesh.setMatrixAt(i, this.breathDummy.matrix);
    }
    this.steamMesh.instanceMatrix.needsUpdate = true;

    // Sparks / herb dust bursts
    for (let i = 0; i < this.burstParticles.length; i++) {
      const p = this.burstParticles[i];
      if (p.age >= p.life) {
        this.breathDummy.scale.setScalar(0);
      } else {
        p.age += dt;
        p.vy -= 1.8 * dt;
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.z += p.vz * dt;
        const t = Math.min(1, p.age / p.life);
        this.breathDummy.position.set(p.x, p.y, p.z);
        this.breathDummy.scale.setScalar(Math.max(0.001, 1 - t));
      }
      this.breathDummy.updateMatrix();
      this.burstMesh.setMatrixAt(i, this.breathDummy.matrix);
    }
    this.burstMesh.instanceMatrix.needsUpdate = true;

    // Rashia breathing, coughs, sniffles & bedside happy-weak giggle
    const distToBed = playerPos.distanceTo(this.anchors.bed);
    if (isPlayerInside) {
      if (this.coughAnimTime <= 0) {
        this.coughTimer -= dt;
        if (this.coughTimer <= 0) {
          this.triggerCough(true);
          if (this.murphAtBedside || this.localWarmth >= 0.7) this.coughTimer = 18 + Math.random() * 7;
        }
      }
      this.sniffleTimer -= dt;
      if (this.sniffleTimer <= 0) {
        this.sniffleTimer = this.murphAtBedside ? 14 + Math.random() * 8 : 6.2 + Math.random() * 5.0;
        if (this.coughAnimTime <= 0 && distToBed < 6.5 && !this.murphAtBedside && this.localWarmth < 0.7) this.onSniffle?.();
      }
      if (this.murphAtBedside) {
        this.giggleTimer -= dt;
        if (this.giggleTimer <= 0) {
          this.giggleTimer = 16 + Math.random() * 10;
          if (this.coughAnimTime <= 0) this.onGiggle?.();
        }
      }
    }

    const breathWave = Math.sin(this.age * 1.65);
    let chestLift = breathWave * 0.012;
    let headYaw = this.murphAtBedside ? 0.22 + Math.sin(this.age * 0.9) * 0.06 : 0;
    let headPitch = 0.56 + breathWave * 0.03;
    let rightArmX = -0.55;
    let rightArmZ = 0.18;
    let leftArmX = this.murphAtBedside ? -0.95 + Math.sin(this.age * 1.4) * 0.06 : -0.52 + breathWave * 0.03;
    let leftArmZ = this.murphAtBedside ? -0.42 : -0.22;
    let quiltShake = 0;

    if (this.coughAnimTime > 0) {
      this.coughAnimTime = Math.max(0, this.coughAnimTime - dt);
      const dur = this.murphAtBedside ? 1.15 : this.coughDuration;
      const t = 1 - this.coughAnimTime / dur;
      const amp = this.murphAtBedside ? 0.55 : 1.0;
      const heave = Math.abs(Math.sin(t * Math.PI * 3.0)) * Math.sin(t * Math.PI) * amp;
      chestLift += heave * 0.042;
      headYaw = -0.36 * Math.sin(t * Math.PI) * amp;
      headPitch = 0.72 + heave * 0.18;
      const handLift = Math.sin(Math.min(1, t * 1.25) * Math.PI) * amp;
      rightArmX = THREE.MathUtils.lerp(-0.55, -2.18, handLift);
      rightArmZ = THREE.MathUtils.lerp(0.18, -0.42, handLift);
      quiltShake = Math.sin(this.age * 28) * 0.012 * heave;
      if (this.coughAnimTime === 0) this.rashiaNpc.setExpression(this.baseExpression, 0.25);
    } else if (isPlayerInside && distToBed < 4.5 && !this.murphAtBedside) {
      const dx = playerPos.x - this.rashia.position.x;
      const dz = playerPos.z - this.rashia.position.z;
      headYaw = THREE.MathUtils.clamp(-Math.atan2(dz, -dx) * 0.45, -0.45, 0.45);
    }

    this.rashia.bodyRoot.position.y = chestLift;
    this.rashia.headPivot.rotation.set(headPitch, headYaw, Math.sin(this.age * 0.7) * 0.03);
    this.rashia.rightArmPivot.rotation.set(rightArmX, 0, rightArmZ);
    this.rashia.leftArmPivot.rotation.set(leftArmX, 0, leftArmZ);

    this.quiltMesh.position.y = this.quiltBaseY + chestLift * 1.35 + quiltShake;
    this.quiltMesh.scale.y = this.quiltBaseScaleY + breathWave * 0.045 + Math.abs(quiltShake) * 3;
    this.rabbitGroup.position.y = 0.77 + chestLift * 1.2;

    const showMist = isPlayerInside && distToBed < 3.6 && this.localWarmth < 0.65 && !this.murphAtBedside;
    for (let i = 0; i < this.breathPuffs.length; i++) {
      const p = this.breathPuffs[i];
      if (!showMist) {
        this.breathDummy.scale.setScalar(0);
      } else {
        p.age += dt;
        if (p.age >= p.life) {
          p.age = 0;
          p.x = 1.8; p.y = 0.94; p.z = 1.25 + (Math.random() - 0.5) * 0.06;
        }
        p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
        const lr = p.age / p.life;
        this.breathDummy.position.set(p.x, p.y, p.z);
        this.breathDummy.scale.setScalar(Math.max(0.001, Math.sin(lr * Math.PI) * (0.65 + lr * 0.9)));
      }
      this.breathDummy.updateMatrix();
      this.breathMesh.setMatrixAt(i, this.breathDummy.matrix);
    }
    this.breathMesh.instanceMatrix.needsUpdate = true;
  }
}
