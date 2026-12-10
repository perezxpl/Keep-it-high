// =========================================================================
// ARENAS/ARENA2/GEOMETRY.JS - MODULARNE ESTAKADY WEBP, FILARY WEZLOWE I PROP'Y
// Tiling 9-arg drawImage dla gantry_deck (512x128) i gantry_pillar_joint (140x512)
// ZERO ctx.clip(), ZERO createPattern(), ZERO gradients, ZERO shadowBlur, ZERO gCO!='source-over'
// ZERO alokacji klatkowych, ZERO EMOJIS
// =========================================================================

import {
  ARENA_2_STRUCTURES,
  ARENA_2_COVERS,
  ARENA_2_SUPPORT_PILLARS,
  ARENA_2_WALL_BRACKETS,
  ARENA_2_SUSPENSION_CABLES,
  ARENA_2_VALVE,
  ARENA_2_STEAM_VENTS,
  ARENA_2_TURBINE_ZONE
} from './layout.js';
import {
  ACID_SURGE_SYSTEM,
  _valveFxPool,
  isDockSteamGeyserActive
} from './state.js';

// Wylacznie 5 modularnych sprite'ow WebP Areny 2 (Etap 5A/5B)
const SPRITE_URLS = {
  deck: 'assets/arena2/gantry_deck.webp',
  ramp: 'assets/arena2/gantry_ramp.webp',
  pillar: 'assets/arena2/gantry_pillar_joint.webp',
  cover: 'assets/arena2/arena2_cover_barricade.webp',
  valve: 'assets/arena2/arena2_valve_console.webp'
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
  ctx.fillStyle = '#252c29';
  ctx.fill();
  ctx.strokeStyle = '#3d4743';
  ctx.lineWidth = 2;
  ctx.stroke();

  const pts = plat.surfacePoints;
  if (Array.isArray(pts) && pts.length >= 2) {
    ctx.strokeStyle = '#5c6b64';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(pts[0].x, pts[0].y + 1.5);
    for (let i = 1; i < pts.length; i++) {
      ctx.lineTo(pts[i].x, pts[i].y + 1.5);
    }
    ctx.stroke();
  }
}

// =========================================================================
// 1. KAFELKOWANIE I FILARY WEZLOWE (9-ARG DRAWIMAGE, ZERO CLIP / PATTERN)
// =========================================================================
function drawTiledGantryDeck(ctx, deckImg, x, y, width, viewLeft, viewRight) {
  if (x + width < viewLeft || x > viewRight) return;
  const tileW = deckImg.naturalWidth || 512;
  const tileH = deckImg.naturalHeight || 128;
  let offset = 0;
  while (offset < width) {
    const segW = Math.min(tileW, width - offset);
    const drawX = x + offset;
    if (drawX + segW >= viewLeft && drawX <= viewRight) {
      ctx.drawImage(deckImg, 0, 0, segW, tileH, drawX, y, segW, tileH);
    }
    offset += segW;
  }
}

function drawPillarShaftTiled(ctx, pillarImg, centerX, startY, endY) {
  if (endY <= startY) return;
  const imgW = pillarImg.naturalWidth || 140;
  const imgH = pillarImg.naturalHeight || 512;
  const shaftSy = Math.min(340, Math.max(0, imgH - 128));
  const shaftSh = Math.max(1, imgH - shaftSy);
  const dx = centerX - imgW * 0.5;
  let curY = startY;
  while (curY < endY) {
    const segH = Math.min(shaftSh, endY - curY);
    ctx.drawImage(pillarImg, 0, shaftSy, imgW, segH, dx, curY, imgW, segH);
    curY += segH;
  }
}

function drawPillarFallback(ctx, centerX, startY, endY, withCap) {
  const colW = 62;
  const left = centerX - colW * 0.5;
  const ph = endY - startY;
  if (ph <= 0) return;
  if (withCap) {
    ctx.fillStyle = '#2d3532';
    ctx.fillRect(centerX - 70, startY, 140, 24);
    ctx.fillStyle = '#202624';
    ctx.fillRect(centerX - 48, startY + 24, 96, 18);
  }
  ctx.fillStyle = '#1c2320';
  ctx.fillRect(left, startY + (withCap ? 24 : 0), colW, ph - (withCap ? 24 : 0));
  ctx.fillStyle = '#2a332f';
  ctx.fillRect(left + 8, startY + (withCap ? 24 : 0), 16, ph - (withCap ? 24 : 0));
}

