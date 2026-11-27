// =============================================================================
// SERVER/INDEX.JS - DEDYKOWANY SERWER MATCHMAKINGU I SYNCHRONIZACJI
// Architektura: Node.js WebSocket (ws) + HTTP Healthcheck
// Standard: Zero emojis, limit do 6 graczy na mecz (3v3 / 6 FFA), 60 Hz relay
// =============================================================================

import http from 'node:http';
import { WebSocketServer, WebSocket } from 'ws';

const PORT = process.env.PORT || 3000;
const MAX_PLAYERS_PER_MATCH = 6;
const DROPPABLE_RELAY_TYPES = new Set(['p_state', 'bots_state', 'b_state', 'zombies_state']);
const SERVER_DROPPABLE_BUFFER_THRESHOLD = 2048;
const HEARTBEAT_INTERVAL_MS = 15000;

// Rejestr aktywnych pokojow meczowych: key = roomId, value = Room
const rooms = new Map();
let nextRoomSeq = 1;

/**
 * Normalizuje identyfikatory aren ('arena-2', 'ARENA_2', itp.) do kanonicznej postaci serwerowej
 */
function normalizeServerArenaId(rawId) {
  if (!rawId) return 'ARENA_2';
  const cleaned = String(rawId).trim().toLowerCase().replace(/[-_]/g, '');
  if (
    cleaned === '3' || cleaned === 'arena3' || cleaned === 'foundry' ||
    cleaned === 'jungle' || cleaned === 'junglearena' || cleaned === 'dzungla' ||
    cleaned === 'militarnadzungla' || cleaned === 'aerorefinery' || cleaned === 'skydistrict'
  ) {
    return 'ARENA_3';
  }
  if (
    cleaned === '4' || cleaned === 'arena4' || cleaned === 'obsidian' ||
    cleaned === 'caldera' || cleaned === 'obsidiancaldera' || cleaned === 'krater' ||
    cleaned === 'wulkan' || cleaned === 'magma' || cleaned === 'ares' ||
    cleaned === 'spacestation' || cleaned === 'armoredtrain' || cleaned === 'train'
  ) {
    return 'ARENA_4';
  }
  if (
    cleaned === '5' || cleaned === 'arena5' || cleaned === 'prefab' ||
    cleaned === 'prefabtower' || cleaned === 'prefabrykator' || cleaned === 'tetris' ||
    cleaned === 'tower' || cleaned === 'sektor5' || cleaned === 'sektor05' || cleaned === 'sector05'
  ) {
    return 'ARENA_5';
  }
  return 'ARENA_2';
}

/**
 * Usuwa z pokoju nieaktywne / zamkniete polaczenia, zeby martwe gniazda nie blokowaly slotow
 */
function pruneDeadSockets() {
  for (const [roomId, r] of rooms.entries()) {
    let removedAny = false;
    let removedHost = false;
    for (const [sId, p] of r.players.entries()) {
      if (!p.ws || p.ws.readyState !== WebSocket.OPEN) {
        if (p.isHost) removedHost = true;
        r.players.delete(sId);
        removedAny = true;
      }
    }
    if (r.count === 0) {
      rooms.delete(roomId);
      continue;
    }
    if (removedAny) {
      let newHostId = null;
      if (removedHost) {
        const nextHost = r.players.values().next().value;
        if (nextHost) {
          nextHost.isHost = true;
          newHostId = nextHost.id;
        }
      }
      const botFill = r.computeBotFillAllocation();
      r.broadcast({
        type: 'PLAYER_LEFT',
        senderId: null,
        newHostId,
        playersCount: r.count,
        maxPlayers: MAX_PLAYERS_PER_MATCH,
        botCount: botFill.totalBots,
        botTeams: botFill.botTeams
      });
    }
  }
}

/**
 * Struktura pokoju meczowego dla maksymalnie 6 graczy
 */
class GameRoom {
  constructor(id, arenaId = 'ARENA_2', mode = 'TEAMS') {
    this.id = id;
    this.arenaId = normalizeServerArenaId(arenaId);
    this.mode = mode;
    this.maxPlayers = MAX_PLAYERS_PER_MATCH;
    this.players = new Map(); // key = socketId, value = PlayerEntry
    this.created = Date.now();
    this.status = 'LOBBY'; // 'LOBBY', 'PLAYING', 'CLOSED'
    this.botCount = 0;
    this.zombieMode = false;
  }

