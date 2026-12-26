// =========================================================================
// HAZARDS/RENDERER.JS - PROCEDURY RENDEROWANIA WYBUCHOWYCH BECZEK I KAŁUŻ
// Architektura arkusza sprite'ów (Barrel Sprite Sheet 512x704, 4x4):
// - Kolumny (4 stany zniszczenia): Intact -> Damaged -> Leaking -> Critical/Fuse
// - Wiersze (4 typy beczek): Explosive, Toxic, Cryo, Ordnance
// - Wsparcie dla pełnej ciągłej rotacji 2D (rolling physics), iskier lontu,
//   rozbryzgów kwasu oraz akceleracji GPU za pomocą OffscreenCanvas.
// Standard: 60 FPS, zero shadowBlur w pętli renderowania.
// =========================================================================

import { hazardsState } from './state.js';
import {
  BARREL_SPAWN_FADE_FRAMES,
  BARREL_MEDIUM_FUSE_SEC,
  BARREL_TUNNEL_FUSE_SEC,
  isBarrelBehindForeground
} from './barrelMechanics.js';

export const SPRITE_SHEET_URL = './assets/barrels_spritesheet.svg?v=v442_barrel_spritesheet';
export const SPRITE_CELL_W = 128;
export const SPRITE_CELL_H = 176;
export const SPRITE_BODY_W = 92;
export const SPRITE_BODY_H = 140;

export const BARREL_ROW_MAP = {
  EXPLOSIVE: 0,
  TOXIC: 1,
  CRYO: 2,
  ORDNANCE: 3
};

let _barrelSpritesheetImg = null;
let _isLoaded = false;
let _offscreenCanvas = null;
let _acidPoolCanvas = null;

/**
 * Zwraca zbuforowane płótno kałuży kwasu (OffscreenCanvas) do szybkiego drawImage
 */
function getAcidPoolCanvas() {
  if (!_acidPoolCanvas && typeof document !== 'undefined') {
    try {
      const c = document.createElement('canvas');
      c.width = 128;
      c.height = 32;
      const offCtx = c.getContext('2d');
      if (offCtx) {
        const grad = offCtx.createRadialGradient(64, 16, 2, 64, 16, 64);
        grad.addColorStop(0, 'rgba(74, 222, 128, 1.0)');
        grad.addColorStop(0.65, 'rgba(22, 163, 74, 0.75)');
        grad.addColorStop(1, 'rgba(20, 83, 45, 0)');
        offCtx.fillStyle = grad;
        offCtx.beginPath();
        offCtx.ellipse(64, 16, 64, 15, 0, 0, Math.PI * 2);
        offCtx.fill();
      }
      _acidPoolCanvas = c;
    } catch (_) {}
  }
  return _acidPoolCanvas;
}

/**
 * Inicjalizuje i wczytuje arkusz sprite'ów beczek do pamięci podręcznej Canvas
 */
export function initBarrelSpritesheet() {
  if (typeof Image === 'undefined') return;
  if (!_barrelSpritesheetImg) {
    _barrelSpritesheetImg = new Image();
    _barrelSpritesheetImg.onload = () => {
      _isLoaded = true;
      try {
        if (typeof document !== 'undefined') {
          const off = document.createElement('canvas');
          off.width = 512;
          off.height = 704;
          const offCtx = off.getContext('2d');
          if (offCtx) {
            offCtx.drawImage(_barrelSpritesheetImg, 0, 0);
            _offscreenCanvas = off;
          }
        }
      } catch (e) {
        // Fallback: bezpośredni drawImage z _barrelSpritesheetImg
      }
    };
    _barrelSpritesheetImg.onerror = (err) => {
      console.warn('[HAZARDS] Nie udalo sie zaladowac sprite sheetu beczek:', err);
    };
    _barrelSpritesheetImg.src = SPRITE_SHEET_URL;
  }
}

/**
 * Zwraca instancję obrazu lub zbuforowanego płótna sprite sheetu
 */
export function getBarrelSpritesheet() {
  if (!_barrelSpritesheetImg) {
    initBarrelSpritesheet();
  }
  return _offscreenCanvas || _barrelSpritesheetImg;
}

