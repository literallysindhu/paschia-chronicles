import * as THREE from 'three';
import { getKitchenTexture } from '../assets/manifest';
import { createRecipeBookCoverTexture } from '../game/Textures';

interface SteamPuff {
  origin: THREE.Vector3;
  x: number;
  y: number;
  z: number;
  vy: number;
  age: number;
  life: number;
  scale: number;
  active: () => boolean;
}

/**
 * Chunky, multi-layered 3D manifest-textured props for the Market stall & Arthur/Shopkeeper cutscene:
 * - Hot bread loaf wrapped in knotted checkered cloth (steaming)
 * - Turned wooden bowl of rich hot soup with carrot/herb flecks & wooden spoon (steaming)
 * - Woven cloth-lined wicker basket with braided rim, overhanging cloth, loaf & soup bowl (handle centered at y=0 for grounded hand carry!)
 * - Grinch's ingredient bundle (crinkled kraft bag with twine bow, cocoa tin, glass milk bottle, marshmallows)
 * - Arthur's chunky 3D battered leather suitcase (8 brass corner bumpers, buckled cinch straps, latch, luggage tag & grip handle at y=0!)
 * - Behind-the-stall steaming cast-iron soup pot, ladle, rack of fresh loaves & stacked wooden bowls
 */
export class MarketProps {
  readonly soupBowl: THREE.Group;
  readonly breadLoaf: THREE.Group;
  readonly foodBasket: THREE.Group;
  readonly ingredientBundle: THREE.Group;
  readonly suitcase: THREE.Group;
  readonly recipeBook: THREE.Group;

  private readonly steamMesh: THREE.InstancedMesh;
  private readonly puffs: SteamPuff[] = [];
  private readonly dummy = new THREE.Object3D();
  private readonly stallPotPos = new THREE.Vector3(8.55, 1.38, 58.18);
  // Handle is at local y=0, case body extends down to y=-0.34 -> sits directly below Arthur's 3D right mitten!
  private readonly suitcaseHome = new THREE.Vector3(5.96, 0.34, 57.56);
  private warmth = 1;
  private elapsed = 0;

