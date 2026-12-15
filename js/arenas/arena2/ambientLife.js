// =========================================================================
// ARENAS/ARENA2/AMBIENTLIFE.JS - SUBTELNE ZYCIE TLA ARENY 2 (1:1 PARALAKSA UV)
// Warstwy tlowo-atmosferyczne zsynchronizowane z assets/arena2_bg.webp (2048x1228):
//   1. Kat obrotu wycietej turbiny + delikatna smuga swietlika nad jej otworem
//   2. Ozywienie malowanych wodospadow + niski opar znad sciekow
//   3. Pyl w snopach swiatla ze swietlikow + subtelne zawirowania powietrza turbiny
//   4. Krotkie buchy stonowanej pary z prawdziwych kolnierzy rur tla
//   5. Kapiacy kondensat z gornych rur/lukow + dyskretna sylwetka szczura w glebi
// ZERO lamp/swiatel, ZERO ctx.clip(), ZERO filter, ZERO shadowBlur, ZERO gradientow,
// ZERO gCO != 'source-over', ZERO alokacji w petli 60 FPS, ZERO Date.now(), ZERO EMOJIS.
// =========================================================================

export const ARENA2_TURBINE_UV = {
  cxU: 1023 / 2048, cyV: 642 / 1228,
  holeRU: 147 / 2048, holeRV: 147 / 1228,
  rotorHalfU: 160 / 2048, rotorHalfV: 160 / 1228
};

const WATERFALL_CHUTES = [
  { topU0: 0.283, topU1: 0.325, topV: 0.834, botU0: 0.294, botU1: 0.337, botV: 0.938 },
  { topU0: 0.675, topU1: 0.717, topV: 0.834, botU0: 0.663, botU1: 0.706, botV: 0.938 }
];

const SKYLIGHT_SHAFTS = [
  { topU0: 0.288, topU1: 0.324, topV: 0.145, botU0: 0.365, botU1: 0.425, botV: 0.440 },
  { topU0: 0.345, topU1: 0.418, topV: 0.055, botU0: 0.440, botU1: 0.540, botV: 0.475 },
  { topU0: 0.608, topU1: 0.654, topV: 0.155, botU0: 0.680, botU1: 0.742, botV: 0.430 }
];

const PIPE_STEAM_JOINTS = [
  { u: 0.236, v: 0.355, du: 0.013, dv: -0.011 },
  { u: 0.236, v: 0.548, du: -0.010, dv: -0.013 },
  { u: 0.312, v: 0.402, du: 0.011, dv: -0.012 },
  { u: 0.680, v: 0.562, du: -0.011, dv: -0.013 },
  { u: 0.764, v: 0.548, du: -0.013, dv: -0.011 }
];

const DRIP_SOURCES = [
  { u: 0.285, v0: 0.720, v1: 0.834 },
  { u: 0.712, v0: 0.720, v1: 0.834 },
  { u: 0.226, v0: 0.680, v1: 0.848 },
  { u: 0.318, v0: 0.415, v1: 0.576 },
  { u: 0.672, v0: 0.692, v1: 0.838 },
  { u: 0.765, v0: 0.365, v1: 0.556 }
];

const RAT_TRACKS = [
  { uStart: 0.244, uEnd: 0.324, vStart: 0.574, vEnd: 0.580 },
  { uStart: 0.688, uEnd: 0.758, vStart: 0.580, vEnd: 0.574 }
];

const WATERFALL_COUNT = 32;
const MIST_COUNT = 16;
const DUST_COUNT = 40;
const SWIRL_COUNT = 10;
const STEAM_COUNT = 22;
const DRIP_COUNT = 8;
const TWO_PI = Math.PI * 2;

export const arena2AmbientState = {
  time: 0, turbineAngle: 0, rngState: 0x5a71c3d9,
  steamNextDelay: 2.6, steamBurstJoint: 0, steamBurstLeft: 0, steamBurstTick: 0
};

