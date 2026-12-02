// =========================================================================
// WEAPONS/FLAMETHROWER.JS - MIOTACZ OGNIA (FASADA / KOORDYNATOR MODUŁU)
// Eksportuje pełne publiczne API z zachowaniem żywych referencji tablic stanu.
// =========================================================================

export {
  FLAME_SPRITESHEET_URL,
  FLAME_CELL_SIZE,
  FLAME_COLS,
  FLAME_ROW_STREAM,
  FLAME_ROW_SURFACE,
  FLAME_ROW_PILOT,
  initFlameSpritesheet,
  getFlameSpritesheet,
  activeFlameStreams,
  activeSurfaceFires,
  activeImpactSplashes,
  activeFuelGlobs,
  clearFlamethrowerState,
  hasFireHazardInBox
} from './flamethrower/state.js';

export {
  extinguishCombatant,
  igniteCombatant,
  handleZombieFireDeath
} from './flamethrower/burn.js';

export {
  BurningFuelGlob,
  spawnBurningFuelGlob,
  ImpactSplash,
  spawnImpactSplash,
  SurfaceFire,
  spawnSurfaceFire
} from './flamethrower/surfaceFire.js';

export {
  FlameParticle,
  spawnFlamethrowerStream,
  updateFlamethrower
} from './flamethrower/stream.js';

export {
  drawFuelGlobs,
  drawSurfaceFires
} from './flamethrower/surfaceRenderer.js';

export {
  drawFlamethrowerStreams,
  drawBurningEffects,
  drawPilotFlame
} from './flamethrower/renderer.js';
