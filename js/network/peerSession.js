// =============================================================================
// NETWORK/PEERSESSION.JS - SESJA PEERJS, HEARTBEAT, VISIBILITY I ROZLACZENIA
// =============================================================================

import { player, normalizeGender } from '../player.js';
import { customObstacles, activeArenaId } from '../obstacles.js';
import { GROUND_Y } from '../world.js';
import { getActiveArena } from '../arenas/index.js';
import {
  bots,
  getMpBotCount,
  getActiveBots,
  setBotCount,
  getStoredSinglePlayerBotCount,
  balanceBotClasses,
  getBotDifficulty,
  getStoredBotEnabled,
  setBotEnabled
} from '../bot.js';
import { refreshDeathmatchParticipants, deathmatchState, TEAMS } from '../deathmatch/index.js';
import { ACID_SURGE_SYSTEM } from '../arenas/arena2/state.js';
import { isZombieModeActive } from '../zombie/index.js';
import { getLocalPlayerRankInfo, getPlayerXP } from '../progression.js';
import { updateUIStatus, displayHostRoomCode, syncMpBotUI } from '../networkUI.js';
import { mpMatchConfig, getMpSpawnPositions, getTotalMpBotCount } from '../networkMatch.js';
import {
  remotePlayer,
  remotePlayers,
  getActiveRemotePlayers,
  getOrCreateRemotePlayer,
  removeRemotePlayer,
  clearAllRemotePlayers,
  MAX_MATCH_PLAYERS,
  MAX_REMOTE_PLAYERS
} from '../networkPlayers.js';
import { cancelDedicatedMatchmaking } from '../networkWebSocket.js';
import { enqueueNetworkPacket, clearNetworkQueue } from '../networkQueue.js';
import {
  applyHostBotFillOnPlayerJoined,
  applyHostBotFillOnPlayerLeft
} from './backfill.js';
import { sendBotsState } from './senders.js';
import {
  clientConnections,
  networkState,
  sessionMeta,
  applyTeamVisuals,
  broadcastNetworkPacket
} from './state.js';

const PEER_CONFIG = {
  debug: 1,
  config: {
    iceServers: [
      { urls: 'stun:stun.l.google.com:19302' },
      { urls: 'stun:stun1.l.google.com:19302' },
      { urls: 'stun:stun2.l.google.com:19302' },
      { urls: 'stun:global.stun.twilio.com:3478' }
    ],
    iceCandidatePoolSize: 10
  }
};

let pingInterval = null;

const savedSession = {
  isHost: false,
  roomId: null,
  targetJoinId: null,
  reconnecting: false,
  reconnectAttempts: 0
};

let heartbeatWorker = null;
function initHeartbeatWorker() {
  if (heartbeatWorker) return;
  try {
    const blobCode = `let timer=null;self.onmessage=function(e){if(e.data==='start'){if(timer)clearInterval(timer);timer=setInterval(function(){self.postMessage('hb_tick');},1200);}else if(e.data==='stop'){if(timer){clearInterval(timer);timer=null;}}};`;
    const blob = new Blob([blobCode], { type: 'application/javascript' });
    heartbeatWorker = new Worker(URL.createObjectURL(blob));
    heartbeatWorker.onmessage = () => {
      if (networkState.conn && networkState.isConnected) {
        try {
          networkState.conn.send({ type: 'hb', ts: performance.now() });
        } catch (e) { }
      }
    };
  } catch (err) {
    console.warn('[P2P] WebWorker heartbeat niedostepny, fallback do setInterval:', err);
  }
}

function startPingLoop() {
  if (pingInterval) clearInterval(pingInterval);
  pingInterval = setInterval(() => {
    if (networkState.conn && networkState.isConnected) {
      try {
        networkState.conn.send({
          type: 'ping',
          ts: performance.now()
        });
      } catch (e) { }

      if (!document.hidden && sessionMeta.lastReceivedDataTime > 0 && (performance.now() - sessionMeta.lastReceivedDataTime > 25000)) {
        console.warn('[P2P] Timeout braku pakietow >25s');
        handleDisconnect('Utracono kontakt z drugim graczem (Timeout).');
      }
    }
  }, 2000);
}

function stopPingLoop() {
  if (pingInterval) {
    clearInterval(pingInterval);
    pingInterval = null;
  }
}

