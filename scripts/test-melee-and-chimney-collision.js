// =============================================================================
// SCRIPTS/TEST-MELEE-AND-CHIMNEY-COLLISION.JS
// 1. Odblokowanie obrotu (facing/aimAngle) podczas ataku bronia biala (PC + Dotyk)
//    + natychmiastowe podazanie ostrza i zachowanie limitu 1 trafienia na cel (hitTargets).
// 2. Uszczelnienie stromych czerwonych krawedzi wielokatow na gorze prawej sciany
//    komina ARENA_1 (a1_north_peak_east) przy spadaniu nogami z gory w dol.
// =============================================================================

import assert from 'node:assert/strict';

globalThis.window = globalThis.window || {
  innerWidth: 1280,
  innerHeight: 720,
  devicePixelRatio: 1,
  location: { search: '' },
  addEventListener() {},
  removeEventListener() {},
  deathmatchState: { mode: 'TDM' }
};
globalThis.document = globalThis.document || {
  getElementById() { return null; },
  createElement() { return { width: 64, height: 64, getContext() { return null; } }; },
  addEventListener() {}
};
globalThis.localStorage = globalThis.localStorage || {
  getItem() { return null; },
  setItem() {},
  removeItem() {}
};
globalThis.Image = globalThis.Image || class Image {
  constructor() {
    this.complete = false;
    this.naturalWidth = 0;
    this.naturalHeight = 0;
    this.src = '';
  }
};

const { setTouchDevice } = await import('../js/config.js');
await import('../js/world.js');
const { camera } = await import('../js/camera.js');
const { switchArena, checkPlayerPlatformLanding } = await import('../js/obstacles.js');
const {
  isPolygonEdgeWalkable,
  getPolygonEdgeOutwardNormal,
  pointInPolygon
} = await import('../js/obstacles/polygonCollision.js');
const { ARENA_1_MOUNTAINS } = await import('../js/arenas/arena1/layout.js');
const { player, updatePlayer } = await import('../js/player/index.js');
const {
  WEAPONS,
  startMeleeAttack,
  getWeaponHoldTransform
} = await import('../js/weapons.js');
const { leftStick, rightStick } = await import('../js/mobileControls.js');
const { updatePlayerInputAndCombat } = await import('../js/input/playerController.js');
const { mouseState, keys } = await import('../js/input/keyboardMouse.js');

function makeDummyEnemy(id, x, y, hp = 200) {
  return {
    id,
    x,
    y,
    w: 26,
    h: 70,
    vx: 0,
    vy: 0,
    facing: 1,
    hp,
    maxHp: hp,
    isDead: false,
    active: true,
    isBot: true,
    team: 'RED',
    onGround: true,
    isProne: false
  };
}

function resetMeleePlayer(weaponId, facing = 1) {
  player.x = 500;
  player.y = 400;
  player.w = 24;
  player.h = 70;
  player.vx = 0;
  player.vy = 0;
  player.facing = facing;
  player.yaw = facing === 1 ? 0 : Math.PI;
  player.isDead = false;
  player.isHolstered = false;
  player.isProne = false;
  player.isCrouching = false;
  player.onGround = true;
  player.isJumping = false;
  player.staggerTimer = 0;
  player.staggerRecoveryTimer = 0;
  player.meleeState = null;
  player.meleeNeedRelease = false;
  player.shootCooldown = 0;
  player.shootPoseTimer = 0;
  player.meleeTrail = [];
  player.knifeComboStep = null;
  player.knifeComboTimer = 0;
  player.macheteComboStep = null;
  player.macheteComboTimer = 0;
  player.axeThrown = false;
  player.currentWeapon = WEAPONS[weaponId];
  player.aimOffsetX = facing * 160;
  player.aimOffsetY = 0;
  player.aimX = player.x + player.w * 0.5 + player.aimOffsetX;
  player.aimY = player.y + player.h * 0.45;
  player.aimAngle = facing === 1 ? 0 : Math.PI;
  leftStick.active = false;
  leftStick.axisX = 0;
  leftStick.axisY = 0;
  rightStick.active = false;
  rightStick.axisX = 0;
  rightStick.axisY = 0;
  rightStick.power = 0;
  mouseState.lmbDown = false;
  mouseState.rmbDown = false;
  keys.left = false;
  keys.right = false;
  keys.up = false;
  keys.down = false;
  globalThis.window.player = player;
}

