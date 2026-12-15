// =========================================================================
// TEST-POLYGON-FX-COLLISIONS.JS
// Twarda weryfikacja kolizji zamknietych wielokatow (lukow kolanek Areny 2)
// na 4 roznych kolankach (custom_arc_24, custom_arc_10, custom_arc_6, custom_arc_1)
// z realnym effectiveGroundY = 1600 (jak w main.js dla Areny 2):
// 1. Pelny ragdoll (wszystkie 6 wezlow przez 70 klatek) + wypchniecie z prop_17
// 2. Wszystkie czasteczki particles.js (BulletCasing, ConcreteDebris, ShrapnelStreak, RicochetSpark, StretchedSparks)
// 3. Krew (bloodDecals.js) + wszystkie typy gore.js (bloodParticles, headGibs, bodyGibs, droppedWeapons, severedHeads)
// 4. Ogien (FlameParticle ze stream.js + BurningFuelGlob + SurfaceFire + MolotovCocktail + GlassShard) + Tomahawk
// 5. Raycast (checkRayObstacleCollision / hasClearLineOfSight) + state/spawnGrounder/supportStrikes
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
const {
  ARENA_PLATFORMS,
  switchArena,
  getPlatformSurfaceY,
  checkRayObstacleCollision,
  hasClearLineOfSight
} = await import('../js/obstacles.js');
const {
  resolveCircleVsClosedPolygon,
  intersectSegmentWithClosedPolygon,
  isPointInsideSolidPlatform,
  pointInPolygon
} = await import('../js/obstacles/polygonCollision.js');
const { initPlayerRagdoll, updatePlayerRagdoll } = await import('../js/player/death.js');
const { getPlatformTopAtX } = await import('../js/player/spawnGrounder.js');
const {
  bloodParticles,
  bloodDecals,
  headGibs,
  bodyGibs,
  droppedWeapons,
  spawnBloodSpurt,
  spawnHeadGib,
  spawnLimbGib,
  spawnKnockedHelmet,
  updateGore,
  updateSeveredHeads,
  addBloodDecal,
  clearGore
} = await import('../js/world/gore.js');
const {
  FlameParticle,
  SurfaceFire,
  BurningFuelGlob,
  activeSurfaceFires,
  clearFlamethrowerState
} = await import('../js/weapons/flamethrower.js');
const { MolotovCocktail, GlassShard } = await import('../js/weapons/molotov.js');
const { AeroSuperGrenade } = await import('../js/projectiles/grenade.js');
const { ThrownTomahawk } = await import('../js/projectiles/tomahawk.js');
const { rubbleParticles } = await import('../js/projectiles/state.js');
const { spawnRubbleDebris, updateRubbleParticles } = await import('../js/projectiles/effects.js');
const {
  BulletCasing,
  ConcreteDebris,
  ShrapnelStreak,
  RicochetSpark,
  StretchedSparks,
  findPlatformLandingY,
  checkShrapnelRayHit
} = await import('../js/particles.js');
const { getSurfaceY } = await import('../js/killstreaks/supportStrikes.js');
const { getPolygonBarrelSurfaceY } = await import('../js/hazards/state.js');

switchArena('arena-2');
const A2_EFFECTIVE_GROUND_Y = 1600; // Dokladnie tak jak w js/main.js dla Areny 2

const arc24 = ARENA_PLATFORMS.find(pl => pl && pl.id === 'custom_arc_24');
const arc10 = ARENA_PLATFORMS.find(pl => pl && pl.id === 'custom_arc_10');
const arc6 = ARENA_PLATFORMS.find(pl => pl && pl.id === 'custom_arc_6');
const arc1 = ARENA_PLATFORMS.find(pl => pl && pl.id === 'custom_arc_1');
const arc19 = ARENA_PLATFORMS.find(pl => pl && pl.id === 'custom_arc_19');

