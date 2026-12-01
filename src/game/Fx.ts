import * as THREE from 'three';

export const fade = async (element: HTMLElement, visible: boolean, ms = 650) => {
  element.style.transition = `opacity ${ms}ms`;
  element.style.opacity = visible ? '1' : '0';
  await new Promise(r => setTimeout(r, ms));
};

export class DullTownEffect {
  active = false;
  apply(scene: THREE.Scene, canvas: HTMLElement) {
    this.active = true;
    scene.fog = new THREE.Fog(0x4b535e, 10, 42);
    canvas.classList.add('dull');
  }
  remove(scene: THREE.Scene, canvas: HTMLElement, defaultFog: THREE.Fog | null = null) {
    this.active = false;
    scene.fog = defaultFog;
    canvas.classList.remove('dull');
  }
}
