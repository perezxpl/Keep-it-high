// =========================================================================
// ARENAS/ARENA4/RENDERER.JS - RENDERER ARENY 4 (SEKTOR 04: PAS ORBITALNY)
// Odchudzony koordynator renderowania Canvas2D (Etap 1.6):
// - deleguje 2.5D smuge pasa asteroidow, gwiazdy, wstegi pylu, wielowarstwowa
//   rzeke z (0.08..0.85), szybki pyl i ogony 3 planetoid do ./beltBackground.js
// - deleguje wyprzedzane pelne bryly odlamkow do ./driftingAsteroids.js
// - rysuje organiczne przekroje (cutaway) 3 planetoid, silniki korekcyjne,
//   terminale, dziala, stozki katow celowania, pociski i smugi Railguna.
// ZERO shadowBlur > 0, ZERO gradientow, ZERO ctx.filter, ZERO alokacji w draw.
// ZERO EMOJIS.
// =========================================================================

import {
  ARENA_4_WORLD_W,
  ARENA_4_WORLD_H,
  ARENA_4_ABYSS_DEATH_Y
} from './layout.js';
import { planetoidStates } from './planetoidPhysics.js';
import {
  orbitalControlState,
  orbitalProjectiles,
  orbitalBeams
} from './planetoidStrike.js';
import {
  stepBeltBackground,
  initBeltTailBackdrop,
  drawScreenSpaceCosmos,
  drawBeltTailBackdrop,
  drawDepthBeltRiver,
  drawBackgroundSpaceDust,
  drawForegroundSpaceDust,
  drawPlanetoidFlightWakes,
  drawSpinDebris
} from './beltBackground.js';
import { drawDriftingAsteroids } from './driftingAsteroids.js';
import { arena4State } from './state.js';

const _dashArc = [8, 6];
const _dashRail = [6, 5];
const _dashEmpty = [];

let _fallbackTime = 0;

export function preloadArena4Backdrop() {
  // Wypieka raz bufor offscreen 512x288 z miekka smuga ogona pasa (bez grafik WebP/PNG)
  initBeltTailBackdrop();
}

export function getArena4LayerImages() {
  return null;
}

function getCurrentAnimTime() {
  const t = arena4State.animTime;
  if (Number.isFinite(t) && t > 0) return t;
  _fallbackTime += 1 / 60;
  return _fallbackTime;
}

/**
 * Warstwa tla: kosmos 2.5D z punktem zbiegu w prawym gornym rogu, miekka smuga ogona,
 * perspektywiczna rzeka 108 skal 2.5D, pyl niezalezny od kamery (parallax = 0),
 * strefa prozni, stozkowe ogony 3 planetoid, wyprzedzane bryly odlamkow oraz 3 planetoidy.
 * Wywolywana w przestrzeni ekranu PRZED applyCameraTransform().
 */
