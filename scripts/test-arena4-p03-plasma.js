// =========================================================================
// TEST: ARENA 4 - P-03 BASTION (5s LADOWANIE + 30s PROMIEN GODZILLI + TERMINALE P-01..P-03)
// Weryfikuje:
// 1. Pelny harmonogram faz P-03: IDLE -> CHARGING (0..4s 4 segmenty obu cewek po 1s,
//    4.00..4.45s pasek obudowy, 4.45..4.85s szyny lufy, 4.85..5.00s glowica) ->
//    FIRING (30.0s ciagly promien bez trzymania przycisku, aktualizacja x1,y1,x2,y2,
//    czas sesji 42s dla P-03 przy niezmienionym 16s dla P-01/P-02) -> COOLDOWN (3s) -> IDLE,
//    weryfikacja wszystkich ID audio w SOUND_CATALOG oraz throttling basu podczas 30s.
// 2. Czyste przerwanie ladowania, reczne WYJDZ w trakcie promienia oraz smierc operatora.
// 3. Multi-pierce (~320 DPS), sonic pushback, erupcja 145 px na skale (~130 DPS),
//    detonacja beczek, brak samobojczego trafienia we wlasna kazamate P-03 oraz
//    stabilnosc pul czasteczek przez pelne 30 s symulacji.
// 4. Aktywne vs standby terminale WSZYSTKICH 3 dzial (P-01, P-02, P-03):
//    audyt spyCtx (swiecacy ekran + telemetria + 4 kontrolki + poswiata vs standby).
// 5. Pelny audyt spyCtx na zoom=0.115 i z bliska (IDLE, t=1.5s, t=4.5s, t=4.92s,
//    FIRING t=10s i t=29s): czerwone maski w IDLE, sekwencyjne zapalanie, promien Godzilli,
//    brak linii lasera celowniczego, 0 NaN, 0 shadowBlur, 0 gradientow, 0 ctx.filter.
// =========================================================================

import assert from 'node:assert/strict';
import { ARENA_4_PLANETOID_DEFS, ARENA_4_PLATFORMS } from '../js/arenas/arena4/layout.js';
import { planetoidStates, getPlanetoidStateById } from '../js/arenas/arena4/planetoidPhysics.js';
import {
  ORBITAL_CONTROL_DURATION,
  P03_CONTROL_DURATION,
  orbitalControlState,
  orbitalBeams,
  orbitalPlasmaSparks,
  orbitalPlasmaRings,
  activateOrbitalTurretAtTerminal,
  deactivateOrbitalTurret,
  feedOrbitalInput
} from '../js/arenas/arena4/planetoidStrike.js';
import {
  PLASMA_P03_LIGHT_ZONES,
  MAX_PLASMA_SPARKS,
  MAX_PLASMA_RINGS,
  MAX_PLASMA_SCORCHES,
  MAX_PLASMA_CHUNKS,
  MAX_PLASMA_SMOKE,
  orbitalPlasmaScorches,
  orbitalPlasmaChunks,
  orbitalPlasmaSmoke,
  resetPlasmaFx,
  drawP03HousingReactorLights,
  drawP03BarrelEnergyLights,
  drawP03MuzzleChargeVfx,
  drawP03GodzillaBeamAndFx,
  drawPlasmaScorchesForPlanetoid,
  drawPlasmaDustAndDebris
} from '../js/arenas/arena4/plasmaFx.js';
import {
  drawBakedTerminalConsoleOverlay,
  drawPlanetoidTerminalAndBulkhead,
  drawPlanetoidMovingBarrels,
  drawPlanetoidTurretAimAndMuzzleFx
} from '../js/arenas/arena4/turretRenderer.js';
import { drawArena4Background, drawArena4Foreground } from '../js/arenas/arena4/renderer.js';
import { resetArena4, updateArena4 } from '../js/arenas/arena4/index.js';
import { registerOrbitalEngineHooks } from '../js/killstreaks/arenaSpecialBridge.js';
import { SOUND_CATALOG } from '../js/audio/state.js';

let passed = 0;
function test(name, fn) {
  try {
    fn();
    console.log(`[PASS] ${name}`);
    passed++;
  } catch (err) {
    console.error(`[FAIL] ${name}`);
    throw err;
  }
}

function makeSpyCtx(w = 1280, h = 720) {
  let nanCount = 0;
  let maxShadowBlur = 0;
  let gradientCalls = 0;
  let filterUsed = false;
  let setLineDashCalls = 0;
  let strokeCalls = 0;
  let fillCalls = 0;
  let fillRectCalls = 0;
  let arcCalls = 0;
  let clipCalls = 0;
  let lighterCount = 0;
  const fillColors = new Set();
  const strokeColors = new Set();
  let _sb = 0;
  let _flt = 'none';
  let _comp = 'source-over';
  let _fs = '#000';
  let _ss = '#000';

  function checkArgs(a) {
    for (let i = 0; i < a.length; i++) {
      if (typeof a[i] === 'number' && !Number.isFinite(a[i])) nanCount++;
    }
  }

  const ctx = {
    canvas: { width: w, height: h, clientWidth: w, clientHeight: h },
    lineWidth: 1,
    lineCap: 'butt',
    font: '10px monospace',
    textAlign: 'left',
    textBaseline: 'top',
    globalAlpha: 1,
    get fillStyle() { return _fs; },
    set fillStyle(v) { _fs = v; },
    get strokeStyle() { return _ss; },
    set strokeStyle(v) { _ss = v; },
    get globalCompositeOperation() { return _comp; },
    set globalCompositeOperation(v) {
      _comp = v;
      if (v === 'lighter') lighterCount++;
    },
    get shadowBlur() { return _sb; },
    set shadowBlur(v) { _sb = v; if (v > maxShadowBlur) maxShadowBlur = v; },
    get filter() { return _flt; },
    set filter(v) { _flt = v; if (v && v !== 'none') filterUsed = true; },
    save() {},
    restore() {},
    translate(...a) { checkArgs(a); },
    rotate(...a) { checkArgs(a); },
    scale(...a) { checkArgs(a); },
    setTransform(...a) { checkArgs(a); },
    setLineDash() { setLineDashCalls++; },
    beginPath() {},
    closePath() {},
    clip() { clipCalls++; },
    moveTo(...a) { checkArgs(a); },
    lineTo(...a) { checkArgs(a); },
    arc(...a) { checkArgs(a); arcCalls++; },
    fill() { fillCalls++; if (typeof _fs === 'string') fillColors.add(_fs.toLowerCase()); },
    stroke() { strokeCalls++; if (typeof _ss === 'string') strokeColors.add(_ss.toLowerCase()); },
    fillRect(...a) { checkArgs(a); fillRectCalls++; if (typeof _fs === 'string') fillColors.add(_fs.toLowerCase()); },
    strokeRect(...a) { checkArgs(a); strokeCalls++; if (typeof _ss === 'string') strokeColors.add(_ss.toLowerCase()); },
    drawImage(_i, ...a) { checkArgs(a); },
    fillText(_t, ...a) { checkArgs(a); },
    createLinearGradient() { gradientCalls++; return { addColorStop() {} }; },
    createRadialGradient() { gradientCalls++; return { addColorStop() {} }; }
  };

  return {
    ctx,
    stats() {
      return {
        nanCount,
        maxShadowBlur,
        gradientCalls,
        filterUsed,
        setLineDashCalls,
        strokeCalls,
        fillCalls,
        fillRectCalls,
        arcCalls,
        clipCalls,
        lighterCount,
        totalDraws: strokeCalls + fillCalls + fillRectCalls,
        fillColors,
        strokeColors
      };
    }
  };
}

