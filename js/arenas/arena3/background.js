// =========================================================================
// ARENAS/ARENA3/BACKGROUND.JS - KOORDYNATOR TLA, ROZLEWISKA I OKRETU PATROLOWEGO
// Wspolpracuje z backdrop.js (Warstwy 1 i 2) i renderuje:
// - Perspektywiczne rozlewisko i rzeke bez ctx.clip() ani per-frame gradientow
// - Okret patrolowy z ruchomymi wiezami mozdzierzowymi, swiatlami nawigacyjnymi,
//   szperaczem, sladem kilwateru i odbiciem ksiezycowym w wodzie
// - Salwy mozdzierzy i drony transportowe + bioluminescencyjne swietliki
// ZERO ctx.shadowBlur, ZERO ctx.clip(), ZERO alokacji gradientow w petli draw().
// =========================================================================

import { animTime } from './state.js';
import { playSound } from '../../audio/index.js';
import { killstreakState } from '../../killstreaks/state.js';
import {
  ARENA3_SHIP_WORLD_X,
  ARENA3_SHIP_MORTAR_STAGGER,
  ARENA3_SHIP_MORTAR_ASCENT,
  ARENA3_SHIP_FLASH_DURATION,
  ARENA3_MORTAR_SCALE_FAR,
  ARENA3_MORTAR_SCALE_APEX,
  computeUnifiedShipMortarArc,
  computeShipTurretAimAngle,
  drawMortarBombSprite
} from '../../killstreaks/mortarBallistics.js';
import {
  setWarshipHelipadScreenAnchor,
  drawBackgroundShipDrones,
  resetDroneTransports
} from '../../killstreaks/droneTransports.js';
import {
  getArena3BackdropSprites,
  drawArena3SkyAndFarMidParallax,
  drawArena3NearParallaxAndMist,
  resetArena3BackdropCache
} from './backdrop.js';

export { ARENA3_SHIP_MORTAR_STAGGER, ARENA3_SHIP_MORTAR_ASCENT };

// =========================================================================
// 0. LADOWANIE KADLUBA OKRETU + RUCHOME WIEZE MOZDZIERZOWE I SALWY
// =========================================================================
const WARSHIP_CELL_W = 768;
const WARSHIP_CELL_H = 256;
// Pozycje osi obrotu ruchomych wiez na pokladzie (w klatce 768x256)
const WARSHIP_TURRET_FWD = { u: 0.786, v: 0.672, barrelLen: 34 };
const WARSHIP_TURRET_AFT = { u: 0.167, v: 0.726, barrelLen: 30 };
const WARSHIP_HULL_BOTTOM_V = 0.953; // Linia wodna stepki w klatce 768x256

let _warshipNightCanvas = null;
let _warshipLoadStarted = false;
let _searchlightSprite = null;

function ensureSearchlightSprite() {
  if (_searchlightSprite || typeof document === 'undefined') return _searchlightSprite;
  const w = 180;
  const h = 64;
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const sctx = c.getContext('2d');
  if (sctx) {
    const g = sctx.createLinearGradient(0, h * 0.5, w, h * 0.5);
    g.addColorStop(0.00, 'rgba(196, 242, 255, 0.26)');
    g.addColorStop(0.45, 'rgba(136, 218, 236, 0.10)');
    g.addColorStop(1.00, 'rgba(84, 184, 206, 0.00)');
    sctx.fillStyle = g;
    sctx.beginPath();
    sctx.moveTo(0, h * 0.45);
    sctx.lineTo(w, 2);
    sctx.lineTo(w, h - 2);
    sctx.lineTo(0, h * 0.55);
    sctx.closePath();
    sctx.fill();
  }
  _searchlightSprite = c;
  return _searchlightSprite;
}

function ensureWarshipSpriteSheet() {
  if (_warshipNightCanvas || typeof document === 'undefined' || typeof Image === 'undefined') return _warshipNightCanvas;
  if (!_warshipLoadStarted) {
    _warshipLoadStarted = true;
    const img = new Image();
    img.src = 'assets/arena3_warship_sheet.webp';
    img.onload = () => {
      try {
        const w = WARSHIP_CELL_W;
        const h = WARSHIP_CELL_H;
        const off = document.createElement('canvas');
        off.width = w;
        off.height = h;
        const octx = off.getContext('2d');
        if (!octx) return;

        // Pobieramy bazowa klatke kadluba (0) i usuwamy stara nieruchoma wieze dziobowa z lufa
        octx.drawImage(img, 0, 0, w, h, 0, 0, w, h);
        octx.clearRect(580, 140, 102, 37);

        const imgData = octx.getImageData(0, 0, w, h);
        const d = imgData.data;
        for (let i = 0; i < d.length; i += 4) {
          const a = d[i + 3];
          if (a < 8) continue;
          const r = d[i], g = d[i + 1], b = d[i + 2];
          const isCyanLight = (b > 170 && g > 170 && r < 150);
          const isRedBeacon = (r > 175 && g < 115 && b < 115);
          if (isCyanLight || isRedBeacon) continue;
          d[i] = Math.round(r * 0.44 + 6);
          d[i + 1] = Math.round(g * 0.58 + 14);
          d[i + 2] = Math.round(b * 0.70 + 22);
        }
        octx.putImageData(imgData, 0, 0);
        _warshipNightCanvas = off;
      } catch (_) {
        _warshipNightCanvas = img;
      }
    };
  }
  return _warshipNightCanvas;
}

if (typeof window !== 'undefined') {
  ensureWarshipSpriteSheet();
}

export const arena3ShipMortarState = {
  salvos: [],
  turretAngleFwd: -Math.PI * 0.5,
  turretAngleAft: -Math.PI * 0.5,
  recoilForward: 0,
  recoilAft: 0,
  muzzleFlashForward: 0,
  muzzleFlashAft: 0
};

export function resetArena3ShipMortars() {
  arena3ShipMortarState.salvos.length = 0;
  arena3ShipMortarState.turretAngleFwd = -Math.PI * 0.5;
  arena3ShipMortarState.turretAngleAft = -Math.PI * 0.5;
  arena3ShipMortarState.recoilForward = 0;
  arena3ShipMortarState.recoilAft = 0;
  arena3ShipMortarState.muzzleFlashForward = 0;
  arena3ShipMortarState.muzzleFlashAft = 0;
  resetDroneTransports();
}

export function resetArena3BackgroundCaches() {
  resetArena3BackdropCache();
  _searchlightSprite = null;
}

/**
 * Uruchamia wizualna salwe mozdzierzy z okretu wojennego w tle Areny 3.
 */
