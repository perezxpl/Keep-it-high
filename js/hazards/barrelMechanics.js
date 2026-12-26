// =========================================================================
// HAZARDS/BARRELMECHANICS.JS - FIZYKA UPADKU, TUNELE, KNOCKBACK I RESPAWN
// Modul lisciowy (zero cykli importow, zero alokacji w goracej petli).
// =========================================================================

import { ARENA_2_TUNNEL_INTERIOR_ZONES } from '../arenas/arena2/layout.js';
import {
  isPointInsideArena2TunnelCollisionInterior,
  isPointOccludedByForegroundProps
} from '../arenas/arena2/tunnelThermalXray.js';
import {
  getActiveArena2VisualProps,
  shouldHideLegacyArena2Pipes
} from '../arenas/arena2/visualProps.js';

export const BARREL_FALL_MEDIUM_PX = 100;
export const BARREL_FALL_HIGH_PX = 240;
export const BARREL_HIGH_IMPACT_VY = 16.2;

export const BARREL_MEDIUM_FUSE_FRAMES = 54;   // ~0.9 s @ 60 Hz
export const BARREL_MEDIUM_FUSE_SEC = BARREL_MEDIUM_FUSE_FRAMES / 60;

export const BARREL_TUNNEL_FUSE_FRAMES = 36;   // ~0.6 s @ 60 Hz
export const BARREL_TUNNEL_FUSE_SEC = BARREL_TUNNEL_FUSE_FRAMES / 60;

export const BARREL_SPAWN_SAFE_FRAMES = 30;    // 0.5 s @ 60 Hz
export const BARREL_SPAWN_FADE_FRAMES = 18;    // 0.3 s pojawianie po respawnie

export const BARREL_RESPAWN_FRAMES = 2400;     // 40 s @ 60 Hz
export const BARREL_RESPAWN_DEFER_FRAMES = 30; // 0.5 s odroczenia gdy strefa zajeta
export const BARREL_RESPAWN_CLEAR_RADIUS = 150;
export const BARREL_RESPAWN_CLEAR_RADIUS_SQ = BARREL_RESPAWN_CLEAR_RADIUS * BARREL_RESPAWN_CLEAR_RADIUS;

export const BARREL_SHOT_MAX_VX = 7.2;         // Ponizej progu 7.5 instant wall-detonation
export const BARREL_SHOT_HOP_MIN_VY = -1.2;
export const BARREL_SHOT_HOP_MAX_VY = -2.2;

/**
 * Szybki test czy aktywna arena posiada zakryte tunele Areny 2
 */
export function isArena2Key(arenaId) {
  return (
    arenaId === 'arena-2' ||
    arenaId === 'arena-2-pandora' ||
    arenaId === 'arena-2-sector-x' ||
    arenaId === 'refinery'
  );
}

/**
 * Sprawdza bezalokacyjnie czy punkt znajduje sie we wnetrzu zakrytego tunelu (ARENA_2)
 */
export function isPointInCoveredTunnel(cx, cy, arenaId) {
  if (!isArena2Key(arenaId)) return false;
  return isPointInsideArena2TunnelCollisionInterior(cx, cy, ARENA_2_TUNNEL_INTERIOR_ZONES);
}

/**
 * Sprawdza czy punkt beczki jest zasloniety przez przedni plan (fg) tunelu na Arenie 2
 */
export function isBarrelBehindForeground(cx, cy, arenaId) {
  if (!isArena2Key(arenaId)) return false;
  if (isPointInsideArena2TunnelCollisionInterior(cx, cy, ARENA_2_TUNNEL_INTERIOR_ZONES)) {
    return true;
  }
  if (!shouldHideLegacyArena2Pipes()) return false;
  return isPointOccludedByForegroundProps(cx, cy, getActiveArena2VisualProps());
}

/**
 * Inicjalizuje lub resetuje pola cyklu zycia beczki (zero alokacji)
 */
export function initBarrelLifecycleFields(barrel, originX, originY) {
  barrel.originX = originX;
  barrel.originY = originY;
  barrel.spawnSafeTimer = BARREL_SPAWN_SAFE_FRAMES;
  barrel.spawnFadeTimer = 0;
  barrel.fallStartY = null;
  barrel.peakFallVy = 0;
  barrel.cracked = false;
  barrel.inCoveredTunnel = false;
  barrel.respawnSlotIndex = -1;
}

/**
 * Inwaliduje O(1) cache podparcia stojacej beczki (_restValid / _restPlat)
 */
export function invalidateBarrelRestCache(barrel) {
  barrel._restValid = false;
  barrel._restPlat = null;
}

/**
 * Dekrementuje timery ochrony i pojawiania po spawnie (w klatkach @ 60 Hz).
 * Zwraca true w klatce, w ktorej spawnSafeTimer wlasnie zszedl do 0.
 */
