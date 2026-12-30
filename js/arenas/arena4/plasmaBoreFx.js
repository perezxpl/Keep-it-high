// =========================================================================
// ARENAS/ARENA4/PLASMABOREFX.JS - VFX PROGRESYWNEGO PRZEWIERTU TERMICZNEGO P-03
// Czysty modul-lisc (0 importow, 0 cykli DAG):
// - Warstwa 1 (drawPlasmaBoreRockGlow): przyciety ctx.clip() do kolizji
//   planetoidy goracy wachlarz przegrzania (#dc2626/#ea580c) oraz 5 poszarpanych,
//   rozgaleziajacych sie zyl roztopionej skaly (#fb923c/#fde047).
// - Warstwa 2 (drawPlasmaBoreSplashRays): 6 rozedrganych promieni rozbryzgowych
//   w glab stozka +/-32 deg z rozwidleniami (#38bdf8/#7dd3fc/#fb923c + rdzen #e0f2fe)
//   widocznych takze w jaskiniach za sciana i czytelnych z panoramy (zoom ~0.115),
//   wraz z prealokowana pula iskier MAX_BORE_SPARKS = 64.
// ZERO shadowBlur, ZERO gradientow, ZERO ctx.filter, ZERO alokacji w draw/update.
// ZERO EMOJIS.
// =========================================================================

export const MAX_BORE_SPARKS = 64;

export const orbitalPlasmaBoreSparks = new Array(MAX_BORE_SPARKS);
for (let i = 0; i < MAX_BORE_SPARKS; i++) {
  orbitalPlasmaBoreSparks[i] = {
    active: false,
    x: 0,
    y: 0,
    vx: 0,
    vy: 0,
    life: 0,
    maxLife: 0.30,
    size: 3.5,
    color: '#e0f2fe'
  };
}

let _boreSparkCursor = 0;
let _boreRng = 0x51a7b0e3;

// Prealokowane bufory wspolrzednych (0 alokacji na klatke)
const _veinPtsBuf = new Float64Array(10);   // 5 wezlow x (x, y)
const _veinForkBuf = new Float64Array(6);   // 3 wezly rozwidlenia zyly
const _rayPtsBuf = new Float64Array(10);    // 5 wezlow x (x, y)
const _rayForkBuf = new Float64Array(6);    // 3 wezly rozwidlenia promienia

// 5 zyl roztopionej skaly w glab i na boki
const _VEIN_ANGLE_FRACS = new Float64Array([0.0, -0.40, 0.42, -0.84, 0.86]);
const _VEIN_REACH_FRACS = new Float64Array([0.98, 0.84, 0.82, 0.66, 0.64]);
const _VEIN_FORK_SIDES = new Float64Array([1, -1, 1, -1, 1]);

// 6 promieni rozbryzgowych: 2 centralne (100%), 2 posrednie (~78%, +/-16 deg), 2 skrajne (~58%, +/-29 deg)
const _RAY_ANGLE_FRACS = new Float64Array([-0.14, 0.14, -0.50, 0.50, -0.90, 0.90]);
const _RAY_REACH_FRACS = new Float64Array([1.00, 0.96, 0.78, 0.78, 0.58, 0.58]);
const _RAY_TIER_WIDTHS = new Float64Array([1.00, 0.96, 0.82, 0.82, 0.68, 0.68]);
const _RAY_FORK_SIDES = new Float64Array([-1, 1, -1, 1, -1, 1]);

const DEFAULT_HALF_ANGLE = 32 * Math.PI / 180;

function clamp01(v) {
  return v < 0 ? 0 : (v > 1 ? 1 : v);
}

function nextBoreRand() {
  _boreRng = (Math.imul(_boreRng, 1664525) + 1013904223) >>> 0;
  return _boreRng / 4294967296;
}

