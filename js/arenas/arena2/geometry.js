// =========================================================================
// ARENAS/ARENA2/GEOMETRY.JS - SPRITE'Y WEBP, PODPORY KONSTRUKCYJNE I OSLONY
// Rysowanie bezposrednie przez drawImage + frustum culling + lustro ramp (scale -1, 1)
// Warstwa niekolizyjnych podpor za platformami: filary, wsporniki boczne i ciegna
// ZERO ctx.clip(), ZERO createPattern(), ZERO gradients, ZERO shadowBlur, ZERO gCO!='source-over'
// =========================================================================

import {
  ARENA_2_STRUCTURES,
  ARENA_2_COVERS,
  ARENA_2_HANGING_PIPES,
  ARENA_2_SUPPORT_PILLARS,
  ARENA_2_WALL_BRACKETS,
  ARENA_2_SUSPENSION_CABLES,
  getActiveHangingPipes
} from './layout.js';
import {
  drawCeilingPipeSparks
} from './state.js';

// Wylacznie 7 istniejacych sprite'ow WebP platform w assets/arena2/
const SPRITE_URLS = {
  plat_A_top_left: 'assets/arena2/arena2_bastion_west.webp',
  plat_B_top_right: 'assets/arena2/arena2_bastion_east.webp',
  center_hub: 'assets/arena2/arena2_center_hub.webp',
  ramp_top_left: 'assets/arena2/arena2_ramp_west.webp',
  ramp_top_right: 'assets/arena2/arena2_ramp_west.webp',
  ramp_bot_left: 'assets/arena2/arena2_ramp_west.webp',
  ramp_bot_right: 'assets/arena2/arena2_ramp_west.webp',
  plat_C_bot_left: 'assets/arena2/arena2_lower_dock_west.webp',
  plat_D_bot_right: 'assets/arena2/arena2_lower_dock_east.webp',
  pipe_bridge: 'assets/arena2/arena2_pipe_bridge.webp'
};

const _spriteCache = new Map();
let _assetsInitDone = false;

function isImageReady(img) {
  return !!(img && img.complete && img.naturalWidth > 0 && img.naturalHeight > 0);
}

function loadSprite(url) {
  if (_spriteCache.has(url)) return _spriteCache.get(url);
  const img = new Image();
  img.onerror = () => {};
  img.src = url;
  _spriteCache.set(url, img);
  return img;
}

export function initArena2GeometryCache() {
  if (_assetsInitDone || typeof Image === 'undefined') return _spriteCache;
  _assetsInitDone = true;
  const keys = Object.keys(SPRITE_URLS);
  for (let i = 0; i < keys.length; i++) {
    loadSprite(SPRITE_URLS[keys[i]]);
  }
  return _spriteCache;
}

if (typeof window !== 'undefined') {
  initArena2GeometryCache();
}

function drawPolygonFallback(ctx, plat) {
  const poly = plat.polygon;
  if (!Array.isArray(poly) || poly.length < 3) return;
  ctx.beginPath();
  ctx.moveTo(poly[0].x, poly[0].y);
  for (let i = 1; i < poly.length; i++) {
    ctx.lineTo(poly[i].x, poly[i].y);
  }
  ctx.closePath();
  ctx.fillStyle = '#1e293b';
  ctx.fill();
  ctx.strokeStyle = '#475569';
  ctx.lineWidth = 2;
  ctx.stroke();

  const pts = plat.surfacePoints;
  if (Array.isArray(pts) && pts.length >= 2) {
    ctx.strokeStyle = '#f59e0b';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(pts[0].x, pts[0].y + 2);
    for (let i = 1; i < pts.length; i++) {
      ctx.lineTo(pts[i].x, pts[i].y + 2);
    }
    ctx.stroke();
  }
}

