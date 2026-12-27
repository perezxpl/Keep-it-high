// =========================================================================
// ARENAS/ARENA6/STATE.JS - STAN, PULA MGIELEK WODOSPADU I STREFA PRZEPASCI
// ZERO alokacji w petli update(). ZERO EMOJIS.
// =========================================================================

import { ARENA_6_CONFIG, ARENA_6_WORLD_W, ARENA_6_WORLD_H } from './layout.js';

const MIST_POOL_SIZE = 36;

function createMistParticle(idx) {
  const isWaterfallSpray = idx < 22;
  const seed = (idx * 73 + 19) % 100;
  return {
    kind: isWaterfallSpray ? 0 : 1, // 0 = mgielka z wodospadu w centrum, 1 = dryfujaca mgla kanionu
    x: isWaterfallSpray
      ? (1740 + (seed / 100) * 520)
      : (400 + (seed / 100) * (ARENA_6_WORLD_W - 800)),
    y: isWaterfallSpray
      ? (1280 + ((idx * 37) % 380))
      : (1160 + ((idx * 29) % 340)),
    vx: isWaterfallSpray ? ((idx % 2 === 0 ? 1 : -1) * (8 + (idx % 5) * 4)) : (10 + (idx % 4) * 5),
    vy: isWaterfallSpray ? -(16 + (idx % 5) * 7) : -(2 + (idx % 3) * 1.5),
    radius: isWaterfallSpray ? (24 + (idx % 5) * 10) : (48 + (idx % 4) * 16),
    alpha: isWaterfallSpray ? (0.07 + (idx % 4) * 0.02) : (0.045 + (idx % 3) * 0.015),
    phase: idx * 0.71
  };
}

export const arena6State = {
  animTime: 0,
  mistPool: Array.from({ length: MIST_POOL_SIZE }, (_, i) => createMistParticle(i))
};

export function resetArena6() {
  arena6State.animTime = 0;
  const pool = arena6State.mistPool;
  for (let i = 0; i < pool.length; i++) {
    const fresh = createMistParticle(i);
    const p = pool[i];
    p.kind = fresh.kind;
    p.x = fresh.x;
    p.y = fresh.y;
    p.vx = fresh.vx;
    p.vy = fresh.vy;
    p.radius = fresh.radius;
    p.alpha = fresh.alpha;
    p.phase = fresh.phase;
  }
}

function killByArena6Abyss(entity) {
  if (!entity || entity.isDead) return;
  entity.hp = 0;
  entity.isDead = true;
  entity.respawnTimer = entity.isBot ? 180 : 150;
  entity.killer = { name: 'PRZEPASC KANIONU', isHazard: true, cause: 'PRZEPASC KANIONU' };
  entity.vx = 0;
  entity.vy = 0;
  entity.airVx = 0;
  entity.isJetpacking = false;
  entity.onGround = false;
}

export function updateArena6(dt, combatants) {
  const safeDt = Math.min(0.05, Math.max(0.001, dt || (1 / 60)));
  arena6State.animTime += safeDt;

  // 1. Aktualizacja pre-alokowanej puli mgielki wodospadu i mgly w kanionie
  const pool = arena6State.mistPool;
  for (let i = 0; i < pool.length; i++) {
    const p = pool[i];
    p.x += p.vx * safeDt;
    p.y += p.vy * safeDt;
    if (p.kind === 0) {
      if (p.y < 1040 || p.x < 1640 || p.x > 2360) {
        p.x = 1780 + ((i * 53 + Math.floor(arena6State.animTime * 27)) % 440);
        p.y = 1650 + (i % 5) * 14;
      }
    } else {
      if (p.x > ARENA_6_WORLD_W - 220) {
        p.x = 220;
      }
      if (p.y < 1060) {
        p.y = 1480;
      }
    }
  }

  // 2. Strefa smierci w glebokiej przepasci ponizej najnizszego mostka
  if (!Array.isArray(combatants)) return;
  const deathY = ARENA_6_CONFIG.abyssDeathY;
  for (let i = 0; i < combatants.length; i++) {
    const c = combatants[i];
    if (!c || c.isDead || c.isRemote) continue;
    const feetY = (c.y || 0) + (c.h || 70);
    if (feetY >= deathY || (c.y || 0) >= ARENA_6_WORLD_H + 80) {
      killByArena6Abyss(c);
    }
  }
}
