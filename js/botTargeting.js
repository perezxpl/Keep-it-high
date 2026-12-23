// =========================================================================
// BOTTARGETING.JS - PROFILE BOTOW, 3 POZIOMY TRUDNOSCI, REAKCJA, LOS I OSTRZAL
// Czysty modul bez importow zwrotnych do bot.js / player.js / obstacles.js
// =========================================================================

import { WEAPONS, reloadWeapon, getWeaponAmmo } from './weapons/transform.js';
import { deathmatchState, deathmatchConfig, isDeathmatchFFA } from './deathmatch/state.js';
import { camera } from './camera.js';
import { W, H } from './world/state.js';

export const DEFAULT_OPEN_MATCH_DIFFICULTY = 'medium';

export const BOT_DIFFICULTY_TO_LEVEL = {
  easy: 1,
  medium: 2,
  hard: 3
};

export const BOT_LEVEL_TO_DIFFICULTY = {
  1: 'easy',
  2: 'medium',
  3: 'hard'
};

export function normalizeBotDifficulty(diff) {
  if (diff === 1 || diff === '1' || diff === 'easy' || diff === 'latwy' || diff === 'rekrut') {
    return 'easy';
  }
  if (diff === 3 || diff === '3' || diff === 'hard' || diff === 'trudny' || diff === 'veteran' || diff === 'elita') {
    return 'hard';
  }
  return DEFAULT_OPEN_MATCH_DIFFICULTY;
}

const ASSAULT_BOT_PROFILE = {
  name: 'SGT. VANCE',
  role: 'ASSAULT',
  get weapon() { return WEAPONS?.AK47; },
  visuals: {
    headgearStyle: 'beret',
    headgearColor: '#1e293b',
    hairStyle: 'short_military',
    femaleHairStyle: 'ponytail',
    torsoStyle: 'long_sleeve',
    pantsStyle: 'cargo_long',
    shoesStyle: 'combat_boots'
  }
};

const RECON_BOT_PROFILE = {
  name: 'CPL. NOVA',
  role: 'RECON',
  get weapon() { return WEAPONS?.SNIPER; },
  visuals: {
    headgearStyle: 'boonie',
    headgearColor: '#283618',
    hairStyle: 'buzzcut',
    femaleHairStyle: 'ponytail',
    torsoStyle: 'short_sleeve',
    pantsStyle: 'cargo_long',
    shoesStyle: 'combat_boots'
  }
};

const BREACHER_BOT_PROFILE = {
  name: 'LT. MERCER',
  role: 'BREACHER',
  get weapon() { return WEAPONS?.SHOTGUN; },
  visuals: {
    headgearStyle: 'marcus_bandana',
    headgearColor: '#18181b',
    hairStyle: 'short_military',
    femaleHairStyle: 'bob_tactical',
    torsoStyle: 'sleeveless',
    pantsStyle: 'cargo_long',
    shoesStyle: 'combat_boots'
  }
};

export const BOT_CLASS_PROFILES = {
  ASSAULT: ASSAULT_BOT_PROFILE,
  RECON: RECON_BOT_PROFILE,
  BREACHER: BREACHER_BOT_PROFILE,
  // Wsteczne aliasy konfiguracji uzbrojenia (bez starych nazw klasowych)
  STRIKER: ASSAULT_BOT_PROFILE,
  RAPTOR: RECON_BOT_PROFILE,
  ENFORCER: BREACHER_BOT_PROFILE
};

export const BOT_CALLSIGN_POOL = [
  'SGT. VANCE',
  'CPL. NOVA',
  'LT. MERCER',
  'SPEC. VALKYRIE',
  'MAJ. TITAN',
  'CPL. ASTRA',
  'COL. HAVOC',
  'PVT. VIPER',
  'SPEC. GHOST',
  'CAPT. KOWALSKI'
];

export const BOT_NAMES_BY_CLASS = {
  ASSAULT: BOT_CALLSIGN_POOL,
  RECON: BOT_CALLSIGN_POOL,
  BREACHER: BOT_CALLSIGN_POOL,
  STRIKER: BOT_CALLSIGN_POOL,
  RAPTOR: BOT_CALLSIGN_POOL,
  ENFORCER: BOT_CALLSIGN_POOL
};

