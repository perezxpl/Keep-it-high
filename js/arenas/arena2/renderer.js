// =========================================================================
// ARENAS/ARENA2/RENDERER.JS - RENDEROWANIE 2D LABIRYNTU V6 (WARIANT B)
// Kolejnosc warstw (PRZED postaciami):
//   bgRisers (48px) -> wnetrza 6 tuneli -> obudowy tuneli (wlazy 160px) ->
//   rury 56px + podloga -> zlacza (kolanka/trojniki/flange_bg) -> zawory V1-V5
// ZERO ctx.clip(), ZERO createPattern(), ZERO gradients, ZERO shadowBlur,
// ZERO filter, ZERO gCO!='source-over', ZERO alokacji GC, ZERO EMOJIS.
// =========================================================================

import {
  ARENA_2_CONFIG,
  ARENA_2_LABYRINTH_V6
} from './layout.js';
import {
  ACID_SURGE_SYSTEM,
  ARENA_2_VALVE_STATES
} from './state.js';
import {
  drawArena2Background,
  drawPandoraBackground,
  drawMonumentalCenterTurbine,
  drawRotatingHazardBeacons
} from './background.js';
import {
  drawSewerPipes,
  drawSewerImpacts,
  ARENA_2_SEWER_PIPES
} from './sewerPipes.js';
import {
  drawSubmergedAcidSkeletons
} from './submergedSkeletons.js';

export {
  drawArena2Background,
  drawPandoraBackground,
  drawMonumentalCenterTurbine,
  drawRotatingHazardBeacons,
  drawSewerPipes,
  drawSewerImpacts,
  ARENA_2_SEWER_PIPES,
  drawSubmergedAcidSkeletons
};

const WORLD_W = ARENA_2_CONFIG.width || 4000;
const WORLD_H = ARENA_2_CONFIG.height || 2400;

// Prealokowany obiekt granic widoku (0 alokacji GC w petli klatki)
const _boundsScratch = {
  viewLeft: -100,
  viewRight: 2020,
  viewTop: -100,
  viewBottom: 2500
};

function getArena2RenderBounds(ctx, camera) {
  const canvasW = (ctx.canvas && ctx.canvas.width) || (typeof window !== 'undefined' ? window.innerWidth : 1920);
  const canvasH = (ctx.canvas && ctx.canvas.height) || (typeof window !== 'undefined' ? window.innerHeight : 1080);
  const camZoom = (camera && camera.zoom) ? camera.zoom : 1;
  const camX = (camera && typeof camera.x === 'number') ? camera.x : 0;
  const camY = (camera && typeof camera.y === 'number') ? camera.y : 0;
  const viewW = (camera && typeof camera.viewWidth === 'number' && camera.viewWidth > 0) ? camera.viewWidth : (canvasW / camZoom);
  const viewH = (camera && typeof camera.viewHeight === 'number' && camera.viewHeight > 0) ? camera.viewHeight : (canvasH / camZoom);
  _boundsScratch.viewLeft = camX - 120;
  _boundsScratch.viewRight = camX + viewW + 120;
  _boundsScratch.viewTop = camY - 120;
  _boundsScratch.viewBottom = camY + viewH + 120;
  return _boundsScratch;
}

function isRectVisible(x, y, w, h, b) {
  return (x + w >= b.viewLeft && x <= b.viewRight && y + h >= b.viewTop && y <= b.viewBottom);
}

// =========================================================================
// WARSTWA 1: RURY WSPORCZE TLA (bgRisers, szer. 48 px, ZERO kolizji)
// =========================================================================
function drawLabyrinthBgRisers(ctx, risers, b) {
  for (let i = 0; i < risers.length; i++) {
    const r = risers[i];
    if (!isRectVisible(r.x, r.y, r.w, r.h, b)) continue;

    ctx.fillStyle = '#151e1b';
    ctx.fillRect(r.x, r.y, r.w, r.h);
    ctx.fillStyle = '#1f2b27';
    ctx.fillRect(r.x + 8, r.y, 12, r.h);
    ctx.fillStyle = '#0f1614';
    ctx.fillRect(r.x + r.w - 10, r.y, 10, r.h);

    ctx.strokeStyle = '#26342f';
    ctx.lineWidth = 1.4;
    ctx.strokeRect(r.x + 0.5, r.y + 0.5, r.w - 1, r.h - 1);

    // Pasy zaciskowe co 180 px wzdluz rury wsporczej
    const startY = Math.max(r.y + 40, Math.floor(b.viewTop / 180) * 180);
    const endY = Math.min(r.y + r.h - 14, b.viewBottom);
    ctx.fillStyle = '#283631';
    for (let cy = startY; cy < endY; cy += 180) {
      ctx.fillRect(r.x - 3, cy, r.w + 6, 10);
      ctx.fillStyle = '#111916';
      ctx.fillRect(r.x - 3, cy + 8, r.w + 6, 3);
      ctx.fillStyle = '#283631';
    }
  }
}

