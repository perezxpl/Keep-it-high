// =========================================================================
// JS/SHOP/UI.JS - PRZEPROJEKTOWANY SKLEP LEGENDARNY + ZYWA PRZYMIERZALNIA
// Glebia 3 warstw, czyste polskie etykiety, brak tekstow deweloperskich,
// live <canvas> operatora z drawPlayer() + ostre wielowarstwowe SVG na kartach.
// ZERO emotikonow, ZERO backdrop-filter, ZERO ciezkich cieni
// =========================================================================

import { playUiClick, playUiHover } from '../audio/index.js';
import { drawPlayer, getLocalPlayerCustomVisuals } from '../player/renderer.js';
import { CLASSES } from '../classes/index.js';
import {
  SHOP_CATALOG,
  SHOP_CATEGORIES,
  getShopItemById,
  getShopItemsByCategory,
  formatShopPrice
} from './catalog.js';
import {
  shopState,
  isItemOwned,
  isItemEquipped,
  toggleEquipShopItem,
  syncShopCosmeticsToPlayer
} from './state.js';
import { requestPurchase } from './service.js';

const previewRuntime = {
  rafId: null,
  dummy: null,
  canvas: null,
  lastItemId: null,
  emberSeed: 0
};

// Pre-alokowane drobiny podgladu dla phoenix_trail w przymierzalni (zero alokacji per frame)
const PREVIEW_EMBERS = [];
for (let i = 0; i < 18; i++) {
  PREVIEW_EMBERS.push({
    phase: i / 18,
    xOff: Math.sin(i * 2.7) * 26,
    speed: 0.55 + (i % 4) * 0.14,
    size: 2.2 + (i % 3) * 1.1
  });
}

