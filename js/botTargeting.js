// =========================================================================
// BOTTARGETING.JS - PROFILE BOTOW, TRUDNOSC, WYSZUKIWANIE CELOW, CELOWANIE I OSTRZAL
// Czysty modul bez importow zwrotnych do bot.js / player.js / obstacles.js
// =========================================================================

import { WEAPONS } from './weapons/transform.js';
import { deathmatchState, deathmatchConfig, isDeathmatchFFA } from './deathmatch/state.js';
import { camera } from './camera.js';
import { W, H } from './world/state.js';

export const BOT_CLASS_PROFILES = {
  RAPTOR: {
    name: 'CPL. RAPTOR',
    get weapon() { return WEAPONS?.SNIPER; },
    visuals: {
      headgearStyle: 'boonie',
      headgearColor: '#283618',
      torsoStyle: 'short_sleeve',
      pantsStyle: 'cargo_long',
      shoesStyle: 'combat_boots'
    }
  },
  STRIKER: {
    name: 'SGT. STRIKER',
    get weapon() { return WEAPONS?.AK47; },
    visuals: {
      headgearStyle: 'beret',
      headgearColor: '#1e293b',
      torsoStyle: 'long_sleeve',
      pantsStyle: 'cargo_long',
      shoesStyle: 'combat_boots'
    }
  },
  ENFORCER: {
    name: 'LT. ENFORCER',
    get weapon() { return WEAPONS?.SHOTGUN; },
    visuals: {
      headgearStyle: 'marcus_bandana',
      headgearColor: '#18181b',
      torsoStyle: 'sleeveless',
      pantsStyle: 'cargo_long',
      shoesStyle: 'combat_boots'
    }
  }
};

export const BOT_NAMES_BY_CLASS = {
  RAPTOR: ['CPL. RAPTOR', 'CAPT. RAPTOR', 'WO. RAPTOR', 'PVT. RAPTOR', 'SPEC. RAPTOR'],
  STRIKER: ['SGT. STRIKER', 'MAJ. STRIKER', 'LT. STRIKER', 'CPL. STRIKER', 'STAFF STRIKER'],
  ENFORCER: ['LT. ENFORCER', 'COL. ENFORCER', 'GEN. ENFORCER', 'SGT. ENFORCER', 'CHIEF ENFORCER']
};

export const BOT_PROFILES = [
  { name: 'SGT. STRIKER', classKey: 'STRIKER', get weapon() { return WEAPONS?.AK47; }, facing: -1, team: 'ORANGE' },
  { name: 'CPL. RAPTOR', classKey: 'RAPTOR', get weapon() { return WEAPONS?.SNIPER; }, facing: -1, team: 'ORANGE' },
  { name: 'LT. ENFORCER', classKey: 'ENFORCER', get weapon() { return WEAPONS?.SHOTGUN; }, facing: 1, team: 'ORANGE' },
  { name: 'PVT. VIPER', classKey: 'STRIKER', get weapon() { return WEAPONS?.AK47; }, facing: -1, team: 'ORANGE' },
  { name: 'MAJ. TITAN', classKey: 'ENFORCER', get weapon() { return WEAPONS?.SHOTGUN; }, facing: 1, team: 'ORANGE' },
  { name: 'SPEC. GHOST', classKey: 'RAPTOR', get weapon() { return WEAPONS?.SNIPER; }, facing: -1, team: 'ORANGE' },
  { name: 'COL. HAVOC', classKey: 'ENFORCER', get weapon() { return WEAPONS?.SHOTGUN; }, facing: 1, team: 'ORANGE' }
];

/**
 * Konfiguracja parametrow 3 poziomow trudnosci botow:
 * - easy: NOWY, przystepny poziom dla kazdego gracza (ludzki czas reakcji ~0.5s-0.75s, duzy rozrzut, brak granatow)
 * - medium: dawny poziom LATWY (zbalansowany, umiarkowany rozrzut, 3-strzalowe serie)
 * - hard: dawny poziom SREDNI (wymagajacy, taktyczny, bez nieludzkiego 1-klatkowego aimbota)
 */
