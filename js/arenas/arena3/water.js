// =============================================================================
// ARENAS/ARENA3/WATER.JS - WARSTWA 4: NATURALNA NOCNA RZEKA ARENY 3
// - Organiczny kształt koryta dopasowany do skarp (ZERO 90-stopniowego odciecia)
// - Plynny gradient glebi (#1B4B5A -> #040D12) + zatopione wraki mostu pod woda
// - Brak powtarzalnej siatki falek, brak kolek i brak surowego napisu debugowego
// - Nieregularne, cienkie refleksy ksiezyca wylacznie przy samej powierzchni
// ZERO ctx.shadowBlur, ZERO ctx.clip(), ZERO alokacji gradientow w petli draw().
// =============================================================================

import {
  animTime,
  WATER_RIPPLES
} from './state.js';

import { getArena3BackdropSprites } from './backdrop.js';

const BASIN_LEFT_X = 1580;
const BASIN_TOP_Y = 1292;
const BASIN_W = 1240;
const BASIN_H = 112;

const waterCache = {
  ready: false,
  riverBasinCanvas: null,
  surfaceMistStrip: null
};

// Deterministyczne, nieregularne refleksy swiatla ksiezyca wylacznie przy powierzchni
const SURFACE_GLINTS = [
  { x: 1658, dy: 2.2, len: 18, phase: 0.4, speed: 2.1 },
  { x: 1712, dy: 5.5, len: 11, phase: 1.9, speed: 2.8 },
  { x: 1796, dy: 3.1, len: 24, phase: 3.1, speed: 1.8 },
  { x: 1864, dy: 7.4, len: 14, phase: 0.8, speed: 2.5 },
  { x: 1938, dy: 2.8, len: 29, phase: 4.2, speed: 2.0 },
  { x: 2022, dy: 6.1, len: 16, phase: 2.3, speed: 2.9 },
  { x: 2110, dy: 2.4, len: 34, phase: 5.1, speed: 1.7 },
  { x: 2186, dy: 5.8, len: 21, phase: 1.1, speed: 2.4 },
  { x: 2258, dy: 3.0, len: 38, phase: 3.7, speed: 1.9 },
  { x: 2344, dy: 7.2, len: 15, phase: 0.2, speed: 2.6 },
  { x: 2426, dy: 2.6, len: 27, phase: 4.8, speed: 2.2 },
  { x: 2512, dy: 5.4, len: 19, phase: 2.6, speed: 2.7 },
  { x: 2594, dy: 3.3, len: 23, phase: 5.7, speed: 2.0 },
  { x: 2690, dy: 4.8, len: 14, phase: 1.5, speed: 2.3 },
  { x: 2746, dy: 2.5, len: 16, phase: 3.9, speed: 2.1 }
];

function createOffscreen(w, h) {
  if (typeof document === 'undefined') return null;
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.round(w));
  c.height = Math.max(1, Math.round(h));
  return c;
}

/**
 * Pre-bakuje ksztalt koryta rzeki dopasowany do obu nachylonych skarp,
 * plynny gradient glebi (#1B4B5A -> #040D12) oraz niskokontrastowe
 * zatopione fragmenty konstrukcji mostu na dnie rzeki.
 */
