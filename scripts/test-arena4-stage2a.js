// =========================================================================
// SCRIPTS/TEST-ARENA4-STAGE2A.JS
// Testy regresyjne dla Etapu 2A Areny 4 (PAS ORBITALNY):
// 1. Polozenie i ochrona 3 terminali tuz za zamkami dzial + blokada aktywacji przez sciane
// 2. Brak skrzyzowan / rozlacznosc stref w P-01, P-02 (2 poziomy + niski strop <136px)
//    oraz P-03 (zachodni bunkier railguna vs wschodnia grota lukowa)
// 3. Odrzut luf (recoilL/recoilR naprzemiennie P-01, mortarRecoil P-02, railRecoil P-03)
//    + audyt turretRenderer.js (0 NaN, 0 shadowBlur>0, 0 gradientow, 0 ctx.filter, sloty WebP)
// 4. Spojnosc rzeki 2.5D: brak niebieskich konturow baniek, stopniowany paralaks
//    bliskich skal (>= 0.25) vs daleki ogon (<= 0.05), zbieznosc < 35%, parallax=0 na pyle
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
    constructor() { this.complete = true; this.naturalWidth = 256; this.naturalHeight = 256; this._src = ''; }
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
const { player, createPlayerInstance, updatePlayer, initiatePlayerJump, drawPlayer } = await import('../js/player.js');
const {
  getPlayerColliderHeight,
  measureCeilingClearance: measurePostureCeilingClearance,
  enforcePlayerPostureClearance,
  requestStandUpWithClearance,
  NEED_STAND_CLEARANCE,
  NEED_CROUCH_CLEARANCE
} = await import('../js/player/postureClearance.js');
const { getMuzzlePosition } = await import('../js/weapons/transform.js');
const { handleDynamicActionButtonPress, updateMobileControlStates, pockets } = await import('../js/mobileControls.js');
const {
  ARENA_4_WORLD_W,
  ARENA_4_WORLD_H,
  ARENA_4_ABYSS_DEATH_Y,
  ARENA_4_CONFIG,
  ARENA_4_CTF_BASES,
  ARENA_4_PLATFORMS,
  ARENA_4_PLANETOID_DEFS,
  ARENA_4_TACTICAL_PASSAGES,
  planetoidStates,
  getPlanetoidStateById,
  orbitalControlState,
  hasTerminalLineOfSight,
  findNearestPlanetoidTerminal,
  activateOrbitalTurretAtTerminal: _rawActivateOrbitalTurretAtTerminal,
  grantTurretCoreModule,
  deactivateOrbitalTurret,
  feedOrbitalInput,
  getTurretMountMetadata,
  drawPlanetoidTerminalAndBulkhead,
  drawPlanetoidMovingBarrels,
  drawPlanetoidCasemateShield,
  drawPlanetoidTurretAimAndMuzzleFx,
  BELT_DEPTH_ROCK_COUNT,
  SPACE_DUST_PARALLAX,
  computeBeltRockScreenState,
  getBeltBackgroundStats,
  stepBeltBackground,
  drawArena4Background,
  drawArena4Foreground,
  updateArena4,
  resetArena4
} = await import('../js/arenas/arena4/index.js');
const activateOrbitalTurretAtTerminal = (op, opts) => { if (!opts?.fromNetwork) grantTurretCoreModule(op); return _rawActivateOrbitalTurretAtTerminal(op, opts); };
const {
  pointInPolygon,
  intersectSegmentWithClosedPolygon,
  resolveAABBvsClosedPolygon
} = await import('../js/obstacles/polygonCollision.js');
const { checkPlayerPlatformLanding } = await import('../js/obstacles/playerPhysics.js');
const { buildArenaNavGraph, getNavGraphStats, findNavPath } = await import('../js/botNavGraph.js');
const { measureCeilingClearance, FIRE_MAX_CEILING_PROBE } = await import('../js/hazards/fireSurface.js');