assert.ok(arc24 && arc24.isClosedPolygon, 'custom_arc_24 musi istniec');
assert.ok(arc10 && arc10.isClosedPolygon, 'custom_arc_10 musi istniec');
assert.ok(arc6 && arc6.isClosedPolygon, 'custom_arc_6 musi istniec');
assert.ok(arc1 && arc1.isClosedPolygon, 'custom_arc_1 musi istniec');
assert.ok(arc19 && arc19.isClosedPolygon, 'custom_arc_19 (prop_17) musi istniec');

const arc24WalkY = getPlatformSurfaceY(arc24, 2752, A2_EFFECTIVE_GROUND_Y);
const arc10WalkY = getPlatformSurfaceY(arc10, 1100, A2_EFFECTIVE_GROUND_Y);
const arc6WalkY = getPlatformSurfaceY(arc6, 350, A2_EFFECTIVE_GROUND_Y);
assert.ok(arc24WalkY > 890 && arc24WalkY < 920, `arc24 walkY=${arc24WalkY}`);
assert.ok(arc10WalkY > 1740 && arc10WalkY < 1775, `arc10 walkY=${arc10WalkY}`);
assert.ok(arc6WalkY > 2250 && arc6WalkY < 2285, `arc6 walkY=${arc6WalkY}`);

const ELBOW_CASES = [
  { name: 'custom_arc_24', plat: arc24, x: 2752, walkY: arc24WalkY },
  { name: 'custom_arc_10 (przecina Y=1600)', plat: arc10, x: 1100, walkY: arc10WalkY },
  { name: 'custom_arc_6 (dolny sektor Y>2000)', plat: arc6, x: 350, walkY: arc6WalkY }
];

