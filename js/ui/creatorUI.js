// =============================================================================
// JS/UI/CREATORUI.JS - Personalizacja wyglądu, klasy kreatora i podgląd 2D
// =============================================================================

import { CLASSES } from '../classes/index.js';
import { playUiClick, playUiHover } from '../audio/index.js';
import { drawPlayer, setLocalPlayerCustomVisuals } from '../player/renderer.js';
import { STORAGE_KEY_LOADOUT, getStoredLoadout, saveStoredLoadout, initPlayerLoadout } from '../loadout/state.js';
import { getShopItemById } from '../shop/catalog.js';
import {
  shopState,
  getEquippedShopCosmetics,
  unequipShopItem,
  syncShopCosmeticsToPlayer
} from '../shop/state.js';
import {
  MIN_PREVIEW_STAGE_PX,
  syncPreviewCanvasSize,
  ensurePreviewContextListeners,
  isPreviewContextLost
} from './lobbyPreview.js';
import {
  DEFAULT_GENDER_APPEARANCES,
  DEFAULT_OPERATOR_NICK,
  LEGACY_CLASS_APPEARANCES_STORAGE_KEY,
  GENDER_APPEARANCES_STORAGE_KEY,
  GENDER_STORAGE_KEY,
  APPEARANCE_STORAGE_KEY,
  toGenderId,
  resolveOnboardingCompleted,
  setOnboardingCompleted,
  sanitizeOperatorNick,
  persistOperatorNick,
  readStoredOperatorNick
} from './uiState.js';
import {
  syncCreatorHairSelectionUI,
  renderCreatorHairTiles,
  syncCreatorBeardSelectionUI,
  renderCreatorBeardTiles,
  syncCreatorHeadgearSelectionUI,
  renderCreatorHeadgearTiles,
  syncCreatorMaskSelectionUI,
  renderCreatorMaskTiles,
  syncCreatorNeckSelectionUI,
  renderCreatorNeckTiles,
  syncCreatorTorsoSelectionUI,
  renderCreatorTorsoTiles,
  syncCreatorPantsSelectionUI,
  renderCreatorPantsTiles,
  syncCreatorShoesSelectionUI,
  renderCreatorShoesTiles,
  syncCreatorJetpackSelectionUI,
  renderCreatorJetpackTiles,
  syncAllCreatorSelectionsUI
} from './creatorTiles.js';
import {
  initCrosshairCreatorTab,
  syncCrosshairCreatorTabUI,
  startCrosshairPreviewIfActive,
  stopCrosshairPreview
} from './crosshairCreatorTab.js';

function buildCustomVisualsPayload(app, genderId = 'male') {
  const isFemale = toGenderId(genderId) === 'female';
  return {
    hairStyle: app.hairStyle || (isFemale ? 'ponytail' : 'buzzcut'),
    hairColor: app.hairColor || '#18181b',
    beardStyle: isFemale ? 'clean' : (app.beardStyle || 'clean'),
    beardColor: app.beardColor || (app.hairColor || '#18181b'),
    headgearStyle: app.headgearStyle || 'none',
    headgearColor: app.headgearColor || '#18181b',
    maskStyle: app.maskStyle || 'none',
    maskColor: app.maskColor || '#18181b',
    neckStyle: app.neckStyle || 'none',
    torsoStyle: app.torsoStyle || 'short_sleeve',
    torsoColor: app.torsoColor || '#18181b',
    pantsStyle: app.pantsStyle || 'cargo_long',
    pantsColor: app.pantsColor || '#18181b',
    shoesStyle: app.shoesStyle || 'combat_boots',
    shoesColor: app.shoesColor || '#18181b',
    jetpackStyle: app.jetpackStyle || 'classic',
    jetpackColor: app.jetpackColor || '#00e5ff'
  };
}

function readJson(key) {
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : null;
  } catch (_) {
    return null;
  }
}

/**
 * Wczytuje wyglad per plec. Migracja: stary zapis klas (RAPTOR/STRIKER/ENFORCER)
 * lub pojedynczy stary wyglad -> profil 'male'; 'female' dostaje domyslny wyglad.
 */
export function loadAppearance(ui) {
  // Rozstrzygnij stan onboardingu PRZED jakimkolwiek zapisem migracyjnym do localStorage
  ui.onboardingCompleted = resolveOnboardingCompleted();
  const defaults = () => ({
    male: { ...DEFAULT_GENDER_APPEARANCES.male },
    female: { ...DEFAULT_GENDER_APPEARANCES.female }
  });
  try {
    const saved = readJson(GENDER_APPEARANCES_STORAGE_KEY);
    if (saved) {
      ui.genderAppearances = {
        male: { ...DEFAULT_GENDER_APPEARANCES.male, ...(saved.male || {}) },
        female: { ...DEFAULT_GENDER_APPEARANCES.female, ...(saved.female || {}), beardStyle: 'clean' }
      };
    } else {
      const legacyClasses = readJson(LEGACY_CLASS_APPEARANCES_STORAGE_KEY);
      const legacySingle = readJson(APPEARANCE_STORAGE_KEY);
      const hasLegacyAppearance = !!(legacyClasses || legacySingle);
      const legacyMale = (legacyClasses && (legacyClasses.STRIKER || legacyClasses.RAPTOR)) || legacySingle || {};
      ui.genderAppearances = defaults();
      ui.genderAppearances.male = { ...DEFAULT_GENDER_APPEARANCES.male, ...legacyMale };
      if (hasLegacyAppearance) {
        saveAppearance(ui);
      }
    }
  } catch (e) {
    console.warn('[UI] Błąd odczytu wyglądu postaci z localStorage:', e);
    ui.genderAppearances = defaults();
  }
  let storedGender = null;
  try { storedGender = localStorage.getItem(GENDER_STORAGE_KEY); } catch (_) {}
  const gender = toGenderId(storedGender);
  ui.selectedGender = gender;
  ui.activeCreatorGender = gender;
  ui.appearance = ui.genderAppearances[gender];
}

