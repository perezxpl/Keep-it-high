// =========================================================================
// BOT.JS - SZTUCZNA INTELIGENCJA PRZECIWNIKA (ARCHITEKTURA 3-POZIOMOWA)
// =========================================================================

import { createPlayerInstance, updatePlayer, executeReleaseKick, throwTacticalGrenade, getJetpackNozzlePos, player, setPlayerClass } from './player.js';
import { resetCharacterPoseToStanding } from './player/spawnGrounder.js';
import {
  CLASSES,
  DEFAULT_CLASS,
  normalizeGender,
  hasJetpackEquipped,
  hasRocketBootsEquipped
} from './classes/index.js';
import { triggerStrikerAirDash, triggerStrikerGroundDash } from './classes/striker.js';
import { triggerEnforcerBlastJump, triggerEnforcerGroundSlam } from './classes/enforcer.js';
import {
  evaluateBotUnstuck,
  shouldBotJumpOverLowCover,
  shouldBotJetpackAssistStep,
  applyFacingHysteresis,
  findGapCrossIslandTarget,
  hasAnyAliveEnemy,
  fillBotModeInputs,
  resolveBotModeObjective,
  updateCornerEscapeAndAllySeparation,
  evaluateArena2AcidEscapeTarget
} from './botNavigation.js';
import { isPlatformDropThroughAllowed } from './obstacles/polygonCollision.js';
import {
  ensureBotBrainState,
  getWalkableSurfaceBelow,
  checkLookAheadEdge,
  evaluateLookAheadEdge,
  checkOverheadClearance,
  findCurrentIslandDropTarget,
  findNearestSafeLedge,
  evaluateBotLineOfSight,
  scanTacticalEnvironment,
  getArenaHorizontalWidth,
  isArena1Id,
  isArena2Id,
  isArena3Id,
  isArena4Id,
  isArena5Id
} from './botSensors.js';
import { START_X } from './config.js';
import { shootWeapon, updateWeaponState } from './weapons.js';
import { WEAPONS, getWeaponAmmo, cancelReload } from './weapons/transform.js';
import { pickupState } from './pickup/state.js';
import { spawnJetpackSparks } from './world.js';
import { getActiveArena, activeArenaId } from './obstacles.js';
import { ARENA_2_CONFIG, ACID_SURGE_SYSTEM } from './arenas/arena2.js';
import { deathmatchState } from './deathmatch/state.js';
import { getMpBotTeamsList, getTotalMpBotCount, getMpMatchRosterSummary, mpMatchConfig } from './networkMatch.js';
import { resolveDeterministicBotRank } from './progression.js';
import {
  DEFAULT_OPEN_MATCH_DIFFICULTY,
  BOT_DIFFICULTY_TO_LEVEL,
  BOT_LEVEL_TO_DIFFICULTY,
  normalizeBotDifficulty,
  BOT_CLASS_PROFILES,
  BOT_NAMES_BY_CLASS,
  BOT_PROFILES,
  BOT_DIFFICULTY_CONFIG,
  getBotDifficultyConfig,
  isBotVisibleToPlayer,
  acquireBotEnemyTarget,
  updateBotAwarenessAndReaction,
  selectBotWeaponForRange,
  updateBotAimAndFire
} from './botTargeting.js';
import {
  tryBotGrenadeThrow,
  updateBotClassAbilities,
  updateBotJetpackFlight,
  updateBotCombatStrafe,
  tryBotSpartanKick
} from './botCombat.js';
import { updateBotMobility, resetBotMobilityState } from './botMobility.js';

export {
  DEFAULT_OPEN_MATCH_DIFFICULTY,
  BOT_DIFFICULTY_TO_LEVEL,
  BOT_LEVEL_TO_DIFFICULTY,
  normalizeBotDifficulty,
  BOT_CLASS_PROFILES,
  BOT_NAMES_BY_CLASS,
  BOT_PROFILES,
  BOT_DIFFICULTY_CONFIG,
  getBotDifficultyConfig,
  isBotVisibleToPlayer
};

/**
 * Wirtualny kontroler bota przekazywany do silnika fizyki updatePlayer
 */
export const botKeys = {
  left: false,
  right: false,
  up: false,
  down: false,
  space: false
};

function resolveBotCombatRole(roleOrClassKey) {
  const raw = String(roleOrClassKey || 'ASSAULT').toUpperCase();
  if (raw === 'RECON' || raw === 'RAPTOR' || raw === 'AERO') return 'RECON';
  if (raw === 'BREACHER' || raw === 'ENFORCER') return 'BREACHER';
  return 'ASSAULT';
}

/**
 * Konfiguruje ujednolicony profil bazowy (Striker), plec, uzbrojenie, wyglad i stopien wojskowy bota
 */
export function applyBotClassAndConfig(botTarget, classKey, team = 'ORANGE') {
  if (!botTarget) return;
  const role = resolveBotCombatRole(classKey);
  const botIdx = (typeof botTarget.botIndex === 'number')
    ? botTarget.botIndex
    : (botTarget.id ? (parseInt(botTarget.id.replace('bot_', ''), 10) - 1) : 0);

  const assignedGender = botTarget._explicitGender
    ? normalizeGender(botTarget.gender)
    : normalizeGender(BOT_PROFILES[Math.abs(botIdx) % BOT_PROFILES.length]?.gender || (Math.abs(botIdx) % 2 === 1 ? 'female' : 'male'));
  botTarget.gender = assignedGender;
  botTarget.combatRole = role;

  const preserveRocketBoots = (botTarget.equipment?.rocketBoots === true || botTarget.hasRocketBoots === true);
  const preserveJetpack = (botTarget.equipment && typeof botTarget.equipment.jetpack === 'boolean')
    ? botTarget.equipment.jetpack
    : true;
  botTarget.equipment = {
    ...(botTarget.equipment || {}),
    jetpack: preserveJetpack,
    rocketBoots: preserveRocketBoots
  };
  botTarget.hasRocketBoots = preserveRocketBoots;

  setPlayerClass(DEFAULT_CLASS, botTarget);

  botTarget.team = team;
  const isCyan = (team === 'CYAN');
  const flameCol = isCyan ? '#00e5ff' : '#f97316';

  const namePool = BOT_NAMES_BY_CLASS[role] || BOT_NAMES_BY_CLASS.ASSAULT;
  botTarget.name = namePool[Math.abs(botIdx) % namePool.length] || `OPERATOR ${Math.abs(botIdx) + 1}`;
  const botRank = resolveDeterministicBotRank(botTarget.botIndex ?? botIdx, botTarget.name);
  botTarget.rankId = botRank.rankId;
  botTarget.rankIndex = botRank.rankIndex;

  if (role === 'RECON') {
    botTarget.currentWeapon = WEAPONS.SNIPER;
  } else if (role === 'BREACHER') {
    botTarget.currentWeapon = WEAPONS.SHOTGUN;
  } else {
    botTarget.currentWeapon = WEAPONS.AK47;
  }
  if (botTarget.loadout?.pocket1) {
    botTarget.loadout.pocket1.slots = [botTarget.currentWeapon.id, 'GLOCK', 'KNIFE'];
    botTarget.loadout.pocket1.activeSlotIndex = 0;
  }

  const prof = BOT_CLASS_PROFILES[role] || BOT_CLASS_PROFILES.ASSAULT;
  const profVis = prof.visuals || {};
  botTarget.customVisuals = {
    ...(botTarget.customVisuals || {}),
    ...profVis,
    gender: assignedGender,
    hairStyle: assignedGender === 'female' ? (profVis.femaleHairStyle || 'ponytail') : (profVis.hairStyle || 'short_military'),
    beardStyle: 'clean',
    jetpackColor: flameCol
  };
  botTarget._visualsDirty = true;

  botTarget.strikerDashCooldown = Math.floor(Math.random() * 25 + 15);
  botTarget.enforcerBlastCooldown = Math.floor(Math.random() * 35 + 20);
  botTarget.enforcerGroundSlamCooldown = 0;
  botTarget.raptorHoverTimer = 0;
}

