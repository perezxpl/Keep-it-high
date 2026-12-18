// =============================================================================
// SERVER/TEST-MATCHMAKING.JS - TEST INTEGRACYJNY POKOI, KODOW I MATCHMAKINGU
// Sprawdza kody pokoi, izolacje prywatnych, SET_ROOM_VISIBILITY, searchOnly,
// Join-in-Progress, init_sync targetId, limit 6 graczy i cleanup pustych pokoi.
// =============================================================================

import assert from 'node:assert';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawn } from 'node:child_process';
import { WebSocket } from 'ws';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '..');
const TEST_PORT = parseInt(process.env.WS_TEST_PORT || '3036', 10);
const URL = process.env.WS_TEST_URL || `ws://127.0.0.1:${TEST_PORT}`;

const ALLOWED_CODE_RE = /^[ABCDEFGHJKLMNPQRSTUVWXYZ23456789]{5}$/;

function connectClient(initialPacket) {
  return new Promise((resolve, reject) => {
    const ws = new WebSocket(URL);
    const messages = [];
    const timer = setTimeout(() => reject(new Error(`Timeout waiting for reply to ${initialPacket?.type}`)), 5000);
    ws.on('message', (raw) => {
      const msg = JSON.parse(raw.toString());
      messages.push(msg);
      if (msg.type === 'MATCH_JOINED' || msg.type === 'ROOM_ERROR' || msg.type === 'MATCHMAKE_WAITING') {
        clearTimeout(timer);
        resolve({ ws, firstMsg: msg, messages });
      }
    });
    ws.on('open', () => {
      if (initialPacket) ws.send(JSON.stringify(initialPacket));
    });
    ws.on('error', (err) => {
      clearTimeout(timer);
      reject(err);
    });
  });
}

function waitForMessage(ws, predicate, timeoutMs = 4000) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('Timeout waiting for WS message')), timeoutMs);
    const handler = (raw) => {
      const msg = JSON.parse(raw.toString());
      if (predicate(msg)) {
        clearTimeout(timer);
        ws.off('message', handler);
        resolve(msg);
      }
    };
    ws.on('message', handler);
  });
}

