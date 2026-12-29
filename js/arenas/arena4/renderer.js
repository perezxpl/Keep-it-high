// =========================================================================
// ARENAS/ARENA4/RENDERER.JS - PROTOTYPOWY RENDERER CANVAS2D (ETAP 1)
// Czytelny, kontrastowy przekroj kosmiczny (cutaway) 3 planetoid:
// - kosmos z gwiazdami na paralaksie
// - skala + stalowe wylozenie kanalow + kratownica Bastionu
// - 3 kierunkowe strumienie grawitacyjne z animowanymi szewronami
// - terminale rdzeniowe, silniki korekcyjne, dziala, stozek luku (+/-32..38 deg)
// ZERO shadowBlur > 0, ZERO gradientow, ZERO ctx.filter, ZERO alokacji w draw.
// ZERO EMOJIS.
// =========================================================================

import {
  ARENA_4_WORLD_W,
  ARENA_4_WORLD_H,
  ARENA_4_ABYSS_DEATH_Y,
  ARENA_4_JUMP_STREAMS
} from './layout.js';
import { planetoidStates } from './planetoidPhysics.js';
import {
  orbitalControlState,
  orbitalProjectiles,
  orbitalBeams
} from './planetoidStrike.js';

// Prealokowane deterministyczne gwiazdy (3 warstwy paralaksy, 0 alokacji w petli draw)
const STAR_COUNT = 160;
const _starsX = new Float32Array(STAR_COUNT);
const _starsY = new Float32Array(STAR_COUNT);
const _starsSize = new Float32Array(STAR_COUNT);
const _starsParallax = new Float32Array(STAR_COUNT);
const _starsAlpha = new Float32Array(STAR_COUNT);
const _starsTint = new Uint8Array(STAR_COUNT); // 0=white, 1=cyan, 2=amber

(function initStarfield() {
  let seed = 133742;
  const nextRand = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };
  for (let i = 0; i < STAR_COUNT; i++) {
    const layer = i % 3;
    _starsX[i] = nextRand() * (ARENA_4_WORLD_W + 600) - 300;
    _starsY[i] = nextRand() * (ARENA_4_WORLD_H + 300) - 150;
    _starsSize[i] = layer === 0 ? 1.2 : (layer === 1 ? 1.8 : 2.4);
    _starsParallax[i] = layer === 0 ? 0.14 : (layer === 1 ? 0.28 : 0.45);
    _starsAlpha[i] = layer === 0 ? 0.35 : (layer === 1 ? 0.62 : 0.88);
    const r = nextRand();
    _starsTint[i] = r < 0.72 ? 0 : (r < 0.88 ? 1 : 2);
  }
})();

// Prealokowane strefy mglawicowe w tle (plaskie kola z niska przezroczystoscia, 0 gradientow)
const _nebulaPatches = [
  { x: 640,  y: 360,  r: 360, color: 'rgba(30, 58, 138, 0.10)' },
  { x: 1420, y: 1120, r: 420, color: 'rgba(124, 45, 18, 0.08)' },
  { x: 2680, y: 680,  r: 460, color: 'rgba(88, 28, 135, 0.10)' },
  { x: 3280, y: 1240, r: 340, color: 'rgba(14, 116, 144, 0.09)' }
];

const _dashArc = [8, 6];
const _dashRail = [6, 5];
const _dashEmpty = [];

let _drawTime = 0;

export function preloadArena4Backdrop() {
  // Etap 1: brak ciezkich warstw WebP do ladowania (czysty prototyp Canvas2D)
}

export function getArena4LayerImages() {
  return null;
}

function getCameraTime() {
  _drawTime += 1 / 60;
  return _drawTime;
}

/**
 * Warstwa tla: kosmos, gwiazdy na paralaksie, strefa prozni i przekroje planetoid.
 * Wywolywana w przestrzeni ekranu PRZED applyCameraTransform().
 */
