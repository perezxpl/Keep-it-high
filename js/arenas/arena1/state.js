// =========================================================================
// ARENAS/ARENA1/STATE.JS - STAN, RESET, HAZARD CHMUR, KURTYNA LIAN I OSLONY
// =========================================================================

import {
  ARENA_1_CONFIG,
  ARENA_1_COVERS,
  ARENA_1_GAP_VINES
} from './layout.js';
import {
  resetArena1Airship,
  updateArena1Airship
} from './airship.js';
import {
  arena1AirshipCombatState,
  resetArena1AirshipCombat,
  updateArena1AirshipCombat
} from './airshipCombat.js';
import {
  resetVtolDeliveryState,
  updateVtolDelivery
} from './vtolDelivery.js';
import { triggerScreenShake } from '../../camera.js';
import { combatFeedState } from '../../ui/combatFeed.js';
import { spawnConcreteDebris } from '../../particles.js';

export * from './layout.js';

function createGapVineStateList(strands) {
  if (!Array.isArray(strands)) return [];
  return strands.map(() => ({ offsetX: 0, velX: 0 }));
}

export const arena1State = {
  animTime: 0,
  windPhase: 0,
  debugCollisions: false,
  gapVineStates: {
    front: createGapVineStateList(ARENA_1_GAP_VINES.front),
    rear: createGapVineStateList(ARENA_1_GAP_VINES.rear)
  },
  cloudPlunges: []
};

export function isArena1DebugCollisionsEnabled() {
  return !!(arena1State.debugCollisions || (typeof window !== 'undefined' && window.DEBUG_ARENA1_COLLISIONS));
}

export function setArena1DebugCollisions(enabled) {
  const val = !!enabled;
  arena1State.debugCollisions = val;
  if (typeof window !== 'undefined') {
    window.DEBUG_ARENA1_COLLISIONS = val;
    if (typeof window.syncDevArena1CollisionButtonUI === 'function') {
      window.syncDevArena1CollisionButtonUI();
    }
  }
  return val;
}

export function toggleArena1DebugCollisions() {
  return setArena1DebugCollisions(!isArena1DebugCollisionsEnabled());
}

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
  arena1State.cloudPlunges.length = 0;

  for (const layerKey of ['front', 'rear']) {
    const list = arena1State.gapVineStates[layerKey];
    if (!Array.isArray(list)) continue;
    for (let i = 0; i < list.length; i++) {
      list[i].offsetX = 0;
      list[i].velX = 0;
    }
  }

  for (let i = 0; i < ARENA_1_COVERS.length; i++) {
    const cov = ARENA_1_COVERS[i];
    cov.hp = cov.maxHp;
    cov.intact = true;
    cov.solid = true;
    cov.isPlatform = true;
    cov.blocksBullets = true;
    syncBrokenCoverToActivePlatforms(cov);
  }
  resetArena1Airship();
  resetArena1AirshipCombat();
  resetVtolDeliveryState();
}

export function spawnArena1CloudPlunge(x, y, impactVy = 6) {
  const speedScale = Math.max(0.7, Math.min(1.8, Math.abs(impactVy) / 7));
  for (let i = 0; i < 6; i++) {
    const spreadAngle = -Math.PI * (0.18 + (i / 5) * 0.64);
    const speed = (28 + (i % 3) * 18) * speedScale;
    arena1State.cloudPlunges.push({
      x: x + ((i - 2.5) * 9),
      y: y + (i % 2) * 8,
      vx: Math.cos(spreadAngle) * speed,
      vy: Math.sin(spreadAngle) * speed * 0.55 - 12,
      radius: 16 + (i % 3) * 7,
      maxRadius: 48 + (i % 3) * 14,
      life: 0,
      maxLife: 0.72 + (i % 2) * 0.16,
      alpha: 0.55
    });
  }
  if (arena1State.cloudPlunges.length > 48) {
    arena1State.cloudPlunges.splice(0, arena1State.cloudPlunges.length - 48);
  }
}

