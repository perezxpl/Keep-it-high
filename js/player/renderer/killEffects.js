// =========================================================================
// JS/PLAYER/RENDERER/KILLEFFECTS.JS - LEGENDARNE EFEKTY ELIMINACJI (60 FPS)
// Stala pula obiektow (object pool, ZERO alokacji w petli update/draw),
// ZERO ctx.shadowBlur, ZERO ctx.clip(), parowane ctx.save()/ctx.restore().
// Obsluguje:
// - killfx_gravity (Implozja Grawitacyjna, ~420 ms)
// - killfx_katana  (Ciecie Katany, ~340 ms)
// - killfx_cryo    (Kriogeniczne Rozbicie, ~450 ms)
// + skalowanie przy headshocie (~1.28x) z 1-klatkowym ostrym blyskiem.
// =========================================================================

import { isValidKillFxSkin } from '../../shop/catalog.js';
import { playKillEffectSound } from './killEffectAudio.js';

const MAX_ACTIVE_EFFECTS = 14;
const MAX_POOL_PARTICLES = 180;

const DURATION_BY_TYPE = Object.freeze({
  killfx_gravity: 0.42,
  killfx_katana: 0.34,
  killfx_cryo: 0.45
});

const CRYO_PALETTE = Object.freeze(['#FFFFFF', '#7DD3FC', '#0284C7']);

// Pre-alokowana pula efektow glownych
const _effectPool = [];
for (let i = 0; i < MAX_ACTIVE_EFFECTS; i++) {
  _effectPool.push({
    active: false,
    type: '',
    x: 0,
    y: 0,
    age: 0,
    duration: 0.4,
    scale: 1.0,
    isHeadshot: false,
    headshotFlashFrames: 0,
    seed: 0,
    phase2Triggered: false
  });
}

// Pre-alokowana pula czasteczek dla wszystkich efektow (0 alokacji GC w grze)
const _particlePool = [];
for (let i = 0; i < MAX_POOL_PARTICLES; i++) {
  _particlePool.push({
    active: false,
    kind: 0, // 1 = gravity pull, 2 = katana spark, 3 = cryo shard
    x: 0,
    y: 0,
    cx: 0,
    cy: 0,
    vx: 0,
    vy: 0,
    age: 0,
    life: 0.3,
    size: 4,
    rot: 0,
    vRot: 0,
    colorIdx: 0,
    shapeIdx: 0
  });
}

export const killEffectsState = {
  activeEffectCount: 0,
  activeParticleCount: 0,
  nextEffectCursor: 0,
  nextParticleCursor: 0,
  rngState: 0x2f6e2b1
};

