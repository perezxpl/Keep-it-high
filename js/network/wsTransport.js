// =============================================================================
// JS/NETWORK/WSTRANSPORT.JS - STAN WEBSOCKET, TIMERY, UI STATUSU I WYSYLANIE PAKIETOW
// Czysty modul lisciowy (0 importow zwrotnych, 0 cycles w js/network/)
// =============================================================================

export function normalizeRoomCode(code) {
  return String(code || '').trim().toUpperCase().replace(/[^A-Z0-9_-]/g, '');
}

export const DEFAULT_PRODUCTION_SERVER_URL = 'wss://modern-military.onrender.com';
export const WS_DROPPABLE_BUFFER_THRESHOLD = 2048;

export const wsState = {
  socket: null,
  socketId: null,
  connected: false,
  status: 'disconnected', // 'disconnected', 'connecting', 'searching', 'matched', 'in_game'
  roomId: null,
  roomCode: null,
  visibility: 'open', // 'private' | 'open'
  gameMode: 'tdm', // 'tdm' | 'ffa'
  inProgress: false,
  botFillEnabled: true,
  targetBotCount: null,
  botDifficulty: 'medium',
  roomPlayers: [],
  roomError: null,
  isQuickMatch: false,
  slotIndex: 0,
  team: 'CYAN',
  mode: 'TEAMS',
  isHost: false,
  hostId: null,
  playersCount: 1,
  maxPlayers: 6,
  ping: 0,
  pingMs: null,
  pingStatus: 'offline',
  lastPingSent: 0,
  lastPingSentAt: 0,
  lastPongAt: 0,
  pingHistory: [],
  serverUrl: null,
  arenaId: null,
  botTeams: null,
  pendingJiPSnapshot: null,
  lastBotsStateReceivedAt: 0,
  matchEnteredAt: 0
};

if (typeof window !== 'undefined') {
  window.wsState = wsState;
}

export const wsTimers = {
  wakeup: null,
  connection: null,
  launch: null,
  quickSearch: null,
  retry: null,
  abortController: null
};

export const activeWsCallbacks = {
  onStatusChange: null,
  onRoomUpdated: null,
  onRoomError: null,
  onOfflineFallback: null
};

export function setActiveWsCallbacks(options = {}) {
  activeWsCallbacks.onStatusChange = typeof options.onStatusChange === 'function' ? options.onStatusChange : null;
  activeWsCallbacks.onRoomUpdated = typeof options.onRoomUpdated === 'function' ? options.onRoomUpdated : null;
  activeWsCallbacks.onRoomError = typeof options.onRoomError === 'function' ? options.onRoomError : null;
  activeWsCallbacks.onOfflineFallback = typeof options.onOfflineFallback === 'function' ? options.onOfflineFallback : null;
}

export function resetActiveWsCallbacks() {
  activeWsCallbacks.onStatusChange = null;
  activeWsCallbacks.onRoomUpdated = null;
  activeWsCallbacks.onRoomError = null;
  activeWsCallbacks.onOfflineFallback = null;
}

export function notifyWsUiSync(eventType = 'state') {
  if (typeof activeWsCallbacks.onStatusChange === 'function') {
    try { activeWsCallbacks.onStatusChange({ type: eventType, wsState }); } catch (_) {}
  }
  if (typeof window !== 'undefined') {
    if (typeof window.syncLobbyHubRoomState === 'function') {
      try { window.syncLobbyHubRoomState(eventType); } catch (_) {}
    }
    try {
      window.dispatchEvent(new CustomEvent('kih:ws-state', { detail: { type: eventType } }));
    } catch (_) {}
  }
}

export function clearWsTimers() {
  if (wsTimers.wakeup) {
    clearTimeout(wsTimers.wakeup);
    wsTimers.wakeup = null;
  }
  if (wsTimers.connection) {
    clearTimeout(wsTimers.connection);
    wsTimers.connection = null;
  }
  if (wsTimers.launch) {
    clearTimeout(wsTimers.launch);
    wsTimers.launch = null;
  }
  if (wsTimers.quickSearch) {
    clearTimeout(wsTimers.quickSearch);
    wsTimers.quickSearch = null;
  }
  if (wsTimers.retry) {
    clearTimeout(wsTimers.retry);
    wsTimers.retry = null;
  }
  if (wsTimers.abortController) {
    try { wsTimers.abortController.abort(); } catch (_) {}
    wsTimers.abortController = null;
  }
}

export function resetMatchmakingUiButtons() {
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
    briefingStatus.textContent = '';
  }
  const launchBtn = document.getElementById('btn-arena-launch');
  const btnText = launchBtn ? launchBtn.querySelector('.btn-text') : null;
  if (btnText) {
    btnText.textContent = '▶ SZUKAJ MECZU';
  }
}

export function updateBriefingServerIndicator(status) {
  const dot = document.getElementById('briefing-mp-status-dot');
  const txt = document.getElementById('briefing-mp-status-text');
  if (!dot && !txt) return;

  if (status === 'connecting') {
    if (dot) {
      dot.className = 'mp-status-dot';
      dot.style.background = '#eab308';
      dot.style.boxShadow = '0 0 6px #eab308';
    }
    if (txt) txt.textContent = 'ŁĄCZENIE...';
  } else if (status === 'online') {
    if (dot) {
      dot.className = 'mp-status-dot dot-green';
      dot.style.background = '#22c55e';
      dot.style.boxShadow = '0 0 6px #22c55e';
    }
    if (txt) txt.textContent = 'SERWER: ONLINE';
  } else if (status === 'error') {
    if (dot) {
      dot.className = 'mp-status-dot';
      dot.style.background = '#ef4444';
      dot.style.boxShadow = '0 0 6px #ef4444';
    }
    if (txt) txt.textContent = 'SERWER: OFFLINE';
  } else {
    if (dot) {
      dot.className = 'mp-status-dot dot-green';
      dot.style.background = '#22c55e';
      dot.style.boxShadow = '0 0 6px #22c55e';
    }
    if (txt) txt.textContent = 'SERWER GOTOWY';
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
 * Bezpieczna wysylka dowolnego pakietu (stan gry, strzal, trafienie, czat, smierc) przez serwer dedykowany
 */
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
