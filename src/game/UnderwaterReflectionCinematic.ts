import * as THREE from 'three';
import { Character3D } from '../entities/Character3D';
import { AudioManager } from './Audio';

export type UnderwaterReflectionMode = 'discovery' | 'callback';

export interface UnderwaterReflectionPlayOptions {
  mode: UnderwaterReflectionMode;
  camera: THREE.PerspectiveCamera;
  audio: AudioManager;
  /** Optional smooth screen fade element (#fade) for seamless transitions. */
  fadeEl?: HTMLElement | null;
  /** Called each frame during the cinematic if caller needs to sync subtitles/UI. */
  onProgress?: (normalizedT: number, elapsedSec: number) => void;
  /** Return true to abort cleanly (e.g. skip, reset, or scene change). */
  isCancelled: () => boolean;
  /** Optional custom hold duration in seconds (default: 4.0s discovery, 3.8s callback). */
  holdSec?: number;
}

interface BubbleParticle {
  x: number;
  y: number;
  z: number;
  speed: number;
  wobblePhase: number;
  scale: number;
}

const WATER_MEMBRANE_VERT = /* glsl */ `
  varying vec2 vUv;
  varying vec3 vWorldPos;
  void main() {
    vUv = uv;
    vec4 wp = modelMatrix * vec4(position, 1.0);
    vWorldPos = wp.xyz;
    gl_Position = projectionMatrix * viewMatrix * wp;
  }
`;

const WATER_MEMBRANE_FRAG = /* glsl */ `
  uniform float uTime;
  varying vec2 vUv;
  varying vec3 vWorldPos;

  void main() {
    vec2 centered = (vUv - 0.5) * 2.0;
    float r = length(centered);
    if (r > 1.0) discard;

    // Gentle concentric & cross-surface water ripples
    float ripple1 = sin(r * 16.0 - uTime * 2.2) * 0.5 + 0.5;
    float ripple2 = sin(centered.x * 11.0 + uTime * 1.4) * cos(centered.y * 10.0 - uTime * 1.1) * 0.5 + 0.5;
    float caustic = pow(ripple1 * 0.55 + ripple2 * 0.45, 2.2);

    // Keep center crystal-clear so the Grinch's face is unmistakable, denser Fresnel rim at edges
    float edgeFresnel = smoothstep(0.32, 0.98, r);
    vec3 shallowTint = vec3(0.36, 0.72, 0.84);
    vec3 rimTint = vec3(0.68, 0.92, 0.98);
    vec3 col = mix(shallowTint, rimTint, edgeFresnel * 0.75 + caustic * 0.25);

    float alpha = mix(0.085, 0.34, edgeFresnel) + caustic * 0.08;
    gl_FragColor = vec4(col, alpha);
  }
`;

/**
 * Reusable Underwater Frozen-Lake Reflection Cinematic.
 *
 * Used identically for:
 * 1. Pinewhistle Wood discovery (after cracking the frozen lake icicle)
 * 2. Final Realization callback ("Perhaps... Perhaps Christmas was never in that star.")
 *
 * The disguised Grinch Character3D exists ONLY inside this isolated scene, ensuring
 * his face and body are NEVER visible in third-person anywhere else in the game.
 */
export class UnderwaterReflectionCinematic {
  private readonly scene = new THREE.Scene();
  private readonly grinch: Character3D;
  private readonly waterMembraneMat: THREE.ShaderMaterial;
  private readonly lightShafts: THREE.Mesh[] = [];
  private readonly bubblesInst: THREE.InstancedMesh;
  private readonly bubbles: BubbleParticle[] = [];
  private readonly motesPoints: THREE.Points;
  private readonly dummy = new THREE.Object3D();

  private active = false;
  private elapsed = 0;
  private leanProgress = 0;
  private headTiltProgress = 0;

  // Shared canonical underwater camera composition (identical across discovery & callback)
  private readonly baseCamPos = new THREE.Vector3(0, -1.92, 0.24);
  private readonly camLookAt = new THREE.Vector3(0, 0.76, -0.05);
  private readonly canonicalFov = 46;