/**
 * Automatyczny dobor zroznicowanego uzbrojenia i plci dla botow (ujednolicone statystyki Strikera)
 */
export function balanceBotClasses(humanPlayer = player, activeBotsList = null, mode = null, explicitBotTeams = null) {
  const bList = Array.isArray(activeBotsList) ? activeBotsList : getActiveBots();
  if (!bList || bList.length === 0) return;

  const curMode = mode || (deathmatchState && deathmatchState.active ? deathmatchState.mode : 'TDM');
  const isFFA = (curMode === 'FFA');

  const ROLES = ['ASSAULT', 'RECON', 'BREACHER'];

  const wsBotTeams = (Array.isArray(explicitBotTeams) && explicitBotTeams.length > 0)
    ? explicitBotTeams
    : ((typeof window !== 'undefined' && window.wsState?.connected && Array.isArray(window.wsState.botTeams))
      ? window.wsState.botTeams
      : null);

  if (isFFA) {
    bList.forEach((b, idx) => {
      const roleKey = ROLES[idx % ROLES.length];
      const assignedTeam = (wsBotTeams && wsBotTeams[idx]) ? wsBotTeams[idx] : (b.team || `FFA_BOT_${idx + 1}`);
      applyBotClassAndConfig(b, roleKey, assignedTeam);
    });
  } else {
    const pTeam = humanPlayer?.team || 'CYAN';
    const enemyTeam = (pTeam === 'CYAN' ? 'ORANGE' : 'CYAN');
    const allies = [];
    const enemies = [];
    const isMpActive = (typeof window !== 'undefined' && window.remotePlayer && window.remotePlayer.active);
    const mpBotTeams = wsBotTeams || (isMpActive ? getMpBotTeamsList() : null);

    bList.forEach((b, idx) => {
      if (mpBotTeams && mpBotTeams[idx]) {
        b.team = mpBotTeams[idx];
      }
      if (b.team === pTeam) allies.push(b);
      else enemies.push(b);
    });

    allies.forEach((ally, i) => {
      applyBotClassAndConfig(ally, ROLES[(i + 1) % ROLES.length], pTeam);
    });

    enemies.forEach((enemy, i) => {
      applyBotClassAndConfig(enemy, ROLES[i % ROLES.length], enemyTeam);
    });
  }
}

/**
 * Zwraca wysokosc bezpiecznego chodzonego podloza/platformy pod (x, feetY) lub null nad przepascia
 */
export function getSafeSurfaceBelow(x, feetY, arenaId = '') {
  return getWalkableSurfaceBelow(x, feetY, arenaId);
}

export function getStoredSinglePlayerBotCount() {
  try {
    const stored = localStorage.getItem('kih_bot_count_v1');
    if (stored !== null && stored !== undefined) {
      const parsed = parseInt(stored, 10);
      if (parsed >= 1 && parsed <= 5) return parsed;
    }
  } catch (_) {}
  return 1;
}

export function getStoredBotEnabled() {
  try {
    const val = localStorage.getItem('kih_bot_enabled_v1');
    if (val !== null && val !== undefined) {
      return val === 'true';
    }
  } catch (_) {}
  return true;
}

export let botEnabled = getStoredBotEnabled();

export function isBotEnabled() {
  return botEnabled;
}

export function getStoredBotDifficulty() {
  try {
    const val = localStorage.getItem('kih_bot_diff_v1');
    if (val === 'easy' || val === 'medium' || val === 'hard') return val;
  } catch (_) {}
  return DEFAULT_OPEN_MATCH_DIFFICULTY;
}

export let currentBotDifficulty = getStoredBotDifficulty();

export function getBotDifficulty() {
  return currentBotDifficulty || getStoredBotDifficulty();
}

export function setBotDifficulty(diff, options = {}) {
  const d = normalizeBotDifficulty(diff);
  currentBotDifficulty = d;
  _cachedActiveBots = null;
  for (let i = 0; i < bots.length; i++) {
    if (bots[i]) {
      bots[i].difficulty = d;
    }
  }
  if (!options.skipStorage && !options.isRemote) {
    try {
      localStorage.setItem('kih_bot_diff_v1', d);
    } catch (_) {}
  }
  return d;
}

/**
 * Twarde wymuszenie poziomu 2 (medium) dla meczow otwartych / publicznych bez nadpisywania preferencji prywatnych.
 */
export function enforceOpenMatchBotDifficulty() {
  return setBotDifficulty(DEFAULT_OPEN_MATCH_DIFFICULTY, { skipStorage: true, isRemote: true });
}

export function setBotEnabled(enabled, options = {}) {
  botEnabled = !!enabled;
  bot.active = botEnabled;
  for (let i = 0; i < bots.length; i++) {
    if (bots[i]) {
      bots[i].active = botEnabled && (i < botCount);
      if (!bots[i].active) {
        bots[i].isDead = false;
        bots[i].hp = 0;
      } else if (bots[i].hp <= 0) {
        bots[i].hp = bots[i].maxHp || bots[i].currentClass?.stats?.hp || 100;
        resetCharacterPoseToStanding(bots[i], { facing: bots[i].facing, onGround: bots[i].onGround });
      }
    }
  }
  if (!options.isRemote && !options.skipStorage) {
    try {
      localStorage.setItem('kih_bot_enabled_v1', String(botEnabled));
    } catch (_) {}
  }
  if (typeof window !== 'undefined' && typeof window.syncDevBotButtonUI === 'function') {
    window.syncDevBotButtonUI();
  }
  if (typeof window !== 'undefined' && window.deathmatchState && window.deathmatchState.active) {
    if (typeof window.refreshDeathmatchParticipants === 'function') {
      window.refreshDeathmatchParticipants(player, getActiveBots(), window.remotePlayer);
    }
  }
  return botEnabled;
}

