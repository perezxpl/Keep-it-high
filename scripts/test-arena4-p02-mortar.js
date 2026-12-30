// =========================================================================
// TEST-ARENA4-P02-MORTAR.JS - WERYFIKACJA P-02 KOPALNIA (CIEZKI MOZDZIERZ)
// Testuje: statystyki, audio ID, obrazenia 130/92 (210 px), knockback,
// beczki, ochrone wlasnej kazamaty (distTraveled < 180), 5 sub-pociskow
// kasetowych (34 DMG / 68 px), brak stożków/lasera oraz audyt spyCtx.
// ZERO EMOJIS.
// =========================================================================

import assert from 'node:assert/strict';
import { resetArena4, updateArena4 } from '../js/arenas/arena4/state.js';
import { getPlanetoidStateById, planetoidStates } from '../js/arenas/arena4/planetoidPhysics.js';
import {
  orbitalControlState,
  orbitalProjectiles,
  orbitalMortarBlasts,
  orbitalMortarParticles,
  orbitalMortarBomblets,
  activateOrbitalTurretAtTerminal,
  deactivateOrbitalTurret,
  feedOrbitalInput
} from '../js/arenas/arena4/planetoidStrike.js';
import { drawArena4Foreground } from '../js/arenas/arena4/renderer.js';
import { drawPlanetoidMovingBarrels, drawPlanetoidTurretAimAndMuzzleFx } from '../js/arenas/arena4/turretRenderer.js';
import { registerOrbitalEngineHooks } from '../js/killstreaks/arenaSpecialBridge.js';
import { SOUND_CATALOG } from '../js/audio/state.js';

let passed = 0;
function test(name, fn) {
  fn();
  console.log(`[PASS] ${name}`);
  passed++;
}

function makeSpyCtx() {
  let nanCount = 0;
  let maxShadowBlur = 0;
  let gradientCalls = 0;
  let filterUsed = false;
  let drawCalls = 0;
  let arcCalls = 0;
  let fillCalls = 0;
  let strokeCalls = 0;
  let _sb = 0;
  let _flt = 'none';
  const chk = (a) => {
    for (const v of a) if (typeof v === 'number' && !Number.isFinite(v)) nanCount++;
  };
  const ctx = {
    canvas: { width: 1280, height: 720, clientWidth: 1280, clientHeight: 720 },
    fillStyle: '#000', strokeStyle: '#000', lineWidth: 1, font: '10px monospace',
    textAlign: 'left', textBaseline: 'top', globalAlpha: 1, globalCompositeOperation: 'source-over',
    get shadowBlur() { return _sb; },
    set shadowBlur(v) { _sb = v; if (v > maxShadowBlur) maxShadowBlur = v; },
    get filter() { return _flt; },
    set filter(v) { _flt = v; if (v && v !== 'none') filterUsed = true; },
    save() {}, restore() {},
    translate(...a) { chk(a); }, rotate(...a) { chk(a); }, scale(...a) { chk(a); },
    setTransform(...a) { chk(a); }, setLineDash() {},
    beginPath() {}, closePath() {},
    moveTo(...a) { chk(a); }, lineTo(...a) { chk(a); }, arc(...a) { chk(a); arcCalls++; },
    fill() { drawCalls++; fillCalls++; }, stroke() { drawCalls++; strokeCalls++; },
    fillRect(...a) { chk(a); drawCalls++; }, strokeRect(...a) { chk(a); drawCalls++; },
    drawImage(_i, ...a) { chk(a); drawCalls++; }, fillText(_t, ...a) { chk(a); drawCalls++; },
    createLinearGradient() { gradientCalls++; return { addColorStop() {} }; },
    createRadialGradient() { gradientCalls++; return { addColorStop() {} }; }
  };
  return { ctx, getStats: () => ({ nanCount, maxShadowBlur, gradientCalls, filterUsed, drawCalls, arcCalls, fillCalls, strokeCalls }) };
}