export function saveAppearance(ui) {
  if (ui && ui.isOnboardingActive) return;
  try {
    localStorage.setItem(GENDER_APPEARANCES_STORAGE_KEY, JSON.stringify(ui.genderAppearances));
    localStorage.setItem(GENDER_STORAGE_KEY, toGenderId(ui.selectedGender));
    localStorage.setItem(APPEARANCE_STORAGE_KEY, JSON.stringify(ui.genderAppearances[ui.activeCreatorGender] || ui.appearance));
  } catch (e) {
    console.warn('[UI] Błąd zapisu wyglądu postaci do localStorage:', e);
  }
}

export function applyAppearance(ui, genderId = ui.activeCreatorGender) {
  const gid = toGenderId(genderId);
  const app = ui.genderAppearances[gid] || ui.appearance || DEFAULT_GENDER_APPEARANCES.male;
  const custom = { ...buildCustomVisualsPayload(app, gid), gender: gid };
  const eqCos = getEquippedShopCosmetics();
  const mergedWithCos = {
    ...custom,
    jetpackSkin: eqCos.jetpackSkin,
    bootsSkin: eqCos.bootsSkin,
    trailEffect: eqCos.effectSkin,
    headSkin: eqCos.headSkin,
    costumeSkin: eqCos.costumeSkin
  };
  setLocalPlayerCustomVisuals(custom);
  if (ui.creatorDummyPlayer) {
    ui.creatorDummyPlayer.customVisuals = { ...mergedWithCos };
    ui.creatorDummyPlayer.gender = gid;
    ui.creatorDummyPlayer._visualsDirty = true;
    ui.creatorDummyPlayer._hairImpulse = 1.0;
  }
  if (typeof window !== 'undefined' && window.player) {
    if (toGenderId(window.player.gender) === gid) {
      window.player.customVisuals = { ...(window.player.customVisuals || {}), ...mergedWithCos };
      window.player._visualsDirty = true;
      window.player._hairImpulse = 1.0;
    }
  }
  syncCreatorCostumeNotice(ui);
  if (typeof window !== 'undefined' && typeof window.refreshLobbyHeroPreview === 'function') {
    window.refreshLobbyHeroPreview();
  }
}

export function applyAppearanceForGender(ui, genderId, targetPlayer = (typeof window !== 'undefined' ? window.player : null)) {
  const gid = toGenderId(genderId);
  const app = ui.genderAppearances?.[gid] || DEFAULT_GENDER_APPEARANCES[gid];
  const custom = { ...buildCustomVisualsPayload(app, gid), gender: gid };
  setLocalPlayerCustomVisuals(custom);
  if (targetPlayer) {
    targetPlayer.customVisuals = { ...(targetPlayer.customVisuals || {}), ...custom };
    targetPlayer.gender = gid;
    targetPlayer._hairImpulse = 1.0;
  }
}

/** Adapter wsteczny: stary kod przekazuje classId - uzywamy plci gracza (stare klasy -> 'male'). */
export function applyAppearanceForClass(ui, classIdOrGender, targetPlayer = (typeof window !== 'undefined' ? window.player : null)) {
  const raw = String(classIdOrGender || '').toLowerCase();
  const gid = (raw === 'male' || raw === 'female') ? raw : toGenderId(targetPlayer?.gender || ui.selectedGender);
  return applyAppearanceForGender(ui, gid, targetPlayer);
}

export function selectGender(ui, genderId, { persist = true } = {}) {
  const gid = toGenderId(genderId);
  ui.selectedGender = gid;
  ui.activeCreatorGender = gid;
  ui.appearance = ui.genderAppearances[gid] || (ui.genderAppearances[gid] = { ...DEFAULT_GENDER_APPEARANCES[gid] });
  if (persist) saveAppearance(ui);
  if (typeof window !== 'undefined' && window.player && !window.player.isBot && !window.player.isRemote) {
    window.player.gender = gid;
    window.player._visualsDirty = true;
  }
  document.querySelectorAll('.creator-class-tab-btn').forEach((btn) => {
    const active = btn.dataset.creatorGender === gid;
    btn.classList.toggle('active', active);
    btn.setAttribute('aria-pressed', active ? 'true' : 'false');
  });
  updateBeardTabVisibility(ui, gid);
  if (ui.creatorDummyPlayer) {
    ui.creatorDummyPlayer.gender = gid;
    ui.creatorDummyPlayer.customVisuals = { ...ui.appearance, gender: gid };
    ui.creatorDummyPlayer._hairImpulse = 1.0;
  }
  applyAppearanceForGender(ui, gid);
}

