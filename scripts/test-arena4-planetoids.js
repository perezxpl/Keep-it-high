// =========================================================================
// SCRIPTS/TEST-ARENA4-PLANETOIDS.JS
// Kompleksowy pakiet testow regresyjnych dla Areny 4 (SEKTOR 04 // PAS ORBITALNY - ETAP 1.5):
// 1. Przeskalowana arena (4900x2250), 3 unikalne planetoidy (r=500/680/860 <= 880),
//    organiczne jaskinie (pofalowane dno, niski skosny strop <136px), ZERO jump-streams
// 2. Spawny TDM/FFA (6 CYAN + 6 ORANGE), bazy CTF, 8 beczek, 8 pickupow i strefa prozni
// 3. NavGraph przy angle===0: 0 jump-streams, 1 spojna skladowa (100%), pelne dwukierunkowe
//    trasy CTF Blue <-> Red i ze wszystkich 12 spawnow wylacznie skokiem i jetpackiem (FLY)
// 4. Fizyka ciezkiego obrotu z bezwladnoscia: masa Bastion < Kopalnia < Odlamek (<= 0.60 rad/s),
//    plynne rozpedzanie i wyhamowywanie po puszczeniu sterowania, in-place bez alokacji (0 NaN)
// 5. Killstreak ORBITAL_TURRET (prog 5, 16s), luk +/-maxArc, killedByKillstreak=true,
//    zgon/odpiecie + ciezki auto-powrot do 0 deg
// 6. Audyt renderera Canvas2D (4 warstwy lotu + organiczne jaskinie):
//    0 NaN, 0 shadowBlur>0, 0 gradientow, 0 ctx.filter
// ZERO EMOJIS.
// =========================================================================

import assert from 'node:assert/strict';

function makeMockElement(id = '') {
  const classes = new Set();
  return {
    id, tagName: 'DIV', style: {}, dataset: {}, value: '', textContent: '', disabled: false, children: [],
    classList: {
      add: (c) => classes.add(c),
      remove: (c) => classes.delete(c),
      toggle: (c, f) => {
        if (f === undefined) {
          if (classes.has(c)) { classes.delete(c); return false; }
          classes.add(c); return true;
        }
        if (f) classes.add(c); else classes.delete(c);
        return !!f;
      },
      contains: (c) => classes.has(c)
    },
    appendChild: () => {},
    addEventListener: () => {},
    querySelector: () => null,
    querySelectorAll: () => [],
    getContext: () => null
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
  globalThis.CustomEvent = class CustomEvent {
    constructor(type, opts = {}) { this.type = type; this.detail = opts.detail; }
  };
  globalThis.dispatchEvent = () => {};
  globalThis.performance = globalThis.performance || { now: () => Date.now() };
  globalThis.localStorage = {
    getItem: (k) => (store.has(k) ? store.get(k) : null),
    setItem: (k, v) => { store.set(k, String(v)); },
    removeItem: (k) => { store.delete(k); }
  };
  globalThis.Image = class MockImage {
    constructor() { this.complete = true; this.naturalWidth = 512; this.naturalHeight = 288; this._src = ''; }
    set src(v) { this._src = String(v || ''); }
    get src() { return this._src; }
  };
  globalThis.document = {
    createElement: (tag) => makeMockElement(tag),
    getElementById: (id) => makeMockElement(id),
    querySelector: () => null,
    querySelectorAll: () => [],
    addEventListener: () => {},
    removeEventListener: () => {}
  };
}

setupEnv();

await import('../js/config.js');
await import('../js/world.js');
const { switchArena, ARENA_PLATFORMS } = await import('../js/obstacles.js');
const { getActiveArena } = await import('../js/arenas/index.js');
const arena4Mod = await import('../js/arenas/arena4/index.js');
const {
  computeRiverFlowDirection
} = await import('../js/arenas/arena4/beltBackground.js');
const {
  ARENA_4_CONFIG,
  ARENA_4_PLATFORMS,
  ARENA_4_ALL_PLATFORMS,
  ARENA_4_CTF_BASES,
  ARENA_4_BARREL_SPAWNS,
  ARENA_4_PICKUP_SPAWNS,
  ARENA_4_PLANETOID_DEFS,
  ARENA_4_WORLD_W,
  ARENA_4_WORLD_H,
  ARENA_4_ABYSS_DEATH_Y,
  ARENA_4_FLIGHT_DIR_X,
  ARENA_4_FLIGHT_DIR_Y,
  ARENA_4_TAIL_DIR_X,
  ARENA_4_TAIL_DIR_Y,
  ORBITAL_CONTROL_DURATION,
  planetoidStates,
  getPlanetoidStateById,
  MAX_DRIFTING_ASTEROIDS,
  DRIFTING_ASTEROID_TTL,
  DRIFTING_ASTEROID_MAX_SPEED,
  DRIFTING_ASTEROID_MAX_ANGULAR_SPEED,
  driftingAsteroids,
  DRIFTING_ASTEROID_PLATFORMS,
  driftingAsteroidStats,
  resetDriftingAsteroids,
  getActiveDriftingAsteroidCount,
  applyBulletImpulseToDriftingAsteroid,
  BELT_STREAM_DX,
  BELT_STREAM_DY,
  BELT_DEPTH_ROCK_COUNT,
  STAR_COUNT,
  SPACE_DUST_COUNT,
  SPACE_DUST_PARALLAX,
  PLANETOID_WAKE_COUNT,
  computeStarScreenPosition,
  computeVanishingPoint,
  computeBeltRockScreenState,
  computeSpaceDustScreenPos,
  stepBeltBackground,
  getSpaceDustMinSpeed,
  getSpaceDustMaxSpeed,
  getBeltBackgroundStats,
  orbitalControlState,
  orbitalProjectiles,
  orbitalBeams,
  clampAngleToPlanetoidTurretArc,
  activateOrbitalTurretAtTerminal: _rawActivateOrbitalTurretAtTerminal,
  grantTurretCoreModule,
  deactivateOrbitalTurret,
  feedOrbitalInput,
  drawArena4Background,
  drawArena4Foreground,
  updateArena4,
  resetArena4
} = arena4Mod;
const activateOrbitalTurretAtTerminal = (op, opts) => {
  if (!opts?.fromNetwork) grantTurretCoreModule(op);
  return _rawActivateOrbitalTurretAtTerminal(op, opts);
};
const { ARENA_BARREL_SPAWNS, hazardsState } = await import('../js/hazards/state.js');
const { measureCeilingClearance, FIRE_MAX_CEILING_PROBE } = await import('../js/hazards/fireSurface.js');
const { pointInPolygon, getPolygonEdgeOutwardNormal } = await import('../js/obstacles/polygonCollision.js');
const { player, updatePlayer } = await import('../js/player.js');
const { checkPlayerPlatformLanding } = await import('../js/obstacles.js');
const { isGroundAt } = await import('../js/world.js');
const { getArenaHorizontalWidth } = await import('../js/botSensors.js');
const { RpgRocket } = await import('../js/weapons/rocket.js');
const { deathmatchState } = await import('../js/deathmatch/index.js');
const {
  killstreakState,
  initKillstreaks,
  registerKillstreakKill,
  activateOrbitalTurret,
  isArena4ActiveForKillstreaks
} = await import('../js/killstreaks/index.js');
const { isOrbitalControlActive } = await import('../js/killstreaks/arenaSpecialBridge.js');
const { processOrbitalControlFrame } = await import('../js/input/orbitalControlAdapter.js');
const { getCameraOverride, setCameraOverride, clearCameraOverride } = await import('../js/cameraOverride.js');
const {
  camera,
  updateCamera,
  clampCamera,
  setCameraArenaId,
  setCameraCanvas,
  updateCanvasDimensionsCache,
  getArenaCameraProfile,
  getArenaVisualBounds,
  drawArenaOverscrollMaskAndFrame
} = await import('../js/camera.js');
const {
  buildArenaNavGraph,
  findNearestNavNode,
  findNavPath,
  getNavGraphStats
} = await import('../js/botNavGraph.js');
const { CTF_ARENA_BASES, normalizeCtfArenaKey } = await import('../js/ctf/state.js');

function getPolygonSignedArea2(poly) {
  let area2 = 0;
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i];
    const b = poly[(i + 1) % poly.length];
    area2 += (b.x - a.x) * (b.y + a.y);
  }
  return area2;
}

function sampleTopSurfaceAtX(plat, x, targetY = null) {
  const poly = plat.polygon;
  if (Array.isArray(poly) && poly.length >= 3) {
    let bestY = null;
    let bestDist = Infinity;
    for (let i = 0; i < poly.length; i++) {
      const a = poly[i];
      const b = poly[(i + 1) % poly.length];
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const len = Math.hypot(dx, dy);
      if (len < 1e-5) continue;
      const ny = -dx / len;
      if (ny >= -0.62) continue;
      const minEx = Math.min(a.x, b.x);
      const maxEx = Math.max(a.x, b.x);
      if (x >= minEx - 1 && x <= maxEx + 1) {
        const t = Math.abs(dx) < 1e-5 ? 0.5 : Math.max(0, Math.min(1, (x - a.x) / dx));
        const sy = a.y + t * dy;
        const d = targetY === null ? Math.abs(sy) : Math.abs(sy - targetY);
        if (bestY === null || d < bestDist) {
          bestY = sy;
          bestDist = d;
        }
      }
    }
    if (bestY !== null) return bestY;
  }
  const pts = plat.surfacePoints;
  if (!Array.isArray(pts) || pts.length < 2) return null;
  for (let i = 0; i < pts.length - 1; i++) {
    const a = pts[i];
    const b = pts[i + 1];
    const minEx = Math.min(a.x, b.x);
    const maxEx = Math.max(a.x, b.x);
    if (x >= minEx - 1 && x <= maxEx + 1) {
      const dx = b.x - a.x;
      if (Math.abs(dx) < 1e-5) return Math.min(a.y, b.y);
      const t = Math.max(0, Math.min(1, (x - a.x) / dx));
      return a.y + t * (b.y - a.y);
    }
  }
  return null;
}

let passed = 0;
function test(name, fn) {
  fn();
  passed++;
  console.log(`[PASS] ${name}`);
}

