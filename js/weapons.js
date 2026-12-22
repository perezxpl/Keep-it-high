// =========================================================================
// WEAPONS.JS - SYSTEM BRONI, BALISTYKI I KINEMATYKI STRZELECKIEJ (SOLDAT STYLE)
// Obsługa stref trafień, odrzutu celu oraz rozrywania kończyn (Dismemberment)
// =========================================================================

import {
  triggerScreenShake, GROUND_Y, triggerHitstop,
  spawnHeadGib, spawnLimbGib, spawnBloodSpurt, spawnBloodFountain, spawnBloodDrip, spawnDroppedWeapon,
  spawnKnockedHelmet, spawnVestShreds, spawnGroundPuff, distToSegment, spawnJetpackSparks,
  bodyGibs
} from './world.js';
import { DEFAULT_VISUALS } from './player/hair.js';
import { applyWeaponBodyRecoil, applyHitReaction } from './player/feedback.js';
import { checkRayObstacleCollision, obstacles, registerHitSparkCallback, ARENA_PLATFORMS, customObstacles, GROUND_BARRICADES, activeArenaId } from './obstacles.js';
import { WEAPON_CONFIG } from './config.js';
import { getActiveArena } from './arenas/index.js';
import { deathmatchState, deathmatchConfig, isDeathmatchFFA } from './deathmatch/index.js';
import {
  spawnBulletCasing,
  spawnRevolverEjectCasings,
  spawnSawedOffEjectCasings,
  spawnDroppedMagazine,
  updateBulletCasings,
  drawBulletCasings,
  clearBulletCasings,
  bulletCasings,
  spawnHeavySmokePuff,
  spawnShrapnelStreak,
  spawnRicochetSparks
} from './particles.js';
import { spawnRpgRocket } from './weapons/rocket.js';
import { spawnFlamethrowerStream, spawnSurfaceFire, updateFlamethrower } from './weapons/flamethrower.js';
import { resolveEntityCosmetics } from './player/renderer/legendaryCosmetics.js';
import { computeMuzzleOcclusion, registerOcclusionSources } from './weapons/muzzleOcclusion.js';
registerOcclusionSources({
  getArenaPlatforms: () => ARENA_PLATFORMS,
  getObstacles: () => obstacles,
  getCustomObstacles: () => customObstacles,
  getGroundBarricades: () => GROUND_BARRICADES,
  getActiveArenaId: () => activeArenaId
});
const _shotOcclusion = { blocked: false, pullback: 0, tuckAngle: 0, safeX: 0, safeY: 0, hitX: 0, hitY: 0, nx: 0, ny: 0, hitDist: 0, barrelLen: 0, originX: 0, originY: 0 };
import { playSound, playWeaponFireSound } from './audio/index.js';
import { addDynamicLight, LIGHT_PRESETS } from './lighting/index.js';
import { updateBulletVisuals, spawnImpactVisuals, spawnBarrelSmoke, triggerWeaponBarrelSmoke } from './weapons/bulletRenderer.js';
import {
  getArmorRicochetChance,
  deflectBulletOffArmor,
  spawnArmorRicochetEffects,
  resolveHelmetImpact,
  resolveTorsoVestImpact
} from './weapons/armorBallistics.js';
import { isEnforcerPoiseActive } from './classes/enforcer.js';
import { triggerCombatFeedBanner } from './ui/combatFeed.js';

export {
  spawnBulletCasing,
  spawnRevolverEjectCasings,
  spawnSawedOffEjectCasings,
  spawnDroppedMagazine,
  updateBulletCasings,
  drawBulletCasings,
  clearBulletCasings,
  bulletCasings
};

import {
  WEAPONS,
  MELEE_CONFIGS,
  KNIFE_COMBO_MOVES,
  MACHETE_COMBO_MOVES,
  bullets,
  bulletParticles,
  spawnBulletSparks,
  spawnHitSparks,
  getShooterShoulderPos,
  getWeaponHoldTransform,
  getMuzzlePosition,
  getWeaponAmmo,
  reloadWeapon,
  cancelReload
} from './weapons/transform.js';
import {
  drawBullets,
  drawBarrelSmoke,
  drawSniperLaserSight,
  drawHeldWeapon,
  drawMeleeSlashTrail,
  drawBurningEffects
} from './weapons/renderer.js';

registerHitSparkCallback(spawnHitSparks);

export {
  WEAPONS,
  MELEE_CONFIGS,
  KNIFE_COMBO_MOVES,
  MACHETE_COMBO_MOVES,
  bullets,
  bulletParticles,
  spawnBulletSparks,
  spawnHitSparks,
  getShooterShoulderPos,
  getWeaponHoldTransform,
  getMuzzlePosition,
  getWeaponAmmo,
  reloadWeapon,
  cancelReload,
  drawBullets,
  drawBarrelSmoke,
  drawSniperLaserSight,
  drawHeldWeapon,
  drawMeleeSlashTrail,
  drawBurningEffects
};

function getCharVisuals(ch) {
  if (!ch) return DEFAULT_VISUALS;
  if (ch._cachedVisuals) return ch._cachedVisuals;
  if (ch.customVisuals) return { ...DEFAULT_VISUALS, ...ch.customVisuals };
  if (ch.visuals) return { ...DEFAULT_VISUALS, ...ch.visuals };
  return DEFAULT_VISUALS;
}

export function startMeleeAttack(shooter, weapon, overrideAngle) {
  if (!shooter || !weapon || shooter.isDead || shooter.staggerTimer > 0) return;
  if (!shooter.isRemote) {
    if (shooter.meleeNeedRelease) return;
    if (shooter.shootCooldown > 0) return;
    if (shooter.meleeState && shooter.meleeState.phase !== 'RECOVERY') return;
  }
  if (weapon.id === 'AXE' && shooter.axeThrown) return;
  const baseCfg = MELEE_CONFIGS[weapon.id] || MELEE_CONFIGS.KNIFE;
  const facing = (shooter && typeof shooter.facing === 'number') ? shooter.facing : 1;
  const isNonThrowableMelee = (weapon.id === 'KNIFE' || weapon.id === 'MACHETE');
  const aimAngle = isNonThrowableMelee
    ? 0 // Broń biała niemiotana ma stałe celowanie przed siebie w osi poziomej
    : (overrideAngle !== undefined ? overrideAngle : (typeof shooter.aimAngle === 'number' ? shooter.aimAngle : 0));

  let comboStep = 0;
  let cfg = baseCfg;

  if (weapon.id === 'KNIFE') {
    // Sekwencja 3 uderzeń nożem (Combo Chain 1 -> 2 -> 3)
    if ((shooter.knifeComboTimer || 0) > 0 && typeof shooter.knifeComboStep === 'number') {
      comboStep = (shooter.knifeComboStep + 1) % 3;
    } else {
      comboStep = 0;
    }
    shooter.knifeComboStep = comboStep;
    cfg = (KNIFE_COMBO_MOVES && KNIFE_COMBO_MOVES[comboStep]) ? KNIFE_COMBO_MOVES[comboStep] : baseCfg;
    if (comboStep >= 2) {
      shooter.knifeComboStep = null;
      shooter.knifeComboTimer = 0;
      shooter.meleeNeedRelease = true;
    } else {
      shooter.knifeComboTimer = cfg.totalFrames + 20;
    }
  } else if (weapon.id === 'MACHETE') {
    // Sekwencja 2 potężnych, zamaszystych cięć maczetą kukri (Machete 2-Hit Continuous Cleave Chain)
    if ((shooter.macheteComboTimer || 0) > 0 && typeof shooter.macheteComboStep === 'number') {
      comboStep = (shooter.macheteComboStep + 1) % 2;
    } else {
      comboStep = 0;
    }
    shooter.macheteComboStep = comboStep;
    cfg = (MACHETE_COMBO_MOVES && MACHETE_COMBO_MOVES[comboStep]) ? MACHETE_COMBO_MOVES[comboStep] : baseCfg;
    if (comboStep >= 1) {
      shooter.macheteComboStep = null;
      shooter.macheteComboTimer = 0;
      shooter.meleeNeedRelease = true;
    } else {
      shooter.macheteComboTimer = cfg.totalFrames + 20;
    }
  } else {
    // Toporek lub ogólna broń biała - pojedynczy cios kończy serię i wymaga zwolnienia przycisku
    shooter.meleeNeedRelease = true;
  }

  shooter.meleeState = {
    weaponId: weapon.id,
    cfg,
    baseCfg,
    comboStep,
    timer: 0,
    phase: 'WINDUP',
    aimAngle,
    hitTargets: new Set(),
    hitObstacles: false
  };

  if (!shooter.isRemote) {
    shooter.shootCooldown = cfg.cooldownFrames || weapon.fireRate || cfg.totalFrames;
  }
  shooter.meleeAttackTimer = cfg.totalFrames;
  shooter.shootPoseTimer = cfg.totalFrames + 8;
  shooter.shootPoseWeight = 1.0;

  playSound('weapon_melee_swing', {
    x: shooter.x + (shooter.w || 24) * 0.5,
    y: shooter.y + (shooter.h || 70) * 0.45
  });

  // Lunge / pchnięcie kinetyczne w kierunku ataku
  if (cfg.type === 'THRUST') {
    const lungeVx = Math.cos(aimAngle) * cfg.lungeForce * facing;
    const lungeVy = Math.sin(aimAngle) * (cfg.lungeForce * 0.4);
    shooter.vx += lungeVx;
    shooter.vy += lungeVy;
  } else if (cfg.type === 'SLASH' || cfg.type === 'BACKHAND' || cfg.type === 'RISING_SLASH' || cfg.type === 'OVERHEAD_CLEAVE' || cfg.type === 'UNDERHAND_CLEAVE') {
    shooter.vx += facing * cfg.lungeForce;
  } else if (cfg.type === 'OVERHEAD_CHOP') {
    shooter.vx += facing * cfg.lungeForce;
    if (!shooter.onGround) {
      shooter.vy += cfg.downwardImpact || 1.8;
    }
  }
}

function dispatchWeaponNetworkDamage(char, payload, isNetConnected, isNetHost, impulse = null) {
  const sendDmg = (typeof window !== 'undefined' && typeof window.sendDamageEvent === 'function')
    ? window.sendDamageEvent
    : null;
  if (!isNetConnected || !sendDmg || !char) return;
  if (char.isRemote) {
    if (impulse) {
      char.lastDamageImpulse = { vx: impulse.vx, vy: impulse.vy };
      if (typeof payload.hitX === 'number' && typeof payload.hitY === 'number') {
        char.lastDamageHitPoint = { x: payload.hitX, y: payload.hitY };
      }
    }
    sendDmg({ target: 'player', targetId: char.peerId || null, ...payload });
  } else if (char.isZombie && !isNetHost) {
    sendDmg({ target: 'zombie', zombieId: char.id, ...payload });
  } else if (char.isBot && !isNetHost) {
    const activeBots = (typeof window.getActiveBots === 'function')
      ? window.getActiveBots()
      : (Array.isArray(window.bots) ? window.bots : []);
    const bIdx = activeBots.indexOf(char);
    if (bIdx !== -1) {
      sendDmg({ target: 'bot', botIdx: bIdx, botId: char.botId || char.id, ...payload });
    }
  }
}

export function executeMeleeAttack(shooter, weapon, overrideAngle) {
  startMeleeAttack(shooter, weapon, overrideAngle);
}

