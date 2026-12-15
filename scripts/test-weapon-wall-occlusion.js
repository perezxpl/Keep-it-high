// =========================================================================
// TEST-WEAPON-WALL-OCCLUSION.JS
// Weryfikacja blokady strzelania/rzucania przez cienkie sciany (12 px),
// wizualnego cofania broni + dloni IK, braku regresji COVER oraz A2 FLOOR/lukow.
// =========================================================================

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
    height: 1080
  }),
  getElementById: () => null,
  querySelector: () => null,
  querySelectorAll: () => [],
  addEventListener: () => {},
  removeEventListener: () => {}
};
globalThis.Image = class {
  constructor() {
    this.naturalWidth = 64;
    this.naturalHeight = 64;
    this.width = 64;
    this.height = 64;
    this.complete = true;
    this.src = '';
  }
};
globalThis.performance = { now: () => Date.now() };
globalThis.localStorage = { getItem: () => null, setItem: () => {}, removeItem: () => {} };

await import('../js/config.js');
await import('../js/world.js');
const { createPlayerInstance } = await import('../js/player/state.js');
const { ARENA_PLATFORMS, switchArena } = await import('../js/obstacles.js');
const { isPolygonEdgeWalkable } = await import('../js/obstacles/polygonCollision.js');
const { getPolygonSignedArea2 } = await import('../js/dev/collisionEditorGeometry.js');
const {
  WEAPONS,
  bullets,
  shootWeapon,
  updateBullets,
  getWeaponHoldTransform,
  getMuzzlePosition
} = await import('../js/weapons.js');
const {
  computeMuzzleOcclusion,
  computeCrosshairAimHit,
  updateWeaponWallPullback
} = await import('../js/weapons/muzzleOcclusion.js');
const {
  activeFlameStreams,
  spawnFlamethrowerStream,
  clearFlamethrowerState
} = await import('../js/weapons/flamethrower.js');
const { RpgRocket, spawnRpgRocket } = await import('../js/weapons/rocket.js');
const { AeroSuperGrenade } = await import('../js/projectiles/grenade.js');
const { MolotovCocktail } = await import('../js/weapons/molotov.js');
const { ThrownTomahawk } = await import('../js/projectiles/tomahawk.js');
const { activeProjectiles } = await import('../js/projectiles/state.js');

function makeCombatant(x, y, facing = 1, weapon = WEAPONS.AK47) {
  const p = createPlayerInstance({ isIntro: false });
  p.x = x;
  p.y = y;
  p.w = 24;
  p.h = 70;
  p.vx = 0;
  p.vy = 0;
  p.facing = facing;
  p.onGround = true;
  p.groundY = y + p.h;
  p.currentGroundY = y + p.h;
  p.currentWeapon = weapon;
  p.isAiming = true;
  p.aimWeight = 1.0;
  p.shootCooldown = 0;
  p.hp = 100;
  p.maxHp = 100;
  p.team = 'P1';
  p.aimX = x + facing * 160;
  p.aimY = y + 20;
  return p;
}

switchArena('arena-2');

