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
  lastBotsStateSent: 0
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
export function updateRemotePlayer(groundY) {
  updateAllRemotePlayers(groundY);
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