export function triggerArena3ShipMortarSalvo(targetX, offsets = [], arcs = []) {
  const safeTargetX = (typeof targetX === 'number' && !isNaN(targetX)) ? targetX : ARENA3_SHIP_WORLD_X;
  const count = 5;
  const shells = [];
  const cam = (typeof window !== 'undefined' && window.camera) ? window.camera : null;

  for (let i = 0; i < count; i++) {
    const off = (Array.isArray(offsets) && typeof offsets[i] === 'number')
      ? offsets[i]
      : Math.round((i - 2) * 58);
    const destX = safeTargetX + off;
    const turretIdx = i % 2;
    const arc = (Array.isArray(arcs) && arcs[i])
      ? arcs[i]
      : computeUnifiedShipMortarArc(destX, 1200, cam, turretIdx);
    const delay = i * ARENA3_SHIP_MORTAR_STAGGER;
    shells.push({
      delay,
      flightDuration: ARENA3_SHIP_MORTAR_ASCENT,
      handoffTime: delay + ARENA3_SHIP_MORTAR_ASCENT,
      launched: false,
      activePhase1: false,
      turretIdx,
      barrelAngle: arc.barrelAngle,
      apexWorldX: arc.apexWorldX,
      apexWorldY: arc.apexWorldY,
      fallVx: arc.fallVx,
      destX,
      smokeTrail: []
    });
  }

  arena3ShipMortarState.salvos.push({
    targetX: safeTargetX,
    age: 0,
    shells
  });
}

function getArena3WarshipLayout(W_screen, H_screen, camera, time) {
  const camX = camera ? (camera.x || 0) : 0;
  const camY = camera ? (camera.y || 0) : 0;
  const camZoom = camera ? (camera.zoom || 1) : 1;
  const viewW = (camera && typeof camera.viewWidth === 'number' && camera.viewWidth > 0)
    ? camera.viewWidth
    : (W_screen / Math.max(0.25, camZoom));
  const viewCenterX = camX + viewW * 0.5;

  // Zakotwiczenie rozlewiska i okretu w osi doliny (X = 2200) z paralaksa 0.12
  const arenaCenterShift = viewCenterX - ARENA3_SHIP_WORLD_X;
  const estuaryCenterX = W_screen * 0.5 - arenaCenterShift * 0.12;
  const estuaryHorizonY = H_screen * 0.52 - (camY * 0.025);
  const estuaryHalfW = Math.max(175, Math.min(340, W_screen * 0.21));
  const shipWaterY = estuaryHorizonY + Math.max(24, H_screen * 0.045);

  const shipDrawW = Math.max(165, Math.min(340, H_screen * 0.315));
  const shipDrawH = shipDrawW * (WARSHIP_CELL_H / WARSHIP_CELL_W);
  const patrolOffsetX = Math.sin(time * 0.06) * Math.min(48, estuaryHalfW * 0.22);
  const shipX = estuaryCenterX + patrolOffsetX;
  const bobY = Math.sin(time * 1.15) * (shipDrawH * 0.018);
  const pitch = Math.sin(time * 0.85) * 0.011;
  const shipY = shipWaterY + bobY;
  const shipScale = shipDrawW / 240;

  const cosP = Math.cos(pitch);
  const sinP = Math.sin(pitch);
  const uvToScreen = (u, v) => {
    const lx = (u - 0.5) * shipDrawW;
    const ly = (v - WARSHIP_HULL_BOTTOM_V) * shipDrawH;
    return {
      x: shipX + lx * cosP - ly * sinP,
      y: shipY + lx * sinP + ly * cosP
    };
  };

  const fwdPivot = uvToScreen(WARSHIP_TURRET_FWD.u, WARSHIP_TURRET_FWD.v);
  const aftPivot = uvToScreen(WARSHIP_TURRET_AFT.u, WARSHIP_TURRET_AFT.v);
  const padPos = uvToScreen(0.085, 0.728);
  const bridgePos = uvToScreen(0.54, 0.45);
  const mastPos = uvToScreen(0.49, 0.24);
  const bowLightPos = uvToScreen(0.92, 0.74);
  const sternLightPos = uvToScreen(0.06, 0.76);
  setWarshipHelipadScreenAnchor(padPos.x, padPos.y, shipScale);

  const fwdAngle = arena3ShipMortarState.turretAngleFwd + pitch;
  const aftAngle = arena3ShipMortarState.turretAngleAft + pitch;
  const fwdBarrelLen = (WARSHIP_TURRET_FWD.barrelLen - arena3ShipMortarState.recoilForward * 5.5) * shipScale;
  const aftBarrelLen = (WARSHIP_TURRET_AFT.barrelLen - arena3ShipMortarState.recoilAft * 5.5) * shipScale;

  const fwdTip = {
    x: fwdPivot.x + Math.cos(fwdAngle) * fwdBarrelLen,
    y: fwdPivot.y + Math.sin(fwdAngle) * fwdBarrelLen
  };
  const aftTip = {
    x: aftPivot.x + Math.cos(aftAngle) * aftBarrelLen,
    y: aftPivot.y + Math.sin(aftAngle) * aftBarrelLen
  };

  return {
    seaHorizonY: estuaryHorizonY,
    estuaryCenterX,
    estuaryHorizonY,
    estuaryHalfW,
    shipX,
    shipY,
    shipWaterY,
    shipDrawW,
    shipDrawH,
    shipScale,
    pitch,
    bridgePos,
    mastPos,
    bowLightPos,
    sternLightPos,
    pivots: [fwdPivot, aftPivot],
    angles: [fwdAngle, aftAngle],
    turrets: [fwdTip, aftTip]
  };
}

/**
 * Aktualizuje obrot luf okretu (sledzenie celownika / celu), odrzut oraz lot pociskow.
 */
