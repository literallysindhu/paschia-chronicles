import * as THREE from 'three';

export interface IceSurfaceQuery {
  onThickIce: boolean;
  onThinIce: boolean;
  pushX: number;
  pushZ: number;
}

export interface ThinIceZone {
  x: number;
  z: number;
  radius: number;
}

let cachedIceNormalTex: THREE.CanvasTexture | null = null;

/** Generates a procedural cracked-ice normal map once and caches it for all ice surfaces. */
export function getCrackedIceNormalTexture(): THREE.CanvasTexture {
  if (cachedIceNormalTex) return cachedIceNormalTex;
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  // Neutral flat normal base (128, 128, 255)
  ctx.fillStyle = 'rgb(128, 128, 255)';
  ctx.fillRect(0, 0, size, size);

  // Subtle frozen ripple mottling
  for (let i = 0; i < 180; i++) {
    const x = ((i * 73) % size);
    const y = ((i * 137) % size);
    const r = 8 + (i % 16);
    const g = ctx.createRadialGradient(x, y, 1, x, y, r);
    g.addColorStop(0, i % 2 === 0 ? 'rgba(142, 134, 255, 0.25)' : 'rgba(114, 122, 255, 0.25)');
    g.addColorStop(1, 'rgba(128, 128, 255, 0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }

  // Crisp branching ice fracture lines
  ctx.lineWidth = 1.6;
  for (let i = 0; i < 22; i++) {
    let cx = ((i * 53 + 19) % size);
    let cy = ((i * 97 + 41) % size);
    ctx.strokeStyle = i % 2 === 0 ? 'rgba(215, 195, 255, 0.72)' : 'rgba(65, 92, 255, 0.68)';
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    for (let s = 0; s < 5; s++) {
      const ang = ((i * 17 + s * 43) % 360) * (Math.PI / 180);
      cx += Math.cos(ang) * 24;
      cy += Math.sin(ang) * 24;
      ctx.lineTo(cx, cy);
    }
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(3, 3);
  cachedIceNormalTex = tex;
  return tex;
}

/**
 * Layered procedural ice ShaderMaterial:
 * - Fresnel-based sky/moon reflectivity
 * - Subtle blue-teal depth tint
 * - Procedural cracked-ice normal perturbation
 * - Frosted snow-rimmed edges + glinting ice sparkle highlights
 * - `isThinIce`: visibly clearer, darker, and more cracked for thin-ice soft barrier patches
 */
export function createLayeredIceMaterial(isThinIce = false): THREE.ShaderMaterial {
  const normalTex = getCrackedIceNormalTexture();
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: true,
    uniforms: {
      uTime: { value: 0 },
      uWarmth: { value: 0.35 },
      uNormalMap: { value: normalTex },
      uDeepColor: { value: new THREE.Color(isThinIce ? 0x10273b : 0x2a5f82) },
      uShallowColor: { value: new THREE.Color(isThinIce ? 0x264c6b : 0x7cb8d9) },
      uFrostColor: { value: new THREE.Color(0xe6f2fc) },
      uThinIce: { value: isThinIce ? 1.0 : 0.0 }
    },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      varying vec3 vWorldPos;
      varying vec3 vWorldNormal;
      void main() {
        vUv = uv;
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldPos = wp.xyz;
        vWorldNormal = normalize(mat3(modelMatrix) * normal);
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform float uWarmth;
      uniform sampler2D uNormalMap;
      uniform vec3 uDeepColor;
      uniform vec3 uShallowColor;
      uniform vec3 uFrostColor;
      uniform float uThinIce;

      varying vec2 vUv;
      varying vec3 vWorldPos;
      varying vec3 vWorldNormal;

      float hash21(vec2 p) {
        p = fract(p * vec2(123.34, 456.21));
        p += dot(p, p + 45.32);
        return fract(p.x * p.y);
      }

      void main() {
        vec2 worldUv = vWorldPos.xz * 0.14;
        vec3 nSample = texture2D(uNormalMap, worldUv).rgb * 2.0 - 1.0;
        vec3 nSample2 = texture2D(uNormalMap, worldUv * 2.15 + vec2(0.37, 0.61)).rgb * 2.0 - 1.0;
        vec3 crackN = normalize(vec3(nSample.xy * 0.45 + nSample2.xy * 0.25, 1.0));
        vec3 N = normalize(vWorldNormal + vec3(crackN.x * 0.22, 0.0, crackN.y * 0.22));

        vec3 V = normalize(cameraPosition - vWorldPos);
        float ndotv = clamp(dot(N, V), 0.0, 1.0);
        float fresnel = pow(1.0 - ndotv, 3.2);

        // Edge frost mask (stronger near vUv.x = 0 or 1 for river, or outer radius for pond)
        float edgeDist = min(min(vUv.x, 1.0 - vUv.x), min(vUv.y, 1.0 - vUv.y));
        float frostMask = (1.0 - smoothstep(0.0, 0.18, edgeDist)) * (1.0 - uThinIce * 0.72);

        // Crack highlight from normal map derivative
        float crackLine = smoothstep(0.32, 0.68, length(nSample.xy)) * (0.48 + uThinIce * 0.52);

        // Base blue-teal depth gradient
        vec3 baseCol = mix(uDeepColor, uShallowColor, 0.42 + fresnel * 0.35 + uWarmth * 0.14);
        baseCol = mix(baseCol, uFrostColor, frostMask * 0.68);
        baseCol += vec3(0.75, 0.9, 1.0) * crackLine * (uThinIce > 0.5 ? 0.42 : 0.24);

        // Moonlight specular + tiny glinting crystal sparkles
        vec3 L = normalize(vec3(-0.35, 0.78, -0.52));
        vec3 H = normalize(L + V);
        float spec = pow(max(dot(N, H), 0.0), 42.0) * 0.55;

        vec2 cell = floor(vWorldPos.xz * 6.5);
        float rnd = hash21(cell);
        float sparkle = step(0.965, rnd) * (0.5 + 0.5 * sin(uTime * 3.8 + rnd * 40.0)) * (0.35 + fresnel * 0.65);

        // Sky reflection tint on Fresnel grazing angles
        vec3 skyReflect = mix(vec3(0.45, 0.62, 0.85), vec3(0.92, 0.86, 0.76), uWarmth * 0.45);
        vec3 finalCol = mix(baseCol, skyReflect, fresnel * 0.52) + vec3(0.95, 0.98, 1.0) * (spec + sparkle * 0.75);

        float alpha = mix(0.88, 0.74, uThinIce);
        gl_FragColor = vec4(finalCol, alpha);
      }
    `
  });
}