function updateMeleeCollision(shooter, ms) {
  if (!shooter || !ms || ms.phase !== 'ACTIVE') return;
  const isNetConnected = (typeof window !== 'undefined') && Boolean(window.isNetworkActive?.() || window.wsState?.connected || window.networkState?.isConnected);
  const isNetHost = (typeof window !== 'undefined' && typeof window.isMatchHost === 'function')
    ? window.isMatchHost()
    : Boolean(typeof window !== 'undefined' && window.networkState?.isHost);
  if (shooter.isRemote && isNetConnected) return;

  const cfg = ms.cfg || MELEE_CONFIGS[ms.weaponId] || MELEE_CONFIGS.KNIFE;
  const hold = getWeaponHoldTransform(shooter);
  const p1 = hold.bladeHilt;
  const p2 = hold.bladeTip;
  if (!p1 || !p2) return;

  const facing = (shooter && typeof shooter.facing === 'number') ? shooter.facing : 1;

  // 1. Zbieranie kandydatów do trafienia (gracze i boty)
  const candidateTargets = [];
  if (typeof window !== 'undefined') {
    if (typeof window.getActiveBots === 'function') {
      candidateTargets.push(...window.getActiveBots());
    } else if (Array.isArray(window.bots)) {
      candidateTargets.push(...window.bots);
    }
    if (typeof window.getActiveRemotePlayers === 'function') {
      for (const rp of window.getActiveRemotePlayers()) {
        if (rp && rp.active && !rp.isDead && !candidateTargets.includes(rp)) {
          candidateTargets.push(rp);
        }
      }
    } else if (window.remotePlayer && window.remotePlayer.active && !window.remotePlayer.isDead) {
      candidateTargets.push(window.remotePlayer);
    }
    if (window.player && window.player !== shooter && !window.player.isDead) {
      candidateTargets.push(window.player);
    }
    if (typeof window.getActiveZombies === 'function') {
      candidateTargets.push(...window.getActiveZombies());
    }
  }

  const isFFA = (typeof isDeathmatchFFA === 'function' ? isDeathmatchFFA() : false) ||
    (deathmatchState && deathmatchState.mode === 'FFA') ||
    (deathmatchConfig && deathmatchConfig.mode === 'FFA') ||
    (typeof window !== 'undefined' && window.deathmatchState?.mode === 'FFA');

  for (const t of candidateTargets) {
    const isLyingZombie = !!(t.isZombie && t.isDead && t.hasHead && !t.decapitated);
    if (!t || t === shooter) continue;
    if (t.isZombie) {
      if (t.isDead && !isLyingZombie) continue;
      t.spawnProtectionTimer = 0;
    } else {
      if (t.isDead) continue;
      if (t.isBot && !t.active) continue;
    }
    if (!isFFA && !t.isZombie && shooter.team && t.team && shooter.team === t.team) continue;
    if (ms.hitTargets.has(t)) continue;

    const tx = t.x + (t.w || 24) * 0.5;
    let headX, headY, torsoX, torsoY, legsX, legsY;

    if (t.isProne || (t.isZombie && t.isDead)) {
      const tFacing = t.facing || 1;
      const feetY = t.y + (t.h || 70);
      headX = tx + tFacing * 18;
      headY = feetY - 6;
      torsoX = tx;
      torsoY = feetY - 8;
      legsX = tx - tFacing * 18;
      legsY = feetY - 6;
    } else {
      headX = tx;
      headY = t.y + 12;
      torsoX = tx;
      torsoY = t.y + 36;
      legsX = tx;
      legsY = t.y + 56;
    }

    const dHead = distPointToSegment(headX, headY, p1.x, p1.y, p2.x, p2.y);
    const dTorso = distPointToSegment(torsoX, torsoY, p1.x, p1.y, p2.x, p2.y);
    const dLegs = distPointToSegment(legsX, legsY, p1.x, p1.y, p2.x, p2.y);

    const hitRadius = (cfg.width || 24) * 0.5;
    const headHit = dHead <= 13 + hitRadius;
    const torsoHit = dTorso <= 18 + hitRadius;
    const legsHit = dLegs <= 16 + hitRadius;

    if (headHit || torsoHit || legsHit) {
      let isHeadshot = false;
      let isLegshot = false;
      let hitX = torsoX;
      let hitY = torsoY;

      if (headHit && (dHead <= dTorso && dHead <= dLegs)) {
        isHeadshot = true;
        hitX = headX;
        hitY = headY;
      } else if (legsHit && (dLegs < dTorso)) {
        isLegshot = true;
        hitX = legsX;
        hitY = legsY;
      }

      const isBackstab = (t.facing === facing);
      let dmg = cfg.damage;
      if (isBackstab) dmg = Math.round(dmg * (cfg.backstabMultiplier || 1.5));
      if (isHeadshot) dmg = Math.round(dmg * 1.35);

      triggerHitstop(cfg.hitstopFrames || 3);
      triggerScreenShake(isBackstab ? (cfg.screenShake * 1.4) : cfg.screenShake);

      if (ms.weaponId === 'KNIFE') {
        if (cfg.type === 'BACKHAND') {
          spawnBloodSpurt(hitX, hitY, facing, -0.5, 18, 1.5);
        } else if (cfg.type === 'THRUST') {
          spawnBloodSpurt(hitX, hitY, facing, -0.2, isBackstab ? 25 : 14, 1.5);
        } else {
          spawnBloodSpurt(hitX, hitY, facing, -0.3, 20, 1.5);
        }
      } else if (ms.weaponId === 'MACHETE') {
        if (cfg.type === 'UNDERHAND_CLEAVE' || cfg.type === 'RISING_SLASH') {
          spawnBloodSpurt(hitX, hitY, facing, -0.7, 24, 1.7);
        } else if (cfg.type === 'OVERHEAD_CLEAVE' || cfg.type === 'OVERHEAD_CHOP') {
          spawnBloodSpurt(hitX, hitY, facing, 0.4, 28, 1.9);
        } else {
          spawnBloodSpurt(hitX, hitY, facing, -0.4, 22, 1.6);
        }
      } else if (cfg.type === 'SLASH') {
        spawnBloodSpurt(hitX, hitY, facing, -0.4, 20, 1.6);
      } else {
        spawnBloodSpurt(hitX, hitY, facing, 0.25, 25, 1.8);
      }

      const armorMeleeRes = resolveTorsoVestImpact({
        target: t,
        totalDamage: dmg,
        isHeadshot,
        isTorsoShot: !isHeadshot && !isLegshot,
        hitPtX: hitX,
        hitPtY: hitY,
        vx: facing * 3,
        vy: -2
      });
      dmg = armorMeleeRes.totalDamage;

      t.hp = Math.max(0, (t.hp !== undefined ? t.hp : 100) - dmg);
      if (!t.isDead && t.hp > 0) applyHitReaction(t, { damage: dmg, dirX: facing, isArmorHit: !!(armorMeleeRes?.vestAbsorbed), isHeadshot });
      t.lastAttacker = shooter;
      t.lastAttackerTimer = 240;
      t.vx += facing * (cfg.bodyPush || 4.0);
      if (t.isZombie && !t.isDead) {
        t.knockbackVx = (t.knockbackVx || 0) + facing * ((cfg.bodyPush || 4.0) * 1.5);
        t.hitStunTimer = 0.35;
        t.onGround = false;
      }
      playSound(isHeadshot ? 'hit_headshot' : 'weapon_melee_hit', { x: hitX, y: hitY });

      if (cfg.type === 'OVERHEAD_CHOP') {
        t.vy += 3.5;
      }
      if (cfg.staggerDuration) {
        t.staggerTimer = Math.max(t.staggerTimer || 0, cfg.staggerDuration);
      }

      // Dobicie lub cios w leżącego zombie bronią białą
      if (t.isZombie && t.isDead && isLyingZombie) {
        if (isHeadshot || ms.weaponId === 'MACHETE') {
          t.hasHead = false;
          t.decapitated = true;
          t.severedHead = null;
          t.reviveTimer = 0;
          t.neckFountainTimer = 85;
          const targetVisuals = getCharVisuals(t);
          spawnHeadGib(t.x + (t.w || 24) * 0.5, t.y + (t.h || 70) - 10, facing * 6.0, -7.0, t.facing, targetVisuals);
          spawnBloodFountain(t.x + (t.w || 24) * 0.5, t.y + (t.h || 70) - 6, t.facing, 6);
          triggerScreenShake(20);
          triggerCombatFeedBanner('KILL', '[DEKAPITACJA] ZOMBIE ŚCIĘTY BRONIĄ BIAŁĄ!');
          if (typeof window !== 'undefined') {
            if (typeof window.recordKill === 'function' && shooter === window.player) {
              window.recordKill(t);
            }
            if (typeof window.registerKillstreakKill === 'function' && shooter === window.player) {
              window.registerKillstreakKill();
            }
          }
        } else {
          t.reviveTimer = Math.max(t.reviveTimer, 3.5);
          spawnBloodSpurt(hitX, hitY, facing, -0.4, 16, 1.2);
        }
      }

      if (t.hp <= 0 && !t.isDead) {
        t.isDead = true;
        t.killer = shooter;
        t.killerBulletId = null;
        t.killedByHeadshot = false;
        t.respawnTimer = 180;
        t.corpseAngle = 0;
        t.corpseRotVel = 0;
        t.bleedTimer = 90;
        if (shooter) {
          shooter.meleeBloodTimer = 420;
        }
        const targetVisuals = getCharVisuals(t);

        if (t.currentWeapon) {
          spawnDroppedWeapon(t.x + (t.w || 24) * 0.5, t.y + 28, facing * 3.5, -4.5, t.currentWeapon, t.facing, null, t);
        }

        t.dismembered = {
          armFront: false,
          armBack: false,
          legFront: false,
          legBack: false
        };

        if (ms.weaponId === 'MACHETE') {
          // MACZETA: Czyste odcięcie głowy, ręki lub nogi w zależności od rodzaju ciosu
          if (cfg.name === 'OVERHEAD_CLEAVE' || cfg.name === 'EXECUTION_CHOP' || cfg.type === 'OVERHEAD_CHOP' || isHeadshot) {
            t.hasHead = false;
            t.decapitated = true;
            t.neckFountainTimer = 85;
            spawnHeadGib(t.x + (t.w || 24) * 0.5, t.y + 2, facing * 6.5, -7.5, t.facing, targetVisuals);
            spawnBloodFountain(t.x + (t.w || 24) * 0.5, t.y + 14, t.facing, 7);
            triggerScreenShake(20);
          } else if (cfg.name === 'UNDERHAND_CLEAVE' || cfg.name === 'RISING_SLASH' || isLegshot || hitY >= t.y + 44) {
            if (!t.isZombie) {
              t.dismembered.legFront = true;
              spawnLimbGib('leg', hitX, hitY, facing * 5.5, -6.0, t.facing, targetVisuals);
            } else {
              t.dismembered.legFront = true;
              t.isCrawling = true;
              t.h = 26;
              spawnLimbGib('leg', hitX, hitY, facing * 5.5, -6.0, t.facing, targetVisuals);
            }
            spawnBloodFountain(t.x + (t.w || 24) * 0.5, t.y + 45, t.facing, 6);
            triggerScreenShake(16);
          } else if (isHeadshot || isBackstab || hitY <= t.y + 22) {
            t.hasHead = false;
            t.decapitated = true;
            t.neckFountainTimer = 75;
            spawnHeadGib(t.x + (t.w || 24) * 0.5, t.y + 4, facing * 5.8, -6.8, t.facing, targetVisuals);
            spawnBloodFountain(t.x + (t.w || 24) * 0.5, t.y + 14, t.facing, 6);
            triggerScreenShake(18);
          } else {
            if (!t.isZombie) {
              t.dismembered.armFront = true;
              spawnLimbGib('arm', hitX, hitY, facing * 5.2, -5.2, t.facing, targetVisuals);
            }
            spawnBloodFountain(t.x + (t.w || 24) * 0.5, t.y + 16, t.facing, 6);
            triggerScreenShake(16);
          }
        } else if (ms.weaponId === 'AXE') {
          // TOPOREK: Druzgocące uderzenie rąbano-obuchowe bez rozczłonkowania (Ciało w całości, tępy uraz)
          t.hasHead = true;
          t.decapitated = false;
          t.neckFountainTimer = 0;
          t.deathHitPoint = { x: hitX, y: hitY };
          t.deathImpulse = {
            vx: facing * 6.5,
            vy: (isHeadshot || hitY <= t.y + 24) ? 2.5 : 1.2
          };
          t.bleedTimer = 90;
          spawnBloodSpurt(hitX, hitY, facing * 4.5, -2.2, isHeadshot ? 28 : 18, 1.3);
          spawnBloodDrip(hitX, hitY, facing * 2.0, -1.0, 8);
          triggerScreenShake(18);
          triggerHitstop(5);
        } else if (ms.weaponId === 'KNIFE') {
          // NÓŻ: Cicha eliminacja / poderżnięcie gardła lub kłuta tętnicza
          if (isBackstab || isHeadshot || hitY <= t.y + 22) {
            t.neckFountainTimer = 75;
            spawnBloodFountain(t.x + (t.w || 24) * 0.5, t.y + 14, t.facing, 7);
            spawnBloodSpurt(hitX, hitY, facing, -0.3, 30, 2.0);
          }
        }

        if (t.isZombie) {
          t.vx = (t.deathImpulse?.vx || facing * 5.5);
          t.vy = -2.2;
          t.onGround = false;
          if (t.decapitated || isHeadshot) {
            t.hasHead = false;
            t.decapitated = true;
            t.severedHead = null;
            t.reviveTimer = 0;
            triggerCombatFeedBanner('KILL', '[DEKAPITACJA] ZOMBIE ŚCIĘTY BRONIĄ BIAŁĄ!');
          } else {
            t.hasHead = true;
            t.decapitated = false;
            t.severedHead = null;
            t.reviveTimer = 4.0;
            triggerCombatFeedBanner('KILL', '[POWALENIE] ZOMBIE POWALONY! WSTANIE ZA 4s!');
          }
        }

        if (typeof window !== 'undefined' && t.isZombie) {
          if (typeof window.recordKill === 'function' && shooter === window.player) {
            window.recordKill(t);
          }
          if (typeof window.registerKillstreakKill === 'function' && shooter === window.player) {
            window.registerKillstreakKill();
          }
        }
      }

      const meleeImpVx = Math.round(facing * 6.5 * 100) / 100;
      const meleeImpVy = (isHeadshot || hitY <= t.y + 24) ? 2.5 : 1.2;
      dispatchWeaponNetworkDamage(t, {
        damage: dmg,
        isHeadshot,
        isTorsoShot: !isHeadshot && !isLegshot,
        hitX,
        hitY,
        impVx: meleeImpVx,
        impVy: meleeImpVy,
        weaponId: ms.weaponId
      }, isNetConnected, isNetHost, { vx: meleeImpVx, vy: meleeImpVy });

      ms.hitTargets.add(t);
      if (!cfg.cleave) {
        break;
      }
    }
  }

  // 2. Kolizja broni białej z beczkami (Melee attack on hazard barrels)
  const meleeBarrels = (typeof window !== 'undefined' && Array.isArray(window.hazardsBarrels))
    ? window.hazardsBarrels
    : [];
  for (let bi = 0; bi < meleeBarrels.length; bi++) {
    const bar = meleeBarrels[bi];
    if (!bar || bar.isDead || ms.hitTargets.has(bar)) continue;
    const barMidX = bar.x + bar.w * 0.5;
    const barMidY = bar.y + bar.h * 0.5;
    const dBar = distPointToSegment(barMidX, barMidY, p1.x, p1.y, p2.x, p2.y);
    const hitRadius = (cfg.width || 24) * 0.5;
    if (dBar <= 18 + hitRadius) {
      ms.hitTargets.add(bar);
      const meleeDmg = cfg.damage || 45;
      bar.vx += facing * 4.5;
      bar.vy -= 2.0;
      bar.onGround = false;
      if (typeof window.damageBarrel === 'function') {
        window.damageBarrel(bar, meleeDmg, shooter, facing * 4.5, -2.0);
      } else {
        bar.hp -= meleeDmg;
        if (bar.hp <= 0 && bar.fuseTimer <= 0) bar.fuseTimer = 0.07;
      }
      triggerHitstop(cfg.hitstopFrames || 3);
      triggerScreenShake(cfg.screenShake || 6);
      spawnRicochetSparks(barMidX, barMidY, facing * 3, -1.5, 6);
      playSound('hit_armor', { x: barMidX, y: barMidY });
      if (!cfg.cleave) break;
    }
  }

  // 3. Kolizja z otoczeniem (ziemia / ściany)
  if (!ms.hitObstacles) {
    const groundLevel = shooter.currentGroundY || shooter.groundY || GROUND_Y || 560;
    if (p2.y >= groundLevel - 3) {
      ms.hitObstacles = true;
      playSound('hit_ricochet', { x: p2.x, y: groundLevel });
      if (cfg.type === 'OVERHEAD_CHOP') {
        spawnGroundPuff(p2.x, groundLevel, 14);
        spawnJetpackSparks(p2.x, groundLevel, -facing * 3.5, -3.5, 8);
        triggerScreenShake(7);
      } else {
        spawnJetpackSparks(p2.x, groundLevel, -facing * 2.0, -2.0, 4);
      }
    }
  }

  // 4. Kolizja z niszczalnymi klockami areny (np. klocki wieży w Arenie 5)
  if (!ms.hitArenaBlock && typeof getActiveArena === 'function') {
    const curArena = getActiveArena();
    if (curArena && typeof curArena.onMeleeHit === 'function') {
      const hitBlock = curArena.onMeleeHit(shooter, p1, p2, cfg.width || 24, ms.weaponId, ms.hitTargets);
      if (hitBlock) {
        ms.hitArenaBlock = true;
        triggerHitstop(Math.max(1, (cfg.hitstopFrames || 3) - 1));
      }
    }
  }
}