async function run() {
  let serverProc = null;
  if (!process.env.WS_TEST_URL) {
    serverProc = spawn('node', ['server/index.js'], {
      cwd: ROOT_DIR,
      env: { ...process.env, PORT: String(TEST_PORT) },
      stdio: ['ignore', 'pipe', 'pipe']
    });
    await new Promise((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error('Server start timeout')), 5000);
      serverProc.stdout.on('data', (d) => {
        if (d.toString().includes('nasluchuje')) {
          clearTimeout(timer);
          resolve();
        }
      });
      serverProc.stderr.on('data', (d) => {
        const s = d.toString().trim();
        if (s) console.error('[SRV ERR]', s);
      });
    });
  }

  const sockets = [];
  const track = (c) => {
    if (c && c.ws) sockets.push(c.ws);
    return c;
  };

  try {
    console.log('--- 0. PING/PONG poza pokojem (lekka sonda Lobby Hub) ---');
    const probeWs = new WebSocket(URL);
    sockets.push(probeWs);
    await new Promise((resolve, reject) => {
      probeWs.on('open', resolve);
      probeWs.on('error', reject);
    });
    const probePongPromise = waitForMessage(probeWs, (m) => m.type === 'PONG');
    probeWs.send(JSON.stringify({ type: 'PING', t: 123456.5 }));
    const probePong = await probePongPromise;
    assert.strictEqual(probePong.t, 123456.5);
    assert.strictEqual(typeof probePong.serverTime, 'number');
    probeWs.close();
    console.log('--- 1. CREATE_ROOM (private) + krotki kod bez 0/O/1/I + synchronizacja rangi ---');
    const hostPrivate = track(await connectClient({
      type: 'CREATE_ROOM',
      name: 'HostPriv',
      rankId: 'KAPITAN',
      rankXp: 13500,
      arenaId: 'ARENA_3',
      gameMode: 'tdm',
      visibility: 'private',
      botFillEnabled: true,
      targetBotCount: 2,
      inProgress: false
    }));
    assert.strictEqual(hostPrivate.firstMsg.type, 'MATCH_JOINED');
    assert.match(hostPrivate.firstMsg.code, ALLOWED_CODE_RE, 'Kod pokoju musi miec 5 czytelnych znakow');
    assert.strictEqual(hostPrivate.firstMsg.visibility, 'private');
    assert.strictEqual(hostPrivate.firstMsg.botCount, 2);
    assert.strictEqual(hostPrivate.firstMsg.players[0].rankId, 'KAPITAN');
    assert.strictEqual(hostPrivate.firstMsg.players[0].rankXp, 13500);

    console.log('--- 1b. Tryb ZOMBIE jest odlozony: zadanie spada do TDM, aktywne tylko TDM/FFA ---');
    const zombieRequest = track(await connectClient({
      type: 'CREATE_ROOM',
      name: 'HostZombieReq',
      arenaId: 'ARENA_2',
      gameMode: 'zombie',
      zombieMode: true,
      visibility: 'private',
      botFillEnabled: false,
      inProgress: false
    }));
    assert.strictEqual(zombieRequest.firstMsg.type, 'MATCH_JOINED');
    assert.strictEqual(zombieRequest.firstMsg.gameMode, 'tdm', 'ZOMBIE musi spasc do tdm');
    assert.strictEqual(zombieRequest.firstMsg.mode, 'TEAMS');
    assert.ok(!zombieRequest.firstMsg.zombieMode, 'Serwer nie moze zglaszac trybu zombie');
    const ffaRequest = track(await connectClient({
      type: 'CREATE_ROOM',
      name: 'HostFfaReq',
      arenaId: 'arena-1',
      gameMode: 'ffa',
      visibility: 'private',
      botFillEnabled: false,
      inProgress: false
    }));
    assert.strictEqual(ffaRequest.firstMsg.arenaId, 'ARENA_1', 'arena-1 musi znormalizowac sie do ARENA_1');
    assert.strictEqual(ffaRequest.firstMsg.gameMode, 'ffa');
    assert.strictEqual(ffaRequest.firstMsg.mode, 'FFA');

    console.log('--- 2. MATCHMAKE (searchOnly) musi ignorowac pokoje prywatne ---');
    const searcher = track(await connectClient({
      type: 'MATCHMAKE',
      searchOnly: true,
      name: 'QuickSearcher',
      gameMode: 'tdm'
    }));
    assert.strictEqual(searcher.firstMsg.type, 'MATCHMAKE_WAITING', 'Szukajacy nie moze wejsc do prywatnego pokoju');

    console.log('--- 3. ROOM_ERROR dla nieistniejacego kodu ---');
    const badJoin = track(await connectClient({
      type: 'JOIN_ROOM',
      code: 'ZZZZ9',
      name: 'BadJoiner'
    }));
    assert.strictEqual(badJoin.firstMsg.type, 'ROOM_ERROR');
    assert.strictEqual(badJoin.firstMsg.errorCode, 'ROOM_NOT_FOUND');

    console.log('--- 4. JOIN_ROOM z malymi literami + spacja normalizuje kod i laczy + ranga gracza ---');
    const hostSeeJoinerPromise = waitForMessage(hostPrivate.ws, (m) => m.type === 'PLAYER_JOINED' && m.player?.name === 'CodeFriend');
    const codeJoiner = track(await connectClient({
      type: 'JOIN_ROOM',
      code: ` ${hostPrivate.firstMsg.code.toLowerCase()} `,
      name: 'CodeFriend',
      rankId: 'PULKOWNIK',
      rankXp: 25400
    }));
    assert.strictEqual(codeJoiner.firstMsg.type, 'MATCH_JOINED');
    assert.strictEqual(codeJoiner.firstMsg.roomId, hostPrivate.firstMsg.roomId);
    const joinerHostSummary = codeJoiner.firstMsg.players.find((p) => p.name === 'HostPriv');
    const joinerSelfSummary = codeJoiner.firstMsg.players.find((p) => p.name === 'CodeFriend');
    assert.strictEqual(joinerHostSummary.rankId, 'KAPITAN');
    assert.strictEqual(joinerSelfSummary.rankId, 'PULKOWNIK');
    assert.strictEqual(joinerSelfSummary.rankXp, 25400);
    const hostSawJoiner = await hostSeeJoinerPromise;
    assert.strictEqual(hostSawJoiner.player.rankId, 'PULKOWNIK');

    console.log('--- 5. SET_ROOM_VISIBILITY (private -> open) wpuszcza kolejke searchOnly ---');
    const searcherJoinedPromise = waitForMessage(searcher.ws, (m) => m.type === 'MATCH_JOINED');
    const hostUpdatedPromise = waitForMessage(hostPrivate.ws, (m) => m.type === 'ROOM_UPDATED');
    hostPrivate.ws.send(JSON.stringify({ type: 'SET_ROOM_VISIBILITY', visibility: 'open' }));

    const [hostUpdated, searcherJoined] = await Promise.all([hostUpdatedPromise, searcherJoinedPromise]);
    assert.strictEqual(hostUpdated.visibility, 'open');
    assert.strictEqual(searcherJoined.roomId, hostPrivate.firstMsg.roomId, 'Kolejka searchOnly powinna trafic do otwartego pokoju');

    console.log('--- 5b. PING z pingMs w pokoju: PONG tylko do nadawcy + ROOM_UPDATED z pingiem gracza ---');
    const hostPongPromise = waitForMessage(hostPrivate.ws, (m) => m.type === 'PONG' && m.t === 9988);
    const joinerRoomPingPromise = waitForMessage(
      codeJoiner.ws,
      (m) => m.type === 'ROOM_UPDATED' && Array.isArray(m.players) && m.players.some((p) => p.id === hostPrivate.firstMsg.yourId && p.pingMs === 42)
    );
    hostPrivate.ws.send(JSON.stringify({ type: 'PING', t: 9988, pingMs: 42 }));
    const [hostPong, roomPingUpdate] = await Promise.all([hostPongPromise, joinerRoomPingPromise]);
    assert.strictEqual(hostPong.t, 9988);
    assert.strictEqual(typeof hostPong.serverTime, 'number');
    assert.ok(!codeJoiner.messages.some((m) => m.type === 'PONG'), 'PONG nie moze byc rozglaszany do innych graczy w pokoju');
    const hostSummary = roomPingUpdate.players.find((p) => p.id === hostPrivate.firstMsg.yourId);
    assert.strictEqual(hostSummary.pingMs, 42);

    console.log('--- 6. Join-in-Progress (inProgress: true) + targeted init_sync ---');
    hostPrivate.ws.send(JSON.stringify({ type: 'start_game', arenaId: 'ARENA_3' }));
    await new Promise((r) => setTimeout(r, 80));

    const jipClient = track(await connectClient({
      type: 'MATCHMAKE',
      name: 'LateJoiner',
      gameMode: 'tdm'
    }));
    assert.strictEqual(jipClient.firstMsg.type, 'MATCH_JOINED');
    assert.strictEqual(jipClient.firstMsg.inProgress, true, 'Pokoj powinien oznaczyc inProgress: true');

    const jipInitPromise = waitForMessage(jipClient.ws, (m) => m.type === 'init_sync');
    hostPrivate.ws.send(JSON.stringify({
      type: 'init_sync',
      targetId: jipClient.firstMsg.yourId,
      arenaId: 'ARENA_3',
      inProgress: true,
      deathmatch: { timeRemaining: 123.5, scoreCyan: 7, scoreOrange: 4 }
    }));
    const jipInit = await jipInitPromise;
    assert.strictEqual(jipInit.deathmatch.scoreCyan, 7);
    assert.strictEqual(jipInit.targetId, jipClient.firstMsg.yourId);
    assert.ok(!codeJoiner.messages.some((m) => m.type === 'init_sync' && m.targetId === jipClient.firstMsg.yourId), 'Targeted init_sync nie moze wyciekac do innych graczy');

    console.log('--- 7. Limit 6 graczy w pokoju + ROOM_FULL przy JOIN_ROOM na pelny pokoj ---');
    const p5 = track(await connectClient({ type: 'JOIN_ROOM', code: hostPrivate.firstMsg.code, name: 'Player5' }));
    const p6 = track(await connectClient({ type: 'JOIN_ROOM', code: hostPrivate.firstMsg.code, name: 'Player6' }));
    assert.strictEqual(p5.firstMsg.playersCount, 5);
    assert.strictEqual(p6.firstMsg.playersCount, 6);

    const p7JoinCode = track(await connectClient({ type: 'JOIN_ROOM', code: hostPrivate.firstMsg.code, name: 'Player7' }));
    assert.strictEqual(p7JoinCode.firstMsg.type, 'ROOM_ERROR');
    assert.strictEqual(p7JoinCode.firstMsg.errorCode, 'ROOM_FULL');

    const p7Matchmake = track(await connectClient({ type: 'MATCHMAKE', name: 'OverflowP7', gameMode: 'tdm' }));
    assert.strictEqual(p7Matchmake.firstMsg.type, 'MATCH_JOINED');
    assert.notStrictEqual(p7Matchmake.firstMsg.roomId, hostPrivate.firstMsg.roomId, 'Matchmaker musi otworzyc nowy pokoj po osiagnieciu 6/6');

    console.log('--- 8. Ghost room cleanup po zamknieciu wszystkich gniazd ---');
    const oldCode = hostPrivate.firstMsg.code;
    for (const s of [hostPrivate.ws, codeJoiner.ws, searcher.ws, jipClient.ws, p5.ws, p6.ws, p7Matchmake.ws]) {
      try { s.close(); } catch (_) {}
    }
    await new Promise((r) => setTimeout(r, 250));
    const checkGhost = track(await connectClient({ type: 'JOIN_ROOM', code: oldCode, name: 'GhostProbe' }));
    assert.strictEqual(checkGhost.firstMsg.type, 'ROOM_ERROR');
    assert.strictEqual(checkGhost.firstMsg.errorCode, 'ROOM_NOT_FOUND', 'Pusty pokoj musi zostac usuniety');

    console.log('--- 9. Walidacja trudnosci botow: prywatny (1/2/3) vs otwarty (wymuszony poziom 2) ---');
    // 9A. Pokoj otwarty ignoruje probe ustawienia trudnosci hard/easy i wymusza medium (poziom 2)
    const openAttemptHard = track(await connectClient({
      type: 'CREATE_ROOM',
      name: 'OpenSneakyHost',
      arenaId: 'ARENA_1',
      gameMode: 'tdm',
      visibility: 'open',
      botFillEnabled: true,
      targetBotCount: 3,
      botDifficulty: 'hard'
    }));
    assert.strictEqual(openAttemptHard.firstMsg.type, 'MATCH_JOINED');
    assert.strictEqual(openAttemptHard.firstMsg.visibility, 'open');
    assert.strictEqual(openAttemptHard.firstMsg.botDifficulty, 'medium', 'Pokoj otwarty musi wymusic poziom 2 (medium)');

    const openOverridePromise = waitForMessage(openAttemptHard.ws, (m) => m.type === 'ROOM_UPDATED');
    openAttemptHard.ws.send(JSON.stringify({ type: 'SET_ROOM_BOT_DIFFICULTY', botDifficulty: 'hard' }));
    const openOverrideRes = await openOverridePromise;
    assert.strictEqual(openOverrideRes.botDifficulty, 'medium', 'Serwer musi ignorowac SET_ROOM_BOT_DIFFICULTY w pokoju otwartym');

    // 9B. Pokoj prywatny respektuje 1/2/3 i synchronizuje z goscmi oraz resetuje do medium po zmianie na open
    const privDiffHost = track(await connectClient({
      type: 'CREATE_ROOM',
      name: 'PrivDiffHost',
      arenaId: 'ARENA_1',
      gameMode: 'tdm',
      visibility: 'private',
      botFillEnabled: true,
      targetBotCount: 3,
      botDifficulty: 'hard'
    }));
    assert.strictEqual(privDiffHost.firstMsg.visibility, 'private');
    assert.strictEqual(privDiffHost.firstMsg.botDifficulty, 'hard', 'Pokoj prywatny musi respektowac trudnosc hard');

    const privGuest = track(await connectClient({
      type: 'JOIN_ROOM',
      code: privDiffHost.firstMsg.code,
      name: 'PrivDiffGuest'
    }));
    assert.strictEqual(privGuest.firstMsg.botDifficulty, 'hard', 'Gosc pokoju prywatnego musi otrzymac poziom trudnosci hosta');

    const guestDiffUpdPromise = waitForMessage(privGuest.ws, (m) => m.type === 'ROOM_UPDATED' && m.botDifficulty === 'easy');
    privDiffHost.ws.send(JSON.stringify({ type: 'SET_ROOM_BOT_DIFFICULTY', botDifficulty: 'easy' }));
    const guestDiffUpd = await guestDiffUpdPromise;
    assert.strictEqual(guestDiffUpd.botDifficulty, 'easy', 'Zmiana trudnosci w pokoju prywatnym musi synchronizowac sie z goscmi');

    const guestOpenResetPromise = waitForMessage(privGuest.ws, (m) => m.type === 'ROOM_UPDATED' && m.visibility === 'open');
    privDiffHost.ws.send(JSON.stringify({ type: 'SET_ROOM_VISIBILITY', visibility: 'open' }));
    const guestOpenReset = await guestOpenResetPromise;
    assert.strictEqual(guestOpenReset.botDifficulty, 'medium', 'Przelaczenie pokoju na otwarty musi zresetowac trudnosc do poziomu 2 (medium)');

    console.log('--- 10. Walidacja i synchronizacja gender (male / female + fallback male) ---');
    const genderHost = track(await connectClient({
      type: 'CREATE_ROOM',
      name: 'FemaleHost',
      gender: 'FEMALE',
      arenaId: 'ARENA_2',
      gameMode: 'tdm',
      visibility: 'private'
    }));
    assert.strictEqual(genderHost.firstMsg.players[0].gender, 'female');

    const hostSeesBadGenderJoiner = waitForMessage(genderHost.ws, (m) => m.type === 'PLAYER_JOINED' && m.player?.name === 'FallbackGuest');
    const genderGuest = track(await connectClient({
      type: 'JOIN_ROOM',
      code: genderHost.firstMsg.code,
      name: 'FallbackGuest',
      gender: 'invalid_gender_value'
    }));
    const joinedPacket = await hostSeesBadGenderJoiner;
    assert.strictEqual(joinedPacket.player.gender, 'male', 'Niepoprawny gender musi zwalidowac sie do male');
    const hostInGuestSummary = genderGuest.firstMsg.players.find((p) => p.name === 'FemaleHost');
    const guestInGuestSummary = genderGuest.firstMsg.players.find((p) => p.name === 'FallbackGuest');
    assert.strictEqual(hostInGuestSummary.gender, 'female');
    assert.strictEqual(guestInGuestSummary.gender, 'male');

    const guestSeesPState = waitForMessage(genderGuest.ws, (m) => m.type === 'p_state');
    genderHost.ws.send(JSON.stringify({
      type: 'p_state',
      x: 500,
      y: 420,
      gender: 'invalid_override',
      customVisuals: { gender: 'unknown' }
    }));
    const relayedPState = await guestSeesPState;
    assert.strictEqual(relayedPState.gender, 'male', 'p_state relay musi sanitizowac nieznany gender do male');
    assert.strictEqual(relayedPState.customVisuals.gender, 'male');

    console.log('\n[SUKCES] Wszystkie testy matchmakingu, kodow pokoi, widocznosci, trudnosci botow, JiP i limitu 6 graczy przeszly!');
  } finally {
    for (const s of sockets) {
      try { s.close(); } catch (_) {}
    }
    if (serverProc) {
      serverProc.kill();
    }
  }
}

run().catch((err) => {
  console.error('Test error:', err);
  process.exit(1);
});
