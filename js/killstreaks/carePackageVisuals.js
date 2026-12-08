// =========================================================================
// JS/KILLSTREAKS/CAREPACKAGEVISUALS.JS - DETALICZNE SKRZYNIE I SPADOCHRON 3D
// Pre-baked offscreen sprite'y skrzyń (96x84 px) dla SUPPLY i SENTRY_GUN,
// 6-panelowy spadochron 3D z faza otwarcia, opoznieniem wahadla i animacja
// odczepienia/zapadania po ladowaniu + tuman kurzu.
// ZERO clip/pattern/gradient/shadowBlur/filter/gCO na #game, saveDelta === 0, czysty DAG.
// =========================================================================

const CRATE_SPRITE_W = 96;
const CRATE_SPRITE_H = 84;
const MAX_COLLAPSED_CHUTES = 8;
const MAX_LANDING_DUST_PUFFS = 32;

const _crateSpriteCache = {
  SUPPLY: null,
  SENTRY_GUN: null
};

const _crateSpriteBakeCount = {
  SUPPLY: 0,
  SENTRY_GUN: 0
};

export const carePackageVisualFx = {
  collapsedChutes: [],
  landingDust: []
};

function clamp(val, minVal, maxVal) {
  return val < minVal ? minVal : (val > maxVal ? maxVal : val);
}

export function normalizeCarePackageVisualType(packageType) {
  return (packageType === 'SENTRY_GUN') ? 'SENTRY_GUN' : 'SUPPLY';
}

export function getCarePackageVisualCacheStatus() {
  return {
    supplyReady: !!_crateSpriteCache.SUPPLY,
    sentryReady: !!_crateSpriteCache.SENTRY_GUN,
    supplyBakeCount: _crateSpriteBakeCount.SUPPLY,
    sentryBakeCount: _crateSpriteBakeCount.SENTRY_GUN,
    spriteWidth: CRATE_SPRITE_W,
    spriteHeight: CRATE_SPRITE_H
  };
}

