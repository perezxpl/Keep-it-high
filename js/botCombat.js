// =========================================================================
// BOTCOMBAT.JS - UMIEJETNOSCI KLASOWE, JETPACK, STRAFE, GRANATY I KOPNIAKI BOTA
// Czysty modul bez importow zwrotnych do bot.js / player.js / botNavigation.js
// =========================================================================

import { WEAPONS } from './weapons/transform.js';
import { getJetpackFlamePalette } from './player/jetpack.js';

/**
 * Taktyczny rzut granatem odlamkowym przez bota
 */
export function tryBotGrenadeThrow(botTarget, targetEnemy, ctx, deps) {
  const { canEngageTarget, distToEnemy, diffCfg } = ctx;
  const { throwTacticalGrenade } = deps;

  if (targetEnemy && !targetEnemy.isDead && (botTarget.grenadeCooldown <= 0)) {
    if (canEngageTarget && distToEnemy >= 230 && distToEnemy <= 520 && botTarget.decisionTimer <= 1) {
      const grenadeRoll = Math.random();
      if (diffCfg.grenadeChance > 0 && grenadeRoll < diffCfg.grenadeChance) {
        throwTacticalGrenade(botTarget, targetEnemy.x + targetEnemy.w / 2, targetEnemy.y + targetEnemy.h / 2);
        botTarget.grenadeCooldown = diffCfg.grenadeCooldown;
      }
    }
  }
}

/**
 * Umiejetnosci specjalne klas: Enforcer (Blast Jump & Ground Slam) oraz Striker (Rocket Boots Dash)
 */
