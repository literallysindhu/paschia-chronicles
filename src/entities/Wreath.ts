import * as THREE from 'three';
import { mergeStaticGroupMeshes } from '../game/StaticBatcher';

export type WreathStyleId =
  | 'classic-red-bow'
  | 'holly-berry'
  | 'pinecone-gold'
  | 'frosted-silver'
  | 'orange-cinnamon'
  | 'woodland-cardinal';

export const WREATH_STYLES: readonly WreathStyleId[] = [
  'classic-red-bow',
  'holly-berry',
  'pinecone-gold',
  'frosted-silver',
  'orange-cinnamon',
  'woodland-cardinal'
] as const;

export interface WreathPlacement {
  position: readonly [number, number, number];
  rotationY?: number;
  scale?: number;
  style?: WreathStyleId;
  seed?: number;
  lush?: boolean;
  /** Default false (front faces -Z, matching house doors); set true if front faces +Z. */
  frontPlusZ?: boolean;
  withHook?: boolean;
}

// ============================================================================
// SHARED GEOMETRIES & WARMTH-RESPONSIVE MATERIALS (60 FPS, ZERO ALLOCATIONS)
// ============================================================================
const geoCore = new THREE.TorusGeometry(0.32, 0.085, 8, 18);
const geoCluster = new THREE.ConeGeometry(0.11, 0.24, 6);
const geoSnowTip = new THREE.ConeGeometry(0.065, 0.13, 5);
const geoSphere = new THREE.SphereGeometry(1, 10, 8);
const geoBox = new THREE.BoxGeometry(1, 1, 1);
const geoCyl = new THREE.CylinderGeometry(1, 1, 1, 8);
const geoStar = new THREE.OctahedronGeometry(0.055, 0);
const geoDisc = new THREE.CircleGeometry(0.39, 18);
const geoHookLoop = new THREE.TorusGeometry(0.055, 0.012, 6, 12);
const geoRibbonSwag = new THREE.TorusGeometry(0.32, 0.022, 6, 18, Math.PI * 0.42);
const geoOrangeSlice = new THREE.CylinderGeometry(0.056, 0.056, 0.014, 10);

interface WarmthMatEntry {
  mat: THREE.MeshStandardMaterial;
  warmColor: THREE.Color;
  dullColor: THREE.Color;
  baseEmissive: number;
  isRed?: boolean;
  isLight?: boolean;
}

const trackedMats: WarmthMatEntry[] = [];

function makeTrackedMat(
  warmHex: number,
  dullHex: number,
  opts: {
    roughness?: number;
    metalness?: number;
    emissive?: number;
    emissiveIntensity?: number;
    isRed?: boolean;
    isLight?: boolean;
  } = {}
) {
  const mat = new THREE.MeshStandardMaterial({
    color: warmHex,
    roughness: opts.roughness ?? 0.78,
    metalness: opts.metalness ?? 0.05,
    emissive: opts.emissive ?? 0x000000,
    emissiveIntensity: opts.emissiveIntensity ?? 0
  });
  trackedMats.push({
    mat,
    warmColor: new THREE.Color(warmHex),
    dullColor: new THREE.Color(dullHex),
    baseEmissive: opts.emissiveIntensity ?? 0,
    isRed: opts.isRed,
    isLight: opts.isLight
  });
  return mat;
}

// 3 layered evergreen hues + frosted tips
const pineDeepMat = makeTrackedMat(0x164a2d, 0x3b454a, { roughness: 0.88 });
const pineMidMat = makeTrackedMat(0x22643c, 0x454f54, { roughness: 0.86 });
const pineBrightMat = makeTrackedMat(0x2f7d4b, 0x4e585c, { roughness: 0.84 });
const hollyLeafMat = makeTrackedMat(0x14592c, 0x3b4448, { roughness: 0.5, metalness: 0.08 });
const snowTipMat = makeTrackedMat(0xf0f6fc, 0x9aa4ae, { roughness: 0.75 });

