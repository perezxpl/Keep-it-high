// =============================================================================
// JS/NETWORKWEBSOCKET.JS - KLIENT DEDYKOWANEGO SERWERA WEBSOCKET (DO 6 GRACZY)
// Automatyczny matchmaking, laczenie do pokoi z limitem 6 graczy i synchronizacja
// Standard: Zero emojis, modularyzacja ES, pelna integracja z silnikiem gry
// =============================================================================

import {
  getOrCreateRemotePlayer,
  getActiveRemotePlayers,
  removeRemotePlayer,
  clearAllRemotePlayers,
  MAX_MATCH_PLAYERS
} from './networkPlayers.js';
import {
  bots,
  getActiveBots,
  setBotCount,
  setBotEnabled,
  balanceBotClasses,
  getMpBotCount,
  getBotDifficulty,
  setBotDifficulty,
  normalizeBotDifficulty,
  enforceOpenMatchBotDifficulty,
  DEFAULT_OPEN_MATCH_DIFFICULTY
} from './bot.js';
import { player, normalizeGender } from './player.js';
import { findDynamicSafeSpawns } from './player/spawnSafety.js';
import { getLocalPlayerCustomVisuals } from './player/hair.js';
import { switchArena, activeArenaId, customObstacles } from './obstacles.js';
import { getActiveArena } from './arenas/index.js';
import { GROUND_Y } from './world.js';
import {
  refreshDeathmatchParticipants,
  setDeathmatchMode,
  deathmatchState,
  DEATHMATCH_MODES,
  DEATHMATCH_PHASES,
  TEAMS
} from './deathmatch/index.js';
import { ACID_SURGE_SYSTEM } from './arenas/arena2/state.js';
import { triggerCombatFeedBanner } from './ui/combatFeed.js';
import { addChatMessageToUI, updatePingUI } from './networkUI.js';
import { playUiClick } from './audio/index.js';
import { getLocalPlayerRankInfo, getPlayerXP } from './progression.js';
import { isValidShopSkinForSlot } from './shop/catalog.js';
import { normalizeActiveGameMode } from './gameModes.js';
import { enqueueNetworkPacket, clearNetworkQueue } from './networkQueue.js';
import {
  applyHostBotFillOnPlayerJoined,
  applyHostBotFillOnPlayerLeft
} from './network/backfill.js';
import { resetPingMetrics } from './network/ping.js';
import {
  normalizeRoomCode,
  wsState,
  DEFAULT_PRODUCTION_SERVER_URL,
  wsTimers,
  activeWsCallbacks,
  setActiveWsCallbacks,
  resetActiveWsCallbacks,
  notifyWsUiSync,
  clearWsTimers,
  resetMatchmakingUiButtons,
  updateBriefingServerIndicator,
  getDefaultServerUrl,
  sendWsPacket
} from './network/wsTransport.js';
import {
  registerPingUiUpdater,
  handleServerPongMessage,
  stopWsPingLoop,
  startWsPingLoop,
  getNetworkPingInfo,
  stopLobbyPingProbe,
  ensureLobbyServerProbe
} from './network/wsPingProbe.js';

registerPingUiUpdater(updatePingUI);
wsState.maxPlayers = MAX_MATCH_PLAYERS;

export {
  normalizeRoomCode,
  wsState,
  DEFAULT_PRODUCTION_SERVER_URL,
  getDefaultServerUrl,
  sendWsPacket,
  getNetworkPingInfo,
  stopLobbyPingProbe,
  ensureLobbyServerProbe
};

function buildLocalJoinProfile(playerName) {
  const gender = normalizeGender(player?.gender || player?.customVisuals?.gender);
  const currentVisuals = { ...(getLocalPlayerCustomVisuals() || {}), ...(player?.customVisuals || {}), gender };
  if (!isValidShopSkinForSlot('jetpackSkin', currentVisuals.jetpackSkin)) delete currentVisuals.jetpackSkin;
  if (!isValidShopSkinForSlot('bootsSkin', currentVisuals.bootsSkin)) delete currentVisuals.bootsSkin;
  if (!isValidShopSkinForSlot('effectSkin', currentVisuals.trailEffect)) delete currentVisuals.trailEffect;
  if (!isValidShopSkinForSlot('headSkin', currentVisuals.headSkin)) delete currentVisuals.headSkin;
  if (!isValidShopSkinForSlot('costumeSkin', currentVisuals.costumeSkin)) delete currentVisuals.costumeSkin;
  const rankInfo = getLocalPlayerRankInfo();
  const rankXp = getPlayerXP();
  if (player) {
    player.rankId = rankInfo.rankId;
    player.rankIndex = rankInfo.rankIndex;
  }
  return {
    name: String(playerName || player?.name || 'Operator').trim().slice(0, 20) || 'Operator',
    gender,
    classId: player?.currentClass?.id || player?.classId || 'STRIKER',
    rankId: rankInfo.rankId,
    rankXp,
    customVisuals: currentVisuals
  };
}

