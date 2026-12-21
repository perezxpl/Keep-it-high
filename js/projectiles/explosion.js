// =========================================================================
// PROJECTILES/EXPLOSION.JS - DETONACJA AoE, OBRAZENIA, GIBBING I WYCINKA
// =========================================================================

import { getActiveArena } from '../arenas/index.js';
import { applyHitReaction } from '../player/feedback.js';
import {
  triggerScreenShake,
  triggerHitstop,
  spawnBloodSpurt,
  spawnBloodFountain,
  spawnKineticGoreBurst,
  spawnHeadGib,
  spawnLimbGib,
  spawnBodyGibs,
  spawnDroppedWeapon,
  camera,
  shakeImpulse,
  carveGroundHole,
  findBloodSegmentHit,
  removeBloodDecalsInArea,
  removeBloodDecalsOnPlatform
} from '../world.js';
import { DEFAULT_VISUALS } from '../player/hair.js';
import { getActiveBots } from '../bot.js';
import { ARENA_PLATFORMS, customObstacles, obstacles, activeArenaId } from '../obstacles.js';
import { addDynamicLight } from '../lighting/index.js';
import { deathmatchState, deathmatchConfig, isDeathmatchFFA } from '../deathmatch/index.js';
import { getRiverbankGroundY } from '../arenas/arena3/state.js';
import { isEnforcerPoiseActive } from '../classes/enforcer.js';
import { resolveTorsoVestImpact } from '../weapons/armorBallistics.js';
import {
  spawnShrapnelStreak,
  spawnConcreteDebris,
  spawnPowderSmoke,
  spawnDustCloud,
  spawnJuiceExplosion
} from '../particles.js';
import { playSound } from '../audio/index.js';
import { triggerCombatFeedBanner } from '../ui/combatFeed.js';
import { spawnExplosionEffect } from './effects.js';

/**
 * Glowna procedura wybuchu, obrazen i niszczenia terenu (AoE Destruction)
 */