export function spawnPlasmaBoreSparks(hitX, hitY, dirX, dirY, depth, halfAngle, progress, count = 2) {
  if (!Number.isFinite(hitX) || !Number.isFinite(hitY) || !Number.isFinite(depth) || depth < 14) return;
  const dLen = Math.hypot(dirX, dirY);
  const ux = dLen > 1e-5 ? (dirX / dLen) : -1;
  const uy = dLen > 1e-5 ? (dirY / dLen) : 0;
  const baseAng = Math.atan2(uy, ux);
  const halfAng = (Number.isFinite(halfAngle) && halfAngle > 0.05) ? halfAngle : DEFAULT_HALF_ANGLE;
  const prog = clamp01(Number.isFinite(progress) ? progress : 0);

  for (let n = 0; n < count; n++) {
    const sp = orbitalPlasmaBoreSparks[_boreSparkCursor];
    _boreSparkCursor = (_boreSparkCursor + 1) % MAX_BORE_SPARKS;

    // Czesc iskier wedruje w glab wzdluz odnog, czesc rozbryzguje sie na koncowkach
    const rayIdx = Math.floor(nextBoreRand() * 6) % 6;
    const rayAng = baseAng + _RAY_ANGLE_FRACS[rayIdx] * halfAng + (nextBoreRand() - 0.5) * 0.14;
    const rayReach = depth * _RAY_REACH_FRACS[rayIdx];
    const startFrac = 0.22 + nextBoreRand() * 0.74;
    const startDist = rayReach * startFrac;
    const cosR = Math.cos(rayAng);
    const sinR = Math.sin(rayAng);

    const spreadAng = rayAng + (nextBoreRand() - 0.5) * 0.92;
    const speed = 155 + nextBoreRand() * 240 + prog * 110;
    const life = 0.18 + nextBoreRand() * 0.20;

    sp.active = true;
    sp.x = hitX + cosR * startDist;
    sp.y = hitY + sinR * startDist;
    sp.vx = Math.cos(spreadAng) * speed;
    sp.vy = Math.sin(spreadAng) * speed;
    sp.life = life;
    sp.maxLife = life;
    sp.size = 3.0 + nextBoreRand() * 2.8 + prog * 1.4;

    const cPick = nextBoreRand();
    if (prog > 0.35 && cPick < 0.30) sp.color = '#fb923c';
    else if (prog > 0.50 && cPick < 0.44) sp.color = '#fde047';
    else if (cPick < 0.72) sp.color = '#7dd3fc';
    else sp.color = '#e0f2fe';
  }
}

export function updatePlasmaBoreFx(safeDt) {
  const dt = (typeof safeDt === 'number' && safeDt > 0 && safeDt < 0.1) ? safeDt : (1 / 60);
  const drag = Math.max(0.70, 1 - dt * 2.4);
  for (let i = 0; i < MAX_BORE_SPARKS; i++) {
    const sp = orbitalPlasmaBoreSparks[i];
    if (!sp.active) continue;
    sp.life -= dt;
    if (sp.life <= 0) {
      sp.active = false;
      continue;
    }
    sp.x += sp.vx * dt;
    sp.y += sp.vy * dt;
    sp.vx *= drag;
    sp.vy *= drag;
  }
}

export function resetPlasmaBoreFx() {
  for (let i = 0; i < MAX_BORE_SPARKS; i++) {
    orbitalPlasmaBoreSparks[i].active = false;
  }
  _boreSparkCursor = 0;
  _boreRng = 0x51a7b0e3;
}

function fillBoreFanSector(ctx, entryHalfW, depth, halfAng, color, alpha) {
  if (depth <= 2 || alpha <= 0.01) return;
  const c0 = Math.cos(-halfAng);
  const s0 = Math.sin(-halfAng);
  const c1 = Math.cos(-halfAng * 0.45);
  const s1 = Math.sin(-halfAng * 0.45);
  const c2 = Math.cos(halfAng * 0.45);
  const s2 = Math.sin(halfAng * 0.45);
  const c3 = Math.cos(halfAng);
  const s3 = Math.sin(halfAng);

  ctx.fillStyle = color;
  ctx.globalAlpha = alpha;
  ctx.beginPath();
  ctx.moveTo(-6, -entryHalfW);
  ctx.lineTo(depth * c0, depth * s0);
  ctx.lineTo(depth * 1.05 * c1, depth * 1.05 * s1);
  ctx.lineTo(depth * 1.08, 0);
  ctx.lineTo(depth * 1.05 * c2, depth * 1.05 * s2);
  ctx.lineTo(depth * c3, depth * s3);
  ctx.lineTo(-6, entryHalfW);
  ctx.closePath();
  ctx.fill();
}

