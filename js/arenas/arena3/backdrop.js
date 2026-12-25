// =========================================================================
// ARENAS/ARENA3/BACKDROP.JS - WARSTWY 1 I 2: NOCNE NIEBO, KSIEZYC I PARALAKSA 3x
// Klimat nocnej dzungli Spec-Ops (Tajemnicza Dzungla / Sektor 03):
// - Warstwa 1: gradient nieba (#060B12 -> #0C1D24 -> #163036), kraterowy ksiezyc
//   z miekka poswiata (pre-baked radial), dryfujace chmury i smugi swiatla
// - Warstwa 2: 3 warstwy paralaksy (0.12x gory/palmy, 0.28x korony/ruiny/lampy #FF8A00,
//   0.48x zarosla/paprocie i niska dryfujaca mgla nad linia wody)
// ZERO ctx.shadowBlur, ZERO ctx.clip(), ZERO alokacji gradientow w petli draw().
// =========================================================================

const SKY_W = 2048;
const SKY_H = 640;
const CLOUD_W = 2048;
const CLOUD_H = 280;
const FAR_W = 2400;
const FAR_H = 560;
const MID_W = 2400;
const MID_H = 620;
const NEAR_W = 2400;
const NEAR_H = 420;

const backdropState = {
  ready: false,
  skyCanvas: null,
  moonSprite: null,
  cloudTile: null,
  moonbeamSprite: null,
  mistPuffSprite: null,
  amberGlowSprite: null,
  cyanGlowSprite: null,
  redGlowSprite: null,
  greenGlowSprite: null,
  farTile: null,
  midTile: null,
  nearTile: null
};

// Pre-alokowane punkty bursztynowych lampek ostrzegawczych (#FF8A00) na ruinach (0.28x)
const MID_OUTPOST_BEACONS = [
  { x: 438, y: 186, phase: 0.4, speed: 1.5, scale: 0.72 },
  { x: 836, y: 274, phase: 2.1, speed: 1.9, scale: 0.62 },
  { x: 1624, y: 248, phase: 3.7, speed: 1.4, scale: 0.68 },
  { x: 2012, y: 172, phase: 5.0, speed: 1.7, scale: 0.78 }
];

// Pre-alokowane pasma dryfujacej mgly nad linia wody (0.48x)
const LOW_MIST_BANDS = [
  { xNorm: 0.08, yOff: 0.00, w: 420, h: 86, speed: 12, alpha: 0.24, phase: 0.3 },
  { xNorm: 0.27, yOff: 0.03, w: 510, h: 98, speed: -9, alpha: 0.20, phase: 1.7 },
  { xNorm: 0.49, yOff: 0.01, w: 560, h: 108, speed: 11, alpha: 0.26, phase: 3.1 },
  { xNorm: 0.71, yOff: 0.04, w: 480, h: 92, speed: -10, alpha: 0.22, phase: 4.5 },
  { xNorm: 0.89, yOff: 0.02, w: 450, h: 88, speed: 8, alpha: 0.21, phase: 5.6 }
];

// Deterministyczny LCG dla powtarzalnego generowania nieba, palm i ruin
function makeRng(seedStart) {
  let s = seedStart >>> 0;
  return () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function createOffscreen(w, h) {
  if (typeof document === 'undefined') return null;
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.round(w));
  c.height = Math.max(1, Math.round(h));
  return c;
}

function buildGlowSprite(size, innerRgba, midRgba, outerRgba) {
  const c = createOffscreen(size, size);
  if (!c) return null;
  const ctx = c.getContext('2d');
  if (!ctx) return c;
  const half = size * 0.5;
  const g = ctx.createRadialGradient(half, half, 0, half, half, half);
  g.addColorStop(0.00, innerRgba);
  g.addColorStop(0.32, midRgba);
  g.addColorStop(0.72, outerRgba);
  g.addColorStop(1.00, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);
  return c;
}

