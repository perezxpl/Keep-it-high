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
import { getActiveBots, setBotCount, setBotEnabled } from './bot.js';
import { player } from './player.js';
import { getLocalPlayerCustomVisuals } from './player/hair.js';
import { switchArena, activeArenaId } from './obstacles.js';
import { refreshDeathmatchParticipants, setDeathmatchMode, DEATHMATCH_MODES } from './deathmatch/index.js';
import { triggerCombatFeedBanner } from './ui/combatFeed.js';
import { addChatMessageToUI, updatePingUI } from './networkUI.js';
import { playUiClick } from './audio/index.js';
import { isZombieModeActive, setZombieModeActive } from './zombie/index.js';
import { enqueueNetworkPacket, clearNetworkQueue } from './networkQueue.js';

export const wsState = {
  socket: null,
  socketId: null,
  connected: false,
  status: 'disconnected', // 'disconnected', 'connecting', 'searching', 'matched', 'in_game'
  roomId: null,
  slotIndex: 0,
  team: 'CYAN',
  mode: 'TEAMS',
  isHost: false,
  playersCount: 1,
  maxPlayers: MAX_MATCH_PLAYERS,
  ping: 0,
  lastPingSent: 0,
  serverUrl: null,
  arenaId: null,
  botTeams: null
};

if (typeof window !== 'undefined') {
  window.wsState = wsState;
}

export const DEFAULT_PRODUCTION_SERVER_URL = 'wss://modern-military.onrender.com';

let wsWakeupTimeout = null;
let wsConnectionTimeout = null;
let wsLaunchTimeout = null;
let wsRetryTimeout = null;
let wsAbortController = null;

function clearWsTimers() {
  if (wsWakeupTimeout) {
    clearTimeout(wsWakeupTimeout);
    wsWakeupTimeout = null;
  }
  if (wsConnectionTimeout) {
    clearTimeout(wsConnectionTimeout);
    wsConnectionTimeout = null;
  }
  if (wsLaunchTimeout) {
    clearTimeout(wsLaunchTimeout);
    wsLaunchTimeout = null;
  }
  if (wsRetryTimeout) {
    clearTimeout(wsRetryTimeout);
    wsRetryTimeout = null;
  }
  if (wsAbortController) {
    try { wsAbortController.abort(); } catch (_) {}
    wsAbortController = null;
  }
}

function resetMatchmakingUiButtons() {
  const mmBtn = document.getElementById('mp-matchmake-btn');
  if (mmBtn) {
    mmBtn.textContent = 'SZUKAJ MECZU (MATCHMAKING)';
    mmBtn.classList.remove('mp-btn-searching');
  }
  const mmStatus = document.getElementById('mp-matchmake-status');
  if (mmStatus) {
    mmStatus.style.display = 'none';
  }
  const briefingMmBtn = document.getElementById('briefing-matchmake-btn');
  if (briefingMmBtn) {
    briefingMmBtn.textContent = '▶ SZUKAJ MECZU ONLINE';
  }
  const briefingStatus = document.getElementById('briefing-matchmake-status');
  if (briefingStatus) {
    briefingStatus.style.color = '#38bdf8';
    briefingStatus.textContent = 'Gotowy do połączenia z serwerem modern-military.onrender.com';
  }
  const launchBtn = document.getElementById('btn-arena-launch');
  const btnText = launchBtn ? launchBtn.querySelector('.btn-text') : null;
  if (btnText) {
    btnText.textContent = '▶ SZUKAJ MECZU ONLINE';
  }
}

