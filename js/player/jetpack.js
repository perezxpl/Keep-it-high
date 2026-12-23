// =========================================================================
// PLAYER/JETPACK.JS - FASONY I MODYFIKACJA KOLORU OGNIA Z JETPACKA
// Dedykowany moduł stylów i barw napędu odrzutowego postaci
// =========================================================================

import { DEFAULT_VISUALS } from './hair.js';

export const JETPACK_STYLE_LIST = [
  'classic' // Model podstawowy: Tytanowy plecak odrzutowy Mk.I z dwoma cylindrami i diodami LED
];

export const JETPACK_STYLE_NAMES = {
  classic: 'Plecak Odrzutowy Mk.I'
};

// Dostępne kolory ognia i poświaty napędu jetpacka
export const JETPACK_COLOR_LIST = [
  '#00e5ff', // Błękitny Neon (Cyan Ion - domyślny hosta)
  '#f97316', // Ognisty Pomarańcz (Blaze Orange - klasyczny ogień)
  '#10b981', // Kwasowa Zieleń (Toxic Acid - kwasowy jad)
  '#a855f7', // Fioletowa Plazma (Void Plasma - antymateria)
  '#ef4444', // Rubinowa Czerwień (Crimson Fury - rakietowy)
  '#eab308', // Złocisty Słoneczny (Solar Gold - termiczny)
  '#ec4899', // Cyber Róż (Neon Pink - synthwave)
  '#f8fafc'  // Biały Kriogeniczny (Cryo Ice - chłodny lód)
];

export const JETPACK_COLOR_NAMES = {
  '#00e5ff': 'Błękitny Neon (Cyjan)',
  '#f97316': 'Ognisty Pomarańcz (Ogień)',
  '#10b981': 'Kwasowa Zieleń (Kwas)',
  '#a855f7': 'Fioletowa Plazma (Plazma)',
  '#ef4444': 'Rubinowa Czerwień (Rakietowy)',
  '#eab308': 'Złocisty Słoneczny (Słoneczny)',
  '#ec4899': 'Cyber Róż (Synthwave)',
  '#f8fafc': 'Kriogeniczny Lód (Biały)'
};

/**
 * Zwraca kompletną paletę barwną dla wybranego koloru ognia jetpacka:
 * odcień bazowy, poświatę, rdzeń, głęboki cień oraz zestaw barw dla cząsteczek.
 */
export function getJetpackFlamePalette(color = '#00e5ff') {
  const c = String(color).toLowerCase();

  switch (c) {
    case '#f97316': // Pomarańczowy ogień
      return {
        base: '#f97316',
        glow: '#fb923c',
        light: '#fed7aa',
        deep: '#ea580c',
        alphaZero: 'rgba(249, 115, 22, 0)',
        particles: ['#f97316', '#fb923c', '#fdba74', '#ffffff']
      };
    case '#10b981': // Kwasowa zieleń
      return {
        base: '#10b981',
        glow: '#34d399',
        light: '#a7f3d0',
        deep: '#059669',
        alphaZero: 'rgba(16, 185, 129, 0)',
        particles: ['#10b981', '#34d399', '#6ee7b7', '#ffffff']
      };
    case '#a855f7': // Fioletowa plazma
      return {
        base: '#a855f7',
        glow: '#c084fc',
        light: '#e9d5ff',
        deep: '#7e22ce',
        alphaZero: 'rgba(168, 85, 247, 0)',
        particles: ['#a855f7', '#c084fc', '#d8b4fe', '#ffffff']
      };
    case '#ef4444': // Rubinowa czerwień
      return {
        base: '#ef4444',
        glow: '#f87171',
        light: '#fecaca',
        deep: '#b91c1c',
        alphaZero: 'rgba(239, 68, 68, 0)',
        particles: ['#ef4444', '#f87171', '#fca5a5', '#ffffff']
      };
    case '#eab308': // Złocisty słoneczny
      return {
        base: '#eab308',
        glow: '#facc15',
        light: '#fef08a',
        deep: '#ca8a04',
        alphaZero: 'rgba(234, 179, 8, 0)',
        particles: ['#eab308', '#facc15', '#fde047', '#ffffff']
      };
    case '#ec4899': // Cyber róż
      return {
        base: '#ec4899',
        glow: '#f472b6',
        light: '#fbcfe8',
        deep: '#be185d',
        alphaZero: 'rgba(236, 72, 153, 0)',
        particles: ['#ec4899', '#f472b6', '#f9a8d4', '#ffffff']
      };
    case '#f8fafc': // Biały kriogeniczny
      return {
        base: '#e2e8f0',
        glow: '#93c5fd',
        light: '#ffffff',
        deep: '#64748b',
        alphaZero: 'rgba(226, 232, 240, 0)',
        particles: ['#ffffff', '#e2e8f0', '#93c5fd', '#60a5fa']
      };
    case '#00e5ff': // Błękitny cyjan (domyślny)
    default:
      return {
        base: '#00e5ff',
        glow: '#38bdf8',
        light: '#a5f3fc',
        deep: '#0284c7',
        alphaZero: 'rgba(0, 229, 255, 0)',
        particles: ['#00e5ff', '#38bdf8', '#0284c7', '#ffffff']
      };
  }
}

const _plumeMetricsOut = {
  plumeLen: 19.0,
  mouthW: 6.0,
  turboInt: 0,
  isBoost: false,
  isJukeBoost: false
};

