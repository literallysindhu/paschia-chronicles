import * as THREE from 'three';
import { mergeStaticGroupMeshes } from '../game/StaticBatcher';
import { Door } from './Door';
import { createWreath, pickWreathStyle } from './Wreath';
import { SolidRegistry } from '../game/Collision';
import { HouseArchetype, HouseLayout } from '../data/townLayout';
import {
  createSignTexture,
  getBrickMaps,
  getGlowHaloTexture,
  getPineMaps,
  getPlasterMaps,
  getShingleMaps,
  getSnowMaps,
  getStoneWallMaps,
  getStripedAwningTexture,
  getWarmWindowTexture,
  getWoodMaps,
  SurfaceMaps
} from '../game/Textures';

type MaterialKind = 'plain' | 'wood' | 'stone' | 'brick' | 'plaster' | 'shingle' | 'snow' | 'pine';

const materialCache = new Map<string, THREE.MeshStandardMaterial>();
const boxGeometry = new THREE.BoxGeometry(1, 1, 1);
const sphereGeometry = new THREE.SphereGeometry(1, 16, 12);
const coneGeometry = new THREE.ConeGeometry(0.11, 0.22, 8);
const icicleGeometry = new THREE.ConeGeometry(0.035, 0.28, 6);
const bulbGeometry = new THREE.SphereGeometry(0.065, 10, 8);

function mapsFor(kind: MaterialKind): SurfaceMaps | undefined {
  switch (kind) {
    case 'wood': return getWoodMaps(2, 2);
    case 'stone': return getStoneWallMaps(2, 2);
    case 'brick': return getBrickMaps(3, 2);
    case 'plaster': return getPlasterMaps(2, 2);
    case 'shingle': return getShingleMaps(4, 3);
    case 'snow': return getSnowMaps(4, 4);
    case 'pine': return getPineMaps(2, 2);
    default: return undefined;
  }
}

function getMaterial(color: number, kind: MaterialKind = 'plain', glow = 0, roughness = 0.82, metalness = 0.04) {
  const key = `${color}-${kind}-${glow}-${roughness}-${metalness}`;
  let mat = materialCache.get(key);
  if (!mat) {
    const maps = mapsFor(kind);
    const params: THREE.MeshStandardMaterialParameters = {
      color,
      emissive: glow ? color : 0,
      emissiveIntensity: glow,
      roughness,
      metalness
    };
    if (maps?.map) params.map = maps.map;
    if (maps?.bumpMap) {
      params.bumpMap = maps.bumpMap;
      params.bumpScale = kind === 'snow' ? 0.03 : 0.055;
    }
    mat = new THREE.MeshStandardMaterial(params);
    materialCache.set(key, mat);
  }
  return mat;
}

const wallSurfaceKind: Record<HouseArchetype, MaterialKind> = {
  baker: 'brick',
  family: 'plaster',
  'crooked-cabin': 'wood',
  'blue-shutter': 'plaster',
  stone: 'stone',
  farmhouse: 'wood',
  'red-roof': 'plaster',
  'attic-swing': 'plaster',
  sindhu: 'wood'
};

const shutterColorByHouse: Record<HouseArchetype, number> = {
  baker: 0x7b2d26,
  family: 0x2d5370,
  'crooked-cabin': 0x453227,
  'blue-shutter': 0x2f6096,
  stone: 0x3b4859,
  farmhouse: 0x5c3e29,
  'red-roof': 0x8f2c2a,
  'attic-swing': 0x57426b,
  sindhu: 0x5a3728
};

const yardStyle: Record<HouseArchetype, 'picket' | 'rail' | 'stone'> = {
  baker: 'picket',
  family: 'stone',
  'crooked-cabin': 'rail',
  'blue-shutter': 'picket',
  stone: 'stone',
  farmhouse: 'rail',
  'red-roof': 'picket',
  'attic-swing': 'rail',
  sindhu: 'rail'
};

export interface HouseLandmark {
  id: HouseArchetype;
  label: string;
  position: THREE.Vector3;
  footprint: THREE.Vector2;
  rotation: number;
  color: number;
  door?: Door;
  lights?: THREE.PointLight[];
  smokePuffs?: Array<{ puffs: THREE.Mesh[]; origin: THREE.Vector3 }>;
}

const windowGlassMat = new THREE.MeshStandardMaterial({
  color: 0xffebae,
  map: getWarmWindowTexture(),
  emissive: 0xffc152,
  emissiveMap: getWarmWindowTexture(),
  emissiveIntensity: 1.55,
  roughness: 0.2,
  metalness: 0.08
});

// Dedicated window/smoke state for Arthur's temporary home (Crooked Cabin): starts cold/unlit until he returns home!
const arthurCabinWindowMat = new THREE.MeshStandardMaterial({
  color: 0x242e3b,
  map: getWarmWindowTexture(),
  emissive: 0xffc152,
  emissiveMap: getWarmWindowTexture(),
  emissiveIntensity: 0,
  roughness: 0.22,
  metalness: 0.08
});
const arthurCabinGlowSprites: Array<{ sprite: THREE.Sprite; baseOpacity: number }> = [];
const arthurCabinSmokePuffs: THREE.Mesh[] = [];
let arthurCabinHome = false;
let lastHouseWarmth = 1;

// Dedicated kitchen window & stovepipe smoke state for Rashia's House lean-to kitchen wing!
const rashiaKitchenWindowMat = new THREE.MeshStandardMaterial({
  color: 0x242e3b,
  map: getWarmWindowTexture(),
  emissive: 0xffb852,
  emissiveMap: getWarmWindowTexture(),
  emissiveIntensity: 0,
  roughness: 0.22,
  metalness: 0.08
});
const rashiaKitchenGlowSprites: Array<{ sprite: THREE.Sprite; baseOpacity: number }> = [];
const rashiaKitchenSmokePuffs: THREE.Mesh[] = [];
let rashiaStoveLit = false;

export function setRashiaStoveLit(lit: boolean) {
  rashiaStoveLit = lit;
  const eff = lit ? 1 : 0;
  rashiaKitchenWindowMat.emissiveIntensity = 1.65 * eff;
  rashiaKitchenWindowMat.color.setHex(0x283444).lerp(new THREE.Color(0xffebae), eff);
  for (const entry of rashiaKitchenGlowSprites) {
    (entry.sprite.material as THREE.SpriteMaterial).opacity = entry.baseOpacity * eff;
    entry.sprite.visible = lit;
  }
  for (const puff of rashiaKitchenSmokePuffs) {
    puff.visible = lit;
  }
}

export function setArthurCabinLit(lit: boolean) {
  arthurCabinHome = lit;
  applyArthurCabinState(lastHouseWarmth);
}

function applyArthurCabinState(warmth: number) {
  const effective = arthurCabinHome ? THREE.MathUtils.clamp(warmth, 0, 1) : 0;
  arthurCabinWindowMat.emissiveIntensity = 1.7 * effective;
  arthurCabinWindowMat.color.setHex(0x242e3b).lerp(new THREE.Color(0xffebae), effective);
  for (const entry of arthurCabinGlowSprites) {
    (entry.sprite.material as THREE.SpriteMaterial).opacity = entry.baseOpacity * effective;
    entry.sprite.visible = effective > 0.02;
  }
  for (const puff of arthurCabinSmokePuffs) {
    puff.visible = arthurCabinHome && warmth > 0.08;
  }
}

const yellowBulbMat = new THREE.MeshStandardMaterial({
  color: 0xfff0a8,
  emissive: 0xffcc4d,
  emissiveIntensity: 2.35,
  roughness: 0.18
});

const houseGlowSprites: Array<{ sprite: THREE.Sprite; baseOpacity: number }> = [];
const houseEmissiveExtras: Array<{ mat: THREE.MeshStandardMaterial; baseIntensity: number; warmColor: THREE.Color }> = [];

/** Smoothly adjusts all house window lights, lantern glass, eave fairy lights, and glow halos via warmth (0..1). */
export function setHouseWarmth(warmth: number) {
  const w = THREE.MathUtils.clamp(warmth, 0, 1);
  lastHouseWarmth = w;
  windowGlassMat.emissiveIntensity = 1.55 * w;
  windowGlassMat.color.setHex(0x242e3b).lerp(new THREE.Color(0xffebae), w);
  yellowBulbMat.emissiveIntensity = 2.35 * w;
  yellowBulbMat.color.setHex(0x525a64).lerp(new THREE.Color(0xfff0a8), w);
  for (const extra of houseEmissiveExtras) {
    extra.mat.emissiveIntensity = extra.baseIntensity * w;
    extra.mat.color.setHex(0x25303d).lerp(extra.warmColor, w);
  }
  for (const entry of houseGlowSprites) {
    (entry.sprite.material as THREE.SpriteMaterial).opacity = entry.baseOpacity * w;
    entry.sprite.visible = w > 0.02;
  }
  applyArthurCabinState(w);
}

const icicleMat = new THREE.MeshStandardMaterial({
  color: 0xdff2ff,
  emissive: 0x2a4562,
  emissiveIntensity: 0.18,
  transparent: true,
  opacity: 0.78,
  roughness: 0.12,
  metalness: 0.1
});

function addGlowSprite(parent: THREE.Object3D, x: number, y: number, z: number, size: number, opacity = 0.72) {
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
  sprite.scale.set(size, size, 1);
  parent.add(sprite);
  houseGlowSprites.push({ sprite, baseOpacity: opacity });
  return sprite;
}

function localBox(
  group: THREE.Group,
  p: [number, number, number],
  size: [number, number, number],
  color: number,
  solid = false,
  kind: MaterialKind = 'plain',
  rotationY = 0,
  rotationX = 0,
  glow = 0,
  castShadow = true
) {
  const mesh = new THREE.Mesh(boxGeometry, getMaterial(color, kind, glow));
  mesh.position.set(...p);
  mesh.scale.set(...size);
  mesh.rotation.y = rotationY;
  mesh.rotation.x = rotationX;
  mesh.castShadow = castShadow;
  mesh.receiveShadow = true;
  group.add(mesh);
  const solids = group.userData.solids as SolidRegistry | undefined;
  if (solid && solids) {
    const worldPosition = mesh.position
      .clone()
      .applyAxisAngle(new THREE.Vector3(0, 1, 0), group.rotation.y)
      .add(group.position);
    solids.addBox(worldPosition, new THREE.Vector3(...size), group.rotation.y + rotationY);
  }
  return mesh;
}

function localSphere(
  group: THREE.Group,
  p: [number, number, number],
  size: [number, number, number],
  color: number,
  kind: MaterialKind = 'plain',
  glow = 0
) {
  const mesh = new THREE.Mesh(sphereGeometry, getMaterial(color, kind, glow));
  mesh.position.set(...p);
  mesh.scale.set(...size);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  group.add(mesh);
  return mesh;
}

function localCylinder(
  group: THREE.Group,
  p: [number, number, number],
  radiusTop: number,
  radiusBottom: number,
  height: number,
  color: number,
  solid = false,
  kind: MaterialKind = 'plain',
  segments = 18
) {
  const mesh = new THREE.Mesh(new THREE.CylinderGeometry(radiusTop, radiusBottom, height, segments), getMaterial(color, kind));
  mesh.position.set(...p);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  group.add(mesh);
  const solids = group.userData.solids as SolidRegistry | undefined;
  if (solid && solids) {
    const worldPosition = mesh.position
      .clone()
      .applyAxisAngle(new THREE.Vector3(0, 1, 0), group.rotation.y)
      .add(group.position);
    solids.addCircle(worldPosition, Math.max(radiusTop, radiusBottom), height);
  }
  return mesh;
}

