import * as THREE from 'three';
import { getGlowHaloTexture } from '../game/Textures';
import { collide, Collider } from '../game/Collision';

export type MurphMood = 'curious' | 'happy' | 'nuzzle';
export type BedsidePoseState = 'sit' | 'curl' | 'earTwitch' | 'tailWag' | 'yawn' | 'listenKitchen';

const BEDSIDE_POSES: readonly BedsidePoseState[] = [
  'sit',
  'curl',
  'earTwitch',
  'tailWag',
  'yawn',
  'listenKitchen'
] as const;

interface SparkleParticle {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  age: number;
  life: number;
  scale: number;
  isHeart: boolean;
}

function createHeartSpriteTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 96;
  canvas.height = 96;
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, 96, 96);

  const grad = ctx.createRadialGradient(48, 44, 6, 48, 48, 38);
  grad.addColorStop(0, '#ffd4de');
  grad.addColorStop(0.55, '#ff6b8b');
  grad.addColorStop(1, '#d93862');
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.moveTo(48, 76);
  ctx.bezierCurveTo(16, 56, 12, 26, 30, 20);
  ctx.bezierCurveTo(40, 16, 46, 24, 48, 30);
  ctx.bezierCurveTo(50, 24, 56, 16, 66, 20);
  ctx.bezierCurveTo(84, 26, 80, 56, 48, 76);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = 'rgba(255,255,255,0.65)';
  ctx.beginPath();
  ctx.ellipse(34, 34, 6, 9, -0.4, 0, Math.PI * 2);
  ctx.fill();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Murph — an ultra-cute, articulated 3D magical winter fox companion.
 * Appears in a swirl of golden Christmas stardust at the start of Phase 2,
 * can be petted & nuzzles affectionately into the player's arms, and actively
 * guides the Grinch throughout cold Paschia!
 */
export class MurphFox extends THREE.Group {
  readonly bodyPivot = new THREE.Group();
  readonly headPivot = new THREE.Group();
  readonly tailPivot = new THREE.Group();
  readonly earLeftPivot = new THREE.Group();
  readonly earRightPivot = new THREE.Group();
  readonly legFL = new THREE.Group();
  readonly legFR = new THREE.Group();
  readonly legBL = new THREE.Group();
  readonly legBR = new THREE.Group();

  private readonly openEyesGroup = new THREE.Group();
  private readonly happyEyesGroup = new THREE.Group();
  private readonly warmLight: THREE.PointLight;
  private readonly magicRing: THREE.Mesh;
  private readonly glowHalo: THREE.Sprite;
  private readonly allMats: THREE.MeshStandardMaterial[] = [];

  private readonly sparkleMesh: THREE.InstancedMesh;
  private readonly sparkles: SparkleParticle[] = [];
  private readonly heartSprites: Array<{ sprite: THREE.Sprite; vel: THREE.Vector3; age: number; life: number }> = [];
  private readonly dummy = new THREE.Object3D();

  private age = 0;
  private trotPhase = 0;
  private mood: MurphMood = 'curious';
  private petReactTimer = 0;
  private nuzzleActive = false;
  private magicRingAge = 99;
  private yipCooldown = 5;

  // Bedside companion state (cheap idle loop right next to Rashia's bed, zero blocking)
  private bedsideActive = false;
  private bedsideSpot = new THREE.Vector3();
  private bedsideLookAt = new THREE.Vector3();
  private kitchenLookTarget = new THREE.Vector3();
  private bedsidePose: BedsidePoseState = 'sit';
  private bedsidePoseTimer = 5.5;
  private bedsideListenTimer = 0;
  private bedsideTailThumpTimer = 0;
  private bedsideJoyGlow = false;
  private readonly desiredScratch = new THREE.Vector3();
  private readonly toObjScratch = new THREE.Vector3();
  private readonly blockProbeScratch = new THREE.Vector3();
  private readonly moveProbeScratch = new THREE.Vector3();

