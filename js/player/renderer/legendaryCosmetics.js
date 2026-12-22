// =========================================================================
// PLAYER/RENDERER/LEGENDARYCOSMETICS.JS - MALARSKIE SPRITE'Y WEBP + EFEKTY
// Renderowanie angel_wings, obsidian_cyber_wings, hermes_boots i phoenix_trail
// na postaci w grze, podgladach UI oraz u zdalnych graczy MP.
// ZERO ctx.shadowBlur, ZERO ctx.clip(), ZERO export let, ZERO alokacji w draw()
// =========================================================================

import { getEquippedShopCosmetics } from '../../shop/state.js';

export const MAX_COSMETIC_PARTICLES = 120;

export const cosmeticState = {
  pool: [],
  cursor: 0,
  lastStepMs: 0,
  lastDrawFrameMs: -1
};

// Pre-alokacja stalej puli cyklicznej (120 slotow dla wszystkich graczy lacznie)
for (let i = 0; i < MAX_COSMETIC_PARTICLES; i++) {
  cosmeticState.pool.push({
    active: false,
    x: 0,
    y: 0,
    vx: 0,
    vy: 0,
    size: 2.5,
    angle: 0,
    vAngle: 0,
    alpha: 0,
    life: 0,
    maxLife: 0.6,
    color: '#facc15',
    coreColor: '#fffbeb',
    kind: 'ember' // 'feather' | 'spark' | 'ember' | 'phoenix_flame' | 'phoenix_feather'
  });
}

// =========================================================================
// CACHE MALARSKICH SPRITE'OW WEBP (Z PRE-BAKED CIEMNIEJSZYM WARIANTEM 2.5D)
// =========================================================================
const SPRITE_URLS = Object.freeze({
  angel_wings: './assets/shop/sprite_angel_wing.webp',
  obsidian_cyber_wings: './assets/shop/sprite_obsidian_wing.webp',
  hermes_boots: './assets/shop/sprite_hermes_wing.webp'
});

const spriteCache = {
  angel_wings: { img: null, darkCanvas: null, ready: false, loading: false },
  obsidian_cyber_wings: { img: null, darkCanvas: null, ready: false, loading: false },
  hermes_boots: { img: null, darkCanvas: null, ready: false, loading: false }
};

function buildDarkenedSpriteCopy(img, tintAlpha = 0.34) {
  if (typeof document === 'undefined' || !img || !img.naturalWidth || !img.naturalHeight) return null;
  try {
    const c = document.createElement('canvas');
    c.width = img.naturalWidth;
    c.height = img.naturalHeight;
    const cctx = c.getContext('2d');
    if (!cctx) return null;
    cctx.drawImage(img, 0, 0);
    cctx.globalCompositeOperation = 'source-atop';
    cctx.fillStyle = `rgba(8, 12, 20, ${tintAlpha})`;
    cctx.fillRect(0, 0, c.width, c.height);
    cctx.globalCompositeOperation = 'source-over';
    return c;
  } catch (_) {
    return null;
  }
}

function getCosmeticSpriteEntry(key) {
  const entry = spriteCache[key];
  if (!entry) return null;
  if (entry.ready) return entry;
  if (!entry.loading && typeof Image !== 'undefined') {
    entry.loading = true;
    const img = new Image();
    img.decoding = 'async';
    img.onload = () => {
      entry.img = img;
      entry.darkCanvas = buildDarkenedSpriteCopy(img, key === 'angel_wings' ? 0.30 : 0.38);
      entry.ready = true;
    };
    img.onerror = () => {
      entry.ready = false;
    };
    img.src = SPRITE_URLS[key];
  }
  return entry;
}

export function preloadLegendaryCosmeticSprites() {
  getCosmeticSpriteEntry('angel_wings');
  getCosmeticSpriteEntry('obsidian_cyber_wings');
  getCosmeticSpriteEntry('hermes_boots');
}

