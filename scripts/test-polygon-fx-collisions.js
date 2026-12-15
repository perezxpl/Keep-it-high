// =========================================================================
// TEST-POLYGON-FX-COLLISIONS.JS
// Weryfikacja kolizji zamknietych wielokatow (lukow kolanek Areny 2) dla:
// 1. Bezalokacyjnych helperow polygonCollision.js (out scratch)
// 2. Ragdolla (Verlet) w pustym narozniku AABB custom_arc_24 oraz wewnatrz prop_17
// 3. Krwi (krople + decals) na custom_arc_24
// 4. Ognia (SurfaceFire + BurningFuelGlob) na custom_arc_24
// 5. Granatu, lusek, szrapneli, gruzu i beczek na custom_arc_24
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
    this.naturalWidth = 128;
    this.naturalHeight = 128;
    this.width = 128;
    this.height = 128;
    this.complete = true;
    this.src = '';
  }
};
globalThis.performance = { now: () => Date.now() };
globalThis.localStorage = {
  getItem: () => null,
  setItem: () => {},
  removeItem: () => {}
};

await import('../js/config.js');
await import('../js/world.js');
await import('../js/player/state.js');
const { ARENA_PLATFORMS, switchArena, getPlatformSurfaceY } = await import('../js/obstacles.js');
const {
  resolveCircleVsClosedPolygon,
  intersectSegmentWithClosedPolygon,
  isPointInsideSolidPlatform,
  pointInPolygon
} = await import('../js/obstacles/polygonCollision.js');
const { initPlayerRagdoll, updatePlayerRagdoll } = await import('../js/player/death.js');
const {
  bloodParticles,
  bloodDecals,
  spawnBloodSpurt,
  updateGore,
  addBloodDecal
} = await import('../js/world/gore.js');
const {
  SurfaceFire,
  BurningFuelGlob,
  clearFlamethrowerState
} = await import('../js/weapons/flamethrower.js');
const { AeroSuperGrenade } = await import('../js/projectiles/grenade.js');
const { rubbleParticles } = await import('../js/projectiles/state.js');
const { spawnRubbleDebris, updateRubbleParticles } = await import('../js/projectiles/effects.js');
const { findPlatformLandingY, checkShrapnelRayHit } = await import('../js/particles.js');
const { getPolygonBarrelSurfaceY } = await import('../js/hazards/state.js');

switchArena('arena-2');

const sElbowArc = ARENA_PLATFORMS.find(pl => pl && pl.id === 'custom_arc_24');
const arc19 = ARENA_PLATFORMS.find(pl => pl && pl.id === 'custom_arc_19');
assert.ok(sElbowArc && sElbowArc.isClosedPolygon, 'custom_arc_24 musi istniec');
assert.ok(arc19 && arc19.isClosedPolygon, 'custom_arc_19 (prop_17) musi istniec');

const realArcSurfaceY = getPlatformSurfaceY(sElbowArc, 2752, 2400);
assert.ok(typeof realArcSurfaceY === 'number' && realArcSurfaceY > 880 && realArcSurfaceY < 930, `Realna powierzchnia custom_arc_24 w x=2752 to ~901 (otrzymano ${realArcSurfaceY})`);