export function tickBarrelLifecycleTimers(barrel, dt) {
  const frameStep = (dt > 0 ? dt : 0) * 60;
  const wasSafe = barrel.spawnSafeTimer > 0;
  if (barrel.spawnSafeTimer > 0) {
    barrel.spawnSafeTimer -= frameStep;
    if (barrel.spawnSafeTimer <= 0) barrel.spawnSafeTimer = 0;
  }
  if (barrel.spawnFadeTimer > 0) {
    barrel.spawnFadeTimer -= frameStep;
    if (barrel.spawnFadeTimer <= 0) barrel.spawnFadeTimer = 0;
  }
  return wasSafe && barrel.spawnSafeTimer === 0;
}

/**
 * Rejestruje najwyzszy punkt oraz maksymalna predkosc opadania podczas lotu beczki
 */
export function trackBarrelAirborneFall(barrel) {
  if (barrel.fallStartY === null || barrel.y < barrel.fallStartY) {
    barrel.fallStartY = barrel.y;
  }
  if (barrel.vy > barrel.peakFallVy) {
    barrel.peakFallVy = barrel.vy;
  }
}

/**
 * Hybryda dwustopniowa przy uderzeniu w podloze:
 * - spawnSafeTimer > 0 -> bezpieczne ladowanie ('NONE')
 * - dropDist < 100 px  -> normalne ladowanie ('NONE')
 * - 100..240 px        -> rozszczelnienie + lont 54 kl. / 0.9 s ('CRACK')
 * - >= 240 px          -> natychmiastowa detonacja ('DETONATE')
 */
export function evaluateBarrelLandingImpact(barrel, surfaceTopY) {
  const impactVy = barrel.vy > barrel.peakFallVy ? barrel.vy : barrel.peakFallVy;
  const startY = barrel.fallStartY;
  barrel.fallStartY = null;
  barrel.peakFallVy = 0;

  if (barrel.spawnSafeTimer > 0) return 'NONE';
  if (startY === null && impactVy < BARREL_HIGH_IMPACT_VY) return 'NONE';

  const dropDist = startY !== null ? (surfaceTopY - startY) : 0;
  if (dropDist >= BARREL_FALL_HIGH_PX || impactVy >= BARREL_HIGH_IMPACT_VY) {
    return 'DETONATE';
  }
  if (dropDist >= BARREL_FALL_MEDIUM_PX) {
    barrel.cracked = true;
    if (barrel.fuseTimer <= 0 || barrel.fuseTimer > BARREL_MEDIUM_FUSE_SEC) {
      barrel.fuseTimer = BARREL_MEDIUM_FUSE_SEC;
    }
    return 'CRACK';
  }
  return 'NONE';
}

/**
 * Automatyczne czyszczenie tuneli: beczka w zakrytym tunelu (po ochronie startowej)
 * zawsze dostaje krotki lont 36 kl. (0.6 s) i flage ostrzegawcza nad fg.
 */
export function checkAndTriggerBarrelTunnelClear(barrel, arenaId) {
  if (barrel.spawnSafeTimer > 0) {
    barrel.inCoveredTunnel = false;
    return false;
  }
  const cx = barrel.x + (barrel.w || 26) * 0.5;
  const cy = barrel.y + (barrel.h || 38) * 0.5;
  const inTunnel = isPointInCoveredTunnel(cx, cy, arenaId);
  barrel.inCoveredTunnel = inTunnel;
  if (inTunnel) {
    barrel.cracked = true;
    if (barrel.fuseTimer <= 0 || barrel.fuseTimer > BARREL_TUNNEL_FUSE_SEC) {
      barrel.fuseTimer = BARREL_TUNNEL_FUSE_SEC;
    }
    return true;
  }
  return false;
}

/**
 * Taktyczny knockback od trafienia pociskiem:
 * nadaje kontrolowany impuls poziomy vx (cap +/- 7.2 px/kl.) i lekki podskok vy (-1.2..-2.2),
 * zawsze inwalidujac cache podparcia _restValid.
 */