const VALID_WING_SKINS = { angel_wings: true, obsidian_cyber_wings: true };
const VALID_BOOT_SKINS = { hermes_boots: true };
const VALID_TRAILS = { phoenix_trail: true };

function spawnCosmeticParticle(x, y, vx, vy, size, lifeSec, color, kind, coreColor = '#fffbeb') {
  const slot = cosmeticState.pool[cosmeticState.cursor];
  cosmeticState.cursor = (cosmeticState.cursor + 1) % MAX_COSMETIC_PARTICLES;
  slot.active = true;
  slot.x = x;
  slot.y = y;
  slot.vx = vx;
  slot.vy = vy;
  slot.size = size;
  slot.angle = ((cosmeticState.cursor * 1.7) % 6.28318);
  slot.vAngle = (kind === 'feather' || kind === 'phoenix_feather') ? (((cosmeticState.cursor & 1) ? 1 : -1) * 2.6) : 0;
  slot.alpha = 1;
  slot.life = 0;
  slot.maxLife = lifeSec;
  slot.color = color;
  slot.coreColor = coreColor;
  slot.kind = kind;
}

/**
 * Zwraca zweryfikowane kosmetyki legendarne postaci (lokalny / zdalny / preview).
 */
export function resolveEntityCosmetics(p, v = null) {
  if (!p || p.isZombie) {
    return { jetpackSkin: null, bootsSkin: null, trailEffect: null };
  }
  const cv = p.customVisuals || null;
  const isLocal = !p.isBot && !p.isRemote && (
    !!p._isCreatorPreview ||
    (typeof window !== 'undefined' && p === window.player)
  );
  const localEquipped = isLocal ? getEquippedShopCosmetics() : null;

  const rawWings = (cv && cv.jetpackSkin !== undefined)
    ? cv.jetpackSkin
    : ((v && v.jetpackSkin !== undefined) ? v.jetpackSkin : (localEquipped ? localEquipped.wingsId : null));
  const rawBoots = (cv && cv.bootsSkin !== undefined)
    ? cv.bootsSkin
    : ((v && v.bootsSkin !== undefined) ? v.bootsSkin : (localEquipped ? localEquipped.bootsId : null));
  const rawTrail = (cv && cv.trailEffect !== undefined)
    ? cv.trailEffect
    : ((v && v.trailEffect !== undefined) ? v.trailEffect : (localEquipped ? localEquipped.effectId : null));

  return {
    jetpackSkin: VALID_WING_SKINS[rawWings] ? rawWings : null,
    bootsSkin: VALID_BOOT_SKINS[rawBoots] ? rawBoots : null,
    trailEffect: VALID_TRAILS[rawTrail] ? rawTrail : null
  };
}

export function hasLegendaryWingsEquipped(p, v = null) {
  return !!resolveEntityCosmetics(p, v).jetpackSkin;
}

export function hasHermesBootsEquipped(p, v = null) {
  return resolveEntityCosmetics(p, v).bootsSkin === 'hermes_boots';
}

export function hasPhoenixTrailEquipped(p, v = null) {
  return resolveEntityCosmetics(p, v).trailEffect === 'phoenix_trail';
}