function getItemArtworkSvg(iconType) {
  if (iconType === 'angel_wings') {
    return (
      `<svg class="shop-item-svg" viewBox="0 0 128 128" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">` +
      `<g stroke="#0A0D12" stroke-width="2" stroke-linejoin="round">` +
      `<path d="M60 72 L36 98 L45 84 L26 90 L38 76 L18 78 L34 66 L12 62 L36 54 Z" fill="#8C97A8"/>` +
      `<path d="M60 64 C46 36 26 20 8 24 C20 34 32 46 48 66 Z" fill="#EFEAD8"/>` +
      `<path d="M58 68 C40 48 22 38 10 42 C22 50 36 60 50 72 Z" fill="#E6E0CC"/>` +
      `<path d="M58 72 C42 60 26 54 16 58 C28 64 40 70 52 78 Z" fill="#DDD6C0"/>` +
      `<path d="M58 76 C44 70 32 68 24 74 C36 78 46 82 54 84 Z" fill="#CFC7B0"/>` +
      `<path d="M61 65 C48 44 33 31 19 32 C29 40 40 51 54 68 Z" fill="#FFFFFF"/>` +
      `<path d="M62 66 C50 42 32 25 14 24 C26 28 42 42 56 66 Z" fill="#F5C451"/>` +
      `</g>` +
      `<g transform="translate(128,0) scale(-1,1)" stroke="#0A0D12" stroke-width="2" stroke-linejoin="round">` +
      `<path d="M60 72 L36 98 L45 84 L26 90 L38 76 L18 78 L34 66 L12 62 L36 54 Z" fill="#8C97A8"/>` +
      `<path d="M60 64 C46 36 26 20 8 24 C20 34 32 46 48 66 Z" fill="#EFEAD8"/>` +
      `<path d="M58 68 C40 48 22 38 10 42 C22 50 36 60 50 72 Z" fill="#E6E0CC"/>` +
      `<path d="M58 72 C42 60 26 54 16 58 C28 64 40 70 52 78 Z" fill="#DDD6C0"/>` +
      `<path d="M58 76 C44 70 32 68 24 74 C36 78 46 82 54 84 Z" fill="#CFC7B0"/>` +
      `<path d="M61 65 C48 44 33 31 19 32 C29 40 40 51 54 68 Z" fill="#FFFFFF"/>` +
      `<path d="M62 66 C50 42 32 25 14 24 C26 28 42 42 56 66 Z" fill="#F5C451"/>` +
      `</g>` +
      `<path d="M64 52 L71 65 L64 84 L57 65 Z" fill="#171D28" stroke="#F5C451" stroke-width="2"/>` +
      `<path d="M64 59 L67 66 L64 75 L61 66 Z" fill="#FFF3C4"/>` +
      `</svg>`
    );
  }
  if (iconType === 'obsidian_cyber_wings') {
    return (
      `<svg class="shop-item-svg" viewBox="0 0 128 128" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">` +
      `<g stroke="#0A0D12" stroke-width="2" stroke-linejoin="round">` +
      `<path d="M60 72 L34 100 L44 84 L22 92 L35 76 L14 80 L30 66 L10 60 L34 52 Z" fill="#0F131C"/>` +
      `<path d="M60 64 L44 34 L10 22 L28 42 L48 66 Z" fill="#283246"/>` +
      `<path d="M58 68 L36 46 L8 42 L26 56 L50 72 Z" fill="#1F2636"/>` +
      `<path d="M58 72 L38 58 L14 60 L32 70 L52 78 Z" fill="#171C28"/>` +
      `<path d="M58 76 L42 70 L24 76 L38 82 L54 84 Z" fill="#121620"/>` +
      `<path d="M61 64 L46 39 L17 28 L33 44 L54 67 Z" fill="#3C475C"/>` +
      `<path d="M60 66 L46 41 L14 25 L26 32 L44 47 L56 66 Z" fill="#FF8A00" stroke="none"/>` +
      `<path d="M58 69 L38 50 L14 45 L24 51 L41 56 L55 71 Z" fill="#FFD15C" stroke="none"/>` +
      `<path d="M56 73 L39 63 L20 63 L31 67 L52 76 Z" fill="#FF5C18" stroke="none"/>` +
      `</g>` +
      `<g transform="translate(128,0) scale(-1,1)" stroke="#0A0D12" stroke-width="2" stroke-linejoin="round">` +
      `<path d="M60 72 L34 100 L44 84 L22 92 L35 76 L14 80 L30 66 L10 60 L34 52 Z" fill="#0F131C"/>` +
      `<path d="M60 64 L44 34 L10 22 L28 42 L48 66 Z" fill="#283246"/>` +
      `<path d="M58 68 L36 46 L8 42 L26 56 L50 72 Z" fill="#1F2636"/>` +
      `<path d="M58 72 L38 58 L14 60 L32 70 L52 78 Z" fill="#171C28"/>` +
      `<path d="M58 76 L42 70 L24 76 L38 82 L54 84 Z" fill="#121620"/>` +
      `<path d="M61 64 L46 39 L17 28 L33 44 L54 67 Z" fill="#3C475C"/>` +
      `<path d="M60 66 L46 41 L14 25 L26 32 L44 47 L56 66 Z" fill="#FF8A00" stroke="none"/>` +
      `<path d="M58 69 L38 50 L14 45 L24 51 L41 56 L55 71 Z" fill="#FFD15C" stroke="none"/>` +
      `<path d="M56 73 L39 63 L20 63 L31 67 L52 76 Z" fill="#FF5C18" stroke="none"/>` +
      `</g>` +
      `<path d="M64 50 L72 65 L64 86 L56 65 Z" fill="#171D28" stroke="#FF8A00" stroke-width="2"/>` +
      `<path d="M64 58 L68 66 L64 76 L60 66 Z" fill="#FFD15C"/>` +
      `</svg>`
    );
  }
  if (iconType === 'hermes_boots') {
    return (
      `<svg class="shop-item-svg" viewBox="0 0 128 128" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">` +
      `<path d="M12 86 L46 80 L46 87 Z" fill="#FF8A00"/>` +
      `<path d="M18 96 L48 92 L48 97 Z" fill="#F5C451"/>` +
      `<g stroke="#0A0D12" stroke-width="2" stroke-linejoin="round">` +
      `<path d="M54 58 C38 36 22 26 8 30 C20 40 32 50 48 64 Z" fill="#F5C451"/>` +
      `<path d="M52 64 C36 48 22 44 10 48 C22 54 34 62 48 70 Z" fill="#E3AE34"/>` +
      `<path d="M52 70 C38 62 26 60 18 66 C28 70 38 74 48 76 Z" fill="#C58F1A"/>` +
      `<path d="M54 59 C40 42 28 33 16 34 C26 42 36 51 50 64 Z" fill="#FFF3C4" stroke="none"/>` +
      `<path d="M52 28 L80 28 L80 68 L106 78 C113 81 116 88 116 96 L48 96 L48 70 L52 60 Z" fill="#1B2230"/>` +
      `<path d="M56 32 L76 32 L76 66 L56 66 Z" fill="#2A3447" stroke="none"/>` +
      `<path d="M80 68 L106 78 L98 84 L74 74 Z" fill="#3B475E"/>` +
      `<rect x="52" y="38" width="28" height="7" fill="#F5C451"/>` +
      `<rect x="52" y="51" width="28" height="7" fill="#F5C451"/>` +
      `<path d="M46 92 L117 92 L117 101 L46 101 Z" fill="#F5C451"/>` +
      `<path d="M48 97 L115 97 L115 100 L48 100 Z" fill="#C58F1A" stroke="none"/>` +
      `<path d="M52 60 L60 66 L54 74 L46 68 Z" fill="#FFF3C4"/>` +
      `<path d="M86 80 L108 86 L108 92 L84 92 Z" fill="#C58F1A"/>` +
      `</g>` +
      `</svg>`
    );
  }
  return (
    `<svg class="shop-item-svg" viewBox="0 0 128 128" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">` +
    `<g stroke="#0A0D12" stroke-width="2" stroke-linejoin="round">` +
    `<path d="M64 14 C82 34 94 50 92 74 C90 92 78 106 64 106 C50 106 38 92 36 74 C34 50 46 34 64 14 Z" fill="#C2410C"/>` +
    `<path d="M44 92 C24 82 14 62 18 38 C28 52 38 62 48 76 Z" fill="#FF5C18"/>` +
    `<path d="M84 92 C104 82 114 62 110 38 C100 52 90 62 80 76 Z" fill="#FF5C18"/>` +
    `<path d="M64 26 C78 44 86 58 83 78 C80 92 73 101 64 101 C55 101 48 92 45 78 C42 58 50 44 64 26 Z" fill="#FF8A00" stroke="none"/>` +
    `<path d="M64 42 C74 56 79 68 76 82 C73 92 69 97 64 97 C59 97 55 92 52 82 C49 68 54 56 64 42 Z" fill="#FACC15" stroke="none"/>` +
    `<path d="M64 58 C70 68 72 76 70 85 C68 91 66 94 64 94 C62 94 60 91 58 85 C56 76 58 68 64 58 Z" fill="#FFFBEB" stroke="none"/>` +
    `</g>` +
    `<path d="M26 30 L30 24 L34 30 L30 36 Z" fill="#FACC15"/>` +
    `<path d="M98 28 L102 22 L106 28 L102 34 Z" fill="#FFFBEB"/>` +
    `<path d="M96 76 L99 72 L102 76 L99 80 Z" fill="#FF8A00"/>` +
    `<path d="M26 78 L29 74 L32 78 L29 82 Z" fill="#FF8A00"/>` +
    `</svg>`
  );
}