function makeOperator(ps) {
  return {
    name: 'OP_P03',
    team: 'ORANGE',
    isDead: false,
    hp: 100,
    w: 24,
    h: 70,
    x: ps.terminalX - 12,
    y: ps.terminalY - 70,
    vx: 0,
    vy: 0
  };
}

// -------------------------------------------------------------------------
// 1. Harmonogram faz P-03 (5.0 s -> 30.0 s ciagly promien -> 3.0 s cooldown),
//    czas sesji terminala (42s P-03 vs 16s P-01/P-02), audio w SOUND_CATALOG, stabilnosc pul
// -------------------------------------------------------------------------
test('1. P-03 5.0s two-stage charge -> 30.0s continuous Godzilla beam -> 3.0s cooldown, 42s session, valid audio & pool stability', () => {
  resetArena4();

  // P-01 i P-02 zachowuja 16.0 s bez zmian
  assert.equal(ORBITAL_CONTROL_DURATION, 16.0);
  const shard = getPlanetoidStateById('ODLAMEK');
  const op1 = makeOperator(shard);
  assert.equal(activateOrbitalTurretAtTerminal(op1, { planetoidId: 'ODLAMEK' }), true);
  assert.equal(orbitalControlState.duration, 16.0, 'P-01 session duration must stay 16.0s');
  deactivateOrbitalTurret('test');

  const mine = getPlanetoidStateById('KOPALNIA');
  const op2 = makeOperator(mine);
  assert.equal(activateOrbitalTurretAtTerminal(op2, { planetoidId: 'KOPALNIA' }), true);
  assert.equal(orbitalControlState.duration, 16.0, 'P-02 session duration must stay 16.0s');
  deactivateOrbitalTurret('test');

  // P-03 konfiguracja
  const p3Def = ARENA_4_PLANETOID_DEFS[2].turret;
  assert.equal(p3Def.chargeTime, 5.0);
  assert.equal(p3Def.beamDuration, 30.0);
  assert.equal(p3Def.cooldownDuration, 3.0);
  assert.equal(p3Def.controlDuration, 42.0);
  assert.equal(p3Def.beamDps, 320);
  assert.equal(p3Def.beamHalfWidth, 50);
  assert.equal(p3Def.impactRadius, 145);
  assert.equal(p3Def.impactDps, 130);
  assert.equal(p3Def.maxAmmo, 1);
  assert.equal(P03_CONTROL_DURATION, 42.0);

  const playedSounds = [];
  const shakes = [];
  registerOrbitalEngineHooks({
    playSound(id, opts) { playedSounds.push({ id, opts }); },
    screenShake(v) { shakes.push(v); },
    addLight() {},
    spawnSparks() {},
    combatFeed() {}
  });

  const bastion = getPlanetoidStateById('BASTION');
  const op = makeOperator(bastion);
  assert.equal(bastion.plasmaPhase, 'IDLE');
  assert.equal(activateOrbitalTurretAtTerminal(op, { planetoidId: 'BASTION' }), true);
  assert.equal(orbitalControlState.duration, 42.0, 'P-03 must have dedicated 42s terminal session');

  // Pomijamy wstepny 0.15 s fireCooldown przy wejsciu do terminala
  for (let i = 0; i < 10; i++) {
    feedOrbitalInput(0, 'WORLD', bastion.turretX - 1800, bastion.turretY, false);
    updateArena4(1 / 60, [op]);
  }
  assert.equal(bastion.plasmaPhase, 'IDLE');

  // Symulacja dokladnego 5.0 s ladowania (dt = 1/60 s)
  const seenStages = new Set();
  let firedAtSec = -1;
  for (let f = 1; f <= 315; f++) {
    feedOrbitalInput(0, 'WORLD', bastion.turretX - 1800, bastion.turretY, true);
    updateArena4(1 / 60, [op]);
    const elapsed = f / 60;
    if (bastion.plasmaPhase === 'CHARGING') {
      seenStages.add(bastion.plasmaChargeStage);
      // Sprawdzamy przypisanie etapow w kluczowych punktach czasu
      if (Math.abs(elapsed - 0.5) < 0.02) assert.equal(bastion.plasmaChargeStage, 1);
      if (Math.abs(elapsed - 1.5) < 0.02) assert.equal(bastion.plasmaChargeStage, 2);
      if (Math.abs(elapsed - 2.5) < 0.02) assert.equal(bastion.plasmaChargeStage, 3);
      if (Math.abs(elapsed - 3.5) < 0.02) assert.equal(bastion.plasmaChargeStage, 4);
      if (Math.abs(elapsed - 4.2) < 0.02) assert.equal(bastion.plasmaChargeStage, 5);
      if (Math.abs(elapsed - 4.65) < 0.02) assert.equal(bastion.plasmaChargeStage, 6);
      if (Math.abs(elapsed - 4.92) < 0.02) assert.equal(bastion.plasmaChargeStage, 7);
    } else if (bastion.plasmaPhase === 'FIRING' && firedAtSec < 0) {
      firedAtSec = elapsed;
      break;
    }
  }

  for (let s = 1; s <= 7; s++) {
    assert.ok(seenStages.has(s), `Expected charge stage ${s} to be observed during 5.0s charge`);
  }
  assert.ok(Math.abs(firedAtSec - 5.0) <= 0.05, `P-03 must fire right at 5.0s (fired at ${firedAtSec.toFixed(3)}s)`);
  assert.equal(bastion.plasmaPhase, 'FIRING');
  assert.equal(orbitalControlState.plasmaFiring, true);
  assert.ok(shakes.some((s) => s >= 10.5), 'Ignition must trigger heavy >= 10.5 screenShake');

  // Pelne 30.0 s ciaglego promienia BEZ trzymania przycisku ognia (firing = false), z ruchem lufy!
  let beamStartY2 = null;
  let beamMovedY2 = false;
  let maxActiveSparks = 0;
  let maxActiveRings = 0;
  const soundsBeforeBeamLoop = playedSounds.length;
  let beamStillActiveAt29s = false;
  let endedAtBeamSec = -1;

  for (let f = 1; f <= 1830; f++) {
    const tBeam = f / 60;
    const aimY = bastion.turretY + Math.sin(tBeam * 0.8) * 520;
    feedOrbitalInput(0, 'WORLD', bastion.turretX - 2000, aimY, false);
    updateArena4(1 / 60, [op]);

    const activeBm = orbitalBeams.find((b) => b.active);
    if (tBeam >= 28.9 && tBeam <= 29.1 && activeBm && bastion.plasmaPhase === 'FIRING') {
      beamStillActiveAt29s = true;
    }
    if (activeBm) {
      if (beamStartY2 === null) beamStartY2 = activeBm.y2;
      else if (Math.abs(activeBm.y2 - beamStartY2) > 120) beamMovedY2 = true;
    }

    let actSp = 0;
    for (let i = 0; i < orbitalPlasmaSparks.length; i++) if (orbitalPlasmaSparks[i].active) actSp++;
    let actRg = 0;
    for (let i = 0; i < orbitalPlasmaRings.length; i++) if (orbitalPlasmaRings[i].active) actRg++;
    if (actSp > maxActiveSparks) maxActiveSparks = actSp;
    if (actRg > maxActiveRings) maxActiveRings = actRg;

    if (bastion.plasmaPhase !== 'FIRING' && endedAtBeamSec < 0) {
      endedAtBeamSec = tBeam;
      break;
    }
  }

  assert.equal(beamStillActiveAt29s, true, 'Beam must still burn continuously at t = 29.0s without holding fire');
  assert.ok(Math.abs(endedAtBeamSec - 30.0) <= 0.12, `Beam must last full 30.0s (ended at ${endedAtBeamSec.toFixed(3)}s)`);
  assert.equal(beamMovedY2, true, 'Continuous beam endpoint (x2, y2) must track barrel aiming live');
  assert.equal(bastion.plasmaPhase, 'COOLDOWN', 'After 30.0s beam must transition to COOLDOWN');
  assert.equal(orbitalBeams.some((b) => b.active), false, 'All orbitalBeams must deactivate when 30.0s ends');

  // Stabilnosc pul przez pelne 30 s
  assert.equal(orbitalPlasmaSparks.length, MAX_PLASMA_SPARKS);
  assert.equal(orbitalPlasmaRings.length, MAX_PLASMA_RINGS);
  assert.ok(maxActiveSparks > 0 && maxActiveSparks <= MAX_PLASMA_SPARKS, `Sparks pool bounded (peak=${maxActiveSparks})`);
  assert.ok(maxActiveRings > 0 && maxActiveRings <= MAX_PLASMA_RINGS, `Rings pool bounded (peak=${maxActiveRings})`);

  // Wszystkie zagrane ID audio MUSZA istniec w SOUND_CATALOG, a bas podczas 30s musi byc throttlowany
  assert.ok(playedSounds.length >= 10, `Expected charge + fire + bass audio events (got ${playedSounds.length})`);
  for (const s of playedSounds) {
    assert.ok(Object.prototype.hasOwnProperty.call(SOUND_CATALOG, s.id), `Invalid SOUND_CATALOG audio ID: ${s.id}`);
  }
  const beamLoopSounds = playedSounds.slice(soundsBeforeBeamLoop);
  assert.ok(beamLoopSounds.length >= 34 && beamLoopSounds.length <= 46,
    `Throttled 30s bass audio should fire ~40 times (~0.75s interval), got ${beamLoopSounds.length}`);

  // COOLDOWN 3.0 s -> IDLE
  const heatAtCoolStart = bastion.plasmaHeat;
  assert.ok(heatAtCoolStart > 0.85, 'plasmaHeat should start hot at COOLDOWN start');
  for (let f = 0; f < 190; f++) {
    updateArena4(1 / 60, [op]);
  }
  assert.equal(bastion.plasmaPhase, 'IDLE', 'After 3.0s COOLDOWN, P-03 must return to IDLE');
  assert.equal(bastion.plasmaHeat, 0, 'plasmaHeat must cool to 0 in IDLE');

  registerOrbitalEngineHooks(null);
});