export function updateArena3ShipMortars(dt = (1 / 60), camera = null) {
  const safeDt = (typeof dt === 'number' && dt > 0 && dt < 0.5) ? dt : (1 / 60);
  const time = (typeof animTime === 'number' && animTime > 0) ? animTime : (performance.now() * 0.001);

  if (arena3ShipMortarState.recoilForward > 0) {
    arena3ShipMortarState.recoilForward = Math.max(0, arena3ShipMortarState.recoilForward - safeDt * 4.5);
  }
  if (arena3ShipMortarState.recoilAft > 0) {
    arena3ShipMortarState.recoilAft = Math.max(0, arena3ShipMortarState.recoilAft - safeDt * 4.5);
  }
  if (arena3ShipMortarState.muzzleFlashForward > 0) {
    arena3ShipMortarState.muzzleFlashForward = Math.max(0, arena3ShipMortarState.muzzleFlashForward - safeDt);
  }
  if (arena3ShipMortarState.muzzleFlashAft > 0) {
    arena3ShipMortarState.muzzleFlashAft = Math.max(0, arena3ShipMortarState.muzzleFlashAft - safeDt);
  }

  const cam = camera || (typeof window !== 'undefined' ? window.camera : null);

  let desiredAngle = -Math.PI * 0.5 + 0.14 + Math.sin(time * 0.4) * 0.07;
  if (arena3ShipMortarState.salvos.length > 0) {
    const activeSalvo = arena3ShipMortarState.salvos[arena3ShipMortarState.salvos.length - 1];
    const nextPending = activeSalvo.shells.find(s => !s.launched) || activeSalvo.shells[activeSalvo.shells.length - 1];
    if (nextPending && typeof nextPending.barrelAngle === 'number') {
      desiredAngle = nextPending.barrelAngle;
    } else {
      desiredAngle = computeShipTurretAimAngle(activeSalvo.targetX, cam, 0);
    }
  } else if (killstreakState && (killstreakState.mortarTargeting || killstreakState.mortarPendingLaunch)) {
    const aimX = killstreakState.mortarPendingLaunch
      ? killstreakState.mortarPendingLaunch.targetX
      : killstreakState.mortarTargetX;
    if (typeof aimX === 'number' && !isNaN(aimX)) {
      desiredAngle = computeShipTurretAimAngle(aimX, cam, 0);
    }
  }

  const aimLerp = Math.min(1, safeDt * 10.0);
  arena3ShipMortarState.turretAngleFwd += (desiredAngle - arena3ShipMortarState.turretAngleFwd) * aimLerp;
  arena3ShipMortarState.turretAngleAft += (desiredAngle - arena3ShipMortarState.turretAngleAft) * aimLerp;

  if (arena3ShipMortarState.salvos.length === 0) return;

  const canvasEl = (typeof document !== 'undefined') ? (document.getElementById('game') || document.getElementById('gameCanvas') || document.querySelector('canvas')) : null;
  const W_screen = (canvasEl && canvasEl.clientWidth) ? canvasEl.clientWidth : ((typeof window !== 'undefined' && window.innerWidth) ? window.innerWidth : 1920);
  const H_screen = (canvasEl && canvasEl.clientHeight) ? canvasEl.clientHeight : ((typeof window !== 'undefined' && window.innerHeight) ? window.innerHeight : 1080);
  const layout = getArena3WarshipLayout(W_screen, H_screen, cam, time);
  const camX = cam ? (cam.x || 0) : 0;
  const camY = cam ? (cam.y || 0) : 0;
  const camZoom = cam ? (cam.zoom || 1) : 1;

  for (let i = arena3ShipMortarState.salvos.length - 1; i >= 0; i--) {
    const salvo = arena3ShipMortarState.salvos[i];
    salvo.age += safeDt;
    let allFinished = true;

    for (let s = 0; s < salvo.shells.length; s++) {
      const sh = salvo.shells[s];

      if (!sh.launched) {
        allFinished = false;
        if (salvo.age >= sh.delay) {
          sh.launched = true;
          if (sh.turretIdx === 0) {
            arena3ShipMortarState.turretAngleFwd = sh.barrelAngle;
            arena3ShipMortarState.recoilForward = 1.0;
            arena3ShipMortarState.muzzleFlashForward = ARENA3_SHIP_FLASH_DURATION;
          } else {
            arena3ShipMortarState.turretAngleAft = sh.barrelAngle;
            arena3ShipMortarState.recoilAft = 1.0;
            arena3ShipMortarState.muzzleFlashAft = ARENA3_SHIP_FLASH_DURATION;
          }
          playSound('mortar_ship_fire');
        } else {
          continue;
        }
      }

      if (salvo.age < sh.handoffTime) {
        allFinished = false;
        sh.activePhase1 = true;
        const p = Math.max(0, Math.min(1, (salvo.age - sh.delay) / sh.flightDuration));
        const sCurve = 0.25 * p + 0.75 * p * p * p;
        const startPos = layout.turrets[sh.turretIdx] || layout.turrets[0];
        const apexScreenX = (sh.apexWorldX - camX) * camZoom;
        const apexScreenY = (sh.apexWorldY - camY) * camZoom;

        const dirX = Math.cos(sh.barrelAngle);
        const dirY = Math.sin(sh.barrelAngle);
        const barrelLead = Math.max(70 * layout.shipScale, (startPos.y - apexScreenY) * 0.36);
        const c1x = startPos.x + dirX * barrelLead;
        const c1y = startPos.y + dirY * barrelLead;
        const apexDirX = (sh.destX >= sh.apexWorldX) ? 1 : -1;
        const dsdtTick = (2.50 / Math.max(0.2, sh.flightDuration)) / 60;
        const targetHandle = Math.abs((sh.fallVx || 0) * camZoom) / (3 * dsdtTick);
        const maxHandle = Math.max(120, Math.abs(apexScreenX - startPos.x) * 0.65);
        const handleX = Math.max(28 * camZoom, Math.min(maxHandle, targetHandle || 36));
        const c2x = apexScreenX - apexDirX * handleX;
        const c2y = apexScreenY;

        const u = 1 - sCurve;
        const uu = u * u;
        const tt = sCurve * sCurve;
        const curX = uu * u * startPos.x + 3 * uu * sCurve * c1x + 3 * u * tt * c2x + tt * sCurve * apexScreenX;
        const curY = uu * u * startPos.y + 3 * uu * sCurve * c1y + 3 * u * tt * c2y + tt * sCurve * apexScreenY;

        const dxdt = 3 * uu * (c1x - startPos.x) + 6 * u * sCurve * (c2x - c1x) + 3 * tt * (apexScreenX - c2x);
        const dydt = 3 * uu * (c1y - startPos.y) + 6 * u * sCurve * (c2y - c1y) + 3 * tt * (apexScreenY - c2y);

        sh.curX = curX;
        sh.curY = curY;
        sh.angle = Math.atan2(dydt, dxdt);
        const startScale = Math.max(0.14, ARENA3_MORTAR_SCALE_FAR * layout.shipScale);
        const endScale = ARENA3_MORTAR_SCALE_APEX * camZoom;
        sh.renderScale = startScale + (endScale - startScale) * sCurve;

        sh.smokeTrail.push({
          x: curX,
          y: curY,
          r: (0.75 + sCurve * 1.9) * Math.max(layout.shipScale, camZoom),
          alpha: 0.72
        });
        if (sh.smokeTrail.length > 42) sh.smokeTrail.shift();
      } else {
        sh.activePhase1 = false;
      }

      for (let tIdx = sh.smokeTrail.length - 1; tIdx >= 0; tIdx--) {
        const smk = sh.smokeTrail[tIdx];
        smk.alpha -= safeDt * 1.15;
        smk.r += safeDt * 3.8;
        smk.y -= safeDt * 6.0;
        if (smk.alpha <= 0.03) {
          sh.smokeTrail.splice(tIdx, 1);
        } else {
          allFinished = false;
        }
      }
    }

    if (allFinished) {
      arena3ShipMortarState.salvos.splice(i, 1);
    }
  }
}