// 1. Rozszerzona mapa (7600x4400), 3 powiekszone planetoidy (r=680/900/1120 <= 1150), marginesy pelnych okregow obrotu, jaskinie i 0 jump-streams
test('1. Expanded map (7600x4400), full-rotation margins, 3 organic planetoids (r=680/900/1120), low sloped cave ceiling (<136px), ZERO jump-streams', () => {
  resetArena4();
  assert.equal(ARENA_4_WORLD_W, 7600, 'Expected expanded width 7600');
  assert.equal(ARENA_4_WORLD_H, 4400, 'Expected expanded height 4400');
  assert.equal(ARENA_4_ABYSS_DEATH_Y, 4320, 'Expected abyssDeathY 4320');
  assert.equal(ORBITAL_CONTROL_DURATION, 16.0, 'Expected 16s orbital turret control duration');

  // Odwrocony wektor lotu (planetoidy leca w lewy dol, ogon i wyprzedzane bryly w prawo-gore)
  assert.equal(ARENA_4_FLIGHT_DIR_X, -0.96);
  assert.equal(ARENA_4_FLIGHT_DIR_Y, 0.28);
  assert.equal(ARENA_4_TAIL_DIR_X, 0.96);
  assert.equal(ARENA_4_TAIL_DIR_Y, -0.28);
  assert.equal(BELT_STREAM_DX, 0.96);
  assert.equal(BELT_STREAM_DY, -0.28);

  // Twardy test: 0 strumieni przelotowych
  assert.equal('ARENA_4_JUMP_STREAMS' in arena4Mod, false, 'ARENA_4_JUMP_STREAMS must be completely removed');
  assert.equal(ARENA_4_CONFIG.jumpStreams, undefined, 'ARENA_4_CONFIG.jumpStreams must be absent');
  assert.equal(arena4Mod.default.jumpStreams, undefined, 'arena4.jumpStreams must be absent');

  assert.equal(ARENA_4_PLANETOID_DEFS.length, 3, 'Expected exactly 3 planetoids');
  const ids = ARENA_4_PLANETOID_DEFS.map((d) => d.id);
  assert.deepEqual(ids, ['ODLAMEK', 'KOPALNIA', 'BASTION']);

  // Promienie 680 / 900 / 1120 i sufit <= 1150 px pod WebP 2048x2048 w Etapie 2B
  assert.equal(ARENA_4_PLANETOID_DEFS[0].radius, 680);
  assert.equal(ARENA_4_PLANETOID_DEFS[1].radius, 900);
  assert.equal(ARENA_4_PLANETOID_DEFS[2].radius, 1120);
  for (const def of ARENA_4_PLANETOID_DEFS) {
    assert.ok(def.radius <= 1150, `${def.id} radius ${def.radius} must not exceed 1150`);
    const topMargin = def.cy - def.radius;
    const bottomMargin = ARENA_4_ABYSS_DEATH_Y - (def.cy + def.radius);
    const leftMargin = def.cx - def.radius;
    const rightMargin = ARENA_4_WORLD_W - (def.cx + def.radius);
    const minTop = def.id === 'ODLAMEK' ? 220 : 550;
    const minLeft = def.id === 'ODLAMEK' ? 650 : 1200;
    assert.ok(topMargin >= minTop, `${def.id} full-rotation top margin ${topMargin} must be >= ${minTop} px`);
    assert.ok(bottomMargin >= 550, `${def.id} full-rotation bottom margin to abyss ${bottomMargin} must be >= 550 px`);
    assert.ok(leftMargin >= minLeft, `${def.id} full-rotation left margin ${leftMargin} must be >= ${minLeft} px`);
    assert.ok(rightMargin >= 1200, `${def.id} full-rotation right margin ${rightMargin} must be >= 1200 px`);
  }

  // Dodatkowe wymogi marginesow szczegolowych i luzu luf P-01 od P-02 (przy offset=0,0 1:1)
  const p1Def = ARENA_4_PLANETOID_DEFS[0];
  const p2Def = ARENA_4_PLANETOID_DEFS[1];
  const p1MuzzleR = Math.hypot(p1Def.turret.barrelPivot.localX + p1Def.turret.barrelLen, p1Def.turret.barrelPivot.localY);
  let p2MaxRockR = 0;
  for (const plat of ARENA_4_PLATFORMS) {
    if (plat.planetoidId !== 'KOPALNIA' || !plat.polygon) continue;
    for (const v of plat.polygon) p2MaxRockR = Math.max(p2MaxRockR, Math.hypot(v.localX, v.localY));
  }
  const p1ToP2BarrelGap = Math.hypot(p1Def.cx - p2Def.cx, p1Def.cy - p2Def.cy) - (p1MuzzleR + p2MaxRockR);
  assert.equal(p1Def.unifiedSpriteOffsetX, 0, 'P-01 unifiedSpriteOffsetX must be 0');
  assert.equal(p1Def.unifiedSpriteOffsetY, 0, 'P-01 unifiedSpriteOffsetY must be 0');
  assert.ok(p1Def.cy - p1MuzzleR >= 0, `P-01 muzzle circle must stay inside top world edge (top=${(p1Def.cy - p1MuzzleR).toFixed(1)})`);
  assert.ok(p1ToP2BarrelGap >= 220, `P-01 extended barrel clearance to P-02 must be >= 220 px (got ${p1ToP2BarrelGap.toFixed(1)})`);
  assert.ok(ARENA_4_ABYSS_DEATH_Y - (ARENA_4_PLANETOID_DEFS[1].cy + ARENA_4_PLANETOID_DEFS[1].radius) >= 550, 'P-02 bottom margin >= 550 px');
  assert.ok(ARENA_4_PLANETOID_DEFS[1].cx - ARENA_4_PLANETOID_DEFS[1].radius >= 1200, 'P-02 left open space >= 1200 px');
  assert.ok(ARENA_4_PLANETOID_DEFS[2].cy - ARENA_4_PLANETOID_DEFS[2].radius >= 900, 'P-03 top margin >= 900 px');
  assert.ok(ARENA_4_ABYSS_DEATH_Y - (ARENA_4_PLANETOID_DEFS[2].cy + ARENA_4_PLANETOID_DEFS[2].radius) >= 900, 'P-03 bottom margin >= 900 px');
  assert.ok(ARENA_4_WORLD_W - (ARENA_4_PLANETOID_DEFS[2].cx + ARENA_4_PLANETOID_DEFS[2].radius) >= 1200, 'P-03 right open space >= 1200 px');

  // Zadne 2 pelne okregi obrotu planetoid nie nakladaja sie na siebie
  for (let i = 0; i < ARENA_4_PLANETOID_DEFS.length; i++) {
    for (let j = i + 1; j < ARENA_4_PLANETOID_DEFS.length; j++) {
      const a = ARENA_4_PLANETOID_DEFS[i];
      const b = ARENA_4_PLANETOID_DEFS[j];
      const dist = Math.hypot(a.cx - b.cx, a.cy - b.cy);
      assert.ok(dist >= a.radius + b.radius, `Rotation circles ${a.id} and ${b.id} overlap (${dist.toFixed(1)} < ${a.radius + b.radius})`);
    }
  }

  const turretTypes = new Set(ARENA_4_PLANETOID_DEFS.map((d) => d.turret.type));
  assert.equal(turretTypes.size, 3, 'Each planetoid must have a distinct turret weapon');

  // Uklad trojkata: 2 po lewej pietrowo, 1 najwieksza po prawej
  assert.ok(ARENA_4_PLANETOID_DEFS[0].cy < ARENA_4_PLANETOID_DEFS[1].cy - 1200, 'ODLAMEK stacked well above KOPALNIA');
  assert.ok(ARENA_4_PLANETOID_DEFS[2].cx > ARENA_4_PLANETOID_DEFS[0].cx + 2000, 'BASTION on right side');
  assert.ok(ARENA_4_PLANETOID_DEFS[2].cx > ARENA_4_PLANETOID_DEFS[1].cx + 2200, 'BASTION right of KOPALNIA');

  // Wszystkie wielokaty: poprawne CW (area2 < 0), walkable krawedz 0, wierzcholki mieszcza sie w promieniu
  const closedPolys = ARENA_4_PLATFORMS.filter((p) => p.isClosedPolygon);
  assert.ok(closedPolys.length >= 16, `Expected >= 16 closed polygons, got ${closedPolys.length}`);
  for (const p of closedPolys) {
    const def = ARENA_4_PLANETOID_DEFS.find((d) => d.id === p.planetoidId);
    assert.ok(def, `${p.id} must map to a planetoid`);
    const area2 = getPolygonSignedArea2(p.polygon);
    assert.ok(area2 < 0, `${p.id} must have CW winding (area2 < 0), got ${area2}`);
    const edgeNorm = getPolygonEdgeOutwardNormal(p.polygon, 0, 1);
    assert.ok(edgeNorm && edgeNorm.ny < -0.62, `${p.id} edge 0 must be walkable (ny=${edgeNorm?.ny})`);
    for (const v of p.polygon) {
      const dist = Math.hypot(v.localX, v.localY);
      assert.ok(dist <= def.radius + 1, `${p.id} vertex (${v.localX},${v.localY}) exceeds radius ${def.radius} (dist=${dist.toFixed(1)})`);
    }
  }

  // Organiczny chodnik KOPALNI: pofalowane dno (nie plaskie) oraz lokalny niski strop (< 136 px) pod splaszczanie ognia
  const mineFloor = ARENA_4_PLATFORMS.find((p) => p.id === 'a4_p2_south_mass');
  const floorYs = new Set(mineFloor.surfacePoints.map((pt) => Math.round(pt.y)));
  assert.ok(floorYs.size >= 4, `KOPALNIA cave floor must be undulating, found only ${floorYs.size} distinct Y levels`);

  const mineDef = ARENA_4_PLANETOID_DEFS[1];
  const mineClearance = measureCeilingClearance(mineDef.cx + 300, mineDef.cy + 342, ARENA_4_WORLD_H, ARENA_4_PLATFORMS, null, null, FIRE_MAX_CEILING_PROBE);
  assert.ok(mineClearance < FIRE_MAX_CEILING_PROBE && mineClearance >= 95, `KOPALNIA low sloped cave ceiling clearance expected in [95..135], got ${mineClearance}`);
});

// 2. Spawny (12), bazy CTF, 8 beczek, 8 pickupow i strefa smierci prozni
test('2. Spawns (6 CYAN + 6 ORANGE), CTF bases, 8 barrels, 8 pickups are collision-free and void kills fallen players', () => {
  resetArena4();
  assert.equal(ARENA_4_CONFIG.spawns.length, 12, 'Expected 12 spawns');
  const cyanSpawns = ARENA_4_CONFIG.spawns.filter((s) => s.team === 'CYAN');
  const orangeSpawns = ARENA_4_CONFIG.spawns.filter((s) => s.team === 'ORANGE');
  assert.equal(cyanSpawns.length, 6, 'Expected 6 CYAN spawns');
  assert.equal(orangeSpawns.length, 6, 'Expected 6 ORANGE spawns');

  const closedPolys = ARENA_4_PLATFORMS.filter((p) => p.isClosedPolygon);
  const walls = ARENA_4_PLATFORMS.filter((p) => p.isWall);

  function assertPointClear(label, cx, feetY, bodyH = 68) {
    assert.ok(cx > 80 && cx < ARENA_4_WORLD_W - 80, `${label} x=${cx} too close to boundary`);
    assert.ok(feetY < ARENA_4_ABYSS_DEATH_Y - 20, `${label} feetY=${feetY} in abyss`);
    for (const w of walls) {
      assert.ok(!(cx >= w.x && cx <= w.x + w.w), `${label} inside wall ${w.id}`);
    }
    const probesY = [feetY - 8, feetY - bodyH * 0.5, feetY - bodyH + 4];
    for (const py of probesY) {
      for (const poly of closedPolys) {
        assert.equal(pointInPolygon(cx, py, poly.polygon), false, `${label} (${cx},${py}) penetrates ${poly.id}`);
      }
    }
    let nearestDist = Infinity;
    for (const p of ARENA_4_PLATFORMS) {
      if (p.isWall) continue;
      const sy = sampleTopSurfaceAtX(p, cx, feetY);
      if (sy !== null) {
        const d = Math.abs(sy - feetY);
        if (d < nearestDist) nearestDist = d;
      }
    }
    assert.ok(nearestDist <= 4, `${label} not grounded on walkable surface (nearestDist=${nearestDist.toFixed(1)}px)`);
  }

  for (let i = 0; i < ARENA_4_CONFIG.spawns.length; i++) {
    const sp = ARENA_4_CONFIG.spawns[i];
    assertPointClear(`spawn[${i}]`, sp.x, sp.y + 72, 68);
  }

  assertPointClear('ctf_blue', ARENA_4_CTF_BASES.blue.x, ARENA_4_CTF_BASES.blue.y, 64);
  assertPointClear('ctf_red', ARENA_4_CTF_BASES.red.x, ARENA_4_CTF_BASES.red.y, 64);
  assert.deepEqual(CTF_ARENA_BASES.ARENA_4.blue, ARENA_4_CTF_BASES.blue);
  assert.deepEqual(CTF_ARENA_BASES.ARENA_4.red, ARENA_4_CTF_BASES.red);
  assert.equal(normalizeCtfArenaKey('PAS_ORBITALNY'), 'ARENA_4');
  assert.equal(normalizeCtfArenaKey('ORBITAL_BELT'), 'ARENA_4');

  assert.ok(ARENA_4_BARREL_SPAWNS.length >= 6 && ARENA_4_BARREL_SPAWNS.length <= 8);
  assert.equal(ARENA_BARREL_SPAWNS['arena-4'].length, ARENA_4_BARREL_SPAWNS.length);
  for (const b of ARENA_4_BARREL_SPAWNS) {
    assertPointClear(b.id, b.x + 13, b.y + 38, 36);
  }

  assert.ok(ARENA_4_PICKUP_SPAWNS.length >= 6);
  for (const pk of ARENA_4_PICKUP_SPAWNS) {
    assertPointClear(pk.id, pk.x, pk.y, 32);
  }

  const fallen = { x: 2250, y: ARENA_4_ABYSS_DEATH_Y - 20, w: 24, h: 70, hp: 100, isDead: false, isBot: false };
  updateArena4(1 / 60, [fallen]);
  assert.equal(fallen.isDead, true, 'Entity below abyssDeathY must die');
});

