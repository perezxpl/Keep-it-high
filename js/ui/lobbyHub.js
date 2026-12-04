// =============================================================================
// JS/UI/LOBBYHUB.JS - GLOWNY LOBBY HUB (4 ZAKLADKI, SZYBKI MECZ, POKOJE, PODGLAD)
// =============================================================================

import { CLASSES } from '../classes/index.js';
import { playUiClick, playUiHover } from '../audio/index.js';
import { drawPlayer } from '../player/renderer.js';
import { WEAPONS } from '../weapons/transform.js';
import { getStoredLoadout } from '../loadout/state.js';
import { renderArmoryUI } from '../loadout/armoryUI.js';
import { renderKillstreakSelectors } from '../killstreaks/selectorUI.js';
import { getCurrentRank, getPlayerXP } from '../progression.js';
import { applyRankBadgeToElement } from './rankBadges.js';
import {
  deathmatchConfig,
  setDeathmatchMode,
  setDeathmatchPlayerTeam,
  DEATHMATCH_MODES
} from '../deathmatch/index.js';
import {
  getBotCount,
  getBotDifficulty,
  isBotEnabled,
  setBotCount,
  setBotDifficulty,
  setBotEnabled
} from '../bot.js';
import { isZombieModeActive, setZombieModeActive } from '../zombie/index.js';
import { syncDevBotButtonUI, syncDevZombieButtonUI } from '../dev/devPanel.js';
import { DEFAULT_CLASS_APPEARANCES, bindQuickTap } from './uiState.js';
import { openRanksModal } from './ranksUI.js';
import { saveSettings, syncFormControls } from './settingsUI.js';
import { initAllCreatorTiles } from './creatorTiles.js';
import { openCreatorClassEditor, stopCreatorPreview } from './creatorUI.js';
import { selectBriefingOperator, syncDeathmatchUI, updateMainMenuOperatorPreview } from './briefingUI.js';
import { toggleFullscreen, syncFullscreenButtonsUI } from './fullscreen.js';
import { networkState } from '../network/state.js';
import { hostRoom, joinRoom, disconnectNetwork } from '../network/peerSession.js';
import { getActiveRemotePlayers } from '../networkPlayers.js';
import {
  wsState,
  normalizeRoomCode,
  startDedicatedMatchmaking,
  startQuickMatchSearch,
  createDedicatedRoom,
  joinDedicatedRoomByCode,
  setDedicatedRoomVisibility,
  cancelDedicatedMatchmaking,
  enterMultiplayerMatch,
  getNetworkPingInfo
} from '../networkWebSocket.js';
import { getPingTier, formatPingLabel } from '../network/ping.js';

const ROOM_VISIBILITY_KEY = 'kih_lobby_room_visibility_v1';

export const ACTIVE_LOBBY_ARENAS = [
  {
    id: 'ARENA_2',
    key: 'arena-2',
    sector: 'SEKTOR 02',
    name: 'TOKSYCZNA RAFINERIA',
    shortDesc: 'Kompleks przemyslowy i zrzuty kwasu',
    img: './assets/arena2_preview.webp?v=clean_no_hud'
  },
  {
    id: 'ARENA_3',
    key: 'arena-3',
    sector: 'SEKTOR 03',
    name: 'TAJEMNICZA DZUNGLA',
    shortDesc: 'Mosty linowe, klify i nocna dzungla',
    img: './assets/arena3_preview.svg?v=v221_nocturnal_jungle_preview'
  },
  {
    id: 'ARENA_4',
    key: 'arena-4',
    sector: 'SEKTOR 04',
    name: 'OBSIDIAN CALDERA',
    shortDesc: 'Wulkaniczny krater, gejzery i magma',
    img: './assets/arena4_preview.svg?v=v410_obsidian_caldera'
  },
  {
    id: 'ARENA_5',
    key: 'arena-5',
    sector: 'SEKTOR 05',
    name: 'PREFABRYKATOR ORBITALNY',
    shortDesc: 'Rosnaca wieza kontenerow i utylizator',
    img: './assets/arena5_preview.svg?v=v1_prefab_tower'
  }
];

function loadSavedVisibility() {
  try {
    const val = localStorage.getItem(ROOM_VISIBILITY_KEY);
    return val === 'public' ? 'public' : 'private';
  } catch (_) {
    return 'private';
  }
}

export const lobbyHubState = {
  activeTab: 'quick', // 'quick' | 'room' | 'armory' | 'creator'
  quickMode: 'TDM',   // 'TDM' | 'FFA' | 'ZOMBIE'
  quickSource: 'online', // 'online' | 'bots'
  quickBotCount: 3,
  roomSubMode: 'create', // 'create' | 'join'
  roomArenaId: 'ARENA_2',
  roomMode: 'TDM', // 'TDM' | 'FFA' | 'ZOMBIE'
  roomVisibility: loadSavedVisibility(), // 'private' | 'public'
  pendingRoomCode: '',
  lastRandomArenaId: null,
  heroDummyPlayer: null,
  isBound: false,
  _uiRef: null
};

if (typeof window !== 'undefined') {
  window.lobbyRoomConfig = {
    get visibility() { return lobbyHubState.roomVisibility; },
    get arenaId() { return lobbyHubState.roomArenaId; },
    get mode() { return lobbyHubState.roomMode; }
  };
}

export function normalizeLobbyArenaId(arenaId) {
  const key = String(arenaId || 'ARENA_2').trim().toUpperCase();
  if (key === 'ARENA_5' || key === 'ARENA-5' || key === '5' || key === 'PREFAB_TOWER') return 'ARENA_5';
  if (key === 'ARENA_4' || key === 'ARENA-4' || key === '4' || key === 'OBSIDIAN_CALDERA' || key === 'CALDERA') return 'ARENA_4';
  if (key === 'ARENA_3' || key === 'ARENA-3' || key === '3' || key === 'ARENA_FOUNDRY') return 'ARENA_3';
  return 'ARENA_2';
}

export function pickRandomActiveArenaId() {
  const pool = ACTIVE_LOBBY_ARENAS.map(a => a.id);
  const filtered = pool.length > 1 && lobbyHubState.lastRandomArenaId
    ? pool.filter(id => id !== lobbyHubState.lastRandomArenaId)
    : pool;
  const chosen = filtered[Math.floor(Math.random() * filtered.length)] || 'ARENA_2';
  lobbyHubState.lastRandomArenaId = chosen;
  return chosen;
}

export async function copyTextSafely(text) {
  const value = String(text || '');
  if (!value) return false;
  if (typeof navigator !== 'undefined' && navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
    try {
      await navigator.clipboard.writeText(value);
      return true;
    } catch (_) {}
  }
  try {
    const ta = document.createElement('textarea');
    ta.value = value;
    ta.setAttribute('readonly', '');
    ta.contentEditable = 'true';
    ta.style.position = 'fixed';
    ta.style.left = '-9999px';
    document.body.appendChild(ta);
    ta.focus();
    ta.select();
    ta.setSelectionRange(0, value.length);
    const ok = document.execCommand('copy');
    document.body.removeChild(ta);
    return !!ok;
  } catch (_) {
    return false;
  }
}

export function isRoomSessionActive() {
  const p2pActive = !!(networkState && (networkState.isConnected || networkState.status === 'hosting' || networkState.status === 'connecting' || networkState.roomId));
  const wsRoomActive = !!(wsState && wsState.connected && wsState.roomId && !wsState.isQuickMatch);
  return p2pActive || wsRoomActive;
}

function getEffectivePlayerNick() {
  const nickInput = document.getElementById('operator-nick-input');
  const raw = (nickInput && nickInput.value)
    || (typeof window !== 'undefined' && window.player?.name)
    || (typeof localStorage !== 'undefined' && (localStorage.getItem('kih_operator_nick') || localStorage.getItem('kih_player_nick')))
    || 'OPERATOR';
  return String(raw).trim() || 'OPERATOR';
}