  constructor() {
    this.scene.background = new THREE.Color(0x0b2c40);
    this.scene.fog = new THREE.FogExp2(0x0c3046, 0.088);

    // 1. Lighting: cool underwater ambient + crisp winter sky light above the opening + gentle face fill
    const hemi = new THREE.HemisphereLight(0x8ec8e8, 0x0a2538, 0.95);
    this.scene.add(hemi);

    const skyKey = new THREE.DirectionalLight(0xd8efff, 1.35);
    skyKey.position.set(1.6, 5.5, 2.4);
    this.scene.add(skyKey);

    // Soft upward bounce light from the water onto the Grinch's face so his expression reads clearly
    const waterBounce = new THREE.PointLight(0x6ec9e6, 1.45, 5.5, 1.6);
    waterBounce.position.set(0, -0.25, 0.35);
    this.scene.add(waterBounce);

    // 2. Above-ice winter sky dome & pine treetop silhouettes visible through the broken opening
    const skyDome = new THREE.Mesh(
      new THREE.SphereGeometry(14, 20, 12, 0, Math.PI * 2, 0, Math.PI * 0.55),
      new THREE.MeshBasicMaterial({ color: 0x3a5578, side: THREE.BackSide, fog: false })
    );
    skyDome.position.y = -0.1;
    this.scene.add(skyDome);

    const pineMat = new THREE.MeshStandardMaterial({ color: 0x162936, roughness: 0.95, fog: false });
    const snowTipMat = new THREE.MeshStandardMaterial({ color: 0xcfe2f5, roughness: 0.85, fog: false });
    const pineAngles = [0.35, 1.45, 2.55, 3.85, 5.15];
    for (let i = 0; i < pineAngles.length; i++) {
      const a = pineAngles[i];
      const dist = 4.6 + (i % 2) * 1.1;
      const pine = new THREE.Group();
      pine.position.set(Math.cos(a) * dist, 0.2, Math.sin(a) * dist);
      const cone1 = new THREE.Mesh(new THREE.ConeGeometry(1.15, 3.6, 7), pineMat);
      cone1.position.y = 2.6;
      const cone2 = new THREE.Mesh(new THREE.ConeGeometry(0.82, 2.2, 7), snowTipMat);
      cone2.position.y = 4.1;
      pine.add(cone1, cone2);
      this.scene.add(pine);
    }

    // 3. Thick frozen lake ice sheet with an IRREGULAR jagged opening punched through the center
    const iceShape = new THREE.Shape();
    const halfSpan = 9.5;
    iceShape.moveTo(-halfSpan, -halfSpan);
    iceShape.lineTo(halfSpan, -halfSpan);
    iceShape.lineTo(halfSpan, halfSpan);
    iceShape.lineTo(-halfSpan, halfSpan);
    iceShape.closePath();

    const holePath = new THREE.Path();
    const holeVerts = 18;
    const holeRadii = [
      0.86, 0.78, 0.92, 0.82, 0.75, 0.88, 0.95, 0.81, 0.85,
      0.77, 0.91, 0.84, 0.76, 0.89, 0.83, 0.93, 0.80, 0.87
    ];
    for (let i = 0; i < holeVerts; i++) {
      const ang = (i / holeVerts) * Math.PI * 2;
      const r = holeRadii[i];
      const hx = Math.cos(ang) * r * 1.08;
      const hy = Math.sin(ang) * r * 0.94;
      if (i === 0) holePath.moveTo(hx, hy);
      else holePath.lineTo(hx, hy);
    }
    holePath.closePath();
    iceShape.holes.push(holePath);

    const iceExtrudeGeo = new THREE.ExtrudeGeometry(iceShape, {
      depth: 0.2,
      bevelEnabled: true,
      bevelThickness: 0.045,
      bevelSize: 0.035,
      bevelSegments: 2
    });
    iceExtrudeGeo.rotateX(Math.PI / 2);

    const iceUndersideMat = new THREE.MeshStandardMaterial({
      color: 0x6ea8c9,
      emissive: 0x16415c,
      emissiveIntensity: 0.42,
      roughness: 0.26,
      metalness: 0.08,
      transparent: true,
      opacity: 0.92
    });
    const iceSheet = new THREE.Mesh(iceExtrudeGeo, iceUndersideMat);
    iceSheet.position.y = 0.08;
    this.scene.add(iceSheet);

    // Jagged translucent icicle teeth clinging to the broken opening's underside for natural framing
    const toothMat = new THREE.MeshStandardMaterial({
      color: 0xaadcf5,
      emissive: 0x2a668a,
      emissiveIntensity: 0.3,
      roughness: 0.16,
      transparent: true,
      opacity: 0.84
    });
    for (let i = 0; i < 12; i++) {
      const ang = (i / 12) * Math.PI * 2 + 0.15;
      const r = holeRadii[i % holeRadii.length] * 0.97;
      const tooth = new THREE.Mesh(
        new THREE.ConeGeometry(0.065 + (i % 3) * 0.02, 0.22 + (i % 4) * 0.07, 5),
        toothMat
      );
      tooth.position.set(Math.cos(ang) * r * 1.06, -0.1 - (i % 3) * 0.03, Math.sin(ang) * r * 0.92);
      tooth.rotation.set(Math.PI + Math.sin(ang) * 0.22, ang, Math.cos(ang) * 0.18);
      this.scene.add(tooth);
    }

    // 4. Subtle animated water surface ripple/refraction membrane across the opening
    this.waterMembraneMat = new THREE.ShaderMaterial({
      vertexShader: WATER_MEMBRANE_VERT,
      fragmentShader: WATER_MEMBRANE_FRAG,
      uniforms: { uTime: { value: 0 } },
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide
    });
    const membrane = new THREE.Mesh(new THREE.CircleGeometry(1.06, 32), this.waterMembraneMat);
    membrane.rotation.x = Math.PI / 2;
    membrane.position.y = -0.025;
    this.scene.add(membrane);

    // 5. Soft underwater volumetric light shafts streaming downward through the opening
    const shaftMat = new THREE.MeshBasicMaterial({
      color: 0x8ad5f2,
      transparent: true,
      opacity: 0.075,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide
    });
    const shaftConfigs: Array<[number, number, number, number]> = [
      [0.0, 0.0, 0.08, -0.06],
      [-0.22, 0.14, -0.14, 0.12],
      [0.24, -0.12, 0.12, 0.14],
      [-0.1, -0.22, -0.08, -0.15]
    ];
    for (const [sx, sz, rx, rz] of shaftConfigs) {
      const cone = new THREE.Mesh(new THREE.ConeGeometry(0.75, 3.6, 12, 1, true), shaftMat.clone());
      cone.position.set(sx, -1.75, sz);
      cone.rotation.set(rx, 0, rz);
      this.scene.add(cone);
      this.lightShafts.push(cone);
    }

    // 6. Floating underwater particles & rising air bubbles (2 draw calls total)
    const bubbleGeo = new THREE.SphereGeometry(0.026, 8, 6);
    const bubbleMat = new THREE.MeshStandardMaterial({
      color: 0xd9f5ff,
      emissive: 0x5ab8db,
      emissiveIntensity: 0.45,
      roughness: 0.08,
      transparent: true,
      opacity: 0.62
    });
    const bubbleCount = 18;
    this.bubblesInst = new THREE.InstancedMesh(bubbleGeo, bubbleMat, bubbleCount);
    for (let i = 0; i < bubbleCount; i++) {
      const ang = (i / bubbleCount) * Math.PI * 2 + i * 0.7;
      const rad = 0.22 + (i % 5) * 0.24;
      this.bubbles.push({
        x: Math.cos(ang) * rad,
        y: -2.4 + (i / bubbleCount) * 2.2,
        z: Math.sin(ang) * rad,
        speed: 0.22 + (i % 4) * 0.07,
        wobblePhase: i * 1.3,
        scale: 0.55 + (i % 4) * 0.3
      });
    }
    this.scene.add(this.bubblesInst);

    const moteCount = 38;
    const motePositions = new Float32Array(moteCount * 3);
    for (let i = 0; i < moteCount; i++) {
      const ang = i * 2.39996;
      const rad = 0.35 + ((i * 37) % 100) * 0.022;
      motePositions[i * 3] = Math.cos(ang) * rad;
      motePositions[i * 3 + 1] = -2.45 + ((i * 53) % 100) * 0.023;
      motePositions[i * 3 + 2] = Math.sin(ang) * rad;
    }
    const moteGeo = new THREE.BufferGeometry();
    moteGeo.setAttribute('position', new THREE.BufferAttribute(motePositions, 3));
    const moteMat = new THREE.PointsMaterial({
      color: 0xaee6fa,
      size: 0.032,
      transparent: true,
      opacity: 0.52,
      depthWrite: false
    });
    this.motesPoints = new THREE.Points(moteGeo, moteMat);
    this.scene.add(this.motesPoints);

    // 7. Disguised Grinch leaning over the broken ice opening (ONLY instance in the entire game)
    this.grinch = new Character3D('grinch');
    this.grinch.position.set(0, -0.34, -0.98);
    this.grinch.rotation.set(0, 0, 0);
    // Keep frustumCulled disabled on Grinch parts so leaning head never clips near edge
    this.grinch.traverse(o => {
      o.frustumCulled = false;
    });
    this.scene.add(this.grinch);
    this.applyGrinchPose(0, 0);
  }