// 3. NavGraph przy angle===0 bez ani jednego strumienia: 1 spojna skladowa (100%), pelne trasy CTF i 12 spawnow
test('3. NavGraph on ARENA_4 with ZERO jump-streams has 1 connected component (100%), bidirectional CTF and all 12 spawns via FLY/JUMP', () => {
  switchArena('ARENA_4', player);
  const arena = getActiveArena();
  assert.equal(arena.id, 'arena-4');
  assert.equal(arena.alias, 'ARENA_4_ORBITAL_BELT');
  assert.equal(arena.jumpStreams, undefined, 'Active arena must have 0 jump-streams');
  assert.equal(isArena4ActiveForKillstreaks(), true);

  const graph = buildArenaNavGraph({
    arenaId: 'ARENA_4',
    worldMinX: 0,
    worldWidth: ARENA_4_WORLD_W,
    worldMinY: 0,
    worldHeight: ARENA_4_WORLD_H,
    killY: ARENA_4_ABYSS_DEATH_Y,
    botWidth: 26,
    botHeight: 72,
    platforms: ARENA_PLATFORMS.slice()
  });

  // Sprawdz, ze dynamiczne odlamki sa w ARENA_PLATFORMS, ale 100% wykluczone ze statycznego NavGraphu
  assert.equal(ARENA_PLATFORMS.length, ARENA_4_ALL_PLATFORMS.length, 'ARENA_PLATFORMS must include preallocated drifting asteroid slots');
  assert.equal(ARENA_PLATFORMS.filter((p) => p && p.isDynamicDebris).length, MAX_DRIFTING_ASTEROIDS);
  const staticOnlyGraph = buildArenaNavGraph({
    arenaId: 'ARENA_4',
    worldMinX: 0,
    worldWidth: ARENA_4_WORLD_W,
    worldMinY: 0,
    worldHeight: ARENA_4_WORLD_H,
    killY: ARENA_4_ABYSS_DEATH_Y,
    botWidth: 26,
    botHeight: 72,
    platforms: ARENA_4_PLATFORMS.slice()
  });

  const stats = getNavGraphStats(graph);
  const staticStats = getNavGraphStats(staticOnlyGraph);
  assert.equal(stats.nodeCount, staticStats.nodeCount, 'isDynamicDebris drifting asteroids must be excluded from static NavGraph nodes');
  assert.equal(stats.edgeCount, staticStats.edgeCount, 'isDynamicDebris drifting asteroids must be excluded from static NavGraph edges');
  assert.ok(stats.nodeCount >= 45, `Expected >= 45 NavGraph nodes, got ${stats.nodeCount}`);
  assert.ok(stats.edgeCount >= 100, `Expected >= 100 NavGraph edges, got ${stats.edgeCount}`);
  assert.ok(stats.flyEdges >= 20, `Expected FLY edges linking planetoids, got ${stats.flyEdges}`);
  assert.equal(stats.componentCount, 1, `Expected 1 connected NavGraph component without jump-streams, got ${stats.componentCount}`);
  assert.equal(stats.mainComponentPct, 100, `Expected 100% main component, got ${stats.mainComponentPct}%`);

  const pathBuf = new Int32Array(256);
  const navOpts = { canFly: true, maxFlyFuel: 144 };
  const blueNode = findNearestNavNode(graph, ARENA_4_CTF_BASES.blue.x, ARENA_4_CTF_BASES.blue.y);
  const redNode = findNearestNavNode(graph, ARENA_4_CTF_BASES.red.x, ARENA_4_CTF_BASES.red.y);
  assert.ok(blueNode >= 0 && redNode >= 0);

  const lenB2R = findNavPath(graph, ARENA_4_CTF_BASES.blue.x, ARENA_4_CTF_BASES.blue.y, ARENA_4_CTF_BASES.red.x, ARENA_4_CTF_BASES.red.y, pathBuf, pathBuf.length, navOpts);
  const lenR2B = findNavPath(graph, ARENA_4_CTF_BASES.red.x, ARENA_4_CTF_BASES.red.y, ARENA_4_CTF_BASES.blue.x, ARENA_4_CTF_BASES.blue.y, pathBuf, pathBuf.length, navOpts);
  assert.ok(lenB2R >= 2, `Missing Blue -> Red NavGraph path (len=${lenB2R})`);
  assert.ok(lenR2B >= 2, `Missing Red -> Blue NavGraph path (len=${lenR2B})`);

  for (let i = 0; i < ARENA_4_CONFIG.spawns.length; i++) {
    const sp = ARENA_4_CONFIG.spawns[i];
    const feetY = sp.y + 72;
    const toRed = findNavPath(graph, sp.x, feetY, ARENA_4_CTF_BASES.red.x, ARENA_4_CTF_BASES.red.y, pathBuf, pathBuf.length, navOpts);
    const toBlue = findNavPath(graph, sp.x, feetY, ARENA_4_CTF_BASES.blue.x, ARENA_4_CTF_BASES.blue.y, pathBuf, pathBuf.length, navOpts);
    assert.ok(toRed >= 1, `Spawn #${i} cannot reach Red Flag`);
    assert.ok(toBlue >= 1, `Spawn #${i} cannot reach Blue Flag`);
  }
});

// 4. Bezwladnosc i masa obrotu: Bastion < Kopalnia < Odlamek (<=0.60 rad/s), plynny wybieg po puszczeniu sterowania
test('4. Heavy rotational inertia & mass hierarchy (Bastion < Kopalnia < Odlamek <= 0.60 rad/s, smooth coast-down)', () => {
  resetArena4();

  const shardDef = ARENA_4_PLANETOID_DEFS[0];
  const mineDef = ARENA_4_PLANETOID_DEFS[1];
  const bastionDef = ARENA_4_PLANETOID_DEFS[2];

  assert.ok(bastionDef.maxAngularSpeed < mineDef.maxAngularSpeed, 'BASTION must spin slower than KOPALNIA');
  assert.ok(mineDef.maxAngularSpeed < shardDef.maxAngularSpeed, 'KOPALNIA must spin slower than ODLAMEK');
  assert.ok(shardDef.maxAngularSpeed <= 0.60, `ODLAMEK maxAngularSpeed (${shardDef.maxAngularSpeed}) must be <= 0.60 rad/s`);
  assert.ok(mineDef.maxAngularSpeed <= 0.45, `KOPALNIA maxAngularSpeed (${mineDef.maxAngularSpeed}) must be <= 0.45 rad/s`);
  assert.ok(bastionDef.maxAngularSpeed <= 0.34, `BASTION maxAngularSpeed (${bastionDef.maxAngularSpeed}) must be <= 0.34 rad/s`);

  function measureSpinAndCoast(planetoidId) {
    resetArena4();
    const ps = getPlanetoidStateById(planetoidId);
    const op = { name: 'OP', team: 'CYAN', isDead: false, hp: 100, w: 24, h: 70, x: ps.terminalX - 12, y: ps.terminalY - 70 };
    assert.equal(activateOrbitalTurretAtTerminal(op, { planetoidId }), true);

    // Po 10 klatkach (0.167s) predkosc powinna byc wyraznie mniejsza niz max (rozpedzanie z bezwladnoscia)
    for (let f = 0; f < 10; f++) {
      feedOrbitalInput(1.0, 'NONE', 0, 0, false);
      updateArena4(1 / 60, [op]);
    }
    const earlyVel = ps.angularVelocity;
    assert.ok(earlyVel > 0.02 && earlyVel < ps.def.maxAngularSpeed * 0.65,
      `${planetoidId} should accelerate gradually (earlyVel=${earlyVel.toFixed(3)}, max=${ps.def.maxAngularSpeed})`);

    // Rozpedz do pelnej predkosci (90 klatek = 1.5s)
    for (let f = 0; f < 80; f++) {
      feedOrbitalInput(1.0, 'NONE', 0, 0, false);
      updateArena4(1 / 60, [op]);
    }
    const peakVel = ps.angularVelocity;
    assert.ok(Math.abs(peakVel - ps.def.maxAngularSpeed) < 0.015,
      `${planetoidId} should reach maxAngularSpeed (got ${peakVel.toFixed(3)}, expected ${ps.def.maxAngularSpeed})`);
    assert.equal(ps.omega, ps.angularVelocity, 'omega and angularVelocity must stay synchronized');

    // Pusc sterowanie: po 1 klatce i po 10 klatkach nadal hamuje plynnie (nie spada skokowo do 0!)
    feedOrbitalInput(0, 'NONE', 0, 0, false);
    updateArena4(1 / 60, [op]);
    const after1Frame = ps.angularVelocity;
    assert.ok(after1Frame > peakVel * 0.85, `${planetoidId} must NOT snap to 0 on release (after1=${after1Frame.toFixed(3)}, peak=${peakVel.toFixed(3)})`);

    for (let f = 0; f < 9; f++) {
      feedOrbitalInput(0, 'NONE', 0, 0, false);
      updateArena4(1 / 60, [op]);
    }
    const after10Frames = ps.angularVelocity;
    assert.ok(after10Frames > 0.03 && after10Frames < after1Frame,
      `${planetoidId} must coast down smoothly (after10=${after10Frames.toFixed(3)}, after1=${after1Frame.toFixed(3)})`);

    // Po 65 klatkach (~1.08s) od puszczenia powinna wyhamowac do pelnego zera
    for (let f = 0; f < 55; f++) {
      feedOrbitalInput(0, 'NONE', 0, 0, false);
      updateArena4(1 / 60, [op]);
    }
    assert.equal(ps.angularVelocity, 0, `${planetoidId} must finish braking to 0 after ~0.5-0.8s`);
    deactivateOrbitalTurret('inertia_done');
    return peakVel;
  }

  const peakShard = measureSpinAndCoast('ODLAMEK');
  const peakMine = measureSpinAndCoast('KOPALNIA');
  const peakBastion = measureSpinAndCoast('BASTION');
  assert.ok(peakBastion < peakMine && peakMine < peakShard,
    `Expected peakBastion (${peakBastion}) < peakMine (${peakMine}) < peakShard (${peakShard})`);
});