// Signature VELVET RED & crimson materials (recover FIRST as warmth rises!)
const velvetRedMat = makeTrackedMat(0xc91e26, 0x5c4244, {
  roughness: 0.42,
  metalness: 0.08,
  emissive: 0x5e0a0e,
  emissiveIntensity: 0.22,
  isRed: true
});
const brightBerryMat = makeTrackedMat(0xe6202b, 0x624547, {
  roughness: 0.26,
  metalness: 0.12,
  emissive: 0x6b0b10,
  emissiveIntensity: 0.26,
  isRed: true
});
const redBaubleMat = makeTrackedMat(0xd41c28, 0x584042, {
  roughness: 0.16,
  metalness: 0.55,
  emissive: 0x4f090d,
  emissiveIntensity: 0.18,
  isRed: true
});
const cardinalRedMat = makeTrackedMat(0xe81e25, 0x6b4546, {
  roughness: 0.45,
  emissive: 0x5c0a0d,
  emissiveIntensity: 0.2,
  isRed: true
});

// Accent decor materials
const goldBaubleMat = makeTrackedMat(0xf0c24b, 0x726d61, { roughness: 0.2, metalness: 0.78 });
const silverBaubleMat = makeTrackedMat(0xdbe6f2, 0x747c85, { roughness: 0.18, metalness: 0.82 });
const pineconeMat = makeTrackedMat(0x6e472b, 0x514944, { roughness: 0.9 });
const cinnamonMat = makeTrackedMat(0x824624, 0x574a44, { roughness: 0.85 });
const orangeSliceMat = makeTrackedMat(0xe87b22, 0x735b49, { roughness: 0.58 });
const woodStarMat = makeTrackedMat(0xc89a64, 0x6d645a, { roughness: 0.82 });
const brassHookMat = makeTrackedMat(0xd9b04a, 0x65625a, { roughness: 0.3, metalness: 0.8 });
const twigMat = makeTrackedMat(0x5a3d28, 0x494440, { roughness: 0.92 });
const darkBeakMat = makeTrackedMat(0x211b18, 0x26282b, { roughness: 0.5 });

// Warm mini fairy light material (cheap emissive, zero PointLights!)
const fairyLightMat = makeTrackedMat(0xfff1a8, 0x525a63, {
  roughness: 0.18,
  emissive: 0xffc94d,
  emissiveIntensity: 2.35,
  isLight: true
});

const shadowDiscMat = new THREE.MeshBasicMaterial({
  color: 0x090e18,
  transparent: true,
  opacity: 0.26,
  depthWrite: false
});

interface SwayEntry {
  pivot: THREE.Group;
  baseRotZ: number;
  phase: number;
  amp: number;
}

const activeWreaths: SwayEntry[] = [];
let wreathClock = 0;

/** Deterministic seeded hash for consistent variety across runs. */
function seeded01(seed: number): number {
  const x = Math.sin(seed * 127.1 + 311.7) * 43758.5453;
  return x - Math.floor(x);
}

/** Picks a wreath style by index so no two adjacent placements share the same variant. */
export function pickWreathStyle(index: number): WreathStyleId {
  return WREATH_STYLES[Math.abs(index) % WREATH_STYLES.length];
}

/** Updates gentle wind sway on all placed wreaths (call once per frame in World.update). */
export function updateAllWreaths(dt: number) {
  wreathClock += dt;
  for (let i = 0; i < activeWreaths.length; i++) {
    const w = activeWreaths[i];
    w.pivot.rotation.z = w.baseRotZ + Math.sin(wreathClock * 1.45 + w.phase) * w.amp;
  }
}

/**
 * Updates warmth on EVERY wreath across Paschia & Pinewhistle Wood.
 * In the dull state, foliage desaturates and fairy lights extinguish.
 * As warmth returns, RED bows, berries, baubles, and cardinals recover FIRST!
 */
export function setAllWreathsWarmth(warmth: number) {
  const w = THREE.MathUtils.clamp(warmth, 0, 1);
  // Signature crimson recovers vividly even at partial warmth (0.3 -> ~93% red vibrancy!)
  const redWarmth = THREE.MathUtils.clamp(w * 3.1, 0, 1);
  const lightWarmth = w > 0.12 ? THREE.MathUtils.clamp((w - 0.1) / 0.65, 0, 1) : 0;

  for (let i = 0; i < trackedMats.length; i++) {
    const e = trackedMats[i];
    const t = e.isRed ? redWarmth : e.isLight ? lightWarmth : w;
    e.mat.color.copy(e.dullColor).lerp(e.warmColor, t);
    if (e.baseEmissive > 0) {
      e.mat.emissiveIntensity = e.baseEmissive * t;
    }
  }
}

