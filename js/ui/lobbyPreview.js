// =============================================================================
// JS/UI/LOBBYPREVIEW.JS - PODGLAD BOHATERA LOBBY ORAZ LISTA GRACZY W POKOJU
// Czysty modul bez importow zwrotnych do lobbyHub.js / renderer.js / classes/
// =============================================================================

import { WEAPONS } from '../weapons/transform.js';
import { getStoredLoadout } from '../loadout/state.js';
import { getCurrentRank, getPlayerXP } from '../progression.js';
import { applyRankBadgeToElement } from './rankBadges.js';
import { getEquippedShopCosmetics } from '../shop/state.js';
import { DEFAULT_GENDER_APPEARANCES, toGenderId } from './uiState.js';
import { getPingTier } from '../network/ping.js';
import { getEffectivePlayerNick } from './lobbyTemplate.js';

const THROWABLE_LABELS = {
  GRENADE: 'GRANAT',
  MOLOTOV: 'MOLOTOW'
};

export const MIN_PREVIEW_STAGE_PX = 16;
export const MAX_PREVIEW_BUFFER_PX = 1024;
export const PREVIEW_RESIZE_THRESHOLD_PX = 2;

let _lobbyPreviewObserverBound = false;
let _lobbyResizeObserver = null;
let _observedStageEl = null;
let _previewRefreshCallback = null;
let _lobbyPreviewResizeRafId = null;
let _lobbyVisibilityBound = false;
let _activeLobbyLoopState = null;

const _boundContextCanvases = new WeakSet();
const _contextRestoreCallbacks = new WeakMap();
const _contextSizeCaches = new WeakMap();

const _syncSizeOut = {
  cw: 0,
  ch: 0,
  cssW: 0,
  cssH: 0,
  dpr: 1,
  scaleX: 1,
  scaleY: 1,
  resized: false,
  skipped: true
};

export function isPreviewContextLost(ctx) {
  return !!(ctx && typeof ctx.isContextLost === 'function' && ctx.isContextLost());
}

export function ensurePreviewContextListeners(canvas, sizeCache, onRestore) {
  if (!canvas || typeof canvas.addEventListener !== 'function') return;
  if (sizeCache) {
    _contextSizeCaches.set(canvas, sizeCache);
  }
  if (typeof onRestore === 'function') {
    _contextRestoreCallbacks.set(canvas, onRestore);
  }
  if (_boundContextCanvases.has(canvas)) return;
  _boundContextCanvases.add(canvas);

  canvas.addEventListener('contextlost', (e) => {
    if (e && typeof e.preventDefault === 'function') {
      e.preventDefault();
    }
  });

  canvas.addEventListener('contextrestored', () => {
    const cache = _contextSizeCaches.get(canvas);
    if (cache) {
      cache.cssW = 0;
      cache.cssH = 0;
      cache.dpr = 0;
      cache.cw = 0;
      cache.ch = 0;
    }
    const cb = _contextRestoreCallbacks.get(canvas);
    if (typeof cb === 'function') {
      cb();
    }
  });
}

export function cancelPendingLobbyPreviewRefresh() {
  if (_lobbyPreviewResizeRafId !== null) {
    if (typeof cancelAnimationFrame === 'function') {
      cancelAnimationFrame(_lobbyPreviewResizeRafId);
    }
    _lobbyPreviewResizeRafId = null;
  }
}