export function updateBotClassAbilities(botTarget, targetEnemy, bKeys, ctx, deps) {
  const {
    isAirborne,
    isEnforcer,
    isStriker,
    botCenterX,
    botCenterY,
    distToEnemy,
    diffCfg,
    isA1,
    isA2,
    isA3,
    currentArenaId,
    spawnGrass
  } = ctx;
  const {
    triggerEnforcerBlastJump,
    triggerEnforcerGroundSlam,
    triggerStrikerAirDash,
    triggerStrikerGroundDash,
    getSafeSurfaceBelow
  } = deps;

  // A. KLASA CIEZKA: ENFORCER - KINETIC PISTON LEAP (BLAST JUMP) & GROUND SLAM
  if (isEnforcer) {
    if (botTarget.onGround && !botTarget.isJumping && botTarget.enforcerBlastCooldown <= 0) {
      let shouldBlast = false;
      let bDirX = 0;

      // 1. Tapniecie kinetyczne i fala uderzeniowa w walce wrecz
      if (targetEnemy && !targetEnemy.isDead && distToEnemy < 100) {
        shouldBlast = true;
        bDirX = Math.sign(targetEnemy.x - botCenterX) * 0.6;
      }
      // 2. Awaryjna ucieczka przed kwasem / rwaca rzeka / otchlania chmur
      else if ((isA2 && botTarget.y > 900) || (isA3 && botCenterX >= 1540 && botCenterX <= 2860 && botTarget.y > 1150) || (isA1 && botTarget.y > 3450)) {
        shouldBlast = true;
        bDirX = (botCenterX < 2000 ? 1.0 : -1.0);
      }

      if (shouldBlast) {
        triggerEnforcerBlastJump(botTarget, bDirX, spawnGrass);
        bKeys.up = false;
        botTarget.enforcerBlastCooldown = diffCfg.enforcerStompCooldown;
      }
    } else if (isAirborne && !botTarget.isGroundSlamming && (!botTarget.enforcerGroundSlamCooldown || botTarget.enforcerGroundSlamCooldown <= 0) && (botTarget.vy || 0) > -1.5) {
      // Tapniecie z powietrza (Ground Slam / Meteor Drop) celowane prosto w dol na pozycje wroga
      if (targetEnemy && !targetEnemy.isDead) {
        const enemyMidX = targetEnemy.x + (targetEnemy.w || 24) * 0.5;
        const xDiff = enemyMidX - botCenterX;
        const yDiff = targetEnemy.y - botTarget.y;
        if (Math.abs(xDiff) < 42 && yDiff > 50 && yDiff < 320) {
          botTarget.vx = Math.sign(xDiff) * Math.min(2.0, Math.abs(xDiff) * 0.08);
          triggerEnforcerGroundSlam(botTarget);
          botTarget.enforcerGroundSlamCooldown = 180;
        }
      }
    }
  }

  // B. KLASA SREDNIA: STRIKER - ROCKET BOOTS (AIR DASH & GROUND DASH)
  if (isStriker && botTarget.strikerDashCooldown <= 0) {
    const isAirborneNow = botTarget.isJumping || !botTarget.onGround;
    const isGroundedNow = botTarget.onGround && !botTarget.isJumping;

    // 1. Air Dash w powietrzu (wymaga >= 50 paliwa)
    if (isAirborneNow && (botTarget.jetFuel || 0) >= 50) {
      let triggerAir = false;
      let nx = 0;
      let ny = 0;

      // Szarza powietrzna na przeciwnika z rakietowym przyspieszeniem
      if (targetEnemy && !targetEnemy.isDead && distToEnemy >= 120 && distToEnemy <= 380) {
        const dxE = (targetEnemy.x + targetEnemy.w / 2) - botCenterX;
        const dyE = (targetEnemy.y + targetEnemy.h / 2) - botCenterY;
        const dMag = Math.hypot(dxE, dyE) || 1;
        nx = dxE / dMag;
        ny = Math.max(-0.8, Math.min(0.6, dyE / dMag));
        triggerAir = true;
      }
      // Awaryjny doskok do bezpiecznej kladki nad kwasem/woda/proznia
      else {
        const safeUnder = isAirborneNow ? getSafeSurfaceBelow(botCenterX, botTarget.y + botTarget.h + 8, currentArenaId) : null;
        if (safeUnder === null && (botTarget.vy || 0) > -1.0) {
          const isA4 = (currentArenaId === 'ARENA_4' || currentArenaId === 'arena-4' || currentArenaId === 'USS_TITAN' || currentArenaId === 'TITAN' || currentArenaId === 'LOTNISKOWIEC' || currentArenaId === 'OIL_RIG_TYPHOON' || currentArenaId === 'TYPHOON' || currentArenaId === 'TYFON' || currentArenaId === 'OIL_RIG' || currentArenaId === 'SPACE_STATION' || currentArenaId === 'ARES');
          const centerNavX = isA4 ? 1600 : 2000;
          nx = (botCenterX < centerNavX ? 1 : -1) * 0.85;
          ny = -0.52;
          triggerAir = true;
        }
      }

      if (triggerAir) {
        botTarget.jetFuel = Math.max(0, botTarget.jetFuel - 50);
        triggerStrikerAirDash(botTarget, nx, ny, 1.0);
        botTarget.strikerDashCooldown = diffCfg.strikerAirCooldown;
      }
    }
    // 2. Ground Dash na ziemi (dopalacz rakietowy w butach)
    else if (isGroundedNow && (botTarget.jetFuel || 0) >= 15) {
      let triggerGround = false;
      let gDir = 0;

      if (targetEnemy && !targetEnemy.isDead && distToEnemy > 280) {
        gDir = Math.sign(targetEnemy.x - botCenterX) || botTarget.facing || 1;
        triggerGround = true;
      } else if (targetEnemy && !targetEnemy.isDead && botTarget.hp < 35 && distToEnemy < 180) {
        gDir = -Math.sign(targetEnemy.x - botCenterX) || -botTarget.facing || -1;
        triggerGround = true;
      }

      if (triggerGround && gDir !== 0) {
        botTarget.jetFuel = Math.max(0, botTarget.jetFuel - 15);
        triggerStrikerGroundDash(botTarget, gDir, 'STICK', 1.0);
        botTarget.strikerDashCooldown = diffCfg.strikerGroundCooldown;
      }
    }
  }
}

/**
 * Lot jetpackiem i naped odrzutowy bota (ewakuacja, wspinaczka, kiting Raptora)
 */