let _nextBulletId = 1;
let _nextShotBurstId = 1;

export function shootWeapon(shooter, weapon, overrideX, overrideY, overrideAngle) {
  if (!shooter || !weapon || shooter.isDead || shooter.staggerTimer > 0) return false;
  if (shooter.shootCooldown > 0 && !shooter.isRemote) return false;
  if (weapon.isMelee && shooter.meleeNeedRelease && !shooter.isRemote) return false;

  if (weapon.isMelee) {
    startMeleeAttack(shooter, weapon, overrideAngle);
    return true;
  }

  // Weryfikacja rozkręcenia luf dla Miniguna
  if (weapon.id === 'MINIGUN') {
    if (!shooter.isRemote && (shooter.minigunSpin || 0) < 0.72) {
      return false; // Lufy jeszcze się rozkręcają, brak strzału i brak zużycia amunicji
    }
  }

  // Weryfikacja amunicji dla gracza lokalnego
  if (!shooter.isRemote && !shooter.isBot) {
    const ammo = getWeaponAmmo(shooter, weapon);
    if (ammo) {
      // Zablokuj strzał w trakcie przeładowania
      if (ammo.isReloading) {
        return false;
      }
      // Zablokuj strzał, gdy magazynek jest pusty
      if (ammo.currentAmmo <= 0) {
        if (ammo.reserveAmmo > 0) {
          // Automatyczne przeładowanie przy próbie strzału z pustego magazynka
          reloadWeapon(shooter, weapon);
        } else {
          // Brak amunicji w ogóle - "pusty klik"
          shooter.shootCooldown = 12;
          shooter.emptyAmmoAlert = 35;
          playSound('weapon_dry_fire', {
            x: shooter.x + (shooter.w || 24) * 0.5,
            y: shooter.y + (shooter.h || 70) * 0.45
          });
        }
        return false;
      }
      // Zmniejszaj currentAmmo o 1 przy każdym wystrzale
      ammo.currentAmmo--;
    }
  }

  const isCrouch = !!(shooter.isCrouching || shooter.isProne);

  if (weapon.id === 'SHOTGUN' || weapon.id === 'SAWED_OFF') {
    shooter.shootPoseTimer = Math.max(shooter.shootPoseTimer || 0, weapon.id === 'SAWED_OFF' ? 24 : 30);
    shooter.weaponKickback = weapon.kickbackDistance;
    shooter.muzzleRise = (shooter.muzzleRise || 0) + weapon.muzzleRise;
    if (weapon.id === 'SHOTGUN') shooter.pumpTimer = 18;
  } else if (weapon.id === 'SNIPER') {
    shooter.shootPoseTimer = Math.max(shooter.shootPoseTimer || 0, 34);
    shooter.weaponKickback = weapon.kickbackDistance;
    shooter.muzzleRise = Math.min(0.35, (shooter.muzzleRise || 0) + weapon.muzzleRise);
  } else if (weapon.id === 'GLOCK' || weapon.id === 'REVOLVER') {
    shooter.shootPoseTimer = Math.max(shooter.shootPoseTimer || 0, weapon.id === 'REVOLVER' ? 24 : 20);
    shooter.weaponKickback = weapon.kickbackDistance;
    shooter.muzzleRise = Math.min(0.24, (shooter.muzzleRise || 0) + weapon.muzzleRise);
  } else if (weapon.id === 'RPG7') {
    shooter.shootPoseTimer = Math.max(shooter.shootPoseTimer || 0, 36);
    shooter.weaponKickback = weapon.kickbackDistance;
    shooter.muzzleRise = Math.min(0.35, (shooter.muzzleRise || 0) + weapon.muzzleRise);
  } else if (weapon.id === 'MINIGUN') {
    shooter.shootPoseTimer = Math.max(shooter.shootPoseTimer || 0, 16);
    shooter.weaponKickback = weapon.kickbackDistance;
    shooter.muzzleRise = Math.min(0.045, (shooter.muzzleRise || 0) + weapon.muzzleRise);
    shooter.minigunHeat = Math.min(1.0, (shooter.minigunHeat || 0) + 0.024);
    shooter.minigunCoolingDelayTimer = 8;
    if (shooter.isRemote) {
      shooter.minigunSpin = 1.0;
      shooter.minigunBarrelPhase = ((shooter.minigunBarrelPhase || 0) + 0.65) % 4;
      shooter.remoteMinigunFireTimer = 8;
    }
  } else {
    shooter.shootPoseTimer = Math.max(shooter.shootPoseTimer || 0, 26);
    shooter.weaponKickback = weapon.kickbackDistance;
    shooter.muzzleRise = Math.min(0.24, (shooter.muzzleRise || 0) + weapon.muzzleRise);
  }
  shooter.shootPoseWeight = 1.0;

  let muzzleX, muzzleY, theta, shoulderX, shoulderY, checkMuzzleX, checkMuzzleY;
  if (overrideX !== undefined && overrideY !== undefined && overrideAngle !== undefined) {
    muzzleX = overrideX; muzzleY = overrideY; theta = overrideAngle;
    checkMuzzleX = overrideX; checkMuzzleY = overrideY;
    const sh = getShooterShoulderPos(shooter);
    shoulderX = sh.rightShoulderX; shoulderY = sh.rightShoulderY;
  } else {
    const muzzle = getMuzzlePosition(shooter, weapon);
    muzzleX = muzzle.muzzleX; muzzleY = muzzle.muzzleY;
    shoulderX = muzzle.shoulderX; shoulderY = muzzle.shoulderY;
    checkMuzzleX = (typeof muzzle.nominalMuzzleX === 'number') ? muzzle.nominalMuzzleX : muzzleX;
    checkMuzzleY = (typeof muzzle.nominalMuzzleY === 'number') ? muzzle.nominalMuzzleY : muzzleY;
    theta = (typeof muzzle.nominalBarrelAngle === 'number') ? muzzle.nominalBarrelAngle
      : ((typeof muzzle.barrelAngle === 'number') ? muzzle.barrelAngle : Math.atan2(muzzle.aimY - muzzleY, muzzle.aimX - muzzleX));
  }
  applyWeaponBodyRecoil(shooter, weapon, theta);

  const effectiveGroundY = (typeof shooter.groundY === 'number' && shooter.groundY > 0)
    ? shooter.groundY : (typeof GROUND_Y === 'number' && GROUND_Y > 0 ? GROUND_Y : 500);
  computeMuzzleOcclusion(shooter, shoulderX, shoulderY, checkMuzzleX, checkMuzzleY, theta, _shotOcclusion, obstacles);
  if (_shotOcclusion.blocked) {
    const sx = _shotOcclusion.safeX, sy = _shotOcclusion.safeY;
    playWeaponFireSound(weapon.id, sx, sy, { shooter });
    if (weapon.id === 'RPG7' || weapon.isRocket) {
      const rocket = spawnRpgRocket(shooter, sx, sy, theta, weapon);
      const curArena = getActiveArena?.();
      rocket.detonate(effectiveGroundY, curArena?.platforms || ARENA_PLATFORMS, obstacles, null, null);
      if (!shooter.isRemote) shooter.shootCooldown = weapon.fireRate;
      return true;
    }
    if (weapon.id === 'FLAMETHROWER' || weapon.isFlamethrower) {
      shooter._lastFlameMuzzle = { x: sx, y: sy, timer: 6 };
      spawnSurfaceFire(_shotOcclusion.hitX, _shotOcclusion.hitY, _shotOcclusion.nx || 0, _shotOcclusion.ny || -1, shooter, shooter.team);
      if (!shooter.isRemote) shooter.shootCooldown = weapon.fireRate;
      return true;
    }
    spawnImpactVisuals(_shotOcclusion.hitX, _shotOcclusion.hitY, _shotOcclusion.nx, _shotOcclusion.ny, weapon.id);
    if (weapon.pellets > 1) {
      spawnBulletSparks(_shotOcclusion.hitX, _shotOcclusion.hitY, weapon.bulletColor || '#fde047', 4);
    }
    addDynamicLight({
      x: sx, y: sy, radius: LIGHT_PRESETS.MUZZLE_MEDIUM.radius,
      color: LIGHT_PRESETS.MUZZLE_MEDIUM.color, intensity: LIGHT_PRESETS.MUZZLE_MEDIUM.intensity, duration: LIGHT_PRESETS.MUZZLE_MEDIUM.duration
    });
    if (!shooter.isRemote) shooter.shootCooldown = weapon.fireRate;
    shooter.muzzleFlashTimer = weapon.id === 'SNIPER' ? 3 : 2;
    if (weapon.id === 'SNIPER') {
      shooter.vx -= Math.cos(theta) * 4.8; shooter.vy -= Math.sin(theta) * 1.8;
      if (!shooter.isRemote) triggerScreenShake(12);
    } else if (weapon.recoil > 1.2 && !shooter.isRemote) {
      triggerScreenShake(2.5);
    }
    if (weapon.id !== 'REVOLVER') {
      const hold = getWeaponHoldTransform(shooter);
      const breechDist = (weapon.id === 'SHOTGUN' ? 8 : (weapon.id === 'SNIPER' ? 6 : (weapon.id === 'GLOCK' ? 5 : 10)));
      const charFacing = (shooter && typeof shooter.facing === 'number') ? shooter.facing : (hold.charFacing || 1);
      spawnBulletCasing(hold.pivotX + Math.cos(hold.angle) * breechDist * charFacing, hold.pivotY + Math.sin(hold.angle) * breechDist - 1.5, hold.angle, weapon.id, charFacing, shooter.vx || 0, shooter.vy || 0);
    }
    return true;
  }

  if (overrideX === undefined) {
    const isNetConnectedForBot = (typeof window !== 'undefined') && Boolean(window.isNetworkActive?.() || window.wsState?.connected || window.networkState?.isConnected);
    const isNetHostForBot = (typeof window !== 'undefined' && typeof window.isMatchHost === 'function')
      ? window.isMatchHost() : Boolean(typeof window !== 'undefined' && window.networkState?.isHost);
    if (shooter.isBot && !shooter.isRemote && isNetConnectedForBot && isNetHostForBot) {
      if (typeof window.sendBotShootEvent === 'function') {
        const bIdx = (typeof shooter.botIndex === 'number') ? shooter.botIndex : (parseInt(String(shooter.id).replace('bot_', ''), 10) - 1 || 0);
        window.sendBotShootEvent(bIdx, weapon.id, muzzleX, muzzleY, theta);
      }
    }
  }

  playWeaponFireSound(weapon.id, muzzleX, muzzleY, { shooter });

  if (weapon.id === 'RPG7' || weapon.isRocket) {
    spawnRpgRocket(shooter, muzzleX, muzzleY, theta, weapon);

    shooter.muzzleFlashTimer = 3;
    shooter.vx -= Math.cos(theta) * 3.6;
    shooter.vy -= Math.sin(theta) * 1.6;

    addDynamicLight({
      x: muzzleX,
      y: muzzleY,
      radius: LIGHT_PRESETS.MUZZLE_ROCKET.radius,
      color: LIGHT_PRESETS.MUZZLE_ROCKET.color,
      intensity: LIGHT_PRESETS.MUZZLE_ROCKET.intensity,
      duration: LIGHT_PRESETS.MUZZLE_ROCKET.duration
    });
    triggerWeaponBarrelSmoke(shooter, weapon, muzzleX, muzzleY, theta);

    if (!shooter.isRemote) {
      shooter.shootCooldown = weapon.fireRate;
      triggerScreenShake(15);
    }

    // Efekt gazów wstecznych (Backblast Effect):
    const charFacing = (shooter && typeof shooter.facing === 'number') ? shooter.facing : (Math.cos(theta) >= 0 ? 1 : -1);
    const hold = getWeaponHoldTransform(shooter);
    const ventDist = 25;
    const ventX = hold.pivotX - Math.cos(hold.angle) * ventDist * charFacing;
    const ventY = hold.pivotY - Math.sin(hold.angle) * ventDist;
    spawnHeavySmokePuff(ventX, ventY, 4);
    spawnShrapnelStreak(ventX, ventY, 4);
    spawnRicochetSparks(ventX, ventY, -Math.cos(hold.angle) * charFacing, -Math.sin(hold.angle), 4);

    return true;
  }

  if (weapon.id === 'FLAMETHROWER' || weapon.isFlamethrower) {
    spawnFlamethrowerStream(shooter, muzzleX, muzzleY, theta, weapon);

    if (!shooter.isRemote) {
      shooter.shootCooldown = weapon.fireRate;
      if (Math.random() < 0.25) {
        triggerScreenShake(0.8);
      }
    }

    return true;
  }

  const activeSpread = weapon.spread * (isCrouch ? weapon.crouchSpreadMult : 1.0);
  const shotBurstId = _nextShotBurstId++;
  const shooterTracerSkin = shooter ? resolveEntityCosmetics(shooter).tracerSkin : null;

  for (let i = 0; i < weapon.pellets; i++) {
    const dev = (Math.random() * 2 - 1) * activeSpread;
    const angle = theta + dev;
    const speed = weapon.bulletSpeed * (0.96 + Math.random() * 0.08);

    bullets.push({
      bulletId: _nextBulletId++,
      shotBurstId,
      x: muzzleX,
      y: muzzleY,
      prevX: muzzleX,
      prevY: muzzleY,
      originX: muzzleX,
      originY: muzzleY,
      weaponId: weapon.id,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed,
      damage: weapon.damage,
      bodyPush: weapon.bodyPush || (weapon.id === 'SNIPER' ? 0.22 : 0.03),
      ragdollPushMult: weapon.ragdollPushMult || (weapon.id === 'SNIPER' ? 3.5 : 1.0),
      color: weapon.bulletColor,
      tracerSkin: shooterTracerSkin,
      shooter: shooter,
      life: weapon.id === 'SNIPER' ? 95 : 75,
      isSniper: (weapon.id === 'SNIPER'),
      gravity: weapon.gravity !== undefined ? weapon.gravity : 0.045,
      drag: weapon.drag !== undefined ? weapon.drag : 0.994,
      maxPierces: weapon.maxPierces !== undefined ? weapon.maxPierces : 0,
      pierces: 0,
      fleshDrag: weapon.fleshDrag !== undefined ? weapon.fleshDrag : 0.72,
      fleshDamageMult: weapon.fleshDamageMult !== undefined ? weapon.fleshDamageMult : 0.70,
      hitEntities: new Set()
    });
  }

  shooter.muzzleFlashTimer = weapon.id === 'SNIPER' ? 3 : 2;

  let muzzleLight = LIGHT_PRESETS.MUZZLE_MEDIUM;
  if (weapon.id === 'SNIPER') muzzleLight = LIGHT_PRESETS.MUZZLE_SNIPER;
  else if (weapon.id === 'SHOTGUN' || weapon.id === 'SAWED_OFF') muzzleLight = LIGHT_PRESETS.MUZZLE_SHOTGUN;
  else if (weapon.id === 'REVOLVER') muzzleLight = LIGHT_PRESETS.MUZZLE_LARGE;
  else if (weapon.id === 'GLOCK') muzzleLight = LIGHT_PRESETS.MUZZLE_SMALL;
  addDynamicLight({
    x: muzzleX, y: muzzleY, radius: muzzleLight.radius,
    color: muzzleLight.color, intensity: muzzleLight.intensity, duration: muzzleLight.duration
  });
  triggerWeaponBarrelSmoke(shooter, weapon, muzzleX, muzzleY, theta);
  if (weapon.id === 'SNIPER') {
    shooter.vx -= Math.cos(theta) * 4.8; shooter.vy -= Math.sin(theta) * 1.8;
  }
  if (!shooter.isRemote) {
    shooter.shootCooldown = weapon.fireRate;
    if (weapon.id === 'SNIPER') triggerScreenShake(12);
    else if (weapon.id === 'SHOTGUN' || weapon.id === 'SAWED_OFF') triggerScreenShake(isCrouch ? 3.5 : 5.2);
    else if (weapon.id === 'REVOLVER') triggerScreenShake(isCrouch ? 2.5 : 3.8);
    else if (weapon.recoil > 1.4) triggerScreenShake(isCrouch ? 1.4 : 2.0);
    else triggerScreenShake(1.0);
  }

  if (weapon.id === 'SNIPER') {
    spawnBulletSparks(muzzleX + Math.cos(theta) * 8, muzzleY + Math.sin(theta) * 8, '#38bdf8', 6);
    spawnBulletSparks(muzzleX + Math.cos(theta) * 8, muzzleY + Math.sin(theta) * 8, '#facc15', 3);
  } else if (weapon.id === 'REVOLVER') {
    spawnBulletSparks(muzzleX + Math.cos(theta) * 8, muzzleY + Math.sin(theta) * 8, '#fb923c', 5);
    spawnBulletSparks(muzzleX + Math.cos(theta) * 8, muzzleY + Math.sin(theta) * 8, '#fde047', 4);
  } else {
    spawnBulletSparks(muzzleX + Math.cos(theta) * 6, muzzleY + Math.sin(theta) * 6, weapon.bulletColor, 3);
  }

  // Wyrzut łuski z zamka broni (Ejection Mechanics: punkt startowy na zamku, lekko cofnięty w stronę broni/gracza)
  let breechX, breechY;
  const charFacing = (shooter && typeof shooter.facing === 'number') ? shooter.facing : (Math.cos(theta) >= 0 ? 1 : -1);

  if (shooter && overrideX === undefined) {
    const hold = getWeaponHoldTransform(shooter);
    if (weapon.id === 'MINIGUN') {
      const bDistX = 14.37;
      const bDistY = 5.46;
      breechX = hold.pivotX + (Math.cos(hold.angle) * bDistX - Math.sin(hold.angle) * bDistY) * charFacing;
      breechY = hold.pivotY + (Math.sin(hold.angle) * bDistX + Math.cos(hold.angle) * bDistY);
    } else {
      const breechDist = (weapon.id === 'SHOTGUN' ? 8 : (weapon.id === 'SNIPER' ? 6 : (weapon.id === 'GLOCK' ? 5 : 10)));
      breechX = hold.pivotX + Math.cos(hold.angle) * breechDist * charFacing;
      breechY = hold.pivotY + Math.sin(hold.angle) * breechDist - 1.5;
    }
  } else {
    const backDist = (weapon.id === 'SHOTGUN' ? 18 : (weapon.id === 'SNIPER' ? 26 : (weapon.id === 'GLOCK' ? 7 : (weapon.id === 'MINIGUN' ? 36 : 22))));
    breechX = muzzleX - Math.cos(theta) * backDist;
    breechY = muzzleY - Math.sin(theta) * backDist + (weapon.id === 'MINIGUN' ? 5.0 : -1.5);
  }

  // Wyrzut łuski z zamka przy strzale (nie dotyczy rewolweru ani obrzyna łamanego, gdzie łuski pozostają w komorach!)
  if (weapon.id !== 'REVOLVER' && weapon.id !== 'SAWED_OFF') {
    const inheritVx = shooter ? (shooter.vx || 0) : 0;
    const inheritVy = shooter ? (shooter.vy || 0) : 0;
    spawnBulletCasing(breechX, breechY, theta, weapon.id, charFacing, inheritVx, inheritVy);
  }

  return true;
}