function addGableTriangle(
  group: THREE.Group,
  span: number,
  yBase: number,
  offset: number,
  axis: 'z' | 'x',
  color: number,
  kind: MaterialKind,
  rise: number,
  thickness = 0.28
) {
  const shape = new THREE.Shape();
  shape.moveTo(-span / 2, 0);
  shape.lineTo(span / 2, 0);
  shape.lineTo(0, rise);
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, { depth: thickness, bevelEnabled: false });
  geo.translate(0, 0, -thickness / 2);

  const mesh = new THREE.Mesh(geo, getMaterial(color, kind));
  if (axis === 'z') {
    mesh.position.set(0, yBase, offset);
  } else {
    mesh.position.set(offset, yBase, 0);
    mesh.rotation.y = Math.PI / 2;
  }
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  group.add(mesh);
}

/** Builds a clean triangular sloped end-wall (for lean-to / shed wings so there are zero wedge gaps). */
function addShedGable(
  group: THREE.Group,
  x: number,
  yBase: number,
  z: number,
  runWidth: number,
  riseHeight: number,
  highSide: 'left' | 'right',
  color: number,
  kind: MaterialKind,
  thickness = 0.22
) {
  const shape = new THREE.Shape();
  if (highSide === 'right') {
    shape.moveTo(-runWidth / 2, 0);
    shape.lineTo(runWidth / 2, 0);
    shape.lineTo(runWidth / 2, riseHeight);
  } else {
    shape.moveTo(-runWidth / 2, 0);
    shape.lineTo(runWidth / 2, 0);
    shape.lineTo(-runWidth / 2, riseHeight);
  }
  shape.closePath();
  const geo = new THREE.ExtrudeGeometry(shape, { depth: thickness, bevelEnabled: false });
  geo.translate(0, 0, -thickness / 2);
  const mesh = new THREE.Mesh(geo, getMaterial(color, kind));
  mesh.position.set(x, yBase, z);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  group.add(mesh);
}

/** Builds a true pitched-gable dormer window integrated into a sloped roof. */
function addPitchedDormer(
  group: THREE.Group,
  x: number,
  yBase: number,
  z: number,
  rotationY: number,
  width: number,
  height: number,
  depth: number,
  wallColor: number,
  wallKind: MaterialKind,
  roofColor: number,
  trimColor: number,
  shutterColor: number
) {
  const dormer = new THREE.Group();
  dormer.position.set(x, yBase, z);
  dormer.rotation.y = rotationY;
  group.add(dormer);

  const dRise = width * 0.42;
  // Dormer cheek walls & body
  const body = new THREE.Mesh(new THREE.BoxGeometry(width, height, depth), getMaterial(wallColor, wallKind));
  body.position.set(0, height / 2, 0);
  body.castShadow = true;
  body.receiveShadow = true;
  dormer.add(body);

  // Corner trims
  for (const sx of [-1, 1]) {
    const post = new THREE.Mesh(new THREE.BoxGeometry(0.1, height, 0.1), getMaterial(trimColor, 'wood'));
    post.position.set(sx * (width / 2 + 0.01), height / 2, -depth / 2 - 0.01);
    dormer.add(post);
  }

  // Front triangular gable
  const gShape = new THREE.Shape();
  gShape.moveTo(-width / 2, 0);
  gShape.lineTo(width / 2, 0);
  gShape.lineTo(0, dRise);
  gShape.closePath();
  const gGeo = new THREE.ExtrudeGeometry(gShape, { depth: 0.14, bevelEnabled: false });
  gGeo.translate(0, 0, -0.07);
  const gMesh = new THREE.Mesh(gGeo, getMaterial(wallColor, wallKind));
  gMesh.position.set(0, height, -depth / 2 + 0.04);
  dormer.add(gMesh);

  // Twin pitched dormer roof planes + bargeboards + soft snow blanket
  const run = width / 2 + 0.22;
  const slopeLen = Math.sqrt(run * run + dRise * dRise);
  const pitch = Math.atan2(dRise, run);
  const roofDepth = depth + 0.34;
  const shingleMat = getMaterial(roofColor, 'shingle');
  const snowMat = getMaterial(0xf3f7fc, 'snow');
  const trimMat = getMaterial(trimColor, 'wood');

  for (const side of [-1, 1]) {
    const midX = side * (run / 2);
    const midY = height + dRise / 2;
    const slope = new THREE.Mesh(new THREE.BoxGeometry(slopeLen, 0.1, roofDepth), shingleMat);
    slope.position.set(midX, midY, -0.04);
    slope.rotation.z = -side * pitch;
    slope.castShadow = true;
    dormer.add(slope);

    const snow = new THREE.Mesh(new THREE.BoxGeometry(slopeLen * 0.98, 0.075, roofDepth * 0.97), snowMat);
    snow.position.set(midX + side * Math.sin(pitch) * 0.075, midY + Math.cos(pitch) * 0.075, -0.04);
    snow.rotation.z = -side * pitch;
    dormer.add(snow);

    const barge = new THREE.Mesh(new THREE.BoxGeometry(slopeLen + 0.06, 0.12, 0.08), trimMat);
    barge.position.set(midX, midY - 0.02, -depth / 2 - 0.18);
    barge.rotation.z = -side * pitch;
    dormer.add(barge);
  }
  const ridgeSnow = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.09, roofDepth, 8), snowMat);
  ridgeSnow.rotation.x = Math.PI / 2;
  ridgeSnow.position.set(0, height + dRise + 0.05, -0.04);
  dormer.add(ridgeSnow);

  // Recessed dormer window
  addWindow(dormer, 0, height * 0.5, -depth / 2 - 0.02, 0, shutterColor, width * 0.56, height * 0.68, false, false);
}

/** Builds a detailed, architecturally recessed warm glowing window with corbelled sill & panelled shutters. */
function addWindow(
  group: THREE.Group,
  x: number,
  y: number,
  z: number,
  rotationY: number,
  shutterColor: number,
  width = 1.04,
  height = 1.24,
  withFlowerBox = true,
  withShutters = true
) {
  const win = new THREE.Group();
  win.position.set(x, y, z);
  win.rotation.y = rotationY;
  group.add(win);

  const frameMat = getMaterial(0x4a3123, 'wood');
  const revealMat = getMaterial(0x2a1b13, 'wood');
  const sillMat = getMaterial(0x634532, 'wood');
  const snowMat = getMaterial(0xf3f7fc, 'snow');
  const shutterMat = getMaterial(shutterColor, 'wood');
  const shutterInnerMat = getMaterial(
    new THREE.Color(shutterColor).multiplyScalar(0.82).getHex(),
    'wood'
  );
  const mullionMat = getMaterial(0xf2e4c6, 'wood');

  // Deep architectural surround (separate jambs, head & recessed reveal so glass sits inside!)
  const casingDepth = 0.16;
  const jambW = 0.1;
  // Recessed backing box
  const backing = new THREE.Mesh(new THREE.BoxGeometry(width, height, 0.06), revealMat);
  backing.position.z = 0.02;
  win.add(backing);
  // Left & Right outer jambs
  for (const side of [-1, 1]) {
    const jamb = new THREE.Mesh(new THREE.BoxGeometry(jambW, height + 0.14, casingDepth), frameMat);
    jamb.position.set(side * (width / 2 + jambW / 2 - 0.01), 0, -0.02);
    jamb.castShadow = true;
    win.add(jamb);
  }
  // Top & bottom inner casing rails
  const topRail = new THREE.Mesh(new THREE.BoxGeometry(width + jambW * 2, 0.1, casingDepth), frameMat);
  topRail.position.set(0, height / 2 + 0.04, -0.02);
  win.add(topRail);

  // Glowing warm window pane recessed cleanly inside the casing
  const isArthurCabin = group.userData.houseId === 'crooked-cabin';
  const pane = new THREE.Mesh(
    new THREE.PlaneGeometry(width - 0.04, height - 0.04),
    isArthurCabin ? arthurCabinWindowMat : windowGlassMat
  );
  pane.position.z = -0.025;
  pane.rotation.y = Math.PI;
  win.add(pane);

  // Delicate 6-pane cottage muntin grid (1 vertical + 2 horizontal bars)
  const vBar = new THREE.Mesh(new THREE.BoxGeometry(0.045, height - 0.02, 0.035), mullionMat);
  vBar.position.z = -0.045;
  win.add(vBar);
  for (const hy of [-height * 0.16, height * 0.18]) {
    const hBar = new THREE.Mesh(new THREE.BoxGeometry(width - 0.02, 0.042, 0.035), mullionMat);
    hBar.position.set(0, hy, -0.045);
    win.add(hBar);
  }

  // Moulded projecting head lintel / architrave & soft snow cap
  const lintel = new THREE.Mesh(new THREE.BoxGeometry(width + 0.36, 0.11, 0.22), frameMat);
  lintel.position.set(0, height / 2 + 0.12, -0.06);
  lintel.castShadow = true;
  win.add(lintel);
  const topSnow = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.075, width + 0.3, 6), snowMat);
  topSnow.rotation.z = Math.PI / 2;
  topSnow.scale.set(1, 1, 1.35);
  topSnow.position.set(0, height / 2 + 0.19, -0.07);
  win.add(topSnow);

  // Projecting sill with twin small corbel brackets & snow pillow
  const sill = new THREE.Mesh(new THREE.BoxGeometry(width + 0.36, 0.11, 0.26), sillMat);
  sill.position.set(0, -height / 2 - 0.06, -0.08);
  sill.castShadow = true;
  win.add(sill);
  for (const cx of [-width * 0.38, width * 0.38]) {
    const corbel = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.14, 0.16), frameMat);
    corbel.position.set(cx, -height / 2 - 0.16, -0.06);
    win.add(corbel);
  }
  const sillSnow = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.07, width + 0.28, 6), snowMat);
  sillSnow.rotation.z = Math.PI / 2;
  sillSnow.scale.set(1, 1, 1.4);
  sillSnow.position.set(0, -height / 2 + 0.01, -0.14);
  win.add(sillSnow);

  // Panelled shutters with subtle handcrafted angle
  if (withShutters) {
    const shW = Math.min(0.36, width * 0.35);
    for (const side of [-1, 1]) {
      const shGroup = new THREE.Group();
      shGroup.position.set(side * (width / 2 + jambW + shW * 0.48), 0, -0.03);
      shGroup.rotation.y = side * -0.12;
      win.add(shGroup);

      const shFrame = new THREE.Mesh(new THREE.BoxGeometry(shW, height + 0.06, 0.065), shutterMat);
      shFrame.castShadow = true;
      shGroup.add(shFrame);
      const shPanel = new THREE.Mesh(new THREE.BoxGeometry(shW * 0.66, height * 0.78, 0.075), shutterInnerMat);
      shGroup.add(shPanel);
    }
  }

  // Evergreen winter window box with berries
  if (withFlowerBox) {
    const box = new THREE.Mesh(new THREE.BoxGeometry(width + 0.12, 0.2, 0.24), frameMat);
    box.position.set(0, -height / 2 - 0.22, -0.13);
    win.add(box);
    const pineMat = getMaterial(0x235e3e, 'pine');
    for (let i = -2; i <= 2; i++) {
      const tuft = new THREE.Mesh(sphereGeometry, pineMat);
      tuft.position.set(i * (width * 0.22), -height / 2 - 0.11, -0.15);
      tuft.scale.set(0.13, 0.11, 0.12);
      win.add(tuft);
    }
    const berryMat = getMaterial(0xc83232);
    for (const bx of [-0.26, 0, 0.26]) {
      const berry = new THREE.Mesh(sphereGeometry, berryMat);
      berry.position.set(bx, -height / 2 - 0.07, -0.24);
      berry.scale.setScalar(0.04);
      win.add(berry);
    }
  }

  // Soft warm golden glow outside window
  if (isArthurCabin) {
    const sprite = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: getGlowHaloTexture(),
        transparent: true,
        opacity: 0,
        depthWrite: false,
        blending: THREE.AdditiveBlending
      })
    );
    sprite.position.set(0, 0, -0.28);
    sprite.scale.set(2.5, 2.5, 1);
    sprite.visible = false;
    win.add(sprite);
    arthurCabinGlowSprites.push({ sprite, baseOpacity: 0.48 });
  } else {
    addGlowSprite(win, 0, 0, -0.28, 2.35, 0.38);
  }
}