function buildRiverBasinCanvas() {
  const c = createOffscreen(BASIN_W, BASIN_H);
  if (!c) return null;
  const ctx = c.getContext('2d');
  if (!ctx) return c;

  const lx = (wx) => wx - BASIN_LEFT_X;
  const ly = (wy) => wy - BASIN_TOP_Y;

  ctx.save();

  // 1. Organiczny kontur koryta dokladnie wpasowany w nachylone skarpy brzegowe
  ctx.beginPath();
  ctx.moveTo(lx(1592), ly(1298));
  ctx.lineTo(lx(2808), ly(1298));
  ctx.lineTo(lx(2772), ly(1309));
  ctx.lineTo(lx(2714), ly(1324));
  ctx.lineTo(lx(2652), ly(1338));
  ctx.lineTo(lx(2644), ly(1404));
  ctx.lineTo(lx(1756), ly(1404));
  ctx.lineTo(lx(1748), ly(1338));
  ctx.lineTo(lx(1686), ly(1324));
  ctx.lineTo(lx(1628), ly(1309));
  ctx.closePath();

  // Plynny gradient od chlodnego ciemno-szmaragdowego lustra (#1B4B5A) do czarnej toni (#040D12)
  const g = ctx.createLinearGradient(0, ly(1298), 0, ly(1404));
  g.addColorStop(0.00, 'rgba(27, 75, 90, 0.84)');
  g.addColorStop(0.18, 'rgba(18, 56, 70, 0.91)');
  g.addColorStop(0.48, 'rgba(10, 32, 43, 0.96)');
  g.addColorStop(0.78, 'rgba(6, 19, 26, 0.98)');
  g.addColorStop(1.00, 'rgba(4, 13, 18, 1.00)');
  ctx.fillStyle = g;
  ctx.fill();

  // 2. Glebsze, niskokontrastowe zatopione fragmenty konstrukcji mostu (pre-baked pod woda)
  // Zatopiona skosna kratownica stalowa (lewa czesc koryta)
  ctx.save();
  ctx.globalAlpha = 0.24;
  ctx.strokeStyle = '#081820';
  ctx.lineWidth = 6.0;
  ctx.beginPath();
  ctx.moveTo(lx(1830), ly(1396));
  ctx.lineTo(lx(1975), ly(1336));
  ctx.moveTo(lx(1862), ly(1398));
  ctx.lineTo(lx(2005), ly(1344));
  ctx.stroke();

  ctx.lineWidth = 2.6;
  ctx.beginPath();
  ctx.moveTo(lx(1875), ly(1378)); ctx.lineTo(lx(1910), ly(1382));
  ctx.moveTo(lx(1916), ly(1360)); ctx.lineTo(lx(1952), ly(1366));
  ctx.moveTo(lx(1956), ly(1344)); ctx.lineTo(lx(1988), ly(1352));
  ctx.stroke();

  // Subtelna rozproszona krawedz swiatla na zatopionej belce
  ctx.strokeStyle = 'rgba(72, 138, 152, 0.22)';
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.moveTo(lx(1830), ly(1393));
  ctx.lineTo(lx(1975), ly(1334));
  ctx.stroke();

  // Zatopiony zlamany dzwigar i kamienne bloki na srodku i po prawej
  ctx.fillStyle = '#07141b';
  ctx.beginPath();
  ctx.moveTo(lx(2110), ly(1388));
  ctx.lineTo(lx(2245), ly(1358));
  ctx.lineTo(lx(2252), ly(1372));
  ctx.lineTo(lx(2118), ly(1400));
  ctx.closePath();
  ctx.fill();

  ctx.strokeStyle = '#091b24';
  ctx.lineWidth = 4.5;
  ctx.beginPath();
  ctx.moveTo(lx(2380), ly(1396));
  ctx.lineTo(lx(2535), ly(1346));
  ctx.moveTo(lx(2420), ly(1398));
  ctx.lineTo(lx(2560), ly(1358));
  ctx.stroke();

  // Zatopione glazy i bloki na dnie kanalu
  ctx.fillStyle = '#040f15';
  const sunkenRocks = [
    { x: 1790, y: 1382, rx: 42, ry: 18 },
    { x: 2050, y: 1392, rx: 36, ry: 14 },
    { x: 2310, y: 1390, rx: 46, ry: 16 },
    { x: 2595, y: 1382, rx: 44, ry: 19 }
  ];
  ctx.beginPath();
  for (let i = 0; i < sunkenRocks.length; i++) {
    const r = sunkenRocks[i];
    ctx.moveTo(lx(r.x) + r.rx, ly(r.y));
    ctx.ellipse(lx(r.x), ly(r.y), r.rx, r.ry, 0, 0, Math.PI * 2);
  }
  ctx.fill();
  ctx.restore();

  // 3. Miekki cien przy obu skarpach pod woda (glebia 2.5D przy brzegach)
  const leftShadow = ctx.createLinearGradient(lx(1600), 0, lx(1790), 0);
  leftShadow.addColorStop(0.0, 'rgba(3, 10, 14, 0.72)');
  leftShadow.addColorStop(1.0, 'rgba(3, 10, 14, 0.00)');
  ctx.fillStyle = leftShadow;
  ctx.fillRect(lx(1600), ly(1298), 190, 106);

  const rightShadow = ctx.createLinearGradient(lx(2800), 0, lx(2610), 0);
  rightShadow.addColorStop(0.0, 'rgba(3, 10, 14, 0.72)');
  rightShadow.addColorStop(1.0, 'rgba(3, 10, 14, 0.00)');
  ctx.fillStyle = rightShadow;
  ctx.fillRect(lx(2610), ly(1298), 190, 106);

  ctx.restore();
  return c;
}

