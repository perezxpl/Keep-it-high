// =============================================================================
// JS/UI/LOBBYHUB.JS - GLOWNY LOBBY HUB (4 ZAKLADKI, SZYBKI MECZ, POKOJE, PODGLAD)
// =============================================================================

import { CLASSES } from '../classes/index.js';
import { playUiClick, playUiHover } from '../audio/index.js';
import { drawPlayer } from '../player/renderer.js';
import { renderArmoryUI } from '../loadout/armoryUI.js';
import { renderKillstreakSelectors } from '../killstreaks/selectorUI.js';
import {
  deathmatchConfig,
  setDeathmatchMode,
  setDeathmatchPlayerTeam,
  setDeathmatchWinCondition,
  setDeathmatchFragLimit,
  setDeathmatchDuration,
  DEATHMATCH_MODES,
  WIN_CONDITIONS
} from '../deathmatch/index.js';
import {
  DEFAULT_OPEN_MATCH_DIFFICULTY,
  getBotCount,
  getBotDifficulty,
  isBotEnabled,
  setBotCount,
  setBotDifficulty,
  setBotEnabled,
  normalizeBotDifficulty,
  enforceOpenMatchBotDifficulty
} from '../bot.js';
import { normalizeActiveGameMode } from '../gameModes.js';
import { syncDevBotButtonUI } from '../dev/devPanel.js';
import { bindQuickTap } from './uiState.js';
import { saveSettings, syncFormControls } from './settingsUI.js';
import { initAllCreatorTiles } from './creatorTiles.js';
import { openCreatorGenderEditor, stopCreatorPreview } from './creatorUI.js';
import { syncDeathmatchUI, updateMainMenuOperatorPreview } from './briefingUI.js';
import { syncFullscreenButtonsUI } from './fullscreen.js';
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
  setDedicatedRoomBotDifficulty,
  cancelDedicatedMatchmaking,
  enterMultiplayerMatch,
  getNetworkPingInfo
} from '../networkWebSocket.js';
import { formatPingLabel } from '../network/ping.js';
import {
  ROOM_VISIBILITY_KEY,
  QUICK_ARENA_KEY,
  ACTIVE_LOBBY_ARENAS,
  loadSavedVisibility,
  loadSavedQuickArenaId,
  normalizeLobbyArenaId,
  copyTextSafely,
  getEffectivePlayerNick,
  ensureLobbyHubDOM,
  buildDynamicQuickArenasGrid,
  buildDynamicRoomArenasGrid
} from './lobbyTemplate.js';
import {
  renderLobbyHeroPreviewWithDeps,
  renderRoomPlayersListView,
  cancelPendingLobbyPreviewRefresh,
  startLobbyHeroPreviewLoop,
  stopLobbyHeroPreviewLoop
} from './lobbyPreview.js';

export { ACTIVE_LOBBY_ARENAS, normalizeLobbyArenaId, copyTextSafely };

