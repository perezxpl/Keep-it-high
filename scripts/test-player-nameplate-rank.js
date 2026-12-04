// =============================================================================
// SCRIPTS/TEST-PLAYER-NAMEPLATE-RANK.JS - TESTY RANG I TABLICZEK NAD GLOWA
// Weryfikuje:
// 1. mapowanie XP/poziomu na odznake rangi dla wszystkich 12 progow rang,
// 2. synchronizacje nicku i rangi w p_state i init_sync (+ fallback przy braku),
// 3. renderowanie tabliczki (odznaka + nick) nad zywym graczem zdalnym i botem,
//    czyste save/restore, pozycjonowanie przy kucaniu i pomijanie isDead:true.
// =============================================================================

import assert from 'node:assert';

globalThis.window = globalThis;
globalThis.addEventListener = () => {};
globalThis.removeEventListener = () => {};
globalThis.innerWidth = 1920;
globalThis.innerHeight = 1080;
globalThis.devicePixelRatio = 1;
globalThis.document = {
  createElement: () => ({
    getContext: () => null,
    width: 1920,
    height: 1080,
    style: {}
  }),
  getElementById: () => null,
  querySelector: () => null,
  querySelectorAll: () => [],
  addEventListener: () => {},
  removeEventListener: () => {}
};
globalThis.Image = class {
  constructor() {
    this.naturalWidth = 128;
    this.naturalHeight = 128;
    this.width = 128;
    this.height = 128;
    this.complete = true;
    this.src = '';
  }
};

function createTrackedMockCtx() {
  let saveDepth = 0;
  const ops = [];
  const texts = [];
  const rects = [];
  const scales = [];
  const translates = [];
  const alphas = [];

  return {
    ops,
    texts,
    rects,
    scales,
    translates,
    alphas,
    get saveDepth() { return saveDepth; },
    font: '',
    fillStyle: '',
    strokeStyle: '',
    lineWidth: 1,
    lineCap: 'butt',
    lineJoin: 'miter',
    textAlign: 'left',
    textBaseline: 'alphabetic',
    globalAlpha: 1,
    save() {
      saveDepth++;
      ops.push('save');
    },
    restore() {
      saveDepth--;
      ops.push('restore');
    },
    translate(x, y) {
      translates.push({ x, y });
    },
    scale(sx, sy) {
      scales.push({ sx, sy });
    },
    beginPath() {},
    closePath() {},
    moveTo() {},
    lineTo() {},
    quadraticCurveTo() {},
    rect(x, y, w, h) { rects.push({ x, y, w, h }); },
    roundRect(x, y, w, h) { rects.push({ x, y, w, h }); },
    fillRect(x, y, w, h) { ops.push({ type: 'fillRect', x, y, w, h, fill: this.fillStyle }); },
    fill() {
      alphas.push(this.globalAlpha);
    },
    stroke() {},
    measureText(str) {
      return { width: String(str).length * 6.4 };
    },
    fillText(str, x, y) {
      texts.push({ str, x, y, fillStyle: this.fillStyle, alpha: this.globalAlpha });
    }
  };
}