console.log('--- TEST 1: Cienka sciana 12 px (prostokat) - blokada pociskow, ognia, RPG i rzutow ---');
{
  const thinWall = {
    id: '_TEST_THIN_WALL_12PX',
    x: 500,
    y: 400,
    w: 12,
    h: 120,
    width: 12,
    height: 120,
    solid: true,
    blocksBullets: true,
    oneWay: false,
    intact: true
  };
  ARENA_PLATFORMS.push(thinWall);
  try {
    const shooter = makeCombatant(476, 440, 1, WEAPONS.AK47);
    const target = makeCombatant(535, 440, -1, WEAPONS.AK47);
    target.team = 'BOT';
    const combatants = [shooter, target];

    const out = {};
    computeMuzzleOcclusion(shooter, 488, 460, 532, 460, 0, out);
    assert.strictEqual(out.blocked, true, 'Lufa wystajaca za 12 px sciane musi byc zablokowana');
    assert.ok(out.pullback > 0, 'pullback musi byc dodatni przy scianie');
    assert.ok(out.safeX < 500, `safeX (${out.safeX.toFixed(2)}) musi lezec scisle po lewej stronie sciany (< 500)`);

    // Wizualne cofanie + podniesienie lufy + przesuniecie dloni IK
    const holdBlocked = getWeaponHoldTransform(shooter);
    assert.ok(holdBlocked.wallPullback > 0, 'getWeaponHoldTransform musi cofac bron przy scianie');
    assert.ok(holdBlocked.pivotX < holdBlocked.nominalPivotX, 'pivotX musi byc cofniety wzgledem nominalPivotX');
    assert.ok(holdBlocked.wallTuckAngle < 0, 'Przy mocnym przytuleniu lufa powinna lekko unosic sie do gory');
    assert.ok(holdBlocked.leftHandTarget.x < holdBlocked.nominalPivotX + 20, 'Dlon przednia musi podazac za cofnieta bronia');

    // Asymetria czasowa: natychmiastowe wejscie, plynne wyjscie
    const animEntity = { _wallPullback: 0, _wallTuckAngle: 0 };
    updateWeaponWallPullback(animEntity, 18, -0.3, 1 / 60);
    assert.strictEqual(animEntity._wallPullback, 18, 'Wejscie przy scianie musi byc natychmiastowe');
    updateWeaponWallPullback(animEntity, 0, 0, 1 / 60);
    assert.ok(animEntity._wallPullback > 0 && animEntity._wallPullback < 18, 'Wyjscie od sciany musi byc plynne');

    // AK47 + SHOTGUN: 0 pociskow i 0 obrazen za sciana
    bullets.length = 0;
    shootWeapon(shooter, WEAPONS.AK47);
    assert.strictEqual(bullets.length, 0, 'Strzal z AK47 przez 12 px sciane nie moze spawnowac pociskow za sciana');
    updateBullets(510, [shooter, target], null, null, null);
    assert.strictEqual(target.hp, 100, 'Cel za 12 px sciana nie moze otrzymac obrazen od AK47');

    shooter.currentWeapon = WEAPONS.SHOTGUN;
    shooter.shootCooldown = 0;
    shootWeapon(shooter, WEAPONS.SHOTGUN);
    assert.strictEqual(bullets.length, 0, 'Strzal z SHOTGUN przez 12 px sciane nie moze spawnowac srutu za sciana');
    assert.strictEqual(target.hp, 100, 'Cel za 12 px sciana nie moze otrzymac obrazen od SHOTGUN');

    // Miotacz ognia: 0 czasteczek po drugiej stronie sciany
    clearFlamethrowerState();
    spawnFlamethrowerStream(shooter, 532, 460, 0, WEAPONS.FLAMETHROWER);
    assert.strictEqual(activeFlameStreams.length, 0, 'Miotacz ognia nie moze spawnowac czasteczek ognia za 12 px sciana');
    assert.strictEqual(target.hp, 100, 'Cel za 12 px sciana nie moze podpalic sie od miotacza');

    // RPG7: rakieta zatrzymana po stronie strzelca
    const directRocket = new RpgRocket(shooter, 532, 460, 0, WEAPONS.RPG7);
    assert.ok(directRocket.x < 500, `Rakieta RPG7 (${directRocket.x.toFixed(2)}) nie moze zespawnowac sie za sciana`);
    activeProjectiles.length = 0;
    shooter.currentWeapon = WEAPONS.RPG7;
    shooter.shootCooldown = 0;
    shootWeapon(shooter, WEAPONS.RPG7);
    assert.ok(activeProjectiles.every(r => r.detonated && r.x < 500), 'Detonacja RPG7 przy scianie musi zdetonowac natychmiast przed sciana');

    // Granat, Molotow, Tomahawk: clampowane przed sciana
    const g = new AeroSuperGrenade(shooter, 650, 440, 1.0, 525, 460);
    assert.ok(g.x < 500, `Granat (${g.x.toFixed(2)}) musi zespawnowac sie przed sciana (< 500)`);
    const m = new MolotovCocktail(shooter, 650, 440, 1.0, 525, 460);
    assert.ok(m.x < 500, `Molotow (${m.x.toFixed(2)}) musi zespawnowac sie przed sciana (< 500)`);
    const t = new ThrownTomahawk(shooter, 650, 440, 1.0, 525, 460);
    assert.ok(t.x < 500, `Tomahawk (${t.x.toFixed(2)}) musi zespawnowac sie przed sciana (< 500)`);
    assert.strictEqual(combatants[1].hp, 100);
  } finally {
    const idx = ARENA_PLATFORMS.indexOf(thinWall);
    if (idx !== -1) ARENA_PLATFORMS.splice(idx, 1);
    bullets.length = 0;
    activeProjectiles.length = 0;
    clearFlamethrowerState();
  }
}