export const lobbyHubState = {
  activeTab: 'quick', // 'quick' | 'room' | 'armory' | 'creator'
  quickMode: 'TDM',   // 'TDM' | 'FFA' | 'CTF'
  quickArenaId: loadSavedQuickArenaId(), // 'RANDOM' | 'ARENA_1' | 'ARENA_2' | 'ARENA_3' | 'ARENA_4' | 'ARENA_5'
  quickSource: 'online', // 'online' | 'bots'
  quickBotCount: 3,
  roomSubMode: 'create', // 'create' | 'join'
  roomArenaId: 'ARENA_1',
  roomMode: 'TDM', // 'TDM' | 'FFA'
  roomVisibility: loadSavedVisibility(), // 'private' | 'public'
  privateBotDifficulty: getBotDifficulty(),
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

export function pickRandomActiveArenaId() {
  const pool = ACTIVE_LOBBY_ARENAS.map(a => a.id);
  const filtered = pool.length > 1 && lobbyHubState.lastRandomArenaId
    ? pool.filter(id => id !== lobbyHubState.lastRandomArenaId)
    : pool;
  const chosen = filtered[Math.floor(Math.random() * filtered.length)] || 'ARENA_2';
  lobbyHubState.lastRandomArenaId = chosen;
  return chosen;
}

export function isRoomSessionActive() {
  const p2pActive = !!(networkState && (networkState.isConnected || networkState.status === 'hosting' || networkState.status === 'connecting' || networkState.roomId));
  const wsRoomActive = !!(wsState && wsState.connected && wsState.roomId && !wsState.isQuickMatch);
  return p2pActive || wsRoomActive;
}

function applyLobbyModeToEngine(ui, modeKey) {
  const normalized = normalizeActiveGameMode(modeKey);
  const dmMode = normalized === 'FFA'
    ? DEATHMATCH_MODES.FFA
    : (normalized === 'CTF' ? DEATHMATCH_MODES.CTF : DEATHMATCH_MODES.TDM);
  setDeathmatchMode(dmMode);
  if (ui && ui.settings) {
    ui.settings.deathmatchMode = normalized;
  }
  if (ui) {
    saveSettings(ui);
    syncDeathmatchUI(ui);
    syncFormControls(ui);
  }
}

export function renderLobbyHeroPreview(ui = lobbyHubState._uiRef) {
  return renderLobbyHeroPreviewWithDeps(ui, lobbyHubState, { CLASSES, drawPlayer });
}

export function stopLobbyHeroPreview() {
  stopLobbyHeroPreviewLoop(lobbyHubState);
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
    openCreatorGenderEditor(ui, ui.selectedGender || ui.activeCreatorGender || 'male');
  }
}

function renderRoomPlayersList() {
  const useWs = !!(wsState && wsState.connected && wsState.roomId);
  const botActive = useWs ? (wsState.botFillEnabled !== false && getBotCount() > 0) : isBotEnabled();
  const botCount = botActive ? getBotCount() : 0;
  const localPing = getNetworkPingInfo().pingMs;
  const remotePlayers = (typeof getActiveRemotePlayers === 'function') ? getActiveRemotePlayers() : [];

  renderRoomPlayersListView({
    wsState,
    networkState,
    lobbyHubState,
    localPing,
    remotePlayers,
    botActive,
    botCount
  });
}

export function applyLobbyBotDifficultyPolicy() {
  const inRoom = isRoomSessionActive();
  const useWs = !!(wsState && wsState.connected && wsState.roomId);
  let isPrivateFlow = false;

  if (inRoom) {
    isPrivateFlow = useWs ? (wsState.visibility === 'private') : (lobbyHubState.roomVisibility === 'private');
  } else if (lobbyHubState.activeTab === 'room') {
    isPrivateFlow = (lobbyHubState.roomVisibility === 'private');
  }

  const quickDiffBox = document.getElementById('lobby-quick-bots-diff-box');
  if (quickDiffBox) {
    quickDiffBox.style.display = 'none';
  }

  const roomDiffBox = document.getElementById('lobby-room-bot-diff-box');
  if (roomDiffBox) {
    roomDiffBox.style.display = (!inRoom && isPrivateFlow) ? 'flex' : 'none';
  }

  const activeDiff = isPrivateFlow
    ? normalizeBotDifficulty((inRoom && useWs && wsState.botDifficulty) ? wsState.botDifficulty : lobbyHubState.privateBotDifficulty)
    : enforceOpenMatchBotDifficulty();

  if (isPrivateFlow) {
    setBotDifficulty(activeDiff, { skipStorage: true });
  }

  document.querySelectorAll('[data-room-bot-diff]').forEach((btn) => {
    btn.disabled = !isBotEnabled();
    btn.style.opacity = isBotEnabled() ? '1' : '0.45';
    btn.classList.toggle('active', btn.dataset.roomBotDiff === activeDiff);
  });

  return { isPrivateFlow, activeDiff };
}

