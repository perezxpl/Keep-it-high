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

function getItemArtworkSvg(iconType, uidPrefix = 'c') {
  const gA = `${uidPrefix}_a`;
  const gB = `${uidPrefix}_b`;
  if (iconType === 'angel_wings') {
    return (
      `<svg class="shop-item-svg" viewBox="0 0 160 112" width="128" height="90" aria-hidden="true">` +
      `<defs>` +
      `<linearGradient id="${gA}" x1="0%" y1="0%" x2="100%" y2="100%">` +
      `<stop offset="0%" stop-color="#fffdf5"/><stop offset="55%" stop-color="#f5ecd4"/><stop offset="100%" stop-color="#c9b480"/>` +
      `</linearGradient>` +
      `<linearGradient id="${gB}" x1="0%" y1="0%" x2="0%" y2="100%">` +
      `<stop offset="0%" stop-color="#fef08a"/><stop offset="100%" stop-color="#c58f1a"/>` +
      `</linearGradient>` +
      `</defs>` +
      // Tylna warstwa pior (glebia)
      `<path d="M74 58 L30 22 L42 40 L16 38 L38 56 L22 68 L48 70 L38 86 L74 68 Z" fill="#b9aa85" opacity="0.65"/>` +
      `<path d="M86 58 L130 22 L118 40 L144 38 L122 56 L138 68 L112 70 L122 86 L86 68 Z" fill="#b9aa85" opacity="0.65"/>` +
      // Przednie ostre piora
      `<path d="M76 54 L14 14 L34 36 L8 42 L34 54 L18 68 L48 68 L36 88 L76 66 Z" fill="url(#${gA})" stroke="#7c6c47" stroke-width="1.3" stroke-linejoin="round"/>` +
      `<path d="M84 54 L146 14 L126 36 L152 42 L126 54 L142 68 L112 68 L124 88 L84 66 Z" fill="url(#${gA})" stroke="#7c6c47" stroke-width="1.3" stroke-linejoin="round"/>` +
      // Zlote piora prowadzace
      `<path d="M75 50 L20 18 L28 28 L72 56 Z" fill="url(#${gB})"/>` +
      `<path d="M85 50 L140 18 L132 28 L88 56 Z" fill="url(#${gB})"/>` +
      // Rdzen mocowania
      `<polygon points="80,40 89,52 80,74 71,52" fill="url(#${gB})" stroke="#6b4f10" stroke-width="1.2"/>` +
      `<polygon points="80,45 84,52 80,64 76,52" fill="#fffdf5"/>` +
      `</svg>`
    );
  }
  if (iconType === 'obsidian_cyber_wings') {
    return (
      `<svg class="shop-item-svg" viewBox="0 0 160 112" width="128" height="90" aria-hidden="true">` +
      `<defs>` +
      `<linearGradient id="${gA}" x1="0%" y1="0%" x2="100%" y2="100%">` +
      `<stop offset="0%" stop-color="#323949"/><stop offset="45%" stop-color="#171b24"/><stop offset="100%" stop-color="#0b0d12"/>` +
      `</linearGradient>` +
      `<linearGradient id="${gB}" x1="0%" y1="0%" x2="100%" y2="0%">` +
      `<stop offset="0%" stop-color="#ff3d00"/><stop offset="55%" stop-color="#ff8a00"/><stop offset="100%" stop-color="#ffd15c"/>` +
      `</linearGradient>` +
      `</defs>` +
      // Segmentowane ostrza obsydianu
      `<polygon points="74,56 12,18 28,40 6,52 38,60 22,82 56,66 74,74" fill="url(#${gA})" stroke="#4c566a" stroke-width="1.3" stroke-linejoin="round"/>` +
      `<polygon points="86,56 148,18 132,40 154,52 122,60 138,82 104,66 86,74" fill="url(#${gA})" stroke="#4c566a" stroke-width="1.3" stroke-linejoin="round"/>` +
      // Energetyczne zyly bursztynowe
      `<polygon points="22,27 68,52 64,56 18,30" fill="url(#${gB})"/>` +
      `<polygon points="14,51 64,56 62,60 16,55" fill="url(#${gB})"/>` +
      `<polygon points="30,74 66,60 68,64 34,78" fill="#ff5c18"/>` +
      `<polygon points="138,27 92,52 96,56 142,30" fill="url(#${gB})"/>` +
      `<polygon points="146,51 96,56 98,60 144,55" fill="url(#${gB})"/>` +
      `<polygon points="130,74 94,60 92,64 126,78" fill="#ff5c18"/>` +
      // Centralny reaktor
      `<polygon points="80,36 90,50 80,78 70,50" fill="#1e2430" stroke="#ff8a00" stroke-width="1.5"/>` +
      `<polygon points="80,44 84,52 80,68 76,52" fill="#ffd15c"/>` +
      `</svg>`
    );
  }
  if (iconType === 'hermes_boots') {
    return (
      `<svg class="shop-item-svg" viewBox="0 0 160 112" width="128" height="90" aria-hidden="true">` +
      `<defs>` +
      `<linearGradient id="${gA}" x1="0%" y1="0%" x2="0%" y2="100%">` +
      `<stop offset="0%" stop-color="#333c4d"/><stop offset="55%" stop-color="#171b24"/><stop offset="100%" stop-color="#0d1016"/>` +
      `</linearGradient>` +
      `<linearGradient id="${gB}" x1="0%" y1="0%" x2="100%" y2="100%">` +
      `<stop offset="0%" stop-color="#fff4bf"/><stop offset="50%" stop-color="#f5c451"/><stop offset="100%" stop-color="#b4750d"/>` +
      `</linearGradient>` +
      `</defs>` +
      // Smuga predkosci
      `<polygon points="14,76 58,70 58,82" fill="#f5c451" opacity="0.45"/>` +
      `<polygon points="26,86 64,82 64,88" fill="#ff8a00" opacity="0.55"/>` +
      // Skrzydlo przy kostce
      `<path d="M70 46 L26 20 L40 38 L18 44 L44 54 L30 66 L70 58 Z" fill="url(#${gB})" stroke="#7c4f0a" stroke-width="1.3" stroke-linejoin="round"/>` +
      // Opancerzony but bojowy
      `<path d="M68 22 H96 V58 L124 68 Q134 72 134 84 H60 V58 L68 46 Z" fill="url(#${gA})" stroke="#f5c451" stroke-width="1.8" stroke-linejoin="round"/>` +
      // Zlote klamry i podeszwa
      `<rect x="70" y="34" width="24" height="5" fill="url(#${gB})"/>` +
      `<rect x="70" y="46" width="24" height="5" fill="url(#${gB})"/>` +
      `<rect x="60" y="80" width="74" height="8" fill="url(#${gB})" stroke="#6b4407" stroke-width="1"/>` +
      `<polygon points="104,68 122,74 118,80 100,74" fill="#2c3547"/>` +
      `</svg>`
    );
  }
  return (
    `<svg class="shop-item-svg" viewBox="0 0 160 112" width="128" height="90" aria-hidden="true">` +
    `<defs>` +
    `<linearGradient id="${gA}" x1="0%" y1="100%" x2="0%" y2="0%">` +
    `<stop offset="0%" stop-color="#c2410c"/><stop offset="48%" stop-color="#ff7614"/><stop offset="100%" stop-color="#facc15"/>` +
    `</linearGradient>` +
    `<linearGradient id="${gB}" x1="0%" y1="100%" x2="0%" y2="0%">` +
    `<stop offset="0%" stop-color="#ff9d2e"/><stop offset="100%" stop-color="#fffbeb"/>` +
    `</linearGradient>` +
    `</defs>` +
    // Zewnetrzne wiry ognia
    `<path d="M80 10 C104 34, 126 52, 114 82 C104 98, 92 102, 80 102 C68 102, 56 98, 46 82 C34 52, 56 34, 80 10 Z" fill="url(#${gA})"/>` +
    `<path d="M44 74 C36 54, 42 40, 52 28 C52 42, 58 50, 62 62 Z" fill="#ff5c18" opacity="0.8"/>` +
    `<path d="M116 74 C124 54, 118 40, 108 28 C108 42, 102 50, 98 62 Z" fill="#ff5c18" opacity="0.8"/>` +
    // Jasny rdzen
    `<path d="M80 30 C94 48, 102 62, 96 80 C92 92, 86 96, 80 96 C74 96, 68 92, 64 80 C58 62, 66 48, 80 30 Z" fill="url(#${gB})"/>` +
    `<path d="M80 54 C87 64, 90 72, 87 82 C85 88, 82 90, 80 90 C78 90, 75 88, 73 82 C70 72, 73 64, 80 54 Z" fill="#ffffff"/>` +
    // Iskry
    `<polygon points="34,42 38,38 42,42 38,46" fill="#facc15"/>` +
    `<polygon points="122,36 126,31 130,36 126,41" fill="#fde68a"/>` +
    `<polygon points="116,66 119,63 122,66 119,69" fill="#ff7614"/>` +
    `<polygon points="44,24 47,21 50,24 47,27" fill="#fef08a"/>` +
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

  const floorY = Math.round(cssH * 0.87);
  const scale = Math.max(0.82, Math.min(2.15, (cssH * 0.68) / 88, (cssW * 0.68) / 92));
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

  const cardsHtml = filteredItems.map((item, idx) => {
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
          ${getItemArtworkSvg(item.iconType, `card_${idx}`)}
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
