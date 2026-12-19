// =========================================================================
// ARENAS/ARENA4/BACKDROP.JS - WARSTWA 1: NIEBO KALDERY I 2 WARSTWY PARALAKSY
// Chlodny granat/popiol pod goraca magme + pre-baked offscreen tile'y
// ZERO ctx.shadowBlur, ZERO ctx.clip(), ZERO alokacji gradientow w petli draw()
// =========================================================================

const TILE_W = 2048;
const TILE_H_FAR = 760;
const TILE_H_MID = 680;
const SKY_STRIP_H = 256;

const backdropCache = {
  ready: false,
  scale: 1,
  skyStrip: null,
  farTile: null,
  midTile: null,
  ceilingStrip: null,
  hazeStrip: null
};

// Pre-alokowane pozycje swiatel ostrzegawczych na wiezach wiertniczych w warstwie 0.35x
const MID_BEACONS = [
  { x: 184, y: 274, phase: 0.2 },
  { x: 562, y: 238, phase: 1.9 },
  { x: 968, y: 286, phase: 3.4 },
  { x: 1318, y: 214, phase: 0.8 },
  { x: 1712, y: 262, phase: 4.7 },
  { x: 1938, y: 312, phase: 2.5 }
];

function createOffscreen(w, h) {
  if (typeof document === 'undefined') return null;
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.round(w));
  c.height = Math.max(1, Math.round(h));
  return c;
}

function buildSkyStrip() {
  const c = createOffscreen(1, SKY_STRIP_H);
  if (!c) return null;
  const ctx = c.getContext('2d');
  if (!ctx) return c;
  const g = ctx.createLinearGradient(0, 0, 0, SKY_STRIP_H);
  g.addColorStop(0.00, '#0A0D16');
  g.addColorStop(0.28, '#10121D');
  g.addColorStop(0.56, '#18141C');
  g.addColorStop(0.78, '#281515');
  g.addColorStop(0.92, '#381710');
  g.addColorStop(1.00, '#4A1B0E');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 1, SKY_STRIP_H);
  return c;
}

