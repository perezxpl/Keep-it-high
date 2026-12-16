// =========================================================================
// ARENAS/ARENA2/PIPEWEATHERING.JS - DETERMINISTYCZNA PATYNA I ZROZNICOWANIE RUR
// 4 pre-renderowane, ziarniste stemple offscreen (generowane RAZ przy starcie):
//   0: nieregularna plama wilgotnego grynszpanu/mchu na gorna krawedz rury
//   1: pionowy ciemno-zielonkawy zaciek wilgoci pod spawem/kolnierzem
//   2: matowa plama ciemnej korozji/sadzy
//   3: delikatna zielonkawa smuga osadu przy dolnym rancie
// ZERO alokacji w petli 60 FPS, ZERO clip/filter/shadowBlur/gradientow/gCO,
// wylacznie 9-argumentowe ctx.drawImage z globalAlpha.
// =========================================================================

const STAMP_SPECS = [
  { kind: 'verdigris_top', w: 96, h: 48, r0: 72, g0: 112, b0: 92, r1: 96, g1: 142, b1: 114, seed: 3109 },
  { kind: 'damp_streak',   w: 64, h: 64, r0: 36, g0: 56,  b0: 48, r1: 54, g1: 78,  b1: 66,  seed: 5273 },
  { kind: 'soot_patch',    w: 64, h: 64, r0: 34, g0: 28,  b0: 24, r1: 58, g1: 44,  b1: 34,  seed: 7411 },
  { kind: 'bottom_silt',   w: 96, h: 48, r0: 58, g0: 88,  b0: 74, r1: 78, g1: 114, b1: 96,  seed: 9157 }
];

let _cachedStamps = null;
let _initAttempted = false;