// 5. Fizyka obrotu in-place (0 alokacji, 0 NaN), zsuwanie gracza/beczki, impuls ratunkowy bota, przypiecie operatora
test('5. Planetoid rotation updates polygons in-place (0 alloc, 0 NaN), slides unpinned player/barrel, rescues bot, pins operator', () => {
  switchArena('ARENA_4', player);
  resetArena4();
  initKillstreaks();

  for (let k = 0; k < 5; k++) registerKillstreakKill();
  assert.equal(killstreakState.orbitalTurretReady, 1, '5 kills on ARENA_4 must grant 1 ORBITAL_TURRET charge');

  const mine = getPlanetoidStateById('KOPALNIA');
  const topRoof = mine.platforms.find((p) => p.id === 'a4_p2_north_crest');
  const pt0Ref = topRoof.polygon[0];
  const boundsRef = topRoof._polyBounds;
  const origX0 = pt0Ref.x;
  const origY0 = pt0Ref.y;

  player.isDead = false;
  player.hp = 100;
  player.w = 24;
  player.h = 70;
  player.x = mine.terminalX - 12;
  player.y = mine.terminalY - 70;

  // Nieprzypiety gracz, bot i beczka na grzbiecie KOPALNI
  const bystander = {
    x: 2400, y: 2215 - 70, w: 24, h: 70, vx: 0, vy: 0, airVx: 0,
    hp: 100, isDead: false, isBot: false, onGround: true, currentPlatform: topRoof
  };
  const rescuedBot = {
    x: 2300, y: 2223 - 72, w: 26, h: 72, vx: 0, vy: 0, airVx: 0,
    hp: 100, isDead: false, isBot: true, jetFuel: 20, onGround: true, currentPlatform: topRoof
  };
  const testBarrel = {
    id: 'test_barrel', x: 2560 - 13, y: 2237 - 38, w: 26, h: 38, vx: 0, vy: 0, rotVel: 0,
    onGround: true, isDead: false, _restValid: true, _restPlat: topRoof
  };
  hazardsState.barrels.length = 0;
  hazardsState.barrels.push(testBarrel);

  grantTurretCoreModule(player);
  const okAct = activateOrbitalTurret(player);
  assert.equal(okAct, true, 'Activating ORBITAL_TURRET near terminal must succeed');
  assert.equal(killstreakState.orbitalTurretReady, 0, 'Charge must be consumed on activation');
  assert.equal(isOrbitalControlActive(player), true);
  assert.equal(getCameraOverride().active, true, 'Camera zoom override must activate during orbital control');
  assert.ok(getCameraOverride().zoomMult <= 0.62, `Camera override zoomMult should zoom out for bigger planetoids (got ${getCameraOverride().zoomMult})`);

  // Symulujemy ciezki obrot w prawo lewym drazkiem przez 1.4 s (84 klatki)
  const combatants = [player, bystander, rescuedBot];
  for (let f = 0; f < 84; f++) {
    processOrbitalControlFrame({
      player,
      keys: { left: false, right: true },
      mouseState: { screenX: 900, screenY: 320, lmbDown: false },
      leftStick: { active: true, axisX: 1.0, axisY: 0 },
      rightStick: { active: false, axisX: 0, axisY: 0, power: 0, isShooting: false },
      gamepadState: { connected: false },
      camera: { x: 600, y: 800, zoom: 0.60 },
      isTouchDevice: true
    });
    updateArena4(1 / 60, combatants);
  }

  assert.equal(topRoof.polygon[0], pt0Ref, 'Polygon vertex object reference must be mutated in-place');
  assert.equal(topRoof._polyBounds, boundsRef, '_polyBounds object reference must be mutated in-place');
  assert.ok(Math.abs(mine.angle) > 0.22, `Planetoid must visibly rotate with heavy inertia (angle=${mine.angle.toFixed(3)})`);
  assert.ok(Number.isFinite(pt0Ref.x) && Number.isFinite(pt0Ref.y));
  assert.ok(Math.hypot(pt0Ref.x - origX0, pt0Ref.y - origY0) > 40, 'Rotated vertex must move significantly');

  assert.ok(Math.hypot((player.x + 12) - mine.terminalX, (player.y + 70) - mine.terminalY) < 2, 'Operator must stay pinned to core terminal');

  assert.ok(bystander.vx > 0.5, `Unpinned player must slide on tilted rock (vx=${bystander.vx})`);
  assert.equal(testBarrel._restValid, false, 'Barrel rest cache must be invalidated on rotation');
  assert.ok(testBarrel.vx > 0.5, `Barrel must slide on tilted rock (vx=${testBarrel.vx})`);

  assert.equal(rescuedBot.isJetpacking, true, 'Bot on tilted planetoid must fire jetpack rescue');
  assert.ok(rescuedBot.vy < -2, `Bot rescue jetpack must push upward (vy=${rescuedBot.vy})`);
});

// 6. Zablokowana lufa (turretRelAngle===0), strzaly z killedByKillstreak=true, smierc/odpiecie + ciezki auto-powrot do 0 deg
test('6. Locked turret barrels (relAngle===0), killedByKillstreak flag, operator death abort, and weighty auto-leveling to 0 deg', () => {
  resetArena4();

  for (const ps of planetoidStates) {
    ps.angle = 0.42;
    const center = ps.def.turret.baseAngle + ps.angle;
    const maxArc = ps.def.turret.maxArcRad;

    const overPos = clampAngleToPlanetoidTurretArc(ps, center + maxArc + 1.1);
    assert.equal(overPos.wasClamped, true, `${ps.id} must clamp +overflow angle`);
    assert.ok(Math.abs(overPos.relAngle - maxArc) < 1e-6);

    const overNeg = clampAngleToPlanetoidTurretArc(ps, center - maxArc - 1.1);
    assert.equal(overNeg.wasClamped, true, `${ps.id} must clamp -overflow angle`);
    assert.ok(Math.abs(overNeg.relAngle + maxArc) < 1e-6);

    const inside = clampAngleToPlanetoidTurretArc(ps, center + maxArc * 0.4);
    assert.equal(inside.wasClamped, false, `${ps.id} must keep in-arc aim unclamped`);
  }

  resetArena4();
  const bastion = getPlanetoidStateById('BASTION');
  const operator = {
    name: 'OP1', team: 'ORANGE', isDead: false, hp: 100, w: 24, h: 70,
    x: bastion.terminalX - 12, y: bastion.terminalY - 70
  };
  const enemy = {
    name: 'TARGET', team: 'CYAN', isDead: false, isBot: true, hp: 60, w: 24, h: 70,
    x: bastion.turretX - 480, y: bastion.turretY - 35, vx: 0, vy: 0
  };
  assert.equal(activateOrbitalTurretAtTerminal(operator, { planetoidId: 'BASTION' }), true);
  assert.equal(orbitalControlState.duration, 42.0);
  for (let f = 0; f < 320; f++) {
    feedOrbitalInput(0, 'WORLD', enemy.x + 12, enemy.y + 35, true);
    updateArena4(1 / 60, [operator, enemy]);
  }
  assert.equal(enemy.isDead, true, 'Railgun shot must eliminate low-HP enemy in line of fire');
  assert.equal(enemy.killedByKillstreak, true, 'Orbital turret kill MUST set killedByKillstreak = true');
  assert.ok(orbitalBeams.some((b) => b.active), 'Railgun shot must spawn visible beam');

  deactivateOrbitalTurret('test_switch');
  resetArena4();
  const shard = getPlanetoidStateById('ODLAMEK');
  const op2 = { name: 'OP2', team: 'CYAN', isDead: false, hp: 100, w: 24, h: 70, x: shard.terminalX - 12, y: shard.terminalY - 70 };
  const enemy2 = { name: 'T2', team: 'ORANGE', isDead: false, isBot: true, hp: 18, w: 24, h: 70, x: shard.turretX + 210, y: shard.turretY - 25, vx: 0, vy: 0 };
  assert.equal(activateOrbitalTurretAtTerminal(op2, { planetoidId: 'ODLAMEK' }), true);
  for (let f = 0; f < 45; f++) {
    feedOrbitalInput(-0.9, 'WORLD', enemy2.x + 12, enemy2.y + 35, true);
    updateArena4(1 / 60, [op2, enemy2]);
  }
  assert.ok(orbitalProjectiles.some((p) => p.active) || enemy2.isDead, 'Autocannon must spawn projectiles or hit target');
  if (enemy2.isDead) {
    assert.equal(enemy2.killedByKillstreak, true);
  }

  assert.ok(Math.abs(shard.angle) > 0.1, `Shard must be tilted before operator death (angle=${shard.angle})`);
  op2.isDead = true;
  updateArena4(1 / 60, [op2]);
  assert.equal(orbitalControlState.active, false, 'Operator death must immediately terminate orbital control');
  assert.equal(getCameraOverride().active, false, 'Camera override must clear on abort');

  // Symuluj 6.5 s ciezkiego auto-poziomowania (390 klatek)
  for (let f = 0; f < 390; f++) {
    updateArena4(1 / 60, []);
  }
  assert.ok(Math.abs(shard.angle) < 0.01, `Planetoid must smoothly auto-level back to 0 deg (got ${shard.angle})`);
  assert.equal(shard.angle, 0, 'Planetoid must snap cleanly to exact 0 for static NavGraph parity');
});