function bakeMilitaryCrateSprite(typeKey) {
  if (typeof document === 'undefined') return null;
  const off = document.createElement('canvas');
  off.width = CRATE_SPRITE_W;
  off.height = CRATE_SPRITE_H;
  const octx = off.getContext('2d');
  if (!octx) return null;

  const isSentry = (typeKey === 'SENTRY_GUN');
  const bx = 8;
  const by = 14;
  const bw = 80;
  const bh = 62;

  const bodyFill = isSentry ? '#1f2b36' : '#2c3531';
  const lidTopFill = isSentry ? '#334859' : '#47574f';
  const lidSpecFill = isSentry ? '#547791' : '#657a6f';
  const bottomShade = isSentry ? '#111922' : '#19201d';
  const grooveDark = isSentry ? '#141e27' : '#1e2622';
  const grooveLight = isSentry ? '#2c3d4c' : '#3c4a43';
  const bumperFill = isSentry ? '#334155' : '#475569';
  const bumperHi = isSentry ? '#64748b' : '#7a8a99';
  const accentMain = isSentry ? '#14b8a6' : '#eab308';
  const accentHi = isSentry ? '#38bdf8' : '#fde047';
  const outlineCol = '#0f141a';

  // 1. Bazowy korpus skrzyni + skos gornej pokrywy od slonca + cien spodu
  octx.fillStyle = bodyFill;
  octx.fillRect(bx, by, bw, bh);

  octx.fillStyle = lidTopFill;
  octx.fillRect(bx + 2, by + 2, bw - 4, 13);

  octx.fillStyle = lidSpecFill;
  octx.fillRect(bx + 4, by + 3, bw - 8, 3);

  octx.fillStyle = bottomShade;
  octx.fillRect(bx + 2, by + bh - 11, bw - 4, 9);

  // 2. Poziome przetloczenia pancerza
  const ribYs = [by + 20, by + 33, by + 46];
  for (let i = 0; i < ribYs.length; i++) {
    const ry = ribYs[i];
    octx.fillStyle = grooveDark;
    octx.fillRect(bx + 7, ry, bw - 14, 3);
    octx.fillStyle = grooveLight;
    octx.fillRect(bx + 7, ry + 3, bw - 14, 2);
  }

  // 3. Dolna listwa ostrzegawcza (zolto-czarne pasy dla SUPPLY, turkusowe dla SENTRY)
  const stripeY = by + bh - 15;
  const stripeH = 8;
  octx.fillStyle = accentMain;
  octx.fillRect(bx + 6, stripeY, bw - 12, stripeH);

  octx.fillStyle = '#111827';
  for (let sx = bx + 8; sx < bx + bw - 10; sx += 10) {
    octx.beginPath();
    octx.moveTo(sx, stripeY + stripeH);
    octx.lineTo(sx + 5, stripeY);
    octx.lineTo(sx + 9, stripeY);
    octx.lineTo(sx + 4, stripeY + stripeH);
    octx.closePath();
    octx.fill();
  }

  // 4. Krzyzowe pasy mocujace (SUPPLY) lub pionowe klamry techniczne (SENTRY)
  if (isSentry) {
    octx.fillStyle = '#0e1720';
    octx.fillRect(bx + 15, by + 2, 7, bh - 4);
    octx.fillRect(bx + bw - 22, by + 2, 7, bh - 4);

    octx.fillStyle = accentHi;
    octx.fillRect(bx + 17, by + 6, 3, 10);
    octx.fillRect(bx + bw - 20, by + 6, 3, 10);

    // Metalowe klamry boczne
    octx.fillStyle = '#94a3b8';
    octx.fillRect(bx + 14, by + 26, 9, 8);
    octx.fillRect(bx + bw - 23, by + 26, 9, 8);
    octx.fillStyle = '#e2e8f0';
    octx.fillRect(bx + 16, by + 28, 5, 3);
    octx.fillRect(bx + bw - 21, by + 28, 5, 3);
  } else {
    octx.strokeStyle = '#1a201d';
    octx.lineWidth = 6;
    octx.beginPath();
    octx.moveTo(bx + 12, by + 13);
    octx.lineTo(bx + bw - 12, by + bh - 15);
    octx.moveTo(bx + bw - 12, by + 13);
    octx.lineTo(bx + 12, by + bh - 15);
    octx.stroke();

    octx.strokeStyle = '#3b4540';
    octx.lineWidth = 2;
    octx.beginPath();
    octx.moveTo(bx + 12, by + 13);
    octx.lineTo(bx + bw - 12, by + bh - 15);
    octx.moveTo(bx + bw - 12, by + 13);
    octx.lineTo(bx + 12, by + bh - 15);
    octx.stroke();

    // Centralna metalowa klamra
    const cx = bx + bw * 0.5;
    const cy = by + 31;
    octx.fillStyle = '#1e293b';
    octx.fillRect(cx - 11, cy - 9, 22, 18);
    octx.fillStyle = '#94a3b8';
    octx.fillRect(cx - 9, cy - 7, 18, 14);
    octx.fillStyle = '#26302c';
    octx.fillRect(cx - 6, cy - 4, 12, 8);
  }

  // 5. Czytelny piktogram na froncie skrzyni
  const midX = bx + bw * 0.5;
  const midY = by + 31;
  if (isSentry) {
    // Piktogram sylwetki wiezyczki / celownika na ciemnym tle panelu
    octx.fillStyle = '#131d26';
    octx.fillRect(midX - 15, midY - 12, 30, 24);
    octx.strokeStyle = accentMain;
    octx.lineWidth = 1.5;
    octx.strokeRect(midX - 15, midY - 12, 30, 24);

    // Statyw + lufa + celownik
    octx.strokeStyle = '#e0f2fe';
    octx.lineWidth = 2.0;
    octx.beginPath();
    octx.moveTo(midX - 8, midY + 8);
    octx.lineTo(midX, midY + 1);
    octx.lineTo(midX + 8, midY + 8);
    octx.stroke();

    octx.fillStyle = '#38bdf8';
    octx.fillRect(midX - 6, midY - 6, 9, 7);
    octx.fillStyle = '#e0f2fe';
    octx.fillRect(midX + 3, midY - 4, 8, 3);
  } else {
    // Szablon wojskowej gwiazdy / zaopatrzenia
    octx.fillStyle = '#f8fafc';
    octx.beginPath();
    for (let p = 0; p < 10; p++) {
      const ang = -Math.PI * 0.5 + p * (Math.PI / 5);
      const rad = (p % 2 === 0) ? 7.5 : 3.2;
      const px = midX + Math.cos(ang) * rad;
      const py = midY + Math.sin(ang) * rad;
      if (p === 0) octx.moveTo(px, py);
      else octx.lineTo(px, py);
    }
    octx.closePath();
    octx.fill();
  }

  // 6. Stalowe narozniki / bumpery z nitami
  const corners = [
    [bx - 1, by - 1],
    [bx + bw - 11, by - 1],
    [bx - 1, by + bh - 11],
    [bx + bw - 11, by + bh - 11]
  ];
  for (let i = 0; i < corners.length; i++) {
    const cx = corners[i][0];
    const cy = corners[i][1];
    octx.fillStyle = bumperFill;
    octx.fillRect(cx, cy, 12, 12);
    octx.fillStyle = bumperHi;
    octx.fillRect(cx + 1, cy + 1, 10, 3);
    octx.strokeStyle = outlineCol;
    octx.lineWidth = 1.5;
    octx.strokeRect(cx, cy, 12, 12);

    // Nit stalowy
    octx.fillStyle = '#e2e8f0';
    octx.fillRect(cx + 5, cy + 5, 2, 2);
  }

  // 7. Gorne ucha mocujace i mocny kontur zewnetrzny odcinajacy skrzynie od nieba ARENA_1
  octx.fillStyle = '#475569';
  octx.fillRect(bx + 12, by - 5, 10, 5);
  octx.fillRect(bx + bw - 22, by - 5, 10, 5);
  octx.strokeStyle = outlineCol;
  octx.lineWidth = 1.6;
  octx.strokeRect(bx + 12, by - 5, 10, 5);
  octx.strokeRect(bx + bw - 22, by - 5, 10, 5);

  // Gniazdo gornego beacona LED
  octx.fillStyle = '#1e293b';
  octx.fillRect(midX - 5, by - 4, 10, 5);
  octx.strokeRect(midX - 5, by - 4, 10, 5);

  octx.strokeStyle = outlineCol;
  octx.lineWidth = 2.6;
  octx.strokeRect(bx, by, bw, bh);

  return off;
}

