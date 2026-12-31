// =========================================================================
// ARENAS/ARENA4/TURRETP03PLASMA.JS - DZIALO P-03 BASTION (PLAZMOWY PROMIEN GODZILLI)
// Logika bojowa najpotezniejszego dziala areny:
// - 5.0 s ladowanie dwuetapowe:
//     Etap A (0..4.0 s): obie pionowe cewki reaktora od dolu do gory w 4 segmentach po 1 s,
//     Etap B (4.0..5.0 s): fala energii przez poziomy pasek obudowy (4.00..4.45 s),
//            szyny lufy (4.45..4.85 s) i glowice wylotowa (4.85..5.00 s),
// - 30.0 s ciagly promien soniczno-plazmowy ("promien Godzilli") z multi-pierce (~320 DPS,
//   polszerokosc 50 px), ciaglym odrzutem sonicznym, podpalaniem trafionych postaci (burn DoT),
//   erupcja 145 px na skale (~130 DPS), natychmiastowa detonacja beczek i 3.0 s cooldownem.
// - Przebijanie kolizji w stalym tempie PLASMA_BORE_SPEED_PX_PER_SEC = 200 px/s az do wyjscia
//   po drugiej stronie bryly (a po przebiciu promien leci na wylot i moze przepalac kolejne sciany),
//   z podpalaniem powierzchni i subtelnymi iskrami.
// Importuje WYLACZNIE ./plasmaFx.js, ./plasmaBoreFx.js, ./planetoidPhysics.js, ../../audio/index.js
// (0 cykli DAG, NIE importuje planetoidStrike.js). ZERO alokacji w petli. ZERO EMOJIS.
// =========================================================================

import {
  spawnPlasmaImpactParticles,
  spawnPlasmaMuzzleVentSpark,
  spawnPlasmaIgnitionBurst,
  spawnPlasmaRing,
  spawnPlasmaScorch,
  spawnPlasmaRockDebris,
  spawnPlasmaDustPlume,
  updatePlasmaFx,
  resetPlasmaFx
} from './plasmaFx.js';
import {
  MAX_ACTIVE_PIERCED_CHANNELS,
  computeLocalRockExitDistance,
  computeWorldPolygonExitDistance,
  clearActivePiercedBoreChannels,
  setActivePiercedBoreChannel,
  spawnCoolingBoreScar,
  triggerPlasmaBoreBreakthrough,
  spawnPlasmaBoreSparks,
  spawnPlasmaSurfaceFire,
  updatePlasmaBoreFx,
  resetPlasmaBoreFx
} from './plasmaBoreFx.js';
import { planetoidStates, getPlanetoidStateById } from './planetoidPhysics.js';
import {
  startLoop as engineStartLoop,
  updateLoop as engineUpdateLoop,
  stopLoop as engineStopLoop
} from '../../audio/index.js';

export const MAX_ORBITAL_BEAMS = 8;
export const P03_CHARGE_DURATION = 5.0;
export const P03_BEAM_DURATION = 30.0;
export const P03_COOLDOWN_DURATION = 3.0;
export const P03_CONTROL_DURATION = 42.0;

export const P03_BEAM_DPS = 320;
export const P03_BEAM_HALF_WIDTH = 50;
export const P03_IMPACT_RADIUS = 145;
export const P03_IMPACT_DPS = 130;
export const P03_AUDIO_PULSE_INTERVAL = 0.75;

export const PLASMA_BORE_SPEED_PX_PER_SEC = 200;
export const P03_BORE_TOLERANCE = 95;
export const P03_BORE_MAX_THICKNESS = 2400;
export const P03_BURN_DURATION_FRAMES = 195; // ~3.25 s (60 fps) w natywnym systemie podpalenia
const P03_BORE_DIR_COS_MIN = 0.9063; // cos(25 deg)
const P03_WALL_EXIT_EPS = 6;
const _p03BeamBurnOpts = Object.freeze({ maxDuration: 240, intensity: 0.85, maxIntensity: 1.0 });

export const p03BoreState = {
  active: false,
  planetoidId: null,
  platRef: null,
  anchorLocalX: 0,
  anchorLocalY: 0,
  anchorDirLocalX: -1,
  anchorDirLocalY: 0,
  entryLocalX: 0,
  entryLocalY: 0,
  dirLocalX: -1,
  dirLocalY: 0,
  hitWorldX: 0,
  hitWorldY: 0,
  exitLocalX: 0,
  exitLocalY: 0,
  exitWorldX: 0,
  exitWorldY: 0,
  entryDist: 0,
  exitDist: 0,
  rockThicknessPx: 0,
  rockThickness: 0,
  boreDepthPx: 0,
  depth: 0,
  dirWorldX: -1,
  dirWorldY: 0,
  timer: 0,
  progress: 0,
  breakthroughTriggered: false,
  piercedWallCount: 0
};

// Prealokowana lista aktualnie przebitych scian w linii promienia (0 alokacji w petli)
const _piercedWalls = new Array(MAX_ACTIVE_PIERCED_CHANNELS);
for (let i = 0; i < MAX_ACTIVE_PIERCED_CHANNELS; i++) {
  _piercedWalls[i] = {
    active: false,
    usedThisFrame: false,
    planetoidId: null,
    platRef: null,
    entryLocalX: 0,
    entryLocalY: 0,
    dirLocalX: -1,
    dirLocalY: 0,
    thickness: 0,
    seed: 0
  };
}
let _piercedSeedSeq = 1;

export const orbitalBeams = new Array(MAX_ORBITAL_BEAMS);
for (let i = 0; i < MAX_ORBITAL_BEAMS; i++) {
  orbitalBeams[i] = {
    active: false,
    x1: 0,
    y1: 0,
    x2: 0,
    y2: 0,
    life: 0,
    maxLife: P03_BEAM_DURATION,
    elapsed: 0,
    color: '#38bdf8',
    continuous: false,
    hitRock: false,
    nx: 0,
    ny: -1,
    hitNx: 0,
    hitNy: -1,
    planetoidId: null,
    hitPlanetoidId: null,
    boreActive: false,
    boreProgress: 0,
    boreDepth: 0,
    boreRockThickness: 0,
    borePlanetoidId: null,
    boreHitX: 0,
    boreHitY: 0,
    boreExitX: 0,
    boreExitY: 0,
    boreDirX: -1,
    boreDirY: 0,
    borePierced: false,
    borePiercedCount: 0
  };
}

let _beamCursor = 0;
let _activeContinuousBeam = null;
let _beamFxStepCount = 0;
let _scorchTimer = 0;
let _lastScorchPlanetoidId = null;
let _lastScorchLocalX = 0;
let _lastScorchLocalY = 0;
let _hasLastScorch = false;

const _muzzleTipScratch = { mx: 0, my: 0, cosA: 1, sinA: 0 };
const _hitNormalScratch = { nx: 0, ny: -1, hitPlanetoidId: null };
const _rayHitScratch = { hit: false, t: 1.0001, x: 0, y: 0, nx: 0, ny: -1, plat: null };
const _traceOutScratch = {
  hitRock: false,
  fx2: 0,
  fy2: 0,
  nx: 0,
  ny: -1,
  hitPlanetoidId: null,
  hitPlat: null,
  inAnyRock: false
};
const _lastPiercedScratch = {
  valid: false,
  planetoidId: null,
  platRef: null,
  entryLocalX: 0,
  entryLocalY: 0,
  dirLocalX: -1,
  dirLocalY: 0,
  hitWorldX: 0,
  hitWorldY: 0,
  exitLocalX: 0,
  exitLocalY: 0,
  exitWorldX: 0,
  exitWorldY: 0,
  entryDist: 0,
  exitDist: 0,
  thickness: 0
};
const _beamLoopOpts = { x: 0, y: 0, gain: 0.76, pitch: 1.0, fadeInSec: 0.14, spatial: true };
const _boreLoopOpts = { x: 0, y: 0, gain: 0.38, pitch: 0.92, fadeInSec: 0.08, spatial: true };

let _beamLoopHandle = null;
let _beamLoopUpdateFn = null;
let _beamLoopStopFn = null;
let _beamLoopRetryTimer = 0;

let _boreLoopHandle = null;
let _boreLoopUpdateFn = null;
let _boreLoopStopFn = null;
let _boreLoopRetryTimer = 0;

let _lastHooks = null;
let _lastLocalOp = true;

function isLocalP03Operator(owner) {
  if (!owner || owner.isRemote || owner.isBot) return false;
  if (typeof window !== 'undefined' && window.player) return owner === window.player;
  return true;
}

function emitP03Sound(soundId, x, y, pitch, gainScale, localOp, hooks) {
  if (!hooks || typeof hooks.playSound !== 'function') return;
  hooks.playSound(soundId, { x, y, pitch, gainScale, spatial: !localOp });
}

