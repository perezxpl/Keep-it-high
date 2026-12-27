// =========================================================================
// TEST-ARENA2-COLLISIONS-FIRE.JS
// Weryfikacja Areny 2 (Toksyczne Scieki // Toksyczny Labirynt v8 // 4000 x 2400):
// 1. Struktura 2.5D v8 (20 plan2Pipes, 10 nitek Planu 1, 6 przelotow, 4 lamane kanaly, 5 zaworow, 85 kolizji)
// 2. Kolizje sufitowe, bezszwowy marsz, otwarte przeloty 160 px i otwory tuneli, 0 kolizji Planu 2
// 3. 8 bezpiecznych spawnow (>= 224 px przeswitu), Molotov i reakcja beczek na ogien
// 4. Przelaczanie V1-V5, ciagi V1/V4 + winda V3 w kominie DC-V1, zrzuty kwasu V2/V5 + unikanie botow
// 5. Tymczasowy render 2D v8 (cieple zeliwo/oliwka), rentgen wylacznie dla lokalnego gracza i audyt GPU
// =========================================================================

import assert from 'node:assert';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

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
const { ARENA_PLATFORMS, switchArena, checkPlayerPlatformLanding, checkRayObstacleCollision, getPlatformSurfaceY } = await import('../js/obstacles.js');
const { isPolygonEdgeWalkable, pointInPolygon, getPolygonVerticalSpanAtX } = await import('../js/obstacles/polygonCollision.js');
const { getPolygonSignedArea2 } = await import('../js/dev/collisionEditorGeometry.js');
const { getActiveArena } = await import('../js/arenas/index.js');
const {
  ARENA_2_CONFIG,
  ARENA_2_LABYRINTH_V8,
  ACID_SURGE_SYSTEM,
  ARENA_2_VALVE,
  ARENA_2_STEAM_VENTS,
  _nearSurfaceSteamPool,
  getArena2HazardEscapeState,
  isDockSteamGeyserActive,
  updateArena2,
  drawArena2Foreground,
  isEntityInsideArena2Tunnel,
  shouldRenderTunnelXrayForEntity,
  ensureArena2PipeAssets,
  setArena2PipeAssetsForTest,
  getArena2PipeAssetsStatus,
  setArena2VisualPropsForTest
} = await import('../js/arenas/arena2.js');
const {
  drawArena2Architecture,
  isPointInsideArena2TunnelCollisionInterior,
  isPointOccludedByForegroundProps,
  drawLocalPlayerThermalVision,
  updateArena2AmbientLife,
  drawArena2AmbientLife,
  drawArena2ForegroundMist,
  resetArena2AmbientLife,
  getArena2TurbineAngle
} = await import('../js/arenas/arena2/renderer.js');
const { setArena2MistSpritesForTest } = await import('../js/arenas/arena2/mistSprites.js');
const {
  KITBASH_ATLAS_URLS,
  KITBASH_ATLAS_INFO,
  KITBASH_SPRITES,
  KITBASH_SPRITE_ORDER,
  KITBASH_VARIANT_GROUPS,
  getKitbashSpriteFrame,
  getNextVariantSpriteId
} = await import('../js/arenas/arena2/kitbashCatalog.js');
const { ARENA2_VISUAL_PROPS, getActiveArena2VisualProps, exportArena2VisualPropsCode, clearArena2KitbashDraft } = await import('../js/arenas/arena2/visualProps.js');
const {
  propEditorState,
  addPropAtCameraCenter,
  duplicateSelectedProp,
  renameSelectedProp,
  rotateSelectedProp90,
  flipSelectedPropX,
  cycleSelectedPropVariant,
  cycleSelectedPropLayer,
  shiftSelectedPropZ,
  undoPropEdit,
  redoPropEdit,
  deleteSelectedProp
} = await import('../js/arenas/arena2/propEditor.js');
const { evaluateArena2AcidEscapeTarget, shouldBotJumpOverLowCover } = await import('../js/botNavigation.js');
const { createBotInstance, applyBotClassAndConfig, updateBotBrain } = await import('../js/bot.js');
const { hazardsState, createBarrelInstance, resetHazardsState } = await import('../js/hazards/state.js');
const { updateHazards } = await import('../js/hazards/logic.js');
const {
  FlameParticle,
  BurningFuelGlob,
  SurfaceFire,
  activeSurfaceFires,
  activeFuelGlobs,
  updateFlamethrower,
  clearFlamethrowerState
} = await import('../js/weapons/flamethrower.js');
const { drawArena2Background } = await import('../js/arenas/arena2/background.js');
const { MolotovCocktail, detonateMolotovExplosion } = await import('../js/weapons/molotov.js');
const { deathmatchState } = await import('../js/deathmatch/index.js');
const { createPlayerInstance, updatePlayer } = await import('../js/player/index.js');
const { evaluateSpawnSafety } = await import('../js/player/spawnSafety.js');

function makePlayer(x, y, opts = {}) {
  return {
    x,
    y,
    w: 24,
    h: 72,
    vx: 0,
    vy: 0,
    airVx: 0,
    facing: 1,
    onGround: false,
    isJumping: false,
    isCrouching: false,
    isProne: false,
    isSliding: false,
    isIntro: false,
    isDead: false,
    hp: 100,
    maxHp: 100,
    jetFuel: 100,
    jetMax: 100,
    currentPlatform: null,
    currentGroundY: null,
    dropThroughTimer: 0,
    dropThroughPlatform: null,
    _dropThroughOriginY: null,
    staggerTimer: 0,
    ...opts
  };
}

function makeGpuSpy() {
  const counts = {
    save: 0, restore: 0, fillRect: 0, strokeRect: 0,
    arc: 0, lineTo: 0, drawImage: 0, non9ArgDrawImage: 0,
    clip: 0, rotate: 0, createPattern: 0, createRadialGradient: 0, createLinearGradient: 0
  };
  let badGpu = 0;
  const base = {
    canvas: { width: 1920, height: 1080 },
    save() { counts.save++; },
    restore() { counts.restore++; },
    scale() {},
    translate() {},
    rotate() { counts.rotate++; },
    beginPath() {},
    closePath() {},
    moveTo() {},
    lineTo() { counts.lineTo++; },
    quadraticCurveTo() {},
    arc() { counts.arc++; },
    ellipse() {},
    fill() {},
    stroke() {},
    fillRect() { counts.fillRect++; },
    strokeRect() { counts.strokeRect++; },
    fillText() {},
    drawImage(...args) {
      counts.drawImage++;
      if (args.length !== 9) counts.non9ArgDrawImage++;
    },
    clip() { counts.clip++; },
    createPattern() { counts.createPattern++; return {}; },
    createRadialGradient() { counts.createRadialGradient++; return { addColorStop() {} }; },
    createLinearGradient() { counts.createLinearGradient++; return { addColorStop() {} }; }
  };
  const ctx = new Proxy(base, {
    set(t, p, v) {
      if (p === 'shadowBlur' && v > 0) badGpu++;
      if (p === 'filter' && v && v !== 'none') badGpu++;
      if (p === 'globalCompositeOperation' && v !== 'source-over') badGpu++;
      t[p] = v;
      return true;
    }
  });
  return { ctx, counts, getBadGpu: () => badGpu };
}

switchArena('arena-2');
const arena2 = getActiveArena();
assert.strictEqual(arena2.id, 'arena-2');
assert.strictEqual(arena2.name, 'Toksyczny Labirynt');
assert.strictEqual(arena2.width, 4000);
assert.strictEqual(arena2.height, 2400);

console.log('--- TEST 1: Struktura v8 (20 Plan 2, 28 Plan 1, 39 zlacz, 6 przelotow, 18 segm. tuneli, 0 zaworow, 95 kolizji) ---');
{
  assert.strictEqual(ARENA_2_LABYRINTH_V8.version, 8);
  assert.strictEqual(ARENA_2_LABYRINTH_V8.plan2Pipes.length, 20, 'Musi byc 20 odcinkow Planu 2');
  assert.strictEqual(ARENA_2_LABYRINTH_V8.plan1Pipes.length, 28, 'Musi byc 27 odcinkow Planu 1 + 1 FLOOR = 28');
  assert.strictEqual(ARENA_2_LABYRINTH_V8.fittings.length, 39, 'Musi byc 39 zlacz (kolanka 90 + depth_bend)');
  assert.strictEqual(ARENA_2_LABYRINTH_V8.breaches.length, 6, 'Musi byc 6 przelotow >= 160 px');
  assert.strictEqual(ARENA_2_LABYRINTH_V8.tunnelSegments.length, 18, 'Musi byc 18 segmentow w 4 kanalach tunelowych');
  assert.strictEqual(ARENA_2_LABYRINTH_V8.valves, undefined, 'Stary system zaworow V1-V5 musi byc usuniety');
  assert.strictEqual(ARENA_PLATFORMS.length, 116, 'Arena 2 v8 musi miec 116 bryl kolizji (1 + 21 + 6 + 29 + 59)');
  assert.strictEqual(ARENA_PLATFORMS.some(p => p && (String(p.id || '').startsWith('VALVE_') || p.kind === 'valve_cover')), false, 'Brak obiektow VALVE_*');
  assert.strictEqual(ARENA_PLATFORMS.some(p => p && p.targetEffect && ['acid_drip', 'air_h', 'air_v'].includes(p.targetEffect.type)), false, 'Brak stref acid_drip/air_h/air_v');
  assert.strictEqual(arena2.onBulletHit, undefined, 'Brak onBulletHit dla zaworow na Arenie 2');
  assert.strictEqual(arena2.applyAirflowForces, undefined, 'Brak applyAirflowForces na Arenie 2');

  const covers = ARENA_PLATFORMS.filter(p => p && p.isCover);
  const pipeH = ARENA_PLATFORMS.filter(p => p && p.kind === 'pipe_h');
  const pipeV = ARENA_PLATFORMS.filter(p => p && p.kind === 'pipe_v');
  const tunnelShells = ARENA_PLATFORMS.filter(p => p && p.kind === 'tunnel_shell');
  const customPolys = ARENA_PLATFORMS.filter(p => p && (p.customKind === 'arc' || p.customKind === 'line'));
  assert.strictEqual(covers.length, 0);
  assert.strictEqual(pipeH.length, 21);
  assert.strictEqual(pipeV.length, 6);
  assert.strictEqual(tunnelShells.length, 29);
  assert.strictEqual(customPolys.length, 59);

  const deletedIds = [
    'TUNNEL_DW_E1_TOP', 'TUNNEL_DW_E1_RIGHT', 'TUNNEL_DW_E1_CORNER_BL',
    'TUNNEL_DW_E2_LEFT', 'TUNNEL_DW_E2_BOT', 'TUNNEL_DW_E2_CORNER_TR',
    'TUNNEL_DSW_E1_LEFT', 'TUNNEL_DSW_E1_BOT', 'TUNNEL_DSW_E1_CORNER_TR',
    'TUNNEL_DC_E1_RIGHT', 'TUNNEL_DC_E1_BOT', 'TUNNEL_DC_E1_CORNER_TL',
    'TUNNEL_DC_E2_TOP', 'TUNNEL_DC_E2_LEFT', 'TUNNEL_DC_E2_CORNER_BR',
    'TUNNEL_DE_E1_TOP', 'TUNNEL_DE_E1_RIGHT', 'TUNNEL_DE_E1_CORNER_BL',
    'TUNNEL_DE_V1_LEFT', 'TUNNEL_DE_V1_RIGHT',
    'TUNNEL_DE_E2_LEFT', 'TUNNEL_DE_E2_BOT', 'TUNNEL_DE_E2_CORNER_TR'
  ];
  for (const delId of deletedIds) {
    assert.strictEqual(ARENA_PLATFORMS.some(p => p && p.id === delId), false, `${delId} musi byc usuniete`);
  }

  for (const plat of ARENA_PLATFORMS) {
    assert.strictEqual(plat.solid, true, `${plat.id} musi miec solid = true`);
    assert.strictEqual(plat.blocksMovement, true, `${plat.id} musi miec blocksMovement = true`);
    assert.strictEqual(plat.blocksBullets, true, `${plat.id} musi miec blocksBullets = true`);
    assert.strictEqual(plat.oneWay, false, `${plat.id} musi miec oneWay = false`);
    if (plat.customKind === 'arc' || plat.customKind === 'line') {
      assert.strictEqual(plat.isClosedPolygon, true, `${plat.id} musi miec isClosedPolygon = true`);
    }
  }
  console.log('PASS: Pelna struktura 2.5D v8 i 100 bryl kolizyjnych zweryfikowane.');
}