// =========================================================================
// WARSTWA 2: WNETRZA 6 TUNELI-SKROTOW (ciemny korytarz 136 px wys.)
// =========================================================================
function drawLabyrinthTunnelInteriors(ctx, tunnels, b) {
  for (let i = 0; i < tunnels.length; i++) {
    const t = tunnels[i];
    if (!isRectVisible(t.x, t.y, t.w, t.h, b)) continue;

    const shell = t.shellThickness || 32;
    const innerY = t.y + shell;
    const innerH = t.interiorHeight || (t.h - shell * 2);

    ctx.fillStyle = 'rgba(10, 16, 14, 0.86)';
    ctx.fillRect(t.x, innerY, t.w, innerH);

    // Wewnetrzne wregi techniczne co 110 px
    ctx.fillStyle = '#182420';
    for (let rx = t.x + 36; rx < t.x + t.w - 24; rx += 110) {
      ctx.fillRect(rx, innerY + 4, 10, innerH - 8);
      ctx.fillStyle = '#24352f';
      ctx.fillRect(rx + 2, innerY + 6, 3, innerH - 12);
      ctx.fillStyle = '#182420';
    }

    // Dolna prowadnica podlogowa wewnatrz tunelu oraz przytlumione lampy sufitowe
    ctx.fillStyle = '#1c2a25';
    ctx.fillRect(t.x, innerY + innerH - 10, t.w, 10);
    ctx.fillStyle = 'rgba(78, 168, 116, 0.14)';
    for (let lx = t.x + 68; lx < t.x + t.w - 50; lx += 160) {
      ctx.fillRect(lx, innerY + 4, 28, 5);
    }

    // Otwor wlazu w kolorze wnetrza (160 px)
    const hatch = t.hatch;
    if (hatch) {
      const hy = (hatch.side === 'top') ? t.y : (t.y + t.h - shell);
      ctx.fillStyle = 'rgba(10, 16, 14, 0.72)';
      ctx.fillRect(hatch.x, hy, hatch.w, shell);
    }
  }
}

// =========================================================================
// WARSTWA 3: PANCERNE OBUDOWY TUNELI (32 px z otwartymi wlazami 160 px)
// =========================================================================
function drawTunnelPlate(ctx, x, y, w, h) {
  if (w <= 0 || h <= 0) return;
  ctx.fillStyle = '#2a3632';
  ctx.fillRect(x, y, w, h);
  ctx.fillStyle = '#3f514b';
  ctx.fillRect(x, y, w, 6);
  ctx.fillStyle = '#171f1c';
  ctx.fillRect(x, y + h - 7, w, 7);

  ctx.strokeStyle = '#4e635c';
  ctx.lineWidth = 1.6;
  ctx.strokeRect(x + 0.5, y + 0.5, w - 1, h - 1);

  ctx.fillStyle = '#5d736b';
  for (let rx = x + 14; rx < x + w - 10; rx += 44) {
    ctx.fillRect(rx, y + 12, 4, 4);
  }
}

function drawHatchMarkerCollar(ctx, hx, hy, shell) {
  ctx.fillStyle = '#b45309';
  ctx.fillRect(hx - 6, hy, 6, shell);
  ctx.fillStyle = '#f59e0b';
  ctx.fillRect(hx - 4, hy + 4, 2, shell - 8);
}