/**
 * Wylicza zwarte wymiary strumienia odrzutowego (dlugosc i szerokosc u wylotu)
 * dla zwyklego lotu, zrywu i Turbo bez alokacji co klatke.
 */
export function computeJetpackPlumeMetrics(nozzleWidth = 5.0, power = 1.0, options = null, jitter = 0, out = null) {
  const dst = out || _plumeMetricsOut;
  const opts = options || {};
  const pwr = Math.max(0.28, Math.min(1.3, power));
  const isBoost = !!opts.boost;
  const isJukeBoost = !!opts.jukeBoost;
  const isDynamicRaptor = !!opts.dynamicRaptor;
  const turboInt = (typeof opts.turboIntensity === 'number' && opts.turboIntensity > 0)
    ? Math.min(1, opts.turboIntensity)
    : 0;

  let plumeLen;
  if (typeof opts.length === 'number') {
    plumeLen = opts.length * (0.88 + pwr * 0.22 + jitter * 0.08);
  } else if (isDynamicRaptor) {
    let normalLen;
    if (pwr <= 0.45) {
      const hoverT = Math.max(0, (pwr - 0.28) / 0.17);
      normalLen = 9.5 + hoverT * 2.0;
    } else {
      const climbT = Math.min(1.0, (pwr - 0.45) / 0.55);
      normalLen = 11.5 + climbT * 7.5;
    }

    if (turboInt > 0.01) {
      // Zwarte Turbo: ~1.32x zwyklego lotu (~25.2 px), moc nadrabiana szerokoscia i blaskiem
      const turboTarget = 25.0 + Math.max(0, Math.min(1.2, (pwr - 1.0) * 1.0));
      const baseRef = isJukeBoost ? Math.max(normalLen, 24.0) : normalLen;
      plumeLen = baseRef + (turboTarget - baseRef) * turboInt + jitter * (1.05 + turboInt * 0.45);
    } else if (isJukeBoost) {
      plumeLen = 26.5 + Math.min(2.8, pwr * 2.1) + jitter * 1.35;
    } else if (isBoost) {
      plumeLen = 22.0 + Math.min(2.4, pwr * 1.8) + jitter * 1.2;
    } else {
      plumeLen = normalLen + jitter * (pwr <= 0.45 ? 0.65 : 1.05);
    }
  } else {
    plumeLen = 12.5 * (0.88 + pwr * 0.22 + jitter * 0.08);
    if (turboInt > 0.01) {
      plumeLen *= (1.0 + turboInt * 0.32);
    }
  }

  const widthBoost = (isBoost && turboInt <= 0.01) ? 1.04 : 0.94;
  const turboWidthScale = 1.0 + turboInt * 0.34;
  const mouthW = Math.max(nozzleWidth * widthBoost * turboWidthScale, 3.6);

  dst.plumeLen = plumeLen;
  dst.mouthW = mouthW;
  dst.turboInt = turboInt;
  dst.isBoost = isBoost;
  dst.isJukeBoost = isJukeBoost;
  return dst;
}

function traceOrganicPlumePath(ctx, hasBezier, baseHalfW, bulgeHalfW, len, tipX, asymL, asymR) {
  ctx.beginPath();
  ctx.moveTo(-baseHalfW, 0);
  if (hasBezier) {
    ctx.bezierCurveTo(
      -bulgeHalfW * asymL, len * 0.24,
      -bulgeHalfW * 0.50 * asymL + tipX * 0.42, len * 0.68,
      tipX, len
    );
    ctx.bezierCurveTo(
      bulgeHalfW * 0.50 * asymR + tipX * 0.42, len * 0.68,
      bulgeHalfW * asymR, len * 0.24,
      baseHalfW, 0
    );
  } else {
    ctx.quadraticCurveTo(-bulgeHalfW * asymL, len * 0.40, tipX, len);
    ctx.quadraticCurveTo(bulgeHalfW * asymR, len * 0.40, baseHalfW, 0);
  }
  ctx.quadraticCurveTo(0, -1.1, -baseHalfW, 0);
  ctx.closePath();
}

/**
 * Renderuje wielowarstwowy, swietlisty strumien odrzutowy z dyszy:
 * - miekka poswiata addytywna ('lighter') bez shadowBlur i gradientow
 * - 3 wspolosiowe warstwy organicznych krzywych Beziera (otoczka, goracy plaszcz, rdzen)
 * - zar w kielichu dyszy (nozzle throat glow)
 * - wewnetrzne romby Macha (shock diamonds) i deterministyczne mikro-iskry (zero alokacji)
 */
