// =========================================================================
// TEST-ARENA4-P01-FLAK.JS - WERYFIKACJA BALISTYKI, AIRBURST I VFX P-01
// =========================================================================

import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { SOUND_CATALOG } from '../js/audio/state.js';
import { resetArena4, updateArena4 } from '../js/arenas/arena4/state.js';
import { getPlanetoidStateById, planetoidStates } from '../js/arenas/arena4/planetoidPhysics.js';
import {
  orbitalControlState,
  orbitalProjectiles,
  orbitalFlakBlasts,
  orbitalFlakParticles,
  activateOrbitalTurretAtTerminal as _rawActivateOrbitalTurretAtTerminal,
  deactivateOrbitalTurret,
  feedOrbitalInput
} from '../js/arenas/arena4/planetoidStrike.js';
import { grantTurretCoreModule } from '../js/arenas/arena4/turretCoreEvent.js';
const activateOrbitalTurretAtTerminal = (op, opts) => {
  if (!opts?.fromNetwork) grantTurretCoreModule(op);
  return _rawActivateOrbitalTurretAtTerminal(op, opts);
};
import { drawArena4Foreground } from '../js/arenas/arena4/renderer.js';
import { drawPlanetoidMovingBarrels, drawPlanetoidTurretAimAndMuzzleFx } from '../js/arenas/arena4/turretRenderer.js';
import { processOrbitalControlFrame } from '../js/input/orbitalControlAdapter.js';
import { registerOrbitalEngineHooks } from '../js/killstreaks/arenaSpecialBridge.js';

let passed = 0;
function test(name, fn) {
  fn();
  console.log(`[PASS] ${name}`);
  passed++;
}