function drawLabyrinthTunnelShells(ctx, tunnels, b) {
  for (let i = 0; i < tunnels.length; i++) {
    const t = tunnels[i];
    if (!isRectVisible(t.x, t.y, t.w, t.h, b)) continue;

    const shell = t.shellThickness || 32;
    const botY = t.y + t.h - shell;
    const hatch = t.hatch;
    const hLeftW = hatch.x - t.x;
    const hRightX = hatch.x + hatch.w;
    const hRightW = (t.x + t.w) - hRightX;

    if (hatch.side === 'top') {
      drawTunnelPlate(ctx, t.x, t.y, hLeftW, shell);
      drawTunnelPlate(ctx, hRightX, t.y, hRightW, shell);
      drawTunnelPlate(ctx, t.x, botY, t.w, shell);
      drawHatchMarkerCollar(ctx, hatch.x, t.y, shell);
      drawHatchMarkerCollar(ctx, hRightX + 6, t.y, shell);
    } else {
      drawTunnelPlate(ctx, t.x, t.y, t.w, shell);
      drawTunnelPlate(ctx, t.x, botY, hLeftW, shell);
      drawTunnelPlate(ctx, hRightX, botY, hRightW, shell);
      drawHatchMarkerCollar(ctx, hatch.x, botY, shell);
      drawHatchMarkerCollar(ctx, hRightX + 6, botY, shell);
    }
  }
}

// =========================================================================
// WARSTWA 4: PODLOGA (FLOOR) ORAZ RURY CIAGOW A-H (56 px)
// =========================================================================
function drawLabyrinthPipesAndFloor(ctx, pipes, b) {
  for (let i = 0; i < pipes.length; i++) {
    const p = pipes[i];
    if (!isRectVisible(p.x, p.y, p.w, p.h, b)) continue;

    if (p.kind === 'floor') {
      const fx = Math.max(0, Math.floor(b.viewLeft));
      const fw = Math.min(WORLD_W, Math.ceil(b.viewRight)) - fx;
      if (fw <= 0) continue;

      ctx.fillStyle = '#1b2421';
      ctx.fillRect(fx, p.y, fw, p.h);
      ctx.fillStyle = '#33423d';
      ctx.fillRect(fx, p.y, fw, 10);
      ctx.fillStyle = '#485b54';
      ctx.fillRect(fx, p.y, fw, 3);
      ctx.fillStyle = '#111815';
      ctx.fillRect(fx, p.y + 10, fw, 5);

      const startTick = Math.floor(fx / 120) * 120;
      ctx.fillStyle = '#283530';
      for (let tx = startTick; tx < fx + fw; tx += 120) {
        ctx.fillRect(tx, p.y + 18, 4, p.h - 22);
      }
      continue;
    }

    if (p.kind === 'pipe_v') {
      ctx.fillStyle = '#25312d';
      ctx.fillRect(p.x, p.y, p.w, p.h);
      ctx.fillStyle = '#3c4e48';
      ctx.fillRect(p.x + 5, p.y, 12, p.h);
      ctx.fillStyle = '#536a62';
      ctx.fillRect(p.x + 8, p.y, 4, p.h);
      ctx.fillStyle = '#151d1a';
      ctx.fillRect(p.x + p.w - 13, p.y, 13, p.h);
      ctx.strokeStyle = '#4c5f58';
      ctx.lineWidth = 1.5;
      ctx.strokeRect(p.x + 0.5, p.y + 0.5, p.w - 1, p.h - 1);

      ctx.fillStyle = '#1b2421';
      for (let sy = p.y + 90; sy < p.y + p.h - 20; sy += 160) {
        ctx.fillRect(p.x - 2, sy, p.w + 4, 6);
        ctx.fillStyle = '#455952';
        ctx.fillRect(p.x - 2, sy + 1, p.w + 4, 2);
        ctx.fillStyle = '#1b2421';
      }
    } else {
      ctx.fillStyle = '#25312d';
      ctx.fillRect(p.x, p.y, p.w, p.h);
      ctx.fillStyle = '#3c4e48';
      ctx.fillRect(p.x, p.y + 5, p.w, 12);
      ctx.fillStyle = '#536a62';
      ctx.fillRect(p.x, p.y + 8, p.w, 4);
      ctx.fillStyle = '#151d1a';
      ctx.fillRect(p.x, p.y + p.h - 13, p.w, 13);
      ctx.strokeStyle = '#4c5f58';
      ctx.lineWidth = 1.5;
      ctx.strokeRect(p.x + 0.5, p.y + 0.5, p.w - 1, p.h - 1);

      ctx.fillStyle = '#1b2421';
      for (let sx = p.x + 120; sx < p.x + p.w - 30; sx += 180) {
        ctx.fillRect(sx, p.y - 2, 6, p.h + 4);
        ctx.fillStyle = '#455952';
        ctx.fillRect(sx + 1, p.y - 2, 2, p.h + 4);
        ctx.fillStyle = '#1b2421';
      }
    }
  }
}

