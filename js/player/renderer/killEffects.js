// =========================================================================
// PLAYER/RENDERER/KILLEFFECTS.JS - LEGENDARNE EFEKTY ELIMINACJI (KILL FX)
// 3 efekty:
//   - killfx_solar  (SPOPIELENIE: blysk zlotego zaru, kolumna swiatla i popiol)
//   - killfx_tesla  (WYLADOWANIE TESLI: ostre luki elektryczne i iskry)
//   - killfx_glitch (DEZINTEGRACJA GLITCH: cyfrowe piksele i paski RGB)
// ZERO ctx.shadowBlur, ZERO ctx.clip(), ZERO export let, ZERO alokacji w draw()
// =========================================================================

export const MAX_KILL_FX_EVENTS = 12;
export const MAX_KILL_FX_PARTICLES = 144;

const VALID_KILL_FX = Object.freeze({
  killfx_solar: true,
  killfx_tesla: true,
  killfx_glitch: true
});

export const killFxState = {
  events: [],
  eventCursor: 0,
  particles: [],
  particleCursor: 0,
  lastStepMs: 0,
  lastDrawFrameMs: -1,
  lastTriggerMs: 0,
  lastTriggerX: 0,
  lastTriggerY: 0,
  lastTriggerType: ''
};

// Pre-alokacja puli zdarzen (blyski, pierscienie, luki elektryczne, paski glitch)
for (let i = 0; i < MAX_KILL_FX_EVENTS; i++) {
  killFxState.events.push({
    active: false,
    type: 'killfx_solar',
    x: 0,
    y: 0,
    life: 0,
    maxLife: 0.72,
    seed: (i * 2.173) % 6.28318
  });
}

// Pre-alokacja puli czasteczek Kill FX (popiol, iskry, cyfrowe piksele)
for (let i = 0; i < MAX_KILL_FX_PARTICLES; i++) {
  killFxState.particles.push({
    active: false,
    kind: 'solar_ash', // 'solar_ash' | 'solar_ember' | 'tesla_spark' | 'glitch_pixel'
    x: 0,
    y: 0,
    vx: 0,
    vy: 0,
    w: 4,
    h: 4,
    angle: 0,
    vAngle: 0,
    life: 0,
    maxLife: 0.65,
    color: '#facc15',
    coreColor: '#fffbeb',
    seed: (i * 1.6180339) % 6.28318
  });
}

export function isValidKillFxSkin(id) {
  return !!VALID_KILL_FX[id];
}

function allocKillFxParticle(kind, x, y, vx, vy, w, h, maxLife, color, coreColor = '#ffffff') {
  const slot = killFxState.particles[killFxState.particleCursor];
  killFxState.particleCursor = (killFxState.particleCursor + 1) % MAX_KILL_FX_PARTICLES;
  slot.active = true;
  slot.kind = kind;
  slot.x = x;
  slot.y = y;
  slot.vx = vx;
  slot.vy = vy;
  slot.w = w;
  slot.h = h;
  slot.angle = slot.seed;
  slot.vAngle = ((killFxState.particleCursor & 1) ? 1 : -1) * (2.5 + (killFxState.particleCursor % 4) * 1.1);
  slot.life = 0;
  slot.maxLife = maxLife;
  slot.color = color;
  slot.coreColor = coreColor;
}

/**
 * Uruchamia legendarny efekt eliminacji w punkcie smierci celu (x, y).
 * Posiada wbudowana deduplikacje (80 ms / 48 px), by uniknac podwojnego wyzwolenia SP/MP.
 */