// 7. Audyt renderera 2.5D pasa i odlamkow: 0 NaN, 0 shadowBlur > 0, 0 gradientow w draw(), 0 ctx.filter
test('7. 2.5D vanishing-point belt & drifting asteroids Canvas2D renderer audit: 0 NaN, 0 shadowBlur > 0, 0 gradients in draw, 0 ctx.filter', () => {
  resetArena4(12345);
  const bgStats = getBeltBackgroundStats();
  assert.equal(bgStats.streamDx, 0.96);
  assert.equal(bgStats.streamDy, -0.28);
  assert.equal(bgStats.hardRibbonPolyCount, 0, 'Hard-edged polygonal ribbons/nebula rectangles must be completely removed');
  assert.equal(bgStats.tailBufferW, 512, 'Offscreen soft dust tail buffer width expected 512');
  assert.equal(bgStats.tailBufferH, 288, 'Offscreen soft dust tail buffer height expected 288');
  assert.ok(bgStats.depthRockCount >= 90 && bgStats.depthRockCount <= 120, `Expected 90..120 perspective rocks, got ${bgStats.depthRockCount}`);
  assert.ok(bgStats.maxStarParallax <= 0.02, `Star parallax must be <= 0.02, got ${bgStats.maxStarParallax}`);
  assert.equal(bgStats.dustPerspective3D, true, 'Space dust must use 3D river perspective projection');
  assert.equal(bgStats.flatHorizontalDust, false, 'Flat horizontal 2D dust streaks must be disabled');
  assert.equal(bgStats.dustStrokeCalls, 0, 'Dust layer must use 0 stroke() calls (filled micro-gravel only)');
  assert.equal(bgStats.dustForegroundCount, 0, 'No dust particles may draw in front of playable planetoids');
  assert.equal(bgStats.maxDustStreakPx, 0, 'Zero motion streaks allowed on river gravel/dust');
  assert.equal(bgStats.dustMinParallax, bgStats.vpParallax, `Space dust min parallax must match river vpParallax (${bgStats.vpParallax})`);
  assert.equal(bgStats.dustMaxParallax, bgStats.rockMaxParallax, `Space dust max parallax must match river rockMaxParallax (${bgStats.rockMaxParallax})`);
  assert.ok(bgStats.maxDustTSpeed <= bgStats.maxRockTSpeed * 1.25 && bgStats.minDustTSpeed >= bgStats.minRockTSpeed * 0.85,
    `Dust t-speed [${bgStats.minDustTSpeed.toFixed(4)}..${bgStats.maxDustTSpeed.toFixed(4)}] must match rock t-speed [${bgStats.minRockTSpeed.toFixed(4)}..${bgStats.maxRockTSpeed.toFixed(4)}]`);
  assert.ok(bgStats.minDustSpeed > 0 && bgStats.maxDustSpeed <= 220 && bgStats.maxDustSpeed > bgStats.minDustSpeed * 3.0,
    `3D river gravel speed [${bgStats.minDustSpeed.toFixed(1)}..${bgStats.maxDustSpeed.toFixed(1)}] must attenuate strongly with perspective depth`);
  assert.ok(bgStats.planetoidWakeCount >= 120, `Expected strengthened planetoid wake pool (>=120), got ${bgStats.planetoidWakeCount}`);

  let drawCalls = 0;
  let gradientCalls = 0;
  let nanCount = 0;
  let maxShadowBlur = 0;
  let filterUsed = false;
  let setTransformCalls = 0;

  function checkArgs(args) {
    for (const a of args) {
      if (typeof a === 'number' && !Number.isFinite(a)) nanCount++;
    }
  }

  let _shadowBlur = 0;
  let _filter = 'none';
  const mockCtx = {
    canvas: { width: 1280, height: 720, clientWidth: 1280, clientHeight: 720 },
    fillStyle: '#000',
    strokeStyle: '#000',
    lineWidth: 1,
    font: '10px monospace',
    textAlign: 'left',
    textBaseline: 'top',
    globalAlpha: 1,
    globalCompositeOperation: 'source-over',
    get shadowBlur() { return _shadowBlur; },
    set shadowBlur(v) { _shadowBlur = v; if (v > maxShadowBlur) maxShadowBlur = v; },
    get filter() { return _filter; },
    set filter(v) { _filter = v; if (v && v !== 'none') filterUsed = true; },
    save() {},
    restore() {},
    translate(...a) { checkArgs(a); },
    rotate(...a) { checkArgs(a); },
    scale(...a) { checkArgs(a); },
    setTransform(...a) { checkArgs(a); setTransformCalls++; },
    setLineDash() {},
    beginPath() {},
    closePath() {},
    moveTo(...a) { checkArgs(a); },
    lineTo(...a) { checkArgs(a); },
    arc(...a) { checkArgs(a); },
    fill() { drawCalls++; },
    stroke() { drawCalls++; },
    fillRect(...a) { checkArgs(a); drawCalls++; },
    strokeRect(...a) { checkArgs(a); drawCalls++; },
    drawImage(_img, ...a) { checkArgs(a); drawCalls++; },
    fillText(_t, ...a) { checkArgs(a); drawCalls++; },
    createLinearGradient() { gradientCalls++; return { addColorStop() {} }; },
    createRadialGradient() { gradientCalls++; return { addColorStop() {} }; }
  };

  const bastion = getPlanetoidStateById('BASTION');
  const op = { name: 'OP', isDead: false, hp: 100, w: 24, h: 70, x: bastion.terminalX - 12, y: bastion.terminalY - 70 };
  activateOrbitalTurretAtTerminal(op, { planetoidId: 'BASTION' });

  const cams = [
    { x: 0, y: 0, zoom: 0.50 },
    { x: 1800, y: 780, zoom: 0.58 },
    { x: 3600, y: 920, zoom: 0.52 }
  ];
  for (let frame = 0; frame < 12; frame++) {
    feedOrbitalInput(frame < 6 ? 0.9 : 0, 'WORLD', 2400, 1400, frame < 4);
    updateArena4(1 / 60, [op]);
    const cam = cams[frame % cams.length];
    drawArena4Background(mockCtx, cam);
    drawArena4Foreground(mockCtx, cam);
  }
  deactivateOrbitalTurret('audit_done');

  assert.equal(nanCount, 0, `Detected ${nanCount} NaN arguments in Canvas2D calls`);
  assert.equal(maxShadowBlur, 0, `shadowBlur must stay 0, got ${maxShadowBlur}`);
  assert.equal(gradientCalls, 0, `Gradients forbidden in Arena 4 draw() loop, got ${gradientCalls}`);
  assert.equal(filterUsed, false, 'ctx.filter forbidden in Arena 4 renderer');
  assert.equal(setTransformCalls, 12, 'Foreground space dust must reset transform to pure screen space once per frame');
  assert.ok(drawCalls > 2200, `Expected rich 2.5D belt + drifting rocks + cutaway draw calls, got ${drawCalls}`);
});

// 8. Odlamki: kierunek wyprzedzania (+0.96, -0.28), sztywna pula <= 6, spawn lewy/dolny-lewy, despawn prawy/gorny-prawy i TTL bez alokacji
test('8. Drifting asteroids: overtaking direction (+0.96,-0.28), rigid pool <= 6, front spawn, rear despawn, TTL safety, 0 alloc', () => {
  switchArena('ARENA_4', player);
  resetArena4(77777);

  assert.equal(MAX_DRIFTING_ASTEROIDS, 6, 'Pool cap must be strictly 6');
  assert.equal(DRIFTING_ASTEROID_TTL, 65.0, 'Safety TTL must be 65s');
  assert.equal(getActiveDriftingAsteroidCount(), 4, 'Round must start with 4 active drifting asteroids in corridors');

  const initialPlatLen = ARENA_PLATFORMS.length;
  const rock0 = driftingAsteroids[0];
  const poly0Pt0Ref = rock0.platform.polygon[0];
  const poly0BoundsRef = rock0.platform._polyBounds;

  // Sprawdz kierunek wyprzedzania (+0.96, -0.28) oraz spokojna predkosc odlamkow vs bliski zwir w rzece 3D
  const maxDustSpd = getSpaceDustMaxSpeed();
  for (let i = 0; i < 4; i++) {
    const r = driftingAsteroids[i];
    assert.equal(r.active, true);
    assert.ok(r.baseSpeed >= 35 && r.baseSpeed <= 70, `Rock #${i} baseSpeed ${r.baseSpeed} must be in [35..70]`);
    assert.ok(r.baseSpeed < maxDustSpd * 0.75, `Rock #${i} (${r.baseSpeed}) must drift noticeably slower than near-river gravel (${maxDustSpd.toFixed(1)})`);
    assert.ok(r.vx > 0 && r.vy < 0, `Rock #${i} must drift toward top-right (+x, -y)`);
    const dot = (r.vx * ARENA_4_TAIL_DIR_X + r.vy * ARENA_4_TAIL_DIR_Y) / Math.hypot(r.vx, r.vy);
    assert.ok(dot > 0.99, `Rock #${i} velocity must align with (+0.96, -0.28), dot=${dot}`);
  }

  // Nieaktywne sloty sa zaparkowane poza swiatem z wylaczona kolizja
  assert.equal(driftingAsteroids[4].active, false);
  assert.equal(driftingAsteroids[4].platform.solid, false);
  assert.equal(driftingAsteroids[4].platform.x, -99999);

  // Zasymuluj 14 s gry (840 klatek po 1/60s): powinny doskoczyc brakujace 2 bryly ze strefy lewej / dolnej-lewej
  let sawEdgeSpawn = false;
  const prevActive = driftingAsteroids.map((r) => r.active);
  for (let f = 0; f < 840; f++) {
    updateArena4(1 / 60, []);
    const activeCnt = getActiveDriftingAsteroidCount();
    assert.ok(activeCnt <= MAX_DRIFTING_ASTEROIDS, `Active count ${activeCnt} exceeded cap ${MAX_DRIFTING_ASTEROIDS}`);
    for (let i = 0; i < MAX_DRIFTING_ASTEROIDS; i++) {
      if (!prevActive[i] && driftingAsteroids[i].active) {
        const sp = driftingAsteroids[i];
        const fromLeft = (sp.x >= -270 && sp.x <= -130);
        const fromBottomLeft = (sp.x >= -10 && sp.x <= Math.round(ARENA_4_WORLD_W * 0.64) + 50 && sp.y >= ARENA_4_WORLD_H + 130 && sp.y <= ARENA_4_WORLD_H + 270);
        assert.ok(fromLeft || fromBottomLeft, `New asteroid #${i} spawned outside front-of-flight zones at (${sp.x.toFixed(1)}, ${sp.y.toFixed(1)})`);
        sawEdgeSpawn = true;
      }
      prevActive[i] = driftingAsteroids[i].active;
    }
  }
  assert.equal(sawEdgeSpawn, true, 'At least one asteroid must spawn from left/bottom-left edge within 14s');
  assert.equal(ARENA_PLATFORMS.length, initialPlatLen, 'ARENA_PLATFORMS.length must NEVER mutate at runtime');
  assert.equal(rock0.platform.polygon[0], poly0Pt0Ref, 'Asteroid polygon vertex must be mutated in-place (0 alloc)');
  assert.equal(rock0.platform._polyBounds, poly0BoundsRef, 'Asteroid _polyBounds must be mutated in-place (0 alloc)');

  // Test despawnu po wylocie za prawa / gorna-prawa krawedz
  const testOut = driftingAsteroids[0];
  testOut.active = true;
  testOut.x = ARENA_4_WORLD_W + 275;
  testOut.y = 800;
  testOut.vx = 55;
  testOut.vy = -16;
  const beforeBoundsDespawn = driftingAsteroidStats.totalDespawnedBounds;
  for (let f = 0; f < 15; f++) updateArena4(1 / 60, []);
  assert.equal(testOut.active, false, 'Asteroid flying past right edge + 280 must despawn back to pool');
  assert.equal(testOut.platform.solid, false, 'Despawned asteroid must disable solid collision');
  assert.ok(driftingAsteroidStats.totalDespawnedBounds > beforeBoundsDespawn);

  // Test bezpiecznika TTL = 65s (zwrot do puli nawet w srodku mapy)
  const testTtl = driftingAsteroids[1];
  testTtl.active = true;
  testTtl.x = 3200;
  testTtl.y = 1400;
  testTtl.age = DRIFTING_ASTEROID_TTL - 0.05;
  const beforeTtlDespawn = driftingAsteroidStats.totalDespawnedTTL;
  for (let f = 0; f < 10; f++) updateArena4(1 / 60, []);
  assert.equal(testTtl.active, false, 'Asteroid exceeding TTL=65s must crumble and return to pool');
  assert.ok(driftingAsteroidStats.totalDespawnedTTL > beforeTtlDespawn);
});

