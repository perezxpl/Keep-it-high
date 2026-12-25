// =========================================================================
// ARENAS/ARENA3/WEATHEREDASSETS.JS - TEKSTURY 2.5D ARENY 3 (NOCNA DZUNGLA)
// Wielowarstwowe drewno ze slojami i gruboscia 2.5D, ciosane bloki kamienne
// z 3 stanami uszkodzen, kute stalowe okucia/lancuchy/szekle z rdza,
// zwisajacy mech oraz chlodny ksiezycowy rim-light dla czytelnosci w walce.
// ZERO ctx.shadowBlur, ZERO ctx.clip(), ZERO gradientow per frame (wszystko w cache).
// =========================================================================

const _deckCanvasCache = new Map();
const _postCanvasCache = new Map();
const _stoneCanvasCache = new Map();
const _balustradeCanvasCache = new Map();
let _chainStripNormal = null;
let _chainStripDamaged = null;
let _shackleSpriteNormal = null;
let _shackleSpriteDamaged = null;

export function resetWeatheredAssetsCache() {
  _deckCanvasCache.clear();
  _postCanvasCache.clear();
  _stoneCanvasCache.clear();
  _balustradeCanvasCache.clear();
  _chainStripNormal = null;
  _chainStripDamaged = null;
  _shackleSpriteNormal = null;
  _shackleSpriteDamaged = null;
}

function getDamageTier(rawDmg) {
  if (rawDmg <= 0.05) return 0;
  if (rawDmg < 0.55) return 1;
  return 2;
}

/**
 * Rysuje modulowa belke / deske pomostu 2.5D (3 poziomy uszkodzen w cache Offscreen).
 */
export function drawWeatheredTimberDeck(ctx, x, y, w, h, options = {}) {
  if (typeof document !== 'undefined') {
    const dmgTier = getDamageTier(options.damageRatio || 0);
    const seed = options.seed !== undefined ? options.seed : Math.floor(Math.abs(x * 11 + y * 17) % 100);
    const isWet = options.isWet !== undefined ? options.isWet : (y + h >= 1290);
    const plankCount = options.plankCount || (w > 32 ? 2 : 1);
    const hasMetal = options.hasMetal !== false;
    const hasMoss = options.hasMoss !== false;
    const hangingVines = !!options.hangingVines;

    const cacheKey = `${Math.round(w)}_${Math.round(h)}_${seed % 8}_${isWet ? 1 : 0}_${plankCount}_${hasMetal ? 1 : 0}_${hasMoss ? 1 : 0}_${hangingVines ? 1 : 0}_${dmgTier}`;
    let cached = _deckCanvasCache.get(cacheKey);
    if (!cached) {
      cached = document.createElement('canvas');
      const padY = hangingVines ? 24 : 10;
      cached.width = Math.ceil(w) + 8;
      cached.height = Math.ceil(h) + padY;
      const cCtx = cached.getContext('2d');
      if (cCtx) {
        cCtx.save();
        cCtx.translate(3, 3);
        const optWithTier = { ...options, damageRatio: dmgTier === 0 ? 0 : (dmgTier === 1 ? 0.38 : 0.78) };
        renderWeatheredTimberDeckVectors(cCtx, 0, 0, w, h, optWithTier);
        cCtx.restore();
      }
      _deckCanvasCache.set(cacheKey, cached);
    }
    if (cached) {
      ctx.drawImage(cached, x - 3, y - 3);
      return;
    }
  }

  renderWeatheredTimberDeckVectors(ctx, x, y, w, h, options);
}