// =========================================================================
// 1. BIOLUMINESCENCYJNE SWIETLIKI I SPORY DZUNGLI (PRE-ALOKOWANA PULA)
// =========================================================================
const FIREFLY_COUNT = 32;
const FIREFLIES = [];
let _ffSeed = 48291;
function ffRand() {
  _ffSeed = (_ffSeed * 1664525 + 1013904223) % 4294967296;
  return _ffSeed / 4294967296;
}

for (let i = 0; i < FIREFLY_COUNT; i++) {
  FIREFLIES.push({
    baseX: 200 + ffRand() * 4000,
    baseY: 460 + ffRand() * 800,
    ampX: 24 + ffRand() * 48,
    ampY: 16 + ffRand() * 32,
    freqX: 0.35 + ffRand() * 0.65,
    freqY: 0.28 + ffRand() * 0.55,
    phaseX: ffRand() * Math.PI * 2,
    phaseY: ffRand() * Math.PI * 2,
    glowSpeed: 1.2 + ffRand() * 2.0,
    glowPhase: ffRand() * Math.PI * 2,
    size: 1.6 + ffRand() * 1.4,
    isCyanSpore: (i % 4 === 0)
  });
}

// =========================================================================
// 2. PERSPEKTYWICZNE ROZLEWISKO I RZEKA (ZERO CTX.CLIP, ZERO PER-FRAME GRADIENTOW)
// =========================================================================
let _cachedRiverGrad = null;
let _cachedRiverTopY = -1;
let _cachedRiverBotY = -1;

function evalCubicXY(p0x, p0y, p1x, p1y, p2x, p2y, p3x, p3y, t, out) {
  const u = 1 - t;
  const uu = u * u;
  const tt = t * t;
  out.x = uu * u * p0x + 3 * uu * t * p1x + 3 * u * tt * p2x + tt * t * p3x;
  out.y = uu * u * p0y + 3 * uu * t * p1y + 3 * u * tt * p2y + tt * t * p3y;
}

const _ptLScratch = { x: 0, y: 0 };
const _ptRScratch = { x: 0, y: 0 };