console.log('--- TEST 1: Bezalokacyjne helpery polygonCollision.js ---');
{
  const outCircle = { hit: false, nx: 0, ny: 0, pen: 0, hitX: 0, hitY: 0, edgeIndex: -1, walkable: false };
  const outSeg = { hit: false, t: 0, x: 0, y: 0, hitX: 0, hitY: 0, nx: 0, ny: 0, edgeIndex: -1, walkable: false };

  // Pusty naroznik AABB (x=2752, y=640..700): zero trafienia!
  assert.strictEqual(resolveCircleVsClosedPolygon(2752, sElbowArc.y, 8, sElbowArc.polygon, sElbowArc._polyBounds, outCircle), null);
  assert.strictEqual(intersectSegmentWithClosedPolygon(2752, sElbowArc.y - 20, 2752, sElbowArc.y + 40, sElbowArc.polygon, sElbowArc._polyBounds, outSeg), null);
  assert.strictEqual(isPointInsideSolidPlatform(2752, sElbowArc.y + 10, sElbowArc, 2400), false);

  // Trafienie w prawdziwa krzywizne luku: zwraca dokladnie przekazana referencje out
  const cHit = resolveCircleVsClosedPolygon(2752, realArcSurfaceY - 4, 8, sElbowArc.polygon, sElbowArc._polyBounds, outCircle);
  assert.strictEqual(cHit, outCircle, 'resolveCircleVsClosedPolygon musi zwrocic przekazany obiekt out');
  assert.strictEqual(cHit.hit, true);
  assert.strictEqual(cHit.walkable, true);
  assert.ok(cHit.ny < -0.62, `Normalna na gornej krzywiznie musi wskazywac w gore (ny=${cHit.ny})`);

  const sHit = intersectSegmentWithClosedPolygon(2752, realArcSurfaceY - 25, 2752, realArcSurfaceY + 25, sElbowArc.polygon, sElbowArc._polyBounds, outSeg);
  assert.strictEqual(sHit, outSeg, 'intersectSegmentWithClosedPolygon musi zwrocic przekazany obiekt out');
  assert.strictEqual(sHit.hit, true);
  assert.strictEqual(sHit.walkable, true);
  assert.ok(Math.abs(sHit.hitY - realArcSurfaceY) <= 2);

  // Punkt wewnatrz litego kolanka prop_17
  assert.strictEqual(isPointInsideSolidPlatform(1515, 580, arc19, 2400), true);
  console.log('PASS: Helpery bezalokacyjne i detekcja pustego naroznika AABB dzialaja poprawnie.');
}

console.log('--- TEST 2: Ragdoll Verlet w pustym narozniku AABB custom_arc_24 i wewnatrz prop_17 ---');
{
  const ragChar = {
    x: 2740,
    y: sElbowArc.y - 90,
    w: 24,
    h: 72,
    vx: 0,
    vy: 2,
    facing: 1,
    deathImpulse: { vx: 0, vy: 0 },
    upperArmLen: 14,
    forearmLen: 13,
    thighLen: 16,
    shinLen: 16
  };
  initPlayerRagdoll(ragChar, 2400);

  let crossedAabbTop = false;
  for (let f = 0; f < 80; f++) {
    updatePlayerRagdoll(ragChar, 2400);
    if (ragChar.ragdoll.pelvis.y > sElbowArc.y + 80) {
      crossedAabbTop = true;
    }
  }
  assert.strictEqual(crossedAabbTop, true, 'Ragdoll musi swobodnie przeleciec przez poziom plat.y w pustym powietrzu');
  assert.ok(ragChar.ragdoll.pelvis.y > realArcSurfaceY - 40 && ragChar.ragdoll.pelvis.y < realArcSurfaceY + 10,
    `Miednica ragdolla musi zatrzymac sie na prawdziwej powierzchni luku (~${realArcSurfaceY}), otrzymano y=${ragChar.ragdoll.pelvis.y.toFixed(1)}`);

  // Ragdoll z wezlem umieszczonym bezposrednio wewnatrz prop_17 (1515, 580) musi zostac wypchniety na zewnatrz
  const trappedRag = {
    x: 1503,
    y: 550,
    w: 24,
    h: 72,
    vx: 0,
    vy: 0,
    facing: 1,
    upperArmLen: 14,
    forearmLen: 13,
    thighLen: 16,
    shinLen: 16
  };
  initPlayerRagdoll(trappedRag, 2400);
  trappedRag.ragdoll.pelvis.x = 1515;
  trappedRag.ragdoll.pelvis.y = 580;
  trappedRag.ragdoll.pelvis.oldX = 1515;
  trappedRag.ragdoll.pelvis.oldY = 580;
  updatePlayerRagdoll(trappedRag, 2400);
  assert.strictEqual(
    pointInPolygon(trappedRag.ragdoll.pelvis.x, trappedRag.ragdoll.pelvis.y, arc19.polygon),
    false,
    'Wezel ragdolla wewnatrz prop_17 musi zostac natychmiast wypchniety na zewnatrz wielokata'
  );
  console.log('PASS: Ragdoll przelatuje przez pusty naroznik AABB i wypycha wezly z wnetrza prop_17.');
}