console.log('--- TEST 1: Pelny ragdoll (wszystkie 6 wezlow przez 70 klatek) na 3 kolankach + prop_17 ---');
{
  for (const tc of ELBOW_CASES) {
    const ragChar = {
      x: tc.x - 12,
      y: tc.plat.y - 80,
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
    initPlayerRagdoll(ragChar, A2_EFFECTIVE_GROUND_Y);
    for (let f = 0; f < 75; f++) {
      updatePlayerRagdoll(ragChar, A2_EFFECTIVE_GROUND_Y);
    }
    const r = ragChar.ragdoll;
    const allNodes = [
      ['pelvis', r.pelvis],
      ['chest', r.chest],
      ['footFront', r.footFront],
      ['footBack', r.footBack],
      ['handFront', r.handFront],
      ['handBack', r.handBack]
    ];
    for (const [nodeName, node] of allNodes) {
      assert.ok(
        node.y > tc.plat.y + 80,
        `[${tc.name}] Wezel ${nodeName} nie moze zawisnac w powietrzu na plat.y=${tc.plat.y} (y=${node.y.toFixed(1)})`
      );
      assert.ok(
        node.y > tc.walkY - 75 && node.y < tc.walkY + 35,
        `[${tc.name}] Wezel ${nodeName} musi spoczac w poblizu realnego luku (~${tc.walkY.toFixed(1)}), otrzymano y=${node.y.toFixed(1)}`
      );
      assert.strictEqual(
        pointInPolygon(node.x, node.y, tc.plat.polygon),
        false,
        `[${tc.name}] Wezel ${nodeName} nie moze utknac wewnatrz bryly`
      );
    }
  }

  // Wypchniecie wezla uwiezionego wewnatrz prop_17 (1515, 580)
  const trapped = {
    x: 1503, y: 550, w: 24, h: 72, vx: 0, vy: 0, facing: 1,
    upperArmLen: 14, forearmLen: 13, thighLen: 16, shinLen: 16
  };
  initPlayerRagdoll(trapped, A2_EFFECTIVE_GROUND_Y);
  trapped.ragdoll.pelvis.x = 1515;
  trapped.ragdoll.pelvis.y = 580;
  trapped.ragdoll.pelvis.oldX = 1515;
  trapped.ragdoll.pelvis.oldY = 580;
  updatePlayerRagdoll(trapped, A2_EFFECTIVE_GROUND_Y);
  assert.strictEqual(pointInPolygon(trapped.ragdoll.pelvis.x, trapped.ragdoll.pelvis.y, arc19.polygon), false);
  console.log('PASS: Wszystkie 6 wezlow ragdolla przelatuja przez AABB 3 kolanek i ląduja na realnym luku.');
}

console.log('--- TEST 2: Wszystkie czasteczki particles.js (luski, gruz, szrapnel, iskry) na 3 kolankach ---');
{
  const dt = 1 / 60;
  for (const tc of ELBOW_CASES) {
    // 2A. BulletCasing przelatuje przez pusty naroznik plat.y i dopiero nizej odbija sie / laduje na luku
    const casing = new BulletCasing({ x: tc.x, y: tc.plat.y - 20, vx: 0, vy: 180, life: 3.0 });
    let casingCrossed = false;
    for (let f = 0; f < 90; f++) {
      const alive = casing.update(dt, A2_EFFECTIVE_GROUND_Y, ARENA_PLATFORMS);
      assert.strictEqual(alive, true, `[${tc.name}] Luska nie moze zniknac w powietrzu na y=${casing.y.toFixed(1)}`);
      if (casing.y > tc.plat.y + 60 && casing.bounces === 0 && !casing.isGrounded) casingCrossed = true;
      if (casing.bounces > 0 || casing.isGrounded) break;
    }
    assert.strictEqual(casingCrossed, true, `[${tc.name}] Luska musi swobodnie przeleciec przez plat.y=${tc.plat.y}`);
    assert.ok(casing.y > tc.walkY - 25, `[${tc.name}] Luska musi uderzyc dopiero w realny luk (~${tc.walkY.toFixed(1)}), y=${casing.y.toFixed(1)}`);

    // 2B. ConcreteDebris
    const debris = new ConcreteDebris({ x: tc.x, y: tc.plat.y - 20, vx: 0, vy: 180, life: 3.5 });
    let debrisCrossed = false;
    for (let f = 0; f < 90; f++) {
      const alive = debris.update(dt, A2_EFFECTIVE_GROUND_Y, ARENA_PLATFORMS);
      assert.strictEqual(alive, true, `[${tc.name}] ConcreteDebris nie moze zniknac w powietrzu`);
      if (debris.y > tc.plat.y + 60 && debris.bounces === 0 && !debris.grounded) debrisCrossed = true;
      if (debris.bounces > 0 || debris.grounded) break;
    }
    assert.strictEqual(debrisCrossed, true, `[${tc.name}] ConcreteDebris musi przeleciec przez pusty naroznik AABB`);
    assert.ok(debris.y > tc.walkY - 25, `[${tc.name}] ConcreteDebris musi uderzyc w realny luk, y=${debris.y.toFixed(1)}`);

    // 2C. ShrapnelStreak: przelatuje przez pusty naroznik AABB (zero trafienia), trafia w realny luk
    const shrapMiss = new ShrapnelStreak({ x: tc.x, y: tc.plat.y - 10, vx: 0, vy: 1200, life: 0.2 });
    assert.strictEqual(shrapMiss.update(dt, A2_EFFECTIVE_GROUND_Y, ARENA_PLATFORMS), true, `[${tc.name}] Szrapnel nie moze zniknac w pustym narozniku AABB`);
    assert.strictEqual(checkShrapnelRayHit(tc.x, tc.plat.y - 12, tc.x, tc.plat.y + 12, A2_EFFECTIVE_GROUND_Y, ARENA_PLATFORMS), null);
    const shrapHit = checkShrapnelRayHit(tc.x, tc.walkY - 15, tc.x, tc.walkY + 15, A2_EFFECTIVE_GROUND_Y, ARENA_PLATFORMS);
    assert.ok(shrapHit && Math.abs(shrapHit.y - tc.walkY) <= 3, `[${tc.name}] Szrapnel musi trafic prawdziwy luk`);

    // 2D. RicochetSpark oraz StretchedSparks w pustym narozniku AABB nie zmieniaja kierunku
    const spark = new RicochetSpark(tc.x, tc.plat.y - 5, 0, 1);
    spark.vx = 0;
    spark.vy = 600;
    spark.update(dt, ARENA_PLATFORMS);
    assert.strictEqual(spark.vy, 600, `[${tc.name}] RicochetSpark nie moze zmienic predkosci w pustym narozniku AABB`);

    const ember = new StretchedSparks({ x: tc.x, y: tc.plat.y - 5, vx: 0, vy: 600, life: 0.5, friction: 1.0 });
    ember.update(dt, ARENA_PLATFORMS);
    assert.ok(ember.vy > 600, `[${tc.name}] StretchedSparks nie moze odbic sie w pustym narozniku AABB (vy=${ember.vy})`);
  }

  // Dodatkowe sprawdzenie pod kolankiem wkleslym w dol (custom_arc_1: pusty naroznik x=900, y=790..830)
  assert.strictEqual(checkShrapnelRayHit(860, 800, 940, 800, A2_EFFECTIVE_GROUND_Y, ARENA_PLATFORMS), null);
  assert.strictEqual(findPlatformLandingY(2752, arc24.y - 10, arc24.y + 10, A2_EFFECTIVE_GROUND_Y, ARENA_PLATFORMS), Infinity);
  console.log('PASS: Wszystkie czasteczki particles.js przelatuja przez puste narozniki AABB i koliduja z realnymi krawedziami.');
}

console.log('--- TEST 3: Krew (bloodDecals.js) i wszystkie typy gore.js na 3 kolankach ---');
{
  for (const tc of ELBOW_CASES) {
    clearGore();

    // 3A. Zakaz przyklejenia plamy w pustym narozniku AABB
    assert.strictEqual(addBloodDecal(tc.x, tc.plat.y, 1.0, 0, tc.plat), null, `[${tc.name}] Brak plamy krwi w pustym narozniku AABB`);

    // 3B. Kropla krwi (bloodParticles)
    spawnBloodSpurt(tc.x, tc.plat.y - 25, 0, 6.0, 1, 1.0);
    bloodParticles[0].x = tc.x;
    bloodParticles[0].y = tc.plat.y - 25;
    bloodParticles[0].vx = 0;
    bloodParticles[0].vy = 6.5;
    bloodParticles[0].life = 2.5;
    let bloodPassed = false;
    for (let f = 0; f < 50; f++) {
      updateGore(A2_EFFECTIVE_GROUND_Y, ARENA_PLATFORMS, []);
      if (bloodParticles.length > 0 && bloodParticles[0].y > tc.plat.y + 50) bloodPassed = true;
      if (bloodDecals.length > 0) break;
    }
    assert.strictEqual(bloodPassed, true, `[${tc.name}] Kropla krwi musi przeleciec przez plat.y=${tc.plat.y}`);
    assert.ok(bloodDecals.length >= 1 && bloodDecals[0].y > tc.walkY - 35, `[${tc.name}] Plama musi osiasc na realnym luku (y=${bloodDecals[0]?.y})`);

    // 3C. headGibs, bodyGibs, droppedWeapons (helm), severedHeads
    clearGore();
    spawnHeadGib(tc.x, tc.plat.y - 25, 0, 0, 1, {});
    headGibs[0].vx = 0; headGibs[0].vy = 5.0;
    spawnLimbGib('arm', tc.x, tc.plat.y - 25, 0, 0, 1, {});
    bodyGibs[0].vx = 0; bodyGibs[0].vy = 5.0;
    spawnKnockedHelmet(tc.x, tc.plat.y - 25, 0, 0, 1, {});
    droppedWeapons[0].vx = 0; droppedWeapons[0].vy = 5.0;
    const sevChar = { severedHead: { x: tc.x, y: tc.plat.y - 25, vx: 0, vy: 5.0, rotation: 0, rotSpeed: 0.1, facing: 1, onGround: false, life: 200, fadeTimer: 30, alpha: 1 } };

    for (let f = 0; f < 45; f++) {
      updateGore(A2_EFFECTIVE_GROUND_Y, ARENA_PLATFORMS, []);
      updateSeveredHeads([sevChar], A2_EFFECTIVE_GROUND_Y, ARENA_PLATFORMS);
    }
    assert.ok(headGibs.length > 0 && headGibs[0].y > tc.plat.y + 80, `[${tc.name}] headGib musi przeleciec ponizej plat.y (y=${headGibs[0]?.y})`);
    assert.ok(bodyGibs.length > 0 && bodyGibs[0].y > tc.plat.y + 80, `[${tc.name}] bodyGib musi przeleciec ponizej plat.y (y=${bodyGibs[0]?.y})`);
    assert.ok(droppedWeapons.length > 0 && droppedWeapons[0].y > tc.plat.y + 80, `[${tc.name}] helmet/droppedWeapon musi przeleciec ponizej plat.y (y=${droppedWeapons[0]?.y})`);
    assert.ok(sevChar.severedHead && sevChar.severedHead.y > tc.plat.y + 80, `[${tc.name}] severedHead musi przeleciec ponizej plat.y (y=${sevChar.severedHead?.y})`);
  }
  clearGore();
  console.log('PASS: Krew i wszystkie obiekty gore przelatuja przez AABB 3 kolanek i ląduja dopiero na krawedzi.');
}

console.log('--- TEST 4: Strumien ognia (stream.js), napalm, SurfaceFire, Molotov, GlassShard i Tomahawk ---');
{
  for (const tc of ELBOW_CASES) {
    clearFlamethrowerState();

    // 4A. Strumien miotacza ognia (FlameParticle ze stream.js) leci w dol przez pusty naroznik AABB (i przez Y=1600 na arc10!)
    const flame = new FlameParticle(null, tc.x, tc.plat.y - 25, Math.PI * 0.5, 19.5, null, { isSpine: true });
    flame.vx = 0;
    flame.vy = 19.5;
    let flamePassedAabb = false;
    for (let f = 0; f < 35; f++) {
      const alive = flame.update(A2_EFFECTIVE_GROUND_Y, ARENA_PLATFORMS, null, [], null);
      if (flame.y > tc.plat.y + 50 && !flame.dead) flamePassedAabb = true;
      if (!alive || flame.dead) break;
    }
    assert.strictEqual(flamePassedAabb, true, `[${tc.name}] FlameParticle musi przeleciec przez pusty naroznik AABB (plat.y=${tc.plat.y})`);
    assert.ok(activeSurfaceFires.length >= 1, `[${tc.name}] FlameParticle po uderzeniu w realny luk musi zapalic SurfaceFire`);
    assert.ok(
      Math.abs(activeSurfaceFires[0].y - tc.walkY) < 25,
      `[${tc.name}] SurfaceFire zapalone przez strumien musi lezec na luku (~${tc.walkY.toFixed(1)}), otrzymano y=${activeSurfaceFires[0].y.toFixed(1)}`
    );

    // 4B. BurningFuelGlob z effectiveGroundY = 1600
    clearFlamethrowerState();
    const glob = new BurningFuelGlob(tc.x, tc.plat.y - 25, 0, 6.5, null, 'CYAN', 1.0);
    let globPassed = false;
    for (let f = 0; f < 40; f++) {
      const alive = glob.update(A2_EFFECTIVE_GROUND_Y, ARENA_PLATFORMS, null);
      if (glob.y > tc.plat.y + 50 && alive) globPassed = true;
      if (!alive) break;
    }
    assert.strictEqual(globPassed, true, `[${tc.name}] BurningFuelGlob musi przeleciec przez pusty naroznik AABB`);
    assert.ok(glob.y > tc.walkY - 30, `[${tc.name}] BurningFuelGlob musi uderzyc w realny luk, y=${glob.y.toFixed(1)}`);

    // 4C. SurfaceFire w pustym narozniku AABB musi umrzec (nawet na Y >= 1600!)
    const ghostFire = new SurfaceFire(tc.x, tc.plat.y, 0, -1, null, 'CYAN', 36, 240, 1.0);
    for (let f = 0; f < 7; f++) ghostFire.update([], null, A2_EFFECTIVE_GROUND_Y, null);
    assert.strictEqual(ghostFire.dead, true, `[${tc.name}] SurfaceFire w pustym narozniku AABB musi spasc i umrzec`);

    // 4D. SurfaceFire na prawdziwej powierzchni luku musi przetrwac
    const realFire = new SurfaceFire(tc.x, tc.walkY, 0, -1, null, 'CYAN', 36, 240, 1.0);
    for (let f = 0; f < 12; f++) {
      assert.strictEqual(realFire.update([], null, A2_EFFECTIVE_GROUND_Y, null), true, `[${tc.name}] SurfaceFire na realnym luku musi przezyc (klatka ${f})`);
    }

    // 4E. MolotovCocktail przelatuje przez pusty naroznik AABB i Y=1600, rozbija sie dopiero na luku
    clearFlamethrowerState();
    const mol = new MolotovCocktail({ team: 'CYAN' }, tc.x, tc.walkY + 50, 1.0, tc.x, tc.plat.y - 25);
    mol.x = tc.x; mol.y = tc.plat.y - 25; mol.prevX = mol.x; mol.prevY = mol.y; mol.vx = 0; mol.vy = 8.0;
    let molPassed = false;
    for (let f = 0; f < 40; f++) {
      const alive = mol.update(A2_EFFECTIVE_GROUND_Y, ARENA_PLATFORMS, null, [], null);
      if (mol.y > tc.plat.y + 50 && !mol.detonated) molPassed = true;
      if (!alive || mol.detonated) break;
    }
    assert.strictEqual(molPassed, true, `[${tc.name}] Molotov musi przeleciec przez pusty naroznik AABB i Y=1600`);
    assert.ok(mol.detonated && mol.y > tc.walkY - 35, `[${tc.name}] Molotov musi rozbic sie na realnym luku, y=${mol.y.toFixed(1)}`);

    // 4F. GlassShard nie odbija sie od AABB ani od Y=1600
    const shard = new GlassShard(tc.x, tc.plat.y - 15, 0, 0);
    shard.vx = 0; shard.vy = 8.0;
    let shardPassed = false;
    for (let f = 0; f < 30; f++) {
      shard.update(A2_EFFECTIVE_GROUND_Y, ARENA_PLATFORMS);
      if (shard.y > tc.plat.y + 50) shardPassed = true;
    }
    assert.strictEqual(shardPassed, true, `[${tc.name}] GlassShard musi przeleciec przez pusty naroznik AABB`);
  }

  // 4G. Strumien ognia pod wklęslym w dol kolankiem custom_arc_1 (x=860..940, y=800): przelatuje czysto bez trafienia
  clearFlamethrowerState();
  const underFlame = new FlameParticle(null, 860, 800, 0, 14, null, { isSpine: true });
  underFlame.vx = 14; underFlame.vy = 0;
  for (let f = 0; f < 4; f++) {
    assert.strictEqual(underFlame.update(A2_EFFECTIVE_GROUND_Y, ARENA_PLATFORMS, null, [], null), true, 'Strumien pod custom_arc_1 nie moze uderzyc w pusty naroznik AABB');
  }
  assert.strictEqual(activeSurfaceFires.length, 0, 'Brak ognia w pustym powietrzu pod custom_arc_1');

  // 4H. ThrownTomahawk wbity w custom_arc_24 nie teleportuje sie do plat.y - 3 (637)
  const axe = new ThrownTomahawk(null, 2752, arc24WalkY + 30, 1.0, 2752, arc24.y - 20);
  axe.x = 2752; axe.y = arc24.y - 20; axe.prevX = axe.x; axe.prevY = axe.y; axe.vx = 0; axe.vy = 10;
  for (let f = 0; f < 45; f++) {
    axe.update(A2_EFFECTIVE_GROUND_Y, ARENA_PLATFORMS, null, [], null);
  }
  assert.strictEqual(axe.state, 'GROUNDED', 'Tomahawk musi wbic sie w realny luk custom_arc_24');
  assert.ok(Math.abs(axe.y - arc24WalkY) < 25, `Wbity tomahawk musi zostac na luku (~${arc24WalkY.toFixed(1)}), a NIE na plat.y=${arc24.y} (y=${axe.y.toFixed(1)})`);
  clearFlamethrowerState();
  console.log('PASS: Strumien ognia, napalm, SurfaceFire, Molotov, szklo i Tomahawk bez wyciekow AABB.');
}

console.log('--- TEST 5: Raycast, LOS, Granat, Rubble, Beczki, spawnGrounder i supportStrikes ---');
{
  // 5A. Promienie w pustych naroznikach AABB (custom_arc_24, custom_arc_10, pod custom_arc_1) -> null / clear LOS
  assert.strictEqual(checkRayObstacleCollision(2640, arc24.y + 10, 2755, arc24.y + 10, A2_EFFECTIVE_GROUND_Y, null, null), null, 'Promien w pustym narozniku custom_arc_24 musi zwrocic null');
  assert.strictEqual(hasClearLineOfSight(2640, arc24.y + 10, 2755, arc24.y + 10, A2_EFFECTIVE_GROUND_Y), true, 'LOS w pustym narozniku custom_arc_24 musi byc czysty');
  assert.strictEqual(checkRayObstacleCollision(1030, arc10.y + 15, 1140, arc10.y + 15, A2_EFFECTIVE_GROUND_Y, null, null), null, 'Promien w pustym narozniku custom_arc_10 musi zwrocic null');
  assert.strictEqual(checkRayObstacleCollision(860, 800, 940, 800, A2_EFFECTIVE_GROUND_Y, null, null), null, 'Promien w pustym narozniku pod custom_arc_1 musi zwrocic null');

  // Promien trafiajacy w realny luk custom_arc_24 -> trafienie dokladnie na krzywiznie
  const realRay = checkRayObstacleCollision(2752, arc24.y - 10, 2752, arc24WalkY + 40, A2_EFFECTIVE_GROUND_Y, null, null);
  assert.ok(realRay && realRay.hit && Math.abs(realRay.y - arc24WalkY) <= 3, `Promien pionowy musi trafic realny luk (~${arc24WalkY}), otrzymano y=${realRay?.y}`);

  // 5B. Granat oraz gruz rubbleParticles na custom_arc_24 i custom_arc_10
  for (const tc of [ELBOW_CASES[0], ELBOW_CASES[1]]) {
    const g = new AeroSuperGrenade({ team: 'CYAN' }, tc.x, tc.walkY + 40, 1.0, tc.x, tc.plat.y - 25, 150);
    g.x = tc.x; g.y = tc.plat.y - 25; g.prevX = g.x; g.prevY = g.y; g.vx = 0; g.vy = 6.0;
    let gPassed = false;
    for (let f = 0; f < 40; f++) {
      g.update(A2_EFFECTIVE_GROUND_Y, ARENA_PLATFORMS, null, []);
      if (g.y > tc.plat.y + 45 && g.bounces === 0) gPassed = true;
      if (g.bounces > 0) break;
    }
    assert.strictEqual(gPassed, true, `[${tc.name}] Granat musi przeleciec przez pusty naroznik AABB`);
    assert.ok(g.bounces > 0 && g.y > tc.walkY - 40, `[${tc.name}] Granat musi odbic sie dopiero na krawedzi luku (y=${g.y.toFixed(1)})`);

    rubbleParticles.length = 0;
    spawnRubbleDebris(tc.x, tc.plat.y - 25, 1);
    rubbleParticles[0].x = tc.x; rubbleParticles[0].y = tc.plat.y - 25; rubbleParticles[0].vx = 0; rubbleParticles[0].vy = 6.0;
    let rPassed = false;
    for (let f = 0; f < 40; f++) {
      updateRubbleParticles(A2_EFFECTIVE_GROUND_Y, ARENA_PLATFORMS);
      if (rubbleParticles.length > 0 && rubbleParticles[0].y > tc.plat.y + 45 && rubbleParticles[0].bounces === 0) rPassed = true;
      if (rubbleParticles.length > 0 && rubbleParticles[0].bounces > 0) break;
    }
    assert.strictEqual(rPassed, true, `[${tc.name}] Rubble musi przeleciec przez pusty naroznik AABB`);
    assert.ok(rubbleParticles.length > 0 && rubbleParticles[0].bounces > 0 && rubbleParticles[0].y > tc.walkY - 40);
    rubbleParticles.length = 0;
  }

  // 5C. Pomocniki zapytań: spawnGrounder.getPlatformTopAtX, supportStrikes.getSurfaceY, barrel surface, bezalokacyjne out
  assert.ok(Math.abs(getPlatformTopAtX(arc24, 2752, A2_EFFECTIVE_GROUND_Y) - arc24WalkY) <= 2, 'getPlatformTopAtX musi zwrocic realny luk, nie plat.y');
  const strikeY = getSurfaceY(2752, arc24.y);
  assert.ok(Math.abs(strikeY - arc24WalkY) <= 15, `supportStrikes.getSurfaceY w (2752, ${arc24.y}) musi trafic w luk (~${arc24WalkY}), nie w AABB (${strikeY})`);
  assert.ok(Math.abs(getPolygonBarrelSurfaceY(arc24.polygon, 2752, arc24.y - 20) - arc24WalkY) <= 2);

  const outC = { hit: false, nx: 0, ny: 0, pen: 0, hitX: 0, hitY: 0, edgeIndex: -1, walkable: false };
  const outS = { hit: false, t: 0, x: 0, y: 0, hitX: 0, hitY: 0, nx: 0, ny: 0, edgeIndex: -1, walkable: false };
  assert.strictEqual(resolveCircleVsClosedPolygon(2752, arc24.y, 8, arc24.polygon, arc24._polyBounds, outC), null);
  assert.strictEqual(intersectSegmentWithClosedPolygon(2752, arc24.y - 10, 2752, arc24.y + 30, arc24.polygon, arc24._polyBounds, outS), null);
  assert.strictEqual(isPointInsideSolidPlatform(2752, arc24.y + 10, arc24, A2_EFFECTIVE_GROUND_Y), false);
  assert.strictEqual(resolveCircleVsClosedPolygon(2752, arc24WalkY - 4, 8, arc24.polygon, arc24._polyBounds, outC), outC);
  assert.strictEqual(intersectSegmentWithClosedPolygon(2752, arc24WalkY - 20, 2752, arc24WalkY + 20, arc24.polygon, arc24._polyBounds, outS), outS);

  console.log('PASS: Raycast, LOS, granaty, gruz, beczki, spawnGrounder i supportStrikes bez wyciekow AABB.');
}

console.log('\n[SUKCES] Wszystkie 5 twardych testow regresyjnych na 4 kolankach Areny 2 przeszly bez bledow!');
