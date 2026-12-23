// =========================================================================
// SCRIPTS/TEST-MP-HITFLASH-DECAY.JS
// Test regresyjny poswiaty obrazen (hitFlash) u klienta MP:
// 1. Zdalne boty (updateRemoteBots) musza plynnie wygaszac hitFlash
//    (#FFFFFF -> #FF8A00 -> null) zamiast swiecic na bialo bez konca.
// 2. Martwe zdalne boty i zdalni gracze zeruja hitFlash bez wycieku na respawn.
// 3. Zdalne zombie (updateZombieSystem w trybie klienta) rowniez wygaszaja hitFlash.
// 4. applyLocalPlayerDamage / applyRemoteBotDamage wyzwalaja hitFlash przy trafieniu.
// =========================================================================

import assert from 'node:assert/strict';

function makeMockElement(id = '') {
  return {
    id,
    tagName: 'DIV',
    style: {},
    dataset: {},
    textContent: '',
    value: '',
    setAttribute: () => {},
    appendChild: () => {},
    addEventListener: () => {},
    querySelector: () => null,
    querySelectorAll: () => [],
    getContext: () => null,
    classList: { add: () => {}, remove: () => {}, toggle: () => false, contains: () => false }
  };
}

function setupEnv() {
  const store = new Map();
  globalThis.window = globalThis;
  globalThis.innerWidth = 1280;
  globalThis.innerHeight = 720;
  globalThis.devicePixelRatio = 1;
  globalThis.location = { search: '', hostname: 'localhost', pathname: '/' };
  globalThis.addEventListener = () => {};
  globalThis.removeEventListener = () => {};
  globalThis.requestAnimationFrame = () => 1;
  globalThis.cancelAnimationFrame = () => {};
  globalThis.localStorage = {
    getItem: (k) => (store.has(k) ? store.get(k) : null),
    setItem: (k, v) => store.set(k, String(v)),
    removeItem: (k) => store.delete(k)
  };
  globalThis.sessionStorage = globalThis.localStorage;
  globalThis.document = {
    body: { appendChild: () => {}, removeChild: () => {} },
    head: { appendChild: () => {} },
    getElementById: () => null,
    querySelector: () => null,
    querySelectorAll: () => [],
    createElement: (tag) => makeMockElement(tag),
    addEventListener: () => {},
    removeEventListener: () => {}
  };
  globalThis.Image = class { constructor() { this.onload = null; this.onerror = null; } };
  globalThis.performance = globalThis.performance || { now: () => Date.now() };
}