function hashInt2D(ix, iy, seed) {
  let h = (Math.imul(ix, 374761393) + Math.imul(iy, 668265263) + Math.imul(seed, 1442695041)) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

function noise2D(x, y, seed) {
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  const fx = x - ix;
  const fy = y - iy;
  const u = fx * fx * (3 - 2 * fx);
  const v = fy * fy * (3 - 2 * fy);
  const a = hashInt2D(ix, iy, seed);
  const b = hashInt2D(ix + 1, iy, seed);
  const c = hashInt2D(ix, iy + 1, seed);
  const d = hashInt2D(ix + 1, iy + 1, seed);
  return (a + (b - a) * u) + ((c + (d - c) * u) - (a + (b - a) * u)) * v;
}

function fbm(x, y, seed) {
  let sum = 0;
  let amp = 0.54;
  let freq = 1.0;
  for (let o = 0; o < 3; o++) {
    sum += amp * noise2D(x * freq, y * freq, seed + o * 131);
    freq *= 2.1;
    amp *= 0.48;
  }
  return sum;
}

function buildWeatheringStamp(spec) {
  if (typeof document === 'undefined' || typeof document.createElement !== 'function') return null;
  const canvas = document.createElement('canvas');
  canvas.width = spec.w;
  canvas.height = spec.h;
  const ctx = canvas.getContext && canvas.getContext('2d');
  if (!ctx || typeof ctx.createImageData !== 'function' || typeof ctx.putImageData !== 'function') return null;

  const imgData = ctx.createImageData(spec.w, spec.h);
  const data = imgData.data;
  const invW = 1 / spec.w;
  const invH = 1 / spec.h;

  for (let y = 0; y < spec.h; y++) {
    const ny = (y + 0.5) * invH;
    const ey = Math.min(ny, 1 - ny) * 5.2;
    const maskY = ey >= 1 ? 1 : (ey * ey * (3 - 2 * ey));

    for (let x = 0; x < spec.w; x++) {
      const nx = (x + 0.5) * invW;
      const ex = Math.min(nx, 1 - nx) * 5.2;
      const maskX = ex >= 1 ? 1 : (ex * ex * (3 - 2 * ex));

      let shape = 0;
      let grain = 0;

      if (spec.kind === 'verdigris_top') {
        const dx = (nx - 0.5) * 2.15;
        const dy = (ny - 0.36) * 2.15;
        const base = Math.max(0, 1 - (dx * dx + dy * dy));
        const n = fbm(nx * 6.5, ny * 5.2, spec.seed);
        const fine = noise2D(nx * 22.0, ny * 18.0, spec.seed + 577);
        shape = Math.max(0, base * (0.45 + 0.95 * n) - 0.16);
        grain = 0.72 + 0.28 * fine;
      } else if (spec.kind === 'damp_streak') {
        // Pionowy zaciek wilgoci pod spawem: gestszy u gory, rozplywajacy sie w dol
        const dx = (nx - 0.5) * 2.6;
        const horiz = Math.max(0, 1 - dx * dx);
        const drip = (1.0 - ny * 0.78) * Math.min(1, ny * 4.5);
        const n = fbm(nx * 9.5, ny * 3.0, spec.seed);
        const fine = noise2D(nx * 19.0, ny * 9.0, spec.seed + 419);
        shape = Math.max(0, horiz * drip * (0.35 + 1.05 * n) - 0.12);
        grain = 0.75 + 0.25 * fine;
      } else if (spec.kind === 'soot_patch') {
        const dx = (nx - 0.5) * 2.25;
        const dy = (ny - 0.5) * 2.25;
        const base = Math.max(0, 1 - (dx * dx + dy * dy));
        const n = fbm(nx * 5.8, ny * 5.8, spec.seed);
        const fine = noise2D(nx * 20.0, ny * 20.0, spec.seed + 613);
        shape = Math.max(0, base * (0.38 + 0.98 * n) - 0.18);
        grain = 0.68 + 0.32 * fine;
      } else {
        // bottom_silt: smuga osadu wzdluz dolnego rantu
        const dx = (nx - 0.5) * 2.05;
        const dy = (ny - 0.64) * 2.35;
        const base = Math.max(0, 1 - (dx * dx + dy * dy));
        const n = fbm(nx * 7.2, ny * 4.2, spec.seed);
        const fine = noise2D(nx * 21.0, ny * 14.0, spec.seed + 733);
        shape = Math.max(0, base * (0.42 + 0.95 * n) - 0.15);
        grain = 0.74 + 0.26 * fine;
      }

      const alpha = Math.min(1.0, shape * 1.45 * maskX * maskY);
      if (alpha <= 0.008) continue;

      const mix = Math.min(1.0, Math.max(0.0, (grain - 0.65) * 2.8));
      const idx = (y * spec.w + x) << 2;
      data[idx] = Math.round(spec.r0 + (spec.r1 - spec.r0) * mix);
      data[idx + 1] = Math.round(spec.g0 + (spec.g1 - spec.g0) * mix);
      data[idx + 2] = Math.round(spec.b0 + (spec.b1 - spec.b0) * mix);
      data[idx + 3] = Math.round(alpha * 255);
    }
  }

  ctx.putImageData(imgData, 0, 0);
  return canvas;
}

export function getArena2WeatheringStamps() {
  if (_cachedStamps) return _cachedStamps;
  if (_initAttempted) return null;
  _initAttempted = true;

  const list = [];
  for (let i = 0; i < STAMP_SPECS.length; i++) {
    const c = buildWeatheringStamp(STAMP_SPECS[i]);
    if (c) list.push(c);
  }
  _cachedStamps = list.length > 0 ? list : null;
  return _cachedStamps;
}

export function setArena2WeatheringStampsForTest(stampsOrNull) {
  if (stampsOrNull === null) {
    _cachedStamps = null;
    _initAttempted = false;
    return;
  }
  _cachedStamps = Array.isArray(stampsOrNull) ? stampsOrNull : null;
  _initAttempted = true;
}

function hashPropId(id) {
  if (typeof id !== 'string' || id.length === 0) return 0x9e3779b9;
  let h = 2166136261 >>> 0;
  for (let i = 0; i < id.length; i++) {
    h ^= id.charCodeAt(i);
    h = Math.imul(h, 16777619) >>> 0;
  }
  return h >>> 0;
}

function nextHash(h) {
  let x = (h + 0x6d2b79f5) | 0;
  x = Math.imul(x ^ (x >>> 15), 1 | x);
  x = (x + Math.imul(x ^ (x >>> 7), 61 | x)) ^ x;
  return (x ^ (x >>> 14)) >>> 0;
}

export function resolveDeterministicPipeFlipX(prop) {
  if (!prop) return false;
  const baseFlip = !!prop.flipX;
  if (prop.sprite !== 'cu_pipe' && prop.sprite !== 'st_pipe') {
    return baseFlip;
  }
  const h = hashPropId(prop.id);
  return ((h & 1) === 1) ? !baseFlip : baseFlip;
}

export function drawPipeWeatheringForProp(ctx, prop) {
  if (!ctx || !prop) return;
  const sp = prop.sprite;
  const isStraight = (sp === 'cu_pipe' || sp === 'st_pipe');
  const isElbow = (sp === 'cu_elbow' || sp === 'st_elbow');
  if (!isStraight && !isElbow) return;

  const w = prop.w;
  const h = prop.h;
  if (!Number.isFinite(w) || !Number.isFinite(h) || w < 44 || h < 44) return;

  const stamps = getArena2WeatheringStamps();
  if (!stamps || stamps.length === 0) return;

  let rng = hashPropId(prop.id);
  const roll = (rng & 0xff) / 255;

  // ~62% prostych odcinkow i ~48% kolanek dostaje stemple patyny/zaciekow
  if (isStraight && roll > 0.62) return;
  if (isElbow && roll > 0.48) return;

  const prevAlpha = ctx.globalAlpha;
  const stampCount = stamps.length;

  if (isElbow) {
    // 1 delikatny stempel scisle w centralnej, pelnej strefie kolanka (0 wystawania)
    rng = nextHash(rng);
    const sIdx = (rng % 2 === 0) ? 0 : 2;
    const st = stamps[sIdx % stampCount];
    if (st && st.width && st.height) {
      rng = nextHash(rng);
      const dw = w * 0.28;
      const dh = h * 0.28;
      const dx = prop.x + w * 0.36;
      const dy = prop.y + h * 0.36;
      ctx.globalAlpha = 0.16 + ((rng & 0xff) / 255) * 0.10;
      ctx.drawImage(st, 0, 0, st.width, st.height, dx, dy, dw, dh);
    }
    ctx.globalAlpha = prevAlpha;
    return;
  }

  // Proste odcinki rur (cu_pipe / st_pipe): 1 lub 2 stemple wewnatrz bezpiecznego obrysu
  const isHoriz = w >= h;
  const longSide = isHoriz ? w : h;
  const shortSide = isHoriz ? h : w;
  const count = (longSide >= 220 && ((rng >>> 8) & 1) === 1) ? 2 : 1;

  for (let k = 0; k < count; k++) {
    rng = nextHash(rng);
    const sIdx = rng % stampCount;
    const st = stamps[sIdx];
    if (!st || !st.width || !st.height) continue;

    rng = nextHash(rng);
    const tPos = count === 1
      ? (0.20 + ((rng & 0xff) / 255) * 0.60)
      : (k === 0 ? (0.16 + ((rng & 0xff) / 255) * 0.26) : (0.58 + ((rng & 0xff) / 255) * 0.26));

    rng = nextHash(rng);
    const alpha = 0.16 + ((rng & 0xff) / 255) * 0.12;

    let dx;
    let dy;
    let dw;
    let dh;

    if (isHoriz) {
      const maxW = Math.min(w * 0.34, shortSide * 1.45);
      dw = Math.max(24, maxW);
      dh = shortSide * (sIdx === 1 ? 0.68 : 0.44);
      dx = prop.x + w * tPos - dw * 0.5;
      // Scisle wewnatrz obrysu rury z marginesem 10% od koncowek
      const minX = prop.x + w * 0.10;
      const maxX = prop.x + w * 0.90 - dw;
      if (dx < minX) dx = minX;
      if (dx > maxX) dx = maxX;
      if (maxX < minX) continue;

      if (sIdx === 0) {
        dy = prop.y + h * 0.08;
      } else if (sIdx === 3) {
        dy = prop.y + h * 0.92 - dh;
      } else {
        dy = prop.y + (h - dh) * 0.46;
      }
    } else {
      const maxH = Math.min(h * 0.34, shortSide * 1.45);
      dh = Math.max(24, maxH);
      dw = shortSide * 0.68;
      dy = prop.y + h * tPos - dh * 0.5;
      const minY = prop.y + h * 0.10;
      const maxY = prop.y + h * 0.90 - dh;
      if (dy < minY) dy = minY;
      if (dy > maxY) dy = maxY;
      if (maxY < minY) continue;
      dx = prop.x + (w - dw) * 0.5;
    }

    ctx.globalAlpha = alpha;
    ctx.drawImage(st, 0, 0, st.width, st.height, dx, dy, dw, dh);
  }

  ctx.globalAlpha = prevAlpha;
}
