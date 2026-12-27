// =============================================================================
// SERVER/INDEX.JS - DEDYKOWANY SERWER MATCHMAKINGU, POKOJOW I SYNCHRONIZACJI
// Architektura: Node.js WebSocket (ws) + HTTP Healthcheck
// Standard: Zero emojis, limit do 6 graczy na mecz (3v3 / 6 FFA), 60 Hz relay
// =============================================================================

import http from 'node:http';
import { WebSocketServer, WebSocket } from 'ws';
import { normalizeGameMode } from './gameModes.js';

const PORT = process.env.PORT || 3000;
const MAX_PLAYERS_PER_MATCH = 6;
const MAX_PLAYERS_CTF = 10;
const DROPPABLE_RELAY_TYPES = new Set(['p_state', 'bots_state', 'b_state']);
const SERVER_DROPPABLE_BUFFER_THRESHOLD = 2048;
const HEARTBEAT_INTERVAL_MS = 15000;

const ROOM_CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const ROOM_CODE_LENGTH = 5;
const OPEN_ROOM_BOT_DIFFICULTY = 'medium';

function normalizeServerBotDifficulty(raw) {
  if (raw === 1 || raw === '1' || raw === 'easy' || raw === 'latwy' || raw === 'rekrut') return 'easy';
  if (raw === 3 || raw === '3' || raw === 'hard' || raw === 'trudny' || raw === 'veteran' || raw === 'elita') return 'hard';
  return OPEN_ROOM_BOT_DIFFICULTY;
}

function normalizeServerGender(raw, customVisuals = null) {
  const candidate = (raw !== undefined && raw !== null && String(raw).trim() !== '')
    ? raw
    : (customVisuals && typeof customVisuals === 'object' ? customVisuals.gender : null);
  return String(candidate || '').trim().toLowerCase() === 'female' ? 'female' : 'male';
}

function resolveEffectiveRoomBotDifficulty(visibility, requestedDiff) {
  if (visibility !== 'private') return OPEN_ROOM_BOT_DIFFICULTY;
  return normalizeServerBotDifficulty(requestedDiff);
}

// Rejestr aktywnych pokojow meczowych: key = code (5 znakow), value = GameRoom
const rooms = new Map();
// Kolejka graczy oczekujacych na otwarty pokój w Szybkim meczu (okno 3-5s)
const searchingQueue = new Map();
let nextRoomSeq = 1;

/**
 * Normalizuje kod pokoju do wielkich liter bez bialych znakow
 */
function normalizeRoomCode(raw) {
  return String(raw || '').trim().toUpperCase();
}

/**
 * Generuje unikalny 5-znakowy kod pokoju bez mylacych znakow (0/O/1/I)
 */
function generateUniqueRoomCode() {
  for (let attempt = 0; attempt < 120; attempt++) {
    let code = '';
    for (let i = 0; i < ROOM_CODE_LENGTH; i++) {
      code += ROOM_CODE_ALPHABET[Math.floor(Math.random() * ROOM_CODE_ALPHABET.length)];
    }
    if (!rooms.has(code)) return code;
  }
  return `R${(nextRoomSeq++).toString(36).toUpperCase().padStart(4, '0')}`;
}

/**
 * Normalizuje identyfikatory aren ('arena-2', 'ARENA_2', itp.) do kanonicznej postaci serwerowej
 */
function normalizeServerArenaId(rawId) {
  if (!rawId) return 'ARENA_2';
  const cleaned = String(rawId).trim().toLowerCase().replace(/[-_]/g, '');
  if (
    cleaned === '1' || cleaned === 'arena1' || cleaned === 'hallelujah' ||
    cleaned === 'hallelujahmountains' || cleaned === 'goryalleluja' || cleaned === 'alleluja'
  ) {
    return 'ARENA_1';
  }
  if (
    cleaned === '3' || cleaned === 'arena3' || cleaned === 'foundry' ||
    cleaned === 'jungle' || cleaned === 'junglearena' || cleaned === 'dzungla' ||
    cleaned === 'militarnadzungla' || cleaned === 'aerorefinery' || cleaned === 'skydistrict'
  ) {
    return 'ARENA_3';
  }
  if (
    cleaned === '5' || cleaned === 'arena5' || cleaned === 'prefab' ||
    cleaned === 'prefabtower' || cleaned === 'prefabrykator' || cleaned === 'tetris' ||
    cleaned === 'tower' || cleaned === 'sektor5' || cleaned === 'sektor05' || cleaned === 'sector05'
  ) {
    return 'ARENA_5';
  }
  if (
    cleaned === '4' || cleaned === 'arena4' || cleaned === 'arena4canyondam' ||
    cleaned === '6' || cleaned === 'arena6' || cleaned === 'arena6canyondam' ||
    cleaned === 'canyondam' || cleaned === 'canyon' || cleaned === 'zaporakanionu' ||
    cleaned === 'zapora' || cleaned === 'kanion' || cleaned === 'sektor4' ||
    cleaned === 'sektor04' || cleaned === 'sector4' || cleaned === 'sector04' ||
    cleaned === 'sektor6' || cleaned === 'sektor06' || cleaned === 'sector6' || cleaned === 'sector06'
  ) {
    return 'ARENA_4';
  }
  return 'ARENA_2';
}

