// =========================================================================
// PLAYER/RENDERER/KILLEFFECTS.JS - LEGENDARNE EFEKTY ELIMINACJI (60 FPS POOL)
// killfx_8bit (Rozpad 8-Bit z odbijaniem), killfx_cards (Talia Kart 3D)
// ZERO shadowBlur, ZERO clip(), ZERO alokacji obiektow w petli draw/update
// =========================================================================

import { isValidKillFxSkin } from '../../shop/catalog.js';
import { findPlatformLandingY } from '../../particles/particleCollisions.js';
import { playKillEffectSound } from './killEffectAudio.js';

const MAX_ACTIVE_EFFECTS = 14;
const MAX_POOL_PARTICLES = 220;

const KIND_8BIT_PIXEL = 1;
const KIND_8BIT_COIN = 2;
const KIND_CARD = 3;
const KIND_CARD_GOLD_ACE = 4;

const PIXEL_PALETTE = ['#FFFFFF', '#FF8A00', '#22C55E', '#38BDF8', '#1E293B'];

function createEffectSlot() {
  return {
    active: false,
    type: '',
    x: 0,
    y: 0,
    age: 0,
    duration: 0.72,
    scale: 1,
    isHeadshot: false,
    headshotFlashFrames: 0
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
    life: 0.7,
    size: 6,
    rot: 0,
    vRot: 0,
    flipAngle: 0,
    vFlip: 0,
    swayPhase: 0,
    swayFreq: 0,
    swayAmp: 0,
    bounce: 0.5,
    bounces: 0,
    grounded: false,
    colorIndex: 0,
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

function spawn8BitParticles(cx, cy, scale, isHeadshot) {
  const count = isHeadshot ? 28 : 24;
  const boost = isHeadshot ? 1.25 : 1.0;

  for (let i = 0; i < count; i++) {
    const p = acquireParticleSlot();
    const ang = -Math.PI * 0.92 + (i / count) * Math.PI * 1.15 + (Math.random() - 0.5) * 0.45;
    const speed = (105 + Math.random() * 195) * boost * (0.9 + 0.1 * scale);
    p.active = true;
    p.kind = KIND_8BIT_PIXEL;
    p.x = cx + (Math.random() - 0.5) * 18 * scale;
    p.y = cy + (Math.random() - 0.5) * 24 * scale;
    p.vx = Math.cos(ang) * speed;
    p.vy = Math.sin(ang) * speed - (65 + Math.random() * 80) * boost;
    p.age = 0;
    p.life = 0.62 + Math.random() * 0.16;
    p.size = Math.round((5 + Math.random() * 3) * (0.95 + 0.12 * scale));
    p.rot = 0;
    p.vRot = 0;
    p.flipAngle = 0;
    p.vFlip = 0;
    p.bounce = 0.45 + Math.random() * 0.10;
    p.bounces = 0;
    p.grounded = false;
    p.colorIndex = i % PIXEL_PALETTE.length;
  }

  if (isHeadshot) {
    const coinCount = 6;
    for (let i = 0; i < coinCount; i++) {
      const p = acquireParticleSlot();
      const spread = ((i / (coinCount - 1)) - 0.5) * 1.5;
      p.active = true;
      p.kind = KIND_8BIT_COIN;
      p.x = cx + (Math.random() - 0.5) * 14;
      p.y = cy - 10 + (Math.random() - 0.5) * 10;
      p.vx = spread * 145 + (Math.random() - 0.5) * 40;
      p.vy = -(210 + Math.random() * 95);
      p.age = 0;
      p.life = 0.70 + Math.random() * 0.12;
      p.size = 7;
      p.rot = 0;
      p.vRot = 0;
      p.flipAngle = i * 0.8;
      p.vFlip = 13 + Math.random() * 5;
      p.bounce = 0.52;
      p.bounces = 0;
      p.grounded = false;
      p.colorIndex = 0;
    }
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
 * opts: { isHeadshot?: boolean, isLocalKiller?: boolean, skipAudio?: boolean }
 */
export function triggerKillEffect(x, y, killFxId, opts = {}) {
  if (!isValidKillFxSkin(killFxId)) return false;
  if (typeof x !== 'number' || typeof y !== 'number' || !Number.isFinite(x) || !Number.isFinite(y)) return false;

  const isHeadshot = Boolean(opts.isHeadshot);
  const scale = isHeadshot ? 1.26 : 1.0;

  const slot = acquireEffectSlot();
  slot.active = true;
  slot.type = killFxId;
  slot.x = x;
  slot.y = y;
  slot.age = 0;
  slot.scale = scale;
  slot.isHeadshot = isHeadshot;
  slot.headshotFlashFrames = isHeadshot ? 1 : 0;

  if (killFxId === 'killfx_8bit') {
    slot.duration = 0.72;
    spawn8BitParticles(x, y, scale, isHeadshot);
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

    if (p.kind === KIND_8BIT_PIXEL || p.kind === KIND_8BIT_COIN) {
      if (p.kind === KIND_8BIT_COIN) {
        p.flipAngle += p.vFlip * safeDt;
      }
      if (!p.grounded) {
        const prevY = p.y;
        p.vy += 680 * safeDt;
        p.x += p.vx * safeDt;
        p.y += p.vy * safeDt;

        if (p.vy > 0) {
          const halfH = p.size * 0.5;
          const floorY = findPlatformLandingY(p.x, prevY + halfH, p.y + halfH, refGroundY, obsList);
          if (floorY !== Infinity) {
            const surfaceY = floorY - halfH;
            if (p.y >= surfaceY) {
              p.y = surfaceY;
              if (p.bounces < 3 && Math.abs(p.vy) > 52) {
                p.vy = -p.vy * p.bounce;
                p.vx *= 0.74;
                p.bounces++;
              } else {
                p.vy = 0;
                p.vx *= 0.55;
                p.grounded = true;
              }
            }
          }
        }
      } else {
        p.vx *= 0.84;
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

function drawHeadshotInnerFlash(ctx, x, y, scale, accentColor) {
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
  ctx.strokeStyle = accentColor;
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.restore();
}

function draw8BitEffectCore(ctx, x, y, age, scale, isHeadshot) {
  // 0-70 ms: ostry kwadratowy blysk pikselowy
  if (age < 0.075) {
    const t = age / 0.075;
    const s = Math.round((26 + t * 18) * scale);
    const ix = Math.round(x - s * 0.5);
    const iy = Math.round(y - s * 0.5);

    ctx.fillStyle = t < 0.45 ? '#FFFFFF' : '#38BDF8';
    ctx.fillRect(ix, iy, s, s);
    ctx.strokeStyle = '#0A0D12';
    ctx.lineWidth = 2;
    ctx.strokeRect(ix, iy, s, s);

    const inner = Math.round(s * 0.48);
    ctx.fillStyle = isHeadshot ? '#F5C451' : '#22C55E';
    ctx.fillRect(Math.round(x - inner * 0.5), Math.round(y - inner * 0.5), inner, inner);
  }

  // Unoszacy sie ostry napis K.O. / CRIT! (retro skokowy zanik na koncu)
  const textDur = 0.68;
  if (age < textDur) {
    const rem = textDur - age;
    if (rem < 0.16 && (Math.floor(rem / 0.04) % 2 === 1)) return;
    const rise = Math.round(22 * scale + (age / textDur) * 34 * scale);
    const label = isHeadshot ? 'CRIT!' : 'K.O.';
    const fontSize = Math.round((isHeadshot ? 16 : 14) * Math.min(1.25, scale));

    ctx.save();
    ctx.font = `900 ${fontSize}px "Orbitron", monospace`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineJoin = 'miter';
    ctx.lineWidth = 4;
    ctx.strokeStyle = '#0A0D12';
    ctx.strokeText(label, Math.round(x), Math.round(y - rise));
    ctx.fillStyle = isHeadshot ? '#F5C451' : '#FFF5C4';
    ctx.fillText(label, Math.round(x), Math.round(y - rise));
    ctx.restore();
  }
}

function drawCardsEffectCore(ctx, x, y, age, scale, isHeadshot) {
  // 110 ms: krotki, czysty rozblysk kosci sloniowej i zlota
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

    // Geometryczny romb / diament w srodku (ZERO znakow Unicode)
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

function draw8BitCoin(ctx, x, y, size, flipAngle) {
  const spinW = Math.max(0.24, Math.abs(Math.cos(flipAngle)));
  const w = Math.max(2, Math.round(size * spinW));
  const h = Math.round(size * 1.15);
  const ix = Math.round(x - w * 0.5);
  const iy = Math.round(y - h * 0.5);

  ctx.fillStyle = '#F5C451';
  ctx.fillRect(ix, iy, w, h);
  ctx.strokeStyle = '#0A0D12';
  ctx.lineWidth = 1.2;
  ctx.strokeRect(ix, iy, w, h);

  if (w >= 4) {
    ctx.fillStyle = '#FFF3BD';
    ctx.fillRect(ix + 1, iy + 1, Math.max(1, w - 3), Math.max(1, Math.round(h * 0.45)));
  }
}

function drawPooledParticles(ctx) {
  for (let i = 0; i < MAX_POOL_PARTICLES; i++) {
    const p = _particlePool[i];
    if (!p.active) continue;
    const rem = p.life - p.age;
    const ratio = p.age / p.life;

    if (p.kind === KIND_8BIT_PIXEL) {
      // Skokowy zanik retro (2-3 migniecia zamiast miekkiego rozmycia)
      if (rem < 0.21 && (Math.floor(rem / 0.042) % 2 === 1)) continue;
      const s = p.size;
      const ix = Math.round(p.x - s * 0.5);
      const iy = Math.round(p.y - s * 0.5);
      ctx.fillStyle = PIXEL_PALETTE[p.colorIndex % PIXEL_PALETTE.length];
      ctx.fillRect(ix, iy, s, s);
      ctx.strokeStyle = '#0A0D12';
      ctx.lineWidth = 1;
      ctx.strokeRect(ix, iy, s, s);
    } else if (p.kind === KIND_8BIT_COIN) {
      if (rem < 0.18 && (Math.floor(rem / 0.04) % 2 === 1)) continue;
      draw8BitCoin(ctx, p.x, p.y, p.size, p.flipAngle);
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
      draw8BitEffectCore(ctx, e.x, e.y, e.age, e.scale, e.isHeadshot);
      if (e.headshotFlashFrames > 0) {
        drawHeadshotInnerFlash(ctx, e.x, e.y, e.scale, '#F5C451');
        e.headshotFlashFrames--;
      }
    } else if (e.type === 'killfx_cards') {
      drawCardsEffectCore(ctx, e.x, e.y, e.age, e.scale, e.isHeadshot);
      if (e.headshotFlashFrames > 0) {
        drawHeadshotInnerFlash(ctx, e.x, e.y, e.scale, '#F5C451');
        e.headshotFlashFrames--;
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

  const cycleDur = 1.25;
  const localT = nowSec % cycleDur;
  const dur = killFxId === 'killfx_8bit' ? 0.72 : 0.82;
  if (localT > dur) return;

  ctx.save();
  if (killFxId === 'killfx_8bit') {
    draw8BitEffectCore(ctx, cx, cy, localT, scale, false);
    const ground = (typeof floorY === 'number' && Number.isFinite(floorY)) ? floorY : (cy + 52 * scale);
    const grav = 680 * scale;
    const rem = dur - localT;
    const blinkOff = rem < 0.20 && (Math.floor(rem / 0.042) % 2 === 1);

    if (!blinkOff) {
      for (let i = 0; i < 20; i++) {
        const ang = -Math.PI * 0.88 + (i / 19) * Math.PI * 0.96;
        const spd = (92 + (i % 5) * 32) * scale;
        const vx0 = Math.cos(ang) * spd;
        const vy0 = Math.sin(ang) * spd - 62 * scale;
        const sz = Math.round((5 + (i % 3) * 1.4) * Math.min(1.2, scale));
        const maxH = ground - sz * 0.5;

        // Prosta deterministyczna parabola + 1 realistyczne odbicie od podestu
        let px = cx + vx0 * localT;
        let py = cy + vy0 * localT + 0.5 * grav * localT * localT;
        if (py > maxH) {
          // Czas uderzenia w podest (rozwiazanie rownania kwadratowego)
          const disc = vy0 * vy0 + 2 * grav * Math.max(0, maxH - cy);
          const tHit = (-vy0 + Math.sqrt(Math.max(0, disc))) / grav;
          const dtAfter = Math.max(0, localT - tHit);
          const vyImpact = vy0 + grav * tHit;
          const vyBounce = -vyImpact * 0.50;
          px = cx + vx0 * tHit + vx0 * 0.74 * dtAfter;
          py = maxH + vyBounce * dtAfter + 0.5 * grav * dtAfter * dtAfter;
          if (py > maxH) py = maxH;
        }

        const ix = Math.round(px - sz * 0.5);
        const iy = Math.round(py - sz * 0.5);
        ctx.fillStyle = PIXEL_PALETTE[i % PIXEL_PALETTE.length];
        ctx.fillRect(ix, iy, sz, sz);
        ctx.strokeStyle = '#0A0D12';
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