export const BOT_DIFFICULTY_CONFIG = {
  easy: {
    decisionMin: 28,
    decisionMax: 44,       // 28-44 klatek (~0.46s - 0.73s reakcji)
    aimErrorMin: 30,
    aimErrorMax: 48,       // Duzy blad celowania: +/-30 deg do +/-48 deg
    aimLerp: 0.055,        // Plynny, powolny ruch celownika
    grenadeChance: 0.0,    // Brak granatow odlamkowych
    grenadeCooldown: 30.0,
    enforcerClimbCooldown: 300,
    enforcerStompCooldown: 340,
    strikerAirCooldown: 280,
    strikerGroundCooldown: 300,
    akBurstShots: 2,       // Krotkie 2-strzalowe serie z AK-47
    akBurstPause: 65,      // Dluga pauza (~1.1s) pomiedzy seriami
    shotHesitation: 20,    // Wahanie przed pociagnieciem za spust (~0.33s)
    kickChance: 0.35,      // Rzadkie kopniecia w zwarciu
    kitingEnabled: false   // Raptor nie ucieka wysoko w niebo
  },
  medium: {
    decisionMin: 14,
    decisionMax: 23,       // 14-23 klatek (~0.23s - 0.38s)
    aimErrorMin: 16,
    aimErrorMax: 28,       // Umiarkowany blad: +/-16 deg do +/-28 deg
    aimLerp: 0.11,         // Srednia szybkosc obrotu broni
    grenadeChance: 0.05,   // Sporadyczne granaty (5%)
    grenadeCooldown: 18.0,
    enforcerClimbCooldown: 190,
    enforcerStompCooldown: 210,
    strikerAirCooldown: 170,
    strikerGroundCooldown: 190,
    akBurstShots: 3,       // 3-strzalowe serie
    akBurstPause: 40,      // Srednia pauza (~0.66s)
    shotHesitation: 9,     // Krotkie wahanie (~0.15s)
    kickChance: 0.70,
    kitingEnabled: true
  },
  hard: {
    decisionMin: 6,
    decisionMax: 11,       // 6-11 klatek (~0.10s - 0.18s)
    aimErrorMin: 6,
    aimErrorMax: 14,       // Niewielki blad: +/-6 deg do +/-14 deg
    aimLerp: 0.18,         // Szybkie naprowadzanie celownika
    grenadeChance: 0.16,   // Taktyczne granaty (16%)
    grenadeCooldown: 12.0,
    enforcerClimbCooldown: 125,
    enforcerStompCooldown: 145,
    strikerAirCooldown: 110,
    strikerGroundCooldown: 125,
    akBurstShots: 4,       // Dlugie 4-strzalowe serie
    akBurstPause: 25,      // Krotka pauza (~0.4s)
    shotHesitation: 0,     // Blyskawiczny strzal bez wahania
    kickChance: 1.0,
    kitingEnabled: true
  }
};

export function getBotDifficultyConfig(botTarget) {
  if (typeof window !== 'undefined' && window.isMenuShowcase) {
    return BOT_DIFFICULTY_CONFIG.hard;
  }
  const d = botTarget?.difficulty || 'medium';
  return BOT_DIFFICULTY_CONFIG[d] || BOT_DIFFICULTY_CONFIG.medium;
}

/**
 * Sprawdza, czy bot znajduje sie w kadrze kamery gracza (na ekranie z bezpiecznym marginesem)
 * Zgodnie z zasada fair play boty nie moga atakowac gracza z ukrycia / zza krawedzi ekranu.
 */
export function isBotVisibleToPlayer(botTarget, margin = 24) {
  if (typeof window !== 'undefined' && window.isMenuShowcase) return true;
  if (!camera || typeof camera.x !== 'number' || typeof camera.y !== 'number') return true;
  if (!botTarget || typeof botTarget.x !== 'number' || typeof botTarget.y !== 'number') return false;
  const zoom = (typeof camera.zoom === 'number' && camera.zoom > 0) ? camera.zoom : 1;
  const viewW = camera.viewWidth || ((typeof W === 'number' ? W : 1920) / zoom);
  const viewH = camera.viewHeight || ((typeof H === 'number' ? H : 1080) / zoom);
  const camL = camera.x - margin;
  const camR = camera.x + viewW + margin;
  const camT = camera.y - margin;
  const camB = camera.y + viewH + margin;

  const botL = botTarget.x;
  const botR = botTarget.x + (botTarget.w || 24);
  const botT = botTarget.y;
  const botB = botTarget.y + (botTarget.h || 70);

  return (botR >= camL && botL <= camR && botB >= camT && botT <= camB);
}