// =========================================================================
// WARSTWA 5: ZLACZKI (KOLANKA, TROJNIKI, KOLNIERZE flange_bg 56x56 px)
// =========================================================================
function drawLabyrinthFittings(ctx, fittings, b) {
  for (let i = 0; i < fittings.length; i++) {
    const f = fittings[i];
    if (!isRectVisible(f.x - 6, f.y - 6, f.w + 12, f.h + 12, b)) continue;

    if (f.kind === 'flange_bg') {
      ctx.fillStyle = '#1e2824';
      ctx.fillRect(f.x, f.y, f.w, f.h);
      ctx.fillStyle = '#31403b';
      ctx.fillRect(f.x + 6, f.y + 6, f.w - 12, f.h - 12);
      ctx.strokeStyle = '#4a5e56';
      ctx.lineWidth = 1.6;
      ctx.strokeRect(f.x + 1, f.y + 1, f.w - 2, f.h - 2);

      // Sruby mocujace kolnierza
      ctx.fillStyle = '#6c8279';
      ctx.fillRect(f.x + 6, f.y + 6, 4, 4);
      ctx.fillRect(f.x + f.w - 10, f.y + 6, 4, 4);
      ctx.fillRect(f.x + 6, f.y + f.h - 10, 4, 4);
      ctx.fillRect(f.x + f.w - 10, f.y + f.h - 10, 4, 4);
      continue;
    }

    // Korpus kolanka / trojnika
    ctx.fillStyle = '#2d3b36';
    ctx.fillRect(f.x, f.y, f.w, f.h);
    ctx.fillStyle = '#42554e';
    ctx.fillRect(f.x + 5, f.y + 5, 16, 16);
    ctx.fillStyle = '#171f1c';
    ctx.fillRect(f.x + 5, f.y + f.h - 12, f.w - 10, 8);

    ctx.strokeStyle = '#566b63';
    ctx.lineWidth = 1.8;
    ctx.strokeRect(f.x + 0.5, f.y + 0.5, f.w - 1, f.h - 1);

    // Zewnetrzne wargi kolnierzy w zaleznosci od orientacji polaczenia
    ctx.fillStyle = '#3a4b45';
    if (f.kind === 'elbow') {
      if (f.dir === 'TR') {
        ctx.fillRect(f.x - 3, f.y + 4, 6, f.h - 8);
        ctx.fillRect(f.x + 4, f.y + f.h - 3, f.w - 8, 6);
      } else if (f.dir === 'BL') {
        ctx.fillRect(f.x + 4, f.y - 3, f.w - 8, 6);
        ctx.fillRect(f.x + f.w - 3, f.y + 4, 6, f.h - 8);
      } else if (f.dir === 'TL') {
        ctx.fillRect(f.x + f.w - 3, f.y + 4, 6, f.h - 8);
        ctx.fillRect(f.x + 4, f.y + f.h - 3, f.w - 8, 6);
      } else {
        ctx.fillRect(f.x - 3, f.y + 4, 6, f.h - 8);
        ctx.fillRect(f.x + 4, f.y - 3, f.w - 8, 6);
      }
      ctx.fillStyle = '#18201d';
      ctx.fillRect(f.x + 16, f.y + 16, f.w - 32, f.h - 32);
    } else if (f.dir === 'T_RIGHT') {
      ctx.fillRect(f.x + 4, f.y - 3, f.w - 8, 6);
      ctx.fillRect(f.x + 4, f.y + f.h - 3, f.w - 8, 6);
      ctx.fillRect(f.x + f.w - 3, f.y + 4, 6, f.h - 8);
      ctx.fillStyle = '#6c8279';
      ctx.fillRect(f.x + f.w * 0.5 - 5, f.y + f.h * 0.5 - 5, 10, 10);
    } else {
      ctx.fillRect(f.x - 3, f.y + 4, 6, f.h - 8);
      ctx.fillRect(f.x + f.w - 3, f.y + 4, 6, f.h - 8);
      ctx.fillRect(f.x + 4, f.y + f.h - 3, f.w - 8, 6);
      ctx.fillStyle = '#6c8279';
      ctx.fillRect(f.x + f.w * 0.5 - 5, f.y + f.h * 0.5 - 5, 10, 10);
    }
  }
}