function buildHazeStrip() {
  const c = createOffscreen(1, 128);
  if (!c) return null;
  const ctx = c.getContext('2d');
  if (!ctx) return c;
  const g = ctx.createLinearGradient(0, 0, 0, 128);
  g.addColorStop(0.00, 'rgba(10, 13, 22, 0.34)');
  g.addColorStop(0.26, 'rgba(24, 20, 28, 0.0)');
  g.addColorStop(0.68, 'rgba(56, 23, 16, 0.0)');
  g.addColorStop(0.90, 'rgba(120, 38, 12, 0.14)');
  g.addColorStop(1.00, 'rgba(255, 110, 24, 0.24)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 1, 128);
  return c;
}

function buildCeilingStrip(scale) {
  const w = Math.round(1024 * scale);
  const h = Math.round(120 * scale);
  const c = createOffscreen(w, h);
  if (!c) return null;
  const ctx = c.getContext('2d');
  if (!ctx) return c;
  if (scale !== 1) ctx.scale(scale, scale);

  // Dalekie, subtelne nawisy stropowe kaldery (bez przytłaczania strefy skoków)
  ctx.fillStyle = '#070910';
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(1024, 0);
  ctx.lineTo(1024, 26);
  const pts = [
    [980, 44], [932, 22], [876, 62], [818, 28], [764, 52],
    [708, 18], [642, 74], [586, 30], [520, 46], [462, 20],
    [396, 68], [332, 26], [274, 54], [212, 18], [148, 60],
    [84, 30], [36, 48], [0, 26]
  ];
  for (let i = 0; i < pts.length; i++) {
    ctx.lineTo(pts[i][0], pts[i][1]);
  }
  ctx.closePath();
  ctx.fill();

  // Cienka popielata krawedz oswietlona rozproszonym swiatlem nieba
  ctx.strokeStyle = 'rgba(105, 118, 140, 0.16)';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(1024, 26);
  for (let i = 0; i < pts.length; i++) {
    ctx.lineTo(pts[i][0], pts[i][1]);
  }
  ctx.stroke();

  return c;
}

function drawLavaVeinPath(ctx, points) {
  if (!points || points.length < 2) return;
  ctx.beginPath();
  ctx.moveTo(points[0][0], points[0][1]);
  for (let i = 1; i < points.length; i++) {
    ctx.lineTo(points[i][0], points[i][1]);
  }

  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  // Szeroka poswiata tlenkowo-bursztynowa
  ctx.strokeStyle = 'rgba(180, 52, 12, 0.30)';
  ctx.lineWidth = 8;
  ctx.stroke();

  // Srodkowa zyla lawy
  ctx.strokeStyle = 'rgba(255, 106, 0, 0.62)';
  ctx.lineWidth = 2.8;
  ctx.stroke();

  // Rozzarzony rdzen
  ctx.strokeStyle = 'rgba(255, 209, 92, 0.72)';
  ctx.lineWidth = 1.0;
  ctx.stroke();
}

function buildFarCraterTile(scale) {
  const c = createOffscreen(TILE_W * scale, TILE_H_FAR * scale);
  if (!c) return null;
  const ctx = c.getContext('2d');
  if (!ctx) return c;
  if (scale !== 1) ctx.scale(scale, scale);

  // A. Tylna mgla dymu wulkanicznego (miękkie eliptyczne pasma bez gradientów na klatkę)
  ctx.fillStyle = 'rgba(30, 22, 32, 0.36)';
  ctx.beginPath();
  ctx.ellipse(290, 210, 340, 68, -0.03, 0, Math.PI * 2);
  ctx.ellipse(980, 175, 420, 74, 0.02, 0, Math.PI * 2);
  ctx.ellipse(1670, 225, 390, 64, -0.02, 0, Math.PI * 2);
  ctx.fill();

  // B. Najdalszy grzbiet krateru (chlodny granatowo-popielaty kontrast)
  const farRidge = [
    [0, 310], [110, 228], [218, 260], [340, 172], [456, 222], [588, 196],
    [712, 290], [835, 184], [964, 240], [1090, 152], [1228, 210], [1360, 272],
    [1495, 168], [1632, 228], [1768, 188], [1908, 258], [2048, 310]
  ];
  ctx.fillStyle = '#12131E';
  ctx.beginPath();
  ctx.moveTo(0, TILE_H_FAR);
  for (let i = 0; i < farRidge.length; i++) ctx.lineTo(farRidge[i][0], farRidge[i][1]);
  ctx.lineTo(TILE_W, TILE_H_FAR);
  ctx.closePath();
  ctx.fill();

  // Subtelna fasetowana jasna strona turni (chlodne swiatlo gorne, bez prostokatow)
  ctx.fillStyle = 'rgba(92, 102, 128, 0.08)';
  for (let i = 1; i < farRidge.length - 1; i++) {
    const prev = farRidge[i - 1];
    const peak = farRidge[i];
    const next = farRidge[i + 1];
    if (peak[1] < prev[1] && peak[1] < next[1]) {
      ctx.beginPath();
      ctx.moveTo(prev[0], prev[1]);
      ctx.lineTo(peak[0], peak[1]);
      ctx.lineTo((peak[0] + next[0]) * 0.5 - 12, Math.max(peak[1] + 180, next[1] + 120));
      ctx.lineTo(prev[0], prev[1] + 140);
      ctx.closePath();
      ctx.fill();
    }
  }

  // C. Drugi, blizszy pierscien kaldery z wyraznymi ciosami bazaltowymi
  const innerRidge = [
    [0, 390], [140, 316], [268, 354], [398, 268], [520, 342], [662, 304],
    [796, 378], [932, 294], [1072, 360], [1206, 286], [1346, 352], [1484, 306],
    [1624, 366], [1762, 296], [1906, 344], [2048, 390]
  ];
  const wallGrad = ctx.createLinearGradient(0, 260, 0, TILE_H_FAR);
  wallGrad.addColorStop(0.00, '#191620');
  wallGrad.addColorStop(0.55, '#151218');
  wallGrad.addColorStop(0.84, '#241414');
  wallGrad.addColorStop(1.00, '#3C180E');
  ctx.fillStyle = wallGrad;
  ctx.beginPath();
  ctx.moveTo(0, TILE_H_FAR);
  for (let i = 0; i < innerRidge.length; i++) ctx.lineTo(innerRidge[i][0], innerRidge[i][1]);
  ctx.lineTo(TILE_W, TILE_H_FAR);
  ctx.closePath();
  ctx.fill();

  // Ostre krawedzie odlamu na scianie krateru
  ctx.strokeStyle = 'rgba(116, 126, 148, 0.16)';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  for (let i = 0; i < innerRidge.length; i++) {
    if (i === 0) ctx.moveTo(innerRidge[i][0], innerRidge[i][1]);
    else ctx.lineTo(innerRidge[i][0], innerRidge[i][1]);
  }
  ctx.stroke();

  // D. Cienkie, zarzace sie zyly splywajacej lawy na scianach krateru
  drawLavaVeinPath(ctx, [[398, 288], [412, 356], [386, 440], [408, 540], [392, 650], [418, 758]]);
  drawLavaVeinPath(ctx, [[932, 310], [918, 390], [944, 480], [924, 578], [946, 676], [936, 758]]);
  drawLavaVeinPath(ctx, [[1206, 304], [1226, 392], [1202, 476], [1234, 560], [1214, 668], [1228, 758]]);
  drawLavaVeinPath(ctx, [[1762, 314], [1748, 396], [1770, 484], [1754, 588], [1778, 690], [1764, 758]]);

  // E. Dolne pasmo dymu podświetlone od lawy
  const baseGlow = ctx.createLinearGradient(0, TILE_H_FAR - 170, 0, TILE_H_FAR);
  baseGlow.addColorStop(0.00, 'rgba(255, 106, 0, 0.0)');
  baseGlow.addColorStop(0.68, 'rgba(210, 74, 14, 0.12)');
  baseGlow.addColorStop(1.00, 'rgba(255, 122, 24, 0.28)');
  ctx.fillStyle = baseGlow;
  ctx.fillRect(0, TILE_H_FAR - 170, TILE_W, 170);

  return c;
}

function drawDerrickTower(ctx, cx, baseY, h, topW, baseW) {
  const topY = baseY - h;
  const xTL = cx - topW * 0.5;
  const xTR = cx + topW * 0.5;
  const xBL = cx - baseW * 0.5;
  const xBR = cx + baseW * 0.5;

  // Glowne nogi kratownicy
  ctx.strokeStyle = '#14151C';
  ctx.lineWidth = 4.2;
  ctx.beginPath();
  ctx.moveTo(xBL, baseY); ctx.lineTo(xTL, topY);
  ctx.moveTo(xBR, baseY); ctx.lineTo(xTR, topY);
  ctx.stroke();

  // Krzyzulce kratownicowe
  const levels = 6;
  ctx.lineWidth = 2.0;
  ctx.strokeStyle = '#1D1F2A';
  for (let i = 0; i < levels; i++) {
    const t0 = i / levels;
    const t1 = (i + 1) / levels;
    const y0 = baseY - h * t0;
    const y1 = baseY - h * t1;
    const lx0 = xBL + (xTL - xBL) * t0;
    const rx0 = xBR + (xTR - xBR) * t0;
    const lx1 = xBL + (xTL - xBL) * t1;
    const rx1 = xBR + (xTR - xBR) * t1;
    ctx.beginPath();
    ctx.moveTo(lx0, y0); ctx.lineTo(rx0, y0);
    ctx.moveTo(lx0, y0); ctx.lineTo(rx1, y1);
    ctx.moveTo(rx0, y0); ctx.lineTo(lx1, y1);
    ctx.stroke();
  }

  // Pomost na szczycie wiezy
  ctx.fillStyle = '#171923';
  ctx.fillRect(xTL - 14, topY - 12, topW + 28, 14);
  ctx.fillStyle = '#252938';
  ctx.fillRect(xTL - 14, topY - 12, topW + 28, 3);

  // Iglica / komin wylotowy
  ctx.fillStyle = '#12131A';
  ctx.fillRect(cx - 4, topY - 46, 8, 34);
  ctx.fillStyle = '#2B2F3F';
  ctx.fillRect(cx - 7, topY - 48, 14, 5);
}

function drawBrokenPipeSpan(ctx, x1, y1, x2, y2, thickness) {
  ctx.strokeStyle = '#111218';
  ctx.lineWidth = thickness + 3;
  ctx.lineCap = 'butt';
  ctx.beginPath();
  ctx.moveTo(x1, y1);
  ctx.lineTo(x2, y2);
  ctx.stroke();

  ctx.strokeStyle = '#1F222E';
  ctx.lineWidth = thickness;
  ctx.beginPath();
  ctx.moveTo(x1, y1);
  ctx.lineTo(x2, y2);
  ctx.stroke();

  // Gorna chlodna krawedz odbicia nieba
  ctx.strokeStyle = 'rgba(130, 142, 165, 0.22)';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(x1, y1 - thickness * 0.42);
  ctx.lineTo(x2, y2 - thickness * 0.42);
  ctx.stroke();

  // Dolna ciepla krawedz od magmy
  ctx.strokeStyle = 'rgba(255, 122, 24, 0.24)';
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.moveTo(x1, y1 + thickness * 0.42);
  ctx.lineTo(x2, y2 + thickness * 0.42);
  ctx.stroke();
}

function buildMidIndustrialTile(scale) {
  const c = createOffscreen(TILE_W * scale, TILE_H_MID * scale);
  if (!c) return null;
  const ctx = c.getContext('2d');
  if (!ctx) return c;
  if (scale !== 1) ctx.scale(scale, scale);

  const base = TILE_H_MID;

  // A. Sylwetki wiez wiertniczych i instalacji geotermalnych
  drawDerrickTower(ctx, 184, base, 360, 26, 94);
  drawDerrickTower(ctx, 562, base, 396, 30, 108);
  drawDerrickTower(ctx, 968, base, 348, 24, 88);
  drawDerrickTower(ctx, 1318, base, 420, 32, 114);
  drawDerrickTower(ctx, 1712, base, 372, 28, 98);

  // Komin odgazowujacy ze skosnym wspornikiem
  ctx.fillStyle = '#12131A';
  ctx.fillRect(1916, base - 368, 44, 368);
  ctx.fillStyle = '#202430';
  ctx.fillRect(1916, base - 368, 12, 368);
  ctx.fillStyle = '#2C3142';
  ctx.fillRect(1910, base - 374, 56, 10);

  // B. Przerwane i podwieszone rurociagi geotermalne (z lukami zniszczen!)
  drawBrokenPipeSpan(ctx, 0, 412, 316, 420, 16);
  drawBrokenPipeSpan(ctx, 372, 434, 740, 404, 16);
  drawBrokenPipeSpan(ctx, 822, 418, 1148, 436, 14);
  drawBrokenPipeSpan(ctx, 1220, 402, 1598, 424, 18);
  drawBrokenPipeSpan(ctx, 1676, 440, 2048, 412, 16);

  // Nisze kolnierze na zerwanych koncowkach
  ctx.fillStyle = '#2A2F3D';
  for (const [fx, fy] of [[314, 420], [372, 434], [740, 404], [822, 418], [1148, 436], [1220, 402], [1598, 424], [1676, 440]]) {
    ctx.fillRect(fx - 3, fy - 12, 6, 24);
  }

  // Zwisajace kable / zerwane przewody pod rurociagiem
  ctx.strokeStyle = 'rgba(20, 22, 30, 0.90)';
  ctx.lineWidth = 2.0;
  ctx.beginPath();
  ctx.moveTo(316, 426); ctx.quadraticCurveTo(332, 492, 326, 540);
  ctx.moveTo(740, 410); ctx.quadraticCurveTo(768, 476, 756, 520);
  ctx.moveTo(1598, 430); ctx.quadraticCurveTo(1624, 498, 1618, 560);
  ctx.stroke();

  // C. Ciemny horyzont przemyslowo-bazaltowy u dolu warstwy 0.35x
  const skirt = [
    [0, 566], [128, 544], [244, 578], [412, 536], [562, 558], [728, 528],
    [892, 570], [1052, 538], [1214, 562], [1378, 524], [1542, 566], [1704, 540],
    [1868, 568], [2048, 566]
  ];
  const sGrad = ctx.createLinearGradient(0, 520, 0, base);
  sGrad.addColorStop(0.00, '#100E15');
  sGrad.addColorStop(0.65, '#171012');
  sGrad.addColorStop(1.00, '#2C130B');
  ctx.fillStyle = sGrad;
  ctx.beginPath();
  ctx.moveTo(0, base);
  for (let i = 0; i < skirt.length; i++) ctx.lineTo(skirt[i][0], skirt[i][1]);
  ctx.lineTo(TILE_W, base);
  ctx.closePath();
  ctx.fill();

  return c;
}

export function initCalderaBackdrop(scale = 1) {
  const safeScale = scale === 0.5 ? 0.5 : 1;
  if (backdropCache.ready && backdropCache.scale === safeScale) return;
  backdropCache.scale = safeScale;
  backdropCache.skyStrip = buildSkyStrip();
  backdropCache.hazeStrip = buildHazeStrip();
  backdropCache.ceilingStrip = buildCeilingStrip(safeScale);
  backdropCache.farTile = buildFarCraterTile(safeScale);
  backdropCache.midTile = buildMidIndustrialTile(safeScale);
  backdropCache.ready = true;
}

export function drawCalderaBackdrop(ctx, canvasW, canvasH, camX, camY, animTime = 0) {
  if (!backdropCache.ready) {
    initCalderaBackdrop(1);
  }

  // 1. Bazowe nocne niebo kaldery (chlodny granat/popiol -> ciepla luna przy magmie)
  if (backdropCache.skyStrip) {
    ctx.drawImage(backdropCache.skyStrip, 0, 0, canvasW, canvasH);
  } else {
    ctx.fillStyle = '#0A0D16';
    ctx.fillRect(0, 0, canvasW, canvasH);
  }

  // 2. Daleki pierscien krateru z zylami lawy (paralaksa 0.15x, pelne zapetlenie!)
  const farTile = backdropCache.farTile;
  if (farTile) {
    const farScrollX = ((-camX * 0.15) % TILE_W + TILE_W) % TILE_W;
    const farDrawY = Math.round(canvasH - TILE_H_FAR + 64 - camY * 0.04);
    for (let dx = farScrollX - TILE_W; dx < canvasW + TILE_W; dx += TILE_W) {
      ctx.drawImage(farTile, Math.round(dx), farDrawY, TILE_W, TILE_H_FAR);
    }
  }

  // 3. Zniszczona infrastruktura geotermalna w srednim planie (paralaksa 0.35x)
  const midTile = backdropCache.midTile;
  if (midTile) {
    const midScrollX = ((-camX * 0.35) % TILE_W + TILE_W) % TILE_W;
    const midDrawY = Math.round(canvasH - TILE_H_MID + 28 - camY * 0.08);
    for (let dx = midScrollX - TILE_W; dx < canvasW + TILE_W; dx += TILE_W) {
      ctx.drawImage(midTile, Math.round(dx), midDrawY, TILE_W, TILE_H_MID);

      // Przygaszone bursztynowe punkty ostrzegawcze na wiezach wiertniczych
      for (let bi = 0; bi < MID_BEACONS.length; bi++) {
        const b = MID_BEACONS[bi];
        const bx = dx + b.x;
        if (bx < -20 || bx > canvasW + 20) continue;
        const by = midDrawY + b.y;
        const pulse = 0.35 + 0.65 * Math.max(0, Math.sin(animTime * 2.1 + b.phase));
        ctx.fillStyle = `rgba(255, 138, 0, ${(0.22 * pulse).toFixed(3)})`;
        ctx.fillRect(bx - 6, by - 6, 12, 12);
        ctx.fillStyle = `rgba(255, 198, 96, ${(0.88 * pulse).toFixed(3)})`;
        ctx.fillRect(bx - 2, by - 2, 4, 4);
      }
    }
  }

  // 4. Delikatna mgla atmosferyczna rozdzielajaca tlo od areny walki (czytelne sylwetki!)
  if (backdropCache.hazeStrip) {
    ctx.drawImage(backdropCache.hazeStrip, 0, 0, canvasW, canvasH);
  }

  // 5. Subtelne gorne nawisy skalne (paralaksa 0.25x)
  if (backdropCache.ceilingStrip) {
    const ceilW = 1024;
    const ceilScrollX = ((-camX * 0.25) % ceilW + ceilW) % ceilW;
    const ceilY = Math.round(-camY * 0.05);
    for (let dx = ceilScrollX - ceilW; dx < canvasW + ceilW; dx += ceilW) {
      ctx.drawImage(backdropCache.ceilingStrip, Math.round(dx), ceilY, ceilW, 120);
    }
  }
}

export function getCalderaBackdropStatus() {
  return {
    ready: backdropCache.ready,
    scale: backdropCache.scale
  };
}
