import * as THREE from 'three';
import wishes from '../data/wishes.json';
import { HERO_TREE_CONFIG } from '../data/treeConfig';
import { getPineMaps, getWoodMaps } from '../game/Textures';

export interface NamedWish {
  id: string;
  object: THREE.Object3D;
  name: string;
  preview: string;
  wish: string;
}

export interface WishTagAnchor {
  id: string;
  isNamed: boolean;
  localPosition: THREE.Vector3;
  getWorldPosition(target?: THREE.Vector3): THREE.Vector3;
  /** Future-phase hook to relight an individual fulfilled wish tag (optional intensity 0..1). */
  relight(intensity?: number): void;
}

interface TreeBulb {
  mesh: THREE.Mesh;
  tier: number;
}

interface GiftEntry {
  mat: THREE.MeshStandardMaterial;
  warmColor: THREE.Color;
  dullColor: THREE.Color;
  bow?: THREE.Object3D;
  bowBaseY: number;
}

const greens = [0x1c593d, 0x256b49, 0x2f7a53];

function createHandwrittenTagTexture(
  lines: string[],
  isNamed: boolean,
  doodleSeed: number,
  isBack = false
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 160;
  const ctx = canvas.getContext('2d')!;

  // Cream parchment card with warm border
  ctx.fillStyle = isNamed ? '#fff6dc' : '#f8edd2';
  ctx.fillRect(0, 0, 256, 160);
  ctx.strokeStyle = isNamed ? '#c99848' : '#b89f72';
  ctx.lineWidth = isNamed ? 6 : 4;
  ctx.strokeRect(5, 5, 246, 150);

  // Subtle paper fiber lines
  ctx.fillStyle = 'rgba(160,130,88,0.12)';
  for (let y = 24; y < 150; y += 22) ctx.fillRect(14, y, 228, 1);

  // Ribbon eyelet hole & red/gold twine bow at top center
  ctx.fillStyle = isNamed ? '#c93333' : '#c99e4c';
  ctx.beginPath();
  ctx.arc(128, 17, 7, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#4a2f1c';
  ctx.beginPath();
  ctx.arc(128, 17, 3, 0, Math.PI * 2);
  ctx.fill();

  // Small festive ink doodle in bottom-right corner
  const dx = 224;
  const dy = 132;
  const doodle = doodleSeed % 4;
  ctx.strokeStyle = isNamed ? '#b5342f' : '#326b49';
  ctx.fillStyle = isNamed ? '#e0a938' : '#b5342f';
  ctx.lineWidth = 2.5;
  if (doodle === 0) {
    // Tiny star
    ctx.beginPath();
    for (let i = 0; i < 10; i++) {
      const r = i % 2 === 0 ? 11 : 5;
      const a = (i * Math.PI) / 5 - Math.PI / 2;
      if (i === 0) ctx.moveTo(dx + Math.cos(a) * r, dy + Math.sin(a) * r);
      else ctx.lineTo(dx + Math.cos(a) * r, dy + Math.sin(a) * r);
    }
    ctx.closePath();
    ctx.fill();
  } else if (doodle === 1) {
    // Tiny heart
    ctx.beginPath();
    ctx.arc(dx - 5, dy - 3, 5, 0, Math.PI * 2);
    ctx.arc(dx + 5, dy - 3, 5, 0, Math.PI * 2);
    ctx.moveTo(dx - 10, dy - 1);
    ctx.lineTo(dx, dy + 10);
    ctx.lineTo(dx + 10, dy - 1);
    ctx.fill();
  } else if (doodle === 2) {
    // Snowflake cross
    for (let a = 0; a < 3; a++) {
      const ang = (a * Math.PI) / 3;
      ctx.beginPath();
      ctx.moveTo(dx - Math.cos(ang) * 10, dy - Math.sin(ang) * 10);
      ctx.lineTo(dx + Math.cos(ang) * 10, dy + Math.sin(ang) * 10);
      ctx.stroke();
    }
  } else {
    // Holly berries
    ctx.fillStyle = '#2d6e44';
    ctx.beginPath();
    ctx.ellipse(dx - 6, dy, 8, 4, -0.4, 0, Math.PI * 2);
    ctx.ellipse(dx + 6, dy, 8, 4, 0.4, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#c93333';
    ctx.beginPath();
    ctx.arc(dx, dy - 2, 3.5, 0, Math.PI * 2);
    ctx.fill();
  }

  // Legible handwritten ink text
  ctx.fillStyle = '#2e2118';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = isBack
    ? '700 34px "Caveat", "Segoe Script", Georgia, cursive'
    : isNamed
      ? '700 28px "Caveat", "Segoe Script", Georgia, cursive'
      : '600 25px "Caveat", "Segoe Script", Georgia, cursive';

  const startY = isBack ? 86 : lines.length > 1 ? 66 : 84;
  lines.forEach((line, idx) => {
    ctx.fillText(line, 128, startY + idx * 32, 224);
  });

  if (isBack) {
    ctx.fillStyle = '#7a5c3e';
    ctx.font = 'italic 18px Georgia, serif';
    ctx.fillText('— Paschia Wish —', 128, 124);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  return tex;
}

function wrapText(text: string, maxChars = 18): string[] {
  const words = text.split(' ');
  const out: string[] = [];
  let line = '';
  for (const w of words) {
    if ((line + ' ' + w).trim().length > maxChars && line) {
      out.push(line);
      line = w;
    } else {
      line = (line + ' ' + w).trim();
    }
  }
  if (line) out.push(line);
  return out.slice(0, 3);
}

function createGiftNameTagTexture(label: string): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 64;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#f8efd8';
  ctx.fillRect(0, 0, 128, 64);
  ctx.strokeStyle = '#c4964c';
  ctx.lineWidth = 4;
  ctx.strokeRect(3, 3, 122, 58);
  ctx.fillStyle = '#3b2518';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = '700 22px "Caveat", Georgia, cursive';
  ctx.fillText(label, 64, 34, 114);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Centrepiece Hero Tree for Sindhu's Cottage:
 * - Circular wooden platform, woven skirt, floor fairy lights, rising gold sparkles
 * - 26 wrapped gifts (boxes, round, cylinders) + resident gift tags + toy train + teddy bear + candy canes
 * - 36 handwritten wish tags (30 generic + 6 larger double-sided glowing named tags) with exposed anchors
 * - Top-to-bottom tier dimming + gift desaturation/bow droop in the dull state
 */
export class HeroTree {
  readonly group = new THREE.Group();
  readonly namedWishes: NamedWish[] = [];
  readonly wishAnchors: WishTagAnchor[] = [];
  readonly starAnchor = new THREE.Group();

  private lights: TreeBulb[] = [];
  private floorLights: THREE.Mesh[] = [];
  private tagMeshes: Array<{
    id: string;
    obj: THREE.Object3D;
    mats: THREE.MeshStandardMaterial[];
    isNamed: boolean;
    relit: boolean;
    homePos: THREE.Vector3;
    homeRotY: number;
  }> = [];
  private gifts: GiftEntry[] = [];
  private glowLight?: THREE.PointLight;
  private attachedStar?: THREE.Object3D;

  // Falling wish tag animation + cheap golden sparkle trail (respects Glow Budget)
  private fallingWish: {
    id: string;
    obj: THREE.Object3D;
    startPos: THREE.Vector3;
    endPos: THREE.Vector3;
    elapsed: number;
    duration: number;
    landed: boolean;
  } | null = null;
  private fallTrailMesh!: THREE.InstancedMesh;
  private fallTrailParticles: Array<{ x: number; y: number; z: number; vy: number; age: number; life: number }> = [];
  private fallTrailSpawnTimer = 0;
  private wishFallLight?: THREE.PointLight;

  // Rising golden sparkle particles around the Hero Tree
  private sparkleMesh!: THREE.InstancedMesh;
  private sparkles: Array<{ angle: number; r: number; y: number; speed: number; scale: number; phase: number }> = [];
  private dummy = new THREE.Object3D();

  private warmth = 1;
  private age = 0;
  private dullAge = 0;
  private wasDull = false;
  private liftingStar = false;
  private starLiftAge = 0;

  constructor(position: THREE.Vector3, scale = 1) {
    this.group.position.copy(position);
    this.group.scale.setScalar(scale);
    this.build();
  }

  private build() {
    const wood = getWoodMaps(2, 2);
    const pine = getPineMaps(3, 2);

    // Wide circular wooden platform & woven tree skirt
    const platform = new THREE.Mesh(
      new THREE.CylinderGeometry(1.9, 1.98, 0.14, 28),
      new THREE.MeshStandardMaterial({ color: 0x744d30, map: wood.map, bumpMap: wood.bumpMap, bumpScale: 0.03, roughness: 0.8 })
    );
    platform.position.y = 0.07;
    platform.receiveShadow = true;
    this.group.add(platform);

    const skirt = new THREE.Mesh(
      new THREE.CylinderGeometry(1.58, 1.72, 0.04, 28),
      new THREE.MeshStandardMaterial({ color: 0x9b2c2a, roughness: 0.92 })
    );
    skirt.position.y = 0.155;
    skirt.receiveShadow = true;
    this.group.add(skirt);

    const skirtTrim = new THREE.Mesh(
      new THREE.TorusGeometry(1.66, 0.04, 8, 28),
      new THREE.MeshStandardMaterial({ color: 0xf0d694, roughness: 0.65 })
    );
    skirtTrim.rotation.x = Math.PI / 2;
    skirtTrim.position.y = 0.17;
    this.group.add(skirtTrim);

    // Floor ring of fairy lights around platform edge
    const floorBulbGeo = new THREE.SphereGeometry(0.045, 8, 6);
    for (let i = 0; i < 24; i++) {
      const a = (i / 24) * Math.PI * 2;
      const b = new THREE.Mesh(
        floorBulbGeo,
        new THREE.MeshStandardMaterial({ color: 0xfff0a8, emissive: 0xffcc4d, emissiveIntensity: 2.0, roughness: 0.2 })
      );
      b.position.set(Math.cos(a) * 1.84, 0.17, Math.sin(a) * 1.84);
      this.group.add(b);
      this.floorLights.push(b);
    }

    // Trunk & stand
    const trunk = new THREE.Mesh(
      new THREE.CylinderGeometry(0.18, 0.28, 1.25, 16),
      new THREE.MeshStandardMaterial({ color: 0x5c3a24, map: wood.map, bumpMap: wood.bumpMap, bumpScale: 0.04, roughness: 0.9 })
    );
    trunk.position.y = 0.68;
    trunk.castShadow = true;
    this.group.add(trunk);

    const stand = new THREE.Mesh(
      new THREE.CylinderGeometry(0.66, 0.78, 0.22, 18),
      new THREE.MeshStandardMaterial({ color: 0x8b2e2e, roughness: 0.5, metalness: 0.15 })
    );
    stand.position.y = 0.26;
    this.group.add(stand);

    // 6 lush evergreen tiers (~3.9m tall)
    for (let i = 0; i < HERO_TREE_CONFIG.tiers; i++) {
      const r = 1.72 - i * 0.22;
      const h = 1.08;
      const tier = new THREE.Mesh(
        new THREE.ConeGeometry(r, h, 20, 2, false),
        new THREE.MeshStandardMaterial({
          color: greens[i % greens.length],
          map: pine.map,
          bumpMap: pine.bumpMap,
          bumpScale: 0.05,
          roughness: 0.85
        })
      );
      tier.position.y = 0.94 + i * 0.48;
      tier.rotation.y = i * 0.42;
      tier.castShadow = true;
      tier.receiveShadow = true;
      this.group.add(tier);

      const garland = new THREE.Mesh(
        new THREE.TorusGeometry(r * 0.72, 0.032, 8, 24),
        new THREE.MeshStandardMaterial({ color: 0xf4d27a, roughness: 0.3, metalness: 0.7 })
      );
      garland.rotation.x = Math.PI / 2;
      garland.position.y = tier.position.y - h * 0.2;
      this.group.add(garland);
    }

    // Tree lights (tier-tagged for top-to-bottom extinguishing)
    const bulbGeo = new THREE.SphereGeometry(0.062, 10, 8);
    const totalBulbs = HERO_TREE_CONFIG.lightCount + 16;
    for (let i = 0; i < totalBulbs; i++) {
      const yNorm = i / (totalBulbs - 1);
      const tier = Math.min(HERO_TREE_CONFIG.tiers - 1, Math.floor(yNorm * HERO_TREE_CONFIG.tiers));
      const a = i * 2.25;
      const y = 0.72 + yNorm * 3.1;
      const r = 1.62 - (y - 0.16) * 0.31;
      const b = new THREE.Mesh(
        bulbGeo,
        new THREE.MeshStandardMaterial({
          color: i % 4 === 0 ? 0xffe999 : 0xffcc55,
          emissive: 0xffc84a,
          emissiveIntensity: 2.3,
          roughness: 0.2
        })
      );
      b.position.set(Math.cos(a) * r, y, Math.sin(a) * r);
      this.group.add(b);
      this.lights.push({ mesh: b, tier });
    }

    // Instanced metallic ornaments (keeps draw calls low!)
    const ornamentGeo = new THREE.SphereGeometry(0.1, 12, 10);
    const ornamentColors = [0xffcf56, 0xcf3438, 0xf7efe0, 0x3b7fb3];
    const ornamentInst = new THREE.InstancedMesh(
      ornamentGeo,
      new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.2, metalness: 0.75 }),
      HERO_TREE_CONFIG.ornamentCount
    );
    const colTmp = new THREE.Color();
    for (let i = 0; i < HERO_TREE_CONFIG.ornamentCount; i++) {
      const a = i * 2.1;
      const y = 0.8 + ((i % 20) / 20) * 2.68;
      const r = 1.54 - (y - 0.16) * 0.29;
      this.dummy.position.set(Math.cos(a) * r, y, Math.sin(a) * r);
      this.dummy.rotation.set(0, 0, 0);
      this.dummy.scale.setScalar(0.9 + (i % 3) * 0.12);
      this.dummy.updateMatrix();
      ornamentInst.setMatrixAt(i, this.dummy.matrix);
      colTmp.setHex(ornamentColors[i % ornamentColors.length]);
      ornamentInst.setColorAt(i, colTmp);
    }
    ornamentInst.instanceMatrix.needsUpdate = true;
    if (ornamentInst.instanceColor) ornamentInst.instanceColor.needsUpdate = true;
    this.group.add(ornamentInst);

    // =========================================================================
    // 36 HANDWRITTEN WISH TAGS (30 GENERIC + 6 LARGER DOUBLE-SIDED NAMED TAGS)
    // =========================================================================
    const genericTagGeo = new THREE.PlaneGeometry(0.24, 0.15);
    wishes.generic.forEach((entry, i) => {
      const a = i * 1.48 + 0.2;
      const y = 0.95 + ((i % 15) / 15) * 2.55;
      const r = 1.48 - (y - 0.2) * 0.26;
      const tex = createHandwrittenTagTexture(wrapText(entry.wish, 16), false, i, false);
      const mat = new THREE.MeshStandardMaterial({
        map: tex,
        color: 0xffffff,
        emissive: 0x45351a,
        emissiveIntensity: 0.28,
        roughness: 0.85,
        side: THREE.DoubleSide
      });
      const card = new THREE.Mesh(genericTagGeo, mat);
      card.position.set(Math.cos(a) * r, y, Math.sin(a) * r);
      card.rotation.y = Math.atan2(card.position.x, card.position.z);
      this.group.add(card);

      const record = {
        id: entry.id,
        obj: card,
        mats: [mat],
        isNamed: false,
        relit: false,
        homePos: card.position.clone(),
        homeRotY: card.rotation.y
      };
      this.tagMeshes.push(record);
      this.wishAnchors.push({
        id: entry.id,
        isNamed: false,
        localPosition: card.position.clone(),
        getWorldPosition: (t = new THREE.Vector3()) => card.getWorldPosition(t),
        relight: () => {
          record.relit = true;
          mat.color.setHex(0xffffff);
          mat.emissive.setHex(0xffc966);
          mat.emissiveIntensity = 0.65;
        }
      });
    });

    // 6 Larger Named Wish Tags: hang lower & closer to player, faint warm glow, preview on front & name on back!
    const namedGeo = new THREE.PlaneGeometry(0.38, 0.24);
    wishes.named.forEach((wish, i) => {
      // Spread nicely around the front/accessible hemisphere facing the player & door (-Z/+X/-X)
      const a = -Math.PI * 0.82 + i * (Math.PI * 1.64 / 5);
      const y = 1.2 + (i % 3) * 0.34;
      const r = 1.56 - (y - 0.35) * 0.22;

      const holder = new THREE.Group();
      holder.position.set(Math.cos(a) * r, y, Math.sin(a) * r);
      holder.rotation.y = Math.atan2(holder.position.x, holder.position.z);
      this.group.add(holder);

      const frontTex = createHandwrittenTagTexture(wrapText(wish.preview, 15), true, i + 10, false);
      const backTex = createHandwrittenTagTexture([wish.name], true, i + 20, true);
      const frontMat = new THREE.MeshStandardMaterial({
        map: frontTex,
        color: 0xffffff,
        emissive: 0xffd27a,
        emissiveIntensity: 0.42,
        roughness: 0.72
      });
      const backMat = new THREE.MeshStandardMaterial({
        map: backTex,
        color: 0xffffff,
        emissive: 0xffd27a,
        emissiveIntensity: 0.35,
        roughness: 0.72
      });

      const frontCard = new THREE.Mesh(namedGeo, frontMat);
      frontCard.position.z = 0.004;
      const backCard = new THREE.Mesh(namedGeo, backMat);
      backCard.position.z = -0.004;
      backCard.rotation.y = Math.PI;
      holder.add(frontCard, backCard);

      const record = {
        id: wish.id,
        obj: holder,
        mats: [frontMat, backMat],
        isNamed: true,
        relit: false,
        homePos: holder.position.clone(),
        homeRotY: holder.rotation.y
      };
      this.tagMeshes.push(record);
      this.namedWishes.push({
        id: wish.id,
        object: holder,
        name: wish.name,
        preview: wish.preview,
        wish: wish.wish
      });
      this.wishAnchors.push({
        id: wish.id,
        isNamed: true,
        localPosition: holder.position.clone(),
        getWorldPosition: (t = new THREE.Vector3()) => holder.getWorldPosition(t),
        relight: (intensity = 0.75) => {
          record.relit = true;
          for (const m of [frontMat, backMat]) {
            m.color.setHex(0xffffff);
            m.emissive.setHex(0xffd27a);
            m.emissiveIntensity = intensity;
          }
        }
      });
    });

    // =========================================================================
    // 26 WRAPPED GIFTS (VARIED SIZES, SHAPES, RIBBONS, TAGS) + TOY TRAIN, TEDDY BEAR & CANDY CANES
    // =========================================================================
    const giftPalette = [0xc93030, 0x266b46, 0xe5b84b, 0xf2ece0, 0x34629c, 0xb88b5a];
    const ribbonPalette = [0xf6d56b, 0xc92e2e, 0xf5efe2, 0x8f6b43];
    const residentGiftLabels = ['Rashia', 'Arthur', 'Louis', 'Carol', 'Ravi', 'For Everyone'];

    for (let i = 0; i < 26; i++) {
      const ring = i < 14 ? 0 : i < 22 ? 1 : 2;
      const angle =
        ring === 0
          ? (i / 14) * Math.PI * 2 + 0.15
          : ring === 1
            ? ((i - 14) / 8) * Math.PI * 2 + 0.45
            : ((i - 22) / 4) * Math.PI * 2 + 0.25;
      const dist = ring === 0 ? 1.24 + (i % 3) * 0.14 : ring === 1 ? 0.84 + (i % 2) * 0.16 : 0.62;
      const baseY = ring === 2 ? 0.44 : 0.17;

      const warmHex = giftPalette[i % giftPalette.length];
      const warmColor = new THREE.Color(warmHex);
      const hsl = { h: 0, s: 0, l: 0 };
      warmColor.getHSL(hsl);
      const dullColor = new THREE.Color().setHSL(hsl.h, hsl.s * 0.18, Math.max(0.24, hsl.l * 0.72));

      const mat = new THREE.MeshStandardMaterial({ color: warmColor.clone(), roughness: 0.52 });
      const ribMat = new THREE.MeshStandardMaterial({
        color: ribbonPalette[i % ribbonPalette.length],
        roughness: 0.35,
        metalness: i % 4 === 0 ? 0.45 : 0.08
      });

      const gift = new THREE.Group();
      const shapeKind = i % 7 === 0 ? 'round' : i % 9 === 0 ? 'cylinder' : 'box';
      let gh = 0.28;

      if (shapeKind === 'round') {
        const rad = 0.2 + (i % 2) * 0.06;
        gh = 0.22 + (i % 2) * 0.06;
        gift.add(new THREE.Mesh(new THREE.CylinderGeometry(rad, rad, gh, 14), mat));
        gift.add(new THREE.Mesh(new THREE.CylinderGeometry(rad + 0.015, rad + 0.015, 0.06, 14), ribMat));
      } else if (shapeKind === 'cylinder') {
        const rad = 0.11;
        gh = 0.42;
        gift.add(new THREE.Mesh(new THREE.CylinderGeometry(rad, rad, gh, 12), mat));
        gift.add(new THREE.Mesh(new THREE.TorusGeometry(rad + 0.005, 0.014, 6, 14), ribMat));
      } else {
        const isLarge = i === 1 || i === 5 || i === 10;
        const gw = isLarge ? 0.56 : 0.26 + (i % 4) * 0.08;
        gh = isLarge ? 0.42 : 0.2 + (i % 3) * 0.09;
        const gd = isLarge ? 0.46 : 0.24 + ((i + 1) % 3) * 0.08;
        gift.add(new THREE.Mesh(new THREE.BoxGeometry(gw, gh, gd), mat));
        gift.add(new THREE.Mesh(new THREE.BoxGeometry(gw + 0.018, gh + 0.018, 0.045), ribMat));
        gift.add(new THREE.Mesh(new THREE.BoxGeometry(0.045, gh + 0.018, gd + 0.018), ribMat));
      }

      // Bow on top
      const bow = new THREE.Group();
      for (const side of [-1, 1]) {
        const loop = new THREE.Mesh(new THREE.TorusGeometry(0.055, 0.018, 6, 10), ribMat);
        loop.position.x = side * 0.045;
        loop.rotation.z = side * 0.35;
        bow.add(loop);
      }
      bow.position.y = gh / 2 + 0.03;
      gift.add(bow);

      // Attach non-interactable resident name tags to 6 prominent gifts
      if (i < residentGiftLabels.length) {
        const tag = new THREE.Mesh(
          new THREE.PlaneGeometry(0.18, 0.09),
          new THREE.MeshBasicMaterial({ map: createGiftNameTagTexture(residentGiftLabels[i]), side: THREE.DoubleSide })
        );
        tag.position.set(0.08, gh / 2 + 0.015, 0.08);
        tag.rotation.x = -Math.PI / 2;
        tag.rotation.z = 0.35;
        gift.add(tag);
      }

      gift.position.set(Math.cos(angle) * dist, baseY + gh / 2, Math.sin(angle) * dist);
      gift.rotation.y = angle + i * 0.5;
      if (ring === 2) {
        // Lean slightly against trunk / mound
        gift.rotation.z = (i % 2 ? 1 : -1) * 0.16;
      }
      this.group.add(gift);
      this.gifts.push({ mat, warmColor, dullColor, bow, bowBaseY: gh / 2 + 0.03 });
    }

    // Small wooden toy train peeking out at front-left of tree
    const train = new THREE.Group();
    train.position.set(-1.18, 0.25, -1.12);
    train.rotation.y = 0.65;
    const trainRed = new THREE.MeshStandardMaterial({ color: 0xc93030, roughness: 0.45 });
    const trainWood = new THREE.MeshStandardMaterial({ color: 0xa67342, roughness: 0.65 });
    const trainBlack = new THREE.MeshStandardMaterial({ color: 0x262930, roughness: 0.6 });
    const boiler = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 0.24, 10), trainRed);
    boiler.rotation.z = Math.PI / 2;
    boiler.position.set(0.05, 0.08, 0);
    train.add(boiler);
    const cab = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.18, 0.15), trainWood);
    cab.position.set(-0.1, 0.11, 0);
    train.add(cab);
    const stack = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.022, 0.1, 8), trainBlack);
    stack.position.set(0.12, 0.16, 0);
    train.add(stack);
    for (const wx of [-0.12, 0.02, 0.12]) {
      for (const wz of [-0.08, 0.08]) {
        const w = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.042, 0.02, 10), trainBlack);
        w.rotation.x = Math.PI / 2;
        w.position.set(wx, 0.04, wz);
        train.add(w);
      }
    }
    this.group.add(train);

    // Cute teddy bear sitting near the front-right gifts
    const bear = new THREE.Group();
    bear.position.set(1.12, 0.18, -1.08);
    bear.rotation.y = -0.5;
    const furMat = new THREE.MeshStandardMaterial({ color: 0x9b663d, roughness: 0.92 });
    const bellyMat = new THREE.MeshStandardMaterial({ color: 0xd9b38a, roughness: 0.92 });
    const bearBody = new THREE.Mesh(new THREE.SphereGeometry(0.14, 10, 8), furMat);
    bearBody.position.y = 0.14;
    bear.add(bearBody);
    const bearHead = new THREE.Mesh(new THREE.SphereGeometry(0.11, 10, 8), furMat);
    bearHead.position.y = 0.31;
    bear.add(bearHead);
    const snout = new THREE.Mesh(new THREE.SphereGeometry(0.045, 8, 6), bellyMat);
    snout.position.set(0, 0.29, -0.09);
    bear.add(snout);
    for (const ex of [-0.08, 0.08]) {
      const ear = new THREE.Mesh(new THREE.SphereGeometry(0.04, 8, 6), furMat);
      ear.position.set(ex, 0.4, 0);
      bear.add(ear);
    }
    const bearBow = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.04, 0.04), trainRed);
    bearBow.position.set(0, 0.22, -0.1);
    bear.add(bearBow);
    this.group.add(bear);

    // Wicker basket of red-and-white candy canes
    const ccBasket = new THREE.Group();
    ccBasket.position.set(0.28, 0.24, -1.42);
    ccBasket.add(new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.13, 0.16, 12), trainWood));
    const caneWhite = new THREE.MeshStandardMaterial({ color: 0xf7f2ea, roughness: 0.35 });
    for (let i = 0; i < 6; i++) {
      const cane = new THREE.Group();
      cane.add(new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, 0.26, 6), i % 2 ? trainRed : caneWhite));
      const hook = new THREE.Mesh(new THREE.TorusGeometry(0.032, 0.014, 6, 8, Math.PI), i % 2 ? caneWhite : trainRed);
      hook.position.set(0.032, 0.13, 0);
      cane.add(hook);
      cane.position.set(Math.cos(i * 1.1) * 0.06, 0.12, Math.sin(i * 1.1) * 0.06);
      cane.rotation.z = (i - 2.5) * 0.08;
      ccBasket.add(cane);
    }
    this.group.add(ccBasket);

    // Rising golden sparkle particles drifting upward around the Hero Tree
    this.sparkleMesh = new THREE.InstancedMesh(
      new THREE.SphereGeometry(0.032, 6, 5),
      new THREE.MeshBasicMaterial({ color: 0xffe592, transparent: true, opacity: 0.85, depthWrite: false }),
      28
    );
    this.sparkleMesh.frustumCulled = false;
    this.group.add(this.sparkleMesh);
    for (let i = 0; i < 28; i++) {
      this.sparkles.push({
        angle: Math.random() * Math.PI * 2,
        r: 1.2 + Math.random() * 0.85,
        y: 0.25 + Math.random() * 3.8,
        speed: 0.24 + Math.random() * 0.25,
        scale: 0.6 + Math.random() * 0.8,
        phase: Math.random() * Math.PI * 2
      });
    }

    this.starAnchor.position.y = 4.05;
    this.group.add(this.starAnchor);
    this.glowLight = new THREE.PointLight(0xffcf58, 2.5, 13, 1.4);
    this.glowLight.position.y = 3.2;
    this.group.add(this.glowLight);

    // Cheap 28-particle golden sparkle trail + warm tag light for falling wish tag (visible only during wish fall)
    this.fallTrailMesh = new THREE.InstancedMesh(
      new THREE.SphereGeometry(0.032, 6, 5),
      new THREE.MeshBasicMaterial({ color: 0xffe896, transparent: true, opacity: 0.92, depthWrite: false }),
      28
    );
    this.fallTrailMesh.frustumCulled = false;
    this.fallTrailMesh.visible = false;
    this.group.add(this.fallTrailMesh);
    for (let i = 0; i < 28; i++) {
      this.fallTrailParticles.push({ x: 0, y: -10, z: 0, vy: 0, age: 99, life: 1.0 });
    }
    this.wishFallLight = new THREE.PointLight(0xffd878, 0, 6.5, 1.3);
    this.wishFallLight.position.set(0, 2.2, -1.6);
    this.group.add(this.wishFallLight);
  }

  /** Updates a named wish tag's readable text and refreshes its front parchment card texture. */
  updateNamedWishText(id: string, wishText: string, previewText?: string) {
    const named = this.namedWishes.find(w => w.id === id);
    if (named) {
      named.wish = wishText;
      if (previewText) named.preview = previewText;
    }
    const rec = this.tagMeshes.find(t => t.id === id);
    if (rec && rec.mats.length > 0) {
      const tex = createHandwrittenTagTexture(wrapText(previewText ?? wishText, 16), true, 12, false);
      rec.mats[0].map = tex;
      rec.mats[0].needsUpdate = true;
    }
  }

  /** Detaches an existing wish tag (e.g. Rashia's) from the front branch facing the camera and spirals it down! */
  startWishFall(id: string, duration = 4.2) {
    const rec = this.tagMeshes.find(t => t.id === id);
    if (!rec) return;
    const anchor = this.wishAnchors.find(a => a.id === id);
    anchor?.relight(1.15);
    // Start prominently on the front-center branch facing the camera so the detachment & spiral are unmistakably visible!
    const frontBranchStart = new THREE.Vector3(0, 2.32, -1.48);
    rec.obj.position.copy(frontBranchStart);
    rec.obj.scale.setScalar(1.55);
    this.fallingWish = {
      id,
      obj: rec.obj,
      startPos: frontBranchStart,
      endPos: new THREE.Vector3(0, 0.24, -2.08),
      elapsed: 0,
      duration,
      landed: false
    };
    this.fallTrailSpawnTimer = 0;
    this.fallTrailMesh.visible = true;
    if (this.wishFallLight) {
      this.wishFallLight.intensity = 2.6;
      this.wishFallLight.position.copy(frontBranchStart).add(new THREE.Vector3(0, 0.1, -0.35));
    }
    for (const p of this.fallTrailParticles) {
      p.age = 99;
      p.y = -10;
    }
  }

  /** Places the wish tag directly in its landed spot in front of the Hero Tree (for skip or save-load restore). */
  setWishFallenImmediate(id: string) {
    const rec = this.tagMeshes.find(t => t.id === id);
    if (!rec) return;
    const anchor = this.wishAnchors.find(a => a.id === id);
    anchor?.relight(0.95);
    rec.obj.position.set(0, 0.24, -2.08);
    rec.obj.rotation.set(-Math.PI / 2, 0.18, 0);
    rec.obj.scale.setScalar(1.35);
    this.fallingWish = {
      id,
      obj: rec.obj,
      startPos: rec.homePos.clone(),
      endPos: new THREE.Vector3(0, 0.24, -2.08),
      elapsed: 4.2,
      duration: 4.2,
      landed: true
    };
    this.fallTrailMesh.visible = false;
    if (this.wishFallLight) this.wishFallLight.intensity = 1.2;
  }

  attachStar(star: THREE.Object3D) {
    this.attachedStar = star;
    this.starAnchor.add(star);
    star.position.set(0, 0, 0);
  }

  triggerStarLift() {
    this.liftingStar = true;
    this.starLiftAge = 0;
  }

  reset(starTaken = false) {
    this.liftingStar = false;
    this.starLiftAge = 0;
    this.wasDull = starTaken;
    this.dullAge = starTaken ? 1.5 : 0;
    this.tagMeshes.forEach(t => {
      t.relit = false;
      t.obj.position.copy(t.homePos);
      t.obj.rotation.set(0, t.homeRotY, 0);
      t.obj.scale.setScalar(1);
    });
    this.fallingWish = null;
    this.fallTrailMesh.visible = false;
    if (this.wishFallLight) this.wishFallLight.intensity = 0;
    this.setTreeWarmth(starTaken ? 0 : 1);
    if (this.attachedStar) {
      this.attachedStar.position.set(0, 0, 0);
      this.attachedStar.scale.setScalar(1);
      this.attachedStar.visible = !starTaken;
    }
  }

  /** Sets tree warmth (0..1), extinguishing tiers top-to-bottom, dulling gifts/drooping bows, and greying wish tags. */
  setTreeWarmth(value: number) {
    this.warmth = THREE.MathUtils.clamp(value, 0, 1);
    const tiers = HERO_TREE_CONFIG.tiers;
    const litTierCutoff = this.warmth * tiers;
    for (const b of this.lights) {
      b.mesh.visible = b.tier < litTierCutoff - 0.001;
    }
    this.floorLights.forEach((b, i) => {
      b.visible = this.warmth > (i / this.floorLights.length) * 0.6 + 0.05;
    });
    if (this.glowLight) this.glowLight.intensity = 3.8 * this.warmth;
    this.sparkleMesh.visible = this.warmth > 0.1;

    // Wish tags go grey in the dull state while handwritten ink remains legible
    const dullTagTint = new THREE.Color(0x8e959c);
    const warmTagTint = new THREE.Color(0xffffff);
    for (const t of this.tagMeshes) {
      if (t.relit) continue;
      for (const m of t.mats) {
        m.color.copy(dullTagTint).lerp(warmTagTint, this.warmth);
        m.emissiveIntensity = (t.isNamed ? 0.42 : 0.25) * this.warmth;
      }
    }

    // Gifts desaturate & bows droop gently in the dull state
    for (const g of this.gifts) {
      g.mat.color.copy(g.dullColor).lerp(g.warmColor, this.warmth);
      if (g.bow) {
        g.bow.scale.y = THREE.MathUtils.lerp(0.68, 1, this.warmth);
        g.bow.position.y = g.bowBaseY - (1 - this.warmth) * 0.015;
      }
    }
  }

  update(dt: number, starTaken: boolean) {
    this.age += dt;
    if (this.liftingStar && this.attachedStar) {
      this.starLiftAge += dt;
      const t = Math.min(1, this.starLiftAge / 0.72);
      const eased = 1 - Math.pow(1 - t, 3);
      this.attachedStar.position.y = eased * 1.15;
      this.attachedStar.rotation.y += dt * 4.5;
      this.attachedStar.scale.setScalar(Math.max(0.01, 1 - eased * 0.85));
      if (t >= 1) {
        this.attachedStar.visible = false;
        this.liftingStar = false;
      }
    } else if (this.attachedStar && this.attachedStar.visible) {
      this.attachedStar.rotation.y = this.age * 0.75;
    }

    if (starTaken && !this.wasDull) this.dullAge = 0;
    this.wasDull = starTaken;
    if (starTaken) this.dullAge += dt;

    const fadeProgress = starTaken ? Math.max(0, (this.dullAge - 0.25) / 1.5) : 0;
    const w = starTaken ? Math.max(0, 1 - fadeProgress) : 1;
    this.setTreeWarmth(w);

    this.lights.forEach((b, i) => {
      if (b.mesh.visible) {
        b.mesh.scale.setScalar(0.84 + Math.sin(this.age * 3.2 + i) * 0.16);
      }
    });

    // Tags sway gently when lit, and hang still after starTaken (except a falling/landed wish tag)
    this.tagMeshes.forEach((t, i) => {
      if (this.fallingWish && this.fallingWish.id === t.id) return;
      t.obj.rotation.z = starTaken ? 0 : Math.sin(this.age * 1.55 + i * 0.7) * 0.065;
    });

    // Slow spiral wish-tag fall + golden sparkle trail
    if (this.fallingWish && !this.fallingWish.landed) {
      this.fallingWish.elapsed += dt;
      const t = Math.min(1, this.fallingWish.elapsed / this.fallingWish.duration);
      const eased = 1 - Math.pow(1 - t, 2.2);
      const spiralR = (1 - t) * 0.42;
      const angle = t * Math.PI * 3.5;
      const pos = this.fallingWish.obj.position;
      pos.lerpVectors(this.fallingWish.startPos, this.fallingWish.endPos, eased);
      pos.x += Math.cos(angle) * spiralR;
      pos.z += Math.sin(angle) * spiralR * 0.65;
      this.fallingWish.obj.rotation.set(
        THREE.MathUtils.lerp(0, -Math.PI / 2, eased),
        angle * 0.6,
        Math.sin(angle * 2) * 0.35 * (1 - t)
      );
      if (this.wishFallLight) {
        this.wishFallLight.position.set(pos.x, pos.y + 0.15, pos.z - 0.35);
      }

      this.fallTrailSpawnTimer -= dt;
      if (this.fallTrailSpawnTimer <= 0) {
        this.fallTrailSpawnTimer = 0.085;
        const slot = this.fallTrailParticles.find(p => p.age >= p.life);
        if (slot) {
          slot.x = pos.x + (Math.random() - 0.5) * 0.1;
          slot.y = pos.y + (Math.random() - 0.5) * 0.06;
          slot.z = pos.z + (Math.random() - 0.5) * 0.1;
          slot.vy = 0.12 + Math.random() * 0.08;
          slot.age = 0;
          slot.life = 0.85 + Math.random() * 0.45;
        }
      }
      if (t >= 1) {
        this.fallingWish.landed = true;
        this.fallingWish.obj.position.copy(this.fallingWish.endPos);
        this.fallingWish.obj.rotation.set(-Math.PI / 2, 0.18, 0);
      }
    }

    if (this.fallTrailMesh.visible) {
      let anyAlive = false;
      for (let i = 0; i < this.fallTrailParticles.length; i++) {
        const p = this.fallTrailParticles[i];
        p.age += dt;
        if (p.age < p.life) {
          anyAlive = true;
          p.y += p.vy * dt;
          const s = Math.sin((p.age / p.life) * Math.PI);
          this.dummy.position.set(p.x, p.y, p.z);
          this.dummy.scale.setScalar(Math.max(0.001, s));
        } else {
          this.dummy.position.set(0, -10, 0);
          this.dummy.scale.setScalar(0.001);
        }
        this.dummy.updateMatrix();
        this.fallTrailMesh.setMatrixAt(i, this.dummy.matrix);
      }
      this.fallTrailMesh.instanceMatrix.needsUpdate = true;
      if (!anyAlive && this.fallingWish?.landed) {
        this.fallTrailMesh.visible = false;
      }
    }

    // Soft rising gold sparkles around the Hero Tree
    if (this.sparkleMesh.visible) {
      this.sparkles.forEach((s, i) => {
        s.y += s.speed * dt;
        if (s.y > 4.2) s.y = 0.22;
        const a = s.angle + this.age * 0.18;
        this.dummy.position.set(Math.cos(a) * s.r, s.y, Math.sin(a) * s.r);
        const pulse = s.scale * (0.55 + Math.sin(this.age * 3.5 + s.phase) * 0.45) * this.warmth;
        this.dummy.scale.setScalar(Math.max(0.001, pulse));
        this.dummy.updateMatrix();
        this.sparkleMesh.setMatrixAt(i, this.dummy.matrix);
      });
      this.sparkleMesh.instanceMatrix.needsUpdate = true;
    }
  }
}