// =========================================================================
// WARSTWA 5B: PODGLAD STREF DZIALANIA ZAWOROW (targetEffect, PRZED POSTACIAMI)
// =========================================================================
function drawLabyrinthTargetEffectZones(ctx, valveStates, b) {
  ctx.save();
  try {
    for (let i = 0; i < valveStates.length; i++) {
      const v = valveStates[i];
      const eff = v.targetEffect;
      if (!eff || !isRectVisible(eff.x, eff.y, eff.w, eff.h, b)) continue;

      const isAir = (eff.type === 'air_h' || eff.type === 'air_v');
      const col = isAir ? '#2dd4bf' : '#a3e635';

      if (v.isOn) {
        ctx.globalAlpha = 0.18;
        ctx.fillStyle = col;
        ctx.fillRect(eff.x, eff.y, eff.w, eff.h);

        ctx.globalAlpha = 0.55;
        ctx.strokeStyle = col;
        ctx.lineWidth = 2.0;
        ctx.strokeRect(eff.x + 1, eff.y + 1, eff.w - 2, eff.h - 2);
      } else {
        ctx.globalAlpha = 0.22;
        ctx.strokeStyle = col;
        ctx.lineWidth = 1.5;
        ctx.strokeRect(eff.x + 0.5, eff.y + 0.5, eff.w - 1, eff.h - 1);
      }
    }
    ctx.globalAlpha = 1.0;
  } finally {
    ctx.restore();
  }
}

// =========================================================================
// WARSTWA 6: STRZELANE OBUDOWY ZAWOROW V1-V5 (88x48 px, OFF/ON + COOLDOWN)
// =========================================================================
function drawLabyrinthValves(ctx, valveStates, b) {
  for (let i = 0; i < valveStates.length; i++) {
    const v = valveStates[i];
    if (!isRectVisible(v.x - 8, v.y - 24, v.w + 16, v.h + 32, b)) continue;

    const isOn = !!v.isOn;
    const isFlashing = v.flashTimer > 0;

    // Pancerz korpusu zaworu (88x48 px)
    ctx.fillStyle = '#26322e';
    ctx.fillRect(v.x, v.y, v.w, v.h);
    ctx.fillStyle = '#3b4c46';
    ctx.fillRect(v.x + 2, v.y + 2, v.w - 4, 8);
    ctx.fillStyle = '#151c19';
    ctx.fillRect(v.x + 2, v.y + v.h - 8, v.w - 4, 6);

    ctx.strokeStyle = isFlashing ? '#a7f3d0' : (isOn ? '#2dd4bf' : '#546961');
    ctx.lineWidth = isFlashing ? 2.5 : 1.6;
    ctx.strokeRect(v.x + 0.5, v.y + 0.5, v.w - 1, v.h - 1);

    // Wneka kola zaworowego + pokretlo ze stanem OFF (czerwien/bursztyn) / ON (szmaragd/cyjan)
    const cx = v.x + v.w * 0.5;
    const cy = v.y + v.h * 0.48;
    ctx.fillStyle = '#101714';
    ctx.fillRect(cx - 26, cy - 13, 52, 26);

    ctx.strokeStyle = isOn ? '#10b981' : '#b91c1c';
    ctx.lineWidth = 3.2;
    ctx.beginPath();
    ctx.arc(cx, cy, 10, 0, Math.PI * 2);
    ctx.stroke();

    ctx.strokeStyle = isOn ? '#2dd4bf' : '#ef4444';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    if (isOn) {
      ctx.moveTo(cx - 6.5, cy - 6.5);
      ctx.lineTo(cx + 6.5, cy + 6.5);
      ctx.moveTo(cx - 6.5, cy + 6.5);
      ctx.lineTo(cx + 6.5, cy - 6.5);
    } else {
      ctx.moveTo(cx - 9, cy);
      ctx.lineTo(cx + 9, cy);
      ctx.moveTo(cx, cy - 9);
      ctx.lineTo(cx, cy + 9);
    }
    ctx.stroke();

    // Lewa lampka stanu OFF/ON oraz prawa kontrolka gotowosci
    ctx.fillStyle = isOn ? '#22c55e' : '#ef4444';
    ctx.fillRect(v.x + 6, v.y + 12, 8, 6);
    ctx.fillStyle = v.cooldown > 0 ? '#f59e0b' : (isOn ? '#2dd4bf' : '#6c8279');
    ctx.fillRect(v.x + v.w - 14, v.y + 12, 8, 6);

    // Pasek postepu cooldown (3 px u dolu obudowy)
    if (v.cooldown > 0) {
      const cdDur = v.toggleCooldown || 1.5;
      const ratio = Math.max(0, Math.min(1, v.cooldown / cdDur));
      ctx.fillStyle = '#0a100e';
      ctx.fillRect(v.x + 4, v.y + v.h - 5, v.w - 8, 3);
      ctx.fillStyle = '#f59e0b';
      ctx.fillRect(v.x + 4, v.y + v.h - 5, (v.w - 8) * ratio, 3);
    }

    ctx.font = '900 10px monospace';
    ctx.fillStyle = isOn ? '#2dd4bf' : '#f87171';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'bottom';
    ctx.fillText(isOn ? `${v.id} ON` : `${v.id} OFF`, cx, v.y - 3);
  }
}

