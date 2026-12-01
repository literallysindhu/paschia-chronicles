import * as THREE from 'three';

/**
 * Central replaceable asset manifest for kitchen and cottage props.
 * Every texture is generated as a nearest-filtered placeholder (no mipmaps)
 * so external PNG art can drop in later by swapping the loader path here.
 */
export type KitchenAssetId =
  | 'kitchen-planks'
  | 'kitchen-plaster'
  | 'kitchen-wainscot'
  | 'kitchen-stone'
  | 'kitchen-rug'
  | 'kitchen-table-rug'
  | 'kitchen-frost-window'
  | 'kitchen-copper'
  | 'kitchen-ceramic-star'
  | 'kitchen-ceramic-plain'
  | 'kitchen-cocoa-jar'
  | 'kitchen-herbs'
  | 'kitchen-bread'
  | 'kitchen-cloth'
  | 'kitchen-painting'
  | 'kitchen-clock'
  | 'kitchen-towel'
  | 'kitchen-note'
  | 'prop-soup'
  | 'prop-basket'
  | 'prop-bundle'
  | 'prop-suitcase';

export interface AssetManifestEntry {
  id: KitchenAssetId;
  path: string;
  repeat?: [number, number];
}

export const KITCHEN_ASSET_MANIFEST: Record<KitchenAssetId, AssetManifestEntry> = {
  'kitchen-planks': { id: 'kitchen-planks', path: 'assets/kitchen-planks.png', repeat: [3, 4] },
  'kitchen-plaster': { id: 'kitchen-plaster', path: 'assets/kitchen-plaster.png', repeat: [2, 2] },
  'kitchen-wainscot': { id: 'kitchen-wainscot', path: 'assets/kitchen-wainscot.png', repeat: [4, 1] },
  'kitchen-stone': { id: 'kitchen-stone', path: 'assets/kitchen-stone.png', repeat: [2, 3] },
  'kitchen-rug': { id: 'kitchen-rug', path: 'assets/kitchen-rug.png', repeat: [1, 1] },
  'kitchen-table-rug': { id: 'kitchen-table-rug', path: 'assets/kitchen-table-rug.png', repeat: [1, 1] },
  'kitchen-frost-window': { id: 'kitchen-frost-window', path: 'assets/kitchen-frost-window.png', repeat: [1, 1] },
  'kitchen-copper': { id: 'kitchen-copper', path: 'assets/kitchen-copper.png', repeat: [1, 1] },
  'kitchen-ceramic-star': { id: 'kitchen-ceramic-star', path: 'assets/kitchen-ceramic-star.png', repeat: [1, 1] },
  'kitchen-ceramic-plain': { id: 'kitchen-ceramic-plain', path: 'assets/kitchen-ceramic-plain.png', repeat: [1, 1] },
  'kitchen-cocoa-jar': { id: 'kitchen-cocoa-jar', path: 'assets/kitchen-cocoa-jar.png', repeat: [1, 1] },
  'kitchen-herbs': { id: 'kitchen-herbs', path: 'assets/kitchen-herbs.png', repeat: [1, 1] },
  'kitchen-bread': { id: 'kitchen-bread', path: 'assets/kitchen-bread.png', repeat: [1, 1] },
  'kitchen-cloth': { id: 'kitchen-cloth', path: 'assets/kitchen-cloth.png', repeat: [1, 1] },
  'kitchen-painting': { id: 'kitchen-painting', path: 'assets/kitchen-painting.png', repeat: [1, 1] },
  'kitchen-clock': { id: 'kitchen-clock', path: 'assets/kitchen-clock.png', repeat: [1, 1] },
  'kitchen-towel': { id: 'kitchen-towel', path: 'assets/kitchen-towel.png', repeat: [1, 1] },
  'kitchen-note': { id: 'kitchen-note', path: 'assets/kitchen-note.png', repeat: [1, 1] },
  'prop-soup': { id: 'prop-soup', path: 'assets/prop-soup.png', repeat: [1, 1] },
  'prop-basket': { id: 'prop-basket', path: 'assets/prop-basket.png', repeat: [1, 1] },
  'prop-bundle': { id: 'prop-bundle', path: 'assets/prop-bundle.png', repeat: [1, 1] },
  'prop-suitcase': { id: 'prop-suitcase', path: 'assets/prop-suitcase.png', repeat: [1, 1] }
};

const cache = new Map<KitchenAssetId, THREE.CanvasTexture>();

