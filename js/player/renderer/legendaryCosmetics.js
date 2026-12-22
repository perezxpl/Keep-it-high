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
  const isThrusting = !!(p.isJetpacking || p.isTurboFlying || (rf && rf.jukeTimer > 0));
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
  ctx.save();
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  const outline = '#0A0D12';
  const lw = isFront ? 1.05 : 0.85;

  // Ciemniejszy wachlarz pior dolnych (glebia i kontrast na kazdym tle)
  ctx.fillStyle = isFront ? '#8C97A8' : '#647082';
  ctx.strokeStyle = outline;
  ctx.lineWidth = lw;
  ctx.beginPath();
  ctx.moveTo(0, 4);
  ctx.lineTo(-15, 22);
  ctx.lineTo(-10, 12);
  ctx.lineTo(-22, 16);
  ctx.lineTo(-14, 7);
  ctx.lineTo(-27, 8);
  ctx.lineTo(-17, 1);
  ctx.lineTo(-30, -2);
  ctx.lineTo(-16, -7);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // 4 nakladajace sie, wygiete lotki glowne (identyczny styl z SVG sklepu)
  const feathers = [
    { c1x: -9,  c1y: -17, c2x: -22, c2y: -27, ex: -33, ey: -24, q1x: -26, q1y: -18, q2x: -18, q2y: -10, bx: -7, by: 1,  fill: isFront ? '#EFEAD8' : '#CFC7B0' },
    { c1x: -11, c1y: -9,  c2x: -22, c2y: -15, ex: -30, ey: -12, q1x: -23, q1y: -7,  q2x: -14, q2y: -1,  bx: -5, by: 5,  fill: isFront ? '#E6E0CC' : '#C4BCA5' },
    { c1x: -10, c1y: -2,  c2x: -20, c2y: -5,  ex: -27, ey: -2,  q1x: -20, q1y: 2,   q2x: -12, q2y: 5,   bx: -4, by: 9,  fill: isFront ? '#DDD6C0' : '#B9B09A' },
    { c1x: -8,  c1y: 4,   c2x: -16, c2y: 4,   ex: -22, ey: 8,   q1x: -15, q1y: 10,  q2x: -9,  q2y: 12,  bx: -3, by: 13, fill: isFront ? '#CFC7B0' : '#ABA28C' }
  ];
  for (let i = 0; i < feathers.length; i++) {
    const f = feathers[i];
    ctx.fillStyle = f.fill;
    ctx.beginPath();
    ctx.moveTo(0, 2 + i * 2);
    ctx.bezierCurveTo(f.c1x, f.c1y, f.c2x, f.c2y, f.ex, f.ey);
    ctx.bezierCurveTo(f.q1x, f.q1y, f.q2x, f.q2y, f.bx, f.by);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  }

  // Jasne wewnetrzne pioro wierzchnie
  ctx.fillStyle = isFront ? '#FFFFFF' : '#E6E0CC';
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.bezierCurveTo(-8, -13, -18, -21, -27, -20);
  ctx.bezierCurveTo(-20, -14, -13, -8, -4, 3);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Zlota wygieta krawedz prowadzaca (crest)
  ctx.fillStyle = isFront ? '#F5C451' : '#C79A32';
  ctx.beginPath();
  ctx.moveTo(1, 0);
  ctx.bezierCurveTo(-7, -15, -18, -26, -30, -25);
  ctx.bezierCurveTo(-22, -21, -12, -12, -3, 1);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Swietlista smuga pior w locie podczas ciagu jetpacka
  if (thrustPower > 0 && isFront) {
    ctx.fillStyle = '#FFF3C4';
    ctx.beginPath();
    ctx.moveTo(-2, 10);
    ctx.lineTo(-10, 20 + thrustPower * 10);
    ctx.lineTo(-4, 15 + thrustPower * 6);
    ctx.lineTo(1, 13);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#F5C451';
    ctx.beginPath();
    ctx.moveTo(-6, 11);
    ctx.lineTo(-14, 18 + thrustPower * 7);
    ctx.lineTo(-4, 13);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();
}