// -------------------------------------------------------------------------
// 2. Przerwanie ladowania, reczne WYJDZ oraz smierc operatora
// -------------------------------------------------------------------------
test('2. Charge release, manual exit (WYJDZ), and operator death immediately abort charge/beam cleanly', () => {
  resetArena4();
  registerOrbitalEngineHooks({ playSound() {}, screenShake() {}, addLight() {}, spawnSparks() {}, combatFeed() {} });

  const bastion = getPlanetoidStateById('BASTION');
  const op = makeOperator(bastion);
  assert.equal(activateOrbitalTurretAtTerminal(op, { planetoidId: 'BASTION' }), true);

  // A. Przerwanie ladowania w t = 2.2 s przez puszczenie przycisku ognia
  for (let f = 0; f < 150; f++) {
    feedOrbitalInput(0, 'WORLD', bastion.turretX - 1600, bastion.turretY, true);
    updateArena4(1 / 60, [op]);
  }
  assert.equal(bastion.plasmaPhase, 'CHARGING');
  assert.ok(bastion.plasmaChargeTimer > 1.8);

  feedOrbitalInput(0, 'WORLD', bastion.turretX - 1600, bastion.turretY, false);
  updateArena4(1 / 60, [op]);
  assert.equal(bastion.plasmaPhase, 'IDLE', 'Releasing fire during charge must reset to IDLE');
  assert.equal(bastion.plasmaChargeTimer, 0);
  assert.equal(bastion.chargeRatio, 0);
  assert.equal(orbitalControlState.railCharging, false);
  assert.equal(orbitalBeams.some((b) => b.active), false, 'Aborted charge must never spawn hanging beam');

  // B. Reczne WYJDZ w trakcie 30 s promienia natychmiast gasi promien
  for (let f = 0; f < 315; f++) {
    feedOrbitalInput(0, 'WORLD', bastion.turretX - 1600, bastion.turretY, true);
    updateArena4(1 / 60, [op]);
    if (bastion.plasmaPhase === 'FIRING') break;
  }
  assert.equal(bastion.plasmaPhase, 'FIRING');
  assert.equal(orbitalBeams.some((b) => b.active), true);

  assert.equal(deactivateOrbitalTurret('manual'), true);
  assert.equal(orbitalControlState.active, false);
  assert.equal(orbitalBeams.some((b) => b.active), false, 'Manual exit must immediately extinguish beam');
  assert.equal(bastion.plasmaPhase, 'COOLDOWN', 'Manual exit from FIRING enters COOLDOWN');

  // Odczeanie cooldownu
  for (let f = 0; f < 190; f++) updateArena4(1 / 60, [op]);
  assert.equal(bastion.plasmaPhase, 'IDLE');

  // C. Smierc operatora w trakcie promienia natychmiast konczy sterowanie i promien
  assert.equal(activateOrbitalTurretAtTerminal(op, { planetoidId: 'BASTION' }), true);
  for (let f = 0; f < 325; f++) {
    feedOrbitalInput(0, 'WORLD', bastion.turretX - 1600, bastion.turretY, true);
    updateArena4(1 / 60, [op]);
    if (bastion.plasmaPhase === 'FIRING') break;
  }
  assert.equal(bastion.plasmaPhase, 'FIRING');

  op.isDead = true;
  updateArena4(1 / 60, [op]);
  assert.equal(orbitalControlState.active, false, 'Operator death must immediately end orbital control');
  assert.equal(orbitalBeams.some((b) => b.active), false, 'Operator death must immediately extinguish beam');

  registerOrbitalEngineHooks(null);
});