export function updateBeardTabVisibility(ui, genderId = ui?.activeCreatorGender) {
  const gid = toGenderId(genderId);
  const isFemale = (gid === 'female');
  if (typeof document !== 'undefined') {
    const beardTabBtn = document.querySelector('.creator-tab-btn[data-creator-tab="beard"]');
    const beardPane = document.getElementById('creator-tab-beard');
    if (beardTabBtn) {
      beardTabBtn.style.display = isFemale ? 'none' : '';
      beardTabBtn.hidden = isFemale;
    }
    if (isFemale && beardPane) {
      beardPane.style.display = 'none';
      beardPane.classList.remove('active');
    }
  }
  if (isFemale) {
    if (ui?.genderAppearances?.female) {
      ui.genderAppearances.female.beardStyle = 'clean';
    }
    if (ui?.appearance && toGenderId(ui.activeCreatorGender) === 'female') {
      ui.appearance.beardStyle = 'clean';
    }
    if (ui && ui.activeCreatorTab === 'beard') {
      switchCreatorTab(ui, 'hair');
      return true;
    }
  }
  return false;
}

export function updatePersonalGearTabUI() {
  const tabBtn = document.getElementById('creator-tab-btn-gear');
  const tabText = document.getElementById('creator-gear-tab-text');
  const headerTitle = document.getElementById('creator-gear-header-title');
  if (tabBtn) {
    tabBtn.style.display = '';
    tabBtn.title = 'Fason i barwa napędu jetpacka';
  }
  if (tabText) tabText.textContent = 'JETPACK';
  if (headerTitle) headerTitle.textContent = 'PLECAK ODRZUTOWY (JETPACK)';
}

export function syncCreatorOnboardingModeUI(ui) {
  if (typeof document === 'undefined' || typeof document.getElementById !== 'function') return;
  const isOnboarding = !!(ui && ui.isOnboardingActive);
  const overlayEl = document.getElementById('creator-overlay');
  const modalBox = typeof document.querySelector === 'function' ? document.querySelector('.creator-modal-box') : null;
  if (overlayEl && overlayEl.classList) overlayEl.classList.toggle('is-onboarding', isOnboarding);
  if (modalBox && modalBox.classList) modalBox.classList.toggle('is-onboarding', isOnboarding);

  const titleEl = document.getElementById('creator-modal-title');
  const subEl = document.getElementById('creator-modal-subtitle');
  const doneBtn = document.getElementById('creator-editor-done-btn');
  const closeBtn = document.getElementById('creator-close-btn');
  const backBtn = document.getElementById('creator-back-btn');
  const headerBackBtn = document.getElementById('creator-header-back-btn');

  if (titleEl) {
    titleEl.textContent = isOnboarding ? 'UTWÓRZ POSTAĆ' : 'KREATOR POSTACI';
  }
  if (subEl) {
    subEl.textContent = isOnboarding ? 'WYBIERZ SYLWETKĘ I NAZWĘ OPERATORA' : 'PERSONALIZACJA WYGLĄDU OPERATORA';
  }
  if (doneBtn) {
    doneBtn.textContent = isOnboarding ? 'ZATWIERDŹ POSTAĆ ▶' : 'ZAPISZ I ZAMKNIJ ▶';
  }
  if (closeBtn) closeBtn.style.display = isOnboarding ? 'none' : '';
  if (backBtn) backBtn.style.display = isOnboarding ? 'none' : '';
  if (headerBackBtn) headerBackBtn.style.display = isOnboarding ? 'none' : '';

  const nickInput = document.getElementById('creator-nick-input');
  if (nickInput) {
    const storedNick = readStoredOperatorNick();
    if (document.activeElement !== nickInput) {
      nickInput.value = storedNick;
    }
    nickInput.placeholder = DEFAULT_OPERATOR_NICK;
  }
}

export function completeOnboarding(ui, { nickOverride } = {}) {
  const nickInput = (typeof document !== 'undefined' && typeof document.getElementById === 'function')
    ? document.getElementById('creator-nick-input')
    : null;
  const rawNick = (nickOverride !== undefined) ? nickOverride : (nickInput ? nickInput.value : readStoredOperatorNick());
  if (ui) {
    ui.isOnboardingActive = false;
  }
  const finalNick = persistOperatorNick(rawNick, { allowEmptyStorage: false });

  const gid = toGenderId(ui?.activeCreatorGender || ui?.selectedGender || 'male');
  if (ui) {
    ui.selectedGender = gid;
    ui.activeCreatorGender = gid;
    if (!ui.genderAppearances) {
      ui.genderAppearances = {
        male: { ...DEFAULT_GENDER_APPEARANCES.male },
        female: { ...DEFAULT_GENDER_APPEARANCES.female }
      };
    }
    if (!ui.genderAppearances[gid]) {
      ui.genderAppearances[gid] = { ...DEFAULT_GENDER_APPEARANCES[gid] };
    }
    if (gid === 'female') ui.genderAppearances.female.beardStyle = 'clean';
    ui.appearance = ui.genderAppearances[gid];
    saveAppearance(ui);
    applyAppearance(ui, gid);
  }

  // Upewnij się, że gracz ma aktywny domyślny zestaw startowy broni (bez osobnego ekranu wyboru)
  try {
    const hasStoredLoadout = (typeof localStorage !== 'undefined' && localStorage.getItem(STORAGE_KEY_LOADOUT));
    if (!hasStoredLoadout) {
      saveStoredLoadout(getStoredLoadout());
    }
  } catch (_) {}
  if (typeof window !== 'undefined' && window.player && !window.player.loadout) {
    initPlayerLoadout(window.player);
  }

  setOnboardingCompleted(ui, true);
  syncCreatorOnboardingModeUI(ui);
  if (typeof window !== 'undefined' && typeof window.refreshLobbyHeroPreview === 'function') {
    window.refreshLobbyHeroPreview();
  }
  return { nick: finalNick, gender: gid };
}