  constructor(private readonly scene: THREE.Scene) {
    super();

    const makeMat = (opts: THREE.MeshStandardMaterialParameters) => {
      const m = new THREE.MeshStandardMaterial(opts);
      this.allMats.push(m);
      return m;
    };

    const furOrange = makeMat({ color: 0xe8732a, emissive: 0xb84a12, emissiveIntensity: 0.14, roughness: 0.78 });
    const furCream = makeMat({ color: 0xfff5e4, emissive: 0xffe4bc, emissiveIntensity: 0.14, roughness: 0.82 });
    const furDark = makeMat({ color: 0x352118, roughness: 0.8 });
    const innerPink = makeMat({ color: 0xf7a4b4, emissive: 0xe8869a, emissiveIntensity: 0.12, roughness: 0.78 });
    const collarRed = makeMat({ color: 0xc92c34, roughness: 0.6 });
    const starGold = makeMat({ color: 0xffe270, emissive: 0xffc63d, emissiveIntensity: 1.5, roughness: 0.2, metalness: 0.5 });
    const eyeDark = makeMat({ color: 0x1c120e, roughness: 0.12, metalness: 0.15 });
    const eyeAmber = makeMat({ color: 0xd98426, emissive: 0xc96e14, emissiveIntensity: 0.35, roughness: 0.18 });
    const eyeWhite = makeMat({ color: 0xffffff, emissive: 0xffffff, emissiveIntensity: 0.65, roughness: 0.1 });
    const blushMat = makeMat({ color: 0xff8ea6, emissive: 0xff7090, emissiveIntensity: 0.25, roughness: 0.8 });

    // Grounded soft contact shadow
    const shadow = new THREE.Mesh(
      new THREE.CircleGeometry(0.28, 16),
      new THREE.MeshBasicMaterial({ color: 0x0a1120, transparent: true, opacity: 0.34, depthWrite: false })
    );
    shadow.rotation.x = -Math.PI / 2;
    shadow.position.y = 0.02;
    this.add(shadow);

    this.bodyPivot.position.y = 0.25;
    this.add(this.bodyPivot);

    // =========================================================================
    // 1. PLUSH ROUNDED FOX TORSO, FLUFFY CREAM CHEST RUFF & STAR COLLAR
    // =========================================================================
    const torso = new THREE.Mesh(new THREE.SphereGeometry(0.165, 18, 14), furOrange);
    torso.scale.set(0.95, 0.92, 1.48);
    torso.castShadow = true;
    this.bodyPivot.add(torso);

    // Soft cream belly & fluffy chest ruff
    const belly = new THREE.Mesh(new THREE.SphereGeometry(0.135, 14, 10), furCream);
    belly.scale.set(0.9, 0.75, 1.25);
    belly.position.set(0, -0.05, 0.02);
    this.bodyPivot.add(belly);

    const chestRuff = new THREE.Mesh(new THREE.SphereGeometry(0.13, 14, 10), furCream);
    chestRuff.scale.set(1.08, 1.02, 0.85);
    chestRuff.position.set(0, 0.02, 0.2);
    this.bodyPivot.add(chestRuff);

    // Festive red ribbon collar + glowing tiny golden star charm!
    const collar = new THREE.Mesh(new THREE.TorusGeometry(0.125, 0.02, 8, 18), collarRed);
    collar.rotation.x = Math.PI / 2 + 0.35;
    collar.position.set(0, 0.1, 0.2);
    this.bodyPivot.add(collar);

    const charm = new THREE.Mesh(new THREE.OctahedronGeometry(0.036, 0), starGold);
    charm.position.set(0, 0.04, 0.32);
    this.bodyPivot.add(charm);

    // =========================================================================
    // 2. FOUR ARTICULATED FOX LEGS WITH DARK CHOCOLATE SOCKS & PAWS
    // =========================================================================
    const buildPawLeg = (pivot: THREE.Group, x: number, z: number) => {
      pivot.position.set(x, -0.05, z);
      this.bodyPivot.add(pivot);
      const upper = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.036, 0.11, 10), furOrange);
      upper.position.y = -0.05;
      upper.castShadow = true;
      pivot.add(upper);
      const sock = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.032, 0.1, 10), furDark);
      sock.position.y = -0.145;
      sock.castShadow = true;
      pivot.add(sock);
      const paw = new THREE.Mesh(new THREE.SphereGeometry(0.038, 10, 8), furDark);
      paw.scale.set(1, 0.72, 1.28);
      paw.position.set(0, -0.185, 0.018);
      pivot.add(paw);
    };
    buildPawLeg(this.legFL, 0.095, 0.14);
    buildPawLeg(this.legFR, -0.095, 0.14);
    buildPawLeg(this.legBL, 0.1, -0.15);
    buildPawLeg(this.legBR, -0.1, -0.15);

    // =========================================================================
    // 3. HUGE FLUFFY TWO-TONE WAGGING FOX TAIL (ORANGE BASE + SNOWY WHITE TIP!)
    // =========================================================================
    this.tailPivot.position.set(0, 0.03, -0.22);
    this.bodyPivot.add(this.tailPivot);

    const tailBase = new THREE.Mesh(new THREE.SphereGeometry(0.115, 14, 10), furOrange);
    tailBase.scale.set(0.95, 0.92, 1.7);
    tailBase.position.set(0, 0.07, -0.16);
    tailBase.rotation.x = 0.42;
    tailBase.castShadow = true;
    this.tailPivot.add(tailBase);

    const tailTip = new THREE.Mesh(new THREE.SphereGeometry(0.105, 14, 10), furCream);
    tailTip.scale.set(0.9, 0.88, 1.45);
    tailTip.position.set(0, 0.18, -0.34);
    tailTip.rotation.x = 0.55;
    tailTip.castShadow = true;
    this.tailPivot.add(tailTip);

    const tailFluffEnd = new THREE.Mesh(new THREE.ConeGeometry(0.068, 0.15, 10), furCream);
    tailFluffEnd.position.set(0, 0.25, -0.45);
    tailFluffEnd.rotation.x = -Math.PI * 0.35;
    this.tailPivot.add(tailFluffEnd);

    // =========================================================================
    // 4. ADORABLE CHIBI FOX HEAD, FLUFFY CHEEKS, BIG EARS & SPARKLING EYES!
    // =========================================================================
    this.headPivot.position.set(0, 0.18, 0.24);
    this.bodyPivot.add(this.headPivot);

    const cranium = new THREE.Mesh(new THREE.SphereGeometry(0.175, 20, 14), furOrange);
    cranium.scale.set(1.12, 0.96, 1.02);
    cranium.castShadow = true;
    this.headPivot.add(cranium);

    // Plush snowy-cream fluffy fox cheek ruffs!
    for (const side of [-1, 1]) {
      const cheek = new THREE.Mesh(new THREE.SphereGeometry(0.105, 12, 10), furCream);
      cheek.scale.set(1.18, 0.78, 0.88);
      cheek.position.set(side * 0.12, -0.045, 0.05);
      this.headPivot.add(cheek);

      const cheekTip = new THREE.Mesh(new THREE.ConeGeometry(0.055, 0.11, 8), furCream);
      cheekTip.position.set(side * 0.2, -0.05, 0.03);
      cheekTip.rotation.z = -side * 1.45;
      this.headPivot.add(cheekTip);

      // Cute soft pink blush dots right under the eyes!
      const blush = new THREE.Mesh(new THREE.SphereGeometry(0.026, 8, 6), blushMat);
      blush.scale.set(1.3, 0.7, 0.4);
      blush.position.set(side * 0.125, -0.01, 0.145);
      this.headPivot.add(blush);
    }

    // Cute rounded cream snout & shiny black button nose!
    const snout = new THREE.Mesh(new THREE.SphereGeometry(0.082, 14, 10), furCream);
    snout.scale.set(1.08, 0.82, 1.25);
    snout.position.set(0, -0.045, 0.155);
    this.headPivot.add(snout);

    const snoutTop = new THREE.Mesh(new THREE.SphereGeometry(0.068, 12, 8), furOrange);
    snoutTop.scale.set(0.95, 0.62, 1.15);
    snoutTop.position.set(0, -0.015, 0.155);
    this.headPivot.add(snoutTop);

    const nose = new THREE.Mesh(new THREE.SphereGeometry(0.026, 10, 8), eyeDark);
    nose.scale.set(1.2, 0.9, 0.95);
    nose.position.set(0, -0.028, 0.245);
    this.headPivot.add(nose);

    // Big adorable glossy open eyes (with warm amber iris + bright double white sparkle catchlights!)
    this.headPivot.add(this.openEyesGroup);
    for (const side of [-1, 1]) {
      const eyeOuter = new THREE.Mesh(new THREE.SphereGeometry(0.044, 14, 10), eyeDark);
      eyeOuter.scale.set(0.95, 1.12, 0.65);
      eyeOuter.position.set(side * 0.088, 0.032, 0.15);
      this.openEyesGroup.add(eyeOuter);

      const iris = new THREE.Mesh(new THREE.SphereGeometry(0.034, 10, 8), eyeAmber);
      iris.scale.set(0.95, 1.0, 0.5);
      iris.position.set(side * 0.088, 0.024, 0.165);
      this.openEyesGroup.add(iris);

      const pupil = new THREE.Mesh(new THREE.SphereGeometry(0.024, 10, 8), eyeDark);
      pupil.scale.set(0.95, 1.05, 0.45);
      pupil.position.set(side * 0.088, 0.03, 0.174);
      this.openEyesGroup.add(pupil);

      const sparkleBig = new THREE.Mesh(new THREE.SphereGeometry(0.013, 8, 6), eyeWhite);
      sparkleBig.position.set(side * 0.088 - 0.013, 0.048, 0.184);
      this.openEyesGroup.add(sparkleBig);

      const sparkleSmall = new THREE.Mesh(new THREE.SphereGeometry(0.007, 6, 6), eyeWhite);
      sparkleSmall.position.set(side * 0.088 + 0.012, 0.016, 0.184);
      this.openEyesGroup.add(sparkleSmall);
    }

    // Blissful curved happy squinting eyes (^ ^) when petted or nuzzling!
    this.headPivot.add(this.happyEyesGroup);
    for (const side of [-1, 1]) {
      const arc = new THREE.Mesh(new THREE.TorusGeometry(0.036, 0.009, 6, 12, Math.PI), eyeDark);
      arc.position.set(side * 0.088, 0.026, 0.172);
      arc.rotation.z = -side * 0.08;
      this.happyEyesGroup.add(arc);
    }
    this.happyEyesGroup.visible = false;

    // Big expressive triangular fox ears (orange outer + pink inner + dark brown tips!)
    const buildEar = (pivot: THREE.Group, side: number) => {
      pivot.position.set(side * 0.115, 0.135, 0.01);
      pivot.rotation.z = -side * 0.24;
      pivot.rotation.x = 0.08;
      this.headPivot.add(pivot);

      const outer = new THREE.Mesh(new THREE.ConeGeometry(0.082, 0.21, 10), furOrange);
      outer.scale.set(1.0, 1.0, 0.65);
      outer.position.y = 0.095;
      outer.castShadow = true;
      pivot.add(outer);

      const inner = new THREE.Mesh(new THREE.ConeGeometry(0.052, 0.145, 8), innerPink);
      inner.scale.set(1.0, 1.0, 0.45);
      inner.position.set(0, 0.082, 0.028);
      pivot.add(inner);

      const tip = new THREE.Mesh(new THREE.ConeGeometry(0.034, 0.068, 8), furDark);
      tip.scale.set(1.0, 1.0, 0.65);
      tip.position.y = 0.175;
      pivot.add(tip);
    };
    buildEar(this.earLeftPivot, 1);
    buildEar(this.earRightPivot, -1);

    // =========================================================================
    // 5. MAGICAL STARDUST AURA, EXPANDING APPEARANCE RING & HEART PARTICLES
    // =========================================================================
    this.warmLight = new THREE.PointLight(0xffcf6e, 2.2, 7.5, 1.5);
    this.warmLight.position.set(0, 0.55, 0.15);
    this.add(this.warmLight);

    this.glowHalo = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: getGlowHaloTexture('rgba(255,226,142,0.58)', 'rgba(255,176,74,0.14)'),
        transparent: true,
        opacity: 0.55,
        depthWrite: false,
        blending: THREE.AdditiveBlending
      })
    );
    this.glowHalo.scale.set(1.45, 1.45, 1);
    this.glowHalo.position.set(0, 0.35, 0);
    this.add(this.glowHalo);

    this.magicRing = new THREE.Mesh(
      new THREE.RingGeometry(0.28, 0.42, 28),
      new THREE.MeshBasicMaterial({
        color: 0xffe48e,
        transparent: true,
        opacity: 0,
        side: THREE.DoubleSide,
        depthWrite: false
      })
    );
    this.magicRing.rotation.x = -Math.PI / 2;
    this.magicRing.position.y = 0.06;
    this.add(this.magicRing);

    // Instanced swirling golden star motes around Murph (in world space so trails linger softly as he trots!)
    this.sparkleMesh = new THREE.InstancedMesh(
      new THREE.OctahedronGeometry(0.032, 0),
      new THREE.MeshBasicMaterial({ color: 0xffe694 }),
      36
    );
    this.sparkleMesh.frustumCulled = false;
    this.sparkleMesh.visible = false;
    scene.add(this.sparkleMesh);
    for (let i = 0; i < 36; i++) {
      this.sparkles.push({
        x: 0,
        y: -10,
        z: 0,
        vx: 0,
        vy: 0.45,
        vz: 0,
        age: Math.random() * 1.4,
        life: 1.1 + Math.random() * 0.7,
        scale: 0,
        isHeart: false
      });
    }

    // Floating heart sprites for petting & nuzzle bursts!
    const heartTex = createHeartSpriteTexture();
    for (let i = 0; i < 10; i++) {
      const sp = new THREE.Sprite(
        new THREE.SpriteMaterial({ map: heartTex, transparent: true, opacity: 0, depthWrite: false })
      );
      sp.scale.set(0.22, 0.22, 1);
      sp.visible = false;
      scene.add(sp);
      this.heartSprites.push({ sprite: sp, vel: new THREE.Vector3(), age: 99, life: 1.5 });
    }

    this.visible = false;
    scene.add(this);
  }

  setMood(mood: MurphMood) {
    this.mood = mood;
    const happy = mood === 'happy' || mood === 'nuzzle';
    this.openEyesGroup.visible = !happy;
    this.happyEyesGroup.visible = happy;
  }

  setNuzzlePose(active: boolean) {
    this.nuzzleActive = active;
    if (active) this.setMood('nuzzle');
    else this.setMood('curious');
  }

  /** Switches Murph into or out of his cozy bedside companion loop beside Rashia. */
  setBedsideMode(active: boolean, spot?: THREE.Vector3, lookAt?: THREE.Vector3) {
    this.bedsideActive = active;
    if (spot) this.bedsideSpot.copy(spot);
    if (lookAt) this.bedsideLookAt.copy(lookAt);
    if (active) {
      this.position.copy(this.bedsideSpot);
      this.facePointXZ(this.bedsideLookAt.x, this.bedsideLookAt.z, 1);
      this.bedsidePose = 'sit';
      this.bedsidePoseTimer = 5.0;
      this.bedsideListenTimer = 0;
      this.setMood('happy');
    } else {
      this.bodyPivot.rotation.set(0, 0, 0);
      this.headPivot.rotation.set(0, 0, 0);
      this.bedsideJoyGlow = false;
    }
  }

  isAtBedside(): boolean {
    return this.bedsideActive;
  }

  getBedsidePose(): BedsidePoseState {
    return this.bedsidePose;
  }

  /** No-op compatibility hook (Murph is a fox and does not deform facial geometry). */
  setSpeechMouth(_level: number) {}

  /** No-op compatibility hook. */
  resetSpeechMouth() {}

  /** Briefly turns Murph's head toward the kitchen when a loud cooking sound plays (chop, splash, stove). */
  notifyKitchenSound(kitchenPos: THREE.Vector3) {
    if (!this.bedsideActive) return;
    this.kitchenLookTarget.copy(kitchenPos);
    this.bedsideListenTimer = 2.6;
    this.bedsidePose = 'listenKitchen';
  }

  /** Happy rapid tail thump & heart burst (e.g., when the soup starts bubbling). */
  triggerBedsideTailThump() {
    this.bedsideTailThumpTimer = 2.8;
    this.bedsidePose = 'tailWag';
    this.triggerHeartBurst();
  }

  /** Brightens the warm bedside halo around Murph & Rashia when the soup gains its joy. */
  setBedsideJoyGlow(active: boolean) {
    this.bedsideJoyGlow = active;
  }

  /** Cycles through Murph's bedside idle states (for F3 debug inspection). */
  cycleBedsidePose(): BedsidePoseState {
    const idx = BEDSIDE_POSES.indexOf(this.bedsidePose);
    this.bedsidePose = BEDSIDE_POSES[(idx + 1) % BEDSIDE_POSES.length];
    this.bedsidePoseTimer = 7.5;
    this.bedsideListenTimer = this.bedsidePose === 'listenKitchen' ? 4.5 : 0;
    return this.bedsidePose;
  }

  setActive(active: boolean) {
    this.visible = active;
    this.sparkleMesh.visible = active;
    if (!active) {
      this.heartSprites.forEach(h => {
        h.sprite.visible = false;
        h.age = 99;
      });
    }
  }

  /** Triggers a magical swirling golden stardust burst & expanding frost ring as Murph materializes! */
  triggerMagicAppearBurst() {
    this.magicRingAge = 0;
    this.sparkleMesh.visible = true;
    const origin = this.position;
    this.sparkles.forEach((p, i) => {
      const ang = (i / this.sparkles.length) * Math.PI * 2;
      const rad = 0.25 + Math.random() * 0.55;
      p.x = origin.x + Math.cos(ang) * rad;
      p.y = origin.y + 0.1 + Math.random() * 0.65;
      p.z = origin.z + Math.sin(ang) * rad;
      p.vx = Math.cos(ang) * (0.45 + Math.random() * 0.45);
      p.vy = 0.75 + Math.random() * 0.9;
      p.vz = Math.sin(ang) * (0.45 + Math.random() * 0.45);
      p.age = 0;
      p.life = 1.4 + Math.random() * 0.9;
      p.scale = 1.15 + Math.random() * 0.65;
    });
  }

  /** Launches adorable floating pink hearts & golden sparkles around Murph when petted! */
  triggerHeartBurst() {
    this.petReactTimer = 2.2;
    this.setMood('happy');
    const origin = this.position;
    this.heartSprites.forEach((h, i) => {
      const ang = (i / this.heartSprites.length) * Math.PI * 2 + Math.random() * 0.3;
      h.sprite.position.set(
        origin.x + Math.cos(ang) * 0.22,
        origin.y + 0.42 + (i % 3) * 0.1,
        origin.z + Math.sin(ang) * 0.22
      );
      h.vel.set(Math.cos(ang) * 0.28, 0.55 + Math.random() * 0.35, Math.sin(ang) * 0.28);
      h.age = -(i * 0.06);
      h.life = 1.35 + Math.random() * 0.45;
      h.sprite.visible = true;
    });
  }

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

  private isBlocked(x: number, floorY: number, z: number, colliders?: Collider[]): boolean {
    if (!colliders || colliders.length === 0) return false;
    this.blockProbeScratch.set(x, floorY + 0.62, z);
    return collide(this.blockProbeScratch, colliders, 0.28, 0.58);
  }

  /** Finds the nearest collision-free floor point around an anchor so Murph never spawns inside walls or furniture. */
  findClearSpotNear(
    anchorX: number,
    floorY: number,
    anchorZ: number,
    colliders?: Collider[],
    preferredOffset?: readonly [number, number]
  ): THREE.Vector3 {
    const candidates: Array<[number, number]> = [];
    if (preferredOffset) candidates.push([preferredOffset[0], preferredOffset[1]]);
    const radii = [1.15, 1.65, 2.2, 0.8];
    for (const r of radii) {
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2;
        candidates.push([Math.cos(a) * r, Math.sin(a) * r]);
      }
    }
    for (const [ox, oz] of candidates) {
      const cx = anchorX + ox;
      const cz = anchorZ + oz;
      if (!this.isBlocked(cx, floorY, cz, colliders)) {
        return new THREE.Vector3(cx, floorY, cz);
      }
    }
    return new THREE.Vector3(anchorX, floorY, anchorZ);
  }

  /** Smoothly guides the player toward the active Phase 2 objective target with full collision physics! */
  updateCompanion(
    dt: number,
    playerPos: THREE.Vector3,
    guideTarget: THREE.Vector3 | undefined,
    freeFollow: boolean,
    onHappyChirp?: () => void,
    colliders?: Collider[],
    sampleFloorHeight?: (worldPos: THREE.Vector3, currentFootY: number) => number
  ) {
    this.age += dt;
    if (!this.visible) return;

    let moveAmount = 0;

    if (this.bedsideActive && !this.nuzzleActive) {
      // Cozy bedside companion loop: stays neatly on Rashia's bedside rug (never enters lane/archway)
      this.position.lerp(this.bedsideSpot, Math.min(1, dt * 6));
      if (this.bedsideTailThumpTimer > 0) this.bedsideTailThumpTimer = Math.max(0, this.bedsideTailThumpTimer - dt);
      if (this.bedsideListenTimer > 0) {
        this.bedsideListenTimer = Math.max(0, this.bedsideListenTimer - dt);
        this.bedsidePose = 'listenKitchen';
        if (this.bedsideListenTimer <= 0) {
          this.bedsidePose = 'sit';
          this.bedsidePoseTimer = 4.5;
        }
      } else {
        this.bedsidePoseTimer -= dt;
        if (this.bedsidePoseTimer <= 0) {
          const cycle: BedsidePoseState[] = ['sit', 'curl', 'earTwitch', 'tailWag', 'yawn'];
          const curIdx = cycle.indexOf(this.bedsidePose);
          this.bedsidePose = cycle[(curIdx + 1) % cycle.length];
          this.bedsidePoseTimer = this.bedsidePose === 'yawn' ? 2.4 : this.bedsidePose === 'curl' ? 6.5 : 4.6;
        }
      }

      const lookX = this.bedsidePose === 'listenKitchen' ? this.kitchenLookTarget.x : this.bedsideLookAt.x;
      const lookZ = this.bedsidePose === 'listenKitchen' ? this.kitchenLookTarget.z : this.bedsideLookAt.z;
      this.facePointXZ(lookX, lookZ, Math.min(1, dt * 4.5));

      const isCurled = this.bedsidePose === 'curl';
      const isYawning = this.bedsidePose === 'yawn';
      const isThumping = this.bedsideTailThumpTimer > 0 || this.bedsidePose === 'tailWag';

      // Sit / curl posture with tucked paws
      this.bodyPivot.position.y = (isCurled ? 0.16 : 0.21) + Math.sin(this.age * 2.2) * 0.008;
      this.bodyPivot.rotation.set(isCurled ? 0.12 : -0.1, 0, isCurled ? 0.22 : 0);
      this.legFL.rotation.x = isCurled ? -0.95 : -0.25;
      this.legFR.rotation.x = isCurled ? -0.95 : -0.25;
      this.legBL.rotation.x = -1.15;
      this.legBR.rotation.x = -1.15;

      // Head pose: curled softly toward blanket, yawning upward, or perked toward kitchen
      if (isCurled) {
        this.headPivot.rotation.set(0.26, 0.22, 0.28);
        this.happyEyesGroup.visible = true;
        this.openEyesGroup.visible = false;
      } else if (isYawning) {
        const yawnWave = Math.sin(this.age * 3.2);
        this.headPivot.rotation.set(-0.32 - Math.abs(yawnWave) * 0.14, 0, 0.08);
        this.happyEyesGroup.visible = true;
        this.openEyesGroup.visible = false;
      } else {
        this.headPivot.rotation.set(
          this.bedsidePose === 'listenKitchen' ? -0.14 : -0.04 + Math.sin(this.age * 1.8) * 0.04,
          0,
          this.bedsidePose === 'listenKitchen' ? 0.2 : Math.sin(this.age * 1.2) * 0.1
        );
        const showHappy = this.petReactTimer > 0 || this.bedsideTailThumpTimer > 0;
        this.happyEyesGroup.visible = showHappy;
        this.openEyesGroup.visible = !showHappy;
      }

      // Ears & slow/thumping tail wag
      const earPulse =
        this.bedsidePose === 'earTwitch' || this.bedsidePose === 'listenKitchen'
          ? Math.sin(this.age * 11) * 0.22
          : Math.sin(this.age * 3.2) > 0.92
            ? 0.18
            : 0;
      this.earLeftPivot.rotation.x = (this.bedsidePose === 'listenKitchen' ? -0.14 : 0.06) + earPulse;
      this.earRightPivot.rotation.x = (this.bedsidePose === 'listenKitchen' ? -0.14 : 0.06) - earPulse * 0.6;
      const wagSpd = isThumping ? 12.5 : isCurled ? 2.4 : 4.8;
      const wagAmp = isThumping ? 0.52 : isCurled ? 0.14 : 0.26;
      this.tailPivot.rotation.y = Math.sin(this.age * wagSpd) * wagAmp;
      this.tailPivot.rotation.x = isCurled ? 0.35 : 0.12 + Math.sin(this.age * 4) * 0.05;

      // Faint warm glow around Rashia & Murph (brightens clearly when soup gains its joy!)
      const joyBoost = this.bedsideJoyGlow ? 1.75 : 1.0;
      this.warmLight.intensity = (2.1 * joyBoost) + Math.sin(this.age * 2.6) * 0.22;
      (this.glowHalo.material as THREE.SpriteMaterial).opacity = Math.min(0.88, (0.46 * joyBoost) + Math.sin(this.age * 2.4) * 0.06);
      this.glowHalo.scale.setScalar(this.bedsideJoyGlow ? 1.85 : 1.35);
    } else if (freeFollow && !this.nuzzleActive) {
      this.bodyPivot.rotation.set(0, 0, 0);
      this.glowHalo.scale.setScalar(1.25);
      // Pick a cozy spot ~2.8m ahead of the player toward the current objective (or playfully beside player)
      const desired = this.desiredScratch;
      if (guideTarget) {
        this.toObjScratch.copy(guideTarget).sub(playerPos).setY(0);
        const distToObj = this.toObjScratch.length();
        if (distToObj > 2.2) {
          this.toObjScratch.normalize();
          const leadDist = Math.min(3.4, distToObj - 1.1);
          desired.set(playerPos.x + this.toObjScratch.x * leadDist, this.position.y, playerPos.z + this.toObjScratch.z * leadDist);
        } else {
          desired.set(guideTarget.x + 1.1, this.position.y, guideTarget.z - 0.8);
        }
      } else {
        desired.set(playerPos.x + 1.6, this.position.y, playerPos.z + 1.6);
      }

      const distToDesired = Math.hypot(desired.x - this.position.x, desired.z - this.position.z);
      const distToPlayer = Math.hypot(playerPos.x - this.position.x, playerPos.z - this.position.z);

      // If player walked far ahead or crossed a door, Murph teleports to a guaranteed collision-free spot nearby!
      if (distToPlayer > 14) {
        const clear = this.findClearSpotNear(
          playerPos.x,
          this.position.y,
          playerPos.z,
          colliders,
          [desired.x - playerPos.x, desired.z - playerPos.z]
        );
        this.position.copy(clear);
        this.triggerMagicAppearBurst();
      } else if (distToDesired > 0.75 && distToPlayer < 7.5) {
        const speed = distToDesired > 3.2 ? 3.8 : 2.55;
        const totalStep = Math.min(distToDesired, speed * dt);
        const nx = (desired.x - this.position.x) / distToDesired;
        const nz = (desired.z - this.position.z) / distToDesired;

        // Substepped per-axis collision sliding + obstacle steering (same physics engine as the player!)
        const substeps = Math.max(1, Math.ceil(totalStep / 0.08));
        const subStep = totalStep / substeps;
        let movedDist = 0;

        for (let s = 0; s < substeps; s++) {
          const curY = this.position.y;
          const tryMove = (dx: number, dz: number): boolean => {
            const nextX = this.position.x + dx;
            const nextZ = this.position.z + dz;
            // Keep polite distance from player's boots so Murph doesn't clip through the camera
            const nextPlayerDist = Math.hypot(nextX - playerPos.x, nextZ - playerPos.z);
            const curPlayerDist = Math.hypot(this.position.x - playerPos.x, this.position.z - playerPos.z);
            if (nextPlayerDist < 0.65 && nextPlayerDist < curPlayerDist) return false;

            this.moveProbeScratch.set(nextX, curY, nextZ);
            const probePos = this.moveProbeScratch;
            const targetY = sampleFloorHeight ? sampleFloorHeight(probePos, curY) : curY;
            if (Math.abs(targetY - curY) > 0.65) return false;
            if (this.isBlocked(nextX, targetY, nextZ, colliders)) return false;

            this.position.set(nextX, targetY, nextZ);
            return true;
          };

          let stepped = false;
          if (Math.abs(nx) > 1e-4 && tryMove(nx * subStep, 0)) {
            stepped = true;
            movedDist += Math.abs(nx * subStep);
          }
          if (Math.abs(nz) > 1e-4 && tryMove(0, nz * subStep)) {
            stepped = true;
            movedDist += Math.abs(nz * subStep);
          }

          // If blocked head-on by a fence, house wall, or furniture, gently steer left/right around the obstacle!
          if (!stepped) {
            const leftX = -nz * subStep;
            const leftZ = nx * subStep;
            if (tryMove(leftX, leftZ) || tryMove(-leftX, -leftZ)) {
              movedDist += subStep * 0.85;
            }
          }
        }

        if (movedDist > 0.002) {
          this.facePointXZ(desired.x, desired.z, Math.min(1, dt * 8));
          moveAmount = Math.min(1, (movedDist / Math.max(dt, 0.001)) / 2.8);
          this.trotPhase += dt * (8 + speed * 2.2);
        } else {
          this.facePointXZ(playerPos.x, playerPos.z, Math.min(1, dt * 5));
        }
      } else {
        // Wait happily & look back at the Grinch with curious head tilts & wagging tail!
        this.facePointXZ(playerPos.x, playerPos.z, Math.min(1, dt * 5));
        this.yipCooldown -= dt;
        if (this.yipCooldown <= 0 && distToPlayer > 4.2 && distToPlayer < 10) {
          this.yipCooldown = 8 + Math.random() * 5;
          onHappyChirp?.();
        }
      }

      // Gently nudge Murph out if he ever ended up overlapping a solid collider (e.g., right after a cutscene)
      if (this.isBlocked(this.position.x, this.position.y, this.position.z, colliders)) {
        const escaped = this.findClearSpotNear(this.position.x, this.position.y, this.position.z, colliders);
        this.position.copy(escaped);
      }
    }

    // Pet reaction timer
    if (this.petReactTimer > 0) {
      this.petReactTimer -= dt;
      if (this.petReactTimer <= 0 && !this.nuzzleActive) {
        this.setMood('curious');
      }
    }

    // Articulated cute fox animations (skipped when bedside loop already drove pose!)
    if (!this.bedsideActive || this.nuzzleActive) {
      const excited = this.nuzzleActive || this.petReactTimer > 0 || this.mood === 'happy';
      const wagSpeed = excited ? 14 : 6.2;
      const wagAmp = excited ? 0.58 : 0.28;
      this.tailPivot.rotation.y = Math.sin(this.age * wagSpeed) * wagAmp;
      this.tailPivot.rotation.x = excited ? 0.22 + Math.sin(this.age * 7) * 0.08 : Math.sin(this.age * 2.6) * 0.06;

      // Bouncy 4-leg trot stride
      const stride = Math.sin(this.trotPhase) * 0.62 * moveAmount;
      this.legFL.rotation.x = stride;
      this.legBR.rotation.x = stride;
      this.legFR.rotation.x = -stride;
      this.legBL.rotation.x = -stride;

      const petHop = this.petReactTimer > 1.5 ? Math.abs(Math.sin((this.petReactTimer - 1.5) * 10)) * 0.14 : 0;
      const trotBounce = Math.abs(Math.sin(this.trotPhase)) * 0.065 * moveAmount;
      this.bodyPivot.position.y = 0.25 + trotBounce + petHop + Math.sin(this.age * 3.1) * 0.01;

      // Expressive head tilt & affectionate nuzzle rub!
      if (this.nuzzleActive) {
        this.headPivot.rotation.z = Math.sin(this.age * 4.5) * 0.22;
        this.headPivot.rotation.x = -0.18 + Math.sin(this.age * 3.2) * 0.08;
        this.earLeftPivot.rotation.x = -0.25;
        this.earRightPivot.rotation.x = -0.25;
      } else {
        this.headPivot.rotation.z = Math.sin(this.age * 1.4) * (moveAmount > 0.1 ? 0.04 : 0.15);
        this.headPivot.rotation.x = -0.06 + Math.sin(this.age * 2.2) * 0.04;
        const earTwitch = Math.sin(this.age * 3.7) > 0.94 ? 0.22 : 0;
        this.earLeftPivot.rotation.x = 0.08 + earTwitch;
        this.earRightPivot.rotation.x = 0.08 + (Math.sin(this.age * 4.3 + 1.2) > 0.95 ? 0.2 : 0);
      }

      // Soft warm glow pulse
      this.warmLight.intensity = (excited ? 2.8 : 2.0) + Math.sin(this.age * 3.2) * 0.28;
      (this.glowHalo.material as THREE.SpriteMaterial).opacity = (excited ? 0.68 : 0.48) + Math.sin(this.age * 2.8) * 0.08;
    }

    // Expanding magical appear ring
    if (this.magicRingAge < 1.35) {
      this.magicRingAge += dt;
      const t = Math.min(1, this.magicRingAge / 1.35);
      this.magicRing.scale.setScalar(1 + t * 3.6);
      (this.magicRing.material as THREE.MeshBasicMaterial).opacity = (1 - t) * 0.78;
    } else {
      (this.magicRing.material as THREE.MeshBasicMaterial).opacity = 0;
    }

    // Ambient golden star sparkles trailing gently off Murph!
    for (let i = 0; i < this.sparkles.length; i++) {
      const p = this.sparkles[i];
      p.age += dt;
      if (p.age >= p.life) {
        p.age = 0;
        const ang = Math.random() * Math.PI * 2;
        const rad = 0.12 + Math.random() * 0.34;
        p.x = this.position.x + Math.cos(ang) * rad;
        p.y = this.position.y + 0.12 + Math.random() * 0.32;
        p.z = this.position.z + Math.sin(ang) * rad;
        p.vx = (Math.random() - 0.5) * 0.15;
        p.vy = 0.32 + Math.random() * 0.38;
        p.vz = (Math.random() - 0.5) * 0.15;
        p.life = 1.0 + Math.random() * 0.8;
        p.scale = 0.75 + Math.random() * 0.55;
      }
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.z += p.vz * dt;
      const t = p.age / p.life;
      this.dummy.position.set(p.x, p.y, p.z);
      this.dummy.rotation.set(this.age * 2 + i, this.age * 3, 0);
      this.dummy.scale.setScalar(Math.max(0.001, p.scale * Math.sin(t * Math.PI)));
      this.dummy.updateMatrix();
      this.sparkleMesh.setMatrixAt(i, this.dummy.matrix);
    }
    this.sparkleMesh.instanceMatrix.needsUpdate = true;

    // Floating heart particles when petted / nuzzling
    for (const h of this.heartSprites) {
      if (h.age >= h.life) {
        h.sprite.visible = false;
        continue;
      }
      h.age += dt;
      if (h.age < 0) {
        h.sprite.visible = false;
        continue;
      }
      h.sprite.visible = true;
      h.sprite.position.addScaledVector(h.vel, dt);
      h.sprite.position.x += Math.sin(this.age * 4 + h.life * 5) * 0.004;
      const t = Math.min(1, h.age / h.life);
      (h.sprite.material as THREE.SpriteMaterial).opacity = Math.sin(t * Math.PI) * 0.95;
      const sc = 0.16 + Math.sin(t * Math.PI) * 0.14;
      h.sprite.scale.set(sc, sc, 1);
    }
  }
}

