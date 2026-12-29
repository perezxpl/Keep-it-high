// =========================================================================
// ARENAS/ARENA4/STATE.JS - STAN ARENY 4 (PRZECHYLONY WRAK) I STREFA RAFY
// Synchronizacja beczek bez dotykania chronionego js/hazards/*.
// ZERO alokacji w petli update(). ZERO EMOJIS.
// =========================================================================

import {
  ARENA_4_CONFIG,
  ARENA_4_BARREL_SPAWNS,
  ARENA_4_WORLD_H,
  WRECK_WATER_LINE_Y
} from './layout.js';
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
  waterLineY: WRECK_WATER_LINE_Y
};

export function resetArena4() {
  arena4State.animTime = 0;
  arena4State.waterLineY = WRECK_WATER_LINE_Y;
  syncArena4BarrelSpawns();
}

function killByArena4ReefWater(entity) {
  if (!entity || entity.isDead) return;
  entity.hp = 0;
  entity.isDead = true;
  entity.respawnTimer = entity.isBot ? 180 : 150;
  entity.killer = { name: 'SZTORMOWA RAFA', isHazard: true, cause: 'SZTORMOWA RAFA' };
  entity.vx = 0;
  entity.vy = 0;
  entity.airVx = 0;
  entity.isJetpacking = false;
  entity.onGround = false;
}

export function updateArena4(dt, combatants) {
  const safeDt = Math.min(0.05, Math.max(0.001, dt || (1 / 60)));
  arena4State.animTime += safeDt;

  // Strefa smierci w wzburzonej wodzie i na skalach rafy ponizej dolnego korytarza
  if (!Array.isArray(combatants)) return;
  const deathY = ARENA_4_CONFIG.abyssDeathY;
  for (let i = 0; i < combatants.length; i++) {
    const c = combatants[i];
    if (!c || c.isDead || c.isRemote) continue;
    const feetY = (c.y || 0) + (c.h || 70);
    if (feetY >= deathY || (c.y || 0) >= ARENA_4_WORLD_H + 80) {
      killByArena4ReefWater(c);
    }
  }
}