export function updateBotJetpackFlight(botTarget, targetEnemy, bKeys, ctx, deps) {
  const {
    isEnforcer,
    isRaptor,
    isAirborne,
    isA1,
    isA2,
    isA3,
    isA5,
    currentArenaId,
    botCenterX,
    targetY,
    isUnderFigure,
    distToEnemy,
    diffCfg,
    acidHazardY
  } = ctx;
  const {
    shouldBotJetpackAssistStep,
    getSafeSurfaceBelow,
    getJetpackNozzlePos,
    spawnJetpackSparks
  } = deps;

  let wantsJetpack = false;

  // Enforcer nie posiada jetpacka
  if (!isEnforcer && isAirborne && (botTarget.jetFuel || 0) > 4) {
    // A. Awaryjny ciag ratunkowy przed kwasem (Arena 2)
    if (isA2) {
      if (botTarget.y + botTarget.h > acidHazardY - 170) {
        wantsJetpack = true;
      }
    }
    // B. Awaryjny ciag ratunkowy przed utonieciem w rzece (Arena 3)
    else if (isA3) {
      if (botCenterX >= 1540 && botCenterX <= 2860 && botTarget.y + botTarget.h > 1200) {
        wantsJetpack = true;
      }
    }
    // B2. Awaryjny ciag ratunkowy przed chmurami / otchlania (Arena 1)
    else if (isA1) {
      if (botTarget.y + botTarget.h > 3550) {
        wantsJetpack = true;
      }
    }

    // C. Wspinaczka ku platformie znajdujacej sie powyzej (zablokowana pod figurami)
    if ((targetY < botTarget.y - 45 && !isUnderFigure) || shouldBotJetpackAssistStep(botTarget, bKeys, isUnderFigure, isA5)) {
      wantsJetpack = true;
    }

    // D. Pokonywanie przepasci w powietrzu
    const safeDirectlyUnder = getSafeSurfaceBelow(botCenterX, botTarget.y + botTarget.h + 8, currentArenaId);
    if (safeDirectlyUnder === null && (botTarget.vy || 0) > -1.2) {
      wantsJetpack = true;
      const isA4 = (currentArenaId === 'ARENA_4' || currentArenaId === 'arena-4' || currentArenaId === 'USS_TITAN' || currentArenaId === 'TITAN' || currentArenaId === 'LOTNISKOWIEC' || currentArenaId === 'OIL_RIG_TYPHOON' || currentArenaId === 'TYPHOON' || currentArenaId === 'TYFON' || currentArenaId === 'OIL_RIG' || currentArenaId === 'SPACE_STATION' || currentArenaId === 'ARES');
      if (isA1 && !isUnderFigure) {
        // Steruj ku najblizszej z 6 gor Planszy Areny 1, omijajac otchlan chmur
        const mountCenters = [1090, 2990, 780, 2800, 1160, 3140];
        let targetMountX = mountCenters[0];
        let bestDist = Infinity;
        for (let mi = 0; mi < mountCenters.length; mi++) {
          const d = Math.abs(botCenterX - mountCenters[mi]);
          if (d < bestDist) {
            bestDist = d;
            targetMountX = mountCenters[mi];
          }
        }
        if (botCenterX > targetMountX + 60) {
          bKeys.left = true;
          bKeys.right = false;
        } else if (botCenterX < targetMountX - 60) {
          bKeys.right = true;
          bKeys.left = false;
        }
      } else if (isA4) {
        // Natychmiast steruj w strone platformy pokladu (centrum X: 1600), aby nie wpasc do oceanu
        if (botCenterX > 1650) {
          bKeys.left = true;
          bKeys.right = false;
        } else if (botCenterX < 1550) {
          bKeys.right = true;
          bKeys.left = false;
        }
      }
    }

    // E. Klasa Lekka: RAPTOR - Aerial Superiority, Kiting i Hovering
    if (isRaptor && diffCfg.kitingEnabled !== false) {
      if (targetEnemy && !targetEnemy.isDead) {
        // Kiting w zwarciu: ucieczka w gore i w tyl przed wrogiem
        if (distToEnemy < 125 && !isUnderFigure) {
          bKeys.up = true;
          wantsJetpack = true;
          if (targetEnemy.x > botCenterX) {
            bKeys.left = true;
            bKeys.right = false;
          } else {
            bKeys.right = true;
            bKeys.left = false;
          }
        }
        // Utrzymywanie przewagi wysokosci i zawis
        else if (botTarget.y > targetEnemy.y - 110 && !isUnderFigure) {
          wantsJetpack = true;
        }
        if (botTarget.y < targetEnemy.y - 60 && (botTarget.vy || 0) > 0.1 && !isUnderFigure) {
          botTarget.vy = Math.min(botTarget.vy * 0.45, 0.35);
          wantsJetpack = true;
        }
      }
    }
  }

  if (wantsJetpack) {
    botTarget.isJetpacking = true;
    botTarget.jetpackPower = 1.0;
    botTarget.vy = Math.max(-6.8, (botTarget.vy || 0) - 0.72);
    botTarget.jetFuel = Math.max(0, (botTarget.jetFuel || 0) - 0.70);

    const nozzle = getJetpackNozzlePos(botTarget);
    const flameCol = (botTarget.team === 'CYAN') ? '#00e5ff' : '#f97316';
    const flameColors = getJetpackFlamePalette(flameCol).particles;
    spawnJetpackSparks(nozzle.x, nozzle.y, botTarget.facing, 2, flameColors, botTarget.vx || 0, botTarget.vy || 0, nozzle.angle);
  } else {
    botTarget.isJetpacking = false;
    botTarget.jetpackPower = 0;
  }
}