export function handleVisibilityChange() {
  if (document.visibilityState === 'visible') {
    console.log('[P2P] Aplikacja wznowiona na pierwszym planie.');

    if (networkState.peer && !networkState.peer.destroyed && networkState.peer.disconnected) {
      console.log('[P2P] Ponowne laczenie z serwerem sygnalizacyjnym PeerJS...');
      try { networkState.peer.reconnect(); } catch (e) { }
    }

    if (networkState.conn && networkState.conn.open) {
      try {
        networkState.conn.send({ type: 'hb', ts: performance.now() });
        networkState.conn.send({ type: 'ping', ts: performance.now() });
      } catch (e) { }
      updateUIStatus('connected', networkState.isHost ? 'Po\u0142\u0105czono z Graczem 2 (Klient)' : 'Po\u0142\u0105czono z Hostem gry');
      return;
    }

    if (!networkState.isHost && savedSession.targetJoinId && !savedSession.reconnecting) {
      console.log('[P2P] Wznawianie zerwanego polaczenia klienta po uspieniu do pokoju:', savedSession.targetJoinId);
      savedSession.reconnecting = true;
      updateUIStatus('connecting', 'Wznawianie gry po u\u015Bpieniu telefonu...');
      setTimeout(() => {
        if (!networkState.isConnected && savedSession.targetJoinId) {
          joinRoom(savedSession.targetJoinId, true);
        }
      }, 500);
    }
  }
}

