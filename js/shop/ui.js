// =========================================================================
// JS/SHOP/UI.JS - SKLEP LEGENDARNY, ZESTAWY (BUNDLES) I ZYWA PRZYMIERZALNIA
// Obsluguje pojedyncze przedmioty, Zestaw Archaniola (1-click equip),
// Aureole Archaniola, 3 efekty eliminacji (Kill FX) oraz Zlote Smugi.
// ZERO emotikonow, ZERO backdrop-filter, ZERO ciezkich cieni
// =========================================================================

import { playUiClick, playUiHover } from '../audio/index.js';
import { drawPlayer, getLocalPlayerCustomVisuals } from '../player/renderer.js';
import { preloadLegendaryCosmeticSprites } from '../player/renderer/legendaryCosmetics.js';
import { drawKillFxPreviewDemo } from '../player/renderer/killEffects.js';
import { CLASSES } from '../classes/index.js';
import { WEAPONS } from '../weapons/transform.js';
import {
  SHOP_CATALOG,
  SHOP_BUNDLES,
  SHOP_CATEGORIES,
  getShopEntryById,
  getBundleItems,
  getShopItemsByCategory,
  formatShopPrice
} from './catalog.js';
import {
  shopState,
  isItemOwned,
  isBundleOwned,
  getBundleOwnedCount,
  isItemEquipped,
  isBundleFullyEquipped,
  equipShopBundle,
  toggleEquipShopItem,
  syncShopCosmeticsToPlayer
} from './state.js';
import { requestPurchase } from './service.js';

const previewRuntime = {
  rafId: null,
  dummy: null,
  canvas: null,
  lastItemId: null
};

// Pre-alokowane drobiny podgladu w przymierzalni (zero alokacji per frame)
const PREVIEW_PARTICLES = [];
for (let i = 0; i < 22; i++) {
  PREVIEW_PARTICLES.push({
    phase: i / 22,
    xOff: Math.sin(i * 2.35) * 34,
    speed: 0.48 + (i % 5) * 0.13,
    size: 3.2 + (i % 3) * 1.4,
    rotDir: (i % 2 === 0) ? 1 : -1
  });
}

function getItemArtworkHtml(item) {
  if (!item || !item.iconUrl) return '';
  return `<img class="shop-item-img" src="${item.iconUrl}" alt="${item.name}" loading="eager" decoding="async" draggable="false" />`;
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
    jetFuel: 144,
    jetMax: 144,
    isJetpacking: false,
    hasJetpack: true,
    hasRocketBoots: false,
    equipment: { jetpack: true, rocketBoots: false },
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
    aimAngle: 0.04,
    aimX: 160,
    aimY: -44,
    rocketBoots: { dashing: false, isKeyCharging: false, isTouchCharging: false },
    pose: { initialized: false }
  };
  return previewRuntime.dummy;
}