export function openCreatorGenderEditor(ui, genderId = 'male') {
  ui.creatorView = 'editor';
  switchCreatorGender(ui, genderId, false);

  const editorView = document.getElementById('creator-editor-view');
  if (editorView) editorView.style.display = 'flex';

  syncCreatorOnboardingModeUI(ui);
  startCreatorPreview(ui);
}

export function switchCreatorGender(ui, genderId = 'male', playSound = true) {
  const gid = toGenderId(genderId);
  ui.activeCreatorGender = gid;
  ui.selectedGender = gid;
  if (!ui.genderAppearances[gid]) {
    ui.genderAppearances[gid] = { ...DEFAULT_GENDER_APPEARANCES[gid] };
  }
  ui.appearance = ui.genderAppearances[gid];

  document.querySelectorAll('.creator-class-tab-btn').forEach((btn) => {
    const active = btn.dataset.creatorGender === gid;
    btn.classList.toggle('active', active);
    btn.setAttribute('aria-pressed', active ? 'true' : 'false');
  });

  if (gid === 'female') {
    ui.appearance.beardStyle = 'clean';
  }
  if (ui.creatorDummyPlayer) {
    ui.creatorDummyPlayer.gender = gid;
    ui.creatorDummyPlayer.customVisuals = { ...ui.appearance, gender: gid };
    ui.creatorDummyPlayer._hairImpulse = 1.0;
  }

  saveAppearance(ui);
  if (typeof window !== 'undefined' && window.player && !window.player.isBot && !window.player.isRemote) {
    window.player.gender = gid;
    window.player._visualsDirty = true;
  }
  updatePersonalGearTabUI(ui);
  const switchedTab = updateBeardTabVisibility(ui, gid);
  syncAllCreatorSelectionsUI(ui);
  if (!switchedTab) {
    renderCurrentCreatorTabTiles(ui);
  }
  renderCreatorJetpackTiles(ui);
  applyAppearance(ui, gid);
}

export function renderCurrentCreatorTabTiles(ui) {
  const isFemale = toGenderId(ui?.activeCreatorGender) === 'female';
  const tabId = (ui.activeCreatorTab === 'beard' && isFemale) ? 'hair' : (ui.activeCreatorTab || 'hair');
  if (tabId === 'hair') {
    syncCreatorHairSelectionUI(ui);
    renderCreatorHairTiles(ui);
  } else if (tabId === 'beard') {
    syncCreatorBeardSelectionUI(ui);
    renderCreatorBeardTiles(ui);
  } else if (tabId === 'headgear') {
    syncCreatorHeadgearSelectionUI(ui);
    syncCreatorMaskSelectionUI(ui);
    syncCreatorNeckSelectionUI(ui);
    renderCreatorHeadgearTiles(ui);
    renderCreatorMaskTiles(ui);
    renderCreatorNeckTiles(ui);
  } else if (tabId === 'torso') {
    syncCreatorTorsoSelectionUI(ui);
    renderCreatorTorsoTiles(ui);
  } else if (tabId === 'pants') {
    syncCreatorPantsSelectionUI(ui);
    renderCreatorPantsTiles(ui);
  } else if (tabId === 'shoes') {
    syncCreatorShoesSelectionUI(ui);
    renderCreatorShoesTiles(ui);
  } else if (tabId === 'jetpack') {
    syncCreatorJetpackSelectionUI(ui);
    renderCreatorJetpackTiles(ui);
  } else if (tabId === 'crosshair') {
    syncCrosshairCreatorTabUI();
  }
}

export function switchCreatorTab(ui, tabId = 'hair') {
  if (tabId === 'mask') tabId = 'headgear';
  if (tabId === 'beard' && toGenderId(ui?.activeCreatorGender) === 'female') {
    tabId = 'hair';
  }
  ui.activeCreatorTab = tabId;
  document.querySelectorAll('.creator-tab-btn').forEach((b) => {
    b.classList.toggle('active', b.dataset.creatorTab === tabId);
  });
  document.querySelectorAll('.creator-tab-pane').forEach((pane) => {
    const isTarget = (pane.id === `creator-tab-${tabId}`);
    pane.style.display = isTarget ? 'flex' : 'none';
    pane.classList.toggle('active', isTarget);
  });
  renderCurrentCreatorTabTiles(ui);
  if (tabId === 'crosshair') {
    startCrosshairPreviewIfActive();
  } else {
    stopCrosshairPreview();
  }
}