function setupConnection(conn, isHost) {
  if (isHost) {
    if (clientConnections.size >= MAX_REMOTE_PLAYERS) {
      console.warn(`[P2P HOST] Odrzucono polaczenie ${conn.peer} - pokoj pelny (${MAX_MATCH_PLAYERS} graczy max).`);
      try {
        conn.send({ type: 'room_full', message: 'Pok\u00F3j osi\u0105gn\u0105\u0142 limit 6 graczy na mecz.' });
        setTimeout(() => { try { conn.close(); } catch (_) {} }, 250);
      } catch (_) {}
      return;
    }
    clientConnections.set(conn.peer, conn);
  }
  networkState.conn = conn;
  networkState.isHost = isHost;
  sessionMeta.lastReceivedDataTime = performance.now();

  conn.on('open', () => {
    networkState.isConnected = true;
    networkState.status = 'connected';
    savedSession.reconnecting = false;
    savedSession.reconnectAttempts = 0;

    if (isHost) {
      const clientSlot = clientConnections.size;
      const assignedTeam = (clientSlot <= 2) ? 'CYAN' : 'ORANGE';
      const assignedName = `Gracz ${clientSlot + 1}`;
      getOrCreateRemotePlayer(conn.peer, clientSlot, assignedName, assignedTeam);

      updateUIStatus('connected', `Mecz [${clientConnections.size + 1}/${MAX_MATCH_PLAYERS} graczy]`);

      const spawns = getMpSpawnPositions(activeArenaId, mpMatchConfig, GROUND_Y);
      if (player && spawns.host) {
        player.x = spawns.host.x;
        player.y = spawns.host.y;
        player.facing = spawns.host.facing;
      }
      const isA2 = (activeArenaId === 'ARENA_2' || activeArenaId === 'ARENA_2_SECTOR_X' || activeArenaId === 'ARENA_2_PANDORA');
      const clientSpawnPayload = spawns.client
        ? {
            ...spawns.client,
            relY: Math.round((GROUND_Y - spawns.client.y) * 10) / 10
          }
        : null;

      const totalBotsTarget = getTotalMpBotCount();
      applyHostBotFillOnPlayerJoined({
        botsArray: bots,
        getActiveBots,
        setBotCount,
        setBotEnabled,
        balanceBotClasses,
        botFillEnabled: totalBotsTarget > 0,
        targetBotCount: totalBotsTarget > 0 ? totalBotsTarget : 0,
        maxPlayers: MAX_MATCH_PLAYERS,
        humanCount: clientConnections.size + 1,
        mode: mpMatchConfig.mode || 'TEAMS',
        targetTeam: assignedTeam,
        localPlayer: player,
        remotePlayersList: getActiveRemotePlayers(),
        humanCombatants: [player, ...getActiveRemotePlayers()]
      });
      const syncedBotList = getActiveBots();
      sendBotsState(syncedBotList, { force: true });

      conn.send({
        type: 'init_sync',
        arenaId: activeArenaId,
        mpMatchConfig: mpMatchConfig,
        slotIndex: clientSlot,
        team: assignedTeam,
        botCount: syncedBotList.length,
        botTeams: syncedBotList.map(b => b.team || 'ORANGE'),
        botDifficulty: getBotDifficulty(),
        customObstacles: customObstacles,
        deathmatch: {
          timeRemaining: Math.round(deathmatchState.timeRemaining * 10) / 10,
          mode: deathmatchState.mode,
          scoreCyan: deathmatchState.teamScores ? (deathmatchState.teamScores[TEAMS.CYAN] || 0) : 0,
          scoreOrange: deathmatchState.teamScores ? (deathmatchState.teamScores[TEAMS.ORANGE] || 0) : 0
        },
        acidState: isA2 && typeof ACID_SURGE_SYSTEM !== 'undefined' ? {
          state: ACID_SURGE_SYSTEM.state,
          timer: Math.round(ACID_SURGE_SYSTEM.timer * 10) / 10,
          currentY: Math.round(ACID_SURGE_SYSTEM.currentY),
          relCurrentY: Math.round((GROUND_Y - ACID_SURGE_SYSTEM.currentY) * 10) / 10
        } : null,
        zombieMode: isZombieModeActive(),
        a3State: (typeof window !== 'undefined' && typeof window.serializeArena3State === 'function') ? window.serializeArena3State() : null,
        a4State: (typeof window !== 'undefined' && typeof window.serializeArena4State === 'function') ? window.serializeArena4State() : null,
        a5Grid: (typeof window !== 'undefined' && typeof window.serializeArena5Grid === 'function') ? window.serializeArena5Grid() : null,
        hostProfile: {
          peerId: networkState.myId || 'host',
          slotIndex: 0,
          name: player?.name || 'Host',
          team: player?.team || 'CYAN',
          gender: normalizeGender(player?.gender || player?.customVisuals?.gender),
          classId: player?.currentClass?.id || 'STRIKER',
          rankId: getLocalPlayerRankInfo().rankId,
          rankXp: getPlayerXP()
        },
        clientSpawn: clientSpawnPayload
      });

      broadcastNetworkPacket({
        type: 'peer_joined',
        peerId: conn.peer,
        slotIndex: clientSlot,
        name: assignedName,
        team: assignedTeam
      }, conn.peer);

      for (const [otherPeerId] of clientConnections.entries()) {
        if (otherPeerId !== conn.peer) {
          const otherRp = remotePlayers.get(otherPeerId);
          if (otherRp) {
            try {
              conn.send({
                type: 'peer_joined',
                peerId: otherPeerId,
                slotIndex: otherRp.slotIndex,
                name: otherRp.name,
                team: otherRp.team,
                gender: normalizeGender(otherRp.gender || otherRp.customVisuals?.gender),
                classId: otherRp.currentClass?.id || otherRp.classId || 'STRIKER',
                rankId: otherRp.rankId || 'SZEREGOWY',
                rankXp: otherRp.rankXp || 0
              });
            } catch (_) {}
          }
        }
      }
    } else {
      updateUIStatus('connected', 'Po\u0142\u0105czono z Hostem gry');
      remotePlayer.active = true;
      remotePlayer.isDead = false;
      remotePlayer.hp = 100;
    }

    applyTeamVisuals(isHost);
    syncMpBotUI(getMpBotCount());
    refreshDeathmatchParticipants(player, getActiveBots(), getActiveRemotePlayers());

    startPingLoop();
    initHeartbeatWorker();
    if (heartbeatWorker) {
      try { heartbeatWorker.postMessage('start'); } catch (e) { }
    }
  });

  conn.on('data', (data) => {
    sessionMeta.lastReceivedDataTime = performance.now();
    if (!data) return;
    if (isHost) {
      data.senderId = conn.peer;
      if (data.type === 'p_state' || data.type === 'shoot' || data.type === 'deal_dmg' ||
          data.type === 'kill_event' || data.type === 'grenade_throw' || data.type === 'tomahawk_throw' ||
          data.type === 'chat_msg') {
        broadcastNetworkPacket(data, conn.peer);
      }
    }
    enqueueNetworkPacket(data, conn.peer);
  });

  conn.on('close', () => {
    console.warn('[P2P] WebRTC conn zamkniety dla:', conn.peer);
    if (isHost) {
      const leftRp = remotePlayers.get(conn.peer);
      clientConnections.delete(conn.peer);
      removeRemotePlayer(conn.peer);
      broadcastNetworkPacket({ type: 'peer_left', peerId: conn.peer });
      const totalBotsTarget = getTotalMpBotCount();
      applyHostBotFillOnPlayerLeft({
        botsArray: bots,
        getActiveBots,
        setBotCount,
        setBotEnabled,
        balanceBotClasses,
        botFillEnabled: totalBotsTarget > 0,
        targetBotCount: totalBotsTarget > 0 ? totalBotsTarget : 0,
        maxPlayers: MAX_MATCH_PLAYERS,
        humanCount: clientConnections.size + 1,
        mode: mpMatchConfig.mode || 'TEAMS',
        leftTeamHint: leftRp?.team || null,
        groundY: GROUND_Y,
        arena: getActiveArena(),
        localPlayer: player,
        remotePlayersList: getActiveRemotePlayers(),
        humanCombatants: [player, ...getActiveRemotePlayers()]
      });
      sendBotsState(getActiveBots(), { force: true });
      refreshDeathmatchParticipants(player, getActiveBots(), getActiveRemotePlayers());
      if (clientConnections.size > 0) {
        updateUIStatus('connected', `Mecz [${clientConnections.size + 1}/${MAX_MATCH_PLAYERS} graczy]`);
        return;
      }
    }
    if (document.hidden) {
      networkState.isConnected = false;
      return;
    }
    handleDisconnect(isHost ? 'Wszyscy gracze opu\u015Bcili pok\u00F3j.' : 'Po\u0142\u0105czenie zosta\u0142o zamkni\u0119te przez hosta.');
  });

  conn.on('error', (err) => {
    console.warn('[P2P] Connection error:', err);
    if (isHost) {
      clientConnections.delete(conn.peer);
      removeRemotePlayer(conn.peer);
    }
    if (!document.hidden && (!isHost || clientConnections.size === 0)) {
      handleDisconnect('B\u0142\u0105d transmisji danych WebRTC.');
    }
  });
}