function stopP03BeamLoop(fadeSec) {
  const h = _beamLoopHandle;
  const stopFn = _beamLoopStopFn || engineStopLoop;
  _beamLoopHandle = null;
  _beamLoopUpdateFn = null;
  _beamLoopStopFn = null;
  _beamLoopRetryTimer = 0;
  if (h) {
    try { stopFn(h, fadeSec); } catch (_) {}
  }
}

function stopP03BoreLoop(fadeSec) {
  const h = _boreLoopHandle;
  const stopFn = _boreLoopStopFn || engineStopLoop;
  _boreLoopHandle = null;
  _boreLoopUpdateFn = null;
  _boreLoopStopFn = null;
  _boreLoopRetryTimer = 0;
  if (h) {
    try { stopFn(h, fadeSec); } catch (_) {}
  }
}

function stopAllP03Loops(fadeSec) {
  stopP03BeamLoop(fadeSec);
  stopP03BoreLoop(fadeSec);
}

function ensureP03BeamLoop(mx, my, localOp, hooks) {
  if (_beamLoopHandle && !_beamLoopHandle.stopped) return;
  const startFn = (hooks && typeof hooks.startLoop === 'function') ? hooks.startLoop : engineStartLoop;
  const updateFn = (hooks && typeof hooks.updateLoop === 'function') ? hooks.updateLoop : engineUpdateLoop;
  const stopFn = (hooks && typeof hooks.stopLoop === 'function') ? hooks.stopLoop : engineStopLoop;
  _beamLoopOpts.x = mx;
  _beamLoopOpts.y = my;
  _beamLoopOpts.gain = localOp ? 0.76 : 0.58;
  _beamLoopOpts.pitch = 1.0;
  _beamLoopOpts.fadeInSec = 0.14;
  _beamLoopOpts.spatial = !localOp;
  const handle = startFn('turret_p03_beam_loop', _beamLoopOpts);
  if (handle) {
    _beamLoopHandle = handle;
    _beamLoopUpdateFn = updateFn;
    _beamLoopStopFn = stopFn;
    _beamLoopRetryTimer = 0;
  } else {
    _beamLoopRetryTimer = 0.25;
  }
}

function syncP03BeamLoop(mx, my, beamElapsed, beamRemaining, localOp, safeDt, hooks) {
  if (_beamLoopHandle && _beamLoopHandle.stopped) {
    _beamLoopHandle = null;
    _beamLoopUpdateFn = null;
    _beamLoopStopFn = null;
  }
  if (!_beamLoopHandle) {
    _beamLoopRetryTimer -= safeDt;
    if (_beamLoopRetryTimer <= 0) {
      ensureP03BeamLoop(mx, my, localOp, hooks);
    }
    return;
  }
  let pitch = 1.0 + Math.sin(beamElapsed * 2.1) * 0.018;
  if (beamRemaining < 3.0) {
    const tailT = clamp(beamRemaining / 3.0, 0, 1);
    pitch = 0.92 + (pitch - 0.92) * tailT;
  }
  _beamLoopOpts.x = mx;
  _beamLoopOpts.y = my;
  _beamLoopOpts.gain = localOp ? 0.76 : 0.58;
  _beamLoopOpts.pitch = pitch;
  _beamLoopOpts.fadeInSec = 0;
  _beamLoopOpts.spatial = !localOp;
  const updateFn = _beamLoopUpdateFn || engineUpdateLoop;
  updateFn(_beamLoopHandle, _beamLoopOpts);
}

function syncP03BoreLoop(inAnyRock, fx2, fy2, boreProgress, localOp, safeDt, hooks) {
  if (_boreLoopHandle && _boreLoopHandle.stopped) {
    _boreLoopHandle = null;
    _boreLoopUpdateFn = null;
    _boreLoopStopFn = null;
  }
  if (!inAnyRock) {
    if (_boreLoopHandle) stopP03BoreLoop(0.14);
    _boreLoopRetryTimer = 0;
    return;
  }
  const p = clamp(boreProgress, 0, 1);
  const gain = 0.38 + p * 0.54;
  const pitch = 0.92 + p * 0.24;
  _boreLoopOpts.x = fx2;
  _boreLoopOpts.y = fy2;
  _boreLoopOpts.gain = gain;
  _boreLoopOpts.pitch = pitch;
  _boreLoopOpts.spatial = !localOp;

  if (!_boreLoopHandle) {
    _boreLoopRetryTimer -= safeDt;
    if (_boreLoopRetryTimer > 0) return;
    const startFn = (hooks && typeof hooks.startLoop === 'function') ? hooks.startLoop : engineStartLoop;
    const updateFn = (hooks && typeof hooks.updateLoop === 'function') ? hooks.updateLoop : engineUpdateLoop;
    const stopFn = (hooks && typeof hooks.stopLoop === 'function') ? hooks.stopLoop : engineStopLoop;
    _boreLoopOpts.fadeInSec = 0.08;
    const handle = startFn('turret_p03_bore_loop', _boreLoopOpts);
    if (handle) {
      _boreLoopHandle = handle;
      _boreLoopUpdateFn = updateFn;
      _boreLoopStopFn = stopFn;
      _boreLoopRetryTimer = 0;
    } else {
      _boreLoopRetryTimer = 0.25;
    }
    return;
  }
  _boreLoopOpts.fadeInSec = 0;
  const updateFn = _boreLoopUpdateFn || engineUpdateLoop;
  updateFn(_boreLoopHandle, _boreLoopOpts);
}

function clamp(v, lo, hi) {
  return v < lo ? lo : (v > hi ? hi : v);
}

function commitActiveBoreToCoolingScar() {
  if (!p03BoreState.planetoidId) return;
  if (p03BoreState.boreDepthPx <= 6) return;
  const thick = (Number.isFinite(p03BoreState.rockThicknessPx) && p03BoreState.rockThicknessPx > 6)
    ? p03BoreState.rockThicknessPx
    : Math.max(24, p03BoreState.boreDepthPx);
  const heat = clamp(0.32 + 0.68 * Math.max(p03BoreState.progress, Math.min(1, p03BoreState.boreDepthPx / 160)), 0.25, 1.0);
  spawnCoolingBoreScar(
    p03BoreState.planetoidId,
    p03BoreState.entryLocalX,
    p03BoreState.entryLocalY,
    p03BoreState.dirLocalX,
    p03BoreState.dirLocalY,
    thick,
    Math.min(thick, p03BoreState.boreDepthPx),
    heat,
    p03BoreState.breakthroughTriggered
  );
}

function retireAllPiercedWalls(commitCooling = true) {
  for (let i = 0; i < MAX_ACTIVE_PIERCED_CHANNELS; i++) {
    const pw = _piercedWalls[i];
    if (!pw.active) continue;
    if (commitCooling && pw.planetoidId && pw.thickness > 6) {
      spawnCoolingBoreScar(
        pw.planetoidId,
        pw.entryLocalX,
        pw.entryLocalY,
        pw.dirLocalX,
        pw.dirLocalY,
        pw.thickness,
        pw.thickness,
        0.92,
        true
      );
    }
    pw.active = false;
    pw.usedThisFrame = false;
    pw.planetoidId = null;
    pw.platRef = null;
    pw.thickness = 0;
  }
  clearActivePiercedBoreChannels();
}

function clearActiveBoreFields() {
  p03BoreState.active = false; p03BoreState.planetoidId = null; p03BoreState.platRef = null;
  p03BoreState.anchorLocalX = 0; p03BoreState.anchorLocalY = 0;
  p03BoreState.anchorDirLocalX = -1; p03BoreState.anchorDirLocalY = 0;
  p03BoreState.entryLocalX = 0; p03BoreState.entryLocalY = 0;
  p03BoreState.dirLocalX = -1; p03BoreState.dirLocalY = 0;
  p03BoreState.hitWorldX = 0; p03BoreState.hitWorldY = 0;
  p03BoreState.exitLocalX = 0; p03BoreState.exitLocalY = 0;
  p03BoreState.exitWorldX = 0; p03BoreState.exitWorldY = 0;
  p03BoreState.entryDist = 0; p03BoreState.exitDist = 0;
  p03BoreState.rockThicknessPx = 0; p03BoreState.rockThickness = 0;
  p03BoreState.boreDepthPx = 0; p03BoreState.depth = 0;
  p03BoreState.dirWorldX = -1; p03BoreState.dirWorldY = 0;
  p03BoreState.timer = 0; p03BoreState.progress = 0;
  p03BoreState.breakthroughTriggered = false; p03BoreState.piercedWallCount = 0;
}

function resetBoreState(commitPierced = false) {
  retireAllPiercedWalls(commitPierced);
  clearActiveBoreFields();
}