export function createBotInstance(index = 0, isActive = undefined) {
  const effectiveActive = (isActive !== undefined) ? !!isActive : isBotEnabled();
  const profile = BOT_PROFILES[index % BOT_PROFILES.length];
  const botClass = DEFAULT_CLASS || CLASSES.STRIKER;
  const botGender = normalizeGender(profile.gender || (index % 2 === 1 ? 'female' : 'male'));
  const botRole = resolveBotCombatRole(profile.role || profile.classKey);
  const instanceKeys = (index === 0) ? botKeys : { left: false, right: false, up: false, down: false, space: false };
  const initialName = profile.name || `OPERATOR ${index + 1}`;
  const initialRank = resolveDeterministicBotRank(index, initialName);

  const instance = createPlayerInstance({
    isBot: true,
    active: effectiveActive,
    frozen: false,
    team: profile.team || 'ORANGE',
    gender: botGender,
    combatRole: botRole,
    equipment: { jetpack: true, rocketBoots: false },
    hasRocketBoots: false,
    facing: profile.facing || -1,
    x: START_X + 600 + (index * 80),
    y: 0,
    dropThroughTimer: 0,
    currentClass: botClass,
    name: initialName,
    rankId: initialRank.rankId,
    rankIndex: initialRank.rankIndex,
    id: `bot_${index + 1}`,
    botIndex: index,

    hp: botClass?.stats?.hp || 100,
    maxHp: botClass?.stats?.hp || 100,
    currentWeapon: profile.weapon || WEAPONS.AK47,
    shootCooldown: 0,
    isDead: false,
    respawnTimer: 0,
    deathTilt: 0,
    deathRotVel: 0,
    isSettled: false,
    pelvisY: 0,
    burstShotsRemaining: 0,
    burstPauseTimer: 0,
    grenadeCooldown: 0,

    isJetpacking: false,
    jetpackPower: 0,
    jetFuel: botClass?.stats?.jetMax || 144,
    jetMax: botClass?.stats?.jetMax || 144,

    difficulty: getBotDifficulty(),
    decisionTimer: 0,
    aimErrorAngle: 0,
    strafeTimer: 0,
    strafeDir: 0,
    chargeTarget: 0.55,
    idleDecisionTimer: 0,
    crouchTimer: 0,
    shootHesitationTimer: 0,
    strikerDashCooldown: 0,
    enforcerBlastCooldown: 0,
    enforcerGroundSlamCooldown: 0,
    raptorHoverTimer: 0,
    _lastNavX: 0,
    _lastNavY: 0,
    _stuckTimer: 0,
    _overheadEscapeDir: 0,
    _overheadEscapeLockTimer: 0,
    botKeys: instanceKeys
  });
  instance.prevX = instance.x;
  instance.prevY = instance.y;
  instance.oldX = instance.x;
  instance.oldY = instance.y;
  instance.vx = 0;
  instance.vy = 0;
  instance.airVx = 0;
  instance.knockbackVx = 0;
  instance.knockbackVy = 0;
  instance.aimX = instance.x + (instance.w || 24) * 0.5 + (instance.facing || 1) * 160;
  instance.aimY = instance.y + 20;
  ensureBotBrainState(instance);
  return instance;
}

export const bot = createBotInstance(0, getStoredBotEnabled());
export const bots = [bot];
export let botCount = getStoredSinglePlayerBotCount();

const initActiveState = getStoredBotEnabled();
let guardInit = 0;
while (bots.length < botCount && ++guardInit < 50) {
  bots.push(createBotInstance(bots.length, initActiveState));
}
for (let i = 0; i < bots.length; i++) {
  bots[i].active = initActiveState && (i < botCount);
}

export function setBotCount(count, options = {}) {
  const parsed = parseInt(count, 10);
  const num = Math.max(0, Math.min(7, isNaN(parsed) ? 1 : parsed));
  botCount = num;
  _cachedActiveBots = null;
  if (num > 0 && !options.isRemote && !botEnabled) {
    botEnabled = true;
    bot.active = true;
    try {
      if (!options.skipStorage) {
        localStorage.setItem('kih_bot_enabled_v1', 'true');
      }
    } catch (_) {}
  }
  let guardCount = 0;
  while (bots.length < num && ++guardCount < 50) {
    bots.push(createBotInstance(bots.length, botEnabled));
  }
  const curDiff = getBotDifficulty();
  for (let i = 0; i < bots.length; i++) {
    bots[i].difficulty = curDiff;
    bots[i].active = botEnabled && (i < num);
    if (!bots[i].active) {
      bots[i].isDead = false;
      bots[i].hp = 0;
    } else {
      const wasDeadOrZero = !!(bots[i].isDead || bots[i].hp <= 0);
      bots[i].isDead = false;
      if (bots[i].hp <= 0) {
        bots[i].hp = bots[i].maxHp || bots[i].currentClass?.stats?.hp || 100;
      }
      if (wasDeadOrZero) {
        resetCharacterPoseToStanding(bots[i], { facing: bots[i].facing, onGround: bots[i].onGround });
      }
    }
  }
  if (!options.isRemote && !options.skipStorage) {
    try {
      localStorage.setItem('kih_bot_count_v1', String(num));
    } catch (_) {}
  }
  if (num > 0 && botEnabled) {
    balanceBotClasses(player, bots.slice(0, num), null, options.botTeams || null);
  }
  if (typeof window !== 'undefined' && window.deathmatchState && window.deathmatchState.active) {
    if (typeof window.refreshDeathmatchParticipants === 'function') {
      const rPlayers = (typeof window.getActiveRemotePlayers === 'function') ? window.getActiveRemotePlayers() : window.remotePlayer;
      window.refreshDeathmatchParticipants(player, getActiveBots(), rPlayers);
    }
  }
  return botCount;
}

export function getBotCount() {
  try {
    const stored = localStorage.getItem('kih_bot_count_v1');
    if (stored !== null && stored !== undefined) {
      const parsed = parseInt(stored, 10);
      if (parsed >= 0 && parsed <= 7) {
        if (botCount !== parsed) {
          setBotCount(parsed, { skipStorage: true });
        }
        return parsed;
      }
    }
  } catch (_) {}
  return botCount;
}

let _cachedActiveBots = null;
let _cachedBotCount = -1;
let _cachedBotEnabled = null;
let _cachedDifficulty = null;

export function invalidateActiveBotsCache() {
  _cachedActiveBots = null;
}

export function getActiveBots() {
  const curDiff = getBotDifficulty();
  const isEnabled = !!(botEnabled && bot.active !== false && botCount > 0);

  if (
    _cachedActiveBots &&
    _cachedBotCount === botCount &&
    _cachedBotEnabled === isEnabled &&
    _cachedDifficulty === curDiff &&
    bots.length >= botCount
  ) {
    return _cachedActiveBots;
  }

  if (!isEnabled) {
    for (let i = 0; i < bots.length; i++) {
      if (bots[i]) bots[i].active = false;
    }
    _cachedActiveBots = [];
    _cachedBotCount = botCount;
    _cachedBotEnabled = false;
    _cachedDifficulty = curDiff;
    return _cachedActiveBots;
  }

  let guardActive = 0;
  while (bots.length < botCount && ++guardActive < 50) {
    bots.push(createBotInstance(bots.length, true));
  }
  for (let i = 0; i < bots.length; i++) {
    if (bots[i]) {
      bots[i].active = (i < botCount);
      bots[i].difficulty = curDiff;
    }
  }

  _cachedActiveBots = bots.slice(0, botCount).filter(b => b && b.active);
  _cachedBotCount = botCount;
  _cachedBotEnabled = true;
  _cachedDifficulty = curDiff;
  return _cachedActiveBots;
}

export function getMpBotCount() {
  return getTotalMpBotCount();
}

export function setMpBotCount(count) {
  const parsed = parseInt(count, 10);
  const num = Math.max(0, Math.min(6, isNaN(parsed) ? 2 : parsed));
  try {
    localStorage.setItem('kih_mp_bot_count', String(num));
  } catch (_) {}
  setBotCount(num, { skipStorage: true });
  return num;
}

export function getMpBotLayoutDescription() {
  return getMpMatchRosterSummary(mpMatchConfig);
}