console.log('--- TEST 2: Kolizja od spodu rur i scian kanalow (PIPE_01_H2, TUNNEL_DW_H1_TOP_L) ---');
{
  const pPipe = makePlayer(1050, 290, { vy: -7.0, isJumping: true, onGround: false });
  checkPlayerPlatformLanding(pPipe, 2400);
  assert.strictEqual(pPipe.onGround, false);
  assert.ok(pPipe.vy >= 0, 'Uderzenie od spodu PIPE_01_H2 (Y=296) musi wyzerowac vy');
  assert.ok(pPipe.y >= 294);

  const pTunnel = makePlayer(340, 687, { vy: -7.0, isJumping: true, onGround: false });
  checkPlayerPlatformLanding(pTunnel, 2400);
  assert.strictEqual(pTunnel.onGround, false);
  assert.ok(pTunnel.vy >= 0, 'Strop kanalu DW-H1 (Y=673..689) musi blokowac przelot od spodu');
  console.log('PASS: Rury Planu 1 i stropy tuneli blokuja przelot od spodu.');
}

console.log('--- TEST 3: Bezszwowy przemarsz po scalonych rurach poziomych (PIPE_01_H2, PIPE_07_H1) ---');
{
  deathmatchState.matchPhase = 'ACTIVE';
  deathmatchState.countdownTimer = 0;

  const walker1 = createPlayerInstance({ isIntro: false });
  walker1.x = 780;
  walker1.y = 241 - walker1.h;
  walker1.onGround = true;
  walker1.currentGroundY = 241;
  walker1.currentPlatform = ARENA_PLATFORMS.find(pl => pl.id === 'PIPE_01_H2');
  for (let i = 0; i < 200; i++) {
    updatePlayer({ left: false, right: true, up: false, down: false }, null, 2400, null, null, walker1);
    checkPlayerPlatformLanding(walker1, 2400);
    if (walker1.x > 1420) break;
  }
  assert.ok(walker1.x > 1400, `Marsz wzdluz PIPE_01_H2 powinien dojsc do konca (x=${walker1.x.toFixed(1)})`);
  assert.strictEqual(walker1.onGround, true);
  assert.ok(Math.abs((walker1.y + walker1.h) - 241) <= 2);

  const walker7 = createPlayerInstance({ isIntro: false });
  walker7.x = 3780;
  walker7.y = 1060 - walker7.h;
  walker7.onGround = true;
  walker7.currentGroundY = 1060;
  walker7.currentPlatform = ARENA_PLATFORMS.find(pl => pl.id === 'PIPE_07_H1');
  for (let i = 0; i < 180; i++) {
    updatePlayer({ left: true, right: false, up: false, down: false }, null, 2400, null, null, walker7);
    checkPlayerPlatformLanding(walker7, 2400);
    if (walker7.x < 3060) break;
  }
  assert.ok(walker7.x < 3120, `Marsz po PIPE_07_H1 powinien biec plynnie (x=${walker7.x.toFixed(1)})`);
  assert.strictEqual(walker7.onGround, true);
  assert.ok(Math.abs((walker7.y + walker7.h) - 1060) <= 2);
  console.log('PASS: Scalone rury Planu 1 nie maja szwow pod stopami.');
}

console.log('--- TEST 4: Kolizje pocisk/ogien, otwarte 6 przelotow, otwory kanalow i 0 kolizji Planu 2 ---');
{
  const solidTargets = [
    { id: 'FLOOR',             x: 1600, y1: 2280, y2: 2380 },
    { id: 'PIPE_01_H1',        x: 300,  y1: 200,  y2: 320 },
    { id: 'PIPE_05_V1',        x1: 2180, x2: 2280, y: 1500 },
    { id: 'TUNNEL_DW_H1_TOP_L', x: 350, y1: 660,  y2: 730 },
    { id: 'TUNNEL_DC_H2_BOT_R', x: 3550, y1: 1380, y2: 1460 }
  ];
  for (const r of solidTargets) {
    const x1 = r.x1 ?? r.x;
    const x2 = r.x2 ?? r.x;
    const y1 = r.y1 ?? r.y;
    const y2 = r.y2 ?? r.y;
    assert.ok(checkRayObstacleCollision(x1, y1, x2, y2, 2400, null, { weaponId: 'AK47' })?.hit, `Pocisk musi kolidowac z ${r.id}`);
    assert.ok(checkRayObstacleCollision(x1, y1, x2, y2, 2400, null, null)?.hit, `Ogien musi kolidowac z ${r.id}`);
  }

  // Wszystkie 6 przelotow >= 160 px musza byc w pelni otwarte
  for (const br of ARENA_2_LABYRINTH_V8.breaches) {
    const cx = br.x + br.w * 0.5;
    assert.strictEqual(
      checkRayObstacleCollision(cx, br.y - 30, cx, br.y + br.h + 30, 2400, null, { weaponId: 'AK47' }),
      null,
      `Przelot ${br.id} musi byc otwarty dla pociskow`
    );
  }

  // Otwory boczne/wlazy kanalow (DW-H1 top 520..680, DC-V1 left 1700..1860, DC-H2 bottom 3240..3400)
  assert.strictEqual(checkRayObstacleCollision(600, 650, 600, 740, 2400, null, { weaponId: 'AK47' }), null, 'Gorny wlaz DW-H1 otwarty');
  assert.strictEqual(checkRayObstacleCollision(2650, 1780, 2760, 1780, 2400, null, { weaponId: 'AK47' }), null, 'Lewy otwor boczny DC-V1 otwarty');
  assert.strictEqual(checkRayObstacleCollision(3320, 1380, 3320, 1460, 2400, null, { weaponId: 'AK47' }), null, 'Dolny wlaz DC-H2 otwarty');

  // Plan 2 (BG-05 X=1244..1292 Y=296..1308 przy Y=450) ma ZERO kolizji
  assert.strictEqual(checkRayObstacleCollision(1200, 450, 1340, 450, 2400, null, { weaponId: 'AK47' }), null, 'Plan 2 musi miec zero kolizji');
  console.log('PASS: Kolizje rur/obudow, 6 przelotow, otwory kanalow i 0 kolizji Planu 2 zaliczone.');
}

console.log('--- TEST 5: Weryfikacja 8 punktow spawnu v8 (>= 224 px przeswitu) ---');
{
  assert.strictEqual(ARENA_2_CONFIG.spawns.length, 8);
  const testChar = createPlayerInstance({ isBot: false, team: 'CYAN' });
  for (let i = 0; i < ARENA_2_CONFIG.spawns.length; i++) {
    const sp = ARENA_2_CONFIG.spawns[i];
    const safety = evaluateSpawnSafety(sp, arena2, testChar, 2400);
    assert.strictEqual(safety.safe, true, `Spawn #${i} (${sp.x}, ${sp.y}) musi byc bezpieczny`);
    assert.strictEqual(safety.lethalSafe, true);
    const feetY = safety.landY;
    const overheadHit = checkRayObstacleCollision(sp.x + 12, feetY - 2, sp.x + 12, feetY - 222, 2400, null, { weaponId: 'AK47' });
    assert.strictEqual(overheadHit, null, `Spawn #${i} musi miec >= 224 px przeswitu nad stopami`);
  }
  console.log('PASS: Wszystkie 8 spawnow v8 ma >= 224 px czystego przeswitu.');
}

console.log('--- TEST 6: Molotov w otwartym szybie centralnym (X=1800) nie rozbija sie w powietrzu ---');
{
  clearFlamethrowerState();
  const mol = new MolotovCocktail(null, 1800, 1740, 0.5, 1800, 1680);
  mol.vx = 0;
  mol.vy = 6.0;
  mol.prevX = 1800;
  mol.prevY = 1760;
  mol.x = 1800;
  mol.y = 1770;
  assert.strictEqual(mol.update(2400, ARENA_PLATFORMS, null, [], null), true);
  assert.strictEqual(mol.detonated, false);
  console.log('PASS: Molotov przelatuje swobodnie w szybie.');
}

console.log('--- TEST 7: Reakcja beczek na ogien na rurze PIPE_01_H2 (Y=240 -> beczka y=202) ---');
{
  clearFlamethrowerState();
  resetHazardsState();
  hazardsState.currentArenaId = 'arena-2';
  const b1 = createBarrelInstance({ type: 'EXPLOSIVE', x: 950, y: 202 });
  b1.onGround = true;
  hazardsState.barrels.push(b1);

  const shooter = makePlayer(860, 168);
  const fp = new FlameParticle(shooter, 920, 220, 0, 22, { damage: 6, bulletSpeed: 22 });
  fp.prevX = 920;
  fp.prevY = 220;
  fp.vx = 40;
  fp.vy = 0;
  fp.update(2400, ARENA_PLATFORMS, null, [], null);
  assert.ok(b1.hp < b1.maxHp && b1.burnTimer > 0, 'FlameParticle musi podpalic beczke na PIPE_01_H2');
  for (let s = 0; s < 150 && !b1.isDead; s++) updateHazards(1 / 60, [], 2400);
  assert.strictEqual(b1.isDead, true);

  resetHazardsState();
  hazardsState.currentArenaId = 'arena-2';
  const b2 = createBarrelInstance({ type: 'TOXIC', x: 950, y: 202 });
  b2.onGround = true;
  hazardsState.barrels.push(b2);
  new SurfaceFire(962, 240, 0, -1, shooter, 'CYAN', 40, 240, 1.0).update([], null, 2400, null);
  assert.ok(b2.hp < b2.maxHp && b2.burnTimer > 0, 'SurfaceFire musi podpalic beczke');

  resetHazardsState();
  hazardsState.currentArenaId = 'arena-2';
  const b3 = createBarrelInstance({ type: 'EXPLOSIVE', x: 950, y: 202 });
  b3.onGround = true;
  hazardsState.barrels.push(b3);
  const glob = new BurningFuelGlob(920, 220, 40, 0, shooter, 'CYAN', 1.0);
  glob.prevX = 920;
  glob.prevY = 220;
  glob.update(2400, ARENA_PLATFORMS, null);
  assert.ok(b3.hp < b3.maxHp, 'BurningFuelGlob musi uszkodzic beczke');

  resetHazardsState();
  hazardsState.currentArenaId = 'arena-2';
  const b4 = createBarrelInstance({ type: 'EXPLOSIVE', x: 950, y: 202 });
  b4.onGround = true;
  hazardsState.barrels.push(b4);
  detonateMolotovExplosion(1000, 235, 140, shooter, 2400, ARENA_PLATFORMS, null, [], null);
  assert.ok(b4.hp < b4.maxHp && b4.burnTimer > 0, 'Molotov musi uszkodzic/podpalic beczke');
  console.log('PASS: Beczki reaguja na wszystkie rodzaje ognia na rurach v8.');
}

console.log('--- TEST 8: Brak niewidzialnych scian na krawedziach rur (PIPE_03_H1 prawo / lewo) ---');
{
  switchArena(2);
  deathmatchState.matchPhase = 'ACTIVE';
  deathmatchState.countdownTimer = 0;

  const pRight = createPlayerInstance({ isIntro: false });
  pRight.x = 1785;
  pRight.y = 920 - pRight.h;
  pRight.onGround = true;
  pRight.currentGroundY = 920;
  pRight.currentPlatform = ARENA_PLATFORMS.find(pl => pl.id === 'PIPE_03_H1');
  for (let i = 0; i < 30; i++) {
    updatePlayer({ left: false, right: true, up: false, down: false }, null, 2400, null, null, pRight);
    checkPlayerPlatformLanding(pRight, 2400);
  }
  assert.ok(pRight.x > 1816 && pRight.onGround === false, `Po wyjsciu poza PIPE_03_H1 (X=1816) postac musi spasc (x=${pRight.x.toFixed(1)}, onGround=${pRight.onGround})`);

  const pLeft = createPlayerInstance({ isIntro: false });
  pLeft.x = 1254;
  pLeft.y = 920 - pLeft.h;
  pLeft.vx = -12;
  pLeft.airVx = -12;
  pLeft.vy = -3.5;
  pLeft.isJumping = true;
  pLeft.staggerTimer = 22;
  pLeft.staggerLanded = false;
  for (let i = 0; i < 35; i++) {
    updatePlayer(null, null, 2400, null, null, pLeft);
    checkPlayerPlatformLanding(pLeft, 2400);
  }
  assert.ok(pLeft.x < 1220 && pLeft.onGround === false, 'Wypchnieta poza krawedz PIPE_03_H1 (X=1240) postac nie wisi w powietrzu');
  console.log('PASS: Krawedzie rur nie maja niewidzialnych scian.');
}