export function applyBarrelShotKnockback(barrel, dmg, bulletVx, bulletVy) {
  const bvx = bulletVx || 0;
  const bvy = bulletVy || 0;
  if (Math.abs(bvx) < 0.01 && Math.abs(bvy) < 0.01) return;

  const speed = Math.hypot(bvx, bvy);
  const nx = speed > 0.001 ? (bvx / speed) : (bvx >= 0 ? 1 : -1);
  const dmgFactor = Math.min(1.6, Math.max(0.75, 0.65 + (dmg || 15) * 0.025));
  const impulseX = 3.8 * dmgFactor;

  let nextVx = (barrel.vx || 0) + nx * impulseX;
  if (nextVx > BARREL_SHOT_MAX_VX) nextVx = BARREL_SHOT_MAX_VX;
  else if (nextVx < -BARREL_SHOT_MAX_VX) nextVx = -BARREL_SHOT_MAX_VX;
  barrel.vx = nextVx;

  const hopVy = -Math.min(
    Math.abs(BARREL_SHOT_HOP_MAX_VY),
    Math.max(Math.abs(BARREL_SHOT_HOP_MIN_VY), 1.0 + dmgFactor * 0.7)
  );
  if (barrel.onGround || barrel.vy >= 0) {
    barrel.vy = Math.min(barrel.vy || 0, hopVy);
  }
  barrel.rotVel = (barrel.rotVel || 0) + nx * 0.09;
  barrel.onGround = false;
  invalidateBarrelRestCache(barrel);
}

/**
 * Rejestruje staly slot startowy beczki do respawnu po 40 s (bez alokacji w petli klatki)
 */
export function registerBarrelRespawnSlot(respawnSlots, barrel, arenaId) {
  if (!Array.isArray(respawnSlots) || !barrel) return -1;
  const idx = respawnSlots.length;
  respawnSlots.push({
    originX: barrel.x,
    originY: barrel.y,
    type: barrel.type || 'EXPLOSIVE',
    angle: barrel.angle || 0,
    spawnId: barrel.spawnId || barrel.id || null,
    arenaId: arenaId || null,
    timer: 0,
    active: false
  });
  barrel.originX = barrel.x;
  barrel.originY = barrel.y;
  barrel.respawnSlotIndex = idx;
  return idx;
}

/**
 * Uruchamia odliczanie respawnu 40 s (2400 kl.) po wybuchu beczki
 */
export function scheduleBarrelRespawn(respawnSlots, barrel) {
  if (!Array.isArray(respawnSlots) || !barrel) return;
  const idx = barrel.respawnSlotIndex;
  if (idx >= 0 && idx < respawnSlots.length) {
    const slot = respawnSlots[idx];
    slot.active = true;
    slot.timer = BARREL_RESPAWN_FRAMES;
  }
}

/**
 * Sprawdza czy w promieniu 150 px od punktu spawnu nie ma zadnego zywego gracza ani bota
 */
function isRespawnZoneClear(originX, originY, barrelW, barrelH, combatants) {
  if (!Array.isArray(combatants) || combatants.length === 0) return true;
  const sx = originX + barrelW * 0.5;
  const sy = originY + barrelH * 0.5;
  for (let i = 0; i < combatants.length; i++) {
    const c = combatants[i];
    if (!c || c.isDead) continue;
    const cx = c.x + (c.w || 24) * 0.5;
    const cy = c.y + (c.h || 70) * 0.5;
    const dx = cx - sx;
    const dy = cy - sy;
    if (dx * dx + dy * dy < BARREL_RESPAWN_CLEAR_RADIUS_SQ) {
      return false;
    }
  }
  return true;
}

/**
 * Aktualizuje liczniki respawnu beczek co 40 s (2400 kl.) z odroczeniem gdy strefa < 150 px jest zajeta
 */
export function updateBarrelRespawnSlots(respawnSlots, barrels, arenaId, combatants, dt, barrelW, barrelH, createBarrelFn) {
  if (!Array.isArray(respawnSlots) || respawnSlots.length === 0) return;
  const frameStep = (dt > 0 ? dt : 0) * 60;
  for (let i = 0; i < respawnSlots.length; i++) {
    const slot = respawnSlots[i];
    if (!slot || !slot.active) continue;
    if (slot.arenaId && slot.arenaId !== arenaId) continue;

    slot.timer -= frameStep;
    if (slot.timer > 0) continue;

    if (!isRespawnZoneClear(slot.originX, slot.originY, barrelW, barrelH, combatants)) {
      slot.timer = BARREL_RESPAWN_DEFER_FRAMES;
      continue;
    }

    const inst = createBarrelFn({
      id: slot.spawnId || `barrel_respawn_${i}`,
      type: slot.type,
      x: slot.originX,
      y: slot.originY,
      angle: slot.angle
    });
    inst.originX = slot.originX;
    inst.originY = slot.originY;
    inst.respawnSlotIndex = i;
    inst.spawnSafeTimer = BARREL_SPAWN_SAFE_FRAMES;
    inst.spawnFadeTimer = BARREL_SPAWN_FADE_FRAMES;
    inst.onGround = true;
    inst.vx = 0;
    inst.vy = 0;
    invalidateBarrelRestCache(inst);
    barrels.push(inst);

    slot.active = false;
    slot.timer = 0;
  }
}