function drawGoldenTracersDemo(ctx, startX, startY, cssW, nowSec) {
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  const span = Math.max(90, cssW - startX - 18);
  for (let i = 0; i < 3; i++) {
    const p = (nowSec * 2.1 + i * 0.33) % 1;
    const tipX = startX + p * span;
    const tipY = startY + (i - 1) * 4 + Math.sin(i * 2.1) * 2;
    const len = 56;
    const tailX = Math.max(startX - 8, tipX - len);
    const fade = Math.sin(p * Math.PI);

    // Zlota smuga powietrza
    ctx.globalAlpha = fade * 0.48;
    ctx.strokeStyle = '#facc15';
    ctx.lineWidth = 2.0;
    ctx.beginPath();
    ctx.moveTo(Math.max(startX - 12, tipX - len * 1.45), tipY);
    ctx.lineTo(tipX, tipY);
    ctx.stroke();

    // Igla pocisku
    ctx.globalAlpha = fade * 0.96;
    ctx.fillStyle = '#f5c451';
    ctx.beginPath();
    ctx.moveTo(tipX, tipY);
    ctx.lineTo(tipX - 12, tipY - 2.6);
    ctx.lineTo(tailX, tipY);
    ctx.lineTo(tipX - 12, tipY + 2.6);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = '#fffdf2';
    ctx.beginPath();
    ctx.moveTo(tipX, tipY);
    ctx.lineTo(tipX - 9, tipY - 1.2);
    ctx.lineTo(tipX - 30, tipY);
    ctx.lineTo(tipX - 9, tipY + 1.2);
    ctx.closePath();
    ctx.fill();

    // Blysk 4-ramienny na grocie
    const gs = 5.0;
    ctx.fillStyle = '#fffbeb';
    ctx.beginPath();
    ctx.moveTo(tipX, tipY - gs);
    ctx.lineTo(tipX + 1.4, tipY - 1.4);
    ctx.lineTo(tipX + gs, tipY);
    ctx.lineTo(tipX + 1.4, tipY + 1.4);
    ctx.lineTo(tipX, tipY + gs);
    ctx.lineTo(tipX - 1.4, tipY + 1.4);
    ctx.lineTo(tipX - gs, tipY);
    ctx.lineTo(tipX - 1.4, tipY - 1.4);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();
}

function drawPreviewAmbientFx(ctx, entry, pivotX, floorY, cssW, cssH, scale, nowSec) {
  const isBundle = !!entry.isBundle;
  const isAngel = entry.id === 'angel_wings' || isBundle;
  const isObsidian = entry.id === 'obsidian_cyber_wings';
  const isPhoenix = entry.id === 'phoenix_trail';
  const isHermes = entry.id === 'hermes_boots';
  const isKillFx = entry.category === 'KILL_FX';
  const isTracers = entry.id === 'golden_tracers' || isBundle;

  ctx.save();
  if (isKillFx) {
    drawKillFxPreviewDemo(ctx, entry.id, pivotX, floorY - cssH * 0.36, nowSec);
  }
  if (isBundle) {
    // Delikatny pokaz Spopielenia po prawej stronie kadru zestawu
    drawKillFxPreviewDemo(ctx, 'killfx_solar', cssW * 0.80, floorY - cssH * 0.36, nowSec);
  }
  if (isTracers) {
    const muzzleX = pivotX + 34 * Math.min(1.3, scale * 0.65);
    const muzzleY = floorY - 46 * scale;
    drawGoldenTracersDemo(ctx, muzzleX, muzzleY, cssW, nowSec);
  }

  if (isPhoenix) {
    ctx.globalCompositeOperation = 'lighter';
    for (let r = 0; r < 2; r++) {
      const rp = (nowSec * 0.85 + r * 0.5) % 1;
      const rx = (22 + rp * 34) * Math.min(1.25, scale * 0.65);
      const ry = 4.5 + rp * 5.0;
      ctx.globalAlpha = (1 - rp) * 0.48;
      ctx.strokeStyle = r === 0 ? '#ff7614' : '#facc15';
      ctx.lineWidth = 1.8 - rp * 0.9;
      ctx.beginPath();
      ctx.ellipse(pivotX, floorY, rx, ry, 0, 0, Math.PI * 2);
      ctx.stroke();
    }
    for (let i = 0; i < PREVIEW_PARTICLES.length; i++) {
      const e = PREVIEW_PARTICLES[i];
      const p = (nowSec * e.speed + e.phase) % 1;
      const ex = pivotX + e.xOff * 0.95 + Math.sin(nowSec * 4.5 + i) * 9;
      const ey = floorY - p * (cssH * 0.78);
      const fade = Math.sin(p * Math.PI);
      const sz = e.size * (0.65 + (1 - p) * 0.65);

      ctx.globalAlpha = fade * 0.82;
      if (i % 3 === 0) {
        ctx.save();
        ctx.translate(ex, ey);
        ctx.rotate(nowSec * 2.2 * e.rotDir + i);
        ctx.fillStyle = '#facc15';
        ctx.beginPath();
        ctx.moveTo(-sz * 1.4, 0);
        ctx.quadraticCurveTo(0, -sz * 0.6, sz * 1.4, 0);
        ctx.quadraticCurveTo(0, sz * 0.6, -sz * 1.4, 0);
        ctx.closePath();
        ctx.fill();
        ctx.restore();
      } else {
        ctx.fillStyle = (i % 2 === 0) ? '#ff5c18' : '#ff8a00';
        ctx.beginPath();
        ctx.moveTo(ex, ey - sz * 1.6);
        ctx.quadraticCurveTo(ex + sz * 0.85, ey, ex, ey + sz * 0.85);
        ctx.quadraticCurveTo(ex - sz * 0.85, ey, ex, ey - sz * 1.6);
        ctx.closePath();
        ctx.fill();

        ctx.fillStyle = '#fffbeb';
        ctx.beginPath();
        ctx.moveTo(ex, ey - sz * 0.75);
        ctx.lineTo(ex + sz * 0.35, ey + sz * 0.2);
        ctx.lineTo(ex, ey + sz * 0.45);
        ctx.lineTo(ex - sz * 0.35, ey + sz * 0.2);
        ctx.closePath();
        ctx.fill();
      }
    }
  } else if (isAngel || isObsidian) {
    const ringP = (nowSec * 1.15) % 1;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = (1 - ringP) * 0.45;
    ctx.strokeStyle = isAngel ? '#f5c451' : '#ff5c18';
    ctx.lineWidth = 1.8 - ringP * 1.0;
    ctx.beginPath();
    ctx.ellipse(pivotX - 10, floorY - 6, (22 + ringP * 38) * Math.min(1.25, scale * 0.65), 5 + ringP * 5, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();

    const count = 14;
    for (let i = 0; i < count; i++) {
      const e = PREVIEW_PARTICLES[i];
      const p = (nowSec * (e.speed * 0.8) + e.phase) % 1;
      const ex = pivotX - 28 * Math.min(1.4, scale * 0.7) + e.xOff * 0.85 + Math.sin(nowSec * 3.4 + i) * 9;
      const ey = floorY - cssH * (0.14 + (1 - p) * 0.58);
      const fade = Math.sin(p * Math.PI);

      if (isAngel) {
        if (i % 2 === 0) {
          ctx.globalCompositeOperation = 'source-over';
          ctx.globalAlpha = fade * 0.92;
          ctx.save();
          ctx.translate(ex, ey);
          ctx.rotate(Math.sin(nowSec * 5.2 + i) * 0.65);
          const sz = e.size * 1.1;
          ctx.fillStyle = (i % 4 === 0) ? '#f5c451' : '#faf6ec';
          ctx.strokeStyle = '#222733';
          ctx.lineWidth = 0.6;
          ctx.beginPath();
          ctx.moveTo(-sz * 1.35, 0.2);
          ctx.quadraticCurveTo(0, -sz * 0.62, sz * 1.35, -0.2);
          ctx.quadraticCurveTo(0, sz * 0.55, -sz * 1.35, 0.2);
          ctx.closePath();
          ctx.fill();
          ctx.stroke();
          ctx.restore();
        } else {
          ctx.globalCompositeOperation = 'lighter';
          const twinkle = 0.65 + 0.35 * Math.sin(nowSec * 14 + i);
          const sz = e.size * 0.82 * twinkle;
          ctx.globalAlpha = fade * 0.9;
          ctx.fillStyle = (i % 3 === 0) ? '#fffbeb' : '#f5c451';
          ctx.beginPath();
          ctx.moveTo(ex, ey - sz * 1.4);
          ctx.lineTo(ex + sz * 0.35, ey - sz * 0.35);
          ctx.lineTo(ex + sz * 1.4, ey);
          ctx.lineTo(ex + sz * 0.35, ey + sz * 0.35);
          ctx.lineTo(ex, ey + sz * 1.4);
          ctx.lineTo(ex - sz * 0.35, ey + sz * 0.35);
          ctx.lineTo(ex - sz * 1.4, ey);
          ctx.lineTo(ex - sz * 0.35, ey - sz * 0.35);
          ctx.closePath();
          ctx.fill();
        }
      } else {
        if (i % 3 === 0) {
          ctx.globalCompositeOperation = 'source-over';
          ctx.globalAlpha = fade * 0.9;
          ctx.save();
          ctx.translate(ex, ey);
          ctx.rotate(nowSec * 3.8 * e.rotDir + i);
          const sz = e.size * 0.95;
          ctx.fillStyle = '#161b26';
          ctx.strokeStyle = '#ff8a00';
          ctx.lineWidth = 0.9;
          ctx.beginPath();
          ctx.moveTo(-sz, -sz * 0.35);
          ctx.lineTo(sz * 0.2, -sz * 0.65);
          ctx.lineTo(sz, sz * 0.15);
          ctx.lineTo(-sz * 0.3, sz * 0.65);
          ctx.closePath();
          ctx.fill();
          ctx.stroke();
          ctx.restore();
        } else {
          ctx.globalCompositeOperation = 'lighter';
          ctx.globalAlpha = fade * 0.92;
          ctx.save();
          ctx.translate(ex, ey);
          ctx.rotate(2.35);
          const len = e.size * 1.9;
          ctx.fillStyle = (i % 2 === 0) ? '#ff5c18' : '#facc15';
          ctx.beginPath();
          ctx.moveTo(len, 0);
          ctx.lineTo(-len * 0.8, -1.5);
          ctx.lineTo(-len, 0);
          ctx.lineTo(-len * 0.8, 1.5);
          ctx.closePath();
          ctx.fill();
          ctx.restore();
        }
      }
    }
  } else if (isHermes) {
    ctx.globalCompositeOperation = 'lighter';
    for (let i = 0; i < 6; i++) {
      const p = (nowSec * 1.8 + i * 0.17) % 1;
      const lx = pivotX - 8 - p * 95;
      const ly = floorY - 6 - (i % 3) * 11;
      ctx.globalAlpha = (1 - p) * 0.58;
      ctx.fillStyle = (i % 2 === 0) ? '#f5c451' : '#fff3c4';
      ctx.fillRect(lx - 18, ly, 22 * (1 - p * 0.4), 1.6);
    }
  }
  ctx.restore();
}

function drawPreviewFrame(canvas, entry) {
  if (!canvas || !entry || typeof canvas.getContext !== 'function') return;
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

  const isBundle = !!entry.isBundle;
  const isWingItem = (entry.id === 'angel_wings' || entry.id === 'obsidian_cyber_wings' || isBundle);
  const isHermes = (entry.id === 'hermes_boots');
  const isPhoenix = (entry.id === 'phoenix_trail');
  const isHalo = (entry.id === 'archangel_halo' || isBundle);
  const isTracers = (entry.id === 'golden_tracers' || isBundle);
  const isKillFx = (entry.category === 'KILL_FX');

  const floorY = Math.round(cssH * (isWingItem || isHalo ? 0.90 : 0.88));
  const baseScale = Math.max(0.72, Math.min(2.05, (cssH * 0.62) / 88, (cssW * 0.64) / 92));
  const scale = isHermes ? Math.min(2.22, baseScale * 1.08) : (entry.id === 'archangel_halo' ? Math.min(2.12, baseScale * 1.04) : baseScale);
  const pivotX = cssW * (isBundle ? 0.44 : (isTracers ? 0.34 : (isWingItem ? 0.59 : (isHermes ? 0.54 : 0.50))));
  const nowSec = (typeof performance !== 'undefined' ? performance.now() : Date.now()) * 0.001;

  // Podest swietlny pod stopami operatora
  ctx.strokeStyle = entry.accentColor;
  ctx.globalAlpha = 0.55;
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.ellipse(pivotX, floorY, 34 * Math.min(1.3, scale * 0.65), 6.5, 0, 0, Math.PI * 2);
  ctx.stroke();

  ctx.globalAlpha = 0.16;
  ctx.fillStyle = entry.accentColor;
  ctx.beginPath();
  ctx.ellipse(pivotX, floorY, 28 * Math.min(1.3, scale * 0.65), 5.0, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.globalAlpha = 1;

  // Konfiguracja manekina operatora w przymierzalni
  const dummy = ensurePreviewDummy();
  const baseVis = (typeof getLocalPlayerCustomVisuals === 'function' ? getLocalPlayerCustomVisuals() : {}) || {};
  const wingSkin = isBundle ? 'angel_wings' : ((entry.id === 'angel_wings' || entry.id === 'obsidian_cyber_wings') ? entry.id : null);

  dummy.gender = (typeof window !== 'undefined' && window.player?.gender) || baseVis.gender || 'male';
  dummy.facing = 1;
  dummy.yaw = 0;
  dummy.onGround = !isWingItem;
  dummy.isJumping = isWingItem;
  dummy.isJetpacking = isWingItem;
  dummy.vy = isWingItem ? (Math.cos(nowSec * 3.8) * 2.2 - 1.2) : 0;
  dummy.vx = isHermes ? 3.2 : 0;
  dummy.hasJetpack = isWingItem || isPhoenix;
  dummy.hasRocketBoots = isHermes;
  dummy.equipment.jetpack = isWingItem || isPhoenix;
  dummy.equipment.rocketBoots = isHermes;
  dummy.rocketBoots.dashing = isHermes && (Math.sin(nowSec * 3.0) > -0.25);
  dummy.rocketBoots.isKeyCharging = isHermes && !dummy.rocketBoots.dashing;
  dummy.currentWeapon = isTracers ? (WEAPONS?.AK47 || null) : null;
  dummy.isHolstered = !isTracers;
  dummy.holsterWeight = isTracers ? 0.0 : 1.0;
  dummy.customVisuals = {
    ...baseVis,
    gender: dummy.gender,
    hasVest: false,
    hasHelmet: false,
    hasRocketBoots: isHermes,
    jetpackColor: isPhoenix ? '#f97316' : (baseVis.jetpackColor || '#00e5ff'),
    jetpackSkin: wingSkin,
    bootsSkin: isHermes ? 'hermes_boots' : null,
    trailEffect: isPhoenix ? 'phoenix_trail' : null,
    headSkin: isHalo ? 'archangel_halo' : null,
    killFxSkin: isKillFx ? entry.id : (isBundle ? 'killfx_solar' : null),
    tracerSkin: isTracers ? 'golden_tracers' : null
  };
  dummy._visualsDirty = true;

  const bobY = isWingItem ? (Math.sin(nowSec * 3.8) * 3.0 - 3.0) : 0;

  ctx.save();
  ctx.translate(pivotX, floorY + bobY);
  ctx.scale(scale, scale);
  if (isKillFx) ctx.globalAlpha = 0.85;
  drawPlayer(ctx, 0, dummy);
  ctx.restore();

  drawPreviewAmbientFx(ctx, entry, pivotX, floorY, cssW, cssH, scale, nowSec);

  ctx.restore();
}

function startShopPreviewLoop(canvas, entry) {
  stopShopPreviewLoop();
  if (!canvas || !entry || typeof requestAnimationFrame !== 'function') return;
  previewRuntime.canvas = canvas;
  previewRuntime.lastItemId = entry.id;
  preloadLegendaryCosmeticSprites();

  const tick = () => {
    if (!shopState.isOpen || previewRuntime.canvas !== canvas || !canvas.isConnected) {
      previewRuntime.rafId = null;
      return;
    }
    const activeEntry = getShopEntryById(shopState.selectedItemId) || entry;
    drawPreviewFrame(canvas, activeEntry);
    previewRuntime.rafId = requestAnimationFrame(tick);
  };
  drawPreviewFrame(canvas, entry);
  previewRuntime.rafId = requestAnimationFrame(tick);
}

function renderBundleCardHtml(bundle, selected) {
  const ownedAll = isBundleOwned(bundle.id);
  const ownedPartial = getBundleOwnedCount(bundle.id);
  const equippedAll = isBundleFullyEquipped(bundle.id);
  const items = getBundleItems(bundle.id);
  const statusText = equippedAll
    ? 'ZESTAW ZAŁOŻONY'
    : (ownedAll ? 'POSIADANE' : formatShopPrice(bundle.pricePln, bundle.currency));
  const statusCls = equippedAll ? 'is-equipped' : (ownedAll ? 'is-owned' : 'is-price');
  const chipsHtml = items.map((it) => {
    const owned = isItemOwned(it.id);
    return `<span class="shop-bundle-chip${owned ? ' is-owned' : ''}">${it.name}</span>`;
  }).join('');

  return `
    <button type="button" class="shop-item-card shop-bundle-card${selected ? ' selected' : ''}${equippedAll ? ' equipped' : ''}" data-shop-item="${bundle.id}" style="--shop-accent:${bundle.accentColor};--shop-spot:${bundle.spotlightColor};">
      <div class="shop-card-top">
        <span class="shop-rarity-inline"><span class="shop-rarity-dot"></span>${bundle.badgeText}</span>
        <span class="shop-bundle-badges">
          <span class="shop-discount-tag">${bundle.discountLabel}</span>
          <span class="shop-slot-label">${ownedAll ? 'KOMPLET' : `${ownedPartial} / ${items.length}`}</span>
        </span>
      </div>
      <div class="shop-bundle-body">
        <div class="shop-bundle-art">${getItemArtworkHtml(bundle)}</div>
        <div class="shop-bundle-meta">
          <div class="shop-bundle-title">${bundle.name}</div>
          <div class="shop-bundle-chips">${chipsHtml}</div>
        </div>
      </div>
      <div class="shop-card-footer">
        <span class="shop-card-name">${bundle.mobilityLabel}</span>
        <span class="shop-bundle-price-wrap">
          ${ownedAll ? '' : `<span class="shop-old-price">${formatShopPrice(bundle.regularPricePln, bundle.currency)}</span>`}
          <span class="shop-card-status ${statusCls}">${statusText}</span>
        </span>
      </div>
    </button>
  `;
}

export function renderShopUI() {
  const root = getShopContainer();
  if (!root) return;
  preloadLegendaryCosmeticSprites();

  const filteredEntries = getShopItemsByCategory(shopState.activeCategory);
  let selectedEntry = getShopEntryById(shopState.selectedItemId);
  if (!selectedEntry || !filteredEntries.some((i) => i.id === selectedEntry.id)) {
    selectedEntry = filteredEntries[0] || SHOP_BUNDLES[0] || SHOP_CATALOG[0];
    shopState.selectedItemId = selectedEntry.id;
  }

  const ownedCount = shopState.ownedIds.length;
  const totalCount = SHOP_CATALOG.length;
  const isSelectedBundle = !!selectedEntry.isBundle;
  const selectedOwned = isItemOwned(selectedEntry.id);
  const selectedEquipped = isItemEquipped(selectedEntry.id);

  const tabsHtml = SHOP_CATEGORIES.map((cat) => {
    const active = shopState.activeCategory === cat.id ? ' active' : '';
    return `<button type="button" class="shop-cat-btn${active}" data-shop-cat="${cat.id}">${cat.label}</button>`;
  }).join('');

  const cardsHtml = filteredEntries.map((entry) => {
    const selected = entry.id === selectedEntry.id;
    if (entry.isBundle) {
      return renderBundleCardHtml(entry, selected);
    }
    const owned = isItemOwned(entry.id);
    const equipped = isItemEquipped(entry.id);
    const statusText = equipped ? 'ZAŁOŻONO' : (owned ? 'POSIADANE' : formatShopPrice(entry.pricePln, entry.currency));
    const statusCls = equipped ? 'is-equipped' : (owned ? 'is-owned' : 'is-price');
    return `
      <button type="button" class="shop-item-card${selected ? ' selected' : ''}${equipped ? ' equipped' : ''}" data-shop-item="${entry.id}" style="--shop-accent:${entry.accentColor};--shop-spot:${entry.spotlightColor};">
        <div class="shop-card-top">
          <span class="shop-rarity-inline"><span class="shop-rarity-dot"></span>${entry.badgeText}</span>
          <span class="shop-slot-label">${entry.shortSlotLabel}</span>
        </div>
        <div class="shop-card-art">
          ${getItemArtworkHtml(entry)}
        </div>
        <div class="shop-card-footer">
          <span class="shop-card-name">${entry.name}</span>
          <span class="shop-card-status ${statusCls}">${statusText}</span>
        </div>
      </button>
    `;
  }).join('');

  let ctaLabel;
  if (isSelectedBundle) {
    if (selectedEquipped) ctaLabel = 'ZESTAW ZAŁOŻONY';
    else if (selectedOwned) ctaLabel = 'ZAŁÓŻ CAŁY ZESTAW';
    else ctaLabel = `KUP ZESTAW — ${formatShopPrice(selectedEntry.pricePln, selectedEntry.currency)}`;
  } else {
    if (selectedEquipped) ctaLabel = 'ZAŁOŻONO';
    else if (selectedOwned) ctaLabel = 'ZAŁÓŻ';
    else ctaLabel = `KUP — ${formatShopPrice(selectedEntry.pricePln, selectedEntry.currency)}`;
  }

  const ctaClass = selectedEquipped ? 'shop-cta-btn is-equipped' : (selectedOwned ? 'shop-cta-btn is-owned' : 'shop-cta-btn is-primary');
  const statusBanner = shopState.checkoutMessage
    ? `<div class="shop-status-toast status-${shopState.checkoutStatus}">${shopState.checkoutMessage}</div>`
    : '';

  const bundleItemsListHtml = isSelectedBundle
    ? `<div class="shop-bundle-contents">
        ${getBundleItems(selectedEntry.id).map((it) => {
          const itOwned = isItemOwned(it.id);
          const itEq = isItemEquipped(it.id);
          const tag = itEq ? 'ZAŁOŻONO' : (itOwned ? 'POSIADANE' : it.shortSlotLabel);
          const cls = itEq ? 'is-eq' : (itOwned ? 'is-own' : '');
          return `<div class="shop-bundle-row ${cls}"><span class="shop-bundle-row-name">${it.name}</span><span class="shop-bundle-row-tag">${tag}</span></div>`;
        }).join('')}
      </div>`
    : '';

  const partialOwnedBundleBtn = (isSelectedBundle && !selectedOwned && getBundleOwnedCount(selectedEntry.id) > 0)
    ? `<button type="button" class="shop-secondary-btn" id="shop-equip-bundle-btn" data-bundle-id="${selectedEntry.id}">ZAŁÓŻ POSIADANE ELEMENTY (${getBundleOwnedCount(selectedEntry.id)}/${selectedEntry.itemIds.length})</button>`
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

        <aside class="shop-detail-col" style="--shop-accent:${selectedEntry.accentColor};--shop-spot:${selectedEntry.spotlightColor};">
          <div class="shop-detail-top">
            <span class="shop-rarity-inline"><span class="shop-rarity-dot"></span>${selectedEntry.badgeText}</span>
            <span class="shop-slot-label">${selectedEntry.mobilityLabel}</span>
          </div>
          <div class="shop-detail-stage">
            <canvas id="shop-preview-canvas" width="320" height="220"></canvas>
          </div>
          <div class="shop-detail-info">
            <h3 class="shop-detail-name">${selectedEntry.name}</h3>
            <p class="shop-detail-desc">${selectedEntry.description}</p>
            ${bundleItemsListHtml}
            <div class="shop-detail-specs">
              <div class="shop-spec-cell">
                <span class="shop-spec-lbl">KATEGORIA</span>
                <span class="shop-spec-val">${selectedEntry.categoryLabel}</span>
              </div>
              <div class="shop-spec-cell">
                <span class="shop-spec-lbl">CENA</span>
                <span class="shop-spec-val ${selectedOwned ? 'is-owned' : 'is-gold'}">${selectedOwned ? 'POSIADANE' : formatShopPrice(selectedEntry.pricePln, selectedEntry.currency)}</span>
              </div>
            </div>
            ${statusBanner}
            <button type="button" class="${ctaClass}" id="shop-primary-cta" data-item-id="${selectedEntry.id}">
              ${ctaLabel}
            </button>
            ${partialOwnedBundleBtn}
            <div class="shop-cosmetic-note">Przedmiot wyłącznie kosmetyczny — brak przewagi w walce.</div>
          </div>
        </aside>
      </div>
    </div>
  `;

  const previewCanvas = root.querySelector('#shop-preview-canvas');
  if (previewCanvas) {
    startShopPreviewLoop(previewCanvas, selectedEntry);
  }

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

  const equipBundleBtn = root.querySelector('#shop-equip-bundle-btn');
  if (equipBundleBtn) {
    equipBundleBtn.addEventListener('mouseenter', () => playUiHover());
    equipBundleBtn.addEventListener('click', () => {
      playUiClick();
      const bId = equipBundleBtn.getAttribute('data-bundle-id');
      if (bId && equipShopBundle(bId)) {
        syncShopCosmeticsToPlayer();
        shopState.checkoutStatus = 'success';
        shopState.checkoutMessage = `Założono posiadane elementy zestawu: ${selectedEntry.name}.`;
        renderShopUI();
      }
    });
  }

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
          ? `Zdjęto: ${selectedEntry.name}.`
          : (selectedEntry.isBundle ? `Założono cały zestaw: ${selectedEntry.name}.` : `Założono: ${selectedEntry.name}.`);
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
