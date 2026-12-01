import * as THREE from 'three';
import { SolidRegistry } from '../../game/Collision';
import { getGlowHaloTexture, getStoneWallMaps } from '../../game/Textures';
import { WOOD_TUNING } from '../../data/forestConfig';

export interface WaterfallResult {
  group: THREE.Group;
  origin: THREE.Vector3;
  update(dt: number, elapsed: number, warmth: number): void;
  getAudioProximity(playerPos: THREE.Vector3): number;
}

/**
 * Priority 2.3: Frozen-and-flowing hybrid waterfall on a rocky ledge.
 * - Rocky cliff face with snow-capped ledges
 * - Translucent frozen icicle columns flanking both sides
 * - Center animated live water stream (scrolling flow-map shader + white foam)
 * - Rising mist sprites at the base & half-frozen plunge pool
 * - Distance-attenuated spatial audio proximity helper
 */
export function buildHybridWaterfall(
  originXZ: readonly [number, number],
  solids: SolidRegistry
): WaterfallResult {
  const [wx, wz] = originXZ;
  const origin = new THREE.Vector3(wx, 0, wz);
  const group = new THREE.Group();
  group.position.copy(origin);

  const stoneMaps = getStoneWallMaps(2, 2);
  const cliffMat = new THREE.MeshStandardMaterial({
    color: 0x5c6472,
    map: stoneMaps.map,
    bumpMap: stoneMaps.bumpMap,
    bumpScale: 0.08,
    roughness: 0.92
  });
  const snowMat = new THREE.MeshStandardMaterial({
    color: 0xeef5fc,
    roughness: 0.82
  });
  const icicleMat = new THREE.MeshStandardMaterial({
    color: 0xcbe9ff,
    emissive: 0x3b6e94,
    emissiveIntensity: 0.2,
    roughness: 0.14,
    metalness: 0.12,
    transparent: true,
    opacity: 0.84
  });

  // Layered rocky cliff ledge backing the waterfall
  const cliffMain = new THREE.Mesh(new THREE.BoxGeometry(8.6, 5.4, 3.6), cliffMat);
  cliffMain.position.set(0, 2.5, 2.2);
  cliffMain.castShadow = true;
  cliffMain.receiveShadow = true;
  group.add(cliffMain);
  solids.addBox(new THREE.Vector3(wx, 2.4, wz + 2.2), new THREE.Vector3(8.8, 5.2, 3.8), 0);

  // Flanking mossy/snowy boulders framing the plunge pool
  for (const [bx, by, bz, r] of [
    [-3.6, 1.3, 0.6, 1.85],
    [3.6, 1.4, 0.5, 1.9],
    [-2.8, 3.4, 1.2, 1.35],
    [2.7, 3.6, 1.1, 1.4],
    [0, 5.25, 2.1, 1.4]
  ] as [number, number, number, number][]) {
    const rock = new THREE.Mesh(new THREE.DodecahedronGeometry(r, 1), cliffMat);
    rock.position.set(bx, by, bz);
    rock.scale.set(1.2, 0.82, 0.95);
    rock.castShadow = true;
    rock.receiveShadow = true;
    group.add(rock);

    const snowCap = new THREE.Mesh(new THREE.SphereGeometry(r * 0.88, 10, 8, 0, Math.PI * 2, 0, Math.PI * 0.48), snowMat);
    snowCap.position.set(bx, by + r * 0.26, bz);
    snowCap.scale.set(1.18, 0.52, 0.92);
    group.add(snowCap);
  }
  // Snow shelf on top of the cliff
  const topSnow = new THREE.Mesh(new THREE.BoxGeometry(8.9, 0.34, 3.8), snowMat);
  topSnow.position.set(0, 5.28, 2.2);
  group.add(topSnow);

  // Frozen icicle columns on the left and right sides of the waterfall
  for (const side of [-1, 1]) {
    for (let i = 0; i < 6; i++) {
      const xOff = side * (1.25 + i * 0.36);
      const colH = 3.9 - i * 0.38;
      const col = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.24, colH, 7), icicleMat);
      col.position.set(xOff, colH * 0.5 + 0.12, 0.36 + (i % 2) * 0.14);
      group.add(col);

      // Hanging icicle spears from top lip
      const spear = new THREE.Mesh(new THREE.ConeGeometry(0.09, 0.95 + (i % 3) * 0.35, 6), icicleMat);
      spear.rotation.x = Math.PI;
      spear.position.set(xOff * 0.85, 4.75 - (i % 2) * 0.22, 0.25);
      group.add(spear);
    }
  }

  // Animated scrolling flow-map water shader in the center live stream
  const flowMat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    uniforms: {
      uTime: { value: 0 },
      uWarmth: { value: 0.35 }
    },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform float uWarmth;
      varying vec2 vUv;

      void main() {
        float flowY = vUv.y * 3.5 + uTime * 2.1;
        float streak1 = sin(vUv.x * 26.0 + sin(flowY * 2.4) * 1.3) * 0.5 + 0.5;
        float streak2 = sin(vUv.x * 48.0 - flowY * 3.1) * 0.5 + 0.5;
        float foam = smoothstep(0.55, 0.95, streak1 * 0.65 + streak2 * 0.45);
        float baseFoam = smoothstep(0.24, 0.0, vUv.y) * 0.85;
        float edgeFade = smoothstep(0.0, 0.16, vUv.x) * smoothstep(1.0, 0.84, vUv.x);

        vec3 waterCol = mix(vec3(0.22, 0.56, 0.78), vec3(0.36, 0.72, 0.9), uWarmth * 0.5);
        vec3 col = mix(waterCol, vec3(0.92, 0.97, 1.0), clamp(foam * 0.68 + baseFoam, 0.0, 1.0));
        gl_FragColor = vec4(col, (0.78 + baseFoam * 0.2) * edgeFade);
      }
    `
  });

  const streamMesh = new THREE.Mesh(new THREE.PlaneGeometry(1.75, 4.95, 6, 12), flowMat);
  streamMesh.position.set(0, 2.55, 0.34);
  streamMesh.rotation.x = -0.14;
  group.add(streamMesh);

  // Half-frozen plunge pool at the base (open swirling blue water center + frosted ice rim)
  const poolFlowMat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms: { uTime: { value: 0 } },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      varying vec2 vUv;
      void main() {
        vec2 d = (vUv - 0.5) * 2.0;
        float r = length(d);
        if (r > 1.0) discard;
        float ripple = sin(r * 22.0 - uTime * 3.8) * 0.5 + 0.5;
        float foamRing = smoothstep(0.15, 0.55, 1.0 - r) * ripple * 0.55;
        float iceRim = smoothstep(0.68, 0.96, r);
        vec3 col = mix(vec3(0.20, 0.52, 0.74), vec3(0.86, 0.95, 1.0), clamp(foamRing + iceRim * 0.75, 0.0, 1.0));
        gl_FragColor = vec4(col, 0.86 * (1.0 - smoothstep(0.94, 1.0, r)));
      }
    `
  });
  const plungePool = new THREE.Mesh(new THREE.CircleGeometry(3.5, 24), poolFlowMat);
  plungePool.rotation.x = -Math.PI / 2;
  plungePool.position.set(0, 0.04, -1.0);
  group.add(plungePool);

  // Rising mist sprites at the waterfall base (pre-allocated pool, zero per-frame allocations)
  const mistTex = getGlowHaloTexture('rgba(230,244,255,0.42)', 'rgba(195,224,248,0.0)');
  const mistSprites: Array<{ sprite: THREE.Sprite; phase: number; xOff: number }> = [];
  for (let i = 0; i < 8; i++) {
    const sp = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: mistTex,
        transparent: true,
        opacity: 0.32,
        depthWrite: false
      })
    );
    const xOff = ((i / 7) - 0.5) * 2.6;
    sp.position.set(xOff, 0.45, -0.35 - (i % 3) * 0.35);
    sp.scale.set(1.8, 1.4, 1);
    group.add(sp);
    mistSprites.push({ sprite: sp, phase: i * 0.85, xOff });
  }

  return {
    group,
    origin,
    update(_dt: number, elapsed: number, warmth: number) {
      flowMat.uniforms.uTime.value = elapsed;
      flowMat.uniforms.uWarmth.value = warmth;
      poolFlowMat.uniforms.uTime.value = elapsed;
      for (let i = 0; i < mistSprites.length; i++) {
        const m = mistSprites[i];
        const p = (elapsed * 0.42 + m.phase) % 1;
        m.sprite.position.set(m.xOff + Math.sin(elapsed * 0.9 + m.phase) * 0.32, 0.25 + p * 1.45, -0.45 - p * 0.55);
        const s = 1.2 + p * 1.5;
        m.sprite.scale.set(s, s * 0.78, 1);
        (m.sprite.material as THREE.SpriteMaterial).opacity = Math.sin(p * Math.PI) * 0.32;
      }
    },
    getAudioProximity(playerPos: THREE.Vector3): number {
      const d = playerPos.distanceTo(origin);
      return THREE.MathUtils.clamp(1 - d / WOOD_TUNING.waterfallAudioMaxDist, 0, 1);
    }
  };
}