console.log('--- TEST 9-12: Wygaszony stary zawor i kwas CALM + brak falszywego EVADE_HAZARD ---');
{
  arena2.reset();
  assert.strictEqual(ARENA_2_VALVE.disabled, true);
  assert.strictEqual(ACID_SURGE_SYSTEM.state, 'CALM');
  assert.strictEqual(ACID_SURGE_SYSTEM.disabled, true);
  assert.strictEqual(arena2.onBulletHit, undefined);
  assert.strictEqual(ARENA_2_STEAM_VENTS.length, 0);
  assert.strictEqual(isDockSteamGeyserActive(null), false);
  assert.strictEqual(_nearSurfaceSteamPool.length, 0);

  const bot = createBotInstance(0, true);
  applyBotClassAndConfig(bot, 'STRIKER', 'ORANGE');
  bot.x = 520;
  bot.y = 1600 - 70;
  bot.onGround = true;
  assert.strictEqual(evaluateArena2AcidEscapeTarget(bot, arena2, null).shouldEscape, false);
  updateBotBrain(null, null, 2400, null, bot, [bot]);
  assert.notStrictEqual(bot._brain.state, 'EVADE_HAZARD');
  console.log('PASS: Stary zawor/przyplyw wygaszone, brak paniki EVADE_HAZARD.');
}

console.log('--- TEST 13: Render 9-arg drawImage (9 WebP) oraz tryb fallback fillRect + audyt GPU ---');
{
  setArena2VisualPropsForTest([], false);
  const makeMockImg = (w, h, src) => ({ naturalWidth: w, naturalHeight: h, width: w, height: h, complete: true, src });
  const mockAssets = {
    pipeP1H: makeMockImg(512, 56, 'assets/arena2/pipe_p1_h.webp'),
    pipeP1V: makeMockImg(56, 512, 'assets/arena2/pipe_p1_v.webp'),
    pipeP2H: makeMockImg(512, 48, 'assets/arena2/pipe_p2_h.webp'),
    pipeP2V: makeMockImg(48, 512, 'assets/arena2/pipe_p2_v.webp'),
    pipeFittings: makeMockImg(224, 232, 'assets/arena2/pipe_p1_fittings.webp'),
    tunnelClosedH: makeMockImg(512, 200, 'assets/arena2/tunnel_closed_h.webp'),
    tunnelClosedV: makeMockImg(200, 512, 'assets/arena2/tunnel_closed_v.webp'),
    tunnelElbows: makeMockImg(400, 400, 'assets/arena2/tunnel_elbows.webp'),
    tunnelCapsHoles: makeMockImg(512, 464, 'assets/arena2/tunnel_caps_holes.webp')
  };
  setArena2PipeAssetsForTest(mockAssets);
  const st = getArena2PipeAssetsStatus();
  for (const key of [
    'pipeP1HReady', 'pipeP1VReady', 'pipeP2HReady', 'pipeP2VReady',
    'pipeFittingsReady', 'tunnelClosedHReady',
    'tunnelClosedVReady', 'tunnelElbowsReady', 'tunnelCapsHolesReady'
  ]) {
    assert.strictEqual(st[key], true, `Status assetu ${key} musi byc true`);
  }

  const camWest = { x: 0, y: 0, zoom: 1, viewWidth: 1920, viewHeight: 1080 };
  const camEast = { x: 2080, y: 800, zoom: 1, viewWidth: 1920, viewHeight: 1080 };
  for (const [label, cam] of [['West', camWest], ['East', camEast]]) {
    const bgSpy = makeGpuSpy();
    arena2.drawBackground(bgSpy.ctx, cam);
    assert.strictEqual(bgSpy.counts.save, bgSpy.counts.restore);
    assert.strictEqual(bgSpy.counts.non9ArgDrawImage, 0, `${label} drawBackground: tylko 9-arg drawImage`);
    assert.ok(bgSpy.counts.drawImage > 20, `${label} drawBackground musi rysowac rury/zawory przez 9-arg drawImage`);
    assert.strictEqual(bgSpy.counts.clip + bgSpy.counts.createPattern + bgSpy.counts.createRadialGradient + bgSpy.counts.createLinearGradient + bgSpy.getBadGpu(), 0);

    const fgSpy = makeGpuSpy();
    arena2.draw(fgSpy.ctx, cam);
    assert.strictEqual(fgSpy.counts.save, fgSpy.counts.restore);
    assert.strictEqual(fgSpy.counts.non9ArgDrawImage, 0, `${label} drawForeground: tylko 9-arg drawImage`);
    assert.ok(fgSpy.counts.drawImage > 8, `${label} drawForeground musi rysowac tunele 200 px przez 9-arg drawImage`);
    assert.strictEqual(fgSpy.counts.clip + fgSpy.counts.createPattern + fgSpy.counts.createRadialGradient + fgSpy.counts.createLinearGradient + fgSpy.getBadGpu(), 0);
  }

  // Tryb fallback fillRect (np. przed zaladowaniem tekstur)
  setArena2PipeAssetsForTest(null);
  const stNull = getArena2PipeAssetsStatus();
  assert.strictEqual(stNull.pipeP1HReady, false);
  assert.strictEqual(stNull.tunnelCapsHolesReady, false);

  for (const [label, cam] of [['West', camWest], ['East', camEast]]) {
    const bgFb = makeGpuSpy();
    arena2.drawBackground(bgFb.ctx, cam);
    assert.strictEqual(bgFb.counts.save, bgFb.counts.restore);
    assert.strictEqual(bgFb.counts.non9ArgDrawImage, 0);
    assert.ok(bgFb.counts.fillRect > 30, `Fallback ${label} drawBackground musi rysowac przez fillRect`);
    assert.strictEqual(bgFb.counts.clip + bgFb.counts.createPattern + bgFb.counts.createRadialGradient + bgFb.counts.createLinearGradient + bgFb.getBadGpu(), 0);

    const fgFb = makeGpuSpy();
    arena2.draw(fgFb.ctx, cam);
    assert.strictEqual(fgFb.counts.save, fgFb.counts.restore);
    assert.strictEqual(fgFb.counts.drawImage, 0, `Fallback ${label} drawForeground nie wywoluje drawImage`);
    assert.ok(fgFb.counts.fillRect > 15, `Fallback ${label} drawForeground musi rysowac przez fillRect`);
    assert.strictEqual(fgFb.counts.clip + fgFb.counts.createPattern + fgFb.counts.createRadialGradient + fgFb.counts.createLinearGradient + fgFb.getBadGpu(), 0);
  }

  setArena2PipeAssetsForTest(mockAssets);
  setArena2VisualPropsForTest(null);
  ensureArena2PipeAssets();
  console.log('PASS: Render v8B (10 modulow WebP 9-arg drawImage + fallback fillRect) spelnia rygor mobilnego GPU.');
}

console.log('--- TEST 14: Pionowa rura PIPE_05_V1 blokuje ruch, a wlaz DW-H1 (160 px) przepuszcza do wnetrza ---');
{
  switchArena('arena-2');
  deathmatchState.matchPhase = 'ACTIVE';
  deathmatchState.countdownTimer = 0;

  const pWall = createPlayerInstance({ isIntro: false });
  pWall.x = 2170;
  pWall.y = 1480;
  pWall.vy = 0;
  pWall.onGround = false;
  for (let i = 0; i < 15; i++) {
    updatePlayer({ left: false, right: true, up: false, down: false }, null, 2400, null, null, pWall);
    checkPlayerPlatformLanding(pWall, 2400);
  }
  assert.ok(pWall.x + pWall.w <= 2205, `PIPE_05_V1 musi blokowac ruch poziomy (right=${(pWall.x + pWall.w).toFixed(1)})`);

  // Wlot przez gorny wlaz DW-H1 (pos=520..680, y=680) -> dno tunelu Y=864
  const pHatch = makePlayer(588, 630, { vy: 6.0, onGround: false, isJumping: true });
  for (let f = 0; f < 40; f++) {
    pHatch.y += pHatch.vy;
    pHatch.vy += 0.38;
    checkPlayerPlatformLanding(pHatch, 2400);
    if (pHatch.onGround) break;
  }
  assert.strictEqual(pHatch.onGround, true);
  assert.ok(Math.abs((pHatch.y + pHatch.h) - 864) <= 3, `Stopy w DW-H1 musza byc na 864 (jest ${(pHatch.y + pHatch.h).toFixed(1)})`);
  console.log('PASS: PIPE_05_V1 blokuje ruch, a wlaz DW-H1 przepuszcza do kanalu.');
}

console.log('--- TEST 17: Zamkniete kanaly w foreground + rentgen wylacznie dla lokalnego gracza ---');
{
  arena2.reset();
  setArena2VisualPropsForTest([], false);
  const localInW = makePlayer(460, 770, { isBot: false, isRemote: false, isJetpacking: true, aimAngle: 0.2, facing: 1 });
  const localInSW = makePlayer(620, 2210, { isBot: false, isRemote: false });
  const localInC = makePlayer(2760, 1760, { isBot: false, isRemote: false });
  const localInE = makePlayer(2100, 430, { isBot: false, isRemote: false });
  const outside = makePlayer(460, 680 - 72, { isBot: false, isRemote: false });
  const botInW = makePlayer(480, 770, { isBot: true, isRemote: false });
  const remoteInW = makePlayer(500, 770, { isBot: false, isRemote: true });
  const deadLocal = makePlayer(460, 770, { isBot: false, isRemote: false, isDead: true, hp: 0 });

  for (const p of [localInW, localInSW, localInC, localInE]) {
    assert.strictEqual(isEntityInsideArena2Tunnel(p), true);
    assert.strictEqual(shouldRenderTunnelXrayForEntity(p, p), true);
  }
  assert.strictEqual(shouldRenderTunnelXrayForEntity(outside, outside), false);
  assert.strictEqual(shouldRenderTunnelXrayForEntity(deadLocal, deadLocal), false);
  assert.strictEqual(shouldRenderTunnelXrayForEntity(botInW, localInW), false);
  assert.strictEqual(shouldRenderTunnelXrayForEntity(remoteInW, localInW), false);

  const cam = { x: 0, y: 200, zoom: 1, viewWidth: 1920, viewHeight: 1080 };
  const spyIn = makeGpuSpy();
  drawArena2Foreground(spyIn.ctx, cam, localInW);
  assert.strictEqual(spyIn.counts.save, spyIn.counts.restore);
  assert.ok(spyIn.counts.arc >= 2 && spyIn.counts.lineTo >= 4, 'Rentgen musi rysowac sylwetke IK');
  assert.strictEqual(spyIn.counts.clip + spyIn.counts.createPattern + spyIn.counts.createRadialGradient + spyIn.counts.createLinearGradient + spyIn.getBadGpu(), 0);

  const prevWinPlayer = globalThis.window.player;
  globalThis.window.player = outside;
  const spyOut = makeGpuSpy();
  arena2.draw(spyOut.ctx, cam);
  globalThis.window.player = prevWinPlayer;
  assert.strictEqual(spyOut.counts.arc, 0);
  assert.strictEqual(spyOut.counts.lineTo, 0);
  setArena2VisualPropsForTest(null);
  console.log('PASS: Wylaczny rentgen lokalnego gracza we wszystkich 4 sieciach kanalow + audyt GPU.');
}