export function detonateGrenadeExplosion(expX, expY, radius, shooter, groundY, platforms, customObs, combatants, ball, sourceWeapon = 'GRENADE', options = null) {
  const rocketVx = (options && typeof options.rocketVx === 'number') ? options.rocketVx : 0;
  const rocketVy = (options && typeof options.rocketVy === 'number') ? options.rocketVy : 0;
  playSound(sourceWeapon === 'RPG7' ? 'explosion_rpg' : 'explosion_grenade', { x: expX, y: expY });

  const activeArena = getActiveArena();
  if (activeArena && typeof activeArena.onExplosion === 'function') {
    activeArena.onExplosion(expX, expY, radius, { platforms: platforms || ARENA_PLATFORMS });
  }

  // 1. Obrazenia i odrzut graczy / botow
  const targets = Array.isArray(combatants) ? [...combatants] : [];
  if (typeof window !== 'undefined' && typeof window.getActiveZombies === 'function') {
    const az = window.getActiveZombies();
    for (const z of az) {
      if (z && !targets.includes(z)) targets.push(z);
    }
  }
  const netState = (typeof window !== 'undefined' && window.networkState) ? window.networkState : null;
  const isNetConnected = (typeof window !== 'undefined') && Boolean(window.isNetworkActive?.() || window.wsState?.connected || (netState && netState.isConnected));
  const isNetHost = (typeof window !== 'undefined' && typeof window.isMatchHost === 'function')
    ? window.isMatchHost()
    : Boolean(netState && netState.isHost);

  for (const ch of targets) {
    const isLyingZombie = !!(ch.isZombie && ch.isDead && ch.hasHead && !ch.decapitated);
    if (!ch || (ch.isDead && !isLyingZombie)) continue;
    if (ch.isBot && !ch.active && !isLyingZombie) continue;
    const chCenterX = ch.x + ch.w / 2;
    const chCenterY = ch.y + ch.h / 2;
    const dist = Math.hypot(chCenterX - expX, chCenterY - expY);

    if (dist <= radius) {
      if (ch.isZombie) {
        ch.spawnProtectionTimer = 0;
      }
      if ((!ch.isZombie && ch.spawnProtectionTimer && ch.spawnProtectionTimer > 0) || (shooter && shooter.spawnProtectionTimer && shooter.spawnProtectionTimer > 0)) {
        continue;
      }

      const isFFA = (typeof isDeathmatchFFA === 'function' ? isDeathmatchFFA() : false) ||
        (deathmatchState && deathmatchState.mode === 'FFA') ||
        (deathmatchConfig && deathmatchConfig.mode === 'FFA') ||
        (typeof window !== 'undefined' && window.deathmatchState?.mode === 'FFA');
      if (!isFFA && !ch.isZombie && shooter && shooter !== ch && shooter.team && ch.team && shooter.team === ch.team) {
        continue;
      }

      if (isNetConnected && !ch.isZombie) {
        if (shooter && shooter.isRemote && !ch.isRemote) continue;
        if (!isNetHost && shooter && shooter.isBot && !ch.isRemote && !ch.isBot) continue;
      }

      const factor = Math.max(0, 1 - (dist / radius));
      const isRpgOrMortar = (sourceWeapon === 'RPG7' || sourceWeapon === 'MORTAR');
      const weaponKind = sourceWeapon === 'MORTAR' ? 'airstrike' : (sourceWeapon === 'RPG7' ? 'rocket' : 'grenade');
      let damage = Math.round(145 * factor);
      if (ch.currentClass?.id === 'ENFORCER' && isEnforcerPoiseActive(ch)) {
        damage = Math.round(damage * 0.82);
      }
      const baseImpulse = isRpgOrMortar ? 25.0 : 21.5;
      const impulse = (0.28 + 0.72 * factor) * baseImpulse;

      const normX = dist > 0.001 ? (chCenterX - expX) / dist : (ch.facing || 1);
      const normY = dist > 0.001 ? (chCenterY - expY) / dist : -0.8;
      const wasAirborne = !ch.onGround;
      const prevVictimVx = ch.vx || 0;
      const prevVictimVy = ch.vy || 0;

      // Kinetyka odrzutu zywych celow: NA ZIEMI podbicie w gore + odklejenie; W LOCIE pelny wektor 360 deg
      // Zabezpieczenie knockbackTimer + airVx chroni przed natychmiastowym przycieciem predkosci w player/index.js
      ch.vx = prevVictimVx + normX * impulse + (isRpgOrMortar ? rocketVx * 0.22 * factor : 0);
      ch.airVx = ch.vx;
      if (wasAirborne) {
        ch.vy = prevVictimVy + normY * impulse + (isRpgOrMortar ? rocketVy * 0.18 * factor : 0);
      } else {
        const upLift = -Math.max(4.5, factor * (isRpgOrMortar ? 10.5 : 7.5));
        ch.vy = Math.min(prevVictimVy + normY * impulse * 0.65 + upLift, upLift);
        ch.onGround = false;
      }
      ch.isJumping = true;
      ch.knockbackTimer = Math.max(ch.knockbackTimer || 0, isRpgOrMortar ? 30 : 22);

      if (ch.isJuggernaut) {
        damage = resolveTorsoVestImpact({
          target: ch,
          totalDamage: damage,
          forceArmorAbsorb: true,
          hitPtX: chCenterX,
          hitPtY: chCenterY,
          vx: normX * 5,
          vy: normY * 5
        }).totalDamage;
      }

      ch.hp = Math.max(0, (ch.hp !== undefined ? ch.hp : 100) - damage);
      if (!ch.isDead && ch.hp > 0) applyHitReaction(ch, { damage, dirX: normX, isArmorHit: false, isHeadshot: false });
      if (shooter && shooter !== ch) {
        ch.lastAttacker = shooter;
        ch.lastAttackerTimer = 240;
      }
      spawnKineticGoreBurst(chCenterX, chCenterY, {
        weaponType: weaponKind,
        originX: expX,
        originY: expY,
        dirX: normX,
        dirY: normY,
        force: 0.6 + factor * 1.0,
        isAirborne: wasAirborne,
        victimVx: prevVictimVx,
        victimVy: prevVictimVy,
        isLethal: false
      });

      // Odstrzelenie / urwanie nog w pobliskiej eksplozji i przejscie w tryb czolgania
      if (ch.isZombie && !ch.isDead && !ch.isCrawling && ch.hp > 0 && dist <= radius * 0.82) {
        ch.legHp = 0;
        if (!ch.dismembered) {
          ch.dismembered = { armFront: false, armBack: false, legFront: true, legBack: false };
        } else {
          ch.dismembered.legFront = true;
          if (dist <= radius * 0.58) {
            ch.dismembered.legBack = true;
          }
        }
        const targetVisuals = ch._cachedVisuals || { ...DEFAULT_VISUALS, ...(ch.visuals || {}), ...(ch.customVisuals || {}) };
        spawnLimbGib('leg', chCenterX, ch.y + 46, normX * 4.5, -3.2, ch.facing, targetVisuals);
        spawnBloodSpurt(chCenterX, ch.y + 42, normX * 3.5, -2.5, 22, 1.4);
        ch.isCrawling = true;
        ch.isReaching = false;
        ch.reachBlend = 0;
        ch.crawlPhase = 0;
        ch.h = 26;
        ch.w = 34;
        ch.y += 44;
        ch.groundY = ch.y + ch.h;
        ch.vy = 0;
        ch.onGround = true;
        triggerCombatFeedBanner('HIT', '[URWANE NOGI] ZOMBIE STRACI\u0141 KO\u0143CZYNY W EKSPLOZJI I CZO\u0141GA SI\u0118!');
      }

      // Dobicie lub fala uderzeniowa na lezacego zombie
      if (isLyingZombie) {
        if (dist <= radius * 0.65) {
          ch.hasHead = false;
          ch.decapitated = true;
          ch.severedHead = null;
          ch.reviveTimer = 0;
          ch.neckFountainTimer = 65;
          const targetVisuals = ch._cachedVisuals || { ...DEFAULT_VISUALS, ...(ch.visuals || {}) };
          spawnHeadGib(chCenterX, chCenterY - 10, normX * 4.5, -6.5, ch.facing, targetVisuals);
          spawnBloodFountain(chCenterX, chCenterY + 14, ch.facing, 6);
          triggerCombatFeedBanner('KILL', '[DEKAPITACJA] LE\u017B\u0104CY ZOMBIE ROZSZARPANY WYBUCHEM!');
          if (typeof window !== 'undefined') {
            if (typeof window.recordKill === 'function' && shooter === window.player) {
              window.recordKill(ch);
            }
            if (typeof window.registerKillstreakKill === 'function' && shooter === window.player) {
              window.registerKillstreakKill();
            }
          }
        } else {
          ch.downedHp = (ch.downedHp !== undefined ? ch.downedHp : 60) - damage;
          ch.reviveTimer = Math.max(ch.reviveTimer, 3.5);
          if (ch.downedHp <= 0) {
            ch.hasHead = false;
            ch.decapitated = true;
            ch.isGibbed = true;
            ch.reviveTimer = 0;
            ch.decayTimer = 15;
            spawnBloodFountain(chCenterX, chCenterY + 14, ch.facing, 6);
            triggerCombatFeedBanner('KILL', '[ROZSZARPANY] LE\u017B\u0104CY ZOMBIE ROZSZARPANY WYBUCHEM!');
            if (typeof window !== 'undefined') {
              if (typeof window.recordKill === 'function' && shooter === window.player) {
                window.recordKill(ch);
              }
              if (typeof window.registerKillstreakKill === 'function' && shooter === window.player) {
                window.registerKillstreakKill();
              }
            }
          }
        }
        continue;
      }

      // Synchronizacja obrazen od wybuchu w grze sieciowej
      const sendDmg = (typeof window !== 'undefined' && window.sendDamageEvent) ? window.sendDamageEvent : null;
      if (typeof sendDmg === 'function' && isNetConnected && shooter && !shooter.isRemote) {
        if (ch.isRemote) {
          const expImpVxSend = Math.round(Math.max(-18, Math.min(18, normX * impulse * 1.0)) * 100) / 100;
          const expImpVySend = Math.round(Math.max(-6.5, Math.min(10, normY * impulse * 0.75 - 1.5)) * 100) / 100;
          ch.lastDamageImpulse = { vx: expImpVxSend, vy: expImpVySend };
          ch.lastDamageHitPoint = { x: chCenterX, y: chCenterY };
          sendDmg({
            target: 'player',
            targetId: ch.peerId || null,
            damage: damage,
            isHeadshot: false,
            isTorsoShot: true,
            hitX: chCenterX,
            hitY: chCenterY,
            relHitY: (typeof groundY === 'number') ? (groundY - chCenterY) : 0,
            impVx: expImpVxSend,
            impVy: expImpVySend,
            weaponId: 'GRENADE'
          });
        } else if (ch.isZombie && !isNetHost) {
          sendDmg({
            target: 'zombie',
            zombieId: ch.id,
            damage: damage,
            isHeadshot: false,
            isTorsoShot: true,
            hitX: chCenterX,
            hitY: chCenterY,
            weaponId: 'GRENADE'
          });
        } else if (ch.isBot && !isNetHost) {
          const activeBots = (typeof getActiveBots === 'function') ? getActiveBots() : [];
          const bIdx = activeBots.indexOf(ch);
          if (bIdx !== -1) {
            sendDmg({
              target: 'bot',
              botIdx: bIdx,
              damage: damage,
              isHeadshot: false,
              isTorsoShot: true,
              hitX: chCenterX,
              hitY: chCenterY,
              relHitY: (typeof groundY === 'number') ? (groundY - chCenterY) : 0,
              weaponId: 'GRENADE'
            });
          }
        }
      }

      if (ch.hp <= 0 && !ch.isDead && !ch.isAcidDying && (!ch.acidDeath || !ch.acidDeath.active)) {
        ch.isDead = true;
        ch.killedByKillstreak = (sourceWeapon === 'MORTAR');
        ch.killerBulletId = null;
        ch.killedByHeadshot = false;
        const curArena = getActiveArena?.();
        const isA3Target = (curArena?.id === 'arena-3' || activeArenaId === 'ARENA_3' || activeArenaId === 'arena-3' || activeArenaId === 'ARENA_FOUNDRY');
        const isSelf = shooter && (shooter === ch || (shooter.id && ch.id && shooter.id === ch.id) || (!shooter.isBot && !ch.isBot && !shooter.isRemote && !ch.isRemote));
        if (isSelf) {
          ch.killer = { name: (sourceWeapon === 'MORTAR' ? 'W\u0141ASNY NALOT' : (sourceWeapon === 'RPG7' ? 'W\u0141ASNA RAKIETA RPG-7' : 'W\u0141ASNY GRANAT')), isSelf: true, cause: 'OWN_EXPLOSION' };
        } else if (shooter && shooter !== ch) {
          ch.killer = shooter;
        } else {
          ch.killer = ch.lastAttacker || { name: (sourceWeapon === 'MORTAR' ? 'NALOT MO\u0179DZIERZOWY' : (sourceWeapon === 'RPG7' ? 'WYBUCH RAKIETY RPG-7' : 'EKSPLOZJA GRANATU')), isSelf: false };
        }
        ch.respawnTimer = 180;
        ch.corpseFloorY = (isA3Target && typeof getRiverbankGroundY === 'function') ? getRiverbankGroundY(chCenterX) : groundY;
        const targetVisuals = ch._cachedVisuals || { ...DEFAULT_VISUALS, ...(ch.visuals || {}), ...(ch.customVisuals || {}) };

        if (ch.currentWeapon) {
          spawnDroppedWeapon(chCenterX, chCenterY, normX * 4.5, -5.0, ch.currentWeapon, ch.facing, null, ch);
        }

        if (!ch.isZombie || !ch.isCrawling) {
          ch.dismembered = { armFront: false, armBack: false, legFront: false, legBack: false };
        } else {
          ch.dismembered = ch.dismembered || { armFront: false, armBack: false, legFront: true, legBack: false };
          ch.dismembered.legFront = true;
        }

        const lethalKineticCtx = {
          weaponType: weaponKind,
          originX: expX,
          originY: expY,
          dirX: normX,
          dirY: normY,
          rocketVx,
          rocketVy,
          force: 0.95 + factor * 1.15,
          isAirborne: wasAirborne,
          victimVx: prevVictimVx,
          victimVy: prevVictimVy,
          isLethal: true,
          facing: ch.facing,
          visuals: targetVisuals
        };

        if (isRpgOrMortar || dist <= radius * 0.62) {
          ch.isGibbed = true;
          ch.bleedTimer = 0;
          ch.neckFountainTimer = 0;
          ch.bleeding = false;
          ch.bleedRate = 0;
          ch.ragdoll = null;
          spawnBodyGibs(chCenterX, chCenterY, ch.facing, targetVisuals, lethalKineticCtx);
          spawnHeadGib(chCenterX, chCenterY - 10, normX * (isRpgOrMortar ? 11.5 : 7.5), wasAirborne ? normY * 9.5 : -10.0, ch.facing, targetVisuals);
        } else {
          ch.isGibbed = false;
          spawnKineticGoreBurst(chCenterX, chCenterY, { ...lethalKineticCtx, spawnGibs: false });
          if (dist <= radius * 0.78) {
            if (Math.random() < 0.5) {
              ch.hasHead = false;
              ch.decapitated = true;
              ch.neckFountainTimer = 65;
              spawnHeadGib(chCenterX, chCenterY - 10, normX * 6.5, wasAirborne ? normY * 6.0 : -7.2, ch.facing, targetVisuals);
              spawnBloodFountain(chCenterX, chCenterY + 14, ch.facing, 6);
            } else {
              if (!ch.isZombie) {
                ch.dismembered.legFront = true;
              }
              spawnLimbGib('leg', chCenterX, chCenterY + 20, normX * 6.5, wasAirborne ? normY * 6.0 : -6.5, ch.facing, targetVisuals);
              spawnBloodFountain(chCenterX, chCenterY + 45, ch.facing, 5);
            }
          } else {
            if (!ch.isZombie) {
              ch.dismembered.armFront = true;
            }
            spawnLimbGib('arm', chCenterX, chCenterY - 10, normX * 6.0, wasAirborne ? normY * 5.5 : -6.0, ch.facing, targetVisuals);
            spawnBloodFountain(chCenterX, chCenterY + 16, ch.facing, 5);
          }
        }

        if (ch.isZombie) {
          ch.dismembered.legFront = false;
          ch.dismembered.legBack = false;
          ch.dismembered.armFront = false;
          if (ch.isGibbed || ch.decapitated) {
            ch.hasHead = false;
            ch.decapitated = true;
            ch.severedHead = null;
            ch.reviveTimer = 0;
            triggerCombatFeedBanner('KILL', '[DEKAPITACJA] ZOMBIE ROZSZARPANY WYBUCHEM!');
          } else {
            ch.hasHead = true;
            ch.decapitated = false;
            ch.severedHead = null;
            ch.reviveTimer = 4.0;
            ch.downedHp = 60;
            ch.riseTimer = 0;
            triggerCombatFeedBanner('KILL', '[POWALENIE] ZOMBIE POWALONY FAL\u0104 WYBUCHU! WSTANIE ZA 4s!');
          }
        }

        const expImpX = Math.max(-18, Math.min(18, normX * impulse * 1.0));
        const expImpY = Math.max(-6.5, Math.min(10, normY * impulse * 0.75 - 1.5));
        ch.deathImpulse = { vx: expImpX, vy: expImpY };
        if (ch.isZombie) {
          ch.vx = expImpX;
          ch.vy = expImpY;
          ch.knockbackVx = expImpX * 0.85;
          ch.onGround = false;
        }
        triggerHitstop(2);
      }
    }
  }

  // 2. Obrazenia i impuls kinetyczny dla wybuchowych/toksycznych beczek
  const activeHazBarrels = (typeof window !== 'undefined' && Array.isArray(window.hazardsBarrels))
    ? window.hazardsBarrels
    : [];
  for (let bi = 0; bi < activeHazBarrels.length; bi++) {
    const bar = activeHazBarrels[bi];
    if (!bar || bar.isDead) continue;
    const barMidX = bar.x + bar.w * 0.5;
    const barMidY = bar.y + bar.h * 0.5;
    const barDist = Math.hypot(barMidX - expX, barMidY - expY);
    if (barDist <= radius) {
      const factor = Math.max(0.2, 1.0 - (barDist / radius));
      const expDmg = Math.round(150 * factor);
      const push = factor * 14.0;
      const bNormX = barDist > 0.001 ? (barMidX - expX) / barDist : (Math.random() - 0.5);
      const bNormY = barDist > 0.001 ? (barMidY - expY) / barDist : -0.7;
      bar.vx += bNormX * push;
      bar.vy += bNormY * push - 2.5;
      bar.onGround = false;
      if (typeof window.damageBarrel === 'function') {
        window.damageBarrel(bar, expDmg, shooter, bNormX * push, bNormY * push);
      } else {
        bar.hp -= expDmg;
        if (bar.hp <= 0 && bar.fuseTimer <= 0) bar.fuseTimer = 0.07;
      }
    }
  }

  // 3. FIZYCZNE NISZCZENIE PLATFORM I WYCINKA PODLOZA
  const isA1Explosion = (activeArena?.id === 'arena-1' || activeArenaId === 'ARENA_1' || activeArenaId === 'arena-1' || activeArenaId === 'HALLELUJAH_MOUNTAINS');
  const isA4Explosion = (activeArena?.id === 'arena-4' || activeArenaId === 'ARENA_4' || activeArenaId === 'arena-4' || activeArenaId === 'OBSIDIAN_CALDERA' || activeArenaId === 'CALDERA' || activeArenaId === 'OBSIDIAN' || activeArenaId === 'KRATER' || activeArenaId === 'OIL_RIG' || activeArenaId === 'PLATFORMA_MORSKA');
  const isA3Explosion = (activeArena?.id === 'arena-3' || activeArenaId === 'ARENA_3' || activeArenaId === 'arena-3' || activeArenaId === 'ARENA_FOUNDRY');
  const isA2Explosion = (activeArena?.id === 'arena-2' || activeArenaId === 'ARENA_2' || activeArenaId === 'arena-2' || activeArenaId === 'ARENA_2_PANDORA' || activeArenaId === 'ARENA_2_SECTOR_X');
  if (isA1Explosion) {
    // Arena 1 obsluguje zniszczenia oslon przez activeArena.onExplosion
  } else if (isA4Explosion) {
    if (expY >= 1360) {
      if (typeof window.spawnMagmaSplash === 'function' || typeof window.spawnOceanSplash === 'function') {
        const splashFn = window.spawnMagmaSplash || window.spawnOceanSplash;
        splashFn(expX, 1380, 36, true);
      }
    }
  } else if (isA3Explosion) {
    if (expY >= 1290 && expX >= 1620 && expX <= 2780) {
      if (typeof window.spawnArena3WaterSplash === 'function') {
        window.spawnArena3WaterSplash(expX, 1305, 36, true);
      }
    }
  } else if (isA2Explosion) {
    const acidY = (activeArena?.acidSurge && typeof activeArena.acidSurge.currentY === 'number')
      ? activeArena.acidSurge.currentY
      : (activeArena?.hazardZoneY ?? 2160);
    if (expY >= acidY - 30) {
      if (typeof window !== 'undefined' && typeof window.createAcidSplash === 'function') {
        window.createAcidSplash(expX, acidY);
      }
      if (typeof window !== 'undefined' && typeof window.spawnAcidSmoke === 'function') {
        window.spawnAcidSmoke(expX, acidY);
      }
    }
  } else {
    const targetPlatforms = platforms || ARENA_PLATFORMS;
    const terrainRadius = 90;
    if (Array.isArray(targetPlatforms)) {
      destroyPlatformSegments(targetPlatforms, expX, expY, terrainRadius, groundY);
    }
    if (typeof carveGroundHole === 'function') {
      carveGroundHole(expX, expY, terrainRadius);
    }
  }

  // 4. Niszczenie postawionych przeszkod w zasiegu wybuchu
  const targetObs = customObs || customObstacles;
  if (Array.isArray(targetObs)) {
    for (let i = targetObs.length - 1; i >= 0; i--) {
      const obs = targetObs[i];
      if (!obs) continue;
      const topY = obs.y !== undefined ? obs.y : (groundY - obs.relY);
      const obsCenterX = obs.x + (obs.w || 30) / 2;
      const obsCenterY = topY + (obs.h || 30) / 2;
      const obsDist = Math.hypot(obsCenterX - expX, obsCenterY - expY);

      if (obsDist <= radius * 0.95) {
        if (obs.type === 'tech_container' || obs.type === 'rotary_unit' || obs.type === 'supplies_crate' || obs.type === 'vulcan_container' || obs.type === 'obsidian_boulder' || obs.type === 'seismic_crate') {
          spawnConcreteDebris(obsCenterX, obsCenterY, 10);
          if (typeof spawnObstacleSparks === 'function') {
            spawnObstacleSparks(obsCenterX, obsCenterY, 8);
          }
        } else {
          spawnConcreteDebris(obsCenterX, obsCenterY, 8);
        }
        targetObs.splice(i, 1);
        const idx = obstacles.indexOf(obs);
        if (idx !== -1) obstacles.splice(idx, 1);
      }
    }
  }

  // 5. Dynamiczny efekt wybuchu HE
  spawnJuiceExplosion(expX, expY);
  spawnShrapnelStreak(expX, expY, 14);
  spawnPowderSmoke(expX, expY, 8);
  spawnDustCloud(expX, expY, 10);

  // 6. Krotkotrwaly blysk, fala uderzeniowa, odlamki, ciemny dym i swiatlo
  const groundProbe = (typeof findBloodSegmentHit === 'function')
    ? findBloodSegmentHit(expX, expY - 4, expX, expY + 34, groundY, platforms || ARENA_PLATFORMS, customObs || customObstacles)
    : null;
  const isGroundedExplosion = !!groundProbe;
  spawnExplosionEffect(expX, expY, radius, { sourceWeapon, isGrounded: isGroundedExplosion });

  const isMortar = (sourceWeapon === 'MORTAR');
  const isRpg = (sourceWeapon === 'RPG7');
  const lightR = isMortar ? 540 : (isRpg ? 480 : 400);

  addDynamicLight({
    x: expX,
    y: expY,
    radius: lightR,
    color: '#ff9922',
    intensity: 1.0,
    duration: isMortar ? 0.45 : (isRpg ? 0.40 : 0.35),
    expand: true
  });

  // 7. Kamera shake skalowany odlegloscia od epicentrum (RPG wyraznie mocniejszy niz granat)
  const baseShake = isMortar ? 21 : (isRpg ? 20 : 12);
  let effShake = baseShake;
  if (typeof camera !== 'undefined' && camera && typeof camera.x === 'number' && typeof camera.y === 'number') {
    const camCX = camera.x + (camera.viewWidth || 1280) * 0.5;
    const camCY = camera.y + (camera.viewHeight || 720) * 0.5;
    const camDist = Math.hypot(expX - camCX, expY - camCY);
    const atten = camDist <= 420 ? 1.0 : Math.max(0, 1 - (camDist - 420) / 920);
    effShake = baseShake * atten;
  }
  if (effShake > 0.35) {
    if (typeof camera !== 'undefined' && camera) {
      camera.shake = Math.max(camera.shake || 0, effShake);
      if (typeof camera.shakeImpulse === 'function') {
        camera.shakeImpulse(effShake, 0.16);
      }
    } else if (typeof shakeImpulse === 'function') {
      shakeImpulse(effShake, 0.16);
    } else {
      triggerScreenShake(effShake);
    }
  }
}