/**
 * Zwraca pre-baked sprite skrzyni (96x84 px) — wypiekany wylacznie raz (lazy cache).
 */
export function getCarePackageCrateSprite(packageType = 'SUPPLY') {
  const key = normalizeCarePackageVisualType(packageType);
  if (_crateSpriteCache[key]) return _crateSpriteCache[key];
  const baked = bakeMilitaryCrateSprite(key);
  if (baked) {
    _crateSpriteCache[key] = baked;
    _crateSpriteBakeCount[key] += 1;
  }
  return _crateSpriteCache[key];
}

export function prepareCarePackageVisualSprites() {
  getCarePackageCrateSprite('SUPPLY');
  getCarePackageCrateSprite('SENTRY_GUN');
}

/**
 * Rysuje detaliczna skrzynie (z pre-baked sprite'a 96x84) + zywy beacon LED.
 * 100% mobile GPU safe: ZERO clip/pattern/gradient/shadowBlur/filter/gCO, save === restore.
 */
export function drawCarePackageCrate(ctx, cx, cy, w = 38, h = 28, packageType = 'SUPPLY', options = {}) {
  if (!ctx) return;
  const key = normalizeCarePackageVisualType(packageType);
  const isSentry = (key === 'SENTRY_GUN');
  const scale = (typeof options.scale === 'number') ? options.scale : 1.0;
  const alpha = (typeof options.alpha === 'number') ? clamp(options.alpha, 0, 1) : 1.0;
  const angle = (typeof options.angle === 'number') ? options.angle : 0;
  const bounceScaleY = (typeof options.bounceScaleY === 'number') ? options.bounceScaleY : 1.0;
  const bounceOffsetY = (typeof options.bounceOffsetY === 'number') ? options.bounceOffsetY : 0;
  const time = (typeof options.time === 'number') ? options.time : (performance.now() * 0.001);
  const isGrounded = !!options.isGrounded;

  const sprite = getCarePackageCrateSprite(key);
  const drawW = w * 1.14;
  const drawH = h * 1.24;
  const sx = scale * (1 + (1 - bounceScaleY) * 0.55);
  const sy = scale * bounceScaleY;

  ctx.save();
  try {
    ctx.globalAlpha = alpha;
    ctx.translate(cx, cy + bounceOffsetY);
    if (angle !== 0) ctx.rotate(angle);
    ctx.scale(sx, sy);

    if (sprite) {
      ctx.drawImage(sprite, -drawW * 0.5, -drawH * 0.54, drawW, drawH);
    } else {
      ctx.fillStyle = isSentry ? '#1f2b36' : '#2c3531';
      ctx.fillRect(-w * 0.5, -h * 0.5, w, h);
      ctx.strokeStyle = '#0f141a';
      ctx.lineWidth = 1.6;
      ctx.strokeRect(-w * 0.5, -h * 0.5, w, h);
    }

    // Zywy, migajacy beacon LED na gornej krawedzi skrzyni (2 zwykle kola z alfa, ZERO shadowBlur)
    const rate = isGrounded ? 5.2 : 11.5;
    const pulse = 0.5 + 0.5 * Math.sin(time * rate);
    const ledY = -h * 0.5 - 3.0;
    const haloCol = isSentry ? '#38bdf8' : (pulse > 0.55 ? '#22c55e' : '#facc15');
    const coreCol = isSentry ? '#ffffff' : (pulse > 0.55 ? '#bbf7d0' : '#fef08a');

    ctx.globalAlpha = clamp(alpha * (0.18 + pulse * 0.34), 0, 1);
    ctx.fillStyle = haloCol;
    ctx.beginPath();
    ctx.arc(0, ledY, 6.2 + pulse * 2.2, 0, Math.PI * 2);
    ctx.fill();

    ctx.globalAlpha = clamp(alpha * (0.62 + pulse * 0.38), 0, 1);
    ctx.fillStyle = coreCol;
    ctx.beginPath();
    ctx.arc(0, ledY, 2.3, 0, Math.PI * 2);
    ctx.fill();
  } finally {
    ctx.restore();
  }
}