/**
 * Usuwa nieaktywne / zamkniete gniazda z kolejki szukania oraz z pokojow (eliminuje pokoje-duchy)
 */
function pruneDeadSockets() {
  for (const [sId, entry] of searchingQueue.entries()) {
    if (!entry.ws || entry.ws.readyState !== WebSocket.OPEN) {
      searchingQueue.delete(sId);
    }
  }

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
      r.status = 'CLOSED';
      rooms.delete(roomId);
      continue;
    }
    if (removedAny) {
      let newHostId = null;
      if (removedHost) {
        const nextHost = r.players.values().next().value;
        if (nextHost) {
          nextHost.isHost = true;
          r.hostId = nextHost.id;
          r.lastHostStateAt = Date.now();
          newHostId = nextHost.id;
        }
      }
      const botFill = r.computeBotFillAllocation();
      r.broadcast({
        type: 'PLAYER_LEFT',
        senderId: null,
        newHostId,
        playersCount: r.count,
        maxPlayers: r.maxPlayers,
        botCount: botFill.totalBots,
        botTeams: botFill.botTeams,
        botFillEnabled: r.botFillEnabled,
        targetBotCount: r.targetBotCount,
        inProgress: r.inProgress
      });
    }
  }
}

/**
 * Struktura pokoju meczowego dla maksymalnie 6 graczy
 */