// =========================================================================
// 1. NIEKOLIZYJNA WARSTWA PODPOR KONSTRUKCYJNYCH (RYSOWANA ZA PLATFORMAMI)
// =========================================================================
export function drawArena2SupportStructures(ctx, viewLeft, viewRight, bottomY = 2400) {
  ctx.save();

  // A. Pionowe ciegna i lancuchy podtrzymujace bastiony i hub pod stropem
  for (let i = 0; i < ARENA_2_SUSPENSION_CABLES.length; i++) {
    const cab = ARENA_2_SUSPENSION_CABLES[i];
    if (cab.x + 12 < viewLeft || cab.x - 12 > viewRight) continue;
    ctx.fillStyle = '#0b1118';
    ctx.fillRect(cab.x - cab.thickness * 0.5 - 1, cab.topY, cab.thickness + 2, cab.bottomY - cab.topY);
    ctx.fillStyle = '#1f2b38';
    ctx.fillRect(cab.x - cab.thickness * 0.5, cab.topY, cab.thickness * 0.5, cab.bottomY - cab.topY);
  }

  // B. Boczne wsporniki kratownicowe kotwiczace gorne bastiony do scian hali
  for (let i = 0; i < ARENA_2_WALL_BRACKETS.length; i++) {
    const br = ARENA_2_WALL_BRACKETS[i];
    const minX = Math.min(br.wallX, br.anchorX);
    const maxX = Math.max(br.wallX, br.anchorX);
    if (maxX < viewLeft || minX > viewRight) continue;

    ctx.fillStyle = '#0e1620';
    ctx.beginPath();
    ctx.moveTo(br.wallX, br.topY - 24);
    ctx.lineTo(br.anchorX, br.topY + 14);
    ctx.lineTo(br.anchorX, br.topY + 52);
    ctx.lineTo(br.wallX, br.botY + 54);
    ctx.closePath();
    ctx.fill();

    ctx.strokeStyle = '#1f2d3c';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(br.wallX, br.topY - 12);
    ctx.lineTo(br.anchorX, br.topY + 34);
    ctx.moveTo(br.wallX, br.botY + 40);
    ctx.lineTo(br.anchorX, br.topY + 46);
    ctx.stroke();

    ctx.fillStyle = '#18232f';
    ctx.fillRect(br.side === 'left' ? 0 : br.wallX - 18, br.topY - 40, 18, 260);
  }

  // C. Masywne betonowo-stalowe filary schodzace z dolnych dokow i huba w glab kwasu
  const maxPillarBottom = Math.max(2400, bottomY);
  for (let i = 0; i < ARENA_2_SUPPORT_PILLARS.length; i++) {
    const pil = ARENA_2_SUPPORT_PILLARS[i];
    if (pil.x + pil.w + 40 < viewLeft || pil.x - 40 > viewRight) continue;

    const ph = maxPillarBottom - pil.y;
    if (ph <= 0) continue;

    // Glowica kolumny
    ctx.fillStyle = '#17222d';
    ctx.fillRect(pil.x - 6, pil.y, pil.w + 12, 22);

    // Trzon betonowo-stalowy w ciemnej palecie tla
    ctx.fillStyle = '#0d151e';
    ctx.fillRect(pil.x, pil.y + 18, pil.w, ph);

    // Krawedz swiatlocienia cylindrycznego
    ctx.fillStyle = '#1b2836';
    ctx.fillRect(pil.x + 5, pil.y + 18, Math.max(4, pil.w * 0.22), ph);
    ctx.fillStyle = '#060a0f';
    ctx.fillRect(pil.x + pil.w - 7, pil.y + 18, 7, ph);

    // Poprzeczne opaski nitowane co 140 px
    ctx.fillStyle = '#1e2c3a';
    for (let ry = pil.y + 80; ry < maxPillarBottom; ry += 140) {
      ctx.fillRect(pil.x - 3, ry, pil.w + 6, 12);
    }

    // Stalowa kratownica rozporowa miedzy para filarow centralnego huba
    if (typeof pil.pairX === 'number') {
      const spanX1 = pil.x + pil.w;
      const spanX2 = pil.pairX;
      ctx.strokeStyle = '#182430';
      ctx.lineWidth = 4;
      ctx.beginPath();
      for (let cy = pil.y + 40; cy < maxPillarBottom - 120; cy += 150) {
        ctx.moveTo(spanX1, cy);
        ctx.lineTo(spanX2, cy + 120);
        ctx.moveTo(spanX2, cy);
        ctx.lineTo(spanX1, cy + 120);
      }
      ctx.stroke();
    }
  }

  ctx.restore();
}

// =========================================================================
// 2. RENDEROWANIE BRYL PLATFORM (4 RAMPY -> 2 BASTIONY, 2 DOKI, HUB) + RURY + OSLONY
// =========================================================================
function drawStructureSprite(ctx, plat, viewLeft, viewRight) {
  const box = plat.spriteRect || plat._polyBounds;
  if (!box) return;
  if (box.x + box.w < viewLeft || box.x > viewRight) return;

  const url = plat.spriteUrl || SPRITE_URLS[plat.id];
  const img = url ? (_spriteCache.get(url) || loadSprite(url)) : null;

  if (isImageReady(img)) {
    if (plat.flipX) {
      ctx.save();
      ctx.translate(box.x + box.w, box.y);
      ctx.scale(-1, 1);
      ctx.drawImage(img, 0, 0, box.w, box.h);
      ctx.restore();
    } else {
      ctx.drawImage(img, box.x, box.y, box.w, box.h);
    }
  } else {
    drawPolygonFallback(ctx, plat);
  }
}