let _creatorVisibilityBound = false;
let _activeCreatorUi = null;

function isCreatorPreviewCanvasVisible(canvas) {
  if (!canvas || canvas.isConnected === false) return false;
  if (typeof document !== 'undefined') {
    if (document.hidden) return false;
    const creatorBox = (typeof canvas.closest === 'function')
      ? canvas.closest('.creator-modal-box')
      : null;
    const creatorMount = document.getElementById('lobby-creator-mount');
    const isMounted = !!(creatorBox && creatorMount && creatorBox.parentElement === creatorMount);
    if (isMounted) {
      const screenEl = document.getElementById('screen-arena-select');
      if (screenEl && screenEl.classList && screenEl.classList.contains('hidden')) return false;
      const paneEl = document.getElementById('lobby-pane-creator');
      if (paneEl && paneEl.classList && !paneEl.classList.contains('active')) return false;
    } else {
      const overlayEl = document.getElementById('creator-overlay');
      if (overlayEl && overlayEl.style && overlayEl.style.display === 'none') return false;
    }
  }
  const stageEl = canvas.parentElement;
  if (!stageEl) return false;
  return stageEl.clientWidth >= MIN_PREVIEW_STAGE_PX && stageEl.clientHeight >= MIN_PREVIEW_STAGE_PX;
}

function scheduleCreatorPreviewTick(ui) {
  if (!ui || !ui._creatorPreviewActive) return;
  if (ui.creatorRafId !== null && ui.creatorRafId !== undefined) return;
  if (typeof requestAnimationFrame !== 'function') return;
  if (typeof document !== 'undefined' && document.hidden) return;

  const tick = (nowMs) => {
    ui.creatorRafId = null;
    if (!ui._creatorPreviewActive) return;
    if (typeof document !== 'undefined' && document.hidden) {
      ui._creatorLastFrameMs = 0;
      return;
    }
    const drawn = drawCreatorPreviewFrame(ui, nowMs);
    if (drawn === false && ui._creatorPreviewActive) {
      const canvas = (typeof document !== 'undefined') ? document.getElementById('creator-preview-canvas') : null;
      if (!canvas || canvas.isConnected === false || !isCreatorPreviewCanvasVisible(canvas)) {
        stopCreatorPreview(ui);
        return;
      }
    }
    if (ui._creatorPreviewActive) {
      scheduleCreatorPreviewTick(ui);
    }
  };
  ui.creatorRafId = requestAnimationFrame(tick);
}

function ensureCreatorVisibilityListener() {
  if (_creatorVisibilityBound || typeof document === 'undefined' || typeof document.addEventListener !== 'function') return;
  _creatorVisibilityBound = true;
  document.addEventListener('visibilitychange', () => {
    const ui = _activeCreatorUi;
    if (!ui) return;
    if (document.hidden) {
      if (ui.creatorRafId !== null && ui.creatorRafId !== undefined && typeof cancelAnimationFrame === 'function') {
        cancelAnimationFrame(ui.creatorRafId);
      }
      ui.creatorRafId = null;
      ui._creatorLastFrameMs = 0;
    } else if (ui._creatorPreviewActive) {
      const canvas = document.getElementById('creator-preview-canvas');
      if (isCreatorPreviewCanvasVisible(canvas)) {
        ui._creatorLastFrameMs = 0;
        scheduleCreatorPreviewTick(ui);
      } else {
        stopCreatorPreview(ui);
      }
    }
  });
}