function buildTargetedInitSyncPayload(targetId) {
  const hostProfile = buildLocalJoinProfile(player?.name);
  const arenaObj = getActiveArena();
  const isA2 = (activeArenaId === 'ARENA_2' || activeArenaId === 'ARENA_2_SECTOR_X' || activeArenaId === 'ARENA_2_PANDORA');
  let clientSpawn = null;
  if (arenaObj && Array.isArray(arenaObj.spawns) && arenaObj.spawns.length > 0) {
    const safePool = findDynamicSafeSpawns(arenaObj, player || { w: 30, h: 70 }, GROUND_Y, arenaObj.spawns);
    const chosen = (Array.isArray(safePool) && safePool.length > 0)
      ? safePool[Math.floor(Math.random() * safePool.length)]
      : arenaObj.spawns[0];
    if (chosen) {
      clientSpawn = {
        x: Math.round(chosen.x),
        y: Math.round(chosen.y - 2),
        relY: Math.round((GROUND_Y - (chosen.y - 2)) * 10) / 10,
        facing: chosen.facing || -1
      };
    }
  }
  const activeBotsList = getActiveBots();
  return {
    type: 'init_sync',
    targetId,
    arenaId: wsState.arenaId || activeArenaId || 'ARENA_2',
    mode: wsState.mode,
    gameMode: wsState.gameMode,
    visibility: wsState.visibility,
    inProgress: wsState.status === 'in_game' || wsState.inProgress,
    botFillEnabled: wsState.botFillEnabled,
    targetBotCount: wsState.targetBotCount,
    botDifficulty: wsState.visibility === 'private' ? normalizeBotDifficulty(wsState.botDifficulty) : DEFAULT_OPEN_MATCH_DIFFICULTY,
    botCount: activeBotsList.length,
    botTeams: activeBotsList.map(b => b.team || 'ORANGE'),
    customObstacles,
    deathmatch: {
      timeRemaining: Math.round(deathmatchState.timeRemaining * 10) / 10,
      elapsedTime: Math.round((deathmatchState.elapsedTime || 0) * 10) / 10,
      mode: deathmatchState.mode,
      matchPhase: deathmatchState.matchPhase || DEATHMATCH_PHASES.ACTIVE,
      scoreCyan: deathmatchState.teamScores ? (deathmatchState.teamScores[TEAMS.CYAN] || 0) : 0,
      scoreOrange: deathmatchState.teamScores ? (deathmatchState.teamScores[TEAMS.ORANGE] || 0) : 0
    },
    acidState: isA2 && typeof ACID_SURGE_SYSTEM !== 'undefined' ? {
      state: ACID_SURGE_SYSTEM.state,
      timer: Math.round(ACID_SURGE_SYSTEM.timer * 10) / 10,
      currentY: Math.round(ACID_SURGE_SYSTEM.currentY),
      relCurrentY: Math.round((GROUND_Y - ACID_SURGE_SYSTEM.currentY) * 10) / 10
    } : null,
    a3State: (typeof window !== 'undefined' && typeof window.serializeArena3State === 'function') ? window.serializeArena3State() : null,
    a5Grid: (typeof window !== 'undefined' && typeof window.serializeArena5Grid === 'function') ? window.serializeArena5Grid() : null,
    ctfState: (typeof window !== 'undefined' && typeof window.serializeCtfState === 'function') ? window.serializeCtfState() : null,
    hostProfile: {
      id: wsState.socketId || null, slotIndex: typeof wsState.slotIndex === 'number' ? wsState.slotIndex : 0,
      name: hostProfile.name, team: player?.team || 'CYAN', gender: hostProfile.gender, classId: hostProfile.classId,
      rankId: hostProfile.rankId, rankXp: hostProfile.rankXp, customVisuals: hostProfile.customVisuals
    },
    clientSpawn
  };
}

/**
 * Obsluguje blad lub zerwanie polaczenia z serwerem i aktualizuje interfejs
 */
export function handleWsConnectionFailure(errorMessage) {
  const wasQuickMatch = !!wsState.isQuickMatch;
  const offlineFallbackCb = activeWsCallbacks.onOfflineFallback;
  const errorCb = activeWsCallbacks.onRoomError;

  clearWsTimers();
  stopWsPingLoop(false);
  resetPingMetrics(wsState, 'offline');
  updatePingUI(null);

  wsState.connected = false;
  wsState.socketId = null;
  wsState.status = 'disconnected';
  wsState.roomId = null;
  wsState.roomCode = null;
  wsState.playersCount = 1;
  wsState.roomPlayers = [];
  wsState.botTeams = null;
  wsState.inProgress = false;
  wsState.isQuickMatch = false;
  wsState.roomError = errorMessage || 'Blad polaczenia z serwerem.';

  if (wsState.socket) {
    try { wsState.socket.close(); } catch (_) {}
    wsState.socket = null;
  }

  updateBriefingServerIndicator('error');

  const briefingStatus = document.getElementById('briefing-matchmake-status');
  if (briefingStatus) {
    briefingStatus.style.color = '#f87171';
    briefingStatus.textContent = wsState.roomError;
  }

  const briefingMmBtn = document.getElementById('briefing-matchmake-btn');
  if (briefingMmBtn) {
    briefingMmBtn.textContent = 'SPROBUJ PONOWNIE';
  }

  const launchBtn = document.getElementById('btn-arena-launch');
  const btnText = launchBtn ? launchBtn.querySelector('.btn-text') : null;
  if (btnText) {
    btnText.textContent = 'SPROBUJ PONOWNIE';
  }

  const mmBtn = document.getElementById('mp-matchmake-btn');
  if (mmBtn) {
    mmBtn.textContent = 'SPROBUJ PONOWNIE';
    mmBtn.classList.remove('mp-btn-searching');
  }

  const mmStatus = document.getElementById('mp-matchmake-status');
  if (mmStatus) {
    mmStatus.style.display = 'block';
    mmStatus.style.color = '#f87171';
    mmStatus.textContent = wsState.roomError;
  }

  if (typeof errorCb === 'function') {
    try { errorCb(wsState.roomError); } catch (_) {}
  }
  notifyWsUiSync('error');

  if (wasQuickMatch && typeof offlineFallbackCb === 'function') {
    resetActiveWsCallbacks();
    try { offlineFallbackCb(wsState.roomError); } catch (_) {}
  }
}