// 9. Fizyka odlamkow: pelne bryly (!oneWay, CW), odbicie od planetoidy bez wnikania w jaskinie, impulsy strzalow i wybuchow
test('9. Drifting asteroids physics: solid CW polygons, planetoid outer-envelope bounce, bullet & explosion impulses (1/r^2 scaling, clamped, 0 NaN)', () => {
  resetArena4(99991);
  const arena4 = arena4Mod.default;

  // A. Pelne wielokaty kolizyjne (NIE oneWay, isClosedPolygon, CW winding, isDynamicDebris)
  for (const plat of DRIFTING_ASTEROID_PLATFORMS) {
    assert.equal(plat.isClosedPolygon, true);
    assert.equal(plat.oneWay, false);
    assert.equal(plat.isDynamicDebris, true);
    assert.equal(plat.excludeFromNavGraph, true);
  }
  for (let i = 0; i < 4; i++) {
    const r = driftingAsteroids[i];
    const area2 = getPolygonSignedArea2(r.platform.polygon);
    assert.ok(area2 < 0, `Active asteroid #${i} must have CW winding (area2 < 0), got ${area2}`);
  }

  // B. Odbicie od zewnetrznej obwiedni glownej planetoidy (P-03 BASTION) bez wnikania w jej promien/jaskinie
  const bastion = getPlanetoidStateById('BASTION');
  const bouncer = driftingAsteroids[0];
  bouncer.active = true;
  bouncer.age = 0;
  bouncer.x = bastion.cx - (bastion.radius + bouncer.radius + 18);
  bouncer.y = bastion.cy;
  bouncer.vx = 140; // leci prosto na Bastion
  bouncer.vy = 0;
  const bouncesBefore = driftingAsteroidStats.totalPlanetoidBounces;
  for (let f = 0; f < 25; f++) {
    updateArena4(1 / 60, []);
    const distFromBastion = Math.hypot(bouncer.x - bastion.cx, bouncer.y - bastion.cy);
    assert.ok(distFromBastion >= bastion.radius + bouncer.radius - 1,
      `Drifting asteroid penetrated BASTION envelope (dist=${distFromBastion.toFixed(1)} < ${bastion.radius + bouncer.radius})`);
  }
  assert.ok(driftingAsteroidStats.totalPlanetoidBounces > bouncesBefore, 'Asteroid must register bounce off main planetoid');
  assert.ok(bouncer.vx < 0, `Bounced asteroid must rebound away from BASTION (vx=${bouncer.vx.toFixed(1)})`);

  // C. Impuls trafienia pociskiem: mniejsza bryla (r=54) odpycha sie mocniej niz ciezsza (r=90), limit predkosci i 0 NaN
  resetDriftingAsteroids(424242);
  const lightRock = driftingAsteroids[0]; // r = 54
  const heavyRock = driftingAsteroids[5]; // r = 90
  lightRock.active = true; lightRock.x = 1200; lightRock.y = 800; lightRock.vx = 0; lightRock.vy = 0; lightRock.angularVel = 0; lightRock.age = 0;
  heavyRock.active = true; heavyRock.x = 1200; heavyRock.y = 1400; heavyRock.vx = 0; heavyRock.vy = 0; heavyRock.angularVel = 0; heavyRock.age = 0;
  updateArena4(1 / 60, []); // zsynchronizuj wielokaty

  const lightBeforeVx = lightRock.vx;
  const heavyBeforeVx = heavyRock.vx;
  const lightHit = arena4.onBulletHit({
    prevX: lightRock.x - 120, prevY: lightRock.y - 18,
    x: lightRock.x + 20, y: lightRock.y - 18,
    vx: 30, vy: 0, weaponId: 'SNIPER', damage: 85
  });
  const heavyHit = arena4.onBulletHit({
    prevX: heavyRock.x - 120, prevY: heavyRock.y - 18,
    x: heavyRock.x + 20, y: heavyRock.y - 18,
    vx: 30, vy: 0, weaponId: 'SNIPER', damage: 85
  });
  assert.equal(lightHit, true, 'arena4.onBulletHit must intercept hit on light drifting asteroid');
  assert.equal(heavyHit, true, 'arena4.onBulletHit must intercept hit on heavy drifting asteroid');
  const lightDeltaVx = lightRock.vx - lightBeforeVx;
  const heavyDeltaVx = heavyRock.vx - heavyBeforeVx;
  assert.ok(lightDeltaVx > heavyDeltaVx * 2.0, `Lighter asteroid (dvx=${lightDeltaVx.toFixed(1)}) must recoil significantly more than heavier (dvx=${heavyDeltaVx.toFixed(1)})`);
  assert.ok(Math.abs(lightRock.angularVel) > 0.01, 'Off-center bullet hit must impart angular velocity');

  // D. Impuls fali wybuchu (arena4.onExplosion) + twardy sufit predkosci i 0 NaN
  const expTarget = driftingAsteroids[2];
  expTarget.active = true; expTarget.x = 3200; expTarget.y = 1100; expTarget.vx = 0; expTarget.vy = 0; expTarget.angularVel = 0;
  const expOk = arena4.onExplosion(expTarget.x - 95, expTarget.y + 10, 145, { sourceWeapon: 'RPG7' });
  assert.equal(expOk, true, 'arena4.onExplosion must push nearby drifting asteroid');
  assert.ok(expTarget.vx > 60, `Explosion must push asteroid away (vx=${expTarget.vx.toFixed(1)})`);

  // Wielokrotne trafienia Railgunem nie moga przekroczyc maxSpeed ani wywolac NaN
  for (let s = 0; s < 10; s++) {
    applyBulletImpulseToDriftingAsteroid(lightRock, lightRock.x, lightRock.y - 30, 1, 0, 'ORBITAL_RAILGUN', 95);
  }
  const finalSpd = Math.hypot(lightRock.vx, lightRock.vy);
  assert.ok(Number.isFinite(finalSpd) && finalSpd <= DRIFTING_ASTEROID_MAX_SPEED + 0.01,
    `Asteroid speed ${finalSpd.toFixed(1)} must be finite and <= ${DRIFTING_ASTEROID_MAX_SPEED}`);
  assert.ok(Number.isFinite(lightRock.angularVel) && Math.abs(lightRock.angularVel) <= DRIFTING_ASTEROID_MAX_ANGULAR_SPEED + 0.01,
    `Asteroid angularVel ${lightRock.angularVel.toFixed(2)} must be finite and <= ${DRIFTING_ASTEROID_MAX_ANGULAR_SPEED}`);
});

// 10. Regresja kamery 7600x4400 (P-01, P-02, P-03) oraz pelne pokrycie tla bez czarnej linii odciecia
test('10. Camera tracks player across full 7600x4400 map (P-01, P-02, P-03) without stale clamp or black horizontal cutoff', () => {
  switchArena('ARENA_4', player);
  resetArena4();
  clearCameraOverride();
  globalThis.GAME_STATE = { current: 'PLAYING', previous: 'MENU' };
  globalThis.gameState = 'PLAYING';
  globalThis.isMenuShowcase = false;
  globalThis._cameraFocusTarget = null;

  // A. Profil i granice wizualne ARENA_4 musza odzwierciedlac 7600x4400 (0 hardkodowanych 3800/1700)
  for (const alias of ['ARENA_4', 'arena-4', 'ARENA_4_ORBITAL_BELT', 'PAS_ORBITALNY']) {
    const prof = getArenaCameraProfile(alias);
    assert.equal(prof.width, ARENA_4_WORLD_W, `${alias} profile width must be ${ARENA_4_WORLD_W}`);
    assert.equal(prof.height, ARENA_4_WORLD_H, `${alias} profile height must be ${ARENA_4_WORLD_H}`);
    assert.equal(prof.maxX, ARENA_4_WORLD_W);
    assert.equal(prof.maxY, ARENA_4_WORLD_H);
    const vb = getArenaVisualBounds(alias);
    assert.equal(vb.right, ARENA_4_WORLD_W);
    assert.equal(vb.bottom, ARENA_4_WORLD_H);
  }

  // B. Realna aktualizacja kamery na desktopie (1280x720) oraz telefonie (844x390 touch)
  const testViewports = [
    { label: 'desktop-1280x720', w: 1280, h: 720, touch: false },
    { label: 'mobile-844x390', w: 844, h: 390, touch: true }
  ];
  const waypoints = [
    { id: 'P-01 ODLAMEK', x: 1400, y: 960 },
    { id: 'P-02 KOPALNIA', x: 2280, y: 2860 },
    { id: 'P-03 BASTION', x: 4820, y: 2080 }
  ];

  for (const vp of testViewports) {
    globalThis.innerWidth = vp.w;
    globalThis.innerHeight = vp.h;
    globalThis.isTouchDevice = vp.touch;
    globalThis.location.search = vp.touch ? '?mobile=1' : '';
    setCameraCanvas({ clientWidth: vp.w, clientHeight: vp.h, width: vp.w, height: vp.h });
    updateCanvasDimensionsCache();
    setCameraArenaId('ARENA_4');
    camera._initialized = false;

    const settled = {};
    for (const wp of waypoints) {
      player.isDead = false;
      player.w = 24;
      player.h = 70;
      player.x = wp.x - 12;
      player.y = wp.y - 35;
      player.vx = 0;
      player.vy = 0;
      for (let f = 0; f < 100; f++) {
        updateCamera(player, null, { disableAimLead: true });
      }
      clampCamera(camera);
      assert.ok(wp.x >= camera.x && wp.x <= camera.x + camera.viewWidth,
        `[${vp.label}] ${wp.id} x=${wp.x} outside camera X [${camera.x.toFixed(1)}, ${(camera.x + camera.viewWidth).toFixed(1)}]`);
      assert.ok(wp.y >= camera.y && wp.y <= camera.y + camera.viewHeight,
        `[${vp.label}] ${wp.id} y=${wp.y} outside camera Y [${camera.y.toFixed(1)}, ${(camera.y + camera.viewHeight).toFixed(1)}]`);
      settled[wp.id] = { x: camera.x, y: camera.y, vw: camera.viewWidth, vh: camera.viewHeight };
    }

    // Kamera MUSI realnie przesunac sie w dol na P-02 (nie ucieta na 2250/3600) i w prawo na P-03 (nie ucieta na 3800/6600)
    assert.ok(settled['P-02 KOPALNIA'].y > settled['P-01 ODLAMEK'].y + 800,
      `[${vp.label}] Camera failed to pan down to P-02 (P-01 y=${settled['P-01 ODLAMEK'].y.toFixed(1)}, P-02 y=${settled['P-02 KOPALNIA'].y.toFixed(1)})`);
    assert.ok(settled['P-02 KOPALNIA'].y + settled['P-02 KOPALNIA'].vh > 3000,
      `[${vp.label}] Camera bottom clamped below P-02 (${(settled['P-02 KOPALNIA'].y + settled['P-02 KOPALNIA'].vh).toFixed(1)})`);
    assert.ok(settled['P-03 BASTION'].x > settled['P-01 ODLAMEK'].x + 1500,
      `[${vp.label}] Camera failed to pan right to P-03 (P-01 x=${settled['P-01 ODLAMEK'].x.toFixed(1)}, P-03 x=${settled['P-03 BASTION'].x.toFixed(1)})`);
    assert.ok(settled['P-03 BASTION'].x + settled['P-03 BASTION'].vw > 5000,
      `[${vp.label}] Camera right clamped below P-03 (${(settled['P-03 BASTION'].x + settled['P-03 BASTION'].vw).toFixed(1)})`);
  }

  // C. Zawieszone cameraOverride MUSI sie wyczyscic przy zgonie gracza i nie blokowac sledzenia
  setCameraOverride(true, 2420, 1105, 0.50, true);
  player.isDead = true;
  updateCamera(player, null, { disableAimLead: true });
  assert.equal(getCameraOverride().active, false, 'Dead player must clear stale cameraOverride');
  player.isDead = false;

  // D. Brak czarnego poziomego odciecia tla przy y=2260, y=3200 i szerokim zoomie (0.28)
  const bgCheckCams = [
    { label: 'P-02-y2260', x: 1300, y: 1850, zoom: 0.46, viewWidth: 844 / 0.46, viewHeight: 390 / 0.46 },
    { label: 'bottom-y3200-overscroll', x: 1500, y: 2950, zoom: 0.46, viewWidth: 844 / 0.46, viewHeight: 390 / 0.46 },
    { label: 'orbital-zoom-out', x: 1200, y: 1600, zoom: 0.28, viewWidth: 844 / 0.28, viewHeight: 390 / 0.28 }
  ];

  for (const c of bgCheckCams) {
    const bgRects = [];
    const maskRects = [];
    const maskStrokes = [];
    const spyCtx = {
      canvas: { width: 844, height: 390, clientWidth: 844, clientHeight: 390 },
      fillStyle: '#000',
      strokeStyle: '#000',
      lineWidth: 1,
      font: '10px monospace',
      textAlign: 'left',
      textBaseline: 'top',
      globalAlpha: 1,
      globalCompositeOperation: 'source-over',
      shadowBlur: 0,
      _phase: 'bg',
      save() {}, restore() {}, translate() {}, rotate() {}, scale() {},
      setLineDash() {}, beginPath() {}, closePath() {}, moveTo() {}, lineTo() {}, arc() {},
      fill() {},
      stroke() { if (this._phase === 'mask') maskStrokes.push(this.strokeStyle); },
      fillRect(x, y, w, h) {
        if (this._phase === 'bg') bgRects.push({ x, y, w, h, fillStyle: this.fillStyle });
        else maskRects.push({ x, y, w, h, fillStyle: this.fillStyle });
      },
      strokeRect() {}, fillText() {}
    };

    drawArena4Background(spyCtx, c);
    assert.ok(bgRects.length > 0, `[${c.label}] Background must draw cosmos fillRect`);
    const firstFill = bgRects[0];
    assert.equal(firstFill.fillStyle, '#050912', `[${c.label}] First background fill must be deep space #050912`);
    assert.ok(firstFill.x <= 0 && firstFill.y <= 0 && firstFill.w >= 844 && firstFill.h >= 390,
      `[${c.label}] Space background must cover full viewport [0,0,844,390], got [${firstFill.x},${firstFill.y},${firstFill.w},${firstFill.h}]`);

    spyCtx._phase = 'mask';
    drawArenaOverscrollMaskAndFrame(spyCtx, c, 'ARENA_4');
    assert.equal(maskRects.length, 0, `[${c.label}] ARENA_4 must NOT draw black overscroll mask over cosmos`);
    assert.equal(maskStrokes.length, 0, `[${c.label}] ARENA_4 must NOT draw horizontal overscroll cutoff line`);
  }

  // Przywroc domyslne wymiary srodowiska testowego
  globalThis.innerWidth = 1280;
  globalThis.innerHeight = 720;
  globalThis.isTouchDevice = false;
  globalThis.location.search = '';
});