// -------------------------------------------------------------------------
// 3. Multi-pierce (~320 DPS), sonic pushback, erupcja 145 px na skale,
//    detonacja beczek oraz ochrona wlasnej kazamaty P-03
// -------------------------------------------------------------------------
test('3. Multi-pierce (~320 DPS), sonic pushback, 145px rock eruption (~130 DPS), barrel detonation & casemate safety', () => {
  resetArena4();
  const bastion = getPlanetoidStateById('BASTION');
  const op = makeOperator(bastion);

  // Dwoch wrogow w linii ognia (Multi-Pierce): zwykly zolnierz (100 HP) i ciezki Enforcer (140 HP)
  const soldier = {
    name: 'SOLDIER', team: 'CYAN', isDead: false, isBot: true, hp: 100, w: 24, h: 70,
    x: bastion.turretX - 650, y: bastion.turretY - 35, vx: 0, vy: 0
  };
  const enforcer = {
    name: 'ENFORCER', team: 'CYAN', isDead: false, isBot: true, hp: 140, w: 28, h: 74,
    x: bastion.turretX - 1150, y: bastion.turretY - 37, vx: 0, vy: 0
  };
  // Trzeci wrog celowo ustawiony w poblizu trafienia w skale KOPALNI (poza korytarzem 50 px, ale w promieniu 145 px)
  const mine = getPlanetoidStateById('KOPALNIA');

  const barrelHits = [];
  const barrels = [
    { id: 'b_beam', x: bastion.turretX - 900, y: bastion.turretY - 18, w: 26, h: 38, hp: 25, isDead: false }
  ];

  registerOrbitalEngineHooks({
    playSound() {},
    screenShake() {},
    addLight() {},
    spawnSparks() {},
    combatFeed() {},
    getActiveBarrels() { return barrels; },
    damageBarrel(b, dmg) {
      barrelHits.push({ id: b.id, dmg });
      b.hp -= dmg;
      if (b.hp <= 0) b.isDead = true;
    }
  });

  assert.equal(activateOrbitalTurretAtTerminal(op, { planetoidId: 'BASTION' }), true);

  // Celujemy w strone KOPALNI (lekko w dol-lewo w ramach +/-28 deg, zeby trafic skale P-02)
  const aimTargetX = mine.cx;
  const aimTargetY = bastion.turretY; // poziomo w lewo na x~3000..4000 dla multi-pierce

  let soldierDeadAt = -1;
  let enforcerDeadAt = -1;
  let beamHitTime = 0;

  for (let f = 1; f <= 360; f++) {
    feedOrbitalInput(0, 'WORLD', aimTargetX, aimTargetY, true);
    updateArena4(1 / 60, [op, soldier, enforcer]);
    if (bastion.plasmaPhase === 'FIRING') {
      beamHitTime += 1 / 60;
      if (soldier.isDead && soldierDeadAt < 0) soldierDeadAt = beamHitTime;
      if (enforcer.isDead && enforcerDeadAt < 0) enforcerDeadAt = beamHitTime;
    }
  }

  // Ochrona wlasnej kazamaty: promien leci daleko na zachod, nie zatrzymuje sie na P-03
  const bm = orbitalBeams.find((b) => b.active);
  assert.ok(bm, 'Beam must be active');
  const beamLen = Math.hypot(bm.x2 - bm.x1, bm.y2 - bm.y1);
  assert.ok(beamLen > 1200, `P-03 must NOT self-hit its own casemate (beamLen=${beamLen.toFixed(1)} px)`);

  // Multi-pierce: obaj wrogowie zlikwidowani blyskawicznie z silnym odrzutem w lewo (-X)
  assert.equal(soldier.isDead, true, 'Soldier (100 HP) must be eliminated by beam');
  assert.equal(enforcer.isDead, true, 'Enforcer (140 HP) behind soldier must also be pierced & eliminated');
  assert.ok(soldierDeadAt > 0 && soldierDeadAt <= 0.35, `Soldier melt time expected <= 0.35s, got ${soldierDeadAt.toFixed(3)}s`);
  assert.ok(enforcerDeadAt > 0 && enforcerDeadAt <= 0.50, `Enforcer melt time expected <= 0.50s, got ${enforcerDeadAt.toFixed(3)}s`);
  assert.equal(soldier.killedByKillstreak, true);
  assert.equal(enforcer.killedByKillstreak, true);
  assert.ok(soldier.vx < -6, `Strong sonic pushback expected on soldier (vx=${soldier.vx.toFixed(2)})`);
  assert.ok(enforcer.vx < -6, `Strong sonic pushback expected on enforcer (vx=${enforcer.vx.toFixed(2)})`);

  // Beczka przecienta promieniem natychmiast zdetonowana
  assert.equal(barrels[0].isDead, true, 'Fuel barrel intersected by plasma beam must detonate');
  assert.ok(barrelHits.length >= 1 && barrelHits[0].dmg >= 100);

  // Test wrzacej strefy 145 px w punkcie trafienia w skale KOPALNI (P-02):
  // kierujemy aktywny promien na P-02 (x=2280, y=2860 -> kat ~ -22.5 deg od PI, miesci sie w +/-28 deg!)
  for (let f = 0; f < 105; f++) {
    feedOrbitalInput(0, 'WORLD', mine.cx, mine.cy, false);
    updateArena4(1 / 60, [op]);
  }
  const rockBm = orbitalBeams.find((b) => b.active);
  assert.ok(rockBm && rockBm.hitRock, 'Aiming at P-02 KOPALNIA must hit rock and set hitRock = true');

  // Ustawiamy wroga 95 px obok punktu uderzenia (poza korytarzem 50 px, ale wewnatrz 145 px strefy wrzenia)
  const ux = (rockBm.x2 - rockBm.x1) / Math.hypot(rockBm.x2 - rockBm.x1, rockBm.y2 - rockBm.y1);
  const uy = (rockBm.y2 - rockBm.y1) / Math.hypot(rockBm.x2 - rockBm.x1, rockBm.y2 - rockBm.y1);
  const sheltered = {
    name: 'SHELTERED', team: 'CYAN', isDead: false, isBot: true, hp: 100, w: 24, h: 70,
    x: rockBm.x2 - uy * 90 - 12,
    y: rockBm.y2 + ux * 90 - 35,
    vx: 0,
    vy: 0
  };
  const impactBarrel = {
    id: 'b_impact', x: rockBm.x2 - uy * 110 - 13, y: rockBm.y2 + ux * 110 - 19, w: 26, h: 38, hp: 25, isDead: false
  };
  barrels.push(impactBarrel);

  for (let f = 0; f < 60; f++) {
    feedOrbitalInput(0, 'WORLD', mine.cx, mine.cy, false);
    updateArena4(1 / 60, [op, sheltered]);
  }
  assert.ok(sheltered.hp < 75, `Boiling 145px impact zone must damage sheltered enemy (hp=${sheltered.hp.toFixed(1)})`);
  assert.equal(impactBarrel.isDead, true, 'Barrel inside 145px boiling rock impact zone must detonate');

  deactivateOrbitalTurret('test_done');
  registerOrbitalEngineHooks(null);
});

