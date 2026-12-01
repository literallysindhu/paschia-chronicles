import * as THREE from 'three';
import { distanceToFrozenRiver, getWoodBiomeAt, WOOD_TUNING, WoodBiomeId } from '../../data/forestConfig';

const MUSIC_MUTED_KEY = 'paschia-music-muted';

/**
 * Priority 5: Zone-blended procedural Web Audio ambience for Pinewhistle Wood.
 * - Wind in clearings & ridge
 * - Subtle creaking pines in dense forest
 * - Spatial distance-attenuated rushing water near river & waterfall
 * - Near-silence hushed atmosphere at the Frozen Pond
 * - Occasional subtle water drips & ice creaks
 * - Respects saved audio mute preference (`paschia-music-muted`)
 */
export class WoodAudio {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private windGain: GainNode | null = null;
  private waterGain: GainNode | null = null;
  private active = false;
  private dripCooldown = 3.5;
  private creakCooldown = 6.5;

  private isMutedByPref(): boolean {
    try {
      return localStorage.getItem(MUSIC_MUTED_KEY) === '1';
    } catch {
      return false;
    }
  }

  private ensureContext(): boolean {
    if (this.ctx) return true;
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return false;
    try {
      const ctx = new AudioCtx();
      this.ctx = ctx;

      // Create reusable 2s pink-ish noise buffer for wind & rushing water
      const len = ctx.sampleRate * 2;
      const buf = ctx.createBuffer(1, len, ctx.sampleRate);
      const data = buf.getChannelData(0);
      let b0 = 0, b1 = 0, b2 = 0;
      for (let i = 0; i < len; i++) {
        const w = Math.random() * 2 - 1;
        b0 = 0.99765 * b0 + w * 0.099046;
        b1 = 0.96300 * b1 + w * 0.2965164;
        b2 = 0.57000 * b2 + w * 1.0526913;
        data[i] = (b0 + b1 + b2 + w * 0.1848) * 0.08;
      }

      const master = ctx.createGain();
      master.gain.value = 0;
      master.connect(ctx.destination);
      this.masterGain = master;

      // Layer 1: Soft winter clearing wind (bandpass ~340 Hz)
      const windSrc = ctx.createBufferSource();
      windSrc.buffer = buf;
      windSrc.loop = true;
      const windFilter = ctx.createBiquadFilter();
      windFilter.type = 'bandpass';
      windFilter.frequency.value = 340;
      windFilter.Q.value = 1.4;
      const windGain = ctx.createGain();
      windGain.gain.value = 0.35;
      windSrc.connect(windFilter).connect(windGain).connect(master);
      windSrc.start();
      this.windGain = windGain;

      // Layer 2: Rushing waterfall / stream water (bandpass ~920 Hz)
      const waterSrc = ctx.createBufferSource();
      waterSrc.buffer = buf;
      waterSrc.loop = true;
      const waterFilter = ctx.createBiquadFilter();
      waterFilter.type = 'bandpass';
      waterFilter.frequency.value = 920;
      waterFilter.Q.value = 0.7;
      const waterGain = ctx.createGain();
      waterGain.gain.value = 0;
      waterSrc.connect(waterFilter).connect(waterGain).connect(master);
      waterSrc.start();
      this.waterGain = waterGain;

      return true;
    } catch {
      return false;
    }
  }

  private playDrip() {
    if (!this.ctx || !this.masterGain || this.isMutedByPref()) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(1120 + Math.random() * 260, now);
    osc.frequency.exponentialRampToValueAtTime(1680, now + 0.055);
    g.gain.setValueAtTime(0.0001, now);
    g.gain.linearRampToValueAtTime(0.14, now + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.08);
    osc.connect(g).connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.09);
  }

  private playCreak(isIce: boolean) {
    if (!this.ctx || !this.masterGain || this.isMutedByPref()) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = isIce ? 'triangle' : 'sawtooth';
    const baseF = isIce ? 210 + Math.random() * 90 : 88 + Math.random() * 32;
    osc.frequency.setValueAtTime(baseF, now);
    osc.frequency.exponentialRampToValueAtTime(baseF * (isIce ? 0.65 : 0.82), now + 0.28);
    const f = this.ctx.createBiquadFilter();
    f.type = 'lowpass';
    f.frequency.value = isIce ? 480 : 240;
    g.gain.setValueAtTime(0.0001, now);
    g.gain.linearRampToValueAtTime(0.09, now + 0.06);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.32);
    osc.connect(f).connect(g).connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.34);
  }

  /** Updates spatial waterfall/river falloff and biome wind/silence layers smoothly per frame. */
  update(dt: number, playerPos: THREE.Vector3, inForest: boolean, waterfallProx: number) {
    if (!inForest) {
      if (this.active && this.ctx && this.masterGain) {
        this.active = false;
        this.masterGain.gain.setTargetAtTime(0, this.ctx.currentTime, 0.35);
      }
      return;
    }
    if (!this.ensureContext() || !this.ctx || !this.masterGain || !this.windGain || !this.waterGain) return;
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume().catch(() => {});
    }
    this.active = true;

    const now = this.ctx.currentTime;
    const muted = this.isMutedByPref();
    const targetMaster = muted ? 0 : WOOD_TUNING.ambienceMasterGain;
    this.masterGain.gain.setTargetAtTime(targetMaster, now, 0.3);

    const biome: WoodBiomeId = getWoodBiomeAt(playerPos.x, playerPos.z);
    const riverDist = distanceToFrozenRiver(playerPos.x, playerPos.z);
    const riverProx = THREE.MathUtils.clamp(1 - riverDist / WOOD_TUNING.riverAudioMaxDist, 0, 1);

    // Zone-blended levels: wind in clearings/ridge, near-silence at pond, water near river/waterfall
    const targetWind =
      biome === 'pond' ? 0.06 :
      biome === 'clearing' || biome === 'ridge' ? 0.62 :
      biome === 'birch-grove' ? 0.42 :
      0.24;
    const targetWater = Math.max(waterfallProx * 0.95, riverProx * 0.35);

    this.windGain.gain.setTargetAtTime(targetWind, now, 0.35);
    this.waterGain.gain.setTargetAtTime(targetWater, now, 0.25);

    // Subtle ambient drips near water & ice/tree creaks
    this.dripCooldown -= dt;
    if (this.dripCooldown <= 0) {
      this.dripCooldown = 3.2 + Math.random() * 4.5;
      if (targetWater > 0.25) this.playDrip();
    }
    this.creakCooldown -= dt;
    if (this.creakCooldown <= 0) {
      this.creakCooldown = 5.5 + Math.random() * 6.5;
      if (biome === 'pond' || riverProx > 0.4) this.playCreak(true);
      else if (biome === 'dense-pines') this.playCreak(false);
    }
  }
}
