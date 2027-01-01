// =========================================================================
// BOT.JS - SZTUCZNA INTELIGENCJA PRZECIWNIKA (ARCHITEKTURA 3-POZIOMOWA)
// =========================================================================

import { createPlayerInstance, updatePlayer, executeReleaseKick, throwTacticalGrenade, getJetpackNozzlePos, player, setPlayerClass } from './player.js';
import { recordBotBlackboxTick } from './dev/botBlackbox.js';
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
  resolveBotClimbAroundTarget,
  updateCornerEscapeAndAllySeparation,
  evaluateArena2AcidEscapeTarget
} from './botNavigation.js';
import {
  resolveActivePatrolWaypoint,
  updateBotVerticalEscape,
  evaluateTargetAboveBlocked
} from './botVerticalNav.js';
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
  getArenaHorizontalWidth,
  isArena1Id,
  isArena2Id,
  isArena3Id,
  isArena4Id,
  isArena5Id
} from './botSensors.js';
import {
  scanTacticalEnvironment,
  tickBotTacticsTimers,
  evaluateBotSurvivalTactics,
  handleBotAbyssCliffEdge,
  handleBotEdgeDuringClimbOrFire,
  updateArena5BotStepJump,
  fillNavLiveHazardContext
} from './botTactics.js';
import {
  NAV_MODE,
  updateBotNavRunner,
  applyNavControlToKeys,
  resetBotNavState,
  enforceNavWorldBorderGuard,
  getCachedArenaNavGraph
} from './botNavRunner.js';
import {
  tickBotNavHeatmap,
  resetBotNavHeatmap,
  resolveHeatmapTeamIndex,
  getBotHeatmapQuery
} from './botNavHeatmap.js';
import { START_X } from './config.js';
import { shootWeapon, updateWeaponState } from './weapons.js';
import { WEAPONS, getWeaponAmmo, cancelReload } from './weapons/transform.js';
import { pickupState } from './pickup/state.js';
import { spawnJetpackSparks } from './world.js';
import { getActiveArena, activeArenaId, ARENA_PLATFORMS } from './obstacles.js';
import { ARENA_2_CONFIG, ACID_SURGE_SYSTEM } from './arenas/arena2.js';
import { isAboveArena4TopEdge } from './arenas/arena4/layout.js';
import { CORE_ROLE, evaluateBotTurretCoreDecision, applyBotTurretCoreMovement, updateBotTurretOperator } from './arenas/arena4/botTurretCoreAI.js';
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
  initBotFairLoadout,
  registerBotPickedUpWeapon,
  isTargetWithinEngagementRange,
  isFriendlyInBlastRadius,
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
  crouch: false,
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

  initBotFairLoadout(botTarget, role);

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
      if (parsed >= 1 && parsed <= 9) return parsed;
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
  const instanceKeys = (index === 0) ? botKeys : { left: false, right: false, up: false, down: false, crouch: false, space: false };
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
    decisionTimer: (index * 7) % 19,
    aimErrorAngle: 0,
    strafeTimer: 0,
    strafeDir: 0,
    chargeTarget: 0.55,
    idleDecisionTimer: (index * 11) % 27,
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
  initBotFairLoadout(instance, botRole);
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
  const num = Math.max(0, Math.min(9, isNaN(parsed) ? 1 : parsed));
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
      if (parsed >= 0 && parsed <= 9) {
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
  registerBotPickedUpWeapon(botTarget, droppedWeapon.weaponId || targetWep.id, botTarget._brain || null);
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

let _navFrameCounter = 0;
let _tickSeenMask = 0;
let _sensorBudgetFrame = -9999;
let _sensorBudgetUsed = 0;
let _hmResetInCountdown = false;
const _navCtxScratch = {
  arenaId: '', frameCounter: 0, worldMinX: 0, worldWidth: 4000, worldMinY: 0, worldHeight: 2400,
  killY: 2700, acidY: undefined, botWidth: 26, botHeight: 72,
  platforms: null, solidRects: null, polygons: null,
  activeSurfaceFires: null, activeFuelGlobs: null, activeFlameStreams: null, activeProjectiles: null, activeRockets: null, barrels: null
};
const _navIntentScratch = { mode: 0, goalX: 0, goalY: 0, botIndex: 0, frameCounter: 0, hasJetpack: true, safeUnderFeet: null, onOneWay: false, hasLos: false, inMeleeOrDodge: false };
const _acqOptsScratch = { arenaId: '', groundY: 0, brain: null, diffCfg: null, coreDecision: null };
const _coreRockAimScratch = { active: false, x: 0, y: 0, vx: 0, vy: 0, dist: Infinity, hasLos: false };
const _grenadeOptsScratch = { canEngageTarget: false, distToEnemy: Infinity, diffCfg: null, brain: null, allCombatants: null, currentArenaId: '', groundY: 0 };
const _grenadeDeps = Object.freeze({ throwTacticalGrenade });
const _edgeOptsScratch = { brain: null, currentArenaId: '', botCenterX: 0, curFuel: 0, jetMax: 144, isEnforcer: false, isLocalDropDown: false, hasCrossIntent: false, spawnGrass: null };
const _edgeDeps = Object.freeze({ findGapCrossIslandTarget, triggerEnforcerBlastJump, applyFacingHysteresis });
const _aimOptsScratch = { botCenterX: 0, botCenterY: 0, distToEnemy: Infinity, diffCfg: null, canEngageTarget: false, brain: null, allCombatants: null, arenaId: '', groundY: 0, coreRockAim: null };
const _aimDeps = Object.freeze({ shootWeapon });
const _kickOptsScratch = { hitReach: 0, hipX: 0, hipY: 0, diffCfg: null, meleeTargets: null };
const _kickDeps = Object.freeze({ executeReleaseKick });
const _weaponSelOptsScratch = { hasLos: false, muzzleObstacleDist: Infinity, allyNearTarget: false, diffCfg: null, brain: null };
const _classAbilOptsScratch = { isAirborne: false, isEnforcer: false, isStriker: false, botCenterX: 0, botCenterY: 0, distToEnemy: Infinity, diffCfg: null, isA2: false, isA3: false, isA1: false, currentArenaId: '', spawnGrass: null, brain: null };
const _classAbilDeps = Object.freeze({ triggerEnforcerBlastJump, triggerEnforcerGroundSlam, triggerStrikerAirDash, triggerStrikerGroundDash, getSafeSurfaceBelow });
const _mobilityOptsScratch = { isAirborne: false, isUnderFigure: false, currentArenaId: '', botCenterX: 0, botCenterY: 0, feetY: 0, targetX: 0, targetY: 0, distToEnemy: Infinity, safeUnderFeet: 0, diffCfg: null, brain: null };
const _jetpackOptsScratch = { isEnforcer: false, isRaptor: false, isAirborne: false, isA2: false, isA3: false, isA5: false, isA1: false, currentArenaId: '', botCenterX: 0, targetY: 0, isUnderFigure: false, distToEnemy: Infinity, diffCfg: null, acidHazardY: 0, brain: null, coreFlightActive: false };
const _jetpackDeps = Object.freeze({ shouldBotJetpackAssistStep, getSafeSurfaceBelow, getJetpackNozzlePos, spawnJetpackSparks });
const _strafeOptsScratch = { distToEnemy: Infinity, diffCfg: null, brain: null, currentArenaId: '', checkLookAheadEdge, evaluateLookAheadEdge, isUnderFigure: false };

function advanceNavFrameIfNewTick(botTarget) {
  const slot = botTarget.isBot ? (Math.abs(botTarget.botIndex | 0) % 29) : 29;
  const bit = 1 << slot;
  if ((_tickSeenMask & bit) !== 0) {
    _navFrameCounter++;
    _tickSeenMask = bit;
  } else {
    _tickSeenMask |= bit;
  }
  if (_sensorBudgetFrame !== _navFrameCounter) {
    _sensorBudgetFrame = _navFrameCounter;
    _sensorBudgetUsed = 0;
  }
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
  advanceNavFrameIfNewTick(botTarget);
  if (typeof botTarget._lifeEpoch === 'number') {
    if (brain._lastLifeEpoch === undefined) {
      brain._lastLifeEpoch = botTarget._lifeEpoch;
    } else if (brain._lastLifeEpoch !== botTarget._lifeEpoch) {
      brain._lastLifeEpoch = botTarget._lifeEpoch;
      initBotFairLoadout(botTarget, botTarget.combatRole);
      brain.lastKnownTimer = 0; brain.memoryTimer = 0;
      brain.hasValidLkp = false; brain.lastKnownTargetRef = null;
      brain.aimInitialized = false;
      resetBotNavState(brain);
    }
  }

  const curArenaObj = typeof getActiveArena === 'function' ? getActiveArena() : null;
  const currentArenaId = (curArenaObj?.id) || activeArenaId || 'ARENA_2';
  const isA1 = isArena1Id(currentArenaId);
  const isA2 = isArena2Id(currentArenaId);
  const isA3 = isArena3Id(currentArenaId);
  const isA4 = isArena4Id(currentArenaId);
  const isA5 = isArena5Id(currentArenaId);

  botTarget.isHolstered = false;
  botTarget.holsterWeight = 0.0;

  bKeys.crouch = false;
  if (!window?.isMenuShowcase && deathmatchState && deathmatchState.active && deathmatchState.matchPhase === 'COUNTDOWN') {
    if (!_hmResetInCountdown) { _hmResetInCountdown = true; resetBotNavHeatmap(currentArenaId); }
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
  _hmResetInCountdown = false;

  const diffCfg = getBotDifficultyConfig(botTarget);
  const isFfaA4 = isA4 && (deathmatchState?.mode === 'FFA');
  if (isA4 && !botTarget.isDead && !botTarget.frozen && botTarget.orbitalControlActive && updateBotTurretOperator(botTarget, allCombatants, diffCfg, _navFrameCounter, isFfaA4)) {
    bKeys.left = false; bKeys.right = false; bKeys.up = false; bKeys.down = false; bKeys.space = false; botTarget.isShooting = false; botTarget.isJetpacking = false; return;
  }
  const coreDec = (isA4 && !botTarget.isDead && !botTarget.frozen) ? evaluateBotTurretCoreDecision(botTarget, allCombatants, _navFrameCounter, isFfaA4) : null;
  if (isA4 && botTarget.orbitalControlActive) { bKeys.left = false; bKeys.right = false; bKeys.up = false; bKeys.down = false; bKeys.space = false; botTarget.isShooting = false; botTarget.isJetpacking = false; return; }
  _acqOptsScratch.arenaId = currentArenaId; _acqOptsScratch.groundY = groundY; _acqOptsScratch.brain = brain; _acqOptsScratch.diffCfg = diffCfg; _acqOptsScratch.coreDecision = coreDec;
  const targetEnemy = acquireBotEnemyTarget(botTarget, humanPlayer, allCombatants, _acqOptsScratch);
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
    resetBotNavState(brain);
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
    resetBotNavState(brain);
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
    resetBotNavState(brain);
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
  if (brain.targetAboveLockTimer > 0) brain.targetAboveLockTimer--;
  if (brain.gapCrossTimer > 0) brain.gapCrossTimer--;
  if (brain.flankHoldTimer > 0) brain.flankHoldTimer--;
  if (brain.flankCooldown > 0) brain.flankCooldown--;
  tickBotTacticsTimers(brain);

  const hasJetpack = hasJetpackEquipped(botTarget);
  const isEnforcer = false;
  const isStriker = hasRocketBootsEquipped(botTarget);
  const isRaptor = hasJetpack && (botTarget.combatRole === 'RECON');
  const distToEnemy = targetEnemy
    ? Math.sqrt(((targetEnemy.x + (targetEnemy.w || 24) / 2) - botCenterX) ** 2 + ((targetEnemy.y + (targetEnemy.h || 70) / 2) - botCenterY) ** 2)
    : Infinity;

  // Rozsynchronizowane ciezkie zapytania (raycast LOS + skan zagrozen/beczek/zrzutow co 5 klatek per bot + limit 1 skanu na klatke przy starcie)
  const botIdxPhase = Math.abs(botTarget.botIndex || 0) % 5;
  const criticalHazard = (
    brain.hazardType === 'FIRE' ||
    (brain.fireEvadeHoldTimer || 0) > 0 ||
    (botTarget.burnTimer || 0) > 0
  );
  const urgentHazard = criticalHazard || (
    ((brain.tickCounter + botIdxPhase) % 3 === 0) && (
      brain.hazardActive ||
      botTarget.currentWeapon?.id === 'RPG7'
    )
  );
  const sensorWanted = (((brain.tickCounter + botIdxPhase) % 5 === 0) || brain.forceSensorRefresh || urgentHazard);
  const sensorDue = sensorWanted && (criticalHazard || (urgentHazard ? _sensorBudgetUsed < 2 : _sensorBudgetUsed < 1));
  if (sensorDue) {
    if (!criticalHazard) _sensorBudgetUsed++;
    brain.forceSensorRefresh = false;
    if (targetEnemy && !targetEnemy.isDead) {
      evaluateBotLineOfSight(botTarget, targetEnemy.x + (targetEnemy.w || 24) * 0.5, targetEnemy.y + (targetEnemy.h || 70) * 0.4, currentArenaId, groundY, brain);
    } else if ((brain.lastKnownTimer || brain.memoryTimer) > 0) {
      evaluateBotLineOfSight(botTarget, brain.lastKnownX, brain.lastKnownY, currentArenaId, groundY, brain);
      brain.hasLos = false;
    } else {
      brain.hasLos = false;
      brain.canLobGrenadeOverCover = false;
      brain.muzzleObstacleDist = Infinity;
    }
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

  const allyNearTarget = !!(targetEnemy && !targetEnemy.isDead && isFriendlyInBlastRadius(botTarget, targetEnemy.x + (targetEnemy.w || 24) * 0.5, targetEnemy.y + (targetEnemy.h || 70) * 0.5, 145, allCombatants));
  _weaponSelOptsScratch.hasLos = brain.hasLos; _weaponSelOptsScratch.muzzleObstacleDist = brain.muzzleObstacleDist;
  _weaponSelOptsScratch.allyNearTarget = allyNearTarget; _weaponSelOptsScratch.diffCfg = diffCfg; _weaponSelOptsScratch.brain = brain;
  selectBotWeaponForRange(botTarget, distToEnemy, _weaponSelOptsScratch);

  const isShowcase = (typeof window !== 'undefined' && window.isMenuShowcase);
  const canEngageTarget = targetEnemy ? (isShowcase || isTargetWithinEngagementRange(botTarget, targetEnemy, distToEnemy, brain)) : false;

  _grenadeOptsScratch.canEngageTarget = canEngageTarget; _grenadeOptsScratch.distToEnemy = distToEnemy; _grenadeOptsScratch.diffCfg = diffCfg; _grenadeOptsScratch.brain = brain; _grenadeOptsScratch.allCombatants = allCombatants; _grenadeOptsScratch.currentArenaId = currentArenaId; _grenadeOptsScratch.groundY = groundY;
  if (!(coreDec && coreDec.suppressGrenade)) tryBotGrenadeThrow(botTarget, targetEnemy, _grenadeOptsScratch, _grenadeDeps);

  // Priorytety maszyny stanow: RECOVER > EVADE_HAZARD > UNSTUCK > LOOT > ENGAGE/FLANK > PATROL
  const jetMax = botTarget.jetMax || 144;
  const curFuel = botTarget.jetFuel || 0;
  const isAirborne = botTarget.isJumping || !botTarget.onGround;
  const safeUnderFeet = isAirborne ? getWalkableSurfaceBelow(botCenterX, feetY + 8, currentArenaId) : 0;
  const overDeepAbyss = isAirborne && (safeUnderFeet === null || (safeUnderFeet - feetY) > 450);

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

  const lkpActiveDrop = !!(brain.hasValidLkp && (brain.lastKnownTimer || brain.memoryTimer || 0) > 0);
  const dropRefX = (targetEnemy && !targetEnemy.isDead)
    ? (targetEnemy.x + (targetEnemy.w || 24) * 0.5)
    : ((!lkpActiveDrop && modeObj && modeObj.active) ? modeObj.x : targetX);
  const isDroppingDown = !!(
    (brain.verticalFlankMode === 'DROP_DOWN' || (targetEnemy && !targetEnemy.isDead && !brain.hasLos && targetEnemy.y > botTarget.y + 95)) &&
    Math.abs(dropRefX - botCenterX) < 420
  );
  if (!activeGapCross && !isDroppingDown && overDeepAbyss && !brain.rescueActive && Math.abs(botTarget.vx || 0) >= 1.8 && (botTarget.vy || 0) < 2.0 && feetY < 3250) {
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

  const coreFlightActive = !!(coreDec && coreDec.active && coreDec.role !== CORE_ROLE.NONE && coreDec.role !== CORE_ROLE.INTERCEPT_CARRIER);
  const shouldRecover = !!(
    !activeGapCrossFinal && !coreFlightActive &&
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

  let survivalCrouch = false;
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
    const survivalRes = (brain.hazardActive || activeGapCrossFinal)
      ? null
      : evaluateBotSurvivalTactics(botTarget, targetEnemy, currentArenaId, groundY, diffCfg, brain);

    if (brain.hazardActive && (brain.hazardDelayCounter >= (diffCfg.hazardDelayFrames || 0) || brain.hazardType === 'FIRE' || (a2Escape && a2Escape.shouldEscape))) {
      brain.state = 'EVADE_HAZARD';
      brain.verticalFlankMode = 'NONE';
      brain.climbPhase = 'NONE'; brain.climbShaftExitActive = false;
      brain.gapCrossTimer = 0;
      if (a2Escape && a2Escape.shouldEscape) {
        targetX = a2Escape.targetX;
        targetY = a2Escape.targetY;
      } else {
        targetX = (brain.hazardType === 'FIRE' && brain.fireEscapeTargetX) ? brain.fireEscapeTargetX : (botCenterX + (brain.hazardSafeDir || 1) * 260);
        targetY = (brain.hazardType === 'ACID') ? 420 : ((brain.hazardType === 'FIRE' && brain.fireForceJetpack) ? botTarget.y - 160 : botTarget.y);
        if (brain.hazardEvadeUp && botTarget.onGround && !botTarget.isJumping && !brain.overheadBlocked) {
          bKeys.up = true;
        }
      }
    } else if (activeGapCrossFinal) {
      brain.state = (targetEnemy && !targetEnemy.isDead) ? 'FLANK' : 'PATROL';
      brain.verticalFlankMode = 'GAP_CROSS';
      brain.edgeBrakeTimer = 0;
      targetX = brain.gapCrossTargetX;
      targetY = brain.gapCrossTargetY - 56;
    } else if (survivalRes && survivalRes.active) {
      brain.state = survivalRes.mode;
      brain.verticalFlankMode = 'NONE';
      targetX = survivalRes.targetX;
      targetY = survivalRes.targetY;
      survivalCrouch = survivalRes.shouldCrouch;
      if (survivalRes.facingDir) applyFacingHysteresis(botTarget, survivalRes.facingDir, brain, false);
    } else if (brain.lootActive && (!targetEnemy || distToEnemy > 190 || !brain.hasLos)) {
      brain.state = 'LOOT';
      brain.verticalFlankMode = 'NONE';
      targetX = brain.lootX;
      targetY = brain.lootY;
      if (brain.lootType === 'WEAPON' && brain.lootRef && ((botCenterX - brain.lootX) ** 2 + (feetY - brain.lootY) ** 2) < 1764) {
        equipDroppedWeaponForBot(botTarget, brain.lootRef);
        brain.lootActive = false;
        brain.forceSensorRefresh = true;
      }
    } else if (
      targetEnemy &&
      brain.backstabReactTimer <= 0 &&
      brain.reactionTimer <= 0 &&
      (!targetEnemy.isDead || (targetEnemy.isZombie && targetEnemy.hasHead && !targetEnemy.decapitated)) &&
      !(brain.state === 'PATROL' && !brain.hasLos && (brain.flankCooldown || 0) > 0)
    ) {
      const isLyingZombie = !!(targetEnemy.isZombie && targetEnemy.isDead);
      const isEnemyDown = ((targetEnemy.staggerTimer > 0) || targetEnemy.isProne || isLyingZombie);
      const enemyX = targetEnemy.x + (targetEnemy.w || 24) * 0.5;
      const arenaW = getArenaHorizontalWidth(currentArenaId);
      const holdFlank = (brain.state === 'FLANK' && (brain.flankHoldTimer || 0) > 0 && !(brain.hasLos && (distToEnemy < 180 || !botTarget.onGround)));
      const blockFlankReentry = (brain.state !== 'FLANK' && (brain.flankCooldown || 0) > 0 && (brain.lostLosFrames || 0) < 15);
      if ((!brain.hasLos && !blockFlankReentry) || holdFlank) {
        if (brain.state !== 'FLANK') brain.flankHoldTimer = 38;
        brain.state = 'FLANK';
        const lkpActive = !!(brain.hasValidLkp && (brain.lastKnownTimer || brain.memoryTimer || 0) > 0);
        const useModeGoal = !lkpActive && modeObj && modeObj.active;
        const projT = lkpActive ? Math.min(22, brain.lostLosFrames || 0) : 0;
        const goalX = useModeGoal ? modeObj.x : (lkpActive ? (brain.lastKnownX + Math.max(-120, Math.min(120, (brain.lastKnownVx || 0) * projT))) : botCenterX + (brain.flankDir || 1) * 180);
        const goalY = useModeGoal ? modeObj.y : (lkpActive ? (brain.lastKnownY + Math.max(-70, Math.min(70, (brain.lastKnownVy || 0) * projT * 0.5))) : botTarget.y);
        const dyToGoal = goalY - botTarget.y;

        if (dyToGoal > 95) {
          brain.verticalFlankMode = 'DROP_DOWN';
          brain.climbPhase = 'NONE';
          if (botTarget.onGround) targetX = findCurrentIslandDropTarget(botTarget, goalX, goalY, currentArenaId, brain);
          else if (botTarget.y < brain.verticalFlankOriginY + 55) targetX = brain.verticalFlankTargetX;
          else targetX = goalX;
          targetY = goalY;
        } else if (dyToGoal < -65) {
          brain.verticalFlankMode = 'CLIMB_AROUND';
          const climbRes = resolveBotClimbAroundTarget(botTarget, goalX, goalY, currentArenaId, brain);
          overheadCheckedThisTick = climbRes.overheadChecked;
          targetX = climbRes.x;
          targetY = climbRes.y;
        } else {
          if (brain.verticalFlankMode !== 'GAP_CROSS') brain.verticalFlankMode = 'NONE';
          if (brain.climbPhase !== 'ASCEND_CLEAR') brain.climbPhase = 'NONE';
          if (lkpActive) {
            targetX = goalX;
            targetY = goalY;
          } else if (brain.verticalFlankLockTimer > 0 && brain.verticalFlankDir !== 0) {
            targetX = botCenterX + brain.verticalFlankDir * 240;
          } else if (useModeGoal) {
            targetX = Math.max(200, Math.min(arenaW - 200, goalX));
          } else {
            targetX = Math.max(200, Math.min(arenaW - 200, botCenterX + (brain.flankDir || 1) * 180));
          }
        }
      } else {
        if (brain.state === 'FLANK') brain.flankCooldown = 38;
        brain.state = 'ENGAGE';
        brain.climbPhase = 'NONE';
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
        const patrolWp = resolveActivePatrolWaypoint(botTarget, brain, modeObj, currentArenaId, groundY);
        const objX = patrolWp.x;
        const objY = patrolWp.y;
        const dyToObj = objY - botTarget.y;
        if (dyToObj > 95) {
          brain.verticalFlankMode = 'DROP_DOWN';
          brain.climbPhase = 'NONE';
          if (botTarget.onGround) targetX = findCurrentIslandDropTarget(botTarget, objX, objY, currentArenaId, brain);
          else if (botTarget.y < brain.verticalFlankOriginY + 55) targetX = brain.verticalFlankTargetX;
          else targetX = objX;
          targetY = objY;
        } else if (dyToObj < -65) {
          brain.verticalFlankMode = 'CLIMB_AROUND';
          const climbRes = resolveBotClimbAroundTarget(botTarget, objX, objY, currentArenaId, brain);
          overheadCheckedThisTick = climbRes.overheadChecked;
          targetX = climbRes.x;
          targetY = climbRes.y;
        } else {
          brain.verticalFlankMode = 'NONE';
          brain.climbPhase = 'NONE';
          targetX = objX;
          targetY = objY;
        }
      }
    }
  }

  _navIntentScratch.mode = NAV_MODE.NONE;
  _navIntentScratch.goalX = 0; _navIntentScratch.goalY = 0;
  _navIntentScratch.botIndex = botTarget.botIndex || 0;
  _navIntentScratch.frameCounter = _navFrameCounter;
  _navIntentScratch.hasJetpack = hasJetpack;
  _navIntentScratch.safeUnderFeet = safeUnderFeet;
  _navIntentScratch.onOneWay = !!(botTarget.currentPlatform && isPlatformDropThroughAllowed(botTarget.currentPlatform));
  _navIntentScratch.hasLos = !!brain.hasLos;
  _navIntentScratch.inMeleeOrDodge = !!(brain.state === 'ENGAGE' && distToEnemy < 90);
  const _bH = botTarget.h || 70;
  if (!shouldRecover && brain.state === 'EVADE_HAZARD' && brain.hazardType === 'FIRE') {
    _navIntentScratch.mode = NAV_MODE.FIRE_ESCAPE;
  } else if (!shouldRecover && !activeGapCrossFinal && brain.state !== 'EVADE_HAZARD' && brain.state !== 'TAKE_COVER' && brain.state !== 'RETREAT') {
    if (brain.state === 'LOOT') {
      _navIntentScratch.mode = NAV_MODE.PURSUIT; _navIntentScratch.goalX = brain.lootX; _navIntentScratch.goalY = brain.lootY;
    } else if (brain.state === 'FLANK') {
      const lkpAct = !!(brain.hasValidLkp && (brain.lastKnownTimer || brain.memoryTimer || 0) > 0);
      const useMode = !lkpAct && modeObj && modeObj.active;
      _navIntentScratch.mode = NAV_MODE.PURSUIT;
      _navIntentScratch.goalX = useMode ? modeObj.x : (lkpAct ? brain.lastKnownX : (targetEnemy ? (targetEnemy.x + (targetEnemy.w || 24) * 0.5) : targetX));
      _navIntentScratch.goalY = (useMode ? modeObj.y : (lkpAct ? brain.lastKnownY : (targetEnemy ? targetEnemy.y : targetY))) + _bH;
    } else if (brain.state === 'PATROL' && brain.backstabReactTimer <= 0 && brain.reactionTimer <= 0) {
      if (modeObj && modeObj.active && modeObj.kind !== 'PATROL_CENTER') {
        _navIntentScratch.mode = NAV_MODE.PURSUIT; _navIntentScratch.goalX = modeObj.x; _navIntentScratch.goalY = modeObj.y + _bH;
      } else { _navIntentScratch.mode = NAV_MODE.PATROL; }
    }
  }
  const navW = modeArenaCtx.worldWidth || getArenaHorizontalWidth(currentArenaId);
  _navCtxScratch.arenaId = currentArenaId; _navCtxScratch.frameCounter = _navFrameCounter;
  _navCtxScratch.worldWidth = navW; _navCtxScratch.worldMinY = isA5 ? -2000 : 0;
  _navCtxScratch.worldHeight = isA5 ? 3200 : (curArenaObj?.height || 2400);
  _navCtxScratch.killY = isA1 ? 3620 : (isA2 ? 2700 : (isA3 ? 1300 : (isA5 ? 1300 : groundY + 200)));
  _navCtxScratch.acidY = isA2 ? (acidHazardY > 2340 ? acidHazardY : 2600) : undefined;
  _navCtxScratch.botWidth = botTarget.w || 26; _navCtxScratch.botHeight = _bH;
  _navCtxScratch.platforms = ARENA_PLATFORMS; _navCtxScratch.polygons = null; _navCtxScratch.activeRockets = null;
  fillNavLiveHazardContext(_navCtxScratch);
  const hmGraph = getCachedArenaNavGraph();
  const isHmTeam = !(deathmatchState && deathmatchState.mode === 'FFA');
  if (hmGraph) tickBotNavHeatmap(hmGraph, allCombatants || meleeTargets, isHmTeam, _navFrameCounter, humanPlayer, _navCtxScratch);
  const hmHpRatio = botTarget.maxHp > 0 ? (botTarget.hp / botTarget.maxHp) : ((botTarget.hp || 0) / 100);
  getBotHeatmapQuery(resolveHeatmapTeamIndex(botTarget.team, isHmTeam), isHmTeam, brain.state, hmHpRatio, botTarget.combatRole, brain);
  const navStep = updateBotNavRunner(botTarget, brain, _navCtxScratch, _navIntentScratch);
  if (!brain.navActive) { brain.navOvTimer = 0; brain.navOvDir = 0; }
  if (brain.navIdleGoalAborted) {
    brain.navIdleGoalAborted = false;
    brain.hasValidLkp = false;
    brain.lastKnownTimer = 0;
    brain.memoryTimer = 0;
    brain.lastKnownTargetRef = null;
    if (brain.state === 'FLANK') { brain.state = 'PATROL'; brain.flankHoldTimer = 0; brain.flankCooldown = 42; }
  }
  if (navStep.active) {
    targetX = navStep.targetX; targetY = navStep.targetY;
    brain.climbPhase = 'NONE'; brain.climbShaftExitActive = false;
    if (navStep.mode === NAV_MODE.FIRE_ESCAPE) {
      brain.fireEscapeTargetX = navStep.targetX;
      brain.hazardSafeDir = navStep.targetX >= botCenterX ? 1 : -1;
      brain.fireForceJetpack = !!(navStep.wantsFly || navStep.wantsTurbo);
      brain.edgeCommitTimer = 0; brain.edgeBrakeTimer = 0; brain.cornerEscapeTimer = 0; brain.allySeparateTimer = 0;
    } else if (navStep.mode === NAV_MODE.PATROL) {
      brain.patrolWaypointActive = true; brain.patrolTargetX = navStep.goalX; brain.patrolTargetY = navStep.goalY - _bH;
    } else if (navStep.mode === NAV_MODE.PURSUIT) {
      const wantsDropMode = navStep.wantsDrop || (!brain.hasLos && ((targetEnemy && !targetEnemy.isDead && targetEnemy.y > botTarget.y + 95) || (navStep.goalY > botTarget.y + 160 && Math.abs(navStep.goalX - botCenterX) < 320)));
      brain.verticalFlankMode = wantsDropMode ? 'DROP_DOWN' : (((navStep.wantsFly || navStep.wantsJump) && overDeepAbyss && Math.abs(navStep.targetX - botCenterX) > 120) ? 'GAP_CROSS' : 'NONE');
    }
  }
  if (isAirborne && safeUnderFeet === null) brain.allySeparateTimer = 0;
  else if (!brain.navActive) targetX = updateCornerEscapeAndAllySeparation(botTarget, allCombatants, targetEnemy, currentArenaId, brain, targetX);
  if (!overheadCheckedThisTick && (isAirborne || targetY < botTarget.y - 52)) checkOverheadClearance(botTarget, targetY, currentArenaId, brain);
  else if (!overheadCheckedThisTick && !isAirborne) { brain.overheadBlocked = false; brain.overheadCeilingY = -Infinity; }
  if (botTarget.decisionTimer <= 0) {
    botTarget.decisionTimer = Math.floor(Math.random() * Math.max(1, diffCfg.decisionMax - diffCfg.decisionMin) + diffCfg.decisionMin);
    botTarget.aimErrorAngle = (diffCfg.aimErrorMin + Math.random() * Math.max(0.5, diffCfg.aimErrorMax - diffCfg.aimErrorMin)) * (Math.random() < 0.5 ? -1 : 1) * (Math.PI / 180);
  }
  botTarget.lastTargetX = targetX; botTarget.lastTargetY = targetY;
  const diffX = targetX - botCenterX;
  const navOwnsExit = !!(brain.navActive && (brain.navDropExitDir !== 0 || (brain.navWantsFly && (brain.navOvTimer || 0) > 0) || navStep.mode === NAV_MODE.FIRE_ESCAPE));
  if (survivalCrouch) {
    bKeys.left = false; bKeys.right = false; bKeys.crouch = true; bKeys.down = true;
    botTarget.crouchHoldTimer = 0; botTarget._crouchStartTime = 0;
  } else if (brain.navActive && (brain.unstuckActionTimer <= 0 || navOwnsExit)) {
    applyNavControlToKeys(botTarget, bKeys, brain, navStep);
    if (Math.abs(diffX) > 22) applyFacingHysteresis(botTarget, diffX > 0 ? 1 : -1, brain, false);
  } else if (!brain.navActive && brain.edgeCommitTimer > 0 && brain.edgeCommitDir !== 0 && !brain.rescueActive && brain.state !== 'EVADE_HAZARD' && !brain.climbShaftExitActive) {
    bKeys.left = brain.edgeCommitDir < 0; bKeys.right = brain.edgeCommitDir > 0;
    applyFacingHysteresis(botTarget, brain.edgeCommitDir, brain, false);
  } else if (!brain.navActive && brain.edgeBrakeTimer > 0 && !brain.rescueActive && brain.state !== 'EVADE_HAZARD' && !brain.climbShaftExitActive) {
    bKeys.left = false; bKeys.right = false;
  } else if (brain.unstuckActionTimer <= 0 || (brain.state === 'EVADE_HAZARD' && brain.hazardType === 'FIRE')) {
    bKeys.left = diffX < -30; bKeys.right = diffX > 30;
    if (Math.abs(diffX) >= 30) applyFacingHysteresis(botTarget, diffX > 0 ? 1 : -1, brain, false);
  }
  if (isA5) updateArena5BotStepJump(botTarget, bKeys, brain);
  if (!brain.navActive && targetY < botTarget.y - 65 && !brain.hasLos && !brain.rescueActive && !(brain.state === 'EVADE_HAZARD' && brain.hazardType === 'FIRE')) {
    evaluateTargetAboveBlocked(botTarget, targetX, targetY, currentArenaId, brain);
  } else { brain.targetAboveBlocked = false; }
  if (brain.navActive && brain.navMode !== NAV_MODE.FIRE_ESCAPE && brain.navWantsFly && brain.navWaypointY < botTarget.y - 24 && brain.overheadBlocked) {
    if ((brain.navOvTimer || 0) <= 0) {
      brain.navOvDir = brain.overheadExitX >= botCenterX ? 1 : -1;
      brain.navOvExitX = brain.overheadExitX;
      brain.navOvTimer = 24;
    }
    const safeOvX = brain.navOvExitX;
    targetX = safeOvX;
    navStep.targetX = safeOvX;
    navStep.wantsJump = false; brain.navWantsJump = false;
    navStep.wantsTurbo = false; brain.navWantsTurbo = false;
    brain.navFlyVecX = safeOvX - botCenterX;
    brain.navFlyVecY = 1;
    const ovDir = brain.navOvDir !== 0 ? brain.navOvDir : (safeOvX >= botCenterX ? 1 : -1);
    bKeys.left = ovDir < 0; bKeys.right = ovDir > 0;
    if (botTarget.onGround || (botTarget.y - brain.overheadCeilingY) < 38) bKeys.up = false;
  } else if (!brain.navActive || !brain.navWantsFly) {
    brain.navOvTimer = 0; brain.navOvDir = 0;
  }
  const isUnderFigure = evaluateBotUnstuck(botTarget, bKeys, targetX, targetY, currentArenaId, groundY, spawnGrass, brain);
  if (brain.navActive && brain.navWantsDrop && botTarget.onGround) bKeys.up = false;
  const vEsc = updateBotVerticalEscape(botTarget, bKeys, targetX, targetY, currentArenaId, brain);
  if (vEsc.active) { targetX = vEsc.targetX; targetY = vEsc.targetY; }
  else if (!isUnderFigure && !brain.overheadBlocked && !brain.edgeCliffAhead && !(brain.navActive && brain.navWantsDrop) && botTarget.onGround && !botTarget.isJumping) {
    const covMoveDir = bKeys.right ? 1 : (bKeys.left ? -1 : 0);
    if (covMoveDir !== 0 && shouldBotJumpOverLowCover(botTarget, covMoveDir, currentArenaId)) bKeys.up = true;
  }
  if (!vEsc.active && botTarget.onGround && !botTarget.isJumping && !brain.rescueActive && brain.gapCrossTimer <= 0) {
    const moveDir = bKeys.right ? 1 : (bKeys.left ? -1 : 0);
    if (moveDir !== 0) {
      const edgeStatus = evaluateLookAheadEdge(botTarget, moveDir, currentArenaId, brain);
      brain.edgeCliffAhead = (edgeStatus === 'ABYSS_CLIFF');
      if (edgeStatus === 'DROP_TO_LEDGE') {
        const allowIntentionalDrop = !!(brain.verticalFlankMode === 'DROP_DOWN' || (brain.navActive && brain.navEdgeType === 1) || (brain.state === 'EVADE_HAZARD' && brain.hazardType !== 'ACID') || (targetEnemy && !targetEnemy.isDead && targetEnemy.y > botTarget.y + 85) || (brain.state === 'FLANK' && targetY > botTarget.y + 75) || brain.climbPhase === 'EXIT_SHADOW' || brain.targetAboveBlocked || (brain.state === 'PATROL' && (targetY >= botTarget.y - 60 || brain.patrolWaypointStallFrames > 35 || brain.macroDetourTimer > 0)));
        if (!allowIntentionalDrop) { bKeys.left = false; bKeys.right = false; brain.edgeBrakeTimer = 10; applyFacingHysteresis(botTarget, -moveDir, brain, false); }
      } else if (edgeStatus === 'ABYSS_CLIFF') {
        const hasAliveEnemy = hasAnyAliveEnemy(botTarget, humanPlayer, allCombatants);
        const navDrop = brain.navActive && brain.navEdgeType === 1;
        const navJumpFly = brain.navActive && (brain.navEdgeType === 2 || brain.navEdgeType === 3) && !(brain.state === 'PATROL' && !hasAliveEnemy && brain.tickCounter <= 2);
        if (navDrop) {
          brain.edgeCliffAhead = false;
        } else if (navJumpFly) {
          brain.edgeCliffAhead = false; bKeys.up = true;
          if (Math.abs(brain.navWaypointX - botCenterX) > 120) brain.verticalFlankMode = 'GAP_CROSS';
        } else if (!handleBotEdgeDuringClimbOrFire(botTarget, bKeys, moveDir, currentArenaId, brain)) {
          if (brain.navActive && brain.navEdgeType === 0) brain.navRepathTimer = 0;
          const hasCrossIntent = !!(brain.state === 'ENGAGE' || brain.state === 'FLANK' || brain.memoryTimer > 0 || brain.cornerEscapeTimer > 0 || brain.allySeparateTimer > 0 || (brain.state === 'PATROL' && (hasAliveEnemy || brain.tickCounter > 45)));
          const isLocalDropDown = !!((brain.verticalFlankMode === 'DROP_DOWN' || (targetEnemy && !targetEnemy.isDead && !brain.hasLos && targetEnemy.y > botTarget.y + 95)) && Math.abs(dropRefX - botCenterX) < 420);
          _edgeOptsScratch.brain = brain; _edgeOptsScratch.currentArenaId = currentArenaId; _edgeOptsScratch.botCenterX = botCenterX; _edgeOptsScratch.curFuel = curFuel; _edgeOptsScratch.jetMax = jetMax; _edgeOptsScratch.isEnforcer = isEnforcer; _edgeOptsScratch.isLocalDropDown = isLocalDropDown; _edgeOptsScratch.hasCrossIntent = hasCrossIntent; _edgeOptsScratch.spawnGrass = spawnGrass;
          const edgeRes = handleBotAbyssCliffEdge(botTarget, bKeys, moveDir, targetX, targetY, _edgeOptsScratch, _edgeDeps);
          targetX = edgeRes.targetX; targetY = edgeRes.targetY;
        }
      }
    } else { brain.edgeCliffAhead = false; brain.edgeStatus = 'SAFE_WALK'; }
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

  if (targetY < botTarget.y - 48 && !isUnderFigure && !brain.overheadBlocked && !brain.targetAboveBlocked && !brain.edgeCliffAhead && !brain.navFuelRest && !(brain.navActive && brain.navWantsDrop) && !((brain.lowHeadCrouchTimer || 0) > 0) && brain.climbPhase !== 'EXIT_SHADOW' && !survivalCrouch && !(brain.state === 'PATROL' && brain.hazardActive)) {
    if (botTarget.onGround && !botTarget.isJumping) {
      if (isEnforcer && botTarget.enforcerBlastCooldown <= 0) {
        const blastDirX = Math.abs(diffX) > 25 ? (Math.sign(diffX) * 0.9) : (botTarget.facing || 1) * 0.3;
        triggerEnforcerBlastJump(botTarget, blastDirX, spawnGrass);
        botTarget.enforcerBlastCooldown = diffCfg.enforcerClimbCooldown;
      } else if (!isEnforcer) {
        bKeys.up = true;
      }
    }
  }

  if (targetY > botTarget.y + 70 || (brain.navActive && brain.navWantsDrop && targetY > botTarget.y + 12)) {
    if (botTarget.onGround && botTarget.currentPlatform && isPlatformDropThroughAllowed(botTarget.currentPlatform)) {
      const platThick = botTarget.currentPlatform.thickness || botTarget.currentPlatform.h || 20;
      const testFeetY = botTarget.y + botTarget.h + platThick + 14;
      const safeBelow = getSafeSurfaceBelow(botCenterX, testFeetY, currentArenaId);
      if (safeBelow !== null && ((brain.navActive && brain.navWantsDrop) || safeBelow <= targetY + 140)) {
        bKeys.up = false;
        bKeys.down = true;
        botTarget.dropThroughTimer = 22;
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

  _classAbilOptsScratch.isAirborne = isAirborne; _classAbilOptsScratch.isEnforcer = isEnforcer; _classAbilOptsScratch.isStriker = isStriker;
  _classAbilOptsScratch.botCenterX = botCenterX; _classAbilOptsScratch.botCenterY = botCenterY; _classAbilOptsScratch.distToEnemy = distToEnemy;
  _classAbilOptsScratch.diffCfg = diffCfg; _classAbilOptsScratch.isA2 = isA2; _classAbilOptsScratch.isA3 = isA3; _classAbilOptsScratch.isA1 = isA1;
  _classAbilOptsScratch.currentArenaId = currentArenaId; _classAbilOptsScratch.spawnGrass = spawnGrass; _classAbilOptsScratch.brain = brain;
  updateBotClassAbilities(botTarget, targetEnemy, bKeys, _classAbilOptsScratch, _classAbilDeps);

  _mobilityOptsScratch.isAirborne = isAirborne; _mobilityOptsScratch.isUnderFigure = isUnderFigure; _mobilityOptsScratch.currentArenaId = currentArenaId;
  _mobilityOptsScratch.botCenterX = botCenterX; _mobilityOptsScratch.botCenterY = botCenterY; _mobilityOptsScratch.feetY = feetY;
  _mobilityOptsScratch.targetX = targetX; _mobilityOptsScratch.targetY = targetY; _mobilityOptsScratch.distToEnemy = distToEnemy;
  _mobilityOptsScratch.safeUnderFeet = safeUnderFeet; _mobilityOptsScratch.diffCfg = diffCfg; _mobilityOptsScratch.brain = brain;
  updateBotMobility(botTarget, targetEnemy, bKeys, _mobilityOptsScratch);

  _jetpackOptsScratch.isEnforcer = !hasJetpack; _jetpackOptsScratch.isRaptor = isRaptor; _jetpackOptsScratch.isAirborne = isAirborne;
  _jetpackOptsScratch.isA2 = isA2; _jetpackOptsScratch.isA3 = isA3; _jetpackOptsScratch.isA5 = isA5; _jetpackOptsScratch.isA1 = isA1;
  _jetpackOptsScratch.currentArenaId = currentArenaId; _jetpackOptsScratch.botCenterX = botCenterX; _jetpackOptsScratch.targetY = targetY;
  _jetpackOptsScratch.isUnderFigure = isUnderFigure; _jetpackOptsScratch.distToEnemy = distToEnemy; _jetpackOptsScratch.diffCfg = diffCfg;
  _jetpackOptsScratch.acidHazardY = acidHazardY; _jetpackOptsScratch.brain = brain; _jetpackOptsScratch.coreFlightActive = coreFlightActive;
  updateBotJetpackFlight(botTarget, targetEnemy, bKeys, _jetpackOptsScratch, _jetpackDeps);
  if (coreFlightActive) applyBotTurretCoreMovement(botTarget, bKeys, coreDec, currentArenaId);

  _strafeOptsScratch.distToEnemy = distToEnemy; _strafeOptsScratch.diffCfg = diffCfg; _strafeOptsScratch.brain = brain;
  _strafeOptsScratch.currentArenaId = currentArenaId; _strafeOptsScratch.isUnderFigure = isUnderFigure;
  if (!coreFlightActive) updateBotCombatStrafe(botTarget, targetEnemy, bKeys, _strafeOptsScratch);

  const shootingCoreRock = !!(coreDec && coreDec.active && coreDec.role === CORE_ROLE.BREAK_CORE_ROCK && !coreDec.selfDefenseEnemy);
  _coreRockAimScratch.active = shootingCoreRock;
  if (shootingCoreRock) {
    const rdx = coreDec.rockX - botCenterX, rdy = coreDec.rockY - botCenterY;
    _coreRockAimScratch.x = coreDec.rockX; _coreRockAimScratch.y = coreDec.rockY; _coreRockAimScratch.vx = coreDec.rockVx; _coreRockAimScratch.vy = coreDec.rockVy;
    _coreRockAimScratch.dist = Math.sqrt(rdx * rdx + rdy * rdy); _coreRockAimScratch.hasLos = !!coreDec.hasLos;
  }
  _aimOptsScratch.botCenterX = botCenterX; _aimOptsScratch.botCenterY = botCenterY; _aimOptsScratch.distToEnemy = distToEnemy; _aimOptsScratch.diffCfg = diffCfg;
  _aimOptsScratch.canEngageTarget = shootingCoreRock ? (_coreRockAimScratch.dist <= 950 && _coreRockAimScratch.hasLos) : canEngageTarget;
  _aimOptsScratch.brain = brain; _aimOptsScratch.allCombatants = allCombatants; _aimOptsScratch.arenaId = currentArenaId; _aimOptsScratch.groundY = groundY; _aimOptsScratch.coreRockAim = _coreRockAimScratch;
  updateBotAimAndFire(botTarget, targetEnemy, _aimOptsScratch, _aimDeps);
  _kickOptsScratch.hitReach = hitReach; _kickOptsScratch.hipX = hipX; _kickOptsScratch.hipY = hipY; _kickOptsScratch.diffCfg = diffCfg; _kickOptsScratch.meleeTargets = meleeTargets;
  if (!shootingCoreRock) tryBotSpartanKick(botTarget, targetEnemy, _kickOptsScratch, _kickDeps);

  // Nadrzedny bezpiecznik granicy mapy: blokuje pchanie w niewidzialna sciane konca swiata
  const borderArenaW = modeArenaCtx.worldWidth || getArenaHorizontalWidth(currentArenaId);
  const allowBorderFlight = !!(brain.climbPhase === 'ASCEND_CLEAR' || (brain.climbPhase === 'EXIT_SHADOW' && brain.climbShaftExitActive) || (brain.state === 'EVADE_HAZARD' && brain.hazardType === 'FIRE') || (brain.navActive && brain.navEdgeType === 3 && !brain.navFuelRest));
  if (brain.state !== 'RECOVER' && !brain.rescueActive && !botTarget.isRolling && !brain.verticalEscapeActive) {
    if (allowBorderFlight) {
      if (botTarget.x < 14 && bKeys.left) bKeys.left = false;
      else if (botTarget.x > borderArenaW - 38 && bKeys.right) bKeys.right = false;
    } else if (brain.borderBounceTimer > 0) {
      brain.borderBounceTimer--;
      const bounceDir = brain.borderBounceDir || (botTarget.x < borderArenaW * 0.5 ? 1 : -1);
      bKeys.left = bounceDir < 0;
      bKeys.right = bounceDir > 0;
      if (botTarget.x < 110 || botTarget.x > borderArenaW - 110) bKeys.up = false;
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
    } else if (botTarget.x < 110 || botTarget.x > borderArenaW - 110) {
      bKeys.up = false;
    }
  }
  enforceNavWorldBorderGuard(botTarget, bKeys, brain, borderArenaW);
  if (isAboveArena4TopEdge(botTarget, currentArenaId)) {
    bKeys.up = false;
    bKeys.space = false;
    botTarget.isJetpacking = false;
    botTarget.turboFlightHold = false;
  }

  updatePlayer(bKeys, null, groundY, null, spawnGrass, botTarget, meleeTargets);
  recordBotBlackboxTick(botTarget, brain, bKeys, currentArenaId, _navFrameCounter);
}

if (typeof window !== 'undefined') {
  window.setBotCount = setBotCount;
  window.setBotEnabled = setBotEnabled;
}
