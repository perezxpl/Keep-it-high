// =========================================================================
// ARENAS/ARENA4/MAGMA.JS - WARSTWY 3, 4 I 5 OBSIDIAN CALDERA
// Zywe jezioro magmy (pula babli + kry), dysze gejzerow (3 stany),
// lekki foreground (~1.12x) i stala pula iskier/popiolu (ZERO alokacji w draw())
// ZERO ctx.shadowBlur, ZERO ctx.clip(), ZERO gradientow per frame
// =========================================================================

import { ARENA_4_WIDTH, ARENA_4_HEIGHT } from './state.js';

const BUBBLE_COUNT = 18;
const ASH_COUNT = 64;

const magmaCache = {
  ready: false,
  lakeBodyStrip: null,
  thermalGlowStrip: null,
  bubbles: [],
  ashPool: []
};

function createOffscreen(w, h) {
  if (typeof document === 'undefined') return null;
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.round(w));
  c.height = Math.max(1, Math.round(h));
  return c;
}

function buildLakeBodyStrip() {
  const c = createOffscreen(1, 140);
  if (!c) return null;
  const ctx = c.getContext('2d');
  if (!ctx) return c;
  const g = ctx.createLinearGradient(0, 0, 0, 140);
  g.addColorStop(0.00, '#FFD15C');
  g.addColorStop(0.10, '#FF6A00');
  g.addColorStop(0.32, '#C2410C');
  g.addColorStop(0.62, '#7F1D1D');
  g.addColorStop(1.00, '#260707');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 1, 140);
  return c;
}