function strokePolylineFromBuf(ctx, buf, nodeCount, color, alpha, lineWidth) {
  if (nodeCount < 2 || alpha <= 0.01) return;
  ctx.strokeStyle = color;
  ctx.globalAlpha = alpha;
  ctx.lineWidth = lineWidth;
  ctx.beginPath();
  ctx.moveTo(buf[0], buf[1]);
  for (let n = 1; n < nodeCount; n++) {
    ctx.lineTo(buf[n * 2], buf[n * 2 + 1]);
  }
  ctx.stroke();
}

function fillTipStar(ctx, x, y, ux, uy, len, halfW, color, alpha) {
  const px = -uy;
  const py = ux;
  ctx.fillStyle = color;
  ctx.globalAlpha = alpha;
  ctx.beginPath();
  ctx.moveTo(x + ux * len, y + uy * len);
  ctx.lineTo(x + px * halfW, y + py * halfW);
  ctx.lineTo(x - ux * (len * 0.55), y - uy * (len * 0.55));
  ctx.lineTo(x - px * halfW, y - py * halfW);
  ctx.closePath();
  ctx.fill();
}

/**
 * Warstwa 1: Przeswietlenie i pekanie samej skaly przyciete ctx.clip()
 * w lokalnym ukladzie trafionej planetoidy (wywolywane w renderer.js po sprite/skale).
 * ZERO shadowBlur, ZERO gradientow, ZERO ctx.filter, ZERO alokacji.
 */