console.log('--- TEST 3: Krople krwi i plamy (bloodDecals + gore) na custom_arc_24 ---');
{
  bloodParticles.length = 0;
  bloodDecals.length = 0;

  // Proba postawienia plamy bezposrednio na plat.y=640 w pustym powietrzu musi zwrocic null
  assert.strictEqual(addBloodDecal(2752, sElbowArc.y, 1.0, 0, sElbowArc), null, 'Nie wolno stawiac plamy krwi w pustym narozniku AABB');

  // Kropla krwi spadajaca z y=610 przez plat.y=640 przelatuje i rozpryskuje sie dopiero na luku (~901)
  spawnBloodSpurt(2752, sElbowArc.y - 30, 0, 5.5, 1, 1.0);
  assert.ok(bloodParticles.length >= 1);
  bloodParticles[0].x = 2752;
  bloodParticles[0].y = sElbowArc.y - 30;
  bloodParticles[0].vx = 0;
  bloodParticles[0].vy = 6.0;
  bloodParticles[0].life = 2.0;

  let passedAabbTop = false;
  for (let f = 0; f < 45; f++) {
    updateGore(2400, ARENA_PLATFORMS, []);
    if (bloodParticles.length > 0 && bloodParticles[0].y > sElbowArc.y + 40) {
      passedAabbTop = true;
    }
    if (bloodDecals.length > 0) break;
  }
  assert.strictEqual(passedAabbTop, true, 'Kropla krwi musi przeleciec przez pusty naroznik AABB (plat.y=640)');
  assert.ok(bloodDecals.length >= 1, 'Kropla krwi musi utworzyc plame po uderzeniu w realny luk');
  assert.ok(bloodDecals[0].y > 860, `Plama krwi musi osiasc na prawdziwej krzywiznie luku (y=${bloodDecals[0].y.toFixed(1)})`);
  console.log('PASS: Krople krwi i plamy nie zatrzymuja sie w pustym narozniku AABB.');
}

console.log('--- TEST 4: Ogien powierzchniowy (SurfaceFire) i napalm (BurningFuelGlob) na custom_arc_24 ---');
{
  clearFlamethrowerState();

  // 4A. Ogien podlogowy oraz scienny umieszczony w pustym narozniku AABB musi stracic podparcie (dead=true)
  const ghostFloorFire = new SurfaceFire(2752, sElbowArc.y, 0, -1, null, 'CYAN', 40, 240, 1.0);
  const ghostWallFire = new SurfaceFire(2752, sElbowArc.y + 60, 1, 0, null, 'CYAN', 40, 240, 1.0);
  for (let f = 0; f < 7; f++) {
    ghostFloorFire.update([], null, 2400, null);
    ghostWallFire.update([], null, 2400, null);
  }
  assert.strictEqual(ghostFloorFire.dead, true, 'SurfaceFire w pustym narozniku AABB (podloga) musi spasc i umrzec');
  assert.strictEqual(ghostWallFire.dead, true, 'SurfaceFire w pustym narozniku AABB (sciana) musi stracic podparcie');

  // 4B. Ogien na realnej krawedzi walkable (~901) utrzymuje sie i podaza po krzywiznie
  const realFire = new SurfaceFire(2752, realArcSurfaceY, 0, -1, null, 'CYAN', 40, 240, 1.0);
  for (let f = 0; f < 12; f++) {
    assert.strictEqual(realFire.update([], null, 2400, null), true, `Ognisko na realnym luku musi pozostac aktywne (klatka ${f})`);
  }
  assert.ok(Math.abs(realFire.y - realArcSurfaceY) < 20, `Ognisko musi lezec na powierzchni luku (y=${realFire.y.toFixed(1)})`);

  // 4C. Kropla napalmu BurningFuelGlob przelatuje przez plat.y=640 i uderza dopiero w realny luk
  const glob = new BurningFuelGlob(2752, sElbowArc.y - 30, 0, 6.0, null, 'CYAN', 1.0);
  let globPassedAabb = false;
  for (let f = 0; f < 35; f++) {
    const alive = glob.update(2400, ARENA_PLATFORMS, null, [], null);
    if (glob.y > sElbowArc.y + 40) globPassedAabb = true;
    if (!alive) break;
  }
  assert.strictEqual(globPassedAabb, true, 'BurningFuelGlob musi przeleciec przez pusty naroznik AABB');
  assert.ok(glob.y > 860, `BurningFuelGlob musi rozbic sie na prawdziwej krawedzi luku (y=${glob.y.toFixed(1)})`);
  clearFlamethrowerState();
  console.log('PASS: Ogien powierzchniowy i napalm respektuja realna geometrie wielokatow.');
}