export function startCreatorPreview(ui) {
  stopCreatorPreview(ui);
  if (!ui) return;
  _activeCreatorUi = ui;
  ensureCreatorVisibilityListener();

  const activeClassObj = CLASSES.STRIKER;
  const bodyDef = activeClassObj?.body || { w: 24, h: 70, thighLen: 25, shinLen: 24, upperArmLen: 14, forearmLen: 13 };
  if (!ui.creatorDummyPlayer) {
    ui.creatorDummyPlayer = {
      _isCreatorPreview: true,
      x: -bodyDef.w / 2,
      y: -bodyDef.h,
      w: bodyDef.w,
      h: bodyDef.h,
      vx: 0,
      vy: 0,
      onGround: true,
      isJumping: false,
      isProne: false,
      isCrouching: false,
      state: 'STAND',
      currentGroundY: 0,
      groundY: 0,
      pelvisY: -11.8,
      facing: 1,
      yaw: 0,
      gaitMode: 'IDLE',
      stridePhase: 0,
      idleTime: 0,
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
      dismembered: {
        armFront: false,
        armBack: false,
        legFront: false,
        legBack: false
      },
      isDead: false,
      staggerTimer: 0,
      jetFuel: 150,
      jetMax: 150,
      isJetpacking: false,
      hasHelmet: false,
      helmetHp: 0,
      hasVest: false,
      vestHp: 0,
      isHolstered: true,
      holsterWeight: 1.0,
      currentWeapon: null,
      aimAngle: 0,
      currentClass: activeClassObj,
      gender: toGenderId(ui.activeCreatorGender),
      customVisuals: { ...(ui.appearance || DEFAULT_GENDER_APPEARANCES.male), gender: toGenderId(ui.activeCreatorGender) },
      pose: { initialized: false }
    };
  } else {
    ui.creatorDummyPlayer.currentClass = activeClassObj;
    ui.creatorDummyPlayer.w = bodyDef.w;
    ui.creatorDummyPlayer.h = bodyDef.h;
    ui.creatorDummyPlayer.x = -bodyDef.w / 2;
    ui.creatorDummyPlayer.y = -bodyDef.h;
    ui.creatorDummyPlayer.thighLen = bodyDef.thighLen;
    ui.creatorDummyPlayer.shinLen = bodyDef.shinLen;
    ui.creatorDummyPlayer.upperArmLen = bodyDef.upperArmLen;
    ui.creatorDummyPlayer.forearmLen = bodyDef.forearmLen;
    if (!Number.isFinite(ui.creatorDummyPlayer.idleTime)) {
      ui.creatorDummyPlayer.idleTime = 0;
    }
    ui.creatorDummyPlayer.customVisuals = { ...(ui.appearance || DEFAULT_GENDER_APPEARANCES.male) };
    ui.creatorDummyPlayer._hairImpulse = 1.0;
  }

  syncCreatorCostumeNotice(ui);
  applyAppearance(ui);
  updatePersonalGearTabUI(ui);
  updateBeardTabVisibility(ui, ui.activeCreatorGender);
  syncAllCreatorSelectionsUI(ui);
  renderCurrentCreatorTabTiles(ui);
  if (ui.activeCreatorTab === 'crosshair') {
    startCrosshairPreviewIfActive();
  }

  ui._creatorPreviewActive = true;
  ui._creatorLastFrameMs = 0;
  scheduleCreatorPreviewTick(ui);
}

export function stopCreatorPreview(ui) {
  stopCrosshairPreview();
  if (ui) {
    ui._creatorPreviewActive = false;
    ui._creatorLastFrameMs = 0;
    if (ui.creatorRafId !== null && ui.creatorRafId !== undefined) {
      if (typeof cancelAnimationFrame === 'function') {
        cancelAnimationFrame(ui.creatorRafId);
      }
      ui.creatorRafId = null;
    }
  }
}