function updateBriefingServerIndicator(status) {
  const dot = document.getElementById('briefing-mp-status-dot');
  const txt = document.getElementById('briefing-mp-status-text');
  if (!dot && !txt) return;

  if (status === 'connecting') {
    if (dot) {
      dot.className = 'mp-status-dot';
      dot.style.background = '#eab308';
      dot.style.boxShadow = '0 0 6px #eab308';
    }
    if (txt) txt.textContent = 'SERWER: NAWIĄZYWANIE POŁĄCZENIA...';
  } else if (status === 'online') {
    if (dot) {
      dot.className = 'mp-status-dot dot-green';
      dot.style.background = '#22c55e';
      dot.style.boxShadow = '0 0 6px #22c55e';
    }
    if (txt) txt.textContent = 'SERWER DEDYKOWANY: ONLINE (FRANKFURT)';
  } else if (status === 'error') {
    if (dot) {
      dot.className = 'mp-status-dot';
      dot.style.background = '#ef4444';
      dot.style.boxShadow = '0 0 6px #ef4444';
    }
    if (txt) txt.textContent = 'SERWER: BŁĄD / UŚPIONY (RENDER)';
  } else {
    if (dot) {
      dot.className = 'mp-status-dot dot-green';
      dot.style.background = '#22c55e';
      dot.style.boxShadow = '0 0 6px #22c55e';
    }
    if (txt) txt.textContent = 'SERWER DEDYKOWANY: GOTOWY (FRANKFURT)';
  }
}

/**
 * Zwraca domyslny adres serwera dedykowanego z fallbackiem na zmienna globalna lub serwer produkcyjny
 */