console.log('--- TEST 20: Render ARENA2_VISUAL_PROPS (plan2/plan1/foreground), 9-arg drawImage, 0 rotate/clip, propEditor ---');
{
  const expectedIds = [
    'cu_pipe', 'cu_elbow', 'cu_tee',
    'st_pipe', 'st_elbow', 'st_tee',
    'weld_ring', 'cu_clamp', 'st_clamp', 'cu_flange',
    'cu_rupture_end', 'cu_breach_top', 'cu_breach_bot', 'st_rupture_end'
  ];
  assert.strictEqual(KITBASH_SPRITE_ORDER.length, 52, 'Katalog musi zawierac 52 moduly (22 bazowe + 9 wyrw/okien + 6 koncowek + 15 dekoracji)');
  for (const cid of expectedIds) {
    assert.ok(KITBASH_SPRITES[cid], `Brak nowego modulu ${cid}`);
  }
  assert.ok(ARENA2_VISUAL_PROPS.length >= 178, 'ARENA2_VISUAL_PROPS musi zawierac zapisane propy areny');
  for (const sid of KITBASH_SPRITE_ORDER) {
    assert.ok(KITBASH_SPRITES[sid], `Brak definicji ${sid}`);
    for (const rot of [0, 90, 180, 270]) {
      for (const fx of [false, true]) {
        const fr = getKitbashSpriteFrame(sid, rot, fx);
        assert.ok(fr && fr.sw > 0 && fr.sh > 0, `Brak pre-obroconej klatki ${sid} rot=${rot} fx=${fx}`);
      }
    }
  }

  const makeMockImg = (w, h, src) => ({ naturalWidth: w, naturalHeight: h, width: w, height: h, complete: true, src });
  setArena2PipeAssetsForTest({
    kitbashBasic: makeMockImg(2016, 1933, 'assets/arena2/kitbash_pipes_basic.webp'),
    kitbashDamaged: makeMockImg(1927, 1762, 'assets/arena2/kitbash_pipes_damaged.webp'),
    kitbashFittings: makeMockImg(1992, 463, 'assets/arena2/kitbash_pipes_fittings.webp')
  });
  const stKit = getArena2PipeAssetsStatus();
  assert.strictEqual(stKit.kitbashBasicReady, true);
  assert.strictEqual(stKit.kitbashDamagedReady, true);
  assert.strictEqual(stKit.kitbashFittingsReady, true);

  setArena2VisualPropsForTest([
    { id: 'st_p', name: 'Stal Prosta', sprite: 'st_pipe', layer: 'plan2', x: 100, y: 300, w: 332, h: 96, rot: 0, flipX: false },
    { id: 'st_c', name: 'Stal Obejma', sprite: 'st_clamp', layer: 'plan2', x: 380, y: 295, w: 94, h: 106, rot: 0, flipX: false },
    { id: 'cu_p', name: 'Miedz Prosta', sprite: 'cu_pipe', layer: 'plan1', x: 200, y: 440, w: 332, h: 96, rot: 0, flipX: false },
    { id: 'cu_e', name: 'Miedz Kolanko', sprite: 'cu_elbow', layer: 'plan1', x: 520, y: 440, w: 172, h: 157, rot: 90, flipX: true },
    { id: 'cu_t', name: 'Miedz Trojnik', sprite: 'cu_tee', layer: 'plan1', x: 680, y: 440, w: 332, h: 157, rot: 180, flipX: false },
    { id: 'cu_r', name: 'Miedz Peknieta', sprite: 'cu_rupture_end', layer: 'plan1', x: 300, y: 620, w: 336, h: 96, rot: 0, flipX: false },
    { id: 'cu_bt', name: 'Miedz Dziura Gora', sprite: 'cu_breach_top', layer: 'plan1', x: 660, y: 615, w: 335, h: 103, rot: 0, flipX: false },
    { id: 'cu_w', name: 'Spaw', sprite: 'weld_ring', layer: 'plan1', x: 500, y: 435, w: 42, h: 107, rot: 0, flipX: false },
    { id: 'fg_c', name: 'Miedz Flansza FG', sprite: 'cu_flange', layer: 'foreground', x: 250, y: 680, w: 67, h: 117, rot: 0, flipX: false },
    { id: 'fg_offscreen', name: 'FG Poza ekranem', sprite: 'st_rupture_end', layer: 'foreground', x: 3500, y: 2000, w: 336, h: 96, rot: 0, flipX: false }
  ], true);

  const camKit = { x: 0, y: 0, zoom: 1, viewWidth: 1920, viewHeight: 1080 };
  const bgKitSpy = makeGpuSpy();
  arena2.drawBackground(bgKitSpy.ctx, camKit);
  assert.strictEqual(bgKitSpy.counts.save, bgKitSpy.counts.restore);
  assert.strictEqual(bgKitSpy.counts.non9ArgDrawImage, 0);
  assert.strictEqual(bgKitSpy.counts.drawImage, 12, 'bg_turbine_rotor (1) + arena2_bg (1) + plan2 (2) + plan1 (6) + plan1 backSprite (2) musza rysowac dokladnie 12 obrazow');
  assert.strictEqual(bgKitSpy.counts.rotate, 1, 'Wylacznie 1 ctx.rotate() dla wirnika turbiny w tle');
  assert.strictEqual(bgKitSpy.counts.clip, 0, 'ZERO ctx.clip() przy rysowaniu tla i kitbash');
  assert.strictEqual(bgKitSpy.counts.createPattern + bgKitSpy.counts.createRadialGradient + bgKitSpy.counts.createLinearGradient + bgKitSpy.getBadGpu(), 0);

  const archKitSpy = makeGpuSpy();
  drawArena2Architecture(archKitSpy.ctx, camKit);
  assert.strictEqual(archKitSpy.counts.rotate, 0, 'ZERO ctx.rotate() przy rysowaniu kitbash w drawArena2Architecture');
  assert.strictEqual(archKitSpy.counts.clip, 0, 'ZERO ctx.clip() przy rysowaniu kitbash w drawArena2Architecture');

  const fgKitSpy = makeGpuSpy();
  arena2.draw(fgKitSpy.ctx, camKit);
  assert.strictEqual(fgKitSpy.counts.save, fgKitSpy.counts.restore);
  assert.strictEqual(fgKitSpy.counts.non9ArgDrawImage, 0);
  assert.strictEqual(fgKitSpy.counts.drawImage, 1, 'foreground (1 widoczny, 1 poza kamera pominiety przez culling)');
  assert.strictEqual(fgKitSpy.counts.rotate, 0, 'ZERO ctx.rotate() w foreground kitbash');
  assert.strictEqual(fgKitSpy.counts.clip, 0, 'ZERO ctx.clip() w foreground kitbash');
  assert.strictEqual(fgKitSpy.counts.createPattern + fgKitSpy.counts.createRadialGradient + fgKitSpy.counts.createLinearGradient + fgKitSpy.getBadGpu(), 0);

  // Test logiki propEditor (dodaj, nazwij, kopiuj, obroc 90 z zamiana w/h, odbij, warstwa, Z-order, cofnij/ponow, eksport)
  propEditorState.undoStack.length = 0;
  propEditorState.redoStack.length = 0;
  const added = addPropAtCameraCenter('cu_elbow');
  assert.ok(added && added.sprite === 'cu_elbow' && added.layer === 'plan1');
  setArena2VisualPropsForTest(null);
  const activePropsLive = getActiveArena2VisualProps();
  assert.ok(activePropsLive.includes(added), 'Podglad na zywo: getActiveArena2VisualProps() musi wskazywac ten sam obiekt co edytor przed puszczeniem palca');
  added.x += 12;
  assert.strictEqual(activePropsLive[activePropsLive.length - 1].x, added.x);
  assert.strictEqual(renameSelectedProp('Kolanko testowe'), true);
  assert.strictEqual(added.name, 'Kolanko testowe');
  const w0 = added.w;
  const h0 = added.h;
  assert.strictEqual(rotateSelectedProp90(), true);
  assert.strictEqual(added.rot, 90);
  assert.strictEqual(added.w, h0);
  assert.strictEqual(added.h, w0);
  assert.strictEqual(flipSelectedPropX(), true);
  assert.strictEqual(added.flipX, true);
  assert.strictEqual(cycleSelectedPropLayer(), true);
  assert.strictEqual(added.layer, 'foreground');
  const copy = duplicateSelectedProp();
  assert.ok(copy && copy.x === added.x + 24 && copy.y === added.y + 24);
  assert.strictEqual(shiftSelectedPropZ(-1), true);
  const exported = exportArena2VisualPropsCode([added, copy]);
  assert.ok(exported.startsWith('export const ARENA2_VISUAL_PROPS = ['));
  assert.ok(exported.includes('Kolanko testowe'));
  assert.strictEqual(deleteSelectedProp(), true);
  assert.strictEqual(undoPropEdit(), true);
  assert.strictEqual(redoPropEdit(), true);

  setArena2VisualPropsForTest(null);
  clearArena2KitbashDraft();
  propEditorState.undoStack.length = 0;
  propEditorState.redoStack.length = 0;
  console.log('PASS: Render ARENA2_VISUAL_PROPS (plan2/plan1/foreground), culling, GPU 0 rotate/clip oraz propEditor zaliczone.');
}

console.log('--- TEST 21: Dwuwarstwowe dziury w rurach tunelowych (FRONT + BACK) bez zmiany visualProps.js ---');
{
  const breachPairs = [
    ['cu_breach_top', 'cu_breach_top_back'],
    ['cu_breach_bot', 'cu_breach_bot_back'],
    ['cu_rupture_end', 'cu_rupture_end_back']
  ];
  for (const [frontId, backId] of breachPairs) {
    assert.strictEqual(KITBASH_SPRITES[frontId].backSprite, backId, `${frontId} musi miec backSprite=${backId}`);
    assert.ok(KITBASH_SPRITES[backId], `Brak definicji ${backId} w KITBASH_SPRITES`);
    assert.strictEqual(KITBASH_SPRITE_ORDER.includes(backId), false, `${backId} nie moze zasmiecac KITBASH_SPRITE_ORDER`);
    for (const rot of [0, 90, 180, 270]) {
      for (const fx of [false, true]) {
        const fr = getKitbashSpriteFrame(backId, rot, fx);
        assert.ok(fr && fr.sw > 0 && fr.sh > 0, `Brak klatki ${backId} rot=${rot} fx=${fx}`);
      }
    }
  }

  const makeMockImg = (w, h, src) => ({ naturalWidth: w, naturalHeight: h, width: w, height: h, complete: true, src });
  setArena2PipeAssetsForTest({
    kitbashBasic: makeMockImg(2016, 1933, 'assets/arena2/kitbash_pipes_basic.webp'),
    kitbashDamaged: makeMockImg(1927, 1762, 'assets/arena2/kitbash_pipes_damaged.webp'),
    kitbashFittings: makeMockImg(1992, 463, 'assets/arena2/kitbash_pipes_fittings.webp')
  });

  setArena2VisualPropsForTest([
    { id: 'fg_bt', name: 'FG Breach Top', sprite: 'cu_breach_top', layer: 'foreground', x: 300, y: 400, w: 472, h: 230, rot: 0, flipX: false },
    { id: 'fg_bb', name: 'FG Breach Bot', sprite: 'cu_breach_bot', layer: 'foreground', x: 800, y: 400, w: 483, h: 223, rot: 90, flipX: true },
    { id: 'fg_re', name: 'FG Rupture End', sprite: 'cu_rupture_end', layer: 'foreground', x: 1300, y: 400, w: 202, h: 205, rot: 180, flipX: false }
  ], true);

  const makeRecordingGpuSpy = () => {
    const spy = makeGpuSpy();
    const calls = [];
    const origDrawImage = spy.ctx.drawImage;
    spy.ctx.drawImage = (...args) => {
      origDrawImage(...args);
      calls.push(args);
    };
    return { ...spy, calls };
  };

  const camSplit = { x: 0, y: 0, zoom: 1, viewWidth: 1920, viewHeight: 1080 };
  const bgSpy = makeRecordingGpuSpy();
  arena2.drawBackground(bgSpy.ctx, camSplit);
  assert.strictEqual(bgSpy.counts.clip, 0, 'ZERO ctx.clip() w drawArena2Background');
  assert.strictEqual(bgSpy.counts.rotate, 1, 'Wylacznie 1 ctx.rotate() dla wirnika turbiny w drawArena2Background');
  assert.strictEqual(bgSpy.counts.non9ArgDrawImage, 0);
  assert.strictEqual(bgSpy.getBadGpu(), 0);

  const archSplitSpy = makeGpuSpy();
  drawArena2Architecture(archSplitSpy.ctx, camSplit);
  assert.strictEqual(archSplitSpy.counts.rotate, 0, 'ZERO ctx.rotate() w drawArena2Architecture');
  assert.strictEqual(archSplitSpy.counts.clip, 0, 'ZERO ctx.clip() w drawArena2Architecture');

  const expectedBackFrames = [
    getKitbashSpriteFrame('cu_breach_top_back', 0, false),
    getKitbashSpriteFrame('cu_breach_bot_back', 90, true),
    getKitbashSpriteFrame('cu_rupture_end_back', 180, false)
  ];
  const expectedFrontFrames = [
    getKitbashSpriteFrame('cu_breach_top', 0, false),
    getKitbashSpriteFrame('cu_breach_bot', 90, true),
    getKitbashSpriteFrame('cu_rupture_end', 180, false)
  ];

  for (const bf of expectedBackFrames) {
    assert.ok(
      bgSpy.calls.some(a => a[1] === bf.sx && a[2] === bf.sy && a[3] === bf.sw && a[4] === bf.sh),
      `drawArena2Architecture musi narysowac tylna klatke (${bf.sx},${bf.sy},${bf.sw},${bf.sh})`
    );
  }
  for (const ff of expectedFrontFrames) {
    assert.strictEqual(
      bgSpy.calls.some(a => a[1] === ff.sx && a[2] === ff.sy && a[3] === ff.sw && a[4] === ff.sh),
      false,
      `drawArena2Architecture nie moze rysowac przedniej klatki foreground (${ff.sx},${ff.sy})`
    );
  }

  const fgSpy = makeRecordingGpuSpy();
  arena2.draw(fgSpy.ctx, camSplit);
  assert.strictEqual(fgSpy.counts.clip, 0, 'ZERO ctx.clip() w drawArena2Foreground');
  assert.strictEqual(fgSpy.counts.rotate, 0, 'ZERO ctx.rotate() w drawArena2Foreground');
  assert.strictEqual(fgSpy.counts.non9ArgDrawImage, 0);
  assert.strictEqual(fgSpy.getBadGpu(), 0);
  assert.strictEqual(fgSpy.calls.length, 3, 'drawArena2Foreground musi narysowac dokladnie 3 przednie klatki');

  for (const ff of expectedFrontFrames) {
    assert.ok(
      fgSpy.calls.some(a => a[1] === ff.sx && a[2] === ff.sy && a[3] === ff.sw && a[4] === ff.sh),
      `drawArena2Foreground musi narysowac przednia klatke (${ff.sx},${ff.sy},${ff.sw},${ff.sh})`
    );
  }
  for (const bf of expectedBackFrames) {
    assert.strictEqual(
      fgSpy.calls.some(a => a[1] === bf.sx && a[2] === bf.sy && a[3] === bf.sw && a[4] === bf.sh),
      false,
      `drawArena2Foreground nie moze rysowac tylnej klatki (${bf.sx},${bf.sy})`
    );
  }

  setArena2VisualPropsForTest(null);
  console.log('PASS: Dwuwarstwowe dziury (BACK w architecture, FRONT w foreground, 0 clip/rotate) zaliczone.');
}

