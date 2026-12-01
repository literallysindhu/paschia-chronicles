import { AudioManager } from '../game/Audio';

interface WelcomeFlake {
  x: number;
  y: number;
  r: number;
  vy: number;
  vx: number;
  alpha: number;
  gold: boolean;
  phase: number;
}

/**
 * Calm, personal fullscreen recommendation welcome screen shown on initial launch
 * before the opening credits begin. Acts as the browser activation gesture for
 * both Fullscreen API and Web Audio playback.
 */
export class WelcomeScreen {
  private readonly root: HTMLElement;
  private readonly canvas: HTMLCanvasElement;
  private readonly ctx: CanvasRenderingContext2D;
  private readonly beginBtn: HTMLButtonElement;
  private readonly windowedBtn: HTMLButtonElement;

  private audio?: AudioManager;
  private active = false;
  private triggered = false;
  private goldenBoost = 0;
  private rafId = 0;
  private lastTime = 0;
  private viewW = window.innerWidth;
  private viewH = window.innerHeight;
  private flakes: WelcomeFlake[] = [];
  private resolveEnter?: () => void;

  private readonly onResize = () => this.resize();
  private readonly onBeginClick = (e: MouseEvent) => {
    e.stopPropagation();
    this.handleEnter(true);
  };
  private readonly onWindowedClick = (e: MouseEvent) => {
    e.stopPropagation();
    this.handleEnter(false);
  };

  constructor() {
    this.root = document.querySelector<HTMLElement>('#welcome-screen')!;
    this.canvas = document.querySelector<HTMLCanvasElement>('#welcome-snow-canvas')!;
    this.ctx = this.canvas.getContext('2d')!;
    this.beginBtn = document.querySelector<HTMLButtonElement>('#welcome-begin-btn')!;
    this.windowedBtn = document.querySelector<HTMLButtonElement>('#welcome-windowed-btn')!;

    // Ensure exiting or entering fullscreen later always resizes canvas & camera cleanly
    document.addEventListener('fullscreenchange', () => {
      window.dispatchEvent(new Event('resize'));
    });
  }

  attachAudio(audio: AudioManager) {
    this.audio = audio;
  }

  show(): Promise<void> {
    if (this.active) return Promise.resolve();
    this.active = true;
    this.triggered = false;
    this.goldenBoost = 0;

    this.resize();
    this.initFlakes();
    this.root.classList.remove('entering', 'closing', 'done');
    this.root.style.display = 'grid';

    window.addEventListener('resize', this.onResize);
    this.beginBtn.addEventListener('click', this.onBeginClick);
    this.windowedBtn.addEventListener('click', this.onWindowedClick);

    this.lastTime = performance.now();
    this.rafId = requestAnimationFrame(this.tick);

    return new Promise<void>(resolve => {
      this.resolveEnter = resolve;
    });
  }

  private handleEnter(requestFullscreen: boolean) {
    if (this.triggered || !this.active) return;
    this.triggered = true;
    this.beginBtn.disabled = true;
    this.windowedBtn.disabled = true;

    // 1. Request fullscreen directly inside the click event handler (never blocks if unavailable/rejected)
    if (requestFullscreen && document.fullscreenEnabled !== false) {
      try {
        const el = document.documentElement;
        if (!document.fullscreenElement && typeof el.requestFullscreen === 'function') {
          void el.requestFullscreen().catch(() => {
            // Gracefully continue in windowed mode
          });
        }
      } catch {
        // Gracefully continue in windowed mode
      }
    }

    // 2. Unlock audio synchronously inside the user gesture & play a delicate welcoming bell
    this.audio?.unlockFromGesture();
    this.audio?.playIntroDistantBell(0);

    // 3. Soft golden glow brighten -> smooth fade out into Opening Credits
    this.root.classList.add('entering');
    window.setTimeout(() => {
      this.root.classList.add('closing');
    }, 260);

    window.setTimeout(() => {
      this.cleanup();
      this.resolveEnter?.();
      this.resolveEnter = undefined;
    }, 960);
  }

  private cleanup() {
    this.active = false;
    cancelAnimationFrame(this.rafId);
    window.removeEventListener('resize', this.onResize);
    this.beginBtn.removeEventListener('click', this.onBeginClick);
    this.windowedBtn.removeEventListener('click', this.onWindowedClick);
    this.root.classList.add('done');
    this.root.style.display = 'none';
  }

  private resize() {
    this.viewW = Math.max(1, window.innerWidth);
    this.viewH = Math.max(1, window.innerHeight);
    const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
    this.canvas.width = Math.floor(this.viewW * dpr);
    this.canvas.height = Math.floor(this.viewH * dpr);
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  private initFlakes() {
    this.flakes = [];
    for (let i = 0; i < 42; i++) {
      const gold = i < 10;
      this.flakes.push({
        x: Math.random() * this.viewW,
        y: Math.random() * this.viewH,
        r: gold ? 1.1 + Math.random() * 1.4 : 0.9 + Math.random() * 1.8,
        vy: gold ? -(5 + Math.random() * 7) : 10 + Math.random() * 14,
        vx: (Math.random() - 0.5) * 8,
        alpha: gold ? 0.18 + Math.random() * 0.28 : 0.14 + Math.random() * 0.3,
        gold,
        phase: Math.random() * Math.PI * 2
      });
    }
  }

  private readonly tick = (now: number) => {
    if (!this.active) return;
    const dt = Math.min(0.05, Math.max(0.001, (now - this.lastTime) / 1000));
    this.lastTime = now;

    if (this.triggered) {
      this.goldenBoost = Math.min(1, this.goldenBoost + dt * 2.2);
    }

    const ctx = this.ctx;
    ctx.clearRect(0, 0, this.viewW, this.viewH);

    for (const f of this.flakes) {
      f.phase += dt * 0.7;
      f.y += f.vy * dt;
      f.x += (f.vx + Math.sin(f.phase) * 5) * dt;

      if (f.vy > 0 && f.y > this.viewH + 8) {
        f.y = -8;
        f.x = Math.random() * this.viewW;
      } else if (f.vy < 0 && f.y < -8) {
        f.y = this.viewH + 8;
        f.x = Math.random() * this.viewW;
      }
      if (f.x < -10) f.x = this.viewW + 10;
      if (f.x > this.viewW + 10) f.x = -10;

      const a = Math.min(0.95, f.alpha * (1 + this.goldenBoost * 0.65));
      const useGold = f.gold || this.goldenBoost > 0.35;
      ctx.beginPath();
      ctx.arc(f.x, f.y, f.r, 0, Math.PI * 2);
      ctx.fillStyle = useGold
        ? `rgba(244, 212, 136, ${a.toFixed(3)})`
        : `rgba(228, 238, 255, ${a.toFixed(3)})`;
      ctx.fill();
    }

    this.rafId = requestAnimationFrame(this.tick);
  };
}
