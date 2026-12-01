import * as THREE from 'three';
import { CharacterRole, create3DFaceTexture, FaceStyle, NpcExpressionState } from '../game/Textures';

interface CharacterPalette {
  height: number;
  skin: number;
  coat: number;
  coatAccent: number;
  scarf: number;
  hat: number;
  hatTrim: number;
  hair: number;
  boots: number;
  mittens: number;
  trousers: number;
  isElf?: boolean;
  isArthur?: boolean;
  isShopkeeper?: boolean;
  isBaker?: boolean;
  isChild?: boolean;
  isCaroler?: boolean;
  isElder?: boolean;
  isGrinch?: boolean;
  defaultFace: FaceStyle;
}

const PALETTES: Record<string, CharacterPalette> = {
  sindhu: {
    height: 1.46,
    skin: 0xf2ccb0,
    coat: 0x257447,
    coatAccent: 0xbd3232,
    scarf: 0xf4ecda,
    hat: 0x246b42,
    hatTrim: 0xf7f1e3,
    hair: 0x59341e,
    boots: 0x59341e,
    mittens: 0xf2ccb0,
    trousers: 0xc93333,
    isElf: true,
    defaultFace: 'sindhu'
  },
  grinch: {
    height: 1.84,
    skin: 0x739c44,
    coat: 0x2c3631,
    coatAccent: 0x4b5851,
    scarf: 0x8d2b2e,
    hat: 0x2a3330,
    hatTrim: 0xd9d2c5,
    hair: 0x5d8436,
    boots: 0x241e1a,
    mittens: 0x6b2628,
    trousers: 0x232927,
    isGrinch: true,
    defaultFace: 'grinch-curious'
  },
  arthur: {
    height: 1.8,
    skin: 0xe6cbb8,
    coat: 0x454240,
    coatAccent: 0x62574d,
    scarf: 0x7d292a,
    hat: 0x4b4642,
    hatTrim: 0x3b3734,
    hair: 0x2a1f1b,
    boots: 0x30241e,
    mittens: 0x6d2b2b,
    trousers: 0x2d2e33,
    isArthur: true,
    defaultFace: 'arthur-sad'
  },
  shopkeeper: {
    height: 1.74,
    skin: 0xf0d6c2,
    coat: 0x7c2d3b,
    coatAccent: 0xf4efe4,
    scarf: 0xd9a84c,
    hat: 0x8f8b8e,
    hatTrim: 0xf4efe4,
    hair: 0xa6a4aa,
    boots: 0x3f2920,
    mittens: 0xf0d6c2,
    trousers: 0x4d2d33,
    isShopkeeper: true,
    defaultFace: 'shopkeeper-warm-smile'
  },
  baker: {
    height: 1.76,
    skin: 0xf2cfb3,
    coat: 0xd8c6a8,
    coatAccent: 0xfaf6ee,
    scarf: 0xb63932,
    hat: 0xffffff,
    hatTrim: 0xebe6dc,
    hair: 0x5a3622,
    boots: 0x472d1d,
    mittens: 0xe8c39e,
    trousers: 0x4d3c30,
    isBaker: true,
    defaultFace: 'baker'
  },
  'child-red': {
    height: 1.24,
    skin: 0xf4d2b8,
    coat: 0xc43836,
    coatAccent: 0xf5eedf,
    scarf: 0x2f7553,
    hat: 0xbe3432,
    hatTrim: 0xf7f1e3,
    hair: 0x5c341d,
    boots: 0x4c2f1f,
    mittens: 0x2f7553,
    trousers: 0x2d3e58,
    isChild: true,
    defaultFace: 'pip'
  },
  'child-blue': {
    height: 1.18,
    skin: 0xf6d8c0,
    coat: 0x2f689c,
    coatAccent: 0xf5eedf,
    scarf: 0xe8b244,
    hat: 0x2c6091,
    hatTrim: 0xf7f1e3,
    hair: 0xd9a84e,
    boots: 0x4c2f1f,
    mittens: 0xe2a83c,
    trousers: 0x2b3648,
    isChild: true,
    defaultFace: 'mina'
  },
  caroler: {
    height: 1.7,
    skin: 0xf2cfb4,
    coat: 0x8c2f3b,
    coatAccent: 0xf4ede0,
    scarf: 0x2b6b4b,
    hat: 0xb82e36,
    hatTrim: 0xf4ede0,
    hair: 0x3b2116,
    boots: 0x3d261a,
    mittens: 0xf4ede0,
    trousers: 0x3f2429,
    isCaroler: true,
    defaultFace: 'clara'
  },
  'villager-green': {
    height: 1.78,
    skin: 0xefc9ad,
    coat: 0x2c6648,
    coatAccent: 0xece4d2,
    scarf: 0xc44336,
    hat: 0x24553c,
    hatTrim: 0xece4d2,
    hair: 0xb88c4a,
    boots: 0x3d271c,
    mittens: 0xc44336,
    trousers: 0x2d333b,
    defaultFace: 'henrik'
  },
  'villager-purple': {
    height: 1.68,
    skin: 0xf4d2b8,
    coat: 0x6c487c,
    coatAccent: 0xf4ede0,
    scarf: 0xe2b659,
    hat: 0x5c3c6b,
    hatTrim: 0xf4ede0,
    hair: 0xa24424,
    boots: 0x3d261a,
    mittens: 0xe2b659,
    trousers: 0x362a40,
    defaultFace: 'nora'
  },
  elder: {
    height: 1.72,
    skin: 0xefd1bb,
    coat: 0x435066,
    coatAccent: 0xdcd7cc,
    scarf: 0x9b3634,
    hat: 0x3d4859,
    hatTrim: 0xdcd7cc,
    hair: 0xebe8e0,
    boots: 0x382820,
    mittens: 0x9b3634,
    trousers: 0x2e333c,
    isElder: true,
    defaultFace: 'elder'
  },
  rashia: {
    height: 1.22,
    skin: 0xe6eaf0,
    coat: 0xc9d4e2,
    coatAccent: 0xebeef4,
    scarf: 0x9aa8bd,
    hat: 0x8e9cb0,
    hatTrim: 0xeaf0f7,
    hair: 0x3b241c,
    boots: 0x5c463c,
    mittens: 0xe6eaf0,
    trousers: 0xc9d4e2,
    isChild: true,
    defaultFace: 'rashia-sick'
  }
};

function paletteForRole(role: CharacterRole | 'rashia' | 'grinch' | number): CharacterPalette {
  if (typeof role === 'number') {
    return { ...PALETTES['villager-green'], coat: role };
  }
  if (role === 'rashia') return PALETTES.rashia;
  if (role === 'grinch') return PALETTES.grinch;
  if (role.startsWith('sindhu')) return PALETTES.sindhu;
  return PALETTES[role] ?? PALETTES['villager-green'];
}

/**
 * Full 3D articulated winter character model (boots grounded at local y = 0, facing +Z).
 * Features sculpted 3D head, expressive swappable face texture, hats/hair/ears/spectacles,
 * articulated arms & legs, real 3D hand prop anchors inside the mittens, and grounded shadows.
 */
export class Character3D extends THREE.Group {
  currentRole?: CharacterRole;

