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
const { switchArena } = await import('../js/obstacles.js');
const { player } = await import('../js/player.js');
const {
  ARENA_4_WORLD_H,
  ARENA_4_PLATFORMS,
  ARENA_4_PLANETOID_DEFS,
  planetoidStates,
  getPlanetoidStateById,
  orbitalControlState,
  hasTerminalLineOfSight,
  findNearestPlanetoidTerminal,
  activateOrbitalTurretAtTerminal,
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
const {
  pointInPolygon,
  intersectSegmentWithClosedPolygon
} = await import('../js/obstacles/polygonCollision.js');
const { measureCeilingClearance, FIRE_MAX_CEILING_PROBE } = await import('../js/hazards/fireSurface.js');

let passed = 0;
function test(name, fn) {
  fn();
  passed++;
  console.log(`[PASS] ${name}`);
}

function sampleTopSurfaceAtX(plat, x) {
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

// 1. Terminale bojowe tuz za zamkami dzial, w przeswicie kanalu i chronione lita sciana od frontu
test('1. All 3 terminals sit directly behind gun breeches (~90-185 px along -dir), inside clear chambers, and reject wall-through activation', () => {
  switchArena('ARENA_4', player);
  resetArena4();

  const rayScratch = { hit: false, t: 0, x: 0, y: 0, nx: 0, ny: 0 };

  for (const ps of planetoidStates) {
    const def = ps.def;
    const tDef = def.turret;
    const term = def.terminal;

    // A. Dystans wzdluz wektora wstecznego -dir(baseAngle) od gniazda lufy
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

    assert.ok(dist >= 90 && dist <= 185,
      `${ps.id} terminal dist from turret (${dist.toFixed(1)} px) must be in [90..185]`);
    assert.ok(backProj >= 90 && backProj <= 185,
      `${ps.id} terminal projection along -dir(baseAngle) (${backProj.toFixed(1)} px) must be in [90..185]`);
    assert.ok(backProj / dist > 0.85,
      `${ps.id} terminal must align behind breech along -dir (cos=${(backProj / dist).toFixed(2)})`);

    // B. Terminal stoi pewnie na wewnetrznej podlodze kanalu, w czystym przeswicie
    let nearestFloor = Infinity;
    for (const plat of ps.platforms) {
      if (!plat.isClosedPolygon) continue;
      assert.equal(pointInPolygon(consoleX, consoleY, plat.polygon), false,
        `${ps.id} terminal console must not penetrate ${plat.id}`);
      assert.equal(pointInPolygon(consoleX, ps.terminalY - 62, plat.polygon), false,
        `${ps.id} terminal operator headroom must not penetrate ${plat.id}`);
      const sy = sampleTopSurfaceAtX(plat, ps.terminalX);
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

    // Dodatkowo sprawdz punkt zaledwie 68 px od terminala po drugiej stronie litej sciany / dachu
    const closeOutside = {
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

// 2. Brak skrzyzowan i rozlacznosc stref w P-01, P-02 oraz P-03 + niski strop < 136 px w P-02
test('2. Disjoint non-intersecting tunnel architecture: P-02 two isolated levels + low ceiling <136px; P-03 isolated west bunker & east grotto', () => {
  resetArena4();

  // A. P-02 KOPALNIA: ciagla lita przegroda miedzy gornym chodnikiem a dolna sztolnia (ZERO pionowego szybu)
  const mine = getPlanetoidStateById('KOPALNIA');
  const midDivider = mine.platforms.find((p) => p.id === 'a4_p2_mid_divider');
  assert.ok(midDivider && midDivider.isClosedPolygon, 'KOPALNIA must have solid a4_p2_mid_divider separating levels');
  assert.equal(mine.def.cavePolygons.length, 2, 'KOPALNIA must have 2 completely separate cave polygons');

  // Na calej szerokosci wnetrza od localX = -540 do +560 przy localY = -60 musi byc lita skala przegrody!
  for (let lx = -540; lx <= 560; lx += 40) {
    const wx = mine.cx + lx;
    const wy = mine.cy - 60;
    assert.equal(pointInPolygon(wx, wy, midDivider.polygon), true,
      `KOPALNIA solid divider broken at local (${lx}, -60) - vertical shaft forbidden`);
  }

  // Niski skosny strop w dolnej sztolni P-02 (< 136 px i >= 105 px) dla splaszczania ognia
  const lowClearance = measureCeilingClearance(mine.cx + 265, mine.cy + 212, ARENA_4_WORLD_H, ARENA_4_PLATFORMS, null, null, FIRE_MAX_CEILING_PROBE);
  assert.ok(lowClearance < 136 && lowClearance >= 105,
    `KOPALNIA lower tunnel low ceiling clearance expected in [105..135], got ${lowClearance.toFixed(1)}`);

  // B. P-03 BASTION: gruby lity rdzen oddzielajacy zachodni bunkier railguna od wschodniej groty lukowej
  const bastion = getPlanetoidStateById('BASTION');
  const centralCore = bastion.platforms.find((p) => p.id === 'a4_p3_central_core');
  assert.ok(centralCore && centralCore.isClosedPolygon, 'BASTION must have solid a4_p3_central_core');
  assert.equal(bastion.def.cavePolygons.length, 2, 'BASTION must have 2 completely separate cave zones');

  // W pasie centralnego rdzenia (localX = -220..0, localY = -360..+360) musi byc lita skala (koniec ze skrzyzowaniem +!)
  for (let ly = -340; ly <= 340; ly += 60) {
    for (let lx = -240; lx <= -40; lx += 100) {
      assert.equal(pointInPolygon(bastion.cx + lx, bastion.cy + ly, centralCore.polygon), true,
        `BASTION solid central core pierced at local (${lx}, ${ly}) - central crossroad forbidden`);
    }
  }

  // C. P-01 ODLAMEK: pojedynczy niekrzyzujacy sie S-kanal (1 wielokat jaskini, 3 wielokaty skalne)
  const shard = getPlanetoidStateById('ODLAMEK');
  assert.equal(shard.def.cavePolygons.length, 1, 'ODLAMEK must have single non-intersecting S-channel');
  assert.equal(shard.platforms.filter((p) => p.isClosedPolygon).length, 3, 'ODLAMEK expected 3 rock polygons');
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
  for (let f = 0; f < 45; f++) {
    feedOrbitalInput(0, 'WORLD', bastion.turretX - 800, bastion.turretY, true);
    updateArena4(1 / 60, [op3]);
    if (bastion.chargeRatio > 0.3 && bastion.chargeRatio < 1) sawChargeBuild = true;
    if (bastion.railRecoil > peakRailRecoil) peakRailRecoil = bastion.railRecoil;
    if (bastion.railHeat > 0.5) sawRailHeat = true;
  }
  assert.equal(sawChargeBuild, true, 'P-03 Railgun must ramp chargeRatio during 0.42s charge');
  assert.ok(peakRailRecoil >= 12, `P-03 Railgun recoil expected >= 12 px, got ${peakRailRecoil.toFixed(1)}`);
  assert.equal(sawRailHeat, true, 'P-03 Railgun shot must heat up cooling fins');
  for (let f = 0; f < 22; f++) {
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
  assert.equal(SPACE_DUST_PARALLAX, 0, 'Space dust parallax must remain strictly 0');
  assert.equal(stats.dustParallax, 0);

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

console.log(`\nALL ARENA 4 STAGE 2A TESTS PASSED (${passed}/${passed}).`);