// =============================================================================
// TEST 1: Obrot postaci i hitboxa w trakcie animacji broni bialej (PC + Dotyk)
// =============================================================================
switchArena('ARENA_2');
globalThis.window.GAME_STATE = { current: 'PLAYING' };

for (const weaponId of ['KNIFE', 'MACHETE', 'AXE']) {
  // 1A. PC: atak w prawo (facing = +1), szybki ruch myszy w lewo w polowie zamachu
  setTouchDevice(false);
  resetMeleePlayer(weaponId, 1);
  const enemyRight = makeDummyEnemy('er', 536, 400, 200);
  const enemyLeft = makeDummyEnemy('el', 464, 400, 200);
  globalThis.window.bots = [enemyRight, enemyLeft];
  globalThis.window.getActiveBots = () => [enemyRight, enemyLeft];

  // Ustaw kursor po prawej, odpal zamach
  camera.x = 0;
  camera.y = 0;
  camera.zoom = 1;
  mouseState.screenX = 512 + 180;
  mouseState.screenY = 400 + 30;
  updatePlayerInputAndCombat('ARENA_2');
  updatePlayer(keys, leftStick, 470, null, null, player, [enemyRight, enemyLeft]);
  startMeleeAttack(player, WEAPONS[weaponId]);
  assert.ok(player.meleeState, `${weaponId} meleeState should start`);

  const cfg = player.meleeState.cfg;
  const maxTurnAtFrame = cfg.windupFrames + Math.max(1, Math.floor(cfg.activeFrames * 0.5));
  let rightHpAfterHit = 200;
  let turnedAtFrame = maxTurnAtFrame;

  for (let f = 1; f <= maxTurnAtFrame; f++) {
    updatePlayerInputAndCombat('ARENA_2');
    updatePlayer(keys, leftStick, 470, null, null, player, [enemyRight, enemyLeft]);
    if (enemyRight.hp < 200) {
      rightHpAfterHit = enemyRight.hp;
      turnedAtFrame = f;
      break;
    }
  }
  assert.ok(rightHpAfterHit < 200, `${weaponId} must hit enemy on the right before turning (hp=${rightHpAfterHit})`);

  // Obrot na lewo w srodku aktywnego zamachu (PC kursor po lewej)
  mouseState.screenX = Math.max(0, player.x - 180);
  updatePlayerInputAndCombat('ARENA_2');
  updatePlayer(keys, leftStick, 470, null, null, player, [enemyRight, enemyLeft]);
  assert.equal(player.facing, -1, `${weaponId} (PC): player.facing must flip immediately to -1 mid-swing`);

  const holdAfterTurn = getWeaponHoldTransform(player);
  assert.equal(holdAfterTurn.charFacing, -1, `${weaponId}: blade hold transform must follow facing = -1`);
  assert.ok(holdAfterTurn.bladeTip.x < player.x + player.w * 0.5,
    `${weaponId}: bladeTip must swing toward left side after turning`);

  // Dokonczenie klatek ACTIVE -> ma trafic wroga po lewej, bez ponownego bicia wroga po prawej!
  const remainingActive = Math.max(1, cfg.windupFrames + cfg.activeFrames - turnedAtFrame);
  for (let f = 0; f < remainingActive; f++) {
    // Nawet jesli probujemy wrocic na prawo na koncu zamachu, hitTargets musi zablokowac podwojne trafienie!
    if (f === remainingActive - 1 && enemyLeft.hp < 200) {
      mouseState.screenX = player.x + 180;
    }
    updatePlayerInputAndCombat('ARENA_2');
    updatePlayer(keys, leftStick, 470, null, null, player, [enemyRight, enemyLeft]);
  }
  assert.ok(enemyLeft.hp < 200, `${weaponId} (PC): turning left mid-swing must hit enemy behind player (left hp=${enemyLeft.hp})`);
  assert.equal(enemyRight.hp, rightHpAfterHit, `${weaponId} (PC): hitTargets must prevent double-hitting the same target in one swing`);

  // 1B. Dotyk: obrot lewym drazkiem w lewo gdy prawy drazek nieaktywny podczas ataku melee
  setTouchDevice(true);
  resetMeleePlayer(weaponId, 1);
  const touchEnemyRight = makeDummyEnemy('ter', 536, 400, 200);
  const touchEnemyLeft = makeDummyEnemy('tel', 464, 400, 200);
  globalThis.window.bots = [touchEnemyRight, touchEnemyLeft];
  globalThis.window.getActiveBots = () => [touchEnemyRight, touchEnemyLeft];

  startMeleeAttack(player, WEAPONS[weaponId]);
  leftStick.active = true;
  leftStick.axisX = -1.0; // wychylenie lewego drazka w lewo podczas ataku melee (rightStick nieaktywny)
  updatePlayerInputAndCombat('ARENA_2');
  updatePlayer(keys, leftStick, 470, null, null, player, [touchEnemyRight, touchEnemyLeft]);
  assert.equal(player.facing, -1, `${weaponId} (Touch): leftStick deflection mid-swing must unlock facing = -1 immediately`);

  for (let f = 0; f < cfg.windupFrames + cfg.activeFrames; f++) {
    updatePlayerInputAndCombat('ARENA_2');
    updatePlayer(keys, leftStick, 470, null, null, player, [touchEnemyRight, touchEnemyLeft]);
  }
  assert.ok(touchEnemyLeft.hp < 200, `${weaponId} (Touch): blade hitbox must immediately follow turned facing = -1 and hit left enemy`);
  assert.equal(touchEnemyRight.hp, 200, `${weaponId} (Touch): turning away before active frames must not hit right enemy`);
}

