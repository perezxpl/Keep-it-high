// =========================================================================
// JS/UI/MENUPREVIEW.JS - KOMPAKTOWY PODGLAD POSTACI W PRAWYM GORNYM ROGU MENU
// Wyswietlany wylacznie pod paskiem rangi/poziomu w menu glownym (MENU).
// ZERO ctx.shadowBlur, ZERO ctx.clip(), ZERO alokacji per frame, ZERO export let.
// =========================================================================

import { CLASSES } from '../classes/index.js';
import { drawPlayer } from '../player/renderer.js';
import { preloadLegendaryCosmeticSprites } from '../player/renderer/legendaryCosmetics.js';
import { getEquippedShopCosmetics } from '../shop/state.js';
import { playUiClick, playUiHover } from '../audio/index.js';
import { toGenderId, DEFAULT_GENDER_APPEARANCES } from './uiState.js';
import { resolveLobbyHeroLoadout, syncPreviewCanvasSize } from './lobbyPreview.js';

export const menuPreviewState = {
  rafId: null,
  uiRef: null,
  dummy: null,
  sizeCache: { cssW: 0, cssH: 0, dpr: 0, cw: 0, ch: 0 },
  resizeObserver: null,
  isBound: false,
  isActive: false
};

function ensureMenuDummy() {
  if (menuPreviewState.dummy) return menuPreviewState.dummy;
  const bodyDef = CLASSES?.STRIKER?.body || {
    w: 24,
    h: 70,
    thighLen: 25,
    shinLen: 24,
    upperArmLen: 14,
    forearmLen: 13
  };
  menuPreviewState.dummy = {
    _isCreatorPreview: true,
    _isCreatorDummy: true,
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
    vestHp: 0,
    vestMaxHp: 60,
    isJuggernaut: false,
    burnTimer: 0,
    burnIntensity: 0,
    isAcidDying: false,
    rocketBoots: { dashing: false, isKeyCharging: false, isTouchCharging: false },
    loadout: {
      pocket1: { slots: ['AK47', 'GLOCK', 'KNIFE'], activeSlotIndex: 0 },
      pocket2: { throwables: ['GRENADE'], activeThrowableIndex: 0 }
    },
    currentWeapon: null,
    isHolstered: false,
    holsterWeight: 0,
    aimAngle: 0.22,
    aimX: 136,
    aimY: -5,
    pose: { initialized: false }
  };
  return menuPreviewState.dummy;
}

function isMenuPreviewVisible(canvas) {
  if (!canvas || canvas.isConnected === false) return false;
  if (typeof document === 'undefined') return false;
  const menuOverlay = document.getElementById('main-menu-overlay');
  const menuMainView = document.getElementById('menu-main-view');
  if (!menuOverlay || menuOverlay.style.display === 'none') return false;
  if (!menuMainView || menuMainView.style.display === 'none' || menuMainView.classList.contains('hidden')) {
    return false;
  }
  return true;
}