console.log('--- TEST 2: Cienka sciana 12 px jako zamkniety wielokat (isClosedPolygon) ---');
{
  const polyWall = {
    id: '_TEST_POLY_WALL_12PX',
    isClosedPolygon: true,
    solid: true,
    blocksBullets: true,
    oneWay: false,
    intact: true,
    polygon: [
      { x: 600, y: 400 },
      { x: 612, y: 400 },
      { x: 612, y: 520 },
      { x: 600, y: 520 }
    ]
  };
  ARENA_PLATFORMS.push(polyWall);
  try {
    const shooter = makeCombatant(575, 440, 1, WEAPONS.AK47);
    const out = {};
    computeMuzzleOcclusion(shooter, 588, 460, 632, 460, 0, out);
    assert.strictEqual(out.blocked, true, 'Wielokat isClosedPolygon 12 px musi blokowac lufe');
    assert.ok(out.pullback > 0, 'pullback musi byc > 0 przy wielokacie');
    assert.ok(out.safeX < 600, `safeX (${out.safeX.toFixed(2)}) musi lezec przed wielokatem (< 600)`);
  } finally {
    const idx = ARENA_PLATFORMS.indexOf(polyWall);
    if (idx !== -1) ARENA_PLATFORMS.splice(idx, 1);
  }
}

console.log('--- TEST 3: Brak regresji na niskiej oslonie COVER (strzelanie ponad oslona) ---');
{
  const lowCover = {
    id: '_TEST_LOW_COVER',
    x: 800,
    y: 478,
    w: 44,
    h: 32,
    width: 44,
    height: 32,
    solid: true,
    blocksBullets: true,
    isCover: true,
    oneWay: false,
    intact: true
  };
  ARENA_PLATFORMS.push(lowCover);
  try {
    const shooter = makeCombatant(772, 440, 1, WEAPONS.AK47);
    shooter.aimX = 950;
    shooter.aimY = 460;
    const muzzle = getMuzzlePosition(shooter, WEAPONS.AK47);
    const out = {};
    computeMuzzleOcclusion(shooter, muzzle.shoulderX, muzzle.shoulderY, muzzle.nominalMuzzleX, muzzle.nominalMuzzleY, 0, out);
    assert.strictEqual(out.blocked, false, 'Strzelec z barkiem nad niska oslona COVER nie moze miec zablokowanej lufy');
    assert.strictEqual(out.pullback, 0, 'pullback nad niska oslona COVER musi wynosic 0');

    bullets.length = 0;
    shootWeapon(shooter, WEAPONS.AK47);
    assert.strictEqual(bullets.length, 1, 'Strzal nad niska oslona COVER musi normalnie wystrzelic pocisk');
  } finally {
    const idx = ARENA_PLATFORMS.indexOf(lowCover);
    if (idx !== -1) ARENA_PLATFORMS.splice(idx, 1);
    bullets.length = 0;
  }
}