/** Builds a detailed wrought-iron glowing yellow wall/porch lantern. */
function addLantern(group: THREE.Group, x: number, y: number, z: number, withPointLight = false): THREE.PointLight | undefined {
  const iron = getMaterial(0x1f2630, 'plain', 0, 0.45, 0.75);
  const glass = getMaterial(0xffdf80, 'plain', 2.4, 0.18);
  if (!houseEmissiveExtras.some(e => e.mat === glass)) {
    houseEmissiveExtras.push({ mat: glass, baseIntensity: 2.4, warmColor: new THREE.Color(0xffdf80) });
  }

  const cap = new THREE.Mesh(new THREE.ConeGeometry(0.18, 0.16, 8), iron);
  cap.position.set(x, y + 0.18, z);
  group.add(cap);

  const core = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.09, 0.24, 8), glass);
  core.position.set(x, y, z);
  group.add(core);

  const base = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.1, 0.06, 8), iron);
  base.position.set(x, y - 0.14, z);
  group.add(base);

  addGlowSprite(group, x, y, z, 1.85, 0.75);

  if (withPointLight) {
    const light = new THREE.PointLight(0xffcb63, 2.1, 11);
    light.position.set(x, y - 0.05, z);
    group.add(light);
    return light;
  }
  return undefined;
}

/** Adds festive draped warm-yellow fairy lights + translucent icicles along an eave line. */
function addEaveLightsAndIcicles(
  group: THREE.Group,
  start: THREE.Vector3,
  end: THREE.Vector3,
  bulbCount: number,
  withIcicles = true
) {
  const dist = start.distanceTo(end);
  const wirePoints: THREE.Vector3[] = [];
  for (let i = 0; i <= bulbCount; i++) {
    const t = i / bulbCount;
    const pt = start.clone().lerp(end, t);
    const swag = Math.sin(t * Math.PI * Math.max(2, Math.round(dist / 2.2))) * 0.08;
    pt.y -= Math.abs(swag);
    wirePoints.push(pt);
    if (i < bulbCount) {
      const bulb = new THREE.Mesh(bulbGeometry, yellowBulbMat);
      bulb.position.copy(pt);
      bulb.position.y -= 0.05;
      group.add(bulb);
      if (i % 3 === 1) addGlowSprite(group, pt.x, pt.y - 0.05, pt.z, 0.65, 0.32);
    }
    if (withIcicles && i % 2 === 0 && i > 0 && i < bulbCount) {
      const icicle = new THREE.Mesh(icicleGeometry, icicleMat);
      icicle.position.set(pt.x, start.y - 0.14 - ((i * 7) % 3) * 0.04, pt.z);
      icicle.rotation.x = Math.PI;
      icicle.scale.set(1, 0.75 + ((i * 5) % 4) * 0.22, 1);
      group.add(icicle);
    }
  }
  const wire = new THREE.Line(
    new THREE.BufferGeometry().setFromPoints(wirePoints),
    new THREE.LineBasicMaterial({ color: 0x1b222a })
  );
  group.add(wire);
}

/** Builds a detailed snowman with scarf, hat, coal buttons, and carrot nose. */
function addSnowman(group: THREE.Group, x: number, z: number, facing = 0) {
  const sm = new THREE.Group();
  sm.position.set(x, 0, z);
  sm.rotation.y = facing;
  group.add(sm);

  const snowMat = getMaterial(0xf4f8fc, 'snow', 0, 0.75);
  const coalMat = getMaterial(0x1b1e24, 'plain', 0, 0.8);
  const scarfMat = getMaterial(0xc63232, 'plain', 0, 0.78);
  const carrotMat = getMaterial(0xe87a24, 'plain', 0, 0.55);

  const bottom = new THREE.Mesh(sphereGeometry, snowMat);
  bottom.position.y = 0.44;
  bottom.scale.set(0.48, 0.44, 0.48);
  bottom.castShadow = true;
  sm.add(bottom);

  const mid = new THREE.Mesh(sphereGeometry, snowMat);
  mid.position.y = 1.02;
  mid.scale.set(0.35, 0.34, 0.35);
  mid.castShadow = true;
  sm.add(mid);

  const head = new THREE.Mesh(sphereGeometry, snowMat);
  head.position.y = 1.48;
  head.scale.set(0.24, 0.24, 0.24);
  head.castShadow = true;
  sm.add(head);

  const scarf = new THREE.Mesh(new THREE.TorusGeometry(0.24, 0.055, 10, 18), scarfMat);
  scarf.rotation.x = Math.PI / 2;
  scarf.position.y = 1.28;
  sm.add(scarf);
  const scarfTail = new THREE.Mesh(boxGeometry, scarfMat);
  scarfTail.position.set(0.18, 1.12, -0.22);
  scarfTail.scale.set(0.1, 0.34, 0.05);
  scarfTail.rotation.z = -0.2;
  sm.add(scarfTail);

  const carrot = new THREE.Mesh(new THREE.ConeGeometry(0.04, 0.22, 10), carrotMat);
  carrot.position.set(0, 1.48, -0.28);
  carrot.rotation.x = -Math.PI / 2;
  sm.add(carrot);

  for (const ex of [-0.08, 0.08]) {
    const eye = new THREE.Mesh(sphereGeometry, coalMat);
    eye.position.set(ex, 1.54, -0.21);
    eye.scale.setScalar(0.028);
    sm.add(eye);
  }
  for (const by of [0.92, 1.06, 1.18]) {
    const btn = new THREE.Mesh(sphereGeometry, coalMat);
    btn.position.set(0, by, -0.34);
    btn.scale.setScalar(0.032);
    sm.add(btn);
  }

  // Top hat
  const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.28, 0.04, 16), coalMat);
  brim.position.y = 1.69;
  sm.add(brim);
  const crown = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.19, 0.3, 16), coalMat);
  crown.position.y = 1.85;
  crown.castShadow = true;
  sm.add(crown);
  const band = new THREE.Mesh(new THREE.CylinderGeometry(0.185, 0.192, 0.06, 16), scarfMat);
  band.position.y = 1.74;
  sm.add(band);
}

let houseWreathCounter = 0;

/** Places a rich layered 3D Wreath using the shared Wreath builder with seeded style rotation. */
function addWreath(group: THREE.Group, x: number, y: number, z: number, scale = 1, styleIdx?: number) {
  const idx = styleIdx ?? houseWreathCounter++;
  const wreath = createWreath({
    position: [x, y, z],
    scale,
    style: pickWreathStyle(idx),
    seed: idx * 19 + Math.round(x * 7 + z * 11),
    frontPlusZ: false
  });
  group.add(wreath);
}

function buildFence(
  group: THREE.Group,
  solids: SolidRegistry,
  width: number,
  depth: number,
  style: 'picket' | 'rail' | 'stone',
  houseLights: THREE.PointLight[]
) {
  const color = style === 'picket' ? 0xefe9db : style === 'rail' ? 0x62432f : 0x7d8287;
  const kind: MaterialKind = style === 'stone' ? 'stone' : 'wood';
  const yardWidth = width + 2.4;
  const yardDepth = depth + 2.4;
  const frontZ = -yardDepth / 2;
  const segments: Array<{ x: number; z: number; run: number; axis: 'x' | 'z' }> = [
    { x: -yardWidth / 2, z: 0, run: yardDepth, axis: 'z' },
    { x: yardWidth / 2, z: 0, run: yardDepth, axis: 'z' },
    { x: 0, z: yardDepth / 2, run: yardWidth, axis: 'x' },
    { x: -yardWidth / 4 - 0.75, z: frontZ, run: yardWidth / 2 - 1.5, axis: 'x' },
    { x: yardWidth / 4 + 0.75, z: frontZ, run: yardWidth / 2 - 1.5, axis: 'x' }
  ];

  const dummy = new THREE.Object3D();
  const seed = Math.abs(Math.round(group.position.x * 37 + group.position.z * 19));
  const fenceMat = getMaterial(color, kind);
  const snowMat = getMaterial(0xf0f5fb, 'snow');

  for (const segment of segments) {
    const { x: cx, z: cz, run, axis } = segment;
    const alongZ = axis === 'z';
    const count =
      style === 'picket'
        ? Math.max(2, Math.floor(run / 0.45))
        : style === 'stone'
          ? Math.max(2, Math.ceil(run / 0.8))
          : Math.max(2, Math.floor(run / 1.7));

    const instances = new THREE.InstancedMesh(boxGeometry, fenceMat, count);
    const tips = style === 'picket' ? new THREE.InstancedMesh(coneGeometry, fenceMat, count) : undefined;
    instances.castShadow = true;
    instances.receiveShadow = true;
    if (tips) tips.castShadow = true;

    for (let i = 0; i < count; i++) {
      const t = count === 1 ? 0.5 : i / (count - 1);
      const along = (t - 0.5) * run;
      const x = cx + (alongZ ? 0 : along);
      const z = cz + (alongZ ? along : 0);
      const height = style === 'picket' ? 0.9 + ((seed + i * 7) % 5) * 0.02 : 0.88;
      dummy.position.set(x, height / 2, z);
      dummy.rotation.set(0, 0, 0);
      const blockLength = run / count + 0.04;
      dummy.scale.set(
        style === 'stone' ? (alongZ ? 0.5 : blockLength) : style === 'picket' ? 0.12 : 0.18,
        height,
        style === 'stone' ? (alongZ ? blockLength : 0.44) : 0.18
      );
      dummy.updateMatrix();
      instances.setMatrixAt(i, dummy.matrix);
      if (tips) {
        dummy.position.y = height + 0.08;
        dummy.scale.set(0.85, 0.9, 0.85);
        dummy.updateMatrix();
        tips.setMatrixAt(i, dummy.matrix);
      }
    }
    group.add(instances);
    if (tips) group.add(tips);

    const segmentCenter = new THREE.Vector3(cx, 0.45, cz)
      .applyAxisAngle(new THREE.Vector3(0, 1, 0), group.rotation.y)
      .add(group.position);
    solids.addBox(segmentCenter, new THREE.Vector3(alongZ ? 0.34 : run, 0.95, alongZ ? run : 0.34), group.rotation.y);

    if (style !== 'stone') {
      for (const y of style === 'picket' ? [0.24, 0.74] : [0.28, 0.62, 0.88]) {
        const rail = new THREE.Mesh(boxGeometry, getMaterial(style === 'picket' ? 0xded7c8 : 0x6b4b35, 'wood'));
        rail.position.set(cx, y, cz);
        rail.scale.set(alongZ ? 0.14 : run, 0.11, alongZ ? run : 0.14);
        rail.castShadow = true;
        group.add(rail);
      }
    }
    const snow = new THREE.Mesh(boxGeometry, snowMat);
    snow.position.set(cx, 0.98, cz);
    snow.scale.set(alongZ ? 0.24 : run, 0.09, alongZ ? run : 0.24);
    snow.receiveShadow = true;
    group.add(snow);
  }

  // Corner posts
  for (const x of [-yardWidth / 2, yardWidth / 2]) {
    for (const z of [-yardDepth / 2, yardDepth / 2]) {
      localBox(group, [x, 0.6, z], [0.28, 1.2, 0.28], style === 'picket' ? 0xe4ddd0 : color, true, kind);
      localBox(group, [x, 1.24, z], [0.34, 0.08, 0.34], 0xf3f7fc, false, 'snow');
    }
  }

  // Finished front garden archway with twin glowing yellow gate lanterns & pine garland
  const frontCenter = -yardDepth / 2;
  for (const x of [-1.55, 1.55]) {
    localBox(group, [x, 1.05, frontCenter], [0.24, 2.1, 0.24], style === 'stone' ? 0x684834 : color, true, 'wood');
    addLantern(group, x, 2.25, frontCenter, false);
  }
  localBox(group, [0, 2.12, frontCenter], [3.45, 0.2, 0.28], style === 'picket' ? 0xf2ece0 : 0x5c3e2c, false, 'wood');
  localBox(group, [0, 2.26, frontCenter], [3.52, 0.09, 0.32], 0xf3f7fc, false, 'snow');

  // Evergreen garland & yellow fairy bulbs across the yard archway
  const pineMat = getMaterial(0x215d3b, 'pine');
  for (let i = -5; i <= 5; i++) {
    const t = i / 5;
    const gx = t * 1.48;
    const gy = 2.02 - (1 - t * t) * 0.12;
    const puff = new THREE.Mesh(sphereGeometry, pineMat);
    puff.position.set(gx, gy, frontCenter - 0.12);
    puff.scale.set(0.2, 0.14, 0.14);
    group.add(puff);
    if (i % 2 === 0) {
      const bulb = new THREE.Mesh(bulbGeometry, yellowBulbMat);
      bulb.position.set(gx, gy - 0.06, frontCenter - 0.22);
      bulb.scale.setScalar(0.8);
      group.add(bulb);
    }
  }

  // Front fence yellow lights
  addEaveLightsAndIcicles(
    group,
    new THREE.Vector3(-yardWidth / 2 + 0.2, 0.96, frontCenter - 0.12),
    new THREE.Vector3(-1.65, 0.96, frontCenter - 0.12),
    5,
    false
  );
  addEaveLightsAndIcicles(
    group,
    new THREE.Vector3(1.65, 0.96, frontCenter - 0.12),
    new THREE.Vector3(yardWidth / 2 - 0.2, 0.96, frontCenter - 0.12),
    5,
    false
  );

  // Keep yard archway visually bright with glow halos (no extra PointLights to cap GPU light count)
  void houseLights;
}