// 11. Regresja niewidzialnej sciany nad P-03 BASTION: swobodny przelot 3600 -> 6400+, realny clamp dopiero przy 7600
test('11. Unblocked flight across P-03 BASTION (3600 -> 6400+), world clamp only at 7600, full 7600x4400 projectile/bot bounds', () => {
  switchArena('ARENA_4', player);
  resetArena4();
  clearCameraOverride();
  if (deathmatchState) {
    deathmatchState.countdownTimer = 0;
    deathmatchState.matchPhase = 'ACTIVE';
  }

  // A. Pelne granice horyzontalne botow i brak fantomowej plaskiej podlogi y=1000
  assert.equal(getArenaHorizontalWidth('ARENA_4'), ARENA_4_WORLD_W);
  assert.equal(getArenaHorizontalWidth('ARENA_4_ORBITAL_BELT'), ARENA_4_WORLD_W);
  assert.equal(isGroundAt(1400), false, 'ARENA_4 must not have flat ground at y=1000');
  assert.equal(isGroundAt(4820), false, 'ARENA_4 must not have flat ground over BASTION');

  // B. Realny przelot gracza (updatePlayer + checkPlayerPlatformLanding) nad grzbietem P-03 BASTION od x=3600 poza x=6400
  player.isDead = false;
  player.hp = 100;
  player.w = 24;
  player.h = 70;
  player.x = 3600;
  player.y = 420;
  player.vx = 0;
  player.vy = 0;
  player.airVx = 0;
  player.onGround = false;
  player.isJumping = true;
  player.jetFuel = 144;
  player.jetMax = 144;

  const flightKeys = { left: false, right: true, up: false, down: false, shift: false, space: false };
  const milestones = [4000, 4800, 5600, 6200, 6400];
  let maxReachedX = player.x;

  for (let f = 0; f < 750; f++) {
    // Podtrzymanie wysokosci lotu jetpackiem ponad grzbietem Bastionu, M-02 i odlamkami (y = 420)
    player.jetFuel = player.jetMax;
    player.isJetpacking = true;
    player.y = 420;
    player.vy = 0;
    player.onGround = false;
    player.isJumping = true;
    updatePlayer(flightKeys, null, ARENA_4_ABYSS_DEATH_Y, null, null, player, []);
    checkPlayerPlatformLanding(player, ARENA_4_ABYSS_DEATH_Y);
    if (player.x > maxReachedX) maxReachedX = player.x;
    if (maxReachedX >= 6500) break;
  }

  for (const mx of milestones) {
    assert.ok(maxReachedX >= mx, `Player was blocked by invisible wall before x=${mx} (maxReachedX=${maxReachedX.toFixed(1)})`);
  }

  // C. Realny clamp prawej krawedzi swiata w updatePlayer dziala dopiero przy 7600 (nie przy 4000/6600)
  player.x = ARENA_4_WORLD_W + 120;
  player.y = 500;
  player.vx = 8;
  player.vy = 0;
  updatePlayer(flightKeys, null, ARENA_4_ABYSS_DEATH_Y, null, null, player, []);
  assert.equal(player.x, ARENA_4_WORLD_W - player.w, `Right world clamp must trigger at ${ARENA_4_WORLD_W - player.w}, got ${player.x}`);

  // D. Pocisk rakietowy RPG-7 leci swobodnie ponad Bastionem przez 4800/5600/6400 az poza 6400
  player.x = 3960;
  player.y = 480;
  const rocket = new RpgRocket(player, 4000, 500, 0, { id: 'RPG7', bulletSpeed: 18, damage: 110 });
  let rocketMaxX = rocket.x;
  let rocketAlive = true;
  for (let f = 0; f < 180 && rocketAlive; f++) {
    rocketAlive = rocket.update(ARENA_4_ABYSS_DEATH_Y, ARENA_PLATFORMS, [], [], null);
    if (rocket.x > rocketMaxX) rocketMaxX = rocket.x;
    if (rocketMaxX >= 6500) break;
  }
  assert.ok(rocketMaxX >= 6400, `Rocket must fly freely across BASTION past x=6400 (stopped at ${rocketMaxX.toFixed(1)})`);
});

// 12. Stabilnosc gwiazd i tla 2.5D przy plynnej zmianie camera.zoom (0.45 -> 0.85) i screenShake
test('12. Starfield and 2.5D belt stay 100% immune to camera.zoom (0.45 -> 0.85) and screenShake with zero modulo jumps', () => {
  resetArena4(2026);
  const screenW = 844;
  const screenH = 390;
  const camX = 2400;
  const camY = 1200;

  // A. Zadne przeskoki gwiazd w wyniku zmiany zoomu 0.45 -> 0.85 przy stalym czasie
  const baseStarsX = new Float64Array(STAR_COUNT);
  const baseStarsY = new Float64Array(STAR_COUNT);
  const tmp = { x: 0, y: 0 };
  for (let i = 0; i < STAR_COUNT; i++) {
    computeStarScreenPosition(i, screenW, screenH, camX, camY, 2.5, tmp);
    baseStarsX[i] = tmp.x;
    baseStarsY[i] = tmp.y;
  }

  // Symulacja plynnego zoomu co klatke 0.45 -> 0.85 + duzy screenShake przez 40 klatek
  let prevStarsX = Float64Array.from(baseStarsX);
  let prevStarsY = Float64Array.from(baseStarsY);
  const prevRockX = new Float64Array(BELT_DEPTH_ROCK_COUNT);
  const prevRockY = new Float64Array(BELT_DEPTH_ROCK_COUNT);
  const prevRockT = new Float64Array(BELT_DEPTH_ROCK_COUNT);
  const rockOut = { x: 0, y: 0, spineX: 0, spineY: 0, perpDist: 0, t: 0, u: 0, radius: 0, screenSpeed: 0, parallax: 0 };

  for (let i = 0; i < BELT_DEPTH_ROCK_COUNT; i++) {
    computeBeltRockScreenState(i, screenW, screenH, camX, camY, rockOut);
    prevRockX[i] = rockOut.x;
    prevRockY[i] = rockOut.y;
    prevRockT[i] = rockOut.t;
  }

  const noopCtx = {
    canvas: { width: screenW, height: screenH, clientWidth: screenW, clientHeight: screenH },
    fillStyle: '#000', strokeStyle: '#000', lineWidth: 1, font: '10px monospace',
    textAlign: 'left', textBaseline: 'top', globalAlpha: 1, shadowBlur: 0,
    save() {}, restore() {}, translate() {}, rotate() {}, scale() {}, setTransform() {},
    setLineDash() {}, beginPath() {}, closePath() {}, moveTo() {}, lineTo() {}, arc() {},
    fill() {}, stroke() {}, fillRect() {}, strokeRect() {}, drawImage() {}, fillText() {}
  };

  let time = 2.5;
  for (let f = 1; f <= 40; f++) {
    const zoom = 0.45 + (0.40 * f) / 40;
    const shakeX = Math.sin(f * 3.1) * 18;
    const shakeY = Math.cos(f * 2.7) * 14;
    time += 1 / 60;
    stepBeltBackground(time);
    drawArena4Background(noopCtx, {
      x: camX, y: camY, zoom,
      viewWidth: screenW / zoom, viewHeight: screenH / zoom,
      shakeX, shakeY
    });

    // Sprawdz kazda gwiazde: zero skokow modulo przy zoomie 0.45 -> 0.85
    for (let i = 0; i < STAR_COUNT; i++) {
      computeStarScreenPosition(i, screenW, screenH, camX, camY, time, tmp);
      const dx = tmp.x - prevStarsX[i];
      const dy = tmp.y - prevStarsY[i];
      // Jesli gwiazda zawinela sie poza krawedzia domeny, dx ~ -screenW lub dy ~ +screenH
      const wrappedX = Math.abs(dx) > screenW * 0.85;
      const wrappedY = Math.abs(dy) > screenH * 0.85;
      if (!wrappedX) {
        assert.ok(dx >= 0 && dx < 1.5, `Star #${i} jumped in X on zoom=${zoom.toFixed(2)} (dx=${dx.toFixed(3)})`);
      }
      if (!wrappedY) {
        assert.ok(dy <= 0 && dy > -1.5, `Star #${i} jumped in Y on zoom=${zoom.toFixed(2)} (dy=${dy.toFixed(3)})`);
      }
      prevStarsX[i] = tmp.x;
      prevStarsY[i] = tmp.y;
    }

    // Sprawdz kazda skale 2.5D: plynny ruch bez teleportacji przy zmianie zoomu
    for (let i = 0; i < BELT_DEPTH_ROCK_COUNT; i++) {
      computeBeltRockScreenState(i, screenW, screenH, camX, camY, rockOut);
      if (rockOut.t >= prevRockT[i]) {
        const stepDist = Math.hypot(rockOut.x - prevRockX[i], rockOut.y - prevRockY[i]);
        assert.ok(stepDist < 12, `Belt rock #${i} teleported on zoom=${zoom.toFixed(2)} (stepDist=${stepDist.toFixed(2)} px)`);
      }
      prevRockX[i] = rockOut.x;
      prevRockY[i] = rockOut.y;
      prevRockT[i] = rockOut.t;
    }
  }
});