console.log('--- TEST 4: Audyt Arena 2 FLOOR, TUNNEL_DSW_H1_BOT, TUNNEL_DC_H1_BOT, custom_arc_6, custom_arc_7 ---');
{
  switchArena('arena-2');
  const floor = ARENA_PLATFORMS.find(p => p && p.id === 'FLOOR');
  assert.ok(floor && floor.x === 0 && floor.y === 2327 && floor.w === 4000 && floor.h === 80);

  const dswBot = ARENA_PLATFORMS.find(p => p && p.id === 'TUNNEL_DSW_H1_BOT');
  assert.ok(dswBot && dswBot.x === 554 && dswBot.y === 2323 && dswBot.w === 724 && dswBot.h === 16);

  const dcBot = ARENA_PLATFORMS.find(p => p && p.id === 'TUNNEL_DC_H1_BOT');
  assert.ok(dcBot && dcBot.x === 1915 && dcBot.y === 2322 && dcBot.w === 684 && dcBot.h === 16);

  const segIntersect = (a, b, c, d) => {
    const ccw = (p1, p2, p3) => (p3.y - p1.y) * (p2.x - p1.x) > (p2.y - p1.y) * (p3.x - p1.x);
    return (ccw(a, c, d) !== ccw(b, c, d)) && (ccw(a, b, c) !== ccw(a, b, d));
  };

  for (const arcId of ['custom_arc_6', 'custom_arc_7']) {
    const arc = ARENA_PLATFORMS.find(p => p && p.id === arcId);
    assert.ok(arc && arc.isClosedPolygon && Array.isArray(arc.polygon));
    const poly = arc.polygon;
    const n = poly.length;
    assert.ok(getPolygonSignedArea2(poly) < 0, `${arcId} musi miec nawijanie CW`);
    let walkableCount = 0;
    for (let i = 0; i < n; i++) {
      const a = poly[i], b = poly[(i + 1) % n];
      assert.strictEqual(a.x === b.x && a.y === b.y, false, `${arcId} ma zdublowany wierzcholek #${i}`);
      for (let j = i + 2; j < n; j++) {
        if (i === 0 && j === n - 1) continue;
        assert.strictEqual(segIntersect(a, b, poly[j], poly[(j + 1) % n]), false, `${arcId} ma samoprzecięcie ${i} vs ${j}`);
      }
      if (isPolygonEdgeWalkable(poly, i)) walkableCount++;
    }
    assert.ok(walkableCount >= 1, `${arcId} musi miec co najmniej 1 krawedz walkable`);
  }
}

console.log('--- TEST 5: computeCrosshairAimHit - sciana prostokatna i luk isClosedPolygon (z pustym naroznikiem AABB) ---');
{
  const savedPlatforms = ARENA_PLATFORMS.slice();
  const rectWall = {
    id: '_TEST_CH_WALL',
    x: 600,
    y: 400,
    w: 24,
    h: 140,
    solid: true,
    blocksBullets: true,
    oneWay: false,
    intact: true
  };
  // Kolanko L-ksztaltne (isClosedPolygon) o AABB [900..1020] x [380..500], z pustym lewym-gornym naroznikiem [900..970] x [380..450]
  const elbowPoly = {
    id: '_TEST_CH_ELBOW_POLY',
    isClosedPolygon: true,
    solid: true,
    blocksBullets: true,
    oneWay: false,
    intact: true,
    polygon: [
      { x: 970, y: 380 },
      { x: 1020, y: 380 },
      { x: 1020, y: 500 },
      { x: 900, y: 500 },
      { x: 900, y: 450 },
      { x: 970, y: 450 }
    ]
  };
  ARENA_PLATFORMS.length = 0;
  ARENA_PLATFORMS.push(rectWall, elbowPoly);
  try {
    const shooter = makeCombatant(480, 440, 1, WEAPONS.AK47);
    shooter.aimAngle = 0.12345;
    const origAngle = shooter.aimAngle;
    const origAimX = shooter.aimX;
    const origAimY = shooter.aimY;
    const hit = {};

    // 5a. Blokada na prostokatnej scianie
    computeCrosshairAimHit(shooter, 760, 464.5, { clearanceRadius: 0 }, hit);
    assert.strictEqual(hit.blocked, true, 'Celownik wycelowany za sciane musi zostac zatrzymany');
    assert.ok(hit.x <= 600 + 1, `hit.x (${hit.x.toFixed(2)}) musi zatrzymac sie na lewej krawedzi sciany (<= 601)`);
    assert.strictEqual(hit.dangerClose, false, 'Karabin nie powinien ustawiac dangerClose');

    // 5b. Brak mutacji sterowania
    assert.strictEqual(shooter.aimAngle, origAngle, 'computeCrosshairAimHit nie moze mutowac shooter.aimAngle');
    assert.strictEqual(shooter.aimX, origAimX, 'computeCrosshairAimHit nie moze mutowac shooter.aimX');
    assert.strictEqual(shooter.aimY, origAimY, 'computeCrosshairAimHit nie moze mutowac shooter.aimY');

    // 5c. Blokada na zamknietym wielokacie (kolanku)
    const elbowShooter = makeCombatant(820, 445, 1, WEAPONS.AK47);
    computeCrosshairAimHit(elbowShooter, 1100, 469.5, { clearanceRadius: 0 }, hit);
    assert.strictEqual(hit.blocked, true, 'Celownik przez dolne ramie wielokata kolanka musi zostac zatrzymany');
    assert.ok(hit.x <= 900 + 1, `hit.x (${hit.x.toFixed(2)}) musi zatrzymac sie na krawedzi kolanka (<= 901)`);

    // 5d. Pusty naroznik AABB kolanka (nie przecina wielokata) - celownik przelatuje czysto
    const cornerShooter = makeCombatant(820, 390, 1, WEAPONS.AK47);
    computeCrosshairAimHit(cornerShooter, 950, 414.5, { clearanceRadius: 0 }, hit);
    assert.strictEqual(hit.blocked, false, 'Celownik przez pusty naroznik AABB kolanka musi przelatywac czysto');
    assert.strictEqual(hit.x, 950);
    assert.strictEqual(hit.y, 414.5);
  } finally {
    ARENA_PLATFORMS.length = 0;
    ARENA_PLATFORMS.push(...savedPlatforms);
  }
}