export function drawArena4Background(ctx, camera) {
  if (!ctx) return;
  const viewW = ctx.canvas ? (ctx.canvas.clientWidth || ctx.canvas.width || 1280) : 1280;
  const viewH = ctx.canvas ? (ctx.canvas.clientHeight || ctx.canvas.height || 720) : 720;
  const camX = (camera && Number.isFinite(camera.x)) ? camera.x : 0;
  const camY = (camera && Number.isFinite(camera.y)) ? camera.y : 0;
  const zoom = (camera && Number.isFinite(camera.zoom) && camera.zoom > 0) ? camera.zoom : 1;

  ctx.save();
  ctx.shadowBlur = 0;

  // 1. Gleboka czern kosmosu
  ctx.fillStyle = '#060a14';
  ctx.fillRect(0, 0, viewW, viewH);

  // 2. Subtelne plamy mglawic (0 gradientow)
  for (let i = 0; i < _nebulaPatches.length; i++) {
    const nb = _nebulaPatches[i];
    const sx = (nb.x - camX * 0.22) * 0.45;
    const sy = (nb.y - camY * 0.22) * 0.45;
    ctx.fillStyle = nb.color;
    ctx.beginPath();
    ctx.arc(sx, sy, nb.r * 0.72, 0, Math.PI * 2);
    ctx.fill();
  }

  // 3. Gwiazdy na 3 warstwach paralaksy (batch wg koloru)
  for (let tint = 0; tint < 3; tint++) {
    ctx.fillStyle = tint === 0 ? '#e2e8f0' : (tint === 1 ? '#7dd3fc' : '#fcd34d');
    for (let i = 0; i < STAR_COUNT; i++) {
      if (_starsTint[i] !== tint) continue;
      const par = _starsParallax[i];
      let sx = (_starsX[i] - camX * par) * (0.6 + zoom * 0.4);
      let sy = (_starsY[i] - camY * par) * (0.6 + zoom * 0.4);
      sx = ((sx % (viewW + 40)) + (viewW + 40)) % (viewW + 40) - 20;
      sy = ((sy % (viewH + 40)) + (viewH + 40)) % (viewH + 40) - 20;
      const sz = _starsSize[i];
      ctx.globalAlpha = _starsAlpha[i];
      ctx.fillRect(sx, sy, sz, sz);
    }
  }
  ctx.globalAlpha = 1;

  // 4. Delikatna orbitalna siatka taktyczna w przestrzeni swiata (transformacja kamery wewnatrz tla)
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

  // 5. Wnetrza kanalow przekrojowych (cutaway) oraz 3 strumienie przelotowe pod postaciami
  drawJumpStreams(ctx);
  drawPlanetoidCutawayBodies(ctx);

  ctx.restore();
}

function drawJumpStreams(ctx) {
  const t = getCameraTime();
  for (let i = 0; i < ARENA_4_JUMP_STREAMS.length; i++) {
    const st = ARENA_4_JUMP_STREAMS[i];
    const dx = st.toX - st.x;
    const dy = st.toY - st.y;
    const len = Math.hypot(dx, dy) || 1;
    const ang = Math.atan2(dy, dx);

    // Korytarz strumienia
    ctx.save();
    ctx.translate(st.x, st.y);
    ctx.rotate(ang);

    ctx.fillStyle = st.color;
    ctx.globalAlpha = 0.08;
    ctx.fillRect(0, -26, len, 52);

    // Boczne linie prowadzace strumienia
    ctx.globalAlpha = 0.34;
    ctx.strokeStyle = st.color;
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(0, -24);
    ctx.lineTo(len, -16);
    ctx.moveTo(0, 24);
    ctx.lineTo(len, 16);
    ctx.stroke();

    // Animowane szewrony kierunku lotu
    const count = 5;
    const phase = (t * 1.45) % 1;
    ctx.globalAlpha = 0.72;
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    for (let k = 0; k < count; k++) {
      const frac = ((k / count) + phase) % 1;
      const cx = frac * (len - 24) + 12;
      ctx.moveTo(cx - 10, -13);
      ctx.lineTo(cx + 8, 0);
      ctx.lineTo(cx - 10, 13);
    }
    ctx.stroke();

    // Emiter wlotowy (strefa wyrzutni)
    ctx.globalAlpha = 0.24;
    ctx.fillStyle = st.color;
    ctx.fillRect(-16, -34, 32, 68);
    ctx.globalAlpha = 0.85;
    ctx.strokeStyle = st.color;
    ctx.lineWidth = 2;
    ctx.strokeRect(-16, -34, 32, 68);

    ctx.restore();
  }
}

