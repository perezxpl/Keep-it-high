// =========================================================================
// PLAYER/RENDERER/KILLEFFECTS.JS - LEGENDARNE EFEKTY ELIMINACJI (60 FPS POOL)
// killfx_8bit (Taktyczny Rozpad 8-Bit z sylwetki), killfx_cards (Talia Kart 3D)
// ZERO shadowBlur, ZERO clip(), ZERO alokacji obiektow w petli draw/update
// =========================================================================

import { isValidKillFxSkin } from '../../shop/catalog.js';
import { findPlatformLandingY } from '../../particles/particleCollisions.js';
import { playKillEffectSound } from './killEffectAudio.js';

const MAX_ACTIVE_EFFECTS = 14;
const MAX_POOL_PARTICLES = 384;

const KIND_8BIT_PIXEL = 1;
const KIND_CARD = 2;
const KIND_CARD_GOLD_ACE = 3;

// Surowa paleta taktyczna MAD OPS: ~60% pancerz/ubior, ~40% krew
const ARMOR_PIXEL_COLORS = ['#12161E', '#262F3F', '#475569', '#CBD5E1'];
const BLOOD_PIXEL_COLORS = ['#7F1D1D', '#B91C1C', '#DC2626'];
const PIXEL_COLOR_TABLE = [
  '#12161E', // 0: ciemny grafit
  '#262F3F', // 1: stal
  '#475569', // 2: popiel
  '#CBD5E1', // 3: jasny odblask pancerza
  '#7F1D1D', // 4: ciemny karmazyn
  '#B91C1C', // 5: gleboka czerwien
  '#DC2626'  // 6: ostra czerwien
];

const SHATTER_HOLD_SEC = 0.055;

function createEffectSlot() {
  return {
    active: false,
    type: '',
    x: 0,
    y: 0,
    age: 0,
    duration: 0.90,
    scale: 1,
    isHeadshot: false,
    flashFrames: 0
  };
}

function createParticleSlot() {
  return {
    active: false,
    kind: 0,
    x: 0,
    y: 0,
    vx: 0,
    vy: 0,
    age: 0,
    life: 0.9,
    delay: 0,
    size: 4,
    rot: 0,
    vRot: 0,
    flipAngle: 0,
    vFlip: 0,
    swayPhase: 0,
    swayFreq: 0,
    swayAmp: 0,
    bounce: 0.42,
    bounces: 0,
    grounded: false,
    colorHex: '#262F3F',
    jitterSign: 1,
    isRedSuit: true
  };
}

const _effectPool = Array.from({ length: MAX_ACTIVE_EFFECTS }, createEffectSlot);
const _particlePool = Array.from({ length: MAX_POOL_PARTICLES }, createParticleSlot);

export const killEffectsState = {
  activeEffectCount: 0,
  activeParticleCount: 0,
  lastGroundY: 1000
};

function acquireEffectSlot() {
  let oldestIdx = 0;
  let maxAge = -1;
  for (let i = 0; i < MAX_ACTIVE_EFFECTS; i++) {
    if (!_effectPool[i].active) return _effectPool[i];
    if (_effectPool[i].age > maxAge) {
      maxAge = _effectPool[i].age;
      oldestIdx = i;
    }
  }
  return _effectPool[oldestIdx];
}

function acquireParticleSlot() {
  let oldestIdx = 0;
  let maxRatio = -1;
  for (let i = 0; i < MAX_POOL_PARTICLES; i++) {
    if (!_particlePool[i].active) return _particlePool[i];
    const r = _particlePool[i].age / (_particlePool[i].life || 1);
    if (r > maxRatio) {
      maxRatio = r;
      oldestIdx = i;
    }
  }
  return _particlePool[oldestIdx];
}

function pickArmorPixelColor(customArmorColor) {
  const r = Math.random();
  if (customArmorColor && r < 0.36) return customArmorColor;
  if (r < 0.36) return ARMOR_PIXEL_COLORS[0];
  if (r < 0.72) return ARMOR_PIXEL_COLORS[1];
  if (r < 0.92) return ARMOR_PIXEL_COLORS[2];
  return ARMOR_PIXEL_COLORS[3];
}