export function drawArena4Background(ctx, camera) {
  if (!ctx) return;
  const camX = (camera && Number.isFinite(camera.x)) ? camera.x : 0;
  const camY = (camera && Number.isFinite(camera.y)) ? camera.y : 0;
  const zoom = (camera && Number.isFinite(camera.zoom) && camera.zoom > 0) ? camera.zoom : 1;
  // Stabilny rozmiar ekranu niezalezny od camera.zoom (eliminuje skoki modulo gwiazd i tla)
  const screenW = ctx.canvas ? Math.max(1, ctx.canvas.clientWidth || ctx.canvas.width || 1280) : 1280;
  const screenH = ctx.canvas ? Math.max(1, ctx.canvas.clientHeight || ctx.canvas.height || 720) : 720;
  const camScreenW = (camera && Number.isFinite(camera.viewWidth) && camera.viewWidth > 0) ? Math.ceil(camera.viewWidth * zoom) : 0;
  const camScreenH = (camera && Number.isFinite(camera.viewHeight) && camera.viewHeight > 0) ? Math.ceil(camera.viewHeight * zoom) : 0;
  const fillW = Math.max(screenW, camScreenW, 1);
  const fillH = Math.max(screenH, camScreenH, 1);

  const nowTime = getCurrentAnimTime();
  stepBeltBackground(nowTime);

  ctx.save();
  ctx.shadowBlur = 0;

  // 1. Gleboki kosmos i stabilne gwiazdy (stala domena niezalezna od zoomu i screenShake)
  drawScreenSpaceCosmos(ctx, screenW, screenH, fillW, fillH, camX, camY, nowTime);

  // 2. Miekka smuga/ogon pylu 2.5D w prawy gorny rog (1x drawImage z offscreen 512x288)
  drawBeltTailBackdrop(ctx, screenW, screenH, camX, camY);

  // 3. Prawdziwy perspektywiczny strumien 108 skal 2.5D zbiezny do punktu zbiegu
  drawDepthBeltRiver(ctx, screenW, screenH, camX, camY);

  // 4. Pyl kosmiczny (parallax = 0, calkowicie odpiety od ruchu kamery, zoomu i screenShake)
  drawBackgroundSpaceDust(ctx, screenW, screenH);

  // 5. Przestrzen swiata (transformacja kamery wewnatrz tla)
  ctx.scale(zoom, zoom);
  ctx.translate(-camX, -camY);

  // Pas ostrzegawczy prozni na dole mapy
  ctx.fillStyle = 'rgba(239, 68, 68, 0.08)';
  ctx.fillRect(0, ARENA_4_ABYSS_DEATH_Y - 24, ARENA_4_WORLD_W, ARENA_4_WORLD_H - (ARENA_4_ABYSS_DEATH_Y - 24));
  ctx.strokeStyle = 'rgba(239, 68, 68, 0.45)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(60, ARENA_4_ABYSS_DEATH_Y);
  ctx.lineTo(ARENA_4_WORLD_W - 60, ARENA_4_ABYSS_DEATH_Y);
  ctx.stroke();

  // Graniczne bariery pola silowego (lewa / prawa)
  ctx.fillStyle = 'rgba(15, 23, 42, 0.85)';
  ctx.fillRect(0, 0, 60, ARENA_4_WORLD_H);
  ctx.fillRect(ARENA_4_WORLD_W - 60, 0, 60, ARENA_4_WORLD_H);
  ctx.strokeStyle = 'rgba(56, 189, 248, 0.42)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(60, 0);
  ctx.lineTo(60, ARENA_4_WORLD_H);
  ctx.moveTo(ARENA_4_WORLD_W - 60, 0);
  ctx.lineTo(ARENA_4_WORLD_W - 60, ARENA_4_WORLD_H);
  ctx.stroke();

  // Ogony 3 planetoid (odrywajace sie z prawej-gornej krawedzi ku +0.96, -0.28) + pyl z obrotu
  drawPlanetoidFlightWakes(ctx);
  drawSpinDebris(ctx);

  // Wyprzedzane, pelne bryly kolizyjne odlamkow (pula max 6)
  drawDriftingAsteroids(ctx, nowTime);

  // Organiczne przekroje 3 glownych planetoid (jaskinie, wregi, silniki korekcyjne, skala 1:1)
  drawPlanetoidCutawayBodies(ctx, nowTime);

  ctx.restore();
}

function drawMultiStageThrusterPlume(ctx, th, intensity, isBraking, nowTime, seedIdx) {
  const flicker = Math.sin(nowTime * 34 + seedIdx * 2.1) * 7 + Math.cos(nowTime * 57 + seedIdx) * 3.5;
  const baseLen = (isBraking ? 24 : 38) + intensity * (isBraking ? 44 : 78) + flicker;
  const fx = th.localX;
  const fy = th.localY + th.dirY * 7;
  const dy = th.dirY;
  const dx = th.dirX;

  ctx.globalAlpha = 0.24 + intensity * 0.26;
  ctx.fillStyle = isBraking ? '#fb923c' : '#0284c7';
  ctx.beginPath();
  ctx.moveTo(fx - 13, fy);
  ctx.lineTo(fx + 13, fy);
  ctx.lineTo(fx + dx * (baseLen * 1.15), fy + dy * (baseLen * 1.15));
  ctx.closePath();
  ctx.fill();

  ctx.globalAlpha = 0.78;
  ctx.fillStyle = isBraking ? '#f97316' : '#38bdf8';
  ctx.beginPath();
  ctx.moveTo(fx - 8.5, fy);
  ctx.lineTo(fx + 8.5, fy);
  ctx.lineTo(fx + dx * baseLen, fy + dy * baseLen);
  ctx.closePath();
  ctx.fill();

  ctx.globalAlpha = 0.95;
  ctx.fillStyle = isBraking ? '#fef08a' : '#e0f2fe';
  ctx.beginPath();
  ctx.moveTo(fx - 4.2, fy);
  ctx.lineTo(fx + 4.2, fy);
  ctx.lineTo(fx + dx * (baseLen * 0.56), fy + dy * (baseLen * 0.56));
  ctx.closePath();
  ctx.fill();

  if (intensity > 0.35) {
    ctx.globalAlpha = 0.55 * intensity;
    ctx.fillStyle = '#ffffff';
    const d1 = baseLen * 0.32;
    const d2 = baseLen * 0.60;
    ctx.fillRect(fx + dx * d1 - 4.5, fy + dy * d1 - 1.5, 9, 3);
    ctx.fillRect(fx + dx * d2 - 3, fy + dy * d2 - 1.2, 6, 2.4);
  }
  ctx.globalAlpha = 1;
}