function syncBoreToBeam(bm) {
  if (!bm) return;
  bm.boreActive = p03BoreState.active;
  bm.boreProgress = p03BoreState.progress;
  bm.boreDepth = p03BoreState.boreDepthPx;
  bm.boreRockThickness = p03BoreState.rockThicknessPx;
  bm.borePlanetoidId = p03BoreState.planetoidId;
  bm.boreHitX = p03BoreState.hitWorldX; bm.boreHitY = p03BoreState.hitWorldY;
  bm.boreExitX = p03BoreState.exitWorldX; bm.boreExitY = p03BoreState.exitWorldY;
  bm.boreDirX = p03BoreState.dirWorldX; bm.boreDirY = p03BoreState.dirWorldY;
  bm.borePierced = p03BoreState.breakthroughTriggered;
  bm.borePiercedCount = p03BoreState.piercedWallCount;
}

function recordLastPiercedWall(
  planetoidId, platRef, localX, localY, localDirX, localDirY,
  hx, hy, exitWorldX, exitWorldY, entryDist, exitDist, thickness
) {
  const lp = _lastPiercedScratch;
  lp.valid = true; lp.planetoidId = planetoidId; lp.platRef = platRef;
  lp.entryLocalX = localX; lp.entryLocalY = localY;
  lp.dirLocalX = localDirX; lp.dirLocalY = localDirY;
  lp.hitWorldX = hx; lp.hitWorldY = hy;
  lp.exitLocalX = localX + localDirX * thickness;
  lp.exitLocalY = localY + localDirY * thickness;
  lp.exitWorldX = exitWorldX; lp.exitWorldY = exitWorldY;
  lp.entryDist = entryDist; lp.exitDist = exitDist; lp.thickness = thickness;
}

function findMatchingPiercedWall(planetoidId, platRef, localX, localY, localDirX, localDirY, liveThickness) {
  const tolSq = P03_BORE_TOLERANCE * P03_BORE_TOLERANCE;
  for (let i = 0; i < MAX_ACTIVE_PIERCED_CHANNELS; i++) {
    const pw = _piercedWalls[i];
    if (!pw.active || pw.usedThisFrame) continue;
    if (pw.planetoidId !== planetoidId) continue;
    if (!planetoidId && pw.platRef !== platRef) continue;
    const dx = localX - pw.entryLocalX;
    const dy = localY - pw.entryLocalY;
    if (dx * dx + dy * dy > tolSq) continue;
    const dirDot = localDirX * pw.dirLocalX + localDirY * pw.dirLocalY;
    if (dirDot < P03_BORE_DIR_COS_MIN) continue;
    // Zapobiega przeskoczeniu na znacznie grubsza sciane bez przepalenia
    if (liveThickness > pw.thickness + 95) continue;
    return pw;
  }
  return null;
}

function addPiercedWall(planetoidId, platRef, localX, localY, localDirX, localDirY, thickness) {
  let slot = null;
  for (let i = 0; i < MAX_ACTIVE_PIERCED_CHANNELS; i++) {
    if (!_piercedWalls[i].active) {
      slot = _piercedWalls[i];
      break;
    }
  }
  if (!slot) {
    slot = _piercedWalls[0];
  }
  slot.active = true;
  slot.usedThisFrame = true;
  slot.planetoidId = planetoidId || null;
  slot.platRef = platRef || null;
  slot.entryLocalX = localX;
  slot.entryLocalY = localY;
  slot.dirLocalX = localDirX;
  slot.dirLocalY = localDirY;
  slot.thickness = thickness;
  slot.seed = (_piercedSeedSeq++ * 2.17) % 100;
  return slot;
}

function castRayZeroAlloc(x1, y1, x2, y2, ignorePlanetoidId, deps) {
  if (typeof deps.raycastPolygonsInto === 'function') {
    return deps.raycastPolygonsInto(x1, y1, x2, y2, ignorePlanetoidId, _rayHitScratch);
  }
  return deps.raycastPolygons(x1, y1, x2, y2, ignorePlanetoidId);
}

/**
 * Sledzi wiazke P-03 z fizycznym przepalaniem kolizji w tempie PLASMA_BORE_SPEED_PX_PER_SEC (200 px/s):
 * - wyznacza dokladny odcinek [entryDist, exitDist] i grubosc rockThicknessPx = max(1, exitDist - entryDist),
 * - przechodzi na wylot przez sciany juz przebite (dopoki wiazka trzyma kanal),
 * - gdy boreDepthPx >= rockThicknessPx: przebija sciane (iskry + ogien na wylocie i wlocie) i leci dalej
 *   (a jesli za nia jest kolejna kolizja, zaczyna przepalac kolejna sciane od 0),
 * - przy sunieciu poza tolerancje jednego kanalu odklada stygnacy slad, iskry i ogien powierzchniowy.
 * ZERO alokacji w petli.
 */