function updateGapVineLayer(strands, states, combatants, safeDt, strengthScale) {
  if (!Array.isArray(strands) || !Array.isArray(states)) return;
  const stiffness = 28;
  const damping = 4.6;
  const maxOffset = 26;
  const interactDist = 34;

  for (let i = 0; i < strands.length; i++) {
    const v = strands[i];
    const st = states[i];
    if (!v || !st) continue;

    if (Array.isArray(combatants)) {
      for (let ci = 0; ci < combatants.length; ci++) {
        const p = combatants[ci];
        if (!p || p.isDead) continue;
        const cx = (p.x || 0) + (p.w || 24) * 0.5;
        const cy = (p.y || 0) + (p.h || 70) * 0.5;
        if (cy < v.topY - 14 || cy > v.bottomY + 14) continue;
        const dx = cx - v.x;
        const absDx = Math.abs(dx);
        if (absDx >= interactDist) continue;

        const prox = 1 - absDx / interactDist;
        const vx = p.vx || 0;
        const dir = Math.abs(vx) > 0.35 ? Math.sign(vx) : (v.x >= cx ? 1 : -1);
        const speedBoost = 2.6 + Math.min(10, Math.abs(vx) * 1.1 + Math.abs(p.vy || 0) * 0.35);
        st.velX += dir * prox * speedBoost * strengthScale * safeDt * 60;
      }
    }

    st.velX = Math.max(-145, Math.min(145, st.velX));
    const acc = -stiffness * st.offsetX - damping * st.velX;
    st.velX += acc * safeDt;
    st.offsetX += st.velX * safeDt;
    if (st.offsetX > maxOffset) {
      st.offsetX = maxOffset;
      if (st.velX > 0) st.velX = 0;
    } else if (st.offsetX < -maxOffset) {
      st.offsetX = -maxOffset;
      if (st.velX < 0) st.velX = 0;
    }
    if (Math.abs(st.offsetX) < 0.01 && Math.abs(st.velX) < 0.02) {
      st.offsetX = 0;
      st.velX = 0;
    }
  }
}

