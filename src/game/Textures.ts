import * as THREE from 'three';

export interface SurfaceMaps {
  map: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
}

function makeCanvas(width: number, height: number) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d')!;
  return { canvas, ctx };
}

function createRandom(seed: number) {
  let state = seed >>> 0;
  return () => {
    state = (state * 1664525 + 1013904223) >>> 0;
    return state / 4294967296;
  };
}

function finalizeTexture(
  canvas: HTMLCanvasElement,
  repeatX: number,
  repeatY: number,
  isColor = true
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.anisotropy = 8;
  tex.colorSpace = isColor ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.needsUpdate = true;
  return tex;
}

const surfaceCache = new Map<string, SurfaceMaps>();
const textureCache = new Map<string, THREE.CanvasTexture>();

export function getSnowMaps(repeatX = 24, repeatY = 24): SurfaceMaps {
  const key = `snow-${repeatX}-${repeatY}`;
  const cached = surfaceCache.get(key);
  if (cached) return cached;

  const size = 256;
  const color = makeCanvas(size, size);
  const bump = makeCanvas(size, size);
  const rand = createRandom(1024);

  color.ctx.fillStyle = '#e7eff8';
  color.ctx.fillRect(0, 0, size, size);
  bump.ctx.fillStyle = '#808080';
  bump.ctx.fillRect(0, 0, size, size);

  for (let i = 0; i < 420; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const r = 6 + rand() * 24;
    const bright = rand() > 0.45;
    const grad = color.ctx.createRadialGradient(x, y, 0, x, y, r);
    grad.addColorStop(0, bright ? 'rgba(255,255,255,0.22)' : 'rgba(180,202,226,0.16)');
    grad.addColorStop(1, 'rgba(255,255,255,0)');
    color.ctx.fillStyle = grad;
    color.ctx.beginPath();
    color.ctx.arc(x, y, r, 0, Math.PI * 2);
    color.ctx.fill();

    const bGrad = bump.ctx.createRadialGradient(x, y, 0, x, y, r);
    bGrad.addColorStop(0, bright ? 'rgba(220,220,220,0.25)' : 'rgba(65,65,65,0.22)');
    bGrad.addColorStop(1, 'rgba(128,128,128,0)');
    bump.ctx.fillStyle = bGrad;
    bump.ctx.beginPath();
    bump.ctx.arc(x, y, r, 0, Math.PI * 2);
    bump.ctx.fill();
  }

  // Subtle crystalline snow sparkles
  for (let i = 0; i < 650; i++) {
    const x = rand() * size;
    const y = rand() * size;
    color.ctx.fillStyle = rand() > 0.35 ? 'rgba(255,255,255,0.75)' : 'rgba(204,225,248,0.45)';
    color.ctx.fillRect(x, y, 1.5, 1.5);
  }

  const maps = {
    map: finalizeTexture(color.canvas, repeatX, repeatY, true),
    bumpMap: finalizeTexture(bump.canvas, repeatX, repeatY, false)
  };
  surfaceCache.set(key, maps);
  return maps;
}

export function getCobbleMaps(repeatX = 3, repeatY = 24, snowDust = 0.22): SurfaceMaps {
  const key = `cobble-${repeatX}-${repeatY}-${snowDust}`;
  const cached = surfaceCache.get(key);
  if (cached) return cached;

  const size = 256;
  const color = makeCanvas(size, size);
  const bump = makeCanvas(size, size);
  const rand = createRandom(4099);

  color.ctx.fillStyle = '#3c4654';
  color.ctx.fillRect(0, 0, size, size);
  bump.ctx.fillStyle = '#2a2a2a';
  bump.ctx.fillRect(0, 0, size, size);

  const rows = 8;
  const cols = 6;
  const rowH = size / rows;
  const colW = size / cols;

  for (let r = 0; r < rows; r++) {
    const offset = (r % 2) * (colW * 0.5);
    for (let c = -1; c <= cols; c++) {
      const x = c * colW + offset + 3;
      const y = r * rowH + 3;
      const w = colW - 6;
      const h = rowH - 6;
      const shade = 86 + Math.floor(rand() * 34);
      const warm = Math.floor((rand() - 0.5) * 14);
      color.ctx.fillStyle = `rgb(${shade + warm}, ${shade + 4}, ${shade + 14})`;
      color.ctx.beginPath();
      color.ctx.roundRect(x, y, w, h, 5);
      color.ctx.fill();

      const bVal = 155 + Math.floor(rand() * 75);
      bump.ctx.fillStyle = `rgb(${bVal},${bVal},${bVal})`;
      bump.ctx.beginPath();
      bump.ctx.roundRect(x + 1, y + 1, w - 2, h - 2, 4);
      bump.ctx.fill();

      if (rand() < snowDust) {
        color.ctx.fillStyle = 'rgba(225,236,247,0.34)';
        color.ctx.beginPath();
        color.ctx.roundRect(x + 2, y + 2, w * 0.65, h * 0.45, 3);
        color.ctx.fill();
      }
    }
  }

  // Snow dust in seams
  for (let i = 0; i < 420; i++) {
    color.ctx.fillStyle = 'rgba(220,234,248,0.22)';
    color.ctx.fillRect(rand() * size, rand() * size, 3, 2);
  }

  const maps = {
    map: finalizeTexture(color.canvas, repeatX, repeatY, true),
    bumpMap: finalizeTexture(bump.canvas, repeatX, repeatY, false)
  };
  surfaceCache.set(key, maps);
  return maps;
}

export function getWoodMaps(repeatX = 2, repeatY = 2): SurfaceMaps {
  const key = `wood-${repeatX}-${repeatY}`;
  const cached = surfaceCache.get(key);
  if (cached) return cached;

  const size = 256;
  const color = makeCanvas(size, size);
  const bump = makeCanvas(size, size);
  const rand = createRandom(7711);

  color.ctx.fillStyle = '#cfbfa9';
  color.ctx.fillRect(0, 0, size, size);
  bump.ctx.fillStyle = '#909090';
  bump.ctx.fillRect(0, 0, size, size);

  const planks = 8;
  const plankH = size / planks;
  for (let i = 0; i < planks; i++) {
    const y = i * plankH;
    const tone = 195 + Math.floor(rand() * 32);
    color.ctx.fillStyle = `rgb(${tone}, ${tone - 12}, ${tone - 26})`;
    color.ctx.fillRect(0, y + 1, size, plankH - 2);

    // Fine wood grain lines
    for (let g = 0; g < 16; g++) {
      const gy = y + 2 + rand() * (plankH - 4);
      color.ctx.strokeStyle = rand() > 0.5 ? 'rgba(95,68,45,0.14)' : 'rgba(255,244,226,0.12)';
      color.ctx.lineWidth = 1;
      color.ctx.beginPath();
      color.ctx.moveTo(0, gy);
      color.ctx.bezierCurveTo(size * 0.33, gy + (rand() - 0.5) * 4, size * 0.66, gy + (rand() - 0.5) * 4, size, gy);
      color.ctx.stroke();

      bump.ctx.strokeStyle = 'rgba(110,110,110,0.22)';
      bump.ctx.beginPath();
      bump.ctx.moveTo(0, gy);
      bump.ctx.lineTo(size, gy);
      bump.ctx.stroke();
    }

    // Plank seam
    color.ctx.fillStyle = 'rgba(42,28,18,0.48)';
    color.ctx.fillRect(0, y, size, 2);
    bump.ctx.fillStyle = '#202020';
    bump.ctx.fillRect(0, y, size, 2.5);
  }

  const maps = {
    map: finalizeTexture(color.canvas, repeatX, repeatY, true),
    bumpMap: finalizeTexture(bump.canvas, repeatX, repeatY, false)
  };
  surfaceCache.set(key, maps);
  return maps;
}

export function getShingleMaps(repeatX = 4, repeatY = 3): SurfaceMaps {
  const key = `shingle-${repeatX}-${repeatY}`;
  const cached = surfaceCache.get(key);
  if (cached) return cached;

  const size = 256;
  const color = makeCanvas(size, size);
  const bump = makeCanvas(size, size);
  const rand = createRandom(9133);

  color.ctx.fillStyle = '#b9b9bc';
  color.ctx.fillRect(0, 0, size, size);
  bump.ctx.fillStyle = '#505050';
  bump.ctx.fillRect(0, 0, size, size);

  const rows = 8;
  const cols = 8;
  const rh = size / rows;
  const cw = size / cols;

  for (let r = 0; r < rows; r++) {
    const shift = (r % 2) * (cw * 0.5);
    for (let c = -1; c <= cols; c++) {
      const x = c * cw + shift;
      const y = r * rh;
      const v = 182 + Math.floor(rand() * 44);
      const grad = color.ctx.createLinearGradient(x, y, x, y + rh);
      grad.addColorStop(0, `rgb(${v - 22},${v - 22},${v - 20})`);
      grad.addColorStop(1, `rgb(${v + 12},${v + 12},${v + 14})`);
      color.ctx.fillStyle = grad;
      color.ctx.fillRect(x + 1, y + 1, cw - 2, rh - 2);
      color.ctx.strokeStyle = 'rgba(24,26,32,0.45)';
      color.ctx.lineWidth = 1.5;
      color.ctx.strokeRect(x + 1, y + 1, cw - 2, rh - 2);

      const bGrad = bump.ctx.createLinearGradient(x, y, x, y + rh);
      bGrad.addColorStop(0, '#555555');
      bGrad.addColorStop(1, '#dedede');
      bump.ctx.fillStyle = bGrad;
      bump.ctx.fillRect(x + 1, y + 1, cw - 2, rh - 2);
    }
  }

  const maps = {
    map: finalizeTexture(color.canvas, repeatX, repeatY, true),
    bumpMap: finalizeTexture(bump.canvas, repeatX, repeatY, false)
  };
  surfaceCache.set(key, maps);
  return maps;
}

export function getStoneWallMaps(repeatX = 2, repeatY = 2): SurfaceMaps {
  const key = `stonewall-${repeatX}-${repeatY}`;
  const cached = surfaceCache.get(key);
  if (cached) return cached;

  const size = 256;
  const color = makeCanvas(size, size);
  const bump = makeCanvas(size, size);
  const rand = createRandom(5151);

  color.ctx.fillStyle = '#9e9c96';
  color.ctx.fillRect(0, 0, size, size);
  bump.ctx.fillStyle = '#2d2d2d';
  bump.ctx.fillRect(0, 0, size, size);

  const rows = 7;
  const rh = size / rows;
  for (let r = 0; r < rows; r++) {
    let x = -(rand() * 18);
    while (x < size) {
      const w = 30 + rand() * 34;
      const v = 175 + Math.floor(rand() * 52);
      color.ctx.fillStyle = `rgb(${v},${v - 2},${v - 6})`;
      color.ctx.beginPath();
      color.ctx.roundRect(x + 2, r * rh + 2, w - 4, rh - 4, 4);
      color.ctx.fill();

      const bv = 145 + Math.floor(rand() * 80);
      bump.ctx.fillStyle = `rgb(${bv},${bv},${bv})`;
      bump.ctx.beginPath();
      bump.ctx.roundRect(x + 3, r * rh + 3, w - 6, rh - 6, 3);
      bump.ctx.fill();
      x += w;
    }
  }

  const maps = {
    map: finalizeTexture(color.canvas, repeatX, repeatY, true),
    bumpMap: finalizeTexture(bump.canvas, repeatX, repeatY, false)
  };
  surfaceCache.set(key, maps);
  return maps;
}

export function getBrickMaps(repeatX = 3, repeatY = 2): SurfaceMaps {
  const key = `brick-${repeatX}-${repeatY}`;
  const cached = surfaceCache.get(key);
  if (cached) return cached;

  const size = 256;
  const color = makeCanvas(size, size);
  const bump = makeCanvas(size, size);
  const rand = createRandom(3311);

  color.ctx.fillStyle = '#b9b1a5';
  color.ctx.fillRect(0, 0, size, size);
  bump.ctx.fillStyle = '#333333';
  bump.ctx.fillRect(0, 0, size, size);

  const rows = 10;
  const cols = 5;
  const rh = size / rows;
  const cw = size / cols;

  for (let r = 0; r < rows; r++) {
    const shift = (r % 2) * (cw * 0.5);
    for (let c = -1; c <= cols; c++) {
      const x = c * cw + shift;
      const y = r * rh;
      const v = 195 + Math.floor(rand() * 42);
      color.ctx.fillStyle = `rgb(${v},${v - 14},${v - 20})`;
      color.ctx.fillRect(x + 2, y + 2, cw - 4, rh - 4);
      const bv = 165 + Math.floor(rand() * 55);
      bump.ctx.fillStyle = `rgb(${bv},${bv},${bv})`;
      bump.ctx.fillRect(x + 2, y + 2, cw - 4, rh - 4);
    }
  }

  const maps = {
    map: finalizeTexture(color.canvas, repeatX, repeatY, true),
    bumpMap: finalizeTexture(bump.canvas, repeatX, repeatY, false)
  };
  surfaceCache.set(key, maps);
  return maps;
}

export function getPlasterMaps(repeatX = 2, repeatY = 2): SurfaceMaps {
  const key = `plaster-${repeatX}-${repeatY}`;
  const cached = surfaceCache.get(key);
  if (cached) return cached;

  const size = 256;
  const color = makeCanvas(size, size);
  const bump = makeCanvas(size, size);
  const rand = createRandom(8842);

  color.ctx.fillStyle = '#eae5dc';
  color.ctx.fillRect(0, 0, size, size);
  bump.ctx.fillStyle = '#808080';
  bump.ctx.fillRect(0, 0, size, size);

  for (let i = 0; i < 650; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const r = 3 + rand() * 14;
    const light = rand() > 0.5;
    color.ctx.fillStyle = light ? 'rgba(255,255,255,0.08)' : 'rgba(130,115,100,0.08)';
    color.ctx.beginPath();
    color.ctx.arc(x, y, r, 0, Math.PI * 2);
    color.ctx.fill();

    bump.ctx.fillStyle = light ? 'rgba(170,170,170,0.16)' : 'rgba(90,90,90,0.16)';
    bump.ctx.beginPath();
    bump.ctx.arc(x, y, r, 0, Math.PI * 2);
    bump.ctx.fill();
  }

  const maps = {
    map: finalizeTexture(color.canvas, repeatX, repeatY, true),
    bumpMap: finalizeTexture(bump.canvas, repeatX, repeatY, false)
  };
  surfaceCache.set(key, maps);
  return maps;
}