function traceP03BeamWithPenetration(mx, my, cosA, sinA, range, ownPlanetoidId, safeDt, owner, ownerTeam, deps) {
  const endX = mx + cosA * range;
  const endY = my + sinA * range;

  for (let i = 0; i < MAX_ACTIVE_PIERCED_CHANNELS; i++) {
    _piercedWalls[i].usedThisFrame = false;
  }
  _lastPiercedScratch.valid = false;

  let curDist = 0;
  let blockingFound = false;
  let fx2 = endX;
  let fy2 = endY;
  let outNx = -cosA;
  let outNy = -sinA;
  let outPlanetoidId = null;
  let outPlat = null;
  const tolSq = P03_BORE_TOLERANCE * P03_BORE_TOLERANCE;

  for (let step = 0; step <= MAX_ACTIVE_PIERCED_CHANNELS; step++) {
    const sx = mx + cosA * curDist;
    const sy = my + sinA * curDist;
    const hit = castRayZeroAlloc(sx, sy, endX, endY, ownPlanetoidId, deps);
    if (!hit) {
      fx2 = endX;
      fy2 = endY;
      outNx = -cosA;
      outNy = -sinA;
      outPlanetoidId = null;
      outPlat = null;
      break;
    }

    const hx = hit.x;
    const hy = hit.y;
    const hitPlat = hit.plat || null;
    const hitInfo = resolveHitNormalAndPlanetoid(hit, cosA, sinA);
    const nx = hitInfo.nx;
    const ny = hitInfo.ny;
    const hitPlanetoidId = hitInfo.hitPlanetoidId;
    const segStepDist = Math.hypot(hx - sx, hy - sy);
    const entryDist = curDist + segStepDist;

    if (hitPlat && hitPlat.isWall) {
      fx2 = hx; fy2 = hy; outNx = nx; outNy = ny; outPlanetoidId = null; outPlat = hitPlat;
      blockingFound = true;
      if (p03BoreState.active || p03BoreState.boreDepthPx > 0 || p03BoreState.planetoidId !== null) {
        commitActiveBoreToCoolingScar();
        clearActiveBoreFields();
      }
      break;
    }

    const hitPs = hitPlanetoidId ? getPlanetoidStateById(hitPlanetoidId) : null;
    let localX = hx, localY = hy, localDirX = cosA, localDirY = sinA;
    let rockThicknessPx = P03_BORE_MAX_THICKNESS;

    if (hitPs) {
      const cosP = Number.isFinite(hitPs.cos) ? hitPs.cos : Math.cos(hitPs.angle || 0);
      const sinP = Number.isFinite(hitPs.sin) ? hitPs.sin : Math.sin(hitPs.angle || 0);
      const relX = hx - hitPs.cx, relY = hy - hitPs.cy;
      localX = relX * cosP + relY * sinP;
      localY = -relX * sinP + relY * cosP;
      localDirX = cosA * cosP + sinA * sinP;
      localDirY = -cosA * sinP + sinA * cosP;
      rockThicknessPx = computeLocalRockExitDistance(hitPs, localX, localY, localDirX, localDirY, P03_BORE_MAX_THICKNESS);
    } else if (hitPlat && hitPlat.isClosedPolygon && Array.isArray(hitPlat.polygon)) {
      rockThicknessPx = computeWorldPolygonExitDistance(hitPlat.polygon, hx, hy, cosA, sinA, P03_BORE_MAX_THICKNESS);
    }

    rockThicknessPx = Math.max(1, rockThicknessPx);
    const exitDist = entryDist + rockThicknessPx;
    const exitWorldX = hx + cosA * rockThicknessPx;
    const exitWorldY = hy + sinA * rockThicknessPx;

    // 1. Sprawdz, czy ta sciana zostala juz przebita na tym samym kanale
    const matchedPierced = findMatchingPiercedWall(hitPlanetoidId, hitPlat, localX, localY, localDirX, localDirY, rockThicknessPx);
    if (matchedPierced) {
      matchedPierced.usedThisFrame = true;
      matchedPierced.entryLocalX = localX; matchedPierced.entryLocalY = localY;
      matchedPierced.dirLocalX = localDirX; matchedPierced.dirLocalY = localDirY;
      matchedPierced.thickness = rockThicknessPx;
      recordLastPiercedWall(hitPlanetoidId, hitPlat, localX, localY, localDirX, localDirY, hx, hy, exitWorldX, exitWorldY, entryDist, exitDist, rockThicknessPx);
      curDist = exitDist + P03_WALL_EXIT_EPS;
      if (curDist >= range - 2) {
        fx2 = endX; fy2 = endY; outNx = -cosA; outNy = -sinA; outPlanetoidId = null; outPlat = null;
        break;
      }
      continue;
    }

    // 2. Sciana blokuje promien: aktualizujemy boreDepthPx w stalym tempie PLASMA_BORE_SPEED_PX_PER_SEC
    let sameChannel = false;
    const prevWasBlocking = !p03BoreState.breakthroughTriggered && (p03BoreState.planetoidId !== null || p03BoreState.platRef !== null);
    if (prevWasBlocking && p03BoreState.planetoidId === hitPlanetoidId && (hitPlanetoidId || p03BoreState.platRef === hitPlat)) {
      const dlx = localX - p03BoreState.anchorLocalX;
      const dly = localY - p03BoreState.anchorLocalY;
      const dirDot = localDirX * p03BoreState.anchorDirLocalX + localDirY * p03BoreState.anchorDirLocalY;
      if (dlx * dlx + dly * dly <= tolSq && dirDot >= P03_BORE_DIR_COS_MIN && Math.abs(entryDist - p03BoreState.entryDist) <= 220) {
        sameChannel = true;
      }
    }

    if (sameChannel) {
      p03BoreState.boreDepthPx += PLASMA_BORE_SPEED_PX_PER_SEC * safeDt;
      p03BoreState.timer += safeDt;
    } else {
      if (prevWasBlocking) commitActiveBoreToCoolingScar();
      p03BoreState.planetoidId = hitPlanetoidId; p03BoreState.platRef = hitPlat;
      p03BoreState.anchorLocalX = localX; p03BoreState.anchorLocalY = localY;
      p03BoreState.anchorDirLocalX = localDirX; p03BoreState.anchorDirLocalY = localDirY;
      p03BoreState.boreDepthPx = 0; p03BoreState.timer = 0; p03BoreState.breakthroughTriggered = false;
      if (safeDt > 0) {
        spawnPlasmaBoreSparks(hx, hy, nx, ny, cosA, sinA, 2);
        spawnPlasmaSurfaceFire(hitPs, hx, hy, nx, ny, owner, ownerTeam, 24);
      }
    }

    // 3. Przebicie tej sciany, gdy boreDepthPx >= rockThicknessPx -> promien leci na wylot!
    if (p03BoreState.boreDepthPx >= rockThicknessPx) {
      triggerPlasmaBoreBreakthrough(exitWorldX, exitWorldY, cosA, sinA);
      spawnPlasmaSurfaceFire(hitPs, exitWorldX, exitWorldY, cosA, sinA, owner, ownerTeam, 28);
      spawnPlasmaSurfaceFire(hitPs, hx, hy, nx, ny, owner, ownerTeam, 25);
      addPiercedWall(hitPlanetoidId, hitPlat, localX, localY, localDirX, localDirY, rockThicknessPx);
      recordLastPiercedWall(hitPlanetoidId, hitPlat, localX, localY, localDirX, localDirY, hx, hy, exitWorldX, exitWorldY, entryDist, exitDist, rockThicknessPx);
      clearActiveBoreFields();
      curDist = exitDist + P03_WALL_EXIT_EPS;
      if (curDist >= range - 2) {
        fx2 = endX; fy2 = endY; outNx = -cosA; outNy = -sinA; outPlanetoidId = null; outPlat = null;
        break;
      }
      continue;
    }

    // 4. Sciana nadal blokuje promien (boreDepthPx < rockThicknessPx)
    blockingFound = true;
    fx2 = hx; fy2 = hy; outNx = nx; outNy = ny; outPlanetoidId = hitPlanetoidId; outPlat = hitPlat;
    p03BoreState.entryLocalX = localX; p03BoreState.entryLocalY = localY;
    p03BoreState.dirLocalX = localDirX; p03BoreState.dirLocalY = localDirY;
    p03BoreState.hitWorldX = hx; p03BoreState.hitWorldY = hy;
    p03BoreState.entryDist = entryDist; p03BoreState.exitDist = exitDist;
    p03BoreState.rockThicknessPx = rockThicknessPx; p03BoreState.rockThickness = rockThicknessPx;
    p03BoreState.exitLocalX = localX + localDirX * rockThicknessPx;
    p03BoreState.exitLocalY = localY + localDirY * rockThicknessPx;
    p03BoreState.exitWorldX = exitWorldX; p03BoreState.exitWorldY = exitWorldY;
    p03BoreState.dirWorldX = cosA; p03BoreState.dirWorldY = sinA;
    p03BoreState.depth = p03BoreState.boreDepthPx;
    p03BoreState.progress = clamp(p03BoreState.boreDepthPx / rockThicknessPx, 0, 1);
    p03BoreState.active = p03BoreState.boreDepthPx > 0.5 && (hitPlanetoidId !== null || hitPlat !== null);
    p03BoreState.breakthroughTriggered = false;
    break;
  }

  // Wycofujemy nieuzywane przebite kanaly (wiazka zjechala ze sciany -> plynne stygniecie 4-5 s)
  let piercedCount = 0;
  clearActivePiercedBoreChannels();
  for (let i = 0; i < MAX_ACTIVE_PIERCED_CHANNELS; i++) {
    const pw = _piercedWalls[i];
    if (!pw.active) continue;
    if (!pw.usedThisFrame) {
      if (pw.planetoidId && pw.thickness > 6) {
        spawnCoolingBoreScar(
          pw.planetoidId,
          pw.entryLocalX,
          pw.entryLocalY,
          pw.dirLocalX,
          pw.dirLocalY,
          pw.thickness,
          pw.thickness,
          0.92,
          true
        );
      }
      pw.active = false;
      pw.planetoidId = null;
      pw.platRef = null;
      pw.thickness = 0;
      continue;
    }
    if (pw.planetoidId) {
      setActivePiercedBoreChannel(
        piercedCount,
        pw.planetoidId,
        pw.entryLocalX,
        pw.entryLocalY,
        pw.dirLocalX,
        pw.dirLocalY,
        pw.thickness,
        1.0,
        pw.seed
      );
    }
    piercedCount++;
  }

  if (!blockingFound) {
    if (piercedCount > 0 && _lastPiercedScratch.valid) {
      const lp = _lastPiercedScratch;
      p03BoreState.active = true; p03BoreState.planetoidId = lp.planetoidId; p03BoreState.platRef = lp.platRef;
      p03BoreState.entryLocalX = lp.entryLocalX; p03BoreState.entryLocalY = lp.entryLocalY;
      p03BoreState.dirLocalX = lp.dirLocalX; p03BoreState.dirLocalY = lp.dirLocalY;
      p03BoreState.hitWorldX = lp.hitWorldX; p03BoreState.hitWorldY = lp.hitWorldY;
      p03BoreState.exitLocalX = lp.exitLocalX; p03BoreState.exitLocalY = lp.exitLocalY;
      p03BoreState.exitWorldX = lp.exitWorldX; p03BoreState.exitWorldY = lp.exitWorldY;
      p03BoreState.entryDist = lp.entryDist; p03BoreState.exitDist = lp.exitDist;
      p03BoreState.rockThicknessPx = lp.thickness; p03BoreState.rockThickness = lp.thickness;
      p03BoreState.boreDepthPx = lp.thickness; p03BoreState.depth = lp.thickness;
      p03BoreState.dirWorldX = cosA; p03BoreState.dirWorldY = sinA;
      p03BoreState.progress = 1.0; p03BoreState.breakthroughTriggered = true; p03BoreState.piercedWallCount = piercedCount;
    } else if (p03BoreState.active || p03BoreState.boreDepthPx > 0 || p03BoreState.planetoidId !== null || p03BoreState.platRef !== null) {
      commitActiveBoreToCoolingScar();
      resetBoreState(false);
    }
  } else {
    p03BoreState.piercedWallCount = piercedCount;
  }

  _traceOutScratch.hitRock = blockingFound;
  _traceOutScratch.fx2 = fx2; _traceOutScratch.fy2 = fy2;
  _traceOutScratch.nx = outNx; _traceOutScratch.ny = outNy;
  _traceOutScratch.hitPlanetoidId = outPlanetoidId; _traceOutScratch.hitPlat = outPlat;
  _traceOutScratch.inAnyRock = blockingFound || piercedCount > 0;
  return _traceOutScratch;
}

function resetScorchTrackState() {
  _beamFxStepCount = 0;
  _scorchTimer = 0;
  _lastScorchPlanetoidId = null;
  _lastScorchLocalX = 0;
  _lastScorchLocalY = 0;
  _hasLastScorch = false;
}

