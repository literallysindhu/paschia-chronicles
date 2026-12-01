import * as THREE from 'three';
import { SolidRegistry } from '../game/Collision';
import { getKitchenTexture } from '../assets/manifest';
import { getKitchenAnchors, KitchenAnchors } from '../data/kitchenConfig';
import { Vec2 } from '../data/townLayout';
import { createStoryMug } from './Mug';
import { createSindhuPaleFaceTexture, getGlowHaloTexture } from '../game/Textures';

interface Particle {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  age: number;
  life: number;
  scale: number;
}

export class Kitchen {
  readonly group = new THREE.Group();
  readonly anchors: KitchenAnchors;
  readonly mugLeft: THREE.Group;
  readonly mugRight: THREE.Group;
  readonly noteMesh: THREE.Mesh;

  // Capped to strictly 2 PointLights for the entire kitchen: fireLight + dual-purpose accentLight
  private readonly fireLight: THREE.PointLight;
  private readonly accentLight: THREE.PointLight;
  private accentMode: 'idle' | 'collapse-cool' | 'mug-warm' = 'idle';

  private readonly fireFlames: THREE.Mesh[] = [];
  private readonly candleFlames: THREE.Mesh[] = [];
  private readonly emberMat: THREE.MeshStandardMaterial;
  private readonly ashMat: THREE.MeshStandardMaterial;
  private readonly frostedWindowMat: THREE.MeshStandardMaterial;
  private readonly lanternGlassMat: THREE.MeshStandardMaterial;
  private readonly glowSprites: Array<{ sprite: THREE.Sprite; baseOpacity: number }> = [];
  private readonly cocoaSpill: THREE.Mesh;
  private readonly collapsedSindhu: THREE.Group;
  private readonly collapseFadeMats: THREE.MeshStandardMaterial[] = [];

  // Cheap instanced particle systems: sparks, pot steam, mug steam, golden dissolve motes
  private readonly sparkMesh: THREE.InstancedMesh;
  private readonly sparks: Particle[] = [];
  private readonly steamMesh: THREE.InstancedMesh;
  private readonly steams: Particle[] = [];
  private readonly mugSteamMesh: THREE.InstancedMesh;
  private readonly mugSteams: Particle[] = [];
  private readonly dissolveMesh: THREE.InstancedMesh;
  private readonly dissolveParticles: Particle[] = [];
  private readonly dummy = new THREE.Object3D();

  private warmth = 1;
  private elapsed = 0;
  private dissolving = false;
  private dissolveAge = 0;
  private spillOpacity = 0;