export function hostRoom() {
  if (typeof Peer === 'undefined') {
    alert('Biblioteka PeerJS nie zosta\u0142a za\u0142adowana. Sprawd\u017A po\u0142\u0105czenie internetowe.');
    return;
  }

  disconnectNetwork();

  updateUIStatus('hosting', 'Rejestracja pokoju...');
  const shortId = 'kih-' + Math.random().toString(36).substring(2, 6);
  savedSession.isHost = true;
  savedSession.roomId = shortId;
  savedSession.targetJoinId = null;

  try {
    const peer = new Peer(shortId, PEER_CONFIG);
    networkState.peer = peer;
    networkState.isHost = true;

    peer.on('open', (id) => {
      networkState.roomId = id;
      savedSession.roomId = id;
      updateUIStatus('hosting', `Oczekiwanie na gracza... Kod: ${id}`);
      displayHostRoomCode(id);
    });

    peer.on('disconnected', () => {
      console.warn('[P2P] Host peer rozlaczony z serwerem sygnalizacyjnym, ponawianie...');
      if (networkState.peer && !networkState.peer.destroyed) {
        try { networkState.peer.reconnect(); } catch (e) { }
      }
    });

    peer.on('connection', (conn) => {
      setupConnection(conn, true);
    });

    peer.on('error', (err) => {
      console.warn('[P2P] Peer host error:', err);
      if (err.type === 'unavailable-id') {
        const autoPeer = new Peer(PEER_CONFIG);
        networkState.peer = autoPeer;
        autoPeer.on('open', (id) => {
          networkState.roomId = id;
          savedSession.roomId = id;
          updateUIStatus('hosting', `Oczekiwanie na gracza... Kod: ${id}`);
          displayHostRoomCode(id);
        });
        autoPeer.on('disconnected', () => {
          if (networkState.peer && !networkState.peer.destroyed) {
            try { networkState.peer.reconnect(); } catch (e) { }
          }
        });
        autoPeer.on('connection', (c) => setupConnection(c, true));
      } else {
        updateUIStatus('disconnected', `B\u0142\u0105d: ${err.message || err.type}`);
      }
    });
  } catch (err) {
    updateUIStatus('disconnected', 'Nie uda\u0142o si\u0119 utworzy\u0107 pokoju.');
  }
}