/**
 * Rysuje 6-panelowy spadochron wojskowy 3D z ciemniejszym wnetrzem czaszy,
 * falowana krawedzia, 6 linkami, szekla (riser) i 4 pasami mocujacymi.
 * Obsluguje faze otwierania (deployProgress 0..1) oraz zapadanie po ladowaniu (collapseProgress 0..1).
 * 100% mobile GPU safe: ZERO clip/pattern/gradient/shadowBlur/filter/gCO, save === restore.
 */
export function drawCargoParachute(ctx, attachX, attachY, options = {}) {
  if (!ctx) return;
  const key = normalizeCarePackageVisualType(options.packageType);
  const isSentry = (key === 'SENTRY_GUN');
  const scale = (typeof options.scale === 'number') ? options.scale : 1.0;
  const alpha = (typeof options.alpha === 'number') ? clamp(options.alpha, 0, 1) : 1.0;
  if (alpha <= 0.02 || scale <= 0.05) return;

  const deploy = (typeof options.deployProgress === 'number') ? clamp(options.deployProgress, 0, 1) : 1.0;
  const collapse = (typeof options.collapseProgress === 'number') ? clamp(options.collapseProgress, 0, 1) : 0.0;
  const swayAngle = (typeof options.swayAngle === 'number') ? options.swayAngle : 0;
  const time = (typeof options.time === 'number') ? options.time : (performance.now() * 0.001);
  const crateW = (typeof options.crateW === 'number') ? options.crateW : 38;

  // Dynamiczne otwarcie: 28% szerokosci / 125% wysokosci -> overshoot ~1.08 -> 1.00
  let widthFactor = 1.0;
  let heightFactor = 1.0;
  if (deploy < 1.0) {
    const smooth = deploy * deploy * (3 - 2 * deploy);
    const overshoot = Math.sin(deploy * Math.PI) * 0.14 * deploy;
    widthFactor = 0.28 + 0.72 * smooth + overshoot;
    heightFactor = 1.25 - 0.25 * smooth - overshoot * 0.35;
  }

  // Delikatne oddychanie czaszy (+-3%) oraz splaszczanie przy zapadaniu na ziemi
  const breath = 1.0 + Math.sin(time * 4.2) * 0.03 * (1 - collapse);
  const collapseW = 1.0 + collapse * 0.16;
  const collapseH = Math.max(0.22, 1.0 - collapse * 0.78);

  const canopyW = 84 * scale * widthFactor * breath * collapseW;
  const canopyH = 38 * scale * heightFactor * collapseH;
  const halfW = canopyW * 0.5;
  const riserY = -16 * scale * (1 - collapse * 0.7);
  const hemY = (-52 * scale * (0.72 + 0.28 * deploy)) * (1 - collapse * 0.82);
  const crownY = hemY - canopyH;

  const interiorCol = isSentry ? '#1a2e38' : '#2b332d';
  const panelColors = isSentry
    ? ['#e4eff5', '#dbe7ee', '#0ea5a4', '#c5d7e2', '#14b8a6', '#9fb6c4']
    : ['#dcd2b8', '#cec2a4', '#e07a24', '#b8ab8e', '#a5987c', '#8e8268'];
  const seamCol = 'rgba(15, 20, 26, 0.38)';
  const outlineCol = '#0f141a';

  // 7 wezlow na falowanej dolnej krawedzi czaszy (6 paneli / gores)
  const panelCount = 6;
  const hemNodes = [];
  for (let i = 0; i <= panelCount; i++) {
    const frac = i / panelCount;
    const x = -halfW + frac * canopyW;
    const archLift = Math.sin(frac * Math.PI) * (5.5 * scale * (1 - collapse * 0.65));
    const y = hemY - archLift;
    hemNodes.push({ x, y });
  }

  ctx.save();
  try {
    ctx.globalAlpha = alpha;
    ctx.translate(attachX, attachY);
    if (swayAngle !== 0) ctx.rotate(swayAngle);

    // 1. Uprzaz i linki (wygaszane przy zapadaniu odczepionej czaszy)
    const riggingAlpha = clamp(alpha * (1 - collapse * 1.25), 0, 1);
    if (riggingAlpha > 0.03) {
      // 6 napietych linek z krawedzi czaszy do szekli (riser)
      ctx.globalAlpha = riggingAlpha * 0.78;
      ctx.strokeStyle = '#cbd5e1';
      ctx.lineWidth = Math.max(0.75, 1.05 * scale);
      ctx.beginPath();
      const lineIndices = [0, 1, 2, 4, 5, 6];
      for (let k = 0; k < lineIndices.length; k++) {
        const node = hemNodes[lineIndices[k]];
        ctx.moveTo(node.x, node.y);
        ctx.lineTo(0, riserY);
      }
      ctx.stroke();

      // 4 grube pasy mocujace ze szekli do gornych naroznikow skrzyni
      const strapSpan = crateW * 0.44 * scale;
      const innerSpan = crateW * 0.20 * scale;
      ctx.globalAlpha = riggingAlpha * 0.92;
      ctx.strokeStyle = '#1f2937';
      ctx.lineWidth = Math.max(1.2, 2.0 * scale);
      ctx.beginPath();
      ctx.moveTo(0, riserY); ctx.lineTo(-strapSpan, 0);
      ctx.moveTo(0, riserY); ctx.lineTo(-innerSpan, 0);
      ctx.moveTo(0, riserY); ctx.lineTo(innerSpan, 0);
      ctx.moveTo(0, riserY); ctx.lineTo(strapSpan, 0);
      ctx.stroke();

      // Metalowy wezel / szekla (riser shackle)
      ctx.fillStyle = '#94a3b8';
      ctx.strokeStyle = outlineCol;
      ctx.lineWidth = Math.max(0.8, 1.2 * scale);
      const rW = Math.max(3.2, 5.2 * scale);
      const rH = Math.max(2.6, 4.0 * scale);
      ctx.fillRect(-rW * 0.5, riserY - rH * 0.5, rW, rH);
      ctx.strokeRect(-rW * 0.5, riserY - rH * 0.5, rW, rH);
    }

    // 2. Ciemniejsze wnetrze czaszy od spodu (glebia 3D)
    ctx.globalAlpha = alpha;
    ctx.fillStyle = interiorCol;
    ctx.beginPath();
    ctx.moveTo(hemNodes[0].x, hemNodes[0].y);
    ctx.quadraticCurveTo(0, hemY + 6.5 * scale * (1 - collapse * 0.5), hemNodes[panelCount].x, hemNodes[panelCount].y);
    ctx.quadraticCurveTo(0, hemY - 9.0 * scale * (1 - collapse * 0.6), hemNodes[0].x, hemNodes[0].y);
    ctx.closePath();
    ctx.fill();

    // 3. 6 wydzielonych paneli (gores) z cieniowaniem kierunkowym i falowana krawedzia
    for (let i = 0; i < panelCount; i++) {
      const n0 = hemNodes[i];
      const n1 = hemNodes[i + 1];
      const frac0 = i / panelCount;
      const frac1 = (i + 1) / panelCount;
      const ctrl0X = -halfW * (1 - frac0 * 2) * 0.58;
      const ctrl1X = -halfW * (1 - frac1 * 2) * 0.58;
      const ctrlY = crownY + canopyH * 0.14;
      const scallopMidX = (n0.x + n1.x) * 0.5;
      const scallopMidY = (n0.y + n1.y) * 0.5 - 2.6 * scale * (1 - collapse * 0.5);

      ctx.fillStyle = panelColors[i % panelColors.length];
      ctx.beginPath();
      ctx.moveTo(0, crownY);
      ctx.quadraticCurveTo(ctrl0X, ctrlY, n0.x, n0.y);
      ctx.quadraticCurveTo(scallopMidX, scallopMidY, n1.x, n1.y);
      ctx.quadraticCurveTo(ctrl1X, ctrlY, 0, crownY);
      ctx.closePath();
      ctx.fill();

      ctx.strokeStyle = seamCol;
      ctx.lineWidth = Math.max(0.7, 1.0 * scale);
      ctx.stroke();
    }

    // 4. Wyrazny zewnetrzny kontur czaszy (odcina czasze od jasnego nieba ARENA_1)
    ctx.strokeStyle = outlineCol;
    ctx.lineWidth = Math.max(1.0, 1.6 * scale);
    ctx.beginPath();
    ctx.moveTo(hemNodes[0].x, hemNodes[0].y);
    ctx.quadraticCurveTo(-halfW * 0.68, crownY + canopyH * 0.08, 0, crownY);
    ctx.quadraticCurveTo(halfW * 0.68, crownY + canopyH * 0.08, hemNodes[panelCount].x, hemNodes[panelCount].y);
    for (let i = panelCount - 1; i >= 0; i--) {
      const n1 = hemNodes[i + 1];
      const n0 = hemNodes[i];
      const midX = (n0.x + n1.x) * 0.5;
      const midY = (n0.y + n1.y) * 0.5 - 2.6 * scale * (1 - collapse * 0.5);
      ctx.quadraticCurveTo(midX, midY, n0.x, n0.y);
    }
    ctx.closePath();
    ctx.stroke();

    // 5. Subtelny klab powietrza przy pelnym rozlozeniu czaszy (deploy 0.60..0.98)
    if (deploy >= 0.60 && deploy < 0.98 && collapse <= 0.01) {
      const burstFrac = (deploy - 0.60) / 0.38;
      const burstAlpha = alpha * (1 - burstFrac) * 0.36;
      const spread = halfW * (0.85 + burstFrac * 0.55);
      const puffR = (5 + burstFrac * 7) * scale;
      ctx.globalAlpha = clamp(burstAlpha, 0, 1);
      ctx.fillStyle = '#f1f5f9';
      ctx.beginPath();
      ctx.arc(-spread, hemY + 2 * scale, puffR, 0, Math.PI * 2);
      ctx.arc(spread, hemY + 2 * scale, puffR, 0, Math.PI * 2);
      ctx.fill();
    }
  } finally {
    ctx.restore();
  }
}