function buildThermalGlowStrip() {
  const c = createOffscreen(1, 160);
  if (!c) return null;
  const ctx = c.getContext('2d');
  if (!ctx) return c;
  const g = ctx.createLinearGradient(0, 0, 0, 160);
  g.addColorStop(0.00, 'rgba(255, 122, 24, 0.00)');
  g.addColorStop(0.55, 'rgba(255, 106, 0, 0.08)');
  g.addColorStop(0.84, 'rgba(255, 122, 24, 0.22)');
  g.addColorStop(1.00, 'rgba(255, 196, 84, 0.34)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 1, 160);
  return c;
}

function initPools() {
  if (magmaCache.bubbles.length === 0) {
    for (let i = 0; i < BUBBLE_COUNT; i++) {
      magmaCache.bubbles.push({
        x: ((i + 0.5) * ARENA_4_WIDTH) / BUBBLE_COUNT + Math.sin(i * 5.7) * 60,
        phase: (i * 0.47) % 1,
        speed: 0.24 + (i % 5) * 0.05,
        maxRadius: 9 + (i % 4) * 5.5
      });
    }
  }
  if (magmaCache.ashPool.length === 0) {
    for (let i = 0; i < ASH_COUNT; i++) {
      const isEmber = (i % 3 === 0);
      magmaCache.ashPool.push({
        x: (i * 97.3) % ARENA_4_WIDTH,
        y: (i * 53.7) % ARENA_4_HEIGHT,
        vx: (Math.sin(i * 2.1) * 14),
        vy: -(isEmber ? (28 + (i % 7) * 8) : (10 + (i % 5) * 4)),
        size: isEmber ? (1.8 + (i % 3) * 0.9) : (2.2 + (i % 3) * 1.1),
        phase: (i * 0.81) % (Math.PI * 2),
        isEmber
      });
    }
  }
}

export function initCalderaMagmaBuffers() {
  if (!magmaCache.ready) {
    magmaCache.lakeBodyStrip = buildLakeBodyStrip();
    magmaCache.thermalGlowStrip = buildThermalGlowStrip();
    magmaCache.ready = true;
  }
  initPools();
}

export function updateCalderaAtmosphere(dt) {
  if (!magmaCache.ready) initCalderaMagmaBuffers();
  const safeDt = Math.min(dt || 0.016, 0.05);

  // Aktualizacja stalej puli babli magmy
  const bubbles = magmaCache.bubbles;
  for (let i = 0; i < bubbles.length; i++) {
    const b = bubbles[i];
    b.phase += b.speed * safeDt;
    if (b.phase >= 1) {
      b.phase -= 1;
      b.x = (b.x + 173) % (ARENA_4_WIDTH - 120) + 60;
    }
  }

  // Aktualizacja stalej puli iskier i popiolu
  const ash = magmaCache.ashPool;
  for (let i = 0; i < ash.length; i++) {
    const a = ash[i];
    a.phase += safeDt * 1.6;
    a.x += (a.vx + Math.sin(a.phase) * 12) * safeDt;
    a.y += a.vy * safeDt;
    if (a.y < -20) {
      a.y = 1410;
      a.x = (a.x + 211) % ARENA_4_WIDTH;
    }
    if (a.x < 0) a.x += ARENA_4_WIDTH;
    else if (a.x > ARENA_4_WIDTH) a.x -= ARENA_4_WIDTH;
  }
}

function getMagmaSurfaceY(x, t) {
  return 1390 + Math.sin(x * 0.007 + t * 2.5) * 7 + Math.cos(x * 0.014 - t * 1.8) * 4.5;
}

/**
 * Warstwa 3: Zywe jezioro magmy z plynacym rdzeniem, krami bazaltu, bablami i luna termalna
 */
export function drawLivingMagmaLake(ctx, t, crusts = [], viewLeft = 0, viewRight = ARENA_4_WIDTH) {
  if (!magmaCache.ready) initCalderaMagmaBuffers();
  ctx.save();

  const startX = Math.max(0, Math.floor((viewLeft - 120) / 80) * 80);
  const endX = Math.min(ARENA_4_WIDTH, Math.ceil((viewRight + 120) / 80) * 80);
  const spanW = Math.max(80, endX - startX);

  // A. Miekka luna termalna unoszaca sie nad tafla (jeden zbuforowany strip, ZERO shadowBlur!)
  if (magmaCache.thermalGlowStrip) {
    ctx.drawImage(magmaCache.thermalGlowStrip, startX, 1236, spanW, 160);
  }

  // B. Bazowe cialo jeziora magmy (jeden drawImage zbuforowanego gradientu)
  if (magmaCache.lakeBodyStrip) {
    ctx.drawImage(magmaCache.lakeBodyStrip, startX, 1384, spanW, 136);
  } else {
    ctx.fillStyle = '#FF6A00';
    ctx.fillRect(startX, 1384, spanW, 136);
  }

  // C. Pulsujace falujace pasmo plynacego rdzenia (#FFD15C -> #FF6A00)
  ctx.fillStyle = '#FF6A00';
  ctx.beginPath();
  ctx.moveTo(startX, 1418);
  for (let x = startX; x <= endX; x += 64) {
    ctx.lineTo(x, getMagmaSurfaceY(x, t));
  }
  ctx.lineTo(endX, 1418);
  ctx.closePath();
  ctx.fill();

  // Wewnetrzne zlote zyly na tafli
  ctx.strokeStyle = '#FFD15C';
  ctx.lineWidth = 2.6;
  ctx.beginPath();
  for (let x = startX; x <= endX; x += 48) {
    const wy = getMagmaSurfaceY(x, t) + 1.5;
    if (x === startX) ctx.moveTo(x, wy);
    else ctx.lineTo(x, wy);
  }
  ctx.stroke();

  // Ciemniejsze wstegi glebi na dnie jeziora
  ctx.fillStyle = 'rgba(72, 14, 10, 0.56)';
  ctx.beginPath();
  ctx.moveTo(startX, 1510);
  for (let x = startX; x <= endX; x += 80) {
    const wy = 1424 + Math.sin(x * 0.005 - t * 1.4) * 6;
    ctx.lineTo(x, wy);
  }
  ctx.lineTo(endX, 1510);
  ctx.closePath();
  ctx.fill();

  // D. Dryfujace ciemne kry bazaltowe (#121015) ze swiecacymi szczelinami (zroznicowane)
  for (let i = 0; i < crusts.length; i++) {
    const c = crusts[i];
    if (c.x + c.width < viewLeft - 80 || c.x - c.width > viewRight + 80) continue;
    const sinkOffset = ((i % 3) - 1) * 2.5;
    const wy = getMagmaSurfaceY(c.x, t) + sinkOffset + Math.sin(t * 1.7 + c.phase) * 2.2;
    const tilt = Math.sin(t * 1.1 + c.phase) * 0.045;
    const pts = c.roughness;

    ctx.save();
    ctx.translate(c.x, wy);
    ctx.rotate(tilt);

    // Glowna bryla kry
    ctx.fillStyle = (i % 2 === 0) ? '#121015' : '#18161C';
    ctx.beginPath();
    ctx.moveTo(pts[0].dx, pts[0].dy);
    for (let pi = 1; pi < pts.length; pi++) {
      ctx.lineTo(pts[pi].dx, pts[pi].dy);
    }
    ctx.closePath();
    ctx.fill();

    // Popielata gorna krawedz kry
    ctx.strokeStyle = '#3C4352';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(pts[0].dx, pts[0].dy);
    ctx.lineTo(pts[1].dx, pts[1].dy);
    ctx.lineTo(pts[2].dx, pts[2].dy);
    ctx.lineTo(pts[3].dx, pts[3].dy);
    ctx.lineTo(pts[4].dx, pts[4].dy);
    ctx.stroke();

    // Swiecaca szczelina bazaltowa (zroznicowana wzorem)
    ctx.strokeStyle = (i % 3 === 0) ? '#FFD15C' : '#FF7A18';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(-c.width * 0.24, 1);
    ctx.lineTo((i % 2 === 0 ? -4 : 6), c.height * 0.40);
    ctx.lineTo(c.width * 0.22, -1);
    ctx.stroke();

    ctx.restore();
  }

  // E. Okresowo rosnace i pekajace bable magmy (stala pula)
  const bubbles = magmaCache.bubbles;
  for (let i = 0; i < bubbles.length; i++) {
    const b = bubbles[i];
    if (b.x < viewLeft - 40 || b.x > viewRight + 40) continue;
    const wy = getMagmaSurfaceY(b.x, t);
    if (b.phase < 0.72) {
      const grow = b.phase / 0.72;
      const r = 2 + grow * b.maxRadius;
      ctx.fillStyle = '#FF6A00';
      ctx.beginPath();
      ctx.ellipse(b.x, wy + 2, r, r * 0.56, 0, Math.PI, 0, false);
      ctx.closePath();
      ctx.fill();

      ctx.fillStyle = '#FFD15C';
      ctx.beginPath();
      ctx.ellipse(b.x - r * 0.22, wy - r * 0.14, r * 0.42, r * 0.22, -0.2, 0, Math.PI * 2);
      ctx.fill();
    } else {
      // Pekniecie babla: rozszerzajacy sie pierscien zaru + 2 kropelki
      const pop = (b.phase - 0.72) / 0.28;
      const rr = b.maxRadius * (0.8 + pop * 0.9);
      const alpha = Math.max(0, 1 - pop);
      ctx.strokeStyle = `rgba(255, 209, 92, ${(alpha * 0.85).toFixed(3)})`;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.ellipse(b.x, wy + 1, rr, rr * 0.22, 0, 0, Math.PI * 2);
      ctx.stroke();

      const dropY = wy - Math.sin(pop * Math.PI) * 18;
      ctx.fillStyle = `rgba(255, 209, 92, ${alpha.toFixed(3)})`;
      ctx.fillRect(b.x - rr * 0.35 - 1.5, dropY, 3, 3);
      ctx.fillRect(b.x + rr * 0.35 - 1.5, dropY - 3, 3, 3);
    }
  }

  // F. Subtelne cieple odbicie na podstawach kolumn bazaltowych
  ctx.fillStyle = 'rgba(255, 122, 24, 0.26)';
  ctx.fillRect(1112, 1368, 156, 28);
  ctx.fillRect(1932, 1368, 156, 28);

  ctx.restore();
}

/**
 * Dysza geotermalna / komin skalny osadzajacy kazdy gejzer w jeziorze magmy
 */
function drawGeyserNozzle(ctx, g, t, gi) {
  const x = g.x;
  const y = g.y;
  const isTelegraph = g.state === 'TELEGRAPH';
  const isErupting = g.state === 'ERUPTING';

  // Skalny kolnierz bazaltowy wystajacy z tafli magmy
  ctx.fillStyle = '#151820';
  ctx.beginPath();
  ctx.moveTo(x - 54, y + 18);
  ctx.lineTo(x - 42, y - 18);
  ctx.lineTo(x - 28, y - 28);
  ctx.lineTo(x + 28, y - 28);
  ctx.lineTo(x + 42, y - 18);
  ctx.lineTo(x + 54, y + 18);
  ctx.closePath();
  ctx.fill();

  // Stalowa dysza wylotowa z kolnierzem
  ctx.fillStyle = '#252B38';
  ctx.fillRect(x - 32, y - 26, 64, 16);
  ctx.fillStyle = '#394154';
  ctx.fillRect(x - 36, y - 29, 72, 6);
  ctx.fillStyle = '#636B7A';
  ctx.fillRect(x - 36, y - 29, 72, 2);

  // Sruby i nity dyszy
  ctx.fillStyle = '#94A3B8';
  for (let bx = -28; bx <= 28; bx += 14) {
    ctx.fillRect(x + bx - 1.5, y - 21, 3, 3);
  }

  // Otwor gardzieli zmieniajacy barwe wg stanu
  if (isErupting) {
    ctx.fillStyle = '#FFF5C0';
  } else if (isTelegraph) {
    const pulse = 0.5 + 0.5 * Math.sin(t * 22 + gi * 3);
    ctx.fillStyle = pulse > 0.5 ? '#FFF2B2' : '#FF7A18';
  } else {
    ctx.fillStyle = '#2B140E';
  }
  ctx.fillRect(x - 26, y - 27, 52, 5);

  // Rim-light na bokach dyszy od lawy
  ctx.strokeStyle = isTelegraph || isErupting ? '#FFD15C' : '#FF7A18';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(x - 50, y + 10);
  ctx.lineTo(x - 40, y - 16);
  ctx.moveTo(x + 50, y + 10);
  ctx.lineTo(x + 40, y - 16);
  ctx.stroke();
}

/**
 * Warstwa 4: Gejzery z czytelnym telegrafowaniem (3 stany zsynchronizowane z logika areny)
 */
export function drawGeothermalGeysers(ctx, t, geysers = [], viewLeft = 0, viewRight = ARENA_4_WIDTH) {
  if (!magmaCache.ready) initCalderaMagmaBuffers();

  for (let gi = 0; gi < geysers.length; gi++) {
    const g = geysers[gi];
    if (g.x < viewLeft - 140 || g.x > viewRight + 140) continue;

    ctx.save();
    drawGeyserNozzle(ctx, g, t, gi);

    if (g.state === 'DORMANT') {
      // Spokoj: subtelne, cienkie smugi pary z wylotu
      for (let wi = 0; wi < 3; wi++) {
        const p = (t * 0.45 + wi * 0.33 + gi * 0.21) % 1;
        const wy = g.y - 32 - p * 86;
        const wx = g.x + Math.sin(t * 2.4 + wi * 2.1) * (8 + p * 12);
        const alpha = Math.sin(p * Math.PI) * 0.24;
        ctx.fillStyle = `rgba(176, 186, 202, ${alpha.toFixed(3)})`;
        ctx.beginPath();
        ctx.ellipse(wx, wy, 7 + p * 12, 4 + p * 7, 0, 0, Math.PI * 2);
        ctx.fill();
      }
    } else if (g.state === 'TELEGRAPH') {
      // Ostrzezenie: rozgrzewajacy sie rdzen, gestszy dym i szybkie mikro-iskry
      const urgency = 1 - Math.max(0, Math.min(1, g.timer / (g.telegraphTime || 1.5)));
      const pulse = 0.65 + 0.35 * Math.sin(t * (16 + urgency * 18));

      // Rozgrzana luna w gardzieli
      ctx.fillStyle = `rgba(255, 118, 22, ${(0.34 + 0.28 * urgency) * pulse})`;
      ctx.beginPath();
      ctx.ellipse(g.x, g.y - 32, 30 + urgency * 14, 14 + urgency * 10, 0, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = `rgba(255, 238, 168, ${0.78 * pulse})`;
      ctx.beginPath();
      ctx.ellipse(g.x, g.y - 29, 16 + urgency * 8, 6 + urgency * 4, 0, 0, Math.PI * 2);
      ctx.fill();

      // Gestniejaca ciemna kolumna dymu zapowiadajaca wybuch
      for (let si = 0; si < 5; si++) {
        const p = (t * (1.2 + urgency * 0.9) + si * 0.2) % 1;
        const sy = g.y - 34 - p * (110 + urgency * 70);
        const sx = g.x + Math.sin(t * 7 + si * 1.9) * (10 + p * 16);
        const alpha = (1 - p) * (0.34 + urgency * 0.22);
        ctx.fillStyle = `rgba(38, 30, 34, ${alpha.toFixed(3)})`;
        ctx.beginPath();
        ctx.ellipse(sx, sy, 12 + p * 16, 8 + p * 10, 0, 0, Math.PI * 2);
        ctx.fill();
      }

      // Szybkie mikro-iskry sygnalizacyjne
      ctx.fillStyle = '#FFD15C';
      for (let ki = 0; ki < 7; ki++) {
        const kp = (t * 2.8 + ki * 0.143 + gi * 0.37) % 1;
        const kx = g.x + Math.sin(ki * 3.7 + t * 8) * (18 + kp * 14);
        const ky = g.y - 30 - kp * (95 + urgency * 110);
        ctx.fillRect(kx - 1.5, ky - 4, 3, 7);
      }

      // Czytelny pionowy marker ostrzegawczy (delikatna przerywana strefa razenia)
      ctx.strokeStyle = `rgba(255, 138, 0, ${(0.22 + 0.30 * urgency * pulse).toFixed(3)})`;
      ctx.lineWidth = 1.6;
      ctx.setLineDash([8, 10]);
      ctx.beginPath();
      ctx.moveTo(g.x - 28, g.y - 34);
      ctx.lineTo(g.x - 28, g.y - g.height * 0.85);
      ctx.moveTo(g.x + 28, g.y - 34);
      ctx.lineTo(g.x + 28, g.y - g.height * 0.85);
      ctx.stroke();
      ctx.setLineDash([]);
    } else if (g.state === 'ERUPTING') {
      // Erupcja: wielowarstwowy dynamiczny slup ognia (outer -> mid -> white-yellow core)
      const hErupt = g.height;
      const wBase = g.width * 0.56 + Math.sin(t * 28 + gi * 5) * 4;
      const topY = g.y - hErupt;

      // 1. Zewnetrzna dynamiczna otoczka ognia (czyste zwezajace sie wielokaty, zero prostokatnego szwu)
      const swayTop = Math.sin(t * 23 + gi) * 10;
      const swayMidL = Math.sin(t * 19 + gi) * 6;
      const swayMidR = Math.cos(t * 21 + gi) * 6;
      ctx.fillStyle = 'rgba(185, 38, 16, 0.72)';
      ctx.beginPath();
      ctx.moveTo(g.x - wBase * 1.18, g.y - 22);
      ctx.quadraticCurveTo(g.x - wBase * 1.02 - swayMidL, g.y - hErupt * 0.52, g.x + swayTop, topY - 14);
      ctx.quadraticCurveTo(g.x + wBase * 1.02 + swayMidR, g.y - hErupt * 0.52, g.x + wBase * 1.18, g.y - 22);
      ctx.closePath();
      ctx.fill();

      // 2. Pomaranczowy slup ognia
      ctx.fillStyle = '#FF6A00';
      ctx.beginPath();
      ctx.moveTo(g.x - wBase * 0.88, g.y - 22);
      ctx.quadraticCurveTo(g.x - wBase * 0.66 + swayMidR * 0.5, g.y - hErupt * 0.56, g.x + swayTop * 0.6, topY + 12);
      ctx.quadraticCurveTo(g.x + wBase * 0.66 - swayMidL * 0.5, g.y - hErupt * 0.56, g.x + wBase * 0.88, g.y - 22);
      ctx.closePath();
      ctx.fill();

      // 3. Zloty srodkowy stozek
      ctx.fillStyle = '#FFD15C';
      ctx.beginPath();
      ctx.moveTo(g.x - wBase * 0.56, g.y - 22);
      ctx.quadraticCurveTo(g.x - wBase * 0.36, g.y - hErupt * 0.52, g.x + swayTop * 0.35, topY + 48);
      ctx.quadraticCurveTo(g.x + wBase * 0.36, g.y - hErupt * 0.52, g.x + wBase * 0.56, g.y - 22);
      ctx.closePath();
      ctx.fill();

      // Odrywajace sie jezyki ognia
      for (let fi = 0; fi < 7; fi++) {
        const fp = (t * 3.4 + fi * 0.143 + gi * 0.4) % 1;
        const fx = g.x + Math.sin(fi * 4.3 + t * 14) * (14 + fp * 24);
        const fy = g.y - 38 - fp * (hErupt * 0.96);
        const fw = 11 * (1 - fp * 0.65);
        const fh = 26 * (1 - fp * 0.45);
        ctx.fillStyle = fp < 0.45 ? '#FFD15C' : (fp < 0.78 ? '#FF7A18' : '#DC2626');
        ctx.beginPath();
        ctx.moveTo(fx, fy - fh * 0.65);
        ctx.lineTo(fx + fw * 0.55, fy + fh * 0.35);
        ctx.lineTo(fx - fw * 0.55, fy + fh * 0.35);
        ctx.closePath();
        ctx.fill();
      }

      // 4. Jasny bialo-zolty rdzen erupcji
      ctx.fillStyle = '#FFF5C0';
      ctx.beginPath();
      ctx.moveTo(g.x - wBase * 0.30, g.y - 22);
      ctx.quadraticCurveTo(g.x - wBase * 0.14, g.y - hErupt * 0.40, g.x + swayTop * 0.18, topY + 120);
      ctx.quadraticCurveTo(g.x + wBase * 0.14, g.y - hErupt * 0.40, g.x + wBase * 0.30, g.y - 22);
      ctx.closePath();
      ctx.fill();
    }

    ctx.restore();
  }
}

/**
 * Warstwa 5A: Stala lekka pula popiolu i unoszacych sie iskier (proste kwadraty/kreski)
 */
export function drawCalderaAshAndEmbers(ctx, viewLeft, viewRight, viewTop, viewBottom, embers = [], splashes = []) {
  if (!magmaCache.ready) initCalderaMagmaBuffers();
  ctx.save();

  // Tlo atmosferyczne: popiol i iskry
  const ash = magmaCache.ashPool;
  for (let i = 0; i < ash.length; i++) {
    const a = ash[i];
    if (a.x < viewLeft - 20 || a.x > viewRight + 20 || a.y < viewTop - 20 || a.y > viewBottom + 20) continue;
    if (a.isEmber) {
      ctx.fillStyle = (i % 6 === 0) ? '#FFD15C' : '#FF7A18';
      ctx.fillRect(a.x, a.y, a.size, a.size * 1.6);
    } else {
      ctx.fillStyle = 'rgba(138, 148, 166, 0.38)';
      ctx.fillRect(a.x, a.y, a.size, a.size * 0.8);
    }
  }

  // Dynamiczne iskry z gejzerow / trafien (pula z index.js)
  for (let i = 0; i < embers.length; i++) {
    const e = embers[i];
    if (!e.active) continue;
    ctx.globalAlpha = e.alpha;
    ctx.fillStyle = e.color;
    ctx.fillRect(e.x - e.size * 0.5, e.y - e.size * 0.5, e.size, e.size * 1.4);
  }

  // Dynamiczne rozbryzgi magmy (pula z index.js)
  for (let i = 0; i < splashes.length; i++) {
    const p = splashes[i];
    if (!p.active) continue;
    ctx.globalAlpha = p.alpha;
    ctx.fillStyle = p.color;
    ctx.fillRect(p.x - p.size * 0.5, p.y - p.size * 0.5, p.size, p.size);
  }

  ctx.restore();
}

/**
 * Warstwa 5B: Delikatny foreground (~1.12x paralaksa) przy samych skrajnych krawedziach ekranu
 * Nigdy nie zaslania centrum walki ani linii stapania
 */
export function drawCalderaEdgeForeground(ctx, camera) {
  if (!camera || !ctx.canvas) return;
  const zoom = camera.zoom || 1;
  const camX = camera.x || 0;
  const camY = camera.y || 0;
  const logicalW = (ctx.canvas.clientWidth || ctx.canvas.width || 1280);
  const logicalH = (ctx.canvas.clientHeight || ctx.canvas.height || 720);

  ctx.save();
  // Przejdz do przestrzeni ekranowej, abysmy zawsze trzymali sylwetki na skrajnych krawedziach
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  const dprX = ctx.canvas.width / Math.max(1, logicalW);
  const dprY = ctx.canvas.height / Math.max(1, logicalH);
  ctx.scale(dprX, dprY);

  const shiftX = Math.max(-28, Math.min(28, -(camX - 1400) * 0.018));
  const shiftY = Math.max(-16, Math.min(16, -(camY - 400) * 0.018));

  ctx.fillStyle = 'rgba(7, 9, 14, 0.88)';

  // Lewy dolny / skrajny obsydianowy nawis (max ~52px przy krawedzi)
  ctx.beginPath();
  ctx.moveTo(-40, -20);
  ctx.lineTo(36 + shiftX * 0.4, -20);
  ctx.lineTo(18 + shiftX * 0.5, 92 + shiftY * 0.5);
  ctx.lineTo(44 + shiftX * 0.6, 178 + shiftY * 0.6);
  ctx.lineTo(8 + shiftX * 0.3, 286 + shiftY * 0.4);
  ctx.lineTo(-40, 320);
  ctx.closePath();
  ctx.fill();

  // Prawy gorny skrajny nawis + zerwany lancuch
  ctx.beginPath();
  ctx.moveTo(logicalW + 40, -20);
  ctx.lineTo(logicalW - 44 + shiftX * 0.4, -20);
  ctx.lineTo(logicalW - 22 + shiftX * 0.5, 86 + shiftY * 0.5);
  ctx.lineTo(logicalW - 52 + shiftX * 0.6, 168 + shiftY * 0.6);
  ctx.lineTo(logicalW - 14 + shiftX * 0.3, 260 + shiftY * 0.4);
  ctx.lineTo(logicalW + 40, 290);
  ctx.closePath();
  ctx.fill();

  // Cienki zerwany lancuch w lewym i prawym skrajnym narozniku (1.12x)
  ctx.strokeStyle = 'rgba(20, 24, 34, 0.86)';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(logicalW - 32 + shiftX * 0.8, 0);
  ctx.lineTo(logicalW - 28 + shiftX * 1.12, 118 + shiftY * 0.9);
  ctx.moveTo(28 + shiftX * 0.8, 0);
  ctx.lineTo(32 + shiftX * 1.12, 92 + shiftY * 0.9);
  ctx.stroke();

  // Dyskretny cieply rim-light na dolnych odlamkach nawisow
  ctx.strokeStyle = 'rgba(255, 122, 24, 0.18)';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(44 + shiftX * 0.6, 178 + shiftY * 0.6);
  ctx.lineTo(8 + shiftX * 0.3, 286 + shiftY * 0.4);
  ctx.moveTo(logicalW - 52 + shiftX * 0.6, 168 + shiftY * 0.6);
  ctx.lineTo(logicalW - 14 + shiftX * 0.3, 260 + shiftY * 0.4);
  ctx.stroke();

  ctx.restore();
  void zoom;
}
