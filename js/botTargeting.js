// =========================================================================
// BOTTARGETING.JS - PROFILE BOTOW, 3 POZIOMY TRUDNOSCI, REAKCJA, LOS I OSTRZAL
// Czysty modul bez importow zwrotnych do bot.js / player.js / obstacles.js
// =========================================================================

import { WEAPONS } from './weapons/transform.js';
import { deathmatchState, deathmatchConfig, isDeathmatchFFA } from './deathmatch/state.js';
import { checkBotRayClear, ensureBotBrainState, isSameCombatTeam } from './botSensors.js';
import {
  selectBotFairWeapon,
  computeBallisticLeadPoint,
  stepBotAngularAim,
  getBotPerceptionRange,
  detectCombatAudioStimulus,
  evaluateExplosiveShotSafety
} from './botCombat.js';
import { camera } from './camera.js';
import { W, H } from './world/state.js';
import { isAboveArena4TopEdge } from './arenas/arena4/layout.js';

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
    reactionFramesMin: 18,  // ~300 ms @ 60 FPS
    reactionFramesMax: 24,  // ~400 ms @ 60 FPS
    targetAcquireFrames: 18,
    memoryFrames: 180,      // ~3.0 s
    decisionMin: 22,
    decisionMax: 34,
    aimErrorMin: 16,
    aimErrorMax: 28,
    aimLerp: 0.065,
    maxTurnRadPerFrame: 0.075,
    aimFocusRate: 0.25,
    aimMinFloorDeg: 11.0,
    leadPrediction: 0.20,
    perceptionRange: 880,
    hearingRange: 760,
    weaponSwitchCooldown: 72,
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
    reactionFramesMin: 10,  // ~167 ms @ 60 FPS
    reactionFramesMax: 15,  // ~250 ms @ 60 FPS
    targetAcquireFrames: 10,
    memoryFrames: 260,      // ~4.3 s
    decisionMin: 12,
    decisionMax: 20,
    aimErrorMin: 7,
    aimErrorMax: 15,
    aimLerp: 0.125,
    maxTurnRadPerFrame: 0.135,
    aimFocusRate: 0.55,
    aimMinFloorDeg: 4.5,
    leadPrediction: 0.58,
    perceptionRange: 1080,
    hearingRange: 860,
    weaponSwitchCooldown: 56,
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
    reactionFramesMin: 6,   // ~100 ms @ 60 FPS (NIGDY 0 ms!)
    reactionFramesMax: 9,   // ~150 ms @ 60 FPS
    targetAcquireFrames: 6,
    memoryFrames: 330,      // ~5.5 s
    decisionMin: 6,
    decisionMax: 11,
    aimErrorMin: 2.8,
    aimErrorMax: 7.0,
    aimLerp: 0.195,
    maxTurnRadPerFrame: 0.24,
    aimFocusRate: 0.85,
    aimMinFloorDeg: 2.2,
    leadPrediction: 0.92,
    perceptionRange: 1280,
    hearingRange: 960,
    weaponSwitchCooldown: 45,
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

function isValidTargetCandidate(botTarget, c, isFFA) {
  if (!c || c === botTarget) return false;
  const isLyingZombie = !!(c.isZombie && c.isDead && c.hasHead && !c.decapitated);
  if ((c.isDead || (c.isBot && !c.active)) && !isLyingZombie) return false;
  if (!isFFA && !c.isZombie && isSameCombatTeam(botTarget, c)) return false;
  return true;
}

function writeBrainLkp(brain, target, memFrames, keepHigher = false) {
  if (!brain || !target) return;
  brain.lastKnownTargetRef = target;
  brain.lastKnownX = target.x + (target.w || 24) * 0.5;
  brain.lastKnownY = target.y + (target.h || 70) * 0.5;
  brain.lastKnownVx = target.vx || 0;
  brain.lastKnownVy = target.vy || 0;
  brain.lastKnownTimer = keepHigher ? Math.max(brain.lastKnownTimer || 0, memFrames) : memFrames;
  brain.memoryTimer = brain.lastKnownTimer;
  brain.hasValidLkp = true;
  brain.lostLosFrames = 0;
}

