// =========================================================================
// TEST-RESPAWN-POSE.JS - TEST REGRESYJNY POZY PO RESPAWNIE (GRACZ/BOT/MP)
// Weryfikuje, ze po zgonie w skrajnej pozie (przechyl, kucanie, jetpack,
// knockback, celowanie w dol, ragdoll) respawn przez realne sciezki od 1. klatki
// ustawia postac idealnie prosto (0 przechylu, 0 predkosci, neutralny aim, GPU OK).
// =========================================================================

import assert from 'assert';

if (typeof globalThis.window === 'undefined') {
  globalThis.window = {
    innerWidth: 1113,
    innerHeight: 513,
    devicePixelRatio: 1,
    location: { search: '' },
    addEventListener: () => {},
    removeEventListener: () => {}
  };
}
if (typeof globalThis.document === 'undefined') {
  globalThis.document = {
    getElementById: () => null,
    querySelector: () => null,
    createElement: () => ({ width: 0, height: 0, getContext: () => null }),
    addEventListener: () => {}
  };
}
if (typeof globalThis.performance === 'undefined') {
  globalThis.performance = { now: () => Date.now() };
}
if (typeof globalThis.Image === 'undefined') {
  globalThis.Image = class { constructor() { this.complete = false; this.naturalWidth = 0; this.naturalHeight = 0; } };
}

await import('../js/config.js');
await import('../js/world.js');
const { createPlayerInstance } = await import('../js/player/state.js');
const { resetCharacterPoseToStanding } = await import('../js/player/spawnGrounder.js');
const { handlePlayerDeath } = await import('../js/player/death.js');
const { resetCombatantMatchState } = await import('../js/player/matchReset.js');
const { resetRemotePlayerRespawnState, getOrCreateRemotePlayer } = await import('../js/networkPlayers.js');
const { switchArena } = await import('../js/obstacles.js');
const { smoothAndFinalizePose } = await import('../js/player/renderer/poseSolver.js');

switchArena('ARENA_1', null, []);

function corruptEntityIntoExtremeDeathPose(ent) {
  ent.hp = 0;
  ent.isDead = true;
  ent.respawnTimer = 1;
  ent._droppedWeaponThisDeath = true;
  ent.vx = 18.5;
  ent.vy = -14.2;
  ent.airVx = 18.5;
  ent.knockbackVx = 12;
  ent.knockbackVy = -8;
  ent.knockbackTimer = 28;
  ent.staggerTimer = 35;
  ent.isCrouching = true;
  ent.crouchToggled = true;
  ent.crouchAmount = 1.0;
  ent.isProne = true;
  ent.isRolling = true;
  ent.isSliding = true;
  ent.isJetpacking = true;
  ent.jetpackActive = true;
  ent.flying = true;
  ent.isJumping = true;
  ent.onVine = true;
  ent.vineId = 'a1_vine_north_to_east';
  ent.torsoTilt = 1.48;
  ent.headPitch = 0.85;
  ent.corpseAngle = 1.52;
  ent.deathTilt = 1.45;
  ent.visualTilt = 1.3;
  ent.targetTilt = 1.2;
  ent.bodyAngle = 1.1;
  ent.angle = 0.9;
  ent.lean = 0.8;
  ent.rotation = 1.4;
  ent.deathAngle = 1.5;
  ent.fallAngle = 0.9;
  ent.renderAngle = 1.2;
  ent.aimAngle = 1.42; // skrajnie w dol
  ent.recoil = 4.5;
  ent.recoilOffset = 6.0;
  ent.muzzleRise = 0.35;
  ent.kickback = 5.2;
  ent.kickState = 'SWING';
  ent.meleeState = { active: true, timer: 12 };
  ent.ragdoll = null;
  ent.pose = {
    initialized: true,
    torsoTilt: 1.52,
    shoulderTilt: 0.9,
    headPitch: 0.7,
    footFrontX: 10,
    footFrontY: 20,
    footBackX: -30,
    footBackY: 20,
    footFrontAnkle: 0.6,
    footBackAnkle: -0.6,
    effAnkleFront: 0.6,
    effAnkleBack: -0.6,
    armFrontSwing: 1.2,
    armFrontElbow: 0.1,
    armBackSwing: -1.1,
    armBackElbow: 0.1,
    flexFront: 0.8,
    flexBack: 0.8,
    isStationaryCorpse: true
  };
  if (ent.rocketBoots) ent.rocketBoots.dashing = true;
}