export function syncPreviewCanvasSize(canvas, sizeCache) {
  if (!canvas) {
    _syncSizeOut.cw = 0;
    _syncSizeOut.ch = 0;
    _syncSizeOut.cssW = 0;
    _syncSizeOut.cssH = 0;
    _syncSizeOut.dpr = 1;
    _syncSizeOut.scaleX = 1;
    _syncSizeOut.scaleY = 1;
    _syncSizeOut.resized = false;
    _syncSizeOut.skipped = true;
    return _syncSizeOut;
  }
  const stageEl = canvas.parentElement;
  const rawW = stageEl ? stageEl.clientWidth : 0;
  const rawH = stageEl ? stageEl.clientHeight : 0;

  if (
    !Number.isFinite(rawW) ||
    !Number.isFinite(rawH) ||
    rawW < MIN_PREVIEW_STAGE_PX ||
    rawH < MIN_PREVIEW_STAGE_PX
  ) {
    _syncSizeOut.cw = canvas.width || 0;
    _syncSizeOut.ch = canvas.height || 0;
    _syncSizeOut.cssW = 0;
    _syncSizeOut.cssH = 0;
    _syncSizeOut.dpr = 1;
    _syncSizeOut.scaleX = 1;
    _syncSizeOut.scaleY = 1;
    _syncSizeOut.resized = false;
    _syncSizeOut.skipped = true;
    return _syncSizeOut;
  }

  const cssW = Math.round(rawW);
  const cssH = Math.round(rawH);
  const dpr = Math.min((typeof window !== 'undefined' && window.devicePixelRatio) || 1, 2);
  const rawTargetW = Math.round(cssW * dpr);
  const rawTargetH = Math.round(cssH * dpr);
  const clampScale = Math.min(1, MAX_PREVIEW_BUFFER_PX / Math.max(rawTargetW, rawTargetH));
  const targetW = Math.max(1, Math.round(rawTargetW * clampScale));
  const targetH = Math.max(1, Math.round(rawTargetH * clampScale));

  const dw = Math.abs((canvas.width || 0) - targetW);
  const dh = Math.abs((canvas.height || 0) - targetH);
  const hasValidCache = !!(sizeCache && sizeCache.cw > 0 && sizeCache.ch > 0 && sizeCache.dpr === dpr);
  const resized = !hasValidCache || dw >= PREVIEW_RESIZE_THRESHOLD_PX || dh >= PREVIEW_RESIZE_THRESHOLD_PX;

  let activeW = canvas.width || targetW;
  let activeH = canvas.height || targetH;
  if (resized) {
    canvas.width = targetW;
    canvas.height = targetH;
    activeW = targetW;
    activeH = targetH;
    if (sizeCache) {
      sizeCache.cssW = cssW;
      sizeCache.cssH = cssH;
      sizeCache.dpr = dpr;
      sizeCache.cw = targetW;
      sizeCache.ch = targetH;
    }
  }

  _syncSizeOut.cw = activeW;
  _syncSizeOut.ch = activeH;
  _syncSizeOut.cssW = cssW;
  _syncSizeOut.cssH = cssH;
  _syncSizeOut.dpr = dpr;
  _syncSizeOut.scaleX = activeW / cssW;
  _syncSizeOut.scaleY = activeH / cssH;
  _syncSizeOut.resized = resized;
  _syncSizeOut.skipped = false;
  return _syncSizeOut;
}

export function ensureLobbyPreviewObservers(canvas, onResize) {
  if (typeof onResize === 'function') {
    _previewRefreshCallback = onResize;
  }
  if (typeof window === 'undefined' || typeof document === 'undefined') return;

  const scheduleRefresh = () => {
    if (_lobbyPreviewResizeRafId !== null) return;
    if (typeof requestAnimationFrame === 'function') {
      _lobbyPreviewResizeRafId = requestAnimationFrame(() => {
        _lobbyPreviewResizeRafId = null;
        if (typeof _previewRefreshCallback === 'function') {
          _previewRefreshCallback();
        }
      });
    } else if (typeof _previewRefreshCallback === 'function') {
      _previewRefreshCallback();
    }
  };

  if (typeof ResizeObserver === 'function' && canvas && canvas.parentElement) {
    const stageEl = canvas.parentElement;
    if (!_lobbyResizeObserver) {
      _lobbyResizeObserver = new ResizeObserver(scheduleRefresh);
    }
    if (_observedStageEl !== stageEl) {
      if (_observedStageEl) {
        try { _lobbyResizeObserver.unobserve(_observedStageEl); } catch (_) {}
      }
      _observedStageEl = stageEl;
      try { _lobbyResizeObserver.observe(stageEl); } catch (_) {}
    }
  }

  if (!_lobbyPreviewObserverBound) {
    _lobbyPreviewObserverBound = true;
    window.addEventListener('resize', scheduleRefresh);
    document.addEventListener('fullscreenchange', scheduleRefresh);
    document.addEventListener('webkitfullscreenchange', scheduleRefresh);
    if (window.visualViewport && typeof window.visualViewport.addEventListener === 'function') {
      window.visualViewport.addEventListener('resize', scheduleRefresh);
    }
  }
}

