// =========================================================================
// ARENAS/ARENA1/STATE.JS - STAN, RESET, HAZARD OTCHLANI I ZNISZCZENIA OSLON
// =========================================================================

import {
  ARENA_1_CONFIG,
  ARENA_1_COVERS
} from './layout.js';
import { triggerScreenShake } from '../../camera.js';
import { combatFeedState } from '../../ui/combatFeed.js';
import { spawnConcreteDebris } from '../../particles.js';

export * from './layout.js';

export const arena1State = {
  animTime: 0,
  windPhase: 0
};

function syncBrokenCoverToActivePlatforms(cov) {
  if (typeof window === 'undefined' || !Array.isArray(window.ARENA_PLATFORMS)) return;
  const act = window.ARENA_PLATFORMS.find(p => p && (p === cov || p.id === cov.id));
  if (!act) return;
  act.hp = cov.hp;
  act.intact = cov.intact;
  act.solid = cov.solid;
  act.isPlatform = cov.isPlatform;
  act.blocksBullets = cov.blocksBullets;
}

export function resetArena1() {
  arena1State.animTime = 0;
  arena1State.windPhase = 0;

  for (let i = 0; i < ARENA_1_COVERS.length; i++) {
    const cov = ARENA_1_COVERS[i];
    cov.hp = cov.maxHp;
    cov.intact = true;
    cov.solid = true;
    cov.isPlatform = true;
    cov.blocksBullets = true;
    syncBrokenCoverToActivePlatforms(cov);
  }
}

export function killByArena1Abyss(entity) {
  if (!entity || entity.isDead) return;

  entity.hp = 0;
  entity.isDead = true;
  entity.respawnTimer = 90;
  entity.killer = { name: 'OTCHLAN CHMUR // GORY ALLELUJA', isSelf: true, cause: 'FALL' };
  entity.onGround = false;
  entity.currentPlatform = null;
  entity.vx = (entity.vx || 0) * 0.4;
  entity.vy = Math.max(entity.vy || 0, 2.5);

  if (typeof entity.die === 'function') {
    entity.die();
  }
  if (typeof triggerScreenShake === 'function') {
    triggerScreenShake(7);
  }
  if (combatFeedState && typeof combatFeedState.addFeedMessage === 'function') {
    combatFeedState.addFeedMessage({
      type: 'HAZARD',
      victim: entity.name || (entity.isBot ? 'BOT' : 'OPERATOR'),
      killer: 'OTCHLAN CHMUR // GORY ALLELUJA',
      team: entity.team || 'ORANGE'
    });
  }

  if (typeof window !== 'undefined' && typeof window.sendKillBroadcast === 'function' &&
      typeof window.isMatchActive === 'function' && window.isMatchActive()) {
    window.sendKillBroadcast({
      killerId: 'HAZARD',
      killerName: 'OTCHLAN CHMUR // GORY ALLELUJA',
      killerTeam: null,
      victimId: entity.isRemote ? (entity.peerId || 'remotePlayer') : 'player',
      victimName: entity.name || 'OPERATOR',
      victimTeam: entity.team || null,
      victimType: entity.isBot ? 'BOT' : 'PLAYER'
    });
  }
}

export function updateArena1(dt, combatants) {
  const safeDt = Math.min(dt || (1 / 60), 0.05);
  arena1State.animTime += safeDt;
  arena1State.windPhase += safeDt * 1.4;

  if (!Array.isArray(combatants)) return;

  const deathY = ARENA_1_CONFIG.abyssDeathY;
  for (let i = 0; i < combatants.length; i++) {
    const p = combatants[i];
    if (!p || p.isDead || p.isRemote) continue;
    const feetY = (p.y || 0) + (p.h || 70);
    if (feetY >= deathY) {
      killByArena1Abyss(p);
    }
  }
}

function getActiveCoversList() {
  if (typeof window !== 'undefined' && Array.isArray(window.ARENA_PLATFORMS)) {
    const live = window.ARENA_PLATFORMS.filter(p => p && p.isCover && p.type === 'mossy_boulder');
    if (live.length > 0) return live;
  }
  return ARENA_1_COVERS;
}

export function handleArena1BulletHit(bullet) {
  if (!bullet) return false;
  if (bullet.y >= ARENA_1_CONFIG.abyssDeathY) {
    return true;
  }

  const covers = getActiveCoversList();
  for (let i = 0; i < covers.length; i++) {
    const cov = covers[i];
    if (!cov || cov.solid === false || cov.intact === false || cov.hp <= 0) continue;
    if (
      bullet.x >= cov.x &&
      bullet.x <= cov.x + cov.w &&
      bullet.y >= cov.y &&
      bullet.y <= cov.y + cov.h
    ) {
      const dmg = (typeof bullet.damage === 'number' && bullet.damage > 0) ? bullet.damage : 22;
      cov.hp = Math.max(0, cov.hp - dmg);
      spawnConcreteDebris(bullet.x, bullet.y, 4, (bullet.vx || 0) * -0.1, -1.5);
      if (cov.hp <= 0) {
        cov.intact = false;
        cov.solid = false;
        cov.isPlatform = false;
        cov.blocksBullets = false;
        spawnConcreteDebris(cov.x + cov.w * 0.5, cov.y + cov.h * 0.5, 14, 0, -2.5);
      }
      syncBrokenCoverToActivePlatforms(cov);
      return true;
    }
  }

  return false;
}

export function handleArena1Explosion(expX, expY, radius = 140) {
  const covers = getActiveCoversList();
  let damagedAny = false;
  for (let i = 0; i < covers.length; i++) {
    const cov = covers[i];
    if (!cov || cov.solid === false || cov.intact === false || cov.hp <= 0) continue;
    const cx = cov.x + cov.w * 0.5;
    const cy = cov.y + cov.h * 0.5;
    const dist = Math.hypot(expX - cx, expY - cy);
    if (dist <= radius + cov.w * 0.5) {
      const ratio = Math.max(0.25, 1 - dist / (radius + cov.w * 0.5));
      cov.hp = Math.max(0, cov.hp - Math.round(95 * ratio));
      damagedAny = true;
      if (cov.hp <= 0) {
        cov.intact = false;
        cov.solid = false;
        cov.isPlatform = false;
        cov.blocksBullets = false;
        spawnConcreteDebris(cx, cy, 16, 0, -3.2);
      }
      syncBrokenCoverToActivePlatforms(cov);
    }
  }
  return damagedAny;
}