  constructor(private readonly scene: THREE.Scene) {
    const breadTex = getKitchenTexture('kitchen-bread');
    const clothTex = getKitchenTexture('kitchen-cloth');
    const soupTex = getKitchenTexture('prop-soup');
    const basketTex = getKitchenTexture('prop-basket');
    const bundleTex = getKitchenTexture('prop-bundle');
    const suitcaseTex = getKitchenTexture('prop-suitcase');

    const woodMat = new THREE.MeshStandardMaterial({ color: 0x7a4e2f, roughness: 0.78 });
    const darkWoodMat = new THREE.MeshStandardMaterial({ color: 0x4d2d18, roughness: 0.84 });
    const leatherDarkMat = new THREE.MeshStandardMaterial({ color: 0x3f2414, roughness: 0.72 });
    const brassMat = new THREE.MeshStandardMaterial({ color: 0xd9b252, roughness: 0.28, metalness: 0.82 });
    const clothMat = new THREE.MeshStandardMaterial({ map: clothTex, roughness: 0.88, side: THREE.DoubleSide });
    const breadMat = new THREE.MeshStandardMaterial({ map: breadTex, roughness: 0.8 });

    // 1. Hot 3D loaf of bread wrapped in knotted checkered cloth
    this.breadLoaf = new THREE.Group();
    const loaf = new THREE.Mesh(new THREE.SphereGeometry(0.16, 16, 12), breadMat);
    loaf.scale.set(1.32, 0.64, 0.82);
    loaf.castShadow = true;
    this.breadLoaf.add(loaf);
    // Crust score slashes across top
    for (const sx of [-0.07, 0, 0.07]) {
      const score = new THREE.Mesh(new THREE.BoxGeometry(0.018, 0.012, 0.14), darkWoodMat);
      score.position.set(sx, 0.095, 0);
      score.rotation.y = 0.35;
      this.breadLoaf.add(score);
    }
    const wrap = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.12, 0.24), clothMat);
    wrap.position.y = -0.025;
    this.breadLoaf.add(wrap);
    for (const side of [-1, 1]) {
      const corner = new THREE.Mesh(new THREE.ConeGeometry(0.055, 0.09, 4), clothMat);
      corner.position.set(side * 0.13, 0.04, 0.08);
      corner.rotation.z = -side * 0.6;
      this.breadLoaf.add(corner);
    }
    this.breadLoaf.visible = false;
    scene.add(this.breadLoaf);

    // 2. Turned 3D wooden bowl of hot soup with rim, broth, carrot/herb flecks & spoon
    this.soupBowl = new THREE.Group();
    const bowlOuter = new THREE.Mesh(new THREE.CylinderGeometry(0.155, 0.1, 0.11, 18), woodMat);
    bowlOuter.castShadow = true;
    this.soupBowl.add(bowlOuter);
    const bowlRim = new THREE.Mesh(new THREE.TorusGeometry(0.15, 0.015, 8, 18), darkWoodMat);
    bowlRim.rotation.x = Math.PI / 2;
    bowlRim.position.y = 0.052;
    this.soupBowl.add(bowlRim);
    const soup = new THREE.Mesh(
      new THREE.CircleGeometry(0.14, 16),
      new THREE.MeshStandardMaterial({ map: soupTex, emissive: 0x52240c, emissiveIntensity: 0.32, roughness: 0.22 })
    );
    soup.rotation.x = -Math.PI / 2;
    soup.position.y = 0.046;
    this.soupBowl.add(soup);
    // Tiny floating 3D stew morsels
    const carrotMat = new THREE.MeshStandardMaterial({ color: 0xe66d24, roughness: 0.5 });
    const herbMat = new THREE.MeshStandardMaterial({ color: 0x3b7a38, roughness: 0.7 });
    for (const [cx, cz, isHerb] of [[-0.04, 0.03, false], [0.05, -0.02, false], [-0.01, -0.05, true], [0.03, 0.05, true]] as [number, number, boolean][]) {
      const bit = new THREE.Mesh(new THREE.BoxGeometry(0.024, 0.012, 0.024), isHerb ? herbMat : carrotMat);
      bit.position.set(cx, 0.051, cz);
      bit.rotation.y = cx * 12;
      this.soupBowl.add(bit);
    }
    const spoon = new THREE.Mesh(new THREE.BoxGeometry(0.028, 0.016, 0.22), new THREE.MeshStandardMaterial({ color: 0xbe8d56 }));
    spoon.position.set(0.05, 0.075, 0.05);
    spoon.rotation.set(0.45, 0.2, 0);
    this.soupBowl.add(spoon);
    this.soupBowl.visible = false;
    scene.add(this.soupBowl);

    // 3. Chunky 3D Cloth-Lined Wicker Basket — HANDLE GRIP IS AT LOCAL (0, 0, 0) so Arthur grips the handle directly!
    this.foodBasket = new THREE.Group();
    const basketRig = new THREE.Group();
    // Top of arched handle sits right at y = 0.0 (inside Arthur's mitten!) -> basket body hangs naturally below at y = -0.25!
    basketRig.position.y = -0.24;
    this.foodBasket.add(basketRig);

    const bBody = new THREE.Mesh(
      new THREE.CylinderGeometry(0.2, 0.145, 0.17, 16),
      new THREE.MeshStandardMaterial({ map: basketTex, roughness: 0.88 })
    );
    bBody.castShadow = true;
    basketRig.add(bBody);
    // Braided wicker rim & decorative weave bands
    const bRim = new THREE.Mesh(new THREE.TorusGeometry(0.2, 0.024, 8, 18), woodMat);
    bRim.rotation.x = Math.PI / 2;
    bRim.position.y = 0.082;
    basketRig.add(bRim);
    const bBand = new THREE.Mesh(new THREE.TorusGeometry(0.175, 0.014, 6, 18), darkWoodMat);
    bBand.rotation.x = Math.PI / 2;
    bBand.position.y = 0.0;
    basketRig.add(bBand);
    // Dark recessed basket lining + folded checkered cloth overhanging the rim
    const bInner = new THREE.Mesh(
      new THREE.CircleGeometry(0.185, 16),
      new THREE.MeshStandardMaterial({ color: 0x2e1c10, roughness: 0.95 })
    );
    bInner.rotation.x = -Math.PI / 2;
    bInner.position.y = 0.072;
    basketRig.add(bInner);
    const bClothRim = new THREE.Mesh(new THREE.TorusGeometry(0.195, 0.022, 6, 16), clothMat);
    bClothRim.rotation.x = Math.PI / 2;
    bClothRim.position.y = 0.088;
    basketRig.add(bClothRim);
    for (const ang of [0.3, 2.2, 4.1]) {
      const drape = new THREE.Mesh(new THREE.BoxGeometry(0.085, 0.09, 0.018), clothMat);
      drape.position.set(Math.cos(ang) * 0.195, 0.04, Math.sin(ang) * 0.195);
      drape.rotation.y = -ang + Math.PI / 2;
      drape.rotation.x = 0.22;
      basketRig.add(drape);
    }
    // Thick arched wicker carry handle reaching cleanly up to local y = +0.24 (world grip y = 0!)
    const bHandle = new THREE.Mesh(new THREE.TorusGeometry(0.19, 0.022, 8, 18, Math.PI), woodMat);
    bHandle.position.y = 0.06;
    bHandle.castShadow = true;
    basketRig.add(bHandle);

    // 3D Hot Bread Loaf + 3D Soup Bowl + wooden spoon nestled inside the basket
    const bLoaf = loaf.clone();
    bLoaf.scale.set(0.72, 0.42, 0.56);
    bLoaf.position.set(-0.065, 0.105, -0.01);
    bLoaf.rotation.z = 0.22;
    basketRig.add(bLoaf);
    const bSoup = this.soupBowl.clone();
    bSoup.visible = true;
    bSoup.scale.setScalar(0.62);
    bSoup.position.set(0.075, 0.095, 0.03);
    basketRig.add(bSoup);
    this.foodBasket.visible = false;
    scene.add(this.foodBasket);

    // 4. Chunky 3D Grinch's Ingredient Bundle (paper bag tied with twine, cocoa tin, milk bottle, marshmallow pouch)
    this.ingredientBundle = new THREE.Group();
    const bag = new THREE.Mesh(
      new THREE.BoxGeometry(0.28, 0.34, 0.2),
      new THREE.MeshStandardMaterial({ map: bundleTex, roughness: 0.88 })
    );
    bag.position.y = 0.17;
    bag.castShadow = true;
    this.ingredientBundle.add(bag);
    const twine = new THREE.Mesh(new THREE.BoxGeometry(0.295, 0.024, 0.215), new THREE.MeshStandardMaterial({ color: 0xb92c2c, roughness: 0.7 }));
    twine.position.y = 0.22;
    this.ingredientBundle.add(twine);
    const tin = new THREE.Mesh(
      new THREE.CylinderGeometry(0.056, 0.056, 0.15, 12),
      new THREE.MeshStandardMaterial({ map: getKitchenTexture('kitchen-cocoa-jar'), roughness: 0.4 })
    );
    tin.position.set(-0.072, 0.36, 0);
    this.ingredientBundle.add(tin);
    const tinLid = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.022, 12), brassMat);
    tinLid.position.set(-0.072, 0.44, 0);
    this.ingredientBundle.add(tinLid);
    const milk = new THREE.Mesh(
      new THREE.CylinderGeometry(0.028, 0.048, 0.19, 12),
      new THREE.MeshStandardMaterial({ color: 0xf7f2e8, roughness: 0.22 })
    );
    milk.position.set(0.072, 0.385, -0.02);
    this.ingredientBundle.add(milk);
    const milkCap = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.025, 10), new THREE.MeshStandardMaterial({ color: 0xc83a34 }));
    milkCap.position.set(0.072, 0.485, -0.02);
    this.ingredientBundle.add(milkCap);
    const marsh = new THREE.Mesh(
      new THREE.SphereGeometry(0.065, 10, 8),
      new THREE.MeshStandardMaterial({ color: 0xfffaf2, roughness: 0.85 })
    );
    marsh.position.set(0, 0.36, 0.04);
    this.ingredientBundle.add(marsh);
    this.ingredientBundle.visible = false;
    scene.add(this.ingredientBundle);

    // 5. Chunky 3D Battered Leather Suitcase — HANDLE GRIP IS AT LOCAL (0, 0, 0) so Arthur's hand wraps right around it!
    this.suitcase = new THREE.Group();
    const caseRig = new THREE.Group();
    // Handle apex at y = 0.0, leather case center at y = -0.19 (bottom at y = -0.34!)
    caseRig.position.y = -0.19;
    this.suitcase.add(caseRig);

    const caseBox = new THREE.Mesh(
      new THREE.BoxGeometry(0.46, 0.3, 0.16),
      new THREE.MeshStandardMaterial({ map: suitcaseTex, roughness: 0.8 })
    );
    caseBox.castShadow = true;
    caseRig.add(caseBox);

    // 8 3D Brass corner bumpers
    for (const sx of [-0.225, 0.225]) {
      for (const sy of [-0.145, 0.145]) {
        for (const sz of [-0.075, 0.075]) {
          const corner = new THREE.Mesh(new THREE.BoxGeometry(0.042, 0.042, 0.042), brassMat);
          corner.position.set(sx, sy, sz);
          caseRig.add(corner);
        }
      }
    }
    // 2 Buckled dark leather cinch straps wrapping around the suitcase
    for (const sx of [-0.125, 0.125]) {
      const strap = new THREE.Mesh(new THREE.BoxGeometry(0.036, 0.312, 0.172), leatherDarkMat);
      strap.position.set(sx, 0, 0);
      caseRig.add(strap);
      for (const sz of [-0.088, 0.088]) {
        const buckle = new THREE.Mesh(new THREE.BoxGeometry(0.044, 0.036, 0.012), brassMat);
        buckle.position.set(sx, 0.03, sz);
        caseRig.add(buckle);
      }
    }
    // Center brass lock clasp
    const clasp = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.045, 0.174), brassMat);
    clasp.position.set(0, 0.135, 0);
    caseRig.add(clasp);
    // Dangling cream paper travel luggage tag
    const tag = new THREE.Mesh(
      new THREE.BoxGeometry(0.055, 0.075, 0.008),
      new THREE.MeshStandardMaterial({ color: 0xf4ebd6, roughness: 0.9 })
    );
    tag.position.set(0.07, 0.13, 0.09);
    tag.rotation.z = -0.28;
    caseRig.add(tag);
    // Thick curved leather grip handle reaching right up to local y = +0.19 (world grip y = 0!)
    const handle = new THREE.Mesh(new THREE.TorusGeometry(0.072, 0.018, 8, 14, Math.PI), leatherDarkMat);
    handle.position.y = 0.122;
    caseRig.add(handle);
    for (const hx of [-0.072, 0.072]) {
      const mount = new THREE.Mesh(new THREE.BoxGeometry(0.028, 0.026, 0.036), brassMat);
      mount.position.set(hx, 0.155, 0);
      caseRig.add(mount);
    }

    this.suitcase.position.copy(this.suitcaseHome);
    this.suitcase.rotation.y = 0.25;
    scene.add(this.suitcase);

    // 5b. Worn flour-stained 3D Recipe Book handed across the market counter to the Grinch
    this.recipeBook = new THREE.Group();
    const coverTex = createRecipeBookCoverTexture();
    const coverMat = new THREE.MeshStandardMaterial({ map: coverTex, roughness: 0.78 });
    const spineMat = new THREE.MeshStandardMaterial({ color: 0x4b2a18, roughness: 0.82 });
    const pageMat = new THREE.MeshStandardMaterial({ color: 0xf1e6cc, roughness: 0.9 });
    const pagesBlock = new THREE.Mesh(new THREE.BoxGeometry(0.21, 0.036, 0.28), pageMat);
    this.recipeBook.add(pagesBlock);
    const topCover = new THREE.Mesh(new THREE.BoxGeometry(0.225, 0.008, 0.295), coverMat);
    topCover.position.y = 0.022;
    topCover.castShadow = true;
    this.recipeBook.add(topCover);
    const botCover = new THREE.Mesh(new THREE.BoxGeometry(0.225, 0.008, 0.295), spineMat);
    botCover.position.y = -0.022;
    this.recipeBook.add(botCover);
    const spine = new THREE.Mesh(new THREE.BoxGeometry(0.016, 0.052, 0.295), spineMat);
    spine.position.x = -0.112;
    this.recipeBook.add(spine);
    const ribbon = new THREE.Mesh(
      new THREE.BoxGeometry(0.018, 0.004, 0.09),
      new THREE.MeshStandardMaterial({ color: 0x9e2c2c, roughness: 0.75 })
    );
    ribbon.position.set(0.03, 0, 0.165);
    ribbon.rotation.y = 0.22;
    this.recipeBook.add(ribbon);
    this.recipeBook.visible = false;
    scene.add(this.recipeBook);

    // 6. Behind-the-stall hot soup pot, ladle, rack of fresh loaves & stacked wooden bowls (flush on y=1.07 counter)
    const stallExtras = new THREE.Group();
    stallExtras.position.set(7.8, 0, 58.6);
    stallExtras.rotation.y = 0.25;
    scene.add(stallExtras);
    const potIron = new THREE.MeshStandardMaterial({ color: 0x242830, roughness: 0.45, metalness: 0.72 });
    const bigPot = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.22, 0.28, 16), potIron);
    bigPot.position.set(0.85, 1.21, -0.22);
    stallExtras.add(bigPot);
    const bigPotRim = new THREE.Mesh(new THREE.TorusGeometry(0.24, 0.018, 8, 18), potIron);
    bigPotRim.rotation.x = Math.PI / 2;
    bigPotRim.position.set(0.85, 1.35, -0.22);
    stallExtras.add(bigPotRim);
    const bigSoup = new THREE.Mesh(
      new THREE.CircleGeometry(0.215, 16),
      new THREE.MeshStandardMaterial({ map: soupTex, emissive: 0x451f0a, emissiveIntensity: 0.3 })
    );
    bigSoup.rotation.x = -Math.PI / 2;
    bigSoup.position.set(0.85, 1.345, -0.22);
    stallExtras.add(bigSoup);
    const ladle = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, 0.38, 6), woodMat);
    ladle.position.set(0.91, 1.43, -0.22);
    ladle.rotation.z = -0.35;
    stallExtras.add(ladle);
    for (let i = 0; i < 3; i++) {
      const sb = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.08, 0.07, 12), woodMat);
      sb.position.set(1.22, 1.11 + i * 0.055, -0.22);
      stallExtras.add(sb);
    }
    for (let i = 0; i < 3; i++) {
      const rl = loaf.clone();
      rl.scale.set(0.95, 0.48, 0.65);
      rl.position.set(-0.75 + i * 0.75, 1.84, 0.52);
      stallExtras.add(rl);
    }

    // Reusable cheap instanced steam particle system shared across stall soup pot, soupBowl, breadLoaf & foodBasket
    const steamMat = new THREE.MeshBasicMaterial({ color: 0xf4f8ff, transparent: true, opacity: 0.36, depthWrite: false });
    this.steamMesh = new THREE.InstancedMesh(new THREE.SphereGeometry(0.055, 6, 5), steamMat, 24);
    this.steamMesh.frustumCulled = false;
    scene.add(this.steamMesh);

    const addEmitter = (count: number, getOrigin: () => THREE.Vector3, isActive: () => boolean) => {
      for (let i = 0; i < count; i++) {
        const puff: SteamPuff = {
          origin: getOrigin(),
          x: 0,
          y: 0,
          z: 0,
          vy: 0.26 + Math.random() * 0.16,
          age: Math.random() * 1.8,
          life: 1.4 + Math.random() * 0.7,
          scale: 0.65 + Math.random() * 0.6,
          active: () => {
            if (!isActive() || this.warmth < 0.2) return false;
            puff.origin.copy(getOrigin());
            return true;
          }
        };
        this.puffs.push(puff);
      }
    };

    const tmpWorld = new THREE.Vector3();
    addEmitter(8, () => this.stallPotPos.clone(), () => true);
    addEmitter(5, () => this.soupBowl.getWorldPosition(tmpWorld).clone().add(new THREE.Vector3(0, 0.06, 0)), () => this.soupBowl.visible);
    addEmitter(5, () => this.breadLoaf.getWorldPosition(tmpWorld).clone().add(new THREE.Vector3(0, 0.08, 0)), () => this.breadLoaf.visible);
    addEmitter(6, () => this.foodBasket.getWorldPosition(tmpWorld).clone().add(new THREE.Vector3(0, -0.06, 0)), () => this.foodBasket.visible);
  }

  getProp(name: string): THREE.Object3D | undefined {
    switch (name) {
      case 'soupBowl': return this.soupBowl;
      case 'breadLoaf': return this.breadLoaf;
      case 'foodBasket': return this.foodBasket;
      case 'ingredientBundle': return this.ingredientBundle;
      case 'suitcase': return this.suitcase;
      case 'recipeBook': return this.recipeBook;
      default: return undefined;
    }
  }

  setWarmth(warmth: number) {
    this.warmth = THREE.MathUtils.clamp(warmth, 0, 1);
  }

  reset() {
    this.scene.add(this.soupBowl, this.breadLoaf, this.foodBasket, this.ingredientBundle, this.suitcase, this.recipeBook);
    this.soupBowl.visible = false;
    this.breadLoaf.visible = false;
    this.foodBasket.visible = false;
    this.ingredientBundle.visible = false;
    this.recipeBook.visible = false;
    this.suitcase.visible = true;
    this.suitcase.position.copy(this.suitcaseHome);
    this.suitcase.rotation.set(0, 0.25, 0);
  }

  hideAllCutsceneProps() {
    this.scene.add(this.soupBowl, this.breadLoaf, this.foodBasket, this.ingredientBundle, this.suitcase, this.recipeBook);
    this.soupBowl.visible = false;
    this.breadLoaf.visible = false;
    this.foodBasket.visible = false;
    this.ingredientBundle.visible = false;
    this.recipeBook.visible = false;
    this.suitcase.visible = false;
  }

  update(dt: number) {
    this.elapsed += dt;
    for (let i = 0; i < this.puffs.length; i++) {
      const p = this.puffs[i];
      if (!p.active()) {
        this.dummy.scale.setScalar(0);
        this.dummy.updateMatrix();
        this.steamMesh.setMatrixAt(i, this.dummy.matrix);
        continue;
      }
      p.age += dt;
      if (p.age >= p.life) {
        p.age = 0;
        p.x = (Math.random() - 0.5) * 0.14;
        p.y = 0.05;
        p.z = (Math.random() - 0.5) * 0.14;
      }
      p.y += p.vy * dt;
      const t = p.age / p.life;
      this.dummy.position.set(
        p.origin.x + p.x + Math.sin(this.elapsed * 2 + i) * 0.04,
        p.origin.y + p.y,
        p.origin.z + p.z
      );
      this.dummy.scale.setScalar(Math.max(0.001, p.scale * Math.sin(t * Math.PI) * this.warmth));
      this.dummy.updateMatrix();
      this.steamMesh.setMatrixAt(i, this.dummy.matrix);
    }
    this.steamMesh.instanceMatrix.needsUpdate = true;
  }
}