export function joinRoom(targetId, isAutoReconnect = false) {
  if (!targetId || targetId.trim() === '') {
    if (!isAutoReconnect) alert('Wpisz prawid\u0142owy kod pokoju!');
    return;
  }
  if (typeof Peer === 'undefined') {
    if (!isAutoReconnect) alert('Biblioteka PeerJS nie zosta\u0142a za\u0142adowana. Sprawd\u017A po\u0142\u0105czenie internetowe.');
    return;
  }

  targetId = targetId.trim().toLowerCase();
  savedSession.isHost = false;
  savedSession.targetJoinId = targetId;

  if (!isAutoReconnect) {
    disconnectNetwork();
    savedSession.targetJoinId = targetId;
  } else {
    stopPingLoop();
    if (networkState.conn) {
      try { networkState.conn.close(); } catch (e) { }
      networkState.conn = null;
    }
    if (networkState.peer) {
      try { networkState.peer.destroy(); } catch (e) { }
      networkState.peer = null;
    }
    networkState.isConnected = false;
  }

  updateUIStatus('connecting', isAutoReconnect ? `Wznawianie gry z ${targetId}...` : `\u0141\u0105czenie z ${targetId}...`);

  try {
    const peer = new Peer(PEER_CONFIG);
    networkState.peer = peer;
    networkState.isHost = false;

    peer.on('open', () => {
      const conn = peer.connect(targetId, {
        reliable: true
      });
      setupConnection(conn, false);
    });

    peer.on('disconnected', () => {
      console.warn('[P2P] Client peer rozlaczony z serwerem sygnalizacyjnym, ponawianie...');
      if (networkState.peer && !networkState.peer.destroyed) {
        try { networkState.peer.reconnect(); } catch (e) { }
      }
    });

    peer.on('error', (err) => {
      console.warn('[P2P] Peer join error:', err);
      if (!isAutoReconnect || savedSession.reconnectAttempts >= 3) {
        updateUIStatus('disconnected', `Nie mo\u017Cna po\u0142\u0105czy\u0107 z ${targetId}. Sprawd\u017A kod pokoju.`);
        savedSession.reconnecting = false;
      }
    });
  } catch (err) {
    updateUIStatus('disconnected', 'B\u0142\u0105d tworzenia klienta P2P.');
    savedSession.reconnecting = false;
  }
}

export function disconnectNetwork() {
  stopPingLoop();
  if (heartbeatWorker) {
    try { heartbeatWorker.postMessage('stop'); } catch (e) { }
  }

  cancelDedicatedMatchmaking();

  for (const conn of clientConnections.values()) {
    try { conn.close(); } catch (_) {}
  }
  clientConnections.clear();

  savedSession.roomId = null;
  savedSession.targetJoinId = null;
  savedSession.reconnecting = false;
  savedSession.reconnectAttempts = 0;

  if (networkState.conn) {
    try { networkState.conn.close(); } catch (e) { }
    networkState.conn = null;
  }
  if (networkState.peer) {
    try { networkState.peer.destroy(); } catch (e) { }
    networkState.peer = null;
  }

  networkState.isConnected = false;
  networkState.isHost = false;
  networkState.roomId = null;
  networkState.ping = 0;

  clearAllRemotePlayers();
  clearNetworkQueue();

  const spCount = getStoredSinglePlayerBotCount();
  setBotEnabled(getStoredBotEnabled(), { skipStorage: true });
  setBotCount(spCount);
  balanceBotClasses(player, getActiveBots());
  refreshDeathmatchParticipants(player, getActiveBots(), getActiveRemotePlayers());
  syncMpBotUI(getMpBotCount());

  updateUIStatus('disconnected', 'Roz\u0142\u0105czono / Offline');
}

function handleDisconnect(reason) {
  stopPingLoop();
  if (heartbeatWorker) {
    try { heartbeatWorker.postMessage('stop'); } catch (e) { }
  }

  for (const conn of clientConnections.values()) {
    try { conn.close(); } catch (_) {}
  }
  clientConnections.clear();

  networkState.isConnected = false;
  networkState.isHost = false;
  clearAllRemotePlayers();
  clearNetworkQueue();

  const spCount = getStoredSinglePlayerBotCount();
  setBotEnabled(getStoredBotEnabled(), { skipStorage: true });
  setBotCount(spCount);
  balanceBotClasses(player, getActiveBots());
  refreshDeathmatchParticipants(player, getActiveBots(), getActiveRemotePlayers());
  syncMpBotUI(getMpBotCount());

  updateUIStatus('disconnected', reason || 'Roz\u0142\u0105czono');
}