  readonly bodyRoot = new THREE.Group();
  readonly torsoPivot = new THREE.Group();
  readonly headPivot = new THREE.Group();
  readonly leftArmPivot = new THREE.Group();
  readonly rightArmPivot = new THREE.Group();
  readonly leftLegPivot = new THREE.Group();
  readonly rightLegPivot = new THREE.Group();

  /** True 3D hand anchors mounted directly inside the left & right mittens! */
  readonly handLeftAnchor = new THREE.Group();
  readonly handRightAnchor = new THREE.Group();

  readonly faceMat: THREE.MeshStandardMaterial;
  readonly groundShadow: THREE.Mesh;
  private speechMouthState: 0 | 1 | 2 = 0;
  private lastMouthChangeMs = 0;
  private readonly apronMesh?: THREE.Mesh;
  private readonly allMats: THREE.MeshStandardMaterial[] = [];
  private readonly palette: CharacterPalette;
  private currentFace: FaceStyle;

  /** Compatibility shim for legacy sprite opacity/rotation reads if any external code touches it. */
  readonly material = { rotation: 0, opacity: 1 };

  constructor(appearance: number | CharacterRole | 'rashia' | 'grinch', scaleMultiplier = 1) {
    super();
    this.palette = paletteForRole(appearance);
    if (typeof appearance === 'string' && appearance !== 'rashia' && appearance !== 'grinch') this.currentRole = appearance;
    this.currentFace = this.palette.defaultFace;

    const p = this.palette;
    const h = p.height * scaleMultiplier;
    const s = h / 1.75; // Normalized body scale (~1.0 for adults, ~0.83 for Sindhu, ~0.68 for kids)

    const mat = (color: number, roughness = 0.82, metalness = 0.04) => {
      const m = new THREE.MeshStandardMaterial({ color, roughness, metalness });
      this.allMats.push(m);
      return m;
    };

    // Soft warm self-illumination on skin & faces so characters stay bright, cute & readable even in twilight shadows!
    const skinMat = new THREE.MeshStandardMaterial({
      color: p.skin,
      emissive: p.skin,
      emissiveIntensity: 0.14,
      roughness: 0.68
    });
    this.allMats.push(skinMat);
    const coatMat = mat(p.coat, 0.84);
    const accentMat = mat(p.coatAccent, 0.86);
    const scarfMat = mat(p.scarf, 0.88);
    const hatMat = mat(p.hat, 0.84);
    const trimMat = mat(p.hatTrim, 0.92);
    const hairMat = mat(p.hair, 0.86);
    const bootMat = mat(p.boots, 0.84);
    const mittenMat = mat(p.mittens, 0.85);
    const trouserMat = mat(p.trousers, 0.86);
    const goldMat = mat(0xe8c158, 0.3, 0.78);
    const darkLeatherMat = mat(0x3f2416, 0.82);

    const initialFaceTex = create3DFaceTexture(this.currentFace);
    this.faceMat = new THREE.MeshStandardMaterial({
      map: initialFaceTex,
      emissive: 0xffffff,
      emissiveMap: initialFaceTex,
      emissiveIntensity: 0.24,
      transparent: true,
      depthWrite: false,
      roughness: 0.45
    });
    this.allMats.push(this.faceMat);

    // Grounded soft contact shadow right under boots at y = 0.025
    this.groundShadow = new THREE.Mesh(
      new THREE.CircleGeometry(0.38 * s, 18),
      new THREE.MeshBasicMaterial({ color: 0x0a1120, transparent: true, opacity: 0.38, depthWrite: false })
    );
    this.groundShadow.rotation.x = -Math.PI / 2;
    this.groundShadow.position.y = 0.025;
    this.add(this.groundShadow);

    this.add(this.bodyRoot);

    // =========================================================================
    // 1. ARTICULATED 3D LEGS & BOOTS (hip height = 0.62 * s)
    // =========================================================================
    const hipY = 0.62 * s;
    const legLen = 0.46 * s;
    const buildLeg = (pivot: THREE.Group, side: number) => {
      pivot.position.set(side * 0.125 * s, hipY, 0);
      this.bodyRoot.add(pivot);

      if (p.isElf) {
        // Red-and-white striped winter tights
        const whiteMat = mat(0xf6f0e2, 0.85);
        for (let i = 0; i < 5; i++) {
          const seg = new THREE.Mesh(
            new THREE.CylinderGeometry(0.068 * s, 0.062 * s, (legLen / 5) * 1.04, 10),
            i % 2 === 0 ? trouserMat : whiteMat
          );
          seg.position.y = -((i + 0.5) * (legLen / 5));
          seg.castShadow = true;
          pivot.add(seg);
        }
      } else {
        const leg = new THREE.Mesh(
          new THREE.CylinderGeometry(0.075 * s, 0.065 * s, legLen, 10),
          trouserMat
        );
        leg.position.y = -legLen * 0.5;
        leg.castShadow = true;
        pivot.add(leg);
      }

      // 3D Winter Boot with fur cuff (foot bottom touches local y = 0!)
      const bootShaft = new THREE.Mesh(new THREE.CylinderGeometry(0.074 * s, 0.076 * s, 0.16 * s, 10), bootMat);
      bootShaft.position.set(0, -legLen - 0.05 * s, 0);
      bootShaft.castShadow = true;
      pivot.add(bootShaft);

      const cuff = new THREE.Mesh(new THREE.TorusGeometry(0.074 * s, 0.022 * s, 6, 12), trimMat);
      cuff.rotation.x = Math.PI / 2;
      cuff.position.set(0, -legLen + 0.02 * s, 0);
      pivot.add(cuff);

      const foot = new THREE.Mesh(new THREE.BoxGeometry(0.13 * s, 0.11 * s, 0.23 * s), bootMat);
      foot.position.set(0, -hipY + 0.055 * s, 0.045 * s);
      foot.castShadow = true;
      pivot.add(foot);

      if (p.isElf) {
        // Curly upturned elf boot toe + tiny gold bell!
        const curlToe = new THREE.Mesh(new THREE.SphereGeometry(0.055 * s, 8, 8), bootMat);
        curlToe.position.set(0, -hipY + 0.105 * s, 0.175 * s);
        pivot.add(curlToe);
        const bell = new THREE.Mesh(new THREE.SphereGeometry(0.028 * s, 8, 6), goldMat);
        bell.position.set(0, -hipY + 0.145 * s, 0.21 * s);
        pivot.add(bell);
      }
    };
    buildLeg(this.leftLegPivot, 1);   // Character's anatomical LEFT is +X when facing +Z
    buildLeg(this.rightLegPivot, -1); // Character's anatomical RIGHT is -X when facing +Z

    // =========================================================================
    // 2. SCULPTED 3D TORSO, COAT, BELT, SCARF & ROLE DETAILS
    // =========================================================================
    this.torsoPivot.position.set(0, hipY, 0);
    this.bodyRoot.add(this.torsoPivot);

    const torsoH = 0.66 * s;
    const coat = new THREE.Mesh(
      new THREE.CylinderGeometry(0.21 * s, 0.31 * s, torsoH, 16),
      coatMat
    );
    coat.position.y = torsoH * 0.44;
    coat.scale.set(1.06, 1, 0.86);
    coat.castShadow = true;
    coat.receiveShadow = true;
    this.torsoPivot.add(coat);

    // Rounded shoulders
    const shoulders = new THREE.Mesh(new THREE.SphereGeometry(0.235 * s, 14, 10), coatMat);
    shoulders.position.y = torsoH * 0.82;
    shoulders.scale.set(1.22, 0.62, 0.88);
    shoulders.castShadow = true;
    this.torsoPivot.add(shoulders);

    // Lower coat fur hem
    const hem = new THREE.Mesh(
      new THREE.TorusGeometry(0.295 * s, 0.036 * s, 8, 18),
      p.isArthur ? mat(0x524c48, 0.9) : trimMat
    );
    hem.rotation.x = Math.PI / 2;
    hem.scale.set(1.06, 0.86, 1);
    hem.position.y = torsoH * 0.02;
    this.torsoPivot.add(hem);

    // Role-specific torso details
    if (p.isElf) {
      // Crimson center panel, leather belt & ornate gold buckle
      const panel = new THREE.Mesh(new THREE.BoxGeometry(0.14 * s, torsoH * 0.84, 0.05 * s), accentMat);
      panel.position.set(0, torsoH * 0.44, 0.22 * s);
      this.torsoPivot.add(panel);

      const belt = new THREE.Mesh(new THREE.CylinderGeometry(0.265 * s, 0.27 * s, 0.075 * s, 16), darkLeatherMat);
      belt.scale.set(1.06, 1, 0.88);
      belt.position.y = torsoH * 0.34;
      this.torsoPivot.add(belt);

      const buckle = new THREE.Mesh(new THREE.BoxGeometry(0.1 * s, 0.09 * s, 0.05 * s), goldMat);
      buckle.position.set(0, torsoH * 0.34, 0.24 * s);
      this.torsoPivot.add(buckle);

      // Cocoa-dusted kitchen apron (hidden until sindhu-working!)
      const apron = new THREE.Mesh(
        new THREE.BoxGeometry(0.32 * s, 0.34 * s, 0.04 * s),
        mat(0xf4ece0, 0.9)
      );
      apron.position.set(0, torsoH * 0.24, 0.255 * s);
      apron.visible = false;
      this.torsoPivot.add(apron);
      this.apronMesh = apron;
    } else if (p.isArthur) {
      // Coat lapels, worn buttons & flat cap tucked in pocket
      for (const side of [-1, 1]) {
        const lapel = new THREE.Mesh(new THREE.BoxGeometry(0.08 * s, 0.24 * s, 0.04 * s), accentMat);
        lapel.position.set(side * 0.075 * s, torsoH * 0.66, 0.21 * s);
        lapel.rotation.z = -side * 0.24;
        this.torsoPivot.add(lapel);
      }
      for (let i = 0; i < 3; i++) {
        const btn = new THREE.Mesh(new THREE.SphereGeometry(0.022 * s, 8, 6), darkLeatherMat);
        btn.position.set(0, torsoH * (0.26 + i * 0.14), 0.245 * s);
        this.torsoPivot.add(btn);
      }
      // Flat cap tucked visibly into coat side pocket
      const pocketCap = new THREE.Mesh(new THREE.SphereGeometry(0.075 * s, 10, 8), mat(0x5b524a, 0.9));
      pocketCap.scale.set(1.2, 0.55, 0.8);
      pocketCap.position.set(-0.22 * s, torsoH * 0.22, 0.14 * s);
      pocketCap.rotation.z = 0.4;
      this.torsoPivot.add(pocketCap);
    } else if (p.isShopkeeper || p.isBaker) {
      // Flour-dusted bib apron over cardigan/coat + bow tied in back
      const apron = new THREE.Mesh(new THREE.BoxGeometry(0.36 * s, 0.48 * s, 0.05 * s), accentMat);
      apron.position.set(0, torsoH * 0.34, 0.24 * s);
      this.torsoPivot.add(apron);
      const bib = new THREE.Mesh(new THREE.BoxGeometry(0.24 * s, 0.2 * s, 0.04 * s), accentMat);
      bib.position.set(0, torsoH * 0.66, 0.22 * s);
      this.torsoPivot.add(bib);
      const backBow = new THREE.Mesh(new THREE.BoxGeometry(0.18 * s, 0.08 * s, 0.06 * s), accentMat);
      backBow.position.set(0, torsoH * 0.38, -0.24 * s);
      this.torsoPivot.add(backBow);
    } else if (p.isCaroler) {
      // Cozy fur-trimmed holiday caroler capelet draped over her shoulders!
      const cape = new THREE.Mesh(new THREE.CylinderGeometry(0.19 * s, 0.34 * s, 0.28 * s, 16), coatMat);
      cape.scale.set(1.12, 1, 0.9);
      cape.position.y = torsoH * 0.72;
      this.torsoPivot.add(cape);
      const capeTrim = new THREE.Mesh(new THREE.TorusGeometry(0.32 * s, 0.028 * s, 8, 18), trimMat);
      capeTrim.rotation.x = Math.PI / 2;
      capeTrim.scale.set(1.12, 0.9, 1);
      capeTrim.position.y = torsoH * 0.52;
      this.torsoPivot.add(capeTrim);
    } else if (appearance === 'villager-green') {
      // Henrik's double-breasted peacoat with twin rows of brass buttons!
      for (const bx of [-0.075, 0.075]) {
        for (let i = 0; i < 3; i++) {
          const btn = new THREE.Mesh(new THREE.SphereGeometry(0.024 * s, 8, 6), goldMat);
          btn.position.set(bx * s, torsoH * (0.28 + i * 0.17), 0.24 * s);
          this.torsoPivot.add(btn);
        }
      }
    } else if (appearance === 'villager-purple') {
      // Nora's belted winter coat with gold clasp & cozy tan leather satchel!
      const belt = new THREE.Mesh(new THREE.CylinderGeometry(0.262 * s, 0.268 * s, 0.065 * s, 16), darkLeatherMat);
      belt.scale.set(1.06, 1, 0.88);
      belt.position.y = torsoH * 0.36;
      this.torsoPivot.add(belt);
      const clasp = new THREE.Mesh(new THREE.BoxGeometry(0.08 * s, 0.075 * s, 0.04 * s), goldMat);
      clasp.position.set(0, torsoH * 0.36, 0.24 * s);
      this.torsoPivot.add(clasp);
      const bag = new THREE.Mesh(new THREE.BoxGeometry(0.14 * s, 0.16 * s, 0.08 * s), mat(0x7c4c2a, 0.8));
      bag.position.set(-0.26 * s, torsoH * 0.18, 0.06 * s);
      this.torsoPivot.add(bag);
    } else if (appearance === 'child-red') {
      // Pip's quilted puffer jacket ridges + front zipper
      for (let r = 0; r < 3; r++) {
        const puffBand = new THREE.Mesh(new THREE.TorusGeometry((0.25 + r * 0.018) * s, 0.032 * s, 8, 16), coatMat);
        puffBand.rotation.x = Math.PI / 2;
        puffBand.scale.set(1.05, 0.88, 1);
        puffBand.position.y = torsoH * (0.64 - r * 0.22);
        this.torsoPivot.add(puffBand);
      }
    } else if (appearance === 'child-blue') {
      // Mina's sweet toggle-button winter coat with white fluffy bow
      for (let i = 0; i < 3; i++) {
        const toggle = new THREE.Mesh(new THREE.BoxGeometry(0.09 * s, 0.025 * s, 0.03 * s), trimMat);
        toggle.position.set(0, torsoH * (0.28 + i * 0.18), 0.245 * s);
        this.torsoPivot.add(toggle);
      }
    } else if (appearance === 'rashia') {
      // Rashia's pale cotton nightgown collar ruffle & tiny mother-of-pearl buttons
      const ruffle = new THREE.Mesh(new THREE.TorusGeometry(0.165 * s, 0.03 * s, 8, 16), accentMat);
      ruffle.rotation.x = Math.PI / 2;
      ruffle.position.y = torsoH * 0.91;
      this.torsoPivot.add(ruffle);
      for (let i = 0; i < 2; i++) {
        const btn = new THREE.Mesh(new THREE.SphereGeometry(0.016 * s, 8, 6), accentMat);
        btn.position.set(0, torsoH * (0.62 + i * 0.14), 0.24 * s);
        this.torsoPivot.add(btn);
      }
    } else {
      // Old Thomas's classic wool overcoat lapels & wooden buttons
      for (let i = 0; i < 3; i++) {
        const btn = new THREE.Mesh(new THREE.SphereGeometry(0.024 * s, 8, 6), darkLeatherMat);
        btn.position.set(0, torsoH * (0.26 + i * 0.17), 0.245 * s);
        this.torsoPivot.add(btn);
      }
    }

    // Coiled 3D winter scarf around neck + hanging scarf tail (skip for bedridden Rashia in her nightgown)
    if (appearance !== 'rashia') {
      const scarfRing = new THREE.Mesh(new THREE.TorusGeometry(0.175 * s, 0.052 * s, 8, 16), scarfMat);
      scarfRing.rotation.x = Math.PI / 2;
      scarfRing.position.y = torsoH * 0.92;
      this.torsoPivot.add(scarfRing);

      const scarfTail = new THREE.Mesh(new THREE.BoxGeometry(0.095 * s, 0.28 * s, 0.045 * s), scarfMat);
      scarfTail.position.set(0.1 * s, torsoH * 0.72, 0.22 * s);
      scarfTail.rotation.z = -0.14;
      this.torsoPivot.add(scarfTail);
    }

    // =========================================================================
    // 3. ARTICULATED 3D ARMS, MITTENS & HAND PROP ANCHORS
    // =========================================================================
    const shoulderY = torsoH * 0.8;
    const armLen = 0.44 * s;
    const buildArm = (pivot: THREE.Group, handAnchor: THREE.Group, side: number) => {
      pivot.position.set(side * 0.245 * s, shoulderY, 0);
      this.torsoPivot.add(pivot);

      // Smooth rounded 3D shoulder ball cap (eliminates flat cylinder top sticking out!)
      const shoulderCap = new THREE.Mesh(new THREE.SphereGeometry(0.072 * s, 10, 8), coatMat);
      shoulderCap.castShadow = true;
      pivot.add(shoulderCap);

      const sleeve = new THREE.Mesh(
        new THREE.CylinderGeometry(0.064 * s, 0.056 * s, armLen, 10),
        coatMat
      );
      sleeve.position.y = -armLen * 0.48;
      sleeve.castShadow = true;
      pivot.add(sleeve);

      // Patched elbows on Arthur's threadbare coat!
      if (p.isArthur) {
        const patch = new THREE.Mesh(new THREE.BoxGeometry(0.09 * s, 0.09 * s, 0.08 * s), mat(0x6e5540, 0.92));
        patch.position.set(side * 0.02 * s, -armLen * 0.5, -0.02 * s);
        pivot.add(patch);
      }

      const wristCuff = new THREE.Mesh(new THREE.TorusGeometry(0.06 * s, 0.018 * s, 6, 10), trimMat);
      wristCuff.rotation.x = Math.PI / 2;
      wristCuff.position.y = -armLen * 0.88;
      pivot.add(wristCuff);

      // Sculpted 3D mitten / hand right at the end of the arm
      const mitten = new THREE.Mesh(new THREE.SphereGeometry(0.064 * s, 10, 8), mittenMat);
      mitten.scale.set(0.95, 1.15, 1.05);
      mitten.position.y = -armLen - 0.02 * s;
      mitten.castShadow = true;
      pivot.add(mitten);

      // Prop anchor sits LITERALLY inside the 3D mitten palm so handles never float!
      handAnchor.position.set(0, -armLen - 0.03 * s, 0.02 * s);
      pivot.add(handAnchor);
    };
    buildArm(this.leftArmPivot, this.handLeftAnchor, 1);   // Anatomical left (+X)
    buildArm(this.rightArmPivot, this.handRightAnchor, -1); // Anatomical right (-X)

    // Subtle held props for ambient townsfolk (Clara's songbook, Old Thomas's cane)
    if (p.isCaroler) {
      const book = new THREE.Mesh(new THREE.BoxGeometry(0.18 * s, 0.22 * s, 0.04 * s), mat(0x9b2c2c, 0.7));
      book.position.set(0, 0.02 * s, 0.06 * s);
      book.rotation.x = -0.5;
      this.leftArmPivot.rotation.x = -0.65;
      this.handLeftAnchor.add(book);
    } else if (p.isElder) {
      const cane = new THREE.Mesh(new THREE.CylinderGeometry(0.018 * s, 0.016 * s, 0.85 * s, 8), darkLeatherMat);
      cane.position.set(0, -0.34 * s, 0.04 * s);
      this.rightArmPivot.rotation.x = -0.25;
      this.handRightAnchor.add(cane);
    }

    // =========================================================================
    // 4. SCULPTED 3D HEAD, EXPRESSIVE FACE, HAIR, EARS, SPECTACLES & HATS
    // =========================================================================
    this.headPivot.position.set(0, torsoH + 0.19 * s, 0);
    this.torsoPivot.add(this.headPivot);

    // Cute, slightly larger storybook chibi-proportioned 3D head so faces & expressions shine!
    const headR = (p.isChild || p.isElf ? 0.255 : 0.23) * s;
    const headMesh = new THREE.Mesh(new THREE.SphereGeometry(headR, 22, 16), skinMat);
    headMesh.scale.set(1.04, 0.96, 1.0);
    headMesh.castShadow = true;
    this.headPivot.add(headMesh);

    // Seamless curved transparent 3D face shell centered cleanly across the open front (+Z) of the head!
    const faceShell = new THREE.Mesh(
      new THREE.SphereGeometry(
        headR * 1.024,
        20,
        14,
        Math.PI * 0.5 - 0.68,
        1.36,
        Math.PI * 0.5 - 0.56,
        1.16
      ),
      this.faceMat
    );
    faceShell.scale.set(1.04, 0.96, 1.0);
    this.headPivot.add(faceShell);

    // Cute tiny rounded button nose right between the blushing cheeks
    const nose = new THREE.Mesh(new THREE.SphereGeometry(0.018 * s, 8, 6), skinMat);
    nose.scale.set(1.15, 0.85, 0.9);
    nose.position.set(0, -0.028 * s, headR * 1.015);
    this.headPivot.add(nose);

    // =========================================================================
    // FULL 360-DEGREE SEAMLESS HAIR SCALP BASE (100% COVERS BACK, SIDES & CROWN — ZERO BALD SPOTS!)
    // =========================================================================
    hairMat.side = THREE.DoubleSide;
    const addFullHairBase = (napeDrop = 0.88, crownDrop = 0.34, faceHalfAngle = 0.68) => {
      // Continuous wrap covering left side -> entire back of head (-Z) -> right side, crown to nape!
      const backWrap = new THREE.Mesh(
        new THREE.SphereGeometry(
          headR * 1.055,
          24,
          16,
          Math.PI * 0.5 + faceHalfAngle,
          Math.PI * 2 - faceHalfAngle * 2,
          0,
          Math.PI * napeDrop
        ),
        hairMat
      );
      backWrap.scale.set(1.06, 0.99, 1.04);
      backWrap.castShadow = true;
      this.headPivot.add(backWrap);

      // Continuous top crown cap covering the top of the head & upper forehead strictly above eyebrows!
      const crownCap = new THREE.Mesh(
        new THREE.SphereGeometry(headR * 1.065, 22, 12, 0, Math.PI * 2, 0, Math.PI * crownDrop),
        hairMat
      );
      crownCap.scale.set(1.06, 0.99, 1.04);
      crownCap.castShadow = true;
      this.headPivot.add(crownCap);
    };

    // Unique 3D hairstyles, ears & accessories per character archetype (ALL get full hair coverage!)
    if (p.isElf) {
      // SINDHU: Full lush curly dark-brown hair wrapping entire head + cascading back waves + side braid + elf ears + floppy hat!
      addFullHairBase(0.92, 0.35, 0.66);

      // Pointed 3D elf ears peeking cleanly through her side curls!
      for (const side of [-1, 1]) {
        const ear = new THREE.Mesh(new THREE.ConeGeometry(0.042 * s, 0.14 * s, 8), skinMat);
        ear.position.set(side * (headR + 0.055 * s), 0.01 * s, 0.01 * s);
        ear.rotation.z = -side * 1.32;
        this.headPivot.add(ear);
      }

      // Lush flowing curly hair volume cascading across the ENTIRE back of her neck & shoulders!
      const backCurtain = new THREE.Mesh(new THREE.CylinderGeometry(headR * 0.92, headR * 1.06, 0.24 * s, 16), hairMat);
      backCurtain.scale.set(1.05, 1, 0.65);
      backCurtain.position.set(0, -headR * 0.62, -headR * 0.45);
      this.headPivot.add(backCurtain);

      // Textured curly puffs around lower back, temples & high forehead bangs
      for (const [hx, hy, hz, r] of [
        [-0.2, -0.06, -0.08, 0.1], [0.2, -0.06, -0.08, 0.1],
        [-0.14, -0.14, -0.15, 0.105], [0.14, -0.14, -0.15, 0.105],
        [0, -0.14, -0.19, 0.115], [-0.18, 0.15, 0.08, 0.068], [0.18, 0.15, 0.08, 0.068],
        [-0.07, 0.2, 0.11, 0.062], [0.07, 0.2, 0.11, 0.062]
      ] as [number, number, number, number][]) {
        const curl = new THREE.Mesh(new THREE.SphereGeometry(r * s, 10, 8), hairMat);
        curl.position.set(hx * s, hy * s, hz * s);
        this.headPivot.add(curl);
      }
      // Side braid over shoulder
      for (let b = 0; b < 4; b++) {
        const knot = new THREE.Mesh(new THREE.SphereGeometry(0.05 * s, 8, 6), hairMat);
        knot.position.set(0.19 * s, (-0.1 - b * 0.068) * s, 0.08 * s);
        this.headPivot.add(knot);
      }
      // Floppy green elf hat perched cleanly ABOVE her bangs & hair!
      const brim = new THREE.Mesh(new THREE.TorusGeometry(headR * 0.9, 0.045 * s, 8, 18), trimMat);
      brim.rotation.x = Math.PI / 2;
      brim.position.y = headR * 0.68;
      this.headPivot.add(brim);
      const hatCone = new THREE.Mesh(new THREE.ConeGeometry(headR * 0.88, 0.44 * s, 14), hatMat);
      hatCone.position.set(-0.08 * s, headR * 1.24, -0.06 * s);
      hatCone.rotation.z = 0.45;
      hatCone.rotation.x = -0.18;
      hatCone.castShadow = true;
      this.headPivot.add(hatCone);
      const hatBell = new THREE.Mesh(new THREE.SphereGeometry(0.046 * s, 10, 8), goldMat);
      hatBell.position.set(-0.24 * s, headR * 1.56, -0.12 * s);
      this.headPivot.add(hatBell);
      const starPin = new THREE.Mesh(new THREE.OctahedronGeometry(0.036 * s, 0), goldMat);
      starPin.position.set(-0.08 * s, headR * 0.84, headR * 0.78);
      this.headPivot.add(starPin);
    } else if (p.isGrinch) {
      // DISGUISED GRINCH: Pulled-low dark winter traveler cap/hood with fur trim & subtle green tufts peeking out
      addFullHairBase(0.84, 0.3, 0.72);
      const brim = new THREE.Mesh(new THREE.TorusGeometry(headR * 0.98, 0.052 * s, 10, 20), trimMat);
      brim.rotation.x = Math.PI / 2 + 0.14;
      brim.position.set(0, headR * 0.62, 0.02 * s);
      this.headPivot.add(brim);
      const capDome = new THREE.Mesh(
        new THREE.SphereGeometry(headR * 1.04, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.6),
        hatMat
      );
      capDome.position.set(0, headR * 0.42, -0.02 * s);
      capDome.rotation.x = -0.16;
      this.headPivot.add(capDome);
      // Subtle green cheek fur tufts framing his face beneath the cap
      for (const side of [-1, 1]) {
        const cheekTuft = new THREE.Mesh(new THREE.ConeGeometry(0.042 * s, 0.1 * s, 7), hairMat);
        cheekTuft.position.set(side * headR * 0.94, -0.04 * s, 0.04 * s);
        cheekTuft.rotation.z = side * -1.15;
        this.headPivot.add(cheekTuft);
      }
      // High-wrapped disguise scarf collar tucked right under his chin
      const highCollar = new THREE.Mesh(new THREE.TorusGeometry(headR * 0.88, 0.068 * s, 10, 18), scarfMat);
      highCollar.rotation.x = Math.PI / 2;
      highCollar.position.set(0, -headR * 0.82, 0.02 * s);
      this.headPivot.add(highCollar);
    } else if (p.isArthur) {
      // ARTHUR (NO CAP): Full shaggy tousled dark-brown actor hair wrapping entire back, sides & swooping fringe!
      addFullHairBase(0.9, 0.36, 0.68);
      for (const [hx, hy, hz, r] of [
        [-0.13, 0.17, 0.06, 0.088], [0.12, 0.17, 0.06, 0.085],
        [-0.04, 0.2, 0.09, 0.082], [0.06, 0.19, 0.09, 0.078],
        [-0.14, -0.1, -0.15, 0.085], [0.14, -0.1, -0.15, 0.085], [0, -0.12, -0.18, 0.09]
      ] as [number, number, number, number][]) {
        const tuft = new THREE.Mesh(new THREE.SphereGeometry(r * s, 10, 8), hairMat);
        tuft.position.set(hx * s, hy * s, hz * s);
        this.headPivot.add(tuft);
      }
    } else if (p.isShopkeeper) {
      // SHOPKEEPER (NO CAP): Full silver-streaked hair sweeping smoothly around the entire head into a big neat back bun + spectacles!
      addFullHairBase(0.86, 0.35, 0.68);
      const bun = new THREE.Mesh(new THREE.SphereGeometry(0.11 * s, 14, 10), hairMat);
      bun.position.set(0, 0.1 * s, -headR * 0.96);
      this.headPivot.add(bun);
      const hairpin = new THREE.Mesh(new THREE.CylinderGeometry(0.009 * s, 0.009 * s, 0.24 * s, 6), goldMat);
      hairpin.position.set(0, 0.12 * s, -headR * 0.98);
      hairpin.rotation.z = 1.15;
      this.headPivot.add(hairpin);
      // 3D Round gold spectacles framing her sparkling eyes!
      for (const side of [-1, 1]) {
        const rim = new THREE.Mesh(new THREE.TorusGeometry(0.052 * s, 0.008 * s, 6, 16), goldMat);
        rim.position.set(side * 0.066 * s, 0.012 * s, headR * 1.01);
        this.headPivot.add(rim);
      }
      const bridge = new THREE.Mesh(new THREE.BoxGeometry(0.032 * s, 0.01 * s, 0.01 * s), goldMat);
      bridge.position.set(0, 0.014 * s, headR * 1.01);
      this.headPivot.add(bridge);
    } else if (p.isBaker) {
      // BAKER: Full curly chestnut hair wrapping the entire back & sides neatly under his tall white chef toque!
      addFullHairBase(0.84, 0.32, 0.72);
      const band = new THREE.Mesh(new THREE.CylinderGeometry(headR * 0.9, headR * 0.9, 0.11 * s, 14), hatMat);
      band.position.y = headR * 0.84;
      this.headPivot.add(band);
      for (const [px, py, pz, r] of [
        [0, 0.28, 0, 0.135], [-0.09, 0.25, 0.04, 0.105], [0.09, 0.25, 0.04, 0.105], [0, 0.25, -0.07, 0.105]
      ] as [number, number, number, number][]) {
        const puff = new THREE.Mesh(new THREE.SphereGeometry(r * s, 10, 8), hatMat);
        puff.position.set(px * s, headR * 0.62 + py * s, pz * s);
        this.headPivot.add(puff);
      }
    } else if (appearance === 'child-red') {
      // PIP (NO CAP): Full chestnut hair wrapping whole head + playful spiky tufts sticking up!
      addFullHairBase(0.86, 0.36, 0.68);
      for (const [sx, sy, sz, rx, rz, hLen] of [
        [0, 0.28, 0.04, 0.25, 0.08, 0.16],
        [-0.1, 0.26, 0.06, 0.22, 0.42, 0.14],
        [0.11, 0.26, 0.05, 0.2, -0.45, 0.14],
        [-0.16, 0.2, -0.02, -0.1, 0.72, 0.13],
        [0.16, 0.2, -0.02, -0.1, -0.72, 0.13],
        [0.02, 0.26, -0.1, -0.4, -0.15, 0.14]
      ] as [number, number, number, number, number, number][]) {
        const spike = new THREE.Mesh(new THREE.ConeGeometry(0.068 * s, hLen * s, 8), hairMat);
        spike.position.set(sx * s, sy * s, sz * s);
        spike.rotation.set(rx, 0, rz);
        this.headPivot.add(spike);
      }
    } else if (appearance === 'child-blue') {
      // MINA (NO CAP): Full golden-blonde hair wrapping whole head + curved bangs + twin pigtails tied with crimson bows!
      addFullHairBase(0.88, 0.35, 0.66);
      for (const [bx, by, bz, r] of [[-0.12, 0.21, 0.1, 0.065], [0.02, 0.22, 0.12, 0.062], [0.13, 0.2, 0.09, 0.065]] as [number, number, number, number][]) {
        const bang = new THREE.Mesh(new THREE.SphereGeometry(r * s, 8, 6), hairMat);
        bang.position.set(bx * s, by * s, bz * s);
        this.headPivot.add(bang);
      }
      const ribbonMat = mat(0xd4313a, 0.6);
      for (const side of [-1, 1]) {
        const bow = new THREE.Mesh(new THREE.BoxGeometry(0.09 * s, 0.045 * s, 0.045 * s), ribbonMat);
        bow.position.set(side * (headR + 0.02 * s), 0.11 * s, -0.02 * s);
        bow.rotation.z = -side * 0.35;
        this.headPivot.add(bow);
        const tailTop = new THREE.Mesh(new THREE.SphereGeometry(0.09 * s, 10, 8), hairMat);
        tailTop.position.set(side * (headR + 0.08 * s), 0.05 * s, -0.03 * s);
        this.headPivot.add(tailTop);
        const tailBot = new THREE.Mesh(new THREE.ConeGeometry(0.084 * s, 0.22 * s, 10), hairMat);
        tailBot.rotation.x = Math.PI;
        tailBot.rotation.z = side * 0.22;
        tailBot.position.set(side * (headR + 0.11 * s), -0.08 * s, -0.03 * s);
        this.headPivot.add(tailBot);
      }
    } else if (p.isCaroler) {
      // CLARA (NO CAP): Full lush long wavy dark-chestnut hair wrapping entire head & cascading down back + crimson holly headband!
      addFullHairBase(0.92, 0.35, 0.65);
      const backCascade = new THREE.Mesh(new THREE.CylinderGeometry(headR * 0.96, headR * 1.15, 0.44 * s, 16), hairMat);
      backCascade.scale.set(1.06, 1, 0.62);
      backCascade.position.set(0, -0.16 * s, -headR * 0.56);
      this.headPivot.add(backCascade);
      for (const side of [-1, 1]) {
        for (let w = 0; w < 3; w++) {
          const wave = new THREE.Mesh(new THREE.SphereGeometry((0.085 - w * 0.008) * s, 10, 8), hairMat);
          wave.position.set(side * (headR * 0.94 + w * 0.015 * s), (0.04 - w * 0.11) * s, (0.03 - w * 0.02) * s);
          this.headPivot.add(wave);
        }
      }
      const band = new THREE.Mesh(new THREE.TorusGeometry(headR * 1.07, 0.026 * s, 8, 18, Math.PI), mat(0xc42d38, 0.65));
      band.position.set(0, 0.04 * s, 0.03 * s);
      band.rotation.x = -0.22;
      this.headPivot.add(band);
      const hollyLeaf = new THREE.Mesh(new THREE.BoxGeometry(0.08 * s, 0.035 * s, 0.02 * s), mat(0x22703d, 0.7));
      hollyLeaf.position.set(0.14 * s, headR * 0.88, 0.08 * s);
      hollyLeaf.rotation.z = -0.45;
      this.headPivot.add(hollyLeaf);
      const berry = new THREE.Mesh(new THREE.SphereGeometry(0.022 * s, 8, 6), mat(0xd9262c, 0.35));
      berry.position.set(0.13 * s, headR * 0.88, 0.1 * s);
      this.headPivot.add(berry);
    } else if (appearance === 'villager-green') {
      // HENRIK (NO CAP): Full swept-back blonde Nordic hair wrapping entire head + sculpted front quiff + tidy blonde beard!
      addFullHairBase(0.84, 0.34, 0.7);
      const quiff = new THREE.Mesh(new THREE.SphereGeometry(0.12 * s, 10, 8), hairMat);
      quiff.scale.set(1.45, 0.68, 1.05);
      quiff.position.set(0.02 * s, headR * 0.96, 0.06 * s);
      quiff.rotation.x = -0.3;
      this.headPivot.add(quiff);
      const beard = new THREE.Mesh(new THREE.SphereGeometry(0.125 * s, 12, 10), hairMat);
      beard.scale.set(1.15, 0.72, 0.8);
      beard.position.set(0, -headR * 0.82, headR * 0.56);
      this.headPivot.add(beard);
    } else if (appearance === 'villager-purple') {
      // NORA (NO CAP): Full copper-auburn chic shoulder-length bob wrapping entire head & cheeks + side-swept fringe & gold clip!
      addFullHairBase(0.92, 0.35, 0.65);
      const bobBack = new THREE.Mesh(new THREE.CylinderGeometry(headR * 0.98, headR * 1.08, 0.24 * s, 16), hairMat);
      bobBack.scale.set(1.08, 1, 0.76);
      bobBack.position.set(0, -0.1 * s, -0.06 * s);
      this.headPivot.add(bobBack);
      for (const side of [-1, 1]) {
        const cheekLock = new THREE.Mesh(new THREE.CylinderGeometry(0.07 * s, 0.08 * s, 0.26 * s, 10), hairMat);
        cheekLock.position.set(side * headR * 0.96, -0.03 * s, 0.04 * s);
        cheekLock.rotation.z = side * 0.12;
        this.headPivot.add(cheekLock);
      }
      const sideBang = new THREE.Mesh(new THREE.SphereGeometry(0.082 * s, 10, 8), hairMat);
      sideBang.scale.set(1.4, 0.55, 0.7);
      sideBang.position.set(-0.08 * s, headR * 0.78, 0.13 * s);
      sideBang.rotation.z = 0.22;
      this.headPivot.add(sideBang);
      const clip = new THREE.Mesh(new THREE.BoxGeometry(0.065 * s, 0.02 * s, 0.02 * s), goldMat);
      clip.position.set(0.14 * s, headR * 0.62, 0.16 * s);
      clip.rotation.z = -0.32;
      this.headPivot.add(clip);
    } else if (p.isElder) {
      // OLD THOMAS (NO CAP): Full fluffy snowy-white grandfather hair wrapping entire head + full white beard & brass spectacles!
      addFullHairBase(0.88, 0.34, 0.7);
      for (const [hx, hy, hz, r] of [
        [-0.18, 0.12, -0.04, 0.08], [0.18, 0.12, -0.04, 0.08],
        [0, 0.2, -0.02, 0.095], [-0.12, -0.1, -0.16, 0.085], [0.12, -0.1, -0.16, 0.085]
      ] as [number, number, number, number][]) {
        const tuft = new THREE.Mesh(new THREE.SphereGeometry(r * s, 10, 8), hairMat);
        tuft.position.set(hx * s, hy * s, hz * s);
        this.headPivot.add(tuft);
      }
      const beard = new THREE.Mesh(new THREE.ConeGeometry(0.135 * s, 0.22 * s, 12), hairMat);
      beard.rotation.x = Math.PI;
      beard.position.set(0, -headR * 0.9, headR * 0.52);
      this.headPivot.add(beard);
      for (const side of [-1, 1]) {
        const rim = new THREE.Mesh(new THREE.TorusGeometry(0.046 * s, 0.007 * s, 6, 14), goldMat);
        rim.position.set(side * 0.064 * s, 0.004 * s, headR * 1.01);
        this.headPivot.add(rim);
      }
      const bridge = new THREE.Mesh(new THREE.BoxGeometry(0.032 * s, 0.009 * s, 0.009 * s), goldMat);
      bridge.position.set(0, 0.006 * s, headR * 1.01);
      this.headPivot.add(bridge);
    } else if (appearance === 'rashia') {
      // RASHIA (BEDRIDDEN, NO CAP): Messy tousled dark bed hair splayed across her pillow + loose strands framing her feverish cheeks
      addFullHairBase(0.94, 0.36, 0.65);
      const pillowHair = new THREE.Mesh(new THREE.SphereGeometry(headR * 1.15, 16, 12), hairMat);
      pillowHair.scale.set(1.25, 0.78, 0.55);
      pillowHair.position.set(0, -0.05 * s, -headR * 0.62);
      this.headPivot.add(pillowHair);
      for (const [tx, ty, tz, r, rz] of [
        [-0.21, 0.06, 0.02, 0.072, 0.28],
        [0.22, 0.04, 0.01, 0.074, -0.32],
        [-0.18, -0.09, 0.04, 0.065, 0.18],
        [0.19, -0.08, 0.04, 0.066, -0.22],
        [-0.12, 0.22, 0.07, 0.068, 0.45],
        [0.11, 0.21, 0.06, 0.064, -0.4],
        [-0.03, 0.23, 0.08, 0.06, 0.12]
      ] as [number, number, number, number, number][]) {
        const tuft = new THREE.Mesh(new THREE.SphereGeometry(r * s, 9, 7), hairMat);
        tuft.scale.set(1.2, 0.85, 0.75);
        tuft.position.set(tx * s, ty * s, tz * s);
        tuft.rotation.z = rz;
        this.headPivot.add(tuft);
      }
      // Loose messy wisps sticking slightly out from the sides
      for (const side of [-1, 1]) {
        const wisp = new THREE.Mesh(new THREE.ConeGeometry(0.042 * s, 0.14 * s, 7), hairMat);
        wisp.position.set(side * (headR + 0.04 * s), 0.11 * s, -0.04 * s);
        wisp.rotation.z = -side * 1.15;
        this.headPivot.add(wisp);
      }
    } else {
      addFullHairBase(0.86, 0.34, 0.68);
    }
  }