function getShopContainer() {
  if (typeof document === 'undefined') return null;
  return document.getElementById('shop-screen');
}

function closeShopScreen() {
  playUiClick();
  stopShopPreviewLoop();
  if (typeof window !== 'undefined' && typeof window.setGameState === 'function') {
    const prev = window.GAME_STATE?.previous;
    const target = (prev && prev !== 'SHOP' && prev !== 'PLAYING') ? prev : 'MENU';
    window.setGameState(target);
  }
}

export function stopShopPreviewLoop() {
  if (previewRuntime.rafId !== null && typeof cancelAnimationFrame === 'function') {
    cancelAnimationFrame(previewRuntime.rafId);
  }
  previewRuntime.rafId = null;
  previewRuntime.canvas = null;
}

function ensurePreviewDummy() {
  if (previewRuntime.dummy) return previewRuntime.dummy;
  const bodyDef = CLASSES?.STRIKER?.body || { w: 24, h: 70, thighLen: 25, shinLen: 24, upperArmLen: 14, forearmLen: 13 };
  previewRuntime.dummy = {
    _isCreatorPreview: true,
    _isLobbyPreview: true,
    onGround: true,
    isJumping: false,
    isProne: false,
    isCrouching: false,
    state: 'STAND',
    vx: 0,
    vy: 0,
    x: -bodyDef.w / 2,
    y: -bodyDef.h,
    w: bodyDef.w,
    h: bodyDef.h,
    currentGroundY: 0,
    groundY: 0,
    pelvisY: -11.8,
    facing: 1,
    yaw: 0,
    gaitMode: 'IDLE',
    stridePhase: 0,
    torsoTilt: 0,
    torsoTiltVel: 0,
    headPitch: 0,
    headBob: 0,
    headBobVel: 0,
    kneeJuggleWeight: 0,
    thighLen: bodyDef.thighLen,
    shinLen: bodyDef.shinLen,
    upperArmLen: bodyDef.upperArmLen,
    forearmLen: bodyDef.forearmLen,
    hp: 100,
    maxHp: 100,
    hasHead: true,
    decapitated: false,
    isGibbed: false,
    dismembered: { armFront: false, armBack: false, legFront: false, legBack: false },
    isDead: false,
    staggerTimer: 0,
    jetFuel: 150,
    jetMax: 150,
    isJetpacking: false,
    hasHelmet: false,
    hasVest: false,
    currentClass: CLASSES?.STRIKER || null,
    loadout: {
      pocket1: { slots: ['AK47', 'GLOCK', 'KNIFE'], activeSlotIndex: 0 },
      pocket2: { throwables: ['GRENADE'], activeThrowableIndex: 0 }
    },
    currentWeapon: null,
    isHolstered: true,
    holsterWeight: 1.0,
    aimAngle: 0.16,
    aimX: 120,
    aimY: -36,
    rocketBoots: { dashing: false, isKeyCharging: false, isTouchCharging: false },
    pose: { initialized: false }
  };
  return previewRuntime.dummy;
}

