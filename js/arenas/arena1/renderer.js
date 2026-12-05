// =========================================================================
// ARENAS/ARENA1/RENDERER.JS - 3-WARSTWOWY RENDERER ETAPU 1 (GORY ALLELUJA)
// 1. Dalsze tlo + paralaksa + hook drawArena1BackAirspace (dla statku VTOL)
// 2. Plan gry: 6 plaskich gor, 5 skosnych lian, wodospad, tylne liany, glazy
// 3. Pierwszoplanowa kurtyna lian w Rozerwanej Gorze + mgla chmur (PO postaciach)
// ZERO ctx.shadowBlur, ZERO ctx.filter - Gwarancja 60 FPS
// =========================================================================

import {
  ARENA_1_CONFIG,
  ARENA_1_MOUNTAINS,
  ARENA_1_COVERS,
  ARENA_1_VINES,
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
  const x = m.x;
  const y = m.y;
  const w = m.w;
  const rockD = m.rockDepth || m.h;
  const botY = y + rockD;

  // Ciemna cieniowana bryla skalna ponizej gornej krawedzi
  const rockGrad = ctx.createLinearGradient(0, y, 0, botY);
  rockGrad.addColorStop(0.0, '#273445');
  rockGrad.addColorStop(0.45, '#19232f');
  rockGrad.addColorStop(1.0, '#0c131c');
  ctx.fillStyle = rockGrad;

  ctx.beginPath();
  ctx.moveTo(x, y);
  ctx.lineTo(x + w, y);
  ctx.lineTo(x + w - Math.min(36, w * 0.04), y + m.h * 0.7);
  ctx.lineTo(x + w * 0.84, y + rockD * 0.68);
  ctx.lineTo(x + w * 0.66, botY);
  ctx.lineTo(x + w * 0.48, y + rockD * 0.82);
  ctx.lineTo(x + w * 0.28, y + rockD * 0.96);
  ctx.lineTo(x + w * 0.10, y + rockD * 0.62);
  ctx.lineTo(x + Math.min(28, w * 0.03), y + m.h * 0.72);
  ctx.closePath();
  ctx.fill();

  ctx.strokeStyle = '#090e15';
  ctx.lineWidth = 2;
  ctx.stroke();

  // Pionowe pasy fasetowania skalnego
  ctx.fillStyle = 'rgba(8, 13, 20, 0.34)';
  const facets = Math.max(2, Math.floor(w / 260));
  for (let f = 1; f < facets; f++) {
    const fx = x + (w * f) / facets;
    ctx.beginPath();
    ctx.moveTo(fx, y + 14);
    ctx.lineTo(fx + 32, y + 14);
    ctx.lineTo(fx + 14, y + rockD * 0.74);
    ctx.lineTo(fx - 12, y + rockD * 0.62);
    ctx.closePath();
    ctx.fill();
  }

  // Zwisajace korzenie ponizej bryly skalnej (szczegolnie bogate w Gorze Korzeni)
  const rootCount = m.hasDeepRoots ? 11 : 4;
  ctx.strokeStyle = m.hasDeepRoots ? '#4b3626' : '#33271e';
  ctx.lineWidth = m.hasDeepRoots ? 6 : 3.5;
  ctx.lineCap = 'round';
  ctx.beginPath();
  for (let r = 0; r < rootCount; r++) {
    const rx = x + w * (0.14 + (r / Math.max(1, rootCount - 1)) * 0.72);
    const startRy = y + rockD * 0.76;
    const len = (m.hasDeepRoots ? 185 : 75) + ((r * 37) % (m.hasDeepRoots ? 120 : 55));
    const sway = Math.sin(r * 1.7) * 26;
    ctx.moveTo(rx, startRy);
    ctx.quadraticCurveTo(rx + sway * 0.5, startRy + len * 0.55, rx + sway, startRy + len);
  }
  ctx.stroke();

  // Idealnie plaska gorna krawedz trawy pokrywajaca sie 1:1 z koliderem AABB [x..x+w, y]
  ctx.fillStyle = '#15803d';
  ctx.fillRect(x, y, w, 12);
  ctx.fillStyle = '#22c55e';
  ctx.fillRect(x, y, w, 5);
  ctx.fillStyle = '#86efac';
  ctx.fillRect(x, y, w, 2);
}

function drawSlopedVine(ctx, vine, time) {
  const x1 = vine.x1;
  const y1 = vine.y1;
  const x2 = vine.x2;
  const y2 = vine.y2;

  ctx.save();
  // Glowny splot liany po prostej kolizyjnej [x1,y1] -> [x2,y2]
  ctx.strokeStyle = '#1a2e05';
  ctx.lineWidth = 14;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(x1, y1 + 4);
  ctx.lineTo(x2, y2 + 4);
  ctx.stroke();

  ctx.strokeStyle = '#4d7c0f';
  ctx.lineWidth = 8;
  ctx.beginPath();
  ctx.moveTo(x1, y1 + 3);
  ctx.lineTo(x2, y2 + 3);
  ctx.stroke();

  // Jasna linia wierzcholkowa pomagajaca czytac linie chodu 1:1
  ctx.strokeStyle = '#a3e635';
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.moveTo(x1, y1);
  ctx.lineTo(x2, y2);
  ctx.stroke();

  // Liscie wzdluz liany
  const dist = Math.hypot(x2 - x1, y2 - y1);
  const steps = Math.max(4, Math.floor(dist / 75));
  ctx.fillStyle = '#22c55e';
  for (let i = 1; i < steps; i++) {
    const t = i / steps;
    const lx = x1 + (x2 - x1) * t;
    const ly = y1 + (y2 - y1) * t + 6;
    const leafSway = Math.sin(time * 2.1 + i * 1.4) * 3;
    ctx.beginPath();
    ctx.ellipse(lx + leafSway, ly + 8, 7, 13, 0.25 * (i % 2 === 0 ? 1 : -1), 0, Math.PI * 2);
    ctx.fill();
  }

  // Wezly zakotwiczenia na koncach
  ctx.fillStyle = '#365314';
  ctx.beginPath();
  ctx.arc(x1, y1 + 3, 9, 0, Math.PI * 2);
  ctx.arc(x2, y2 + 3, 9, 0, Math.PI * 2);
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

    // Mech na gornej krawedzi glazu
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

  // Animowane strugi piany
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
      ctx.lineWidth = 1.2;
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
      ctx.ellipse(lx + (l % 2 === 0 ? 5 : -5), ly, isFront ? 5.5 : 4, isFront ? 9 : 6.5, l % 2 === 0 ? 0.35 : -0.35, 0, Math.PI * 2);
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

  // Lekkie sylwetki dalekich gor w paralaksie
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
  for (let i = 0; i < ARENA_1_VINES.length; i++) {
    drawSlopedVine(ctx, ARENA_1_VINES[i], time);
  }
  drawMossyCovers(ctx);

  // Gesta warstwa turkusowych chmur przy Y >= 3680 w tle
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

  // Pasma mgly na samym dole otchlani (Y >= 3680)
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