function resolveHitNormalAndPlanetoid(wallHit, cosA, sinA) {
  if (!wallHit) {
    _hitNormalScratch.nx = -cosA;
    _hitNormalScratch.ny = -sinA;
    _hitNormalScratch.hitPlanetoidId = null;
    return _hitNormalScratch;
  }
  let nx = (typeof wallHit.nx === 'number' && Number.isFinite(wallHit.nx)) ? wallHit.nx : -cosA;
  let ny = (typeof wallHit.ny === 'number' && Number.isFinite(wallHit.ny)) ? wallHit.ny : -sinA;
  const nLen = Math.hypot(nx, ny);
  if (nLen > 1e-5) {
    nx /= nLen;
    ny /= nLen;
  } else {
    nx = -cosA;
    ny = -sinA;
  }
  // Normalna MUSI wskazywac na zewnatrz skaly (w strone nadlatujacego promienia)
  if (nx * cosA + ny * sinA > 0) {
    nx = -nx;
    ny = -ny;
  }
  _hitNormalScratch.nx = nx;
  _hitNormalScratch.ny = ny;
  _hitNormalScratch.hitPlanetoidId = (wallHit.plat && wallHit.plat.planetoidId) ? wallHit.plat.planetoidId : null;
  return _hitNormalScratch;
}

function recordBeamSurfaceScorch(hitPlanetoidId, fx2, fy2, nx, ny, force = false) {
  if (!hitPlanetoidId) {
    _hasLastScorch = false;
    _lastScorchPlanetoidId = null;
    return;
  }
  const hitPs = getPlanetoidStateById(hitPlanetoidId);
  if (!hitPs) return;

  const relX = fx2 - hitPs.cx;
  const relY = fy2 - hitPs.cy;
  const localX = relX * hitPs.cos + relY * hitPs.sin;
  const localY = -relX * hitPs.sin + relY * hitPs.cos;

  let shouldPlace = force || !_hasLastScorch || _lastScorchPlanetoidId !== hitPlanetoidId || _scorchTimer >= 0.08;
  if (!shouldPlace) {
    const dlx = localX - _lastScorchLocalX;
    const dly = localY - _lastScorchLocalY;
    if (dlx * dlx + dly * dly >= 26 * 26) shouldPlace = true;
  }
  if (!shouldPlace) return;

  const localNx = nx * hitPs.cos + ny * hitPs.sin;
  const localNy = -nx * hitPs.sin + ny * hitPs.cos;
  // Styczna w lokalnym ukladzie planetoidy: (-localNy, localNx)
  const localAngle = Math.atan2(localNx, -localNy);
  spawnPlasmaScorch(hitPlanetoidId, localX, localY, localAngle, localNx, localNy, fx2, fy2, nx, ny, force ? 46 : 40, 5.5);

  _lastScorchPlanetoidId = hitPlanetoidId;
  _lastScorchLocalX = localX;
  _lastScorchLocalY = localY;
  _hasLastScorch = true;
  _scorchTimer = 0;
}

export function allocOrbitalBeam(
  x1, y1, x2, y2, color, maxLife = P03_BEAM_DURATION, continuous = false,
  hitRock = false, nx = 0, ny = -1, planetoidId = 'BASTION', hitPlanetoidId = null
) {
  let slot = null;
  for (let i = 0; i < MAX_ORBITAL_BEAMS; i++) {
    const idx = (_beamCursor + i) % MAX_ORBITAL_BEAMS;
    if (!orbitalBeams[idx].active) {
      slot = orbitalBeams[idx];
      _beamCursor = (idx + 1) % MAX_ORBITAL_BEAMS;
      break;
    }
  }
  if (!slot) {
    slot = orbitalBeams[_beamCursor];
    _beamCursor = (_beamCursor + 1) % MAX_ORBITAL_BEAMS;
  }
  slot.active = true;
  slot.x1 = x1;
  slot.y1 = y1;
  slot.x2 = x2;
  slot.y2 = y2;
  slot.life = maxLife;
  slot.maxLife = maxLife;
  slot.elapsed = 0;
  slot.color = color || '#38bdf8';
  slot.continuous = !!continuous;
  slot.hitRock = !!hitRock;
  slot.nx = nx;
  slot.ny = ny;
  slot.hitNx = nx;
  slot.hitNy = ny;
  slot.planetoidId = planetoidId;
  slot.hitPlanetoidId = hitPlanetoidId;
  slot.boreActive = false;
  slot.boreProgress = 0;
  slot.boreDepth = 0;
  slot.boreRockThickness = 0;
  slot.borePlanetoidId = null;
  slot.boreHitX = 0;
  slot.boreHitY = 0;
  slot.boreExitX = 0;
  slot.boreExitY = 0;
  slot.boreDirX = -1;
  slot.boreDirY = 0;
  slot.borePierced = false;
  slot.borePiercedCount = 0;
  return slot;
}

function detonateBarrelsAlongPlasmaBeam(mx, my, fx2, fy2, halfW, impactR, hitRock, owner, deps) {
  const hooks = deps.getHooks();
  const barrels = (hooks && typeof hooks.getActiveBarrels === 'function') ? hooks.getActiveBarrels() : null;
  if (!Array.isArray(barrels) || barrels.length === 0) return;

  const segDx = fx2 - mx;
  const segDy = fy2 - my;
  const segLenSq = Math.max(1, segDx * segDx + segDy * segDy);
  const halfWSq = (halfW + 14) * (halfW + 14);
  const impactRSq = impactR * impactR;

  for (let i = 0; i < barrels.length; i++) {
    const b = barrels[i];
    if (!b || b.isDead) continue;
    const bx = b.x + (b.w || 26) * 0.5;
    const by = b.y + (b.h || 38) * 0.5;
    const proj = clamp(((bx - mx) * segDx + (by - my) * segDy) / segLenSq, 0, 1);
    const qx = mx + segDx * proj;
    const qy = my + segDy * proj;
    const dBeamSq = (bx - qx) * (bx - qx) + (by - qy) * (by - qy);
    const dImpSq = hitRock ? ((bx - fx2) * (bx - fx2) + (by - fy2) * (by - fy2)) : Infinity;

    if (dBeamSq <= halfWSq || dImpSq <= impactRSq) {
      if (typeof hooks.damageBarrel === 'function') {
        hooks.damageBarrel(b, 160, owner, segDx > 0 ? 8 : -8, -4);
      } else {
        b.hp = 0;
        if (owner) b.lastAttacker = owner;
        if (!b.fuseTimer || b.fuseTimer <= 0) b.fuseTimer = 0.05;
      }
    }
  }
}

function applyPlasmaBeamDamageTick(ps, mx, my, fx2, fy2, cosA, sinA, hitRock, beamDmg, impactBaseDmg, pushScale, combatants, deps) {
  const tDef = ps.def.turret;
  const ctrl = deps.controlState;
  const halfW = tDef.beamHalfWidth || P03_BEAM_HALF_WIDTH;
  const halfWSq = halfW * halfW;
  const impR = tDef.impactRadius || P03_IMPACT_RADIUS;
  const impRSq = impR * impR;

  detonateBarrelsAlongPlasmaBeam(mx, my, fx2, fy2, halfW, impR, hitRock, ctrl.owner, deps);

  if (!Array.isArray(combatants) || combatants.length === 0) return;

  const segDx = fx2 - mx;
  const segDy = fy2 - my;
  const segLenSq = Math.max(1, segDx * segDx + segDy * segDy);
  const igniteFn = typeof deps.igniteCombatant === 'function' ? deps.igniteCombatant : null;

  for (let i = 0; i < combatants.length; i++) {
    const tgt = combatants[i];
    if (!deps.isHostile(tgt, ctrl.owner, ctrl.ownerTeam)) continue;
    const cx = tgt.x + (tgt.w || 24) * 0.5;
    const cy = tgt.y + (tgt.h || 70) * 0.5;
    const proj = clamp(((cx - mx) * segDx + (cy - my) * segDy) / segLenSq, 0, 1);
    const qx = mx + segDx * proj;
    const qy = my + segDy * proj;
    const dSq = (cx - qx) * (cx - qx) + (cy - qy) * (cy - qy);

    if (dSq <= halfWSq) {
      deps.applyDamage(
        tgt,
        beamDmg,
        qx,
        qy,
        cosA * pushScale,
        sinA * pushScale * 0.65 - pushScale * 0.16,
        ctrl.owner,
        ctrl.ownerName,
        'ORBITAL_RAILGUN'
      );
      if (igniteFn && !tgt.isDead) {
        igniteFn(tgt, ctrl.owner, P03_BURN_DURATION_FRAMES, _p03BeamBurnOpts);
      }
      continue;
    }

    if (hitRock) {
      const idx = cx - fx2;
      const idy = cy - fy2;
      const iDistSq = idx * idx + idy * idy;
      if (iDistSq <= impRSq) {
        const iDist = Math.sqrt(iDistSq);
        const falloff = clamp(1 - iDist / impR, 0, 1);
        if (falloff > 0.01) {
          const outX = iDist > 1 ? (idx / iDist) : cosA;
          const outY = iDist > 1 ? (idy / iDist) : -1;
          deps.applyDamage(
            tgt,
            impactBaseDmg * falloff,
            cx,
            cy,
            outX * pushScale * 0.72 * falloff,
            outY * pushScale * 0.55 * falloff - pushScale * 0.14 * falloff,
            ctrl.owner,
            ctrl.ownerName,
            'ORBITAL_RAILGUN'
          );
          if (igniteFn && !tgt.isDead) {
            igniteFn(tgt, ctrl.owner, P03_BURN_DURATION_FRAMES, _p03BeamBurnOpts);
          }
        }
      }
    }
  }
}