export function isLobbyHeroStageVisible(canvas, lobbyState) {
  if (!canvas || canvas.isConnected === false) return false;
  if (lobbyState && lobbyState.activeTab && lobbyState.activeTab !== 'quick' && lobbyState.activeTab !== 'room') {
    return false;
  }
  if (typeof document !== 'undefined') {
    if (document.hidden) return false;
    const screenEl = document.getElementById('screen-arena-select');
    if (screenEl && screenEl.classList && screenEl.classList.contains('hidden')) {
      return false;
    }
    const splitEl = document.getElementById('lobby-split-layout');
    if (splitEl && splitEl.classList && splitEl.classList.contains('hidden')) {
      return false;
    }
  }
  const stageEl = canvas.parentElement;
  if (!stageEl) return false;
  return stageEl.clientWidth >= MIN_PREVIEW_STAGE_PX && stageEl.clientHeight >= MIN_PREVIEW_STAGE_PX;
}

function formatEquipmentLabel(weaponObj, fallbackId) {
  if (weaponObj && weaponObj.name) return String(weaponObj.name).toUpperCase();
  const key = String(fallbackId || '').toUpperCase();
  return THROWABLE_LABELS[key] || key || '-';
}

export function resolveLobbyHeroLoadout(p) {
  const armory = p?.armoryLoadout || getStoredLoadout();
  const slots = armory?.pocket1?.slots || p?.loadout?.pocket1?.slots || ['AK47', 'GLOCK', 'KNIFE'];
  const primaryId = slots[0] || 'AK47';
  const secondaryId = slots[1] || 'GLOCK';
  const meleeId = slots[2] || 'KNIFE';
  const throwableId = (armory?.pocket2?.throwables && armory.pocket2.throwables[0])
    || (p?.loadout?.pocket2?.throwables && p.loadout.pocket2.throwables[0])
    || 'GRENADE';
  const primaryObj = WEAPONS[primaryId] || WEAPONS.AK47 || null;
  const secondaryObj = WEAPONS[secondaryId] || WEAPONS.GLOCK || null;
  return {
    primaryId,
    secondaryId,
    meleeId,
    throwableId,
    primaryObj,
    secondaryObj,
    primaryLabel: formatEquipmentLabel(primaryObj, primaryId),
    secondaryLabel: formatEquipmentLabel(secondaryObj, secondaryId),
    throwableLabel: THROWABLE_LABELS[String(throwableId).toUpperCase()] || formatEquipmentLabel(WEAPONS[throwableId], throwableId),
    gadgetLabel: 'JETPACK'
  };
}