function pickBloodPixelColor() {
  const r = Math.random();
  if (r < 0.34) return BLOOD_PIXEL_COLORS[0];
  if (r < 0.72) return BLOOD_PIXEL_COLORS[1];
  return BLOOD_PIXEL_COLORS[2];
}

function spawn8BitParticles(cx, cy, isHeadshot, customArmorColor) {
  // 86-92 pikseli na zwykly frag, 112-115 na headshot
  const totalCount = isHeadshot ? 114 : 90;
  const headCount = isHeadshot ? 34 : 16;
  const torsoCount = isHeadshot ? 52 : 48;
  const legsCount = totalCount - headCount - torsoCount;

  for (let i = 0; i < totalCount; i++) {
    const p = acquireParticleSlot();
    p.active = true;
    p.kind = KIND_8BIT_PIXEL;
    p.age = 0;
    p.delay = SHATTER_HOLD_SEC;
    p.size = 3 + ((i * 7 + (Math.random() * 4 | 0)) % 4); // 3x3 do 6x6 px
    p.rot = 0;
    p.vRot = 0;
    p.flipAngle = 0;
    p.vFlip = 0;
    p.bounce = 0.30 + Math.random() * 0.25;
    p.bounces = 0;
    p.grounded = false;
    p.jitterSign = (i % 2 === 0) ? 1 : -1;

    let ox = 0;
    let oy = 0;
    let isBlood = false;
    let speedMul = 1.0;

    if (i < headCount) {
      // Strefa glowy: wysoko nad srodkiem tulowia
      ox = (Math.random() - 0.5) * 15;
      oy = -28 + Math.random() * 14;
      isBlood = Math.random() < (isHeadshot ? 0.68 : 0.48);
      speedMul = isHeadshot ? 1.48 : 1.12;
      p.vx = (ox * 9.5 + (Math.random() - 0.5) * 195) * speedMul;
      p.vy = (-95 - Math.random() * 165) * speedMul;
    } else if (i < headCount + torsoCount) {
      // Strefa tulowia: szeroki korpus, wiecej krwi w centrum, pancerz na bokach
      ox = (Math.random() - 0.5) * 26;
      oy = -13 + Math.random() * 25;
      const centralness = 1 - Math.min(1, Math.abs(ox) / 14);
      isBlood = Math.random() < (0.24 + centralness * 0.42);
      speedMul = isHeadshot ? 1.16 : 1.0;
      p.vx = (ox * 7.8 + (Math.random() - 0.5) * 160) * speedMul;
      p.vy = (-45 - Math.random() * 130 + oy * 1.4) * speedMul;
    } else {
      // Strefa nog: dwie waskie kolumny ponizej tulowia (glownie ciemny pancerz)
      const side = (i % 2 === 0) ? -1 : 1;
      ox = side * (3 + Math.random() * 7);
      oy = 12 + Math.random() * 22;
      isBlood = Math.random() < 0.18;
      p.vx = ox * 6.0 + (Math.random() - 0.5) * 105;
      p.vy = -25 - Math.random() * 75;
    }

    p.x = cx + ox;
    p.y = cy + oy;
    p.life = 0.72 + Math.random() * 0.22; // 720-940 ms (lacznie z faza 1)
    p.colorHex = isBlood ? pickBloodPixelColor() : pickArmorPixelColor(customArmorColor);
  }
}

