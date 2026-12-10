// =========================================================================
// ARENAS/ARENA2/RENDERER.JS - RENDEROWANIE 2D LABIRYNTU V6 (WARIANT B)
// Kolejnosc warstw PRZED postaciami (drawArena2Architecture):
//   bgRisers (48px) -> cienie wlotow/wlazow T1-T6 -> strefy non-air_h ->
//   rury 56px + podloga -> zlacza (kolanka/trojniki/flange_bg) -> zawory V1-V5
// Kolejnosc warstw NAD postaciami (drawArena2Foreground):
//   zamkniete nieprzezroczyste rury T1-T6 (wlazy 160px) -> strefy air_h (V1/V4) ->
//   rentgen wylacznie dla lokalnego gracza w obrebie T1-T6
// ZERO ctx.clip(), ZERO createPattern(), ZERO gradients, ZERO shadowBlur,
// ZERO filter, ZERO gCO!='source-over', ZERO alokacji GC, ZERO EMOJIS.
// =========================================================================

import {
  ARENA_2_CONFIG,
  ARENA_2_LABYRINTH_V6
} from './layout.js';
import {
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
// WARSTWA 2: CIENIE WLOTOW I WLAZOW 160 PX (POD POSTACIAMI)
// Zamkniete korpusy tuneli T1-T6 rysuja sie nad postaciami w warstwie foreground.
// =========================================================================
function drawLabyrinthTunnelEntranceShadows(ctx, tunnels, b) {
  for (let i = 0; i < tunnels.length; i++) {
    const t = tunnels[i];
    if (!isRectVisible(t.x - 8, t.y, t.w + 16, t.h, b)) continue;

    const shell = t.shellThickness || 32;
    const innerY = t.y + shell;
    const innerH = t.interiorHeight || (t.h - shell * 2);

    // Subtelny cien glebi przy lewym i prawym wlocie tunelu
    ctx.fillStyle = 'rgba(8, 13, 11, 0.72)';
    ctx.fillRect(t.x - 4, innerY, 20, innerH);
    ctx.fillRect(t.x + t.w - 16, innerY, 20, innerH);

    // Cien glebi za otwartym wlazem 160 px
    const hatch = t.hatch;
    if (hatch) {
      const hy = (hatch.side === 'top') ? t.y : (t.y + t.h - shell);
      ctx.fillStyle = 'rgba(8, 13, 11, 0.68)';
      ctx.fillRect(hatch.x, hy, hatch.w, shell);
      const recessY = (hatch.side === 'top') ? innerY : (innerY + innerH - 14);
      ctx.fillStyle = 'rgba(8, 13, 11, 0.42)';
      ctx.fillRect(hatch.x + 2, recessY, hatch.w - 4, 14);
    }
  }
}

// =========================================================================
// WARSTWA FOREGROUND TUNELI: PANCERZ ZAMKNIETYCH RUR T1-T6 (100% NIEPRZEZROCZYSTY)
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

function drawTunnelInletFlange(ctx, fx, fy, fh) {
  ctx.fillStyle = '#1e2824';
  ctx.fillRect(fx, fy, 14, fh);
  ctx.fillStyle = '#364741';
  ctx.fillRect(fx + 2, fy + 2, 5, fh - 4);
  ctx.fillStyle = '#121816';
  ctx.fillRect(fx + 10, fy + 2, 4, fh - 4);
  ctx.strokeStyle = '#4e635c';
  ctx.lineWidth = 1.6;
  ctx.strokeRect(fx + 0.5, fy + 0.5, 13, fh - 1);

  ctx.fillStyle = '#6c8279';
  for (let by = fy + 14; by < fy + fh - 12; by += 36) {
    ctx.fillRect(fx + 5, by, 4, 4);
  }
}

function drawLabyrinthClosedTunnelsForeground(ctx, tunnels, b) {
  ctx.globalAlpha = 1.0;
  for (let i = 0; i < tunnels.length; i++) {
    const t = tunnels[i];
    if (!isRectVisible(t.x - 6, t.y - 6, t.w + 12, t.h + 12, b)) continue;

    const shell = t.shellThickness || 32;
    const innerY = t.y + shell;
    const innerH = t.interiorHeight || (t.h - shell * 2);
    const botY = t.y + t.h - shell;
    const hatch = t.hatch;
    const hLeftW = hatch.x - t.x;
    const hRightX = hatch.x + hatch.w;
    const hRightW = (t.x + t.w) - hRightX;

    // 1. W 100% nieprzezroczysty korpus stalowy zakrywajacy caly pas wewnetrzny (136 px)
    ctx.fillStyle = '#24302c';
    ctx.fillRect(t.x, innerY, t.w, innerH);

    // Pasy cieniowania 2.5D imitujace walcowata bryle rury (bez gradientow)
    ctx.fillStyle = '#31403b';
    ctx.fillRect(t.x, innerY + 4, t.w, 24);
    ctx.fillStyle = '#40534d';
    ctx.fillRect(t.x, innerY + 10, t.w, 10);
    ctx.fillStyle = '#516860';
    ctx.fillRect(t.x, innerY + 12, t.w, 3);
    ctx.fillStyle = '#1b2421';
    ctx.fillRect(t.x, innerY + innerH - 34, t.w, 20);
    ctx.fillStyle = '#121816';
    ctx.fillRect(t.x, innerY + innerH - 14, t.w, 14);

    // Pionowe zebra / laczenia sekcji co 120 px
    for (let rx = t.x + 110; rx < t.x + t.w - 30; rx += 120) {
      ctx.fillStyle = '#141c19';
      ctx.fillRect(rx, innerY, 4, innerH);
      ctx.fillStyle = '#3c4e48';
      ctx.fillRect(rx + 4, innerY + 2, 3, innerH - 4);
      ctx.fillStyle = '#5d736b';
      ctx.fillRect(rx + 4, innerY + 18, 3, 3);
      ctx.fillRect(rx + 4, innerY + innerH * 0.5 - 2, 3, 3);
      ctx.fillRect(rx + 4, innerY + innerH - 22, 3, 3);
    }

    ctx.strokeStyle = '#3c4e48';
    ctx.lineWidth = 1.5;
    ctx.strokeRect(t.x + 0.5, innerY + 0.5, t.w - 1, innerH - 1);

    // 2. Scianki gorna i dolna (32 px) z pozostawieniem otwartej przerwy na wlaz 160 px
    if (hatch.side === 'top') {
      drawTunnelPlate(ctx, t.x, t.y, hLeftW, shell);
      drawTunnelPlate(ctx, hRightX, t.y, hRightW, shell);
      drawTunnelPlate(ctx, t.x, botY, t.w, shell);
      drawHatchMarkerCollar(ctx, hatch.x, t.y, shell);
      drawHatchMarkerCollar(ctx, hRightX + 6, t.y, shell);

      // Obrecz progu wlazu na gornej krawedzi korpusu (nie zaslania otworu 160 px)
      ctx.fillStyle = '#4e635c';
      ctx.fillRect(hatch.x - 4, innerY, hatch.w + 8, 6);
      ctx.fillStyle = '#d97706';
      ctx.fillRect(hatch.x - 2, innerY, 18, 4);
      ctx.fillRect(hRightX - 16, innerY, 18, 4);
    } else {
      drawTunnelPlate(ctx, t.x, t.y, t.w, shell);
      drawTunnelPlate(ctx, t.x, botY, hLeftW, shell);
      drawTunnelPlate(ctx, hRightX, botY, hRightW, shell);
      drawHatchMarkerCollar(ctx, hatch.x, botY, shell);
      drawHatchMarkerCollar(ctx, hRightX + 6, botY, shell);

      // Obrecz progu wlazu na dolnej krawedzi korpusu (nie zaslania otworu 160 px)
      ctx.fillStyle = '#4e635c';
      ctx.fillRect(hatch.x - 4, botY - 6, hatch.w + 8, 6);
      ctx.fillStyle = '#d97706';
      ctx.fillRect(hatch.x - 2, botY - 4, 18, 4);
      ctx.fillRect(hRightX - 16, botY - 4, 18, 4);
    }

    // 3. Masywne kolnierze na lewym i prawym wlocie rury
    drawTunnelInletFlange(ctx, t.x, t.y - 3, t.h + 6);
    drawTunnelInletFlange(ctx, t.x + t.w - 14, t.y - 3, t.h + 6);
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
// Strefy poziomego ciagu (air_h dla V1/V4) przeniesiono nad zamknieta rure (foreground).
// =========================================================================
function drawLabyrinthTargetEffectZones(ctx, valveStates, b) {
  ctx.save();
  try {
    for (let i = 0; i < valveStates.length; i++) {
      const v = valveStates[i];
      const eff = v.targetEffect;
      if (!eff || eff.type === 'air_h' || !isRectVisible(eff.x, eff.y, eff.w, eff.h, b)) continue;

      const isAir = (eff.type === 'air_v');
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
// WARSTWA FOREGROUND STREF CIAGU POZIOMEGO (air_h dla V1/V4 nad T1/T5)
// =========================================================================
function drawLabyrinthForegroundAirZones(ctx, valveStates, b) {
  for (let i = 0; i < valveStates.length; i++) {
    const v = valveStates[i];
    const eff = v.targetEffect;
    if (!eff || eff.type !== 'air_h' || !isRectVisible(eff.x, eff.y, eff.w, eff.h, b)) continue;

    if (v.isOn) {
      ctx.globalAlpha = 0.14;
      ctx.fillStyle = '#2dd4bf';
      ctx.fillRect(eff.x, eff.y, eff.w, eff.h);

      ctx.globalAlpha = 0.58;
      ctx.strokeStyle = '#2dd4bf';
      ctx.lineWidth = 1.8;
      ctx.strokeRect(eff.x + 1, eff.y + 1, eff.w - 2, eff.h - 2);

      // Paski wskazujace aktywny ciag poziomy na pancerzu zamknietej rury
      ctx.globalAlpha = 0.48;
      ctx.fillStyle = '#5eead4';
      const laneTopY = eff.y + 30;
      const laneBotY = eff.y + eff.h - 36;
      for (let sx = eff.x + 18; sx < eff.x + eff.w - 42; sx += 72) {
        ctx.fillRect(sx, laneTopY, 34, 4);
        ctx.fillRect(sx + 16, laneBotY, 34, 4);
      }
    } else {
      ctx.globalAlpha = 0.20;
      ctx.strokeStyle = '#2dd4bf';
      ctx.lineWidth = 1.4;
      ctx.strokeRect(eff.x + 0.5, eff.y + 0.5, eff.w - 1, eff.h - 1);
    }
  }
  ctx.globalAlpha = 1.0;
}

// =========================================================================
// RENTGEN / KONTUR SKANERA WYLACZNIE DLA LOKALNEGO GRACZA W T1-T6
// =========================================================================
export function isEntityInsideArena2Tunnel(entity, tunnels = ARENA_2_LABYRINTH_V6.tunnels) {
  if (!entity || !tunnels) return false;
  if (typeof entity.x !== 'number' || typeof entity.y !== 'number') return false;
  const pw = entity.w || 24;
  const ph = (entity.staggerTimer > 0)
    ? 15
    : (entity.isProne ? (entity.hitboxHeight || 26) : (entity.h || 70));
  const px = entity.x;
  const py = entity.y;

  for (let i = 0; i < tunnels.length; i++) {
    const t = tunnels[i];
    if (px + pw > t.x && px < t.x + t.w && py + ph > t.y && py < t.y + t.h) {
      return true;
    }
  }
  return false;
}

export function shouldRenderTunnelXrayForEntity(entity, localPlayerRef, tunnels = ARENA_2_LABYRINTH_V6.tunnels) {
  if (!entity) return false;
  if (entity.isBot || entity.isRemote || entity.isZombie) return false;
  if (entity.isDead || entity.dead) return false;
  if (typeof entity.hp === 'number' && entity.hp <= 0) return false;

  const ref = localPlayerRef !== undefined
    ? localPlayerRef
    : ((typeof window !== 'undefined' && window.player) ? window.player : null);
  if (ref && entity !== ref) return false;

  return isEntityInsideArena2Tunnel(entity, tunnels);
}

function resolveLocalPlayerForTunnelXray(localPlayerOverride) {
  if (localPlayerOverride) return localPlayerOverride;
  if (typeof window !== 'undefined' && window.player) return window.player;
  return null;
}

function drawLocalPlayerTunnelXray(ctx, lp) {
  const pw = lp.w || 24;
  const rawH = (lp.staggerTimer > 0)
    ? 15
    : (lp.isProne ? (lp.hitboxHeight || 26) : (lp.h || 70));
  const py = lp.y;
  const feetY = py + rawH;
  const visH = (lp.isCrouching && !lp.isProne) ? (lp.hitboxHeight || 45) : rawH;
  const topY = feetY - visH;
  const cx = lp.x + pw * 0.5;
  const fDir = (lp.facing < 0) ? -1 : 1;

  const isPronePose = !!(lp.isProne || lp.staggerTimer > 0);
  const torsoCy = isPronePose ? (topY + visH * 0.45) : (topY + visH * 0.38);

  // Wyznaczenie kierunku celowania broni (aimAngle -> aimX/aimY -> facing)
  let aimAngle;
  if (typeof lp.aimAngle === 'number' && Number.isFinite(lp.aimAngle)) {
    aimAngle = lp.aimAngle;
  } else if (
    typeof lp.aimX === 'number' && Number.isFinite(lp.aimX) &&
    typeof lp.aimY === 'number' && Number.isFinite(lp.aimY)
  ) {
    aimAngle = Math.atan2(lp.aimY - torsoCy, lp.aimX - cx);
  } else {
    aimAngle = (fDir < 0) ? Math.PI : 0;
  }

  ctx.save();
  try {
    if (isPronePose) {
      const headX = cx + fDir * 12;
      const headY = topY + 9;
      const headR = 5.5;
      const torsoX = cx - 12;
      const torsoY = topY + 8;
      const torsoW = 24;
      const torsoH = 10;

      // Polprzezroczyste ciemno-cyjanowe wypelnienie sylwetki
      ctx.globalAlpha = 0.25;
      ctx.fillStyle = '#22d3ee';
      ctx.beginPath();
      ctx.arc(headX, headY, headR, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillRect(torsoX, torsoY, torsoW, torsoH);
      ctx.fillRect(cx - fDir * 22, topY + 11, 10, 5);

      // Jasny kontur skanera
      ctx.globalAlpha = 0.9;
      ctx.strokeStyle = '#67e8f9';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(headX, headY, headR, 0, Math.PI * 2);
      ctx.stroke();
      ctx.strokeRect(torsoX, torsoY, torsoW, torsoH);
      ctx.beginPath();
      ctx.moveTo(cx - fDir * 12, topY + 13);
      ctx.lineTo(cx - fDir * 22, topY + 14);
      ctx.stroke();
    } else {
      const headR = 6.5;
      const headX = cx;
      const headY = topY + headR + 1.5;
      const torsoTop = headY + headR + 1.5;
      const torsoH = Math.max(14, visH * 0.36);
      const torsoW = Math.max(14, pw * 0.66);
      const torsoX = cx - torsoW * 0.5;
      const hipY = torsoTop + torsoH;
      const legSpan = Math.max(4, feetY - hipY);
      const stride = Math.max(-5, Math.min(5, (lp.vx || 0) * 0.7));

      // 1. Polprzezroczyste ciemno-cyjanowe wypelnienie (glowa, tulow, nogi)
      ctx.globalAlpha = 0.25;
      ctx.fillStyle = '#22d3ee';
      ctx.beginPath();
      ctx.arc(headX, headY, headR, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillRect(torsoX, torsoTop, torsoW, torsoH);
      ctx.fillRect(cx - 5 + stride * 0.5, hipY, 4.5, legSpan);
      ctx.fillRect(cx + 0.5 - stride * 0.5, hipY, 4.5, legSpan);

      // 2. Jasny kontur obwodki skanera
      ctx.globalAlpha = 0.9;
      ctx.strokeStyle = '#67e8f9';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(headX, headY, headR, 0, Math.PI * 2);
      ctx.stroke();
      ctx.strokeRect(torsoX, torsoTop, torsoW, torsoH);
      ctx.beginPath();
      ctx.moveTo(cx - 3, hipY);
      ctx.lineTo(cx - 4 + stride, feetY);
      ctx.moveTo(cx + 3, hipY);
      ctx.lineTo(cx + 4 - stride, feetY);
      ctx.stroke();
    }

    // 3. Linia kierunku celowania broni (~38 px od srodka tulowia)
    const aimLen = 38;
    const aimEndX = cx + Math.cos(aimAngle) * aimLen;
    const aimEndY = torsoCy + Math.sin(aimAngle) * aimLen;
    ctx.globalAlpha = 0.9;
    ctx.strokeStyle = '#67e8f9';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(cx, torsoCy);
    ctx.lineTo(aimEndX, aimEndY);
    ctx.stroke();

    ctx.fillStyle = '#a5f3fc';
    ctx.fillRect(aimEndX - 2, aimEndY - 2, 4, 4);

    // 4. Wskaznik plomienia jetpacka, jesli lokalny gracz leci w tunelu
    const isJetpackActive = Boolean(
      lp.isJetpacking ||
      lp.jetpackActive ||
      lp.isThrusting ||
      (lp.rocketBoots && lp.rocketBoots.dashing)
    );
    if (isJetpackActive) {
      const packX = cx - fDir * (Math.max(14, pw * 0.66) * 0.5 + 3);
      const flameTopY = torsoCy + 4;
      ctx.globalAlpha = 0.9;
      ctx.fillStyle = '#fbbf24';
      ctx.beginPath();
      ctx.moveTo(packX - 3.5, flameTopY);
      ctx.lineTo(packX + 3.5, flameTopY);
      ctx.lineTo(packX, flameTopY + 13);
      ctx.closePath();
      ctx.fill();
      ctx.fillRect(cx - 5, feetY + 1, 10, 3);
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
    drawLabyrinthTunnelEntranceShadows(ctx, ARENA_2_LABYRINTH_V6.tunnels, b);
    drawLabyrinthTargetEffectZones(ctx, ARENA_2_VALVE_STATES, b);
    drawLabyrinthPipesAndFloor(ctx, ARENA_2_LABYRINTH_V6.pipes, b);
    drawLabyrinthFittings(ctx, ARENA_2_LABYRINTH_V6.fittings, b);
    drawLabyrinthValves(ctx, ARENA_2_VALVE_STATES, b);
  } finally {
    ctx.restore();
  }
}

export function drawArena2Foreground(ctx, camera, localPlayerOverride = null) {
  if (!ctx) return;
  ctx.save();
  try {
    ctx.globalAlpha = 1.0;
    const b = getArena2RenderBounds(ctx, camera);

    drawLabyrinthClosedTunnelsForeground(ctx, ARENA_2_LABYRINTH_V6.tunnels, b);
    drawLabyrinthForegroundAirZones(ctx, ARENA_2_VALVE_STATES, b);

    const lp = resolveLocalPlayerForTunnelXray(localPlayerOverride);
    if (shouldRenderTunnelXrayForEntity(lp, lp, ARENA_2_LABYRINTH_V6.tunnels)) {
      drawLocalPlayerTunnelXray(ctx, lp);
    }
  } finally {
    ctx.restore();
  }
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