// -------------------------------------------------------------------------
// 4. Aktywne vs standby terminale dla WSZYSTKICH 3 dzial (P-01, P-02, P-03)
// -------------------------------------------------------------------------
test('4. Active vs standby terminal visuals audited for all 3 turrets (P-01, P-02, P-03)', () => {
  resetArena4();

  for (const ps of planetoidStates) {
    const term = ps.def.terminal;
    assert.ok(Array.isArray(term.screenQuad) && term.screenQuad.length === 4, `${ps.id}: screenQuad (4 vertices) required`);
    assert.ok(Array.isArray(term.leds) && term.leds.length >= 4, `${ps.id}: >= 4 measured LED coordinates required`);
    assert.ok(Array.isArray(term.standbyLed) && term.standbyLed.length === 2, `${ps.id}: standbyLed required`);
    assert.ok(term.theme && term.theme.screenMain && term.theme.glow, `${ps.id}: terminal theme required`);

    // A. Baked terminal overlay: standby (!isControlled) vs active (isControlled)
    ps.isControlled = false;
    const spyOff = makeSpyCtx(1280, 720);
    drawBakedTerminalConsoleOverlay(spyOff.ctx, ps, 2.0, term.localX, term.localY, 0, 0);
    const offStats = spyOff.stats();

    ps.isControlled = true;
    const spyOn = makeSpyCtx(1280, 720);
    drawBakedTerminalConsoleOverlay(spyOn.ctx, ps, 2.0, term.localX, term.localY, 0, 0);
    const onStats = spyOn.stats();

    assert.equal(offStats.lighterCount, 0, `${ps.id}: standby terminal must NOT emit lighter glow`);
    assert.ok(offStats.totalDraws >= 2 && offStats.totalDraws <= 4, `${ps.id}: standby draws only dimmed screen + standby LED`);
    assert.ok(onStats.lighterCount >= 3, `${ps.id}: active terminal must use lighter for glow, screen telemetry & LEDs`);
    assert.ok(onStats.totalDraws >= offStats.totalDraws + 12,
      `${ps.id}: active terminal must render screen + telemetry bars + scanline + 4 LEDs + glow (off=${offStats.totalDraws}, on=${onStats.totalDraws})`);
    assert.ok(onStats.fillColors.has(term.theme.screenMain.toLowerCase()), `${ps.id}: active screen must use theme main color`);
    assert.equal(onStats.nanCount, 0);
    assert.equal(onStats.maxShadowBlur, 0);
    assert.equal(onStats.gradientCalls, 0);
    assert.equal(onStats.filterUsed, false);

    // B. Fallback (non-WebP) drawPlanetoidTerminalAndBulkhead tez rozroznia standby vs active
    ps.isControlled = false;
    const fbOff = makeSpyCtx(1280, 720);
    drawPlanetoidTerminalAndBulkhead(fbOff.ctx, ps, 2.0);
    ps.isControlled = true;
    const fbOn = makeSpyCtx(1280, 720);
    drawPlanetoidTerminalAndBulkhead(fbOn.ctx, ps, 2.0);
    assert.ok(fbOn.stats().lighterCount > fbOff.stats().lighterCount,
      `${ps.id}: fallback terminal must also clearly glow when controlled`);
    assert.equal(fbOn.stats().maxShadowBlur, 0);
    assert.equal(fbOn.stats().gradientCalls, 0);

    ps.isControlled = false;
  }
});