function openWsConnectionAndSend(options = {}, onOpenSend) {
  clearWsTimers();
  stopLobbyPingProbe({ preservePingState: true });
  stopWsPingLoop(false);

  setActiveWsCallbacks(options);

  const url = options.serverUrl || getDefaultServerUrl();
  wsState.serverUrl = url;
  wsState.status = 'connecting';
  wsState.roomError = null;
  wsState.pendingJiPSnapshot = null;

  if (wsState.socket) {
    const prevSocket = wsState.socket;
    wsState.socket = null;
    try { prevSocket.close(); } catch (_) {}
  }

  updateBriefingServerIndicator('connecting');
  notifyWsUiSync('connecting');

  const briefingStatus = document.getElementById('briefing-matchmake-status');
  if (briefingStatus) {
    briefingStatus.style.color = '#38bdf8';
    briefingStatus.textContent = 'Laczenie z serwerem...';
  }
  const briefingMmBtn = document.getElementById('briefing-matchmake-btn');
  if (briefingMmBtn) {
    briefingMmBtn.textContent = 'ANULUJ SZUKANIE...';
  }
  const launchBtn = document.getElementById('btn-arena-launch');
  const btnText = launchBtn ? launchBtn.querySelector('.btn-text') : null;
  if (btnText) {
    btnText.textContent = 'ANULUJ SZUKANIE...';
  }

  // Wake-up ping (Render free tier usypia kontenery)
  const httpUrl = url.replace(/^wss:/i, 'https:').replace(/^ws:/i, 'http:');
  try {
    wsTimers.abortController = new AbortController();
    fetch(httpUrl, { method: 'GET', mode: 'cors', cache: 'no-store', signal: wsTimers.abortController.signal })
      .then(res => {
        if (res.ok && wsState.status === 'connecting') {
          const bStatus = document.getElementById('briefing-matchmake-status');
          if (bStatus) {
            bStatus.style.color = '#4ade80';
            bStatus.textContent = 'Serwer aktywny! Nawiazanie polaczenia WebSocket...';
          }
        }
      })
      .catch(() => {});
  } catch (_) {}

  wsTimers.wakeup = setTimeout(() => {
    if (wsState.status === 'connecting') {
      const bStatus = document.getElementById('briefing-matchmake-status');
      if (bStatus) {
        bStatus.style.color = '#fbbf24';
        bStatus.textContent = 'Wybudzanie serwera w chmurze... Prosze czekac...';
      }
      notifyWsUiSync('wakeup');
    }
  }, 3500);

  const connectTimeoutMs = Math.max(2000, Number(options.connectTimeoutMs) || 55000);
  const connectDeadline = Date.now() + connectTimeoutMs;
  wsTimers.connection = setTimeout(() => {
    if (wsState.status === 'connecting') {
      handleWsConnectionFailure('Przekroczono czas oczekiwania na serwer sieciowy.');
    }
  }, connectTimeoutMs);

  const openSocket = () => {
    if (wsState.status !== 'connecting') return;
    try {
      const ws = new WebSocket(url);
      wsState.socket = ws;

      ws.onopen = () => {
        if (wsState.socket !== ws) return;
        clearWsTimers();
        wsState.connected = true;
        wsState.status = 'searching';
        if (wsState.pingStatus === 'offline') wsState.pingStatus = 'connecting';
        updateBriefingServerIndicator('online');
        startWsPingLoop(ws);
        notifyWsUiSync('searching');
        if (typeof onOpenSend === 'function') {
          onOpenSend(ws);
        }
      };

      ws.onmessage = (event) => {
        if (wsState.socket !== ws) return;
        handleServerMessage(event.data);
      };

      ws.onclose = () => {
        if (wsState.socket !== ws) return;
        if (wsState.roomError && wsState.status === 'disconnected') {
          wsState.socket = null;
          return;
        }
        if (wsState.status === 'connecting') {
          if (!options.noRetry && Date.now() < connectDeadline - 3000) {
            wsTimers.retry = setTimeout(() => {
              if (wsState.status === 'connecting' && wsState.socket === ws) {
                openSocket();
              }
            }, 2200);
            return;
          }
          handleWsConnectionFailure('Serwer sieciowy niedostepny lub zamknal polaczenie.');
        } else if (wsState.status === 'searching') {
          handleWsConnectionFailure('Polaczenie z serwerem zostalo zamkniete przed dolaczeniem do pokoju.');
        } else {
          const wasInRoom = (wsState.status === 'matched' || wsState.status === 'in_game');
          clearWsTimers();
          stopWsPingLoop(true);
          wsState.connected = false;
          wsState.socketId = null;
          wsState.status = 'disconnected';
          wsState.roomId = null;
          wsState.roomCode = null;
          wsState.roomPlayers = [];
          wsState.inProgress = false;
          wsState.isQuickMatch = false;
          wsState.botTeams = null;
          if (wsState.socket === ws) wsState.socket = null;
          clearAllRemotePlayers();
          clearNetworkQueue();
          updateBriefingServerIndicator('idle');
          resetMatchmakingUiButtons();
          notifyWsUiSync('disconnected');
          if (wasInRoom) {
            triggerCombatFeedBanner('SYSTEM', 'UTRACONO POLACZENIE Z SERWEREM');
          }
        }
      };

      ws.onerror = (err) => {
        if (wsState.socket !== ws) return;
        console.warn('[WS CLIENT] Blad polaczenia z serwerem dedykowanym:', err);
        if (wsState.status === 'searching') {
          handleWsConnectionFailure('Nie udalo sie polaczyc z serwerem dedykowanym.');
        }
      };
    } catch (e) {
      console.warn('[WS CLIENT] Blad inicjalizacji WebSocket:', e);
      handleWsConnectionFailure('Blad inicjalizacji klienta WebSocket.');
    }
  };

  openSocket();
}

/**
 * Rozpoczyna automatyczny matchmaking (lub dolaczenie po ?room=).
 */
export function startDedicatedMatchmaking(playerName, options = {}) {
  const gameMode = normalizeActiveGameMode(options.gameMode || options.mode).toLowerCase();
  wsState.gameMode = gameMode;
  wsState.mode = (gameMode === 'ffa' || options.mode === 'FFA') ? 'FFA' : (gameMode === 'ctf' ? 'CTF' : 'TEAMS');
  wsState.arenaId = options.arenaId || activeArenaId || 'ARENA_2';
  wsState.isQuickMatch = !!options.isQuickMatch;
  wsState.botDifficulty = DEFAULT_OPEN_MATCH_DIFFICULTY;
  enforceOpenMatchBotDifficulty();

  let requestedRoomId = options.roomId || null;
  if (!requestedRoomId && typeof window !== 'undefined' && window.location) {
    try {
      requestedRoomId = new URLSearchParams(window.location.search).get('room')
        || new URLSearchParams(window.location.search).get('serverRoom')
        || null;
    } catch (_) {}
  }

  openWsConnectionAndSend(options, (ws) => {
    const profile = buildLocalJoinProfile(playerName);
    const cleanCode = requestedRoomId ? normalizeRoomCode(requestedRoomId) : null;
    ws.send(JSON.stringify({
      type: cleanCode ? 'JOIN_ROOM' : 'MATCHMAKE',
      name: profile.name,
      gender: profile.gender,
      classId: profile.classId,
      rankId: profile.rankId,
      rankXp: profile.rankXp,
      customVisuals: profile.customVisuals,
      preferredArena: wsState.arenaId,
      mode: wsState.mode,
      gameMode: wsState.gameMode,
      ...(cleanCode ? { roomId: cleanCode, code: cleanCode } : {})
    }));
  });
}

/**
 * Szybki Mecz (Etap 2):
 * Scenariusz A: wyszukuje otwarte pokoje (takze inProgress) przez 3-5s okno.
 * Scenariusz B: po 4.5s bez pokoju zaklada wlasny otwarty pokoj z botami i startuje bitwe.
 * Scenariusz C: przy niedostepnosci WS odpala bezpieczny fallback offline z botami.
 */