function applyLobbyModeToEngine(ui, modeKey) {
  const normalized = (modeKey === 'FFA' || modeKey === 'ZOMBIE') ? modeKey : 'TDM';
  if (normalized === 'ZOMBIE') {
    setZombieModeActive(true);
    setDeathmatchMode(DEATHMATCH_MODES.TDM);
    if (ui && ui.settings) {
      ui.settings.zombieMode = 'on';
      ui.settings.deathmatchMode = 'TDM';
    }
  } else {
    setZombieModeActive(false);
    setDeathmatchMode(normalized === 'FFA' ? DEATHMATCH_MODES.FFA : DEATHMATCH_MODES.TDM);
    if (ui && ui.settings) {
      ui.settings.zombieMode = 'off';
      ui.settings.deathmatchMode = normalized;
    }
  }
  if (ui) {
    saveSettings(ui);
    syncDeathmatchUI(ui);
    syncFormControls(ui);
  }
  if (typeof syncDevZombieButtonUI === 'function') syncDevZombieButtonUI();
}

export function renderLobbyHeroPreview(ui = lobbyHubState._uiRef) {
  const canvas = document.getElementById('lobby-hero-preview-canvas');
  const p = (typeof window !== 'undefined' && window.player) ? window.player : null;
  const classId = String((ui && ui.selectedClassId) || p?.currentClass?.id || 'STRIKER').toUpperCase();
  const classObj = CLASSES[classId] || CLASSES.STRIKER || CLASSES.RAPTOR;

  const nick = getEffectivePlayerNick();
  const rank = getCurrentRank(getPlayerXP());
  const armory = p?.armoryLoadout || getStoredLoadout();
  const slots = armory?.pocket1?.slots || p?.loadout?.pocket1?.slots || ['AK47', 'GLOCK', 'KNIFE'];
  const activeSlotIdx = armory?.pocket1?.activeSlotIndex || 0;
  const weaponId = slots[activeSlotIdx] || slots[0] || 'AK47';
  const weaponObj = WEAPONS[weaponId] || WEAPONS.AK47 || null;

  // Aktualizacja identyfikatorów i karty profilu
  const topNick = document.getElementById('lobby-topbar-nick');
  const topRank = document.getElementById('lobby-topbar-rank');
  const topBadge = document.getElementById('lobby-topbar-badge');
  if (topNick) topNick.textContent = nick.toUpperCase();
  if (topRank) topRank.textContent = rank.name.toUpperCase();
  if (topBadge) applyRankBadgeToElement(topBadge, rank.id);

  const heroNick = document.getElementById('lobby-hero-nick');
  const heroRank = document.getElementById('lobby-hero-rank');
  const heroClass = document.getElementById('lobby-hero-class');
  const heroWeapon = document.getElementById('lobby-hero-weapon');
  const stageBadge = document.getElementById('lobby-hero-stage-badge');
  if (heroNick) heroNick.textContent = nick.toUpperCase();
  if (heroRank) heroRank.textContent = rank.name.toUpperCase();
  if (heroClass) heroClass.textContent = `${classObj.name || classId} // ${classObj.stats?.hp || 100} HP`;
  if (heroWeapon) heroWeapon.textContent = weaponObj ? (weaponObj.name || weaponObj.id) : weaponId;
  if (stageBadge) stageBadge.textContent = classObj.name || classId;

  document.querySelectorAll('.lobby-op-chip').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.opClass === classId);
  });

  if (!canvas || typeof canvas.getContext !== 'function') return;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  const cw = canvas.width || 220;
  const ch = canvas.height || 230;
  ctx.clearRect(0, 0, cw, ch);

  // Siatka taktyczna i linia gruntu
  ctx.save();
  ctx.strokeStyle = 'rgba(0, 229, 255, 0.06)';
  ctx.lineWidth = 1;
  for (let gx = 24; gx < cw; gx += 24) {
    ctx.beginPath(); ctx.moveTo(gx, 0); ctx.lineTo(gx, ch); ctx.stroke();
  }
  for (let gy = 24; gy < ch; gy += 24) {
    ctx.beginPath(); ctx.moveTo(0, gy); ctx.lineTo(cw, gy); ctx.stroke();
  }
  const floorY = ch - 30;
  ctx.strokeStyle = 'rgba(56, 189, 248, 0.45)';
  ctx.lineWidth = 1.5;
  ctx.beginPath(); ctx.moveTo(26, floorY); ctx.lineTo(cw - 26, floorY); ctx.stroke();
  ctx.fillStyle = 'rgba(0, 0, 0, 0.48)';
  ctx.beginPath(); ctx.ellipse(cw / 2, floorY + 2, 28, 5, 0, 0, Math.PI * 2); ctx.fill();
  ctx.restore();

  const bodyDef = classObj.body || { w: 24, h: 70, thighLen: 25, shinLen: 24, upperArmLen: 14, forearmLen: 13 };
  const app = (ui && ui.classAppearances && ui.classAppearances[classId])
    || DEFAULT_CLASS_APPEARANCES[classId]
    || DEFAULT_CLASS_APPEARANCES.STRIKER;

  if (!lobbyHubState.heroDummyPlayer) {
    lobbyHubState.heroDummyPlayer = {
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
      pose: { initialized: false }
    };
  }

  const dummy = lobbyHubState.heroDummyPlayer;
  dummy.currentClass = classObj;
  dummy.w = bodyDef.w;
  dummy.h = bodyDef.h;
  dummy.x = -bodyDef.w / 2;
  dummy.y = -bodyDef.h;
  dummy.thighLen = bodyDef.thighLen;
  dummy.shinLen = bodyDef.shinLen;
  dummy.upperArmLen = bodyDef.upperArmLen;
  dummy.forearmLen = bodyDef.forearmLen;
  dummy.customVisuals = { ...app, hasVest: false, hasHelmet: false };
  dummy.hasVest = false;
  dummy.vestHp = 0;
  dummy.vestMaxHp = 60;
  dummy.hasHelmet = false;
  dummy.isJuggernaut = false;
  dummy.burnTimer = 0;
  dummy.burnIntensity = 0;
  dummy.isAcidDying = false;
  dummy.currentWeapon = weaponObj;
  dummy.isHolstered = !weaponObj;
  dummy.holsterWeight = weaponObj ? 0.0 : 1.0;
  dummy.aimAngle = -0.04;
  dummy.aimX = 120;
  dummy.aimY = -36;

  ctx.save();
  ctx.translate(cw / 2, floorY);
  ctx.scale(1.68, 1.68);
  drawPlayer(ctx, 0, dummy);
  ctx.restore();
}

export function restoreEmbeddedModalsIfNeeded() {
  const armoryMount = document.getElementById('lobby-armory-mount');
  const armoryOverlay = document.getElementById('armory-overlay');
  const armoryBox = document.querySelector('.armory-modal-box');
  if (armoryBox && armoryOverlay && armoryMount && armoryBox.parentElement === armoryMount) {
    armoryOverlay.appendChild(armoryBox);
  }

  const creatorMount = document.getElementById('lobby-creator-mount');
  const creatorOverlay = document.getElementById('creator-overlay');
  const creatorBox = document.querySelector('.creator-modal-box');
  if (creatorBox && creatorOverlay && creatorMount && creatorBox.parentElement === creatorMount) {
    creatorOverlay.appendChild(creatorBox);
  }
}

function mountArmoryIntoLobby() {
  const armoryMount = document.getElementById('lobby-armory-mount');
  const armoryBox = document.querySelector('.armory-modal-box');
  if (armoryMount && armoryBox && armoryBox.parentElement !== armoryMount) {
    armoryMount.appendChild(armoryBox);
  }
  const pickerModal = document.getElementById('armory-picker-modal');
  if (pickerModal) {
    pickerModal.classList.remove('active');
    pickerModal.style.setProperty('display', 'none', 'important');
  }
  renderArmoryUI();
  renderKillstreakSelectors();
}

function mountCreatorIntoLobby(ui) {
  const creatorMount = document.getElementById('lobby-creator-mount');
  const creatorBox = document.querySelector('.creator-modal-box');
  if (creatorMount && creatorBox && creatorBox.parentElement !== creatorMount) {
    creatorMount.appendChild(creatorBox);
  }
  if (ui) {
    initAllCreatorTiles(ui);
    openCreatorClassEditor(ui, ui.selectedClassId || ui.activeCreatorClass || 'STRIKER');
  }
}