export const BOT_PROFILES = [
  { name: 'SGT. VANCE', role: 'ASSAULT', gender: 'male', get weapon() { return WEAPONS?.AK47; }, facing: -1, team: 'ORANGE' },
  { name: 'CPL. NOVA', role: 'RECON', gender: 'female', get weapon() { return WEAPONS?.SNIPER; }, facing: -1, team: 'ORANGE' },
  { name: 'LT. MERCER', role: 'BREACHER', gender: 'male', get weapon() { return WEAPONS?.SHOTGUN; }, facing: 1, team: 'ORANGE' },
  { name: 'SPEC. VALKYRIE', role: 'ASSAULT', gender: 'female', get weapon() { return WEAPONS?.AK47; }, facing: -1, team: 'ORANGE' },
  { name: 'MAJ. TITAN', role: 'BREACHER', gender: 'male', get weapon() { return WEAPONS?.SHOTGUN; }, facing: 1, team: 'ORANGE' },
  { name: 'CPL. ASTRA', role: 'RECON', gender: 'female', get weapon() { return WEAPONS?.SNIPER; }, facing: -1, team: 'ORANGE' },
  { name: 'COL. HAVOC', role: 'BREACHER', gender: 'male', get weapon() { return WEAPONS?.SHOTGUN; }, facing: 1, team: 'ORANGE' }
];

/**
 * Skalibrowane profile 3 poziomow trudnosci (1: easy, 2: medium, 3: hard)
 * Kazdy poziom ma sprawna nawigacje i ludzki czas reakcji (> 0 ms).
 */
export const BOT_DIFFICULTY_CONFIG = {
  easy: {
    level: 1,
    reactionFramesMin: 19,  // ~320 ms @ 60 FPS
    reactionFramesMax: 26,  // ~440 ms @ 60 FPS
    memoryFrames: 108,      // ~1.8 s
    decisionMin: 22,
    decisionMax: 34,
    aimErrorMin: 16,
    aimErrorMax: 28,
    aimLerp: 0.065,
    aimFocusRate: 0.25,
    aimMinFloorDeg: 11.0,
    leadPrediction: 0.0,
    grenadeChance: 0.04,
    grenadeCooldown: 22.0,
    barrelHuntChance: 0.10,
    strafeFreq: 0.25,
    hazardDelayFrames: 16,
    flankAggression: 0.35,
    lootSearchRange: 200,
    enforcerClimbCooldown: 260,
    enforcerStompCooldown: 300,
    strikerAirCooldown: 250,
    strikerGroundCooldown: 270,
    akBurstShots: 2,
    akBurstPause: 52,
    shotHesitation: 14,
    kickChance: 0.35,
    kitingEnabled: false
  },
  medium: {
    level: 2,
    reactionFramesMin: 11,  // ~183 ms @ 60 FPS
    reactionFramesMax: 16,  // ~267 ms @ 60 FPS
    memoryFrames: 168,      // ~2.8 s
    decisionMin: 12,
    decisionMax: 20,
    aimErrorMin: 7,
    aimErrorMax: 15,
    aimLerp: 0.125,
    aimFocusRate: 0.55,
    aimMinFloorDeg: 4.5,
    leadPrediction: 0.38,
    grenadeChance: 0.14,
    grenadeCooldown: 14.0,
    barrelHuntChance: 0.45,
    strafeFreq: 0.62,
    hazardDelayFrames: 7,
    flankAggression: 0.70,
    lootSearchRange: 360,
    enforcerClimbCooldown: 180,
    enforcerStompCooldown: 200,
    strikerAirCooldown: 160,
    strikerGroundCooldown: 180,
    akBurstShots: 3,
    akBurstPause: 32,
    shotHesitation: 7,
    kickChance: 0.72,
    kitingEnabled: true
  },
  hard: {
    level: 3,
    reactionFramesMin: 7,   // ~117 ms @ 60 FPS (NIGDY 0 ms!)
    reactionFramesMax: 10,  // ~167 ms @ 60 FPS
    memoryFrames: 228,      // ~3.8 s
    decisionMin: 6,
    decisionMax: 11,
    aimErrorMin: 2.8,
    aimErrorMax: 7.0,
    aimLerp: 0.195,
    aimFocusRate: 0.85,
    aimMinFloorDeg: 2.2,
    leadPrediction: 0.78,
    grenadeChance: 0.30,
    grenadeCooldown: 9.5,
    barrelHuntChance: 0.88,
    strafeFreq: 0.90,
    hazardDelayFrames: 3,
    flankAggression: 0.95,
    lootSearchRange: 480,
    enforcerClimbCooldown: 120,
    enforcerStompCooldown: 140,
    strikerAirCooldown: 105,
    strikerGroundCooldown: 120,
    akBurstShots: 5,
    akBurstPause: 20,
    shotHesitation: 4,
    kickChance: 0.95,
    kitingEnabled: true
  }
};