  get isFull() {
    return this.players.size >= this.maxPlayers;
  }

  get count() {
    return this.players.size;
  }

  findAvailableSlot() {
    const occupied = new Set();
    for (const p of this.players.values()) {
      occupied.add(p.slotIndex);
    }
    for (let slot = 0; slot < this.maxPlayers; slot++) {
      if (!occupied.has(slot)) return slot;
    }
    return -1;
  }

  findBalancedSlot(mode = 'TEAMS') {
    if (mode === 'FFA') return this.findAvailableSlot();
    const occupied = new Set();
    let cyanCount = 0;
    let orangeCount = 0;
    for (const p of this.players.values()) {
      occupied.add(p.slotIndex);
      if (p.team === 'ORANGE' || p.slotIndex >= 3) orangeCount++;
      else cyanCount++;
    }
    const preferredOrder = (cyanCount <= orangeCount) ? [0, 1, 2, 3, 4, 5] : [3, 4, 5, 0, 1, 2];
    for (const slot of preferredOrder) {
      if (!occupied.has(slot)) return slot;
    }
    return -1;
  }

  broadcast(messageObj, excludeSocketId = null) {
    const raw = JSON.stringify(messageObj);
    const isDroppable = DROPPABLE_RELAY_TYPES.has(messageObj?.type);
    for (const [sId, p] of this.players.entries()) {
      if (sId !== excludeSocketId && p.ws.readyState === WebSocket.OPEN) {
        if (isDroppable && p.ws.bufferedAmount > SERVER_DROPPABLE_BUFFER_THRESHOLD) {
          continue;
        }
        try {
          p.ws.send(raw);
        } catch (_) {}
      }
    }
  }

  getPlayersSummary() {
    const list = [];
    for (const p of this.players.values()) {
      list.push({
        id: p.id,
        slotIndex: p.slotIndex,
        name: p.name,
        team: p.team,
        classId: p.classId,
        isHost: p.isHost,
        customVisuals: p.customVisuals || null
      });
    }
    return list;
  }

  /**
   * Oblicza liczbe oraz przydzial druzynowy botow uzupelniajacych braki graczy (backfill do 6 miejsc)
   */
  computeBotFillAllocation() {
    const humanCount = this.players.size;
    if (this.mode === 'FFA') {
      const totalBots = Math.max(0, this.maxPlayers - humanCount);
      const botTeams = Array.from({ length: totalBots }, (_, i) => `FFA_BOT_${i + 1}`);
      this.botCount = totalBots;
      return { totalBots, botTeams };
    }

    let cyanHumans = 0;
    let orangeHumans = 0;
    for (const p of this.players.values()) {
      if (p.team === 'ORANGE' || p.slotIndex >= 3) orangeHumans++;
      else cyanHumans++;
    }
    const perTeamTarget = Math.max(1, Math.floor(this.maxPlayers / 2));
    const botsCyan = Math.max(0, perTeamTarget - cyanHumans);
    const botsOrange = Math.max(0, perTeamTarget - orangeHumans);
    const botTeams = [
      ...Array.from({ length: botsCyan }, () => 'CYAN'),
      ...Array.from({ length: botsOrange }, () => 'ORANGE')
    ];
    this.botCount = botTeams.length;
    return { totalBots: botTeams.length, botTeams };
  }
}

// -----------------------------------------------------------------------------
// SERWER HTTP (Healthcheck dla platform hostingowych Render / Fly / Railway)
// -----------------------------------------------------------------------------
const server = http.createServer((req, res) => {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, OPTIONS');
  res.setHeader('Content-Type', 'application/json');

  if (req.method === 'OPTIONS') {
    res.writeHead(200);
    res.end();
    return;
  }

  let totalActivePlayers = 0;
  const roomSummaries = [];
  for (const r of rooms.values()) {
    totalActivePlayers += r.count;
    roomSummaries.push({
      id: r.id,
      arenaId: r.arenaId,
      mode: r.mode,
      players: `${r.count}/${r.maxPlayers}`,
      status: r.status
    });
  }

  res.writeHead(200);
  res.end(JSON.stringify({
    service: 'keep-it-high-matchmaker',
    status: 'online',
    maxPlayersPerMatch: MAX_PLAYERS_PER_MATCH,
    totalPlayersOnline: totalActivePlayers,
    activeRoomsCount: rooms.size,
    rooms: roomSummaries
  }, null, 2));
});