setTouchDevice(false);
globalThis.window.bots = [];
globalThis.window.getActiveBots = undefined;
console.log('  [PASS] Test 1: Melee mid-swing rotation unlocked (PC & Touch) with live hitbox tracking & single-hit hitTargets guard (KNIFE, MACHETE, AXE)');

// =============================================================================
// TEST 2: Uszczelnienie stromych czerwonych krawedzi komina ARENA_1
// =============================================================================
switchArena('ARENA_1');
const eastPeak = ARENA_1_MOUNTAINS.find((m) => m && m.id === 'a1_north_peak_east');
assert.ok(eastPeak && Array.isArray(eastPeak.polygon) && eastPeak.polygon.length >= 3, 'a1_north_peak_east must exist');
const eastPoly = eastPeak.polygon;

// Potwierdz strome czerwone krawedzie u gory prawej sciany komina: edge[44] (1074,636)->(1099,594) oraz ponizej
const steepChimneyEdges = [];
for (let i = 0; i < eastPoly.length; i++) {
  const a = eastPoly[i];
  const b = eastPoly[(i + 1) % eastPoly.length];
  if (a.x <= 1110 && b.x <= 1110 && a.y <= 900 && b.y <= 900 && !isPolygonEdgeWalkable(eastPoly, i)) {
    steepChimneyEdges.push({ i, a, b, norm: getPolygonEdgeOutwardNormal(eastPoly, i) });
  }
}
assert.ok(steepChimneyEdges.length >= 3, `Expected steep red edges on top-right chimney wall, got ${steepChimneyEdges.length}`);

