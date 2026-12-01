import * as THREE from 'three';

export interface RashiaHouseAnchors {
  origin: THREE.Vector3;
  width: number;
  depth: number;
  height: number;
  bed: THREE.Vector3;
  nightstand: THREE.Vector3;
  hearth: THREE.Vector3;
  doorSpawn: THREE.Vector3;
  rashiaSceneCenter: THREE.Vector3;
  rashiaSceneSize: THREE.Vector3;
  isInsideRashiaZone(pos: THREE.Vector3): boolean;
}

/**
 * Single-room 5m x 6m cottage interior anchors for Rashia's House.
 * Local coordinates: x in [-2.5, +2.5], z in [-3.0, +3.0], low beamed ceiling at y = 2.95m.
 */
export function getRashiaHouseAnchors(originTuple: readonly [number, number, number]): RashiaHouseAnchors {
  const ox = originTuple[0];
  const oy = originTuple[1];
  const oz = originTuple[2];
  const width = 5.0;
  const depth = 6.0;
  const height = 2.95;

  const bed = new THREE.Vector3(ox + 1.45, oy + 0.08, oz + 1.25);
  const nightstand = new THREE.Vector3(ox + 1.45, oy + 0.08, oz - 0.12);
  const hearth = new THREE.Vector3(ox + 0.25, oy + 0.08, oz - 2.65);
  const doorSpawn = new THREE.Vector3(ox - 1.55, oy + 1.68, oz - 0.45);
  const rashiaSceneCenter = new THREE.Vector3(ox + 0.35, oy + 1.2, oz + 0.55);
  const rashiaSceneSize = new THREE.Vector3(3.4, 2.4, 3.8);

  return {
    origin: new THREE.Vector3(ox, oy, oz),
    width,
    depth,
    height,
    bed,
    nightstand,
    hearth,
    doorSpawn,
    rashiaSceneCenter,
    rashiaSceneSize,
    isInsideRashiaZone(pos: THREE.Vector3) {
      return (
        Math.abs(pos.x - rashiaSceneCenter.x) <= rashiaSceneSize.x * 0.5 &&
        Math.abs(pos.z - rashiaSceneCenter.z) <= rashiaSceneSize.z * 0.5
      );
    }
  };
}