console.log('--- TEST 22: breachHoleNorm, brak termowizji w dziurach, zywa termowizja FLIR z IK i brak ramek airZones przy hideLegacy ---');
{
  for (const sid of ['cu_breach_top', 'cu_breach_bot', 'cu_rupture_end']) {
    const hn = KITBASH_SPRITES[sid].breachHoleNorm;
    assert.ok(hn && typeof hn.x === 'number' && typeof hn.y === 'number' && hn.w > 0 && hn.h > 0, `${sid} musi miec poprawny breachHoleNorm`);
  }

  // Sprawdzenie wylaczenia termowizji w dziurach dla roznych rot/flipX i wlaczenia w zakrytej rurze
  for (const rot of [0, 90, 180, 270]) {
    for (const flipX of [false, true]) {
      const w = (rot === 90 || rot === 270) ? 200 : 400;
      const h = (rot === 90 || rot === 270) ? 400 : 200;
      const propsHole = [{ id: 't_bh', sprite: 'cu_breach_top', layer: 'foreground', x: 1000, y: 1000, w, h, rot, flipX }];
      // Srodek otworu wyznaczony wzgledem rotacji
      const cx = rot === 0 ? 1200 : (rot === 180 ? 1200 : (rot === 90 ? 1150 : 1050));
      const cy = rot === 0 ? 1050 : (rot === 180 ? 1150 : (rot === 90 ? 1200 : 1200));
      assert.strictEqual(
        isPointOccludedByForegroundProps(cx, cy, propsHole),
        false,
        `Termowizja musi byc wylaczona w otworze dziury (rot=${rot}, flipX=${flipX})`
      );
    }
  }

  const propsPipe = [
    { id: 't_pipe', sprite: 'cu_pipe', layer: 'foreground', x: 1000, y: 1000, w: 400, h: 200, rot: 0, flipX: false },
    { id: 't_elb', sprite: 'cu_elbow', layer: 'foreground', x: 1400, y: 1000, w: 300, h: 300, rot: 0, flipX: false },
    { id: 't_weld', sprite: 'cu_weld_ring', layer: 'foreground', x: 440, y: 232, w: 16, h: 70, rot: 180, flipX: false }
  ];
  assert.strictEqual(isPointOccludedByForegroundProps(1200, 1100, propsPipe), true, 'Wewnatrz zakrytej cu_pipe termowizja musi byc wlaczona');
  assert.strictEqual(isPointOccludedByForegroundProps(1550, 1150, propsPipe), true, 'Wewnatrz zakrytego cu_elbow termowizja musi byc wlaczona');
  assert.strictEqual(isPointOccludedByForegroundProps(1420, 1280, propsPipe), false, 'Wewnatrz wkleslego naroznika cu_elbow termowizja musi byc wylaczona');
  assert.strictEqual(isPointOccludedByForegroundProps(1685, 1015, propsPipe), false, 'Poza zewnetrznym lukiem cu_elbow termowizja musi byc wylaczona');
  assert.strictEqual(isPointOccludedByForegroundProps(448, 267, propsPipe), false, 'Na samym pierścieniu spawu cu_weld_ring termowizja musi byc wylaczona');

  // Sprawdzenie stref wnetrza nowych kolizji tuneli (proste + zakrzywione kolanka Beziera)
  assert.strictEqual(isPointInsideArena2TunnelCollisionInterior(400, 780), true, 'Wewnatrz prostego DW-H1 termowizja jest dozwolona');
  assert.strictEqual(isPointInsideArena2TunnelCollisionInterior(1020, 810), true, 'Wewnatrz zakrzywionego kolanka DW-E1 termowizja jest dozwolona');
  assert.strictEqual(isPointInsideArena2TunnelCollisionInterior(2640, 480), true, 'Wewnatrz zakrzywionego kolanka DE-E1 termowizja jest dozwolona');
  assert.strictEqual(isPointInsideArena2TunnelCollisionInterior(400, 645), false, 'Na dachu DW-H1 termowizja musi byc wylaczona');
  assert.strictEqual(isPointInsideArena2TunnelCollisionInterior(890, 920), false, 'W pustym wkleslym narozniku pod DW-E1 termowizja musi byc wylaczona');
  assert.strictEqual(isPointInsideArena2TunnelCollisionInterior(1135, 700), false, 'Poza zewnetrznym lukiem DW-E1 termowizja musi byc wylaczona');
  assert.strictEqual(isPointInsideArena2TunnelCollisionInterior(2500, 580), false, 'W pustym wkleslym narozniku pod DE-E1 termowizja musi byc wylaczona');
  assert.strictEqual(isPointInsideArena2TunnelCollisionInterior(2740, 380), false, 'Poza zewnetrznym lukiem DE-E1 termowizja musi byc wylaczona');

  // Zywa biala termowizja White-Hot z IK (lp.pose + brak broni w spoczynku + rozblysk przy strzale) + rygor GPU
  const makeColorSpy = () => {
    const spy = makeGpuSpy();
    const colors = new Set();
    const wrapped = new Proxy(spy.ctx, {
      set(t, p, v) {
        if ((p === 'fillStyle' || p === 'strokeStyle') && typeof v === 'string') colors.add(v.toLowerCase());
        t[p] = v;
        return true;
      }
    });
    return { ctx: wrapped, counts: spy.counts, getBadGpu: spy.getBadGpu, colors };
  };

  const idlePosePlayer = makePlayer(1180, 1060, {
    isBot: false,
    isRemote: false,
    facing: 1,
    aimAngle: -0.2,
    isJetpacking: false,
    muzzleFlashTimer: 0,
    pose: {
      initialized: true,
      torsoTilt: 0.22,
      footFrontX: 1204,
      footFrontY: 1128,
      footBackX: 1178,
      footBackY: 1132,
      armFrontSwing: 0.6,
      armFrontElbow: 0.5,
      armBackSwing: -0.3,
      armBackElbow: 0.4
    }
  });
  const thIdleSpy = makeColorSpy();
  drawLocalPlayerThermalVision(thIdleSpy.ctx, idlePosePlayer, 0.9);
  assert.strictEqual(thIdleSpy.counts.save, thIdleSpy.counts.restore);
  assert.strictEqual(thIdleSpy.counts.rotate, 0, 'ZERO ctx.rotate() w termowizji White-Hot');
  assert.strictEqual(thIdleSpy.counts.clip, 0, 'ZERO ctx.clip() w termowizji White-Hot');
  assert.strictEqual(thIdleSpy.counts.fillRect + thIdleSpy.counts.strokeRect, 0, 'ZERO rysowania broni (fillRect/strokeRect) w spoczynku');
  assert.strictEqual(thIdleSpy.counts.createLinearGradient + thIdleSpy.counts.createRadialGradient + thIdleSpy.counts.createPattern + thIdleSpy.getBadGpu(), 0);
  assert.ok(thIdleSpy.counts.lineTo >= 12 && thIdleSpy.counts.arc >= 3, 'White-Hot musi rysowac 3 warstwy IK i glowe');
  for (const col of ['#6d28d9', '#f97316', '#fef08a']) {
    assert.strictEqual(thIdleSpy.colors.has(col), false, `Paleta White-Hot nie moze uzywac koloru ${col}`);
  }
  assert.ok(thIdleSpy.colors.has('#ffffff') && thIdleSpy.colors.has('#e2e8f0'), 'Paleta musi uzywac wylacznie odcieni bieli');

  const firingPosePlayer = { ...idlePosePlayer, muzzleFlashTimer: 3, isJetpacking: true, raptorFlight: { jukeTimer: 5, nozzleAngleOffset: 0.35 } };
  const thFireSpy = makeColorSpy();
  drawLocalPlayerThermalVision(thFireSpy.ctx, firingPosePlayer, 0.9);
  assert.strictEqual(thFireSpy.counts.fillRect + thFireSpy.counts.strokeRect, 0, 'Rozblysk strzalu bez fillRect/strokeRect');
  assert.ok(thFireSpy.counts.arc > thIdleSpy.counts.arc && thFireSpy.counts.lineTo > thIdleSpy.counts.lineTo, 'Przy muzzleFlashTimer > 0 i jetpacku rosnie liczba operacji rysowania');

  // Brak starych ramek strokeRect stref powietrza przy hideLegacy === true
  setArena2VisualPropsForTest([], true);
  const camAirHide = { x: 0, y: 0, zoom: 1, viewWidth: 4000, viewHeight: 2400 };
  const airHideSpy = makeGpuSpy();
  drawArena2Foreground(airHideSpy.ctx, camAirHide, null);
  assert.strictEqual(airHideSpy.counts.strokeRect, 0, 'Przy hideLegacy=true i zaworach OFF nie wolno rysowac starych ramek strokeRect');
  setArena2VisualPropsForTest(null);

  console.log('PASS: breachHoleNorm, wylaczanie w dziurach, zywa termowizja FLIR z IK oraz brak ramek airZones zaliczone.');
}