console.log('--- TEST 6: computeCrosshairAimHit - przelot (ONEWAY, BARRIER) vs blokada (SOLID, PIPE_P1, COVER) ---');
{
  const savedPlatforms = ARENA_PLATFORMS.slice();
  try {
    const shooter = makeCombatant(400, 440, 1, WEAPONS.AK47);
    const hit = {};

    // ONEWAY (blocksBullets: false) - przelot
    ARENA_PLATFORMS.length = 0;
    ARENA_PLATFORMS.push({ id: '_T_ONEWAY', x: 520, y: 420, w: 60, h: 80, solid: true, oneWay: true, blocksBullets: false, intact: true });
    computeCrosshairAimHit(shooter, 700, 464.5, { clearanceRadius: 0 }, hit);
    assert.strictEqual(hit.blocked, false, 'Celownik musi swobodnie przechodzic przez ONEWAY (blocksBullets: false)');

    // BARRIER (blocksBullets: false) - przelot
    ARENA_PLATFORMS.length = 0;
    ARENA_PLATFORMS.push({ id: '_T_BARRIER', x: 520, y: 420, w: 60, h: 80, solid: true, oneWay: false, blocksBullets: false, intact: true });
    computeCrosshairAimHit(shooter, 700, 464.5, { clearanceRadius: 0 }, hit);
    assert.strictEqual(hit.blocked, false, 'Celownik musi swobodnie przechodzic przez BARRIER (blocksBullets: false)');

    // SOLID - blokada
    ARENA_PLATFORMS.length = 0;
    ARENA_PLATFORMS.push({ id: '_T_SOLID', x: 520, y: 420, w: 60, h: 80, solid: true, oneWay: false, blocksBullets: true, intact: true });
    computeCrosshairAimHit(shooter, 700, 464.5, { clearanceRadius: 0 }, hit);
    assert.strictEqual(hit.blocked, true, 'Celownik musi zatrzymywac sie na SOLID');
    assert.ok(hit.x <= 521);

    // PIPE_P1 (solid: false, blocksBullets: true) - blokada
    ARENA_PLATFORMS.length = 0;
    ARENA_PLATFORMS.push({ id: 'PIPE_P1', x: 520, y: 420, w: 60, h: 80, solid: false, oneWay: false, blocksBullets: true, intact: true });
    computeCrosshairAimHit(shooter, 700, 464.5, { clearanceRadius: 0 }, hit);
    assert.strictEqual(hit.blocked, true, 'Celownik musi zatrzymywac sie na PIPE_P1 (blocksBullets: true)');
    assert.ok(hit.x <= 521);

    // COVER - blokada
    ARENA_PLATFORMS.length = 0;
    ARENA_PLATFORMS.push({ id: '_T_COVER', x: 520, y: 420, w: 60, h: 80, solid: true, isCover: true, oneWay: false, blocksBullets: true, intact: true });
    computeCrosshairAimHit(shooter, 700, 464.5, { clearanceRadius: 0 }, hit);
    assert.strictEqual(hit.blocked, true, 'Celownik musi zatrzymywac sie na COVER');
    assert.ok(hit.x <= 521);
  } finally {
    ARENA_PLATFORMS.length = 0;
    ARENA_PLATFORMS.push(...savedPlatforms);
  }
}