function drawArena3EstuaryAndRiver(ctx, layout, W_screen, H_screen, camera, time, moonScreenX) {
  const { estuaryCenterX, estuaryHorizonY, estuaryHalfW } = layout;
  const camX = camera ? (camera.x || 0) : 0;
  const camY = camera ? (camera.y || 0) : 0;
  const camZoom = camera ? (camera.zoom || 1) : 1;

  const nearLeftX = (1600 - camX) * camZoom;
  const nearRightX = (2800 - camX) * camZoom;
  const nearCenterX = (nearLeftX + nearRightX) * 0.5;
  const nearHalfW = (nearRightX - nearLeftX) * 0.5;
  const rawNearY = (1302 - camY) * camZoom;
  const nearY = Math.max(estuaryHorizonY + 90, rawNearY);

  const estuaryFrontY = estuaryHorizonY + Math.max(46, (nearY - estuaryHorizonY) * 0.26);
  const farLeftX = estuaryCenterX - estuaryHalfW;
  const farRightX = estuaryCenterX + estuaryHalfW;
  const neckHalfW = Math.max(58, nearHalfW * 0.24);
  const bendOffset = (nearCenterX - estuaryCenterX) * 0.18;

  const qTop = Math.round(estuaryHorizonY);
  const qBot = Math.round(nearY + 40);
  if (!_cachedRiverGrad || Math.abs(_cachedRiverTopY - qTop) > 4 || Math.abs(_cachedRiverBotY - qBot) > 4) {
    const rGrad = ctx.createLinearGradient(0, qTop, 0, qBot);
    rGrad.addColorStop(0.00, '#0a202c'); // Zamglone dalekie rozlewisko
    rGrad.addColorStop(0.24, '#0b2c3d'); // Srodkowy bieg rzeki
    rGrad.addColorStop(0.65, '#0e3f58'); // Nocny turkus/granat nurtu
    rGrad.addColorStop(1.00, '#135472'); // Plynne przejscie w strefe wody areny
    _cachedRiverGrad = rGrad;
    _cachedRiverTopY = qTop;
    _cachedRiverBotY = qBot;
  }

  const l0x = farLeftX - 24, l0y = estuaryHorizonY + 10;
  const l1x = farLeftX - 42, l1y = estuaryFrontY + 18;
  const l2x = estuaryCenterX - neckHalfW * 1.15 - bendOffset * 0.6, l2y = estuaryFrontY + (nearY - estuaryFrontY) * 0.42;
  const l3x = nearLeftX, l3y = nearY;

  const r0x = farRightX + 24, r0y = estuaryHorizonY + 9;
  const r1x = farRightX + 42, r1y = estuaryFrontY + 22;
  const r2x = estuaryCenterX + neckHalfW * 1.38 + bendOffset, r2y = estuaryFrontY + (nearY - estuaryFrontY) * 0.34;
  const r3x = nearRightX, r3y = nearY;

  ctx.save();

  // 1. Zarys rozlewiska i wijacego sie koryta rzeki (bez ctx.clip!)
  ctx.beginPath();
  ctx.moveTo(l0x, l0y);
  ctx.quadraticCurveTo(estuaryCenterX - estuaryHalfW * 0.52, estuaryHorizonY - 6, estuaryCenterX, estuaryHorizonY + 3);
  ctx.quadraticCurveTo(estuaryCenterX + estuaryHalfW * 0.52, estuaryHorizonY - 7, r0x, r0y);
  ctx.bezierCurveTo(r1x, r1y, r2x, r2y, r3x, r3y);
  ctx.lineTo(nearRightX, Math.max(nearY + 35, H_screen));
  ctx.lineTo(nearLeftX, Math.max(nearY + 35, H_screen));
  ctx.lineTo(l3x, l3y);
  ctx.bezierCurveTo(l2x, l2y, l1x, l1y, l0x, l0y);
  ctx.closePath();
  ctx.fillStyle = _cachedRiverGrad;
  ctx.fill();

  // 2. Glebokie cienie nurtu pod liniami brzegowymi (nadaja 2.5D glebie korytu)
  ctx.strokeStyle = 'rgba(4, 15, 22, 0.52)';
  ctx.lineWidth = 14;
  ctx.beginPath();
  ctx.moveTo(l0x + 4, l0y + 4);
  ctx.bezierCurveTo(l1x + 6, l1y + 4, l2x + 8, l2y, l3x + 8, l3y);
  ctx.moveTo(r0x - 4, r0y + 4);
  ctx.bezierCurveTo(r1x - 6, r1y + 4, r2x - 8, r2y, r3x - 8, r3y);
  ctx.stroke();

  // 3. Niskie zalesione wysepki przy dalekim brzegu rozlewiska
  ctx.fillStyle = '#061717';
  ctx.beginPath();
  ctx.moveTo(farLeftX - 20, estuaryHorizonY + 14);
  ctx.quadraticCurveTo(farLeftX + estuaryHalfW * 0.30, estuaryHorizonY - 2, farLeftX + estuaryHalfW * 0.62, estuaryHorizonY + 10);
  ctx.lineTo(farLeftX - 20, estuaryHorizonY + 14);
  ctx.moveTo(farRightX + 20, estuaryHorizonY + 14);
  ctx.quadraticCurveTo(farRightX - estuaryHalfW * 0.26, estuaryHorizonY - 3, farRightX - estuaryHalfW * 0.56, estuaryHorizonY + 11);
  ctx.lineTo(farRightX + 20, estuaryHorizonY + 14);
  ctx.fill();

  // 4. Perspektywiczne fale i srebrzysta sciezka blasku ksiezyca (clamped do koryta - ZERO ctx.clip!)
  ctx.strokeStyle = 'rgba(148, 226, 245, 0.20)';
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  const rows = 14;
  for (let r = 0; r < rows; r++) {
    const t = r / (rows - 1);
    const pt = t * t;
    evalCubicXY(l0x, l0y, l1x, l1y, l2x, l2y, l3x, l3y, t, _ptLScratch);
    evalCubicXY(r0x, r0y, r1x, r1y, r2x, r2y, r3x, r3y, t, _ptRScratch);
    const wy = (_ptLScratch.y + _ptRScratch.y) * 0.5;
    const minX = _ptLScratch.x + 12;
    const maxX = _ptRScratch.x - 12;
    const span = maxX - minX;
    if (span <= 20) continue;

    const segCount = t < 0.3 ? 3 : 4;
    for (let k = 0; k < segCount; k++) {
      const frac = (k + 0.5) / segCount;
      const sx = minX + frac * span + Math.sin(time * 1.9 + r + k) * (3 + pt * 10);
      const halfLen = (5 + pt * 18) * (0.8 + 0.3 * Math.cos(time * 2.3 + r * 1.7 + k));
      const x0 = Math.max(minX, sx - halfLen);
      const x1 = Math.min(maxX, sx + halfLen);
      if (x1 > x0 + 2) {
        ctx.moveTo(x0, wy);
        ctx.lineTo(x1, wy);
      }
    }
  }
  ctx.stroke();

  // Srebrzysta kolumna odbicia ksiezyca na powierzchni rozlewiska (clamped wewnatrz brzegow)
  ctx.strokeStyle = 'rgba(202, 242, 255, 0.30)';
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  for (let r = 0; r < 9; r++) {
    const t = 0.03 + r * 0.065;
    evalCubicXY(l0x, l0y, l1x, l1y, l2x, l2y, l3x, l3y, t, _ptLScratch);
    evalCubicXY(r0x, r0y, r1x, r1y, r2x, r2y, r3x, r3y, t, _ptRScratch);
    const wy = (_ptLScratch.y + _ptRScratch.y) * 0.5;
    const minX = _ptLScratch.x + 10;
    const maxX = _ptRScratch.x - 10;
    const drift = Math.sin(time * 2.2 + r * 1.15) * (3 + r * 1.5);
    const halfW = 9 + r * 2.6;
    const clampedCenter = Math.max(minX + halfW, Math.min(maxX - halfW, moonScreenX * 0.65 + estuaryCenterX * 0.35 + drift));
    if (maxX - minX > halfW * 2) {
      ctx.moveTo(clampedCenter - halfW, wy);
      ctx.lineTo(clampedCenter + halfW, wy);
    }
  }
  ctx.stroke();

  // 5. Zbuforowana mgielka horyzontu nad rozlewiskiem (ZERO per-frame gradientow!)
  const sprites = getArena3BackdropSprites();
  if (sprites.mistPuffSprite) {
    ctx.save();
    ctx.globalAlpha = 0.52;
    ctx.drawImage(
      sprites.mistPuffSprite,
      farLeftX - 70,
      estuaryHorizonY - 28,
      estuaryHalfW * 2 + 140,
      78
    );
    ctx.restore();
  }

  // 6. Organiczne, wielowarstwowe zalesione brzegi dzungli maskujace krawedzie koryta (bez plaskich linii i koleczek!)
  ctx.fillStyle = '#051210';
  ctx.beginPath();
  ctx.moveTo(l0x, l0y);
  ctx.bezierCurveTo(l1x, l1y, l2x, l2y, l3x, l3y);
  ctx.lineTo(l3x - 360, nearY + 45);
  ctx.lineTo(Math.min(-120, farLeftX - 520), nearY + 45);
  ctx.lineTo(Math.min(-120, farLeftX - 520), estuaryHorizonY - 24);
  // Falista linia zarośli przechodzaca lagodnie w korony sredniego planu
  ctx.lineTo(farLeftX - 300, estuaryHorizonY - 12);
  ctx.lineTo(farLeftX - 210, estuaryHorizonY - 28);
  ctx.lineTo(farLeftX - 130, estuaryHorizonY - 8);
  ctx.lineTo(farLeftX - 65, estuaryHorizonY - 16);
  ctx.lineTo(l0x, l0y);
  ctx.closePath();
  ctx.fill();

  ctx.beginPath();
  ctx.moveTo(r0x, r0y);
  ctx.bezierCurveTo(r1x, r1y, r2x, r2y, r3x, r3y);
  ctx.lineTo(r3x + 360, nearY + 45);
  ctx.lineTo(Math.max(W_screen + 120, farRightX + 520), nearY + 45);
  ctx.lineTo(Math.max(W_screen + 120, farRightX + 520), estuaryHorizonY - 24);
  ctx.lineTo(farRightX + 300, estuaryHorizonY - 14);
  ctx.lineTo(farRightX + 205, estuaryHorizonY - 30);
  ctx.lineTo(farRightX + 125, estuaryHorizonY - 10);
  ctx.lineTo(farRightX + 60, estuaryHorizonY - 18);
  ctx.lineTo(r0x, r0y);
  ctx.closePath();
  ctx.fill();

  // Miekka, organiczna linia trzcin i niskich krzewow przy brzegu (bez przeskalowanych kul!)
  ctx.fillStyle = '#071915';
  ctx.beginPath();
  for (let s = 0; s <= 11; s++) {
    const t = s / 11;
    const radL = 7 + (t * t) * 14 + (s % 2) * 4;
    evalCubicXY(l0x, l0y, l1x, l1y, l2x, l2y, l3x, l3y, t, _ptLScratch);
    ctx.moveTo(_ptLScratch.x - radL * 0.8 + radL, _ptLScratch.y);
    ctx.ellipse(_ptLScratch.x - radL * 0.8, _ptLScratch.y, radL, radL * 0.52, -0.15, 0, Math.PI * 2);

    const radR = 7 + (t * t) * 14 + ((s + 1) % 2) * 4;
    evalCubicXY(r0x, r0y, r1x, r1y, r2x, r2y, r3x, r3y, t, _ptRScratch);
    ctx.moveTo(_ptRScratch.x + radR * 0.8 + radR, _ptRScratch.y);
    ctx.ellipse(_ptRScratch.x + radR * 0.8, _ptRScratch.y, radR, radR * 0.52, 0.15, 0, Math.PI * 2);
  }
  ctx.fill();

  // Subtelna srebrzysta linia piany/odbicia na styku wody z brzegiem
  ctx.strokeStyle = 'rgba(138, 212, 224, 0.18)';
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.moveTo(l0x, l0y);
  ctx.bezierCurveTo(l1x, l1y, l2x, l2y, l3x, l3y);
  ctx.moveTo(r0x, r0y);
  ctx.bezierCurveTo(r1x, r1y, r2x, r2y, r3x, r3y);
  ctx.stroke();

  ctx.restore();
}