export function resetCarePackageVisualFx() {
  carePackageVisualFx.collapsedChutes.length = 0;
  carePackageVisualFx.landingDust.length = 0;
}

/**
 * Tworzy naturalny efekt odczepienia/zapadania spadochronu oraz tuman kurzu/trawy przy przyziemieniu.
 */
export function spawnCarePackageTouchdownFx(x, groundY, packageType = 'SUPPLY', options = {}) {
  const key = normalizeCarePackageVisualType(packageType);
  const windDir = (typeof options.windDir === 'number' && options.windDir !== 0)
    ? Math.sign(options.windDir)
    : ((carePackageVisualFx.collapsedChutes.length % 2 === 0) ? 1 : -1);
  const life = 0.95 + (carePackageVisualFx.collapsedChutes.length % 3) * 0.08;

  carePackageVisualFx.collapsedChutes.push({
    x,
    y: groundY - 26,
    groundY,
    vx: windDir * (22 + (carePackageVisualFx.collapsedChutes.length % 3) * 6),
    vy: 14,
    angle: (typeof options.swayAngle === 'number' ? options.swayAngle : 0),
    vAngle: windDir * 0.42,
    packageType: key,
    age: 0,
    maxLife: life
  });
  while (carePackageVisualFx.collapsedChutes.length > MAX_COLLAPSED_CHUTES) {
    carePackageVisualFx.collapsedChutes.shift();
  }

  // 5 malych klebow kurzu/trawy rozchodzacych sie na boki przy uderzeniu
  const puffCount = 5;
  for (let i = 0; i < puffCount; i++) {
    const dir = (i % 2 === 0) ? -1 : 1;
    const tier = Math.floor(i / 2);
    carePackageVisualFx.landingDust.push({
      x: x + dir * (6 + tier * 7),
      y: groundY - 3,
      vx: dir * (38 + tier * 24),
      vy: -(16 + (i % 3) * 10),
      r: 4.5 + (i % 2) * 2.2,
      age: 0,
      maxLife: 0.44 + (i % 3) * 0.08,
      isGrassTint: (i === 1 || i === 4)
    });
  }
  while (carePackageVisualFx.landingDust.length > MAX_LANDING_DUST_PUFFS) {
    carePackageVisualFx.landingDust.shift();
  }
}

