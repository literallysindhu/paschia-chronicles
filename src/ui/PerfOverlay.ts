import type * as THREE from 'three';

/**
 * Lightweight live performance telemetry overlay (toggle with F4).
 * Zero DOM/CPU overhead when hidden; updates at 4 Hz when visible so it never impacts FPS.
 */
export class PerfOverlay {
  private readonly el: HTMLDivElement;
  private visible = false;
  private lastDrawMs = 0;
  private worstFrameMs = 0;

  constructor() {
    this.el = document.createElement('div');
    this.el.id = 'perf-overlay';
    this.el.style.cssText =
      'position:fixed;top:10px;left:50%;transform:translateX(-50%);z-index:90;display:none;' +
      'padding:6px 12px;border-radius:8px;background:rgba(8,14,26,0.82);color:#f2e4c2;' +
      'border:1px solid rgba(216,180,108,0.42);font:11.5px/1.4 ui-monospace,Consolas,monospace;' +
      'pointer-events:none;white-space:nowrap;box-shadow:0 6px 18px rgba(0,0,0,0.4);';
    document.body.appendChild(this.el);

    window.addEventListener('keydown', e => {
      if (e.code === 'F4' && !e.repeat) {
        this.visible = !this.visible;
        this.el.style.display = this.visible ? 'block' : 'none';
        this.worstFrameMs = 0;
      }
    });
  }

  sample(
    now: number,
    rawFrameMs: number,
    emaFrameMs: number,
    renderer: THREE.WebGLRenderer,
    dpr: number,
    directRender: boolean,
    zoneLabel: string
  ) {
    if (!this.visible) return;
    if (rawFrameMs > this.worstFrameMs && rawFrameMs < 250) {
      this.worstFrameMs = rawFrameMs;
    }
    if (now - this.lastDrawMs < 250) return;
    this.lastDrawMs = now;

    const fps = Math.round(1000 / Math.max(1, emaFrameMs));
    const calls = renderer.info.render.calls;
    const tris = Math.round(renderer.info.render.triangles / 1000);
    const mem = (performance as unknown as { memory?: { usedJSHeapSize: number } }).memory;
    const memStr = mem ? ` | ${Math.round(mem.usedJSHeapSize / (1024 * 1024))} MB` : '';
    const mode = directRender ? 'Direct' : 'Bloom';
    this.el.textContent =
      `FPS: ${fps} | ${emaFrameMs.toFixed(1)}ms (peak ${this.worstFrameMs.toFixed(0)}ms) | ` +
      `Calls: ${calls} | Tris: ${tris}k | DPR: ${dpr.toFixed(2)} | ${mode} | ${zoneLabel}${memStr}`;
    this.worstFrameMs *= 0.85;
  }
}