/**
 * Logika ciecia / podzialu platform AABB przy wybuchu
 */
export function destroyPlatformSegments(platforms, expX, expY, radius = 90, groundY) {
  const newPlatsToAdd = [];

  for (let i = platforms.length - 1; i >= 0; i--) {
    const plat = platforms[i];
    if (!plat || plat.isCanyonTerrain || plat.solid || plat.indestructible || plat.isSlope || plat.isPlatform === true) continue;

    const platTopY = (plat.y !== undefined) ? plat.y : (groundY - (plat.relY || 0));
    const platThick = plat.thickness || 22;
    const platBottomY = platTopY + platThick;
    const platLeft = plat.x;
    const platRight = plat.x + plat.w;

    const nearestY = Math.max(platTopY, Math.min(expY, platBottomY));
    const nearestX = Math.max(platLeft, Math.min(expX, platRight));
    const distToPlat = Math.hypot(expX - nearestX, expY - nearestY);

    if (distToPlat > radius) {
      continue;
    }

    const holeLeft = expX - radius * 0.85;
    const holeRight = expX + radius * 0.85;

    const cutStart = Math.max(platLeft, holeLeft);
    const cutEnd = Math.min(platRight, holeRight);
    const destroyedWidth = cutEnd - cutStart;

    if (destroyedWidth > 5) {
      removeBloodDecalsInArea(cutStart - 4, platTopY - 10, destroyedWidth + 8, platThick + 20);
      const numCells = Math.min(5, Math.max(1, Math.round(destroyedWidth / 28)));
      for (let k = 0; k < numCells; k++) {
        const cellCenterX = cutStart + (k + 0.5) * (destroyedWidth / numCells);
        const cellCenterY = platTopY + platThick / 2;

        const cDx = cellCenterX - expX;
        const cDy = cellCenterY - expY;
        const cDist = Math.hypot(cDx, cDy) || 1;
        const normX = cDx / cDist;
        const normY = cDy / cDist;
        const speed = 160 + Math.random() * 180;
        const outwardVx = normX * speed;
        const outwardVy = normY * speed - 50;

        spawnConcreteDebris(cellCenterX, cellCenterY, Math.floor(Math.random() * 2 + 2), outwardVx, outwardVy);
      }
    }

    if (holeLeft <= platLeft && holeRight >= platRight) {
      plat.isDestroyed = true;
      removeBloodDecalsOnPlatform(plat);
      platforms.splice(i, 1);
      continue;
    }

    if (holeLeft <= platLeft && holeRight < platRight) {
      const remainingWidth = platRight - holeRight;
      if (remainingWidth >= 20) {
        plat.x = holeRight;
        plat.w = remainingWidth;
        plat.scorchLeft = true;
        plat.scorchMark = true;
      } else {
        platforms.splice(i, 1);
      }
      continue;
    }

    if (holeLeft > platLeft && holeRight >= platRight) {
      const remainingWidth = holeLeft - platLeft;
      if (remainingWidth >= 20) {
        plat.w = remainingWidth;
        plat.scorchRight = true;
        plat.scorchMark = true;
      } else {
        platforms.splice(i, 1);
      }
      continue;
    }

    if (holeLeft > platLeft && holeRight < platRight) {
      const leftW = holeLeft - platLeft;
      const rightW = platRight - holeRight;

      if (leftW >= 20 && rightW >= 20) {
        plat.w = leftW;
        plat.scorchRight = true;
        plat.scorchMark = true;

        const rightPlat = {
          ...JSON.parse(JSON.stringify(plat)),
          id: plat.id + '_split_' + Date.now() + '_' + Math.floor(Math.random() * 100),
          x: holeRight,
          w: rightW,
          scorchLeft: true,
          scorchRight: false,
          scorchMark: true
        };
        newPlatsToAdd.push(rightPlat);
      } else if (leftW >= 20) {
        plat.w = leftW;
        plat.scorchRight = true;
        plat.scorchMark = true;
      } else if (rightW >= 20) {
        plat.x = holeRight;
        plat.w = rightW;
        plat.scorchLeft = true;
        plat.scorchMark = true;
      } else {
        platforms.splice(i, 1);
      }
    }
  }

  if (newPlatsToAdd.length > 0) {
    platforms.push(...newPlatsToAdd);
  }
}