test('1. P-02 stats, cadence (1.48s), recoil/heat, and valid SOUND_CATALOG audio IDs', () => {
  resetArena4();
  const played = [];
  const shakes = [];
  registerOrbitalEngineHooks({
    playSound(id, opts) { played.push({ id, opts }); },
    screenShake(v) { shakes.push(v); }
  });

  const p2 = getPlanetoidStateById('KOPALNIA');
  const t = p2.def.turret;
  assert.equal(t.damage, 130);
  assert.equal(t.splashDamage, 92);
  assert.equal(t.blastRadius, 210);
  assert.ok(t.fireInterval >= 1.40 && t.fireInterval <= 1.55, `Expected heavy artillery fireInterval 1.40-1.55s (got ${t.fireInterval})`);
  assert.equal(t.maxAmmo, 12);
  assert.equal(t.recoilKick, 42);
  assert.equal(t.recoilReturnSec, 0.42);
  assert.equal(t.clusterCount, 5);
  assert.equal(t.clusterDamage, 34);
  assert.equal(t.clusterRadius, 68);

  const op = { name: 'OP', team: 'CYAN', isDead: false, hp: 100, w: 24, h: 70, x: p2.terminalX - 12, y: p2.terminalY - 70 };
  assert.equal(activateOrbitalTurretAtTerminal(op, { planetoidId: 'KOPALNIA' }), true);

  let shots = 0;
  let prevAmmo = orbitalControlState.ammoLeft;
  const shotFrames = [];
  for (let f = 0; f < 220; f++) {
    feedOrbitalInput(0, 'WORLD', p2.turretX + 1200, p2.turretY - 120, true);
    updateArena4(1 / 60, [op]);
    if (orbitalControlState.ammoLeft < prevAmmo) {
      shots += prevAmmo - orbitalControlState.ammoLeft;
      shotFrames.push(f);
      prevAmmo = orbitalControlState.ammoLeft;
    }
    if (shots >= 3) break;
  }
  assert.equal(shots, 3, 'Must fire heavy single artillery shots');
  for (let i = 1; i < shotFrames.length; i++) {
    const gap = shotFrames[i] - shotFrames[i - 1];
    assert.ok(gap >= 85 && gap <= 94, `Expected ~1.48s (~89 frames) gap, got ${gap}`);
  }
  assert.ok(p2.mortarRecoil >= 20, `Expected heavy recoil kick (got ${p2.mortarRecoil})`);
  assert.ok(p2.mortarHeat > 0.6, `Expected barrel tip heat glow (got ${p2.mortarHeat})`);
  assert.ok(p2.mortarSmokeTimer > 0.25, `Expected muzzle smoke timer (got ${p2.mortarSmokeTimer})`);
  assert.ok(shakes.some((v) => v >= 5.5), `Expected fire screenShake ~6.0 (got ${shakes})`);
  assert.ok(played.length >= 2, 'Expected layered P-02 fire audio');
  for (const s of played) {
    assert.ok(Boolean(SOUND_CATALOG[s.id]), `Sound ID '${s.id}' must exist in SOUND_CATALOG`);
  }
  assert.ok(!played.some((s) => s.id === 'grenade_launch'), 'Legacy missing sound grenade_launch must NOT be used');
  assert.ok(played.some((s) => s.id === 'mortar_ship_fire'), 'Must trigger mortar_ship_fire');
  assert.ok(played.some((s) => s.id === 'weapon_rpg7'), 'Must layer deep weapon_rpg7 bass');

  const heatBeforeCool = p2.mortarHeat;
  for (let f = 0; f < 90; f++) {
    feedOrbitalInput(0, 'WORLD', p2.turretX + 1200, p2.turretY - 120, false);
    updateArena4(1 / 60, [op]);
  }
  assert.ok(p2.mortarHeat < heatBeforeCool - 0.2, 'mortarHeat must cool slowly over time');
  deactivateOrbitalTurret('done');
});