/**
 * Aktualizacja klatkowa stanów broni i cyklu przeładowania
 */
export function updateWeaponState(p) {
  if (!p) return;

  // -------------------------------------------------------------
  // M134 MINIGUN ROTARY MECHANICS (SPIN-UP, SPIN-DOWN, HEAT)
  // -------------------------------------------------------------
  if (p.minigunSpin === undefined) p.minigunSpin = 0;
  if (p.minigunBarrelPhase === undefined) p.minigunBarrelPhase = 0;
  if (p.minigunHeat === undefined) p.minigunHeat = 0;

  const isMinigunEquipped = p.currentWeapon && p.currentWeapon.id === 'MINIGUN';
  const isHoldingTrigger = isMinigunEquipped && !!p.isShooting && !p.isDead && !p.isHolstered && (p.staggerTimer <= 0) && !(p.staggerRecoveryTimer > 0);

  const dt = 1 / 60;
  if (isHoldingTrigger) {
    p.minigunSpin = Math.min(1.0, p.minigunSpin + dt * 3.1);
  } else if (p.minigunSpin > 0) {
    p.minigunSpin = Math.max(0, p.minigunSpin - dt * 1.4);
  }

  if (p.minigunSpin > 0.001) {
    p.minigunBarrelPhase = (p.minigunBarrelPhase + p.minigunSpin * 0.65) % 4;
  }

  if (p.minigunCoolingDelayTimer > 0) {
    p.minigunCoolingDelayTimer--;
  } else if (p.minigunHeat > 0) {
    p.minigunHeat = Math.max(0, p.minigunHeat - 0.0032);
  }

  // Ulatujacy dym z nagrzanych luf po zakonczeniu strzelania (lub podczas wyhamowywania/przeladowania)
  const ammoMinigun = (p.ammo && p.ammo.MINIGUN) ? p.ammo.MINIGUN : null;
  const isActivelyShootingMinigun = isHoldingTrigger
    && p.minigunSpin >= 0.72
    && (!ammoMinigun || (!ammoMinigun.isReloading && ammoMinigun.currentAmmo > 0));

  if (
    isMinigunEquipped &&
    p.minigunHeat > 0.08 &&
    !isActivelyShootingMinigun &&
    !p.isDead &&
    !p.isHolstered &&
    !(p.throwAnim && p.throwAnim.active)
  ) {
    p._minigunSmokeAcc = (p._minigunSmokeAcc || 0) + (0.09 + p.minigunHeat * 0.42);
    if (p._minigunSmokeAcc >= 1.0) {
      p._minigunSmokeAcc -= 1.0;
      const hold = getWeaponHoldTransform(p);
      if (hold) {
        const distOnBarrel = 33.0 + Math.random() * 15.5;
        const radialOffset = (hold.barrelOffsetY || 2.0) + (Math.random() - 0.5) * 3.8;
        const cosA = Math.cos(hold.angle);
        const sinA = Math.sin(hold.angle);
        const smokeX = hold.pivotX + (cosA * distOnBarrel - sinA * radialOffset) * hold.charFacing;
        const smokeY = hold.pivotY + (sinA * distOnBarrel + cosA * radialOffset);
        spawnBarrelSmoke(smokeX, smokeY, p.minigunHeat, (p.vx || 0) * 0.10);
      }
    }
  } else {
    p._minigunSmokeAcc = 0;
  }

  if (p.weaponKickback > 0.05) {
    p.weaponKickback *= 0.65;
  } else {
    p.weaponKickback = 0;
  }

  if (p.muzzleRise > 0.005) {
    p.muzzleRise *= 0.72;
  } else {
    p.muzzleRise = 0;
  }

  if (p.pumpTimer > 0) {
    p.pumpTimer--;
    if (p.pumpTimer === 17) {
      playSound('weapon_pump', {
        x: p.x + (p.w || 24) * 0.5,
        y: p.y + (p.h || 70) * 0.45
      });
    }
    if (p.pumpTimer > 9) {
      p.pumpOffset = -4.2 * ((18 - p.pumpTimer) / 9);
    } else {
      p.pumpOffset = -4.2 * (p.pumpTimer / 9);
    }
  } else {
    p.pumpOffset = 0;
  }

  if (p.emptyAmmoAlert > 0) {
    p.emptyAmmoAlert--;
  }

  if (p.meleeAttackTimer > 0) {
    p.meleeAttackTimer--;
  }

  // Obsługa licznika okna combo noża bojowego
  if (p.knifeComboTimer > 0) {
    p.knifeComboTimer--;
    if (p.knifeComboTimer <= 0) {
      p.knifeComboStep = 0;
    }
  }

  // Obsługa ociekającej krwi na broni białej po zabójstwie wroga (dyskretne, pojedyncze krople z napięcia powierzchniowego)
  if (p.meleeBloodTimer > 0) {
    p.meleeBloodTimer--;
    const curWep = p.currentWeapon;
    const isMeleeEquipped = curWep && (curWep.isMelee || curWep.id === 'KNIFE' || curWep.id === 'MACHETE' || curWep.id === 'AXE');
    if (isMeleeEquipped && !p.isHolstered && !p.isDead && !(curWep.id === 'AXE' && p.axeThrown)) {
      const interval = (p.meleeBloodTimer > 320) ? 90 : 160;
      if (p.meleeBloodTimer % interval === 0 && Math.random() < 0.4) {
        const hold = getWeaponHoldTransform(p);
        if (hold && hold.bladeTip && hold.bladeHilt) {
          const ratio = Math.random() < 0.65 ? (0.7 + Math.random() * 0.3) : (0.2 + Math.random() * 0.6);
          const dropX = hold.bladeHilt.x + (hold.bladeTip.x - hold.bladeHilt.x) * ratio;
          const dropY = hold.bladeHilt.y + (hold.bladeTip.y - hold.bladeHilt.y) * ratio;
          const dripVx = (p.vx || 0) * 0.15;
          const dripVy = 0.8 + Math.random() * 0.4;
          spawnBloodDrip(dropX, dropY, dripVx, dripVy, 1);
        }
      }
    }
  }

  // Obsługa natarcia i klatkowej fizyki broni białych (Melee Attack State Machine)
  if (p.meleeState) {
    const ms = p.meleeState;
    ms.timer++;
    const cfg = ms.cfg || MELEE_CONFIGS[ms.weaponId] || MELEE_CONFIGS.KNIFE;
    if (typeof p.aimX === 'number' && !isNaN(p.aimX) && typeof p.aimY === 'number' && !isNaN(p.aimY)) {
      const cx = p.x + (p.w || 24) * 0.5;
      const cy = p.y + (p.h || 70) * 0.45;
      p.aimAngle = Math.atan2(p.aimY - cy, p.aimX - cx);
      if (ms.weaponId !== 'KNIFE' && ms.weaponId !== 'MACHETE') {
        ms.aimAngle = p.aimAngle;
      }
    }

    if (ms.timer <= cfg.windupFrames) {
      ms.phase = 'WINDUP';
    } else if (ms.timer <= cfg.windupFrames + cfg.activeFrames) {
      ms.phase = 'ACTIVE';
      const curFacing = p.facing || 1;
      if (ms._lastTrailFacing && ms._lastTrailFacing !== curFacing) {
        p.meleeTrail = [];
      }
      ms._lastTrailFacing = curFacing;
      // Rejestracja punktów smugi cięcia (Blade Slash Trail)
      const hold = getWeaponHoldTransform(p);
      if (hold && hold.bladeTip && hold.bladeHilt) {
        if (!p.meleeTrail) p.meleeTrail = [];
        p.meleeTrail.push({
          tip: { x: hold.bladeTip.x, y: hold.bladeTip.y },
          hilt: { x: hold.bladeHilt.x, y: hold.bladeHilt.y },
          life: 1.0,
          weaponId: ms.weaponId,
          moveType: cfg.type,
          moveName: cfg.name
        });
      }
      updateMeleeCollision(p, ms);
    } else if (ms.timer <= cfg.totalFrames) {
      ms.phase = 'RECOVERY';
    } else {
      p.meleeState = null;
      const isMeleeWep = (p.currentWeapon?.id === 'KNIFE') && !p.isProne;
      p.meleeTorsoTilt = isMeleeWep ? 0.04 * (p.facing || 1) : 0;
    }
  } else {
    const isMeleeWep = (p.currentWeapon?.id === 'KNIFE') && !p.isProne;
    p.meleeTorsoTilt = isMeleeWep ? 0.04 * (p.facing || 1) : 0;
  }

  // Wygasanie smugi cięcia broni białej
  if (p.meleeTrail && p.meleeTrail.length > 0) {
    for (let i = p.meleeTrail.length - 1; i >= 0; i--) {
      p.meleeTrail[i].life -= 0.09;
      if (p.meleeTrail[i].life <= 0) {
        p.meleeTrail.splice(i, 1);
      }
    }
  }

  // Obsługa amunicji i przeładowania broni gracza
  const curWep = p.currentWeapon || WEAPONS.AK47;
  const curWepId = curWep?.id || 'AK47';

  // Anulowanie trwającego przeładowania przy zmianie broni
  if (p._prevWeaponId && p._prevWeaponId !== curWepId) {
    if (p.ammo && p.ammo[p._prevWeaponId]) {
      p.ammo[p._prevWeaponId].isReloading = false;
      p.ammo[p._prevWeaponId].reloadTimer = 0;
      p.ammo[p._prevWeaponId]._magEjected = false;
      p.ammo[p._prevWeaponId]._pumpEjected = false;
      p.ammo[p._prevWeaponId]._cylCasingsEjected = false;
      p.ammo[p._prevWeaponId]._sawedCasingsEjected = false;
    }
  }
  p._prevWeaponId = curWepId;

  if (p.ammo) {
    const ammo = getWeaponAmmo(p, curWep);
    if (ammo && ammo.isReloading) {
      ammo.reloadTimer--;
      p.isReloading = true;
      p.reloadTimer = ammo.reloadTimer;
      p.reloadDuration = ammo.reloadDuration;
      const u = Math.max(0, Math.min(1.0, 1.0 - (ammo.reloadTimer / (ammo.reloadDuration || 120))));
      p.reloadProgress = u;

      // Obsługa wyrzutu pustego magazynka / zużytej butli (Fizyczna cząsteczka spadająca na ziemię)
      const magThreshold = (curWepId === 'GLOCK') ? 0.14 : (curWepId === 'FLAMETHROWER' ? 0.40 : 0.24);
      if (u >= magThreshold && !ammo._magEjected && (curWepId === 'AK47' || curWepId === 'SNIPER' || curWepId === 'GLOCK' || curWepId === 'FLAMETHROWER')) {
        ammo._magEjected = true;
        const hold = getWeaponHoldTransform(p);
        const charFacing = (p && typeof p.facing === 'number') ? p.facing : (hold.charFacing || 1);
        let magDist, magYOffset, initMagAngle = null;
        if (curWepId === 'FLAMETHROWER') {
          // Dokładna kontynuacja pozycji i kąta odłączonej butli flamethrower_canister.png w momencie wypuszczenia z dłoni (u = 0.40)
          const sCan = 48.0 / 1290;
          const dxCenter = (858.0 - 750.0) * sCan;
          const dyCenter = (247.0 - 160.0) * sCan;
          const heldA = 0.12;
          magDist = 12.5 + Math.cos(heldA) * dxCenter - Math.sin(heldA) * dyCenter;
          magYOffset = 16.5 + Math.sin(heldA) * dxCenter + Math.cos(heldA) * dyCenter;
          initMagAngle = hold.angle + heldA;
        } else {
          magDist = curWepId === 'SNIPER' ? 7.0 : (curWepId === 'GLOCK' ? 1.0 : 6.5);
          magYOffset = curWepId === 'SNIPER' ? 5.5 : (curWepId === 'GLOCK' ? 6.0 : 5.0);
        }
        const mX = hold.pivotX + (Math.cos(hold.angle) * magDist - Math.sin(hold.angle) * magYOffset) * charFacing;
        const mY = hold.pivotY + (Math.sin(hold.angle) * magDist + Math.cos(hold.angle) * magYOffset);
        spawnDroppedMagazine(mX, mY, curWepId, charFacing, p.vx || 0, p.vy || 0, initMagAngle);
      }

      // Shotgun: wyrzut łuski przy przeładowaniu czółenkiem pompy w tył
      if (curWepId === 'SHOTGUN' && u >= 0.82 && !ammo._pumpEjected) {
        ammo._pumpEjected = true;
        playSound('weapon_pump', {
          x: p.x + (p.w || 24) * 0.5,
          y: p.y + (p.h || 70) * 0.45
        });
        const hold = getWeaponHoldTransform(p);
        const charFacing = (p && typeof p.facing === 'number') ? p.facing : (hold.charFacing || 1);
        const breechDist = 8;
        const bX = hold.pivotX + Math.cos(hold.angle) * breechDist * charFacing;
        const bY = hold.pivotY + Math.sin(hold.angle) * breechDist - 1.5;
        spawnBulletCasing(bX, bY, hold.angle, 'SHOTGUN', charFacing, p.vx || 0, p.vy || 0);
      }

      // Rewolwer Magnum .44: odchylenie bębenka i wyrzut wszystkich zużytych łusek przy uderzeniu w pręt wyrzutnika
      if (curWepId === 'REVOLVER' && u >= 0.25 && !ammo._cylCasingsEjected) {
        ammo._cylCasingsEjected = true;
        const hold = getWeaponHoldTransform(p);
        const charFacing = (p && typeof p.facing === 'number') ? p.facing : (hold.charFacing || 1);
        const cylDist = 7.5;
        const cylYOffset = 2.0;
        const cX = hold.pivotX + (Math.cos(hold.angle) * cylDist - Math.sin(hold.angle) * cylYOffset) * charFacing;
        const cY = hold.pivotY + (Math.sin(hold.angle) * cylDist + Math.cos(hold.angle) * cylYOffset);
        const spentCasings = Math.max(1, Math.min(6, (ammo.magSize || 6) - (ammo.currentAmmo || 0)));
        spawnRevolverEjectCasings(cX, cY, spentCasings, charFacing, p.vx || 0, p.vy || 0);
        triggerScreenShake(1.2);
      }

      // Obrzyn 12G (Sawed-Off): złamanie luf i sprężynowy wyrzut 2 zużytych łusek śrutowych
      if (curWepId === 'SAWED_OFF' && u >= 0.22 && !ammo._sawedCasingsEjected) {
        ammo._sawedCasingsEjected = true;
        const hold = getWeaponHoldTransform(p);
        const charFacing = (p && typeof p.facing === 'number') ? p.facing : (hold.charFacing || 1);
        const breechDist = 5.0;
        const breechYOffset = 0.5;
        const cX = hold.pivotX + (Math.cos(hold.angle) * breechDist - Math.sin(hold.angle) * breechYOffset) * charFacing;
        const cY = hold.pivotY + (Math.sin(hold.angle) * breechDist + Math.cos(hold.angle) * breechYOffset);
        const spentCasings = Math.max(1, Math.min(2, (ammo.magSize || 2) - (ammo.currentAmmo || 0)));
        spawnSawedOffEjectCasings(cX, cY, spentCasings, charFacing, p.vx || 0, p.vy || 0);
        triggerScreenShake(1.4);
      }

      if (ammo.reloadTimer <= 0) {
        // Zakończenie przeładowania: doładuj magazynek do pełna, odejmując zużytą liczbę z reserveAmmo
        const needed = ammo.magSize - ammo.currentAmmo;
        const toLoad = Math.min(needed, ammo.reserveAmmo);
        ammo.currentAmmo += toLoad;
        ammo.reserveAmmo -= toLoad;
        ammo.isReloading = false;
        ammo.reloadTimer = 0;
        playSound('weapon_reload_end', {
          x: p.x + (p.w || 24) * 0.5,
          y: p.y + (p.h || 70) * 0.45
        });
        ammo._magEjected = false;
        ammo._pumpEjected = false;
        ammo._cylCasingsEjected = false;
        ammo._sawedCasingsEjected = false;
        p.isReloading = false;
        p.reloadTimer = 0;
        p.reloadProgress = 0;
      }
    } else {
      p.isReloading = false;
      p.reloadTimer = 0;
      p.reloadProgress = 0;
    }
  }
}

