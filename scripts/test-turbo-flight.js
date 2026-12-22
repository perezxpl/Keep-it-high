// =========================================================================
// TEST-TURBO-FLIGHT.JS
// Weryfikacja: paliwa 144, regeneracji 3.25, histerezy 8%, swobodnego lotu
// 360 deg (8 kierunkow + neutral), blokady strzalu i auto-facing w Turbo,
// pelnego przechylenia Iron Mana z lustrzana symetria (+1 / -1),
// odchylenia glowy przed siebie, geometrycznego przeswitu plomienia od nog
// (zwykly lot i Turbo), braku paska HUD, diegetycznych LED oraz audytu GPU.
// =========================================================================

import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '..');

globalThis.window = globalThis;
globalThis.addEventListener = () => {};
globalThis.removeEventListener = () => {};
globalThis.innerWidth = 1280;
globalThis.innerHeight = 720;
globalThis.devicePixelRatio = 1;
globalThis.document = {
  createElement: () => ({
    getContext: () => null,
    width: 1280,
    height: 720,
    style: {}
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
globalThis.performance = { now: () => 1000 };
globalThis.localStorage = { getItem: () => null, setItem: () => {}, removeItem: () => {} };

const { CONFIG } = await import('../js/config.js');
await import('../js/world.js');
const { createPlayerInstance } = await import('../js/player/state.js');
const { RaptorClass, applyRaptorJetpackThrust, ensureRaptorFlightState, updateRaptorFlightTimers } = await import('../js/classes/aero.js');
const { StrikerClass } = await import('../js/classes/striker.js');
const { MOVEMENT_FEEL_CONFIG, applyLandingFeedback } = await import('../js/player/movementFeel.js');
const { resetCombatantMatchState } = await import('../js/player/matchReset.js');
const {
  TURBO_FLIGHT_CONFIG,
  resetTurboFlightState,
  updatePcShiftTurboHold,
  syncTurboFlightLifecycle,
  updatePlayerTurboFlight,
  getTurboBodyRotation
} = await import('../js/player/turboFlight.js');
const { startPlayerRoll } = await import('../js/player/roll.js');
const { triggerPlayerShoot } = await import('../js/input/playerController.js');
const { WEAPONS } = await import('../js/weapons.js');
const {
  handleActionButtonTouchStart,
  tickActionButtonHold,
  handleActionButtonTouchEnd
} = await import('../js/mobileControls.js');
const { solve2BoneIK } = await import('../js/player/ik.js');
const { resolveBasePoseTargets } = await import('../js/player/renderer/poseTargets.js');
const { smoothAndFinalizePose } = await import('../js/player/renderer/poseSolver.js');
const { computeJetpackNozzleGeometry, getJetpackNozzlePos } = await import('../js/player/limbs/equipment.js');
const { drawJetpackThrustPlume, getJetpackFlamePalette } = await import('../js/player/jetpack.js');

const RAD_TO_DEG = 180 / Math.PI;

function makeFlyer(overrides = {}) {
  const p = createPlayerInstance({
    x: 500,
    y: 800,
    w: 26,
    h: 72,
    vx: 0,
    vy: 0,
    facing: 1,
    onGround: false,
    isJumping: true,
    isBot: false,
    name: 'TurboTester',
    team: 'CYAN',
    currentClass: StrikerClass,
    equipment: { jetpack: true, rocketBoots: false },
    ...overrides
  });
  ensureRaptorFlightState(p);
  return p;
}

function minSegToRayDist(ax, ay, bx, by, ox, oy, dx, dy, maxLen) {
  let minD = Infinity;
  const vx = bx - ax;
  const vy = by - ay;
  const l2 = vx * vx + vy * vy || 1;
  for (let t = 0; t <= maxLen; t += 0.5) {
    const px = ox + dx * t;
    const py = oy + dy * t;
    const u = Math.max(0, Math.min(1, ((px - ax) * vx + (py - ay) * vy) / l2));
    const cx = ax + u * vx;
    const cy = ay + u * vy;
    const d = Math.hypot(px - cx, py - cy);
    if (d < minD) minD = d;
  }
  return minD;
}

// 1. Pojemnosc paliwa 144 i regeneracja 3.25
{
  assert.equal(CONFIG.JETPACK_MAX_FUEL, 144, 'CONFIG.JETPACK_MAX_FUEL powinno wynosic 144');
  assert.equal(TURBO_FLIGHT_CONFIG.BASE_MAX_FUEL, 144, 'TURBO_FLIGHT_CONFIG.BASE_MAX_FUEL powinno wynosic 144');
  assert.equal(StrikerClass.stats.jetMax, 144, 'StrikerClass.stats.jetMax powinno wynosic 144');
  assert.equal(RaptorClass.stats.jetMax, 144, 'RaptorClass.stats.jetMax powinno wynosic 144');
  assert.equal(MOVEMENT_FEEL_CONFIG.LANDING_JET_FUEL_REGEN, 3.25, 'LANDING_JET_FUEL_REGEN powinno wynosic 3.25');
  assert.equal(TURBO_FLIGHT_CONFIG.FUEL_BURN_PER_FRAME, 1.48, 'FUEL_BURN_PER_FRAME powinno wynosic 1.48');

  const fresh = createPlayerInstance({ x: 300, y: 300, currentClass: StrikerClass });
  assert.equal(fresh.jetMax, 144);
  assert.equal(fresh.jetFuel, 144);

  fresh.jetFuel = 17;
  resetCombatantMatchState(fresh);
  assert.equal(fresh.jetMax, 144);
  assert.equal(fresh.jetFuel, 144);
  assert.equal(fresh.isTurboFlying, false);
  assert.equal(fresh.turboIntensity, 0);
  assert.equal(fresh.turboFlightAngle, 0);
}

// 2. Histereza 8% (11.52 / 144) oraz blokady na ziemi / w przewrocie / po smierci
{
  const onGroundP = makeFlyer({ onGround: true, isJumping: false, jetFuel: 144 });
  assert.equal(updatePlayerTurboFlight(onGroundP, { turboHoldActive: true, keys: { right: true } }), false);
  assert.equal(onGroundP.isTurboFlying, false);

  const rollingP = makeFlyer({ isRolling: true, jetFuel: 144 });
  assert.equal(updatePlayerTurboFlight(rollingP, { turboHoldActive: true, keys: { right: true } }), false);
  assert.equal(rollingP.isTurboFlying, false);
  assert.equal(getTurboBodyRotation(rollingP), 0, 'Przewrot musi zerowac obrot Turbo');

  const deadP = makeFlyer({ isDead: true, jetFuel: 144 });
  assert.equal(updatePlayerTurboFlight(deadP, { turboHoldActive: true, keys: { right: true } }), false);

  const belowMin = makeFlyer({ jetFuel: 11.4 });
  assert.equal(updatePlayerTurboFlight(belowMin, { turboHoldActive: true, keys: { right: true } }), false);
  assert.equal(belowMin.isTurboFlying, false);

  const atMin = makeFlyer({ jetFuel: 11.52 });
  let activeFrames = 0;
  for (let i = 0; i < 20; i++) {
    const active = updatePlayerTurboFlight(atMin, { turboHoldActive: true, keys: { right: true } });
    if (active) activeFrames++;
    else break;
  }
  assert.ok(activeFrames >= 7 && activeFrames <= 9, `Turbo z 11.52 paliwa powinno dzialac 7-9 klatek (bylo: ${activeFrames})`);
  assert.equal(atMin.jetFuel, 0);
  assert.equal(atMin.isTurboFlying, false);
}

// 3. Swobodny lot 360 deg (8 kierunkow E, W, N, S, NE, NW, SE, SW + neutral) i blokada strzalu
{
  const DIRS = [
    { name: 'E',  ax: 1,  ay: 0,  expAngleRange: [78, 95],   expFacing: 1 },
    { name: 'W',  ax: -1, ay: 0,  expAngleRange: [-95, -78], expFacing: -1 },
    { name: 'N',  ax: 0,  ay: -1, expAngleRange: [-8, 8],    expFacing: 1 },
    { name: 'S',  ax: 0,  ay: 1,  expAngleRange: [160, 175], expFacing: 1 },
    { name: 'NE', ax: Math.SQRT1_2,  ay: -Math.SQRT1_2, expAngleRange: [38, 52],    expFacing: 1 },
    { name: 'NW', ax: -Math.SQRT1_2, ay: -Math.SQRT1_2, expAngleRange: [-52, -38],  expFacing: -1 },
    { name: 'SE', ax: Math.SQRT1_2,  ay: Math.SQRT1_2,  expAngleRange: [125, 145],  expFacing: 1 },
    { name: 'SW', ax: -Math.SQRT1_2, ay: Math.SQRT1_2,  expAngleRange: [-145, -125], expFacing: -1 }
  ];

  const dirAngles = {};
  for (const d of DIRS) {
    const p = makeFlyer({ jetFuel: 144, y: 900, vx: 0, vy: 0, facing: 1 });
    for (let f = 0; f < 20; f++) {
      updateRaptorFlightTimers(p);
      const ok = updatePlayerTurboFlight(p, {
        turboHoldActive: true,
        leftStick: { active: true, axisX: d.ax, axisY: d.ay }
      });
      assert.equal(ok, true, `${d.name}: Turbo musi byc aktywne`);
      // Brak podwojnego poboru paliwa przy jednoczesnym wywolaniu applyRaptorJetpackThrust
      applyRaptorJetpackThrust(p, { isFlightActive: true, isKeyFlight: true, keys: { up: true } });
      p.vy += CONFIG.GRAVITY;
      p.x += p.vx;
      p.y += p.vy;
      assert.ok(Number.isFinite(p.vx) && Number.isFinite(p.vy), `${d.name}: brak NaN`);
    }

    const spd = Math.hypot(p.vx, p.vy);
    assert.ok(spd >= 11.5, `${d.name}: predkosc (${spd.toFixed(2)}) musi byc >= 11.5 px/kl.`);

    const dot = Math.max(-1, Math.min(1, (p.vx * d.ax + p.vy * d.ay) / spd));
    const errDeg = Math.acos(dot) * RAD_TO_DEG;
    assert.ok(errDeg <= 12, `${d.name}: blad kata (${errDeg.toFixed(2)} deg) musi byc <= 12 deg`);

    if (d.name === 'E' || d.name === 'W') {
      assert.ok(Math.abs(p.vy) <= 0.6, `${d.name}: lot poziomy bez opadania pod grawitacja (|vy|=${Math.abs(p.vy).toFixed(2)})`);
    }
    if (d.name === 'S' || d.name === 'SE' || d.name === 'SW') {
      assert.ok(p.vy >= 9.0, `${d.name}: nurkowanie musi dawac realny lot w dol (vy=${p.vy.toFixed(2)})`);
    }
    assert.equal(p.facing, d.expFacing, `${d.name}: auto-facing musi wynosic ${d.expFacing}`);
    assert.ok(Math.abs((144 - p.jetFuel) - 20 * 1.48) < 0.05, `${d.name}: brak podwojnego poboru paliwa`);

    const angleDeg = getTurboBodyRotation(p) * RAD_TO_DEG;
    dirAngles[d.name] = angleDeg;
    assert.ok(
      angleDeg >= d.expAngleRange[0] && angleDeg <= d.expAngleRange[1],
      `${d.name}: turboFlightAngleDeg (${angleDeg.toFixed(2)}) poza zakresem [${d.expAngleRange[0]}, ${d.expAngleRange[1]}]`
    );
  }

  // Idealna lustrzana symetria katow prawo vs lewo
  assert.ok(Math.abs(dirAngles.E + dirAngles.W) < 0.25, `Symetria E/W: ${dirAngles.E.toFixed(2)} vs ${dirAngles.W.toFixed(2)}`);
  assert.ok(Math.abs(dirAngles.NE + dirAngles.NW) < 0.25, `Symetria NE/NW: ${dirAngles.NE.toFixed(2)} vs ${dirAngles.NW.toFixed(2)}`);
  assert.ok(Math.abs(dirAngles.SE + dirAngles.SW) < 0.25, `Symetria SE/SW: ${dirAngles.SE.toFixed(2)} vs ${dirAngles.SW.toFixed(2)}`);

  // Neutralny drazek (0, 0) -> czyste wznoszenie w gore (vy <= -9.5)
  const neutralP = makeFlyer({ jetFuel: 144, y: 900, vx: 2.0, vy: 0 });
  for (let f = 0; f < 20; f++) {
    updateRaptorFlightTimers(neutralP);
    updatePlayerTurboFlight(neutralP, { turboHoldActive: true, keys: {} });
    neutralP.vy += CONFIG.GRAVITY;
    neutralP.x += neutralP.vx;
    neutralP.y += neutralP.vy;
  }
  assert.ok(neutralP.vy <= -9.5, `Neutralny drazek musi wznosic vy <= -9.5 (bylo: ${neutralP.vy.toFixed(2)})`);
  assert.ok(Math.abs(getTurboBodyRotation(neutralP) * RAD_TO_DEG) <= 8, 'Neutralny lot w gore utrzymuje pion <= 8 deg');

  // Szybkie wyhamowanie spadania (vy = +6.0 -> wznoszenie w <= 5 kl.)
  const fallP = makeFlyer({ jetFuel: 144, y: 600, vx: 0, vy: 6.0 });
  let reversedIn = 0;
  for (let f = 1; f <= 10; f++) {
    updatePlayerTurboFlight(fallP, { turboHoldActive: true, keys: {} });
    fallP.vy += CONFIG.GRAVITY;
    if (fallP.vy < 0 && reversedIn === 0) reversedIn = f;
  }
  assert.ok(reversedIn > 0 && reversedIn <= 5, `Fall arrest powinien odwrocic spadanie w <= 5 klatek (bylo: ${reversedIn})`);

  // Blokada strzalu podczas isTurboFlying === true
  const shootP = makeFlyer({ jetFuel: 144, currentWeapon: WEAPONS.AK47 });
  shootP.ammo = { AK47: { magSize: 30, currentAmmo: 30, reserveAmmo: 90, isReloading: false } };
  shootP.shootCooldown = 0;
  updatePlayerTurboFlight(shootP, { turboHoldActive: true, keys: { right: true } });
  assert.equal(shootP.isTurboFlying, true);
  assert.equal(shootP.isAiming, false, 'W Turbo isAiming musi byc false');
  triggerPlayerShoot(shootP, WEAPONS.AK47);
  assert.equal(shootP.ammo.AK47.currentAmmo, 30, 'Strzal z broni palnej musi byc zablokowany podczas isTurboFlying');
}

// 4. Poza Iron Mana: glowa patrzy przed siebie w locie poziomym (+1/-1) i plynny powrot do 0 deg po puszczeniu
{
  const headPitches = {};
  for (const dir of [1, -1]) {
    const p = makeFlyer({ jetFuel: 144, vx: 0, vy: 0, facing: dir, yaw: dir < 0 ? Math.PI : 0 });
    const floorY = 900;
    for (let f = 0; f < 25; f++) {
      updatePlayerTurboFlight(p, {
        turboHoldActive: true,
        leftStick: { active: true, axisX: dir, axisY: 0 }
      });
      p.vy += CONFIG.GRAVITY;
      p.yaw = dir < 0 ? Math.PI : 0;
      const hipX = p.x + p.w * 0.5;
      const hipY = p.y + p.h - 40 + (p.pelvisY ?? -11.8);
      const targets = resolveBasePoseTargets(p, hipX, hipX, hipY, floorY, floorY - 3.5, floorY, Math.abs(p.vx), false, dir, dir > 0, dir, 0, false);
      smoothAndFinalizePose(p, targets, hipX, floorY - 3.5, Math.abs(p.vx), false, dir, 0, dir, dir > 0);
    }
    headPitches[dir] = p.pose.headPitch;
    assert.ok(
      p.pose.headPitch < -0.35,
      `Glowa w locie poziomym (facing=${dir}) musi odchylac sie w gore lokalnie < -0.35 rad (bylo: ${p.pose.headPitch.toFixed(3)})`
    );
    assert.ok(
      Math.abs(p.pose.torsoTilt) < 0.08,
      `Kregoslup w Iron Man Turbo powinien byc prosty wewnatrz obroconego rigu (bylo: ${p.pose.torsoTilt.toFixed(3)})`
    );

    // Po puszczeniu Turbo kąt i turboIntensity plynnie wracaja do 0
    for (let f = 0; f < 8; f++) {
      updatePlayerTurboFlight(p, { turboHoldActive: false, keys: {} });
    }
    assert.equal(p.turboIntensity, 0, 'Po puszczeniu Turbo turboIntensity wraca do 0');
    assert.equal(getTurboBodyRotation(p), 0, 'Po puszczeniu Turbo obrot rigu wraca do 0 deg');
  }
  assert.ok(
    Math.abs(headPitches[1] - headPitches[-1]) < 0.03,
    `Symetria headPitch w locie poziomym: +1=${headPitches[1].toFixed(3)} vs -1=${headPitches[-1].toFixed(3)}`
  );
}

// 5. Geometryczny test przeswitu plomienia z dyszy wzgledem nog (zwykly lot i Turbo, facing +1 i -1)
{
  const waistHalfW = 5.02;
  const modes = [
    { name: 'NORMAL_FLIGHT', isTurbo: false, vx: 6.5, vy: -3.2, plumeLen: 28 },
    { name: 'TURBO_IRONMAN', isTurbo: true,  vx: 13.4, vy: 0.0, plumeLen: 60 }
  ];

  for (const m of modes) {
    for (const facing of [1, -1]) {
      const p = makeFlyer({
        jetFuel: 144,
        vx: m.vx * facing,
        vy: m.vy,
        facing,
        yaw: facing < 0 ? Math.PI : 0
      });
      p.isJetpacking = true;
      p.isTurboFlying = m.isTurbo;
      p.turboIntensity = m.isTurbo ? 1.0 : 0.0;
      p.turboFlightAngle = m.isTurbo ? (facing * Math.PI * 0.5) : 0;
      p.raptorFlight.nozzleAngleOffset = m.isTurbo ? 0 : (facing * 0.12);
      p.torsoTilt = m.isTurbo ? 0 : (facing * 0.25);

      const floorY = 900;
      const hipX = p.x + p.w * 0.5;
      const hipY = p.y + p.h - 40 + (p.pelvisY ?? -11.8);
      for (let f = 0; f < 25; f++) {
        const targets = resolveBasePoseTargets(p, hipX, hipX, hipY, floorY, floorY - 3.5, floorY, Math.abs(p.vx), false, facing, facing > 0, facing, 0, false);
        smoothAndFinalizePose(p, targets, hipX, floorY - 3.5, Math.abs(p.vx), false, facing, 0, facing, facing > 0);
      }

      const geo = computeJetpackNozzleGeometry(p, facing, waistHalfW, false);
      const localPlumeBackX = geo.plumeDx * facing;
      assert.ok(
        localPlumeBackX < -0.30,
        `${m.name} (facing=${facing}): plomien musi odchodzic w tyl od ciala (plumeDx*facing=${localPlumeBackX.toFixed(3)} >= -0.30)`
      );

      // Transformuj nogi do ukladu lokalnego tulowia (obroconego o pose.torsoTilt wokol (hipX, hipY))
      const tTilt = p.pose.torsoTilt || 0;
      const cosT = Math.cos(-tTilt);
      const sinT = Math.sin(-tTilt);
      const toTorsoLocal = (wx, wy) => {
        const dx = wx - hipX;
        const dy = wy - hipY;
        return { x: dx * cosT - dy * sinT, y: dx * sinT + dy * cosT };
      };

      const ikFront = solve2BoneIK(hipX, hipY, p.pose.footFrontX, Math.max(hipY + 6, p.pose.footFrontY), p.thighLen, p.shinLen, facing, -1, false);
      const ikBack = solve2BoneIK(hipX, hipY, p.pose.footBackX, Math.max(hipY + 6, p.pose.footBackY), p.thighLen, p.shinLen, facing, -1, false);

      const fKnee = toTorsoLocal(ikFront.kneeX, ikFront.kneeY);
      const fFoot = toTorsoLocal(ikFront.footX, ikFront.footY);
      const bKnee = toTorsoLocal(ikBack.kneeX, ikBack.kneeY);
      const bFoot = toTorsoLocal(ikBack.footX, ikBack.footY);

      const dFThigh = minSegToRayDist(0, 0, fKnee.x, fKnee.y, geo.nozzleX, geo.nozzleY, geo.plumeDx, geo.plumeDy, m.plumeLen);
      const dFShin  = minSegToRayDist(fKnee.x, fKnee.y, fFoot.x, fFoot.y, geo.nozzleX, geo.nozzleY, geo.plumeDx, geo.plumeDy, m.plumeLen);
      const dBThigh = minSegToRayDist(0, 0, bKnee.x, bKnee.y, geo.nozzleX, geo.nozzleY, geo.plumeDx, geo.plumeDy, m.plumeLen);
      const dBShin  = minSegToRayDist(bKnee.x, bKnee.y, bFoot.x, bFoot.y, geo.nozzleX, geo.nozzleY, geo.plumeDx, geo.plumeDy, m.plumeLen);
      const minClearance = Math.min(dFThigh, dFShin, dBThigh, dBShin);

      assert.ok(
        minClearance > 7.5,
        `${m.name} (facing=${facing}): plomien zbyt blisko nog (minClearance=${minClearance.toFixed(2)}px <= 7.5px; fT=${dFThigh.toFixed(1)}, fS=${dFShin.toFixed(1)}, bT=${dBThigh.toFixed(1)}, bS=${dBShin.toFixed(1)})`
      );

      const worldNoz = getJetpackNozzlePos(p);
      assert.ok(Number.isFinite(worldNoz.x) && Number.isFinite(worldNoz.y) && Number.isFinite(worldNoz.angle), 'getJetpackNozzlePos bez NaN');
    }
  }
}

// 6. Wejscia PC (Shift hold >= 150ms) i mobile (turboFlightHold) + resety ladowanie/przewrot
{
  const session = { shiftAirHoldStart: -1, shiftTurboHold: false, shiftTurboLockedUntilRelease: false };
  const keys = { shift: true };
  assert.equal(updatePcShiftTurboHold(session, keys, true, false, 1000), false);
  assert.equal(updatePcShiftTurboHold(session, keys, true, false, 1140), false);
  assert.equal(updatePcShiftTurboHold(session, keys, true, false, 1150), true);
  assert.equal(updatePcShiftTurboHold(session, keys, false, false, 1200), false);
  keys.shift = false;
  assert.equal(updatePcShiftTurboHold(session, keys, true, false, 1250), false);

  const mp = makeFlyer({ jetFuel: 144 });
  handleActionButtonTouchStart(77, 100, 100, mp, 2000);
  assert.equal(tickActionButtonHold(mp, 2100), false);
  assert.equal(tickActionButtonHold(mp, 2180), true);
  assert.equal(mp.turboFlightHold, true);
  assert.equal(updatePlayerTurboFlight(mp, { turboHoldActive: mp.turboFlightHold }), true);
  assert.equal(mp.isTurboFlying, true);
  handleActionButtonTouchEnd(77, false, mp);
  assert.equal(mp.turboFlightHold, false);

  const landP = makeFlyer({ jetFuel: 144 });
  updatePlayerTurboFlight(landP, { turboHoldActive: true, keys: { right: true } });
  landP.onGround = true;
  applyLandingFeedback(landP, 4.0, { wasGrounded: false, regenFuel: false });
  assert.equal(landP.isTurboFlying, false);
  assert.equal(landP.turboIntensity, 0);
  assert.equal(landP.turboFlightAngle, 0);

  const rollP = makeFlyer({ jetFuel: 144, onGround: false, isJumping: true });
  updatePlayerTurboFlight(rollP, { turboHoldActive: true, keys: { right: true } });
  rollP.isRolling = true;
  syncTurboFlightLifecycle(rollP);
  assert.equal(rollP.isTurboFlying, false);
  assert.equal(rollP.turboIntensity, 0);

  const groundRollP = makeFlyer({ jetFuel: 144, onGround: true, isJumping: false });
  groundRollP.isTurboFlying = true;
  groundRollP.turboIntensity = 0.8;
  assert.equal(startPlayerRoll(groundRollP, 1), true);
  syncTurboFlightLifecycle(groundRollP);
  assert.equal(groundRollP.isTurboFlying, false);
  assert.equal(groundRollP.turboIntensity, 0);
  resetTurboFlightState(rollP);
}

// 7. Audyt GPU + brak ekranowego paska HUD + diegetyczne LED na jetpacku
{
  let linearGradCalls = 0;
  let radialGradCalls = 0;
  let maxShadowBlur = 0;
  let filterSet = 0;
  let setTransformCalls = 0;
  let strokeCalls = 0;
  const mockCtx = {
    _shadowBlur: 0,
    set shadowBlur(v) {
      this._shadowBlur = v;
      if (v > maxShadowBlur) maxShadowBlur = v;
    },
    get shadowBlur() { return this._shadowBlur; },
    set filter(_v) { filterSet++; },
    createLinearGradient() { linearGradCalls++; return { addColorStop() {} }; },
    createRadialGradient() { radialGradCalls++; return { addColorStop() {} }; },
    setTransform() { setTransformCalls++; },
    save() {},
    restore() {},
    translate() {},
    rotate() {},
    beginPath() {},
    moveTo() {},
    lineTo() {},
    quadraticCurveTo() {},
    ellipse() {},
    closePath() {},
    fill() {},
    stroke() { strokeCalls++; }
  };

  const pal = getJetpackFlamePalette('#f97316');
  drawJetpackThrustPlume(mockCtx, 100, 100, 6.4, Math.PI / 2 + 0.50, 1.3, pal, {
    dynamicRaptor: true,
    boost: true,
    jukeBoost: false,
    turboIntensity: 1.0
  });
  assert.equal(linearGradCalls, 0);
  assert.equal(radialGradCalls, 0);
  assert.equal(maxShadowBlur, 0);
  assert.equal(filterSet, 0);
  assert.equal(setTransformCalls, 0);
  assert.ok(strokeCalls >= 1);

  const hudSrc = fs.readFileSync(path.join(ROOT_DIR, 'js/ui/hudCanvas.js'), 'utf8');
  const mobileHudSrc = fs.readFileSync(path.join(ROOT_DIR, 'js/ui/mobileTopHud.js'), 'utf8');
  const equipSrc = fs.readFileSync(path.join(ROOT_DIR, 'js/player/limbs/equipment.js'), 'utf8');

  for (const forbidden of ['showJetBar', 'isTurboHud', 'PASEK PALIWA JETPACK']) {
    assert.ok(!hudSrc.includes(forbidden), `hudCanvas.js nie moze zawierac ${forbidden}`);
    assert.ok(!mobileHudSrc.includes(forbidden), `mobileTopHud.js nie moze zawierac ${forbidden}`);
  }
  assert.ok(equipSrc.includes('p.jetMax || 144'));
  assert.ok(equipSrc.includes('turboInt > 0.15') && equipSrc.includes('#7ef9ff') && equipSrc.includes('#00e5ff'));
}

console.log('[PASS] test-turbo-flight: lot 360 deg (8 kierunkow + neutral), przechylenie Iron Mana (+1/-1), glowa, przeswit plomienia od nog, blokada strzalu, paliwo 144, brak HUD i audyt GPU OK.');
