import * as THREE from 'three';
import { AudioManager } from './Audio';
import type { VoiceManager } from './VoiceManager';

export interface StorybookIntroOptions {
  renderer: THREE.WebGLRenderer;
  audio: AudioManager;
  /** Optional studio VoiceManager so Elfie's voice reads the opening letter aloud. */
  voice?: VoiceManager;
  skipHintEl: HTMLElement;
  skipFillEl: HTMLElement;
  isEKeyHeld: () => boolean;
  isAborted: () => boolean;
  /** Optional film-credit caption element for the opening credits shots. */
  creditTextEl?: HTMLElement;
  /** Optional discreet skip button ("PRESS ANY KEY TO SKIP") for the pre-title opening. */
  skipButtonEl?: HTMLButtonElement;
  /** Optional readiness check; if boot is still finishing, holds the final frame until ready. */
  isGameReady?: () => boolean;
  /** Optional real asset/shader warm-up tasks executed during the Christmas Tree loading stages. */
  loadingTasks?: ReadonlyArray<() => void | Promise<void>>;
  /** Called once the cinematic has faded completely to opaque black, before internal veil/GPU cleanup. */
  onBlackScreenHandoff?: () => void | Promise<void>;
}

const LETTER_PARAGRAPHS: ReadonlyArray<{ text: string; pauseAfterSec: number; ominous?: boolean }> = [
  { text: 'dear whoever finds this,', pauseAfterSec: 1.05 },
  {
    text: "there's a little town that only seems to remember how to be happy in december.",
    pauseAfterSec: 1.2
  },
  {
    text: 'its streets smell like cinnamon, its windows glow long after sunset, and every year, someone wishes upon the star above its christmas tree.',
    pauseAfterSec: 1.35
  },
  { text: 'but this year, something went wrong.', pauseAfterSec: 1.45, ominous: true },
  { text: 'and this is where our story begins.', pauseAfterSec: 2.2 }
];

// Normalized 5-pointed star vertices in parchment canvas UV space (centered near bottom of parchment)
function buildStarPath(cx: number, cy: number, radius: number): Array<{ x: number; y: number }> {
  // Traditional 5-stroke pentagram-to-star outline order (outer vertices connected smoothly)
  const pts: Array<{ x: number; y: number }> = [];
  for (let i = 0; i <= 10; i++) {
    const idx = i % 10;
    const r = idx % 2 === 0 ? radius : radius * 0.42;
    const angle = -Math.PI / 2 + (idx * Math.PI) / 5;
    pts.push({ x: cx + Math.cos(angle) * r, y: cy + Math.sin(angle) * r });
  }
  return pts;
}

function createStarShape(outerR: number, innerR: number): THREE.Shape {
  const shape = new THREE.Shape();
  for (let i = 0; i < 10; i++) {
    const r = i % 2 === 0 ? outerR : innerR;
    const a = -Math.PI / 2 + (i * Math.PI) / 5;
    const x = Math.cos(a) * r;
    const y = Math.sin(a) * r;
    if (i === 0) shape.moveTo(x, y);
    else shape.lineTo(x, y);
  }
  shape.closePath();
  return shape;
}

function createWoodTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 512;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#3b2416';
  ctx.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 90; i++) {
    const y = (i / 90) * 512;
    const shade = 38 + Math.floor(Math.sin(i * 0.7) * 10 + (i % 5) * 3);
    ctx.fillStyle = `rgba(${shade + 18}, ${Math.floor(shade * 0.65)}, ${Math.floor(shade * 0.36)}, 0.42)`;
    ctx.fillRect(0, y, 512, 4 + (i % 4));
  }
  // Subtle wood grain waves
  ctx.strokeStyle = 'rgba(22, 12, 6, 0.25)';
  ctx.lineWidth = 1.5;
  for (let i = 0; i < 42; i++) {
    const baseY = (i / 42) * 512;
    ctx.beginPath();
    for (let x = 0; x <= 512; x += 32) {
      const y = baseY + Math.sin(x * 0.015 + i * 0.6) * 5;
      if (x === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.stroke();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(2, 2);
  return tex;
}

function createSoftDotTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 64;
  c.height = 64;
  const ctx = c.getContext('2d')!;
  const g = ctx.createRadialGradient(32, 32, 2, 32, 32, 30);
  g.addColorStop(0, 'rgba(255, 255, 255, 1)');
  g.addColorStop(0.45, 'rgba(240, 248, 255, 0.72)');
  g.addColorStop(1, 'rgba(220, 238, 255, 0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 64, 64);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createParchmentBaseCanvas(): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = 1024;
  c.height = 1280;
  const ctx = c.getContext('2d')!;

  ctx.clearRect(0, 0, c.width, c.height);

  // Deckled irregular parchment silhouette
  ctx.save();
  ctx.beginPath();
  const margin = 22;
  const steps = 44;
  const wobble = (i: number, seed: number) => Math.sin(i * 1.9 + seed) * 5.5 + Math.cos(i * 4.3 + seed) * 2.5;
  for (let i = 0; i <= steps; i++) {
    const x = margin + ((c.width - margin * 2) * i) / steps;
    const y = margin + wobble(i, 1.1);
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  for (let i = 0; i <= steps; i++) {
    const x = c.width - margin + wobble(i, 2.7);
    const y = margin + ((c.height - margin * 2) * i) / steps;
    ctx.lineTo(x, y);
  }
  for (let i = steps; i >= 0; i--) {
    const x = margin + ((c.width - margin * 2) * i) / steps;
    const y = c.height - margin + wobble(i, 4.3);
    ctx.lineTo(x, y);
  }
  for (let i = steps; i >= 0; i--) {
    const x = margin + wobble(i, 6.1);
    const y = margin + ((c.height - margin * 2) * i) / steps;
    ctx.lineTo(x, y);
  }
  ctx.closePath();
  ctx.clip();

  // Warm ivory aged paper gradient
  const paperGrad = ctx.createRadialGradient(512, 580, 120, 512, 640, 780);
  paperGrad.addColorStop(0, '#f7eed9');
  paperGrad.addColorStop(0.68, '#eddcb9');
  paperGrad.addColorStop(1, '#d5ba8e');
  ctx.fillStyle = paperGrad;
  ctx.fillRect(0, 0, c.width, c.height);

  // Subtle paper fiber speckles & aged corner warmth
  let seed = 4201;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };
  for (let i = 0; i < 1600; i++) {
    const x = rand() * c.width;
    const y = rand() * c.height;
    const a = 0.02 + rand() * 0.04;
    ctx.fillStyle = rand() > 0.5 ? `rgba(110, 78, 42, ${a})` : `rgba(255, 250, 236, ${a})`;
    ctx.fillRect(x, y, 1 + rand() * 4, 1 + rand() * 2);
  }

  // Subtle horizontal & vertical letter creases
  const drawCrease = (x1: number, y1: number, x2: number, y2: number) => {
    ctx.strokeStyle = 'rgba(105, 72, 38, 0.14)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(x2, y2);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(255, 248, 232, 0.22)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(x1, y1 + 2);
    ctx.lineTo(x2, y2 + 2);
    ctx.stroke();
  };
  drawCrease(20, 445, 1004, 445);
  drawCrease(20, 845, 1004, 845);

  // Soft aged vignette inside edges
  const edgeVig = ctx.createRadialGradient(512, 640, 420, 512, 640, 770);
  edgeVig.addColorStop(0, 'rgba(0,0,0,0)');
  edgeVig.addColorStop(1, 'rgba(98, 64, 32, 0.34)');
  ctx.fillStyle = edgeVig;
  ctx.fillRect(0, 0, c.width, c.height);

  ctx.restore();
  return c;
}

function wrapLines(ctx: CanvasRenderingContext2D, text: string, maxWidth: number): string[] {
  const words = text.split(' ');
  const lines: string[] = [];
  let current = '';
  for (const word of words) {
    const test = current ? `${current} ${word}` : word;
    if (ctx.measureText(test).width > maxWidth && current) {
      lines.push(current);
      current = word;
    } else {
      current = test;
    }
  }
  if (current) lines.push(current);
  return lines;
}

function easeInOut(t: number): number {
  const c = Math.max(0, Math.min(1, t));
  return c < 0.5 ? 2 * c * c : 1 - Math.pow(-2 * c + 2, 2) / 2;
}

function easeOutBack(t: number): number {
  const c = Math.max(0, Math.min(1, t));
  const c1 = 1.70158;
  const c3 = c1 + 1;
  return 1 + c3 * Math.pow(c - 1, 3) + c1 * Math.pow(c - 1, 2);
}

/**
 * Plays the complete seamless Storybook Opening & Christmas Tree Loading Sequence
 * using the existing Three.js WebGLRenderer (zero extra WebGL contexts, full disposal).
 */
export async function playStorybookIntro(opts: StorybookIntroOptions): Promise<void> {
  const {
    renderer,
    audio,
    skipHintEl,
    skipFillEl,
    isEKeyHeld,
    isAborted,
    creditTextEl,
    skipButtonEl,
    isGameReady,
    loadingTasks = []
  } = opts;

  // Create lightweight dark/gold veil overlay for seamless cross-fades & star bridge
  const veil = document.createElement('div');
  veil.id = 'storybook-intro-veil';
  veil.style.cssText =
    'position:fixed;inset:0;z-index:10;pointer-events:none;background:#03050a;opacity:1;transition:none;';
  document.body.appendChild(veil);

  // ==========================================================================
  // SHARED RESOURCES & CAMERA
  // ==========================================================================
  const aspect = window.innerWidth / Math.max(1, window.innerHeight);
  const introCamera = new THREE.PerspectiveCamera(44, aspect, 0.05, 120);
  const onResize = () => {
    introCamera.aspect = window.innerWidth / Math.max(1, window.innerHeight);
    introCamera.updateProjectionMatrix();
  };
  window.addEventListener('resize', onResize);

  const woodTex = createWoodTexture();
  const dotTex = createSoftDotTexture();
  const basePaper = createParchmentBaseCanvas();
  const livePaper = document.createElement('canvas');
  livePaper.width = basePaper.width;
  livePaper.height = basePaper.height;
  const paperCtx = livePaper.getContext('2d')!;
  paperCtx.drawImage(basePaper, 0, 0);
  const paperTex = new THREE.CanvasTexture(livePaper);
  paperTex.colorSpace = THREE.SRGBColorSpace;
  paperTex.anisotropy = 4;

  // Pre-compute wrapped paragraph lines on parchment
  const FONT_SPEC = 'italic 40px "Segoe Script", "Brush Script MT", "Apple Chancery", Georgia, serif';
  paperCtx.font = FONT_SPEC;
  const paragraphLayout: Array<{ lines: string[]; startY: number; charCount: number }> = [];
  let cursorY = 124;
  for (const p of LETTER_PARAGRAPHS) {
    const lines = wrapLines(paperCtx, p.text, 810);
    const charCount = lines.reduce((acc, l) => acc + l.length, 0);
    paragraphLayout.push({ lines, startY: cursorY, charCount });
    cursorY += lines.length * 54 + 34;
  }

  const starCenterX = 512;
  const starCenterY = 1045;
  const starPath = buildStarPath(starCenterX, starCenterY, 128);

  const redrawParchment = (revealedChars: number, starProgress: number, starGlow: number) => {
    paperCtx.clearRect(0, 0, livePaper.width, livePaper.height);
    paperCtx.drawImage(basePaper, 0, 0);

    // Subtle golden reflection across parchment when star glows
    if (starGlow > 0.01) {
      const g = paperCtx.createRadialGradient(starCenterX, starCenterY, 10, starCenterX, starCenterY, 340);
      g.addColorStop(0, `rgba(255, 218, 120, ${(0.36 * starGlow).toFixed(3)})`);
      g.addColorStop(1, 'rgba(255, 200, 90, 0)');
      paperCtx.fillStyle = g;
      paperCtx.fillRect(0, 0, livePaper.width, livePaper.height);
    }

    // Handwritten sepia ink text
    paperCtx.font = FONT_SPEC;
    paperCtx.fillStyle = '#362316';
    paperCtx.textBaseline = 'top';
    let remaining = revealedChars;
    for (const block of paragraphLayout) {
      if (remaining <= 0) break;
      let y = block.startY;
      for (const line of block.lines) {
        if (remaining <= 0) break;
        const slice = line.slice(0, Math.min(line.length, remaining));
        paperCtx.fillText(slice, 108, y);
        remaining -= line.length;
        y += 54;
      }
    }

    // Glowing golden star ink trail traced by the spark
    if (starProgress > 0.001) {
      const totalSegs = starPath.length - 1;
      const exactSeg = starProgress * totalSegs;
      const fullSegs = Math.floor(exactSeg);
      const frac = exactSeg - fullSegs;

      paperCtx.save();
      paperCtx.lineCap = 'round';
      paperCtx.lineJoin = 'round';
      paperCtx.shadowColor = 'rgba(255, 200, 78, 0.95)';
      paperCtx.shadowBlur = 16 + starGlow * 18;
      paperCtx.strokeStyle = `rgba(232, 166, 46, ${(0.88 + starGlow * 0.12).toFixed(3)})`;
      paperCtx.lineWidth = 6.5;

      paperCtx.beginPath();
      paperCtx.moveTo(starPath[0].x, starPath[0].y);
      for (let i = 1; i <= Math.min(fullSegs, totalSegs); i++) {
        paperCtx.lineTo(starPath[i].x, starPath[i].y);
      }
      if (fullSegs < totalSegs) {
        const a = starPath[fullSegs];
        const b = starPath[fullSegs + 1];
        paperCtx.lineTo(a.x + (b.x - a.x) * frac, a.y + (b.y - a.y) * frac);
      }
      paperCtx.stroke();

      // Bright inner golden core stroke
      paperCtx.shadowBlur = 4;
      paperCtx.strokeStyle = `rgba(255, 245, 205, ${(0.8 + starGlow * 0.2).toFixed(3)})`;
      paperCtx.lineWidth = 2.6;
      paperCtx.stroke();
      paperCtx.restore();
    }

    paperTex.needsUpdate = true;
  };

  // ==========================================================================
  // SCENE A: WOODEN DESK, CANDLE, PARCHMENT, WINDOW & FLOATING STAR
  // ==========================================================================
  const deskScene = new THREE.Scene();
  deskScene.background = new THREE.Color(0x050812);
  deskScene.fog = new THREE.FogExp2(0x050812, 0.08);

  const deskAmbient = new THREE.AmbientLight(0x283a5c, 0.22);
  const candleLight = new THREE.PointLight(0xffb454, 0, 7.5, 1.6);
  candleLight.position.set(-0.62, 0.56, -0.22);
  const windowLight = new THREE.DirectionalLight(0x88b0e6, 0.22);
  windowLight.position.set(0.4, 1.4, -2.5);
  const starDeskLight = new THREE.PointLight(0xffd268, 0, 3.6, 1.8);
  starDeskLight.position.set(0, 0.18, 0.28);
  deskScene.add(deskAmbient, candleLight, windowLight, starDeskLight);

  // Wooden desk surface
  const deskMesh = new THREE.Mesh(
    new THREE.BoxGeometry(5.6, 0.14, 3.4),
    new THREE.MeshStandardMaterial({ map: woodTex, roughness: 0.78, metalness: 0.06 })
  );
  deskMesh.position.set(0, -0.07, 0);
  deskScene.add(deskMesh);

  // Back wall & moonlit snowy night window behind the desk
  const wallMat = new THREE.MeshStandardMaterial({ color: 0x161b28, roughness: 0.92 });
  const wallLeft = new THREE.Mesh(new THREE.BoxGeometry(2.4, 3.2, 0.14), wallMat);
  wallLeft.position.set(-2.1, 1.5, -1.65);
  const wallRight = new THREE.Mesh(new THREE.BoxGeometry(2.4, 3.2, 0.14), wallMat);
  wallRight.position.set(2.1, 1.5, -1.65);
  const wallBottom = new THREE.Mesh(new THREE.BoxGeometry(2.0, 0.55, 0.14), wallMat);
  wallBottom.position.set(0, 0.22, -1.65);
  const wallTop = new THREE.Mesh(new THREE.BoxGeometry(2.0, 0.9, 0.14), wallMat);
  wallTop.position.set(0, 2.55, -1.65);
  deskScene.add(wallLeft, wallRight, wallBottom, wallTop);

  // Window frame & mullions
  const frameMat = new THREE.MeshStandardMaterial({ color: 0x2c1b12, roughness: 0.72 });
  const winV = new THREE.Mesh(new THREE.BoxGeometry(0.055, 1.7, 0.09), frameMat);
  winV.position.set(0, 1.32, -1.62);
  const winH = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.055, 0.09), frameMat);
  winH.position.set(0, 1.32, -1.62);
  const winSill = new THREE.Mesh(new THREE.BoxGeometry(2.05, 0.08, 0.22), frameMat);
  winSill.position.set(0, 0.48, -1.56);
  deskScene.add(winV, winH, winSill);

  // Deep winter sky backdrop outside window
  const nightSky = new THREE.Mesh(
    new THREE.PlaneGeometry(5.5, 4.2),
    new THREE.MeshBasicMaterial({ color: 0x0b162d })
  );
  nightSky.position.set(0, 1.6, -4.4);
  deskScene.add(nightSky);

  // Soft snow drifting outside the window
  const winSnowCount = 120;
  const winSnowPos = new Float32Array(winSnowCount * 3);
  for (let i = 0; i < winSnowCount; i++) {
    winSnowPos[i * 3] = (Math.random() - 0.5) * 3.8;
    winSnowPos[i * 3 + 1] = Math.random() * 2.8 + 0.1;
    winSnowPos[i * 3 + 2] = -2.2 - Math.random() * 1.8;
  }
  const winSnowGeo = new THREE.BufferGeometry();
  winSnowGeo.setAttribute('position', new THREE.BufferAttribute(winSnowPos, 3));
  const winSnowPts = new THREE.Points(
    winSnowGeo,
    new THREE.PointsMaterial({
      color: 0xe6f2ff,
      map: dotTex,
      size: 0.06,
      transparent: true,
      opacity: 0.75,
      depthWrite: false
    })
  );
  deskScene.add(winSnowPts);

  // Flickering candle + brass saucer
  const candleGroup = new THREE.Group();
  candleGroup.position.set(-0.66, 0, -0.22);
  const saucer = new THREE.Mesh(
    new THREE.CylinderGeometry(0.16, 0.13, 0.025, 20),
    new THREE.MeshStandardMaterial({ color: 0xb68b3c, metalness: 0.65, roughness: 0.35 })
  );
  saucer.position.y = 0.012;
  const wax = new THREE.Mesh(
    new THREE.CylinderGeometry(0.068, 0.075, 0.34, 18),
    new THREE.MeshStandardMaterial({ color: 0xf4ead2, roughness: 0.62 })
  );
  wax.position.y = 0.19;
  const wick = new THREE.Mesh(
    new THREE.CylinderGeometry(0.005, 0.005, 0.035, 6),
    new THREE.MeshBasicMaterial({ color: 0x1c1410 })
  );
  wick.position.y = 0.37;
  const flameOuter = new THREE.Mesh(
    new THREE.ConeGeometry(0.024, 0.085, 12),
    new THREE.MeshBasicMaterial({ color: 0xff9a2e, transparent: true, opacity: 0.92 })
  );
  flameOuter.position.y = 0.42;
  const flameInner = new THREE.Mesh(
    new THREE.ConeGeometry(0.012, 0.048, 10),
    new THREE.MeshBasicMaterial({ color: 0xfff5c0 })
  );
  flameInner.position.y = 0.405;
  candleGroup.add(saucer, wax, wick, flameOuter, flameInner);
  deskScene.add(candleGroup);

  // Dried holly sprig beside the letter
  const hollyGroup = new THREE.Group();
  hollyGroup.position.set(0.68, 0.015, -0.28);
  hollyGroup.rotation.y = -0.35;
  const hollyLeafMat = new THREE.MeshStandardMaterial({ color: 0x224228, roughness: 0.55 });
  for (let i = 0; i < 4; i++) {
    const leaf = new THREE.Mesh(new THREE.ConeGeometry(0.048, 0.16, 5), hollyLeafMat);
    leaf.rotation.x = Math.PI * 0.48;
    leaf.rotation.z = (i - 1.5) * 0.65;
    leaf.position.set(Math.cos(i * 1.4) * 0.04, 0.008, Math.sin(i * 1.4) * 0.05);
    hollyGroup.add(leaf);
  }
  const berryMat = new THREE.MeshStandardMaterial({ color: 0xa61c24, roughness: 0.32 });
  [
    [0.01, 0.022, 0.01],
    [-0.02, 0.02, -0.015],
    [0.022, 0.02, -0.022]
  ].forEach(([bx, by, bz]) => {
    const b = new THREE.Mesh(new THREE.SphereGeometry(0.016, 10, 8), berryMat);
    b.position.set(bx, by, bz);
    hollyGroup.add(b);
  });
  deskScene.add(hollyGroup);

  // Small crimson Christmas ornament resting on desk
  const deskOrnGroup = new THREE.Group();
  deskOrnGroup.position.set(-0.62, 0.095, 0.32);
  const deskBauble = new THREE.Mesh(
    new THREE.SphereGeometry(0.095, 18, 14),
    new THREE.MeshStandardMaterial({ color: 0x9e1b24, metalness: 0.52, roughness: 0.24 })
  );
  const deskCap = new THREE.Mesh(
    new THREE.CylinderGeometry(0.024, 0.028, 0.03, 12),
    new THREE.MeshStandardMaterial({ color: 0xd8b256, metalness: 0.78, roughness: 0.28 })
  );
  deskCap.position.set(0.07, 0.06, -0.02);
  deskCap.rotation.z = -0.85;
  deskOrnGroup.add(deskBauble, deskCap);
  deskScene.add(deskOrnGroup);

  // Fountain pen resting diagonally beside the parchment
  const penGroup = new THREE.Group();
  penGroup.position.set(0.64, 0.018, 0.22);
  penGroup.rotation.y = 0.28;
  const penBarrel = new THREE.Mesh(
    new THREE.CylinderGeometry(0.012, 0.014, 0.42, 12),
    new THREE.MeshStandardMaterial({ color: 0x1a171c, metalness: 0.35, roughness: 0.3 })
  );
  penBarrel.rotation.x = Math.PI * 0.5;
  const penNib = new THREE.Mesh(
    new THREE.ConeGeometry(0.011, 0.065, 10),
    new THREE.MeshStandardMaterial({ color: 0xe0ba60, metalness: 0.85, roughness: 0.22 })
  );
  penNib.rotation.x = -Math.PI * 0.5;
  penNib.position.z = -0.24;
  penGroup.add(penBarrel, penNib);
  deskScene.add(penGroup);

  // Subtle shadow plane beneath parchment
  const paperShadow = new THREE.Mesh(
    new THREE.PlaneGeometry(0.94, 1.18),
    new THREE.MeshBasicMaterial({ color: 0x080402, transparent: true, opacity: 0.48, depthWrite: false })
  );
  paperShadow.rotation.x = -Math.PI * 0.5;
  paperShadow.position.set(0.012, 0.002, 0.032);
  deskScene.add(paperShadow);

  // Parchment letter mesh (visible during writing, snowflake, and star drawing)
  const parchmentMat = new THREE.MeshStandardMaterial({
    map: paperTex,
    transparent: true,
    roughness: 0.88,
    metalness: 0.02
  });
  const parchmentMesh = new THREE.Mesh(new THREE.PlaneGeometry(0.92, 1.15), parchmentMat);
  parchmentMesh.rotation.x = -Math.PI * 0.5;
  parchmentMesh.position.set(0, 0.008, 0.02);
  deskScene.add(parchmentMesh);

  // 3D Folding Envelope assembly (replaces flat parchment smoothly as the letter folds itself!)
  const envelopeGroup = new THREE.Group();
  envelopeGroup.position.set(0, 0.014, 0.06);
  envelopeGroup.visible = false;
  const envPaperMat = new THREE.MeshStandardMaterial({ color: 0xead9b5, roughness: 0.86, side: THREE.DoubleSide });
  const envBase = new THREE.Mesh(new THREE.PlaneGeometry(0.68, 0.44), envPaperMat);
  envBase.rotation.x = -Math.PI * 0.5;
  envelopeGroup.add(envBase);

  const envBottomPivot = new THREE.Group();
  envBottomPivot.position.set(0, 0.003, 0.22);
  const envBottomFlap = new THREE.Mesh(new THREE.PlaneGeometry(0.68, 0.24), envPaperMat);
  envBottomFlap.rotation.x = -Math.PI * 0.5;
  envBottomFlap.position.set(0, 0, 0.12);
  envBottomPivot.add(envBottomFlap);
  envelopeGroup.add(envBottomPivot);

  const envTopPivot = new THREE.Group();
  envTopPivot.position.set(0, 0.006, -0.22);
  const flapTri = new THREE.Shape();
  flapTri.moveTo(-0.34, 0);
  flapTri.lineTo(0.34, 0);
  flapTri.lineTo(0, -0.26);
  flapTri.closePath();
  const envTopFlap = new THREE.Mesh(new THREE.ShapeGeometry(flapTri), envPaperMat);
  envTopFlap.rotation.x = Math.PI * 0.5;
  envTopPivot.add(envTopFlap);
  envelopeGroup.add(envTopPivot);

  const envSeal = new THREE.Mesh(
    new THREE.CylinderGeometry(0.036, 0.038, 0.012, 16),
    new THREE.MeshStandardMaterial({
      color: 0xd9a83c,
      emissive: 0x9b6414,
      emissiveIntensity: 0.45,
      metalness: 0.65,
      roughness: 0.3
    })
  );
  envSeal.position.set(0, 0.016, 0.02);
  envSeal.scale.setScalar(0.001);
  envelopeGroup.add(envSeal);
  deskScene.add(envelopeGroup);

  // Delicate 3D glowing snowflake (Part 3)
  const snowflakeGroup = new THREE.Group();
  const flakeMat = new THREE.MeshBasicMaterial({ color: 0xeaf6ff, transparent: true, opacity: 0.92 });
  for (let i = 0; i < 3; i++) {
    const bar = new THREE.Mesh(new THREE.BoxGeometry(0.068, 0.004, 0.008), flakeMat);
    bar.rotation.y = (i * Math.PI) / 3;
    snowflakeGroup.add(bar);
  }
  snowflakeGroup.visible = false;
  deskScene.add(snowflakeGroup);

  // Glowing golden spark & tiny rising dust particles (Part 3 & 4)
  const sparkMesh = new THREE.Mesh(
    new THREE.SphereGeometry(0.016, 12, 10),
    new THREE.MeshBasicMaterial({ color: 0xffe99a })
  );
  sparkMesh.visible = false;
  deskScene.add(sparkMesh);

  const moteCount = 28;
  const motePos = new Float32Array(moteCount * 3);
  const moteVel = new Float32Array(moteCount);
  for (let i = 0; i < moteCount; i++) {
    motePos[i * 3] = (Math.random() - 0.5) * 0.24;
    motePos[i * 3 + 1] = 0.02 + Math.random() * 0.28;
    motePos[i * 3 + 2] = 0.34 + (Math.random() - 0.5) * 0.24;
    moteVel[i] = 0.06 + Math.random() * 0.08;
  }
  const moteGeo = new THREE.BufferGeometry();
  moteGeo.setAttribute('position', new THREE.BufferAttribute(motePos, 3));
  const moteMat = new THREE.PointsMaterial({
    color: 0xffdf82,
    map: dotTex,
    size: 0.032,
    transparent: true,
    opacity: 0,
    depthWrite: false,
    blending: THREE.AdditiveBlending
  });
  const motePts = new THREE.Points(moteGeo, moteMat);
  deskScene.add(motePts);

  // Floating 3D Golden Star emerging from the envelope (Part 5)
  const starExtrude = new THREE.ExtrudeGeometry(createStarShape(0.08, 0.034), {
    depth: 0.018,
    bevelEnabled: true,
    bevelSize: 0.006,
    bevelThickness: 0.006,
    bevelSegments: 2
  });
  starExtrude.center();
  const deskStarMat = new THREE.MeshStandardMaterial({
    color: 0xffe48a,
    emissive: 0xffbc3b,
    emissiveIntensity: 1.4,
    metalness: 0.45,
    roughness: 0.2
  });
  const deskStar = new THREE.Mesh(starExtrude, deskStarMat);
  deskStar.visible = false;
  deskScene.add(deskStar);

  // ==========================================================================
  // SCENE A.5: CINEMATIC 3D OPENING CREDITS (THE SAME STAR TRAVELS THROUGH 3 SHOTS)
  // ==========================================================================
  const creditsScene = new THREE.Scene();
  creditsScene.background = new THREE.Color(0x040918);
  creditsScene.fog = new THREE.FogExp2(0x050b1c, 0.08);

  const creditsAmbient = new THREE.AmbientLight(0x3a5280, 0.45);
  const creditsStarLight = new THREE.PointLight(0xffd272, 2.2, 9.0, 1.5);
  creditsScene.add(creditsAmbient, creditsStarLight);

  // Traveling 3D Golden Star (EXACT same starExtrude geometry as the letter & Christmas tree!)
  const creditsStarMat = new THREE.MeshStandardMaterial({
    color: 0xffe68a,
    emissive: 0xffbe3b,
    emissiveIntensity: 1.55,
    metalness: 0.45,
    roughness: 0.2
  });
  const creditsStar = new THREE.Mesh(starExtrude, creditsStarMat);
  creditsStar.scale.setScalar(1.35);
  creditsScene.add(creditsStar);

  // Shot 1 prop: Vintage warm amber winter streetlamp in snowfall
  const lampGroup = new THREE.Group();
  lampGroup.position.set(1.15, -0.35, -0.8);
  const ironLampMat = new THREE.MeshStandardMaterial({ color: 0x18202e, metalness: 0.6, roughness: 0.5 });
  const lampPost = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.065, 3.2, 10), ironLampMat);
  lampPost.position.y = -0.7;
  const lampCap = new THREE.Mesh(new THREE.ConeGeometry(0.26, 0.22, 6), ironLampMat);
  lampCap.position.y = 1.24;
  const lampGlass = new THREE.Mesh(
    new THREE.CylinderGeometry(0.18, 0.13, 0.4, 6),
    new THREE.MeshBasicMaterial({ color: 0xffdf94 })
  );
  lampGlass.position.y = 0.94;
  const lampWarmLight = new THREE.PointLight(0xffbe5c, 2.6, 8.5, 1.5);
  lampWarmLight.position.set(0, 0.94, 0.2);
  lampGroup.add(lampPost, lampCap, lampGlass, lampWarmLight);
  lampGroup.visible = false;
  creditsScene.add(lampGroup);

  // Shot 2 prop: Close-up rotating deep-crimson & gold glass Christmas ornament
  const ornamentGroup = new THREE.Group();
  ornamentGroup.position.set(0.65, 0.08, -0.2);
  const ornSphere = new THREE.Mesh(
    new THREE.SphereGeometry(0.42, 28, 22),
    new THREE.MeshStandardMaterial({ color: 0x9b1826, metalness: 0.68, roughness: 0.16 })
  );
  const ornBand = new THREE.Mesh(
    new THREE.TorusGeometry(0.422, 0.016, 10, 32),
    new THREE.MeshStandardMaterial({ color: 0xe6be64, metalness: 0.82, roughness: 0.22 })
  );
  ornBand.rotation.x = Math.PI * 0.48;
  const ornCap = new THREE.Mesh(
    new THREE.CylinderGeometry(0.095, 0.11, 0.11, 14),
    new THREE.MeshStandardMaterial({ color: 0xd9b052, metalness: 0.8, roughness: 0.25 })
  );
  ornCap.position.y = 0.44;
  const ornString = new THREE.Mesh(
    new THREE.CylinderGeometry(0.006, 0.006, 2.0, 6),
    new THREE.MeshBasicMaterial({ color: 0xe8c97a })
  );
  ornString.position.y = 1.48;
  ornamentGroup.add(ornSphere, ornBand, ornCap, ornString);
  ornamentGroup.visible = false;
  creditsScene.add(ornamentGroup);

  // Shot 3 prop: Sweeping string of 11 warm 3D Christmas lights illuminating sequentially
  const magicGroup = new THREE.Group();
  const magicBulbs: Array<{ mat: THREE.MeshStandardMaterial }> = [];
  const magicBulbGeo = new THREE.SphereGeometry(0.048, 10, 8);
  for (let i = 0; i < 11; i++) {
    const f = i / 10;
    const x = -2.4 + f * 4.8;
    const y = 0.72 - Math.sin(f * Math.PI) * 0.58;
    const z = -0.6 + Math.cos(f * Math.PI) * 0.35;
    const mat = new THREE.MeshStandardMaterial({
      color: 0x3b352c,
      emissive: 0xffcb66,
      emissiveIntensity: 0,
      roughness: 0.25
    });
    const bulb = new THREE.Mesh(magicBulbGeo, mat);
    bulb.position.set(x, y, z);
    magicGroup.add(bulb);
    magicBulbs.push({ mat });
  }
  magicGroup.visible = false;
  creditsScene.add(magicGroup);

  // Reusable drifting snow for creditsScene
  const creditsSnowCount = 220;
  const creditsSnowPos = new Float32Array(creditsSnowCount * 3);
  for (let i = 0; i < creditsSnowCount; i++) {
    creditsSnowPos[i * 3] = (Math.random() - 0.5) * 10;
    creditsSnowPos[i * 3 + 1] = (Math.random() - 0.5) * 6;
    creditsSnowPos[i * 3 + 2] = (Math.random() - 0.5) * 7;
  }
  const creditsSnowGeo = new THREE.BufferGeometry();
  creditsSnowGeo.setAttribute('position', new THREE.BufferAttribute(creditsSnowPos, 3));
  const creditsSnowPts = new THREE.Points(
    creditsSnowGeo,
    new THREE.PointsMaterial({
      color: 0xeaf4ff,
      map: dotTex,
      size: 0.075,
      transparent: true,
      opacity: 0.65,
      depthWrite: false
    })
  );
  creditsScene.add(creditsSnowPts);

  // ==========================================================================
  // SCENE B: MINIATURE SNOWY CHRISTMAS TREE LOADING WORLD (PARTS 6-9)
  // ==========================================================================
  const treeScene = new THREE.Scene();
  treeScene.background = new THREE.Color(0x0a162c);
  treeScene.fog = new THREE.FogExp2(0x0c1932, 0.055);

  const treeAmbient = new THREE.AmbientLight(0x5273a8, 0.48);
  const treeMoon = new THREE.DirectionalLight(0xa4c4f4, 0.58);
  treeMoon.position.set(-4, 7, 5);
  const treeWarmLight = new THREE.PointLight(0xffbe5c, 0, 10, 1.5);
  treeWarmLight.position.set(0, 1.85, 0.65);
  const treeStarLight = new THREE.PointLight(0xffd770, 0, 8.5, 1.5);
  treeStarLight.position.set(0, 2.75, 0.15);
  treeScene.add(treeAmbient, treeMoon, treeWarmLight, treeStarLight);

  // Sculpted snowy hill ground
  const hillGeo = new THREE.SphereGeometry(14, 32, 18, 0, Math.PI * 2, 0, Math.PI * 0.45);
  const hillMesh = new THREE.Mesh(
    hillGeo,
    new THREE.MeshStandardMaterial({ color: 0xdce8f8, roughness: 0.88 })
  );
  hillMesh.position.set(0, -13.95, 0);
  treeScene.add(hillMesh);

  // Distant pine silhouettes & tiny glowing horizon windows (Stage 5)
  const silhouetteMat = new THREE.MeshStandardMaterial({ color: 0x0f1f34, roughness: 0.95 });
  for (let i = 0; i < 18; i++) {
    const a = -Math.PI * 0.9 + (i / 17) * Math.PI * 0.8;
    const dist = 8.5 + (i % 3) * 2.2;
    const h = 1.6 + (i % 4) * 0.55;
    const pine = new THREE.Mesh(new THREE.ConeGeometry(h * 0.34, h, 7), silhouetteMat);
    pine.position.set(Math.cos(a) * dist, h * 0.42 - 0.35, Math.sin(a) * dist - 1.5);
    treeScene.add(pine);
  }

  const distantWindowMats: THREE.MeshBasicMaterial[] = [];
  const winCoords = [
    [-4.8, 0.25, -7.8],
    [-4.45, 0.25, -7.8],
    [-2.4, 0.18, -8.6],
    [2.9, 0.22, -8.2],
    [3.25, 0.22, -8.2],
    [5.1, 0.2, -7.5]
  ];
  for (const [wx, wy, wz] of winCoords) {
    const wm = new THREE.MeshBasicMaterial({ color: 0xffcb6b, transparent: true, opacity: 0 });
    distantWindowMats.push(wm);
    const wMesh = new THREE.Mesh(new THREE.PlaneGeometry(0.18, 0.22), wm);
    wMesh.position.set(wx, wy, wz);
    treeScene.add(wMesh);
  }

  // Miniature Christmas Tree (Stage 1)
  const miniTreeGroup = new THREE.Group();
  const trunk = new THREE.Mesh(
    new THREE.CylinderGeometry(0.11, 0.15, 0.46, 10),
    new THREE.MeshStandardMaterial({ color: 0x4b2e1b, roughness: 0.9 })
  );
  trunk.position.y = 0.23;
  miniTreeGroup.add(trunk);

  const foliageMat = new THREE.MeshStandardMaterial({ color: 0x1b462b, roughness: 0.82 });
  const tiers: THREE.Mesh[] = [];
  const tierSpecs = [
    { r: 0.88, h: 0.85, y: 0.78 },
    { r: 0.7, h: 0.78, y: 1.28 },
    { r: 0.5, h: 0.68, y: 1.72 },
    { r: 0.3, h: 0.56, y: 2.12 }
  ];
  for (const spec of tierSpecs) {
    const cone = new THREE.Mesh(new THREE.ConeGeometry(spec.r, spec.h, 12), foliageMat);
    cone.position.y = spec.y;
    tiers.push(cone);
    miniTreeGroup.add(cone);
  }
  miniTreeGroup.scale.setScalar(0.001);
  treeScene.add(miniTreeGroup);

  // Stage 2: Ornaments (red baubles, gold baubles, silver ornaments, tiny brass bell)
  const ornaments: Array<{ mesh: THREE.Object3D; isBell?: boolean; swings?: boolean; shown: boolean; anim: number }> = [];
  const ornSpecs: Array<{ y: number; r: number; a: number; color: number; isBell?: boolean; swings?: boolean }> = [
    { y: 0.72, r: 0.72, a: 0.3, color: 0xb81d28, swings: true },
    { y: 0.82, r: 0.68, a: 1.65, color: 0xdca842 },
    { y: 0.76, r: 0.7, a: 3.1, color: 0xc9d6e4 },
    { y: 0.84, r: 0.66, a: 4.55, color: 0xb81d28 },
    { y: 1.2, r: 0.54, a: 0.85, color: 0xdca842 },
    { y: 1.26, r: 0.52, a: 2.35, color: 0xb81d28 },
    { y: 1.22, r: 0.54, a: 3.85, color: 0xd8b154, isBell: true },
    { y: 1.3, r: 0.5, a: 5.3, color: 0xc9d6e4 },
    { y: 1.64, r: 0.36, a: 0.4, color: 0xb81d28 },
    { y: 1.68, r: 0.35, a: 2.2, color: 0xdca842 },
    { y: 1.72, r: 0.34, a: 4.1, color: 0xc9d6e4 },
    { y: 2.02, r: 0.21, a: 1.2, color: 0xdca842 }
  ];
  for (const s of ornSpecs) {
    let mesh: THREE.Object3D;
    if (s.isBell) {
      const bellGrp = new THREE.Group();
      const bellBody = new THREE.Mesh(
        new THREE.ConeGeometry(0.055, 0.08, 12),
        new THREE.MeshStandardMaterial({ color: s.color, metalness: 0.78, roughness: 0.24 })
      );
      bellGrp.add(bellBody);
      mesh = bellGrp;
    } else {
      mesh = new THREE.Mesh(
        new THREE.SphereGeometry(0.058, 14, 12),
        new THREE.MeshStandardMaterial({ color: s.color, metalness: 0.55, roughness: 0.25 })
      );
    }
    mesh.position.set(Math.cos(s.a) * s.r, s.y, Math.sin(s.a) * s.r);
    mesh.scale.setScalar(0.001);
    miniTreeGroup.add(mesh);
    ornaments.push({ mesh, isBell: s.isBell, swings: s.swings, shown: false, anim: 0 });
  }

  // Stage 3: Fairy lights wrapped spirally around branches (start unlit -> illuminate gently)
  const fairyLights: Array<{ mesh: THREE.Mesh; mat: THREE.MeshStandardMaterial; lit: number; flickerOffset: number }> = [];
  const fairyCount = 26;
  const fairyGeo = new THREE.SphereGeometry(0.026, 8, 6);
  for (let i = 0; i < fairyCount; i++) {
    const t = i / (fairyCount - 1);
    const y = 0.58 + t * 1.62;
    const r = (1 - t * 0.76) * 0.78;
    const a = t * Math.PI * 7.2;
    const mat = new THREE.MeshStandardMaterial({
      color: 0x3b352c,
      emissive: 0xffc864,
      emissiveIntensity: 0,
      roughness: 0.3
    });
    const bulb = new THREE.Mesh(fairyGeo, mat);
    bulb.position.set(Math.cos(a) * r, y, Math.sin(a) * r);
    bulb.visible = false;
    miniTreeGroup.add(bulb);
    fairyLights.push({ mesh: bulb, mat, lit: 0, flickerOffset: i * 1.37 });
  }

  // Stage 4: Wrapped presents beneath the tree
  const presents: Array<{ group: THREE.Group; shakes?: boolean; shown: boolean; anim: number }> = [];
  const presentSpecs = [
    { x: -0.52, z: 0.42, w: 0.28, h: 0.22, d: 0.26, box: 0x9c2c2c, ribbon: 0xe6c16c, rot: 0.3 },
    { x: 0.46, z: 0.48, w: 0.24, h: 0.18, d: 0.24, box: 0x265438, ribbon: 0xf2e4c4, rot: -0.4 },
    { x: -0.14, z: 0.62, w: 0.2, h: 0.15, d: 0.18, box: 0xefe3ca, ribbon: 0xa62a2a, rot: 0.18, shakes: true },
    { x: 0.64, z: -0.08, w: 0.26, h: 0.24, d: 0.22, box: 0xc99a3e, ribbon: 0x244a32, rot: 0.65 },
    { x: -0.68, z: -0.12, w: 0.22, h: 0.19, d: 0.22, box: 0x8d2b32, ribbon: 0xf2e2be, rot: -0.5 }
  ];
  for (const ps of presentSpecs) {
    const g = new THREE.Group();
    const boxMesh = new THREE.Mesh(
      new THREE.BoxGeometry(ps.w, ps.h, ps.d),
      new THREE.MeshStandardMaterial({ color: ps.box, roughness: 0.72 })
    );
    boxMesh.position.y = ps.h * 0.5;
    const ribMat = new THREE.MeshStandardMaterial({ color: ps.ribbon, roughness: 0.42, metalness: 0.2 });
    const rib1 = new THREE.Mesh(new THREE.BoxGeometry(ps.w + 0.012, ps.h + 0.012, 0.036), ribMat);
    rib1.position.y = ps.h * 0.5;
    const rib2 = new THREE.Mesh(new THREE.BoxGeometry(0.036, ps.h + 0.012, ps.d + 0.012), ribMat);
    rib2.position.y = ps.h * 0.5;
    g.add(boxMesh, rib1, rib2);
    g.position.set(ps.x, 0, ps.z);
    g.rotation.y = ps.rot;
    g.scale.setScalar(0.001);
    treeScene.add(g);
    presents.push({ group: g, shakes: ps.shakes, shown: false, anim: 0 });
  }

  // The Tree Star (arrives from the letter!)
  const treeStarMat = new THREE.MeshStandardMaterial({
    color: 0xffe68a,
    emissive: 0xffbe3b,
    emissiveIntensity: 1.5,
    metalness: 0.42,
    roughness: 0.2
  });
  const treeStar = new THREE.Mesh(starExtrude, treeStarMat);
  treeStar.scale.setScalar(1.65);
  treeStar.position.set(0, 4.2, 0);
  treeScene.add(treeStar);

  // Reusable snowfall particle system for Scene B
  const treeSnowCount = 340;
  const treeSnowPos = new Float32Array(treeSnowCount * 3);
  for (let i = 0; i < treeSnowCount; i++) {
    treeSnowPos[i * 3] = (Math.random() - 0.5) * 14;
    treeSnowPos[i * 3 + 1] = Math.random() * 8;
    treeSnowPos[i * 3 + 2] = (Math.random() - 0.5) * 12;
  }
  const treeSnowGeo = new THREE.BufferGeometry();
  treeSnowGeo.setAttribute('position', new THREE.BufferAttribute(treeSnowPos, 3));
  const treeSnowMat = new THREE.PointsMaterial({
    color: 0xedf6ff,
    map: dotTex,
    size: 0.085,
    transparent: true,
    opacity: 0.45,
    depthWrite: false
  });
  const treeSnowPts = new THREE.Points(treeSnowGeo, treeSnowMat);
  treeScene.add(treeSnowPts);

  // Stage 3: Restrained golden magical dust emerging from Christmas tree lights toward the title
  const treeDustCount = 46;
  const treeDustPos = new Float32Array(treeDustCount * 3);
  const treeDustVel = new Float32Array(treeDustCount);
  const treeDustPhase = new Float32Array(treeDustCount);
  for (let i = 0; i < treeDustCount; i++) {
    const a = Math.random() * Math.PI * 2;
    const r = 0.2 + Math.random() * 0.95;
    treeDustPos[i * 3] = Math.cos(a) * r;
    treeDustPos[i * 3 + 1] = 0.65 + Math.random() * 2.9;
    treeDustPos[i * 3 + 2] = Math.sin(a) * r;
    treeDustVel[i] = 0.22 + Math.random() * 0.24;
    treeDustPhase[i] = Math.random() * Math.PI * 2;
  }
  const treeDustGeo = new THREE.BufferGeometry();
  treeDustGeo.setAttribute('position', new THREE.BufferAttribute(treeDustPos, 3));
  const treeDustMat = new THREE.PointsMaterial({
    color: 0xffe28f,
    map: dotTex,
    size: 0.068,
    transparent: true,
    opacity: 0,
    depthWrite: false,
    blending: THREE.AdditiveBlending
  });
  const treeDustPts = new THREE.Points(treeDustGeo, treeDustMat);
  treeScene.add(treeDustPts);

  // Stage 4 & 5: In-world cinematic title canvas ("A CHRISTMAS / STORY / EVERY WISH BEGINS SOMEWHERE.")
  const titleCanvas = document.createElement('canvas');
  titleCanvas.width = 1280;
  titleCanvas.height = 560;
  const titleCtx = titleCanvas.getContext('2d')!;
  const titleTex = new THREE.CanvasTexture(titleCanvas);
  titleTex.colorSpace = THREE.SRGBColorSpace;
  titleTex.anisotropy = 4;
  const titleMat = new THREE.MeshBasicMaterial({
    map: titleTex,
    transparent: true,
    opacity: 1,
    depthWrite: false
  });
  const titlePlane = new THREE.Mesh(new THREE.PlaneGeometry(4.4, 1.92), titleMat);
  titlePlane.position.set(0, 3.36, 0.25);
  titlePlane.visible = false;
  treeScene.add(titlePlane);

  const drawSpacedLine = (
    text: string,
    y: number,
    font: string,
    tracking: number,
    reveal: number,
    fillStyle: string,
    glowColor: string,
    glowBlur: number,
    shimmerPhase: number
  ) => {
    if (reveal <= 0.001) return;
    titleCtx.save();
    titleCtx.font = font;
    titleCtx.textBaseline = 'middle';
    const chars = Array.from(text);
    const widths = chars.map(ch => titleCtx.measureText(ch).width);
    const totalW = widths.reduce((a, b) => a + b, 0) + tracking * Math.max(0, chars.length - 1);
    let x = (titleCanvas.width - totalW) * 0.5;

    for (let i = 0; i < chars.length; i++) {
      const charT = Math.max(0, Math.min(1, reveal * (chars.length + 2.2) - i * 0.85));
      if (charT > 0.01) {
        const shimmer = 0.88 + 0.12 * Math.sin(shimmerPhase * 2.4 - i * 0.55);
        titleCtx.globalAlpha = easeInOut(charT) * shimmer;
        titleCtx.shadowColor = glowColor;
        titleCtx.shadowBlur = glowBlur;
        titleCtx.fillStyle = fillStyle;
        titleCtx.fillText(chars[i], x, y);
      }
      x += widths[i] + tracking;
    }
    titleCtx.restore();
  };

  const redrawIntroTitle = (
    topReveal: number,
    mainReveal: number,
    tagReveal: number,
    warmth: number,
    globalAlpha: number,
    shimmerPhase: number
  ) => {
    titleCtx.clearRect(0, 0, titleCanvas.width, titleCanvas.height);
    if (globalAlpha <= 0.002) {
      titleTex.needsUpdate = true;
      return;
    }
    const w = Math.max(0, Math.min(1, warmth));
    const glowColor =
      w > 0.2
        ? `rgba(255, 206, 112, ${(0.58 * w).toFixed(3)})`
        : 'rgba(148, 184, 224, 0.24)';
    const ivory = w > 0.2 ? '#f7f0df' : '#d6e2f0';
    const tagColor = w > 0.2 ? 'rgba(244, 226, 186, 0.92)' : 'rgba(190, 210, 232, 0.78)';

    titleCtx.save();
    titleCtx.globalAlpha = globalAlpha;
    drawSpacedLine(
      'A CHRISTMAS',
      138,
      '400 50px Georgia, "Times New Roman", serif',
      18,
      topReveal,
      ivory,
      glowColor,
      16 * w + 4,
      shimmerPhase
    );
    drawSpacedLine(
      'STORY',
      268,
      '400 132px Georgia, "Times New Roman", serif',
      24,
      mainReveal,
      ivory,
      glowColor,
      24 * w + 6,
      shimmerPhase * 0.9
    );
    if (tagReveal > 0.01) {
      titleCtx.save();
      titleCtx.globalAlpha = globalAlpha * easeInOut(tagReveal);
      titleCtx.font = 'italic 30px Georgia, "Times New Roman", serif';
      titleCtx.textAlign = 'center';
      titleCtx.textBaseline = 'middle';
      titleCtx.shadowColor = 'rgba(6, 12, 24, 0.78)';
      titleCtx.shadowBlur = 12;
      titleCtx.fillStyle = tagColor;
      titleCtx.fillText('EVERY WISH BEGINS SOMEWHERE.', titleCanvas.width * 0.5, 404);
      titleCtx.restore();
    }
    titleCtx.restore();
    titleTex.needsUpdate = true;
  };

  // ==========================================================================
  // TIMELINE & SKIP CONTROLLER
  // ==========================================================================
  let skipHoldSec = 0;
  let skipped = false;
  let skipLocked = false;
  let activeScene: 'desk' | 'credits' | 'tree' = 'desk';
  let elapsed = 0;
  let lastTime = performance.now();
  let snowSpeed = 0.72;
  let candleBaseIntensity = 0;
  let snowIntensity = 0.45;
  let letterRevealFinished = false;
  let totalChars = paragraphLayout.reduce((acc, b) => acc + b.charCount, 0);

  const triggerSkip = () => {
    if (skipLocked || skipped) return;
    skipped = true;
    skipLocked = true;
    if (skipButtonEl) skipButtonEl.style.display = 'none';
    skipHintEl.classList.remove('visible');
  };

  const onDirectSkipKey = (e: KeyboardEvent) => {
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    if (skipButtonEl) triggerSkip();
  };
  const onDirectSkipClick = (e: MouseEvent) => {
    e.stopPropagation();
    triggerSkip();
  };

  if (skipButtonEl) {
    skipButtonEl.style.display = 'inline-block';
    window.addEventListener('keydown', onDirectSkipKey);
    skipButtonEl.addEventListener('click', onDirectSkipClick);
  } else {
    skipFillEl.style.width = '0%';
    skipHintEl.classList.add('visible');
  }
  if (creditTextEl) {
    creditTextEl.textContent = '';
    creditTextEl.style.opacity = '0';
  }
  audio.startStorybookIntroAudio();

  const updateBackgroundSystems = (dt: number) => {
    elapsed += dt;
    // Update Hold-E skip bar
    if (isEKeyHeld()) {
      skipHoldSec = Math.min(1.05, skipHoldSec + dt);
      skipFillEl.style.width = `${Math.round((skipHoldSec / 1.05) * 100)}%`;
      if (skipHoldSec >= 1.05) {
        if (!letterRevealFinished && activeScene === 'desk') {
          // Part 2: skipping during letter writing immediately reveals remaining text first!
          letterRevealFinished = true;
          redrawParchment(totalChars, 0, 0);
          skipHoldSec = 0;
          skipFillEl.style.width = '0%';
        } else {
          skipped = true;
        }
      }
    } else if (skipHoldSec > 0) {
      skipHoldSec = Math.max(0, skipHoldSec - dt * 2.5);
      skipFillEl.style.width = `${Math.round((skipHoldSec / 1.05) * 100)}%`;
    }

    if (activeScene === 'desk') {
      // Candle flicker
      const flick = Math.sin(elapsed * 11.3) * 0.08 + Math.sin(elapsed * 23.7) * 0.04;
      candleLight.intensity = Math.max(0, candleBaseIntensity + flick * candleBaseIntensity);
      flameOuter.scale.set(1 + flick * 0.35, 1 + flick * 0.5, 1 + flick * 0.35);
      flameOuter.rotation.z = Math.sin(elapsed * 7.5) * 0.08;
      flameInner.scale.set(1 + flick * 0.25, 1 + flick * 0.35, 1 + flick * 0.25);

      // Gentle window snowfall
      const arr = winSnowGeo.attributes.position.array as Float32Array;
      for (let i = 0; i < winSnowCount; i++) {
        arr[i * 3 + 1] -= dt * 0.35;
        arr[i * 3] += Math.sin(elapsed * 0.8 + i) * dt * 0.08;
        if (arr[i * 3 + 1] < 0.05) {
          arr[i * 3 + 1] = 2.85;
          arr[i * 3] = (Math.random() - 0.5) * 3.8;
        }
      }
      winSnowGeo.attributes.position.needsUpdate = true;

      // Rising golden dust motes when star glows
      if (moteMat.opacity > 0.01) {
        const ma = moteGeo.attributes.position.array as Float32Array;
        for (let i = 0; i < moteCount; i++) {
          ma[i * 3 + 1] += dt * moteVel[i];
          if (ma[i * 3 + 1] > 0.42) {
            ma[i * 3 + 1] = 0.02;
            ma[i * 3] = (Math.random() - 0.5) * 0.24;
            ma[i * 3 + 2] = 0.34 + (Math.random() - 0.5) * 0.24;
          }
        }
        moteGeo.attributes.position.needsUpdate = true;
      }

      renderer.render(deskScene, introCamera);
    } else if (activeScene === 'credits') {
      // Drifting midnight snow for opening credits shots
      const arr = creditsSnowGeo.attributes.position.array as Float32Array;
      for (let i = 0; i < creditsSnowCount; i++) {
        arr[i * 3 + 1] -= dt * 0.55;
        arr[i * 3] += Math.sin(elapsed * 0.85 + i) * dt * 0.12;
        if (arr[i * 3 + 1] < -3.0) {
          arr[i * 3 + 1] = 3.0;
          arr[i * 3] = (Math.random() - 0.5) * 10;
        }
      }
      creditsSnowGeo.attributes.position.needsUpdate = true;
      creditsStar.rotation.y += dt * 1.4;
      if (ornamentGroup.visible) {
        ornamentGroup.rotation.y += dt * 0.52;
      }
      renderer.render(creditsScene, introCamera);
    } else {
      // Scene B snowfall
      const arr = treeSnowGeo.attributes.position.array as Float32Array;
      for (let i = 0; i < treeSnowCount; i++) {
        arr[i * 3 + 1] -= dt * snowSpeed;
        arr[i * 3] += Math.sin(elapsed * 0.9 + i * 0.7) * dt * 0.14;
        if (arr[i * 3 + 1] < 0) {
          arr[i * 3 + 1] = 7.8;
          arr[i * 3] = (Math.random() - 0.5) * 14;
          arr[i * 3 + 2] = (Math.random() - 0.5) * 12;
        }
      }
      treeSnowGeo.attributes.position.needsUpdate = true;
      treeSnowMat.opacity = snowIntensity;

      // Animate popped ornaments & swinging red bauble
      for (const o of ornaments) {
        if (o.shown && o.anim < 1) {
          o.anim = Math.min(1, o.anim + dt * 3.2);
          o.mesh.scale.setScalar(Math.max(0.001, easeOutBack(o.anim)));
        }
        if (o.swings && o.shown) {
          o.mesh.rotation.z = Math.sin(elapsed * 2.8) * 0.12 * Math.exp(-Math.max(0, o.anim - 0.5) * 0.4);
        }
      }
      for (const p of presents) {
        if (p.shown && p.anim < 1) {
          p.anim = Math.min(1, p.anim + dt * 3.0);
          p.group.scale.setScalar(Math.max(0.001, easeOutBack(p.anim)));
        }
      }

      // Gentle upward golden dust from tree lights toward the title
      if (treeDustMat.opacity > 0.01) {
        const da = treeDustGeo.attributes.position.array as Float32Array;
        for (let i = 0; i < treeDustCount; i++) {
          da[i * 3 + 1] += dt * treeDustVel[i];
          da[i * 3] += Math.sin(elapsed * 1.1 + treeDustPhase[i]) * dt * 0.08;
          if (da[i * 3 + 1] > 4.2) {
            const a = Math.random() * Math.PI * 2;
            const r = 0.18 + Math.random() * 0.85;
            da[i * 3] = Math.cos(a) * r;
            da[i * 3 + 1] = 0.65 + Math.random() * 0.9;
            da[i * 3 + 2] = Math.sin(a) * r;
          }
        }
        treeDustGeo.attributes.position.needsUpdate = true;
      }

      if (titlePlane.visible) {
        const narrowScale = Math.min(1, Math.max(0.66, introCamera.aspect / 1.45));
        titlePlane.scale.setScalar(narrowScale);
        titlePlane.lookAt(introCamera.position);
      }

      renderer.render(treeScene, introCamera);
    }
  };

  const runBeat = (durationSec: number, onStep: (t: number, dt: number) => void): Promise<boolean> =>
    new Promise(resolve => {
      const start = performance.now();
      const tick = (now: number) => {
        const dt = Math.min(0.05, Math.max(0.001, (now - lastTime) / 1000));
        lastTime = now;
        if (skipped || isAborted()) {
          resolve(false);
          return;
        }
        const t = Math.min(1, (now - start) / Math.max(1, durationSec * 1000));
        onStep(t, dt);
        updateBackgroundSystems(dt);
        if (t >= 1) resolve(true);
        else requestAnimationFrame(tick);
      };
      requestAnimationFrame(tick);
    });

  // Start real background asset warm-up tasks progressively during Scene B
  let nextTaskIdx = 0;
  const runNextLoadingTask = async () => {
    if (nextTaskIdx < loadingTasks.length) {
      const fn = loadingTasks[nextTaskIdx++];
      try {
        await fn();
      } catch {
        // non-fatal warm-up error
      }
    }
  };

  try {
    // ------------------------------------------------------------------------
    // PART 1: DARKNESS (1.8s) -> CANDLELIGHT REVEALS THE WOODEN DESK (2.6s)
    // ------------------------------------------------------------------------
    introCamera.position.set(0.06, 1.52, 0.92);
    introCamera.lookAt(0, 0.02, 0.06);

    let ok = await runBeat(1.8, () => {
      veil.style.opacity = '1';
      candleBaseIntensity = 0;
    });

    if (ok) {
      const cStart = new THREE.Vector3(0.14, 1.56, 1.05);
      const cEnd = new THREE.Vector3(0.02, 1.32, 0.72);
      ok = await runBeat(2.5, t => {
        const e = easeInOut(t);
        veil.style.opacity = String(1 - e);
        candleBaseIntensity = e * 2.15;
        introCamera.position.lerpVectors(cStart, cEnd, e);
        introCamera.lookAt(0, 0.02, 0.04);
      });
    }

    // ------------------------------------------------------------------------
    // PART 2: THE LETTER WRITES ITSELF (PROGRESSIVE HANDWRITTEN REVEAL)
    // ------------------------------------------------------------------------
    if (ok) {
      let charsSoFar = 0;
      if (opts.voice) {
        void opts.voice.preloadScene('opening-letter');
      }
      for (let pi = 0; pi < LETTER_PARAGRAPHS.length; pi++) {
        if (!ok || letterRevealFinished) break;
        const p = LETTER_PARAGRAPHS[pi];
        const block = paragraphLayout[pi];
        audio.playIntroParagraphAccent(Boolean(p.ominous));

        if (opts.voice) {
          opts.voice.speak({
            speaker: 'Elfie',
            text: p.text,
            voiceId: `elfie_letter_${String(pi + 1).padStart(2, '0')}`
          });
        }

        if (p.ominous) {
          // Atmosphere cools slightly on "but this year, something went wrong."
          deskAmbient.color.setHex(0x1b2b4a);
          candleBaseIntensity = 1.65;
        }

        const writeDur = Math.max(0.95, block.charCount * 0.024);
        const startChars = charsSoFar;
        ok = await runBeat(writeDur, t => {
          if (letterRevealFinished) return;
          const nextCount = startChars + Math.floor(t * block.charCount);
          redrawParchment(nextCount, 0, 0);
        });
        charsSoFar += block.charCount;
        if (!ok) break;
        redrawParchment(letterRevealFinished ? totalChars : charsSoFar, 0, 0);

        // Allow Elfie's spoken line to finish naturally before moving to the next paragraph
        if (opts.voice && !letterRevealFinished) {
          const maxWaitMs = 18000;
          const waitStart = performance.now();
          while (ok && !letterRevealFinished && opts.voice.isSpeaking() && performance.now() - waitStart < maxWaitMs) {
            ok = await runBeat(0.12, () => { });
          }
        }

        if (!letterRevealFinished && ok) {
          ok = await runBeat(p.pauseAfterSec, () => { });
        }
      }
      letterRevealFinished = true;
      redrawParchment(totalChars, 0, 0);
      opts.voice?.stop(0.45);
    }

    // ------------------------------------------------------------------------
    // PART 3: THE SNOWFLAKE LANDS & MELTS INTO A GOLDEN SPARK
    // ------------------------------------------------------------------------
    if (ok) {
      snowflakeGroup.visible = true;
      const flakeStart = new THREE.Vector3(-0.08, 0.85, 0.24);
      const flakeEnd = new THREE.Vector3(0, 0.024, 0.37);
      ok = await runBeat(2.2, t => {
        const e = easeInOut(t);
        snowflakeGroup.position.lerpVectors(flakeStart, flakeEnd, e);
        snowflakeGroup.position.x += Math.sin(t * Math.PI * 3) * 0.03 * (1 - t);
        snowflakeGroup.rotation.y = t * Math.PI * 2.2;
        snowflakeGroup.rotation.x = Math.sin(t * Math.PI * 2) * 0.25;
      });
    }

    if (ok) {
      audio.playIntroSnowflakeChime();
      sparkMesh.visible = true;
      sparkMesh.position.set(0, 0.026, 0.37);
      sparkMesh.scale.setScalar(0.01);
      ok = await runBeat(0.85, t => {
        const e = easeInOut(t);
        snowflakeGroup.scale.setScalar(Math.max(0.001, 1 - e));
        sparkMesh.scale.setScalar(0.01 + e * 1.15);
        starDeskLight.intensity = e * 0.85;
      });
      snowflakeGroup.visible = false;
    }

    // ------------------------------------------------------------------------
    // PART 4: THE SPARK DRAWS A FIVE-POINTED STAR ON THE PARCHMENT
    // ------------------------------------------------------------------------
    if (ok) {
      audio.playIntroSparkShimmer();
      const totalSegs = starPath.length - 1;
      ok = await runBeat(2.6, t => {
        const e = easeInOut(t);
        redrawParchment(totalChars, e, e * 0.55);
        const exact = e * totalSegs;
        const idx = Math.min(totalSegs - 1, Math.floor(exact));
        const f = exact - idx;
        const a = starPath[idx];
        const b = starPath[idx + 1];
        const px = a.x + (b.x - a.x) * f;
        const py = a.y + (b.y - a.y) * f;
        // Map parchment canvas (1024x1280) to 3D parchment plane (0.92 x 1.15) at z=0.02
        const wx = ((px / 1024) - 0.5) * 0.92;
        const wz = 0.02 + ((py / 1280) - 0.5) * 1.15;
        sparkMesh.position.set(wx, 0.025, wz);
        starDeskLight.position.set(wx, 0.16, wz);
        starDeskLight.intensity = 0.85 + e * 0.75;
        moteMat.opacity = e * 0.75;
      });
    }

    // Completed star warm glow pulse + candle reaction
    if (ok) {
      sparkMesh.visible = false;
      ok = await runBeat(1.1, t => {
        const pulse = Math.sin(t * Math.PI);
        redrawParchment(totalChars, 1, 0.55 + pulse * 0.45);
        starDeskLight.intensity = 1.6 + pulse * 0.8;
        candleBaseIntensity = 1.9 + pulse * 0.5;
        moteMat.opacity = 0.75 * (1 - t * 0.4);
      });
    }

    // ------------------------------------------------------------------------
    // PART 5: THE LETTER FOLDS INTO AN ENVELOPE & STAR FLOATS TO CAMERA
    // ------------------------------------------------------------------------
    if (ok) {
      audio.playIntroPaperFold();
      envelopeGroup.visible = true;
      envBottomPivot.rotation.x = 0;
      envTopPivot.rotation.x = 0;
      ok = await runBeat(1.35, t => {
        const e = easeInOut(t);
        // Smoothly compress parchment into envelope footprint as 3D flaps fold shut
        parchmentMesh.scale.set(1 - e * 0.26, 1 - e * 0.62, 1);
        parchmentMat.opacity = Math.max(0, 1 - e * 1.35);
        paperShadow.scale.set(1 - e * 0.24, 1 - e * 0.58, 1);
        envBottomPivot.rotation.x = Math.min(1, e * 1.35) * Math.PI;
        envTopPivot.rotation.x = Math.max(0, (e - 0.25) / 0.75) * -Math.PI;
        if (e > 0.78) {
          envSeal.scale.setScalar(Math.max(0.001, (e - 0.78) / 0.22));
        }
        moteMat.opacity = Math.max(0, 0.45 * (1 - e));
      });
      parchmentMesh.visible = false;
    }

    // Golden star emerges from the envelope & approaches camera -> seamless golden bridge
    if (ok) {
      audio.playIntroSparkShimmer();
      audio.startOpeningStarJourneyMusic();
      deskStar.visible = true;
      const starStart = new THREE.Vector3(0, 0.06, 0.06);
      const starMid = new THREE.Vector3(0, 0.46, 0.22);
      const camStart = introCamera.position.clone();
      const camEnd = new THREE.Vector3(0, 0.92, 0.92);
      veil.style.background = '#ffe6a8';
      ok = await runBeat(2.35, t => {
        const e = easeInOut(t);
        if (t < 0.45) {
          const lt = easeInOut(t / 0.45);
          deskStar.position.lerpVectors(starStart, starMid, lt);
          deskStar.scale.setScalar(0.35 + lt * 0.85);
        } else {
          const lt = easeInOut((t - 0.45) / 0.55);
          const nearCam = introCamera.position.clone().add(new THREE.Vector3(0, -0.04, -0.18));
          deskStar.position.lerpVectors(starMid, nearCam, lt);
          deskStar.scale.setScalar(1.2 + lt * 3.8);
          veil.style.opacity = String(Math.pow(lt, 2.2));
        }
        deskStar.rotation.y = t * Math.PI * 2.4;
        introCamera.position.lerpVectors(camStart, camEnd, e);
        introCamera.lookAt(deskStar.position);
        starDeskLight.position.copy(deskStar.position);
        starDeskLight.intensity = 1.6 + e * 2.2;
      });
    }

    // ------------------------------------------------------------------------
    // PART 5.5: CINEMATIC 3D OPENING CREDITS (STAR TRAVELS THROUGH 3 SHOTS)
    // ------------------------------------------------------------------------
    const setCreditCaption = (text: string, t: number) => {
      if (!creditTextEl) return;
      if (creditTextEl.textContent !== text) creditTextEl.textContent = text;
      const fadeIn = Math.min(1, t / 0.24);
      const fadeOut = Math.min(1, (1 - t) / 0.22);
      const a = Math.max(0, Math.min(fadeIn, fadeOut));
      creditTextEl.style.opacity = easeInOut(a).toFixed(3);
      creditTextEl.style.transform = `translateY(${((1 - easeInOut(fadeIn)) * 8).toFixed(1)}px)`;
    };

    // Shot 1: Winter Light (streetlamp + snowfall + star) -> "AN ORIGINAL GAME"
    if (ok) {
      activeScene = 'credits';
      lampGroup.visible = true;
      ornamentGroup.visible = false;
      magicGroup.visible = false;
      introCamera.position.set(-0.3, 0.35, 3.6);
      introCamera.lookAt(0.35, 0.25, -0.5);
      ok = await runBeat(3.3, t => {
        const e = easeInOut(t);
        veil.style.opacity = String(Math.max(0, 1 - t * 3.0));
        creditsStar.position.set(-1.7 + e * 3.4, 0.55 + Math.sin(t * Math.PI) * 0.32, 0.45 - e * 0.5);
        creditsStarLight.position.copy(creditsStar.position);
        introCamera.position.set(-0.3 + e * 0.45, 0.35 + e * 0.12, 3.6 - e * 0.35);
        introCamera.lookAt(0.35, 0.25, -0.5);
        setCreditCaption('AN ORIGINAL GAME', t);
      });
      veil.style.opacity = '0';
      veil.style.background = '#03050a';
    }

    // Shot 2: Christmas (rotating crimson & gold ornament + passing star) -> "BY SINDHU"
    if (ok) {
      lampGroup.visible = false;
      ornamentGroup.visible = true;
      magicGroup.visible = false;
      introCamera.position.set(-0.15, 0.14, 2.35);
      introCamera.lookAt(0.35, 0.08, -0.2);
      ok = await runBeat(3.3, t => {
        const e = easeInOut(t);
        creditsStar.position.set(1.5 - e * 2.9, 0.32 - Math.sin(t * Math.PI) * 0.25, 0.55);
        creditsStarLight.position.copy(creditsStar.position);
        introCamera.position.set(-0.15 + e * 0.28, 0.14, 2.35 - e * 0.18);
        introCamera.lookAt(0.35, 0.08, -0.2);
        setCreditCaption('BY SINDHU', t);
      });
    }

    // Shot 3: Magic (sequentially illuminating Christmas lights + star) -> "MADE WITH LOVE, AND A LITTLE CHRISTMAS MAGIC."
    if (ok) {
      lampGroup.visible = false;
      ornamentGroup.visible = false;
      magicGroup.visible = true;
      introCamera.position.set(0, 0.22, 3.55);
      introCamera.lookAt(0, 0.24, -0.5);
      ok = await runBeat(3.7, t => {
        const e = easeInOut(t);
        const litTarget = t * magicBulbs.length * 1.15;
        for (let i = 0; i < magicBulbs.length; i++) {
          const local = Math.max(0, Math.min(1, litTarget - i));
          magicBulbs[i].mat.emissiveIntensity = local * 1.9;
          if (local > 0.1) magicBulbs[i].mat.color.setHex(0xffe6a3);
        }
        creditsStar.position.set(-1.9 + e * 2.0, 0.15 + Math.sin(t * Math.PI) * 0.42, 0.4 - e * 0.7);
        creditsStarLight.position.copy(creditsStar.position);
        introCamera.position.set(0, 0.22, 3.55 - e * 0.4);
        introCamera.lookAt(creditsStar.position.x * 0.25, 0.24, -0.5);
        setCreditCaption('MADE WITH LOVE, AND A LITTLE CHRISTMAS MAGIC.', t);
      });
      if (creditTextEl) {
        creditTextEl.textContent = '';
        creditTextEl.style.opacity = '0';
      }
    }

    // ------------------------------------------------------------------------
    // PART 6: SEAMLESS BRIDGE INTO MINIATURE CHRISTMAS TREE LOADING SCENE
    // ------------------------------------------------------------------------
    if (ok) {
      activeScene = 'tree';
      audio.setStorybookIntroPhase('tree');
      introCamera.position.set(0, 1.55, 4.75);
      introCamera.lookAt(0, 1.32, 0);

      // Stage 1: The Tree Appears + star glides down and hovers above treetop
      await runNextLoadingTask();
      ok = await runBeat(2.2, t => {
        const e = easeInOut(t);
        veil.style.opacity = String(Math.max(0, 1 - t * 2.2));
        miniTreeGroup.scale.setScalar(Math.max(0.001, e));
        // Gentle branch-settle sway as tree settles into the snow
        tiers[0].rotation.z = Math.sin(t * Math.PI * 2.5) * 0.045 * (1 - t);
        tiers[1].rotation.z = -Math.sin(t * Math.PI * 2.5) * 0.035 * (1 - t);
        treeStar.position.set(0, 4.1 - e * 1.15, 0);
        treeStar.rotation.y = t * Math.PI * 1.5;
        treeStarLight.position.copy(treeStar.position);
        treeStarLight.intensity = 1.2 + e * 0.5;
      });
      veil.style.opacity = '0';
      veil.style.background = '#03050a';
    }

    // Stage 2: Ornaments appear one by one (with tiny bell sound)
    if (ok) {
      await runNextLoadingTask();
      let revealedCount = 0;
      ok = await runBeat(2.2, t => {
        const targetCount = Math.min(ornaments.length, Math.floor(t * (ornaments.length + 0.5)));
        while (revealedCount < targetCount) {
          const item = ornaments[revealedCount];
          item.shown = true;
          if (item.isBell) audio.playIntroOrnamentBell(true);
          else if (revealedCount % 3 === 0) audio.playIntroOrnamentBell(false);
          revealedCount++;
        }
        treeStar.rotation.y += 0.02;
        treeStar.position.y = 2.95 + Math.sin(elapsed * 2.4) * 0.05;
      });
    }

    // Stage 3: Christmas lights appear unlit, then gently illuminate one by one
    if (ok) {
      await runNextLoadingTask();
      fairyLights.forEach(f => {
        f.mesh.visible = true;
      });
      ok = await runBeat(2.1, t => {
        const litTarget = t * fairyLights.length;
        for (let i = 0; i < fairyLights.length; i++) {
          const fl = fairyLights[i];
          const local = Math.max(0, Math.min(1, litTarget - i));
          fl.lit = local;
          fl.mat.emissiveIntensity = local * 1.85;
          if (local > 0.1) fl.mat.color.setHex(0xffe6a3);
        }
        treeWarmLight.intensity = easeInOut(t) * 2.2;
        treeStar.position.y = 2.95 + Math.sin(elapsed * 2.4) * 0.05;
        treeStar.rotation.y += 0.02;
      });
    }

    // Stage 4: Wrapped presents appear beneath the tree (one tiny present shakes once)
    if (ok) {
      await runNextLoadingTask();
      let pCount = 0;
      ok = await runBeat(1.7, t => {
        const target = Math.min(presents.length, Math.floor(t * (presents.length + 0.5)));
        while (pCount < target) {
          presents[pCount].shown = true;
          pCount++;
        }
        // Subtle single shake on the tiny cream present near the end of Stage 4
        if (t > 0.65 && t < 0.92) {
          const st = (t - 0.65) / 0.27;
          const shakePresent = presents.find(p => p.shakes);
          if (shakePresent) {
            shakePresent.group.rotation.z = Math.sin(st * Math.PI * 4) * 0.085 * (1 - st);
          }
        }
        treeStar.position.y = 2.95 + Math.sin(elapsed * 2.4) * 0.05;
        treeStar.rotation.y += 0.02;
      });
    }

    // Stage 5: Snow intensifies & distant windows begin glowing warmly
    if (ok) {
      while (nextTaskIdx < loadingTasks.length) {
        await runNextLoadingTask();
      }
      ok = await runBeat(1.6, t => {
        const e = easeInOut(t);
        snowIntensity = 0.45 + e * 0.45;
        snowSpeed = 0.72 + e * 0.42;
        distantWindowMats.forEach(m => {
          m.opacity = e * 0.85;
        });
        treeWarmLight.intensity = 2.2 + e * 0.55;
        treeStar.position.y = 2.95 + Math.sin(elapsed * 2.4) * 0.04;
        treeStar.rotation.y += 0.02;
      });
    }

    // ------------------------------------------------------------------------
    // STAGE 1: THE TREE BECOMES COMPLETE (STAR SETTLES + ADMIRE MOMENT)
    // ------------------------------------------------------------------------
    if (ok) {
      const startY = treeStar.position.y;
      ok = await runBeat(1.3, t => {
        const e = easeInOut(t);
        treeStar.position.y = startY + (2.48 - startY) * e;
        treeStarLight.position.copy(treeStar.position);
        treeStar.rotation.y *= 1 - e * 0.08;
      });
    }

    // Hold the fully decorated tree so the player can admire it (2.4s)
    if (ok) {
      ok = await runBeat(2.4, t => {
        introCamera.position.set(0, 1.55, 4.75);
        introCamera.lookAt(0, 1.38, 0);
        treeStarMat.emissiveIntensity = 1.55 + Math.sin(t * Math.PI) * 0.45;
        treeStarLight.intensity = 1.85 + Math.sin(t * Math.PI) * 0.4;
      });
    }

    // ------------------------------------------------------------------------
    // STAGE 2 & 3: SLOW CAMERA PULLBACK & MAGICAL GOLDEN PARTICLES RISE
    // ------------------------------------------------------------------------
    const pullbackStartPos = new THREE.Vector3(0, 1.55, 4.75);
    const pullbackEndPos = new THREE.Vector3(0, 1.92, 6.45);
    const pullbackStartLook = new THREE.Vector3(0, 1.38, 0);
    const pullbackEndLook = new THREE.Vector3(0, 1.96, 0);
    const curLook = new THREE.Vector3();

    if (ok) {
      ok = await runBeat(2.5, t => {
        const e = easeInOut(t);
        introCamera.position.lerpVectors(pullbackStartPos, pullbackEndPos, e);
        curLook.lerpVectors(pullbackStartLook, pullbackEndLook, e);
        introCamera.lookAt(curLook);
        treeDustMat.opacity = easeInOut(Math.max(0, (t - 0.15) / 0.85)) * 0.76;
      });
    }

    // ------------------------------------------------------------------------
    // STAGE 4 & 5: CINEMATIC IN-WORLD TITLE MATERIALIZATION + TAGLINE
    // ------------------------------------------------------------------------
    if (ok) {
      titlePlane.visible = true;
      redrawIntroTitle(0, 0, 0, 1, 1, elapsed);

      // "A CHRISTMAS" materializes first
      ok = await runBeat(1.3, t => {
        redrawIntroTitle(t, 0, 0, 1, 1, elapsed);
      });
    }

    if (ok) {
      // Brief pause before "STORY"
      ok = await runBeat(0.35, () => {
        redrawIntroTitle(1, 0, 0, 1, 1, elapsed);
      });
    }

    if (ok) {
      // "STORY" materializes beneath it, larger and prominent
      ok = await runBeat(1.45, t => {
        redrawIntroTitle(1, t, 0, 1, 1, elapsed);
      });
    }

    if (ok) {
      // Tagline "EVERY WISH BEGINS SOMEWHERE." fades in gently
      ok = await runBeat(1.2, t => {
        redrawIntroTitle(1, 1, t, 1, 1, elapsed);
      });
    }

    // ------------------------------------------------------------------------
    // STAGE 6: MUSICAL CRESCENDO & COMPLETE COMPOSITION HOLD (4.3s)
    // ------------------------------------------------------------------------
    if (ok) {
      audio.playIntroTitleCrescendo();
      ok = await runBeat(4.3, t => {
        // Ultra-subtle breathing drift while holding the full storybook cover frame
        introCamera.position.set(0, 1.92 + Math.sin(t * Math.PI) * 0.04, 6.45 + easeInOut(t) * 0.18);
        introCamera.lookAt(pullbackEndLook);
        treeStarMat.emissiveIntensity = 1.65 + Math.sin(t * Math.PI) * 0.55;
        treeStarLight.intensity = 2.0 + Math.sin(t * Math.PI) * 0.55;
        redrawIntroTitle(1, 1, 1, 1, 1, elapsed);
      });
    }

    // ------------------------------------------------------------------------
    // STAGE 7: THE STAR MALFUNCTION (TITLE REMAINS VISIBLE DURING THE CHILL)
    // ------------------------------------------------------------------------
    if (ok) {
      let played1 = false;
      let played2 = false;
      let playedDark = false;
      ok = await runBeat(2.5, t => {
        let power = 1.0;
        let titleWarmth = 1.0;
        if (t < 0.14) {
          power = 1.85; // intensifies briefly
        } else if (t < 0.24) {
          if (!played1) {
            played1 = true;
            audio.playIntroStarFlicker(false);
          }
          power = 0.15; // first flicker
          titleWarmth = 0.65;
        } else if (t < 0.44) {
          power = 1.25; // pause
        } else if (t < 0.54) {
          if (!played2) {
            played2 = true;
            audio.playIntroStarFlicker(false);
          }
          power = 0.12; // second flicker (1)
          titleWarmth = 0.5;
        } else if (t < 0.62) {
          power = 1.05;
        } else if (t < 0.72) {
          power = 0.16; // second flicker (2)
          titleWarmth = 0.35;
        } else if (t < 0.84) {
          power = 0.3 + Math.abs(Math.sin(t * 75)) * 0.7; // unstable
          titleWarmth = 0.25;
        } else {
          if (!playedDark) {
            playedDark = true;
            audio.playIntroStarFlicker(true);
            audio.setStorybookIntroPhase('cold');
          }
          power = 0; // suddenly goes dark
          titleWarmth = 0.05;
        }
        treeStarMat.emissiveIntensity = power * 1.65;
        treeStarMat.color.setHex(power > 0.05 ? 0xffe68a : 0x3b4252);
        treeStarLight.intensity = power * 1.9;
        treeDustMat.opacity = Math.max(0.08, power * 0.55);
        redrawIntroTitle(1, 1, 1, titleWarmth, 1, elapsed);
      });
    }

    // ------------------------------------------------------------------------
    // STAGE 8: SILENCE -> CAMERA MOVES TOWARD DARK STAR -> TITLE FADES INTO GAME
    // ------------------------------------------------------------------------
    if (ok) {
      const startCamPos = introCamera.position.clone();
      const endCamPos = new THREE.Vector3(0, 1.72, 3.05);
      const darkStarLook = new THREE.Vector3(0, 1.92, 0);
      ok = await runBeat(3.4, t => {
        const e = easeInOut(t);
        // Lights dim slightly and a few flicker unevenly
        for (let i = 0; i < fairyLights.length; i++) {
          const fl = fairyLights[i];
          const uneven = i % 5 === 0 ? 0.2 + Math.abs(Math.sin(elapsed * 14 + fl.flickerOffset)) * 0.4 : 0.42;
          fl.mat.emissiveIntensity = Math.max(0.08, (1.85 - e * 1.25) * uneven);
        }
        treeWarmLight.intensity = Math.max(0.25, 2.6 - e * 2.15);
        treeDustMat.opacity = Math.max(0, 0.25 * (1 - e * 1.4));
        treeAmbient.color.lerpColors(new THREE.Color(0x5273a8), new THREE.Color(0x283e63), e);
        snowSpeed = 1.14 - e * 0.52;
        introCamera.position.lerpVectors(startCamPos, endCamPos, e);
        introCamera.lookAt(darkStarLook);

        // Keep title visible briefly during the dark chill, then fade it out gracefully
        const titleAlpha = t < 0.25 ? 1 : Math.max(0, 1 - (t - 0.25) / 0.52);
        redrawIntroTitle(1, 1, 1, 0.05, titleAlpha, elapsed);
        titleMat.opacity = titleAlpha;

        // Fade naturally into darkness in final 1.2s
        if (t > 0.62) {
          const ft = (t - 0.62) / 0.38;
          veil.style.opacity = String(easeInOut(ft));
        }
      });
    }

    // Lock skip controls & smoothly fade cinematic to opaque black (identical for natural end AND skip!)
    skipLocked = true;
    if (skipButtonEl) skipButtonEl.style.display = 'none';
    skipHintEl.classList.remove('visible');
    opts.voice?.stop(0.45);
    audio.stopStorybookIntroAudio(0.85);

    const startVeilOpacity = Math.max(0, Math.min(1, parseFloat(veil.style.opacity || '0') || 0));
    if (startVeilOpacity < 0.99) {
      const fadeDurationMs = skipped ? 900 : 850;
      const fadeStartMs = performance.now();
      await new Promise<void>(resolve => {
        const tickFade = (now: number) => {
          const dt = Math.min(0.05, Math.max(0.001, (now - lastTime) / 1000));
          lastTime = now;
          const p = Math.min(1, (now - fadeStartMs) / fadeDurationMs);
          const eased = easeInOut(p);
          veil.style.opacity = String(startVeilOpacity + (1 - startVeilOpacity) * eased);
          if (creditTextEl && creditTextEl.style.opacity) {
            const cOp = parseFloat(creditTextEl.style.opacity) || 0;
            if (cOp > 0) creditTextEl.style.opacity = String(Math.max(0, cOp * (1 - eased)));
          }
          updateBackgroundSystems(dt);
          if (p >= 1) {
            veil.style.opacity = '1';
            resolve();
          } else {
            requestAnimationFrame(tickFade);
          }
        };
        requestAnimationFrame(tickFade);
      });
    } else {
      veil.style.opacity = '1';
    }

    // If boot initialization is still completing, hold the opaque black screen until ready
    while (isGameReady && !isGameReady()) {
      await new Promise(r => window.setTimeout(r, 80));
    }

    // If skipped, finish any remaining real loading tasks behind the black veil so game state is 100% ready!
    while (nextTaskIdx < loadingTasks.length) {
      await runNextLoadingTask();
    }

    // Hand off opaque black veil ownership to main menu transition BEFORE disposing scenes/removing veil!
    await opts.onBlackScreenHandoff?.();
  } finally {
    // Full cleanup & GPU disposal — zero leaks, zero lingering audio or overlays!
    opts.voice?.stop(0.25);
    audio.stopStorybookIntroAudio(0.4);
    skipHintEl.classList.remove('visible');
    skipFillEl.style.width = '0%';
    window.removeEventListener('resize', onResize);
    window.removeEventListener('keydown', onDirectSkipKey);
    if (skipButtonEl) {
      skipButtonEl.removeEventListener('click', onDirectSkipClick);
      skipButtonEl.style.display = 'none';
    }
    if (creditTextEl) {
      creditTextEl.textContent = '';
      creditTextEl.style.opacity = '0';
    }
    veil.remove();

    const disposeScene = (s: THREE.Scene) => {
      s.traverse(obj => {
        if ((obj as THREE.Mesh).geometry) {
          (obj as THREE.Mesh).geometry.dispose();
        }
        const mat = (obj as THREE.Mesh).material;
        if (Array.isArray(mat)) mat.forEach(m => m.dispose());
        else if (mat) mat.dispose();
      });
    };
    disposeScene(deskScene);
    disposeScene(creditsScene);
    disposeScene(treeScene);
    woodTex.dispose();
    dotTex.dispose();
    paperTex.dispose();
    titleTex.dispose();
  }
}