/**
 * Wyszukuje wrogi cel dla bota (z pamiecia celu na ~14-20 klatek, unikajac skanowania O(N^2) co klatke)
 */
export function acquireBotEnemyTarget(botTarget, humanPlayer, allCombatants) {
  const isFFA = (typeof isDeathmatchFFA === 'function' ? isDeathmatchFFA() : false) ||
    (typeof deathmatchState !== 'undefined' && deathmatchState.mode === 'FFA') ||
    (typeof deathmatchConfig !== 'undefined' && deathmatchConfig.mode === 'FFA') ||
    (typeof window !== 'undefined' && window.deathmatchState?.mode === 'FFA');
  botTarget._targetScanTimer = (botTarget._targetScanTimer || 0) - 1;
  let targetEnemy = botTarget._lockedTarget;

  // Walidacja obecnego celu (lezacy powalony zombie nadal jest waznym celem do dobicia w glowe!)
  const isLockedLyingZombie = !!(targetEnemy && targetEnemy.isZombie && targetEnemy.isDead && targetEnemy.hasHead && !targetEnemy.decapitated);
  if (!targetEnemy || (targetEnemy.isDead && !isLockedLyingZombie) || (targetEnemy.isBot && !targetEnemy.active && !isLockedLyingZombie) || (!isFFA && !targetEnemy.isZombie && botTarget.team && targetEnemy.team && botTarget.team === targetEnemy.team)) {
    targetEnemy = null;
    botTarget._lockedTarget = null;
    botTarget._targetScanTimer = 0;
  }

  if (!targetEnemy || botTarget._targetScanTimer <= 0) {
    botTarget._targetScanTimer = 14 + Math.floor(Math.random() * 8);
    let closestDist = Infinity;
    let closestCand = (humanPlayer && !humanPlayer.isDead && (isFFA || !botTarget.team || !humanPlayer.team || botTarget.team !== humanPlayer.team)) ? humanPlayer : null;
    const botMidX = botTarget.x + botTarget.w / 2;
    const botMidY = botTarget.y + botTarget.h / 2;

    if (closestCand) {
      closestDist = Math.hypot((closestCand.x + closestCand.w / 2) - botMidX, (closestCand.y + closestCand.h / 2) - botMidY);
    }

    if (Array.isArray(allCombatants) && allCombatants.length > 0) {
      for (let i = 0; i < allCombatants.length; i++) {
        const c = allCombatants[i];
        const cIsLyingZombie = !!(c && c.isZombie && c.isDead && c.hasHead && !c.decapitated);
        if (!c || c === botTarget || (c.isDead && !cIsLyingZombie) || (c.isBot && !c.active && !cIsLyingZombie)) continue;
        if (!isFFA && !c.isZombie && botTarget.team && c.team && botTarget.team === c.team) continue;
        const d = Math.hypot((c.x + c.w / 2) - botMidX, (c.y + c.h / 2) - botMidY);
        if (d < closestDist) {
          closestDist = d;
          closestCand = c;
        }
      }
    }
    targetEnemy = closestCand;
    botTarget._lockedTarget = targetEnemy;
  }

  return targetEnemy;
}

/**
 * Dobor broni bota na bazie dystansu do wroga i klasy
 */
export function selectBotWeaponForRange(botTarget, distToEnemy, { isRaptor, isEnforcer }) {
  const curWepId = botTarget.currentWeapon?.id || 'AK47';
  if (isRaptor) {
    // Raptor: karabin wyborowy z histereza (zblizenie <= 180px -> AK-47, oddalenie >= 250px -> SNIPER)
    if (curWepId === 'SNIPER' && distToEnemy <= 180) {
      botTarget.currentWeapon = WEAPONS.AK47;
    } else if (curWepId !== 'SNIPER' && distToEnemy >= 250) {
      botTarget.currentWeapon = WEAPONS.SNIPER;
    }
  } else if (isEnforcer) {
    // Enforcer: strzelba w zwarciu (oddalenie >= 300px -> AK-47, zblizenie <= 220px -> SHOTGUN)
    if (curWepId === 'SHOTGUN' && distToEnemy >= 300) {
      botTarget.currentWeapon = WEAPONS.AK47;
    } else if (curWepId !== 'SHOTGUN' && distToEnemy <= 220) {
      botTarget.currentWeapon = WEAPONS.SHOTGUN;
    }
  } else {
    // Striker: karabinek uniwersalny (szarza <= 140px -> SHOTGUN, wycofanie >= 210px -> AK-47, daleki dystans > 520px -> SNIPER, powrot < 440px -> AK-47)
    if (curWepId === 'SHOTGUN' && distToEnemy >= 210) {
      botTarget.currentWeapon = WEAPONS.AK47;
    } else if (curWepId === 'SNIPER' && distToEnemy < 440) {
      botTarget.currentWeapon = WEAPONS.AK47;
    } else if (curWepId === 'AK47') {
      if (distToEnemy <= 140) botTarget.currentWeapon = WEAPONS.SHOTGUN;
      else if (distToEnemy > 520) botTarget.currentWeapon = WEAPONS.SNIPER;
    }
  }
}

