import * as THREE from 'three';
import { mergeStaticGroupMeshes } from '../game/StaticBatcher';
import { Collider, SolidRegistry } from '../game/Collision';
import { BillboardSprite } from '../entities/BillboardSprite';
import { createStar } from '../entities/Star';
import { createMug } from '../entities/Mug';
import { Door, setDoorWindowWarmth } from '../entities/Door';
import { HeroTree } from '../entities/HeroTree';
import { buildHouse, HouseLandmark, setArthurCabinLit, setHouseWarmth, setRashiaStoveLit } from '../entities/House';
import { Kitchen } from '../entities/Kitchen';
import { buildSindhuCottage, SindhuCottageResult } from '../entities/SindhuCottage';
import { NpcExpression } from '../entities/NpcExpression';
import { MarketProps } from '../entities/MarketProps';
import { MurphFox } from '../entities/MurphFox';
import { RashiaHouseInterior } from '../entities/RashiaHouse';
import { PinewhistleForest } from '../entities/Forest';
import { createWreath, pickWreathStyle, setAllWreathsWarmth, updateAllWreaths } from '../entities/Wreath';
import marketCutsceneJson from '../data/cutscenes/market.json';
import { TOWN_LAYOUT } from '../data/townLayout';
import {
  CharacterRole,
  createSignTexture,
  getCobbleMaps,
  getGlowHaloTexture,
  getPineMaps,
  getShingleMaps,
  getSnowMaps,
  getStoneWallMaps,
  getStripedAwningTexture,
  getWoodMaps,
  SindhuExpressionRole
} from '../game/Textures';

const materials = new Map<string, THREE.MeshStandardMaterial>();
const geometries = new Map<string, THREE.BoxGeometry>();
const pineTierGeometry = new THREE.ConeGeometry(1.32, 2.45, 16);
const pineSnowRingGeometry = new THREE.TorusGeometry(0.95, 0.06, 8, 16);

const material = (color: number, glow = 0, roughness = 0.84, metalness = 0.05) => {
  const key = `${color}-${glow}-${roughness}-${metalness}`;
  let value = materials.get(key);
  if (!value) {
    value = new THREE.MeshStandardMaterial({
      color,
      emissive: glow ? color : 0,
      emissiveIntensity: glow,
      roughness,
      metalness
    });
    materials.set(key, value);
  }
  return value;
};

const boxGeometry = (size: [number, number, number]) => {
  const key = size.join(',');
  let value = geometries.get(key);
  if (!value) {
    value = new THREE.BoxGeometry(...size);
    geometries.set(key, value);
  }
  return value;
};

function box(
  scene: THREE.Scene,
  solids: SolidRegistry,
  position: [number, number, number],
  size: [number, number, number],
  color: number,
  solid = false,
  rotationY = 0,
  glow = 0,
  matOverride?: THREE.Material,
  castShadow = true
) {
  const mesh = new THREE.Mesh(boxGeometry(size), matOverride ?? material(color, glow));
  mesh.position.set(...position);
  mesh.rotation.y = rotationY;
  mesh.castShadow = castShadow;
  mesh.receiveShadow = true;
  scene.add(mesh);
  if (solid) solids.addBox(mesh.position, new THREE.Vector3(...size), rotationY);
  return mesh;
}

const worldGlowHalos: Array<{ sprite: THREE.Sprite; baseOpacity: number }> = [];
const marketCanopyMats: THREE.MeshStandardMaterial[] = [];

function addGlowHalo(parent: THREE.Object3D, x: number, y: number, z: number, scale: number, opacity = 0.72) {
  const sprite = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: getGlowHaloTexture(),
      transparent: true,
      opacity,
      depthWrite: false,
      blending: THREE.AdditiveBlending
    })
  );
  sprite.position.set(x, y, z);
  sprite.scale.set(scale, scale, 1);
  parent.add(sprite);
  worldGlowHalos.push({ sprite, baseOpacity: opacity });
  return sprite;
}

function createSignMesh(title: string, subtitle?: string, width = 3.6, height = 0.95) {
  const tex = createSignTexture(title, subtitle);
  const mesh = new THREE.Mesh(
    new THREE.BoxGeometry(width, height, 0.12),
    new THREE.MeshStandardMaterial({ map: tex, roughness: 0.55 })
  );
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

export type SindhuState = 'greeting' | 'walkingToKitchen' | 'workingKitchen' | 'collapsed' | 'fading' | 'faded';

export interface AmbientNpc {
  id: string;
  name: string;
  dialogueKey: string;
  sprite: BillboardSprite;
  home: THREE.Vector3;
  playful?: boolean;
  phase: number;
}

export interface World {
  scene: THREE.Scene;
  colliders: Collider[];
  sindhu: BillboardSprite;
  sindhuHome: THREE.Vector3;
  sindhuFireplaceSpot: THREE.Vector3;
  sindhuKitchenSpot: THREE.Vector3;
  shop: BillboardSprite;
  arthur: BillboardSprite;
  shopkeeperNpc: NpcExpression;
  arthurNpc: NpcExpression;
  rashiaNpc: NpcExpression;
  marketProps: MarketProps;
  murph: MurphFox;
  rashiaHouse: RashiaHouseInterior;
  forest: PinewhistleForest;
  rashiaDoor?: Door;
  arthurHouseDoor?: Door;
  ambientNpcs: AmbientNpc[];
  star: THREE.Mesh;
  kitchen: THREE.Vector3;
  kitchenModule: Kitchen;
  cottageModule: SindhuCottageResult;
  mugs: THREE.Object3D[];
  sign: THREE.Object3D;
  townBoard: THREE.Object3D;
  cottageDoor: Door;
  tree: HeroTree;
  spawn: THREE.Vector3;
  debug: THREE.Group;
  debugPlayer: THREE.Mesh;
  landmarks: HouseLandmark[];
  defaultFog: THREE.Fog;
  getWarmth(): number;
  setWarmth(value: number, options?: { origin?: THREE.Vector3; duration?: number }): void;
  setDull(active: boolean): void;
  startExposureRing(playerPos: THREE.Vector3): void;
  resetTownsfolkFromExposure(): void;
  getSindhuState(): SindhuState;
  setSindhuExpression(role: SindhuExpressionRole | null): void;
  startSindhuWalkToKitchen(instant?: boolean): void;
  showSindhuCollapsed(): void;
  startSindhuFade(duration?: number): void;
  resetSindhu(): void;
  setArthurCabinHome(lit: boolean): void;
  setRashiaStoveLit(lit: boolean): void;
  setActiveZone(zone: 'outdoor' | 'cottage' | 'rashia'): void;
  resetMarketScene(): void;
  update(dt: number, playerPosition: THREE.Vector3): void;
}

interface TwinkleBulb {
  position: THREE.Vector3;
  phase: number;
  baseScale: number;
}

/** Victorian wrought-iron streetlamp with glass housing, warm yellow glow core, halo sprite, and optional PointLight. */
function addLamp(
  scene: THREE.Scene,
  solids: SolidRegistry,
  x: number,
  z: number,
  scale = 1,
  withPointLight = true,
  warmLights?: Array<{ light: THREE.PointLight; base: number }>
) {
  const lampGroup = new THREE.Group();
  lampGroup.position.set(x, 0, z);
  scene.add(lampGroup);

  const iron = material(0x1f2835, 0, 0.42, 0.78);
  const lanternGlass = material(0xffe485, 2.5, 0.16, 0.05);

  const pedestal = new THREE.Mesh(new THREE.CylinderGeometry(0.16 * scale, 0.22 * scale, 0.42 * scale, 12), iron);
  pedestal.position.set(0, 0.21 * scale, 0);
  pedestal.castShadow = true;
  lampGroup.add(pedestal);

  const post = new THREE.Mesh(new THREE.CylinderGeometry(0.068 * scale, 0.105 * scale, 3.35 * scale, 12), iron);
  post.position.set(0, 1.85 * scale, 0);
  post.castShadow = true;
  lampGroup.add(post);
  solids.addCircle(new THREE.Vector3(x, 1.6 * scale, z), 0.16 * scale, 3.4 * scale);

  // Decorative collar & crossbar
  const collar = new THREE.Mesh(new THREE.TorusGeometry(0.11 * scale, 0.03 * scale, 8, 14), iron);
  collar.rotation.x = Math.PI / 2;
  collar.position.set(0, 3.18 * scale, 0);
  lampGroup.add(collar);

  const crossbar = new THREE.Mesh(new THREE.BoxGeometry(0.62 * scale, 0.06 * scale, 0.06 * scale), iron);
  crossbar.position.set(0, 3.12 * scale, 0);
  lampGroup.add(crossbar);

  // Festive red-accented wreath hung neatly on alternating Victorian lamp posts!
  const lampSeed = Math.abs(Math.round(x * 3 + z * 5));
  if (lampSeed % 2 === 0) {
    scene.add(
      createWreath({
        position: [x, 2.74 * scale, z - 0.14 * scale],
        scale: 0.48 * scale,
        style: pickWreathStyle(lampSeed),
        seed: lampSeed + 31,
        frontPlusZ: false
      })
    );
  }

  // Lantern housing
  const basePlate = new THREE.Mesh(new THREE.CylinderGeometry(0.22 * scale, 0.12 * scale, 0.1 * scale, 8), iron);
  basePlate.position.set(0, 3.45 * scale, 0);
  lampGroup.add(basePlate);

  const glass = new THREE.Mesh(new THREE.CylinderGeometry(0.2 * scale, 0.15 * scale, 0.38 * scale, 8), lanternGlass);
  glass.position.set(0, 3.68 * scale, 0);
  lampGroup.add(glass);

  const roof = new THREE.Mesh(new THREE.ConeGeometry(0.32 * scale, 0.24 * scale, 8), iron);
  roof.position.set(0, 3.98 * scale, 0);
  lampGroup.add(roof);

  const finial = new THREE.Mesh(new THREE.SphereGeometry(0.055 * scale, 10, 8), iron);
  finial.position.set(0, 4.13 * scale, 0);
  lampGroup.add(finial);

  // Small pine & ribbon collar on each streetlamp
  const wreath = new THREE.Mesh(new THREE.TorusGeometry(0.14 * scale, 0.05 * scale, 8, 14), material(0x1f623c));
  wreath.rotation.x = Math.PI / 2;
  wreath.position.set(0, 2.95 * scale, 0);
  lampGroup.add(wreath);

  mergeStaticGroupMeshes(lampGroup);

  addGlowHalo(scene, x, 3.68 * scale, z, 3.2 * scale, 0.78);

  if (withPointLight) {
    const light = new THREE.PointLight(0xffcb61, 3.4, 15 * scale, 1.5);
    light.position.set(x, 3.55 * scale, z);
    scene.add(light);
    warmLights?.push({ light, base: 3.4 });
  }
}

/** Higher-detail snow-dusted evergreen pine tree. */
function addPineTree(scene: THREE.Scene, solids: SolidRegistry, x: number, z: number, scale = 1) {
  const treeGroup = new THREE.Group();
  treeGroup.position.set(x, 0, z);
  scene.add(treeGroup);

  const wood = getWoodMaps(1, 2);
  const pine = getPineMaps(2, 2);
  const snow = getSnowMaps(2, 2);

  const trunkHeight = 2.0 * scale;
  const trunkRadius = 0.26 * scale;
  const trunk = new THREE.Mesh(
    new THREE.CylinderGeometry(trunkRadius * 0.72, trunkRadius * 1.1, trunkHeight, 12),
    new THREE.MeshStandardMaterial({ color: 0x5d3d26, map: wood.map, bumpMap: wood.bumpMap, bumpScale: 0.04, roughness: 0.9 })
  );
  trunk.position.set(0, trunkHeight / 2, 0);
  trunk.castShadow = true;
  trunk.receiveShadow = true;
  treeGroup.add(trunk);
  solids.addCircle(new THREE.Vector3(x, trunkHeight / 2, z), trunkRadius + 0.14, trunkHeight + 1.8 * scale);

  const seed = Math.abs(Math.round(x * 37 + z * 19));
  const pineColors = [0x1a533c, 0x226348, 0x297152];
  const pineMats = pineColors.map(
    color =>
      new THREE.MeshStandardMaterial({
        color,
        map: pine.map,
        bumpMap: pine.bumpMap,
        bumpScale: 0.05,
        roughness: 0.85
      })
  );
  const snowMat = new THREE.MeshStandardMaterial({ color: 0xf1f6fb, map: snow.map, roughness: 0.78 });

  for (let i = 0; i < 4; i++) {
    const tierScale = [1.08, 0.86, 0.64, 0.42][i] * scale;
    const tierY = [1.55, 2.45, 3.25, 3.95][i] * scale;
    const bough = new THREE.Mesh(pineTierGeometry, pineMats[(seed + i) % 3]);
    bough.position.set(0, tierY, 0);
    bough.scale.setScalar(tierScale);
    bough.rotation.y = seed * 0.07 + i * 0.55;
    bough.castShadow = true;
    bough.receiveShadow = true;
    treeGroup.add(bough);

    const snowRing = new THREE.Mesh(pineSnowRingGeometry, snowMat);
    snowRing.position.set(0, tierY - 0.5 * tierScale, 0);
    snowRing.scale.setScalar(tierScale);
    snowRing.rotation.x = Math.PI / 2;
    treeGroup.add(snowRing);
  }
  mergeStaticGroupMeshes(treeGroup);
}

/** Builds a detailed festive archway with garlands, yellow lights, hanging lanterns, and wooden sign. */
function addFestiveArch(
  scene: THREE.Scene,
  solids: SolidRegistry,
  z: number,
  halfSpan: number,
  height: number,
  title: string,
  subtitle: string | undefined,
  bulbCollector: TwinkleBulb[],
  warmLights: Array<{ light: THREE.PointLight; base: number }>
) {
  const wood = getWoodMaps(1, 3);
  const timberMat = new THREE.MeshStandardMaterial({
    color: 0x623e27,
    map: wood.map,
    bumpMap: wood.bumpMap,
    bumpScale: 0.04,
    roughness: 0.8
  });
  const snowMat = new THREE.MeshStandardMaterial({ color: 0xf2f7fc, map: getSnowMaps(2, 2).map, roughness: 0.78 });
  const pineMat = new THREE.MeshStandardMaterial({ color: 0x205d3a, map: getPineMaps(2, 2).map, roughness: 0.84 });
  const redMat = material(0xc42e2e, 0, 0.55);

  for (const sx of [-halfSpan, halfSpan]) {
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.3, height, 14), timberMat);
    post.position.set(sx, height / 2, z);
    post.castShadow = true;
    post.receiveShadow = true;
    scene.add(post);
    solids.addCircle(post.position, 0.34, height);

    // Stone base plinth
    const plinth = new THREE.Mesh(
      new THREE.BoxGeometry(0.75, 0.55, 0.75),
      new THREE.MeshStandardMaterial({ color: 0x858a90, map: getStoneWallMaps(1, 1).map, roughness: 0.88 })
    );
    plinth.position.set(sx, 0.275, z);
    plinth.castShadow = true;
    scene.add(plinth);

    // Diagonal brace
    const brace = new THREE.Mesh(new THREE.BoxGeometry(0.16, 1.35, 0.16), timberMat);
    brace.position.set(sx - Math.sign(sx) * 0.45, height - 0.65, z);
    brace.rotation.z = Math.sign(sx) * -0.78;
    scene.add(brace);

    // Hanging warm lantern inside arch posts
    const lx = sx - Math.sign(sx) * 0.55;
    const ly = height - 0.85;
    const lanternGlass = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.12, 0.3, 10), material(0xffe485, 2.6, 0.16));
    lanternGlass.position.set(lx, ly, z);
    scene.add(lanternGlass);
    const lanternCap = new THREE.Mesh(new THREE.ConeGeometry(0.24, 0.18, 10), material(0x1f2733, 0, 0.4, 0.8));
    lanternCap.position.set(lx, ly + 0.2, z);
    scene.add(lanternCap);
    addGlowHalo(scene, lx, ly, z, 2.4, 0.78);
  }

  // Crossbeam & pitched snow cap
  const beamW = halfSpan * 2 + 1.1;
  box(scene, solids, [0, height, z], [beamW, 0.42, 0.48], 0x623e27, true, 0, 0, timberMat);
  box(scene, solids, [0, height + 0.28, z], [beamW + 0.16, 0.16, 0.58], 0xf2f7fc, false, 0, 0, snowMat);

  // Evergreen garland & warm yellow fairy lights draped across the beam
  const count = Math.round(halfSpan * 3.4);
  for (let i = 0; i <= count; i++) {
    const t = i / count;
    const gx = THREE.MathUtils.lerp(-halfSpan + 0.2, halfSpan - 0.2, t);
    const sag = Math.sin(t * Math.PI * 2) * 0.14;
    const gy = height - 0.26 - Math.abs(sag);
    const tuft = new THREE.Mesh(new THREE.SphereGeometry(0.22, 10, 8), pineMat);
    tuft.position.set(gx, gy, z + 0.24);
    tuft.scale.set(1.15, 0.78, 0.78);
    scene.add(tuft);
    const tuftBack = tuft.clone();
    tuftBack.position.z = z - 0.24;
    scene.add(tuftBack);

    bulbCollector.push({ position: new THREE.Vector3(gx, gy - 0.1, z + 0.32), phase: i * 0.65, baseScale: 1.05 });
    bulbCollector.push({ position: new THREE.Vector3(gx, gy - 0.1, z - 0.32), phase: i * 0.65 + 1.2, baseScale: 1.05 });

    if (i % 4 === 2) {
      const bow = new THREE.Mesh(new THREE.SphereGeometry(0.11, 10, 8), redMat);
      bow.position.set(gx, gy, z + 0.36);
      scene.add(bow);
    }
  }

  const sign = createSignMesh(title, subtitle, Math.min(4.6, halfSpan * 1.1), 1.05);
  sign.position.set(0, height - 0.92, z);
  scene.add(sign);

  // Upgraded signature red-bow evergreen wreaths on both arch posts & above the center sign!
  const archSeed = Math.abs(Math.round(z * 7));
  scene.add(
    createWreath({
      position: [0, height + 0.02, z - 0.32],
      scale: 0.92,
      style: pickWreathStyle(archSeed),
      seed: archSeed + 11,
      frontPlusZ: false
    })
  );
  for (const side of [-1, 1]) {
    scene.add(
      createWreath({
        position: [side * halfSpan, 2.35, z - 0.3],
        scale: 0.62,
        style: pickWreathStyle(archSeed + (side > 0 ? 1 : 2)),
        seed: archSeed + (side > 0 ? 41 : 47),
        frontPlusZ: false
      })
    );
  }

  const archGlow = new THREE.PointLight(0xffcb62, 3.0, 14, 1.5);
  archGlow.position.set(0, height - 0.4, z);
  scene.add(archGlow);
  warmLights.push({ light: archGlow, base: 3.0 });

  return sign;
}