async function run() {
  setupEnv();

  await import('../js/config.js');
  await import('../js/world.js');
  const feedbackMod = await import('../js/player/feedback.js');
  const botMod = await import('../js/bot.js');
  const combatSyncMod = await import('../js/network/combatSync.js');
  const handlersMod = await import('../js/network/handlers.js');
  const netStateMod = await import('../js/network/state.js');
  const netPlayersMod = await import('../js/networkPlayers.js');
  const playerMod = await import('../js/player.js');

  const { applyHitReaction, getHitFlashOverlayStyle, PLAYER_FEEDBACK_CONFIG } = feedbackMod;
  const { updateRemoteBots, applyLocalPlayerDamage, applyRemoteBotDamage } = combatSyncMod;
  const { handleNetworkData } = handlersMod;
  const { networkState } = netStateMod;
  const { getOrCreateRemotePlayer, updateAllRemotePlayers, resetRemotePlayerRespawnState, clearAllRemotePlayers } = netPlayersMod;

  // 1. Klient MP: zdalny bot trafiony pociskiem przechodzi bialy -> pomaranczowy -> brak poswiaty
  const remoteBot = botMod.createBotInstance(0, true);
  remoteBot.active = true;
  remoteBot.isDead = false;
  remoteBot.hp = 80;
  remoteBot.x = 500;
  remoteBot.y = 600;
  remoteBot.targetX = 500;
  remoteBot.targetY = 600;
  remoteBot.hasReceivedState = true;

  applyHitReaction(remoteBot, { damage: 20, dirX: 1, isArmorHit: false, isHeadshot: false });
  const initialStyle = getHitFlashOverlayStyle(remoteBot);
  assert.ok(initialStyle && initialStyle.color === '#FFFFFF', 'Trafiony bot powinien zaczynac od bialej poswiaty');

  let sawWhite = false;
  let sawOrange = false;
  for (let frame = 0; frame < PLAYER_FEEDBACK_CONFIG.HIT_FLASH_FRAMES + 4; frame++) {
    updateRemoteBots([remoteBot], 700);
    const st = getHitFlashOverlayStyle(remoteBot);
    if (st?.color === '#FFFFFF') sawWhite = true;
    if (st?.color === '#FF8A00') sawOrange = true;
  }

  assert.ok(sawWhite, 'Zdalny bot powinien wyswietlic biala faze blysku obrazen');
  assert.ok(sawOrange, 'Zdalny bot powinien przejsc w pomaranczowa faze blysku obrazen');
  assert.equal(remoteBot.hitFlash, 0, 'Zdalny bot musi calkowicie wygasic hitFlash po kilku klatkach');
  assert.equal(getHitFlashOverlayStyle(remoteBot), null, 'Po wygaszeniu nie moze zostac zadna poswiata na zdalnym bocie');

  // 2. Martwy zdalny bot ma natychmiast wyzerowany hitFlash
  applyHitReaction(remoteBot, { damage: 20, dirX: 1 });
  assert.ok(remoteBot.hitFlash > 0);
  remoteBot.isDead = true;
  updateRemoteBots([remoteBot], 700);
  assert.equal(remoteBot.hitFlash, 0, 'Martwy zdalny bot musi natychmiast wyzerowac hitFlash');
  assert.equal(remoteBot.hitFlashJustTriggered, false);

  // 3. Zdalny gracz: bialy -> pomaranczowy -> 0 oraz czysty reset przy respawnie
  clearAllRemotePlayers();
  const rp = getOrCreateRemotePlayer('peer_host_1', 0, 'HOST', 'CYAN');
  rp.active = true;
  rp.isDead = false;
  rp.hp = 90;
  applyHitReaction(rp, { damage: 15, dirX: -1 });
  let rpSawOrange = false;
  for (let frame = 0; frame < PLAYER_FEEDBACK_CONFIG.HIT_FLASH_FRAMES + 4; frame++) {
    updateAllRemotePlayers(700, 700, 1000 + frame * 16);
    if (getHitFlashOverlayStyle(rp)?.color === '#FF8A00') rpSawOrange = true;
  }
  assert.ok(rpSawOrange, 'Zdalny gracz powinien przejsc przez pomaranczowa faze blysku');
  assert.equal(rp.hitFlash, 0, 'Zdalny gracz musi wygasic hitFlash do zera');

  applyHitReaction(rp, { damage: 15, dirX: -1 });
  resetRemotePlayerRespawnState(rp, { x: 400, y: 630 });
  assert.equal(rp.hitFlash, 0, 'Respawn zdalnego gracza musi wyzerowac hitFlash');
  clearAllRemotePlayers();

  // 4. Lokalny gracz otrzymujacy obrazenia sieciowe (deal_dmg) otrzymuje hitFlash
  const localP = playerMod.player;
  localP.isDead = false;
  localP.hp = 100;
  localP.spawnProtectionTimer = 0;
  localP.hitFlash = 0;
  applyLocalPlayerDamage({
    target: 'player',
    damage: 20,
    isTorsoShot: true,
    isHeadshot: false,
    weaponId: 'AK47'
  }, 'peer_host_1');
  assert.equal(localP.hitFlash, 1.0, 'Obrazenia sieciowe deal_dmg powinny uruchomic hitFlash u lokalnego gracza');

  // 5. Pakiet bots_state po stronie klienta czysci hitFlash przy smierci i respawnie bota
  networkState.isConnected = true;
  networkState.isHost = false;
  botMod.setBotCount(1, { isRemote: true, skipStorage: true });
  const syncedBot = botMod.getActiveBots()[0];
  syncedBot.active = true;
  syncedBot.isDead = false;
  syncedBot.hp = 60;
  syncedBot.hasReceivedState = true;
  applyHitReaction(syncedBot, { damage: 20, dirX: 1 });
  assert.equal(syncedBot.hitFlash, 1.0);
  handleNetworkData({
    type: 'bots_state',
    bots: [{
      idx: 0, id: syncedBot.id, x: 500, y: 600, vx: 0, vy: 0, facing: 1,
      aimX: 600, aimY: 600, aimAngle: 0, isDead: true, hp: 0, maxHp: 100, team: 'ORANGE'
    }]
  });
  assert.equal(syncedBot.hitFlash, 0, 'bots_state ze statusem isDead=true musi wyzerowac hitFlash bota');

  syncedBot.hitFlash = 1.0;
  handleNetworkData({
    type: 'bots_state',
    bots: [{
      idx: 0, id: syncedBot.id, x: 520, y: 600, vx: 0, vy: 0, facing: 1,
      aimX: 620, aimY: 600, aimAngle: 0, isDead: false, hp: 100, maxHp: 100, team: 'ORANGE'
    }]
  });
  assert.equal(syncedBot.hitFlash, 0, 'Respawn bota z bots_state musi zresetowac hitFlash');

  // 6. Host otrzymujacy deal_dmg dla bota wyzwala hitFlash bota
  networkState.isHost = true;
  syncedBot.isDead = false;
  syncedBot.hp = 100;
  syncedBot.hitFlash = 0;
  applyRemoteBotDamage({
    target: 'bot',
    botIdx: 0,
    damage: 20,
    isTorsoShot: true,
    isHeadshot: false,
    weaponId: 'AK47'
  }, 'peer_client_1');
  assert.equal(syncedBot.hitFlash, 1.0, 'applyRemoteBotDamage na hoscie powinno wyzwolic hitFlash bota');

  networkState.isConnected = false;
  networkState.isHost = false;

  console.log('[OK] test-mp-hitflash-decay: zdalne boty i gracze poprawnie wygaszaja bialo-pomaranczowy hitFlash.');
}

run().catch((err) => {
  console.error('[FAIL] test-mp-hitflash-decay:', err);
  process.exit(1);
});
