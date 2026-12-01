import * as THREE from 'three';
import { TOWN_LAYOUT } from '../data/townLayout';
import { FOREST_CONFIG } from '../data/forestConfig';
import forestQuestJson from '../data/quests/forestIngredients.json';
import { HouseLandmark } from '../entities/House';
import { Objective } from '../game/Objectives';

export interface RadarExtras {
  murphPos?: THREE.Vector3;
  ingredientBlips?: Array<{ pos: THREE.Vector3; gathered: boolean }>;
}

export class Radar {
  private readonly radar: HTMLCanvasElement;
  private readonly map: HTMLCanvasElement;
  private readonly radarContext: CanvasRenderingContext2D;
  private readonly mapContext: CanvasRenderingContext2D;
  private fullMap = false;
  private readonly trailBreadcrumbs: Array<[number, number]> = [];
  private lastCrumbX = 0;
  private lastCrumbZ = 0;

  constructor(private readonly landmarks: HouseLandmark[]) {
    this.radar = document.querySelector<HTMLCanvasElement>('#radar')!;
    this.map = document.querySelector<HTMLCanvasElement>('#map')!;
    this.radarContext = this.radar.getContext('2d')!;
    this.mapContext = this.map.getContext('2d')!;
    this.radar.width = this.radar.height = 160;
    this.resizeMap();
    addEventListener('resize', () => this.resizeMap());
  }

  toggleMap() {
    this.fullMap = !this.fullMap;
    this.map.classList.toggle('shown', this.fullMap);
  }

  update(
    position: THREE.Vector3,
    yaw: number,
    objective: Objective,
    target?: THREE.Vector3,
    inCottage = false,
    floor: 'Ground' | 'Loft' = 'Ground',
    inRashiaHouse = false,
    extras?: RadarExtras
  ) {
    // Record faint footprint breadcrumbs when walking outdoors / in Pinewhistle Wood
    if (!inCottage && !inRashiaHouse) {
      if (
        this.trailBreadcrumbs.length === 0 ||
        Math.hypot(position.x - this.lastCrumbX, position.z - this.lastCrumbZ) >= 2.2
      ) {
        this.trailBreadcrumbs.push([position.x, position.z]);
        if (this.trailBreadcrumbs.length > 48) this.trailBreadcrumbs.shift();
        this.lastCrumbX = position.x;
        this.lastCrumbZ = position.z;
      }
    }

    if (this.fullMap) {
      this.drawFullMap(position, yaw, target, inCottage, floor, inRashiaHouse, extras);
      return;
    }
    this.drawRadar(position, yaw, target, inCottage, floor, inRashiaHouse, extras);
  }

  setVisible(visible: boolean) {
    this.radar.classList.toggle('hidden', !visible || this.fullMap);
    if (!visible) this.map.classList.remove('shown');
    else if (this.fullMap) this.map.classList.add('shown');
  }

  private resizeMap() {
    const ratio = Math.min(window.devicePixelRatio || 1, 2);
    this.map.width = Math.floor(window.innerWidth * ratio);
    this.map.height = Math.floor(window.innerHeight * ratio);
    this.mapContext.setTransform(ratio, 0, 0, ratio, 0, 0);
  }

  private drawRadar(
    position: THREE.Vector3,
    yaw: number,
    target: THREE.Vector3 | undefined,
    inCottage: boolean,
    floor: 'Ground' | 'Loft',
    inRashiaHouse = false,
    extras?: RadarExtras
  ) {
    const ctx = this.radarContext;
    const size = 160;
    const center = size / 2;
    const radius = 72;
    ctx.clearRect(0, 0, size, size);
    ctx.save();
    ctx.beginPath();
    ctx.arc(center, center, radius, 0, Math.PI * 2);
    ctx.clip();
    ctx.fillStyle = '#07121ddd';
    ctx.fillRect(0, 0, size, size);
    if (inRashiaHouse) {
      this.drawRashiaInterior(ctx, center, center, 13.5, position, yaw, target, false, extras);
    } else if (inCottage) {
      this.drawInterior(ctx, center, center, 5.2, position, yaw, floor, target);
    } else {
      const scale = 72 / 44;
      this.drawTown(ctx, center, center, scale, yaw, position, false, extras);
      if (target) this.drawObjectiveBlip(ctx, center, center, radius, yaw, position, target, scale);
      this.drawPlayer(ctx, center, center);
    }
    ctx.restore();
    ctx.beginPath();
    ctx.arc(center, center, radius, 0, Math.PI * 2);
    ctx.strokeStyle = '#e8d9ae';
    ctx.lineWidth = 3;
    ctx.stroke();

    if (inCottage || inRashiaHouse || position.z > 89) {
      const label = inRashiaHouse ? "RASHIA'S" : inCottage ? floor.toUpperCase() : 'WOOD';
      ctx.fillStyle = 'rgba(12, 22, 40, 0.9)';
      ctx.strokeStyle = '#e8d9ae';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.roundRect(center - 34, size - 24, 68, 18, 6);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#ffe9ad';
      ctx.font = 'bold 10px sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(label, center, size - 15);
    }
  }