// -------------------------------------------------------------------------
// 5. Pelny audyt spyCtx P-03 na zoom=0.115 i z bliska (IDLE, t=1.5s, t=4.5s,
//    t=4.92s, FIRING t=10s i t=29s): maski czerwone, sekwencja, promien Godzilli,
//    brak linii lasera, 0 NaN, 0 shadowBlur, 0 gradientow, 0 ctx.filter
// -------------------------------------------------------------------------
test('5. Full spyCtx audit (zoom=0.115 & close-up): IDLE red masks, sequential charge, Godzilla beam at 10s/29s, 0 shadowBlur/gradients/filter/NaN', () => {
  resetArena4();
  const bastion = getPlanetoidStateById('BASTION');

  // A. IDLE: wszystkie strefy P-03 zamaskowane ciemnym granatem + ciemna czerwienia standby (ZERO cyjanu)
  bastion.plasmaPhase = 'IDLE';
  bastion.plasmaChargeTimer = 0;
  bastion.plasmaHeat = 0;
  const idleSpy = makeSpyCtx(1280, 720);
  drawP03HousingReactorLights(idleSpy.ctx, bastion, 1.0);
  drawP03BarrelEnergyLights(idleSpy.ctx, bastion, 1.0, 285, 0, 140);
  const idleS = idleSpy.stats();
  assert.ok(idleS.fillColors.has('#0f172a') && idleS.fillColors.has('#b91c1c'), 'IDLE must mask P-03 lights with dark slate + dark red standby');
  assert.equal(idleS.fillColors.has('#38bdf8'), false, 'IDLE must NOT emit active cyan glow');
  assert.equal(idleS.lighterCount, 0, 'IDLE must NOT emit lighter glow');

  // B. CHARGING t = 1.5 s (Etap A: segment 1 pelny + segment 2 w polowie; pasek obudowy i lufa nadal czerwone!)
  bastion.plasmaPhase = 'CHARGING';
  bastion.plasmaChargeTimer = 1.5;
  bastion.chargeRatio = 1.5 / 5.0;
  const ch15HousingSpy = makeSpyCtx(1280, 720);
  drawP03HousingReactorLights(ch15HousingSpy.ctx, bastion, 1.5);
  const ch15BarrelSpy = makeSpyCtx(1280, 720);
  drawP03BarrelEnergyLights(ch15BarrelSpy.ctx, bastion, 1.5, 285, 0, 140);
  assert.ok(ch15HousingSpy.stats().fillColors.has('#38bdf8'), 't=1.5s coils must emit cyan glow on lower segments');
  assert.ok(ch15HousingSpy.stats().fillColors.has('#b91c1c'), 't=1.5s upper coil segments + housing bar must stay red-masked');
  assert.equal(ch15BarrelSpy.stats().fillColors.has('#38bdf8'), false, 't=1.5s barrel rails must remain masked until 4.45s');

  // C. CHARGING t = 4.55 s (Etap B: pasek obudowy swieci, fala wchodzi w szyny lufy!)
  bastion.plasmaChargeTimer = 4.55;
  bastion.chargeRatio = 4.55 / 5.0;
  const ch45BarrelSpy = makeSpyCtx(1280, 720);
  drawP03BarrelEnergyLights(ch45BarrelSpy.ctx, bastion, 4.55, 285, 0, 140);
  assert.ok(ch45BarrelSpy.stats().fillColors.has('#38bdf8') && ch45BarrelSpy.stats().fillColors.has('#ffffff'),
    't=4.55s barrel rails must show advancing cyan-white energy wavefront');

  // D. CHARGING t = 4.92 s (glowica wylotowa + kurczace sie pierscienie soniczne, ZERO linii lasera!)
  bastion.isControlled = true;
  bastion.plasmaChargeTimer = 4.92;
  bastion.chargeRatio = 4.92 / 5.0;
  const ch49MuzzleSpy = makeSpyCtx(1280, 720);
  drawP03MuzzleChargeVfx(ch49MuzzleSpy.ctx, bastion, 4.92);
  assert.ok(ch49MuzzleSpy.stats().arcCalls >= 3, 't=4.92s muzzle apex must draw contracting sonic rings + flare');
  assert.equal(ch49MuzzleSpy.stats().setLineDashCalls, 0);

  // Brak stalej linii celowniczej w spoczynku (isControlled=true, railCharging=false, plasmaPhase=IDLE)
  bastion.plasmaPhase = 'IDLE';
  bastion.muzzleFlashTimer = 0;
  orbitalControlState.railCharging = false;
  const aimIdleSpy = makeSpyCtx(1280, 720);
  drawPlanetoidTurretAimAndMuzzleFx(aimIdleSpy.ctx, bastion, orbitalControlState, 2.0);
  assert.equal(aimIdleSpy.stats().totalDraws, 0, 'P-03 idle aim MUST draw ZERO guide lines or arc cones');

  // E. FIRING t = 10 s i t = 29 s (ostatnie 3 s: przygasanie gornych segmentow cewek) na zoom=0.115 i zoom=0.75
  bastion.plasmaPhase = 'FIRING';
  bastion.plasmaBeamElapsed = 10.0;
  bastion.plasmaBeamTimer = 20.0;
  orbitalBeams[0].active = true;
  orbitalBeams[0].continuous = true;
  orbitalBeams[0].hitRock = true;
  orbitalBeams[0].hitNx = 0.92;
  orbitalBeams[0].hitNy = -0.3919;
  orbitalBeams[0].nx = 0.92;
  orbitalBeams[0].ny = -0.3919;
  orbitalBeams[0].hitPlanetoidId = 'KOPALNIA';
  orbitalBeams[0].x1 = bastion.turretX - 260;
  orbitalBeams[0].y1 = bastion.turretY;
  orbitalBeams[0].x2 = bastion.turretX - 2200;
  orbitalBeams[0].y2 = bastion.turretY + 120;
  orbitalBeams[0].life = 20.0;
  orbitalBeams[0].maxLife = 30.0;
  orbitalBeams[0].elapsed = 10.0;

  for (const zoom of [0.115, 0.75]) {
    const viewSpy = makeSpyCtx(844, 390);
    drawArena4Background(viewSpy.ctx, { x: 400, y: 200, zoom, viewWidth: 844 / zoom, viewHeight: 390 / zoom });
    drawArena4Foreground(viewSpy.ctx, { x: 400, y: 200, zoom, viewWidth: 844 / zoom, viewHeight: 390 / zoom });
    const vs = viewSpy.stats();
    assert.equal(vs.nanCount, 0, `zoom=${zoom}: 0 NaN required`);
    assert.equal(vs.maxShadowBlur, 0, `zoom=${zoom}: 0 shadowBlur required`);
    assert.equal(vs.gradientCalls, 0, `zoom=${zoom}: 0 gradients required`);
    assert.equal(vs.filterUsed, false, `zoom=${zoom}: 0 ctx.filter required`);
    assert.ok(vs.fillColors.has('#0284c7') && vs.fillColors.has('#38bdf8') && vs.fillColors.has('#f8fafc'),
      `zoom=${zoom}: volatile plasma lance must render jagged ionization (#0284c7), body (#38bdf8), and sharp cutting core (#f8fafc)`);
    assert.ok(vs.strokeColors.has('#0284c7') && vs.strokeColors.has('#38bdf8') && vs.strokeColors.has('#ffffff') && vs.strokeColors.has('#a5b4fc'),
      `zoom=${zoom}: lance must render jagged edge filaments, white core, Mach chevrons & violet-cyan arc (#a5b4fc)`);
    assert.ok(vs.fillColors.has('#ea580c') && vs.fillColors.has('#fb923c') && vs.fillColors.has('#fde047'),
      `zoom=${zoom}: rock gouge must render molten thermal contrast (#ea580c/#fb923c/#fde047) along surface normal`);
    assert.ok(vs.fillCalls >= 20, `zoom=${zoom}: lance must draw ribbon polygons, Mach diamonds, muzzle flare & surface gouge`);
  }

  // W t = 29 s (beamTimer = 1.0 s < 3.0 s) gorne segmenty cewek zaczynaja przygasac (pojawia sie maska standby)
  bastion.plasmaBeamElapsed = 29.0;
  bastion.plasmaBeamTimer = 1.0;
  const endCoilSpy = makeSpyCtx(1280, 720);
  drawP03HousingReactorLights(endCoilSpy.ctx, bastion, 29.0);
  assert.ok(endCoilSpy.stats().fillColors.has('#0f172a') && endCoilSpy.stats().fillColors.has('#38bdf8'),
    'In final 3s of 30s beam (t=29s), upper coil segments must step down while lower segments still glow');
  assert.equal(endCoilSpy.stats().nanCount, 0);
  assert.equal(endCoilSpy.stats().maxShadowBlur, 0);
  assert.equal(endCoilSpy.stats().gradientCalls, 0);
  assert.equal(endCoilSpy.stats().filterUsed, false);

  // Weryfikacja zamrozonych stref swiatlowych P-03
  assert.equal(PLASMA_P03_LIGHT_ZONES.coilLeft.segH * 4, PLASMA_P03_LIGHT_ZONES.coilLeft.height);
  assert.equal(PLASMA_P03_LIGHT_ZONES.coilRight.segH * 4, PLASMA_P03_LIGHT_ZONES.coilRight.height);
  assert.ok(PLASMA_P03_LIGHT_ZONES.housingBar.xRight > PLASMA_P03_LIGHT_ZONES.housingBar.xLeft);
  assert.equal(PLASMA_P03_LIGHT_ZONES.barrelRails.length, 3);
});

