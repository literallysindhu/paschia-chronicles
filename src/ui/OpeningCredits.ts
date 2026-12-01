import { AudioManager } from '../game/Audio';

interface SnowFlake {
  x: number;
  y: number;
  r: number;
  vy: number;
  vx: number;
  depth: number;
  alpha: number;
  phase: number;
  gold: boolean;
}

function clamp01(v: number): number {
  return v < 0 ? 0 : v > 1 ? 1 : v;
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = clamp01((x - edge0) / Math.max(0.0001, edge1 - edge0));
  return t * t * (3 - 2 * t);
}

/**
 * Pure cinematic studio-style opening credits sequence (~15.5s) that runs while the game
 * initializes in the background and transitions via an expanding golden star directly into
 * the existing live-3D Title Screen.
 */
export class OpeningCredits {
  private readonly root: HTMLElement;
  private readonly canvas: HTMLCanvasElement;
  private readonly ctx: CanvasRenderingContext2D;
  private readonly creditEl: HTMLElement;
  private readonly skipBtn: HTMLButtonElement;
  private readonly starVeil: HTMLElement;

  private audio?: AudioManager;
  private active = false;
  private gameReady = false;
  private skipRequested = false;
  private finished = false;
  private rafId = 0;
  private startTime = 0;
  private lastTime = 0;
  private starExpandElapsed = 0;
  private starExpandStarted = false;
  private swellTriggered = false;
  private viewW = window.innerWidth;
  private viewH = window.innerHeight;
  private flakes: SnowFlake[] = [];
  private resolveDone?: () => void;

  private readonly onResize = () => this.resize();
  private readonly onSkipKey = (e: KeyboardEvent) => {
    if (!this.active || this.finished) return;
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    this.requestSkip();
  };
  private readonly onSkipClick = (e: MouseEvent) => {
    e.stopPropagation();
    this.requestSkip();
  };

  constructor() {
    this.root = document.querySelector<HTMLElement>('#opening-credits')!;
    this.canvas = document.querySelector<HTMLCanvasElement>('#opening-credits-canvas')!;
    this.ctx = this.canvas.getContext('2d')!;
    this.creditEl = document.querySelector<HTMLElement>('#opening-credit-text')!;
    this.skipBtn = document.querySelector<HTMLButtonElement>('#opening-credits-skip')!;
    this.starVeil = document.querySelector<HTMLElement>('#opening-star-veil')!;
  }

  attachAudio(audio: AudioManager) {
    this.audio = audio;
    if (this.active && !this.finished) {
      this.audio.startOpeningCreditsAudio();
    }
  }

  markGameReady() {
    this.gameReady = true;
  }

  start(): Promise<void> {
    if (this.active) return Promise.resolve();
    this.active = true;
    this.finished = false;
    this.skipRequested = false;
    this.starExpandStarted = false;
    this.starExpandElapsed = 0;
    this.swellTriggered = false;

    this.resize();
    this.initFlakes();

    this.root.classList.remove('done', 'dissolving');
    this.root.style.display = 'block';
    this.starVeil.style.opacity = '0';
    this.creditEl.textContent = '';
    this.creditEl.style.opacity = '0';

    window.addEventListener('resize', this.onResize);
    window.addEventListener('keydown', this.onSkipKey);
    this.skipBtn.addEventListener('click', this.onSkipClick);

    this.startTime = performance.now();
    this.lastTime = this.startTime;
    this.rafId = requestAnimationFrame(this.tick);

    return new Promise<void>(resolve => {
      this.resolveDone = resolve;
    });
  }

  private requestSkip() {
    if (this.skipRequested || this.finished) return;
    this.skipRequested = true;
    this.audio?.stopOpeningCreditsAudio(0.2);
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
    for (let i = 0; i < 64; i++) {
      const depth = i < 24 ? 0.45 : i < 48 ? 0.85 : 1.35;
      this.flakes.push({
        x: Math.random() * this.viewW,
        y: Math.random() * this.viewH,
        r: (0.9 + Math.random() * 1.9) * depth,
        vy: (12 + Math.random() * 18) * depth,
        vx: (Math.random() - 0.5) * 10 * depth,
        depth,
        alpha: (0.14 + Math.random() * 0.36) * Math.min(1, depth),
        phase: Math.random() * Math.PI * 2,
        gold: i % 7 === 0
      });
    }
  }