function distPointToSegment(px, py, x1, y1, x2, y2) {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const lenSq = dx * dx + dy * dy;
  if (lenSq === 0) return Math.hypot(px - x1, py - y1);
  const t = Math.max(0, Math.min(1, ((px - x1) * dx + (py - y1) * dy) / lenSq));
  const projX = x1 + t * dx;
  const projY = y1 + t * dy;
  return Math.hypot(px - projX, py - projY);
}

function getSegmentAABBHitT(x1, y1, x2, y2, left, top, right, bottom) {
  let t0 = 0.0, t1 = 1.0;
  const dx = x2 - x1, dy = y2 - y1;
  const p = [-dx, dx, -dy, dy];
  const q = [x1 - left, right - x1, y1 - top, bottom - y1];
  for (let k = 0; k < 4; k++) {
    if (p[k] === 0) {
      if (q[k] < 0) return null;
    } else {
      const t = q[k] / p[k];
      if (p[k] < 0) {
        if (t > t1) return null;
        if (t > t0) t0 = t;
      } else {
        if (t < t0) return null;
        if (t < t1) t1 = t;
      }
    }
  }
  if (t0 <= t1) {
    const startInside = (x1 >= left && x1 <= right && y1 >= top && y1 <= bottom);
    return startInside ? 0 : t0;
  }
  return null;
}

/**
 * Sprawdza, czy identyfikator broni dotyczy bezpośredniego ciosu wręcz (nie rzutu).
 */
export function isMeleeStrikeWeapon(weaponId) {
  return weaponId === 'KNIFE' || weaponId === 'MACHETE' || weaponId === 'AXE';
}

/**
 * Określa, czy śmiertelne trafienie w głowę powinno ją fizycznie oderwać (dekapitacja).
 * Zombie zawsze tracą głowę przy śmiertelnym headshocie, by nie wstawały z ziemi.
 * Dla graczy i botów odrywanie głowy jest rzadkie i zastrzeżone dla ciężkich kalibrów, maczety lub bliskiego strzelania ze strzelby.
 * AK47 oraz GLOCK nigdy nie odrywają głowy.
 */
export function shouldDecapitateHeadshot(target, weaponId, shotDist = 0) {
  if (target && target.isZombie) return true;
  if (weaponId === 'SNIPER' || weaponId === 'RPG' || weaponId === 'MACHETE') return true;
  if (weaponId === 'SHOTGUN' || weaponId === 'SAWED_OFF') {
    return shotDist <= 220;
  }
  if (weaponId === 'REVOLVER' || weaponId === 'MAGNUM') {
    return shotDist <= 200 && Math.random() < 0.25;
  }
  return false;
}