function fastRand() {
  let s = (killEffectsState.rngState + 0x6d2b79f5) | 0;
  killEffectsState.rngState = s;
  let t = Math.imul(s ^ (s >>> 15), 1 | s);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

function allocEffectSlot() {
  for (let i = 0; i < MAX_ACTIVE_EFFECTS; i++) {
    const idx = (killEffectsState.nextEffectCursor + i) % MAX_ACTIVE_EFFECTS;
    if (!_effectPool[idx].active) {
      killEffectsState.nextEffectCursor = (idx + 1) % MAX_ACTIVE_EFFECTS;
      return _effectPool[idx];
    }
  }
  const slot = _effectPool[killEffectsState.nextEffectCursor];
  killEffectsState.nextEffectCursor = (killEffectsState.nextEffectCursor + 1) % MAX_ACTIVE_EFFECTS;
  return slot;
}

function allocParticleSlot() {
  for (let i = 0; i < MAX_POOL_PARTICLES; i++) {
    const idx = (killEffectsState.nextParticleCursor + i) % MAX_POOL_PARTICLES;
    if (!_particlePool[idx].active) {
      killEffectsState.nextParticleCursor = (idx + 1) % MAX_POOL_PARTICLES;
      return _particlePool[idx];
    }
  }
  const slot = _particlePool[killEffectsState.nextParticleCursor];
  killEffectsState.nextParticleCursor = (killEffectsState.nextParticleCursor + 1) % MAX_POOL_PARTICLES;
  return slot;
}

function spawnGravityPullParticles(cx, cy, scale) {
  const count = 18;
  for (let i = 0; i < count; i++) {
    const p = allocParticleSlot();
    const angle = (i / count) * Math.PI * 2 + (fastRand() - 0.5) * 0.28;
    const dist = (34 + fastRand() * 14) * scale;
    p.active = true;
    p.kind = 1;
    p.cx = cx;
    p.cy = cy;
    p.x = cx + Math.cos(angle) * dist;
    p.y = cy + Math.sin(angle) * dist;
    p.vx = -Math.cos(angle) * (72 + fastRand() * 55) * scale;
    p.vy = -Math.sin(angle) * (72 + fastRand() * 55) * scale;
    p.age = 0;
    p.life = 0.18 + fastRand() * 0.04;
    p.size = (5.5 + fastRand() * 5.0) * scale;
    p.rot = angle;
    p.vRot = 0;
    p.colorIdx = (i % 3);
    p.shapeIdx = 0;
  }
}

function spawnKatanaSparks(cx, cy, scale, seed) {
  const count = 16;
  const baseAngles = [-0.62 + (seed % 5) * 0.04, 0.52 - (seed % 3) * 0.05, -0.18];
  for (let i = 0; i < count; i++) {
    const p = allocParticleSlot();
    const slashAng = baseAngles[i % baseAngles.length];
    const along = ((fastRand() * 2) - 1) * 32 * scale;
    const perp = ((fastRand() * 2) - 1) * 5 * scale;
    const cosA = Math.cos(slashAng);
    const sinA = Math.sin(slashAng);
    const dir = (i % 2 === 0) ? 1 : -1;
    const spd = (110 + fastRand() * 145) * scale;

    p.active = true;
    p.kind = 2;
    p.cx = cx;
    p.cy = cy;
    p.x = cx + cosA * along - sinA * perp;
    p.y = cy + sinA * along + cosA * perp;
    p.vx = (cosA * dir * spd) + (fastRand() - 0.5) * 65 * scale;
    p.vy = (sinA * dir * spd) - (35 + fastRand() * 60) * scale;
    p.age = 0;
    p.life = 0.22 + fastRand() * 0.14;
    p.size = (4.5 + fastRand() * 4.5) * scale;
    p.rot = Math.atan2(p.vy, p.vx);
    p.vRot = 0;
    p.colorIdx = (i % 3);
    p.shapeIdx = 0;
  }
}

function spawnCryoShards(cx, cy, scale) {
  const count = 19;
  for (let i = 0; i < count; i++) {
    const p = allocParticleSlot();
    const angle = (i / count) * Math.PI * 2 + (fastRand() - 0.5) * 0.34;
    const spd = (85 + fastRand() * 145) * scale;
    p.active = true;
    p.kind = 3;
    p.cx = cx;
    p.cy = cy;
    p.x = cx + Math.cos(angle) * (4 + fastRand() * 8) * scale;
    p.y = cy + Math.sin(angle) * (4 + fastRand() * 8) * scale;
    p.vx = Math.cos(angle) * spd;
    p.vy = Math.sin(angle) * spd - (55 + fastRand() * 65) * scale;
    p.age = 0;
    p.life = 0.32 + fastRand() * 0.14;
    p.size = (4.2 + fastRand() * 4.6) * scale;
    p.rot = fastRand() * Math.PI * 2;
    p.vRot = (fastRand() > 0.5 ? 1 : -1) * (6.0 + fastRand() * 9.5);
    p.colorIdx = i % 3;
    p.shapeIdx = i % 3;
  }
}

/**
 * Wyzwala legendarny efekt eliminacji w punkcie (x, y).
 * opts: { isHeadshot?: boolean, isLocalKiller?: boolean, skipAudio?: boolean }
 */
export function triggerKillEffect(x, y, killFxId, opts = {}) {
  if (!killFxId || !isValidKillFxSkin(killFxId)) return false;
  if (typeof x !== 'number' || typeof y !== 'number' || Number.isNaN(x) || Number.isNaN(y)) return false;

  const isHeadshot = Boolean(opts && opts.isHeadshot);
  const scale = isHeadshot ? 1.28 : 1.0;
  const slot = allocEffectSlot();
  slot.active = true;
  slot.type = killFxId;
  slot.x = x;
  slot.y = y;
  slot.age = 0;
  slot.duration = DURATION_BY_TYPE[killFxId] || 0.4;
  slot.scale = scale;
  slot.isHeadshot = isHeadshot;
  slot.headshotFlashFrames = isHeadshot ? 1 : 0;
  slot.seed = Math.floor(fastRand() * 1000);
  slot.phase2Triggered = false;

  if (killFxId === 'killfx_gravity') {
    spawnGravityPullParticles(x, y, scale);
  } else if (killFxId === 'killfx_katana') {
    spawnKatanaSparks(x, y, scale, slot.seed);
  } else if (killFxId === 'killfx_cryo') {
    spawnCryoShards(x, y, scale);
  }

  if (!opts || !opts.skipAudio) {
    playKillEffectSound(killFxId, {
      x,
      y,
      isLocalKiller: Boolean(opts && opts.isLocalKiller),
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

export function updateKillEffects(dt = 1 / 60) {
  const safeDt = (typeof dt === 'number' && dt > 0 && dt < 0.1) ? dt : (1 / 60);

  let effCount = 0;
  for (let i = 0; i < MAX_ACTIVE_EFFECTS; i++) {
    const e = _effectPool[i];
    if (!e.active) continue;
    e.age += safeDt;
    if (e.age >= e.duration) {
      e.active = false;
      continue;
    }
    effCount++;
  }
  killEffectsState.activeEffectCount = effCount;

  let pCount = 0;
  for (let i = 0; i < MAX_POOL_PARTICLES; i++) {
    const p = _particlePool[i];
    if (!p.active) continue;
    p.age += safeDt;
    if (p.age >= p.life) {
      p.active = false;
      continue;
    }

    if (p.kind === 1) {
      // Implozja grawitacyjna: przyspieszanie do centrum
      const dx = p.cx - p.x;
      const dy = p.cy - p.y;
      const dist = Math.hypot(dx, dy);
      if (dist < 4) {
        p.active = false;
        continue;
      }
      const pull = 1280 * safeDt;
      p.vx += (dx / dist) * pull;
      p.vy += (dy / dist) * pull;
      p.x += p.vx * safeDt;
      p.y += p.vy * safeDt;
      p.rot = Math.atan2(dy, dx);
    } else if (p.kind === 2) {
      // Iskry katany: lekka grawitacja i wyhamowanie
      p.vy += 340 * safeDt;
      p.vx *= (1 - 2.6 * safeDt);
      p.x += p.vx * safeDt;
      p.y += p.vy * safeDt;
      p.rot = Math.atan2(p.vy, p.vx);
    } else if (p.kind === 3) {
      // Odlamki lodu: realistyczna grawitacja + obrot
      p.vy += 580 * safeDt;
      p.vx *= (1 - 0.9 * safeDt);
      p.x += p.vx * safeDt;
      p.y += p.vy * safeDt;
      p.rot += p.vRot * safeDt;
    }
    pCount++;
  }
  killEffectsState.activeParticleCount = pCount;
}

function drawDiamondSlash(ctx, cx, cy, length, thickness, angle, outerColor, coreColor, alpha) {
  if (length <= 1 || thickness <= 0.2 || alpha <= 0.01) return;
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(angle);
  ctx.globalAlpha = alpha;

  const hl = length * 0.5;
  const ht = thickness * 0.5;

  // Zewnetrzna ostra smuga (karmazyn / bursztyn)
  ctx.fillStyle = outerColor;
  ctx.beginPath();
  ctx.moveTo(-hl, 0);
  ctx.lineTo(-hl * 0.15, -ht);
  ctx.lineTo(hl, 0);
  ctx.lineTo(hl * 0.15, ht);
  ctx.closePath();
  ctx.fill();

  // Ostry bialy rdzen ostrza
  const ct = Math.max(0.9, ht * 0.44);
  ctx.fillStyle = coreColor;
  ctx.beginPath();
  ctx.moveTo(-hl * 0.86, 0);
  ctx.lineTo(-hl * 0.12, -ct);
  ctx.lineTo(hl * 0.86, 0);
  ctx.lineTo(hl * 0.12, ct);
  ctx.closePath();
  ctx.fill();

  ctx.restore();
}

function drawCryoStarburst(ctx, cx, cy, radius, alpha, rotOffset) {
  if (radius <= 1 || alpha <= 0.01) return;
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(rotOffset);
  ctx.globalAlpha = alpha;

  const spikes = 8;
  ctx.fillStyle = '#38BDF8';
  ctx.strokeStyle = '#0A1929';
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  for (let i = 0; i < spikes * 2; i++) {
    const a = (i / (spikes * 2)) * Math.PI * 2;
    const r = (i % 2 === 0) ? radius * (i % 4 === 0 ? 1.12 : 0.86) : radius * 0.28;
    const px = Math.cos(a) * r;
    const py = Math.sin(a) * r;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Jasny krystaliczny srodek
  ctx.fillStyle = '#E0F7FF';
  ctx.beginPath();
  for (let i = 0; i < spikes * 2; i++) {
    const a = (i / (spikes * 2)) * Math.PI * 2;
    const r = (i % 2 === 0) ? radius * 0.62 : radius * 0.18;
    const px = Math.cos(a) * r;
    const py = Math.sin(a) * r;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
  ctx.fill();

  ctx.restore();
}

function drawHeadshotInnerFlash(ctx, cx, cy, scale) {
  ctx.save();
  ctx.translate(cx, cy);
  const r = 24 * scale;
  ctx.fillStyle = '#FFFFFF';
  ctx.globalAlpha = 0.94;
  ctx.beginPath();
  ctx.moveTo(0, -r * 1.45);
  ctx.lineTo(r * 0.26, -r * 0.26);
  ctx.lineTo(r * 1.45, 0);
  ctx.lineTo(r * 0.26, r * 0.26);
  ctx.lineTo(0, r * 1.45);
  ctx.lineTo(-r * 0.26, r * 0.26);
  ctx.lineTo(-r * 1.45, 0);
  ctx.lineTo(-r * 0.26, -r * 0.26);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

function drawGravityEffect(ctx, x, y, age, duration, scale) {
  const phase1Dur = duration * 0.48; // ~200 ms zasysanie
  ctx.save();
  if (age < phase1Dur) {
    const t = Math.min(1, age / phase1Dur);
    // Zewnetrzny zwezajacy sie pierscien grawitacyjny
    const outerR = (38 - t * 22) * scale;
    ctx.strokeStyle = '#A855F7';
    ctx.lineWidth = (2.8 - t * 0.8) * scale;
    ctx.globalAlpha = 0.35 + t * 0.55;
    ctx.beginPath();
    ctx.arc(x, y, Math.max(2, outerR), 0, Math.PI * 2);
    ctx.stroke();

    // Ciemne jadro osobliwosci (#06080E) z ostra obwodka (#A855F7 + #F3E8FF)
    const coreR = (6 + Math.sin(t * Math.PI * 0.75) * 11) * scale;
    ctx.globalAlpha = 0.96;
    ctx.fillStyle = '#06080E';
    ctx.beginPath();
    ctx.arc(x, y, coreR, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = '#A855F7';
    ctx.lineWidth = 2.4 * scale;
    ctx.stroke();

    ctx.strokeStyle = '#F3E8FF';
    ctx.lineWidth = 1.0 * scale;
    ctx.beginPath();
    ctx.arc(x, y, coreR + 1.6 * scale, 0, Math.PI * 2);
    ctx.stroke();
  } else {
    // Faza 2 (200-420 ms): gwaltowny kolaps jadra + cienki pierscien fali uderzeniowej
    const t = Math.min(1, (age - phase1Dur) / Math.max(0.05, duration - phase1Dur));
    const coreShrink = Math.max(0, 1 - t * 4.2);
    if (coreShrink > 0.02) {
      ctx.globalAlpha = coreShrink;
      ctx.fillStyle = '#06080E';
      ctx.beginPath();
      ctx.arc(x, y, 14 * scale * coreShrink, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#FFFFFF';
      ctx.beginPath();
      ctx.arc(x, y, 6 * scale * coreShrink, 0, Math.PI * 2);
      ctx.fill();
    }

    // Rozszerzajacy sie, cienki pierscien fali uderzeniowej (#C084FC -> #FFFFFF)
    const easeOut = 1 - (1 - t) * (1 - t);
    const waveR = (10 + easeOut * 54) * scale;
    const fade = Math.max(0, 1 - t);
    ctx.strokeStyle = t < 0.35 ? '#FFFFFF' : '#C084FC';
    ctx.lineWidth = Math.max(0.8, (3.2 * (1 - t * 0.72)) * scale);
    ctx.globalAlpha = fade * 0.92;
    ctx.beginPath();
    ctx.arc(x, y, waveR, 0, Math.PI * 2);
    ctx.stroke();

    // Drugi wewnetrzny cienki pierscien echa
    ctx.strokeStyle = '#A855F7';
    ctx.lineWidth = 1.2 * scale;
    ctx.globalAlpha = fade * 0.45;
    ctx.beginPath();
    ctx.arc(x, y, Math.max(2, waveR * 0.72), 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.restore();
}

function drawKatanaEffect(ctx, x, y, age, duration, scale, seed) {
  const t = Math.min(1, age / duration);
  // Szybkie pojawienie sie w 40 ms, krotkie zawieszenie, zwezenie do zaniku
  const snapIn = Math.min(1, age / 0.04);
  const fadeOut = t < 0.35 ? 1.0 : Math.max(0, 1 - (t - 0.35) / 0.65);
  const lenFactor = 0.35 + snapIn * 0.65;
  const thickFactor = (t < 0.18 ? 1.0 : Math.max(0, 1 - (t - 0.18) / 0.82));

  const a1 = -0.62 + ((seed % 5) - 2) * 0.05;
  const a2 = 0.54 + ((seed % 3) - 1) * 0.06;
  const a3 = -0.14 + ((seed % 4) - 1.5) * 0.04;

  // Ciecie 1 (glowne, dlugie, karmazynowe)
  drawDiamondSlash(ctx, x, y, 82 * scale * lenFactor, 11.5 * scale * thickFactor, a1, '#E11D48', '#FFFFFF', fadeOut * 0.96);

  // Ciecie 2 (krzyzowe, bursztynowe, minimalnie opoznione o 18 ms)
  if (age >= 0.016) {
    const snap2 = Math.min(1, (age - 0.016) / 0.04);
    drawDiamondSlash(ctx, x + 2 * scale, y - 3 * scale, 72 * scale * (0.35 + snap2 * 0.65), 9.0 * scale * thickFactor, a2, '#FF6B1A', '#FFFFFF', fadeOut * 0.92);
  }

  // Ciecie 3 (szybki horyzontalny finisz)
  if (age >= 0.032) {
    const snap3 = Math.min(1, (age - 0.032) / 0.04);
    drawDiamondSlash(ctx, x - 3 * scale, y + 4 * scale, 66 * scale * (0.35 + snap3 * 0.65), 6.5 * scale * thickFactor, a3, '#E11D48', '#FFF1F2', fadeOut * 0.84);
  }
}

function drawCryoEffect(ctx, x, y, age, scale, seed) {
  // Krotki (90 ms) kanciasty rozblysk lodowego wielokata z kolcami
  if (age < 0.095) {
    const t = age / 0.095;
    const grow = Math.sin(Math.min(1, t * 1.45) * Math.PI * 0.5);
    const fade = t < 0.5 ? 1.0 : Math.max(0, 1 - (t - 0.5) / 0.5);
    drawCryoStarburst(ctx, x, y, (28 * grow + 6) * scale, fade * 0.95, (seed % 7) * 0.25);
  } else if (age < 0.22) {
    // Subtelny pierscien mroznego pekniecia zaraz po rozbiciu
    const t = (age - 0.095) / 0.125;
    ctx.save();
    ctx.strokeStyle = '#7DD3FC';
    ctx.lineWidth = Math.max(0.8, (2.2 * (1 - t)) * scale);
    ctx.globalAlpha = (1 - t) * 0.55;
    ctx.beginPath();
    ctx.arc(x, y, (22 + t * 24) * scale, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }
}

function drawIceShardPolygon(ctx, size, shapeIdx) {
  ctx.beginPath();
  if (shapeIdx === 0) {
    ctx.moveTo(-size * 0.9, -size * 0.25);
    ctx.lineTo(size * 0.15, -size * 0.85);
    ctx.lineTo(size * 1.05, size * 0.12);
    ctx.lineTo(-size * 0.18, size * 0.72);
  } else if (shapeIdx === 1) {
    ctx.moveTo(-size, 0);
    ctx.lineTo(0, -size * 0.65);
    ctx.lineTo(size * 0.95, -size * 0.10);
    ctx.lineTo(size * 0.2, size * 0.78);
  } else {
    ctx.moveTo(-size * 0.8, -size * 0.5);
    ctx.lineTo(size * 0.95, 0);
    ctx.lineTo(-size * 0.35, size * 0.82);
  }
  ctx.closePath();
}

export function drawKillEffects(ctx, camera = null) {
  if (!ctx) return;
  if (killEffectsState.activeEffectCount === 0 && killEffectsState.activeParticleCount === 0) return;

  const camL = camera ? (camera.x - 160) : -1e6;
  const camR = camera ? (camera.x + (camera.viewWidth || 2200) + 160) : 1e6;

  ctx.save();
  ctx.shadowBlur = 0;

  // 1. Glowne fazy efektow
  for (let i = 0; i < MAX_ACTIVE_EFFECTS; i++) {
    const e = _effectPool[i];
    if (!e.active) continue;
    if (e.x < camL || e.x > camR) continue;

    if (e.type === 'killfx_gravity') {
      drawGravityEffect(ctx, e.x, e.y, e.age, e.duration, e.scale);
    } else if (e.type === 'killfx_katana') {
      drawKatanaEffect(ctx, e.x, e.y, e.age, e.duration, e.scale, e.seed);
    } else if (e.type === 'killfx_cryo') {
      drawCryoEffect(ctx, e.x, e.y, e.age, e.scale, e.seed);
    }

    // 1-klatkowy ostry wewnetrzny blysk przy headshocie
    if (e.headshotFlashFrames > 0) {
      drawHeadshotInnerFlash(ctx, e.x, e.y, e.scale);
      e.headshotFlashFrames--;
    }
  }

  // 2. Czasteczki ze stalej puli
  for (let i = 0; i < MAX_POOL_PARTICLES; i++) {
    const p = _particlePool[i];
    if (!p.active) continue;
    if (p.x < camL || p.x > camR) continue;
    const t = Math.min(1, p.age / p.life);
    const alpha = Math.max(0, 1 - t);

    if (p.kind === 1) {
      // Ostre kreski zasysane do osobliwosci
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(p.rot);
      ctx.globalAlpha = Math.min(1, (0.35 + t * 0.65) * alpha * 1.4);
      ctx.strokeStyle = p.colorIdx === 0 ? '#F3E8FF' : (p.colorIdx === 1 ? '#C084FC' : '#A855F7');
      ctx.lineWidth = p.colorIdx === 0 ? 1.8 : 1.3;
      ctx.beginPath();
      ctx.moveTo(-p.size, 0);
      ctx.lineTo(p.size * 0.45, 0);
      ctx.stroke();
      ctx.restore();
    } else if (p.kind === 2) {
      // Krotkie, ostre iskry katany
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(p.rot);
      ctx.globalAlpha = alpha * 0.95;
      ctx.fillStyle = p.colorIdx === 0 ? '#FFFFFF' : (p.colorIdx === 1 ? '#FF6B1A' : '#E11D48');
      ctx.beginPath();
      ctx.moveTo(p.size, 0);
      ctx.lineTo(-p.size * 0.7, -1.5);
      ctx.lineTo(-p.size, 0);
      ctx.lineTo(-p.size * 0.7, 1.5);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    } else if (p.kind === 3) {
      // Wirujace wielokatne odlamki lodu z ciemnym obrysem #0A1929
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(p.rot);
      ctx.globalAlpha = alpha * 0.95;
      drawIceShardPolygon(ctx, p.size, p.shapeIdx);
      ctx.fillStyle = CRYO_PALETTE[p.colorIdx];
      ctx.fill();
      ctx.strokeStyle = '#0A1929';
      ctx.lineWidth = 1.0;
      ctx.stroke();
      ctx.restore();
    }
  }

  ctx.restore();
}

/**
 * Deterministyczny podglad 1:1 efektu eliminacji na Canvas sklepu (zapetlony, 0 alokacji).
 */
export function drawKillEffectPreview(ctx, killFxId, cx, cy, nowSec, scale = 1.2) {
  if (!ctx || !killFxId) return;
  const dur = DURATION_BY_TYPE[killFxId] || 0.42;
  const cycle = dur + 0.55; // Krotka pauza miedzy petlami dla czytelnosci
  const localT = nowSec % cycle;
  if (localT >= dur) return;

  ctx.save();
  ctx.shadowBlur = 0;

  if (killFxId === 'killfx_gravity') {
    drawGravityEffect(ctx, cx, cy, localT, dur, scale);
    const phase1Dur = dur * 0.48;
    if (localT < phase1Dur) {
      const pt = localT / phase1Dur;
      const pullEase = pt * pt;
      for (let i = 0; i < 16; i++) {
        const ang = (i / 16) * Math.PI * 2 + 0.17;
        const rStart = (36 + (i % 4) * 4) * scale;
        const rCur = Math.max(4, rStart * (1 - pullEase));
        const px = cx + Math.cos(ang) * rCur;
        const py = cy + Math.sin(ang) * rCur;
        ctx.save();
        ctx.translate(px, py);
        ctx.rotate(ang + Math.PI);
        ctx.globalAlpha = (1 - pt * 0.5) * 0.92;
        ctx.strokeStyle = i % 3 === 0 ? '#F3E8FF' : '#A855F7';
        ctx.lineWidth = i % 3 === 0 ? 1.8 : 1.3;
        ctx.beginPath();
        ctx.moveTo(-6 * scale, 0);
        ctx.lineTo(3 * scale, 0);
        ctx.stroke();
        ctx.restore();
      }
    }
  } else if (killFxId === 'killfx_katana') {
    drawKatanaEffect(ctx, cx, cy, localT, dur, scale, 7);
    const pt = localT / dur;
    const baseAngles = [-0.62, 0.54, -0.14];
    for (let i = 0; i < 14; i++) {
      const ang = baseAngles[i % 3];
      const dir = (i % 2 === 0) ? 1 : -1;
      const along = ((i % 5) - 2) * 11 * scale;
      const spd = (80 + (i % 4) * 32) * scale;
      const px = cx + Math.cos(ang) * (along + dir * spd * localT);
      const py = cy + Math.sin(ang) * (along + dir * spd * localT) + 170 * localT * localT * scale;
      ctx.save();
      ctx.translate(px, py);
      ctx.rotate(ang);
      ctx.globalAlpha = Math.max(0, 1 - pt);
      ctx.fillStyle = i % 3 === 0 ? '#FFFFFF' : (i % 3 === 1 ? '#FF6B1A' : '#E11D48');
      ctx.beginPath();
      ctx.moveTo(5.5 * scale, 0);
      ctx.lineTo(-4 * scale, -1.5);
      ctx.lineTo(-5.5 * scale, 0);
      ctx.lineTo(-4 * scale, 1.5);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }
  } else if (killFxId === 'killfx_cryo') {
    drawCryoEffect(ctx, cx, cy, localT, scale, 3);
    const pt = localT / dur;
    for (let i = 0; i < 16; i++) {
      const ang = (i / 16) * Math.PI * 2 + 0.12;
      const spd = (85 + (i % 4) * 28) * scale;
      const px = cx + Math.cos(ang) * (5 + spd * localT);
      const py = cy + Math.sin(ang) * (5 + spd * localT) - 48 * localT * scale + 260 * localT * localT * scale;
      ctx.save();
      ctx.translate(px, py);
      ctx.rotate(ang + localT * (i % 2 === 0 ? 8.5 : -8.5));
      ctx.globalAlpha = Math.max(0, 1 - pt);
      drawIceShardPolygon(ctx, (4.2 + (i % 3) * 1.4) * scale, i % 3);
      ctx.fillStyle = CRYO_PALETTE[i % 3];
      ctx.fill();
      ctx.strokeStyle = '#0A1929';
      ctx.lineWidth = 1.0;
      ctx.stroke();
      ctx.restore();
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
