// =========================================================================
// PLAYER/RENDERER/LEGENDARYCOSMETICS.JS - ETAP 2/2 SKLEPU LEGENDARNEGO
// Renderowanie angel_wings, obsidian_cyber_wings, hermes_boots i phoenix_trail
// na postaci w grze, podgladach UI oraz u zdalnych graczy MP.
// ZERO ctx.shadowBlur, ZERO ctx.clip(), ZERO export let, ZERO alokacji w draw()
// =========================================================================

import { getEquippedShopCosmetics } from '../../shop/state.js';

export const MAX_COSMETIC_PARTICLES = 112;

export const cosmeticState = {
  pool: [],
  cursor: 0,
  lastStepMs: 0,
  lastDrawFrameMs: -1
};

// Pre-alokacja stalej puli cyklicznej (112 slotow dla wszystkich graczy lacznie)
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
    kind: 'ember' // 'feather' | 'spark' | 'ember'
  });
}

const VALID_WING_SKINS = { angel_wings: true, obsidian_cyber_wings: true };
const VALID_BOOT_SKINS = { hermes_boots: true };
const VALID_TRAILS = { phoenix_trail: true };

function spawnCosmeticParticle(x, y, vx, vy, size, lifeSec, color, kind) {
  const slot = cosmeticState.pool[cosmeticState.cursor];
  cosmeticState.cursor = (cosmeticState.cursor + 1) % MAX_COSMETIC_PARTICLES;
  slot.active = true;
  slot.x = x;
  slot.y = y;
  slot.vx = vx;
  slot.vy = vy;
  slot.size = size;
  slot.angle = ((cosmeticState.cursor * 1.7) % 6.28318);
  slot.vAngle = (kind === 'feather') ? (((cosmeticState.cursor & 1) ? 1 : -1) * 2.4) : 0;
  slot.alpha = 1;
  slot.life = 0;
  slot.maxLife = lifeSec;
  slot.color = color;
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
  const isThrusting = !!(p.isJetpacking || (rf && rf.jukeTimer > 0));
  const isFalling = !isGrounded && !isThrusting;

  if (isThrusting) {
    const flap = Math.sin(timeSec * 18.0 + ((p.x || 0) * 0.01));
    return {
      mode: 'THRUST',
      spread: 1.05 + flap * 0.14,
      pitch: -0.22 + flap * 0.34,
      backOffset: flap * -0.10,
      thrustPower: 0.92 + Math.abs(flap) * 0.28
    };
  }
  if (isFalling) {
    const glide = Math.sin(timeSec * 4.5);
    return {
      mode: 'GLIDE',
      spread: 0.96 + glide * 0.04,
      pitch: -0.36 + glide * 0.06,
      backOffset: -0.08,
      thrustPower: 0
    };
  }
  // Na ziemi: zlozone czesciowo w dol przy plecach, delikatny ruch oddechowy
  const breath = Math.sin(timeSec * 2.4);
  return {
    mode: 'GROUND',
    spread: 0.56 + breath * 0.03,
    pitch: 0.42 + breath * 0.04,
    backOffset: 0.10,
    thrustPower: 0
  };
}

function drawAngelWingShape(ctx, isFront, thrustPower) {
  const bodyCol = isFront ? '#F7F5EE' : '#D9D4C5';
  const shadeCol = isFront ? '#A89F8B' : '#857E6D';
  const goldCol = isFront ? '#F5C451' : '#CA9E36';

  // Glowny profil skrzydla (dwuwarstwowe ostre piora)
  ctx.fillStyle = bodyCol;
  ctx.strokeStyle = shadeCol;
  ctx.lineWidth = isFront ? 1.1 : 0.9;
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(-10, -14);
  ctx.lineTo(-27, -20);
  ctx.lineTo(-19, -9);
  ctx.lineTo(-30, -8);
  ctx.lineTo(-18, -1);
  ctx.lineTo(-25, 5);
  ctx.lineTo(-13, 8);
  ctx.lineTo(-18, 16);
  ctx.lineTo(-6, 12);
  ctx.lineTo(-2, 6);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Zlote piora prowadzace i grzbiet skrzydla
  ctx.strokeStyle = goldCol;
  ctx.lineWidth = isFront ? 1.7 : 1.2;
  ctx.beginPath();
  ctx.moveTo(-1, -1);
  ctx.lineTo(-10, -13);
  ctx.lineTo(-25, -19);
  ctx.stroke();

  // Separacja pior (czytelne na jasnym i ciemnym tle)
  ctx.strokeStyle = shadeCol;
  ctx.lineWidth = 0.85;
  ctx.beginPath();
  ctx.moveTo(-5, -2); ctx.lineTo(-19, -9);
  ctx.moveTo(-5, 1); ctx.lineTo(-18, -1);
  ctx.moveTo(-4, 4); ctx.lineTo(-13, 8);
  ctx.stroke();

  // Zlota koncowka podczas ciagu jetpacka
  if (thrustPower > 0 && isFront) {
    ctx.fillStyle = '#FEF08A';
    ctx.beginPath();
    ctx.moveTo(-4, 9);
    ctx.lineTo(-12, 16 + thrustPower * 9);
    ctx.lineTo(-2, 11);
    ctx.closePath();
    ctx.fill();
  }
}