  /** Swaps the 3D head's facial expression texture cleanly (updates both map & emissiveMap!). */
  setFaceStyle(style: FaceStyle) {
    if (this.currentFace === style) return;
    this.currentFace = style;
    const tex = create3DFaceTexture(style, this.speechMouthState);
    this.faceMat.map = tex;
    this.faceMat.emissiveMap = tex;
    this.faceMat.needsUpdate = true;
  }

  /** Switches townsfolk between their warm festive face and their sad cold-Paschia face! */
  setSadMode(sad: boolean) {
    const base = this.palette.defaultFace;
    const sadMap: Partial<Record<FaceStyle, FaceStyle>> = {
      baker: 'baker-sad',
      pip: 'pip-sad',
      mina: 'mina-sad',
      clara: 'clara-sad',
      henrik: 'henrik-sad',
      nora: 'nora-sad',
      elder: 'elder-sad'
    };
    const next = sad ? sadMap[base] ?? base : base;
    this.setFaceStyle(next);
  }

  /** Maps NpcExpressionState to the corresponding 3D face style for Arthur, Shopkeeper, or Rashia. */
  setNpcExpression(npcId: 'arthur' | 'shopkeeper' | 'rashia', state: NpcExpressionState) {
    if (npcId === 'arthur') {
      const valid: NpcExpressionState[] = ['sad', 'hopeful', 'teary', 'grateful', 'happy', 'neutral'];
      const mapped = valid.includes(state) ? state : 'neutral';
      this.setFaceStyle(`arthur-${mapped}` as FaceStyle);
    } else if (npcId === 'rashia') {
      const valid: NpcExpressionState[] = ['sick', 'weak', 'coughing', 'longing', 'small-smile'];
      const mapped = valid.includes(state) ? state : 'sick';
      this.setFaceStyle(`rashia-${mapped}` as FaceStyle);
    } else {
      const valid: NpcExpressionState[] = [
        'warm-smile', 'concerned', 'gentle', 'delighted', 'neutral',
        'drained', 'listening', 'shocked', 'hurt', 'angry', 'moved', 'surprised'
      ];
      const mapped = valid.includes(state) ? state : 'warm-smile';
      this.setFaceStyle(`shopkeeper-${mapped}` as FaceStyle);
    }
  }