export function getDefaultServerUrl() {
  if (typeof window !== 'undefined' && window.KIH_SERVER_URL) {
    return window.KIH_SERVER_URL;
  }
  if (typeof window !== 'undefined' && window.location && (window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1') && window.USE_LOCAL_WS) {
    return 'ws://localhost:3000';
  }
  return DEFAULT_PRODUCTION_SERVER_URL;
}

/**
 * Obsługuje błąd lub zerwanie połączenia z serwerem i aktualizuje interfejs
 */
export function handleWsConnectionFailure(errorMessage) {
  clearWsTimers();

  wsState.connected = false;
  wsState.socketId = null;
  wsState.status = 'disconnected';
  wsState.roomId = null;
  wsState.playersCount = 1;
  wsState.botTeams = null;

  if (wsState.socket) {
    try { wsState.socket.close(); } catch (_) {}
    wsState.socket = null;
  }

  updateBriefingServerIndicator('error');

  const briefingStatus = document.getElementById('briefing-matchmake-status');
  if (briefingStatus) {
    briefingStatus.style.color = '#f87171';
    briefingStatus.innerHTML = `<span style="font-weight: 800; color: #f87171;">BŁĄD POŁĄCZENIA:</span> ${errorMessage || 'Serwer w chmurze jest uśpiony lub niedostępny.'}<br><span style="color: #94a3b8; font-size: 10px;">Wskazówka: Możesz zagrać natychmiast ze znajomym przez Kod Pokoju P2P (poniżej) lub spróbować ponownie.</span>`;
  }

  const briefingMmBtn = document.getElementById('briefing-matchmake-btn');
  if (briefingMmBtn) {
    briefingMmBtn.textContent = '▶ SPRÓBUJ PONOWNIE';
  }

  const launchBtn = document.getElementById('btn-arena-launch');
  const btnText = launchBtn ? launchBtn.querySelector('.btn-text') : null;
  if (btnText) {
    btnText.textContent = '▶ SPRÓBUJ PONOWNIE';
  }

  const mmBtn = document.getElementById('mp-matchmake-btn');
  if (mmBtn) {
    mmBtn.textContent = 'SPRÓBUJ PONOWNIE';
    mmBtn.classList.remove('mp-btn-searching');
  }

  const mmStatus = document.getElementById('mp-matchmake-status');
  if (mmStatus) {
    mmStatus.style.display = 'block';
    mmStatus.style.color = '#f87171';
    mmStatus.textContent = errorMessage || 'Błąd połączenia z serwerem.';
  }

  // Automatyczne rozwinięcie sekcji P2P, aby gracze mieli natychmiastową alternatywę
  const p2pDetails = document.getElementById('briefing-p2p-details');
  if (p2pDetails) {
    p2pDetails.open = true;
  }
}

/**
 * Rozpoczyna automatyczny matchmaking na serwerze dedykowanym (max 6 graczy na mecz)
 * @param {string} playerName - Nazwa lokalnego gracza
 * @param {Object} [options] - Dodatkowe opcje (preferowana arena, tryb)
 */
export function startDedicatedMatchmaking(playerName, options = {}) {
  clearWsTimers();

  const url = options.serverUrl || getDefaultServerUrl();
  wsState.serverUrl = url;
  wsState.status = 'connecting';
  wsState.arenaId = options.arenaId || activeArenaId || 'ARENA_2';
  wsState.mode = options.mode === 'FFA' ? 'FFA' : 'TEAMS';

  if (wsState.socket) {
    const prevSocket = wsState.socket;
    wsState.socket = null;
    try { prevSocket.close(); } catch (_) {}
  }

  updateBriefingServerIndicator('connecting');

  // Aktualizacja statusu UI na start
  const briefingStatus = document.getElementById('briefing-matchmake-status');
  if (briefingStatus) {
    briefingStatus.style.color = '#38bdf8';
    briefingStatus.textContent = 'Łączenie z serwerem i szukanie graczy [1/6]...';
  }
  const briefingMmBtn = document.getElementById('briefing-matchmake-btn');
  if (briefingMmBtn) {
    briefingMmBtn.textContent = 'ANULUJ SZUKANIE MECZU...';
  }
  const launchBtn = document.getElementById('btn-arena-launch');
  const btnText = launchBtn ? launchBtn.querySelector('.btn-text') : null;
  if (btnText) {
    btnText.textContent = 'SZUKANIE MECZU ONLINE...';
  }

  // 1. HTTP Wake-up ping (Render free tier usypia kontenery - zapytanie HTTP budzi maszynę)
  const httpUrl = url.replace(/^wss:/i, 'https:').replace(/^ws:/i, 'http:');
  try {
    wsAbortController = new AbortController();
    fetch(httpUrl, { method: 'GET', mode: 'cors', cache: 'no-store', signal: wsAbortController.signal })
      .then(res => {
        if (res.ok && wsState.status === 'connecting') {
          const bStatus = document.getElementById('briefing-matchmake-status');
          if (bStatus && wsState.status === 'connecting') {
            bStatus.style.color = '#4ade80';
            bStatus.textContent = 'Serwer w chmurze aktywny! Nawiązywanie połączenia WebSocket...';
          }
        }
      })
      .catch(() => {});
  } catch (_) {}

  // 2. Ostrzeżenie o wybudzaniu z uśpienia po 3.5s
  wsWakeupTimeout = setTimeout(() => {
    if (wsState.status === 'connecting') {
      const bStatus = document.getElementById('briefing-matchmake-status');
      if (bStatus) {
        bStatus.style.color = '#fbbf24';
        bStatus.textContent = 'Wybudzanie serwera w chmurze (Render free tier, ok. 25-45s)... Proszę czekać...';
      }
    }
  }, 3500);

  // 3. Timeout połączenia po 55 sekundach (bezpieczny zapas na zimny start Render)
  const connectDeadline = Date.now() + 55000;
  wsConnectionTimeout = setTimeout(() => {
    if (wsState.status === 'connecting') {
      handleWsConnectionFailure('Przekroczono czas oczekiwania na serwer w chmurze (55s). Serwer może być przeciążony.');
    }
  }, 55000);

  let requestedRoomId = options.roomId || null;
  if (!requestedRoomId && typeof window !== 'undefined' && window.location) {
    try {
      requestedRoomId = new URLSearchParams(window.location.search).get('serverRoom') || null;
    } catch (_) {}
  }

  // 4. Inicjalizacja właściwego gniazda WebSocket z automatycznym ponawianiem przy wybudzaniu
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

        updateBriefingServerIndicator('online');

        const bStatus = document.getElementById('briefing-matchmake-status');
        if (bStatus) {
          bStatus.style.color = '#38bdf8';
          bStatus.textContent = 'Połączono z serwerem! Wyszukiwanie otwartego pokoju...';
        }

        // Wysłanie zapytania o wolny mecz (max 6 osób)
        const currentVisuals = { ...(getLocalPlayerCustomVisuals() || {}), ...(player.customVisuals || {}) };
        ws.send(JSON.stringify({
          type: 'MATCHMAKE',
          name: playerName || player.name || 'Operator',
          preferredArena: options.arenaId || activeArenaId || 'ARENA_2',
          mode: wsState.mode,
          ...(requestedRoomId ? { roomId: requestedRoomId } : {}),
          classId: player.currentClass?.id || player.classId || 'STRIKER',
          customVisuals: currentVisuals,
          zombieMode: isZombieModeActive()
        }));

        startWsPingLoop();
      };

      ws.onmessage = (event) => {
        if (wsState.socket !== ws) return;
        handleServerMessage(event.data);
      };

      ws.onclose = () => {
        if (wsState.socket !== ws) return;
        if (wsState.status === 'connecting') {
          if (!options.noRetry && Date.now() < connectDeadline - 3000) {
            const bStatus = document.getElementById('briefing-matchmake-status');
            if (bStatus) {
              bStatus.style.color = '#fbbf24';
              bStatus.textContent = 'Serwer się uruchamia... Ponawianie połączenia WebSocket...';
            }
            wsRetryTimeout = setTimeout(() => {
              if (wsState.status === 'connecting' && wsState.socket === ws) {
                openSocket();
              }
            }, 2500);
            return;
          }
          handleWsConnectionFailure('Połączenie z serwerem zostało zamknięte przed nawiązaniem sesji.');
        } else if (wsState.status === 'searching') {
          handleWsConnectionFailure('Połączenie z serwerem zostało zamknięte przed znalezieniem graczy.');
        } else {
          const wasInRoom = (wsState.status === 'matched' || wsState.status === 'in_game');
          clearWsTimers();
          wsState.connected = false;
          wsState.socketId = null;
          wsState.status = 'disconnected';
          wsState.roomId = null;
          wsState.botTeams = null;
          if (wsState.socket === ws) wsState.socket = null;
          clearAllRemotePlayers();
          clearNetworkQueue();
          updateBriefingServerIndicator('idle');
          resetMatchmakingUiButtons();
          if (wasInRoom) {
            triggerCombatFeedBanner('SYSTEM', 'UTRACONO POŁĄCZENIE Z SERWEREM');
          }
        }
      };

      ws.onerror = (err) => {
        if (wsState.socket !== ws) return;
        console.warn('[WS CLIENT] Błąd połączenia z serwerem dedykowanym:', err);
        if (wsState.status === 'searching') {
          handleWsConnectionFailure('Nie udało się połączyć z serwerem w chmurze (serwer uśpiony lub offline).');
        }
      };
    } catch (e) {
      console.warn('[WS CLIENT] Nie udało się zainicjalizować WebSocket:', e);
      handleWsConnectionFailure('Błąd inicjalizacji klienta WebSocket.');
    }
  };

  openSocket();
}