/** Adds a catenary festoon strand of warm yellow lights between two 3D points. */
function addFestoonStrand(
  scene: THREE.Scene,
  start: THREE.Vector3,
  end: THREE.Vector3,
  sag: number,
  bulbSpacing: number,
  bulbCollector: TwinkleBulb[]
) {
  const dist = start.distanceTo(end);
  const segments = Math.max(8, Math.round(dist / 0.8));
  const points: THREE.Vector3[] = [];
  for (let i = 0; i <= segments; i++) {
    const t = i / segments;
    const p = start.clone().lerp(end, t);
    p.y -= Math.sin(t * Math.PI) * sag;
    points.push(p);
  }
  const wire = new THREE.Line(
    new THREE.BufferGeometry().setFromPoints(points),
    new THREE.LineBasicMaterial({ color: 0x1a222c })
  );
  scene.add(wire);

  const bulbCount = Math.max(3, Math.floor(dist / bulbSpacing));
  for (let i = 1; i < bulbCount; i++) {
    const t = i / bulbCount;
    const p = start.clone().lerp(end, t);
    p.y -= Math.sin(t * Math.PI) * sag + 0.08;
    bulbCollector.push({ position: p, phase: i * 0.72 + start.z * 0.15, baseScale: 1.0 });
    if (i % 3 === 1) {
      addGlowHalo(scene, p.x, p.y, p.z, 0.9, 0.38);
    }
  }
}

/** Builds the towering ~11.8m Giant Centerpiece Christmas Tree in the center of the Marketplace! */
function buildGiantMarketTree(
  scene: THREE.Scene,
  solids: SolidRegistry,
  cx: number,
  cz: number,
  bulbCollector: TwinkleBulb[],
  warmLights: Array<{ light: THREE.PointLight; base: number }>
) {
  const treeGroup = new THREE.Group();
  treeGroup.position.set(cx, 0, cz);
  scene.add(treeGroup);

  const stoneMaps = getStoneWallMaps(4, 1);
  const woodMaps = getWoodMaps(2, 2);
  const pineMaps = getPineMaps(4, 3);
  const snowMaps = getSnowMaps(3, 3);

  // Octagonal stone & timber planter base with snow rim (solid collider)
  const planterStone = new THREE.Mesh(
    new THREE.CylinderGeometry(2.2, 2.38, 0.88, 8),
    new THREE.MeshStandardMaterial({ color: 0x868c92, map: stoneMaps.map, bumpMap: stoneMaps.bumpMap, bumpScale: 0.05, roughness: 0.88 })
  );
  planterStone.position.y = 0.44;
  planterStone.castShadow = true;
  planterStone.receiveShadow = true;
  treeGroup.add(planterStone);
  solids.addCircle(new THREE.Vector3(cx, 1.5, cz), 2.42, 4.5);

  const planterRim = new THREE.Mesh(
    new THREE.CylinderGeometry(2.38, 2.32, 0.18, 8),
    new THREE.MeshStandardMaterial({ color: 0x6b452d, map: woodMaps.map, roughness: 0.75 })
  );
  planterRim.position.y = 0.92;
  planterRim.castShadow = true;
  treeGroup.add(planterRim);

  const planterSnow = new THREE.Mesh(
    new THREE.TorusGeometry(2.26, 0.09, 10, 24),
    new THREE.MeshStandardMaterial({ color: 0xf4f8fc, map: snowMaps.map, roughness: 0.76 })
  );
  planterSnow.rotation.x = Math.PI / 2;
  planterSnow.position.y = 1.03;
  treeGroup.add(planterSnow);

  // 8 festive golden lantern bollards ringing the tree planter
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2 + Math.PI / 8;
    const bx = Math.cos(a) * 2.36;
    const bz = Math.sin(a) * 2.36;
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.08, 0.65, 10), material(0x232c38, 0, 0.45, 0.75));
    post.position.set(bx, 1.25, bz);
    treeGroup.add(post);
    const globe = new THREE.Mesh(new THREE.SphereGeometry(0.11, 12, 10), material(0xffe68d, 2.6, 0.15));
    globe.position.set(bx, 1.62, bz);
    treeGroup.add(globe);
    addGlowHalo(treeGroup, bx, 1.62, bz, 1.35, 0.62);
  }

  // Thick textured trunk
  const trunk = new THREE.Mesh(
    new THREE.CylinderGeometry(0.4, 0.65, 2.8, 16),
    new THREE.MeshStandardMaterial({ color: 0x563621, map: woodMaps.map, bumpMap: woodMaps.bumpMap, bumpScale: 0.05, roughness: 0.92 })
  );
  trunk.position.y = 1.9;
  trunk.castShadow = true;
  treeGroup.add(trunk);

  // 10 lush evergreen bough tiers rising up to y = 11.4m
  const tiers = 10;
  const greens = [0x174d35, 0x1e5c40, 0x266b4a];
  const goldGarlandMat = new THREE.MeshStandardMaterial({ color: 0xf6cf6b, roughness: 0.25, metalness: 0.75, emissive: 0x6b4a10, emissiveIntensity: 0.25 });
  const snowMat = new THREE.MeshStandardMaterial({ color: 0xf1f6fb, map: snowMaps.map, roughness: 0.76 });

  for (let i = 0; i < tiers; i++) {
    const t = i / (tiers - 1);
    const radius = THREE.MathUtils.lerp(3.65, 0.58, t);
    const height = THREE.MathUtils.lerp(2.25, 1.35, t);
    const y = 2.05 + i * 0.96;

    const cone = new THREE.Mesh(
      new THREE.ConeGeometry(radius, height, 22, 2),
      new THREE.MeshStandardMaterial({
        color: greens[i % greens.length],
        map: pineMaps.map,
        bumpMap: pineMaps.bumpMap,
        bumpScale: 0.06,
        roughness: 0.84
      })
    );
    cone.position.y = y;
    cone.rotation.y = i * 0.45;
    cone.castShadow = true;
    cone.receiveShadow = true;
    treeGroup.add(cone);

    // Subtle snow frosting ring on lower rim of each bough
    const snowEdge = new THREE.Mesh(new THREE.TorusGeometry(radius * 0.88, 0.075 * (1 - t * 0.45), 8, 24), snowMat);
    snowEdge.rotation.x = Math.PI / 2;
    snowEdge.position.y = y - height * 0.36;
    treeGroup.add(snowEdge);

    // Golden garland ribbon draping every tier
    if (i < tiers - 1) {
      const garland = new THREE.Mesh(new THREE.TorusGeometry(radius * 0.8, 0.048, 8, 28), goldGarlandMat);
      garland.rotation.x = Math.PI / 2;
      garland.position.y = y - height * 0.16;
      treeGroup.add(garland);
    }
  }

  // 180 spiraling warm-yellow Christmas lights all the way up the Giant Tree!
  const treeLights = 180;
  for (let i = 0; i < treeLights; i++) {
    const t = i / treeLights;
    const angle = t * Math.PI * 2 * 9.5;
    const y = 1.5 + t * 9.55;
    const r = THREE.MathUtils.lerp(3.52, 0.36, t);
    const pos = new THREE.Vector3(cx + Math.cos(angle) * r, y, cz + Math.sin(angle) * r);
    bulbCollector.push({ position: pos, phase: i * 0.45, baseScale: 1.35 });
    if (i % 10 === 0) {
      addGlowHalo(scene, pos.x, pos.y, pos.z, 1.5, 0.42);
    }
  }

  // 96 glossy metallic ornaments distributed around the giant tree
  const ornamentGeo = new THREE.SphereGeometry(0.17, 14, 12);
  const ornamentPalette = [0xd43135, 0xf7c948, 0xf4f0e4, 0x2c6ca8, 0xe89432];
  const ornamentMats = ornamentPalette.map(
    color => new THREE.MeshStandardMaterial({ color, roughness: 0.16, metalness: 0.82 })
  );
  for (let i = 0; i < 96; i++) {
    const t = (i + 0.5) / 96;
    const angle = i * 2.39996; // golden angle
    const y = 1.75 + t * 8.6;
    const r = THREE.MathUtils.lerp(3.38, 0.55, t);
    const orb = new THREE.Mesh(ornamentGeo, ornamentMats[i % ornamentMats.length]);
    orb.position.set(Math.cos(angle) * r, y, Math.sin(angle) * r);
    orb.scale.setScalar(THREE.MathUtils.lerp(1.15, 0.72, t));
    treeGroup.add(orb);
  }

  // Towering Radiant 3D Christmas Star on top!
  const giantStar = createStar(3.6);
  giantStar.position.set(0, 11.75, 0);
  treeGroup.add(giantStar);
  addGlowHalo(treeGroup, 0, 11.75, 0, 6.2, 0.88);

  // Abundant pile of wrapped presents with bows around the planter base
  const giftPalette = [0xc93030, 0x2a6e4b, 0xd8a33a, 0x345e96, 0x8a3a6b, 0xe8d9b5];
  const ribbonMat = new THREE.MeshStandardMaterial({ color: 0xf7d56e, roughness: 0.28, metalness: 0.65 });
  for (let i = 0; i < 18; i++) {
    const angle = (i / 18) * Math.PI * 2 + (i % 3) * 0.08;
    const dist = 2.65 + (i % 3) * 0.36;
    const gw = 0.52 + (i % 3) * 0.16;
    const gh = 0.42 + (i % 4) * 0.12;
    const gd = 0.48 + ((i + 1) % 3) * 0.14;
    const gift = new THREE.Group();
    const gBox = new THREE.Mesh(
      new THREE.BoxGeometry(gw, gh, gd),
      new THREE.MeshStandardMaterial({ color: giftPalette[i % giftPalette.length], roughness: 0.48 })
    );
    gBox.castShadow = true;
    gBox.receiveShadow = true;
    gift.add(gBox);
    gift.add(new THREE.Mesh(new THREE.BoxGeometry(gw + 0.03, gh + 0.03, 0.08), ribbonMat));
    gift.add(new THREE.Mesh(new THREE.BoxGeometry(0.08, gh + 0.03, gd + 0.03), ribbonMat));
    const bow = new THREE.Mesh(new THREE.TorusGeometry(0.09, 0.03, 8, 12), ribbonMat);
    bow.position.y = gh / 2 + 0.05;
    gift.add(bow);
    gift.position.set(Math.cos(angle) * dist, gh / 2, Math.sin(angle) * dist);
    gift.rotation.y = angle + i * 0.4;
    treeGroup.add(gift);
  }

  // Warm golden plaza lights radiating from the Giant Tree
  const treeTopLight = new THREE.PointLight(0xffd76b, 6.5, 36, 1.35);
  treeTopLight.position.set(cx, 11.4, cz);
  scene.add(treeTopLight);
  warmLights.push({ light: treeTopLight, base: 6.5 });

  const treeMidLight = new THREE.PointLight(0xffc95e, 5.2, 26, 1.4);
  treeMidLight.position.set(cx, 4.5, cz);
  scene.add(treeMidLight);
  warmLights.push({ light: treeMidLight, base: 5.2 });

  // Batch static Giant Marketplace Tree tiers, ornaments & gift boxes (keep giantStar spinning!)
  mergeStaticGroupMeshes(treeGroup, new Set<THREE.Object3D>([giantStar]));

  return giantStar;
}

