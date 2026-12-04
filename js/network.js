// =============================================================================
// NETWORK.JS - CIENKA FASADA I INICJALIZACJA SYSTEMU SIECIOWEGO
// Podmoduly w js/network/: state.js, senders.js, combatSync.js, peerSession.js, handlers.js
// =============================================================================

import {
  updateUIStatus,
  updatePingUI,
  displayHostRoomCode,
  openMultiplayerModal,
  closeMultiplayerModal,
  updateCursorVisibility,
  isChatActive,
  openChat,
  closeChat,
  addChatMessageToUI,
  syncMpBotUI,
  initNetworkUI
} from './networkUI.js';
import { mpMatchConfig } from './networkMatch.js';
import {
  remotePlayer,
  remotePlayers,
  getActiveRemotePlayers,
  getOrCreateRemotePlayer,
  removeRemotePlayer,
  clearAllRemotePlayers,
  updateAllRemotePlayers,
  applyTeamVisualsToRemotePlayer,
  triggerRemotePlayerDeathRagdoll,
  resetRemotePlayerRespawnState,
  resetRemotePlayerMatchState,
  resolveRemotePhysicsGroundY,
  MAX_MATCH_PLAYERS,
  MAX_REMOTE_PLAYERS
} from './networkPlayers.js';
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
  getNetworkPingInfo,
  ensureLobbyServerProbe,
  stopLobbyPingProbe
} from './networkWebSocket.js';
import {
  registerNetworkDataHandler,
  enqueueNetworkPacket,
  flushNetworkQueue,
  clearNetworkQueue
} from './networkQueue.js';

import {
  clientConnections,
  networkState,
  applyTeamVisuals,
  updateRemotePlayer,
  broadcastNetworkPacket,
  isNetworkActive,
  isMatchHost,
  isMatchClient,
  isMatchActive,
  getLocalNetworkId,
  markBotsStateReceived,
  shouldClientRunLocalBotFallback
} from './network/state.js';

import {
  sendPlayerState,
  sendKillstreakEvent,
  sendShootEvent,
  sendObstacleAdd,
  sendObstacleRemove,
  sendObstacleClear,
  sendObstacleUndo,
  sendArenaSwitch,
  sendReturnToLobby,
  sendBotsState,
  sendBotShootEvent,
  sendDamageEvent,
  sendKillBroadcast,
  sendGrenadeThrow,
  sendTomahawkThrow,
  sendDeathmatchSync,
  sendAcidSurgeSync,
  broadcastMpRoster,
  broadcastMpBotCount
} from './network/senders.js';

import {
  applyLocalPlayerDamage,
  applyRemoteBotDamage,
  updateRemoteBots
} from './network/combatSync.js';

import { handleNetworkData } from './network/handlers.js';

import {
  handleVisibilityChange,
  hostRoom,
  joinRoom,
  disconnectNetwork
} from './network/peerSession.js';

