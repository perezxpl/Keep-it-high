// =========================================================================
// PLAYER/RENDERER/ORBITALSPRITECACHE.JS
// Lekki offscreen sprite-cache dla dalekiego zoomu panoramicznego (zoom < 0.28).
// Wypieka prawdziwy model postaci (callback bakeFn) do malej puli canvasow
// 80x96 px (skala 0.60) z limitem MAX_BAKES_PER_FRAME = 1 i odswiezaniem
// round-robin co ~12 klatek. Na glownym ctx: ZERO clip(), ZERO gradientow,
// ZERO shadowBlur, ZERO tekstow, ZERO alokacji po rozgrzaniu puli.
// Pelny fallback humanoidalny w headless Node lub przed pierwszym wypiekiem.
// Czysty modul lisciowy DAG (0 importow, 0 cykli). ZERO EMOJIS.
// =========================================================================

export const ORBITAL_SPRITE_W = 80;
export const ORBITAL_SPRITE_H = 96;
export const ORBITAL_SPRITE_SCALE = 0.60;
export const ORBITAL_SPRITE_ANCHOR_X = 40;
export const ORBITAL_SPRITE_ANCHOR_Y = 74;

export const ORBITAL_SPRITE_DRAW_W = ORBITAL_SPRITE_W / ORBITAL_SPRITE_SCALE;
export const ORBITAL_SPRITE_DRAW_H = ORBITAL_SPRITE_H / ORBITAL_SPRITE_SCALE;
export const ORBITAL_SPRITE_DRAW_OFF_X = ORBITAL_SPRITE_ANCHOR_X / ORBITAL_SPRITE_SCALE;
export const ORBITAL_SPRITE_DRAW_OFF_Y = ORBITAL_SPRITE_ANCHOR_Y / ORBITAL_SPRITE_SCALE;

export const MAX_CACHED_SPRITES = 24;
export const MAX_BAKES_PER_FRAME = 1;
export const BAKE_REFRESH_FRAMES = 12;

const FRAME_GAP_MS = 8;

const _cacheState = {
  frameCounter: 1,
  bakesThisFrame: 0,
  lastCallMs: 0,
  usageSeq: 0,
  totalBakes: 0,
  totalDraws: 0,
  totalSpriteHits: 0,
  totalFallbackDraws: 0,
  createdCanvases: 0,
  canvasUnavailable: false
};

const _pool = new Array(MAX_CACHED_SPRITES);
for (let i = 0; i < MAX_CACHED_SPRITES; i++) {
  _pool[i] = {
    entity: null,
    entityId: null,
    canvas: null,
    ctx: null,
    hasSprite: false,
    lastBakedFrame: -1000,
    lastSeenFrame: -1,
    lastUsedSeq: 0,
    bakedFacing: 1,
    weaponId: '',
    postureKey: 0,
    team: '',
    costumeSkin: '',
    torsoColor: '',
    headgearStyle: ''
  };
}

function nowMs() {
  if (typeof performance !== 'undefined' && typeof performance.now === 'function') {
    return performance.now();
  }
  return Date.now();
}

function hasCanvasFactory() {
  if (typeof document !== 'undefined' && typeof document.createElement === 'function') {
    return true;
  }
  if (typeof OffscreenCanvas === 'function') {
    return true;
  }
  return false;
}

function createOffscreenSurface(w, h) {
  try {
    if (typeof document !== 'undefined' && typeof document.createElement === 'function') {
      const c = document.createElement('canvas');
      if (c && typeof c.getContext === 'function') {
        c.width = w;
        c.height = h;
        const cctx = c.getContext('2d');
        if (cctx) {
          _cacheState.createdCanvases++;
          return { canvas: c, ctx: cctx };
        }
      }
    }
    if (typeof OffscreenCanvas === 'function') {
      const c = new OffscreenCanvas(w, h);
      const cctx = c.getContext('2d');
      if (cctx) {
        _cacheState.createdCanvases++;
        return { canvas: c, ctx: cctx };
      }
    }
  } catch (_) {
    return null;
  }
  return null;
}

function resolveFacingDir(p) {
  if (p.yaw !== undefined && Number.isFinite(p.yaw)) {
    return Math.cos(p.yaw) >= 0 ? 1 : -1;
  }
  return (p.facing < 0) ? -1 : 1;
}