/** Builds a fully decorated wooden Christmas Market chalet stall with themed goods, canopy, garland & lights. */
function addMarketStall(
  scene: THREE.Scene,
  solids: SolidRegistry,
  x: number,
  z: number,
  rotationY: number,
  theme: 'cocoa' | 'bakery' | 'gifts' | 'wreaths',
  stripeA: string,
  stripeB: string,
  title: string,
  bulbCollector: TwinkleBulb[]
) {
  const stall = new THREE.Group();
  stall.position.set(x, 0, z);
  stall.rotation.y = rotationY;
  scene.add(stall);

  const woodMaps = getWoodMaps(2, 2);
  const woodMat = new THREE.MeshStandardMaterial({ color: 0x73492c, map: woodMaps.map, bumpMap: woodMaps.bumpMap, bumpScale: 0.04, roughness: 0.8 });
  const darkWoodMat = new THREE.MeshStandardMaterial({ color: 0x4d2e1b, map: woodMaps.map, roughness: 0.82 });
  const snowMat = new THREE.MeshStandardMaterial({ color: 0xf2f7fc, map: getSnowMaps(2, 2).map, roughness: 0.78 });
  const pineMat = new THREE.MeshStandardMaterial({ color: 0x205d3a, map: getPineMaps(2, 2).map, roughness: 0.85 });

  // Solid front counter & base skirt
  const counterBase = new THREE.Mesh(new THREE.BoxGeometry(3.4, 0.96, 1.55), woodMat);
  counterBase.position.set(0, 0.48, 0);
  counterBase.castShadow = true;
  counterBase.receiveShadow = true;
  stall.add(counterBase);
  solids.addBox(new THREE.Vector3(x, 0.65, z), new THREE.Vector3(3.5, 1.3, 1.75), rotationY);

  const counterTop = new THREE.Mesh(new THREE.BoxGeometry(3.62, 0.14, 1.82), darkWoodMat);
  counterTop.position.set(0, 1.0, 0);
  counterTop.castShadow = true;
  counterTop.receiveShadow = true;
  stall.add(counterTop);

  // Wooden backboard wall & display shelf
  const backWall = new THREE.Mesh(new THREE.BoxGeometry(3.4, 1.65, 0.14), woodMat);
  backWall.position.set(0, 1.68, 0.78);
  backWall.castShadow = true;
  stall.add(backWall);

  const backShelf = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.1, 0.42), darkWoodMat);
  backShelf.position.set(0, 1.72, 0.52);
  stall.add(backShelf);

  // 4 corner timber posts
  for (const px of [-1.58, 1.58]) {
    for (const pz of [-0.74, 0.74]) {
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.16, 2.65, 0.16), darkWoodMat);
      post.position.set(px, 1.325, pz);
      post.castShadow = true;
      stall.add(post);
    }
  }

  // Striped festive pitched canopy + snow cap (sloping gently downward toward customer side -Z)
  const awningTex = getStripedAwningTexture(stripeA, stripeB);
  const canopyMat = new THREE.MeshStandardMaterial({ map: awningTex, roughness: 0.72, emissive: 0x3b2c1a, emissiveIntensity: 0 });
  marketCanopyMats.push(canopyMat);
  const canopy = new THREE.Mesh(new THREE.BoxGeometry(3.95, 0.18, 2.48), canopyMat);
  canopy.position.set(0, 2.68, -0.04);
  canopy.rotation.x = -0.16;
  canopy.castShadow = true;
  canopy.receiveShadow = true;
  stall.add(canopy);

  const canopySnow = new THREE.Mesh(new THREE.BoxGeometry(3.98, 0.1, 2.4), snowMat);
  canopySnow.position.set(0, 2.82, -0.04);
  canopySnow.rotation.x = -0.16;
  stall.add(canopySnow);

  // Painted wooden stall signboard
  const sign = createSignMesh(title, undefined, 2.35, 0.56);
  sign.position.set(0, 2.95, -1.06);
  stall.add(sign);

  // Evergreen garland & warm yellow fairy lights along the front eave
  for (let i = -5; i <= 5; i++) {
    const gx = (i / 5) * 1.75;
    const puff = new THREE.Mesh(new THREE.SphereGeometry(0.16, 10, 8), pineMat);
    puff.position.set(gx, 2.44, -1.12);
    puff.scale.set(1.2, 0.8, 0.8);
    stall.add(puff);

    const worldBulb = new THREE.Vector3(gx, 2.32, -1.2).applyAxisAngle(new THREE.Vector3(0, 1, 0), rotationY).add(new THREE.Vector3(x, 0, z));
    bulbCollector.push({ position: worldBulb, phase: i * 0.7 + x, baseScale: 0.95 });
  }

  // Warm hanging stall lantern under the canopy
  const lantern = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.09, 0.24, 10), material(0xffe58c, 2.5, 0.18));
  lantern.position.set(0, 2.26, -0.45);
  stall.add(lantern);
  addGlowHalo(stall, 0, 2.26, -0.45, 2.1, 0.72);

  // Themed merchandise on the counter & back shelf
  if (theme === 'cocoa') {
    // Copper kettle
    const kettle = new THREE.Mesh(new THREE.SphereGeometry(0.28, 16, 12), material(0xb96c3b, 0, 0.25, 0.75));
    kettle.position.set(-0.95, 1.32, -0.1);
    kettle.scale.set(1, 0.82, 1);
    stall.add(kettle);
    // Ceramic mugs of cocoa
    for (let i = 0; i < 4; i++) {
      const mug = createMug();
      mug.position.set(-0.15 + i * 0.34, 1.17, -0.35 + (i % 2) * 0.24);
      stall.add(mug);
    }
    // Marshmallow & spice jars on shelf
    for (let i = 0; i < 4; i++) {
      const jar = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 0.28, 12), material(i % 2 ? 0xf7eee0 : 0xa15830, 0, 0.3));
      jar.position.set(-1.0 + i * 0.65, 1.9, 0.52);
      stall.add(jar);
    }
  } else if (theme === 'bakery') {
    for (let i = 0; i < 5; i++) {
      const loaf = new THREE.Mesh(new THREE.SphereGeometry(0.22, 14, 10), material(0xc98438, 0, 0.75));
      loaf.position.set(-1.15 + i * 0.56, 1.18, -0.2);
      loaf.scale.set(1.15, 0.58, 0.75);
      stall.add(loaf);
    }
    for (let i = 0; i < 3; i++) {
      const pie = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.22, 0.12, 16), material(0xb56d32, 0, 0.7));
      pie.position.set(-0.8 + i * 0.8, 1.84, 0.52);
      stall.add(pie);
    }
  } else if (theme === 'gifts') {
    const colors = [0xc93232, 0x2d704d, 0x3b679e, 0xd8a33a];
    for (let i = 0; i < 6; i++) {
      const gift = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.34, 0.34), material(colors[i % colors.length], 0, 0.48));
      gift.position.set(-1.1 + (i % 3) * 0.95, 1.24 + Math.floor(i / 3) * 0.36, -0.15 + (i % 2) * 0.2);
      gift.rotation.y = i * 0.35;
      stall.add(gift);
    }
  } else {
    // WREATHS stall stock: display all 6 rich red-accented wreath variants + glowing beeswax candles!
    for (let i = 0; i < 6; i++) {
      const row = Math.floor(i / 3);
      const col = (i % 3) - 1;
      stall.add(
        createWreath({
          position: [col * 0.96, row === 0 ? 2.15 : 1.48, row === 0 ? 0.66 : 0.62],
          scale: row === 0 ? 0.88 : 0.64,
          style: pickWreathStyle(i),
          seed: 500 + i * 17,
          frontPlusZ: false
        })
      );
    }
    for (let i = 0; i < 6; i++) {
      const ch = 0.22 + (i % 3) * 0.12;
      const candle = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.065, ch, 12), material(0xf7ecd2, 0, 0.5));
      candle.position.set(-1.1 + i * 0.44, 1.07 + ch / 2, -0.22);
      stall.add(candle);
      const flame = new THREE.Mesh(new THREE.SphereGeometry(0.04, 8, 8), material(0xffe074, 2.8, 0.15));
      flame.position.set(-1.1 + i * 0.44, 1.07 + ch + 0.05, -0.22);
      stall.add(flame);
    }
  }

  // Cheerful side-post wreath on EVERY market stall (seeded so neighboring stalls vary!)
  const stallSeed = Math.abs(Math.round(x * 5 + z * 3));
  stall.add(
    createWreath({
      position: [-1.58, 2.18, -0.84],
      scale: 0.52,
      style: pickWreathStyle(stallSeed),
      seed: stallSeed + 83,
      frontPlusZ: false
    })
  );

  // Batch all static stall timber, roof, snow, goods & merchandise by material (wreaths auto-excluded via noStaticBatch)
  mergeStaticGroupMeshes(stall);
}

/** Cozy iron brazier / fire pit with glowing embers for the winter market. */
function addBrazier(
  scene: THREE.Scene,
  solids: SolidRegistry,
  x: number,
  z: number,
  flames: THREE.Mesh[],
  warmLights?: Array<{ light: THREE.PointLight; base: number }>,
  withLight = false
) {
  const iron = material(0x232933, 0, 0.48, 0.78);
  const stand = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.38, 0.72, 12), iron);
  stand.position.set(x, 0.36, z);
  stand.castShadow = true;
  scene.add(stand);
  solids.addCircle(new THREE.Vector3(x, 0.6, z), 0.52, 1.2);

  const bowl = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.28, 0.32, 14), iron);
  bowl.position.set(x, 0.82, z);
  bowl.castShadow = true;
  scene.add(bowl);

  const embers = new THREE.Mesh(new THREE.SphereGeometry(0.36, 12, 10), material(0xff8e36, 2.2, 0.4));
  embers.position.set(x, 0.94, z);
  embers.scale.set(1, 0.36, 1);
  scene.add(embers);

  const flame = new THREE.Mesh(new THREE.ConeGeometry(0.22, 0.55, 10), material(0xffcc52, 2.8, 0.2));
  flame.position.set(x, 1.18, z);
  scene.add(flame);
  flames.push(flame);

  addGlowHalo(scene, x, 1.15, z, 2.6, 0.68);

  if (withLight && warmLights) {
    const fireLight = new THREE.PointLight(0xffa742, 3.2, 13, 1.5);
    fireLight.position.set(x, 1.4, z);
    scene.add(fireLight);
    warmLights.push({ light: fireLight, base: 3.2 });
  }
}