function renderWeatheredTimberDeckVectors(ctx, x, y, w, h, options = {}) {
  const seed = options.seed !== undefined ? options.seed : Math.floor(Math.abs(x * 11 + y * 17) % 100);
  const isWet = options.isWet !== undefined ? options.isWet : (y + h >= 1290);
  const plankCount = options.plankCount || (w > 32 ? 2 : 1);
  const hasMetal = options.hasMetal !== false;
  const hasMoss = options.hasMoss !== false;
  const mossAmount = options.mossAmount !== undefined ? options.mossAmount : 1.0;
  const hasGouges = options.hasGouges !== false;
  const hasRimLight = options.hasRimLight !== false;
  const damageRatio = options.damageRatio || 0;
  const hangingVines = options.hangingVines || false;

  ctx.save();

  const topFaceH = Math.max(4, Math.min(6, h * 0.28));
  const lipH = Math.max(3, Math.min(5, h * 0.22));

  // 1. Organiczny profil belki 2.5D (gorna plaszczyzna + gruba scianka boczna)
  ctx.beginPath();
  ctx.moveTo(x + 2, y);
  ctx.lineTo(x + w - 2, y);
  ctx.lineTo(x + w, y + 2);
  ctx.lineTo(x + w, y + h - 1);
  ctx.lineTo(x + w - 1, y + h);
  ctx.lineTo(x + 1, y + h);
  ctx.lineTo(x, y + h - 1);
  ctx.lineTo(x, y + 2);
  ctx.closePath();

  // Ciemniejsza baza boku belki (teak nocny)
  ctx.fillStyle = isWet ? '#201309' : '#3a2210';
  ctx.fill();

  // 2. Wyrazna 2.5D gorna plaszczyzna chodzenia (lekko rozjasniona chlodnym swiatlem nocy)
  ctx.fillStyle = isWet ? '#2c1c12' : '#4f331c';
  ctx.fillRect(x + 1, y + 1, w - 2, topFaceH);
  ctx.fillStyle = 'rgba(136, 206, 224, 0.12)';
  ctx.fillRect(x + 2, y + 1, w - 4, topFaceH * 0.72);

  // Gleboki cien pod faza gornej deski (efekt grubosci i nawisu 2.5D)
  ctx.fillStyle = 'rgba(10, 5, 2, 0.62)';
  ctx.fillRect(x + 1, y + topFaceH + 1, w - 2, 2.2);

  // Dolny cien spodu belki (grubosc boczna 2.5D)
  ctx.fillStyle = 'rgba(8, 4, 2, 0.58)';
  ctx.fillRect(x + 1, y + h - lipH, w - 2, lipH);

  // 3. Wytarcie srodka od krokow (chlodna patyna drewna)
  if (w > 20) {
    ctx.fillStyle = 'rgba(176, 198, 204, 0.11)';
    ctx.fillRect(x + w * 0.18, y + 1.5, w * 0.64, topFaceH * 0.8);
  }

  // 4. Podzial na deski i szczeliny dylatacyjne z boczna faza
  if (plankCount > 1) {
    const plankW = w / plankCount;
    for (let p = 1; p < plankCount; p++) {
      const px = x + p * plankW;
      ctx.strokeStyle = '#0c0502';
      ctx.lineWidth = 2.0;
      ctx.beginPath();
      ctx.moveTo(px, y);
      ctx.lineTo(px, y + h);
      ctx.stroke();

      ctx.strokeStyle = 'rgba(148, 208, 222, 0.16)';
      ctx.lineWidth = 0.9;
      ctx.beginPath();
      ctx.moveTo(px + 1.5, y + 1);
      ctx.lineTo(px + 1.5, y + h - 2);
      ctx.stroke();
    }
  }

  // 5. Wielowarstwowe sloje drewna (ciemne + jasne wlokna)
  ctx.strokeStyle = 'rgba(12, 5, 2, 0.72)';
  ctx.lineWidth = 1.25;
  ctx.beginPath();
  const gY1 = y + topFaceH + (h - topFaceH) * 0.30 + ((seed % 3) - 1);
  ctx.moveTo(x + 3, gY1);
  ctx.lineTo(x + w * 0.48, gY1 - 1.2);
  ctx.lineTo(x + w - 4, gY1 + 0.5);

  const gY2 = y + topFaceH + (h - topFaceH) * 0.66 + (((seed + 2) % 3) - 1);
  ctx.moveTo(x + 4, gY2);
  ctx.lineTo(x + w * 0.62, gY2 + 1.0);
  ctx.lineTo(x + w - 3, gY2 - 0.6);
  ctx.stroke();

  ctx.strokeStyle = 'rgba(138, 98, 62, 0.28)';
  ctx.lineWidth = 0.9;
  ctx.beginPath();
  ctx.moveTo(x + 4, gY1 - 1.3);
  ctx.lineTo(x + w - 5, gY1 - 1.3);
  ctx.stroke();

  // Sek w drewnie
  if (seed % 3 === 0 && w > 24) {
    const knotX = x + ((seed * 7) % Math.max(12, Math.floor(w - 16))) + 8;
    const knotY = y + h * 0.56 + ((seed % 3) - 1);
    ctx.fillStyle = '#110602';
    ctx.beginPath();
    ctx.ellipse(knotX, knotY, 3.0, 1.9, 0.12, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = 'rgba(115, 76, 42, 0.45)';
    ctx.lineWidth = 0.9;
    ctx.beginPath();
    ctx.ellipse(knotX, knotY, 5.2, 3.0, 0.12, 0, Math.PI * 2);
    ctx.stroke();
  }

  // 6. Slady rykoszetow i wyszczerbien
  if (hasGouges && seed % 2 === 0) {
    const gougeX = x + ((seed * 13) % Math.max(8, Math.floor(w - 12))) + 6;
    const gougeY = y + topFaceH + 1;
    ctx.fillStyle = '#090301';
    ctx.beginPath();
    ctx.moveTo(gougeX - 3, gougeY);
    ctx.lineTo(gougeX + 3, gougeY - 1);
    ctx.lineTo(gougeX + 1, gougeY + 3.5);
    ctx.closePath();
    ctx.fill();

    ctx.strokeStyle = 'rgba(186, 152, 108, 0.55)';
    ctx.lineWidth = 0.8;
    ctx.stroke();
  }

  // 7. Stalowe okucia, plaskowniki, kute nity i zacieki rdzy
  if (hasMetal) {
    const strapPositions = [];
    if (w >= 30) {
      strapPositions.push(x + 5);
      strapPositions.push(x + w - 8);
    } else {
      strapPositions.push(x + w * 0.5 - 2);
    }

    for (let i = 0; i < strapPositions.length; i++) {
      const sx = strapPositions[i];
      // Obejma stalowa z fazowaniem 2.5D
      ctx.fillStyle = '#1f2c3a';
      ctx.fillRect(sx - 2, y + 1, 5.2, h - 2);
      ctx.fillStyle = '#33485e';
      ctx.fillRect(sx - 2, y + 1, 5.2, Math.min(4, topFaceH));
      ctx.strokeStyle = '#0b121c';
      ctx.lineWidth = 1.0;
      ctx.strokeRect(sx - 2, y + 1, 5.2, h - 2);

      // Ksiezycowe blyski nitow
      ctx.fillStyle = '#9ec5d8';
      ctx.fillRect(sx - 0.5, y + 3.0, 2.2, 2.2);
      if (h > 14) {
        ctx.fillRect(sx - 0.5, y + h - 6.0, 2.2, 2.2);
      }
      ctx.fillStyle = '#091018';
      ctx.fillRect(sx + 0.5, y + 4.2, 1.4, 1.4);

      // Zacieki rdzy wnikajace w drewno
      ctx.fillStyle = 'rgba(154, 62, 16, 0.56)';
      ctx.fillRect(sx - 0.5, y + 6.0, 2.0, 4.5);
      if (h > 14) {
        ctx.fillRect(sx - 0.5, y + h - 3.5, 2.0, 3.0);
      }
    }
  }

  // 8. Organiczny mech dzungli z kępkami zwisajacymi z krawedzi
  if (hasMoss && mossAmount > 0) {
    ctx.fillStyle = '#16351a';
    ctx.fillRect(x + 2, y + 0.5, w - 4, 2.6);
    ctx.fillStyle = '#2e6835';
    for (let mx = x + 4; mx < x + w - 5; mx += 9) {
      const mh = 2.0 + ((Math.round(mx) + seed) % 3);
      ctx.fillRect(mx, y + 0.5, 4.5, mh);
    }
    // Drobne kepki mchu na spodzie krawedzi
    ctx.fillStyle = '#1d4522';
    for (let mx = x + 6; mx < x + w - 6; mx += 14) {
      if ((Math.round(mx) + seed) % 2 === 0) {
        ctx.beginPath();
        ctx.arc(mx, y + h + 0.5, 2.4, 0, Math.PI);
        ctx.fill();
      }
    }
  }

  // 9. Wyrazne stany uszkodzen (glebokie pekniecia + jasne odsloniete drzazgi + osmolenie)
  if (damageRatio > 0.1) {
    const splitX = x + w * (0.34 + (seed % 26) * 0.01);
    // Osmolenie wokol pekniecia
    ctx.fillStyle = `rgba(6, 3, 2, ${(0.28 + damageRatio * 0.34).toFixed(2)})`;
    ctx.beginPath();
    ctx.ellipse(splitX, y + h * 0.5, 7 + damageRatio * 5, h * 0.45, 0, 0, Math.PI * 2);
    ctx.fill();

    // Jasna swieza krawedz odslonietego drewna
    ctx.strokeStyle = 'rgba(184, 146, 94, 0.72)';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(splitX + 1.4, y + 1);
    ctx.lineTo(splitX + (seed % 2 === 0 ? 4.4 : -1.6), y + h * 0.5);
    ctx.lineTo(splitX + (seed % 2 === 0 ? -0.6 : 5.4), y + h - 1);
    ctx.stroke();

    // Gleboka szczelina pekniecia
    ctx.strokeStyle = '#060201';
    ctx.lineWidth = 2.0 + damageRatio * 1.4;
    ctx.beginPath();
    ctx.moveTo(splitX, y);
    ctx.lineTo(splitX + (seed % 2 === 0 ? 3 : -3), y + h * 0.5);
    ctx.lineTo(splitX + (seed % 2 === 0 ? -2 : 4), y + h);
    if (damageRatio > 0.5) {
      const splitX2 = x + w * (0.68 + (seed % 18) * 0.01);
      ctx.moveTo(splitX2, y + 1);
      ctx.lineTo(splitX2 - 4, y + h * 0.58);
      ctx.lineTo(splitX2 + 2, y + h);
      ctx.moveTo(splitX, y + h * 0.48);
      ctx.lineTo(splitX2 - 3, y + h * 0.55);
    }
    ctx.stroke();
  }

  // 10. Chlodny ksiezycowy rim-light na gornej krawedzi chodzenia (natychmiastowa czytelnosc!)
  if (hasRimLight) {
    ctx.strokeStyle = damageRatio > 0.55
      ? 'rgba(146, 206, 222, 0.52)'
      : 'rgba(176, 236, 248, 0.80)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(x + 2, y + 0.7);
    ctx.lineTo(x + w - 2, y + 0.7);
    ctx.stroke();
  }

  // 11. Glowny ciemny obrys 2.5D
  ctx.strokeStyle = '#0d0603';
  ctx.lineWidth = 1.8;
  ctx.strokeRect(x + 0.5, y + 0.5, w - 1, h - 1);

  // 12. Zwisajace pnacza i kepy mchu pod wiszacymi platformami
  if (hangingVines) {
    const vineCount = 2 + (seed % 3);
    for (let v = 0; v < vineCount; v++) {
      const vx = x + ((v + 1) * w) / (vineCount + 1);
      const vineLen = 8 + ((seed * (v + 1)) % 10);
      const sway = Math.sin(vx * 0.17 + v * 1.3) * 2.6;

      ctx.strokeStyle = '#1b3d20';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(vx, y + h);
      ctx.quadraticCurveTo(vx + sway * 0.6, y + h + vineLen * 0.5, vx + sway, y + h + vineLen);
      ctx.stroke();

      ctx.fillStyle = '#387642';
      ctx.beginPath();
      ctx.ellipse(vx + sway, y + h + vineLen, 2.2, 1.4, 0.3, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  ctx.restore();
}

/**
 * Rysuje masywny pionowy slup tekowy/hebanowy 2.5D (3 poziomy uszkodzen w cache Offscreen).
 */
export function drawWeatheredTimberPost(ctx, x, y, w, h, options = {}) {
  if (typeof document !== 'undefined') {
    const dmgTier = getDamageTier(options.damageRatio || 0);
    const seed = options.seed !== undefined ? options.seed : Math.floor(Math.abs(x * 7 + y * 13) % 100);
    const bandInterval = options.bandInterval || 85;
    const isWet = options.isWet || false;

    const cacheKey = `${Math.round(w)}_${Math.round(h)}_${seed % 8}_${isWet ? 1 : 0}_${bandInterval}_${dmgTier}`;
    let cached = _postCanvasCache.get(cacheKey);
    if (!cached) {
      cached = document.createElement('canvas');
      cached.width = Math.ceil(w) + 10;
      cached.height = Math.ceil(h) + 8;
      const cCtx = cached.getContext('2d');
      if (cCtx) {
        cCtx.save();
        cCtx.translate(5, 3);
        const optWithTier = { ...options, damageRatio: dmgTier === 0 ? 0 : (dmgTier === 1 ? 0.38 : 0.78) };
        renderWeatheredTimberPostVectors(cCtx, 0, 0, w, h, optWithTier);
        cCtx.restore();
      }
      _postCanvasCache.set(cacheKey, cached);
    }
    if (cached) {
      ctx.drawImage(cached, x - 5, y - 3);
      return;
    }
  }

  renderWeatheredTimberPostVectors(ctx, x, y, w, h, options);
}

function renderWeatheredTimberPostVectors(ctx, x, y, w, h, options = {}) {
  const seed = options.seed !== undefined ? options.seed : Math.floor(Math.abs(x * 7 + y * 13) % 100);
  const bandInterval = options.bandInterval || 85;
  const damageRatio = options.damageRatio || 0;
  const isWet = options.isWet || false;

  ctx.save();

  // 1. Cylindryczne cieniowanie 2.5D pnia (jasniejszy brzeg od ksiezyca -> gleboki cien)
  ctx.fillStyle = isWet ? '#1d120a' : '#352010';
  ctx.fillRect(x, y, w, h);
  ctx.fillStyle = isWet ? 'rgba(84, 128, 138, 0.14)' : 'rgba(138, 188, 204, 0.15)';
  ctx.fillRect(x + 1, y, w * 0.28, h);
  ctx.fillStyle = 'rgba(7, 4, 2, 0.54)';
  ctx.fillRect(x + w * 0.56, y, w * 0.44, h);

  // 2. Chlodny ksiezycowy rim-light na lewej krawedzi slupa
  ctx.strokeStyle = 'rgba(162, 224, 240, 0.40)';
  ctx.lineWidth = 1.3;
  ctx.beginPath();
  ctx.moveTo(x + 1.4, y + 1);
  ctx.lineTo(x + 1.4, y + h - 1);
  ctx.stroke();

  // 3. Pionowe spekania slojow drewna
  ctx.strokeStyle = '#0c0502';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  const g1X = x + w * 0.32;
  ctx.moveTo(g1X, y);
  ctx.lineTo(g1X + ((seed % 3) - 1), y + h * 0.42);
  ctx.lineTo(g1X, y + h);

  const g2X = x + w * 0.70;
  ctx.moveTo(g2X, y + 10);
  ctx.lineTo(g2X - ((seed % 3) - 1), y + h * 0.72);
  ctx.lineTo(g2X, y + h);
  ctx.stroke();

  // Sek na pniu
  const knotY = y + (h * 0.35) + ((seed * 11) % Math.max(20, Math.floor(h * 0.3)));
  if (knotY < y + h - 20) {
    ctx.fillStyle = '#090301';
    ctx.beginPath();
    ctx.ellipse(x + w * 0.45, knotY, 3.2, 4.8, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(105, 68, 38, 0.45)';
    ctx.lineWidth = 1.0;
    ctx.beginPath();
    ctx.ellipse(x + w * 0.45, knotY, 5.5, 8.0, 0, 0, Math.PI * 2);
    ctx.stroke();
  }

  // 4. Kute stalowe obejmy wzmacniajace z nitami, mchem i zaciekami rdzy
  const startBandY = y + (bandInterval * 0.55);
  for (let by = startBandY; by < y + h - 25; by += bandInterval) {
    ctx.fillStyle = '#223142';
    ctx.fillRect(x - 3, by, w + 6, 12);
    ctx.fillStyle = 'rgba(164, 218, 236, 0.28)';
    ctx.fillRect(x - 2, by + 1, w + 4, 2.2);
    ctx.strokeStyle = '#0a111a';
    ctx.lineWidth = 1.3;
    ctx.strokeRect(x - 3, by, w + 6, 12);

    ctx.fillStyle = '#9ec5d8';
    ctx.fillRect(x - 1, by + 3.5, 2.8, 4.5);
    ctx.fillRect(x + w - 2, by + 3.5, 2.8, 4.5);
    if (w > 26) {
      ctx.fillRect(x + w * 0.5 - 1.4, by + 3.5, 2.8, 4.5);
    }

    // Zacieki rdzy i wilgotny mech przy obejmie
    ctx.fillStyle = 'rgba(154, 62, 16, 0.55)';
    ctx.fillRect(x - 1, by + 12, 2.5, 9);
    ctx.fillRect(x + w - 2, by + 12, 2.5, 8);
    ctx.fillStyle = 'rgba(42, 96, 48, 0.58)';
    ctx.fillRect(x, by - 2.5, w * 0.45, 2.5);
  }

  // 5. Wyrazne pekniecia i odsloniete drzazgi przy uszkodzeniu
  if (damageRatio > 0.1) {
    ctx.strokeStyle = 'rgba(186, 148, 96, 0.65)';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(x + w * 0.4 + 1.5, y + h * 0.2);
    ctx.lineTo(x + w * 0.6 + 1.5, y + h * 0.35);
    ctx.lineTo(x + w * 0.35 + 1.5, y + h * 0.55);
    ctx.stroke();

    ctx.strokeStyle = '#070301';
    ctx.lineWidth = 2.4 + damageRatio * 1.1;
    ctx.beginPath();
    ctx.moveTo(x + w * 0.4, y + h * 0.2);
    ctx.lineTo(x + w * 0.6, y + h * 0.35);
    ctx.lineTo(x + w * 0.35, y + h * 0.55);
    if (damageRatio > 0.5) {
      ctx.moveTo(x + w * 0.72, y + h * 0.42);
      ctx.lineTo(x + w * 0.25, y + h * 0.68);
      ctx.lineTo(x + w * 0.58, y + h * 0.86);
    }
    ctx.stroke();
  }

  ctx.strokeStyle = '#0c0502';
  ctx.lineWidth = 2.0;
  ctx.strokeRect(x, y, w, h);

  ctx.restore();
}

/**
 * Rysuje niejednorodne ciosane bloki kamienne 2.5D (3 poziomy uszkodzen w cache Offscreen).
 */
export function drawWeatheredStoneMasonry(ctx, x, y, w, h, options = {}) {
  if (typeof document !== 'undefined') {
    const dmgTier = getDamageTier(options.damageRatio || 0);
    const seed = options.seed !== undefined ? options.seed : Math.floor(Math.abs(x * 5 + y * 9) % 100);
    const courseHeight = options.courseHeight || 28;
    const hasChamfer = options.hasChamfer !== false;
    const hasCramps = options.hasCramps !== false;
    const mossTop = options.mossTop !== false;
    const waterLineY = options.waterLineY || 1300;
    const isNearWater = (y + h >= waterLineY);

    const cacheKey = `${Math.round(w)}_${Math.round(h)}_${seed % 8}_${courseHeight}_${hasChamfer ? 1 : 0}_${hasCramps ? 1 : 0}_${mossTop ? 1 : 0}_${isNearWater ? 1 : 0}_${dmgTier}`;
    let cached = _stoneCanvasCache.get(cacheKey);
    if (!cached) {
      cached = document.createElement('canvas');
      cached.width = Math.ceil(w) + 8;
      cached.height = Math.ceil(h) + 8;
      const cCtx = cached.getContext('2d');
      if (cCtx) {
        cCtx.save();
        cCtx.translate(3, 3);
        const optWithTier = { ...options, damageRatio: dmgTier === 0 ? 0 : (dmgTier === 1 ? 0.38 : 0.78) };
        renderWeatheredStoneMasonryVectors(cCtx, 0, 0, w, h, optWithTier);
        cCtx.restore();
      }
      _stoneCanvasCache.set(cacheKey, cached);
    }
    if (cached) {
      ctx.drawImage(cached, x - 3, y - 3);
      return;
    }
  }

  renderWeatheredStoneMasonryVectors(ctx, x, y, w, h, options);
}

const STONE_TONES_DRY = ['#293433', '#313d3b', '#253034', '#36433e', '#2c373c'];
const STONE_TONES_WET = ['#1b2527', '#212d2f', '#182226', '#243130', '#1d282b'];

function renderWeatheredStoneMasonryVectors(ctx, x, y, w, h, options = {}) {
  const seed = options.seed !== undefined ? options.seed : Math.floor(Math.abs(x * 5 + y * 9) % 100);
  const courseHeight = options.courseHeight || 28;
  const hasChamfer = options.hasChamfer !== false;
  const hasCramps = options.hasCramps !== false;
  const waterLineY = options.waterLineY || 1300;
  const isNearWater = (y + h >= waterLineY);
  const damageRatio = options.damageRatio || 0;
  const mossTop = options.mossTop !== false;

  ctx.save();

  // 1. Bazowa masa muru
  const tones = isNearWater ? STONE_TONES_WET : STONE_TONES_DRY;
  ctx.fillStyle = tones[0];
  ctx.fillRect(x, y, w, h);

  // 2. Niejednorodne ciosane bloki kamienne z fasetowaniem 2.5D i indywidualnym kolorem
  let courseIdx = 0;
  for (let by = y; by < y + h; by += courseHeight) {
    const ch = Math.min(courseHeight, (y + h) - by);
    if (ch <= 2) break;

    let bx = x;
    let colIdx = 0;
    const baseBlockW = Math.max(20, Math.min(44, w * 0.46));
    const stagger = (courseIdx % 2 === 1) ? baseBlockW * 0.48 : 0;

    while (bx < x + w - 1) {
      const hash = (seed * 17 + courseIdx * 31 + colIdx * 13) & 255;
      const bwRaw = (colIdx === 0 && stagger > 0)
        ? stagger
        : baseBlockW * (0.76 + (hash % 5) * 0.12);
      const bw = Math.min(bwRaw, (x + w) - bx);
      if (bw <= 1) break;

      // Indywidualny odcien ciosu bazaltowo-dolomitowego
      ctx.fillStyle = tones[hash % tones.length];
      ctx.fillRect(bx, by, bw, ch);

      // Chlodna ksiezycowa faza gorno-lewa kazdego bloku (2.5D relief)
      ctx.fillStyle = 'rgba(154, 212, 224, 0.14)';
      ctx.fillRect(bx + 1, by + 1, Math.max(1, bw - 2), Math.min(3, ch * 0.22));
      ctx.fillRect(bx + 1, by + 1, Math.min(2.5, bw * 0.14), Math.max(1, ch - 2));

      // Gleboki cien dolno-prawy kazdego bloku
      ctx.fillStyle = 'rgba(6, 11, 14, 0.46)';
      ctx.fillRect(bx + 1, by + ch - 3, Math.max(1, bw - 1), 3);
      ctx.fillRect(bx + bw - 2.5, by + 1, 2.5, Math.max(1, ch - 1));

      // Drobne wietrzenie / mikro-pekniecia wewnatrz niektorych ciosow
      if ((hash % 4) === 0 && bw > 14 && ch > 10) {
        ctx.strokeStyle = 'rgba(8, 14, 16, 0.65)';
        ctx.lineWidth = 1.0;
        ctx.beginPath();
        ctx.moveTo(bx + bw * 0.25, by + 2);
        ctx.lineTo(bx + bw * 0.42, by + ch * 0.52);
        ctx.lineTo(bx + bw * 0.34, by + ch * 0.82);
        ctx.stroke();
      }

      // Spoina murarska
      ctx.strokeStyle = '#091012';
      ctx.lineWidth = 1.6;
      ctx.strokeRect(bx + 0.5, by + 0.5, Math.max(0, bw - 1), Math.max(0, ch - 1));

      // Kute zelazne klamry na zlaczeniach ciosow
      if (hasCramps && bx > x + 6 && bx < x + w - 10 && (hash % 3 === 0)) {
        ctx.fillStyle = '#1b2836';
        ctx.fillRect(bx - 4.5, by + 5, 9, 3.6);
        ctx.fillRect(bx - 4.5, by + 3.5, 2.5, 6.2);
        ctx.fillRect(bx + 2.0, by + 3.5, 2.5, 6.2);
        ctx.fillStyle = 'rgba(164, 218, 232, 0.35)';
        ctx.fillRect(bx - 3.5, by + 5.2, 7, 1.0);
        // Zacieki rdzy splywajace w spoine
        ctx.fillStyle = 'rgba(154, 62, 16, 0.52)';
        ctx.fillRect(bx - 1, by + 8.5, 2.2, 6);
      }

      bx += bw;
      colIdx++;
    }
    courseIdx++;
  }

  // 3. Faza korony bloku (chamfer) z ksiezycowym rozjasnieniem
  if (hasChamfer) {
    ctx.fillStyle = 'rgba(166, 224, 238, 0.26)';
    ctx.beginPath();
    ctx.moveTo(x, y + 4);
    ctx.lineTo(x + 5, y);
    ctx.lineTo(x + w - 5, y);
    ctx.lineTo(x + w, y + 4);
    ctx.lineTo(x + w - 2, y + 6);
    ctx.lineTo(x + 2, y + 6);
    ctx.closePath();
    ctx.fill();
  }

  // 4. Strefa zanurzenia w rzece: ciemny mul, mokry polysk i linia glonow
  if (isNearWater && waterLineY > y) {
    const slimeTopY = Math.max(y, waterLineY - 22);
    ctx.fillStyle = 'rgba(6, 18, 16, 0.72)';
    ctx.fillRect(x, slimeTopY, w, (y + h) - slimeTopY);

    ctx.strokeStyle = 'rgba(62, 144, 88, 0.62)';
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.moveTo(x, waterLineY);
    ctx.lineTo(x + w, waterLineY);
    ctx.stroke();

    ctx.strokeStyle = 'rgba(164, 236, 248, 0.32)';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(x + 2, waterLineY - 2);
    ctx.lineTo(x + w - 2, waterLineY - 2);
    ctx.stroke();
  }

  // 5. Wyrazne stany uszkodzen (glebokie rozgalezione pekniecia + jasne odpryski skaly)
  if (damageRatio > 0.1) {
    // Ciemne wglebienie uderzenia
    ctx.fillStyle = `rgba(5, 9, 10, ${(0.28 + damageRatio * 0.36).toFixed(2)})`;
    ctx.beginPath();
    ctx.arc(x + w * 0.42, y + h * 0.44, Math.min(w, h) * (0.18 + damageRatio * 0.16), 0, Math.PI * 2);
    ctx.fill();

    // Jasne krawedzie swiezego odprysku kamienia
    ctx.strokeStyle = 'rgba(176, 206, 212, 0.56)';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(x + w * 0.34 + 1.5, y + 1);
    ctx.lineTo(x + w * 0.44 + 1.5, y + h * 0.42);
    ctx.lineTo(x + w * 0.29 + 1.5, y + h * 0.82);
    ctx.stroke();

    // Gleboka siec pekniec strukturalnych
    ctx.strokeStyle = '#040809';
    ctx.lineWidth = 2.2 + damageRatio * 1.5;
    ctx.beginPath();
    ctx.moveTo(x + w * 0.34, y);
    ctx.lineTo(x + w * 0.44, y + h * 0.42);
    ctx.lineTo(x + w * 0.29, y + h * 0.82);
    ctx.lineTo(x + w * 0.36, y + h);
    ctx.moveTo(x + w * 0.44, y + h * 0.42);
    ctx.lineTo(x + w * 0.64, y + h * 0.52);
    if (damageRatio > 0.5) {
      ctx.moveTo(x + w * 0.72, y + 2);
      ctx.lineTo(x + w * 0.58, y + h * 0.48);
      ctx.lineTo(x + w * 0.78, y + h * 0.92);
      ctx.moveTo(x + w * 0.14, y + h * 0.36);
      ctx.lineTo(x + w * 0.44, y + h * 0.42);
    }
    ctx.stroke();
  }

  // 6. Organiczny mech na szczycie i zwisajace kępki przy krawedzi
  if (mossTop) {
    ctx.fillStyle = '#183b1d';
    ctx.fillRect(x, y, w, 5.2);
    ctx.fillStyle = '#2f6f36';
    ctx.fillRect(x + 3, y, w - 6, 3.2);
    ctx.fillStyle = '#6ec688';
    for (let mx = x + 5; mx < x + w - 5; mx += 12) {
      ctx.fillRect(mx + (seed % 3), y, 3.5, 1.5);
    }
    // Drobne zwisy mchu na czole muru
    ctx.fillStyle = '#1f4e25';
    for (let mx = x + 7; mx < x + w - 7; mx += 15) {
      const mh = 3 + ((Math.round(mx) + seed) % 5);
      ctx.fillRect(mx, y + 4, 3.2, mh);
    }
  }

  // Chlodny gorny rim-light krawedzi chodzenia
  ctx.strokeStyle = 'rgba(170, 232, 246, 0.68)';
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.moveTo(x + 2, y + 0.7);
  ctx.lineTo(x + w - 2, y + 0.7);
  ctx.stroke();

  // Glowny obrys muru
  ctx.strokeStyle = '#091112';
  ctx.lineWidth = 2.0;
  ctx.strokeRect(x, y, w, h);

  ctx.restore();
}

function ensureChainSprites() {
  if (_chainStripNormal || typeof document === 'undefined') return;

  const buildChainStrip = (isDamaged) => {
    const stripW = 720;
    const stripH = 16;
    const c = document.createElement('canvas');
    c.width = stripW;
    c.height = stripH;
    const ctx = c.getContext('2d');
    if (!ctx) return c;

    const cy = stripH * 0.5;
    const linkPitch = 12;
    const count = Math.floor(stripW / linkPitch);

    // 1. Ciemny rdzen lancucha
    ctx.strokeStyle = '#091017';
    ctx.lineWidth = 5.4;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(2, cy);
    ctx.lineTo(stripW - 2, cy);
    ctx.stroke();

    // 2. Zgrupowane ogniwa stalowe (pre-baked RAZ na offscreen!)
    for (let i = 0; i < count; i++) {
      const lx = i * linkPitch + linkPitch * 0.5;
      if ((i & 1) === 0) {
        ctx.strokeStyle = isDamaged && (i % 3 === 0) ? '#7c3a18' : '#2d4052';
        ctx.lineWidth = 2.3;
        ctx.beginPath();
        ctx.ellipse(lx, cy, linkPitch * 0.48, 3.4, 0, 0, Math.PI * 2);
        ctx.stroke();

        ctx.strokeStyle = 'rgba(176, 230, 246, 0.52)';
        ctx.lineWidth = 0.9;
        ctx.beginPath();
        ctx.arc(lx, cy - 1.0, linkPitch * 0.34, Math.PI * 1.1, Math.PI * 1.9);
        ctx.stroke();
      } else {
        ctx.strokeStyle = (i % 5 === 1 || isDamaged) ? '#6e3416' : '#445c72';
        ctx.lineWidth = 2.4;
        ctx.beginPath();
        ctx.moveTo(lx - linkPitch * 0.42, cy);
        ctx.lineTo(lx + linkPitch * 0.42, cy);
        ctx.stroke();

        ctx.strokeStyle = 'rgba(186, 236, 248, 0.46)';
        ctx.lineWidth = 0.9;
        ctx.beginPath();
        ctx.moveTo(lx - linkPitch * 0.32, cy - 0.9);
        ctx.lineTo(lx + linkPitch * 0.32, cy - 0.9);
        ctx.stroke();
      }
    }
    return c;
  };

  const buildShackleSprite = (isDamaged) => {
    const c = document.createElement('canvas');
    c.width = 24;
    c.height = 20;
    const ctx = c.getContext('2d');
    if (!ctx) return c;
    const cy = 10;

    // Obejma na belce
    ctx.fillStyle = '#1e2c3a';
    ctx.fillRect(13, cy - 6, 9, 12);
    ctx.strokeStyle = '#091018';
    ctx.lineWidth = 1.2;
    ctx.strokeRect(13, cy - 6, 9, 12);

    // Kuta szekla U-ksztaltna
    ctx.strokeStyle = isDamaged ? '#9a4319' : '#3a4f63';
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.arc(9, cy, 5.2, Math.PI * 0.55, Math.PI * 1.45);
    ctx.lineTo(16, cy - 5.0);
    ctx.moveTo(9, cy + 5.2);
    ctx.lineTo(16, cy + 5.0);
    ctx.stroke();

    // Sworzen szekli z ksiezycowym blyskiem i rdzawa patyna
    ctx.fillStyle = '#9ec5d8';
    ctx.fillRect(14.5, cy - 5.5, 2.4, 11);
    ctx.fillStyle = 'rgba(154, 62, 16, 0.65)';
    ctx.fillRect(17, cy - 4, 3, 8);
    return c;
  };

  _chainStripNormal = buildChainStrip(false);
  _chainStripDamaged = buildChainStrip(true);
  _shackleSpriteNormal = buildShackleSprite(false);
  _shackleSpriteDamaged = buildShackleSprite(true);
}

/**
 * Rysuje ciezki stalowy lancuch zawieszenia (1 drawImage z pre-baked strip + 1 drawImage szekli!).
 * Eliminuje setki wywolan stroke() per klatke przy zachowaniu detali ogniw i rdzy.
 */
export function drawHeavySteelChain(ctx, x1, y1, x2, y2, options = {}) {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const dist = Math.hypot(dx, dy);
  if (dist < 4) return;

  const isDamaged = !!options.isDamaged;
  const drawShackle = options.drawShackle !== false;
  const angle = Math.atan2(dy, dx);

  ensureChainSprites();
  const strip = isDamaged ? _chainStripDamaged : _chainStripNormal;
  const shackle = isDamaged ? _shackleSpriteDamaged : _shackleSpriteNormal;

  ctx.save();
  ctx.translate(x1, y1);
  ctx.rotate(angle);

  const chainLen = Math.max(2, dist - (drawShackle ? 11 : 0));
  if (strip) {
    let drawn = 0;
    while (drawn < chainLen) {
      const seg = Math.min(strip.width, chainLen - drawn);
      ctx.drawImage(strip, 0, 0, seg, strip.height, drawn, -strip.height * 0.5, seg, strip.height);
      drawn += seg;
    }
    if (drawShackle && shackle) {
      ctx.drawImage(shackle, dist - 18, -shackle.height * 0.5);
    }
  } else {
    // Fallback dla srodowisk bez DOM (testy Node)
    ctx.strokeStyle = isDamaged ? '#7c3a18' : '#2d4052';
    ctx.lineWidth = 4.2;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(dist, 0);
    ctx.stroke();
  }

  ctx.restore();
}

/**
 * Rysuje zbuforowane gniazdo snajperskie i balustrade z otworami strzelniczymi
 * (ZERO per-frame createLinearGradient!).
 */
export function drawWeatheredBalustrade(ctx, x, y, w, h, options = {}) {
  const seed = options.seed !== undefined ? options.seed : Math.floor(Math.abs(x * 9) % 100);
  const slitW = options.slitW || Math.min(22, w * 0.45);
  const slitH = options.slitH || Math.min(14, h * 0.45);

  if (typeof document !== 'undefined') {
    const key = `${Math.round(w)}_${Math.round(h)}_${seed % 6}_${Math.round(slitW)}_${Math.round(slitH)}`;
    let cached = _balustradeCanvasCache.get(key);
    if (!cached) {
      cached = document.createElement('canvas');
      cached.width = Math.ceil(w) + 6;
      cached.height = Math.ceil(h) + 6;
      const bCtx = cached.getContext('2d');
      if (bCtx) {
        bCtx.save();
        bCtx.translate(3, 3);
        renderWeatheredBalustradeVectors(bCtx, 0, 0, w, h, seed, slitW, slitH);
        bCtx.restore();
      }
      _balustradeCanvasCache.set(key, cached);
    }
    if (cached) {
      ctx.drawImage(cached, x - 3, y - 3);
      return;
    }
  }

  renderWeatheredBalustradeVectors(ctx, x, y, w, h, seed, slitW, slitH);
}

function renderWeatheredBalustradeVectors(ctx, x, y, w, h, seed, slitW, slitH) {
  ctx.save();

  // 1. Drewniano-stalowy pancerz parapetu (2.5D)
  ctx.fillStyle = '#362111';
  ctx.fillRect(x, y, w, h);
  ctx.fillStyle = '#472d18';
  ctx.fillRect(x, y, w, 5);
  ctx.fillStyle = 'rgba(8, 4, 2, 0.52)';
  ctx.fillRect(x, y + h * 0.62, w, h * 0.38);

  // Poziome laczenia desek parapetu
  ctx.strokeStyle = '#120803';
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.moveTo(x, y + h * 0.35);
  ctx.lineTo(x + w, y + h * 0.35);
  ctx.moveTo(x, y + h * 0.70);
  ctx.lineTo(x + w, y + h * 0.70);
  ctx.stroke();

  // 2. Chlodna ksiezycowa faza gornej krawedzi parapetu
  ctx.strokeStyle = 'rgba(166, 228, 242, 0.58)';
  ctx.lineWidth = 1.3;
  ctx.beginPath();
  ctx.moveTo(x + 1, y + 0.7);
  ctx.lineTo(x + w - 1, y + 0.7);
  ctx.stroke();

  // 3. Szczelina strzelnicza z rozglifieniem i stalowym okuciem
  const slitX = x + (w - slitW) * 0.5;
  const slitY = y + (h - slitH) * 0.5;

  ctx.fillStyle = '#100702';
  ctx.beginPath();
  ctx.moveTo(slitX - 3, slitY - 2);
  ctx.lineTo(slitX + slitW + 3, slitY - 2);
  ctx.lineTo(slitX + slitW, slitY + slitH + 2);
  ctx.lineTo(slitX, slitY + slitH + 2);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = '#020406';
  ctx.fillRect(slitX, slitY, slitW, slitH);

  ctx.strokeStyle = '#364d60';
  ctx.lineWidth = 1.5;
  ctx.strokeRect(slitX, slitY, slitW, slitH);

  ctx.fillStyle = '#9ec5d8';
  ctx.fillRect(slitX - 1.5, slitY - 1.5, 2.2, 2.2);
  ctx.fillRect(slitX + slitW - 0.5, slitY - 1.5, 2.2, 2.2);

  // 4. Slady po kulach
  if (seed % 2 === 0) {
    const bHitX = x + 6 + (seed % 8);
    const bHitY = y + 8 + (seed % 6);
    ctx.fillStyle = '#060201';
    ctx.beginPath();
    ctx.arc(bHitX, bHitY, 2.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(182, 146, 98, 0.62)';
    ctx.lineWidth = 0.8;
    ctx.stroke();
  }

  ctx.strokeStyle = '#0e0602';
  ctx.lineWidth = 1.8;
  ctx.strokeRect(x, y, w, h);

  ctx.restore();
}