/**
 * Reusable rich 3D Wreath builder:
 * Layered thick evergreen clusters, snow-dusted tips, large sculpted velvet red bow with tails,
 * red berries/baubles/ribbon swags, 6 seeded style variants (incl. cardinal, pinecones, dried orange,
 * cinnamon, frosted silver, holly), brass hanging hook, drop shadow, and gentle wind sway.
 */
export function createWreath(placement: WreathPlacement): THREE.Group {
  const seed = placement.seed ?? Math.round(placement.position[0] * 17 + placement.position[2] * 31 + 13);
  const style = placement.style ?? pickWreathStyle(seed);
  const lush = Boolean(placement.lush);
  const baseScale = (placement.scale ?? 1) * (lush ? 1.24 : 0.96 + seeded01(seed + 1) * 0.12);
  const dirZ = placement.frontPlusZ ? 1 : -1;

  const root = new THREE.Group();
  root.position.set(placement.position[0], placement.position[1], placement.position[2]);
  root.rotation.y = placement.rotationY ?? 0;

  // Hanging pivot at top of wreath so wind sway swings naturally from the ribbon loop!
  const pivot = new THREE.Group();
  const topOffset = 0.38 * baseScale;
  pivot.position.y = topOffset;
  root.add(pivot);

  const body = new THREE.Group();
  body.position.y = -topOffset;
  body.scale.setScalar(baseScale);
  pivot.add(body);

  // Subtle shadow disc behind wreath against door/wall
  const shadow = new THREE.Mesh(geoDisc, shadowDiscMat);
  shadow.position.set(0, -0.02, -dirZ * 0.085);
  if (dirZ < 0) shadow.rotation.y = Math.PI;
  body.add(shadow);

  // Visible brass hook + red ribbon hanging loop
  if (placement.withHook !== false) {
    const hook = new THREE.Mesh(geoBox, brassHookMat);
    hook.scale.set(0.036, 0.08, 0.036);
    hook.position.set(0, 0.42, 0);
    body.add(hook);

    const ribbonLoop = new THREE.Mesh(geoHookLoop, velvetRedMat);
    ribbonLoop.position.set(0, 0.36, dirZ * 0.02);
    ribbonLoop.scale.set(0.85, 1.35, 0.85);
    body.add(ribbonLoop);
  }

  // Thick layered evergreen core + angled overlapping pine needle clusters (varied greens + snow tips)
  const core = new THREE.Mesh(geoCore, pineDeepMat);
  core.castShadow = true;
  body.add(core);

  const clusterCount = lush ? 22 : 16;
  const greenMats = [pineDeepMat, pineMidMat, pineBrightMat];
  for (let i = 0; i < clusterCount; i++) {
    const a = (i / clusterCount) * Math.PI * 2 + seeded01(seed + i * 3) * 0.16;
    const rJitter = 0.31 + (seeded01(seed + i * 5) - 0.5) * 0.05;
    const cx = Math.cos(a) * rJitter;
    const cy = Math.sin(a) * rJitter;

    const cluster = new THREE.Mesh(geoCluster, greenMats[(i + Math.abs(seed)) % 3]);
    cluster.position.set(cx, cy, dirZ * (0.02 + (i % 2) * 0.022));
    cluster.rotation.z = a + Math.PI * 0.18;
    cluster.rotation.x = dirZ * (0.28 + (i % 3) * 0.08);
    cluster.scale.set(1.05, lush ? 1.2 : 1.0, 0.72);
    cluster.castShadow = true;
    body.add(cluster);

    // Snow-dusted tips on outer clusters (heavier on frosted-silver variant)
    if (style === 'frosted-silver' || i % 3 === 0) {
      const snow = new THREE.Mesh(geoSnowTip, snowTipMat);
      snow.position.set(cx * 1.08, cy * 1.08, dirZ * 0.065);
      snow.rotation.copy(cluster.rotation);
      body.add(snow);
    }
  }

  // Red ribbon swags wrapped diagonally around the evergreen ring (red everywhere!)
  const swagCount = lush ? 4 : 3;
  for (let s = 0; s < swagCount; s++) {
    const swag = new THREE.Mesh(geoRibbonSwag, velvetRedMat);
    swag.rotation.z = (s / swagCount) * Math.PI * 2 + 0.35;
    swag.position.z = dirZ * 0.032;
    body.add(swag);
  }

  // Large signature VELVET RED BOW with shiny folded loops & long angled ribbon tails
  const bowAngle = (seeded01(seed + 9) - 0.5) * 0.22;
  const bowAtTop = style === 'pinecone-gold' || style === 'woodland-cardinal';
  const bowGroup = new THREE.Group();
  bowGroup.position.set(0, bowAtTop ? 0.28 : -0.29, dirZ * 0.085);
  bowGroup.rotation.z = bowAngle;
  bowGroup.scale.setScalar(lush ? 1.24 : 1.08);
  body.add(bowGroup);

  const bowKnot = new THREE.Mesh(geoSphere, velvetRedMat);
  bowKnot.scale.set(0.068, 0.062, 0.052);
  bowGroup.add(bowKnot);

  for (const side of [-1, 1]) {
    // Upper folded bow loop
    const loop = new THREE.Mesh(geoSphere, velvetRedMat);
    loop.scale.set(0.14, 0.082, 0.052);
    loop.position.set(side * 0.125, 0.035, 0);
    loop.rotation.z = side * 0.32;
    bowGroup.add(loop);

    // Lower secondary folded loop for rich fullness
    const subLoop = new THREE.Mesh(geoSphere, velvetRedMat);
    subLoop.scale.set(0.11, 0.058, 0.042);
    subLoop.position.set(side * 0.11, -0.035, -dirZ * 0.01);
    subLoop.rotation.z = -side * 0.25;
    bowGroup.add(subLoop);

    // Long flowing ribbon tails
    const tail = new THREE.Mesh(geoBox, velvetRedMat);
    tail.scale.set(0.068, 0.28, 0.018);
    tail.position.set(side * 0.072, -0.155, -dirZ * 0.008);
    tail.rotation.z = side * -0.24;
    bowGroup.add(tail);
  }

  // Helper to place ornaments around the ring
  const placeOnRing = (mesh: THREE.Object3D, angle: number, radius = 0.32, zOff = 0.082) => {
    mesh.position.set(Math.cos(angle) * radius, Math.sin(angle) * radius, dirZ * zOff);
    body.add(mesh);
  };

  // Universal bright red berry clusters on EVERY style (signature red!)
  const berryAngles = style === 'holly-berry' ? [0.2, 0.9, 1.6, 2.3, 3.0, 3.8, 4.7, 5.5] : [0.5, 1.75, 2.9, 4.15, 5.3];
  for (const ba of berryAngles) {
    for (let b = 0; b < 3; b++) {
      const berry = new THREE.Mesh(geoSphere, brightBerryMat);
      berry.scale.setScalar(0.026);
      const jitterA = ba + (b - 1) * 0.09;
      placeOnRing(berry, jitterA, 0.31 + (b === 1 ? 0.03 : -0.02), 0.088);
    }
  }

  // Style-specific rich decor sets (3-4 combined elements per wreath)
  if (style === 'classic-red-bow' || lush) {
    // Red & gold glossy baubles + warm mini fairy lights
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2 + 0.35;
      const bauble = new THREE.Mesh(geoSphere, i % 2 === 0 ? redBaubleMat : goldBaubleMat);
      bauble.scale.setScalar(0.048);
      placeOnRing(bauble, a, 0.32, 0.088);
    }
  }

  if (style === 'holly-berry' || lush) {
    // Glossy holly leaves + jingle bells
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2 + 0.15;
      for (const side of [-1, 1]) {
        const leaf = new THREE.Mesh(geoBox, hollyLeafMat);
        leaf.scale.set(0.095, 0.042, 0.015);
        leaf.rotation.z = a + side * 0.55;
        placeOnRing(leaf, a + side * 0.08, 0.33, 0.075);
      }
      if (i % 2 === 0) {
        const bell = new THREE.Mesh(geoSphere, goldBaubleMat);
        bell.scale.setScalar(0.038);
        placeOnRing(bell, a + 0.28, 0.29, 0.09);
      }
    }
  }

  if (style === 'pinecone-gold' || lush) {
    // Layered 3D pinecones + gold & red baubles
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2 + 0.65;
      const cone = new THREE.Mesh(geoCluster, pineconeMat);
      cone.scale.set(0.45, 0.48, 0.45);
      cone.rotation.z = a + 0.4;
      placeOnRing(cone, a, 0.31, 0.085);

      const goldB = new THREE.Mesh(geoSphere, i % 2 === 0 ? goldBaubleMat : redBaubleMat);
      goldB.scale.setScalar(0.045);
      placeOnRing(goldB, a + 0.34, 0.33, 0.09);
    }
  }

  if (style === 'frosted-silver') {
    // Silver & red baubles + wooden stars + frosted twigs
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2 + 0.4;
      const bauble = new THREE.Mesh(geoSphere, i % 3 === 0 ? redBaubleMat : silverBaubleMat);
      bauble.scale.setScalar(0.046);
      placeOnRing(bauble, a, 0.32, 0.088);
    }
    for (const sa of [0.9, 2.5, 4.9]) {
      const star = new THREE.Mesh(geoStar, woodStarMat);
      placeOnRing(star, sa, 0.34, 0.095);
    }
  }

  if (style === 'orange-cinnamon') {
    // Dried orange slices + bundled cinnamon sticks + red baubles
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2 + 0.25;
      const slice = new THREE.Mesh(geoOrangeSlice, orangeSliceMat);
      slice.rotation.x = Math.PI / 2;
      placeOnRing(slice, a, 0.32, 0.086);

      // Cinnamon stick pair
      for (const offset of [-0.014, 0.014]) {
        const stick = new THREE.Mesh(geoCyl, cinnamonMat);
        stick.scale.set(0.011, 0.13, 0.011);
        stick.rotation.z = a + 0.7;
        placeOnRing(stick, a + 0.32 + offset, 0.31, 0.088);
      }
    }
  }

  if (style === 'woodland-cardinal' || lush) {
    // Rustic twig stars + pinecones + tiny sculpted 3D RED CARDINAL perched on the side!
    for (const ta of [1.2, 3.6, 5.1]) {
      const twig = new THREE.Mesh(geoStar, twigMat);
      twig.scale.setScalar(1.1);
      placeOnRing(twig, ta, 0.33, 0.09);
    }
    const cardinal = new THREE.Group();
    const cBody = new THREE.Mesh(geoSphere, cardinalRedMat);
    cBody.scale.set(0.056, 0.044, 0.072);
    cardinal.add(cBody);
    const cHead = new THREE.Mesh(geoSphere, cardinalRedMat);
    cHead.scale.setScalar(0.036);
    cHead.position.set(0, 0.045, dirZ * 0.025);
    cardinal.add(cHead);
    const crest = new THREE.Mesh(geoCluster, cardinalRedMat);
    crest.scale.set(0.22, 0.24, 0.22);
    crest.position.set(0, 0.082, dirZ * 0.015);
    cardinal.add(crest);
    const beak = new THREE.Mesh(geoCluster, darkBeakMat);
    beak.scale.set(0.14, 0.16, 0.14);
    beak.position.set(0, 0.042, dirZ * 0.062);
    beak.rotation.x = dirZ * (Math.PI / 2);
    cardinal.add(beak);
    const cTail = new THREE.Mesh(geoBox, cardinalRedMat);
    cTail.scale.set(0.028, 0.015, 0.085);
    cTail.position.set(0, -0.008, -dirZ * 0.075);
    cTail.rotation.x = dirZ * 0.25;
    cardinal.add(cTail);
    const perchAngle = lush ? 0.55 : 0.35;
    cardinal.position.set(Math.cos(perchAngle) * 0.33, Math.sin(perchAngle) * 0.33, dirZ * 0.11);
    cardinal.rotation.y = dirZ * -0.45;
    body.add(cardinal);
  }

  // Mini glowing warm fairy lights around every wreath (cheap emissive dots, zero real PointLights)
  const lightCount = lush ? 10 : 7;
  for (let i = 0; i < lightCount; i++) {
    const a = (i / lightCount) * Math.PI * 2 + 0.18;
    const bulb = new THREE.Mesh(geoSphere, fairyLightMat);
    bulb.scale.setScalar(0.022);
    placeOnRing(bulb, a, 0.32, 0.098);
  }

  const baseRotZ = (seeded01(seed + 23) - 0.5) * 0.08;
  pivot.rotation.z = baseRotZ;
  // Batch all ~75 static sub-meshes inside this wreath by shared material (100% identical visuals & wind sway!)
  mergeStaticGroupMeshes(body);
  root.userData.noStaticBatch = true;
  activeWreaths.push({
    pivot,
    baseRotZ,
    phase: seeded01(seed + 41) * Math.PI * 2,
    amp: 0.024 + seeded01(seed + 53) * 0.018
  });

  return root;
}

