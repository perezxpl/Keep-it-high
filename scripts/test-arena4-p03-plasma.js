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
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { ARENA_4_PLANETOID_DEFS, ARENA_4_PLATFORMS } from '../js/arenas/arena4/layout.js';
import { planetoidStates, getPlanetoidStateById, applyPlanetoidRotationInPlace } from '../js/arenas/arena4/planetoidPhysics.js';
import {
  ORBITAL_CONTROL_DURATION,
  P03_CONTROL_DURATION,
  orbitalControlState,
  orbitalBeams,
  orbitalPlasmaSparks,
  orbitalPlasmaRings,
  activateOrbitalTurretAtTerminal as _rawActivateOrbitalTurretAtTerminal,
  deactivateOrbitalTurret,
  feedOrbitalInput
} from '../js/arenas/arena4/planetoidStrike.js';
import { grantTurretCoreModule } from '../js/arenas/arena4/turretCoreEvent.js';
const activateOrbitalTurretAtTerminal = (op, opts) => {
  if (!opts?.fromNetwork) grantTurretCoreModule(op);
  return _rawActivateOrbitalTurretAtTerminal(op, opts);
};
import {
  p03BoreState,
  PLASMA_HEAT_SPEED_PX_PER_SEC,
  PLASMA_BORE_SPEED_PX_PER_SEC,
  P03_INNER_HEAT_IGNITE_RADIUS,
  P03_BORE_TOLERANCE,
  P03_BURN_DURATION_FRAMES,
  resetP03Turret
} from '../js/arenas/arena4/turretP03Plasma.js';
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
  GLOW_SPRITE_SIZE,
  MAX_BORE_SPARKS,
  MAX_BORE_SCARS,
  MAX_SURFACE_FIRES,
  SURFACE_FIRE_MIN_SPACING,
  BORE_SCAR_DURATION,
  orbitalPlasmaBoreSparks,
  orbitalPlasmaBoreScars,
  orbitalPlasmaSurfaceFires,
  plasmaBoreFxStats,
  ensurePlasmaGlowSprites,
  getPlasmaGlowSprites,
  resetPlasmaGlowSpritesForTest,
  hasActiveCoolingBoreScars,
  resetPlasmaBoreFx,
  drawPlasmaBoreRockGlow,
  drawPlasmaBoreSplashRays
} from '../js/arenas/arena4/plasmaBoreFx.js';
import {
  drawBakedTerminalConsoleOverlay,
  drawPlanetoidTerminalAndBulkhead,
  drawPlanetoidMovingBarrels,
  drawPlanetoidTurretAimAndMuzzleFx
} from '../js/arenas/arena4/turretRenderer.js';
import { drawArena4Background, drawArena4Foreground } from '../js/arenas/arena4/renderer.js';
import { resetArena4, updateArena4 } from '../js/arenas/arena4/index.js';
import { processOrbitalControlFrame } from '../js/input/orbitalControlAdapter.js';
import { registerOrbitalEngineHooks } from '../js/killstreaks/arenaSpecialBridge.js';
import { SOUND_CATALOG, audioState } from '../js/audio/state.js';
import { startLoop, updateLoop, stopLoop, stopAllLoops, syncAudioSettings, setAudioGameState } from '../js/audio/logic.js';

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
  let drawImageCalls = 0;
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
    drawImage(_i, ...a) { checkArgs(a); drawImageCalls++; },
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
        drawImageCalls,
        lighterCount,
        totalDraws: strokeCalls + fillCalls + fillRectCalls + drawImageCalls,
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
  const loopEvents = [];
  const activeMockLoops = new Set();
  const shakes = [];
  let nextLoopId = 1;
  registerOrbitalEngineHooks({
    playSound(id, opts) { playedSounds.push({ id, opts: opts ? { ...opts } : {} }); },
    startLoop(id, opts) {
      const h = { id, seq: nextLoopId++, stopped: false, lastOpts: { ...opts }, updates: 0, stopFade: null };
      activeMockLoops.add(h);
      loopEvents.push({ type: 'start', id, opts: { ...opts }, handle: h });
      return h;
    },
    updateLoop(h, opts) {
      if (!h || h.stopped) return false;
      h.lastOpts = { ...opts };
      h.updates++;
      if (!h.minPitch || opts.pitch < h.minPitch) h.minPitch = opts.pitch;
      if (!h.maxPitch || opts.pitch > h.maxPitch) h.maxPitch = opts.pitch;
      return true;
    },
    stopLoop(h, fadeSec) {
      if (!h || h.stopped) return false;
      h.stopped = true;
      h.stopFade = fadeSec;
      activeMockLoops.delete(h);
      loopEvents.push({ type: 'stop', id: h.id, fadeSec, handle: h });
      return true;
    },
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

  // Pelne 30.0 s ciaglego promienia BEZ trzymania przycisku ognia (firing = false), z zamiataniem obrotem planetoidy!
  let beamStartY2 = null;
  let beamMovedY2 = false;
  let maxActiveSparks = 0;
  let maxActiveRings = 0;
  const soundsBeforeBeamLoop = playedSounds.length;
  let beamStillActiveAt29s = false;
  let endedAtBeamSec = -1;

  for (let f = 1; f <= 1830; f++) {
    const tBeam = f / 60;
    const rotAxis = Math.sin(tBeam * 0.85) >= 0 ? 0.55 : -0.55;
    feedOrbitalInput(rotAxis, 'NONE', 0, 0, false);
    updateArena4(1 / 60, [op]);
    assert.equal(bastion.turretRelAngle, 0, 'P-03 barrel must stay strictly locked at turretRelAngle === 0');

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
  assert.equal(beamMovedY2, true, 'Continuous beam endpoint (x2, y2) must track planetoid rotation aiming live');
  assert.equal(bastion.plasmaPhase, 'COOLDOWN', 'After 30.0s beam must transition to COOLDOWN');
  assert.equal(orbitalBeams.some((b) => b.active), false, 'All orbitalBeams must deactivate when 30.0s ends');

  // Stabilnosc pul przez pelne 30 s
  assert.equal(orbitalPlasmaSparks.length, MAX_PLASMA_SPARKS);
  assert.equal(orbitalPlasmaRings.length, MAX_PLASMA_RINGS);
  assert.ok(maxActiveSparks > 0 && maxActiveSparks <= MAX_PLASMA_SPARKS, `Sparks pool bounded (peak=${maxActiveSparks})`);
  assert.ok(maxActiveRings > 0 && maxActiveRings <= MAX_PLASMA_RINGS, `Rings pool bounded (peak=${maxActiveRings})`);

  // Weryfikacja pelnej sekwencji audio P-03 (6 dedykowanych ID ElevenLabs + petle bez spamu enforcer_ground_slam)
  const expectedSeq = [
    ['turret_p03_coil_step', 0.82, 0.78],
    ['turret_p03_coil_step', 0.94, 0.86],
    ['turret_p03_coil_step', 1.08, 0.94],
    ['turret_p03_coil_step', 1.24, 1.00],
    ['turret_p03_surge', 1.00, 1.00],
    ['turret_p03_ignite', 1.00, 1.00],
    ['turret_p03_shutdown', 1.00, 0.85]
  ];
  const p03Sounds = playedSounds.filter((s) => s.id.startsWith('turret_p03_'));
  assert.equal(p03Sounds.length, expectedSeq.length,
    `Expected exact 7 P-03 one-shot events (4x coil_step + surge + ignite + shutdown), got: ${p03Sounds.map((s) => s.id).join(', ')}`);
  for (let i = 0; i < expectedSeq.length; i++) {
    const [expId, expPitch, expGain] = expectedSeq[i];
    const s = p03Sounds[i];
    assert.ok(Object.prototype.hasOwnProperty.call(SOUND_CATALOG, s.id), `Invalid SOUND_CATALOG audio ID: ${s.id}`);
    assert.equal(s.id, expId, `Audio sequence step ${i} mismatch`);
    assert.ok(Math.abs(s.opts.pitch - expPitch) < 1e-4, `Step ${i} (${expId}) pitch=${s.opts.pitch}, expected ${expPitch}`);
    assert.ok(Math.abs(s.opts.gainScale - expGain) < 1e-4, `Step ${i} (${expId}) gainScale=${s.opts.gainScale}, expected ${expGain}`);
    assert.equal(s.opts.spatial, false, `Local operator ${expId} must use spatial: false`);
  }
  assert.equal(playedSounds.some((s) => s.id === 'enforcer_ground_slam'), false, 'Old enforcer_ground_slam spam must be completely removed');
  assert.equal(activeMockLoops.size, 0, 'All loops must be stopped when 30.0s beam ends');
  const beamLoopStart = loopEvents.find((e) => e.type === 'start' && e.id === 'turret_p03_beam_loop');
  assert.ok(beamLoopStart, 'turret_p03_beam_loop must start on ignition');
  assert.equal(beamLoopStart.opts.spatial, false, 'Local operator beam_loop must use spatial: false');
  assert.ok(beamLoopStart.opts.fadeInSec >= 0.10, 'beam_loop must fade in smoothly');
  assert.ok(beamLoopStart.handle.updates > 1700, 'beam_loop must update every frame during 30s');
  assert.ok(beamLoopStart.handle.minPitch <= 0.93 && beamLoopStart.handle.maxPitch >= 1.01,
    `beam_loop pitch must modulate & drop to ~0.92 at tail (min=${beamLoopStart.handle.minPitch?.toFixed(3)}, max=${beamLoopStart.handle.maxPitch?.toFixed(3)})`);
  assert.ok(beamLoopStart.handle.stopped && beamLoopStart.handle.stopFade >= 0.15, 'beam_loop must fade-stop at end of 30s');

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
  const abortSounds = [];
  const abortLoops = new Set();
  let abortLoopStops = 0;
  registerOrbitalEngineHooks({
    playSound(id, opts) { abortSounds.push({ id, opts: opts ? { ...opts } : {} }); },
    startLoop(id) { const h = { id, stopped: false }; abortLoops.add(h); return h; },
    updateLoop() { return true; },
    stopLoop(h) { if (h && !h.stopped) { h.stopped = true; abortLoops.delete(h); abortLoopStops++; } return true; },
    screenShake() {}, addLight() {}, spawnSparks() {}, combatFeed() {}
  });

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
  assert.equal(abortLoops.size, 0, 'Aborted charge must leave 0 active loops');
  assert.equal(abortSounds[abortSounds.length - 1]?.id, 'turret_p03_shutdown', 'Charge abort after >0.4s must play turret_p03_shutdown');

  // B. Reczne WYJDZ w trakcie 30 s promienia natychmiast gasi promien
  for (let f = 0; f < 315; f++) {
    feedOrbitalInput(0, 'WORLD', bastion.turretX - 1600, bastion.turretY, true);
    updateArena4(1 / 60, [op]);
    if (bastion.plasmaPhase === 'FIRING') break;
  }
  assert.equal(bastion.plasmaPhase, 'FIRING');
  assert.equal(orbitalBeams.some((b) => b.active), true);
  assert.ok(abortLoops.size >= 1, 'beam_loop must be active during FIRING');

  const stopsBeforeExit = abortLoopStops;
  const soundsBeforeExit = abortSounds.length;
  assert.equal(deactivateOrbitalTurret('manual'), true);
  assert.equal(orbitalControlState.active, false);
  assert.equal(orbitalBeams.some((b) => b.active), false, 'Manual exit must immediately extinguish beam');
  assert.equal(bastion.plasmaPhase, 'COOLDOWN', 'Manual exit from FIRING enters COOLDOWN');
  assert.equal(abortLoops.size, 0, 'Manual exit must stop all active loops');
  assert.ok(abortLoopStops > stopsBeforeExit, 'Manual exit must invoke stopLoop');
  assert.equal(abortSounds.slice(soundsBeforeExit).some((s) => s.id === 'turret_p03_shutdown'), true, 'Manual exit from FIRING must play shutdown');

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

  const stopsBeforeDeath = abortLoopStops;
  const soundsBeforeDeath = abortSounds.length;
  op.isDead = true;
  updateArena4(1 / 60, [op]);
  assert.equal(orbitalControlState.active, false, 'Operator death must immediately end orbital control');
  assert.equal(orbitalBeams.some((b) => b.active), false, 'Operator death must immediately extinguish beam');
  assert.equal(abortLoops.size, 0, 'Operator death must stop all active loops');
  assert.ok(abortLoopStops > stopsBeforeDeath, 'Operator death must invoke stopLoop');
  assert.equal(abortSounds.slice(soundsBeforeDeath).some((s) => s.id === 'turret_p03_shutdown'), true, 'Operator death must play shutdown');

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

  let soldierDeadAt = -1;
  let enforcerDeadAt = -1;
  let beamHitTime = 0;

  for (let f = 1; f <= 360; f++) {
    feedOrbitalInput(0, 'NONE', 0, 0, true);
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
  // obracamy cala planetoide BASTION (CCW, rotateAxis=-1) na KOPALNIE (turretRelAngle === 0!)
  for (let f = 0; f < 160; f++) {
    const activeBm = orbitalBeams.find((b) => b.active);
    const alreadyOnMine = !!(activeBm && activeBm.hitRock && activeBm.hitPlanetoidId === 'KOPALNIA');
    feedOrbitalInput(alreadyOnMine ? 0 : -1, 'NONE', 0, 0, false);
    updateArena4(1 / 60, [op]);
    assert.equal(bastion.turretRelAngle, 0);
    if (alreadyOnMine && Math.abs(bastion.angularVelocity) < 0.01) break;
  }
  const rockBm = orbitalBeams.find((b) => b.active);
  assert.ok(rockBm && rockBm.hitRock && rockBm.hitPlanetoidId === 'KOPALNIA',
    'Rotating BASTION onto P-02 KOPALNIA must hit rock and set hitRock = true');

  // Ustawiamy wroga 90 px obok punktu uderzenia (poza korytarzem 50 px, ale wewnatrz 145 px strefy wrzenia)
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
    feedOrbitalInput(0, 'NONE', 0, 0, false);
    updateArena4(1 / 60, [op, sheltered]);
  }
  assert.ok(sheltered.hp < 75, `Boiling 145px impact zone must damage sheltered enemy (hp=${sheltered.hp.toFixed(1)})`);
  assert.ok(sheltered.burnTimer > 0 && sheltered.burnIntensity > 0 && sheltered.burnAttacker === op,
    'P-03 impact zone must ignite hit enemy with native burn status attributed to operator');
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
  const op = makeOperator(bastion);
  assert.equal(activateOrbitalTurretAtTerminal(op, { planetoidId: 'BASTION' }), true);

  // Obrot planetoidy BASTION na P-02 KOPALNIA podczas 5.0 s ladowania (turretRelAngle === 0!)
  for (let f = 1; f <= 325; f++) {
    const rot = bastion.angle > -0.32 ? -1 : 0;
    feedOrbitalInput(rot, 'NONE', 0, 0, true);
    updateArena4(1 / 60, [op]);
    assert.equal(bastion.turretRelAngle, 0);
    if (bastion.plasmaPhase === 'FIRING') break;
  }
  assert.equal(bastion.plasmaPhase, 'FIRING');

  // Przesuwanie wiazki przez pelne 30 s po powierzchni P-02 KOPALNIA (i lekko w gore ku P-01 ODLAMEK) obrotem planetoidy
  let sawMineHit = false;
  let sawNormalVerified = false;
  let maxScorches = 0;
  let maxChunks = 0;
  let maxSmoke = 0;
  let maxSparks = 0;
  let maxRings = 0;
  let maxBoreSparks = 0;
  let auditedMidSweep = false;

  for (let f = 1; f <= 1830; f++) {
    const t = f / 60;
    const desiredAngle = t < 24
      ? (-0.31 + Math.sin(t * 0.9) * 0.14)
      : (0.28 + Math.sin(t * 0.9) * 0.08);
    const angErr = desiredAngle - bastion.angle;
    const rotAxis = Math.abs(angErr) < 0.01 ? 0 : Math.max(-1, Math.min(1, angErr * 4.5));
    feedOrbitalInput(rotAxis, 'NONE', 0, 0, false);
    updateArena4(1 / 60, [op]);
    assert.equal(bastion.turretRelAngle, 0);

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

    let cSc = 0, cCh = 0, cSm = 0, cSp = 0, cRg = 0, cBs = 0;
    for (let i = 0; i < orbitalPlasmaScorches.length; i++) if (orbitalPlasmaScorches[i].active) cSc++;
    for (let i = 0; i < orbitalPlasmaChunks.length; i++) if (orbitalPlasmaChunks[i].active) cCh++;
    for (let i = 0; i < orbitalPlasmaSmoke.length; i++) if (orbitalPlasmaSmoke[i].active) cSm++;
    for (let i = 0; i < orbitalPlasmaSparks.length; i++) if (orbitalPlasmaSparks[i].active) cSp++;
    for (let i = 0; i < orbitalPlasmaRings.length; i++) if (orbitalPlasmaRings[i].active) cRg++;
    for (let i = 0; i < orbitalPlasmaBoreSparks.length; i++) if (orbitalPlasmaBoreSparks[i].active) cBs++;
    if (cSc > maxScorches) maxScorches = cSc;
    if (cCh > maxChunks) maxChunks = cCh;
    if (cSm > maxSmoke) maxSmoke = cSm;
    if (cSp > maxSparks) maxSparks = cSp;
    if (cRg > maxRings) maxRings = cRg;
    if (cBs > maxBoreSparks) maxBoreSparks = cBs;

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

      const scorchTarget = planetoidStates.find((p) => p.id === sampleScorch.planetoidId) || mine;
      for (const zoom of [0.115, 0.75]) {
        const vw = 844 / zoom;
        const vh = 390 / zoom;
        const camX = zoom < 0.25 ? -448 : (scorchTarget.cx - vw * 0.5);
        const camY = zoom < 0.25 ? 245 : (scorchTarget.cy - vh * 0.5);
        const spy = makeSpyCtx(844, 390);
        drawArena4Background(spy.ctx, { x: camX, y: camY, zoom, viewWidth: vw, viewHeight: vh });
        drawArena4Foreground(spy.ctx, { x: camX, y: camY, zoom, viewWidth: vw, viewHeight: vh });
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

  // Twarda stabilnosc wszystkich 6 pul przez pelne 30 s ciecia skaly
  assert.equal(orbitalPlasmaScorches.length, MAX_PLASMA_SCORCHES);
  assert.equal(orbitalPlasmaChunks.length, MAX_PLASMA_CHUNKS);
  assert.equal(orbitalPlasmaSmoke.length, MAX_PLASMA_SMOKE);
  assert.equal(orbitalPlasmaSparks.length, MAX_PLASMA_SPARKS);
  assert.equal(orbitalPlasmaRings.length, MAX_PLASMA_RINGS);
  assert.equal(orbitalPlasmaBoreSparks.length, MAX_BORE_SPARKS);
  assert.ok(maxScorches >= 10 && maxScorches <= MAX_PLASMA_SCORCHES, `Scorches bounded (peak=${maxScorches}/${MAX_PLASMA_SCORCHES})`);
  assert.ok(maxChunks >= 5 && maxChunks <= MAX_PLASMA_CHUNKS, `Chunks bounded (peak=${maxChunks}/${MAX_PLASMA_CHUNKS})`);
  assert.ok(maxSmoke >= 5 && maxSmoke <= MAX_PLASMA_SMOKE, `Smoke bounded (peak=${maxSmoke}/${MAX_PLASMA_SMOKE})`);
  assert.ok(maxSparks >= 10 && maxSparks <= MAX_PLASMA_SPARKS, `Sparks bounded (peak=${maxSparks}/${MAX_PLASMA_SPARKS})`);
  assert.ok(maxRings >= 2 && maxRings <= MAX_PLASMA_RINGS, `Rings bounded (peak=${maxRings}/${MAX_PLASMA_RINGS})`);
  assert.ok(maxBoreSparks <= MAX_BORE_SPARKS, `Bore sparks bounded (peak=${maxBoreSparks}/${MAX_BORE_SPARKS})`);

  // resetPlasmaFx() + resetPlasmaBoreFx() zeruja WSZYSTKIE pule do 0
  resetPlasmaFx();
  resetPlasmaBoreFx();
  assert.equal(orbitalPlasmaScorches.filter((x) => x.active).length, 0, 'resetPlasmaFx must zero scorches pool');
  assert.equal(orbitalPlasmaChunks.filter((x) => x.active).length, 0, 'resetPlasmaFx must zero chunks pool');
  assert.equal(orbitalPlasmaSmoke.filter((x) => x.active).length, 0, 'resetPlasmaFx must zero smoke pool');
  assert.equal(orbitalPlasmaSparks.filter((x) => x.active).length, 0, 'resetPlasmaFx must zero sparks pool');
  assert.equal(orbitalPlasmaRings.filter((x) => x.active).length, 0, 'resetPlasmaFx must zero rings pool');
  assert.equal(orbitalPlasmaBoreSparks.filter((x) => x.active).length, 0, 'resetPlasmaBoreFx must zero bore sparks pool');

  console.log(`  [STATS] 30s rock carving peaks: scorches=${maxScorches}/${MAX_PLASMA_SCORCHES}, chunks=${maxChunks}/${MAX_PLASMA_CHUNKS}, smoke=${maxSmoke}/${MAX_PLASMA_SMOKE}, sparks=${maxSparks}/${MAX_PLASMA_SPARKS}, rings=${maxRings}/${MAX_PLASMA_RINGS}, boreSparks=${maxBoreSparks}/${MAX_BORE_SPARKS}`);
  registerOrbitalEngineHooks(null);
});

// -------------------------------------------------------------------------
// 7. Przewodzenie ciepla P-03 (95 px/s, ZERO przelotu wiazki przez skale),
//    cienka vs gruba sciana, wybuch ognia na wewnetrznej kolizji + podpalanie
//    wrogow w promieniu 155 px, suniecie po powierzchniach, wypieczony sprite 64x64
//    i twardy budzet 60 FPS (0 shadowBlur, 0 gradientow w draw, 0 clipCalls po wystygnieciu)
// -------------------------------------------------------------------------
test('7. P-03 thermal conduction (95 px/s, NO pass-through), inner-wall fire & 155px enemy ignition, pre-baked 64x64 soft glow & 60 FPS guard', () => {
  resetArena4();

  assert.equal(PLASMA_HEAT_SPEED_PX_PER_SEC, 95);
  assert.equal(PLASMA_BORE_SPEED_PX_PER_SEC, 95);
  assert.equal(P03_INNER_HEAT_IGNITE_RADIUS, 155);
  assert.equal(P03_BORE_TOLERANCE, 95);
  assert.equal(P03_BURN_DURATION_FRAMES, 195);
  assert.equal(GLOW_SPRITE_SIZE, 64);
  assert.equal(BORE_SCAR_DURATION, 5.0);
  assert.equal(MAX_BORE_SPARKS, 64);
  assert.equal(MAX_BORE_SCARS, 16);
  assert.equal(MAX_SURFACE_FIRES, 34);
  assert.equal(SURFACE_FIRE_MIN_SPACING, 52);

  // Wszystkie 3 dziala maja zablokowane lufy (maxArcDeg === 0, turretRelAngle === 0)
  for (const ps of planetoidStates) {
    assert.equal(ps.def.turret.maxArcDeg, 0, `${ps.id}: maxArcDeg must be 0`);
    assert.equal(ps.def.turret.maxArcRad, 0, `${ps.id}: maxArcRad must be 0`);
    assert.equal(ps.turretRelAngle, 0, `${ps.id}: turretRelAngle must be 0`);
  }

  const bastion = getPlanetoidStateById('BASTION');
  const mine = getPlanetoidStateById('KOPALNIA');
  const op = makeOperator(bastion);
  const barrels = [];
  registerOrbitalEngineHooks({
    playSound() {},
    screenShake() {},
    addLight() {},
    spawnSparks() {},
    combatFeed() {},
    getActiveBarrels() { return barrels; },
    damageBarrel(b, dmg) {
      b.hp -= dmg;
      if (b.hp <= 0) b.isDead = true;
    }
  });

  // A. CIENKA SCIANA (~210 px na KOPALNI przy bastion.angle = -0.35): dogrzewanie w ~thickness/95 s (~2.2 s)
  bastion.angle = -0.35;
  applyPlanetoidRotationInPlace(bastion);
  assert.equal(activateOrbitalTurretAtTerminal(op, { planetoidId: 'BASTION' }), true);

  for (let f = 1; f <= 320; f++) {
    const handled = processOrbitalControlFrame({
      player: op,
      keys: {},
      mouseState: { lmbDown: false },
      leftStick: { active: false, axisX: 0 },
      rightStick: { active: true, axisX: 0.0, axisY: 0.92, power: 0.92, isShooting: true },
      gamepadState: { connected: false },
      camera: { x: 0, y: 0, zoom: 0.25 },
      isTouchDevice: true
    });
    assert.equal(handled, true);
    updateArena4(1 / 60, [op]);
    assert.equal(bastion.turretRelAngle, 0, 'P-03 barrel must stay locked at 0 during touch charge');
    if (bastion.plasmaPhase === 'FIRING') break;
  }
  assert.equal(bastion.plasmaPhase, 'FIRING', 'Touch rightStick tilt must complete 5s P-03 charge');

  const bm = orbitalBeams.find((b) => b.active);
  assert.ok(bm && bm.hitRock && bm.hitPlanetoidId === 'KOPALNIA', 'Rotated BASTION (-0.35) must hit KOPALNIA thin wall');
  const thinWallThick = p03BoreState.rockThicknessPx;
  assert.ok(thinWallThick >= 150 && thinWallThick <= 260,
    `Expected thin KOPALNIA wall ~150..260px, got ${thinWallThick.toFixed(1)}px`);
  const entryX0 = bm.x2;
  const entryY0 = bm.y2;
  const initialBeamLen = Math.hypot(bm.x2 - bm.x1, bm.y2 - bm.y1);
  const ux = (bm.x2 - bm.x1) / initialBeamLen;
  const uy = (bm.y2 - bm.y1) / initialBeamLen;

  // Wrog BLISKO wewnetrznej sciany (<= 155 px od exitPoint), wrog DALEKO za sciana (~620 px w linii promienia),
  // oraz sojusznik przed sciana (ochrona FF)
  const nearInnerEnemy = {
    name: 'NEAR_INNER', team: 'CYAN', isDead: false, isBot: true, hp: 500, w: 24, h: 70,
    x: p03BoreState.exitWorldX + ux * 85 - 12,
    y: p03BoreState.exitWorldY + uy * 85 - 35,
    vx: 0, vy: 0
  };
  const farBehindEnemy = {
    name: 'FAR_BEHIND', team: 'CYAN', isDead: false, isBot: true, hp: 500, w: 24, h: 70,
    x: p03BoreState.exitWorldX + ux * 620 - 12,
    y: p03BoreState.exitWorldY + uy * 620 - 35,
    vx: 0, vy: 0
  };
  const allyTgt = {
    name: 'ALLY_SAFE', team: 'ORANGE', isDead: false, isBot: true, hp: 100, w: 24, h: 70,
    x: bm.x1 + ux * 600 - 12, y: bm.y1 + uy * 600 - 35, vx: 0, vy: 0
  };

  // Po 1.0 s grzania (heatDepthPx ~ 95 px < thinWallThick ~ 210 px):
  // cieplo NIE dotarlo jeszcze do wewnetrznej kolizji -> brak ognia po wewnetrznej stronie i brak podpalenia wroga za sciana!
  for (let f = 0; f < 60; f++) {
    feedOrbitalInput(0, 'NONE', 0, 0, false);
    updateArena4(1 / 60, [op, nearInnerEnemy, farBehindEnemy, allyTgt]);
  }
  assert.ok(Math.abs(p03BoreState.heatDepthPx - 95) < 6,
    `After 1.0s at 95 px/s, heatDepthPx expected ~95px (got ${p03BoreState.heatDepthPx.toFixed(1)}px)`);
  assert.equal(p03BoreState.heatReachedExit, false, 'Heat must NOT have reached inner wall after 1.0s');
  assert.equal(orbitalPlasmaSurfaceFires.some((f) => f.active && f.isInnerExit), false,
    'Inner-wall exit fire must NOT spawn before heat reaches opposite collision');
  assert.equal(nearInnerEnemy.hp, 500, 'Enemy behind wall must stay unharmed BEFORE heat reaches inner collision');
  assert.ok(!nearInnerEnemy.burnTimer, 'Enemy behind wall must NOT be ignited BEFORE heat reaches inner collision');
  assert.equal(farBehindEnemy.hp, 500, 'Far enemy behind wall must stay unharmed');
  assert.equal(allyTgt.hp, 100, 'Friendly teammate must NOT take P-03 damage');
  assert.ok(!allyTgt.burnTimer, 'Friendly teammate must NOT be ignited by P-03');

  // Audyt spyCtx (tryb headless): miekki zar (ZERO #140d0c, ZERO #ffffff, ZERO stroke, ZERO gradientow w draw)
  const midGlowSpy = makeSpyCtx(844, 390);
  drawPlasmaBoreRockGlow(midGlowSpy.ctx, mine, orbitalBeams, 1.0);
  const mg = midGlowSpy.stats();
  assert.equal(mg.clipCalls, 1, 'Active thermal heating must execute exactly 1 clip() on target planetoid');
  assert.equal(mg.strokeCalls, 0, 'Soft thermal rock glow must have 0 strokes');
  assert.equal(mg.fillColors.has('#140d0c'), false, 'Opaque black char #140d0c must be completely removed');
  assert.equal(mg.fillColors.has('#ffffff'), false, 'Opaque white cap/ball #ffffff must be completely removed');
  assert.ok(mg.fillColors.has('#991b1b') && mg.fillColors.has('#dc2626') && mg.fillColors.has('#ea580c') && mg.fillColors.has('#f97316'),
    'Soft rock heating fallback must render translucent crimson/orange stamps');
  assert.equal(mg.nanCount, 0);
  assert.equal(mg.maxShadowBlur, 0);
  assert.equal(mg.gradientCalls, 0);
  assert.equal(mg.filterUsed, false);

  // Dokonczenie dogrzewania cienkiej sciany: dokladnie po przekroczeniu thinWallThick / 95 s (~2.2 s)
  const btBeforeThin = plasmaBoreFxStats.breakthroughCount;
  let thinReachSec = -1;
  for (let f = 61; f <= 210; f++) {
    feedOrbitalInput(0, 'NONE', 0, 0, false);
    updateArena4(1 / 60, [op, nearInnerEnemy, farBehindEnemy, allyTgt]);
    if (plasmaBoreFxStats.breakthroughCount > btBeforeThin && thinReachSec < 0) {
      thinReachSec = f / 60;
      break;
    }
  }
  const expectedThinSec = thinWallThick / PLASMA_HEAT_SPEED_PX_PER_SEC;
  assert.ok(thinReachSec > 0 && Math.abs(thinReachSec - expectedThinSec) <= 0.08,
    `Thin wall (${thinWallThick.toFixed(1)}px) must heat through at ~${expectedThinSec.toFixed(2)}s (got ${thinReachSec.toFixed(2)}s)`);

  // Kontynuujemy grzanie tej samej sciany jeszcze przez 4.0 s (lacznie > 6 s!) ->
  // TEST 1: Wiazka NADAL zatrzymuje sie na zewnetrznej scianie (NIE przelatuje na wylot!)
  for (let f = 0; f < 240; f++) {
    feedOrbitalInput(0, 'NONE', 0, 0, false);
    updateArena4(1 / 60, [op, nearInnerEnemy, farBehindEnemy, allyTgt]);
  }
  const postHeatLen = Math.hypot(bm.x2 - bm.x1, bm.y2 - bm.y1);
  const endpointDrift = Math.hypot(bm.x2 - entryX0, bm.y2 - entryY0);
  assert.equal(bm.hitRock, true, 'Beam must STILL terminate on rock even after 6+ seconds of heating');
  assert.equal(bm.hitPlanetoidId, 'KOPALNIA', 'Beam must stay stopped on KOPALNIA outer wall');
  assert.ok(endpointDrift < 12 && Math.abs(postHeatLen - initialBeamLen) < 12,
    `Beam MUST NOT pass through rock after heat reaches exit (len ${initialBeamLen.toFixed(0)} -> ${postHeatLen.toFixed(0)}, drift=${endpointDrift.toFixed(1)}px)`);
  assert.equal(p03BoreState.piercedWallCount, 0, 'Zero walls may be pierced by beam pass-through');
  assert.equal(p03BoreState.heatReachedExit, true);
  assert.equal(p03BoreState.progress, 1.0);

  // TEST 3: Ogien na wewnetrznej kolizji + lekkie iskry + podpalenie wroga w promieniu 155 px
  //         oraz brak obrazen u dalekiego wroga za sciana!
  const innerFires = orbitalPlasmaSurfaceFires.filter((f) => f.active && f.isInnerExit);
  assert.ok(innerFires.length >= 1, 'Heated-through wall must ignite inner-wall surface fire at exitPoint');
  const distFireToExit = Math.hypot(innerFires[0].worldX - p03BoreState.exitWorldX, innerFires[0].worldY - p03BoreState.exitWorldY);
  assert.ok(distFireToExit <= 6, `Inner-wall fire must sit strictly on exitPoint collision edge (dist=${distFireToExit.toFixed(1)}px)`);
  assert.ok(orbitalPlasmaBoreSparks.some((s) => s.active), 'Heated-through inner wall must continuously emit light sparks');

  assert.ok(nearInnerEnemy.burnTimer >= 160 && nearInnerEnemy.burnIntensity >= 0.65 && nearInnerEnemy.burnAttacker === op,
    `Enemy within 155px of heated inner wall must be ignited (timer=${nearInnerEnemy.burnTimer}, int=${nearInnerEnemy.burnIntensity})`);
  assert.ok(nearInnerEnemy.hp < 500 && nearInnerEnemy.hp > 320,
    `Near inner-wall enemy should take mild thermal DoT (not 320 DPS direct beam!), got hp=${nearInnerEnemy.hp.toFixed(1)}/500`);
  assert.equal(farBehindEnemy.hp, 500, 'Far enemy behind rock must take ZERO damage (beam does NOT pass through wall)');
  assert.ok(!farBehindEnemy.burnTimer, 'Far enemy behind rock (>155px from exit) must NOT be ignited');

  // TEST 5b: Jednorazowo wypiekany offscreen sprite 64x64 (w symulowanym DOM):
  // 2 canvasy 64x64 wypiekane RAZ, ctx.drawImage w drawPlasmaBoreRockGlow, 0 gradientow na glownym ctx!
  const prevDoc = globalThis.document;
  let offscreenCanvasesCreated = 0;
  let offscreenGradientCalls = 0;
  globalThis.document = {
    createElement(tag) {
      if (tag !== 'canvas') return null;
      offscreenCanvasesCreated++;
      const obj = {
        width: 0,
        height: 0,
        getContext(type) {
          if (type !== '2d') return null;
          return {
            fillStyle: '#000',
            clearRect() {},
            fillRect() {},
            createRadialGradient() {
              offscreenGradientCalls++;
              return { addColorStop() {} };
            }
          };
        }
      };
      return obj;
    }
  };
  try {
    resetPlasmaGlowSpritesForTest();
    assert.equal(ensurePlasmaGlowSprites(), true, 'Pre-baked 64x64 glow sprites must bake in DOM canvas environment');
    assert.equal(offscreenCanvasesCreated, 2, 'Must bake exactly 2 offscreen 64x64 sprites (red + warm) ONCE');
    assert.equal(offscreenGradientCalls, 2, 'Radial gradients allowed ONLY once during one-time sprite bake');
    assert.equal(plasmaBoreFxStats.glowSpriteBakeCount, 1);
    const sprites = getPlasmaGlowSprites();
    assert.equal(sprites.red.width, 64);
    assert.equal(sprites.warm.height, 64);

    // 3 kolejne wywolania draw(): 0 nowych canvasow, 0 gradientow na glownym ctx, >0 drawImage!
    for (let k = 0; k < 3; k++) {
      const spSpy = makeSpyCtx(844, 390);
      drawPlasmaBoreRockGlow(spSpy.ctx, mine, orbitalBeams, 4.0 + k * 0.016);
      drawPlasmaBoreSplashRays(spSpy.ctx, orbitalBeams, 4.0 + k * 0.016);
      const ss = spSpy.stats();
      assert.equal(ss.clipCalls, 1, 'Rock glow must clip exactly once on heated-through wall');
      assert.ok(ss.drawImageCalls >= 8, `Pre-baked sprite mode must stamp glow via ctx.drawImage (got ${ss.drawImageCalls})`);
      assert.equal(ss.gradientCalls, 0, 'ZERO gradients allowed on main ctx in draw()');
      assert.equal(ss.maxShadowBlur, 0, 'ZERO shadowBlur in draw()');
      assert.equal(ss.filterUsed, false, 'ZERO ctx.filter in draw()');
      assert.equal(ss.nanCount, 0, 'ZERO NaN in draw()');
    }
    assert.equal(offscreenCanvasesCreated, 2, 'Repeated draw() calls must NEVER allocate new offscreen canvases');
    assert.equal(offscreenGradientCalls, 2, 'Repeated draw() calls must NEVER re-create gradients');
  } finally {
    resetPlasmaGlowSpritesForTest();
    if (prevDoc === undefined) delete globalThis.document;
    else globalThis.document = prevDoc;
  }

  // B. GRUBA SCIANA (~734 px na KOPALNI przy bastion.angle = -0.15): trwa proporcjonalnie dluzej (~7.7 s przy 95 px/s)!
  bastion.angle = -0.15;
  bastion.angularVelocity = 0;
  applyPlanetoidRotationInPlace(bastion);
  feedOrbitalInput(0, 'NONE', 0, 0, false);
  updateArena4(1 / 60, [op]);
  const thickWallThick = p03BoreState.rockThicknessPx;
  assert.ok(thickWallThick >= 600 && thickWallThick <= 820,
    `Expected thick KOPALNIA wall ~600..820px, got ${thickWallThick.toFixed(1)}px`);

  const btBeforeThick = plasmaBoreFxStats.breakthroughCount;
  // Po 3.0 s (dawno po czasie dogrzania cienkiej sciany ~2.2 s!) gruba sciana nadal sie nagrzewa (~285 px)!
  for (let f = 1; f <= 180; f++) {
    feedOrbitalInput(0, 'NONE', 0, 0, false);
    updateArena4(1 / 60, [op]);
  }
  assert.equal(plasmaBoreFxStats.breakthroughCount, btBeforeThick,
    'Thick wall (~734px) must NOT reach inner collision after 3.0s at 95 px/s');
  assert.ok(Math.abs(p03BoreState.heatDepthPx - 285) < 12,
    `After 3.0s on thick wall at 95 px/s, heatDepthPx expected ~285px (got ${p03BoreState.heatDepthPx.toFixed(1)}px)`);

  let thickReachSec = -1;
  for (let f = 181; f <= 560; f++) {
    feedOrbitalInput(0, 'NONE', 0, 0, false);
    updateArena4(1 / 60, [op]);
    if (plasmaBoreFxStats.breakthroughCount > btBeforeThick) {
      thickReachSec = f / 60;
      break;
    }
  }
  const expectedThickSec = thickWallThick / PLASMA_HEAT_SPEED_PX_PER_SEC;
  assert.ok(thickReachSec > thinReachSec * 2.5 && Math.abs(thickReachSec - expectedThickSec) <= 0.14,
    `Thick wall (${thickWallThick.toFixed(1)}px) must heat through proportionally later at ~${expectedThickSec.toFixed(2)}s (got ${thickReachSec.toFixed(2)}s vs thin ${thinReachSec.toFixed(2)}s)`);

  // C. Suniecie promieniem po powierzchniach: ograniczone pula ogniska (<=24, odstep >=72 px) + lekkie iskry + obrot 1:1 z planetoida
  for (let f = 0; f < 140; f++) {
    feedOrbitalInput(-0.65, 'NONE', 0, 0, false);
    updateArena4(1 / 60, [op]);
  }
  const activeFires = orbitalPlasmaSurfaceFires.filter((x) => x.active);
  assert.ok(activeFires.length >= 2 && activeFires.length <= MAX_SURFACE_FIRES,
    `Sweeping across rock must ignite multiple bounded surface fires (got ${activeFires.length}/${MAX_SURFACE_FIRES})`);
  for (let i = 0; i < activeFires.length; i++) {
    for (let j = i + 1; j < activeFires.length; j++) {
      if (activeFires[i].planetoidId && activeFires[i].planetoidId === activeFires[j].planetoidId) {
        const d = Math.hypot(activeFires[i].localX - activeFires[j].localX, activeFires[i].localY - activeFires[j].localY);
        assert.ok(d >= SURFACE_FIRE_MIN_SPACING - 0.5 || activeFires[i].isInnerExit || activeFires[j].isInnerExit,
          `Surface fires on same planetoid must stay spaced >= ${SURFACE_FIRE_MIN_SPACING}px (got ${d.toFixed(1)}px)`);
      }
    }
  }

  // Ognisko powierzchniowe obraca sie 1:1 z planetoida i podpala postac wchodzaca w plomienie!
  const sampleFire = activeFires.find((f) => f.planetoidId === 'KOPALNIA') || activeFires[0];
  const prevFx = sampleFire.worldX;
  const prevFy = sampleFire.worldY;
  mine.angle += 0.35;
  applyPlanetoidRotationInPlace(mine);
  bastion.angle = -1.15;
  bastion.angularVelocity = 0;
  applyPlanetoidRotationInPlace(bastion);
  feedOrbitalInput(0, 'NONE', 0, 0, false);
  updateArena4(1 / 60, [op]);
  const fireShift = Math.hypot(sampleFire.worldX - prevFx, sampleFire.worldY - prevFy);
  assert.ok(fireShift > 20, `Surface fire must rotate 1:1 with planetoid (shifted ${fireShift.toFixed(1)}px)`);

  const walker = {
    name: 'FIRE_WALKER', team: 'CYAN', isDead: false, isBot: true, hp: 100, w: 24, h: 70,
    x: sampleFire.worldX - 12, y: sampleFire.worldY - 42, vx: 0, vy: 0
  };
  sampleFire.igniteCooldown = 0;
  updateArena4(1 / 60, [op, walker]);
  assert.ok(walker.burnTimer > 0 && walker.burnIntensity > 0 && walker.burnAttacker === op,
    'Combatant stepping into burning rock surface fire must be ignited with native burn status');

  // Audyt spyCtx warstwy swiata (ogniska + lekkie iskry): ZERO #140d0c, 0 shadowBlur/grad/filter/NaN, 0 clipCalls
  const fireSpy = makeSpyCtx(844, 390);
  drawPlasmaBoreSplashRays(fireSpy.ctx, orbitalBeams, 6.0);
  const fsStats = fireSpy.stats();
  assert.equal(fsStats.clipCalls, 0, 'World-space surface fires & sparks must emit 0 clipCalls');
  assert.equal(fsStats.fillColors.has('#140d0c'), false, 'Old opaque crater lip #140d0c must not exist');
  assert.ok(fsStats.fillColors.has('#ea580c') && fsStats.fillColors.has('#f97316') && fsStats.fillColors.has('#fde047'),
    'Surface fires must draw flickering flame tongues (#ea580c/#f97316/#fde047)');
  assert.equal(fsStats.nanCount, 0);
  assert.equal(fsStats.maxShadowBlur, 0);
  assert.equal(fsStats.gradientCalls, 0);
  assert.equal(fsStats.filterUsed, false);

  // D. Zejscie ze skaly i wygaszenie wiazki: stygnace slady (~5.0 s) i ogniska (~5.8 s) wygasaja czysto -> clipCalls === 0!
  assert.equal(hasActiveCoolingBoreScars(), true, 'Leaving rock must leave soft cooling thermal scars');
  const scarSpy = makeSpyCtx(844, 390);
  drawPlasmaBoreRockGlow(scarSpy.ctx, mine, orbitalBeams, 6.5);
  assert.equal(scarSpy.stats().clipCalls, 1, 'Cooling scar on KOPALNIA must clip exactly once');
  assert.equal(scarSpy.stats().fillColors.has('#140d0c'), false, 'Cooling scar must NOT draw opaque #140d0c');

  deactivateOrbitalTurret('test_fadeout');
  for (let f = 0; f < 360; f++) updateArena4(1 / 60, [op]);
  assert.equal(hasActiveCoolingBoreScars(), false, 'Cooling thermal scars must fully fade out after ~5.0s');
  for (let f = 0; f < 960 && plasmaBoreFxStats.activeSurfaceFires > 0; f++) updateArena4(1 / 60, [op]);
  assert.equal(plasmaBoreFxStats.activeSurfaceFires, 0, 'Surface fires and drip cascade must cleanly extinguish');
  const cooledSpy = makeSpyCtx(844, 390);
  const clipBeforeIdle = plasmaBoreFxStats.clipCalls;
  drawPlasmaBoreRockGlow(cooledSpy.ctx, mine, orbitalBeams, 13.0);
  assert.equal(cooledSpy.stats().clipCalls, 0, 'After cooling finishes, clipCalls must return to 0');
  assert.equal(plasmaBoreFxStats.clipCalls, clipBeforeIdle, 'plasmaBoreFxStats.clipCalls must not increment when idle');

  // E. Reset areny natychmiast zeruje wszystkie pule i stany do 0
  resetArena4();
  assert.equal(p03BoreState.active, false);
  assert.equal(p03BoreState.heatDepthPx, 0);
  assert.equal(p03BoreState.boreDepthPx, 0);
  assert.equal(p03BoreState.progress, 0);
  assert.equal(p03BoreState.heatReachedExit, false);
  assert.equal(p03BoreState.piercedWallCount, 0);
  assert.equal(hasActiveCoolingBoreScars(), false);
  assert.equal(plasmaBoreFxStats.activeSurfaceFires, 0);
  assert.equal(orbitalPlasmaBoreSparks.filter((x) => x.active).length, 0);
  assert.equal(orbitalPlasmaBoreScars.filter((x) => x.active).length, 0);
  assert.equal(orbitalPlasmaSurfaceFires.filter((x) => x.active).length, 0);
  console.log(`  [MEASURE] P-03 thermal conduction (95 px/s, NO pass-through): thin=${thinWallThick.toFixed(0)}px in ${thinReachSec.toFixed(2)}s, thick=${thickWallThick.toFixed(0)}px in ${thickReachSec.toFixed(2)}s | fires=${activeFires.length}/${MAX_SURFACE_FIRES}`);
  registerOrbitalEngineHooks(null);
});

// -------------------------------------------------------------------------
// 8. Manifest, pliki MP3, dynamiczny bore_loop, spatial zdalny i reset/mute
// -------------------------------------------------------------------------
test('8. P-03 6-part manifest/MP3 audit, dynamic bore_loop, remote spatial, silent reset & loop controller', () => {
  const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
  const manifest = JSON.parse(fs.readFileSync(path.join(ROOT, 'assets', 'audio', 'manifest.json'), 'utf8'));
  const p03Ids = [
    ['turret_p03_coil_step', false],
    ['turret_p03_surge', false],
    ['turret_p03_ignite', false],
    ['turret_p03_beam_loop', true],
    ['turret_p03_bore_loop', true],
    ['turret_p03_shutdown', false]
  ];
  for (const [id, isLoop] of p03Ids) {
    assert.ok(SOUND_CATALOG[id], `SOUND_CATALOG missing ${id}`);
    assert.equal(!!SOUND_CATALOG[id].loop, isLoop, `SOUND_CATALOG.${id}.loop mismatch`);
    const mEntry = manifest.files[id];
    assert.ok(mEntry && typeof mEntry.src === 'string', `manifest missing ${id}`);
    if (isLoop) assert.equal(mEntry.loop, true, `manifest.${id}.loop must be true`);
    const fp = path.join(ROOT, 'assets', 'audio', mEntry.src);
    assert.ok(fs.existsSync(fp), `Missing MP3: ${mEntry.src}`);
    const buf = fs.readFileSync(fp);
    assert.ok(buf.length > 4000, `MP3 too small: ${mEntry.src} (${buf.length}B)`);
    assert.ok(buf[0] === 0xff && (buf[1] & 0xe0) === 0xe0, `Invalid raw MPEG frame header in ${mEntry.src}`);
  }

  // Dynamiczny bore_loop przy trafieniu / zejsciu ze skaly + remote spatial: true + silent resetP03Turret
  resetArena4();
  const bastion = getPlanetoidStateById('BASTION');
  bastion.angle = -0.34;
  bastion.angularVelocity = 0;
  applyPlanetoidRotationInPlace(bastion);
  const remoteOp = makeOperator(bastion);
  remoteOp.isRemote = true;

  const rSounds = [];
  const activeLoops = new Map();
  const stopCalls = [];
  registerOrbitalEngineHooks({
    playSound(id, opts) { rSounds.push({ id, opts: opts ? { ...opts } : {} }); },
    startLoop(id, opts) {
      const h = { id, stopped: false, minGain: opts.gain, maxGain: opts.gain, minPitch: opts.pitch, maxPitch: opts.pitch, spatial: opts.spatial };
      activeLoops.set(id, h);
      return h;
    },
    updateLoop(h, opts) {
      if (!h || h.stopped) return false;
      h.minGain = Math.min(h.minGain, opts.gain);
      h.maxGain = Math.max(h.maxGain, opts.gain);
      h.minPitch = Math.min(h.minPitch, opts.pitch);
      h.maxPitch = Math.max(h.maxPitch, opts.pitch);
      h.lastX = opts.x; h.lastY = opts.y; h.spatial = opts.spatial;
      return true;
    },
    stopLoop(h, fadeSec) {
      if (h && !h.stopped) { h.stopped = true; activeLoops.delete(h.id); stopCalls.push({ id: h.id, fadeSec }); }
      return true;
    },
    screenShake() {}, addLight() {}, spawnSparks() {}, combatFeed() {}
  });

  assert.equal(activateOrbitalTurretAtTerminal(remoteOp, { planetoidId: 'BASTION', fromNetwork: true }), true);
  for (let f = 1; f <= 315; f++) {
    feedOrbitalInput(0, 'NONE', 0, 0, true);
    updateArena4(1 / 60, [remoteOp]);
    if (bastion.plasmaPhase === 'FIRING') break;
  }
  assert.equal(bastion.plasmaPhase, 'FIRING');
  assert.ok(activeLoops.has('turret_p03_beam_loop'), 'beam_loop must run during FIRING');
  assert.equal(activeLoops.get('turret_p03_beam_loop').spatial, true, 'Remote operator beam_loop must use spatial: true');
  assert.ok(rSounds.every((s) => s.opts.spatial === true), 'Remote operator one-shots must all use spatial: true');

  // 5.0 s przewiertu -> bore_loop gain ~0.38->0.92, pitch ~0.92->1.16
  for (let f = 0; f < 305; f++) {
    feedOrbitalInput(0, 'NONE', 0, 0, false);
    updateArena4(1 / 60, [remoteOp]);
  }
  const boreH = activeLoops.get('turret_p03_bore_loop');
  assert.ok(boreH, 'bore_loop must be active while beam hits KOPALNIA rock');
  assert.equal(boreH.spatial, true, 'Remote operator bore_loop must use spatial: true');
  assert.ok(boreH.minGain <= 0.42 && boreH.maxGain >= 0.89, `bore_loop gain expected 0.38->0.92, got ${boreH.minGain.toFixed(2)}->${boreH.maxGain.toFixed(2)}`);
  assert.ok(boreH.minPitch <= 0.94 && boreH.maxPitch >= 1.14, `bore_loop pitch expected 0.92->1.16, got ${boreH.minPitch.toFixed(2)}->${boreH.maxPitch.toFixed(2)}`);

  // Zejscie ze skaly -> natychmiastowy fade-out bore_loop (~0.14s) przy aktywnym beam_loop
  bastion.angle = -1.15;
  bastion.angularVelocity = 0;
  applyPlanetoidRotationInPlace(bastion);
  feedOrbitalInput(0, 'NONE', 0, 0, false);
  updateArena4(1 / 60, [remoteOp]);
  assert.equal(activeLoops.has('turret_p03_bore_loop'), false, 'bore_loop must stop when beam leaves rock');
  assert.equal(activeLoops.has('turret_p03_beam_loop'), true, 'beam_loop must remain active in open space');
  assert.ok(stopCalls.some((c) => c.id === 'turret_p03_bore_loop' && c.fadeSec >= 0.10), 'bore_loop must fade-stop');

  // Bezposredni resetP03Turret(): ciche uciecie petli (fadeSec === 0) bez dzwieku shutdown
  const soundsBeforeReset = rSounds.length;
  resetP03Turret({ controlState: orbitalControlState, getHooks: () => ({ playSound(id) { rSounds.push({ id }); } }) });
  assert.equal(activeLoops.size, 0, 'resetP03Turret must immediately stop all loops');
  assert.ok(stopCalls.some((c) => c.id === 'turret_p03_beam_loop' && c.fadeSec === 0), 'resetP03Turret must hard-stop beam_loop with fadeSec=0');
  assert.equal(rSounds.slice(soundsBeforeReset).some((s) => s.id === 'turret_p03_shutdown'), false, 'resetP03Turret must NOT play shutdown');

  // Bezpieczny kontroler petli w js/audio/logic.js w trybie headless + FakeAudioContext (mute & statechange)
  assert.equal(startLoop('turret_p03_beam_loop'), null, 'Headless startLoop without AudioContext must return null');
  assert.equal(updateLoop(null, { gain: 0.5 }), false);
  assert.equal(stopLoop(null, 0), false);
  let stoppedNodes = 0, disconnectedNodes = 0;
  const fakeParam = () => ({ value: 0.5, setValueAtTime() {}, setTargetAtTime() {}, cancelScheduledValues() {}, linearRampToValueAtTime() {} });
  const fakeNode = () => ({ connect() { return this; }, disconnect() { disconnectedNodes++; } });
  const fakeCtx = { state: 'running', currentTime: 0, createGain: () => Object.assign(fakeNode(), { gain: fakeParam() }), createStereoPanner: () => Object.assign(fakeNode(), { pan: fakeParam() }), createBufferSource: () => Object.assign(fakeNode(), { playbackRate: fakeParam(), start() {}, stop() { stoppedNodes++; } }) };
  const prevWindow = globalThis.window;
  globalThis.window = { AudioContext: function Fake() {} };
  const prevState = { ctx: audioState.ctx, sfxGain: audioState.sfxGain, gameState: audioState.gameState, hasUserGesture: audioState.hasUserGesture, muted: audioState.muted };
  audioState.ctx = fakeCtx;
  audioState.sfxGain = fakeCtx.createGain();
  audioState.gameState = 'PLAYING';
  audioState.hasUserGesture = true;
  audioState.muted = false;
  audioState.manifestOverrides.set('turret_p03_beam_loop', { urls: ['__test_beam__'], volume: 1.0, pitchJitter: 0, loop: true });
  audioState.decodedBuffers.set('__test_beam__', { duration: 3.55 });
  try {
    const h1 = startLoop('turret_p03_beam_loop', { x: 0, y: 0, gain: 0.7, spatial: false, fadeInSec: 0.14 });
    assert.ok(h1 && audioState.activeLoops.size === 1);
    assert.equal(updateLoop(h1, { gain: 0.6, pitch: 1.02, spatial: false }), true);
    syncAudioSettings({ muteAll: true });
    assert.equal(audioState.activeLoops.size, 0, 'Mute must stop all active loops immediately');
    assert.equal(stoppedNodes, 1);
    assert.equal(disconnectedNodes, 3, 'All 3 nodes (source, gain, panner) must disconnect on stop');
    audioState.muted = false;
    const h2 = startLoop('turret_p03_bore_loop', { x: 0, y: 0, gain: 0.5, spatial: false });
    assert.equal(h2, null, 'Unloaded bore_loop returns null safely');
    assert.equal(audioState.activeLoops.size, 0);
    audioState.manifestOverrides.set('turret_p03_bore_loop', { urls: ['__test_beam__'], volume: 1.0, pitchJitter: 0, loop: true });
    const h3 = startLoop('turret_p03_bore_loop', { x: 0, y: 0, gain: 0.5, spatial: false });
    assert.ok(h3 && audioState.activeLoops.size === 1);
    setAudioGameState('MENU');
    assert.equal(audioState.activeLoops.size, 0, 'Leaving PLAYING must stop all active loops');
    stopAllLoops(0);
  } finally {
    audioState.manifestOverrides.delete('turret_p03_beam_loop');
    audioState.manifestOverrides.delete('turret_p03_bore_loop');
    audioState.decodedBuffers.delete('__test_beam__');
    Object.assign(audioState, prevState);
    if (prevWindow === undefined) delete globalThis.window;
    else globalThis.window = prevWindow;
  }
  registerOrbitalEngineHooks(null);
});

console.log(`\nALL P-03 PLASMA & ACTIVE TERMINAL TESTS PASSED (${passed}/8).`);