function addArchetype(group: THREE.Group, house: HouseLayout, houseLights: THREE.PointLight[]) {
  const w = house.width;
  const d = house.depth;
  const h = house.height;
  const front = -d / 2;

  switch (house.id) {
    case 'baker': {
      // Striped red-and-cream bakery awning with side support brackets above display window
      const awningTex = getStripedAwningTexture('#b8342d', '#f7edd4');
      const awning = new THREE.Mesh(
        new THREE.BoxGeometry(2.3, 0.12, 0.92),
        new THREE.MeshStandardMaterial({ map: awningTex, roughness: 0.72 })
      );
      awning.position.set(w * 0.28, 2.72, front - 0.48);
      awning.rotation.x = -0.32;
      awning.castShadow = true;
      group.add(awning);
      for (const bx of [-0.95, 0.95]) {
        localBox(group, [w * 0.28 + bx, 2.48, front - 0.34], [0.06, 0.06, 0.68], 0x202731, false, 'plain', 0, 0.48);
      }
      // Front-gable bakery attic window
      addWindow(group, 0, h + 0.92, front - 0.14, 0, shutterColorByHouse.baker, 0.96, 0.92, false, false);

      // Bakery display shelf with golden loaves & pies
      localBox(group, [w * 0.28, 1.4, front - 0.26], [1.65, 0.12, 0.42], 0x633f28, false, 'wood');
      for (let i = 0; i < 3; i++) {
        localSphere(group, [w * 0.28 - 0.42 + i * 0.42, 1.54, front - 0.32], [0.19, 0.11, 0.12], 0xd29142);
      }

      // Hanging wooden BAKERY sign on wrought-iron bracket
      localBox(group, [w * 0.36, 3.35, front - 0.55], [0.06, 0.06, 1.0], 0x202731);
      const signTex = createSignTexture('BAKERY', 'Fresh Bread & Pies', '#5c2c20', '#fff0c8', '#eab863');
      const signMesh = new THREE.Mesh(
        new THREE.BoxGeometry(1.55, 0.48, 0.08),
        new THREE.MeshStandardMaterial({ map: signTex, roughness: 0.55 })
      );
      signMesh.position.set(w * 0.36, 3.08, front - 0.85);
      signMesh.castShadow = true;
      group.add(signMesh);

      // Cozy wooden flour barrels by front corner
      localCylinder(group, [-w * 0.38, 0.44, front - 0.6], 0.32, 0.3, 0.86, 0x7c5032, false, 'wood');
      localCylinder(group, [-w * 0.38 + 0.62, 0.38, front - 0.55], 0.26, 0.24, 0.74, 0x6d452a, false, 'wood');
      break;
    }

    case 'family': {
      // Grand second-floor wooden balcony with structural timber corbel brackets & snow-capped rail
      const balcW = w * 0.62;
      localBox(group, [0, 3.35, front - 0.62], [balcW, 0.18, 1.12], 0x5c3c28, false, 'wood');
      for (const bx of [-balcW * 0.42, -balcW * 0.15, balcW * 0.15, balcW * 0.42]) {
        localBox(group, [bx, 3.06, front - 0.46], [0.12, 0.12, 0.82], 0x4c3020, false, 'wood', 0, -0.58);
      }
      localBox(group, [0, 4.18, front - 1.12], [balcW, 0.1, 0.12], 0xe8ddc6, false, 'wood');
      localBox(group, [0, 4.26, front - 1.12], [balcW + 0.04, 0.06, 0.14], 0xf3f7fc, false, 'snow');
      for (let i = -4; i <= 4; i++) {
        localBox(group, [i * (balcW * 0.115), 3.78, front - 1.12], [0.065, 0.76, 0.065], 0xe8ddc6, false, 'wood');
      }
      for (const side of [-1, 1]) {
        localBox(group, [side * balcW * 0.48, 3.78, front - 0.62], [0.1, 0.82, 1.06], 0x5c3c28, false, 'wood');
      }
      // Upper-story windows
      addWindow(group, -w * 0.24, 4.65, front - 0.14, 0, shutterColorByHouse.family, 0.96, 1.14, false, true);
      addWindow(group, w * 0.24, 4.65, front - 0.14, 0, shutterColorByHouse.family, 0.96, 1.14, false, true);
      // True pitched-gable roof dormer on the front slope
      addPitchedDormer(
        group,
        0,
        h + 0.35,
        -d * 0.24,
        0,
        1.85,
        1.15,
        1.65,
        house.wall,
        'plaster',
        house.roof,
        0x523626,
        shutterColorByHouse.family
      );
      addSnowman(group, w * 0.38, front - 0.65, 0.3);
      break;
    }

    case 'crooked-cabin': {
      // Cozy front-gable loft window (toggleable with Arthur's home warmth!)
      addWindow(group, 0, h + 0.82, front - 0.14, 0, shutterColorByHouse['crooked-cabin'], 0.86, 0.82, false, false);
      // Covered firewood stack along the front corner
      localBox(group, [w * 0.32, 0.52, front - 0.52], [1.65, 0.08, 0.56], 0x563928, false, 'wood');
      localBox(group, [w * 0.32, 1.28, front - 0.52], [1.75, 0.1, 0.68], 0x563928, false, 'wood', 0, -0.15);
      localBox(group, [w * 0.32, 1.37, front - 0.52], [1.78, 0.07, 0.7], 0xf3f7fc, false, 'snow', 0, -0.15);
      for (let row = 0; row < 3; row++) {
        for (let col = 0; col < 5; col++) {
          const log = new THREE.Mesh(
            new THREE.CylinderGeometry(0.11, 0.11, 0.52, 10),
            getMaterial(row % 2 ? 0x6b442b : 0x7d5336, 'wood')
          );
          log.rotation.x = Math.PI / 2;
          log.position.set(w * 0.32 - 0.52 + col * 0.26, 0.66 + row * 0.19, front - 0.52);
          group.add(log);
        }
      }
      // Crooked rustic lamp post inside front yard
      localBox(group, [-w * 0.38, 1.25, front - 0.72], [0.14, 2.5, 0.14], 0x553827, false, 'wood', 0, -0.08);
      localBox(group, [-w * 0.38, 2.38, front - 0.92], [0.1, 0.1, 0.55], 0x553827, false, 'wood');
      addLantern(group, -w * 0.38, 2.15, front - 1.12, false);
      break;
    }

    case 'blue-shutter': {
      // Front-gable loft window + cream timber collar trim on Rashia's House
      addWindow(group, 0, h + 0.95, front - 0.14, 0, shutterColorByHouse['blue-shutter'], 0.98, 0.92, false, true);
      for (const side of [-1, 1]) {
        const light = addLantern(group, side * 1.28, 2.42, front - 0.92, false);
        if (light) houseLights.push(light);
      }

      // Attached lean-to Kitchen Wing tucked seamlessly under the north (-X) eave!
      const wingW = 3.5;
      const wingD = 4.6;
      const wingH = 2.65;
      const wingRise = 0.92;
      const wingX = -w * 0.5 - wingW * 0.5 + 0.14;
      const wingZ = 0.25;
      localBox(group, [wingX, wingH / 2, wingZ], [wingW, wingH, wingD], house.wall, true, 'plaster');
      localBox(group, [wingX, 0.26, wingZ], [wingW + 0.24, 0.52, wingD + 0.24], 0x7b8085, false, 'stone');
      // Corner timber posts on the kitchen wing
      for (const sz of [-1, 1]) {
        localBox(group, [wingX - wingW / 2 - 0.02, wingH / 2, wingZ + sz * (wingD / 2 + 0.02)], [0.16, wingH, 0.16], 0xf2ece0, false, 'wood');
      }
      // Solid triangular sloped end-gables closing the wedge under the lean-to roof!
      addShedGable(group, wingX, wingH, wingZ - wingD / 2 + 0.08, wingW, wingRise, 'right', house.wall, 'plaster', 0.22);
      addShedGable(group, wingX, wingH, wingZ + wingD / 2 - 0.08, wingW, wingRise, 'right', house.wall, 'plaster', 0.22);

      // Sloped lean-to shingle roof tie-in + snow blanket + fascia edge
      const wSlopeLen = Math.sqrt((wingW + 0.45) ** 2 + wingRise ** 2);
      const wPitch = Math.atan2(wingRise, wingW + 0.45);
      const wingRoof = new THREE.Mesh(
        new THREE.BoxGeometry(wSlopeLen, 0.14, wingD + 0.48),
        getMaterial(house.roof, 'shingle')
      );
      wingRoof.position.set(wingX - 0.1, wingH + wingRise / 2 + 0.04, wingZ);
      wingRoof.rotation.z = wPitch;
      wingRoof.castShadow = true;
      wingRoof.receiveShadow = true;
      group.add(wingRoof);

      const wingSnow = new THREE.Mesh(
        new THREE.BoxGeometry(wSlopeLen * 0.98, 0.1, wingD + 0.5),
        getMaterial(0xf2f7fc, 'snow')
      );
      wingSnow.position.set(
        wingX - 0.1 - Math.sin(wPitch) * 0.11,
        wingH + wingRise / 2 + 0.04 + Math.cos(wPitch) * 0.11,
        wingZ
      );
      wingSnow.rotation.z = wPitch;
      group.add(wingSnow);

      // Recessed Kitchen lean-to window (glows warm golden when the stove is lit!)
      const kwFrame = new THREE.Mesh(new THREE.BoxGeometry(1.12, 1.12, 0.14), getMaterial(0x523726, 'wood'));
      kwFrame.position.set(wingX, 1.58, wingZ - wingD / 2 - 0.04);
      group.add(kwFrame);
      const kwSill = new THREE.Mesh(new THREE.BoxGeometry(1.26, 0.1, 0.22), getMaterial(0x634532, 'wood'));
      kwSill.position.set(wingX, 1.0, wingZ - wingD / 2 - 0.08);
      group.add(kwSill);
      const kwPane = new THREE.Mesh(new THREE.PlaneGeometry(0.92, 0.92), rashiaKitchenWindowMat);
      kwPane.position.set(wingX, 1.58, wingZ - wingD / 2 - 0.12);
      kwPane.rotation.y = Math.PI;
      group.add(kwPane);
      const kwHalo = new THREE.Sprite(
        new THREE.SpriteMaterial({
          map: getGlowHaloTexture('rgba(255,214,128,0.65)', 'rgba(255,168,68,0.16)'),
          transparent: true,
          opacity: 0,
          depthWrite: false,
          blending: THREE.AdditiveBlending
        })
      );
      kwHalo.position.set(wingX, 1.58, wingZ - wingD / 2 - 0.3);
      kwHalo.scale.set(2.4, 2.4, 1);
      kwHalo.visible = false;
      group.add(kwHalo);
      rashiaKitchenGlowSprites.push({ sprite: kwHalo, baseOpacity: 0.62 });

      // Cast-iron stovepipe poking through the lean-to roof (smoke starts rising when stove is lit!)
      localCylinder(group, [wingX - 0.35, wingH + 1.1, wingZ - 0.5], 0.14, 0.16, 1.85, 0x262c34, false, 'plain', 10);
      localCylinder(group, [wingX - 0.35, wingH + 2.08, wingZ - 0.5], 0.24, 0.04, 0.16, 0x262c34, false, 'plain', 10);

      // Decorative back door on rear (+Z) wall of kitchen wing
      localBox(group, [wingX, 1.05, wingZ + wingD / 2 + 0.05], [0.96, 1.92, 0.1], 0x4f3524, false, 'wood');

      // Covered woodpile beside lean-to front corner
      localBox(group, [wingX - 0.5, 0.92, wingZ - wingD / 2 - 0.48], [1.4, 0.08, 0.58], 0x5c3e28, false, 'wood');
      for (let row = 0; row < 3; row++) {
        for (let col = 0; col < 4; col++) {
          localCylinder(
            group,
            [wingX - 0.95 + col * 0.28, 0.22 + row * 0.18, wingZ - wingD / 2 - 0.48],
            0.09,
            0.09,
            0.46,
            row % 2 ? 0x6b452a : 0x7e5435,
            false,
            'wood',
            8
          );
        }
      }
      // Wooden rain barrel & small snow-covered vegetable bed beside the wing
      localCylinder(group, [wingX + 1.05, 0.44, wingZ - wingD / 2 - 0.45], 0.34, 0.3, 0.86, 0x69462d, false, 'wood', 12);
      localBox(group, [wingX - wingW / 2 - 0.85, 0.14, wingZ + 0.4], [1.35, 0.24, 2.3], 0x61422c, false, 'wood');
      localBox(group, [wingX - wingW / 2 - 0.85, 0.27, wingZ + 0.4], [1.22, 0.08, 2.15], 0xedf4fb, false, 'snow');
      break;
    }

    case 'stone': {
      // Smooth high-poly circular stone corner turret with stone cornice ring, conical snow-capped roof & glowing turret window
      const tx = -w / 2 - 0.05;
      const tz = -d / 2 - 0.05;
      localCylinder(group, [tx, h * 0.58, tz], 1.38, 1.46, h * 1.16, 0x858a8e, true, 'stone', 24);
      localCylinder(group, [tx, h * 1.16, tz], 1.5, 1.44, 0.18, 0x5f666e, false, 'stone', 24);
      const turretRoof = new THREE.Mesh(
        new THREE.ConeGeometry(1.74, 2.55, 24),
        getMaterial(0x324257, 'shingle')
      );
      turretRoof.position.set(tx, h * 1.16 + 1.32, tz);
      turretRoof.castShadow = true;
      group.add(turretRoof);
      const turretSnow = new THREE.Mesh(
        new THREE.ConeGeometry(1.56, 1.85, 24),
        getMaterial(0xf3f7fc, 'snow')
      );
      turretSnow.position.set(tx, h * 1.16 + 1.66, tz);
      group.add(turretSnow);

      // Glowing turret window facing forward-left
      addWindow(group, tx, h * 0.72, tz - 1.44, 0, shutterColorByHouse.stone, 0.74, 0.98, false, false);
      break;
    }

    case 'farmhouse': {
      // Finished attached timber barn wing with fully enclosed sloped end-gables & snow cap
      const barnW = w * 0.42;
      const barnD = d * 0.78;
      const barnH = 2.55;
      const barnRise = 0.85;
      const barnX = w * 0.5 + barnW / 2 - 0.12;
      localBox(group, [barnX, barnH / 2, 0.2], [barnW, barnH, barnD], 0x7d4c32, true, 'wood');
      localBox(group, [barnX, 0.24, 0.2], [barnW + 0.22, 0.48, barnD + 0.22], 0x7d8084, false, 'stone');
      // Solid triangular end-gables closing the sloped roof wedge
      addShedGable(group, barnX, barnH, 0.2 - barnD / 2 + 0.08, barnW, barnRise, 'left', 0x7d4c32, 'wood', 0.22);
      addShedGable(group, barnX, barnH, 0.2 + barnD / 2 - 0.08, barnW, barnRise, 'left', 0x7d4c32, 'wood', 0.22);

      const bSlopeLen = Math.sqrt((barnW + 0.42) ** 2 + barnRise ** 2);
      const bPitch = Math.atan2(barnRise, barnW + 0.42);
      const barnRoof = new THREE.Mesh(
        new THREE.BoxGeometry(bSlopeLen, 0.14, barnD + 0.46),
        getMaterial(0x5c3c29, 'shingle')
      );
      barnRoof.position.set(barnX + 0.08, barnH + barnRise / 2 + 0.04, 0.2);
      barnRoof.rotation.z = -bPitch;
      barnRoof.castShadow = true;
      group.add(barnRoof);
      const barnSnow = new THREE.Mesh(
        new THREE.BoxGeometry(bSlopeLen * 0.98, 0.1, barnD + 0.48),
        getMaterial(0xf3f7fc, 'snow')
      );
      barnSnow.position.set(
        barnX + 0.08 + Math.sin(bPitch) * 0.11,
        barnH + barnRise / 2 + 0.04 + Math.cos(bPitch) * 0.11,
        0.2
      );
      barnSnow.rotation.z = -bPitch;
      group.add(barnSnow);

      // Barn cross-braced double doors on front
      localBox(group, [barnX, 1.15, 0.2 - barnD / 2 - 0.06], [1.7, 2.05, 0.1], 0x5c3422, false, 'wood');
      localBox(group, [barnX, 1.15, 0.2 - barnD / 2 - 0.12], [1.55, 0.1, 0.06], 0xebdec4, false, 'wood', 0, 0);
      addLantern(group, barnX, 2.38, 0.2 - barnD / 2 - 0.22, false);

      // Hay bales & rustic wooden wagon wheel
      localCylinder(group, [-w * 0.34, 0.42, front - 0.75], 0.45, 0.45, 0.75, 0xcfa95c, false, 'plain', 16);
      const wheel = new THREE.Mesh(new THREE.TorusGeometry(0.55, 0.06, 10, 20), getMaterial(0x634129, 'wood'));
      wheel.position.set(barnX + barnW * 0.25, 0.58, 0.2 - barnD / 2 - 0.18);
      group.add(wheel);
      break;
    }

    case 'red-roof': {
      // Twin pitched-gable front roof dormers for storybook cottage charm!
      for (const dx of [-w * 0.24, w * 0.24]) {
        addPitchedDormer(
          group,
          dx,
          h + 0.28,
          -d * 0.24,
          0,
          1.48,
          0.95,
          1.4,
          house.wall,
          'plaster',
          house.roof,
          0x523626,
          shutterColorByHouse['red-roof']
        );
      }
      // Snowman + festive glowing pine bushes cleanly inside the yard
      addSnowman(group, -w * 0.36, front - 0.65, -0.35);
      for (const side of [-1, 1]) {
        const bush = new THREE.Mesh(new THREE.ConeGeometry(0.46, 1.18, 14), getMaterial(0x1f5e3c, 'pine'));
        bush.position.set(side * 1.95, 0.6, front - 0.58);
        bush.castShadow = true;
        group.add(bush);
        for (let b = 0; b < 5; b++) {
          const a = b * 1.3;
          const bulb = new THREE.Mesh(bulbGeometry, yellowBulbMat);
          bulb.position.set(side * 1.95 + Math.cos(a) * 0.32, 0.38 + b * 0.17, front - 0.58 + Math.sin(a) * 0.32);
          bulb.scale.setScalar(0.75);
          group.add(bulb);
        }
      }
      break;
    }

    case 'attic-swing': {
      // Glowing attic gable window nestled properly inside the front gable!
      addWindow(group, 0, h + 1.05, front - 0.14, 0, shutterColorByHouse['attic-swing'], 1.12, 1.02, false, true);
      // Full A-frame wooden garden swing nestled in the side yard
      const sx = w / 2 + 0.65;
      const sz = -0.4;
      for (const side of [-0.72, 0.72]) {
        localBox(group, [sx - 0.28, 1.18, sz + side], [0.1, 2.4, 0.1], 0x5c3e2b, false, 'wood', 0, 0);
        localBox(group, [sx + 0.28, 1.18, sz + side], [0.1, 2.4, 0.1], 0x5c3e2b, false, 'wood', 0, 0);
      }
      localBox(group, [sx, 2.34, sz], [0.14, 0.14, 1.7], 0x5c3e2b, false, 'wood');
      localBox(group, [sx, 2.44, sz], [0.18, 0.08, 1.74], 0xf3f7fc, false, 'snow');
      for (const side of [-0.42, 0.42]) {
        localBox(group, [sx, 1.44, sz + side], [0.03, 1.72, 0.03], 0xd9c39b);
      }
      localBox(group, [sx, 0.56, sz], [0.42, 0.09, 1.04], 0x875d3c, false, 'wood');
      localBox(group, [sx - 0.18, 0.82, sz], [0.08, 0.4, 1.04], 0x875d3c, false, 'wood');
      break;
    }

    case 'sindhu': {
      // Iconic grand circular glowing stained/amber window on the right front wall
      const wx = w * 0.29;
      const wy = 2.65;
      const wz = front - 0.22;
      const roundFrame = new THREE.Mesh(new THREE.TorusGeometry(1.32, 0.16, 14, 32), getMaterial(0x5d3927, 'wood'));
      roundFrame.position.set(wx, wy, wz);
      roundFrame.castShadow = true;
      group.add(roundFrame);

      const glowPaneMat = new THREE.MeshStandardMaterial({
        color: 0xffebb0,
        map: getWarmWindowTexture(),
        emissive: 0xffb83d,
        emissiveMap: getWarmWindowTexture(),
        emissiveIntensity: 1.9,
        side: THREE.DoubleSide
      });
      houseEmissiveExtras.push({ mat: glowPaneMat, baseIntensity: 1.9, warmColor: new THREE.Color(0xffebb0) });
      const glowPane = new THREE.Mesh(
        new THREE.CircleGeometry(1.24, 32),
        glowPaneMat
      );
      glowPane.position.set(wx, wy, wz - 0.04);
      glowPane.rotation.y = Math.PI;
      group.add(glowPane);

      // Decorative radial spokes inside the round window
      for (let i = 0; i < 4; i++) {
        const spoke = new THREE.Mesh(new THREE.BoxGeometry(2.44, 0.07, 0.08), getMaterial(0x5d3927, 'wood'));
        spoke.position.set(wx, wy, wz - 0.06);
        spoke.rotation.z = (i * Math.PI) / 4;
        group.add(spoke);
      }
      addGlowSprite(group, wx, wy, wz - 0.35, 5.4, 0.62);

      // Cozy front dormer on Sindhu's roof
      localBox(group, [0, h + 0.72, -d * 0.25], [2.4, 1.35, 1.8], 0x996c50, false, 'wood');
      localBox(group, [0, h + 1.48, -d * 0.25], [2.8, 0.2, 2.2], 0x6b473f, false, 'shingle');
      localBox(group, [0, h + 1.6, -d * 0.25], [2.85, 0.12, 2.24], 0xf3f7fc, false, 'snow');
      addWindow(group, 0, h + 0.72, -d * 0.25 - 0.92, 0, shutterColorByHouse.sindhu, 1.05, 0.85, false);

      // FULLY FINISHED INTERIOR CEILING, RAFTERS, RUG, CHANDELIER & COZY DETAILS
      // Warm timber ceiling so looking up inside Sindhu's cottage feels completely enclosed
      localBox(group, [0, h - 0.06, 0], [w - 0.2, 0.16, d - 0.2], 0x6b4832, false, 'wood', 0, 0, 0, false);
      for (let rz = -d * 0.35; rz <= d * 0.35; rz += d * 0.23) {
        localBox(group, [0, h - 0.28, rz], [w - 0.3, 0.28, 0.24], 0x4b2f1f, false, 'wood', 0, 0, 0, false);
      }

      // Cozy woven festive red-and-gold rug inside the cottage
      localBox(group, [0, 0.095, 1.2], [5.8, 0.03, 5.4], 0x8f2c2a, false, 'plain', 0, 0, 0, false);
      localBox(group, [0, 0.1, 1.2], [5.3, 0.032, 4.9], 0xc99c4e, false, 'plain', 0, 0, 0, false);
      localBox(group, [0, 0.102, 1.2], [4.95, 0.034, 4.55], 0x7c2322, false, 'plain', 0, 0, 0, false);

      // Hanging brass chandelier inside the cottage
      localCylinder(group, [0, h - 0.75, -0.4], 0.04, 0.04, 1.2, 0x3b2a1e, false, 'plain', 10);
      const chandRing = new THREE.Mesh(
        new THREE.TorusGeometry(0.85, 0.055, 10, 24),
        getMaterial(0xd8ae56, 'plain', 0, 0.28, 0.78)
      );
      chandRing.rotation.x = Math.PI / 2;
      chandRing.position.set(0, h - 1.35, -0.4);
      group.add(chandRing);
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2;
        const cx = Math.cos(a) * 0.85;
        const cz = -0.4 + Math.sin(a) * 0.85;
        localCylinder(group, [cx, h - 1.22, cz], 0.035, 0.04, 0.2, 0xfff3d4, false, 'plain', 10);
        const flame = new THREE.Mesh(bulbGeometry, yellowBulbMat);
        flame.position.set(cx, h - 1.08, cz);
        flame.scale.set(0.75, 1.1, 0.75);
        group.add(flame);
      }
      const interiorWarmth = new THREE.PointLight(0xffc96b, 3.2, 18);
      interiorWarmth.position.set(0, h - 1.5, -0.4);
      group.add(interiorWarmth);
      houseLights.push(interiorWarmth);
      break;
    }
  }
}