/**
 * Wyszukuje wrogi cel z priorytetem LOS, bodzcami obrazen/sluchu i zamrozona pamiecia LKP.
 */
export function acquireBotEnemyTarget(botTarget, humanPlayer, allCombatants, ctx = null) {
  if (!botTarget) return null;
  const isFFA = (typeof isDeathmatchFFA === 'function' ? isDeathmatchFFA() : false) ||
    (typeof deathmatchState !== 'undefined' && deathmatchState.mode === 'FFA') ||
    (typeof deathmatchConfig !== 'undefined' && deathmatchConfig.mode === 'FFA') ||
    (typeof window !== 'undefined' && window.deathmatchState?.mode === 'FFA');
  const brain = ctx?.brain || ensureBotBrainState(botTarget);
  const diffCfg = ctx?.diffCfg || getBotDifficultyConfig(botTarget);
  const arenaId = ctx?.arenaId || '';
  const groundY = (typeof ctx?.groundY === 'number') ? ctx.groundY : 3960;

  let curTarget = botTarget._lockedTarget;
  if (curTarget && !isValidTargetCandidate(botTarget, curTarget, isFFA)) {
    curTarget = null;
    botTarget._lockedTarget = null;
  }

  const scanCd = botTarget._targetScanTimer || 0;
  if (curTarget && !brain.forceSensorRefresh && !(brain.attackerAwarenessTimer > 0) && scanCd > 0) {
    botTarget._targetScanTimer = scanCd - 1;
    return curTarget;
  }

  detectCombatAudioStimulus(botTarget, humanPlayer, allCombatants, brain, isFFA);

  const perceptionRange = getBotPerceptionRange(botTarget);
  const coreDec = ctx?.coreDecision || null;
  const isIntercepting = !!(coreDec && coreDec.active && coreDec.role === 'INTERCEPT_CARRIER' && coreDec.carrier);
  const isEscorting = !!(coreDec && coreDec.active && coreDec.role === 'ESCORT_CARRIER' && coreDec.carrier);
  const carrierRef = (isIntercepting || isEscorting) ? coreDec.carrier : null;
  const botMidX = botTarget.x + (botTarget.w || 24) * 0.5;
  const eyeY = botTarget.y + 20;
  let bestLosEnemy = null;
  let bestLosScore = Infinity;

  const evalCandidate = (c) => {
    if (!isValidTargetCandidate(botTarget, c, isFFA) || c === bestLosEnemy) return;
    const cx = c.x + (c.w || 24) * 0.5;
    const cy = c.y + (c.h || 70) * 0.45;
    const dx = cx - botMidX;
    const dy = cy - eyeY;
    const dist = Math.sqrt(dx * dx + dy * dy);
    const maxR = (isIntercepting && c === carrierRef) ? Math.max(perceptionRange, 1600) : perceptionRange;
    if (dist <= maxR && checkBotRayClear(botMidX, eyeY, cx, cy, arenaId, groundY)) {
      let score = dist + ((c === curTarget) ? -65 : 0);
      if (isIntercepting) {
        if (dist < 320 && c !== carrierRef) score -= 1100;
        else if (c === carrierRef) score -= 900;
      } else if (isEscorting && carrierRef && !carrierRef.isDead) {
        const edx = cx - (carrierRef.x + (carrierRef.w || 24) * 0.5);
        const edy = cy - (carrierRef.y + (carrierRef.h || 70) * 0.5);
        if (edx * edx + edy * edy <= 360000) score -= 500;
      }
      if (score < bestLosScore) {
        bestLosScore = score;
        bestLosEnemy = c;
      }
    }
  };

  if (humanPlayer) evalCandidate(humanPlayer);
  if (Array.isArray(allCombatants)) {
    for (let i = 0; i < allCombatants.length; i++) evalCandidate(allCombatants[i]);
  }

  const memFrames = diffCfg?.memoryFrames || 260;
  let chosen = null;
  if (bestLosEnemy) {
    // Tier 1: Bezposredni kontakt wzrokowy (LOS)
    chosen = bestLosEnemy;
    brain.hasLos = true;
    brain.targetHasLos = true;
    writeBrainLkp(brain, chosen, memFrames);
    botTarget._targetScanTimer = 7;
  } else if (brain.attackerAwarenessTimer > 0 && brain.recentAttackerRef && isValidTargetCandidate(botTarget, brain.recentAttackerRef, isFFA)) {
    // Tier 2: Reakcja na ostatniego napastnika (otrzymane obrazenia)
    chosen = brain.recentAttackerRef;
    brain.hasLos = false;
    brain.targetHasLos = false;
    botTarget._targetScanTimer = 4;
  } else if (brain.heardStimulusTimer > 0 && brain.heardTargetRef && isValidTargetCandidate(botTarget, brain.heardTargetRef, isFFA)) {
    // Tier 3: Bodziec dzwiekowy (bliski wystrzal / rakieta)
    chosen = brain.heardTargetRef;
    brain.hasLos = false;
    brain.targetHasLos = false;
    brain.lastKnownTargetRef = chosen;
    brain.lastKnownX = brain.heardX;
    brain.lastKnownY = brain.heardY;
    brain.lastKnownVx = chosen.vx || 0;
    brain.lastKnownVy = chosen.vy || 0;
    brain.lastKnownTimer = Math.max(brain.lastKnownTimer || 0, Math.round(memFrames * 0.7));
    brain.memoryTimer = brain.lastKnownTimer;
    brain.hasValidLkp = true;
    brain.lostLosFrames = 0;
    botTarget._targetScanTimer = 4;
  } else if (brain.hasValidLkp && brain.lastKnownTimer > 0 && brain.lastKnownTargetRef && isValidTargetCandidate(botTarget, brain.lastKnownTargetRef, isFFA)) {
    // Tier 4: Zamrozone LKP (NIE aktualizujemy lastKnownX/Y przez sciany)
    chosen = brain.lastKnownTargetRef;
    brain.hasLos = false;
    brain.targetHasLos = false;
    botTarget._targetScanTimer = 4;
  } else {
    // Tier 5: Brak kontaktu -> PATROL
    chosen = null;
    brain.hasLos = false;
    brain.targetHasLos = false;
    botTarget._targetScanTimer = 4;
  }

  botTarget._lockedTarget = chosen;
  return chosen;
}