  /** Switches townsfolk to angry/shocked expressions during the Exposure sequence! */
  setAngryMode(angry: boolean) {
    const base = this.palette.defaultFace;
    const angryMap: Partial<Record<FaceStyle, FaceStyle>> = {
      baker: 'baker-angry',
      clara: 'clara-angry',
      henrik: 'henrik-angry',
      nora: 'nora-angry',
      elder: 'elder-angry'
    };
    if (angry && angryMap[base]) {
      this.setFaceStyle(angryMap[base]!);
    } else if (!angry) {
      this.setFaceStyle(base);
    }
  }

  /** Legacy BillboardSprite.setRole() compatibility for Sindhu's expression/working/waving states! */
  setRole(role: CharacterRole, _scaleMultiplier = 1) {
    this.currentRole = role;
    if (role.startsWith('sindhu')) {
      if (this.apronMesh) {
        this.apronMesh.visible = role === 'sindhu-working';
      }
      if (role !== 'sindhu-collapsed') {
        this.setFaceStyle(role as FaceStyle);
      }
    }
  }

  /** Sets subtle audio-synchronized mouth state on the painted face texture (0 = neutral, 1 = soft, 2 = open). */
  setSpeechMouth(level: number) {
    const nextState: 0 | 1 | 2 = level > 0.46 ? 2 : level > 0.12 ? 1 : 0;
    if (nextState === this.speechMouthState) return;
    const now = performance.now();
    // Debounce rapid syllable flapping while still closing promptly on silence
    if (nextState !== 0 && now - this.lastMouthChangeMs < 75) return;
    this.lastMouthChangeMs = now;
    this.speechMouthState = nextState;
    const tex = create3DFaceTexture(this.currentFace, nextState);
    this.faceMat.map = tex;
    this.faceMat.emissiveMap = tex;
    this.faceMat.needsUpdate = true;
  }