  private drawFullMap(
    position: THREE.Vector3,
    yaw: number,
    target: THREE.Vector3 | undefined,
    inCottage: boolean,
    floor: 'Ground' | 'Loft',
    inRashiaHouse = false,
    extras?: RadarExtras
  ) {
    const ctx = this.mapContext;
    const width = window.innerWidth;
    const height = window.innerHeight;
    ctx.clearRect(0, 0, width, height);
    ctx.fillStyle = '#07101fee';
    ctx.fillRect(0, 0, width, height);
    const scale = Math.min((width - 100) / 132, (height - 100) / 240);
    const centerX = width / 2;
    const centerY = height / 2;
    if (inRashiaHouse) {
      this.drawRashiaInterior(ctx, centerX, centerY, Math.min(width, height) / 10, position, yaw, target, true, extras);
      ctx.fillStyle = '#cfe2f5';
      ctx.font = 'bold 16px sans-serif';
      ctx.textAlign = 'left';
      ctx.fillText("RASHIA'S HOUSE & KITCHEN  |  M to close", 24, 32);
    } else if (inCottage) {
      this.drawInterior(ctx, centerX, centerY, Math.min(width, height) / 22, position, yaw, floor, target);
      ctx.fillStyle = '#ffe9ad';
      ctx.font = 'bold 16px sans-serif';
      ctx.textAlign = 'left';
      ctx.fillText(`ELFIE'S COTTAGE  |  FLOOR: ${floor.toUpperCase()}  |  M to close`, 24, 32);
    } else {
      ctx.save();
      ctx.translate(centerX, centerY);
      ctx.scale(scale, scale);
      ctx.translate(0, -88);
      this.drawWorldMap(ctx, 0, 0, extras);
      const playerX = position.x;
      const playerY = position.z;
      ctx.fillStyle = '#fff';
      ctx.beginPath();
      ctx.arc(playerX, playerY, 1.2, 0, Math.PI * 2);
      ctx.fill();
      if (extras?.murphPos) {
        ctx.fillStyle = '#ff8c38';
        ctx.beginPath();
        ctx.arc(extras.murphPos.x, extras.murphPos.z, 1.0, 0, Math.PI * 2);
        ctx.fill();
      }
      if (target) {
        ctx.fillStyle = '#ffdb69';
        ctx.beginPath();
        ctx.arc(target.x, target.z, 1.5, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
      ctx.fillStyle = '#fff2cd';
      ctx.font = '14px monospace';
      ctx.textAlign = 'left';
      ctx.fillText('PASCHIA & PINEWHISTLE WOOD  |  M to close', 20, 28);
    }
  }

  private mapPoint(x: number, z: number, centerX: number, centerY: number, scale: number, yaw: number, position: THREE.Vector3) {
    const dx = x - position.x;
    const dz = z - position.z;
    return {
      x: centerX + (dx * Math.cos(yaw) - dz * Math.sin(yaw)) * scale,
      y: centerY + (dx * Math.sin(yaw) + dz * Math.cos(yaw)) * scale
    };
  }

  private drawTown(
    ctx: CanvasRenderingContext2D,
    cx: number,
    cy: number,
    scale: number,
    yaw: number,
    position: THREE.Vector3,
    full: boolean,
    extras?: RadarExtras
  ) {
    ctx.save();
    const path = (points: ReadonlyArray<readonly [number, number]>, color: string, width: number) => {
      ctx.beginPath();
      points.forEach(([x, z], i) => {
        const p = this.mapPoint(x, z, cx, cy, scale, yaw, position);
        if (i === 0) ctx.moveTo(p.x, p.y);
        else ctx.lineTo(p.x, p.y);
      });
      ctx.strokeStyle = color;
      ctx.lineWidth = width;
      ctx.stroke();
    };
    path([[0, -4], [0, 62]], '#59646d', 7 * scale);
    path([[0, 27.05], [-38, 27.05]], '#a17a4f', 2.2 * scale);
    path([[-38, 27.05], [0, 27.05], [0, 54], [7, 54], [7, 56.8]], '#a17a4f', 1.4 * scale);
    // Pinewhistle Wood approach + CatmullRomCurve3 loop trail, Winding Frozen River & Frozen Pond!
    path(FOREST_CONFIG.approachPath, '#a6bfcf', 3.4 * scale);
    path(FOREST_CONFIG.loopWaypoints, '#b8d1e0', 3.6 * scale);
    path(FOREST_CONFIG.riverWaypoints, '#5fa6d6', 3.8 * scale);
    const pondP = this.mapPoint(FOREST_CONFIG.stops.frozenPond.center[0], FOREST_CONFIG.stops.frozenPond.center[1], cx, cy, scale, yaw, position);
    ctx.fillStyle = '#6db2de';
    ctx.beginPath();
    ctx.arc(pondP.x, pondP.y, 7.6 * scale, 0, Math.PI * 2);
    ctx.fill();

    // Faint footprint breadcrumb trail of recent player steps
    if (this.trailBreadcrumbs.length > 1) {
      for (let i = 0; i < this.trailBreadcrumbs.length; i++) {
        const [bx, bz] = this.trailBreadcrumbs[i];
        const bp = this.mapPoint(bx, bz, cx, cy, scale, yaw, position);
        const alpha = (i / this.trailBreadcrumbs.length) * 0.45;
        ctx.fillStyle = `rgba(255, 244, 210, ${alpha.toFixed(2)})`;
        ctx.beginPath();
        ctx.arc(bp.x, bp.y, 1.5, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    path([[-56, -26], [56, -26], [56, 204], [-56, 204], [-56, -26]], '#91a5a9', 1.2);
    this.landmarks.forEach(house => {
      const p = this.mapPoint(house.position.x, house.position.z, cx, cy, scale, yaw, position);
      const w = house.footprint.x * scale;
      const d = house.footprint.y * scale;
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(yaw - house.rotation);
      ctx.fillStyle = `#${house.color.toString(16).padStart(6, '0')}`;
      ctx.fillRect(-w / 2, -d / 2, w, d);
      ctx.strokeStyle = '#f1e7c6';
      ctx.lineWidth = full ? 1.2 : .7;
      ctx.strokeRect(-w / 2, -d / 2, w, d);
      ctx.restore();
    });
    const market = this.mapPoint(TOWN_LAYOUT.market[0], TOWN_LAYOUT.market[1], cx, cy, scale, yaw, position);
    ctx.fillStyle = '#918b79';
    ctx.fillRect(market.x - 13 * scale, market.y - 11 * scale, 26 * scale, 22 * scale);
    for (const [x, z] of [[-7.8, 58.6], [7.8, 58.6], [-7.8, 66.8], [7.8, 66.8]]) {
      const p = this.mapPoint(x, z, cx, cy, scale, yaw, position);
      ctx.fillStyle = '#dbb675';
      ctx.fillRect(p.x - 1.7 * scale, p.y - 1.0 * scale, 3.4 * scale, 2.0 * scale);
    }
    this.drawLandmarkIcon(ctx, this.mapPoint(TOWN_LAYOUT.cottage[0], TOWN_LAYOUT.cottage[1], cx, cy, scale, yaw, position), '#ffd57b', 'C', scale);
    this.drawLandmarkIcon(ctx, this.mapPoint(0, 62, cx, cy, scale, yaw, position), '#43b36d', '★', scale);
    this.drawLandmarkIcon(ctx, this.mapPoint(0, 2, cx, cy, scale, yaw, position), '#f2f1e8', 'B', scale);
    this.drawLandmarkIcon(ctx, this.mapPoint(0, 90, cx, cy, scale, yaw, position), '#5ec47a', 'W', scale);

    // Ingredient blips on radar (by easy-mode config: only within 50m!)
    if (forestQuestJson.config.showIngredientBlipsOnRadar && extras?.ingredientBlips) {
      const maxR = forestQuestJson.config.radarBlipRange;
      for (const blip of extras.ingredientBlips) {
        if (blip.gathered) continue;
        if (position.distanceTo(blip.pos) > maxR) continue;
        const bp = this.mapPoint(blip.pos.x, blip.pos.z, cx, cy, scale, yaw, position);
        ctx.fillStyle = '#7bff9a';
        ctx.beginPath();
        ctx.arc(bp.x, bp.y, 3.2, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // Murph live orange companion dot
    if (extras?.murphPos) {
      const mp = this.mapPoint(extras.murphPos.x, extras.murphPos.z, cx, cy, scale, yaw, position);
      ctx.fillStyle = '#ff8c38';
      ctx.beginPath();
      ctx.arc(mp.x, mp.y, 3.4, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  private drawWorldMap(ctx: CanvasRenderingContext2D, x: number, y: number, extras?: RadarExtras) {
    ctx.save();
    ctx.translate(x, y);
    ctx.strokeStyle = '#a9bdc2';
    ctx.lineWidth = .55;
    ctx.strokeRect(-56, -26, 112, 230);
    // Pinewhistle Wood shaded clearing + loop trail + Frozen Pond + Stream + Bridge
    ctx.fillStyle = 'rgba(26, 54, 44, 0.55)';
    ctx.fillRect(-55, 90, 110, 114);
    ctx.strokeStyle = '#b4cee0';
    ctx.lineWidth = 3.8;
    ctx.beginPath();
    FOREST_CONFIG.approachPath.forEach(([px, pz], i) => (i === 0 ? ctx.moveTo(px, pz) : ctx.lineTo(px, pz)));
    ctx.stroke();
    ctx.beginPath();
    FOREST_CONFIG.loopWaypoints.forEach(([px, pz], i) => (i === 0 ? ctx.moveTo(px, pz) : ctx.lineTo(px, pz)));
    ctx.stroke();
    // Frozen Pond
    ctx.fillStyle = '#62a9d6';
    ctx.beginPath();
    ctx.ellipse(
      FOREST_CONFIG.stops.frozenPond.center[0],
      FOREST_CONFIG.stops.frozenPond.center[1],
      FOREST_CONFIG.stops.frozenPond.pondRadiusX,
      FOREST_CONFIG.stops.frozenPond.pondRadiusZ,
      0,
      0,
      Math.PI * 2
    );
    ctx.fill();
    // Winding Frozen River & Wooden Plank Bridge
    ctx.strokeStyle = '#4e96c9';
    ctx.lineWidth = 4.2;
    ctx.beginPath();
    FOREST_CONFIG.riverWaypoints.forEach(([rx, rz], i) => (i === 0 ? ctx.moveTo(rx, rz) : ctx.lineTo(rx, rz)));
    ctx.stroke();
    ctx.fillStyle = '#9e7048';
    ctx.fillRect(-17.8, 175.8, 7.6, 4.4);
    // Faint footprint breadcrumbs on full map
    for (let i = 0; i < this.trailBreadcrumbs.length; i++) {
      const [bx, bz] = this.trailBreadcrumbs[i];
      ctx.fillStyle = `rgba(255, 244, 210, ${((i / Math.max(1, this.trailBreadcrumbs.length)) * 0.5).toFixed(2)})`;
      ctx.beginPath();
      ctx.arc(bx, bz, 0.85, 0, Math.PI * 2);
      ctx.fill();
    }
    // Uncollected forest ingredient blips on full map
    if (extras?.ingredientBlips) {
      for (const blip of extras.ingredientBlips) {
        if (blip.gathered) continue;
        ctx.fillStyle = '#6dff8e';
        ctx.beginPath();
        ctx.arc(blip.pos.x, blip.pos.z, 1.8, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.strokeStyle = '#69757c';
    ctx.lineWidth = TOWN_LAYOUT.road.width;
    ctx.beginPath();
    ctx.moveTo(0, -4);
    ctx.lineTo(0, 62);
    ctx.stroke();
    ctx.strokeStyle = '#aa8352';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.moveTo(0, 27.05);
    ctx.lineTo(-38, 27.05);
    ctx.stroke();
    this.landmarks.forEach(house => {
      ctx.save();
      ctx.translate(house.position.x, house.position.z);
      ctx.rotate(-house.rotation);
      ctx.fillStyle = `#${house.color.toString(16).padStart(6, '0')}`;
      ctx.fillRect(-house.footprint.x / 2, -house.footprint.y / 2, house.footprint.x, house.footprint.y);
      ctx.strokeStyle = '#f1e7c6';
      ctx.lineWidth = .18;
      ctx.strokeRect(-house.footprint.x / 2, -house.footprint.y / 2, house.footprint.x, house.footprint.y);
      ctx.restore();
    });
    ctx.fillStyle = '#8d8776';
    ctx.fillRect(-13, 51, 26, 22);
    for (const [sx, sz] of [[-7.8, 58.6], [7.8, 58.6], [-7.8, 66.8], [7.8, 66.8]]) {
      ctx.fillStyle = '#dab271';
      ctx.fillRect(sx - 1.7, sz - 1.0, 3.4, 2.0);
    }
    ctx.fillStyle = '#ffd57b';
    ctx.beginPath();
    ctx.arc(TOWN_LAYOUT.cottage[0], TOWN_LAYOUT.cottage[1], 1.5, 0, Math.PI * 2);
    ctx.fill();
    // Giant Christmas tree at marketplace center
    ctx.fillStyle = '#339e5c';
    ctx.beginPath();
    ctx.arc(0, 62, 2.4, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ffe06e';
    ctx.beginPath();
    ctx.arc(0, 62, 0.9, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#f2f1e8';
    ctx.beginPath();
    ctx.arc(0, 2, 1.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  private drawLandmarkIcon(ctx: CanvasRenderingContext2D, p: { x: number; y: number }, color: string, label: string, scale: number) {
    const radius = Math.max(2.4, 2.4 * scale);
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(p.x, p.y, radius, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#1c2730';
    ctx.font = `bold ${Math.max(4, radius * 1.5)}px monospace`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(label, p.x, p.y);
  }

  private drawObjectiveBlip(ctx: CanvasRenderingContext2D, cx: number, cy: number, radius: number, yaw: number, position: THREE.Vector3, target: THREE.Vector3, scale: number) {
    const p = this.mapPoint(target.x, target.z, cx, cy, scale, yaw, position);
    const dx = p.x - cx;
    const dy = p.y - cy;
    const distance = Math.hypot(dx, dy);
    if (distance > radius - 9) {
      const angle = Math.atan2(dy, dx);
      const x = cx + Math.cos(angle) * (radius - 9);
      const y = cy + Math.sin(angle) * (radius - 9);
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(angle);
      ctx.fillStyle = '#ffd56c';
      ctx.beginPath();
      ctx.moveTo(7, 0);
      ctx.lineTo(-5, -4);
      ctx.lineTo(-5, 4);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    } else {
      ctx.fillStyle = '#ffd56c';
      ctx.beginPath();
      ctx.arc(p.x, p.y, 3.2, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  private drawPlayer(ctx: CanvasRenderingContext2D, x: number, y: number) {
    ctx.save();
    ctx.translate(x, y);
    ctx.fillStyle = '#e8f7ff';
    ctx.strokeStyle = '#15232d';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(0, -8);
    ctx.lineTo(6, 7);
    ctx.lineTo(0, 4);
    ctx.lineTo(-6, 7);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }

  private drawInterior(
    ctx: CanvasRenderingContext2D,
    cx: number,
    cy: number,
    scale: number,
    position: THREE.Vector3,
    yaw: number,
    floor: 'Ground' | 'Loft',
    target?: THREE.Vector3
  ) {
    const [cotX, cotZ] = TOWN_LAYOUT.cottage;
    const width = 15 * scale;
    const depth = 15 * scale;

    // Cottage footprint (north = +Z is UP on map: mapY = cy - localZ * scale)
    ctx.fillStyle = floor === 'Loft' ? '#3d302b' : '#63493a';
    ctx.fillRect(cx - width / 2, cy - depth / 2, width, depth);
    ctx.strokeStyle = '#e8d4ad';
    ctx.lineWidth = 2.5;
    ctx.strokeRect(cx - width / 2, cy - depth / 2, width, depth);

    const toMap = (lx: number, lz: number) => ({ x: cx + lx * scale, y: cy - lz * scale });

    if (floor === 'Ground') {
      // Kitchen wing (east)
      ctx.fillStyle = '#4e5f5d';
      ctx.fillRect(cx + 2.45 * scale, cy - 2.6 * scale, 4.8 * scale, 5.8 * scale);
      // Living room rug & fireplace (west)
      ctx.fillStyle = '#8b3230';
      ctx.fillRect(cx - 6.0 * scale, cy - 1.0 * scale, 3.6 * scale, 4.4 * scale);
      ctx.fillStyle = '#b95838';
      ctx.fillRect(cx - 7.2 * scale, cy + 0.1 * scale, 0.9 * scale, 2.2 * scale);
      // Dining table (north center)
      ctx.fillStyle = '#8c623d';
      ctx.fillRect(cx - 1.3 * scale, cy - 5.1 * scale, 2.8 * scale, 1.1 * scale);
      // L-shaped staircase (west-north)
      ctx.fillStyle = '#a4774c';
      ctx.fillRect(cx - 7.2 * scale, cy - 7.2 * scale, 1.8 * scale, 5.7 * scale);
      ctx.fillRect(cx - 5.4 * scale, cy - 7.2 * scale, 2.2 * scale, 1.7 * scale);
      // Kitchen hearth & counter
      ctx.fillStyle = '#b95838';
      ctx.fillRect(cx + 3.6 * scale, cy - 2.5 * scale, 2.0 * scale, 0.9 * scale);
      ctx.fillStyle = '#9c7856';
      ctx.fillRect(cx + 6.1 * scale, cy - 2.1 * scale, 1.0 * scale, 4.2 * scale);
      // Hero Tree (centre-right focal point)
      const treeP = toMap(0.35, -0.35);
      ctx.fillStyle = '#25874d';
      ctx.beginPath();
      ctx.arc(treeP.x, treeP.y, 1.65 * scale, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#ffe070';
      ctx.beginPath();
      ctx.arc(treeP.x, treeP.y, 0.45 * scale, 0, Math.PI * 2);
      ctx.fill();
      // Front doorway marker (south)
      ctx.strokeStyle = '#ffd57b';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(cx - 0.8 * scale, cy + depth / 2);
      ctx.lineTo(cx + 0.8 * scale, cy + depth / 2);
      ctx.stroke();
    } else {
      // Second floor (Loft deck overlooking double-height main room)
      ctx.fillStyle = '#785843';
      ctx.fillRect(cx - 5.35 * scale, cy - 7.25 * scale, 12.6 * scale, 4.5 * scale);
      // Railing overlooking the tree below
      ctx.strokeStyle = '#ffe29c';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(cx - 5.35 * scale, cy - 2.75 * scale);
      ctx.lineTo(cx + 7.25 * scale, cy - 2.75 * scale);
      ctx.stroke();
      // Stairwell descent
      ctx.fillStyle = '#4e392c';
      ctx.fillRect(cx - 5.4 * scale, cy - 7.2 * scale, 2.2 * scale, 1.7 * scale);
      // Bedroom bed (east loft)
      ctx.fillStyle = '#9e3438';
      ctx.fillRect(cx + 4.4 * scale, cy - 6.9 * scale, 2.1 * scale, 2.3 * scale);
      // Elf workshop table (north-center loft)
      ctx.fillStyle = '#b4824f';
      ctx.fillRect(cx - 1.5 * scale, cy - 6.9 * scale, 3.8 * scale, 1.1 * scale);
      // Reading nook + telescope (west loft)
      ctx.fillStyle = '#286646';
      ctx.fillRect(cx - 4.7 * scale, cy - 4.9 * scale, 1.0 * scale, 1.0 * scale);
      // Dim Hero Tree visible below railing
      const treeP = toMap(0.35, -0.35);
      ctx.fillStyle = 'rgba(37, 135, 77, 0.42)';
      ctx.beginPath();
      ctx.arc(treeP.x, treeP.y, 1.65 * scale, 0, Math.PI * 2);
      ctx.fill();
    }

    // Objective target blip inside cottage (never shows Sindhu aura — only active objective target)
    if (target) {
      const tp = toMap(target.x - cotX, target.z - cotZ);
      ctx.fillStyle = '#ffd56c';
      ctx.beginPath();
      ctx.arc(tp.x, tp.y, Math.max(3.5, 0.45 * scale), 0, Math.PI * 2);
      ctx.fill();
    }

    // Live rotated player arrow inside the cottage!
    const pp = toMap(position.x - cotX, position.z - cotZ);
    ctx.save();
    ctx.translate(pp.x, pp.y);
    ctx.rotate(-yaw);
    this.drawPlayer(ctx, 0, 0);
    ctx.restore();
  }

  private drawRashiaInterior(
    ctx: CanvasRenderingContext2D,
    cx: number,
    cy: number,
    scale: number,
    position: THREE.Vector3,
    yaw: number,
    target?: THREE.Vector3,
    full = false,
    extras?: RadarExtras
  ) {
    const [ox, , oz] = TOWN_LAYOUT.rashiaHouse.interiorOrigin;
    const s = scale * 0.68;
    const toMap = (lx: number, lz: number) => ({ x: cx + lx * s, y: cy - (lz - 2.4) * s });

    // Bedroom footprint (x in [-2.5, +2.5], z in [-3.0, +3.0])
    const bedTopLeft = toMap(-2.5, 3.0);
    ctx.fillStyle = '#334252';
    ctx.fillRect(bedTopLeft.x, bedTopLeft.y, 5.0 * s, 6.0 * s);
    ctx.strokeStyle = '#b9cce0';
    ctx.lineWidth = 2;
    ctx.strokeRect(bedTopLeft.x, bedTopLeft.y, 5.0 * s, 6.0 * s);

    // Attached North Kitchen Wing (x in [-2.2, +2.2], z in [+3.0, +8.0])
    const kitTopLeft = toMap(-2.2, 8.0);
    ctx.fillStyle = '#4f4030';
    ctx.fillRect(kitTopLeft.x, kitTopLeft.y, 4.4 * s, 5.0 * s);
    ctx.strokeStyle = '#e6d6b5';
    ctx.lineWidth = 2;
    ctx.strokeRect(kitTopLeft.x, kitTopLeft.y, 4.4 * s, 5.0 * s);

    // Clear walking lane tint through middle
    const laneTopLeft = toMap(-0.65, 6.95);
    ctx.fillStyle = 'rgba(226, 199, 157, 0.14)';
    ctx.fillRect(laneTopLeft.x, laneTopLeft.y, 1.55 * s, 3.65 * s);

    // Wide open 2.9m archway seam (x in [-1.25, +1.65], z = +3.0)
    const archL = toMap(-1.25, 3.0);
    ctx.fillStyle = '#4f4030';
    ctx.fillRect(archL.x, archL.y - 2, 2.9 * s, 4);

    // Bedroom furniture: bed, water nightstand, cold hearth
    const bedP = toMap(1.45, 1.25);
    ctx.fillStyle = '#627c98';
    ctx.fillRect(bedP.x - 0.87 * s, bedP.y - 0.52 * s, 1.74 * s, 1.04 * s);
    const nsP = toMap(1.45, -0.12);
    ctx.fillStyle = '#7ba7cc';
    ctx.fillRect(nsP.x - 0.3 * s, nsP.y - 0.3 * s, 0.6 * s, 0.6 * s);
    const hearthP = toMap(0.25, -2.65);
    ctx.fillStyle = '#6c7580';
    ctx.fillRect(hearthP.x - 0.72 * s, hearthP.y - 0.28 * s, 1.44 * s, 0.56 * s);

    // Workflow Triangle Kitchen Stations (synced to rashiaKitchenConfig.ts):
    // 1. North Prep Counter (centered Board + Mortar on RIGHT)
    const prepP = toMap(0.08, 7.42);
    ctx.fillStyle = '#dcc094';
    ctx.fillRect(prepP.x - 1.08 * s, prepP.y - 0.37 * s, 2.16 * s, 0.74 * s);
    // 2. NW Sage-Green Pantry
    const pantryP = toMap(-1.62, 7.48);
    ctx.fillStyle = '#62826c';
    ctx.fillRect(pantryP.x - 0.46 * s, pantryP.y - 0.29 * s, 0.92 * s, 0.58 * s);
    // 3. NE Water Bucket on Stool + Lidded Water Barrel beside it
    const waterP = toMap(1.62, 6.92);
    ctx.fillStyle = '#5da4d6';
    ctx.beginPath();
    ctx.arc(waterP.x, waterP.y, 0.28 * s, 0, Math.PI * 2);
    ctx.fill();
    const barrelP = toMap(1.68, 7.58);
    ctx.fillStyle = '#735032';
    ctx.beginPath();
    ctx.arc(barrelP.x, barrelP.y, 0.29 * s, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#9bbcd8';
    ctx.lineWidth = 1.2;
    ctx.stroke();
    // 4. East Stove + Bright Red Pot + Spoon Rail LEFT of stove + Wood Box RIGHT of stove
    const stoveP = toMap(1.62, 5.52);
    ctx.fillStyle = '#252a33';
    ctx.fillRect(stoveP.x - 0.42 * s, stoveP.y - 0.59 * s, 0.84 * s, 1.18 * s);
    const potP = toMap(1.46, 5.42);
    ctx.fillStyle = '#dc2222';
    ctx.beginPath();
    ctx.arc(potP.x, potP.y, 0.24 * s, 0, Math.PI * 2);
    ctx.fill();
    const woodP = toMap(1.72, 4.46);
    ctx.fillStyle = '#8b623c';
    ctx.fillRect(woodP.x - 0.29 * s, woodP.y - 0.36 * s, 0.58 * s, 0.72 * s);
    // 5. West Walnut Serving Table
    const tblP = toMap(-1.42, 4.92);
    ctx.fillStyle = '#785a40';
    ctx.fillRect(tblP.x - 0.42 * s, tblP.y - 0.62 * s, 0.84 * s, 1.24 * s);

    // Labelled station icons on Full Map (M) & compact initials on mini-radar
    const drawStationBadge = (lx: number, lz: number, shortTxt: string, fullTxt: string, color: string) => {
      const p = toMap(lx, lz);
      ctx.save();
      ctx.font = full ? 'bold 11.5px sans-serif' : 'bold 8px sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      if (full) {
        const wText = ctx.measureText(fullTxt).width + 10;
        ctx.fillStyle = 'rgba(14, 20, 30, 0.86)';
        ctx.strokeStyle = color;
        ctx.lineWidth = 1.3;
        ctx.beginPath();
        ctx.roundRect(p.x - wText / 2, p.y - 9.5, wText, 19, 5);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#f8f0dc';
        ctx.fillText(fullTxt, p.x, p.y);
      } else {
        ctx.fillStyle = '#fff7e6';
        ctx.fillText(shortTxt, p.x, p.y);
      }
      ctx.restore();
    };
    drawStationBadge(1.46, 5.42, 'S', 'STOVE & POT', '#dc4a3a');
    drawStationBadge(1.62, 6.92, 'W', 'BUCKET', '#6ec8ff');
    drawStationBadge(-0.06, 7.38, 'B', 'BOARD', '#e8c488');
    if (full) {
      drawStationBadge(1.68, 7.58, '', 'BARREL', '#8ec4e8');
      drawStationBadge(0.86, 7.42, 'M', 'MORTAR', '#7ce098');
      drawStationBadge(1.98, 6.38, '', 'SPOON RAIL', '#e0ab66');
      drawStationBadge(-1.62, 7.48, '', 'PANTRY', '#82b592');
      drawStationBadge(-1.42, 4.92, 'T', 'TABLE', '#e8d49c');
      drawStationBadge(1.72, 4.46, '', 'WOODBOX', '#c8945c');
      drawStationBadge(1.45, 1.25, '', "RASHIA'S BED", '#a4c8e8');
    } else {
      drawStationBadge(-1.42, 4.92, 'T', 'TABLE', '#e8d49c');
    }

    // Murph live orange dot inside Rashia's house (e.g., sitting at bedside!)
    if (extras?.murphPos) {
      const mp = toMap(extras.murphPos.x - ox, extras.murphPos.z - oz);
      ctx.fillStyle = '#ff9238';
      ctx.beginPath();
      ctx.arc(mp.x, mp.y, full ? 6.5 : 3.2, 0, Math.PI * 2);
      ctx.fill();
      if (full) {
        ctx.fillStyle = '#ffd9a8';
        ctx.font = 'bold 11px sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText('MURPH', mp.x, mp.y - 12);
      }
    }

    // Front Exit Door marker on bedroom west wall (local x=-2.5, z=-0.45)
    const doorP = toMap(-2.5, -0.45);
    ctx.strokeStyle = '#ffd57b';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(doorP.x, doorP.y - 0.55 * s);
    ctx.lineTo(doorP.x, doorP.y + 0.55 * s);
    ctx.stroke();

    // Active-step objective target pulsing blip inside Rashia's house / kitchen
    if (target) {
      const tp = toMap(target.x - ox, target.z - oz);
      ctx.strokeStyle = '#ffe585';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(tp.x, tp.y, Math.max(6, 0.42 * s), 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = '#ffd56c';
      ctx.beginPath();
      ctx.arc(tp.x, tp.y, Math.max(3.5, 0.24 * s), 0, Math.PI * 2);
      ctx.fill();
    }

    // Live rotated player arrow
    const pp = toMap(position.x - ox, position.z - oz);
    ctx.save();
    ctx.translate(pp.x, pp.y);
    ctx.rotate(-yaw);
    this.drawPlayer(ctx, 0, 0);
    ctx.restore();
  }
}