/**
 * Anuluje biezace poszukiwanie meczu i rozlacza sie z serwerem
 */
export function cancelDedicatedMatchmaking() {
  clearWsTimers();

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
  wsState.playersCount = 1;
  wsState.botTeams = null;
  clearAllRemotePlayers();
  clearNetworkQueue();

  updateBriefingServerIndicator('idle');
  resetMatchmakingUiButtons();
}

/**
 * Wprowadza gracza do bitwy multiplayer (przełączenie areny, start rundy z 3s odliczaniem, ukrycie modali)
 * @param {Object} [options]
 */
export function enterMultiplayerMatch(options = {}) {
  clearWsTimers();

  if (typeof window !== 'undefined' && (window.GAME_STATE?.current === 'PLAYING' || window.gameState === 'PLAYING') && !options.force) {
    wsState.status = 'in_game';
    return;
  }

  wsState.status = 'in_game';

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
    switchArena(targetArena, player);
  }

  // 3. Uruchomienie rundy i 3-sekundowego odliczania taktycznego (3.. 2.. 1.. GO!)
  if (typeof window !== 'undefined' && typeof window.startRound === 'function') {
    window.startRound();
  }

  // 4. Wejście do stanu gry PLAYING (ukrycie ekranów menu/odprawy)
  if (typeof window !== 'undefined' && typeof window.setGameState === 'function') {
    window.setGameState('PLAYING');
  }

  if (wsState.isHost && wsState.connected) {
    sendWsPacket({
      type: 'start_game',
      arenaId: targetArena,
      zombieMode: isZombieModeActive()
    });
  }

  // 5. Powiadomienie audio i baner desantu
  triggerCombatFeedBanner('BITWA', 'ODLICZANIE TAKTYCZNE // PRZYGOTUJ SIĘ DO WALKI!');
}