function resolvePostureKey(p) {
  const base = p.isProne ? 2 : (p.isCrouching ? 1 : 0);
  return base | (p.isJuggernaut ? 4 : 0);
}

function resolveWeaponKey(p) {
  if (p.currentWeapon && typeof p.currentWeapon.id === 'string') return p.currentWeapon.id;
  if (typeof p.weapon === 'string') return p.weapon;
  return '';
}

function acquireSlot(p) {
  const hasId = (p.id !== undefined && p.id !== null && p.id !== '');
  let emptyIdx = -1;
  let lruIdx = 0;
  let lruSeq = _pool[0].lastUsedSeq;

  for (let i = 0; i < MAX_CACHED_SPRITES; i++) {
    const s = _pool[i];
    if (s.entity === p) {
      s.lastUsedSeq = ++_cacheState.usageSeq;
      return s;
    }
    if (hasId && s.entityId === p.id) {
      s.entity = p;
      s.lastUsedSeq = ++_cacheState.usageSeq;
      return s;
    }
    if (emptyIdx < 0 && s.entity === null) {
      emptyIdx = i;
    }
    if (s.lastUsedSeq < lruSeq) {
      lruSeq = s.lastUsedSeq;
      lruIdx = i;
    }
  }

  const target = _pool[emptyIdx >= 0 ? emptyIdx : lruIdx];
  target.entity = p;
  target.entityId = hasId ? p.id : null;
  target.hasSprite = false;
  target.lastBakedFrame = -1000;
  target.lastSeenFrame = -1;
  target.lastUsedSeq = ++_cacheState.usageSeq;
  target.bakedFacing = 1;
  target.weaponId = '';
  target.postureKey = 0;
  target.team = '';
  target.costumeSkin = '';
  target.torsoColor = '';
  target.headgearStyle = '';
  return target;
}

function advanceFrameIfNeeded(slot, tNow) {
  if (slot.lastSeenFrame === _cacheState.frameCounter || (_cacheState.lastCallMs > 0 && (tNow - _cacheState.lastCallMs) >= FRAME_GAP_MS)) {
    _cacheState.frameCounter++;
    _cacheState.bakesThisFrame = 0;
  }
  slot.lastSeenFrame = _cacheState.frameCounter;
}

/**
 * Recznie rozpoczyna nowa klatke cache'u (opcjonalne — cache wykrywa tez klatki automatycznie).
 */
export function beginOrbitalSpriteFrame() {
  _cacheState.frameCounter++;
  _cacheState.bakesThisFrame = 0;
}

/**
 * Resetuje stan cache'u (uzywane w testach i przy zmianie trybu/areny).
 */
export function resetOrbitalSpriteCache(dropCanvases = false) {
  _cacheState.frameCounter = 1;
  _cacheState.bakesThisFrame = 0;
  _cacheState.lastCallMs = 0;
  _cacheState.usageSeq = 0;
  _cacheState.totalBakes = 0;
  _cacheState.totalDraws = 0;
  _cacheState.totalSpriteHits = 0;
  _cacheState.totalFallbackDraws = 0;
  _cacheState.canvasUnavailable = false;
  if (dropCanvases) {
    _cacheState.createdCanvases = 0;
  }
  for (let i = 0; i < MAX_CACHED_SPRITES; i++) {
    const s = _pool[i];
    s.entity = null;
    s.entityId = null;
    if (dropCanvases) {
      s.canvas = null;
      s.ctx = null;
    }
    s.hasSprite = false;
    s.lastBakedFrame = -1000;
    s.lastSeenFrame = -1;
    s.lastUsedSeq = 0;
    s.bakedFacing = 1;
    s.weaponId = '';
    s.postureKey = 0;
    s.team = '';
    s.costumeSkin = '';
    s.torsoColor = '';
    s.headgearStyle = '';
  }
}

/**
 * Zwraca telemetrie cache'u sprite'ow orbitalnych (bez alokacji poza zwracanym obiektem).
 */