function getWingAnimState(p, timeSec) {
  const isGrounded = (p.onGround !== undefined) ? (p.onGround && !p.isJumping) : true;
  const rf = p.raptorFlight;
  const isTurbo = !!p.isTurboFlying;
  const isThrusting = !!(p.isJetpacking || isTurbo || (rf && rf.jukeTimer > 0));
  const isFalling = !isGrounded && !isThrusting;

  if (isThrusting) {
    const freq = isTurbo ? 22.0 : 15.5;
    const flap = Math.sin(timeSec * freq + ((p.x || 0) * 0.01));
    return {
      mode: 'THRUST',
      spreadX: 1.04 + flap * 0.10,
      spreadY: 1.02 - flap * 0.08,
      pitch: (isTurbo ? -0.34 : -0.14) + flap * 0.26,
      backPitchOffset: -0.14 - flap * 0.10,
      thrustPower: (isTurbo ? 1.25 : 0.92) + Math.abs(flap) * 0.25
    };
  }
  if (isFalling) {
    const glide = Math.sin(timeSec * 4.2);
    return {
      mode: 'GLIDE',
      spreadX: 0.98 + glide * 0.03,
      spreadY: 0.96,
      pitch: -0.26 + glide * 0.05,
      backPitchOffset: -0.15,
      thrustPower: 0
    };
  }
  // Na ziemi: elegancko zlozone w dol wzdluz plecow z delikatnym oddechem
  // (skrzydlo rozciaga sie w -X, wiec ujemny kat kieruje koncowki w dol w strone bioder)
  const breath = Math.sin(timeSec * 2.2);
  return {
    mode: 'GROUND',
    spreadX: 0.72 + breath * 0.025,
    spreadY: 0.78 + breath * 0.02,
    pitch: -0.58 + breath * 0.035,
    backPitchOffset: 0.14,
    thrustPower: 0
  };
}