console.log('--- TEST 23: Plynny przejazd prosta <-> luk kolanka oraz micro step-up (<=12px) vs sciana/COVER ---');
{
  switchArena('arena-2');
  deathmatchState.matchPhase = 'ACTIVE';
  deathmatchState.countdownTimer = 0;

  // 23A. Przejazd z TUNNEL_DW_H1_BOT (y=864) na luk custom_arc_2 (X=826) z vx = 4.0
  const pSeam1 = createPlayerInstance({ isIntro: false });
  pSeam1.x = 770;
  pSeam1.y = 864 - pSeam1.h;
  pSeam1.vx = 4.0;
  pSeam1.onGround = true;
  pSeam1.currentGroundY = 864;
  pSeam1.currentPlatform = ARENA_PLATFORMS.find(pl => pl.id === 'TUNNEL_DW_H1_BOT');
  for (let i = 0; i < 20; i++) {
    pSeam1.vx = 4.0;
    pSeam1.x += pSeam1.vx;
    checkPlayerPlatformLanding(pSeam1, 2400);
    assert.ok(pSeam1.vx > 0, `Na styku TUNNEL_DW_H1_BOT <-> custom_arc_2 gracz nie moze sie zatrzymac (krok ${i}, x=${pSeam1.x})`);
  }
  assert.ok(pSeam1.x > 840, `Gracz powinien przejsc plynnie przez styk na custom_arc_2 (x=${pSeam1.x.toFixed(1)})`);

  // 23B. Przejazd z custom_arc_10 na prosta podloge TUNNEL_DW_H2_BOT (X=1322, y=1784) z vx = 4.0
  const pSeam2 = createPlayerInstance({ isIntro: false });
  pSeam2.x = 1270;
  pSeam2.y = 1784 - pSeam2.h;
  pSeam2.vx = 4.0;
  pSeam2.onGround = true;
  pSeam2.currentGroundY = 1784;
  pSeam2.currentPlatform = ARENA_PLATFORMS.find(pl => pl.id === 'custom_arc_10');
  for (let i = 0; i < 20; i++) {
    pSeam2.vx = 4.0;
    pSeam2.x += pSeam2.vx;
    checkPlayerPlatformLanding(pSeam2, 2400);
    assert.ok(pSeam2.vx > 0, `Na styku custom_arc_10 <-> TUNNEL_DW_H2_BOT gracz nie moze sie zatrzymac (krok ${i}, x=${pSeam2.x})`);
  }
  assert.ok(pSeam2.x > 1345, `Gracz powinien przejsc plynnie ze styku na TUNNEL_DW_H2_BOT (x=${pSeam2.x.toFixed(1)})`);

  // 23C. Micro step-up (8 px <= 12 px) na tymczasowym schodku na FLOOR (y=2327 -> 2319)
  const tempStep = {
    id: '_TEMP_MICRO_STEP_8PX',
    x: 1550, y: 2319, w: 80, h: 16, width: 80, height: 16, thickness: 16,
    solid: true, isPlatform: true, isGround: true, isWall: false,
    oneWay: false, blocksMovement: true, blocksBullets: true, blocksCeiling: true, isCover: false, intact: true
  };
  ARENA_PLATFORMS.push(tempStep);
  try {
    const pStep = createPlayerInstance({ isIntro: false });
    pStep.x = 1520;
    pStep.y = 2327 - pStep.h;
    pStep.vx = 4.0;
    pStep.onGround = true;
    pStep.currentGroundY = 2327;
    pStep.currentPlatform = ARENA_PLATFORMS.find(pl => pl.id === 'FLOOR');
    for (let i = 0; i < 12; i++) {
      pStep.vx = 4.0;
      pStep.x += pStep.vx;
      checkPlayerPlatformLanding(pStep, 2400);
      assert.ok(pStep.vx > 0, `Micro step-up 8px nie moze zerowac vx (krok ${i})`);
    }
    assert.ok(pStep.x > 1560 && Math.abs((pStep.y + pStep.h) - 2319) <= 1, `Gracz musi wejsc na schodek 8px (x=${pStep.x}, feet=${pStep.y + pStep.h})`);
  } finally {
    const idx = ARENA_PLATFORMS.indexOf(tempStep);
    if (idx !== -1) ARENA_PLATFORMS.splice(idx, 1);
  }

  // 23D. Pelna pionowa sciana (>20px: PIPE_05_V1) oraz rura PIPE_02_H2 nadal zatrzymuja ruch poziomy
  const pWallStop = createPlayerInstance({ isIntro: false });
  pWallStop.x = 2170;
  pWallStop.y = 1480;
  pWallStop.onGround = true;
  pWallStop.currentGroundY = 1480 + pWallStop.h;
  for (let i = 0; i < 10; i++) {
    pWallStop.vx = 4.0;
    pWallStop.x += pWallStop.vx;
    checkPlayerPlatformLanding(pWallStop, 2400);
  }
  assert.ok(pWallStop.x + pWallStop.w <= 2204, 'Pionowa rura PIPE_05_V1 musi zatrzymac gracza');
  assert.strictEqual(pWallStop.vx, 0, 'Na pionowej scianie PIPE_05_V1 vx musi zostac wyzerowane');

  const pipeBlock = ARENA_PLATFORMS.find(pl => pl.id === 'PIPE_02_H2');
  assert.ok(pipeBlock, 'PIPE_02_H2 musi istniec jako solidna przeszkoda');
  const pCoverStop = createPlayerInstance({ isIntro: false });
  pCoverStop.x = pipeBlock.x - pCoverStop.w - 6;
  pCoverStop.y = (pipeBlock.y + pipeBlock.h) - pCoverStop.h;
  pCoverStop.onGround = true;
  pCoverStop.currentGroundY = pipeBlock.y + pipeBlock.h;
  for (let i = 0; i < 8; i++) {
    pCoverStop.vx = 4.0;
    pCoverStop.x += pCoverStop.vx;
    checkPlayerPlatformLanding(pCoverStop, 2400);
  }
  assert.ok(pCoverStop.x + pCoverStop.w <= pipeBlock.x + 1, 'Przeszkoda PIPE_02_H2 musi zatrzymac gracza');
  assert.strictEqual(pCoverStop.vx, 0, 'Na przeszkodzie PIPE_02_H2 vx musi zostac wyzerowane');

  console.log('PASS: Plynny przejazd przez styki prosta <-> luk, micro step-up (8px) oraz twarda blokada na scianie/COVER.');
}

console.log('--- TEST 24 (Test A): Zero niewidzialnej polki AABB na wkleslych kolankach (S-kolanko custom_arc_24 + prop_17) ---');
{
  switchArena('arena-2');
  const sElbowArc = ARENA_PLATFORMS.find(pl => pl && pl.id === 'custom_arc_24');
  assert.ok(sElbowArc && sElbowArc.isClosedPolygon, 'custom_arc_24 musi istniec jako zamkniety wielokat');

  // Umiesc gracza w pustym wkleslym narozniku AABB dolnego luku S-kolanka (nad plat.y=640, gdzie realny luk jest ~Y=901)
  const pGhost = makePlayer(2740, sElbowArc.y - 90, { vy: 5.0, isJumping: true, onGround: false });
  let crossedAabbTopInAir = false;
  for (let f = 0; f < 50; f++) {
    pGhost.vy = Math.min(12, pGhost.vy + 0.38);
    pGhost.y += pGhost.vy;
    checkPlayerPlatformLanding(pGhost, 2400);
    const feetY = pGhost.y + pGhost.h;
    if (feetY > sElbowArc.y + 40 && !pGhost.onGround) {
      crossedAabbTopInAir = true;
    }
    if (pGhost.onGround) {
      assert.ok(
        feetY > sElbowArc.y + 180,
        `Gracz NIE moze stanac na niewidzialnej polce AABB (plat.y=${sElbowArc.y}), wyladowal na feetY=${feetY.toFixed(1)}`
      );
      break;
    }
  }
  assert.strictEqual(crossedAabbTopInAir, true, 'Gracz musi swobodnie przeleciec przez poziom plat.y w pustym powietrzu');
  assert.strictEqual(pGhost.onGround, true, 'Gracz musi ostatecznie wyladowac na prawdziwej dolnej krzywiznie custom_arc_24');
  assert.strictEqual(pGhost.currentPlatform?.id, 'custom_arc_24');
  assert.ok(Math.abs((pGhost.y + pGhost.h) - 901) <= 15, `Ladowanie musi nastapic na prawdziwej krzywiznie ~901 (feetY=${(pGhost.y + pGhost.h).toFixed(1)})`);

  // getPlatformSurfaceY dla zamknietego wielokata nie moze zwracac plat.y (640) w pustym narozniku
  const surfAt2752 = getPlatformSurfaceY(sElbowArc, 2752, 2400);
  assert.ok(typeof surfAt2752 === 'number' && surfAt2752 > sElbowArc.y + 180, `getPlatformSurfaceY musi zwracac realna krawedz (~901), nie plat.y (${surfAt2752})`);
  const surfAtEmptyWall = getPlatformSurfaceY(sElbowArc, 2600, 2400);
  assert.strictEqual(surfAtEmptyWall, null, 'Na stromej pionowej scianie luku (brak krawedzi walkable) getPlatformSurfaceY musi zwrocic null');

  console.log('PASS: Zero niewidzialnej polki AABB na S-kolanku custom_arc_24 i poprawne getPlatformSurfaceY dla wielokatow.');
}

console.log('--- TEST 25 (Test B): Audyt nawijania/walkable 38 wielokatow oraz zero wpadania/klinowania w kolanku prop_17 ---');
{
  switchArena('arena-2');
  const segIntersect = (a, b, c, d) => {
    const ccw = (p1, p2, p3) => (p3.y - p1.y) * (p2.x - p1.x) > (p2.y - p1.y) * (p3.x - p1.x);
    return (ccw(a, c, d) !== ccw(b, c, d)) && (ccw(a, b, c) !== ccw(a, b, d));
  };

  const floorPl = ARENA_PLATFORMS.find(pl => pl && pl.id === 'FLOOR');
  assert.ok(floorPl && floorPl.x === 0 && floorPl.y === 2327 && floorPl.w === 4000 && floorPl.h === 80, 'FLOOR musi miec x=0, y=2327, w=4000, h=80');

  // 25A. Audyt wszystkich 59 zamknietych wielokatow: CW (area2 < 0), 0 samoprzeciec, 0 duplikatow, kazda krawedz walkable na gornej stronie bryly
  const closedPolys = ARENA_PLATFORMS.filter(pl => pl && pl.isClosedPolygon && Array.isArray(pl.polygon));
  assert.strictEqual(closedPolys.length, 59, 'Arena 2 musi miec 59 zamknietych wielokatow');
  for (const pl of closedPolys) {
    const poly = pl.polygon;
    const n = poly.length;
    assert.ok(getPolygonSignedArea2(poly) < 0, `${pl.id} musi miec nawijanie CW (area2 < 0)`);
    let walkableCount = 0;
    for (let i = 0; i < n; i++) {
      const a = poly[i];
      const b = poly[(i + 1) % n];
      assert.strictEqual(a.x === b.x && a.y === b.y, false, `${pl.id} nie moze miec zdublowanych wierzcholkow (#${i})`);
      for (let j = i + 2; j < n; j++) {
        if (i === 0 && j === n - 1) continue;
        assert.strictEqual(segIntersect(poly[i], poly[(i + 1) % n], poly[j], poly[(j + 1) % n]), false, `${pl.id} nie moze miec samoprzeciec (${i} vs ${j})`);
      }
      if (isPolygonEdgeWalkable(poly, i)) {
        walkableCount++;
        const a = poly[i];
        const b = poly[(i + 1) % n];
        const mx = (a.x + b.x) * 0.5;
        const my = (a.y + b.y) * 0.5;
        const span = getPolygonVerticalSpanAtX(poly, mx);
        assert.strictEqual(pointInPolygon(mx, my - 2, poly), false, `${pl.id} krawedz walkable #${i} musi miec puste powietrze nad soba`);
        assert.strictEqual(pointInPolygon(mx, my + 2, poly), true, `${pl.id} krawedz walkable #${i} musi miec bryle pod soba`);
        assert.ok(span && my < span.maxY - 1, `${pl.id} krawedz walkable #${i} musi miec mniejsze Y (${my.toFixed(1)}) niz dolna krawedz (${span?.maxY?.toFixed(1)})`);
      }
    }
    assert.ok(walkableCount >= 1, `${pl.id} musi miec co najmniej 1 chodzona gorna krawedz`);
  }

  const arc19 = ARENA_PLATFORMS.find(pl => pl && pl.id === 'custom_arc_19');
  const arc20 = ARENA_PLATFORMS.find(pl => pl && pl.id === 'custom_arc_20');

  // 25B. Bot CHIEF ENFORCER (w=30, h=72) spadajacy z gory na kolanko prop_17
  for (const dropX of [1525, 1540, 1555]) {
    const botDrop = makePlayer(dropX, 450, { w: 30, h: 72, vy: 6.0, isJumping: true, onGround: false });
    for (let f = 0; f < 45; f++) {
      botDrop.vy = Math.min(14, botDrop.vy + 0.38);
      botDrop.y += botDrop.vy;
      checkPlayerPlatformLanding(botDrop, 2400);
    }
    const cx = botDrop.x + botDrop.w * 0.5;
    const cy = botDrop.y + botDrop.h * 0.5;
    assert.strictEqual(pointInPolygon(cx, cy, arc19.polygon), false, `Spadajacy Enforcer (dropX=${dropX}) nie moze utknac w custom_arc_19`);
    assert.strictEqual(pointInPolygon(cx, cy, arc20.polygon), false, `Spadajacy Enforcer (dropX=${dropX}) nie moze utknac w custom_arc_20`);
    assert.ok(botDrop.y + botDrop.h <= 584, `Enforcer nad prop_17 (dropX=${dropX}) musi stanac na gornej rurze (<=584), nie wpasc do srodka (feetY=${(botDrop.y + botDrop.h).toFixed(1)})`);
  }

  // 25C. Bot Enforcer uderzajacy z boku (z lewej i z prawej) w kolanko prop_17
  const botLeft = makePlayer(1445, 540, { w: 30, h: 72, vx: 8.0, vy: 0, onGround: false });
  for (let f = 0; f < 16; f++) {
    botLeft.vx = 8.0;
    botLeft.x += botLeft.vx;
    checkPlayerPlatformLanding(botLeft, 2400);
    const lcx = botLeft.x + botLeft.w * 0.5;
    const lcy = botLeft.y + botLeft.h * 0.5;
    assert.strictEqual(pointInPolygon(lcx, lcy, arc19.polygon), false, `Uderzenie z lewej (krok ${f}) nie moze wepchnac bota do wnetrza prop_17`);
  }
  assert.ok(botLeft.x + botLeft.w <= 1492, `Kolanko prop_17 musi zatrzymac bota z lewej (right=${(botLeft.x + botLeft.w).toFixed(1)})`);

  const botRight = makePlayer(1560, 581 - 72, { w: 30, h: 72, vx: -8.0, vy: 0, onGround: true, currentGroundY: 581, currentPlatform: ARENA_PLATFORMS.find(pl => pl.id === 'PIPE_01_H3') });
  for (let f = 0; f < 16; f++) {
    botRight.vx = -8.0;
    botRight.x += botRight.vx;
    checkPlayerPlatformLanding(botRight, 2400);
    const rcx = botRight.x + botRight.w * 0.5;
    const rcy = botRight.y + botRight.h * 0.5;
    assert.strictEqual(pointInPolygon(rcx, rcy, arc19.polygon), false, `Uderzenie z prawej (krok ${f}) nie moze wepchnac bota do wnetrza prop_17`);
    assert.strictEqual(pointInPolygon(rcx, rcy, arc20.polygon), false, `Uderzenie z prawej (krok ${f}) nie moze wepchnac bota w custom_arc_20`);
  }
  assert.ok(botRight.x >= 1532, `Uderzenie z prawej nie moze przerzucic bota przez scianke do wnetrza rury (x=${botRight.x.toFixed(1)})`);

  // 25D. Awaryjne wypchniecie, gdy srodek bota zostanie umieszczony bezposrednio wewnatrz SOLID wielokata (prop_17)
  const botInside = makePlayer(1515 - 15, 580 - 36, { w: 30, h: 72, vx: 0, vy: 0, onGround: false });
  assert.strictEqual(pointInPolygon(botInside.x + botInside.w * 0.5, botInside.y + botInside.h * 0.5, arc19.polygon), true, 'Punkt startowy testu awaryjnego musi lezec wewnatrz bryly prop_17');
  checkPlayerPlatformLanding(botInside, 2400);
  const icx = botInside.x + botInside.w * 0.5;
  const icy = botInside.y + botInside.h * 0.5;
  assert.strictEqual(pointInPolygon(icx, icy, arc19.polygon), false, 'Po 1 kroku fizyki bot musi zostac natychmiast wypchniety na zewnatrz custom_arc_19');
  assert.strictEqual(pointInPolygon(icx, icy, arc20.polygon), false, 'Po 1 kroku fizyki bot nie moze utknac w custom_arc_20');

  console.log('PASS: Audyt 38 wielokatow CW/walkable, zero wpadania w prop_17 (gora/boki) oraz awaryjne wypchniecie z wnetrza SOLID zaliczone.');
}