export function getPineMaps(repeatX = 2, repeatY = 2): SurfaceMaps {
  const key = `pine-${repeatX}-${repeatY}`;
  const cached = surfaceCache.get(key);
  if (cached) return cached;

  const size = 256;
  const color = makeCanvas(size, size);
  const bump = makeCanvas(size, size);
  const rand = createRandom(6201);

  color.ctx.fillStyle = '#214d37';
  color.ctx.fillRect(0, 0, size, size);
  bump.ctx.fillStyle = '#606060';
  bump.ctx.fillRect(0, 0, size, size);

  for (let i = 0; i < 1400; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const len = 7 + rand() * 10;
    const angle = (rand() - 0.5) * 1.1 + Math.PI * 0.5;
    const g = 75 + Math.floor(rand() * 55);
    color.ctx.strokeStyle = `rgb(${Math.floor(g * 0.35)}, ${g}, ${Math.floor(g * 0.55)})`;
    color.ctx.lineWidth = 1.6;
    color.ctx.beginPath();
    color.ctx.moveTo(x, y);
    color.ctx.lineTo(x + Math.cos(angle) * len, y + Math.sin(angle) * len);
    color.ctx.stroke();

    const bv = 100 + Math.floor(rand() * 120);
    bump.ctx.strokeStyle = `rgb(${bv},${bv},${bv})`;
    bump.ctx.lineWidth = 1.6;
    bump.ctx.beginPath();
    bump.ctx.moveTo(x, y);
    bump.ctx.lineTo(x + Math.cos(angle) * len, y + Math.sin(angle) * len);
    bump.ctx.stroke();
  }

  // Light frost tips
  for (let i = 0; i < 240; i++) {
    color.ctx.fillStyle = 'rgba(232,244,252,0.22)';
    color.ctx.fillRect(rand() * size, rand() * size, 3, 2);
  }

  const maps = {
    map: finalizeTexture(color.canvas, repeatX, repeatY, true),
    bumpMap: finalizeTexture(bump.canvas, repeatX, repeatY, false)
  };
  surfaceCache.set(key, maps);
  return maps;
}

export function getStripedAwningTexture(colorA: string, colorB: string): THREE.CanvasTexture {
  const key = `awning-${colorA}-${colorB}`;
  const cached = textureCache.get(key);
  if (cached) return cached;

  const { canvas, ctx } = makeCanvas(256, 256);
  const stripes = 8;
  const sw = 256 / stripes;
  for (let i = 0; i < stripes; i++) {
    ctx.fillStyle = i % 2 === 0 ? colorA : colorB;
    ctx.fillRect(i * sw, 0, sw, 256);
  }
  // Subtle woven fabric texture
  ctx.fillStyle = 'rgba(0,0,0,0.06)';
  for (let y = 0; y < 256; y += 4) ctx.fillRect(0, y, 256, 1);

  const tex = finalizeTexture(canvas, 1, 1, true);
  textureCache.set(key, tex);
  return tex;
}

export function getWarmWindowTexture(): THREE.CanvasTexture {
  const key = 'warm-window';
  const cached = textureCache.get(key);
  if (cached) return cached;

  const { canvas, ctx } = makeCanvas(128, 128);
  const grad = ctx.createRadialGradient(64, 58, 6, 64, 64, 78);
  grad.addColorStop(0, '#fff7cc');
  grad.addColorStop(0.42, '#ffd670');
  grad.addColorStop(0.82, '#e39638');
  grad.addColorStop(1, '#9f5722');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 128, 128);

  // Subtle cozy interior drapes silhouette
  ctx.fillStyle = 'rgba(110, 44, 24, 0.24)';
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(34, 0);
  ctx.quadraticCurveTo(18, 64, 26, 128);
  ctx.lineTo(0, 128);
  ctx.closePath();
  ctx.fill();

  ctx.beginPath();
  ctx.moveTo(128, 0);
  ctx.lineTo(94, 0);
  ctx.quadraticCurveTo(110, 64, 102, 128);
  ctx.lineTo(128, 128);
  ctx.closePath();
  ctx.fill();

  // Frosted winter corners
  const frost = ctx.createLinearGradient(0, 100, 0, 128);
  frost.addColorStop(0, 'rgba(235,245,255,0)');
  frost.addColorStop(1, 'rgba(235,245,255,0.42)');
  ctx.fillStyle = frost;
  ctx.fillRect(0, 96, 128, 32);

  const tex = finalizeTexture(canvas, 1, 1, true);
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  textureCache.set(key, tex);
  return tex;
}

export function getGlowHaloTexture(inner = 'rgba(255,232,150,0.95)', mid = 'rgba(255,190,74,0.34)'): THREE.CanvasTexture {
  const key = `halo-${inner}-${mid}`;
  const cached = textureCache.get(key);
  if (cached) return cached;

  const { canvas, ctx } = makeCanvas(128, 128);
  const grad = ctx.createRadialGradient(64, 64, 2, 64, 64, 64);
  grad.addColorStop(0, inner);
  grad.addColorStop(0.32, mid);
  grad.addColorStop(0.7, 'rgba(255,174,60,0.06)');
  grad.addColorStop(1, 'rgba(255,174,60,0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 128, 128);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  textureCache.set(key, tex);
  return tex;
}

export function createSignTexture(
  title: string,
  subtitle?: string,
  bgColor = '#4a2e1d',
  textColor = '#ffefc8',
  borderColor = '#e6bd73'
): THREE.CanvasTexture {
  const { canvas, ctx } = makeCanvas(512, 160);
  const grad = ctx.createLinearGradient(0, 0, 0, 160);
  grad.addColorStop(0, bgColor);
  grad.addColorStop(0.55, bgColor);
  grad.addColorStop(1, '#26150c');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 512, 160);

  // Subtle weathered horizontal plank seams & organic wood grain
  ctx.strokeStyle = 'rgba(20, 10, 4, 0.35)';
  ctx.lineWidth = 2;
  for (const py of [54, 106]) {
    ctx.beginPath();
    ctx.moveTo(0, py);
    ctx.lineTo(512, py);
    ctx.stroke();
  }
  ctx.strokeStyle = 'rgba(255, 235, 200, 0.055)';
  ctx.lineWidth = 1.5;
  for (let y = 10; y < 160; y += 11) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.bezierCurveTo(170, y + ((y % 3) - 1) * 2, 340, y - ((y % 3) - 1) * 2, 512, y);
    ctx.stroke();
  }

  // Carved double border with subtle corner rivets
  ctx.strokeStyle = borderColor;
  ctx.lineWidth = 4.5;
  ctx.strokeRect(10, 10, 492, 140);
  ctx.lineWidth = 1.5;
  ctx.strokeStyle = 'rgba(246, 214, 146, 0.65)';
  ctx.strokeRect(19, 19, 474, 122);

  ctx.fillStyle = borderColor;
  for (const [rx, ry] of [[28, 28], [484, 28], [28, 132], [484, 132]] as [number, number][]) {
    ctx.beginPath();
    ctx.arc(rx, ry, 3.2, 0, Math.PI * 2);
    ctx.fill();
  }

  // Clean storybook typography with Unicode arrows & maxWidth safety (never clips borders!)
  const cleanTitle = title.replace(/->/g, '→').replace(/<-/g, '←');
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.shadowColor = 'rgba(12, 6, 2, 0.72)';
  ctx.shadowBlur = 4;
  ctx.shadowOffsetY = 2;

  ctx.fillStyle = textColor;
  ctx.font = subtitle ? 'bold 40px Georgia, serif' : 'bold 44px Georgia, serif';
  ctx.fillText(cleanTitle, 256, subtitle ? 64 : 82, 436);

  if (subtitle) {
    const cleanSub = subtitle.replace(/->/g, '→').replace(/<-/g, '←');
    ctx.fillStyle = borderColor;
    ctx.font = '600 22px Georgia, serif';
    ctx.fillText(cleanSub, 256, 112, 436);
  }
  ctx.shadowBlur = 0;
  ctx.shadowOffsetY = 0;

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  tex.needsUpdate = true;
  return tex;
}

export type SindhuExpressionRole =
  | 'sindhu'
  | 'sindhu-blink'
  | 'sindhu-happy'
  | 'sindhu-hopeful'
  | 'sindhu-surprised'
  | 'sindhu-worried'
  | 'sindhu-waving'
  | 'sindhu-working'
  | 'sindhu-collapsed';

export type CharacterRole =
  | SindhuExpressionRole
  | 'shopkeeper'
  | 'arthur'
  | 'baker'
  | 'child-red'
  | 'child-blue'
  | 'caroler'
  | 'villager-green'
  | 'villager-purple'
  | 'elder';