export function renderMenuHeroPreviewFrame(ui = menuPreviewState.uiRef) {
  if (typeof document === 'undefined') return;
  const canvas = document.getElementById('menu-hero-preview-canvas');
  if (!canvas || typeof canvas.getContext !== 'function') return;
  if (!isMenuPreviewVisible(canvas)) return;

  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  if (typeof ctx.isContextLost === 'function' && ctx.isContextLost()) return;

  const sizeInfo = syncPreviewCanvasSize(canvas, menuPreviewState.sizeCache);
  if (sizeInfo.skipped) return;
  const { cssW, cssH, scaleX, scaleY } = sizeInfo;

  if (typeof ctx.setTransform === 'function') {
    ctx.setTransform(scaleX, 0, 0, scaleY, 0, 0);
  }
  ctx.clearRect(0, 0, cssW, cssH);

  const p = (typeof window !== 'undefined' && window.player) ? window.player : null;
  const genderId = toGenderId((ui && ui.selectedGender) || p?.gender);
  const classObj = CLASSES.STRIKER;
  const bodyDef = classObj.body || { w: 24, h: 70, thighLen: 25, shinLen: 24, upperArmLen: 14, forearmLen: 13 };
  const app = (ui && ui.genderAppearances && ui.genderAppearances[genderId])
    || DEFAULT_GENDER_APPEARANCES[genderId];
  const loadoutInfo = resolveLobbyHeroLoadout(p);
  const eqCos = getEquippedShopCosmetics();

  const hasWings = !!eqCos.jetpackSkin;
  const hasHalo = !!eqCos.headSkin;
  const hasBoots = !!eqCos.bootsSkin;
  const isSniper = loadoutInfo.primaryId === 'SNIPER';

  const padX = Math.max(8, cssW * 0.045);
  const padY = Math.max(8, cssH * 0.045);
  const availW = Math.max(36, cssW - padX * 2);
  const availH = Math.max(36, cssH - padY * 2);

  // Rzeczywiste granice sylwetki w drawPlayer: hipY=-51.8, glowa=-82.3, helm=-93, aureola=-108, skrzydla x=-64..y=-104
  const leftExtent = hasWings ? 64 : 24;
  const rightExtent = isSniper ? 52 : 40;
  const topExtent = hasHalo ? 114 : (hasWings ? 108 : 98);
  const botExtent = 8;
  const worldSpanW = leftExtent + rightExtent;
  const worldSpanH = topExtent + botExtent;
  const heroScale = Math.max(0.65, Math.min(2.65, availW / worldSpanW, availH / worldSpanH));

  const pivotX = (cssW * 0.5) + ((leftExtent - rightExtent) * 0.5) * heroScale;
  const floorY = (cssH * 0.5) + ((topExtent - botExtent) * 0.5) * heroScale;

  // Subtelna siatka taktyczna i linia podstawy w palecie Industrial Hazard
  ctx.save();
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.035)';
  ctx.lineWidth = 1;
  const step = 20;
  for (let gx = step; gx < cssW; gx += step) {
    ctx.beginPath();
    ctx.moveTo(gx, 0);
    ctx.lineTo(gx, cssH);
    ctx.stroke();
  }
  for (let gy = step; gy < cssH; gy += step) {
    ctx.beginPath();
    ctx.moveTo(0, gy);
    ctx.lineTo(cssW, gy);
    ctx.stroke();
  }

  const linePad = Math.min(14, cssW * 0.1);
  ctx.strokeStyle = 'rgba(255, 138, 0, 0.42)';
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.moveTo(linePad, floorY);
  ctx.lineTo(cssW - linePad, floorY);
  ctx.stroke();

  ctx.fillStyle = 'rgba(0, 0, 0, 0.5)';
  ctx.beginPath();
  ctx.ellipse(pivotX, floorY + 1.5, 16 * heroScale, 2.8 * heroScale, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  const dummy = ensureMenuDummy();
  dummy.currentClass = classObj;
  dummy.gender = genderId;
  dummy.w = bodyDef.w;
  dummy.h = bodyDef.h;
  dummy.x = -bodyDef.w / 2;
  dummy.y = -bodyDef.h;
  dummy.thighLen = bodyDef.thighLen;
  dummy.shinLen = bodyDef.shinLen;
  dummy.upperArmLen = bodyDef.upperArmLen;
  dummy.forearmLen = bodyDef.forearmLen;
  dummy.hasJetpack = true;
  dummy.hasRocketBoots = hasBoots;
  dummy.equipment.jetpack = true;
  dummy.equipment.rocketBoots = hasBoots;
  dummy.customVisuals = {
    ...app,
    gender: genderId,
    hasVest: false,
    hasHelmet: false,
    hasRocketBoots: hasBoots,
    jetpackSkin: eqCos.jetpackSkin,
    bootsSkin: eqCos.bootsSkin,
    trailEffect: eqCos.effectSkin,
    headSkin: eqCos.headSkin,
    costumeSkin: eqCos.costumeSkin
  };
  dummy._visualsDirty = true;
  dummy.loadout.pocket1.slots[0] = loadoutInfo.primaryId;
  dummy.loadout.pocket1.slots[1] = loadoutInfo.secondaryId;
  dummy.loadout.pocket1.slots[2] = loadoutInfo.meleeId;
  dummy.loadout.pocket1.activeSlotIndex = 0;
  dummy.loadout.pocket2.throwables[0] = loadoutInfo.throwableId;
  dummy.currentWeapon = loadoutInfo.primaryObj;
  dummy.isHolstered = !loadoutInfo.primaryObj;
  dummy.holsterWeight = loadoutInfo.primaryObj ? 0.0 : 1.0;
  dummy.aimAngle = 0.22;
  dummy.aimX = Math.cos(dummy.aimAngle) * 140;
  dummy.aimY = -36 + Math.sin(dummy.aimAngle) * 140;

  ctx.save();
  ctx.translate(pivotX, floorY);
  ctx.scale(heroScale, heroScale);
  drawPlayer(ctx, 0, dummy);
  ctx.restore();
}