export function killByArena1Abyss(entity) {
  if (!entity || entity.isDead) return;

  entity.hp = 0;
  entity.isDead = true;
  entity.respawnTimer = 90;
  entity.killer = { name: 'OTCHLAN CHMUR // PODNIEBNE SZCZYTY', isSelf: true, cause: 'FALL' };
  entity.onGround = false;
  entity.currentPlatform = null;
  entity._droppedWeaponThisDeath = true;
  entity.bleedTimer = 0;
  entity.vx = (entity.vx || 0) * 0.2;
  entity.vy = Math.max(entity.vy || 0, 4.5);
  entity.deathImpulse = { vx: entity.vx, vy: entity.vy };

  if (typeof entity.die === 'function') {
    entity.die();
  }
  if (typeof triggerScreenShake === 'function') {
    triggerScreenShake(3.5);
  }
  if (combatFeedState && typeof combatFeedState.addFeedMessage === 'function') {
    combatFeedState.addFeedMessage({
      type: 'HAZARD',
      victim: entity.name || (entity.isBot ? 'BOT' : 'OPERATOR'),
      killer: 'OTCHLAN CHMUR // PODNIEBNE SZCZYTY',
      team: entity.team || 'ORANGE'
    });
  }

  if (typeof window !== 'undefined' && typeof window.sendKillBroadcast === 'function' &&
      typeof window.isMatchActive === 'function' && window.isMatchActive()) {
    window.sendKillBroadcast({
      killerId: 'HAZARD',
      killerName: 'OTCHLAN CHMUR // PODNIEBNE SZCZYTY',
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
  updateArena1AirshipCombat(safeDt, combatants, arena1State.animTime);
  const vtolCombatBusy = !!(arena1AirshipCombatState.strike.active || arena1AirshipCombatState.gunship.active);
  updateVtolDelivery(safeDt, vtolCombatBusy, arena1State.animTime);
  updateArena1Airship(safeDt, arena1State.animTime);

  // Aktualizacja reaktywnej kurtyny lian w Rozerwanej Gorze
  updateGapVineLayer(ARENA_1_GAP_VINES.front, arena1State.gapVineStates.front, combatants, safeDt, 1.0);
  updateGapVineLayer(ARENA_1_GAP_VINES.rear, arena1State.gapVineStates.rear, combatants, safeDt, 0.45);

  // Aktualizacja obloczkow wzbitych podczas wpadniecia w chmury
  const plunges = arena1State.cloudPlunges;
  for (let i = plunges.length - 1; i >= 0; i--) {
    const puff = plunges[i];
    puff.life += safeDt;
    if (puff.life >= puff.maxLife) {
      plunges.splice(i, 1);
      continue;
    }
    puff.x += puff.vx * safeDt;
    puff.y += puff.vy * safeDt;
    puff.vx *= 0.94;
    puff.vy *= 0.94;
    const progress = puff.life / puff.maxLife;
    puff.radius += (puff.maxRadius - puff.radius) * Math.min(1, safeDt * 4.5);
    puff.alpha = 0.55 * (1 - progress);
  }

  if (!Array.isArray(combatants)) return;

  const plungeY = ARENA_1_CONFIG.cloudPlungeY || 3720;
  const fogResetY = (ARENA_1_CONFIG.cloudFogY || 3680) - 30;
  const deathY = ARENA_1_CONFIG.abyssDeathY;

  for (let i = 0; i < combatants.length; i++) {
    const p = combatants[i];
    if (!p || p.isDead) continue;
    const feetY = (p.y || 0) + (p.h || 70);
    const centerX = (p.x || 0) + (p.w || 24) * 0.5;

    if (feetY < fogResetY) {
      p._a1CloudPlunged = false;
    } else if (!p._a1CloudPlunged && feetY >= plungeY && (p.vy || 0) >= 0.5) {
      p._a1CloudPlunged = true;
      spawnArena1CloudPlunge(centerX, plungeY, p.vy || 5);
    }

    if (!p.isRemote && feetY >= deathY) {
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

function segmentIntersectsRect(x0, y0, x1, y1, rx, ry, rw, rh) {
  let t0 = 0;
  let t1 = 1;
  const dx = x1 - x0;
  const dy = y1 - y0;
  const checks = [
    [-dx, x0 - rx],
    [dx, rx + rw - x0],
    [-dy, y0 - ry],
    [dy, ry + rh - y0]
  ];
  for (let i = 0; i < 4; i++) {
    const p = checks[i][0];
    const q = checks[i][1];
    if (Math.abs(p) < 1e-9) {
      if (q < 0) return false;
    } else {
      const r = q / p;
      if (p < 0) {
        if (r > t1) return false;
        if (r > t0) t0 = r;
      } else {
        if (r < t0) return false;
        if (r < t1) t1 = r;
      }
    }
  }
  return t0 <= t1;
}

export function handleArena1BulletHit(bullet) {
  if (!bullet) return false;
  if (bullet.y >= ARENA_1_CONFIG.abyssDeathY) {
    return true;
  }

  const x0 = (typeof bullet.prevX === 'number') ? bullet.prevX : bullet.x;
  const y0 = (typeof bullet.prevY === 'number') ? bullet.prevY : bullet.y;
  const covers = getActiveCoversList();
  for (let i = 0; i < covers.length; i++) {
    const cov = covers[i];
    if (!cov || cov.solid === false || cov.intact === false || cov.hp <= 0) continue;
    if (segmentIntersectsRect(x0, y0, bullet.x, bullet.y, cov.x, cov.y, cov.w, cov.h)) {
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
