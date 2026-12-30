// =============================================================================
// PLAYER/RENDERER/NAMEPLATE.JS - TAKTYCZNA TABLICZKA GRACZA (ODZNAKA RANGI + NICK)
// Wektorowe rysowanie odznaki stopnia wojskowego + nicku nad glowa postaci
// Standard: Zero emojis, czysta izolacja Canvas (save/restore), kompensacja zoomu
// =============================================================================

import { camera } from '../../camera.js';
import { isPlayerCulledByCamera } from './overlays.js';
import { resolveRankBadgeInfo, resolveDeterministicBotRank } from '../../progression.js';

function clamp(v, min, max) {
  return Math.max(min, Math.min(max, v));
}

function getRankInfoForEntity(p) {
  if (!p) return resolveRankBadgeInfo(null);
  if (p.rankId && typeof p.rankId === 'string') {
    return resolveRankBadgeInfo(p.rankId);
  }
  if (typeof p.rankIndex === 'number' && Number.isFinite(p.rankIndex)) {
    return resolveRankBadgeInfo({ rankIndex: p.rankIndex });
  }
  if (typeof p.rankXp === 'number' && Number.isFinite(p.rankXp)) {
    return resolveRankBadgeInfo(p.rankXp);
  }
  if (p.isBot) {
    return resolveDeterministicBotRank(p.botIndex || 0, p.name || '');
  }
  return resolveRankBadgeInfo(null);
}

const _ALLY_PALETTE = Object.freeze({
  isAlly: true,
  bg: 'rgba(6, 22, 38, 0.78)',
  border: 'rgba(34, 211, 238, 0.78)',
  text: '#e0f2fe',
  accent: '#22d3ee'
});

const _ENEMY_PALETTE = Object.freeze({
  isAlly: false,
  bg: 'rgba(32, 10, 14, 0.78)',
  border: 'rgba(248, 113, 113, 0.80)',
  text: '#fee2e2',
  accent: '#f87171'
});

const _NP_FONT = '800 10px Rajdhani, Orbitron, monospace';
const _npAnchorScratch = { x: 0, y: 0 };

function resolveNameplateAnchorInto(p, out) {
  if (!p) { out.x = 0; out.y = 0; return out; }

  const hasPoseHead = !!(p.head && typeof p.head.x === 'number' && typeof p.head.y === 'number' && Number.isFinite(p.head.x) && Number.isFinite(p.head.y));
  out.x = hasPoseHead ? p.head.x : (p.x + (p.w || 24) * 0.5);

  if (hasPoseHead) {
    let clearance = p.isJuggernaut ? 18 : 13;
    if ((p.spawnProtectionTimer && p.spawnProtectionTimer > 0) || (p.emptyAmmoAlert && p.emptyAmmoAlert > 0)) {
      clearance += 10;
    }
    out.y = p.head.y - clearance;
  } else {
    const postureShift = p.isProne ? 26 : (p.isCrouching ? 16 : 0);
    let clearance = p.isJuggernaut ? 22 : 16;
    if ((p.spawnProtectionTimer && p.spawnProtectionTimer > 0) || (p.emptyAmmoAlert && p.emptyAmmoAlert > 0)) {
      clearance += 10;
    }
    out.y = p.y + postureShift - clearance;
  }

  return out;
}

/**
 * Wylicza kotwice tabliczki dynamicznie nad aktualna pozycja glowy/helmu
 * (automatycznie obniza sie podczas kucania isCrouching, lezenia prone i skoku).
 */
export function resolveNameplateAnchor(p) {
  const out = { x: 0, y: 0 };
  return resolveNameplateAnchorInto(p, out);
}

/**
 * Okresla relacje i palete kolorow tabliczki (TDM: sojusznik cyjan vs wrog koral/czerwony; FFA: wrog).
 */
export function resolveNameplatePalette(p, localPlayer, isFFA = false) {
  const localTeam = localPlayer?.team || 'CYAN';
  const entityTeam = p?.team || 'ORANGE';
  const isAlly = !isFFA && !!entityTeam && entityTeam === localTeam;
  return isAlly ? _ALLY_PALETTE : _ENEMY_PALETTE;
}

function drawMiniChevron(ctx, cx, cy, halfW, riseH) {
  ctx.beginPath();
  ctx.moveTo(cx - halfW, cy + riseH);
  ctx.lineTo(cx, cy - riseH);
  ctx.lineTo(cx + halfW, cy + riseH);
  ctx.stroke();
}

function drawMiniDiamond(ctx, cx, cy, rx, ry) {
  ctx.beginPath();
  ctx.moveTo(cx, cy - ry);
  ctx.lineTo(cx + rx, cy);
  ctx.lineTo(cx, cy + ry);
  ctx.lineTo(cx - rx, cy);
  ctx.closePath();
  ctx.fill();
}

