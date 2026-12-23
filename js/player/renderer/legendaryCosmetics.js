// =========================================================================
// PLAYER/RENDERER/LEGENDARYCOSMETICS.JS - FIZYKA SKRZYDEL, AUREOLA I BUTY SERAFINA
// Pula i emisja czasteczek wydzielona do ./cosmeticParticles.js (<= 800 linii).
// ZERO ctx.shadowBlur, ZERO ctx.clip(), ZERO export let, ZERO alokacji w draw()
// =========================================================================

import { getEquippedShopCosmetics } from '../../shop/state.js';
import { isValidCostumeId } from './costumes.js';
import {
  MAX_COSMETIC_PARTICLES,
  cosmeticState,
  spawnCosmeticParticle,
  getWingWorldOrigin,
  emitWingFlightBurst,
  emitWingGroundWash,
  emitWingDownstrokeBurst,
  emitPhoenixTrailIfNeeded,
  stepAndDrawCosmeticParticles
} from './cosmeticParticles.js';

export {
  MAX_COSMETIC_PARTICLES,
  cosmeticState,
  emitWingFlightBurst,
  emitWingGroundWash,
  emitPhoenixTrailIfNeeded,
  stepAndDrawCosmeticParticles
};

const SPRITE_URLS = Object.freeze({
  angel_wings: './assets/shop/sprite_angel_wing.webp',
  obsidian_cyber_wings: './assets/shop/sprite_obsidian_wing.webp',
  reaper_wings: './assets/shop/sprite_reaper_wing.webp',
  hermes_boots: './assets/shop/sprite_hermes_wing.webp',
  ronin_boots: './assets/shop/sprite_ronin_wing.webp',
  reaper_boots: './assets/shop/sprite_reaper_boot_wing.webp',
  archangel_halo: './assets/shop/sprite_archangel_halo.webp',
  ronin_halo: './assets/shop/sprite_ronin_halo.webp',
  reaper_halo: './assets/shop/sprite_reaper_halo.webp'
});

const spriteCache = {
  angel_wings: { img: null, darkCanvas: null, ready: false, loading: false },
  obsidian_cyber_wings: { img: null, darkCanvas: null, ready: false, loading: false },
  reaper_wings: { img: null, darkCanvas: null, ready: false, loading: false },
  hermes_boots: { img: null, darkCanvas: null, ready: false, loading: false },
  ronin_boots: { img: null, darkCanvas: null, ready: false, loading: false },
  reaper_boots: { img: null, darkCanvas: null, ready: false, loading: false },
  archangel_halo: { img: null, darkCanvas: null, ready: false, loading: false },
  ronin_halo: { img: null, darkCanvas: null, ready: false, loading: false },
  reaper_halo: { img: null, darkCanvas: null, ready: false, loading: false }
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
  getCosmeticSpriteEntry('reaper_wings');
  getCosmeticSpriteEntry('hermes_boots');
  getCosmeticSpriteEntry('ronin_boots');
  getCosmeticSpriteEntry('reaper_boots');
  getCosmeticSpriteEntry('archangel_halo');
  getCosmeticSpriteEntry('ronin_halo');
  getCosmeticSpriteEntry('reaper_halo');
}

const VALID_WING_SKINS = { angel_wings: true, obsidian_cyber_wings: true, reaper_wings: true };
const VALID_BOOT_SKINS = { hermes_boots: true, ronin_boots: true, reaper_boots: true };
const VALID_TRAILS = { phoenix_trail: true };
const VALID_HEAD_SKINS = { archangel_halo: true, ronin_halo: true, reaper_halo: true };

function clamp(v, lo, hi) {
  return v < lo ? lo : (v > hi ? hi : v);
}

/**
 * Zwraca zweryfikowane kosmetyki legendarne postaci (lokalny / zdalny / preview).
 */