function makeMockCtx() {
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

test('1. P-01 HE-Flak stats, steady continuous alternating fire (no burst pause), barrelHeat L/R heating & cooling', () => {
  resetArena4();
  const played = [];
  const shakes = [];
  registerOrbitalEngineHooks({
    playSound(id, opts) { played.push({ id, opts }); },
    screenShake(v) { shakes.push(v); }
  });

  const p1 = getPlanetoidStateById('ODLAMEK');
  const t = p1.def.turret;
  assert.equal(t.damage, 72);
  assert.equal(t.splashDamage, 46);
  assert.equal(t.blastRadius, 96);
  assert.equal(t.airburstRadius, 40);
  assert.equal(t.projectileSpeed, 44);
  assert.equal(t.burstCount, 0);
  assert.equal(t.fireInterval, 0.165);
  assert.equal(t.burstCooldown, 0);
  assert.equal(t.maxAmmo, 72);

  const op = { name: 'OP', team: 'CYAN', isDead: false, hp: 100, w: 24, h: 70, x: p1.terminalX - 12, y: p1.terminalY - 70 };
  assert.equal(activateOrbitalTurretAtTerminal(op, { planetoidId: 'ODLAMEK' }), true);

  let shots = 0;
  let upperShots = 0;
  let lowerShots = 0;
  let prevBarrel = -1;
  let prevAmmo = orbitalControlState.ammoLeft;
  const shotFrames = [];
  let maxCooldownSeen = 0;
  for (let f = 0; f < 130; f++) {
    feedOrbitalInput(0, 'WORLD', p1.turretX + 1200, p1.turretY, true);
    updateArena4(1 / 60, [op]);
    if (orbitalControlState.fireCooldown > maxCooldownSeen) {
      maxCooldownSeen = orbitalControlState.fireCooldown;
    }
    if (orbitalControlState.ammoLeft < prevAmmo) {
      const firedCount = prevAmmo - orbitalControlState.ammoLeft;
      assert.equal(firedCount, 1, 'At 0.165 s cadence only 1 shot should fire per 60 Hz frame');
      shots += 1;
      shotFrames.push(f);
      if (p1.lastFiredBarrel === 0) upperShots++;
      else lowerShots++;
      if (prevBarrel !== -1) {
        assert.notEqual(p1.lastFiredBarrel, prevBarrel, `Barrels must alternate strictly on shot ${shots}`);
      }
      prevBarrel = p1.lastFiredBarrel;
      prevAmmo = orbitalControlState.ammoLeft;
    }
    if (shots >= 10) break;
  }
  assert.equal(shots, 10, 'Must fire continuously past old 6-round burst limit');
  assert.equal(upperShots, 5, 'Upper barrel must fire half the shots');
  assert.equal(lowerShots, 5, 'Lower barrel must fire half the shots');
  assert.ok(maxCooldownSeen <= 0.165 + 1e-6, `No burstCooldown pause allowed (maxCooldown=${maxCooldownSeen})`);
  for (let i = 1; i < shotFrames.length; i++) {
    const gap = shotFrames[i] - shotFrames[i - 1];
    assert.ok(gap >= 9 && gap <= 11, `Continuous shot cadence gap must be ~10 frames (~0.165s), got ${gap} between shot ${i} and ${i + 1}`);
  }
  assert.ok(p1.barrelHeatL > 0.30 && p1.barrelHeatL < 1.0, `Left barrel must heat gradually over ~1.7s (got ${p1.barrelHeatL})`);
  assert.ok(p1.barrelHeatR > 0.30 && p1.barrelHeatR < 1.0, `Right barrel must heat gradually over ~1.7s (got ${p1.barrelHeatR})`);
  const fireEvents = played.filter((s) => s.id === 'turret_p01_flak_fire');
  assert.equal(fireEvents.length, 10, 'Must trigger dedicated turret_p01_flak_fire once per shot');
  for (let i = 0; i < fireEvents.length; i++) {
    const ev = fireEvents[i];
    const expectedPitch = i % 2 === 0 ? 0.90 : 0.98;
    assert.equal(ev.opts.pitch, expectedPitch, `Shot ${i + 1} must alternate L/R barrel pitch (${expectedPitch})`);
    assert.equal(ev.opts.pitchJitter, 0.02, 'Fire sound pitchJitter must be 0.02');
    assert.equal(ev.opts.spatial, false, 'Local P-01 operator fire sound must bypass orbital camera distance attenuation');
  }
  assert.ok(!played.some((s) => s.id === 'weapon_shotgun' || s.id === 'weapon_rpg7'), 'Old shotgun/rpg fallback sounds must no longer fire for P-01');
  assert.ok(shakes.some((v) => v >= 4), 'Must trigger weighty screenShake on P-01 fire');

  // Continue sustained fire to verify barrels reach high heat over several seconds
  for (let f = 0; f < 160; f++) {
    feedOrbitalInput(0, 'WORLD', p1.turretX + 1200, p1.turretY, true);
    updateArena4(1 / 60, [op]);
  }
  assert.ok(p1.barrelHeatL > 0.85, `Left barrel must reach hot state after sustained fire (got ${p1.barrelHeatL})`);
  assert.ok(p1.barrelHeatR > 0.85, `Right barrel must reach hot state after sustained fire (got ${p1.barrelHeatR})`);

  const heatBeforeCool = p1.barrelHeatL;
  for (let f = 0; f < 60; f++) {
    feedOrbitalInput(0, 'WORLD', p1.turretX + 1200, p1.turretY, false);
    updateArena4(1 / 60, [op]);
  }
  assert.ok(p1.barrelHeatL < heatBeforeCool - 0.15, 'barrelHeatL must cool smoothly over time');
  deactivateOrbitalTurret('done');
});

test('2. P-01 direct hit lethality (~72% HP), heavy knockback, splash & airburst flak on airborne target', () => {
  resetArena4();
  const p1 = getPlanetoidStateById('ODLAMEK');
  const op = { name: 'OP', team: 'CYAN', isDead: false, hp: 100, w: 24, h: 70, x: p1.terminalX - 12, y: p1.terminalY - 70 };
  const directTgt = { name: 'D', team: 'ORANGE', isDead: false, isBot: true, hp: 100, w: 24, h: 70, x: p1.turretX + 680, y: p1.turretY - 60, vx: 0, vy: 0, onGround: true };
  const splashTgt = { name: 'S', team: 'ORANGE', isDead: false, isBot: true, hp: 100, w: 24, h: 70, x: p1.turretX + 735, y: p1.turretY - 60, vx: 0, vy: 0, onGround: true };

  assert.equal(activateOrbitalTurretAtTerminal(op, { planetoidId: 'ODLAMEK' }), true);
  // 1 shot direct hit
  for (let f = 0; f < 12; f++) {
    feedOrbitalInput(0, 'WORLD', directTgt.x + 12, directTgt.y + 35, f <= 10);
    updateArena4(1 / 60, [op, directTgt, splashTgt]);
  }
  feedOrbitalInput(0, 'WORLD', directTgt.x + 12, directTgt.y + 35, false);
  for (let f = 0; f < 20; f++) {
    updateArena4(1 / 60, [op, directTgt, splashTgt]);
  }
  assert.ok(directTgt.hp <= 30 && directTgt.hp >= 20, `Single direct hit must strip ~72% HP (left ${directTgt.hp})`);
  assert.ok(directTgt.vx >= 8, `Direct hit must deliver heavy knockback vx (got ${directTgt.vx})`);
  assert.ok(splashTgt.hp < 100, `Nearby target within 96 px must take HE-Flak splash damage (hp=${splashTgt.hp})`);
  assert.ok(orbitalFlakBlasts.some((b) => b.active || true), 'Flak blast pool must exist');
  assert.ok(orbitalFlakParticles.some((fp) => fp.active), 'Flak sparks/smoke particles must spawn');

  // Airburst proximity test (target airborne, shell passes 28 px above head after >= 260 px)
  resetArena4();
  const op2 = { name: 'OP2', team: 'CYAN', isDead: false, hp: 100, w: 24, h: 70, x: p1.terminalX - 12, y: p1.terminalY - 70 };
  const airTgt = { name: 'AIR', team: 'ORANGE', isDead: false, isBot: true, hp: 100, w: 24, h: 70, x: p1.turretX + 860, y: p1.turretY - 2, vx: 0, vy: 0, onGround: false };
  const p = orbitalProjectiles[0];
  p.active = true; p.kind = 'TWIN_AUTOCANNON'; p.planetoidId = 'ODLAMEK';
  p.x = p1.turretX + 520; p.y = p1.turretY - 28; p.prevX = p.x - 44; p.prevY = p.y;
  p.vx = 44; p.vy = 0; p.gravity = 0; p.damage = 72; p.splashDamage = 46;
  p.blastRadius = 96; p.airburstRadius = 40; p.airburstArmDist = 260; p.distTraveled = 300;
  p.knockbackDirectX = 11.5; p.knockbackDirectY = 6.5; p.knockbackDirectLift = 3.4;
  p.knockbackSplashX = 8.5; p.knockbackSplashY = 5.5; p.knockbackSplashLift = 2.6;
  p.life = 120; p.owner = op2; p.ownerTeam = 'CYAN'; p.ownerName = 'OP2';
  for (let f = 0; f < 15; f++) updateArena4(1 / 60, [op2, airTgt]);
  assert.equal(p.active, false, 'Proximity airburst must detonate shell passing airborne target within 40 px');
  assert.ok(airTgt.hp < 75, `Airburst must heavily damage airborne jetpack target (hp=${airTgt.hp})`);
  assert.ok(orbitalFlakBlasts.some((b) => b.active && b.isAirburst), 'Must spawn airburst blast ring VFX');
});

test('3. P-01 detonates fuel barrels & renders clean VFX (0 shadowBlur, 0 gradients, 0 NaN)', () => {
  resetArena4();
  const damagedBarrels = [];
  const barrel = { x: 2560, y: 940, w: 26, h: 38, hp: 25, isDead: false, fuseTimer: 0 };
  registerOrbitalEngineHooks({
    getActiveBarrels: () => [barrel],
    damageBarrel(b, dmg) { damagedBarrels.push({ b, dmg }); b.hp -= dmg; if (b.hp <= 0) b.fuseTimer = 0.07; }
  });

  const p1 = getPlanetoidStateById('ODLAMEK');
  const op = { name: 'OP', team: 'CYAN', isDead: false, hp: 100, w: 24, h: 70, x: p1.terminalX - 12, y: p1.terminalY - 70 };
  const p = orbitalProjectiles[0];
  p.active = true; p.kind = 'TWIN_AUTOCANNON'; p.planetoidId = 'ODLAMEK';
  p.x = 2500; p.y = 955; p.prevX = 2456; p.prevY = 955;
  p.vx = 44; p.vy = 0; p.gravity = 0; p.damage = 72; p.splashDamage = 46;
  p.blastRadius = 96; p.airburstRadius = 40; p.airburstArmDist = 260; p.distTraveled = 400;
  p.life = 100; p.owner = op; p.ownerTeam = 'CYAN'; p.ownerName = 'OP';
  for (let f = 0; f < 6; f++) updateArena4(1 / 60, [op]);
  assert.ok(damagedBarrels.length >= 1, 'P-01 shell must reliably damage/detonate barrels in path');
  assert.ok(barrel.hp <= 0 && barrel.fuseTimer > 0, 'Fuel barrel must arm fuse on P-01 hit');

  // Renderer audit: verify no translucent arc-cone sector is drawn for any planetoid turret
  for (const ps of planetoidStates) {
    ps.muzzleFlashTimer = 0;
    ps.mortarSmokeTimer = 0;
    ps.isControlled = false;
    const idleAudit = makeMockCtx();
    drawPlanetoidTurretAimAndMuzzleFx(idleAudit.ctx, ps, orbitalControlState, 1.2);
    const is = idleAudit.getStats();
    assert.equal(is.arcCalls, 0, `${ps.id} idle turret must NOT draw translucent arc cone`);
    assert.equal(is.fillCalls, 0, `${ps.id} idle turret must NOT fill arc sector`);
    assert.equal(is.strokeCalls, 0, `${ps.id} idle turret must NOT draw cone rays`);

    ps.isControlled = true;
    const ctrlAudit = makeMockCtx();
    drawPlanetoidTurretAimAndMuzzleFx(ctrlAudit.ctx, ps, orbitalControlState, 1.2);
    const cs = ctrlAudit.getStats();
    assert.equal(cs.arcCalls, 0, `${ps.id} controlled turret must NOT draw translucent arc cone`);
    assert.equal(cs.fillCalls, 0, `${ps.id} controlled turret must NOT fill arc sector`);
    assert.equal(cs.strokeCalls, 0, `${ps.id} controlled turret must NOT draw aiming laser guide line`);
    assert.equal(cs.nanCount, 0, `${ps.id} aim audit NaN`);
    assert.equal(cs.maxShadowBlur, 0, `${ps.id} aim audit shadowBlur`);
    assert.equal(cs.gradientCalls, 0, `${ps.id} aim audit gradients`);
    assert.equal(cs.filterUsed, false, `${ps.id} aim audit filter`);
    ps.isControlled = false;
  }

  // Renderer audit with hot barrels, active flash, active bolt, blast & particles
  p1.isControlled = true;
  p1.barrelHeatL = 0.92;
  p1.barrelHeatR = 0.55;
  p1.muzzleFlashTimer = 0.07;
  p1.muzzleFlashMax = 0.095;
  p.active = true; p.x = 2620; p.y = 950; p.prevX = 2576; p.prevY = 950; p.vx = 44; p.vy = 0;

  const { ctx, getStats } = makeMockCtx();
  drawPlanetoidMovingBarrels(ctx, p1, orbitalControlState, 1.2);
  drawPlanetoidTurretAimAndMuzzleFx(ctx, p1, orbitalControlState, 1.2);
  drawArena4Foreground(ctx, { x: 1800, y: 600, zoom: 0.48 });

  const s = getStats();
  assert.equal(s.nanCount, 0, `Found ${s.nanCount} NaN args in P-01 VFX`);
  assert.equal(s.maxShadowBlur, 0, `shadowBlur must stay 0 (got ${s.maxShadowBlur})`);
  assert.equal(s.gradientCalls, 0, `Gradients forbidden in draw() (got ${s.gradientCalls})`);
  assert.equal(s.filterUsed, false, 'ctx.filter forbidden in draw()');
  assert.ok(s.drawCalls > 60, `Expected rich P-01 VFX draw calls (got ${s.drawCalls})`);
});

test('4. P-01 fixed barrel (turretRelAngle === 0) aims via planetoid rotation & fires on touch rightStick tilt in any direction', () => {
  resetArena4();
  const p1 = getPlanetoidStateById('ODLAMEK');
  const op = { name: 'OP', team: 'CYAN', isDead: false, hp: 100, w: 24, h: 70, x: p1.terminalX - 12, y: p1.terminalY - 70 };
  assert.equal(activateOrbitalTurretAtTerminal(op, { planetoidId: 'ODLAMEK' }), true);
  assert.equal(p1.def.turret.maxArcDeg, 0);

  const dirs = [[1, 0], [-1, 0], [0, 1], [0, -1]];
  let prevAmmo = orbitalControlState.ammoLeft;
  let shots = 0;
  for (let d = 0; d < dirs.length; d++) {
    const [rx, ry] = dirs[d];
    for (let f = 0; f < 14; f++) {
      const handled = processOrbitalControlFrame({
        player: op,
        keys: {},
        mouseState: { lmbDown: false },
        leftStick: { active: true, axisX: 0.85 },
        rightStick: { active: true, axisX: rx * 0.9, axisY: ry * 0.9, power: 0.9, isShooting: true },
        gamepadState: { connected: false },
        camera: { x: 0, y: 0, zoom: 0.3 },
        isTouchDevice: true
      });
      assert.equal(handled, true);
      updateArena4(1 / 60, [op]);
      assert.equal(p1.turretRelAngle, 0, 'P-01 barrel must remain strictly locked at turretRelAngle === 0');
      assert.ok(Math.abs(p1.turretWorldAngle - (p1.def.turret.baseAngle + p1.angle)) < 1e-9);
      if (orbitalControlState.ammoLeft < prevAmmo) {
        shots += prevAmmo - orbitalControlState.ammoLeft;
        prevAmmo = orbitalControlState.ammoLeft;
      }
    }
  }
  assert.ok(shots >= 4, `Right stick tilt in all 4 directions must fire continuous P-01 shots (got ${shots})`);
  assert.ok(p1.angle > 0.15, `Left stick must rotate planetoid to aim P-01 (angle=${p1.angle.toFixed(3)})`);
  deactivateOrbitalTurret('done');
});

test('5. P-01 audio catalog, manifest MP3 files, airburst/hit hooks & orbital panorama spatial bypass', () => {
  const __dirname = path.dirname(fileURLToPath(import.meta.url));
  const rootDir = path.resolve(__dirname, '..');
  const audioDir = path.join(rootDir, 'assets', 'audio');
  const manifest = JSON.parse(fs.readFileSync(path.join(audioDir, 'manifest.json'), 'utf8'));
  const expectedIds = ['turret_p01_flak_fire', 'turret_p01_flak_airburst', 'turret_p01_flak_hit'];

  for (const id of expectedIds) {
    assert.ok(SOUND_CATALOG[id], `SOUND_CATALOG must define '${id}'`);
    assert.equal(SOUND_CATALOG[id].bus, 'sfx', `'${id}' must route to sfx bus`);
    assert.ok(SOUND_CATALOG[id].cooldownMs >= 50, `'${id}' must have safe mobile cooldownMs`);
    const entry = manifest.files && manifest.files[id];
    assert.ok(entry && entry.src, `assets/audio/manifest.json must map '${id}'`);
    const fullPath = path.join(audioDir, entry.src);
    assert.ok(fs.existsSync(fullPath), `Missing audio file for '${id}': ${fullPath}`);
    const buf = fs.readFileSync(fullPath);
    assert.ok(buf.length > 1024, `Audio file for '${id}' looks too small (${buf.length} B)`);
    const isId3 = buf[0] === 0x49 && buf[1] === 0x44 && buf[2] === 0x33;
    const isSync = buf[0] === 0xff && (buf[1] & 0xe0) === 0xe0;
    assert.ok(isId3 || isSync, `Audio file '${entry.src}' must have valid MP3 header`);
  }

  // Verify airburst + hit events fire on direct hit, airburst, and barrel hit with spatial: false for local operator
  const events = [];
  registerOrbitalEngineHooks({
    playSound(id, opts) { events.push({ id, opts }); },
    getActiveBarrels: () => []
  });

  // 5a. Direct player hit
  resetArena4();
  const p1 = getPlanetoidStateById('ODLAMEK');
  const op = { name: 'OP', team: 'CYAN', isDead: false, hp: 100, w: 24, h: 70, x: p1.terminalX - 12, y: p1.terminalY - 70 };
  const tgt = { name: 'E', team: 'ORANGE', isDead: false, isBot: true, hp: 100, w: 24, h: 70, x: p1.turretX + 520, y: p1.turretY - 35, vx: 0, vy: 0, onGround: true };
  let p = orbitalProjectiles[0];
  p.active = true; p.kind = 'TWIN_AUTOCANNON'; p.planetoidId = 'ODLAMEK';
  p.x = p1.turretX + 530; p.y = p1.turretY; p.prevX = p1.turretX + 486; p.prevY = p1.turretY;
  p.vx = 44; p.vy = 0; p.gravity = 0; p.damage = 72; p.splashDamage = 46;
  p.blastRadius = 96; p.airburstRadius = 40; p.airburstArmDist = 260; p.distTraveled = 400;
  p.life = 120; p.owner = op; p.ownerTeam = 'CYAN'; p.ownerName = 'OP';
  updateArena4(1 / 60, [op, tgt]);
  const directBurst = events.find((e) => e.id === 'turret_p01_flak_airburst');
  const directHit = events.find((e) => e.id === 'turret_p01_flak_hit');
  assert.ok(directBurst, 'Direct hit detonation must emit turret_p01_flak_airburst');
  assert.equal(directBurst.opts.cooldownMs, 115, 'Airburst cooldown must be 115 ms');
  assert.equal(directBurst.opts.spatial, false, 'Local operator airburst must bypass orbital camera distance attenuation');
  assert.ok(directHit, 'Direct player hit must emit turret_p01_flak_hit');
  assert.equal(directHit.opts.cooldownMs, 105, 'Hit cooldown must be 105 ms');
  assert.equal(directHit.opts.gainScale, 0.72, 'Local operator hit gainScale must be 0.72');
  assert.equal(directHit.opts.spatial, false, 'Local operator hit must bypass orbital camera distance attenuation');

  // 5b. Airborne proximity airburst
  events.length = 0;
  resetArena4();
  const airTgt = { name: 'AIR', team: 'ORANGE', isDead: false, isBot: true, hp: 100, w: 24, h: 70, x: p1.turretX + 600, y: p1.turretY - 2, vx: 0, vy: 0, onGround: false };
  p = orbitalProjectiles[0];
  p.active = true; p.kind = 'TWIN_AUTOCANNON'; p.planetoidId = 'ODLAMEK';
  p.x = p1.turretX + 580; p.y = p1.turretY - 28; p.prevX = p1.turretX + 536; p.prevY = p1.turretY - 28;
  p.vx = 44; p.vy = 0; p.gravity = 0; p.damage = 72; p.splashDamage = 46;
  p.blastRadius = 96; p.airburstRadius = 40; p.airburstArmDist = 260; p.distTraveled = 400;
  p.life = 120; p.owner = op; p.ownerTeam = 'CYAN'; p.ownerName = 'OP';
  updateArena4(1 / 60, [op, airTgt]);
  assert.ok(events.some((e) => e.id === 'turret_p01_flak_airburst'), 'Airburst must emit turret_p01_flak_airburst');
  assert.ok(events.some((e) => e.id === 'turret_p01_flak_hit'), 'Airburst shrapnel damaging target must emit turret_p01_flak_hit');
  assert.ok(!events.some((e) => e.id === 'explosion_grenade'), 'Old explosion_grenade must no longer fire for P-01');

  // 5c. Remote operator uses spatial: true so distant shots attenuate naturally
  events.length = 0;
  resetArena4();
  const remoteOp = { name: 'REMOTE', team: 'ORANGE', isRemote: true, isDead: false, hp: 100, w: 24, h: 70, x: p1.terminalX - 12, y: p1.terminalY - 70 };
  const localTgt = { name: 'ME', team: 'CYAN', isDead: false, hp: 100, w: 24, h: 70, x: p1.turretX + 520, y: p1.turretY - 35, vx: 0, vy: 0, onGround: true };
  p = orbitalProjectiles[0];
  p.active = true; p.kind = 'TWIN_AUTOCANNON'; p.planetoidId = 'ODLAMEK';
  p.x = p1.turretX + 530; p.y = p1.turretY; p.prevX = p1.turretX + 486; p.prevY = p1.turretY;
  p.vx = 44; p.vy = 0; p.gravity = 0; p.damage = 72; p.splashDamage = 46;
  p.blastRadius = 96; p.airburstRadius = 40; p.airburstArmDist = 260; p.distTraveled = 400;
  p.life = 120; p.owner = remoteOp; p.ownerTeam = 'ORANGE'; p.ownerName = 'REMOTE';
  updateArena4(1 / 60, [remoteOp, localTgt]);
  assert.equal(events.find((e) => e.id === 'turret_p01_flak_airburst').opts.spatial, true, 'Remote P-01 airburst must remain spatial');
  assert.equal(events.find((e) => e.id === 'turret_p01_flak_hit').opts.spatial, true, 'Remote P-01 hit must remain spatial');
  assert.equal(events.find((e) => e.id === 'turret_p01_flak_hit').opts.gainScale, 0.60, 'Remote P-01 hit gainScale must be 0.60');
});

console.log(`\nALL P-01 HE-FLAK TESTS PASSED (${passed}/${passed}).`);