test('2. P-02 direct hit (130 DMG), seismic splash (92 DMG / 210 px), strong knockback, and casemate safety (<180 px)', () => {
  resetArena4();
  const played = [];
  const shakes = [];
  registerOrbitalEngineHooks({
    playSound(id, opts) { played.push({ id, opts }); },
    screenShake(v) { shakes.push(v); }
  });

  const p2 = getPlanetoidStateById('KOPALNIA');
  const op = { name: 'OP', team: 'CYAN', isDead: false, hp: 100, w: 24, h: 70, x: p2.terminalX - 12, y: p2.terminalY - 70 };
  // Enforcer 140 HP -> direct hit 130 DMG leaves 10 HP!
  const directEnf = { name: 'ENF', team: 'ORANGE', isDead: false, isBot: true, hp: 140, w: 24, h: 70, x: p2.turretX + 700, y: p2.turretY - 35, vx: 0, vy: 0, onGround: true };
  // Splash target at ~127 px from impact (qx = directEnf.x - 10 -> ~52 DMG, hp ~ 48)
  const splashMid = { name: 'MID', team: 'ORANGE', isDead: false, isBot: true, hp: 100, w: 24, h: 70, x: p2.turretX + 805, y: p2.turretY - 35, vx: 0, vy: 0, onGround: true };
  // Edge splash target at ~195 px from impact (qx = directEnf.x - 10 -> within 210 px -> ~30 DMG, hp ~ 70)
  const splashEdge = { name: 'EDGE', team: 'ORANGE', isDead: false, isBot: true, hp: 100, w: 24, h: 70, x: p2.turretX + 873, y: p2.turretY - 35, vx: 0, vy: 0, onGround: true };
  // Friendly target must NOT take damage
  const ally = { name: 'ALLY', team: 'CYAN', isDead: false, isBot: true, hp: 100, w: 24, h: 70, x: p2.turretX + 740, y: p2.turretY - 35, vx: 0, vy: 0, onGround: true };

  // Place shell directly in open space (ignoring gravity drift with vy=0) for exact damage verification
  const p = orbitalProjectiles[0];
  p.active = true; p.kind = 'NAPALM_MORTAR'; p.planetoidId = 'KOPALNIA';
  p.x = directEnf.x - 20; p.y = directEnf.y + 35; p.prevX = p.x - 21.5; p.prevY = p.y;
  p.vx = 21.5; p.vy = 0; p.gravity = 0; p.distTraveled = 260;
  p.damage = 130; p.splashDamage = 92; p.blastRadius = 210;
  p.knockbackDirectX = 16.5; p.knockbackDirectY = 9.0; p.knockbackDirectLift = 5.5;
  p.knockbackSplashX = 13.5; p.knockbackSplashY = 7.5; p.knockbackSplashLift = 4.8;
  p.clusterCount = 5; p.clusterDamage = 34; p.clusterRadius = 68;
  p.life = 200; p.owner = op; p.ownerTeam = 'CYAN'; p.ownerName = 'OP';

  updateArena4(1 / 60, [op, directEnf, splashMid, splashEdge, ally]);

  assert.equal(p.active, false, 'Main shell must detonate on direct hit');
  assert.equal(directEnf.hp, 10, `Direct hit 130 DMG must leave Enforcer at 10 HP (got ${directEnf.hp})`);
  assert.ok(directEnf.vx >= 15, `Direct hit must apply heavy knockback (vx=${directEnf.vx})`);
  assert.ok(directEnf.vy <= -5, `Direct hit must apply strong lift (vy=${directEnf.vy})`);
  assert.equal(splashMid.hp, 48, `Mid splash at 127/210 px must deal 52 DMG (hp=${splashMid.hp})`);
  assert.equal(splashEdge.hp, 70, `Edge splash at 195/210 px must deal 30 DMG (hp=${splashEdge.hp})`);
  assert.equal(ally.hp, 100, 'Ally must be protected by friendly-fire rules');

  // Verify 5 cluster sub-bomblets spawned immediately
  const activeBomblets = orbitalMortarBomblets.filter((b) => b.active);
  assert.equal(activeBomblets.length, 5, `Expected 5 cluster sub-bomblets after main blast (got ${activeBomblets.length})`);
  assert.ok(orbitalMortarBlasts.some((b) => b.active && !b.isSub && b.radius === 210), 'Must spawn main seismic blast VFX (210 px)');
  assert.ok(orbitalMortarParticles.some((mp) => mp.active), 'Must spawn mortar smoke/spark particles');
  assert.ok(played.some((s) => s.id === 'explosion_heavy'), 'Main blast must play explosion_heavy');
  assert.ok(shakes.some((v) => v >= 11), `Main blast must deliver seismic screenShake ~11.5 (got ${shakes})`);

  // Verify Aero/Striker 100 HP instant kill
  const aero = { name: 'AERO', team: 'ORANGE', isDead: false, isBot: true, hp: 100, w: 24, h: 70, x: 3500, y: 2000, vx: 0, vy: 0, onGround: true };
  p.active = true; p.kind = 'NAPALM_MORTAR'; p.planetoidId = 'KOPALNIA';
  p.x = aero.x - 10; p.y = aero.y + 35; p.prevX = p.x - 21.5; p.prevY = p.y;
  p.vx = 21.5; p.vy = 0; p.gravity = 0; p.distTraveled = 400; p.damage = 130; p.life = 200;
  updateArena4(1 / 60, [op, aero]);
  assert.equal(aero.isDead, true, '130 DMG direct hit must instantly eliminate 100 HP Aero/Striker');

  // Casemate safety: shell traveling inside own planetoid with distTraveled < 180 must NOT self-detonate
  resetArena4();
  const safeShell = orbitalProjectiles[0];
  safeShell.active = true; safeShell.kind = 'NAPALM_MORTAR'; safeShell.planetoidId = 'KOPALNIA';
  safeShell.x = p2.cx + 500; safeShell.y = p2.cy + 48; safeShell.prevX = safeShell.x - 10; safeShell.prevY = safeShell.y;
  safeShell.vx = 10; safeShell.vy = 0; safeShell.gravity = 0; safeShell.distTraveled = 50;
  safeShell.life = 200; safeShell.owner = op; safeShell.ownerTeam = 'CYAN'; safeShell.ownerName = 'OP';
  updateArena4(1 / 60, [op]);
  assert.equal(safeShell.active, true, 'Shell with distTraveled < 180 must ignore own KOPALNIA casemate polygons');
});