export function updateCarePackageVisualFx(dt = (1 / 60)) {
  const safeDt = (typeof dt === 'number' && dt > 0 && dt < 1) ? dt : (1 / 60);

  const chutes = carePackageVisualFx.collapsedChutes;
  for (let i = chutes.length - 1; i >= 0; i--) {
    const ch = chutes[i];
    ch.age += safeDt;
    if (ch.age >= ch.maxLife) {
      chutes.splice(i, 1);
      continue;
    }
    ch.x += ch.vx * safeDt;
    ch.vx *= 0.96;
    ch.y = Math.min(ch.groundY - 4, ch.y + ch.vy * safeDt);
    ch.vy += 42 * safeDt;
    ch.angle += ch.vAngle * safeDt;
    ch.vAngle *= 0.95;
  }

  const dust = carePackageVisualFx.landingDust;
  for (let i = dust.length - 1; i >= 0; i--) {
    const p = dust[i];
    p.age += safeDt;
    if (p.age >= p.maxLife) {
      dust.splice(i, 1);
      continue;
    }
    p.x += p.vx * safeDt;
    p.y += p.vy * safeDt;
    p.vx *= 0.91;
    p.vy = (p.vy + 24 * safeDt) * 0.92;
    p.r += safeDt * 12.0;
  }
}