export function drawJetpackThrustPlume(
  ctx,
  originX,
  originY,
  nozzleWidth = 5.0,
  angle = Math.PI / 2,
  power = 1.0,
  palette = null,
  options = {}
) {
  if (!ctx) return;
  const pwr = Math.max(0.28, Math.min(1.3, power));
  const pal = palette || getJetpackFlamePalette('#00e5ff');
  const now = (typeof performance !== 'undefined' ? performance.now() : Date.now());
  const timeSec = now * 0.001;

  const isDynamicRaptor = !!options.dynamicRaptor;
  const useCustomPalette = !!options.preservePalette || !isDynamicRaptor;
  const turboIntRaw = (typeof options.turboIntensity === 'number' && options.turboIntensity > 0)
    ? Math.min(1, options.turboIntensity)
    : 0;

  const freqScale = 1.0 + turboIntRaw * 0.58;
  const t1 = timeSec * (34.0 * freqScale);
  const t2 = timeSec * (57.0 * freqScale);
  const t3 = timeSec * (89.0 * freqScale);
  const jitter = Math.sin(t1) * 0.45 + Math.cos(t2) * 0.35 + Math.sin(t3) * 0.20;
  const widthPulse = Math.cos(t1 * 0.85) * 0.5 + Math.sin(t2 * 1.15) * 0.5;

  const metrics = computeJetpackPlumeMetrics(nozzleWidth, pwr, options, jitter);
  const plumeLen = metrics.plumeLen;
  const mouthW = metrics.mouthW;
  const turboInt = metrics.turboInt;
  const isBoost = metrics.isBoost;
  const halfW = mouthW * 0.5;
  const normalMix = Math.max(0, 1.0 - turboInt);

  const tipBendNorm = (typeof options.tipBend === 'number' && Number.isFinite(options.tipBend))
    ? Math.max(-1, Math.min(1, options.tipBend))
    : 0;
  const dragTipX = tipBendNorm * Math.min(3.0, plumeLen * 0.085);

  const swayOuter = (Math.sin(t1 * 0.72) * 0.6 + Math.cos(t2 * 0.91) * 0.4) * (halfW * 0.26);
  const swayMid = (Math.sin(t1 * 0.72 + 1.35) * 0.55 + Math.cos(t2 * 0.91 + 0.9) * 0.45) * (halfW * 0.16);
  const swayCore = (Math.sin(t1 * 0.88 + 2.5) * 0.5 + Math.cos(t3 * 0.65) * 0.5) * (halfW * 0.07);
  const asymL1 = 1.0 + Math.sin(t1 * 0.95 + 0.4) * 0.09;
  const asymR1 = 1.0 + Math.cos(t1 * 0.95 + 1.9) * 0.09;
  const asymL2 = 1.0 + Math.sin(t2 * 0.82 + 1.7) * 0.07;
  const asymR2 = 1.0 + Math.cos(t2 * 0.82 + 2.9) * 0.07;

  const outerDeepNormal = useCustomPalette ? (pal.deep || pal.base) : '#ff4e0c';
  const outerWarmNormal = useCustomPalette ? pal.base : '#ff9119';
  const midNormal = useCustomPalette ? (pal.glow || pal.light) : '#ffd44a';
  const coreNormal = useCustomPalette ? (pal.light || '#fffcee') : '#fffcee';
  const throatNormal = useCustomPalette ? (pal.glow || pal.base) : '#ffad33';

  const hasBezier = typeof ctx.bezierCurveTo === 'function';
  const hasStroke = typeof ctx.stroke === 'function';
  const prevComposite = ctx.globalCompositeOperation || 'source-over';
  const prevAlpha = (typeof ctx.globalAlpha === 'number') ? ctx.globalAlpha : 1.0;

  ctx.save();
  ctx.translate(originX, originY);
  ctx.rotate(angle - Math.PI / 2);

  // 1. Miekka poswiata addytywna ('lighter') wokol gornej czesci strumienia (zero shadowBlur)
  ctx.globalCompositeOperation = 'lighter';
  const haloRx = halfW * (1.72 + turboInt * 0.38 + widthPulse * 0.08);
  const haloRy = plumeLen * (0.50 + turboInt * 0.06);
  const haloY = plumeLen * 0.30;

  if (normalMix > 0.02) {
    ctx.globalAlpha = (isBoost ? 0.24 : 0.19) * normalMix;
    ctx.fillStyle = outerDeepNormal;
    ctx.beginPath();
    ctx.ellipse(dragTipX * 0.25, haloY, haloRx, haloRy, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.globalAlpha = (isBoost ? 0.24 : 0.18) * normalMix;
    ctx.fillStyle = outerWarmNormal;
    traceOrganicPlumePath(
      ctx, hasBezier,
      halfW * 1.15, halfW * (1.42 + widthPulse * 0.08),
      plumeLen * 1.05, swayOuter + dragTipX,
      asymL1, asymR1
    );
    ctx.fill();
  }
  if (turboInt > 0.01) {
    ctx.globalAlpha = 0.28 * turboInt;
    ctx.fillStyle = '#008cff';
    ctx.beginPath();
    ctx.ellipse(dragTipX * 0.22, haloY, haloRx * 1.08, haloRy * 1.05, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.globalAlpha = 0.26 * turboInt;
    ctx.fillStyle = '#26e0ff';
    traceOrganicPlumePath(
      ctx, hasBezier,
      halfW * 1.18, halfW * (1.46 + widthPulse * 0.10),
      plumeLen * 1.06, swayOuter * 0.85 + dragTipX,
      asymL1, asymR1
    );
    ctx.fill();
  }

  // 2. Warstwa 1 (zewnetrzna otoczka ognia / plazmy) - pelny kontrast na jasnym i ciemnym tle
  ctx.globalCompositeOperation = prevComposite;
  const outerBulge = halfW * (1.22 + widthPulse * 0.08);
  const outerTipX = swayOuter + dragTipX;

  if (normalMix > 0.02) {
    ctx.globalAlpha = (isBoost ? 0.82 : 0.76) * normalMix;
    ctx.fillStyle = outerDeepNormal;
    traceOrganicPlumePath(ctx, hasBezier, halfW, outerBulge, plumeLen, outerTipX, asymL1, asymR1);
    ctx.fill();

    ctx.globalAlpha = (isBoost ? 0.78 : 0.72) * normalMix;
    ctx.fillStyle = outerWarmNormal;
    traceOrganicPlumePath(
      ctx, hasBezier,
      halfW * 0.86, outerBulge * 0.86,
      plumeLen * 0.90, swayOuter * 0.8 + dragTipX * 0.82,
      asymL2, asymR2
    );
    ctx.fill();
  }
  if (turboInt > 0.01) {
    ctx.globalAlpha = 0.84 * turboInt;
    ctx.fillStyle = '#008cff';
    traceOrganicPlumePath(ctx, hasBezier, halfW, outerBulge * 1.04, plumeLen, outerTipX * 0.85, asymL1, asymR1);
    ctx.fill();

    ctx.globalAlpha = 0.80 * turboInt;
    ctx.fillStyle = '#26e0ff';
    traceOrganicPlumePath(
      ctx, hasBezier,
      halfW * 0.86, outerBulge * 0.88,
      plumeLen * 0.90, swayOuter * 0.7 + dragTipX * 0.78,
      asymL2, asymR2
    );
    ctx.fill();
  }

  // 3. Warstwa 2 (goracy plaszcz srodkowy: ~68% szerokosci, ~78% dlugosci, przesuniety fazowo)
  const midHalfW = halfW * 0.68;
  const midBulge = halfW * (0.82 + widthPulse * 0.05);
  const midLen = plumeLen * 0.78;
  const midTipX = swayMid + dragTipX * 0.55;

  if (normalMix > 0.02) {
    ctx.globalAlpha = (isBoost ? 0.92 : 0.86) * normalMix;
    ctx.fillStyle = midNormal;
    traceOrganicPlumePath(ctx, hasBezier, midHalfW, midBulge, midLen, midTipX, asymL2, asymR2);
    ctx.fill();
  }
  if (turboInt > 0.01) {
    ctx.globalAlpha = 0.92 * turboInt;
    ctx.fillStyle = '#9bf8ff';
    traceOrganicPlumePath(ctx, hasBezier, midHalfW * 1.04, midBulge * 1.06, midLen, midTipX * 0.85, asymL2, asymR2);
    ctx.fill();
  }

  // 4. Warstwa 3 (bialo-goracy rdzen u nasady: ~42% szerokosci, ~46-52% dlugosci)
  const coreHalfW = halfW * (0.42 + turboInt * 0.05);
  const coreBulge = coreHalfW * (1.18 + widthPulse * 0.06);
  const coreLen = plumeLen * (0.46 + (isBoost ? 0.03 : 0) + turboInt * 0.06);
  const coreTipX = swayCore + dragTipX * 0.18;

  ctx.globalAlpha = 0.95 + turboInt * 0.04;
  ctx.fillStyle = turboInt >= 0.45 ? '#f2fdff' : coreNormal;
  traceOrganicPlumePath(ctx, hasBezier, coreHalfW, coreBulge, coreLen, coreTipX, asymR1, asymL1);
  ctx.fill();

  // 5. Zar w kielichu dyszy (nozzle throat glow) + wewnetrzne romby Macha + mikro-iskry ('lighter')
  ctx.globalCompositeOperation = 'lighter';

  const throatY = 0.75;
  const throatRx = halfW * (0.98 + turboInt * 0.16 + widthPulse * 0.04);
  const throatRy = 1.9 + turboInt * 0.55;
  if (normalMix > 0.02) {
    ctx.globalAlpha = 0.58 * normalMix;
    ctx.fillStyle = throatNormal;
    ctx.beginPath();
    ctx.ellipse(0, throatY, throatRx, throatRy, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  if (turboInt > 0.01) {
    ctx.globalAlpha = 0.74 * turboInt;
    ctx.fillStyle = '#26e0ff';
    ctx.beginPath();
    ctx.ellipse(0, throatY, throatRx * 1.08, throatRy * 1.08, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 0.82 + turboInt * 0.14;
  ctx.fillStyle = turboInt >= 0.45 ? '#f2fdff' : '#fffcee';
  ctx.beginPath();
  ctx.ellipse(0, throatY, halfW * 0.58, 1.25 + turboInt * 0.25, 0, 0, Math.PI * 2);
  ctx.fill();

  // Wewnetrzne romby / soczewki Macha (scisle wewnatrz plaszcza, zgrupowane do 2 draw calls)
  if (plumeLen >= 11.5) {
    const diamondCount = (turboInt > 0.15 || isBoost) ? 3 : 2;
    const machPulse = ((timeSec * (8.5 + turboInt * 7.5)) % 1.0) * 0.06;
    const machGlowCol = turboInt >= 0.35 ? '#9bf8ff' : midNormal;
    const machCoreCol = turboInt >= 0.35 ? '#f2fdff' : '#fffcee';
    const machStrength = 0.50 + turboInt * 0.42 + (isBoost ? 0.10 : 0);

    ctx.globalAlpha = Math.min(0.58, 0.46 * machStrength);
    ctx.fillStyle = machGlowCol;
    ctx.beginPath();
    for (let i = 0; i < diamondCount; i++) {
      const frac = 0.25 + i * 0.21 + machPulse;
      if (frac >= 0.82) break;
      const dy = plumeLen * frac;
      const dx = midTipX * (frac * 0.65);
      const scaleD = 1.0 - i * 0.26;
      const dw = Math.min(halfW * 0.40, (1.15 + turboInt * 0.55) * scaleD);
      const dh = (1.85 + turboInt * 0.65) * scaleD;
      ctx.moveTo(dx + dw * 1.25, dy);
      ctx.ellipse(dx, dy, dw * 1.25, dh * 0.85, 0, 0, Math.PI * 2);
    }
    ctx.fill();

    ctx.globalAlpha = Math.min(0.88, 0.70 * machStrength);
    ctx.fillStyle = machCoreCol;
    ctx.beginPath();
    for (let i = 0; i < diamondCount; i++) {
      const frac = 0.25 + i * 0.21 + machPulse;
      if (frac >= 0.82) break;
      const dy = plumeLen * frac;
      const dx = midTipX * (frac * 0.65);
      const scaleD = 1.0 - i * 0.26;
      const dw = Math.min(halfW * 0.40, (1.15 + turboInt * 0.55) * scaleD);
      const dh = (1.85 + turboInt * 0.65) * scaleD;
      ctx.moveTo(dx, dy - dh);
      ctx.quadraticCurveTo(dx + dw * 0.85, dy, dx, dy + dh);
      ctx.quadraticCurveTo(dx - dw * 0.85, dy, dx, dy - dh);
      ctx.closePath();
    }
    ctx.fill();
  }

  // Deterministyczne mikro-iskry / smugi pedu odrywajace sie z koncowki (zero tablic, 2 zgrupowane sciezki)
  const sparkCount = (turboInt > 0.15 || isBoost) ? 6 : 4;
  const sparkSpeed = 3.4 + turboInt * 2.8;
  const sparkCol = turboInt >= 0.40 ? '#9bf8ff' : midNormal;
  const sparkHotCol = turboInt >= 0.40 ? '#f2fdff' : '#fffcee';

  for (let pass = 0; pass < 2; pass++) {
    ctx.globalAlpha = (pass === 0 ? 0.68 : 0.48) + turboInt * 0.16;
    if (hasStroke) {
      ctx.strokeStyle = pass === 0 ? sparkHotCol : sparkCol;
      ctx.lineWidth = pass === 0 ? 1.15 : 0.9;
      ctx.beginPath();
      for (let i = pass; i < sparkCount; i += 2) {
        const rawPhase = timeSec * sparkSpeed + i * 0.173;
        const cycle = Math.floor(rawPhase);
        const phase = rawPhase - cycle;
        if (phase > 0.92) continue;
        const seed = Math.sin(i * 12.9898 + cycle * 7.231);
        const startFrac = 0.56 + (i & 1) * 0.12;
        const sy = plumeLen * (startFrac + phase * (0.72 + turboInt * 0.16));
        const sx = seed * halfW * (0.42 + phase * 0.72) + dragTipX * (0.55 + phase * 0.65);
        const streakLen = (2.3 + turboInt * 1.4) * (1.0 - phase * 0.72);
        ctx.moveTo(sx, sy);
        ctx.lineTo(sx + dragTipX * 0.09 + seed * 0.45, sy + streakLen);
      }
      ctx.stroke();
    } else {
      ctx.fillStyle = pass === 0 ? sparkHotCol : sparkCol;
      ctx.beginPath();
      for (let i = pass; i < sparkCount; i += 2) {
        const rawPhase = timeSec * sparkSpeed + i * 0.173;
        const cycle = Math.floor(rawPhase);
        const phase = rawPhase - cycle;
        if (phase > 0.92) continue;
        const seed = Math.sin(i * 12.9898 + cycle * 7.231);
        const startFrac = 0.56 + (i & 1) * 0.12;
        const sy = plumeLen * (startFrac + phase * (0.72 + turboInt * 0.16));
        const sx = seed * halfW * (0.42 + phase * 0.72) + dragTipX * (0.55 + phase * 0.65);
        const r = Math.max(0.35, (1.0 - phase) * 1.0);
        ctx.moveTo(sx + r, sy);
        ctx.ellipse(sx, sy, r * 0.75, r * 1.4, 0, 0, Math.PI * 2);
      }
      ctx.fill();
    }
  }

  ctx.globalCompositeOperation = prevComposite;
  ctx.globalAlpha = prevAlpha;
  ctx.restore();
}

/**
 * Renderuje estetyczny podgląd modelu jetpacka z aktywnym płomieniem wybranego koloru
 * wewnątrz kafelka Kreatora Postaci (canvas 68x68).
 */
export function drawJetpackPreview(
  ctx,
  canvasW,
  canvasH,
  styleId = 'classic',
  flameColor = '#00e5ff',
  visuals = {}
) {
  if (!ctx) return;
  ctx.clearRect(0, 0, canvasW, canvasH);

  const flamePal = getJetpackFlamePalette(flameColor || visuals.jetpackColor || '#00e5ff');

  ctx.save();
  // Centrowanie w oknie kafelka
  ctx.translate(canvasW * 0.50, canvasH * 0.44);
  const scale = Math.min(canvasW, canvasH) / 38.0;
  ctx.scale(scale, scale);

  // 1. Główna płyta nośna plecaka (Backplate)
  const plateW = 15;
  const plateH = 21;
  const plateX = -plateW / 2;
  const plateY = -12;

  const plateGrad = ctx.createLinearGradient(plateX, 0, plateX + plateW, 0);
  plateGrad.addColorStop(0.0, '#0f172a');
  plateGrad.addColorStop(0.5, '#334155');
  plateGrad.addColorStop(1.0, '#0f172a');
  ctx.fillStyle = plateGrad;
  ctx.strokeStyle = '#020617';
  ctx.lineWidth = 0.9;
  ctx.beginPath();
  if (ctx.roundRect) ctx.roundRect(plateX, plateY, plateW, plateH, 2.5);
  else ctx.rect(plateX, plateY, plateW, plateH);
  ctx.fill();
  ctx.stroke();

  // 2. Dwa cylindryczne zbiorniki paliwa (lewy i prawy)
  const tankW = 5.2;
  const tankH = 19;
  const tanks = [-6.2, 1.0];

  tanks.forEach((tx) => {
    const tankGrad = ctx.createLinearGradient(tx, 0, tx + tankW, 0);
    tankGrad.addColorStop(0.0, '#0f172a');
    tankGrad.addColorStop(0.35, '#475569');
    tankGrad.addColorStop(0.75, '#64748b');
    tankGrad.addColorStop(1.0, '#1e293b');
    ctx.fillStyle = tankGrad;
    ctx.fillRect(tx, plateY + 1, tankW, tankH);
    ctx.strokeStyle = '#090d16';
    ctx.lineWidth = 0.7;
    ctx.strokeRect(tx, plateY + 1, tankW, tankH);

    // Górny zawór ciśnieniowy
    ctx.fillStyle = '#94a3b8';
    ctx.fillRect(tx + 1.1, plateY - 1.8, tankW - 2.2, 2.2);
    ctx.strokeStyle = '#334155';
    ctx.lineWidth = 0.5;
    ctx.strokeRect(tx + 1.1, plateY - 1.8, tankW - 2.2, 2.2);

    // Obejmy mocujące (ribs)
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(tx, plateY + 6.5, tankW, 1.5);
    ctx.fillRect(tx, plateY + 13.5, tankW, 1.5);

    // Dolna dysza wylotowa (nozzle)
    const nzX = tx + 0.4;
    const nzY = plateY + tankH + 1;
    const nzW = tankW - 0.8;
    const nzH = 4.0;

    ctx.fillStyle = '#1e293b';
    ctx.beginPath();
    ctx.moveTo(nzX + 0.6, nzY);
    ctx.lineTo(nzX + nzW - 0.6, nzY);
    ctx.lineTo(nzX + nzW + 0.9, nzY + nzH);
    ctx.lineTo(nzX - 0.9, nzY + nzH);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = '#020617';
    ctx.lineWidth = 0.8;
    ctx.stroke();

    // Pierścień żaroodporny dyszy
    ctx.strokeStyle = '#d97706';
    ctx.lineWidth = 0.8;
    ctx.beginPath();
    ctx.moveTo(nzX - 0.9, nzY + nzH);
    ctx.lineTo(nzX + nzW + 0.9, nzY + nzH);
    ctx.stroke();

    // Płomień i naddźwiękowe diamenty uderzeniowe Macha z dyszy
    drawJetpackThrustPlume(
      ctx,
      nzX + nzW * 0.5,
      nzY + nzH - 1.2,
      nzW,
      Math.PI / 2,
      1.0,
      flamePal,
      { length: 13.5, preservePalette: true }
    );
  });

  // 3. Centralny wskaźnik LED paliwa (4 segmenty w wybranym kolorze napędu)
  const panelW = 3.6;
  const panelH = 15;
  const panelX = -panelW / 2;
  const panelY = plateY + 3.0;

  ctx.fillStyle = '#050811';
  ctx.fillRect(panelX, panelY, panelW, panelH);
  ctx.strokeStyle = '#334155';
  ctx.lineWidth = 0.6;
  ctx.strokeRect(panelX, panelY, panelW, panelH);

  const segW = 2.4;
  const segH = 2.4;
  const segX = -segW / 2;
  const segOffsets = [10.8, 7.6, 4.4, 1.2];

  for (let i = 0; i < 4; i++) {
    const sY = panelY + segOffsets[i];
    ctx.save();
    ctx.fillStyle = flamePal.base;
    ctx.fillRect(segX, sY, segW, segH);

    // Jasny rdzeń diody LED
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(segX + 0.4, sY + 0.4, segW - 0.8, segH - 0.8);
    ctx.restore();
  }

  ctx.restore();
}

/**
 * Renderuje podgląd Butów Odrzutowych (Rocket Boots) Strikera w kafelku kreatora (68x68).
 */
export function drawRocketBootsPreview(
  ctx,
  canvasW,
  canvasH,
  styleId = 'classic',
  flameColor = '#00e5ff',
  visuals = {}
) {
  if (!ctx) return;
  ctx.clearRect(0, 0, canvasW, canvasH);

  const flamePal = getJetpackFlamePalette(flameColor || visuals.jetpackColor || '#00e5ff');

  ctx.save();
  ctx.translate(canvasW * 0.44, canvasH * 0.42);
  const scale = Math.min(canvasW, canvasH) / 40.0;
  ctx.scale(scale, scale);

  // 1. Zarys bojowego buta i cholewki
  ctx.fillStyle = '#18181b';
  ctx.strokeStyle = '#09090b';
  ctx.lineWidth = 0.9;

  // Cholewka
  ctx.beginPath();
  ctx.rect(-3.5, -12, 8, 12);
  ctx.fill();
  ctx.stroke();

  // Stopa i podeszwa
  ctx.beginPath();
  ctx.moveTo(-3.5, 0);
  ctx.lineTo(8.5, 0);
  ctx.lineTo(9.5, 3.2);
  ctx.lineTo(-4.0, 3.2);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Gruby bieżnik podeszwy
  ctx.fillStyle = '#09090b';
  ctx.fillRect(-4.0, 2.2, 13.5, 1.2);

  // 2. Tytanowa nakładka egzoszkieletu Rocket Boots na łydce i pięcie
  const greaveGrad = ctx.createLinearGradient(-8, 0, -2, 0);
  greaveGrad.addColorStop(0.0, '#0f172a');
  greaveGrad.addColorStop(0.4, '#334155');
  greaveGrad.addColorStop(1.0, '#1e293b');
  ctx.fillStyle = greaveGrad;
  ctx.strokeStyle = '#020617';
  ctx.lineWidth = 0.8;
  ctx.beginPath();
  if (ctx.roundRect) ctx.roundRect(-8.5, -11, 5.2, 13.5, 1.5);
  else ctx.rect(-8.5, -11, 5.2, 13.5);
  ctx.fill();
  ctx.stroke();

  // Metalowe obejmy i hydrauliczny siłownik
  ctx.fillStyle = '#64748b';
  ctx.fillRect(-8.0, -9.5, 4.2, 1.4);
  ctx.fillRect(-8.0, -1.5, 4.2, 1.4);
  ctx.fillStyle = '#94a3b8';
  ctx.fillRect(-6.8, -7.5, 1.8, 5.5);

  // Wskaźnik LED mocy na szynie buta
  ctx.save();
  ctx.fillStyle = flamePal.base;
  ctx.fillRect(-5.2, -8.2, 1.4, 2.0);
  ctx.fillRect(-5.2, -5.5, 1.4, 2.0);
  ctx.fillRect(-5.2, -2.8, 1.4, 2.0);
  ctx.restore();

  // 3. Dysza dopalacza wylotowego na pięcie
  const nzX = -8.2;
  const nzY = 0.8;
  const nzW = 4.2;
  const nzH = 3.2;

  ctx.fillStyle = '#1e293b';
  ctx.beginPath();
  ctx.moveTo(nzX, nzY);
  ctx.lineTo(nzX + nzW, nzY);
  ctx.lineTo(nzX + nzW + 0.6, nzY + nzH);
  ctx.lineTo(nzX - 0.6, nzY + nzH);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = '#020617';
  ctx.lineWidth = 0.7;
  ctx.stroke();

  // Pierścień żaroodporny
  ctx.strokeStyle = '#d97706';
  ctx.lineWidth = 0.7;
  ctx.beginPath();
  ctx.moveTo(nzX - 0.6, nzY + nzH);
  ctx.lineTo(nzX + nzW + 0.6, nzY + nzH);
  ctx.stroke();

  // 4. Strumień ognia rakietowego z dyszy buta (wielowarstwowy naddźwiękowy płomień)
  drawJetpackThrustPlume(
    ctx,
    nzX + nzW * 0.5,
    nzY + nzH - 1.0,
    nzW,
    Math.PI * 0.5 + 0.12,
    1.0,
    flamePal,
    { length: 12.0, preservePalette: true }
  );

  ctx.restore();
}

/**
 * Renderuje podgląd Tłoków Kinetycznych / Siłowników Łydek Enforcera (68x68).
 * Ciężki but bojowy z zamontowanym siłownikiem pneumatycznym, sprężyną i zaworem parowym.
 */
export function drawStompModulePreview(
  ctx,
  canvasW,
  canvasH,
  styleId = 'classic',
  flameColor = '#ef4444',
  visuals = {}
) {
  if (!ctx) return;
  ctx.clearRect(0, 0, canvasW, canvasH);

  const flamePal = getJetpackFlamePalette(flameColor || visuals.jetpackColor || '#ef4444');

  ctx.save();
  ctx.translate(canvasW * 0.44, canvasH * 0.58);
  const scale = Math.min(canvasW, canvasH) / 48.0;
  ctx.scale(scale, scale);

  // 1. Cień pod butem
  ctx.save();
  ctx.fillStyle = 'rgba(0, 0, 0, 0.45)';
  ctx.beginPath();
  ctx.ellipse(3.0, 15.5, 12.0, 3.2, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  // 2. Cholewka i podeszwa ciężkiego buta bojowego
  // Gruba gumowa podeszwa z bieżnikiem
  ctx.fillStyle = '#09090b';
  ctx.beginPath();
  if (ctx.roundRect) ctx.roundRect(-8.0, 11.0, 22.0, 4.5, 1.2);
  else ctx.rect(-8.0, 11.0, 22.0, 4.5);
  ctx.fill();

  // Bieżnik
  ctx.fillStyle = '#18181b';
  for (let tx = -7.0; tx <= 11.0; tx += 4.5) {
    ctx.fillRect(tx, 13.0, 2.4, 2.5);
  }

  // Korpus buta (skóra bojowa)
  ctx.fillStyle = '#1c1917';
  ctx.strokeStyle = '#09090b';
  ctx.lineWidth = 1.1;
  ctx.beginPath();
  ctx.moveTo(-7.0, 11.0);
  ctx.lineTo(-7.0, 0.0);
  ctx.lineTo(-2.0, -2.0);
  ctx.lineTo(2.0, -2.0);
  ctx.lineTo(3.5, 5.0);
  ctx.lineTo(13.0, 8.5);
  ctx.lineTo(13.5, 11.0);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Ochraniacz noska buta
  ctx.fillStyle = '#292524';
  ctx.beginPath();
  ctx.moveTo(4.0, 7.5);
  ctx.lineTo(12.5, 8.8);
  ctx.lineTo(13.5, 11.0);
  ctx.lineTo(5.0, 11.0);
  ctx.closePath();
  ctx.fill();

  // 3. WSPORNIK PNEUMATYCZNY (Kinetic Piston Brace) na ścięgnie achillesa / łydce
  // Karbonowy pałąk montażowy
  ctx.fillStyle = '#27272a';
  ctx.strokeStyle = '#09090b';
  ctx.lineWidth = 1.0;
  ctx.beginPath();
  if (ctx.roundRect) ctx.roundRect(-10.5, -12.0, 5.0, 22.0, 1.5);
  else ctx.rect(-10.5, -12.0, 5.0, 22.0);
  ctx.fill();
  ctx.stroke();

  // Główny cylinder hydrauliczny / pneumatyczny
  const cylGrad = ctx.createLinearGradient(-10.0, 0, -5.5, 0);
  cylGrad.addColorStop(0.0, '#3f3f46');
  cylGrad.addColorStop(0.45, '#71717a');
  cylGrad.addColorStop(1.0, '#27272a');
  ctx.fillStyle = cylGrad;
  ctx.beginPath();
  if (ctx.roundRect) ctx.roundRect(-9.8, -10.0, 3.8, 11.5, 1.0);
  else ctx.rect(-9.8, -10.0, 3.8, 11.5);
  ctx.fill();
  ctx.stroke();

  // Akcent statusu ciśnienia (neonowy pierścień w wybranym kolorze klasy)
  ctx.save();
  ctx.fillStyle = flamePal.light;
  ctx.fillRect(-9.8, -5.5, 3.8, 1.8);
  ctx.restore();

  // Tłoczysko (lśniący chromowany tłok)
  const rodGrad = ctx.createLinearGradient(-9.2, 0, -6.5, 0);
  rodGrad.addColorStop(0.0, '#d4d4d8');
  rodGrad.addColorStop(0.5, '#ffffff');
  rodGrad.addColorStop(1.0, '#a1a1aa');
  ctx.fillStyle = rodGrad;
  ctx.fillRect(-9.0, 1.5, 2.2, 7.5);

  // Sprężyna śrubowa (ciężka stal o wysokiej kompresji)
  ctx.strokeStyle = '#e4e4e7';
  ctx.lineWidth = 1.3;
  ctx.beginPath();
  for (let sy = -2.5; sy <= 7.0; sy += 2.3) {
    ctx.moveTo(-10.2, sy);
    ctx.lineTo(-6.0, sy + 1.2);
  }
  ctx.stroke();

  // Dolny punkt mocowania tłoka na pięcie
  ctx.fillStyle = '#18181b';
  ctx.beginPath();
  ctx.arc(-7.8, 9.5, 2.0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#a1a1aa';
  ctx.beginPath();
  ctx.arc(-7.8, 9.5, 0.9, 0, Math.PI * 2);
  ctx.fill();

  // 4. Mosiężny zawór bezpieczeństwa na górze cylindra
  ctx.fillStyle = '#d97706';
  ctx.fillRect(-11.8, -11.5, 2.4, 2.8);
  ctx.fillStyle = '#fbbf24';
  ctx.fillRect(-12.8, -11.0, 1.4, 1.8);

  // 5. Wydobywająca się z zaworu delikatna para pod wysokim ciśnieniem
  ctx.save();
  ctx.fillStyle = 'rgba(255, 255, 255, 0.75)';
  ctx.beginPath();
  ctx.arc(-14.2, -10.0, 1.8, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = 'rgba(255, 255, 255, 0.45)';
  ctx.beginPath();
  ctx.arc(-17.0, -11.5, 2.8, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = 'rgba(255, 255, 255, 0.22)';
  ctx.beginPath();
  ctx.arc(-20.5, -13.5, 4.0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  ctx.restore();
}

/**
 * Zunifikowany punkt wejścia renderera podglądu wyposażenia osobistego / narzędzia mobilności
 */
export function drawPersonalGearPreview(
  ctx,
  canvasW,
  canvasH,
  classId = 'STRIKER',
  styleId = 'classic',
  flameColor = '#00e5ff',
  visuals = {}
) {
  if (visuals && visuals.hasRocketBoots === true) {
    return drawRocketBootsPreview(ctx, canvasW, canvasH, styleId, flameColor, visuals);
  }
  if (visuals && visuals.hasKineticPistons === true) {
    return drawStompModulePreview(ctx, canvasW, canvasH, styleId, flameColor, visuals);
  }
  return drawJetpackPreview(ctx, canvasW, canvasH, styleId, flameColor, visuals);
}