export function triggerKillEffect(fxType, x, y, opts = null) {
  if (!VALID_KILL_FX[fxType]) return false;
  if (!Number.isFinite(x) || !Number.isFinite(y)) return false;

  const nowMs = (typeof performance !== 'undefined') ? performance.now() : Date.now();
  const skipDedupe = !!(opts && opts.force);
  if (
    !skipDedupe &&
    killFxState.lastTriggerType === fxType &&
    (nowMs - killFxState.lastTriggerMs) < 90 &&
    Math.hypot(x - killFxState.lastTriggerX, y - killFxState.lastTriggerY) < 52
  ) {
    return false;
  }
  killFxState.lastTriggerMs = nowMs;
  killFxState.lastTriggerX = x;
  killFxState.lastTriggerY = y;
  killFxState.lastTriggerType = fxType;

  const ev = killFxState.events[killFxState.eventCursor];
  killFxState.eventCursor = (killFxState.eventCursor + 1) % MAX_KILL_FX_EVENTS;
  ev.active = true;
  ev.type = fxType;
  ev.x = x;
  ev.y = y;
  ev.life = 0;
  ev.maxLife = (fxType === 'killfx_solar') ? 0.78 : ((fxType === 'killfx_tesla') ? 0.58 : 0.66);
  ev.seed = ((nowMs * 0.013) + killFxState.eventCursor * 1.91) % 6.28318;

  if (fxType === 'killfx_solar') {
    // Unoszacy sie zloty zar i popiol po spopieleniu
    for (let i = 0; i < 14; i++) {
      const ang = (i / 14) * 6.28318 + Math.random() * 0.35;
      const spd = 48 + Math.random() * 115;
      allocKillFxParticle(
        'solar_ember',
        x + (Math.random() - 0.5) * 20,
        y + (Math.random() - 0.5) * 34,
        Math.cos(ang) * spd,
        Math.sin(ang) * spd - 55,
        3.2 + Math.random() * 2.8,
        3.2 + Math.random() * 2.8,
        0.55 + Math.random() * 0.42,
        (i % 3 === 0) ? '#fffbeb' : ((i % 2 === 0) ? '#facc15' : '#ff7614'),
        '#ffffff'
      );
    }
    for (let i = 0; i < 12; i++) {
      allocKillFxParticle(
        'solar_ash',
        x + (Math.random() - 0.5) * 26,
        y + (Math.random() - 0.5) * 44,
        (Math.random() - 0.5) * 46,
        -35 - Math.random() * 75,
        4.0 + Math.random() * 3.5,
        2.0 + Math.random() * 1.8,
        0.75 + Math.random() * 0.55,
        (i % 2 === 0) ? '#272320' : '#4a3a2c',
        '#f59e0b'
      );
    }
  } else if (fxType === 'killfx_tesla') {
    // Ostre iskry wysokiego napiecia
    for (let i = 0; i < 20; i++) {
      const ang = Math.random() * 6.28318;
      const spd = 95 + Math.random() * 175;
      allocKillFxParticle(
        'tesla_spark',
        x + (Math.random() - 0.5) * 18,
        y + (Math.random() - 0.5) * 32,
        Math.cos(ang) * spd,
        Math.sin(ang) * spd - 20,
        7.0 + Math.random() * 6.0,
        1.7,
        0.26 + Math.random() * 0.24,
        (i % 3 === 0) ? '#e0f2fe' : '#22d3ee',
        '#ffffff'
      );
    }
  } else {
    // Dezintegracja Glitch: rozpad na cyfrowe bloki cyjan / magenta / biel
    const palette = ['#22d3ee', '#f43f5e', '#d946ef', '#f8fafc', '#0ea5e9'];
    for (let i = 0; i < 22; i++) {
      const rowY = y + (Math.random() - 0.5) * 52;
      const colX = x + (Math.random() - 0.5) * 24;
      const side = (colX >= x) ? 1 : -1;
      allocKillFxParticle(
        'glitch_pixel',
        colX,
        rowY,
        side * (45 + Math.random() * 125),
        (Math.random() - 0.5) * 70 - 25,
        (i % 4 === 0) ? (9 + Math.random() * 8) : (3.5 + Math.random() * 4.5),
        (i % 4 === 0) ? 2.4 : (3.5 + Math.random() * 4.5),
        0.38 + Math.random() * 0.36,
        palette[i % palette.length],
        '#ffffff'
      );
    }
  }

  return true;
}

export function clearKillEffects() {
  for (let i = 0; i < killFxState.events.length; i++) killFxState.events[i].active = false;
  for (let i = 0; i < killFxState.particles.length; i++) killFxState.particles[i].active = false;
  killFxState.lastTriggerType = '';
}