console.log('--- TEST 26: Wirnik turbiny bg_turbine_rotor.webp oraz modul zycia tla ambientLife.js (300+ klatek, 0 NaN, 0 clip/filter/shadowBlur) ---');
{
  const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
  const rotorPath = path.join(repoRoot, 'assets', 'arena2', 'bg_turbine_rotor.webp');
  assert.strictEqual(fs.existsSync(rotorPath), true, 'Plik assets/arena2/bg_turbine_rotor.webp musi istniec');
  const rotorBuf = fs.readFileSync(rotorPath);
  assert.ok(rotorBuf.length > 1024, 'bg_turbine_rotor.webp musi byc niepustym obrazem');
  assert.strictEqual(rotorBuf.toString('ascii', 0, 4), 'RIFF', 'bg_turbine_rotor.webp musi miec naglowek RIFF');
  assert.strictEqual(rotorBuf.toString('ascii', 8, 12), 'WEBP', 'bg_turbine_rotor.webp musi miec sygnature WEBP');

  const bgPath = path.join(repoRoot, 'assets', 'arena2_bg.webp');
  const bgBuf = fs.readFileSync(bgPath);
  assert.strictEqual(bgBuf.toString('ascii', 0, 4), 'RIFF', 'arena2_bg.webp musi miec naglowek RIFF');
  assert.strictEqual(bgBuf.toString('ascii', 8, 12), 'WEBP', 'arena2_bg.webp musi miec sygnature WEBP');

  resetArena2AmbientLife();
  const angle0 = getArena2TurbineAngle();
  for (let i = 0; i < 300; i++) {
    updateArena2AmbientLife(0.016);
  }
  const angle300 = getArena2TurbineAngle();
  assert.ok(Number.isFinite(angle300) && angle300 > angle0, `Kat turbiny musi rosnac deterministycznie (${angle0} -> ${angle300})`);

  let nanCount = 0;
  const checkArgs = (args) => {
    for (let i = 0; i < args.length; i++) {
      if (typeof args[i] === 'number' && !Number.isFinite(args[i])) nanCount++;
    }
  };
  const spy = makeGpuSpy();
  const checkedCtx = new Proxy(spy.ctx, {
    get(t, p) {
      const val = t[p];
      if (typeof val === 'function') {
        return (...args) => {
          checkArgs(args);
          return val.apply(t, args);
        };
      }
      return val;
    },
    set(t, p, v) {
      if (typeof v === 'number' && !Number.isFinite(v)) nanCount++;
      t[p] = v;
      return true;
    }
  });

  const bgRect = { x: -120, y: -60, w: 2240, h: 1344 };
  drawArena2AmbientLife(checkedCtx, bgRect);

  // Dalsza symulacja 1600 klatek (~25.6 s), aby uruchomic buchy pary, krople i szczura w tle
  for (let i = 0; i < 1600; i++) {
    updateArena2AmbientLife(0.016);
    if ((i % 40) === 0) {
      drawArena2AmbientLife(checkedCtx, bgRect);
    }
  }

  assert.strictEqual(nanCount, 0, 'ambientLife.js nie moze generowac zadnych wartosci NaN/Infinity');
  assert.strictEqual(spy.counts.save, spy.counts.restore, 'save/restore w ambientLife.js musza sie bilansowac');
  assert.strictEqual(spy.counts.clip, 0, 'ZERO ctx.clip() w ambientLife.js');
  assert.strictEqual(spy.counts.rotate, 0, 'ZERO ctx.rotate() w ambientLife.js');
  assert.strictEqual(spy.counts.createLinearGradient + spy.counts.createRadialGradient + spy.counts.createPattern + spy.getBadGpu(), 0, 'ZERO gradientow/filter/shadowBlur/gCO w ambientLife.js');
  assert.ok(spy.counts.arc > 20 && spy.counts.lineTo > 20, 'ambientLife.js musi aktywnie renderowac czasteczki, smugi i zawirowania');

  console.log('PASS: bg_turbine_rotor.webp oraz ambientLife.js (300+1600 klatek, 0 NaN, 0 clip/filter/shadowBlur) zaliczone.');
}

console.log('--- TEST 27: Regresja v8R — Molotow na kolanku custom_arc_24 i mufie custom_arc_1 wygasa do 0 (0 wiecznego ognia, 0 NaN) ---');
{
  const arc24 = ARENA_PLATFORMS.find(p => p && p.id === 'custom_arc_24');
  const arc1 = ARENA_PLATFORMS.find(p => p && p.id === 'custom_arc_1');
  assert.ok(arc24 && arc24.isClosedPolygon, 'custom_arc_24 musi istniec jako isClosedPolygon');
  assert.ok(arc1 && arc1.isClosedPolygon, 'custom_arc_1 musi istniec jako isClosedPolygon');

  // 27A. Rzut MolotovCocktail prosto na gorna krawedz custom_arc_24
  clearFlamethrowerState();
  const shooter = makePlayer(2660, 620, { id: 'mol_tester', team: 'P1', facing: 1 });
  const mol = new MolotovCocktail(shooter, 2780, 860, 0.85, 2720, 740);
  let peakFires24 = 0;
  let nanFireFields = 0;
  for (let f = 0; f < 960; f++) {
    if (!mol.detonated) {
      mol.update(2400, ARENA_PLATFORMS, [], [shooter], null);
    }
    updateFlamethrower(2400, ARENA_PLATFORMS, [], [shooter], null);
    if (activeSurfaceFires.length > peakFires24) peakFires24 = activeSurfaceFires.length;
    for (let i = 0; i < activeSurfaceFires.length; i++) {
      const sf = activeSurfaceFires[i];
      if (!Number.isFinite(sf.life) || !Number.isFinite(sf.maxLife) || !Number.isFinite(sf.x) || !Number.isFinite(sf.y) || !Number.isFinite(sf.width) || !Number.isFinite(sf.intensity)) {
        nanFireFields++;
      }
    }
  }
  assert.strictEqual(mol.detonated, true, 'Molotow rzucony na custom_arc_24 musi sie rozbic');
  assert.ok(peakFires24 > 0, `Po rozbiciu Molotowa na custom_arc_24 musi powstac ogien (peak=${peakFires24})`);
  assert.strictEqual(nanFireFields, 0, 'Zaden obiekt SurfaceFire nie moze miec pol NaN/Infinity');
  assert.strictEqual(activeSurfaceFires.length, 0, `Po 15 s ogien na custom_arc_24 musi zgasnac do 0 (zostalo ${activeSurfaceFires.length})`);
  assert.strictEqual(activeFuelGlobs.length, 0, `Po 15 s krople paliwa musza zgasnac do 0 (zostalo ${activeFuelGlobs.length})`);

  // 27B. Bezposrednia detonacja przy mufie/krawedzi rury (custom_arc_1 — dawna petla odnawiania +45 co 6 klatek)
  clearFlamethrowerState();
  const a1p0 = arc1.polygon[2];
  const a1p1 = arc1.polygon[3];
  detonateMolotovExplosion((a1p0.x + a1p1.x) * 0.5, (a1p0.y + a1p1.y) * 0.5 - 4, 140, shooter, 2400, ARENA_PLATFORMS, [], [shooter], null, { nx: 0, ny: -1 }, 3, 4);
  let peakFires1 = activeSurfaceFires.length;
  for (let f = 0; f < 960; f++) {
    updateFlamethrower(2400, ARENA_PLATFORMS, [], [shooter], null);
    if (activeSurfaceFires.length > peakFires1) peakFires1 = activeSurfaceFires.length;
  }
  assert.ok(peakFires1 > 0, 'Detonacja przy mufie custom_arc_1 musi wygenerowac ogien');
  assert.strictEqual(activeSurfaceFires.length, 0, `Po 15 s ogien przy mufie custom_arc_1 musi zgasnac do 0 (zostalo ${activeSurfaceFires.length})`);
  assert.strictEqual(activeFuelGlobs.length, 0, `Po 15 s krople przy mufie custom_arc_1 musza zgasnac do 0 (zostalo ${activeFuelGlobs.length})`);

  console.log(`PASS: Molotow na custom_arc_24 (peak=${peakFires24}) i custom_arc_1 (peak=${peakFires1}) wygasa czysto do 0 w nominalnym czasie.`);
}

console.log('--- TEST 28: Regresja v8R — brak poziomego pasma kontrastu fillRect w tle Areny 2 (~28-30% ekranu) ---');
{
  const W = 1920;
  const H = 1080;
  const bgSpy = makeGpuSpy();
  const screenBandRects = [];
  let inWorldTransform = false;
  let saveDepth = 0;
  let worldDepth = -1;
  const rawFillRect = bgSpy.ctx.fillRect.bind(bgSpy.ctx);
  const rawSave = bgSpy.ctx.save.bind(bgSpy.ctx);
  const rawRestore = bgSpy.ctx.restore.bind(bgSpy.ctx);
  const rawScale = bgSpy.ctx.scale.bind(bgSpy.ctx);

  const auditedCtx = new Proxy(bgSpy.ctx, {
    get(t, p) {
      if (p === 'save') {
        return () => { saveDepth++; rawSave(); };
      }
      if (p === 'restore') {
        return () => {
          if (inWorldTransform && saveDepth === worldDepth) {
            inWorldTransform = false;
            worldDepth = -1;
          }
          saveDepth--;
          rawRestore();
        };
      }
      if (p === 'scale') {
        return (sx, sy) => {
          if (!inWorldTransform) {
            inWorldTransform = true;
            worldDepth = saveDepth;
          }
          rawScale(sx, sy);
        };
      }
      if (p === 'fillRect') {
        return (x, y, w, h) => {
          if (!inWorldTransform && w >= W * 0.8 && h < H * 0.9) {
            const topEdge = y;
            const botEdge = y + h;
            if ((topEdge > H * 0.10 && topEdge < H * 0.90) || (botEdge > H * 0.10 && botEdge < H * 0.90)) {
              screenBandRects.push({ x, y, w, h });
            }
          }
          rawFillRect(x, y, w, h);
        };
      }
      return t[p];
    }
  });

  drawArena2Background(auditedCtx, { x: 1100, y: 500, zoom: 1.0, viewWidth: W, viewHeight: H });
  assert.strictEqual(screenBandRects.length, 0, `drawArena2Background nie moze rysowac pelnoszerokosciowych pasow kontrastu fillRect dzielacych ekran (znaleziono: ${JSON.stringify(screenBandRects)})`);
  assert.strictEqual(bgSpy.counts.clip, 0, 'ZERO ctx.clip() w drawArena2Background');
  assert.strictEqual(bgSpy.counts.createLinearGradient + bgSpy.counts.createRadialGradient + bgSpy.getBadGpu(), 0, 'ZERO gradientow/filter/shadowBlur/gCO w petli drawArena2Background');
  console.log('PASS: drawArena2Background wolne od twardych poziomych pasow kontrastu i naruszen GPU.');
}