function renderRoomPlayersList() {
  const listEl = document.getElementById('lobby-room-players-list');
  if (!listEl) return;
  const nick = getEffectivePlayerNick();
  const classId = String((lobbyHubState._uiRef && lobbyHubState._uiRef.selectedClassId) || window.player?.currentClass?.id || 'STRIKER').toUpperCase();
  const useWs = !!(wsState && wsState.connected && wsState.roomId);
  const isHost = useWs ? !!wsState.isHost : (!networkState.isConnected || networkState.isHost);

  const entries = [];
  const localPing = getNetworkPingInfo().pingMs;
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
        classId: String(p.classId || 'STRIKER').toUpperCase(),
        isLocal: !!isMe,
        pingMs: rawPing
      });
    }
  } else {
    entries.push({
      name: `${nick.toUpperCase()} [TY]`,
      role: isHost ? 'HOST' : 'KLIENT',
      team: 'CYAN',
      classId,
      isLocal: true,
      pingMs: localPing
    });
    const remotes = (typeof getActiveRemotePlayers === 'function') ? getActiveRemotePlayers() : [];
    for (const rp of remotes) {
      if (!rp) continue;
      entries.push({
        name: String(rp.name || 'GRACZ').toUpperCase(),
        role: isHost ? 'KLIENT' : 'HOST',
        team: rp.team || 'ORANGE',
        classId: String(rp.currentClass?.id || rp.classId || 'STRIKER').toUpperCase(),
        isLocal: false,
        pingMs: null
      });
    }
  }

  const botActive = useWs ? (wsState.botFillEnabled !== false && getBotCount() > 0) : isBotEnabled();
  const botCount = botActive ? getBotCount() : 0;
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
    roleSpan.textContent = `${p.role} · ${p.classId}`;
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

export function syncQuickMatchPane(ui = lobbyHubState._uiRef) {
  const mode = lobbyHubState.quickMode;
  document.querySelectorAll('#lobby-quick-modes-grid .lobby-mode-card').forEach((card) => {
    card.classList.toggle('active', card.dataset.quickMode === mode);
  });

  const teamBox = document.getElementById('lobby-quick-team-box');
  if (teamBox) {
    teamBox.style.display = (mode === 'FFA') ? 'none' : 'flex';
  }
  const curTeam = deathmatchConfig.playerTeam || 'CYAN';
  document.querySelectorAll('#dm-team-toggle-group button').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.dmTeam === curTeam);
  });

  document.querySelectorAll('#lobby-quick-source-group button').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.quickSource === lobbyHubState.quickSource);
  });

  const diffBox = document.getElementById('lobby-quick-bots-diff-box');
  if (diffBox) {
    diffBox.style.display = (lobbyHubState.quickSource === 'bots') ? 'flex' : 'none';
  }
  const curDiff = getBotDifficulty();
  document.querySelectorAll('#dm-diff-toggle-group button').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.botDiff === curDiff);
  });

  const launchBtn = document.getElementById('btn-arena-launch');
  const btnText = launchBtn ? launchBtn.querySelector('.btn-text') : null;
  if (btnText) {
    if (lobbyHubState.quickSource === 'bots') {
      btnText.textContent = 'GRAJ Z BOTAMI';
    } else if (wsState && (wsState.status === 'searching' || wsState.status === 'connecting')) {
      btnText.textContent = 'ANULUJ SZUKANIE...';
    } else if (wsState && (wsState.status === 'matched' || wsState.status === 'in_game')) {
      btnText.textContent = 'WEJDZ DO BITWY';
    } else {
      btnText.textContent = 'SZUKAJ MECZU';
    }
  }
}

export function syncCreateRoomPane(ui = lobbyHubState._uiRef) {
  const inRoom = isRoomSessionActive();
  const setupWrap = document.getElementById('lobby-room-setup-view');
  const activeWrap = document.getElementById('lobby-room-active-view');
  const subnav = document.getElementById('lobby-room-subnav');

  if (setupWrap) setupWrap.style.display = inRoom ? 'none' : 'flex';
  if (activeWrap) activeWrap.style.display = inRoom ? 'flex' : 'none';
  if (subnav) subnav.style.display = inRoom ? 'none' : 'flex';

  const roomDot = document.getElementById('lobby-tab-room-dot');
  if (roomDot) roomDot.classList.toggle('visible', inRoom);

  if (!inRoom) {
    const isJoin = lobbyHubState.roomSubMode === 'join';
    document.querySelectorAll('#lobby-room-subnav .lobby-submode-btn').forEach((b) => {
      b.classList.toggle('active', b.dataset.roomSubmode === lobbyHubState.roomSubMode);
    });
    const createPane = document.getElementById('lobby-room-create-pane');
    const joinPane = document.getElementById('lobby-room-join-pane');
    if (createPane) createPane.style.display = isJoin ? 'none' : 'flex';
    if (joinPane) joinPane.style.display = isJoin ? 'flex' : 'none';

    const joinInput = document.getElementById('lobby-room-join-input');
    if (joinInput && lobbyHubState.pendingRoomCode && !joinInput.value) {
      joinInput.value = lobbyHubState.pendingRoomCode;
    }

    const joinStatus = document.getElementById('lobby-room-join-status');
    if (joinStatus) {
      if (wsState?.roomError) {
        joinStatus.style.color = '#f87171';
        joinStatus.textContent = wsState.roomError;
      } else if (wsState && !wsState.isQuickMatch && (wsState.status === 'connecting' || wsState.status === 'searching')) {
        joinStatus.style.color = '#38bdf8';
        joinStatus.textContent = 'Laczenie z serwerem pokoju...';
      } else {
        joinStatus.style.color = '';
        joinStatus.textContent = 'Wpisz kod od znajomego lub otwórz link z parametrem ?room=KOD.';
      }
    }

    const createBtn = document.getElementById('lobby-room-create-btn');
    if (createBtn) {
      const creating = !!(wsState && !wsState.isQuickMatch && (wsState.status === 'connecting' || wsState.status === 'searching'));
      createBtn.disabled = creating;
      createBtn.textContent = creating ? 'TWORZENIE POKOJU...' : 'STWÓRZ POKÓJ';
    }

    document.querySelectorAll('#lobby-room-arenas-grid .lobby-arena-card').forEach((card) => {
      card.classList.toggle('active', card.dataset.roomArena === lobbyHubState.roomArenaId);
    });
    document.querySelectorAll('[data-room-mode]').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.roomMode === lobbyHubState.roomMode);
    });
    document.querySelectorAll('[data-room-visibility]').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.roomVisibility === lobbyHubState.roomVisibility);
    });

    const botActive = isBotEnabled();
    const botCnt = getBotCount();
    document.querySelectorAll('[data-room-bot-enabled]').forEach((btn) => {
      btn.classList.toggle('active', (btn.dataset.roomBotEnabled === 'on') === botActive);
    });
    document.querySelectorAll('[data-room-bot-count]').forEach((btn) => {
      btn.disabled = !botActive;
      btn.style.opacity = botActive ? '1' : '0.45';
      btn.classList.toggle('active', parseInt(btn.dataset.roomBotCount, 10) === botCnt);
    });
  } else {
    const useWs = !!(wsState && wsState.connected && wsState.roomId);
    const codeVal = document.getElementById('lobby-room-code-val');
    const roomId = (useWs ? (wsState.roomCode || wsState.roomId) : null) || networkState.roomId || 'REJESTRACJA...';
    if (codeVal) codeVal.textContent = roomId;

    const isHost = useWs ? !!wsState.isHost : (!networkState.isConnected || networkState.isHost);
    const isOpenVis = useWs
      ? (wsState.visibility === 'open')
      : (lobbyHubState.roomVisibility === 'public');

    const metaStrip = document.getElementById('lobby-room-meta-strip');
    if (metaStrip) {
      const effectiveArena = (useWs && wsState.arenaId) ? wsState.arenaId : lobbyHubState.roomArenaId;
      const arenaInfo = ACTIVE_LOBBY_ARENAS.find(a => a.id === normalizeLobbyArenaId(effectiveArena)) || ACTIVE_LOBBY_ARENAS[0];
      const effectiveMode = useWs
        ? (wsState.gameMode === 'zombie' ? 'ZOMBIE' : (wsState.mode === 'FFA' ? 'FFA' : 'TDM'))
        : lobbyHubState.roomMode;
      const visText = isOpenVis
        ? 'OTWARTY (MATCHMAKING)'
        : 'PRYWATNY (TYLKO KOD / LINK)';
      const toggleVisHtml = (useWs && isHost)
        ? `<button type="button" id="lobby-room-live-vis-btn" class="lobby-meta-pill" style="cursor:pointer;border-color:#00e5ff;color:#e0f2fe;">ZMIEN NA: ${isOpenVis ? 'PRYWATNY' : 'OTWARTY'}</button>`
        : '';
      metaStrip.innerHTML = `
        <span class="lobby-meta-pill">MAPA: ${arenaInfo.name}</span>
        <span class="lobby-meta-pill">TRYB: ${effectiveMode}</span>
        <span class="lobby-meta-pill">WIDOCZNOSC: ${visText}</span>
        ${toggleVisHtml}
      `;
    }

    const startBtn = document.getElementById('lobby-room-start-btn');
    if (startBtn) {
      startBtn.disabled = !isHost;
      startBtn.textContent = isHost ? 'START MECZU' : 'OCZEKIWANIE NA HOSTA...';
    }

    const copyLinkBtn = document.getElementById('lobby-room-copy-link-btn');
    if (copyLinkBtn) {
      copyLinkBtn.disabled = !(wsState?.roomCode || wsState?.roomId || networkState.roomId);
    }

    renderRoomPlayersList();
  }
}