function drawLobbyHeroCanvasFrame(canvas, lobbyState, drawPlayer) {
  if (!canvas || typeof canvas.getContext !== 'function') return false;
  const dummy = lobbyState && lobbyState.heroDummyPlayer;
  if (!dummy || typeof drawPlayer !== 'function') return false;

  const ctx = canvas.getContext('2d');
  if (!ctx || isPreviewContextLost(ctx)) return false;

  const sizeInfo = syncPreviewCanvasSize(canvas, lobbyState._heroCanvasSize);
  if (sizeInfo.skipped) return false;
  const cssW = sizeInfo.cssW;
  const cssH = sizeInfo.cssH;

  if (typeof ctx.setTransform === 'function') {
    ctx.setTransform(sizeInfo.scaleX, 0, 0, sizeInfo.scaleY, 0, 0);
  }
  ctx.clearRect(0, 0, cssW, cssH);

  // Jednolita skala (scaleX === scaleY) dla sylwetki z jetpackiem i bronia glowna w dloniach
  const marginX = Math.max(8, cssW * 0.05);
  const marginY = Math.max(8, cssH * 0.07);
  const availW = Math.max(40, cssW - marginX * 2);
  const availH = Math.max(40, cssH - marginY * 2);
  const isSniper = lobbyState._heroPrimaryId === 'SNIPER';
  const worldSpanW = isSniper ? 116 : 106;
  const worldSpanH = 102;
  const heroScale = Math.max(0.75, Math.min(2.15, availW / worldSpanW, availH / worldSpanH));
  const pivotOffsetX = (isSniper ? 17 : 13) * heroScale;
  const pivotX = (cssW * 0.5) - pivotOffsetX;
  const floorY = Math.min(cssH - marginY - 4, (cssH * 0.5) + 41 * heroScale);

  // Siatka taktyczna i linia gruntu
  ctx.save();
  ctx.strokeStyle = 'rgba(0, 229, 255, 0.06)';
  ctx.lineWidth = 1;
  const gridStep = 24;
  for (let gx = gridStep; gx < cssW; gx += gridStep) {
    ctx.beginPath(); ctx.moveTo(gx, 0); ctx.lineTo(gx, cssH); ctx.stroke();
  }
  for (let gy = gridStep; gy < cssH; gy += gridStep) {
    ctx.beginPath(); ctx.moveTo(0, gy); ctx.lineTo(cssW, gy); ctx.stroke();
  }
  const padX = Math.min(22, cssW * 0.1);
  ctx.strokeStyle = 'rgba(56, 189, 248, 0.45)';
  ctx.lineWidth = 1.5;
  ctx.beginPath(); ctx.moveTo(padX, floorY); ctx.lineTo(cssW - padX, floorY); ctx.stroke();
  ctx.fillStyle = 'rgba(0, 0, 0, 0.48)';
  ctx.beginPath(); ctx.ellipse(pivotX, floorY + 2, 18 * heroScale, 3.2 * heroScale, 0, 0, Math.PI * 2); ctx.fill();
  ctx.restore();

  ctx.save();
  ctx.translate(pivotX, floorY);
  ctx.scale(heroScale, heroScale);
  drawPlayer(ctx, 0, dummy);
  ctx.restore();
  return true;
}

function scheduleLobbyHeroTick(lobbyState) {
  if (!lobbyState || !lobbyState._heroLoopActive) return;
  if (lobbyState._heroRafId !== null && lobbyState._heroRafId !== undefined) return;
  if (typeof requestAnimationFrame !== 'function') return;
  if (typeof document !== 'undefined' && document.hidden) return;

  const tick = (nowMs) => {
    lobbyState._heroRafId = null;
    if (!lobbyState._heroLoopActive) return;
    if (typeof document !== 'undefined' && document.hidden) {
      lobbyState._heroLastFrameMs = 0;
      return;
    }
    const canvas = (typeof document !== 'undefined')
      ? document.getElementById('lobby-hero-preview-canvas')
      : null;
    if (!isLobbyHeroStageVisible(canvas, lobbyState)) {
      stopLobbyHeroPreviewLoop(lobbyState);
      return;
    }
    const prevMs = lobbyState._heroLastFrameMs || 0;
    const curMs = Number.isFinite(nowMs) ? nowMs : (typeof performance !== 'undefined' ? performance.now() : 0);
    const dtSec = (prevMs > 0 && curMs >= prevMs)
      ? Math.max(0, Math.min(0.05, (curMs - prevMs) * 0.001))
      : (1 / 60);
    lobbyState._heroLastFrameMs = curMs;

    const dummy = lobbyState.heroDummyPlayer;
    if (dummy) {
      dummy.idleTime = (Number.isFinite(dummy.idleTime) ? dummy.idleTime : 0) + dtSec;
    }
    const drawPlayerFn = lobbyState._heroLoopDeps && lobbyState._heroLoopDeps.drawPlayer;
    drawLobbyHeroCanvasFrame(canvas, lobbyState, drawPlayerFn);

    if (lobbyState._heroLoopActive) {
      scheduleLobbyHeroTick(lobbyState);
    }
  };

  lobbyState._heroRafId = requestAnimationFrame(tick);
}

