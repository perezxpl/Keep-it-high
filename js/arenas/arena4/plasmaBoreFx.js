// =========================================================================
// ARENAS/ARENA4/PLASMABOREFX.JS - VFX PROGRESYWNEGO PRZEWIERTU TERMICZNEGO P-03
// Czysty modul-lisc (0 importow, 0 cykli DAG):
// - Warstwa 1 (drawPlasmaBoreRockGlow): przyciete ctx.clip() do kolizji
//   planetoidy subtelne przegrzanie u wejscia (source-over, alpha <= 0.18,
//   max ~45% glebokosci) oraz 4 cienkie, poszarpane, rozgaleziajace sie
//   pekniecia zaru w skale (#ea580c / #f97316, bez bialego rdzenia).
// - Warstwa 2 (drawPlasmaBoreSplashRays): 6 wyraznie rozdzielonych,
//   zwezajacych sie ku koncowi promieni rozbryzgowych w szerokim wachlarzu
//   +/-46 deg z rozwidleniami Y w ostatnich 30% dlugosci w palecie wiazki P-03
//   (#0284c7 / #38bdf8 + ostry rdzen #bae6fd / #f0f9ff) oraz pula szybko
//   gasnacych iskier rozbryzgowych MAX_BORE_SPARKS = 64.
// ZERO shadowBlur, ZERO gradientow, ZERO ctx.filter, ZERO alokacji w draw/update.
// ZERO EMOJIS.
// =========================================================================

export const MAX_BORE_SPARKS = 64;
export const plasmaBoreFxStats = { clipCalls: 0 };

export const orbitalPlasmaBoreSparks = new Array(MAX_BORE_SPARKS);
for (let i = 0; i < MAX_BORE_SPARKS; i++) {
  orbitalPlasmaBoreSparks[i] = {
    active: false,
    x: 0,
    y: 0,
    vx: 0,
    vy: 0,
    life: 0,
    maxLife: 0.22,
    size: 2.8,
    color: '#f0f9ff'
  };
}

let _boreSparkCursor = 0;
let _boreRng = 0x51a7b0e3;

const DEG = Math.PI / 180;

// Prealokowane bufory wspolrzednych (0 alokacji na klatke)
const _crackPtsBuf = new Float64Array(10);  // 5 wezlow x (x, y)
const _crackForkBuf = new Float64Array(6);  // 3 wezly rozwidlenia pekniecia
const _rayPtsBuf = new Float64Array(10);    // 5 wezlow x (x, y) [0, 0.25, 0.50, 0.70, 1.00]
const _rayForkBuf = new Float64Array(6);    // 3 wezly rozwidlenia Y w ostatnich 30%

// 4 cienkie, rozgaleziajace sie pekniecia zaru w skale (warstwa 1)
const _CRACK_ANGLES = new Float64Array([-34 * DEG, -11 * DEG, 13 * DEG, 36 * DEG]);
const _CRACK_REACH_FRACS = new Float64Array([0.72, 0.92, 0.88, 0.68]);
const _CRACK_FORK_SIDES = new Float64Array([-1, 1, -1, 1]);
const _CRACK_TIER_WIDTHS = new Float64Array([0.88, 1.00, 0.96, 0.86]);

// 6 wyraznie odseparowanych promieni rozbryzgowych w szerokim wachlarzu +/-46 deg:
// odstepy katowe 17..20 deg gwarantujace wyrazne ciemne przerwy na zoom ~ 0.115
const _RAY_BASE_ANGLES = new Float64Array([
  -45 * DEG,
  -26 * DEG,
  -9 * DEG,
  11 * DEG,
  28 * DEG,
  46 * DEG
]);
// Asymetryczne zasiegi: srodkowe 85-100%, posrednie 65-82%, skrajne boczne 45-62%
const _RAY_REACH_FRACS = new Float64Array([0.56, 0.78, 1.00, 0.91, 0.71, 0.50]);
const _RAY_TIER_WIDTHS = new Float64Array([0.80, 0.92, 1.00, 0.98, 0.90, 0.78]);
const _RAY_FORK_SIDES = new Float64Array([-1, -1, -1, 1, 1, 1]);
const _RAY_NODE_FRACS = new Float64Array([0.0, 0.25, 0.50, 0.70, 1.00]);
const _TAPER_4SEG = new Float64Array([1.00, 0.70, 0.45, 0.26]);
const _TAPER_2SEG = new Float64Array([0.62, 0.30]);

function clamp01(v) {
  return v < 0 ? 0 : (v > 1 ? 1 : v);
}

