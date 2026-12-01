import * as THREE from 'three';
import loadingHintsJson from '../data/kitchenLoadingHints.json';

export interface PreloaderTask {
  id: string;
  label: string;
  weight: number;
  run: () => void | Promise<void>;
}

interface DustParticle {
  x: number;
  y: number;
  r: number;
  vx: number;
  vy: number;
  alpha: number;
  phase: number;
}

/**
 * Full-screen golden loading screen ("A Bowl for Rashia") with real weighted task progress,
 * 2D canvas golden dust particles, animated steaming-bowl SVG, rotating hints,
 * idempotency (short 0.8s transition on re-entry), and a 20s "Continue anyway" safety valve.
 */
export class KitchenPreloader {
  private readonly root: HTMLElement;
  private readonly canvas: HTMLCanvasElement;
  private readonly ctx: CanvasRenderingContext2D;
  private readonly fillEl: HTMLElement;
  private readonly pctEl: HTMLElement;
  private readonly taskEl: HTMLElement;
  private readonly hintEl: HTMLElement;
  private readonly continueBtn: HTMLButtonElement;

  private active = false;
  private preloadedOnce = false;
  private dustRaf = 0;
  private hintTimer = 0;
  private timeoutTimer = 0;
  private forceContinueResolve: (() => void) | null = null;
  private particles: DustParticle[] = [];

  constructor() {
    this.root = document.querySelector<HTMLElement>('#golden-loader')!;
    this.canvas = document.querySelector<HTMLCanvasElement>('#golden-loader-canvas')!;
    this.ctx = this.canvas.getContext('2d')!;
    this.fillEl = document.querySelector<HTMLElement>('#golden-loader-fill')!;
    this.pctEl = document.querySelector<HTMLElement>('#golden-loader-pct')!;
    this.taskEl = document.querySelector<HTMLElement>('#golden-loader-task')!;
    this.hintEl = document.querySelector<HTMLElement>('#golden-loader-hint')!;
    this.continueBtn = document.querySelector<HTMLButtonElement>('#golden-loader-continue')!;

    this.continueBtn.addEventListener('click', e => {
      e.stopPropagation();
      this.forceContinueResolve?.();
    });
  }

  isActive(): boolean {
    return this.active;
  }

  hasPreloaded(): boolean {
    return this.preloadedOnce;
  }

  private startDustCanvas() {
    const w = (this.canvas.width = window.innerWidth);
    const h = (this.canvas.height = window.innerHeight);
    this.particles = [];
    // Restrained density (26 motes) with subtle depth variation (far, mid, near) and gentle slow drift
    for (let i = 0; i < 26; i++) {
      const depth = i < 10 ? 0.5 : i < 20 ? 0.85 : 1.3;
      this.particles.push({
        x: Math.random() * w,
        y: Math.random() * h,
        r: (0.85 + Math.random() * 1.45) * depth,
        vx: (Math.random() - 0.5) * 6 * depth,
        vy: -(3.2 + Math.random() * 5.2) * depth,
        alpha: (0.14 + Math.random() * 0.28) * Math.min(1.15, depth),
        phase: Math.random() * Math.PI * 2
      });
    }
    let lastT = performance.now();
    const tick = (now: number) => {
      if (!this.active) return;
      const dt = Math.min(0.05, (now - lastT) / 1000);
      lastT = now;
      const cw = this.canvas.width;
      const ch = this.canvas.height;
      this.ctx.clearRect(0, 0, cw, ch);
      for (let i = 0; i < this.particles.length; i++) {
        const p = this.particles[i];
        p.x += (p.vx + Math.sin(now * 0.00065 + p.phase) * 4.5) * dt;
        p.y += p.vy * dt;
        if (p.y < -10) {
          p.y = ch + 10;
          p.x = Math.random() * cw;
        }
        if (p.x < -10) p.x = cw + 10;
        if (p.x > cw + 10) p.x = -10;
        const glow = p.alpha * (0.72 + Math.sin(now * 0.0014 + p.phase) * 0.28);
        this.ctx.fillStyle = `rgba(255, 240, 202, ${glow.toFixed(2)})`;
        this.ctx.beginPath();
        this.ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
        this.ctx.fill();
      }
      this.dustRaf = requestAnimationFrame(tick);
    };
    this.dustRaf = requestAnimationFrame(tick);
  }

  private renderFormattedHint(rawHint: string) {
    this.hintEl.replaceChildren();
    // Wrap standalone key tokens (E, B, Tab) in tasteful miniature keycaps
    const parts = rawHint.split(/(\bE\b|\bB\b|\bTab\b)/g);
    for (const part of parts) {
      if (part === 'E' || part === 'B' || part === 'Tab') {
        const kbd = document.createElement('kbd');
        kbd.className = 'loader-keycap';
        kbd.textContent = part.toUpperCase();
        this.hintEl.appendChild(kbd);
      } else if (part) {
        this.hintEl.appendChild(document.createTextNode(part));
      }
    }
  }