export function buildHouse(scene: THREE.Scene, solids: SolidRegistry, house: HouseLayout): HouseLandmark {
  const group = new THREE.Group();
  group.position.set(house.position[0], 0, house.position[1]);
  group.rotation.y = house.rotation;
  group.userData.solids = solids;
  group.userData.houseId = house.id;
  scene.add(group);

  const w = house.width;
  const d = house.depth;
  const h = house.height;
  const front = -d / 2;
  const wallThickness = 0.34;
  const wallKind = wallSurfaceKind[house.id];
  const shutterColor = shutterColorByHouse[house.id];
  const houseLights: THREE.PointLight[] = [];
  const smokePuffs: Array<{ puffs: THREE.Mesh[]; origin: THREE.Vector3 }> = [];

  // Grounded stone foundation plinth + chamfered water-table ledge & warm wood floor
  localBox(group, [0, 0.26, 0], [w + 0.44, 0.52, d + 0.44], 0x80858a, false, 'stone');
  localBox(group, [0, 0.54, 0], [w + 0.52, 0.09, d + 0.52], 0x959aa0, false, 'stone');
  localBox(group, [0, 0.04, 0], [w - 0.1, 0.08, d - 0.1], 0x7c5538, false, 'wood');

  // Solid perimeter walls (Back, Left, Right) — exact collision boxes preserved!
  localBox(group, [0, h / 2, d / 2], [w, h, wallThickness], house.wall, true, wallKind);
  localBox(group, [-w / 2, h / 2, 0], [wallThickness, h, d], house.wall, true, wallKind);
  localBox(group, [w / 2, h / 2, 0], [wallThickness, h, d], house.wall, true, wallKind);

  // Finished front wall with exact doorway opening centered at x = 0 (width 1.12, height 1.92)
  const doorHalfW = 0.56;
  const doorH = 1.92;
  const sideWallW = Math.max(0.5, w / 2 - doorHalfW);
  localBox(group, [-(doorHalfW + sideWallW / 2), h / 2, front], [sideWallW, h, wallThickness], house.wall, true, wallKind);
  localBox(group, [doorHalfW + sideWallW / 2, h / 2, front], [sideWallW, h, wallThickness], house.wall, true, wallKind);
  localBox(group, [0, doorH + (h - doorH) / 2, front], [doorHalfW * 2 + 0.08, h - doorH, wallThickness], house.wall, true, wallKind);

  // Material-appropriate architectural wall framing (stone quoins for masonry houses; warm timber framing for plaster/wood)
  const trimColor = house.id === 'blue-shutter' ? 0xebe3d3 : house.id === 'red-roof' ? 0x5c3a28 : 0x563928;
  const isMasonryHouse = wallKind === 'stone' || wallKind === 'brick';
  if (isMasonryHouse) {
    // Dressed alternating stone corner quoins on all 4 corners
    const quoinCount = Math.max(5, Math.floor((h - 0.6) / 0.55));
    const qStep = (h - 0.65) / quoinCount;
    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) {
        for (let qi = 0; qi < quoinCount; qi++) {
          const longX = qi % 2 === 0;
          const qy = 0.72 + qi * qStep;
          localBox(
            group,
            [sx * (w / 2 + 0.02), qy, sz * (d / 2 + 0.02)],
            [longX ? 0.34 : 0.22, qStep * 0.76, longX ? 0.22 : 0.34],
            wallKind === 'brick' ? 0xc2b7a6 : 0x93989e,
            false,
            'stone'
          );
        }
      }
    }
    // Continuous stone string-course cornice band around all 4 walls
    localBox(group, [0, h - 0.1, front - 0.12], [w + 0.26, 0.16, 0.14], 0x9ea3a8, false, 'stone');
    localBox(group, [0, h - 0.1, d / 2 + 0.12], [w + 0.26, 0.16, 0.14], 0x9ea3a8, false, 'stone');
    localBox(group, [-w / 2 - 0.12, h - 0.1, 0], [0.14, 0.16, d + 0.26], 0x9ea3a8, false, 'stone');
    localBox(group, [w / 2 + 0.12, h - 0.1, 0], [0.14, 0.16, d + 0.26], 0x9ea3a8, false, 'stone');
  } else {
    // Refined timber corner posts (proportional 0.18m, not bulky dark blocks)
    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) {
        localBox(group, [sx * (w / 2 + 0.03), h / 2, sz * (d / 2 + 0.03)], [0.18, h + 0.04, 0.18], trimColor, false, 'wood');
      }
    }
    // Continuous horizontal timber belt courses around ALL 4 walls (eave plate + mid-story band on taller houses)
    const beltHeights = h > 5.0 ? [3.22, h - 0.08] : [h - 0.08];
    for (const by of beltHeights) {
      localBox(group, [0, by, front - 0.13], [w + 0.22, 0.15, 0.12], trimColor, false, 'wood');
      localBox(group, [0, by, d / 2 + 0.13], [w + 0.22, 0.15, 0.12], trimColor, false, 'wood');
      localBox(group, [-w / 2 - 0.13, by, 0], [0.12, 0.15, d + 0.22], trimColor, false, 'wood');
      localBox(group, [w / 2 + 0.13, by, 0], [0.12, 0.15, d + 0.22], trimColor, false, 'wood');
    }
    // Vertical timber bay posts breaking up wide side & back walls into balanced architectural bays
    for (const sx of [-1, 1]) {
      localBox(group, [sx * (w / 2 + 0.06), h / 2, 0], [0.12, h - 0.1, 0.14], trimColor, false, 'wood');
    }
    localBox(group, [0, h / 2, d / 2 + 0.06], [0.14, h - 0.1, 0.12], trimColor, false, 'wood');
  }

  // =========================================================================
  // ARCHITECTURALLY ALIGNED STORYBOOK ROOF (Front-Gable OR Side-Gable per house)
  // =========================================================================
  const isFrontGable =
    house.id === 'baker' ||
    house.id === 'crooked-cabin' ||
    house.id === 'blue-shutter' ||
    house.id === 'attic-swing';
  const roofRiseByHouse: Record<HouseArchetype, number> = {
    baker: 2.75,
    family: 2.65,
    'crooked-cabin': 2.85,
    'blue-shutter': 2.75,
    stone: 2.8,
    farmhouse: 2.35,
    'red-roof': 3.1,
    'attic-swing': 2.95,
    sindhu: 3.1
  };
  const roofRise = roofRiseByHouse[house.id];
  const eaveOverhang = 0.44;
  const gableOverhang = 0.34;
  const shingleMat = getMaterial(house.roof, 'shingle');
  const snowMat = getMaterial(0xf2f7fc, 'snow');
  const fasciaMat = getMaterial(trimColor, 'wood');

  if (isFrontGable) {
    // Ridge runs front-to-back along Z; true triangular gables on front (-Z) & back (+Z)
    addGableTriangle(group, w, h, front, 'z', house.wall, wallKind, roofRise, wallThickness);
    addGableTriangle(group, w, h, d / 2, 'z', house.wall, wallKind, roofRise, wallThickness);

    // Subtle timber gable king-post & collar beam on front/back gables (for non-masonry houses)
    if (!isMasonryHouse) {
      for (const gz of [front - wallThickness / 2 - 0.03, d / 2 + wallThickness / 2 + 0.03]) {
        localBox(group, [0, h + roofRise * 0.62, gz], [w * 0.38, 0.12, 0.08], trimColor, false, 'wood');
        localBox(group, [0, h + roofRise * 0.8, gz], [0.12, roofRise * 0.36, 0.08], trimColor, false, 'wood');
      }
    }

    const run = w / 2 + eaveOverhang;
    const roofSpanZ = d + gableOverhang * 2;
    const pitch = Math.atan2(roofRise, run);
    const slopeLen = Math.sqrt(run * run + roofRise * roofRise);

    for (const side of [-1, 1]) {
      const midX = side * (run / 2);
      const midY = h + roofRise / 2;
      const rotZ = -side * pitch;

      // Crisp shingled roof plane (refined 0.16m thickness)
      const slope = new THREE.Mesh(new THREE.BoxGeometry(slopeLen, 0.16, roofSpanZ), shingleMat);
      slope.position.set(midX, midY, 0);
      slope.rotation.z = rotZ;
      slope.castShadow = true;
      slope.receiveShadow = true;
      group.add(slope);

      // Contoured snow blanket hugging the roof slope
      const snOffX = side * Math.sin(pitch) * 0.135;
      const snOffY = Math.cos(pitch) * 0.135;
      const snow = new THREE.Mesh(new THREE.BoxGeometry(slopeLen * 0.99, 0.11, roofSpanZ * 0.99), snowMat);
      snow.position.set(midX + snOffX, midY + snOffY, 0);
      snow.rotation.z = rotZ;
      snow.receiveShadow = true;
      group.add(snow);

      // Wooden eave fascia board + soft rounded eave snow roll
      const fascia = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.16, roofSpanZ + 0.04), fasciaMat);
      fascia.position.set(side * (run - 0.02), h - 0.04, 0);
      group.add(fascia);

      const eaveSnow = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.1, roofSpanZ + 0.06, 8), snowMat);
      eaveSnow.rotation.x = Math.PI / 2;
      eaveSnow.scale.set(1.2, 1, 0.85);
      eaveSnow.position.set(side * (run - 0.02), h + 0.09, 0);
      group.add(eaveSnow);

      // Bargeboards (verge trims) framing front & back gables cleanly
      for (const gz of [-roofSpanZ / 2 + 0.04, roofSpanZ / 2 - 0.04]) {
        const barge = new THREE.Mesh(new THREE.BoxGeometry(slopeLen + 0.06, 0.18, 0.1), fasciaMat);
        barge.position.set(midX, midY - 0.04, gz);
        barge.rotation.z = rotZ;
        group.add(barge);
      }

      // Subtle exposed rafter tails along the side eaves
      const rafterCount = Math.max(4, Math.floor(d / 1.45));
      for (let ri = 0; ri <= rafterCount; ri++) {
        const rz = -d / 2 + (ri / rafterCount) * d;
        const tail = new THREE.Mesh(new THREE.BoxGeometry(eaveOverhang * 0.85, 0.09, 0.09), fasciaMat);
        tail.position.set(side * (w / 2 + eaveOverhang * 0.42), h - 0.1, rz);
        tail.rotation.z = rotZ;
        group.add(tail);
      }
    }

    // Soft rounded cylindrical snow ridge along Z
    const ridgeSnow = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.17, roofSpanZ + 0.08, 8), snowMat);
    ridgeSnow.rotation.x = Math.PI / 2;
    ridgeSnow.scale.set(1.25, 1, 0.85);
    ridgeSnow.position.set(0, h + roofRise + 0.11, 0);
    group.add(ridgeSnow);

    // Warm yellow fairy lights tracing the front gable V & side eaves!
    const frontGableZ = -roofSpanZ / 2 - 0.04;
    addEaveLightsAndIcicles(
      group,
      new THREE.Vector3(-run, h - 0.04, frontGableZ),
      new THREE.Vector3(0, h + roofRise - 0.02, frontGableZ),
      Math.max(6, Math.round(w * 0.85)),
      false
    );
    addEaveLightsAndIcicles(
      group,
      new THREE.Vector3(0, h + roofRise - 0.02, frontGableZ),
      new THREE.Vector3(run, h - 0.04, frontGableZ),
      Math.max(6, Math.round(w * 0.85)),
      false
    );
    addEaveLightsAndIcicles(
      group,
      new THREE.Vector3(-run - 0.02, h - 0.06, -d / 2),
      new THREE.Vector3(-run - 0.02, h - 0.06, d / 2),
      Math.max(7, Math.round(d * 1.0)),
      true
    );
    addEaveLightsAndIcicles(
      group,
      new THREE.Vector3(run + 0.02, h - 0.06, -d / 2),
      new THREE.Vector3(run + 0.02, h - 0.06, d / 2),
      Math.max(7, Math.round(d * 1.0)),
      true
    );
  } else {
    // Side-gable: ridge runs along X; true triangular gables on left (-X) & right (+X)
    addGableTriangle(group, d, h, -w / 2, 'x', house.wall, wallKind, roofRise, wallThickness);
    addGableTriangle(group, d, h, w / 2, 'x', house.wall, wallKind, roofRise, wallThickness);

    if (!isMasonryHouse) {
      for (const gx of [-w / 2 - wallThickness / 2 - 0.03, w / 2 + wallThickness / 2 + 0.03]) {
        localBox(group, [gx, h + roofRise * 0.55, 0], [0.08, 0.12, d * 0.42], trimColor, false, 'wood');
        localBox(group, [gx, h + roofRise * 0.77, 0], [0.08, roofRise * 0.42, 0.12], trimColor, false, 'wood');
      }
    }

    const run = d / 2 + eaveOverhang;
    const roofSpanX = w + gableOverhang * 2;
    const pitch = Math.atan2(roofRise, run);
    const slopeLen = Math.sqrt(run * run + roofRise * roofRise);

    for (const side of [-1, 1]) {
      const midY = h + roofRise / 2;
      const midZ = side * (run / 2);
      const rotX = side * pitch;

      // Crisp shingled roof plane
      const slope = new THREE.Mesh(new THREE.BoxGeometry(roofSpanX, 0.16, slopeLen), shingleMat);
      slope.position.set(0, midY, midZ);
      slope.rotation.x = rotX;
      slope.castShadow = true;
      slope.receiveShadow = true;
      group.add(slope);

      // Contoured snow blanket
      const snOffY = Math.cos(pitch) * 0.135;
      const snOffZ = side * Math.sin(pitch) * 0.135;
      const snow = new THREE.Mesh(new THREE.BoxGeometry(roofSpanX * 0.99, 0.11, slopeLen * 0.99), snowMat);
      snow.position.set(0, midY + snOffY, midZ + snOffZ);
      snow.rotation.x = rotX;
      snow.receiveShadow = true;
      group.add(snow);

      // Wooden eave fascia board + soft rounded eave snow roll
      const fascia = new THREE.Mesh(new THREE.BoxGeometry(roofSpanX + 0.04, 0.16, 0.08), fasciaMat);
      fascia.position.set(0, h - 0.04, side * (run - 0.02));
      group.add(fascia);

      const eaveSnow = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.1, roofSpanX + 0.06, 8), snowMat);
      eaveSnow.rotation.z = Math.PI / 2;
      eaveSnow.scale.set(0.85, 1, 1.2);
      eaveSnow.position.set(0, h + 0.09, side * (run - 0.02));
      group.add(eaveSnow);

      // Bargeboards framing left & right gable ends
      for (const gx of [-roofSpanX / 2 + 0.04, roofSpanX / 2 - 0.04]) {
        const barge = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.18, slopeLen + 0.06), fasciaMat);
        barge.position.set(gx, midY - 0.04, midZ);
        barge.rotation.x = rotX;
        group.add(barge);
      }

      // Subtle exposed rafter tails along front & back eaves
      const rafterCount = Math.max(4, Math.floor(w / 1.45));
      for (let ri = 0; ri <= rafterCount; ri++) {
        const rx = -w / 2 + (ri / rafterCount) * w;
        const tail = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.09, eaveOverhang * 0.85), fasciaMat);
        tail.position.set(rx, h - 0.1, side * (d / 2 + eaveOverhang * 0.42));
        tail.rotation.x = rotX;
        group.add(tail);
      }
    }

    // Soft rounded cylindrical snow ridge along X
    const ridgeSnow = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.17, roofSpanX + 0.08, 8), snowMat);
    ridgeSnow.rotation.z = Math.PI / 2;
    ridgeSnow.scale.set(0.85, 1, 1.25);
    ridgeSnow.position.set(0, h + roofRise + 0.11, 0);
    group.add(ridgeSnow);

    // Warm yellow fairy lights & icicles along front and back eaves
    const eaveY = h - 0.06;
    addEaveLightsAndIcicles(
      group,
      new THREE.Vector3(-roofSpanX / 2 + 0.1, eaveY, -run),
      new THREE.Vector3(roofSpanX / 2 - 0.1, eaveY, -run),
      Math.max(10, Math.round(w * 1.5)),
      true
    );
    addEaveLightsAndIcicles(
      group,
      new THREE.Vector3(-roofSpanX / 2 + 0.1, eaveY, run),
      new THREE.Vector3(roofSpanX / 2 - 0.1, eaveY, run),
      Math.max(8, Math.round(w * 1.1)),
      false
    );
  }

  // Finished Chimney with masonry texture, stone crown, terracotta pots & rising smoke
  const chimneyX = house.id === 'baker' || house.id === 'sindhu' ? -w * 0.28 : w * 0.28;
  const chimneyWidth = house.id === 'baker' || house.id === 'sindhu' ? 1.18 : house.id === 'farmhouse' ? 0.94 : 0.82;
  const chimneyHeight = Math.max(roofRise + 0.85, house.id === 'family' ? 3.4 : 2.95);
  const chimneyKind: MaterialKind = house.id === 'stone' ? 'stone' : 'brick';
  const chimneyColor = house.id === 'stone' ? 0x626a73 : 0x8b463a;

  if (house.id === 'stone') {
    localCylinder(group, [chimneyX, h + chimneyHeight * 0.52, 0.25], 0.44, 0.48, chimneyHeight, chimneyColor, false, 'stone', 18);
    localCylinder(group, [chimneyX, h + chimneyHeight + 0.1, 0.25], 0.58, 0.54, 0.2, 0x3b4552, false, 'stone', 18);
  } else {
    const tilt = house.id === 'crooked-cabin' ? -0.08 : 0;
    localBox(group, [chimneyX, h + chimneyHeight * 0.54, 0.25], [chimneyWidth, chimneyHeight, 0.84], chimneyColor, false, chimneyKind, 0, tilt);
    localBox(group, [chimneyX, h + chimneyHeight + 0.14, 0.25], [chimneyWidth + 0.26, 0.2, 1.06], 0x4c4846, false, 'stone');
    localBox(group, [chimneyX, h + chimneyHeight + 0.27, 0.25], [chimneyWidth + 0.22, 0.08, 1.0], 0xf3f7fc, false, 'snow');
    for (const px of [-chimneyWidth * 0.22, chimneyWidth * 0.22]) {
      localCylinder(group, [chimneyX + px, h + chimneyHeight + 0.44, 0.25], 0.13, 0.16, 0.34, 0xa8553d, false, 'brick', 12);
    }
  }

  // Animated chimney smoke for warm cozy town life
  const puffs: THREE.Mesh[] = [];
  const localSmokeOrigin = new THREE.Vector3(chimneyX, h + chimneyHeight + 0.78, 0.25);
  const worldSmokeOrigin = localSmokeOrigin
    .clone()
    .applyAxisAngle(new THREE.Vector3(0, 1, 0), house.rotation)
    .add(new THREE.Vector3(house.position[0], 0, house.position[1]));
  const smokeMat = new THREE.MeshBasicMaterial({ color: 0xdfe7f2, transparent: true, opacity: 0.28, depthWrite: false });
  for (let i = 0; i < 6; i++) {
    const puff = new THREE.Mesh(sphereGeometry, smokeMat);
    puff.scale.setScalar(0.2 + i * 0.05);
    puff.position.set(worldSmokeOrigin.x, worldSmokeOrigin.y + i * 0.38, worldSmokeOrigin.z);
    if (house.id === 'crooked-cabin') {
      puff.visible = false;
      arthurCabinSmokePuffs.push(puff);
    }
    scene.add(puff);
    puffs.push(puff);
  }
  smokePuffs.push({ puffs, origin: worldSmokeOrigin });

  // Animated rising stovepipe smoke for Rashia's attached kitchen lean-to wing (visible from street once stove is lit!)
  if (house.id === 'blue-shutter') {
    const wingX = -w * 0.5 - 3.5 * 0.5 + 0.14;
    const stoveSmokeOrigin = new THREE.Vector3(wingX - 0.35, 2.65 + 2.2, 0.25 - 0.5)
      .applyAxisAngle(new THREE.Vector3(0, 1, 0), house.rotation)
      .add(new THREE.Vector3(house.position[0], 0, house.position[1]));
    const stPuffs: THREE.Mesh[] = [];
    for (let i = 0; i < 6; i++) {
      const p = new THREE.Mesh(sphereGeometry, smokeMat);
      p.scale.setScalar(0.18 + i * 0.05);
      p.position.set(stoveSmokeOrigin.x, stoveSmokeOrigin.y + i * 0.34, stoveSmokeOrigin.z);
      p.visible = rashiaStoveLit;
      rashiaKitchenSmokePuffs.push(p);
      scene.add(p);
      stPuffs.push(p);
    }
    smokePuffs.push({ puffs: stPuffs, origin: stoveSmokeOrigin });
  }

  // Framed Front Doorway with Moulded Pediment, Stone Steps & Gabled Storybook Entry Porch
  localBox(group, [-0.62, 1.0, front - 0.16], [0.15, 2.04, 0.22], trimColor, false, 'wood');
  localBox(group, [0.62, 1.0, front - 0.16], [0.15, 2.04, 0.22], trimColor, false, 'wood');
  localBox(group, [0, 2.04, front - 0.17], [1.54, 0.18, 0.28], trimColor, false, 'wood');

  // Stone front porch landing & steps (cleanly inside front yard)
  localBox(group, [0, 0.12, front - 0.54], [2.65, 0.24, 0.96], 0x95999e, false, 'stone');
  localBox(group, [0, 0.06, front - 1.08], [2.0, 0.12, 0.3], 0x868a90, false, 'stone');

  // True Gabled Storybook Entry Porch (stone column plinths, chamfered timber posts, knee braces, mini pitched roof!)
  const porchW = 2.48;
  const porchD = 1.02;
  const porchEaveY = 2.38;
  const porchRise = 0.62;
  const porchZ = front - porchD / 2 - 0.04;
  for (const px of [-porchW * 0.44, porchW * 0.44]) {
    // Stone plinth base under each porch post
    localBox(group, [px, 0.36, front - porchD + 0.06], [0.26, 0.28, 0.26], 0x80858a, false, 'stone');
    // Timber column
    localBox(group, [px, 0.5 + (porchEaveY - 0.5) * 0.5, front - porchD + 0.06], [0.14, porchEaveY - 0.5, 0.14], trimColor, false, 'wood');
    // Diagonal knee brace tying column into front porch beam
    const braceDir = px < 0 ? 1 : -1;
    const brace = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.09, 0.09), fasciaMat);
    brace.position.set(px + braceDir * 0.18, porchEaveY - 0.22, front - porchD + 0.06);
    brace.rotation.z = braceDir * 0.78;
    group.add(brace);
  }
  // Horizontal porch tie beam
  localBox(group, [0, porchEaveY - 0.04, front - porchD + 0.06], [porchW - 0.12, 0.14, 0.14], trimColor, false, 'wood');
  // Mini triangular porch front gable
  const pgShape = new THREE.Shape();
  pgShape.moveTo(-porchW / 2, 0);
  pgShape.lineTo(porchW / 2, 0);
  pgShape.lineTo(0, porchRise);
  pgShape.closePath();
  const pgGeo = new THREE.ExtrudeGeometry(pgShape, { depth: 0.12, bevelEnabled: false });
  pgGeo.translate(0, 0, -0.06);
  const pgMesh = new THREE.Mesh(pgGeo, getMaterial(house.wall, wallKind));
  pgMesh.position.set(0, porchEaveY, front - porchD + 0.06);
  group.add(pgMesh);

  // Twin pitched porch roof slopes + bargeboards + soft rounded snow ridge
  const pRun = porchW / 2 + 0.22;
  const pSlopeLen = Math.sqrt(pRun * pRun + porchRise * porchRise);
  const pPitch = Math.atan2(porchRise, pRun);
  for (const side of [-1, 1]) {
    const pMidX = side * (pRun / 2);
    const pMidY = porchEaveY + porchRise / 2;
    const pSlope = new THREE.Mesh(new THREE.BoxGeometry(pSlopeLen, 0.1, porchD + 0.26), shingleMat);
    pSlope.position.set(pMidX, pMidY, porchZ);
    pSlope.rotation.z = -side * pPitch;
    pSlope.castShadow = true;
    group.add(pSlope);

    const pSnow = new THREE.Mesh(new THREE.BoxGeometry(pSlopeLen * 0.98, 0.075, porchD + 0.24), snowMat);
    pSnow.position.set(pMidX + side * Math.sin(pPitch) * 0.08, pMidY + Math.cos(pPitch) * 0.08, porchZ);
    pSnow.rotation.z = -side * pPitch;
    group.add(pSnow);

    const pBarge = new THREE.Mesh(new THREE.BoxGeometry(pSlopeLen + 0.05, 0.12, 0.08), fasciaMat);
    pBarge.position.set(pMidX, pMidY - 0.02, front - porchD - 0.06);
    pBarge.rotation.z = -side * pPitch;
    group.add(pBarge);
  }
  const pRidgeSnow = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.095, porchD + 0.28, 8), snowMat);
  pRidgeSnow.rotation.x = Math.PI / 2;
  pRidgeSnow.position.set(0, porchEaveY + porchRise + 0.06, porchZ);
  group.add(pRidgeSnow);

  // Hanging porch lantern nestled cleanly under the porch peak
  const porchLight = addLantern(group, 0, porchEaveY - 0.22, front - 0.72, false);
  if (porchLight) houseLights.push(porchLight);

  // Festive 3D wreath above the front doorway (removed overlapping window wreath!) + gate accent
  const hSeed = Math.abs(Math.round(house.position[0] * 3 + house.position[1] * 5));
  addWreath(group, 0, 2.2, front - 0.28, 0.88, hSeed);
  addWreath(group, 0.95, 1.02, -(d + 2.4) / 2 - 0.14, 0.5, hSeed + 4);

  // Centered Hinged Door (pivot placed at local x = -0.55 so the 1.1m mesh spans [-0.55, +0.55]!)
  const doorPivotWorld = new THREE.Vector3(-0.55, 0, front - 0.08)
    .applyAxisAngle(new THREE.Vector3(0, 1, 0), house.rotation)
    .add(new THREE.Vector3(house.position[0], 0, house.position[1]));
  const door = new Door({
    id: `${house.id}-door`,
    position: doorPivotWorld,
    rotation: house.rotation,
    targetScene: 'town',
    targetSpawnId: `${house.id}-entry`,
    locked: false,
    lockedMessage: '',
    decorative: house.id !== 'sindhu'
  });
  scene.add(door.pivot);

  const doorCenterWorld = new THREE.Vector3(0, 0.95, front - 0.08)
    .applyAxisAngle(new THREE.Vector3(0, 1, 0), house.rotation)
    .add(new THREE.Vector3(house.position[0], 0, house.position[1]));
  solids.addBox(doorCenterWorld, new THREE.Vector3(1.12, 1.92, 0.22), house.rotation);

  // Warm Glowing Architectural Windows on ALL FOUR SIDES (balanced 2-bay rhythm on side walls!)
  const winY = Math.min(2.08, h * 0.48);
  // Front windows
  const frontWindows = [-w * 0.31, w * 0.31];
  for (const wx of frontWindows) {
    addWindow(group, wx, winY, front - 0.16, 0, shutterColor, 1.04, 1.24, true, true);
  }
  // Back windows
  for (const wx of [-w * 0.27, w * 0.27]) {
    addWindow(group, wx, winY, d / 2 + 0.16, Math.PI, shutterColor, 1.02, 1.18, false, true);
  }
  // Left & Right side windows — 2 well-spaced windows on every side wall >= 6.8m to eliminate blank walls!
  const sideWindowOffsets = d >= 6.8 ? [-d * 0.25, d * 0.25] : [0];
  for (const wz of sideWindowOffsets) {
    // Skip left side where stone turret sits (wz < 0) or Rashia's kitchen lean-to sits (blue-shutter)
    const blockedLeft =
      (house.id === 'stone' && wz <= 0) ||
      house.id === 'blue-shutter';
    if (!blockedLeft) {
      addWindow(group, -w / 2 - 0.16, winY, wz, Math.PI / 2, shutterColor, 1.02, 1.18, wz < 0, true);
    }
    // Skip right side where farmhouse barn wing sits
    if (house.id !== 'farmhouse') {
      addWindow(group, w / 2 + 0.16, winY, wz, -Math.PI / 2, shutterColor, 1.02, 1.18, wz < 0, true);
    }
    // Upper-story side windows on tall 2-storey houses (Frost Family)
    if (h > 5.4) {
      addWindow(group, -w / 2 - 0.16, 4.65, wz, Math.PI / 2, shutterColor, 0.94, 1.08, false, true);
      addWindow(group, w / 2 + 0.16, 4.65, wz, -Math.PI / 2, shutterColor, 0.94, 1.08, false, true);
    }
  }

  // Archetype-specific architectural finishing
  addArchetype(group, house, houseLights);

  // Finished yard fence with snow caps, open front archway, garland & yellow gate lights
  buildFence(group, solids, w, d, yardStyle[house.id], houseLights);

  // Batch all ~440 static house & fence meshes per material (100% identical visuals, shadows & warmth updates!)
  mergeStaticGroupMeshes(group);

  return {
    id: house.id,
    label: house.label,
    position: new THREE.Vector3(house.position[0], 0, house.position[1]),
    footprint: new THREE.Vector2(w, d),
    rotation: house.rotation,
    color: house.roof,
    door,
    lights: houseLights,
    smokePuffs
  };
}
