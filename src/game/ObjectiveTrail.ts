import * as THREE from 'three';
import { ObjectiveId } from './Objectives';

type PathPoint = readonly [number, number, number];

const paths: Partial<Record<ObjectiveId, PathPoint[]>> = {
  cottage: [[0, 0.12, 1.5], [0, 0.12, 27.05], [-38, 0.12, 27.05]],
  'buy-ingredients': [[-38, 0.12, 27.05], [0, 0.12, 27.05], [0, 0.12, 54], [7, 0.12, 54], [7, 0.12, 56.8]],
  'deliver-ingredients': [[7, 0.12, 56.8], [7, 0.12, 54], [0, 0.12, 54], [0, 0.12, 27.05], [-38, 0.12, 27.05]],
  'p2-go-rashia': [[0, 0.12, 54], [0, 0.12, 22], [5.4, 0.12, 22]],
  'p2-tell-shopkeeper': [[5.4, 0.12, 22], [0, 0.12, 22], [0, 0.12, 54], [7, 0.12, 54], [7, 0.12, 56.8]],
  'p2-gather-ingredients': [[7, 0.12, 56.8], [5.5, 0.12, 68], [0, 0.12, 71.5], [0, 0.12, 82], [0, 0.12, 90], [0, 0.12, 102]],
  'p2-cook-soup': [[0, 0.12, 90], [0, 0.12, 72], [0, 0.12, 52], [0, 0.12, 22], [5.4, 0.12, 22]]
};

export class ObjectiveTrail {
  private readonly line: THREE.Line;
  private readonly motes: THREE.InstancedMesh;
  private readonly footprints: THREE.InstancedMesh;
  private readonly dummy = new THREE.Object3D();
  private age = 0;
  private objective?: ObjectiveId;
  private route: THREE.Vector3[] = [];

  constructor(scene: THREE.Scene) {
    this.line = new THREE.Line(
      new THREE.BufferGeometry(),
      new THREE.LineBasicMaterial({ color: 0xffd06a, transparent: true, opacity: 0.45 })
    );
    this.line.frustumCulled = false;
    scene.add(this.line);
    this.motes = new THREE.InstancedMesh(
      new THREE.SphereGeometry(0.075, 6, 5),
      new THREE.MeshBasicMaterial({ color: 0xffd477, transparent: true, opacity: 0.85 }),
      64
    );
    this.motes.frustumCulled = false;
    scene.add(this.motes);
    this.footprints = new THREE.InstancedMesh(
      new THREE.BoxGeometry(0.12, 0.025, 0.24),
      new THREE.MeshBasicMaterial({ color: 0xf1d49a, transparent: true, opacity: 0.7 }),
      192
    );
    this.footprints.frustumCulled = false;
    scene.add(this.footprints);
  }

  setObjective(id: ObjectiveId) {
    if (this.objective === id) return;
    this.objective = id;
    const path = paths[id];
    this.line.visible = Boolean(path);
    this.motes.visible = Boolean(path);
    this.footprints.visible = Boolean(path);
    if (!path) {
      this.route = [];
      return;
    }
    const points = path.map(([x, y, z]) => new THREE.Vector3(x, y, z));
    this.route = points;
    this.line.geometry.dispose();
    this.line.geometry = new THREE.BufferGeometry().setFromPoints(points);
    this.updateMotes(points);
    this.updateFootprints(points);
  }

  setVisible(visible: boolean) {
    const hasRoute = this.route.length > 0;
    this.line.visible = visible && hasRoute;
    this.motes.visible = visible && hasRoute;
    this.footprints.visible = visible && hasRoute;
  }

  update(dt: number) {
    this.age += dt;
    if (!this.route.length) return;
    this.updateMotes(this.route);
  }

  private updateFootprints(points: THREE.Vector3[]) {
    const segments = points.slice(1).map((point, index) => ({
      start: points[index],
      end: point,
      length: points[index].distanceTo(point)
    }));
    const total = segments.reduce((sum, segment) => sum + segment.length, 0);
    const pairCount = Math.min(96, Math.floor(total / 0.85));
    for (let pair = 0; pair < 96; pair++) {
      for (let side = 0; side < 2; side++) {
        const index = pair * 2 + side;
        if (pair >= pairCount) {
          this.dummy.scale.setScalar(0);
          this.dummy.updateMatrix();
          this.footprints.setMatrixAt(index, this.dummy.matrix);
          continue;
        }
        let along = Math.min(total, pair * 0.85 + side * 0.34);
        let segment = segments[segments.length - 1];
        for (const candidate of segments) {
          if (along <= candidate.length) {
            segment = candidate;
            break;
          }
          along -= candidate.length;
        }
        const direction = segment.end.clone().sub(segment.start).normalize();
        const position = segment.start.clone().lerp(segment.end, segment.length ? along / segment.length : 0);
        position.x += direction.z * (side ? 0.12 : -0.12);
        position.z -= direction.x * (side ? 0.12 : -0.12);
        this.dummy.position.copy(position);
        this.dummy.position.y = 0.04;
        this.dummy.rotation.set(0, Math.atan2(direction.x, direction.z), 0);
        this.dummy.scale.set(1, 1, 1);
        this.dummy.updateMatrix();
        this.footprints.setMatrixAt(index, this.dummy.matrix);
      }
    }
    this.footprints.instanceMatrix.needsUpdate = true;
  }

  private updateMotes(points: THREE.Vector3[]) {
    const segments = points.slice(1).map((point, index) => ({
      start: points[index],
      end: point,
      length: points[index].distanceTo(point)
    }));
    const total = segments.reduce((sum, segment) => sum + segment.length, 0);
    for (let i = 0; i < this.motes.count; i++) {
      const progress = ((i / this.motes.count + this.age * 0.035) % 1) * total;
      let segment = segments[0];
      let along = progress;
      for (const candidate of segments) {
        if (along <= candidate.length) {
          segment = candidate;
          break;
        }
        along -= candidate.length;
      }
      this.dummy.position.lerpVectors(segment.start, segment.end, segment.length ? along / segment.length : 0);
      this.dummy.position.y += 0.08 + Math.sin(this.age * 2 + i) * 0.035;
      const scale = 0.65 + (Math.sin(this.age * 3 + i * 0.8) + 1) * 0.3;
      this.dummy.scale.setScalar(scale);
      this.dummy.updateMatrix();
      this.motes.setMatrixAt(i, this.dummy.matrix);
    }
    this.motes.instanceMatrix.needsUpdate = true;
  }
}