export function syncLobbyHubUI(ui = lobbyHubState._uiRef) {
  if (ui) lobbyHubState._uiRef = ui;
  const activeTab = lobbyHubState.activeTab || 'quick';
  const shell = document.getElementById('screen-arena-select');
  if (!shell) return;

  // Zakładki górnego paska
  document.querySelectorAll('#lobby-tabs-nav .lobby-tab-btn').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.lobbyTab === activeTab);
  });

  const splitLayout = document.getElementById('lobby-split-layout');
  const paneQuick = document.getElementById('lobby-pane-quick');
  const paneRoom = document.getElementById('lobby-pane-room');
  const paneArmory = document.getElementById('lobby-pane-armory');
  const paneCreator = document.getElementById('lobby-pane-creator');

  const isSplit = (activeTab === 'quick' || activeTab === 'room');
  if (splitLayout && splitLayout.classList) splitLayout.classList.toggle('hidden', !isSplit);
  if (paneQuick && paneQuick.classList) paneQuick.classList.toggle('active', activeTab === 'quick');
  if (paneRoom && paneRoom.classList) paneRoom.classList.toggle('active', activeTab === 'room');
  if (paneArmory && paneArmory.classList) paneArmory.classList.toggle('active', activeTab === 'armory');
  if (paneCreator && paneCreator.classList) paneCreator.classList.toggle('active', activeTab === 'creator');

  const inRoom = isRoomSessionActive();
  const armoryBanner = document.getElementById('lobby-armory-room-banner');
  if (armoryBanner && armoryBanner.style) armoryBanner.style.display = inRoom ? 'flex' : 'none';
  const creatorBackRoomBtn = document.getElementById('lobby-creator-return-room-btn');
  if (creatorBackRoomBtn && creatorBackRoomBtn.style) creatorBackRoomBtn.style.display = inRoom ? 'inline-flex' : 'none';

  const roomDot = document.getElementById('lobby-tab-room-dot');
  if (roomDot && roomDot.classList) roomDot.classList.toggle('visible', inRoom);

  if (activeTab !== 'creator' && ui) {
    stopCreatorPreview(ui);
  }

  if (activeTab === 'armory') {
    mountArmoryIntoLobby();
  } else if (activeTab === 'creator') {
    mountCreatorIntoLobby(ui);
  } else if (activeTab === 'quick') {
    syncQuickMatchPane(ui);
  } else if (activeTab === 'room') {
    syncCreateRoomPane(ui);
  }

  renderLobbyHeroPreview(ui);
  syncFullscreenButtonsUI();
  syncLobbyPingIndicator();
}

export function syncLobbyPingIndicator() {
  const pill = document.getElementById('lobby-topbar-ping');
  const valEl = document.getElementById('lobby-topbar-ping-val');
  if (!pill || !valEl) return;

  const info = getNetworkPingInfo();
  pill.classList.remove('tier-good', 'tier-warn', 'tier-bad', 'tier-offline');
  pill.classList.add(`tier-${info.tier}`);
  valEl.textContent = formatPingLabel(info);
}

export function openLobbyTab(tabId = 'quick', options = {}) {
  const valid = (tabId === 'room' || tabId === 'armory' || tabId === 'creator') ? tabId : 'quick';
  lobbyHubState.activeTab = valid;
  if (options.roomSubMode === 'join' || options.roomSubMode === 'create') {
    lobbyHubState.roomSubMode = options.roomSubMode;
  }
  if (options.joinCode) {
    lobbyHubState.pendingRoomCode = String(options.joinCode).trim();
    const joinInput = document.getElementById('lobby-room-join-input');
    if (joinInput) joinInput.value = lobbyHubState.pendingRoomCode;
  }
  syncLobbyHubUI(lobbyHubState._uiRef);
}

