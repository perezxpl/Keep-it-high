// =============================================================================
// WEAPONS/FLAMETHROWER/BURN.JS - Podpalenia, wygaszanie, DoT i zgony od ognia
// =============================================================================

import { triggerScreenShake, spawnBloodSpurt, spawnDroppedWeapon } from '../../world.js';
import { getActiveArena } from '../../arenas/index.js';
import { addDynamicLight } from '../../lighting/index.js';
import { triggerCombatFeedBanner } from '../../ui/combatFeed.js';
import { zombieState } from '../../zombie/state.js';

/**
 * Całkowicie gasi ogień na postaci (np. przy zgonie i odrodzeniu)
 */
export function extinguishCombatant(combatant) {
  if (!combatant) return;
  combatant.burnTimer = 0;
  combatant.burnIntensity = 0;
  combatant.burnAttacker = null;
  combatant.burnIsOrbital = false;
}

/**
 * Podpalenie postaci ze stopniowaniem intensywności (od lekkiego muśnięcia do pełnego oblania napalmem)
 */
export function igniteCombatant(combatant, attacker, durationFrames = 100, options = {}) {
  if (!combatant || combatant.isDead) return;
  if (!combatant.isZombie && combatant.spawnProtectionTimer && combatant.spawnProtectionTimer > 0) return;

  const prevTimer = combatant.burnTimer || 0;
  const prevInt = combatant.burnIntensity || 0;
  const maxDur = (typeof options.maxDuration === 'number') ? options.maxDuration : 265;
  const maxInt = (typeof options.maxIntensity === 'number') ? options.maxIntensity : 1.0;

  if (prevTimer <= 0) {
    combatant.burnTimer = Math.min(maxDur, durationFrames);
  } else {
    const addDur = (typeof options.additiveDuration === 'number') ? options.additiveDuration : 0;
    combatant.burnTimer = Math.min(maxDur, Math.max(prevTimer, durationFrames) + addDur);
  }

  const baseInt = (typeof options.intensity === 'number')
    ? options.intensity
    : Math.min(0.85, Math.max(0.25, durationFrames / 220));
  const addInt = (prevTimer > 0 && typeof options.additiveIntensity === 'number') ? options.additiveIntensity : 0;
  const nextInt = prevTimer > 0
    ? Math.max(prevInt + addInt, baseInt)
    : baseInt;

  combatant.burnIntensity = Math.min(maxInt, Math.max(0.12, nextInt));
  combatant.burnAttacker = attacker || combatant.burnAttacker;
  if (options && options.isOrbital) {
    combatant.burnIsOrbital = true;
  } else if (prevTimer <= 0) {
    combatant.burnIsOrbital = false;
  }
}

/**
 * Obsługa definitywnego spalenia zombie na popiół
 */
export function handleZombieFireDeath(z, killer, groundY, wasDowned = false) {
  if (!z) return;
  z.isDead = true;
  const fromOrbitalBurn = !!z.burnIsOrbital;
  if (fromOrbitalBurn) {
    z.killedByKillstreak = true;
    z.killedByTurret = true;
    z.killerWeaponId = z.killerWeaponId || 'ORBITAL_PLASMA_FIRE';
  }
  z.decapitated = true;
  z.hasHead = false;
  z.reviveTimer = 0;
  z.decayTimer = 0;
  z.hp = 0;
  z.downedHp = 0;
  z.killer = killer || { name: 'PŁOMIENIE', isSelf: false };
  z.corpseFloorY = groundY;
  z.isBurnedToAsh = true;
  z.deathHitPoint = { x: z.x + (z.w || 24) * 0.5, y: z.y + (z.h || 70) * 0.4 };
  z.bleedTimer = 40;
  z.deathImpulse = { vx: (z.facing || 1) * 2.0, vy: -1.8 };

  spawnBloodSpurt(z.x + (z.w || 24) * 0.5, z.y + (z.h || 70) * 0.4, 0, -2.0, 18, 1.2);
  triggerScreenShake(6);

  if (typeof triggerCombatFeedBanner === 'function') {
    const msg = wasDowned
      ? '[SPALENIE] POWALONY ZOMBIE SPALONY NA POPIÓŁ!'
      : '[SPALENIE] ZOMBIE SPALONY NA POPIÓŁ!';
    triggerCombatFeedBanner('KILL', msg);
  }

  if (typeof window !== 'undefined') {
    if (typeof window.recordKill === 'function' && killer === window.player) {
      window.recordKill(z);
    }
    if (typeof window.registerKillstreakKill === 'function' && killer === window.player && !z.killedByKillstreak && !z.killedByTurret) {
      window.registerKillstreakKill();
    }
    if (zombieState && zombieState.stats) {
      zombieState.stats.killed = (zombieState.stats.killed || 0) + 1;
      zombieState.stats.decapitations = (zombieState.stats.decapitations || 0) + 1;
    }
  }

  const netState = (typeof window !== 'undefined' && window.networkState) ? window.networkState : null;
  const isNetConnected = (typeof window !== 'undefined') && Boolean(window.isNetworkActive?.() || window.wsState?.connected || (netState && netState.isConnected));
  const isNetHost = (typeof window !== 'undefined' && typeof window.isMatchHost === 'function')
    ? window.isMatchHost()
    : Boolean(netState && netState.isHost);

  if (isNetConnected && !isNetHost) {
    if (typeof window.sendDamageEvent === 'function') {
      window.sendDamageEvent({
        target: 'zombie',
        zombieId: z.id,
        damage: 999,
        isHeadshot: true,
        attackerId: killer?.id
      });
    }
  }
}