export {
  updateUIStatus,
  updatePingUI,
  displayHostRoomCode,
  openMultiplayerModal,
  closeMultiplayerModal,
  updateCursorVisibility,
  isChatActive,
  openChat,
  closeChat,
  addChatMessageToUI,
  syncMpBotUI,
  mpMatchConfig,
  remotePlayer,
  remotePlayers,
  getActiveRemotePlayers,
  getOrCreateRemotePlayer,
  removeRemotePlayer,
  clearAllRemotePlayers,
  updateAllRemotePlayers,
  applyTeamVisualsToRemotePlayer,
  triggerRemotePlayerDeathRagdoll,
  resetRemotePlayerRespawnState,
  resetRemotePlayerMatchState,
  resolveRemotePhysicsGroundY,
  MAX_MATCH_PLAYERS,
  MAX_REMOTE_PLAYERS,
  wsState,
  normalizeRoomCode,
  startDedicatedMatchmaking,
  startQuickMatchSearch,
  createDedicatedRoom,
  joinDedicatedRoomByCode,
  setDedicatedRoomVisibility,
  cancelDedicatedMatchmaking,
  enterMultiplayerMatch,
  getNetworkPingInfo,
  ensureLobbyServerProbe,
  stopLobbyPingProbe,
  flushNetworkQueue,
  clearNetworkQueue,
  enqueueNetworkPacket,
  clientConnections,
  networkState,
  applyTeamVisuals,
  updateRemotePlayer,
  broadcastNetworkPacket,
  isNetworkActive,
  isMatchHost,
  isMatchClient,
  isMatchActive,
  getLocalNetworkId,
  markBotsStateReceived,
  shouldClientRunLocalBotFallback,
  sendPlayerState,
  sendKillstreakEvent,
  sendShootEvent,
  sendObstacleAdd,
  sendObstacleRemove,
  sendObstacleClear,
  sendObstacleUndo,
  sendArenaSwitch,
  sendReturnToLobby,
  sendBotsState,
  sendBotShootEvent,
  sendDamageEvent,
  sendKillBroadcast,
  sendGrenadeThrow,
  sendTomahawkThrow,
  sendDeathmatchSync,
  sendAcidSurgeSync,
  applyLocalPlayerDamage,
  applyRemoteBotDamage,
  updateRemoteBots,
  broadcastMpRoster,
  broadcastMpBotCount,
  handleNetworkData,
  handleVisibilityChange,
  hostRoom,
  joinRoom,
  disconnectNetwork
};

if (typeof window !== 'undefined') {
  window.networkState = networkState;
  window.remotePlayer = remotePlayer;
  window.remotePlayers = remotePlayers;
  window.wsState = wsState;
  window.normalizeRoomCode = normalizeRoomCode;
  window.startDedicatedMatchmaking = startDedicatedMatchmaking;
  window.startQuickMatchSearch = startQuickMatchSearch;
  window.createDedicatedRoom = createDedicatedRoom;
  window.joinDedicatedRoomByCode = joinDedicatedRoomByCode;
  window.setDedicatedRoomVisibility = setDedicatedRoomVisibility;
  window.cancelDedicatedMatchmaking = cancelDedicatedMatchmaking;
  window.enterMultiplayerMatch = enterMultiplayerMatch;
  window.getNetworkPingInfo = getNetworkPingInfo;
  window.ensureLobbyServerProbe = ensureLobbyServerProbe;
  window.stopLobbyPingProbe = stopLobbyPingProbe;
  window.sendDamageEvent = sendDamageEvent;
  window.sendKillBroadcast = sendKillBroadcast;
  window.sendGrenadeThrow = sendGrenadeThrow;
  window.sendTomahawkThrow = sendTomahawkThrow;
  window.sendDeathmatchSync = sendDeathmatchSync;
  window.sendAcidSurgeSync = sendAcidSurgeSync;
}

export function initNetwork() {
  initNetworkUI({
    hostRoom,
    joinRoom,
    disconnectNetwork,
    broadcastMpBotCount,
    broadcastMpRoster
  });

  if (typeof window !== 'undefined') {
    window.sendBotShootEvent = sendBotShootEvent;
    window.sendKillstreakEvent = sendKillstreakEvent;
    window.broadcastMpBotCount = broadcastMpBotCount;
    window.broadcastMpRoster = broadcastMpRoster;
    window.syncMpBotUI = syncMpBotUI;
    window.isMatchHost = isMatchHost;
    window.isMatchClient = isMatchClient;
    window.isMatchActive = isMatchActive;
    window.isNetworkActive = isNetworkActive;
    window.getLocalNetworkId = getLocalNetworkId;
    window.sendArenaSwitch = sendArenaSwitch;
    window.sendBotsState = sendBotsState;
    window.broadcastNetworkPacket = broadcastNetworkPacket;
    window.handleNetworkData = handleNetworkData;
  }
  registerNetworkDataHandler(handleNetworkData);
}

registerNetworkDataHandler(handleNetworkData);