async function run() {
  await import('../js/config.js');
  await import('../js/world.js');
  await import('../js/player.js');
  const {
    RANKS,
    resolveRankBadgeInfo,
    resolveDeterministicBotRank
  } = await import('../js/progression.js');
  const {
    remotePlayers,
    clearAllRemotePlayers,
    handleNetworkData
  } = await import('../js/network.js');
  const {
    drawPlayerNameplate,
    resolveNameplateAnchor,
    resolveNameplatePalette
  } = await import('../js/player/renderer/nameplate.js');
  const { createBotInstance } = await import('../js/bot.js');

  console.log('--- TEST 1: Mapowanie XP i rankId na wszystkie 12 progow rang ---');
  assert.strictEqual(RANKS.length, 12, 'System powinien zawierac 12 stopni wojskowych');
  for (let i = 0; i < RANKS.length; i++) {
    const r = RANKS[i];
    const fromXp = resolveRankBadgeInfo(r.minXp);
    const fromId = resolveRankBadgeInfo(r.id);
    assert.strictEqual(fromXp.rankId, r.id, `Prog XP ${r.minXp} musi mapowac na ${r.id}`);
    assert.strictEqual(fromXp.rankIndex, i);
    assert.strictEqual(fromId.rankId, r.id);
    assert.strictEqual(fromId.tier, r.tier);
    assert.ok(fromId.insigniaType && fromId.tierColor, `Ranga ${r.id} musi posiadac styl odznaki`);
  }
  const fallbackRank = resolveRankBadgeInfo(null);
  assert.strictEqual(fallbackRank.rankId, 'SZEREGOWY');
  assert.strictEqual(fallbackRank.rankIndex, 0);
  const unknownRank = resolveRankBadgeInfo('NIEZNANA_RANGA');
  assert.strictEqual(unknownRank.rankId, 'SZEREGOWY');

  console.log('--- TEST 2: Synchronizacja nicku i rangi w init_sync i p_state (+ fallback) ---');
  clearAllRemotePlayers();
  handleNetworkData({
    type: 'init_sync',
    hostProfile: {
      id: 'host_sock_1',
      slotIndex: 0,
      name: 'MajorKowal',
      team: 'ORANGE',
      classId: 'ENFORCER',
      rankId: 'MAJOR',
      rankXp: 18500
    }
  }, 'host_sock_1');

  const hostRp = remotePlayers.get('host_sock_1');
  assert.ok(hostRp, 'init_sync powinien zarejestrowac zdalnego hosta w remotePlayers');
  assert.strictEqual(hostRp.name, 'MajorKowal');
  assert.strictEqual(hostRp.rankId, 'MAJOR');
  assert.strictEqual(hostRp.rankIndex, 9);

  handleNetworkData({
    type: 'p_state',
    senderId: 'peer_new_2',
    slotIndex: 2,
    name: 'KapralTango',
    team: 'CYAN',
    rankId: 'KAPRAL',
    rankXp: 1200,
    x: 900,
    y: 420,
    vx: 0,
    vy: 0,
    facing: 1,
    hp: 100,
    maxHp: 100,
    isDead: false
  }, 'peer_new_2');

  const p2 = remotePlayers.get('peer_new_2');
  assert.ok(p2);
  assert.strictEqual(p2.name, 'KapralTango');
  assert.strictEqual(p2.rankId, 'KAPRAL');
  assert.strictEqual(p2.rankIndex, 2);

  // Starszy klient bez pola rankId/rankXp -> bezpieczny fallback do SZEREGOWY (0)
  handleNetworkData({
    type: 'p_state',
    senderId: 'legacy_peer_3',
    slotIndex: 3,
    name: 'LegacyPlayer',
    team: 'ORANGE',
    x: 1100,
    y: 420,
    vx: 0,
    vy: 0,
    facing: -1,
    hp: 100,
    maxHp: 100,
    isDead: false
  }, 'legacy_peer_3');

  const legacyRp = remotePlayers.get('legacy_peer_3');
  assert.ok(legacyRp);
  assert.strictEqual(legacyRp.name, 'LegacyPlayer');
  assert.strictEqual(legacyRp.rankId, 'SZEREGOWY');
  assert.strictEqual(legacyRp.rankIndex, 0);

  // Deterministyczna ranga bota nie zmienia sie miedzy klatkami
  const testBot = createBotInstance(1, true);
  assert.ok(testBot.rankId && testBot.name, 'Bot musi miec przypisany nick i range');
  assert.strictEqual(resolveDeterministicBotRank(1, testBot.name).rankId, testBot.rankId);

  console.log('--- TEST 3: Renderowanie tabliczki (odznaka + nick), kucanie, kolory TDM/FFA, save/restore, isDead ---');
  const localRef = { x: 850, y: 420, w: 24, h: 70, team: 'CYAN', isDead: false };
  const fakeCamDesktop = { x: 0, y: 0, zoom: 0.75, viewWidth: 2560, viewHeight: 1440 };

  // 3a. Zywy zdalny sojusznik -> rysuje odznake + nick
  const allyCtx = createTrackedMockCtx();
  p2.x = 900;
  p2.y = 420;
  p2.head = { x: 912, y: 404 };
  const drawnAlly = drawPlayerNameplate(allyCtx, p2, {
    localPlayer: localRef,
    camera: fakeCamDesktop,
    isMobile: false,
    isFFA: false,
    skipCulling: true
  });
  assert.strictEqual(drawnAlly, true);
  assert.strictEqual(allyCtx.saveDepth, 0, 'save/restore musi pozostac zrownowazone');
  assert.strictEqual(allyCtx.texts.length, 1);
  assert.strictEqual(allyCtx.texts[0].str, 'KapralTango');
  assert.strictEqual(resolveNameplatePalette(p2, localRef, false).isAlly, true);
  assert.strictEqual(resolveNameplatePalette(p2, localRef, true).isAlly, false, 'W FFA wszyscy rywale maja kolor wroga');

  // 3b. Zywy bot przeciwnika -> rysuje tabliczkę wroga (kolor wroga + zmniejszona przezroczystosc z daleka)
  testBot.x = 2400;
  testBot.y = 420;
  testBot.team = 'ORANGE';
  testBot.isDead = false;
  testBot.head = { x: 2412, y: 404 };
  const botCtx = createTrackedMockCtx();
  const drawnBot = drawPlayerNameplate(botCtx, testBot, {
    localPlayer: localRef,
    camera: fakeCamDesktop,
    isMobile: false,
    isFFA: false,
    skipCulling: true
  });
  assert.strictEqual(drawnBot, true);
  assert.strictEqual(botCtx.saveDepth, 0);
  assert.strictEqual(botCtx.texts[0].str, testBot.name);
  assert.ok(botCtx.alphas[0] < 0.7 && botCtx.alphas[0] >= 0.54, 'Daleki wrog powinien delikatnie przygasnac do ~0.55');

  // 3c. Kucanie i brak p.head obniza kotwice tabliczki razem z glowa
  const standAnchor = resolveNameplateAnchor({ x: 900, y: 420, w: 24, isCrouching: false, isProne: false });
  const crouchAnchor = resolveNameplateAnchor({ x: 900, y: 420, w: 24, isCrouching: true, isProne: false });
  assert.ok(crouchAnchor.y > standAnchor.y, 'Tabliczka przy kucaniu musi obnizyc sie wzgledem pozycji stojacej');

  // 3d. Zoom na mobile (844x390, zoom ~0.42) kompensuje skale czytelnie
  const mobCtx = createTrackedMockCtx();
  drawPlayerNameplate(mobCtx, p2, {
    localPlayer: localRef,
    camera: { x: 0, y: 0, zoom: 0.42 },
    isMobile: true,
    isFFA: false,
    skipCulling: true
  });
  assert.ok(mobCtx.scales[0].sx > 1.5, 'Maly zoom mobilny musi miec kompensacje skali');
  assert.strictEqual(mobCtx.saveDepth, 0);

  // 3e. Martwy gracz (isDead: true), lokalny gracz i zombie sa pomijane
  p2.isDead = true;
  const deadCtx = createTrackedMockCtx();
  assert.strictEqual(drawPlayerNameplate(deadCtx, p2, { localPlayer: localRef, skipCulling: true }), false);
  assert.strictEqual(deadCtx.texts.length, 0);
  assert.strictEqual(deadCtx.saveDepth, 0);

  assert.strictEqual(drawPlayerNameplate(deadCtx, localRef, { localPlayer: localRef, skipCulling: true }), false);
  assert.strictEqual(drawPlayerNameplate(deadCtx, { isZombie: true, isDead: false, name: 'Z' }, { localPlayer: localRef, skipCulling: true }), false);

  clearAllRemotePlayers();
  console.log('\n[SUKCES] Wszystkie testy rang, synchronizacji oraz tabliczek nad glowa przeszly!');
}

run().catch((err) => {
  console.error('[FAIL]', err);
  process.exit(1);
});