function drawObsidianCyberWingShape(ctx, isFront, thrustPower) {
  const plateCol = isFront ? '#1A1E28' : '#12151D';
  const bevelCol = isFront ? '#384152' : '#262D3B';
  const energyCol = isFront ? '#FF8A00' : '#D97706';

  // Ostre segmentowane ostrza z obsydianu
  ctx.fillStyle = plateCol;
  ctx.strokeStyle = bevelCol;
  ctx.lineWidth = isFront ? 1.1 : 0.9;
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(-8, -13);
  ctx.lineTo(-28, -22);
  ctx.lineTo(-22, -8);
  ctx.lineTo(-32, -5);
  ctx.lineTo(-18, 2);
  ctx.lineTo(-24, 11);
  ctx.lineTo(-11, 7);
  ctx.lineTo(-4, 11);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Bursztynowe zyly energetyczne
  ctx.strokeStyle = energyCol;
  ctx.lineWidth = isFront ? 1.5 : 1.1;
  ctx.beginPath();
  ctx.moveTo(-2, -1); ctx.lineTo(-24, -18);
  ctx.moveTo(-4, 1); ctx.lineTo(-28, -4);
  ctx.moveTo(-5, 4); ctx.lineTo(-20, 9);
  ctx.stroke();

  // Dyskretny rdzen ciagu przy nasadzie skrzydla
  if (thrustPower > 0 && isFront) {
    ctx.fillStyle = '#FACC15';
    ctx.beginPath();
    ctx.moveTo(-3, 7);
    ctx.lineTo(-9, 19 + thrustPower * 12);
    ctx.lineTo(1, 9);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#FF8A00';
    ctx.beginPath();
    ctx.moveTo(-6, 7);
    ctx.lineTo(-13, 15 + thrustPower * 10);
    ctx.lineTo(-1, 9);
    ctx.closePath();
    ctx.fill();
  }
}

/**
 * Rysuje legendarne skrzydla na plecach postaci (uklad lokalny tulowia z body.js).
 */
export function drawLegendaryWings(ctx, p, v, facingDir, isLookingAway, absCos, waistHalfW, shoulderHalfW, skinId) {
  if (!ctx || !p || !skinId) return;
  const nowSec = (typeof performance !== 'undefined' ? performance.now() : Date.now()) * 0.001;
  const anim = getWingAnimState(p, nowSec);
  const fDir = facingDir >= 0 ? 1 : -1;
  const anchorX = isLookingAway ? 0 : (-fDir * (shoulderHalfW * 0.42 + 2.5));
  const anchorY = -17.5;

  ctx.save();
  ctx.translate(anchorX, anchorY);
  if (fDir < 0) ctx.scale(-1, 1);

  // Tylne (dalsze) skrzydlo dla glebi 2.5D
  ctx.save();
  ctx.translate(3, -1);
  ctx.rotate(anim.pitch + anim.backOffset);
  ctx.scale(anim.spread * 0.86, anim.spread * 0.86);
  if (skinId === 'angel_wings') drawAngelWingShape(ctx, false, 0);
  else drawObsidianCyberWingShape(ctx, false, 0);
  ctx.restore();

  // Glowny zaczep / rdzen na plecach (zastepuje metalowa butle jetpacka)
  ctx.fillStyle = (skinId === 'angel_wings') ? '#F5C451' : '#262C3A';
  ctx.strokeStyle = (skinId === 'angel_wings') ? '#B89B5E' : '#FF8A00';
  ctx.lineWidth = 1.0;
  ctx.beginPath();
  ctx.moveTo(0, -4);
  ctx.lineTo(3.5, 0);
  ctx.lineTo(0, 7);
  ctx.lineTo(-3.5, 0);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Przednie (blizsze) skrzydlo
  ctx.save();
  ctx.rotate(anim.pitch);
  ctx.scale(anim.spread, anim.spread);
  if (skinId === 'angel_wings') drawAngelWingShape(ctx, true, anim.thrustPower);
  else drawObsidianCyberWingShape(ctx, true, anim.thrustPower);
  ctx.restore();

  ctx.restore();

  // Emitowanie lekkich czasteczek w przestrzeni swiata (nie w podgladzie UI)
  if (!p._isCreatorPreview && !p._isLobbyPreview && (anim.mode === 'THRUST' || anim.mode === 'GLIDE')) {
    const chance = anim.mode === 'THRUST' ? 0.45 : 0.08;
    if (Math.random() < chance) {
      const wx = (p.x || 0) + (p.w || 24) * 0.5 - fDir * 10;
      const wy = (p.y || 0) + (p.h || 70) * 0.36;
      const spreadX = (Math.random() - 0.5) * 44;
      if (skinId === 'angel_wings') {
        spawnCosmeticParticle(
          wx, wy,
          spreadX - (p.vx || 0) * 0.15,
          anim.mode === 'THRUST' ? (42 + Math.random() * 55) : (18 + Math.random() * 24),
          3.2 + Math.random() * 2.2,
          0.55 + Math.random() * 0.35,
          (Math.random() < 0.38) ? '#F5C451' : '#F7F5EE',
          'feather'
        );
      } else {
        spawnCosmeticParticle(
          wx, wy,
          spreadX - (p.vx || 0) * 0.2,
          anim.mode === 'THRUST' ? (58 + Math.random() * 72) : (20 + Math.random() * 26),
          2.2 + Math.random() * 1.8,
          0.32 + Math.random() * 0.22,
          (Math.random() < 0.42) ? '#FACC15' : '#FF8A00',
          'spark'
        );
      }
    }
  }
}