function drawPreviewFrame(canvas, item) {
  if (!canvas || !item || typeof canvas.getContext !== 'function') return;
  const stage = canvas.parentElement;
  const cssW = Math.max(120, Math.round((stage && stage.clientWidth) || canvas.width || 300));
  const cssH = Math.max(96, Math.round((stage && stage.clientHeight) || canvas.height || 200));
  const dpr = Math.min((typeof window !== 'undefined' && window.devicePixelRatio) || 1, 2);
  const targetW = Math.round(cssW * dpr);
  const targetH = Math.round(cssH * dpr);
  if (canvas.width !== targetW || canvas.height !== targetH) {
    canvas.width = targetW;
    canvas.height = targetH;
  }

  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  ctx.save();
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, cssW, cssH);

  const floorY = Math.round(cssH * 0.89);
  const scale = Math.max(0.74, Math.min(2.10, (cssH * 0.63) / 88, (cssW * 0.65) / 92));
  const pivotX = cssW * 0.52;
  const nowSec = (typeof performance !== 'undefined' ? performance.now() : Date.now()) * 0.001;

  // Podest swietlny pod stopami operatora
  ctx.strokeStyle = item.accentColor;
  ctx.globalAlpha = 0.55;
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.ellipse(pivotX, floorY, 34 * Math.min(1.3, scale * 0.65), 6.5, 0, 0, Math.PI * 2);
  ctx.stroke();

  ctx.globalAlpha = 0.16;
  ctx.fillStyle = item.accentColor;
  ctx.beginPath();
  ctx.ellipse(pivotX, floorY, 28 * Math.min(1.3, scale * 0.65), 5.0, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.globalAlpha = 1;

  // Ustawienie przymierzanego przedmiotu na manekinie operatora
  const dummy = ensurePreviewDummy();
  const baseVis = (typeof getLocalPlayerCustomVisuals === 'function' ? getLocalPlayerCustomVisuals() : {}) || {};
  const isWingItem = (item.id === 'angel_wings' || item.id === 'obsidian_cyber_wings');
  const isHermes = (item.id === 'hermes_boots');
  const isPhoenix = (item.id === 'phoenix_trail');

  dummy.gender = (typeof window !== 'undefined' && window.player?.gender) || baseVis.gender || 'male';
  dummy.facing = 1;
  dummy.yaw = 0;
  dummy.onGround = !isWingItem;
  dummy.isJumping = isWingItem;
  dummy.isJetpacking = isWingItem;
  dummy.hasRocketBoots = isHermes;
  dummy.rocketBoots.dashing = isHermes && (Math.sin(nowSec * 3.0) > -0.2);
  dummy.rocketBoots.isKeyCharging = isHermes && !dummy.rocketBoots.dashing;
  dummy.customVisuals = {
    ...baseVis,
    gender: dummy.gender,
    hasVest: false,
    hasHelmet: false,
    hasRocketBoots: isHermes,
    jetpackSkin: isWingItem ? item.id : null,
    bootsSkin: isHermes ? 'hermes_boots' : null,
    trailEffect: isPhoenix ? 'phoenix_trail' : null
  };
  dummy._visualsDirty = true;

  // Subtelna animacja uniesienia przy podgladzie skrzydel (pelny kadr glowy i koncowek pior)
  const bobY = isWingItem ? (Math.sin(nowSec * 4.2) * 3 - 3) : 0;

  ctx.save();
  ctx.translate(pivotX, floorY + bobY);
  ctx.scale(scale, scale);
  drawPlayer(ctx, 0, dummy);
  ctx.restore();

  // Zywy zar Plazmy Feniksa w przymierzalni
  if (isPhoenix) {
    for (let i = 0; i < PREVIEW_EMBERS.length; i++) {
      const e = PREVIEW_EMBERS[i];
      const p = (nowSec * e.speed + e.phase) % 1;
      const ex = pivotX + e.xOff + Math.sin(nowSec * 4 + i) * 8;
      const ey = floorY - p * (cssH * 0.72);
      ctx.globalAlpha = Math.sin(p * Math.PI) * 0.92;
      ctx.fillStyle = (i % 3 === 0) ? '#fffbeb' : ((i % 2 === 0) ? '#facc15' : '#ff7614');
      ctx.fillRect(ex - e.size * 0.5, ey - e.size * 0.5, e.size, e.size * 1.4);
    }
    ctx.globalAlpha = 1;
  }

  ctx.restore();
}

