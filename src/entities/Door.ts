import * as THREE from 'three';
import { getWarmWindowTexture, getWoodMaps } from '../game/Textures';

export interface DoorConfig {
  id: string;
  position: THREE.Vector3;
  rotation: number;
  targetScene: string;
  targetSpawnId: string;
  locked: boolean;
  lockedMessage: string;
  decorative?: boolean;
}

export type DoorState = 'closed' | 'opening' | 'transitioning';

const doorGlassMaterials: THREE.MeshStandardMaterial[] = [];

export function setDoorWindowWarmth(warmth: number) {
  const w = THREE.MathUtils.clamp(warmth, 0, 1);
  for (const mat of doorGlassMaterials) {
    mat.emissiveIntensity = 0.85 * w;
    mat.color.setHex(0x283340).lerp(new THREE.Color(0xffe49b), w);
  }
}

/** Reusable detailed hinged wooden door. Scene routing stays external so future interiors can use the same component. */
export class Door {
  readonly pivot = new THREE.Group();
  readonly mesh: THREE.Mesh;
  state: DoorState = 'closed';
  private elapsed = 0;

  constructor(public config: DoorConfig) {
    this.pivot.position.copy(config.position);
    this.pivot.rotation.y = config.rotation;

    const wood = getWoodMaps(1, 2);
    const slabMat = new THREE.MeshStandardMaterial({
      color: 0x6b3f2b,
      map: wood.map,
      bumpMap: wood.bumpMap,
      bumpScale: 0.03,
      roughness: 0.72
    });
    const trimMat = new THREE.MeshStandardMaterial({
      color: 0x47281b,
      map: wood.map,
      roughness: 0.78
    });
    const brassMat = new THREE.MeshStandardMaterial({
      color: 0xe6bf66,
      roughness: 0.25,
      metalness: 0.85
    });
    const glassMat = new THREE.MeshStandardMaterial({
      color: 0xffe49b,
      map: getWarmWindowTexture(),
      emissive: 0xffb84d,
      emissiveMap: getWarmWindowTexture(),
      emissiveIntensity: 0.85,
      roughness: 0.25
    });
    doorGlassMaterials.push(glassMat);

    this.mesh = new THREE.Mesh(new THREE.BoxGeometry(1.1, 1.9, 0.12), slabMat);
    this.mesh.position.set(0.55, 0.95, 0);
    this.mesh.castShadow = true;
    this.mesh.receiveShadow = true;
    this.pivot.add(this.mesh);

    // Recessed lower timber panel + trim borders on both sides
    for (const side of [-1, 1]) {
      const z = side * 0.065;
      const lowerPanel = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.62, 0.03), trimMat);
      lowerPanel.position.set(0.55, 0.48, z);
      this.pivot.add(lowerPanel);

      const glassFrame = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.56, 0.03), trimMat);
      glassFrame.position.set(0.55, 1.32, z);
      this.pivot.add(glassFrame);

      const glass = new THREE.Mesh(new THREE.PlaneGeometry(0.54, 0.44), glassMat);
      glass.position.set(0.55, 1.32, side * 0.082);
      if (side < 0) glass.rotation.y = Math.PI;
      this.pivot.add(glass);

      // Mullion cross over door window
      const vBar = new THREE.Mesh(new THREE.BoxGeometry(0.035, 0.48, 0.02), trimMat);
      vBar.position.set(0.55, 1.32, side * 0.085);
      this.pivot.add(vBar);
      const hBar = new THREE.Mesh(new THREE.BoxGeometry(0.58, 0.035, 0.02), trimMat);
      hBar.position.set(0.55, 1.32, side * 0.085);
      this.pivot.add(hBar);

      // Brass doorknob & plate
      const plate = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.18, 0.02), brassMat);
      plate.position.set(0.95, 0.9, side * 0.068);
      this.pivot.add(plate);

      const knob = new THREE.Mesh(new THREE.SphereGeometry(0.042, 14, 12), brassMat);
      knob.position.set(0.95, 0.9, side * 0.1);
      this.pivot.add(knob);
    }
  }

  get prompt() {
    return this.config.locked ? `Locked: ${this.config.lockedMessage}` : 'open';
  }

  update(dt: number) {
    if (this.state !== 'opening') return;
    this.elapsed += dt;
    const t = Math.min(1, this.elapsed / 0.4);
    this.pivot.rotation.y = this.config.rotation - (1 - Math.pow(1 - t, 3)) * Math.PI * 0.52;
    if (t === 1) this.state = 'transitioning';
  }

  async open() {
    if (this.config.locked || this.state !== 'closed') return false;
    this.state = 'opening';
    this.elapsed = 0;
    /* TODO: connect door-creak audio asset. */
    while (this.state === 'opening') await new Promise(r => setTimeout(r, 16));
    return true;
  }

  reset() {
    this.pivot.rotation.y = this.config.rotation;
    this.state = 'closed';
  }
}