function drawPlanetoidCutawayBodies(ctx, nowTime) {
  const pulse = 0.65 + 0.35 * Math.sin(nowTime * 5.2);

  for (let i = 0; i < planetoidStates.length; i++) {
    const ps = planetoidStates[i];
    const def = ps.def;

    const rumble = ps.torqueRumble || 0;
    const vibX = rumble > 0.04 ? Math.sin(nowTime * 71 + i * 3.7) * (rumble * 1.25) : 0;
    const vibY = rumble > 0.04 ? Math.cos(nowTime * 89 + i * 2.3) * (rumble * 1.25) : 0;

    ctx.save();
    ctx.translate(ps.cx + vibX, ps.cy + vibY);
    ctx.rotate(ps.angle);

    // 1. Organiczne tlo jaskin
    const caves = def.cavePolygons;
    if (Array.isArray(caves)) {
      ctx.fillStyle = def.channelFill;
      for (let ci = 0; ci < caves.length; ci++) {
        const cPoly = caves[ci];
        if (!cPoly || cPoly.length < 3) continue;
        ctx.beginPath();
        ctx.moveTo(cPoly[0][0], cPoly[0][1]);
        for (let v = 1; v < cPoly.length; v++) {
          ctx.lineTo(cPoly[v][0], cPoly[v][1]);
        }
        ctx.closePath();
        ctx.fill();
      }
    }

    // 2. Oszczedne wregi wzmacniajace w jaskiniach
    const braces = def.caveBraces;
    if (Array.isArray(braces)) {
      ctx.strokeStyle = 'rgba(148, 163, 184, 0.24)';
      ctx.lineWidth = 4;
      ctx.beginPath();
      for (let bi = 0; bi < braces.length; bi++) {
        const br = braces[bi];
        ctx.moveTo(br.x1, br.y1);
        ctx.lineTo(br.x2, br.y2);
      }
      ctx.stroke();

      ctx.strokeStyle = def.linerColor;
      ctx.globalAlpha = 0.26;
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      for (let bi = 0; bi < braces.length; bi++) {
        const br = braces[bi];
        ctx.moveTo(br.x1 - 4, br.y1);
        ctx.lineTo(br.x1 + 4, br.y1);
        ctx.moveTo(br.x2 - 4, br.y2);
        ctx.lineTo(br.x2 + 4, br.y2);
      }
      ctx.stroke();
      ctx.globalAlpha = 1;
    }

    // 3. Silniki korekcyjne
    const thrustLvl = ps.spinThrustLevel || 0;
    const thrustAbs = Math.abs(thrustLvl);
    const activeSpinSign = thrustAbs > 0.05 ? (thrustLvl > 0 ? 1 : -1) : 0;
    const omegaRatio = Math.min(1, Math.abs(ps.angularVelocity || 0) / Math.max(0.15, def.maxAngularSpeed));
    const plumePower = Math.max(thrustAbs, omegaRatio * 0.65);

    for (let ti = 0; ti < def.thrusters.length; ti++) {
      const th = def.thrusters[ti];
      ctx.fillStyle = '#334155';
      ctx.fillRect(th.localX - 13, th.localY - 7, 26, 14);
      ctx.strokeStyle = '#94a3b8';
      ctx.lineWidth = 1.6;
      ctx.strokeRect(th.localX - 13, th.localY - 7, 26, 14);

      if (activeSpinSign !== 0 && th.spinSign === activeSpinSign && plumePower > 0.05) {
        drawMultiStageThrusterPlume(ctx, th, plumePower, !!ps.isBrakingSpin, nowTime, ti + i * 5);
      }
    }

    // 4. Terminal w rdzeniu planetoidy
    const tx = def.terminal.localX;
    const ty = def.terminal.localY;
    const isThisControlled = ps.isControlled;
    const termColor = isThisControlled ? '#facc15' : def.accentColor;

    ctx.strokeStyle = termColor;
    ctx.globalAlpha = isThisControlled ? 0.55 : (0.20 + pulse * 0.16);
    ctx.lineWidth = isThisControlled ? 2.2 : 1.4;
    ctx.beginPath();
    ctx.arc(tx, ty - 28, def.terminal.interactRadius, 0, Math.PI * 2);
    ctx.stroke();
    ctx.globalAlpha = 1;

    ctx.fillStyle = '#1e293b';
    ctx.fillRect(tx - 16, ty - 48, 32, 48);
    ctx.strokeStyle = termColor;
    ctx.lineWidth = 2;
    ctx.strokeRect(tx - 16, ty - 48, 32, 48);

    ctx.fillStyle = termColor;
    ctx.globalAlpha = 0.72 + pulse * 0.28;
    ctx.fillRect(tx - 11, ty - 42, 22, 16);
    ctx.globalAlpha = 1;

    ctx.font = 'bold 11px monospace';
    ctx.fillStyle = '#f8fafc';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'bottom';
    ctx.fillText(`${def.code} ${def.name}`, tx, ty - 54);
    ctx.font = 'bold 9px monospace';
    ctx.fillStyle = termColor;
    ctx.fillText(isThisControlled ? '[AKTYWNY]' : '[3] TERMINAL', tx, ty - 66);

    ctx.restore();

    // B. Surowe wielokaty skalne 1:1 z kolizjami
    ctx.save();
    if (vibX !== 0 || vibY !== 0) {
      ctx.translate(vibX, vibY);
    }

    const plats = ps.platforms;
    for (let pi = 0; pi < plats.length; pi++) {
      const plat = plats[pi];
      if (plat.isClosedPolygon && Array.isArray(plat.polygon) && plat.polygon.length >= 3) {
        const poly = plat.polygon;
        ctx.beginPath();
        ctx.moveTo(poly[0].x, poly[0].y);
        for (let v = 1; v < poly.length; v++) {
          ctx.lineTo(poly[v].x, poly[v].y);
        }
        ctx.closePath();
        ctx.fillStyle = def.rockFill;
        ctx.fill();

        if (poly.length >= 6) {
          ctx.strokeStyle = def.rockRidgeColor || '#475569';
          ctx.globalAlpha = 0.35;
          ctx.lineWidth = 1.6;
          ctx.beginPath();
          const midA = poly[1];
          const midB = poly[poly.length - 2];
          const midC = poly[(poly.length >> 1)];
          ctx.moveTo(midA.x * 0.72 + midC.x * 0.28, midA.y * 0.72 + midC.y * 0.28);
          ctx.lineTo(midC.x * 0.65 + midB.x * 0.35, midC.y * 0.65 + midB.y * 0.35);
          ctx.stroke();
          ctx.globalAlpha = 1;
        }

        ctx.strokeStyle = ps.isControlled ? def.accentColor : def.rockStroke;
        ctx.lineWidth = ps.isControlled ? 3.2 : 2.5;
        ctx.stroke();

        if (Array.isArray(plat.surfacePoints) && plat.surfacePoints.length >= 2) {
          ctx.strokeStyle = def.linerColor;
          ctx.lineWidth = 3.2;
          ctx.beginPath();
          ctx.moveTo(plat.surfacePoints[0].x, plat.surfacePoints[0].y);
          for (let sp = 1; sp < plat.surfacePoints.length; sp++) {
            ctx.lineTo(plat.surfacePoints[sp].x, plat.surfacePoints[sp].y);
          }
          ctx.stroke();
        }
      } else if (plat.isOrbitalGrate && Array.isArray(plat.surfacePoints) && plat.surfacePoints.length >= 2) {
        const p0 = plat.surfacePoints[0];
        const p1 = plat.surfacePoints[1];
        ctx.strokeStyle = plat.solid ? '#22d3ee' : 'rgba(148, 163, 184, 0.35)';
        ctx.lineWidth = 5;
        ctx.beginPath();
        ctx.moveTo(p0.x, p0.y);
        ctx.lineTo(p1.x, p1.y);
        ctx.stroke();
      }
    }

    ctx.restore();
  }
}