export function syncQuickMatchPane(ui = lobbyHubState._uiRef) {
  const mode = lobbyHubState.quickMode;
  const selectedArena = lobbyHubState.quickArenaId || 'RANDOM';

  document.querySelectorAll('[data-quick-arena]').forEach((el) => {
    el.classList.toggle('active', el.dataset.quickArena === selectedArena);
  });

  const arenaTag = document.getElementById('lobby-quick-arena-tag');
  if (arenaTag) {
    if (selectedArena === 'RANDOM') {
      arenaTag.textContent = 'ROTACJA: SEKTOR 01 / 02 / 03 / 04 / 05';
    } else {
      const info = ACTIVE_LOBBY_ARENAS.find(a => a.id === selectedArena);
      arenaTag.textContent = info ? `${info.sector} // ${info.name}` : selectedArena;
    }
  }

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

  // Szybki mecz / otwarty mecz wymusza twardo poziom 2 i ukrywa selektor trudnosci
  applyLobbyBotDifficultyPolicy();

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
        joinStatus.style.color = '#EEF2F6';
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

    const curTeam = deathmatchConfig.playerTeam || 'CYAN';
    const roomTeamBox = document.getElementById('lobby-room-team-box');
    if (roomTeamBox) {
      roomTeamBox.style.display = (lobbyHubState.roomMode === 'FFA') ? 'none' : 'flex';
    }
    document.querySelectorAll('[data-room-team]').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.roomTeam === curTeam);
    });

    const isCtfRoom = (lobbyHubState.roomMode === 'CTF');
    const curWinCond = deathmatchConfig.winCondition || WIN_CONDITIONS.BOTH;
    const curFragLimit = deathmatchConfig.fragLimit || 25;
    const curDuration = deathmatchConfig.duration || 300;
    const winCondBox = document.getElementById('lobby-room-win-cond-box');
    if (winCondBox) winCondBox.style.opacity = isCtfRoom ? '0.45' : '1';
    document.querySelectorAll('[data-room-win-cond]').forEach((btn) => {
      btn.disabled = isCtfRoom;
      btn.classList.toggle('active', !isCtfRoom && btn.dataset.roomWinCond === curWinCond);
    });
    const fragDisabled = isCtfRoom || (curWinCond === WIN_CONDITIONS.TIME);
    const durDisabled = isCtfRoom || (curWinCond === WIN_CONDITIONS.FRAGS);
    const fragBox = document.getElementById('lobby-room-frag-box');
    if (fragBox) fragBox.style.opacity = fragDisabled ? '0.45' : '1';
    const durBox = document.getElementById('lobby-room-duration-box');
    if (durBox) durBox.style.opacity = durDisabled ? '0.45' : '1';
    document.querySelectorAll('[data-room-frag-limit]').forEach((btn) => {
      btn.disabled = fragDisabled;
      btn.classList.toggle('active', parseInt(btn.dataset.roomFragLimit, 10) === curFragLimit);
    });
    document.querySelectorAll('[data-room-duration]').forEach((btn) => {
      btn.disabled = durDisabled;
      btn.classList.toggle('active', parseInt(btn.dataset.roomDuration, 10) === curDuration);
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
    applyLobbyBotDifficultyPolicy();
  } else {
    const useWs = !!(wsState && wsState.connected && wsState.roomId);
    const codeVal = document.getElementById('lobby-room-code-val');
    const roomId = (useWs ? (wsState.roomCode || wsState.roomId) : null) || networkState.roomId || 'REJESTRACJA...';
    if (codeVal) codeVal.textContent = roomId;

    const isHost = useWs ? !!wsState.isHost : (!networkState.isConnected || networkState.isHost);
    const isOpenVis = useWs
      ? (wsState.visibility === 'open')
      : (lobbyHubState.roomVisibility === 'public');

    const { activeDiff } = applyLobbyBotDifficultyPolicy();

    const metaStrip = document.getElementById('lobby-room-meta-strip');
    if (metaStrip) {
      const effectiveArena = (useWs && wsState.arenaId) ? wsState.arenaId : lobbyHubState.roomArenaId;
      const arenaInfo = ACTIVE_LOBBY_ARENAS.find(a => a.id === normalizeLobbyArenaId(effectiveArena)) || ACTIVE_LOBBY_ARENAS[0];
      const effectiveMode = useWs
        ? (wsState.gameMode === 'ctf' || wsState.mode === 'CTF' ? 'CTF 5v5' : (wsState.mode === 'FFA' ? 'FFA' : 'TDM'))
        : (lobbyHubState.roomMode === 'CTF' ? 'CTF 5v5' : lobbyHubState.roomMode);
      const visText = isOpenVis
        ? 'OTWARTY (MATCHMAKING)'
        : 'PRYWATNY (TYLKO KOD / LINK)';
      const diffLevelNum = activeDiff === 'easy' ? 1 : (activeDiff === 'hard' ? 3 : 2);
      const liveDiffHtml = (!isOpenVis && isHost)
        ? `<span class="lobby-meta-pill" id="lobby-room-live-diff-group" style="display:inline-flex;gap:4px;align-items:center;">BOTY: <button type="button" class="lobby-seg-btn${activeDiff === 'easy' ? ' active' : ''}" data-room-live-diff="easy" style="padding:2px 6px;">1</button><button type="button" class="lobby-seg-btn${activeDiff === 'medium' ? ' active' : ''}" data-room-live-diff="medium" style="padding:2px 6px;">2</button><button type="button" class="lobby-seg-btn${activeDiff === 'hard' ? ' active' : ''}" data-room-live-diff="hard" style="padding:2px 6px;">3</button></span>`
        : `<span class="lobby-meta-pill">BOTY POZIOM: ${diffLevelNum}</span>`;
      const toggleVisHtml = (useWs && isHost)
        ? `<button type="button" id="lobby-room-live-vis-btn" class="lobby-meta-pill" style="cursor:pointer;border-color:rgba(255,138,0,0.62);color:#EEF2F6;">ZMIEN NA: ${isOpenVis ? 'PRYWATNY' : 'OTWARTY'}</button>`
        : '';
      const curCond = deathmatchConfig.winCondition || WIN_CONDITIONS.BOTH;
      const curFrags = deathmatchConfig.fragLimit || 25;
      const curMins = Math.round((deathmatchConfig.duration || 300) / 60);
      const goalPillText = (effectiveMode === 'CTF 5v5')
        ? 'CEL: 10 PRZEJEC // 5v5'
        : (curCond === WIN_CONDITIONS.FRAGS
          ? `CEL: ${curFrags} FRAGOW`
          : (curCond === WIN_CONDITIONS.TIME ? `CZAS: ${curMins} MIN` : `CEL: ${curFrags} FRAGOW / ${curMins} MIN`));
      metaStrip.innerHTML = `
        <span class="lobby-meta-pill">MAPA: ${arenaInfo.name}</span>
        <span class="lobby-meta-pill">TRYB: ${effectiveMode}</span>
        <span class="lobby-meta-pill">${goalPillText}</span>
        <span class="lobby-meta-pill">WIDOCZNOSC: ${visText}</span>
        ${liveDiffHtml}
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
  } else {
    applyLobbyBotDifficultyPolicy();
  }

  if (isSplit) {
    renderLobbyHeroPreview(ui);
    startLobbyHeroPreviewLoop(ui, lobbyHubState, { CLASSES, drawPlayer });
  } else {
    stopLobbyHeroPreviewLoop(lobbyHubState);
  }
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

function startQuickMatchFlow(ui) {
  applyLobbyModeToEngine(ui, lobbyHubState.quickMode);
  enforceOpenMatchBotDifficulty();
  const chosenArenaId = (lobbyHubState.quickArenaId && lobbyHubState.quickArenaId !== 'RANDOM')
    ? normalizeLobbyArenaId(lobbyHubState.quickArenaId)
    : pickRandomActiveArenaId();
  const genderId = (ui && ui.selectedGender) || window.player?.gender || 'male';
  const gameMode = normalizeActiveGameMode(lobbyHubState.quickMode).toLowerCase();
  const isCtfQuick = (gameMode === 'ctf');

  if (lobbyHubState.quickSource === 'bots') {
    setBotEnabled(true);
    if (isCtfQuick) {
      setBotCount(9);
    } else if (getBotCount() < 1) {
      setBotCount(lobbyHubState.quickBotCount || 3);
    }
    if (typeof syncDevBotButtonUI === 'function') syncDevBotButtonUI();
    if (ui && ui.callbacks && typeof ui.callbacks.onSelectArena === 'function') {
      ui.callbacks.onSelectArena(chosenArenaId, genderId);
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
  const hasExplicitArena = Boolean(lobbyHubState.quickArenaId && lobbyHubState.quickArenaId !== 'RANDOM');
  startQuickMatchSearch(getEffectivePlayerNick(), {
    arenaId: chosenArenaId,
    strictArena: hasExplicitArena,
    gameMode,
    maxPlayers: isCtfQuick ? 10 : 6,
    botFillEnabled: true,
    searchWindowMs: 4500,
    onOfflineFallback: () => {
      setBotEnabled(true);
      if (isCtfQuick) {
        setBotCount(9);
      } else if (getBotCount() < 1) {
        setBotCount(lobbyHubState.quickBotCount || 3);
      }
      if (typeof syncDevBotButtonUI === 'function') syncDevBotButtonUI();
      const bStatus = document.getElementById('briefing-matchmake-status');
      if (bStatus) {
        bStatus.style.color = '#fbbf24';
        bStatus.textContent = 'Serwer offline — uruchamianie bitwy z botami AI...';
      }
      if (ui && ui.callbacks && typeof ui.callbacks.onSelectArena === 'function') {
        ui.callbacks.onSelectArena(chosenArenaId, genderId);
      }
    }
  });
  syncQuickMatchPane(ui);
}

function startCustomRoomMatch(ui) {
  applyLobbyModeToEngine(ui, lobbyHubState.roomMode);
  const useWs = !!(wsState && wsState.connected && wsState.roomId);
  const isPrivate = useWs ? (wsState.visibility === 'private') : (lobbyHubState.roomVisibility === 'private');
  if (isPrivate) {
    const privDiff = useWs && wsState.botDifficulty ? wsState.botDifficulty : lobbyHubState.privateBotDifficulty;
    setBotDifficulty(privDiff, { skipStorage: true });
  } else {
    enforceOpenMatchBotDifficulty();
  }
  const arenaId = normalizeLobbyArenaId(wsState?.connected && wsState.arenaId ? wsState.arenaId : lobbyHubState.roomArenaId);
  const genderId = (ui && ui.selectedGender) || window.player?.gender || 'male';

  if (networkState && networkState.conn && networkState.isConnected) {
    try { networkState.conn.send({ type: 'start_game' }); } catch (_) {}
  }
  if (wsState && wsState.connected) {
    enterMultiplayerMatch({ arenaId });
    return;
  }
  if (ui && ui.callbacks && typeof ui.callbacks.onSelectArena === 'function') {
    ui.callbacks.onSelectArena(arenaId, genderId);
  }
}

export function initLobbyHub(ui) {
  lobbyHubState._uiRef = ui;
  ensureLobbyHubDOM();
  buildDynamicQuickArenasGrid(lobbyHubState.quickArenaId);
  buildDynamicRoomArenasGrid(lobbyHubState.roomArenaId);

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

  // Przycisk powrotu po prawej czesci gornego paska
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

  // Otwieranie Kreatora Postaci z lewej kolumny (klikniecie w podglad)
  const openCreatorFromHero = () => {
    playUiClick();
    openLobbyTab('creator');
  };
  const heroStage = document.getElementById('lobby-hero-stage');
  if (heroStage) {
    heroStage.addEventListener('mouseenter', () => playUiHover());
    heroStage.addEventListener('click', openCreatorFromHero);
    heroStage.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        openCreatorFromHero();
      }
    });
  }
  const openArmoryFromHero = () => {
    playUiClick();
    openLobbyTab('armory');
  };
  const heroLoadoutGrid = document.getElementById('lobby-hero-loadout-grid');
  if (heroLoadoutGrid) {
    heroLoadoutGrid.addEventListener('mouseenter', () => playUiHover());
    heroLoadoutGrid.addEventListener('click', openArmoryFromHero);
    heroLoadoutGrid.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        openArmoryFromHero();
      }
    });
  }

  // Zakladka 1: SZYBKI MECZ
  document.querySelectorAll('[data-quick-arena]').forEach((el) => {
    el.addEventListener('mouseenter', () => playUiHover());
    el.addEventListener('click', () => {
      playUiClick();
      const raw = el.dataset.quickArena || 'RANDOM';
      lobbyHubState.quickArenaId = (raw === 'RANDOM') ? 'RANDOM' : normalizeLobbyArenaId(raw);
      try { localStorage.setItem(QUICK_ARENA_KEY, lobbyHubState.quickArenaId); } catch (_) {}
      if (lobbyHubState.quickArenaId !== 'RANDOM' && typeof window.switchArena === 'function') {
        window.switchArena(lobbyHubState.quickArenaId, window.player);
      }
      syncQuickMatchPane(ui);
    });
  });

  document.querySelectorAll('#lobby-quick-modes-grid .lobby-mode-card').forEach((card) => {
    card.addEventListener('mouseenter', () => playUiHover());
    card.addEventListener('click', () => {
      playUiClick();
      lobbyHubState.quickMode = normalizeActiveGameMode(card.dataset.quickMode);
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
      lobbyHubState.roomMode = normalizeActiveGameMode(btn.dataset.roomMode);
      applyLobbyModeToEngine(ui, lobbyHubState.roomMode);
      if (lobbyHubState.roomMode === 'CTF' && isBotEnabled()) {
        setBotCount(9);
        if (typeof syncDevBotButtonUI === 'function') syncDevBotButtonUI();
      }
      syncCreateRoomPane(ui);
    });
  });

  document.querySelectorAll('[data-room-visibility]').forEach((btn) => {
    btn.addEventListener('click', () => {
      playUiClick();
      lobbyHubState.roomVisibility = btn.dataset.roomVisibility === 'public' ? 'public' : 'private';
      try { localStorage.setItem(ROOM_VISIBILITY_KEY, lobbyHubState.roomVisibility); } catch (_) {}
      applyLobbyBotDifficultyPolicy();
      syncCreateRoomPane(ui);
    });
  });

  document.querySelectorAll('[data-room-team]').forEach((btn) => {
    btn.addEventListener('click', () => {
      playUiClick();
      const team = btn.dataset.roomTeam;
      if (!team) return;
      setDeathmatchPlayerTeam(team);
      if (ui && ui.settings) {
        ui.settings.playerTeam = team;
        saveSettings(ui);
      }
      syncDeathmatchUI(ui);
      syncQuickMatchPane(ui);
      syncCreateRoomPane(ui);
    });
  });

  document.querySelectorAll('[data-room-win-cond]').forEach((btn) => {
    btn.addEventListener('click', () => {
      playUiClick();
      const cond = btn.dataset.roomWinCond;
      if (!cond) return;
      setDeathmatchWinCondition(cond);
      if (ui && ui.settings) {
        ui.settings.winCondition = cond;
        saveSettings(ui);
      }
      syncDeathmatchUI(ui);
      syncCreateRoomPane(ui);
    });
  });

  document.querySelectorAll('[data-room-frag-limit]').forEach((btn) => {
    btn.addEventListener('click', () => {
      playUiClick();
      const lim = parseInt(btn.dataset.roomFragLimit, 10);
      if (!Number.isFinite(lim) || lim <= 0) return;
      setDeathmatchFragLimit(lim);
      if (ui && ui.settings) {
        ui.settings.fragLimit = lim;
        saveSettings(ui);
      }
      syncDeathmatchUI(ui);
      syncCreateRoomPane(ui);
    });
  });

  document.querySelectorAll('[data-room-duration]').forEach((btn) => {
    btn.addEventListener('click', () => {
      playUiClick();
      const dur = parseInt(btn.dataset.roomDuration, 10);
      if (!Number.isFinite(dur) || dur <= 0) return;
      setDeathmatchDuration(dur);
      if (ui && ui.settings) {
        ui.settings.matchDuration = dur;
        saveSettings(ui);
      }
      syncDeathmatchUI(ui);
      syncCreateRoomPane(ui);
    });
  });

  document.querySelectorAll('[data-room-bot-diff]').forEach((btn) => {
    btn.addEventListener('click', () => {
      if (lobbyHubState.roomVisibility !== 'private') return;
      playUiClick();
      const diff = normalizeBotDifficulty(btn.dataset.roomBotDiff);
      lobbyHubState.privateBotDifficulty = diff;
      setBotDifficulty(diff);
      applyLobbyBotDifficultyPolicy();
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
      const liveDiffBtn = e.target && e.target.closest ? e.target.closest('[data-room-live-diff]') : null;
      if (liveDiffBtn && wsState && wsState.connected && wsState.isHost && wsState.visibility === 'private') {
        playUiClick();
        const nextDiff = normalizeBotDifficulty(liveDiffBtn.dataset.roomLiveDiff);
        lobbyHubState.privateBotDifficulty = nextDiff;
        setDedicatedRoomBotDifficulty(nextDiff);
        syncCreateRoomPane(ui);
        return;
      }
      const visBtn = e.target && e.target.closest ? e.target.closest('#lobby-room-live-vis-btn') : null;
      if (!visBtn) return;
      if (!wsState || !wsState.connected || !wsState.isHost) return;
      playUiClick();
      const nextVis = wsState.visibility === 'open' ? 'private' : 'open';
      lobbyHubState.roomVisibility = nextVis === 'open' ? 'public' : 'private';
      try { localStorage.setItem(ROOM_VISIBILITY_KEY, lobbyHubState.roomVisibility); } catch (_) {}
      setDedicatedRoomVisibility(nextVis);
      applyLobbyBotDifficultyPolicy();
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
      const gameMode = normalizeActiveGameMode(lobbyHubState.roomMode).toLowerCase();
      const isCtfCreate = (gameMode === 'ctf');
      const visibility = lobbyHubState.roomVisibility === 'public' ? 'open' : 'private';
      const botFillEnabled = isBotEnabled();
      const targetBotCount = botFillEnabled ? (isCtfCreate ? 9 : getBotCount()) : 0;
      const roomBotDifficulty = visibility === 'private'
        ? normalizeBotDifficulty(lobbyHubState.privateBotDifficulty)
        : enforceOpenMatchBotDifficulty();
      createDedicatedRoom(getEffectivePlayerNick(), {
        arenaId,
        gameMode,
        maxPlayers: isCtfCreate ? 10 : 6,
        visibility,
        botFillEnabled,
        targetBotCount,
        botDifficulty: roomBotDifficulty,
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
      statusEl.style.color = '#EEF2F6';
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
