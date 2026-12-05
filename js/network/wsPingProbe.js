// =============================================================================
// JS/NETWORK/WSPINGPROBE.JS - PETLA RTT PING/PONG ORAZ SONDA SERWERA W LOBBY HUB
// Czysty modul bez zaleznosci zwrotnych (0 cycles w js/network/)
// =============================================================================

import {
  WS_PING_INTERVAL_MS,
  WS_PING_TIMEOUT_MS,
  recordPingSample,
  checkPingTimeout,
  resetPingMetrics,
  computeNetworkPingInfo
} from './ping.js';
import {
  wsState,
  notifyWsUiSync,
  getDefaultServerUrl
} from './wsTransport.js';

let pingUiUpdater = null;
let wsPingInterval = null;
let lobbyProbeSocket = null;
let lobbyProbePingInterval = null;
let lobbyProbeConnectTimeout = null;
let lastLobbyProbeAttemptAt = 0;

export function registerPingUiUpdater(fn) {
  pingUiUpdater = typeof fn === 'function' ? fn : null;
}

function notifyPingUi(pingMs) {
  if (typeof pingUiUpdater === 'function') {
    pingUiUpdater(pingMs);
  }
}

export function sendPingOnSocket(sock) {
  if (!sock || sock.readyState !== WebSocket.OPEN) return false;
  const nowPerf = Math.round(performance.now() * 10) / 10;
  const nowWall = Date.now();
  wsState.lastPingSent = nowPerf;
  wsState.lastPingSentAt = nowWall;
  const payload = { type: 'PING', t: nowPerf };
  if (wsState.connected && typeof wsState.pingMs === 'number' && Number.isFinite(wsState.pingMs)) {
    payload.pingMs = wsState.pingMs;
  }
  try {
    sock.send(JSON.stringify(payload));
    return true;
  } catch (_) {
    return false;
  }
}

export function handleServerPongMessage(msg) {
  if (!msg) return;
  const rawT = typeof msg.t === 'number' ? msg.t : msg.time;
  if (typeof rawT !== 'number' || !Number.isFinite(rawT)) return;
  const sampleMs = Math.max(0, Math.round(performance.now() - rawT));
  const smoothed = recordPingSample(wsState, sampleMs, Date.now());
  if (smoothed !== null) {
    notifyPingUi(smoothed);
    notifyWsUiSync('ping');
  }
}

export function stopWsPingLoop(resetState = false) {
  if (wsPingInterval) {
    clearInterval(wsPingInterval);
    wsPingInterval = null;
  }
  if (resetState) {
    resetPingMetrics(wsState, 'offline');
    notifyPingUi(null);
  }
}

export function startWsPingLoop(targetSocket = wsState.socket) {
  if (wsPingInterval) clearInterval(wsPingInterval);
  const sock = targetSocket;
  if (!sock || sock.readyState !== WebSocket.OPEN) return;

  // Natychmiastowa pierwsza probka po otwarciu polaczenia
  sendPingOnSocket(sock);

  wsPingInterval = setInterval(() => {
    const active = wsState.socket;
    if (active && active === sock && active.readyState === WebSocket.OPEN) {
      if (checkPingTimeout(wsState, Date.now(), WS_PING_TIMEOUT_MS)) {
        notifyPingUi(null);
        notifyWsUiSync('ping');
      }
      sendPingOnSocket(active);
    } else {
      clearInterval(wsPingInterval);
      wsPingInterval = null;
    }
  }, WS_PING_INTERVAL_MS);
}

/**
 * Zwraca biezacy stan pingu WS dla HUD oraz UI Lobby ({ pingMs, status, tier }).
 */
export function getNetworkPingInfo() {
  return computeNetworkPingInfo(wsState);
}

/**
 * Zatrzymuje lekka sonde Lobby Hub. preservePingState=true zachowuje ostatni pomiar
 * przy przejsciu do prawdziwego polaczenia pokoju / matchmakingu.
 */
