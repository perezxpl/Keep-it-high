// =========================================================================
// ARENAS/ARENA4/TURRETP03PLASMA.JS - DZIALO P-03 BASTION (PLAZMOWY PROMIEN GODZILLI)
// Logika bojowa najpotezniejszego dziala areny:
// - 5.0 s ladowanie dwuetapowe:
//     Etap A (0..4.0 s): obie pionowe cewki reaktora od dolu do gory w 4 segmentach po 1 s,
//     Etap B (4.0..5.0 s): fala energii przez poziomy pasek obudowy (4.00..4.45 s),
//            szyny lufy (4.45..4.85 s) i glowice wylotowa (4.85..5.00 s),
// - 30.0 s ciagly promien soniczno-plazmowy ("promien Godzilli") z multi-pierce (~320 DPS,
//   polszerokosc 50 px), ciaglym odrzutem sonicznym, wrzaca erupcja w punkcie trafienia
//   w skale (145 px, ~130 DPS), natychmiastowa detonacja beczek i 3.0 s cooldownem.
// Importuje WYLACZNIE ./plasmaFx.js (0 cykli DAG). ZERO alokacji w petli. ZERO EMOJIS.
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
  BORE_HOTSPOT_START,
  computeLocalRockExitDistance,
  spawnCoolingBoreScar,
  triggerPlasmaBoreBreakthrough,
  spawnPlasmaBoreHotspotFx,
  spawnPlasmaBoreSparks,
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

export const P03_BORE_DURATION = 5.0;
export const P03_BORE_MAX_DEPTH = 420;
export const P03_BORE_HALF_ANGLE = 38 * Math.PI / 180;
export const P03_BORE_ENTRY_HALF_W = 45;
export const P03_BORE_TOLERANCE = 95;
export const P03_BORE_ACTIVE_THRESHOLD = 0.08;
export const P03_BORE_DPS_MAX = 60;
export const P03_BORE_DPS_MIN = 24;
const P03_BORE_TAN_HALF_ANGLE = Math.tan(P03_BORE_HALF_ANGLE);

export const p03BoreState = {
  active: false,
  damageActive: false,
  planetoidId: null,
  anchorLocalX: 0,
  anchorLocalY: 0,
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
  rockThickness: P03_BORE_MAX_DEPTH,
  dirWorldX: -1,
  dirWorldY: 0,
  timer: 0,
  progress: 0,
  depth: 0,
  halfAngle: P03_BORE_HALF_ANGLE,
  breakthroughTriggered: false
};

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
    boreRockThickness: P03_BORE_MAX_DEPTH,
    boreHalfAngle: P03_BORE_HALF_ANGLE,
    borePlanetoidId: null,
    boreHitX: 0,
    boreHitY: 0,
    boreExitX: 0,
    boreExitY: 0,
    boreDirX: -1,
    boreDirY: 0,
    borePierced: false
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

