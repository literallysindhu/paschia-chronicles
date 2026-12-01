import { AudioManager } from '../game/Audio';

interface EndingParticle {
  x: number;
  y: number;
  r: number;
  vy: number;
  vx: number;
  alpha: number;
  gold: boolean;
  phase: number;
}

export class ChapterEndingUI {
  private readonly screen: HTMLElement;
  private readonly canvas: HTMLCanvasElement;
  private readonly dateEl: HTMLElement;
  private readonly returnBtn: HTMLButtonElement;
  private readonly stages: HTMLElement[];
  private readonly audio: AudioManager;

  private openState = false;
  private timers: number[] = [];
  private rafId?: number;
  private particles: EndingParticle[] = [];
  private onReturnCallback?: () => void;
  private lastFrameTime = 0;

  private readonly handleResize = () => {
    this.resizeCanvas();
  };

  constructor(audio: AudioManager) {
    this.audio = audio;
    this.screen = document.querySelector<HTMLElement>('#chapter-ending-screen')!;
    this.canvas = document.querySelector<HTMLCanvasElement>('#ending-snow-canvas')!;
    this.dateEl = document.querySelector<HTMLElement>('#ending-next-date')!;
    this.returnBtn = document.querySelector<HTMLButtonElement>('#ending-return-title-btn')!;
    this.stages = Array.from(this.screen.querySelectorAll<HTMLElement>('.ending-stage'));

    this.screen.addEventListener('click', e => e.stopPropagation());
    this.returnBtn.addEventListener('click', e => {
      e.stopPropagation();
      this.handleReturnToTitle();
    });
  }

  isOpen(): boolean {
    return this.openState;
  }

  show(onReturnToTitle: () => void) {
    this.forceClose();
    this.openState = true;
    this.onReturnCallback = onReturnToTitle;

    this.stages.forEach(el => el.classList.remove('revealed'));
    this.dateEl.classList.remove('shimmer-once');
    this.screen.classList.remove('closing', 'particles-on');
    this.screen.setAttribute('aria-hidden', 'false');
    void this.screen.offsetWidth;
    this.screen.classList.add('open');

    this.initParticles();
    window.addEventListener('resize', this.handleResize);
    this.lastFrameTime = performance.now();
    this.rafId = requestAnimationFrame(this.animateParticles);

    // Stage 2: Sparse snow & golden particles slowly begin appearing
    this.schedule(500, () => {
      this.screen.classList.add('particles-on');
    });

    // Stage 3: "THANK YOU FOR PLAYING"
    this.schedule(1400, () => this.revealStage(3));

    // Stage 4: Emotional closing sentence
    this.schedule(2850, () => this.revealStage(4));

    // Stage 5: "THE STORY CONTINUES..."
    this.schedule(4450, () => this.revealStage(5));

    // Stage 6: "NEXT QUEST · 6 DECEMBER" with single subtle gold shimmer
    this.schedule(5750, () => {
      this.revealStage(6);
      this.dateEl.classList.add('shimmer-once');
    });

    // Stage 7: Social media end credits
    this.schedule(7350, () => this.revealStage(7));

    // Stage 8: Discreet "RETURN TO TITLE" button
    this.schedule(8700, () => this.revealStage(8));
  }

  forceClose() {
    this.timers.forEach(id => clearTimeout(id));
    this.timers = [];
    if (this.rafId !== undefined) {
      cancelAnimationFrame(this.rafId);
      this.rafId = undefined;
    }
    window.removeEventListener('resize', this.handleResize);
    this.openState = false;
    this.onReturnCallback = undefined;
    this.screen.classList.remove('open', 'closing', 'particles-on');
    this.screen.setAttribute('aria-hidden', 'true');
    this.stages.forEach(el => el.classList.remove('revealed'));
    this.dateEl.classList.remove('shimmer-once');
  }

  private schedule(delayMs: number, fn: () => void) {
    const id = window.setTimeout(() => {
      if (!this.openState) return;
      fn();
    }, delayMs);
    this.timers.push(id);
  }

  private revealStage(stageNum: number) {
    for (const el of this.stages) {
      if (Number(el.dataset.stage) === stageNum) {
        el.classList.add('revealed');
      }
    }
  }

  private handleReturnToTitle() {
    if (!this.openState || this.screen.classList.contains('closing')) return;
    this.audio.playTitleButtonClick();
    const cb = this.onReturnCallback;
    this.screen.classList.add('closing');
    const id = window.setTimeout(() => {
      this.forceClose();
      cb?.();
    }, 860);
    this.timers.push(id);
  }

  private resizeCanvas() {
    const w = Math.max(1, window.innerWidth);
    const h = Math.max(1, window.innerHeight);
    const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
    this.canvas.width = Math.floor(w * dpr);
    this.canvas.height = Math.floor(h * dpr);
    const ctx = this.canvas.getContext('2d');
    ctx?.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  private initParticles() {
    this.resizeCanvas();
    const w = window.innerWidth;
    const h = window.innerHeight;
    this.particles = [];
    // Restrained atmospheric snow + sparse golden dust motes
    const total = 44;
    for (let i = 0; i < total; i++) {
      const gold = i < 11;
      this.particles.push({
        x: Math.random() * w,
        y: Math.random() * h,
        r: gold ? 1.1 + Math.random() * 1.4 : 1.0 + Math.random() * 1.8,
        vy: gold ? -(6 + Math.random() * 8) : 11 + Math.random() * 14,
        vx: (Math.random() - 0.5) * 8,
        alpha: gold ? 0.18 + Math.random() * 0.28 : 0.14 + Math.random() * 0.28,
        gold,
        phase: Math.random() * Math.PI * 2
      });
    }
  }

  private readonly animateParticles = (now: number) => {
    if (!this.openState) return;
    const dt = Math.min(0.05, Math.max(0.001, (now - this.lastFrameTime) / 1000));
    this.lastFrameTime = now;

    const ctx = this.canvas.getContext('2d');
    if (ctx) {
      const w = window.innerWidth;
      const h = window.innerHeight;
      ctx.clearRect(0, 0, w, h);

      for (const p of this.particles) {
        p.phase += dt * 0.7;
        p.y += p.vy * dt;
        p.x += (p.vx + Math.sin(p.phase) * 5) * dt;

        if (p.vy > 0 && p.y > h + 8) {
          p.y = -8;
          p.x = Math.random() * w;
        } else if (p.vy < 0 && p.y < -8) {
          p.y = h + 8;
          p.x = Math.random() * w;
        }
        if (p.x < -10) p.x = w + 10;
        if (p.x > w + 10) p.x = -10;

        ctx.beginPath();
        ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
        ctx.fillStyle = p.gold
          ? `rgba(232, 194, 114, ${p.alpha.toFixed(3)})`
          : `rgba(232, 240, 255, ${p.alpha.toFixed(3)})`;
        ctx.fill();
      }
    }

    this.rafId = requestAnimationFrame(this.animateParticles);
  };
}