export function hasCarePackageVisualFx() {
  return carePackageVisualFx.collapsedChutes.length > 0 || carePackageVisualFx.landingDust.length > 0;
}

export function drawCarePackageVisualFx(ctx, animTime = 0) {
  if (!ctx || !hasCarePackageVisualFx()) return;

  ctx.save();
  try {
    // 1. Tuman kurzu/trawy przy przyziemieniu
    const dust = carePackageVisualFx.landingDust;
    for (let i = 0; i < dust.length; i++) {
      const p = dust[i];
      const frac = clamp(1 - p.age / Math.max(0.05, p.maxLife), 0, 1);
      ctx.globalAlpha = frac * 0.46;
      ctx.fillStyle = p.isGrassTint ? '#94b89c' : '#cbd5e1';
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
      ctx.fill();
    }

    // 2. Odczepione, zapadajace sie i dryfujace spadochrony
    const chutes = carePackageVisualFx.collapsedChutes;
    for (let i = 0; i < chutes.length; i++) {
      const ch = chutes[i];
      const prog = clamp(ch.age / Math.max(0.1, ch.maxLife), 0, 1);
      const fadeAlpha = prog < 0.35 ? 0.92 : clamp(0.92 * (1 - (prog - 0.35) / 0.65), 0, 1);
      drawCargoParachute(ctx, ch.x, ch.y, {
        scale: 1.0,
        alpha: fadeAlpha,
        packageType: ch.packageType,
        deployProgress: 1.0,
        collapseProgress: prog,
        swayAngle: ch.angle,
        time: animTime
      });
    }
  } finally {
    ctx.restore();
  }
}
