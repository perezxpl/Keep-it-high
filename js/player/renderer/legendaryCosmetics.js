// =========================================================================
// PLAYER/RENDERER/LEGENDARYCOSMETICS.JS - FIZYKA SKRZYDEL + MALARSKIE SPRITE'Y
// - Prawdziwa fizyka skrzydel (spring-damper, asymetryczny power-stroke,
//   opoznienie tylnego skrzydla 2.5D, start/ladowanie, turbo-lot 360, szyb)
// - Dedykowane czasteczki zamiast standardowych iskier jetpacka:
//   * angel_wings: kołyszace sie piora z stosina, 4-ramienne iskry swiatla, zlote pierscienie wiatru
//   * obsidian_cyber_wings: smugi plazmy, wirujace odlamki obsydianu z zarem, pierscienie uderzeniowe
// - hermes_boots + phoenix_trail
// ZERO ctx.shadowBlur, ZERO ctx.clip(), ZERO export let, ZERO alokacji w draw()
// =========================================================================

import { getEquippedShopCosmetics } from '../../shop/state.js';

export const MAX_COSMETIC_PARTICLES = 160;

export const cosmeticState = {
  pool: [],
  cursor: 0,
  lastStepMs: 0,
  lastDrawFrameMs: -1
};

// Pre-alokacja stalej puli cyklicznej (160 slotow dla wszystkich graczy lacznie)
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
    seed: (i * 1.6180339) % 6.28318,
    alpha: 0,
    life: 0,
    maxLife: 0.6,
    color: '#facc15',
    coreColor: '#fffbeb',
    kind: 'ember' // 'angel_feather' | 'angel_mote' | 'angel_ring' | 'obsidian_streak' | 'obsidian_shard' | 'obsidian_ember' | 'obsidian_ring' | 'phoenix_flame' | 'phoenix_feather' | 'ember'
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

function clamp(v, lo, hi) {
  return v < lo ? lo : (v > hi ? hi : v);
}

