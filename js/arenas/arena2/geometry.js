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
  ARENA_2_VALVE,
  ARENA_2_STEAM_VENTS,
  getActiveHangingPipes
} from './layout.js';
import {
  ACID_SURGE_SYSTEM,
  _ceilingPipeSparks,
  _valveFxPool,
  isDockSteamGeyserActive
} from './state.js';

// Wylacznie 7 istniejacych sprite'ow WebP platform w assets/arena2/
const SPRITE_URLS = {
  plat_A_top_left: 'assets/arena2/arena2_bastion_west.webp',
  plat_B_top_right: 'assets/arena2/arena2_bastion_east.webp',
  center_hub: 'assets/arena2/arena2_center_hub.webp',
  ramp_west_cascade: 'assets/arena2/arena2_ramp_west.webp',
  ramp_east_cascade: 'assets/arena2/arena2_ramp_west.webp',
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
// Paleta dopasowana do krawedzi WebP (#1c252e, #293540, rdza #3b2b22 - zero #000)
// =========================================================================
export function drawArena2SupportStructures(ctx, viewLeft, viewRight, bottomY = 2400) {
  ctx.save();

  // A. Opcjonalne pionowe wieszaki (jesli zdefiniowane)
  for (let i = 0; i < ARENA_2_SUSPENSION_CABLES.length; i++) {
    const cab = ARENA_2_SUSPENSION_CABLES[i];
    if (cab.x + 12 < viewLeft || cab.x - 12 > viewRight) continue;
    ctx.fillStyle = '#1c252e';
    ctx.fillRect(cab.x - cab.thickness * 0.5 - 1, cab.topY, cab.thickness + 2, cab.bottomY - cab.topY);
    ctx.fillStyle = '#293540';
    ctx.fillRect(cab.x - cab.thickness * 0.5, cab.topY, cab.thickness * 0.5, cab.bottomY - cab.topY);
  }

  // B. Ciezkie konsole i wsporniki scienne wpinajace bastiony prosto w sciany X=0 i X=4000
  for (let i = 0; i < ARENA_2_WALL_BRACKETS.length; i++) {
    const br = ARENA_2_WALL_BRACKETS[i];
    const minX = Math.min(br.wallX, br.anchorX);
    const maxX = Math.max(br.wallX, br.anchorX);
    if (maxX < viewLeft || minX > viewRight) continue;

    const isLeft = (br.side === 'left');
    const plateW = 26;
    const plateX = isLeft ? br.wallX : (br.wallX - plateW);

    // Masywna plyta kotwiaca na scianie nosnej
    ctx.fillStyle = '#1c252e';
    ctx.fillRect(plateX, br.topY - 26, plateW, (br.botY - br.topY) + 120);
    ctx.fillStyle = '#293540';
    ctx.fillRect(plateX + (isLeft ? 4 : 2), br.topY - 22, plateW - 6, (br.botY - br.topY) + 112);

    // Glowna konsola trapezowa pod bastionem
    ctx.fillStyle = '#1c252e';
    ctx.beginPath();
    ctx.moveTo(br.wallX, br.topY - 10);
    ctx.lineTo(br.anchorX, br.topY + 26);
    ctx.lineTo(br.anchorX, br.topY + 76);
    ctx.lineTo(br.wallX, br.botY + 78);
    ctx.closePath();
    ctx.fill();

    // Wewnetrzna stalowa zebra i rdzawy pas wzmacniajacy
    ctx.fillStyle = '#293540';
    ctx.beginPath();
    ctx.moveTo(br.wallX, br.topY + 14);
    ctx.lineTo(br.anchorX - (isLeft ? 24 : -24), br.topY + 38);
    ctx.lineTo(br.anchorX - (isLeft ? 24 : -24), br.topY + 64);
    ctx.lineTo(br.wallX, br.botY + 46);
    ctx.closePath();
    ctx.fill();

    ctx.strokeStyle = '#3b2b22';
    ctx.lineWidth = 7;
    ctx.beginPath();
    ctx.moveTo(br.wallX, br.botY + 62);
    ctx.lineTo(br.anchorX - (isLeft ? 10 : -10), br.topY + 62);
    ctx.stroke();

    ctx.strokeStyle = '#293540';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(br.wallX, br.topY + 2);
    ctx.lineTo(br.anchorX, br.topY + 34);
    ctx.stroke();

    // Nity kotwiace na plycie sciennej
    ctx.fillStyle = '#475569';
    for (let ry = br.topY; ry <= br.botY + 60; ry += 42) {
      ctx.fillRect(plateX + plateW * 0.5 - 2.5, ry, 5, 5);
    }
  }

  // C. Masywne filary betonowo-stalowe pod dokami oraz po bokach center_hub (X=2000 otwarte na wir)
  const maxPillarBottom = Math.max(2400, bottomY);
  for (let i = 0; i < ARENA_2_SUPPORT_PILLARS.length; i++) {
    const pil = ARENA_2_SUPPORT_PILLARS[i];
    if (pil.x + pil.w + 40 < viewLeft || pil.x - 40 > viewRight) continue;

    const ph = maxPillarBottom - pil.y;
    if (ph <= 0) continue;

    // Glowica kolumny i korpus betonowo-stalowy
    ctx.fillStyle = '#293540';
    ctx.fillRect(pil.x - 8, pil.y, pil.w + 16, 28);
    ctx.fillStyle = '#3b2b22';
    ctx.fillRect(pil.x - 6, pil.y + 22, pil.w + 12, 6);

    ctx.fillStyle = '#1c252e';
    ctx.fillRect(pil.x, pil.y + 28, pil.w, ph);

    // Krawedz swiatlocienia i boczne fazowanie kolumny
    ctx.fillStyle = '#293540';
    ctx.fillRect(pil.x + 6, pil.y + 28, Math.max(8, Math.round(pil.w * 0.26)), ph);
    ctx.fillStyle = '#3b2b22';
    ctx.fillRect(pil.x + pil.w - 12, pil.y + 28, 4, ph);
    ctx.fillStyle = '#151c24';
    ctx.fillRect(pil.x + pil.w - 8, pil.y + 28, 8, ph);

    ctx.strokeStyle = '#293540';
    ctx.lineWidth = 2;
    ctx.strokeRect(pil.x, pil.y + 28, pil.w, ph);

    // Poprzeczne opaski stalowe i rdzawienie co 150 px
    for (let ry = pil.y + 95; ry < maxPillarBottom; ry += 150) {
      ctx.fillStyle = '#293540';
      ctx.fillRect(pil.x - 4, ry, pil.w + 8, 14);
      ctx.fillStyle = '#3b2b22';
      ctx.fillRect(pil.x - 4, ry + 11, pil.w + 8, 4);
      ctx.fillStyle = '#475569';
      ctx.fillRect(pil.x + 4, ry + 5, 4, 4);
      ctx.fillRect(pil.x + pil.w - 8, ry + 5, 4, 4);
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

function drawCeilingPipeSparks(ctx, viewLeft, viewRight) {
  if (!_ceilingPipeSparks || _ceilingPipeSparks.length === 0) return;
  const vL = (typeof viewLeft === 'number') ? viewLeft : -100;
  const vR = (typeof viewRight === 'number') ? viewRight : 5000;
  ctx.save();
  for (let i = 0; i < _ceilingPipeSparks.length; i++) {
    const sp = _ceilingPipeSparks[i];
    if (sp.x < vL || sp.x > vR) continue;
    const alpha = Math.max(0, 1.0 - sp.life / sp.maxLife);
    ctx.fillStyle = sp.color;
    ctx.globalAlpha = alpha;
    ctx.fillRect(sp.x - 1, sp.y - 1, 2.4, 2.4);
  }
  ctx.restore();
}

function drawPipeChainToGirder(ctx, topX, botX, botY) {
  // Dzwigar stropowy przy Y = 0..22
  ctx.fillStyle = '#1c252e';
  ctx.fillRect(topX - 18, 0, 36, 16);
  ctx.fillStyle = '#293540';
  ctx.fillRect(topX - 12, 16, 24, 10);
  ctx.fillStyle = '#3b2b22';
  ctx.fillRect(topX - 10, 22, 20, 4);

  // Segmentowany lancuch stalowy uginajacy sie razem z rura
  const dx = botX - topX;
  const dy = botY - 24;
  const len = Math.hypot(dx, dy);
  if (len <= 4) return;
  const links = Math.max(4, Math.floor(len / 22));

  ctx.strokeStyle = '#1c252e';
  ctx.lineWidth = 7;
  ctx.beginPath();
  ctx.moveTo(topX, 24);
  ctx.lineTo(botX, botY);
  ctx.stroke();

  ctx.strokeStyle = '#293540';
  ctx.lineWidth = 3.6;
  ctx.beginPath();
  ctx.moveTo(topX, 24);
  ctx.lineTo(botX, botY);
  ctx.stroke();

  // Wyrazne ogniwa lancucha wzdluz linii naciagu
  ctx.fillStyle = '#3b2b22';
  for (let k = 1; k < links; k += 2) {
    const t = k / links;
    const lx = topX + dx * t;
    const ly = 24 + dy * t;
    ctx.fillRect(lx - 4, ly - 6, 8, 12);
  }
  ctx.fillStyle = '#475569';
  for (let k = 0; k <= links; k += 2) {
    const t = k / links;
    const lx = topX + dx * t;
    const ly = 24 + dy * t;
    ctx.fillRect(lx - 2.5, ly - 3, 5, 6);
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

    // Wyrazne pionowe lancuchy do dzwigarow stropu Y=0 (uginajace sie razem z rura)
    const leftRelX = -halfW + 34;
    const rightRelX = halfW - 34;
    const leftBotX = cx + leftRelX * cosA - (-halfH) * sinA;
    const leftBotY = cy + leftRelX * sinA + (-halfH) * cosA;
    const rightBotX = cx + rightRelX * cosA - (-halfH) * sinA;
    const rightBotY = cy + rightRelX * sinA + (-halfH) * cosA;
    drawPipeChainToGirder(ctx, p.x + 34, leftBotX, leftBotY);
    drawPipeChainToGirder(ctx, p.x + pw - 34, rightBotX, rightBotY);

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

// Punkt podmiany na sprite konsoli zaworu awaryjnego po dostarczeniu assetu
export function drawArena2EmergencyValve(ctx, time, viewLeft, viewRight) {
  const v = ARENA_2_VALVE;
  if (!v) return;
  if (v.x + v.w + 70 < viewLeft || v.x - 70 > viewRight) return;

  ctx.save();
  const isFlashing = v.hitFlashTimer > 0;
  const surgeState = ACID_SURGE_SYSTEM.state;
  const isReady = (v.state === 'READY' && surgeState === 'CALM');
  const isTriggered = (v.state === 'TRIGGERED');
  const isCooldown = (v.state === 'COOLDOWN');

  // Podstawa i korpus konsoli na center_hub
  ctx.fillStyle = '#0f172a';
  ctx.fillRect(v.x - 4, v.y + v.h - 8, v.w + 8, 8);
  ctx.fillStyle = isFlashing ? '#cbd5e1' : '#1e293b';
  ctx.fillRect(v.x, v.y + 8, v.w, v.h - 14);
  ctx.strokeStyle = '#334155';
  ctx.lineWidth = 1.6;
  ctx.strokeRect(v.x, v.y + 8, v.w, v.h - 14);

  // Zielony zbiornik cisnienia z lewej strony konsoli
  const tankX = v.x + 4;
  const tankY = v.y + 12;
  const tankW = 13;
  const tankH = 32;
  ctx.fillStyle = '#052e16';
  ctx.fillRect(tankX, tankY, tankW, tankH);

  let pressureFill = 1.0;
  if (isTriggered) pressureFill = 0.12;
  else if (isCooldown) pressureFill = Math.max(0.05, 1.0 - (v.cooldownTimer / (v.cooldownDuration || 15)));
  const fillH = Math.round((tankH - 4) * pressureFill);
  ctx.fillStyle = isTriggered ? '#ef4444' : (isCooldown ? '#f59e0b' : '#10b981');
  ctx.fillRect(tankX + 2, tankY + tankH - 2 - fillH, tankW - 4, fillH);
  ctx.strokeStyle = '#475569';
  ctx.lineWidth = 1.2;
  ctx.strokeRect(tankX, tankY, tankW, tankH);

  // Czerwone kolo zaworu po prawej stronie konsoli
  const wheelX = v.x + 30;
  const wheelY = v.y + 27;
  const wheelR = 11;
  ctx.save();
  ctx.translate(wheelX, wheelY);
  ctx.rotate(v.wheelAngle || 0);
  ctx.strokeStyle = isCooldown ? '#64748b' : (isFlashing ? '#fef08a' : '#ef4444');
  ctx.lineWidth = 3.2;
  ctx.beginPath();
  ctx.arc(0, 0, wheelR, 0, Math.PI * 2);
  ctx.stroke();
  ctx.lineWidth = 2.0;
  ctx.beginPath();
  ctx.moveTo(-wheelR, 0);
  ctx.lineTo(wheelR, 0);
  ctx.moveTo(0, -wheelR);
  ctx.lineTo(0, wheelR);
  ctx.stroke();
  ctx.fillStyle = '#e2e8f0';
  ctx.beginPath();
  ctx.arc(0, 0, 3.0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  // Dioda statusu u gory konsoli
  const pulse = 0.55 + 0.45 * Math.sin(time * (isTriggered ? 16.0 : 5.0));
  const ledCol = isTriggered
    ? `rgba(239, 68, 68, ${pulse})`
    : (isReady ? `rgba(34, 197, 94, ${pulse})` : 'rgba(245, 158, 11, 0.85)');
  ctx.fillStyle = ledCol;
  ctx.beginPath();
  ctx.arc(v.cx, v.y + 4, 4.2, 0, Math.PI * 2);
  ctx.fill();

  // Etykieta taktyczna oraz pasek HP po trafieniu
  ctx.font = '900 9px monospace';
  ctx.textAlign = 'center';
  if (isTriggered) {
    ctx.fillStyle = '#fca5a5';
    ctx.fillText('PRZECIAZONY / ZRZUT', v.cx, v.y - 10);
  } else if (isCooldown) {
    ctx.fillStyle = '#fcd34d';
    ctx.fillText(`CHLODZENIE ${Math.ceil(v.cooldownTimer)}S`, v.cx, v.y - 10);
  } else if (!isReady) {
    ctx.fillStyle = '#94a3b8';
    ctx.fillText('ZRZUT AKTYWNY', v.cx, v.y - 10);
  } else {
    ctx.fillStyle = '#86efac';
    ctx.fillText('ZAWOR ZRZUTU', v.cx, v.y - 10);
  }

  if (v.state === 'READY' && v.hp < v.maxHp) {
    const barW = 46;
    const barH = 5;
    const bx = v.cx - barW * 0.5;
    const by = v.y - 22;
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(bx - 1, by - 1, barW + 2, barH + 2);
    ctx.fillStyle = '#22c55e';
    ctx.fillRect(bx, by, Math.max(0, (v.hp / v.maxHp) * barW), barH);
  }

  // Iskry i zielona para zaworu z prealokowanej puli
  for (let i = 0; i < _valveFxPool.length; i++) {
    const fx = _valveFxPool[i];
    if (!fx.active) continue;
    const alpha = Math.max(0, 1.0 - fx.life / fx.maxLife);
    ctx.globalAlpha = fx.kind === 1 ? alpha * 0.55 : alpha;
    ctx.fillStyle = fx.color;
    if (fx.kind === 1) {
      ctx.beginPath();
      ctx.arc(fx.x, fx.y, fx.r, 0, Math.PI * 2);
      ctx.fill();
    } else {
      ctx.fillRect(fx.x - 1.4, fx.y - 1.4, 2.8, 2.8);
    }
  }
  ctx.globalAlpha = 1.0;

  ctx.restore();
}

function drawDockSteamVentGrates(ctx, time, viewLeft, viewRight) {
  for (let i = 0; i < ARENA_2_STEAM_VENTS.length; i++) {
    const vent = ARENA_2_STEAM_VENTS[i];
    if (!vent) continue;
    const vw = vent.w || 56;
    if (vent.x + vw < viewLeft || vent.x - vw > viewRight) continue;
    const active = isDockSteamGeyserActive(vent);
    const vx = vent.x - vw * 0.5;
    const vy = vent.y - 4;

    ctx.fillStyle = '#1e293b';
    ctx.fillRect(vx, vy, vw, 8);
    ctx.strokeStyle = active ? '#e2e8f0' : '#475569';
    ctx.lineWidth = 1.4;
    ctx.strokeRect(vx, vy, vw, 8);

    ctx.fillStyle = active ? '#38bdf8' : '#64748b';
    for (let sx = vx + 6; sx < vx + vw - 4; sx += 10) {
      ctx.fillRect(sx, vy + 2, 5, 4);
    }
  }
}

export function drawArena2PlatformsAndCovers(ctx, viewLeft, viewRight) {
  initArena2GeometryCache();
  const time = performance.now() * 0.001;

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

  // 4. Przemyslowe oslony balistyczne, kratki gejzerow i zawor awaryjny
  drawIndustrialCovers(ctx, viewLeft, viewRight);
  drawDockSteamVentGrates(ctx, time, viewLeft, viewRight);
  drawArena2EmergencyValve(ctx, time, viewLeft, viewRight);
}