function spawnCardsParticles(cx, cy, scale, isHeadshot) {
  const count = isHeadshot ? 22 : 19;
  const fanSpread = isHeadshot ? 1.24 : 1.0;

  for (let i = 0; i < count; i++) {
    const p = acquireParticleSlot();
    const ang = (i / count) * Math.PI * 2 + (Math.random() - 0.5) * 0.28;
    const speed = (135 + Math.random() * 175) * fanSpread * (0.92 + 0.08 * scale);
    p.active = true;
    p.kind = KIND_CARD;
    p.x = cx + (Math.random() - 0.5) * 14;
    p.y = cy + (Math.random() - 0.5) * 18;
    p.vx = Math.cos(ang) * speed;
    p.vy = Math.sin(ang) * speed - 68 * fanSpread;
    p.age = 0;
    p.delay = 0;
    p.life = 0.68 + Math.random() * 0.18;
    p.size = 1.0 * (0.94 + 0.10 * scale);
    p.rot = (Math.random() - 0.5) * Math.PI;
    p.vRot = (Math.random() < 0.5 ? -1 : 1) * (3.2 + Math.random() * 4.5);
    p.flipAngle = Math.random() * Math.PI * 2;
    p.vFlip = (Math.random() < 0.5 ? -1 : 1) * (7.5 + Math.random() * 6.5);
    p.swayPhase = Math.random() * Math.PI * 2;
    p.swayFreq = 6.5 + Math.random() * 4.5;
    p.swayAmp = 28 + Math.random() * 26;
    p.isRedSuit = (i % 2 === 0);
  }

  if (isHeadshot) {
    const aceCount = 5;
    for (let i = 0; i < aceCount; i++) {
      const p = acquireParticleSlot();
      const ang = -Math.PI * 0.85 + (i / (aceCount - 1)) * Math.PI * 0.7;
      const speed = 175 + Math.random() * 85;
      p.active = true;
      p.kind = KIND_CARD_GOLD_ACE;
      p.x = cx + (Math.random() - 0.5) * 12;
      p.y = cy - 6 + (Math.random() - 0.5) * 10;
      p.vx = Math.cos(ang) * speed;
      p.vy = Math.sin(ang) * speed - 55;
      p.age = 0;
      p.delay = 0;
      p.life = 0.78 + Math.random() * 0.12;
      p.size = 1.12;
      p.rot = (Math.random() - 0.5) * 1.4;
      p.vRot = (Math.random() < 0.5 ? -1 : 1) * (4.0 + Math.random() * 3.5);
      p.flipAngle = i * 0.7;
      p.vFlip = 9.5 + Math.random() * 4.5;
      p.swayPhase = i * 1.1;
      p.swayFreq = 7.2;
      p.swayAmp = 32;
      p.isRedSuit = true;
    }
  }
}

/**
 * Uruchamia efekt eliminacji w punkcie swiata (x, y).
 * opts: { isHeadshot?: boolean, isLocalKiller?: boolean, skipAudio?: boolean, armorColor?: string }
 */
export function triggerKillEffect(x, y, killFxId, opts = {}) {
  if (!isValidKillFxSkin(killFxId)) return false;
  if (typeof x !== 'number' || typeof y !== 'number' || !Number.isFinite(x) || !Number.isFinite(y)) return false;

  const isHeadshot = Boolean(opts.isHeadshot);
  const scale = isHeadshot ? 1.24 : 1.0;

  const slot = acquireEffectSlot();
  slot.active = true;
  slot.type = killFxId;
  slot.x = x;
  slot.y = y;
  slot.age = 0;
  slot.scale = scale;
  slot.isHeadshot = isHeadshot;
  slot.flashFrames = 1;

  if (killFxId === 'killfx_8bit') {
    slot.duration = 0.94;
    const customArmor = (typeof opts.armorColor === 'string' && opts.armorColor.startsWith('#'))
      ? opts.armorColor
      : null;
    spawn8BitParticles(x, y, isHeadshot, customArmor);
  } else if (killFxId === 'killfx_cards') {
    slot.duration = 0.82;
    spawnCardsParticles(x, y, scale, isHeadshot);
  }

  if (!opts.skipAudio) {
    playKillEffectSound(killFxId, {
      x,
      y,
      isLocalKiller: Boolean(opts.isLocalKiller),
      isHeadshot
    });
  }
  return true;
}