function nextBoreRand() {
  _boreRng = (Math.imul(_boreRng, 1664525) + 1013904223) >>> 0;
  return _boreRng / 4294967296;
}

export function spawnPlasmaBoreSparks(hitX, hitY, dirX, dirY, depth, halfAngle, progress, count = 2) {
  void halfAngle;
  if (!Number.isFinite(hitX) || !Number.isFinite(hitY) || !Number.isFinite(depth) || depth < 14) return;
  const dLen = Math.hypot(dirX, dirY);
  const ux = dLen > 1e-5 ? (dirX / dLen) : -1;
  const uy = dLen > 1e-5 ? (dirY / dLen) : 0;
  const baseAng = Math.atan2(uy, ux);
  const prog = clamp01(Number.isFinite(progress) ? progress : 0);

  for (let n = 0; n < count; n++) {
    const sp = orbitalPlasmaBoreSparks[_boreSparkCursor];
    _boreSparkCursor = (_boreSparkCursor + 1) % MAX_BORE_SPARKS;

    // Iskry odrywaja sie z koncowek 6 odnog i pryskaja dalej w glab oraz na boki
    const rayIdx = Math.floor(nextBoreRand() * 6) % 6;
    const isOuter = rayIdx === 0 || rayIdx === 5;
    const extraSplay = isOuter ? ((rayIdx === 0 ? -1 : 1) * 0.12) : 0;
    const rayAng = baseAng + _RAY_BASE_ANGLES[rayIdx] + extraSplay + (nextBoreRand() - 0.5) * 0.10;
    const rayReach = depth * _RAY_REACH_FRACS[rayIdx];
    const startFrac = 0.65 + nextBoreRand() * 0.35;
    const startDist = rayReach * startFrac;
    const cosR = Math.cos(rayAng);
    const sinR = Math.sin(rayAng);

    const spreadAng = rayAng + (nextBoreRand() - 0.5) * 0.85;
    const speed = 185 + nextBoreRand() * 245 + prog * 95;
    const life = 0.13 + nextBoreRand() * 0.14;

    sp.active = true;
    sp.x = hitX + cosR * startDist;
    sp.y = hitY + sinR * startDist;
    sp.vx = Math.cos(spreadAng) * speed;
    sp.vy = Math.sin(spreadAng) * speed;
    sp.life = life;
    sp.maxLife = life;
    sp.size = 2.4 + nextBoreRand() * 2.0 + prog * 1.0;

    // Paleta cyjanowo-biala z pojedynczymi zlotymi akcentami (~12%)
    const cPick = nextBoreRand();
    if (cPick < 0.12) sp.color = '#fde047';
    else if (cPick < 0.34) sp.color = '#38bdf8';
    else if (cPick < 0.66) sp.color = '#bae6fd';
    else sp.color = '#f0f9ff';
  }
}