/**
 * Określa kolumnę stanu zniszczenia w arkuszu sprite'ów (0-3)
 */
function getBarrelStateColumn(b) {
  // Stan 3: CRITICAL (lont syczący przed wybuchem lub HP <= 0)
  if (b.fuseTimer > 0 || b.isExploding || b.hp <= 0) {
    return 3;
  }
  // Stan 2: LEAKING / BURNING (HP poniżej 40%)
  if (b.hp <= b.maxHp * 0.4) {
    return 2;
  }
  // Stan 1: DAMAGED (HP poniżej 80%)
  if (b.hp < b.maxHp * 0.8) {
    return 1;
  }
  // Stan 0: INTACT (pełne lub prawie pełne HP)
  return 0;
}

/**
 * Rysuje dynamiczne iskry i syczący ogień lontu nad korkiem beczki w stanie krytycznym
 */
function drawDynamicFuseSparks(ctx, b, w, h) {
  const isToxic = (b.type === 'TOXIC');
  const bungX = -w * 0.22;
  const bungY = -h * 0.5 - 2;

  const now = performance.now();
  const pulse = Math.sin(now * 0.04);
  const sparkRadius = 3.5 + Math.abs(pulse) * 2.5;

  ctx.save();
  ctx.translate(bungX, bungY);

  // Rdzeń rozbłysku
  ctx.fillStyle = isToxic ? '#86efac' : '#fef08a';
  ctx.beginPath();
  ctx.arc(0, 0, sparkRadius * 0.55, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = isToxic ? '#22c55e' : '#f97316';
  ctx.beginPath();
  ctx.arc(0, 0, sparkRadius, 0, Math.PI * 2);
  ctx.fill();

  // Wystrzeliwane losowe iglice iskier (zero shadowBlur)
  ctx.strokeStyle = isToxic ? '#bbf7d0' : '#ffffff';
  ctx.lineWidth = 1.4;
  for (let s = 0; s < 4; s++) {
    const ang = (now * 0.02 + s * 1.57) % (Math.PI * 2);
    const dist = 5 + ((s * 7 + (now * 0.05)) % 11);
    const ex = Math.cos(ang) * dist;
    const ey = -Math.abs(Math.sin(ang) * dist) - 2;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(ex, ey);
    ctx.stroke();
  }

  ctx.restore();
}

/**
 * Rysuje awaryjną sylwetkę wektorową beczki zanim SVG załaduje się do bufora GPU
 */
function drawFallbackBarrelVector(ctx, typeKey, w, h) {
  const halfW = w * 0.5;
  const halfH = h * 0.5;
  const bodyColors = {
    EXPLOSIVE: '#dc2626',
    TOXIC: '#16a34a',
    CRYO: '#0284c7',
    ORDNANCE: '#52525b'
  };
  ctx.fillStyle = bodyColors[typeKey] || '#dc2626';
  ctx.fillRect(-halfW, -halfH, w, h);
  ctx.strokeStyle = '#09090b';
  ctx.lineWidth = 1.4;
  ctx.strokeRect(-halfW, -halfH, w, h);

  // Obręcze stalowe i pas ostrzegawczy
  ctx.fillStyle = '#18181b';
  ctx.fillRect(-halfW - 1, -halfH, w + 2, 3);
  ctx.fillRect(-halfW - 1, halfH - 3, w + 2, 3);
  ctx.fillRect(-halfW - 0.5, -halfH + h * 0.30, w + 1, 2.5);
  ctx.fillRect(-halfW - 0.5, -halfH + h * 0.66, w + 1, 2.5);

  ctx.fillStyle = '#facc15';
  ctx.fillRect(-halfW + 3, -3.5, w - 6, 7);
}

/**
 * Rysuje pojedynczą beczkę ze sprite sheetu z pełną obsługą kąta, izolacji stanu Canvas i stanów zniszczenia
 */
function drawSingleBarrel(ctx, b) {
  if (!ctx || !b) return;
  const w = b.w || 26;
  const h = b.h || 38;
  const typeKey = (b.type || 'EXPLOSIVE').toUpperCase();
  const rowIndex = BARREL_ROW_MAP[typeKey] ?? 0;
  const colIndex = getBarrelStateColumn(b);

  ctx.save();
  try {
    ctx.globalAlpha = (b.spawnFadeTimer > 0)
      ? Math.max(0.15, Math.min(1.0, 1.0 - b.spawnFadeTimer / BARREL_SPAWN_FADE_FRAMES))
      : 1.0;
    ctx.globalCompositeOperation = 'source-over';
    ctx.shadowBlur = 0;
    ctx.shadowColor = 'transparent';
    ctx.translate(b.x + w * 0.5, b.y + h * 0.5);

    if (b.angle) {
      ctx.rotate(b.angle);
    }

    const spriteSource = getBarrelSpritesheet();
    const canDrawSprite = !!(_isLoaded && spriteSource && (spriteSource.naturalWidth > 0 || spriteSource.width > 0)) ||
      !!(spriteSource && spriteSource.width > 0 && spriteSource.height > 0 && !(typeof HTMLImageElement !== 'undefined' && spriteSource instanceof HTMLImageElement && !spriteSource.complete));

    if (canDrawSprite) {
      const sx = colIndex * SPRITE_CELL_W;
      const sy = rowIndex * SPRITE_CELL_H;
      const drawW = w * (SPRITE_CELL_W / SPRITE_BODY_W);
      const drawH = h * (SPRITE_CELL_H / SPRITE_BODY_H);

      ctx.drawImage(
        spriteSource,
        sx, sy, SPRITE_CELL_W, SPRITE_CELL_H,
        -drawW * 0.5, -drawH * 0.5, drawW, drawH
      );
    } else {
      drawFallbackBarrelVector(ctx, typeKey, w, h);
    }

    // Dynamiczne cząsteczki i snopy iskier dla stanu krytycznego (lont) lub podpalenia
    if (b.fuseTimer > 0 || b.isExploding || b.burnTimer > 0 || b.cracked) {
      if (b.fuseTimer > 0 || b.cracked) {
        const pulse = 0.5 + 0.5 * Math.sin(performance.now() * 0.032);
        ctx.strokeStyle = b.type === 'TOXIC' ? '#4ade80' : '#ef4444';
        ctx.lineWidth = 1.6 + pulse * 1.4;
        ctx.strokeRect(-w * 0.5 - 2, -h * 0.5 - 2, w + 4, h + 4);
      }
      drawDynamicFuseSparks(ctx, b, w, h);
      if (b.burnTimer > 0) {
        const now = performance.now() * 0.012;
        const sway = Math.sin(now + b.x * 0.1) * 3.0;
        const flameH = 14 + Math.cos(now * 1.7) * 4;
        ctx.fillStyle = 'rgba(249, 115, 22, 0.85)';
        ctx.beginPath();
        ctx.moveTo(-w * 0.35, -h * 0.25);
        ctx.quadraticCurveTo(-w * 0.4, -h * 0.5 - flameH * 0.6, sway, -h * 0.5 - flameH);
        ctx.quadraticCurveTo(w * 0.4, -h * 0.5 - flameH * 0.6, w * 0.35, -h * 0.25);
        ctx.closePath();
        ctx.fill();

        ctx.fillStyle = 'rgba(254, 240, 138, 0.9)';
        ctx.beginPath();
        ctx.moveTo(-w * 0.18, -h * 0.3);
        ctx.quadraticCurveTo(-w * 0.2, -h * 0.5 - flameH * 0.35, sway * 0.6, -h * 0.5 - flameH * 0.62);
        ctx.quadraticCurveTo(w * 0.2, -h * 0.5 - flameH * 0.35, w * 0.18, -h * 0.3);
        ctx.closePath();
        ctx.fill();
      }
    }
  } finally {
    ctx.restore();
  }
}

/**
 * Rysuje kałuże rozlanego kwasu na podłożu ze zbuforowanego OffscreenCanvas oraz cullingiem
 */
function drawAcidPools(ctx, viewLeft, viewRight, viewTop, viewBottom) {
  const pools = hazardsState.acidPools;
  if (!pools || pools.length === 0) return;

  const acidCanv = getAcidPoolCanvas();

  for (let i = 0; i < pools.length; i++) {
    const pool = pools[i];
    const r = pool.radius || 65;
    const angle = pool.angle || 0;

    // Culling w przestrzeni widoku kamery 2D z marginesem na promień i nachylenie
    if (pool.x + r < viewLeft || pool.x - r > viewRight || pool.y + r < viewTop || pool.y - r > viewBottom) {
      continue;
    }

    const alpha = Math.min(1.0, pool.timer / 1.5) * 0.78;

    ctx.save();
    ctx.translate(pool.x, pool.y);
    if (Math.abs(angle) > 0.005) {
      ctx.rotate(angle);
    }

    if (acidCanv) {
      ctx.globalAlpha = alpha;
      ctx.drawImage(acidCanv, -r, -7.5, r * 2, 15);
    } else {
      ctx.fillStyle = `rgba(22, 163, 74, ${alpha * 0.65})`;
      ctx.beginPath();
      ctx.ellipse(0, 0, r, 7.5, 0, 0, Math.PI * 2);
      ctx.fill();
    }

    // 3 bąble kwasu w lokalnym układzie obróconym o angle (zgodnie z nachyleniem podłoża)
    ctx.fillStyle = `rgba(187, 247, 208, ${alpha * 0.9})`;
    ctx.beginPath();
    for (let j = 0; j < 3; j++) {
      const bx = Math.sin(pool.bubbleAnim + j * 1.6) * (r * 0.6);
      const by = Math.cos(pool.bubbleAnim * 0.8 + j) * 2.5;
      ctx.moveTo(bx + 1.5, by - 2);
      ctx.arc(bx, by - 2, 1.5, 0, Math.PI * 2);
    }
    ctx.fill();

    ctx.restore();
  }
}

/**
 * Wylicza prostokat widoku kamery z marginesem (zero alokacji - wpisuje do _viewBounds)
 */
const _viewBounds = { left: 0, right: 0, top: 0, bottom: 0 };

function computeHazardViewBounds(ctx, camera) {
  const zoom = (camera && typeof camera.zoom === 'number' && camera.zoom > 0) ? camera.zoom : 0.6;
  const fallbackW = (typeof window !== 'undefined' && window.innerWidth)
    ? window.innerWidth
    : ((ctx.canvas && (ctx.canvas.clientWidth || ctx.canvas.width)) || 1280);
  const fallbackH = (typeof window !== 'undefined' && window.innerHeight)
    ? window.innerHeight
    : ((ctx.canvas && (ctx.canvas.clientHeight || ctx.canvas.height)) || 720);
  const viewW = (camera && typeof camera.viewWidth === 'number' && camera.viewWidth > 0) ? camera.viewWidth : (fallbackW / zoom);
  const viewH = (camera && typeof camera.viewHeight === 'number' && camera.viewHeight > 0) ? camera.viewHeight : (fallbackH / zoom);
  const camX = (camera && typeof camera.x === 'number') ? camera.x : 0;
  const camY = (camera && typeof camera.y === 'number') ? camera.y : 0;
  _viewBounds.left = camX - 120;
  _viewBounds.right = camX + viewW + 120;
  _viewBounds.top = camY - 120;
  _viewBounds.bottom = camY + viewH + 120;
  return _viewBounds;
}

/**
 * Rysuje korpusy beczek i kaluze kwasu (PRZED warstwa przedniego planu fg)
 */
export function drawBarrels(ctx, camera) {
  if (!ctx) return;
  const vb = computeHazardViewBounds(ctx, camera);

  ctx.save();
  try {
    ctx.globalAlpha = 1.0;
    ctx.globalCompositeOperation = 'source-over';
    ctx.shadowBlur = 0;
    ctx.shadowColor = 'transparent';

    // 1. Kałuże kwasu na podłożu (renderowane pod beczkami)
    drawAcidPools(ctx, vb.left, vb.right, vb.top, vb.bottom);

    // 2. Aktywne beczki ze sprite sheetu z cullingiem X i Y
    const barrels = hazardsState.barrels;
    for (let i = 0; i < barrels.length; i++) {
      const b = barrels[i];
      if (!b || b.isDead) continue;
      const bw = b.w || 26;
      const bh = b.h || 38;
      if (b.x + bw < vb.left || b.x > vb.right || b.y + bh < vb.top || b.y > vb.bottom) continue;
      drawSingleBarrel(ctx, b);
    }
  } finally {
    ctx.restore();
  }
}

/**
 * Rysuje bezalokacyjny znacznik ostrzegawczy NAD przednim planem (fg)
 * dla beczek na loncie wewnatrz zakrytego tunelu.
 */
export function drawBarrelTunnelWarnings(ctx, camera) {
  if (!ctx) return;
  const barrels = hazardsState.barrels;
  if (!barrels || barrels.length === 0) return;

  const arenaId = hazardsState.currentArenaId;
  let anyUrgent = false;
  for (let i = 0; i < barrels.length; i++) {
    const b = barrels[i];
    if (b && !b.isDead && (b.fuseTimer > 0 || b.isExploding)) {
      anyUrgent = true;
      break;
    }
  }
  if (!anyUrgent) return;

  const vb = computeHazardViewBounds(ctx, camera);
  const pulse = 0.5 + 0.5 * Math.sin(performance.now() * 0.036);

  ctx.save();
  try {
    ctx.globalAlpha = 1.0;
    ctx.globalCompositeOperation = 'source-over';
    ctx.shadowBlur = 0;
    ctx.shadowColor = 'transparent';

    for (let i = 0; i < barrels.length; i++) {
      const b = barrels[i];
      if (!b || b.isDead || !(b.fuseTimer > 0 || b.isExploding)) continue;
      const bw = b.w || 26;
      const bh = b.h || 38;
      const cx = b.x + bw * 0.5;
      const cy = b.y + bh * 0.5;
      if (cx + 40 < vb.left || cx - 40 > vb.right || cy + 40 < vb.top || cy - 40 > vb.bottom) continue;
      if (!b.inCoveredTunnel && !isBarrelBehindForeground(cx, cy, arenaId)) continue;

      const isToxic = (b.type === 'TOXIC');
      const ringColor = isToxic ? '#4ade80' : '#ef4444';
      const maxFuse = b.inCoveredTunnel ? BARREL_TUNNEL_FUSE_SEC : BARREL_MEDIUM_FUSE_SEC;
      const fuseFrac = Math.max(0, Math.min(1, (b.fuseTimer || 0) / maxFuse));

      // Pulsujacy pierscien ostrzegawczy
      ctx.globalAlpha = 0.55 + pulse * 0.45;
      ctx.strokeStyle = ringColor;
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.arc(cx, cy, 18 + pulse * 9, 0, Math.PI * 2);
      ctx.stroke();

      // Trojkat ostrzegawczy z wykrzyknikiem (zero emotikonow, zero gradientow)
      ctx.globalAlpha = 0.96;
      ctx.fillStyle = '#09090b';
      ctx.beginPath();
      ctx.moveTo(cx, cy - 13);
      ctx.lineTo(cx + 12, cy + 8);
      ctx.lineTo(cx - 12, cy + 8);
      ctx.closePath();
      ctx.fill();

      ctx.strokeStyle = ringColor;
      ctx.lineWidth = 2.0;
      ctx.stroke();

      ctx.fillStyle = '#facc15';
      ctx.fillRect(cx - 1.5, cy - 6, 3, 7);
      ctx.fillRect(cx - 1.5, cy + 3, 3, 2.5);

      // Kompaktowy pasek postepu lontu pod trojkatem
      const barW = 28;
      const barX = cx - barW * 0.5;
      const barY = cy + 12;
      ctx.fillStyle = '#09090b';
      ctx.fillRect(barX - 1, barY - 1, barW + 2, 5);
      ctx.fillStyle = ringColor;
      ctx.fillRect(barX, barY, barW * fuseFrac, 3);
    }
  } finally {
    ctx.restore();
  }
}

/**
 * Kompatybilna procedura renderowania wszystkich zagrożeń (ciała beczek + ostrzeżenia tunelowe)
 */
export function drawHazards(ctx, camera) {
  drawBarrels(ctx, camera);
  drawBarrelTunnelWarnings(ctx, camera);
}

// Inicjalizacja przy ładowaniu modułu w przeglądarce
if (typeof window !== 'undefined') {
  initBarrelSpritesheet();
}