/** Upgraded stone wishing well with wooden posts, snowy shingle roof & hanging bucket. */
function addWishingWell(scene: THREE.Scene, solids: SolidRegistry, x: number, z: number) {
  const stoneMaps = getStoneWallMaps(3, 1);
  const woodMaps = getWoodMaps(1, 2);
  const shingleMaps = getShingleMaps(2, 2);
  const snowMaps = getSnowMaps(2, 2);

  const wellBase = new THREE.Mesh(
    new THREE.CylinderGeometry(1.32, 1.44, 1.05, 18),
    new THREE.MeshStandardMaterial({ color: 0x868c94, map: stoneMaps.map, bumpMap: stoneMaps.bumpMap, bumpScale: 0.05, roughness: 0.88 })
  );
  wellBase.position.set(x, 0.525, z);
  wellBase.castShadow = true;
  wellBase.receiveShadow = true;
  scene.add(wellBase);
  solids.addCircle(wellBase.position, 1.5, 2.8);

  const wellWater = new THREE.Mesh(
    new THREE.CircleGeometry(1.12, 18),
    new THREE.MeshStandardMaterial({ color: 0x1e354d, roughness: 0.12, metalness: 0.35 })
  );
  wellWater.rotation.x = -Math.PI / 2;
  wellWater.position.set(x, 0.92, z);
  scene.add(wellWater);

  const woodMat = new THREE.MeshStandardMaterial({ color: 0x62402b, map: woodMaps.map, roughness: 0.8 });
  for (const sx of [-1.05, 1.05]) {
    const post = new THREE.Mesh(new THREE.BoxGeometry(0.16, 2.1, 0.16), woodMat);
    post.position.set(x + sx, 1.9, z);
    post.castShadow = true;
    scene.add(post);
  }
  const axle = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 2.2, 10), woodMat);
  axle.rotation.z = Math.PI / 2;
  axle.position.set(x, 2.1, z);
  scene.add(axle);

  const bucket = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.17, 0.34, 12), woodMat);
  bucket.position.set(x, 1.48, z);
  scene.add(bucket);

  // Pitched shingle roof + snow cap
  const shingleMat = new THREE.MeshStandardMaterial({ color: 0x703b31, map: shingleMaps.map, roughness: 0.82 });
  const snowMat = new THREE.MeshStandardMaterial({ color: 0xf3f7fc, map: snowMaps.map, roughness: 0.76 });
  for (const side of [-1, 1]) {
    const roof = new THREE.Mesh(new THREE.BoxGeometry(2.75, 0.14, 1.55), shingleMat);
    roof.position.set(x, 3.18, z + side * 0.52);
    roof.rotation.x = side * 0.55;
    roof.castShadow = true;
    scene.add(roof);
    const roofSnow = new THREE.Mesh(new THREE.BoxGeometry(2.8, 0.09, 1.52), snowMat);
    roofSnow.position.set(x, 3.28, z + side * 0.54);
    roofSnow.rotation.x = side * 0.55;
    scene.add(roofSnow);
  }
}

/** Wooden snow-dusted market bench. */
function addBench(scene: THREE.Scene, solids: SolidRegistry, x: number, z: number, rotationY: number) {
  const bench = new THREE.Group();
  bench.position.set(x, 0, z);
  bench.rotation.y = rotationY;
  scene.add(bench);

  const woodMat = new THREE.MeshStandardMaterial({ color: 0x6b452c, map: getWoodMaps(2, 1).map, roughness: 0.82 });
  const ironMat = material(0x232a34, 0, 0.45, 0.75);
  const snowMat = new THREE.MeshStandardMaterial({ color: 0xf2f7fc, map: getSnowMaps(1, 1).map, roughness: 0.78 });

  const seat = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.1, 0.58), woodMat);
  seat.position.set(0, 0.5, 0);
  seat.castShadow = true;
  bench.add(seat);
  const back = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.48, 0.08), woodMat);
  back.position.set(0, 0.84, 0.26);
  back.rotation.x = -0.15;
  back.castShadow = true;
  bench.add(back);
  const backSnow = new THREE.Mesh(new THREE.BoxGeometry(2.08, 0.07, 0.12), snowMat);
  backSnow.position.set(0, 1.08, 0.28);
  bench.add(backSnow);

  for (const lx of [-0.85, 0.85]) {
    const leg = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.5, 0.54), ironMat);
    leg.position.set(lx, 0.25, 0);
    bench.add(leg);
  }
  mergeStaticGroupMeshes(bench);
  solids.addBox(new THREE.Vector3(x, 0.55, z), new THREE.Vector3(2.15, 1.1, 0.7), rotationY);
}

/** High-res winter night sky dome, crisp stars, glowing full moon, and distant snow mountain silhouette ring. */
function addWinterSky(scene: THREE.Scene) {
  const radius = 155;
  const geometry = new THREE.SphereGeometry(radius, 40, 28);
  const positions = geometry.attributes.position;
  const colors = new Float32Array(positions.count * 3);
  const horizon = new THREE.Color(0x4b6582);
  const blueHour = new THREE.Color(0x1f3554);
  const zenith = new THREE.Color(0x0b1326);
  const color = new THREE.Color();
  for (let i = 0; i < positions.count; i++) {
    const elevation = positions.getY(i) / radius;
    const blend = THREE.MathUtils.clamp((elevation + 0.06) / 1.06, 0, 1);
    if (blend < 0.5) color.copy(horizon).lerp(blueHour, blend / 0.5);
    else color.copy(blueHour).lerp(zenith, (blend - 0.5) / 0.5);
    color.toArray(colors, i * 3);
  }
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  const dome = new THREE.Mesh(
    geometry,
    new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide, depthWrite: false, fog: false })
  );
  dome.position.set(0, 0, 32);
  dome.renderOrder = -3;
  scene.add(dome);

  // Twinkling stars
  let seed = 20261122;
  const random = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };
  const starCount = 280;
  const starPositions = new Float32Array(starCount * 3);
  for (let i = 0; i < starCount; i++) {
    const y = 18 + random() * 112;
    const horizontal = Math.sqrt(Math.max(0, 146 * 146 - y * y));
    const angle = random() * Math.PI * 2;
    starPositions[i * 3] = Math.sin(angle) * horizontal;
    starPositions[i * 3 + 1] = y;
    starPositions[i * 3 + 2] = 32 + Math.cos(angle) * horizontal;
  }
  const starsGeometry = new THREE.BufferGeometry();
  starsGeometry.setAttribute('position', new THREE.BufferAttribute(starPositions, 3));
  const stars = new THREE.Points(
    starsGeometry,
    new THREE.PointsMaterial({ color: 0xfff3d4, size: 2.0, sizeAttenuation: false, transparent: true, opacity: 0.85, fog: false })
  );
  stars.renderOrder = -2;
  scene.add(stars);

  // Glowing Winter Full Moon
  const moonPos = new THREE.Vector3(38, 62, 118);
  const moonMesh = new THREE.Mesh(
    new THREE.SphereGeometry(5.2, 24, 20),
    new THREE.MeshBasicMaterial({ color: 0xf6f9ff, fog: false })
  );
  moonMesh.position.copy(moonPos);
  scene.add(moonMesh);

  const moonHalo = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: getGlowHaloTexture('rgba(218,236,255,0.68)', 'rgba(154,196,248,0.22)'),
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      fog: false
    })
  );
  moonHalo.position.copy(moonPos);
  moonHalo.scale.set(34, 34, 1);
  scene.add(moonHalo);

  // Distant snow-capped mountain peaks ringing Paschia & Pinewhistle Wood (never overlapping interiors or the forest!)
  const [rx, , rz] = TOWN_LAYOUT.rashiaHouse.interiorOrigin;
  const mountainMat = new THREE.MeshStandardMaterial({ color: 0x3b4e68, roughness: 0.95 });
  const peakSnowMat = new THREE.MeshStandardMaterial({ color: 0xd9e6f4, roughness: 0.9 });
  for (let i = 0; i < 20; i++) {
    const angle = (i / 20) * Math.PI * 2;
    const dist = 128 + (i % 3) * 14;
    const h = 24 + (i % 4) * 9;
    const r = 18 + (i % 3) * 6;
    const mx = Math.cos(angle) * dist;
    const mz = 92 + Math.sin(angle) * (dist + 22);
    // Never allow a mountain cone to overlap Rashia's interior or Pinewhistle Wood playable loop!
    if (Math.hypot(mx - rx, mz - rz) < r + 16) continue;
    if (Math.abs(mx) < 68 && mz > 78 && mz < 216) continue;
    const peak = new THREE.Mesh(new THREE.ConeGeometry(r, h, 7), mountainMat);
    peak.position.set(mx, h / 2 - 2, mz);
    peak.rotation.y = i * 0.7;
    scene.add(peak);
    const cap = new THREE.Mesh(new THREE.ConeGeometry(r * 0.45, h * 0.42, 7), peakSnowMat);
    cap.position.set(mx, h * 0.79 - 2, mz);
    cap.rotation.y = i * 0.7;
    scene.add(cap);
  }
}

function createSnowfall(scene: THREE.Scene, count = 260) {
  type Flake = { x: number; y: number; z: number; fall: number; phase: number; size: number };
  let seed = 179;
  const random = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };
  const flakes: Flake[] = Array.from({ length: count }, () => ({
    x: (random() - 0.5) * 44,
    y: random() * 18,
    z: (random() - 0.5) * 44,
    fall: 0.65 + random() * 0.85,
    phase: random() * Math.PI * 2,
    size: 0.55 + random() * 0.8
  }));
  const mesh = new THREE.InstancedMesh(
    new THREE.SphereGeometry(0.045, 6, 5),
    new THREE.MeshBasicMaterial({ color: 0xf7faff, transparent: true, opacity: 0.8, depthWrite: false }),
    count
  );
  mesh.frustumCulled = false;
  scene.add(mesh);
  const matArr = mesh.instanceMatrix.array as Float32Array;
  // Initialize identity rotation/scale entries once so per-frame updates only write diagonal scale & translation!
  for (let i = 0; i < count; i++) {
    const o = i * 16;
    matArr[o] = 1; matArr[o + 1] = 0; matArr[o + 2] = 0; matArr[o + 3] = 0;
    matArr[o + 4] = 0; matArr[o + 5] = 1; matArr[o + 6] = 0; matArr[o + 7] = 0;
    matArr[o + 8] = 0; matArr[o + 9] = 0; matArr[o + 10] = 1; matArr[o + 11] = 0;
    matArr[o + 12] = 0; matArr[o + 13] = 0; matArr[o + 14] = 0; matArr[o + 15] = 1;
  }
  let age = 0;
  return (dt: number, center: THREE.Vector3, warmth: number) => {
    age += dt;
    const activeCount = Math.max(42, Math.round(THREE.MathUtils.lerp(48, count, warmth)));
    mesh.count = activeCount;
    const fallMul = dt * THREE.MathUtils.lerp(0.65, 1, warmth);
    const sizeMul = THREE.MathUtils.lerp(0.72, 1, warmth);
    for (let i = 0; i < activeCount; i++) {
      const o = i * 16;
      const flake = flakes[i];
      flake.y -= flake.fall * fallMul;
      if (flake.y < -0.5) {
        flake.y = 13 + random() * 7;
        flake.x = (random() - 0.5) * 44;
        flake.z = (random() - 0.5) * 44;
      }
      const sc = flake.size * sizeMul;
      matArr[o] = sc;
      matArr[o + 5] = sc;
      matArr[o + 10] = sc;
      matArr[o + 12] = center.x + flake.x + Math.sin(age * 0.7 + flake.phase) * 0.35;
      matArr[o + 13] = flake.y;
      matArr[o + 14] = center.z + flake.z + Math.cos(age * 0.55 + flake.phase) * 0.2;
    }
    mesh.instanceMatrix.needsUpdate = true;
  };
}

function addRoadsideStones(scene: THREE.Scene) {
  const count = 112;
  const stoneMaps = getStoneWallMaps(1, 1);
  const stones = new THREE.InstancedMesh(
    boxGeometry([1, 1, 1]),
    new THREE.MeshStandardMaterial({ color: 0x9aa4b0, map: stoneMaps.map, roughness: 0.86 }),
    count
  );
  stones.receiveShadow = true;
  const dummy = new THREE.Object3D();
  for (let i = 0; i < count; i++) {
    const side = i < count / 2 ? -1 : 1;
    const index = i % (count / 2);
    dummy.position.set(side * (3.85 + ((index % 3) - 1) * 0.04), 0.05, -0.5 + index * 0.96);
    dummy.rotation.set(0, ((index % 4) - 1.5) * 0.02, 0);
    dummy.scale.set(0.36, 0.1, 0.78);
    dummy.updateMatrix();
    stones.setMatrixAt(i, dummy.matrix);
  }
  scene.add(stones);
}

function addPathStones(scene: THREE.Scene, start: THREE.Vector3, end: THREE.Vector3, count: number) {
  const geometry = new THREE.CylinderGeometry(0.45, 0.54, 0.12, 12);
  const stoneMaps = getStoneWallMaps(1, 1);
  const stoneMaterial = new THREE.MeshStandardMaterial({ color: 0xb5b3aa, map: stoneMaps.map, roughness: 0.88 });
  for (let i = 0; i < count; i++) {
    const t = count <= 1 ? 0 : i / (count - 1);
    const mesh = new THREE.Mesh(geometry, stoneMaterial);
    mesh.position.lerpVectors(start, end, t);
    mesh.position.y = 0.06;
    mesh.rotation.y = (i % 3) * 0.45;
    mesh.scale.setScalar(0.82 + (i % 4) * 0.08);
    mesh.receiveShadow = true;
    scene.add(mesh);
  }
}

