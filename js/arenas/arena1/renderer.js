// =========================================================================
// ARENAS/ARENA1/RENDERER.JS - KOORDYNATOR RENDEROWANIA HYBRYDOWEGO (GORY ALLELUJA)
// Warstwa 1 (background.js): arena1_bg.webp w paralaksie + hook drawArena1BackAirspace
// Warstwa 2 (geometry.js + background.js): prog wodospadu, miekkie tylne chmury,
//            cache 6 gor z tekstura skaly/korzeniami, splecione liany, tylne pnacza
// Warstwa 3 (foreground): nieregularny gaszcz lian + pierzaste chmury (>=3860 -> 100%)
// ZERO ctx.shadowBlur, ZERO ctx.filter, ZERO EMOJIS
// =========================================================================

import {
  ARENA_1_CONFIG,
  ARENA_1_VINE_CHAINS,
  ARENA_1_GAP_VINES,
  arena1State
} from './state.js';
import {
  drawArena1Mountains,
  drawArena1MossyCovers
} from './geometry.js';
import {
  drawArena1BackAirspace,
  drawArena1BackgroundLayers,
  drawArena1BackClouds,
  drawArena1WaterfallAndLedge,
  drawFeatheredCloudPuff
} from './background.js';

export { drawArena1BackAirspace };