export function startQuickMatchSearch(playerName, options = {}) {
  const gameMode = normalizeActiveGameMode(options.gameMode || options.mode).toLowerCase();
  const mode = gameMode === 'ffa' ? 'FFA' : (gameMode === 'ctf' ? 'CTF' : 'TEAMS');
  const maxPlayers = typeof options.maxPlayers === 'number' ? options.maxPlayers : (gameMode === 'ctf' ? 10 : MAX_MATCH_PLAYERS);
  const arenaPool = ['ARENA_1', 'ARENA_2', 'ARENA_3', 'ARENA_4', 'ARENA_5'];
  const preferredArena = options.arenaId || arenaPool[Math.floor(Math.random() * arenaPool.length)];
  const strictArena = !!options.strictArena;
  const botFillEnabled = options.botFillEnabled !== false;
  const targetBotCount = typeof options.targetBotCount === 'number' ? options.targetBotCount : null;
  const searchWindowMs = Math.max(1000, Math.min(8000, Number(options.searchWindowMs) || 4500));

  wsState.isQuickMatch = true;
  wsState.gameMode = gameMode;
  wsState.mode = mode;
  wsState.visibility = 'open';
  wsState.botFillEnabled = botFillEnabled;
  wsState.targetBotCount = targetBotCount;
  wsState.botDifficulty = DEFAULT_OPEN_MATCH_DIFFICULTY;
  enforceOpenMatchBotDifficulty();
  wsState.arenaId = preferredArena;

  openWsConnectionAndSend({
    ...options,
    connectTimeoutMs: options.connectTimeoutMs || 8000,
    noRetry: options.noRetry ?? false
  }, (ws) => {
    const profile = buildLocalJoinProfile(playerName);
    ws.send(JSON.stringify({
      type: 'MATCHMAKE',
      searchOnly: true,
      name: profile.name,
      gender: profile.gender,
      classId: profile.classId,
      rankId: profile.rankId,
      rankXp: profile.rankXp,
      customVisuals: profile.customVisuals,
      preferredArena,
      strictArena,
      mode,
      gameMode
    }));

    wsTimers.quickSearch = setTimeout(() => {
      if (wsState.status !== 'searching' || wsState.socket !== ws || ws.readyState !== WebSocket.OPEN) {
        return;
      }
      const chosenArena = options.arenaId || arenaPool[Math.floor(Math.random() * arenaPool.length)];
      wsState.arenaId = chosenArena;
      const freshProfile = buildLocalJoinProfile(playerName);
      ws.send(JSON.stringify({
        type: 'CREATE_ROOM',
        name: freshProfile.name,
        gender: freshProfile.gender,
        classId: freshProfile.classId,
        rankId: freshProfile.rankId,
        rankXp: freshProfile.rankXp,
        customVisuals: freshProfile.customVisuals,
        arenaId: chosenArena,
        mode,
        gameMode,
        maxPlayers,
        visibility: 'open',
        inProgress: true,
        botFillEnabled,
        targetBotCount,
        botDifficulty: DEFAULT_OPEN_MATCH_DIFFICULTY
      }));
    }, searchWindowMs);
  });
}

/**
 * Zaklada wlasny pokoj w Lobby (PRYWATNY lub OTWARTY) z wybranymi opcjami i botami.
 */
export function createDedicatedRoom(playerName, options = {}) {
  const gameMode = normalizeActiveGameMode(options.gameMode || options.mode).toLowerCase();
  const mode = (gameMode === 'ffa' || options.mode === 'FFA') ? 'FFA' : (gameMode === 'ctf' ? 'CTF' : 'TEAMS');
  const maxPlayers = typeof options.maxPlayers === 'number' ? options.maxPlayers : (gameMode === 'ctf' ? 10 : MAX_MATCH_PLAYERS);
  const visibility = options.visibility === 'private' ? 'private' : 'open';
  const botFillEnabled = options.botFillEnabled !== false;
  const targetBotCount = typeof options.targetBotCount === 'number' ? options.targetBotCount : null;
  const arenaId = options.arenaId || activeArenaId || 'ARENA_2';
  const effectiveDiff = visibility === 'private'
    ? normalizeBotDifficulty(options.botDifficulty || getBotDifficulty())
    : enforceOpenMatchBotDifficulty();

  wsState.isQuickMatch = false;
  wsState.gameMode = gameMode;
  wsState.mode = mode;
  wsState.visibility = visibility;
  wsState.botFillEnabled = botFillEnabled;
  wsState.targetBotCount = targetBotCount;
  wsState.botDifficulty = effectiveDiff;
  wsState.arenaId = arenaId;
  wsState.inProgress = !!options.inProgress;

  openWsConnectionAndSend(options, (ws) => {
    const profile = buildLocalJoinProfile(playerName);
    ws.send(JSON.stringify({
      type: 'CREATE_ROOM',
      name: profile.name,
      gender: profile.gender,
      classId: profile.classId,
      rankId: profile.rankId,
      rankXp: profile.rankXp,
      customVisuals: profile.customVisuals,
      arenaId,
      mode,
      gameMode,
      maxPlayers,
      visibility,
      inProgress: !!options.inProgress,
      botFillEnabled,
      targetBotCount,
      botDifficulty: effectiveDiff
    }));
  });
}

/**
 * Dolacza do konkretnego pokoju po krotkim kodzie (lub linku ?room=KOD).
 */
export function joinDedicatedRoomByCode(roomCode, playerName, options = {}) {
  const cleanCode = normalizeRoomCode(roomCode);
  if (!cleanCode) {
    const msg = 'Wpisz poprawny kod pokoju (4-5 znakow).';
    wsState.roomError = msg;
    if (typeof options.onRoomError === 'function') options.onRoomError(msg);
    notifyWsUiSync('error');
    return false;
  }

  wsState.isQuickMatch = false;
  openWsConnectionAndSend({ ...options, noRetry: true, connectTimeoutMs: options.connectTimeoutMs || 10000 }, (ws) => {
    const profile = buildLocalJoinProfile(playerName);
    ws.send(JSON.stringify({
      type: 'JOIN_ROOM',
      roomId: cleanCode,
      code: cleanCode,
      name: profile.name,
      gender: profile.gender,
      classId: profile.classId,
      rankId: profile.rankId,
      rankXp: profile.rankXp,
      customVisuals: profile.customVisuals
    }));
  });
  return true;
}

/**
 * Zmienia widocznosc pokoju na zywo (wylacznie dla hosta).
 */
export function setDedicatedRoomVisibility(visibility) {
  if (!wsState.connected || !wsState.isHost) return false;
  const nextVisibility = visibility === 'private' ? 'private' : 'open';
  wsState.visibility = nextVisibility;
  if (nextVisibility === 'open') {
    wsState.botDifficulty = DEFAULT_OPEN_MATCH_DIFFICULTY;
    enforceOpenMatchBotDifficulty();
  }
  const sent = sendWsPacket({
    type: 'SET_ROOM_VISIBILITY',
    visibility: nextVisibility
  });
  notifyWsUiSync('visibility');
  return sent;
}

/**
 * Zmienia poziom trudnosci botow (wylacznie dla hosta pokoju prywatnego).
 */
export function setDedicatedRoomBotDifficulty(diff) {
  if (!wsState.connected || !wsState.isHost || wsState.visibility !== 'private') return false;
  const nextDiff = normalizeBotDifficulty(diff);
  wsState.botDifficulty = nextDiff;
  setBotDifficulty(nextDiff, { skipStorage: true });
  const sent = sendWsPacket({
    type: 'SET_ROOM_BOT_DIFFICULTY',
    botDifficulty: nextDiff
  });
  notifyWsUiSync('bot_difficulty');
  return sent;
}