export function getBotDifficultyConfig(botTarget) {
  if (typeof window !== 'undefined' && window.isMenuShowcase) {
    return BOT_DIFFICULTY_CONFIG.hard;
  }
  const d = normalizeBotDifficulty(botTarget?.difficulty);
  return BOT_DIFFICULTY_CONFIG[d] || BOT_DIFFICULTY_CONFIG.medium;
}

/**
 * Sprawdza, czy bot znajduje sie w kadrze kamery gracza (z bezpiecznym marginesem)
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
 * Wyszukuje wrogi cel dla bota (z pamiecia celu na ~14-20 klatek)
 */
export function acquireBotEnemyTarget(botTarget, humanPlayer, allCombatants) {
  const isFFA = (typeof isDeathmatchFFA === 'function' ? isDeathmatchFFA() : false) ||
    (typeof deathmatchState !== 'undefined' && deathmatchState.mode === 'FFA') ||
    (typeof deathmatchConfig !== 'undefined' && deathmatchConfig.mode === 'FFA') ||
    (typeof window !== 'undefined' && window.deathmatchState?.mode === 'FFA');
  botTarget._targetScanTimer = (botTarget._targetScanTimer || 0) - 1;
  let targetEnemy = botTarget._lockedTarget;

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
      closestDist = Math.hypot((closestCand.x + (closestCand.w || 24) / 2) - botMidX, (closestCand.y + (closestCand.h || 70) / 2) - botMidY);
    }

    if (Array.isArray(allCombatants) && allCombatants.length > 0) {
      for (let i = 0; i < allCombatants.length; i++) {
        const c = allCombatants[i];
        const cIsLyingZombie = !!(c && c.isZombie && c.isDead && c.hasHead && !c.decapitated);
        if (!c || c === botTarget || (c.isDead && !cIsLyingZombie) || (c.isBot && !c.active && !cIsLyingZombie)) continue;
        if (!isFFA && !c.isZombie && botTarget.team && c.team && botTarget.team === c.team) continue;
        const d = Math.hypot((c.x + (c.w || 24) / 2) - botMidX, (c.y + (c.h || 70) / 2) - botMidY);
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
 * Aktualizuje swiadomosc celu, pamiec ostatniej pozycji oraz ludzki czas reakcji przy strzale w plecy.
 */
export function updateBotAwarenessAndReaction(botTarget, targetEnemy, brain, diffCfg) {
  if (!botTarget || !brain || !diffCfg) return;
  const botCenterX = botTarget.x + (botTarget.w || 24) * 0.5;
  const curHp = typeof botTarget.hp === 'number' ? botTarget.hp : 100;
  const minReact = Math.max(1, diffCfg.reactionFramesMin || 7);
  const maxReact = Math.max(minReact, diffCfg.reactionFramesMax || 10);

  if (curHp < brain.prevHp && botTarget.lastAttacker && botTarget.lastAttacker !== botTarget && !botTarget.lastAttacker.isDead) {
    const atk = botTarget.lastAttacker;
    const sameTeam = botTarget.team && atk.team && !String(botTarget.team).startsWith('FFA_') && botTarget.team === atk.team;
    if (!sameTeam) {
      const atkCenterX = atk.x + (atk.w || 24) * 0.5;
      const dx = atkCenterX - botCenterX;
      if (dx * (botTarget.facing || 1) < -8 && !brain.backstabAttacker) {
        brain.backstabAttacker = atk;
        brain.backstabDir = dx < 0 ? -1 : 1;
        brain.backstabReactTimer = minReact + Math.floor(Math.random() * (maxReact - minReact + 1));
      }
    }
  }
  brain.prevHp = curHp;

  if (brain.backstabReactTimer > 0) {
    brain.backstabReactTimer--;
    if (brain.backstabReactTimer <= 0 && brain.backstabAttacker && !brain.backstabAttacker.isDead) {
      const atk = brain.backstabAttacker;
      botTarget._lockedTarget = atk;
      botTarget.facing = brain.backstabDir || (atk.x < botTarget.x ? -1 : 1);
      brain.knownTargetId = atk.id || 'enemy';
      brain.lastKnownX = atk.x + (atk.w || 24) * 0.5;
      brain.lastKnownY = atk.y + (atk.h || 70) * 0.5;
      brain.memoryTimer = diffCfg.memoryFrames || 168;
      brain.forceSensorRefresh = true;
      brain.backstabAttacker = null;
    }
  }

  if (targetEnemy && !targetEnemy.isDead) {
    const tId = targetEnemy.id || targetEnemy.name || 'target';
    if (brain.knownTargetId !== tId) {
      brain.knownTargetId = tId;
      brain.reactionTimer = minReact + Math.floor(Math.random() * (maxReact - minReact + 1));
      brain.focusFrames = 0;
    }
    if (brain.reactionTimer > 0) {
      brain.reactionTimer--;
    }
    if (brain.hasLos) {
      brain.lastKnownX = targetEnemy.x + (targetEnemy.w || 24) * 0.5;
      brain.lastKnownY = targetEnemy.y + (targetEnemy.h || 70) * 0.5;
      brain.memoryTimer = diffCfg.memoryFrames || 168;
      brain.focusFrames = Math.min(180, brain.focusFrames + 1);
    } else {
      if (brain.memoryTimer > 0) brain.memoryTimer--;
      brain.focusFrames = Math.max(0, brain.focusFrames - 1);
    }
  } else {
    brain.knownTargetId = null;
    brain.reactionTimer = 0;
    if (brain.memoryTimer > 0) brain.memoryTimer--;
    brain.focusFrames = Math.max(0, brain.focusFrames - 2);
  }
}

/**
 * Dobor broni bota na bazie dystansu, ochrony przed samobojstwem z RPG-7 oraz aktywnego przeladowania.
 */
export function selectBotWeaponForRange(botTarget, distToEnemy, opts = {}) {
  if (!botTarget) return;
  const { isRaptor, isEnforcer, hasLos = true, muzzleObstacleDist = Infinity } = opts;
  const curWep = botTarget.currentWeapon || WEAPONS.AK47;
  const curWepId = curWep.id || 'AK47';

  // Twarda ochrona przed samobojstwem z RPG-7 na wszystkich 3 poziomach
  if (curWepId === 'RPG7') {
    if (distToEnemy < 190 || muzzleObstacleDist < 125) {
      botTarget.currentWeapon = distToEnemy < 170 ? WEAPONS.SHOTGUN : WEAPONS.AK47;
    }
  } else if (curWepId !== 'MINIGUN' && curWepId !== 'FLAMETHROWER' && !curWep.isMelee) {
    if (isRaptor) {
      if (curWepId === 'SNIPER' && distToEnemy <= 180) {
        botTarget.currentWeapon = WEAPONS.AK47;
      } else if (curWepId !== 'SNIPER' && distToEnemy >= 250) {
        botTarget.currentWeapon = WEAPONS.SNIPER;
      }
    } else if (isEnforcer) {
      if (curWepId === 'SHOTGUN' && distToEnemy >= 300) {
        botTarget.currentWeapon = WEAPONS.AK47;
      } else if (curWepId !== 'SHOTGUN' && distToEnemy <= 220) {
        botTarget.currentWeapon = WEAPONS.SHOTGUN;
      }
    } else {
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

  // Aktywne przeladowanie za oslona lub przy pustym magazynku
  const activeWep = botTarget.currentWeapon;
  if (activeWep && !activeWep.isMelee && !botTarget.isReloading) {
    const ammo = getWeaponAmmo(botTarget, activeWep);
    if (ammo && ammo.reserveAmmo > 0) {
      const magCap = activeWep.magSize || 12;
      if (ammo.currentAmmo <= 0 || (!hasLos && ammo.currentAmmo < magCap * 0.45)) {
        reloadWeapon(botTarget, activeWep);
      }
    }
  }
}

/**
 * Celowanie z wyprzedzeniem (lead prediction), naturalnym dryfem i scisla blokada ognia w sciane / RPG z bliska.
 */
export function updateBotAimAndFire(botTarget, targetEnemy, ctx, deps) {
  const { botCenterX, botCenterY, distToEnemy, diffCfg, canEngageTarget, brain } = ctx;
  const { shootWeapon } = deps;

  if (!botTarget || botTarget.isTurboFlying || botTarget.turboFlightHold || botTarget.isRolling) {
    if (botTarget) {
      botTarget.isShooting = false;
      botTarget.isAiming = false;
      botTarget.burstShotsRemaining = 0;
      botTarget._aimLocked = false;
    }
    return;
  }

  const isReacting = !!(brain && (brain.reactionTimer > 0 || brain.backstabReactTimer > 0));
  const huntingBarrel = !!(brain && brain.barrelOppActive && brain.barrelRollAccepted && !isReacting && canEngageTarget);

  let aimTargetX;
  let aimTargetY;
  let engagingPoint = false;

  if (huntingBarrel) {
    aimTargetX = brain.barrelOppX;
    aimTargetY = brain.barrelOppY;
    engagingPoint = true;
  } else if (targetEnemy && !isReacting) {
    if (canEngageTarget) {
      const isLyingZombie = !!(targetEnemy.isZombie && (targetEnemy.isDead || (targetEnemy.riseTimer && targetEnemy.riseTimer > 0.4)));
      const isEnemyDown = ((targetEnemy.staggerTimer > 0) || targetEnemy.isProne || isLyingZombie);
      const targetFacing = targetEnemy.facing || 1;
      const baseTx = isLyingZombie ? (targetEnemy.x + (targetEnemy.w || 24) / 2 + targetFacing * 18) : (targetEnemy.x + (targetEnemy.w || 24) / 2);
      const baseTy = isLyingZombie ? (targetEnemy.y + (targetEnemy.h || 70) - 8) : (isEnemyDown ? (targetEnemy.y + 8) : (targetEnemy.y + (targetEnemy.h || 70) / 2));
      const leadT = Math.min(18, distToEnemy / 28) * (diffCfg.leadPrediction || 0);
      aimTargetX = baseTx + (targetEnemy.vx || 0) * leadT;
      aimTargetY = baseTy + (targetEnemy.vy || 0) * leadT * 0.45;
      engagingPoint = true;
    } else {
      const lookDir = Math.sign((targetEnemy.x + (targetEnemy.w || 24) / 2) - botCenterX) || botTarget.facing || 1;
      aimTargetX = botCenterX + lookDir * 160;
      aimTargetY = botCenterY;
    }
  } else {
    aimTargetX = botCenterX + (botTarget.facing || 1) * 160;
    aimTargetY = botCenterY;
  }

  if (brain) {
    brain.aimDriftPhase = (brain.aimDriftPhase || 0) + 0.08;
  }

  const dxAim = aimTargetX - botCenterX;
  const dyAim = aimTargetY - botCenterY;
  const baseAngle = Math.atan2(dyAim, dxAim);

  const focusFactor = brain ? Math.min(1, (brain.focusFrames || 0) / 75) : 0;
  const focusRate = diffCfg.aimFocusRate || 0.45;
  const minFloorRad = (diffCfg.aimMinFloorDeg || 4) * (Math.PI / 180);
  const rawErr = botTarget.aimErrorAngle || 0;
  const absScaled = Math.max(Math.min(Math.abs(rawErr), minFloorRad), Math.abs(rawErr) * (1 - focusFactor * focusRate));
  const scaledErr = (rawErr >= 0 ? 1 : -1) * absScaled;
  const driftAmp = (diffCfg.level === 1 ? 0.055 : (diffCfg.level === 2 ? 0.025 : 0.012));
  const driftOffset = brain ? Math.sin(brain.aimDriftPhase) * driftAmp : 0;
  const finalAimAngle = baseAngle + (huntingBarrel ? 0 : (scaledErr + driftOffset));

  const aimDist = 160;
  const desiredAimX = botCenterX + Math.cos(finalAimAngle) * aimDist;
  const desiredAimY = botCenterY + Math.sin(finalAimAngle) * aimDist;

  if (typeof botTarget.aimX !== 'number' || isNaN(botTarget.aimX)) botTarget.aimX = desiredAimX;
  if (typeof botTarget.aimY !== 'number' || isNaN(botTarget.aimY)) botTarget.aimY = desiredAimY;

  const aimLerp = diffCfg.aimLerp || 0.125;
  botTarget.aimX += (desiredAimX - botTarget.aimX) * aimLerp;
  botTarget.aimY += (desiredAimY - botTarget.aimY) * aimLerp;

  // Swobodny obrot przy walce wrecz
  const isMeleeWeapon = !!botTarget.currentWeapon?.isMelee;
  if (isMeleeWeapon && targetEnemy && !targetEnemy.isDead && distToEnemy < 85 && !isReacting) {
    const enemyMidX = targetEnemy.x + (targetEnemy.w || 24) * 0.5;
    botTarget.facing = enemyMidX >= botCenterX ? 1 : -1;
  }

  const isLyingZombieTarget = !!(targetEnemy && targetEnemy.isZombie && targetEnemy.isDead && targetEnemy.hasHead && !targetEnemy.decapitated);
  const hasValidTarget = huntingBarrel || (targetEnemy && (!targetEnemy.isDead || isLyingZombieTarget));

  if (hasValidTarget && engagingPoint && canEngageTarget && !isReacting) {
    const shooterOriginY = botTarget.y + 20;
    const angleToTarget = Math.atan2(aimTargetY - shooterOriginY, aimTargetX - botCenterX);
    const currentAimAngle = Math.atan2(botTarget.aimY - shooterOriginY, botTarget.aimX - botCenterX);

    let angleDiff = Math.abs(currentAimAngle - finalAimAngle);
    let guardAngle = 0;
    while (angleDiff > Math.PI && ++guardAngle < 20) angleDiff = Math.abs(angleDiff - Math.PI * 2);

    let directDiff = Math.abs(currentAimAngle - angleToTarget);
    let guardDirect = 0;
    while (directDiff > Math.PI && ++guardDirect < 20) directDiff = Math.abs(directDiff - Math.PI * 2);

    const toleranceRad = (botTarget.currentWeapon === WEAPONS.SNIPER ? 9 : 15) * (Math.PI / 180);
    const isAimed = (angleDiff <= toleranceRad) || (directDiff <= toleranceRad);

    // Twarda blokada ognia przy braku LOS (chyba ze strzal do widocznej beczki)
    const hasClearShot = huntingBarrel || isMeleeWeapon || !brain || brain.hasLos;
    // Twardy zakaz odpalania RPG-7 z bliska lub przed przeszkoda
    const isRpgBlocked = (botTarget.currentWeapon?.id === 'RPG7') && (
      distToEnemy < 185 ||
      (brain && brain.muzzleObstacleDist < 120) ||
      !hasClearShot
    );

    if (isAimed && hasClearShot && !isRpgBlocked) {
      if (!botTarget._aimLocked) {
        botTarget._aimLocked = true;
        botTarget.shootHesitationTimer = diffCfg.shotHesitation || 0;
      }

      if (botTarget.shootHesitationTimer <= 0) {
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
          if (distToEnemy < 200 && botTarget.shootCooldown <= 0) {
            shootWeapon(botTarget, botTarget.currentWeapon);
            if (diffCfg.level === 1) {
              botTarget.shootCooldown = Math.max(botTarget.shootCooldown || 0, 35);
            }
          }
        } else if (botTarget.currentWeapon === WEAPONS.SNIPER) {
          if (botTarget.shootCooldown <= 0) {
            shootWeapon(botTarget, botTarget.currentWeapon);
            if (diffCfg.level === 1) {
              botTarget.shootCooldown = Math.max(botTarget.shootCooldown || 0, 45);
            }
          }
        } else if (botTarget.currentWeapon?.id === 'FLAMETHROWER' || botTarget.currentWeapon?.isFlamethrower) {
          if (distToEnemy < 260 && botTarget.shootCooldown <= 0) {
            shootWeapon(botTarget, botTarget.currentWeapon);
          }
        } else if (botTarget.currentWeapon?.id === 'MINIGUN') {
          botTarget.isShooting = true;
          if (distToEnemy < 420 && botTarget.shootCooldown <= 0) {
            shootWeapon(botTarget, botTarget.currentWeapon);
          }
        } else if (isMeleeWeapon) {
          if (distToEnemy < 85 && botTarget.shootCooldown <= 0) {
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
      botTarget.isShooting = false;
    }
  } else {
    botTarget.isShooting = false;
    botTarget.burstShotsRemaining = 0;
    botTarget._aimLocked = false;
  }
}