  private drawSnowflakeCrystal(cx: number, cy: number, radius: number, rot: number, alpha: number) {
    if (alpha <= 0.005) return;
    const ctx = this.ctx;
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(rot);
    ctx.strokeStyle = `rgba(226, 240, 255, ${alpha.toFixed(3)})`;
    ctx.shadowColor = `rgba(186, 220, 255, ${(alpha * 0.65).toFixed(3)})`;
    ctx.shadowBlur = 12;
    ctx.lineCap = 'round';
    for (let i = 0; i < 6; i++) {
      ctx.save();
      ctx.rotate((i * Math.PI) / 3);
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(0, -radius);
      ctx.stroke();
      ctx.lineWidth = 1.05;
      for (const f of [0.46, 0.72]) {
        const y = -radius * f;
        const b = radius * (0.28 - f * 0.1);
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(-b * 0.7, y - b * 0.7);
        ctx.moveTo(0, y);
        ctx.lineTo(b * 0.7, y - b * 0.7);
        ctx.stroke();
      }
      ctx.restore();
    }
    ctx.restore();
  }

  private drawFivePointStar(cx: number, cy: number, outerR: number, innerR: number, alpha: number) {
    if (alpha <= 0.004) return;
    const ctx = this.ctx;
    ctx.save();
    ctx.translate(cx, cy);
    ctx.beginPath();
    for (let i = 0; i < 10; i++) {
      const r = i % 2 === 0 ? outerR : innerR;
      const a = -Math.PI / 2 + (i * Math.PI) / 5;
      const x = Math.cos(a) * r;
      const y = Math.sin(a) * r;
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.closePath();
    ctx.shadowColor = `rgba(255, 212, 118, ${(alpha * 0.92).toFixed(3)})`;
    ctx.shadowBlur = Math.min(60, outerR * 1.3);
    ctx.fillStyle = `rgba(255, 244, 206, ${alpha.toFixed(3)})`;
    ctx.fill();
    ctx.restore();
  }

  private renderShot1Winter(t: number, alpha: number) {
    const ctx = this.ctx;
    const w = this.viewW;
    const h = this.viewH;
    // Awaken from pure black to deep midnight navy
    const skyReveal = smoothstep(0.15, 1.0, t);
    const bg = ctx.createRadialGradient(w * 0.5, h * 0.45, 20, w * 0.5, h * 0.5, Math.max(w, h) * 0.75);
    bg.addColorStop(0, `rgba(12, 24, 52, ${(skyReveal * 0.82 * alpha).toFixed(3)})`);
    bg.addColorStop(1, `rgba(2, 5, 12, ${alpha.toFixed(3)})`);
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);

    // Tiny distant golden bokeh lights emerging in the winter night
    if (skyReveal > 0.15) {
      const la = (skyReveal - 0.15) * 0.75 * alpha;
      const lights = [
        [0.24, 0.62, 2.2],
        [0.31, 0.58, 1.6],
        [0.68, 0.65, 2.4],
        [0.74, 0.6, 1.5],
        [0.54, 0.68, 1.8]
      ];
      for (const [lx, ly, lr] of lights) {
        ctx.fillStyle = `rgba(244, 204, 122, ${la.toFixed(3)})`;
        ctx.beginPath();
        ctx.arc(w * lx, h * ly, lr, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // Single delicate crystalline snowflake drifting slowly through the darkness
    const fx = w * (0.48 + Math.sin(t * 2.1) * 0.03);
    const fy = h * (0.34 + t * 0.24);
    this.drawSnowflakeCrystal(fx, fy, Math.min(w, h) * 0.036, t * 0.65, alpha * smoothstep(0.05, 0.35, t));
  }

  private renderShot2Light(t: number, alpha: number) {
    const ctx = this.ctx;
    const w = this.viewW;
    const h = this.viewH;
    // Cold midnight blue backdrop contrasting with warm vintage streetlamp
    const bg = ctx.createLinearGradient(0, 0, w, h);
    bg.addColorStop(0, `rgba(5, 11, 24, ${alpha.toFixed(3)})`);
    bg.addColorStop(1, `rgba(11, 22, 44, ${alpha.toFixed(3)})`);
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);

    // Subtle slow camera pan
    const lx = w * (0.64 - t * 0.025);
    const ly = h * (0.42 - t * 0.015);
    const haloR = Math.min(w, h) * (0.36 + Math.sin(t * Math.PI) * 0.025);

    // Warm golden streetlamp glow halo
    const glow = ctx.createRadialGradient(lx, ly, 6, lx, ly, haloR);
    glow.addColorStop(0, `rgba(255, 232, 168, ${(0.88 * alpha).toFixed(3)})`);
    glow.addColorStop(0.18, `rgba(245, 184, 78, ${(0.44 * alpha).toFixed(3)})`);
    glow.addColorStop(0.55, `rgba(186, 118, 38, ${(0.12 * alpha).toFixed(3)})`);
    glow.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, w, h);

    // Stylized silhouette of antique streetlamp lantern & post
    ctx.save();
    ctx.globalAlpha = alpha * 0.9;
    ctx.fillStyle = '#0c111c';
    ctx.strokeStyle = '#182235';
    ctx.lineWidth = 2;
    // Post
    ctx.fillRect(lx - 4, ly + 36, 8, h - ly);
    // Lantern cap & base
    ctx.beginPath();
    ctx.moveTo(lx - 26, ly - 24);
    ctx.lineTo(lx, ly - 44);
    ctx.lineTo(lx + 26, ly - 24);
    ctx.closePath();
    ctx.fill();
    ctx.fillRect(lx - 18, ly + 28, 36, 8);
    // Warm frosted glass panes
    ctx.fillStyle = 'rgba(255, 230, 162, 0.86)';
    ctx.beginPath();
    ctx.moveTo(lx - 20, ly - 22);
    ctx.lineTo(lx + 20, ly - 22);
    ctx.lineTo(lx + 15, ly + 28);
    ctx.lineTo(lx - 15, ly + 28);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  private renderShot3Christmas(t: number, alpha: number) {
    const ctx = this.ctx;
    const w = this.viewW;
    const h = this.viewH;
    const bg = ctx.createRadialGradient(w * 0.56, h * 0.44, 18, w * 0.5, h * 0.5, Math.max(w, h) * 0.72);
    bg.addColorStop(0, `rgba(22, 34, 60, ${alpha.toFixed(3)})`);
    bg.addColorStop(1, `rgba(4, 8, 18, ${alpha.toFixed(3)})`);
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);

    const ox = w * (0.58 - t * 0.02);
    const oy = h * 0.46;
    const r = Math.min(w, h) * 0.135;

    ctx.save();
    ctx.globalAlpha = alpha;
    // Delicate hanging thread
    ctx.strokeStyle = 'rgba(228, 194, 122, 0.55)';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(ox, 0);
    ctx.lineTo(ox, oy - r - 12);
    ctx.stroke();

    // Brass cap
    ctx.fillStyle = '#c89b44';
    ctx.fillRect(ox - r * 0.18, oy - r - 12, r * 0.36, 16);

    // Deep crimson glass ornament sphere with slow rotating golden reflection
    const specShift = Math.sin(t * Math.PI * 1.2) * r * 0.24;
    const orb = ctx.createRadialGradient(ox - r * 0.28 + specShift, oy - r * 0.28, r * 0.08, ox, oy, r);
    orb.addColorStop(0, '#f8d288');
    orb.addColorStop(0.24, '#b82534');
    orb.addColorStop(0.72, '#5e0e18');
    orb.addColorStop(1, '#24060c');
    ctx.fillStyle = orb;
    ctx.beginPath();
    ctx.arc(ox, oy, r, 0, Math.PI * 2);
    ctx.fill();

    // Soft warm rim highlight from Christmas light
    ctx.strokeStyle = 'rgba(255, 224, 152, 0.34)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(ox, oy, r - 1, -0.8, 0.9);
    ctx.stroke();

    // Subtle golden band drifting across the rotating glass
    ctx.save();
    ctx.beginPath();
    ctx.arc(ox, oy, r, 0, Math.PI * 2);
    ctx.clip();
    ctx.strokeStyle = 'rgba(248, 214, 134, 0.32)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.ellipse(ox + specShift * 0.6, oy + r * 0.06, r * 1.05, r * 0.22, -0.12, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();

    ctx.restore();
  }

  private renderShot4Magic(t: number, alpha: number) {
    const ctx = this.ctx;
    const w = this.viewW;
    const h = this.viewH;
    const bg = ctx.createLinearGradient(0, 0, 0, h);
    bg.addColorStop(0, `rgba(4, 9, 22, ${alpha.toFixed(3)})`);
    bg.addColorStop(1, `rgba(12, 22, 44, ${alpha.toFixed(3)})`);
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);

    // Graceful sweeping string of warm Christmas lights illuminating sequentially in the winter night
    const count = 11;
    ctx.save();
    ctx.strokeStyle = `rgba(140, 165, 205, ${(0.22 * alpha).toFixed(3)})`;
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    for (let i = 0; i <= 40; i++) {
      const f = i / 40;
      const x = w * (0.06 + f * 0.88);
      const y = h * (0.28 + Math.sin(f * Math.PI) * 0.14);
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.stroke();

    for (let i = 0; i < count; i++) {
      const f = (i + 0.5) / count;
      const x = w * (0.06 + f * 0.88);
      const y = h * (0.28 + Math.sin(f * Math.PI) * 0.14) + 5;
      const lit = smoothstep(i * 0.06, i * 0.06 + 0.24, t);
      if (lit > 0.01) {
        const g = ctx.createRadialGradient(x, y, 1, x, y, 36 * lit);
        g.addColorStop(0, `rgba(255, 242, 198, ${(0.9 * lit * alpha).toFixed(3)})`);
        g.addColorStop(0.32, `rgba(244, 188, 86, ${(0.38 * lit * alpha).toFixed(3)})`);
        g.addColorStop(1, 'rgba(0, 0, 0, 0)');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(x, y, 36 * lit, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.fillStyle = `rgba(255, 236, 178, ${((0.18 + lit * 0.82) * alpha).toFixed(3)})`;
      ctx.beginPath();
      ctx.arc(x, y, 3.2, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  private renderShot5Star(t: number, expandT: number, alpha: number) {
    const ctx = this.ctx;
    const w = this.viewW;
    const h = this.viewH;
    const bg = ctx.createRadialGradient(w * 0.5, h * 0.48, 10, w * 0.5, h * 0.48, Math.max(w, h) * 0.72);
    bg.addColorStop(0, `rgba(18, 30, 58, ${alpha.toFixed(3)})`);
    bg.addColorStop(1, `rgba(3, 6, 15, ${alpha.toFixed(3)})`);
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);

    const cx = w * 0.5;
    const cy = h * 0.48;
    const approach = smoothstep(0, 1, t);
    const scale = 1 + approach * 1.45 + expandT * 12;
    const outerR = Math.min(w, h) * 0.028 * scale;

    // Warm golden radiance illuminating nearby snow
    const glowR = Math.max(80, outerR * 5.2);
    const glow = ctx.createRadialGradient(cx, cy, 4, cx, cy, glowR);
    glow.addColorStop(0, `rgba(255, 248, 224, ${(0.95 * alpha).toFixed(3)})`);
    glow.addColorStop(0.24, `rgba(255, 212, 118, ${(0.52 * alpha).toFixed(3)})`);
    glow.addColorStop(0.6, `rgba(222, 156, 56, ${(0.14 * alpha).toFixed(3)})`);
    glow.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, w, h);

    this.drawFivePointStar(cx, cy, outerR, outerR * 0.42, alpha * smoothstep(0, 0.25, t));
  }

  private updateAndDrawSnow(dt: number, elapsed: number, globalAlpha: number) {
    const ctx = this.ctx;
    for (const f of this.flakes) {
      f.phase += dt * 0.85;
      f.y += f.vy * dt;
      f.x += (f.vx + Math.sin(f.phase) * 7 * f.depth) * dt;
      if (f.y > this.viewH + 10) {
        f.y = -10;
        f.x = Math.random() * this.viewW;
      }
      if (f.x < -12) f.x = this.viewW + 12;
      if (f.x > this.viewW + 12) f.x = -12;

      const a = f.alpha * globalAlpha * (0.72 + Math.sin(elapsed * 1.6 + f.phase) * 0.28);
      ctx.fillStyle = f.gold
        ? `rgba(246, 214, 138, ${a.toFixed(3)})`
        : `rgba(232, 242, 255, ${a.toFixed(3)})`;
      ctx.beginPath();
      ctx.arc(f.x, f.y, f.r, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  private updateCreditCaption(elapsed: number) {
    // Exact credit text & timing:
    // Shot 2 (2.8 - 5.5s): AN ORIGINAL GAME
    // Shot 3 (6.1 - 8.8s): BY SINDHU
    // Shot 4 (9.4 - 12.4s): MADE WITH LOVE, AND A LITTLE CHRISTMAS MAGIC.
    let text = '';
    let opacity = 0;
    let yShift = 0;

    if (elapsed >= 2.8 && elapsed <= 5.5) {
      text = 'AN ORIGINAL GAME';
      opacity = smoothstep(2.8, 3.55, elapsed) * (1 - smoothstep(4.8, 5.5, elapsed));
      yShift = (1 - smoothstep(2.8, 3.55, elapsed)) * 8;
    } else if (elapsed >= 6.1 && elapsed <= 8.8) {
      text = 'BY SINDHU';
      opacity = smoothstep(6.1, 6.85, elapsed) * (1 - smoothstep(8.1, 8.8, elapsed));
      yShift = (1 - smoothstep(6.1, 6.85, elapsed)) * 8;
    } else if (elapsed >= 9.4 && elapsed <= 12.4) {
      text = 'MADE WITH LOVE, AND A LITTLE CHRISTMAS MAGIC.';
      opacity = smoothstep(9.4, 10.2, elapsed) * (1 - smoothstep(11.65, 12.4, elapsed));
      yShift = (1 - smoothstep(9.4, 10.2, elapsed)) * 8;
    }

    if (this.creditEl.textContent !== text) {
      this.creditEl.textContent = text;
    }
    this.creditEl.style.opacity = opacity.toFixed(3);
    this.creditEl.style.transform = `translateY(${yShift.toFixed(1)}px)`;
  }

  private finish() {
    if (this.finished) return;
    this.finished = true;
    this.active = false;
    cancelAnimationFrame(this.rafId);
    window.removeEventListener('resize', this.onResize);
    window.removeEventListener('keydown', this.onSkipKey);
    this.skipBtn.removeEventListener('click', this.onSkipClick);
    this.audio?.stopOpeningCreditsAudio(0.5);

    // Smooth dissolve from golden star veil into the live-3D Title Screen
    this.root.classList.add('dissolving');
    window.setTimeout(() => {
      this.root.classList.add('done');
      this.root.style.display = 'none';
      this.resolveDone?.();
      this.resolveDone = undefined;
    }, 880);
  }

  private readonly tick = (now: number) => {
    if (!this.active || this.finished) return;
    const dt = Math.min(0.05, Math.max(0.001, (now - this.lastTime) / 1000));
    this.lastTime = now;
    const elapsed = (now - this.startTime) / 1000;

    // If user skipped, finish immediately once game boot initialization is ready!
    if (this.skipRequested && this.gameReady) {
      this.finish();
      return;
    }

    const ctx = this.ctx;
    ctx.fillStyle = '#02040a';
    ctx.fillRect(0, 0, this.viewW, this.viewH);

    // Cross-dissolve weights across the 5 shots
    const s1 = elapsed < 2.9 ? 1 - smoothstep(2.2, 2.9, elapsed) : 0;
    const s2 = elapsed >= 2.2 && elapsed < 6.2 ? smoothstep(2.2, 2.9, elapsed) * (1 - smoothstep(5.5, 6.2, elapsed)) : 0;
    const s3 = elapsed >= 5.5 && elapsed < 9.5 ? smoothstep(5.5, 6.2, elapsed) * (1 - smoothstep(8.8, 9.5, elapsed)) : 0;
    const s4 = elapsed >= 8.8 && elapsed < 13.1 ? smoothstep(8.8, 9.5, elapsed) * (1 - smoothstep(12.4, 13.1, elapsed)) : 0;
    const s5 = elapsed >= 12.4 ? smoothstep(12.4, 13.1, elapsed) : 0;

    if (s1 > 0.005) this.renderShot1Winter(clamp01(elapsed / 2.6), s1);
    if (s2 > 0.005) this.renderShot2Light(clamp01((elapsed - 2.3) / 3.6), s2);
    if (s3 > 0.005) this.renderShot3Christmas(clamp01((elapsed - 5.6) / 3.6), s3);
    if (s4 > 0.005) this.renderShot4Magic(clamp01((elapsed - 8.9) / 3.8), s4);

    if (s5 > 0.005) {
      if (!this.swellTriggered) {
        this.swellTriggered = true;
        this.audio?.swellOpeningCreditsAudio();
      }
      const starT = clamp01((elapsed - 12.5) / 2.6);
      // Hold final atmospheric star alive if game initialization is still completing
      if (elapsed >= 14.8 && this.gameReady && !this.starExpandStarted) {
        this.starExpandStarted = true;
      }
      if (this.starExpandStarted) {
        this.starExpandElapsed += dt;
      }
      const expandT = smoothstep(0, 1.35, this.starExpandElapsed);
      this.renderShot5Star(starT, expandT, s5);
      this.starVeil.style.opacity = Math.pow(expandT, 1.6).toFixed(3);
      if (this.starExpandElapsed >= 1.38) {
        this.finish();
        return;
      }
    }

    // Subtle atmospheric snowfall across all shots (fading in after initial darkness)
    const snowAlpha = smoothstep(0.6, 2.0, elapsed) * (1 - (this.starExpandStarted ? smoothstep(0.3, 1.1, this.starExpandElapsed) : 0));
    if (snowAlpha > 0.01) {
      this.updateAndDrawSnow(dt, elapsed, snowAlpha);
    }

    this.updateCreditCaption(elapsed);
    this.rafId = requestAnimationFrame(this.tick);
  };
}