export function drawPlasmaBoreRockGlow(ctx, ps, beams, nowTime) {
  if (!ctx || !ps || !ps.id || !Array.isArray(beams)) return;

  let activeBeam = null;
  for (let i = 0; i < beams.length; i++) {
    const bm = beams[i];
    if (bm && bm.active && bm.boreActive && bm.borePlanetoidId === ps.id && bm.boreDepth > 8) {
      activeBeam = bm;
      break;
    }
  }
  if (!activeBeam) return;

  const plats = ps.platforms;
  if (!Array.isArray(plats) || plats.length === 0) return;

  const bx = activeBeam.boreHitX;
  const by = activeBeam.boreHitY;
  const bdx = activeBeam.boreDirX;
  const bdy = activeBeam.boreDirY;
  if (!Number.isFinite(bx) || !Number.isFinite(by) || !Number.isFinite(bdx) || !Number.isFinite(bdy)) return;

  const dLen = Math.hypot(bdx, bdy);
  if (dLen <= 1e-5) return;
  const uxW = bdx / dLen;
  const uyW = bdy / dLen;

  const cosP = Number.isFinite(ps.cos) ? ps.cos : Math.cos(ps.angle || 0);
  const sinP = Number.isFinite(ps.sin) ? ps.sin : Math.sin(ps.angle || 0);
  const relX = bx - ps.cx;
  const relY = by - ps.cy;
  const localX = relX * cosP + relY * sinP;
  const localY = -relX * sinP + relY * cosP;
  const localDirX = uxW * cosP + uyW * sinP;
  const localDirY = -uxW * sinP + uyW * cosP;
  const localAng = Math.atan2(localDirY, localDirX);

  ctx.save();
  ctx.beginPath();
  let clippedAny = false;
  for (let pi = 0; pi < plats.length; pi++) {
    const plat = plats[pi];
    if (!plat || plat.isWall || plat.solid === false || !plat.isClosedPolygon) continue;
    const poly = plat.polygon;
    if (!Array.isArray(poly) || poly.length < 3) continue;
    ctx.moveTo(poly[0].localX, poly[0].localY);
    for (let v = 1; v < poly.length; v++) {
      ctx.lineTo(poly[v].localX, poly[v].localY);
    }
    ctx.closePath();
    clippedAny = true;
  }
  if (!clippedAny) {
    ctx.restore();
    return;
  }
  if (typeof ctx.clip === 'function') ctx.clip();

  const prevComp = ctx.globalCompositeOperation || 'source-over';
  const prevCap = ctx.lineCap || 'butt';
  const tNow = Number.isFinite(nowTime) ? nowTime : 0;
  const prog = clamp01(activeBeam.boreProgress || 0);
  const depth = Math.max(8, activeBeam.boreDepth || 0);
  const halfAng = (Number.isFinite(activeBeam.boreHalfAngle) && activeBeam.boreHalfAngle > 0.05)
    ? activeBeam.boreHalfAngle
    : DEFAULT_HALF_ANGLE;
  const pulse = 0.88 + 0.12 * Math.sin(tNow * 19.0);

  ctx.save();
  ctx.translate(localX, localY);
  ctx.rotate(localAng);
  ctx.globalCompositeOperation = 'lighter';
  ctx.lineCap = 'round';

  // 1. Zewnetrzna ciemnoczerwona i pomaranczowa poswiata przegrzania w glebi kamienia
  const entryHalfW = 28 + 20 * prog;
  fillBoreFanSector(ctx, entryHalfW * 1.25, depth * 1.06, halfAng * 1.14, '#dc2626', (0.28 + 0.36 * prog) * pulse);
  fillBoreFanSector(ctx, entryHalfW * 0.96, depth * 0.84, halfAng * 0.88, '#ea580c', (0.34 + 0.40 * prog) * pulse);
  fillBoreFanSector(ctx, entryHalfW * 0.65, depth * 0.50, halfAng * 0.62, '#fb923c', (0.42 + 0.38 * prog) * pulse);

  // 2. 5 rozgaleziajacych sie, poszarpanych zyl roztopionej skaly (#fb923c / #fde047)
  for (let vi = 0; vi < 5; vi++) {
    const vAng = _VEIN_ANGLE_FRACS[vi] * halfAng;
    const vLen = depth * _VEIN_REACH_FRACS[vi];
    if (vLen < 12) continue;
    const cosV = Math.cos(vAng);
    const sinV = Math.sin(vAng);
    const pxV = -sinV;
    const pyV = cosV;

    _veinPtsBuf[0] = 0;
    _veinPtsBuf[1] = 0;
    for (let s = 1; s <= 4; s++) {
      const frac = s * 0.25;
      const dist = vLen * frac;
      const env = s === 4 ? 0.55 : 1.0;
      const jag = (Math.sin(vi * 3.7 + s * 2.9 + tNow * 6.5) * 14 + Math.cos(vi * 5.1 - s * 4.3) * 8) * env * (0.45 + 0.55 * prog);
      _veinPtsBuf[s * 2] = cosV * dist + pxV * jag;
      _veinPtsBuf[s * 2 + 1] = sinV * dist + pyV * jag;
    }

    const baseW = (6.5 + 7.5 * prog) * (vi === 0 ? 1.12 : (vi < 3 ? 0.96 : 0.82));
    strokePolylineFromBuf(ctx, _veinPtsBuf, 5, '#fb923c', (0.62 + 0.32 * prog) * pulse, baseW);
    strokePolylineFromBuf(ctx, _veinPtsBuf, 5, '#fde047', (0.72 + 0.26 * prog) * pulse, Math.max(2.2, baseW * 0.44));

    // Boczne rozwidlenie zyly od wezla 2
    if (vLen > 42) {
      const forkAng = vAng + _VEIN_FORK_SIDES[vi] * (0.28 + 0.06 * (vi & 1));
      const fLen = vLen * 0.36;
      const fx0 = _veinPtsBuf[4];
      const fy0 = _veinPtsBuf[5];
      const fCos = Math.cos(forkAng);
      const fSin = Math.sin(forkAng);
      const fJit = Math.sin(tNow * 8.0 + vi * 2.3) * 7;
      _veinForkBuf[0] = fx0;
      _veinForkBuf[1] = fy0;
      _veinForkBuf[2] = fx0 + fCos * (fLen * 0.52) - fSin * fJit;
      _veinForkBuf[3] = fy0 + fSin * (fLen * 0.52) + fCos * fJit;
      _veinForkBuf[4] = fx0 + fCos * fLen;
      _veinForkBuf[5] = fy0 + fSin * fLen;

      strokePolylineFromBuf(ctx, _veinForkBuf, 3, '#fb923c', (0.52 + 0.30 * prog) * pulse, Math.max(3.5, baseW * 0.62));
      strokePolylineFromBuf(ctx, _veinForkBuf, 3, '#fde047', (0.64 + 0.28 * prog) * pulse, Math.max(1.8, baseW * 0.28));
    }
  }

  ctx.restore();
  ctx.globalAlpha = 1;
  ctx.lineCap = prevCap;
  ctx.globalCompositeOperation = prevComp;
  ctx.restore();
}