// =========================================================================
// GLOWNY KOORDYNATOR RENDERU ARCHITEKTURY V6 (PRZED POSTACIAMI)
// =========================================================================
export function drawArena2Architecture(ctx, camera) {
  if (!ctx) return;
  ctx.save();
  try {
    ctx.globalAlpha = 1.0;
    const b = getArena2RenderBounds(ctx, camera);

    drawLabyrinthBgRisers(ctx, ARENA_2_LABYRINTH_V6.bgRisers, b);
    drawLabyrinthTunnelInteriors(ctx, ARENA_2_LABYRINTH_V6.tunnels, b);
    drawLabyrinthTargetEffectZones(ctx, ARENA_2_VALVE_STATES, b);
    drawLabyrinthTunnelShells(ctx, ARENA_2_LABYRINTH_V6.tunnels, b);
    drawLabyrinthPipesAndFloor(ctx, ARENA_2_LABYRINTH_V6.pipes, b);
    drawLabyrinthFittings(ctx, ARENA_2_LABYRINTH_V6.fittings, b);
    drawLabyrinthValves(ctx, ARENA_2_VALVE_STATES, b);
  } finally {
    ctx.restore();
  }
}

export function drawArena2Foreground(ctx, camera) {
  if (!ctx) return;
  if (typeof ACID_SURGE_SYSTEM !== 'undefined' && ACID_SURGE_SYSTEM.disabled) return;
  ctx.save();
  ctx.restore();
}

export function drawArena2Geometry(ctx, camera) {
  drawArena2Architecture(ctx, camera);
  drawArena2Foreground(ctx, camera);
}

export function renderPandoraTerrain(ctx, camera) {
  drawArena2Geometry(ctx, camera);
}

// =========================================================================
// STUBY KOMPATYBILNOSCI WSTECZNEJ (0 ALOKACJI, 0 OPERACJI GPU)
// =========================================================================
export function drawAcidLevel() {}
export function drawAcidLake() {}
export function drawAcidFlotsam() {}
export function drawAcidUpwardUnderglow() {}
export function drawPlatformRimLighting() {}
export function drawToxicVaporMotes() {}
export function drawAcidSurfaceBubbles() {}
export function drawAcidSurgeWarningBanner() {}
export function drawTurbineWindChimney() {}
export function drawDockSteamGeysers() {}
export function drawAcidDrainVortex() {}
export function drawNearSurfaceAcidSteam() {}
export function drawAcidDeathEffects() {}