  constructor(scene: THREE.Scene, solids: SolidRegistry, cottagePos: Vec2) {
    this.anchors = getKitchenAnchors(cottagePos);
    const cx = cottagePos[0];
    const cz = cottagePos[1] - 0.6;
    this.group.position.set(cx, 0, cz);
    scene.add(this.group);

    // Shared manifest materials (nearest-filtered placeholders)
    const plankMat = new THREE.MeshStandardMaterial({
      map: getKitchenTexture('kitchen-planks'),
      roughness: 0.85
    });
    const plasterMat = new THREE.MeshStandardMaterial({
      map: getKitchenTexture('kitchen-plaster'),
      roughness: 0.9
    });
    const wainscotMat = new THREE.MeshStandardMaterial({
      map: getKitchenTexture('kitchen-wainscot'),
      roughness: 0.78
    });
    const stoneMat = new THREE.MeshStandardMaterial({
      map: getKitchenTexture('kitchen-stone'),
      roughness: 0.92
    });
    const copperMat = new THREE.MeshStandardMaterial({
      map: getKitchenTexture('kitchen-copper'),
      roughness: 0.3,
      metalness: 0.78
    });
    const darkWoodMat = new THREE.MeshStandardMaterial({ color: 0x4c2f1e, roughness: 0.82 });
    const warmWoodMat = new THREE.MeshStandardMaterial({ color: 0x764c30, roughness: 0.78 });
    const ironMat = new THREE.MeshStandardMaterial({ color: 0x22272f, roughness: 0.45, metalness: 0.75 });
    const counterTopMat = new THREE.MeshStandardMaterial({ color: 0xcab08d, roughness: 0.72 });

    this.emberMat = new THREE.MeshStandardMaterial({
      color: 0xff7b29,
      emissive: 0xff5a18,
      emissiveIntensity: 1.75,
      roughness: 0.65
    });
    this.ashMat = new THREE.MeshStandardMaterial({ color: 0x51565e, roughness: 0.96 });
    this.frostedWindowMat = new THREE.MeshStandardMaterial({
      map: getKitchenTexture('kitchen-frost-window'),
      emissive: 0xffd280,
      emissiveMap: getKitchenTexture('kitchen-frost-window'),
      emissiveIntensity: 0.58,
      roughness: 0.35
    });
    this.lanternGlassMat = new THREE.MeshStandardMaterial({
      color: 0xffe48e,
      emissive: 0xffc652,
      emissiveIntensity: 1.45,
      roughness: 0.2
    });

    const addLocalBox = (
      p: [number, number, number],
      s: [number, number, number],
      mat: THREE.Material,
      solid = false,
      rotY = 0
    ) => {
      const m = new THREE.Mesh(new THREE.BoxGeometry(s[0], s[1], s[2]), mat);
      m.position.set(...p);
      m.rotation.y = rotY;
      m.receiveShadow = true;
      this.group.add(m);
      if (solid) {
        solids.addBox(new THREE.Vector3(cx + p[0], p[1], cz + p[2]), new THREE.Vector3(...s), rotY);
      }
      return m;
    };

    const addHalo = (x: number, y: number, z: number, size: number, opacity: number) => {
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
      this.group.add(sprite);
      this.glowSprites.push({ sprite, baseOpacity: opacity });
      return sprite;
    };

    // =========================================================================
    // 1. FLOOR, WAINSCOT + PLASTER WALLS, OPEN ARCHWAY & CEILING BEAMS
    // =========================================================================
    // Worn wooden plank kitchen floor (4.8m x 5.8m)
    addLocalBox([4.85, 0.085, 0.3], [4.85, 0.03, 5.85], plankMat);

    // Lower wood panelling + upper cream plaster along east & north kitchen walls (north wall stops cleanly under loft floor at y = 3.18)
    addLocalBox([7.24, 0.62, 0.3], [0.06, 1.24, 5.8], wainscotMat);
    addLocalBox([7.25, 2.9, 0.3], [0.05, 3.35, 5.8], plasterMat);
    addLocalBox([4.85, 0.62, 3.22], [4.8, 1.24, 0.08], wainscotMat, true);
    addLocalBox([4.85, 2.22, 3.23], [4.8, 1.92, 0.06], plasterMat);
    // Chair rail molding & grounded baseboards along east & north walls
    addLocalBox([7.2, 1.25, 0.3], [0.09, 0.07, 5.8], darkWoodMat);
    addLocalBox([4.85, 1.25, 3.18], [4.8, 0.07, 0.09], darkWoodMat);
    addLocalBox([7.21, 0.14, 0.3], [0.07, 0.12, 5.8], darkWoodMat);
    addLocalBox([4.85, 0.14, 3.19], [4.8, 0.12, 0.07], darkWoodMat);

    // Open wooden archway + half-wall stubs at x = 2.45 (wide 3.4m opening z: -1.5..+1.9!)
    addLocalBox([2.45, 0.62, -2.08], [0.22, 1.24, 1.05], wainscotMat, true);
    addLocalBox([2.45, 1.26, -2.08], [0.3, 0.08, 1.12], darkWoodMat);
    addLocalBox([2.45, 0.62, 2.58], [0.22, 1.24, 1.25], wainscotMat, true);
    addLocalBox([2.45, 1.26, 2.58], [0.3, 0.08, 1.32], darkWoodMat);
    // Tall timber arch posts + overhead lintel beam + corner knee braces (stops cleanly at loft height y = 3.2)
    addLocalBox([2.45, 1.65, -1.56], [0.22, 3.2, 0.22], darkWoodMat, true);
    addLocalBox([2.45, 1.65, 1.96], [0.22, 3.2, 0.22], darkWoodMat, true);
    addLocalBox([2.45, 3.16, 0.2], [0.26, 0.26, 3.75], darkWoodMat);
    for (const bz of [-1.25, 1.65]) {
      const brace = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.65, 0.16), darkWoodMat);
      brace.position.set(2.45, 2.86, bz);
      brace.rotation.x = bz < 0 ? 0.75 : -0.75;
      this.group.add(brace);
    }

    // Exposed wooden ceiling beams across kitchen + garlands + dried orange slices + hanging lanterns
    const pineMat = new THREE.MeshStandardMaterial({ color: 0x225d3b, roughness: 0.88 });
    const orangeMat = new THREE.MeshStandardMaterial({ color: 0xd97a2b, roughness: 0.6 });
    for (const bx of [3.55, 5.1, 6.45]) {
      addLocalBox([bx, 5.95, 0.3], [0.22, 0.28, 5.8], darkWoodMat);
    }
    // Pine garland + dried oranges draped along the open archway lintel
    for (let i = 0; i <= 12; i++) {
      const t = i / 12;
      const gz = THREE.MathUtils.lerp(-1.45, 1.85, t);
      const gy = 3.0 - Math.sin(t * Math.PI) * 0.16;
      const tuft = new THREE.Mesh(new THREE.SphereGeometry(0.14, 8, 6), pineMat);
      tuft.position.set(2.38, gy, gz);
      tuft.scale.set(0.8, 0.85, 1.2);
      this.group.add(tuft);
      if (i % 3 === 1) {
        const orange = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.065, 0.025, 10), orangeMat);
        orange.rotation.z = Math.PI / 2;
        orange.position.set(2.32, gy - 0.13, gz);
        this.group.add(orange);
      }
    }
    // Two small decorative hanging lanterns under kitchen ceiling beams (emissive + halo, no extra PointLights)
    for (const [lx, lz] of [[3.55, -0.35], [5.1, 0.65]] as [number, number][]) {
      addLocalBox([lx, 4.95, lz], [0.03, 2.0, 0.03], ironMat);
      const cap = new THREE.Mesh(new THREE.ConeGeometry(0.14, 0.12, 8), ironMat);
      cap.position.set(lx, 3.96, lz);
      this.group.add(cap);
      const bulb = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.08, 0.2, 8), this.lanternGlassMat);
      bulb.position.set(lx, 3.82, lz);
      this.group.add(bulb);
      addHalo(lx, 3.82, lz, 1.5, 0.52);
    }

    // =========================================================================
    // 2. STONE FIREPLACE (FOCAL POINT ON NORTH WALL [4.6, 0, 2.78])
    // =========================================================================
    const fx = 4.6;
    const fz = 2.78;
    // Stone hearth slab, jambs, lintel & chimney breast terminating cleanly under the loft floor (y = 3.18)
    addLocalBox([fx, 0.14, fz - 0.18], [2.25, 0.14, 1.1], stoneMat);
    addLocalBox([fx, 1.1, fz + 0.12], [1.95, 2.0, 0.68], stoneMat, true);
    addLocalBox([fx, 2.62, fz + 0.16], [1.45, 1.12, 0.56], stoneMat);
    // Dark firebox recess
    addLocalBox([fx, 0.62, fz - 0.18], [1.12, 0.88, 0.28], new THREE.MeshStandardMaterial({ color: 0x161414, roughness: 0.95 }));
    // Ash bed & glowing embers + firewood logs
    addLocalBox([fx, 0.22, fz - 0.22], [0.96, 0.08, 0.34], this.ashMat);
    const emberBed = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.1, 0.26), this.emberMat);
    emberBed.position.set(fx, 0.27, fz - 0.22);
    this.group.add(emberBed);
    for (let i = -1; i <= 1; i++) {
      const log = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.085, 0.68, 8), darkWoodMat);
      log.rotation.z = Math.PI / 2 + i * 0.18;
      log.rotation.y = i * 0.25;
      log.position.set(fx + i * 0.1, 0.34, fz - 0.22);
      this.group.add(log);
    }

    // Animated layered fire flames
    const flameColors = [0xff7722, 0xffae33, 0xffe478, 0xff9228];
    flameColors.forEach((col, i) => {
      const f = new THREE.Mesh(
        new THREE.ConeGeometry(0.18 - i * 0.025, 0.56 - i * 0.06, 8),
        new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: 0.88 })
      );
      f.position.set(fx + (i - 1.5) * 0.11, 0.54 + (i % 2) * 0.06, fz - 0.22 + (i % 2 ? 0.04 : -0.04));
      this.group.add(f);
      this.fireFlames.push(f);
    });
    addHalo(fx, 0.65, fz - 0.36, 1.9, 0.38);

    // Iron hearth arm & hanging black kettle over the fire
    addLocalBox([fx + 0.32, 0.88, fz - 0.22], [0.6, 0.04, 0.04], ironMat);
    addLocalBox([fx + 0.04, 0.78, fz - 0.22], [0.03, 0.22, 0.03], ironMat);
    const kettle = new THREE.Mesh(new THREE.SphereGeometry(0.18, 12, 10), ironMat);
    kettle.position.set(fx + 0.04, 0.62, fz - 0.22);
    kettle.scale.set(1, 0.82, 1);
    this.group.add(kettle);

    // Heavy wooden mantel & mantel decor (stockings, garland, candles, framed picture, mantel clock)
    addLocalBox([fx, 1.98, fz - 0.18], [2.22, 0.14, 0.44], darkWoodMat);
    // Small pine garland on mantel
    for (let i = -4; i <= 4; i++) {
      const tuft = new THREE.Mesh(new THREE.SphereGeometry(0.095, 7, 6), pineMat);
      tuft.position.set(fx + i * 0.22, 2.02, fz - 0.36);
      this.group.add(tuft);
    }
    // 3 hanging knit stockings
    const stockingColors = [0xb82e2e, 0x266b43, 0xc94238];
    stockingColors.forEach((col, i) => {
      const sx = fx - 0.55 + i * 0.55;
      addLocalBox([sx, 1.72, fz - 0.38], [0.15, 0.32, 0.06], new THREE.MeshStandardMaterial({ color: col, roughness: 0.85 }));
      addLocalBox([sx, 1.88, fz - 0.38], [0.17, 0.07, 0.07], new THREE.MeshStandardMaterial({ color: 0xf4eee0 }));
    });
    // Framed winter painting on mantel
    addLocalBox([fx - 0.52, 2.34, fz - 0.2], [0.46, 0.42, 0.05], darkWoodMat);
    const pic = new THREE.Mesh(
      new THREE.PlaneGeometry(0.36, 0.32),
      new THREE.MeshStandardMaterial({ map: getKitchenTexture('kitchen-painting'), roughness: 0.6 })
    );
    pic.position.set(fx - 0.52, 2.34, fz - 0.23);
    pic.rotation.y = Math.PI;
    this.group.add(pic);
    // Cozy mantel clock
    addLocalBox([fx + 0.08, 2.24, fz - 0.22], [0.28, 0.34, 0.16], darkWoodMat);
    const clockFace = new THREE.Mesh(
      new THREE.PlaneGeometry(0.2, 0.2),
      new THREE.MeshStandardMaterial({ map: getKitchenTexture('kitchen-clock'), roughness: 0.5 })
    );
    clockFace.position.set(fx + 0.08, 2.25, fz - 0.31);
    clockFace.rotation.y = Math.PI;
    this.group.add(clockFace);
    // Flickering mantel wax candles
    const waxMat = new THREE.MeshStandardMaterial({ color: 0xf7ecd2, roughness: 0.6 });
    const addCandle = (x: number, y: number, z: number, height: number) => {
      const body = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.04, height, 8), waxMat);
      body.position.set(x, y + height / 2, z);
      this.group.add(body);
      const flame = new THREE.Mesh(
        new THREE.ConeGeometry(0.024, 0.07, 6),
        new THREE.MeshBasicMaterial({ color: 0xffe06e })
      );
      flame.position.set(x, y + height + 0.04, z);
      this.group.add(flame);
      this.candleFlames.push(flame);
    };
    addCandle(fx + 0.62, 2.05, fz - 0.22, 0.24);
    addCandle(fx + 0.76, 2.05, fz - 0.2, 0.16);
    addCandle(fx - 0.86, 2.05, fz - 0.2, 0.19);

    // Woven hearth rug in front of fireplace (collapse zone sits cleanly over this rug!)
    addLocalBox([fx, 0.104, fz - 1.38], [2.15, 0.015, 1.35], new THREE.MeshStandardMaterial({ map: getKitchenTexture('kitchen-rug'), roughness: 0.92 }));

    // Log basket & iron poker set beside the fireplace
    const basketMat = new THREE.MeshStandardMaterial({ color: 0x7b5634, roughness: 0.9 });
    const logBasket = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.26, 0.4, 10), basketMat);
    logBasket.position.set(fx - 1.32, 0.28, fz - 0.25);
    this.group.add(logBasket);
    for (let i = 0; i < 4; i++) {
      const log = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.06, 0.44, 6), darkWoodMat);
      log.position.set(fx - 1.32 + (i - 1.5) * 0.08, 0.46, fz - 0.25 + (i % 2 ? 0.06 : -0.06));
      log.rotation.z = (i - 1.5) * 0.15;
      this.group.add(log);
    }
    // Wrought-iron poker set stand
    const pokerBase = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.14, 0.04, 10), ironMat);
    pokerBase.position.set(fx + 1.22, 0.11, fz - 0.28);
    this.group.add(pokerBase);
    for (let i = -1; i <= 1; i++) {
      addLocalBox([fx + 1.22 + i * 0.04, 0.44, fz - 0.28], [0.022, 0.64, 0.022], ironMat);
    }

    // Cozy cat bed / woolly blanket curled near the fireplace hearth
    const blanket = new THREE.Mesh(
      new THREE.TorusGeometry(0.34, 0.12, 8, 16),
      new THREE.MeshStandardMaterial({ color: 0xc97b52, roughness: 0.95 })
    );
    blanket.rotation.x = Math.PI / 2;
    blanket.position.set(fx - 1.45, 0.18, fz - 1.08);
    this.group.add(blanket);
    const cushion = new THREE.Mesh(
      new THREE.CylinderGeometry(0.28, 0.3, 0.09, 12),
      new THREE.MeshStandardMaterial({ color: 0xefe3cb, roughness: 0.95 })
    );
    cushion.position.set(fx - 1.45, 0.15, fz - 1.08);
    this.group.add(cushion);

    // =========================================================================
    // 3. COUNTER RUN, SINK, FROSTED WINDOW & HOT CHOCOLATE SETUP (EAST WALL)
    // =========================================================================
    const counterX = 6.65;
    addLocalBox([counterX, 0.49, 0.0], [0.95, 0.92, 4.35], warmWoodMat, true);
    addLocalBox([counterX - 0.02, 0.965, 0.0], [1.02, 0.07, 4.44], counterTopMat);
    // Cabinet drawer fronts
    for (let z = -1.6; z <= 1.6; z += 0.8) {
      addLocalBox([counterX - 0.48, 0.5, z], [0.03, 0.68, 0.66], darkWoodMat);
    }

    // Recessed porcelain sink + brass faucet + frosted snowy kitchen window above it
    const sinkZ = 0.85;
    addLocalBox([counterX - 0.04, 0.985, sinkZ], [0.56, 0.06, 0.72], new THREE.MeshStandardMaterial({ color: 0xe6e1d6, roughness: 0.35 }));
    addLocalBox([counterX - 0.04, 1.005, sinkZ], [0.44, 0.04, 0.58], new THREE.MeshStandardMaterial({ color: 0x738594, roughness: 0.25 }));
    const brassMat = new THREE.MeshStandardMaterial({ color: 0xd8b158, roughness: 0.28, metalness: 0.82 });
    addLocalBox([counterX + 0.24, 1.15, sinkZ], [0.05, 0.3, 0.05], brassMat);
    addLocalBox([counterX + 0.13, 1.28, sinkZ], [0.24, 0.04, 0.04], brassMat);

    // Frosted kitchen window above the sink showing snow outside
    addLocalBox([7.18, 2.05, sinkZ], [0.1, 1.28, 1.45], darkWoodMat);
    const frostPane = new THREE.Mesh(new THREE.PlaneGeometry(1.26, 1.08), this.frostedWindowMat);
    frostPane.position.set(7.12, 2.05, sinkZ);
    frostPane.rotation.y = -Math.PI / 2;
    this.group.add(frostPane);
    addLocalBox([7.1, 2.05, sinkZ], [0.04, 1.12, 0.05], darkWoodMat);
    addLocalBox([7.1, 2.05, sinkZ], [0.04, 0.05, 1.28], darkWoodMat);
    addLocalBox([7.12, 1.42, sinkZ], [0.18, 0.08, 1.56], warmWoodMat);

    // Hot chocolate setup on counter: small burner + copper saucepan (steaming!) + spoon + milk jug + cocoa jar + marshmallows + chopping board + cocoa dust
    const stoveZ = -1.25;
    addLocalBox([counterX - 0.05, 1.02, stoveZ], [0.55, 0.05, 0.58], ironMat);
    const pot = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.16, 0.19, 14), copperMat);
    pot.position.set(counterX - 0.05, 1.14, stoveZ);
    this.group.add(pot);
    addLocalBox([counterX - 0.28, 1.19, stoveZ], [0.22, 0.03, 0.04], ironMat); // saucepan handle
    const potCocoa = new THREE.Mesh(
      new THREE.CircleGeometry(0.165, 14),
      new THREE.MeshStandardMaterial({ color: 0x452214, roughness: 0.2 })
    );
    potCocoa.rotation.x = -Math.PI / 2;
    potCocoa.position.set(counterX - 0.05, 1.23, stoveZ);
    this.group.add(potCocoa);

    // Chopping board, wooden spoon, sprinkle of cocoa dust
    addLocalBox([counterX - 0.05, 1.015, -0.78], [0.36, 0.03, 0.44], warmWoodMat);
    addLocalBox([counterX - 0.12, 1.045, -0.94], [0.04, 0.02, 0.28], new THREE.MeshStandardMaterial({ color: 0xb68a58 }));
    const cocoaDust = new THREE.Mesh(
      new THREE.CircleGeometry(0.11, 10),
      new THREE.MeshBasicMaterial({ color: 0x4d2a19, transparent: true, opacity: 0.65 })
    );
    cocoaDust.rotation.x = -Math.PI / 2;
    cocoaDust.position.set(counterX - 0.02, 1.034, -0.74);
    this.group.add(cocoaDust);

    // Milk jug, cocoa jar & bowl of marshmallows
    const milkJug = new THREE.Mesh(
      new THREE.CylinderGeometry(0.065, 0.095, 0.24, 12),
      new THREE.MeshStandardMaterial({ color: 0xf4efe4, roughness: 0.3 })
    );
    milkJug.position.set(counterX + 0.18, 1.12, -0.78);
    this.group.add(milkJug);

    const cocoaJar = new THREE.Mesh(
      new THREE.CylinderGeometry(0.075, 0.075, 0.2, 12),
      new THREE.MeshStandardMaterial({ map: getKitchenTexture('kitchen-cocoa-jar'), roughness: 0.45 })
    );
    cocoaJar.position.set(counterX + 0.22, 1.1, -0.5);
    this.group.add(cocoaJar);

    const marshBowl = new THREE.Mesh(
      new THREE.CylinderGeometry(0.12, 0.08, 0.09, 12),
      new THREE.MeshStandardMaterial({ color: 0x3b6e8c, roughness: 0.35 })
    );
    marshBowl.position.set(counterX + 0.18, 1.045, -0.2);
    this.group.add(marshBowl);
    const marshTop = new THREE.Mesh(
      new THREE.SphereGeometry(0.095, 10, 8),
      new THREE.MeshStandardMaterial({ color: 0xfff8ee, roughness: 0.85 })
    );
    marshTop.position.set(counterX + 0.18, 1.09, -0.2);
    marshTop.scale.set(1, 0.45, 1);
    this.group.add(marshTop);

    // Bread loaf under linen cloth & small basket of winter fruit
    const bread = new THREE.Mesh(
      new THREE.SphereGeometry(0.18, 12, 10),
      new THREE.MeshStandardMaterial({ map: getKitchenTexture('kitchen-bread'), roughness: 0.85 })
    );
    bread.position.set(counterX - 0.04, 1.08, 1.62);
    bread.scale.set(0.85, 0.55, 1.35);
    this.group.add(bread);
    addLocalBox([counterX - 0.04, 1.13, 1.54], [0.32, 0.03, 0.28], new THREE.MeshStandardMaterial({ map: getKitchenTexture('kitchen-cloth'), roughness: 0.9 }));

    const fruitBasket = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.15, 0.12, 12), basketMat);
    fruitBasket.position.set(counterX + 0.08, 1.06, -1.82);
    this.group.add(fruitBasket);
    const fruitColors = [0xc92f2f, 0xe88625, 0xc92f2f, 0xd8a832];
    fruitColors.forEach((fc, i) => {
      const f = new THREE.Mesh(new THREE.SphereGeometry(0.065, 8, 6), new THREE.MeshStandardMaterial({ color: fc, roughness: 0.45 }));
      f.position.set(counterX + 0.08 + Math.cos(i * 1.6) * 0.08, 1.13, -1.82 + Math.sin(i * 1.6) * 0.08);
      this.group.add(f);
    });

    // Open wall shelves with timber corbel brackets & INSTANCED jars, tins, mugs, plates & bowls!
    for (const sy of [1.85, 2.42]) {
      addLocalBox([7.02, sy, -0.95], [0.34, 0.06, 1.95], warmWoodMat);
      for (const bz of [-1.72, -0.95, -0.18]) {
        addLocalBox([7.1, sy - 0.12, bz], [0.22, 0.18, 0.05], darkWoodMat);
      }
    }
    const instJars = new THREE.InstancedMesh(
      new THREE.CylinderGeometry(0.06, 0.065, 0.18, 10),
      new THREE.MeshStandardMaterial({ color: 0xcfa97e, roughness: 0.4 }),
      8
    );
    for (let i = 0; i < 8; i++) {
      this.dummy.position.set(7.0, i < 4 ? 1.97 : 2.54, -1.72 + (i % 4) * 0.24);
      this.dummy.rotation.set(0, 0, 0);
      this.dummy.scale.set(1, 0.85 + (i % 3) * 0.16, 1);
      this.dummy.updateMatrix();
      instJars.setMatrixAt(i, this.dummy.matrix);
    }
    this.group.add(instJars);

    const instPlates = new THREE.InstancedMesh(
      new THREE.CylinderGeometry(0.14, 0.12, 0.03, 12),
      new THREE.MeshStandardMaterial({ color: 0xf2ebd9, roughness: 0.35 }),
      8
    );
    for (let i = 0; i < 8; i++) {
      this.dummy.position.set(7.0, 1.9 + (i % 4) * 0.035 + (i >= 4 ? 0.57 : 0), -0.42 + (i >= 4 ? 0.32 : 0));
      this.dummy.rotation.set(0, 0, 0);
      this.dummy.scale.setScalar(1);
      this.dummy.updateMatrix();
      instPlates.setMatrixAt(i, this.dummy.matrix);
    }
    this.group.add(instPlates);

    const instMugs = new THREE.InstancedMesh(
      new THREE.CylinderGeometry(0.06, 0.055, 0.12, 10),
      new THREE.MeshStandardMaterial({ color: 0xb84238, roughness: 0.35 }),
      5
    );
    for (let i = 0; i < 5; i++) {
      this.dummy.position.set(6.98, 2.51, -0.78 + i * 0.17);
      this.dummy.rotation.set(0, 0, 0);
      this.dummy.scale.setScalar(1);
      this.dummy.updateMatrix();
      instMugs.setMatrixAt(i, this.dummy.matrix);
    }
    this.group.add(instMugs);

    // Overhead copper pot rack anchored cleanly to ceiling beam + S-hooks + hanging pots/pans
    addLocalBox([6.25, 3.18, -0.25], [0.55, 0.06, 1.65], ironMat);
    for (const pz of [-0.85, 0.35]) {
      addLocalBox([6.25, 4.565, pz], [0.03, 2.77, 0.03], ironMat);
    }
    for (let i = 0; i < 3; i++) {
      const panZ = -0.78 + i * 0.52;
      addLocalBox([6.25, 3.1, panZ], [0.02, 0.16, 0.02], ironMat); // Iron S-hook connecting pan to rack
      const pan = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.14, 0.12, 12), copperMat);
      pan.position.set(6.25, 2.96, panZ);
      this.group.add(pan);
    }

    // Hanging dried herb bundles suspended by twine cords from ceiling beam (y = 5.95)
    const herbMat = new THREE.MeshStandardMaterial({ map: getKitchenTexture('kitchen-herbs'), roughness: 0.92 });
    const twineMat = new THREE.MeshStandardMaterial({ color: 0x9c8262, roughness: 0.9 });
    for (let i = 0; i < 4; i++) {
      const hz = -1.2 + i * 0.55;
      addLocalBox([5.1, 5.42, hz], [0.014, 1.06, 0.014], twineMat);
      const herb = new THREE.Mesh(new THREE.ConeGeometry(0.11, 0.42, 7), herbMat);
      herb.position.set(5.1, 4.72, hz);
      this.group.add(herb);
    }

    // Apron on wall hook & striped kitchen towel on rail
    addLocalBox([7.16, 1.48, 1.98], [0.04, 0.68, 0.42], new THREE.MeshStandardMaterial({ map: getKitchenTexture('kitchen-cloth'), roughness: 0.9 }));
    addLocalBox([counterX - 0.52, 0.82, 0.85], [0.04, 0.03, 0.48], brassMat);
    addLocalBox([counterX - 0.54, 0.64, 0.85], [0.03, 0.36, 0.3], new THREE.MeshStandardMaterial({ map: getKitchenTexture('kitchen-towel'), roughness: 0.9 }));

    // =========================================================================
    // 4. SMALL ROUND TABLE, TWO CHAIRS, WORN RUG, WINDOW CANDLE & DOOR BOOTS
    // =========================================================================
    const tx = this.anchors.tablePosition.x - cx;
    const tz = this.anchors.tablePosition.z - cz;
    // Worn round rug under table
    const tableRug = new THREE.Mesh(
      new THREE.CylinderGeometry(1.15, 1.15, 0.015, 18),
      new THREE.MeshStandardMaterial({ map: getKitchenTexture('kitchen-table-rug'), roughness: 0.94 })
    );
    tableRug.position.set(tx, 0.103, tz);
    this.group.add(tableRug);

    // Round wooden table (with solid collider)
    const tableTop = new THREE.Mesh(new THREE.CylinderGeometry(0.62, 0.62, 0.07, 18), warmWoodMat);
    tableTop.position.set(tx, 0.82, tz);
    this.group.add(tableTop);
    const tablePedestal = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.14, 0.72, 12), darkWoodMat);
    tablePedestal.position.set(tx, 0.44, tz);
    this.group.add(tablePedestal);
    solids.addCircle(new THREE.Vector3(cx + tx, 0.5, cz + tz), 0.64, 1.1);
    // Small flickering candle centerpiece on table
    addCandle(tx, 0.855, tz, 0.14);

    // Two wooden chairs flanking the round table (with solid colliders)
    for (const side of [-1, 1]) {
      const chX = tx + side * 0.86;
      addLocalBox([chX, 0.48, tz], [0.44, 0.06, 0.44], warmWoodMat, true);
      addLocalBox([chX + side * 0.19, 0.78, tz], [0.06, 0.58, 0.44], darkWoodMat);
      for (const lx of [-0.17, 0.17]) {
        for (const lz of [-0.17, 0.17]) {
          addLocalBox([chX + lx, 0.25, tz + lz], [0.05, 0.44, 0.05], darkWoodMat);
        }
      }
    }

    // Window candle resting cleanly on the cottage's south window sill (cottage z = -7.32 => kitchen local z = -6.72)
    addCandle(4.8, 1.42, -6.72, 0.2);

    // Winter boots tucked beside the cottage entrance door
    const bx = this.anchors.doorBootsPosition.x - cx;
    const bz = this.anchors.doorBootsPosition.z - cz;
    const bootMat = new THREE.MeshStandardMaterial({ color: 0x45291a, roughness: 0.88 });
    for (const offset of [-0.14, 0.14]) {
      const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.085, 0.34, 10), bootMat);
      shaft.position.set(bx + offset, 0.25, bz);
      this.group.add(shaft);
      addLocalBox([bx + offset, 0.13, bz + 0.07], [0.15, 0.1, 0.24], bootMat);
    }

    // =========================================================================
    // 5. STORY-CRITICAL TWO MUGS + HIDDEN FOLDED PAPER NOTE + COCOA SPILL
    // =========================================================================
    this.mugLeft = createStoryMug('ribbon-star');
    this.mugLeft.position.set(
      this.anchors.mugAnchorLeft.x - cx,
      this.anchors.mugAnchorLeft.y,
      this.anchors.mugAnchorLeft.z - cz
    );
    this.mugLeft.visible = false;
    this.group.add(this.mugLeft);

    this.mugRight = createStoryMug('plain');
    this.mugRight.position.set(
      this.anchors.mugAnchorRight.x - cx,
      this.anchors.mugAnchorRight.y,
      this.anchors.mugAnchorRight.z - cz
    );
    this.mugRight.visible = false;
    this.group.add(this.mugRight);

    // Folded paper note tucked beneath left mug — strictly hidden & non-interactable in Phase 1
    // TODO(ending-phase): Call revealEndingNote() & bind E-interaction on mugLeft to lift the mug and read "For the Grinch".
    this.noteMesh = new THREE.Mesh(
      new THREE.BoxGeometry(0.2, 0.012, 0.16),
      new THREE.MeshStandardMaterial({ map: getKitchenTexture('kitchen-note'), roughness: 0.85 })
    );
    this.noteMesh.position.set(
      this.anchors.noteAnchor.x - cx,
      this.anchors.noteAnchor.y,
      this.anchors.noteAnchor.z - cz
    );
    this.noteMesh.rotation.y = 0.24;
    this.noteMesh.visible = false;
    this.group.add(this.noteMesh);

    // Small cocoa spill on the floor beside Sindhu's collapse spot
    this.cocoaSpill = new THREE.Mesh(
      new THREE.CircleGeometry(0.34, 16),
      new THREE.MeshBasicMaterial({ color: 0x3b1f12, transparent: true, opacity: 0, depthWrite: false })
    );
    this.cocoaSpill.rotation.x = -Math.PI / 2;
    this.cocoaSpill.position.set(
      this.anchors.sindhuCollapsePosition.x - cx + 0.42,
      0.114,
      this.anchors.sindhuCollapsePosition.z - cz - 0.14
    );
    this.cocoaSpill.scale.set(1.3, 0.85, 1);
    this.cocoaSpill.visible = false;
    this.group.add(this.cocoaSpill);

    // =========================================================================
    // 5B. TRUE 3D UPTURNED COLLAPSED SINDHU (PALE & SAD FACE, ZERO BILLBOARD GLITCH!)
    // =========================================================================
    this.collapsedSindhu = new THREE.Group();
    this.collapsedSindhu.position.set(
      this.anchors.sindhuCollapsePosition.x - cx,
      0.125,
      this.anchors.sindhuCollapsePosition.z - cz
    );
    // Angled softly so her pale upturned face is clearly readable as the player enters the kitchen!
    this.collapsedSindhu.rotation.y = 0.45;
    this.collapsedSindhu.visible = false;
    this.group.add(this.collapsedSindhu);

    const makeCollapseMat = (opts: THREE.MeshStandardMaterialParameters) => {
      const m = new THREE.MeshStandardMaterial({ ...opts, transparent: true, opacity: 1 });
      this.collapseFadeMats.push(m);
      return m;
    };
    const paleSkinMat = makeCollapseMat({ color: 0xe6edf6, emissive: 0xcbd9eb, emissiveIntensity: 0.14, roughness: 0.68 });
    const paleFaceTex = createSindhuPaleFaceTexture();
    const paleFaceMat = makeCollapseMat({
      map: paleFaceTex,
      emissive: 0xffffff,
      emissiveMap: paleFaceTex,
      emissiveIntensity: 0.22,
      roughness: 0.5,
      depthWrite: false
    });
    const elfHairMat = makeCollapseMat({ color: 0x4c2e1e, roughness: 0.88 });
    const elfGreenMat = makeCollapseMat({ color: 0x246240, roughness: 0.82 });
    const elfRedMat = makeCollapseMat({ color: 0x9c2e30, roughness: 0.82 });
    const elfFurMat = makeCollapseMat({ color: 0xe6e4df, roughness: 0.92 });
    const elfScarfMat = makeCollapseMat({ color: 0xdfd8c8, roughness: 0.9 });
    const elfBootMat = makeCollapseMat({ color: 0x4a2c1c, roughness: 0.86 });
    const elfGoldMat = makeCollapseMat({ color: 0xd9b85c, roughness: 0.35, metalness: 0.68 });

    // Upturned head resting on the hearth rug (face plane gently tilted up toward approaching viewer)
    const headPivot = new THREE.Group();
    headPivot.position.set(0, 0.13, 0.36);
    this.collapsedSindhu.add(headPivot);

    const headSphere = new THREE.Mesh(new THREE.SphereGeometry(0.14, 20, 14), paleSkinMat);
    headSphere.scale.set(1.04, 0.88, 1.02);
    headPivot.add(headSphere);

    // Seamless curved transparent pale & sad face shell hugging her upturned 3D head
    const faceShell = new THREE.Mesh(
      new THREE.SphereGeometry(
        0.143,
        18,
        14,
        Math.PI * 0.5 - 0.64,
        1.28,
        Math.PI * 0.5 - 0.52,
        1.04
      ),
      paleFaceMat
    );
    faceShell.scale.set(1.04, 0.88, 1.02);
    faceShell.rotation.x = -Math.PI / 2 + 0.16;
    faceShell.rotation.z = Math.PI;
    headPivot.add(faceShell);

    const tinyNose = new THREE.Mesh(new THREE.SphereGeometry(0.015, 8, 6), paleSkinMat);
    tinyNose.position.set(0, 0.125, -0.015);
    headPivot.add(tinyNose);

    // Pointed pale elf ears
    for (const side of [-1, 1]) {
      const ear = new THREE.Mesh(new THREE.ConeGeometry(0.032, 0.11, 8), paleSkinMat);
      ear.position.set(side * 0.155, 0.02, 0.01);
      ear.rotation.z = -side * 1.35;
      headPivot.add(ear);
    }

    // Continuous full hair base wrapping the back/underneath of her upturned head + fanned curls (zero bald patches!)
    const collapseHairBase = new THREE.Mesh(
      new THREE.SphereGeometry(0.148, 18, 12, 0, Math.PI * 2, Math.PI * 0.36, Math.PI * 0.64),
      elfHairMat
    );
    collapseHairBase.scale.set(1.06, 0.92, 1.05);
    collapseHairBase.rotation.x = 0.22;
    headPivot.add(collapseHairBase);

    // Curly dark-brown hair fanned softly around her head on the rug
    for (const [hx, hy, hz, r] of [
      [-0.13, -0.02, 0.06, 0.072], [0.13, -0.02, 0.06, 0.072],
      [-0.08, -0.02, 0.13, 0.078], [0.08, -0.02, 0.13, 0.078],
      [0, -0.02, 0.15, 0.082], [-0.15, -0.04, -0.03, 0.064], [0.15, -0.04, -0.03, 0.064]
    ] as [number, number, number, number][]) {
      const curl = new THREE.Mesh(new THREE.SphereGeometry(r, 10, 8), elfHairMat);
      curl.position.set(hx, hy, hz);
      headPivot.add(curl);
    }

    // Floppy green elf hat slipped slightly back beside her head with fur brim & gold bell
    const hatGroup = new THREE.Group();
    hatGroup.position.set(0.03, 0.06, 0.17);
    hatGroup.rotation.set(1.25, 0.2, -0.25);
    const hatCone = new THREE.Mesh(new THREE.ConeGeometry(0.12, 0.34, 14), elfGreenMat);
    hatCone.position.y = 0.12;
    hatGroup.add(hatCone);
    const hatBrim = new THREE.Mesh(new THREE.TorusGeometry(0.115, 0.028, 8, 16), elfFurMat);
    hatBrim.rotation.x = Math.PI / 2;
    hatGroup.add(hatBrim);
    const hatBell = new THREE.Mesh(new THREE.SphereGeometry(0.032, 10, 8), elfGoldMat);
    hatBell.position.y = 0.3;
    hatGroup.add(hatBell);
    headPivot.add(hatGroup);

    // Cream knitted scarf coiled softly around her neck
    const scarf = new THREE.Mesh(new THREE.TorusGeometry(0.11, 0.038, 8, 16), elfScarfMat);
    scarf.position.set(0, 0.1, 0.21);
    scarf.rotation.x = 0.32;
    this.collapsedSindhu.add(scarf);

    // Upturned elf torso & flared winter tunic lying on her back on the rug
    const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.24, 0.56, 16), elfGreenMat);
    torso.rotation.x = Math.PI / 2;
    torso.scale.set(1.15, 1, 0.62);
    torso.position.set(0, 0.11, -0.05);
    this.collapsedSindhu.add(torso);

    // Festive crimson front panel, leather belt & gold buckle facing upward (+Y)
    const frontPanel = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.04, 0.48), elfRedMat);
    frontPanel.position.set(0, 0.205, -0.05);
    this.collapsedSindhu.add(frontPanel);
    const belt = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.055, 0.07), elfBootMat);
    belt.position.set(0, 0.195, -0.02);
    this.collapsedSindhu.add(belt);
    const buckle = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.068, 0.08), elfGoldMat);
    buckle.position.set(0, 0.202, -0.02);
    this.collapsedSindhu.add(buckle);
    const hemTrim = new THREE.Mesh(new THREE.TorusGeometry(0.22, 0.035, 8, 16), elfFurMat);
    hemTrim.scale.set(1.12, 0.58, 1);
    hemTrim.position.set(0, 0.105, -0.32);
    this.collapsedSindhu.add(hemTrim);

    // Weak upturned arms & pale hands resting softly beside her body
    for (const [side, angleY, spreadX] of [[-1, 0.42, -0.26], [1, -0.58, 0.28]] as [number, number, number][]) {
      const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.052, 0.42, 10), elfGreenMat);
      arm.rotation.x = Math.PI / 2;
      arm.rotation.z = angleY;
      arm.position.set(spreadX, 0.085, 0.02);
      this.collapsedSindhu.add(arm);
      const hand = new THREE.Mesh(new THREE.SphereGeometry(0.046, 10, 8), paleSkinMat);
      hand.scale.set(1.1, 0.68, 1.25);
      hand.position.set(spreadX + side * 0.09, 0.07, -0.17);
      this.collapsedSindhu.add(hand);
    }

    // Striped red-and-white legs & curly brown boots resting upturned on the hearth rug
    for (const [side, splay] of [[-1, -0.14], [1, 0.16]] as [number, number][]) {
      const legGroup = new THREE.Group();
      legGroup.position.set(side * 0.11, 0.075, -0.34);
      legGroup.rotation.y = splay;
      for (let s = 0; s < 5; s++) {
        const seg = new THREE.Mesh(
          new THREE.CylinderGeometry(0.052, 0.048, 0.085, 10),
          s % 2 === 0 ? elfRedMat : elfFurMat
        );
        seg.rotation.x = Math.PI / 2;
        seg.position.z = -0.04 - s * 0.082;
        legGroup.add(seg);
      }
      const cuff = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.058, 0.05, 10), elfFurMat);
      cuff.rotation.x = Math.PI / 2;
      cuff.position.z = -0.45;
      legGroup.add(cuff);
      const boot = new THREE.Mesh(new THREE.BoxGeometry(0.095, 0.11, 0.18), elfBootMat);
      boot.position.set(0, 0.03, -0.54);
      legGroup.add(boot);
      const toe = new THREE.Mesh(new THREE.SphereGeometry(0.045, 8, 8), elfBootMat);
      toe.position.set(0, 0.095, -0.61);
      legGroup.add(toe);
      const bell = new THREE.Mesh(new THREE.SphereGeometry(0.02, 8, 6), elfGoldMat);
      bell.position.set(0, 0.125, -0.63);
      legGroup.add(bell);
      this.collapsedSindhu.add(legGroup);
    }

    // Two real 3D tipped mugs lying beside her outstretched hand & cocoa spill!
    const tippedLeft = createStoryMug('ribbon-star');
    tippedLeft.position.set(0.36, 0.065, -0.14);
    tippedLeft.rotation.set(1.28, 0.4, 0.5);
    this.collapsedSindhu.add(tippedLeft);

    const tippedRight = createStoryMug('plain');
    tippedRight.position.set(0.46, 0.065, -0.3);
    tippedRight.rotation.set(-1.32, -0.35, -0.6);
    this.collapsedSindhu.add(tippedRight);

    // =========================================================================
    // 6. CAPPED LIGHTS (FIRE + 1 DUAL-PURPOSE ACCENT LIGHT)
    // =========================================================================
    this.fireLight = new THREE.PointLight(0xff9f42, 2.6, 11, 1.4);
    this.fireLight.position.set(fx, 0.95, fz - 0.55);
    this.group.add(this.fireLight);

    // Accent light: soft cool collapse light on Sindhu -> shifts to warm gentle mug highlight after dissolve!
    this.accentLight = new THREE.PointLight(0xaad0ff, 0, 5.5, 1.6);
    this.accentLight.position.set(
      this.anchors.sindhuCollapsePosition.x - cx,
      1.75,
      this.anchors.sindhuCollapsePosition.z - cz
    );
    this.group.add(this.accentLight);

    // =========================================================================
    // 7. CHEAP INSTANCED PARTICLE SYSTEMS (SPARKS, POT STEAM, MUG STEAM, DISSOLVE)
    // =========================================================================
    this.sparkMesh = new THREE.InstancedMesh(
      new THREE.SphereGeometry(0.022, 5, 4),
      new THREE.MeshBasicMaterial({ color: 0xffd268 }),
      18
    );
    this.sparkMesh.frustumCulled = false;
    this.group.add(this.sparkMesh);
    for (let i = 0; i < 18; i++) {
      this.sparks.push({
        x: fx + (Math.random() - 0.5) * 0.45,
        y: 0.4 + Math.random() * 0.9,
        z: fz - 0.22 + (Math.random() - 0.5) * 0.18,
        vx: (Math.random() - 0.5) * 0.18,
        vy: 0.55 + Math.random() * 0.65,
        vz: (Math.random() - 0.5) * 0.14,
        age: Math.random() * 1.6,
        life: 1.1 + Math.random() * 0.8,
        scale: 0.7 + Math.random() * 0.6
      });
    }

    const steamMat = new THREE.MeshBasicMaterial({ color: 0xf4f7fc, transparent: true, opacity: 0.34, depthWrite: false });
    this.steamMesh = new THREE.InstancedMesh(new THREE.SphereGeometry(0.055, 6, 5), steamMat, 14);
    this.steamMesh.frustumCulled = false;
    this.group.add(this.steamMesh);
    for (let i = 0; i < 14; i++) {
      this.steams.push({
        x: counterX - 0.05,
        y: 1.26,
        z: stoveZ,
        vx: (Math.random() - 0.5) * 0.06,
        vy: 0.28 + Math.random() * 0.18,
        vz: (Math.random() - 0.5) * 0.06,
        age: Math.random() * 2.0,
        life: 1.6 + Math.random() * 0.8,
        scale: 0.6 + Math.random() * 0.6
      });
    }

    this.mugSteamMesh = new THREE.InstancedMesh(new THREE.SphereGeometry(0.04, 6, 5), steamMat, 12);
    this.mugSteamMesh.frustumCulled = false;
    this.group.add(this.mugSteamMesh);
    for (let i = 0; i < 12; i++) {
      const m = i % 2 === 0 ? this.mugLeft.position : this.mugRight.position;
      this.mugSteams.push({
        x: m.x,
        y: m.y + 0.12,
        z: m.z,
        vx: (Math.random() - 0.5) * 0.04,
        vy: 0.22 + Math.random() * 0.14,
        vz: (Math.random() - 0.5) * 0.04,
        age: Math.random() * 1.8,
        life: 1.3 + Math.random() * 0.7,
        scale: 0.5 + Math.random() * 0.5
      });
    }

    this.dissolveMesh = new THREE.InstancedMesh(
      new THREE.SphereGeometry(0.042, 6, 5),
      new THREE.MeshBasicMaterial({ color: 0xffe285, transparent: true, opacity: 0.92, depthWrite: false }),
      48
    );
    this.dissolveMesh.frustumCulled = false;
    this.dissolveMesh.visible = false;
    this.group.add(this.dissolveMesh);
    for (let i = 0; i < 48; i++) {
      this.dissolveParticles.push({ x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, age: 0, life: 1, scale: 1 });
    }
  }

  /** Updates fire, candles, frosted window glow, lanterns, and steam via the shared warmth (0..1). */
  setWarmth(value: number) {
    this.warmth = THREE.MathUtils.clamp(value, 0, 1);

    // Fireplace dies down to cold grey ash and dark embers in the dull state
    this.emberMat.emissiveIntensity = 2.2 * this.warmth;
    this.emberMat.color.setHex(0x4a4f56).lerp(new THREE.Color(0xff7b29), this.warmth);

    this.fireFlames.forEach(f => {
      f.visible = this.warmth > 0.08;
    });
    this.candleFlames.forEach(f => {
      f.visible = this.warmth > 0.12;
    });
    this.frostedWindowMat.emissiveIntensity = 0.65 * this.warmth;
    this.frostedWindowMat.color.setHex(0x63768a).lerp(new THREE.Color(0xffffff), this.warmth);

    this.lanternGlassMat.emissiveIntensity = 2.0 * this.warmth;
    this.lanternGlassMat.color.setHex(0x4b535e).lerp(new THREE.Color(0xffe48e), this.warmth);

    this.glowSprites.forEach(g => {
      (g.sprite.material as THREE.SpriteMaterial).opacity = g.baseOpacity * this.warmth;
      g.sprite.visible = this.warmth > 0.04;
    });

    if (this.warmth <= 0.04) {
      this.fireLight.intensity = 0;
    }
  }

  /** Step 7: Show 3D upturned pale & sad Sindhu, cocoa spill & soft cool pale-blue light by the fireplace. */
  showCollapseStaging() {
    this.collapsedSindhu.visible = true;
    this.setCollapseOpacity(1);
    this.cocoaSpill.visible = true;
    this.spillOpacity = 0.72;
    (this.cocoaSpill.material as THREE.MeshBasicMaterial).opacity = this.spillOpacity;

    const [cx, cz] = [this.group.position.x, this.group.position.z];
    this.accentMode = 'collapse-cool';
    this.accentLight.color.setHex(0xb4d6ff);
    this.accentLight.distance = 6.5;
    this.accentLight.position.set(
      this.anchors.sindhuCollapsePosition.x - cx,
      1.85,
      this.anchors.sindhuCollapsePosition.z - cz
    );
    this.accentLight.intensity = 2.0;
  }

  /** Smoothly fades the 3D upturned collapsed Sindhu mesh during the golden-mote dissolve. */
  setCollapseOpacity(alpha: number) {
    const a = THREE.MathUtils.clamp(alpha, 0, 1);
    for (const mat of this.collapseFadeMats) {
      mat.opacity = a;
    }
    this.collapsedSindhu.visible = a > 0.02;
  }

  /** Step 7 dissolve: spawns golden light motes floating from Sindhu up toward the cold chimney. */
  startDissolve() {
    const [cx, cz] = [this.group.position.x, this.group.position.z];
    const startX = this.anchors.sindhuCollapsePosition.x - cx;
    const startY = this.anchors.sindhuCollapsePosition.y;
    const startZ = this.anchors.sindhuCollapsePosition.z - cz;

    this.dissolving = true;
    this.dissolveAge = 0;
    this.dissolveMesh.visible = true;
    this.dissolveParticles.forEach((p, i) => {
      p.x = startX + (Math.random() - 0.5) * 1.1;
      p.y = startY + (Math.random() - 0.3) * 0.45;
      p.z = startZ + (Math.random() - 0.5) * 0.7;
      p.vx = (Math.random() - 0.5) * 0.25;
      p.vy = 0.65 + Math.random() * 0.85;
      p.vz = (Math.random() - 0.5) * 0.25;
      p.age = -(i / 48) * 0.45; // staggered launch
      p.life = 1.9 + Math.random() * 1.1;
      p.scale = 0.6 + Math.random() * 0.9;
    });
  }

  /** Reveals the two untouched warm-tinted mugs on the counter with a gentle warm highlight. */
  showCounterMugs() {
    this.mugLeft.visible = true;
    this.mugRight.visible = true;
    this.cocoaSpill.visible = false;

    const [cx, cz] = [this.group.position.x, this.group.position.z];
    const midX = (this.anchors.mugAnchorLeft.x + this.anchors.mugAnchorRight.x) / 2 - cx - 0.25;
    const midZ = (this.anchors.mugAnchorLeft.z + this.anchors.mugAnchorRight.z) / 2 - cz;
    this.accentMode = 'mug-warm';
    this.accentLight.color.setHex(0xffd088);
    this.accentLight.distance = 3.2;
    this.accentLight.position.set(midX, 1.55, midZ);
    this.accentLight.intensity = 1.35;
  }

  /**
   * TODO(ending-phase): Call in the ending sequence to reveal the folded paper note corner
   * beneath mugLeft and enable lifting the mug with E to read "For the Grinch".
   */
  revealEndingNote() {
    this.noteMesh.visible = true;
  }

  reset() {
    this.mugLeft.visible = false;
    this.mugRight.visible = false;
    this.noteMesh.visible = false;
    this.cocoaSpill.visible = false;
    this.collapsedSindhu.visible = false;
    this.setCollapseOpacity(1);
    this.collapsedSindhu.visible = false;
    this.spillOpacity = 0;
    this.dissolving = false;
    this.dissolveAge = 0;
    this.dissolveMesh.visible = false;
    this.accentMode = 'idle';
    this.accentLight.intensity = 0;
  }

  /** Adds F3 debug wireframes for kitchenZone and all named staging anchors. */
  addDebugMarkers(debugGroup: THREE.Group) {
    const zoneWire = new THREE.LineSegments(
      new THREE.EdgesGeometry(
        new THREE.BoxGeometry(
          this.anchors.kitchenZoneSize.x,
          this.anchors.kitchenZoneSize.y,
          this.anchors.kitchenZoneSize.z
        )
      ),
      new THREE.LineBasicMaterial({ color: 0xffd24c })
    );
    zoneWire.position.copy(this.anchors.kitchenZoneCenter);
    debugGroup.add(zoneWire);

    const addAnchorDot = (pos: THREE.Vector3, color: number, radius: number) => {
      const m = new THREE.Mesh(
        new THREE.SphereGeometry(radius, 10, 8),
        new THREE.MeshBasicMaterial({ color, wireframe: true })
      );
      m.position.copy(pos);
      debugGroup.add(m);
    };
    addAnchorDot(this.anchors.sindhuCollapsePosition, 0x55d8ff, 0.26);
    addAnchorDot(this.anchors.mugAnchorLeft, 0xff5a5a, 0.14);
    addAnchorDot(this.anchors.mugAnchorRight, 0xffaa55, 0.14);
    addAnchorDot(this.anchors.noteAnchor, 0x8dff70, 0.1);
  }

  update(dt: number) {
    this.elapsed += dt;
    const age = this.elapsed;

    // 1. Flickering firelight with randomized organic intensity & dancing flames
    if (this.warmth > 0.04) {
      const flicker =
        0.84 +
        Math.sin(age * 11.3) * 0.12 +
        Math.sin(age * 23.7) * 0.07 +
        (Math.random() - 0.5) * 0.09;
      this.fireLight.intensity = 2.6 * this.warmth * flicker;

      this.fireFlames.forEach((f, idx) => {
        const s = (0.82 + Math.sin(age * (12 + idx * 3) + idx) * 0.22) * this.warmth;
        f.scale.set(0.9 + Math.sin(age * 9 + idx) * 0.14, Math.max(0.05, s), 0.9);
      });
      this.candleFlames.forEach((c, idx) => {
        c.scale.setScalar((0.85 + Math.sin(age * 14 + idx * 1.9) * 0.18) * this.warmth);
      });
    }

    // 2. Fireplace rising sparks (active only when warm)
    const fx = 4.6;
    const fz = 2.78;
    const showSparks = this.warmth > 0.15;
    this.sparkMesh.visible = showSparks;
    if (showSparks) {
      this.sparks.forEach((p, i) => {
        p.age += dt;
        if (p.age >= p.life) {
          p.age = 0;
          p.x = fx + (Math.random() - 0.5) * 0.5;
          p.y = 0.35;
          p.z = fz - 0.22 + (Math.random() - 0.5) * 0.16;
        }
        p.x += (p.vx + Math.sin(age * 5 + i) * 0.12) * dt;
        p.y += p.vy * dt;
        p.z += p.vz * dt;
        const fade = Math.max(0, 1 - p.age / p.life) * this.warmth;
        this.dummy.position.set(p.x, p.y, p.z);
        this.dummy.scale.setScalar(p.scale * fade);
        this.dummy.updateMatrix();
        this.sparkMesh.setMatrixAt(i, this.dummy.matrix);
      });
      this.sparkMesh.instanceMatrix.needsUpdate = true;
    }

    // 3. Hot chocolate saucepan steam (stops in dull state)
    const showSteam = this.warmth > 0.2;
    this.steamMesh.visible = showSteam;
    if (showSteam) {
      this.steams.forEach((p, i) => {
        p.age += dt;
        if (p.age >= p.life) {
          p.age = 0;
          p.x = 6.6 + (Math.random() - 0.5) * 0.14;
          p.y = 1.24;
          p.z = -1.25 + (Math.random() - 0.5) * 0.14;
        }
        p.x += (p.vx + Math.sin(age * 2 + i) * 0.04) * dt;
        p.y += p.vy * dt;
        p.z += p.vz * dt;
        const t = p.age / p.life;
        const size = p.scale * (0.5 + t * 0.9) * Math.sin(t * Math.PI) * this.warmth;
        this.dummy.position.set(p.x, p.y, p.z);
        this.dummy.scale.setScalar(Math.max(0.001, size));
        this.dummy.updateMatrix();
        this.steamMesh.setMatrixAt(i, this.dummy.matrix);
      });
      this.steamMesh.instanceMatrix.needsUpdate = true;
    }

    // 4. Story mugs steam (lit state only; stops in dull state while mugs keep faint warm tint)
    const showMugSteam = this.warmth > 0.25 && this.mugLeft.visible;
    this.mugSteamMesh.visible = showMugSteam;
    if (showMugSteam) {
      this.mugSteams.forEach((p, i) => {
        p.age += dt;
        const anchor = i % 2 === 0 ? this.mugLeft.position : this.mugRight.position;
        if (p.age >= p.life) {
          p.age = 0;
          p.x = anchor.x + (Math.random() - 0.5) * 0.08;
          p.y = anchor.y + 0.11;
          p.z = anchor.z + (Math.random() - 0.5) * 0.08;
        }
        p.y += p.vy * dt;
        p.x += Math.sin(age * 2.5 + i) * 0.03 * dt;
        const t = p.age / p.life;
        this.dummy.position.set(p.x, p.y, p.z);
        this.dummy.scale.setScalar(Math.max(0.001, p.scale * Math.sin(t * Math.PI)));
        this.dummy.updateMatrix();
        this.mugSteamMesh.setMatrixAt(i, this.dummy.matrix);
      });
      this.mugSteamMesh.instanceMatrix.needsUpdate = true;
    }

    // 5. Golden dissolve particles rising from collapsed Sindhu toward the cold chimney
    if (this.dissolving) {
      this.dissolveAge += dt;
      // Fade cocoa spill away smoothly during the dissolve
      if (this.cocoaSpill.visible) {
        this.spillOpacity = Math.max(0, 0.72 * (1 - this.dissolveAge / 1.1));
        (this.cocoaSpill.material as THREE.MeshBasicMaterial).opacity = this.spillOpacity;
        if (this.spillOpacity <= 0.01) this.cocoaSpill.visible = false;
      }

      const [cx, cz] = [this.group.position.x, this.group.position.z];
      const chimX = this.anchors.chimneyTopPosition.x - cx;
      const chimY = this.anchors.chimneyTopPosition.y;
      const chimZ = this.anchors.chimneyTopPosition.z - cz;
      let anyAlive = false;

      this.dissolveParticles.forEach((p, i) => {
        p.age += dt;
        if (p.age < 0 || p.age >= p.life) {
          this.dummy.scale.setScalar(0);
          this.dummy.updateMatrix();
          this.dissolveMesh.setMatrixAt(i, this.dummy.matrix);
          if (p.age < 0) anyAlive = true;
          return;
        }
        anyAlive = true;
        const t = p.age / p.life;
        // Gently drift up and swirl inward toward the cold chimney
        p.x += ((chimX - p.x) * 0.85 + Math.sin(age * 3.5 + i) * 0.35) * dt;
        p.y += (p.vy + (chimY - p.y) * 0.45) * dt;
        p.z += ((chimZ - p.z) * 0.85 + Math.cos(age * 3.2 + i) * 0.35) * dt;
        const size = p.scale * Math.sin(t * Math.PI);
        this.dummy.position.set(p.x, p.y, p.z);
        this.dummy.scale.setScalar(Math.max(0.001, size));
        this.dummy.updateMatrix();
        this.dissolveMesh.setMatrixAt(i, this.dummy.matrix);
      });
      this.dissolveMesh.instanceMatrix.needsUpdate = true;
      if (!anyAlive) {
        this.dissolving = false;
        this.dissolveMesh.visible = false;
      }
    }

    // Subtle breathing glow on the mug highlight light once mugs appear
    if (this.accentMode === 'mug-warm') {
      this.accentLight.intensity = 1.25 + Math.sin(age * 2.2) * 0.16;
    }
  }
}