// -----------------------------------------------------------------------------
// SERWER WEBSOCKET (Obsluga komunikacji w czasie rzeczywistym)
// -----------------------------------------------------------------------------
const wss = new WebSocketServer({ server });

const heartbeatInterval = setInterval(() => {
  for (const client of wss.clients) {
    if (client.isAlive === false) {
      try { client.terminate(); } catch (_) {}
      continue;
    }
    client.isAlive = false;
    try { client.ping(); } catch (_) {}
  }
}, HEARTBEAT_INTERVAL_MS);
if (typeof heartbeatInterval.unref === 'function') {
  heartbeatInterval.unref();
}
wss.on('close', () => clearInterval(heartbeatInterval));

wss.on('connection', (ws) => {
  const socketId = 'p_' + Math.random().toString(36).substring(2, 9);
  ws.isAlive = true;
  ws.on('pong', () => { ws.isAlive = true; });

  let currentRoom = null;
  let currentSlot = -1;

  ws.on('message', (raw) => {
    ws.isAlive = true;
    let msg;
    try {
      msg = JSON.parse(raw);
    } catch (_) {
      return;
    }

    if (!msg || !msg.type) return;

    switch (msg.type) {
      // 1. ZADANIE DOSTEPNEGO MECZU (MATCHMAKING)
      case 'MATCHMAKE': {
        if (currentRoom) {
          cleanupPlayer();
        }
        pruneDeadSockets();

        const preferredArena = normalizeServerArenaId(msg.preferredArena || 'ARENA_2');
        const mode = msg.mode === 'FFA' ? 'FFA' : 'TEAMS';
        const requestedRoomId = (typeof msg.roomId === 'string' && msg.roomId.trim()) ? msg.roomId.trim() : null;
        const playerName = (typeof msg.name === 'string' && msg.name.trim().length > 0)
          ? msg.name.trim().substring(0, 20)
          : `Gracz ${Math.floor(Math.random() * 900 + 100)}`;
        const classId = msg.classId || 'STRIKER';

        // Szukaj otwartego pokoju z wolnym miejscem (< 6 graczy)
        let room = null;
        if (requestedRoomId && rooms.has(requestedRoomId)) {
          const candidate = rooms.get(requestedRoomId);
          if (candidate && !candidate.isFull && candidate.status !== 'CLOSED') {
            room = candidate;
          }
        }
        // Priorytet 1: ten sam tryb + ta sama znormalizowana arena (najpierw pokoje z aktywnymi graczami)
        if (!room) {
          for (const r of rooms.values()) {
            if (r.mode === mode && normalizeServerArenaId(r.arenaId) === preferredArena && !r.isFull && r.status !== 'CLOSED' && r.count > 0) {
              room = r;
              break;
            }
          }
        }
        // Priorytet 2: ten sam tryb (dowolna arena, aktywne pokoje)
        if (!room) {
          for (const r of rooms.values()) {
            if (r.mode === mode && !r.isFull && r.status !== 'CLOSED' && r.count > 0) {
              room = r;
              break;
            }
          }
        }
        // Priorytet 3: dowolny otwarty pokoj z graczami (zapobiega rozdzieleniu znajomych przy roznym TDM/FFA)
        if (!room) {
          for (const r of rooms.values()) {
            if (!r.isFull && r.status !== 'CLOSED' && r.count > 0) {
              room = r;
              break;
            }
          }
        }
        // Priorytet 4: dowolny otwarty pokoj
        if (!room) {
          for (const r of rooms.values()) {
            if (!r.isFull && r.status !== 'CLOSED') {
              room = r;
              break;
            }
          }
        }

        // Jesli brak otwartego pokoju -> utworz nowy z limitem max 6 graczy
        if (!room) {
          const roomId = `match_${nextRoomSeq++}`;
          room = new GameRoom(roomId, preferredArena, mode);
          if (msg.zombieMode !== undefined) {
            room.zombieMode = !!msg.zombieMode;
          }
          rooms.set(roomId, room);
        } else if (msg.zombieMode !== undefined && room.count === 0) {
          room.zombieMode = !!msg.zombieMode;
        }

        const effectiveMode = room.mode || mode;
        const slotIndex = room.findBalancedSlot(effectiveMode);
        if (slotIndex === -1) {
          ws.send(JSON.stringify({
            type: 'ROOM_FULL',
            message: 'Pokoj zostal zapelniony. Sprobuj ponownie.'
          }));
          return;
        }

        const isHost = (room.count === 0);
        // Sloty 0, 1, 2 to Team Alpha (CYAN), Sloty 3, 4, 5 to Team Beta (ORANGE)
        const team = (effectiveMode === 'FFA')
          ? `FFA_${slotIndex + 1}`
          : (slotIndex < 3 ? 'CYAN' : 'ORANGE');

        const playerEntry = {
          id: socketId,
          ws,
          slotIndex,
          name: playerName,
          team,
          classId,
          isHost,
          customVisuals: msg.customVisuals || null
        };

        room.players.set(socketId, playerEntry);
        currentRoom = room;
        currentSlot = slotIndex;
        const botFill = room.computeBotFillAllocation();

        // Potwierdzenie dolaczenia do pokoju
        ws.send(JSON.stringify({
          type: 'MATCH_JOINED',
          yourId: socketId,
          roomId: room.id,
          slotIndex,
          team,
          isHost,
          arenaId: room.arenaId,
          mode: room.mode,
          maxPlayers: MAX_PLAYERS_PER_MATCH,
          playersCount: room.count,
          players: room.getPlayersSummary(),
          botCount: botFill.totalBots,
          botTeams: botFill.botTeams,
          zombieMode: !!room.zombieMode
        }));

        // Powiadomienie pozostalych graczy w pokoju
        room.broadcast({
          type: 'PLAYER_JOINED',
          player: {
            id: socketId,
            slotIndex,
            name: playerName,
            team,
            classId,
            isHost,
            customVisuals: msg.customVisuals || null
          },
          playersCount: room.count,
          maxPlayers: MAX_PLAYERS_PER_MATCH,
          botCount: botFill.totalBots,
          botTeams: botFill.botTeams,
          zombieMode: !!room.zombieMode
        }, socketId);

        // Jesli pokoj osiagnal 6/6 graczy -> oznacz jako pelny i uruchom natychmiastowy start
        if (room.isFull) {
          room.broadcast({
            type: 'ROOM_STATUS',
            status: 'FULL',
            message: 'Pelny sklad (6/6 graczy)! Mecz gotowy do walki.'
          });
        }
        break;
      }

      // 2. TRANSMISJA STANU POSTACI (P_STATE RELAY)
      case 'p_state': {
        if (!currentRoom) return;
        currentRoom.broadcast({
          ...msg,
          senderId: socketId,
          slotIndex: currentSlot,
          serverTs: Date.now()
        }, socketId);
        break;
      }

      // 3. WYSTRZAL Z BRONI (SHOOT / SHOOT EVENT)
      case 'shoot':
      case 'shoot_event': {
        if (!currentRoom) return;
        currentRoom.broadcast({
          ...msg,
          senderId: socketId,
          slotIndex: currentSlot
        }, socketId);
        break;
      }

      // 4. OBRAZENIA / TRAFIENIE (DAMAGE EVENT)
      case 'deal_dmg': {
        if (!currentRoom) return;
        currentRoom.broadcast({
          ...msg,
          senderId: socketId,
          slotIndex: currentSlot
        }, socketId);
        break;
      }

      // 5. ELIMINACJA / ZGON (KILL EVENT)
      case 'kill_event':
      case 'killstreak_event': {
        if (!currentRoom) return;
        currentRoom.broadcast({
          ...msg,
          senderId: socketId,
          slotIndex: currentSlot
        }, socketId);
        break;
      }

      // 6. RZUT GRANATEM LUB TOPORKIEM
      case 'grenade_throw':
      case 'tomahawk_throw': {
        if (!currentRoom) return;
        currentRoom.broadcast({
          ...msg,
          senderId: socketId,
          slotIndex: currentSlot
        }, socketId);
        break;
      }

      // 7. SYNCHRONIZACJA AREN, KLOCKOW TETRISA, BOTOW I PILKI
      case 'a5_crane_drop':
      case 'a5_grid_sync':
      case 'a3_block_break':
      case 'a3_pylon_destroy':
      case 'a3_sync':
      case 'a4_geyser_sync':
      case 'a4_sync':
      case 'arena_sync':
      case 'deathmatch_sync':
      case 'dm_sync':
      case 'acid_sync':
      case 'bots_state':
      case 'bot_shoot':
      case 'zombies_state':
      case 'zombie_sync':
      case 'start_game': {
        if (!currentRoom) return;
        if (msg.type === 'start_game') {
          currentRoom.status = 'PLAYING';
          if (msg.arenaId) currentRoom.arenaId = normalizeServerArenaId(msg.arenaId);
          if (typeof msg.zombieMode === 'boolean') currentRoom.zombieMode = msg.zombieMode;
        }
        currentRoom.broadcast({
          ...msg,
          arenaId: currentRoom.arenaId,
          senderId: socketId,
          slotIndex: currentSlot
        }, socketId);
        break;
      }

      // 7b. SYNCHRONIZACJA ZMIANY ARENY W POKOJU
      case 'arena_sw': {
        if (!currentRoom) return;
        if (msg.arenaId) {
          currentRoom.arenaId = normalizeServerArenaId(msg.arenaId);
        }
        if (typeof msg.zombieMode === 'boolean') {
          currentRoom.zombieMode = msg.zombieMode;
        }
        currentRoom.broadcast({
          ...msg,
          arenaId: currentRoom.arenaId,
          senderId: socketId,
          slotIndex: currentSlot
        }, socketId);
        break;
      }

      // 7c. PRZELACZNIK TRYBU ZOMBIE
      case 'zombie_toggle': {
        if (!currentRoom) return;
        if (typeof msg.zombieMode === 'boolean') {
          currentRoom.zombieMode = msg.zombieMode;
        }
        currentRoom.broadcast({
          ...msg,
          senderId: socketId,
          slotIndex: currentSlot
        }, socketId);
        break;
      }

      // 8. SYNCHRONIZACJA LICZNIKA BOTOW W MECZU
      case 'mp_bot_count': {
        if (!currentRoom) return;
        if (typeof msg.count === 'number') {
          currentRoom.botCount = msg.count;
        }
        currentRoom.broadcast(msg, socketId);
        break;
      }

      // 9. CZAT TEKSTOWY W GRZE
      case 'chat_message':
      case 'chat_msg': {
        if (!currentRoom) return;
        currentRoom.broadcast({
          type: 'chat_message',
          sender: msg.sender || `Gracz ${currentSlot + 1}`,
          senderId: socketId,
          senderSlot: currentSlot,
          color: msg.color || null,
          text: msg.text || ''
        }, socketId);
        break;
      }

      // 10. PING / PONG
      case 'ping': {
        ws.send(JSON.stringify({ type: 'pong', time: msg.time }));
        break;
      }

      // 11. OPUSZCZENIE MECZU
      case 'LEAVE_MATCH': {
        cleanupPlayer();
        break;
      }

      // 12. DOMYSLNY RELAY DLA POZOSTALYCH PAKIETOW GRY
      default: {
        if (currentRoom) {
          const payload = (msg && typeof msg === 'object')
            ? { ...msg, senderId: socketId, slotIndex: currentSlot }
            : msg;
          currentRoom.broadcast(payload, socketId);
        }
        break;
      }
    }
  });

  function cleanupPlayer() {
    if (currentRoom) {
      const leavingPlayer = currentRoom.players.get(socketId);
      const wasHost = !!leavingPlayer?.isHost;
      currentRoom.players.delete(socketId);

      let newHostId = null;
      if (wasHost && currentRoom.count > 0) {
        const nextHost = currentRoom.players.values().next().value;
        if (nextHost) {
          nextHost.isHost = true;
          newHostId = nextHost.id;
        }
      }

      const botFill = currentRoom.computeBotFillAllocation();
      currentRoom.broadcast({
        type: 'PLAYER_LEFT',
        senderId: socketId,
        slotIndex: currentSlot,
        newHostId,
        playersCount: currentRoom.count,
        maxPlayers: MAX_PLAYERS_PER_MATCH,
        botCount: botFill.totalBots,
        botTeams: botFill.botTeams
      });

      if (currentRoom.count === 0) {
        rooms.delete(currentRoom.id);
      }
      currentRoom = null;
      currentSlot = -1;
    }
  }

  ws.on('close', cleanupPlayer);
  ws.on('error', cleanupPlayer);
});

server.listen(PORT, () => {
  console.log(`[DEDYKOWANY SERWER] Matchmaker Keep-it-high nasluchuje na porcie ${PORT}`);
  console.log(`[DEDYKOWANY SERWER] Limit graczy na mecz: ${MAX_PLAYERS_PER_MATCH} (3v3 / 6 FFA)`);
});