function drawSolarEvent(ctx, ev, progress) {
  const inv = 1 - progress;
  const x = ev.x;
  const y = ev.y;

  ctx.save();
  ctx.globalCompositeOperation = 'lighter';

  // Smukly, zwezajacy sie filar zlotego swiatla (wrzeciono zamiast prostokata)
  const colW = (20 + progress * 14) * inv;
  const topY = y - (68 + progress * 46);
  const botY = y + (44 + progress * 18);
  ctx.globalAlpha = inv * 0.44;
  ctx.fillStyle = '#ff8a00';
  ctx.beginPath();
  ctx.moveTo(x, topY);
  ctx.quadraticCurveTo(x + colW * 1.1, y, x, botY);
  ctx.quadraticCurveTo(x - colW * 1.1, y, x, topY);
  ctx.closePath();
  ctx.fill();

  ctx.globalAlpha = inv * 0.72;
  ctx.fillStyle = '#fef08a';
  ctx.beginPath();
  ctx.moveTo(x, topY + 12);
  ctx.quadraticCurveTo(x + colW * 0.48, y, x, botY - 8);
  ctx.quadraticCurveTo(x - colW * 0.48, y, x, topY + 12);
  ctx.closePath();
  ctx.fill();

  // Rozszerzajaca sie fala uderzeniowa zaru
  const r = 12 + progress * 56;
  ctx.globalAlpha = inv * 0.78;
  ctx.strokeStyle = '#facc15';
  ctx.lineWidth = Math.max(0.8, inv * 3.4);
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.stroke();

  // Centralny blysk 4-ramiennej gwiazdy w pierwszych 35% czasu
  if (progress < 0.38) {
    const fp = 1 - (progress / 0.38);
    const s = 26 * (0.4 + fp * 0.8);
    ctx.globalAlpha = fp * 0.95;
    ctx.fillStyle = '#fffbeb';
    ctx.beginPath();
    ctx.moveTo(x, y - s * 1.35);
    ctx.lineTo(x + s * 0.28, y - s * 0.28);
    ctx.lineTo(x + s * 1.35, y);
    ctx.lineTo(x + s * 0.28, y + s * 0.28);
    ctx.lineTo(x, y + s * 1.35);
    ctx.lineTo(x - s * 0.28, y + s * 0.28);
    ctx.lineTo(x - s * 1.35, y);
    ctx.lineTo(x - s * 0.28, y - s * 0.28);
    ctx.closePath();
    ctx.fill();
  }

  ctx.restore();
}

function drawTeslaEvent(ctx, ev, progress) {
  const inv = 1 - progress;
  const x = ev.x;
  const y = ev.y;
  const flickerStep = Math.floor(ev.life * 26);

  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  ctx.lineJoin = 'miter';
  ctx.lineCap = 'round';

  // 5 ostrych, przeskakujacych lukow elektrycznych
  for (let b = 0; b < 5; b++) {
    const baseAngle = ev.seed + b * 1.256 + (flickerStep * 0.37);
    const reach = (34 + (b % 3) * 14) * (0.65 + progress * 0.55);
    const segs = 4;

    ctx.beginPath();
    ctx.moveTo(x, y);
    let px = x;
    let py = y;
    for (let s = 1; s <= segs; s++) {
      const t = s / segs;
      const jitter = Math.sin(ev.seed * 7 + b * 13 + s * 5 + flickerStep * 3.1) * (10 * (1 - t * 0.35));
      const perpX = -Math.sin(baseAngle);
      const perpY = Math.cos(baseAngle);
      px = x + Math.cos(baseAngle) * reach * t + perpX * jitter;
      py = y + Math.sin(baseAngle) * reach * t + perpY * jitter;
      ctx.lineTo(px, py);
    }

    ctx.globalAlpha = inv * 0.78;
    ctx.strokeStyle = '#06b6d4';
    ctx.lineWidth = 3.0 * inv + 0.8;
    ctx.stroke();

    ctx.globalAlpha = inv * 0.96;
    ctx.strokeStyle = '#f0f9ff';
    ctx.lineWidth = 1.2;
    ctx.stroke();
  }

  // Impulsowy pierscien elektromagnetyczny
  const r = 10 + progress * 46;
  ctx.globalAlpha = inv * 0.65;
  ctx.strokeStyle = '#38bdf8';
  ctx.lineWidth = Math.max(0.8, inv * 2.2);
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.stroke();

  ctx.restore();
}

