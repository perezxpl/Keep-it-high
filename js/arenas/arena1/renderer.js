// =========================================================================
// ARENAS/ARENA1/RENDERER.JS - 3-WARSTWOWY RENDERER (GORY ALLELUJA)
// 1. Dalsze tlo + paralaksa + hook drawArena1BackAirspace (dla statku VTOL)
// 2. Plan gry: 6 gor rysowanych 1:1 wg zamknietego polygonu, 3 ugięte liany, wodospad, glazy
// 3. Pierwszoplanowa kurtyna lian w Rozerwanej Gorze + mgla chmur (PO postaciach)
// ZERO ctx.shadowBlur, ZERO ctx.filter - Gwarancja 60 FPS
// =========================================================================

import {
  ARENA_1_CONFIG,
  ARENA_1_MOUNTAINS,
  ARENA_1_COVERS,
  ARENA_1_VINE_CHAINS,
  ARENA_1_WATERFALL,
  ARENA_1_GAP_VINES,
  arena1State
} from './state.js';

// Punkt rozszerzenia dla przyszlego statku VTOL 2.5D (Etap 3) - rysowany ZA gorami, NA tle
export function drawArena1BackAirspace(ctx, camera, animTime) {}

const FAR_MOUNTAINS_LAYER_1 = [
  { x: 180, topY: 720, w: 380, h: 980 },
  { x: 860, topY: 520, w: 460, h: 1120 },
  { x: 1620, topY: 840, w: 340, h: 890 },
  { x: 2340, topY: 590, w: 480, h: 1080 },
  { x: 3160, topY: 760, w: 410, h: 950 }
];

const FAR_MOUNTAINS_LAYER_2 = [
  { x: 520, topY: 1140, w: 320, h: 780 },
  { x: 1320, topY: 1020, w: 410, h: 840 },
  { x: 2040, topY: 1220, w: 360, h: 760 },
  { x: 2860, topY: 1080, w: 430, h: 820 },
  { x: 3560, topY: 1190, w: 310, h: 740 }
];

function drawDistantSilhouettes(ctx, list, parallaxX, parallaxY, camX, camY, zoom, fillStyle) {
  ctx.fillStyle = fillStyle;
  for (let i = 0; i < list.length; i++) {
    const m = list[i];
    const sx = (m.x - camX * parallaxX) * zoom;
    const sy = (m.topY - camY * parallaxY) * zoom;
    const sw = m.w * zoom;
    const sh = m.h * zoom;

    ctx.beginPath();
    ctx.moveTo(sx, sy);
    ctx.lineTo(sx + sw, sy);
    ctx.lineTo(sx + sw * 0.86, sy + sh * 0.48);
    ctx.lineTo(sx + sw * 0.62, sy + sh);
    ctx.lineTo(sx + sw * 0.44, sy + sh * 0.78);
    ctx.lineTo(sx + sw * 0.24, sy + sh * 0.94);
    ctx.lineTo(sx + sw * 0.08, sy + sh * 0.42);
    ctx.closePath();
    ctx.fill();
  }
}