/**
 * Strafe bojowy i taktyczne kucanie w walce
 */
export function updateBotCombatStrafe(botTarget, targetEnemy, bKeys, { distToEnemy }) {
  if (targetEnemy && !targetEnemy.isDead) {
    // W trybie bojowym: taktyczne manewry w zaleznosci od posiadanej broni
    if (botTarget.idleDecisionTimer <= 0) {
      botTarget.idleDecisionTimer = Math.floor(Math.random() * 45 + 30);
      if (botTarget.currentWeapon === WEAPONS.SNIPER) {
        // Snajper kuca dla stabilizacji celownika laserowego
        if (distToEnemy > 280 && Math.random() < 0.45) {
          bKeys.down = true;
          botTarget.crouchTimer = Math.floor(Math.random() * 35 + 25);
        }
      } else if (botTarget.currentWeapon === WEAPONS.AK47) {
        // Karabinek szturmowy: krotkie serie strafe lewo-prawo
        botTarget.strafeDir = Math.random() < 0.5 ? -1 : 1;
        botTarget.strafeTimer = Math.floor(Math.random() * 16 + 10);
      }
    }

    if (botTarget.strafeTimer > 0) {
      if (botTarget.strafeDir > 0) {
        bKeys.right = true;
        bKeys.left = false;
      } else if (botTarget.strafeDir < 0) {
        bKeys.left = true;
        bKeys.right = false;
      }
    }
  }
}

/**
 * Spartan Melee Kick wykonywany przez bota w zwarciu
 */
export function tryBotSpartanKick(botTarget, targetEnemy, ctx, deps) {
  const { hitReach, hipX, hipY, diffCfg, meleeTargets } = ctx;
  const { executeReleaseKick } = deps;

  if (targetEnemy && !targetEnemy.isDead) {
    // Tryb Deathmatch: Spartan Kick wrecz we wroga
    const isTargetVulnerableToKick = !(targetEnemy.staggerTimer > 0) && !((targetEnemy.staggerImmunityTimer || 0) > 0) && !targetEnemy.isProne;
    const distToEnemyFromHip = Math.hypot((targetEnemy.x + targetEnemy.w / 2) - hipX, (targetEnemy.y + targetEnemy.h / 2) - hipY);
    if (distToEnemyFromHip <= hitReach + 20 && isTargetVulnerableToKick) {
      if (!botTarget.isCharging && botTarget.kickState === 'IDLE' && botTarget.kickCooldown <= 0) {
        if (Math.random() < (diffCfg.kickChance !== undefined ? diffCfg.kickChance : 0.70)) {
          botTarget.isCharging = true;
          botTarget.chargePower = 0;
          botTarget.chargeTarget = Math.random() * 0.40 + 0.45;
        }
      } else if (botTarget.isCharging) {
        if (botTarget.chargePower >= botTarget.chargeTarget) {
          executeReleaseKick(botTarget, meleeTargets);
        }
      }
    } else if (botTarget.isCharging) {
      if (isTargetVulnerableToKick) {
        executeReleaseKick(botTarget, meleeTargets);
      } else {
        botTarget.isCharging = false;
        botTarget.chargePower = 0;
      }
    }
  }
}