  private stopDustCanvas() {
    cancelAnimationFrame(this.dustRaf);
  }

  private setProgress(pct: number, label: string) {
    const clamped = Math.max(0, Math.min(100, Math.round(pct)));
    this.fillEl.style.width = `${clamped}%`;
    this.pctEl.textContent = `${clamped}%`;
    this.taskEl.textContent = label;
  }

  /**
   * Runs weighted preload tasks behind the golden "A Bowl for Rashia" overlay.
   * If already preloaded once, runs a short 0.8s smooth transition (or skips immediately if skipIfReady is true).
   */
  async run(tasks: PreloaderTask[], options?: { skipIfReady?: boolean }): Promise<void> {
    if (this.preloadedOnce && options?.skipIfReady) return;
    if (this.active) return;

    this.active = true;
    this.continueBtn.hidden = true;
    this.root.classList.remove('fading-out');
    this.root.classList.add('visible');

    let hintIdx = 0;
    const hints = loadingHintsJson.hints;
    this.renderFormattedHint(hints[0] ?? '');
    this.hintTimer = window.setInterval(() => {
      hintIdx = (hintIdx + 1) % hints.length;
      this.renderFormattedHint(hints[hintIdx] ?? '');
    }, 3400);

    this.startDustCanvas();

    const startedAt = performance.now();
    const minHoldMs = this.preloadedOnce ? 800 : 1200;

    let timedOut = false;
    const forcePromise = new Promise<void>(resolve => {
      this.forceContinueResolve = resolve;
    });
    this.timeoutTimer = window.setTimeout(() => {
      timedOut = true;
      this.continueBtn.hidden = false;
      this.taskEl.textContent = 'Taking longer than expected...';
    }, 20000);

    const yieldFrame = () => new Promise<void>(r => requestAnimationFrame(() => r()));

    try {
      // Let fade-in (0.4s) start visibly before doing heavy GPU work
      this.setProgress(4, loadingHintsJson.taskLabels.assets);
      await yieldFrame();
      await yieldFrame();

      if (!this.preloadedOnce) {
        const totalWeight = Math.max(1, tasks.reduce((acc, t) => acc + t.weight, 0));
        let doneWeight = 0;
        for (const task of tasks) {
          this.setProgress((doneWeight / totalWeight) * 94 + 4, task.label);
          await yieldFrame();
          try {
            await Promise.race([Promise.resolve(task.run()), forcePromise]);
          } catch (err) {
            console.warn(`[KitchenPreloader] Non-critical task "${task.id}" failed:`, err);
          }
          doneWeight += task.weight;
          this.setProgress((doneWeight / totalWeight) * 96 + 4, task.label);
          await yieldFrame();
        }
        this.preloadedOnce = true;
      } else {
        this.setProgress(100, loadingHintsJson.taskLabels.ready);
      }

      this.setProgress(100, loadingHintsJson.taskLabels.ready);
      const elapsed = performance.now() - startedAt;
      if (elapsed < minHoldMs && !timedOut) {
        await new Promise<void>(r => setTimeout(r, minHoldMs - elapsed));
      }
    } finally {
      clearInterval(this.hintTimer);
      clearTimeout(this.timeoutTimer);
      this.forceContinueResolve = null;
      this.continueBtn.hidden = true;

      // Smooth 0.8s fade-out before handing control back to the player
      this.root.classList.add('fading-out');
      await new Promise<void>(r => setTimeout(r, 800));
      this.root.classList.remove('visible', 'fading-out');
      this.stopDustCanvas();
      this.active = false;
    }
  }
}

/** Uploads every texture inside an Object3D hierarchy to the GPU up front to prevent first-view stalls. */
export function preUploadObjectTextures(renderer: THREE.WebGLRenderer, root: THREE.Object3D) {
  const seen = new Set<THREE.Texture>();
  root.traverse(obj => {
    if (!(obj instanceof THREE.Mesh) && !(obj instanceof THREE.Sprite)) return;
    const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
    for (const mat of mats) {
      if (!mat) continue;
      const std = mat as THREE.MeshStandardMaterial;
      for (const tex of [std.map, std.bumpMap, std.roughnessMap, std.emissiveMap, std.normalMap]) {
        if (tex && !seen.has(tex)) {
          seen.add(tex);
          renderer.initTexture(tex);
        }
      }
    }
  });
}