test('3. Cluster sub-bomblets fly, detonate (34 DMG / 68 px), detonate barrels, and reset cleanly', () => {
  resetArena4();
  const played = [];
  const shakes = [];
  const damagedBarrels = [];
  const barrelMain = { x: 3200, y: 1200, w: 26, h: 38, hp: 25, isDead: false, fuseTimer: 0 };
  const barrelSub = { x: 3700, y: 1200, w: 26, h: 38, hp: 25, isDead: false, fuseTimer: 0 };
  registerOrbitalEngineHooks({
    playSound(id, opts) { played.push({ id, opts }); },
    screenShake(v) { shakes.push(v); },
    getActiveBarrels: () => [barrelMain, barrelSub],
    damageBarrel(b, dmg) { damagedBarrels.push({ b, dmg }); b.hp -= dmg; if (b.hp <= 0) b.fuseTimer = 0.07; }
  });

  const p2 = getPlanetoidStateById('KOPALNIA');
  const op = { name: 'OP', team: 'CYAN', isDead: false, hp: 100, w: 24, h: 70, x: p2.terminalX - 12, y: p2.terminalY - 70 };

  // Main shell hits barrelMain
  const p = orbitalProjectiles[0];
  p.active = true; p.kind = 'NAPALM_MORTAR'; p.planetoidId = 'KOPALNIA';
  p.x = barrelMain.x - 10; p.y = barrelMain.y + 18; p.prevX = p.x - 21.5; p.prevY = p.y;
  p.vx = 21.5; p.vy = 0; p.gravity = 0; p.distTraveled = 500;
  p.damage = 130; p.splashDamage = 92; p.blastRadius = 210;
  p.clusterCount = 5; p.clusterDamage = 34; p.clusterRadius = 68;
  p.life = 200; p.owner = op; p.ownerTeam = 'CYAN'; p.ownerName = 'OP';
  updateArena4(1 / 60, [op]);
  assert.ok(barrelMain.hp <= 0 && barrelMain.fuseTimer > 0, 'Main mortar shell must detonate fuel barrel via damageBarrel');

  // Verify all 5 bomblets detonate within ~0.55 s and play explosion_grenade
  for (let f = 0; f < 40; f++) {
    updateArena4(1 / 60, [op]);
  }
  assert.equal(orbitalMortarBomblets.filter((b) => b.active).length, 0, 'All 5 sub-bomblets must detonate after fuse (0.30-0.50s)');
  assert.ok(orbitalMortarBlasts.some((b) => b.active && b.isSub && b.radius === 68), 'Must spawn secondary sub-bomblet blast VFX (68 px)');
  assert.ok(played.some((s) => s.id === 'explosion_grenade' && SOUND_CATALOG[s.id]), 'Sub-bomblets must trigger valid explosion_grenade audio');
  assert.ok(shakes.some((v) => v >= 2.5 && v <= 4.0), `Sub-bomblet must trigger screenShake ~3.0 (got ${shakes})`);

  // Direct sub-bomblet test: 34 DMG / 68 px + barrelSub detonation
  const subTgt = { name: 'SUB_T', team: 'ORANGE', isDead: false, isBot: true, hp: 100, w: 24, h: 70, x: barrelSub.x + 28, y: barrelSub.y - 16, vx: 0, vy: 0, onGround: true };
  const bm = orbitalMortarBomblets[0];
  bm.active = true; bm.x = barrelSub.x - 10; bm.y = barrelSub.y + 18; bm.prevX = bm.x - 6; bm.prevY = bm.y;
  bm.vx = 10; bm.vy = 0; bm.fuse = 0.05; bm.maxFuse = 0.35; bm.damage = 34; bm.blastRadius = 68;
  bm.owner = op; bm.ownerTeam = 'CYAN'; bm.ownerName = 'OP';
  for (let f = 0; f < 6; f++) updateArena4(1 / 60, [op, subTgt]);
  assert.equal(bm.active, false, 'Sub-bomblet must detonate on barrel/target/fuse');
  assert.ok(barrelSub.hp <= 0 && barrelSub.fuseTimer > 0, 'Sub-bomblet must detonate fuel barrel via damageBarrel');
  assert.ok(subTgt.hp < 100 && subTgt.hp >= 66, `Sub-bomblet splash must deal up to 34 DMG (hp=${subTgt.hp})`);

  // Reset clears all mortarFx pools
  resetArena4();
  assert.equal(orbitalMortarBlasts.some((b) => b.active), false, 'resetArena4 must clear mortar blasts');
  assert.equal(orbitalMortarParticles.some((mp) => mp.active), false, 'resetArena4 must clear mortar particles');
  assert.equal(orbitalMortarBomblets.some((b) => b.active), false, 'resetArena4 must clear mortar bomblets');
});