/**
 * Obsługa zgonu postaci od ognia (rozczłonkowanie / okopcenie / impuls)
 */
export function handleFireDeath(ch, killer, groundY) {
  if (ch.isZombie) {
    return handleZombieFireDeath(ch, killer, groundY, false);
  }
  const fromOrbitalBurn = !!ch.burnIsOrbital;
  ch.isDead = true;
  if (fromOrbitalBurn) {
    ch.killedByKillstreak = true;
    ch.killedByTurret = true;
    ch.killerWeaponId = ch.killerWeaponId || 'ORBITAL_PLASMA_FIRE';
  }
  extinguishCombatant(ch);
  ch.killer = killer || { name: 'PŁOMIENIE', isSelf: false };
  ch.respawnTimer = 180;
  ch.corpseFloorY = groundY;
  ch.dismembered = { armFront: false, armBack: false, legFront: false, legBack: false };
  ch.deathHitPoint = { x: ch.x + (ch.w || 24) * 0.5, y: ch.y + (ch.h || 70) * 0.4 };
  ch.bleedTimer = 60;
  ch.deathImpulse = { vx: (ch.facing || 1) * 2.5, vy: -2.2 };
  ch.ragdoll = null;

  if (ch.currentWeapon) {
    spawnDroppedWeapon(
      ch.x + (ch.w || 24) * 0.5,
      ch.y + 28,
      (ch.facing || 1) * 2.0,
      -3.5,
      ch.currentWeapon,
      ch.facing
    );
  }
  triggerScreenShake(8);
}

/**
 * Klatkowa aktualizacja podpaleń postaci (wygaszanie w rzece, dynamiczne światło i DoT)
 */
export function updateBurningCombatants(targets, groundY) {
  for (const ch of targets) {
    if (!ch) continue;
    const isLyingZombie = !!(ch.isZombie && ch.isDead && ch.hasHead && !ch.decapitated);
    if (ch.isZombie) {
      if (ch.isDead && !isLyingZombie) {
        if (ch.burnTimer > 0 || ch.burnAttacker) extinguishCombatant(ch);
        continue;
      }
    } else {
      if (ch.isDead) {
        if (ch.burnTimer > 0 || ch.burnAttacker) extinguishCombatant(ch);
        continue;
      }
    }

    if (ch.burnTimer && ch.burnTimer > 0) {
      const curArenaObj = (typeof getActiveArena === 'function') ? getActiveArena() : null;
      if (curArenaObj?.id === 'arena-3') {
        const chCx = ch.x + (ch.w || 24) * 0.5;
        const chFeetY = ch.y + (ch.h || 70);
        if (chCx >= 1560 && chCx <= 2840 && chFeetY >= 1300) {
          ch.burnTimer = Math.max(0, ch.burnTimer - 6);
          ch.burnIntensity = Math.max(0, (ch.burnIntensity || 0.3) * 0.85);
          if (ch.burnTimer <= 0) {
            extinguishCombatant(ch);
            continue;
          }
        }
      }

      ch.burnTimer--;
      if (typeof ch.burnIntensity !== 'number' || ch.burnIntensity <= 0) {
        ch.burnIntensity = Math.min(0.85, Math.max(0.22, ch.burnTimer / 180));
      } else if (ch.burnTimer < 70) {
        ch.burnIntensity = Math.max(0.08, ch.burnIntensity * 0.982);
      } else {
        ch.burnIntensity = Math.max(0.22, ch.burnIntensity - 0.0012);
      }

      if (ch.burnIntensity >= 0.42 && ch.burnTimer % 6 === 0) {
        addDynamicLight({
          x: ch.x + (ch.w || 24) * 0.5,
          y: ch.y + (ch.h || 70) * 0.45,
          radius: 95 + ch.burnIntensity * 75,
          color: ch.burnIntensity >= 0.72 ? '#ff6b1a' : '#f97316',
          intensity: 0.25 + ch.burnIntensity * 0.35,
          duration: 0.12,
          flicker: true,
          followEntity: ch
        });
      }

      if (ch.burnTimer % 15 === 0) {
        const bInt = ch.burnIntensity || 0.35;
        if (isLyingZombie) {
          const lyingDmg = bInt >= 0.72 ? 5 : (bInt >= 0.40 ? 3 : 2);
          ch.downedHp = (ch.downedHp !== undefined ? ch.downedHp : 60) - lyingDmg;
          if (ch.downedHp <= 0) {
            handleZombieFireDeath(ch, ch.burnAttacker, groundY, true);
          }
        } else {
          const tickDmg = bInt >= 0.72 ? 4 : (bInt >= 0.40 ? 2 : 1);
          ch.hp = Math.max(0, (ch.hp !== undefined ? ch.hp : 100) - tickDmg);
          if (ch.hp <= 0) {
            if (ch.isZombie) {
              handleZombieFireDeath(ch, ch.burnAttacker, groundY, false);
            } else if (!ch.isDead && !ch.isAcidDying) {
              handleFireDeath(ch, ch.burnAttacker, groundY);
            }
          }
        }
      }

      if (ch.burnTimer <= 0) {
        extinguishCombatant(ch);
      }
    }
  }
}