function drawObsidianCyberWingShape(ctx, isFront, thrustPower) {
  ctx.save();
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  const outline = '#0A0D12';
  const lw = isFront ? 1.05 : 0.85;

  // Tylny ciemny stelaż mechaniczny (podcień)
  ctx.fillStyle = isFront ? '#121620' : '#0B0E14';
  ctx.strokeStyle = outline;
  ctx.lineWidth = lw;
  ctx.beginPath();
  ctx.moveTo(0, 3);
  ctx.lineTo(-13, 19);
  ctx.lineTo(-9, 10);
  ctx.lineTo(-22, 12);
  ctx.lineTo(-16, 4);
  ctx.lineTo(-29, 3);
  ctx.lineTo(-18, -4);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // 4 segmentowane, wygiete ostrza z obsydianu + bursztynowe zyly energetyczne
  const blades = [
    { pts: [[0, -1], [-12, -16], [-35, -24], [-24, -13], [-7, 2]], fill: isFront ? '#242B3A' : '#161B26', vein: [[-4, -2], [-29, -20]] },
    { pts: [[0, 2],  [-14, -7],  [-33, -10], [-22, -2],  [-6, 5]], fill: isFront ? '#1C2230' : '#131722', vein: [[-5, 1],  [-28, -7]] },
    { pts: [[0, 5],  [-13, 0],   [-28, 2],   [-18, 7],   [-5, 9]], fill: isFront ? '#171C28' : '#10131C', vein: [[-4, 5],  [-23, 3]] },
    { pts: [[-1, 8], [-11, 7],   [-21, 13],  [-12, 14],  [-4, 13]], fill: isFront ? '#121620' : '#0C0F16', vein: [[-4, 9],  [-17, 12]] }
  ];

  for (let i = 0; i < blades.length; i++) {
    const b = blades[i];
    ctx.fillStyle = b.fill;
    ctx.beginPath();
    ctx.moveTo(b.pts[0][0], b.pts[0][1]);
    for (let k = 1; k < b.pts.length; k++) ctx.lineTo(b.pts[k][0], b.pts[k][1]);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Bursztynowa zyla energetyczna wewnatrz ostrza
    ctx.strokeStyle = isFront ? (i === 0 ? '#FFD15C' : '#FF8A00') : '#B8540D';
    ctx.lineWidth = isFront ? (i === 0 ? 1.5 : 1.15) : 0.9;
    ctx.beginPath();
    ctx.moveTo(b.vein[0][0], b.vein[0][1]);
    ctx.lineTo(b.vein[1][0], b.vein[1][1]);
    ctx.stroke();
    ctx.strokeStyle = outline;
    ctx.lineWidth = lw;
  }

  // Stalowa krawedz prowadzaca z fazowaniem
  ctx.fillStyle = isFront ? '#3C475C' : '#262E3D';
  ctx.beginPath();
  ctx.moveTo(1, -2);
  ctx.lineTo(-13, -18);
  ctx.lineTo(-34, -25);
  ctx.lineTo(-16, -13);
  ctx.lineTo(-3, 0);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Skierowane dysze ciagu energetycznego podczas lotu
  if (thrustPower > 0 && isFront) {
    ctx.fillStyle = '#FF5C18';
    ctx.beginPath();
    ctx.moveTo(-2, 10);
    ctx.lineTo(-10, 22 + thrustPower * 12);
    ctx.lineTo(-3, 18 + thrustPower * 8);
    ctx.lineTo(2, 11);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#FACC15';
    ctx.beginPath();
    ctx.moveTo(-2, 10);
    ctx.lineTo(-7, 19 + thrustPower * 9);
    ctx.lineTo(1, 11);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();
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

  // Centralny szkielet / krysztal mocowania (identyczny ksztalt jak w SVG sklepu)
  ctx.fillStyle = '#171D28';
  ctx.strokeStyle = (skinId === 'angel_wings') ? '#F5C451' : '#FF8A00';
  ctx.lineWidth = 1.15;
  ctx.beginPath();
  ctx.moveTo(0, -6);
  ctx.lineTo(4.2, 0);
  ctx.lineTo(0, 9.5);
  ctx.lineTo(-4.2, 0);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = (skinId === 'angel_wings') ? '#FFF3C4' : '#FFD15C';
  ctx.beginPath();
  ctx.moveTo(0, -2.5);
  ctx.lineTo(1.8, 0.5);
  ctx.lineTo(0, 5.2);
  ctx.lineTo(-1.8, 0.5);
  ctx.closePath();
  ctx.fill();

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
  const flutter = Math.sin(nowSec * (isDash ? 28 : 10)) * (isDash ? 0.24 : 0.07);

  ctx.save();
  ctx.translate(-3.0, -2.0);
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';

  // Opancerzona zlota obejma kostki
  ctx.fillStyle = isFrontLeg ? '#1B2230' : '#121620';
  ctx.strokeStyle = '#F5C451';
  ctx.lineWidth = 0.85;
  ctx.fillRect(-1.4, -1.6, 5.2, 2.8);
  ctx.strokeRect(-1.4, -1.6, 5.2, 2.8);

  // Smuga predkosci przy zrywie / ladowaniu
  if (isDash || isCharge) {
    const len = isDash ? 19 : 10;
    ctx.fillStyle = '#FF8A00';
    ctx.beginPath();
    ctx.moveTo(-2, 0.2);
    ctx.lineTo(-2 - len, -2.2);
    ctx.lineTo(-2 - len * 0.72, 2.8);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = '#FACC15';
    ctx.beginPath();
    ctx.moveTo(-2, 0.4);
    ctx.lineTo(-2 - len * 0.82, -0.9);
    ctx.lineTo(-2 - len * 0.62, 1.9);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = '#FFFBEB';
    ctx.beginPath();
    ctx.moveTo(-2, 0.5);
    ctx.lineTo(-2 - len * 0.52, -0.1);
    ctx.lineTo(-2 - len * 0.46, 1.2);
    ctx.closePath();
    ctx.fill();
  }

  // Wygiete wielopiorowe skrzydelka Hermesa przy kostce
  ctx.rotate(flutter - (isDash ? 0.22 : 0.08));
  ctx.strokeStyle = '#0A0D12';
  ctx.lineWidth = 0.8;

  // Dolna lotka cieniowana
  ctx.fillStyle = isFrontLeg ? '#C58F1A' : '#966810';
  ctx.beginPath();
  ctx.moveTo(0, 0.5);
  ctx.bezierCurveTo(-5, 0.2, -9, 1.4, -11, 3.8);
  ctx.bezierCurveTo(-7, 4.0, -3.5, 3.2, 0, 2.2);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Srodkowe pioro zlote
  ctx.fillStyle = isFrontLeg ? '#F5C451' : '#D4A030';
  ctx.beginPath();
  ctx.moveTo(0, -0.2);
  ctx.bezierCurveTo(-5, -2.6, -10.5, -2.2, -13, -0.2);
  ctx.bezierCurveTo(-9, 1.0, -4.5, 1.6, 0, 1.4);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Gorne wiodace pioro kosc sloniowa/zloto
  ctx.fillStyle = isFrontLeg ? '#FFF3C4' : '#E2CB86';
  ctx.beginPath();
  ctx.moveTo(0.2, -1.0);
  ctx.bezierCurveTo(-4, -5.8, -9.5, -8.0, -14.2, -6.8);
  ctx.bezierCurveTo(-10.2, -4.2, -5.6, -2.2, 0, -0.1);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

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
