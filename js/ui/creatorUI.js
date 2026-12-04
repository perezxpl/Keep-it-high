// =============================================================================
// JS/UI/CREATORUI.JS - Personalizacja wyglądu, klasy kreatora i podgląd 2D
// =============================================================================

import { CLASSES } from '../classes/index.js';
import { playUiClick, playUiHover } from '../audio/index.js';
import { drawPlayer, setLocalPlayerCustomVisuals } from '../player/renderer.js';
import {
  DEFAULT_CLASS_APPEARANCES,
  CLASS_APPEARANCES_STORAGE_KEY,
  APPEARANCE_STORAGE_KEY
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

function buildCustomVisualsPayload(app) {
  return {
    hairStyle: app.hairStyle || 'buzzcut',
    hairColor: app.hairColor || '#18181b',
    beardStyle: app.beardStyle || 'clean',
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

export function loadAppearance(ui) {
  try {
    const rawClassData = localStorage.getItem(CLASS_APPEARANCES_STORAGE_KEY);
    if (rawClassData) {
      const parsed = JSON.parse(rawClassData);
      ui.classAppearances = {
        RAPTOR: { ...DEFAULT_CLASS_APPEARANCES.RAPTOR, ...(parsed.RAPTOR || {}) },
        STRIKER: { ...DEFAULT_CLASS_APPEARANCES.STRIKER, ...(parsed.STRIKER || {}) },
        ENFORCER: { ...DEFAULT_CLASS_APPEARANCES.ENFORCER, ...(parsed.ENFORCER || {}) }
      };
      if (parsed.ENFORCER && parsed.ENFORCER.headgearStyle === 'beret' && parsed.ENFORCER.headgearColor === '#7f1d1d') {
        ui.classAppearances.ENFORCER.headgearStyle = 'marcus_bandana';
        ui.classAppearances.ENFORCER.headgearColor = '#18181b';
      }
      if (parsed.ENFORCER && parsed.ENFORCER.torsoStyle === 'short_sleeve' && parsed.ENFORCER.torsoColor === '#b91c1c') {
        ui.classAppearances.ENFORCER.torsoStyle = 'sleeveless';
      }
    } else {
      const legacyRaw = localStorage.getItem(APPEARANCE_STORAGE_KEY);
      let legacyParsed = null;
      if (legacyRaw) {
        try { legacyParsed = JSON.parse(legacyRaw); } catch (_) {}
      }
      ui.classAppearances = {
        RAPTOR: { ...DEFAULT_CLASS_APPEARANCES.RAPTOR, ...(legacyParsed || {}) },
        STRIKER: { ...DEFAULT_CLASS_APPEARANCES.STRIKER },
        ENFORCER: { ...DEFAULT_CLASS_APPEARANCES.ENFORCER }
      };
      saveAppearance(ui);
    }
  } catch (e) {
    console.warn('[UI] Błąd odczytu wyglądu postaci z localStorage:', e);
    ui.classAppearances = {
      RAPTOR: { ...DEFAULT_CLASS_APPEARANCES.RAPTOR },
      STRIKER: { ...DEFAULT_CLASS_APPEARANCES.STRIKER },
      ENFORCER: { ...DEFAULT_CLASS_APPEARANCES.ENFORCER }
    };
  }
  if (!ui.activeCreatorClass || !ui.classAppearances[ui.activeCreatorClass]) {
    ui.activeCreatorClass = 'RAPTOR';
  }
  ui.appearance = ui.classAppearances[ui.activeCreatorClass];
}

export function saveAppearance(ui) {
  try {
    localStorage.setItem(CLASS_APPEARANCES_STORAGE_KEY, JSON.stringify(ui.classAppearances));
    localStorage.setItem(APPEARANCE_STORAGE_KEY, JSON.stringify(ui.classAppearances[ui.activeCreatorClass] || ui.appearance));
  } catch (e) {
    console.warn('[UI] Błąd zapisu wyglądu postaci do localStorage:', e);
  }
}

export function applyAppearance(ui, classId = ui.activeCreatorClass) {
  const cid = String(classId || 'RAPTOR').toUpperCase();
  const app = ui.classAppearances[cid] || ui.appearance || DEFAULT_CLASS_APPEARANCES.RAPTOR;
  const custom = buildCustomVisualsPayload(app);
  setLocalPlayerCustomVisuals(custom);
  if (ui.creatorDummyPlayer) {
    ui.creatorDummyPlayer.customVisuals = { ...custom };
    ui.creatorDummyPlayer._hairImpulse = 1.0;
  }
  if (typeof window !== 'undefined' && window.player) {
    const curClassId = String(window.player.currentClass?.id || 'RAPTOR').toUpperCase();
    if (curClassId === cid) {
      window.player.customVisuals = { ...(window.player.customVisuals || {}), ...custom };
      window.player._hairImpulse = 1.0;
    }
  }
  if (typeof window !== 'undefined' && typeof window.refreshLobbyHeroPreview === 'function') {
    window.refreshLobbyHeroPreview();
  }
}

export function applyAppearanceForClass(ui, classId, targetPlayer = (typeof window !== 'undefined' ? window.player : null)) {
  const cid = String(classId || 'RAPTOR').toUpperCase();
  const app = ui.classAppearances?.[cid] || ui.classAppearances?.RAPTOR || DEFAULT_CLASS_APPEARANCES.RAPTOR;
  const custom = buildCustomVisualsPayload(app);
  setLocalPlayerCustomVisuals(custom);
  if (targetPlayer) {
    targetPlayer.customVisuals = { ...(targetPlayer.customVisuals || {}), ...custom };
    targetPlayer._hairImpulse = 1.0;
  }
}

export function selectClass(ui, classId) {
  ui.selectedClassId = classId;
  applyAppearanceForClass(ui, classId);
}

export function updatePersonalGearTabUI(ui) {
  const cid = String(ui.activeCreatorClass || 'RAPTOR').toUpperCase();
  const tabBtn = document.getElementById('creator-tab-btn-gear');
  const tabText = document.getElementById('creator-gear-tab-text');
  const headerTitle = document.getElementById('creator-gear-header-title');

  let tabLabel = 'JETPACK';
  let headerText = 'PLECAK ODRZUTOWY (JETPACK)';
  let tooltip = 'Fason i barwa napędu jetpacka';

  if (tabBtn) tabBtn.style.display = '';

  if (cid === 'STRIKER') {
    tabLabel = 'ROCKET BOOTS';
    headerText = 'BUTY ODRZUTOWE (ROCKET BOOTS)';
    tooltip = 'Fason i barwa dysz butów odrzutowych';
  } else if (cid === 'ENFORCER') {
    tabLabel = 'TŁOKI KINETYCZNE';
    headerText = 'TŁOKI KINETYCZNE / SIŁOWNIKI ŁYDEK';
    tooltip = 'Tłoki pneumatyczne i sprężyny kompresyjne';
  }

  if (tabBtn) tabBtn.title = tooltip;
  if (tabText) tabText.textContent = tabLabel;
  if (headerTitle) headerTitle.textContent = headerText;
}

export function showCreatorClassSelectView(ui) {
  openCreatorClassEditor(ui, ui.activeCreatorClass || 'RAPTOR');
}

export function openCreatorClassEditor(ui, classId = 'RAPTOR') {
  const cid = String(classId || 'RAPTOR').toUpperCase();
  ui.creatorView = 'editor';
  switchCreatorClass(ui, cid, false);

  const editorView = document.getElementById('creator-editor-view');
  if (editorView) editorView.style.display = 'flex';

  const titleEl = document.getElementById('creator-modal-title');
  const subEl = document.getElementById('creator-modal-subtitle');
  if (titleEl) titleEl.textContent = 'KREATOR POSTACI';
  if (subEl) subEl.textContent = 'PERSONALIZACJA WYGLĄDU OPERATORA';

  startCreatorPreview(ui);
}

export function switchCreatorClass(ui, classId = 'RAPTOR', playSound = true) {
  const cid = String(classId || 'RAPTOR').toUpperCase();
  ui.activeCreatorClass = cid;
  if (!ui.classAppearances[cid]) {
    ui.classAppearances[cid] = { ...(DEFAULT_CLASS_APPEARANCES[cid] || DEFAULT_CLASS_APPEARANCES.RAPTOR) };
  }
  ui.appearance = ui.classAppearances[cid];

  document.querySelectorAll('.creator-class-tab-btn').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.creatorClass === cid);
  });

  const activeClassObj = CLASSES[cid] || CLASSES.RAPTOR;
  const bodyDef = activeClassObj?.body || { w: 24, h: 70, thighLen: 25, shinLen: 24, upperArmLen: 14, forearmLen: 13 };
  if (ui.creatorDummyPlayer) {
    ui.creatorDummyPlayer.currentClass = activeClassObj;
    ui.creatorDummyPlayer.w = bodyDef.w;
    ui.creatorDummyPlayer.h = bodyDef.h;
    ui.creatorDummyPlayer.x = -bodyDef.w / 2;
    ui.creatorDummyPlayer.y = -bodyDef.h;
    ui.creatorDummyPlayer.thighLen = bodyDef.thighLen;
    ui.creatorDummyPlayer.shinLen = bodyDef.shinLen;
    ui.creatorDummyPlayer.upperArmLen = bodyDef.upperArmLen;
    ui.creatorDummyPlayer.forearmLen = bodyDef.forearmLen;
    ui.creatorDummyPlayer.customVisuals = { ...ui.appearance };
    ui.creatorDummyPlayer._hairImpulse = 1.0;
  }

  updatePersonalGearTabUI(ui);
  syncAllCreatorSelectionsUI(ui);
  renderCurrentCreatorTabTiles(ui);
  renderCreatorJetpackTiles(ui);
  applyAppearance(ui, cid);
}

export function renderCurrentCreatorTabTiles(ui) {
  const tabId = ui.activeCreatorTab || 'hair';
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
  const activeClassObj = CLASSES[ui.activeCreatorClass] || CLASSES.RAPTOR;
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
      customVisuals: { ...(ui.appearance || DEFAULT_CLASS_APPEARANCES.RAPTOR) },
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
    ui.creatorDummyPlayer.customVisuals = { ...(ui.appearance || DEFAULT_CLASS_APPEARANCES.RAPTOR) };
    ui.creatorDummyPlayer._hairImpulse = 1.0;
  }

  applyAppearance(ui);
  updatePersonalGearTabUI(ui);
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
  const activeClassObj = CLASSES[ui.activeCreatorClass] || CLASSES.RAPTOR;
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
      const classId = btn.dataset.creatorClass;
      if (!classId) return;
      playUiClick();
      switchCreatorClass(ui, classId);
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