/**
 * Aktualizuje swiadomosc celu, zamrozone LKP oraz ludzki czas reakcji.
 */
export function updateBotAwarenessAndReaction(botTarget, targetEnemy, brain, diffCfg) {
  if (!botTarget || !brain || !diffCfg) return;
  const botCenterX = botTarget.x + (botTarget.w || 24) * 0.5;
  const curHp = typeof botTarget.hp === 'number' ? botTarget.hp : 100;
  const minReact = Math.max(1, diffCfg.reactionFramesMin || 6);
  const maxReact = Math.max(minReact, diffCfg.reactionFramesMax || 9);
  const memFrames = diffCfg.memoryFrames || 260;

  if (brain.attackerAwarenessTimer > 0) brain.attackerAwarenessTimer--;
  if (brain.heardStimulusTimer > 0) brain.heardStimulusTimer--;

  if (curHp < brain.prevHp && botTarget.lastAttacker && botTarget.lastAttacker !== botTarget && !botTarget.lastAttacker.isDead) {
    const atk = botTarget.lastAttacker;
    if (!isSameCombatTeam(botTarget, atk)) {
      const dx = (atk.x + (atk.w || 24) * 0.5) - botCenterX;
      brain.recentAttackerRef = atk;
      brain.attackerAwarenessTimer = 95;
      writeBrainLkp(brain, atk, memFrames);
      if (dx * (botTarget.facing || 1) < -8 && !brain.backstabAttacker) {
        brain.backstabAttacker = atk;
        brain.backstabDir = dx < 0 ? -1 : 1;
        brain.backstabReactTimer = minReact + Math.floor(Math.random() * (maxReact - minReact + 1));
      } else {
        brain.forceSensorRefresh = true;
      }
    }
  }
  brain.prevHp = curHp;

  if (brain.backstabReactTimer > 0) {
    brain.backstabReactTimer--;
    if (brain.backstabReactTimer <= 0 && brain.backstabAttacker && !brain.backstabAttacker.isDead) {
      const atk = brain.backstabAttacker;
      const turnFacing = brain.backstabDir || (atk.x < botTarget.x ? -1 : 1);
      botTarget._lockedTarget = atk;
      botTarget.facing = turnFacing;
      brain.desiredFacing = turnFacing;
      brain.facingLockTimer = 0;
      brain.reactionTimer = 0;
      brain.targetAcquireTimer = 0;
      brain.knownTargetId = atk.id || 'enemy';
      writeBrainLkp(brain, atk, memFrames);
      brain.forceSensorRefresh = true;
      brain.backstabAttacker = null;
    }
  }

  if (targetEnemy && !targetEnemy.isDead) {
    const tId = targetEnemy.id || targetEnemy.name || 'target';
    if (brain.knownTargetId !== tId) {
      brain.knownTargetId = tId;
      brain.targetAcquireTimer = Math.max(minReact, diffCfg.targetAcquireFrames || minReact);
      brain.reactionTimer = minReact + Math.floor(Math.random() * (maxReact - minReact + 1));
      brain.focusFrames = 0;
    }
    if (brain.targetAcquireTimer > 0) brain.targetAcquireTimer--;
    if (brain.reactionTimer > 0) brain.reactionTimer--;
    if (brain.hasLos) {
      writeBrainLkp(brain, targetEnemy, memFrames);
      brain.focusFrames = Math.min(180, brain.focusFrames + 1);
    } else {
      // Brak LOS: NIE przesuwaj lastKnownX/Y w slad za wrogiem za sciana
      brain.lostLosFrames = (brain.lostLosFrames || 0) + 1;
      if (brain.lastKnownTimer > 0) brain.lastKnownTimer--;
      brain.memoryTimer = brain.lastKnownTimer;
      brain.focusFrames = Math.max(0, brain.focusFrames - 1);
      if (brain.lastKnownTimer <= 0) {
        brain.hasValidLkp = false;
        brain.lastKnownTargetRef = null;
        if (botTarget._lockedTarget === targetEnemy) botTarget._lockedTarget = null;
      }
    }
  } else {
    brain.knownTargetId = null;
    brain.reactionTimer = 0;
    brain.targetAcquireTimer = 0;
    if (brain.lastKnownTimer > 0) brain.lastKnownTimer--;
    brain.memoryTimer = brain.lastKnownTimer;
    if (brain.lastKnownTimer <= 0) {
      brain.hasValidLkp = false;
      brain.lastKnownTargetRef = null;
    }
    brain.focusFrames = Math.max(0, brain.focusFrames - 2);
  }
}