export function getOrbitalSpriteCacheStats() {
  let cachedCount = 0;
  for (let i = 0; i < MAX_CACHED_SPRITES; i++) {
    if (_pool[i].hasSprite) cachedCount++;
  }
  return {
    frameCounter: _cacheState.frameCounter,
    bakesThisFrame: _cacheState.bakesThisFrame,
    totalBakes: _cacheState.totalBakes,
    totalDraws: _cacheState.totalDraws,
    totalSpriteHits: _cacheState.totalSpriteHits,
    totalFallbackDraws: _cacheState.totalFallbackDraws,
    createdCanvases: _cacheState.createdCanvases,
    cachedCount,
    maxSprites: MAX_CACHED_SPRITES,
    maxBakesPerFrame: MAX_BAKES_PER_FRAME
  };
}

/**
 * Proporcjonalna, stonowana sylwetka humanoidalna (glowa/helm, tulow, dwie nogi, plecak, bron).
 * Uzywana w headless Node (brak canvasu) oraz tymczasowo przez max 1-9 klatek przed wypiekiem.
 * ZERO shadowBlur, ZERO gradientow, ZERO clip(), ZERO text, ZERO alokacji.
 */
export function drawHumanoidFallbackSilhouette(ctx, p, centerX, floorY, facingDir, isLocal) {
  const team = p.team || '';
  const vestCol = isLocal
    ? '#575342'
    : (team === 'CYAN' ? '#334e63' : (team === 'ORANGE' ? '#5c4435' : '#4a3d42'));
  const teamPatch = isLocal
    ? '#e2c95f'
    : (team === 'CYAN' ? '#38bdf8' : (team === 'ORANGE' ? '#d97b43' : '#c06b6b'));
  const darkGear = '#1b222c';
  const pantsCol = '#2a333f';
  const helmetCol = '#3b4654';
  const skinCol = '#8f7d6d';

  if (p.isProne) {
    // Lezaca proporcjonalna sylwetka
    ctx.fillStyle = pantsCol;
    ctx.fillRect(centerX - facingDir * 24, floorY - 12, facingDir * 22, 9);
    ctx.fillStyle = vestCol;
    ctx.fillRect(centerX - facingDir * 4, floorY - 14, facingDir * 20, 11);
    ctx.fillStyle = teamPatch;
    ctx.fillRect(centerX + facingDir * 3, floorY - 13, facingDir * 7, 3);
    ctx.fillStyle = helmetCol;
    ctx.fillRect(centerX + facingDir * 14, floorY - 16, facingDir * 11, 10);
    ctx.fillStyle = darkGear;
    ctx.fillRect(centerX + facingDir * 16, floorY - 10, facingDir * 24, 4);
    return;
  }

  const jugg = p.isJuggernaut ? 1.12 : 1.0;
  const crouch = !!p.isCrouching;
  const legH = Math.round((crouch ? 16 : 26) * jugg);
  const torsoH = Math.round((crouch ? 19 : 24) * jugg);
  const torsoW = Math.round(18 * jugg);
  const torsoTop = floorY - legH - torsoH;
  const headY = torsoTop - 13;

  // Dwie nogi w wykroku
  ctx.fillStyle = darkGear;
  ctx.fillRect(centerX - facingDir * 7 - 3, floorY - legH, 6, legH);
  ctx.fillStyle = pantsCol;
  ctx.fillRect(centerX + facingDir * 4 - 3, floorY - legH, 6, legH);

  // Plecak taktyczny za plecami
  ctx.fillStyle = darkGear;
  ctx.fillRect(centerX - facingDir * (torsoW * 0.5 + 4) - 3, torsoTop + 3, 6, torsoH - 8);

  // Tulow z kamizelka taktyczna
  ctx.fillStyle = vestCol;
  ctx.fillRect(centerX - torsoW * 0.5, torsoTop, torsoW, torsoH);

  // Dyskretna naszywka druzyny na barku/piersi
  ctx.fillStyle = teamPatch;
  ctx.fillRect(centerX + facingDir * 1 - 3, torsoTop + 4, 6, 4);

  // Glowa / twarz + helm
  ctx.fillStyle = skinCol;
  ctx.fillRect(centerX - 5, headY + 5, 10, 7);
  ctx.fillStyle = helmetCol;
  ctx.fillRect(centerX - 7, headY, 14, 7);

  // Ramie i karabin skierowane w strone celowania
  const gunY = torsoTop + 8;
  ctx.fillStyle = darkGear;
  ctx.fillRect(
    facingDir >= 0 ? centerX - 2 : centerX - 28,
    gunY,
    30,
    4
  );
  ctx.fillRect(
    facingDir >= 0 ? centerX + 14 : centerX - 38,
    gunY + 1,
    24,
    2.5
  );
}