function drawGlitchEvent(ctx, ev, progress) {
  const inv = 1 - progress;
  const x = ev.x;
  const y = ev.y;
  const step = Math.floor(ev.life * 22);

  ctx.save();
  // Poziome paski zaklocen cyfrowych (chromatic split cyjan / magenta)
  for (let i = 0; i < 6; i++) {
    const hash = Math.sin(ev.seed * 11 + i * 7.3 + step * 2.9);
    const sliceY = y - 28 + i * 10 + hash * 4;
    const sliceW = (24 + Math.abs(hash) * 34) * (0.6 + progress * 0.7);
    const sliceH = (i % 2 === 0) ? 4.2 : 2.6;
    const shiftX = hash * (14 + progress * 22);

    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = inv * 0.72;
    ctx.fillStyle = '#22d3ee';
    ctx.fillRect(x + shiftX - sliceW * 0.5 - 3, sliceY, sliceW, sliceH);

    ctx.fillStyle = '#f43f5e';
    ctx.fillRect(x + shiftX - sliceW * 0.5 + 3, sliceY + 1, sliceW, sliceH);

    if (i % 2 === 0) {
      ctx.globalAlpha = inv * 0.82;
      ctx.fillStyle = '#f8fafc';
      ctx.fillRect(x + shiftX - sliceW * 0.3, sliceY + 0.5, sliceW * 0.6, sliceH * 0.6);
    }
  }

  // Digital diamond frame zanikajacy po wybuchu
  const sz = 14 + progress * 34;
  ctx.globalCompositeOperation = 'lighter';
  ctx.globalAlpha = inv * 0.6;
  ctx.strokeStyle = '#d946ef';
  ctx.lineWidth = 1.6;
  ctx.strokeRect(x - sz, y - sz * 1.15, sz * 2, sz * 2.3);
  ctx.restore();
}

/**
 * Aktualizuje i renderuje aktywne efekty eliminacji (wywolywane raz na klatke w swiecie).
 */