function drawMountainBody(ctx, m) {
  const poly = m.polygon;
  const topPts = m.surfacePoints;
  const botPts = m.bottomPoints;
  if (!Array.isArray(poly) || poly.length < 3) return;

  const bounds = m._polyBounds || { minX: m.x, maxX: m.x + m.w, minY: m.y, maxY: m.y + m.h };
  const rockGrad = ctx.createLinearGradient(0, bounds.minY, 0, bounds.maxY);
  rockGrad.addColorStop(0.0, '#273445');
  rockGrad.addColorStop(0.45, '#19232f');
  rockGrad.addColorStop(1.0, '#0c131c');

  // Zwisajace cienkie korzenie ponizej dolnych wierzcholkow (czysty detal wizualny bez kolizji)
  if (Array.isArray(botPts) && botPts.length >= 2) {
    const rootCount = m.hasDeepRoots ? 12 : 4;
    ctx.save();
    ctx.strokeStyle = m.hasDeepRoots ? '#4b3626' : '#33271e';
    ctx.lineWidth = m.hasDeepRoots ? 5.5 : 3.2;
    ctx.lineCap = 'round';
    ctx.beginPath();
    for (let r = 0; r < rootCount; r++) {
      const idx = Math.min(botPts.length - 1, Math.floor((r / Math.max(1, rootCount - 1)) * (botPts.length - 1)));
      const anchor = botPts[idx];
      const rx = anchor.x + ((r % 2 === 0 ? -1 : 1) * 14);
      const startRy = anchor.y - 10;
      const len = (m.hasDeepRoots ? 175 : 70) + ((r * 37) % (m.hasDeepRoots ? 110 : 50));
      const sway = Math.sin(r * 1.7) * 24;
      ctx.moveTo(rx, startRy);
      ctx.quadraticCurveTo(rx + sway * 0.5, startRy + len * 0.55, rx + sway, startRy + len);
    }
    ctx.stroke();
    ctx.restore();
  }

  // Pelna bryla skalna rysowana 1:1 wg zamknietego konturu kolizyjnego m.polygon
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(poly[0].x, poly[0].y);
  for (let i = 1; i < poly.length; i++) {
    ctx.lineTo(poly[i].x, poly[i].y);
  }
  ctx.closePath();
  ctx.fillStyle = rockGrad;
  ctx.fill();

  // Wewnetrzne pasy fasetowania skalnego przyciete dokladnie do wielokata
  ctx.save();
  ctx.clip();
  ctx.fillStyle = 'rgba(8, 13, 20, 0.34)';
  const spanW = bounds.maxX - bounds.minX;
  const facets = Math.max(2, Math.floor(spanW / 250));
  for (let f = 1; f < facets; f++) {
    const fx = bounds.minX + (spanW * f) / facets;
    ctx.beginPath();
    ctx.moveTo(fx, bounds.minY);
    ctx.lineTo(fx + 36, bounds.minY);
    ctx.lineTo(fx + 10, bounds.maxY);
    ctx.lineTo(fx - 22, bounds.maxY);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();

  ctx.strokeStyle = '#090e15';
  ctx.lineWidth = 2.5;
  ctx.stroke();

  // Pofaldowany grzbiet trawy dokladnie 1:1 wzdluz topPts (surfacePoints)
  if (Array.isArray(topPts) && topPts.length >= 2) {
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    ctx.strokeStyle = '#15803d';
    ctx.lineWidth = 12;
    ctx.beginPath();
    ctx.moveTo(topPts[0].x, topPts[0].y + 5);
    for (let i = 1; i < topPts.length; i++) ctx.lineTo(topPts[i].x, topPts[i].y + 5);
    ctx.stroke();

    ctx.strokeStyle = '#22c55e';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(topPts[0].x, topPts[0].y + 2);
    for (let i = 1; i < topPts.length; i++) ctx.lineTo(topPts[i].x, topPts[i].y + 2);
    ctx.stroke();

    ctx.strokeStyle = '#86efac';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(topPts[0].x, topPts[0].y);
    for (let i = 1; i < topPts.length; i++) ctx.lineTo(topPts[i].x, topPts[i].y);
    ctx.stroke();
  }
  ctx.restore();
}

function drawCatenaryVineChain(ctx, chain, time) {
  const pts = chain?.points;
  if (!Array.isArray(pts) || pts.length < 2) return;

  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  // Ciemna otulina liany wzdluz segmentow kolizyjnych
  ctx.strokeStyle = '#1a2e05';
  ctx.lineWidth = 13;
  ctx.beginPath();
  ctx.moveTo(pts[0].x, pts[0].y + 4);
  for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i].x, pts[i].y + 4);
  ctx.stroke();

  // Glowny splot zielony
  ctx.strokeStyle = '#4d7c0f';
  ctx.lineWidth = 7.5;
  ctx.beginPath();
  ctx.moveTo(pts[0].x, pts[0].y + 3);
  for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i].x, pts[i].y + 3);
  ctx.stroke();

  // Czytelna linia wierzcholkowa chodu (1:1 z krzywą lancuchowa)
  ctx.strokeStyle = '#a3e635';
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  ctx.moveTo(pts[0].x, pts[0].y);
  for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i].x, pts[i].y);
  ctx.stroke();

  // Liscie wzdluz wszystkich segmentow luku
  ctx.fillStyle = '#22c55e';
  for (let i = 0; i < pts.length - 1; i++) {
    const a = pts[i];
    const b = pts[i + 1];
    const mx = (a.x + b.x) * 0.5;
    const my = (a.y + b.y) * 0.5 + 7;
    const sway = Math.sin(time * 2.1 + i * 1.3 + chain.x1 * 0.01) * 3;
    ctx.beginPath();
    ctx.ellipse(mx + sway, my + 7, 6.5, 11.5, 0.25 * (i % 2 === 0 ? 1 : -1), 0, Math.PI * 2);
    ctx.fill();
  }

  // Wezly zakotwiczenia na gorach
  const endPt = pts[pts.length - 1];
  ctx.fillStyle = '#365314';
  ctx.beginPath();
  ctx.arc(pts[0].x, pts[0].y + 3, 8.5, 0, Math.PI * 2);
  ctx.arc(endPt.x, endPt.y + 3, 8.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawMossyCovers(ctx) {
  const activeList = (typeof window !== 'undefined' && Array.isArray(window.ARENA_PLATFORMS))
    ? window.ARENA_PLATFORMS.filter(p => p && p.isCover && p.type === 'mossy_boulder')
    : ARENA_1_COVERS;

  for (let i = 0; i < activeList.length; i++) {
    const c = activeList[i];
    if (!c || c.intact === false || c.solid === false || c.hp <= 0) continue;

    ctx.save();
    ctx.fillStyle = '#334155';
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(c.x + 4, c.y + c.h);
    ctx.lineTo(c.x, c.y + c.h * 0.4);
    ctx.lineTo(c.x + c.w * 0.18, c.y);
    ctx.lineTo(c.x + c.w * 0.82, c.y);
    ctx.lineTo(c.x + c.w, c.y + c.h * 0.45);
    ctx.lineTo(c.x + c.w - 4, c.y + c.h);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#22c55e';
    ctx.fillRect(c.x + c.w * 0.16, c.y, c.w * 0.68, 6);

    if (c.hp < c.maxHp * 0.6) {
      ctx.strokeStyle = '#090d14';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(c.x + c.w * 0.45, c.y + 4);
      ctx.lineTo(c.x + c.w * 0.35, c.y + c.h * 0.55);
      ctx.lineTo(c.x + c.w * 0.58, c.y + c.h - 4);
      ctx.stroke();
    }
    ctx.restore();
  }
}

function drawWaterfall(ctx, time) {
  const wf = ARENA_1_WATERFALL;
  const grad = ctx.createLinearGradient(0, wf.topY, 0, wf.bottomY);
  grad.addColorStop(0.0, 'rgba(224, 242, 254, 0.80)');
  grad.addColorStop(0.25, 'rgba(125, 211, 252, 0.58)');
  grad.addColorStop(0.85, 'rgba(94, 234, 212, 0.36)');
  grad.addColorStop(1.0, 'rgba(204, 251, 241, 0.05)');
  ctx.fillStyle = grad;
  ctx.fillRect(wf.x + 20, wf.topY + 4, wf.w - 40, wf.bottomY - wf.topY);

  ctx.strokeStyle = 'rgba(240, 249, 255, 0.52)';
  ctx.lineWidth = 3;
  ctx.beginPath();
  for (let s = 0; s < 6; s++) {
    const sx = wf.x + 42 + s * 35;
    const offset = ((time * 240 + s * 95) % 240);
    for (let y = wf.topY + offset; y < wf.bottomY - 120; y += 240) {
      ctx.moveTo(sx, y);
      ctx.lineTo(sx, Math.min(wf.bottomY, y + 95));
    }
  }
  ctx.stroke();
}

function drawGapVineSet(ctx, strands, time, isFront) {
  ctx.save();
  for (let i = 0; i < strands.length; i++) {
    const v = strands[i];
    const sway = Math.sin(time * v.swayFreq + v.phase) * v.swayAmp;
    const midX = v.x + v.curveBias + sway;
    const midY = (v.topY + v.bottomY) * 0.5;
    const botX = v.x + sway * 0.45;

    ctx.strokeStyle = isFront ? '#166534' : '#0f3d26';
    ctx.lineWidth = v.thickness;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(v.x, v.topY);
    ctx.quadraticCurveTo(midX, midY, botX, v.bottomY);
    ctx.stroke();

    if (isFront) {
      ctx.strokeStyle = '#4ade80';
      ctx.lineWidth = 1.1;
      ctx.beginPath();
      ctx.moveTo(v.x - 1, v.topY);
      ctx.quadraticCurveTo(midX - 1, midY, botX - 1, v.bottomY);
      ctx.stroke();
    }

    ctx.fillStyle = isFront ? '#22c55e' : '#14532d';
    for (let l = 1; l <= v.leafCount; l++) {
      const t = l / (v.leafCount + 1);
      const u = 1 - t;
      const lx = u * u * v.x + 2 * u * t * midX + t * t * botX;
      const ly = u * u * v.topY + 2 * u * t * midY + t * t * v.bottomY;
      ctx.beginPath();
      ctx.ellipse(lx + (l % 2 === 0 ? 4.5 : -4.5), ly, isFront ? 5 : 3.5, isFront ? 7.5 : 5.5, l % 2 === 0 ? 0.35 : -0.35, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.restore();
}

export function drawArena1Background(ctx, camera) {
  if (!ctx) return;
  const W = (ctx.canvas && ctx.canvas.clientWidth) ? ctx.canvas.clientWidth : (ctx.canvas?.width || 1920);
  const H = (ctx.canvas && ctx.canvas.clientHeight) ? ctx.canvas.clientHeight : (ctx.canvas?.height || 1080);
  const camX = camera ? (camera.x || 0) : 0;
  const camY = camera ? (camera.y || 0) : 0;
  const zoom = (camera && camera.zoom) ? camera.zoom : 1;
  const viewH = (camera && typeof camera.viewHeight === 'number' && camera.viewHeight > 0) ? camera.viewHeight : (H / zoom);
  const time = arena1State.animTime || 0;

  // WARSTWA 1: DALSZE TLO (gradient wysokosci mapowany na Y 0..4000)
  const worldTopY = camY;
  const worldBotY = camY + viewH;
  const skyStartY = ((0 - worldTopY) / Math.max(1, worldBotY - worldTopY)) * H;
  const skyEndY = ((4000 - worldTopY) / Math.max(1, worldBotY - worldTopY)) * H;

  const skyGrad = ctx.createLinearGradient(0, skyStartY, 0, skyEndY);
  skyGrad.addColorStop(0.00, '#7dd3fc');
  skyGrad.addColorStop(0.24, '#0284c7');
  skyGrad.addColorStop(0.55, '#0f766e');
  skyGrad.addColorStop(0.86, '#115e59');
  skyGrad.addColorStop(0.93, '#2dd4bf');
  skyGrad.addColorStop(1.00, '#ccfbf1');
  ctx.fillStyle = skyGrad;
  ctx.fillRect(0, 0, W, H);

  drawDistantSilhouettes(ctx, FAR_MOUNTAINS_LAYER_1, 0.08, 0.06, camX, camY, zoom, 'rgba(13, 62, 58, 0.45)');
  drawDistantSilhouettes(ctx, FAR_MOUNTAINS_LAYER_2, 0.16, 0.10, camX, camY, zoom, 'rgba(15, 76, 70, 0.58)');

  // Hook pod statek VTOL 2.5D w Etapie 3 (ZA gorami planu gry, NA dalszym tle)
  drawArena1BackAirspace(ctx, camera, time);

  // WARSTWA 2: PLAN GRY (world-space)
  ctx.save();
  ctx.scale(zoom, zoom);
  ctx.translate(-camX, -camY);

  drawWaterfall(ctx, time);
  drawGapVineSet(ctx, ARENA_1_GAP_VINES.rear, time, false);

  for (let i = 0; i < ARENA_1_MOUNTAINS.length; i++) {
    drawMountainBody(ctx, ARENA_1_MOUNTAINS[i]);
  }
  for (let i = 0; i < ARENA_1_VINE_CHAINS.length; i++) {
    drawCatenaryVineChain(ctx, ARENA_1_VINE_CHAINS[i], time);
  }
  drawMossyCovers(ctx);

  const fogY = ARENA_1_CONFIG.cloudFogY;
  const cloudGrad = ctx.createLinearGradient(0, fogY - 40, 0, ARENA_1_CONFIG.height);
  cloudGrad.addColorStop(0.0, 'rgba(94, 234, 212, 0)');
  cloudGrad.addColorStop(0.35, 'rgba(94, 234, 212, 0.65)');
  cloudGrad.addColorStop(1.0, 'rgba(204, 251, 241, 0.96)');
  ctx.fillStyle = cloudGrad;
  ctx.fillRect(0, fogY - 40, ARENA_1_CONFIG.width, ARENA_1_CONFIG.height - fogY + 40);

  ctx.restore();
}

export function drawArena1Foreground(ctx, camera) {
  if (!ctx) return;
  const time = arena1State.animTime || 0;

  ctx.save();
  // WARSTWA 3: PIERWSZOPLANOWA KURTYNA LIAN (PO postaciach, botach i pociskach)
  drawGapVineSet(ctx, ARENA_1_GAP_VINES.front, time, true);

  const fogY = ARENA_1_CONFIG.cloudFogY;
  ctx.fillStyle = 'rgba(204, 251, 241, 0.34)';
  for (let cx = 180; cx < ARENA_1_CONFIG.width; cx += 420) {
    const drift = Math.sin(time * 0.45 + cx * 0.01) * 45;
    ctx.beginPath();
    ctx.ellipse(cx + drift, fogY + 115, 290, 75, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}