function makeNearestTexture(
  size: number,
  draw: (ctx: CanvasRenderingContext2D, s: number) => void,
  repeat: [number, number] = [1, 1]
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  ctx.imageSmoothingEnabled = false;
  draw(ctx, size);
  const tex = new THREE.CanvasTexture(canvas);
  tex.magFilter = THREE.NearestFilter;
  tex.minFilter = THREE.NearestFilter;
  tex.generateMipmaps = false;
  tex.wrapS = repeat[0] > 1 ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping;
  tex.wrapT = repeat[1] > 1 ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping;
  tex.repeat.set(repeat[0], repeat[1]);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

export function getKitchenTexture(id: KitchenAssetId): THREE.CanvasTexture {
  const existing = cache.get(id);
  if (existing) return existing;

  const entry = KITCHEN_ASSET_MANIFEST[id];
  const rep = entry.repeat ?? [1, 1];
  let tex: THREE.CanvasTexture;

  switch (id) {
    case 'kitchen-planks':
      tex = makeNearestTexture(64, (ctx, s) => {
        ctx.fillStyle = '#7b5438';
        ctx.fillRect(0, 0, s, s);
        const tones = ['#855c3e', '#754e33', '#8c6344', '#6d472e'];
        for (let i = 0; i < 8; i++) {
          ctx.fillStyle = tones[i % tones.length];
          ctx.fillRect(0, i * 8 + 1, s, 7);
          ctx.fillStyle = '#4f321f';
          ctx.fillRect(0, i * 8, s, 1);
          // Subtle footstep wear patches & plank nails
          ctx.fillStyle = 'rgba(220,192,158,0.12)';
          ctx.fillRect((i * 17) % 44, i * 8 + 2, 16, 4);
          ctx.fillStyle = '#3b2416';
          ctx.fillRect((i * 19 + 4) % 56, i * 8 + 3, 2, 2);
        }
      }, rep);
      break;

    case 'kitchen-plaster':
      tex = makeNearestTexture(64, (ctx, s) => {
        ctx.fillStyle = '#e7dac2';
        ctx.fillRect(0, 0, s, s);
        for (let i = 0; i < 90; i++) {
          ctx.fillStyle = i % 2 ? 'rgba(180,152,118,0.16)' : 'rgba(255,250,240,0.18)';
          ctx.fillRect((i * 23) % s, (i * 13) % s, 5, 4);
        }
      }, rep);
      break;

    case 'kitchen-wainscot':
      tex = makeNearestTexture(64, (ctx, s) => {
        ctx.fillStyle = '#6c462e';
        ctx.fillRect(0, 0, s, s);
        for (let x = 0; x < s; x += 8) {
          ctx.fillStyle = (x / 8) % 2 ? '#764e34' : '#65402a';
          ctx.fillRect(x + 1, 4, 6, s - 8);
          ctx.fillStyle = '#472c1c';
          ctx.fillRect(x, 0, 1, s);
        }
        ctx.fillStyle = '#573623';
        ctx.fillRect(0, 0, s, 5);
        ctx.fillRect(0, s - 5, s, 5);
      }, rep);
      break;

    case 'kitchen-stone':
      tex = makeNearestTexture(64, (ctx, s) => {
        ctx.fillStyle = '#53575c';
        ctx.fillRect(0, 0, s, s);
        const shades = ['#7d7a74', '#6e6c68', '#89857d', '#636260'];
        for (let row = 0; row < 4; row++) {
          const shift = (row % 2) * 8;
          for (let col = -1; col < 5; col++) {
            ctx.fillStyle = shades[(row * 3 + col + 8) % shades.length];
            ctx.fillRect(col * 16 + shift + 1, row * 16 + 1, 14, 14);
          }
        }
      }, rep);
      break;

    case 'kitchen-rug':
      tex = makeNearestTexture(64, (ctx, s) => {
        ctx.fillStyle = '#8b2928';
        ctx.fillRect(0, 0, s, s);
        ctx.strokeStyle = '#e5be6a';
        ctx.lineWidth = 4;
        ctx.strokeRect(5, 5, s - 10, s - 10);
        ctx.fillStyle = '#295b3e';
        ctx.fillRect(12, 12, s - 24, s - 24);
        ctx.fillStyle = '#c9433b';
        ctx.fillRect(20, 20, s - 40, s - 40);
        ctx.fillStyle = '#f2d896';
        ctx.fillRect(28, 28, 8, 8);
      }, rep);
      break;

    case 'kitchen-table-rug':
      tex = makeNearestTexture(64, (ctx, s) => {
        ctx.fillStyle = '#b49265';
        ctx.fillRect(0, 0, s, s);
        const rings = ['#7e3a32', '#d7c29e', '#385c4a', '#c9a672'];
        rings.forEach((c, idx) => {
          ctx.strokeStyle = c;
          ctx.lineWidth = 5;
          ctx.beginPath();
          ctx.arc(s / 2, s / 2, 26 - idx * 6, 0, Math.PI * 2);
          ctx.stroke();
        });
      }, rep);
      break;

    case 'kitchen-frost-window':
      tex = makeNearestTexture(64, (ctx, s) => {
        // Soft winter twilight sky + snowy pines visible through frosted glass
        ctx.fillStyle = '#334e70';
        ctx.fillRect(0, 0, s, s);
        ctx.fillStyle = '#6c8aa8';
        ctx.fillRect(0, 26, s, 20);
        ctx.fillStyle = '#e5f0fa';
        ctx.fillRect(0, 44, s, 20);
        // Little pine silhouettes outside
        ctx.fillStyle = '#1f4238';
        ctx.fillRect(10, 26, 8, 18);
        ctx.fillRect(46, 22, 10, 22);
        // Frosted corners
        ctx.fillStyle = 'rgba(232,244,255,0.48)';
        ctx.fillRect(0, 0, s, 6);
        ctx.fillRect(0, s - 8, s, 8);
        ctx.fillRect(0, 0, 5, s);
        ctx.fillRect(s - 5, 0, 5, s);
        // Warm indoor reflection
        ctx.fillStyle = 'rgba(255,214,132,0.22)';
        ctx.fillRect(12, 12, 40, 28);
      }, rep);
      break;

    case 'kitchen-copper':
      tex = makeNearestTexture(32, (ctx, s) => {
        ctx.fillStyle = '#b9693b';
        ctx.fillRect(0, 0, s, s);
        ctx.fillStyle = '#db8c5a';
        ctx.fillRect(4, 0, 6, s);
        ctx.fillStyle = '#8b4724';
        ctx.fillRect(22, 0, 5, s);
      }, rep);
      break;

    case 'kitchen-ceramic-star':
      tex = makeNearestTexture(64, (ctx, s) => {
        ctx.fillStyle = '#f5ead6';
        ctx.fillRect(0, 0, s, s);
        // Small red ribbon band around the mug
        ctx.fillStyle = '#c42e2e';
        ctx.fillRect(0, 24, s, 10);
        // Tiny golden star pattern centered on the ribbon
        ctx.fillStyle = '#ffe06b';
        ctx.fillRect(30, 22, 4, 14);
        ctx.fillRect(25, 27, 14, 4);
        ctx.fillRect(27, 24, 10, 10);
        // Subtle speckled cream glaze rim
        ctx.fillStyle = '#9c362e';
        ctx.fillRect(0, 0, s, 4);
      }, rep);
      break;

    case 'kitchen-ceramic-plain':
      tex = makeNearestTexture(64, (ctx, s) => {
        ctx.fillStyle = '#d7b594';
        ctx.fillRect(0, 0, s, s);
        ctx.fillStyle = '#c49d79';
        ctx.fillRect(0, 38, s, 26);
        ctx.fillStyle = '#f0e2ce';
        ctx.fillRect(0, 0, s, 5);
        for (let i = 0; i < 36; i++) {
          ctx.fillStyle = 'rgba(110,72,46,0.18)';
          ctx.fillRect((i * 19) % s, (i * 11) % s, 2, 2);
        }
      }, rep);
      break;

    case 'kitchen-cocoa-jar':
      tex = makeNearestTexture(32, (ctx, s) => {
        ctx.fillStyle = '#5b3320';
        ctx.fillRect(0, 0, s, s);
        ctx.fillStyle = '#f4e6c8';
        ctx.fillRect(4, 9, 24, 14);
        ctx.fillStyle = '#4a2414';
        ctx.fillRect(8, 14, 16, 4);
      }, rep);
      break;

    case 'kitchen-herbs':
      tex = makeNearestTexture(32, (ctx, s) => {
        ctx.fillStyle = '#46643a';
        ctx.fillRect(0, 0, s, s);
        ctx.fillStyle = '#607a49';
        for (let x = 2; x < s; x += 6) ctx.fillRect(x, 4, 3, s - 6);
        ctx.fillStyle = '#a88456';
        ctx.fillRect(0, 4, s, 4);
      }, rep);
      break;

    case 'kitchen-bread':
      tex = makeNearestTexture(32, (ctx, s) => {
        ctx.fillStyle = '#c8873d';
        ctx.fillRect(0, 0, s, s);
        ctx.fillStyle = '#e5b26c';
        ctx.fillRect(4, 6, 24, 4);
        ctx.fillRect(4, 16, 24, 4);
        ctx.fillStyle = '#995c24';
        ctx.fillRect(0, 24, s, 8);
      }, rep);
      break;

    case 'kitchen-cloth':
      tex = makeNearestTexture(32, (ctx, s) => {
        ctx.fillStyle = '#f2e8d4';
        ctx.fillRect(0, 0, s, s);
        ctx.fillStyle = '#c94c42';
        for (let i = 0; i < s; i += 8) {
          ctx.fillRect(i, 0, 2, s);
          ctx.fillRect(0, i, s, 2);
        }
      }, rep);
      break;

    case 'kitchen-painting':
      tex = makeNearestTexture(32, (ctx, s) => {
        ctx.fillStyle = '#253c5c';
        ctx.fillRect(0, 0, s, 18);
        ctx.fillStyle = '#e6eff7';
        ctx.fillRect(0, 18, s, 14);
        ctx.fillStyle = '#1e5c3c';
        ctx.fillRect(10, 10, 12, 12);
        ctx.fillStyle = '#ffd666';
        ctx.fillRect(15, 7, 3, 3);
      }, rep);
      break;

    case 'kitchen-clock':
      tex = makeNearestTexture(32, (ctx, s) => {
        ctx.fillStyle = '#f7eed8';
        ctx.fillRect(0, 0, s, s);
        ctx.strokeStyle = '#3b2618';
        ctx.lineWidth = 2;
        ctx.strokeRect(2, 2, s - 4, s - 4);
        ctx.fillStyle = '#241914';
        ctx.fillRect(15, 6, 2, 10);
        ctx.fillRect(15, 15, 8, 2);
      }, rep);
      break;

    case 'kitchen-towel':
      tex = makeNearestTexture(32, (ctx, s) => {
        ctx.fillStyle = '#efe7d6';
        ctx.fillRect(0, 0, s, s);
        ctx.fillStyle = '#30694b';
        ctx.fillRect(0, 22, s, 4);
        ctx.fillStyle = '#be3535';
        ctx.fillRect(0, 27, s, 3);
      }, rep);
      break;

    case 'kitchen-note':
      tex = makeNearestTexture(32, (ctx, s) => {
        ctx.fillStyle = '#f5e7c4';
        ctx.fillRect(0, 0, s, s);
        ctx.fillStyle = '#9e845c';
        ctx.fillRect(4, 8, 24, 2);
        ctx.fillRect(4, 14, 20, 2);
        ctx.fillRect(4, 20, 16, 2);
      }, rep);
      break;

    case 'prop-soup':
      tex = makeNearestTexture(32, (ctx, s) => {
        ctx.fillStyle = '#c86f2c';
        ctx.fillRect(0, 0, s, s);
        ctx.fillStyle = '#e59a42';
        ctx.fillRect(5, 5, 10, 8);
        ctx.fillStyle = '#477a3c';
        ctx.fillRect(18, 12, 6, 4);
        ctx.fillRect(10, 20, 5, 4);
      }, rep);
      break;

    case 'prop-basket':
      tex = makeNearestTexture(32, (ctx, s) => {
        ctx.fillStyle = '#9e7242';
        ctx.fillRect(0, 0, s, s);
        ctx.fillStyle = '#7c552d';
        for (let y = 0; y < s; y += 6) ctx.fillRect(0, y, s, 2);
        for (let x = 0; x < s; x += 8) ctx.fillRect(x, 0, 2, s);
      }, rep);
      break;

    case 'prop-bundle':
      tex = makeNearestTexture(32, (ctx, s) => {
        ctx.fillStyle = '#b98f5c';
        ctx.fillRect(0, 0, s, s);
        ctx.fillStyle = '#8b663e';
        ctx.fillRect(0, 14, s, 4);
        ctx.fillStyle = '#d8b482';
        ctx.fillRect(14, 0, 4, s);
      }, rep);
      break;

    case 'prop-suitcase':
      tex = makeNearestTexture(32, (ctx, s) => {
        ctx.fillStyle = '#6b422a';
        ctx.fillRect(0, 0, s, s);
        ctx.fillStyle = '#4a2b19';
        ctx.fillRect(0, 0, s, 4);
        ctx.fillRect(0, s - 4, s, 4);
        ctx.fillStyle = '#d4aa58';
        ctx.fillRect(2, 2, 4, 4);
        ctx.fillRect(s - 6, 2, 4, 4);
        // Torn travel sticker
        ctx.fillStyle = '#d95345';
        ctx.fillRect(12, 10, 10, 8);
        ctx.fillStyle = '#f5edd6';
        ctx.fillRect(14, 12, 6, 3);
      }, rep);
      break;
  }

  cache.set(id, tex);
  return tex;
}

/** Pre-warms every texture in the kitchen manifest during the loading screen. */
export function preloadKitchenManifest() {
  for (const id of Object.keys(KITCHEN_ASSET_MANIFEST) as KitchenAssetId[]) {
    getKitchenTexture(id);
  }
}