// 13. Pyl kosmiczny zintegrowany z perspektywa 3D rzeki skal (malejaca skala, predkosc i paralaks w glebi)
test('13. Space dust flows along the 3D asteroid river perspective (shrinking scale & speed in depth, shared river parallax)', () => {
  resetArena4(3030);
  const bgStats = getBeltBackgroundStats();
  assert.equal(SPACE_DUST_PARALLAX, bgStats.vpParallax);
  assert.equal(bgStats.dustPerspective3D, true);
  assert.equal(bgStats.flatHorizontalDust, false);
  const minSpd = getSpaceDustMinSpeed();
  const maxSpd = getSpaceDustMaxSpeed();
  assert.ok(minSpd > 0 && maxSpd <= 220 && maxSpd > minSpd * 3.0,
    `3D river gravel speed range [${minSpd.toFixed(1)}, ${maxSpd.toFixed(1)}] must attenuate strongly into depth`);
  assert.ok(bgStats.maxDustTSpeed <= bgStats.maxRockTSpeed * 1.25 && bgStats.minDustTSpeed >= bgStats.minRockTSpeed * 0.85,
    'Dust t-speed must remain synchronized with rock river t-speed');

  const screenW = 1280;
  const screenH = 720;
  const dt = 1 / 60;
  const camX = 2800;
  const camY = 1600;
  const tmp = { x: 0, y: 0, t: 0, u: 0, scale: 0, dirX: 0, dirY: 0, screenSpeed: 0, parallax: 0 };

  let nearSumScale = 0, nearSumSpd = 0, nearSumPar = 0, nearN = 0;
  let farSumScale = 0, farSumSpd = 0, farSumPar = 0, farN = 0;
  const prevT = new Float64Array(SPACE_DUST_COUNT);
  const prevX = new Float64Array(SPACE_DUST_COUNT);
  const prevY = new Float64Array(SPACE_DUST_COUNT);

  for (let i = 0; i < SPACE_DUST_COUNT; i++) {
    computeSpaceDustScreenPos(i, screenW, screenH, tmp, camX, camY, 0.40);
    assert.ok(Number.isFinite(tmp.x) && Number.isFinite(tmp.y) && Number.isFinite(tmp.dirX) && Number.isFinite(tmp.dirY));
    prevT[i] = tmp.t;
    prevX[i] = tmp.x;
    prevY[i] = tmp.y;
    if (tmp.t < 0.25) {
      nearSumScale += tmp.scale; nearSumSpd += tmp.screenSpeed; nearSumPar += tmp.parallax; nearN++;
    } else if (tmp.t > 0.65) {
      farSumScale += tmp.scale; farSumSpd += tmp.screenSpeed; farSumPar += tmp.parallax; farN++;
    }
  }
  assert.ok(nearN >= 10 && farN >= 10, `Expected dust across near (${nearN}) and far (${farN}) river depths`);
  assert.ok((farSumScale / farN) < (nearSumScale / nearN) * 0.45, 'Far dust must be significantly smaller than near dust');
  assert.ok((farSumSpd / farN) < (nearSumSpd / nearN) * 0.35, 'Far dust must move significantly slower on screen than near dust');
  assert.ok((farSumPar / farN) < (nearSumPar / nearN) * 0.45, 'Far dust must have weaker parallax than near dust');

  // Kazda czastka porusza sie scisle wzdluz lokalnego wektora stycznego toru rzeki (bez plaskiego dryfu 2D)
  let nowTime = 0;
  for (let f = 1; f <= 20; f++) {
    nowTime += dt;
    stepBeltBackground(nowTime);
    for (let i = 0; i < SPACE_DUST_COUNT; i++) {
      computeSpaceDustScreenPos(i, screenW, screenH, tmp, camX, camY, 0.40);
      if (tmp.t > prevT[i]) {
        const dx = tmp.x - prevX[i];
        const dy = tmp.y - prevY[i];
        const moveLen = Math.sqrt(dx * dx + dy * dy);
        if (moveLen > 1e-4) {
          const align = (dx * tmp.dirX + dy * tmp.dirY) / moveLen;
          assert.ok(align > 0.995, `Dust #${i} must move strictly along local 3D river tangent (align=${align.toFixed(4)})`);
        }
      }
      prevT[i] = tmp.t;
      prevX[i] = tmp.x;
      prevY[i] = tmp.y;
    }
  }
});

// 14. Prawdziwa zbieznosc perspektywiczna 2.5D ogona pasa w prawym gornym rogu oraz stozkowe ogony 3 planetoid
test('14. True 2.5D vanishing-point convergence (width < 35% in tail, shrinking scale & speed) and conical planetoid wakes', () => {
  resetArena4(4040);
  const viewports = [
    { label: 'desktop-1280x720', w: 1280, h: 720 },
    { label: 'mobile-844x390', w: 844, h: 390 }
  ];
  const vp = { x: 0, y: 0 };
  const rock = { x: 0, y: 0, spineX: 0, spineY: 0, perpDist: 0, t: 0, u: 0, radius: 0, screenSpeed: 0, parallax: 0 };

  for (const v of viewports) {
    computeVanishingPoint(v.w, v.h, 2800, 1600, vp);
    assert.ok(vp.x >= v.w * 0.80 && vp.x <= v.w * 0.95, `[${v.label}] Vanishing point X=${vp.x.toFixed(1)} must sit in upper-right`);
    assert.ok(vp.y >= v.h * 0.06 && vp.y <= v.h * 0.24, `[${v.label}] Vanishing point Y=${vp.y.toFixed(1)} must sit in upper-right`);

    let frontCount = 0, frontWidthSum = 0, frontRadSum = 0, frontSpdSum = 0;
    let midCount = 0, midRadSum = 0, midSpdSum = 0;
    let tailCount = 0, tailWidthSum = 0, tailRadSum = 0, tailSpdSum = 0;

    for (let i = 0; i < BELT_DEPTH_ROCK_COUNT; i++) {
      computeBeltRockScreenState(i, v.w, v.h, 2800, 1600, rock);
      assert.ok(rock.parallax >= 0.025 && rock.parallax <= 0.381,
        `[${v.label}] Rock #${i} parallax ${rock.parallax.toFixed(3)} must stay in [0.025..0.38]`);
      if (rock.t <= 0.25) {
        frontCount++;
        frontWidthSum += rock.perpDist;
        frontRadSum += rock.radius;
        frontSpdSum += rock.screenSpeed;
      } else if (rock.t >= 0.35 && rock.t <= 0.60) {
        midCount++;
        midRadSum += rock.radius;
        midSpdSum += rock.screenSpeed;
      } else if (rock.t >= 0.70) {
        tailCount++;
        tailWidthSum += rock.perpDist;
        tailRadSum += rock.radius;
        tailSpdSum += rock.screenSpeed;
      }
    }

    assert.ok(frontCount >= 15 && midCount >= 15 && tailCount >= 15,
      `[${v.label}] Rocks must populate front (${frontCount}), mid (${midCount}), and tail (${tailCount})`);

    const avgFrontW = frontWidthSum / frontCount;
    const avgTailW = tailWidthSum / tailCount;
    const widthRatio = avgTailW / avgFrontW;
    assert.ok(widthRatio < 0.35,
      `[${v.label}] Belt tail width ratio (${(widthRatio * 100).toFixed(1)}%) must be < 35% of front width`);

    const avgFrontR = frontRadSum / frontCount;
    const avgMidR = midRadSum / midCount;
    const avgTailR = tailRadSum / tailCount;
    assert.ok(avgFrontR > avgMidR && avgMidR > avgTailR,
      `[${v.label}] Mean rock scale must decrease with depth t (front=${avgFrontR.toFixed(1)}, mid=${avgMidR.toFixed(1)}, tail=${avgTailR.toFixed(1)})`);

    const avgFrontSpd = frontSpdSum / frontCount;
    const avgMidSpd = midSpdSum / midCount;
    const avgTailSpd = tailSpdSum / tailCount;
    assert.ok(avgFrontSpd > avgMidSpd && avgMidSpd > avgTailSpd,
      `[${v.label}] Mean rock screen speed must decrease with depth t (front=${avgFrontSpd.toFixed(1)}, mid=${avgMidSpd.toFixed(1)}, tail=${avgTailSpd.toFixed(1)})`);
  }

  // Weryfikacja wzmocnionych ogonow 3 planetoid: 132 sloty prealokowane i dlugie smugi za wszystkimi 3 planetoidami
  assert.equal(PLANETOID_WAKE_COUNT, 132, 'Expected 132 preallocated wake slots (44 per planetoid)');
  for (let f = 0; f < 90; f++) {
    updateArena4(1 / 60, []);
  }
  const wakeCoords = [];
  const captureCtx = {
    canvas: { width: 1280, height: 720, clientWidth: 1280, clientHeight: 720 },
    fillStyle: '#000', strokeStyle: '#000', lineWidth: 1, font: '10px monospace',
    textAlign: 'left', textBaseline: 'top', globalAlpha: 1, shadowBlur: 0,
    save() {}, restore() {}, translate() {}, rotate() {}, scale() {}, setTransform() {},
    setLineDash() {}, beginPath() {}, closePath() {},
    moveTo(x, y) { wakeCoords.push({ x, y }); },
    lineTo(x, y) { wakeCoords.push({ x, y }); },
    arc() {}, fill() {}, stroke() {}, fillRect() {}, strokeRect() {}, drawImage() {}, fillText() {}
  };
  drawArena4Background(captureCtx, { x: 1000, y: 600, zoom: 0.45 });
  // Sprawdz, ze za kazda z 3 planetoid (w osi rzeczywistego nurtu rzeki 3D ku punktowi zbiegu) rysowane sa elementy ogona
  const test14CamCX = 1000 + 1280 / (2 * 0.45);
  const test14CamCY = 600 + 720 / (2 * 0.45);
  const flowOut = { dx: 0, dy: 0 };
  for (const ps of planetoidStates) {
    computeRiverFlowDirection(ps.cx, ps.cy, 1280, 720, test14CamCX, test14CamCY, 0.45, flowOut);
    let rearTrailHits = 0;
    for (const pt of wakeCoords) {
      const rx = pt.x - ps.cx;
      const ry = pt.y - ps.cy;
      const along = rx * flowOut.dx + ry * flowOut.dy;
      const perp = Math.abs(rx * (-flowOut.dy) + ry * flowOut.dx);
      if (along > ps.radius * 0.65 && along < ps.radius + 450 && perp < ps.radius * 0.95) {
        rearTrailHits++;
      }
    }
    assert.ok(rearTrailHits >= 20, `Planetoid ${ps.id} must emit visible rear flight wake along 3D river flow (hits=${rearTrailHits})`);
  }
});

console.log(`\nALL ARENA 4 ORBITAL BELT PLANETOIDS TESTS PASSED (${passed}/${passed}).`);