/**
 * Estetyczny, smukly pasek HP z wyraznym odstepem nad helmem, dyskretnym znacznikiem
 * druzyny po lewej oraz mikro-trojkatem dla lokalnego gracza.
 * ZERO shadowBlur, ZERO gradientow, ZERO clip(), ZERO text, ZERO alokacji.
 */
function drawOrbitalHealthBar(ctx, p, centerX, floorY, isLocal) {
  let headTopY = floorY - (p.isProne ? 22 : (p.isCrouching ? 52 : (p.isJuggernaut ? 82 : 76)));
  if (p.head && typeof p.head.y === 'number' && Number.isFinite(p.head.y)) {
    const poseTop = p.head.y - (p.isJuggernaut ? 18 : 13);
    if (poseTop < headTopY) headTopY = poseTop;
  }

  const barGap = 26;
  const barW = 60;
  const barH = 10;
  const pipW = 7;
  const pipGap = 3;
  const barX = centerX - barW * 0.5;
  const barY = headTopY - barGap - barH;

  const team = p.team || '';
  const teamCol = isLocal
    ? '#fde047'
    : (team === 'CYAN' ? '#38bdf8' : (team === 'ORANGE' ? '#fb923c' : '#f87171'));

  const maxHp = p.maxHp || 100;
  const hpFrac = Math.max(0, Math.min(1, (p.hp ?? maxHp) / maxHp));

  // Subtelne ciemne tlo paska i lewego znacznika druzyny
  ctx.fillStyle = 'rgba(10, 14, 20, 0.75)';
  ctx.fillRect(barX - pipW - pipGap - 2, barY - 2, barW + pipW + pipGap + 4, barH + 4);

  // Dyskretny znacznik druzyny po lewej stronie paska
  ctx.fillStyle = teamCol;
  ctx.fillRect(barX - pipW - pipGap, barY, pipW, barH);

  // Czyste wypelnienie kolorem zdrowia
  ctx.fillStyle = hpFrac > 0.5 ? '#34d399' : (hpFrac > 0.25 ? '#eab308' : '#ef4444');
  ctx.fillRect(barX, barY, barW * hpFrac, barH);

  // Mikro-znacznik lokalnego gracza nad paskiem (czysty trojkat bez tekstu)
  if (isLocal) {
    const tipY = barY - 7;
    ctx.fillStyle = '#fef08a';
    ctx.beginPath();
    ctx.moveTo(centerX, tipY);
    ctx.lineTo(centerX - 10, tipY - 12);
    ctx.lineTo(centerX + 10, tipY - 12);
    ctx.closePath();
    ctx.fill();
  }
}

function bakeSlotSprite(slot, p, centerX, floorY, facingDir, weaponId, postureKey, team, costumeSkin, torsoColor, headgearStyle, bakeFn, groundY) {
  if (!slot.canvas || !slot.ctx) {
    const surface = createOffscreenSurface(ORBITAL_SPRITE_W, ORBITAL_SPRITE_H);
    if (!surface) return false;
    slot.canvas = surface.canvas;
    slot.ctx = surface.ctx;
  }

  const sCtx = slot.ctx;
  try {
    if (typeof sCtx.setTransform === 'function') {
      sCtx.setTransform(1, 0, 0, 1, 0, 0);
    }
    sCtx.clearRect(0, 0, ORBITAL_SPRITE_W, ORBITAL_SPRITE_H);
    sCtx.save();
    sCtx.translate(ORBITAL_SPRITE_ANCHOR_X, ORBITAL_SPRITE_ANCHOR_Y);
    sCtx.scale(ORBITAL_SPRITE_SCALE, ORBITAL_SPRITE_SCALE);
    sCtx.translate(-centerX, -floorY);
    try {
      bakeFn(sCtx, groundY, p);
    } finally {
      sCtx.restore();
    }
  } catch (_) {
    return false;
  }

  slot.hasSprite = true;
  slot.lastBakedFrame = _cacheState.frameCounter;
  slot.bakedFacing = facingDir;
  slot.weaponId = weaponId;
  slot.postureKey = postureKey;
  slot.team = team;
  slot.costumeSkin = costumeSkin;
  slot.torsoColor = torsoColor;
  slot.headgearStyle = headgearStyle;
  _cacheState.bakesThisFrame++;
  _cacheState.totalBakes++;
  return true;
}