// -------------------------------------------------------------------------
// 6. Fizyczne rycie skaly: normalna (hitNx, hitNy), hitPlanetoidId,
//    lokalne stygnace szramy (clip), odlamki skal, smugi iskier, pyl przez 30 s
//    oraz pelny reset wszystkich pul w resetPlasmaFx()
// -------------------------------------------------------------------------
test('6. Rock carving destruction: outward (hitNx,hitNy), hitPlanetoidId, clipped local scorches, chunks/smoke/sparks 30s stability & resetPlasmaFx', () => {
  resetArena4();
  registerOrbitalEngineHooks({ playSound() {}, screenShake() {}, addLight() {}, spawnSparks() {}, combatFeed() {} });

  assert.equal(MAX_PLASMA_SPARKS, 180);
  assert.equal(MAX_PLASMA_SCORCHES, 96);
  assert.equal(MAX_PLASMA_CHUNKS, 72);
  assert.equal(MAX_PLASMA_SMOKE, 80);

  const bastion = getPlanetoidStateById('BASTION');
  const mine = getPlanetoidStateById('KOPALNIA');
  const shard = getPlanetoidStateById('ODLAMEK');
  const op = makeOperator(bastion);
  assert.equal(activateOrbitalTurretAtTerminal(op, { planetoidId: 'BASTION' }), true);

  // Ladowanie 5.0 s skierowane na P-02 KOPALNIA
  for (let f = 1; f <= 325; f++) {
    feedOrbitalInput(0, 'WORLD', mine.cx, mine.cy, true);
    updateArena4(1 / 60, [op]);
    if (bastion.plasmaPhase === 'FIRING') break;
  }
  assert.equal(bastion.plasmaPhase, 'FIRING');

  // Przesuwanie wiazki przez pelne 30 s po powierzchni P-02 KOPALNIA (i lekko w gore ku P-01 ODLAMEK)
  let sawMineHit = false;
  let sawNormalVerified = false;
  let maxScorches = 0;
  let maxChunks = 0;
  let maxSmoke = 0;
  let maxSparks = 0;
  let maxRings = 0;
  let auditedMidSweep = false;

  for (let f = 1; f <= 1830; f++) {
    const t = f / 60;
    // Przesuwamy celownik po skale KOPALNI oraz na chwile ku ODLAMKOWI (w obrebie +/-28 deg luku P-03)
    const targetX = t < 24 ? mine.cx : shard.cx;
    const targetY = t < 24
      ? (mine.cy + Math.sin(t * 1.15) * 420)
      : (shard.cy + Math.sin(t * 0.9) * 260);
    feedOrbitalInput(0, 'WORLD', targetX, targetY, false);
    updateArena4(1 / 60, [op]);

    const bm = orbitalBeams.find((b) => b.active);
    if (bm && bm.hitRock && bm.hitPlanetoidId) {
      if (bm.hitPlanetoidId === 'KOPALNIA') sawMineHit = true;
      const nLen = Math.hypot(bm.hitNx, bm.hitNy);
      const bLen = Math.hypot(bm.x2 - bm.x1, bm.y2 - bm.y1);
      const ux = (bm.x2 - bm.x1) / Math.max(1, bLen);
      const uy = (bm.y2 - bm.y1) / Math.max(1, bLen);
      const dot = bm.hitNx * ux + bm.hitNy * uy;
      assert.ok(Math.abs(nLen - 1.0) < 1e-3, `hitNx/hitNy must be normalized (len=${nLen})`);
      assert.ok(dot <= 1e-3, `hitNx/hitNy must point outward toward incoming beam (dot=${dot})`);
      assert.ok(bm.hitPlanetoidId === 'KOPALNIA' || bm.hitPlanetoidId === 'ODLAMEK', `Unexpected hitPlanetoidId: ${bm.hitPlanetoidId}`);
      sawNormalVerified = true;
    }

    let cSc = 0, cCh = 0, cSm = 0, cSp = 0, cRg = 0;
    for (let i = 0; i < orbitalPlasmaScorches.length; i++) if (orbitalPlasmaScorches[i].active) cSc++;
    for (let i = 0; i < orbitalPlasmaChunks.length; i++) if (orbitalPlasmaChunks[i].active) cCh++;
    for (let i = 0; i < orbitalPlasmaSmoke.length; i++) if (orbitalPlasmaSmoke[i].active) cSm++;
    for (let i = 0; i < orbitalPlasmaSparks.length; i++) if (orbitalPlasmaSparks[i].active) cSp++;
    for (let i = 0; i < orbitalPlasmaRings.length; i++) if (orbitalPlasmaRings[i].active) cRg++;
    if (cSc > maxScorches) maxScorches = cSc;
    if (cCh > maxChunks) maxChunks = cCh;
    if (cSm > maxSmoke) maxSmoke = cSm;
    if (cSp > maxSparks) maxSparks = cSp;
    if (cRg > maxRings) maxRings = cRg;

    // Audyt spyCtx w srodku rycia skaly (t = 6.0 s) na zoom = 0.115 i 0.75 (szramy z clip + pyl + odlamki + lanca)
    if (!auditedMidSweep && f === 360) {
      auditedMidSweep = true;
      assert.ok(cSc >= 5, `Sweeping rock must lay multiple local scorches (got ${cSc})`);
      assert.ok(cCh >= 3, `Carving rock must emit flying angular debris chunks (got ${cCh})`);
      assert.ok(cSm >= 3, `Carving rock must emit dark dust plumes (got ${cSm})`);
      assert.ok(cSp >= 5, `Carving rock must emit high-speed spark streaks (got ${cSp})`);

      // Sprawdzamy poprawnosc geometrii odlamkow i lokalnych szram
      const sampleChunk = orbitalPlasmaChunks.find((c) => c.active);
      assert.ok(sampleChunk.verts === 4 || sampleChunk.verts === 5);
      assert.ok(sampleChunk.size >= 10 && sampleChunk.size <= 28.5, `Chunk size must be 10..28px (got ${sampleChunk.size})`);
      const sampleScorch = orbitalPlasmaScorches.find((s) => s.active);
      assert.ok(sampleScorch.planetoidId === 'KOPALNIA' || sampleScorch.planetoidId === 'ODLAMEK');
      assert.ok(Number.isFinite(sampleScorch.localX) && Number.isFinite(sampleScorch.localY) && Number.isFinite(sampleScorch.localAngle));

      for (const zoom of [0.115, 0.75]) {
        const spy = makeSpyCtx(844, 390);
        drawArena4Background(spy.ctx, { x: 400, y: 200, zoom, viewWidth: 844 / zoom, viewHeight: 390 / zoom });
        drawArena4Foreground(spy.ctx, { x: 400, y: 200, zoom, viewWidth: 844 / zoom, viewHeight: 390 / zoom });
        const st = spy.stats();
        assert.equal(st.nanCount, 0, `mid-sweep zoom=${zoom}: 0 NaN required`);
        assert.equal(st.maxShadowBlur, 0, `mid-sweep zoom=${zoom}: 0 shadowBlur required`);
        assert.equal(st.gradientCalls, 0, `mid-sweep zoom=${zoom}: 0 gradients required`);
        assert.equal(st.filterUsed, false, `mid-sweep zoom=${zoom}: 0 ctx.filter required`);
        assert.ok(st.clipCalls >= 1, `mid-sweep zoom=${zoom}: local planetoid scorches MUST use ctx.clip()`);
        assert.ok(st.fillColors.has('#0f172a') && st.fillColors.has('#f97316'),
          `mid-sweep zoom=${zoom}: scorches must draw dark soot (#0f172a) and molten glow (#f97316)`);
        assert.ok(st.fillColors.has('#334155') || st.fillColors.has('#475569'),
          `mid-sweep zoom=${zoom}: flying rock chunks must render slate basalt bodies`);
      }

      // Bezposredni audyt funkcji drawPlasmaScorchesForPlanetoid oraz drawPlasmaDustAndDebris
      const scSpy = makeSpyCtx(844, 390);
      drawPlasmaScorchesForPlanetoid(scSpy.ctx, mine, 6.0);
      assert.ok(scSpy.stats().clipCalls === 1 && scSpy.stats().fillCalls >= 4 && scSpy.stats().nanCount === 0);
      const debSpy = makeSpyCtx(844, 390);
      drawPlasmaDustAndDebris(debSpy.ctx);
      assert.ok(debSpy.stats().fillCalls >= 4 && debSpy.stats().strokeCalls >= 2 && debSpy.stats().nanCount === 0);
    }

    if (bastion.plasmaPhase !== 'FIRING') break;
  }

  assert.equal(sawMineHit, true, 'Sweeping P-02 KOPALNIA must populate hitPlanetoidId = KOPALNIA');
  assert.equal(sawNormalVerified, true, 'Beam rock hit must compute valid outward normal (hitNx, hitNy)');
  assert.equal(auditedMidSweep, true, 'Mid-sweep spyCtx audit must execute');

  // Twarda stabilnosc wszystkich 5 pul przez pelne 30 s ciecia skaly
  assert.equal(orbitalPlasmaScorches.length, MAX_PLASMA_SCORCHES);
  assert.equal(orbitalPlasmaChunks.length, MAX_PLASMA_CHUNKS);
  assert.equal(orbitalPlasmaSmoke.length, MAX_PLASMA_SMOKE);
  assert.equal(orbitalPlasmaSparks.length, MAX_PLASMA_SPARKS);
  assert.equal(orbitalPlasmaRings.length, MAX_PLASMA_RINGS);
  assert.ok(maxScorches >= 10 && maxScorches <= MAX_PLASMA_SCORCHES, `Scorches bounded (peak=${maxScorches}/${MAX_PLASMA_SCORCHES})`);
  assert.ok(maxChunks >= 5 && maxChunks <= MAX_PLASMA_CHUNKS, `Chunks bounded (peak=${maxChunks}/${MAX_PLASMA_CHUNKS})`);
  assert.ok(maxSmoke >= 5 && maxSmoke <= MAX_PLASMA_SMOKE, `Smoke bounded (peak=${maxSmoke}/${MAX_PLASMA_SMOKE})`);
  assert.ok(maxSparks >= 10 && maxSparks <= MAX_PLASMA_SPARKS, `Sparks bounded (peak=${maxSparks}/${MAX_PLASMA_SPARKS})`);
  assert.ok(maxRings >= 2 && maxRings <= MAX_PLASMA_RINGS, `Rings bounded (peak=${maxRings}/${MAX_PLASMA_RINGS})`);

  // resetPlasmaFx() zeruje WSZYSTKIE 5 pul do 0
  resetPlasmaFx();
  assert.equal(orbitalPlasmaScorches.filter((x) => x.active).length, 0, 'resetPlasmaFx must zero scorches pool');
  assert.equal(orbitalPlasmaChunks.filter((x) => x.active).length, 0, 'resetPlasmaFx must zero chunks pool');
  assert.equal(orbitalPlasmaSmoke.filter((x) => x.active).length, 0, 'resetPlasmaFx must zero smoke pool');
  assert.equal(orbitalPlasmaSparks.filter((x) => x.active).length, 0, 'resetPlasmaFx must zero sparks pool');
  assert.equal(orbitalPlasmaRings.filter((x) => x.active).length, 0, 'resetPlasmaFx must zero rings pool');

  console.log(`  [STATS] 30s rock carving peaks: scorches=${maxScorches}/${MAX_PLASMA_SCORCHES}, chunks=${maxChunks}/${MAX_PLASMA_CHUNKS}, smoke=${maxSmoke}/${MAX_PLASMA_SMOKE}, sparks=${maxSparks}/${MAX_PLASMA_SPARKS}, rings=${maxRings}/${MAX_PLASMA_RINGS}`);
  registerOrbitalEngineHooks(null);
});

console.log(`\nALL P-03 PLASMA & ACTIVE TERMINAL TESTS PASSED (${passed}/6).`);
