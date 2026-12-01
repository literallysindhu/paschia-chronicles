import type { AssetLoadSnapshot } from '../game/AssetRegistry';

/**
 * Midnight-Blue Christmas Storybook Asset Loading Screen:
 * Appears immediately on boot BEFORE the Welcome / Fullscreen Recommendation screen,
 * displays real asset-loading progress, stage label, percentage, and gentle snowfall,
 * then fades out smoothly once critical assets are 100% loaded & initialized.
 */
export class BootLoaderScreen {
  private readonly root: HTMLElement;
  private readonly canvas: HTMLCanvasElement;
  private readonly ctx: CanvasRenderingContext2D;
  private readonly fillEl: HTMLElement;
  private readonly pctEl: HTMLElement;
  private readonly stageEl: HTMLElement;
  private rafId = 0;
  private active = false;
  private readonly flakes: Array<{ x: number; y: number; r: number; vy: number; vx: number; a: number }> = [];

  constructor() {
    this.root = document.querySelector<HTMLElement>('#boot-loader-screen')!;
    this.canvas = document.querySelector<HTMLCanvasElement>('#boot-loader-snow')!;
    this.ctx = this.canvas.getContext('2d')!;
    this.fillEl = document.querySelector<HTMLElement>('#boot-loader-fill')!;
    this.pctEl = document.querySelector<HTMLElement>('#boot-loader-pct')!;
    this.stageEl = document.querySelector<HTMLElement>('#boot-loader-stage')!;

    for (let i = 0; i < 42; i++) {
      this.flakes.push({
        x: Math.random(),
        y: Math.random(),
        r: 0.9 + Math.random() * 2.0,
        vy: 0.018 + Math.random() * 0.028,
        vx: (Math.random() - 0.5) * 0.01,
        a: 0.2 + Math.random() * 0.45
      });
    }
  }

  show() {
    this.active = true;
    this.root.classList.add('visible');
    this.root.classList.remove('leaving');
    this.resize();
    this.startSnow();
  }

  update(snap: AssetLoadSnapshot) {
    const pct = Math.max(0, Math.min(100, Math.round(snap.progress)));
    this.fillEl.style.width = `${pct}%`;
    this.pctEl.textContent = `${pct}%`;
    this.stageEl.textContent = snap.stageLabel;
  }

  async hide(): Promise<void> {
    if (!this.active) return;
    this.root.classList.add('leaving');
    await new Promise(r => window.setTimeout(r, 420));
    this.active = false;
    cancelAnimationFrame(this.rafId);
    this.rafId = 0;
    this.root.classList.remove('visible', 'leaving');
    this.root.style.display = 'none';
  }

  private resize() {
    const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
    this.canvas.width = Math.round(window.innerWidth * dpr);
    this.canvas.height = Math.round(window.innerHeight * dpr);
  }

  private startSnow() {
    cancelAnimationFrame(this.rafId);
    let last = performance.now();
    const tick = (now: number) => {
      if (!this.active) return;
      const dt = Math.min(0.05, Math.max(0.001, (now - last) / 1000));
      last = now;
      const w = this.canvas.width;
      const h = this.canvas.height;
      const ctx = this.ctx;
      ctx.clearRect(0, 0, w, h);
      for (const f of this.flakes) {
        f.y = (f.y + f.vy * dt) % 1;
        f.x = (f.x + f.vx * dt + 1) % 1;
        ctx.fillStyle = `rgba(246, 238, 220, ${f.a.toFixed(2)})`;
        ctx.beginPath();
        ctx.arc(f.x * w, f.y * h, f.r, 0, Math.PI * 2);
        ctx.fill();
      }
      this.rafId = requestAnimationFrame(tick);
    };
    this.rafId = requestAnimationFrame(tick);
  }
}