console.log('--- TEST 7: computeCrosshairAimHit - margines krawedzi RPG (7.5 px) i dangerClose (<= 145 px) ---');
{
  const savedPlatforms = ARENA_PLATFORMS.slice();
  const pipeEdge = {
    id: '_TEST_RPG_PIPE_EDGE',
    x: 520,
    y: 460,
    w: 120,
    h: 50,
    solid: true,
    blocksBullets: true,
    oneWay: false,
    intact: true
  };
  ARENA_PLATFORMS.length = 0;
  ARENA_PLATFORMS.push(pipeEdge);
  try {
    // Bark strzelca na y = 458 (dokladnie 2 px nad gorna krawedzia rury y = 460), dystans do x = 520 to ~98 px (<= 145)
    const shooter = makeCombatant(410, 433.5, 1, WEAPONS.RPG7);
    const hit = {};

    // 7a. Zwykly karabin (clearanceRadius = 0): 2 px nad krawedzia rury -> przelot czysty
    computeCrosshairAimHit(shooter, 760, 458, { clearanceRadius: 0, rpgSelfBlastRadius: 0 }, hit);
    assert.strictEqual(hit.blocked, false, 'Karabin (clearanceRadius=0) 2 px nad krawedzia rury musi przelatywac czysto');
    assert.strictEqual(hit.dangerClose, false);

    // 7b. RPG-7 (clearanceRadius = 7.5, rpgSelfBlastRadius = 145): 2 px nad krawedzia -> zahacza bokiem glowicy i dangerClose!
    computeCrosshairAimHit(shooter, 760, 458, { clearanceRadius: 7.5, rpgSelfBlastRadius: 145 }, hit);
    assert.strictEqual(hit.blocked, true, 'RPG (clearanceRadius=7.5) 2 px nad krawedzia rury musi zatrzymac celownik na krawedzi');
    assert.ok(hit.x <= 521, `Celownik RPG (${hit.x.toFixed(2)}) musi zatrzymac sie na krawedzi rury (<= 521)`);
    assert.strictEqual(hit.dangerClose, true, 'Bliska blokada RPG (dist <= 145) musi aktywowac dangerClose');

    // 7c. Podniesienie celowania ponad clearanceRadius (np. 12 px nad rura: y = 448) -> przelot czysty, dangerClose = false
    const highShooter = makeCombatant(410, 423.5, 1, WEAPONS.RPG7);
    computeCrosshairAimHit(highShooter, 760, 448, { clearanceRadius: 7.5, rpgSelfBlastRadius: 145 }, hit);
    assert.strictEqual(hit.blocked, false, 'RPG 12 px nad krawedzia rury (> 7.5 px) musi przeleciec czysto');
    assert.strictEqual(hit.dangerClose, false, 'Przy czystym przelocie RPG dangerClose musi byc false');

    // 7d. Daleka przeszkoda (> 145 px): blocked = true, dangerClose = false
    const farShooter = makeCombatant(250, 433.5, 1, WEAPONS.RPG7);
    computeCrosshairAimHit(farShooter, 760, 458, { clearanceRadius: 7.5, rpgSelfBlastRadius: 145 }, hit);
    assert.strictEqual(hit.blocked, true, 'Daleka rura nadal musi zatrzymac celownik RPG');
    assert.strictEqual(hit.dangerClose, false, 'Gdy dystans do trafienia > 145 px, dangerClose musi byc false');
  } finally {
    ARENA_PLATFORMS.length = 0;
    ARENA_PLATFORMS.push(...savedPlatforms);
  }
}

console.log('\n[SUKCES] Wszystkie testy blokady broni przy scianach, celownika i korekt Areny 2 przeszly!');