export function stepAndDrawKillEffects(ctx) {
  if (!ctx) return;
  const nowMs = (typeof performance !== 'undefined') ? performance.now() : Date.now();
  if (nowMs - killFxState.lastDrawFrameMs < 8) return;
  const dt = killFxState.lastStepMs > 0
    ? Math.min(0.05, Math.max(0.001, (nowMs - killFxState.lastStepMs) * 0.001))
    : 0.016;
  killFxState.lastStepMs = nowMs;
  killFxState.lastDrawFrameMs = nowMs;

  let anyActive = false;
  const evs = killFxState.events;
  const pts = killFxState.particles;
  for (let i = 0; i < evs.length; i++) {
    if (evs[i].active) { anyActive = true; break; }
  }
  if (!anyActive) {
    for (let i = 0; i < pts.length; i++) {
      if (pts[i].active) { anyActive = true; break; }
    }
  }
  if (!anyActive) return;

  ctx.save();
  // 1. Zdarzenia glowne (blyski, luki, pasy glitch)
  for (let i = 0; i < evs.length; i++) {
    const ev = evs[i];
    if (!ev.active) continue;
    ev.life += dt;
    if (ev.life >= ev.maxLife) {
      ev.active = false;
      continue;
    }
    const p = ev.life / ev.maxLife;
    if (ev.type === 'killfx_solar') drawSolarEvent(ctx, ev, p);
    else if (ev.type === 'killfx_tesla') drawTeslaEvent(ctx, ev, p);
    else drawGlitchEvent(ctx, ev, p);
  }

  // 2. Czasteczki towarzyszace
  for (let i = 0; i < pts.length; i++) {
    const pt = pts[i];
    if (!pt.active) continue;
    pt.life += dt;
    if (pt.life >= pt.maxLife) {
      pt.active = false;
      continue;
    }
    const progress = pt.life / pt.maxLife;
    const alpha = Math.max(0, 1 - progress);

    if (pt.kind === 'solar_ash') {
      pt.vx += Math.sin(pt.life * 7.5 + pt.seed) * 32 * dt;
      pt.vx *= Math.pow(0.45, dt);
      pt.vy = pt.vy * Math.pow(0.55, dt) - 18 * dt;
      pt.x += pt.vx * dt;
      pt.y += pt.vy * dt;
      pt.angle += pt.vAngle * dt;

      ctx.globalCompositeOperation = 'source-over';
      ctx.globalAlpha = alpha * 0.9;
      ctx.save();
      ctx.translate(pt.x, pt.y);
      ctx.rotate(pt.angle);
      ctx.fillStyle = pt.color;
      ctx.fillRect(-pt.w * 0.5, -pt.h * 0.5, pt.w, pt.h);
      if (progress < 0.45) {
        ctx.fillStyle = pt.coreColor;
        ctx.fillRect(-pt.w * 0.5, -pt.h * 0.5, pt.w * 0.45, pt.h);
      }
      ctx.restore();
    } else if (pt.kind === 'solar_ember') {
      pt.vx *= Math.pow(0.32, dt);
      pt.vy = pt.vy * Math.pow(0.38, dt) - 48 * dt;
      pt.x += pt.vx * dt;
      pt.y += pt.vy * dt;

      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = alpha * 0.95;
      const s = pt.w * (0.45 + alpha * 0.55);
      ctx.fillStyle = pt.color;
      ctx.beginPath();
      ctx.moveTo(pt.x, pt.y - s);
      ctx.lineTo(pt.x + s * 0.65, pt.y);
      ctx.lineTo(pt.x, pt.y + s);
      ctx.lineTo(pt.x - s * 0.65, pt.y);
      ctx.closePath();
      ctx.fill();
    } else if (pt.kind === 'tesla_spark') {
      pt.vy += 180 * dt;
      pt.vx *= Math.pow(0.45, dt);
      pt.x += pt.vx * dt;
      pt.y += pt.vy * dt;
      const ang = Math.atan2(pt.vy, pt.vx);

      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = alpha * 0.95;
      ctx.save();
      ctx.translate(pt.x, pt.y);
      ctx.rotate(ang);
      const len = pt.w * (0.5 + alpha * 0.5);
      ctx.fillStyle = pt.color;
      ctx.fillRect(-len * 0.5, -pt.h * 0.5, len, pt.h);
      ctx.fillStyle = pt.coreColor;
      ctx.fillRect(-len * 0.3, -0.5, len * 0.6, 1.0);
      ctx.restore();
    } else {
      // glitch_pixel — skokowy ruch cyfrowy
      pt.vx *= Math.pow(0.28, dt);
      pt.vy *= Math.pow(0.35, dt);
      pt.x += pt.vx * dt;
      pt.y += pt.vy * dt;

      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = alpha * (Math.sin(pt.life * 32 + pt.seed) > -0.45 ? 0.92 : 0.25);
      ctx.fillStyle = pt.color;
      ctx.fillRect(pt.x - pt.w * 0.5, pt.y - pt.h * 0.5, pt.w, pt.h);
    }
  }
  ctx.restore();
}

/**
 * Rysuje powtarzalna demonstracje Kill FX na scenie przymierzalni sklepu (zero alokacji).
 */
export function drawKillFxPreviewDemo(ctx, fxType, cx, cy, nowSec) {
  if (!ctx || !VALID_KILL_FX[fxType]) return;
  const cycle = 1.45;
  const t = nowSec % cycle;
  const dur = (fxType === 'killfx_solar') ? 0.95 : 0.85;
  if (t > dur) return;
  const p = t / dur;
  const fakeEv = {
    x: cx,
    y: cy,
    life: t,
    maxLife: dur,
    seed: Math.floor(nowSec / cycle) * 1.73
  };
  if (fxType === 'killfx_solar') {
    drawSolarEvent(ctx, fakeEv, p);
  } else if (fxType === 'killfx_tesla') {
    drawTeslaEvent(ctx, fakeEv, p);
  } else {
    drawGlitchEvent(ctx, fakeEv, p);
  }
}