export function resolveEntityCosmetics(p, v = null) {
  if (!p || p.isZombie) {
    return {
      jetpackSkin: null,
      bootsSkin: null,
      trailEffect: null,
      headSkin: null,
      costumeSkin: null
    };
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
  const rawHead = (cv && cv.headSkin !== undefined)
    ? cv.headSkin
    : ((v && v.headSkin !== undefined) ? v.headSkin : (localEquipped ? localEquipped.headSkin : null));
  const rawCostume = (cv && cv.costumeSkin !== undefined)
    ? cv.costumeSkin
    : ((v && v.costumeSkin !== undefined) ? v.costumeSkin : (localEquipped ? localEquipped.costumeSkin : null));

  return {
    jetpackSkin: VALID_WING_SKINS[rawWings] ? rawWings : null,
    bootsSkin: VALID_BOOT_SKINS[rawBoots] ? rawBoots : null,
    trailEffect: VALID_TRAILS[rawTrail] ? rawTrail : null,
    headSkin: VALID_HEAD_SKINS[rawHead] ? rawHead : null,
    costumeSkin: isValidCostumeId(rawCostume) ? rawCostume : null
  };
}

export function hasLegendaryCostumeEquipped(p, v = null) {
  return !!resolveEntityCosmetics(p, v).costumeSkin;
}

export function hasLegendaryWingsEquipped(p, v = null) {
  return !!resolveEntityCosmetics(p, v).jetpackSkin;
}

export function hasHermesBootsEquipped(p, v = null) {
  return !!resolveEntityCosmetics(p, v).bootsSkin;
}

export function hasPhoenixTrailEquipped(p, v = null) {
  return resolveEntityCosmetics(p, v).trailEffect === 'phoenix_trail';
}

export function hasArchangelHaloEquipped(p, v = null) {
  return !!resolveEntityCosmetics(p, v).headSkin;
}

/**
 * Rysuje lewitujaca legendarna aureole (Serafin / Cyber-Ronin / Zniwiarz) nad glowa / helmem operatora.
 */
export function drawArchangelHalo(ctx, p, v, hasHelmet = false) {
  if (!ctx || !p || p.isZombie) return;
  if (p.isDead && (!p.hasHead || p.decapitated || p.severedHead)) return;
  const haloId = (v && VALID_HEAD_SKINS[v.headSkin])
    ? v.headSkin
    : ((p.customVisuals && VALID_HEAD_SKINS[p.customVisuals.headSkin]) ? p.customVisuals.headSkin : 'archangel_halo');
  const isRonin = haloId === 'ronin_halo';
  const isReaper = haloId === 'reaper_halo';
  const nowSec = (typeof performance !== 'undefined' ? performance.now() : Date.now()) * 0.001;
  const bobY = Math.sin(nowSec * 3.4 + ((p.x || 0) * 0.02)) * 1.15;
  const tilt = Math.sin(nowSec * 2.1) * 0.045;
  const baseY = (hasHelmet ? -16.8 : -14.8) + bobY;

  ctx.save();
  ctx.translate(0, baseY);
  ctx.rotate(tilt);

  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  ctx.globalAlpha = 0.28 + 0.10 * Math.sin(nowSec * 5.2);
  ctx.strokeStyle = isRonin ? '#ff5c18' : (isReaper ? '#e8e4d8' : '#facc15');
  ctx.lineWidth = 3.2;
  ctx.beginPath();
  ctx.ellipse(0, 0, 9.6, 3.6, 0, 0, Math.PI * 2);
  ctx.stroke();
  ctx.restore();

  const entry = getCosmeticSpriteEntry(haloId);
  if (entry && entry.ready && entry.img) {
    const drawW = isRonin ? 20.5 : 21.5;
    const drawH = drawW * (entry.img.naturalHeight / Math.max(1, entry.img.naturalWidth));
    ctx.drawImage(entry.img, -drawW * 0.5, -drawH * 0.5, drawW, drawH);
  } else {
    ctx.strokeStyle = '#181006';
    ctx.lineWidth = 3.0;
    ctx.beginPath();
    ctx.ellipse(0, 0, 8.8, 3.1, 0, 0, Math.PI * 2);
    ctx.stroke();

    ctx.strokeStyle = isRonin ? '#2a3345' : (isReaper ? '#353f50' : '#f5c451');
    ctx.lineWidth = 1.9;
    ctx.beginPath();
    ctx.ellipse(0, 0, 8.8, 3.1, 0, 0, Math.PI * 2);
    ctx.stroke();

    ctx.strokeStyle = isRonin ? '#ff8a00' : (isReaper ? '#e8e4d8' : '#fffbeb');
    ctx.lineWidth = 0.85;
    ctx.beginPath();
    ctx.ellipse(0, -0.3, 8.5, 2.7, 0, Math.PI * 1.08, Math.PI * 1.92);
    ctx.stroke();
  }

  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  for (let i = 0; i < 2; i++) {
    const ang = nowSec * 2.6 + i * Math.PI;
    const sx = Math.cos(ang) * 10.6;
    const sy = Math.sin(ang) * 3.8;
    const s = 1.45 + 0.45 * Math.sin(nowSec * 9 + i * 2.1);
    ctx.globalAlpha = 0.72 + 0.25 * Math.sin(ang);
    ctx.fillStyle = isRonin
      ? ((i === 0) ? '#ffe082' : '#ff5c18')
      : (isReaper ? ((i === 0) ? '#e8e4d8' : '#ff9e1b') : ((i === 0) ? '#fffbeb' : '#f5c451'));
    ctx.beginPath();
    ctx.moveTo(sx, sy - s);
    ctx.lineTo(sx + s * 0.35, sy - s * 0.35);
    ctx.lineTo(sx + s, sy);
    ctx.lineTo(sx + s * 0.35, sy + s * 0.35);
    ctx.lineTo(sx, sy + s);
    ctx.lineTo(sx - s * 0.35, sy + s * 0.35);
    ctx.lineTo(sx - s, sy);
    ctx.lineTo(sx - s * 0.35, sy - s * 0.35);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();

  ctx.restore();
}

// =========================================================================
// SILNIK FIZYKI SKRZYDEL (SPRING-DAMPER + ASYMETRYCZNE MACHNIECIA)
// =========================================================================

function ensureWingPhysics(p) {
  if (!p._wingPhys) {
    p._wingPhys = {
      lastMs: 0,
      flapPhase: ((p.x || 0) * 0.03) % 6.28318,
      prevStrokeSign: 1,
      pitch: -0.58,
      pitchVel: 0,
      spreadX: 0.72,
      spreadXVel: 0,
      spreadY: 0.78,
      spreadYVel: 0,
      backLagPitch: -0.44,
      backLagSpreadX: 0.64,
      glowIntensity: 0,
      prevOnGround: true,
      prevThrusting: false
    };
  }
  return p._wingPhys;
}

function stepWingPhysics(p, skinId, nowMs) {
  const st = ensureWingPhysics(p);
  if (st.lastMs === nowMs) return st;
  const dt = (st.lastMs > 0) ? clamp((nowMs - st.lastMs) * 0.001, 0.001, 0.05) : 0.016;
  st.lastMs = nowMs;

  const timeSec = nowMs * 0.001;
  const fDir = (p.facing < 0) ? -1 : 1;
  const vx = Number.isFinite(p.vx) ? p.vx : 0;
  const vy = Number.isFinite(p.vy) ? p.vy : 0;
  const speedX = Math.abs(vx);
  const forwardSpeed = vx * fDir;

  const isGrounded = (p.onGround !== undefined) ? (p.onGround && !p.isJumping) : true;
  const rf = p.raptorFlight;
  const isTurbo = !!p.isTurboFlying;
  const isJuking = !!(rf && rf.jukeTimer > 0);
  const isThrusting = !!(p.isJetpacking || isTurbo || isJuking);
  const isFalling = !isGrounded && !isThrusting;

  if (st.prevOnGround && !isGrounded) {
    st.pitchVel += 5.4;
    st.spreadXVel += 3.2;
    st.spreadYVel += 1.6;
    emitWingDownstrokeBurst(p, skinId, fDir, 0.9);
  } else if (!st.prevOnGround && isGrounded) {
    st.pitchVel -= 4.8;
    st.spreadXVel -= 2.4;
    if (!p._isCreatorPreview && !p._isLobbyPreview) {
      const orig = getWingWorldOrigin(p);
      for (let i = 0; i < 2; i++) {
        if (skinId === 'angel_wings') {
          spawnCosmeticParticle(orig.x + (Math.random() - 0.5) * 20, orig.y + 4, (Math.random() - 0.5) * 36, -12 - Math.random() * 18, 4.5 + Math.random() * 1.8, 0.72 + Math.random() * 0.3, (i === 0) ? '#F5C451' : '#FAF6EC', 'angel_feather', '#FFFFFF');
        } else if (skinId === 'reaper_wings') {
          spawnCosmeticParticle(orig.x + (Math.random() - 0.5) * 20, orig.y + 4, (Math.random() - 0.5) * 38, -12 - Math.random() * 18, 4.5 + Math.random() * 1.8, 0.70 + Math.random() * 0.3, '#1A1F28', 'reaper_feather', '#E8E4D8');
        } else {
          spawnCosmeticParticle(orig.x + (Math.random() - 0.5) * 20, orig.y + 4, (Math.random() - 0.5) * 44, -14 - Math.random() * 22, 3.6 + Math.random() * 1.8, 0.45 + Math.random() * 0.22, '#161B26', 'obsidian_shard', '#FF8A00');
        }
      }
    }
  }

  if (!st.prevThrusting && isThrusting) {
    st.pitchVel += 4.6;
    st.spreadXVel += 2.8;
    st.flapPhase = 0.6;
  }
  st.prevOnGround = isGrounded;
  st.prevThrusting = isThrusting;

  let targetPitch = -0.58;
  let targetSpreadX = 0.72;
  let targetSpreadY = 0.78;
  let targetGlow = 0;

  if (isThrusting) {
    const climbFactor = clamp(-vy * 0.48, -1.5, 4.5);
    const flapRate = isTurbo ? 18.5 : (isJuking ? 20.0 : (11.2 + climbFactor));
    st.flapPhase += flapRate * dt;

    const s = Math.sin(st.flapPhase);
    const c = Math.cos(st.flapPhase);
    const stroke = s >= 0 ? Math.pow(s, 0.80) : -Math.pow(-s, 1.32);

    const curSign = s >= 0 ? 1 : -1;
    if (st.prevStrokeSign > 0 && curSign < 0) {
      emitWingDownstrokeBurst(p, skinId, fDir, isTurbo ? 1.25 : 1.0);
    }
    st.prevStrokeSign = curSign;

    if (isTurbo) {
      const flutter = Math.sin(st.flapPhase * 1.35) * 0.19;
      targetPitch = -0.34 + flutter;
      targetSpreadX = 1.06 + Math.cos(st.flapPhase) * 0.08;
      targetSpreadY = 0.96 - flutter * 0.22;
      targetGlow = 1.25;
    } else if (isJuking) {
      targetPitch = -0.42 + stroke * 0.34;
      targetSpreadX = 1.18;
      targetSpreadY = 1.08;
      targetGlow = 1.35;
    } else {
      const aeroSweep = clamp(forwardSpeed * 0.025, -0.14, 0.22);
      targetPitch = 0.06 + stroke * 0.48 - aeroSweep;
      targetSpreadX = 1.02 + (-c) * 0.16;
      targetSpreadY = 1.00 + (-stroke) * 0.10;
      targetGlow = 0.72 + Math.max(0, -stroke) * 0.42;
    }
  } else if (isFalling) {
    const fallDrag = clamp(vy * 0.045, -0.12, 0.38);
    const windBuffet = Math.sin(timeSec * 14.5 + (p.x || 0) * 0.02) * (0.04 + Math.max(0, vy) * 0.008);
    const glideSway = Math.sin(timeSec * 3.8) * 0.05;
    targetPitch = 0.16 + fallDrag + glideSway + windBuffet;
    targetSpreadX = 1.02 + Math.min(0.10, Math.max(0, vy) * 0.012);
    targetSpreadY = 0.96 - windBuffet * 0.35;
    targetGlow = 0.15;

    if (!p._isCreatorPreview && !p._isLobbyPreview && Math.random() < 0.05) {
      const orig = getWingWorldOrigin(p);
      if (skinId === 'angel_wings') {
        spawnCosmeticParticle(orig.x - fDir * 14, orig.y - 6, -fDir * 16 + (Math.random() - 0.5) * 20, 12 + Math.random() * 18, 4.4 + Math.random() * 1.8, 0.9 + Math.random() * 0.35, '#FAF6EC', 'angel_feather', '#FFFFFF');
      } else if (skinId === 'reaper_wings') {
        spawnCosmeticParticle(orig.x - fDir * 14, orig.y - 6, -fDir * 18 + (Math.random() - 0.5) * 20, 12 + Math.random() * 18, 4.4 + Math.random() * 1.8, 0.85 + Math.random() * 0.35, '#1A1F28', 'reaper_feather', '#E8E4D8');
      } else {
        spawnCosmeticParticle(orig.x - fDir * 14, orig.y - 4, -fDir * 20 + (Math.random() - 0.5) * 24, 14 + Math.random() * 20, 2.4 + Math.random() * 1.4, 0.45 + Math.random() * 0.2, '#FF8A00', 'obsidian_ember', '#FFFBEB');
      }
    }
  } else {
    const breath = Math.sin(timeSec * 2.2);
    const runRatio = clamp(speedX / 6.0, 0, 1);
    const runBounce = runRatio > 0.06 ? Math.sin(timeSec * 13.5) * 0.12 * runRatio : 0;
    const runSweep = clamp(forwardSpeed * 0.026, -0.10, 0.20);
    targetPitch = -0.58 + breath * 0.035 - runSweep + runBounce;
    targetSpreadX = 0.72 + breath * 0.022 + runRatio * 0.07;
    targetSpreadY = 0.78 + breath * 0.02 - runBounce * 0.25;
    targetGlow = 0;
  }

  const stiffness = isThrusting ? 185 : 96;
  const damping = isThrusting ? 14.5 : 10.8;
  const steps = dt > 0.022 ? 2 : 1;
  const h = dt / steps;
  for (let i = 0; i < steps; i++) {
    st.pitchVel += ((targetPitch - st.pitch) * stiffness - st.pitchVel * damping) * h;
    st.pitch += st.pitchVel * h;
    st.spreadXVel += ((targetSpreadX - st.spreadX) * stiffness - st.spreadXVel * damping) * h;
    st.spreadX += st.spreadXVel * h;
    st.spreadYVel += ((targetSpreadY - st.spreadY) * stiffness - st.spreadYVel * damping) * h;
    st.spreadY += st.spreadYVel * h;
  }

  st.pitch = clamp(st.pitch, -1.05, 0.92);
  st.spreadX = clamp(st.spreadX, 0.48, 1.32);
  st.spreadY = clamp(st.spreadY, 0.56, 1.24);

  const lagAlpha = Math.min(1, dt * 11.5);
  const backOffset = isGrounded ? 0.14 : -0.12;
  st.backLagPitch += ((st.pitch + backOffset) - st.backLagPitch) * lagAlpha;
  st.backLagSpreadX += ((st.spreadX * 0.88) - st.backLagSpreadX) * lagAlpha;
  st.glowIntensity += (targetGlow - st.glowIntensity) * Math.min(1, dt * 9.0);
  return st;
}

function drawWingThrustPlume(ctx, skinId, glowIntensity) {
  if (glowIntensity <= 0.06) return;
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  const g = clamp(glowIntensity, 0, 1.4);
  const len = 10 + g * 12;

  if (skinId === 'angel_wings') {
    ctx.globalAlpha = 0.24 * g;
    ctx.fillStyle = '#F5C451';
    ctx.beginPath();
    ctx.moveTo(-6, -2);
    ctx.quadraticCurveTo(-24, -14, -48, -25);
    ctx.quadraticCurveTo(-34, -2, -16, 12);
    ctx.closePath();
    ctx.fill();

    ctx.globalAlpha = 0.36 * g;
    ctx.fillStyle = '#FFF7D6';
    ctx.beginPath();
    ctx.moveTo(-4, -3);
    ctx.quadraticCurveTo(-20, -14, -40, -23);
    ctx.quadraticCurveTo(-24, -6, -10, 4);
    ctx.closePath();
    ctx.fill();
  } else if (skinId === 'reaper_wings') {
    ctx.globalAlpha = 0.26 * g;
    ctx.fillStyle = '#CBD5E1';
    ctx.beginPath();
    ctx.moveTo(-5, -2);
    ctx.quadraticCurveTo(-22, -14, -44, -24);
    ctx.quadraticCurveTo(-30, 0, -14, 14);
    ctx.closePath();
    ctx.fill();

    ctx.globalAlpha = 0.42 * g;
    ctx.fillStyle = '#FF9E1B';
    ctx.beginPath();
    ctx.moveTo(-3, -1);
    ctx.quadraticCurveTo(-18, -11, -34, -19);
    ctx.quadraticCurveTo(-18, -3, -8, 6);
    ctx.closePath();
    ctx.fill();
  } else {
    ctx.globalAlpha = 0.52 * Math.min(1.1, g);
    ctx.fillStyle = '#FF5C18';
    ctx.beginPath();
    ctx.moveTo(-3, 2);
    ctx.lineTo(-10 - len * 0.95, 6 + len * 0.65);
    ctx.lineTo(-6 - len * 0.45, 7 + len * 0.42);
    ctx.lineTo(-1, 6);
    ctx.closePath();
    ctx.fill();

    ctx.globalAlpha = 0.78 * Math.min(1.1, g);
    ctx.fillStyle = '#FACC15';
    ctx.beginPath();
    ctx.moveTo(-3, 3);
    ctx.lineTo(-8 - len * 0.68, 5 + len * 0.46);
    ctx.lineTo(-1, 5.5);
    ctx.closePath();
    ctx.fill();

    ctx.globalAlpha = 0.85 * Math.min(1.1, g);
    ctx.fillStyle = '#FFFBEB';
    ctx.beginPath();
    ctx.moveTo(-2, 3.5);
    ctx.lineTo(-5 - len * 0.38, 4.5 + len * 0.26);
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
  } else if (skinId === 'reaper_wings') {
    ctx.fillStyle = isFront ? '#1E2430' : '#10141C';
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.bezierCurveTo(-12, -18, -28, -32, -44, -32);
    ctx.lineTo(-34, -12);
    ctx.lineTo(-40, 0);
    ctx.lineTo(-18, 16);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = isFront ? '#E8E4D8' : '#A6A195';
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.bezierCurveTo(-10, -16, -24, -28, -42, -32);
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

function drawSingleWingGraphic(ctx, skinId, isFront, glowIntensity) {
  const entry = getCosmeticSpriteEntry(skinId);
  if (entry && entry.ready && entry.img) {
    const src = (!isFront && entry.darkCanvas) ? entry.darkCanvas : entry.img;
    if (skinId === 'angel_wings') {
      ctx.drawImage(src, -54 * 0.93, -50.4 * 0.74, 54, 50.4);
    } else if (skinId === 'reaper_wings') {
      ctx.drawImage(src, -41 * 0.94, -72 * 0.54, 41, 72);
    } else {
      ctx.drawImage(src, -51 * 0.92, -53.5 * 0.65, 51, 53.5);
    }
  } else {
    drawProceduralWingFallback(ctx, skinId, isFront);
  }
  if (isFront && glowIntensity > 0.06) {
    drawWingThrustPlume(ctx, skinId, glowIntensity);
  }
}

function drawWingSpineMount(ctx, skinId) {
  ctx.save();
  ctx.lineJoin = 'round';
  if (skinId === 'angel_wings') {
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
  } else if (skinId === 'reaper_wings') {
    ctx.fillStyle = '#1A1F28';
    ctx.strokeStyle = '#0A0D12';
    ctx.lineWidth = 0.95;
    ctx.beginPath();
    ctx.moveTo(0, -6.8);
    ctx.lineTo(4.0, -3.2);
    ctx.lineTo(3.4, 4.8);
    ctx.lineTo(0, 7.8);
    ctx.lineTo(-3.4, 4.8);
    ctx.lineTo(-4.0, -3.2);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.strokeStyle = '#C8C3B6';
    ctx.lineWidth = 0.75;
    ctx.stroke();

    ctx.fillStyle = '#FF9E1B';
    ctx.beginPath();
    ctx.moveTo(0, -2.8);
    ctx.lineTo(1.6, 0.2);
    ctx.lineTo(0, 3.6);
    ctx.lineTo(-1.6, 0.2);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#FFF0B8';
    ctx.fillRect(-0.6, -1.0, 1.2, 2.2);
  } else {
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

export function drawLegendaryFarWing(ctx, p, v, facingDir, isLookingAway, absCos, waistHalfW, shoulderHalfW, skinId) {
  if (!ctx || !p || !skinId) return;
  const nowMs = (typeof performance !== 'undefined') ? performance.now() : Date.now();
  const st = stepWingPhysics(p, skinId, nowMs);
  const fDir = facingDir >= 0 ? 1 : -1;
  const anchorX = isLookingAway ? 0 : (-fDir * (shoulderHalfW * 0.56 + 1.8));
  const anchorY = -17.8;

  ctx.save();
  ctx.translate(anchorX, anchorY);
  if (fDir < 0) ctx.scale(-1, 1);
  ctx.translate(5.0, -2.2);
  ctx.rotate(st.backLagPitch);
  ctx.scale(st.backLagSpreadX, st.spreadY * 0.86);
  drawSingleWingGraphic(ctx, skinId, false, 0);
  ctx.restore();
}

export function drawLegendaryWings(ctx, p, v, facingDir, isLookingAway, absCos, waistHalfW, shoulderHalfW, skinId, skipFarWing = false) {
  if (!ctx || !p || !skinId) return;
  const nowMs = (typeof performance !== 'undefined') ? performance.now() : Date.now();
  const st = stepWingPhysics(p, skinId, nowMs);
  const fDir = facingDir >= 0 ? 1 : -1;
  const anchorX = isLookingAway ? 0 : (-fDir * (shoulderHalfW * 0.56 + 1.8));
  const anchorY = -17.8;

  ctx.save();
  ctx.translate(anchorX, anchorY);
  if (fDir < 0) ctx.scale(-1, 1);

  if (!skipFarWing) {
    ctx.save();
    ctx.translate(5.0, -2.2);
    ctx.rotate(st.backLagPitch);
    ctx.scale(st.backLagSpreadX, st.spreadY * 0.86);
    drawSingleWingGraphic(ctx, skinId, false, 0);
    ctx.restore();
  }

  drawWingSpineMount(ctx, skinId);

  ctx.save();
  ctx.rotate(st.pitch);
  ctx.scale(st.spreadX, st.spreadY);
  drawSingleWingGraphic(ctx, skinId, true, st.glowIntensity);
  ctx.restore();

  ctx.restore();
}

export function drawHermesAnkleWings(ctx, v, isFrontLeg = true) {
  const bootSkin = v && v.bootsSkin;
  if (!ctx || !bootSkin || !VALID_BOOT_SKINS[bootSkin]) return;
  const isRonin = bootSkin === 'ronin_boots';
  const isReaper = bootSkin === 'reaper_boots';
  const nowSec = (typeof performance !== 'undefined' ? performance.now() : Date.now()) * 0.001;
  const isDash = !!v.bootsDashing;
  const isCharge = !!v.bootsCharging;
  const flutter = Math.sin(nowSec * (isDash ? 30 : 9)) * (isDash ? 0.24 : 0.06);

  ctx.save();
  ctx.translate(-2.4, -2.4);

  if (isDash || isCharge) {
    const len = isDash ? 22 : 11;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = isDash ? 0.72 : 0.45;
    ctx.fillStyle = isRonin ? '#FF4500' : (isReaper ? '#94A3B8' : '#FF8A00');
    ctx.beginPath();
    ctx.moveTo(-2, 0.2);
    ctx.lineTo(-2 - len, -2.6);
    ctx.lineTo(-2 - len * 0.74, 3.0);
    ctx.closePath();
    ctx.fill();

    ctx.globalAlpha = isDash ? 0.85 : 0.6;
    ctx.fillStyle = isRonin ? '#FF8A00' : (isReaper ? '#FF9E1B' : '#FACC15');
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

  ctx.rotate(flutter - (isDash ? 0.20 : 0.06));
  const entry = getCosmeticSpriteEntry(bootSkin);
  if (entry && entry.ready && entry.img) {
    const src = (!isFrontLeg && entry.darkCanvas) ? entry.darkCanvas : entry.img;
    ctx.drawImage(src, -20.5 * 0.84, -14.6 * 0.78, 20.5, 14.6);
  } else {
    ctx.strokeStyle = '#0A0D12';
    ctx.lineWidth = 0.8;
    ctx.fillStyle = isRonin
      ? (isFrontLeg ? '#FF8A00' : '#B84A0A')
      : (isReaper ? (isFrontLeg ? '#E8E4D8' : '#9E998D') : (isFrontLeg ? '#F5C451' : '#C58F1A'));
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

export function drawPhoenixBodyAura(ctx, p, v, facingDir, shoulderHalfW) {
  if (!ctx || !p || !v || v.trailEffect !== 'phoenix_trail' || p.isDead) return;
  const isPreview = !!(p._isCreatorPreview || p._isLobbyPreview);
  const isActiveMove = isPreview || !!(p.isJetpacking || p.isTurboFlying || v.bootsDashing || (!p.onGround && (p.vy || 0) < -3.0));
  if (!isActiveMove) return;

  const nowSec = (typeof performance !== 'undefined' ? performance.now() : Date.now()) * 0.001;
  const fDir = facingDir >= 0 ? 1 : -1;

  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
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