export function drawArena2SupportStructures(ctx, viewLeft, viewRight, bottomY = 2400) {
  initArena2GeometryCache();
  const pillarImg = _spriteCache.get(SPRITE_URLS.pillar) || loadSprite(SPRITE_URLS.pillar);
  const hasPillar = isImageReady(pillarImg);
  const maxPillarBottom = Math.max(2400, bottomY);

  ctx.save();

  // A. Dwa przygaszone slupy z trzonu gantry_pillar_joint podwieszajace Gorna Kladke Stropowa (Y=0..580)
  ctx.globalAlpha = 0.72;
  for (let i = 0; i < ARENA_2_SUSPENSION_CABLES.length; i++) {
    const cab = ARENA_2_SUSPENSION_CABLES[i];
    if (cab.x + 70 < viewLeft || cab.x - 70 > viewRight) continue;
    if (hasPillar) {
      drawPillarShaftTiled(ctx, pillarImg, cab.x, cab.topY, cab.bottomY);
    } else {
      drawPillarFallback(ctx, cab.x, cab.topY, cab.bottomY, false);
    }
  }
  ctx.globalAlpha = 1.0;

  // B. Wsporniki scienne wpinajace estakady prosto w sciany oporowe X=0 i X=4000
  for (let i = 0; i < ARENA_2_WALL_BRACKETS.length; i++) {
    const br = ARENA_2_WALL_BRACKETS[i];
    const minX = Math.min(br.wallX, br.anchorX);
    const maxX = Math.max(br.wallX, br.anchorX);
    if (maxX < viewLeft || minX > viewRight) continue;

    const isLeft = (br.side === 'left');
    const plateW = 24;
    const plateX = isLeft ? br.wallX : (br.wallX - plateW);

    ctx.fillStyle = '#1b2320';
    ctx.fillRect(plateX, br.topY - 12, plateW, (br.botY - br.topY) + 96);
    ctx.fillStyle = '#27312d';
    ctx.fillRect(plateX + (isLeft ? 3 : 2), br.topY - 8, plateW - 5, (br.botY - br.topY) + 88);

    ctx.fillStyle = '#19211e';
    ctx.beginPath();
    ctx.moveTo(br.wallX, br.botY - 8);
    ctx.lineTo(br.anchorX, br.botY - 8);
    ctx.lineTo(br.wallX, br.botY + 72);
    ctx.closePath();
    ctx.fill();

    ctx.strokeStyle = '#2d3934';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(br.wallX, br.botY + 60);
    ctx.lineTo(br.anchorX - (isLeft ? 10 : -10), br.botY - 4);
    ctx.stroke();

    ctx.fillStyle = '#475550';
    for (let ry = br.topY + 4; ry <= br.botY + 56; ry += 38) {
      ctx.fillRect(plateX + plateW * 0.5 - 2, ry, 4, 4);
    }
  }

  // C. 5 masywnych filarow wezlowych z gantry_pillar_joint.webp schodzacych w glab kwasu (Y -> 2400)
  for (let i = 0; i < ARENA_2_SUPPORT_PILLARS.length; i++) {
    const pil = ARENA_2_SUPPORT_PILLARS[i];
    if (pil.x + 80 < viewLeft || pil.x - 80 > viewRight) continue;
    const startY = pil.capY !== undefined ? pil.capY : pil.y;
    if (maxPillarBottom <= startY) continue;

    if (hasPillar) {
      const imgW = pillarImg.naturalWidth || 140;
      const imgH = pillarImg.naturalHeight || 512;
      const headH = Math.min(340, imgH, maxPillarBottom - startY);
      ctx.drawImage(pillarImg, 0, 0, imgW, headH, pil.x - imgW * 0.5, startY, imgW, headH);
      drawPillarShaftTiled(ctx, pillarImg, pil.x, startY + headH, maxPillarBottom);
    } else {
      drawPillarFallback(ctx, pil.x, startY, maxPillarBottom, true);
    }
  }

  ctx.restore();
}

function drawJointCapPlates(ctx, viewLeft, viewRight) {
  const pillarImg = _spriteCache.get(SPRITE_URLS.pillar) || loadSprite(SPRITE_URLS.pillar);
  if (!isImageReady(pillarImg)) return;
  const imgW = pillarImg.naturalWidth || 140;
  const capSh = 92;

  for (let i = 0; i < ARENA_2_SUPPORT_PILLARS.length; i++) {
    const pil = ARENA_2_SUPPORT_PILLARS[i];
    if (pil.behindDecks) continue;
    if (pil.x + 80 < viewLeft || pil.x - 80 > viewRight) continue;
    const capY = pil.capY !== undefined ? pil.capY : pil.y;
    ctx.drawImage(pillarImg, 0, 0, imgW, capSh, pil.x - imgW * 0.5, capY, imgW, capSh);
    if (typeof pil.lowCapY === 'number') {
      ctx.drawImage(pillarImg, 0, 0, imgW, capSh, pil.x - imgW * 0.5, pil.lowCapY, imgW, capSh);
    }
  }
}