  isActive(): boolean {
    return this.active;
  }

  /** Poses the disguised Grinch leaning over the opening and looking curiously down into the water. */
  private applyGrinchPose(leanT: number, tiltT: number) {
    // Lean forward in +Z over the ice opening so his face frames cleanly above (0, 0.72, -0.05)
    const torsoPitch = THREE.MathUtils.lerp(0.58, 0.96, leanT);
    const headPitch = THREE.MathUtils.lerp(0.28, 0.42, leanT);
    const headRoll = Math.sin(tiltT * Math.PI * 0.5) * 0.13;
    const subtleBreath = Math.sin(this.elapsed * 1.45) * 0.015;

    this.grinch.torsoPivot.rotation.set(torsoPitch + subtleBreath, 0, 0);
    this.grinch.headPivot.rotation.set(headPitch, Math.sin(this.elapsed * 0.55) * 0.035, headRoll);
    // Arms braced naturally at his sides / knees as he leans over the ice
    this.grinch.leftArmPivot.rotation.set(-0.35 - leanT * 0.25, 0.12, 0.14);
    this.grinch.rightArmPivot.rotation.set(-0.35 - leanT * 0.25, -0.12, -0.14);
    this.grinch.position.set(0, -0.34 - leanT * 0.06, -1.08 + leanT * 0.16);
  }