function nextUnitRand() {
  let s = (arena2AmbientState.rngState + 0x6d2b79f5) | 0;
  arena2AmbientState.rngState = s;
  let t = Math.imul(s ^ (s >>> 15), 1 | s);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

function randRange(lo, hi) {
  return lo + (hi - lo) * nextUnitRand();
}

const _waterfallStreaks = [];
const _mistBands = [];
const _skylightDust = [];
const _turbineSwirls = [];
const _steamPuffs = [];
const _condensateDrips = [];
const _distantRat = { active: false, trackIdx: 0, dir: 1, progress: 0, speed: 0.44, waitTimer: 9.0, stridePhase: 0 };

function initPools() {
  _waterfallStreaks.length = 0;
  for (let i = 0; i < WATERFALL_COUNT; i++) {
    _waterfallStreaks.push({
      chuteIdx: i & 1, laneT: randRange(0.08, 0.92), progress: nextUnitRand(),
      speed: randRange(0.42, 0.76), lenNorm: randRange(0.14, 0.27),
      widthBase: randRange(1.2, 2.4), alphaMax: randRange(0.09, 0.19), lightTone: (i % 3) === 0
    });
  }

  _mistBands.length = 0;
  for (let i = 0; i < MIST_COUNT; i++) {
    const zone = i % 3;
    const baseU = zone === 0 ? randRange(0.24, 0.38) : (zone === 1 ? randRange(0.41, 0.59) : randRange(0.62, 0.76));
    _mistBands.push({
      baseU, baseV: randRange(0.845, 0.945), u: baseU, v: 0.89,
      spanU: randRange(0.038, 0.082), thicknessV: randRange(0.014, 0.028),
      phase: randRange(0, TWO_PI), alphaMax: randRange(0.042, 0.082), greenTint: (i & 1) === 0
    });
  }

  _skylightDust.length = 0;
  for (let i = 0; i < DUST_COUNT; i++) {
    const shaftIdx = i < 11 ? 0 : (i < 29 ? 1 : 2);
    _skylightDust.push({
      shaftIdx, s: randRange(0.08, 0.92), t: nextUnitRand(), speedT: randRange(0.022, 0.048),
      swayAmp: randRange(0.015, 0.045), swayFreq: randRange(0.35, 0.85), phase: randRange(0, TWO_PI),
      sizeBase: randRange(1.2, 2.3), alphaMax: randRange(0.11, 0.22)
    });
  }

  _turbineSwirls.length = 0;
  for (let i = 0; i < SWIRL_COUNT; i++) {
    _turbineSwirls.push({
      angle: (i / SWIRL_COUNT) * TWO_PI + randRange(-0.15, 0.15), radiusNorm: randRange(0.56, 0.93),
      arcLen: randRange(0.34, 0.68), angSpeed: randRange(0.36, 0.54), phase: randRange(0, TWO_PI),
      pulseFreq: randRange(0.45, 0.95), alphaMax: randRange(0.045, 0.085), widthBase: randRange(1.0, 1.6)
    });
  }

  _steamPuffs.length = 0;
  for (let i = 0; i < STEAM_COUNT; i++) {
    _steamPuffs.push({ active: false, u: 0, v: 0, vu: 0, vv: 0, age: 0, life: 1.0, r0: 3.0, r1: 12.0, alphaMax: 0.14 });
  }

  _condensateDrips.length = 0;
  for (let i = 0; i < DRIP_COUNT; i++) {
    const srcIdx = i % DRIP_SOURCES.length;
    _condensateDrips.push({ srcIdx, state: 0, timer: randRange(0.4, 4.8), v: DRIP_SOURCES[srcIdx].v0, vv: 0, splashTimer: 0 });
  }

  _distantRat.active = false; _distantRat.trackIdx = 0; _distantRat.dir = 1;
  _distantRat.progress = 0; _distantRat.speed = 0.44;
  _distantRat.waitTimer = randRange(12.0, 20.0); _distantRat.stridePhase = 0;
}

initPools();

export function resetArena2AmbientLife() {
  arena2AmbientState.time = 0; arena2AmbientState.turbineAngle = 0;
  arena2AmbientState.rngState = 0x5a71c3d9; arena2AmbientState.steamNextDelay = 2.6;
  arena2AmbientState.steamBurstJoint = 0; arena2AmbientState.steamBurstLeft = 0;
  arena2AmbientState.steamBurstTick = 0;
  initPools();
}

export function getArena2TurbineAngle() { return arena2AmbientState.turbineAngle; }

function spawnSteamPuff(jointIdx) {
  const j = PIPE_STEAM_JOINTS[jointIdx % PIPE_STEAM_JOINTS.length];
  for (let i = 0; i < _steamPuffs.length; i++) {
    const p = _steamPuffs[i];
    if (p.active) continue;
    p.active = true; p.age = 0; p.life = randRange(0.95, 1.55);
    p.u = j.u + randRange(-0.002, 0.002); p.v = j.v + randRange(-0.002, 0.002);
    p.vu = j.du * randRange(0.75, 1.25) + randRange(-0.003, 0.003);
    p.vv = j.dv * randRange(0.75, 1.25) - randRange(0.004, 0.010);
    p.r0 = randRange(2.4, 4.0); p.r1 = randRange(9.5, 15.0); p.alphaMax = randRange(0.09, 0.15);
    return;
  }
}

export function updateArena2AmbientLife(dt) {
  const safeDt = (typeof dt === 'number' && Number.isFinite(dt) && dt > 0) ? (dt > 0.05 ? 0.05 : dt) : (1 / 60);
  arena2AmbientState.time += safeDt;
  const t = arena2AmbientState.time;

  // Ciezkie, powolne obracanie wirnika turbiny (~0.245 rad/s z minimalna bezwladnoscia)
  const omega = 0.245 + 0.016 * Math.sin(t * 0.45);
  arena2AmbientState.turbineAngle = (arena2AmbientState.turbineAngle + omega * safeDt) % TWO_PI;

  for (let i = 0; i < _waterfallStreaks.length; i++) {
    const s = _waterfallStreaks[i];
    s.progress += s.speed * safeDt;
    if (s.progress >= 1.0) {
      s.progress -= 1.0;
      s.laneT = randRange(0.08, 0.92);
      s.speed = randRange(0.42, 0.76);
    }
  }

  for (let i = 0; i < _mistBands.length; i++) {
    const m = _mistBands[i];
    m.phase += safeDt * 0.65;
    m.u = m.baseU + Math.sin(m.phase) * 0.018;
    m.v = m.baseV - (0.5 + 0.5 * Math.sin(m.phase * 0.7 + i)) * 0.016;
  }

  for (let i = 0; i < _skylightDust.length; i++) {
    const d = _skylightDust[i];
    d.t += d.speedT * safeDt;
    if (d.t >= 1.0) {
      d.t -= 1.0;
      d.s = randRange(0.08, 0.92);
    }
  }

  for (let i = 0; i < _turbineSwirls.length; i++) {
    const sw = _turbineSwirls[i];
    sw.angle = (sw.angle + sw.angSpeed * safeDt) % TWO_PI;
  }

  if (arena2AmbientState.steamBurstLeft > 0) {
    arena2AmbientState.steamBurstTick -= safeDt;
    if (arena2AmbientState.steamBurstTick <= 0) {
      spawnSteamPuff(arena2AmbientState.steamBurstJoint);
      arena2AmbientState.steamBurstLeft--;
      arena2AmbientState.steamBurstTick = 0.065;
    }
  } else {
    arena2AmbientState.steamNextDelay -= safeDt;
    if (arena2AmbientState.steamNextDelay <= 0) {
      arena2AmbientState.steamBurstJoint = Math.floor(nextUnitRand() * PIPE_STEAM_JOINTS.length);
      arena2AmbientState.steamBurstLeft = 6 + Math.floor(nextUnitRand() * 3);
      arena2AmbientState.steamBurstTick = 0;
      arena2AmbientState.steamNextDelay = randRange(3.5, 7.5);
    }
  }

  for (let i = 0; i < _steamPuffs.length; i++) {
    const p = _steamPuffs[i];
    if (!p.active) continue;
    p.age += safeDt;
    if (p.age >= p.life) { p.active = false; continue; }
    p.u += p.vu * safeDt;
    p.v += p.vv * safeDt;
    p.vu *= 0.975;
    p.vv -= 0.008 * safeDt;
  }

  for (let i = 0; i < _condensateDrips.length; i++) {
    const dr = _condensateDrips[i];
    const src = DRIP_SOURCES[dr.srcIdx];
    if (dr.state === 0) {
      dr.timer -= safeDt;
      if (dr.timer <= 0) { dr.state = 1; dr.v = src.v0; dr.vv = 0.03; }
    } else if (dr.state === 1) {
      dr.vv += 0.48 * safeDt;
      dr.v += dr.vv * safeDt;
      if (dr.v >= src.v1) { dr.v = src.v1; dr.state = 2; dr.splashTimer = 0.18; }
    } else {
      dr.splashTimer -= safeDt;
      if (dr.splashTimer <= 0) {
        dr.state = 0;
        dr.srcIdx = (dr.srcIdx + 1 + Math.floor(nextUnitRand() * 2)) % DRIP_SOURCES.length;
        dr.timer = randRange(1.8, 5.8);
      }
    }
  }

  if (_distantRat.active) {
    _distantRat.progress += _distantRat.speed * safeDt;
    _distantRat.stridePhase += safeDt * 18.0;
    if (_distantRat.progress >= 1.0) {
      _distantRat.active = false;
      _distantRat.waitTimer = randRange(12.0, 24.0);
    }
  } else {
    _distantRat.waitTimer -= safeDt;
    if (_distantRat.waitTimer <= 0) {
      _distantRat.active = true;
      _distantRat.trackIdx = nextUnitRand() < 0.65 ? 0 : 1;
      _distantRat.dir = nextUnitRand() < 0.5 ? 1 : -1;
      _distantRat.progress = 0;
      _distantRat.speed = randRange(0.38, 0.54);
      _distantRat.stridePhase = 0;
    }
  }
}

export function drawArena2AmbientLife(ctx, bgRect) {
  if (!ctx || !bgRect) return;
  const bx = bgRect.x;
  const by = bgRect.y;
  const bw = bgRect.w;
  const bh = bgRect.h;
  if (!Number.isFinite(bx) || !Number.isFinite(by) || !Number.isFinite(bw) || !Number.isFinite(bh) || bw <= 0 || bh <= 0) {
    return;
  }

  const scale = bw / 2048;
  const t = arena2AmbientState.time;
  ctx.save();

  // 1. Minimalna statyczna smuga swietlika nad gorno-lewa czescia obracajacej sie turbiny
  ctx.fillStyle = '#d2e0d6';
  ctx.globalAlpha = 0.055;
  ctx.beginPath();
  ctx.moveTo(bx + 0.422 * bw, by + 0.398 * bh);
  ctx.lineTo(bx + 0.492 * bw, by + 0.398 * bh);
  ctx.lineTo(bx + 0.546 * bw, by + 0.556 * bh);
  ctx.lineTo(bx + 0.456 * bw, by + 0.556 * bh);
  ctx.closePath();
  ctx.fill();

  // 2. Subtelne zawirowania powietrza przy otworze turbiny
  const tCx = bx + ARENA2_TURBINE_UV.cxU * bw;
  const tCy = by + ARENA2_TURBINE_UV.cyV * bh;
  const tRad = ARENA2_TURBINE_UV.holeRU * bw;
  ctx.lineCap = 'round';
  ctx.strokeStyle = '#bacec6';
  for (let i = 0; i < _turbineSwirls.length; i++) {
    const sw = _turbineSwirls[i];
    const a = sw.alphaMax * (0.45 + 0.55 * Math.sin(t * sw.pulseFreq + sw.phase));
    if (a <= 0.008) continue;
    ctx.globalAlpha = a;
    ctx.lineWidth = Math.max(0.8, sw.widthBase * scale);
    ctx.beginPath();
    ctx.arc(tCx, tCy, tRad * sw.radiusNorm, sw.angle, sw.angle + sw.arcLen);
    ctx.stroke();
  }

  // 3. Ozywienie malowanych wodospadow (pionowo-skosne smugi piany)
  for (let i = 0; i < _waterfallStreaks.length; i++) {
    const s = _waterfallStreaks[i];
    const ch = WATERFALL_CHUTES[s.chuteIdx];
    const p0 = s.progress;
    const pMid = p0 + s.lenNorm * 0.5;
    if (pMid > 1.0) continue;
    const a = s.alphaMax * Math.sin(Math.min(1, pMid) * Math.PI);
    if (a <= 0.01) continue;
    const topU = ch.topU0 + (ch.topU1 - ch.topU0) * s.laneT;
    const botU = ch.botU0 + (ch.botU1 - ch.botU0) * s.laneT;
    const cP1 = (p0 + s.lenNorm) > 1.0 ? 1.0 : (p0 + s.lenNorm);
    ctx.strokeStyle = s.lightTone ? '#cadbd1' : '#a4c4b6';
    ctx.globalAlpha = a;
    ctx.lineWidth = Math.max(1.0, s.widthBase * scale);
    ctx.beginPath();
    ctx.moveTo(bx + (topU + (botU - topU) * p0) * bw, by + (ch.topV + (ch.botV - ch.topV) * p0) * bh);
    ctx.lineTo(bx + (topU + (botU - topU) * cP1) * bw, by + (ch.topV + (ch.botV - ch.topV) * cP1) * bh);
    ctx.stroke();
  }

  // 4. Niski opar unoszacy sie nad wylotami kanalow na dole
  for (let i = 0; i < _mistBands.length; i++) {
    const m = _mistBands[i];
    const halfSpan = m.spanU * bw * 0.5;
    const mx = bx + m.u * bw;
    const my = by + m.v * bh;
    ctx.strokeStyle = m.greenTint ? '#94c29e' : '#aac4ba';
    ctx.globalAlpha = m.alphaMax * (0.62 + 0.38 * Math.sin(m.phase * 1.15));
    ctx.lineWidth = Math.max(4, m.thicknessV * bh);
    ctx.beginPath();
    ctx.moveTo(mx - halfSpan, my);
    ctx.lineTo(mx + halfSpan, my);
    ctx.stroke();
  }

  // 5. Pyl dryfujacy wylacznie wewnatrz snopow swiatla ze swietlikow
  ctx.fillStyle = '#dae4d6';
  for (let i = 0; i < _skylightDust.length; i++) {
    const d = _skylightDust[i];
    const sh = SKYLIGHT_SHAFTS[d.shaftIdx];
    const swayS = d.s + Math.sin(t * d.swayFreq + d.phase) * d.swayAmp;
    const cs = swayS < 0.04 ? 0.04 : (swayS > 0.96 ? 0.96 : swayS);
    const a = d.alphaMax * Math.sin(d.t * Math.PI) * Math.sin(cs * Math.PI);
    if (a <= 0.012) continue;
    const uLeft = sh.topU0 + (sh.botU0 - sh.topU0) * d.t;
    const uRight = sh.topU1 + (sh.botU1 - sh.topU1) * d.t;
    ctx.globalAlpha = a;
    ctx.beginPath();
    ctx.arc(bx + (uLeft + (uRight - uLeft) * cs) * bw, by + (sh.topV + (sh.botV - sh.topV) * d.t) * bh, Math.max(0.9, d.sizeBase * scale), 0, TWO_PI);
    ctx.fill();
  }

  // 6. Krotkie, stonowane buchy pary z kolnierzy rur tla
  ctx.fillStyle = '#b0c0bc';
  for (let i = 0; i < _steamPuffs.length; i++) {
    const p = _steamPuffs[i];
    if (!p.active) continue;
    const k = p.age / p.life;
    const a = p.alphaMax * (k < 0.2 ? (k / 0.2) : (1.0 - (k - 0.2) / 0.8));
    if (a <= 0.008) continue;
    ctx.globalAlpha = a;
    ctx.beginPath();
    ctx.arc(bx + p.u * bw, by + p.v * bh, Math.max(1.5, (p.r0 + (p.r1 - p.r0) * k) * scale), 0, TWO_PI);
    ctx.fill();
  }

  // 7. Kapiacy kondensat + 3-pikselowy rozprysk na dole
  ctx.strokeStyle = '#b2ccc2';
  ctx.fillStyle = '#b6d0c6';
  for (let i = 0; i < _condensateDrips.length; i++) {
    const dr = _condensateDrips[i];
    if (dr.state === 0) continue;
    const x = bx + DRIP_SOURCES[dr.srcIdx].u * bw;
    const y = by + dr.v * bh;
    if (dr.state === 1) {
      ctx.globalAlpha = 0.34;
      ctx.lineWidth = Math.max(1.0, 1.4 * scale);
      ctx.beginPath();
      ctx.moveTo(x, y - Math.max(3.0, 5.5 * scale));
      ctx.lineTo(x, y);
      ctx.stroke();
    } else {
      const spK = 1.0 - (dr.splashTimer / 0.18);
      const spread = (1.5 + spK * 3.0) * scale;
      const lift = (1.2 + Math.sin(spK * Math.PI) * 2.4) * scale;
      const sz = Math.max(1.2, 1.5 * scale);
      ctx.globalAlpha = 0.26 * (1.0 - spK);
      ctx.fillRect(x - spread, y - lift, sz, sz);
      ctx.fillRect(x + spread * 0.8, y - lift * 0.85, sz, sz);
    }
  }

  // 8. Dyskretna sylwetka malego szczura w glebokim cieniu na dalekiej polce tla
  if (_distantRat.active) {
    const tr = RAT_TRACKS[_distantRat.trackIdx];
    const prog = _distantRat.dir > 0 ? _distantRat.progress : (1.0 - _distantRat.progress);
    const a = 0.48 * Math.min(1, _distantRat.progress * 8, (1.0 - _distantRat.progress) * 8);
    if (a > 0.02) {
      const rx = bx + (tr.uStart + (tr.uEnd - tr.uStart) * prog) * bw;
      const ry = by + (tr.vStart + (tr.vEnd - tr.vStart) * prog) * bh;
      const d = _distantRat.dir;
      const phase = (Math.floor(_distantRat.stridePhase)) & 1;
      const s = Math.max(0.65, scale);
      const bodyLen = (phase === 0 ? 5.4 : 6.4) * s;
      const bodyH = (phase === 0 ? 2.8 : 2.3) * s;
      const hopY = (phase === 0 ? -0.6 : 0.0) * s;

      ctx.fillStyle = '#141d1b';
      ctx.globalAlpha = a;
      ctx.beginPath();
      ctx.ellipse(rx, ry - bodyH + hopY, bodyLen, bodyH, 0, 0, TWO_PI);
      ctx.fill();
      ctx.beginPath();
      ctx.arc(rx + d * (bodyLen * 0.92), ry - bodyH * 0.88 + hopY, 1.7 * s, 0, TWO_PI);
      ctx.fill();

      ctx.strokeStyle = '#141d1b';
      ctx.globalAlpha = a * 0.85;
      ctx.lineWidth = Math.max(0.8, 1.0 * s);
      ctx.beginPath();
      ctx.moveTo(rx - d * bodyLen * 0.9, ry - bodyH * 0.55 + hopY);
      ctx.lineTo(rx - d * (bodyLen + 4.8 * s), ry - bodyH * (phase === 0 ? 1.15 : 0.45) + hopY);
      ctx.stroke();
    }
  }

  ctx.globalAlpha = 1.0;
  ctx.restore();
}