// =========================================================================
// 3. OKRET PATROLOWY Z RUCHOMYMI WIEZAMI, SZPERACZEM I SWIATLAMI NAWIGACYJNYMI
// =========================================================================
function drawArticulatedWarshipTurret(ctx, pivot, angle, barrelLen, recoil, flashTimer, scale, isAft = false) {
  ctx.save();
  ctx.translate(pivot.x, pivot.y);

  ctx.save();
  ctx.rotate(angle);
  const recoilShift = recoil * 5.5 * scale;
  const bLen = barrelLen * scale - recoilShift;
  const bThick = (isAft ? 4.4 : 3.8) * scale;

  ctx.fillStyle = '#1b2b3d';
  ctx.strokeStyle = '#070b11';
  ctx.lineWidth = Math.max(1.0, 1.2 * scale);
  ctx.fillRect(0, -bThick * 0.5, bLen, bThick);
  ctx.strokeRect(0, -bThick * 0.5, bLen, bThick);

  ctx.fillStyle = '#5a829e';
  ctx.fillRect(2 * scale, -bThick * 0.5 + 0.5, Math.max(4, bLen - 4 * scale), Math.max(1, bThick * 0.28));
  ctx.fillStyle = '#25394f';
  ctx.fillRect(bLen - 4.2 * scale, -bThick * 0.72, 4.2 * scale, bThick * 1.44);
  ctx.strokeRect(bLen - 4.2 * scale, -bThick * 0.72, 4.2 * scale, bThick * 1.44);

  if (flashTimer > 0) {
    const fT = Math.min(1, flashTimer / ARENA3_SHIP_FLASH_DURATION);
    ctx.fillStyle = `rgba(249, 115, 22, ${(0.55 * fT).toFixed(2)})`;
    ctx.beginPath();
    ctx.ellipse(bLen + 11 * scale, 0, 15 * scale * fT, 6.5 * scale * fT, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = `rgba(254, 240, 138, ${(0.95 * fT).toFixed(2)})`;
    ctx.beginPath();
    ctx.moveTo(bLen, -3.5 * scale * fT);
    ctx.lineTo(bLen + 20 * scale * fT, 0);
    ctx.lineTo(bLen, 3.5 * scale * fT);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();

  const cupW = (isAft ? 16 : 19) * scale;
  const cupH = (isAft ? 9 : 10.5) * scale;
  ctx.fillStyle = '#182635';
  ctx.strokeStyle = '#070b11';
  ctx.lineWidth = Math.max(1.1, 1.3 * scale);
  ctx.beginPath();
  ctx.moveTo(-cupW * 0.56, 2 * scale);
  ctx.lineTo(-cupW * 0.42, -cupH);
  ctx.lineTo(cupW * 0.34, -cupH);
  ctx.lineTo(cupW * 0.56, 2 * scale);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = '#4e7491';
  ctx.fillRect(-cupW * 0.36, -cupH + 1.2 * scale, cupW * 0.64, 1.4 * scale);

  ctx.restore();
}

function drawFallbackPatrolBoatHull(ctx, shipDrawW, shipDrawH) {
  const hw = shipDrawW * 0.46;
  const hullH = shipDrawH * 0.22;
  ctx.fillStyle = '#0d1b28';
  ctx.beginPath();
  ctx.moveTo(-hw, -hullH);
  ctx.lineTo(hw * 0.85, -hullH);
  ctx.lineTo(hw, -hullH * 0.35);
  ctx.lineTo(hw * 0.88, 0);
  ctx.lineTo(-hw * 0.92, 0);
  ctx.closePath();
  ctx.fill();
  // Nadbudowka i mostek
  ctx.fillStyle = '#132638';
  ctx.fillRect(-hw * 0.30, -hullH * 2.1, hw * 0.58, hullH * 1.15);
  ctx.fillStyle = '#1a3247';
  ctx.fillRect(-hw * 0.14, -hullH * 2.75, hw * 0.34, hullH * 0.70);
  // Rim-light ksiezycowy na krawedzi pokladu
  ctx.strokeStyle = 'rgba(164, 224, 242, 0.35)';
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.moveTo(-hw, -hullH);
  ctx.lineTo(hw * 0.85, -hullH);
  ctx.stroke();
}

function drawArena3Warship(ctx, layout, time) {
  const {
    shipX, shipY, shipWaterY, shipDrawW, shipDrawH, shipScale,
    pitch, pivots, angles, turrets, bridgePos, mastPos, bowLightPos, sternLightPos
  } = layout;
  const sheet = ensureWarshipSpriteSheet();
  const sprites = getArena3BackdropSprites();

  const flashF = arena3ShipMortarState.muzzleFlashForward;
  const flashA = arena3ShipMortarState.muzzleFlashAft;

  ctx.save();

  // 1. Subtelny snop szperacza z mostka przeczesujacy zamglone brzegi (pre-baked sprite)
  const searchlight = ensureSearchlightSprite();
  if (searchlight && bridgePos) {
    const sweepAngle = -0.10 + Math.sin(time * 0.42) * 0.24;
    ctx.save();
    ctx.translate(bridgePos.x, bridgePos.y);
    ctx.rotate(sweepAngle);
    ctx.globalAlpha = 0.68;
    ctx.drawImage(searchlight, 0, -28 * shipScale, 150 * shipScale, 56 * shipScale);
    ctx.restore();
  }

  // 2. Odbicie kadluba i blyskow wystrzalu w wodzie rozlewiska
  if (sheet) {
    ctx.save();
    ctx.translate(shipX, shipWaterY + 2);
    ctx.rotate(-pitch * 0.5);
    ctx.scale(1, -0.34);
    ctx.globalAlpha = 0.28;
    ctx.drawImage(
      sheet, 0, 0, WARSHIP_CELL_W, WARSHIP_CELL_H,
      -shipDrawW * 0.5, -shipDrawH * WARSHIP_HULL_BOTTOM_V,
      shipDrawW, shipDrawH
    );
    ctx.restore();
  }

  if (flashF > 0 && turrets[0]) {
    const fAlpha = Math.min(0.45, flashF * 2.4);
    ctx.fillStyle = `rgba(251, 146, 60, ${fAlpha.toFixed(2)})`;
    ctx.beginPath();
    ctx.ellipse(turrets[0].x, shipWaterY + 5 * shipScale, 28 * shipScale, 4.5 * shipScale, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  if (flashA > 0 && turrets[1]) {
    const aAlpha = Math.min(0.45, flashA * 2.4);
    ctx.fillStyle = `rgba(251, 146, 60, ${aAlpha.toFixed(2)})`;
    ctx.beginPath();
    ctx.ellipse(turrets[1].x, shipWaterY + 5 * shipScale, 28 * shipScale, 4.5 * shipScale, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  // 3. Kadlub okretu patrolowego ze sprite sheetu + ruchome wieze
  ctx.save();
  ctx.translate(shipX, shipY);
  ctx.rotate(pitch);
  if (sheet) {
    ctx.globalAlpha = 0.95;
    ctx.drawImage(
      sheet, 0, 0, WARSHIP_CELL_W, WARSHIP_CELL_H,
      -shipDrawW * 0.5, -shipDrawH * WARSHIP_HULL_BOTTOM_V,
      shipDrawW, shipDrawH
    );
  } else {
    drawFallbackPatrolBoatHull(ctx, shipDrawW, shipDrawH);
  }
  ctx.restore();

  if (pivots && pivots[0]) {
    drawArticulatedWarshipTurret(
      ctx, pivots[0], angles[0], WARSHIP_TURRET_FWD.barrelLen,
      arena3ShipMortarState.recoilForward, flashF, shipScale, false
    );
  }
  if (pivots && pivots[1]) {
    drawArticulatedWarshipTurret(
      ctx, pivots[1], angles[1], WARSHIP_TURRET_AFT.barrelLen,
      arena3ShipMortarState.recoilAft, flashA, shipScale, true
    );
  }

  // 4. Swiatla nawigacyjne i masztowy stroboskop (pre-baked glow sprites, ZERO shadowBlur)
  if (sprites.greenGlowSprite && bowLightPos) {
    const sz = 11 * shipScale;
    ctx.drawImage(sprites.greenGlowSprite, bowLightPos.x - sz * 0.5, bowLightPos.y - sz * 0.5, sz, sz);
  }
  if (sprites.redGlowSprite && sternLightPos) {
    const sz = 11 * shipScale;
    ctx.drawImage(sprites.redGlowSprite, sternLightPos.x - sz * 0.5, sternLightPos.y - sz * 0.5, sz, sz);
  }
  if (sprites.cyanGlowSprite && bridgePos) {
    const sz = 16 * shipScale;
    ctx.save();
    ctx.globalAlpha = 0.55;
    ctx.drawImage(sprites.cyanGlowSprite, bridgePos.x - sz * 0.5, bridgePos.y - sz * 0.5, sz, sz);
    ctx.restore();
  }
  if (sprites.amberGlowSprite && mastPos) {
    const blink = 0.25 + 0.75 * Math.max(0, Math.sin(time * 3.4));
    const sz = (10 + blink * 5) * shipScale;
    ctx.save();
    ctx.globalAlpha = 0.45 + blink * 0.5;
    ctx.drawImage(sprites.amberGlowSprite, mastPos.x - sz * 0.5, mastPos.y - sz * 0.5, sz, sz);
    ctx.restore();
  }

  // 5. Zywy kilwater i fale dziobowe na linii wody pod kadlubem
  const wakePhase = Math.sin(time * 2.4) * 3.0 * shipScale;
  ctx.strokeStyle = 'rgba(186, 236, 250, 0.34)';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(shipX - shipDrawW * 0.52, shipWaterY + 1.5);
  ctx.lineTo(shipX + shipDrawW * 0.49, shipWaterY + 1.5);
  ctx.stroke();

  ctx.strokeStyle = 'rgba(136, 214, 232, 0.20)';
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.moveTo(shipX - shipDrawW * 0.62 - wakePhase, shipWaterY + 4.5);
  ctx.lineTo(shipX + shipDrawW * 0.44 + wakePhase * 0.5, shipWaterY + 4.5);
  ctx.moveTo(shipX - shipDrawW * 0.42 + wakePhase, shipWaterY + 8.0);
  ctx.lineTo(shipX + shipDrawW * 0.32 - wakePhase, shipWaterY + 8.0);
  ctx.stroke();

  ctx.restore();
}

function drawArena3ShipMortars(ctx, layout) {
  if (arena3ShipMortarState.salvos.length === 0) return;

  ctx.save();
  for (const salvo of arena3ShipMortarState.salvos) {
    for (const sh of salvo.shells) {
      for (const smk of sh.smokeTrail) {
        ctx.fillStyle = `rgba(203, 213, 225, ${Math.max(0, smk.alpha * 0.45).toFixed(2)})`;
        ctx.beginPath();
        ctx.arc(smk.x, smk.y, smk.r, 0, Math.PI * 2);
        ctx.fill();
      }

      if (sh.activePhase1 && typeof sh.curX === 'number') {
        const sc = sh.renderScale || Math.max(0.14, ARENA3_MORTAR_SCALE_FAR * (layout.shipScale || 1));
        drawMortarBombSprite(ctx, sh.curX, sh.curY, sh.angle ?? sh.barrelAngle ?? (-Math.PI * 0.5), sc);
      }
    }
  }
  ctx.restore();
}

// =========================================================================
// 4. GLOWNA FUNKCJA RENDEROWANIA TLA ARENY 3 (EXPORT DRAWARENA3BACKGROUND)
// =========================================================================
const _ffAmberBuf = [];
const _ffCyanBuf = [];

export function drawArena3Background(ctx, camera) {
  if (!ctx) return;

  const W_screen = (ctx.canvas && ctx.canvas.clientWidth) ? ctx.canvas.clientWidth : ((typeof window !== 'undefined' && window.innerWidth) ? window.innerWidth : (ctx.canvas?.width || 1920));
  const H_screen = (ctx.canvas && ctx.canvas.clientHeight) ? ctx.canvas.clientHeight : ((typeof window !== 'undefined' && window.innerHeight) ? window.innerHeight : (ctx.canvas?.height || 1080));
  const time = (typeof animTime === 'number' && animTime > 0) ? animTime : (performance.now() * 0.001);

  const camX = camera ? (camera.x || 0) : 0;
  const camY = camera ? (camera.y || 0) : 0;
  const camZoom = camera ? (camera.zoom || 1) : 1;
  const viewW = (camera && typeof camera.viewWidth === 'number' && camera.viewWidth > 0) ? camera.viewWidth : (W_screen / Math.max(0.25, camZoom));
  const arenaCenterShift = (camX + viewW * 0.5) - 2200;

  ctx.save();
  ctx.shadowBlur = 0;
  ctx.globalAlpha = 1.0;
  ctx.globalCompositeOperation = 'source-over';

  const warshipLayout = getArena3WarshipLayout(W_screen, H_screen, camera, time);
  const estuaryHorizonY = warshipLayout.estuaryHorizonY;

  // WARSTWY 1 + 2A + 2B: Niebo, ksiezyc z kraterami, chmury, smugi swiatla, gory (0.12x) i korony/ruiny (0.28x)
  const moonScreenX = drawArena3SkyAndFarMidParallax(
    ctx, W_screen, H_screen, camX, camY, arenaCenterShift, estuaryHorizonY, time
  );

  // WARSTWA 4A: Perspektywiczna rzeka w dolinie + okret patrolowy
  drawArena3EstuaryAndRiver(ctx, warshipLayout, W_screen, H_screen, camera, time, moonScreenX);
  drawArena3Warship(ctx, warshipLayout, time);

  // WARSTWA 2C: Bliski plan tla (0.48x paprocie/zarosla) i dryfujaca mgla nad linia wody
  drawArena3NearParallaxAndMist(
    ctx, W_screen, H_screen, camY, arenaCenterShift, estuaryHorizonY, time
  );

  // Wznoszace sie pociski mozdzierzowe i drony startujace z okretu
  drawArena3ShipMortars(ctx, warshipLayout);
  drawBackgroundShipDrones(ctx, camera);

  // WARSTWA 5 (przestrzen swiata): swietliki i bioluminescencyjne spory dzungli
  ctx.save();
  if (camera) {
    ctx.scale(camZoom, camZoom);
    ctx.translate(-camX, -camY);
  }

  const isTouchDevice = typeof window !== 'undefined' && ((window.innerWidth <= 1024) && (('ontouchstart' in window) || (navigator && navigator.maxTouchPoints > 0)));
  const maxFireflies = isTouchDevice ? 10 : FIREFLY_COUNT;
  const minCamX = camX - 80;
  const maxCamX = camX + (W_screen / camZoom) + 80;
  const minCamY = camY - 80;
  const maxCamY = camY + (H_screen / camZoom) + 80;

  _ffAmberBuf.length = 0;
  _ffCyanBuf.length = 0;

  for (let i = 0; i < maxFireflies; i++) {
    const ff = FIREFLIES[i];
    const fx = ff.baseX + Math.sin(time * ff.freqX + ff.phaseX) * ff.ampX;
    const fy = ff.baseY + Math.cos(time * ff.freqY + ff.phaseY) * ff.ampY;
    if (fx < minCamX || fx > maxCamX || fy < minCamY || fy > maxCamY) continue;

    const pulse = 0.45 + 0.55 * (0.5 + 0.5 * Math.sin(time * ff.glowSpeed + ff.glowPhase));
    const glowRad = ff.size * (2.8 + pulse * 1.4);
    const coreRad = ff.size * (0.55 + pulse * 0.25);
    const targetBuf = ff.isCyanSpore ? _ffCyanBuf : _ffAmberBuf;
    targetBuf.push(fx, fy, glowRad, coreRad);
  }

  if (_ffAmberBuf.length > 0) {
    ctx.fillStyle = 'rgba(174, 232, 74, 0.20)';
    ctx.beginPath();
    for (let i = 0; i < _ffAmberBuf.length; i += 4) {
      ctx.moveTo(_ffAmberBuf[i] + _ffAmberBuf[i + 2], _ffAmberBuf[i + 1]);
      ctx.arc(_ffAmberBuf[i], _ffAmberBuf[i + 1], _ffAmberBuf[i + 2], 0, Math.PI * 2);
    }
    ctx.fill();

    ctx.fillStyle = 'rgba(246, 255, 210, 0.86)';
    ctx.beginPath();
    for (let i = 0; i < _ffAmberBuf.length; i += 4) {
      ctx.moveTo(_ffAmberBuf[i] + _ffAmberBuf[i + 3], _ffAmberBuf[i + 1]);
      ctx.arc(_ffAmberBuf[i], _ffAmberBuf[i + 1], _ffAmberBuf[i + 3], 0, Math.PI * 2);
    }
    ctx.fill();
  }

  if (_ffCyanBuf.length > 0) {
    ctx.fillStyle = 'rgba(92, 224, 218, 0.18)';
    ctx.beginPath();
    for (let i = 0; i < _ffCyanBuf.length; i += 4) {
      ctx.moveTo(_ffCyanBuf[i] + _ffCyanBuf[i + 2], _ffCyanBuf[i + 1]);
      ctx.arc(_ffCyanBuf[i], _ffCyanBuf[i + 1], _ffCyanBuf[i + 2], 0, Math.PI * 2);
    }
    ctx.fill();

    ctx.fillStyle = 'rgba(210, 252, 250, 0.82)';
    ctx.beginPath();
    for (let i = 0; i < _ffCyanBuf.length; i += 4) {
      ctx.moveTo(_ffCyanBuf[i] + _ffCyanBuf[i + 3], _ffCyanBuf[i + 1]);
      ctx.arc(_ffCyanBuf[i], _ffCyanBuf[i + 1], _ffCyanBuf[i + 3], 0, Math.PI * 2);
    }
    ctx.fill();
  }

  ctx.restore();
  ctx.restore();
}