function getP03MuzzleTip(ps, recoilOverride) {
  const tDef = ps.def.turret;
  const aimA = ps.turretWorldAngle;
  const cosA = Math.cos(aimA);
  const sinA = Math.sin(aimA);
  const mLenBase = (tDef.muzzleOffset && typeof tDef.muzzleOffset.x === 'number')
    ? tDef.muzzleOffset.x
    : (tDef.barrelLen || 285);
  const rec = (typeof recoilOverride === 'number') ? recoilOverride : (ps.railRecoil || 0);
  const mLen = Math.max(80, mLenBase - rec);
  _muzzleTipScratch.mx = ps.turretX + cosA * mLen;
  _muzzleTipScratch.my = ps.turretY + sinA * mLen;
  _muzzleTipScratch.cosA = cosA;
  _muzzleTipScratch.sinA = sinA;
  return _muzzleTipScratch;
}

export function fireP03PlasmaShot(ps, cosA, sinA, muzzleLen, combatants, fromNetwork, deps) {
  const tDef = ps.def.turret;
  const ctrl = deps.controlState;
  const hooks = deps.getHooks();
  const beamDur = tDef.beamDuration || P03_BEAM_DURATION;
  const kick = tDef.recoilKick || 34;

  ps.railRecoil = kick;
  ps.railHeat = 1.0;
  ps.turretRecoil = kick;
  ps.plasmaPhase = 'FIRING';
  ps.plasmaChargeTimer = tDef.chargeTime || P03_CHARGE_DURATION;
  ps.plasmaChargeStage = 7;
  ps.plasmaBeamTimer = beamDur;
  ps.plasmaBeamElapsed = 0;
  ps.plasmaCooldownTimer = 0;
  ps.plasmaHeat = 1.0;
  ps.plasmaAudioTimer = P03_AUDIO_PULSE_INTERVAL;
  ps.plasmaFxAccum = 0;
  ps.plasmaShakeTimer = 0.14;
  ps.muzzleFlashTimer = 0.24;
  ps.muzzleFlashMax = 0.24;
  ps.terminalPulseTimer = 0.30;
  ps.chargeRatio = 1;
  resetScorchTrackState();
  resetBoreState(false);

  const effMuzzle = Math.max(80, muzzleLen - kick * 0.65);
  const mx = ps.turretX + cosA * effMuzzle;
  const my = ps.turretY + sinA * effMuzzle;

  if (!fromNetwork) {
    ctrl.ammoLeft = Math.max(0, ctrl.ammoLeft - 1);
    ctrl.fireCooldown = tDef.cooldownDuration || P03_COOLDOWN_DURATION;
    ctrl.plasmaFiring = true;
    ctrl.plasmaBeamTimer = beamDur;
    // Gwarantujemy pelny czas na 30 s promienia (reczne WYJDZ nadal dziala w kazdej chwili)
    if (ctrl.timer < beamDur + 0.35) {
      ctrl.timer = beamDur + 0.35;
      if (ctrl.duration < ctrl.timer) ctrl.duration = ctrl.timer;
    }
  }

  const range = tDef.range || 5600;
  const tr = traceP03BeamWithPenetration(mx, my, cosA, sinA, range, ps.id, 0, ctrl.owner, ctrl.ownerTeam, deps);
  const fx2 = tr.fx2;
  const fy2 = tr.fy2;
  const nx = tr.nx;
  const ny = tr.ny;
  const hitRock = tr.hitRock;
  const hitPlanetoidId = tr.hitPlanetoidId;

  if (hitRock && tr.hitPlat) {
    deps.applyBulletImpulseToAsteroid(tr.hitPlat, fx2, fy2, cosA, sinA, 'ORBITAL_RAILGUN', tDef.damage || 65);
  }

  if (_activeContinuousBeam && _activeContinuousBeam.active) {
    _activeContinuousBeam.active = false;
  }
  _activeContinuousBeam = allocOrbitalBeam(
    mx,
    my,
    fx2,
    fy2,
    '#38bdf8',
    beamDur,
    true,
    hitRock,
    nx,
    ny,
    ps.id,
    hitPlanetoidId
  );
  syncBoreToBeam(_activeContinuousBeam);

  // Silny impuls startowy w momencie odpalenia (t = 5.00 s) + podpalenie trafionych postaci
  const initDmg = tDef.damage || 65;
  const initImpDmg = Math.round((tDef.impactDps || P03_IMPACT_DPS) * 0.28);
  applyPlasmaBeamDamageTick(ps, mx, my, fx2, fy2, cosA, sinA, hitRock, initDmg, initImpDmg, 11.5, combatants, deps);

  spawnPlasmaIgnitionBurst(mx, my, cosA, sinA, fx2, fy2, hitRock, nx, ny);
  if (hitRock && !(tr.hitPlat && tr.hitPlat.isWall)) {
    const hitPs = hitPlanetoidId ? getPlanetoidStateById(hitPlanetoidId) : null;
    if (hitPlanetoidId) recordBeamSurfaceScorch(hitPlanetoidId, fx2, fy2, nx, ny, true);
    spawnPlasmaSurfaceFire(hitPs, fx2, fy2, nx, ny, ctrl.owner, ctrl.ownerTeam, 26);
    spawnPlasmaBoreSparks(fx2, fy2, nx, ny, cosA, sinA, 3);
  }

  const localOp = fromNetwork ? false : isLocalP03Operator(ctrl.owner);
  _lastHooks = hooks;
  _lastLocalOp = localOp;
  stopAllP03Loops(0);
  if (hooks) {
    if (typeof hooks.screenShake === 'function') hooks.screenShake(11.0);
    emitP03Sound('turret_p03_ignite', mx, my, 1.0, localOp ? 1.0 : 0.90, localOp, hooks);
    if (typeof hooks.addLight === 'function') {
      hooks.addLight({ x: mx, y: my, radius: 520, color: '#38bdf8', intensity: 1.0, duration: 0.45, expand: true });
      if (hitRock) {
        hooks.addLight({ x: fx2, y: fy2, radius: 340, color: '#38bdf8', intensity: 0.9, duration: 0.35, expand: true });
      }
    }
  }
  ensureP03BeamLoop(mx, my, localOp, hooks);
}

