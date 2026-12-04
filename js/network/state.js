// =============================================================================
// NETWORK/STATE.JS - WSPOLDZIELONY STAN SIECI, TRANSPORT P2P/WS I ROLE
// =============================================================================

import { player } from '../player.js';
import { applyMpTeamVisuals } from '../networkMatch.js';
import {
  remotePlayer,
  remotePlayers,
  getActiveRemotePlayers,
  updateAllRemotePlayers,
  applyTeamVisualsToRemotePlayer
} from '../networkPlayers.js';
import { wsState, sendWsPacket } from '../networkWebSocket.js';

export const clientConnections = new Map();

export const networkState = {
  isHost: false,
  isConnected: false,
  roomId: null,
  peer: null,
  conn: null,
  ping: 0,
  clientConnections,
  status: 'disconnected',
  statusMsg: 'Offline',
  lastPingSent: 0,
  lastStateSent: 0,
  lastBotsStateSent: 0,
  lastBotsStateReceivedAt: 0,
  matchEnteredAt: 0
};

export const sessionMeta = {
  lastReceivedDataTime: 0
};

// =============================================================================
// PRZYPISANIE DRUZYNY SIECIOWEJ (SMASH BROS ROSTER SYSTEM)
// =============================================================================
export function applyTeamVisuals(isHost) {
  applyMpTeamVisuals(isHost, player, remotePlayer);
  for (const rp of getActiveRemotePlayers()) {
    if (rp.team) applyTeamVisualsToRemotePlayer(rp, rp.team);
  }
}

// =============================================================================
// AKTUALIZACJA I INTERPOLACJA ZDALNYCH GRACZY
// =============================================================================
export function updateRemotePlayer(groundY, physicsGroundY = null, now = null) {
  updateAllRemotePlayers(groundY, physicsGroundY, now);
}

// =============================================================================
// ROZSYLANIE PAKIETOW (P2P STAR RELAY ORAZ DEDYKOWANY WEBSOCKET)
// =============================================================================
export function broadcastNetworkPacket(packet, excludePeerId = null) {
  // 1. Dedykowany serwer WebSocket
  if (wsState && wsState.connected) {
    const droppable = (packet.type === 'p_state' || packet.type === 'bots_state' || packet.type === 'b_state');
    sendWsPacket(packet, { droppable });
    return;
  }

  // 2. Architektura P2P WebRTC Star (Host jest serwerem dla max 5 klientow)
  if (networkState.isHost) {
    for (const [peerId, conn] of clientConnections.entries()) {
      if (peerId !== excludePeerId && conn && conn.open) {
        try {
          conn.send(packet);
        } catch (_) {}
      }
    }
  } else if (networkState.conn && networkState.conn.open) {
    try {
      networkState.conn.send(packet);
    } catch (_) {}
  }
}

export function isNetworkActive() {
  return (networkState.isConnected && (networkState.conn || clientConnections.size > 0)) || (wsState && wsState.connected);
}

export function isMatchHost() {
  if (wsState && wsState.connected) {
    return !!wsState.isHost;
  }
  if (networkState && networkState.isConnected) {
    return !!networkState.isHost;
  }
  return true;
}

export function isMatchClient() {
  if (wsState && wsState.connected) {
    return !wsState.isHost;
  }
  if (networkState && networkState.isConnected) {
    return !networkState.isHost;
  }
  return false;
}

export function isMatchActive() {
  if (wsState && wsState.connected && (wsState.status === 'matched' || wsState.status === 'in_game')) {
    return true;
  }
  if (networkState && networkState.isConnected && (networkState.conn || clientConnections.size > 0)) {
    return true;
  }
  return false;
}

export function getLocalNetworkId() {
  if (wsState && wsState.connected && wsState.socketId) {
    return wsState.socketId;
  }
  return networkState.peer?.id || (isMatchHost() ? 'host_player' : 'client_player');
}

export function resolveRemoteSender(senderId) {
  if (senderId && remotePlayers.has(senderId)) {
    return remotePlayers.get(senderId);
  }
  const active = getActiveRemotePlayers();
  return active[0] || remotePlayer;
}

/**
 * Koduje wspolrzedna Y jako wzgledna wysokosc względem lokalnego GROUND_Y
 * (dodatnia = ponad podłogą, ujemna = poniżej).
 */
export function encodeNetworkY(worldY, baseGroundY = 1000) {
  if (typeof worldY !== 'number' || Number.isNaN(worldY)) return undefined;
  const refGround = (typeof baseGroundY === 'number' && !Number.isNaN(baseGroundY) && baseGroundY > 0) ? baseGroundY : 1000;
  return Math.round((refGround - worldY) * 10) / 10;
}

/**
 * Dekoduje wspolrzedna Y z pakietu sieciowego z priorytetem dla relY (wzgledem lokalnego GROUND_Y),
 * dzieki czemu pozycja pionowa jest w 100% niezalezna od rozdzielczosci i GROUND_Y nadawcy/odbiorcy.
 */
export function decodeNetworkY(rawY, relY, baseGroundY = 1000) {
  const refGround = (typeof baseGroundY === 'number' && !Number.isNaN(baseGroundY) && baseGroundY > 0) ? baseGroundY : 1000;
  if (typeof relY === 'number' && !Number.isNaN(relY)) {
    return refGround - relY;
  }
  return (typeof rawY === 'number' && !Number.isNaN(rawY)) ? rawY : undefined;
}

/**
 * Zwraca efektywna wysokosc kolizyjna postaci uzywana do wyznaczenia pozycji stop (y + colH).
 */
export function resolveEffectiveCollisionHeight(entity) {
  if (!entity) return 70;
  if (entity.isZombie && !entity.isDead) {
    return entity.isCrawling ? (entity.h || 26) : 70;
  }
  if (entity.staggerTimer > 0) return 15;
  if (entity.isProne) return entity.hitboxHeight || 26;
  return entity.h || 70;
}

export const CLIENT_BOT_SYNC_GRACE_MS = 900;
export const CLIENT_BOT_SYNC_STALE_MS = 1200;

/**
 * Zapisuje czas odbioru swiezej migawki bots_state od hosta.
 */
export function markBotsStateReceived(now = (typeof performance !== 'undefined' ? performance.now() : Date.now())) {
  networkState.lastBotsStateReceivedAt = now;
  if (wsState) wsState.lastBotsStateReceivedAt = now;
}

/**
 * Zwraca true, gdy klient sieciowy nie otrzymal bots_state od hosta w oknie laski
 * lub strumien hosta zamilkl — zapobiega zamrozeniu botow na planszy.
 */
export function shouldClientRunLocalBotFallback(now = (typeof performance !== 'undefined' ? performance.now() : Date.now())) {
  if (!isMatchClient()) return false;
  const lastRx = Math.max(wsState?.lastBotsStateReceivedAt || 0, networkState.lastBotsStateReceivedAt || 0);
  if (lastRx > 0) {
    return (now - lastRx) >= CLIENT_BOT_SYNC_STALE_MS;
  }
  const enteredAt = Math.max(wsState?.matchEnteredAt || 0, networkState.matchEnteredAt || 0);
  if (enteredAt > 0 && (now - enteredAt) < CLIENT_BOT_SYNC_GRACE_MS) {
    return false;
  }
  return true;
}
