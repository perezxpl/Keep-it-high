// =========================================================================
// ARENAS/ARENA1/BACKGROUND.JS - TLO 2.5D W PARALAKSIE, IGLICE I WODOSPAD
// 100% proceduralny Canvas 2D + cache warstw paralaksy + prog wodospadu w skale
// ZERO ctx.shadowBlur, ZERO ctx.filter, ZERO EMOJIS
// =========================================================================

import {
  ARENA_1_CONFIG,
  ARENA_1_WATERFALL
} from './layout.js';

// Punkt rozszerzenia dla przyszlego statku VTOL 2.5D (Etap 3) - rysowany ZA gorami, NA tle
export function drawArena1BackAirspace(ctx, camera, animTime) {}

const PARALLAX_TILE_W = 2400;
const PARALLAX_TILE_H = 1900;

const LAYER_SPECS = [
  {
    key: 'far',
    seed: 1041,
    parallaxX: 0.07,
    parallaxY: 0.05,
    baseY: 420,
    topColor: '#134e4a',
    botColor: '#0b2c32',
    mossColor: '#115e59',
    rimColor: 'rgba(125, 211, 252, 0.16)',
    waterfallAlpha: 0.24,
    spires: [
      { x: 140, y: 120, w: 280, h: 980, waterfall: true },
      { x: 560, y: 310, w: 210, h: 760, waterfall: false },
      { x: 930, y: 80, w: 340, h: 1080, waterfall: false },
      { x: 1450, y: 240, w: 260, h: 860, waterfall: true },
      { x: 1920, y: 150, w: 310, h: 960, waterfall: false }
    ]
  },
  {
    key: 'mid',
    seed: 2089,
    parallaxX: 0.15,
    parallaxY: 0.10,
    baseY: 620,
    topColor: '#17494b',
    botColor: '#0b222a',
    mossColor: '#156f54',
    rimColor: 'rgba(134, 239, 172, 0.18)',
    waterfallAlpha: 0.34,
    spires: [
      { x: 80, y: 260, w: 230, h: 740, waterfall: false },
      { x: 460, y: 140, w: 310, h: 880, waterfall: true },
      { x: 960, y: 350, w: 250, h: 710, waterfall: false },
      { x: 1380, y: 160, w: 330, h: 890, waterfall: false },
      { x: 1860, y: 290, w: 270, h: 780, waterfall: true }
    ]
  },
  {
    key: 'near',
    seed: 3167,
    parallaxX: 0.25,
    parallaxY: 0.15,
    baseY: 790,
    topColor: '#1b4046',
    botColor: '#0a1922',
    mossColor: '#15803d',
    rimColor: 'rgba(134, 239, 172, 0.22)',
    waterfallAlpha: 0.42,
    spires: [
      { x: 220, y: 290, w: 210, h: 660, waterfall: false },
      { x: 680, y: 210, w: 260, h: 720, waterfall: false },
      { x: 1180, y: 340, w: 220, h: 620, waterfall: true },
      { x: 1680, y: 190, w: 290, h: 740, waterfall: false },
      { x: 2110, y: 310, w: 195, h: 600, waterfall: false }
    ]
  }
];

const _parallaxCanvases = new Map();