/**
 * Rysuje postac w panoramie orbitalnej (zoom < 0.28):
 * - z offscreen sprite-cache'u (1x drawImage, max 1 bake/klatke, odbicie lustrzane przy obrocie)
 * - lub lekki fallback humanoidalny (headless Node / oczekiwanie na kolejke wypieku).
 * Dodaje estetyczny pasek HP z czystym odstepem nad helmem.
 */
export function drawCachedOrbitalPlayer(ctx, groundY, p, centerX, floorY, bakeFn) {
  if (!ctx || !p) return;

  _cacheState.totalDraws++;
  const isLocal = (typeof window !== 'undefined' && p === window.player);
  const facingDir = resolveFacingDir(p);

  if (!hasCanvasFactory() || typeof bakeFn !== 'function') {
    _cacheState.totalFallbackDraws++;
    drawHumanoidFallbackSilhouette(ctx, p, centerX, floorY, facingDir, isLocal);
    drawOrbitalHealthBar(ctx, p, centerX, floorY, isLocal);
    return;
  }

  const tNow = nowMs();
  const slot = acquireSlot(p);
  advanceFrameIfNeeded(slot, tNow);

  const weaponId = resolveWeaponKey(p);
  const postureKey = resolvePostureKey(p);
  const team = p.team || '';
  const cv = p.customVisuals;
  const costumeSkin = cv ? (cv.costumeSkin || '') : '';
  const torsoColor = cv ? (cv.torsoColor || '') : '';
  const headgearStyle = cv ? (cv.headgearStyle || '') : '';

  const needsInitialBake = !slot.hasSprite;
  const isDirty = slot.hasSprite && (
    slot.weaponId !== weaponId ||
    slot.postureKey !== postureKey ||
    slot.team !== team ||
    slot.costumeSkin !== costumeSkin ||
    slot.torsoColor !== torsoColor ||
    slot.headgearStyle !== headgearStyle
  );
  const isStale = slot.hasSprite && ((_cacheState.frameCounter - slot.lastBakedFrame) >= BAKE_REFRESH_FRAMES);

  if ((needsInitialBake || isDirty || isStale) && _cacheState.bakesThisFrame < MAX_BAKES_PER_FRAME) {
    bakeSlotSprite(
      slot, p, centerX, floorY, facingDir,
      weaponId, postureKey, team, costumeSkin, torsoColor, headgearStyle,
      bakeFn, groundY
    );
  }

  if (slot.hasSprite && slot.canvas) {
    _cacheState.totalSpriteHits++;
    const drawY = floorY - ORBITAL_SPRITE_DRAW_OFF_Y;
    if (slot.bakedFacing !== facingDir) {
      ctx.save();
      ctx.translate(centerX, 0);
      ctx.scale(-1, 1);
      ctx.drawImage(slot.canvas, -ORBITAL_SPRITE_DRAW_OFF_X, drawY, ORBITAL_SPRITE_DRAW_W, ORBITAL_SPRITE_DRAW_H);
      ctx.restore();
    } else {
      ctx.drawImage(
        slot.canvas,
        centerX - ORBITAL_SPRITE_DRAW_OFF_X,
        drawY,
        ORBITAL_SPRITE_DRAW_W,
        ORBITAL_SPRITE_DRAW_H
      );
    }
  } else {
    _cacheState.totalFallbackDraws++;
    drawHumanoidFallbackSilhouette(ctx, p, centerX, floorY, facingDir, isLocal);
  }

  drawOrbitalHealthBar(ctx, p, centerX, floorY, isLocal);
  _cacheState.lastCallMs = nowMs();
}