export function drawCreatorPreviewFrame(ui, nowMs = undefined) {
  const canvas = document.getElementById('creator-preview-canvas');
  if (!canvas || canvas.isConnected === false) return false;

  if (!ui._creatorCanvasSize) {
    ui._creatorCanvasSize = { cssW: 0, cssH: 0, dpr: 0, cw: 0, ch: 0 };
  }
  ensurePreviewContextListeners(canvas, ui._creatorCanvasSize, () => {
    drawCreatorPreviewFrame(ui);
  });

  const stageEl = canvas.parentElement;
  if (!stageEl || stageEl.clientWidth < MIN_PREVIEW_STAGE_PX || stageEl.clientHeight < MIN_PREVIEW_STAGE_PX) {
    return false;
  }

  const ctx = canvas.getContext('2d');
  if (!ctx || isPreviewContextLost(ctx)) return false;

  const curMs = Number.isFinite(nowMs) ? nowMs : (typeof performance !== 'undefined' ? performance.now() : 0);
  const prevMs = ui._creatorLastFrameMs || 0;
  const dtSec = (prevMs > 0 && curMs >= prevMs)
    ? Math.max(0, Math.min(0.05, (curMs - prevMs) * 0.001))
    : (1 / 60);
  ui._creatorLastFrameMs = curMs;

  if (ui.activeCreatorTab === 'jetpack') {
    if (!ui._lastJetpackTileTick || (curMs - ui._lastJetpackTileTick) > 35) {
      ui._lastJetpackTileTick = curMs;
      renderCreatorJetpackTiles(ui);
    }
  }

  const sizeInfo = syncPreviewCanvasSize(canvas, ui._creatorCanvasSize);
  if (sizeInfo.skipped) return false;
  const cw = sizeInfo.cssW;
  const ch = sizeInfo.cssH;
  if (typeof ctx.setTransform === 'function') {
    ctx.setTransform(sizeInfo.scaleX, 0, 0, sizeInfo.scaleY, 0, 0);
  }
  ctx.clearRect(0, 0, cw, ch);

  const marginX = Math.max(8, cw * 0.06);
  const marginY = Math.max(8, ch * 0.07);
  const availW = Math.max(36, cw - marginX * 2);
  const availH = Math.max(36, ch - marginY * 2);
  const creatorScale = Math.max(0.75, Math.min(2.1, availW / 62, availH / 102));
  const floorScreenY = Math.min(ch - marginY - 4, (ch * 0.5) + 41 * creatorScale);

  ctx.save();
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.05)';
  ctx.lineWidth = 1;
  const gridStep = 20;
  for (let gx = gridStep; gx < cw; gx += gridStep) {
    ctx.beginPath();
    ctx.moveTo(gx, 0);
    ctx.lineTo(gx, ch);
    ctx.stroke();
  }
  for (let gy = gridStep; gy < ch; gy += gridStep) {
    ctx.beginPath();
    ctx.moveTo(0, gy);
    ctx.lineTo(cw, gy);
    ctx.stroke();
  }

  ctx.strokeStyle = 'rgba(16, 185, 129, 0.40)';
  ctx.lineWidth = 1.5;
  const padX = Math.min(28, cw * 0.12);
  ctx.beginPath();
  ctx.moveTo(padX, floorScreenY);
  ctx.lineTo(cw - padX, floorScreenY);
  ctx.stroke();

  ctx.fillStyle = 'rgba(0, 0, 0, 0.45)';
  ctx.beginPath();
  ctx.ellipse(cw / 2, floorScreenY + 2, 16 * creatorScale, 3.0 * creatorScale, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  const dummy = ui.creatorDummyPlayer;
  if (!dummy) return false;
  const activeClassObj = CLASSES.STRIKER;
  const bodyDef = activeClassObj?.body || { w: 24, h: 70, thighLen: 25, shinLen: 24, upperArmLen: 14, forearmLen: 13 };
  dummy.currentClass = activeClassObj;
  dummy.w = bodyDef.w;
  dummy.h = bodyDef.h;
  dummy.y = -bodyDef.h;
  dummy.thighLen = bodyDef.thighLen;
  dummy.shinLen = bodyDef.shinLen;
  dummy.upperArmLen = bodyDef.upperArmLen;
  dummy.forearmLen = bodyDef.forearmLen;
  dummy.idleTime = (Number.isFinite(dummy.idleTime) ? dummy.idleTime : 0) + dtSec;

  const eq = shopState.equipped;
  const eqCostume = eq.costumeSkin || null;
  const eqJetpack = eq.jetpackSkin || null;
  const eqHead = eq.headSkin || null;
  const eqBoots = eq.bootsSkin || null;
  const eqTrail = eq.effectSkin || null;
  if (!dummy.customVisuals) dummy.customVisuals = {};
  if (
    dummy.customVisuals.costumeSkin !== eqCostume ||
    dummy.customVisuals.jetpackSkin !== eqJetpack ||
    dummy.customVisuals.headSkin !== eqHead ||
    dummy.customVisuals.bootsSkin !== eqBoots ||
    dummy.customVisuals.trailEffect !== eqTrail
  ) {
    dummy.customVisuals.costumeSkin = eqCostume;
    dummy.customVisuals.jetpackSkin = eqJetpack;
    dummy.customVisuals.headSkin = eqHead;
    dummy.customVisuals.bootsSkin = eqBoots;
    dummy.customVisuals.trailEffect = eqTrail;
    dummy._visualsDirty = true;
    syncCreatorCostumeNotice(ui);
  }

  dummy._isCreatorDummy = true;
  dummy.isJetpacking = false;
  dummy.yaw = 0;
  if (dummy.blastBelt) {
    dummy.blastBelt.isCharging = false;
    dummy.blastBelt.chargeRatio = 0;
    dummy.blastBelt.isArmed = false;
  }

  ctx.save();
  ctx.translate(cw / 2, floorScreenY);
  ctx.scale(creatorScale, creatorScale);
  drawPlayer(ctx, 0, dummy);
  ctx.restore();
  return true;
}

/**
 * Podpina zdarzenia DOM okna Kreatora Postaci (zamykanie, klasy, zakładki).
 */
