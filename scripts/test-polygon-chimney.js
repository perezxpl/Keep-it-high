// =========================================================================
// TEST-POLYGON-CHIMNEY.JS - TEST REGRESYJNY PRZELOTU JETPACKIEM PRZEZ KOMIN A1
// Weryfikuje brak teleportu w dol (dy <= 30 px/klatke) przy ocieraniu sie o skosne
// sciany poligonow a1_north_peak_west / a1_north_peak_east, plynne wyjscie ponad
// grzbiet oraz brak falszywego onGround=true przy kontakcie od spodu skaly.
// =========================================================================

import assert from 'assert';

if (typeof globalThis.window === 'undefined') {
  globalThis.window = {
    innerWidth: 1280,
    innerHeight: 720,
    devicePixelRatio: 1,
    location: { search: '' },
    addEventListener: () => {},
    removeEventListener: () => {}
  };
}
if (typeof globalThis.document === 'undefined') {
  globalThis.document = {
    getElementById: () => null,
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
const { switchArena, checkPlayerPlatformLanding } = await import('../js/obstacles.js');
const { isPolygonEdgeWalkable } = await import('../js/obstacles/polygonCollision.js');
const { ARENA_1_MOUNTAINS } = await import('../js/arenas/arena1/layout.js');

switchArena('ARENA_1', null, []);

function simulateChimneyAscent(label, startX, startY, thrustX) {
  const p = {
    x: startX,
    y: startY,
    w: 26,
    h: 72,
    vx: 0,
    vy: 0,
    airVx: 0,
    onGround: false,
    isJumping: true,
    currentGroundY: null,
    currentPlatform: null,
    dropThroughTimer: 0,
    staggerTimer: 0
  };

  let maxDownStep = 0;
  let minYReached = p.y;
  let grazedWall = false;

  for (let f = 0; f < 320; f++) {
    const prevY = p.y;
    const prevX = p.x;
    // Realistyczny ciag jetpacka w gore + ukosny ciag w strone sciany komina (z ominieciem poziomego nawisu y=975)
    const effThrustX = (thrustX > 0 && p.y > 965 && p.x > 965) ? -0.35 : thrustX;
    p.vy = Math.max(-6.2, p.vy - 0.55);
    p.vx = Math.max(-5.2, Math.min(5.2, p.vx * 0.86 + effThrustX));
    p.x += p.vx;
    p.y += p.vy;

    checkPlayerPlatformLanding(p, 3960);

    const frameDy = p.y - prevY;
    if (frameDy > maxDownStep) maxDownStep = frameDy;
    if (Math.abs((p.x - prevX) - p.vx) > 0.25) grazedWall = true;
    if (p.y < minYReached) minYReached = p.y;

    assert.ok(
      frameDy <= 30,
      `${label}: wykryto teleport w dol w klatce ${f}! dy=${frameDy.toFixed(1)} px (prevY=${prevY.toFixed(1)} -> y=${p.y.toFixed(1)}, x=${p.x.toFixed(1)})`
    );

    if (p.y < 540) break;
  }

  assert.ok(minYReached < 580, `${label}: gracz musi plynnie wyjsc ponad grzbiet Polnocnego Szczytu (minY=${minYReached.toFixed(1)})`);
  console.log(`PASS [${label}]: minY=${minYReached.toFixed(1)}, maxDownStep=${maxDownStep.toFixed(2)} px, grazedWall=${grazedWall}`);
}

console.log('--- TEST 1: Przelot jetpackiem w gore komina z ciagiem w lewo (sciana a1_north_peak_west) ---');
simulateChimneyAscent('CHIMNEY_LEFT_WALL', 1005, 1460, -0.42);

console.log('--- TEST 2: Przelot jetpackiem w gore komina z ciagiem w prawo (sciana a1_north_peak_east) ---');
simulateChimneyAscent('CHIMNEY_RIGHT_WALL', 1005, 1460, 0.42);

console.log('--- TEST 3: Kontakt z dolnym czubkiem skaly od spodu NIE daje falszywego onGround=true ---');
const northWest = ARENA_1_MOUNTAINS.find(m => m.id === 'a1_north_peak_west');
assert.ok(northWest, 'Brak a1_north_peak_west');
const tipBot = {
  x: 877,
  y: 1412,
  w: 26,
  h: 72,
  vx: 0,
  vy: -4.8,
  airVx: 0,
  onGround: false,
  isJumping: true,
  currentGroundY: null,
  currentPlatform: null,
  dropThroughTimer: 0,
  staggerTimer: 0
};
for (let f = 0; f < 10; f++) {
  const prevY = tipBot.y;
  tipBot.vy = -4.8;
  tipBot.y += tipBot.vy;
  checkPlayerPlatformLanding(tipBot, 3960);
  assert.strictEqual(tipBot.onGround, false, `Kontakt z dolnym czubkiem skaly od spodu NIE moze ustawic onGround=true (klatka ${f})`);
  assert.ok(tipBot.y - prevY <= 30, `Brak teleportu w dol przy kontakcie ze spodem skaly (dy=${(tipBot.y - prevY).toFixed(1)})`);
}

console.log('--- TEST 4: Stanie, chodzenie i skok na wewnetrznej polce pod nawisem (poza surfacePoints) ---');
// Wewnetrzna polka w kominie na a1_north_peak_west: { x: 923, y: 1216 } -> { x: 988, y: 1210 } (pod nawisem grzbietu y=630)
const ledgeEdgeIdx = northWest.polygon.findIndex((pt, idx) => {
  const nxt = northWest.polygon[(idx + 1) % northWest.polygon.length];
  return pt.x === 923 && pt.y === 1216 && nxt.x === 988 && nxt.y === 1210;
});
assert.ok(ledgeEdgeIdx >= northWest.surfacePoints.length, 'Polka w kominie musi znajdowac sie poza surfacePoints (w restPolygonPoints)');
assert.strictEqual(isPolygonEdgeWalkable(northWest.polygon, ledgeEdgeIdx), true, 'isPolygonEdgeWalkable musi zwrocic true dla plaskiej polki w kominie');

// Krawedzie strome, sufitowe i dolny czubek musza zwracac false
const steepIdx = northWest.polygon.findIndex((pt, idx) => {
  const nxt = northWest.polygon[(idx + 1) % northWest.polygon.length];
  return pt.x === 988 && pt.y === 1210 && nxt.x === 967 && nxt.y === 1292;
});
const bottomIdx = northWest.polygon.findIndex((pt, idx) => {
  const nxt = northWest.polygon[(idx + 1) % northWest.polygon.length];
  return pt.x === 919 && pt.y === 1418 && nxt.x === 858 && nxt.y === 1414;
});
assert.ok(steepIdx >= 0 && bottomIdx >= 0);
assert.strictEqual(isPolygonEdgeWalkable(northWest.polygon, steepIdx), false, 'Pionowa sciana poligonu NIE moze byc chodzona');
assert.strictEqual(isPolygonEdgeWalkable(northWest.polygon, bottomIdx), false, 'Dolny czubek / spod skaly NIE moze byc chodzony');

// Upuszczenie postaci nad wewnetrzna polka (pod gornym nawisem y=638 -> nie moze przeskoczyc na grzbiet ani spasc)
const ledgePlayer = {
  x: 904,
  y: 1110,
  w: 26,
  h: 72,
  vx: 0,
  vy: 0,
  airVx: 0,
  onGround: false,
  isJumping: true,
  currentGroundY: null,
  currentPlatform: null,
  dropThroughTimer: 0,
  staggerTimer: 0
};
for (let f = 0; f < 30; f++) {
  ledgePlayer.vy = Math.min(10, ledgePlayer.vy + 0.42);
  ledgePlayer.y += ledgePlayer.vy;
  checkPlayerPlatformLanding(ledgePlayer, 3960);
}
assert.strictEqual(ledgePlayer.onGround, true, 'Postac musi wyladowac i stanac na wewnetrznej polce w kominie');
const landedFeetY = ledgePlayer.y + ledgePlayer.h;
assert.ok(landedFeetY >= 1206 && landedFeetY <= 1224, `Stopy musza stac na polce y~1210..1216, bez teleportu na gorny nawis (feetY=${landedFeetY.toFixed(1)})`);

// Chod poziomy w prawo po wewnetrznej polce
const walkStartX = ledgePlayer.x;
for (let f = 0; f < 10; f++) {
  ledgePlayer.vx = 2.4;
  ledgePlayer.x += ledgePlayer.vx;
  ledgePlayer.vy += 0.42;
  ledgePlayer.y += ledgePlayer.vy;
  checkPlayerPlatformLanding(ledgePlayer, 3960);
  assert.strictEqual(ledgePlayer.onGround, true, `Postac musi pozostac onGround podczas chodu po wewnetrznej polce (klatka ${f})`);
}
assert.ok(ledgePlayer.x > walkStartX + 18, `Postac musi przejsc poziomo po polce (dx=${(ledgePlayer.x - walkStartX).toFixed(1)})`);

// Normalny wyskok w gore z wewnetrznej polki
const jumpStartY = ledgePlayer.y;
ledgePlayer.vy = -8.5;
ledgePlayer.isJumping = true;
ledgePlayer.onGround = false;
for (let f = 0; f < 6; f++) {
  ledgePlayer.vy += 0.38;
  ledgePlayer.y += ledgePlayer.vy;
  checkPlayerPlatformLanding(ledgePlayer, 3960);
}
assert.ok(ledgePlayer.y < jumpStartY - 30, `Postac musi normalnie podskoczyc z wewnetrznej polki (dy=${(ledgePlayer.y - jumpStartY).toFixed(1)})`);

console.log('[OK] test-polygon-chimney: brak teleportu w dol w kominie Polnocnego Szczytu, plynny slizg MTV, chodzone polki pod nawisami i brak falszywego onGround od spodu.');