function drawWingThrustPlume(ctx, skinId, thrustPower) {
  if (thrustPower <= 0) return;
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  const len = 12 + thrustPower * 10;

  if (skinId === 'angel_wings') {
    // Miekka zloto-biala poswiata wzdluz wachlarza pior (bez zwisajacego sopelka)
    ctx.globalAlpha = 0.28;
    ctx.fillStyle = '#F5C451';
    ctx.beginPath();
    ctx.moveTo(-6, -2);
    ctx.quadraticCurveTo(-24, -14, -46, -24);
    ctx.quadraticCurveTo(-32, -2, -16, 12);
    ctx.closePath();
    ctx.fill();

    ctx.globalAlpha = 0.42;
    ctx.fillStyle = '#FFF7D6';
    ctx.beginPath();
    ctx.moveTo(-4, -3);
    ctx.quadraticCurveTo(-20, -14, -38, -22);
    ctx.quadraticCurveTo(-24, -6, -10, 4);
    ctx.closePath();
    ctx.fill();
  } else {
    // Podwojny wektorowy ciag plazmowy z reaktora (skierowany do tylu i lekko w dol)
    ctx.globalAlpha = 0.56;
    ctx.fillStyle = '#FF5C18';
    ctx.beginPath();
    ctx.moveTo(-3, 2);
    ctx.lineTo(-10 - len * 0.9, 6 + len * 0.65);
    ctx.lineTo(-6 - len * 0.45, 7 + len * 0.42);
    ctx.lineTo(-1, 6);
    ctx.closePath();
    ctx.fill();

    ctx.globalAlpha = 0.82;
    ctx.fillStyle = '#FACC15';
    ctx.beginPath();
    ctx.moveTo(-3, 3);
    ctx.lineTo(-8 - len * 0.65, 5 + len * 0.46);
    ctx.lineTo(-1, 5.5);
    ctx.closePath();
    ctx.fill();

    ctx.globalAlpha = 0.88;
    ctx.fillStyle = '#FFFBEB';
    ctx.beginPath();
    ctx.moveTo(-2, 3.5);
    ctx.lineTo(-5 - len * 0.35, 4.5 + len * 0.26);
    ctx.lineTo(-1, 5);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();
}

function drawProceduralWingFallback(ctx, skinId, isFront) {
  ctx.save();
  ctx.lineJoin = 'round';
  ctx.strokeStyle = '#0A0D12';
  ctx.lineWidth = isFront ? 1.0 : 0.85;
  if (skinId === 'angel_wings') {
    ctx.fillStyle = isFront ? '#EFEAD8' : '#B7B09E';
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.bezierCurveTo(-12, -18, -28, -32, -44, -30);
    ctx.bezierCurveTo(-34, -14, -22, 4, -8, 12);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = isFront ? '#F5C451' : '#B88924';
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.bezierCurveTo(-10, -16, -24, -27, -38, -28);
    ctx.bezierCurveTo(-26, -20, -14, -10, -2, 2);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  } else {
    ctx.fillStyle = isFront ? '#242B3A' : '#131722';
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(-42, -28);
    ctx.lineTo(-30, -8);
    ctx.lineTo(-38, 2);
    ctx.lineTo(-18, 12);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.strokeStyle = isFront ? '#FF8A00' : '#B8540D';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(-5, -2);
    ctx.lineTo(-34, -22);
    ctx.stroke();
  }
  ctx.restore();
}

function drawSingleWingGraphic(ctx, skinId, isFront, thrustPower) {
  const entry = getCosmeticSpriteEntry(skinId);
  if (entry && entry.ready && entry.img) {
    const src = (!isFront && entry.darkCanvas) ? entry.darkCanvas : entry.img;
    if (skinId === 'angel_wings') {
      // sprite_angel_wing.webp: 256x239, gniazdo barkowe po prawej (0.94, 0.74)
      const drawW = 54;
      const drawH = 50.4;
      ctx.drawImage(src, -drawW * 0.93, -drawH * 0.74, drawW, drawH);
    } else {
      // sprite_obsidian_wing.webp: 244x256, przegub mechaniczny po prawej (0.93, 0.65)
      const drawW = 51;
      const drawH = 53.5;
      ctx.drawImage(src, -drawW * 0.92, -drawH * 0.65, drawW, drawH);
    }
  } else {
    drawProceduralWingFallback(ctx, skinId, isFront);
  }
  if (isFront && thrustPower > 0) {
    drawWingThrustPlume(ctx, skinId, thrustPower);
  }
}

function drawWingSpineMount(ctx, skinId) {
  ctx.save();
  ctx.lineJoin = 'round';
  if (skinId === 'angel_wings') {
    // Szesciokatna zlotostalowa uprzaz barkowa pasujaca do icon_angel_wings.webp
    ctx.fillStyle = '#242B36';
    ctx.strokeStyle = '#0A0D12';
    ctx.lineWidth = 0.9;
    ctx.beginPath();
    ctx.moveTo(0, -6.5);
    ctx.lineTo(3.8, -3.5);
    ctx.lineTo(3.8, 4.5);
    ctx.lineTo(0, 7.5);
    ctx.lineTo(-3.8, 4.5);
    ctx.lineTo(-3.8, -3.5);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.strokeStyle = '#D9A73E';
    ctx.lineWidth = 0.85;
    ctx.stroke();

    ctx.fillStyle = '#F5C451';
    ctx.beginPath();
    ctx.moveTo(0, -3.4);
    ctx.lineTo(1.8, -1.2);
    ctx.lineTo(1.8, 2.2);
    ctx.lineTo(0, 4.2);
    ctx.lineTo(-1.8, 2.2);
    ctx.lineTo(-1.8, -1.2);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = '#FFF7D6';
    ctx.fillRect(-0.7, -1.6, 1.4, 3.4);
  } else {
    // Obsydianowy reaktor kregoslupa pasujacy do icon_obsidian_wings.webp
    ctx.fillStyle = '#181D26';
    ctx.strokeStyle = '#0A0D12';
    ctx.lineWidth = 0.95;
    ctx.beginPath();
    ctx.moveTo(0, -7.0);
    ctx.lineTo(4.2, -2.5);
    ctx.lineTo(3.2, 5.2);
    ctx.lineTo(0, 8.0);
    ctx.lineTo(-3.2, 5.2);
    ctx.lineTo(-4.2, -2.5);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#FF6A00';
    ctx.beginPath();
    ctx.moveTo(0, -3.0);
    ctx.lineTo(1.8, 0.2);
    ctx.lineTo(0, 4.2);
    ctx.lineTo(-1.8, 0.2);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = '#FFE484';
    ctx.beginPath();
    ctx.moveTo(0, -1.5);
    ctx.lineTo(0.9, 0.2);
    ctx.lineTo(0, 2.2);
    ctx.lineTo(-0.9, 0.2);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();
}

/**
 * Rysuje DALSZE (tylne) skrzydlo ZA tulowiem dla prawdziwej glebi 2.5D.
 */
export function drawLegendaryFarWing(ctx, p, v, facingDir, isLookingAway, absCos, waistHalfW, shoulderHalfW, skinId) {
  if (!ctx || !p || !skinId) return;
  const nowSec = (typeof performance !== 'undefined' ? performance.now() : Date.now()) * 0.001;
  const anim = getWingAnimState(p, nowSec);
  const fDir = facingDir >= 0 ? 1 : -1;
  const anchorX = isLookingAway ? 0 : (-fDir * (shoulderHalfW * 0.56 + 1.8));
  const anchorY = -17.8;

  ctx.save();
  ctx.translate(anchorX, anchorY);
  if (fDir < 0) ctx.scale(-1, 1);

  ctx.translate(5.0, -2.2);
  ctx.rotate(anim.pitch + anim.backPitchOffset);
  ctx.scale(anim.spreadX * 0.88, anim.spreadY * 0.86);
  drawSingleWingGraphic(ctx, skinId, false, 0);
  ctx.restore();
}

/**
 * Rysuje przednie skrzydlo oraz uprzaz mocujaca na plecach postaci (uklad lokalny tulowia z body.js).
 */
export function drawLegendaryWings(ctx, p, v, facingDir, isLookingAway, absCos, waistHalfW, shoulderHalfW, skinId, skipFarWing = false) {
  if (!ctx || !p || !skinId) return;
  const nowSec = (typeof performance !== 'undefined' ? performance.now() : Date.now()) * 0.001;
  const anim = getWingAnimState(p, nowSec);
  const fDir = facingDir >= 0 ? 1 : -1;
  const anchorX = isLookingAway ? 0 : (-fDir * (shoulderHalfW * 0.56 + 1.8));
  const anchorY = -17.8;

  ctx.save();
  ctx.translate(anchorX, anchorY);
  if (fDir < 0) ctx.scale(-1, 1);

  // Fallback dla wywolan bez osobnego drawLegendaryFarWing
  if (!skipFarWing) {
    ctx.save();
    ctx.translate(5.0, -2.2);
    ctx.rotate(anim.pitch + anim.backPitchOffset);
    ctx.scale(anim.spreadX * 0.88, anim.spreadY * 0.86);
    drawSingleWingGraphic(ctx, skinId, false, 0);
    ctx.restore();
  }

  // Centralny szkielet / reaktor mocowania na plecach
  drawWingSpineMount(ctx, skinId);

  // Przednie (blizsze) skrzydlo
  ctx.save();
  ctx.rotate(anim.pitch);
  ctx.scale(anim.spreadX, anim.spreadY);
  drawSingleWingGraphic(ctx, skinId, true, anim.thrustPower);
  ctx.restore();

  ctx.restore();

  // Emitowanie lekkich czasteczek w przestrzeni swiata (nie w podgladzie UI)
  if (!p._isCreatorPreview && !p._isLobbyPreview && (anim.mode === 'THRUST' || anim.mode === 'GLIDE')) {
    const chance = anim.mode === 'THRUST' ? 0.52 : 0.10;
    if (Math.random() < chance) {
      const wx = (p.x || 0) + (p.w || 24) * 0.5 - fDir * 14;
      const wy = (p.y || 0) + (p.h || 70) * 0.34;
      const spreadX = (Math.random() - 0.5) * 48;
      if (skinId === 'angel_wings') {
        spawnCosmeticParticle(
          wx, wy,
          spreadX - (p.vx || 0) * 0.15,
          anim.mode === 'THRUST' ? (36 + Math.random() * 52) : (16 + Math.random() * 22),
          4.2 + Math.random() * 2.4,
          0.62 + Math.random() * 0.36,
          (Math.random() < 0.38) ? '#F5C451' : '#F8F5EB',
          'feather',
          '#FFFFFF'
        );
      } else {
        spawnCosmeticParticle(
          wx, wy,
          spreadX - (p.vx || 0) * 0.2,
          anim.mode === 'THRUST' ? (58 + Math.random() * 75) : (20 + Math.random() * 26),
          2.6 + Math.random() * 2.0,
          0.34 + Math.random() * 0.22,
          (Math.random() < 0.45) ? '#FACC15' : '#FF6A00',
          'spark',
          '#FFFBEB'
        );
      }
    }
  }
}

/**
 * Rysuje malarskie zlote skrzydlo Hermesa przy kostce oraz smuge predkosci.
 * Wywolywane w ukladzie wspolrzednych buta (shoes.js).
 */
export function drawHermesAnkleWings(ctx, v, isFrontLeg = true) {
  if (!ctx || !v || v.bootsSkin !== 'hermes_boots') return;
  const nowSec = (typeof performance !== 'undefined' ? performance.now() : Date.now()) * 0.001;
  const isDash = !!v.bootsDashing;
  const isCharge = !!v.bootsCharging;
  const flutter = Math.sin(nowSec * (isDash ? 30 : 9)) * (isDash ? 0.24 : 0.06);

  ctx.save();
  ctx.translate(-2.4, -2.4);

  // Dynamiczna zlota smuga predkosci przy zrywie / ladowaniu
  if (isDash || isCharge) {
    const len = isDash ? 22 : 11;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = isDash ? 0.72 : 0.45;
    ctx.fillStyle = '#FF8A00';
    ctx.beginPath();
    ctx.moveTo(-2, 0.2);
    ctx.lineTo(-2 - len, -2.6);
    ctx.lineTo(-2 - len * 0.74, 3.0);
    ctx.closePath();
    ctx.fill();

    ctx.globalAlpha = isDash ? 0.85 : 0.6;
    ctx.fillStyle = '#FACC15';
    ctx.beginPath();
    ctx.moveTo(-2, 0.4);
    ctx.lineTo(-2 - len * 0.82, -1.0);
    ctx.lineTo(-2 - len * 0.62, 2.0);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = '#FFFBEB';
    ctx.beginPath();
    ctx.moveTo(-2, 0.5);
    ctx.lineTo(-2 - len * 0.50, -0.2);
    ctx.lineTo(-2 - len * 0.44, 1.3);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  // Obrot malarskiego skrzydla Hermesa
  ctx.rotate(flutter - (isDash ? 0.20 : 0.06));
  const entry = getCosmeticSpriteEntry('hermes_boots');
  if (entry && entry.ready && entry.img) {
    // sprite_hermes_wing.webp: 192x137, obejma kostki po prawej (0.86, 0.80)
    const src = (!isFrontLeg && entry.darkCanvas) ? entry.darkCanvas : entry.img;
    const drawW = 20.5;
    const drawH = 14.6;
    ctx.drawImage(src, -drawW * 0.84, -drawH * 0.78, drawW, drawH);
  } else {
    // Czysty fallback proceduralny (Node / przed zaladowaniem WebP)
    ctx.strokeStyle = '#0A0D12';
    ctx.lineWidth = 0.8;
    ctx.fillStyle = isFrontLeg ? '#F5C451' : '#C58F1A';
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.bezierCurveTo(-5, -4, -11, -7, -16, -6);
    ctx.bezierCurveTo(-11, -1, -6, 2, 0, 2);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  }

  ctx.restore();
}

/**
 * Rysuje zloty ogien / aure Plazmy Feniksa wokol tulowia postaci (w locie, zrywie i podgladzie).
 * ZERO shadowBlur, ZERO clip(), ZERO alokacji.
 */
export function drawPhoenixBodyAura(ctx, p, v, facingDir, shoulderHalfW) {
  if (!ctx || !p || !v || v.trailEffect !== 'phoenix_trail' || p.isDead) return;
  const isPreview = !!(p._isCreatorPreview || p._isLobbyPreview);
  const isActiveMove = isPreview || !!(p.isJetpacking || p.isTurboFlying || v.bootsDashing || (!p.onGround && (p.vy || 0) < -3.0));
  if (!isActiveMove) return;

  const nowSec = (typeof performance !== 'undefined' ? performance.now() : Date.now()) * 0.001;
  const fDir = facingDir >= 0 ? 1 : -1;

  ctx.save();
  ctx.globalCompositeOperation = 'lighter';

  // 4 smukle, tanczace jezyki plazmy wokol ramion i plecow
  for (let i = 0; i < 4; i++) {
    const phase = nowSec * (6.5 + i * 1.3) + i * 1.7;
    const sway = Math.sin(phase) * 3.2;
    const rise = 9 + Math.sin(phase * 1.4) * 3.5;
    const baseX = (i - 1.5) * (shoulderHalfW * 0.65) - fDir * 1.5;
    const baseY = -6 - (i % 2) * 8;

    ctx.globalAlpha = 0.42;
    ctx.fillStyle = '#FF5C18';
    ctx.beginPath();
    ctx.moveTo(baseX - 2.6, baseY);
    ctx.quadraticCurveTo(baseX + sway * 0.6, baseY - rise * 0.55, baseX + sway, baseY - rise);
    ctx.quadraticCurveTo(baseX - sway * 0.3, baseY - rise * 0.45, baseX + 2.6, baseY);
    ctx.closePath();
    ctx.fill();

    ctx.globalAlpha = 0.68;
    ctx.fillStyle = '#FACC15';
    ctx.beginPath();
    ctx.moveTo(baseX - 1.3, baseY);
    ctx.quadraticCurveTo(baseX + sway * 0.4, baseY - rise * 0.4, baseX + sway * 0.72, baseY - rise * 0.68);
    ctx.quadraticCurveTo(baseX, baseY - rise * 0.35, baseX + 1.3, baseY);
    ctx.closePath();
    ctx.fill();
  }

  ctx.restore();
}

/**
 * Emisja zaru i plonacych pior plazmy feniksa przy wybiciu, ciagu lub dashu (bez alokacji).
 */
export function emitPhoenixTrailIfNeeded(p, v, isGrounded) {
  if (!p || !v || v.trailEffect !== 'phoenix_trail' || p.isDead || p._isCreatorPreview || p._isLobbyPreview) return;
  const activeBurst = !!(p.isJetpacking || p.isTurboFlying || v.bootsDashing || (!isGrounded && (p.vy || 0) < -4.0));
  if (!activeBurst) return;
  if (Math.random() > 0.65) return;

  const cx = (p.x || 0) + (p.w || 24) * 0.5 + (Math.random() - 0.5) * 16;
  const cy = (p.y || 0) + (p.h || 70) * 0.74;
  const roll = Math.random();
  if (roll < 0.42) {
    spawnCosmeticParticle(
      cx, cy,
      (Math.random() - 0.5) * 42 - (p.vx || 0) * 0.16,
      14 + Math.random() * 44,
      4.5 + Math.random() * 3.0,
      0.38 + Math.random() * 0.24,
      '#FF6A00',
      'phoenix_flame',
      '#FFFBEB'
    );
  } else if (roll < 0.74) {
    spawnCosmeticParticle(
      cx, cy,
      (Math.random() - 0.5) * 56 - (p.vx || 0) * 0.2,
      20 + Math.random() * 46,
      4.2 + Math.random() * 2.2,
      0.48 + Math.random() * 0.28,
      '#FACC15',
      'phoenix_feather',
      '#FF5C18'
    );
  } else {
    spawnCosmeticParticle(
      cx, cy,
      (Math.random() - 0.5) * 50 - (p.vx || 0) * 0.18,
      24 + Math.random() * 52,
      2.4 + Math.random() * 2.0,
      0.32 + Math.random() * 0.22,
      '#FFFBEB',
      'ember',
      '#FACC15'
    );
  }
}

/**
 * Aktualizuje i rysuje stala pule czasteczek kosmetycznych raz na klatke (ZERO shadowBlur/clip).
 */
export function stepAndDrawCosmeticParticles(ctx) {
  if (!ctx) return;
  const nowMs = (typeof performance !== 'undefined') ? performance.now() : Date.now();
  // Unikaj wielokrotnego kroku/rysowania w tej samej klatce przy wielu graczach
  if (nowMs - cosmeticState.lastDrawFrameMs < 8) return;
  const dt = cosmeticState.lastStepMs > 0
    ? Math.min(0.05, Math.max(0.001, (nowMs - cosmeticState.lastStepMs) * 0.001))
    : 0.016;
  cosmeticState.lastStepMs = nowMs;
  cosmeticState.lastDrawFrameMs = nowMs;

  const pool = cosmeticState.pool;
  let hasAny = false;
  for (let i = 0; i < pool.length; i++) {
    if (pool[i].active) { hasAny = true; break; }
  }
  if (!hasAny) return;

  ctx.save();
  for (let i = 0; i < pool.length; i++) {
    const pt = pool[i];
    if (!pt.active) continue;
    pt.life += dt;
    if (pt.life >= pt.maxLife) {
      pt.active = false;
      continue;
    }
    pt.x += pt.vx * dt;
    pt.y += pt.vy * dt;
    if (pt.kind === 'feather' || pt.kind === 'phoenix_feather') {
      pt.vx *= 0.96;
      pt.angle += pt.vAngle * dt;
    }
    const alpha = Math.max(0, 1 - pt.life / pt.maxLife);
    ctx.globalAlpha = alpha;

    if (pt.kind === 'feather' || pt.kind === 'phoenix_feather') {
      ctx.save();
      ctx.translate(pt.x, pt.y);
      ctx.rotate(pt.angle);
      const s = pt.size;
      ctx.fillStyle = pt.color;
      ctx.beginPath();
      ctx.moveTo(-s * 1.25, 0);
      ctx.quadraticCurveTo(0, -s * 0.55, s * 1.25, 0);
      ctx.quadraticCurveTo(0, s * 0.55, -s * 1.25, 0);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = pt.coreColor;
      ctx.fillRect(-s * 0.7, -s * 0.1, s * 1.4, s * 0.2);
      ctx.restore();
    } else if (pt.kind === 'phoenix_flame') {
      const s = pt.size * (0.55 + alpha * 0.55);
      ctx.fillStyle = pt.color;
      ctx.beginPath();
      ctx.moveTo(pt.x, pt.y - s * 1.45);
      ctx.quadraticCurveTo(pt.x + s * 0.85, pt.y, pt.x, pt.y + s * 0.75);
      ctx.quadraticCurveTo(pt.x - s * 0.85, pt.y, pt.x, pt.y - s * 1.45);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = pt.coreColor;
      ctx.beginPath();
      ctx.moveTo(pt.x, pt.y - s * 0.72);
      ctx.lineTo(pt.x + s * 0.34, pt.y + s * 0.18);
      ctx.lineTo(pt.x, pt.y + s * 0.42);
      ctx.lineTo(pt.x - s * 0.34, pt.y + s * 0.18);
      ctx.closePath();
      ctx.fill();
    } else if (pt.kind === 'spark') {
      ctx.fillStyle = pt.color;
      ctx.beginPath();
      ctx.moveTo(pt.x, pt.y - pt.size * 1.2);
      ctx.lineTo(pt.x + pt.size * 0.5, pt.y);
      ctx.lineTo(pt.x, pt.y + pt.size * 1.2);
      ctx.lineTo(pt.x - pt.size * 0.5, pt.y);
      ctx.closePath();
      ctx.fill();
    } else {
      ctx.fillStyle = pt.color;
      ctx.beginPath();
      ctx.moveTo(pt.x, pt.y - pt.size * 0.8);
      ctx.lineTo(pt.x + pt.size * 0.8, pt.y);
      ctx.lineTo(pt.x, pt.y + pt.size * 0.8);
      ctx.lineTo(pt.x - pt.size * 0.8, pt.y);
      ctx.closePath();
      ctx.fill();
    }
  }
  ctx.restore();
}