function equipDroppedWeaponForBot(botTarget, droppedWeapon) {
  if (!botTarget || botTarget.isDead || !droppedWeapon) return false;
  const targetWep = droppedWeapon.weapon || WEAPONS[droppedWeapon.weaponId] || WEAPONS.AK47;
  cancelReload(botTarget, botTarget.currentWeapon);
  botTarget.currentWeapon = targetWep;
  if (!targetWep.isMelee && targetWep.id !== 'GRENADE') {
    botTarget._previousFirearm = targetWep;
  }
  botTarget.isHolstered = false;
  if (botTarget.loadout?.pocket1?.slots) {
    const activeIdx = Math.max(0, Math.min(2, botTarget.loadout.pocket1.activeSlotIndex || 0));
    botTarget.loadout.pocket1.slots[activeIdx] = droppedWeapon.weaponId || targetWep.id;
  }
  const newAmmo = getWeaponAmmo(botTarget, targetWep);
  if (newAmmo) {
    newAmmo.currentAmmo = droppedWeapon.currentAmmo;
    newAmmo.reserveAmmo = droppedWeapon.reserveAmmo;
    newAmmo.isReloading = false;
    newAmmo.reloadTimer = 0;
  }
  botTarget.isReloading = false;
  botTarget.reloadTimer = 0;
  botTarget.reloadProgress = 0;
  botTarget.shootTimer = 10;
  const idx = pickupState.droppedWeapons.indexOf(droppedWeapon);
  if (idx !== -1) {
    pickupState.droppedWeapons.splice(idx, 1);
  }
  return true;
}

/**
 * Glowna petla AI bota (zero alokacji na klatke, rozsynchronizowany skan co 5 klatek)
 */
