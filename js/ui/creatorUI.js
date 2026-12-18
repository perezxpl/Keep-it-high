// =============================================================================
// JS/UI/CREATORUI.JS - Personalizacja wyglądu, klasy kreatora i podgląd 2D
// =============================================================================

import { CLASSES } from '../classes/index.js';
import { playUiClick, playUiHover } from '../audio/index.js';
import { drawPlayer, setLocalPlayerCustomVisuals } from '../player/renderer.js';
import {
  DEFAULT_GENDER_APPEARANCES,
  LEGACY_CLASS_APPEARANCES_STORAGE_KEY,
  GENDER_APPEARANCES_STORAGE_KEY,
  GENDER_STORAGE_KEY,
  APPEARANCE_STORAGE_KEY,
  toGenderId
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
      const legacyMale = (legacyClasses && (legacyClasses.STRIKER || legacyClasses.RAPTOR)) || legacySingle || {};
      ui.genderAppearances = defaults();
      ui.genderAppearances.male = { ...DEFAULT_GENDER_APPEARANCES.male, ...legacyMale };
      saveAppearance(ui);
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
  setLocalPlayerCustomVisuals(custom);
  if (ui.creatorDummyPlayer) {
    ui.creatorDummyPlayer.customVisuals = { ...custom };
    ui.creatorDummyPlayer.gender = gid;
    ui.creatorDummyPlayer._hairImpulse = 1.0;
  }
  if (typeof window !== 'undefined' && window.player) {
    if (toGenderId(window.player.gender) === gid) {
      window.player.customVisuals = { ...(window.player.customVisuals || {}), ...custom };
      window.player._hairImpulse = 1.0;
    }
  }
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

export function openCreatorGenderEditor(ui, genderId = 'male') {
  ui.creatorView = 'editor';
  switchCreatorGender(ui, genderId, false);

  const editorView = document.getElementById('creator-editor-view');
  if (editorView) editorView.style.display = 'flex';

  const titleEl = document.getElementById('creator-modal-title');
  const subEl = document.getElementById('creator-modal-subtitle');
  if (titleEl) titleEl.textContent = 'KREATOR POSTACI';
  if (subEl) subEl.textContent = 'PERSONALIZACJA WYGLĄDU OPERATORA';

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
}

export function startCreatorPreview(ui) {
  stopCreatorPreview(ui);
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
    ui.creatorDummyPlayer.customVisuals = { ...(ui.appearance || DEFAULT_GENDER_APPEARANCES.male) };
    ui.creatorDummyPlayer._hairImpulse = 1.0;
  }

  applyAppearance(ui);
  updatePersonalGearTabUI(ui);
  updateBeardTabVisibility(ui, ui.activeCreatorGender);
  syncAllCreatorSelectionsUI(ui);
  renderCurrentCreatorTabTiles(ui);

  const tick = () => {
    drawCreatorPreviewFrame(ui);
    ui.creatorRafId = requestAnimationFrame(tick);
  };
  ui.creatorRafId = requestAnimationFrame(tick);
}

export function stopCreatorPreview(ui) {
  if (ui.creatorRafId) {
    cancelAnimationFrame(ui.creatorRafId);
    ui.creatorRafId = null;
  }
}

export function drawCreatorPreviewFrame(ui) {
  const canvas = document.getElementById('creator-preview-canvas');
  if (!canvas) return;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  if (ui.activeCreatorTab === 'jetpack') {
    const now = (typeof performance !== 'undefined' ? performance.now() : Date.now());
    if (!ui._lastJetpackTileTick || (now - ui._lastJetpackTileTick) > 35) {
      ui._lastJetpackTileTick = now;
      renderCreatorJetpackTiles(ui);
    }
  }

  const cw = canvas.width;
  const ch = canvas.height;
  ctx.clearRect(0, 0, cw, ch);

  ctx.save();
  ctx.strokeStyle = 'rgba(0, 229, 255, 0.06)';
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

  const floorScreenY = ch - 34;
  ctx.strokeStyle = 'rgba(16, 185, 129, 0.40)';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(28, floorScreenY);
  ctx.lineTo(cw - 28, floorScreenY);
  ctx.stroke();

  ctx.fillStyle = 'rgba(0, 0, 0, 0.45)';
  ctx.beginPath();
  ctx.ellipse(cw / 2, floorScreenY + 2, 26, 5, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  const dummy = ui.creatorDummyPlayer;
  if (!dummy) return;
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
  ctx.scale(1.65, 1.65);
  drawPlayer(ctx, 0, dummy);
  ctx.restore();
}

/**
 * Podpina zdarzenia DOM okna Kreatora Postaci (zamykanie, klasy, zakładki).
 */
export function bindCreatorDOM(ui) {
  const closeCreatorHandler = () => {
    playUiClick();
    if (ui.callbacks && typeof ui.callbacks.onCloseCreator === 'function') {
      ui.callbacks.onCloseCreator();
    }
  };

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
      if (e.target === creatorOverlay) closeCreatorHandler();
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
    editorDoneBtn.addEventListener('click', closeCreatorHandler);
  }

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