  /** Immediately resets mouth to resting neutral face texture. */
  resetSpeechMouth() {
    if (this.speechMouthState === 0) return;
    this.speechMouthState = 0;
    const tex = create3DFaceTexture(this.currentFace, 0);
    this.faceMat.map = tex;
    this.faceMat.emissiveMap = tex;
    this.faceMat.needsUpdate = true;
  }

  /** Sets opacity across every 3D mesh material (used when Arthur steps inside Crooked Cabin). */
  setOpacity(alpha: number) {
    const a = THREE.MathUtils.clamp(alpha, 0, 1);
    this.material.opacity = a;
    const needsTransparent = a < 0.99;
    for (const m of this.allMats) {
      const keepTransparent = m === this.faceMat || needsTransparent;
      if (m.transparent !== keepTransparent) {
        m.transparent = keepTransparent;
        m.needsUpdate = true;
      }
      m.opacity = a;
    }
    (this.groundShadow.material as THREE.MeshBasicMaterial).opacity = 0.38 * a;
  }

  /** Smoothly rotates the 3D character horizontally to face a world target XZ point. */
  facePointXZ(targetX: number, targetZ: number, lerpFactor = 1) {
    const dx = targetX - this.position.x;
    const dz = targetZ - this.position.z;
    if (Math.hypot(dx, dz) < 0.001) return;
    const targetYaw = Math.atan2(dx, dz);
    if (lerpFactor >= 0.99) {
      this.rotation.y = targetYaw;
    } else {
      let diff = targetYaw - this.rotation.y;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      this.rotation.y += diff * lerpFactor;
    }
  }