/**
 * Rysuje zlote skrzydelka przy kostkach oraz smuge predkosci dla butow Hermesa.
 * Wywolywane w ukladzie wspolrzednych buta (shoes.js, okolice piety x=-5.8, y=0.9).
 */
export function drawHermesAnkleWings(ctx, v, isFrontLeg = true) {
  if (!ctx || !v || v.bootsSkin !== 'hermes_boots') return;
  const nowSec = (typeof performance !== 'undefined' ? performance.now() : Date.now()) * 0.001;
  const isDash = !!v.bootsDashing;
  const isCharge = !!v.bootsCharging;
  const flutter = Math.sin(nowSec * (isDash ? 28 : 10)) * (isDash ? 0.28 : 0.08);

  ctx.save();
  ctx.translate(-3.4, -2.0);
  ctx.rotate(flutter - (isDash ? 0.24 : 0.08));

  // Zlote skrzydelko przy kostce
  ctx.fillStyle = isFrontLeg ? '#FDE68A' : '#D9A93B';
  ctx.strokeStyle = '#92400E';
  ctx.lineWidth = 0.85;
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(-9, -6.5);
  ctx.lineTo(-5.8, -1.6);
  ctx.lineTo(-10.2, 0.2);
  ctx.lineTo(-5.2, 2.2);
  ctx.lineTo(-7.2, 4.6);
  ctx.lineTo(0, 2.2);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Swietlista smuga predkosci przy zrywie / ladowaniu
  if (isDash || isCharge) {
    const len = isDash ? 17 : 9;
    ctx.fillStyle = '#FACC15';
    ctx.beginPath();
    ctx.moveTo(-2, 1);
    ctx.lineTo(-2 - len, -1.2);
    ctx.lineTo(-2 - len * 0.8, 3.2);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = '#FFFBEB';
    ctx.beginPath();
    ctx.moveTo(-2, 1.2);
    ctx.lineTo(-2 - len * 0.65, 0.2);
    ctx.lineTo(-2 - len * 0.55, 2.2);
    ctx.closePath();
    ctx.fill();
  }

  ctx.restore();
}

/**
 * Emisja zaru plazmy feniksa przy wybiciu, ciagu lub dashu (bez alokacji).
 */
export function emitPhoenixTrailIfNeeded(p, v, isGrounded) {
  if (!p || !v || v.trailEffect !== 'phoenix_trail' || p.isDead || p._isCreatorPreview || p._isLobbyPreview) return;
  const activeBurst = !!(p.isJetpacking || v.bootsDashing || (!isGrounded && (p.vy || 0) < -4.5));
  if (!activeBurst) return;
  if (Math.random() > 0.55) return;

  const cx = (p.x || 0) + (p.w || 24) * 0.5 + (Math.random() - 0.5) * 14;
  const cy = (p.y || 0) + (p.h || 70) * 0.78;
  const color = (Math.random() < 0.35) ? '#FFFBEB' : ((Math.random() < 0.6) ? '#FACC15' : '#FF8A00');
  spawnCosmeticParticle(
    cx,
    cy,
    (Math.random() - 0.5) * 48 - (p.vx || 0) * 0.18,
    24 + Math.random() * 52,
    2.4 + Math.random() * 2.2,
    0.34 + Math.random() * 0.24,
    color,
    'ember'
  );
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
    if (pt.kind === 'feather') {
      pt.vx *= 0.96;
      pt.angle += pt.vAngle * dt;
    }
    const alpha = Math.max(0, 1 - pt.life / pt.maxLife);
    ctx.globalAlpha = alpha;
    ctx.fillStyle = pt.color;
    if (pt.kind === 'feather') {
      ctx.save();
      ctx.translate(pt.x, pt.y);
      ctx.rotate(pt.angle);
      ctx.fillRect(-pt.size, -pt.size * 0.34, pt.size * 2, pt.size * 0.68);
      ctx.restore();
    } else if (pt.kind === 'spark') {
      ctx.fillRect(pt.x - pt.size * 0.5, pt.y - pt.size * 0.9, pt.size, pt.size * 1.8);
    } else {
      ctx.fillRect(pt.x - pt.size * 0.5, pt.y - pt.size * 0.5, pt.size, pt.size);
    }
  }
  ctx.restore();
}