console.log('--- TEST 29: Regresja v8S/v8T — mgla bez zmian, usuniete pipeWeathering.js, 6 nowych atlasow WebP, okna/wyrwy FRONT+BACK, dekoracje i podmiana wariantu ---');
{
  const rootDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
  assert.strictEqual(fs.existsSync(path.join(rootDir, 'js', 'arenas', 'arena2', 'pipeWeathering.js')), false, 'pipeWeathering.js musi byc usuniety');

  // 29A. Zachowana zielonkawa mgla z v8S (ambientLife + drawArena2ForegroundMist)
  setArena2MistSpritesForTest([{ width: 128, height: 72 }, { width: 112, height: 68 }, { width: 96, height: 64 }]);
  try {
    const spy = makeGpuSpy();
    let nanCount = 0;
    const drawnAlphas = [];
    const origDrawImage = spy.ctx.drawImage.bind(spy.ctx);
    const checkedCtx = new Proxy(spy.ctx, {
      get(t, p) {
        if (p !== 'drawImage') return t[p];
        return (...args) => {
          for (let i = 1; i < args.length; i++) if (typeof args[i] === 'number' && !Number.isFinite(args[i])) nanCount++;
          if (args.length === 9) drawnAlphas.push(t.globalAlpha);
          origDrawImage(...args);
        };
      }
    });
    resetArena2AmbientLife();
    for (let f = 0; f < 90; f++) updateArena2AmbientLife(1 / 60);
    drawArena2AmbientLife(checkedCtx, { x: 0, y: 0, w: 2048, h: 1228 });
    const bgMistDraws = spy.counts.drawImage;
    assert.ok(bgMistDraws >= 10, `drawArena2AmbientLife musi rysowac kleby mgly (${bgMistDraws})`);
    drawArena2ForegroundMist(checkedCtx, 0, 1400, 1920, 1080);
    const fgMistDraws = spy.counts.drawImage - bgMistDraws;
    assert.ok(fgMistDraws >= 1 && fgMistDraws <= 7, `drawArena2ForegroundMist musi rysowac 1..7 klebow (${fgMistDraws})`);
    for (let i = bgMistDraws; i < drawnAlphas.length; i++) assert.ok(drawnAlphas[i] <= 0.101, `FG mist alpha <= 0.10 (${drawnAlphas[i]})`);
    assert.strictEqual(nanCount + spy.counts.non9ArgDrawImage + spy.counts.clip + spy.counts.rotate + spy.counts.createLinearGradient + spy.counts.createRadialGradient + spy.counts.createPattern + spy.getBadGpu(), 0);
  } finally {
    setArena2MistSpritesForTest(null);
  }

  // 29B. Naglowki WebP 6 nowych atlasow w KITBASH_ATLAS_URLS
  for (const key of ['kitbash_breaches_top', 'kitbash_breaches_bot', 'kitbash_breaches_win', 'kitbash_endcaps', 'kitbash_decals_moss', 'kitbash_decals_details']) {
    assert.ok(KITBASH_ATLAS_URLS[key], `Brak ${key} w KITBASH_ATLAS_URLS`);
    const buf = fs.readFileSync(path.join(rootDir, KITBASH_ATLAS_URLS[key]));
    assert.strictEqual(buf.subarray(0, 4).toString('ascii'), 'RIFF', `${key}: RIFF`);
    assert.strictEqual(buf.subarray(8, 12).toString('ascii'), 'WEBP', `${key}: WEBP`);
  }

  // 29C. 9 nowych wyrw/okien ma pary FRONT+BACK, breachHoleNorm i 8 klatek; okna wylaczaja FLIR w otworze, dekoracje nie blokuja FLIR
  for (const sid of ['breach_top_2', 'breach_top_3', 'breach_top_4', 'breach_bot_2', 'breach_bot_3', 'breach_bot_4', 'breach_win_1', 'breach_win_2', 'breach_win_3']) {
    const def = KITBASH_SPRITES[sid];
    assert.ok(def && def.backSprite === `${sid}_back` && KITBASH_SPRITES[def.backSprite], `${sid}: para FRONT+BACK`);
    assert.strictEqual(KITBASH_SPRITE_ORDER.includes(def.backSprite), false, `${def.backSprite} poza KITBASH_SPRITE_ORDER`);
    assert.ok(def.breachHoleNorm && def.breachHoleNorm.w > 0 && def.breachHoleNorm.h > 0, `${sid}: breachHoleNorm`);
    for (const rot of [0, 90, 180, 270]) assert.ok(getKitbashSpriteFrame(def.backSprite, rot, false) && getKitbashSpriteFrame(def.backSprite, rot, true));
  }
  const winProp = [{ id: 'w1', sprite: 'breach_win_1', layer: 'foreground', x: 1000, y: 1000, w: 400, h: 200, rot: 0, flipX: false }];
  assert.strictEqual(isPointOccludedByForegroundProps(1200, 1100, winProp), false, 'W oknie breach_win_1 termowizja OFF');
  assert.strictEqual(isPointOccludedByForegroundProps(1040, 1100, winProp), true, 'Za scianka okna breach_win_1 termowizja ON');
  assert.strictEqual(isPointOccludedByForegroundProps(1100, 1060, [{ id: 'd1', sprite: 'decal_moss_hang_1', layer: 'foreground', x: 1000, y: 1000, w: 200, h: 130, rot: 0, flipX: false }]), false, 'Dekoracja nie wlacza FLIR');

  // 29D. Render okna FRONT+BACK + dekoracji (0 clip/rotate/badGpu, dekoracja rysowana PO rurze)
  const mkImg = (w, h, src) => ({ naturalWidth: w, naturalHeight: h, width: w, height: h, complete: true, src });
  setArena2PipeAssetsForTest({
    kitbashBasic: mkImg(2016, 1933, 'assets/arena2/kitbash_pipes_basic.webp'),
    kitbash_breaches_win: mkImg(1532, 2044, 'assets/arena2/kitbash_breaches_win.webp'),
    kitbash_decals_moss: mkImg(1276, 2038, 'assets/arena2/kitbash_decals_moss.webp')
  });
  setArena2VisualPropsForTest([
    { id: 'dec_first', sprite: 'decal_moss_top_1', layer: 'plan1', x: 200, y: 300, w: 218, h: 48, rot: 0, flipX: false },
    { id: 'pipe_second', sprite: 'cu_pipe', layer: 'plan1', x: 180, y: 310, w: 332, h: 96, rot: 0, flipX: false },
    { id: 'fg_win', sprite: 'breach_win_3', layer: 'foreground', x: 500, y: 400, w: 365, h: 113, rot: 0, flipX: false }
  ], true);
  const camV8T = { x: 0, y: 0, zoom: 1, viewWidth: 1920, viewHeight: 1080 };
  const drawnSrcs = [];
  const archSpy = makeGpuSpy();
  const rawDraw = archSpy.ctx.drawImage;
  archSpy.ctx.drawImage = (...a) => { drawnSrcs.push(a[0]?.src || ''); rawDraw(...a); };
  drawArena2Architecture(archSpy.ctx, camV8T);
  assert.strictEqual(archSpy.counts.clip + archSpy.counts.rotate + archSpy.counts.non9ArgDrawImage + archSpy.getBadGpu(), 0);
  assert.deepStrictEqual(drawnSrcs, ['assets/arena2/kitbash_pipes_basic.webp', 'assets/arena2/kitbash_decals_moss.webp', 'assets/arena2/kitbash_breaches_win.webp']);
  const fgWinSpy = makeGpuSpy();
  arena2.draw(fgWinSpy.ctx, camV8T);
  assert.strictEqual(fgWinSpy.counts.drawImage, 1);
  assert.strictEqual(fgWinSpy.counts.clip + fgWinSpy.counts.rotate + fgWinSpy.counts.non9ArgDrawImage + fgWinSpy.getBadGpu(), 0);

  // 29E. Podmiana wariantu w Edytorze Rur (identyczne x, y, w, h, rot, flipX, layer) + brak 6 surowych PNG
  assert.ok(KITBASH_VARIANT_GROUPS.length >= 8 && getNextVariantSpriteId('cu_pipe', 1) === 'breach_win_1');
  const testItem = addPropAtCameraCenter('cu_pipe');
  Object.assign(testItem, { x: 777, y: 555, w: 420, h: 180, rot: 90, flipX: true, layer: 'foreground' });
  assert.strictEqual(cycleSelectedPropVariant(1), true);
  assert.strictEqual(testItem.sprite, 'breach_win_1');
  assert.deepStrictEqual([testItem.x, testItem.y, testItem.w, testItem.h, testItem.rot, testItem.flipX, testItem.layer], [777, 555, 420, 180, 90, true, 'foreground']);
  assert.strictEqual(exportArena2VisualPropsCode([testItem]).includes("sprite: 'breach_win_1'"), true);
  deleteSelectedProp();
  setArena2VisualPropsForTest(null);
  clearArena2KitbashDraft();
  for (const rawPng of ['1797423291857.png', '1797423242925.png', '1797423172010.png', '1797423206473.png', '1797423141710.png', '1797423090851.png']) {
    assert.strictEqual(fs.existsSync(path.join(rootDir, rawPng)), false, `Usun ${rawPng}`);
  }
  console.log('PASS: v8T (mgla v8S OK, pipeWeathering usuniety, 6 atlasow WebP, 9 wyrw/okien FRONT+BACK, dekoracje, podmiana wariantu i brak surowych PNG).');
}

console.log('--- TEST 30: v8U — kanapki FRONT+BACK 5 koncowek + pelne pokrycie FLIR i wygaszanie otworow/okien/wylotow ---');
{
  const info = KITBASH_ATLAS_INFO.kitbash_endcaps;
  assert.ok(info && info.width > 0 && info.width <= 2048 && info.height > 0 && info.height <= 2048, 'kitbash_endcaps <= 2048px');
  for (const sid of ['endcap_flange', 'endcap_torn_1', 'endcap_crushed', 'endcap_thin_torn', 'endcap_grille']) {
    const def = KITBASH_SPRITES[sid];
    assert.ok(def && def.backSprite === `${sid}_back` && KITBASH_SPRITES[def.backSprite] && !KITBASH_SPRITE_ORDER.includes(def.backSprite), `${sid}: FRONT+BACK`);
    assert.ok(def.breachHoleNorm && def.breachHoleNorm.w > 0 && def.breachHoleNorm.h > 0, `${sid}: breachHoleNorm`);
    for (const rot of [0, 90, 180, 270]) {
      for (const fx of [false, true]) {
        const bf = getKitbashSpriteFrame(def.backSprite, rot, fx);
        assert.ok(bf && bf.sx + bf.sw <= info.width && bf.sy + bf.sh <= info.height, `${def.backSprite} w atlasie`);
      }
    }
  }
  assert.strictEqual(ARENA2_VISUAL_PROPS.find(p => p.id === 'prop_237')?.layer, 'foreground');
  assert.strictEqual(ARENA2_VISUAL_PROPS.find(p => p.id === 'prop_239')?.layer, 'foreground');
  const flirOn = (x, y) => isPointInsideArena2TunnelCollisionInterior(x, y) && isPointOccludedByForegroundProps(x, y, ARENA2_VISUAL_PROPS);
  for (const [x, y, l] of [[1600, 2225, 'DSW-H1 prawa'], [1402, 1700, 'DW-H2 styk'], [1550, 1700, 'DW-H2 prop_237'], [3620, 1340, 'DC-H2 prop_239'], [3580, 840, 'DE-H2 prop_276']]) assert.strictEqual(flirOn(x, y), true, `FLIR ON: ${l}`);
  for (const [x, y, l] of [[1350, 2225, 'breach_win_3'], [1750, 2225, 'prop_238'], [1725, 1700, 'prop_237'], [3735, 1340, 'prop_239'], [315, 1470, 'prop_261'], [1820, 2225, 'powietrze'], [1600, 2060, 'dach DSW-H1']]) assert.strictEqual(flirOn(x, y), false, `FLIR OFF: ${l}`);
  assert.ok(ARENA_PLATFORMS.length === 116 && ARENA_PLATFORMS.filter(p => p && p.isClosedPolygon).length === 59 && ARENA_2_CONFIG.spawns.length === 8);
  console.log('PASS: v8U (5 koncowek FRONT+BACK <=2048px, prop_237/239 foreground, 100% FLIR, 116/59/8 nietkniete).');
}

clearFlamethrowerState();
console.log('\n[SUKCES] Wszystkie testy Areny 2 (v8A/v8B/v8C: geometria, V1-V5, render 2D, kitbash, GPU) przeszly!');