/**
 * Anuluje biezace poszukiwanie lub opuszcza pokoj na serwerze WS.
 */
export function cancelDedicatedMatchmaking() {
  clearWsTimers();
  stopWsPingLoop(true);
  resetActiveWsCallbacks();

  if (wsState.socket) {
    const oldSocket = wsState.socket;
    wsState.socket = null;
    if (wsState.connected) {
      try {
        oldSocket.send(JSON.stringify({ type: 'LEAVE_MATCH' }));
      } catch (_) {}
    }
    try { oldSocket.close(); } catch (_) {}
  }
  wsState.connected = false;
  wsState.socketId = null;
  wsState.status = 'disconnected';
  wsState.roomId = null;
  wsState.roomCode = null;
  wsState.hostId = null;
  wsState.isHost = false;
  wsState.playersCount = 1;
  wsState.roomPlayers = [];
  wsState.inProgress = false;
  wsState.isQuickMatch = false;
  wsState.roomError = null;
  wsState.pendingJiPSnapshot = null;
  wsState.botTeams = null;
  clearAllRemotePlayers();
  clearNetworkQueue();

  updateBriefingServerIndicator('idle');
  resetMatchmakingUiButtons();
  notifyWsUiSync('disconnected');
}

/**
 * Wprowadza gracza do bitwy multiplayer (przełączenie areny, start rundy z 3s odliczaniem, ukrycie modali)
 * @param {Object} [options]
 */
export function enterMultiplayerMatch(options = {}) {
  clearWsTimers();

  if (typeof window !== 'undefined' && (window.GAME_STATE?.current === 'PLAYING' || window.gameState === 'PLAYING') && !options.force) {
    wsState.status = 'in_game';
    wsState.inProgress = true;
    return;
  }

  const isJiP = !!(options.isJoinInProgress || (wsState.inProgress && !wsState.isHost));
  const jipSnapshot = wsState.pendingJiPSnapshot || null;

  wsState.status = 'in_game';
  wsState.inProgress = true;
  wsState.lastBotsStateReceivedAt = 0; wsState.matchEnteredAt = (typeof performance !== 'undefined' ? performance.now() : Date.now());

  // 1. Zamknięcie modali
  const modal = document.getElementById('mp-modal');
  if (modal && !modal.classList.contains('mp-modal-hidden')) {
    modal.classList.add('mp-modal-hidden');
  }

  // 2. Przełączenie areny jeśli inna niż bieżąca (gość zawsze dostosowuje się do areny pokoju)
  const targetArena = (wsState.connected && !wsState.isHost && wsState.arenaId)
    ? wsState.arenaId
    : (options.arenaId || wsState.arenaId || activeArenaId || 'ARENA_2');
  wsState.arenaId = targetArena;
  if (typeof switchArena === 'function') {
    switchArena(targetArena, player, getActiveBots());
  }

  // 3. Uruchomienie rundy
  if (typeof window !== 'undefined' && typeof window.startRound === 'function') {
    window.startRound();
  }

  // 3b. Join-in-Progress: zachowanie punktacji/timera z init_sync i pominiecie 3s odliczania
  if (isJiP) {
    if (jipSnapshot && jipSnapshot.deathmatch) {
      if (typeof jipSnapshot.deathmatch.timeRemaining === 'number') {
        deathmatchState.timeRemaining = jipSnapshot.deathmatch.timeRemaining;
      }
      if (typeof jipSnapshot.deathmatch.elapsedTime === 'number') {
        deathmatchState.elapsedTime = jipSnapshot.deathmatch.elapsedTime;
      }
      if (deathmatchState.teamScores) {
        deathmatchState.teamScores[TEAMS.CYAN] = jipSnapshot.deathmatch.scoreCyan || 0;
        deathmatchState.teamScores[TEAMS.ORANGE] = jipSnapshot.deathmatch.scoreOrange || 0;
      }
    }
    if (jipSnapshot && jipSnapshot.ctfState && typeof window !== 'undefined' && typeof window.applyCtfStateSnapshot === 'function') {
      const allCtfCombatants = [player, ...getActiveBots(), ...getActiveRemotePlayers()].filter(Boolean);
      window.applyCtfStateSnapshot(jipSnapshot.ctfState, allCtfCombatants);
    }
    deathmatchState.matchPhase = DEATHMATCH_PHASES.ACTIVE;
    deathmatchState.countdownTimer = 0;

    const arenaObj = getActiveArena();
    if (player && jipSnapshot?.clientSpawn) {
      player.x = jipSnapshot.clientSpawn.x;
      player.y = jipSnapshot.clientSpawn.y;
      player.prevX = player.x;
      player.prevY = player.y;
      player.oldX = player.x;
      player.oldY = player.y;
      player.facing = jipSnapshot.clientSpawn.facing || 1;
      player.vx = 0;
      player.vy = 0;
      player.onGround = true;
      player.currentGroundY = player.y + (player.h || 70);
    } else if (player && arenaObj && Array.isArray(arenaObj.spawns) && arenaObj.spawns.length > 0) {
      const safeList = findDynamicSafeSpawns(arenaObj, player, GROUND_Y, arenaObj.spawns);
      const chosen = (Array.isArray(safeList) && safeList.length > 0)
        ? safeList[Math.floor(Math.random() * safeList.length)]
        : arenaObj.spawns[0];
      if (chosen) {
        player.x = chosen.x;
        player.y = chosen.y - 2;
        player.prevX = player.x;
        player.prevY = player.y;
        player.oldX = player.x;
        player.oldY = player.y;
        player.facing = chosen.facing || 1;
        player.vx = 0;
        player.vy = 0;
        player.onGround = true;
        player.currentGroundY = player.y + (player.h || 70);
      }
    }
    wsState.pendingJiPSnapshot = null;
  }

  // 4. Wejście do stanu gry PLAYING (ukrycie ekranów menu/odprawy)
  if (typeof window !== 'undefined' && typeof window.setGameState === 'function') {
    window.setGameState('PLAYING');
  }

  if (wsState.isHost && wsState.connected) {
    sendWsPacket({
      type: 'start_game',
      arenaId: targetArena
    });
    if (typeof window !== 'undefined' && typeof window.sendBotsState === 'function') {
      window.sendBotsState(getActiveBots(), { force: true });
    }
  }

  notifyWsUiSync('in_game');

  // 5. Powiadomienie audio i baner desantu
  triggerCombatFeedBanner('BITWA', isJiP ? 'DOLACZONO DO TRWAJACEJ BITWY' : 'ODLICZANIE TAKTYCZNE // PRZYGOTUJ SIE DO WALKI!');
}