function ensureLobbyVisibilityListener() {
  if (_lobbyVisibilityBound || typeof document === 'undefined' || typeof document.addEventListener !== 'function') return;
  _lobbyVisibilityBound = true;
  document.addEventListener('visibilitychange', () => {
    const st = _activeLobbyLoopState;
    if (!st) return;
    if (document.hidden) {
      if (st._heroRafId !== null && st._heroRafId !== undefined && typeof cancelAnimationFrame === 'function') {
        cancelAnimationFrame(st._heroRafId);
      }
      st._heroRafId = null;
      st._heroLastFrameMs = 0;
    } else if (st._heroLoopActive) {
      const canvas = document.getElementById('lobby-hero-preview-canvas');
      if (isLobbyHeroStageVisible(canvas, st)) {
        st._heroLastFrameMs = 0;
        scheduleLobbyHeroTick(st);
      } else {
        stopLobbyHeroPreviewLoop(st);
      }
    }
  });
}

export function startLobbyHeroPreviewLoop(ui, lobbyState, deps) {
  if (!lobbyState) return false;
  lobbyState._heroLoopUi = ui || lobbyState._heroLoopUi || null;
  if (deps) lobbyState._heroLoopDeps = deps;
  _activeLobbyLoopState = lobbyState;
  ensureLobbyVisibilityListener();

  const canvas = (typeof document !== 'undefined')
    ? document.getElementById('lobby-hero-preview-canvas')
    : null;
  if (!isLobbyHeroStageVisible(canvas, lobbyState)) {
    stopLobbyHeroPreviewLoop(lobbyState);
    return false;
  }

  lobbyState._heroLoopActive = true;
  if (lobbyState._heroRafId !== null && lobbyState._heroRafId !== undefined) {
    return true;
  }
  lobbyState._heroLastFrameMs = 0;
  scheduleLobbyHeroTick(lobbyState);
  return true;
}

export function stopLobbyHeroPreviewLoop(lobbyState) {
  cancelPendingLobbyPreviewRefresh();
  if (!lobbyState) return;
  lobbyState._heroLoopActive = false;
  lobbyState._heroLastFrameMs = 0;
  if (lobbyState._heroRafId !== null && lobbyState._heroRafId !== undefined) {
    if (typeof cancelAnimationFrame === 'function') {
      cancelAnimationFrame(lobbyState._heroRafId);
    }
    lobbyState._heroRafId = null;
  }
}

