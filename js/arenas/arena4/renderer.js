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
  ARENA_4_ABYSS_DEATH_Y,
  ARENA_4_PLATFORMS
} from './layout.js';
import { isTouchDevice } from '../../config.js';
import { planetoidStates } from './planetoidPhysics.js';
import {
  orbitalControlState,
  orbitalProjectiles,
  orbitalBeams,
  orbitalFlakBlasts,
  orbitalFlakParticles,
  orbitalMortarBlasts,
  orbitalMortarParticles,
  orbitalMortarBomblets,
  orbitalMortarImpact
} from './planetoidStrike.js';
import { drawMortarImpactZone, mortarFxStats } from './mortarFx.js';
import {
  drawP03HousingReactorLights,
  drawP03GodzillaBeamAndFx,
  drawPlasmaScorchesForPlanetoid,
  drawPlasmaDustAndDebris,
  orbitalPlasmaScorches,
  MAX_PLASMA_SCORCHES,
  plasmaFxStats
} from './plasmaFx.js';
import {
  drawPlasmaBoreRockGlow,
  drawPlasmaBoreSplashRays,
  hasActiveCoolingBoreScars,
  plasmaBoreFxStats
} from './plasmaBoreFx.js';
import {
  syncPlanetoidRiverFlow,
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
import { drawMinorPlanetoids, MINOR_PLANETOID_PLATFORMS } from './minorPlanetoids.js';

const _mortarImpactPlatforms = [...ARENA_4_PLATFORMS, ...MINOR_PLANETOID_PLATFORMS];
import {
  drawTurretCoreWorld,
  drawTurretCoreCarrierIcons,
  drawTurretCoreHud
} from './turretCoreEvent.js';
import {
  drawPlanetoidTerminalAndBulkhead,
  drawPlanetoidMovingBarrels,
  drawPlanetoidCasemateShield,
  drawPlanetoidTurretAimAndMuzzleFx,
  getTurretSpriteRegistry
} from './turretRenderer.js';
import {
  initArena4Assets,
  getArena4Assets,
  getPlanetoidBakedLayers,
  getPlanetoidSpriteForZoom,
  isDrawableImage
} from './assets.js';
import { arena4State } from './state.js';

let _fallbackTime = 0;
let _lastCanvasRef = null;
let _lastScreenW = 1280;
let _lastScreenH = 720;
let _lastDprX = 1;
let _lastDprY = 1;
let _lastCamCenterX = ARENA_4_WORLD_W * 0.5;
let _lastCamCenterY = ARENA_4_WORLD_H * 0.5;
let _lastZoom = 1;

export const arena4PerfTelemetry = {
  zoom: 1,
  activeTurret: 'NONE',
  flakActive: 0,
  mortarActive: 0,
  beamActive: 0,
  scorchActive: 0,
  clipCalls: 0,
  drawnPlanetoids: 0,
  usedMipmaps: 0,
  mipLevel: 0,
  summary: 'zoom=1.000, turret=NONE, flak=0, mortar=0, beam=0, scorch=0, clip=0, planets=0/3, mip=0'
};

export function getArena4PerfTelemetry() {
  return arena4PerfTelemetry;
}

function refreshArena4PerfSnapshot(zoom, drawnPlanetoids, usedMipmaps, mipLevel, clipCalls, scorchActive) {
  let flakActive = 0;
  for (let i = 0; i < orbitalFlakBlasts.length; i++) {
    if (orbitalFlakBlasts[i] && orbitalFlakBlasts[i].active) flakActive++;
  }
  let mortarActive = orbitalMortarImpact.active ? 1 : 0;
  for (let i = 0; i < orbitalMortarBlasts.length; i++) {
    if (orbitalMortarBlasts[i] && orbitalMortarBlasts[i].active) mortarActive++;
  }
  let beamActive = 0;
  for (let i = 0; i < orbitalBeams.length; i++) {
    if (orbitalBeams[i] && orbitalBeams[i].active) beamActive++;
  }
  const activeTurret = (orbitalControlState.active && orbitalControlState.planetoid && orbitalControlState.planetoid.def)
    ? orbitalControlState.planetoid.def.code
    : 'NONE';

  arena4PerfTelemetry.zoom = zoom;
  arena4PerfTelemetry.activeTurret = activeTurret;
  arena4PerfTelemetry.flakActive = flakActive;
  arena4PerfTelemetry.mortarActive = mortarActive;
  arena4PerfTelemetry.beamActive = beamActive;
  arena4PerfTelemetry.scorchActive = scorchActive;
  arena4PerfTelemetry.clipCalls = clipCalls;
  arena4PerfTelemetry.drawnPlanetoids = drawnPlanetoids;
  arena4PerfTelemetry.usedMipmaps = usedMipmaps;
  arena4PerfTelemetry.mipLevel = mipLevel;
  const mipTag = mipLevel > 0 ? `${usedMipmaps}(${mipLevel})` : `${usedMipmaps}`;
  arena4PerfTelemetry.summary = `zoom=${zoom.toFixed(3)}, turret=${activeTurret}, flak=${flakActive}, mortar=${mortarActive}, beam=${beamActive}, scorch=${scorchActive}, clip=${clipCalls}, planets=${drawnPlanetoids}/${planetoidStates.length}, mip=${mipTag}`;
}

export function preloadArena4Backdrop() {
  // Wypieka raz bufor offscreen 512x288 z miekka smuga ogona pasa + laduje WebP i wypieka warstwy planetoid
  initBeltTailBackdrop();
  initArena4Assets();
}

export function getArena4LayerImages() {
  return getArena4Assets();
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
  const cv = ctx.canvas;
  const screenW = cv ? Math.max(1, cv.clientWidth || cv.width || 1280) : 1280;
  const screenH = cv ? Math.max(1, cv.clientHeight || cv.height || 720) : 720;
  _lastCanvasRef = cv || null;
  _lastScreenW = screenW;
  _lastScreenH = screenH;
  _lastDprX = (cv && cv.clientWidth > 0 && cv.width > 0) ? (cv.width / cv.clientWidth) : 1;
  _lastDprY = (cv && cv.clientHeight > 0 && cv.height > 0) ? (cv.height / cv.clientHeight) : 1;
  const camScreenW = (camera && Number.isFinite(camera.viewWidth) && camera.viewWidth > 0) ? Math.ceil(camera.viewWidth * zoom) : 0;
  const camScreenH = (camera && Number.isFinite(camera.viewHeight) && camera.viewHeight > 0) ? Math.ceil(camera.viewHeight * zoom) : 0;
  const fillW = Math.max(screenW, camScreenW, 1);
  const fillH = Math.max(screenH, camScreenH, 1);
  const viewWorldW = fillW / zoom;
  const viewWorldH = fillH / zoom;
  // Srodek kamery w przestrzeni swiata (camX/camY to lewy gorny rog viewportu)
  const camCenterX = camX + screenW / (2 * zoom);
  const camCenterY = camY + screenH / (2 * zoom);
  _lastCamCenterX = camCenterX;
  _lastCamCenterY = camCenterY;
  _lastZoom = zoom;

  const nowTime = getCurrentAnimTime();
  syncPlanetoidRiverFlow(screenW, screenH, camCenterX, camCenterY, zoom);
  stepBeltBackground(nowTime);

  const clipStart = plasmaFxStats.clipCalls + plasmaBoreFxStats.clipCalls + mortarFxStats.clipCalls;

  ctx.save();
  ctx.shadowBlur = 0;

  // 1. Gleboki kosmos i stabilne gwiazdy (kotwica srodek areny + skala zoom)
  drawScreenSpaceCosmos(ctx, screenW, screenH, fillW, fillH, camCenterX, camCenterY, nowTime, zoom);

  // 2. Miekka smuga/ogon pylu 2.5D w prawy gorny rog (1x drawImage z offscreen 512x288)
  drawBeltTailBackdrop(ctx, screenW, screenH, camCenterX, camCenterY, zoom);

  // 3. Prawdziwy perspektywiczny strumien 120 skal 2.5D zbiezny do punktu zbiegu
  drawDepthBeltRiver(ctx, screenW, screenH, camCenterX, camCenterY, zoom);

  // 4. Subtelny pyl kosmiczny zintegrowany z ta sama perspektywa 3D rzeki skal
  drawBackgroundSpaceDust(ctx, screenW, screenH, camCenterX, camCenterY, zoom);

  // 5. Przestrzen swiata (transformacja kamery wewnatrz tla)
  ctx.scale(zoom, zoom);
  ctx.translate(-camX, -camY);

  // Pas ostrzegawczy prozni na dole mapy (tylko desktop - na mobile otwarty kosmos bez linii/pasa u dolu)
  const isTouchMode = (typeof window !== 'undefined' && typeof window.isTouchDevice === 'boolean')
    ? window.isTouchDevice
    : !!isTouchDevice;
  if (!isTouchMode) {
    ctx.fillStyle = 'rgba(239, 68, 68, 0.08)';
    ctx.fillRect(0, ARENA_4_ABYSS_DEATH_Y - 24, ARENA_4_WORLD_W, ARENA_4_WORLD_H - (ARENA_4_ABYSS_DEATH_Y - 24));
    ctx.strokeStyle = 'rgba(239, 68, 68, 0.45)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(60, ARENA_4_ABYSS_DEATH_Y);
    ctx.lineTo(ARENA_4_WORLD_W - 60, ARENA_4_ABYSS_DEATH_Y);
    ctx.stroke();
  }

  // Otwarty kosmos bez pionowych ciemnych linii granicy swiata (x=0 / x=7600)
  // Kolizyjne bariery a4_wall_left / a4_wall_right pozostaja aktywne w fizyce.

  // Ogony 3 planetoid (odrywajace sie z prawej-gornej krawedzi ku +0.96, -0.28) + pyl z obrotu
  drawPlanetoidFlightWakes(ctx);
  drawSpinDebris(ctx);

  // 4 mniejsze planetoidy przesiadkowe M-01..M-04 (frustum culling, surowa skala bez dzial)
  drawMinorPlanetoids(ctx, camX, camY, camX + viewWorldW, camY + viewWorldH);

  // Wyprzedzane, pelne bryly kolizyjne odlamkow (pula max 6)
  drawDriftingAsteroids(ctx, nowTime);

  // Dryfujaca skala z Modulem Dzial (Fazy 1-4 + luzny modul)
  drawTurretCoreWorld(ctx, nowTime);

  // Organiczne przekroje 3 glownych planetoid (frustum culling + 3-stopniowe mipmapy 512/1024 + hard guard clip)
  const canvasMaxDim = cv ? Math.max(cv.width || screenW, cv.height || screenH) : Math.max(screenW, screenH);
  drawPlanetoidCutawayBodies(ctx, nowTime, zoom, camX, camY, camX + viewWorldW, camY + viewWorldH, clipStart, canvasMaxDim);

  // Czysta czerwona plama pola razenia P-02 przycieta do kolizji skal (zero stroke/kresek)
  if (orbitalMortarImpact.active && orbitalMortarImpact.hit) {
    const mortarRadius = (orbitalControlState.planetoid && orbitalControlState.planetoid.def && orbitalControlState.planetoid.def.turret && orbitalControlState.planetoid.def.turret.blastRadius) || 210;
    drawMortarImpactZone(ctx, orbitalMortarImpact, mortarRadius, _mortarImpactPlatforms, nowTime);
    arena4PerfTelemetry.clipCalls = (plasmaFxStats.clipCalls + plasmaBoreFxStats.clipCalls + mortarFxStats.clipCalls) - clipStart;
  }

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

/**
 * Wariant 1: Przemyslowy stalowy pomost kratownicowy ze skosnymi wspornikami kotwionymi
 * w tylnej scianie jaskini / sasiedniej skale (zamiast malych oderwanych kamykow).
 * Rysowany w lokalnej przestrzeni planetoidy. ZERO alokacji, ZERO gradientow, ZERO shadowBlur.
 */
function drawSteelCatwalkPlatform(ctx, plat) {
  const poly = plat.polygon;
  if (!Array.isArray(poly) || poly.length < 4) return;

  // 1. Ukosne stalowe wsporniki / kotwy konstrukcyjne (wysiegniki w sciane jaskini lub skale)
  const supports = plat.catwalkSupports;
  if (Array.isArray(supports) && supports.length > 0) {
    ctx.lineCap = 'butt';
    for (let si = 0; si < supports.length; si++) {
      const s = supports[si];
      // Ciemny kolnierz zewnetrzny wspornika
      ctx.strokeStyle = '#141922';
      ctx.lineWidth = 8.0;
      ctx.beginPath();
      ctx.moveTo(s.x1, s.y1);
      ctx.lineTo(s.x2, s.y2);
      ctx.stroke();

      // Rdzen ze stali gunmetal
      ctx.strokeStyle = '#485364';
      ctx.lineWidth = 4.6;
      ctx.beginPath();
      ctx.moveTo(s.x1, s.y1);
      ctx.lineTo(s.x2, s.y2);
      ctx.stroke();

      // Krawedz od strony swiatla
      ctx.strokeStyle = '#7c8ba1';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(s.x1 - 1, s.y1 - 1);
      ctx.lineTo(s.x2 - 1, s.y2 - 1);
      ctx.stroke();

      // Plyta kotwiczna ze srubami w punkcie mocowania w scianie
      ctx.fillStyle = '#2d3542';
      ctx.fillRect(s.x2 - 7, s.y2 - 5, 14, 10);
      ctx.strokeStyle = '#11161f';
      ctx.lineWidth = 1.4;
      ctx.strokeRect(s.x2 - 7, s.y2 - 5, 14, 10);
      ctx.fillStyle = '#9aa8bd';
      ctx.fillRect(s.x2 - 4.5, s.y2 - 2.5, 2.5, 2.5);
      ctx.fillRect(s.x2 + 2.0, s.y2 - 2.5, 2.5, 2.5);
    }
  }

  // 2. Rama kratownicowego pomostu dokladnie 1:1 z wielokatem kolizji (p0=TL, p1=TR, p2=BR, p3=BL)
  const p0 = poly[0];
  const p1 = poly[1];
  const p2 = poly[2];
  const p3 = poly[3];

  ctx.beginPath();
  ctx.moveTo(p0.localX, p0.localY);
  for (let v = 1; v < poly.length; v++) {
    ctx.lineTo(poly[v].localX, poly[v].localY);
  }
  ctx.closePath();
  ctx.fillStyle = '#252c36';
  ctx.fill();

  // Wewnetrzna kratownica stalowa (skosne zastrzaly miedzy gornym a dolnym pasem)
  ctx.strokeStyle = '#4e5a6b';
  ctx.lineWidth = 2.6;
  ctx.beginPath();
  for (let k = 0; k < 4; k++) {
    const tA = k / 4;
    const tB = (k + 1) / 4;
    const topAx = p0.localX + (p1.localX - p0.localX) * tA;
    const topAy = p0.localY + (p1.localY - p0.localY) * tA + 7;
    const topBx = p0.localX + (p1.localX - p0.localX) * tB;
    const topBy = p0.localY + (p1.localY - p0.localY) * tB + 7;
    const botAx = p3.localX + (p2.localX - p3.localX) * tA;
    const botAy = p3.localY + (p2.localY - p3.localY) * tA - 4;
    const botBx = p3.localX + (p2.localX - p3.localX) * tB;
    const botBy = p3.localY + (p2.localY - p3.localY) * tB - 4;
    if ((k & 1) === 0) {
      ctx.moveTo(topAx, topAy);
      ctx.lineTo(botBx, botBy);
    } else {
      ctx.moveTo(botAx, botAy);
      ctx.lineTo(topBx, topBy);
    }
  }
  ctx.stroke();

  // Gorna plyta pomostu + zuzyty bursztynowo-ciemny pas ostrzegawczy
  const deckDx = p1.localX - p0.localX;
  const deckDy = p1.localY - p0.localY;
  ctx.strokeStyle = '#566275';
  ctx.lineWidth = 7.5;
  ctx.beginPath();
  ctx.moveTo(p0.localX, p0.localY + 3.5);
  ctx.lineTo(p1.localX, p1.localY + 3.5);
  ctx.stroke();

  // Krotkie zolto-bursztynowe pasy ostrzegawcze na czole pomostu (5 segmentow)
  ctx.strokeStyle = '#d49022';
  ctx.lineWidth = 3.2;
  ctx.beginPath();
  for (let s = 0; s < 5; s++) {
    const t0 = 0.08 + s * 0.18;
    const t1 = Math.min(0.94, t0 + 0.09);
    ctx.moveTo(p0.localX + deckDx * t0, p0.localY + deckDy * t0 + 4.5);
    ctx.lineTo(p0.localX + deckDx * t1, p0.localY + deckDy * t1 + 4.5);
  }
  ctx.stroke();

  // Dolny pas stalowy + nity konstrukcyjne + ciemny obrys ramy
  ctx.strokeStyle = '#121720';
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.moveTo(p0.localX, p0.localY);
  for (let v = 1; v < poly.length; v++) {
    ctx.lineTo(poly[v].localX, poly[v].localY);
  }
  ctx.closePath();
  ctx.stroke();

  // Chlodna jasnosrebrna gorna krawedz kratownicy (kierunek swiatla z lewej-gory)
  ctx.strokeStyle = '#9aa9be';
  ctx.lineWidth = 2.0;
  ctx.beginPath();
  ctx.moveTo(p0.localX, p0.localY + 0.8);
  ctx.lineTo(p1.localX, p1.localY + 0.8);
  ctx.stroke();
}

function drawPlanetoidCutawayBodies(ctx, nowTime, zoom = 1, viewLeft = -Infinity, viewTop = -Infinity, viewRight = Infinity, viewBottom = Infinity, clipStart = 0, canvasMaxDim = 0) {
  // Jednorazowe zliczenie aktywnych szram i przewiertow (O(1) guard przed wywolywaniem ctx.clip())
  let activeScorchCount = 0;
  for (let si = 0; si < MAX_PLASMA_SCORCHES; si++) {
    if (orbitalPlasmaScorches[si].active) activeScorchCount++;
  }
  let hasActiveBore = hasActiveCoolingBoreScars();
  if (!hasActiveBore) {
    for (let bi = 0; bi < orbitalBeams.length; bi++) {
      const bm = orbitalBeams[bi];
      if (bm && bm.active && bm.boreActive && bm.boreDepth > 3) {
        hasActiveBore = true;
        break;
      }
    }
  }

  let drawnPlanetoids = 0;
  let usedMipmaps = 0;
  let maxMipLevel = 0;

  for (let i = 0; i < planetoidStates.length; i++) {
    const ps = planetoidStates[i];
    const def = ps.def;
    const spriteSize = def.unifiedSpriteWorldSize || 1536;
    const cullR = Math.max(spriteSize * 0.58, (def.radius || 700) + 360);
    if (
      ps.cx + cullR < viewLeft ||
      ps.cx - cullR > viewRight ||
      ps.cy + cullR < viewTop ||
      ps.cy - cullR > viewBottom
    ) {
      continue;
    }
    drawnPlanetoids++;

    const spritePick = getPlanetoidSpriteForZoom(ps.id, zoom, canvasMaxDim);
    const unifiedSprite = spritePick.sprite;
    if (spritePick.isMipmap) {
      usedMipmaps++;
      if (spritePick.mipLevel > maxMipLevel) maxMipLevel = spritePick.mipLevel;
    }
    const baked = unifiedSprite ? null : getPlanetoidBakedLayers(ps.id);

    const rumble = ps.torqueRumble || 0;
    const vibX = rumble > 0.04 ? Math.sin(nowTime * 71 + i * 3.7) * (rumble * 1.25) : 0;
    const vibY = rumble > 0.04 ? Math.cos(nowTime * 89 + i * 2.3) * (rumble * 1.25) : 0;

    ctx.save();
    ctx.translate(ps.cx + vibX, ps.cy + vibY);
    ctx.rotate(ps.angle);

    // Silniki korekcyjne (aktywne piropiora przy obrocie planetoidy)
    const thrustLvl = ps.spinThrustLevel || 0;
    const thrustAbs = Math.abs(thrustLvl);
    const activeSpinSign = thrustAbs > 0.05 ? (thrustLvl > 0 ? 1 : -1) : 0;
    const omegaRatio = Math.min(1, Math.abs(ps.angularVelocity || 0) / Math.max(0.15, def.maxAngularSpeed));
    const plumePower = Math.max(thrustAbs, omegaRatio * 0.65);

    if (unifiedSprite && typeof ctx.drawImage === 'function') {
      // TRYB ART-FIRST (P-01 ODLAMEK i P-02 KOPALNIA z wmalowana kazamata i konsola):
      // Kolejnosc warstw:
      //   P-01: 2x lufa (turret_p01_barrel.webp) -> baza (turret_p01_cradle.webp) -> planetoid_p01.webp -> dioda
      //   P-02: 1x lufa mozdzierza (turret_p02_barrel.webp) -> planetoid_p02.webp -> dioda
      // Stare station / recoil_bolt / casemateShield NIE sa rysowane.
      const halfSize = spriteSize * 0.5;
      const spriteOffX = (typeof def.unifiedSpriteOffsetX === 'number') ? def.unifiedSpriteOffsetX : 0;
      const spriteOffY = (typeof def.unifiedSpriteOffsetY === 'number') ? def.unifiedSpriteOffsetY : 0;
      const spriteDrawX = -halfSize + spriteOffX;
      const spriteDrawY = -halfSize + spriteOffY;
      const reg = getTurretSpriteRegistry();
      const tSprites = reg && reg[ps.id];
      const useBakedCradle = !!(
        def.hasBakedStation &&
        tSprites &&
        isDrawableImage(tSprites.cradle) &&
        isDrawableImage(tSprites.barrelLeft) &&
        isDrawableImage(tSprites.barrelRight)
      );
      const useBakedMortar = !!(
        def.hasBakedStation &&
        def.turret &&
        def.turret.type === 'NAPALM_MORTAR' &&
        tSprites &&
        isDrawableImage(tSprites.barrel)
      );
      const useBakedRailgun = !!(
        def.hasBakedStation &&
        def.turret &&
        def.turret.type === 'RAILGUN' &&
        tSprites &&
        isDrawableImage(tSprites.barrel)
      );

      if (useBakedCradle || useBakedMortar || useBakedRailgun) {
        drawPlanetoidMovingBarrels(ctx, ps, orbitalControlState, nowTime);
        ctx.drawImage(unifiedSprite, spriteDrawX, spriteDrawY, spriteSize, spriteSize);

        if (useBakedRailgun) {
          drawP03HousingReactorLights(ctx, ps, nowTime);
        }
        if (activeScorchCount > 0) drawPlasmaScorchesForPlanetoid(ctx, ps, nowTime, zoom);
        if (hasActiveBore) drawPlasmaBoreRockGlow(ctx, ps, orbitalBeams, nowTime);

        if (activeSpinSign !== 0 && plumePower > 0.05) {
          for (let ti = 0; ti < def.thrusters.length; ti++) {
            const th = def.thrusters[ti];
            if (th.spinSign === activeSpinSign) {
              drawMultiStageThrusterPlume(ctx, th, plumePower, !!ps.isBrakingSpin, nowTime, ti + i * 5);
            }
          }
        }

        drawPlanetoidTerminalAndBulkhead(ctx, ps, nowTime);
        ctx.restore();
        continue;
      }

      // Fallback Art-First (gdy brakuje cradle WebP)
      ctx.drawImage(unifiedSprite, spriteDrawX, spriteDrawY, spriteSize, spriteSize);
      if (def.turret && def.turret.type === 'RAILGUN') {
        drawP03HousingReactorLights(ctx, ps, nowTime);
      }
      if (activeScorchCount > 0) drawPlasmaScorchesForPlanetoid(ctx, ps, nowTime, zoom);
      if (hasActiveBore) drawPlasmaBoreRockGlow(ctx, ps, orbitalBeams, nowTime);

      if (activeSpinSign !== 0 && plumePower > 0.05) {
        for (let ti = 0; ti < def.thrusters.length; ti++) {
          const th = def.thrusters[ti];
          if (th.spinSign === activeSpinSign) {
            drawMultiStageThrusterPlume(ctx, th, plumePower, !!ps.isBrakingSpin, nowTime, ti + i * 5);
          }
        }
      }

      drawPlanetoidMovingBarrels(ctx, ps, orbitalControlState, nowTime);
      drawPlanetoidCasemateShield(ctx, ps, nowTime);
      drawPlanetoidTerminalAndBulkhead(ctx, ps, nowTime);

      ctx.restore();
      continue;
    }

    // TRYB LEGACY / FALLBACK (P-02, P-03 oraz fallback P-01 przed zaladowaniem WebP / w headless Node):
    // 1. Warstwa tylna: wypieczone cieple wnetrze jaskin (1x drawImage) lub fallback Canvas2D
    if (baked && baked.interiorCanvas && typeof ctx.drawImage === 'function') {
      ctx.drawImage(
        baked.interiorCanvas,
        baked.localMinX,
        baked.localMinY,
        baked.worldW,
        baked.worldH
      );
    } else {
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

      const braces = def.caveBraces;
      if (Array.isArray(braces) && braces.length > 0) {
        ctx.strokeStyle = '#3f4856';
        ctx.lineWidth = 4.5;
        ctx.beginPath();
        for (let bi = 0; bi < braces.length; bi++) {
          const br = braces[bi];
          ctx.moveTo(br.x1, br.y1);
          ctx.lineTo(br.x2, br.y2);
        }
        ctx.stroke();

        // Cieple bursztynowe punkty lamp roboczych w fallbacku (P-02 / P-03)
        ctx.fillStyle = '#ffaa3b';
        ctx.globalAlpha = 0.72;
        for (let bi = 0; bi < braces.length; bi++) {
          const br = braces[bi];
          const lx = br.x1 * 0.82 + br.x2 * 0.18;
          const ly = br.y1 * 0.82 + br.y2 * 0.18;
          ctx.fillRect(lx - 4, ly - 2.5, 8, 5);
        }
        ctx.globalAlpha = 1;
      }
    }

    // 2. Silniki korekcyjne + stalowe wsporniki i kratownicowe pomosty (P-03)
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

    const plats = ps.platforms;
    for (let pi = 0; pi < plats.length; pi++) {
      const plat = plats[pi];
      if (plat && plat.surfaceStyle === 'steel_catwalk') {
        drawSteelCatwalkPlatform(ctx, plat);
      }
    }

    // 3. Ruchoma lufa (lub para luf) WebP z odrzutem - rysowana POD lita skala i tarcza kazamaty!
    drawPlanetoidMovingBarrels(ctx, ps, orbitalControlState, nowTime);

    // 4. Warstwa przednia litej skaly 1:1: wypieczony exteriorCanvas (1x drawImage) lub jednolity bazaltowy fallback
    if (baked && baked.exteriorCanvas && typeof ctx.drawImage === 'function') {
      ctx.drawImage(
        baked.exteriorCanvas,
        baked.localMinX,
        baked.localMinY,
        baked.worldW,
        baked.worldH
      );
    } else {
      for (let pi = 0; pi < plats.length; pi++) {
        const plat = plats[pi];
        if (!plat || plat.surfaceStyle === 'steel_catwalk') continue;
        if (plat.isClosedPolygon && Array.isArray(plat.polygon) && plat.polygon.length >= 3) {
          const poly = plat.polygon;
          ctx.beginPath();
          ctx.moveTo(poly[0].localX, poly[0].localY);
          for (let v = 1; v < poly.length; v++) {
            ctx.lineTo(poly[v].localX, poly[v].localY);
          }
          ctx.closePath();
          ctx.fillStyle = def.rockFill;
          ctx.fill();

          if (poly.length >= 6) {
            ctx.strokeStyle = def.rockRidgeColor || '#3d4758';
            ctx.globalAlpha = 0.38;
            ctx.lineWidth = 1.6;
            ctx.beginPath();
            const midA = poly[1];
            const midB = poly[poly.length - 2];
            const midC = poly[(poly.length >> 1)];
            ctx.moveTo(midA.localX * 0.72 + midC.localX * 0.28, midA.localY * 0.72 + midC.localY * 0.28);
            ctx.lineTo(midC.localX * 0.65 + midB.localX * 0.35, midC.localY * 0.65 + midB.localY * 0.35);
            ctx.stroke();
            ctx.globalAlpha = 1;
          }

          // Jednolity chlodny obrys bazaltowy (ZERO cyjanu/pomaranczu/fioletu na skalach!)
          ctx.strokeStyle = def.rockStroke;
          ctx.lineWidth = 2.6;
          ctx.stroke();

          if (Array.isArray(plat.surfacePoints) && plat.surfacePoints.length >= 2) {
            ctx.strokeStyle = def.linerColor;
            ctx.lineWidth = 2.6;
            ctx.beginPath();
            ctx.moveTo(plat.surfacePoints[0].localX, plat.surfacePoints[0].localY);
            for (let sp = 1; sp < plat.surfacePoints.length; sp++) {
              ctx.lineTo(plat.surfacePoints[sp].localX, plat.surfacePoints[sp].localY);
            }
            ctx.stroke();
          }
        } else if (plat.isOrbitalGrate && Array.isArray(plat.surfacePoints) && plat.surfacePoints.length >= 2) {
          const p0 = plat.surfacePoints[0];
          const p1 = plat.surfacePoints[1];
          ctx.strokeStyle = plat.solid ? '#64748b' : 'rgba(148, 163, 184, 0.35)';
          ctx.lineWidth = 5;
          ctx.beginPath();
          ctx.moveTo(p0.localX, p0.localY);
          ctx.lineTo(p1.localX, p1.localY);
          ctx.stroke();
        }
      }
    }

    // 4b. Trwale, stygnace szramy lancy plazmowej P-03 oraz przewiert termiczny przyciete do kolizji planetoidy
    if (activeScorchCount > 0) drawPlasmaScorchesForPlanetoid(ctx, ps, nowTime, zoom);
    if (hasActiveBore) drawPlasmaBoreRockGlow(ctx, ps, orbitalBeams, nowTime);

    // 5. Nieruchoma przednia pancerna tarcza kazamaty WebP (przykrywa nasade lufy i wtapia sie w skale)
    drawPlanetoidCasemateShield(ctx, ps, nowTime);

    // 6. Zamek dziala od srodka izby bojowej, tloki odrzutu, opancerzone przewody i terminal
    drawPlanetoidTerminalAndBulkhead(ctx, ps, nowTime);

    ctx.restore();
  }

  const clipCalls = (plasmaFxStats.clipCalls + plasmaBoreFxStats.clipCalls + mortarFxStats.clipCalls) - clipStart;
  refreshArena4PerfSnapshot(zoom, drawnPlanetoids, usedMipmaps, maxMipLevel, clipCalls, activeScorchCount);
}

function drawPlanetoidTurretsAndCones(ctx, nowTime) {
  for (let i = 0; i < planetoidStates.length; i++) {
    drawPlanetoidTurretAimAndMuzzleFx(ctx, planetoidStates[i], orbitalControlState, nowTime);
  }
}

function drawOrbitalFlakEffects(ctx) {
  const prevComp = ctx.globalCompositeOperation || 'source-over';

  // 1. Ciemny dym flak i para/dymek z rozgrzanych luf (bez gradientow, bez shadowBlur)
  for (let i = 0; i < orbitalFlakParticles.length; i++) {
    const fp = orbitalFlakParticles[i];
    if (!fp.active || fp.kind === 0) continue;
    const frac = Math.max(0, Math.min(1, fp.life / Math.max(0.05, fp.maxLife)));
    const age = 1 - frac;
    const rad = fp.size * (0.65 + age * 1.45);
    ctx.fillStyle = fp.color;
    ctx.globalAlpha = frac * (fp.kind === 1 ? 0.56 : 0.34);
    ctx.beginPath();
    ctx.arc(fp.x, fp.y, rad, 0, Math.PI * 2);
    ctx.fill();
  }

  // 2. Wieloetapowe eksplozje HE-Flak (blysk rdzenia + cieniejacy pierscien fali + kula ognia)
  for (let i = 0; i < orbitalFlakBlasts.length; i++) {
    const fb = orbitalFlakBlasts[i];
    if (!fb.active) continue;
    const frac = Math.max(0, Math.min(1, fb.life / Math.max(0.05, fb.maxLife)));
    const age = 1 - frac;
    const ringR = 12 + age * (fb.radius * (fb.isAirburst ? 1.05 : 0.96));

    // Pierscien fali uderzeniowej (bursztynowo-bialy)
    ctx.globalCompositeOperation = 'lighter';
    ctx.strokeStyle = '#f59e0b';
    ctx.globalAlpha = frac * 0.78;
    ctx.lineWidth = Math.max(1.0, 5.5 * frac);
    ctx.beginPath();
    ctx.arc(fb.x, fb.y, ringR, 0, Math.PI * 2);
    ctx.stroke();

    ctx.strokeStyle = '#fffbeb';
    ctx.globalAlpha = frac * frac * 0.9;
    ctx.lineWidth = Math.max(0.8, 2.6 * frac);
    ctx.beginPath();
    ctx.arc(fb.x, fb.y, ringR * 0.97, 0, Math.PI * 2);
    ctx.stroke();

    // Krotka kula ognia + 2-klatkowy jasny flash rdzenia
    if (age < 0.55) {
      const fireF = 1 - age / 0.55;
      ctx.fillStyle = '#ea580c';
      ctx.globalAlpha = fireF * 0.72;
      ctx.beginPath();
      ctx.arc(fb.x, fb.y, (fb.isAirburst ? 24 : 28) * (0.6 + age * 1.1), 0, Math.PI * 2);
      ctx.fill();
    }
    if (age < 0.24) {
      const coreF = 1 - age / 0.24;
      ctx.fillStyle = '#fb923c';
      ctx.globalAlpha = coreF * 0.9;
      ctx.beginPath();
      ctx.arc(fb.x, fb.y, 26 * coreF + 10, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#fffbe6';
      ctx.globalAlpha = coreF;
      ctx.beginPath();
      ctx.arc(fb.x, fb.y, 14 * coreF + 5, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // 3. Kierunkowy rozrzut rozżarzonych iskier / odłamków HE-Flak
  ctx.globalCompositeOperation = 'lighter';
  for (let i = 0; i < orbitalFlakParticles.length; i++) {
    const fp = orbitalFlakParticles[i];
    if (!fp.active || fp.kind !== 0) continue;
    const frac = Math.max(0, Math.min(1, fp.life / Math.max(0.05, fp.maxLife)));
    ctx.strokeStyle = fp.color;
    ctx.globalAlpha = frac;
    ctx.lineWidth = Math.max(1.2, fp.size * frac);
    ctx.beginPath();
    ctx.moveTo(fp.x - fp.vx * 0.028, fp.y - fp.vy * 0.028);
    ctx.lineTo(fp.x, fp.y);
    ctx.stroke();
  }

  ctx.globalAlpha = 1;
  ctx.globalCompositeOperation = prevComp;
}

function drawOrbitalMortarEffects(ctx, nowTime) {
  const prevComp = ctx.globalCompositeOperation || 'source-over';

  // 1. Ciezki dym wybuchu, smugi pocisku i dym/para lufy P-02 (czytelny na panoramie 0.115x)
  for (let i = 0; i < orbitalMortarParticles.length; i++) {
    const mp = orbitalMortarParticles[i];
    if (!mp.active || mp.kind === 0 || mp.kind === 4) continue;
    const frac = Math.max(0, Math.min(1, mp.life / Math.max(0.05, mp.maxLife)));
    const age = 1 - frac;
    const rad = mp.size * (0.75 + age * 1.55);
    ctx.fillStyle = mp.color;
    ctx.globalAlpha = frac * (mp.kind === 1 ? 0.68 : (mp.kind === 3 ? 0.58 : 0.48));
    ctx.beginPath();
    ctx.arc(mp.x, mp.y, rad, 0, Math.PI * 2);
    ctx.fill();
  }

  // 2. Pulsujace, rozrzucane w wachlarzu sub-pociski kasetowe P-02
  ctx.globalCompositeOperation = 'lighter';
  for (let i = 0; i < orbitalMortarBomblets.length; i++) {
    const b = orbitalMortarBomblets[i];
    if (!b.active) continue;
    const pulse = 0.85 + 0.30 * Math.sin(nowTime * 38 + i * 2.1);
    ctx.fillStyle = '#ff5500';
    ctx.globalAlpha = 0.86;
    ctx.beginPath();
    ctx.arc(b.x, b.y, 13 * pulse, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#fb923c';
    ctx.globalAlpha = 0.94;
    ctx.beginPath();
    ctx.arc(b.x, b.y, 8.5 * pulse, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#fffbeb';
    ctx.globalAlpha = 1;
    ctx.beginPath();
    ctx.arc(b.x, b.y, 4.5 * pulse, 0, Math.PI * 2);
    ctx.fill();
  }

  // 3. Sejsmiczna eksplozja glowna (podwojny pierscien do 210 px) i ostre wtorne wybuchy kasetowe
  for (let i = 0; i < orbitalMortarBlasts.length; i++) {
    const mb = orbitalMortarBlasts[i];
    if (!mb.active) continue;
    const frac = Math.max(0, Math.min(1, mb.life / Math.max(0.05, mb.maxLife)));
    const age = 1 - frac;

    if (!mb.isSub) {
      const outerR = 26 + age * (mb.radius - 26);
      const innerR = outerR * 0.84;

      // Podwojny pierscien fali sejsmicznej (gruby i czytelny z panoramy 0.115x)
      ctx.strokeStyle = '#f97316';
      ctx.globalAlpha = frac * 0.88;
      ctx.lineWidth = Math.max(4.5, 19 * frac);
      ctx.beginPath();
      ctx.arc(mb.x, mb.y, outerR, 0, Math.PI * 2);
      ctx.stroke();

      ctx.strokeStyle = '#fffbeb';
      ctx.globalAlpha = frac * frac * 0.95;
      ctx.lineWidth = Math.max(3.0, 11 * frac);
      ctx.beginPath();
      ctx.arc(mb.x, mb.y, innerR, 0, Math.PI * 2);
      ctx.stroke();

      // Wielowarstwowa kula ognia (#dc2626 -> #f97316 -> #fde047)
      if (age < 0.72) {
        const fireF = 1 - age / 0.72;
        const fireR = (48 + age * 102);
        ctx.fillStyle = '#dc2626';
        ctx.globalAlpha = fireF * 0.72;
        ctx.beginPath();
        ctx.arc(mb.x, mb.y, fireR, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = '#f97316';
        ctx.globalAlpha = fireF * 0.84;
        ctx.beginPath();
        ctx.arc(mb.x, mb.y, fireR * 0.74, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = '#fde047';
        ctx.globalAlpha = fireF * 0.90;
        ctx.beginPath();
        ctx.arc(mb.x, mb.y, fireR * 0.44, 0, Math.PI * 2);
        ctx.fill();
      }

      // Oslepiajacy 2-klatkowy rdzen blysku (#fffbeb)
      if (age < 0.14) {
        const coreF = 1 - age / 0.14;
        ctx.fillStyle = '#fffbeb';
        ctx.globalAlpha = Math.min(1, coreF * 1.15);
        ctx.beginPath();
        ctx.arc(mb.x, mb.y, 48 + coreF * 44, 0, Math.PI * 2);
        ctx.fill();
      }
    } else {
      const subR = 14 + age * (mb.radius - 14);
      ctx.strokeStyle = '#fb923c';
      ctx.globalAlpha = frac * 0.85;
      ctx.lineWidth = Math.max(2.5, 9 * frac);
      ctx.beginPath();
      ctx.arc(mb.x, mb.y, subR, 0, Math.PI * 2);
      ctx.stroke();

      if (age < 0.62) {
        const sf = 1 - age / 0.62;
        ctx.fillStyle = '#dc2626';
        ctx.globalAlpha = sf * 0.78;
        ctx.beginPath();
        ctx.arc(mb.x, mb.y, 26 + age * 28, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#fde047';
        ctx.globalAlpha = sf * 0.92;
        ctx.beginPath();
        ctx.arc(mb.x, mb.y, 15 + age * 12, 0, Math.PI * 2);
        ctx.fill();
      }
      if (age < 0.22) {
        const cf = 1 - age / 0.22;
        ctx.fillStyle = '#fffbeb';
        ctx.globalAlpha = cf;
        ctx.beginPath();
        ctx.arc(mb.x, mb.y, 18 * cf + 8, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }

  // 4. Gorace odlamki/iskry i rozżarzony zar
  for (let i = 0; i < orbitalMortarParticles.length; i++) {
    const mp = orbitalMortarParticles[i];
    if (!mp.active) continue;
    if (mp.kind === 0) {
      const frac = Math.max(0, Math.min(1, mp.life / Math.max(0.05, mp.maxLife)));
      ctx.strokeStyle = mp.color;
      ctx.globalAlpha = frac;
      ctx.lineWidth = Math.max(2.8, mp.size * frac);
      ctx.beginPath();
      ctx.moveTo(mp.x - mp.vx * 0.044, mp.y - mp.vy * 0.044);
      ctx.lineTo(mp.x, mp.y);
      ctx.stroke();
    } else if (mp.kind === 4) {
      const frac = Math.max(0, Math.min(1, mp.life / Math.max(0.05, mp.maxLife)));
      ctx.fillStyle = mp.color;
      ctx.globalAlpha = frac * 0.9;
      ctx.beginPath();
      ctx.arc(mp.x, mp.y, mp.size * (0.5 + 0.5 * frac), 0, Math.PI * 2);
      ctx.fill();
    }
  }

  ctx.globalAlpha = 1;
  ctx.globalCompositeOperation = prevComp;
}

function drawOrbitalProjectilesAndBeams(ctx, nowTime) {
  drawPlasmaDustAndDebris(ctx);
  drawP03GodzillaBeamAndFx(ctx, orbitalBeams, nowTime);
  drawPlasmaBoreSplashRays(ctx, orbitalBeams, nowTime);

  const prevComp = ctx.globalCompositeOperation || 'source-over';
  for (let i = 0; i < orbitalProjectiles.length; i++) {
    const p = orbitalProjectiles[i];
    if (!p.active) continue;
    if (p.kind === 'NAPALM_MORTAR') {
      const spd = Math.hypot(p.vx, p.vy) || 1;
      const dx = p.vx / spd;
      const dy = p.vy / spd;
      const px = -dy;
      const py = dx;

      // Gruba rozżarzona smuga plomieniowa za ciezkim granatem P-02
      ctx.strokeStyle = '#dc2626';
      ctx.globalAlpha = 0.48;
      ctx.lineWidth = 18;
      ctx.beginPath();
      ctx.moveTo(p.x - dx * 68, p.y - dy * 68);
      ctx.lineTo(p.x - dx * 8, p.y - dy * 8);
      ctx.stroke();

      ctx.globalCompositeOperation = 'lighter';
      ctx.strokeStyle = '#ff5500';
      ctx.globalAlpha = 0.85;
      ctx.lineWidth = 10;
      ctx.beginPath();
      ctx.moveTo(p.x - dx * 42, p.y - dy * 42);
      ctx.lineTo(p.x, p.y);
      ctx.stroke();
      ctx.globalCompositeOperation = prevComp;

      // Stalowy korpus ciezkiego granatu mozdierzowego (czytelna sylwetka na zoom 0.115)
      ctx.fillStyle = '#0f172a';
      ctx.globalAlpha = 1;
      ctx.beginPath();
      ctx.moveTo(p.x + dx * 26, p.y + dy * 26);
      ctx.lineTo(p.x + dx * 8 + px * 11, p.y + dy * 8 + py * 11);
      ctx.lineTo(p.x - dx * 20 + px * 10, p.y - dy * 20 + py * 10);
      ctx.lineTo(p.x - dx * 26, p.y - dy * 26);
      ctx.lineTo(p.x - dx * 20 - px * 10, p.y - dy * 20 - py * 10);
      ctx.lineTo(p.x + dx * 8 - px * 11, p.y + dy * 8 - py * 11);
      ctx.closePath();
      ctx.fill();

      ctx.fillStyle = '#475569';
      ctx.beginPath();
      ctx.moveTo(p.x + dx * 20, p.y + dy * 20);
      ctx.lineTo(p.x + dx * 6 + px * 7.5, p.y + dy * 6 + py * 7.5);
      ctx.lineTo(p.x - dx * 16 + px * 7, p.y - dy * 16 + py * 7);
      ctx.lineTo(p.x - dx * 16 - px * 7, p.y - dy * 16 - py * 7);
      ctx.lineTo(p.x + dx * 6 - px * 7.5, p.y + dy * 6 - py * 7.5);
      ctx.closePath();
      ctx.fill();

      // Jaskrawy magmowo-pomaranczowy pas/czepiec (#ff5500 / #fde047)
      ctx.globalCompositeOperation = 'lighter';
      ctx.fillStyle = '#ff5500';
      ctx.beginPath();
      ctx.arc(p.x + dx * 12, p.y + dy * 12, 11, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#fde047';
      ctx.beginPath();
      ctx.arc(p.x + dx * 15, p.y + dy * 15, 5.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalCompositeOperation = prevComp;
    } else if (p.kind === 'TWIN_AUTOCANNON') {
      const spd = Math.hypot(p.vx, p.vy) || 1;
      const dx = p.vx / spd;
      const dy = p.vy / spd;
      const px = -dy;
      const py = dx;

      // Dlugi szkarlatny ogon smugowy (widoczny nawet przy oddalonej kamerze 0.44x)
      ctx.strokeStyle = '#dc2626';
      ctx.globalAlpha = 0.42;
      ctx.lineWidth = 9.0;
      ctx.beginPath();
      ctx.moveTo(p.x - dx * 86, p.y - dy * 86);
      ctx.lineTo(p.x, p.y);
      ctx.stroke();

      // Zloto-pomaranczowa otoczka smugowa (lighter)
      ctx.globalCompositeOperation = 'lighter';
      ctx.strokeStyle = '#f97316';
      ctx.globalAlpha = 0.88;
      ctx.lineWidth = 5.2;
      ctx.beginPath();
      ctx.moveTo(p.x - dx * 54, p.y - dy * 54);
      ctx.lineTo(p.x + dx * 4, p.y + dy * 4);
      ctx.stroke();

      // Goracy zolty rdzen smugi
      ctx.strokeStyle = '#fde047';
      ctx.globalAlpha = 0.96;
      ctx.lineWidth = 2.8;
      ctx.beginPath();
      ctx.moveTo(p.x - dx * 28, p.y - dy * 28);
      ctx.lineTo(p.x + dx * 9, p.y + dy * 9);
      ctx.stroke();

      // Wydluzony, bialy grot ciezkiego pocisku AP/HE-Flak
      ctx.fillStyle = '#fffbe6';
      ctx.globalAlpha = 1;
      ctx.beginPath();
      ctx.moveTo(p.x + dx * 12, p.y + dy * 12);
      ctx.lineTo(p.x - dx * 6 + px * 2.8, p.y - dy * 6 + py * 2.8);
      ctx.lineTo(p.x - dx * 11, p.y - dy * 11);
      ctx.lineTo(p.x - dx * 6 - px * 2.8, p.y - dy * 6 - py * 2.8);
      ctx.closePath();
      ctx.fill();
      ctx.globalCompositeOperation = prevComp;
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
  ctx.globalAlpha = 1;
  ctx.globalCompositeOperation = prevComp;

  drawOrbitalFlakEffects(ctx);
  drawOrbitalMortarEffects(ctx, nowTime);
}

/**
 * Warstwa pierwszoplanowa w przestrzeni swiata (po postaciach):
 * delikatny szybki pyl pierwszoplanowy, dziala, stozki katow celowania, pociski,
 * smugi Railguna oraz kompaktowy pasek statusu nad aktywnym terminalem.
 */
export function drawArena4Foreground(ctx, camera) {
  if (!ctx) return;
  const nowTime = getCurrentAnimTime();
  ctx.save();
  ctx.shadowBlur = 0;

  drawPlanetoidTurretsAndCones(ctx, nowTime);
  drawOrbitalProjectilesAndBeams(ctx, nowTime);
  drawTurretCoreCarrierIcons(ctx, nowTime);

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

  // Ultra-subtelny pyl pierwszoplanowy w tej samej perspektywie 3D rzeki skal (zero screenShake)
  const cv = ctx.canvas;
  let screenW = _lastScreenW;
  let screenH = _lastScreenH;
  let dprX = _lastDprX;
  let dprY = _lastDprY;
  if (cv && cv !== _lastCanvasRef) {
    screenW = Math.max(1, cv.clientWidth || cv.width || 1280);
    screenH = Math.max(1, cv.clientHeight || cv.height || 720);
    dprX = (cv.clientWidth > 0 && cv.width > 0) ? (cv.width / cv.clientWidth) : 1;
    dprY = (cv.clientHeight > 0 && cv.height > 0) ? (cv.height / cv.clientHeight) : 1;
  }
  const fgZoom = (camera && Number.isFinite(camera.zoom) && camera.zoom > 0) ? camera.zoom : _lastZoom;
  const fgCamCenterX = (camera && Number.isFinite(camera.x)) ? (camera.x + screenW / (2 * fgZoom)) : _lastCamCenterX;
  const fgCamCenterY = (camera && Number.isFinite(camera.y)) ? (camera.y + screenH / (2 * fgZoom)) : _lastCamCenterY;
  ctx.save();
  if (typeof ctx.setTransform === 'function') {
    ctx.setTransform(dprX, 0, 0, dprY, 0, 0);
  }
  drawForegroundSpaceDust(ctx, screenW, screenH, fgCamCenterX, fgCamCenterY, fgZoom);
  drawTurretCoreHud(ctx, screenW, screenH, fgCamCenterX, fgCamCenterY, fgZoom);
  ctx.restore();

  ctx.restore();
}