export function bindCreatorDOM(ui) {
  const isMountedInLobby = () => {
    const creatorMount = document.getElementById('lobby-creator-mount');
    const creatorBox = document.querySelector('.creator-modal-box');
    return !!(creatorMount && creatorBox && creatorBox.parentElement === creatorMount);
  };

  const leaveCreatorToLobbyTab = () => {
    if (typeof window !== 'undefined' && typeof window.openLobbyTab === 'function') {
      const inRoom = (typeof window.uiManager?.isRoomSessionActive === 'function') && window.uiManager.isRoomSessionActive();
      window.openLobbyTab(inRoom ? 'room' : 'quick');
    }
  };

  const closeCreatorHandler = () => {
    if (ui.isOnboardingActive) return;
    playUiClick();
    if (isMountedInLobby()) {
      leaveCreatorToLobbyTab();
      return;
    }
    if (ui.callbacks && typeof ui.callbacks.onCloseCreator === 'function') {
      ui.callbacks.onCloseCreator();
    }
  };

  const confirmCreatorHandler = () => {
    playUiClick();
    const nickInput = document.getElementById('creator-nick-input');
    if (ui.isOnboardingActive) {
      completeOnboarding(ui);
      if (ui.callbacks && typeof ui.callbacks.onCloseCreator === 'function') {
        ui.callbacks.onCloseCreator({ completedOnboarding: true });
      } else if (typeof window !== 'undefined' && typeof window.setGameState === 'function') {
        window.setGameState('ARENA_SELECT');
        if (typeof window.openLobbyTab === 'function') window.openLobbyTab('quick');
      }
      return;
    }
    if (nickInput) {
      persistOperatorNick(nickInput.value, { allowEmptyStorage: false });
    }
    saveAppearance(ui);
    if (typeof window !== 'undefined' && typeof window.refreshLobbyHeroPreview === 'function') {
      window.refreshLobbyHeroPreview();
    }
    if (isMountedInLobby()) {
      leaveCreatorToLobbyTab();
      return;
    }
    if (ui.callbacks && typeof ui.callbacks.onCloseCreator === 'function') {
      ui.callbacks.onCloseCreator();
    }
  };

  const nickInput = document.getElementById('creator-nick-input');
  if (nickInput) {
    const storedNick = readStoredOperatorNick();
    if (storedNick && !nickInput.value) {
      nickInput.value = storedNick;
    }
    const syncNick = () => {
      if (ui.isOnboardingActive) {
        if (typeof window !== 'undefined' && window.player) {
          window.player.name = sanitizeOperatorNick(nickInput.value);
        }
        return;
      }
      persistOperatorNick(nickInput.value, { allowEmptyStorage: true });
      if (typeof window !== 'undefined' && typeof window.refreshLobbyHeroPreview === 'function') {
        window.refreshLobbyHeroPreview();
      }
    };
    nickInput.addEventListener('input', syncNick);
    nickInput.addEventListener('change', syncNick);
    nickInput.addEventListener('blur', syncNick);
    nickInput.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        syncNick();
        nickInput.blur();
      }
    });
  }

  const creatorCloseBtn = document.getElementById('creator-close-btn');
  if (creatorCloseBtn) creatorCloseBtn.addEventListener('click', closeCreatorHandler);

  const creatorBackBtn = document.getElementById('creator-back-btn');
  if (creatorBackBtn) {
    creatorBackBtn.addEventListener('mouseenter', () => playUiHover());
    creatorBackBtn.addEventListener('click', closeCreatorHandler);
  }

  const creatorHeaderBackBtn = document.getElementById('creator-header-back-btn');
  if (creatorHeaderBackBtn) {
    creatorHeaderBackBtn.addEventListener('mouseenter', () => playUiHover());
    creatorHeaderBackBtn.addEventListener('click', closeCreatorHandler);
  }

  const creatorOverlay = document.getElementById('creator-overlay');
  if (creatorOverlay) {
    creatorOverlay.addEventListener('click', (e) => {
      if (e.target === creatorOverlay && !ui.isOnboardingActive) closeCreatorHandler();
    });
  }

  document.querySelectorAll('.creator-class-tab-btn').forEach((btn) => {
    btn.addEventListener('mouseenter', () => playUiHover());
    btn.addEventListener('click', () => {
      const genderId = btn.dataset.creatorGender;
      if (!genderId) return;
      playUiClick();
      switchCreatorGender(ui, genderId);
    });
  });

  const editorDoneBtn = document.getElementById('creator-editor-done-btn');
  if (editorDoneBtn) {
    editorDoneBtn.addEventListener('mouseenter', () => playUiHover());
    editorDoneBtn.addEventListener('click', confirmCreatorHandler);
  }

  initCrosshairCreatorTab();

  document.querySelectorAll('.creator-tab-btn').forEach((btn) => {
    btn.addEventListener('mouseenter', () => playUiHover());
    btn.addEventListener('click', () => {
      const tabId = btn.dataset.creatorTab;
      if (!tabId) return;
      playUiClick();
      switchCreatorTab(ui, tabId);
    });
  });
}

/**
 * Wyswietla dyskretny pasek w Kreatorze Postaci, gdy zalozony jest legendarny kostium
 * nadpisujacy bazowy ubior operatora, z mozliwoscia natychmiastowego zdjecia.
 */
export function syncCreatorCostumeNotice(ui) {
  if (typeof document === 'undefined') return;
  const previewCol = document.querySelector('.creator-preview-col');
  if (!previewCol) return;

  const eq = getEquippedShopCosmetics();
  const costumeId = eq.costumeSkin || null;
  let notice = document.getElementById('creator-costume-notice');

  if (!costumeId) {
    if (notice) notice.style.display = 'none';
    return;
  }

  const item = getShopItemById(costumeId);
  const costumeName = item ? item.name : 'KOSTIUM';

  if (!notice) {
    notice = document.createElement('div');
    notice.id = 'creator-costume-notice';
    notice.className = 'creator-costume-notice';
    notice.innerHTML = `
      <div class="creator-costume-notice-text"></div>
      <button type="button" class="creator-costume-unequip-btn" id="creator-costume-unequip-btn">ZDEJMIJ</button>
    `;
    previewCol.appendChild(notice);
    const btn = notice.querySelector('#creator-costume-unequip-btn');
    if (btn) {
      btn.addEventListener('mouseenter', () => playUiHover());
      btn.addEventListener('click', () => {
        playUiClick();
        const cur = getEquippedShopCosmetics().costumeSkin;
        if (cur) {
          unequipShopItem(cur);
          syncShopCosmeticsToPlayer();
          applyAppearance(ui);
        }
      });
    }
  }

  notice.style.display = 'flex';
  const textEl = notice.querySelector('.creator-costume-notice-text');
  if (textEl) {
    textEl.textContent = `AKTYWNY KOSTIUM: ${costumeName}`;
    textEl.title = 'Kostium nadpisuje bazowy ubior operatora.';
  }
}