/**
 * Dobor broni wylacznie w ramach posiadanego loadoutu bota z cooldownem i ochrona RPG-7.
 */
export function selectBotWeaponForRange(botTarget, distToEnemy, opts = {}) {
  return selectBotFairWeapon(botTarget, distToEnemy, opts);
}

/**
 * Balistyczne celowanie z wyprzedzeniem, limitem predkosci obrotu celownika i ochrona RPG-7.
 */
export function updateBotAimAndFire(botTarget, targetEnemy, ctx, deps) {
  const { botCenterX, botCenterY, distToEnemy, diffCfg, canEngageTarget, brain, allCombatants = null, arenaId = '', groundY = 3960, coreRockAim = null } = ctx;
  const { shootWeapon } = deps;

  if (!botTarget || botTarget.isTurboFlying || botTarget.turboFlightHold || botTarget.isRolling || isAboveArena4TopEdge(botTarget, arenaId)) {
    if (botTarget) {
      botTarget.isShooting = false;
      botTarget.isAiming = false;
      botTarget.burstShotsRemaining = 0;
      botTarget._aimLocked = false;
    }
    return;
  }

  const isReacting = !!(brain && (brain.reactionTimer > 0 || brain.targetAcquireTimer > 0 || brain.backstabReactTimer > 0));
  const huntingBarrel = !!(brain && brain.barrelOppActive && brain.barrelRollAccepted && !isReacting && canEngageTarget);
  const aimingCoreRock = !!(coreRockAim && coreRockAim.active && !huntingBarrel && canEngageTarget);
  const effDist = aimingCoreRock ? coreRockAim.dist : distToEnemy;
  const hasEnemyLos = !!(targetEnemy && (!brain || brain.hasLos));

  let aimTargetX;
  let aimTargetY;
  let engagingPoint = false;

  if (huntingBarrel) {
    aimTargetX = brain.barrelOppX;
    aimTargetY = brain.barrelOppY;
    engagingPoint = true;
  } else if (aimingCoreRock) {
    const tLead = Math.min(18, (coreRockAim.dist || 0) / 36);
    aimTargetX = coreRockAim.x + (coreRockAim.vx || 0) * tLead * 0.25;
    aimTargetY = coreRockAim.y + (coreRockAim.vy || 0) * tLead * 0.25;
    engagingPoint = true;
  } else if (targetEnemy && !isReacting) {
    if (canEngageTarget && hasEnemyLos) {
      const lead = computeBallisticLeadPoint(botTarget, targetEnemy, distToEnemy, diffCfg, arenaId, groundY);
      aimTargetX = lead.x;
      aimTargetY = lead.y;
      engagingPoint = true;
    } else if (brain && brain.hasValidLkp && brain.lastKnownTimer > 0) {
      const projT = Math.min(22, brain.lostLosFrames || 0);
      aimTargetX = brain.lastKnownX + Math.max(-120, Math.min(120, (brain.lastKnownVx || 0) * projT));
      aimTargetY = brain.lastKnownY + Math.max(-70, Math.min(70, (brain.lastKnownVy || 0) * projT * 0.5));
    } else {
      aimTargetX = botCenterX + (botTarget.facing || 1) * 160;
      aimTargetY = botCenterY;
    }
  } else {
    aimTargetX = botCenterX + (botTarget.facing || 1) * 160;
    aimTargetY = botCenterY;
  }

  if (brain) {
    brain.aimDriftPhase = (brain.aimDriftPhase || 0) + 0.08;
  }

  const baseAngle = Math.atan2(aimTargetY - botCenterY, aimTargetX - botCenterX);
  const focusFactor = brain ? Math.min(1, (brain.focusFrames || 0) / 75) : 0;
  const focusRate = diffCfg.aimFocusRate || 0.45;
  const minFloorRad = (diffCfg.aimMinFloorDeg || 4) * (Math.PI / 180);
  const rawErr = botTarget.aimErrorAngle || 0;
  let moveSpreadMult = 1.0;
  if (!botTarget.onGround || botTarget.isJumping) moveSpreadMult = 1.45;
  else if (botTarget.isCrouching || botTarget.isProne) moveSpreadMult = 0.62;
  else if (Math.abs(botTarget.vx || 0) > 2.2) moveSpreadMult = 1.18;
  else if (Math.abs(botTarget.vx || 0) < 0.3) moveSpreadMult = 0.85;

  const absScaled = Math.max(Math.min(Math.abs(rawErr), minFloorRad), Math.abs(rawErr) * (1 - focusFactor * focusRate)) * moveSpreadMult;
  const scaledErr = (rawErr >= 0 ? 1 : -1) * absScaled;
  const driftAmp = (diffCfg.level === 1 ? 0.055 : (diffCfg.level === 2 ? 0.025 : 0.012)) * moveSpreadMult;
  const driftOffset = brain ? Math.sin(brain.aimDriftPhase) * driftAmp : 0;
  const finalAimAngle = baseAngle + (huntingBarrel ? 0 : (scaledErr + driftOffset));

  const currentAimAngle = stepBotAngularAim(botTarget, finalAimAngle, diffCfg, brain, botCenterX, botCenterY);

  const isMeleeWeapon = !!botTarget.currentWeapon?.isMelee;
  if (isMeleeWeapon && targetEnemy && !targetEnemy.isDead && distToEnemy < 85 && !isReacting) {
    botTarget.facing = (targetEnemy.x + (targetEnemy.w || 24) * 0.5) >= botCenterX ? 1 : -1;
  }

  const isLyingZombieTarget = !!(targetEnemy && targetEnemy.isZombie && targetEnemy.isDead && targetEnemy.hasHead && !targetEnemy.decapitated);
  const hasValidTarget = huntingBarrel || aimingCoreRock || (targetEnemy && (!targetEnemy.isDead || isLyingZombieTarget));

  if (hasValidTarget && engagingPoint && canEngageTarget && (aimingCoreRock || !isReacting)) {
    const angleToTarget = Math.atan2(aimTargetY - (botTarget.y + 20), aimTargetX - botCenterX);
    let angleDiff = Math.abs(currentAimAngle - finalAimAngle);
    let guardAngle = 0;
    while (angleDiff > Math.PI && ++guardAngle < 20) angleDiff = Math.abs(angleDiff - Math.PI * 2);

    let directDiff = Math.abs(currentAimAngle - angleToTarget);
    let guardDirect = 0;
    while (directDiff > Math.PI && ++guardDirect < 20) directDiff = Math.abs(directDiff - Math.PI * 2);

    const toleranceRad = (botTarget.currentWeapon === WEAPONS.SNIPER ? 9 : 15) * (Math.PI / 180);
    const isAimed = (angleDiff <= toleranceRad) || (directDiff <= toleranceRad);
    const hasClearShot = huntingBarrel || (aimingCoreRock ? !!coreRockAim.hasLos : (isMeleeWeapon || !brain || brain.hasLos));
    const isRpgBlocked = (botTarget.currentWeapon?.id === 'RPG7') && (
      !hasClearShot ||
      !evaluateExplosiveShotSafety(botTarget, aimTargetX, aimTargetY, { weaponType: 'RPG7', arenaId, groundY, allCombatants, brain }).safe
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
              if (botTarget.burstShotsRemaining <= 0) botTarget.burstPauseTimer = diffCfg.akBurstPause;
            }
          } else if (botTarget.burstPauseTimer <= 0 && botTarget.shootCooldown <= 0) {
            botTarget.burstShotsRemaining = diffCfg.akBurstShots;
            shootWeapon(botTarget, botTarget.currentWeapon);
            botTarget.burstShotsRemaining--;
          }
        } else if (botTarget.currentWeapon === WEAPONS.SHOTGUN) {
          if (effDist < 200 && botTarget.shootCooldown <= 0) {
            shootWeapon(botTarget, botTarget.currentWeapon);
            if (diffCfg.level === 1) botTarget.shootCooldown = Math.max(botTarget.shootCooldown || 0, 35);
          }
        } else if (botTarget.currentWeapon === WEAPONS.SNIPER) {
          if (botTarget.shootCooldown <= 0) {
            shootWeapon(botTarget, botTarget.currentWeapon);
            if (diffCfg.level === 1) botTarget.shootCooldown = Math.max(botTarget.shootCooldown || 0, 45);
          }
        } else if (botTarget.currentWeapon?.id === 'FLAMETHROWER' || botTarget.currentWeapon?.isFlamethrower) {
          if (effDist < 260 && botTarget.shootCooldown <= 0) shootWeapon(botTarget, botTarget.currentWeapon);
        } else if (botTarget.currentWeapon?.id === 'MINIGUN') {
          botTarget.isShooting = true;
          if (effDist < 420 && botTarget.shootCooldown <= 0) shootWeapon(botTarget, botTarget.currentWeapon);
        } else if (isMeleeWeapon) {
          if (effDist < 85 && botTarget.shootCooldown <= 0) shootWeapon(botTarget, botTarget.currentWeapon);
        } else if (botTarget.shootCooldown <= 0) {
          shootWeapon(botTarget, botTarget.currentWeapon);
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