export function renderLobbyHeroPreviewWithDeps(ui, lobbyState, { CLASSES, drawPlayer }) {
  const canvas = document.getElementById('lobby-hero-preview-canvas');
  const p = (typeof window !== 'undefined' && window.player) ? window.player : null;
  const genderId = toGenderId((ui && ui.selectedGender) || p?.gender);
  const classObj = CLASSES.STRIKER;

  const nick = getEffectivePlayerNick();
  const rank = getCurrentRank(getPlayerXP());
  const loadoutInfo = resolveLobbyHeroLoadout(p);
  lobbyState._heroPrimaryId = loadoutInfo.primaryId;

  // Aktualizacja identyfikatorow i karty profilu
  const heroNick = document.getElementById('lobby-hero-nick');
  const heroRank = document.getElementById('lobby-hero-rank');
  const heroBadge = document.getElementById('lobby-hero-badge');
  const heroWeapon = document.getElementById('lobby-hero-weapon');
  const heroSecondary = document.getElementById('lobby-hero-secondary');
  const heroThrowable = document.getElementById('lobby-hero-throwable');
  const heroGadget = document.getElementById('lobby-hero-gadget');
  if (heroNick) heroNick.textContent = nick.toUpperCase();
  if (heroRank) heroRank.textContent = rank.name.toUpperCase();
  if (heroBadge) applyRankBadgeToElement(heroBadge, rank.id);
  if (heroWeapon) heroWeapon.textContent = loadoutInfo.primaryLabel;
  if (heroSecondary) heroSecondary.textContent = loadoutInfo.secondaryLabel;
  if (heroThrowable) heroThrowable.textContent = loadoutInfo.throwableLabel;
  if (heroGadget) heroGadget.textContent = loadoutInfo.gadgetLabel;

  if (!canvas || typeof canvas.getContext !== 'function') return;
  if (!lobbyState._heroCanvasSize) {
    lobbyState._heroCanvasSize = { cssW: 0, cssH: 0, dpr: 0, cw: 0, ch: 0 };
  }
  const triggerRefresh = () => {
    renderLobbyHeroPreviewWithDeps(lobbyState._uiRef || ui, lobbyState, { CLASSES, drawPlayer });
  };
  ensurePreviewContextListeners(canvas, lobbyState._heroCanvasSize, triggerRefresh);
  ensureLobbyPreviewObservers(canvas, triggerRefresh);

  if (!isLobbyHeroStageVisible(canvas, lobbyState)) {
    stopLobbyHeroPreviewLoop(lobbyState);
    return;
  }

  const bodyDef = classObj.body || { w: 24, h: 70, thighLen: 25, shinLen: 24, upperArmLen: 14, forearmLen: 13 };
  const app = (ui && ui.genderAppearances && ui.genderAppearances[genderId])
    || DEFAULT_GENDER_APPEARANCES[genderId];

  if (!lobbyState.heroDummyPlayer) {
    lobbyState.heroDummyPlayer = {
      _isCreatorPreview: true,
      _isCreatorDummy: true,
      onGround: true,
      isJumping: false,
      isProne: false,
      isCrouching: false,
      state: 'STAND',
      vx: 0,
      vy: 0,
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
      loadout: {
        pocket1: { slots: ['AK47', 'GLOCK', 'KNIFE'], activeSlotIndex: 0 },
        pocket2: { throwables: ['GRENADE'], activeThrowableIndex: 0 }
      },
      pose: { initialized: false }
    };
  }

  const dummy = lobbyState.heroDummyPlayer;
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
  const eqCos = getEquippedShopCosmetics();
  dummy._isLobbyPreview = true;
  dummy.customVisuals = {
    ...app,
    gender: genderId,
    hasVest: false,
    hasHelmet: false,
    jetpackSkin: eqCos.wingsId,
    bootsSkin: eqCos.bootsId,
    trailEffect: eqCos.effectId,
    headSkin: eqCos.headSkin,
    costumeSkin: eqCos.costumeSkin
  };
  dummy._visualsDirty = true;
  dummy.hasVest = false;
  dummy.vestHp = 0;
  dummy.vestMaxHp = 60;
  dummy.hasHelmet = false;
  dummy.isJuggernaut = false;
  dummy.burnTimer = 0;
  dummy.burnIntensity = 0;
  dummy.isAcidDying = false;
  dummy.loadout.pocket1.slots[0] = loadoutInfo.primaryId;
  dummy.loadout.pocket1.slots[1] = loadoutInfo.secondaryId;
  dummy.loadout.pocket1.slots[2] = loadoutInfo.meleeId;
  dummy.loadout.pocket1.activeSlotIndex = 0;
  dummy.loadout.pocket2.throwables[0] = loadoutInfo.throwableId;
  dummy.currentWeapon = loadoutInfo.primaryObj;
  dummy.isHolstered = !loadoutInfo.primaryObj;
  dummy.holsterWeight = loadoutInfo.primaryObj ? 0.0 : 1.0;
  // Naturalna poza gotowosci: lekko opuszczona lufa broni glownej
  dummy.aimAngle = 0.22;
  dummy.aimX = Math.cos(dummy.aimAngle) * 140;
  dummy.aimY = -36 + Math.sin(dummy.aimAngle) * 140;

  drawLobbyHeroCanvasFrame(canvas, lobbyState, drawPlayer);
}