// Upuszczenie gracza nogami z gory w dol przy roznych predkosciach vy = 6, 14, 24 oraz vx = 0 / +3
const dropScenarios = [
  ['topRed_x1076_vy6', 1064, 540, 0, 6],
  ['topRed_x1076_vy14', 1064, 540, 0, 14],
  ['topRed_x1076_vy24', 1064, 540, 0, 24],
  ['upperEdge_x1064_vy14_vx3', 1052, 575, 3, 14],
  ['midRed_x1058_vy14', 1046, 580, 0, 14],
  ['midRed_x1040_vy24_vx3', 1028, 635, 3, 24],
  ['lowerRed_x1028_vy24', 1016, 680, 3, 24]
];

for (const [label, x0, y0, vx0, vy0] of dropScenarios) {
  const dropP = {
    x: x0,
    y: y0,
    w: 24,
    h: 72,
    vx: vx0,
    vy: vy0,
    airVx: vx0,
    onGround: false,
    isJumping: true,
    currentPlatform: null,
    currentGroundY: null,
    dropThroughTimer: 0,
    staggerTimer: 0
  };

  for (let f = 0; f < 40; f++) {
    dropP.x += dropP.vx;
    dropP.y += dropP.vy;
    checkPlayerPlatformLanding(dropP, 3960);

    const cx = dropP.x + dropP.w * 0.5;
    const cy = dropP.y + dropP.h * 0.5;
    const feetY = dropP.y + dropP.h;

    assert.equal(pointInPolygon(cx, cy, eastPoly), false,
      `${label} frame=${f}: center (${cx.toFixed(1)},${cy.toFixed(1)}) penetrated a1_north_peak_east!`);
    assert.equal(pointInPolygon(cx, feetY - 1, eastPoly), false,
      `${label} frame=${f}: feet (${cx.toFixed(1)},${(feetY - 1).toFixed(1)}) penetrated a1_north_peak_east!`);
    assert.equal(pointInPolygon(dropP.x + dropP.w - 1, feetY - 1, eastPoly), false,
      `${label} frame=${f}: right foot penetrated a1_north_peak_east!`);
  }
}

// Stroma czerwona krawedz NIE moze przyklejac postaci na falszywym onGround przy zsuwaniu
{
  const redTestP = {
    x: 1064,
    y: 540,
    w: 24,
    h: 72,
    vx: 0,
    vy: 6,
    airVx: 0,
    onGround: false,
    isJumping: true,
    currentPlatform: null,
    currentGroundY: null,
    dropThroughTimer: 0,
    staggerTimer: 0
  };
  let touchedRed = false;
  for (let f = 0; f < 16; f++) {
    redTestP.y += redTestP.vy;
    checkPlayerPlatformLanding(redTestP, 3960);
    if (redTestP.x < 1063.5) {
      touchedRed = true;
      if (redTestP.y + redTestP.h < 950) {
        assert.equal(redTestP.onGround, false, `Player sliding down upper steep red wall (y=${(redTestP.y + redTestP.h).toFixed(1)}) must not stick as onGround=true`);
      }
    }
  }
  assert.ok(touchedRed, 'Falling onto top-right chimney steep red edge must push player outward (-x) toward chimney shaft');
}

// Regresja: zielona krawedz szczytowa (edge[0]) nadal przyjmuje ladowanie onGround = true
{
  const greenTestP = {
    x: 1115,
    y: 500,
    w: 24,
    h: 72,
    vx: 0,
    vy: 8,
    airVx: 0,
    onGround: false,
    isJumping: true,
    currentPlatform: null,
    currentGroundY: null,
    dropThroughTimer: 0,
    staggerTimer: 0
  };
  for (let f = 0; f < 10; f++) {
    greenTestP.y += greenTestP.vy;
    checkPlayerPlatformLanding(greenTestP, 3960);
  }
  assert.equal(greenTestP.onGround, true, 'Green walkable ridge edge[0] of a1_north_peak_east must remain cleanly walkable');
}

console.log(`  [PASS] Test 2: ARENA_1 chimney steep red-edge collision sealed across all ${dropScenarios.length} drop speeds/angles & walkable top ridge preserved`);
console.log('ALL MELEE & CHIMNEY COLLISION TESTS PASSED!');