export function updateBotBrain(_unusedBall, humanPlayer, groundY, spawnGrass, botTarget = bot, allCombatants = null) {
  if (!botTarget || !botTarget.active) return;
  updateWeaponState(botTarget);
  const bKeys = botTarget.botKeys || botKeys;
  const brain = ensureBotBrainState(botTarget);
  brain.tickCounter++;

  const curArenaObj = typeof getActiveArena === 'function' ? getActiveArena() : null;
  const currentArenaId = (curArenaObj?.id) || activeArenaId || 'ARENA_2';
  const isA1 = isArena1Id(currentArenaId);
  const isA2 = isArena2Id(currentArenaId);
  const isA3 = isArena3Id(currentArenaId);
  const isA4 = isArena4Id(currentArenaId);
  const isA5 = isArena5Id(currentArenaId);

  botTarget.isHolstered = false;
  botTarget.holsterWeight = 0.0;

  if (!window?.isMenuShowcase && deathmatchState && deathmatchState.active && deathmatchState.matchPhase === 'COUNTDOWN') {
    bKeys.left = false;
    bKeys.right = false;
    bKeys.up = false;
    bKeys.down = false;
    bKeys.shoot = false;
    bKeys.jump = false;
    bKeys.jetpack = false;
    botTarget.vx = 0;
    botTarget.vy = 0;
    botTarget.airVx = 0;
    botTarget.isShooting = false;
    botTarget.isJumping = false;
    if (humanPlayer) {
      botTarget.aimX = humanPlayer.x + (humanPlayer.w || 24) / 2;
      botTarget.aimY = humanPlayer.y + 20;
      botTarget.facing = (botTarget.aimX < botTarget.x) ? -1 : 1;
    }
    return;
  }

  const targetEnemy = acquireBotEnemyTarget(botTarget, humanPlayer, allCombatants);
  const meleeTargets = brain.meleeTargetsScratch;
  meleeTargets.length = 0;
  if (targetEnemy) meleeTargets[0] = targetEnemy;

  if (botTarget.isDead || botTarget.isAcidDying || (botTarget.acidDeath && botTarget.acidDeath.active)) {
    bKeys.left = false;
    bKeys.right = false;
    bKeys.up = false;
    bKeys.down = false;
    bKeys.space = false;
    botTarget.isJetpacking = false;
    botTarget.jetpackPower = 0;
    botTarget.isShooting = false;
    botTarget.isCharging = false;
    botTarget.isJumpCharging = false;
    resetBotMobilityState(botTarget, brain);
    updatePlayer(bKeys, null, groundY, null, spawnGrass, botTarget, allCombatants || meleeTargets);
    return;
  }

  if (botTarget.staggerTimer > 0 || ((botTarget.staggerRecoveryTimer || 0) > 0)) {
    bKeys.left = false;
    bKeys.right = false;
    bKeys.up = false;
    bKeys.down = false;
    bKeys.space = false;
    botTarget.isJetpacking = false;
    botTarget.jetpackPower = 0;
    botTarget.isShooting = false;
    botTarget.isCharging = false;
    botTarget.decisionTimer = 0;
    botTarget.shootPoseTimer = 0;
    resetBotMobilityState(botTarget, brain);
    updatePlayer(bKeys, null, groundY, null, spawnGrass, botTarget, meleeTargets);
    return;
  }

  if (botTarget.frozen) {
    bKeys.left = false;
    bKeys.right = false;
    bKeys.up = false;
    bKeys.down = false;
    bKeys.space = false;
    botTarget.isJetpacking = false;
    botTarget.jetpackPower = 0;
    botTarget.vx = 0;
    botTarget.airVx = 0;
    botTarget.isShooting = false;
    botTarget.isCharging = false;
    botTarget.shootPoseTimer = 0;
    resetBotMobilityState(botTarget, brain);
    updatePlayer(bKeys, null, groundY, null, spawnGrass, botTarget, meleeTargets);
    return;
  }

  const botCenterX = botTarget.x + (botTarget.w || 24) / 2;
  const botCenterY = botTarget.y + (botTarget.h || 70) / 2;
  const feetY = botTarget.y + (botTarget.h || 70);

  if (botTarget.burstPauseTimer > 0) botTarget.burstPauseTimer--;
  if (botTarget.decisionTimer > 0) botTarget.decisionTimer--;
  if (botTarget.strafeTimer > 0) botTarget.strafeTimer--;
  if (botTarget.idleDecisionTimer > 0) botTarget.idleDecisionTimer--;
  if (botTarget.shootHesitationTimer > 0) botTarget.shootHesitationTimer--;
  if (botTarget.grenadeCooldown > 0) {
    botTarget.grenadeCooldown = Math.max(0, botTarget.grenadeCooldown - (1 / 60));
  }
  if (botTarget.crouchTimer > 0) {
    botTarget.crouchTimer--;
    if (botTarget.crouchTimer <= 0) bKeys.down = false;
  } else {
    bKeys.down = false;
  }
  if (botTarget.strikerDashCooldown > 0) botTarget.strikerDashCooldown--;
  if (botTarget.enforcerBlastCooldown > 0) botTarget.enforcerBlastCooldown--;
  if (botTarget.enforcerGroundSlamCooldown > 0) botTarget.enforcerGroundSlamCooldown--;
  if (botTarget.raptorHoverTimer > 0) botTarget.raptorHoverTimer--;
  if (brain.edgeBrakeTimer > 0) brain.edgeBrakeTimer--;
  if (brain.facingLockTimer > 0) brain.facingLockTimer--;
  if (brain.underhangLockTimer > 0) brain.underhangLockTimer--;
  if (brain.lastOverhangClearTimer > 0) brain.lastOverhangClearTimer--;
  if (brain.verticalFlankLockTimer > 0) brain.verticalFlankLockTimer--;
  if (brain.gapCrossTimer > 0) brain.gapCrossTimer--;

  const hasJetpack = hasJetpackEquipped(botTarget);
  const isEnforcer = false;
  const isStriker = hasRocketBootsEquipped(botTarget);
  const isRaptor = hasJetpack && (botTarget.combatRole === 'RECON');
  const diffCfg = getBotDifficultyConfig(botTarget);

  const distToEnemy = targetEnemy
    ? Math.hypot((targetEnemy.x + (targetEnemy.w || 24) / 2) - botCenterX, (targetEnemy.y + (targetEnemy.h || 70) / 2) - botCenterY)
    : Infinity;

  // Rozsynchronizowane ciezkie zapytania (raycast LOS + skan zagrozen/beczek/zrzutow co 5 klatek per bot)
  const sensorDue = ((brain.tickCounter + (botTarget.botIndex || 0)) % 5 === 0) || brain.forceSensorRefresh;
  if (sensorDue) {
    brain.forceSensorRefresh = false;
    let losTx = botCenterX + (botTarget.facing || 1) * 160;
    let losTy = botTarget.y + 20;
    if (targetEnemy && !targetEnemy.isDead) {
      losTx = targetEnemy.x + (targetEnemy.w || 24) * 0.5;
      losTy = targetEnemy.y + (targetEnemy.h || 70) * 0.4;
    } else if (brain.memoryTimer > 0) {
      losTx = brain.lastKnownX;
      losTy = brain.lastKnownY;
    }
    evaluateBotLineOfSight(botTarget, losTx, losTy, currentArenaId, groundY, brain);
    scanTacticalEnvironment(botTarget, targetEnemy, currentArenaId, groundY, diffCfg, brain);
    brain.barrelRollAccepted = brain.barrelOppActive && (Math.random() < (diffCfg.barrelHuntChance || 0));
  }

  const acidHazardY = (isA2 && ACID_SURGE_SYSTEM && typeof ACID_SURGE_SYSTEM.currentY === 'number')
    ? ACID_SURGE_SYSTEM.currentY
    : ((ARENA_2_CONFIG && ARENA_2_CONFIG.hazardZoneY) || 2160);

  updateBotAwarenessAndReaction(botTarget, targetEnemy, brain, diffCfg);
  const a2Escape = isA2
    ? evaluateArena2AcidEscapeTarget(botTarget, curArenaObj, brain, brain._a2EscapeScratch || (brain._a2EscapeScratch = { shouldEscape: false, targetX: 2000, targetY: 960, useAirflow: false, preferJetpack: false }))
    : null;
  if (a2Escape && a2Escape.shouldEscape) {
    brain.hazardActive = true;
    brain.hazardType = 'ACID';
    brain.hazardX = a2Escape.targetX;
    brain.hazardY = acidHazardY;
    brain.hazardRadius = 400;
    brain.hazardSafeDir = a2Escape.targetX >= botCenterX ? 1 : -1;
    brain.hazardUrgency = 2;
  }
  if (brain.hazardActive) brain.hazardDelayCounter++;
  else brain.hazardDelayCounter = 0;

  const modeArenaCtx = fillBotModeInputs(botTarget, humanPlayer, allCombatants, currentArenaId, brain);
  const modeObj = resolveBotModeObjective(botTarget, brain, brain._enemiesScratch, brain._teammatesScratch, modeArenaCtx);

  selectBotWeaponForRange(botTarget, distToEnemy, {
    isRaptor,
    isEnforcer,
    hasLos: brain.hasLos,
    muzzleObstacleDist: brain.muzzleObstacleDist
  });

  const isShowcase = (typeof window !== 'undefined' && window.isMenuShowcase);
  const isTargetingHuman = targetEnemy ? (!targetEnemy.isBot || targetEnemy === humanPlayer) : false;
  const canEngageTarget = targetEnemy ? (isShowcase || !isTargetingHuman || isBotVisibleToPlayer(botTarget)) : false;

  tryBotGrenadeThrow(
    botTarget,
    targetEnemy,
    { canEngageTarget, distToEnemy, diffCfg, brain },
    { throwTacticalGrenade }
  );

  // Priorytety maszyny stanow: RECOVER > EVADE_HAZARD > UNSTUCK > LOOT > ENGAGE/FLANK > PATROL
  const jetMax = botTarget.jetMax || 144;
  const curFuel = botTarget.jetFuel || 0;
  const isAirborne = botTarget.isJumping || !botTarget.onGround;
  const safeUnderFeet = isAirborne ? getWalkableSurfaceBelow(botCenterX, feetY + 8, currentArenaId) : 0;

  if (brain.gapCrossTimer > 0) {
    const landedOnTargetIsland = !!(botTarget.onGround && brain.gapCrossTimer < 52 && Math.abs(botCenterX - brain.gapCrossTargetX) < 240);
    if (landedOnTargetIsland || (!isEnforcer && curFuel <= jetMax * 0.22)) {
      brain.gapCrossTimer = 0;
      brain.verticalFlankMode = 'NONE';
    }
  } else if (botTarget.onGround && brain.verticalFlankMode === 'GAP_CROSS') {
    brain.verticalFlankMode = 'NONE';
  }
  const activeGapCross = !!(
    brain.gapCrossTimer > 0 &&
    (isEnforcer || curFuel > jetMax * 0.22) &&
    !(isA1 && feetY > 3480) &&
    !(isA2 && feetY > acidHazardY - 120) &&
    !(isA3 && botCenterX >= 1540 && botCenterX <= 2860 && feetY > 1250)
  );

  let targetX = typeof botTarget.lastTargetX === 'number' ? botTarget.lastTargetX : botCenterX;
  let targetY = targetEnemy ? targetEnemy.y : (isA1 ? 1850 : (isA2 ? 420 : (isA3 ? 1130 : groundY)));

  const isDroppingDown = !!(
    (brain.verticalFlankMode === 'DROP_DOWN' || (targetEnemy && !targetEnemy.isDead && !brain.hasLos && targetEnemy.y > botTarget.y + 95)) &&
    Math.abs(((targetEnemy && !targetEnemy.isDead) ? (targetEnemy.x + (targetEnemy.w || 24) * 0.5) : targetX) - botCenterX) < 420
  );
  if (!activeGapCross && !isDroppingDown && isAirborne && safeUnderFeet === null && !brain.rescueActive && Math.abs(botTarget.vx || 0) >= 1.8 && (botTarget.vy || 0) < 2.0 && feetY < 3250) {
    const airMoveDir = (botTarget.vx || 0) < 0 ? -1 : 1;
    const hasAirCrossFuel = (curFuel >= jetMax * 0.42) || (isEnforcer && botTarget.enforcerBlastCooldown <= 0);
    if (hasAirCrossFuel && findGapCrossIslandTarget(botTarget, airMoveDir, currentArenaId, brain)) {
      const crossDist = Math.abs((brain.gapCrossTargetX || botCenterX) - botCenterX);
      brain.gapCrossTimer = Math.min(75, Math.max(48, Math.round(crossDist / 6.5)));
      brain.gapCrossDir = airMoveDir;
      brain.verticalFlankMode = 'GAP_CROSS';
      brain.edgeBrakeTimer = 0;
    }
  }

  const activeGapCrossFinal = !!(
    brain.gapCrossTimer > 0 &&
    (isEnforcer || curFuel > jetMax * 0.22) &&
    !(isA1 && feetY > 3480) &&
    !(isA2 && feetY > acidHazardY - 120) &&
    !(isA3 && botCenterX >= 1540 && botCenterX <= 2860 && feetY > 1250)
  );

  const shouldRecover = !!(
    !activeGapCrossFinal &&
    isAirborne &&
    safeUnderFeet === null &&
    (
      brain.rescueActive ||
      (botTarget.vy || 0) > -0.5 ||
      (isA1 && feetY > 3350) ||
      (isA2 && feetY > acidHazardY - 170) ||
      (isA3 && botCenterX >= 1540 && botCenterX <= 2860 && feetY > 1200)
    )
  );

  if (botTarget.onGround && brain.verticalFlankMode === 'DROP_DOWN' && feetY > brain.verticalFlankOriginY + 85) {
    brain.verticalFlankMode = 'NONE';
    brain.verticalFlankLockTimer = 0;
    brain.forceSensorRefresh = true;
  }

  let overheadCheckedThisTick = false;

  if (shouldRecover) {
    brain.rescueActive = true;
    brain.state = 'RECOVER';
    brain.verticalFlankMode = 'NONE';
    findNearestSafeLedge(botCenterX, feetY, currentArenaId, brain);
    targetX = brain.rescueTargetX;
    targetY = brain.rescueTargetY - 40;
    checkOverheadClearance(botTarget, targetY, currentArenaId, brain);
    overheadCheckedThisTick = true;
    if (brain.overheadBlocked) {
      targetX = brain.overheadExitX;
    }
  } else {
    brain.rescueActive = false;

    if (brain.hazardActive && (brain.hazardDelayCounter >= (diffCfg.hazardDelayFrames || 0) || (a2Escape && a2Escape.shouldEscape))) {
      brain.state = 'EVADE_HAZARD';
      brain.verticalFlankMode = 'NONE';
      brain.gapCrossTimer = 0;
      if (a2Escape && a2Escape.shouldEscape) {
        targetX = a2Escape.targetX;
        targetY = a2Escape.targetY;
      } else {
        targetX = botCenterX + (brain.hazardSafeDir || 1) * 260;
        targetY = (brain.hazardType === 'ACID') ? 420 : botTarget.y;
      }
    } else if (activeGapCrossFinal) {
      brain.state = (targetEnemy && !targetEnemy.isDead) ? 'FLANK' : 'PATROL';
      brain.verticalFlankMode = 'GAP_CROSS';
      brain.edgeBrakeTimer = 0;
      targetX = brain.gapCrossTargetX;
      targetY = brain.gapCrossTargetY - 56;
    } else if (brain.lootActive && (!targetEnemy || distToEnemy > 190 || !brain.hasLos)) {
      brain.state = 'LOOT';
      brain.verticalFlankMode = 'NONE';
      targetX = brain.lootX;
      targetY = brain.lootY;
      if (brain.lootType === 'WEAPON' && brain.lootRef && Math.hypot(botCenterX - brain.lootX, feetY - brain.lootY) < 42) {
        equipDroppedWeaponForBot(botTarget, brain.lootRef);
        brain.lootActive = false;
        brain.forceSensorRefresh = true;
      }
    } else if (
      targetEnemy &&
      brain.backstabReactTimer <= 0 &&
      brain.reactionTimer <= 0 &&
      (!targetEnemy.isDead || (targetEnemy.isZombie && targetEnemy.hasHead && !targetEnemy.decapitated))
    ) {
      const isLyingZombie = !!(targetEnemy.isZombie && targetEnemy.isDead);
      const isEnemyDown = ((targetEnemy.staggerTimer > 0) || targetEnemy.isProne || isLyingZombie);
      const enemyX = targetEnemy.x + (targetEnemy.w || 24) * 0.5;
      const arenaW = getArenaHorizontalWidth(currentArenaId);
      if (!brain.hasLos) {
        brain.state = 'FLANK';
        const useModeGoal = !!(brain.memoryTimer <= 0 && modeObj && modeObj.active && (modeObj.kind === 'SUPPLY' || distToEnemy > 380));
        const goalX = useModeGoal ? modeObj.x : (brain.memoryTimer > 0 ? brain.lastKnownX : enemyX);
        const goalY = useModeGoal ? modeObj.y : (brain.memoryTimer > 0 ? brain.lastKnownY : targetEnemy.y);
        const dyToGoal = goalY - botTarget.y;

        if (dyToGoal > 95) {
          // Cel pietro nizej za sufitem/podloga: idz do bezpiecznej krawedzi i zeskocz na nizsza polke (DROP_DOWN)
          brain.verticalFlankMode = 'DROP_DOWN';
          if (botTarget.onGround) {
            targetX = findCurrentIslandDropTarget(botTarget, goalX, goalY, currentArenaId, brain);
          } else if (botTarget.y < brain.verticalFlankOriginY + 55) {
            targetX = brain.verticalFlankTargetX;
          } else {
            targetX = goalX;
          }
          targetY = goalY;
        } else if (dyToGoal < -95) {
          // Cel pietro wyzej: sprawdz nawis nad glowa, najpierw wyjdz poza obrys skaly, dopiero potem lec w gore
          brain.verticalFlankMode = 'CLIMB_AROUND';
          checkOverheadClearance(botTarget, goalY, currentArenaId, brain);
          overheadCheckedThisTick = true;
          if (brain.overheadBlocked) {
            targetX = brain.overheadExitX;
            targetY = botTarget.y;
          } else {
            targetX = goalX;
            targetY = goalY;
          }
        } else {
          if (brain.verticalFlankMode !== 'GAP_CROSS') brain.verticalFlankMode = 'NONE';
          if (brain.memoryTimer > 0) {
            targetX = brain.lastKnownX;
            targetY = brain.lastKnownY;
          } else if (brain.verticalFlankLockTimer > 0 && brain.verticalFlankDir !== 0) {
            targetX = botCenterX + brain.verticalFlankDir * 240;
          } else if (distToEnemy > 420) {
            targetX = Math.max(200, Math.min(arenaW - 200, goalX));
          } else {
            targetX = Math.max(200, Math.min(arenaW - 200, botCenterX + (brain.flankDir || 1) * 180));
          }
        }
      } else {
        brain.state = 'ENGAGE';
        if (brain.verticalFlankMode !== 'GAP_CROSS') brain.verticalFlankMode = 'NONE';
        const wepId = botTarget.currentWeapon?.id || 'AK47';
        if (isEnemyDown) {
          const dirFromEnemy = Math.sign(botCenterX - enemyX) || (botTarget.facing ? -botTarget.facing : 1);
          targetX = enemyX + dirFromEnemy * (isLyingZombie ? 110 : 140);
        } else if (wepId === 'SNIPER') {
          if (distToEnemy < 250) targetX = Math.max(200, Math.min(arenaW - 200, enemyX + (botCenterX >= enemyX ? 340 : -340)));
          else if (distToEnemy > 680) targetX = enemyX;
          else targetX = botCenterX;
        } else if (wepId === 'RPG7') {
          targetX = distToEnemy < 240 ? Math.max(200, Math.min(arenaW - 200, enemyX + (botCenterX >= enemyX ? 280 : -280))) : enemyX;
        } else if (wepId === 'SHOTGUN' || wepId === 'FLAMETHROWER' || botTarget.currentWeapon?.isMelee) {
          targetX = enemyX;
        } else {
          targetX = distToEnemy < 160 ? Math.max(200, Math.min(arenaW - 200, enemyX + (botCenterX >= enemyX ? 200 : -200))) : enemyX;
        }
      }
    } else {
      brain.state = 'PATROL';
      if (brain.backstabReactTimer > 0 || brain.reactionTimer > 0) {
        brain.verticalFlankMode = 'NONE';
        targetX = botCenterX + (botTarget.facing || 1) * 100;
      } else {
        const objX = modeObj && modeObj.active ? modeObj.x : (isA1 ? 2000 : (isA2 ? 2000 : (isA3 ? 2200 : (isA5 ? 800 : 1600))));
        const objY = modeObj && modeObj.active ? modeObj.y : (isA1 ? 1850 : (isA2 ? 420 : (isA3 ? 1130 : groundY)));
        const dyToObj = objY - botTarget.y;
        if (dyToObj > 95) {
          brain.verticalFlankMode = 'DROP_DOWN';
          if (botTarget.onGround) {
            targetX = findCurrentIslandDropTarget(botTarget, objX, objY, currentArenaId, brain);
          } else if (botTarget.y < brain.verticalFlankOriginY + 55) {
            targetX = brain.verticalFlankTargetX;
          } else {
            targetX = objX;
          }
          targetY = objY;
        } else if (dyToObj < -95) {
          brain.verticalFlankMode = 'CLIMB_AROUND';
          checkOverheadClearance(botTarget, objY, currentArenaId, brain);
          overheadCheckedThisTick = true;
          if (brain.overheadBlocked) {
            targetX = brain.overheadExitX;
            targetY = botTarget.y;
          } else {
            targetX = objX;
            targetY = objY;
          }
        } else {
          brain.verticalFlankMode = 'NONE';
          targetX = objX;
          targetY = objY;
        }
      }
    }
  }

  targetX = updateCornerEscapeAndAllySeparation(botTarget, allCombatants, targetEnemy, currentArenaId, brain, targetX);

  if (!overheadCheckedThisTick && (isAirborne || targetY < botTarget.y - 52)) {
    checkOverheadClearance(botTarget, targetY, currentArenaId, brain);
  } else if (!overheadCheckedThisTick && !isAirborne) {
    brain.overheadBlocked = false;
    brain.overheadCeilingY = -Infinity;
  }

  if (botTarget.decisionTimer <= 0) {
    const dRange = Math.max(1, diffCfg.decisionMax - diffCfg.decisionMin);
    botTarget.decisionTimer = Math.floor(Math.random() * dRange + diffCfg.decisionMin);
    const errRange = Math.max(0.5, diffCfg.aimErrorMax - diffCfg.aimErrorMin);
    const errorDeg = (diffCfg.aimErrorMin + Math.random() * errRange) * (Math.random() < 0.5 ? -1 : 1);
    botTarget.aimErrorAngle = errorDeg * (Math.PI / 180);
  }

  botTarget.lastTargetX = targetX;
  botTarget.lastTargetY = targetY;

  const diffX = targetX - botCenterX;
  if (brain.edgeBrakeTimer > 0 && !brain.rescueActive) {
    bKeys.left = false;
    bKeys.right = false;
  } else if (brain.unstuckActionTimer <= 0) {
    if (Math.abs(diffX) < 30) {
      bKeys.left = false;
      bKeys.right = false;
    } else if (diffX > 0) {
      bKeys.right = true;
      bKeys.left = false;
      applyFacingHysteresis(botTarget, 1, brain, false);
    } else {
      bKeys.left = true;
      bKeys.right = false;
      applyFacingHysteresis(botTarget, -1, brain, false);
    }
  }

  if (isA5 && typeof window !== 'undefined' && window.arena5State) {
    const a5 = window.arena5State;
    if (a5.recyclerY < 1200 && botTarget.y > a5.recyclerY - 120) {
      bKeys.up = true;
    }
    if (botTarget._jumpAttemptCooldown > 0) botTarget._jumpAttemptCooldown--;
    if (botTarget.onGround && !botTarget.isJumping && Math.abs(botTarget.vx || 0) < 0.25 && (bKeys.left || bKeys.right) && (!botTarget._jumpAttemptCooldown || botTarget._jumpAttemptCooldown <= 0)) {
      bKeys.up = true;
      botTarget._jumpAttemptCooldown = 22;
    }
  }

  const isUnderFigure = evaluateBotUnstuck(botTarget, bKeys, targetX, targetY, currentArenaId, groundY, spawnGrass, brain);
  if (!isUnderFigure && !brain.overheadBlocked && !brain.edgeCliffAhead && botTarget.onGround && !botTarget.isJumping) {
    const covMoveDir = bKeys.right ? 1 : (bKeys.left ? -1 : 0);
    if (covMoveDir !== 0 && shouldBotJumpOverLowCover(botTarget, covMoveDir)) {
      bKeys.up = true;
    }
  }

  // Sonda wyprzedzajaca krawedz (ALL 3 levels): rozroznia SAFE_WALK / DROP_TO_LEDGE / ABYSS_CLIFF
  if (botTarget.onGround && !botTarget.isJumping && !brain.rescueActive && brain.gapCrossTimer <= 0) {
    const moveDir = bKeys.right ? 1 : (bKeys.left ? -1 : 0);
    if (moveDir !== 0) {
      const edgeStatus = evaluateLookAheadEdge(botTarget, moveDir, currentArenaId, brain);
      brain.edgeCliffAhead = (edgeStatus === 'ABYSS_CLIFF');
      if (edgeStatus === 'DROP_TO_LEDGE') {
        const allowIntentionalDrop = !!(
          brain.verticalFlankMode === 'DROP_DOWN' ||
          (brain.state === 'EVADE_HAZARD' && brain.hazardType !== 'ACID') ||
          (targetEnemy && !targetEnemy.isDead && targetEnemy.y > botTarget.y + 85) ||
          (brain.state === 'FLANK' && targetY > botTarget.y + 75)
        );
        if (!allowIntentionalDrop) {
          bKeys.left = false;
          bKeys.right = false;
          brain.edgeBrakeTimer = 10;
          applyFacingHysteresis(botTarget, -moveDir, brain, false);
        }
      } else if (edgeStatus === 'ABYSS_CLIFF') {
        const hasAliveEnemy = hasAnyAliveEnemy(botTarget, humanPlayer, allCombatants);
        const hasCrossIntent = !!(
          brain.state === 'ENGAGE' ||
          brain.state === 'FLANK' ||
          brain.memoryTimer > 0 ||
          brain.cornerEscapeTimer > 0 ||
          brain.allySeparateTimer > 0 ||
          (brain.state === 'PATROL' && (hasAliveEnemy || brain.tickCounter > 45))
        );
        const hasCrossFuel = (curFuel >= jetMax * 0.42) || (isEnforcer && botTarget.enforcerBlastCooldown <= 0);
        const isLocalDropDown = !!(
          (brain.verticalFlankMode === 'DROP_DOWN' || (targetEnemy && !targetEnemy.isDead && !brain.hasLos && targetEnemy.y > botTarget.y + 95)) &&
          Math.abs(((targetEnemy && !targetEnemy.isDead) ? (targetEnemy.x + (targetEnemy.w || 24) * 0.5) : targetX) - botCenterX) < 420
        );
        const canCross = !isLocalDropDown && hasCrossIntent && hasCrossFuel && findGapCrossIslandTarget(botTarget, moveDir, currentArenaId, brain);
        if (canCross) {
          const crossDist = Math.abs((brain.gapCrossTargetX || botCenterX) - botCenterX);
          brain.gapCrossTimer = Math.min(75, Math.max(48, Math.round(crossDist / 6.5)));
          brain.gapCrossDir = moveDir;
          brain.verticalFlankMode = 'GAP_CROSS';
          brain.edgeBrakeTimer = 0;
          targetX = brain.gapCrossTargetX;
          targetY = brain.gapCrossTargetY - 56;
          if (isEnforcer && botTarget.enforcerBlastCooldown <= 0) {
            triggerEnforcerBlastJump(botTarget, moveDir * 0.95, spawnGrass);
            botTarget.enforcerBlastCooldown = 85;
          } else {
            bKeys.up = true;
          }
        } else {
          bKeys.left = false;
          bKeys.right = false;
          brain.edgeBrakeTimer = 14;
          if (brain.verticalFlankMode === 'DROP_DOWN' || brain.verticalFlankMode === 'CLIMB_AROUND' || brain.state === 'FLANK') {
            brain.verticalFlankDir = -moveDir;
            brain.verticalFlankLockTimer = 60;
            brain.flankDir = -moveDir;
          }
          if (brain.overheadBlocked || brain.underhangLockTimer > 0 || brain.underhangEscapeDir === moveDir) {
            brain.underhangEscapeDir = -moveDir;
            brain.underhangLockTimer = 60;
          }
          applyFacingHysteresis(botTarget, -moveDir, brain, false);
        }
      }
    } else {
      brain.edgeCliffAhead = false;
      brain.edgeStatus = 'SAFE_WALK';
    }
  } else if (activeGapCrossFinal) {
    brain.edgeCliffAhead = false;
    brain.edgeBrakeTimer = 0;
    if (brain.gapCrossDir < 0) {
      bKeys.left = true;
      bKeys.right = false;
    } else if (brain.gapCrossDir > 0) {
      bKeys.right = true;
      bKeys.left = false;
    }
    if (botTarget.onGround && !botTarget.isJumping) {
      bKeys.up = true;
    }
  }

  if (targetY < botTarget.y - 48 && !isUnderFigure && !brain.overheadBlocked && !brain.edgeCliffAhead) {
    if (!botTarget.isJumping) {
      if (isEnforcer && botTarget.enforcerBlastCooldown <= 0 && botTarget.onGround) {
        const blastDirX = Math.abs(diffX) > 25 ? (Math.sign(diffX) * 0.9) : (botTarget.facing || 1) * 0.3;
        triggerEnforcerBlastJump(botTarget, blastDirX, spawnGrass);
        botTarget.enforcerBlastCooldown = diffCfg.enforcerClimbCooldown;
      } else if (!isEnforcer) {
        bKeys.up = true;
      }
    }
  }

  if (targetY > botTarget.y + 70) {
    if (botTarget.onGround && botTarget.currentPlatform && isPlatformDropThroughAllowed(botTarget.currentPlatform)) {
      const platThick = botTarget.currentPlatform.thickness || botTarget.currentPlatform.h || 20;
      const testFeetY = botTarget.y + botTarget.h + platThick + 14;
      const safeBelow = getSafeSurfaceBelow(botCenterX, testFeetY, currentArenaId);
      if (safeBelow !== null && safeBelow <= targetY + 140) {
        botTarget.dropThroughTimer = 20;
        botTarget.dropThroughPlatform = botTarget.currentPlatform;
        botTarget._dropThroughOriginY = (typeof botTarget.currentGroundY === 'number') ? botTarget.currentGroundY : feetY;
        botTarget.y += 4;
        botTarget.currentPlatform = null;
        botTarget.onGround = false;
        botTarget.isJumping = true;
        botTarget.vy = Math.max(botTarget.vy || 0, 4.2);
      }
    }
  }

  const hitReach = botTarget.currentClass?.stats?.hitReach || 56;
  const hipX = botCenterX;
  const hipY = botTarget.y + botTarget.h - 40 + (botTarget.pelvisY || 0);

  updateBotClassAbilities(
    botTarget,
    targetEnemy,
    bKeys,
    {
      isAirborne,
      isEnforcer,
      isStriker,
      botCenterX,
      botCenterY,
      distToEnemy,
      diffCfg,
      isA2,
      isA3,
      isA1,
      currentArenaId,
      spawnGrass,
      brain
    },
    {
      triggerEnforcerBlastJump,
      triggerEnforcerGroundSlam,
      triggerStrikerAirDash,
      triggerStrikerGroundDash,
      getSafeSurfaceBelow
    }
  );

  updateBotMobility(botTarget, targetEnemy, bKeys, {
    isAirborne, isUnderFigure, currentArenaId, botCenterX, botCenterY,
    feetY, targetX, targetY, distToEnemy, safeUnderFeet, diffCfg, brain
  });

  updateBotJetpackFlight(
    botTarget,
    targetEnemy,
    bKeys,
    {
      isEnforcer: !hasJetpack,
      isRaptor,
      isAirborne,
      isA2,
      isA3,
      isA5,
      isA1,
      currentArenaId,
      botCenterX,
      targetY,
      isUnderFigure,
      distToEnemy,
      diffCfg,
      acidHazardY,
      brain
    },
    {
      shouldBotJetpackAssistStep,
      getSafeSurfaceBelow,
      getJetpackNozzlePos,
      spawnJetpackSparks
    }
  );

  updateBotCombatStrafe(botTarget, targetEnemy, bKeys, {
    distToEnemy,
    diffCfg,
    brain,
    currentArenaId,
    checkLookAheadEdge,
    evaluateLookAheadEdge,
    isUnderFigure
  });

  updateBotAimAndFire(
    botTarget,
    targetEnemy,
    { botCenterX, botCenterY, distToEnemy, diffCfg, canEngageTarget, brain },
    { shootWeapon }
  );

  tryBotSpartanKick(
    botTarget,
    targetEnemy,
    { hitReach, hipX, hipY, diffCfg, meleeTargets },
    { executeReleaseKick }
  );

  // Nadrzedny bezpiecznik granicy mapy: blokuje pchanie w niewidzialna sciane konca swiata (poza RECOVER nad przepascia)
  const borderArenaW = modeArenaCtx.worldWidth || getArenaHorizontalWidth(currentArenaId);
  if (brain.state !== 'RECOVER' && !brain.rescueActive && !botTarget.isRolling) {
    if (brain.borderBounceTimer > 0) {
      brain.borderBounceTimer--;
      const bounceDir = brain.borderBounceDir || (botTarget.x < borderArenaW * 0.5 ? 1 : -1);
      bKeys.left = bounceDir < 0;
      bKeys.right = bounceDir > 0;
      if (botTarget.x < 110 || botTarget.x > borderArenaW - 110) {
        bKeys.up = false;
      }
      applyFacingHysteresis(botTarget, bounceDir, brain, false);
    } else if ((botTarget.x > borderArenaW - 95 && bKeys.right) || (botTarget.x < 95 && bKeys.left)) {
      const inwardDir = botTarget.x < 95 ? 1 : -1;
      brain.borderBounceDir = inwardDir;
      brain.borderBounceTimer = 45;
      brain.verticalFlankDir = inwardDir;
      brain.verticalFlankLockTimer = Math.max(brain.verticalFlankLockTimer || 0, 45);
      brain.underhangEscapeDir = inwardDir;
      brain.underhangLockTimer = Math.max(brain.underhangLockTimer || 0, 45);
      bKeys.left = inwardDir < 0;
      bKeys.right = inwardDir > 0;
      bKeys.up = false;
      applyFacingHysteresis(botTarget, inwardDir, brain, false);
    }
  }

  updatePlayer(bKeys, null, groundY, null, spawnGrass, botTarget, meleeTargets);
}

if (typeof window !== 'undefined') {
  window.setBotCount = setBotCount;
  window.setBotEnabled = setBotEnabled;
}