/**
 * Celowanie i prowadzenie ognia przez bota
 */
export function updateBotAimAndFire(botTarget, targetEnemy, ctx, deps) {
  const { botCenterX, botCenterY, distToEnemy, diffCfg, canEngageTarget } = ctx;
  const { shootWeapon } = deps;

  let aimTargetX;
  let aimTargetY;
  if (targetEnemy) {
    if (canEngageTarget) {
      const isLyingZombie = !!(targetEnemy.isZombie && (targetEnemy.isDead || (targetEnemy.riseTimer && targetEnemy.riseTimer > 0.4)));
      const isEnemyDown = ((targetEnemy.staggerTimer > 0) || targetEnemy.isProne || isLyingZombie);
      const targetFacing = targetEnemy.facing || 1;
      aimTargetX = isLyingZombie ? (targetEnemy.x + targetEnemy.w / 2 + targetFacing * 18) : (targetEnemy.x + targetEnemy.w / 2);
      aimTargetY = isLyingZombie ? (targetEnemy.y + (targetEnemy.h || 70) - 8) : (isEnemyDown ? (targetEnemy.y + 8) : (targetEnemy.y + targetEnemy.h / 2));
    } else {
      // Bot poza zasiegiem widzenia gracza: patrzy przed siebie w strone marszu
      const lookDir = Math.sign((targetEnemy.x + targetEnemy.w / 2) - botCenterX) || botTarget.facing || 1;
      aimTargetX = botCenterX + lookDir * 160;
      aimTargetY = botCenterY;
    }
  } else {
    aimTargetX = botCenterX + (botTarget.facing || 1) * 160;
    aimTargetY = botCenterY;
  }

  const dxAim = aimTargetX - botCenterX;
  const dyAim = aimTargetY - botCenterY;
  const baseAngle = Math.atan2(dyAim, dxAim);
  const finalAimAngle = baseAngle + (botTarget.aimErrorAngle || 0);

  const aimDist = 160;
  const desiredAimX = botCenterX + Math.cos(finalAimAngle) * aimDist;
  const desiredAimY = botCenterY + Math.sin(finalAimAngle) * aimDist;

  if (typeof botTarget.aimX !== 'number' || isNaN(botTarget.aimX)) botTarget.aimX = desiredAimX;
  if (typeof botTarget.aimY !== 'number' || isNaN(botTarget.aimY)) botTarget.aimY = desiredAimY;

  const aimLerp = diffCfg.aimLerp || 0.11;
  botTarget.aimX += (desiredAimX - botTarget.aimX) * aimLerp;
  botTarget.aimY += (desiredAimY - botTarget.aimY) * aimLerp;

  // 6. OSTRZAL BOTA
  const isLyingZombieTarget = !!(targetEnemy && targetEnemy.isZombie && targetEnemy.isDead && targetEnemy.hasHead && !targetEnemy.decapitated);
  if (targetEnemy && (!targetEnemy.isDead || isLyingZombieTarget)) {
    if (canEngageTarget) {
      const isLyingZombie = !!(targetEnemy.isZombie && (targetEnemy.isDead || (targetEnemy.riseTimer && targetEnemy.riseTimer > 0.4)));
      const isEnemyDown = ((targetEnemy.staggerTimer > 0) || targetEnemy.isProne || isLyingZombie);
      const targetFacing = targetEnemy.facing || 1;
      const enemyCenterX = isLyingZombie ? (targetEnemy.x + targetEnemy.w / 2 + targetFacing * 18) : (targetEnemy.x + targetEnemy.w / 2);
      const enemyCenterY = isLyingZombie ? (targetEnemy.y + (targetEnemy.h || 70) - 8) : (isEnemyDown ? (targetEnemy.y + 8) : (targetEnemy.y + targetEnemy.h / 2));
      const shooterOriginY = botTarget.y + 20;

      const angleToEnemy = Math.atan2(enemyCenterY - shooterOriginY, enemyCenterX - botCenterX);
      const currentAimAngle = Math.atan2(botTarget.aimY - shooterOriginY, botTarget.aimX - botCenterX);

      let angleDiff = Math.abs(currentAimAngle - finalAimAngle);
      let guardAngle = 0;
      while (angleDiff > Math.PI && ++guardAngle < 20) angleDiff = Math.abs(angleDiff - Math.PI * 2);

      let directDiff = Math.abs(currentAimAngle - angleToEnemy);
      let guardDirect = 0;
      while (directDiff > Math.PI && ++guardDirect < 20) directDiff = Math.abs(directDiff - Math.PI * 2);

      const toleranceRad = (botTarget.currentWeapon === WEAPONS.SNIPER ? 10 : 16) * (Math.PI / 180);
      const isAimedAtEnemy = (angleDiff <= toleranceRad) || (directDiff <= toleranceRad);

      if (isAimedAtEnemy) {
        if (!botTarget._aimLocked) {
          botTarget._aimLocked = true;
          botTarget.shootHesitationTimer = diffCfg.shotHesitation || 0;
        }

        const canPullTrigger = (botTarget.shootHesitationTimer <= 0);

        if (canPullTrigger) {
          botTarget.shootPoseTimer = Math.max(botTarget.shootPoseTimer || 0, 25);
          if (botTarget.currentWeapon === WEAPONS.AK47) {
            if (botTarget.burstShotsRemaining > 0) {
              if (botTarget.shootCooldown <= 0) {
                shootWeapon(botTarget, botTarget.currentWeapon);
                botTarget.burstShotsRemaining--;
                if (botTarget.burstShotsRemaining <= 0) {
                  botTarget.burstPauseTimer = diffCfg.akBurstPause;
                }
              }
            } else if (botTarget.burstPauseTimer <= 0 && botTarget.shootCooldown <= 0) {
              botTarget.burstShotsRemaining = diffCfg.akBurstShots;
              shootWeapon(botTarget, botTarget.currentWeapon);
              botTarget.burstShotsRemaining--;
            }
          } else if (botTarget.currentWeapon === WEAPONS.SHOTGUN) {
            if (distToEnemy < 180 && botTarget.shootCooldown <= 0) {
              shootWeapon(botTarget, botTarget.currentWeapon);
              if (botTarget.difficulty === 'easy') {
                botTarget.shootCooldown = Math.max(botTarget.shootCooldown || 0, 35);
              }
            }
          } else if (botTarget.currentWeapon === WEAPONS.SNIPER) {
            if (botTarget.shootCooldown <= 0) {
              shootWeapon(botTarget, botTarget.currentWeapon);
              if (botTarget.difficulty === 'easy') {
                botTarget.shootCooldown = Math.max(botTarget.shootCooldown || 0, 45);
              }
            }
          } else if (botTarget.currentWeapon?.id === 'FLAMETHROWER' || botTarget.currentWeapon?.isFlamethrower) {
            if (distToEnemy < 260 && botTarget.shootCooldown <= 0) {
              shootWeapon(botTarget, botTarget.currentWeapon);
            }
          } else if (botTarget.currentWeapon?.id === 'MINIGUN') {
            botTarget.isShooting = true;
            if (distToEnemy < 380 && botTarget.shootCooldown <= 0) {
              shootWeapon(botTarget, botTarget.currentWeapon);
            }
          } else {
            if (botTarget.shootCooldown <= 0) {
              shootWeapon(botTarget, botTarget.currentWeapon);
            }
          }
        }
      } else {
        botTarget._aimLocked = false;
      }
    } else {
      // Bot jest poza polem widzenia gracza - nie prowadzi ognia
      botTarget.isShooting = false;
      botTarget.burstShotsRemaining = 0;
      botTarget._aimLocked = false;
    }
  }
}