function buildMistPuffSprite() {
  const w = 256;
  const h = 96;
  const c = createOffscreen(w, h);
  if (!c) return null;
  const ctx = c.getContext('2d');
  if (!ctx) return c;

  const puffs = [
    { x: 74, y: 52, rx: 72, ry: 34, a: 0.24 },
    { x: 128, y: 46, rx: 94, ry: 40, a: 0.30 },
    { x: 184, y: 54, rx: 68, ry: 32, a: 0.22 },
    { x: 112, y: 60, rx: 78, ry: 26, a: 0.18 },
    { x: 152, y: 58, rx: 74, ry: 25, a: 0.18 }
  ];
  for (let i = 0; i < puffs.length; i++) {
    const p = puffs[i];
    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.scale(1, p.ry / p.rx);
    const g = ctx.createRadialGradient(0, 0, p.rx * 0.08, 0, 0, p.rx);
    g.addColorStop(0.0, `rgba(132, 206, 214, ${p.a})`);
    g.addColorStop(0.55, `rgba(54, 118, 128, ${(p.a * 0.45).toFixed(3)})`);
    g.addColorStop(1.0, 'rgba(22, 48, 54, 0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(0, 0, p.rx, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
  return c;
}

function buildSkyCanvas() {
  const c = createOffscreen(SKY_W, SKY_H);
  if (!c) return null;
  const ctx = c.getContext('2d');
  if (!ctx) return c;

  // 1. Bogaty gradient nocnego tropikalnego nieba
  const sGrad = ctx.createLinearGradient(0, 0, 0, SKY_H);
  sGrad.addColorStop(0.00, '#060B12');
  sGrad.addColorStop(0.28, '#08121B');
  sGrad.addColorStop(0.56, '#0C1D24');
  sGrad.addColorStop(0.80, '#11272E');
  sGrad.addColorStop(1.00, '#163036');
  ctx.fillStyle = sGrad;
  ctx.fillRect(0, 0, SKY_W, SKY_H);

  // 2. Subtelna poswiata atmosferyczna w pasie mlecznej mgielki (pre-baked radial)
  const rng = makeRng(30917);
  for (let i = 0; i < 6; i++) {
    const nx = (0.12 + i * 0.16) * SKY_W;
    const ny = (0.18 + (i % 3) * 0.14) * SKY_H;
    const nr = 190 + (i % 2) * 80;
    const ng = ctx.createRadialGradient(nx, ny, 0, nx, ny, nr);
    ng.addColorStop(0.0, 'rgba(34, 88, 104, 0.10)');
    ng.addColorStop(0.6, 'rgba(18, 52, 64, 0.04)');
    ng.addColorStop(1.0, 'rgba(12, 29, 36, 0)');
    ctx.fillStyle = ng;
    ctx.beginPath();
    ctx.arc(nx, ny, nr, 0, Math.PI * 2);
    ctx.fill();
  }

  // 3. Organiczne, wielopoziomowe pole gwiazd (okragle punkty, zero topornych kwadratow)
  const starTints = [
    '210, 238, 252',
    '242, 248, 255',
    '192, 242, 228',
    '250, 236, 198'
  ];
  for (let i = 0; i < 165; i++) {
    const sx = rng() * SKY_W;
    const sy = Math.pow(rng(), 1.45) * (SKY_H * 0.64);
    const r = 0.55 + rng() * 0.95;
    const alpha = 0.18 + rng() * 0.52;
    const tint = starTints[i & 3];
    ctx.fillStyle = `rgba(${tint}, ${alpha.toFixed(2)})`;
    ctx.beginPath();
    ctx.arc(sx, sy, r, 0, Math.PI * 2);
    ctx.fill();
  }

  // 4. Kilka jasniejszych gwiazd nawigacyjnych z bardzo miekka aureola
  for (let i = 0; i < 18; i++) {
    const sx = rng() * SKY_W;
    const sy = Math.pow(rng(), 1.35) * (SKY_H * 0.52);
    const alpha = 0.45 + rng() * 0.35;

    ctx.fillStyle = `rgba(190, 235, 250, ${(alpha * 0.16).toFixed(2)})`;
    ctx.beginPath();
    ctx.arc(sx, sy, 3.6, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = `rgba(240, 250, 255, ${alpha.toFixed(2)})`;
    ctx.beginPath();
    ctx.arc(sx, sy, 1.3, 0, Math.PI * 2);
    ctx.fill();

    if (i < 6) {
      ctx.strokeStyle = `rgba(205, 240, 255, ${(alpha * 0.35).toFixed(2)})`;
      ctx.lineWidth = 0.9;
      ctx.beginPath();
      ctx.moveTo(sx - 5, sy);
      ctx.lineTo(sx + 5, sy);
      ctx.moveTo(sx, sy - 5);
      ctx.lineTo(sx, sy + 5);
      ctx.stroke();
    }
  }

  return c;
}

function buildMoonSprite() {
  const size = 340;
  const c = createOffscreen(size, size);
  if (!c) return null;
  const ctx = c.getContext('2d');
  if (!ctx) return c;

  const cx = size * 0.5;
  const cy = size * 0.5;
  const r = 42;

  // 1. Szeroka, wielostopniowa poswiata ksiezycowa (pre-baked radial, ZERO shadowBlur)
  const halo = ctx.createRadialGradient(cx, cy, r * 0.65, cx, cy, size * 0.5);
  halo.addColorStop(0.00, 'rgba(196, 236, 248, 0.24)');
  halo.addColorStop(0.24, 'rgba(136, 204, 224, 0.12)');
  halo.addColorStop(0.54, 'rgba(54, 120, 140, 0.045)');
  halo.addColorStop(1.00, 'rgba(12, 29, 36, 0)');
  ctx.fillStyle = halo;
  ctx.fillRect(0, 0, size, size);

  // 2. Pelniejsza, lekko przycmiona tarcza ksiezyca (organiczne cieniowanie)
  const discGrad = ctx.createRadialGradient(cx + r * 0.28, cy - r * 0.26, r * 0.08, cx - r * 0.10, cy + r * 0.10, r * 1.15);
  discGrad.addColorStop(0.00, '#eaf7fc');
  discGrad.addColorStop(0.42, '#c5e2ee');
  discGrad.addColorStop(0.74, '#8db4c6');
  discGrad.addColorStop(0.92, '#5c8194');
  discGrad.addColorStop(1.00, '#3e5e70');
  ctx.fillStyle = discGrad;
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.fill();

  // 3. Morza ksiezycowe (maria) i delikatne kratery (zmiekczone)
  const maria = [
    { dx: -11, dy: -9, rx: 15, ry: 10, rot: -0.35, a: 0.16 },
    { dx: 9, dy: -13, rx: 12, ry: 8, rot: 0.25, a: 0.14 },
    { dx: -5, dy: 11, rx: 16, ry: 9, rot: 0.18, a: 0.15 },
    { dx: 14, dy: 6, rx: 10, ry: 12, rot: -0.20, a: 0.12 },
    { dx: -16, dy: 3, rx: 10, ry: 8, rot: 0.40, a: 0.13 }
  ];
  for (let i = 0; i < maria.length; i++) {
    const m = maria[i];
    ctx.fillStyle = `rgba(38, 64, 82, ${m.a})`;
    ctx.beginPath();
    ctx.ellipse(cx + m.dx, cy + m.dy, m.rx, m.ry, m.rot, 0, Math.PI * 2);
    ctx.fill();
  }

  const craters = [
    { dx: -15, dy: 5, r: 5.8 },
    { dx: 11, dy: -4, r: 4.8 },
    { dx: -2, dy: -18, r: 4.2 },
    { dx: 5, dy: 17, r: 5.0 },
    { dx: 19, dy: -10, r: 3.2 },
    { dx: -18, dy: -14, r: 3.6 },
    { dx: -8, dy: 20, r: 3.0 }
  ];
  for (let i = 0; i < craters.length; i++) {
    const cr = craters[i];
    ctx.fillStyle = 'rgba(34, 58, 76, 0.20)';
    ctx.beginPath();
    ctx.arc(cx + cr.dx, cy + cr.dy, cr.r, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = 'rgba(232, 248, 255, 0.24)';
    ctx.lineWidth = 0.9;
    ctx.beginPath();
    ctx.arc(cx + cr.dx - 0.5, cy + cr.dy + 0.5, cr.r * 0.85, Math.PI * 0.9, Math.PI * 1.75);
    ctx.stroke();
  }

  // 4. Miekki gradient przymglenia dolno-lewej krawedzi (bez ostrego ciecia fazy)
  const limbGrad = ctx.createRadialGradient(cx - r * 0.55, cy + r * 0.42, r * 0.15, cx - r * 0.25, cy + r * 0.20, r * 1.12);
  limbGrad.addColorStop(0.00, 'rgba(10, 22, 34, 0.46)');
  limbGrad.addColorStop(0.55, 'rgba(12, 26, 38, 0.18)');
  limbGrad.addColorStop(1.00, 'rgba(12, 26, 38, 0.00)');
  ctx.fillStyle = limbGrad;
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.fill();

  // 5. Delikatny srebrzysty brzeg od strony swiatla
  ctx.strokeStyle = 'rgba(236, 250, 255, 0.42)';
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.arc(cx, cy, r - 0.7, -Math.PI * 0.48, Math.PI * 0.36);
  ctx.stroke();

  return c;
}

function buildCloudTile() {
  const c = createOffscreen(CLOUD_W, CLOUD_H);
  if (!c) return null;
  const ctx = c.getContext('2d');
  if (!ctx) return c;

  const rng = makeRng(84211);
  // 14 warstwowych pasm nocnych chmur (z zapetleniem krawedzi 0..CLOUD_W)
  for (let i = 0; i < 14; i++) {
    const cx = rng() * CLOUD_W;
    const cy = 42 + rng() * (CLOUD_H - 92);
    const w = 180 + rng() * 240;
    const h = 24 + rng() * 30;
    const darkAlpha = 0.20 + rng() * 0.16;

    for (let wrap = -1; wrap <= 1; wrap++) {
      const drawX = cx + wrap * CLOUD_W;
      if (drawX + w < -60 || drawX - w > CLOUD_W + 60) continue;

      // Miekki korpus chmury
      ctx.save();
      ctx.translate(drawX, cy);
      ctx.scale(1, h / w);
      const cg = ctx.createRadialGradient(0, 0, w * 0.1, 0, 0, w);
      cg.addColorStop(0.0, `rgba(12, 28, 38, ${darkAlpha.toFixed(2)})`);
      cg.addColorStop(0.6, `rgba(16, 38, 48, ${(darkAlpha * 0.55).toFixed(2)})`);
      cg.addColorStop(1.0, 'rgba(12, 29, 36, 0)');
      ctx.fillStyle = cg;
      ctx.beginPath();
      ctx.arc(0, 0, w, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      // Subtelne srebrzysto-turkusowe podswietlenie dolnej krawedzi chmury od ksiezyca
      ctx.save();
      ctx.translate(drawX + 12, cy + h * 0.28);
      ctx.scale(1, (h * 0.34) / (w * 0.68));
      const lg = ctx.createRadialGradient(0, 0, w * 0.05, 0, 0, w * 0.68);
      lg.addColorStop(0.0, 'rgba(154, 218, 232, 0.085)');
      lg.addColorStop(0.65, 'rgba(92, 168, 184, 0.03)');
      lg.addColorStop(1.0, 'rgba(92, 168, 184, 0)');
      ctx.fillStyle = lg;
      ctx.beginPath();
      ctx.arc(0, 0, w * 0.68, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }

  return c;
}

function buildMoonbeamSprite() {
  const w = 480;
  const h = 680;
  const c = createOffscreen(w, h);
  if (!c) return null;
  const ctx = c.getContext('2d');
  if (!ctx) return c;

  // Miekko rozmyta warstwowo smuga swiatla ksiezycowego (bez ostrych krawedzi bocznych!)
  const layers = [
    { topL: 0.48, topR: 0.86, botL: 0.00, botR: 0.50, peak: 0.020 },
    { topL: 0.54, topR: 0.80, botL: 0.08, botR: 0.42, peak: 0.024 },
    { topL: 0.60, topR: 0.74, botL: 0.16, botR: 0.34, peak: 0.022 }
  ];
  for (let i = 0; i < layers.length; i++) {
    const l = layers[i];
    const g = ctx.createLinearGradient(w * 0.67, 0, w * 0.25, h);
    g.addColorStop(0.00, 'rgba(182, 234, 246, 0.00)');
    g.addColorStop(0.16, `rgba(182, 234, 246, ${l.peak.toFixed(3)})`);
    g.addColorStop(0.58, `rgba(148, 218, 228, ${(l.peak * 0.70).toFixed(3)})`);
    g.addColorStop(0.88, `rgba(120, 198, 206, ${(l.peak * 0.25).toFixed(3)})`);
    g.addColorStop(1.00, 'rgba(96, 178, 188, 0.00)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.moveTo(w * l.topL, 0);
    ctx.lineTo(w * l.topR, 0);
    ctx.lineTo(w * l.botR, h);
    ctx.lineTo(w * l.botL, h);
    ctx.closePath();
    ctx.fill();
  }

  return c;
}

// Pomocnik rysujacy sylwetke palmy (uzywany tylko przy pre-bakingu do offscreen)
function drawPalmSilhouette(ctx, x, baseY, height, lean, scale, trunkCol, leafCol, rimCol) {
  const topX = x + lean;
  const topY = baseY - height;
  const ctrlX = x + lean * 0.38;
  const ctrlY = baseY - height * 0.58;

  ctx.strokeStyle = trunkCol;
  ctx.lineWidth = Math.max(2.0, 4.8 * scale);
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(x, baseY);
  ctx.quadraticCurveTo(ctrlX, ctrlY, topX, topY);
  ctx.stroke();

  const fronds = [
    { dx: -44, dy: -8, cy: -22 },
    { dx: -34, dy: 12, cy: -10 },
    { dx: -18, dy: -26, cy: -28 },
    { dx: 16, dy: -25, cy: -27 },
    { dx: 38, dy: -10, cy: -22 },
    { dx: 46, dy: 10, cy: -8 },
    { dx: 24, dy: 20, cy: 2 }
  ];
  for (let i = 0; i < fronds.length; i++) {
    const f = fronds[i];
    const fx = topX + f.dx * scale;
    const fy = topY + f.dy * scale;
    const mx = topX + f.dx * 0.55 * scale;
    const my = topY + f.cy * scale;

    ctx.strokeStyle = leafCol;
    ctx.lineWidth = Math.max(1.5, 3.2 * scale);
    ctx.beginPath();
    ctx.moveTo(topX, topY);
    ctx.quadraticCurveTo(mx, my, fx, fy);
    ctx.stroke();

    // Subtelne zabki lisci palmy
    ctx.lineWidth = Math.max(0.9, 1.4 * scale);
    ctx.beginPath();
    for (let s = 0.3; s <= 0.85; s += 0.26) {
      const u = 1 - s;
      const lx = u * u * topX + 2 * u * s * mx + s * s * fx;
      const ly = u * u * topY + 2 * u * s * my + s * s * fy;
      ctx.moveTo(lx, ly);
      ctx.lineTo(lx + (f.dx > 0 ? 3 : -3) * scale, ly + 7 * scale);
    }
    ctx.stroke();

    if (rimCol && i >= 2 && i <= 4) {
      ctx.strokeStyle = rimCol;
      ctx.lineWidth = Math.max(0.8, 1.0 * scale);
      ctx.beginPath();
      ctx.moveTo(topX, topY - 0.8);
      ctx.quadraticCurveTo(mx, my - 1.0, fx, fy - 0.6);
      ctx.stroke();
    }
  }
}

// Pomocnik rysujacy nieregularna korone tropikalnego drzewa (tylko pre-baking)
function drawTropicalCanopyCluster(ctx, cx, cy, rx, ry, fillCol, rimCol, rng) {
  ctx.fillStyle = fillCol;
  ctx.beginPath();
  const lobes = 7;
  for (let i = 0; i < lobes; i++) {
    const a = (i / lobes) * Math.PI * 2;
    const lx = cx + Math.cos(a) * rx * (0.42 + rng() * 0.28);
    const ly = cy + Math.sin(a) * ry * (0.36 + rng() * 0.25);
    const lr = (rx * 0.36) * (0.72 + rng() * 0.45);
    ctx.moveTo(lx + lr, ly);
    ctx.arc(lx, ly, lr, 0, Math.PI * 2);
  }
  ctx.fill();

  if (rimCol) {
    ctx.strokeStyle = rimCol;
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.arc(cx, cy - ry * 0.12, rx * 0.58, Math.PI * 1.15, Math.PI * 1.82);
    ctx.stroke();
  }
}

// WARSTWA 2A (0.12x): Postrzepione grzbiety gorskie z sylwetkami palm i chlodna mgla
function buildFarMountainTile() {
  const c = createOffscreen(FAR_W, FAR_H);
  if (!c) return null;
  const ctx = c.getContext('2d');
  if (!ctx) return c;
  const rng = makeRng(19303);

  // 1. Najdalsze, zamglone pasmo postrzepionych szczytow z dolina w centrum (X ~1200)
  const backRidge = [
    [0, 310], [88, 245], [164, 272], [254, 178], [336, 214], [430, 146],
    [512, 192], [598, 128], [692, 184], [786, 162], [872, 232], [964, 294],
    [1048, 362], [1132, 396], [1208, 404], [1284, 390], [1372, 344],
    [1462, 258], [1548, 178], [1646, 114], [1740, 82], [1822, 134],
    [1918, 108], [2016, 176], [2112, 148], [2216, 218], [2314, 258], [2400, 310]
  ];

  const backGrad = ctx.createLinearGradient(0, 80, 0, FAR_H);
  backGrad.addColorStop(0.00, '#0b1b26');
  backGrad.addColorStop(0.58, '#0f242e');
  backGrad.addColorStop(1.00, '#163138');
  ctx.fillStyle = backGrad;
  ctx.beginPath();
  ctx.moveTo(0, FAR_H);
  for (let i = 0; i < backRidge.length; i++) ctx.lineTo(backRidge[i][0], backRidge[i][1]);
  ctx.lineTo(FAR_W, FAR_H);
  ctx.closePath();
  ctx.fill();

  // Fasetowane zbocza oswietlone chlodnym swiatlem ksiezyca (od prawej-gory)
  ctx.fillStyle = 'rgba(138, 206, 224, 0.055)';
  for (let i = 1; i < backRidge.length - 1; i++) {
    const prev = backRidge[i - 1];
    const peak = backRidge[i];
    const next = backRidge[i + 1];
    if (peak[1] < prev[1] && peak[1] <= next[1]) {
      ctx.beginPath();
      ctx.moveTo(peak[0], peak[1]);
      ctx.lineTo(next[0], next[1]);
      ctx.lineTo(next[0] - 18, Math.min(FAR_H, next[1] + 150));
      ctx.lineTo(peak[0] - 10, Math.min(FAR_H, peak[1] + 130));
      ctx.closePath();
      ctx.fill();
    }
  }

  // 2. Blizszy grzbiet karstowy porosniety sylwetkami dzungli i palm
  const midRidge = [
    [0, 376], [96, 326], [190, 344], [292, 266], [398, 298], [504, 240],
    [618, 286], [730, 258], [834, 316], [938, 368], [1030, 412],
    [1128, 434], [1274, 432], [1376, 404], [1486, 336], [1592, 256],
    [1696, 282], [1812, 226], [1928, 274], [2044, 248], [2166, 304],
    [2288, 338], [2400, 376]
  ];

  const ridgeGrad = ctx.createLinearGradient(0, 210, 0, FAR_H);
  ridgeGrad.addColorStop(0.00, '#081720');
  ridgeGrad.addColorStop(0.55, '#0b1f26');
  ridgeGrad.addColorStop(1.00, '#122c32');
  ctx.fillStyle = ridgeGrad;
  ctx.beginPath();
  ctx.moveTo(0, FAR_H);
  for (let i = 0; i < midRidge.length; i++) ctx.lineTo(midRidge[i][0], midRidge[i][1]);
  ctx.lineTo(FAR_W, FAR_H);
  ctx.closePath();
  ctx.fill();

  // Zageszczona linia dalekich drzew i palm na grzbietach (poza przeswitem doliny rzeki)
  for (let i = 0; i < midRidge.length - 1; i++) {
    const p0 = midRidge[i];
    const p1 = midRidge[i + 1];
    const steps = 4;
    for (let s = 0; s < steps; s++) {
      const t = s / steps;
      const tx = p0[0] + (p1[0] - p0[0]) * t;
      const ty = p0[1] + (p1[1] - p0[1]) * t;
      if (tx > 1030 && tx < 1370) continue; // Przeswit nad rozlewiskiem

      const cr = 10 + rng() * 14;
      ctx.fillStyle = '#08181f';
      ctx.beginPath();
      ctx.arc(tx, ty - 2, cr, 0, Math.PI * 2);
      ctx.fill();

      if (rng() > 0.62) {
        drawPalmSilhouette(
          ctx,
          tx,
          ty + 4,
          24 + rng() * 22,
          (rng() - 0.5) * 18,
          0.42 + rng() * 0.22,
          '#07151c',
          '#091b22',
          null
        );
      }
    }
  }

  // 3. Chlodna mgla dolinna spowijajaca podnoza gor
  const valleyMist = ctx.createLinearGradient(0, FAR_H * 0.66, 0, FAR_H);
  valleyMist.addColorStop(0.00, 'rgba(22, 48, 54, 0)');
  valleyMist.addColorStop(0.65, 'rgba(22, 48, 54, 0.42)');
  valleyMist.addColorStop(1.00, 'rgba(22, 48, 54, 0.80)');
  ctx.fillStyle = valleyMist;
  ctx.fillRect(0, FAR_H * 0.66, FAR_W, FAR_H * 0.34);

  return c;
}

// Pomocnik rysujacy zarosniete ruiny posterunku / swiatyni w srednim planie (0.28x)
function drawMidOutpostRuins(ctx) {
  // 1. Lewy zarośniety posterunek Spec-Ops + maszt radiowy (X: ~380..480)
  ctx.fillStyle = '#051112';
  ctx.fillRect(382, 310, 96, 310);
  ctx.fillRect(396, 268, 68, 46);
  // Zniszczony narożnik bunkra i okienka strzelnicze
  ctx.fillStyle = '#091b1c';
  ctx.fillRect(382, 310, 96, 6);
  ctx.fillRect(396, 268, 68, 5);
  ctx.fillStyle = '#020708';
  ctx.fillRect(408, 286, 16, 8);
  ctx.fillRect(436, 286, 16, 8);
  // Kratownica starej wiezy lacznosci (szczyt Y=186 -> beacon #0)
  ctx.strokeStyle = '#091b1e';
  ctx.lineWidth = 2.6;
  ctx.beginPath();
  ctx.moveTo(426, 268); ctx.lineTo(438, 186);
  ctx.moveTo(450, 268); ctx.lineTo(438, 186);
  ctx.moveTo(430, 240); ctx.lineTo(446, 240);
  ctx.moveTo(433, 214); ctx.lineTo(443, 214);
  ctx.stroke();

  // 2. Lewa mala straznica przy skraju doliny (X: ~810..865, szczyt Y=274 -> beacon #1)
  ctx.fillStyle = '#051011';
  ctx.fillRect(812, 336, 52, 284);
  ctx.fillRect(806, 326, 64, 14);
  ctx.strokeStyle = '#0a1d20';
  ctx.lineWidth = 2.0;
  ctx.beginPath();
  ctx.moveTo(836, 326);
  ctx.lineTo(836, 274);
  ctx.moveTo(826, 294);
  ctx.lineTo(846, 294);
  ctx.stroke();

  // 3. Prawa kamienna swiatynia schodkowa (ruiny dżungli, X: ~1560..1710, beacon #2 Y=248)
  ctx.fillStyle = '#051110';
  ctx.fillRect(1564, 364, 136, 256);
  ctx.fillRect(1584, 316, 96, 52);
  ctx.fillRect(1602, 276, 60, 44);
  ctx.fillRect(1614, 250, 36, 28);
  // Subtelna faza ksiezycowa na stopniach swiatyni
  ctx.fillStyle = 'rgba(132, 198, 206, 0.08)';
  ctx.fillRect(1564, 364, 136, 3);
  ctx.fillRect(1584, 316, 96, 3);
  ctx.fillRect(1602, 276, 60, 3);
  ctx.fillRect(1614, 250, 36, 2);
  // Mroczny portal wejsciowy
  ctx.fillStyle = '#020606';
  ctx.fillRect(1618, 392, 28, 74);

  // 4. Daleka prawa wieza radarowa w glebi dzungli (X: ~1970..2050, beacon #3 Y=172)
  ctx.fillStyle = '#051012';
  ctx.fillRect(1978, 296, 68, 324);
  ctx.fillRect(1970, 282, 84, 18);
  ctx.strokeStyle = '#0b1e21';
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.moveTo(2002, 282); ctx.lineTo(2012, 172);
  ctx.moveTo(2022, 282); ctx.lineTo(2012, 172);
  ctx.moveTo(2005, 240); ctx.lineTo(2019, 240);
  ctx.moveTo(2008, 204); ctx.lineTo(2016, 204);
  ctx.stroke();

  // Pnacza owijajace ruiny
  ctx.strokeStyle = '#040e0b';
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  ctx.moveTo(400, 272); ctx.quadraticCurveTo(410, 330, 396, 396);
  ctx.moveTo(458, 272); ctx.quadraticCurveTo(448, 342, 464, 412);
  ctx.moveTo(1592, 318); ctx.quadraticCurveTo(1584, 378, 1598, 434);
  ctx.moveTo(1668, 278); ctx.quadraticCurveTo(1676, 354, 1660, 424);
  ctx.stroke();
}

// WARSTWA 2B (0.28x): Geste korony drzew, masywne pnie, liany i zarosniete ruiny
function buildMidJungleTile() {
  const c = createOffscreen(MID_W, MID_H);
  if (!c) return null;
  const ctx = c.getContext('2d');
  if (!ctx) return c;
  const rng = makeRng(44921);

  // 1. Tylna warstwa ciemnych masywnych pni i wynioslych drzew (z przeswitem na rzeke 1020..1380)
  const trunkXs = [70, 185, 310, 520, 645, 755, 920, 1475, 1745, 1865, 2115, 2245, 2345];
  for (let i = 0; i < trunkXs.length; i++) {
    const tx = trunkXs[i];
    const tw = 16 + (i % 3) * 9;
    const topY = 175 + (i % 4) * 32;
    ctx.fillStyle = '#040c0c';
    ctx.fillRect(tx - tw * 0.5, topY, tw, MID_H - topY);
    // Rozszerzone korzenie podporowe u nasady
    ctx.beginPath();
    ctx.moveTo(tx - tw * 0.5, MID_H - 90);
    ctx.lineTo(tx - tw * 1.35, MID_H);
    ctx.lineTo(tx + tw * 1.35, MID_H);
    ctx.lineTo(tx + tw * 0.5, MID_H - 90);
    ctx.closePath();
    ctx.fill();
  }

  // 2. Ruiny posterunku i swiatyni wtopione miedzy pniami
  drawMidOutpostRuins(ctx);

  // 3. Geste wielowarstwowe korony drzew tropikalnych (niski kontrast dla czytelnosci walki)
  const leftCrowns = [
    { x: 65, y: 235, rx: 125, ry: 72 },
    { x: 215, y: 205, rx: 145, ry: 82 },
    { x: 355, y: 268, rx: 118, ry: 68 },
    { x: 525, y: 218, rx: 148, ry: 80 },
    { x: 685, y: 242, rx: 138, ry: 76 },
    { x: 865, y: 288, rx: 122, ry: 68 },
    { x: 980, y: 348, rx: 86, ry: 54 }
  ];
  const rightCrowns = [
    { x: 1425, y: 342, rx: 88, ry: 56 },
    { x: 1530, y: 282, rx: 116, ry: 68 },
    { x: 1735, y: 222, rx: 146, ry: 80 },
    { x: 1895, y: 256, rx: 136, ry: 74 },
    { x: 2095, y: 214, rx: 152, ry: 84 },
    { x: 2265, y: 240, rx: 142, ry: 78 },
    { x: 2375, y: 260, rx: 115, ry: 70 }
  ];

  // Baza masywu dzungli pod koronami (poza korytarzem rzeki)
  ctx.fillStyle = '#051110';
  ctx.beginPath();
  ctx.moveTo(0, MID_H);
  ctx.lineTo(0, 260);
  ctx.lineTo(940, 320);
  ctx.quadraticCurveTo(1015, 390, 1045, MID_H);
  ctx.closePath();
  ctx.fill();

  ctx.beginPath();
  ctx.moveTo(MID_W, MID_H);
  ctx.lineTo(MID_W, 260);
  ctx.lineTo(1460, 320);
  ctx.quadraticCurveTo(1385, 390, 1355, MID_H);
  ctx.closePath();
  ctx.fill();

  const allCrowns = [...leftCrowns, ...rightCrowns];
  for (let i = 0; i < allCrowns.length; i++) {
    const cr = allCrowns[i];
    drawTropicalCanopyCluster(
      ctx,
      cr.x,
      cr.y,
      cr.rx,
      cr.ry,
      (i % 2 === 0) ? '#061513' : '#081b18',
      'rgba(128, 204, 214, 0.085)',
      rng
    );
  }

  // 4. Palmy wybijajace sie ponad korony
  const midPalms = [
    { x: 140, y: 265, h: 118, lean: -22, sc: 0.92 },
    { x: 612, y: 268, h: 128, lean: 24, sc: 0.96 },
    { x: 928, y: 336, h: 102, lean: 26, sc: 0.80 },
    { x: 1474, y: 330, h: 106, lean: -24, sc: 0.82 },
    { x: 1814, y: 260, h: 132, lean: -18, sc: 0.98 },
    { x: 2210, y: 262, h: 120, lean: 20, sc: 0.92 }
  ];
  for (let i = 0; i < midPalms.length; i++) {
    const p = midPalms[i];
    drawPalmSilhouette(
      ctx, p.x, p.y, p.h, p.lean, p.sc,
      '#040e0c', '#071916', 'rgba(132, 206, 216, 0.11)'
    );
  }

  // 5. Zwisajace liany i pnacza pod koronami drzew
  ctx.strokeStyle = 'rgba(4, 15, 12, 0.92)';
  ctx.lineWidth = 2.0;
  ctx.beginPath();
  for (let i = 0; i < 28; i++) {
    const vx = (i < 14) ? (40 + i * 68) : (1440 + (i - 14) * 68);
    const vy0 = 240 + (i % 4) * 28;
    const vLen = 95 + (i % 5) * 32;
    const bend = ((i % 2 === 0) ? 1 : -1) * (12 + (i % 3) * 8);
    ctx.moveTo(vx, vy0);
    ctx.quadraticCurveTo(vx + bend, vy0 + vLen * 0.55, vx + bend * 0.3, vy0 + vLen);
  }
  ctx.stroke();

  // Dolne zlewanie mgla w strone linii wody
  const lowHaze = ctx.createLinearGradient(0, MID_H - 130, 0, MID_H);
  lowHaze.addColorStop(0.0, 'rgba(14, 34, 40, 0)');
  lowHaze.addColorStop(1.0, 'rgba(14, 34, 40, 0.56)');
  ctx.fillStyle = lowHaze;
  ctx.fillRect(0, MID_H - 130, MID_W, 130);

  return c;
}

// Pomocnik rysujacy wielka paproc tropikalna w bliskim planie tla (0.48x)
function drawNearFernCluster(ctx, x, baseY, scale, flip) {
  const dir = flip ? -1 : 1;
  const fronds = [
    { len: 74, ang: -1.18 * dir, curve: 18 * dir },
    { len: 92, ang: -0.78 * dir, curve: 26 * dir },
    { len: 68, ang: -0.38 * dir, curve: 16 * dir },
    { len: 58, ang: 0.45 * dir, curve: -14 * dir }
  ];

  for (let i = 0; i < fronds.length; i++) {
    const f = fronds[i];
    const ex = x + Math.sin(f.ang) * f.len * scale;
    const ey = baseY - Math.cos(f.ang) * f.len * scale;
    const mx = (x + ex) * 0.5 + f.curve * scale * 0.4;
    const my = (baseY + ey) * 0.5 - 12 * scale;

    ctx.strokeStyle = '#04110d';
    ctx.lineWidth = Math.max(1.8, 3.0 * scale);
    ctx.beginPath();
    ctx.moveTo(x, baseY);
    ctx.quadraticCurveTo(mx, my, ex, ey);
    ctx.stroke();

    // Liscie pierzaste wzdłuż łodygi paproci
    ctx.strokeStyle = '#082018';
    ctx.lineWidth = Math.max(1.3, 2.2 * scale);
    ctx.beginPath();
    for (let t = 0.22; t <= 0.90; t += 0.14) {
      const u = 1 - t;
      const px = u * u * x + 2 * u * t * mx + t * t * ex;
      const py = u * u * baseY + 2 * u * t * my + t * t * ey;
      const leafL = (1.1 - t * 0.65) * 14 * scale;
      ctx.moveTo(px, py);
      ctx.lineTo(px + leafL * dir, py - leafL * 0.35);
      ctx.moveTo(px, py);
      ctx.lineTo(px - leafL * 0.7 * dir, py - leafL * 0.45);
    }
    ctx.stroke();
  }
}

// WARSTWA 2C (0.48x): Bliskie zarosla, paprocie i korzenie brzegowe
function buildNearUndergrowthTile() {
  const c = createOffscreen(NEAR_W, NEAR_H);
  if (!c) return null;
  const ctx = c.getContext('2d');
  if (!ctx) return c;
  const rng = makeRng(77123);

  // Niski pas ciemnych zarosli po obu stronach rzeki (przeswit 950..1450)
  ctx.fillStyle = '#040e0b';
  ctx.beginPath();
  ctx.moveTo(0, NEAR_H);
  ctx.lineTo(0, NEAR_H * 0.54);
  for (let x = 40; x <= 940; x += 65) {
    const y = NEAR_H * (0.50 + Math.sin(x * 0.017) * 0.09 + (x > 760 ? (x - 760) * 0.0014 : 0));
    ctx.lineTo(x, y);
  }
  ctx.lineTo(980, NEAR_H);
  ctx.closePath();
  ctx.fill();

  ctx.beginPath();
  ctx.moveTo(NEAR_W, NEAR_H);
  ctx.lineTo(NEAR_W, NEAR_H * 0.54);
  for (let x = NEAR_W - 40; x >= 1460; x -= 65) {
    const y = NEAR_H * (0.50 + Math.cos(x * 0.016) * 0.09 + (x < 1640 ? (1640 - x) * 0.0014 : 0));
    ctx.lineTo(x, y);
  }
  ctx.lineTo(1420, NEAR_H);
  ctx.closePath();
  ctx.fill();

  // Kepy paproci i lisci tropikalnych na linii zarosli
  for (let x = 55; x < NEAR_W - 40; x += 115) {
    if (x > 910 && x < 1490) continue;
    const baseY = NEAR_H * (0.64 + rng() * 0.14);
    const sc = 0.78 + rng() * 0.45;
    drawNearFernCluster(ctx, x, baseY, sc, (x % 230) > 115);

    // Subtelny chlodny blysk rosy na najwyzszych kepach
    ctx.strokeStyle = 'rgba(116, 196, 186, 0.10)';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.arc(x, baseY - 28 * sc, 24 * sc, Math.PI * 1.18, Math.PI * 1.82);
    ctx.stroke();
  }

  return c;
}

export function initArena3Backdrop() {
  if (backdropState.ready || typeof document === 'undefined') return;
  backdropState.skyCanvas = buildSkyCanvas();
  backdropState.moonSprite = buildMoonSprite();
  backdropState.cloudTile = buildCloudTile();
  backdropState.moonbeamSprite = buildMoonbeamSprite();
  backdropState.mistPuffSprite = buildMistPuffSprite();
  backdropState.amberGlowSprite = buildGlowSprite(
    32,
    'rgba(255, 224, 148, 0.95)',
    'rgba(255, 138, 0, 0.46)',
    'rgba(255, 108, 0, 0.10)'
  );
  backdropState.cyanGlowSprite = buildGlowSprite(
    32,
    'rgba(220, 250, 255, 0.90)',
    'rgba(82, 210, 232, 0.36)',
    'rgba(32, 148, 178, 0.08)'
  );
  backdropState.redGlowSprite = buildGlowSprite(
    28,
    'rgba(255, 196, 196, 0.95)',
    'rgba(239, 68, 68, 0.48)',
    'rgba(185, 28, 28, 0.10)'
  );
  backdropState.greenGlowSprite = buildGlowSprite(
    28,
    'rgba(205, 255, 220, 0.95)',
    'rgba(34, 197, 94, 0.44)',
    'rgba(21, 128, 61, 0.10)'
  );
  backdropState.farTile = buildFarMountainTile();
  backdropState.midTile = buildMidJungleTile();
  backdropState.nearTile = buildNearUndergrowthTile();
  backdropState.ready = true;
}

export function getArena3BackdropSprites() {
  if (!backdropState.ready) initArena3Backdrop();
  return backdropState;
}

export function resetArena3BackdropCache() {
  backdropState.ready = false;
  backdropState.skyCanvas = null;
  backdropState.moonSprite = null;
  backdropState.cloudTile = null;
  backdropState.moonbeamSprite = null;
  backdropState.mistPuffSprite = null;
  backdropState.amberGlowSprite = null;
  backdropState.cyanGlowSprite = null;
  backdropState.redGlowSprite = null;
  backdropState.greenGlowSprite = null;
  backdropState.farTile = null;
  backdropState.midTile = null;
  backdropState.nearTile = null;
}

/**
 * Rysuje Warstwe 1 (niebo, ksiezyc, chmury, smugi swiatla) oraz daleka i srednia
 * paralakse dzungli (0.12x i 0.28x). Zwraca wspolrzedna X ksiezyca na ekranie
 * do zsynchronizowania odbicia na wodzie.
 */
export function drawArena3SkyAndFarMidParallax(ctx, W_screen, H_screen, camX, camY, arenaCenterShift, estuaryHorizonY, time) {
  if (!backdropState.ready) initArena3Backdrop();

  // 1A. Zbuforowane nocne niebo i gwiazdy
  if (backdropState.skyCanvas) {
    const skyParallaxX = ((camX * 0.015) % SKY_W + SKY_W) % SKY_W;
    const drawSkyX = -skyParallaxX;
    ctx.drawImage(backdropState.skyCanvas, drawSkyX, 0, SKY_W, H_screen);
    if (drawSkyX + SKY_W < W_screen) {
      ctx.drawImage(backdropState.skyCanvas, drawSkyX + SKY_W, 0, SKY_W, H_screen);
    }
  } else {
    ctx.fillStyle = '#060B12';
    ctx.fillRect(0, 0, W_screen, H_screen);
  }

  // 1B. Sporadyczna spadajaca gwiazda (co ~17s)
  const meteorCycle = time % 17.0;
  if (meteorCycle < 0.72) {
    const mProg = meteorCycle / 0.72;
    const mAlpha = Math.sin(mProg * Math.PI) * 0.65;
    const curX = W_screen * 0.38 + 150 * mProg;
    const curY = H_screen * 0.08 + 82 * mProg;
    ctx.strokeStyle = `rgba(220, 246, 255, ${mAlpha.toFixed(2)})`;
    ctx.lineWidth = 1.3;
    ctx.beginPath();
    ctx.moveTo(curX - 56, curY - 31);
    ctx.lineTo(curX, curY);
    ctx.stroke();
  }

  // 1C. Pelniejszy, lekko przycmiony ksiezyc z kraterami i miekka poswiata
  const moonScreenX = W_screen * 0.73 - arenaCenterShift * 0.025;
  const moonScreenY = H_screen * 0.20 - camY * 0.008;
  if (backdropState.moonSprite) {
    const moonDrawSize = Math.max(240, Math.min(360, H_screen * 0.38));
    ctx.drawImage(
      backdropState.moonSprite,
      moonScreenX - moonDrawSize * 0.5,
      moonScreenY - moonDrawSize * 0.5,
      moonDrawSize,
      moonDrawSize
    );
  }

  // 1D. Przesuwajace sie pasma nocnych chmur (czesciowo przymglajace ksiezyc)
  if (backdropState.cloudTile) {
    const cloudDrift = ((camX * 0.03 + time * 7.5) % CLOUD_W + CLOUD_W) % CLOUD_W;
    const cloudY = H_screen * 0.03 - camY * 0.01;
    const cloudH = Math.max(180, H_screen * 0.34);
    for (let cx = -cloudDrift; cx < W_screen + CLOUD_W; cx += CLOUD_W) {
      ctx.drawImage(backdropState.cloudTile, Math.round(cx), Math.round(cloudY), CLOUD_W, cloudH);
    }
  }

  // 2A. Daleki plan (0.12x): postrzepione gory, palmy i chlodna mgla
  if (backdropState.farTile) {
    const farBaseX = (W_screen * 0.5 - FAR_W * 0.5) - (arenaCenterShift * 0.12);
    const farH = Math.max(260, H_screen * 0.48);
    const farY = estuaryHorizonY - farH * 0.78 - (camY * 0.018);
    for (let loop = -1; loop <= 1; loop++) {
      const dx = farBaseX + loop * FAR_W;
      if (dx + FAR_W < -80 || dx > W_screen + 80) continue;
      ctx.drawImage(backdropState.farTile, Math.round(dx), Math.round(farY), FAR_W, farH);
    }
  }

  // 1E. 3 subtelne, skosne smugi swiatla ksiezycowego (tanie pre-baked trapezy)
  if (backdropState.moonbeamSprite) {
    const beamH = H_screen * 0.92;
    const beamW = Math.max(260, W_screen * 0.25);
    const beamBaseX = moonScreenX - beamW * 0.45;
    for (let b = 0; b < 3; b++) {
      const bx = beamBaseX - 240 + b * 235 + Math.sin(time * 0.22 + b * 1.9) * 14;
      if (bx + beamW < -60 || bx > W_screen + 60) continue;
      ctx.drawImage(backdropState.moonbeamSprite, Math.round(bx), 0, beamW, beamH);
    }
  }

  // 2B. Sredni plan (0.28x): geste korony drzew, liany, ruiny + dyskretne lampki #FF8A00
  if (backdropState.midTile) {
    const midBaseX = (W_screen * 0.5 - MID_W * 0.5) - (arenaCenterShift * 0.28);
    const midH = Math.max(360, H_screen * 0.66);
    const midY = estuaryHorizonY - H_screen * 0.28 - (camY * 0.028);
    const scaleY = midH / MID_H;
    const amberSprite = backdropState.amberGlowSprite;

    for (let loop = -1; loop <= 1; loop++) {
      const dx = midBaseX + loop * MID_W;
      if (dx + MID_W < -80 || dx > W_screen + 80) continue;
      ctx.drawImage(backdropState.midTile, Math.round(dx), Math.round(midY), MID_W, midH);

      // Subtelne, odlegle bursztynowe lampki ostrzegawcze (#FF8A00) na ruinach
      if (amberSprite) {
        for (let bi = 0; bi < MID_OUTPOST_BEACONS.length; bi++) {
          const bc = MID_OUTPOST_BEACONS[bi];
          const bx = dx + bc.x;
          if (bx < -24 || bx > W_screen + 24) continue;
          const by = midY + bc.y * scaleY;
          const pulse = 0.35 + 0.65 * (0.5 + 0.5 * Math.sin(time * bc.speed + bc.phase));
          const sz = (18 + pulse * 7) * bc.scale;
          ctx.save();
          ctx.globalAlpha = 0.52 + pulse * 0.40;
          ctx.drawImage(amberSprite, bx - sz * 0.5, by - sz * 0.5, sz, sz);
          ctx.restore();
        }
      }
    }
  }

  return moonScreenX;
}

/**
 * Rysuje Warstwe 2C (0.48x): blizsze zarosla/paprocie oraz pasma niskiej mgly
 * delikatnie dryfujace poziomo nad linia wody.
 */
export function drawArena3NearParallaxAndMist(ctx, W_screen, H_screen, camY, arenaCenterShift, estuaryHorizonY, time) {
  if (!backdropState.ready) initArena3Backdrop();

  // Bliski plan tla (0.48x)
  if (backdropState.nearTile) {
    const nearBaseX = (W_screen * 0.5 - NEAR_W * 0.5) - (arenaCenterShift * 0.48);
    const nearH = Math.max(220, H_screen * 0.44);
    const nearY = estuaryHorizonY + H_screen * 0.14 - (camY * 0.04);
    for (let loop = -1; loop <= 1; loop++) {
      const dx = nearBaseX + loop * NEAR_W;
      if (dx + NEAR_W < -80 || dx > W_screen + 80) continue;
      ctx.drawImage(backdropState.nearTile, Math.round(dx), Math.round(nearY), NEAR_W, nearH);
    }
  }

  // Pasma niskiej mgly nad linia wody (delikatny dryf poziomy)
  const mistSprite = backdropState.mistPuffSprite;
  if (mistSprite) {
    const wrapW = W_screen + 640;
    const mistBaseY = estuaryHorizonY + Math.max(26, H_screen * 0.08) - camY * 0.03;
    ctx.save();
    for (let i = 0; i < LOW_MIST_BANDS.length; i++) {
      const mb = LOW_MIST_BANDS[i];
      const rawX = mb.xNorm * wrapW + time * mb.speed - arenaCenterShift * 0.22;
      const drawX = ((rawX % wrapW) + wrapW) % wrapW - 320;
      const drawY = mistBaseY + mb.yOff * H_screen + Math.sin(time * 0.35 + mb.phase) * 5;
      ctx.globalAlpha = mb.alpha * (0.82 + 0.18 * Math.sin(time * 0.55 + mb.phase));
      ctx.drawImage(mistSprite, Math.round(drawX - mb.w * 0.5), Math.round(drawY - mb.h * 0.5), mb.w, mb.h);
    }
    ctx.restore();
  }
}