/**
 * Aktualizacja pocisków, strefy trafień (Headshot / Torso / Legs) i rozrywanie kończyn
 */
export function updateBullets(groundY, obstaclesList, ball, characters) {
  for (let i = bulletParticles.length - 1; i >= 0; i--) {
    const p = bulletParticles[i];
    p.prevX = p.x;
    p.prevY = p.y;
    p.x += p.vx;
    p.y += p.vy;
    p.vx *= (p.friction !== undefined ? p.friction : 0.94);
    p.vy = (p.vy + (p.gravity !== undefined ? p.gravity : 0.22)) * (p.friction !== undefined ? p.friction : 0.94);
    p.life -= (p.decay !== undefined ? p.decay : 0.055);
    if (p.life <= 0) {
      bulletParticles.splice(i, 1);
    }
  }

  updateBulletVisuals(bullets, 1 / 60);

  const charList = characters || [];
  const obs = obstaclesList || obstacles;
  const netState = (typeof window !== 'undefined' && window.networkState) ? window.networkState : null;
  const isNetConnected = (typeof window !== 'undefined') && Boolean(window.isNetworkActive?.() || window.wsState?.connected || (netState && netState.isConnected));
  const isNetHost = (typeof window !== 'undefined' && typeof window.isMatchHost === 'function')
    ? window.isMatchHost()
    : Boolean(netState && netState.isHost);
  updateBulletCasings(1 / 60, groundY, obs);

  // Aktualizacja strumienia płomieni, rozlanego ognia na powierzchni i efektów podpalenia
  updateFlamethrower(groundY, ARENA_PLATFORMS, obs, charList, ball);

  for (let i = bullets.length - 1; i >= 0; i--) {
    const b = bullets[i];
    b.prevX = b.x;
    b.prevY = b.y;

    // Balistyka pocisku (grawitacja i opór powietrza):
    const grav = (b.gravity !== undefined) ? b.gravity : 0.045;
    const drag = (b.drag !== undefined) ? b.drag : 0.994;
    b.vy += grav;
    b.vx *= drag;
    b.vy *= drag;

    b.x += b.vx;
    b.y += b.vy;
    b.life--;

    if (b.life <= 0) {
      bullets.splice(i, 1);
      continue;
    }

    const mapHit = checkRayObstacleCollision(b.prevX, b.prevY, b.x, b.y, groundY, obs, b);
    const endX = mapHit ? mapHit.x : b.x;
    const endY = mapHit ? mapHit.y : b.y;
    const maxT = mapHit ? mapHit.t : 1.0;

    // Przechwycenie trafienia pocisku w unikalne elementy mapy (Plugin Lifecycle Hook)
    const activeArena = getActiveArena();
    if (activeArena && typeof activeArena.onBulletHit === 'function') {
      if (activeArena.onBulletHit(b)) {
        b.alive = false;
        bullets.splice(i, 1);
        continue;
      }
    }

    const candidateHits = [];
    const origEndX = b.x;
    const origEndY = b.y;

    const minBx = b.prevX < endX ? b.prevX : endX;
    const maxBx = b.prevX > endX ? b.prevX : endX;
    const minBy = b.prevY < endY ? b.prevY : endY;
    const maxBy = b.prevY > endY ? b.prevY : endY;

    // Kolizja pocisku z fizycznymi beczkami (wybuchowymi / toksycznymi)
    if (typeof window !== 'undefined' && Array.isArray(window.hazardsBarrels) && window.hazardsBarrels.length > 0) {
      let hitBarrel = false;
      for (const bar of window.hazardsBarrels) {
        if (!bar || bar.isDead) continue;
        const bLeft = bar.x;
        const bRight = bar.x + bar.w;
        const bTop = bar.y;
        const bBottom = bar.y + bar.h;
        if (maxBx < bLeft || minBx > bRight || maxBy < bTop || minBy > bBottom) continue;
        const barT = getSegmentAABBHitT(b.prevX, b.prevY, b.x, b.y, bLeft, bTop, bRight, bBottom);
        if (barT !== null && barT <= maxT) {
          const hitX = b.prevX + (b.x - b.prevX) * barT;
          const hitY = b.prevY + (b.y - b.prevY) * barT;
          spawnBulletSparks(hitX, hitY, '#f97316', 6);
          if (typeof window.damageBarrel === 'function') {
            window.damageBarrel(bar, b.damage || 25, b.shooter, b.vx, b.vy);
          }
          hitBarrel = true;
          break;
        }
      }
      if (hitBarrel) {
        bullets.splice(i, 1);
        continue;
      }
    }

    for (const ch of charList) {
      const isLyingZombie = !!(ch.isZombie && ch.isDead && ch.hasHead && !ch.decapitated);
      if (!ch || ch === b.shooter) continue;
      if (ch.isZombie) {
        // Każdy zombie żywy, wstający (riseTimer) lub leżący powalony z głową jest poprawnym celem
        if (ch.isDead && !isLyingZombie) continue;
      } else {
        if (ch.isDead) continue;
        if (ch.isBot && !ch.active) continue;
      }
      const isFFA = (typeof isDeathmatchFFA === 'function' ? isDeathmatchFFA() : false) ||
        (deathmatchState && deathmatchState.mode === 'FFA') ||
        (deathmatchConfig && deathmatchConfig.mode === 'FFA') ||
        (typeof window !== 'undefined' && window.deathmatchState?.mode === 'FFA');
      // Ogień sojuszniczy: kule nie ranią sojuszników z tej samej drużyny, ALE zombie (ch.isZombie) NIGDY nie jest traktowany jako sojusznik
      if (!isFFA && !ch.isZombie && b.shooter && b.shooter.team && ch.team && b.shooter.team === ch.team) continue;
      // W trybie sieciowym kule zdalnego gracza oraz kule botów na maszynie klienta nie zadają bezpośrednich obrażeń lokalnemu graczowi
      // (ponieważ strzelający zdalny gracz lub autorytatywny Host wysyła pakiet deal_dmg)
      if (isNetConnected && !ch.isZombie) {
        if (b.shooter && b.shooter.isRemote && !ch.isRemote) continue;
        if (!isNetHost && b.shooter && b.shooter.isBot && !ch.isRemote && !ch.isBot) continue;
      }
      // Wyklucz postacie już trafione przez ten pocisk w poprzednich klatkach / penetracjach
      if (b.hitEntities && (b.hitEntities.has(ch) || (ch.id && b.hitEntities.has(ch.id)))) continue;

      const hitW = ch.w || 24;
      const hitH = ch.h || 70;
      let charLeft = ch.x;
      let charRight = ch.x + hitW;
      let charTop = ch.y - 25;
      let charBottom = ch.y + hitH;

      if (ch.isProne || ch.staggerTimer > 0 || isLyingZombie || (ch.isZombie && ch.isCrawling)) {
        // Obniżony profil kolizji dla pozycji leżącej na brzuchu, czołgającej się lub na plecach po powaleniu
        charTop = ch.y + (ch.isCrawling ? (hitH - 26) : (hitH - 32));
        charBottom = ch.y + hitH + 8;
        charLeft = ch.x - (ch.facing === 1 ? 28 : 42);
        charRight = ch.x + hitW + (ch.facing === 1 ? 42 : 28);
      } else if (ch.isZombie && ch.riseTimer > 0) {
        // Płynne podnoszenie się z ziemi: profil kolizji dopasowany do wstającej sylwetki
        const progress = Math.max(0, Math.min(1, 1 - (ch.riseTimer / 1.4)));
        const riseH = 32 + 42 * progress;
        charTop = ch.y + hitH - riseH;
        charBottom = ch.y + hitH + 8;
        const lyingExtraL = (ch.facing === 1 ? 28 : 42) * (1 - progress);
        const lyingExtraR = (ch.facing === 1 ? 42 : 28) * (1 - progress);
        const standReachL = (ch.facing === -1 ? 22 : 10) * progress;
        const standReachR = (ch.facing === 1 ? 22 : 10) * progress;
        charLeft = ch.x - lyingExtraL - standReachL;
        charRight = ch.x + hitW + lyingExtraR + standReachR;
      } else if (ch.isZombie) {
        // Stojący / człapiący zombie: zgarbiony tułów, ramiona i pazury wyciągnięte do przodu
        const forwardReach = 22; // Zasięg wyciągniętych ramion i zgarbionego korpusu w stronę marszu
        const backwardReach = 10;
        if (ch.facing === 1) {
          charLeft = ch.x - backwardReach;
          charRight = ch.x + hitW + forwardReach;
        } else {
          charLeft = ch.x - forwardReach;
          charRight = ch.x + hitW + backwardReach;
        }
        charTop = ch.y - 24;
        charBottom = ch.y + hitH + 6;
      } else if (ch.isCrouching) {
        charTop = ch.y + 12;
      }

      // Szybkie odrzucenie AABB przed precyzyjnym testem odcinka (Broadphase rejection)
      if (maxBx < charLeft || minBx > charRight || maxBy < charTop || minBy > charBottom) continue;

      const charT = getSegmentAABBHitT(b.prevX, b.prevY, b.x, b.y, charLeft, charTop, charRight, charBottom);
      // Bufor tolerancji (maxT + 0.04) chroni przed ucięciem trafień przy krawędzi podłoża
      if (charT !== null && charT <= (maxT + 0.04)) {
        candidateHits.push({ ch, charT });
      }
    }

    if (candidateHits.length > 0) {
      candidateHits.sort((c1, c2) => c1.charT - c2.charT);
    }

    let bulletDestroyed = false;
    let bulletRicocheted = false;

    for (const hitCandidate of candidateHits) {
      const closestChar = hitCandidate.ch;
      const closestCharT = hitCandidate.charT;
      const hitPtX = b.prevX + (origEndX - b.prevX) * closestCharT;
      const hitPtY = b.prevY + (origEndY - b.prevY) * closestCharT;

      if (!b.hitEntities) b.hitEntities = new Set();
      b.hitEntities.add(closestChar);
      if (closestChar.id) b.hitEntities.add(closestChar.id);

      let isHeadshot = false;
      let isLegshot = false;
      let isTorsoShot = false;

      if (closestChar.isProne || (closestChar.staggerTimer > 0) || (closestChar.isZombie && (closestChar.isDead || closestChar.riseTimer > 0.4 || closestChar.isCrawling))) {
        // Pozycja leżąca: sylwetka rozciągnięta wzdłuż osi X (dla ludzi węższa strefa przednia)
        const headFrac = closestChar.isZombie ? 0.50 : 0.62;
        const headFracNeg = closestChar.isZombie ? 0.50 : 0.38;
        if (closestChar.facing === 1) {
          isHeadshot = (hitPtX >= closestChar.x + closestChar.w * headFrac);
          isLegshot = (hitPtX <= closestChar.x - 4);
          isTorsoShot = !isHeadshot && !isLegshot;
        } else {
          isHeadshot = (hitPtX <= closestChar.x + closestChar.w * headFracNeg);
          isLegshot = (hitPtX >= closestChar.x + closestChar.w + 4);
          isTorsoShot = !isHeadshot && !isLegshot;
        }
      } else if (closestChar.isCrouching) {
        const crouchHeadLimit = closestChar.isZombie ? 26 : 22;
        isHeadshot = (hitPtY <= closestChar.y + crouchHeadLimit);
        isLegshot = (hitPtY >= closestChar.y + 46);
        isTorsoShot = !isHeadshot && !isLegshot;
      } else {
        // Normalna sylwetka stojąca / w biegu: dla ludzi bez łapania górnego barku (y + 12)
        const standHeadLimit = closestChar.isZombie ? 16 : 12;
        isHeadshot = (hitPtY <= closestChar.y + standHeadLimit);
        isLegshot = (hitPtY >= closestChar.y + 40);
        isTorsoShot = !isHeadshot && !isLegshot;
      }

      // Zombie nigdy nie posiada osłony odrodzenia (spawnProtectionTimer = 0)
      if (closestChar.isZombie) {
        closestChar.spawnProtectionTimer = 0;
      }

      // Ochrona odrodzenia: nietykalność celu oraz brak możliwości ranienia innych przez gracza pod osłoną
      if ((!closestChar.isZombie && closestChar.spawnProtectionTimer && closestChar.spawnProtectionTimer > 0) || (b.shooter && b.shooter.spawnProtectionTimer && b.shooter.spawnProtectionTimer > 0)) {
        spawnBulletSparks(hitPtX, hitPtY, '#00e5ff', 8);
        playSound('hit_shield', { x: hitPtX, y: hitPtY });
        b.life = 0;
        bullets.splice(i, 1);
        bulletDestroyed = true;
        break;
      }

      // Rykoszet od pancerza (hełm, kamizelka, pancerz Kolosa; Barrett .50 nie rykoszetuje)
      const ricochetChance = b.noRicochet ? 0 : getArmorRicochetChance({
        target: closestChar,
        isHeadshot,
        isTorsoShot,
        weaponId: b.weaponId,
        isSniper: b.isSniper,
        ricochetCount: b.ricochetCount || 0
      });
      if (ricochetChance > 0 && Math.random() < ricochetChance) {
        const { nx, ny } = deflectBulletOffArmor(b, hitPtX, hitPtY, {
          isHeadshot,
          isTorsoShot,
          target: closestChar
        });
        spawnArmorRicochetEffects({
          x: hitPtX,
          y: hitPtY,
          nx,
          ny,
          isJuggernaut: !!(closestChar.isJuggernaut && !closestChar.isZombie),
          isHelmet: isHeadshot
        });

        const sendRicochetDmg = (typeof window !== 'undefined' && window.sendDamageEvent) ? window.sendDamageEvent : null;
        if (isNetConnected && typeof sendRicochetDmg === 'function') {
          const relY = (typeof GROUND_Y === 'number' && GROUND_Y > 0) ? (GROUND_Y - hitPtY) : ((typeof groundY === 'number') ? (groundY - hitPtY) : 0);
          if (closestChar.isRemote) {
            sendRicochetDmg({
              target: 'player',
              targetId: closestChar.peerId || null,
              damage: 0,
              isHeadshot,
              isTorsoShot,
              ricocheted: true,
              nx,
              ny,
              hitX: hitPtX,
              hitY: hitPtY,
              relHitY: relY,
              weaponId: b.weaponId,
              bulletId: b.bulletId || null
            });
          } else if (closestChar.isBot && !isNetHost) {
            const activeBots = (typeof window !== 'undefined' && typeof window.getActiveBots === 'function')
              ? window.getActiveBots()
              : (typeof window !== 'undefined' && Array.isArray(window.bots) ? window.bots : []);
            const bIdx = activeBots.indexOf(closestChar);
            if (bIdx !== -1) {
              sendRicochetDmg({
                target: 'bot',
                botIdx: bIdx,
                damage: 0,
                isHeadshot,
                isTorsoShot,
                ricocheted: true,
                nx,
                ny,
                hitX: hitPtX,
                hitY: hitPtY,
                relHitY: relY,
                weaponId: b.weaponId,
                bulletId: b.bulletId || null
              });
            }
          }
        }

        bulletRicocheted = true;
        break;
      }

      let damageMultiplier = 1.0;
      let helmetAbsorbed = false;
      let vestAbsorbed = false;

      // 1. GŁOWA (HEADSHOT) - NAJWYŻSZE OBRAŻENIA (2.25x), HEŁM CHRONI KILKA RAZY (CHYBA ŻE BARRETT .50):
      if (isHeadshot) {
        const helmRes = resolveHelmetImpact({
          target: closestChar,
          weaponId: b.weaponId,
          isSniper: b.isSniper,
          shotBurstId: b.shotBurstId ?? null,
          bulletVx: b.vx,
          bulletVy: b.vy,
          hitPtX,
          hitPtY,
          attackerFacing: b.vx >= 0 ? 1 : -1
        });
        damageMultiplier = helmRes.damageMultiplier;
        helmetAbsorbed = helmRes.helmetAbsorbed;
      } else if (isTorsoShot) {
        // 2. TORS (TORSO SHOT) - DRUGIE W HIERARCHII OBRAŻEŃ (1.25x):
        damageMultiplier = 1.25;
      } else {
        // 3. NOGI / KOŃCZYNY (LEG SHOT) - NAJMNIEJ OBRAŻEŃ (0.75x):
        damageMultiplier = 0.75;
      }

      let totalDamage = Math.round(b.damage * damageMultiplier);
      if (closestChar.currentClass?.id === 'ENFORCER' && isEnforcerPoiseActive(closestChar)) {
        totalDamage = Math.round(totalDamage * 0.82);
      }

      // 4. PANCERZ KORPUSU (KAMIZELKA KULOODPORNA / OSOBNE HP PANCERZA KOLOSA):
      const vestRes = resolveTorsoVestImpact({
        target: closestChar,
        totalDamage,
        isHeadshot,
        isTorsoShot,
        hitPtX,
        hitPtY,
        vx: b.vx,
        vy: b.vy
      });
      totalDamage = vestRes.totalDamage;
      vestAbsorbed = vestRes.vestAbsorbed;

      closestChar.hp = Math.max(0, (closestChar.hp !== undefined ? closestChar.hp : 100) - totalDamage);
      if (!closestChar.isDead && closestChar.hp > 0) {
        applyHitReaction(closestChar, { damage: totalDamage, dirX: b.vx, isArmorHit: !!(helmetAbsorbed || vestAbsorbed), isHeadshot });
      }
      if (b.shooter && b.shooter !== closestChar) {
        closestChar.lastAttacker = b.shooter;
        closestChar.lastAttackerTimer = 240; // 4 sekundy aktywnego okna walki
      }

      // Odstrzeliwanie nóg u zombie i przejście w tryb czołgania (isCrawling)
      if (closestChar.isZombie && !closestChar.isDead && !closestChar.isCrawling && closestChar.hp > 0) {
        const charH = closestChar.h || 70;
        const isLegZone = isLegshot || (hitPtY >= closestChar.y + charH * 0.62);
        if (isLegZone) {
          if (closestChar.legHp === undefined) closestChar.legHp = 40;
          const isShotgunHit = (b.weaponId === 'SHOTGUN' || b.weaponId === 'SAWED_OFF');
          const isSniperHit = (b.weaponId === 'BARRETT' || b.weaponId === 'SNIPER');
          const distToShooter = b.shooter ? Math.hypot(closestChar.x - b.shooter.x, closestChar.y - b.shooter.y) : (b.distTraveled || 0);
          const isCloseShotgun = isShotgunHit && distToShooter < 180;

          if (isCloseShotgun || isSniperHit) {
            closestChar.legHp = 0;
          } else {
            closestChar.legHp -= totalDamage;
          }

          if (closestChar.legHp <= 0) {
            closestChar.legHp = 0;
            if (!closestChar.dismembered) {
              closestChar.dismembered = { armFront: false, armBack: false, legFront: true, legBack: false };
            } else {
              closestChar.dismembered.legFront = true;
              if (isShotgunHit || isSniperHit) closestChar.dismembered.legBack = true;
            }
            const zVis = closestChar._cachedVisuals || closestChar.visuals;
            spawnBloodSpurt(hitPtX, hitPtY, b.vx * 0.55, -2.2, 22, 1.4);
            spawnLimbGib('leg', hitPtX, hitPtY, b.vx * 0.45, -2.8, closestChar.facing, zVis);
            closestChar.isCrawling = true;
            closestChar.isReaching = false;
            closestChar.reachBlend = 0;
            closestChar.crawlPhase = 0;
            closestChar.h = 26;
            closestChar.w = 34;
            closestChar.y += 44;
            closestChar.groundY = closestChar.y + closestChar.h;
            closestChar.vy = 0;
            closestChar.onGround = true;
            triggerCombatFeedBanner('HIT', '[ODSTRZELENIE NÓG] ZOMBIE STRACIŁ KOŃCZYNY I CZOŁGA SIĘ!');
            playSound('hit_flesh', { x: hitPtX, y: hitPtY });
            triggerScreenShake(isShotgunHit ? 4.5 : 2.5);
          }
        }
      }

      // Synchronizacja zadanych obrażeń w grze sieciowej
      const isShotgunBullet = (b.weaponId === 'SHOTGUN' || b.weaponId === 'SAWED_OFF');
      const pushMultBullet = Math.min(2.0, b.ragdollPushMult || (isShotgunBullet ? 1.8 : 0.85));
      const clampedBulletImpVx = Math.round(Math.max(-13, Math.min(13, b.vx * 0.35 * pushMultBullet)) * 100) / 100;
      const liftBullet = isShotgunBullet ? -0.8 : 0;
      const bulletImpVy = Math.round((isLegshot ? (-0.6 + liftBullet * 0.5) : (isHeadshot ? (-1.2 + liftBullet) : (-0.8 + liftBullet))) * 100) / 100;
      const relHitY = ((typeof GROUND_Y === 'number' && GROUND_Y > 0) ? GROUND_Y : (typeof groundY === 'number' ? groundY : hitPtY)) - hitPtY;

      dispatchWeaponNetworkDamage(closestChar, {
        damage: b.damage,
        isHeadshot,
        isTorsoShot,
        isLegshot: !!isLegshot,
        hitX: hitPtX,
        hitY: hitPtY,
        relHitY,
        impVx: clampedBulletImpVx,
        impVy: bulletImpVy,
        ragdollPushMult: pushMultBullet,
        weaponId: b.weaponId,
        bulletId: b.bulletId || null,
        shotBurstId: b.shotBurstId || null
      }, isNetConnected, isNetHost, { vx: clampedBulletImpVx, vy: bulletImpVy });

      const isShotgun = (b.weaponId === 'SHOTGUN' || b.weaponId === 'SAWED_OFF');
      const isSniperWep = (b.weaponId === 'SNIPER' || b.isSniper);
      const isRevolverWep = (b.weaponId === 'REVOLVER');
      const hitWeaponType = isSniperWep ? 'sniper' : (isShotgun ? 'shotgun' : (isRevolverWep ? 'revolver' : 'bullet'));
      const wasTargetAirborne = !closestChar.onGround;
      const hitKineticCtx = { weaponType: hitWeaponType, dirX: b.vx, dirY: b.vy, isAirborne: wasTargetAirborne, victimVx: closestChar.vx || 0, victimVy: closestChar.vy || 0 };

      // Odrzut kinetyczny celu (na ziemi vs w locie + gradacja broni)
      if (!closestChar.isDead && closestChar.hp > 0) {
        const pushFactor = b.bodyPush || (isShotgun ? 0.11 : (isRevolverWep ? 0.08 : 0.032));
        closestChar.vx += b.vx * pushFactor * (wasTargetAirborne ? 1.35 : 1.0);
        if (closestChar.isZombie) {
          closestChar.knockbackVx = (closestChar.knockbackVx || 0) + b.vx * (isShotgun ? 0.36 : 0.12);
          closestChar.hitStunTimer = isShotgun ? 0.22 : 0.08;
        }
        if (isShotgun) {
          closestChar.vy = wasTargetAirborne ? (closestChar.vy + b.vy * 0.10 - 0.65) : Math.min(closestChar.vy, -1.6);
          triggerScreenShake(1.6);
        } else if (isRevolverWep || isSniperWep) {
          closestChar.vy += wasTargetAirborne ? (b.vy * 0.06) : -0.4;
        }
      }

      if (isHeadshot) {
        if (!helmetAbsorbed) {
          spawnBulletSparks(hitPtX, hitPtY, '#ef4444', 8);
          spawnBloodSpurt(hitPtX, hitPtY, b.vx, b.vy, isSniperWep ? 16 : 12, isSniperWep ? 1.85 : 1.45, hitKineticCtx);
          playSound('hit_headshot', { x: hitPtX, y: hitPtY });
        }
        triggerScreenShake(isShotgun ? 4.5 : (isSniperWep ? 3.5 : 2.2));
      } else {
        if (!vestAbsorbed) {
          spawnBulletSparks(hitPtX, hitPtY, '#ef4444', 4);
          spawnBloodSpurt(hitPtX, hitPtY, b.vx, b.vy, isSniperWep ? 10 : (isShotgun ? 8 : 6), isSniperWep ? 1.65 : (isShotgun ? 1.25 : 0.95), hitKineticCtx);
          playSound('hit_flesh', { x: hitPtX, y: hitPtY });
        }
        if (isShotgun) triggerScreenShake(2.0);
      }

      // Dobicie lub postrzał leżącego zombie oczekującego na powstanie
      if (closestChar.isZombie && closestChar.isDead && closestChar.hasHead && !closestChar.decapitated) {
        const isSniper = (b.weaponId === 'SNIPER' || b.isSniper);
        const charVisuals = getCharVisuals(closestChar);

        if (isHeadshot) {
          // Definitywne uśmiercenie leżącego zombie strzałem w głowę!
          closestChar.hasHead = false;
          closestChar.decapitated = true;
          closestChar.severedHead = null;
          closestChar.reviveTimer = 0;
          closestChar.neckFountainTimer = 65;

          triggerHitstop(2);
          triggerScreenShake(isSniper ? 22 : (isShotgun ? 18 : 12));

          spawnHeadGib(
            closestChar.x + closestChar.w / 2,
            closestChar.y + closestChar.h - 12,
            b.vx * 0.65,
            -6.5,
            closestChar.facing,
            charVisuals
          );

          spawnBloodSpurt(hitPtX, hitPtY, b.vx, -2.5, 25, 1.4);
          spawnBloodFountain(closestChar.x + closestChar.w / 2, closestChar.y + closestChar.h - 8, closestChar.facing, 6);
          triggerCombatFeedBanner('KILL', '[DEKAPITACJA] ZOMBIE UŚMIERCONY STRZAŁEM W GŁOWĘ!');

          if (typeof window !== 'undefined') {
            if (typeof window.recordKill === 'function' && b.shooter === window.player) {
              window.recordKill(closestChar);
            }
            if (typeof window.registerKillstreakKill === 'function' && b.shooter === window.player) {
              window.registerKillstreakKill();
            }
          }
        } else {
          // Trafienie w korpus lub nogi leżącego zombie: zadaje obrażenia powalonemu ciału!
          if (closestChar.downedHp === undefined) closestChar.downedHp = 60;
          closestChar.downedHp -= totalDamage;
          closestChar.reviveTimer = Math.max(closestChar.reviveTimer, 3.5);

          spawnBloodSpurt(hitPtX, hitPtY, b.vx * 0.45, -1.5, 14, 1.1);
          spawnBloodDrip(hitPtX, hitPtY, (Math.random() - 0.5) * 2, -1.0, 4);

          // Gdy ciało powalonego zombie przyjmie wystarczająco dużo obrażeń w korpus, zostaje permanentnie rozszarpane!
          if (closestChar.downedHp <= 0) {
            closestChar.hasHead = false;
            closestChar.decapitated = true;
            closestChar.isGibbed = true;
            closestChar.reviveTimer = 0;
            closestChar.decayTimer = 15;
            spawnBloodFountain(closestChar.x + closestChar.w / 2, closestChar.y + closestChar.h - 6, closestChar.facing, 6);
            spawnBloodSpurt(hitPtX, hitPtY, b.vx * 0.7, -2.5, 20, 1.3);
            triggerScreenShake(isShotgun ? 14 : 8);
            triggerCombatFeedBanner('KILL', '[ROZSZARPANY] POWALONY ZOMBIE ZLIKWIDOWANY OGNIEM ZAPOROWYM!');

            if (typeof window !== 'undefined') {
              if (typeof window.recordKill === 'function' && b.shooter === window.player) {
                window.recordKill(closestChar);
              }
              if (typeof window.registerKillstreakKill === 'function' && b.shooter === window.player) {
                window.registerKillstreakKill();
              }
            }
          }
        }
      }

      // =====================================================================
      // OBSŁUGA ZGONU: REALISTYCZNY IMPULS RAGDOLLA I ROZRYWANIE KOŃCZYN
      // =====================================================================
      if (closestChar.hp <= 0 && !closestChar.isDead && !closestChar.isAcidDying && (!closestChar.acidDeath || !closestChar.acidDeath.active)) {
        closestChar.isDead = true;
        closestChar.killer = (b.shooter && b.shooter !== closestChar) ? b.shooter : closestChar.lastAttacker;
        closestChar.killerBulletId = (b.shooter && b.shooter !== closestChar) ? (b.bulletId || null) : null;
        closestChar.killedByHeadshot = Boolean(isHeadshot && !helmetAbsorbed);
        closestChar.respawnTimer = 180;
        closestChar.corpseAngle = 0;
        closestChar.corpseRotVel = 0;
        closestChar.torsoTiltVel = 0;
        closestChar.headBobVel = 0;
        closestChar.rotSpeed = 0;
        closestChar.spin = 0;
        closestChar.kickMode = 'GROUND';
        closestChar.kickState = 'IDLE';
        closestChar.bicycleTimer = 0;
        closestChar.spinVolleyTimer = 0;
        closestChar.scissorTimer = 0;
        closestChar.corpseFloorY = groundY;
        closestChar.isGibbed = false;

        // Inicjalizacja stanu uszkodzeń kończyn
        closestChar.dismembered = {
          armFront: false,
          armBack: false,
          legFront: false,
          legBack: false
        };

        closestChar.deathHitPoint = { x: hitPtX, y: hitPtY };
        closestChar.bleedTimer = 90;
        spawnBloodSpurt(hitPtX, hitPtY, b.vx * 0.45, -2.2, isHeadshot ? 24 : 16, 1.3);
        spawnBloodDrip(hitPtX, hitPtY, b.vx * 0.25 + (Math.random() - 0.5) * 1.5, -1.0, 6);

        // Realistyczny impuls kinetyczny trafienia – bez nienaturalnego katapultowania w górę
        const pushMult = Math.min(2.0, b.ragdollPushMult || (isShotgun ? 1.8 : 0.85));
        const clampedVx = Math.max(-13, Math.min(13, b.vx * 0.35 * pushMult));
        const liftBonus = isShotgun ? -0.8 : 0;

        if (isLegshot) {
          closestChar.deathImpulse = {
            vx: clampedVx + (Math.random() - 0.5) * 1.0,
            vy: -0.6 + liftBonus * 0.5
          };
        } else if (isHeadshot) {
          closestChar.deathImpulse = {
            vx: clampedVx * 1.05 + (Math.random() - 0.5) * 1.0,
            vy: -1.2 + liftBonus
          };
        } else {
          closestChar.deathImpulse = {
            vx: clampedVx + (Math.random() - 0.5) * 1.0,
            vy: -0.8 + liftBonus
          };
        }

        if (closestChar.isZombie || closestChar.isRemote) {
          closestChar.vx = closestChar.deathImpulse ? closestChar.deathImpulse.vx : clampedVx;
          closestChar.vy = closestChar.deathImpulse ? closestChar.deathImpulse.vy : -1.5;
          closestChar.onGround = false;
          closestChar.isJumping = false;
          closestChar.isJetpacking = false;
        }
        if (closestChar.isRemote) {
          closestChar._deathTimestamp = Date.now();
          closestChar._deathOriginX = closestChar.x;
          closestChar._deathOriginY = closestChar.y;
          closestChar._deathLifeEpoch = closestChar._lastLifeEpoch ?? 0;
          closestChar._hasAuthoritativeDeathImpulse = true;
          closestChar._ragdollDeathActive = false;
        }

        // Reset ragdolla wymusza świeżą inicjalizację z aktualnej pozycji
        closestChar.ragdoll = null;

        const shotDist = Math.hypot(hitPtX - (b.originX || hitPtX), hitPtY - (b.originY || hitPtY));
        const isSniper = (b.weaponId === 'SNIPER' || b.isSniper);
        const isMagnum = (b.weaponId === 'REVOLVER' || b.weaponId === 'MAGNUM');
        const isHeavyCaliber = isSniper || isShotgun || isMagnum;
        const charVisuals = getCharVisuals(closestChar);

        // Wyrzucenie trzymanej broni
        if (closestChar.currentWeapon) {
          const dropMult = isShotgun ? 0.35 : (isSniper ? 0.38 : 0.22);
          spawnDroppedWeapon(
            closestChar.x + closestChar.w / 2,
            closestChar.y + 28,
            b.vx * dropMult,
            -3.8 + (isShotgun ? -1.5 : (isSniper ? -2.0 : 0)),
            closestChar.currentWeapon,
            closestChar.facing,
            null,
            closestChar
          );
        }

        if (isHeadshot) {
          const effectiveWeaponId = isSniper ? 'SNIPER' : b.weaponId;
          if (shouldDecapitateHeadshot(closestChar, effectiveWeaponId, shotDist)) {
            // 1A. DEKAPITACJA (ciężkie kalibry / bliski strzał ze strzelby / zombie):
            closestChar.hasHead = false;
            closestChar.decapitated = true;
            closestChar.severedHead = null;
            closestChar.neckFountainTimer = 65;

            triggerHitstop(2);
            triggerScreenShake(isSniper ? 22 : (isShotgun ? 18 : 12));

            spawnHeadGib(
              closestChar.x + closestChar.w / 2,
              closestChar.y + 2,
              b.vx * 0.65,
              -6.5,
              closestChar.facing,
              charVisuals
            );

            spawnBloodSpurt(hitPtX, hitPtY, b.vx, -2.5, 25, 1.4);
            spawnBloodFountain(closestChar.x + closestChar.w / 2, closestChar.y + 14, closestChar.facing, 6);
          } else {
            // 1B. ŚMIERTELNY HEADSHOT BEZ ODRYWANIA GŁOWY (AK47, Glock, dalszy strzał ze strzelby, zwykłe Magnum):
            closestChar.hasHead = true;
            closestChar.decapitated = false;
            closestChar.severedHead = null;
            closestChar.neckFountainTimer = 0;
            closestChar.headBobVel = (b.vx >= 0 ? 1 : -1) * 0.45;

            triggerHitstop(2);
            triggerScreenShake(isMagnum ? 9 : 7);
            spawnBloodSpurt(hitPtX, hitPtY, b.vx * 0.75, -2.2, 22, 1.35);
          }

          if (closestChar.isZombie) {
            closestChar.reviveTimer = 0;
            triggerCombatFeedBanner('KILL', '[DEKAPITACJA] ZOMBIE UŚMIERCONY STRZAŁEM W GŁOWĘ!');
          }
          if (typeof window !== 'undefined' && closestChar.isZombie) {
            if (typeof window.recordKill === 'function' && b.shooter === window.player) {
              window.recordKill(closestChar);
            }
            if (typeof window.registerKillstreakKill === 'function' && b.shooter === window.player) {
              window.registerKillstreakKill();
            }
          }
        } else if (isLegshot) {
          // 2. ODERWANIE NOGI (Śmiertelny strzał w dolne kończyny)
          closestChar.hasHead = true;
          closestChar.decapitated = false;
          closestChar.severedHead = null;
          closestChar.neckFountainTimer = 0;
          if (!closestChar.isZombie) {
            closestChar.dismembered.legFront = true;
            spawnLimbGib('leg', hitPtX, hitPtY, b.vx, b.vy, closestChar.facing, charVisuals);
          } else {
            closestChar.dismembered.legFront = true;
            if (isShotgun || isSniper) closestChar.dismembered.legBack = true;
            closestChar.isCrawling = true;
            closestChar.h = 26;
            spawnLimbGib('leg', hitPtX, hitPtY, b.vx, b.vy, closestChar.facing, charVisuals);
          }

          triggerHitstop(2);
          triggerScreenShake(isSniper ? 20 : (isShotgun ? 16 : 9));

          spawnBloodFountain(closestChar.x + closestChar.w / 2, closestChar.y + 45, closestChar.facing, 5);
          spawnBloodSpurt(hitPtX, hitPtY, b.vx * 0.7, -2.0, 24, 1.4);

          if (closestChar.isZombie) {
            closestChar.reviveTimer = 4.0;
            closestChar.downedHp = 60;
            closestChar.riseTimer = 0;
            triggerCombatFeedBanner('KILL', '[POWALENIE] ZOMBIE POWALONY! WSTANIE ZA 4s!');
          }
        } else {
          // 3. TRAFIENIE W TORS / RAMIONA:
          closestChar.hasHead = true;
          closestChar.decapitated = false;
          closestChar.severedHead = null;
          closestChar.neckFountainTimer = 0;

          // Broń o potężnej sile kinetycznej (Snajperka Barrett .50, Strzelba, Magnum .44)
          // lub trafienie w strefę ramienia odrywa kończynę górną:
          const shouldSeverArm = isHeavyCaliber || (Math.random() < 0.55);
          if (shouldSeverArm && !closestChar.isZombie) {
            closestChar.dismembered.armFront = true;
            spawnLimbGib('arm', hitPtX, hitPtY, b.vx, b.vy, closestChar.facing, charVisuals);
            spawnBloodFountain(closestChar.x + closestChar.w / 2, closestChar.y + 16, closestChar.facing, 5);
            triggerHitstop(2);
            triggerScreenShake(isSniper ? 20 : (isShotgun ? 16 : 8));
          } else {
            triggerScreenShake(6);
          }
          spawnBloodSpurt(hitPtX, hitPtY, b.vx * 0.45, -1.5, 16, 1.1);

          if (closestChar.isZombie) {
            closestChar.reviveTimer = 4.0;
            closestChar.downedHp = 60;
            closestChar.riseTimer = 0;
            triggerCombatFeedBanner('KILL', '[POWALENIE] ZOMBIE POWALONY! WSTANIE ZA 4s!');
          }
        }
      }

      // =====================================================================
      // FIZYKA PENETRACJI / PRZEBIJANIE POSTACI (FLESH DRAG & EXIT WOUND)
      // =====================================================================
      const maxPierces = b.maxPierces || 0;
      const curPierces = b.pierces || 0;

      if (curPierces < maxPierces) {
        // Pocisk posiada jeszcze energię kinetyczną do przebicia ciała (Barrett .50 / Magnum .44)
        b.pierces = curPierces + 1;

        const fleshDrag = (b.fleshDrag !== undefined) ? b.fleshDrag : 0.75;
        const dmgMult = (b.fleshDamageMult !== undefined) ? b.fleshDamageMult : 0.70;

        // Wyhamowanie prędkości pocisku w tkankach (Flesh Drag):
        b.vx *= fleshDrag;
        b.vy *= fleshDrag;
        b.damage = Math.max(1, Math.round(b.damage * dmgMult));

        // Subtelne odchylenie toru lotu po trafieniu w kości/tkanki (+/- 1 stopień):
        const curSpd = Math.hypot(b.vx, b.vy);
        const curAng = Math.atan2(b.vy, b.vx) + (Math.random() - 0.5) * 0.035;
        b.vx = Math.cos(curAng) * curSpd;
        b.vy = Math.sin(curAng) * curSpd;

        // Dynamiczna rana wylotowa (Exit Wound) - strumień krwi i odłamków z tyłu postaci:
        const exitDir = b.vx >= 0 ? 1 : -1;
        const exitX = hitPtX + exitDir * 14;
        const exitY = hitPtY + (Math.random() - 0.5) * 6;
        spawnBloodSpurt(exitX, exitY, b.vx * 0.75, b.vy * 0.5 - 1.8, 20, 1.35);
        spawnBloodDrip(exitX, exitY, b.vx * 0.35, -1.0, 5);
        spawnBulletSparks(exitX, exitY, '#ef4444', 6);

        // Skorygowanie pozycji pocisku na pozostałą część klatki:
        b.x = hitPtX + b.vx * (1 - closestCharT);
        b.y = hitPtY + b.vy * (1 - closestCharT);
      } else {
        // Pocisk wyczerpał zdolność penetracji (lub jej nie posiadał) - pochłonięty przez ciało
        bullets.splice(i, 1);
        bulletDestroyed = true;
        break;
      }
    }

    if (bulletDestroyed) continue;

    if (mapHit && !bulletRicocheted) {
      spawnImpactVisuals(mapHit.x, mapHit.y, mapHit.nx, mapHit.ny, b.weaponId);
      bullets.splice(i, 1);
      continue;
    }
  }
}

