// =========================================================================
// ARENAS/ARENA1/RENDERER.JS - KOORDYNATOR RENDEROWANIA ETAPU 2 (GORY ALLELUJA)
// Warstwa 1 (background.js): tlo 2.5D w paralaksie + hook drawArena1BackAirspace
// Warstwa 2 (geometry.js + background.js): prog wodospadu, tylne chmury, cache 6 gor,
//            splecione liany dzungli i rzadsze tylne pnacza szczeliny
// Warstwa 3 (foreground): reaktywna kurtyna przednich lian + pelnokryjace chmury (>=3860)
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
  drawArena1WaterfallAndLedge
} from './background.js';

export { drawArena1BackAirspace };

function drawBraidedVineChain(ctx, chain, time) {
  const pts = chain?.points;
  if (!Array.isArray(pts) || pts.length < 2) return;

  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  // 1. Grubsza zdrewniala lodyga nosna z cieniem (1:1 pod linia segmentow isSlope)
  ctx.strokeStyle = '#1f2e08';
  ctx.lineWidth = 14;
  ctx.beginPath();
  ctx.moveTo(pts[0].x, pts[0].y + 4.5);
  for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i].x, pts[i].y + 4.5);
  ctx.stroke();

  // 2. Dwa przeplatajace sie pnacza o roznej barwie (efekt splotu dzungli)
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

  const strandA = buildWavePoints(0.4, 4.2);
  ctx.strokeStyle = '#3f6212';
  ctx.lineWidth = 6.5;
  ctx.beginPath();
  ctx.moveTo(strandA[0].x, strandA[0].y + 3);
  for (let i = 1; i < strandA.length; i++) ctx.lineTo(strandA[i].x, strandA[i].y + 3);
  ctx.stroke();

  const strandB = buildWavePoints(Math.PI + 0.4, 3.6);
  ctx.strokeStyle = '#65a30d';
  ctx.lineWidth = 4.2;
  ctx.beginPath();
  ctx.moveTo(strandB[0].x, strandB[0].y + 2);
  for (let i = 1; i < strandB.length; i++) ctx.lineTo(strandB[i].x, strandB[i].y + 2);
  ctx.stroke();

  // Czytelny gorny splot chodu 1:1
  ctx.strokeStyle = '#a3e635';
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  ctx.moveTo(pts[0].x, pts[0].y);
  for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i].x, pts[i].y);
  ctx.stroke();

  // Krotkie zwisajace wasy i nieregularne kepy lisci na kazdym segmencie
  for (let i = 0; i < pts.length - 1; i++) {
    const a = pts[i];
    const b = pts[i + 1];
    const mx = (a.x + b.x) * 0.5;
    const my = (a.y + b.y) * 0.5 + 5;
    const sway = Math.sin(time * 2.0 + i * 1.4 + chain.x1 * 0.01) * 3.2;

    if (i % 2 === 0) {
      ctx.strokeStyle = '#365314';
      ctx.lineWidth = 2.0;
      ctx.beginPath();
      ctx.moveTo(mx, my + 2);
      ctx.quadraticCurveTo(mx + sway * 1.3, my + 20, mx + sway * 1.8, my + 34);
      ctx.stroke();
    }

    ctx.fillStyle = i % 2 === 0 ? '#16a34a' : '#22c55e';
    ctx.beginPath();
    ctx.ellipse(mx + sway - 4, my + 7, 5.5, 10.5, -0.35, 0, Math.PI * 2);
    ctx.ellipse(mx + sway + 5, my + 9, 5.0, 9.5, 0.32, 0, Math.PI * 2);
    ctx.fill();
  }

  // Wezly zakotwiczenia na skalach
  const endPt = pts[pts.length - 1];
  ctx.fillStyle = '#365314';
  ctx.beginPath();
  ctx.arc(pts[0].x, pts[0].y + 3, 9, 0, Math.PI * 2);
  ctx.arc(endPt.x, endPt.y + 3, 9, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawGapVineSet(ctx, strands, vineStates, time, isFront) {
  if (!Array.isArray(strands)) return;
  ctx.save();
  ctx.lineCap = 'round';

  for (let i = 0; i < strands.length; i++) {
    const v = strands[i];
    const st = Array.isArray(vineStates) ? vineStates[i] : null;
    const reactiveShift = st ? st.offsetX : 0;
    const ambientSway = Math.sin(time * v.swayFreq + v.phase) * v.swayAmp;

    const midX = v.x + v.curveBias + ambientSway + reactiveShift;
    const midY = (v.topY + v.bottomY) * 0.5;
    const botX = v.x + ambientSway * 0.45 + reactiveShift * 0.55;

    // Pnacze glowne
    ctx.strokeStyle = isFront ? '#166534' : '#0f3d26';
    ctx.lineWidth = v.thickness;
    ctx.beginPath();
    ctx.moveTo(v.x, v.topY);
    ctx.quadraticCurveTo(midX, midY, botX, v.bottomY);
    ctx.stroke();

    // Druga ciensza wiklina oplatajaca glowne pnacze
    if (isFront) {
      ctx.strokeStyle = '#365314';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(v.x + 2, v.topY);
      ctx.quadraticCurveTo(midX - 4, midY - 6, botX + 1.5, v.bottomY);
      ctx.stroke();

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
      ctx.ellipse(
        lx + (l % 2 === 0 ? 4.5 : -4.5),
        ly,
        isFront ? 4.8 : 3.5,
        isFront ? 7.8 : 5.5,
        l % 2 === 0 ? 0.38 : -0.38,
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

  // 2. Klebiaste przednie falujace kopuly chmur przeslaniajace wpadajaca postac
  for (let cx = 60; cx < worldW + 240; cx += 260) {
    const drift = Math.sin(time * 0.52 + cx * 0.011) * 42;
    const puffY = fogY + 75 + Math.cos(time * 0.65 + cx * 0.014) * 14;
    ctx.fillStyle = 'rgba(220, 252, 246, 0.54)';
    ctx.beginPath();
    ctx.ellipse(cx + drift, puffY, 175, 52, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = 'rgba(204, 251, 241, 0.88)';
    ctx.beginPath();
    ctx.ellipse(cx - drift * 0.7 + 110, puffY + 72, 210, 62, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  // 3. Obloczki wzbite podczas wpadniecia postaci w punkt zanurzenia (~3720)
  const plunges = arena1State.cloudPlunges;
  if (Array.isArray(plunges) && plunges.length > 0) {
    for (let i = 0; i < plunges.length; i++) {
      const puff = plunges[i];
      ctx.fillStyle = `rgba(224, 252, 246, ${Math.max(0, Math.min(1, puff.alpha))})`;
      ctx.beginPath();
      ctx.arc(puff.x, puff.y, Math.max(4, puff.radius), 0, Math.PI * 2);
      ctx.fill();
    }
  }
}

export function drawArena1Background(ctx, camera) {
  if (!ctx) return;
  const zoom = (camera && camera.zoom) ? camera.zoom : 1;
  const camX = camera ? (camera.x || 0) : 0;
  const camY = camera ? (camera.y || 0) : 0;
  const time = arena1State.animTime || 0;

  // WARSTWA 1: DALSZE TLO W PARALAKSIE + HOOK VTOL (drawArena1BackAirspace)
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