export function updatePlasmaBoreFx(safeDt) {
  const dt = (typeof safeDt === 'number' && safeDt > 0 && safeDt < 0.1) ? safeDt : (1 / 60);
  const drag = Math.max(0.68, 1 - dt * 2.8);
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

function strokeTaperedPolyline(ctx, buf, segCount, taperLUT, color, alpha, baseW, minW) {
  if (segCount < 1 || alpha <= 0.01) return;
  ctx.strokeStyle = color;
  ctx.globalAlpha = alpha;
  for (let s = 0; s < segCount; s++) {
    const w = baseW * taperLUT[s];
    ctx.lineWidth = w > minW ? w : minW;
    ctx.beginPath();
    ctx.moveTo(buf[s * 2], buf[s * 2 + 1]);
    ctx.lineTo(buf[(s + 1) * 2], buf[(s + 1) * 2 + 1]);
    ctx.stroke();
  }
}

function fillTipNeedle(ctx, x, y, ux, uy, len, halfW, color, alpha) {
  if (len <= 1 || alpha <= 0.01) return;
  const px = -uy;
  const py = ux;
  ctx.fillStyle = color;
  ctx.globalAlpha = alpha;
  ctx.beginPath();
  ctx.moveTo(x + ux * len, y + uy * len);
  ctx.lineTo(x + px * halfW, y + py * halfW);
  ctx.lineTo(x - ux * (len * 0.40), y - uy * (len * 0.40));
  ctx.lineTo(x - px * halfW, y - py * halfW);
  ctx.closePath();
  ctx.fill();
}

/**
 * Warstwa 1: Subtelne przegrzanie i 4 cienkie pekniecia zaru w samej skale
 * przyciete ctx.clip() w lokalnym ukladzie trafionej planetoidy.
 * Normalny tryb source-over (ZERO przepalonego stozka w lighter, ZERO bialego rdzenia).
 * ZERO shadowBlur, ZERO gradientow, ZERO ctx.filter, ZERO alokacji.
 */
export function drawPlasmaBoreRockGlow(ctx, ps, beams, nowTime) {
  if (!ctx || !ps || !ps.id || !Array.isArray(beams)) return;

  let activeBeam = null;
  for (let i = 0; i < beams.length; i++) {
    const bm = beams[i];
    if (bm && bm.active && bm.boreActive && bm.borePlanetoidId === ps.id && bm.boreProgress > 0.04 && bm.boreDepth > 8) {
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
  if (typeof ctx.clip === 'function') { plasmaBoreFxStats.clipCalls++; ctx.clip(); }

  const prevComp = ctx.globalCompositeOperation || 'source-over';
  const prevCap = ctx.lineCap || 'butt';
  const tNow = Number.isFinite(nowTime) ? nowTime : 0;
  const prog = clamp01(activeBeam.boreProgress || 0);
  const depth = Math.max(8, activeBeam.boreDepth || 0);
  const pulse = 0.90 + 0.10 * Math.sin(tNow * 15.0);

  ctx.save();
  ctx.translate(localX, localY);
  ctx.rotate(localAng);
  ctx.globalCompositeOperation = 'source-over';
  ctx.lineCap = 'round';

  // 1. Bardzo subtelna, przygaszona ciemno-czerwono-bursztynowa poswiata u wejscia (alpha <= 0.18, promien <= 45% depth)
  const outerGlowR = Math.min(depth * 0.45, 190);
  if (outerGlowR > 6) {
    ctx.fillStyle = '#7f1d1d';
    ctx.globalAlpha = Math.min(0.18, (0.08 + 0.09 * prog) * pulse);
    ctx.beginPath();
    ctx.arc(0, 0, outerGlowR, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#9a3412';
    ctx.globalAlpha = Math.min(0.15, (0.06 + 0.08 * prog) * pulse);
    ctx.beginPath();
    ctx.arc(0, 0, outerGlowR * 0.60, 0, Math.PI * 2);
    ctx.fill();
  }

  // 2. 4 cienkie, poszarpane, rozgaleziajace sie pekniecia zaru w skale (#ea580c / #f97316, grubosc 6-10 px, bez bialego rdzenia)
  for (let ci = 0; ci < 4; ci++) {
    const cAng = _CRACK_ANGLES[ci];
    const cLen = depth * _CRACK_REACH_FRACS[ci];
    if (cLen < 10) continue;
    const cosC = Math.cos(cAng);
    const sinC = Math.sin(cAng);
    const pxC = -sinC;
    const pyC = cosC;

    _crackPtsBuf[0] = 0;
    _crackPtsBuf[1] = 0;
    const jagScale = Math.min(1, cLen / 110) * (0.45 + 0.55 * prog);
    for (let s = 1; s <= 4; s++) {
      const frac = s * 0.25;
      const dist = cLen * frac;
      const env = s === 4 ? 0.50 : 1.0;
      const jag = (Math.sin(ci * 4.1 + s * 3.2 + tNow * 4.5) * 11 + Math.cos(ci * 5.7 - s * 4.1) * 6) * env * jagScale;
      _crackPtsBuf[s * 2] = cosC * dist + pxC * jag;
      _crackPtsBuf[s * 2 + 1] = sinC * dist + pyC * jag;
    }

    const crackW = (6.0 + 3.6 * prog) * _CRACK_TIER_WIDTHS[ci];
    const crackAlpha = Math.min(0.65, (0.45 + 0.18 * prog) * pulse);
    const innerAlpha = Math.min(0.65, (0.47 + 0.16 * prog) * pulse);

    strokePolylineFromBuf(ctx, _crackPtsBuf, 5, '#ea580c', crackAlpha, crackW);
    strokePolylineFromBuf(ctx, _crackPtsBuf, 5, '#f97316', innerAlpha, Math.max(2.6, crackW * 0.50));

    // Rozgalezienie pekniecia od wezla 2
    if (cLen > 38) {
      const forkAng = cAng + _CRACK_FORK_SIDES[ci] * (0.30 + 0.05 * (ci & 1));
      const fLen = cLen * 0.34;
      const fx0 = _crackPtsBuf[4];
      const fy0 = _crackPtsBuf[5];
      const fCos = Math.cos(forkAng);
      const fSin = Math.sin(forkAng);
      const fJit = Math.sin(tNow * 6.0 + ci * 2.7) * 5 * jagScale;

      _crackForkBuf[0] = fx0;
      _crackForkBuf[1] = fy0;
      _crackForkBuf[2] = fx0 + fCos * (fLen * 0.52) - fSin * fJit;
      _crackForkBuf[3] = fy0 + fSin * (fLen * 0.52) + fCos * fJit;
      _crackForkBuf[4] = fx0 + fCos * fLen;
      _crackForkBuf[5] = fy0 + fSin * fLen;

      strokePolylineFromBuf(ctx, _crackForkBuf, 3, '#ea580c', Math.max(0.45, crackAlpha * 0.86), Math.max(3.6, crackW * 0.65));
      strokePolylineFromBuf(ctx, _crackForkBuf, 3, '#f97316', Math.max(0.45, innerAlpha * 0.88), Math.max(2.0, crackW * 0.34));
    }
  }

  ctx.restore();
  ctx.globalAlpha = 1;
  ctx.lineCap = prevCap;
  ctx.globalCompositeOperation = prevComp;
  ctx.restore();
}

/**
 * Warstwa 2: 6 wyraznie rozdzielonych, zwezajacych sie ku koncowi promieni
 * rozbryzgowych w szerokim wachlarzu +/-46 deg (paleta P-03: #0284c7/#38bdf8
 * + ostry rdzen #bae6fd/#f0f9ff) z rozwidleniem Y w ostatnich 30% dlugosci
 * oraz szybko gasnace iskry rozbryzgowe (MAX_BORE_SPARKS = 64).
 * ZERO shadowBlur, ZERO gradientow, ZERO ctx.filter, ZERO alokacji.
 */
export function drawPlasmaBoreSplashRays(ctx, beams, nowTime) {
  if (!ctx) return;

  let hasAnyBeam = false;
  if (Array.isArray(beams)) {
    for (let i = 0; i < beams.length; i++) {
      const bm = beams[i];
      if (bm && bm.active && bm.boreActive && bm.boreProgress > 0.04 && bm.boreDepth > 8) {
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
      if (!bm || !bm.active || !bm.boreActive || bm.boreProgress <= 0.04 || bm.boreDepth <= 8) continue;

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
      const shimmer = 0.88 + 0.12 * Math.sin(tNow * 32.0 + i * 1.7);

      // 6 osobnych, szeroko rozstawionych promieni (-45, -26, -9, +11, +28, +46 deg)
      for (let ri = 0; ri < 6; ri++) {
        const wobbleAng = Math.sin(tNow * (19 + ri * 4.3) + ri * 2.25) * 0.032;
        const rAng = baseAng + _RAY_BASE_ANGLES[ri] + wobbleAng;
        const rLen = depth * _RAY_REACH_FRACS[ri] * (0.93 + 0.07 * Math.sin(tNow * (25 + ri * 3.1) + ri));
        if (rLen < 8) continue;

        const cosR = Math.cos(rAng);
        const sinR = Math.sin(rAng);
        const pxR = -sinR;
        const pyR = cosR;
        const tierW = _RAY_TIER_WIDTHS[ri];
        const forkSide = _RAY_FORK_SIDES[ri];
        const isExtremeSide = ri === 0 || ri === 5;
        const sideBendSign = ri === 0 ? -1 : (ri === 5 ? 1 : 0);
        const jagScale = Math.min(1, rLen / 120) * (0.35 + 0.65 * prog);

        _rayPtsBuf[0] = hx;
        _rayPtsBuf[1] = hy;
        for (let s = 1; s <= 4; s++) {
          const frac = _RAY_NODE_FRACS[s];
          const dist = rLen * frac;
          const env = s === 4 ? 0.55 : Math.sin(frac * Math.PI);
          let lat = (
            Math.sin(tNow * (39 + ri * 5.1) + s * 3.5 + ri * 1.8) * 10
            + Math.cos(tNow * (27 + ri * 3.9) - s * 4.9) * 5.5
          ) * env * jagScale;

          // Skrajne boczne promienie odginaja sie jeszcze bardziej na boki u konca
          if (isExtremeSide && s >= 3) {
            lat += sideBendSign * dist * (s === 4 ? 0.14 : 0.055);
          } else if (s === 4 && prog > 0.12) {
            // Lekkie odgiecie glownego czubka przeciwnie do rozwidlenia Y
            lat -= forkSide * (rLen * 0.032);
          }

          _rayPtsBuf[s * 2] = hx + cosR * dist + pxR * lat;
          _rayPtsBuf[s * 2 + 1] = hy + sinR * dist + pyR * lat;
        }

        const outerBaseW = (11.0 + 6.5 * prog) * tierW;
        const coreBaseW = (6.0 + 3.8 * prog) * tierW;
        const outerAlpha = Math.min(0.50, Math.max(0.35, (0.37 + 0.12 * prog) * shimmer));
        const coreAlpha = (0.80 + 0.16 * prog) * shimmer;

        // Zewnetrzna otoczka w palecie wiazki (#0284c7 / #38bdf8, alpha 0.35-0.50, zwezajaca sie)
        const outerColor = (ri === 2 || ri === 3) ? '#38bdf8' : '#0284c7';
        strokeTaperedPolyline(ctx, _rayPtsBuf, 4, _TAPER_4SEG, outerColor, outerAlpha, outerBaseW, 2.8);

        // Cienki, ostry rdzen (#bae6fd / #f0f9ff, 6-10 px u nasady -> 2-3 px na czubku)
        const coreColor = isExtremeSide ? '#bae6fd' : '#f0f9ff';
        strokeTaperedPolyline(ctx, _rayPtsBuf, 4, _TAPER_4SEG, coreColor, coreAlpha, coreBaseW, 2.0);

        // Iglowata koncowka promienia
        const tipX = _rayPtsBuf[8];
        const tipY = _rayPtsBuf[9];
        const tipDx = tipX - _rayPtsBuf[6];
        const tipDy = tipY - _rayPtsBuf[7];
        const tipLenSeg = Math.hypot(tipDx, tipDy);
        const tUx = tipLenSeg > 1e-4 ? (tipDx / tipLenSeg) : cosR;
        const tUy = tipLenSeg > 1e-4 ? (tipDy / tipLenSeg) : sinR;
        const tipNeedleLen = (9 + 8 * prog) * tierW;
        fillTipNeedle(ctx, tipX, tipY, tUx, tUy, tipNeedleLen, 1.8 + 1.1 * prog, coreColor, 0.88 * shimmer);

        // Rozwidlenie Y w ostatnich 30% dlugosci (od wezla 3 = 70% zasiegu)
        if (prog > 0.10 && rLen > 26) {
          const forkAng = rAng + forkSide * ((isExtremeSide ? 0.36 : 0.28) + 0.05 * Math.sin(tNow * 16 + ri));
          const fLen = rLen * (0.30 + 0.06 * prog);
          const fCos = Math.cos(forkAng);
          const fSin = Math.sin(forkAng);
          const fx0 = _rayPtsBuf[6];
          const fy0 = _rayPtsBuf[7];
          const fJit = Math.sin(tNow * 36 + ri * 2.7) * 5.5 * jagScale;

          _rayForkBuf[0] = fx0;
          _rayForkBuf[1] = fy0;
          _rayForkBuf[2] = fx0 + fCos * (fLen * 0.52) - fSin * fJit;
          _rayForkBuf[3] = fy0 + fSin * (fLen * 0.52) + fCos * fJit;
          _rayForkBuf[4] = fx0 + fCos * fLen;
          _rayForkBuf[5] = fy0 + fSin * fLen;

          strokeTaperedPolyline(ctx, _rayForkBuf, 2, _TAPER_2SEG, '#0284c7', Math.max(0.35, outerAlpha * 0.90), outerBaseW * 0.80, 2.4);
          strokeTaperedPolyline(ctx, _rayForkBuf, 2, _TAPER_2SEG, '#bae6fd', coreAlpha * 0.90, coreBaseW * 0.72, 1.8);
          fillTipNeedle(ctx, _rayForkBuf[4], _rayForkBuf[5], fCos, fSin, tipNeedleLen * 0.68, 1.4 + 0.7 * prog, '#bae6fd', 0.82 * shimmer);
        }
      }
    }
  }

  // Szybko gasnace iskry rozbryzgowe u koncowek odnog (MAX_BORE_SPARKS = 64)
  if (hasAnySpark) {
    for (let i = 0; i < MAX_BORE_SPARKS; i++) {
      const sp = orbitalPlasmaBoreSparks[i];
      if (!sp.active) continue;
      const frac = clamp01(sp.life / Math.max(0.05, sp.maxLife));
      ctx.strokeStyle = sp.color;
      ctx.globalAlpha = frac;
      ctx.lineWidth = Math.max(1.8, sp.size * (0.45 + 0.55 * frac));
      ctx.beginPath();
      ctx.moveTo(sp.x - sp.vx * 0.032, sp.y - sp.vy * 0.032);
      ctx.lineTo(sp.x, sp.y);
      ctx.stroke();
    }
  }

  ctx.globalAlpha = 1;
  ctx.lineCap = prevCap;
  ctx.globalCompositeOperation = prevComp;
}