export const createWorld = (): World => {
  const scene = new THREE.Scene();
  const solids = new SolidRegistry();
  const defaultFog = new THREE.Fog(0x2d4360, 44, 140);
  scene.background = new THREE.Color(0x0d172c);
  scene.fog = defaultFog;

  // Higher-graphics lighting rig with soft moonlight shadows
  const hemi = new THREE.HemisphereLight(0xa9c9f5, 0x263248, 1.35);
  scene.add(hemi);

  const moon = new THREE.DirectionalLight(0xb2d2ff, 1.15);
  moon.position.set(28, 46, 18);
  moon.castShadow = true;
  moon.shadow.mapSize.set(1024, 1024);
  moon.shadow.camera.near = 10;
  moon.shadow.camera.far = 160;
  moon.shadow.camera.left = -65;
  moon.shadow.camera.right = 65;
  moon.shadow.camera.top = 75;
  moon.shadow.camera.bottom = -55;
  moon.shadow.bias = -0.0005;
  moon.target.position.set(0, 0, 34);
  scene.add(moon, moon.target);

  addWinterSky(scene);

  const warmLights: Array<{ light: THREE.PointLight; base: number }> = [];
  const festoonBulbs: TwinkleBulb[] = [];
  const allSmoke: Array<{ puffs: THREE.Mesh[]; origin: THREE.Vector3 }> = [];
  const flames: THREE.Mesh[] = [];

  // Textured snow ground & cobblestone main street
  const snowMaps = getSnowMaps(28, 28);
  const groundMat = new THREE.MeshStandardMaterial({
    color: 0xeaf2fa,
    map: snowMaps.map,
    bumpMap: snowMaps.bumpMap,
    bumpScale: 0.04,
    roughness: 0.85,
    metalness: 0.02
  });
  box(scene, solids, [0, -0.2, 32], [124, 0.4, 124], 0xeaf2fa, false, 0, 0, groundMat, false);

  const roadCobble = getCobbleMaps(4, 28, 0.18);
  const roadMat = new THREE.MeshStandardMaterial({
    color: 0xbac5d2,
    map: roadCobble.map,
    bumpMap: roadCobble.bumpMap,
    bumpScale: 0.06,
    roughness: 0.82
  });
  box(scene, solids, [0, 0.005, 25.5], [TOWN_LAYOUT.road.width, 0.04, 57], 0x5c6673, false, 0, 0, roadMat, false);
  addRoadsideStones(scene);

  // Grand Welcome Gate to Paschia + readable Town Notice Board situated just behind Baker's House
  const sign = addFestiveArch(scene, solids, 2, 4.15, 4.1, 'Welcome to Paschia', 'Winter Village', festoonBulbs, warmLights);
  const townBoardGroup = new THREE.Group();
  townBoardGroup.position.set(-17.4, 0, 0.4);
  townBoardGroup.rotation.y = 0.25;
  scene.add(townBoardGroup);
  const boardWoodMat = new THREE.MeshStandardMaterial({ color: 0x5c3a24, map: getWoodMaps(1, 2).map, roughness: 0.8 });
  for (const px of [-0.62, 0.62]) {
    const post = new THREE.Mesh(new THREE.BoxGeometry(0.12, 1.85, 0.12), boardWoodMat);
    post.position.set(px, 0.925, 0);
    post.castShadow = true;
    townBoardGroup.add(post);
  }
  const boardPanel = createSignMesh('PASCHIA TOWN BOARD', 'Press E to read', 1.48, 0.86);
  boardPanel.position.set(0, 1.38, 0);
  townBoardGroup.add(boardPanel);
  const boardRoof = new THREE.Mesh(new THREE.BoxGeometry(1.72, 0.12, 0.45), new THREE.MeshStandardMaterial({ color: 0xf2f7fc, map: snowMaps.map, roughness: 0.78 }));
  boardRoof.position.set(0, 1.88, 0);
  townBoardGroup.add(boardRoof);
  solids.addBox(new THREE.Vector3(-17.4, 0.9, 0.4), new THREE.Vector3(1.5, 1.8, 0.45), 0.25);
  const townBoard: THREE.Object3D = townBoardGroup;

  // Build all 8 fully-finished town houses + revamped two-storey Sindhu's Cottage!
  const landmarks: HouseLandmark[] = TOWN_LAYOUT.houses.map(house => buildHouse(scene, solids, house));
  const cottageModule = buildSindhuCottage(scene, solids, TOWN_LAYOUT.specialHouse);
  const specialHouse = cottageModule.landmark;
  landmarks.push(specialHouse);
  for (const lm of landmarks) {
    if (lm.smokePuffs) allSmoke.push(...lm.smokePuffs);
    if (lm.lights) {
      for (const l of lm.lights) warmLights.push({ light: l, base: l.intensity });
    }
  }

  // Abundant Victorian streetlamps along road & cottage lane (keep real PointLights capped for high FPS; glow halos & bloom light every lamp!)
  TOWN_LAYOUT.lamps.forEach(([x, z], idx) => {
    const useLight = idx === 0 || idx === 5 || idx === 10 || idx === 14;
    addLamp(scene, solids, x, z, 1, useLight, warmLights);
  });

  // Overhead yellow festoon string lights crisscrossing the entire main street!
  const roadStrandsZ = [4, 14, 25, 34, 42, 49];
  for (let i = 0; i < roadStrandsZ.length; i++) {
    const z = roadStrandsZ[i];
    addFestoonStrand(
      scene,
      new THREE.Vector3(-4.25, 3.65, z),
      new THREE.Vector3(4.25, 3.65, z),
      0.55,
      0.85,
      festoonBulbs
    );
    if (i < roadStrandsZ.length - 1) {
      const nextZ = roadStrandsZ[i + 1];
      addFestoonStrand(
        scene,
        new THREE.Vector3(i % 2 === 0 ? -4.25 : 4.25, 3.65, z),
        new THREE.Vector3(i % 2 === 0 ? 4.25 : -4.25, 3.65, nextZ),
        0.75,
        1.1,
        festoonBulbs
      );
    }
  }

  // Overhead yellow festoon lights guiding along Sindhu's cottage lane!
  const lanePoints = [-4.25, -11, -18, -25, -32, -38];
  for (let i = 0; i < lanePoints.length - 1; i++) {
    addFestoonStrand(
      scene,
      new THREE.Vector3(lanePoints[i], 3.55, 25.2),
      new THREE.Vector3(lanePoints[i + 1], 3.55, i === lanePoints.length - 2 ? 27.3 : 25.2),
      0.52,
      0.95,
      festoonBulbs
    );
  }

  // Pine trees around the town
  for (const [x, z] of TOWN_LAYOUT.trees) addPineTree(scene, solids, x, z);

  // Sindhu's Cottage approach lane, stone garden path, warm beacon aura, golden motes & detailed two-storey interior
  const [cx, cz] = TOWN_LAYOUT.cottage;
  const cottageDepth = TOWN_LAYOUT.specialHouse.depth;
  const cottagePathZ = 27.05;
  const laneCobble = getCobbleMaps(14, 2, 0.25);
  box(
    scene,
    solids,
    [cx / 2, 0.015, cottagePathZ],
    [Math.abs(cx), 0.04, 2.3],
    0xb49672,
    false,
    0,
    0,
    new THREE.MeshStandardMaterial({ color: 0xc2ab8e, map: laneCobble.map, bumpMap: laneCobble.bumpMap, bumpScale: 0.04, roughness: 0.85 }),
    false
  );
  addPathStones(scene, new THREE.Vector3(cx, 0.06, cottagePathZ - 1.2), new THREE.Vector3(cx, 0.06, cz - cottageDepth / 2 - 2.1), 5);

  const cottageDoor = specialHouse.door!;
  addLamp(scene, solids, cx - 2.9, cottagePathZ - 1.35, 0.85, false, warmLights);
  addLamp(scene, solids, cx + 2.9, cottagePathZ - 1.35, 0.85, false, warmLights);

  // Soft golden aura high over Sindhu's Cottage so it shines softly all the way from the town entrance!
  const aura = new THREE.PointLight(0xffcb66, 3.6, 56, 1.35);
  aura.position.set(cx, 8.8, cz - 2.5);
  scene.add(aura);
  warmLights.push({ light: aura, base: 3.6 });

  const motes: THREE.Mesh[] = [];
  for (let i = 0; i < 22; i++) {
    const mote = new THREE.Mesh(
      new THREE.SphereGeometry(0.055, 8, 6),
      new THREE.MeshBasicMaterial({ color: 0xffe494 })
    );
    mote.userData.phase = i * 0.61;
    scene.add(mote);
    motes.push(mote);
  }

  // Detailed Sindhu's Cottage Kitchen (open archway on east side, fireplace, counter, hot cocoa setup, two story mugs, collapse staging)
  const woodMaps = getWoodMaps(2, 2);
  const kitchenModule = new Kitchen(scene, solids, TOWN_LAYOUT.cottage);

  // Revamped Hero Tree: focal point right inside the door, below loft ceiling with 26 gifts & 36 handwritten wish tags!
  const heroTree = new HeroTree(cottageModule.anchors.heroTree.clone(), 0.88);
  scene.add(heroTree.group);
  solids.addCircle(cottageModule.anchors.heroTree.clone().setY(1.0), 1.38, 2.2);

  const sindhuHome = cottageModule.anchors.sindhuGreeting.clone().setY(0.08);
  const sindhuKitchenSpot = kitchenModule.anchors.sindhuWorkPosition.clone().setY(0.08);
  const sindhuFireplaceSpot = kitchenModule.anchors.sindhuCollapsePosition.clone();
  const sindhu = new BillboardSprite('sindhu');
  sindhu.position.copy(sindhuHome);
  // Face the cottage front entrance door warmly
  sindhu.rotation.y = Math.PI;
  scene.add(sindhu);

  // Soft magical golden aura (outer halo ring + drifting sparkles) around Sindhu inside her cottage (visible only to Grinch)
  const sindhuGlow = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: getGlowHaloTexture('rgba(255,235,168,0.65)', 'rgba(255,198,96,0.22)'),
      transparent: true,
      opacity: 0.65,
      depthWrite: false,
      blending: THREE.AdditiveBlending
    })
  );
  sindhuGlow.scale.set(2.5, 2.75, 1);
  sindhuGlow.position.copy(sindhuHome).setY(0.95);
  scene.add(sindhuGlow);

  const sindhuRing = new THREE.Mesh(
    new THREE.RingGeometry(0.45, 0.56, 22),
    new THREE.MeshBasicMaterial({ color: 0xffe084, transparent: true, opacity: 0.36, side: THREE.DoubleSide, depthWrite: false })
  );
  sindhuRing.rotation.x = -Math.PI / 2;
  sindhuRing.position.set(sindhuHome.x, 0.11, sindhuHome.z);
  scene.add(sindhuRing);

  const sindhuSparkleMesh = new THREE.InstancedMesh(
    new THREE.SphereGeometry(0.028, 6, 5),
    new THREE.MeshBasicMaterial({ color: 0xffe896, transparent: true, opacity: 0.85, depthWrite: false }),
    14
  );
  sindhuSparkleMesh.frustumCulled = false;
  scene.add(sindhuSparkleMesh);
  const sindhuSparkDummy = new THREE.Object3D();

  const star = createStar(1);
  heroTree.attachStar(star);

  const mug1 = kitchenModule.mugLeft;
  const mug2 = kitchenModule.mugRight;

  // =========================================================================
  // FESTIVE MARKETPLACE SQUARE + GIANT CENTER CHRISTMAS TREE
  // =========================================================================
  const plazaCobble = getCobbleMaps(11, 9, 0.14);
  const plazaMat = new THREE.MeshStandardMaterial({
    color: 0xd0ccbf,
    map: plazaCobble.map,
    bumpMap: plazaCobble.bumpMap,
    bumpScale: 0.055,
    roughness: 0.82
  });
  box(scene, solids, [0, 0.012, 62], [26, 0.05, 22], 0xa8a497, false, 0, 0, plazaMat, false);

  // Decorative circular stone border ringing the giant center tree
  const centerRing = new THREE.Mesh(
    new THREE.RingGeometry(2.65, 3.4, 32),
    new THREE.MeshStandardMaterial({ color: 0xc2b79c, roughness: 0.84 })
  );
  centerRing.rotation.x = -Math.PI / 2;
  centerRing.position.set(0, 0.045, 62);
  centerRing.receiveShadow = true;
  scene.add(centerRing);

  // Market Entrance Archway at z = 51.2
  addFestiveArch(scene, solids, 51.2, 4.4, 4.25, 'Paschia Winter Market', 'Cocoa · Crafts · Gifts', festoonBulbs, warmLights);

  // GIANT CHRISTMAS TREE IN THE EXACT CENTER OF THE MARKETPLACE [0, 62]!
  const marketGiantStar = buildGiantMarketTree(scene, solids, 0, 62, festoonBulbs, warmLights);

  // 8 Market Perimeter Victorian Lamp Posts + Radiating Overhead Yellow Festoon Light Canopy!
  // (Giant Tree already bathes the plaza with 2 strong warm PointLights; perimeter lamps use emissives + halos for high FPS)
  const canopyAnchor = new THREE.Vector3(0, 7.6, 62);
  TOWN_LAYOUT.marketLamps.forEach(([mx, mz]) => {
    addLamp(scene, solids, mx, mz, 1.15, false, warmLights);
    addFestoonStrand(scene, canopyAnchor, new THREE.Vector3(mx, 4.1, mz), 1.05, 0.95, festoonBulbs);
  });
  // Connect perimeter market posts with a continuous glowing yellow border garland!
  const perimeterLoop: [number, number][] = [
    [-4.4, 51.2], [-11.8, 52.4], [-12.2, 62], [-11.8, 71.6], [-5.5, 72.4],
    [5.5, 72.4], [11.8, 71.6], [12.2, 62], [11.8, 52.4], [4.4, 51.2]
  ];
  for (let i = 0; i < perimeterLoop.length - 1; i++) {
    const [x1, z1] = perimeterLoop[i];
    const [x2, z2] = perimeterLoop[i + 1];
    addFestoonStrand(scene, new THREE.Vector3(x1, 4.1, z1), new THREE.Vector3(x2, 4.1, z2), 0.55, 0.9, festoonBulbs);
  }

  // 4 Richly Decorated Market Chalet Stalls all facing warmly inward toward the giant tree & promenade!
  addMarketStall(scene, solids, -7.8, 58.6, -0.32, 'bakery', '#a82c2c', '#f5ebd6', 'BAKERY', festoonBulbs);
  addMarketStall(scene, solids, 7.8, 58.6, 0.25, 'cocoa', '#236947', '#f5ebd6', 'HOT COCOA', festoonBulbs);
  addMarketStall(scene, solids, -7.8, 66.8, -0.58, 'gifts', '#335c91', '#f5ebd6', 'WINTER GIFTS', festoonBulbs);
  addMarketStall(scene, solids, 7.8, 66.8, 0.58, 'wreaths', '#8c4b27', '#f5ebd6', 'WREATHS', festoonBulbs);

  // Shopkeeper (3D kind silver-haired lady behind the wooden counter) & Arthur (3D struggling actor with suitcase beside right boot)
  const shopHome = new THREE.Vector3(7.92, 0.0, 58.65);
  const arthurHome = new THREE.Vector3(6.3, 0.0, 57.32);
  const shopkeeperNpc = new NpcExpression(scene, 'shopkeeper', shopHome, 'warm-smile');
  const arthurNpc = new NpcExpression(scene, 'arthur', arthurHome, 'sad');
  const shop = shopkeeperNpc.sprite;
  const arthur = arthurNpc.sprite;
  const marketProps = new MarketProps(scene);
  const murph = new MurphFox(scene);
  const rashiaHouse = new RashiaHouseInterior(scene, solids, TOWN_LAYOUT.rashiaHouse.interiorOrigin);
  const rashiaDoor = landmarks.find(l => l.id === TOWN_LAYOUT.rashiaHouse.houseId)?.door;
  const arthurHouseDoor = landmarks.find(l => l.id === TOWN_LAYOUT.arthurHouse.houseId)?.door;

  // Cozy wooden nameplate beside Rashia's blue-shuttered cottage gate on Main Street
  const rashiaSign = createSignMesh("Rashia's House", undefined, 1.55, 0.42);
  rashiaSign.position.set(4.55, 1.48, 20.1);
  rashiaSign.rotation.y = -Math.PI / 2;
  scene.add(rashiaSign);
  const rashiaPost = new THREE.Mesh(new THREE.BoxGeometry(0.1, 1.45, 0.1), material(0x4d311f));
  rashiaPost.position.set(4.55, 0.72, 20.1);
  scene.add(rashiaPost);

  // Lively 3D Paschia Townsfolk & Children playing in the street (boots grounded at y = 0!)
  const npcSpecs: Array<{
    id: string;
    name: string;
    role: CharacterRole;
    dialogueKey: string;
    pos: [number, number, number];
    scale?: number;
    playful?: boolean;
  }> = [
    { id: 'baker-npc', name: 'Baker', role: 'baker', dialogueKey: 'baker', pos: [-4.9, 0.0, 2.8] },
    { id: 'child-1', name: 'Pip', role: 'child-red', dialogueKey: 'child1', pos: [-2.1, 0.0, 16.5], playful: true },
    { id: 'child-2', name: 'Mina', role: 'child-blue', dialogueKey: 'child2', pos: [2.2, 0.0, 18.4], playful: true },
    { id: 'caroler-1', name: 'Clara', role: 'caroler', dialogueKey: 'caroler', pos: [3.2, 0.0, 35.4] },
    { id: 'villager-1', name: 'Henrik', role: 'villager-green', dialogueKey: 'villager1', pos: [-4.5, 0.0, 58.2] },
    { id: 'villager-2', name: 'Nora', role: 'villager-purple', dialogueKey: 'villager2', pos: [-3.1, 0.0, 66.2] },
    { id: 'elder-1', name: 'Old Thomas', role: 'elder', dialogueKey: 'elder', pos: [2.85, 0.0, 71.9] }
  ];
  const ambientNpcs: AmbientNpc[] = npcSpecs.map((spec, idx) => {
    const sprite = new BillboardSprite(spec.role, spec.scale ?? 1);
    const home = new THREE.Vector3(...spec.pos);
    sprite.position.copy(home);
    sprite.facePointXZ(0, home.z);
    scene.add(sprite);
    return {
      id: spec.id,
      name: spec.name,
      dialogueKey: spec.dialogueKey,
      sprite,
      home,
      playful: spec.playful,
      phase: idx * 1.15
    };
  });

  // 4 Cozy Market Braziers / Fire Pits (glowing embers, flames & warm halos)
  addBrazier(scene, solids, -4.3, 55.2, flames, warmLights, false);
  addBrazier(scene, solids, 4.3, 55.2, flames, warmLights, false);
  addBrazier(scene, solids, -4.4, 68.4, flames, warmLights, false);
  addBrazier(scene, solids, 4.4, 68.4, flames, warmLights, false);

  // Decorated Stone Wishing Well at the north edge of the Market Plaza
  addWishingWell(scene, solids, 0, 74.2);

  // Market benches, crates & oak barrels
  addBench(scene, solids, -10.4, 62.5, Math.PI / 2);
  addBench(scene, solids, 10.4, 62.5, -Math.PI / 2);

  const crateMat = new THREE.MeshStandardMaterial({ color: 0x7c5436, map: woodMaps.map, roughness: 0.85 });
  for (const [bx, bz] of [[-11.2, 56.2], [11.2, 56.2], [-10.8, 70.2], [10.8, 70.2]] as [number, number][]) {
    box(scene, solids, [bx, 0.45, bz], [0.88, 0.9, 0.88], 0x7c5436, true, bx * 0.1, 0, crateMat);
    const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.32, 0.84, 14), crateMat);
    barrel.position.set(bx + (bx < 0 ? 0.8 : -0.8), 0.42, bz + 0.55);
    barrel.castShadow = true;
    scene.add(barrel);
  }

  // Instanced Mesh for ALL warm-yellow overhead & giant tree festoon bulbs (hundreds of lights in 1 draw call!)
  const bulbMesh = new THREE.InstancedMesh(
    new THREE.SphereGeometry(0.085, 10, 8),
    new THREE.MeshStandardMaterial({
      color: 0xfff3b5,
      emissive: 0xffcc4d,
      emissiveIntensity: 2.6,
      roughness: 0.15
    }),
    festoonBulbs.length
  );
  bulbMesh.frustumCulled = false;
  scene.add(bulbMesh);
  const bulbDummy = new THREE.Object3D();

  // Town perimeter boundary walls & dense winter pine border (north wall leaves wide open 12m passage into Pinewhistle Wood!)
  for (const [x, z, sx, sz] of [
    [-56, 32, 0.6, 118],
    [56, 32, 0.6, 118],
    [0, -26, 118, 0.6],
    [-31, 90, 50, 0.6],
    [31, 90, 50, 0.6]
  ] as [number, number, number, number][]) {
    box(scene, solids, [x, 4, z], [sx, 8, sz], 0xdce6f0, true, 0, 0, groundMat, false);
  }
  for (let x = -52; x <= 52; x += 5) {
    if (Math.abs(x) >= 7) {
      addPineTree(scene, solids, x, 83, 0.9);
    }
    addPineTree(scene, solids, x, -20, 0.9);
  }
  for (let z = -15; z <= 80; z += 6) {
    addPineTree(scene, solids, -52, z, 0.85);
    addPineTree(scene, solids, 52, z, 0.85);
  }

  // Pinewhistle Wood seamlessly extending north of the market square (arch at [0, 90])
  const forest = new PinewhistleForest(scene, solids);

  const updateSnow = createSnowfall(scene, 260);
  const debug = new THREE.Group();
  debug.visible = false;
  scene.add(debug);
  for (const collider of solids.colliders) {
    if (collider.kind === 'box') {
      const edges = new THREE.LineSegments(
        new THREE.EdgesGeometry(new THREE.BoxGeometry(collider.size.x, collider.size.y, collider.size.z)),
        new THREE.LineBasicMaterial({ color: 0xff42de })
      );
      edges.position.copy(collider.center);
      edges.rotation.y = collider.rotationY;
      debug.add(edges);
    } else {
      const edges = new THREE.LineSegments(
        new THREE.EdgesGeometry(new THREE.CylinderGeometry(collider.radius, collider.radius, collider.height, 14)),
        new THREE.LineBasicMaterial({ color: 0x55dff5 })
      );
      edges.position.copy(collider.center);
      debug.add(edges);
    }
  }
  const debugPlayer = new THREE.Mesh(
    new THREE.CapsuleGeometry(0.28, 1.04, 6, 12),
    new THREE.MeshBasicMaterial({ color: 0x55ff70, wireframe: true })
  );
  debugPlayer.position.y = 0.8;
  debug.add(debugPlayer);
  kitchenModule.addDebugMarkers(debug);
  cottageModule.addDebugMarkers(debug);
  rashiaHouse.addDebugMarkers(debug);
  forest.addDebugMarkers(debug);

  // F3 Debug markers for Arthur's walkPath (orange) & Market Cutscene camera shots (cyan)
  const arthurWayPts = TOWN_LAYOUT.arthurHouse.walkPath.map(([x, y, z]) => new THREE.Vector3(x, y + 0.35, z));
  const arthurPathLine = new THREE.Line(
    new THREE.BufferGeometry().setFromPoints(arthurWayPts),
    new THREE.LineBasicMaterial({ color: 0xff9838 })
  );
  debug.add(arthurPathLine);
  arthurWayPts.forEach(pt => {
    const dot = new THREE.Mesh(new THREE.SphereGeometry(0.18, 8, 6), new THREE.MeshBasicMaterial({ color: 0xff9838, wireframe: true }));
    dot.position.copy(pt);
    debug.add(dot);
  });
  (marketCutsceneJson.shots ?? []).forEach(shot => {
    const camMarker = new THREE.Mesh(
      new THREE.ConeGeometry(0.18, 0.38, 4),
      new THREE.MeshBasicMaterial({ color: 0x38f2ff, wireframe: true })
    );
    camMarker.position.set(shot.position[0], shot.position[1], shot.position[2]);
    camMarker.lookAt(shot.lookAt[0], shot.lookAt[1], shot.lookAt[2]);
    debug.add(camMarker);
  });

  let elapsed = 0;
  let warmth = 1;
  let sindhuState: SindhuState = 'greeting';
  let sindhuExpressionOverride: SindhuExpressionRole | null = null;
  let blinkTimer = 3.2;
  let blinkRemaining = 0;
  let sindhuWalkProgress = 0;
  let sindhuFadeElapsed = 0;
  let sindhuFadeDuration = 1.1;

  // Walk path inside cottage from greeting spot around Hero Tree through the open kitchen archway to the counter
  const walkWaypoints = [
    sindhuHome.clone(),
    new THREE.Vector3(cx - 0.5, 0.08, cz - 2.35),
    new THREE.Vector3(cx + 2.45, 0.08, cz - 0.85),
    sindhuKitchenSpot.clone()
  ];

  // Track shared world emissive materials so warmth cleanly dims lamps, embers, and star
  const emissiveMaterials: Array<{ mat: THREE.MeshStandardMaterial; base: number; warmColor: THREE.Color }> = [];
  materials.forEach(mat => {
    if (mat.emissiveIntensity > 0) {
      emissiveMaterials.push({ mat, base: mat.emissiveIntensity, warmColor: mat.color.clone() });
    }
  });
  const giantStarMat = marketGiantStar.material as THREE.MeshStandardMaterial;
  const giantStarBaseEmissive = giantStarMat.emissiveIntensity;
  const giantStarWarmColor = giantStarMat.color.clone();

  const warmFogColor = new THREE.Color(0x2d4360);
  const dullFogColor = new THREE.Color(0x465260);
  const warmBgColor = new THREE.Color(0x0d172c);
  const dullBgColor = new THREE.Color(0x2a333f);
  const warmHemiSky = new THREE.Color(0xa9c9f5);
  const dullHemiSky = new THREE.Color(0x7c8a99);
  const dullSnowColor = new THREE.Color(0xcfd9e4);
  const warmSnowColor = new THREE.Color(0xeef5fc);

  // Colour wave expanding ring & gradual warmth transition state (for Section 7: 0 -> 0.3 over 3s)
  const waveRingMat = new THREE.MeshBasicMaterial({
    color: 0xffd97a,
    transparent: true,
    opacity: 0,
    side: THREE.DoubleSide,
    depthWrite: false
  });
  const colourWaveRing = new THREE.Mesh(new THREE.RingGeometry(0.85, 1.0, 48), waveRingMat);
  colourWaveRing.rotation.x = -Math.PI / 2;
  colourWaveRing.position.set(7.8, 0.16, 58.6);
  colourWaveRing.visible = false;
  scene.add(colourWaveRing);

  let warmthWave: {
    active: boolean;
    from: number;
    to: number;
    elapsed: number;
    duration: number;
    origin: THREE.Vector3;
  } = {
    active: false,
    from: 0,
    to: 0,
    elapsed: 0,
    duration: 3,
    origin: new THREE.Vector3(7.8, 0.16, 58.6)
  };

  // Exposure ring state: nearby townsfolk walk in over ~2s forming an angry ring around the player
  const exposureRingIds = new Set(['baker-npc', 'villager-1', 'villager-2', 'elder-1', 'caroler-1']);
  let exposureRingActive = false;
  let exposureRingElapsed = 0;
  const exposureTargets = new Map<string, { start: THREE.Vector3; target: THREE.Vector3 }>();
  const marketFocusPoint = new THREE.Vector3(7.8, 0, 58.6);

  function applyWarmth(value: number) {
    warmth = THREE.MathUtils.clamp(value, 0, 1);

    // At partial warmth (e.g. 0.3 after Rashia's soup promise), the market square & lamps brighten noticeably
    // while the Hero Tree and distant town stay mostly dull!
    const isPartialMarketRestore = warmth > 0.02 && warmth <= 0.4;
    const marketWarmth = isPartialMarketRestore ? Math.min(0.88, warmth * 2.8) : warmth;
    const distantWarmth = isPartialMarketRestore ? warmth * 0.25 : warmth;

    // Fog & sky atmosphere
    if (scene.fog instanceof THREE.Fog) {
      scene.fog.color.copy(dullFogColor).lerp(warmFogColor, warmth);
      scene.fog.near = THREE.MathUtils.lerp(12, 44, warmth);
      scene.fog.far = THREE.MathUtils.lerp(46, 140, warmth);
    }
    (scene.background as THREE.Color).copy(dullBgColor).lerp(warmBgColor, warmth);
    hemi.color.copy(dullHemiSky).lerp(warmHemiSky, warmth);
    hemi.intensity = THREE.MathUtils.lerp(0.85, 1.35, warmth);
    moon.intensity = THREE.MathUtils.lerp(0.75, 1.15, warmth);
    groundMat.color.copy(dullSnowColor).lerp(warmSnowColor, Math.min(1, warmth * 1.4));

    // Distant houses, doors & Sindhu's cottage stay mostly dull during partial market restoration
    setHouseWarmth(distantWarmth);
    setDoorWindowWarmth(distantWarmth);
    cottageModule.setWarmth(distantWarmth);
    kitchenModule.setWarmth(distantWarmth);
    marketProps.setWarmth(marketWarmth);
    setAllWreathsWarmth(warmth);
    forest.setWarmth(warmth);

    // Market stall awnings & bunting brighten gently during the colour wave
    marketCanopyMats.forEach(mat => {
      mat.emissiveIntensity = marketWarmth * 0.34;
    });

    // Overhead festoon & Giant Tree yellow bulbs
    const bulbMat = bulbMesh.material as THREE.MeshStandardMaterial;
    bulbMat.emissiveIntensity = 2.6 * marketWarmth;
    bulbMat.color.setHex(0x4a525c).lerp(new THREE.Color(0xfff3b5), marketWarmth);

    // Streetlamp glass, braziers, flames & Giant Tree star
    for (const entry of emissiveMaterials) {
      entry.mat.emissiveIntensity = entry.base * marketWarmth;
      entry.mat.color.setHex(0x3a434e).lerp(entry.warmColor, marketWarmth);
    }
    giantStarMat.emissiveIntensity = giantStarBaseEmissive * distantWarmth;
    giantStarMat.color.setHex(0x636b73).lerp(giantStarWarmColor, distantWarmth);

    // Glow halos & cottage motes
    for (const entry of worldGlowHalos) {
      const distFromMarket = entry.sprite.position.distanceTo(marketFocusPoint);
      const localW = distFromMarket < 24 ? marketWarmth : distantWarmth;
      (entry.sprite.material as THREE.SpriteMaterial).opacity = entry.baseOpacity * localW;
      entry.sprite.visible = localW > 0.02;
    }
    motes.forEach(m => {
      m.visible = distantWarmth > 0.15;
    });

    // Warm PointLights (market lights brighten strongly at 0.3; distant lights stay dim)
    warmLights.forEach(entry => {
      const distFromMarket = entry.light.position.distanceTo(marketFocusPoint);
      const localW = distFromMarket < 24 ? marketWarmth : distantWarmth;
      entry.light.intensity = entry.base * THREE.MathUtils.lerp(0.12, 1, localW);
    });

    // Sindhu's soft magical aura (glow halo + ring + sparkles)
    const showSindhuGlow =
      sindhu.visible && (sindhuState === 'greeting' || sindhuState === 'walkingToKitchen' || sindhuState === 'workingKitchen');
    (sindhuGlow.material as THREE.SpriteMaterial).opacity = showSindhuGlow ? 0.65 * distantWarmth : 0;
    sindhuGlow.visible = showSindhuGlow && distantWarmth > 0.05;
    sindhuRing.visible = showSindhuGlow && distantWarmth > 0.05;
    sindhuSparkleMesh.visible = showSindhuGlow && distantWarmth > 0.08;

    // Townsfolk expressions: when warmth >= 0.24, nearby market townsfolk lift from sad/drained to neutral!
    if (!exposureRingActive) {
      const townIsCold = warmth < 0.35;
      ambientNpcs.forEach(npc => {
        npc.sprite.setAngryMode(false);
        const nearMarket = npc.home.distanceTo(marketFocusPoint) < 22;
        const npcSad = warmth >= 0.24 && nearMarket ? false : townIsCold;
        npc.sprite.setSadMode(npcSad);
      });
      if (warmth < 0.24) {
        if (shopkeeperNpc.getExpression() === 'warm-smile') {
          shopkeeperNpc.setExpression('drained', 0.2);
        }
      } else if (shopkeeperNpc.getExpression() === 'drained' || shopkeeperNpc.getExpression() === 'concerned') {
        shopkeeperNpc.setExpression('warm-smile', 0.25);
      }
    }
  }

  return {
    scene,
    colliders: solids.colliders,
    sindhu,
    sindhuHome,
    sindhuFireplaceSpot,
    sindhuKitchenSpot,
    shop,
    arthur,
    shopkeeperNpc,
    arthurNpc,
    rashiaNpc: rashiaHouse.rashiaNpc,
    marketProps,
    murph,
    rashiaHouse,
    forest,
    rashiaDoor,
    arthurHouseDoor,
    ambientNpcs,
    star,
    kitchen: kitchenModule.anchors.kitchenZoneCenter.clone().setY(1.6),
    kitchenModule,
    cottageModule,
    mugs: [mug1, mug2],
    sign,
    townBoard,
    cottageDoor,
    tree: heroTree,
    spawn: new THREE.Vector3(0, 1.6, -0.5),
    debug,
    debugPlayer,
    landmarks,
    defaultFog,
    getWarmth() {
      return warmth;
    },
    setWarmth(value: number, options?: { origin?: THREE.Vector3; duration?: number }) {
      const target = THREE.MathUtils.clamp(value, 0, 1);
      if (options?.duration && options.duration > 0.05) {
        warmthWave = {
          active: true,
          from: warmth,
          to: target,
          elapsed: 0,
          duration: options.duration,
          origin: (options.origin ?? marketFocusPoint).clone().setY(0.16)
        };
        colourWaveRing.position.copy(warmthWave.origin);
        colourWaveRing.scale.setScalar(0.8);
        colourWaveRing.visible = true;
      } else {
        warmthWave.active = false;
        colourWaveRing.visible = false;
        applyWarmth(target);
      }
    },
    setDull(active: boolean) {
      warmthWave.active = false;
      colourWaveRing.visible = false;
      applyWarmth(active ? 0 : 1);
    },
    startExposureRing(playerPos: THREE.Vector3) {
      exposureRingActive = true;
      exposureRingElapsed = 0;
      exposureTargets.clear();
      // Form a loose semicircular angry ring on the open plaza side around the player (avoiding stall & tree colliders!)
      const ringAngles = [-2.55, -2.15, -1.7, -1.25, -0.78];
      let slotIdx = 0;
      ambientNpcs.forEach(npc => {
        if (!exposureRingIds.has(npc.id)) return;
        const ang = ringAngles[slotIdx % ringAngles.length];
        slotIdx++;
        const radius = 2.65 + (slotIdx % 2) * 0.48;
        const targetX = THREE.MathUtils.clamp(playerPos.x + Math.cos(ang) * radius, -4.2, 6.2);
        const targetZ = THREE.MathUtils.clamp(playerPos.z + Math.sin(ang) * radius, 52.8, 60.5);
        const target = new THREE.Vector3(targetX, 0, targetZ);
        // If NPC was far down Main Street (e.g. Baker/Clara), stage them at the outer edge of the plaza so they walk in visibly over 2s!
        const start = npc.sprite.position.distanceTo(target) > 9.5
          ? new THREE.Vector3(
              target.x + Math.cos(ang) * 4.4,
              0,
              Math.min(62.5, target.z + Math.sin(ang) * 4.4)
            )
          : npc.sprite.position.clone();
        npc.sprite.position.copy(start);
        npc.sprite.setAngryMode(true);
        exposureTargets.set(npc.id, { start, target });
      });
    },
    resetTownsfolkFromExposure() {
      exposureRingActive = false;
      exposureRingElapsed = 0;
      exposureTargets.clear();
      ambientNpcs.forEach(npc => {
        npc.sprite.position.copy(npc.home);
        npc.sprite.setAngryMode(false);
      });
      applyWarmth(warmth);
    },
    getSindhuState() {
      return sindhuState;
    },
    setSindhuExpression(role: SindhuExpressionRole | null) {
      sindhuExpressionOverride = role;
      if (role && sindhuState !== 'collapsed' && sindhuState !== 'fading' && sindhuState !== 'faded') {
        sindhu.setRole(role);
      } else if (!role && sindhuState === 'greeting') {
        sindhu.setRole('sindhu');
      } else if (!role && sindhuState === 'workingKitchen') {
        sindhu.setRole('sindhu-working');
      }
    },
    startSindhuWalkToKitchen(instant = false) {
      sindhuExpressionOverride = null;
      sindhu.visible = true;
      sindhu.setOpacity(1);
      if (instant) {
        sindhuState = 'workingKitchen';
        sindhu.setRole('sindhu-working');
        sindhu.position.copy(sindhuKitchenSpot);
        sindhu.rotation.y = Math.PI * 0.5;
        sindhuGlow.position.copy(sindhuKitchenSpot).setY(0.95);
        sindhuRing.position.set(sindhuKitchenSpot.x, 0.11, sindhuKitchenSpot.z);
      } else {
        sindhuState = 'walkingToKitchen';
        sindhu.setRole('sindhu-happy');
        sindhuWalkProgress = 0;
      }
    },
    showSindhuCollapsed() {
      sindhuExpressionOverride = null;
      sindhuState = 'collapsed';
      // Hide vertical billboard so it never slices through the hearth floor; show true 3D upturned pale & sad Sindhu!
      sindhu.visible = false;
      sindhuGlow.visible = false;
      sindhuRing.visible = false;
      sindhuSparkleMesh.visible = false;
      kitchenModule.showCollapseStaging();
    },
    startSindhuFade(duration = 1.25) {
      sindhuState = 'fading';
      sindhuFadeElapsed = 0;
      sindhuFadeDuration = Math.max(0.1, duration);
      sindhuGlow.visible = false;
      sindhuRing.visible = false;
      sindhuSparkleMesh.visible = false;
      kitchenModule.startDissolve();
    },
    resetSindhu() {
      sindhuExpressionOverride = null;
      sindhuState = 'greeting';
      sindhuWalkProgress = 0;
      sindhuFadeElapsed = 0;
      sindhu.setRole('sindhu');
      sindhu.position.copy(sindhuHome);
      sindhu.rotation.set(0, Math.PI, 0);
      sindhu.visible = true;
      sindhu.setOpacity(1);
      sindhuGlow.position.copy(sindhuHome).setY(0.95);
      sindhuGlow.visible = warmth > 0.05;
      sindhuRing.position.set(sindhuHome.x, 0.11, sindhuHome.z);
      sindhuRing.visible = warmth > 0.05;
      sindhuSparkleMesh.visible = warmth > 0.08;
      kitchenModule.reset();
    },
    setArthurCabinHome(lit: boolean) {
      setArthurCabinLit(lit);
    },
    setRashiaStoveLit(lit: boolean) {
      setRashiaStoveLit(lit);
    },
    setActiveZone(zone: 'outdoor' | 'cottage' | 'rashia') {
      const inRashia = zone === 'rashia';
      const inCot = zone === 'cottage';
      rashiaHouse.group.visible = inRashia;
      rashiaHouse.rashia.visible = inRashia;
      forest.group.visible = zone === 'outdoor';
      heroTree.group.visible = !inRashia;
      // Disable outdoor streetlamp/plaza point lights while inside enclosed Rashia's House
      for (let i = 0; i < warmLights.length; i++) {
        warmLights[i].light.visible = !inRashia;
      }
      void inCot;
    },
    resetMarketScene() {
      shopkeeperNpc.reset(shopHome, 'warm-smile');
      arthurNpc.reset(arthurHome, 'sad');
      marketProps.reset();
      arthurHouseDoor?.reset();
      setArthurCabinLit(false);
    },
    update(dt: number, playerPosition: THREE.Vector3) {
      elapsed += dt;
      const age = elapsed;

      // Animate gradual warmth colour wave spreading outward from the market stall!
      if (warmthWave.active) {
        warmthWave.elapsed += dt;
        const rawT = Math.min(1, warmthWave.elapsed / warmthWave.duration);
        const eased = 1 - Math.pow(1 - rawT, 3);
        applyWarmth(THREE.MathUtils.lerp(warmthWave.from, warmthWave.to, eased));
        const ringRadius = THREE.MathUtils.lerp(0.8, 28, eased);
        colourWaveRing.scale.setScalar(ringRadius);
        waveRingMat.opacity = Math.sin(rawT * Math.PI) * 0.42;
        if (rawT >= 1) {
          warmthWave.active = false;
          colourWaveRing.visible = false;
          waveRingMat.opacity = 0;
        }
      }

      const inRashiaInterior =
        Math.abs(playerPosition.x - rashiaHouse.origin.x) < 4.5 &&
        playerPosition.z >= rashiaHouse.origin.z - 4.0 &&
        playerPosition.z <= rashiaHouse.origin.z + 9.5;

      if (inRashiaInterior) {
        rashiaHouse.update(dt, playerPosition, true);
        debugPlayer.position.set(playerPosition.x, Math.max(0.8, playerPosition.y - 0.8), playerPosition.z);
        return;
      }

      updateSnow(dt, playerPosition, warmth);
      const nearCottage = Math.hypot(playerPosition.x - cx, playerPosition.z - cz) < 28;
      const inDeepForest = playerPosition.z > 98;
      if (nearCottage) {
        cottageModule.update(dt);
        kitchenModule.update(dt);
      }
      if (!inDeepForest) {
        marketProps.update(dt);
        arthurHouseDoor?.update(dt);
        rashiaDoor?.update(dt);
        updateAllWreaths(dt);
        shopkeeperNpc.update(dt, playerPosition, warmth);
        arthurNpc.update(dt, playerPosition, warmth);
      }
      rashiaHouse.update(dt, playerPosition, false);
      forest.update(dt, playerPosition, playerPosition.z > 88);

      // Full 3D Sindhu winter elf animations: breathing, blinking, friendly wave, 3D walk stride & stirring at counter!
      const distToSindhu = playerPosition.distanceTo(sindhu.position);
      if (sindhuState === 'walkingToKitchen') {
        sindhuWalkProgress = Math.min(1, sindhuWalkProgress + dt / 2.8);
        const segCount = walkWaypoints.length - 1;
        const scaled = sindhuWalkProgress * segCount;
        const idx = Math.min(segCount - 1, Math.floor(scaled));
        const localT = scaled - idx;
        sindhu.position.lerpVectors(walkWaypoints[idx], walkWaypoints[idx + 1], localT);
        sindhu.facePointXZ(walkWaypoints[idx + 1].x, walkWaypoints[idx + 1].z, Math.min(1, dt * 8));
        sindhu.applyPose({ walkPhase: age * 8.5, walkAmount: 1, age });
        if (sindhuWalkProgress >= 1) {
          sindhuState = 'workingKitchen';
          sindhu.setRole('sindhu-working');
          sindhu.position.copy(sindhuKitchenSpot);
          sindhu.rotation.y = Math.PI * 0.5;
        }
      } else if (sindhuState === 'workingKitchen') {
        sindhu.position.copy(sindhuKitchenSpot);
        sindhu.rotation.y = Math.PI * 0.5;
        sindhu.applyPose({ breathY: Math.sin(age * 3.2) * 0.015, stirring: true, age });
      } else if (sindhuState === 'greeting') {
        sindhu.position.copy(sindhuHome);
        if (distToSindhu < 6.5) {
          sindhu.facePointXZ(playerPosition.x, playerPosition.z, Math.min(1, dt * 4.5));
        }
        const waving = distToSindhu < 3.4 && !sindhuExpressionOverride;
        sindhu.applyPose({
          breathY: Math.sin(age * 2.4) * 0.014,
          headYawY: Math.sin(age * 1.4) * 0.06,
          waving,
          age
        });
        if (!sindhuExpressionOverride) {
          blinkTimer -= dt;
          if (blinkTimer <= 0) {
            blinkRemaining = 0.14;
            blinkTimer = 3.2 + Math.random() * 2.4;
          }
          if (blinkRemaining > 0) {
            blinkRemaining -= dt;
            sindhu.setRole('sindhu-blink');
          } else if (distToSindhu < 3.4) {
            sindhu.setRole('sindhu-waving');
          } else {
            sindhu.setRole('sindhu');
          }
        }
      } else if (sindhuState === 'fading') {
        sindhuFadeElapsed += dt;
        const t = Math.min(1, sindhuFadeElapsed / sindhuFadeDuration);
        kitchenModule.setCollapseOpacity(1 - t);
        if (t >= 0.45 && !kitchenModule.mugLeft.visible) {
          kitchenModule.showCounterMugs();
        }
        if (t >= 1) {
          sindhu.visible = false;
          kitchenModule.setCollapseOpacity(0);
          sindhuState = 'faded';
        }
      }

      // Sync Sindhu's magical golden aura ring & rising sparkles
      const auraVisible =
        sindhu.visible &&
        warmth > 0.05 &&
        (sindhuState === 'greeting' || sindhuState === 'walkingToKitchen' || sindhuState === 'workingKitchen');
      sindhuGlow.visible = auraVisible;
      sindhuRing.visible = auraVisible;
      sindhuSparkleMesh.visible = auraVisible;
      if (auraVisible) {
        sindhuGlow.position.set(sindhu.position.x, sindhu.position.y + 0.85, sindhu.position.z);
        sindhuRing.position.set(sindhu.position.x, 0.11, sindhu.position.z);
        sindhuRing.scale.setScalar(0.95 + Math.sin(age * 2.4) * 0.07);
        for (let i = 0; i < 14; i++) {
          const p = (age * 0.45 + i * 0.55) % 1.6;
          const a = age * 0.8 + i * 1.3;
          const rad = 0.42 + (i % 3) * 0.14;
          sindhuSparkDummy.position.set(
            sindhu.position.x + Math.cos(a) * rad,
            0.16 + p,
            sindhu.position.z + Math.sin(a) * rad
          );
          sindhuSparkDummy.scale.setScalar(Math.sin((p / 1.6) * Math.PI) * 1.1 * warmth);
          sindhuSparkDummy.updateMatrix();
          sindhuSparkleMesh.setMatrixAt(i, sindhuSparkDummy.matrix);
        }
        sindhuSparkleMesh.instanceMatrix.needsUpdate = true;
      }

      // Lively 3D articulated idle/playful animations (lit Paschia) -> slumped sad shivering posture (cold Paschia)
      // or angry Exposure ring closing in around the player!
      if (exposureRingActive) {
        exposureRingElapsed += dt;
        const walkT = Math.min(1, exposureRingElapsed / 2.0);
        const easedWalk = 1 - Math.pow(1 - walkT, 2);
        ambientNpcs.forEach(npc => {
          const entry = exposureTargets.get(npc.id);
          if (entry) {
            npc.sprite.position.lerpVectors(entry.start, entry.target, easedWalk);
            npc.sprite.facePointXZ(playerPosition.x, playerPosition.z, Math.min(1, dt * 8));
            npc.sprite.applyPose({
              walkPhase: age * 7.5 + npc.phase,
              walkAmount: walkT < 0.98 ? 0.85 : 0,
              torsoLeanX: 0.08,
              headPitchX: -0.05,
              age: age + npc.phase
            });
          } else {
            npc.sprite.facePointXZ(playerPosition.x, playerPosition.z, Math.min(1, dt * 5));
          }
        });
      } else {
        const townIsCold = warmth < 0.35;
        const npcActivity = THREE.MathUtils.lerp(0.15, 1, warmth);
        ambientNpcs.forEach(npc => {
          const dist = playerPosition.distanceTo(npc.sprite.position);
          const nearMarketLifted = warmth >= 0.24 && npc.home.distanceTo(marketFocusPoint) < 22;
          if (townIsCold && !nearMarketLifted) {
            npc.sprite.position.copy(npc.home);
            if (dist < 5.5) {
              npc.sprite.facePointXZ(playerPosition.x, playerPosition.z, Math.min(1, dt * 3));
            }
            const sigh = Math.sin(age * 0.7 + npc.phase) > 0.88 ? -0.014 : 0;
            npc.sprite.applyPose({
              breathY: Math.sin(age * 1.3 + npc.phase) * 0.006 + sigh,
              torsoLeanX: 0.12,
              headPitchX: 0.24,
              headYawY: Math.sin(age * 0.6 + npc.phase) * 0.04,
              waving: false,
              age: age + npc.phase
            });
          } else if (npc.playful && !townIsCold) {
            const hop = Math.abs(Math.sin(age * 4.2 + npc.phase)) * 0.15 * npcActivity;
            const nx = npc.home.x + Math.sin(age * 1.5 + npc.phase) * 0.5 * npcActivity;
            const nz = npc.home.z + Math.cos(age * 1.3 + npc.phase) * 0.4 * npcActivity;
            const dx = nx - npc.sprite.position.x;
            const dz = nz - npc.sprite.position.z;
            npc.sprite.position.set(nx, npc.home.y, nz);
            if (dist < 4.2) {
              npc.sprite.facePointXZ(playerPosition.x, playerPosition.z, Math.min(1, dt * 4));
            } else if (Math.hypot(dx, dz) > 0.002) {
              npc.sprite.facePointXZ(nx + dx * 10, nz + dz * 10, Math.min(1, dt * 5));
            }
            npc.sprite.applyPose({
              walkPhase: age * 7.5 + npc.phase,
              walkAmount: 0.65 * npcActivity,
              playfulHop: hop,
              age: age + npc.phase
            });
          } else {
            npc.sprite.position.copy(npc.home);
            if (dist < 5.5) {
              npc.sprite.facePointXZ(playerPosition.x, playerPosition.z, Math.min(1, dt * 3.5));
            }
            npc.sprite.applyPose({
              breathY: Math.sin(age * 2.1 + npc.phase) * 0.012 * Math.max(0.45, npcActivity),
              headYawY: Math.sin(age * 1.1 + npc.phase) * 0.08 * Math.max(0.45, npcActivity),
              waving: dist < 3.0 && warmth > 0.25 && npc.id === 'baker-npc',
              age: age + npc.phase
            });
          }
        });
      }

      if (!inDeepForest) {
        // Gentle breathing glow on Sindhu's cottage aura & golden motes
        if (warmth > 0.2) {
          aura.intensity = (3.0 + Math.sin(age * 1.7) * 0.35) * warmth;
        }
        for (let i = 0; i < motes.length; i++) {
          const mote = motes[i];
          const phase = age * 0.45 + i * 0.61;
          mote.position.set(
            cx + Math.sin(phase) * (4.2 + (i % 4)),
            1.6 + (i % 5) * 0.75 + Math.sin(phase * 2) * 0.22,
            cz + Math.cos(phase) * (3.2 + (i % 3))
          );
        }

        // Rising chimney smoke on all houses
        for (let sIdx = 0; sIdx < allSmoke.length; sIdx++) {
          const entry = allSmoke[sIdx];
          for (let i = 0; i < entry.puffs.length; i++) {
            const puff = entry.puffs[i];
            if (!puff.visible) continue;
            const cycle = (age * 0.42 + i * 0.4 + sIdx * 0.25) % 2.6;
            puff.position.set(
              entry.origin.x + Math.sin(age * 0.75 + i + sIdx) * 0.18 + cycle * 0.14,
              entry.origin.y + cycle,
              entry.origin.z + Math.cos(age * 0.6 + i) * 0.1
            );
            puff.scale.setScalar(0.22 + cycle * 0.15);
          }
        }

        // Soft twinkling animation on all festoon & Giant Christmas Tree yellow bulbs
        for (let i = 0; i < festoonBulbs.length; i++) {
          const b = festoonBulbs[i];
          const twinkle = warmth < 0.1 ? b.baseScale * 0.72 : b.baseScale * (0.86 + Math.sin(age * 3.1 + b.phase) * 0.18);
          bulbDummy.position.copy(b.position);
          bulbDummy.scale.setScalar(twinkle);
          bulbDummy.updateMatrix();
          bulbMesh.setMatrixAt(i, bulbDummy.matrix);
        }
        bulbMesh.instanceMatrix.needsUpdate = true;

        // Gentle star rotation atop the Giant Marketplace Tree
        marketGiantStar.rotation.y = age * 0.45 * THREE.MathUtils.lerp(0.1, 1, warmth);

        // Flickering hearth & brazier flames (dim out when warmth drops)
        for (let idx = 0; idx < flames.length; idx++) {
          const f = flames[idx];
          f.visible = warmth > 0.08;
          if (f.visible) {
            const flicker = (0.85 + Math.sin(age * 11 + idx * 2.1) * 0.18 + Math.cos(age * 17 + idx) * 0.08) * warmth;
            f.scale.set(0.95 + Math.sin(age * 9 + idx) * 0.1, flicker, 0.95 + Math.cos(age * 8 + idx) * 0.1);
          }
        }
      }

      debugPlayer.position.set(playerPosition.x, Math.max(0.8, playerPosition.y - 0.8), playerPosition.z);
    }
  };
};