function startShopPreviewLoop(canvas, item) {
  stopShopPreviewLoop();
  if (!canvas || !item || typeof requestAnimationFrame !== 'function') return;
  previewRuntime.canvas = canvas;
  previewRuntime.lastItemId = item.id;

  const tick = () => {
    if (!shopState.isOpen || previewRuntime.canvas !== canvas || !canvas.isConnected) {
      previewRuntime.rafId = null;
      return;
    }
    const activeItem = getShopItemById(shopState.selectedItemId) || item;
    drawPreviewFrame(canvas, activeItem);
    previewRuntime.rafId = requestAnimationFrame(tick);
  };
  drawPreviewFrame(canvas, item);
  previewRuntime.rafId = requestAnimationFrame(tick);
}

export function renderShopUI() {
  const root = getShopContainer();
  if (!root) return;

  const filteredItems = getShopItemsByCategory(shopState.activeCategory);
  let selectedItem = getShopItemById(shopState.selectedItemId);
  if (!selectedItem || !filteredItems.some((i) => i.id === selectedItem.id)) {
    selectedItem = filteredItems[0] || SHOP_CATALOG[0];
    shopState.selectedItemId = selectedItem.id;
  }

  const ownedCount = shopState.ownedIds.length;
  const totalCount = SHOP_CATALOG.length;
  const selectedOwned = isItemOwned(selectedItem.id);
  const selectedEquipped = isItemEquipped(selectedItem.id);

  const tabsHtml = SHOP_CATEGORIES.map((cat) => {
    const active = shopState.activeCategory === cat.id ? ' active' : '';
    return `<button type="button" class="shop-cat-btn${active}" data-shop-cat="${cat.id}">${cat.label}</button>`;
  }).join('');

  const cardsHtml = filteredItems.map((item) => {
    const owned = isItemOwned(item.id);
    const equipped = isItemEquipped(item.id);
    const selected = item.id === selectedItem.id;
    const statusText = equipped ? 'ZAŁOŻONO' : (owned ? 'POSIADANE' : formatShopPrice(item.pricePln, item.currency));
    const statusCls = equipped ? 'is-equipped' : (owned ? 'is-owned' : 'is-price');
    return `
      <button type="button" class="shop-item-card${selected ? ' selected' : ''}${equipped ? ' equipped' : ''}" data-shop-item="${item.id}" style="--shop-accent:${item.accentColor};--shop-spot:${item.spotlightColor};">
        <div class="shop-card-top">
          <span class="shop-rarity-inline"><span class="shop-rarity-dot"></span>${item.badgeText}</span>
          <span class="shop-slot-label">${item.shortSlotLabel}</span>
        </div>
        <div class="shop-card-art">
          ${getItemArtworkSvg(item.iconType)}
        </div>
        <div class="shop-card-footer">
          <span class="shop-card-name">${item.name}</span>
          <span class="shop-card-status ${statusCls}">${statusText}</span>
        </div>
      </button>
    `;
  }).join('');

  let ctaLabel = `KUP — ${formatShopPrice(selectedItem.pricePln, selectedItem.currency)}`;
  if (selectedEquipped) {
    ctaLabel = 'ZAŁOŻONO';
  } else if (selectedOwned) {
    ctaLabel = 'ZAŁÓŻ';
  }

  const ctaClass = selectedEquipped ? 'shop-cta-btn is-equipped' : (selectedOwned ? 'shop-cta-btn is-owned' : 'shop-cta-btn is-primary');
  const statusBanner = shopState.checkoutMessage
    ? `<div class="shop-status-toast status-${shopState.checkoutStatus}">${shopState.checkoutMessage}</div>`
    : '';

  root.innerHTML = `
    <div class="shop-shell">
      <header class="shop-header">
        <div class="shop-title-group">
          <h2 class="shop-title">SKLEP</h2>
          <span class="shop-subtitle">WYPOSAŻENIE LEGENDARNE</span>
        </div>
        <div class="shop-header-meta">
          <span class="shop-owned-pill">POSIADANE: ${ownedCount} / ${totalCount}</span>
          <button type="button" class="shop-back-btn" id="shop-close-btn">POWRÓT</button>
        </div>
      </header>

      <div class="shop-body">
        <section class="shop-catalog-col">
          <div class="shop-cats-bar" id="shop-cats-bar">${tabsHtml}</div>
          <div class="shop-cards-grid" id="shop-cards-grid">${cardsHtml}</div>
        </section>

        <aside class="shop-detail-col" style="--shop-accent:${selectedItem.accentColor};--shop-spot:${selectedItem.spotlightColor};">
          <div class="shop-detail-top">
            <span class="shop-rarity-inline"><span class="shop-rarity-dot"></span>${selectedItem.badgeText}</span>
            <span class="shop-slot-label">${selectedItem.mobilityLabel}</span>
          </div>
          <div class="shop-detail-stage">
            <canvas id="shop-preview-canvas" width="320" height="220"></canvas>
          </div>
          <div class="shop-detail-info">
            <h3 class="shop-detail-name">${selectedItem.name}</h3>
            <p class="shop-detail-desc">${selectedItem.description}</p>
            <div class="shop-detail-specs">
              <div class="shop-spec-cell">
                <span class="shop-spec-lbl">KATEGORIA</span>
                <span class="shop-spec-val">${selectedItem.categoryLabel}</span>
              </div>
              <div class="shop-spec-cell">
                <span class="shop-spec-lbl">CENA</span>
                <span class="shop-spec-val ${selectedOwned ? 'is-owned' : 'is-gold'}">${selectedOwned ? 'POSIADANE' : formatShopPrice(selectedItem.pricePln, selectedItem.currency)}</span>
              </div>
            </div>
            ${statusBanner}
            <button type="button" class="${ctaClass}" id="shop-primary-cta" data-item-id="${selectedItem.id}">
              ${ctaLabel}
            </button>
            <div class="shop-cosmetic-note">Przedmiot wyłącznie kosmetyczny — brak przewagi w walce.</div>
          </div>
        </aside>
      </div>
    </div>
  `;

  // Start zywego podgladu operatora z zalozonym wybranym przedmiotem
  const previewCanvas = root.querySelector('#shop-preview-canvas');
  if (previewCanvas) {
    startShopPreviewLoop(previewCanvas, selectedItem);
  }

  // Podpiecie zdarzen
  const closeBtn = root.querySelector('#shop-close-btn');
  if (closeBtn) {
    closeBtn.addEventListener('mouseenter', () => playUiHover());
    closeBtn.addEventListener('click', closeShopScreen);
  }

  root.querySelectorAll('[data-shop-cat]').forEach((btn) => {
    btn.addEventListener('mouseenter', () => playUiHover());
    btn.addEventListener('click', () => {
      playUiClick();
      shopState.activeCategory = btn.getAttribute('data-shop-cat') || 'ALL';
      shopState.checkoutMessage = '';
      renderShopUI();
    });
  });

  root.querySelectorAll('[data-shop-item]').forEach((btn) => {
    btn.addEventListener('mouseenter', () => playUiHover());
    btn.addEventListener('click', () => {
      playUiClick();
      shopState.selectedItemId = btn.getAttribute('data-shop-item') || SHOP_CATALOG[0].id;
      shopState.checkoutMessage = '';
      renderShopUI();
    });
  });

  const ctaBtn = root.querySelector('#shop-primary-cta');
  if (ctaBtn) {
    ctaBtn.addEventListener('mouseenter', () => playUiHover());
    ctaBtn.addEventListener('click', async () => {
      playUiClick();
      const id = ctaBtn.getAttribute('data-item-id');
      if (!id) return;
      if (isItemOwned(id)) {
        const wasEq = isItemEquipped(id);
        toggleEquipShopItem(id);
        syncShopCosmeticsToPlayer();
        shopState.checkoutStatus = 'success';
        shopState.checkoutMessage = wasEq
          ? `Zdjęto: ${selectedItem.name}.`
          : `Założono: ${selectedItem.name}.`;
        renderShopUI();
        return;
      }
      ctaBtn.disabled = true;
      await requestPurchase(id);
      syncShopCosmeticsToPlayer();
      renderShopUI();
    });
  }
}