function stepP03ContinuousBeam(ps, safeDt, combatants, deps) {
  const tDef = ps.def.turret;
  const ctrl = deps.controlState;
  const hooks = deps.getHooks();
  const beamDur = tDef.beamDuration || P03_BEAM_DURATION;
  const coolDur = tDef.cooldownDuration || P03_COOLDOWN_DURATION;

  ps.plasmaBeamTimer -= safeDt;
  ps.plasmaBeamElapsed += safeDt;
  _scorchTimer += safeDt;
  ctrl.plasmaBeamTimer = Math.max(0, ps.plasmaBeamTimer);

  // Utrzymaj czas sesji dopoki promien pali sie pelne 30 s
  if (ps.plasmaBeamTimer > 0 && ctrl.timer < ps.plasmaBeamTimer + 0.25) {
    ctrl.timer = ps.plasmaBeamTimer + 0.25;
    if (ctrl.duration < ctrl.timer) ctrl.duration = ctrl.timer;
  }

  // Lufa pozostaje wcisnieta w wibrujacym odrzucie przez caly czas trwania promienia
  ps.railRecoil = 22 + Math.sin(ps.plasmaBeamElapsed * 56) * 4.5;
  ps.turretRecoil = ps.railRecoil;
  ps.railHeat = 1.0;
  ps.plasmaHeat = 1.0;
  ps.chargeRatio = 1.0;
  ps.muzzleFlashTimer = 0.08;
  ps.terminalPulseTimer = 0.22;

  const tip = getP03MuzzleTip(ps, ps.railRecoil);
  const range = tDef.range || 5600;
  const tr = traceP03BeamWithPenetration(
    tip.mx,
    tip.my,
    tip.cosA,
    tip.sinA,
    range,
    ps.id,
    safeDt,
    ctrl.owner,
    ctrl.ownerTeam,
    deps
  );
  const fx2 = tr.fx2;
  const fy2 = tr.fy2;
  const nx = tr.nx;
  const ny = tr.ny;
  const hitRock = tr.hitRock;
  const hitPlanetoidId = tr.hitPlanetoidId;

  if (!_activeContinuousBeam || !_activeContinuousBeam.active) {
    _activeContinuousBeam = allocOrbitalBeam(
      tip.mx, tip.my, fx2, fy2, '#38bdf8', beamDur, true, hitRock, nx, ny, ps.id, hitPlanetoidId
    );
  }
  _activeContinuousBeam.x1 = tip.mx;
  _activeContinuousBeam.y1 = tip.my;
  _activeContinuousBeam.x2 = fx2;
  _activeContinuousBeam.y2 = fy2;
  _activeContinuousBeam.hitRock = hitRock;
  _activeContinuousBeam.nx = nx;
  _activeContinuousBeam.ny = ny;
  _activeContinuousBeam.hitNx = nx;
  _activeContinuousBeam.hitNy = ny;
  _activeContinuousBeam.hitPlanetoidId = hitPlanetoidId;
  _activeContinuousBeam.life = Math.max(0.01, ps.plasmaBeamTimer);
  _activeContinuousBeam.maxLife = beamDur;
  _activeContinuousBeam.elapsed = ps.plasmaBeamElapsed;

  syncBoreToBeam(_activeContinuousBeam);

  if (hitRock && tr.hitPlat) {
    deps.applyBulletImpulseToAsteroid(tr.hitPlat, fx2, fy2, tip.cosA, tip.sinA, 'ORBITAL_RAILGUN', (tDef.beamDps || P03_BEAM_DPS) * safeDt);
  }

  const beamDmg = (tDef.beamDps || P03_BEAM_DPS) * safeDt;
  const impDmg = (tDef.impactDps || P03_IMPACT_DPS) * safeDt;
  const pushStep = 28 * safeDt;
  applyPlasmaBeamDamageTick(ps, tip.mx, tip.my, fx2, fy2, tip.cosA, tip.sinA, hitRock, beamDmg, impDmg, pushStep, combatants, deps);

  // Odkladanie wypalonych szram oraz podpalanie powierzchni podczas suniecia promienia
  const hitSolidSurface = hitRock && !(tr.hitPlat && tr.hitPlat.isWall);
  if (hitSolidSurface) {
    const hitPs = hitPlanetoidId ? getPlanetoidStateById(hitPlanetoidId) : null;
    if (hitPlanetoidId) recordBeamSurfaceScorch(hitPlanetoidId, fx2, fy2, nx, ny, false);
    spawnPlasmaSurfaceFire(hitPs, fx2, fy2, nx, ny, ctrl.owner, ctrl.ownerTeam, 24);
  } else {
    _hasLastScorch = false;
    _lastScorchPlanetoidId = null;
  }

  // Kontrolowane emitery pulowane (bez przepelnienia pul przez 30 s)
  ps.plasmaFxAccum += safeDt;
  if (ps.plasmaFxAccum >= 0.036) {
    ps.plasmaFxAccum -= 0.036;
    _beamFxStepCount++;
    spawnPlasmaMuzzleVentSpark(tip.mx, tip.my, tip.cosA, tip.sinA);
    if (hitSolidSurface) {
      spawnPlasmaImpactParticles(fx2, fy2, nx, ny, 3);
      if ((_beamFxStepCount & 1) === 0) {
        spawnPlasmaRockDebris(fx2, fy2, nx, ny, 1);
        spawnPlasmaDustPlume(fx2, fy2, nx, ny, 1, 1.0);
        // Subtelne iskierki odskakujace wzdluz powierzchni przy kontakcie / sunieciu
        spawnPlasmaBoreSparks(fx2, fy2, nx, ny, tip.cosA, tip.sinA, 1);
      }
    }
  }

  // Cykliczne pierscienie nadcisnienia u wylotu i splaszczone fale uderzeniowe wzdloz normalnej skaly (co ~0.24 s)
  const prevRingTick = Math.floor((ps.plasmaBeamElapsed - safeDt) / 0.24);
  const currRingTick = Math.floor(ps.plasmaBeamElapsed / 0.24);
  if (currRingTick > prevRingTick) {
    const ang = ps.turretWorldAngle;
    spawnPlasmaRing(1, tip.mx, tip.my, ang, 14, 96, 0.30, '#bae6fd');
    if (hitRock) {
      spawnPlasmaRing(0, fx2, fy2, Math.atan2(ny, nx), 20, tDef.impactRadius || P03_IMPACT_RADIUS, 0.38, '#38bdf8');
    }
  }

  // Ciagla petla promienia + dynamiczna petla przewiertu skaly (oparta na boreProgress)
  const localOp = isLocalP03Operator(ctrl.owner);
  _lastHooks = hooks;
  _lastLocalOp = localOp;
  syncP03BeamLoop(tip.mx, tip.my, ps.plasmaBeamElapsed, ps.plasmaBeamTimer, localOp, safeDt, hooks);
  const boreAudioX = tr.hitRock ? fx2 : p03BoreState.hitWorldX;
  const boreAudioY = tr.hitRock ? fy2 : p03BoreState.hitWorldY;
  syncP03BoreLoop(tr.inAnyRock, boreAudioX, boreAudioY, p03BoreState.progress, localOp, safeDt, hooks);

  // Stabilne, czytelne drzenie podtrzymujace (~2.4 skalowane dystansem)
  ps.plasmaShakeTimer -= safeDt;
  if (ps.plasmaShakeTimer <= 0) {
    ps.plasmaShakeTimer = 0.14;
    if (hooks && typeof hooks.screenShake === 'function') {
      const sh = typeof deps.getScaledShake === 'function' ? deps.getScaledShake(2.5, fx2, fy2, 1.4) : 2.4;
      hooks.screenShake(sh);
    }
  }

  // Zakonczenie pelnego 30-sekundowego promienia -> COOLDOWN (3.0 s)
  if (ps.plasmaBeamTimer <= 0) {
    stopAllP03Loops(0.20);
    emitP03Sound('turret_p03_shutdown', tip.mx, tip.my, 1.0, localOp ? 0.85 : 0.70, localOp, hooks);
    if (_activeContinuousBeam) {
      _activeContinuousBeam.active = false;
      _activeContinuousBeam.boreActive = false;
      _activeContinuousBeam.boreProgress = 0;
      _activeContinuousBeam.boreDepth = 0;
      _activeContinuousBeam = null;
    }
    resetScorchTrackState();
    commitActiveBoreToCoolingScar();
    resetBoreState(true);
    ps.plasmaPhase = 'COOLDOWN';
    ps.plasmaChargeTimer = 0;
    ps.plasmaChargeStage = 0;
    ps.plasmaBeamTimer = 0;
    ps.plasmaCooldownTimer = coolDur;
    ps.plasmaHeat = 1.0;
    ps.chargeRatio = 0;
    ctrl.plasmaFiring = false;
    ctrl.plasmaBeamTimer = 0;
    ctrl.fireCooldown = coolDur;
  }
}