if (typeof window !== 'undefined') {
  window.enterMultiplayerMatch = enterMultiplayerMatch;
}

/**
 * Glowny router komunikatow przychodzacych z dedykowanego serwera
 */
function handleServerMessage(rawData) {
  let msg;
  try {
    msg = JSON.parse(rawData);
  } catch (_) {
    return;
  }

  if (!msg || !msg.type) return;

  switch (msg.type) {
    case 'MATCHMAKE_WAITING': {
      wsState.status = 'searching';
      const briefingStatus = document.getElementById('briefing-matchmake-status');
      if (briefingStatus) {
        briefingStatus.style.color = '#38bdf8';
        briefingStatus.textContent = msg.message || 'Szukanie otwartego meczu...';
      }
      notifyWsUiSync('searching');
      break;
    }

    case 'ROOM_ERROR': {
      const errMsg = msg.message || 'Nie udalo sie dolaczyc do pokoju.';
      const errCb = activeWsCallbacks.onRoomError;
      clearWsTimers();
      stopWsPingLoop(true);
      wsState.roomError = errMsg;
      wsState.connected = false;
      wsState.socketId = null;
      wsState.status = 'disconnected';
      wsState.roomId = null;
      wsState.roomCode = null;
      wsState.isHost = false;
      wsState.hostId = null;
      wsState.playersCount = 1;
      wsState.roomPlayers = [];
      wsState.inProgress = false;
      wsState.isQuickMatch = false;
      if (wsState.socket) {
        const s = wsState.socket;
        wsState.socket = null;
        try { s.close(); } catch (_) {}
      }
      resetMatchmakingUiButtons();
      if (typeof errCb === 'function') {
        try { errCb(errMsg, msg); } catch (_) {}
      }
      notifyWsUiSync('error');
      break;
    }

    case 'ROOM_UPDATED': {
      if (msg.roomId) wsState.roomId = msg.roomId;
      if (msg.code || msg.roomId) wsState.roomCode = msg.code || msg.roomId;
      if (msg.visibility) wsState.visibility = msg.visibility;
      if (msg.gameMode) wsState.gameMode = msg.gameMode;
      if (msg.mode) wsState.mode = msg.mode === 'FFA' ? 'FFA' : ((msg.mode === 'CTF' || wsState.gameMode === 'ctf') ? 'CTF' : 'TEAMS');
      if (typeof msg.inProgress === 'boolean') wsState.inProgress = msg.inProgress;
      if (typeof msg.botFillEnabled === 'boolean') wsState.botFillEnabled = msg.botFillEnabled;
      if (msg.targetBotCount !== undefined) wsState.targetBotCount = msg.targetBotCount;
      if (wsState.visibility !== 'private') {
        wsState.botDifficulty = DEFAULT_OPEN_MATCH_DIFFICULTY;
        enforceOpenMatchBotDifficulty();
      } else if (msg.botDifficulty) {
        wsState.botDifficulty = normalizeBotDifficulty(msg.botDifficulty);
        setBotDifficulty(wsState.botDifficulty, { isRemote: true, skipStorage: true });
      }
      if (typeof msg.playersCount === 'number') wsState.playersCount = msg.playersCount;
      if (typeof msg.maxPlayers === 'number') wsState.maxPlayers = msg.maxPlayers;
      if (msg.hostId) {
        wsState.hostId = msg.hostId;
        if (wsState.socketId) wsState.isHost = (msg.hostId === wsState.socketId);
      }
      if (Array.isArray(msg.players)) {
        wsState.roomPlayers = msg.players;
      }
      if (Array.isArray(msg.botTeams)) {
        wsState.botTeams = msg.botTeams;
      }
      if (msg.arenaId && msg.arenaId !== activeArenaId && !wsState.isHost) {
        wsState.arenaId = msg.arenaId;
        switchArena(msg.arenaId, player);
      }
      if (typeof activeWsCallbacks.onRoomUpdated === 'function') {
        try { activeWsCallbacks.onRoomUpdated(msg); } catch (_) {}
      }
      notifyWsUiSync('room_updated');
      break;
    }

    // 1. DOLACZONO DO MECZU (MATCH JOINED)
    case 'MATCH_JOINED': {
      clearWsTimers();
      clearAllRemotePlayers();
      clearNetworkQueue();

      wsState.status = 'matched';
      wsState.roomError = null;
      wsState.socketId = msg.yourId || null;
      wsState.roomId = msg.roomId;
      wsState.roomCode = msg.code || msg.roomId;
      wsState.visibility = msg.visibility || wsState.visibility || 'open';
      wsState.gameMode = normalizeActiveGameMode(msg.gameMode || msg.mode).toLowerCase();
      wsState.inProgress = !!msg.inProgress;
      wsState.botFillEnabled = typeof msg.botFillEnabled === 'boolean' ? msg.botFillEnabled : true;
      wsState.targetBotCount = (typeof msg.targetBotCount === 'number') ? msg.targetBotCount : null;
      if (wsState.visibility !== 'private') {
        wsState.botDifficulty = DEFAULT_OPEN_MATCH_DIFFICULTY;
        enforceOpenMatchBotDifficulty();
      } else {
        wsState.botDifficulty = normalizeBotDifficulty(msg.botDifficulty);
        setBotDifficulty(wsState.botDifficulty, { isRemote: true, skipStorage: true });
      }
      wsState.hostId = msg.hostId || null;
      wsState.slotIndex = msg.slotIndex;
      wsState.team = msg.team;
      wsState.mode = msg.mode === 'FFA' ? 'FFA' : ((msg.mode === 'CTF' || wsState.gameMode === 'ctf') ? 'CTF' : 'TEAMS');
      wsState.isHost = !!msg.isHost;
      wsState.playersCount = msg.playersCount || 1;
      wsState.maxPlayers = msg.maxPlayers || (wsState.gameMode === 'ctf' ? 10 : MAX_MATCH_PLAYERS);
      wsState.arenaId = msg.arenaId || activeArenaId || 'ARENA_2';
      wsState.roomPlayers = Array.isArray(msg.players) ? msg.players : [];

      const mappedDmMode = wsState.mode === 'FFA'
        ? DEATHMATCH_MODES.FFA
        : (wsState.mode === 'CTF' ? DEATHMATCH_MODES.CTF : DEATHMATCH_MODES.TDM);
      if (typeof setDeathmatchMode === 'function') {
        setDeathmatchMode(mappedDmMode);
      }
      if (typeof window !== 'undefined' && window.uiManager) {
        if (window.uiManager.settings) {
          window.uiManager.settings.deathmatchMode = mappedDmMode;
        }
        if (typeof window.uiManager.syncDeathmatchUI === 'function') {
          window.uiManager.syncDeathmatchUI();
        }
      }

      if (player) {
        player.team = msg.team;
        player.isIntro = false;
      }

      if (msg.arenaId && msg.arenaId !== activeArenaId) {
        switchArena(msg.arenaId, player);
      }
      if (typeof window !== 'undefined' && window.uiManager) {
        if (typeof window.uiManager.updateArenaSelectUI === 'function' && msg.arenaId) {
          window.uiManager.updateArenaSelectUI(msg.arenaId);
        }
        if (typeof window.uiManager.updateMpArenaUI === 'function' && msg.arenaId) {
          window.uiManager.updateMpArenaUI(msg.arenaId);
        }
      }

      if (Array.isArray(msg.players)) {
        for (const p of msg.players) {
          if (p.id && p.id !== wsState.socketId) {
            getOrCreateRemotePlayer(p.id, p.slotIndex, p.name, p.team, p.customVisuals, p.classId, p.rankId, p.rankXp, p.gender || p.customVisuals?.gender);
          }
        }
      }

      const fallbackBots = wsState.botFillEnabled ? Math.max(0, wsState.maxPlayers - wsState.playersCount) : 0;
      const matchBotCount = (typeof msg.botCount === 'number') ? msg.botCount : fallbackBots;
      wsState.botTeams = Array.isArray(msg.botTeams) ? msg.botTeams : null;
      setBotCount(matchBotCount, { isRemote: true, skipStorage: true, botTeams: wsState.botTeams });
      setBotEnabled(matchBotCount > 0, { isRemote: true, skipStorage: true });

      refreshDeathmatchParticipants(player, getActiveBots(), getActiveRemotePlayers());
      notifyWsUiSync('matched');

      const briefingMmBtn = document.getElementById('briefing-matchmake-btn');
      const briefingStatus = document.getElementById('briefing-matchmake-status');
      const launchBtn = document.getElementById('btn-arena-launch');
      const btnText = launchBtn ? launchBtn.querySelector('.btn-text') : null;
      const mmBtn = document.getElementById('mp-matchmake-btn');
      const mmStatus = document.getElementById('mp-matchmake-status');

      if (msg.inProgress) {
        // Mecz juz trwa (Join-in-Progress lub szybki start hosta z botami)
        if (typeof playUiClick === 'function') playUiClick();
        enterMultiplayerMatch({
          arenaId: wsState.arenaId,
          isJoinInProgress: !wsState.isHost
        });
      } else if (wsState.isQuickMatch) {
        triggerCombatFeedBanner('SYSTEM', `ZNALEZIONO MECZ // POKOJ: ${wsState.roomCode} [${wsState.playersCount}/${wsState.maxPlayers}]`);
        if (typeof playUiClick === 'function') playUiClick();
        if (briefingStatus) {
          briefingStatus.style.color = '#4ade80';
          briefingStatus.textContent = `Polaczono [${wsState.playersCount}/${wsState.maxPlayers}] — wejscie za chwile...`;
        }
        wsTimers.launch = setTimeout(() => {
          if (wsState.status === 'matched') {
            enterMultiplayerMatch({ arenaId: wsState.arenaId });
          }
        }, 900);
      } else {
        // Wlasny pokoj w Lobby Hub: czekamy na START MECZU od hosta
        triggerCombatFeedBanner('SYSTEM', `POKOJ ${wsState.roomCode} [${wsState.playersCount}/${wsState.maxPlayers}]`);
        if (briefingStatus) {
          briefingStatus.style.color = '#38bdf8';
          briefingStatus.textContent = `Pokoj ${wsState.roomCode} [${wsState.playersCount}/${wsState.maxPlayers}]`;
        }
        if (briefingMmBtn) briefingMmBtn.textContent = 'W POKOJU';
        if (btnText) btnText.textContent = 'W POKOJU';
        if (mmBtn) {
          mmBtn.textContent = `POKOJ: ${wsState.roomCode} [${wsState.playersCount}/${wsState.maxPlayers}]`;
          mmBtn.classList.remove('mp-btn-searching');
        }
        if (mmStatus) {
          mmStatus.style.display = 'block';
          mmStatus.textContent = `Kod pokoju: ${wsState.roomCode} [${wsState.playersCount}/${wsState.maxPlayers}]`;
        }
      }
      break;
    }

    // 2. NOWY GRACZ DOLACZYL DO POKOJU (PLAYER JOINED)
    case 'PLAYER_JOINED': {
      if (!msg.player) return;
      if (wsState.socketId && msg.player.id === wsState.socketId) return;
      getOrCreateRemotePlayer(msg.player.id, msg.player.slotIndex, msg.player.name, msg.player.team, msg.player.customVisuals, msg.player.classId, msg.player.rankId, msg.player.rankXp, msg.player.gender || msg.player.customVisuals?.gender);
      wsState.playersCount = msg.playersCount || (wsState.playersCount + 1);
      if (Array.isArray(wsState.roomPlayers)) {
        const idx = wsState.roomPlayers.findIndex(p => p && p.id === msg.player.id);
        if (idx >= 0) wsState.roomPlayers[idx] = msg.player;
        else wsState.roomPlayers.push(msg.player);
      }
      wsState.botTeams = Array.isArray(msg.botTeams) ? msg.botTeams : wsState.botTeams;

      if (wsState.isHost) {
        applyHostBotFillOnPlayerJoined({
          botsArray: bots,
          getActiveBots,
          setBotCount,
          setBotEnabled,
          balanceBotClasses,
          botFillEnabled: wsState.botFillEnabled,
          targetBotCount: wsState.targetBotCount,
          serverBotCount: (typeof msg.botCount === 'number') ? msg.botCount : undefined,
          serverBotTeams: wsState.botTeams,
          maxPlayers: wsState.maxPlayers,
          humanCount: wsState.playersCount,
          mode: wsState.mode,
          targetTeam: msg.player.team,
          localPlayer: player,
          remotePlayersList: getActiveRemotePlayers(),
          humanCombatants: [player, ...getActiveRemotePlayers()]
        });
      } else if (typeof msg.botCount === 'number') {
        setBotCount(msg.botCount, { isRemote: true, skipStorage: true, botTeams: wsState.botTeams });
        setBotEnabled(msg.botCount > 0, { isRemote: true, skipStorage: true });
      }

      refreshDeathmatchParticipants(player, getActiveBots(), getActiveRemotePlayers());
      triggerCombatFeedBanner('SYSTEM', `${msg.player.name} DOLACZYL DO BITWY [${wsState.playersCount}/${wsState.maxPlayers}]`);
      if (typeof playUiClick === 'function') playUiClick();
      notifyWsUiSync('player_joined');

      const isCurrentlyPlaying = (typeof window !== 'undefined' && (window.GAME_STATE?.current === 'PLAYING' || window.gameState === 'PLAYING'));
      const roomArena = wsState.arenaId || activeArenaId || 'ARENA_2';

      if (!isCurrentlyPlaying) {
        if (wsState.isQuickMatch) {
          if (wsTimers.launch) {
            clearTimeout(wsTimers.launch);
            wsTimers.launch = null;
          }
          if (wsState.isHost) {
            sendWsPacket({
              type: 'start_game',
              arenaId: roomArena
            });
          }
          wsTimers.launch = setTimeout(() => {
            if (wsState.status === 'matched') {
              enterMultiplayerMatch({ arenaId: roomArena });
            }
          }, 900);
        }
      } else if (wsState.isHost) {
        // Join-in-Progress: host wysyla natychmiast docelowy init_sync oraz stan botow
        sendWsPacket(buildTargetedInitSyncPayload(msg.player.id));
        sendWsPacket({
          type: 'start_game',
          arenaId: roomArena
        });
        if (typeof window !== 'undefined' && typeof window.sendBotsState === 'function') {
          window.sendBotsState(getActiveBots(), { force: true });
        }
      }
      break;
    }

    // 2b. SYNCHRONIZOWANY START MECZU
    case 'start_game': {
      wsState.inProgress = true;
      if (msg.arenaId) {
        wsState.arenaId = msg.arenaId;
      }
      if (wsState.visibility !== 'private') {
        wsState.botDifficulty = DEFAULT_OPEN_MATCH_DIFFICULTY;
        enforceOpenMatchBotDifficulty();
      } else if (msg.botDifficulty) {
        wsState.botDifficulty = normalizeBotDifficulty(msg.botDifficulty);
        setBotDifficulty(wsState.botDifficulty, { isRemote: true, skipStorage: true });
      }
      const isAlreadyPlaying = (typeof window !== 'undefined' && (window.GAME_STATE?.current === 'PLAYING' || window.gameState === 'PLAYING'));
      if (isAlreadyPlaying && wsState.status === 'in_game') {
        break;
      }
      enterMultiplayerMatch({ arenaId: msg.arenaId || wsState.arenaId || activeArenaId });
      break;
    }

    // 2c. POWROT HOSTU DO LOBBY
    case 'return_to_lobby': {
      wsState.inProgress = false;
      if (wsState.status === 'in_game') wsState.status = 'matched';
      enqueueNetworkPacket(msg, msg.senderId || null);
      notifyWsUiSync('return_to_lobby');
      break;
    }

    // 3. GRACZ OPUSCIL POKOJ (PLAYER LEFT)
    case 'PLAYER_LEFT': {
      let leftPlayerHint = null;
      if (msg.senderId) {
        const rp = getActiveRemotePlayers().find(r => r && r.id === msg.senderId)
          || (Array.isArray(wsState.roomPlayers) ? wsState.roomPlayers.find(p => p && p.id === msg.senderId) : null);
        leftPlayerHint = rp?.team || null;
        removeRemotePlayer(msg.senderId);
        if (Array.isArray(wsState.roomPlayers)) {
          wsState.roomPlayers = wsState.roomPlayers.filter(p => p && p.id !== msg.senderId);
        }
      }
      wsState.playersCount = msg.playersCount || Math.max(1, wsState.playersCount - 1);
      if (msg.newHostId) {
        wsState.hostId = msg.newHostId;
        if (wsState.socketId && msg.newHostId === wsState.socketId) {
          wsState.isHost = true;
          triggerCombatFeedBanner('SYSTEM', 'ZOSTALES HOSTEM POKOJU');
        }
      }
      if (Array.isArray(msg.botTeams)) {
        wsState.botTeams = msg.botTeams;
      }
      if (wsState.isHost) {
        applyHostBotFillOnPlayerLeft({
          botsArray: bots,
          getActiveBots,
          setBotCount,
          setBotEnabled,
          balanceBotClasses,
          botFillEnabled: wsState.botFillEnabled,
          targetBotCount: wsState.targetBotCount,
          serverBotCount: (typeof msg.botCount === 'number') ? msg.botCount : undefined,
          serverBotTeams: wsState.botTeams,
          maxPlayers: wsState.maxPlayers,
          humanCount: wsState.playersCount,
          mode: wsState.mode,
          leftTeamHint: leftPlayerHint,
          groundY: GROUND_Y,
          arena: getActiveArena(),
          localPlayer: player,
          remotePlayersList: getActiveRemotePlayers(),
          humanCombatants: [player, ...getActiveRemotePlayers()]
        });
        if (typeof window !== 'undefined' && typeof window.sendBotsState === 'function') {
          window.sendBotsState(getActiveBots(), { force: true });
        }
      } else if (typeof msg.botCount === 'number') {
        setBotCount(msg.botCount, { isRemote: true, skipStorage: true, botTeams: wsState.botTeams });
        setBotEnabled(msg.botCount > 0, { isRemote: true, skipStorage: true });
      }
      refreshDeathmatchParticipants(player, getActiveBots(), getActiveRemotePlayers());
      if (wsState.isHost && typeof window !== 'undefined' && typeof window.sendDeathmatchSync === 'function' && typeof window.deathmatchState !== 'undefined') {
        window.sendDeathmatchSync(window.deathmatchState);
      }
      notifyWsUiSync('player_left');
      triggerCombatFeedBanner('SYSTEM', `GRACZ OPUSCIL GRE [${wsState.playersCount}/${wsState.maxPlayers}]`);
      break;
    }

    // 4. STRZAL Z BRONI (alias shoot_event -> shoot przekierowany do kolejki sieciowej)
    case 'shoot_event': {
      enqueueNetworkPacket({ ...msg, type: 'shoot' }, msg.senderId || null);
      break;
    }

    // 5. PONG (POMIAR RTT DO SERWERA WS)
    case 'PONG':
    case 'pong': {
      handleServerPongMessage(msg);
      break;
    }

    // 9. WIADOMOSC CZATU
    case 'chat_message': {
      const isMine = (msg.senderId && wsState.socketId && msg.senderId === wsState.socketId) || (msg.senderSlot === wsState.slotIndex);
      const chatColor = msg.color || (isMine ? '#00e5ff' : '#f97316');
      addChatMessageToUI(msg.sender || 'GRACZ', msg.text || '', chatColor);
      break;
    }

    // 10. POZOSTALE PAKIETY ROZGRYWKI (BOTY, PILKA, KLOCKI ARENY 5, OBRAZENIA, ZGONY)
    default: {
      enqueueNetworkPacket(msg, msg.senderId || null);
      break;
    }
  }
}