function ensureLobbyHubDOM() {
  if (typeof document === 'undefined' || typeof document.getElementById !== 'function') return;
  const shell = document.getElementById('screen-arena-select');
  if (!shell || !shell.tagName || typeof shell.querySelector !== 'function') return;
  if (shell.querySelector('#lobby-tabs-nav')) return;

  shell.innerHTML = `
    <header class="lobby-top-bar">
      <nav class="lobby-tabs-nav" id="lobby-tabs-nav" aria-label="Nawigacja Lobby">
        <button type="button" class="lobby-tab-btn active" data-lobby-tab="quick" id="lobby-tab-btn-quick">SZYBKI MECZ</button>
        <button type="button" class="lobby-tab-btn" data-lobby-tab="room" id="lobby-tab-btn-room">
          <span>STWÓRZ POKÓJ</span>
          <span class="lobby-tab-room-dot" id="lobby-tab-room-dot"></span>
        </button>
        <button type="button" class="lobby-tab-btn" data-lobby-tab="armory" id="lobby-tab-btn-armory">ZBROJOWNIA</button>
        <button type="button" class="lobby-tab-btn" data-lobby-tab="creator" id="lobby-tab-btn-creator">KREATOR POSTACI</button>
      </nav>
      <div class="lobby-top-tools">
        <div class="lobby-ping-pill tier-offline" id="lobby-topbar-ping" title="Opoznienie do serwera (RTT WebSocket)">
          <span class="lobby-ping-dot"></span>
          <span class="lobby-ping-val" id="lobby-topbar-ping-val">OFFLINE</span>
        </div>
        <button type="button" class="lobby-player-pill" id="lobby-player-pill" title="Pokaż stopnie wojskowe i statystyki">
          <div class="rank-badge-sprite lobby-topbar-badge rank-sprite-SZEREGOWY" id="lobby-topbar-badge"></div>
          <div class="lobby-topbar-id-col">
            <span class="lobby-topbar-nick" id="lobby-topbar-nick">OPERATOR</span>
            <span class="lobby-topbar-rank" id="lobby-topbar-rank">SZEREGOWY</span>
          </div>
        </button>
        <button type="button" class="lobby-tool-btn" id="lobby-btn-settings" title="Ustawienia gry">
          <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
            <circle cx="12" cy="12" r="3"></circle>
            <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9c.26.6.85 1 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"></path>
          </svg>
          <span>USTAWIENIA</span>
        </button>
        <button type="button" class="lobby-tool-btn" id="lobby-btn-fullscreen" title="Przełącz tryb pełnoekranowy">
          <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
            <polyline points="15 3 21 3 21 9"></polyline>
            <polyline points="9 21 3 21 3 15"></polyline>
            <line x1="21" y1="3" x2="14" y2="10"></line>
            <line x1="3" y1="21" x2="10" y2="14"></line>
          </svg>
          <span data-fs-label>PEŁNY EKRAN</span>
        </button>
        <button type="button" class="lobby-tool-btn" id="btn-arena-back" title="Powrót do ekranu startowego">START</button>
      </div>
    </header>
    <div class="lobby-main-body">
      <div class="lobby-split-layout" id="lobby-split-layout">
        <aside class="lobby-hero-col" id="lobby-hero-col">
          <div class="lobby-hero-stage">
            <span class="lobby-hero-stage-badge" id="lobby-hero-stage-badge">STRIKER</span>
            <canvas id="lobby-hero-preview-canvas" width="220" height="230"></canvas>
          </div>
          <div class="lobby-hero-profile">
            <div class="lobby-hero-name-row">
              <span class="lobby-hero-nick" id="lobby-hero-nick">OPERATOR</span>
              <span class="lobby-hero-rank" id="lobby-hero-rank">SZEREGOWY</span>
            </div>
            <div class="lobby-hero-loadout-meta">
              <span id="lobby-hero-class">STRIKER // 100 HP</span>
              <span id="lobby-hero-weapon">AK-47</span>
            </div>
            <div class="lobby-hero-class-pills" id="lobby-hero-class-pills">
              <button type="button" class="lobby-op-chip" data-op-class="RAPTOR">RAPTOR</button>
              <button type="button" class="lobby-op-chip active" data-op-class="STRIKER">STRIKER</button>
              <button type="button" class="lobby-op-chip" data-op-class="ENFORCER">ENFORCER</button>
            </div>
          </div>
        </aside>
        <section class="lobby-action-col">
          <div class="lobby-tab-pane active" id="lobby-pane-quick">
            <div class="lobby-pane-scroll">
              <div class="lobby-rotation-banner">
                <div class="lobby-rotation-left">
                  <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="#38bdf8" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                    <polyline points="23 4 23 10 17 10"></polyline>
                    <polyline points="1 20 1 14 7 14"></polyline>
                    <path d="M3.51 9a9 9 0 0 1 14.85-3.36L23 10M1 14l4.64 4.36A9 9 0 0 0 20.49 15"></path>
                  </svg>
                  <span>Arena: <strong>rotacja losowa</strong></span>
                </div>
                <span class="lobby-rotation-tag">SEKTOR 02 / 03 / 04 / 05</span>
              </div>
              <div class="lobby-section-label">WYBIERZ TRYB GRY</div>
              <div class="lobby-mode-cards-grid" id="lobby-quick-modes-grid">
                <button type="button" class="lobby-mode-card active" data-quick-mode="TDM">
                  <div class="lobby-mode-card-top"><span class="lobby-mode-title">TEAM DEATHMATCH</span><span class="lobby-mode-badge">TDM</span></div>
                  <div class="lobby-mode-desc">Starcie druzynowe Alpha vs Beta z punktacja za eliminacje.</div>
                </button>
                <button type="button" class="lobby-mode-card" data-quick-mode="FFA">
                  <div class="lobby-mode-card-top"><span class="lobby-mode-title">FREE-FOR-ALL</span><span class="lobby-mode-badge">FFA</span></div>
                  <div class="lobby-mode-desc">Kazdy na kazdego bez sojuszy, liczy sie indywidualny wynik.</div>
                </button>
                <button type="button" class="lobby-mode-card mode-zombie" data-quick-mode="ZOMBIE">
                  <div class="lobby-mode-card-top"><span class="lobby-mode-title">TRYB ZOMBIE</span><span class="lobby-mode-badge">PLAGA</span></div>
                  <div class="lobby-mode-desc">Polegli bez dekapitacji powstaja jako krwiozercze zombie.</div>
                </button>
              </div>
              <div class="lobby-quick-controls-grid">
                <div class="lobby-control-box">
                  <span class="lobby-control-label">TRYB GRY</span>
                  <div class="lobby-seg-group" id="lobby-quick-source-group">
                    <button type="button" class="lobby-seg-btn active" data-quick-source="online">ONLINE</button>
                    <button type="button" class="lobby-seg-btn" data-quick-source="bots">TYLKO BOTY</button>
                  </div>
                </div>
                <div class="lobby-control-box" id="lobby-quick-team-box">
                  <span class="lobby-control-label">DRUŻYNA</span>
                  <div class="lobby-seg-group dm-team-toggle-group" id="dm-team-toggle-group">
                    <button type="button" class="lobby-seg-btn team-cyan active" data-dm-team="CYAN">NIEBIESCY</button>
                    <button type="button" class="lobby-seg-btn team-orange" data-dm-team="ORANGE">POMARAŃCZOWI</button>
                  </div>
                </div>
                <div class="lobby-control-box" id="lobby-quick-bots-diff-box" style="display: none;">
                  <span class="lobby-control-label">POZIOM BOTÓW</span>
                  <div class="lobby-seg-group dm-diff-toggle-group" id="dm-diff-toggle-group">
                    <button type="button" class="lobby-seg-btn" data-bot-diff="easy">ŁATWE</button>
                    <button type="button" class="lobby-seg-btn active" data-bot-diff="medium">ŚREDNIE</button>
                    <button type="button" class="lobby-seg-btn" data-bot-diff="hard">TRUDNE</button>
                  </div>
                </div>
              </div>
            </div>
            <div class="lobby-pane-footer">
              <div class="lobby-footer-status-wrap">
                <span class="mp-status-dot dot-green" id="briefing-mp-status-dot"></span>
                <span id="briefing-mp-status-text" class="briefing-mp-status-text">SERWER GOTOWY</span>
                <span id="briefing-mp-ping-tag" class="mp-ping-tag" style="display: none;">0 ms</span>
                <span id="briefing-matchmake-status" class="briefing-footer-status"></span>
              </div>
              <button id="btn-arena-launch" class="ui-btn ui-btn-primary lobby-primary-cta" type="button">
                <span class="btn-text">SZUKAJ MECZU</span>
              </button>
            </div>
          </div>
          <div class="lobby-tab-pane" id="lobby-pane-room">
            <div class="lobby-room-subnav" id="lobby-room-subnav">
              <div class="lobby-submode-switch">
                <button type="button" class="lobby-submode-btn active" data-room-submode="create" id="lobby-room-subtab-create">STWÓRZ</button>
                <button type="button" class="lobby-submode-btn" data-room-submode="join" id="lobby-room-subtab-join">DOŁĄCZ KODEM</button>
              </div>
              <span class="lobby-rotation-tag">WŁASNY MECZ / ZE ZNAJOMYMI</span>
            </div>
            <div class="lobby-pane-scroll" id="lobby-room-setup-view">
              <div id="lobby-room-create-pane" style="display: flex; flex-direction: column; gap: 8px; height: 100%; justify-content: space-between;">
                <div style="display: flex; flex-direction: column; gap: 8px;">
                  <div class="lobby-section-label">WYBIERZ MAPĘ (4 ARENY)</div>
                  <div class="lobby-arena-grid" id="lobby-room-arenas-grid"></div>
                  <div class="lobby-quick-controls-grid">
                    <div class="lobby-control-box">
                      <span class="lobby-control-label">TRYB</span>
                      <div class="lobby-seg-group">
                        <button type="button" class="lobby-seg-btn active" data-room-mode="TDM">TDM</button>
                        <button type="button" class="lobby-seg-btn" data-room-mode="FFA">FFA</button>
                        <button type="button" class="lobby-seg-btn" data-room-mode="ZOMBIE">ZOMBIE</button>
                      </div>
                    </div>
                    <div class="lobby-control-box">
                      <span class="lobby-control-label">WIDOCZNOŚĆ</span>
                      <div class="lobby-seg-group">
                        <button type="button" class="lobby-seg-btn active" data-room-visibility="private">PRYWATNY</button>
                        <button type="button" class="lobby-seg-btn vis-public" data-room-visibility="public">OTWARTY</button>
                      </div>
                    </div>
                  </div>
                  <div class="lobby-control-box">
                    <span class="lobby-control-label">BOTY AI</span>
                    <div class="lobby-seg-group">
                      <button type="button" class="lobby-seg-btn active" data-room-bot-enabled="on">WŁ</button>
                      <button type="button" class="lobby-seg-btn" data-room-bot-enabled="off">WYŁ</button>
                      <button type="button" class="lobby-seg-btn" data-room-bot-count="0">0</button>
                      <button type="button" class="lobby-seg-btn" data-room-bot-count="2">2</button>
                      <button type="button" class="lobby-seg-btn" data-room-bot-count="4">4</button>
                      <button type="button" class="lobby-seg-btn" data-room-bot-count="5">5</button>
                    </div>
                  </div>
                </div>
                <div class="lobby-pane-footer">
                  <span class="lobby-mode-desc">Prywatny pokój na kod/link lub otwarty pokój pod Etap 2.</span>
                  <button type="button" class="ui-btn ui-btn-primary lobby-primary-cta" id="lobby-room-create-btn">STWÓRZ POKÓJ</button>
                </div>
              </div>
              <div id="lobby-room-join-pane" class="lobby-room-join-box" style="display: none;">
                <div class="lobby-section-label">DOŁĄCZ DO POKOJU KODEM LUB LINKIEM</div>
                <div class="lobby-join-input-row">
                  <input type="text" id="lobby-room-join-input" class="lobby-code-input" placeholder="Wpisz kod pokoju (np. kih-ab12)..." autocomplete="off" spellcheck="false" />
                  <button type="button" id="lobby-room-join-btn" class="ui-btn ui-btn-primary lobby-primary-cta" style="min-width: 140px;">DOŁĄCZ</button>
                </div>
                <div id="lobby-room-join-status" class="lobby-mode-desc">Wpisz kod od znajomego lub otwórz link z parametrem ?room=KOD.</div>
              </div>
            </div>
            <div class="lobby-pane-scroll" id="lobby-room-active-view" style="display: none;">
              <div class="lobby-room-waiting-card">
                <div class="lobby-room-code-bar">
                  <div class="lobby-room-code-display">
                    <span style="color:#94a3b8; font-size:10px;">KOD POKOJU:</span>
                    <span id="lobby-room-code-val">------</span>
                  </div>
                  <div class="lobby-seg-group">
                    <button type="button" class="lobby-seg-btn" id="lobby-room-copy-code-btn">KOPIUJ KOD</button>
                    <button type="button" class="lobby-seg-btn active" id="lobby-room-copy-link-btn">KOPIUJ LINK</button>
                    <button type="button" class="lobby-seg-btn" id="lobby-room-goto-armory-btn">ZBROJOWNIA</button>
                  </div>
                </div>
                <div class="lobby-room-meta-strip" id="lobby-room-meta-strip"></div>
                <div class="lobby-section-label">GRACZE W POKOJU</div>
                <div class="lobby-room-players-list" id="lobby-room-players-list"></div>
              </div>
              <div class="lobby-pane-footer">
                <button type="button" class="ui-btn ui-btn-danger-outline" id="lobby-room-leave-btn">OPUŚĆ POKÓJ</button>
                <button type="button" class="ui-btn ui-btn-primary lobby-primary-cta" id="lobby-room-start-btn">START MECZU</button>
              </div>
            </div>
          </div>
        </section>
      </div>
      <div class="lobby-full-pane" id="lobby-pane-armory">
        <div class="lobby-embed-toolbar" id="lobby-armory-toolbar">
          <div class="lobby-seg-group">
            <span class="lobby-control-label" style="margin-right: 6px;">KLASA OPERATORA:</span>
            <button type="button" class="lobby-seg-btn lobby-op-chip" data-op-class="RAPTOR">RAPTOR (85 HP)</button>
            <button type="button" class="lobby-seg-btn lobby-op-chip active" data-op-class="STRIKER">STRIKER (100 HP)</button>
            <button type="button" class="lobby-seg-btn lobby-op-chip" data-op-class="ENFORCER">ENFORCER (140 HP)</button>
          </div>
          <div id="lobby-armory-room-banner" style="display: none; align-items: center; gap: 8px;">
            <span class="lobby-rotation-tag">AKTYWNY POKÓJ</span>
            <button type="button" class="lobby-seg-btn active" id="lobby-armory-return-room-btn">WRÓĆ DO POKOJU</button>
          </div>
        </div>
        <div class="lobby-embed-mount" id="lobby-armory-mount"></div>
      </div>
      <div class="lobby-full-pane" id="lobby-pane-creator">
        <div class="lobby-embed-toolbar" id="lobby-creator-toolbar">
          <span class="lobby-control-label">PERSONALIZACJA WYGLĄDU OPERATORA // ZAPIS AUTOMATYCZNY</span>
          <button type="button" class="lobby-seg-btn active" id="lobby-creator-return-room-btn" style="display: none;">WRÓĆ DO POKOJU</button>
        </div>
        <div class="lobby-embed-mount" id="lobby-creator-mount"></div>
      </div>
    </div>
  `;
}