  /** Applies lively 3D limb & torso motion for idle breathing, walking stride, waving, or stirring! */
  applyPose(opts: {
    walkPhase?: number;
    walkAmount?: number;
    breathY?: number;
    torsoLeanX?: number;
    headPitchX?: number;
    headYawY?: number;
    holdingLeft?: boolean;
    holdingRight?: boolean;
    waving?: boolean;
    stirring?: boolean;
    playfulHop?: number;
    age?: number;
  }) {
    const walkAmt = opts.walkAmount ?? 0;
    const phase = opts.walkPhase ?? 0;
    const age = opts.age ?? 0;

    // Legs stride naturally when walking
    this.leftLegPivot.rotation.x = Math.sin(phase) * 0.58 * walkAmt;
    this.rightLegPivot.rotation.x = -Math.sin(phase) * 0.58 * walkAmt;

    // Left arm (holds foodBasket when holdingLeft = true!)
    if (opts.holdingLeft) {
      this.leftArmPivot.rotation.x = -0.34 + Math.sin(phase) * 0.08 * walkAmt;
      this.leftArmPivot.rotation.z = 0.14;
    } else if (opts.stirring) {
      this.leftArmPivot.rotation.x = -0.78 + Math.sin(age * 4.5) * 0.18;
      this.leftArmPivot.rotation.z = -0.18 + Math.cos(age * 4.5) * 0.12;
    } else {
      this.leftArmPivot.rotation.x = -Math.sin(phase) * 0.45 * walkAmt;
      this.leftArmPivot.rotation.z = 0.08 + (opts.playfulHop ? opts.playfulHop * 1.4 : 0);
    }

    // Right arm (holds suitcase when holdingRight = true, or waves cheerfully!)
    if (opts.holdingRight) {
      this.rightArmPivot.rotation.x = -0.12 - Math.sin(phase) * 0.14 * walkAmt;
      this.rightArmPivot.rotation.z = -0.14;
    } else if (opts.waving) {
      this.rightArmPivot.rotation.x = -2.35;
      this.rightArmPivot.rotation.z = -0.35 + Math.sin(age * 7.5) * 0.32;
    } else if (opts.stirring) {
      this.rightArmPivot.rotation.x = -0.82 + Math.cos(age * 4.5) * 0.18;
      this.rightArmPivot.rotation.z = 0.18 + Math.sin(age * 4.5) * 0.12;
    } else {
      this.rightArmPivot.rotation.x = Math.sin(phase) * 0.45 * walkAmt;
      this.rightArmPivot.rotation.z = -0.08 - (opts.playfulHop ? opts.playfulHop * 1.4 : 0);
    }

    // Body bounce, torso lean & expressive head pitch/yaw
    const strideBob = Math.abs(Math.sin(phase)) * 0.048 * walkAmt;
    this.bodyRoot.position.y = (opts.breathY ?? 0) + strideBob + (opts.playfulHop ?? 0);
    this.torsoPivot.rotation.x = opts.torsoLeanX ?? 0;
    this.torsoPivot.rotation.z = Math.sin(phase) * 0.03 * walkAmt;
    this.headPivot.rotation.x = opts.headPitchX ?? 0;
    this.headPivot.rotation.y = opts.headYawY ?? 0;
  }
}

