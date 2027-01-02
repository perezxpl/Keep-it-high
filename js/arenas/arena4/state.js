// =========================================================================
// ARENAS/ARENA4/STATE.JS - STAN ARENY 4 (PAS ORBITALNY) I STREFA PROZNI
// Koordynuje fizyke 3 obracajacych sie planetoid, killstreak orbitalny
// oraz smiertelna strefe prozni ponizej dolnej granicy areny.
// ZERO alokacji w petli update(). ZERO EMOJIS.
// =========================================================================

import {
  ARENA_4_CONFIG,
  ARENA_4_BARREL_SPAWNS,
  ARENA_4_WORLD_H,
  ARENA_4_ABYSS_DEATH_Y
} from './layout.js';
import {
  planetoidStates,
  resetAllPlanetoidPhysics,
  updateAllPlanetoidPhysics
} from './planetoidPhysics.js';
import {
  minorPlanetoidStates,
  resetMinorPlanetoids,
  updateMinorPlanetoids
} from './minorPlanetoids.js';
import {
  driftingAsteroids,
  driftingAsteroidStats,
  resetDriftingAsteroids,
  updateDriftingAsteroids
} from './driftingAsteroids.js';
import {
  orbitalControlState,
  resetOrbitalStrike,
  updateOrbitalStrike
} from './planetoidStrike.js';
import {
  turretCoreState,
  resetTurretCoreEvent,
  updateTurretCoreEvent
} from './turretCoreEvent.js';
import { resetBeltBackground, stepBeltBackground } from './beltBackground.js';
import { stepArena4MipmapBake } from './assets.js';
import { ARENA_BARREL_SPAWNS } from '../../hazards/state.js';

export function syncArena4BarrelSpawns() {
  if (!ARENA_BARREL_SPAWNS || !Array.isArray(ARENA_BARREL_SPAWNS['arena-4'])) return;
  const target = ARENA_BARREL_SPAWNS['arena-4'];
  target.length = 0;
  for (let i = 0; i < ARENA_4_BARREL_SPAWNS.length; i++) {
    const src = ARENA_4_BARREL_SPAWNS[i];
    target.push({
      id: src.id,
      type: src.type,
      x: src.x,
      y: src.y,
      angle: src.angle
    });
  }
}

syncArena4BarrelSpawns();

export const arena4State = {
  animTime: 0,
  lastDt: 1 / 60,
  abyssDeathY: ARENA_4_ABYSS_DEATH_Y,
  planetoids: planetoidStates,
  minorPlanetoids: minorPlanetoidStates,
  driftingAsteroids,
  driftingAsteroidStats,
  orbitalControl: orbitalControlState,
  turretCore: turretCoreState
};

export function resetArena4(seed = undefined) {
  arena4State.animTime = 0;
  arena4State.lastDt = 1 / 60;
  arena4State.abyssDeathY = ARENA_4_ABYSS_DEATH_Y;
  resetOrbitalStrike();
  resetTurretCoreEvent(seed);
  resetAllPlanetoidPhysics();
  resetMinorPlanetoids();
  resetDriftingAsteroids(seed);
  resetBeltBackground();
  syncArena4BarrelSpawns();
}

function killByArena4Void(entity) {
  if (!entity || entity.isDead) return;
  entity.hp = 0;
  entity.isDead = true;
  entity.respawnTimer = entity.isBot ? 180 : 150;
  entity.killer = { name: 'PROZNIA ORBITALNA', isHazard: true, cause: 'PROZNIA ORBITALNA' };
  entity.vx = 0;
  entity.vy = 0;
  entity.airVx = 0;
  entity.isJetpacking = false;
  entity.onGround = false;
}

export function updateArena4(dt, combatants) {
  const safeDt = Math.min(0.05, Math.max(0.001, dt || (1 / 60)));
  arena4State.animTime += safeDt;
  arena4State.lastDt = safeDt;

  const pinnedOperator = orbitalControlState.active ? orbitalControlState.owner : null;

  // 1. Aktualizacja obrotu 3 planetoid (z bezwladnoscia) + 4 planetoid przesiadkowych M-01..M-04
  updateAllPlanetoidPhysics(safeDt, combatants, pinnedOperator);
  updateMinorPlanetoids(safeDt, combatants, pinnedOperator);

  // 2. Aktualizacja wyprzedzanych pelnych brylowych odlamkow (pula max 6, odbicia, TTL)
  updateDriftingAsteroids(safeDt, combatants, pinnedOperator);

  // 3. Aktualizacja dryfujacej skaly z Modulem Dzial + killstreaka orbitalnego
  updateTurretCoreEvent(safeDt, combatants, orbitalControlState.active, pinnedOperator);
  updateOrbitalStrike(safeDt, combatants);

  // 4. Synchronizacja kroku tla 2.5D + stopniowy wypiek mipmap planetoid (max 1/klatke, poza draw())
  stepArena4MipmapBake();
  stepBeltBackground(arena4State.animTime);

  // 3. Strefa smierci w prozni ponizej dolnej granicy areny
  if (!Array.isArray(combatants)) return;
  const deathY = ARENA_4_CONFIG.abyssDeathY;
  for (let i = 0; i < combatants.length; i++) {
    const c = combatants[i];
    if (!c || c.isDead || c.isRemote) continue;
    if (c === pinnedOperator) continue;
    const feetY = (c.y || 0) + (c.h || 70);
    if (feetY >= deathY || (c.y || 0) >= ARENA_4_WORLD_H + 80) {
      killByArena4Void(c);
    }
  }
}