function buildDynamicRoomArenasGrid() {
  const grid = document.getElementById('lobby-room-arenas-grid');
  if (!grid || !grid.children || grid.children.length > 0 || typeof document.createElement !== 'function') return;

  for (const arena of ACTIVE_LOBBY_ARENAS) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = `lobby-arena-card${arena.id === lobbyHubState.roomArenaId ? ' active' : ''}`;
    btn.dataset.roomArena = arena.id;
    btn.innerHTML = `
      <div class="lobby-arena-thumb">
        <img src="${arena.img}" alt="${arena.name}" loading="lazy">
      </div>
      <div class="lobby-arena-card-title">${arena.name}</div>
      <div class="lobby-arena-card-sub">${arena.sector} · ${arena.shortDesc}</div>
    `;
    grid.appendChild(btn);
  }
}

function startQuickMatchFlow(ui) {
  applyLobbyModeToEngine(ui, lobbyHubState.quickMode);
  const chosenArenaId = pickRandomActiveArenaId();
  const classId = (ui && ui.selectedClassId) || window.player?.currentClass?.id || 'STRIKER';
  const gameMode = lobbyHubState.quickMode === 'ZOMBIE'
    ? 'zombie'
    : (lobbyHubState.quickMode === 'FFA' ? 'ffa' : 'tdm');

  if (lobbyHubState.quickSource === 'bots') {
    setBotEnabled(true);
    if (getBotCount() < 1) setBotCount(lobbyHubState.quickBotCount || 3);
    if (typeof syncDevBotButtonUI === 'function') syncDevBotButtonUI();
    if (ui && ui.callbacks && typeof ui.callbacks.onSelectArena === 'function') {
      ui.callbacks.onSelectArena(chosenArenaId, classId);
    }
    return;
  }

  // Tryb Online (serwer dedykowany WS: 3-5s okno + Join-in-Progress + fallback do botow)
  if (wsState && (wsState.status === 'matched' || wsState.status === 'in_game')) {
    const targetArena = (wsState.connected && !wsState.isHost && wsState.arenaId) ? wsState.arenaId : chosenArenaId;
    enterMultiplayerMatch({ arenaId: targetArena, isJoinInProgress: !!(wsState.inProgress && !wsState.isHost) });
    return;
  }
  if (wsState && (wsState.status === 'searching' || wsState.status === 'connecting')) {
    cancelDedicatedMatchmaking();
    syncQuickMatchPane(ui);
    return;
  }
  if (typeof window.switchArena === 'function') {
    window.switchArena(chosenArenaId, window.player);
  }
  startQuickMatchSearch(getEffectivePlayerNick(), {
    arenaId: chosenArenaId,
    gameMode,
    botFillEnabled: true,
    searchWindowMs: 4500,
    onOfflineFallback: () => {
      setBotEnabled(true);
      if (getBotCount() < 1) setBotCount(lobbyHubState.quickBotCount || 3);
      if (typeof syncDevBotButtonUI === 'function') syncDevBotButtonUI();
      const bStatus = document.getElementById('briefing-matchmake-status');
      if (bStatus) {
        bStatus.style.color = '#fbbf24';
        bStatus.textContent = 'Serwer offline — uruchamianie bitwy z botami AI...';
      }
      if (ui && ui.callbacks && typeof ui.callbacks.onSelectArena === 'function') {
        ui.callbacks.onSelectArena(chosenArenaId, classId);
      }
    }
  });
  syncQuickMatchPane(ui);
}