function initWaterCaches() {
  if (waterCache.ready || typeof document === 'undefined') return;

  waterCache.riverBasinCanvas = buildRiverBasinCanvas();

  const mist = createOffscreen(1, 68);
  if (mist) {
    const mctx = mist.getContext('2d');
    if (mctx) {
      const mg = mctx.createLinearGradient(0, 0, 0, 68);
      mg.addColorStop(0.00, 'rgba(84, 162, 178, 0.00)');
      mg.addColorStop(0.55, 'rgba(64, 142, 158, 0.06)');
      mg.addColorStop(1.00, 'rgba(104, 186, 202, 0.14)');
      mctx.fillStyle = mg;
      mctx.fillRect(0, 0, 1, 68);
    }
    waterCache.surfaceMistStrip = mist;
  }

  waterCache.ready = true;
}

export function resetWaterRenderCache() {
  waterCache.ready = false;
  waterCache.riverBasinCanvas = null;
  waterCache.surfaceMistStrip = null;
}

function getWaveY(wx, t) {
  return 1300 + Math.sin(wx * 0.020 + t * 2.3) * 3.4 + Math.cos(wx * 0.009 - t * 1.5) * 2.0;
}

export function drawRiverWaterZone(ctx, camL, camR) {
  if (camL >= 2850 || camR <= 1550) return;

  initWaterCaches();

  const x0 = Math.max(1596, Math.floor((camL - 40) / 36) * 36);
  const x1 = Math.min(2804, Math.ceil((camR + 40) / 36) * 36);
  const spanW = x1 - x0;
  if (spanW <= 0) return;

  ctx.save();

  // 1. Subtelna wilgotna mgielka unoszaca sie nad powierzchnia rzeki
  if (waterCache.surfaceMistStrip) {
    ctx.drawImage(waterCache.surfaceMistStrip, x0, 1236, spanW, 68);
  }

  // 2. Tylna, ciemniejsza fala przy lustrze wody
  ctx.fillStyle = 'rgba(16, 52, 66, 0.72)';
  ctx.beginPath();
  ctx.moveTo(x0, 1310);
  for (let wx = x0; wx <= x1; wx += 36) {
    const backY = 1297 + Math.sin(wx * 0.016 - animTime * 1.7 + 1.1) * 2.6;
    ctx.lineTo(wx, backY);
  }
  ctx.lineTo(x1, 1310);
  ctx.closePath();
  ctx.fill();

  // 3. Organiczne, pre-baked koryto rzeki (#1B4B5A -> #040D12 + zatopione wraki, ZERO 90-deg ciecia!)
  if (waterCache.riverBasinCanvas) {
    ctx.drawImage(waterCache.riverBasinCanvas, BASIN_LEFT_X, BASIN_TOP_Y);
  } else {
    ctx.fillStyle = 'rgba(18, 56, 70, 0.90)';
    ctx.fillRect(x0, 1298, spanW, 102);
  }

  // 4. Waska polprzezroczysta fala powierzchniowa (tylko gorny pas 1298..1314)
  ctx.fillStyle = 'rgba(34, 104, 124, 0.36)';
  ctx.beginPath();
  ctx.moveTo(x0, 1314);
  for (let wx = x0; wx <= x1; wx += 28) {
    ctx.lineTo(wx, getWaveY(wx, animTime));
  }
  ctx.lineTo(x1, 1314);
  ctx.closePath();
  ctx.fill();

  // 5. Cienki, chlodny ksiezycowy grzbiet tafli (1 batch stroke)
  ctx.strokeStyle = 'rgba(164, 224, 236, 0.62)';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  for (let wx = x0; wx <= x1; wx += 28) {
    const wy = getWaveY(wx, animTime);
    if (wx === x0) ctx.moveTo(wx, wy);
    else ctx.lineTo(wx, wy);
  }
  ctx.stroke();

  // 6. Nieregularne, cienkie refleksy swiatla ksiezyca wylacznie przy samej powierzchni
  ctx.strokeStyle = 'rgba(196, 238, 248, 0.36)';
  ctx.lineWidth = 1.2;
  ctx.lineCap = 'round';
  ctx.beginPath();
  for (let i = 0; i < SURFACE_GLINTS.length; i++) {
    const gl = SURFACE_GLINTS[i];
    const gx = gl.x + Math.sin(animTime * gl.speed * 0.4 + gl.phase) * 10;
    if (gx + gl.len < x0 || gx - gl.len > x1) continue;
    const gy = getWaveY(gx, animTime) + gl.dy;
    const curLen = gl.len * (0.72 + 0.28 * Math.sin(animTime * gl.speed + gl.phase));
    ctx.moveTo(gx - curLen * 0.5, gy);
    ctx.lineTo(gx + curLen * 0.5, gy);
  }
  ctx.stroke();

  // 7. Delikatne kregi nurtu wokol obu kesonow pylonow mostu (X=1755, X=2645)
  ctx.strokeStyle = 'rgba(162, 224, 236, 0.34)';
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  const pylonXs = [1755, 2645];
  for (let pi = 0; pi < pylonXs.length; pi++) {
    const px = pylonXs[pi];
    if (px + 70 < x0 || px - 70 > x1) continue;
    const pPhase1 = (animTime * 0.48 + pi * 0.5) % 1;
    const pPhase2 = (animTime * 0.48 + pi * 0.5 + 0.5) % 1;
    const r1 = 34 + pPhase1 * 28;
    const r2 = 34 + pPhase2 * 28;
    ctx.moveTo(px + r1, 1303);
    ctx.ellipse(px, 1303, r1, 3.8 + pPhase1 * 2.0, 0, 0, Math.PI * 2);
    ctx.moveTo(px + r2, 1304);
    ctx.ellipse(px, 1304, r2, 3.8 + pPhase2 * 2.0, 0, 0, Math.PI * 2);
  }
  ctx.stroke();

  // 8. Subtelne mikro-zmarszczki nurtu blisko powierzchni (bez kolek na glebi)
  ctx.strokeStyle = 'rgba(166, 224, 236, 0.16)';
  ctx.lineWidth = 1.0;
  ctx.beginPath();
  for (let i = 0; i < WATER_RIPPLES.length; i++) {
    const rip = WATER_RIPPLES[i];
    if (rip.x < x0 - 10 || rip.x > x1 + 10) continue;
    const ry = 1304 + (rip.y - 1300) * 0.22 + Math.sin(animTime * 1.6 + rip.phase) * 1.5;
    const rw = rip.r * 1.6;
    ctx.moveTo(rip.x - rw, ry);
    ctx.lineTo(rip.x + rw, ry);
  }
  ctx.stroke();

  // 9. Niska dryfujaca mgla dzungli nad powierzchnia rzeki (pre-baked mistPuffSprite)
  const sprites = getArena3BackdropSprites();
  if (sprites.mistPuffSprite) {
    ctx.save();
    for (let m = 0; m < 3; m++) {
      const mx = 1760 + m * 420 + Math.sin(animTime * 0.22 + m * 2.1) * 75;
      if (mx + 220 < x0 || mx - 220 > x1) continue;
      ctx.globalAlpha = 0.22 + 0.06 * Math.sin(animTime * 0.55 + m);
      ctx.drawImage(sprites.mistPuffSprite, mx - 190, 1250, 380, 74);
    }
    ctx.restore();
  }

  ctx.restore();
}