export function stopMenuHeroPreview() {
  menuPreviewState.isActive = false;
  if (menuPreviewState.rafId !== null && typeof cancelAnimationFrame === 'function') {
    cancelAnimationFrame(menuPreviewState.rafId);
  }
  menuPreviewState.rafId = null;
}

export function startMenuHeroPreview(ui = menuPreviewState.uiRef) {
  if (ui) menuPreviewState.uiRef = ui;
  preloadLegendaryCosmeticSprites();
  stopMenuHeroPreview();
  menuPreviewState.isActive = true;
  renderMenuHeroPreviewFrame(menuPreviewState.uiRef);

  if (typeof requestAnimationFrame !== 'function') return;
  const tick = () => {
    if (!menuPreviewState.isActive) {
      menuPreviewState.rafId = null;
      return;
    }
    const canvas = typeof document !== 'undefined' ? document.getElementById('menu-hero-preview-canvas') : null;
    if (!isMenuPreviewVisible(canvas)) {
      menuPreviewState.rafId = null;
      menuPreviewState.isActive = false;
      return;
    }
    renderMenuHeroPreviewFrame(menuPreviewState.uiRef);
    menuPreviewState.rafId = requestAnimationFrame(tick);
  };
  menuPreviewState.rafId = requestAnimationFrame(tick);
}

export function initMenuHeroPreview(ui) {
  menuPreviewState.uiRef = ui || menuPreviewState.uiRef;
  if (typeof window !== 'undefined') {
    window.refreshMenuHeroPreview = () => renderMenuHeroPreviewFrame(menuPreviewState.uiRef);
  }
  if (typeof document === 'undefined') return;
  const card = document.getElementById('menu-hero-preview-card');
  if (!card || menuPreviewState.isBound) return;
  menuPreviewState.isBound = true;

  const openCreatorFromPreview = () => {
    playUiClick();
    if (typeof window !== 'undefined' && typeof window.setGameState === 'function') {
      window.setGameState('CREATOR');
    } else if (menuPreviewState.uiRef?.callbacks?.onOpenCreator) {
      menuPreviewState.uiRef.callbacks.onOpenCreator();
    }
  };

  card.addEventListener('mouseenter', () => playUiHover());
  card.addEventListener('click', openCreatorFromPreview);
  card.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      openCreatorFromPreview();
    }
  });

  if (typeof ResizeObserver === 'function' && !menuPreviewState.resizeObserver) {
    menuPreviewState.resizeObserver = new ResizeObserver(() => {
      if (menuPreviewState.isActive) {
        renderMenuHeroPreviewFrame(menuPreviewState.uiRef);
      }
    });
    try {
      menuPreviewState.resizeObserver.observe(card);
    } catch (_) {}
  }

  const canvas = document.getElementById('menu-hero-preview-canvas');
  if (isMenuPreviewVisible(canvas)) {
    startMenuHeroPreview(menuPreviewState.uiRef);
  }
}