function spawnCosmeticParticle(x, y, vx, vy, size, lifeSec, color, kind, coreColor = '#fffbeb', initialAngle = null) {
  const slot = cosmeticState.pool[cosmeticState.cursor];
  cosmeticState.cursor = (cosmeticState.cursor + 1) % MAX_COSMETIC_PARTICLES;
  slot.active = true;
  slot.x = x;
  slot.y = y;
  slot.vx = vx;
  slot.vy = vy;
  slot.size = size;
  slot.seed = ((cosmeticState.cursor * 2.39996) % 6.28318);
  slot.angle = (initialAngle !== null) ? initialAngle : slot.seed;
  slot.vAngle = (kind === 'obsidian_shard')
    ? (((cosmeticState.cursor & 1) ? 1 : -1) * (4.2 + (cosmeticState.cursor % 4) * 1.1))
    : ((kind === 'phoenix_feather') ? (((cosmeticState.cursor & 1) ? 1 : -1) * 2.6) : 0);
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

// =========================================================================
// DEDYKOWANE EMISJE CZASTECZEK SKRZYDEL (ZAMIENNIK ISKIER JETPACKA)
// =========================================================================

function getWingWorldOrigin(p) {
  const fDir = (p && p.facing < 0) ? -1 : 1;
  const cx = (p?.x || 0) + (p?.w || 24) * 0.5;
  const cy = (p?.y || 0) + (p?.h || 70) * 0.38;
  return { x: cx - fDir * 14, y: cy, cx, cy, fDir };
}

/**
 * Emituje charakterystyczne czasteczki dla skrzydel podczas lotu, zrywu, zaplonu i turbo-lotu.
 * Zastepuje standardowe niebieskie iskry jetpacka w aero.js i turboFlight.js.
 */
export function emitWingFlightBurst(p, skinId, mode = 'thrust', exhaustAngle = Math.PI * 0.5) {
  if (!p || !VALID_WING_SKINS[skinId] || p._isCreatorPreview || p._isLobbyPreview) return;
  const orig = getWingWorldOrigin(p);
  const baseVx = (p.vx || 0) * 14;
  const baseVy = (p.vy || 0) * 14;
  const exCos = Math.cos(exhaustAngle);
  const exSin = Math.sin(exhaustAngle);

  if (skinId === 'angel_wings') {
    if (mode === 'ignite' || mode === 'juke' || mode === 'turbo_ignite') {
      // Rozchodzacy sie zloty pierscien powiewu swiatla
      spawnCosmeticParticle(
        orig.cx, orig.cy + 14,
        exCos * 35, exSin * 35 + 18,
        mode === 'juke' ? 28 : 22,
        0.34,
        '#F5C451',
        'angel_ring',
        '#FFFBEB',
        exhaustAngle
      );
      const featherCount = mode === 'juke' ? 6 : 4;
      for (let i = 0; i < featherCount; i++) {
        const spread = (Math.random() - 0.5) * 1.4;
        const spd = 55 + Math.random() * 85;
        spawnCosmeticParticle(
          orig.x + (Math.random() - 0.5) * 26,
          orig.y + (Math.random() - 0.5) * 20,
          Math.cos(exhaustAngle + spread) * spd - baseVx * 0.25,
          Math.sin(exhaustAngle + spread) * spd + 15,
          5.2 + Math.random() * 2.8,
          0.78 + Math.random() * 0.45,
          (i % 3 === 0) ? '#F5C451' : '#FAF6EC',
          'angel_feather',
          '#FFFBEB'
        );
      }
      const moteCount = mode === 'juke' ? 7 : 5;
      for (let i = 0; i < moteCount; i++) {
        const spread = (Math.random() - 0.5) * 1.8;
        const spd = 40 + Math.random() * 110;
        spawnCosmeticParticle(
          orig.x + (Math.random() - 0.5) * 30,
          orig.y + (Math.random() - 0.5) * 24,
          Math.cos(exhaustAngle + spread) * spd,
          Math.sin(exhaustAngle + spread) * spd,
          3.4 + Math.random() * 2.8,
          0.42 + Math.random() * 0.28,
          (i % 2 === 0) ? '#FFFBEB' : '#F5C451',
          'angel_mote',
          '#FFFFFF'
        );
      }
      return;
    }

    if (mode === 'turbo_stream') {
      // Gestwy strumien gwiezdnego pylu i pior przy turbo-locie 360
      if (Math.random() < 0.72) {
        const spd = 95 + Math.random() * 85;
        const sp = (Math.random() - 0.5) * 0.65;
        spawnCosmeticParticle(
          orig.x + (Math.random() - 0.5) * 22,
          orig.y + (Math.random() - 0.5) * 18,
          Math.cos(exhaustAngle + sp) * spd,
          Math.sin(exhaustAngle + sp) * spd,
          3.6 + Math.random() * 2.8,
          0.36 + Math.random() * 0.22,
          (Math.random() < 0.48) ? '#FFFBEB' : '#F5C451',
          'angel_mote',
          '#FFFFFF'
        );
      }
      if (Math.random() < 0.44) {
        const spd = 50 + Math.random() * 65;
        const sp = (Math.random() - 0.5) * 0.9;
        spawnCosmeticParticle(
          orig.x + (Math.random() - 0.5) * 26,
          orig.y + (Math.random() - 0.5) * 20,
          Math.cos(exhaustAngle + sp) * spd,
          Math.sin(exhaustAngle + sp) * spd,
          4.8 + Math.random() * 2.4,
          0.75 + Math.random() * 0.4,
          (Math.random() < 0.35) ? '#F5C451' : '#FAF6EC',
          'angel_feather',
          '#FFFFFF'
        );
      }
      return;
    }

    // Ciagly lot: delikatne iskierki swiatla + pojedyncze piora (glowne wybuchy ida z rytmu machniec!)
    if (Math.random() < 0.45) {
      spawnCosmeticParticle(
        orig.x - orig.fDir * (4 + Math.random() * 18) + (Math.random() - 0.5) * 14,
        orig.y + (Math.random() - 0.5) * 18,
        (Math.random() - 0.5) * 34 - baseVx * 0.15,
        28 + Math.random() * 44,
        2.8 + Math.random() * 2.4,
        0.38 + Math.random() * 0.26,
        (Math.random() < 0.42) ? '#FFFBEB' : '#F5C451',
        'angel_mote',
        '#FFFFFF'
      );
    }
    return;
  }

  // OBSIDIAN CYBER WINGS: stopione igly plazmy, odlamki obsydianu z bursztynowa krawedzia, fale uderzeniowe
  if (mode === 'ignite' || mode === 'juke' || mode === 'turbo_ignite') {
    spawnCosmeticParticle(
      orig.cx, orig.cy + 12,
      exCos * 45, exSin * 45 + 16,
      mode === 'juke' ? 28 : 22,
      0.30,
      '#FF5C18',
      'obsidian_ring',
      '#FACC15',
      exhaustAngle
    );
    const streakCount = mode === 'juke' ? 7 : 5;
    for (let i = 0; i < streakCount; i++) {
      const sp = (Math.random() - 0.5) * 0.9;
      const ang = exhaustAngle + sp;
      const spd = 120 + Math.random() * 115;
      spawnCosmeticParticle(
        orig.x + (Math.random() - 0.5) * 24,
        orig.y + (Math.random() - 0.5) * 18,
        Math.cos(ang) * spd,
        Math.sin(ang) * spd,
        7.5 + Math.random() * 5.0,
        0.24 + Math.random() * 0.16,
        (i % 2 === 0) ? '#FF5C18' : '#FACC15',
        'obsidian_streak',
        '#FFFBEB',
        ang
      );
    }
    const shardCount = mode === 'juke' ? 5 : 3;
    for (let i = 0; i < shardCount; i++) {
      const sp = (Math.random() - 0.5) * 1.3;
      const spd = 65 + Math.random() * 80;
      spawnCosmeticParticle(
        orig.x + (Math.random() - 0.5) * 22,
        orig.y + (Math.random() - 0.5) * 18,
        Math.cos(exhaustAngle + sp) * spd,
        Math.sin(exhaustAngle + sp) * spd,
        4.2 + Math.random() * 2.2,
        0.52 + Math.random() * 0.30,
        '#161B26',
        'obsidian_shard',
        '#FF8A00'
      );
    }
    return;
  }

  if (mode === 'turbo_stream') {
    const sp = (Math.random() - 0.5) * 0.45;
    const ang = exhaustAngle + sp;
    const spd = 145 + Math.random() * 95;
    spawnCosmeticParticle(
      orig.x + (Math.random() - 0.5) * 18,
      orig.y + (Math.random() - 0.5) * 16,
      Math.cos(ang) * spd,
      Math.sin(ang) * spd,
      8.0 + Math.random() * 4.5,
      0.22 + Math.random() * 0.14,
      (Math.random() < 0.5) ? '#FF5C18' : '#FF8A00',
      'obsidian_streak',
      '#FFFBEB',
      ang
    );
    if (Math.random() < 0.45) {
      spawnCosmeticParticle(
        orig.x + (Math.random() - 0.5) * 22,
        orig.y + (Math.random() - 0.5) * 18,
        Math.cos(ang) * (spd * 0.55),
        Math.sin(ang) * (spd * 0.55),
        3.8 + Math.random() * 2.0,
        0.48 + Math.random() * 0.25,
        '#161B26',
        'obsidian_shard',
        '#FACC15'
      );
    }
    return;
  }

  // Ciagly lot: rozgrzane iskry i igly plazmy z kanalow ostrzy
  if (Math.random() < 0.55) {
    const sp = (Math.random() - 0.5) * 0.65;
    const ang = exhaustAngle + sp;
    const spd = 95 + Math.random() * 80;
    spawnCosmeticParticle(
      orig.x - orig.fDir * (4 + Math.random() * 18),
      orig.y + (Math.random() - 0.5) * 16,
      Math.cos(ang) * spd - baseVx * 0.15,
      Math.sin(ang) * spd + 10,
      6.2 + Math.random() * 3.8,
      0.20 + Math.random() * 0.14,
      (Math.random() < 0.48) ? '#FF5C18' : '#FF8A00',
      'obsidian_streak',
      '#FFFBEB',
      ang
    );
  }
  if (Math.random() < 0.35) {
    spawnCosmeticParticle(
      orig.x + (Math.random() - 0.5) * 22,
      orig.y + (Math.random() - 0.5) * 14,
      (Math.random() - 0.5) * 52,
      -10 + Math.random() * 38,
      2.6 + Math.random() * 1.8,
      0.42 + Math.random() * 0.26,
      '#FACC15',
      'obsidian_ember',
      '#FFFBEB'
    );
  }
}

/**
 * Podmuch pod skrzydlami przy niskim locie nad platforma (zamiast szarego dymu jetpacka).
 */
export function emitWingGroundWash(cx, floorY, skinId, power = 1.0) {
  if (!VALID_WING_SKINS[skinId]) return;
  const pScale = clamp(power || 1.0, 0.6, 1.6);
  if (skinId === 'angel_wings') {
    spawnCosmeticParticle(
      cx, floorY - 3,
      0, -4,
      20 * pScale,
      0.32,
      '#F5C451',
      'angel_ring',
      '#FFFBEB',
      0
    );
    for (let i = 0; i < 2; i++) {
      const side = i === 0 ? -1 : 1;
      spawnCosmeticParticle(
        cx + side * (8 + Math.random() * 14),
        floorY - 4,
        side * (48 + Math.random() * 55) * pScale,
        -18 - Math.random() * 26,
        4.6 + Math.random() * 2.0,
        0.62 + Math.random() * 0.28,
        (Math.random() < 0.4) ? '#F5C451' : '#FAF6EC',
        'angel_feather',
        '#FFFFFF'
      );
    }
  } else {
    spawnCosmeticParticle(
      cx, floorY - 3,
      0, -4,
      20 * pScale,
      0.28,
      '#FF5C18',
      'obsidian_ring',
      '#FACC15',
      0
    );
    for (let i = 0; i < 3; i++) {
      const side = (i % 2 === 0) ? -1 : 1;
      spawnCosmeticParticle(
        cx + side * (6 + Math.random() * 16),
        floorY - 4,
        side * (65 + Math.random() * 68) * pScale,
        -22 - Math.random() * 34,
        2.8 + Math.random() * 1.8,
        0.38 + Math.random() * 0.22,
        (i === 0) ? '#FACC15' : '#FF5C18',
        'obsidian_ember',
        '#FFFBEB'
      );
    }
  }
}

function emitWingDownstrokeBurst(p, skinId, fDir, intensity = 1.0) {
  if (!p || p._isCreatorPreview || p._isLobbyPreview) return;
  const orig = getWingWorldOrigin(p);
  const tipX = orig.x - fDir * 22;
  const tipY = orig.y - 4;

  if (skinId === 'angel_wings') {
    spawnCosmeticParticle(
      orig.cx - fDir * 6, orig.cy + 16,
      -fDir * 12, 26,
      19 * intensity,
      0.34,
      '#F5C451',
      'angel_ring',
      '#FFFBEB',
      0
    );
    const count = intensity > 1.1 ? 4 : 3;
    for (let i = 0; i < count; i++) {
      spawnCosmeticParticle(
        tipX + (Math.random() - 0.5) * 24,
        tipY + (Math.random() - 0.5) * 16,
        -fDir * (24 + Math.random() * 48) + (Math.random() - 0.5) * 32,
        42 + Math.random() * 58,
        5.0 + Math.random() * 2.6,
        0.82 + Math.random() * 0.45,
        (i === 0) ? '#F5C451' : '#FAF6EC',
        'angel_feather',
        '#FFFFFF'
      );
    }
    for (let i = 0; i < 3; i++) {
      spawnCosmeticParticle(
        tipX + (Math.random() - 0.5) * 28,
        tipY + (Math.random() - 0.5) * 18,
        -fDir * (18 + Math.random() * 38) + (Math.random() - 0.5) * 26,
        28 + Math.random() * 52,
        3.2 + Math.random() * 2.4,
        0.44 + Math.random() * 0.28,
        (i % 2 === 0) ? '#FFFBEB' : '#F5C451',
        'angel_mote',
        '#FFFFFF'
      );
    }
  } else {
    spawnCosmeticParticle(
      orig.cx - fDir * 6, orig.cy + 14,
      -fDir * 18, 30,
      19 * intensity,
      0.28,
      '#FF5C18',
      'obsidian_ring',
      '#FACC15',
      0
    );
    for (let i = 0; i < 3; i++) {
      const ang = Math.PI * 0.5 + fDir * (0.32 + Math.random() * 0.45);
      const spd = 110 + Math.random() * 85;
      spawnCosmeticParticle(
        tipX + (Math.random() - 0.5) * 22,
        tipY + (Math.random() - 0.5) * 14,
        Math.cos(ang) * spd,
        Math.sin(ang) * spd,
        7.2 + Math.random() * 4.0,
        0.22 + Math.random() * 0.14,
        (i === 0) ? '#FACC15' : '#FF5C18',
        'obsidian_streak',
        '#FFFBEB',
        ang
      );
    }
    for (let i = 0; i < 2; i++) {
      spawnCosmeticParticle(
        tipX + (Math.random() - 0.5) * 22,
        tipY + (Math.random() - 0.5) * 16,
        -fDir * (30 + Math.random() * 45) + (Math.random() - 0.5) * 30,
        38 + Math.random() * 52,
        4.0 + Math.random() * 2.0,
        0.54 + Math.random() * 0.28,
        '#161B26',
        'obsidian_shard',
        '#FF8A00'
      );
    }
  }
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
  if (st.lastMs === nowMs) {
    return st;
  }
  const dt = (st.lastMs > 0)
    ? clamp((nowMs - st.lastMs) * 0.001, 0.001, 0.05)
    : 0.016;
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

  // Impulsy przejsc fizycznych (wybicie, zaplon, ladowanie)
  if (st.prevOnGround && !isGrounded) {
    // Wybicie w gore: skrzydla gwaltownie sie otwieraja
    st.pitchVel += 5.4;
    st.spreadXVel += 3.2;
    st.spreadYVel += 1.6;
    emitWingDownstrokeBurst(p, skinId, fDir, 0.9);
  } else if (!st.prevOnGround && isGrounded) {
    // Ladowanie: wyrazne zlozenie skrzydel z bezwladnoscia i opadnieciem kilku pior/iskier
    st.pitchVel -= 4.8;
    st.spreadXVel -= 2.4;
    if (!p._isCreatorPreview && !p._isLobbyPreview) {
      const orig = getWingWorldOrigin(p);
      for (let i = 0; i < 2; i++) {
        if (skinId === 'angel_wings') {
          spawnCosmeticParticle(
            orig.x + (Math.random() - 0.5) * 20, orig.y + 4,
            (Math.random() - 0.5) * 36, -12 - Math.random() * 18,
            4.5 + Math.random() * 1.8, 0.72 + Math.random() * 0.3,
            (i === 0) ? '#F5C451' : '#FAF6EC', 'angel_feather', '#FFFFFF'
          );
        } else {
          spawnCosmeticParticle(
            orig.x + (Math.random() - 0.5) * 20, orig.y + 4,
            (Math.random() - 0.5) * 44, -14 - Math.random() * 22,
            3.6 + Math.random() * 1.8, 0.45 + Math.random() * 0.22,
            '#161B26', 'obsidian_shard', '#FF8A00'
          );
        }
      }
    }
  }

  if (!st.prevThrusting && isThrusting) {
    // Moment odpalenia lotu: mocny rozmach w gore i pelna rozpietosc
    st.pitchVel += 4.6;
    st.spreadXVel += 2.8;
    st.flapPhase = 0.6; // Start w fazie wznoszenia tuz przed uderzeniem w dol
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
    // Asymetryczna krzywa machniecia: szybsze, szersze uderzenie w dol (power-stroke), smukly powrot w gore
    const stroke = s >= 0 ? Math.pow(s, 0.80) : -Math.pow(-s, 1.32);

    // Wykrycie szczytu uderzenia w dol (przejscie c < 0 i s przecina 0 w dol) -> zsynchronizowany wyrzut pior/iskier!
    const curSign = s >= 0 ? 1 : -1;
    if (st.prevStrokeSign > 0 && curSign < 0) {
      emitWingDownstrokeBurst(p, skinId, fDir, isTurbo ? 1.25 : 1.0);
    }
    st.prevStrokeSign = curSign;

    if (isTurbo) {
      // Lot 360 Iron Man: skrzydla aerodynamicznie odchylone do tylu z szybkim drzeniem od ciagu
      const flutter = Math.sin(st.flapPhase * 1.35) * 0.19;
      targetPitch = -0.34 + flutter;
      targetSpreadX = 1.06 + Math.cos(st.flapPhase) * 0.08;
      targetSpreadY = 0.96 - flutter * 0.22;
      targetGlow = 1.25;
    } else if (isJuking) {
      // Zryw powietrzny: agresywne szeroko rozpostarte uderzenie
      targetPitch = -0.42 + stroke * 0.34;
      targetSpreadX = 1.18;
      targetSpreadY = 1.08;
      targetGlow = 1.35;
    } else {
      // Standardowy lot i unoszenie: pelne, zamaszyste, naturalne machanie skrzydlami
      const aeroSweep = clamp(forwardSpeed * 0.025, -0.14, 0.22);
      targetPitch = 0.06 + stroke * 0.48 - aeroSweep;
      // Na uderzeniu w dol (c < 0) rozpietosc sie rozszerza, przy podnoszeniu lekko sklada tnac powietrze
      targetSpreadX = 1.02 + (-c) * 0.16;
      targetSpreadY = 1.00 + (-stroke) * 0.10;
      targetGlow = 0.72 + Math.max(0, -stroke) * 0.42;
    }
  } else if (isFalling) {
    // Szybowanie / swobodny spadek: skrzydla lapia powietrze w ksztalcie litery V i lekko drza na wietrze
    const fallDrag = clamp(vy * 0.045, -0.12, 0.38);
    const windBuffet = Math.sin(timeSec * 14.5 + (p.x || 0) * 0.02) * (0.04 + Math.max(0, vy) * 0.008);
    const glideSway = Math.sin(timeSec * 3.8) * 0.05;
    targetPitch = 0.16 + fallDrag + glideSway + windBuffet;
    targetSpreadX = 1.02 + Math.min(0.10, Math.max(0, vy) * 0.012);
    targetSpreadY = 0.96 - windBuffet * 0.35;
    targetGlow = 0.15;

    // Sporadyczne gubienie pojedynczego piora / iskry podczas szybowania
    if (!p._isCreatorPreview && !p._isLobbyPreview && Math.random() < 0.05) {
      const orig = getWingWorldOrigin(p);
      if (skinId === 'angel_wings') {
        spawnCosmeticParticle(
          orig.x - fDir * 14, orig.y - 6,
          -fDir * 16 + (Math.random() - 0.5) * 20, 12 + Math.random() * 18,
          4.4 + Math.random() * 1.8, 0.9 + Math.random() * 0.35,
          '#FAF6EC', 'angel_feather', '#FFFFFF'
        );
      } else {
        spawnCosmeticParticle(
          orig.x - fDir * 14, orig.y - 4,
          -fDir * 20 + (Math.random() - 0.5) * 24, 14 + Math.random() * 20,
          2.4 + Math.random() * 1.4, 0.45 + Math.random() * 0.2,
          '#FF8A00', 'obsidian_ember', '#FFFBEB'
        );
      }
    }
  } else {
    // Na ziemi: zlozone w dol wzdluz plecow z oddechem oraz dynamicznym bujaniem podczas biegu
    const breath = Math.sin(timeSec * 2.2);
    const runRatio = clamp(speedX / 6.0, 0, 1);
    const runBounce = runRatio > 0.06 ? Math.sin(timeSec * 13.5) * 0.12 * runRatio : 0;
    const runSweep = clamp(forwardSpeed * 0.026, -0.10, 0.20);
    targetPitch = -0.58 + breath * 0.035 - runSweep + runBounce;
    targetSpreadX = 0.72 + breath * 0.022 + runRatio * 0.07;
    targetSpreadY = 0.78 + breath * 0.02 - runBounce * 0.25;
    targetGlow = 0;
  }

  // Stabilne calkowanie sprezysto-tlumiace (sub-stepped przy dluzszych klatkach)
  const stiffness = isThrusting ? 185 : 96;
  const damping = isThrusting ? 14.5 : 10.8;
  const steps = dt > 0.022 ? 2 : 1;
  const h = dt / steps;
  for (let i = 0; i < steps; i++) {
    const accP = (targetPitch - st.pitch) * stiffness - st.pitchVel * damping;
    st.pitchVel += accP * h;
    st.pitch += st.pitchVel * h;

    const accX = (targetSpreadX - st.spreadX) * stiffness - st.spreadXVel * damping;
    st.spreadXVel += accX * h;
    st.spreadX += st.spreadXVel * h;

    const accY = (targetSpreadY - st.spreadY) * stiffness - st.spreadYVel * damping;
    st.spreadYVel += accY * h;
    st.spreadY += st.spreadYVel * h;
  }

  st.pitch = clamp(st.pitch, -1.05, 0.92);
  st.spreadX = clamp(st.spreadX, 0.48, 1.32);
  st.spreadY = clamp(st.spreadY, 0.56, 1.24);

  // Opoznienie tylnego skrzydla dla zywej glebi 2.5D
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
    // Swietlista zloto-biala aura wzdluz wachlarza pior pulsujaca z rytmem machniec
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
  } else {
    // Wektorowy ciag stopionej plazmy z reaktora i kanalow ostrzy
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
      const drawW = 54;
      const drawH = 50.4;
      ctx.drawImage(src, -drawW * 0.93, -drawH * 0.74, drawW, drawH);
    } else {
      const drawW = 51;
      const drawH = 53.5;
      ctx.drawImage(src, -drawW * 0.92, -drawH * 0.65, drawW, drawH);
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

/**
 * Rysuje DALSZE (tylne) skrzydlo ZA tulowiem z naturalnym opoznieniem fizyki 2.5D.
 */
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

/**
 * Rysuje przednie skrzydlo z fizyka spring-damper oraz uprzaz na plecach postaci.
 */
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

/**
 * Rysuje malarskie zlote skrzydlo Hermesa przy kostce oraz smuge predkosci.
 */
export function drawHermesAnkleWings(ctx, v, isFrontLeg = true) {
  if (!ctx || !v || v.bootsSkin !== 'hermes_boots') return;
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

  ctx.rotate(flutter - (isDash ? 0.20 : 0.06));
  const entry = getCosmeticSpriteEntry('hermes_boots');
  if (entry && entry.ready && entry.img) {
    const src = (!isFrontLeg && entry.darkCanvas) ? entry.darkCanvas : entry.img;
    const drawW = 20.5;
    const drawH = 14.6;
    ctx.drawImage(src, -drawW * 0.84, -drawH * 0.78, drawW, drawH);
  } else {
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

    const progress = pt.life / pt.maxLife;
    const alpha = Math.max(0, 1 - progress);
    const kind = pt.kind;

    // Fizyka ruchu zalezna od typu czasteczki
    if (kind === 'angel_feather') {
      // Realistyczne kolysanie i opor powietrza opadajacego piora
      const sway = Math.sin(pt.life * 8.2 + pt.seed);
      pt.vx = pt.vx * Math.pow(0.18, dt) + sway * 26 * dt;
      pt.vy = pt.vy * Math.pow(0.24, dt) + 28 * dt;
      pt.x += pt.vx * dt;
      pt.y += pt.vy * dt;
      pt.angle = sway * 0.65;
    } else if (kind === 'angel_ring' || kind === 'obsidian_ring') {
      pt.x += pt.vx * dt;
      pt.y += pt.vy * dt;
      pt.vx *= Math.pow(0.25, dt);
      pt.vy *= Math.pow(0.25, dt);
    } else if (kind === 'obsidian_shard') {
      pt.vy += 120 * dt;
      pt.vx *= Math.pow(0.55, dt);
      pt.x += pt.vx * dt;
      pt.y += pt.vy * dt;
      pt.angle += pt.vAngle * dt;
    } else if (kind === 'obsidian_ember') {
      // Gorace iskry unoszace sie lekko z pradem termicznym
      pt.vx += Math.sin(pt.life * 14 + pt.seed) * 45 * dt;
      pt.vy -= 42 * dt;
      pt.x += pt.vx * dt;
      pt.y += pt.vy * dt;
    } else if (kind === 'obsidian_streak') {
      pt.x += pt.vx * dt;
      pt.y += pt.vy * dt;
      pt.vx *= Math.pow(0.42, dt);
      pt.vy *= Math.pow(0.42, dt);
    } else if (kind === 'angel_mote') {
      pt.vx *= Math.pow(0.32, dt);
      pt.vy = pt.vy * Math.pow(0.35, dt) - 10 * dt;
      pt.x += pt.vx * dt;
      pt.y += pt.vy * dt;
    } else {
      pt.x += pt.vx * dt;
      pt.y += pt.vy * dt;
      if (kind === 'phoenix_feather') {
        pt.vx *= 0.96;
        pt.angle += pt.vAngle * dt;
      }
    }

    // Rysowanie z gwarancja czystego globalCompositeOperation
    if (kind === 'angel_feather') {
      ctx.globalCompositeOperation = 'source-over';
      ctx.globalAlpha = Math.min(1, alpha * 1.25);
      ctx.save();
      ctx.translate(pt.x, pt.y);
      ctx.rotate(pt.angle);
      const s = pt.size;
      ctx.fillStyle = pt.color;
      ctx.strokeStyle = '#222733';
      ctx.lineWidth = 0.65;
      ctx.beginPath();
      ctx.moveTo(-s * 1.4, 0.2);
      ctx.quadraticCurveTo(-s * 0.2, -s * 0.68, s * 1.45, -0.3);
      ctx.quadraticCurveTo(s * 0.1, s * 0.56, -s * 1.4, 0.2);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      // Stosina piora (quill)
      ctx.strokeStyle = pt.coreColor;
      ctx.lineWidth = 0.7;
      ctx.beginPath();
      ctx.moveTo(-s * 1.1, 0.1);
      ctx.quadraticCurveTo(0, -0.1, s * 1.15, -0.2);
      ctx.stroke();
      ctx.restore();
    } else if (kind === 'angel_mote') {
      // 4-ramienna gwiezdna iskra swiatla
      ctx.globalCompositeOperation = 'lighter';
      const twinkle = 0.62 + 0.38 * Math.sin(pt.life * 22 + pt.seed);
      const s = pt.size * twinkle * (0.45 + alpha * 0.65);
      ctx.globalAlpha = alpha * 0.92;
      ctx.fillStyle = pt.color;
      ctx.beginPath();
      ctx.moveTo(pt.x, pt.y - s * 1.45);
      ctx.lineTo(pt.x + s * 0.36, pt.y - s * 0.36);
      ctx.lineTo(pt.x + s * 1.45, pt.y);
      ctx.lineTo(pt.x + s * 0.36, pt.y + s * 0.36);
      ctx.lineTo(pt.x, pt.y + s * 1.45);
      ctx.lineTo(pt.x - s * 0.36, pt.y + s * 0.36);
      ctx.lineTo(pt.x - s * 1.45, pt.y);
      ctx.lineTo(pt.x - s * 0.36, pt.y - s * 0.36);
      ctx.closePath();
      ctx.fill();
    } else if (kind === 'angel_ring' || kind === 'obsidian_ring') {
      ctx.globalCompositeOperation = 'lighter';
      const rx = pt.size * (0.55 + progress * 1.65);
      const ry = rx * 0.28;
      ctx.globalAlpha = alpha * 0.62;
      ctx.strokeStyle = pt.color;
      ctx.lineWidth = Math.max(0.7, (1 - progress) * 2.4);
      ctx.beginPath();
      ctx.ellipse(pt.x, pt.y, rx, ry, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.globalAlpha = alpha * 0.45;
      ctx.strokeStyle = pt.coreColor;
      ctx.lineWidth = Math.max(0.5, (1 - progress) * 1.1);
      ctx.beginPath();
      ctx.ellipse(pt.x, pt.y, rx * 0.78, ry * 0.78, 0, 0, Math.PI * 2);
      ctx.stroke();
    } else if (kind === 'obsidian_streak') {
      ctx.globalCompositeOperation = 'lighter';
      const len = pt.size * (0.55 + alpha * 0.75);
      const w = 1.6 * (0.4 + alpha * 0.6);
      ctx.globalAlpha = alpha * 0.92;
      ctx.save();
      ctx.translate(pt.x, pt.y);
      ctx.rotate(pt.angle);
      ctx.fillStyle = pt.color;
      ctx.beginPath();
      ctx.moveTo(len, 0);
      ctx.lineTo(-len * 0.85, -w);
      ctx.lineTo(-len * 1.1, 0);
      ctx.lineTo(-len * 0.85, w);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = pt.coreColor;
      ctx.beginPath();
      ctx.moveTo(len * 0.65, 0);
      ctx.lineTo(-len * 0.4, -w * 0.45);
      ctx.lineTo(-len * 0.4, w * 0.45);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    } else if (kind === 'obsidian_shard') {
      ctx.globalCompositeOperation = 'source-over';
      ctx.globalAlpha = Math.min(1, alpha * 1.2);
      const s = pt.size;
      ctx.save();
      ctx.translate(pt.x, pt.y);
      ctx.rotate(pt.angle);
      ctx.fillStyle = pt.color;
      ctx.strokeStyle = pt.coreColor;
      ctx.lineWidth = 0.9;
      ctx.beginPath();
      ctx.moveTo(-s, -s * 0.35);
      ctx.lineTo(s * 0.2, -s * 0.65);
      ctx.lineTo(s, s * 0.15);
      ctx.lineTo(-s * 0.3, s * 0.65);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    } else if (kind === 'obsidian_ember') {
      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = alpha * 0.95;
      const s = pt.size * (0.5 + alpha * 0.5);
      ctx.fillStyle = pt.color;
      ctx.beginPath();
      ctx.moveTo(pt.x, pt.y - s * 1.15);
      ctx.lineTo(pt.x + s * 0.7, pt.y);
      ctx.lineTo(pt.x, pt.y + s * 1.15);
      ctx.lineTo(pt.x - s * 0.7, pt.y);
      ctx.closePath();
      ctx.fill();
    } else if (kind === 'phoenix_feather') {
      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = alpha;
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
    } else if (kind === 'phoenix_flame') {
      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = alpha;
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
    } else {
      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = alpha;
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