function drawPlanetoidCutawayBodies(ctx) {
  const pulse = 0.65 + 0.35 * Math.sin(_drawTime * 5.2);

  for (let i = 0; i < planetoidStates.length; i++) {
    const ps = planetoidStates[i];
    const def = ps.def;

    // A. Tlo wewnetrznych kanalow (obracane razem z planetoida w jej ukladzie lokalnym)
    ctx.save();
    ctx.translate(ps.cx, ps.cy);
    ctx.rotate(ps.angle);

    for (let z = 0; z < def.channelZones.length; z++) {
      const cz = def.channelZones[z];
      ctx.fillStyle = def.channelFill;
      ctx.fillRect(cz.localX, cz.localY, cz.w, cz.h);

      // Stalowe zebra konstrukcyjne co 68 px wewnatrz kanalu (czytelna skala cutaway)
      ctx.strokeStyle = 'rgba(148, 163, 184, 0.18)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      if (cz.w >= cz.h) {
        for (let rx = cz.localX + 34; rx < cz.localX + cz.w - 12; rx += 68) {
          ctx.moveTo(rx, cz.localY + 3);
          ctx.lineTo(rx, cz.localY + cz.h - 3);
        }
      } else {
        for (let ry = cz.localY + 34; ry < cz.localY + cz.h - 12; ry += 68) {
          ctx.moveTo(cz.localX + 3, ry);
          ctx.lineTo(cz.localX + cz.w - 3, ry);
        }
      }
      ctx.stroke();

      // Pasy ostrzegawcze stalowego wylozenia
      ctx.strokeStyle = def.linerColor;
      ctx.globalAlpha = 0.32;
      ctx.lineWidth = 2;
      ctx.strokeRect(cz.localX + 2, cz.localY + 2, cz.w - 4, cz.h - 4);
      ctx.globalAlpha = 1;
    }

    // B. Silniki korekcyjne na krawedziach pancerza (odpalaja ciag podczas obrotu!)
    const spinDir = Math.abs(ps.omega) > 0.04 ? (ps.omega > 0 ? 1 : -1) : 0;
    const thrustIntensity = Math.min(1, Math.abs(ps.omega) / Math.max(0.2, def.maxAngularSpeed));
    for (let ti = 0; ti < def.thrusters.length; ti++) {
      const th = def.thrusters[ti];
      // Dysza silnika
      ctx.fillStyle = '#475569';
      ctx.fillRect(th.localX - 10, th.localY - 6, 20, 12);
      ctx.strokeStyle = '#94a3b8';
      ctx.lineWidth = 1.5;
      ctx.strokeRect(th.localX - 10, th.localY - 6, 20, 12);

      // Plomien odrzutowy jesli dany zestaw dysz generuje moment obrotowy
      if (spinDir !== 0 && th.spinSign === spinDir && thrustIntensity > 0.05) {
        const flameLen = 28 + thrustIntensity * 44 + Math.sin(_drawTime * 28 + ti) * 8;
        const fx = th.localX;
        const fy = th.localY + th.dirY * 6;
        ctx.fillStyle = '#38bdf8';
        ctx.beginPath();
        ctx.moveTo(fx - 8, fy);
        ctx.lineTo(fx + 8, fy);
        ctx.lineTo(fx + th.dirX * flameLen, fy + th.dirY * flameLen);
        ctx.closePath();
        ctx.fill();

        ctx.fillStyle = '#e0f2fe';
        ctx.beginPath();
        ctx.moveTo(fx - 4, fy);
        ctx.lineTo(fx + 4, fy);
        ctx.lineTo(fx + th.dirX * (flameLen * 0.55), fy + th.dirY * (flameLen * 0.55));
        ctx.closePath();
        ctx.fill();
      }
    }

    // C. Terminal w rdzeniu planetoidy (czytelny panel + obrys zasiegu aktywacji)
    const tx = def.terminal.localX;
    const ty = def.terminal.localY;
    const isThisControlled = ps.isControlled;
    const termColor = isThisControlled ? '#facc15' : def.accentColor;

    // Kolo zasiegu terminala
    ctx.strokeStyle = termColor;
    ctx.globalAlpha = isThisControlled ? 0.55 : (0.20 + pulse * 0.16);
    ctx.lineWidth = isThisControlled ? 2.2 : 1.4;
    ctx.beginPath();
    ctx.arc(tx, ty - 28, def.terminal.interactRadius, 0, Math.PI * 2);
    ctx.stroke();
    ctx.globalAlpha = 1;

    // Kolumna i konsola terminala
    ctx.fillStyle = '#1e293b';
    ctx.fillRect(tx - 16, ty - 48, 32, 48);
    ctx.strokeStyle = termColor;
    ctx.lineWidth = 2;
    ctx.strokeRect(tx - 16, ty - 48, 32, 48);

    // Ekran terminala
    ctx.fillStyle = termColor;
    ctx.globalAlpha = 0.72 + pulse * 0.28;
    ctx.fillRect(tx - 11, ty - 42, 22, 16);
    ctx.globalAlpha = 1;

    // Etykieta planetoidy i terminala
    ctx.font = 'bold 11px monospace';
    ctx.fillStyle = '#f8fafc';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'bottom';
    ctx.fillText(`${def.code} ${def.name}`, tx, ty - 54);
    ctx.font = 'bold 9px monospace';
    ctx.fillStyle = termColor;
    ctx.fillText(isThisControlled ? '[AKTYWNY]' : '[3] TERMINAL', tx, ty - 66);

    ctx.restore();

    // D. Wielokaty skalne (wspolrzedne swiatowe 1:1 z kolizjami!) + kratownica Bastionu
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

        ctx.strokeStyle = ps.isControlled ? def.accentColor : def.rockStroke;
        ctx.lineWidth = ps.isControlled ? 3.0 : 2.4;
        ctx.stroke();

        // Wyrazna krawedz gornego pokladu (pancerz chodzony)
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

    // 1. Stozek ograniczonego kata celowania (+/-32..38 deg)
    const coneRadius = isCtrl ? 640 : 190;
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(tx, ty);
    ctx.arc(tx, ty, coneRadius, arcMin, arcMax);
    ctx.closePath();
    ctx.fillStyle = tDef.color;
    ctx.globalAlpha = isCtrl ? 0.12 : 0.04;
    ctx.fill();

    // Krawedzie graniczne luku celowania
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

    // Luk zewnetrzny stozka
    if (isCtrl) {
      ctx.globalAlpha = 0.45;
      ctx.beginPath();
      ctx.arc(tx, ty, coneRadius, arcMin, arcMax);
      ctx.stroke();
    }

    // 2. Linia celownicza (podczas sterowania) i wiazka ladowania Railguna
    if (isCtrl) {
      const aimA = ps.turretWorldAngle;
      const aimLen = tDef.type === 'RAILGUN' ? 1400 : 860;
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

    // 3. Korpus i lufa zamontowanego dziala (unikalna sylwetka dla kazdej z 3 broni)
    ctx.save();
    ctx.translate(tx, ty);
    ctx.rotate(ps.turretWorldAngle);
    const recoil = ps.turretRecoil || 0;

    // Podstawa pancerna wiezyczki
    ctx.fillStyle = '#1e293b';
    ctx.beginPath();
    ctx.arc(0, 0, 18, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = tDef.color;
    ctx.lineWidth = 2.4;
    ctx.stroke();

    if (tDef.type === 'TWIN_AUTOCANNON') {
      ctx.fillStyle = '#cbd5e1';
      ctx.fillRect(6 - recoil, -10, 38, 6);
      ctx.fillRect(6 - recoil, 4, 38, 6);
      ctx.fillStyle = tDef.color;
      ctx.fillRect(36 - recoil, -10, 8, 6);
      ctx.fillRect(36 - recoil, 4, 8, 6);
    } else if (tDef.type === 'NAPALM_MORTAR') {
      ctx.fillStyle = '#cbd5e1';
      ctx.fillRect(4 - recoil, -11, 36, 22);
      ctx.fillStyle = '#f97316';
      ctx.fillRect(34 - recoil, -13, 10, 26);
    } else {
      // RAILGUN: dluga dwuszynowa lufa magnetyczna z rdzeniem energetycznym
      ctx.fillStyle = '#cbd5e1';
      ctx.fillRect(4 - recoil, -11, 52, 6);
      ctx.fillRect(4 - recoil, 5, 52, 6);
      ctx.fillStyle = '#a855f7';
      ctx.fillRect(10 - recoil, -3, 40, 6);
    }

    // Blysk wylotowy przy strzale
    if (ps.muzzleFlashTimer > 0) {
      const mLen = tDef.barrelLen || 44;
      ctx.fillStyle = '#fef08a';
      ctx.beginPath();
      ctx.arc(mLen + 6 - recoil, 0, 12, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }
}

function drawOrbitalProjectilesAndBeams(ctx) {
  // 1. Smugi Railguna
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

  // 2. Pociski dzialka i mozdzierza napalmowego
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
 * dziala, stozki katow celowania, pociski, smugi Railguna oraz kompaktowy pasek statusu nad terminalem.
 */
export function drawArena4Foreground(ctx, camera) {
  if (!ctx) return;
  void camera;
  ctx.save();
  ctx.shadowBlur = 0;
  drawPlanetoidTurretsAndCones(ctx);
  drawOrbitalProjectilesAndBeams(ctx);

  // Gdy operator steruje planetoida, rysujemy czytelny pierscien blokady w rdzeniu + pasek czasu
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

  ctx.restore();
}