function drawTinyStar(ctx: CanvasRenderingContext2D, cx: number, cy: number, r: number, color: string) {
  ctx.fillStyle = color;
  ctx.beginPath();
  for (let i = 0; i < 10; i++) {
    const rad = i % 2 === 0 ? r : r * 0.44;
    const a = (i * Math.PI) / 5 - Math.PI / 2;
    const x = cx + Math.cos(a) * rad;
    const y = cy + Math.sin(a) * rad;
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.closePath();
  ctx.fill();
}

/** High-resolution (384x512) illustrated winter elf sprite for Sindhu across all expression/pose roles. */
function drawSindhuElfSprite(role: SindhuExpressionRole): THREE.CanvasTexture {
  if (role === 'sindhu-collapsed') {
    const { canvas, ctx } = makeCanvas(512, 320);
    // Floor shadow
    const shadow = ctx.createRadialGradient(256, 262, 18, 256, 262, 188);
    shadow.addColorStop(0, 'rgba(8,12,22,0.58)');
    shadow.addColorStop(1, 'rgba(8,12,22,0)');
    ctx.fillStyle = shadow;
    ctx.beginPath();
    ctx.ellipse(256, 262, 188, 36, 0, 0, Math.PI * 2);
    ctx.fill();

    // Red-and-white striped tights + curly-toed elf boots with tiny bells
    for (let s = 0; s < 5; s++) {
      ctx.fillStyle = s % 2 === 0 ? '#c93333' : '#f7f1e3';
      ctx.fillRect(92 + s * 16, 212, 16, 28);
    }
    ctx.fillStyle = '#5a3520';
    ctx.beginPath();
    ctx.roundRect(54, 206, 46, 36, 12);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(54, 212, 14, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#f2cc59';
    ctx.beginPath();
    ctx.arc(46, 204, 6, 0, Math.PI * 2);
    ctx.fill();

    // Green-and-red elf tunic torso with white fur trim & gold belt
    const tunicGrad = ctx.createLinearGradient(150, 145, 340, 245);
    tunicGrad.addColorStop(0, '#2a784c');
    tunicGrad.addColorStop(1, '#1a4f32');
    ctx.fillStyle = tunicGrad;
    ctx.beginPath();
    ctx.ellipse(234, 212, 98, 52, 0.08, 0, Math.PI * 2);
    ctx.fill();
    // Red collar/panel trim + gold belt
    ctx.fillStyle = '#bd3232';
    ctx.beginPath();
    ctx.ellipse(274, 206, 44, 34, 0.12, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#f6f0e2';
    ctx.beginPath();
    ctx.roundRect(142, 184, 18, 62, 8);
    ctx.fill();
    ctx.fillStyle = '#e5bc53';
    ctx.fillRect(216, 164, 16, 94);

    // Knitted scarf
    ctx.fillStyle = '#e5b856';
    ctx.beginPath();
    ctx.ellipse(314, 198, 28, 26, 0.3, 0, Math.PI * 2);
    ctx.fill();

    // Head resting on side with pointed elf ear & curly brown hair with silver stars
    ctx.fillStyle = '#d9a480';
    ctx.beginPath();
    ctx.arc(360, 204, 38, 0, Math.PI * 2);
    ctx.fill();
    // Pointed elf ear
    ctx.beginPath();
    ctx.moveTo(354, 174);
    ctx.lineTo(372, 148);
    ctx.lineTo(378, 178);
    ctx.closePath();
    ctx.fill();
    // Curly brown hair + tiny silver stars
    ctx.fillStyle = '#5c3621';
    for (const [hx, hy, hr] of [[342, 176, 18], [362, 168, 20], [386, 178, 18], [394, 200, 16]] as [number, number, number][]) {
      ctx.beginPath();
      ctx.arc(hx, hy, hr, 0, Math.PI * 2);
      ctx.fill();
    }
    drawTinyStar(ctx, 350, 175, 5, '#e8f1fb');
    drawTinyStar(ctx, 382, 178, 5, '#e8f1fb');

    // Floppy green elf hat with gold star pin & dangling bell
    ctx.fillStyle = '#256c44';
    ctx.beginPath();
    ctx.moveTo(354, 172);
    ctx.quadraticCurveTo(426, 142, 462, 200);
    ctx.quadraticCurveTo(418, 206, 386, 224);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#f5eee0';
    ctx.beginPath();
    ctx.ellipse(368, 194, 14, 38, -0.35, 0, Math.PI * 2);
    ctx.fill();
    drawTinyStar(ctx, 396, 184, 8, '#ffe066');
    ctx.fillStyle = '#f2cc59';
    ctx.beginPath();
    ctx.arc(462, 202, 9, 0, Math.PI * 2);
    ctx.fill();

    // Closed sleeping eyes & rosy cheek
    ctx.fillStyle = 'rgba(226,112,102,0.38)';
    ctx.beginPath();
    ctx.arc(348, 214, 8, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#3a2216';
    ctx.lineWidth = 3.2;
    ctx.beginPath();
    ctx.moveTo(342, 204);
    ctx.quadraticCurveTo(352, 210, 360, 206);
    ctx.moveTo(366, 208);
    ctx.quadraticCurveTo(374, 214, 382, 210);
    ctx.stroke();

    // Arms cradling TWO slightly tipped cups + dark cocoa spill
    ctx.fillStyle = '#276c45';
    ctx.beginPath();
    ctx.roundRect(246, 214, 86, 30, 14);
    ctx.fill();
    ctx.fillStyle = 'rgba(58,28,14,0.88)';
    ctx.beginPath();
    ctx.ellipse(302, 256, 48, 14, 0.08, 0, Math.PI * 2);
    ctx.fill();

    for (const [mx, tilt, starCup] of [[272, -0.38, true], [316, 0.44, false]] as [number, number, boolean][]) {
      ctx.save();
      ctx.translate(mx + 14, 226);
      ctx.rotate(tilt);
      ctx.fillStyle = starCup ? '#f5ebd6' : '#d8b48e';
      ctx.beginPath();
      ctx.roundRect(-14, -17, 28, 34, 6);
      ctx.fill();
      if (starCup) {
        ctx.fillStyle = '#c42e2e';
        ctx.fillRect(-14, -4, 28, 8);
        drawTinyStar(ctx, 0, 0, 5, '#ffe066');
      }
      ctx.strokeStyle = starCup ? '#f5ebd6' : '#d8b48e';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.arc(14, 0, 7, -Math.PI / 2, Math.PI / 2);
      ctx.stroke();
      ctx.fillStyle = '#4e2718';
      ctx.fillRect(-10, -13, 20, 5);
      ctx.restore();
    }

    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.needsUpdate = true;
    return tex;
  }

  // Standing / expressive winter elf (384 x 512 high-resolution canvas)
  const { canvas, ctx } = makeCanvas(384, 512);
  const isWorking = role === 'sindhu-working';
  const isWaving = role === 'sindhu-waving';

  // Soft ground shadow
  const shadow = ctx.createRadialGradient(192, 484, 12, 192, 484, 84);
  shadow.addColorStop(0, 'rgba(10,16,28,0.42)');
  shadow.addColorStop(1, 'rgba(10,16,28,0)');
  ctx.fillStyle = shadow;
  ctx.beginPath();
  ctx.ellipse(192, 484, 84, 20, 0, 0, Math.PI * 2);
  ctx.fill();

  // Striped red-and-white tights
  for (const legX of [154, 204]) {
    for (let s = 0; s < 6; s++) {
      ctx.fillStyle = s % 2 === 0 ? '#c93333' : '#f8f2e4';
      ctx.fillRect(legX, 356 + s * 16, 26, 16);
    }
  }

  // Curly-toed brown elf boots with tiny gold bells
  for (const [bx, dir] of [[148, -1], [202, 1]] as [number, number][]) {
    ctx.fillStyle = '#5a341e';
    ctx.beginPath();
    ctx.roundRect(bx, 434, 34, 48, 10);
    ctx.fill();
    // Curly upturned toe
    ctx.beginPath();
    ctx.moveTo(bx + (dir < 0 ? 6 : 28), 478);
    ctx.quadraticCurveTo(bx + dir * 24 + 17, 484, bx + dir * 32 + 17, 458);
    ctx.quadraticCurveTo(bx + dir * 22 + 17, 464, bx + (dir < 0 ? 10 : 24), 462);
    ctx.closePath();
    ctx.fill();
    // Tiny gold bell on boot tip
    ctx.fillStyle = '#f5ce58';
    ctx.beginPath();
    ctx.arc(bx + dir * 31 + 17, 456, 6, 0, Math.PI * 2);
    ctx.fill();
    // White fur boot cuff
    ctx.fillStyle = '#f6f0e2';
    ctx.beginPath();
    ctx.roundRect(bx - 4, 428, 42, 14, 6);
    ctx.fill();
  }

  // Green-and-red winter elf tunic with white fur trim & gold buckled belt
  const tunicGrad = ctx.createLinearGradient(0, 215, 0, 385);
  tunicGrad.addColorStop(0, '#2b7d4e');
  tunicGrad.addColorStop(1, '#1a5233');
  ctx.fillStyle = tunicGrad;
  ctx.beginPath();
  ctx.moveTo(136, 224);
  ctx.lineTo(248, 224);
  ctx.lineTo(286, 376);
  ctx.lineTo(98, 376);
  ctx.closePath();
  ctx.fill();

  // Festive crimson vertical center panel & scalloped collar
  ctx.fillStyle = '#bd3232';
  ctx.beginPath();
  ctx.moveTo(166, 224);
  ctx.lineTo(218, 224);
  ctx.lineTo(228, 370);
  ctx.lineTo(156, 370);
  ctx.closePath();
  ctx.fill();

  // White fur trim hem
  ctx.fillStyle = '#f7f1e3';
  ctx.beginPath();
  ctx.roundRect(92, 362, 200, 22, 11);
  ctx.fill();

  // Gold belt & ornate buckle
  ctx.fillStyle = '#472a18';
  ctx.fillRect(126, 294, 132, 18);
  ctx.fillStyle = '#f2c852';
  ctx.beginPath();
  ctx.roundRect(172, 288, 40, 30, 6);
  ctx.fill();
  ctx.fillStyle = '#bd3232';
  ctx.fillRect(182, 296, 20, 14);

  // Cocoa-dusted white apron when working in the kitchen
  if (isWorking) {
    ctx.fillStyle = '#f4ece0';
    ctx.beginPath();
    ctx.roundRect(142, 272, 100, 102, 12);
    ctx.fill();
    // Subtle cocoa dust smudges on apron
    ctx.fillStyle = 'rgba(92,50,28,0.34)';
    ctx.beginPath();
    ctx.ellipse(174, 332, 18, 12, 0.3, 0, Math.PI * 2);
    ctx.ellipse(212, 348, 14, 10, -0.2, 0, Math.PI * 2);
    ctx.fill();
  }

  // Arms & pose (waving hello, stirring with wooden spoon, or cozy relaxed)
  ctx.fillStyle = '#2b7d4e';
  if (isWaving) {
    // Left arm relaxed, right arm raised waving hello!
    ctx.beginPath();
    ctx.roundRect(96, 232, 42, 98, 18);
    ctx.fill();
    ctx.save();
    ctx.translate(252, 240);
    ctx.rotate(-2.35);
    ctx.beginPath();
    ctx.roundRect(-18, 0, 38, 102, 18);
    ctx.fill();
    ctx.fillStyle = '#f6f0e2';
    ctx.beginPath();
    ctx.roundRect(-22, 86, 46, 16, 8);
    ctx.fill();
    ctx.fillStyle = '#dca682';
    ctx.beginPath();
    ctx.arc(0, 112, 17, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  } else if (isWorking) {
    // Both arms angled inward stirring with a wooden spoon
    ctx.beginPath();
    ctx.roundRect(98, 238, 42, 86, 18);
    ctx.roundRect(242, 238, 42, 86, 18);
    ctx.fill();
    // Wooden spoon held in hand
    ctx.strokeStyle = '#9a683a';
    ctx.lineWidth = 10;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(246, 326);
    ctx.lineTo(188, 278);
    ctx.stroke();
    ctx.fillStyle = '#8b5a2f';
    ctx.beginPath();
    ctx.ellipse(180, 272, 16, 11, -0.5, 0, Math.PI * 2);
    ctx.fill();
  } else {
    ctx.beginPath();
    ctx.roundRect(94, 234, 42, 102, 18);
    ctx.roundRect(248, 234, 42, 102, 18);
    ctx.fill();
    ctx.fillStyle = '#f6f0e2';
    ctx.beginPath();
    ctx.roundRect(90, 320, 50, 16, 8);
    ctx.roundRect(244, 320, 50, 16, 8);
    ctx.fill();
    ctx.fillStyle = '#dca682';
    ctx.beginPath();
    ctx.arc(115, 344, 16, 0, Math.PI * 2);
    ctx.arc(269, 344, 16, 0, Math.PI * 2);
    ctx.fill();
  }

  // Cozy knitted scarf around neck
  ctx.fillStyle = '#e7b952';
  ctx.beginPath();
  ctx.roundRect(130, 206, 124, 34, 16);
  ctx.fill();
  ctx.fillStyle = '#c94038';
  ctx.fillRect(142, 214, 100, 6);
  ctx.fillRect(142, 226, 100, 6);
  // Scarf tail
  ctx.fillStyle = '#e7b952';
  ctx.beginPath();
  ctx.roundRect(204, 228, 30, 66, 10);
  ctx.fill();

  // Warm brown curly back hair + side braid with tiny silver stars
  ctx.fillStyle = '#5a341e';
  for (const [hx, hy, hr] of [
    [122, 174, 28], [262, 174, 28], [116, 204, 22], [268, 204, 22],
    [136, 134, 26], [248, 134, 26]
  ] as [number, number, number][]) {
    ctx.beginPath();
    ctx.arc(hx, hy, hr, 0, Math.PI * 2);
    ctx.fill();
  }
  // Side braid falling over left shoulder
  for (let b = 0; b < 5; b++) {
    ctx.fillStyle = b % 2 ? '#6b4027' : '#532f1a';
    ctx.beginPath();
    ctx.ellipse(126 - b * 2, 208 + b * 18, 13, 11, 0.2, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.fillStyle = '#c93333';
  ctx.fillRect(110, 288, 18, 7);

  // Long pointed elf ears
  ctx.fillStyle = '#dca682';
  ctx.beginPath();
  ctx.moveTo(132, 160);
  ctx.lineTo(84, 138);
  ctx.lineTo(130, 184);
  ctx.closePath();
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(252, 160);
  ctx.lineTo(300, 138);
  ctx.lineTo(254, 184);
  ctx.closePath();
  ctx.fill();

  // Expressive head
  ctx.fillStyle = '#e0ac88';
  ctx.beginPath();
  ctx.arc(192, 164, 58, 0, Math.PI * 2);
  ctx.fill();

  // Curly bangs framing forehead + tiny silver stars in hair
  ctx.fillStyle = '#5a341e';
  for (const [bx, by, br] of [[146, 128, 22], [174, 118, 22], [208, 118, 22], [238, 128, 22]] as [number, number, number][]) {
    ctx.beginPath();
    ctx.arc(bx, by, br, 0, Math.PI * 2);
    ctx.fill();
  }
  drawTinyStar(ctx, 138, 134, 6, '#ebf4ff');
  drawTinyStar(ctx, 246, 132, 6, '#ebf4ff');
  drawTinyStar(ctx, 122, 232, 5, '#ebf4ff');

  // Floppy green elf hat with white fur brim, gold star pin & dangling gold bell!
  ctx.fillStyle = '#246b42';
  ctx.beginPath();
  ctx.moveTo(126, 122);
  ctx.quadraticCurveTo(192, 14, 294, 72);
  ctx.quadraticCurveTo(324, 96, 314, 134);
  ctx.quadraticCurveTo(278, 102, 256, 122);
  ctx.closePath();
  ctx.fill();
  // Hat fur cuff
  ctx.fillStyle = '#f7f1e3';
  ctx.beginPath();
  ctx.roundRect(120, 108, 144, 24, 12);
  ctx.fill();
  // Gold star pin on hat
  drawTinyStar(ctx, 228, 106, 12, '#ffe066');
  // Dangling gold bell on floppy hat tip
  ctx.fillStyle = '#f5ce58';
  ctx.beginPath();
  ctx.arc(314, 138, 13, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#fff3b8';
  ctx.beginPath();
  ctx.arc(310, 134, 4, 0, Math.PI * 2);
  ctx.fill();

  // Rosy cheeks
  ctx.fillStyle = 'rgba(232,110,104,0.45)';
  ctx.beginPath();
  ctx.ellipse(152, 180, 12, 8, 0, 0, Math.PI * 2);
  ctx.ellipse(232, 180, 12, 8, 0, 0, Math.PI * 2);
  ctx.fill();

  // Big expressive eyes & mouth driven by expression role!
  const drawOpenEye = (ex: number, ey: number, radius = 10, lookUp = false) => {
    ctx.fillStyle = '#fffdf8';
    ctx.beginPath();
    ctx.ellipse(ex, ey, radius, radius * 1.15, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#3b2416';
    ctx.beginPath();
    ctx.arc(ex, ey + (lookUp ? -2 : 1), radius * 0.72, 0, Math.PI * 2);
    ctx.fill();
    // Bright specular highlights
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(ex - 3, ey - 4, 3.6, 0, Math.PI * 2);
    ctx.arc(ex + 3, ey + 2, 1.8, 0, Math.PI * 2);
    ctx.fill();
  };

  if (role === 'sindhu-happy' || role === 'sindhu-waving') {
    // Joyful curved closed smiling eyes
    ctx.strokeStyle = '#3a2216';
    ctx.lineWidth = 4.5;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.arc(166, 168, 12, Math.PI * 1.1, Math.PI * 1.9);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(218, 168, 12, Math.PI * 1.1, Math.PI * 1.9);
    ctx.stroke();
    // Big warm open smile
    ctx.fillStyle = '#a83c38';
    ctx.beginPath();
    ctx.arc(192, 186, 15, 0.05 * Math.PI, 0.95 * Math.PI);
    ctx.closePath();
    ctx.fill();
  } else if (role === 'sindhu-blink') {
    ctx.strokeStyle = '#3a2216';
    ctx.lineWidth = 4;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(156, 164);
    ctx.lineTo(176, 164);
    ctx.moveTo(208, 164);
    ctx.lineTo(228, 164);
    ctx.stroke();
    ctx.strokeStyle = '#5c2f20';
    ctx.lineWidth = 3.5;
    ctx.beginPath();
    ctx.arc(192, 184, 12, 0.15 * Math.PI, 0.85 * Math.PI);
    ctx.stroke();
  } else if (role === 'sindhu-surprised') {
    drawOpenEye(166, 162, 12, false);
    drawOpenEye(218, 162, 12, false);
    ctx.fillStyle = '#993a36';
    ctx.beginPath();
    ctx.ellipse(192, 192, 8, 10, 0, 0, Math.PI * 2);
    ctx.fill();
  } else if (role === 'sindhu-worried') {
    drawOpenEye(166, 164, 10, false);
    drawOpenEye(218, 164, 10, false);
    ctx.strokeStyle = '#4a2a19';
    ctx.lineWidth = 3.5;
    ctx.beginPath();
    ctx.moveTo(154, 148);
    ctx.lineTo(176, 144);
    ctx.moveTo(230, 148);
    ctx.lineTo(208, 144);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(192, 200, 10, Math.PI * 1.2, Math.PI * 1.8);
    ctx.stroke();
  } else {
    // neutral, hopeful, or working
    const hopeful = role === 'sindhu-hopeful';
    drawOpenEye(166, 164, hopeful ? 11 : 10, hopeful);
    drawOpenEye(218, 164, hopeful ? 11 : 10, hopeful);
    ctx.strokeStyle = '#5c2f20';
    ctx.lineWidth = 3.8;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.arc(192, 183, hopeful ? 14 : 12, 0.14 * Math.PI, 0.86 * Math.PI);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

export function createCharacterTexture(role: CharacterRole): THREE.CanvasTexture {
  const key = `char-${role}`;
  const cached = textureCache.get(key);
  if (cached) return cached;

  if (role.startsWith('sindhu')) {
    const tex = drawSindhuElfSprite(role as SindhuExpressionRole);
    textureCache.set(key, tex);
    return tex;
  }
  if (role === 'arthur') {
    return createNpcExpressionTexture('arthur', 'sad');
  }
  if (role === 'shopkeeper') {
    return createNpcExpressionTexture('shopkeeper', 'warm-smile');
  }

  const { canvas, ctx } = makeCanvas(256, 384);
  const palettes: Record<
    Exclude<CharacterRole, SindhuExpressionRole>,
    { coatTop: string; coatBot: string; scarf: string; hat: string; skin: string; beard?: boolean; chefHat?: boolean; child?: boolean }
  > = {
    shopkeeper: { coatTop: '#b54d38', coatBot: '#6f281d', scarf: '#356f4d', hat: '#2f5741', skin: '#e6b896', beard: true },
    arthur: { coatTop: '#566270', coatBot: '#323a44', scarf: '#7c95ad', hat: '#3d4754', skin: '#dfb89b' },
    baker: { coatTop: '#ebe3d3', coatBot: '#c9bda8', scarf: '#b83932', hat: '#ffffff', skin: '#e8be9c', chefHat: true },
    'child-red': { coatTop: '#d4453d', coatBot: '#942824', scarf: '#f4ce64', hat: '#2c6c4a', skin: '#ecc2a0', child: true },
    'child-blue': { coatTop: '#3c7db8', coatBot: '#24507a', scarf: '#e87846', hat: '#c94545', skin: '#d9a47e', child: true },
    caroler: { coatTop: '#7a2f4b', coatBot: '#4c1a2e', scarf: '#f0d284', hat: '#222833', skin: '#e6bc9c' },
    'villager-green': { coatTop: '#347350', coatBot: '#1f4932', scarf: '#d65345', hat: '#593b2a', skin: '#d8a27c' },
    'villager-purple': { coatTop: '#6d4e8a', coatBot: '#432d59', scarf: '#ebd082', hat: '#3c5f80', skin: '#e5baa0' },
    elder: { coatTop: '#7a5c43', coatBot: '#4d3726', scarf: '#b8423c', hat: '#544a42', skin: '#dfc0a8', beard: true }
  };
  const pal = palettes[role as Exclude<CharacterRole, SindhuExpressionRole>];

  // Soft ground shadow
  const shadow = ctx.createRadialGradient(128, 360, 8, 128, 360, 58);
  shadow.addColorStop(0, 'rgba(10,16,28,0.45)');
  shadow.addColorStop(1, 'rgba(10,16,28,0)');
  ctx.fillStyle = shadow;
  ctx.beginPath();
  ctx.ellipse(128, 360, 58, 18, 0, 0, Math.PI * 2);
  ctx.fill();

  // Boots
  ctx.fillStyle = '#3b2419';
  ctx.beginPath();
  ctx.roundRect(92, 322, 28, 38, 10);
  ctx.roundRect(136, 322, 28, 38, 10);
  ctx.fill();

  // Winter coat / cloak
  const coatGrad = ctx.createLinearGradient(0, 145, 0, 336);
  coatGrad.addColorStop(0, pal.coatTop);
  coatGrad.addColorStop(1, pal.coatBot);
  ctx.fillStyle = coatGrad;
  ctx.beginPath();
  ctx.moveTo(86, 152);
  ctx.lineTo(170, 152);
  ctx.lineTo(192, 330);
  ctx.lineTo(64, 330);
  ctx.closePath();
  ctx.fill();

  // Fur trim hem & center seam
  ctx.fillStyle = '#f3ebd8';
  ctx.beginPath();
  ctx.roundRect(62, 316, 132, 18, 8);
  ctx.fill();
  ctx.fillRect(123, 156, 10, 162);

  // Arms / mittens
  ctx.fillStyle = pal.coatTop;
  ctx.beginPath();
  ctx.roundRect(54, 166, 32, 92, 14);
  ctx.roundRect(170, 166, 32, 92, 14);
  ctx.fill();
  ctx.fillStyle = '#e7c89a';
  ctx.beginPath();
  ctx.arc(70, 260, 14, 0, Math.PI * 2);
  ctx.arc(186, 260, 14, 0, Math.PI * 2);
  ctx.fill();

  // Scarf
  ctx.fillStyle = pal.scarf;
  ctx.beginPath();
  ctx.roundRect(82, 138, 92, 28, 12);
  ctx.fill();
  ctx.beginPath();
  ctx.roundRect(136, 156, 24, 62, 8);
  ctx.fill();

  // Head
  ctx.fillStyle = pal.skin;
  ctx.beginPath();
  ctx.arc(128, 102, 38, 0, Math.PI * 2);
  ctx.fill();

  // Hair / Hat
  if (pal.chefHat) {
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(106, 54, 22, 0, Math.PI * 2);
    ctx.arc(128, 44, 26, 0, Math.PI * 2);
    ctx.arc(150, 54, 22, 0, Math.PI * 2);
    ctx.roundRect(88, 60, 80, 26, 6);
    ctx.fill();
  } else {
    if (role === 'sindhu' || role === 'caroler' || role === 'villager-purple') {
      ctx.fillStyle = '#241a18';
      ctx.beginPath();
      ctx.arc(128, 94, 42, Math.PI * 0.92, Math.PI * 2.08);
      ctx.fill();
      ctx.beginPath();
      ctx.roundRect(86, 92, 16, 56, 8);
      ctx.roundRect(154, 92, 16, 56, 8);
      ctx.fill();
    }
    ctx.fillStyle = pal.hat;
    ctx.beginPath();
    ctx.arc(128, 80, 40, Math.PI, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#f5eedc';
    ctx.beginPath();
    ctx.roundRect(84, 72, 88, 15, 7);
    ctx.fill();
    if (role === 'sindhu' || pal.child) {
      ctx.beginPath();
      ctx.arc(128, 38, 12, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  if (pal.beard) {
    ctx.fillStyle = '#dcd7cc';
    ctx.beginPath();
    ctx.arc(128, 118, 28, 0, Math.PI);
    ctx.fill();
  }

  // Eyes & expression
  ctx.fillStyle = '#241c18';
  ctx.beginPath();
  ctx.arc(114, 102, 3.8, 0, Math.PI * 2);
  ctx.arc(142, 102, 3.8, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = 'rgba(220,108,98,0.42)';
  ctx.beginPath();
  ctx.arc(103, 112, 6, 0, Math.PI * 2);
  ctx.arc(153, 112, 6, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#5a3022';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(128, 114, 9, 0.15 * Math.PI, 0.85 * Math.PI);
  ctx.stroke();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  textureCache.set(key, tex);
  return tex;
}

export type NpcExpressionState =
  | 'neutral'
  | 'sad'
  | 'hopeful'
  | 'teary'
  | 'surprised'
  | 'grateful'
  | 'happy'
  | 'warm-smile'
  | 'worried'
  | 'concerned'
  | 'gentle'
  | 'delighted'
  | 'drained'
  | 'listening'
  | 'shocked'
  | 'hurt'
  | 'angry'
  | 'moved'
  | 'sick'
  | 'weak'
  | 'coughing'
  | 'longing'
  | 'small-smile';

/** High-resolution (384x512) illustrated Arthur (struggling actor) with full emotional expression set. */
function drawArthurSprite(state: NpcExpressionState): THREE.CanvasTexture {
  const { canvas, ctx } = makeCanvas(384, 512);
  const isSad = state === 'sad' || state === 'worried';
  const isTeary = state === 'teary';
  const isGrateful = state === 'grateful';
  const isHappy = state === 'happy' || state === 'warm-smile' || state === 'delighted';
  const isHopeful = state === 'hopeful' || state === 'surprised';

  // Ground shadow
  const shadow = ctx.createRadialGradient(192, 484, 12, 192, 484, 78);
  shadow.addColorStop(0, 'rgba(10,16,28,0.44)');
  shadow.addColorStop(1, 'rgba(10,16,28,0)');
  ctx.fillStyle = shadow;
  ctx.beginPath();
  ctx.ellipse(192, 484, 78, 18, 0, 0, Math.PI * 2);
  ctx.fill();

  // Posture offset: slumped slightly when sad, upright & warm when happy
  const headDrop = isSad ? 12 : isTeary ? 6 : 0;

  // Worn dark boots & trousers
  ctx.fillStyle = '#33241c';
  ctx.beginPath();
  ctx.roundRect(142, 434, 38, 46, 10);
  ctx.roundRect(204, 434, 38, 46, 10);
  ctx.fill();
  ctx.fillStyle = '#3e434b';
  ctx.fillRect(148, 372, 30, 68);
  ctx.fillRect(206, 372, 30, 68);

  // Threadbare long coat (cooler charcoal when sad, slightly warmer when happy)
  const coatGrad = ctx.createLinearGradient(0, 190, 0, 415);
  coatGrad.addColorStop(0, isHappy ? '#5b6572' : '#48515c');
  coatGrad.addColorStop(1, isHappy ? '#3a414b' : '#2d333b');
  ctx.fillStyle = coatGrad;
  ctx.beginPath();
  ctx.moveTo(126, 200 + headDrop * 0.4);
  ctx.lineTo(258, 200 + headDrop * 0.4);
  ctx.lineTo(280, 412);
  ctx.lineTo(104, 412);
  ctx.closePath();
  ctx.fill();

  // Coat lapels & worn buttons
  ctx.fillStyle = '#2d323a';
  ctx.fillRect(189, 224 + headDrop * 0.4, 6, 184);
  for (let b = 0; b < 4; b++) {
    ctx.fillStyle = '#7b746a';
    ctx.beginPath();
    ctx.arc(178, 258 + b * 34, 5, 0, Math.PI * 2);
    ctx.fill();
  }

  // Crumpled flat cap tucked into left coat pocket
  ctx.fillStyle = '#5c4d42';
  ctx.beginPath();
  ctx.ellipse(134, 326, 20, 11, -0.25, 0, Math.PI * 2);
  ctx.fill();

  // Arms with patched elbows (grateful state presses right hand to chest!)
  ctx.fillStyle = isHappy ? '#57616e' : '#454e59';
  ctx.beginPath();
  ctx.roundRect(92, 212 + headDrop * 0.4, 42, 128, 16);
  ctx.fill();
  // Stitched elbow patch on left sleeve
  ctx.fillStyle = '#6c5340';
  ctx.beginPath();
  ctx.ellipse(106, 286, 13, 18, 0.1, 0, Math.PI * 2);
  ctx.fill();

  if (isGrateful) {
    // Hand pressed warmly to chest
    ctx.fillStyle = '#4e5864';
    ctx.beginPath();
    ctx.roundRect(216, 218, 44, 68, 16);
    ctx.fill();
    ctx.beginPath();
    ctx.roundRect(178, 244, 72, 34, 14);
    ctx.fill();
    ctx.fillStyle = '#dfb89b';
    ctx.beginPath();
    ctx.arc(182, 260, 16, 0, Math.PI * 2);
    ctx.fill();
  } else {
    ctx.fillStyle = isHappy ? '#57616e' : '#454e59';
    ctx.beginPath();
    ctx.roundRect(250, 212 + headDrop * 0.4, 42, 128, 16);
    ctx.fill();
    ctx.fillStyle = '#6c5340';
    ctx.beginPath();
    ctx.ellipse(278, 286, 13, 18, -0.1, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = isSad ? '#cfb098' : '#e0ba9d';
    ctx.beginPath();
    ctx.arc(271, 346 + headDrop * 0.4, 15, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.fillStyle = isSad ? '#cfb098' : '#e0ba9d';
  ctx.beginPath();
  ctx.arc(113, 346 + headDrop * 0.4, 15, 0, Math.PI * 2);
  ctx.fill();

  // Faded deep-red theatre scarf (slightly warmer crimson when happy)
  ctx.fillStyle = isHappy ? '#a63236' : '#7d2f33';
  ctx.beginPath();
  ctx.roundRect(132, 184 + headDrop * 0.6, 120, 36, 14);
  ctx.fill();
  ctx.beginPath();
  ctx.roundRect(198, 208 + headDrop * 0.6, 30, 86, 10);
  ctx.fill();
  // Scarf fringe
  ctx.fillStyle = '#d4aa62';
  for (let f = 0; f < 4; f++) ctx.fillRect(201 + f * 7, 290 + headDrop * 0.6, 3, 12);

  // Head (duller pale tone & hollow cheeks when sad -> warm rosy complexion when happy!)
  const hy = 136 + headDrop;
  ctx.fillStyle = isSad ? '#cfaea0' : isHappy ? '#e6bc9d' : '#dab498';
  ctx.beginPath();
  ctx.ellipse(192, hy, 48, 56, 0, 0, Math.PI * 2);
  ctx.fill();

  // Hollow cheek shading when sad; rosy cheeks when happy/grateful!
  if (isSad) {
    ctx.fillStyle = 'rgba(90,74,78,0.22)';
    ctx.beginPath();
    ctx.ellipse(160, hy + 18, 10, 14, 0.25, 0, Math.PI * 2);
    ctx.ellipse(224, hy + 18, 10, 14, -0.25, 0, Math.PI * 2);
    ctx.fill();
  } else if (isHappy || isGrateful || isTeary) {
    ctx.fillStyle = isHappy ? 'rgba(226,108,100,0.44)' : 'rgba(220,115,108,0.28)';
    ctx.beginPath();
    ctx.ellipse(158, hy + 16, 12, 8, 0, 0, Math.PI * 2);
    ctx.ellipse(226, hy + 16, 12, 8, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  // Tousled dark hair
  ctx.fillStyle = '#261e1c';
  for (const [hx, hhy, hr] of [
    [152, hy - 34, 24], [176, hy - 48, 26], [204, hy - 50, 26],
    [230, hy - 36, 24], [146, hy - 10, 16], [238, hy - 10, 16]
  ] as [number, number, number][]) {
    ctx.beginPath();
    ctx.arc(hx, hhy, hr, 0, Math.PI * 2);
    ctx.fill();
  }
  // Tousled hair wisps across forehead
  ctx.beginPath();
  ctx.moveTo(156, hy - 34);
  ctx.quadraticCurveTo(176, hy - 12, 192, hy - 28);
  ctx.quadraticCurveTo(212, hy - 10, 228, hy - 32);
  ctx.fill();

  // Eyes, brows & mouth by expression state
  const ey = hy + 2;
  ctx.lineCap = 'round';
  if (isSad) {
    // Downcast eyes + tired angled brows + slight downturned mouth
    ctx.strokeStyle = '#332520';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(156, ey - 12);
    ctx.lineTo(178, ey - 18);
    ctx.moveTo(228, ey - 12);
    ctx.lineTo(206, ey - 18);
    ctx.stroke();

    ctx.fillStyle = '#2d2320';
    ctx.beginPath();
    ctx.ellipse(169, ey + 4, 7, 5, 0, 0, Math.PI * 2);
    ctx.ellipse(215, ey + 4, 7, 5, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = '#5a3a30';
    ctx.lineWidth = 3.5;
    ctx.beginPath();
    ctx.arc(192, hy + 36, 11, Math.PI * 1.22, Math.PI * 1.78);
    ctx.stroke();
  } else if (isTeary) {
    // Wide glistening teary eyes with bright catchlights + tiny tear drops
    for (const ex of [169, 215]) {
      ctx.fillStyle = '#fffdf8';
      ctx.beginPath();
      ctx.ellipse(ex, ey, 10, 11, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#352720';
      ctx.beginPath();
      ctx.arc(ex, ey + 1, 7, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(ex - 3, ey - 3, 3.5, 0, Math.PI * 2);
      ctx.fill();
      // Glistening tear rim & tiny tear drop
      ctx.fillStyle = 'rgba(175, 222, 255, 0.88)';
      ctx.beginPath();
      ctx.ellipse(ex, ey + 9, 8, 3.2, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.strokeStyle = '#5a352a';
    ctx.lineWidth = 3.4;
    ctx.beginPath();
    ctx.arc(192, hy + 26, 9, 0.2 * Math.PI, 0.8 * Math.PI);
    ctx.stroke();
  } else if (isHappy) {
    // Bright sparkling eyes + real warm smile
    for (const ex of [169, 215]) {
      ctx.fillStyle = '#fffdf8';
      ctx.beginPath();
      ctx.ellipse(ex, ey - 1, 10, 11, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#36241a';
      ctx.beginPath();
      ctx.arc(ex, ey, 6.8, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(ex - 3, ey - 4, 3.6, 0, Math.PI * 2);
      ctx.arc(ex + 3, ey + 2, 1.8, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = '#9e3e38';
    ctx.beginPath();
    ctx.arc(192, hy + 22, 16, 0.08 * Math.PI, 0.92 * Math.PI);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#fff8ee';
    ctx.fillRect(181, hy + 24, 22, 5);
  } else if (isGrateful) {
    // Soft warm eyes + heartfelt gentle smile
    ctx.strokeStyle = '#33221a';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(169, ey + 3, 10, Math.PI * 1.12, Math.PI * 1.88);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(215, ey + 3, 10, Math.PI * 1.12, Math.PI * 1.88);
    ctx.stroke();
    ctx.strokeStyle = '#5a3124';
    ctx.lineWidth = 3.8;
    ctx.beginPath();
    ctx.arc(192, hy + 23, 13, 0.14 * Math.PI, 0.86 * Math.PI);
    ctx.stroke();
  } else {
    // hopeful / neutral
    for (const ex of [169, 215]) {
      ctx.fillStyle = '#fffdf8';
      ctx.beginPath();
      ctx.ellipse(ex, ey, 9, 10, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#33241c';
      ctx.beginPath();
      ctx.arc(ex, ey + (isHopeful ? -1 : 1), 6, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(ex - 2.5, ey - 3, 3, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.strokeStyle = '#5a3528';
    ctx.lineWidth = 3.4;
    ctx.beginPath();
    ctx.arc(192, hy + 26, 9, 0.2 * Math.PI, 0.8 * Math.PI);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/** High-resolution (384x512) illustrated Shopkeeper (kind silver-haired lady with spectacles & flour-dusted apron). */
function drawShopkeeperSprite(state: NpcExpressionState): THREE.CanvasTexture {
  const { canvas, ctx } = makeCanvas(384, 512);
  const isConcerned = state === 'concerned' || state === 'worried' || state === 'sad';
  const isDelighted = state === 'delighted' || state === 'happy';
  const isGentle = state === 'gentle' || state === 'grateful';

  // Ground shadow
  const shadow = ctx.createRadialGradient(192, 484, 12, 192, 484, 88);
  shadow.addColorStop(0, 'rgba(10,16,28,0.44)');
  shadow.addColorStop(1, 'rgba(10,16,28,0)');
  ctx.fillStyle = shadow;
  ctx.beginPath();
  ctx.ellipse(192, 484, 88, 20, 0, 0, Math.PI * 2);
  ctx.fill();

  // Warm winter boots
  ctx.fillStyle = '#472c1e';
  ctx.beginPath();
  ctx.roundRect(138, 434, 40, 44, 10);
  ctx.roundRect(206, 434, 40, 44, 10);
  ctx.fill();

  // Thick cozy knitted berry/burgundy cardigan & skirt
  const cardGrad = ctx.createLinearGradient(0, 195, 0, 440);
  cardGrad.addColorStop(0, '#8f3942');
  cardGrad.addColorStop(1, '#5d2129');
  ctx.fillStyle = cardGrad;
  ctx.beginPath();
  ctx.moveTo(118, 206);
  ctx.lineTo(266, 206);
  ctx.lineTo(298, 440);
  ctx.lineTo(86, 440);
  ctx.closePath();
  ctx.fill();

  // Subtle knit horizontal ribs on cardigan
  ctx.strokeStyle = 'rgba(255,220,210,0.14)';
  ctx.lineWidth = 3;
  for (let y = 224; y < 430; y += 18) {
    ctx.beginPath();
    ctx.moveTo(112, y);
    ctx.lineTo(272, y);
    ctx.stroke();
  }

  // Cream baker's apron tied over cardigan + flour smudges
  ctx.fillStyle = '#f5eee0';
  ctx.beginPath();
  ctx.roundRect(130, 232, 124, 196, 16);
  ctx.fill();
  ctx.fillStyle = '#d9ccb4';
  ctx.fillRect(122, 286, 140, 14);
  // Flour dust patches on apron
  ctx.fillStyle = 'rgba(255,255,255,0.75)';
  ctx.beginPath();
  ctx.ellipse(168, 344, 24, 16, 0.2, 0, Math.PI * 2);
  ctx.ellipse(220, 368, 18, 12, -0.3, 0, Math.PI * 2);
  ctx.fill();

  // Arms & flour-dusted hands
  ctx.fillStyle = '#84343c';
  ctx.beginPath();
  ctx.roundRect(82, 218, 44, 114, 18);
  ctx.roundRect(258, 218, 44, 114, 18);
  ctx.fill();
  ctx.fillStyle = '#f2d0b6';
  ctx.beginPath();
  ctx.arc(104, 342, 18, 0, Math.PI * 2);
  ctx.arc(280, 342, 18, 0, Math.PI * 2);
  ctx.fill();
  // Flour on hands
  ctx.fillStyle = 'rgba(255,253,248,0.68)';
  ctx.beginPath();
  ctx.arc(106, 346, 11, 0, Math.PI * 2);
  ctx.arc(278, 346, 11, 0, Math.PI * 2);
  ctx.fill();

  // Warm knitted cream shawl collar
  ctx.fillStyle = '#e8d7b8';
  ctx.beginPath();
  ctx.roundRect(126, 188, 132, 34, 16);
  ctx.fill();

  // Silver-streaked bun on top of head
  ctx.fillStyle = '#736c68';
  ctx.beginPath();
  ctx.arc(192, 62, 32, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#d8dce2';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.arc(192, 62, 22, 0.2, 2.5);
  ctx.stroke();

  // Back hair & head
  ctx.fillStyle = '#7d7570';
  ctx.beginPath();
  ctx.arc(192, 132, 56, Math.PI * 0.85, Math.PI * 2.15);
  ctx.fill();
  ctx.fillStyle = '#ecc2a4';
  ctx.beginPath();
  ctx.arc(192, 144, 52, 0, Math.PI * 2);
  ctx.fill();

  // Silver-streaked bangs
  ctx.fillStyle = '#8b837e';
  ctx.beginPath();
  ctx.arc(160, 108, 24, 0, Math.PI * 2);
  ctx.arc(224, 108, 24, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#e5e9ef';
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.moveTo(150, 98);
  ctx.quadraticCurveTo(175, 112, 192, 98);
  ctx.quadraticCurveTo(212, 112, 234, 98);
  ctx.stroke();

  // Rosy cheeks
  ctx.fillStyle = 'rgba(232,110,104,0.48)';
  ctx.beginPath();
  ctx.ellipse(156, 158, 14, 9, 0, 0, Math.PI * 2);
  ctx.ellipse(228, 158, 14, 9, 0, 0, Math.PI * 2);
  ctx.fill();

  // Eyes & expressions behind round wire spectacles
  const ey = 142;
  ctx.lineCap = 'round';
  if (isDelighted) {
    ctx.strokeStyle = '#3a261c';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(170, ey + 3, 10, Math.PI * 1.1, Math.PI * 1.9);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(214, ey + 3, 10, Math.PI * 1.1, Math.PI * 1.9);
    ctx.stroke();
  } else {
    for (const ex of [170, 214]) {
      ctx.fillStyle = '#fffdf8';
      ctx.beginPath();
      ctx.ellipse(ex, ey, 9, 9.5, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#3b281c';
      ctx.beginPath();
      ctx.arc(ex, ey + 1, 6, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(ex - 2.5, ey - 2.5, 2.8, 0, Math.PI * 2);
      ctx.fill();
    }
    if (isConcerned) {
      ctx.strokeStyle = '#5c4d46';
      ctx.lineWidth = 3.5;
      ctx.beginPath();
      ctx.moveTo(156, ey - 14);
      ctx.lineTo(178, ey - 18);
      ctx.moveTo(228, ey - 14);
      ctx.lineTo(206, ey - 18);
      ctx.stroke();
    }
  }

  // Round gold wire spectacles
  ctx.strokeStyle = '#d9b158';
  ctx.lineWidth = 3.5;
  ctx.beginPath();
  ctx.arc(170, ey, 15, 0, Math.PI * 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(214, ey, 15, 0, Math.PI * 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(185, ey);
  ctx.lineTo(199, ey);
  ctx.stroke();

  // Warm caring mouth
  ctx.strokeStyle = '#6e362c';
  ctx.lineWidth = 3.8;
  ctx.beginPath();
  if (isConcerned) {
    ctx.arc(192, 178, 8, Math.PI * 1.25, Math.PI * 1.75);
  } else if (isDelighted) {
    ctx.fillStyle = '#a83c38';
    ctx.arc(192, 166, 15, 0.08 * Math.PI, 0.92 * Math.PI);
    ctx.closePath();
    ctx.fill();
  } else if (isGentle) {
    ctx.arc(192, 168, 12, 0.16 * Math.PI, 0.84 * Math.PI);
  } else {
    ctx.arc(192, 166, 14, 0.12 * Math.PI, 0.88 * Math.PI);
  }
  ctx.stroke();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/** Generates/caches expression-aware character textures (PNG-swappable via manifest). */
export type FaceStyle =
  | 'sindhu'
  | 'sindhu-blink'
  | 'sindhu-happy'
  | 'sindhu-hopeful'
  | 'sindhu-surprised'
  | 'sindhu-worried'
  | 'sindhu-waving'
  | 'sindhu-working'
  | 'arthur-sad'
  | 'arthur-hopeful'
  | 'arthur-teary'
  | 'arthur-grateful'
  | 'arthur-happy'
  | 'arthur-neutral'
  | 'shopkeeper-warm-smile'
  | 'shopkeeper-concerned'
  | 'shopkeeper-gentle'
  | 'shopkeeper-delighted'
  | 'shopkeeper-neutral'
  | 'shopkeeper-drained'
  | 'shopkeeper-listening'
  | 'shopkeeper-shocked'
  | 'shopkeeper-hurt'
  | 'shopkeeper-angry'
  | 'shopkeeper-moved'
  | 'shopkeeper-surprised'
  | 'rashia-sick'
  | 'rashia-weak'
  | 'rashia-coughing'
  | 'rashia-longing'
  | 'rashia-small-smile'
  | 'baker'
  | 'baker-sad'
  | 'baker-angry'
  | 'pip'
  | 'pip-sad'
  | 'mina'
  | 'mina-sad'
  | 'clara'
  | 'clara-sad'
  | 'clara-angry'
  | 'henrik'
  | 'henrik-sad'
  | 'henrik-angry'
  | 'nora'
  | 'nora-sad'
  | 'nora-angry'
  | 'child'
  | 'villager'
  | 'elder'
  | 'elder-sad'
  | 'elder-angry'
  | 'grinch-curious';

/**
 * High-contrast, adorable 512x512 storybook face texture on a 100% transparent background.
 * Designed to read unmistakably clearly & cutely on 3D heads even in twilight/moonlight!
 */
export function create3DFaceTexture(style: FaceStyle, mouthOpen: 0 | 1 | 2 = 0): THREE.CanvasTexture {
  const key = mouthOpen === 0 ? `face3d-${style}` : `face3d-${style}-m${mouthOpen}`;
  const cached = textureCache.get(key);
  if (cached) return cached;

  const { canvas, ctx } = makeCanvas(512, 512);
  ctx.clearRect(0, 0, 512, 512);

  const isSadVariant = style.endsWith('-sad');
  const isAngryVariant = style.endsWith('-angry');
  const baseStyle = isSadVariant ? style.slice(0, -4) : isAngryVariant ? style.slice(0, -6) : style;

  const isArthur = style.startsWith('arthur-');
  const isShop = style.startsWith('shopkeeper-');
  const isSindhu = style.startsWith('sindhu');
  const isRashia = style.startsWith('rashia-');
  const isElder = baseStyle === 'elder';
  const isBaker = baseStyle === 'baker';
  const isPip = baseStyle === 'pip';
  const isMina = baseStyle === 'mina';
  const isClara = baseStyle === 'clara';
  const isHenrik = baseStyle === 'henrik';
  const isNora = baseStyle === 'nora';
  const isGrinch = style === 'grinch-curious';
  const isChild = baseStyle === 'child' || isPip || isMina || isRashia;

  const isAngry = isAngryVariant || style === 'shopkeeper-angry';
  const isShocked = style === 'shopkeeper-shocked' || style === 'shopkeeper-surprised' || style === 'sindhu-surprised';
  const isHurt = style === 'shopkeeper-hurt';
  const isDrained = style === 'shopkeeper-drained';
  const isMoved = style === 'shopkeeper-moved';
  const isSad =
    isSadVariant ||
    isDrained ||
    isHurt ||
    style === 'arthur-sad' ||
    style === 'sindhu-worried' ||
    style === 'shopkeeper-concerned' ||
    style === 'rashia-sick' ||
    style === 'rashia-weak' ||
    style === 'rashia-longing';
  const isCoughing = style === 'rashia-coughing';
  const arthurSad = style === 'arthur-sad';
  const arthurTeary = style === 'arthur-teary';
  const arthurGrateful = style === 'arthur-grateful';
  const arthurHappy = style === 'arthur-happy';

  // 1. Soft, warm rosy blush cheeks (feverish pink + dark under-eye circles on sick Rashia!)
  const drawBlush = (cx: number, cy: number, rx: number, ry: number, color: string) => {
    ctx.save();
    ctx.translate(cx, cy);
    ctx.scale(1, ry / rx);
    const g = ctx.createRadialGradient(0, 0, 6, 0, 0, rx);
    g.addColorStop(0, color);
    g.addColorStop(1, 'rgba(255,130,140,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(0, 0, rx, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  };

  if (isRashia) {
    // Feverish pink cheeks + tired dark under-eye circles + damp hair strand across forehead!
    drawBlush(120, 306, 58, 34, 'rgba(255,108,128,0.62)');
    drawBlush(392, 306, 58, 34, 'rgba(255,108,128,0.62)');
    for (const ex of [166, 346]) {
      const cg = ctx.createRadialGradient(ex, 268, 6, ex, 268, 44);
      cg.addColorStop(0, 'rgba(92,98,132,0.52)');
      cg.addColorStop(1, 'rgba(92,98,132,0)');
      ctx.fillStyle = cg;
      ctx.beginPath();
      ctx.arc(ex, 268, 44, 0, Math.PI * 2);
      ctx.fill();
    }
    // Damp dark hair strand clinging gently across her forehead
    ctx.strokeStyle = '#3b241c';
    ctx.lineWidth = 10;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(222, 68);
    ctx.quadraticCurveTo(252, 134, 214, 178);
    ctx.stroke();
  } else if (isGrinch) {
    // Subtle sage-green fur cheek shading (no rosy pink blush)
    drawBlush(120, 304, 54, 30, 'rgba(68,102,42,0.34)');
    drawBlush(392, 304, 54, 30, 'rgba(68,102,42,0.34)');
  } else if (!isSad && !isAngry) {
    const blushColor =
      isSindhu || isChild
        ? 'rgba(255,116,132,0.68)'
        : isShop || isClara || isNora || arthurHappy || arthurGrateful
          ? 'rgba(255,126,136,0.56)'
          : 'rgba(248,128,132,0.44)';
    drawBlush(116, 304, 62, 36, blushColor);
    drawBlush(396, 304, 62, 36, blushColor);
  } else {
    drawBlush(120, 306, 46, 24, 'rgba(182,148,168,0.24)');
    drawBlush(392, 306, 46, 24, 'rgba(182,148,168,0.24)');
  }

  // Cute nose/cheek freckles on Pip & Nora!
  if (isPip || isNora) {
    ctx.fillStyle = 'rgba(156, 86, 56, 0.55)';
    for (const [fx, fy] of [[126, 294], [148, 304], [134, 314], [386, 294], [364, 304], [378, 314]] as [number, number][]) {
      ctx.beginPath();
      ctx.arc(fx, fy, 4.5, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // 2. Big, glossy, bright storybook eyes with UNIQUE iris colors per townsfolk!
  const irisBase = isGrinch
    ? '#b5841c'
    : isSindhu
    ? '#2d7a56'
    : isArthur
      ? '#38587a'
      : isMina || isHenrik
        ? '#2e6b9e'
        : isNora
          ? '#3b7548'
          : isClara
            ? '#5e3866'
            : isPip
              ? '#7a4822'
              : isShop
                ? '#6b452e'
                : '#523828';
  const irisGlow = isGrinch
    ? '#f6d25a'
    : isSindhu
    ? '#78e0a8'
    : isArthur
      ? '#8cbce8'
      : isMina || isHenrik
        ? '#88d0ff'
        : isNora
          ? '#8ce09a'
          : isClara
            ? '#c48cd4'
            : isPip
              ? '#e0a25c'
              : '#c99364';

  const drawCuteEye = (
    ex: number,
    ey: number,
    rx: number,
    ry: number,
    opts?: { starry?: boolean; sadTilt?: boolean; lashes?: boolean; wide?: boolean }
  ) => {
    ctx.save();
    ctx.translate(ex, ey);
    if (opts?.sadTilt) {
      ctx.rotate(ex < 256 ? -0.18 : 0.18);
    }

    // Soft bright eye white backing (gives instant contrast & life from far away!)
    ctx.fillStyle = '#fffdf9';
    ctx.beginPath();
    ctx.ellipse(0, 0, rx * 1.06, ry * 1.02, 0, 0, Math.PI * 2);
    ctx.fill();

    // Huge rich colored glossy iris filling ~85% of the eye (cute, never staring/creepy!)
    const irisRx = rx * (opts?.wide ? 0.8 : 0.86);
    const irisRy = ry * (opts?.wide ? 0.84 : 0.9);
    const eyeGrad = ctx.createLinearGradient(0, -irisRy, 0, irisRy);
    eyeGrad.addColorStop(0, '#1a1110');
    eyeGrad.addColorStop(0.45, irisBase);
    eyeGrad.addColorStop(1, irisGlow);
    ctx.fillStyle = eyeGrad;
    ctx.beginPath();
    ctx.ellipse(0, 2, irisRx, irisRy, 0, 0, Math.PI * 2);
    ctx.fill();

    // Soft dark center pupil
    ctx.fillStyle = '#18100e';
    ctx.beginPath();
    ctx.ellipse(0, 0, irisRx * 0.52, irisRy * 0.54, 0, 0, Math.PI * 2);
    ctx.fill();

    // Luminous lower crescent shine inside iris
    ctx.fillStyle = 'rgba(255,255,255,0.34)';
    ctx.beginPath();
    ctx.ellipse(0, irisRy * 0.48, irisRx * 0.56, irisRy * 0.24, 0, 0, Math.PI * 2);
    ctx.fill();

    // Big bright upper-left catchlight + crisp lower-right sparkle!
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.ellipse(-irisRx * 0.34, -irisRy * 0.34, irisRx * 0.36, irisRy * 0.32, -0.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(irisRx * 0.34, irisRy * 0.28, irisRx * 0.16, 0, Math.PI * 2);
    ctx.fill();

    if (opts?.starry) {
      ctx.beginPath();
      ctx.arc(irisRx * 0.36, -irisRy * 0.24, irisRx * 0.15, 0, Math.PI * 2);
      ctx.fill();
    }

    // Thick cozy dark-brown upper lash arch + optional side lash flicks
    ctx.strokeStyle = '#241512';
    ctx.lineWidth = 10;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.ellipse(0, -3, rx * 1.08, ry * 1.02, 0, Math.PI * 1.06, Math.PI * 1.94);
    ctx.stroke();

    if (opts?.lashes) {
      const dir = ex < 256 ? -1 : 1;
      ctx.lineWidth = 6.5;
      ctx.beginPath();
      ctx.moveTo(dir * (rx * 0.96), -ry * 0.36);
      ctx.lineTo(dir * (rx * 1.28), -ry * 0.64);
      ctx.moveTo(dir * (rx * 1.04), -ry * 0.08);
      ctx.lineTo(dir * (rx * 1.28), -ry * 0.22);
      ctx.stroke();
    }
    ctx.restore();
  };

  // 3. Clear, expressive storybook eyebrows (unique color & shape per character!)
  ctx.strokeStyle = isShop
    ? '#7c767c'
    : isElder
      ? '#f0ece4'
      : isHenrik || isMina
        ? '#9c7442'
        : isNora
          ? '#8a3e22'
          : '#4a2b1c';
  ctx.lineWidth = isElder ? 15 : isHenrik ? 12 : 10;
  ctx.lineCap = 'round';
  ctx.beginPath();
  if (isAngry) {
    // Sharp knitted angry brows tilted inward down!
    ctx.moveTo(118, 134);
    ctx.lineTo(206, 174);
    ctx.moveTo(394, 134);
    ctx.lineTo(306, 174);
  } else if (isSad || isCoughing) {
    ctx.moveTo(118, 174);
    ctx.quadraticCurveTo(162, 162, 200, 134);
    ctx.moveTo(394, 174);
    ctx.quadraticCurveTo(350, 162, 312, 134);
  } else if (isGrinch) {
    // Expressive, subtly curious & slightly puzzled Grinch brows (one gently raised, one slightly furrowed)
    ctx.strokeStyle = '#2d471c';
    ctx.lineWidth = 14;
    ctx.moveTo(122, 162);
    ctx.quadraticCurveTo(166, 134, 212, 158);
    ctx.moveTo(300, 156);
    ctx.quadraticCurveTo(346, 120, 392, 144);
  } else if (isShocked || style === 'arthur-hopeful' || style === 'sindhu-hopeful') {
    ctx.moveTo(124, 146);
    ctx.quadraticCurveTo(166, 118, 208, 146);
    ctx.moveTo(304, 146);
    ctx.quadraticCurveTo(346, 118, 388, 146);
  } else {
    ctx.moveTo(128, 156);
    ctx.quadraticCurveTo(166, 136, 204, 154);
    ctx.moveTo(308, 154);
    ctx.quadraticCurveTo(346, 136, 384, 156);
  }
  ctx.stroke();

  // 4. Eyes by expression (placed right at mid-face y = 228 so hair/hat NEVER covers them!)
  const hasLashes = isSindhu || isShop || isMina || isClara || isNora;
  if (style === 'sindhu-blink' || isCoughing) {
    ctx.strokeStyle = '#2d1b14';
    ctx.lineWidth = 11;
    ctx.lineCap = 'round';
    ctx.beginPath();
    if (isCoughing) {
      // Tightly squeezed coughing eyes (> <)
      ctx.moveTo(132, 212);
      ctx.lineTo(192, 232);
      ctx.lineTo(132, 252);
      ctx.moveTo(380, 212);
      ctx.lineTo(320, 232);
      ctx.lineTo(380, 252);
    } else {
      ctx.moveTo(126, 232);
      ctx.quadraticCurveTo(166, 258, 206, 232);
      ctx.moveTo(306, 232);
      ctx.quadraticCurveTo(346, 258, 386, 232);
    }
    ctx.stroke();
  } else if (
    style === 'sindhu-happy' ||
    style === 'sindhu-waving' ||
    style === 'shopkeeper-delighted' ||
    arthurHappy
  ) {
    // Joyful thick curved laughing eyes (^ ^) with cute lash tips!
    ctx.strokeStyle = '#2d1b14';
    ctx.lineWidth = 12;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.arc(166, 248, 38, Math.PI * 1.12, Math.PI * 1.88);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(346, 248, 38, Math.PI * 1.12, Math.PI * 1.88);
    ctx.stroke();
  } else if (arthurTeary || arthurGrateful || isMoved || isHurt) {
    drawCuteEye(166, 228, 38, 44, { starry: true, sadTilt: isHurt });
    drawCuteEye(346, 228, 38, 44, { starry: true, sadTilt: isHurt });
    // Sparkling bright blue-white teardrops on cheeks
    ctx.fillStyle = 'rgba(166,222,255,0.95)';
    ctx.beginPath();
    ctx.ellipse(122, 272, 11, 18, 0.25, 0, Math.PI * 2);
    ctx.ellipse(390, 272, 11, 18, -0.25, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(119, 266, 4.5, 0, Math.PI * 2);
    ctx.arc(387, 266, 4.5, 0, Math.PI * 2);
    ctx.fill();
  } else {
    const rx = isSindhu || isChild ? 42 : 38;
    const ry = isRashia ? 34 : isSindhu || isChild ? (isSad ? 42 : 48) : isSad ? 38 : 44;
    const starry =
      style === 'sindhu-hopeful' ||
      style === 'arthur-hopeful' ||
      isShocked ||
      style === 'rashia-longing';
    drawCuteEye(166, 228, rx, ry, {
      starry,
      sadTilt: isSad,
      lashes: hasLashes,
      wide: isShocked
    });
    drawCuteEye(346, 228, rx, ry, {
      starry,
      sadTilt: isSad,
      lashes: hasLashes,
      wide: isShocked
    });
    // Tiny glistening tear shine on sad children (Pip, Mina, longing Rashia)
    if (isSad && isChild) {
      ctx.fillStyle = 'rgba(176,226,255,0.88)';
      ctx.beginPath();
      ctx.ellipse(126, 266, 8, 13, 0.25, 0, Math.PI * 2);
      ctx.ellipse(386, 266, 8, 13, -0.25, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // 5. Baker's warm curly mustache
  if (isBaker) {
    ctx.fillStyle = '#633c26';
    ctx.beginPath();
    ctx.ellipse(222, 316, 38, 15, isSad || isAngry ? 0.14 : -0.18, 0, Math.PI * 2);
    ctx.ellipse(290, 316, 38, 15, isSad || isAngry ? -0.14 : 0.18, 0, Math.PI * 2);
    ctx.fill();
  }

  // 6. Unmistakable, super cute storybook mouth (placed clearly at y = 344!)
  ctx.strokeStyle = '#6b2c2a';
  ctx.lineWidth = 10;
  ctx.lineCap = 'round';
  if (mouthOpen > 0 && !isCoughing && !isShocked) {
    // Clean, anatomically positioned speaking mouth directly on the painted face (zero extra 3D geometry!)
    const rx = mouthOpen === 2 ? 20 : 14;
    const ry = mouthOpen === 2 ? 14 : 8.5;
    const my = isSad ? 356 : 352;
    ctx.fillStyle = isRashia ? '#b04d5a' : '#bf4e5c';
    ctx.beginPath();
    ctx.ellipse(256, my, rx, ry, 0, 0, Math.PI * 2);
    ctx.fill();
    if (mouthOpen === 2) {
      ctx.fillStyle = '#e88994';
      ctx.beginPath();
      ctx.ellipse(256, my + 5, rx * 0.55, ry * 0.34, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.lineWidth = 8;
    ctx.beginPath();
    ctx.ellipse(256, my, rx, ry, 0, 0, Math.PI * 2);
    ctx.stroke();
  } else if (isAngry) {
    // Stern angry scowl
    ctx.beginPath();
    ctx.moveTo(204, 366);
    ctx.quadraticCurveTo(256, 326, 308, 366);
    ctx.stroke();
  } else if (isCoughing || isShocked) {
    // Open cough / shocked gasp
    ctx.fillStyle = '#b94c5a';
    ctx.beginPath();
    ctx.ellipse(256, 354, isCoughing ? 26 : 20, isCoughing ? 22 : 26, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  } else if (isGrinch) {
    // Quiet, restrained curious mouth — neither scowling nor grinning, subtly thoughtful
    ctx.strokeStyle = '#334d22';
    ctx.lineWidth = 9;
    ctx.beginPath();
    ctx.moveTo(214, 352);
    ctx.quadraticCurveTo(254, 344, 296, 354);
    ctx.stroke();
  } else if (style === 'rashia-small-smile') {
    ctx.beginPath();
    ctx.moveTo(222, 348);
    ctx.quadraticCurveTo(256, 372, 290, 348);
    ctx.stroke();
  } else if (isSad) {
    // Clear sympathetic downturned sad mouth
    ctx.beginPath();
    ctx.moveTo(210, 366);
    ctx.quadraticCurveTo(256, 330, 302, 366);
    ctx.stroke();
  } else if (
    arthurHappy ||
    style === 'sindhu-happy' ||
    style === 'sindhu-waving' ||
    style === 'shopkeeper-delighted' ||
    (isChild && !isRashia)
  ) {
    // Joyful, unmistakable berry-pink storybook laugh!
    ctx.fillStyle = '#d14b5a';
    ctx.beginPath();
    ctx.arc(256, 334, 42, 0.06 * Math.PI, 0.94 * Math.PI);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#f58c96';
    ctx.beginPath();
    ctx.ellipse(256, 360, 24, 12, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  } else if (arthurTeary || arthurGrateful || style === 'arthur-hopeful') {
    // Sweet heartfelt smile
    ctx.beginPath();
    ctx.moveTo(212, 342);
    ctx.quadraticCurveTo(256, 376, 300, 342);
    ctx.stroke();
  } else {
    // Bright cozy warm storybook smile (clearly visible from across the street!)
    ctx.beginPath();
    ctx.moveTo(206, 338);
    ctx.quadraticCurveTo(256, 380, 306, 338);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  textureCache.set(key, tex);
  return tex;
}

/** Soft, poignant 512x512 pale sad face overlay (100% transparent background) for 3D upturned collapsed Sindhu. */
export function createSindhuPaleFaceTexture(): THREE.CanvasTexture {
  const key = 'sindhu-pale-face-3d';
  const cached = textureCache.get(key);
  if (cached) return cached;

  const { canvas, ctx } = makeCanvas(512, 512);
  ctx.clearRect(0, 0, 512, 512);

  // Soft wintry pale shadow under eyes
  for (const ex of [166, 346]) {
    const g = ctx.createRadialGradient(ex, 266, 8, ex, 266, 48);
    g.addColorStop(0, 'rgba(116, 138, 174, 0.42)');
    g.addColorStop(1, 'rgba(116, 138, 174, 0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(ex, 266, 48, 0, Math.PI * 2);
    ctx.fill();
  }

  // Sorrowful upturned inner brows
  ctx.strokeStyle = '#533930';
  ctx.lineWidth = 10;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(120, 192);
  ctx.quadraticCurveTo(164, 182, 202, 156);
  ctx.moveTo(392, 192);
  ctx.quadraticCurveTo(348, 182, 310, 156);
  ctx.stroke();

  // Gently closed sad eyes with wispy lashes
  ctx.strokeStyle = '#332220';
  ctx.lineWidth = 11;
  ctx.beginPath();
  ctx.moveTo(126, 232);
  ctx.quadraticCurveTo(166, 264, 206, 236);
  ctx.moveTo(306, 236);
  ctx.quadraticCurveTo(346, 264, 386, 232);
  ctx.stroke();

  ctx.lineWidth = 6;
  ctx.beginPath();
  ctx.moveTo(130, 238);
  ctx.lineTo(114, 248);
  ctx.moveTo(382, 238);
  ctx.lineTo(398, 248);
  ctx.stroke();

  // Shimmering pale silver teardrops at eye corners
  ctx.fillStyle = 'rgba(208, 236, 255, 0.96)';
  ctx.beginPath();
  ctx.ellipse(126, 272, 10, 18, 0.25, 0, Math.PI * 2);
  ctx.ellipse(386, 272, 10, 18, -0.25, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(124, 266, 3.5, 0, Math.PI * 2);
  ctx.arc(384, 266, 3.5, 0, Math.PI * 2);
  ctx.fill();

  // Soft downturned pale sad mouth
  ctx.strokeStyle = '#8b6f82';
  ctx.lineWidth = 10;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(214, 360);
  ctx.quadraticCurveTo(256, 334, 298, 360);
  ctx.stroke();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  textureCache.set(key, tex);
  return tex;
}

export function createNpcExpressionTexture(
  npcId: 'arthur' | 'shopkeeper',
  state: NpcExpressionState
): THREE.CanvasTexture {
  const key = `expr-${npcId}-${state}`;
  const cached = textureCache.get(key);
  if (cached) return cached;
  const tex = npcId === 'arthur' ? drawArthurSprite(state) : drawShopkeeperSprite(state);
  textureCache.set(key, tex);
  return tex;
}

/** Renders a soft-focus poignant portrait data URL of sick Rashia for the Success sequence flash. */
export function createRashiaFlashPortraitDataUrl(): string {
  const { canvas, ctx } = makeCanvas(512, 512);
  // Soft cool-midnight twilight radial backdrop
  const bg = ctx.createRadialGradient(256, 256, 40, 256, 256, 260);
  bg.addColorStop(0, '#2a3548');
  bg.addColorStop(0.7, '#141b28');
  bg.addColorStop(1, '#090d16');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, 512, 512);

  // Pillow & messy dark hair halo
  ctx.fillStyle = '#d4dde8';
  ctx.beginPath();
  ctx.roundRect(76, 108, 360, 290, 48);
  ctx.fill();
  ctx.fillStyle = '#3a241c';
  ctx.beginPath();
  ctx.ellipse(256, 232, 134, 128, 0, 0, Math.PI * 2);
  ctx.fill();

  // Pale feverish child face
  const faceG = ctx.createRadialGradient(256, 246, 24, 256, 256, 114);
  faceG.addColorStop(0, '#eef1f6');
  faceG.addColorStop(0.75, '#dde3ec');
  faceG.addColorStop(1, '#c3ccd9');
  ctx.fillStyle = faceG;
  ctx.beginPath();
  ctx.arc(256, 252, 104, 0, Math.PI * 2);
  ctx.fill();

  // Overlay her longing sickbed face texture cleanly
  const faceTex = create3DFaceTexture('rashia-longing');
  ctx.drawImage(faceTex.image as HTMLCanvasElement, 152, 148, 208, 208);

  // Patched quilt pulled up to chin
  ctx.fillStyle = '#53627a';
  ctx.beginPath();
  ctx.roundRect(54, 344, 404, 168, 28);
  ctx.fill();

  return canvas.toDataURL('image/png');
}

/** Patched quilt texture for Rashia's child bed. */
export function createQuiltTexture(): THREE.CanvasTexture {
  const key = 'rashia-patched-quilt';
  const cached = textureCache.get(key);
  if (cached) return cached;
  const { canvas, ctx } = makeCanvas(256, 256);
  const colors = ['#5d6f8a', '#7c6578', '#5c7872', '#8a7a68', '#68748c', '#766b85'];
  const cells = 4;
  const step = 256 / cells;
  for (let y = 0; y < cells; y++) {
    for (let x = 0; x < cells; x++) {
      ctx.fillStyle = colors[(x + y * 2) % colors.length];
      ctx.fillRect(x * step, y * step, step, step);
      ctx.strokeStyle = 'rgba(230,235,244,0.38)';
      ctx.lineWidth = 2;
      ctx.setLineDash([5, 5]);
      ctx.strokeRect(x * step + 4, y * step + 4, step - 8, step - 8);
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  textureCache.set(key, tex);
  return tex;
}

/** Child's crayon drawing of a snowman pinned to Rashia's cottage wall. */
export function createSnowmanCrayonTexture(): THREE.CanvasTexture {
  const key = 'rashia-snowman-crayon';
  const cached = textureCache.get(key);
  if (cached) return cached;
  const { canvas, ctx } = makeCanvas(192, 240);
  ctx.fillStyle = '#eae3d2';
  ctx.fillRect(0, 0, 192, 240);
  // Blue crayon sky & snow hill
  ctx.fillStyle = '#a8c2d8';
  ctx.fillRect(10, 10, 172, 162);
  ctx.fillStyle = '#f4f7fb';
  ctx.fillRect(10, 172, 172, 58);
  // Crayon snowman
  ctx.strokeStyle = '#5c728a';
  ctx.lineWidth = 4;
  for (const [y, r] of [[168, 34], [122, 25], [84, 18]] as [number, number][]) {
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(96, y, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }
  // Red crayon scarf & orange carrot nose
  ctx.fillStyle = '#c84b4b';
  ctx.fillRect(74, 98, 44, 10);
  ctx.fillStyle = '#e08238';
  ctx.beginPath();
  ctx.moveTo(96, 84);
  ctx.lineTo(114, 88);
  ctx.lineTo(96, 91);
  ctx.closePath();
  ctx.fill();
  // Stick arms & tiny golden star
  ctx.strokeStyle = '#6c492f';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(72, 122);
  ctx.lineTo(44, 104);
  ctx.moveTo(120, 122);
  ctx.lineTo(148, 106);
  ctx.stroke();
  drawTinyStar(ctx, 148, 42, 14, '#e8c456');
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  textureCache.set(key, tex);
  return tex;
}

/** Worn flour-stained leather recipe book cover texture. */
export function createRecipeBookCoverTexture(): THREE.CanvasTexture {
  const key = 'recipe-book-cover';
  const cached = textureCache.get(key);
  if (cached) return cached;
  const { canvas, ctx } = makeCanvas(256, 320);
  ctx.fillStyle = '#6c3926';
  ctx.fillRect(0, 0, 256, 320);
  ctx.strokeStyle = '#d4a652';
  ctx.lineWidth = 8;
  ctx.strokeRect(18, 18, 220, 284);
  ctx.fillStyle = '#f2dfba';
  ctx.font = 'bold 28px Georgia, serif';
  ctx.textAlign = 'center';
  ctx.fillText('WINTER', 128, 120);
  ctx.fillText('SOUPS', 128, 156);
  ctx.font = 'italic 16px Georgia, serif';
  ctx.fillText('Paschia Kitchen', 128, 198);
  // Subtle flour smudges
  for (const [fx, fy, fr] of [[68, 232, 34], [190, 92, 26], [160, 268, 28]] as [number, number, number][]) {
    const g = ctx.createRadialGradient(fx, fy, 4, fx, fy, fr);
    g.addColorStop(0, 'rgba(248,242,232,0.45)');
    g.addColorStop(1, 'rgba(248,242,232,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(fx, fy, fr, 0, Math.PI * 2);
    ctx.fill();
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  textureCache.set(key, tex);
  return tex;
}

/** Soft-focus warm storybook memory flash portraits for Step 8 (Missing Joy). */
export function createMemoryFlashDataUrl(kind: 'arthur' | 'sindhu' | 'children' | 'rashia'): string {
  if (kind === 'rashia') return createRashiaFlashPortraitDataUrl();
  const canvas = document.createElement('canvas');
  canvas.width = 640;
  canvas.height = 420;
  const ctx = canvas.getContext('2d')!;

  if (kind === 'arthur') {
    const bg = ctx.createRadialGradient(320, 190, 30, 320, 210, 360);
    bg.addColorStop(0, '#ffe4a6');
    bg.addColorStop(0.55, '#a86b3a');
    bg.addColorStop(1, '#261a14');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, 640, 420);
    // Warm golden glow behind smiling Arthur holding the bread & soup basket
    ctx.fillStyle = '#4a3c36';
    ctx.beginPath(); ctx.roundRect(235, 250, 170, 170, 42); ctx.fill();
    ctx.fillStyle = '#b82e32';
    ctx.fillRect(265, 244, 110, 34);
    ctx.fillStyle = '#f2cfb5';
    ctx.beginPath(); ctx.arc(320, 178, 66, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#4a3324';
    ctx.beginPath(); ctx.arc(320, 152, 68, Math.PI, Math.PI * 2); ctx.fill();
    // Joyful curved smiling eyes & grateful smile
    ctx.strokeStyle = '#332016'; ctx.lineWidth = 5; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.arc(294, 176, 12, Math.PI * 1.1, Math.PI * 1.9); ctx.stroke();
    ctx.beginPath(); ctx.arc(346, 176, 12, Math.PI * 1.1, Math.PI * 1.9); ctx.stroke();
    ctx.beginPath(); ctx.arc(320, 196, 20, 0.15 * Math.PI, 0.85 * Math.PI); ctx.stroke();
  } else if (kind === 'sindhu') {
    const bg = ctx.createRadialGradient(320, 180, 25, 320, 210, 350);
    bg.addColorStop(0, '#fff0ba');
    bg.addColorStop(0.5, '#3b734e');
    bg.addColorStop(1, '#14221a');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, 640, 420);
    // Sindhu's elf hat, warm welcoming smile, and two steaming cocoa mugs
    ctx.fillStyle = '#246b42';
    ctx.beginPath(); ctx.roundRect(240, 255, 160, 165, 38); ctx.fill();
    ctx.fillStyle = '#e8b996';
    ctx.beginPath(); ctx.arc(320, 184, 62, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#246b42';
    ctx.beginPath(); ctx.moveTo(248, 146); ctx.lineTo(395, 146); ctx.lineTo(355, 62); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#f8f2e4';
    ctx.fillRect(246, 136, 150, 22);
    ctx.strokeStyle = '#382214'; ctx.lineWidth = 5; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.arc(296, 180, 11, Math.PI * 1.1, Math.PI * 1.9); ctx.stroke();
    ctx.beginPath(); ctx.arc(344, 180, 11, Math.PI * 1.1, Math.PI * 1.9); ctx.stroke();
    ctx.beginPath(); ctx.arc(320, 200, 18, 0.1 * Math.PI, 0.9 * Math.PI); ctx.stroke();
    // Two glowing mugs in foreground
    for (const mx of [255, 355]) {
      ctx.fillStyle = '#d44c3c';
      ctx.fillRect(mx, 310, 44, 52);
      ctx.strokeStyle = 'rgba(255,248,220,0.75)'; ctx.lineWidth = 4;
      ctx.beginPath(); ctx.moveTo(mx + 22, 304); ctx.quadraticCurveTo(mx + 12, 282, mx + 26, 266); ctx.stroke();
    }
  } else {
    // Children laughing in the bright snowfall
    const bg = ctx.createLinearGradient(0, 0, 0, 420);
    bg.addColorStop(0, '#2a4670');
    bg.addColorStop(0.65, '#6890bd');
    bg.addColorStop(1, '#dce9f7');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, 640, 420);
    for (const [cx, coat, hat] of [[240, '#c83438', '#e6b84c'], [400, '#3668a6', '#c83438']] as [number, string, string][]) {
      ctx.fillStyle = coat;
      ctx.beginPath(); ctx.roundRect(cx - 48, 236, 96, 128, 28); ctx.fill();
      ctx.fillStyle = '#f5d4bc';
      ctx.beginPath(); ctx.arc(cx, 190, 46, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = hat;
      ctx.beginPath(); ctx.arc(cx, 174, 48, Math.PI, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = '#332016'; ctx.lineWidth = 4;
      ctx.beginPath(); ctx.arc(cx - 16, 188, 8, Math.PI * 1.1, Math.PI * 1.9); ctx.stroke();
      ctx.beginPath(); ctx.arc(cx + 16, 188, 8, Math.PI * 1.1, Math.PI * 1.9); ctx.stroke();
      ctx.beginPath(); ctx.arc(cx, 204, 14, 0.1 * Math.PI, 0.9 * Math.PI); ctx.stroke();
    }
    ctx.fillStyle = 'rgba(255,255,255,0.85)';
    for (let i = 0; i < 42; i++) {
      ctx.beginPath(); ctx.arc((i * 73) % 640, (i * 47) % 390, 2 + (i % 4), 0, Math.PI * 2); ctx.fill();
    }
  }

  // Soft warm golden storybook frame vignette
  const vig = ctx.createRadialGradient(320, 210, 110, 320, 210, 340);
  vig.addColorStop(0, 'rgba(255,220,140,0)');
  vig.addColorStop(1, 'rgba(18,12,8,0.68)');
  ctx.fillStyle = vig;
  ctx.fillRect(0, 0, 640, 420);
  return canvas.toDataURL('image/png');
}

export type StationIconKind = 'flame' | 'droplet' | 'knife' | 'mortar' | 'pot' | 'spoon' | 'bowl';

const kitchenAssetTexCache = new Map<string, THREE.CanvasTexture>();

/** Crisp hand-painted wooden/paper label texture readable from 2m+ ("SALT", "PEPPER", "BAY", "WELL WATER", etc.). */
export function createHandPaintedLabelTexture(
  text: string,
  bg = '#f3e5c4',
  ink = '#2e1d10',
  border = '#7c4c28'
): THREE.CanvasTexture {
  const key = `label:${text}:${bg}:${ink}:${border}`;
  const cached = kitchenAssetTexCache.get(key);
  if (cached) return cached;

  const { canvas, ctx } = makeCanvas(256, 96);
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, 256, 96);
  // Subtle wood/parchment grain
  ctx.strokeStyle = 'rgba(110, 74, 40, 0.14)';
  ctx.lineWidth = 2;
  for (let y = 12; y < 96; y += 16) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(256, y + (y % 32 === 0 ? 2 : -2));
    ctx.stroke();
  }
  ctx.strokeStyle = border;
  ctx.lineWidth = 7;
  ctx.strokeRect(6, 6, 244, 84);
  ctx.fillStyle = ink;
  ctx.font = text.length > 7 ? 'bold 30px Georgia, serif' : 'bold 42px Georgia, serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, 128, 50);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  kitchenAssetTexCache.set(key, tex);
  return tex;
}

/** Hand-drawn white chalk heart on dark cast iron for Rashia's stove. */
export function createChalkHeartTexture(): THREE.CanvasTexture {
  const cached = kitchenAssetTexCache.get('chalk-heart');
  if (cached) return cached;
  const { canvas, ctx } = makeCanvas(128, 128);
  ctx.clearRect(0, 0, 128, 128);
  ctx.strokeStyle = 'rgba(244, 240, 232, 0.86)';
  ctx.lineWidth = 6;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.beginPath();
  ctx.moveTo(64, 102);
  ctx.bezierCurveTo(22, 74, 18, 36, 40, 28);
  ctx.bezierCurveTo(52, 24, 60, 34, 64, 44);
  ctx.bezierCurveTo(68, 34, 76, 24, 88, 28);
  ctx.bezierCurveTo(110, 36, 106, 74, 64, 102);
  ctx.stroke();
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  kitchenAssetTexCache.set('chalk-heart', tex);
  return tex;
}

/** Braided warm oval/rectangular rug texture for the archway transition zone. */
export function createBraidedRugTexture(): THREE.CanvasTexture {
  const cached = kitchenAssetTexCache.get('braided-rug');
  if (cached) return cached;
  const { canvas, ctx } = makeCanvas(256, 192);
  const rings = ['#7e2f2b', '#c79c5c', '#536e5d', '#a3483b', '#d9be8c', '#455a66', '#9e3b34'];
  ctx.fillStyle = '#5c3c2a';
  ctx.fillRect(0, 0, 256, 192);
  for (let i = 0; i < rings.length; i++) {
    ctx.strokeStyle = rings[i];
    ctx.lineWidth = 14;
    ctx.beginPath();
    ctx.ellipse(128, 96, 118 - i * 15, 86 - i * 11, 0, 0, Math.PI * 2);
    ctx.stroke();
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  kitchenAssetTexCache.set('braided-rug', tex);
  return tex;
}

/** Dark slate hearth stone tiles texture for the stove floor zone. */
export function createHearthTileTexture(): THREE.CanvasTexture {
  const cached = kitchenAssetTexCache.get('hearth-tiles');
  if (cached) return cached;
  const { canvas, ctx } = makeCanvas(256, 256);
  ctx.fillStyle = '#2d323a';
  ctx.fillRect(0, 0, 256, 256);
  const cols = 4;
  const rows = 4;
  const tw = 256 / cols;
  const th = 256 / rows;
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const shade = 52 + ((r * 7 + c * 13) % 18);
      ctx.fillStyle = `rgb(${shade}, ${shade + 4}, ${shade + 9})`;
      ctx.fillRect(c * tw + 3, r * th + 3, tw - 6, th - 6);
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  kitchenAssetTexCache.set('hearth-tiles', tex);
  return tex;
}

/** Soft dark radial contact-shadow / ambient-occlusion decal texture for grounding furniture & props. */
export function createContactShadowTexture(): THREE.CanvasTexture {
  const cached = kitchenAssetTexCache.get('contact-shadow');
  if (cached) return cached;
  const { canvas, ctx } = makeCanvas(128, 128);
  const g = ctx.createRadialGradient(64, 64, 10, 64, 64, 62);
  g.addColorStop(0, 'rgba(12, 10, 8, 0.56)');
  g.addColorStop(0.65, 'rgba(12, 10, 8, 0.24)');
  g.addColorStop(1, 'rgba(12, 10, 8, 0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 128, 128);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  kitchenAssetTexCache.set('contact-shadow', tex);
  return tex;
}

/** Crisp, understated diegetic icon pip texture (zero glow halo, modest cream rim). */
export function createStationIconTexture(kind: StationIconKind): THREE.CanvasTexture {
  const key = `station-icon:${kind}`;
  const cached = kitchenAssetTexCache.get(key);
  if (cached) return cached;

  const { canvas, ctx } = makeCanvas(128, 128);
  ctx.clearRect(0, 0, 128, 128);

  ctx.fillStyle = 'rgba(24, 20, 17, 0.82)';
  ctx.strokeStyle = 'rgba(242, 228, 198, 0.85)';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.arc(64, 64, 42, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  if (kind === 'flame') {
    ctx.fillStyle = '#ff8a2e';
    ctx.beginPath();
    ctx.moveTo(64, 28);
    ctx.bezierCurveTo(88, 52, 92, 82, 64, 96);
    ctx.bezierCurveTo(36, 82, 40, 52, 64, 28);
    ctx.fill();
    ctx.fillStyle = '#ffe56b';
    ctx.beginPath();
    ctx.moveTo(64, 48);
    ctx.bezierCurveTo(76, 62, 76, 82, 64, 90);
    ctx.bezierCurveTo(52, 82, 52, 62, 64, 48);
    ctx.fill();
  } else if (kind === 'droplet') {
    ctx.fillStyle = '#6ec8ff';
    ctx.beginPath();
    ctx.moveTo(64, 28);
    ctx.bezierCurveTo(88, 58, 90, 88, 64, 94);
    ctx.bezierCurveTo(38, 88, 40, 58, 64, 28);
    ctx.fill();
    ctx.fillStyle = '#dff5ff';
    ctx.beginPath();
    ctx.ellipse(54, 68, 5, 11, -0.3, 0, Math.PI * 2);
    ctx.fill();
  } else if (kind === 'knife') {
    ctx.save();
    ctx.translate(64, 64);
    ctx.rotate(-Math.PI / 4);
    ctx.fillStyle = '#dce6f2';
    ctx.beginPath();
    ctx.moveTo(-26, -8);
    ctx.lineTo(14, -8);
    ctx.lineTo(28, 6);
    ctx.lineTo(-26, 8);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#8b522c';
    ctx.fillRect(-40, -6, 16, 12);
    ctx.restore();
  } else if (kind === 'mortar') {
    ctx.fillStyle = '#9aa7b5';
    ctx.beginPath();
    ctx.arc(64, 64, 24, 0, Math.PI);
    ctx.closePath();
    ctx.fill();
    ctx.fillRect(46, 84, 36, 8);
    ctx.strokeStyle = '#d4dce6';
    ctx.lineWidth = 7;
    ctx.beginPath();
    ctx.moveTo(64, 60);
    ctx.lineTo(84, 36);
    ctx.stroke();
    ctx.fillStyle = '#62c97a';
    ctx.beginPath();
    ctx.arc(54, 58, 7, 0, Math.PI * 2);
    ctx.arc(68, 56, 6, 0, Math.PI * 2);
    ctx.fill();
  } else if (kind === 'pot') {
    ctx.fillStyle = '#e03131';
    ctx.beginPath();
    ctx.roundRect(38, 52, 52, 36, 8);
    ctx.fill();
    ctx.strokeStyle = '#ffd978';
    ctx.lineWidth = 4;
    ctx.strokeRect(32, 60, 8, 12);
    ctx.strokeRect(88, 60, 8, 12);
    ctx.strokeStyle = '#fff3d6';
    ctx.lineWidth = 3.5;
    for (const sx of [52, 64, 76]) {
      ctx.beginPath();
      ctx.moveTo(sx, 46);
      ctx.quadraticCurveTo(sx + 5, 38, sx, 30);
      ctx.stroke();
    }
  } else if (kind === 'spoon') {
    ctx.save();
    ctx.translate(64, 64);
    ctx.rotate(-Math.PI / 4);
    ctx.strokeStyle = '#d99e5b';
    ctx.lineWidth = 8;
    ctx.beginPath();
    ctx.moveTo(-26, 0);
    ctx.lineTo(14, 0);
    ctx.stroke();
    ctx.fillStyle = '#f0ba73';
    ctx.beginPath();
    ctx.ellipse(24, 0, 14, 10, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  } else {
    // bowl
    ctx.fillStyle = '#f2e6cf';
    ctx.beginPath();
    ctx.arc(64, 64, 28, 0, Math.PI);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#ffcb52';
    ctx.beginPath();
    ctx.ellipse(64, 64, 24, 7, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#ffe89c';
    ctx.lineWidth = 3;
    for (const sx of [54, 64, 74]) {
      ctx.beginPath();
      ctx.moveTo(sx, 52);
      ctx.quadraticCurveTo(sx + 4, 44, sx, 36);
      ctx.stroke();
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  kitchenAssetTexCache.set(key, tex);
  return tex;
}

/** Pre-generates all town, material, glow, and character textures during the loading screen. */
export function preloadWorldTextures() {
  getSnowMaps(28, 28);
  getSnowMaps(4, 4);
  getSnowMaps(3, 3);
  getSnowMaps(2, 2);
  getSnowMaps(1, 1);
  getCobbleMaps(4, 28, 0.18);
  getCobbleMaps(11, 9, 0.14);
  getCobbleMaps(14, 2, 0.25);
  getWoodMaps(2, 2);
  getWoodMaps(1, 2);
  getWoodMaps(1, 3);
  getWoodMaps(2, 1);
  getShingleMaps(4, 3);
  getShingleMaps(2, 2);
  getStoneWallMaps(2, 2);
  getStoneWallMaps(4, 1);
  getStoneWallMaps(3, 1);
  getStoneWallMaps(1, 1);
  getBrickMaps(3, 2);
  getPlasterMaps(2, 2);
  getPineMaps(2, 2);
  getPineMaps(3, 2);
  getPineMaps(4, 3);
  getWarmWindowTexture();
  getGlowHaloTexture();
  createSindhuPaleFaceTexture();
  const faceStyles: FaceStyle[] = [
    'sindhu', 'sindhu-blink', 'sindhu-happy', 'sindhu-hopeful', 'sindhu-surprised',
    'sindhu-worried', 'sindhu-waving', 'sindhu-working',
    'arthur-sad', 'arthur-hopeful', 'arthur-teary', 'arthur-grateful', 'arthur-happy', 'arthur-neutral',
    'shopkeeper-warm-smile', 'shopkeeper-concerned', 'shopkeeper-gentle', 'shopkeeper-delighted', 'shopkeeper-neutral',
    'shopkeeper-drained', 'shopkeeper-listening', 'shopkeeper-shocked', 'shopkeeper-hurt', 'shopkeeper-angry',
    'shopkeeper-moved', 'shopkeeper-surprised',
    'rashia-sick', 'rashia-weak', 'rashia-coughing', 'rashia-longing', 'rashia-small-smile',
    'baker', 'baker-sad', 'baker-angry', 'pip', 'pip-sad', 'mina', 'mina-sad', 'clara', 'clara-sad', 'clara-angry',
    'henrik', 'henrik-sad', 'henrik-angry', 'nora', 'nora-sad', 'nora-angry', 'child', 'villager', 'elder', 'elder-sad', 'elder-angry'
  ];
  faceStyles.forEach(s => create3DFaceTexture(s));
  createQuiltTexture();
  createSnowmanCrayonTexture();
  createRecipeBookCoverTexture();
  const roles: CharacterRole[] = [
    'sindhu', 'sindhu-blink', 'sindhu-happy', 'sindhu-hopeful', 'sindhu-surprised',
    'sindhu-worried', 'sindhu-waving', 'sindhu-working', 'sindhu-collapsed',
    'shopkeeper', 'arthur', 'baker', 'child-red', 'child-blue',
    'caroler', 'villager-green', 'villager-purple', 'elder'
  ];
  roles.forEach(r => createCharacterTexture(r));
  const arthurStates: NpcExpressionState[] = ['sad', 'hopeful', 'teary', 'grateful', 'happy', 'neutral'];
  arthurStates.forEach(s => createNpcExpressionTexture('arthur', s));
  const shopStates: NpcExpressionState[] = ['warm-smile', 'concerned', 'gentle', 'delighted', 'neutral'];
  shopStates.forEach(s => createNpcExpressionTexture('shopkeeper', s));
}

