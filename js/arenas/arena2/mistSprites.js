// =========================================================================
// ARENAS/ARENA2/MISTSPRITES.JS - PRE-RENDEROWANE KLEBY MGLY (OFFSCREEN CANVAS)
// Generowane RAZ przy inicjalizacji za pomoca wielooktawowego szumu (ImageData).
// ZERO gradientow/clip/filter w petli 60 FPS; rysowanie 9-arg ctx.drawImage.
// Paleta dopasowana do assets/arena2_bg.webp (#719675..#8cbb91).
// =========================================================================

const MIST_VARIANTS = [
  { w: 128, h: 72, r: 126, g: 176, b: 134, coreR: 148, coreG: 198, coreB: 150, seed: 1031 },
  { w: 112, h: 68, r: 106, g: 156, b: 124, coreR: 130, coreG: 180, coreB: 142, seed: 2749 },
  { w: 96,  h: 64, r: 116, g: 164, b: 132, coreR: 138, coreG: 186, coreB: 148, seed: 4919 }
];

let _cachedSprites = null;
let _initAttempted = false;

function hash2D(ix, iy, seed) {
  let h = (Math.imul(ix, 374761393) + Math.imul(iy, 668265263) + Math.imul(seed, 1442695041)) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

function valueNoise2D(x, y, seed) {
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  const fx = x - ix;
  const fy = y - iy;
  const u = fx * fx * (3 - 2 * fx);
  const v = fy * fy * (3 - 2 * fy);
  const a = hash2D(ix, iy, seed);
  const b = hash2D(ix + 1, iy, seed);
  const c = hash2D(ix, iy + 1, seed);
  const d = hash2D(ix + 1, iy + 1, seed);
  return (a + (b - a) * u) + ((c + (d - c) * u) - (a + (b - a) * u)) * v;
}

function fbmNoise(x, y, seed) {
  let val = 0;
  let amp = 0.55;
  let freq = 1.0;
  for (let o = 0; o < 3; o++) {
    val += amp * valueNoise2D(x * freq, y * freq, seed + o * 97);
    freq *= 2.05;
    amp *= 0.48;
  }
  return val;
}

function buildMistCanvas(spec) {
  if (typeof document === 'undefined' || typeof document.createElement !== 'function') return null;
  const canvas = document.createElement('canvas');
  canvas.width = spec.w;
  canvas.height = spec.h;
  const ctx = canvas.getContext && canvas.getContext('2d');
  if (!ctx || typeof ctx.createImageData !== 'function' || typeof ctx.putImageData !== 'function') return null;

  const imgData = ctx.createImageData(spec.w, spec.h);
  const data = imgData.data;

  // 3 przesuniete, miekkie jadra klebu dla organicznej, nieregularnej sylwetki
  const lobes = [
    { cx: 0.50, cy: 0.54, rx: 0.42, ry: 0.36, weight: 0.92 },
    { cx: 0.32, cy: 0.58, rx: 0.30, ry: 0.28, weight: 0.68 },
    { cx: 0.69, cy: 0.50, rx: 0.31, ry: 0.30, weight: 0.72 }
  ];

  const invW = 1 / spec.w;
  const invH = 1 / spec.h;

  for (let y = 0; y < spec.h; y++) {
    const ny = (y + 0.5) * invH;
    // Wygaszenie przy krawedziach bitmapy (zero twardych ramek)
    const edgeY = Math.min(ny, 1 - ny) * 5.0;
    const maskY = edgeY >= 1 ? 1 : (edgeY * edgeY * (3 - 2 * edgeY));

    for (let x = 0; x < spec.w; x++) {
      const nx = (x + 0.5) * invW;
      const edgeX = Math.min(nx, 1 - nx) * 5.0;
      const maskX = edgeX >= 1 ? 1 : (edgeX * edgeX * (3 - 2 * edgeX));

      let density = 0;
      for (let l = 0; l < lobes.length; l++) {
        const lb = lobes[l];
        const dx = (nx - lb.cx) / lb.rx;
        const dy = (ny - lb.cy) / lb.ry;
        const d2 = dx * dx + dy * dy;
        if (d2 < 1.0) {
          const falloff = (1.0 - d2);
          density += falloff * falloff * lb.weight;
        }
      }

      if (density <= 0.002) continue;

      const n = fbmNoise(nx * 5.2, ny * 4.4, spec.seed);
      const wisp = 0.52 + 0.78 * n;
      const alpha = Math.min(1.0, density * wisp * maskX * maskY);
      if (alpha <= 0.004) continue;

      const coreMix = Math.min(1.0, alpha * 0.85);
      const idx = (y * spec.w + x) << 2;
      data[idx] = Math.round(spec.r + (spec.coreR - spec.r) * coreMix);
      data[idx + 1] = Math.round(spec.g + (spec.coreG - spec.g) * coreMix);
      data[idx + 2] = Math.round(spec.b + (spec.coreB - spec.b) * coreMix);
      data[idx + 3] = Math.round(alpha * 255);
    }
  }

  ctx.putImageData(imgData, 0, 0);
  return canvas;
}

export function getArena2MistSprites() {
  if (_cachedSprites) return _cachedSprites;
  if (_initAttempted) return null;
  _initAttempted = true;

  const built = [];
  for (let i = 0; i < MIST_VARIANTS.length; i++) {
    const c = buildMistCanvas(MIST_VARIANTS[i]);
    if (c) built.push(c);
  }
  _cachedSprites = built.length > 0 ? built : null;
  return _cachedSprites;
}

export function setArena2MistSpritesForTest(spritesOrNull) {
  if (spritesOrNull === null) {
    _cachedSprites = null;
    _initAttempted = false;
    return;
  }
  _cachedSprites = Array.isArray(spritesOrNull) ? spritesOrNull : null;
  _initAttempted = true;
}