if (typeof window !== 'undefined') {
  window.enterMultiplayerMatch = enterMultiplayerMatch;
}

/**
 * Wysyla pakiet do serwera dedykowanego
 * @param {Object} packet
 */
const WS_DROPPABLE_BUFFER_THRESHOLD = 2048;

export function sendWsPacket(packet, options = {}) {
  if (wsState.socket && wsState.socket.readyState === WebSocket.OPEN) {
    if (options.droppable && wsState.socket.bufferedAmount > WS_DROPPABLE_BUFFER_THRESHOLD) {
      return false;
    }
    try {
      wsState.socket.send(JSON.stringify(packet));
      return true;
    } catch (_) {}
  }
  return false;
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
    // 1. DOLACZONO DO MECZU (MATCH JOINED)
    case 'MATCH_JOINED': {
      clearWsTimers();
      clearAllRemotePlayers();
      clearNetworkQueue();

      wsState.status = 'matched';
      wsState.socketId = msg.yourId || null;
      wsState.roomId = msg.roomId;
      wsState.slotIndex = msg.slotIndex;
      wsState.team = msg.team;
      wsState.mode = msg.mode === 'FFA' ? 'FFA' : 'TEAMS';
      wsState.isHost = !!msg.isHost;
      wsState.playersCount = msg.playersCount || 1;
      wsState.maxPlayers = msg.maxPlayers || MAX_MATCH_PLAYERS;
      wsState.arenaId = msg.arenaId || activeArenaId || 'ARENA_2';

      // Synchronizacja trybu pokoju (TDM / FFA) z serwerem
      if (typeof setDeathmatchMode === 'function') {
        setDeathmatchMode(wsState.mode === 'FFA' ? DEATHMATCH_MODES.FFA : DEATHMATCH_MODES.TDM);
      }
      if (typeof window !== 'undefined' && window.uiManager) {
        if (window.uiManager.settings) {
          window.uiManager.settings.deathmatchMode = wsState.mode === 'FFA' ? 'FFA' : 'TDM';
        }
        if (typeof window.uiManager.syncDeathmatchUI === 'function') {
          window.uiManager.syncDeathmatchUI();
        }
      }

      // Przypisanie wlasnej druzyny i wyzerowanie ewentualnego stanu intro
      if (player) {
        player.team = msg.team;
        player.isIntro = false;
      }

      // Przypisanie areny wyznaczonej przez serwer i synchronizacja karuzeli UI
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

      // Synchronizacja trybu zombie z serwerem/hostem
      if (typeof msg.zombieMode === 'boolean' && !wsState.isHost) {
        setZombieModeActive(msg.zombieMode);
      }

      // Rejestracja istniejacych graczy w pokoju
      if (Array.isArray(msg.players)) {
        for (const p of msg.players) {
          if (p.id && p.id !== wsState.socketId) {
            getOrCreateRemotePlayer(p.id, p.slotIndex, p.name, p.team, p.customVisuals, p.classId);
          }
        }
      }

      // Synchronizacja liczby oraz druzyn botow wyznaczonych przez serwer (backfill do 6 miejsc)
      const matchBotCount = (typeof msg.botCount === 'number') ? msg.botCount : Math.max(0, wsState.maxPlayers - wsState.playersCount);
      wsState.botTeams = Array.isArray(msg.botTeams) ? msg.botTeams : null;
      setBotCount(matchBotCount, { isRemote: true, skipStorage: true, botTeams: wsState.botTeams });
      setBotEnabled(matchBotCount > 0, { isRemote: true, skipStorage: true });

      refreshDeathmatchParticipants(player, getActiveBots(), getActiveRemotePlayers());

      const briefingMmBtn = document.getElementById('briefing-matchmake-btn');
      const briefingStatus = document.getElementById('briefing-matchmake-status');
      const launchBtn = document.getElementById('btn-arena-launch');
      const btnText = launchBtn ? launchBtn.querySelector('.btn-text') : null;
      const mmBtn = document.getElementById('mp-matchmake-btn');
      const mmStatus = document.getElementById('mp-matchmake-status');

      if (wsState.playersCount >= 2) {
        // Znaleziono przeciwnika! Odliczanie i desant na arenę
        triggerCombatFeedBanner('SYSTEM', `ZNALEZIONO MECZ // POKÓJ: ${msg.roomId} [${wsState.playersCount}/${wsState.maxPlayers}]`);
        if (typeof playUiClick === 'function') playUiClick();

        if (briefingStatus) {
          briefingStatus.style.color = '#4ade80';
          briefingStatus.innerHTML = `<span style="font-weight: 800; color: #4ade80;">ZNALEZIONO GRACZY!</span> [${wsState.playersCount}/${wsState.maxPlayers}] + ${matchBotCount} BOTÓW<br><span style="color: #38bdf8;">Desant na arenę za 1.2s...</span>`;
        }
        if (briefingMmBtn) {
          briefingMmBtn.textContent = 'DESANT ZA CHWILĘ...';
        }
        if (btnText) {
          btnText.textContent = 'DESANT ZA CHWILĘ...';
        }
        if (mmBtn) {
          mmBtn.textContent = `START ZA 1.2s [${wsState.playersCount}/${wsState.maxPlayers}]`;
          mmBtn.classList.remove('mp-btn-searching');
        }
        if (mmStatus) {
          mmStatus.style.display = 'block';
          mmStatus.textContent = `Gracze gotowi (${wsState.playersCount}/${wsState.maxPlayers})! Rozpoczynanie bitwy...`;
        }

        wsLaunchTimeout = setTimeout(() => {
          if (wsState.status === 'matched') {
            enterMultiplayerMatch({ arenaId: wsState.arenaId });
          }
        }, 1200);

      } else {
        // Pierwszy gracz w otwartym pokoju online (1/6) - boty uzupelniaja braki, inni gracze dolaczaja w locie
        triggerCombatFeedBanner('SYSTEM', `OTWARTY POKÓJ ONLINE // ${msg.roomId} [1/${wsState.maxPlayers}] • ${matchBotCount} BOTÓW AI`);

        if (briefingStatus) {
          briefingStatus.style.color = '#38bdf8';
          briefingStatus.innerHTML = `<span style="font-weight: 800; color: #38bdf8;">OTWARTY POKÓJ: ${msg.roomId} [1/${wsState.maxPlayers}]</span><br><span style="color: #fbbf24;">Boty (${matchBotCount}) uzupełniają skład — inni gracze dołączą w trakcie gry.</span>`;
        }
        if (briefingMmBtn) {
          briefingMmBtn.textContent = '▶ WEJDŹ DO BITWY (OTWARTY POKÓJ)';
        }
        if (btnText) {
          btnText.textContent = '▶ WEJDŹ DO BITWY (1/6 + BOTY)';
        }
        if (mmBtn) {
          mmBtn.textContent = '▶ WEJDŹ DO BITWY (OTWARTY POKÓJ)';
          mmBtn.classList.remove('mp-btn-searching');
        }
        if (mmStatus) {
          mmStatus.style.display = 'block';
          mmStatus.textContent = `Otwarty pokój: ${msg.roomId} [1/${wsState.maxPlayers}] + ${matchBotCount} botów AI.`;
        }

        wsLaunchTimeout = setTimeout(() => {
          if (wsState.status === 'matched') {
            enterMultiplayerMatch({ arenaId: wsState.arenaId });
          }
        }, 2000);
      }
      break;
    }

    // 2. NOWY GRACZ DOLACZYL DO POKOJU (PLAYER JOINED)
    case 'PLAYER_JOINED': {
      if (!msg.player) return;
      if (wsState.socketId && msg.player.id === wsState.socketId) return;
      getOrCreateRemotePlayer(msg.player.id, msg.player.slotIndex, msg.player.name, msg.player.team, msg.player.customVisuals, msg.player.classId);
      wsState.playersCount = msg.playersCount || (wsState.playersCount + 1);
      if (typeof msg.botCount === 'number') {
        wsState.botTeams = Array.isArray(msg.botTeams) ? msg.botTeams : null;
        setBotCount(msg.botCount, { isRemote: true, skipStorage: true, botTeams: wsState.botTeams });
        setBotEnabled(msg.botCount > 0, { isRemote: true, skipStorage: true });
      }

      refreshDeathmatchParticipants(player, getActiveBots(), getActiveRemotePlayers());
      triggerCombatFeedBanner('SYSTEM', `${msg.player.name} DOŁĄCZYŁ DO BITWY [${wsState.playersCount}/${wsState.maxPlayers}]`);
      if (typeof playUiClick === 'function') playUiClick();

      const isCurrentlyPlaying = (typeof window !== 'undefined' && (window.GAME_STATE?.current === 'PLAYING' || window.gameState === 'PLAYING'));
      const roomArena = wsState.arenaId || activeArenaId || 'ARENA_2';
      if (!isCurrentlyPlaying) {
        // Jeśli jesteśmy w lobby / odprawie -> startujemy desant dla obu graczy!
        if (wsLaunchTimeout) {
          clearTimeout(wsLaunchTimeout);
          wsLaunchTimeout = null;
        }
        const briefingStatus = document.getElementById('briefing-matchmake-status');
        if (briefingStatus) {
          briefingStatus.style.color = '#4ade80';
          briefingStatus.innerHTML = `<span style="font-weight: 800; color: #4ade80;">${msg.player.name} DOŁĄCZYŁ!</span> [${wsState.playersCount}/${wsState.maxPlayers}]<br><span style="color: #38bdf8;">Desant na arenę za 1.2s...</span>`;
        }
        const briefingMmBtn = document.getElementById('briefing-matchmake-btn');
        if (briefingMmBtn) {
          briefingMmBtn.textContent = 'DESANT ZA CHWILĘ...';
        }
        const launchBtn = document.getElementById('btn-arena-launch');
        const btnText = launchBtn ? launchBtn.querySelector('.btn-text') : null;
        if (btnText) {
          btnText.textContent = 'DESANT ZA CHWILĘ...';
        }

        // Host synchronizuje komendę wejścia
        if (wsState.isHost) {
          sendWsPacket({
            type: 'start_game',
            arenaId: roomArena,
            zombieMode: isZombieModeActive()
          });
        }

        wsLaunchTimeout = setTimeout(() => {
          if (wsState.status === 'matched') {
            enterMultiplayerMatch({ arenaId: roomArena });
          }
        }, 1200);
      } else {
        // Jeśli host już gra, wyślij komendę wejścia nowemu graczowi
        if (wsState.isHost) {
          sendWsPacket({
            type: 'start_game',
            arenaId: roomArena,
            zombieMode: isZombieModeActive()
          });
        }
      }

      // Jesli jestesmy hostem, wyslij natychmiast synchronizacje areny do nowego gracza
      if (wsState.isHost && typeof window !== 'undefined') {
        if (typeof window.serializeArena5Grid === 'function' && typeof window.broadcastNetworkPacket === 'function') {
          const snapshot = window.serializeArena5Grid();
          if (snapshot) window.broadcastNetworkPacket({ type: 'a5_grid_sync', snapshot });
        }
        if (typeof window.serializeArena3State === 'function' && typeof window.broadcastNetworkPacket === 'function') {
          const snapshot = window.serializeArena3State();
          if (snapshot) window.broadcastNetworkPacket({ type: 'a3_sync', snapshot });
        }
        if (typeof window.syncArena4Geysers === 'function') {
          window.syncArena4Geysers();
        } else if (window.arena4 && typeof window.arena4.syncAllGeysers === 'function') {
          window.arena4.syncAllGeysers();
        }
        if (typeof window.sendAcidSurgeSync === 'function' && typeof window.ACID_SURGE_SYSTEM !== 'undefined') {
          window.sendAcidSurgeSync(window.ACID_SURGE_SYSTEM);
        }
        if (typeof window.sendDeathmatchSync === 'function' && typeof window.deathmatchState !== 'undefined') {
          window.sendDeathmatchSync(window.deathmatchState);
        }
        if (typeof window.sendZombiesState === 'function' && typeof window.isZombieModeActive === 'function' && window.isZombieModeActive()) {
          window.sendZombiesState();
        }
      }
      break;
    }

    // 2b. SYNCHRONIZOWANY START MECZU
    case 'start_game': {
      if (typeof msg.zombieMode === 'boolean' && !wsState.isHost) {
        setZombieModeActive(msg.zombieMode);
      }
      if (msg.arenaId) {
        wsState.arenaId = msg.arenaId;
      }
      const isAlreadyPlaying = (typeof window !== 'undefined' && (window.GAME_STATE?.current === 'PLAYING' || window.gameState === 'PLAYING'));
      if (isAlreadyPlaying && wsState.status === 'in_game') {
        break;
      }
      enterMultiplayerMatch({ arenaId: msg.arenaId || wsState.arenaId || activeArenaId });
      break;
    }

    // 3. GRACZ OPUSCIL POKOJ (PLAYER LEFT)
    case 'PLAYER_LEFT': {
      if (msg.senderId) {
        removeRemotePlayer(msg.senderId);
      }
      wsState.playersCount = msg.playersCount || Math.max(1, wsState.playersCount - 1);
      if (msg.newHostId && wsState.socketId && msg.newHostId === wsState.socketId) {
        wsState.isHost = true;
        triggerCombatFeedBanner('SYSTEM', 'ZOSTAŁEŚ HOSTEM POKOJU');
      }
      if (typeof msg.botCount === 'number') {
        wsState.botTeams = Array.isArray(msg.botTeams) ? msg.botTeams : null;
        setBotCount(msg.botCount, { isRemote: true, skipStorage: true, botTeams: wsState.botTeams });
        setBotEnabled(msg.botCount > 0, { isRemote: true, skipStorage: true });
      }
      refreshDeathmatchParticipants(player, getActiveBots(), getActiveRemotePlayers());
      if (wsState.isHost && typeof window !== 'undefined' && typeof window.sendDeathmatchSync === 'function' && typeof window.deathmatchState !== 'undefined') {
        window.sendDeathmatchSync(window.deathmatchState);
      }
      triggerCombatFeedBanner('SYSTEM', `GRACZ OPUSCIL GRE [${wsState.playersCount}/${wsState.maxPlayers}]`);
      break;
    }

    // 4. STRZAL Z BRONI (alias shoot_event -> shoot przekierowany do kolejki sieciowej)
    case 'shoot_event': {
      enqueueNetworkPacket({ ...msg, type: 'shoot' }, msg.senderId || null);
      break;
    }

    // 5. PONG (PING CHECK)
    case 'pong': {
      if (msg.time) {
        wsState.ping = Math.max(1, Math.round(performance.now() - msg.time));
        updatePingUI(wsState.ping);
      }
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

let wsPingInterval = null;
function startWsPingLoop() {
  if (wsPingInterval) clearInterval(wsPingInterval);
  wsPingInterval = setInterval(() => {
    if (wsState.socket && wsState.socket.readyState === WebSocket.OPEN) {
      wsState.lastPingSent = performance.now();
      wsState.socket.send(JSON.stringify({ type: 'ping', time: wsState.lastPingSent }));
    } else {
      clearInterval(wsPingInterval);
      wsPingInterval = null;
    }
  }, 2000);
}