console.log('--- TEST 5: Granat, luska, szrapnel, gruz i beczka na custom_arc_24 ---');
{
  // 5A. Granat (x=2660 w pustym narozniku AABB custom_arc_24, z dala od gornego luku custom_arc_21)
  const g = new AeroSuperGrenade({ team: 'CYAN' }, 2660, 950, 1.0, 2660, sElbowArc.y - 30, 150);
  g.x = 2660;
  g.y = sElbowArc.y - 30;
  g.prevX = g.x;
  g.prevY = g.y;
  g.vx = 0;
  g.vy = 6.0;
  let grenadePassedAabb = false;
  for (let f = 0; f < 35; f++) {
    g.update(2400, ARENA_PLATFORMS, null, []);
    if (g.y > sElbowArc.y + 40 && g.bounces === 0) grenadePassedAabb = true;
    if (g.bounces > 0) break;
  }
  assert.strictEqual(grenadePassedAabb, true, 'Granat musi przeleciec przez pusty naroznik AABB bez odbicia');
  assert.ok(g.bounces > 0 && g.y > 820, `Granat musi odbic sie dopiero od krawedzi luku (y=${g.y.toFixed(1)})`);

  // 5B. Luska (findPlatformLandingY) oraz szrapnel (checkShrapnelRayHit)
  const casingAabbMiss = findPlatformLandingY(2752, sElbowArc.y - 10, sElbowArc.y + 10, 2400, ARENA_PLATFORMS);
  assert.strictEqual(casingAabbMiss, Infinity, 'Luski nie moga ladowac na pustym AABB custom_arc_24 (y=640)');
  const casingRealHit = findPlatformLandingY(2752, realArcSurfaceY - 8, realArcSurfaceY + 8, 2400, ARENA_PLATFORMS);
  assert.ok(Math.abs(casingRealHit - realArcSurfaceY) <= 2, `Luski musza ladowac na realnej krawedzi luku (~${realArcSurfaceY}, otrzymano ${casingRealHit})`);

  assert.strictEqual(checkShrapnelRayHit(2752, sElbowArc.y - 15, 2752, sElbowArc.y + 15, 2400, ARENA_PLATFORMS), null, 'Szrapnel nie moze odbijac sie w pustym narozniku AABB');
  const shrapHit = checkShrapnelRayHit(2752, realArcSurfaceY - 15, 2752, realArcSurfaceY + 15, 2400, ARENA_PLATFORMS);
  assert.ok(shrapHit && Math.abs(shrapHit.y - realArcSurfaceY) <= 2, 'Szrapnel musi trafic prawdziwa krawedz luku');

  // 5C. Gruz po eksplozjach (rubbleParticles w x=2660, z dala od gornego luku custom_arc_21)
  rubbleParticles.length = 0;
  spawnRubbleDebris(2660, sElbowArc.y - 30, 1);
  rubbleParticles[0].x = 2660;
  rubbleParticles[0].y = sElbowArc.y - 30;
  rubbleParticles[0].vx = 0;
  rubbleParticles[0].vy = 6.0;
  let rubblePassedAabb = false;
  for (let f = 0; f < 35; f++) {
    updateRubbleParticles(2400, ARENA_PLATFORMS);
    if (rubbleParticles.length > 0 && rubbleParticles[0].y > sElbowArc.y + 40 && rubbleParticles[0].bounces === 0) {
      rubblePassedAabb = true;
    }
    if (rubbleParticles.length > 0 && rubbleParticles[0].bounces > 0) break;
  }
  assert.strictEqual(rubblePassedAabb, true, 'Gruz musi przeleciec przez pusty naroznik AABB');
  assert.ok(rubbleParticles.length > 0 && rubbleParticles[0].bounces > 0 && rubbleParticles[0].y > 820, 'Gruz musi odbic sie dopiero na krawedzi luku');
  rubbleParticles.length = 0;

  // 5D. Beczka (getPolygonBarrelSurfaceY)
  const barrelSurf = getPolygonBarrelSurfaceY(sElbowArc.polygon, 2752, sElbowArc.y - 20);
  assert.ok(Math.abs(barrelSurf - realArcSurfaceY) <= 2, `Beczka musi znalezc realna powierzchnie luku (~${realArcSurfaceY}, otrzymano ${barrelSurf})`);

  console.log('PASS: Granat, luski, szrapnel, gruz i beczki koliduja z krawedzia luku zamiast AABB.');
}

console.log('\n[SUKCES] Wszystkie testy kolizji wielokatow dla ragdolli, krwi, ognia, granatow, lusek i FX przeszly!');