function createBgRng(seed) {
  let s = (seed >>> 0) || 1;
  return () => {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function drawOrganicSpire(ctx, spec, sp, rng) {
  const x = sp.x;
  const y = sp.y;
  const w = sp.w;
  const h = sp.h;

  // Organiczny wielokat lewitujacej iglicy (nierowny szczyt -> zwezajace sie sciany -> poszarpany czubek)
  const pts = [
    { x: x + w * 0.04, y: y + h * 0.04 },
    { x: x + w * 0.26, y: y },
    { x: x + w * 0.54, y: y + h * 0.03 },
    { x: x + w * 0.78, y: y - h * 0.01 },
    { x: x + w * 0.97, y: y + h * 0.05 },
    { x: x + w * 0.92, y: y + h * 0.34 },
    { x: x + w * 0.78, y: y + h * 0.68 },
    { x: x + w * 0.56, y: y + h },
    { x: x + w * 0.42, y: y + h * 0.82 },
    { x: x + w * 0.25, y: y + h * 0.92 },
    { x: x + w * 0.11, y: y + h * 0.58 },
    { x: x + w * 0.02, y: y + h * 0.28 }
  ];

  const grad = ctx.createLinearGradient(x, y, x, y + h);
  grad.addColorStop(0.0, spec.topColor);
  grad.addColorStop(1.0, spec.botColor);

  ctx.save();
  ctx.beginPath();
  ctx.moveTo(pts[0].x, pts[0].y);
  for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i].x, pts[i].y);
  ctx.closePath();
  ctx.fillStyle = grad;
  ctx.fill();

  // Wewnetrzny swiatlocien pionowych faset skalnych iglicy
  ctx.save();
  ctx.clip();
  ctx.fillStyle = 'rgba(6, 15, 22, 0.28)';
  ctx.beginPath();
  ctx.moveTo(x + w * 0.52, y);
  ctx.lineTo(x + w, y);
  ctx.lineTo(x + w * 0.82, y + h);
  ctx.lineTo(x + w * 0.48, y + h);
  ctx.closePath();
  ctx.fill();
  ctx.restore();

  // Omszala korona iglicy
  ctx.strokeStyle = spec.mossColor;
  ctx.lineWidth = 7;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.beginPath();
  for (let i = 0; i <= 4; i++) {
    if (i === 0) ctx.moveTo(pts[i].x, pts[i].y + 2);
    else ctx.lineTo(pts[i].x, pts[i].y + 2);
  }
  ctx.stroke();

  ctx.strokeStyle = spec.rimColor;
  ctx.lineWidth = 2;
  ctx.stroke();

  // Cienkie wiszace korzenie pod iglica
  ctx.strokeStyle = 'rgba(20, 35, 32, 0.65)';
  ctx.lineWidth = 2.2;
  for (let r = 0; r < 3; r++) {
    const rx = x + w * (0.28 + r * 0.22);
    const ry = y + h * (0.76 + (r % 2) * 0.08);
    const rLen = 70 + rng() * 90;
    const sway = (rng() - 0.5) * 28;
    ctx.beginPath();
    ctx.moveTo(rx, ry);
    ctx.quadraticCurveTo(rx + sway * 0.5, ry + rLen * 0.5, rx + sway, ry + rLen);
    ctx.stroke();
  }

  // Daleki wodospad rozplywajacy sie we mgle kanionu
  if (sp.waterfall) {
    const wx = x + w * 0.56;
    const wy = y + h * 0.06;
    const wLen = h * 0.85;
    const wfGrad = ctx.createLinearGradient(0, wy, 0, wy + wLen);
    wfGrad.addColorStop(0.0, `rgba(224, 242, 254, ${spec.waterfallAlpha})`);
    wfGrad.addColorStop(0.55, `rgba(125, 211, 252, ${spec.waterfallAlpha * 0.7})`);
    wfGrad.addColorStop(1.0, 'rgba(94, 234, 212, 0)');
    ctx.fillStyle = wfGrad;
    ctx.fillRect(wx - 7, wy, 14, wLen);
  }
  ctx.restore();
}

function getParallaxLayerCanvas(spec) {
  if (_parallaxCanvases.has(spec.key)) return _parallaxCanvases.get(spec.key);
  if (typeof document === 'undefined') return null;

  const off = document.createElement('canvas');
  off.width = PARALLAX_TILE_W;
  off.height = PARALLAX_TILE_H;
  const octx = off.getContext('2d');
  if (!octx) return null;

  const rng = createBgRng(spec.seed);
  for (let i = 0; i < spec.spires.length; i++) {
    drawOrganicSpire(octx, spec, spec.spires[i], rng);
  }
  _parallaxCanvases.set(spec.key, off);
  return off;
}