export function renderRoomPlayersListView({
  wsState,
  networkState,
  lobbyHubState,
  localPing,
  remotePlayers,
  botActive,
  botCount
}) {
  const listEl = document.getElementById('lobby-room-players-list');
  if (!listEl) return;
  const nick = getEffectivePlayerNick();
  const genderId = toGenderId((lobbyHubState._uiRef && lobbyHubState._uiRef.selectedGender) || window.player?.gender);
  const useWs = !!(wsState && wsState.connected && wsState.roomId);
  const isHost = useWs ? !!wsState.isHost : (!networkState.isConnected || networkState.isHost);

  const entries = [];
  if (useWs && Array.isArray(wsState.roomPlayers) && wsState.roomPlayers.length > 0) {
    for (const p of wsState.roomPlayers) {
      if (!p) continue;
      const isMe = wsState.socketId && p.id === wsState.socketId;
      const pIsHost = wsState.hostId ? (p.id === wsState.hostId) : (isMe && wsState.isHost);
      const rawPing = (typeof p.pingMs === 'number' && Number.isFinite(p.pingMs))
        ? Math.round(p.pingMs)
        : (isMe ? localPing : null);
      entries.push({
        name: `${String(p.name || 'GRACZ').toUpperCase()}${isMe ? ' [TY]' : ''}`,
        role: pIsHost ? 'HOST' : 'GRACZ',
        team: p.team || 'CYAN',
        genderId: toGenderId(p.gender || p.customVisuals?.gender),
        isLocal: !!isMe,
        pingMs: rawPing
      });
    }
  } else {
    entries.push({
      name: `${nick.toUpperCase()} [TY]`,
      role: isHost ? 'HOST' : 'KLIENT',
      team: 'CYAN',
      genderId,
      isLocal: true,
      pingMs: localPing
    });
    const remotes = Array.isArray(remotePlayers) ? remotePlayers : [];
    for (const rp of remotes) {
      if (!rp) continue;
      entries.push({
        name: String(rp.name || 'GRACZ').toUpperCase(),
        role: isHost ? 'KLIENT' : 'HOST',
        team: rp.team || 'ORANGE',
        genderId: toGenderId(rp.gender || rp.customVisuals?.gender),
        isLocal: false,
        pingMs: null
      });
    }
  }

  const isOpenVis = useWs
    ? (wsState.visibility === 'open')
    : (lobbyHubState.roomVisibility === 'public');

  listEl.innerHTML = '';
  for (const p of entries) {
    const row = document.createElement('div');
    row.className = `lobby-room-player-row${p.isLocal ? ' is-local' : ''}`;
    const nameSpan = document.createElement('span');
    nameSpan.textContent = p.name;
    const rightWrap = document.createElement('span');
    rightWrap.className = 'lobby-room-player-meta';
    const roleSpan = document.createElement('span');
    roleSpan.style.color = p.role === 'HOST' ? '#00e5ff' : '#38bdf8';
    roleSpan.textContent = p.role;
    rightWrap.appendChild(roleSpan);
    if (typeof p.pingMs === 'number' && Number.isFinite(p.pingMs)) {
      const pingSpan = document.createElement('span');
      const pTier = getPingTier(p.pingMs, 'online');
      pingSpan.className = `lobby-room-player-ping tier-${pTier}`;
      pingSpan.textContent = `${p.pingMs} ms`;
      rightWrap.appendChild(pingSpan);
    }
    row.appendChild(nameSpan);
    row.appendChild(rightWrap);
    listEl.appendChild(row);
  }

  const botRow = document.createElement('div');
  botRow.className = 'lobby-room-player-row';
  const botLbl = document.createElement('span');
  botLbl.style.color = '#94a3b8';
  botLbl.textContent = botActive ? `BOTY AI W POKOJU: ${botCount}` : 'BOTY AI: WYLACZONE';
  const botTag = document.createElement('span');
  botTag.style.color = '#64748b';
  botTag.textContent = isOpenVis ? 'DOBIERANIE OTWARTE' : 'TYLKO ZAPROSZENIA';
  botRow.appendChild(botLbl);
  botRow.appendChild(botTag);
  listEl.appendChild(botRow);
}