export function stopLobbyPingProbe(options = {}) {
  const preservePingState = !!options.preservePingState;
  if (lobbyProbePingInterval) {
    clearInterval(lobbyProbePingInterval);
    lobbyProbePingInterval = null;
  }
  if (lobbyProbeConnectTimeout) {
    clearTimeout(lobbyProbeConnectTimeout);
    lobbyProbeConnectTimeout = null;
  }
  if (lobbyProbeSocket) {
    const s = lobbyProbeSocket;
    lobbyProbeSocket = null;
    try { s.close(); } catch (_) {}
  }
  if (!preservePingState && !wsState.connected) {
    resetPingMetrics(wsState, 'offline');
    notifyPingUi(null);
    notifyWsUiSync('ping');
  }
}

/**
 * Otwiera lekkie polaczenie PING/PONG w Lobby Hub (bez wysylania MATCHMAKE
 * i bez ustawiania wsState.connected, dzieki czemu tryb lokalny z botami pozostaje offline).
 */
export function ensureLobbyServerProbe(options = {}) {
  if (typeof WebSocket === 'undefined') return;
  if (wsState.socket && (wsState.socket.readyState === WebSocket.OPEN || wsState.socket.readyState === WebSocket.CONNECTING)) {
    return;
  }
  if (lobbyProbeSocket && (lobbyProbeSocket.readyState === WebSocket.OPEN || lobbyProbeSocket.readyState === WebSocket.CONNECTING)) {
    return;
  }

  const now = Date.now();
  if (!options.force && lastLobbyProbeAttemptAt > 0 && (now - lastLobbyProbeAttemptAt) < 12000) {
    return;
  }
  lastLobbyProbeAttemptAt = now;

  wsState.pingStatus = 'connecting';
  notifyWsUiSync('ping');

  let sock;
  try {
    sock = new WebSocket(getDefaultServerUrl());
    lobbyProbeSocket = sock;
  } catch (_) {
    resetPingMetrics(wsState, 'offline');
    notifyWsUiSync('ping');
    return;
  }

  lobbyProbeConnectTimeout = setTimeout(() => {
    if (lobbyProbeSocket !== sock) return;
    if (sock.readyState === WebSocket.CONNECTING) {
      stopLobbyPingProbe({ preservePingState: false });
    }
  }, 6500);

  sock.onopen = () => {
    if (lobbyProbeSocket !== sock) return;
    if (lobbyProbeConnectTimeout) {
      clearTimeout(lobbyProbeConnectTimeout);
      lobbyProbeConnectTimeout = null;
    }
    if (lobbyProbePingInterval) clearInterval(lobbyProbePingInterval);
    sendPingOnSocket(sock);
    lobbyProbePingInterval = setInterval(() => {
      if (lobbyProbeSocket !== sock || sock.readyState !== WebSocket.OPEN) {
        if (lobbyProbePingInterval) {
          clearInterval(lobbyProbePingInterval);
          lobbyProbePingInterval = null;
        }
        return;
      }
      if (checkPingTimeout(wsState, Date.now(), WS_PING_TIMEOUT_MS)) {
        notifyWsUiSync('ping');
      }
      sendPingOnSocket(sock);
    }, WS_PING_INTERVAL_MS);
  };

  sock.onmessage = (event) => {
    if (lobbyProbeSocket !== sock) return;
    let msg;
    try { msg = JSON.parse(event.data); } catch (_) { return; }
    if (msg && (msg.type === 'PONG' || msg.type === 'pong')) {
      handleServerPongMessage(msg);
    }
  };

  sock.onclose = () => {
    if (lobbyProbeSocket !== sock) return;
    stopLobbyPingProbe({ preservePingState: !!wsState.connected });
  };

  sock.onerror = () => {
    if (lobbyProbeSocket !== sock) return;
    stopLobbyPingProbe({ preservePingState: !!wsState.connected });
  };
}
