import * as THREE from 'three';
import { Door } from './Door';
import { createWreath, pickWreathStyle } from './Wreath';
import { SolidRegistry } from '../game/Collision';
import { mergeStaticGroupMeshes } from '../game/StaticBatcher';
import { HouseLandmark } from './House';
import { HouseLayout } from '../data/townLayout';
import { COTTAGE_CONFIG, CottageAnchors, createCottageAnchors } from '../data/cottageConfig';
import { getKitchenTexture } from '../assets/manifest';
import {
  createSignTexture,
  getGlowHaloTexture,
  getPineMaps,
  getPlasterMaps,
  getShingleMaps,
  getSnowMaps,
  getStoneWallMaps,
  getWarmWindowTexture,
  getWoodMaps
} from '../game/Textures';

export interface CottageLoreItem {
  object: THREE.Object3D;
  label: string;
  speaker: string;
  text: string;
}

export interface SindhuCottageResult {
  landmark: HouseLandmark;
  anchors: CottageAnchors;
  loreInteractables: CottageLoreItem[];
  setWarmth(warmth: number): void;
  update(dt: number): void;
  addDebugMarkers(debugGroup: THREE.Group): void;
}

const boxGeo = new THREE.BoxGeometry(1, 1, 1);
const sphereGeo = new THREE.SphereGeometry(1, 14, 10);

