import * as THREE from 'three';
import { getGlowHaloTexture } from '../game/Textures';

export function createStarGeometry(outerRadius = 0.28, innerRadius = 0.12, depth = 0.08): THREE.ExtrudeGeometry {
  const shape = new THREE.Shape();
  const points = 5;
  for (let i = 0; i < points * 2; i++) {
    const r = i % 2 === 0 ? outerRadius : innerRadius;
    const angle = (i * Math.PI) / points + Math.PI / 2;
    const x = Math.cos(angle) * r;
    const y = Math.sin(angle) * r;
    if (i === 0) shape.moveTo(x, y);
    else shape.lineTo(x, y);
  }
  shape.closePath();
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth,
    bevelEnabled: true,
    bevelThickness: 0.03,
    bevelSize: 0.025,
    bevelSegments: 3
  });
  geo.center();
  return geo;
}

export const createStar = (scale = 1) => {
  const mesh = new THREE.Mesh(
    createStarGeometry(0.28 * scale, 0.125 * scale, 0.075 * scale),
    new THREE.MeshStandardMaterial({
      color: 0xffe478,
      emissive: 0xffb830,
      emissiveIntensity: 2.3,
      roughness: 0.22,
      metalness: 0.65
    })
  );
  const halo = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: getGlowHaloTexture('rgba(255,244,185,0.95)', 'rgba(255,200,82,0.42)'),
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending
    })
  );
  halo.scale.set(1.45 * scale, 1.45 * scale, 1);
  mesh.add(halo);
  return mesh;
};