function startCustomRoomMatch(ui) {
  applyLobbyModeToEngine(ui, lobbyHubState.roomMode);
  const arenaId = normalizeLobbyArenaId(wsState?.connected && wsState.arenaId ? wsState.arenaId : lobbyHubState.roomArenaId);
  const classId = (ui && ui.selectedClassId) || window.player?.currentClass?.id || 'STRIKER';

  if (networkState && networkState.conn && networkState.isConnected) {
    try { networkState.conn.send({ type: 'start_game' }); } catch (_) {}
  }
  if (wsState && wsState.connected) {
    enterMultiplayerMatch({ arenaId });
    return;
  }
  if (ui && ui.callbacks && typeof ui.callbacks.onSelectArena === 'function') {
    ui.callbacks.onSelectArena(arenaId, classId);
  }
}

export function initLobbyHub(ui) {
  lobbyHubState._uiRef = ui;
  ensureLobbyHubDOM();
  buildDynamicRoomArenasGrid();

  if (typeof window !== 'undefined') {
    window.refreshLobbyHeroPreview = () => renderLobbyHeroPreview(lobbyHubState._uiRef);
    window.syncLobbyRoomUI = () => syncLobbyHubUI(lobbyHubState._uiRef);
    window.syncLobbyHubRoomState = (eventType) => {
      if (eventType === 'ping') {
        syncLobbyPingIndicator();
        return;
      }
      syncLobbyHubUI(lobbyHubState._uiRef);
    };
    window.openLobbyTab = openLobbyTab;
  }

  if (lobbyHubState.isBound) {
    syncLobbyHubUI(ui);
    return;
  }
  lobbyHubState.isBound = true;

  // Odczyt parametru ?room= lub ?join= z URL przy starcie (normalizacja wielkimi literami)
  try {
    if (typeof window !== 'undefined' && window.location) {
      const sp = new URLSearchParams(window.location.search);
      const rawUrlRoom = sp.get('room') || sp.get('join');
      const urlRoom = rawUrlRoom ? normalizeRoomCode(rawUrlRoom) : '';
      if (urlRoom) {
        lobbyHubState.pendingRoomCode = urlRoom;
        lobbyHubState.activeTab = 'room';
        lobbyHubState.roomSubMode = 'join';
        const joinInput = document.getElementById('lobby-room-join-input');
        if (joinInput) joinInput.value = urlRoom;
      }
    }
  } catch (_) {}

  // Nawigacja zakladek gornego paska
  document.querySelectorAll('#lobby-tabs-nav .lobby-tab-btn').forEach((btn) => {
    btn.addEventListener('mouseenter', () => playUiHover());
    btn.addEventListener('click', () => {
      playUiClick();
      openLobbyTab(btn.dataset.lobbyTab || 'quick');
    });
  });

  // Narzedzia prawej czesci gornego paska
  const playerPill = document.getElementById('lobby-player-pill');
  if (playerPill) {
    playerPill.addEventListener('mouseenter', () => playUiHover());
    playerPill.addEventListener('click', () => {
      playUiClick();
      openRanksModal();
    });
  }

  const settingsBtn = document.getElementById('lobby-btn-settings');
  if (settingsBtn) {
    settingsBtn.addEventListener('mouseenter', () => playUiHover());
    settingsBtn.addEventListener('click', () => {
      playUiClick();
      if (ui && ui.callbacks && typeof ui.callbacks.onOpenSettings === 'function') {
        ui.callbacks.onOpenSettings();
      }
    });
  }

  const fullscreenBtn = document.getElementById('lobby-btn-fullscreen');
  if (fullscreenBtn) {
    fullscreenBtn.addEventListener('mouseenter', () => playUiHover());
    bindQuickTap(fullscreenBtn, (e) => {
      if (e) { e.preventDefault(); e.stopPropagation(); }
      playUiClick();
      toggleFullscreen();
    });
  }

  const arenaBackBtn = document.getElementById('btn-arena-back');
  if (arenaBackBtn) {
    arenaBackBtn.addEventListener('mouseenter', () => playUiHover());
    bindQuickTap(arenaBackBtn, (e) => {
      if (e) { e.preventDefault(); e.stopPropagation(); }
      playUiClick();
      if (wsState && (wsState.status === 'connecting' || wsState.status === 'searching')) {
        cancelDedicatedMatchmaking();
      }
      if (ui && ui.callbacks && typeof ui.callbacks.onBackToMenu === 'function') {
        ui.callbacks.onBackToMenu();
      } else if (typeof window !== 'undefined' && typeof window.setGameState === 'function') {
        window.setGameState('MENU');
      }
    });
  }

  // Wybor operatora z lewej kolumny i Zbrojowni
  document.querySelectorAll('.lobby-op-chip').forEach((btn) => {
    btn.addEventListener('mouseenter', () => playUiHover());
    btn.addEventListener('click', () => {
      const cls = btn.dataset.opClass;
      if (!cls) return;
      playUiClick();
      selectBriefingOperator(ui, cls);
      renderLobbyHeroPreview(ui);
  syncFullscreenButtonsUI();
    });
  });

  // Zakladka 1: SZYBKI MECZ
  document.querySelectorAll('#lobby-quick-modes-grid .lobby-mode-card').forEach((card) => {
    card.addEventListener('mouseenter', () => playUiHover());
    card.addEventListener('click', () => {
      playUiClick();
      lobbyHubState.quickMode = card.dataset.quickMode || 'TDM';
      applyLobbyModeToEngine(ui, lobbyHubState.quickMode);
      syncQuickMatchPane(ui);
    });
  });

  document.querySelectorAll('#lobby-quick-source-group button').forEach((btn) => {
    btn.addEventListener('mouseenter', () => playUiHover());
    btn.addEventListener('click', () => {
      playUiClick();
      lobbyHubState.quickSource = btn.dataset.quickSource === 'bots' ? 'bots' : 'online';
      syncQuickMatchPane(ui);
    });
  });

  document.querySelectorAll('#dm-team-toggle-group button').forEach((btn) => {
    btn.addEventListener('click', () => {
      const team = btn.dataset.dmTeam;
      if (!team) return;
      setDeathmatchPlayerTeam(team);
      if (ui && ui.settings) ui.settings.playerTeam = team;
      syncQuickMatchPane(ui);
    });
  });

  document.querySelectorAll('#dm-diff-toggle-group button').forEach((btn) => {
    btn.addEventListener('click', () => {
      playUiClick();
      const diff = btn.dataset.botDiff || 'medium';
      setBotDifficulty(diff);
      syncQuickMatchPane(ui);
    });
  });

  const launchBtn = document.getElementById('btn-arena-launch');
  if (launchBtn) {
    launchBtn.addEventListener('mouseenter', () => playUiHover());
    bindQuickTap(launchBtn, (e) => {
      if (e) { e.preventDefault(); e.stopPropagation(); }
      playUiClick();
      startQuickMatchFlow(ui);
    });
  }

  // Zakladka 2: STWORZ POKOJ
  document.querySelectorAll('#lobby-room-subnav .lobby-submode-btn').forEach((btn) => {
    btn.addEventListener('mouseenter', () => playUiHover());
    btn.addEventListener('click', () => {
      playUiClick();
      lobbyHubState.roomSubMode = btn.dataset.roomSubmode === 'join' ? 'join' : 'create';
      syncCreateRoomPane(ui);
    });
  });

  document.querySelectorAll('#lobby-room-arenas-grid .lobby-arena-card').forEach((card) => {
    card.addEventListener('mouseenter', () => playUiHover());
    card.addEventListener('click', () => {
      playUiClick();
      const aid = normalizeLobbyArenaId(card.dataset.roomArena);
      lobbyHubState.roomArenaId = aid;
      if (typeof window.switchArena === 'function') {
        window.switchArena(aid, window.player);
      }
      syncCreateRoomPane(ui);
    });
  });

  document.querySelectorAll('[data-room-mode]').forEach((btn) => {
    btn.addEventListener('click', () => {
      playUiClick();
      lobbyHubState.roomMode = btn.dataset.roomMode || 'TDM';
      applyLobbyModeToEngine(ui, lobbyHubState.roomMode);
      syncCreateRoomPane(ui);
    });
  });

  document.querySelectorAll('[data-room-visibility]').forEach((btn) => {
    btn.addEventListener('click', () => {
      playUiClick();
      lobbyHubState.roomVisibility = btn.dataset.roomVisibility === 'public' ? 'public' : 'private';
      try { localStorage.setItem(ROOM_VISIBILITY_KEY, lobbyHubState.roomVisibility); } catch (_) {}
      syncCreateRoomPane(ui);
    });
  });

  document.querySelectorAll('[data-room-bot-enabled]').forEach((btn) => {
    btn.addEventListener('click', () => {
      playUiClick();
      const enabled = btn.dataset.roomBotEnabled === 'on';
      setBotEnabled(enabled);
      if (enabled && getBotCount() < 1) setBotCount(2);
      if (typeof syncDevBotButtonUI === 'function') syncDevBotButtonUI();
      syncCreateRoomPane(ui);
    });
  });

  document.querySelectorAll('[data-room-bot-count]').forEach((btn) => {
    btn.addEventListener('click', () => {
      playUiClick();
      const cnt = parseInt(btn.dataset.roomBotCount, 10) || 0;
      setBotEnabled(cnt > 0);
      setBotCount(cnt);
      if (typeof syncDevBotButtonUI === 'function') syncDevBotButtonUI();
      syncCreateRoomPane(ui);
    });
  });

  const metaStrip = document.getElementById('lobby-room-meta-strip');
  if (metaStrip) {
    metaStrip.addEventListener('click', (e) => {
      const visBtn = e.target && e.target.closest ? e.target.closest('#lobby-room-live-vis-btn') : null;
      if (!visBtn) return;
      if (!wsState || !wsState.connected || !wsState.isHost) return;
      playUiClick();
      const nextVis = wsState.visibility === 'open' ? 'private' : 'open';
      lobbyHubState.roomVisibility = nextVis === 'open' ? 'public' : 'private';
      try { localStorage.setItem(ROOM_VISIBILITY_KEY, lobbyHubState.roomVisibility); } catch (_) {}
      setDedicatedRoomVisibility(nextVis);
      syncCreateRoomPane(ui);
    });
  }

  const createRoomBtn = document.getElementById('lobby-room-create-btn');
  if (createRoomBtn) {
    createRoomBtn.addEventListener('mouseenter', () => playUiHover());
    bindQuickTap(createRoomBtn, (e) => {
      if (e) { e.preventDefault(); e.stopPropagation(); }
      playUiClick();
      applyLobbyModeToEngine(ui, lobbyHubState.roomMode);
      const arenaId = normalizeLobbyArenaId(lobbyHubState.roomArenaId);
      if (typeof window.switchArena === 'function') {
        window.switchArena(arenaId, window.player);
      }
      const gameMode = lobbyHubState.roomMode === 'ZOMBIE'
        ? 'zombie'
        : (lobbyHubState.roomMode === 'FFA' ? 'ffa' : 'tdm');
      const visibility = lobbyHubState.roomVisibility === 'public' ? 'open' : 'private';
      const botFillEnabled = isBotEnabled();
      const targetBotCount = botFillEnabled ? getBotCount() : 0;
      createDedicatedRoom(getEffectivePlayerNick(), {
        arenaId,
        gameMode,
        visibility,
        botFillEnabled,
        targetBotCount,
        inProgress: false,
        onRoomError: (errMsg) => {
          const desc = document.querySelector('#lobby-room-create-pane .lobby-mode-desc');
          if (desc) {
            desc.style.color = '#f87171';
            desc.textContent = errMsg;
          }
          syncCreateRoomPane(ui);
        }
      });
      syncCreateRoomPane(ui);
    });
  }

  const joinRoomBtn = document.getElementById('lobby-room-join-btn');
  const joinRoomInput = document.getElementById('lobby-room-join-input');
  const submitRoomJoin = () => {
    const rawCode = joinRoomInput ? joinRoomInput.value : '';
    const code = normalizeRoomCode(rawCode);
    if (joinRoomInput && code) joinRoomInput.value = code;
    const statusEl = document.getElementById('lobby-room-join-status');
    if (!code) {
      if (statusEl) {
        statusEl.style.color = '#f87171';
        statusEl.textContent = 'Wpisz poprawny kod pokoju (4-5 znakow).';
      }
      return;
    }
    if (statusEl) {
      statusEl.style.color = '#38bdf8';
      statusEl.textContent = `Laczenie z pokojem ${code}...`;
    }
    joinDedicatedRoomByCode(code, getEffectivePlayerNick(), {
      onRoomError: (errMsg) => {
        if (statusEl) {
          statusEl.style.color = '#f87171';
          statusEl.textContent = errMsg;
        }
        syncCreateRoomPane(ui);
      }
    });
    syncCreateRoomPane(ui);
  };
  if (joinRoomInput) {
    joinRoomInput.addEventListener('input', () => {
      const normalized = normalizeRoomCode(joinRoomInput.value);
      lobbyHubState.pendingRoomCode = normalized;
      const modalJoin = document.getElementById('mp-join-input');
      if (modalJoin) modalJoin.value = normalized;
    });
    joinRoomInput.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        playUiClick();
        submitRoomJoin();
      }
    });
  }
  if (joinRoomBtn) {
    joinRoomBtn.addEventListener('mouseenter', () => playUiHover());
    joinRoomBtn.addEventListener('click', () => {
      playUiClick();
      submitRoomJoin();
    });
  }

  const copyCodeBtn = document.getElementById('lobby-room-copy-code-btn');
  if (copyCodeBtn) {
    copyCodeBtn.addEventListener('click', () => {
      playUiClick();
      const roomId = (wsState?.connected && (wsState.roomCode || wsState.roomId)) || networkState.roomId;
      if (roomId) {
        copyTextSafely(roomId).then((ok) => {
          copyCodeBtn.textContent = ok ? 'SKOPIOWANO' : 'BLAD KOPIOWANIA';
          setTimeout(() => { copyCodeBtn.textContent = 'KOPIUJ KOD'; }, 2000);
        });
      }
    });
  }

  const copyLinkBtn = document.getElementById('lobby-room-copy-link-btn');
  if (copyLinkBtn) {
    copyLinkBtn.addEventListener('click', () => {
      playUiClick();
      const roomId = (wsState?.connected && (wsState.roomCode || wsState.roomId)) || networkState.roomId;
      if (roomId) {
        const shareUrl = `${window.location.origin}${window.location.pathname}?room=${encodeURIComponent(roomId)}`;
        copyTextSafely(shareUrl).then((ok) => {
          copyLinkBtn.textContent = ok ? 'SKOPIOWANO LINK' : 'BLAD KOPIOWANIA';
          setTimeout(() => { copyLinkBtn.textContent = 'KOPIUJ LINK'; }, 2200);
        });
      }
    });
  }

  const gotoArmoryBtn = document.getElementById('lobby-room-goto-armory-btn');
  if (gotoArmoryBtn) {
    gotoArmoryBtn.addEventListener('click', () => {
      playUiClick();
      openLobbyTab('armory');
    });
  }

  const backRoomFromArmory = document.getElementById('lobby-armory-return-room-btn');
  if (backRoomFromArmory) {
    backRoomFromArmory.addEventListener('click', () => {
      playUiClick();
      openLobbyTab('room');
    });
  }

  const backRoomFromCreator = document.getElementById('lobby-creator-return-room-btn');
  if (backRoomFromCreator) {
    backRoomFromCreator.addEventListener('click', () => {
      playUiClick();
      openLobbyTab('room');
    });
  }

  const leaveRoomBtn = document.getElementById('lobby-room-leave-btn');
  if (leaveRoomBtn) {
    leaveRoomBtn.addEventListener('click', () => {
      playUiClick();
      cancelDedicatedMatchmaking();
      disconnectNetwork();
      syncCreateRoomPane(ui);
    });
  }

  const startRoomBtn = document.getElementById('lobby-room-start-btn');
  if (startRoomBtn) {
    startRoomBtn.addEventListener('mouseenter', () => playUiHover());
    bindQuickTap(startRoomBtn, (e) => {
      if (e) { e.preventDefault(); e.stopPropagation(); }
      playUiClick();
      startCustomRoomMatch(ui);
    });
  }

  const nickInput = document.getElementById('operator-nick-input');
  if (nickInput) {
    nickInput.addEventListener('input', () => renderLobbyHeroPreview(ui));
  }

  updateMainMenuOperatorPreview(ui);
  syncLobbyHubUI(ui);
}