/**
 * Warstwa 2: 6 rozedrganych promieni rozbryzgowych przebijajacych sie w glab i na boki
 * (widocznych rowniez w pustych jaskiniach za sciana oraz czytelnych z zoom ~ 0.115)
 * + pula iskier MAX_BORE_SPARKS = 64.
 * ZERO shadowBlur, ZERO gradientow, ZERO ctx.filter, ZERO alokacji.
 */
export function drawPlasmaBoreSplashRays(ctx, beams, nowTime) {
  if (!ctx) return;

  let hasAnyBeam = false;
  if (Array.isArray(beams)) {
    for (let i = 0; i < beams.length; i++) {
      const bm = beams[i];
      if (bm && bm.active && bm.boreActive && bm.boreDepth > 18) {
        hasAnyBeam = true;
        break;
      }
    }
  }
  let hasAnySpark = false;
  for (let i = 0; i < MAX_BORE_SPARKS; i++) {
    if (orbitalPlasmaBoreSparks[i].active) {
      hasAnySpark = true;
      break;
    }
  }
  if (!hasAnyBeam && !hasAnySpark) return;

  const prevComp = ctx.globalCompositeOperation || 'source-over';
  const prevCap = ctx.lineCap || 'butt';
  const tNow = Number.isFinite(nowTime) ? nowTime : 0;

  ctx.globalCompositeOperation = 'lighter';
  ctx.lineCap = 'round';

  if (hasAnyBeam) {
    for (let i = 0; i < beams.length; i++) {
      const bm = beams[i];
      if (!bm || !bm.active || !bm.boreActive || bm.boreDepth <= 18) continue;

      const hx = bm.boreHitX;
      const hy = bm.boreHitY;
      const dx = bm.boreDirX;
      const dy = bm.boreDirY;
      if (!Number.isFinite(hx) || !Number.isFinite(hy) || !Number.isFinite(dx) || !Number.isFinite(dy)) continue;

      const dLen = Math.hypot(dx, dy);
      if (dLen <= 1e-5) continue;
      const baseAng = Math.atan2(dy / dLen, dx / dLen);
      const depth = bm.boreDepth;
      const prog = clamp01(bm.boreProgress || 0);
      const halfAng = (Number.isFinite(bm.boreHalfAngle) && bm.boreHalfAngle > 0.05)
        ? bm.boreHalfAngle
        : DEFAULT_HALF_ANGLE;
      const shimmer = 0.86 + 0.14 * Math.sin(tNow * 34.0 + i * 1.7);

      // 6 nieregularnych, rozedrganych promieni rozbryzgowych w glab stozka +/-32 deg
      for (let ri = 0; ri < 6; ri++) {
        const wobbleAng = Math.sin(tNow * (21 + ri * 4.7) + ri * 2.15) * 0.045;
        const rAng = baseAng + _RAY_ANGLE_FRACS[ri] * halfAng + wobbleAng;
        const rLen = depth * _RAY_REACH_FRACS[ri] * (0.90 + 0.10 * Math.sin(tNow * (27 + ri * 3.1) + ri));
        if (rLen < 14) continue;

        const cosR = Math.cos(rAng);
        const sinR = Math.sin(rAng);
        const pxR = -sinR;
        const pyR = cosR;
        const tierW = _RAY_TIER_WIDTHS[ri];

        _rayPtsBuf[0] = hx;
        _rayPtsBuf[1] = hy;
        for (let s = 1; s <= 4; s++) {
          const frac = s * 0.25;
          const dist = rLen * frac;
          const env = s === 4 ? 0.65 : Math.sin(frac * Math.PI);
          const jag = (
            Math.sin(tNow * (42 + ri * 5.3) + s * 3.4 + ri * 1.9) * 18
            + Math.cos(tNow * (29 + ri * 3.7) - s * 5.1) * 10
          ) * env * (0.40 + 0.60 * prog);
          _rayPtsBuf[s * 2] = hx + cosR * dist + pxR * jag;
          _rayPtsBuf[s * 2 + 1] = hy + sinR * dist + pyR * jag;
        }

        const outerW = (10.0 + 9.0 * prog) * tierW;
        const coreW = (3.6 + 3.6 * prog) * tierW;

        // Przy wysokim nagrzaniu (prog > 0.25) cieply miks #fb923c pod plazmowa smuga
        if (prog > 0.25) {
          const hotAlpha = clamp01((prog - 0.25) / 0.75) * 0.62 * shimmer;
          strokePolylineFromBuf(ctx, _rayPtsBuf, 5, '#fb923c', hotAlpha, outerW * 1.38);
        }

        // Glowna energetyczna smuga (#38bdf8 -> przy duzym prog miks z #7dd3fc)
        const outerColor = (prog > 0.55 && (ri & 1) === 1) ? '#7dd3fc' : '#38bdf8';
        strokePolylineFromBuf(ctx, _rayPtsBuf, 5, outerColor, (0.62 + 0.34 * prog) * shimmer, outerW);
        // Cienki, ostry bialo-cyjanowy rdzen (#e0f2fe)
        strokePolylineFromBuf(ctx, _rayPtsBuf, 5, '#e0f2fe', (0.78 + 0.22 * prog) * shimmer, coreW);

        // Koncowka promienia: ostry rozblysk rozbryzgu
        const tipX = _rayPtsBuf[8];
        const tipY = _rayPtsBuf[9];
        const tipSize = (14 + 18 * prog) * tierW;
        fillTipStar(ctx, tipX, tipY, cosR, sinR, tipSize, tipSize * 0.36, prog > 0.55 ? '#fb923c' : '#38bdf8', 0.76 * shimmer);
        fillTipStar(ctx, tipX, tipY, cosR, sinR, tipSize * 0.62, tipSize * 0.22, '#e0f2fe', 0.94 * shimmer);

        // Boczne rozwidlenie odnogi od przedostatniego wezla (widoczne gdy przewiert sie poglebia)
        if (prog > 0.18 && rLen > 48) {
          const forkSide = _RAY_FORK_SIDES[ri];
          const forkAng = rAng + forkSide * (0.34 + 0.08 * Math.sin(tNow * 17 + ri));
          const fLen = rLen * (0.28 + 0.12 * prog);
          const fCos = Math.cos(forkAng);
          const fSin = Math.sin(forkAng);
          const fx0 = _rayPtsBuf[4];
          const fy0 = _rayPtsBuf[5];
          const fJit = Math.sin(tNow * 38 + ri * 2.7) * 9 * prog;

          _rayForkBuf[0] = fx0;
          _rayForkBuf[1] = fy0;
          _rayForkBuf[2] = fx0 + fCos * (fLen * 0.52) - fSin * fJit;
          _rayForkBuf[3] = fy0 + fSin * (fLen * 0.52) + fCos * fJit;
          _rayForkBuf[4] = fx0 + fCos * fLen;
          _rayForkBuf[5] = fy0 + fSin * fLen;

          strokePolylineFromBuf(ctx, _rayForkBuf, 3, prog > 0.50 ? '#7dd3fc' : '#38bdf8', (0.54 + 0.32 * prog) * shimmer, outerW * 0.62);
          strokePolylineFromBuf(ctx, _rayForkBuf, 3, '#e0f2fe', (0.72 + 0.24 * prog) * shimmer, Math.max(2.0, coreW * 0.60));
          fillTipStar(ctx, _rayForkBuf[4], _rayForkBuf[5], fCos, fSin, tipSize * 0.52, tipSize * 0.20, '#e0f2fe', 0.85 * shimmer);
        }
      }
    }
  }

  // Wedrujace w glab iskry i rozbryzgi na koncowkach odnog (pula MAX_BORE_SPARKS = 64)
  if (hasAnySpark) {
    for (let i = 0; i < MAX_BORE_SPARKS; i++) {
      const sp = orbitalPlasmaBoreSparks[i];
      if (!sp.active) continue;
      const frac = clamp01(sp.life / Math.max(0.05, sp.maxLife));
      ctx.strokeStyle = sp.color;
      ctx.globalAlpha = frac;
      ctx.lineWidth = Math.max(2.0, sp.size * (0.45 + 0.55 * frac));
      ctx.beginPath();
      ctx.moveTo(sp.x - sp.vx * 0.036, sp.y - sp.vy * 0.036);
      ctx.lineTo(sp.x, sp.y);
      ctx.stroke();
    }
  }

  ctx.globalAlpha = 1;
  ctx.lineCap = prevCap;
  ctx.globalCompositeOperation = prevComp;
}