function drawSkyCloudsAndSun(ctx, W, H, camX, camY, viewH, animTime) {
  const worldTopY = camY;
  const worldBotY = camY + viewH;
  const spanY = Math.max(1, worldBotY - worldTopY);
  const skyStartY = ((0 - worldTopY) / spanY) * H;
  const skyEndY = ((4000 - worldTopY) / spanY) * H;

  const skyGrad = ctx.createLinearGradient(0, skyStartY, 0, skyEndY);
  skyGrad.addColorStop(0.00, '#7dd3fc');
  skyGrad.addColorStop(0.18, '#38bdf8');
  skyGrad.addColorStop(0.42, '#0e7490');
  skyGrad.addColorStop(0.72, '#0f766e');
  skyGrad.addColorStop(0.89, '#115e59');
  skyGrad.addColorStop(0.95, '#2dd4bf');
  skyGrad.addColorStop(1.00, '#ccfbf1');
  ctx.fillStyle = skyGrad;
  ctx.fillRect(0, 0, W, H);

  // Miekkie halo slonca w gornej czesci nieba
  const sunX = W * 0.72 - camX * 0.025;
  const sunY = skyStartY + H * 0.16;
  const sunRad = Math.max(180, H * 0.34);
  const sunGrad = ctx.createRadialGradient(sunX, sunY, 12, sunX, sunY, sunRad);
  sunGrad.addColorStop(0.0, 'rgba(254, 249, 195, 0.85)');
  sunGrad.addColorStop(0.24, 'rgba(224, 242, 254, 0.42)');
  sunGrad.addColorStop(0.65, 'rgba(125, 211, 252, 0.12)');
  sunGrad.addColorStop(1.0, 'rgba(125, 211, 252, 0)');
  ctx.fillStyle = sunGrad;
  ctx.fillRect(sunX - sunRad, sunY - sunRad, sunRad * 2, sunRad * 2);

  // Subtelne ukosne promienie sloneczne
  ctx.save();
  ctx.fillStyle = 'rgba(224, 242, 254, 0.05)';
  for (let b = 0; b < 3; b++) {
    const bx = W * (0.28 + b * 0.24) - camX * 0.03;
    ctx.beginPath();
    ctx.moveTo(bx, 0);
    ctx.lineTo(bx + 150, 0);
    ctx.lineTo(bx - 190, H);
    ctx.lineTo(bx - 340, H);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();

  // Klebiaste jasne chmury wysokosciowe w gorze nieba
  ctx.fillStyle = 'rgba(240, 249, 255, 0.28)';
  for (let c = 0; c < 6; c++) {
    const cx = ((c * 430 - camX * 0.04 + animTime * 8) % (W + 420)) - 210;
    const cy = skyStartY + 55 + (c % 3) * 70;
    ctx.beginPath();
    ctx.ellipse(cx, cy, 175, 38, 0, 0, Math.PI * 2);
    ctx.ellipse(cx + 90, cy + 8, 120, 28, 0, 0, Math.PI * 2);
    ctx.fill();
  }
}

export function drawArena1BackgroundLayers(ctx, camera, animTime = 0) {
  if (!ctx) return;
  const W = (ctx.canvas && ctx.canvas.clientWidth) ? ctx.canvas.clientWidth : (ctx.canvas?.width || 1920);
  const H = (ctx.canvas && ctx.canvas.clientHeight) ? ctx.canvas.clientHeight : (ctx.canvas?.height || 1080);
  const camX = camera ? (camera.x || 0) : 0;
  const camY = camera ? (camera.y || 0) : 0;
  const zoom = (camera && camera.zoom) ? camera.zoom : 1;
  const viewH = (camera && typeof camera.viewHeight === 'number' && camera.viewHeight > 0) ? camera.viewHeight : (H / zoom);

  drawSkyCloudsAndSun(ctx, W, H, camX, camY, viewH, animTime);

  // 3 warstwy zbuforowanych organicznych iglic z mgla perspektywy powietrznej
  for (let i = 0; i < LAYER_SPECS.length; i++) {
    const spec = LAYER_SPECS[i];
    const tile = getParallaxLayerCanvas(spec);
    if (tile) {
      const drawW = PARALLAX_TILE_W * zoom;
      const drawH = PARALLAX_TILE_H * zoom;
      const shiftX = -((camX * spec.parallaxX * zoom) % drawW);
      const drawY = (spec.baseY - camY * spec.parallaxY) * zoom;
      for (let tx = shiftX - drawW; tx < W + drawW; tx += drawW) {
        if (tx + drawW < 0 || tx > W) continue;
        ctx.drawImage(tile, tx, drawY, drawW, drawH);
      }
    }
    if (i < LAYER_SPECS.length - 1) {
      ctx.fillStyle = i === 0 ? 'rgba(20, 120, 118, 0.14)' : 'rgba(17, 94, 89, 0.12)';
      ctx.fillRect(0, 0, W, H);
    }
  }

  // KRYTYCZNY HOOK ETAPU 3: statek VTOL 2.5D za 6 gorami planu gry, przed tlem i iglicami
  drawArena1BackAirspace(ctx, camera, animTime);
}

export function drawArena1BackClouds(ctx, animTime = 0) {
  if (!ctx) return;
  const backY = ARENA_1_CONFIG.cloudBackY || 3600;
  const height = ARENA_1_CONFIG.height || 4000;

  const backGrad = ctx.createLinearGradient(0, backY, 0, height);
  backGrad.addColorStop(0.0, 'rgba(94, 234, 212, 0)');
  backGrad.addColorStop(0.28, 'rgba(94, 234, 212, 0.36)');
  backGrad.addColorStop(0.68, 'rgba(153, 246, 228, 0.78)');
  backGrad.addColorStop(1.0, 'rgba(204, 251, 241, 0.96)');
  ctx.fillStyle = backGrad;
  ctx.fillRect(0, backY, ARENA_1_CONFIG.width, height - backY + 80);

  // Powoli przewalajace sie tylne kopuly chmur ZA postaciami
  ctx.fillStyle = 'rgba(204, 251, 241, 0.36)';
  for (let cx = 80; cx < ARENA_1_CONFIG.width + 200; cx += 340) {
    const drift = Math.sin(animTime * 0.35 + cx * 0.008) * 38;
    const bob = Math.cos(animTime * 0.45 + cx * 0.01) * 10;
    ctx.beginPath();
    ctx.ellipse(cx + drift, backY + 135 + bob, 230, 62, 0, 0, Math.PI * 2);
    ctx.fill();
  }
}

export function drawArena1WaterfallAndLedge(ctx, animTime = 0) {
  if (!ctx) return;
  const wf = ARENA_1_WATERFALL;
  const ledgeLeft = wf.x - 28;
  const ledgeRight = wf.x + wf.w + 28;
  const ledgeTop = wf.topY - 12;

  ctx.save();
  // 1. Cofniety w glab 2.5D skalny prog i koryto rzeczne (BEZ kolizji - pelny przelot!)
  const sillGrad = ctx.createLinearGradient(0, ledgeTop, 0, ledgeTop + 260);
  sillGrad.addColorStop(0.0, '#1e3c47');
  sillGrad.addColorStop(0.55, '#132a33');
  sillGrad.addColorStop(1.0, '#0a1921');

  ctx.beginPath();
  ctx.moveTo(ledgeLeft, ledgeTop + 8);
  ctx.lineTo(wf.x + 48, ledgeTop);
  ctx.lineTo(wf.x + wf.w * 0.5, ledgeTop + 6);
  ctx.lineTo(wf.x + wf.w - 44, ledgeTop - 2);
  ctx.lineTo(ledgeRight, ledgeTop + 10);
  ctx.lineTo(ledgeRight - 20, ledgeTop + 165);
  ctx.lineTo(wf.x + wf.w * 0.65, ledgeTop + 245);
  ctx.lineTo(wf.x + wf.w * 0.28, ledgeTop + 218);
  ctx.lineTo(ledgeLeft + 24, ledgeTop + 145);
  ctx.closePath();
  ctx.fillStyle = sillGrad;
  ctx.fill();

  ctx.strokeStyle = 'rgba(94, 234, 212, 0.14)';
  ctx.lineWidth = 2;
  ctx.stroke();

  // Omszale progi rzeczne w glebi koryta
  ctx.fillStyle = 'rgba(20, 83, 45, 0.72)';
  ctx.beginPath();
  ctx.ellipse(wf.x + 42, ledgeTop + 14, 34, 11, -0.08, 0, Math.PI * 2);
  ctx.ellipse(wf.x + wf.w - 44, ledgeTop + 12, 36, 12, 0.08, 0, Math.PI * 2);
  ctx.fill();

  // Ciemny strumien cofniety na progu przed spadkiem
  ctx.fillStyle = 'rgba(125, 211, 252, 0.45)';
  ctx.beginPath();
  ctx.moveTo(wf.x + 28, ledgeTop + 2);
  ctx.lineTo(wf.x + wf.w - 28, ledgeTop + 2);
  ctx.lineTo(wf.x + wf.w - 18, wf.topY + 12);
  ctx.lineTo(wf.x + 18, wf.topY + 12);
  ctx.closePath();
  ctx.fill();

  // 2. Glowny, wielowarstwowy strumien wodospadu opadajacy ze skalnego progu w morze chmur
  const wfGrad = ctx.createLinearGradient(0, wf.topY, 0, wf.bottomY);
  wfGrad.addColorStop(0.00, 'rgba(224, 242, 254, 0.85)');
  wfGrad.addColorStop(0.18, 'rgba(125, 211, 252, 0.65)');
  wfGrad.addColorStop(0.76, 'rgba(94, 234, 212, 0.44)');
  wfGrad.addColorStop(1.00, 'rgba(204, 251, 241, 0.12)');
  ctx.fillStyle = wfGrad;
  ctx.fillRect(wf.x + 20, wf.topY + 4, wf.w - 40, wf.bottomY - wf.topY);

  // Spieniona korona w punkcie przelewu przez skalny prog
  ctx.fillStyle = 'rgba(240, 249, 255, 0.78)';
  for (let i = 0; i < 8; i++) {
    const cx = wf.x + 32 + i * ((wf.w - 64) / 7);
    const bob = Math.sin(animTime * 4.5 + i * 1.2) * 3;
    ctx.beginPath();
    ctx.ellipse(cx, wf.topY + 8 + bob, 20, 9, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  // 3 warstwy smug spadajacej wody o roznych predkosciach i przezroczystosci
  const streakLayers = [
    { speed: 185, alpha: 0.28, width: 4.5, count: 5, segLen: 115 },
    { speed: 275, alpha: 0.45, width: 3.0, count: 7, segLen: 88 },
    { speed: 370, alpha: 0.62, width: 1.8, count: 9, segLen: 64 }
  ];
  ctx.lineCap = 'round';
  for (let l = 0; l < streakLayers.length; l++) {
    const sl = streakLayers[l];
    ctx.strokeStyle = `rgba(240, 249, 255, ${sl.alpha})`;
    ctx.lineWidth = sl.width;
    ctx.beginPath();
    for (let s = 0; s < sl.count; s++) {
      const sx = wf.x + 34 + (s * (wf.w - 68)) / Math.max(1, sl.count - 1);
      const offset = (animTime * sl.speed + s * 83 + l * 41) % 240;
      for (let y = wf.topY + 10 + offset; y < wf.bottomY - 80; y += 240) {
        ctx.moveTo(sx, y);
        ctx.lineTo(sx, Math.min(wf.bottomY, y + sl.segLen));
      }
    }
    ctx.stroke();
  }

  // Drobne krople/rozbryzgi na krawedzi klifu i chmura pary na dole przy Y ~ 3720..3820
  ctx.fillStyle = 'rgba(224, 242, 254, 0.55)';
  for (let d = 0; d < 12; d++) {
    const tDrop = (animTime * 1.2 + d * 0.23) % 1;
    const dx = wf.x + 28 + ((d * 53) % (wf.w - 56)) + Math.sin(d + animTime * 3) * 6;
    const dy = wf.topY + 12 + tDrop * 130;
    ctx.beginPath();
    ctx.arc(dx, dy, 2.2 + (d % 2), 0, Math.PI * 2);
    ctx.fill();
  }

  const mistY = (ARENA_1_CONFIG.cloudFogY || 3680) + 45;
  ctx.fillStyle = 'rgba(204, 251, 241, 0.48)';
  for (let m = 0; m < 5; m++) {
    const mx = wf.x + 20 + m * 55 + Math.sin(animTime * 1.4 + m) * 18;
    const my = mistY + Math.cos(animTime * 1.8 + m) * 10;
    ctx.beginPath();
    ctx.ellipse(mx, my, 58, 28, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  // Delikatna mgielka atmosferyczna scalajaca prog z gornym tlem
  ctx.fillStyle = 'rgba(134, 239, 172, 0.08)';
  ctx.fillRect(ledgeLeft, ledgeTop, ledgeRight - ledgeLeft, 190);
  ctx.restore();
}