function drawMiniStar4(ctx, cx, cy, outerR, innerR) {
  ctx.beginPath();
  for (let i = 0; i < 8; i++) {
    const r = (i % 2 === 0) ? outerR : innerR;
    const ang = (i * Math.PI) / 4 - Math.PI / 2;
    const px = cx + Math.cos(ang) * r;
    const py = cy + Math.sin(ang) * r;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
  ctx.fill();
}

/**
 * Rysuje czysta wektorowa odznake stopnia wojskowego (zero emotikon / rasterow).
 */
export function drawVectorRankInsignia(ctx, rankInfo, cx, cy, size = 12, skipSave = false) {
  if (!ctx || !rankInfo) return;
  const half = size * 0.5;
  const r = Math.max(1.5, size * 0.18);

  if (!skipSave) ctx.save();
  // Tarcza naramiennika
  ctx.fillStyle = 'rgba(15, 23, 42, 0.94)';
  ctx.strokeStyle = rankInfo.borderColor || '#38bdf8';
  ctx.lineWidth = 1.05;
  ctx.beginPath();
  ctx.moveTo(cx - half + r, cy - half);
  ctx.lineTo(cx + half - r, cy - half);
  ctx.quadraticCurveTo(cx + half, cy - half, cx + half, cy - half + r);
  ctx.lineTo(cx + half, cy + half * 0.42);
  ctx.lineTo(cx, cy + half);
  ctx.lineTo(cx - half, cy + half * 0.42);
  ctx.lineTo(cx - half, cy - half + r);
  ctx.quadraticCurveTo(cx - half, cy - half, cx - half + r, cy - half);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  const col = rankInfo.tierColor || '#7dd3fc';
  ctx.fillStyle = col;
  ctx.strokeStyle = col;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'miter';

  const type = rankInfo.insigniaType || 'bars';
  const count = rankInfo.insigniaCount || 1;

  if (type === 'bars') {
    const barW = size * 0.58;
    const barH = Math.max(1.4, size * 0.13);
    if (count === 1) {
      ctx.fillRect(cx - barW * 0.5, cy - barH * 0.5 - 0.5, barW, barH);
    } else {
      ctx.fillRect(cx - barW * 0.5, cy - barH * 1.4 - 0.4, barW, barH);
      ctx.fillRect(cx - barW * 0.5, cy + barH * 0.35 - 0.4, barW, barH);
    }
  } else if (type === 'chevrons' || type === 'chevrons_bar') {
    const hw = size * 0.28;
    const rh = size * 0.11;
    ctx.lineWidth = Math.max(1.2, size * 0.11);
    const step = size * 0.20;
    const topY = cy - ((count - 1) * step * 0.5) - (type === 'chevrons_bar' ? 1.1 : 0.4);
    for (let i = 0; i < count; i++) {
      drawMiniChevron(ctx, cx, topY + i * step, hw, rh);
    }
    if (type === 'chevrons_bar') {
      ctx.fillRect(cx - hw, cy + size * 0.22, hw * 2, Math.max(1.2, size * 0.10));
    }
  } else if (type === 'diamonds') {
    const rx = size * 0.14;
    const ry = size * 0.20;
    if (count === 1) {
      drawMiniDiamond(ctx, cx, cy - 0.5, rx * 1.3, ry * 1.25);
    } else if (count === 2) {
      drawMiniDiamond(ctx, cx - size * 0.17, cy - 0.5, rx, ry);
      drawMiniDiamond(ctx, cx + size * 0.17, cy - 0.5, rx, ry);
    } else {
      drawMiniDiamond(ctx, cx, cy - size * 0.18, rx * 0.92, ry * 0.92);
      drawMiniDiamond(ctx, cx - size * 0.19, cy + size * 0.12, rx * 0.85, ry * 0.85);
      drawMiniDiamond(ctx, cx + size * 0.19, cy + size * 0.12, rx * 0.85, ry * 0.85);
    }
  } else {
    // stars / stars_crown (Major, Pulkownik, General)
    const rOut = size * 0.22;
    const rIn = rOut * 0.42;
    if (count === 1) {
      drawMiniStar4(ctx, cx, cy - 0.4, rOut * 1.2, rIn * 1.2);
    } else if (count === 2) {
      drawMiniStar4(ctx, cx - size * 0.18, cy - 0.4, rOut * 0.95, rIn * 0.95);
      drawMiniStar4(ctx, cx + size * 0.18, cy - 0.4, rOut * 0.95, rIn * 0.95);
    } else {
      drawMiniStar4(ctx, cx, cy - size * 0.17, rOut * 0.85, rIn * 0.85);
      drawMiniStar4(ctx, cx - size * 0.21, cy + size * 0.14, rOut * 0.78, rIn * 0.78);
      drawMiniStar4(ctx, cx + size * 0.21, cy + size * 0.14, rOut * 0.78, rIn * 0.78);
      if (type === 'stars_crown') {
        ctx.fillStyle = '#ef4444';
        ctx.fillRect(cx - size * 0.26, cy - size * 0.37, size * 0.52, Math.max(1.1, size * 0.09));
      }
    }
  }

  if (!skipSave) ctx.restore();
}

/**
 * Rysuje kompaktowa pigułke nad glowa postaci: wektorowa odznaka rangi + nick gracza.
 * Pomija postac lokalnego gracza, zombie, podglad kreatora oraz postacie martwe/w ragdollu.
 */
export function drawPlayerNameplate(ctx, p, options = {}) {
  if (!ctx || !p) return false;
  if (p.isDead || p.isZombie || p._isCreatorPreview) return false;
  if (p.isGibbed || (p.acidDeath && p.acidDeath.dissolved)) return false;

  const localPlayer = options.localPlayer || null;
  if (localPlayer && p === localPlayer) return false;

  if (!options.skipCulling && isPlayerCulledByCamera(p)) return false;

  const cam = options.camera || camera;
  const rawCamZoom = (cam && typeof cam.zoom === 'number' && Number.isFinite(cam.zoom) && cam.zoom > 0) ? cam.zoom : 0.75;
  if (rawCamZoom < 0.28) return false;
  const isMobile = typeof options.isMobile === 'boolean'
    ? options.isMobile
    : (typeof window !== 'undefined' ? (window.innerWidth <= 920 || window.innerHeight <= 520) : false);
  const camZoom = clamp(rawCamZoom, 0.35, 1.35);
  const targetScreenRatio = isMobile ? 0.80 : 0.94;
  const invScale = clamp(targetScreenRatio / camZoom, 0.92, 1.95);

  const isFFA = !!options.isFFA;
  const palette = resolveNameplatePalette(p, localPlayer, isFFA);
  const rankInfo = getRankInfoForEntity(p);
  const rawNameKey = (p.name && typeof p.name === 'string') ? p.name : '';
  const cachedKey = p._npRawKey;
  const cachedAlly = p._npIsAlly;
  let displayName = p._npDisplay;
  if (cachedKey !== rawNameKey || cachedAlly !== palette.isAlly || !displayName) {
    const trimmed = rawNameKey ? rawNameKey.trim() : '';
    const baseName = trimmed
      ? trimmed
      : (p.isBot ? `BOT ${(p.botIndex || 0) + 1}` : (palette.isAlly ? 'SOJUSZNIK' : 'GRACZ'));
    displayName = baseName.length > 18 ? `${baseName.slice(0, 17)}.` : baseName;
    p._npRawKey = rawNameKey;
    p._npIsAlly = palette.isAlly;
    p._npDisplay = displayName;
    p._npTextW = -1;
  }

  // Delikatne przygaszenie na duzym dystansie, aby odlegli rywale nie zaslaniali kadru
  let distAlpha = 1.0;
  if (localPlayer && typeof localPlayer.x === 'number' && typeof localPlayer.y === 'number') {
    const dx = (p.x || 0) - localPlayer.x;
    const dy = (p.y || 0) - localPlayer.y;
    const distSq = dx * dx + dy * dy;
    if (!palette.isAlly && distSq > 302500) {
      const dist = Math.sqrt(distSq);
      const t = clamp((dist - 550) / 800, 0, 1);
      distAlpha = 1.0 - t * 0.45; // do 0.55
    } else if (palette.isAlly && distSq > 490000) {
      const dist = Math.sqrt(distSq);
      const t = clamp((dist - 700) / 900, 0, 1);
      distAlpha = 1.0 - t * 0.22; // min 0.78 dla sojusznikow
    }
  }

  const anchor = resolveNameplateAnchorInto(p, _npAnchorScratch);
  if (!Number.isFinite(anchor.x) || !Number.isFinite(anchor.y)) return false;

  ctx.save();
  try {
    if (distAlpha < 0.999) ctx.globalAlpha *= distAlpha;
    ctx.translate(anchor.x, anchor.y);
    ctx.scale(invScale, invScale);

    if (ctx.font !== _NP_FONT) ctx.font = _NP_FONT;
    let textWidth = p._npTextW;
    if (!(textWidth >= 0)) {
      textWidth = Math.ceil(ctx.measureText(displayName).width);
      p._npTextW = textWidth;
    }
    const badgeSize = 11.5;
    const padX = 5;
    const gap = 4;
    const pillW = Math.ceil(padX + badgeSize + gap + textWidth + padX);
    const pillH = 16;
    const pillX = -pillW * 0.5;
    const pillY = -pillH;

    // Półprzezroczysta pigułka z subtelną ramką
    ctx.fillStyle = palette.bg;
    ctx.strokeStyle = palette.border;
    ctx.lineWidth = 1.0;
    ctx.beginPath();
    if (ctx.roundRect) ctx.roundRect(pillX, pillY, pillW, pillH, 4);
    else ctx.rect(pillX, pillY, pillW, pillH);
    ctx.fill();
    ctx.stroke();

    // Wektorowa odznaka rangi po lewej stronie (bez zagniezdzonego save/restore)
    const badgeCx = pillX + padX + badgeSize * 0.5;
    const midY = pillY + pillH * 0.5;
    drawVectorRankInsignia(ctx, rankInfo, badgeCx, midY, badgeSize, true);

    // Nick gracza po prawej stronie
    ctx.fillStyle = palette.text;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText(displayName, pillX + padX + badgeSize + gap, midY + 0.5);
    return true;
  } finally {
    ctx.restore();
  }
}