// =========================================================================
// 2. RENDEROWANIE ESTAKAD, RAMP, KRATKI WYWIEWU, OSLON I ZAWORU
// =========================================================================
function drawStructureSprite(ctx, plat, deckImg, rampImg, viewLeft, viewRight) {
  const box = plat.spriteRect || plat._polyBounds;
  if (!box) return;
  if (box.x + box.w < viewLeft || box.x > viewRight) return;

  if (plat.renderMode === 'ramp' || plat.isRamp) {
    if (isImageReady(rampImg)) {
      const rw = rampImg.naturalWidth || 720;
      const rh = rampImg.naturalHeight || 456;
      ctx.drawImage(rampImg, 0, 0, rw, rh, box.x, box.y, box.w, box.h);
    } else {
      drawPolygonFallback(ctx, plat);
    }
    return;
  }

  if (isImageReady(deckImg)) {
    drawTiledGantryDeck(ctx, deckImg, box.x, box.y, box.w, viewLeft, viewRight);
  } else {
    drawPolygonFallback(ctx, plat);
  }
}

function drawCenterPressureExhaustGrate(ctx, time, viewLeft, viewRight) {
  if (typeof ACID_SURGE_SYSTEM !== 'undefined' && ACID_SURGE_SYSTEM.disabled) return;
  const zone = ARENA_2_TURBINE_ZONE;
  if (!zone) return;
  const minX = zone.minX || 1920;
  const maxX = zone.maxX || 2160;
  if (maxX + 20 < viewLeft || minX - 20 > viewRight) return;

  const deckY = zone.bottomY || 1360;
  const grateW = maxX - minX;
  const turbPower = (typeof ACID_SURGE_SYSTEM !== 'undefined' && typeof ACID_SURGE_SYSTEM.turbinePower === 'number')
    ? ACID_SURGE_SYSTEM.turbinePower
    : 0;
  const pulse = 0.55 + 0.45 * Math.sin(time * (3.0 + turbPower * 7.5));

  ctx.save();

  // Stalowa rama kratki wywiewu na pokladzie Glownej Estakady (Y = 1360)
  ctx.fillStyle = '#1b2220';
  ctx.fillRect(minX - 8, deckY - 5, grateW + 16, 26);
  ctx.strokeStyle = '#394540';
  ctx.lineWidth = 1.6;
  ctx.strokeRect(minX - 8, deckY - 5, grateW + 16, 26);

  // Gleboki kanal wywiewowy pod kratownica
  ctx.fillStyle = '#091410';
  ctx.fillRect(minX, deckY, grateW, 17);

  // Zar/blask cisnieniowy wewnatrz komory wywiewu
  const glowA = 0.16 + turbPower * 0.42 * pulse;
  ctx.fillStyle = `rgba(78, 168, 116, ${glowA})`;
  ctx.fillRect(minX + 4, deckY + 3, grateW - 8, 12);
  if (turbPower > 0.05) {
    ctx.fillStyle = `rgba(143, 217, 168, ${0.28 * turbPower * pulse})`;
    ctx.fillRect(minX + 16, deckY - 2, grateW - 32, 6);
  }

  // Przemyslowe zebra kratownicy
  ctx.fillStyle = '#2d3733';
  for (let gx = minX + 6; gx < maxX - 6; gx += 16) {
    ctx.fillRect(gx, deckY - 3, 6, 20);
  }
  ctx.fillStyle = '#475650';
  ctx.fillRect(minX, deckY - 3, grateW, 3);

  // Paski ostrzegawcze na bocznych krawedziach kratki
  ctx.fillStyle = turbPower > 0.05 ? '#d97706' : '#57534e';
  ctx.fillRect(minX - 7, deckY - 4, 6, 10);
  ctx.fillRect(maxX + 1, deckY - 4, 6, 10);

  // Delikatna para unoszaca sie z kratownicy w spoczynku i przy aktywnym ciagu
  const wispCount = turbPower > 0.05 ? 6 : 3;
  for (let i = 0; i < wispCount; i++) {
    const prog = ((time * (0.65 + turbPower * 1.4) + i * (1 / wispCount)) % 1.0 + 1.0) % 1.0;
    const wx = minX + 24 + ((i * 43) % Math.max(40, grateW - 48)) + Math.sin(time * 2.4 + i) * 7;
    const wy = deckY - 4 - prog * (28 + turbPower * 44);
    const wr = 5 + prog * (7 + turbPower * 5);
    const wa = Math.sin(prog * Math.PI) * (0.10 + turbPower * 0.16);
    if (wa <= 0.01) continue;
    ctx.fillStyle = `rgba(143, 217, 168, ${wa})`;
    ctx.beginPath();
    ctx.arc(wx, wy, wr, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.restore();
}

function drawIndustrialCovers(ctx, viewLeft, viewRight) {
  const coverImg = _spriteCache.get(SPRITE_URLS.cover) || loadSprite(SPRITE_URLS.cover);
  const hasSprite = isImageReady(coverImg);
  const srcW = hasSprite ? (coverImg.naturalWidth || 160) : 160;
  const srcH = hasSprite ? (coverImg.naturalHeight || 120) : 120;
  const drawW = 124;
  const drawH = 93;

  for (let i = 0; i < ARENA_2_COVERS.length; i++) {
    const c = ARENA_2_COVERS[i];
    if (!c || c.intact === false || c.solid === false) continue;
    if (c.x + c.w + 16 < viewLeft || c.x - 16 > viewRight) continue;

    if (hasSprite) {
      const dx = c.x + c.w * 0.5 - drawW * 0.5;
      const dy = (c.y + c.h) - drawH;
      ctx.drawImage(coverImg, 0, 0, srcW, srcH, dx, dy, drawW, drawH);
    } else {
      ctx.fillStyle = '#2b3430';
      ctx.fillRect(c.x, c.y, c.w, c.h);
      ctx.strokeStyle = '#181e1c';
      ctx.lineWidth = 2.0;
      ctx.strokeRect(c.x, c.y, c.w, c.h);
    }
  }
}

export function drawArena2EmergencyValve(ctx, time, viewLeft, viewRight) {
  const v = ARENA_2_VALVE;
  if (!v || v.disabled || (typeof ACID_SURGE_SYSTEM !== 'undefined' && ACID_SURGE_SYSTEM.disabled)) return;
  if (v.x + v.w + 70 < viewLeft || v.x - 70 > viewRight) return;

  const valveImg = _spriteCache.get(SPRITE_URLS.valve) || loadSprite(SPRITE_URLS.valve);
  const hasSprite = isImageReady(valveImg);

  ctx.save();
  const isFlashing = v.hitFlashTimer > 0;
  const surgeState = ACID_SURGE_SYSTEM.state;
  const isReady = (v.state === 'READY' && surgeState === 'CALM');
  const isTriggered = (v.state === 'TRIGGERED');
  const isCooldown = (v.state === 'COOLDOWN');

  if (hasSprite) {
    const srcW = valveImg.naturalWidth || 150;
    const srcH = valveImg.naturalHeight || 170;
    const drawW = 90;
    const drawH = 102;
    const dx = v.cx - drawW * 0.5;
    const dy = (v.y + v.h) - drawH;
    ctx.drawImage(valveImg, 0, 0, srcW, srcH, dx, dy, drawW, drawH);
    if (isFlashing) {
      ctx.fillStyle = 'rgba(254, 240, 138, 0.28)';
      ctx.fillRect(v.x + 4, v.y + 8, v.w - 8, v.h - 12);
    }
  } else {
    ctx.fillStyle = isFlashing ? '#cbd5e1' : '#252d2a';
    ctx.fillRect(v.x, v.y + 8, v.w, v.h - 8);
    ctx.strokeStyle = '#3f4a45';
    ctx.lineWidth = 1.6;
    ctx.strokeRect(v.x, v.y + 8, v.w, v.h - 8);
  }

  // Dyskretny status LED nad konsola
  const pulse = 0.55 + 0.45 * Math.sin(time * (isTriggered ? 16.0 : 5.0));
  const ledCol = isTriggered
    ? `rgba(239, 68, 68, ${pulse})`
    : (isReady ? `rgba(78, 168, 116, ${pulse})` : 'rgba(245, 158, 11, 0.85)');
  ctx.fillStyle = '#0f1714';
  ctx.beginPath();
  ctx.arc(v.cx, v.y + 10, 5.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = ledCol;
  ctx.beginPath();
  ctx.arc(v.cx, v.y + 10, 3.8, 0, Math.PI * 2);
  ctx.fill();

  // Etykieta taktyczna oraz pasek HP po trafieniu
  ctx.font = '900 9px monospace';
  ctx.textAlign = 'center';
  if (isTriggered) {
    ctx.fillStyle = '#fca5a5';
    ctx.fillText('PRZECIAZONY / ZRZUT', v.cx, v.y - 8);
  } else if (isCooldown) {
    ctx.fillStyle = '#fcd34d';
    ctx.fillText(`CHLODZENIE ${Math.ceil(v.cooldownTimer)}S`, v.cx, v.y - 8);
  } else if (!isReady) {
    ctx.fillStyle = '#94a3b8';
    ctx.fillText('ZRZUT AKTYWNY', v.cx, v.y - 8);
  } else {
    ctx.fillStyle = '#8fd9a8';
    ctx.fillText('ZAWOR ZRZUTU', v.cx, v.y - 8);
  }

  if (v.state === 'READY' && v.hp < v.maxHp) {
    const barW = 50;
    const barH = 5;
    const bx = v.cx - barW * 0.5;
    const by = v.y - 20;
    ctx.fillStyle = '#0c1411';
    ctx.fillRect(bx - 1, by - 1, barW + 2, barH + 2);
    ctx.fillStyle = '#4ea874';
    ctx.fillRect(bx, by, Math.max(0, (v.hp / v.maxHp) * barW), barH);
  }

  // Iskry i para zaworu z prealokowanej puli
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
  if (typeof ACID_SURGE_SYSTEM !== 'undefined' && ACID_SURGE_SYSTEM.disabled) return;
  for (let i = 0; i < ARENA_2_STEAM_VENTS.length; i++) {
    const vent = ARENA_2_STEAM_VENTS[i];
    if (!vent) continue;
    const vw = vent.w || 64;
    if (vent.x + vw < viewLeft || vent.x - vw > viewRight) continue;
    const active = isDockSteamGeyserActive(vent);
    const vx = vent.x - vw * 0.5;
    const vy = vent.y - 4;

    ctx.fillStyle = '#1b2320';
    ctx.fillRect(vx, vy, vw, 8);
    ctx.strokeStyle = active ? '#cbd5e1' : '#475550';
    ctx.lineWidth = 1.4;
    ctx.strokeRect(vx, vy, vw, 8);

    ctx.fillStyle = active ? '#6cc490' : '#52615b';
    for (let sx = vx + 6; sx < vx + vw - 4; sx += 10) {
      ctx.fillRect(sx, vy + 2, 5, 4);
    }
  }
}

export function drawArena2PlatformsAndCovers(ctx, viewLeft, viewRight) {
  initArena2GeometryCache();
  const time = performance.now() * 0.001;
  const deckImg = _spriteCache.get(SPRITE_URLS.deck) || loadSprite(SPRITE_URLS.deck);
  const rampImg = _spriteCache.get(SPRITE_URLS.ramp) || loadSprite(SPRITE_URLS.ramp);

  // 1. Najpierw rampy skosne (ich konce wsuwaja sie czysto pod plyty wezlowe)
  for (let i = 0; i < ARENA_2_STRUCTURES.length; i++) {
    const s = ARENA_2_STRUCTURES[i];
    if (s && s.isRamp) {
      drawStructureSprite(ctx, s, deckImg, rampImg, viewLeft, viewRight);
    }
  }

  // 2. Poziome estakady kafelkowane gantry_deck.webp
  for (let i = 0; i < ARENA_2_STRUCTURES.length; i++) {
    const s = ARENA_2_STRUCTURES[i];
    if (s && s.isClosedPolygon && !s.isRamp) {
      drawStructureSprite(ctx, s, deckImg, rampImg, viewLeft, viewRight);
    }
  }

  // 3. Gorne plyty wezlowe filarow zakrywajace szew tor <-> rampa
  drawJointCapPlates(ctx, viewLeft, viewRight);

  // 4. Kratka wywiewu cisnieniowego na Glownej Estakadzie, oslony, gejzery i zawor
  drawCenterPressureExhaustGrate(ctx, time, viewLeft, viewRight);
  drawIndustrialCovers(ctx, viewLeft, viewRight);
  drawDockSteamVentGrates(ctx, time, viewLeft, viewRight);
  drawArena2EmergencyValve(ctx, time, viewLeft, viewRight);
}