export function buildSindhuCottage(
  scene: THREE.Scene,
  solids: SolidRegistry,
  house: HouseLayout
): SindhuCottageResult {
  const [cx, cz] = house.position;
  const { width: w, depth: d, wallHeight: h, roofRise, loftFloorY } = COTTAGE_CONFIG.dimensions;
  const front = -d / 2; // -7.5
  const back = d / 2;   // +7.5
  const anchors = createCottageAnchors(house.position);

  const group = new THREE.Group();
  group.position.set(cx, 0, cz);
  scene.add(group);

  // Reusable textures & materials
  const plasterMaps = getPlasterMaps(3, 2);
  const woodMaps = getWoodMaps(3, 3);
  const stoneMaps = getStoneWallMaps(3, 2);
  const shingleMaps = getShingleMaps(5, 4);
  const snowMaps = getSnowMaps(5, 5);
  const pineMaps = getPineMaps(2, 2);
  const warmWinTex = getWarmWindowTexture();

  const plasterMat = new THREE.MeshStandardMaterial({
    color: 0xf0e1c6,
    map: plasterMaps.map,
    bumpMap: plasterMaps.bumpMap,
    bumpScale: 0.04,
    roughness: 0.88
  });
  const honeyWoodMat = new THREE.MeshStandardMaterial({
    color: 0xa67243,
    map: woodMaps.map,
    bumpMap: woodMaps.bumpMap,
    bumpScale: 0.04,
    roughness: 0.78
  });
  const darkTimberMat = new THREE.MeshStandardMaterial({
    color: 0x523421,
    map: woodMaps.map,
    roughness: 0.82
  });
  const floorPlankMat = new THREE.MeshStandardMaterial({
    color: 0xb98552,
    map: getKitchenTexture('kitchen-planks'),
    roughness: 0.82
  });
  const wainscotMat = new THREE.MeshStandardMaterial({
    map: getKitchenTexture('kitchen-wainscot'),
    roughness: 0.8
  });
  const stoneMat = new THREE.MeshStandardMaterial({
    color: 0x85898d,
    map: stoneMaps.map,
    bumpMap: stoneMaps.bumpMap,
    bumpScale: 0.06,
    roughness: 0.9
  });
  const roofMat = new THREE.MeshStandardMaterial({
    color: 0x72493d,
    map: shingleMaps.map,
    bumpMap: shingleMaps.bumpMap,
    bumpScale: 0.07,
    roughness: 0.86
  });
  const snowMat = new THREE.MeshStandardMaterial({
    color: 0xf2f7fc,
    map: snowMaps.map,
    bumpMap: snowMaps.bumpMap,
    bumpScale: 0.03,
    roughness: 0.78
  });
  const pineMat = new THREE.MeshStandardMaterial({
    color: 0x22603d,
    map: pineMaps.map,
    roughness: 0.86
  });
  const brassMat = new THREE.MeshStandardMaterial({ color: 0xdfb75c, roughness: 0.28, metalness: 0.78 });
  const ironMat = new THREE.MeshStandardMaterial({ color: 0x222730, roughness: 0.45, metalness: 0.78 });

  // Warmth-responsive materials & tracked lights/halos
  const windowGlassMat = new THREE.MeshStandardMaterial({
    color: 0xffebae,
    map: warmWinTex,
    emissive: 0xffbf50,
    emissiveMap: warmWinTex,
    emissiveIntensity: 1.5,
    roughness: 0.22,
    side: THREE.DoubleSide
  });
  const fairyBulbMat = new THREE.MeshStandardMaterial({
    color: 0xfff0a8,
    emissive: 0xffcb4c,
    emissiveIntensity: 2.3,
    roughness: 0.2
  });
  const paperStarMat = new THREE.MeshStandardMaterial({
    color: 0xfff3d0,
    emissive: 0xffc660,
    emissiveIntensity: 0.85,
    roughness: 0.6
  });
  const fireflyMat = new THREE.MeshBasicMaterial({ color: 0xffe985 });
  const livingEmberMat = new THREE.MeshStandardMaterial({
    color: 0xff7b28,
    emissive: 0xff5a18,
    emissiveIntensity: 2.2,
    roughness: 0.65
  });
  const coneMat = new THREE.MeshBasicMaterial({
    color: 0xffd77e,
    transparent: true,
    opacity: 0.065,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide
  });

  const desaturableMats: Array<{ mat: THREE.MeshStandardMaterial; warm: THREE.Color; dull: THREE.Color }> = [];
  const makeFabricMat = (hex: number, roughness = 0.88) => {
    const warm = new THREE.Color(hex);
    const hsl = { h: 0, s: 0, l: 0 };
    warm.getHSL(hsl);
    const dull = new THREE.Color().setHSL(hsl.h, hsl.s * 0.2, Math.max(0.22, hsl.l * 0.76));
    const mat = new THREE.MeshStandardMaterial({ color: warm.clone(), roughness });
    desaturableMats.push({ mat, warm, dull });
    return mat;
  };

  const glowSprites: Array<{ sprite: THREE.Sprite; baseOpacity: number }> = [];
  const livingFlames: THREE.Mesh[] = [];
  const candleFlames: THREE.Mesh[] = [];
  const smokePuffs: Array<{ puffs: THREE.Mesh[]; origin: THREE.Vector3 }> = [];
  const loreInteractables: CottageLoreItem[] = [];

  const addBox = (
    p: [number, number, number],
    s: [number, number, number],
    mat: THREE.Material,
    solid = false,
    rotY = 0,
    rotX = 0,
    castShadow = true
  ) => {
    const m = new THREE.Mesh(boxGeo, mat);
    m.position.set(...p);
    m.scale.set(...s);
    m.rotation.y = rotY;
    m.rotation.x = rotX;
    m.castShadow = castShadow;
    m.receiveShadow = true;
    group.add(m);
    if (solid) {
      solids.addBox(new THREE.Vector3(cx + p[0], p[1], cz + p[2]), new THREE.Vector3(...s), rotY);
    }
    return m;
  };

  const addCyl = (
    p: [number, number, number],
    rt: number,
    rb: number,
    ht: number,
    mat: THREE.Material,
    solid = false,
    seg = 14
  ) => {
    const m = new THREE.Mesh(new THREE.CylinderGeometry(rt, rb, ht, seg), mat);
    m.position.set(...p);
    m.castShadow = true;
    m.receiveShadow = true;
    group.add(m);
    if (solid) {
      solids.addCircle(new THREE.Vector3(cx + p[0], p[1], cz + p[2]), Math.max(rt, rb), ht);
    }
    return m;
  };

  const addHalo = (x: number, y: number, z: number, size: number, opacity: number) => {
    const sp = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: getGlowHaloTexture(),
        transparent: true,
        opacity,
        depthWrite: false,
        blending: THREE.AdditiveBlending
      })
    );
    sp.position.set(x, y, z);
    sp.scale.set(size, size, 1);
    group.add(sp);
    glowSprites.push({ sprite: sp, baseOpacity: opacity });
    return sp;
  };

  const addCandle = (x: number, y: number, z: number, height = 0.2) => {
    const body = new THREE.Mesh(
      new THREE.CylinderGeometry(0.032, 0.038, height, 8),
      new THREE.MeshStandardMaterial({ color: 0xf7ecd2, roughness: 0.6 })
    );
    body.position.set(x, y + height / 2, z);
    group.add(body);
    const fl = new THREE.Mesh(new THREE.ConeGeometry(0.022, 0.068, 6), new THREE.MeshBasicMaterial({ color: 0xffe06e }));
    fl.position.set(x, y + height + 0.038, z);
    group.add(fl);
    candleFlames.push(fl);
  };

  const addWindow = (x: number, y: number, z: number, rotY: number, ww = 1.25, wh = 1.4, withCurtains = true, withShutters = true) => {
    const wg = new THREE.Group();
    wg.position.set(x, y, z);
    wg.rotation.y = rotY;
    group.add(wg);

    // Deep architectural outer jambs & head casing so the warm glass sits recessed inside!
    const jambW = 0.11;
    const casingD = 0.2;
    for (const s of [-1, 1]) {
      const jamb = new THREE.Mesh(new THREE.BoxGeometry(jambW, wh + 0.14, casingD), honeyWoodMat);
      jamb.position.set(s * (ww / 2 + jambW / 2 - 0.01), 0, -0.02);
      jamb.castShadow = true;
      wg.add(jamb);
    }
    const headRail = new THREE.Mesh(new THREE.BoxGeometry(ww + jambW * 2, 0.11, casingD), honeyWoodMat);
    headRail.position.set(0, wh / 2 + 0.05, -0.02);
    wg.add(headRail);

    // Moulded projecting lintel + soft rounded snow cap
    const lintel = new THREE.Mesh(new THREE.BoxGeometry(ww + 0.4, 0.12, 0.26), darkTimberMat);
    lintel.position.set(0, wh / 2 + 0.13, -0.06);
    lintel.castShadow = true;
    wg.add(lintel);
    const lintelSnow = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.075, ww + 0.34, 6), snowMat);
    lintelSnow.rotation.z = Math.PI / 2;
    lintelSnow.scale.set(1, 1, 1.35);
    lintelSnow.position.set(0, wh / 2 + 0.2, -0.07);
    wg.add(lintelSnow);

    // Recessed exterior & interior glowing glass panes
    const pane = new THREE.Mesh(new THREE.PlaneGeometry(ww - 0.04, wh - 0.04), windowGlassMat);
    pane.position.z = -0.04;
    pane.rotation.y = Math.PI;
    wg.add(pane);
    const innerPane = new THREE.Mesh(new THREE.PlaneGeometry(ww - 0.04, wh - 0.04), windowGlassMat);
    innerPane.position.z = 0.09;
    wg.add(innerPane);

    // 6-pane cottage muntin grid (1 vertical + 2 horizontal bars)
    wg.add(new THREE.Mesh(new THREE.BoxGeometry(0.05, wh - 0.02, 0.18), darkTimberMat));
    for (const hy of [-wh * 0.16, wh * 0.18]) {
      const hBar = new THREE.Mesh(new THREE.BoxGeometry(ww - 0.02, 0.048, 0.18), darkTimberMat);
      hBar.position.y = hy;
      wg.add(hBar);
    }

    // Projecting sill with twin corbel brackets & soft rounded snow pillow
    const sill = new THREE.Mesh(new THREE.BoxGeometry(ww + 0.4, 0.12, 0.32), honeyWoodMat);
    sill.position.set(0, -wh / 2 - 0.07, -0.05);
    sill.castShadow = true;
    wg.add(sill);
    for (const cxOff of [-ww * 0.38, ww * 0.38]) {
      const corbel = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.15, 0.18), darkTimberMat);
      corbel.position.set(cxOff, -wh / 2 - 0.18, -0.07);
      wg.add(corbel);
    }
    const sillSnow = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.07, ww + 0.3, 6), snowMat);
    sillSnow.rotation.z = Math.PI / 2;
    sillSnow.scale.set(1, 1, 1.4);
    sillSnow.position.set(0, -wh / 2 + 0.01, -0.15);
    wg.add(sillSnow);

    // Panelled slightly-angled exterior shutters
    if (withShutters) {
      const shutterMat = makeFabricMat(0x2b5f42, 0.8);
      const shutterPanelMat = makeFabricMat(0x214c34, 0.84);
      const shW = Math.min(0.38, ww * 0.32);
      for (const s of [-1, 1]) {
        const shGroup = new THREE.Group();
        shGroup.position.set(s * (ww / 2 + jambW + shW * 0.46), 0, -0.04);
        shGroup.rotation.y = s * -0.12;
        wg.add(shGroup);
        const sh = new THREE.Mesh(new THREE.BoxGeometry(shW, wh + 0.08, 0.07), shutterMat);
        sh.castShadow = true;
        shGroup.add(sh);
        const panel = new THREE.Mesh(new THREE.BoxGeometry(shW * 0.66, wh * 0.78, 0.08), shutterPanelMat);
        shGroup.add(panel);
      }
    }
    if (withCurtains) {
      const curtMat = makeFabricMat(0xa83834, 0.9);
      const laceMat = makeFabricMat(0xf5efe2, 0.9);
      for (const s of [-1, 1]) {
        const curt = new THREE.Mesh(new THREE.BoxGeometry(0.24, wh + 0.15, 0.08), curtMat);
        curt.position.set(s * (ww / 2 - 0.02), -0.04, 0.18);
        wg.add(curt);
      }
      const valance = new THREE.Mesh(new THREE.BoxGeometry(ww + 0.22, 0.2, 0.1), laceMat);
      valance.position.set(0, wh / 2 + 0.04, 0.18);
      wg.add(valance);
    }
    addHalo(
      x + Math.sin(rotY) * -0.35,
      y,
      z + Math.cos(rotY) * -0.35,
      2.3,
      0.36
    );
  };

  const addFairyStrand = (a: THREE.Vector3, b: THREE.Vector3, count: number, sag = 0.12) => {
    const pts: THREE.Vector3[] = [];
    for (let i = 0; i <= count; i++) {
      const t = i / count;
      const p = a.clone().lerp(b, t);
      p.y -= Math.sin(t * Math.PI) * sag;
      pts.push(p);
      if (i > 0 && i < count) {
        const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.052, 7, 5), fairyBulbMat);
        bulb.position.copy(p);
        bulb.position.y -= 0.03;
        group.add(bulb);
      }
    }
    const line = new THREE.Line(
      new THREE.BufferGeometry().setFromPoints(pts),
      new THREE.LineBasicMaterial({ color: 0x251d18 })
    );
    group.add(line);
  };

  // ===========================================================================
  // 1. TWO-STOREY EXTERIOR SHELL, STEEP SNOW ROOF, DORMERS, ROUND ATTIC WINDOW & GARDEN
  // ===========================================================================
  // Ground floor planks (y top = 0.08m — completely unobstructed!)
  addBox([0, 0.04, 0], [w - 0.1, 0.08, d - 0.1], floorPlankMat, false, 0, 0, false);

  // Exterior-only stone foundation plinth + chamfered water-table ledge (4 perimeter strips, NEVER filling the interior or doorway!)
  const plinthT = 0.28;
  const ledgeT = 0.34;
  // Back, West, East exterior stone plinth & ledge
  addBox([0, 0.26, back + plinthT / 2], [w + plinthT * 2, 0.52, plinthT], stoneMat, false, 0, 0, true);
  addBox([0, 0.55, back + ledgeT / 2], [w + ledgeT * 2, 0.09, ledgeT], stoneMat, false, 0, 0, true);
  addBox([-w / 2 - plinthT / 2, 0.26, 0], [plinthT, 0.52, d], stoneMat, false, 0, 0, true);
  addBox([-w / 2 - ledgeT / 2, 0.55, 0], [ledgeT, 0.09, d + ledgeT * 2], stoneMat, false, 0, 0, true);
  addBox([w / 2 + plinthT / 2, 0.26, 0], [plinthT, 0.52, d], stoneMat, false, 0, 0, true);
  addBox([w / 2 + ledgeT / 2, 0.55, 0], [ledgeT, 0.09, d + ledgeT * 2], stoneMat, false, 0, 0, true);
  // Front exterior stone plinth & ledge (split cleanly around the centered front doorway!)
  const frontPlinthSideW = w / 2 - 0.65;
  for (const sx of [-1, 1]) {
    const fpx = sx * (0.65 + frontPlinthSideW / 2);
    addBox([fpx, 0.26, front - plinthT / 2], [frontPlinthSideW + plinthT, 0.52, plinthT], stoneMat, false, 0, 0, true);
    addBox([fpx, 0.55, front - ledgeT / 2], [frontPlinthSideW + ledgeT, 0.09, ledgeT], stoneMat, false, 0, 0, true);
  }

  // Exterior & interior perimeter walls (Back, West, East, Front with centered doorway)
  const wt = 0.36;
  addBox([0, h / 2, back], [w, h, wt], plasterMat, true);
  addBox([-w / 2, h / 2, 0], [wt, h, d], plasterMat, true);
  addBox([w / 2, h / 2, 0], [wt, h, d], plasterMat, true);

  // Front wall with exact doorway centered at x = 0 (width 1.12, height 1.92)
  const doorHalfW = 0.56;
  const doorH = 1.92;
  const sideW = w / 2 - doorHalfW;
  addBox([-(doorHalfW + sideW / 2), h / 2, front], [sideW, h, wt], plasterMat, true);
  addBox([doorHalfW + sideW / 2, h / 2, front], [sideW, h, wt], plasterMat, true);
  addBox([0, doorH + (h - doorH) / 2, front], [doorHalfW * 2 + 0.08, h - doorH, wt], plasterMat, true);

  // Lower wood panelling (wainscot) inside main walls
  addBox([-w / 2 + 0.21, 0.65, 0], [0.06, 1.25, d - 0.4], wainscotMat, false, 0, 0, false);
  addBox([0, 0.65, back - 0.21], [w - 0.4, 1.25, 0.06], wainscotMat, false, 0, 0, false);
  addBox([-4.0, 0.65, front + 0.21], [6.4, 1.25, 0.06], wainscotMat, false, 0, 0, false);
  addBox([4.0, 0.65, front + 0.21], [6.4, 1.25, 0.06], wainscotMat, false, 0, 0, false);

  // Refined half-timbered exterior framing (proportional corner posts, mid-storey belt, vertical bays on ALL 4 sides!)
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      addBox([sx * (w / 2 + 0.04), h / 2, sz * (d / 2 + 0.04)], [0.24, h + 0.06, 0.24], honeyWoodMat);
    }
  }
  for (const yBand of [3.25, h - 0.1]) {
    addBox([0, yBand, front - 0.15], [w + 0.24, 0.18, 0.14], honeyWoodMat);
    addBox([0, yBand, back + 0.15], [w + 0.24, 0.18, 0.14], honeyWoodMat);
    addBox([-w / 2 - 0.15, yBand, 0], [0.14, 0.18, d + 0.24], honeyWoodMat);
    addBox([w / 2 + 0.15, yBand, 0], [0.14, 0.18, d + 0.24], honeyWoodMat);
  }
  for (const tx of [-3.4, 3.4]) {
    addBox([tx, h / 2, front - 0.15], [0.18, h, 0.12], honeyWoodMat);
    addBox([tx, h / 2, back + 0.15], [0.18, h, 0.12], honeyWoodMat);
  }
  // Vertical bay posts breaking up the long 15m West & East walls
  for (const tz of [-3.2, 0.4, 3.6]) {
    addBox([-w / 2 - 0.15, h / 2, tz], [0.12, h, 0.18], honeyWoodMat);
    addBox([w / 2 + 0.15, h / 2, tz], [0.12, h, 0.18], honeyWoodMat);
  }

  // Front & back extruded solid triangular gables (aligned 100% with the Front-Gable roof!)
  const buildGable = (zPos: number) => {
    const shape = new THREE.Shape();
    shape.moveTo(-w / 2, 0);
    shape.lineTo(w / 2, 0);
    shape.lineTo(0, roofRise);
    shape.closePath();
    const gGeo = new THREE.ExtrudeGeometry(shape, { depth: wt, bevelEnabled: false });
    gGeo.translate(0, 0, -wt / 2);
    const m = new THREE.Mesh(gGeo, plasterMat);
    m.position.set(0, h, zPos);
    m.castShadow = true;
    m.receiveShadow = true;
    group.add(m);
  };
  buildGable(front);
  buildGable(back);

  // Subtle decorative collar tie & king-post truss inside the front & back gables
  for (const gz of [front - wt / 2 - 0.04, back + wt / 2 + 0.04]) {
    addBox([0, h + roofRise * 0.68, gz], [w * 0.34, 0.16, 0.1], honeyWoodMat);
    addBox([0, h + roofRise * 0.84, gz], [0.16, roofRise * 0.32, 0.1], honeyWoodMat);
  }

  // Grand Front-Gable Storybook Roof (ridge along Z, slopes descending to West -X & East +X!)
  const eaveOverhang = 0.58;
  const gableOverhang = 0.44;
  const run = w / 2 + eaveOverhang;
  const roofSpanZ = d + gableOverhang * 2;
  const pitch = Math.atan2(roofRise, run);
  const slopeLen = Math.sqrt(run * run + roofRise * roofRise);

  const icicleGeo = new THREE.ConeGeometry(0.036, 0.32, 6);
  const icicleMat = new THREE.MeshStandardMaterial({ color: 0xe2f3ff, transparent: true, opacity: 0.78, roughness: 0.14 });

  for (const side of [-1, 1]) {
    const midX = side * (run / 2);
    const midY = h + roofRise / 2;
    const rotZ = -side * pitch;

    // Refined shingled roof slope (0.2m thickness instead of bulky 0.36m slab)
    const slope = new THREE.Mesh(new THREE.BoxGeometry(slopeLen, 0.2, roofSpanZ), roofMat);
    slope.position.set(midX, midY, 0);
    slope.rotation.z = rotZ;
    slope.castShadow = true;
    slope.receiveShadow = true;
    group.add(slope);

    // Visible inner wood ceiling pitch planks underneath
    const inOffX = -side * Math.sin(pitch) * 0.14;
    const inOffY = -Math.cos(pitch) * 0.14;
    const innerCeiling = new THREE.Mesh(new THREE.BoxGeometry(slopeLen * 0.94, 0.08, d - 0.15), honeyWoodMat);
    innerCeiling.position.set(midX + inOffX, midY + inOffY, 0);
    innerCeiling.rotation.z = rotZ;
    group.add(innerCeiling);

    // Contoured snow blanket hugging the slope
    const snOffX = side * Math.sin(pitch) * 0.165;
    const snOffY = Math.cos(pitch) * 0.165;
    const snow = new THREE.Mesh(new THREE.BoxGeometry(slopeLen * 0.99, 0.13, roofSpanZ * 0.99), snowMat);
    snow.position.set(midX + snOffX, midY + snOffY, 0);
    snow.rotation.z = rotZ;
    snow.receiveShadow = true;
    group.add(snow);

    // Honey-wood fascia board + soft rounded cylindrical eave snow roll
    const fascia = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.2, roofSpanZ + 0.06), honeyWoodMat);
    fascia.position.set(side * (run - 0.02), h - 0.05, 0);
    group.add(fascia);

    const eaveSnow = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.12, roofSpanZ + 0.08, 8), snowMat);
    eaveSnow.rotation.x = Math.PI / 2;
    eaveSnow.scale.set(1.25, 1, 0.85);
    eaveSnow.position.set(side * (run - 0.02), h + 0.1, 0);
    group.add(eaveSnow);

    // Carved honey-wood bargeboards framing both front & back gable V's cleanly
    for (const gz of [-roofSpanZ / 2 + 0.05, roofSpanZ / 2 - 0.05]) {
      const bb = new THREE.Mesh(new THREE.BoxGeometry(slopeLen + 0.08, 0.24, 0.14), honeyWoodMat);
      bb.position.set(midX, midY - 0.04, gz);
      bb.rotation.z = rotZ;
      group.add(bb);
    }

    // Exposed rafter tails along West & East eaves
    for (let rz = -d / 2 + 0.6; rz <= d / 2 - 0.6; rz += 1.6) {
      const tail = new THREE.Mesh(new THREE.BoxGeometry(eaveOverhang * 0.85, 0.11, 0.11), darkTimberMat);
      tail.position.set(side * (w / 2 + eaveOverhang * 0.42), h - 0.12, rz);
      tail.rotation.z = rotZ;
      group.add(tail);
    }

    // Hanging icicles & warm fairy lights along West & East eaves
    for (let iz = -d / 2; iz <= d / 2; iz += 1.15) {
      const ic = new THREE.Mesh(icicleGeo, icicleMat);
      ic.position.set(side * (run + 0.02), h - 0.22 - (Math.abs(Math.round(iz * 3)) % 3) * 0.05, iz);
      ic.rotation.x = Math.PI;
      group.add(ic);
    }
    addFairyStrand(
      new THREE.Vector3(side * (run + 0.04), h - 0.08, -d / 2 - 0.25),
      new THREE.Vector3(side * (run + 0.04), h - 0.08, d / 2 + 0.25),
      14,
      0.06
    );
  }
  // Soft rounded cylindrical snow ridge along Z
  const ridgeSnow = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.2, roofSpanZ + 0.1, 10), snowMat);
  ridgeSnow.rotation.x = Math.PI / 2;
  ridgeSnow.scale.set(1.25, 1, 0.85);
  ridgeSnow.position.set(0, h + roofRise + 0.14, 0);
  group.add(ridgeSnow);

  // Warm yellow fairy lights tracing the iconic front gable V!
  const frontBargeZ = -roofSpanZ / 2 - 0.04;
  addFairyStrand(
    new THREE.Vector3(-run, h - 0.06, frontBargeZ),
    new THREE.Vector3(0, h + roofRise - 0.02, frontBargeZ),
    11,
    0.05
  );
  addFairyStrand(
    new THREE.Vector3(0, h + roofRise - 0.02, frontBargeZ),
    new THREE.Vector3(run, h - 0.06, frontBargeZ),
    11,
    0.05
  );

  // Two Pitched-Gable Side Dormers on the West & East roof slopes (cleanly lighting the loft!)
  const addCottageDormer = (side: -1 | 1, dz: number) => {
    const dg = new THREE.Group();
    const dw = 2.05;
    const dh = 1.25;
    const dd = 1.65;
    const dRise = 0.82;
    dg.position.set(side * (w * 0.29), h + 0.38, dz);
    dg.rotation.y = side === -1 ? Math.PI / 2 : -Math.PI / 2;
    group.add(dg);

    const body = new THREE.Mesh(new THREE.BoxGeometry(dw, dh, dd), plasterMat);
    body.position.set(0, dh / 2, 0);
    body.castShadow = true;
    dg.add(body);
    const gShape = new THREE.Shape();
    gShape.moveTo(-dw / 2, 0);
    gShape.lineTo(dw / 2, 0);
    gShape.lineTo(0, dRise);
    gShape.closePath();
    const gGeo = new THREE.ExtrudeGeometry(gShape, { depth: 0.14, bevelEnabled: false });
    gGeo.translate(0, 0, -0.07);
    const gMesh = new THREE.Mesh(gGeo, plasterMat);
    gMesh.position.set(0, dh, -dd / 2 + 0.04);
    dg.add(gMesh);

    const dRun = dw / 2 + 0.22;
    const dSlope = Math.sqrt(dRun * dRun + dRise * dRise);
    const dPitch = Math.atan2(dRise, dRun);
    for (const s of [-1, 1]) {
      const sl = new THREE.Mesh(new THREE.BoxGeometry(dSlope, 0.11, dd + 0.34), roofMat);
      sl.position.set(s * (dRun / 2), dh + dRise / 2, -0.04);
      sl.rotation.z = -s * dPitch;
      sl.castShadow = true;
      dg.add(sl);
      const sn = new THREE.Mesh(new THREE.BoxGeometry(dSlope * 0.98, 0.08, dd + 0.32), snowMat);
      sn.position.set(s * (dRun / 2) + s * Math.sin(dPitch) * 0.08, dh + dRise / 2 + Math.cos(dPitch) * 0.08, -0.04);
      sn.rotation.z = -s * dPitch;
      dg.add(sn);
    }
    const dWin = new THREE.Mesh(new THREE.PlaneGeometry(1.02, 0.84), windowGlassMat);
    dWin.position.set(0, dh * 0.5, -dd / 2 - 0.04);
    dWin.rotation.y = Math.PI;
    dg.add(dWin);
    const dFrame = new THREE.Mesh(new THREE.BoxGeometry(1.16, 0.98, 0.12), honeyWoodMat);
    dFrame.position.set(0, dh * 0.5, -dd / 2 + 0.01);
    dg.add(dFrame);
  };
  addCottageDormer(-1, -1.6);
  addCottageDormer(1, -1.6);

  // Signature Landmark Round Glowing Attic Window in the front gable + soft golden light cone!
  const awY = h + 1.62;
  const awZ = front - 0.22;
  const roundRing = new THREE.Mesh(new THREE.TorusGeometry(1.18, 0.16, 12, 28), honeyWoodMat);
  roundRing.position.set(0, awY, awZ);
  group.add(roundRing);
  const roundGlass = new THREE.Mesh(new THREE.CircleGeometry(1.12, 28), windowGlassMat);
  roundGlass.position.set(0, awY, awZ - 0.04);
  roundGlass.rotation.y = Math.PI;
  group.add(roundGlass);
  for (let i = 0; i < 4; i++) {
    const spoke = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.07, 0.08), darkTimberMat);
    spoke.position.set(0, awY, awZ - 0.06);
    spoke.rotation.z = (i * Math.PI) / 4;
    group.add(spoke);
  }
  addHalo(0, awY, awZ - 0.35, 3.6, 0.42);
  // Soft volumetric golden light cone beaming down from the signature round attic window
  const lightCone = new THREE.Mesh(new THREE.ConeGeometry(3.2, 8.5, 20, 1, true), coneMat);
  lightCone.position.set(0, awY - 3.6, awZ - 3.2);
  lightCone.rotation.x = 0.62;
  group.add(lightCone);

  // Grounded Exterior Stone Chimney Breast on the East Kitchen Wall (replaces floating horizontal lean-to slab!)
  addBox([w / 2 + 0.32, 3.2, 2.2], [0.68, 6.4, 1.55], stoneMat, false, 0, 0, true);
  addBox([w / 2 + 0.36, 3.35, 2.2], [0.78, 0.14, 1.66], stoneMat, false, 0, 0, true);

  // Two Smoking Stone Chimneys (big main central-west stack + smaller east kitchen chimney)
  const addChimney = (x: number, yBase: number, z: number, cw: number, ch: number, cd: number) => {
    addBox([x, yBase + ch / 2, z], [cw, ch, cd], stoneMat);
    addBox([x, yBase + ch + 0.12, z], [cw + 0.28, 0.2, cd + 0.28], darkTimberMat);
    addBox([x, yBase + ch + 0.24, z], [cw + 0.24, 0.1, cd + 0.24], snowMat);
    for (const px of [-cw * 0.22, cw * 0.22]) {
      addCyl([x + px, yBase + ch + 0.42, z], 0.14, 0.17, 0.36, new THREE.MeshStandardMaterial({ color: 0xa65239, roughness: 0.8 }), false, 10);
    }
    const puffs: THREE.Mesh[] = [];
    const origin = new THREE.Vector3(cx + x, yBase + ch + 0.75, cz + z);
    const smMat = new THREE.MeshBasicMaterial({ color: 0xe3ebf5, transparent: true, opacity: 0.28, depthWrite: false });
    for (let i = 0; i < 6; i++) {
      const p = new THREE.Mesh(sphereGeo, smMat);
      p.scale.setScalar(0.24 + i * 0.06);
      p.position.set(origin.x, origin.y + i * 0.42, origin.z);
      scene.add(p);
      puffs.push(p);
    }
    smokePuffs.push({ puffs, origin });
  };
  addChimney(-5.2, h + 0.9, -1.2, 1.38, 3.6, 1.2);  // Main big chimney above living room fireplace
  addChimney(4.8, h + 0.8, 2.2, 1.05, 3.2, 0.96);  // Smaller second chimney above kitchen hearth

  // Exterior windows on ground floor & upper loft sides (balanced across all 4 walls!)
  addWindow(-4.8, 2.15, front - 0.16, 0, 1.35, 1.45, true, true);
  addWindow(4.8, 2.15, front - 0.16, 0, 1.35, 1.45, true, true);
  addWindow(-4.8, 4.75, front - 0.16, 0, 1.2, 1.18, false, true);       // Upper front west window
  addWindow(4.8, 4.75, front - 0.16, 0, 1.2, 1.18, false, true);        // Upper front east window
  addWindow(-w / 2 - 0.16, 2.15, -4.4, Math.PI / 2, 1.2, 1.3, true, true);
  addWindow(-w / 2 - 0.16, 2.15, 3.2, Math.PI / 2, 1.2, 1.3, false, true);
  addWindow(w / 2 + 0.16, 2.15, -3.6, -Math.PI / 2, 1.2, 1.3, false, true);
  addWindow(-w / 2 - 0.16, 4.75, 4.8, Math.PI / 2, 1.1, 1.1, false, true);  // Loft west window
  addWindow(w / 2 + 0.16, 4.75, 4.8, -Math.PI / 2, 1.1, 1.1, false, true);  // Loft east window
  addWindow(-3.2, 4.75, back + 0.16, Math.PI, 1.2, 1.1, false, true);       // Loft back window
  addWindow(3.6, 4.75, back + 0.16, Math.PI, 1.2, 1.1, false, true);        // Loft bedroom window

  // ===========================================================================
  // COVERED FRONT PORCH + CENTRAL GABLED PEDIMENT + SNOW-DUSTED FRONT GARDEN
  // ===========================================================================
  const porchW = 5.4;
  const porchDepth = 1.95;
  const porchZ = front - porchDepth / 2 - 0.1;
  // Wooden porch deck & steps (low walkable)
  addBox([0, 0.12, porchZ], [porchW, 0.24, porchDepth], honeyWoodMat);
  addBox([0, 0.06, front - porchDepth - 0.3], [2.4, 0.12, 0.42], stoneMat);
  // Porch roof + snow cap + eave fairy lights
  addBox([0, 3.05, porchZ], [porchW + 0.44, 0.16, porchDepth + 0.34], roofMat, false, 0, -0.18);
  addBox([0, 3.17, porchZ], [porchW + 0.48, 0.1, porchDepth + 0.36], snowMat, false, 0, -0.18);
  // Charming gabled entry pediment over the center porch bay
  const pedW = 2.45;
  const pedRise = 0.72;
  const pedShape = new THREE.Shape();
  pedShape.moveTo(-pedW / 2, 0);
  pedShape.lineTo(pedW / 2, 0);
  pedShape.lineTo(0, pedRise);
  pedShape.closePath();
  const pedGeo = new THREE.ExtrudeGeometry(pedShape, { depth: 0.12, bevelEnabled: false });
  pedGeo.translate(0, 0, -0.06);
  const pedMesh = new THREE.Mesh(pedGeo, plasterMat);
  pedMesh.position.set(0, 2.94, front - porchDepth - 0.06);
  group.add(pedMesh);
  const pedRun = pedW / 2 + 0.18;
  const pedSlope = Math.sqrt(pedRun * pedRun + pedRise * pedRise);
  const pedPitch = Math.atan2(pedRise, pedRun);
  for (const s of [-1, 1]) {
    const psl = new THREE.Mesh(new THREE.BoxGeometry(pedSlope, 0.1, porchDepth + 0.35), roofMat);
    psl.position.set(s * (pedRun / 2), 2.94 + pedRise / 2, porchZ);
    psl.rotation.z = -s * pedPitch;
    psl.castShadow = true;
    group.add(psl);
    const psn = new THREE.Mesh(new THREE.BoxGeometry(pedSlope * 0.98, 0.08, porchDepth + 0.33), snowMat);
    psn.position.set(s * (pedRun / 2) + s * Math.sin(pedPitch) * 0.08, 2.94 + pedRise / 2 + Math.cos(pedPitch) * 0.08, porchZ);
    psn.rotation.z = -s * pedPitch;
    group.add(psn);
  }
  addFairyStrand(
    new THREE.Vector3(-porchW / 2, 2.86, front - porchDepth - 0.12),
    new THREE.Vector3(porchW / 2, 2.86, front - porchDepth - 0.12),
    10,
    0.06
  );
  // Carved porch posts on stone plinths + diagonal knee braces + glowing lanterns
  for (const px of [-2.45, -1.15, 1.15, 2.45]) {
    addBox([px, 0.38, front - porchDepth], [0.28, 0.3, 0.28], stoneMat);
    addBox([px, 1.66, front - porchDepth], [0.16, 2.52, 0.16], honeyWoodMat, Math.abs(px) > 1.5);
    const bDir = px < 0 ? 1 : -1;
    const kb = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.09, 0.09), honeyWoodMat);
    kb.position.set(px + bDir * 0.18, 2.66, front - porchDepth);
    kb.rotation.z = bDir * 0.78;
    group.add(kb);
    if (Math.abs(px) < 1.5) {
      const cap = new THREE.Mesh(new THREE.ConeGeometry(0.16, 0.14, 8), ironMat);
      cap.position.set(px, 2.66, front - porchDepth - 0.12);
      group.add(cap);
      const glass = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.085, 0.22, 8), fairyBulbMat);
      glass.position.set(px, 2.48, front - porchDepth - 0.12);
      group.add(glass);
      addHalo(px, 2.48, front - porchDepth - 0.12, 1.85, 0.72);
    }
  }
  // Porch props: welcome mat, boot scraper, rocking chair (left), wooden bench (right), firewood stack
  addBox([0, 0.25, front - 0.65], [1.15, 0.03, 0.65], makeFabricMat(0x8c4230, 0.95));
  addBox([0.85, 0.28, front - 0.85], [0.28, 0.14, 0.16], ironMat); // Boot scraper
  // Porch rocking chair (left)
  addBox([-1.95, 0.62, front - 1.1], [0.58, 0.07, 0.55], darkTimberMat, true);
  addBox([-1.95, 1.02, front - 0.85], [0.56, 0.72, 0.07], darkTimberMat);
  for (const rx of [-2.22, -1.68]) {
    const rocker = new THREE.Mesh(new THREE.TorusGeometry(0.45, 0.028, 6, 14, Math.PI * 0.55), darkTimberMat);
    rocker.rotation.y = Math.PI / 2;
    rocker.rotation.z = Math.PI * 1.22;
    rocker.position.set(rx, 0.66, front - 1.1);
    group.add(rocker);
  }
  // Porch wooden bench (right) & firewood stack
  addBox([1.95, 0.58, front - 0.9], [1.05, 0.08, 0.45], honeyWoodMat, true);
  addBox([1.95, 0.86, front - 0.7], [1.05, 0.46, 0.07], honeyWoodMat);
  for (let row = 0; row < 3; row++) {
    for (let col = 0; col < 4; col++) {
      const log = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 0.45, 8), darkTimberMat);
      log.rotation.x = Math.PI / 2;
      log.position.set(-3.3 + col * 0.18, 0.32 + row * 0.14, front - 0.55);
      group.add(log);
    }
  }

  // Most lush signature festive wreath on Sindhu's Cottage front door + porch & window & Hero Tree balcony wreaths!
  const bowMat = makeFabricMat(0xc92a2a, 0.6);
  group.add(
    createWreath({
      position: [0, 2.24, front - 0.26],
      scale: 1.18,
      style: 'woodland-cardinal',
      seed: 101,
      lush: true,
      frontPlusZ: false
    })
  );
  // Outer porch post mini wreaths (cleanly clear of front windows!)
  group.add(
    createWreath({
      position: [-2.45, 2.15, front - porchDepth - 0.14],
      scale: 0.56,
      style: pickWreathStyle(0),
      seed: 102,
      frontPlusZ: false
    })
  );
  group.add(
    createWreath({
      position: [2.45, 2.15, front - porchDepth - 0.14],
      scale: 0.56,
      style: pickWreathStyle(4),
      seed: 103,
      frontPlusZ: false
    })
  );
  // Two interior wreaths framing the Hero Tree area along the loft railing (facing south toward entrance & tree!)
  for (const [wx, idx] of [[-1.7, 1], [2.4, 2]] as [number, number][]) {
    group.add(
      createWreath({
        position: [wx, 3.68, 2.55],
        scale: 0.85,
        style: pickWreathStyle(idx),
        seed: 110 + idx,
        frontPlusZ: false
      })
    );
  }

  // Door frame & Centered Hinged Door (reuses existing Door.ts!)
  addBox([-0.63, 1.0, front - 0.14], [0.14, 2.02, 0.24], darkTimberMat);
  addBox([0.63, 1.0, front - 0.14], [0.14, 2.02, 0.24], darkTimberMat);
  addBox([0, 2.02, front - 0.14], [1.46, 0.16, 0.28], darkTimberMat);
  const doorPivotWorld = new THREE.Vector3(cx - 0.55, 0, cz + front - 0.08);
  const door = new Door({
    id: 'sindhu-door',
    position: doorPivotWorld,
    rotation: 0,
    targetScene: 'town',
    targetSpawnId: 'sindhu-entry',
    locked: false,
    lockedMessage: '',
    decorative: false
  });
  scene.add(door.pivot);
  solids.addBox(new THREE.Vector3(cx, 0.95, cz + front - 0.08), new THREE.Vector3(1.12, 1.92, 0.22), 0);

  // Snow-dusted Front Garden: bare rose bushes, children's snowman, "Elfie's Cottage" signpost, garden rail fence
  // Wooden signpost "Elfie's Cottage"
  addBox([-2.55, 0.9, front - 2.65], [0.14, 1.8, 0.14], darkTimberMat, true);
  const cottageSign = new THREE.Mesh(
    new THREE.BoxGeometry(1.55, 0.52, 0.08),
    new THREE.MeshStandardMaterial({ map: createSignTexture("Elfie's Cottage", 'Welcome Inside'), roughness: 0.55 })
  );
  cottageSign.position.set(-2.55, 1.52, front - 2.65);
  cottageSign.rotation.y = 0.25;
  group.add(cottageSign);

  // Children's Snowman in the right front garden
  const smX = 4.6;
  const smZ = front - 1.65;
  const smBottom = new THREE.Mesh(sphereGeo, snowMat);
  smBottom.position.set(smX, 0.44, smZ);
  smBottom.scale.set(0.46, 0.42, 0.46);
  const smMid = new THREE.Mesh(sphereGeo, snowMat);
  smMid.position.set(smX, 0.98, smZ);
  smMid.scale.set(0.34, 0.32, 0.34);
  const smHead = new THREE.Mesh(sphereGeo, snowMat);
  smHead.position.set(smX, 1.42, smZ);
  smHead.scale.set(0.24, 0.24, 0.24);
  group.add(smBottom, smMid, smHead);
  const smScarf = new THREE.Mesh(new THREE.TorusGeometry(0.22, 0.05, 8, 16), bowMat);
  smScarf.rotation.x = Math.PI / 2;
  smScarf.position.set(smX, 1.24, smZ);
  group.add(smScarf);
  const smNose = new THREE.Mesh(new THREE.ConeGeometry(0.036, 0.2, 8), new THREE.MeshStandardMaterial({ color: 0xe87a24 }));
  smNose.position.set(smX, 1.42, smZ - 0.25);
  smNose.rotation.x = -Math.PI / 2;
  group.add(smNose);
  solids.addCircle(new THREE.Vector3(cx + smX, 0.8, cz + smZ), 0.5, 1.6);

  // Bare winter rose bushes with tiny red rosehips
  const roseHipMat = new THREE.MeshStandardMaterial({ color: 0xc22a2a });
  for (const [rx, rz] of [[-5.1, front - 1.5], [-4.2, front - 2.1], [3.5, front - 2.2]] as [number, number][]) {
    for (let b = 0; b < 5; b++) {
      const twig = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.022, 0.82, 5), darkTimberMat);
      twig.position.set(rx + Math.cos(b * 1.25) * 0.14, 0.38, rz + Math.sin(b * 1.25) * 0.14);
      twig.rotation.z = (b - 2) * 0.18;
      group.add(twig);
      const hip = new THREE.Mesh(sphereGeo, roseHipMat);
      hip.position.set(rx + Math.cos(b * 1.25) * 0.2, 0.72, rz + Math.sin(b * 1.25) * 0.2);
      hip.scale.setScalar(0.035);
      group.add(hip);
    }
  }

  // Garden rustic rail fence around the yard with open front garden gate
  const yardW = w + 3.2;
  const yardD = d + 4.4;
  const yardFrontZ = front - 2.9;
  const yardBackZ = back + 1.5;
  const fenceRuns: Array<{ x: number; z: number; len: number; axis: 'x' | 'z' }> = [
    { x: -yardW / 2, z: (yardFrontZ + yardBackZ) / 2, len: yardD, axis: 'z' },
    { x: yardW / 2, z: (yardFrontZ + yardBackZ) / 2, len: yardD, axis: 'z' },
    { x: 0, z: yardBackZ, len: yardW, axis: 'x' },
    { x: -yardW / 4 - 0.9, z: yardFrontZ, len: yardW / 2 - 1.8, axis: 'x' },
    { x: yardW / 4 + 0.9, z: yardFrontZ, len: yardW / 2 - 1.8, axis: 'x' }
  ];
  for (const seg of fenceRuns) {
    const alongZ = seg.axis === 'z';
    addBox([seg.x, 0.48, seg.z], [alongZ ? 0.24 : seg.len, 0.92, alongZ ? seg.len : 0.24], darkTimberMat, true);
    addBox([seg.x, 0.98, seg.z], [alongZ ? 0.28 : seg.len, 0.09, alongZ ? seg.len : 0.28], snowMat);
  }
  for (const gx of [-1.85, 1.85]) {
    addBox([gx, 1.15, yardFrontZ], [0.24, 2.3, 0.24], honeyWoodMat, true);
    const lanternGlass = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.09, 0.24, 8), fairyBulbMat);
    lanternGlass.position.set(gx, 2.42, yardFrontZ);
    group.add(lanternGlass);
    addHalo(gx, 2.42, yardFrontZ, 2.1, 0.72);
  }

  // ===========================================================================
  // 2. DOUBLE-HEIGHT INTERIOR STRUCTURE, EXPOSED BEAMS, L-STAIRCASE & LOFT DECK
  // ===========================================================================
  // Exposed dark timber ceiling tie-beams & vertical king posts at y = 6.35m
  for (const bz of [-5.2, -2.6, 0, 2.6, 5.2]) {
    addBox([0, h - 0.2, bz], [w - 0.4, 0.28, 0.26], darkTimberMat, false, 0, 0, false);
    addBox([0, h + roofRise * 0.46, bz], [0.22, roofRise * 0.85, 0.22], darkTimberMat, false, 0, 0, false);
    // Draped ceiling fairy-light strands & hanging pine garlands along beams
    addFairyStrand(new THREE.Vector3(-6.8, h - 0.36, bz), new THREE.Vector3(6.8, h - 0.36, bz), 12, 0.24);
  }

  // SECOND FLOOR LOFT DECK (y = 3.2m, covering back third z ∈ [2.75, 7.25])
  // Main east loft floor (x: -3.2 .. +7.25, z: 2.75 .. 7.25)
  addBox([2.025, loftFloorY - 0.09, 5.0], [10.45, 0.18, 4.5], floorPlankMat, false, 0, 0, false);
  // West loft viewing balcony (x: -5.35 .. -3.2, z: 2.75 .. 5.48)
  addBox([-4.275, loftFloorY - 0.09, 4.115], [2.15, 0.18, 2.73], floorPlankMat, false, 0, 0, false);
  // Heavy loft support timber beam & posts
  addBox([0.95, loftFloorY - 0.24, 2.84], [12.7, 0.24, 0.24], darkTimberMat);
  for (const sx of [-5.25, -2.05, 2.45]) {
    addBox([sx, (loftFloorY - 0.24) / 2, 2.84], [0.24, loftFloorY - 0.24, 0.24], darkTimberMat, true);
  }

  // Carved Wooden Balustrade along front of Loft overlooking Living Room & Hero Tree!
  // Solid loft-level collider (y: 3.2..4.4) keeps player safely on loft without blocking ground floor!
  addBox([0.95, loftFloorY + 0.96, 2.82], [12.6, 0.1, 0.14], honeyWoodMat);
  solids.addBox(new THREE.Vector3(cx + 0.95, loftFloorY + 0.6, cz + 2.82), new THREE.Vector3(12.6, 1.2, 0.24), 0);
  // Balusters (instanced for 60fps!)
  const balusterCount = 34;
  const balusters = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.032, 0.04, 0.92, 8), honeyWoodMat, balusterCount);
  const dummy = new THREE.Object3D();
  for (let i = 0; i < balusterCount; i++) {
    dummy.position.set(-5.2 + (i / (balusterCount - 1)) * 12.2, loftFloorY + 0.48, 2.82);
    dummy.rotation.set(0, 0, 0);
    dummy.scale.setScalar(1);
    dummy.updateMatrix();
    balusters.setMatrixAt(i, dummy.matrix);
  }
  group.add(balusters);
  // West edge railing of loft balcony (x = -5.32, z: 2.8..5.45)
  addBox([-5.32, loftFloorY + 0.96, 4.12], [0.14, 0.1, 2.65], honeyWoodMat);
  solids.addBox(new THREE.Vector3(cx - 5.32, loftFloorY + 0.6, cz + 4.12), new THREE.Vector3(0.24, 1.2, 2.65), 0);

  // ===========================================================================
  // WIDE L-SHAPED WOODEN STAIRCASE + GARLAND + RUNNER + UNDER-STAIRS NOOK
  // ===========================================================================
  const runnerMat = makeFabricMat(0x9e2928, 0.92);
  // Flight 1 (west wall, x ∈ [-7.2, -5.45], z: 1.5 -> 5.4, y: 0.08 -> 2.00) with closed risers & stringers
  const steps1 = 10;
  for (let i = 0; i < steps1; i++) {
    const t = (i + 0.5) / steps1;
    const sz = THREE.MathUtils.lerp(1.5, 5.4, t);
    const sy = THREE.MathUtils.lerp(0.08, 2.0, (i + 1) / steps1);
    addBox([-6.32, sy - 0.09, sz], [1.72, 0.18, 0.42], honeyWoodMat, false, 0, 0, false);
    addBox([-6.32, sy - 0.18, sz - 0.18], [1.68, 0.2, 0.05], darkTimberMat, false, 0, 0, false);
    addBox([-6.32, sy + 0.01, sz], [0.92, 0.02, 0.42], runnerMat, false, 0, 0, false);
    if (i % 3 === 1) {
      // Small warm step lantern on outer stair edge
      const sl = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.05, 0.15, 6), fairyBulbMat);
      sl.position.set(-5.58, sy + 0.1, sz);
      group.add(sl);
    }
  }
  // Structural timber stringer beams supporting Flight 1
  for (const stx of [-7.14, -5.48]) {
    const str1 = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.26, 4.35), darkTimberMat);
    str1.position.set(stx, 0.96, 3.45);
    str1.rotation.x = -Math.atan2(1.92, 3.9);
    group.add(str1);
  }
  // Mid-Landing platform (x: -7.2 .. -5.4, z: 5.4 .. 7.2, y = 2.00) + corner support post
  addBox([-6.3, 1.91, 6.3], [1.85, 0.18, 1.85], honeyWoodMat, false, 0, 0, false);
  addBox([-6.3, 2.01, 6.3], [1.1, 0.02, 1.1], runnerMat, false, 0, 0, false);
  addBox([-5.45, 0.96, 5.45], [0.18, 1.92, 0.18], darkTimberMat, false, 0, 0, false);
  // Flight 2 (turns east, x: -5.4 -> -3.15, z ∈ [5.5, 7.2], y: 2.00 -> 3.20) with closed risers & stringers
  const steps2 = 6;
  for (let i = 0; i < steps2; i++) {
    const t = (i + 0.5) / steps2;
    const sx = THREE.MathUtils.lerp(-5.4, -3.15, t);
    const sy = THREE.MathUtils.lerp(2.0, 3.2, (i + 1) / steps2);
    addBox([sx, sy - 0.09, 6.35], [0.42, 0.18, 1.72], honeyWoodMat, false, 0, 0, false);
    addBox([sx - 0.18, sy - 0.18, 6.35], [0.05, 0.2, 1.68], darkTimberMat, false, 0, 0, false);
    addBox([sx, sy + 0.01, 6.35], [0.41, 0.02, 0.92], runnerMat, false, 0, 0, false);
  }
  for (const stz of [5.52, 7.18]) {
    const str2 = new THREE.Mesh(new THREE.BoxGeometry(2.55, 0.24, 0.12), darkTimberMat);
    str2.position.set(-4.28, 2.52, stz);
    str2.rotation.z = Math.atan2(1.2, 2.25);
    group.add(str2);
  }
  // Stair carved newel posts, garland-wrapped handrails, framed stair-wall pictures & safety colliders
  addBox([-5.45, 0.65, 1.55], [0.18, 1.2, 0.18], darkTimberMat);
  addBox([-5.45, 2.55, 5.45], [0.18, 1.2, 0.18], darkTimberMat);
  addBox([-3.18, 3.75, 5.48], [0.18, 1.2, 0.18], darkTimberMat);
  // Flight 1 handrail + garland + fairy lights + collider (keeps player from stepping off east side of stairs)
  const rail1 = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.1, 4.35), darkTimberMat);
  rail1.position.set(-5.45, 2.02, 3.5);
  rail1.rotation.x = -Math.atan2(1.92, 3.9);
  group.add(rail1);
  addFairyStrand(new THREE.Vector3(-5.42, 1.05, 1.55), new THREE.Vector3(-5.42, 2.95, 5.45), 10, 0.04);
  solids.addBox(new THREE.Vector3(cx - 5.4, 2.1, cz + 3.6), new THREE.Vector3(0.16, 1.8, 3.8), 0);
  // Flight 2 handrail + collider along south edge (z = 5.48)
  const rail2 = new THREE.Mesh(new THREE.BoxGeometry(2.55, 0.1, 0.1), darkTimberMat);
  rail2.position.set(-4.3, 3.56, 5.48);
  rail2.rotation.z = Math.atan2(1.2, 2.25);
  group.add(rail2);
  addFairyStrand(new THREE.Vector3(-5.4, 2.95, 5.48), new THREE.Vector3(-3.18, 4.15, 5.48), 7, 0.03);
  solids.addBox(new THREE.Vector3(cx - 4.3, 3.4, cz + 5.48), new THREE.Vector3(2.25, 1.4, 0.16), 0);

  // Framed pictures climbing along the west staircase wall
  for (let i = 0; i < 4; i++) {
    const py = 1.65 + i * 0.55;
    const pz = 2.0 + i * 1.1;
    addBox([-7.26, py, pz], [0.05, 0.52, 0.44], darkTimberMat);
    const art = new THREE.Mesh(
      new THREE.PlaneGeometry(0.34, 0.42),
      new THREE.MeshStandardMaterial({ map: getKitchenTexture('kitchen-painting'), roughness: 0.65 })
    );
    art.position.set(-7.22, py, pz);
    art.rotation.y = Math.PI / 2;
    group.add(art);
  }

  // Under-Stairs Cozy Nook (x ≈ -5.2 .. -6.5, z ≈ 3.8 .. 6.8, ground floor)
  addBox([-6.4, 0.72, 6.2], [0.9, 1.35, 0.42], honeyWoodMat, true); // Under-stairs bookshelf
  addCyl([-5.7, 0.85, 4.5], 0.04, 0.16, 1.55, darkTimberMat);      // Under-stairs coat rack
  addBox([-6.6, 0.22, 4.8], [0.55, 0.3, 0.85], honeyWoodMat);      // Boot rack
  addCyl([-5.65, 0.34, 5.1], 0.14, 0.12, 0.52, brassMat);          // Umbrella stand

  // ===========================================================================
  // 3. GROUND FLOOR LAYOUT: ENTRY ZONE, LIVING ROOM, DINING & DECOR
  // ===========================================================================
  // ENTRY ZONE (inside front door z = -7.25)
  addBox([0, 0.095, -6.75], [1.25, 0.025, 0.72], makeFabricMat(0x7c4832, 0.95)); // Doormat
  // Mistletoe over front door
  const mistletoe = new THREE.Mesh(sphereGeo, pineMat);
  mistletoe.position.set(0, 2.32, -7.12);
  mistletoe.scale.set(0.18, 0.14, 0.14);
  group.add(mistletoe);
  // Left of door: Coat rack with green cloak & red scarf + boot rack
  addCyl([-2.05, 0.95, -6.85], 0.04, 0.22, 1.8, darkTimberMat, true);
  addBox([-2.05, 1.25, -6.78], [0.36, 0.88, 0.16], makeFabricMat(0x24623d, 0.9)); // Green cloak
  addBox([-1.92, 1.48, -6.72], [0.14, 0.54, 0.08], makeFabricMat(0xc42e2e, 0.9)); // Red scarf
  addBox([-2.75, 0.22, -6.92], [0.78, 0.3, 0.38], honeyWoodMat, true);
  // Right of door: Console table with key bowl & candle + round mirror in wooden frame
  addBox([2.15, 0.45, -6.92], [1.15, 0.78, 0.44], honeyWoodMat, true);
  addCyl([1.95, 0.88, -6.92], 0.12, 0.08, 0.08, brassMat); // Bowl of keys
  addCandle(2.45, 0.84, -6.92, 0.18);
  const mirrorFrame = new THREE.Mesh(new THREE.TorusGeometry(0.42, 0.06, 10, 22), honeyWoodMat);
  mirrorFrame.position.set(2.15, 1.65, -7.24);
  group.add(mirrorFrame);
  const mirrorGlass = new THREE.Mesh(
    new THREE.CircleGeometry(0.38, 22),
    new THREE.MeshStandardMaterial({ color: 0xb9cad9, roughness: 0.08, metalness: 0.9 })
  );
  mirrorGlass.position.set(2.15, 1.65, -7.22);
  group.add(mirrorGlass);

  // LIVING ROOM (centre-left, grouped around west-wall main stone fireplace at [-6.85, 0, -1.2])
  const lfx = -6.85;
  const lfz = -1.2;
  addBox([lfx + 0.15, 0.14, lfz], [1.15, 0.14, 2.5], stoneMat);
  addBox([lfx - 0.1, 1.25, lfz], [0.78, 2.35, 2.2], stoneMat, true);
  addBox([lfx - 0.15, 4.4, lfz], [0.65, 4.2, 1.55], stoneMat);
  // Firebox, embers, logs & animated roaring fire
  addBox([lfx + 0.2, 0.68, lfz], [0.28, 0.95, 1.25], new THREE.MeshStandardMaterial({ color: 0x161414 }));
  addBox([lfx + 0.22, 0.26, lfz], [0.26, 0.1, 0.88], livingEmberMat);
  for (let i = 0; i < 4; i++) {
    const fl = new THREE.Mesh(
      new THREE.ConeGeometry(0.2 - i * 0.025, 0.65 - i * 0.06, 8),
      new THREE.MeshBasicMaterial({ color: i % 2 ? 0xffae33 : 0xff7722, transparent: true, opacity: 0.9 })
    );
    fl.position.set(lfx + 0.24, 0.56 + (i % 2) * 0.06, lfz + (i - 1.5) * 0.16);
    group.add(fl);
    livingFlames.push(fl);
  }
  addHalo(lfx + 0.45, 0.72, lfz, 2.0, 0.36);
  // Living fireplace carved mantel + stockings, garland, candles, clock & framed painting
  addBox([lfx + 0.22, 2.25, lfz], [0.46, 0.16, 2.48], darkTimberMat);
  for (let i = -3; i <= 3; i++) {
    const tuft = new THREE.Mesh(sphereGeo, pineMat);
    tuft.position.set(lfx + 0.42, 2.28, lfz + i * 0.32);
    tuft.scale.setScalar(0.11);
    group.add(tuft);
  }
  for (let i = -1; i <= 1; i++) {
    addBox([lfx + 0.44, 1.98, lfz + i * 0.58], [0.06, 0.34, 0.15], makeFabricMat(i === 0 ? 0x266b43 : 0xb82e2e));
  }
  addCandle(lfx + 0.26, 2.33, lfz - 0.82, 0.24);
  addCandle(lfx + 0.26, 2.33, lfz + 0.82, 0.2);
  // Mantel clock & painting
  addBox([lfx + 0.26, 2.52, lfz + 0.35], [0.16, 0.34, 0.28], darkTimberMat);
  const lClock = new THREE.Mesh(new THREE.PlaneGeometry(0.2, 0.2), new THREE.MeshStandardMaterial({ map: getKitchenTexture('kitchen-clock') }));
  lClock.position.set(lfx + 0.35, 2.53, lfz + 0.35);
  lClock.rotation.y = Math.PI / 2;
  group.add(lClock);
  addBox([lfx + 0.2, 2.88, lfz - 0.25], [0.08, 0.75, 0.92], darkTimberMat);
  const lPaint = new THREE.Mesh(new THREE.PlaneGeometry(0.8, 0.62), new THREE.MeshStandardMaterial({ map: getKitchenTexture('kitchen-painting') }));
  lPaint.position.set(lfx + 0.25, 2.88, lfz - 0.25);
  lPaint.rotation.y = Math.PI / 2;
  group.add(lPaint);

  // Cat bed by living hearth
  const catRing = new THREE.Mesh(new THREE.TorusGeometry(0.32, 0.11, 8, 14), makeFabricMat(0xc47b4e, 0.95));
  catRing.rotation.x = Math.PI / 2;
  catRing.position.set(lfx + 1.05, 0.18, lfz + 1.48);
  group.add(catRing);

  // Open-front Bookshelves flanking both sides of the living fireplace (real recessed shelves so all 48 books are visible!)
  for (const bsz of [-3.15, 0.72]) {
    addBox([-7.22, 1.15, bsz], [0.06, 2.15, 1.35], darkTimberMat); // Back panel
    addBox([-7.02, 1.15, bsz - 0.65], [0.44, 2.15, 0.06], darkTimberMat); // South side
    addBox([-7.02, 1.15, bsz + 0.65], [0.44, 2.15, 0.06], darkTimberMat); // North side
    addBox([-7.0, 2.22, bsz], [0.5, 0.08, 1.42], darkTimberMat); // Crown top
    for (const sy of [0.28, 0.84, 1.4, 1.94]) {
      addBox([-7.02, sy, bsz], [0.42, 0.05, 1.28], honeyWoodMat);
    }
    solids.addBox(new THREE.Vector3(cx - 7.02, 1.15, cz + bsz), new THREE.Vector3(0.46, 2.15, 1.35), 0);
  }
  const bookCount = 48;
  const booksInst = new THREE.InstancedMesh(
    boxGeo,
    new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.75 }),
    bookCount
  );
  const bookColors = [0x9c2e2e, 0x2d5e42, 0x35537a, 0xc29442, 0x6b4166, 0x7a4e32];
  const colTmp = new THREE.Color();
  for (let i = 0; i < bookCount; i++) {
    const shelfGroup = i < 24 ? -3.15 : 0.72;
    const localI = i % 24;
    const row = Math.floor(localI / 8);
    const col = localI % 8;
    dummy.position.set(-6.92, 0.45 + row * 0.56, shelfGroup - 0.48 + col * 0.135);
    dummy.rotation.set(0, 0, (i % 5 === 0 ? 0.08 : 0));
    dummy.scale.set(0.24, 0.24 + (i % 3) * 0.04, 0.08);
    dummy.updateMatrix();
    booksInst.setMatrixAt(i, dummy.matrix);
    colTmp.setHex(bookColors[i % bookColors.length]);
    booksInst.setColorAt(i, colTmp);
  }
  booksInst.instanceMatrix.needsUpdate = true;
  if (booksInst.instanceColor) booksInst.instanceColor.needsUpdate = true;
  group.add(booksInst);

  // Living room thick woven rug
  addBox([-4.25, 0.095, -1.2], [3.6, 0.02, 4.4], new THREE.MeshStandardMaterial({ map: getKitchenTexture('kitchen-rug'), roughness: 0.94 }), false, 0, 0, false);

  // Large cushioned Burgundy Sofa facing the fireplace (with wooden legs, seat cushions, throw pillows & folded blanket)
  const burgundyMat = makeFabricMat(0x7c202a, 0.88);
  const burgundyDarkMat = makeFabricMat(0x611720, 0.9);
  const blanketMat = makeFabricMat(0xe8d7b2, 0.94);
  const pillowGoldMat = makeFabricMat(0xd4a44a, 0.88);
  // Sofa base frame & 4 wooden legs
  addBox([-2.75, 0.28, -1.2], [0.96, 0.16, 2.26], burgundyDarkMat, true);
  for (const lx of [-3.16, -2.34]) {
    for (const lz of [-2.24, -0.16]) addBox([lx, 0.14, lz], [0.08, 0.18, 0.08], darkTimberMat);
  }
  // 3 plump seat cushions
  for (let ci = -1; ci <= 1; ci++) {
    addBox([-2.78, 0.44, -1.2 + ci * 0.68], [0.84, 0.16, 0.64], burgundyMat);
  }
  // Backrest & rolled armrests
  addBox([-2.36, 0.82, -1.2], [0.24, 0.72, 2.24], burgundyMat);
  addBox([-2.75, 0.6, -2.28], [0.96, 0.44, 0.22], burgundyDarkMat);
  addBox([-2.75, 0.6, -0.12], [0.96, 0.44, 0.22], burgundyDarkMat);
  // Cozy throw pillows & neatly folded blanket on sofa arm
  const p1 = addBox([-2.54, 0.66, -1.92], [0.16, 0.34, 0.36], pillowGoldMat, false, 0.24);
  p1.rotation.z = 0.22;
  const p2 = addBox([-2.54, 0.66, -0.48], [0.16, 0.34, 0.36], blanketMat, false, -0.22);
  p2.rotation.z = 0.22;
  addBox([-2.75, 0.84, -0.12], [0.76, 0.07, 0.26], blanketMat); // Folded blanket draped neatly over arm

  // Two Armchairs (one patterned, one green velvet — with wooden legs, cushions & armrests!)
  const greenVelvetMat = makeFabricMat(0x235b3f, 0.82);
  const patternChairMat = makeFabricMat(0xa65c3a, 0.88);
  const addArmchair = (ax: number, az: number, backSide: -1 | 1, mat: THREE.Material) => {
    addBox([ax, 0.28, az], [0.86, 0.16, 0.86], mat, true);
    addBox([ax, 0.43, az], [0.72, 0.15, 0.72], mat);
    addBox([ax, 0.78, az + backSide * 0.34], [0.84, 0.64, 0.18], mat);
    for (const sx of [-0.36, 0.36]) {
      addBox([ax + sx, 0.56, az], [0.14, 0.38, 0.82], mat);
      for (const sz of [-0.35, 0.35]) {
        addBox([ax + sx, 0.14, az + sz], [0.07, 0.18, 0.07], darkTimberMat);
      }
    }
  };
  addArmchair(-4.45, -2.75, -1, patternChairMat);
  addArmchair(-4.45, 0.35, 1, greenVelvetMat);

  // Low Wooden Coffee Table with tea set, cookies plate, open book, candle & footstool
  addBox([-4.45, 0.42, -1.2], [0.88, 0.08, 1.38], honeyWoodMat, true);
  for (const lx of [-4.8, -4.1]) {
    for (const lz of [-1.78, -0.62]) addBox([lx, 0.24, lz], [0.08, 0.34, 0.08], darkTimberMat);
  }
  addCyl([-4.52, 0.54, -1.52], 0.11, 0.13, 0.16, new THREE.MeshStandardMaterial({ color: 0xf4ece0, roughness: 0.3 })); // Teapot
  addCyl([-4.35, 0.48, -1.12], 0.15, 0.14, 0.03, new THREE.MeshStandardMaterial({ color: 0xf0e4ce })); // Cookie plate
  addBox([-4.55, 0.48, -0.82], [0.28, 0.04, 0.22], new THREE.MeshStandardMaterial({ color: 0xf5ecd8 })); // Open book
  addCandle(-4.24, 0.46, -0.82, 0.16);
  addBox([-3.62, 0.28, -2.12], [0.46, 0.22, 0.46], burgundyMat, true); // Footstool cushion
  for (const fxOff of [-0.18, 0.18]) {
    for (const fzOff of [-0.18, 0.18]) addBox([-3.62 + fxOff, 0.13, -2.12 + fzOff], [0.06, 0.14, 0.06], darkTimberMat);
  }

  // Round Wooden Side Table with 4 legs + grounded brass table lamp & snow globe (no floating lampshade!)
  addCyl([-2.8, 0.68, -2.75], 0.36, 0.36, 0.06, honeyWoodMat, true);
  for (let li = 0; li < 4; li++) {
    const la = (li / 4) * Math.PI * 2 + Math.PI / 4;
    addBox([-2.8 + Math.cos(la) * 0.24, 0.36, -2.75 + Math.sin(la) * 0.24], [0.06, 0.6, 0.06], darkTimberMat);
  }
  addCyl([-2.82, 0.74, -2.77], 0.09, 0.11, 0.06, brassMat); // Lamp base resting on tabletop
  addCyl([-2.82, 0.84, -2.77], 0.025, 0.03, 0.16, brassMat); // Lamp stem
  addCyl([-2.82, 0.96, -2.77], 0.12, 0.18, 0.24, paperStarMat); // Table lamp shade
  addHalo(-2.82, 0.96, -2.77, 0.9, 0.22);
  const snowGlobe = new THREE.Mesh(
    sphereGeo,
    new THREE.MeshStandardMaterial({ color: 0xdff2ff, transparent: true, opacity: 0.75, roughness: 0.1 })
  );
  snowGlobe.position.set(-2.58, 0.79, -2.6);
  snowGlobe.scale.setScalar(0.08);
  group.add(snowGlobe);
  addCyl([-2.58, 0.725, -2.6], 0.065, 0.075, 0.035, darkTimberMat); // Snow globe wooden base

  // DINING AREA (under loft overhang at [0.1, 0, 4.55] — long table + 6 sturdy legged chairs + runner/candles/fruit/pitcher)
  const dtx = 0.1;
  const dtz = 4.55;
  addBox([dtx, 0.82, dtz], [2.75, 0.09, 1.12], honeyWoodMat, true);
  for (const lx of [dtx - 1.2, dtx + 1.2]) {
    for (const lz of [dtz - 0.45, dtz + 0.45]) addBox([lx, 0.44, lz], [0.1, 0.74, 0.1], darkTimberMat);
  }
  addBox([dtx, 0.875, dtz], [2.4, 0.015, 0.38], runnerMat);
  addCandle(dtx - 0.55, 0.88, dtz, 0.2);
  addCandle(dtx + 0.55, 0.88, dtz, 0.16);
  addCyl([dtx, 0.93, dtz], 0.22, 0.16, 0.12, honeyWoodMat); // Fruit bowl
  addCyl([dtx + 0.95, 0.98, dtz + 0.12], 0.08, 0.1, 0.24, new THREE.MeshStandardMaterial({ color: 0x3b6e8c, roughness: 0.3 })); // Pitcher
  // 6 mismatched chairs — properly grounded with 4 wooden legs each!
  const chairCols = [0x8b4632, 0x38664a, 0x5c3e2b, 0x455c78, 0x7c4f2e, 0x6e3535];
  for (let i = 0; i < 6; i++) {
    const side = i < 3 ? -1 : 1;
    const chX = dtx - 0.9 + (i % 3) * 0.9;
    const chZ = dtz + side * 0.82;
    const cMat = makeFabricMat(chairCols[i], 0.82);
    addBox([chX, 0.46, chZ], [0.44, 0.06, 0.44], cMat, true);
    addBox([chX, 0.78, chZ + side * 0.2], [0.44, 0.58, 0.06], cMat);
    for (const lx of [-0.18, 0.18]) {
      for (const lz of [-0.18, 0.18]) {
        addBox([chX + lx, 0.25, chZ + lz], [0.05, 0.42, 0.05], darkTimberMat);
      }
    }
  }

  // ===========================================================================
  // 4. FIRST-FLOOR WALL LIGHTING, CHANDELIER, PAPER STARS, ADVENT CALENDAR & TAPESTRY
  // ===========================================================================
  // Large Wrought-Iron Chandelier with flickering candles over the living room
  const chX = -3.8;
  const chY = 4.95;
  const chZ = -1.2;
  addCyl([chX, chY + 0.75, chZ], 0.04, 0.04, 1.5, ironMat);
  const chRing = new THREE.Mesh(new THREE.TorusGeometry(1.05, 0.055, 10, 26), ironMat);
  chRing.rotation.x = Math.PI / 2;
  chRing.position.set(chX, chY, chZ);
  group.add(chRing);
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    addCandle(chX + Math.cos(a) * 1.05, chY + 0.04, chZ + Math.sin(a) * 1.05, 0.18);
  }
  addHalo(chX, chY + 0.1, chZ, 2.2, 0.32);

  // Brass Wall Sconces (emissive + glow halos — zero extra PointLights!)
  for (const [sx, sy, sz] of [[-7.2, 2.35, -5.2], [7.2, 2.35, -5.2], [-3.2, 2.35, -7.2], [3.2, 2.35, -7.2]] as [number, number, number][]) {
    addBox([sx, sy, sz], [0.12, 0.24, 0.12], brassMat);
    const scBulb = new THREE.Mesh(new THREE.SphereGeometry(0.08, 8, 6), fairyBulbMat);
    scBulb.position.set(sx, sy + 0.14, sz);
    group.add(scBulb);
    addHalo(sx, sy + 0.14, sz, 1.45, 0.5);
  }

  // Glowing Hanging Paper Star Lanterns in the double-height space
  for (const [psx, psy, psz] of [[0.6, 5.15, -3.2], [-2.2, 5.45, 1.2], [3.2, 5.25, -4.6]] as [number, number, number][]) {
    addCyl([psx, psy + 0.65, psz], 0.012, 0.012, 1.2, ironMat);
    const starL = new THREE.Mesh(new THREE.OctahedronGeometry(0.32, 0), paperStarMat);
    starL.position.set(psx, psy, psz);
    group.add(starL);
    addHalo(psx, psy, psz, 1.7, 0.45);
  }

  // Advent Calendar with little numbered doors on the south-east wall + Firefly Jar Shelf
  addBox([5.6, 1.85, -7.24], [0.95, 1.15, 0.08], makeFabricMat(0x285e3f, 0.85));
  for (let r = 0; r < 4; r++) {
    for (let c = 0; c < 6; c++) {
      addBox([5.25 + c * 0.14, 1.48 + r * 0.24, -7.19], [0.1, 0.16, 0.03], (r + c) % 2 ? makeFabricMat(0xc43430) : brassMat);
    }
  }
  // Shelf with glowing firefly jars
  addBox([3.9, 1.75, -7.12], [1.1, 0.06, 0.26], honeyWoodMat);
  for (let j = 0; j < 4; j++) {
    const jx = 3.5 + j * 0.26;
    const jar = new THREE.Mesh(
      new THREE.CylinderGeometry(0.065, 0.065, 0.18, 10),
      new THREE.MeshStandardMaterial({ color: 0xdff0ff, transparent: true, opacity: 0.45, roughness: 0.15 })
    );
    jar.position.set(jx, 1.87, -7.12);
    group.add(jar);
    const fly = new THREE.Mesh(new THREE.SphereGeometry(0.025, 6, 5), fireflyMat);
    fly.position.set(jx, 1.88, -7.12);
    group.add(fly);
  }

  // Cushioned Window Seats + Potted Holly & Poinsettia + Handwoven Wall Tapestry
  for (const wx of [-4.4, 4.4]) {
    addBox([wx, 0.42, -6.92], [1.65, 0.54, 0.62], honeyWoodMat, true);
    addBox([wx, 0.73, -6.92], [1.58, 0.1, 0.56], makeFabricMat(0x8c2e32, 0.9));
  }
  // Potted poinsettia & holly near archway / entry
  for (const [px, pz, col] of [[2.15, -2.55, 0xc92c2c], [-5.2, -5.8, 0x266b43]] as [number, number, number][]) {
    addCyl([px, 0.28, pz], 0.22, 0.16, 0.36, new THREE.MeshStandardMaterial({ color: 0x9c5534 }), true, 10);
    const plant = new THREE.Mesh(sphereGeo, makeFabricMat(col, 0.85));
    plant.position.set(px, 0.58, pz);
    plant.scale.set(0.28, 0.26, 0.28);
    group.add(plant);
  }
  // Handwoven Wall Tapestry on north dining wall
  addBox([0.1, 2.0, 7.22], [2.4, 1.65, 0.06], new THREE.MeshStandardMaterial({ map: getKitchenTexture('kitchen-rug'), roughness: 0.92 }));

  // ===========================================================================
  // 5. SECOND FLOOR (LOFT) FURNITURE & READ-ONLY INTERACTABLE LORE DECOR
  // ===========================================================================
  const ly = loftFloorY; // 3.20

  // BEDROOM CORNER (East Loft: bed + quilt + pillows, bedside table + lamp + mug, slippers, wardrobe ajar, dresser + mirror + jewelry box)
  const bedGroup = new THREE.Group();
  bedGroup.position.set(5.45, ly, 5.75);
  group.add(bedGroup);
  const bedWood = (x: number, y: number, z: number, sx: number, sy: number, sz: number) => {
    const m = new THREE.Mesh(boxGeo, honeyWoodMat);
    m.position.set(x, y, z);
    m.scale.set(sx, sy, sz);
    bedGroup.add(m);
  };
  bedWood(0, 0.28, 0, 2.05, 0.36, 2.35);        // Bed frame
  bedWood(0, 0.72, 1.12, 2.15, 1.15, 0.14);     // Carved headboard
  bedWood(0, 0.48, -1.12, 2.1, 0.65, 0.12);     // Footboard
  const quilt = new THREE.Mesh(new THREE.BoxGeometry(1.94, 0.24, 2.15), makeFabricMat(0x9e3438, 0.92));
  quilt.position.set(0, 0.56, -0.04);
  bedGroup.add(quilt);
  // Patchwork squares & pillows
  for (const px of [-0.45, 0.45]) {
    const pil = new THREE.Mesh(new THREE.BoxGeometry(0.66, 0.18, 0.42), makeFabricMat(0xf5eee0, 0.92));
    pil.position.set(px, 0.74, 0.76);
    bedGroup.add(pil);
  }
  solids.addBox(new THREE.Vector3(cx + 5.45, ly + 0.6, cz + 5.75), new THREE.Vector3(2.15, 1.2, 2.45), 0);
  loreInteractables.push({
    object: bedGroup,
    label: 'inspect the bed',
    speaker: 'Loft Bedroom',
    text: "Elfie's bed. It looks barely slept in."
  });

  // Bedside table + grounded lamp (with base & stem!) + mug + slippers
  addBox([3.85, ly + 0.34, 6.55], [0.62, 0.66, 0.58], honeyWoodMat, true);
  addCyl([3.85, ly + 0.7, 6.55], 0.08, 0.1, 0.06, brassMat);
  addCyl([3.85, ly + 0.78, 6.55], 0.025, 0.028, 0.14, brassMat);
  addCyl([3.85, ly + 0.9, 6.55], 0.1, 0.16, 0.22, paperStarMat);
  addCyl([3.68, ly + 0.73, 6.38], 0.06, 0.055, 0.11, makeFabricMat(0xb83636, 0.35));
  for (const sOffset of [-0.12, 0.12]) {
    addBox([4.15, ly + 0.05, 5.2 + sOffset], [0.24, 0.08, 0.11], makeFabricMat(0x286644, 0.95));
  }

  // Wardrobe with one door slightly ajar & elf clothes peeking out
  addBox([6.82, ly + 1.05, 3.85], [0.75, 2.1, 1.35], darkTimberMat, true);
  const ajarDoor = new THREE.Mesh(new THREE.BoxGeometry(0.06, 1.95, 0.62), honeyWoodMat);
  ajarDoor.position.set(6.35, ly + 1.05, 3.55);
  ajarDoor.rotation.y = 0.55;
  group.add(ajarDoor);
  addBox([6.65, ly + 1.15, 3.7], [0.24, 0.82, 0.35], makeFabricMat(0x297549, 0.9)); // Hanging elf tunic peeking out

  // Dresser with framed mirror & jewelry box
  addBox([3.35, ly + 0.45, 3.6], [0.58, 0.88, 1.25], honeyWoodMat, true);
  addBox([3.12, ly + 1.28, 3.6], [0.06, 0.74, 0.62], darkTimberMat);
  addBox([3.35, ly + 0.95, 3.35], [0.22, 0.12, 0.16], brassMat); // Jewelry box

  // READING NOOK AT THE RAILING (West-Front Loft: armchair + blanket, floor lamp, books, brass Telescope!)
  addBox([-4.2, ly + 0.38, 4.45], [0.92, 0.44, 0.92], greenVelvetMat, true);
  addBox([-4.2, ly + 0.8, 4.82], [0.92, 0.6, 0.2], greenVelvetMat);
  addBox([-4.62, ly + 0.66, 4.45], [0.16, 0.46, 0.72], blanketMat);
  addCyl([-4.92, ly + 0.88, 4.65], 0.03, 0.16, 1.75, brassMat);
  addCyl([-4.92, ly + 1.82, 4.65], 0.14, 0.24, 0.32, paperStarMat);
  addHalo(-4.92, ly + 1.82, 4.65, 1.5, 0.45);
  addBox([-3.42, ly + 0.2, 4.32], [0.35, 0.36, 0.3], makeFabricMat(0x8f3430, 0.8)); // Stack of books

  // Brass Telescope pointed toward town through dormer window (READ-ONLY E INTERACTABLE)
  const telescopeGroup = new THREE.Group();
  telescopeGroup.position.set(-4.15, ly, 3.45);
  group.add(telescopeGroup);
  for (let leg = 0; leg < 3; leg++) {
    const a = (leg / 3) * Math.PI * 2;
    const lMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.02, 1.15, 6), darkTimberMat);
    lMesh.position.set(Math.cos(a) * 0.2, 0.52, Math.sin(a) * 0.2);
    lMesh.rotation.z = Math.cos(a) * 0.25;
    lMesh.rotation.x = -Math.sin(a) * 0.25;
    telescopeGroup.add(lMesh);
  }
  const tube = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.095, 1.05, 12), brassMat);
  tube.position.set(0, 1.12, -0.1);
  tube.rotation.x = Math.PI / 2 - 0.18;
  telescopeGroup.add(tube);
  solids.addCircle(new THREE.Vector3(cx - 4.15, ly + 0.6, cz + 3.45), 0.35, 1.3);
  loreInteractables.push({
    object: telescopeGroup,
    label: 'look through the telescope',
    speaker: 'Brass Telescope',
    text: 'The whole town glows from here.'
  });

  // ELF WORKSHOP TABLE (proper legged workbench with apron & lower shelf; tabletop sits cleanly at y = ly + 0.90!)
  addBox([0.35, ly + 0.86, 6.38], [3.85, 0.08, 1.15], honeyWoodMat, true);
  addBox([0.35, ly + 0.76, 6.38], [3.65, 0.12, 0.98], darkTimberMat);
  addBox([0.35, ly + 0.22, 6.38], [3.65, 0.06, 0.92], honeyWoodMat);
  for (const lx of [-1.46, 0.35, 2.16]) {
    for (const lz of [5.88, 6.88]) {
      addBox([lx, ly + 0.42, lz], [0.1, 0.84, 0.1], darkTimberMat);
    }
  }
  // Half-wrapped gifts, ribbons, paint pots, spools, glitter jar & tiny wooden toys
  addBox([-1.15, ly + 1.02, 6.35], [0.42, 0.24, 0.36], makeFabricMat(0xb88b5a, 0.8));
  addBox([-0.92, ly + 0.92, 6.08], [0.26, 0.03, 0.08], makeFabricMat(0xc93030, 0.5)); // Ribbon strip
  for (let sp = 0; sp < 4; sp++) {
    addCyl([0.35 + sp * 0.14, ly + 0.96, 6.62], 0.045, 0.045, 0.11, makeFabricMat([0xc93030, 0x2a7048, 0x3b6ea6, 0xe8bc48][sp], 0.5), false, 8);
  }
  const glitterJar = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 0.15, 8), paperStarMat);
  glitterJar.position.set(0.85, ly + 0.98, 6.22);
  group.add(glitterJar);
  addBox([0.55, ly + 0.94, 6.02], [0.22, 0.02, 0.05], ironMat); // Scissors

  // Stack of Letters addressed to residents + quill & inkwell (READ-ONLY E INTERACTABLE)
  const lettersGroup = new THREE.Group();
  lettersGroup.position.set(-0.45, ly + 0.92, 6.22);
  group.add(lettersGroup);
  for (let i = 0; i < 6; i++) {
    const env = new THREE.Mesh(
      new THREE.BoxGeometry(0.28, 0.024, 0.2),
      new THREE.MeshStandardMaterial({ map: getKitchenTexture('kitchen-note'), roughness: 0.85 })
    );
    env.position.set((i % 2) * 0.02, i * 0.026, (i % 3) * 0.015);
    env.rotation.y = (i - 2.5) * 0.09;
    lettersGroup.add(env);
  }
  const inkwell = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.05, 0.09, 8), ironMat);
  inkwell.position.set(0.24, 0.045, -0.06);
  lettersGroup.add(inkwell);
  const quill = new THREE.Mesh(new THREE.ConeGeometry(0.02, 0.24, 5), new THREE.MeshStandardMaterial({ color: 0xf7f2e6 }));
  quill.position.set(0.26, 0.16, -0.06);
  quill.rotation.z = -0.35;
  lettersGroup.add(quill);
  loreInteractables.push({
    object: lettersGroup,
    label: 'read the letters',
    speaker: 'Stack of Letters',
    text: 'Wishes from all over Paschia.'
  });

  // Half-finished Paper Star on workshop table (READ-ONLY E INTERACTABLE — story hint!)
  const paperStarObj = new THREE.Mesh(new THREE.OctahedronGeometry(0.2, 0), paperStarMat);
  paperStarObj.position.set(1.35, ly + 1.02, 6.22);
  paperStarObj.scale.set(1.1, 0.35, 1.1);
  group.add(paperStarObj);
  loreInteractables.push({
    object: paperStarObj,
    label: 'examine the paper star',
    speaker: 'Elf Workshop',
    text: 'A half-finished paper star, carefully folded with golden thread.'
  });

  // Wall Map of Paschia above the workshop (READ-ONLY E INTERACTABLE)
  const mapObj = new THREE.Mesh(
    new THREE.BoxGeometry(1.45, 0.95, 0.06),
    new THREE.MeshStandardMaterial({ map: createSignTexture('MAP OF PASCHIA', 'Every home marked in gold', '#5c422c', '#f8ebd0', '#e8be66'), roughness: 0.72 })
  );
  mapObj.position.set(1.9, ly + 1.75, 7.18);
  group.add(mapObj);
  loreInteractables.push({
    object: mapObj,
    label: 'inspect the wall map',
    speaker: 'Map of Paschia',
    text: 'A hand-drawn map of Paschia, with tiny golden pins marking every house.'
  });

  // Grounded Rocking chair by second window (with 4 legs & curved rockers!), wooden trunk with folded rug, loft bookshelf
  addBox([5.65, ly + 0.42, 3.45], [0.62, 0.07, 0.58], darkTimberMat, true);
  addBox([5.65, ly + 0.82, 3.72], [0.6, 0.72, 0.07], darkTimberMat);
  for (const rlx of [5.38, 5.92]) {
    for (const rlz of [3.2, 3.7]) addBox([rlx, ly + 0.22, rlz], [0.05, 0.38, 0.05], darkTimberMat);
    const lRock = new THREE.Mesh(new THREE.TorusGeometry(0.45, 0.026, 6, 14, Math.PI * 0.55), darkTimberMat);
    lRock.rotation.y = Math.PI / 2;
    lRock.rotation.z = Math.PI * 1.22;
    lRock.position.set(rlx, ly + 0.46, 3.45);
    group.add(lRock);
  }
  addBox([-2.2, ly + 0.34, 4.15], [1.15, 0.64, 0.62], darkTimberMat, true); // Wooden trunk
  addBox([-2.2, ly + 0.69, 4.15], [0.95, 0.07, 0.48], makeFabricMat(0x9e3434, 0.92)); // Rug on trunk
  addBox([-2.65, ly + 0.95, 6.9], [1.25, 1.85, 0.42], honeyWoodMat, true); // Loft bookshelf

  // Hanging swaying star mobile over the loft + sloped ceiling fairy lights
  const mobileGroup = new THREE.Group();
  mobileGroup.position.set(0.4, h + 1.65, 4.8);
  group.add(mobileGroup);
  const mobileBar = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 1.5, 6), brassMat);
  mobileBar.rotation.z = Math.PI / 2;
  mobileGroup.add(mobileBar);
  for (let i = -2; i <= 2; i++) {
    const st = new THREE.Mesh(new THREE.OctahedronGeometry(0.11, 0), paperStarMat);
    st.position.set(i * 0.32, -0.32 - Math.abs(i) * 0.14, (i % 2) * 0.18);
    mobileGroup.add(st);
  }
  addFairyStrand(new THREE.Vector3(-5.0, h + 0.2, 3.4), new THREE.Vector3(6.8, h + 0.2, 3.4), 14, 0.18);
  addFairyStrand(new THREE.Vector3(-5.0, h + 0.2, 6.2), new THREE.Vector3(6.8, h + 0.2, 6.2), 14, 0.18);

  // ===========================================================================
  // CAPPED REAL INTERIOR LIGHTS (Balanced warm glow without overexposure = 3)
  // ===========================================================================
  const livingFireLight = new THREE.PointLight(0xff9c3e, 2.4, 12, 1.4);
  livingFireLight.position.set(lfx + 1.0, 1.05, lfz);
  group.add(livingFireLight);

  const chandelierLight = new THREE.PointLight(0xffcb68, 2.1, 15, 1.4);
  chandelierLight.position.set(chX, chY - 0.35, chZ);
  group.add(chandelierLight);

  const loftLight = new THREE.PointLight(0xffcf72, 1.9, 14, 1.4);
  loftLight.position.set(0.8, ly + 2.45, 5.1);
  group.add(loftLight);

  let warmth = 1;
  let elapsed = 0;

  // Batch all static cottage meshes by material (keeps flames, lightCone, mobile, lore items & wreaths dynamic!)
  const cottageExcludes = new Set<THREE.Object3D>([
    lightCone,
    mobileGroup,
    ...livingFlames,
    ...candleFlames,
    ...loreInteractables.map(l => l.object)
  ]);
  mergeStaticGroupMeshes(group, cottageExcludes);

  return {
    landmark: {
      id: house.id,
      label: house.label,
      position: new THREE.Vector3(cx, 0, cz),
      footprint: new THREE.Vector2(w, d),
      rotation: 0,
      color: house.roof,
      door,
      lights: [livingFireLight, chandelierLight, loftLight],
      smokePuffs
    },
    anchors,
    loreInteractables,
    setWarmth(value: number) {
      warmth = THREE.MathUtils.clamp(value, 0, 1);

      windowGlassMat.emissiveIntensity = 1.5 * warmth;
      windowGlassMat.color.setHex(0x25303d).lerp(new THREE.Color(0xffebae), warmth);
      fairyBulbMat.emissiveIntensity = 2.3 * warmth;
      fairyBulbMat.color.setHex(0x4b535d).lerp(new THREE.Color(0xfff0a8), warmth);
      paperStarMat.emissiveIntensity = 0.85 * warmth;
      paperStarMat.color.setHex(0x6e7680).lerp(new THREE.Color(0xfff3d0), warmth);
      livingEmberMat.emissiveIntensity = 2.2 * warmth;
      livingEmberMat.color.setHex(0x4a5058).lerp(new THREE.Color(0xff7b28), warmth);

      coneMat.opacity = 0.065 * warmth;
      lightCone.visible = warmth > 0.06;
      fireflyMat.color.setHex(0x525a64).lerp(new THREE.Color(0xffe985), warmth);

      livingFlames.forEach(f => {
        f.visible = warmth > 0.08;
      });
      candleFlames.forEach(f => {
        f.visible = warmth > 0.12;
      });
      glowSprites.forEach(g => {
        (g.sprite.material as THREE.SpriteMaterial).opacity = g.baseOpacity * warmth;
        g.sprite.visible = warmth > 0.04;
      });
      for (const dMat of desaturableMats) {
        dMat.mat.color.copy(dMat.dull).lerp(dMat.warm, warmth);
      }

      if (warmth <= 0.05) {
        livingFireLight.intensity = 0;
        chandelierLight.intensity = 0.35; // Very dim cold moonlit interior legibility
        loftLight.intensity = 0.28;
      } else {
        livingFireLight.intensity = 2.4 * warmth;
        chandelierLight.intensity = 2.1 * warmth;
        loftLight.intensity = 1.9 * warmth;
      }
    },
    update(dt: number) {
      elapsed += dt;
      const age = elapsed;

      if (warmth > 0.05) {
        const flicker = 0.85 + Math.sin(age * 10.7) * 0.11 + Math.sin(age * 21.3) * 0.06;
        livingFireLight.intensity = 2.4 * warmth * flicker;
        livingFlames.forEach((f, i) => {
          const s = (0.82 + Math.sin(age * (11 + i * 2.7) + i) * 0.22) * warmth;
          f.scale.set(0.92, Math.max(0.05, s), 0.92);
        });
        candleFlames.forEach((c, i) => {
          c.scale.setScalar((0.86 + Math.sin(age * 13 + i * 1.4) * 0.16) * warmth);
        });
      }
      // Gentle sway on loft star mobile
      mobileGroup.rotation.y = Math.sin(age * 0.55) * 0.42;
    },
    addDebugMarkers(debugGroup: THREE.Group) {
      // Loft boundary wireframe (magenta-purple)
      const loftWire = new THREE.LineSegments(
        new THREE.EdgesGeometry(new THREE.BoxGeometry(...COTTAGE_CONFIG.loftBounds.size)),
        new THREE.LineBasicMaterial({ color: 0xb77dff })
      );
      loftWire.position.set(
        cx + COTTAGE_CONFIG.loftBounds.center[0],
        COTTAGE_CONFIG.loftBounds.center[1],
        cz + COTTAGE_CONFIG.loftBounds.center[2]
      );
      debugGroup.add(loftWire);

      // Floor / Stair ramp outlines (green)
      for (const r of COTTAGE_CONFIG.floorRegions) {
        if (r.id === 'ground-main') continue;
        const rw = r.maxX - r.minX;
        const rd = r.maxZ - r.minZ;
        const ry = r.rampAxis ? ((r.heightStart ?? 0) + (r.heightEnd ?? 0)) / 2 : r.height;
        const wire = new THREE.LineSegments(
          new THREE.EdgesGeometry(new THREE.BoxGeometry(rw, 0.12, rd)),
          new THREE.LineBasicMaterial({ color: 0x6dff96 })
        );
        wire.position.set(cx + (r.minX + r.maxX) / 2, ry, cz + (r.minZ + r.maxZ) / 2);
        debugGroup.add(wire);
      }

      // Named anchor markers (Hero Tree & Sindhu greeting)
      const addMarker = (pos: THREE.Vector3, color: number, radius = 0.24) => {
        const m = new THREE.Mesh(
          new THREE.SphereGeometry(radius, 8, 6),
          new THREE.MeshBasicMaterial({ color, wireframe: true })
        );
        m.position.copy(pos);
        debugGroup.add(m);
      };
      addMarker(anchors.heroTree.clone().setY(0.5), 0xffe066, 0.35);
      addMarker(anchors.sindhuGreeting.clone().setY(0.9), 0x66e8ff, 0.24);
      addMarker(anchors.loftTelescope.clone().setY(3.8), 0xffaa55, 0.2);
      addMarker(anchors.loftLetters.clone().setY(4.1), 0xffaa55, 0.18);
    }
  };
}