class GameRoom {
  constructor(id, arenaId = 'ARENA_2', mode = 'TEAMS', options = {}) {
    this.id = id;
    this.code = id;
    this.arenaId = normalizeServerArenaId(arenaId);
    this.gameMode = normalizeGameMode(options.gameMode || mode);
    this.mode = (this.gameMode === 'ffa') ? 'FFA' : (this.gameMode === 'ctf' ? 'CTF' : 'TEAMS');
    this.visibility = (options.visibility === 'private') ? 'private' : 'open';
    this.privateBotDifficulty = normalizeServerBotDifficulty(options.botDifficulty);
    this.botDifficulty = resolveEffectiveRoomBotDifficulty(this.visibility, options.botDifficulty);
    this.inProgress = !!options.inProgress;
    this.status = this.inProgress ? 'PLAYING' : 'LOBBY';
    const modeCap = (this.gameMode === 'ctf') ? MAX_PLAYERS_CTF : MAX_PLAYERS_PER_MATCH;
    this.maxPlayers = Math.max(2, Math.min(modeCap, parseInt(options.maxPlayers, 10) || modeCap));
    this.players = new Map(); // key = socketId, value = PlayerEntry
    this.hostId = null;
    this.created = Date.now();
    this.lastHostStateAt = 0;
    this.botFillEnabled = (options.botFillEnabled !== undefined) ? !!options.botFillEnabled : true;
    const hasExplicitTargetBots = (typeof options.targetBotCount === 'number' && !Number.isNaN(options.targetBotCount));
    this.targetBotCount = hasExplicitTargetBots
      ? Math.max(0, Math.min(this.maxPlayers, Math.round(options.targetBotCount)))
      : null;
    this.targetTotalParticipants = hasExplicitTargetBots
      ? Math.min(this.maxPlayers, 1 + this.targetBotCount)
      : this.maxPlayers;
    this.botCount = 0;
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
    const halfCap = Math.max(1, Math.floor(this.maxPlayers / 2));
    const occupied = new Set();
    let cyanCount = 0;
    let orangeCount = 0;
    for (const p of this.players.values()) {
      occupied.add(p.slotIndex);
      if (p.team === 'ORANGE' || p.slotIndex >= halfCap) orangeCount++;
      else cyanCount++;
    }
    const cyanSlots = [];
    const orangeSlots = [];
    for (let s = 0; s < this.maxPlayers; s++) {
      if (s < halfCap) cyanSlots.push(s);
      else orangeSlots.push(s);
    }
    const preferredOrder = (cyanCount <= orangeCount) ? [...cyanSlots, ...orangeSlots] : [...orangeSlots, ...cyanSlots];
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
        gender: normalizeServerGender(p.gender, p.customVisuals),
        classId: p.classId,
        rankId: p.rankId || 'SZEREGOWY',
        rankXp: (typeof p.rankXp === 'number' && Number.isFinite(p.rankXp)) ? p.rankXp : 0,
        isHost: p.isHost,
        pingMs: (typeof p.pingMs === 'number' && Number.isFinite(p.pingMs)) ? p.pingMs : null,
        customVisuals: p.customVisuals || null
      });
    }
    return list;
  }

  /**
   * Oblicza liczbe oraz przydzial druzynowy botow uzupelniajacych braki graczy (backfill)
   */
  computeBotFillAllocation() {
    if (!this.botFillEnabled) {
      this.botCount = 0;
      return { totalBots: 0, botTeams: [] };
    }

    const humanCount = this.players.size;

    // Tryb z jawna docelowa liczba botow z konfiguracji pokoju
    if (this.targetBotCount !== null) {
      const desiredTotal = (this.targetBotCount <= 0)
        ? 0
        : Math.max(0, Math.min(this.targetBotCount, this.targetTotalParticipants - humanCount));
      if (this.mode === 'FFA') {
        const botTeams = Array.from({ length: desiredTotal }, (_, i) => `FFA_BOT_${i + 1}`);
        this.botCount = desiredTotal;
        return { totalBots: desiredTotal, botTeams };
      }

      const halfCap = Math.max(1, Math.floor(this.maxPlayers / 2));
      let cyanCount = 0;
      let orangeCount = 0;
      for (const p of this.players.values()) {
        if (p.team === 'ORANGE' || p.slotIndex >= halfCap) orangeCount++;
        else cyanCount++;
      }
      const botTeams = [];
      for (let i = 0; i < desiredTotal; i++) {
        if (cyanCount < orangeCount) {
          botTeams.push('CYAN');
          cyanCount++;
        } else {
          botTeams.push('ORANGE');
          orangeCount++;
        }
      }
      this.botCount = botTeams.length;
      return { totalBots: botTeams.length, botTeams };
    }

    // Domyslny backfill matchmakingu (uzupelnienie do maxPlayers, np. 6 osob / 3v3)
    if (this.mode === 'FFA') {
      const totalBots = Math.max(0, this.maxPlayers - humanCount);
      const botTeams = Array.from({ length: totalBots }, (_, i) => `FFA_BOT_${i + 1}`);
      this.botCount = totalBots;
      return { totalBots, botTeams };
    }

    const halfCap = Math.max(1, Math.floor(this.maxPlayers / 2));
    let cyanHumans = 0;
    let orangeHumans = 0;
    for (const p of this.players.values()) {
      if (p.team === 'ORANGE' || p.slotIndex >= halfCap) orangeHumans++;
      else cyanHumans++;
    }
    const perTeamTarget = halfCap;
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

function findOpenRoomForMatchmake(gameMode, preferredArena, strictArena = false) {
  let bestRoom = null;
  let bestScore = -Infinity;
  const now = Date.now();
  for (const r of rooms.values()) {
    // TWARDA IZOLACJA: pokoje prywatne NIGDY nie trafiaja do Szybkiego meczu
    if (r.visibility !== 'open' || r.isFull || r.status === 'CLOSED') continue;
    if (r.gameMode !== gameMode) continue;
    if (strictArena && normalizeServerArenaId(r.arenaId) !== preferredArena) continue;
    // Pomijamy martwe/zamrozone pokoje inProgress, w ktorych host nie wysyla stanu gry
    if (r.inProgress) {
      const hostSilentSinceCreate = (r.lastHostStateAt === 0 && (now - r.created) > 8000);
      const hostSilentMidMatch = (r.lastHostStateAt > 0 && (now - r.lastHostStateAt) > 12000);
      if (hostSilentSinceCreate || hostSilentMidMatch) continue;
    }

    let score = 0;
    if (r.count > 0) score += 500;
    if (r.inProgress) score += 1000;
    if (normalizeServerArenaId(r.arenaId) === preferredArena) score += 50;
    // Mniej wolnych miejsc z przewaga zywych graczy jest wyzej oceniane
    score += r.count * 10;

    if (score > bestScore) {
      bestScore = score;
      bestRoom = r;
    }
  }
  return bestRoom;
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
      code: r.code,
      visibility: r.visibility,
      gameMode: r.gameMode,
      arenaId: r.arenaId,
      mode: r.mode,
      inProgress: r.inProgress,
      players: `${r.count}/${r.maxPlayers}`,
      botCount: r.botCount,
      botDifficulty: r.botDifficulty,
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
// SERWER WEBSOCKET (Obsluga komunikacji w czasie rzeczywistym - low latency)
// -----------------------------------------------------------------------------
server.on('upgrade', (req) => {
  try { req?.socket?.setNoDelay?.(true); } catch (_) {}
});

const wss = new WebSocketServer({
  server,
  perMessageDeflate: false
});

const heartbeatInterval = setInterval(() => {
  for (const client of wss.clients) {
    if (client.isAlive === false) {
      try { client.terminate(); } catch (_) {}
      continue;
    }
    client.isAlive = false;
    try { client.ping(); } catch (_) {}
  }
  pruneDeadSockets();
}, HEARTBEAT_INTERVAL_MS);
if (typeof heartbeatInterval.unref === 'function') {
  heartbeatInterval.unref();
}
wss.on('close', () => clearInterval(heartbeatInterval));

wss.on('connection', (ws, req) => {
  try {
    req?.socket?.setNoDelay?.(true);
    ws?._socket?.setNoDelay?.(true);
  } catch (_) {}

  const socketId = 'p_' + Math.random().toString(36).substring(2, 9);
  ws.isAlive = true;
  ws.on('pong', () => { ws.isAlive = true; });

  const connState = {
    currentRoom: null,
    currentSlot: -1
  };

  function cleanupPlayer() {
    searchingQueue.delete(socketId);
    const room = connState.currentRoom;
    const slot = connState.currentSlot;
    if (!room) return;

    const leavingPlayer = room.players.get(socketId);
    const wasHost = !!leavingPlayer?.isHost;
    room.players.delete(socketId);

    let newHostId = null;
    if (wasHost && room.count > 0) {
      const nextHost = room.players.values().next().value;
      if (nextHost) {
        nextHost.isHost = true;
        room.hostId = nextHost.id;
        room.lastHostStateAt = Date.now();
        newHostId = nextHost.id;
      }
    }

    const botFill = room.computeBotFillAllocation();
    room.broadcast({
      type: 'PLAYER_LEFT',
      senderId: socketId,
      slotIndex: slot,
      leftTeam: leavingPlayer?.team || null,
      newHostId,
      playersCount: room.count,
      maxPlayers: room.maxPlayers,
      botCount: botFill.totalBots,
      botTeams: botFill.botTeams,
      botFillEnabled: room.botFillEnabled,
      targetBotCount: room.targetBotCount,
      inProgress: room.inProgress
    });

    if (room.count === 0) {
      room.status = 'CLOSED';
      rooms.delete(room.id);
    }
    connState.currentRoom = null;
    connState.currentSlot = -1;
  }

  function joinPlayerIntoRoom(targetWs, targetSocketId, targetConnState, room, playerInfo) {
    const effectiveMode = room.mode || 'TEAMS';
    const slotIndex = room.findBalancedSlot(effectiveMode);
    if (slotIndex === -1) {
      targetWs.send(JSON.stringify({
        type: 'ROOM_ERROR',
        errorCode: 'ROOM_FULL',
        message: 'Pokoj zostal zapelniony. Sprobuj ponownie.'
      }));
      return false;
    }

    const isHost = (room.count === 0);
    if (isHost) {
      room.hostId = targetSocketId;
    }
    const halfCap = Math.max(1, Math.floor(room.maxPlayers / 2));
    const team = (effectiveMode === 'FFA')
      ? `FFA_${slotIndex + 1}`
      : (slotIndex < halfCap ? 'CYAN' : 'ORANGE');

    const validGender = normalizeServerGender(playerInfo.gender, playerInfo.customVisuals);
    const sanitizedVisuals = (playerInfo.customVisuals && typeof playerInfo.customVisuals === 'object')
      ? { ...playerInfo.customVisuals, gender: validGender }
      : null;

    const playerEntry = {
      id: targetSocketId,
      ws: targetWs,
      slotIndex,
      name: playerInfo.playerName,
      team,
      gender: validGender,
      classId: playerInfo.classId || 'STRIKER',
      rankId: playerInfo.rankId || 'SZEREGOWY',
      rankXp: (typeof playerInfo.rankXp === 'number' && Number.isFinite(playerInfo.rankXp)) ? playerInfo.rankXp : 0,
      isHost,
      pingMs: null,
      customVisuals: sanitizedVisuals
    };

    room.players.set(targetSocketId, playerEntry);
    targetConnState.currentRoom = room;
    targetConnState.currentSlot = slotIndex;
    const botFill = room.computeBotFillAllocation();

    targetWs.send(JSON.stringify({
      type: 'MATCH_JOINED',
      yourId: targetSocketId,
      roomId: room.id,
      code: room.code,
      visibility: room.visibility,
      gameMode: room.gameMode,
      inProgress: room.inProgress,
      botFillEnabled: room.botFillEnabled,
      targetBotCount: room.targetBotCount,
      botDifficulty: room.botDifficulty,
      slotIndex,
      team,
      isHost,
      arenaId: room.arenaId,
      mode: room.mode,
      maxPlayers: room.maxPlayers,
      playersCount: room.count,
      players: room.getPlayersSummary(),
      botCount: botFill.totalBots,
      botTeams: botFill.botTeams
    }));

    room.broadcast({
      type: 'PLAYER_JOINED',
      player: {
        id: targetSocketId,
        slotIndex,
        name: playerInfo.playerName,
        team,
        gender: validGender,
        classId: playerInfo.classId || 'STRIKER',
        rankId: playerInfo.rankId || 'SZEREGOWY',
        rankXp: (typeof playerInfo.rankXp === 'number' && Number.isFinite(playerInfo.rankXp)) ? playerInfo.rankXp : 0,
        isHost,
        customVisuals: sanitizedVisuals
      },
      playersCount: room.count,
      maxPlayers: room.maxPlayers,
      botCount: botFill.totalBots,
      botTeams: botFill.botTeams,
      botFillEnabled: room.botFillEnabled,
      targetBotCount: room.targetBotCount,
      inProgress: room.inProgress
    }, targetSocketId);

    if (room.isFull) {
      room.broadcast({
        type: 'ROOM_STATUS',
        status: 'FULL',
        message: `Pelny sklad (${room.count}/${room.maxPlayers} graczy)! Mecz gotowy do walki.`
      });
    }
    return true;
  }

  function drainSearchingQueueIntoRoom(room) {
    if (!room || room.visibility !== 'open' || room.isFull || room.status === 'CLOSED') return;
    const roomArena = normalizeServerArenaId(room.arenaId);
    for (const [qId, qEntry] of Array.from(searchingQueue.entries())) {
      if (room.isFull) break;
      if (qEntry.gameMode !== room.gameMode) continue;
      if (qEntry.strictArena && qEntry.preferredArena !== roomArena) continue;
      if (!qEntry.ws || qEntry.ws.readyState !== WebSocket.OPEN) {
        searchingQueue.delete(qId);
        continue;
      }
      searchingQueue.delete(qId);
      joinPlayerIntoRoom(qEntry.ws, qEntry.socketId, qEntry.connState, room, qEntry);
    }
  }

  ws.on('message', (raw) => {
    ws.isAlive = true;
    let msg;
    try {
      msg = JSON.parse(raw);
    } catch (_) {
      return;
    }

    if (!msg || !msg.type) return;

    const sanitizePlayerName = (rawName) => (
      (typeof rawName === 'string' && rawName.trim().length > 0)
        ? rawName.trim().substring(0, 20)
        : `Gracz ${Math.floor(Math.random() * 900 + 100)}`
    );

    const sanitizeRankId = (rawRankId) => {
      if (typeof rawRankId !== 'string') return 'SZEREGOWY';
      const cleaned = rawRankId.trim().toUpperCase().replace(/[^A-Z0-9_]/g, '').slice(0, 24);
      return cleaned || 'SZEREGOWY';
    };

    const sanitizeRankXp = (rawXp) => {
      const n = Number(rawXp);
      return (Number.isFinite(n) && n >= 0) ? Math.min(10000000, Math.round(n)) : 0;
    };

    switch (msg.type) {
      // 1A. UTWORZENIE NOWEGO POKOJU (STWORZ POKOJ LUB AUTO-OTWARTY POKOJ Z SZYBKIEGO MECZU)
      case 'CREATE_ROOM': {
        if (connState.currentRoom) cleanupPlayer();
        searchingQueue.delete(socketId);
        pruneDeadSockets();

        const code = generateUniqueRoomCode();
        const gameMode = normalizeGameMode(msg.gameMode || msg.mode);
        const arenaId = normalizeServerArenaId(msg.arenaId || msg.preferredArena || 'ARENA_2');
        const visibility = (msg.visibility === 'private') ? 'private' : 'open';
        const botFillEnabled = (msg.botFillEnabled !== undefined) ? !!msg.botFillEnabled : true;
        const targetBotCount = (typeof msg.targetBotCount === 'number' && !Number.isNaN(msg.targetBotCount))
          ? msg.targetBotCount
          : null;
        const inProgress = !!msg.inProgress;
        const botDifficulty = resolveEffectiveRoomBotDifficulty(visibility, msg.botDifficulty);

        const room = new GameRoom(code, arenaId, gameMode === 'ffa' ? 'FFA' : (gameMode === 'ctf' ? 'CTF' : 'TEAMS'), {
          gameMode,
          maxPlayers: (typeof msg.maxPlayers === 'number') ? msg.maxPlayers : undefined,
          visibility,
          botFillEnabled,
          targetBotCount,
          inProgress,
          botDifficulty
        });
        rooms.set(code, room);

        joinPlayerIntoRoom(ws, socketId, connState, room, {
          playerName: sanitizePlayerName(msg.name),
          gender: normalizeServerGender(msg.gender, msg.customVisuals),
          classId: msg.classId || 'STRIKER',
          rankId: sanitizeRankId(msg.rankId),
          rankXp: sanitizeRankXp(msg.rankXp ?? msg.xp),
          customVisuals: msg.customVisuals || null
        });

        if (room.visibility === 'open') {
          drainSearchingQueueIntoRoom(room);
        }
        break;
      }

      // 1B. DOLACZENIE DO POKOJU PRZEZ KROTKI KOD / LINK ?room=KOD
      case 'JOIN_ROOM': {
        if (connState.currentRoom) cleanupPlayer();
        searchingQueue.delete(socketId);
        pruneDeadSockets();

        const code = normalizeRoomCode(msg.roomCode || msg.code || msg.roomId);
        if (!code || !rooms.has(code)) {
          ws.send(JSON.stringify({
            type: 'ROOM_ERROR',
            errorCode: 'ROOM_NOT_FOUND',
            message: `Pokoj "${code || '---'}" nie istnieje lub zostal zamkniety.`
          }));
          return;
        }
        const room = rooms.get(code);
        if (!room || room.status === 'CLOSED') {
          ws.send(JSON.stringify({
            type: 'ROOM_ERROR',
            errorCode: 'ROOM_CLOSED',
            message: 'Pokoj zostal juz zamkniety.'
          }));
          return;
        }
        if (room.isFull) {
          ws.send(JSON.stringify({
            type: 'ROOM_ERROR',
            errorCode: 'ROOM_FULL',
            message: `Pokoj ${code} jest pelny (${room.count}/${room.maxPlayers}).`
          }));
          return;
        }

        joinPlayerIntoRoom(ws, socketId, connState, room, {
          playerName: sanitizePlayerName(msg.name),
          gender: normalizeServerGender(msg.gender, msg.customVisuals),
          classId: msg.classId || 'STRIKER',
          rankId: sanitizeRankId(msg.rankId),
          rankXp: sanitizeRankXp(msg.rankXp ?? msg.xp),
          customVisuals: msg.customVisuals || null
        });
        break;
      }

      // 1C. ZMIANA WIDOCZNOSCI POKOJU PRZEZ HOSTA (PRYWATNY <-> OTWARTY)
      case 'SET_ROOM_VISIBILITY': {
        const room = connState.currentRoom;
        if (!room || room.hostId !== socketId) return;
        room.visibility = (msg.visibility === 'open') ? 'open' : 'private';
        room.botDifficulty = resolveEffectiveRoomBotDifficulty(room.visibility, room.privateBotDifficulty);
        room.broadcast({
          type: 'ROOM_UPDATED',
          roomId: room.id,
          code: room.code,
          visibility: room.visibility,
          inProgress: room.inProgress,
          arenaId: room.arenaId,
          mode: room.mode,
          gameMode: room.gameMode,
          botFillEnabled: room.botFillEnabled,
          targetBotCount: room.targetBotCount,
          botDifficulty: room.botDifficulty
        });
        if (room.visibility === 'open') {
          drainSearchingQueueIntoRoom(room);
        }
        break;
      }

      // 1C2. ZMIANA TRUDNOSCI BOTOW PRZEZ HOSTA (WYLACZNIE W POKOJU PRYWATNYM)
      case 'SET_ROOM_BOT_DIFFICULTY': {
        const room = connState.currentRoom;
        if (!room || room.hostId !== socketId) return;
        if (room.visibility === 'private') {
          room.privateBotDifficulty = normalizeServerBotDifficulty(msg.botDifficulty);
          room.botDifficulty = room.privateBotDifficulty;
        } else {
          room.botDifficulty = OPEN_ROOM_BOT_DIFFICULTY;
        }
        room.broadcast({
          type: 'ROOM_UPDATED',
          roomId: room.id,
          code: room.code,
          visibility: room.visibility,
          inProgress: room.inProgress,
          arenaId: room.arenaId,
          mode: room.mode,
          gameMode: room.gameMode,
          botFillEnabled: room.botFillEnabled,
          targetBotCount: room.targetBotCount,
          botDifficulty: room.botDifficulty
        });
        break;
      }

      // 1D. SZYBKI MECZ / AUTOMATYCZNY MATCHMAKING
      case 'MATCHMAKE': {
        if (connState.currentRoom) cleanupPlayer();
        searchingQueue.delete(socketId);
        pruneDeadSockets();

        const preferredArena = normalizeServerArenaId(msg.preferredArena || msg.arenaId || 'ARENA_2');
        const gameMode = normalizeGameMode(msg.gameMode || msg.mode);
        const wireMode = (gameMode === 'ffa') ? 'FFA' : (gameMode === 'ctf' ? 'CTF' : 'TEAMS');
        const requestedRoomId = normalizeRoomCode(msg.roomId);
        const playerInfo = {
          playerName: sanitizePlayerName(msg.name),
          gender: normalizeServerGender(msg.gender, msg.customVisuals),
          classId: msg.classId || 'STRIKER',
          rankId: sanitizeRankId(msg.rankId),
          rankXp: sanitizeRankXp(msg.rankXp ?? msg.xp),
          customVisuals: msg.customVisuals || null
        };

        // Bezposrednie wejscie przez kod (kompatybilnosc wsteczna)
        if (requestedRoomId) {
          if (!rooms.has(requestedRoomId)) {
            if (msg.strictRoomCode) {
              ws.send(JSON.stringify({
                type: 'ROOM_ERROR',
                errorCode: 'ROOM_NOT_FOUND',
                message: `Pokoj "${requestedRoomId}" nie istnieje.`
              }));
              return;
            }
          } else {
            const candidate = rooms.get(requestedRoomId);
            if (candidate && !candidate.isFull && candidate.status !== 'CLOSED') {
              joinPlayerIntoRoom(ws, socketId, connState, candidate, playerInfo);
              return;
            }
            ws.send(JSON.stringify({
              type: 'ROOM_FULL',
              message: 'Pokoj jest pelny lub zamkniety.'
            }));
            return;
          }
        }

        // Szukaj wylacznie wsrod otwartych pokojow (visibility === 'open') pasujacych do trybu (i mapy przy wyborze konkretnej areny)
        const strictArena = !!msg.strictArena;
        let room = findOpenRoomForMatchmake(gameMode, preferredArena, strictArena);

        if (room) {
          joinPlayerIntoRoom(ws, socketId, connState, room, playerInfo);
          break;
        }

        // Tryb 4-5s okna szukania w SZYBKIM MECZU (searchOnly: true)
        if (msg.searchOnly) {
          // Jesli w kolejce czeka juz inny gracz w tym samym trybie (i zgodnej mapie) -> lacz ich od razu w otwartym pokoju
          let waitingPeer = null;
          for (const [qId, qEntry] of searchingQueue.entries()) {
            if (qEntry.gameMode !== gameMode || !qEntry.ws || qEntry.ws.readyState !== WebSocket.OPEN) continue;
            if ((strictArena || qEntry.strictArena) && qEntry.preferredArena !== preferredArena) continue;
            waitingPeer = qEntry;
            searchingQueue.delete(qId);
            break;
          }

          if (waitingPeer) {
            const code = generateUniqueRoomCode();
            const matchedArena = strictArena ? preferredArena : (waitingPeer.preferredArena || preferredArena);
            room = new GameRoom(code, matchedArena, wireMode, {
              gameMode,
              visibility: 'open',
              botFillEnabled: true,
              inProgress: false,
              botDifficulty: OPEN_ROOM_BOT_DIFFICULTY
            });
            rooms.set(code, room);
            joinPlayerIntoRoom(waitingPeer.ws, waitingPeer.socketId, waitingPeer.connState, room, waitingPeer);
            joinPlayerIntoRoom(ws, socketId, connState, room, playerInfo);
            break;
          }

          // Brak innych graczy i otwartych pokojow: rejestruj w kolejce i pozwol klientowi odczekac okno 4-5s
          searchingQueue.set(socketId, {
            socketId,
            ws,
            connState,
            gameMode,
            mode: wireMode,
            preferredArena,
            strictArena,
            ...playerInfo,
            enqueuedAt: Date.now()
          });
          ws.send(JSON.stringify({
            type: 'MATCHMAKE_WAITING',
            mode: wireMode,
            gameMode
          }));
          break;
        }

        // Standardowe wywolanie bez searchOnly (kompatybilne wstecznie): od razu tworzy otwarty pokoj
        const code = generateUniqueRoomCode();
        room = new GameRoom(code, preferredArena, wireMode, {
          gameMode,
          visibility: 'open',
          botFillEnabled: (msg.botFillEnabled !== undefined) ? !!msg.botFillEnabled : true,
          targetBotCount: (typeof msg.targetBotCount === 'number') ? msg.targetBotCount : null,
          inProgress: !!msg.inProgress,
          botDifficulty: OPEN_ROOM_BOT_DIFFICULTY
        });
        rooms.set(code, room);
        joinPlayerIntoRoom(ws, socketId, connState, room, playerInfo);
        break;
      }

      // 2. TRANSMISJA STANU POSTACI (P_STATE RELAY + WALIDACJA GENDER)
      case 'p_state': {
        const room = connState.currentRoom;
        if (!room) return;
        if (room.hostId === socketId) {
          room.lastHostStateAt = Date.now();
        }
        const pEntry = room.players.get(socketId);
        const relayGender = (msg.gender !== undefined || msg.customVisuals?.gender !== undefined)
          ? normalizeServerGender(msg.gender, msg.customVisuals)
          : (pEntry?.gender || 'male');
        if (pEntry) {
          pEntry.gender = relayGender;
          if (msg.customVisuals && typeof msg.customVisuals === 'object') {
            pEntry.customVisuals = { ...msg.customVisuals, gender: relayGender };
          }
        }
        room.broadcast({
          ...msg,
          gender: relayGender,
          ...(msg.customVisuals && typeof msg.customVisuals === 'object'
            ? { customVisuals: { ...msg.customVisuals, gender: relayGender } }
            : {}),
          senderId: socketId,
          slotIndex: connState.currentSlot,
          serverTs: Date.now()
        }, socketId);
        break;
      }

      // 3. WYSTRZAL Z BRONI (SHOOT / SHOOT EVENT)
      case 'shoot':
      case 'shoot_event': {
        if (!connState.currentRoom) return;
        connState.currentRoom.broadcast({
          ...msg,
          senderId: socketId,
          slotIndex: connState.currentSlot
        }, socketId);
        break;
      }

      // 4. OBRAZENIA / TRAFIENIE (DAMAGE EVENT)
      case 'deal_dmg': {
        if (!connState.currentRoom) return;
        connState.currentRoom.broadcast({
          ...msg,
          senderId: socketId,
          slotIndex: connState.currentSlot
        }, socketId);
        break;
      }

      // 5. ELIMINACJA / ZGON (KILL EVENT)
      case 'kill_event':
      case 'killstreak_event': {
        if (!connState.currentRoom) return;
        connState.currentRoom.broadcast({
          ...msg,
          senderId: socketId,
          slotIndex: connState.currentSlot
        }, socketId);
        break;
      }

      // 6. RZUT GRANATEM LUB TOPORKIEM
      case 'grenade_throw':
      case 'tomahawk_throw': {
        if (!connState.currentRoom) return;
        connState.currentRoom.broadcast({
          ...msg,
          senderId: socketId,
          slotIndex: connState.currentSlot
        }, socketId);
        break;
      }

      // 6B. INIT SYNC (JOIN-IN-PROGRESS: PELNY STAN OD HOSTA DO KONKRETNEGO GRACZA)
      case 'init_sync': {
        const room = connState.currentRoom;
        if (!room) return;
        const sanitizedHostProfile = (msg.hostProfile && typeof msg.hostProfile === 'object')
          ? {
              ...msg.hostProfile,
              gender: normalizeServerGender(msg.hostProfile.gender, msg.hostProfile.customVisuals)
            }
          : msg.hostProfile;
        const payload = {
          ...msg,
          ...(sanitizedHostProfile ? { hostProfile: sanitizedHostProfile } : {}),
          arenaId: room.arenaId,
          visibility: room.visibility,
          gameMode: room.gameMode,
          inProgress: room.inProgress,
          botFillEnabled: room.botFillEnabled,
          targetBotCount: room.targetBotCount,
          botDifficulty: room.botDifficulty,
          senderId: socketId,
          slotIndex: connState.currentSlot
        };
        if (msg.targetId && room.players.has(msg.targetId)) {
          const targetEntry = room.players.get(msg.targetId);
          if (targetEntry && targetEntry.ws && targetEntry.ws.readyState === WebSocket.OPEN) {
            try { targetEntry.ws.send(JSON.stringify(payload)); } catch (_) {}
          }
        } else {
          room.broadcast(payload, socketId);
        }
        break;
      }

      // 7. SYNCHRONIZACJA AREN, KLOCKOW TETRISA, BOTOW I PILKI
      case 'a5_crane_drop':
      case 'a5_grid_sync':
      case 'a3_block_break':
      case 'a3_pylon_destroy':
      case 'a3_sync':
      case 'arena_sync':
      case 'deathmatch_sync':
      case 'dm_sync':
      case 'ctf_sync':
      case 'ctf_drop':
      case 'acid_sync':
      case 'bots_state':
      case 'bot_shoot':
      case 'return_to_lobby':
      case 'start_game': {
        const room = connState.currentRoom;
        if (!room) return;
        if (room.hostId === socketId && msg.type !== 'return_to_lobby') {
          room.lastHostStateAt = Date.now();
        }
        if (msg.type === 'start_game') {
          room.inProgress = true;
          room.status = 'PLAYING';
          if (msg.arenaId) room.arenaId = normalizeServerArenaId(msg.arenaId);
        } else if (msg.type === 'return_to_lobby' && room.hostId === socketId) {
          room.inProgress = false;
          room.status = 'LOBBY';
        }
        room.broadcast({
          ...msg,
          arenaId: room.arenaId,
          inProgress: room.inProgress,
          botDifficulty: room.botDifficulty,
          senderId: socketId,
          slotIndex: connState.currentSlot
        }, socketId);
        break;
      }

      // 7b. SYNCHRONIZACJA ZMIANY ARENY W POKOJU
      case 'arena_sw': {
        const room = connState.currentRoom;
        if (!room) return;
        if (msg.arenaId) {
          room.arenaId = normalizeServerArenaId(msg.arenaId);
        }
        room.broadcast({
          ...msg,
          zombieMode: false,
          arenaId: room.arenaId,
          senderId: socketId,
          slotIndex: connState.currentSlot
        }, socketId);
        break;
      }

      // 8. SYNCHRONIZACJA LICZNIKA BOTOW W MECZU
      case 'mp_bot_count': {
        const room = connState.currentRoom;
        if (!room) return;
        if (typeof msg.count === 'number') {
          room.botCount = msg.count;
        }
        room.broadcast(msg, socketId);
        break;
      }

      // 9. CZAT TEKSTOWY W GRZE
      case 'chat_message':
      case 'chat_msg': {
        const room = connState.currentRoom;
        if (!room) return;
        room.broadcast({
          type: 'chat_message',
          sender: msg.sender || `Gracz ${connState.currentSlot + 1}`,
          senderId: socketId,
          senderSlot: connState.currentSlot,
          color: msg.color || null,
          text: msg.text || ''
        }, socketId);
        break;
      }

      // 10. PING / PONG (pomiar RTT oraz opcjonalny zapis pingMs gracza w pokoju)
      case 'PING': {
        const room = connState.currentRoom;
        if (room && room.players.has(socketId) && typeof msg.pingMs === 'number' && Number.isFinite(msg.pingMs)) {
          const cleanPing = Math.max(0, Math.min(9999, Math.round(msg.pingMs)));
          const pEntry = room.players.get(socketId);
          if (pEntry) {
            const prevPing = pEntry.pingMs;
            pEntry.pingMs = cleanPing;
            if (!room.inProgress && (prevPing === null || Math.abs(prevPing - cleanPing) >= 2)) {
              room.broadcast({
                type: 'ROOM_UPDATED',
                roomId: room.id,
                code: room.code,
                playersCount: room.count,
                maxPlayers: room.maxPlayers,
                players: room.getPlayersSummary()
              });
            }
          }
        }
        if (ws.readyState === WebSocket.OPEN) {
          ws.send(JSON.stringify({
            type: 'PONG',
            t: msg.t,
            serverTime: Date.now()
          }));
        }
        break;
      }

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
        if (connState.currentRoom) {
          const payload = (msg && typeof msg === 'object')
            ? { ...msg, senderId: socketId, slotIndex: connState.currentSlot }
            : msg;
          connState.currentRoom.broadcast(payload, socketId);
        }
        break;
      }
    }
  });

  ws.on('close', cleanupPlayer);
  ws.on('error', cleanupPlayer);
});

server.listen(PORT, () => {
  console.log(`[DEDYKOWANY SERWER] Matchmaker Keep-it-high nasluchuje na porcie ${PORT}`);
  console.log(`[DEDYKOWANY SERWER] Limit graczy na mecz: ${MAX_PLAYERS_PER_MATCH} (3v3 / 6 FFA)`);
});