export function clearKillEffects() {
  for (let i = 0; i < MAX_ACTIVE_EFFECTS; i++) _effectPool[i].active = false;
  for (let i = 0; i < MAX_POOL_PARTICLES; i++) _particlePool[i].active = false;
  killEffectsState.activeEffectCount = 0;
  killEffectsState.activeParticleCount = 0;
}

export function updateKillEffects(dt, groundY = null, platforms = null) {
  const safeDt = Math.min(0.05, Math.max(0.001, dt || (1 / 60)));
  if (typeof groundY === 'number' && Number.isFinite(groundY)) {
    killEffectsState.lastGroundY = groundY;
  }
  const refGroundY = killEffectsState.lastGroundY;
  const obsList = Array.isArray(platforms)
    ? platforms
    : ((typeof window !== 'undefined' && Array.isArray(window.ARENA_PLATFORMS)) ? window.ARENA_PLATFORMS : null);

  let activeEffects = 0;
  for (let i = 0; i < MAX_ACTIVE_EFFECTS; i++) {
    const e = _effectPool[i];
    if (!e.active) continue;
    e.age += safeDt;
    if (e.age >= e.duration) {
      e.active = false;
      continue;
    }
    activeEffects++;
  }

  let activeParticles = 0;
  const cardDrag = Math.exp(-safeDt * 3.8);

  for (let i = 0; i < MAX_POOL_PARTICLES; i++) {
    const p = _particlePool[i];
    if (!p.active) continue;
    p.age += safeDt;
    if (p.age >= p.life) {
      p.active = false;
      continue;
    }

    if (p.kind === KIND_8BIT_PIXEL) {
      // Faza 1 (0-55 ms): trzymanie ksztaltu sylwetki przed rozsypaniem
      if (p.age < p.delay) {
        activeParticles++;
        continue;
      }

      if (!p.grounded) {
        const prevY = p.y;
        p.vy += 690 * safeDt;
        p.x += p.vx * safeDt;
        p.y += p.vy * safeDt;

        if (p.vy > 0) {
          const halfH = p.size * 0.5;
          const floorY = findPlatformLandingY(p.x, prevY + halfH, p.y + halfH, refGroundY, obsList);
          if (floorY !== Infinity) {
            const surfaceY = floorY - halfH;
            if (p.y >= surfaceY) {
              p.y = surfaceY;
              if (p.bounces < 3 && Math.abs(p.vy) > 48) {
                p.vy = -p.vy * p.bounce;
                p.vx *= 0.68;
                p.bounces++;
              } else {
                p.vy = 0;
                p.vx *= 0.52;
                p.grounded = true;
              }
            }
          }
        }
      } else {
        p.vx *= 0.80;
        p.x += p.vx * safeDt;
      }
    } else if (p.kind === KIND_CARD || p.kind === KIND_CARD_GOLD_ACE) {
      p.vx *= cardDrag;
      p.vy = p.vy * cardDrag + 165 * safeDt;
      const swayVx = Math.sin(p.age * p.swayFreq + p.swayPhase) * p.swayAmp;
      p.x += (p.vx + swayVx) * safeDt;
      p.y += p.vy * safeDt;
      p.rot += p.vRot * safeDt;
      p.flipAngle += p.vFlip * safeDt;
    }

    activeParticles++;
  }

  killEffectsState.activeEffectCount = activeEffects;
  killEffectsState.activeParticleCount = activeParticles;
}

function draw8BitPixelFlash(ctx, x, y, isHeadshot) {
  // Ostry, 1-klatkowy bialo-stalowy blysk w centrum sylwetki
  const w = isHeadshot ? 24 : 18;
  const h = isHeadshot ? 44 : 36;
  const ix = Math.round(x - w * 0.5);
  const iy = Math.round(y - h * 0.5 - (isHeadshot ? 6 : 2));

  ctx.fillStyle = '#CBD5E1';
  ctx.fillRect(ix - 3, iy - 3, w + 6, h + 6);
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(ix, iy, w, h);
  ctx.strokeStyle = '#07090D';
  ctx.lineWidth = 1.5;
  ctx.strokeRect(ix - 3, iy - 3, w + 6, h + 6);
}