  /** Advances subtle underwater motion & renders this isolated scene using the main camera. */
  render(renderer: THREE.WebGLRenderer, camera: THREE.PerspectiveCamera, dt: number) {
    if (!this.active) return;
    const clampedDt = Math.min(dt, 0.05);
    this.elapsed += clampedDt;

    // Update water surface ripple shader
    this.waterMembraneMat.uniforms.uTime.value = this.elapsed;

    // Update gentle rising air bubbles
    for (let i = 0; i < this.bubbles.length; i++) {
      const b = this.bubbles[i];
      b.y += b.speed * clampedDt;
      if (b.y > -0.08) b.y = -2.45;
      const wx = b.x + Math.sin(this.elapsed * 1.6 + b.wobblePhase) * 0.045;
      const wz = b.z + Math.cos(this.elapsed * 1.3 + b.wobblePhase) * 0.045;
      this.dummy.position.set(wx, b.y, wz);
      this.dummy.scale.setScalar(b.scale);
      this.dummy.updateMatrix();
      this.bubblesInst.setMatrixAt(i, this.dummy.matrix);
    }
    this.bubblesInst.instanceMatrix.needsUpdate = true;

    // Subtle light shaft shimmer
    for (let i = 0; i < this.lightShafts.length; i++) {
      const mat = this.lightShafts[i].material as THREE.MeshBasicMaterial;
      mat.opacity = 0.055 + Math.sin(this.elapsed * 1.15 + i * 1.4) * 0.022;
    }

    // Gentle floating mote drift
    this.motesPoints.rotation.y = this.elapsed * 0.045;

    // Update Grinch restrained lean & curious head-tilt
    this.applyGrinchPose(this.leanProgress, this.headTiltProgress);

    // Subtle underwater camera drift (stable, peaceful, looking upward through the ice opening)
    camera.position.set(
      this.baseCamPos.x + Math.sin(this.elapsed * 0.55) * 0.032,
      this.baseCamPos.y + Math.sin(this.elapsed * 0.42 + 0.8) * 0.024,
      this.baseCamPos.z + Math.cos(this.elapsed * 0.48) * 0.022
    );
    camera.lookAt(this.camLookAt);
    camera.fov = this.canonicalFov;
    camera.updateProjectionMatrix();

    renderer.render(this.scene, camera);
  }