function drawPlanetoidTurretsAndCones(ctx) {
  for (let i = 0; i < planetoidStates.length; i++) {
    const ps = planetoidStates[i];
    const def = ps.def;
    const tDef = def.turret;
    const tx = ps.turretX;
    const ty = ps.turretY;
    const centerAxis = tDef.baseAngle + ps.angle;
    const arcMin = centerAxis - tDef.maxArcRad;
    const arcMax = centerAxis + tDef.maxArcRad;
    const isCtrl = ps.isControlled;

    const coneRadius = isCtrl ? 920 : 210;
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(tx, ty);
    ctx.arc(tx, ty, coneRadius, arcMin, arcMax);
    ctx.closePath();
    ctx.fillStyle = tDef.color;
    ctx.globalAlpha = isCtrl ? 0.11 : 0.04;
    ctx.fill();

    ctx.globalAlpha = isCtrl ? 0.65 : 0.22;
    ctx.strokeStyle = tDef.color;
    ctx.lineWidth = isCtrl ? 1.8 : 1.1;
    ctx.setLineDash(_dashArc);
    ctx.beginPath();
    ctx.moveTo(tx, ty);
    ctx.lineTo(tx + Math.cos(arcMin) * coneRadius, ty + Math.sin(arcMin) * coneRadius);
    ctx.moveTo(tx, ty);
    ctx.lineTo(tx + Math.cos(arcMax) * coneRadius, ty + Math.sin(arcMax) * coneRadius);
    ctx.stroke();
    ctx.setLineDash(_dashEmpty);

    if (isCtrl) {
      ctx.globalAlpha = 0.45;
      ctx.beginPath();
      ctx.arc(tx, ty, coneRadius, arcMin, arcMax);
      ctx.stroke();
    }

    if (isCtrl) {
      const aimA = ps.turretWorldAngle;
      const aimLen = tDef.type === 'RAILGUN' ? 2150 : 1240;
      ctx.globalAlpha = 0.72;
      ctx.strokeStyle = '#f8fafc';
      ctx.lineWidth = 1.4;
      ctx.setLineDash(_dashRail);
      ctx.beginPath();
      ctx.moveTo(tx, ty);
      ctx.lineTo(tx + Math.cos(aimA) * aimLen, ty + Math.sin(aimA) * aimLen);
      ctx.stroke();
      ctx.setLineDash(_dashEmpty);

      if (tDef.type === 'RAILGUN' && orbitalControlState.railCharging) {
        const cr = ps.chargeRatio || 0;
        ctx.globalAlpha = 0.45 + cr * 0.55;
        ctx.strokeStyle = '#e879f9';
        ctx.lineWidth = 2 + cr * 5;
        ctx.beginPath();
        ctx.moveTo(tx, ty);
        ctx.lineTo(orbitalControlState.railAimEndX, orbitalControlState.railAimEndY);
        ctx.stroke();
      }
    }
    ctx.restore();

    ctx.save();
    ctx.translate(tx, ty);
    ctx.rotate(ps.turretWorldAngle);
    const recoil = ps.turretRecoil || 0;

    ctx.fillStyle = '#1e293b';
    ctx.beginPath();
    ctx.arc(0, 0, 20, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = tDef.color;
    ctx.lineWidth = 2.4;
    ctx.stroke();

    if (tDef.type === 'TWIN_AUTOCANNON') {
      ctx.fillStyle = '#cbd5e1';
      ctx.fillRect(6 - recoil, -11, 42, 6);
      ctx.fillRect(6 - recoil, 5, 42, 6);
      ctx.fillStyle = tDef.color;
      ctx.fillRect(40 - recoil, -11, 8, 6);
      ctx.fillRect(40 - recoil, 5, 8, 6);
    } else if (tDef.type === 'NAPALM_MORTAR') {
      ctx.fillStyle = '#cbd5e1';
      ctx.fillRect(4 - recoil, -12, 40, 24);
      ctx.fillStyle = '#f97316';
      ctx.fillRect(38 - recoil, -14, 10, 28);
    } else {
      ctx.fillStyle = '#cbd5e1';
      ctx.fillRect(4 - recoil, -12, 56, 6);
      ctx.fillRect(4 - recoil, 6, 56, 6);
      ctx.fillStyle = '#a855f7';
      ctx.fillRect(10 - recoil, -3, 44, 6);
    }

    if (ps.muzzleFlashTimer > 0) {
      const mLen = tDef.barrelLen || 48;
      ctx.fillStyle = '#fef08a';
      ctx.beginPath();
      ctx.arc(mLen + 6 - recoil, 0, 13, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }
}

function drawOrbitalProjectilesAndBeams(ctx) {
  for (let i = 0; i < orbitalBeams.length; i++) {
    const bm = orbitalBeams[i];
    if (!bm.active) continue;
    const alpha = Math.max(0, Math.min(1, bm.life / Math.max(0.05, bm.maxLife)));
    ctx.save();
    ctx.globalAlpha = alpha * 0.85;
    ctx.strokeStyle = bm.color;
    ctx.lineWidth = 10 * alpha + 2;
    ctx.beginPath();
    ctx.moveTo(bm.x1, bm.y1);
    ctx.lineTo(bm.x2, bm.y2);
    ctx.stroke();

    ctx.globalAlpha = alpha;
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 3.5 * alpha + 1;
    ctx.beginPath();
    ctx.moveTo(bm.x1, bm.y1);
    ctx.lineTo(bm.x2, bm.y2);
    ctx.stroke();
    ctx.restore();
  }

  for (let i = 0; i < orbitalProjectiles.length; i++) {
    const p = orbitalProjectiles[i];
    if (!p.active) continue;
    if (p.kind === 'NAPALM_MORTAR') {
      ctx.fillStyle = '#f97316';
      ctx.beginPath();
      ctx.arc(p.x, p.y, 7.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#fef08a';
      ctx.beginPath();
      ctx.arc(p.x, p.y, 3.5, 0, Math.PI * 2);
      ctx.fill();
    } else {
      ctx.strokeStyle = p.color;
      ctx.lineWidth = 3.2;
      ctx.beginPath();
      ctx.moveTo(p.prevX, p.prevY);
      ctx.lineTo(p.x, p.y);
      ctx.stroke();
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(p.x - 2, p.y - 2, 4, 4);
    }
  }
}

/**
 * Warstwa pierwszoplanowa w przestrzeni swiata (po postaciach):
 * delikatny szybki pyl pierwszoplanowy, dziala, stozki katow celowania, pociski,
 * smugi Railguna oraz kompaktowy pasek statusu nad aktywnym terminalem.
 */
export function drawArena4Foreground(ctx, camera) {
  if (!ctx) return;
  void camera;
  ctx.save();
  ctx.shadowBlur = 0;

  drawPlanetoidTurretsAndCones(ctx);
  drawOrbitalProjectilesAndBeams(ctx);

  if (orbitalControlState.active && orbitalControlState.planetoid) {
    const ps = orbitalControlState.planetoid;
    const ratio = Math.max(0, Math.min(1, orbitalControlState.timer / Math.max(1, orbitalControlState.duration)));
    const bx = ps.terminalX - 46;
    const by = ps.terminalY - 96;
    ctx.fillStyle = 'rgba(10, 18, 32, 0.88)';
    ctx.fillRect(bx, by, 92, 18);
    ctx.strokeStyle = ps.def.accentColor;
    ctx.lineWidth = 1.5;
    ctx.strokeRect(bx, by, 92, 18);
    ctx.fillStyle = ps.def.accentColor;
    ctx.fillRect(bx + 2, by + 13, 88 * ratio, 3);
    ctx.font = 'bold 9px monospace';
    ctx.fillStyle = '#f8fafc';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    ctx.fillText(`${ps.def.turret.short} ${Math.ceil(orbitalControlState.timer)}s`, ps.terminalX, by + 2);
  }

  // Ultra-subtelny pyl pierwszoplanowy w czystej przestrzeni ekranu (parallax = 0, zero screenShake)
  const screenW = ctx.canvas ? Math.max(1, ctx.canvas.clientWidth || ctx.canvas.width || 1280) : 1280;
  const screenH = ctx.canvas ? Math.max(1, ctx.canvas.clientHeight || ctx.canvas.height || 720) : 720;
  ctx.save();
  if (typeof ctx.setTransform === 'function') {
    const dprX = (ctx.canvas && ctx.canvas.clientWidth > 0 && ctx.canvas.width > 0)
      ? (ctx.canvas.width / ctx.canvas.clientWidth)
      : 1;
    const dprY = (ctx.canvas && ctx.canvas.clientHeight > 0 && ctx.canvas.height > 0)
      ? (ctx.canvas.height / ctx.canvas.clientHeight)
      : 1;
    ctx.setTransform(dprX, 0, 0, dprY, 0, 0);
  }
  drawForegroundSpaceDust(ctx, screenW, screenH);
  ctx.restore();

  ctx.restore();
}