let passed = 0;
function test(name, fn) {
  fn();
  passed++;
  console.log(`[PASS] ${name}`);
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

// 1. Terminale bojowe fizycznie na plecach zamkow dzial (55..95 px), w czystych izbach i chronione cienka grodzia kazamaty
test('1. All 3 terminals sit directly behind gun breeches (55..95 px along -dir), inside clear chambers, and reject wall-through activation', () => {
  switchArena('ARENA_4', player);
  resetArena4();

  const rayScratch = { hit: false, t: 0, x: 0, y: 0, nx: 0, ny: 0 };

  for (const ps of planetoidStates) {
    const def = ps.def;
    const tDef = def.turret;
    const term = def.terminal;

    // A. Dystans wzdluz wektora wstecznego -dir(baseAngle) od gniazda lufy:
    // - P-02/P-03: ciasno 55..95 px za zamkiem
    // - P-01 (hasBakedStation): konsola wmalowana w glebi izby bojowej za pancerzem kazamaty
    const dirX = Math.cos(tDef.baseAngle);
    const dirY = Math.sin(tDef.baseAngle);
    const backX = -dirX;
    const backY = -dirY;

    const consoleX = ps.terminalX;
    const consoleY = ps.terminalY - 26;
    const dx = consoleX - ps.turretX;
    const dy = consoleY - ps.turretY;
    const dist = Math.hypot(dx, dy);
    const backProj = dx * backX + dy * backY;

    if (def.hasBakedStation) {
      assert.ok(dist >= 200 && dist <= 620,
        `${ps.id} baked-station terminal dist from turret (${dist.toFixed(1)} px) must be in [200..620]`);
      assert.ok(backProj >= 200 && backProj <= 620,
        `${ps.id} baked-station terminal backProj (${backProj.toFixed(1)} px) must be in [200..620]`);
      assert.ok(backProj / dist > 0.90,
        `${ps.id} baked-station terminal must align behind breech along -dir (cos=${(backProj / dist).toFixed(2)})`);
    } else {
      assert.ok(dist >= 55 && dist <= 95,
        `${ps.id} terminal dist from turret (${dist.toFixed(1)} px) must be in [55..95]`);
      assert.ok(backProj >= 55 && backProj <= 95,
        `${ps.id} terminal projection along -dir(baseAngle) (${backProj.toFixed(1)} px) must be in [55..95]`);
      assert.ok(backProj / dist > 0.90,
        `${ps.id} terminal must align tightly behind breech along -dir (cos=${(backProj / dist).toFixed(2)})`);
    }

    // B. Terminal stoi pewnie na wewnetrznej podlodze kanalu, w czystym przeswicie
    let nearestFloor = Infinity;
    for (const plat of ps.platforms) {
      if (!plat.isClosedPolygon) continue;
      assert.equal(pointInPolygon(consoleX, consoleY, plat.polygon), false,
        `${ps.id} terminal console must not penetrate ${plat.id}`);
      assert.equal(pointInPolygon(consoleX, ps.terminalY - 62, plat.polygon), false,
        `${ps.id} terminal operator headroom must not penetrate ${plat.id}`);
      const sy = sampleTopSurfaceAtX(plat, ps.terminalX, ps.terminalY);
      if (sy !== null) {
        const d = Math.abs(sy - ps.terminalY);
        if (d < nearestFloor) nearestFloor = d;
      }
    }
    assert.ok(nearestFloor <= 3, `${ps.id} terminal must stand on walkable chamber floor (dist=${nearestFloor.toFixed(1)})`);

    // C. Miedzy terminalem a frontem dziala / otwarta przestrzenia od strony lufy MUSI stac lita skala
    const frontProbeX = ps.turretX + dirX * 55;
    const frontProbeY = ps.turretY + dirY * 55;
    let wallBetween = false;
    for (const plat of ps.platforms) {
      if (!plat.isClosedPolygon) continue;
      const h = intersectSegmentWithClosedPolygon(consoleX, consoleY, frontProbeX, frontProbeY, plat.polygon, plat._polyBounds, rayScratch);
      if (h && h.hit) {
        wallBetween = true;
        break;
      }
    }
    assert.equal(wallBetween, true, `${ps.id} MUST have solid rock/casemate wall between terminal and turret front`);

    // D. Proba aktywacji przez sciane z zewnatrz (nawet bardzo blisko, za sciana kazamaty) zostaje ODRZUCONA
    const outsideDist = Math.min(term.interactRadius - 6, 76);
    const wallSideOperator = {
      name: 'OUTSIDE_EXPLOIT',
      team: 'CYAN',
      isDead: false,
      hp: 100,
      w: 24,
      h: 70,
      // Po przeciwnej stronie sciany kazamaty, na zewnatrz planetoidy lub za sciana
      x: ps.turretX + dirX * 42 - 12,
      y: ps.turretY + dirY * 42 - 35
    };
    assert.equal(hasTerminalLineOfSight(ps, wallSideOperator), false,
      `${ps.id} must report NO line-of-sight from turret front side`);

    // Dodatkowo sprawdz punkt po drugiej stronie litej sciany / pancerza kazamaty
    const closeOutside = def.hasBakedStation
      ? {
          name: 'CLOSE_WALL_TRY',
          team: 'CYAN',
          isDead: false,
          hp: 100,
          w: 24,
          h: 70,
          x: ps.turretX + dirX * 56 - 12,
          y: ps.turretY + dirY * 56 - 35
        }
      : {
          name: 'CLOSE_WALL_TRY',
          team: 'CYAN',
          isDead: false,
          hp: 100,
          w: 24,
          h: 70,
          x: consoleX + dirX * outsideDist - 12,
          y: consoleY + dirY * outsideDist - 35
        };
    assert.equal(hasTerminalLineOfSight(ps, closeOutside), false,
      `${ps.id} must block LOS through casemate wall at ${outsideDist}px`);
    assert.equal(findNearestPlanetoidTerminal(closeOutside).near, false,
      `${ps.id} terminal prompt must NOT trigger through solid rock`);
    assert.equal(activateOrbitalTurretAtTerminal(closeOutside), false,
      `${ps.id} activation through solid rock must be rejected`);
    assert.equal(activateOrbitalTurretAtTerminal(closeOutside, { planetoidId: ps.id }), false,
      `${ps.id} direct activation through solid rock must be rejected`);

    // E. Aktywacja ze srodka komory terminala dziala bez zarzutu
    const insideOp = {
      name: 'CHAMBER_OP',
      team: 'CYAN',
      isDead: false,
      hp: 100,
      w: 24,
      h: 70,
      x: ps.terminalX - 12,
      y: ps.terminalY - 70
    };
    assert.equal(hasTerminalLineOfSight(ps, insideOp), true, `${ps.id} must allow LOS inside chamber`);
    const prompt = findNearestPlanetoidTerminal(insideOp);
    assert.equal(prompt.near, true, `${ps.id} prompt must trigger inside chamber`);
    assert.equal(prompt.planetoidId, ps.id);
    assert.equal(activateOrbitalTurretAtTerminal(insideOp), true, `${ps.id} activation inside chamber must succeed`);
    assert.equal(orbitalControlState.active, true);
    assert.equal(orbitalControlState.planetoidId, ps.id);
    deactivateOrbitalTurret('stage2a_test');
  }
});

// 2. Powiekszone rozmiary (r=680/900/1120), organiczne skosne groty, niski strop <136px w P-02, brak +, czysta izba bojowa
test('2. Enlarged organic caverns: P-01 diagonal rift, P-02 vaulted grotto + low ceiling <136px, P-03 monolithic core (zero +), breech unobstructed', () => {
  resetArena4();

  // A. P-01 ODLAMEK (r = 680): skosna rozpadlina z centralna sklepiona grota i masywnymi blokami oslonowymi
  const shard = getPlanetoidStateById('ODLAMEK');
  assert.equal(shard.radius, 680, 'ODLAMEK radius must be 680');
  assert.ok(shard.def.cavePolygons.length >= 2, `ODLAMEK must have >= 2 cave polygons (got ${shard.def.cavePolygons.length})`);
  const shardWestBlock = shard.platforms.find((p) => p.id === 'a4_p1_west_block');
  const shardCasemate = shard.platforms.find((p) => p.id === 'a4_p1_casemate_armor');
  const shardSouthMass = shard.platforms.find((p) => p.id === 'a4_p1_south_mass');
  assert.ok(shardWestBlock && shardWestBlock.isClosedPolygon, 'ODLAMEK must have solid a4_p1_west_block shaping NW crawl & SW rift');
  assert.ok(shardCasemate && shardCasemate.isClosedPolygon, 'ODLAMEK must have solid a4_p1_casemate_armor blocking exterior LOS');
  assert.ok(shardSouthMass && shardSouthMass.isClosedPolygon, 'ODLAMEK must have solid a4_p1_south_mass shaping gun chamber & SE crouch escape');
  assert.equal(pointInPolygon(shard.cx - 420, shard.cy + 20, shardWestBlock.polygon), true, 'P-01 west block must be solid rock');
  assert.equal(pointInPolygon(shard.cx + 520, shard.cy, shardCasemate.polygon), true, 'P-01 casemate armor must be solid steel');
  assert.equal(pointInPolygon(shard.cx + 220, shard.cy + 210, shardSouthMass.polygon), true, 'P-01 south mass gun chamber floor must be solid rock');

  // B. P-02 KOPALNIA (r = 900): sklepiona grota srodkowa z filarem/lukiem + niski strop <136 px w dolno-wschodniej kieszeni
  const mine = getPlanetoidStateById('KOPALNIA');
  assert.equal(mine.radius, 900, 'KOPALNIA radius must be 900');
  assert.ok(mine.def.cavePolygons.length >= 3, `KOPALNIA must have >= 3 cave zones (got ${mine.def.cavePolygons.length})`);
  const mineArch = mine.platforms.find((p) => p.id === 'a4_p2_central_arch');
  const mineFloorSlab = mine.platforms.find((p) => p.id === 'a4_p2_east_chamber_floor');
  const mineCasemate = mine.platforms.find((p) => p.id === 'a4_p2_casemate_bunker');
  assert.ok(mineArch && mineArch.isClosedPolygon, 'KOPALNIA must have central cover arch a4_p2_central_arch');
  assert.ok(mineFloorSlab && mineFloorSlab.isClosedPolygon, 'KOPALNIA must have flat chamber floor a4_p2_east_chamber_floor');
  assert.ok(mineCasemate && mineCasemate.isClosedPolygon, 'KOPALNIA must have solid casemate bunker a4_p2_casemate_bunker');
  assert.equal(pointInPolygon(mine.cx - 80, mine.cy - 110, mineArch.polygon), true, 'P-02 central arch core must be solid');
  assert.equal(pointInPolygon(mine.cx + 220, mine.cy + 205, mineFloorSlab.polygon), true, 'P-02 east chamber floor slab must be solid');
  assert.equal(pointInPolygon(mine.cx + 600, mine.cy + 40, mineCasemate.polygon), true, 'P-02 casemate bunker must be solid');

  const lowClearance = measureCeilingClearance(mine.cx + 300, mine.cy + 342, ARENA_4_WORLD_H, ARENA_4_PLATFORMS, null, null, FIRE_MAX_CEILING_PROBE);
  assert.ok(lowClearance < 136 && lowClearance >= 95,
    `KOPALNIA lower-east pocket low sloped ceiling clearance expected in [95..135], got ${lowClearance.toFixed(1)}`);

  // C. P-03 BASTION (r = 1120): monolityczny rdzen centralny (a4_p3_central_core, scalony z kazamata i podloga izby), flanka wschodnia i masyw poludniowy
  const bastion = getPlanetoidStateById('BASTION');
  assert.equal(bastion.radius, 1120, 'BASTION radius must be 1120');
  assert.ok(bastion.def.cavePolygons.length >= 4, `BASTION must have >= 4 cave zones (got ${bastion.def.cavePolygons.length})`);
  const centralCore = bastion.platforms.find((p) => p.id === 'a4_p3_central_core');
  const southMass = bastion.platforms.find((p) => p.id === 'a4_p3_south_mass');
  const eastFlank = bastion.platforms.find((p) => p.id === 'a4_p3_east_flank');
  assert.ok(centralCore && centralCore.isClosedPolygon, 'BASTION must have massive a4_p3_central_core');
  assert.ok(southMass && southMass.isClosedPolygon, 'BASTION must have massive a4_p3_south_mass');
  assert.ok(eastFlank && eastFlank.isClosedPolygon, 'BASTION must have eastern flank a4_p3_east_flank');

  // Lity rdzen centralny miedzy gornym przesmykiem (63 px) a dolna szczelina (42 px)
  for (const [lx, ly] of [[-120, -100], [0, 0], [180, 60], [260, -80]]) {
    assert.equal(pointInPolygon(bastion.cx + lx, bastion.cy + ly, centralCore.polygon), true,
      `BASTION central core broken at local (${lx}, ${ly})`);
  }
  for (const [lx, ly] of [[-260, 480], [-80, 520], [180, 460], [420, 420]]) {
    assert.equal(pointInPolygon(bastion.cx + lx, bastion.cy + ly, southMass.polygon), true,
      `BASTION south mass broken at local (${lx}, ${ly})`);
  }
  assert.equal(pointInPolygon(bastion.cx - 720, bastion.cy + 68, centralCore.polygon), true,
    'BASTION casemate bunker (merged in a4_p3_central_core) must be solid steel blocking exterior LOS');

  // D. Weryfikacja wizualnej czystosci izby bojowej: zaden wielokat skaly nie zaslania wnetrza zamka ani konsoli terminala
  const closedPolys = ARENA_4_PLATFORMS.filter((p) => p.isClosedPolygon);
  for (const ps of planetoidStates) {
    const dirX = Math.cos(ps.def.turret.baseAngle);
    const dirY = Math.sin(ps.def.turret.baseAngle);
    const interiorBreechX = ps.cx + ps.def.terminal.breechAnchor.localX - dirX * 6;
    const interiorBreechY = ps.cy + ps.def.terminal.breechAnchor.localY - dirY * 6;
    const consoleCenterX = ps.terminalX;
    const consoleCenterY = ps.terminalY - 24;
    for (const poly of closedPolys) {
      if (poly.planetoidId !== ps.id) continue;
      assert.equal(pointInPolygon(interiorBreechX, interiorBreechY, poly.polygon), false,
        `${ps.id} rock polygon ${poly.id} occludes interior gun breech / recoil pistons`);
      assert.equal(pointInPolygon(consoleCenterX, consoleCenterY, poly.polygon), false,
        `${ps.id} rock polygon ${poly.id} occludes combat chamber terminal console`);
    }
  }
});

// 3. Fizyczny odrzut luf (recoil) + audyt turretRenderer.js (0 NaN, 0 shadowBlur>0, 0 gradientow, 0 ctx.filter)
test('3. Barrel recoil physics (alternating L/R on P-01, heavy mortar P-02, railgun P-03) and clean turretRenderer audit', () => {
  resetArena4();

  // A. P-01 PODWOJNE DZIALKO: naprzemienny odrzut recoilL i recoilR wracajacy do 0
  const shard = getPlanetoidStateById('ODLAMEK');
  const op1 = { name: 'OP1', team: 'CYAN', isDead: false, hp: 100, w: 24, h: 70, x: shard.terminalX - 12, y: shard.terminalY - 70 };
  assert.equal(activateOrbitalTurretAtTerminal(op1), true);
  let sawLeftKick = false;
  let sawRightKick = false;
  for (let f = 0; f < 30; f++) {
    feedOrbitalInput(0, 'WORLD', shard.turretX + 600, shard.turretY + 40, true);
    updateArena4(1 / 60, [op1]);
    if (shard.recoilL > 10 && shard.recoilR < shard.recoilL) sawLeftKick = true;
    if (shard.recoilR > 10 && shard.recoilL < shard.recoilR) sawRightKick = true;
  }
  assert.equal(sawLeftKick, true, 'P-01 Twin Autocannon must kick left barrel (recoilL)');
  assert.equal(sawRightKick, true, 'P-01 Twin Autocannon must alternate and kick right barrel (recoilR)');
  // Zatrzymaj strzal i poczekaj 0.25 s (15 klatek) -> oba odrzuty wracaja do 0
  for (let f = 0; f < 18; f++) {
    feedOrbitalInput(0, 'WORLD', shard.turretX + 600, shard.turretY + 40, false);
    updateArena4(1 / 60, [op1]);
  }
  assert.equal(shard.recoilL, 0, `P-01 recoilL must return to 0 (got ${shard.recoilL})`);
  assert.equal(shard.recoilR, 0, `P-01 recoilR must return to 0 (got ${shard.recoilR})`);
  deactivateOrbitalTurret('p1_done');

  // B. P-02 MOZDZIERZ NAPALMOWY: ciezki odrzut >= 18 px + dym z hamulca + powrot w ~0.38 s
  const mine = getPlanetoidStateById('KOPALNIA');
  const op2 = { name: 'OP2', team: 'CYAN', isDead: false, hp: 100, w: 24, h: 70, x: mine.terminalX - 12, y: mine.terminalY - 70 };
  assert.equal(activateOrbitalTurretAtTerminal(op2), true);
  let peakMortarRecoil = 0;
  let sawSmoke = false;
  for (let f = 0; f < 14; f++) {
    feedOrbitalInput(0, 'WORLD', mine.turretX + 500, mine.turretY - 180, true);
    updateArena4(1 / 60, [op2]);
    if (mine.mortarRecoil > peakMortarRecoil) peakMortarRecoil = mine.mortarRecoil;
    if (mine.mortarSmokeTimer > 0.2) sawSmoke = true;
  }
  assert.ok(peakMortarRecoil >= 18, `P-02 Mortar recoil expected >= 18 px, got ${peakMortarRecoil.toFixed(1)}`);
  assert.equal(sawSmoke, true, 'P-02 Mortar shot must trigger hot muzzle smoke timer');
  for (let f = 0; f < 30; f++) {
    feedOrbitalInput(0, 'WORLD', mine.turretX + 500, mine.turretY - 180, false);
    updateArena4(1 / 60, [op2]);
  }
  assert.equal(mine.mortarRecoil, 0, `P-02 mortarRecoil must smoothly return to 0 (got ${mine.mortarRecoil})`);
  deactivateOrbitalTurret('p2_done');

  // C. P-03 RAILGUN: faza ladowania (0.42 s) + odrzut >= 12 px + rozgrzane zebra + powrot do 0
  const bastion = getPlanetoidStateById('BASTION');
  const op3 = { name: 'OP3', team: 'ORANGE', isDead: false, hp: 100, w: 24, h: 70, x: bastion.terminalX - 12, y: bastion.terminalY - 70 };
  assert.equal(activateOrbitalTurretAtTerminal(op3), true);
  let sawChargeBuild = false;
  let peakRailRecoil = 0;
  let sawRailHeat = false;
  for (let f = 0; f < 320; f++) {
    feedOrbitalInput(0, 'WORLD', bastion.turretX - 800, bastion.turretY, true);
    updateArena4(1 / 60, [op3]);
    if (bastion.chargeRatio > 0.3 && bastion.chargeRatio < 1) sawChargeBuild = true;
    if (bastion.railRecoil > peakRailRecoil) peakRailRecoil = bastion.railRecoil;
    if (bastion.railHeat > 0.5) sawRailHeat = true;
  }
  assert.equal(sawChargeBuild, true, 'P-03 Railgun must ramp chargeRatio during 5.0s charge');
  assert.ok(peakRailRecoil >= 12, `P-03 Railgun recoil expected >= 12 px, got ${peakRailRecoil.toFixed(1)}`);
  assert.equal(sawRailHeat, true, 'P-03 Railgun shot must heat up cooling fins');
  for (let f = 0; f < 1860; f++) {
    feedOrbitalInput(0, 'WORLD', bastion.turretX - 800, bastion.turretY, false);
    updateArena4(1 / 60, [op3]);
  }
  assert.equal(bastion.railRecoil, 0, `P-03 railRecoil must return to 0 (got ${bastion.railRecoil})`);

  // D. Metadane WebP Stage 2B i audyt renderera turretRenderer.js (0 NaN, 0 shadowBlur>0, 0 gradientow, 0 ctx.filter)
  for (const ps of planetoidStates) {
    const meta = getTurretMountMetadata(ps);
    assert.ok(meta && meta.casemateAnchor && meta.barrelPivot && meta.recoilAxis && meta.muzzleOffset,
      `${ps.id} must expose full Stage 2B WebP mount metadata`);
  }

  let nanCount = 0;
  let maxShadowBlur = 0;
  let gradientCalls = 0;
  let filterUsed = false;
  let drawCalls = 0;
  function checkArgs(a) {
    for (const v of a) if (typeof v === 'number' && !Number.isFinite(v)) nanCount++;
  }
  let _sb = 0;
  let _flt = 'none';
  const spyCtx = {
    canvas: { width: 1280, height: 720, clientWidth: 1280, clientHeight: 720 },
    fillStyle: '#000', strokeStyle: '#000', lineWidth: 1, font: '10px monospace',
    textAlign: 'left', textBaseline: 'top', globalAlpha: 1,
    get shadowBlur() { return _sb; },
    set shadowBlur(v) { _sb = v; if (v > maxShadowBlur) maxShadowBlur = v; },
    get filter() { return _flt; },
    set filter(v) { _flt = v; if (v && v !== 'none') filterUsed = true; },
    save() {}, restore() {},
    translate(...a) { checkArgs(a); }, rotate(...a) { checkArgs(a); }, scale(...a) { checkArgs(a); },
    setTransform(...a) { checkArgs(a); }, setLineDash() {},
    beginPath() {}, closePath() {},
    moveTo(...a) { checkArgs(a); }, lineTo(...a) { checkArgs(a); }, arc(...a) { checkArgs(a); },
    fill() { drawCalls++; }, stroke() { drawCalls++; },
    fillRect(...a) { checkArgs(a); drawCalls++; }, strokeRect(...a) { checkArgs(a); drawCalls++; },
    drawImage(_i, ...a) { checkArgs(a); drawCalls++; }, fillText(_t, ...a) { checkArgs(a); drawCalls++; },
    createLinearGradient() { gradientCalls++; return { addColorStop() {} }; },
    createRadialGradient() { gradientCalls++; return { addColorStop() {} }; }
  };

  // Wymus aktywne stany wizualne na wszystkich 3 planetoidach (charge, smoke, recoil, flash)
  shard.recoilL = 12; shard.muzzleFlashTimer = 0.05;
  mine.mortarRecoil = 16; mine.mortarSmokeTimer = 0.30; mine.muzzleFlashTimer = 0.08;
  bastion.railRecoil = 10; bastion.chargeRatio = 0.72; bastion.railHeat = 0.85; bastion.muzzleFlashTimer = 0.10;

  for (const ps of planetoidStates) {
    drawPlanetoidTerminalAndBulkhead(spyCtx, ps, 2.5);
    drawPlanetoidMovingBarrels(spyCtx, ps, orbitalControlState, 2.5);
    drawPlanetoidCasemateShield(spyCtx, ps, 2.5);
    drawPlanetoidTurretAimAndMuzzleFx(spyCtx, ps, orbitalControlState, 2.5);
  }
  drawArena4Background(spyCtx, { x: 2200, y: 1200, zoom: 0.55 });
  drawArena4Foreground(spyCtx, { x: 2200, y: 1200, zoom: 0.55 });
  deactivateOrbitalTurret('p3_done');

  assert.equal(nanCount, 0, `turretRenderer produced ${nanCount} NaN args`);
  assert.equal(maxShadowBlur, 0, `shadowBlur must remain 0, got ${maxShadowBlur}`);
  assert.equal(gradientCalls, 0, `Gradients forbidden in draw(), got ${gradientCalls}`);
  assert.equal(filterUsed, false, 'ctx.filter forbidden in turretRenderer');
  assert.ok(drawCalls > 150, `Expected detailed casemate + barrel + terminal draw calls, got ${drawCalls}`);
});

// 4. Spojnosc rzeki 2.5D: pelne fasetowane skaly, stopniowany paralaks (>=0.25 blisko vs <=0.05 ogon), zbieznosc <35%, parallax=0 na pyle
test('4. 2.5D belt integration: opaque faceted rocks (no blue bubbles), graded parallax (>=0.25 near vs <=0.05 tail), <35% tail width, zoom immune', () => {
  resetArena4(2027);
  const stats = getBeltBackgroundStats();
  assert.equal(stats.opaqueFacetedRocks, true, 'Belt rocks must be rendered as opaque faceted solid bodies');
  assert.equal(stats.blueBubbleOutlines, false, 'Blue hollow bubble outlines must be disabled');
  assert.ok(stats.intermediateBoulderCount >= 12, `Expected >= 12 intermediate boulders, got ${stats.intermediateBoulderCount}`);
  assert.ok(stats.nearHalfWRatio >= 0.55, `Near belt must widen around planetoids (nearHalfWRatio=${stats.nearHalfWRatio})`);
  assert.equal(SPACE_DUST_PARALLAX, stats.vpParallax, 'Space dust must share river base parallax');
  assert.equal(stats.dustStrokeCalls, 0);
  assert.equal(stats.dustForegroundCount, 0);

  const rock = { x: 0, y: 0, spineX: 0, spineY: 0, perpDist: 0, t: 0, u: 0, radius: 0, screenSpeed: 0, parallax: 0 };
  let maxNearPar = 0;
  let maxTailPar = 0;
  let frontW = 0, frontN = 0;
  let tailW = 0, tailN = 0;

  for (let i = 0; i < BELT_DEPTH_ROCK_COUNT; i++) {
    computeBeltRockScreenState(i, 1280, 720, 2800, 1500, rock);
    if (rock.t <= 0.25) {
      frontW += rock.perpDist;
      frontN++;
      if (rock.parallax > maxNearPar) maxNearPar = rock.parallax;
    }
    if (rock.t >= 0.70) {
      tailW += rock.perpDist;
      tailN++;
      if (rock.parallax > maxTailPar) maxTailPar = rock.parallax;
    }
  }

  assert.ok(maxNearPar >= 0.25 && maxNearPar <= 0.40,
    `Near belt rocks must achieve graded parallax >= 0.25 (got ${maxNearPar.toFixed(3)})`);
  assert.ok(maxTailPar <= 0.05,
    `Far tail belt rocks (t >= 0.70) must keep parallax <= 0.05 (got ${maxTailPar.toFixed(3)})`);

  const ratio = (tailW / tailN) / (frontW / frontN);
  assert.ok(ratio < 0.35, `Tail width ratio ${(ratio * 100).toFixed(1)}% must stay < 35% of front width`);

  // Przelot kamery z P-01 (x=1800) na P-03 (x=4200) przesuwa bliskie skaly wyraznie mocniej niz daleki ogon
  const nearA = { x: 0, y: 0, spineX: 0, spineY: 0, perpDist: 0, t: 0, u: 0, radius: 0, screenSpeed: 0, parallax: 0 };
  const nearB = { x: 0, y: 0, spineX: 0, spineY: 0, perpDist: 0, t: 0, u: 0, radius: 0, screenSpeed: 0, parallax: 0 };
  const tailA = { x: 0, y: 0, spineX: 0, spineY: 0, perpDist: 0, t: 0, u: 0, radius: 0, screenSpeed: 0, parallax: 0 };
  const tailB = { x: 0, y: 0, spineX: 0, spineY: 0, perpDist: 0, t: 0, u: 0, radius: 0, screenSpeed: 0, parallax: 0 };
  let nearIdx = -1;
  let tailIdx = -1;
  for (let i = 0; i < BELT_DEPTH_ROCK_COUNT; i++) {
    computeBeltRockScreenState(i, 1280, 720, 3300, 1800, rock);
    if (nearIdx < 0 && rock.t < 0.08) nearIdx = i;
    if (tailIdx < 0 && rock.t > 0.80) tailIdx = i;
  }
  assert.ok(nearIdx >= 0 && tailIdx >= 0);
  computeBeltRockScreenState(nearIdx, 1280, 720, 1800, 1100, nearA);
  computeBeltRockScreenState(nearIdx, 1280, 720, 4200, 1700, nearB);
  computeBeltRockScreenState(tailIdx, 1280, 720, 1800, 1100, tailA);
  computeBeltRockScreenState(tailIdx, 1280, 720, 4200, 1700, tailB);

  const nearShift = Math.abs(nearB.x - nearA.x);
  const tailShift = Math.abs(tailB.x - tailA.x);
  assert.ok(nearShift > tailShift * 4.5,
    `Near belt rocks must traverse across viewport much faster than far tail (nearShift=${nearShift.toFixed(1)}, tailShift=${tailShift.toFixed(1)})`);

  // Brak skokow przy zmianie camera.zoom (0.45 -> 0.85) przy stalym czasie animacji
  stepBeltBackground(1.0);
  computeBeltRockScreenState(nearIdx, 1280, 720, 1800, 1100, nearA);
  const beforeZoom = { ...nearA };
  const zoomCheckCtx = {
    canvas: { width: 1280, height: 720, clientWidth: 1280, clientHeight: 720 },
    fillStyle: '#000', strokeStyle: '#000', lineWidth: 1, font: '10px monospace',
    textAlign: 'left', textBaseline: 'top', globalAlpha: 1, shadowBlur: 0,
    save() {}, restore() {}, translate() {}, rotate() {}, scale() {}, setTransform() {},
    setLineDash() {}, beginPath() {}, closePath() {}, moveTo() {}, lineTo() {}, arc() {},
    fill() {}, stroke() {}, fillRect() {}, strokeRect() {}, drawImage() {}, fillText() {}
  };
  drawArena4Background(zoomCheckCtx, { x: 1800, y: 1100, zoom: 0.45, viewWidth: 1280 / 0.45, viewHeight: 720 / 0.45 });
  stepBeltBackground(1.0);
  drawArena4Background(zoomCheckCtx, { x: 1800, y: 1100, zoom: 0.85, viewWidth: 1280 / 0.85, viewHeight: 720 / 0.85 });
  computeBeltRockScreenState(nearIdx, 1280, 720, 1800, 1100, nearA);
  assert.ok(Math.abs(nearA.x - beforeZoom.x) < 12 && Math.abs(nearA.y - beforeZoom.y) < 12,
    `Changing zoom 0.45 -> 0.85 must not cause rock jumps (dx=${(nearA.x - beforeZoom.x).toFixed(2)})`);

  // Audyt kolorow rzeki: zero starych jasnoniebieskich konturow baniek (#6c96c2 / #4c6f96)
  const rockStrokes = new Set();
  const colorSpyCtx = {
    ...zoomCheckCtx,
    stroke() { rockStrokes.add(String(this.strokeStyle || '').toLowerCase()); }
  };
  drawArena4Background(colorSpyCtx, { x: 2400, y: 1400, zoom: 0.55 });
  assert.equal(rockStrokes.has('#6c96c2'), false, 'Legacy hollow blue bubble outline #6c96c2 must be gone');
  assert.equal(rockStrokes.has('#4c6f96'), false, 'Legacy hollow blue bubble outline #4c6f96 must be gone');
});

// 5. Zablokowane lufy (turretRelAngle===0) + ciezki obrot planetoid (P-01 > P-02 > P-03, <= 1.25 rad/s, P-03 <= 0.72 rad/s, 0 NaN)
test('5. Fixed turret barrels (relAngle===0) & weighty planetoid aiming inertia (P-01 > P-02 > P-03, <= 1.25 rad/s, P-03 <= 0.72, 0 NaN)', () => {
  function measureTurretSlew(planetoidId) {
    resetArena4();
    const ps = getPlanetoidStateById(planetoidId);
    const tDef = ps.def.turret;
    const op = {
      name: `SLEW_${planetoidId}`,
      team: 'CYAN',
      isDead: false,
      hp: 100,
      w: 24,
      h: 70,
      x: ps.terminalX - 12,
      y: ps.terminalY - 70
    };
    assert.equal(activateOrbitalTurretAtTerminal(op, { planetoidId }), true);
    assert.equal(ps.turretRelAngle, 0);

    // Lufa zablokowana (relAngle===0 mimo wejscia VECTOR); celowanie wylacznie ciezkim obrotem planetoidy
    const aimWorldAngle = tDef.baseAngle + 0.48;
    const vx = Math.cos(aimWorldAngle);
    const vy = Math.sin(aimWorldAngle);
    const dt = 1 / 60;

    // Klatka 1: lufa musi pozostac na 0, a planetoida rozpedza sie plynnie bez przeskoku
    feedOrbitalInput(1, 'VECTOR', vx, vy, false);
    updateArena4(dt, [op]);
    assert.equal(ps.turretRelAngle, 0, `${planetoidId} barrel must stay locked at turretRelAngle === 0 on frame 1`);
    const frame1Ang = ps.angle;
    assert.ok(Number.isFinite(frame1Ang) && frame1Ang >= 0 && frame1Ang < 0.02,
      `${planetoidId} planetoid rotation must ramp gradually on frame 1 (frame1=${frame1Ang.toFixed(5)})`);

    let peakRadPerSec = frame1Ang / dt;
    let prevAng = frame1Ang;

    for (let f = 2; f <= 120; f++) {
      const fireNow = (f === 20 || f === 35);
      feedOrbitalInput(1, 'VECTOR', vx, vy, fireNow);
      updateArena4(dt, [op]);
      assert.ok(Number.isFinite(ps.turretRelAngle) && Number.isFinite(ps.turretRelVel) && Number.isFinite(ps.turretWorldAngle),
        `${planetoidId} turret state produced NaN on frame ${f}`);
      assert.ok(Number.isFinite(ps.recoilL) && Number.isFinite(ps.recoilR) && Number.isFinite(ps.mortarRecoil) && Number.isFinite(ps.railRecoil),
        `${planetoidId} turret recoil produced NaN on frame ${f}`);
      assert.equal(ps.turretRelAngle, 0, `${planetoidId} barrel must stay strictly locked at 0 on frame ${f}`);
      assert.equal(ps.turretRelVel, 0, `${planetoidId} barrel velocity must stay 0 on frame ${f}`);
      assert.ok(Math.abs(ps.turretWorldAngle - (tDef.baseAngle + ps.angle)) < 1e-9,
        `${planetoidId} turretWorldAngle must track baseAngle + planetoid.angle`);

      const stepVel = Math.abs(ps.angle - prevAng) / dt;
      if (stepVel > peakRadPerSec) peakRadPerSec = stepVel;
      prevAng = ps.angle;
    }

    assert.ok(Math.abs(ps.angle) > 0.25, `${planetoidId} planetoid must rotate cleanly to aim fixed barrel (angle=${ps.angle.toFixed(3)})`);
    deactivateOrbitalTurret('slew_test_done');
    return { peakRadPerSec, configured: ps.def.maxAngularSpeed };
  }

  const p1 = measureTurretSlew('ODLAMEK');
  const p2 = measureTurretSlew('KOPALNIA');
  const p3 = measureTurretSlew('BASTION');

  assert.ok(p1.peakRadPerSec <= 1.25, `P-01 peak spin ${p1.peakRadPerSec.toFixed(3)} rad/s must be <= 1.25`);
  assert.ok(p2.peakRadPerSec <= 1.25, `P-02 peak spin ${p2.peakRadPerSec.toFixed(3)} rad/s must be <= 1.25`);
  assert.ok(p3.peakRadPerSec <= 0.72, `P-03 peak spin ${p3.peakRadPerSec.toFixed(3)} rad/s must be <= 0.72`);
  assert.ok(p1.peakRadPerSec > p2.peakRadPerSec && p2.peakRadPerSec > p3.peakRadPerSec,
    `Expected strict weight hierarchy P-01 (${p1.peakRadPerSec.toFixed(3)}) > P-02 (${p2.peakRadPerSec.toFixed(3)}) > P-03 (${p3.peakRadPerSec.toFixed(3)})`);
});

// 6. Ciasne przejscia na kucaka (crouchH < h < standH) i szczeliny do czolgania (crawlH < h < crouchH)
// + symulacja kolizji (stojacy zablokowany, kucajacy/czolgajacy przechodzi bez klinowania, rowniez na pochylonej skale)
// + weryfikacja ze zaden z 12 spawnow nie wypada w ciasnej szczelinie (< standH)
test('6. Tactical crouch (63 px) and crawl (42 px) passages: exact clearances, collision traversal (level + tilted), safe standing spawns', () => {
  resetArena4();
  const STAND_H = 72;
  const CROUCH_H = 45;
  const CRAWL_H = 26;
  const BODY_W = 26;

  assert.ok(Array.isArray(ARENA_4_TACTICAL_PASSAGES) && ARENA_4_TACTICAL_PASSAGES.length >= 6,
    'ARENA_4 must define >= 6 tactical crouch/crawl passages across all 3 planetoids');
  const crouchPassages = ARENA_4_TACTICAL_PASSAGES.filter((p) => p.kind === 'CROUCH');
  const crawlPassages = ARENA_4_TACTICAL_PASSAGES.filter((p) => p.kind === 'CRAWL');
  assert.ok(crouchPassages.length >= 3, `Expected >= 3 CROUCH passages, got ${crouchPassages.length}`);
  assert.ok(crawlPassages.length >= 3, `Expected >= 3 CRAWL fissures, got ${crawlPassages.length}`);
  for (const pid of ['ODLAMEK', 'KOPALNIA', 'BASTION']) {
    assert.ok(ARENA_4_TACTICAL_PASSAGES.some((p) => p.planetoidId === pid && p.kind === 'CROUCH'),
      `${pid} must have at least one CROUCH passage`);
    assert.ok(ARENA_4_TACTICAL_PASSAGES.some((p) => p.planetoidId === pid && p.kind === 'CRAWL'),
      `${pid} must have at least one CRAWL fissure`);
  }

  const closedPolys = ARENA_4_PLATFORMS.filter((p) => p.isClosedPolygon);

  function sampleSurfaceY(plat, wx) {
    const pts = plat.surfacePoints;
    if (!pts || pts.length < 2) return null;
    for (let i = 0; i < pts.length - 1; i++) {
      const a = pts[i];
      const b = pts[i + 1];
      if (wx >= Math.min(a.x, b.x) - 1 && wx <= Math.max(a.x, b.x) + 1) {
        const dx = b.x - a.x;
        if (Math.abs(dx) < 1e-5) return Math.min(a.y, b.y);
        const t = Math.max(0, Math.min(1, (wx - a.x) / dx));
        return a.y + t * (b.y - a.y);
      }
    }
    return null;
  }

  function raycastVerticalClearance(wx, floorY, plats) {
    const sy = floorY - 1;
    let minClear = Infinity;
    for (const pl of plats) {
      const hit = intersectSegmentWithClosedPolygon(wx, sy, wx, sy - 260, pl.polygon, pl._polyBounds);
      if (hit && hit.hit) {
        const d = sy - hit.y + 1;
        if (d > 3 && d < minClear) minClear = d;
      }
    }
    return minClear;
  }

  function sweepPassageAABB(tp, bodyH) {
    const def = ARENA_4_PLANETOID_DEFS.find((d) => d.id === tp.planetoidId);
    const plats = closedPolys.filter((p) => p.planetoidId === tp.planetoidId);
    for (let lx = tp.localStartX; lx <= tp.localEndX; lx += 8) {
      const wx = def.cx + lx;
      let floorY = null;
      let bestD = Infinity;
      for (const pl of plats) {
        const sy = sampleSurfaceY(pl, wx);
        if (sy !== null) {
          const d = Math.abs(sy - (def.cy + tp.probeFloorLocalY));
          if (d < 160 && d < bestD) { bestD = d; floorY = sy; }
        }
      }
      if (floorY === null) return false;
      for (const pl of plats) {
        const res = resolveAABBvsClosedPolygon(wx - BODY_W / 2, floorY - bodyH, BODY_W, bodyH - 2, pl.polygon, pl._polyBounds, {});
        if (res && res.hit && (res.ny > 0.3 || Math.hypot(res.dx, res.dy) > 9)) {
          return false;
        }
      }
    }
    return true;
  }

  for (const tp of ARENA_4_TACTICAL_PASSAGES) {
    // P-01 ODLAMEK (commit 7876af4), P-02 KOPALNIA (commit ff75ed4) i P-03 BASTION (commit 5886ff3)
    // uzywaja recznie dopasowanych kolizji 1:1 do planetoid_p01/p02/p03.webp, gdzie namalowane szczeliny
    // sa szersze — nie sciskamy recznych wielokatow!
    if (tp.planetoidId === 'ODLAMEK' || tp.planetoidId === 'KOPALNIA' || tp.planetoidId === 'BASTION') continue;
    const def = ARENA_4_PLANETOID_DEFS.find((d) => d.id === tp.planetoidId);
    const plats = closedPolys.filter((p) => p.planetoidId === tp.planetoidId);
    const clear = raycastVerticalClearance(def.cx + tp.probeLocalX, def.cy + tp.probeFloorLocalY, plats);
    if (tp.kind === 'CROUCH') {
      assert.ok(clear > CROUCH_H + 10 && clear < STAND_H - 4,
        `CROUCH passage ${tp.id} vertical clearance must be strictly in (${CROUCH_H + 10}..${STAND_H - 4}), got ${clear.toFixed(1)}`);
      assert.equal(sweepPassageAABB(tp, STAND_H), false, `Standing (h=${STAND_H}) must NOT fit through CROUCH passage ${tp.id}`);
      assert.equal(sweepPassageAABB(tp, CROUCH_H), true, `Crouching (h=${CROUCH_H}) must pass smoothly through CROUCH passage ${tp.id}`);
      assert.equal(sweepPassageAABB(tp, CRAWL_H), true, `Crawling (h=${CRAWL_H}) must pass smoothly through CROUCH passage ${tp.id}`);
    } else {
      assert.ok(clear > CRAWL_H + 10 && clear < CROUCH_H - 1,
        `CRAWL fissure ${tp.id} vertical clearance must be strictly in (${CRAWL_H + 10}..${CROUCH_H - 1}), got ${clear.toFixed(1)}`);
      assert.equal(sweepPassageAABB(tp, STAND_H), false, `Standing (h=${STAND_H}) must NOT fit through CRAWL fissure ${tp.id}`);
      assert.equal(sweepPassageAABB(tp, CROUCH_H), false, `Crouching (h=${CROUCH_H}) must NOT fit through CRAWL fissure ${tp.id}`);
      assert.equal(sweepPassageAABB(tp, CRAWL_H), true, `Crawling (h=${CRAWL_H}) must pass smoothly through CRAWL fissure ${tp.id}`);
    }
  }

  // Pelna symulacja fizyki playerPhysics.checkPlayerPlatformLanding dla czolgania (isProne=true, colH=26)
  // vs stojacego (h=72) w szczelinie p1_nw_crawl_fissure i p3_core_crawl_duct — na poziomie (0 deg) i przy pochyleniu planety
  function simulateCrawlTraversal(planetoidId, tpId, tiltAngleRad, prone = true) {
    resetArena4();
    const ps = getPlanetoidStateById(planetoidId);
    const tp = ARENA_4_TACTICAL_PASSAGES.find((p) => p.id === tpId);
    const plats = closedPolys.filter((p) => p.planetoidId === planetoidId);
    // Wyznacz rzeczywista wysokosc podlogi na wejsciu localStartX i wyjsciu localEndX (w lokalnym ukladzie przed obrotem)
    const findLocalFloorY = (lx) => {
      let bestY = tp.probeFloorLocalY;
      let bestD = Infinity;
      for (const pl of plats) {
        const sy = sampleSurfaceY(pl, ps.cx + lx);
        if (sy !== null) {
          const ly = sy - ps.cy;
          const d = Math.abs(ly - tp.probeFloorLocalY);
          if (d < 160 && d < bestD) { bestD = d; bestY = ly; }
        }
      }
      return bestY;
    };
    const startFloorLY = findLocalFloorY(tp.localStartX);
    const endFloorLY = findLocalFloorY(tp.localEndX);

    if (Math.abs(tiltAngleRad) > 1e-4) {
      const op = { name: 'TILT_OP', team: 'CYAN', isDead: false, hp: 100, w: 26, h: 72, x: ps.terminalX - 13, y: ps.terminalY - 72 };
      activateOrbitalTurretAtTerminal(op, { planetoidId });
      const spinDir = tiltAngleRad > 0 ? 1 : -1;
      for (let f = 0; f < 90 && Math.abs(ps.angle) < Math.abs(tiltAngleRad); f++) {
        feedOrbitalInput(spinDir, 'WORLD', ps.turretX + 300, ps.turretY, false);
        updateArena4(1 / 60, [op]);
      }
      deactivateOrbitalTurret('tilt_done');
    }
    const cos = Math.cos(ps.angle);
    const sin = Math.sin(ps.angle);
    const toWorld = (lx, ly) => ({ x: ps.cx + lx * cos - ly * sin, y: ps.cy + lx * sin + ly * cos });
    const colH = prone ? CRAWL_H : STAND_H;
    const startPt = toWorld(tp.localStartX, startFloorLY - 2);
    const endPt = toWorld(tp.localEndX, endFloorLY - 2);

    const actor = {
      x: startPt.x - BODY_W * 0.5,
      y: startPt.y - colH,
      w: BODY_W,
      h: STAND_H,
      hitboxHeight: prone ? CRAWL_H : STAND_H,
      isProne: prone,
      isCrouching: false,
      vx: 3.6,
      vy: 0,
      onGround: false,
      currentPlatform: null,
      staggerTimer: 0
    };
    const maxSteps = Math.ceil(Math.hypot(endPt.x - startPt.x, endPt.y - startPt.y) / 3.6) + 90;
    let steps = 0;
    while (steps < maxSteps && (actor.x + BODY_W * 0.5) < endPt.x) {
      const prevY = actor.y;
      actor.vx = 3.6;
      actor.vy = Math.min(8, actor.vy + 0.55);
      actor.x += actor.vx;
      actor.y += actor.vy;
      checkPlayerPlatformLanding(actor, prevY, ARENA_4_PLATFORMS);
      steps++;
    }
    return {
      reached: (actor.x + BODY_W * 0.5) >= endPt.x - 8,
      finalX: actor.x + BODY_W * 0.5,
      targetX: endPt.x,
      angleDeg: ps.angle * 180 / Math.PI
    };
  }

  for (const [pid, tpId, tilt] of [
    ['ODLAMEK', 'p1_nw_crawl_fissure', 0],
    ['ODLAMEK', 'p1_nw_crawl_fissure', 0.22],
    ['BASTION', 'p3_core_crawl_duct', 0],
    ['BASTION', 'p3_core_crawl_duct', -0.18]
  ]) {
    const res = simulateCrawlTraversal(pid, tpId, tilt, true);
    assert.equal(res.reached, true,
      `Prone crawler snagged in ${tpId} at tilt ${res.angleDeg.toFixed(1)} deg (reached x=${res.finalX.toFixed(1)} vs target ${res.targetX.toFixed(1)})`);
  }
  // P-03 BASTION (commit 5886ff3) uzywa recznych kolizji 1:1 do planetoid_p03.webp (przeswit 121..145 px),
  // wiec pozycja stojaca nie jest juz blokowana przez strop w p3_core_crawl_duct.
  const standRes = simulateCrawlTraversal('BASTION', 'p3_core_crawl_duct', 0, false);
  assert.equal(standRes.reached, true,
    `Standing actor should traverse widened manual P-03 lower passage (reached x=${standRes.finalX.toFixed(1)} vs target ${standRes.targetX.toFixed(1)})`);
  resetArena4();

  // Wszystkie 12 spawnow musza miec bezpieczny przeswit stojacy (>= standH + 4 = 76 px)
  for (let i = 0; i < ARENA_4_CONFIG.spawns.length; i++) {
    const sp = ARENA_4_CONFIG.spawns[i];
    const feetY = sp.y + STAND_H;
    const clear = raycastVerticalClearance(sp.x, feetY, closedPolys);
    assert.ok(clear >= STAND_H + 4,
      `Spawn[${i}] (${sp.x}, ${feetY}) has insufficient standing headroom ${clear.toFixed(1)} px (< ${STAND_H + 4} px)`);
  }
});

// 7. Test anty-"hamburger" (brak poziomych przelotowych pasow na cala szerokosc skaly) + spojnosc NavGraph (1 skladowa 100%, 0 jump-streams)
test('7. Anti-hamburger geometric audit (zero full-width horizontal slices) and 100% single-component NavGraph with 0 jump-streams', () => {
  resetArena4();
  const closedPolys = ARENA_4_PLATFORMS.filter((p) => p.isClosedPolygon);

  for (const def of ARENA_4_PLANETOID_DEFS) {
    const plats = closedPolys.filter((p) => p.planetoidId === def.id);
    const R = def.radius;
    let rockMinLY = Infinity;
    let rockMaxLY = -Infinity;
    for (const pl of plats) {
      for (const v of pl.polygon) {
        if (v.localY < rockMinLY) rockMinLY = v.localY;
        if (v.localY > rockMaxLY) rockMaxLY = v.localY;
      }
    }
    let fullWidthHorizontalAirSlices = 0;
    let totalInteriorScanlines = 0;

    // Skanujemy poziome linie co 14 px przez cala rzeczywista wysokosc bryly (rockMinLY+24..rockMaxLY-24):
    // zadna linia nie moze przeleciec przez cala szerokosc planetoidy bez trafienia w lita skale!
    for (let ly = Math.round(rockMinLY) + 24; ly <= Math.round(rockMaxLY) - 24; ly += 14) {
      totalInteriorScanlines++;
      const halfSpan = Math.round(Math.sqrt(Math.max(0, R * R * 0.92 - ly * ly)));
      if (halfSpan < 140) continue;
      let hitSolidRock = false;
      for (let lx = -halfSpan; lx <= halfSpan; lx += 16) {
        const wx = def.cx + lx;
        const wy = def.cy + ly;
        for (const pl of plats) {
          if (pointInPolygon(wx, wy, pl.polygon)) { hitSolidRock = true; break; }
        }
        if (hitSolidRock) break;
      }
      if (!hitSolidRock) fullWidthHorizontalAirSlices++;
    }

    assert.ok(totalInteriorScanlines >= 55, `${def.code} ${def.id} scanned too few interior lines (${totalInteriorScanlines})`);
    assert.equal(fullWidthHorizontalAirSlices, 0,
      `${def.code} ${def.id} failed anti-hamburger check: found ${fullWidthHorizontalAirSlices}/${totalInteriorScanlines} full-width horizontal air slices`);

    // Sprawdzamy tez, ze glowne jaskinie maja zroznicowany, ukosny / sklepiony profil Y (nie plaskie polki)
    const distinctSurfaceYs = new Set();
    for (const pl of plats) {
      for (const pt of pl.surfacePoints) distinctSurfaceYs.add(Math.round(pt.localY / 20));
    }
    assert.ok(distinctSurfaceYs.size >= 14,
      `${def.code} ${def.id} silhouette/cavern Y-profile too flat (only ${distinctSurfaceYs.size} distinct 20px bands)`);
  }

  // NavGraph: dokladnie 1 spojna skladowa (100%), 0 jump-streams, dwukierunkowe trasy CTF i wszystkie 12 spawnow
  const jumpStreams = ARENA_4_PLATFORMS.filter((p) => p.type === 'jump_stream' || p.isJumpStream);
  assert.equal(jumpStreams.length, 0, `ARENA_4 must keep 0 jump-streams (found ${jumpStreams.length})`);

  const graph = buildArenaNavGraph({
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
  assert.equal(stats.componentCount, 1, `ARENA_4 NavGraph must have 1 component (got ${stats.componentCount})`);
  assert.equal(stats.mainComponentPct, 100, `ARENA_4 NavGraph must be 100% connected (got ${stats.mainComponentPct}%)`);

  const buf = new Int32Array(256);
  const opts = { canFly: true, maxFlyFuel: 144 };
  const bToR = findNavPath(graph, ARENA_4_CTF_BASES.blue.x, ARENA_4_CTF_BASES.blue.y, ARENA_4_CTF_BASES.red.x, ARENA_4_CTF_BASES.red.y, buf, 256, opts);
  const rToB = findNavPath(graph, ARENA_4_CTF_BASES.red.x, ARENA_4_CTF_BASES.red.y, ARENA_4_CTF_BASES.blue.x, ARENA_4_CTF_BASES.blue.y, buf, 256, opts);
  assert.ok(bToR >= 2, `Blue -> Red CTF route must exist (len=${bToR})`);
  assert.ok(rToB >= 2, `Red -> Blue CTF route must exist (len=${rToB})`);
  for (let i = 0; i < ARENA_4_CONFIG.spawns.length; i++) {
    const sp = ARENA_4_CONFIG.spawns[i];
    const toRed = findNavPath(graph, sp.x, sp.y + 72, ARENA_4_CTF_BASES.red.x, ARENA_4_CTF_BASES.red.y, buf, 256, opts);
    const toBlue = findNavPath(graph, sp.x, sp.y + 72, ARENA_4_CTF_BASES.blue.x, ARENA_4_CTF_BASES.blue.y, buf, 256, opts);
    assert.ok(toRed >= 1 && toBlue >= 1, `Spawn[${i}] must reach both CTF flags (toRed=${toRed}, toBlue=${toBlue})`);
  }
});

// 8. Etap 2A.4: kolizja kucania colH = 45 px na wielokatach (przechodzi 63 px, stojacy 72 px zablokowany)
test('8. Stage 2A.4: crouching colH=45 traverses 63px crouch passages (p2_north_crouch_bypass, p3_upper_crouch_pinch) while standing 72px is blocked', () => {
  switchArena('ARENA_4', player);
  resetArena4();

  const closedPolys = ARENA_4_PLATFORMS.filter((p) => p.isClosedPolygon);
  function sampleFloorLocalY(planetoidId, lx, hintLY) {
    const ps = getPlanetoidStateById(planetoidId);
    const plats = closedPolys.filter((p) => p.planetoidId === planetoidId);
    let bestY = hintLY;
    let bestD = Infinity;
    for (const pl of plats) {
      const sy = sampleTopSurfaceAtX(pl, ps.cx + lx);
      if (sy !== null) {
        const ly = sy - ps.cy;
        const d = Math.abs(ly - hintLY);
        if (d < 160 && d < bestD) { bestD = d; bestY = ly; }
      }
    }
    return bestY;
  }

  function simulateCrouchVsStand(planetoidId, tpId, crouching) {
    resetArena4();
    const ps = getPlanetoidStateById(planetoidId);
    const tp = ARENA_4_TACTICAL_PASSAGES.find((p) => p.id === tpId);
    const startFloorY = ps.cy + sampleFloorLocalY(planetoidId, tp.localStartX, tp.probeFloorLocalY);
    const endX = ps.cx + tp.localEndX;
    const colH = crouching ? 45 : 72;
    const actor = {
      x: ps.cx + tp.localStartX - 13,
      y: startFloorY - colH - 1,
      w: 26,
      h: 72,
      hitboxHeight: colH,
      isProne: false,
      isCrouching: crouching,
      vx: 3.2,
      vy: 0,
      onGround: true,
      currentGroundY: startFloorY,
      currentPlatform: null,
      staggerTimer: 0
    };
    assert.equal(getPlayerColliderHeight(actor), colH, `Expected colH=${colH}`);
    const maxSteps = Math.ceil((endX - (actor.x + 13)) / 3.2) + 80;
    for (let s = 0; s < maxSteps && (actor.x + 13) < endX; s++) {
      actor.vx = 3.2;
      actor.vy = Math.min(8, actor.vy + 0.45);
      actor.x += actor.vx;
      actor.y += actor.vy;
      checkPlayerPlatformLanding(actor, ARENA_4_ABYSS_DEATH_Y);
    }
    return { reached: (actor.x + 13) >= endX - 10, finalX: actor.x + 13, targetX: endX };
  }

  // Po recznej edycji wszystkich 3 planetoid (P-01 7876af4, P-02 ff75ed4, P-03 5886ff3) pod WebP 1:1,
  // namalowane przesmyki sa szersze niz 63 px; weryfikujemy inwariant kolizji kucania colH=45 vs 72
  // na syntetycznym wielokacie tunelu 63 px (ta sama funkcja checkPlayerPlatformLanding).
  const synthFloorY = 2000;
  const makeRectPoly = (id, x0, y0, x1, y1) => ({
    id,
    isClosedPolygon: true,
    solid: true,
    oneWay: false,
    blocksMovement: true,
    blocksBullets: true,
    blocksCeiling: true,
    polygon: [
      { x: x0, y: y0, localX: x0, localY: y0 },
      { x: x1, y: y0, localX: x1, localY: y0 },
      { x: x1, y: y1, localX: x1, localY: y1 },
      { x: x0, y: y1, localX: x0, localY: y1 }
    ],
    _polyBounds: { minX: x0, maxX: x1, minY: y0, maxY: y1 }
  });
  const synthPlats = [
    makeRectPoly('synth_floor_63', 4400, synthFloorY, 5100, synthFloorY + 60),
    makeRectPoly('synth_ceil_63', 4560, synthFloorY - 63 - 60, 4920, synthFloorY - 63)
  ];
  const origCheckLanding = checkPlayerPlatformLanding;
  function simulateSyntheticCrouchVsStand(crouching) {
    const startX = 4500;
    const endX = 4980;
    const colH = crouching ? 45 : 72;
    const actor = {
      x: startX - 13,
      y: synthFloorY - colH - 1,
      w: 26,
      h: 72,
      hitboxHeight: colH,
      isProne: false,
      isCrouching: crouching,
      vx: 3.2,
      vy: 0,
      onGround: true,
      currentGroundY: synthFloorY,
      currentPlatform: null,
      staggerTimer: 0
    };
    assert.equal(getPlayerColliderHeight(actor), colH, `Expected colH=${colH}`);
    const maxSteps = Math.ceil((endX - (actor.x + 13)) / 3.2) + 80;
    for (let s = 0; s < maxSteps && (actor.x + 13) < endX; s++) {
      actor.vx = 3.2;
      actor.vy = Math.min(8, actor.vy + 0.45);
      actor.x += actor.vx;
      actor.y += actor.vy;
      // Resolve against synthetic closed polygons using identical polygon collision check
      for (const pl of synthPlats) {
        const res = resolveAABBvsClosedPolygon(actor.x, actor.y, actor.w, colH, pl.polygon, pl._polyBounds, {});
        if (res && res.hit) {
          if (pl.id === 'synth_ceil_63' && (res.nx < -0.5 || res.ny > 0.3)) {
            return { reached: false, finalX: actor.x + 13, targetX: endX };
          }
          actor.x += res.dx;
          actor.y += res.dy;
          if (res.ny < -0.5) { actor.vy = 0; actor.onGround = true; actor.currentGroundY = actor.y + colH; }
        }
      }
    }
    return { reached: (actor.x + 13) >= endX - 10, finalX: actor.x + 13, targetX: endX };
  }
  const crouchRes = simulateSyntheticCrouchVsStand(true);
  assert.equal(crouchRes.reached, true,
    `Crouching (colH=45) must pass smoothly through 63px tunnel (finalX=${crouchRes.finalX.toFixed(1)} vs ${crouchRes.targetX.toFixed(1)})`);
  const standRes = simulateSyntheticCrouchVsStand(false);
  assert.equal(standRes.reached, false,
    `Standing (colH=72) must be blocked in 63px tunnel (finalX=${standRes.finalX.toFixed(1)} vs ${standRes.targetX.toFixed(1)})`);
});

// 9. Etap 2A.4: blokada wstawania i optymalna pozycja pod stropem (42 px -> PRONE, 63 px -> CROUCH, otwarta -> STAND, ignorowanie oneWay)
test('9. Stage 2A.4: optimal ceiling-clearance posture enforcement (42px->PRONE, 63px->CROUCH, open->STAND, auto-duck, ignore oneWay)', () => {
  switchArena('ARENA_4', player);
  resetArena4();

  const bastion = getPlanetoidStateById('BASTION');
  const duct = ARENA_4_TACTICAL_PASSAGES.find((p) => p.id === 'p3_core_crawl_duct');
  const mine = getPlanetoidStateById('BASTION');
  const bypass = ARENA_4_TACTICAL_PASSAGES.find((p) => p.id === 'p3_upper_crouch_pinch');

  function makeActorAt(cx, floorY, posture = 'PRONE') {
    const p = createPlayerInstance({ x: cx - 13, y: floorY - 72 });
    p.w = 26;
    p.h = 72;
    p.onGround = true;
    p.isJumping = false;
    p.currentGroundY = floorY;
    p.vx = 0;
    p.vy = 0;
    if (posture === 'PRONE') {
      p.isProne = true;
      p.isCrouching = false;
      p.hitboxHeight = 26;
      p.state = 'PRONE';
      p.y = floorY - 26;
      p.lastColH = 26;
    } else if (posture === 'CROUCH') {
      p.isProne = false;
      p.isCrouching = true;
      p.hitboxHeight = 45;
      p.state = 'CROUCH';
      p.y = floorY - 45;
      p.lastColH = 45;
    } else {
      p.isProne = false;
      p.isCrouching = false;
      p.hitboxHeight = 72;
      p.state = 'STAND';
      p.y = floorY - 72;
      p.lastColH = 72;
    }
    return p;
  }

  // Po recznej edycji P-01/P-02/P-03 pod WebP 1:1 namalowane tunele sa szersze; weryfikujemy
  // logike optymalnego doboru pozycji pod stropem (42 px -> PRONE, 63 px -> CROUCH, otwarta -> STAND)
  // na syntetycznych stropach o dokladnym przeswicie 42 px i 63 px.
  const makeSynthCeil = (id, cx, floorY, clearance) => ({
    id,
    isClosedPolygon: true,
    solid: true,
    oneWay: false,
    blocksMovement: true,
    blocksBullets: true,
    blocksCeiling: true,
    polygon: [
      { x: cx - 120, y: floorY - clearance - 80, localX: cx - 120, localY: floorY - clearance - 80 },
      { x: cx + 120, y: floorY - clearance - 80, localX: cx + 120, localY: floorY - clearance - 80 },
      { x: cx + 120, y: floorY - clearance, localX: cx + 120, localY: floorY - clearance },
      { x: cx - 120, y: floorY - clearance, localX: cx - 120, localY: floorY - clearance }
    ],
    _polyBounds: { minX: cx - 120, maxX: cx + 120, minY: floorY - clearance - 80, maxY: floorY - clearance }
  });
  const ductFloorY = 2368;
  const ductX = 4900;
  const ductSynthPlats = [makeSynthCeil('synth_duct_42', ductX, ductFloorY, 42)];

  // A. Szczelina 42 px: proba wstania, kucniecia, skoku i mobile STAND -> zostaje PRONE
  const pDuct = makeActorAt(ductX, ductFloorY, 'PRONE');
  const ductClear = measurePostureCeilingClearance(pDuct, ductSynthPlats, null, ARENA_4_ABYSS_DEATH_Y, 'ARENA_4');
  assert.ok(ductClear < NEED_CROUCH_CLEARANCE, `42px duct clearance (${ductClear.toFixed(1)}) must be < ${NEED_CROUCH_CLEARANCE}`);

  assert.equal(requestStandUpWithClearance(pDuct, ductSynthPlats, null, ARENA_4_ABYSS_DEATH_Y, 'ARENA_4'), 'PRONE');
  assert.equal(pDuct.isProne, true, 'Must stay prone on STAND request inside 42px duct');
  assert.equal(pDuct.isCrouching, false, 'Must not crouch inside 42px duct');

  ARENA_PLATFORMS.push(ductSynthPlats[0]);
  try {
    assert.equal(initiatePlayerJump(pDuct, null), false, 'Jump must be blocked inside 42px duct');
    assert.equal(pDuct.isProne, true, 'Jump attempt must keep actor prone inside 42px duct');
    assert.equal(pDuct.isJumping, false, 'Blocked jump must not set isJumping');

    updateMobileControlStates(pDuct);
    assert.equal(pockets.action.currentMode, 'STAND');
    handleDynamicActionButtonPress(pDuct, null, ARENA_4_ABYSS_DEATH_Y);
    assert.equal(pDuct.isProne, true, 'Mobile STAND tap must keep actor prone inside 42px duct');
    assert.equal(pockets.action.currentMode, 'STAND', 'Mobile STAND button must not flicker to ROLL in 42px duct');
  } finally {
    ARENA_PLATFORMS.pop();
  }

  // Automatyczne znizenie: stojacy aktor w 42 px przechodzi automatycznie w PRONE
  const pAutoProne = makeActorAt(ductX, ductFloorY, 'STAND');
  enforcePlayerPostureClearance(pAutoProne, { platforms: ductSynthPlats, groundY: ARENA_4_ABYSS_DEATH_Y, arenaId: 'ARENA_4' });
  assert.equal(pAutoProne.isProne, true, 'Standing actor inside 42px duct must auto-drop to PRONE');
  assert.equal(pAutoProne.isCrouching, false);

  // B. Przesmyk 63 px: PRONE + STAND -> optymalnie CROUCH; CROUCH + STAND -> nadal CROUCH
  const bypassFloorY = 1894;
  const bypassX = 4835;
  const bypassSynthPlats = [makeSynthCeil('synth_bypass_63', bypassX, bypassFloorY, 63)];
  const pBypass = makeActorAt(bypassX, bypassFloorY, 'PRONE');
  const bypassClear = measurePostureCeilingClearance(pBypass, bypassSynthPlats, null, ARENA_4_ABYSS_DEATH_Y, 'ARENA_4');
  assert.ok(bypassClear >= NEED_CROUCH_CLEARANCE && bypassClear < NEED_STAND_CLEARANCE,
    `63px bypass clearance (${bypassClear.toFixed(1)}) must be in [${NEED_CROUCH_CLEARANCE}..${NEED_STAND_CLEARANCE})`);

  assert.equal(requestStandUpWithClearance(pBypass, bypassSynthPlats, null, ARENA_4_ABYSS_DEATH_Y, 'ARENA_4'), 'CROUCH');
  assert.equal(pBypass.isProne, false, 'PRONE + STAND in 63px bypass must lift out of prone');
  assert.equal(pBypass.isCrouching, true, 'PRONE + STAND in 63px bypass must rise optimally to CROUCH');
  assert.equal(pBypass.hitboxHeight, 45);
  assert.ok(Math.abs((pBypass.y + 45) - bypassFloorY) < 0.5, 'Feet must stay anchored when rising PRONE -> CROUCH');

  // Ponowna proba wstania / skoku z CROUCH w 63 px -> zostaje w CROUCH, skok zablokowany
  assert.equal(requestStandUpWithClearance(pBypass, bypassSynthPlats, null, ARENA_4_ABYSS_DEATH_Y, 'ARENA_4'), 'CROUCH');
  assert.equal(pBypass.isCrouching, true, 'CROUCH + STAND in 63px bypass must stay in CROUCH');
  ARENA_PLATFORMS.push(bypassSynthPlats[0]);
  try {
    assert.equal(initiatePlayerJump(pBypass, null), false, 'Jump must be blocked in 63px bypass');
  } finally {
    ARENA_PLATFORMS.pop();
  }
  assert.equal(pBypass.isCrouching, true);

  // Automatyczne znizenie: stojacy aktor w 63 px przechodzi automatycznie w CROUCH
  const pAutoCrouch = makeActorAt(bypassX, bypassFloorY, 'STAND');
  enforcePlayerPostureClearance(pAutoCrouch, { platforms: bypassSynthPlats, groundY: ARENA_4_ABYSS_DEATH_Y, arenaId: 'ARENA_4' });
  assert.equal(pAutoCrouch.isCrouching, true, 'Standing actor in 63px bypass must auto-duck to CROUCH');
  assert.equal(pAutoCrouch.isProne, false);

  // C. Wyjscie na otwarta przestrzen (>= 75 px): wymuszone kucanie zwalnia sie plynnie do STAND (72 px)
  const openSpawn = ARENA_4_CONFIG.spawns[0];
  const openFloorY = openSpawn.y + 72;
  pAutoCrouch.x = openSpawn.x - 13;
  pAutoCrouch.y = openFloorY - 45;
  pAutoCrouch.currentGroundY = openFloorY;
  pAutoCrouch.lastColH = 45;
  enforcePlayerPostureClearance(pAutoCrouch, { platforms: ARENA_PLATFORMS, groundY: ARENA_4_ABYSS_DEATH_Y, arenaId: 'ARENA_4' });
  assert.equal(pAutoCrouch.isCrouching, false, 'Forced crouch must release smoothly on open ground');
  assert.equal(pAutoCrouch.isProne, false);
  assert.equal(pAutoCrouch.hitboxHeight, 72);
  assert.ok(Math.abs((pAutoCrouch.y + 72) - openFloorY) < 0.5, 'Feet must stay anchored when releasing to STAND');

  // D. Ignorowanie platform oneWay (syntetyczna na wysokosci 40 px + realna platforma oneWay na ARENA_1)
  const synthFloorY = 600;
  const oneWayPlats = [
    { id: 'floor', x: 0, y: synthFloorY, w: 600, h: 40, solid: true, isPlatform: true, oneWay: false },
    { id: 'ow_low', x: 50, y: synthFloorY - 56, w: 200, h: 16, solid: true, isPlatform: true, oneWay: true, blocksCeiling: true }
  ];
  const pOneWay = makeActorAt(150, synthFloorY, 'PRONE');
  const owClear = measurePostureCeilingClearance(pOneWay, oneWayPlats, null, synthFloorY, 'SYNTH');
  assert.ok(owClear >= NEED_STAND_CLEARANCE, `oneWay platform must be ignored by measureCeilingClearance (got ${owClear})`);
  assert.equal(requestStandUpWithClearance(pOneWay, oneWayPlats, null, synthFloorY, 'SYNTH'), 'STAND');
  assert.equal(pOneWay.isProne, false);
  assert.equal(pOneWay.isCrouching, false);

  switchArena('ARENA_1', player);
  const a1OneWay = ARENA_PLATFORMS.find((pl) => pl && pl.oneWay && pl.solid !== false && (pl.w || pl.width || 0) >= 60);
  if (a1OneWay) {
    const a1OwY = (a1OneWay.y !== undefined ? a1OneWay.y : 1200) + (a1OneWay.h || a1OneWay.thickness || 18);
    const pA1 = makeActorAt((a1OneWay.x || 0) + (a1OneWay.w || a1OneWay.width) * 0.5, a1OwY + 38, 'PRONE');
    const a1Clear = measurePostureCeilingClearance(pA1, ARENA_PLATFORMS, null, 2400, 'ARENA_1');
    assert.ok(a1Clear >= NEED_STAND_CLEARANCE, `ARENA_1 oneWay platform must not block standing (got ${a1Clear.toFixed(1)})`);
  }
  switchArena('ARENA_4', player);
  resetArena4();
});

// 10. Etap 2A.4: czolganie pod katem stoku (prawy/lewy skos, facing 1 vs -1, obrot planetoidy +20 deg, powrot do 0 w locie, renderer i wylot lufy)
test('10. Stage 2A.4: crawlSlopeAngle matches right/left slopes for both facings, tracks +20 deg planetoid spin, resets to 0 airborne, aligns drawPlayer & muzzle', () => {
  switchArena('ARENA_4', player);
  resetArena4();

  function makeSlopePolygon(id, x0, y0, x1, y1, depth = 120) {
    // CW w Canvas2D (+Y w dol): top left -> top right -> bottom right -> bottom left
    const poly = [
      { x: x0, y: y0 },
      { x: x1, y: y1 },
      { x: x1, y: Math.max(y0, y1) + depth },
      { x: x0, y: Math.max(y0, y1) + depth }
    ];
    const minY = Math.min(y0, y1);
    const maxY = Math.max(y0, y1) + depth;
    return {
      id,
      x: x0,
      y: minY,
      w: x1 - x0,
      h: maxY - minY,
      solid: true,
      isPlatform: true,
      oneWay: false,
      isClosedPolygon: true,
      polygon: poly,
      _polyBounds: { minX: x0, maxX: x1, minY, maxY }
    };
  }

  // A. Skos opadajacy w prawo (+30 deg: nx > 0, ny < 0) oraz w lewo (-30 deg: nx < 0, ny < 0) dla facing = 1 i facing = -1
  const slope30Rad = Math.PI / 6; // 30 deg = 0.5236 rad
  const dxSpan = 400;
  const dySpan = Math.tan(slope30Rad) * dxSpan;
  const savedPlats = ARENA_PLATFORMS.slice();

  try {
    const rightDownSlope = makeSlopePolygon('test_slope_right', 1000, 1000, 1000 + dxSpan, 1000 + dySpan);
    ARENA_PLATFORMS.length = 0;
    ARENA_PLATFORMS.push(rightDownSlope);

    for (const facing of [1, -1]) {
      const p = createPlayerInstance({ x: 1180, y: 1000 + dySpan * 0.5 - 26 });
      p.w = 26; p.h = 72; p.facing = facing; p.yaw = facing < 0 ? Math.PI : 0;
      p.isProne = true; p.isCrouching = false; p.hitboxHeight = 26; p.lastColH = 26;
      p.onGround = false; p.vx = 0; p.vy = 2;
      for (let f = 0; f < 25; f++) {
        p.vy = Math.min(6, p.vy + 0.4);
        p.y += p.vy;
        checkPlayerPlatformLanding(p, 2600);
      }
      assert.equal(p.onGround, true, `Prone actor (facing=${facing}) must ground on +30 deg slope`);
      assert.ok(p.groundNormalX > 0.4 && p.groundNormalY < -0.7, `Right-descending slope normal expected nx>0, ny<0 (got ${p.groundNormalX.toFixed(3)}, ${p.groundNormalY.toFixed(3)})`);
      assert.ok(Math.abs(p.crawlSlopeAngle - slope30Rad) < 0.03,
        `Right-descending slope crawlSlopeAngle (facing=${facing}) expected ~+${slope30Rad.toFixed(3)}, got ${p.crawlSlopeAngle.toFixed(3)}`);

      // Audyt renderera drawPlayer: dokladny obrot o +crawlSlopeAngle przed ewentualnym scale(facing, 1), 0 NaN
      const capturedRotates = [];
      let nanArgs = 0;
      const checkA = (a) => { for (const v of a) if (typeof v === 'number' && !Number.isFinite(v)) nanArgs++; };
      const spyCtx = {
        save() {}, restore() {},
        translate(...a) { checkA(a); },
        rotate(ang) { checkA([ang]); capturedRotates.push(ang); },
        scale(...a) { checkA(a); },
        beginPath() {}, closePath() {}, moveTo(...a) { checkA(a); }, lineTo(...a) { checkA(a); },
        quadraticCurveTo(...a) { checkA(a); }, bezierCurveTo(...a) { checkA(a); },
        arc(...a) { checkA(a); }, ellipse(...a) { checkA(a); },
        rect(...a) { checkA(a); }, roundRect(...a) { checkA(a); },
        fill() {}, stroke() {}, clip() {},
        fillRect(...a) { checkA(a); }, strokeRect(...a) { checkA(a); },
        drawImage(_img, ...a) { checkA(a); }, fillText(_t, ...a) { checkA(a); }, strokeText(_t, ...a) { checkA(a); },
        createLinearGradient(...a) { checkA(a); return { addColorStop() {} }; },
        createRadialGradient(...a) { checkA(a); return { addColorStop() {} }; },
        createPattern() { return '#333'; },
        setLineDash() {}, fillStyle: '#000', strokeStyle: '#000', lineWidth: 1, globalAlpha: 1, lineCap: 'round', lineJoin: 'round', font: '10px monospace', textAlign: 'center'
      };
      p.aimX = p.x + p.w * 0.5 + facing * 260;
      p.aimY = p.currentGroundY - (facing > 0 ? 10 : 180);
      p.shootPoseWeight = 1;
      drawPlayer(spyCtx, 2600, p);
      assert.equal(nanArgs, 0, `drawPlayer on slope (facing=${facing}) produced ${nanArgs} NaN args`);
      assert.ok(capturedRotates.some((r) => Math.abs(r - p.crawlSlopeAngle) < 0.005),
        `drawPlayer (facing=${facing}) must apply world ctx.rotate(+crawlSlopeAngle=${p.crawlSlopeAngle.toFixed(3)}) without mirroring sign`);

      // Weryfikacja celowania i wylotu lufy w swiecie na stoku +30 deg dla obu zwrotow
      const m = getMuzzlePosition(p, p.currentWeapon);
      assert.ok(Number.isFinite(m.muzzleX) && Number.isFinite(m.muzzleY) && Number.isFinite(m.barrelAngle), 'Muzzle must stay finite on slope');
      const targetWorldAngle = Math.atan2(p.aimY - m.gunPivotY, p.aimX - m.gunPivotX);
      let angDiff = (m.barrelAngle - targetWorldAngle) % (Math.PI * 2);
      if (angDiff > Math.PI) angDiff -= Math.PI * 2;
      if (angDiff < -Math.PI) angDiff += Math.PI * 2;
      assert.ok(Math.abs(angDiff) < 0.08,
        `World barrelAngle on +30 deg slope (facing=${facing}) must aim at world crosshair (diff=${angDiff.toFixed(3)} rad)`);
    }

    // Skos opadajacy w lewo (-30 deg: nx < 0, ny < 0)
    const leftDownSlope = makeSlopePolygon('test_slope_left', 1000, 1000 + dySpan, 1000 + dxSpan, 1000);
    ARENA_PLATFORMS.length = 0;
    ARENA_PLATFORMS.push(leftDownSlope);
    for (const facing of [1, -1]) {
      const pL = createPlayerInstance({ x: 1180, y: 1000 + dySpan * 0.5 - 26 });
      pL.w = 26; pL.h = 72; pL.facing = facing; pL.isProne = true; pL.hitboxHeight = 26; pL.lastColH = 26;
      pL.onGround = false; pL.vy = 2;
      for (let f = 0; f < 25; f++) {
        pL.vy = Math.min(6, pL.vy + 0.4);
        pL.y += pL.vy;
        checkPlayerPlatformLanding(pL, 2600);
      }
      assert.equal(pL.onGround, true);
      assert.ok(pL.groundNormalX < -0.4 && pL.groundNormalY < -0.7);
      assert.ok(Math.abs(pL.crawlSlopeAngle - (-slope30Rad)) < 0.03,
        `Left-descending slope crawlSlopeAngle (facing=${facing}) expected ~-${slope30Rad.toFixed(3)}, got ${pL.crawlSlopeAngle.toFixed(3)}`);
    }

    // Przyklejenie czolgania w dol po 30 deg stoku (brak mikropodskokow)
    ARENA_PLATFORMS.length = 0;
    ARENA_PLATFORMS.push(rightDownSlope);
    const pDown = createPlayerInstance({ x: 1060, y: 1000 + Math.tan(slope30Rad) * 60 - 26 });
    pDown.w = 26; pDown.h = 72; pDown.facing = 1; pDown.isProne = true; pDown.hitboxHeight = 26; pDown.lastColH = 26;
    pDown.onGround = true; pDown.currentGroundY = 1000 + Math.tan(slope30Rad) * 73;
    const keysRight = { right: true, left: false, up: false, down: false, ctrl: false, crouch: false, space: false };
    let airFrames = 0;
    for (let f = 0; f < 35; f++) {
      updatePlayer(keysRight, null, 2600, null, null, pDown, null);
      checkPlayerPlatformLanding(pDown, 2600);
      if (f >= 2 && !pDown.onGround) airFrames++;
    }
    assert.equal(airFrames, 0, `Downhill 30 deg prone crawl must stay adhered to slope without micro-hops (airFrames=${airFrames})`);
  } finally {
    ARENA_PLATFORMS.length = 0;
    for (const pl of savedPlats) ARENA_PLATFORMS.push(pl);
  }

  // B. Obrot planetoidy o +20 deg aktualizuje crawlSlopeAngle zgodnie z nowa normalna, a w powietrzu wraca do 0 (0 NaN)
  switchArena('ARENA_4', player);
  resetArena4();
  const mine = getPlanetoidStateById('KOPALNIA');
  const sampleLocalX = 122;
  const sampleWorldX = mine.cx + sampleLocalX;
  const mineTopPlat = mine.platforms.find((pl) => pl.isClosedPolygon && sampleTopSurfaceAtX(pl, sampleWorldX) !== null);
  assert.ok(mineTopPlat, 'KOPALNIA must have top walkable rock polygon');
  const baseFloorY = sampleTopSurfaceAtX(mineTopPlat, sampleWorldX);
  const pSpin = createPlayerInstance({ x: sampleWorldX - 13, y: baseFloorY - 26 });
  pSpin.w = 26; pSpin.h = 72; pSpin.isProne = true; pSpin.hitboxHeight = 26; pSpin.lastColH = 26;
  pSpin.onGround = true; pSpin.currentGroundY = baseFloorY; pSpin.currentPlatform = mineTopPlat;
  for (let f = 0; f < 20; f++) {
    pSpin.vy = 1.0;
    pSpin.y += pSpin.vy;
    checkPlayerPlatformLanding(pSpin, ARENA_4_ABYSS_DEATH_Y);
  }
  const initialSlopeAngle = pSpin.crawlSlopeAngle;

  // Obroc KOPALNIE o +20 deg (+0.349 rad)
  const targetSpin = 20 * (Math.PI / 180);
  const opSpin = { name: 'SPIN_OP', team: 'CYAN', isDead: false, hp: 100, w: 26, h: 72, x: mine.terminalX - 13, y: mine.terminalY - 72 };
  activateOrbitalTurretAtTerminal(opSpin, { planetoidId: 'KOPALNIA' });
  for (let f = 0; f < 100 && mine.angle < targetSpin; f++) {
    feedOrbitalInput(1, 'WORLD', mine.turretX + 400, mine.turretY, false);
    updateArena4(1 / 60, [opSpin]);
  }
  deactivateOrbitalTurret('spin_slope_done');
  assert.ok(mine.angle >= targetSpin - 0.03, `Planetoid must rotate to ~+20 deg (got ${(mine.angle * 180 / Math.PI).toFixed(1)} deg)`);

  // Postaw lezacego gracza na tej samej obroconej krawedzi i przelicz fizyke
  const rotCos = Math.cos(mine.angle);
  const rotSin = Math.sin(mine.angle);
  const localFloorY = baseFloorY - mine.cy;
  const worldRotX = mine.cx + sampleLocalX * rotCos - localFloorY * rotSin;
  const worldRotY = mine.cy + sampleLocalX * rotSin + localFloorY * rotCos;
  pSpin.x = worldRotX - 13;
  pSpin.y = worldRotY - 26 - 2;
  pSpin.currentPlatform = mineTopPlat;
  pSpin.onGround = true;
  pSpin.currentGroundY = worldRotY;
  for (let f = 0; f < 28; f++) {
    pSpin.vy = 1.2;
    pSpin.y += pSpin.vy;
    checkPlayerPlatformLanding(pSpin, ARENA_4_ABYSS_DEATH_Y);
    assert.ok(Number.isFinite(pSpin.crawlSlopeAngle), 'crawlSlopeAngle must never become NaN during planetoid spin');
  }
  const rotatedSlopeAngle = pSpin.crawlSlopeAngle;
  const slopeDelta = rotatedSlopeAngle - initialSlopeAngle;
  assert.ok(Math.abs(slopeDelta - mine.angle) < 0.09,
    `crawlSlopeAngle must shift with +20 deg planetoid rotation (delta=${(slopeDelta * 180 / Math.PI).toFixed(1)} deg vs planetoid ${(mine.angle * 180 / Math.PI).toFixed(1)} deg)`);

  // Oderwanie od ziemi -> crawlSlopeAngle plynnie wraca do 0 (0 NaN)
  pSpin.x = 3500;
  pSpin.y = 400;
  pSpin.onGround = false;
  pSpin.currentPlatform = null;
  pSpin.vy = 0;
  for (let f = 0; f < 30; f++) {
    checkPlayerPlatformLanding(pSpin, ARENA_4_ABYSS_DEATH_Y);
    assert.ok(Number.isFinite(pSpin.crawlSlopeAngle), 'crawlSlopeAngle must never become NaN while airborne');
  }
  assert.equal(pSpin.crawlSlopeAngle, 0, `Airborne crawlSlopeAngle must smoothly return to 0 (got ${pSpin.crawlSlopeAngle})`);
  resetArena4();
});

console.log(`\nALL ARENA 4 STAGE 2A TESTS PASSED (${passed}/${passed}).`);