function drawBraidedVineChain(ctx, chain, time) {
  const pts = chain?.points;
  if (!Array.isArray(pts) || pts.length < 2) return;

  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  // Zgaszona naturalna zielen i kora (1:1 z segmentami isSlope)
  ctx.strokeStyle = '#1b2410';
  ctx.lineWidth = 13.5;
  ctx.beginPath();
  ctx.moveTo(pts[0].x, pts[0].y + 4.5);
  for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i].x, pts[i].y + 4.5);
  ctx.stroke();

  const buildWavePoints = (phaseOffset, amp) => {
    const out = [];
    for (let i = 0; i < pts.length - 1; i++) {
      const a = pts[i];
      const b = pts[i + 1];
      const subSteps = 3;
      for (let s = 0; s < subSteps; s++) {
        const t = s / subSteps;
        const globalT = (i + t) / (pts.length - 1);
        const px = a.x + (b.x - a.x) * t;
        const py = a.y + (b.y - a.y) * t + Math.sin(globalT * Math.PI * 6 + phaseOffset) * amp;
        out.push({ x: px, y: py });
      }
    }
    const last = pts[pts.length - 1];
    out.push({ x: last.x, y: last.y });
    return out;
  };

  const strandA = buildWavePoints(0.4, 4.0);
  ctx.strokeStyle = '#33461a';
  ctx.lineWidth = 6.2;
  ctx.beginPath();
  ctx.moveTo(strandA[0].x, strandA[0].y + 3);
  for (let i = 1; i < strandA.length; i++) ctx.lineTo(strandA[i].x, strandA[i].y + 3);
  ctx.stroke();

  const strandB = buildWavePoints(Math.PI + 0.4, 3.4);
  ctx.strokeStyle = '#4a6226';
  ctx.lineWidth = 3.8;
  ctx.beginPath();
  ctx.moveTo(strandB[0].x, strandB[0].y + 2);
  for (let i = 1; i < strandB.length; i++) ctx.lineTo(strandB[i].x, strandB[i].y + 2);
  ctx.stroke();

  ctx.strokeStyle = '#73934a';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(pts[0].x, pts[0].y);
  for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i].x, pts[i].y);
  ctx.stroke();

  // Nieregularne zwisajace wasy i liscie wzdluz luku
  for (let i = 0; i < pts.length - 1; i++) {
    const a = pts[i];
    const b = pts[i + 1];
    const mx = (a.x + b.x) * 0.5;
    const my = (a.y + b.y) * 0.5 + 5;
    const sway = Math.sin(time * 1.9 + i * 1.4 + chain.x1 * 0.01) * 3.0;
    const sizeScale = 0.8 + ((i * 37) % 5) * 0.14;

    if (i % 2 === 0) {
      ctx.strokeStyle = '#2b3b16';
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.moveTo(mx, my + 2);
      ctx.quadraticCurveTo(mx + sway * 1.3, my + 19 * sizeScale, mx + sway * 1.8, my + 32 * sizeScale);
      ctx.stroke();
    }

    ctx.fillStyle = i % 2 === 0 ? '#244b23' : '#36642b';
    ctx.beginPath();
    ctx.ellipse(mx + sway - 4, my + 7, 4.8 * sizeScale, 9.5 * sizeScale, -0.38, 0, Math.PI * 2);
    ctx.ellipse(mx + sway + 5, my + 9, 4.2 * sizeScale, 8.2 * sizeScale, 0.34, 0, Math.PI * 2);
    ctx.fill();
  }

  const endPt = pts[pts.length - 1];
  ctx.fillStyle = '#2c3c16';
  ctx.beginPath();
  ctx.arc(pts[0].x, pts[0].y + 3, 8.5, 0, Math.PI * 2);
  ctx.arc(endPt.x, endPt.y + 3, 8.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

const GAP_VINE_PALETTE = {
  frontMain: ['#1c3820', '#294b24', '#385d28'],
  frontRim: ['#507838', '#628a45', '#476b33'],
  frontLeaf: ['#214922', '#2d5c28', '#3c6f32'],
  rearMain: ['#10291c', '#153421', '#1a3c25'],
  rearLeaf: ['#143721', '#1a4326', '#1f4d2c']
};

function drawGapVineSet(ctx, strands, vineStates, time, isFront) {
  if (!Array.isArray(strands)) return;
  ctx.save();
  ctx.lineCap = 'round';

  for (let i = 0; i < strands.length; i++) {
    const v = strands[i];
    const st = Array.isArray(vineStates) ? vineStates[i] : null;
    const reactiveShift = st ? st.offsetX : 0;
    const ambientSway = Math.sin(time * v.swayFreq + v.phase) * v.swayAmp;
    const toneIdx = v.tone || (i % 3);

    const xTop = v.x;
    const xBot = v.x + ambientSway * 0.45 + reactiveShift * 0.55;
    const c1x = v.x + v.curveBias + ambientSway * 0.85 + reactiveShift * 0.9;
    const c1y = v.topY + (v.bottomY - v.topY) * 0.36;
    const c2x = v.x + (v.curveBias2 || -v.curveBias * 0.6) + ambientSway + reactiveShift;
    const c2y = v.topY + (v.bottomY - v.topY) * 0.68;

    // Organiczna lodyga z krzywa Beziera (nieregularne falowanie i zroznicowana grubosc)
    ctx.strokeStyle = isFront ? GAP_VINE_PALETTE.frontMain[toneIdx] : GAP_VINE_PALETTE.rearMain[toneIdx];
    ctx.lineWidth = v.thickness;
    ctx.beginPath();
    ctx.moveTo(xTop, v.topY);
    ctx.bezierCurveTo(c1x, c1y, c2x, c2y, xBot, v.bottomY);
    ctx.stroke();

    // Skosny krzyzujacy sie was na wybranych kepach
    if (isFront && v.hasCrossTendril) {
      ctx.strokeStyle = '#2b3d17';
      ctx.lineWidth = Math.max(1.2, v.thickness * 0.55);
      ctx.beginPath();
      ctx.moveTo(xTop + (v.crossDx > 0 ? -6 : 6), v.topY);
      ctx.quadraticCurveTo(c1x + v.crossDx * 0.55, c1y + 10, xBot + v.crossDx, v.bottomY);
      ctx.stroke();
    }

    if (isFront) {
      ctx.strokeStyle = GAP_VINE_PALETTE.frontRim[toneIdx];
      ctx.lineWidth = 0.95;
      ctx.beginPath();
      ctx.moveTo(xTop - 0.8, v.topY);
      ctx.bezierCurveTo(c1x - 0.8, c1y, c2x - 0.8, c2y, xBot - 0.8, v.bottomY);
      ctx.stroke();
    }

    // Liscie o zroznicowanej wielkosci i stonowanej barwie (zero jednolitych kropek)
    ctx.fillStyle = isFront ? GAP_VINE_PALETTE.frontLeaf[toneIdx] : GAP_VINE_PALETTE.rearLeaf[toneIdx];
    const seed = v.leafSeed || i * 1.7;
    for (let l = 1; l <= v.leafCount; l++) {
      const t = Math.max(0.14, Math.min(0.86, (l / (v.leafCount + 1)) + Math.sin(seed + l * 2.3) * 0.08));
      const u = 1 - t;
      const lx = u * u * u * xTop + 3 * u * u * t * c1x + 3 * u * t * t * c2x + t * t * t * xBot;
      const ly = u * u * u * v.topY + 3 * u * u * t * c1y + 3 * u * t * t * c2y + t * t * t * v.bottomY;
      const sz = 0.78 + Math.abs(Math.sin(seed * 3.1 + l)) * 0.55;
      const side = (l + i) % 2 === 0 ? 1 : -1;
      ctx.beginPath();
      ctx.ellipse(
        lx + side * (4 * sz),
        ly,
        (isFront ? 4.2 : 3.0) * sz,
        (isFront ? 7.6 : 5.2) * sz,
        side * 0.42,
        0,
        Math.PI * 2
      );
      ctx.fill();
    }
  }
  ctx.restore();
}

function drawForegroundCloudSea(ctx, time) {
  const fogY = ARENA_1_CONFIG.cloudFogY || 3680;
  const opaqueY = ARENA_1_CONFIG.cloudOpaqueY || 3860;
  const worldW = ARENA_1_CONFIG.width || 4000;
  const bottomLimitY = (ARENA_1_CONFIG.height || 4000) + 180;

  // 1. Narastajaca przednia kurtyna chmur ("kanapka"):
  //    Y = 3680 (0%) -> Y = 3760 (58%) -> Y = 3860..4180 (100% krycia, calkowicie ukrywa postac)
  const frontGrad = ctx.createLinearGradient(0, fogY, 0, opaqueY + 40);
  frontGrad.addColorStop(0.00, 'rgba(204, 251, 241, 0)');
  frontGrad.addColorStop(0.42, 'rgba(153, 246, 228, 0.58)');
  frontGrad.addColorStop(0.84, 'rgba(204, 251, 241, 0.98)');
  frontGrad.addColorStop(1.00, 'rgba(220, 252, 246, 1.0)');
  ctx.fillStyle = frontGrad;
  ctx.fillRect(0, fogY, worldW, opaqueY + 40 - fogY);

  // Pelne 100% zakrycie ponizej progu opaqueY (Y >= 3860)
  ctx.fillStyle = '#dcfcf6';
  ctx.fillRect(0, opaqueY + 38, worldW, bottomLimitY - (opaqueY + 38));

  // 2. Pierzaste kleby z radialnych gradientow (ZERO ostrych krawedzi elips)
  for (let i = 0; i < 16; i++) {
    const cx = i * 265 - 40;
    const drift = Math.sin(time * 0.45 + i * 0.85) * 44;
    const puffY = fogY + 86 + Math.cos(time * 0.58 + i * 1.1) * 16;
    const rx = 225 + (i % 3) * 55;
    const ry = 76 + (i % 2) * 24;
    drawFeatheredCloudPuff(ctx, cx + drift, puffY, rx, ry, 0.52);
    drawFeatheredCloudPuff(ctx, cx - drift * 0.65 + 115, puffY + 72, rx * 1.15, ry * 1.1, 0.82);
  }

  // 3. Obloczki wzbite podczas wpadniecia postaci w punkt zanurzenia (~3720)
  const plunges = arena1State.cloudPlunges;
  if (Array.isArray(plunges) && plunges.length > 0) {
    for (let i = 0; i < plunges.length; i++) {
      const puff = plunges[i];
      const rad = Math.max(8, puff.radius * 1.35);
      drawFeatheredCloudPuff(ctx, puff.x, puff.y, rad, rad * 0.72, puff.alpha);
    }
  }
}

export function drawArena1Background(ctx, camera) {
  if (!ctx) return;
  const zoom = (camera && camera.zoom) ? camera.zoom : 1;
  const camX = camera ? (camera.x || 0) : 0;
  const camY = camera ? (camera.y || 0) : 0;
  const time = arena1State.animTime || 0;

  // WARSTWA 1: MALARSKIE TLO WEBP + HOOK VTOL (drawArena1BackAirspace)
  drawArena1BackgroundLayers(ctx, camera, time);

  // WARSTWA 2: PLAN GRY (world-space, ZA postaciami)
  ctx.save();
  ctx.scale(zoom, zoom);
  ctx.translate(-camX, -camY);

  drawArena1BackClouds(ctx, time);
  drawArena1WaterfallAndLedge(ctx, time);
  drawGapVineSet(ctx, ARENA_1_GAP_VINES.rear, arena1State.gapVineStates.rear, time, false);

  drawArena1Mountains(ctx, camera);

  for (let i = 0; i < ARENA_1_VINE_CHAINS.length; i++) {
    drawBraidedVineChain(ctx, ARENA_1_VINE_CHAINS[i], time);
  }
  drawArena1MossyCovers(ctx);

  ctx.restore();
}

export function drawArena1Foreground(ctx, camera) {
  if (!ctx) return;
  const time = arena1State.animTime || 0;

  ctx.save();
  // WARSTWA 3: REAKTYWNA KURTYNA LIAN + PRZEDNIA WARSTWA CHMUR (PO postaciach)
  drawGapVineSet(ctx, ARENA_1_GAP_VINES.front, arena1State.gapVineStates.front, time, true);
  drawForegroundCloudSea(ctx, time);
  ctx.restore();
}