function drawHeadshotCardFlash(ctx, x, y, scale) {
  ctx.save();
  ctx.translate(x, y);
  ctx.beginPath();
  const outer = 24 * scale;
  const inner = 7 * scale;
  for (let i = 0; i < 8; i++) {
    const a = (i * Math.PI) / 4;
    const r = (i % 2 === 0) ? outer : inner;
    const px = Math.cos(a) * r;
    const py = Math.sin(a) * r;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
  ctx.fillStyle = '#FFFFFF';
  ctx.fill();
  ctx.strokeStyle = '#F5C451';
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.restore();
}

function drawCardsEffectCore(ctx, x, y, age, scale, isHeadshot) {
  if (age >= 0.115) return;
  const t = age / 0.115;
  const alpha = 1 - t;
  const r = (18 + t * 24) * scale;

  ctx.save();
  ctx.translate(x, y);
  ctx.globalAlpha = alpha;

  ctx.beginPath();
  ctx.moveTo(0, -r);
  ctx.lineTo(r * 0.65, 0);
  ctx.lineTo(0, r);
  ctx.lineTo(-r * 0.65, 0);
  ctx.closePath();
  ctx.fillStyle = isHeadshot ? '#F5C451' : '#F5F2EA';
  ctx.fill();
  ctx.strokeStyle = '#0A0D12';
  ctx.lineWidth = 1.8;
  ctx.stroke();

  const ir = r * 0.48;
  ctx.beginPath();
  ctx.moveTo(0, -ir);
  ctx.lineTo(ir * 0.62, 0);
  ctx.lineTo(0, ir);
  ctx.lineTo(-ir * 0.62, 0);
  ctx.closePath();
  ctx.fillStyle = '#FFFFFF';
  ctx.fill();

  ctx.restore();
}

function drawPlayingCard(ctx, x, y, rot, flipCos, scale, isRedSuit, isGoldAce, alpha) {
  const cw = 9 * scale;
  const ch = 13 * scale;
  const flipWidth = Math.max(0.14, Math.abs(flipCos));
  const isFront = flipCos >= 0;

  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(rot);
  ctx.scale(flipWidth, 1);
  ctx.globalAlpha = alpha;

  const hw = cw * 0.5;
  const hh = ch * 0.5;

  if (isFront) {
    ctx.fillStyle = isGoldAce ? '#F5C451' : '#F5F2EA';
    ctx.fillRect(-hw, -hh, cw, ch);
    ctx.strokeStyle = '#0A0D12';
    ctx.lineWidth = 1.3;
    ctx.strokeRect(-hw, -hh, cw, ch);

    const dr = cw * 0.30;
    const dh = ch * 0.26;
    ctx.beginPath();
    ctx.moveTo(0, -dh);
    ctx.lineTo(dr, 0);
    ctx.lineTo(0, dh);
    ctx.lineTo(-dr, 0);
    ctx.closePath();
    ctx.fillStyle = isGoldAce ? '#FFFFFF' : (isRedSuit ? '#E11D48' : '#141820');
    ctx.fill();
  } else {
    ctx.fillStyle = '#181E2A';
    ctx.fillRect(-hw, -hh, cw, ch);
    ctx.strokeStyle = '#0A0D12';
    ctx.lineWidth = 1.3;
    ctx.strokeRect(-hw, -hh, cw, ch);
    ctx.strokeStyle = '#F5C451';
    ctx.lineWidth = 1.0;
    ctx.strokeRect(-hw + 1.6, -hh + 1.6, Math.max(1, cw - 3.2), Math.max(1, ch - 3.2));
  }

  ctx.restore();
}

function drawPooledParticles(ctx) {
  for (let i = 0; i < MAX_POOL_PARTICLES; i++) {
    const p = _particlePool[i];
    if (!p.active) continue;
    const rem = p.life - p.age;
    const ratio = p.age / p.life;

    if (p.kind === KIND_8BIT_PIXEL) {
      // Skokowy zanik retro w koncowce zycia (2-3 ostre migniecia)
      if (rem < 0.22 && (Math.floor(rem / 0.042) % 2 === 1)) continue;
      const jitterX = (p.age < p.delay)
        ? (((Math.floor(p.age * 90) % 2 === 0) ? 2 : -2) * p.jitterSign)
        : 0;
      const s = p.size;
      const ix = Math.round(p.x + jitterX - s * 0.5);
      const iy = Math.round(p.y - s * 0.5);
      ctx.fillStyle = p.colorHex;
      ctx.fillRect(ix, iy, s, s);
      ctx.strokeStyle = '#07090D';
      ctx.lineWidth = 1;
      ctx.strokeRect(ix, iy, s, s);
    } else if (p.kind === KIND_CARD || p.kind === KIND_CARD_GOLD_ACE) {
      const alpha = ratio > 0.72 ? Math.max(0, (1 - ratio) / 0.28) : 1;
      drawPlayingCard(
        ctx,
        p.x,
        p.y,
        p.rot,
        Math.cos(p.flipAngle),
        p.size,
        p.isRedSuit,
        p.kind === KIND_CARD_GOLD_ACE,
        alpha
      );
    }
  }
}

export function drawKillEffects(ctx, camera) {
  if (!ctx) return;
  if (killEffectsState.activeEffectCount === 0 && killEffectsState.activeParticleCount === 0) return;

  ctx.save();

  for (let i = 0; i < MAX_ACTIVE_EFFECTS; i++) {
    const e = _effectPool[i];
    if (!e.active) continue;

    if (e.type === 'killfx_8bit') {
      if (e.flashFrames > 0) {
        draw8BitPixelFlash(ctx, e.x, e.y, e.isHeadshot);
        e.flashFrames--;
      }
    } else if (e.type === 'killfx_cards') {
      drawCardsEffectCore(ctx, e.x, e.y, e.age, e.scale, e.isHeadshot);
      if (e.isHeadshot && e.flashFrames > 0) {
        drawHeadshotCardFlash(ctx, e.x, e.y, e.scale);
        e.flashFrames--;
      }
    }
  }

  drawPooledParticles(ctx);
  ctx.restore();
}

/**
 * Deterministyczny, zapetlony podglad efektu eliminacji dla panelu Canvas w sklepie.
 * Zero alokacji, zero shadowBlur.
 */
export function drawKillEffectPreview(ctx, killFxId, cx, cy, nowSec, scale = 1, floorY = null) {
  if (!ctx || !isValidKillFxSkin(killFxId)) return;

  const cycleDur = 1.40;
  const localT = nowSec % cycleDur;
  const dur = killFxId === 'killfx_8bit' ? 0.92 : 0.82;
  if (localT > dur) return;

  ctx.save();
  if (killFxId === 'killfx_8bit') {
    if (localT < 0.028) {
      draw8BitPixelFlash(ctx, cx, cy, false);
    }
    const ground = (typeof floorY === 'number' && Number.isFinite(floorY)) ? floorY : (cy + 46 * scale);
    const grav = 680 * scale;
    const rem = dur - localT;
    const blinkOff = rem < 0.20 && (Math.floor(rem / 0.042) % 2 === 1);

    if (!blinkOff) {
      const count = 72;
      const tScatter = Math.max(0, localT - SHATTER_HOLD_SEC);

      for (let i = 0; i < count; i++) {
        // Deterministyczny pseudo-hash w [0, 1) bez alokacji
        const h1 = ((i * 2654435761) >>> 0) / 4294967296;
        const h2 = (((i + 31) * 2246822519) >>> 0) / 4294967296;
        const h3 = (((i + 73) * 3266489917) >>> 0) / 4294967296;

        let ox = 0;
        let oy = 0;
        let isBlood = false;

        if (i < 13) {
          ox = (h1 - 0.5) * 14 * scale;
          oy = (-26 + h2 * 13) * scale;
          isBlood = h3 < 0.48;
        } else if (i < 51) {
          ox = (h1 - 0.5) * 24 * scale;
          oy = (-12 + h2 * 24) * scale;
          isBlood = h3 < (0.24 + (1 - Math.min(1, Math.abs(ox) / (13 * scale))) * 0.44);
        } else {
          const side = (i % 2 === 0) ? -1 : 1;
          ox = side * (3 + h1 * 6.5) * scale;
          oy = (12 + h2 * 21) * scale;
          isBlood = h3 < 0.18;
        }

        const sz = Math.round((3.2 + (i % 4) * 0.9) * Math.min(1.15, scale));
        const maxH = ground - sz * 0.5;
        let px = cx + ox;
        let py = cy + oy;

        if (localT < SHATTER_HOLD_SEC) {
          const jSign = (i % 2 === 0) ? 1 : -1;
          px += ((Math.floor(localT * 90) % 2 === 0) ? 2 : -2) * jSign;
        } else {
          const vx0 = (ox * 7.6 + (h2 - 0.5) * 155 * scale);
          const vy0 = (-48 - h3 * 125) * scale;
          px += vx0 * tScatter;
          py += vy0 * tScatter + 0.5 * grav * tScatter * tScatter;

          if (py > maxH) {
            const startY = cy + oy;
            const disc = vy0 * vy0 + 2 * grav * Math.max(0, maxH - startY);
            const tHit = (-vy0 + Math.sqrt(Math.max(0, disc))) / grav;
            const dtAfter = Math.max(0, tScatter - tHit);
            const bounceK = 0.32 + (i % 5) * 0.055;
            const vyBounce = -(vy0 + grav * tHit) * bounceK;
            px = cx + ox + vx0 * tHit + vx0 * 0.65 * dtAfter;
            py = maxH + vyBounce * dtAfter + 0.5 * grav * dtAfter * dtAfter;
            if (py > maxH) py = maxH;
          }
        }

        const colorIdx = isBlood ? (4 + (i % 3)) : (i % 4);
        const ix = Math.round(px - sz * 0.5);
        const iy = Math.round(py - sz * 0.5);
        ctx.fillStyle = PIXEL_COLOR_TABLE[colorIdx];
        ctx.fillRect(ix, iy, sz, sz);
        ctx.strokeStyle = '#07090D';
        ctx.lineWidth = 1;
        ctx.strokeRect(ix, iy, sz, sz);
      }
    }
  } else if (killFxId === 'killfx_cards') {
    drawCardsEffectCore(ctx, cx, cy, localT, scale, false);
    const pt = localT / dur;
    const alpha = pt > 0.72 ? Math.max(0, (1 - pt) / 0.28) : 1;
    const dragFactor = (1 - Math.exp(-localT * 3.6)) / 3.6;

    for (let i = 0; i < 16; i++) {
      const ang = (i / 16) * Math.PI * 2 + 0.14;
      const spd = (125 + (i % 4) * 34) * scale;
      const sway = Math.sin(localT * (6.5 + (i % 3) * 1.4) + i) * 9 * scale;
      const px = cx + Math.cos(ang) * spd * dragFactor + sway;
      const py = cy + (Math.sin(ang) * spd - 52 * scale) * dragFactor + 88 * scale * localT * localT;
      const rot = ang * 0.5 + localT * (i % 2 === 0 ? 4.2 : -4.2);
      const flipCos = Math.cos(i * 0.9 + localT * (8.5 + (i % 3) * 2.1));
      drawPlayingCard(ctx, px, py, rot, flipCos, Math.min(1.25, scale * 0.95), i % 2 === 0, false, alpha);
    }
  }
  ctx.restore();
}

export function getKillEffectsPoolStats() {
  return {
    activeEffects: killEffectsState.activeEffectCount,
    activeParticles: killEffectsState.activeParticleCount,
    maxEffects: MAX_ACTIVE_EFFECTS,
    maxParticles: MAX_POOL_PARTICLES
  };
}