function syncP03BoreLoop(hitRock, fx2, fy2, boreProgress, localOp, safeDt, hooks) {
  if (_boreLoopHandle && _boreLoopHandle.stopped) {
    _boreLoopHandle = null;
    _boreLoopUpdateFn = null;
    _boreLoopStopFn = null;
  }
  if (!hitRock) {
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
  if (!p03BoreState.active || !p03BoreState.planetoidId) return;
  if (p03BoreState.progress <= 0.04 || p03BoreState.depth <= 8) return;
  const thick = (Number.isFinite(p03BoreState.rockThickness) && p03BoreState.rockThickness > 24)
    ? p03BoreState.rockThickness
    : P03_BORE_MAX_DEPTH;
  spawnCoolingBoreScar(
    p03BoreState.planetoidId,
    p03BoreState.entryLocalX,
    p03BoreState.entryLocalY,
    p03BoreState.dirLocalX,
    p03BoreState.dirLocalY,
    thick,
    thick * p03BoreState.progress,
    p03BoreState.progress,
    p03BoreState.breakthroughTriggered
  );
}

function resetBoreState() {
  p03BoreState.active = false;
  p03BoreState.damageActive = false;
  p03BoreState.planetoidId = null;
  p03BoreState.anchorLocalX = 0;
  p03BoreState.anchorLocalY = 0;
  p03BoreState.entryLocalX = 0;
  p03BoreState.entryLocalY = 0;
  p03BoreState.dirLocalX = -1;
  p03BoreState.dirLocalY = 0;
  p03BoreState.hitWorldX = 0;
  p03BoreState.hitWorldY = 0;
  p03BoreState.exitLocalX = 0;
  p03BoreState.exitLocalY = 0;
  p03BoreState.exitWorldX = 0;
  p03BoreState.exitWorldY = 0;
  p03BoreState.rockThickness = P03_BORE_MAX_DEPTH;
  p03BoreState.dirWorldX = -1;
  p03BoreState.dirWorldY = 0;
  p03BoreState.timer = 0;
  p03BoreState.progress = 0;
  p03BoreState.depth = 0;
  p03BoreState.halfAngle = P03_BORE_HALF_ANGLE;
  p03BoreState.breakthroughTriggered = false;
}

function syncBoreToBeam(bm) {
  if (!bm) return;
  bm.boreActive = p03BoreState.active;
  bm.boreProgress = p03BoreState.progress;
  bm.boreDepth = p03BoreState.depth;
  bm.boreRockThickness = p03BoreState.rockThickness;
  bm.boreHalfAngle = p03BoreState.halfAngle;
  bm.borePlanetoidId = p03BoreState.planetoidId;
  bm.boreHitX = p03BoreState.hitWorldX;
  bm.boreHitY = p03BoreState.hitWorldY;
  bm.boreExitX = p03BoreState.exitWorldX;
  bm.boreExitY = p03BoreState.exitWorldY;
  bm.boreDirX = p03BoreState.dirWorldX;
  bm.boreDirY = p03BoreState.dirWorldY;
  bm.borePierced = p03BoreState.breakthroughTriggered;
}

function updateP03BoreState(wallHit, hitPlanetoidId, fx2, fy2, dirX, dirY, safeDt) {
  const hitPs = (wallHit && hitPlanetoidId) ? getPlanetoidStateById(hitPlanetoidId) : null;
  if (!hitPs) {
    if (p03BoreState.active || p03BoreState.timer > 0 || p03BoreState.planetoidId !== null) {
      commitActiveBoreToCoolingScar();
      resetBoreState();
    }
    return;
  }

  const cosP = Number.isFinite(hitPs.cos) ? hitPs.cos : Math.cos(hitPs.angle || 0);
  const sinP = Number.isFinite(hitPs.sin) ? hitPs.sin : Math.sin(hitPs.angle || 0);
  const relX = fx2 - hitPs.cx;
  const relY = fy2 - hitPs.cy;
  const localX = relX * cosP + relY * sinP;
  const localY = -relX * sinP + relY * cosP;
  const localDirX = dirX * cosP + dirY * sinP;
  const localDirY = -dirX * sinP + dirY * cosP;

  let inTolerance = false;

  if (p03BoreState.planetoidId !== hitPlanetoidId) {
    // Trafienie w nowa lub inna planetoide: odkladamy stygnaca blizne, reset do 0 i zakotwiczenie
    commitActiveBoreToCoolingScar();
    p03BoreState.planetoidId = hitPlanetoidId;
    p03BoreState.anchorLocalX = localX;
    p03BoreState.anchorLocalY = localY;
    p03BoreState.timer = 0;
    p03BoreState.breakthroughTriggered = false;
  } else {
    const dlx = localX - p03BoreState.anchorLocalX;
    const dly = localY - p03BoreState.anchorLocalY;
    const distSq = dlx * dlx + dly * dly;
    if (distSq <= P03_BORE_TOLERANCE * P03_BORE_TOLERANCE) {
      p03BoreState.timer = Math.min(P03_BORE_DURATION, p03BoreState.timer + safeDt);
      inTolerance = safeDt > 0 || p03BoreState.timer > 0;
    } else {
      // Przesuniecie wiazki > 95 px od kotwicy: odkladamy stygnaca blizne i natychmiastowy reset do 0
      commitActiveBoreToCoolingScar();
      p03BoreState.anchorLocalX = localX;
      p03BoreState.anchorLocalY = localY;
      p03BoreState.timer = 0;
      p03BoreState.breakthroughTriggered = false;
    }
  }

  const rockThickness = computeLocalRockExitDistance(
    hitPs,
    localX,
    localY,
    localDirX,
    localDirY,
    P03_BORE_MAX_DEPTH
  );

  // Punkt przewiertu jest ZAWSZE scisle przypiety do biezacego uderzenia wiazki (beam.x2, beam.y2)
  p03BoreState.entryLocalX = localX;
  p03BoreState.entryLocalY = localY;
  p03BoreState.dirLocalX = localDirX;
  p03BoreState.dirLocalY = localDirY;
  p03BoreState.hitWorldX = fx2;
  p03BoreState.hitWorldY = fy2;
  p03BoreState.rockThickness = rockThickness;
  p03BoreState.exitLocalX = localX + localDirX * rockThickness;
  p03BoreState.exitLocalY = localY + localDirY * rockThickness;
  p03BoreState.exitWorldX = fx2 + dirX * rockThickness;
  p03BoreState.exitWorldY = fy2 + dirY * rockThickness;
  p03BoreState.dirWorldX = dirX;
  p03BoreState.dirWorldY = dirY;

  p03BoreState.progress = clamp(p03BoreState.timer / P03_BORE_DURATION, 0, 1);
  p03BoreState.depth = P03_BORE_MAX_DEPTH * p03BoreState.progress;
  p03BoreState.active = p03BoreState.progress > 0.001 && p03BoreState.planetoidId !== null;
  p03BoreState.damageActive = inTolerance && p03BoreState.progress > P03_BORE_ACTIVE_THRESHOLD;

  if (inTolerance && p03BoreState.progress >= 0.999 && !p03BoreState.breakthroughTriggered) {
    p03BoreState.breakthroughTriggered = true;
    triggerPlasmaBoreBreakthrough(
      p03BoreState.exitWorldX,
      p03BoreState.exitWorldY,
      p03BoreState.dirWorldX,
      p03BoreState.dirWorldY
    );
  }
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
  slot.boreRockThickness = P03_BORE_MAX_DEPTH;
  slot.boreHalfAngle = P03_BORE_HALF_ANGLE;
  slot.borePlanetoidId = null;
  slot.boreHitX = 0;
  slot.boreHitY = 0;
  slot.boreExitX = 0;
  slot.boreExitY = 0;
  slot.boreDirX = -1;
  slot.boreDirY = 0;
  slot.borePierced = false;
  return slot;
}

function isPointInBoreCone(px, py) {
  if (!p03BoreState.damageActive || p03BoreState.depth <= 1) return false;
  const bdx = px - p03BoreState.hitWorldX;
  const bdy = py - p03BoreState.hitWorldY;
  const along = bdx * p03BoreState.dirWorldX + bdy * p03BoreState.dirWorldY;
  if (along < 0) return false;
  const distSq = bdx * bdx + bdy * bdy;
  if (distSq > p03BoreState.depth * p03BoreState.depth) return false;
  const perp = Math.abs(-bdx * p03BoreState.dirWorldY + bdy * p03BoreState.dirWorldX);
  const coneHalfW = Math.max(P03_BORE_ENTRY_HALF_W, along * P03_BORE_TAN_HALF_ANGLE);
  return perp <= coneHalfW;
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
    const inBore = isPointInBoreCone(bx, by);

    if (dBeamSq <= halfWSq || dImpSq <= impactRSq || inBore) {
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

function applyPlasmaBeamDamageTick(ps, mx, my, fx2, fy2, cosA, sinA, hitRock, beamDmg, impactBaseDmg, pushScale, safeDt, combatants, deps) {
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
  const boreDamageActive = p03BoreState.damageActive && safeDt > 0;
  const boreDepthSq = p03BoreState.depth * p03BoreState.depth;
  const boreHitX = p03BoreState.hitWorldX;
  const boreHitY = p03BoreState.hitWorldY;
  const boreDirX = p03BoreState.dirWorldX;
  const boreDirY = p03BoreState.dirWorldY;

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
      continue;
    }

    // Porownujemy wrzaca strefe erupcji (145 px) oraz przewiert termiczny (<= 420 px) - bez dublowania obrazen
    let bestDmg = 0;
    let bestPushX = 0;
    let bestPushY = 0;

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
          bestDmg = impactBaseDmg * falloff;
          bestPushX = outX * pushScale * 0.72 * falloff;
          bestPushY = outY * pushScale * 0.55 * falloff - pushScale * 0.14 * falloff;
        }
      }
    }

    if (boreDamageActive) {
      const bdx = cx - boreHitX;
      const bdy = cy - boreHitY;
      const along = bdx * boreDirX + bdy * boreDirY;
      if (along >= 0) {
        const bDistSq = bdx * bdx + bdy * bdy;
        if (bDistSq <= boreDepthSq) {
          const perp = Math.abs(-bdx * boreDirY + bdy * boreDirX);
          const coneHalfW = Math.max(P03_BORE_ENTRY_HALF_W, along * P03_BORE_TAN_HALF_ANGLE);
          if (perp <= coneHalfW) {
            const bDist = Math.sqrt(bDistSq);
            const depthFactor = clamp(1 - bDist / P03_BORE_MAX_DEPTH, 0, 1);
            const lateralFactor = clamp(1 - perp / Math.max(1, coneHalfW), 0, 1);
            const falloff = clamp(depthFactor * lateralFactor, 0, 1);
            const boreDps = P03_BORE_DPS_MIN + (P03_BORE_DPS_MAX - P03_BORE_DPS_MIN) * falloff;
            const boreDmg = boreDps * safeDt;
            if (boreDmg > bestDmg) {
              const borePush = 3.2 * safeDt * (0.40 + 0.60 * falloff);
              bestDmg = boreDmg;
              bestPushX = boreDirX * borePush;
              bestPushY = boreDirY * borePush - borePush * 0.15;
            }
          }
        }
      }
    }

    if (bestDmg > 0) {
      deps.applyDamage(
        tgt,
        bestDmg,
        cx,
        cy,
        bestPushX,
        bestPushY,
        ctrl.owner,
        ctrl.ownerName,
        'ORBITAL_RAILGUN'
      );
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
  resetBoreState();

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
  const endX = mx + cosA * range;
  const endY = my + sinA * range;
  const wallHit = deps.raycastPolygons(mx, my, endX, endY, ps.id);
  const fx2 = wallHit ? wallHit.x : endX;
  const fy2 = wallHit ? wallHit.y : endY;
  const hitInfo = resolveHitNormalAndPlanetoid(wallHit, cosA, sinA);
  const nx = hitInfo.nx;
  const ny = hitInfo.ny;
  const hitPlanetoidId = hitInfo.hitPlanetoidId;

  if (wallHit && wallHit.plat) {
    deps.applyBulletImpulseToAsteroid(wallHit.plat, fx2, fy2, cosA, sinA, 'ORBITAL_RAILGUN', tDef.damage || 65);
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
    !!wallHit,
    nx,
    ny,
    ps.id,
    hitPlanetoidId
  );
  updateP03BoreState(!!wallHit, hitPlanetoidId, fx2, fy2, cosA, sinA, 0);
  syncBoreToBeam(_activeContinuousBeam);

  // Silny impuls startowy w momencie odpalenia (t = 5.00 s)
  const initDmg = tDef.damage || 65;
  const initImpDmg = Math.round((tDef.impactDps || P03_IMPACT_DPS) * 0.28);
  applyPlasmaBeamDamageTick(ps, mx, my, fx2, fy2, cosA, sinA, !!wallHit, initDmg, initImpDmg, 11.5, 0, combatants, deps);

  spawnPlasmaIgnitionBurst(mx, my, cosA, sinA, fx2, fy2, !!wallHit, nx, ny);
  if (wallHit && hitPlanetoidId) {
    recordBeamSurfaceScorch(hitPlanetoidId, fx2, fy2, nx, ny, true);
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
      if (wallHit) {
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
  const endX = tip.mx + tip.cosA * range;
  const endY = tip.my + tip.sinA * range;
  const wallHit = deps.raycastPolygons(tip.mx, tip.my, endX, endY, ps.id);
  const fx2 = wallHit ? wallHit.x : endX;
  const fy2 = wallHit ? wallHit.y : endY;
  const hitInfo = resolveHitNormalAndPlanetoid(wallHit, tip.cosA, tip.sinA);
  const nx = hitInfo.nx;
  const ny = hitInfo.ny;
  const hitPlanetoidId = hitInfo.hitPlanetoidId;

  if (!_activeContinuousBeam || !_activeContinuousBeam.active) {
    _activeContinuousBeam = allocOrbitalBeam(
      tip.mx, tip.my, fx2, fy2, '#38bdf8', beamDur, true, !!wallHit, nx, ny, ps.id, hitPlanetoidId
    );
  }
  _activeContinuousBeam.x1 = tip.mx;
  _activeContinuousBeam.y1 = tip.my;
  _activeContinuousBeam.x2 = fx2;
  _activeContinuousBeam.y2 = fy2;
  _activeContinuousBeam.hitRock = !!wallHit;
  _activeContinuousBeam.nx = nx;
  _activeContinuousBeam.ny = ny;
  _activeContinuousBeam.hitNx = nx;
  _activeContinuousBeam.hitNy = ny;
  _activeContinuousBeam.hitPlanetoidId = hitPlanetoidId;
  _activeContinuousBeam.life = Math.max(0.01, ps.plasmaBeamTimer);
  _activeContinuousBeam.maxLife = beamDur;
  _activeContinuousBeam.elapsed = ps.plasmaBeamElapsed;

  // 5-sekundowy progresywny przewiert termiczny w lokalnych wspolrzednych trafionej planetoidy
  updateP03BoreState(!!wallHit, hitPlanetoidId, fx2, fy2, tip.cosA, tip.sinA, safeDt);
  syncBoreToBeam(_activeContinuousBeam);

  if (wallHit && wallHit.plat) {
    deps.applyBulletImpulseToAsteroid(wallHit.plat, fx2, fy2, tip.cosA, tip.sinA, 'ORBITAL_RAILGUN', (tDef.beamDps || P03_BEAM_DPS) * safeDt);
  }

  const beamDmg = (tDef.beamDps || P03_BEAM_DPS) * safeDt;
  const impDmg = (tDef.impactDps || P03_IMPACT_DPS) * safeDt;
  const pushStep = 28 * safeDt;
  applyPlasmaBeamDamageTick(ps, tip.mx, tip.my, fx2, fy2, tip.cosA, tip.sinA, !!wallHit, beamDmg, impDmg, pushStep, safeDt, combatants, deps);

  // Odkladanie wypalonych, stygnacych szram w lokalnych wspolrzednych trafionej planetoidy
  if (wallHit && hitPlanetoidId) {
    recordBeamSurfaceScorch(hitPlanetoidId, fx2, fy2, nx, ny, false);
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
    if (wallHit) {
      spawnPlasmaImpactParticles(fx2, fy2, nx, ny, 3);
      if ((_beamFxStepCount & 1) === 0) {
        spawnPlasmaRockDebris(fx2, fy2, nx, ny, 1);
        spawnPlasmaDustPlume(fx2, fy2, nx, ny, 1, 1.0);
      }
    }
    if (p03BoreState.active && p03BoreState.progress > 0.04 && p03BoreState.depth > 14) {
      const blowbackCount = p03BoreState.progress > 0.65 ? 3 : (p03BoreState.progress > 0.30 ? 2 : 1);
      spawnPlasmaBoreSparks(
        p03BoreState.hitWorldX,
        p03BoreState.hitWorldY,
        p03BoreState.dirWorldX,
        p03BoreState.dirWorldY,
        p03BoreState.depth,
        P03_BORE_HALF_ANGLE,
        p03BoreState.progress,
        blowbackCount
      );
      if (p03BoreState.progress >= BORE_HOTSPOT_START && !p03BoreState.breakthroughTriggered) {
        const hotspotT = (p03BoreState.progress - BORE_HOTSPOT_START) / (1 - BORE_HOTSPOT_START);
        spawnPlasmaBoreHotspotFx(
          p03BoreState.exitWorldX,
          p03BoreState.exitWorldY,
          p03BoreState.dirWorldX,
          p03BoreState.dirWorldY,
          hotspotT
        );
      }
    }
  }

  // Cykliczne pierscienie nadcisnienia u wylotu i splaszczone fale uderzeniowe wzdloz normalnej skaly (co ~0.24 s)
  const prevRingTick = Math.floor((ps.plasmaBeamElapsed - safeDt) / 0.24);
  const currRingTick = Math.floor(ps.plasmaBeamElapsed / 0.24);
  if (currRingTick > prevRingTick) {
    const ang = ps.turretWorldAngle;
    spawnPlasmaRing(1, tip.mx, tip.my, ang, 14, 96, 0.30, '#bae6fd');
    if (wallHit) {
      spawnPlasmaRing(0, fx2, fy2, Math.atan2(ny, nx), 20, tDef.impactRadius || P03_IMPACT_RADIUS, 0.38, '#38bdf8');
    }
  }

  // Ciagla petla promienia (modulacja pitch ~0.98..1.02, opada do 0.92 w ostatnich 3 s) + dynamiczna petla przewiertu skaly
  const localOp = isLocalP03Operator(ctrl.owner);
  _lastHooks = hooks;
  _lastLocalOp = localOp;
  syncP03BeamLoop(tip.mx, tip.my, ps.plasmaBeamElapsed, ps.plasmaBeamTimer, localOp, safeDt, hooks);
  syncP03BoreLoop(!!wallHit, fx2, fy2, p03BoreState.progress, localOp, safeDt, hooks);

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
    resetBoreState();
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
    // Puszczenie przycisku ognia przerywa ladowanie i czysto rozladowuje reaktor do czerwonego standby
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

    // Gwarantuj zapas czasu sesji na dokonczenie ladowania + 30 s promienia
    const needed = (cTime - ctrl.railChargeTimer) + beamDur + 0.5;
    if (ctrl.timer < needed) {
      ctrl.timer = needed;
      if (ctrl.duration < ctrl.timer) ctrl.duration = ctrl.timer;
    }

    // Wyznacz biezacy pod-etap (1..4 = segmenty cewek, 5 = pasek obudowy, 6 = szyny lufy, 7 = glowica)
    const ct = ctrl.railChargeTimer;
    let stage = 1;
    if (ct >= 4.85) stage = 7;
    else if (ct >= 4.45) stage = 6;
    else if (ct >= 4.00) stage = 5;
    else if (ct >= 3.00) stage = 4;
    else if (ct >= 2.00) stage = 3;
    else if (ct >= 1.00) stage = 2;
    ps.plasmaChargeStage = stage;

    // Etap A: 4 narastajace segmenty cewek (0s, 1s, 2s, 3s) + Etap B: 1s zryw energii w t=4.00s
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
  resetBoreState();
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

export function tickP03Ambient(safeDt, ps) {
  updatePlasmaFx(safeDt, safeDt * 60, planetoidStates);
  updatePlasmaBoreFx(safeDt);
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
    orbitalBeams[i].boreRockThickness = P03_BORE_MAX_DEPTH;
    orbitalBeams[i].borePlanetoidId = null;
    orbitalBeams[i].boreExitX = 0;
    orbitalBeams[i].boreExitY = 0;
    orbitalBeams[i].borePierced = false;
  }
  _beamCursor = 0;
  _activeContinuousBeam = null;
  resetScorchTrackState();
  resetBoreState();
  resetPlasmaFx();
  resetPlasmaBoreFx();
  if (deps && deps.controlState) {
    deps.controlState.railCharging = false;
    deps.controlState.railChargeTimer = 0;
    deps.controlState.plasmaFiring = false;
    deps.controlState.plasmaBeamTimer = 0;
  }
}