export function updateP03Control(ps, safeDt, combatants, fireFn, deps) {
  const tDef = ps.def.turret;
  const ctrl = deps.controlState;
  const hooks = deps.getHooks();
  const localOp = isLocalP03Operator(ctrl.owner);
  _lastHooks = hooks;
  _lastLocalOp = localOp;
  const cTime = tDef.chargeTime || P03_CHARGE_DURATION;
  const beamDur = tDef.beamDuration || P03_BEAM_DURATION;

  // 1. Aktywny 30-sekundowy ciagly promien (pali sie bez trzymania przycisku az do konca lub WYJDZ/smierci)
  if (ps.plasmaPhase === 'FIRING') {
    stepP03ContinuousBeam(ps, safeDt, combatants, deps);
    return;
  }

  // 2. Faza chlodzenia po promieniu: reaktor stygnie do zera przed kolejnym ladowaniem
  if (ps.plasmaPhase === 'COOLDOWN') {
    ps.chargeRatio = 0;
    ctrl.railCharging = false;
    ctrl.railChargeTimer = 0;
    ctrl.plasmaFiring = false;
    return;
  }

  // 3. Faza 5-sekundowego ladowania (Etap A: 0..4 s cewki 4x1 s -> Etap B: 4..5 s pasek/lufa/glowica)
  if (ps.plasmaPhase === 'CHARGING' || ctrl.railCharging) {
    if (!ctrl.inputFiring) {
      const prevCharge = Math.max(ps.plasmaChargeTimer || 0, ctrl.railChargeTimer || 0);
      stopAllP03Loops(0.20);
      if (prevCharge > 0.4) {
        emitP03Sound('turret_p03_shutdown', ps.turretX, ps.turretY, 1.0, localOp ? 0.85 : 0.70, localOp, hooks);
      }
      ps.plasmaPhase = 'IDLE';
      ps.plasmaChargeTimer = 0;
      ps.plasmaChargeStage = 0;
      ps.plasmaLastSegSfx = 0;
      ps.chargeRatio = 0;
      ctrl.railCharging = false;
      ctrl.railChargeTimer = 0;
      return;
    }

    ps.plasmaPhase = 'CHARGING';
    ctrl.railCharging = true;
    ctrl.railChargeTimer += safeDt;
    ps.plasmaChargeTimer = ctrl.railChargeTimer;
    ps.chargeRatio = clamp(ctrl.railChargeTimer / cTime, 0, 1);

    const needed = (cTime - ctrl.railChargeTimer) + beamDur + 0.5;
    if (ctrl.timer < needed) {
      ctrl.timer = needed;
      if (ctrl.duration < ctrl.timer) ctrl.duration = ctrl.timer;
    }

    const ct = ctrl.railChargeTimer;
    let stage = 1;
    if (ct >= 4.85) stage = 7;
    else if (ct >= 4.45) stage = 6;
    else if (ct >= 4.00) stage = 5;
    else if (ct >= 3.00) stage = 4;
    else if (ct >= 2.00) stage = 3;
    else if (ct >= 1.00) stage = 2;
    ps.plasmaChargeStage = stage;

    if (ct >= 1.00 && ps.plasmaLastSegSfx < 2) {
      ps.plasmaLastSegSfx = 2;
      emitP03Sound('turret_p03_coil_step', ps.turretX, ps.turretY, 0.94, localOp ? 0.86 : 0.72, localOp, hooks);
    }
    if (ct >= 2.00 && ps.plasmaLastSegSfx < 3) {
      ps.plasmaLastSegSfx = 3;
      emitP03Sound('turret_p03_coil_step', ps.turretX, ps.turretY, 1.08, localOp ? 0.94 : 0.79, localOp, hooks);
    }
    if (ct >= 3.00 && ps.plasmaLastSegSfx < 4) {
      ps.plasmaLastSegSfx = 4;
      emitP03Sound('turret_p03_coil_step', ps.turretX, ps.turretY, 1.24, localOp ? 1.0 : 0.85, localOp, hooks);
    }
    if (ct >= 4.00 && ps.plasmaLastSegSfx < 5) {
      ps.plasmaLastSegSfx = 5;
      emitP03Sound('turret_p03_surge', ps.turretX, ps.turretY, 1.0, localOp ? 1.0 : 0.85, localOp, hooks);
    }
    if (ct >= 4.85 && ps.plasmaLastSegSfx < 6) {
      ps.plasmaLastSegSfx = 6;
      const tip = getP03MuzzleTip(ps, 0);
      spawnPlasmaRing(2, tip.mx, tip.my, ps.turretWorldAngle, 86, 8, 0.15, '#e0f2fe');
      spawnPlasmaRing(2, tip.mx + tip.cosA * 18, tip.my + tip.sinA * 18, ps.turretWorldAngle, 64, 6, 0.12, '#38bdf8');
    }

    if (ct >= cTime) {
      ctrl.railCharging = false;
      ctrl.railChargeTimer = 0;
      ps.plasmaLastSegSfx = 0;
      fireFn(ps, ps.turretWorldAngle, combatants, false);
    }
    return;
  }

  // 4. IDLE -> start 5-sekundowego ladowania po wcisnieciu ognia (segment 1 w t = 0.00 s)
  if (ctrl.inputFiring && ctrl.fireCooldown <= 0 && ctrl.ammoLeft > 0) {
    ps.plasmaPhase = 'CHARGING';
    ps.plasmaChargeTimer = 0;
    ps.plasmaChargeStage = 1;
    ps.plasmaLastSegSfx = 1;
    ctrl.railCharging = true;
    ctrl.railChargeTimer = 0;
    ps.chargeRatio = 0.01;
    emitP03Sound('turret_p03_coil_step', ps.turretX, ps.turretY, 0.82, localOp ? 0.78 : 0.65, localOp, hooks);
  } else {
    ps.plasmaPhase = 'IDLE';
    ps.plasmaChargeTimer = 0;
    ps.plasmaChargeStage = 0;
    ps.chargeRatio = 0;
  }
}

export function abortP03Plasma(ps, ctrl, silent = false) {
  stopAllP03Loops(silent ? 0 : 0.20);
  if (_activeContinuousBeam) {
    _activeContinuousBeam.active = false;
    _activeContinuousBeam.boreActive = false;
    _activeContinuousBeam.boreProgress = 0;
    _activeContinuousBeam.boreDepth = 0;
    _activeContinuousBeam = null;
  }
  resetScorchTrackState();
  commitActiveBoreToCoolingScar();
  resetBoreState(true);
  for (let i = 0; i < MAX_ORBITAL_BEAMS; i++) {
    if (orbitalBeams[i].active && (!ps || orbitalBeams[i].planetoidId === ps.id)) {
      orbitalBeams[i].active = false;
      orbitalBeams[i].boreActive = false;
      orbitalBeams[i].boreProgress = 0;
      orbitalBeams[i].boreDepth = 0;
    }
  }
  if (ps) {
    const wasFiring = ps.plasmaPhase === 'FIRING';
    const wasCharging = ps.plasmaPhase === 'CHARGING';
    const prevCharge = Math.max(ps.plasmaChargeTimer || 0, (ctrl && ctrl.railChargeTimer) || 0);
    const alreadyCooling = ps.plasmaPhase === 'COOLDOWN' && (ps.plasmaCooldownTimer || 0) > 0;
    const coolDur = (ps.def && ps.def.turret && ps.def.turret.cooldownDuration) || P03_COOLDOWN_DURATION;
    if (!silent && (wasFiring || (wasCharging && prevCharge > 0.4))) {
      emitP03Sound('turret_p03_shutdown', ps.turretX, ps.turretY, 1.0, _lastLocalOp ? 0.85 : 0.70, _lastLocalOp, _lastHooks);
    }
    ps.plasmaChargeTimer = 0;
    ps.plasmaChargeStage = 0;
    ps.plasmaBeamTimer = 0;
    ps.plasmaBeamElapsed = 0;
    ps.plasmaLastSegSfx = 0;
    ps.chargeRatio = 0;
    if (wasFiring) {
      ps.plasmaPhase = 'COOLDOWN';
      ps.plasmaCooldownTimer = coolDur;
      ps.plasmaHeat = Math.max(ps.plasmaHeat || 0, 0.85);
    } else if (!alreadyCooling) {
      ps.plasmaPhase = 'IDLE';
      ps.plasmaCooldownTimer = 0;
      ps.plasmaHeat = 0;
    }
  }
  if (ctrl) {
    ctrl.railCharging = false;
    ctrl.railChargeTimer = 0;
    ctrl.plasmaFiring = false;
    ctrl.plasmaBeamTimer = 0;
  }
}

export function updateP03Beams(safeDt) {
  for (let i = 0; i < MAX_ORBITAL_BEAMS; i++) {
    const bm = orbitalBeams[i];
    if (!bm.active || bm.continuous) continue;
    bm.life -= safeDt;
    bm.elapsed += safeDt;
    if (bm.life <= 0) {
      bm.active = false;
      bm.boreActive = false;
    }
  }
}

export function tickP03Ambient(safeDt, ps, combatants = null, deps = null) {
  updatePlasmaFx(safeDt, safeDt * 60, planetoidStates);
  const igniteFn = (deps && typeof deps.igniteCombatant === 'function') ? deps.igniteCombatant : null;
  const isHostileFn = (deps && typeof deps.isHostile === 'function') ? deps.isHostile : null;
  updatePlasmaBoreFx(safeDt, planetoidStates, combatants, igniteFn, isHostileFn);
  if (!ps) return;
  if (ps.plasmaPhase === 'COOLDOWN') {
    const coolDur = (ps.def && ps.def.turret && ps.def.turret.cooldownDuration) || P03_COOLDOWN_DURATION;
    ps.plasmaCooldownTimer = Math.max(0, (ps.plasmaCooldownTimer || 0) - safeDt);
    ps.plasmaHeat = clamp(ps.plasmaCooldownTimer / Math.max(0.2, coolDur), 0, 1);
    if (ps.plasmaCooldownTimer <= 0) {
      ps.plasmaPhase = 'IDLE';
      ps.plasmaHeat = 0;
    }
  }
}

export function resetP03Turret(deps) {
  stopAllP03Loops(0);
  _lastHooks = null;
  _lastLocalOp = true;
  for (let i = 0; i < MAX_ORBITAL_BEAMS; i++) {
    orbitalBeams[i].active = false;
    orbitalBeams[i].continuous = false;
    orbitalBeams[i].hitPlanetoidId = null;
    orbitalBeams[i].boreActive = false;
    orbitalBeams[i].boreProgress = 0;
    orbitalBeams[i].boreDepth = 0;
    orbitalBeams[i].boreRockThickness = 0;
    orbitalBeams[i].borePlanetoidId = null;
    orbitalBeams[i].boreExitX = 0;
    orbitalBeams[i].boreExitY = 0;
    orbitalBeams[i].borePierced = false;
    orbitalBeams[i].borePiercedCount = 0;
  }
  _beamCursor = 0;
  _activeContinuousBeam = null;
  resetScorchTrackState();
  resetBoreState(false);
  resetPlasmaFx();
  resetPlasmaBoreFx();
  if (deps && deps.controlState) {
    deps.controlState.railCharging = false;
    deps.controlState.railChargeTimer = 0;
    deps.controlState.plasmaFiring = false;
    deps.controlState.plasmaBeamTimer = 0;
  }
}