test('4. No aiming cones/laser guides & spyCtx audit (0 NaN, 0 shadowBlur, 0 gradients, 0 filter)', () => {
  resetArena4();
  const p2 = getPlanetoidStateById('KOPALNIA');

  // Ensure NO translucent arc cone or aiming laser before barrel when idle OR controlled
  for (const ps of planetoidStates) {
    ps.muzzleFlashTimer = 0;
    ps.mortarSmokeTimer = 0;
    for (const ctrl of [false, true]) {
      ps.isControlled = ctrl;
      const audit = makeSpyCtx();
      drawPlanetoidTurretAimAndMuzzleFx(audit.ctx, ps, orbitalControlState, 1.5);
      const st = audit.getStats();
      assert.equal(st.arcCalls, 0, `${ps.id} (ctrl=${ctrl}) must NOT draw arc cone`);
      assert.equal(st.fillCalls, 0, `${ps.id} (ctrl=${ctrl}) must NOT fill cone`);
      assert.equal(st.strokeCalls, 0, `${ps.id} (ctrl=${ctrl}) must NOT draw aiming laser`);
      assert.equal(st.nanCount, 0);
      assert.equal(st.maxShadowBlur, 0);
      assert.equal(st.gradientCalls, 0);
      assert.equal(st.filterUsed, false);
    }
    ps.isControlled = false;
  }

  // Activate full P-02 visual load: hot barrel, perforated muzzle brake flash, shell, 5 bomblets, main+sub blasts, particles
  p2.isControlled = true;
  p2.mortarRecoil = 36;
  p2.mortarHeat = 0.95;
  p2.muzzleFlashTimer = 0.14;
  p2.muzzleFlashMax = 0.16;
  p2.mortarSmokeTimer = 0.45;
  const p = orbitalProjectiles[0];
  p.active = true; p.kind = 'NAPALM_MORTAR'; p.x = 3400; p.y = 2600; p.vx = 21.5; p.vy = -3.0;
  orbitalMortarBomblets[0].active = true; orbitalMortarBomblets[0].x = 3520; orbitalMortarBomblets[0].y = 2540;
  orbitalMortarBlasts[0].active = true; orbitalMortarBlasts[0].x = 3500; orbitalMortarBlasts[0].y = 2560; orbitalMortarBlasts[0].life = 0.56; orbitalMortarBlasts[0].maxLife = 0.62; orbitalMortarBlasts[0].radius = 210; orbitalMortarBlasts[0].isSub = false;
  orbitalMortarBlasts[1].active = true; orbitalMortarBlasts[1].x = 3580; orbitalMortarBlasts[1].y = 2580; orbitalMortarBlasts[1].life = 0.28; orbitalMortarBlasts[1].maxLife = 0.34; orbitalMortarBlasts[1].radius = 68; orbitalMortarBlasts[1].isSub = true;
  orbitalMortarParticles[0].active = true; orbitalMortarParticles[0].kind = 0; orbitalMortarParticles[0].x = 3500; orbitalMortarParticles[0].y = 2560; orbitalMortarParticles[0].vx = 300; orbitalMortarParticles[0].vy = -200; orbitalMortarParticles[0].life = 0.3; orbitalMortarParticles[0].maxLife = 0.4; orbitalMortarParticles[0].size = 5;
  orbitalMortarParticles[1].active = true; orbitalMortarParticles[1].kind = 1; orbitalMortarParticles[1].x = 3510; orbitalMortarParticles[1].y = 2550; orbitalMortarParticles[1].life = 0.6; orbitalMortarParticles[1].maxLife = 0.9; orbitalMortarParticles[1].size = 28;
  orbitalMortarParticles[2].active = true; orbitalMortarParticles[2].kind = 4; orbitalMortarParticles[2].x = 3520; orbitalMortarParticles[2].y = 2540; orbitalMortarParticles[2].life = 0.2; orbitalMortarParticles[2].maxLife = 0.4; orbitalMortarParticles[2].size = 8;

  const { ctx, getStats } = makeSpyCtx();
  drawPlanetoidMovingBarrels(ctx, p2, orbitalControlState, 1.5);
  drawPlanetoidTurretAimAndMuzzleFx(ctx, p2, orbitalControlState, 1.5);
  drawArena4Foreground(ctx, { x: 0, y: 0, zoom: 0.115 });

  const s = getStats();
  assert.equal(s.nanCount, 0, `Found ${s.nanCount} NaN args in P-02 VFX`);
  assert.equal(s.maxShadowBlur, 0, `shadowBlur must stay 0 (got ${s.maxShadowBlur})`);
  assert.equal(s.gradientCalls, 0, `Gradients forbidden in draw() (got ${s.gradientCalls})`);
  assert.equal(s.filterUsed, false, 'ctx.filter forbidden in draw()');
  assert.ok(s.drawCalls >= 40, `Expected rich P-02 seismic VFX draw calls (got ${s.drawCalls})`);
});

console.log(`\nALL P-02 HEAVY SIEGE MORTAR TESTS PASSED (${passed}/${passed}).`);