  /**
   * Plays the complete underwater reflection sequence (smooth descend/dissolve -> lean over ->
   * quiet study -> smooth dissolve back). Identical visual composition in both 'discovery' and 'callback'.
   */
  async play(opts: UnderwaterReflectionPlayOptions): Promise<{ cancelled: boolean }> {
    const { mode, camera, audio, fadeEl, onProgress, isCancelled } = opts;
    if (this.active) return { cancelled: true };

    const savedPos = camera.position.clone();
    const savedRot = camera.rotation.clone();
    const savedFov = camera.fov;
    const savedChildrenVis = camera.children.map(c => c.visible);

    const descendSec = mode === 'discovery' ? 1.15 : 0.75;
    const leanSec = 1.45;
    const holdSec = opts.holdSec ?? (mode === 'discovery' ? 3.8 : 3.6);
    const exitSec = mode === 'discovery' ? 0.95 : 0.8;
    const totalSec = descendSec + leanSec + holdSec + exitSec;

    const easeInOut = (t: number) => (t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2);

    const waitAnim = (durationMs: number, stepFn?: (t: number) => void): Promise<boolean> =>
      new Promise(resolve => {
        const start = performance.now();
        const tick = (now: number) => {
          if (isCancelled()) {
            resolve(false);
            return;
          }
          const t = Math.min(1, (now - start) / Math.max(1, durationMs));
          stepFn?.(t);
          if (t >= 1) resolve(true);
          else requestAnimationFrame(tick);
        };
        requestAnimationFrame(tick);
      });

    try {
      // Hide first-person viewmodels on camera
      camera.children.forEach(c => {
        c.visible = false;
      });

      // 1. Transition beneath the ice surface
      if (mode === 'discovery') {
        audio.setUnderwaterAmbience(true);
        audio.playUnderwaterPlunge();
      }
      if (fadeEl) {
        fadeEl.classList.add('in');
      }
      const fadeInOk = await waitAnim(mode === 'discovery' ? 680 : 520);
      if (!fadeInOk) return { cancelled: true };

      // Activate isolated underwater scene
      this.elapsed = 0;
      this.leanProgress = 0;
      this.headTiltProgress = 0;
      this.active = true;

      // Smoothly lift fade while camera settles gently downward into the underwater vantage
      const startY = -1.28;
      const targetY = -1.92;
      if (fadeEl) {
        fadeEl.classList.remove('in');
      }

      if (mode === 'discovery') {
        audio.playUnderwaterBubbles();
      }

      const seqStart = performance.now();
      const descendOk = await waitAnim(descendSec * 1000, t => {
        const e = easeInOut(t);
        this.baseCamPos.y = THREE.MathUtils.lerp(startY, targetY, e);
        const totalElapsed = (performance.now() - seqStart) * 0.001;
        onProgress?.(Math.min(1, totalElapsed / totalSec), totalElapsed);
      });
      this.baseCamPos.y = targetY;
      if (!descendOk) return { cancelled: true };

      // 2. Grinch slowly leans closer over the broken ice opening & tilts his head curiously
      const leanOk = await waitAnim(leanSec * 1000, t => {
        const e = easeInOut(t);
        this.leanProgress = e;
        this.headTiltProgress = Math.max(0, (e - 0.35) / 0.65);
        const totalElapsed = (performance.now() - seqStart) * 0.001;
        onProgress?.(Math.min(1, totalElapsed / totalSec), totalElapsed);
      });
      if (!leanOk) return { cancelled: true };

      // 3. Quiet reflection hold: he studies his appearance through the water (no speech)
      if (mode === 'discovery') {
        audio.playUnderwaterBubbles();
      }
      const holdOk = await waitAnim(holdSec * 1000, () => {
        this.leanProgress = 1;
        this.headTiltProgress = 1;
        const totalElapsed = (performance.now() - seqStart) * 0.001;
        onProgress?.(Math.min(1, totalElapsed / totalSec), totalElapsed);
      });
      if (!holdOk) return { cancelled: true };

      // 4. Smooth dissolve out back to the world
      if (fadeEl) {
        fadeEl.classList.add('in');
      }
      const exitOk = await waitAnim(exitSec * 1000, () => {
        const totalElapsed = (performance.now() - seqStart) * 0.001;
        onProgress?.(Math.min(1, totalElapsed / totalSec), totalElapsed);
      });
      if (!exitOk) return { cancelled: true };

      return { cancelled: false };
    } finally {
      this.active = false;
      this.baseCamPos.set(0, -1.92, 0.24);
      if (mode === 'discovery') {
        audio.setUnderwaterAmbience(false);
      }
      camera.fov = savedFov;
      camera.updateProjectionMatrix();
      camera.position.copy(savedPos);
      camera.rotation.copy(savedRot);
      camera.children.forEach((c, i) => {
        c.visible = savedChildrenVis[i] ?? c.visible;
      });
      if (fadeEl) {
        fadeEl.classList.remove('in');
      }
    }
  }
}