function assertCleanStandingPose(label, ent) {
  assert.strictEqual(ent.isDead, false, `${label}: isDead musi byc false`);
  assert.strictEqual(ent.ragdoll, null, `${label}: ragdoll musi byc null`);
  assert.strictEqual(ent.vx, 0, `${label}: vx musi byc 0 (jest ${ent.vx})`);
  assert.strictEqual(ent.vy, 0, `${label}: vy musi byc 0 (jest ${ent.vy})`);
  assert.strictEqual(ent.airVx, 0, `${label}: airVx musi byc 0`);
  assert.strictEqual(ent.knockbackTimer, 0, `${label}: knockbackTimer musi byc 0`);
  assert.strictEqual(ent.staggerTimer, 0, `${label}: staggerTimer musi byc 0`);
  assert.strictEqual(ent.isCrouching, false, `${label}: isCrouching musi byc false`);
  assert.strictEqual(ent.crouchToggled, false, `${label}: crouchToggled musi byc false`);
  assert.strictEqual(ent.isProne, false, `${label}: isProne musi byc false`);
  assert.strictEqual(ent.isJetpacking, false, `${label}: isJetpacking musi byc false`);
  assert.strictEqual(ent.jetpackActive, false, `${label}: jetpackActive musi byc false`);
  assert.strictEqual(ent.isJumping, false, `${label}: isJumping musi byc false`);
  assert.strictEqual(ent.onVine, false, `${label}: onVine musi byc false`);
  assert.strictEqual(ent.torsoTilt, 0, `${label}: torsoTilt musi byc 0`);
  assert.strictEqual(ent.headPitch, 0, `${label}: headPitch musi byc 0`);
  assert.strictEqual(ent.corpseAngle, 0, `${label}: corpseAngle musi byc 0`);
  assert.strictEqual(ent.deathTilt, 0, `${label}: deathTilt musi byc 0`);
  assert.strictEqual(ent.visualTilt, 0, `${label}: visualTilt musi byc 0`);
  assert.strictEqual(ent.bodyAngle, 0, `${label}: bodyAngle musi byc 0`);
  assert.strictEqual(ent.renderAngle, 0, `${label}: renderAngle musi byc 0`);
  assert.strictEqual(ent.recoil, 0, `${label}: recoil musi byc 0`);
  assert.strictEqual(ent.kickState, 'IDLE', `${label}: kickState musi byc IDLE`);
  assert.strictEqual(ent.meleeState, null, `${label}: meleeState musi byc null`);
  const expectedAim = ent.facing === -1 ? Math.PI : 0;
  assert.ok(Math.abs(ent.aimAngle - expectedAim) < 1e-6, `${label}: aimAngle (${ent.aimAngle}) musi byc neutralny (${expectedAim})`);
  assert.strictEqual(ent.pose.initialized, false, `${label}: pose.initialized musi byc false (zero lerpa z trupa)`);
  assert.strictEqual(ent.pose.torsoTilt, 0, `${label}: pose.torsoTilt musi byc 0`);
}

console.log('--- TEST 1: Respawn gracza lokalnego przez handlePlayerDeath ---');
const localPlayer = createPlayerInstance({ isBot: false, team: 'CYAN', x: 500, y: 700 });
corruptEntityIntoExtremeDeathPose(localPlayer);
localPlayer.respawnTimer = 2;
handlePlayerDeath(localPlayer, 3960, [localPlayer]); // tworzy prawdziwy ragdoll
assert.ok(localPlayer.ragdoll !== null, 'LOCAL_PLAYER: podczas zgonu ragdoll powinien powstac');
localPlayer.isCrouching = true;
localPlayer.crouchToggled = true;
localPlayer.isJetpacking = true;
localPlayer.torsoTilt = 1.45;
localPlayer.aimAngle = 1.42;
localPlayer.knockbackTimer = 25;
localPlayer.pose.initialized = true;
localPlayer.pose.torsoTilt = 1.5;
localPlayer.respawnTimer = 1;
handlePlayerDeath(localPlayer, 3960, [localPlayer]); // faktyczny respawn
assertCleanStandingPose('LOCAL_PLAYER', localPlayer);

// Weryfikacja klatki 0 w poseSolver: brak dziedziczenia starego przechyłu trupa!
const targets = {
  hipX: localPlayer.x + 13,
  hipY: localPlayer.y + 42,
  footFrontX: localPlayer.x + 18,
  footFrontY: localPlayer.y + 70,
  footFrontAnkle: 0,
  footBackX: localPlayer.x + 8,
  footBackY: localPlayer.y + 70,
  footBackAnkle: 0,
  frontSwing: 0.05,
  frontElbow: 0.3,
  backSwing: -0.03,
  backElbow: 0.25,
  hasActiveWeapon: true
};
smoothAndFinalizePose(localPlayer, targets, localPlayer.x + 13, localPlayer.y + 70, 0, true, 1, 0, localPlayer.facing, true);
assert.ok(Math.abs(localPlayer.pose.torsoTilt) < 0.05, `Klatka 0 poseSolver nie moze dziedziczyc przechylu trupa (torsoTilt=${localPlayer.pose.torsoTilt})`);

console.log('--- TEST 2: Respawn bota AI przez handlePlayerDeath ---');
const aiBot = createPlayerInstance({ isBot: true, active: true, team: 'ORANGE', x: 1500, y: 700 });
corruptEntityIntoExtremeDeathPose(aiBot);
handlePlayerDeath(aiBot, 3960, [localPlayer, aiBot]);
assertCleanStandingPose('AI_BOT', aiBot);

console.log('--- TEST 3: Respawn zdalnego gracza MP (przejscie dead -> alive) ---');
const remoteRp = getOrCreateRemotePlayer('peer_pose_test', 1, 'REMOTE_1', 'ORANGE');
corruptEntityIntoExtremeDeathPose(remoteRp);
remoteRp.ragdoll = { active: true };
resetRemotePlayerRespawnState(remoteRp, { x: 2600, y: 340, onGround: true, currentGroundY: 410 });
assertCleanStandingPose('REMOTE_MP_PLAYER', remoteRp);

console.log('--- TEST 4: Reset rundy / areny (resetCombatantMatchState) ---');
corruptEntityIntoExtremeDeathPose(localPlayer);
localPlayer.ragdoll = { active: true };
resetCombatantMatchState(localPlayer);
assertCleanStandingPose('MATCH_RESET', localPlayer);

console.log('[OK] test-respawn-pose: gracz lokalny, bot AI, zdalny gracz MP i reset rundy stoja idealnie prosto od klatki 0 po respie.');