function drawHangingCeilingPipes(ctx, viewLeft, viewRight) {
  const activePipes = (typeof getActiveHangingPipes === 'function') ? getActiveHangingPipes() : ARENA_2_HANGING_PIPES;
  const pipes = (activePipes && activePipes.length > 0) ? activePipes : ARENA_2_HANGING_PIPES;
  const pipeImg = _spriteCache.get(SPRITE_URLS.pipe_bridge) || loadSprite(SPRITE_URLS.pipe_bridge);
  const hasSprite = isImageReady(pipeImg);

  for (let i = 0; i < pipes.length; i++) {
    const p = pipes[i];
    if (!p) continue;
    if (p.x + p.w < viewLeft || p.x > viewRight) continue;

    const pw = p.w || 680;
    const ph = p.h || 24;
    const cx = p.x + pw * 0.5;
    const cy = p.y + ph * 0.5;
    const angle = p.angle || 0;
    const cosA = Math.cos(angle);
    const sinA = Math.sin(angle);
    const halfW = pw * 0.5;
    const halfH = ph * 0.5;

    // Dynamiczne ciegna lancuchowe od stropu Y=0 do uginajacej sie rury
    ctx.strokeStyle = '#1f2b38';
    ctx.lineWidth = 3.2;
    ctx.beginPath();
    const leftRelX = -halfW + 28;
    const rightRelX = halfW - 28;
    ctx.moveTo(p.x + 28, 0);
    ctx.lineTo(cx + leftRelX * cosA - (-halfH) * sinA, cy + leftRelX * sinA + (-halfH) * cosA);
    ctx.moveTo(p.x + pw - 28, 0);
    ctx.lineTo(cx + rightRelX * cosA - (-halfH) * sinA, cy + rightRelX * sinA + (-halfH) * cosA);
    ctx.stroke();

    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(angle);

    if (hasSprite) {
      const off = p.spriteOffset || { dx: 0, dy: -7, w: pw, h: 140 };
      ctx.drawImage(pipeImg, -halfW + (off.dx || 0), -halfH + (off.dy || -7), off.w || pw, off.h || 140);
    } else {
      ctx.fillStyle = '#334155';
      ctx.fillRect(-halfW, -halfH, pw, ph);
      ctx.strokeStyle = '#64748b';
      ctx.lineWidth = 2;
      ctx.strokeRect(-halfW, -halfH, pw, ph);
    }

    ctx.restore();
  }

  drawCeilingPipeSparks(ctx, viewLeft, viewRight);
}

function drawIndustrialCovers(ctx, viewLeft, viewRight) {
  for (let i = 0; i < ARENA_2_COVERS.length; i++) {
    const c = ARENA_2_COVERS[i];
    if (!c || c.intact === false || c.solid === false) continue;
    if (c.x + c.w < viewLeft || c.x > viewRight) continue;

    // Lekka przemyslowa sylwetka oslony balistycznej (Canvas 2.5D, latwa podmiana na WebP)
    ctx.fillStyle = '#253241';
    ctx.beginPath();
    ctx.moveTo(c.x + 6, c.y);
    ctx.lineTo(c.x + c.w - 6, c.y);
    ctx.lineTo(c.x + c.w, c.y + 8);
    ctx.lineTo(c.x + c.w, c.y + c.h);
    ctx.lineTo(c.x, c.y + c.h);
    ctx.lineTo(c.x, c.y + 8);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = '#3b4c5e';
    ctx.fillRect(c.x + 6, c.y + 2, c.w - 12, 6);

    ctx.fillStyle = '#d97706';
    ctx.fillRect(c.x + 4, c.y + 11, c.w - 8, 5);
    ctx.fillStyle = '#0f172a';
    for (let sx = c.x + 8; sx < c.x + c.w - 8; sx += 12) {
      ctx.fillRect(sx, c.y + 11, 5, 5);
    }

    ctx.fillStyle = '#151e28';
    ctx.fillRect(c.x + 4, c.y + c.h - 10, c.w - 8, 8);

    ctx.strokeStyle = '#0b1016';
    ctx.lineWidth = 2.0;
    ctx.strokeRect(c.x, c.y, c.w, c.h);

    ctx.fillStyle = '#64748b';
    ctx.fillRect(c.x + 5, c.y + c.h - 6, 3, 3);
    ctx.fillRect(c.x + c.w - 8, c.y + c.h - 6, 3, 3);
  }
}

export function drawArena2PlatformsAndCovers(ctx, viewLeft, viewRight) {
  initArena2GeometryCache();

  // 1. Najpierw 4 rampy skosne (ich konce wsuwaja sie czysto pod krawedzie bastionow i huba)
  for (let i = 0; i < ARENA_2_STRUCTURES.length; i++) {
    const s = ARENA_2_STRUCTURES[i];
    if (s && s.isRamp) {
      drawStructureSprite(ctx, s, viewLeft, viewRight);
    }
  }

  // 2. Bastiony gorne, centralny hub i dolne doki
  for (let i = 0; i < ARENA_2_STRUCTURES.length; i++) {
    const s = ARENA_2_STRUCTURES[i];
    if (s && s.isClosedPolygon && !s.isRamp) {
      drawStructureSprite(ctx, s, viewLeft, viewRight);
    }
  }

  // 3. Wiszace rury sufitowe z fizyka uginania
  drawHangingCeilingPipes(ctx, viewLeft, viewRight);

  // 4. Przemyslowe oslony balistyczne
  drawIndustrialCovers(ctx, viewLeft, viewRight);
}
