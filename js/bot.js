// =========================================================================
// BOT.JS - SZTUCZNA INTELIGENCJA PRZECIWNIKA (AI CASUAL / INTERMEDIATE)
// =========================================================================

import { createPlayerInstance, updatePlayer, executeReleaseKick, throwTacticalGrenade, getJetpackNozzlePos, player, setPlayerClass } from './player.js';
import { resetCharacterPoseToStanding } from './player/spawnGrounder.js';
import { CLASSES } from './classes/index.js';
import { triggerStrikerAirDash, triggerStrikerGroundDash } from './classes/striker.js';
import { triggerEnforcerBlastJump, triggerEnforcerGroundSlam } from './classes/enforcer.js';
import { evaluateBotUnstuck, shouldBotJetpackAssistStep } from './botNavigation.js';
import { START_X, CONFIG } from './config.js';
import { shootWeapon, updateWeaponState } from './weapons.js';
import { WEAPONS } from './weapons/transform.js';
import { spawnJetpackSparks } from './world.js';
import { ARENA_PLATFORMS, getActiveArena, activeArenaId, getPlatformSurfaceY } from './obstacles.js';
import { ARENA_2_CONFIG, ACID_SURGE_SYSTEM } from './arenas/arena2.js';
import { ARENA_3_BRIDGE_BLOCKS } from './arenas/arena3.js';
import { deathmatchState } from './deathmatch/state.js';
import { getMpBotTeamsList, getTotalMpBotCount, getMpMatchRosterSummary, mpMatchConfig } from './networkMatch.js';
import { resolveDeterministicBotRank } from './progression.js';
import {
  BOT_CLASS_PROFILES,
  BOT_NAMES_BY_CLASS,
  BOT_PROFILES,
  BOT_DIFFICULTY_CONFIG,
  getBotDifficultyConfig,
  isBotVisibleToPlayer,
  acquireBotEnemyTarget,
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

export {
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

/**
 * Konfiguruje klasę, uzbrojenie, wygląd i stopień wojskowy dla instancji bota
 */
export function applyBotClassAndConfig(botTarget, classKey, team = 'ORANGE') {
  if (!botTarget) return;
  const key = String(classKey || 'STRIKER').toUpperCase();
  const cls = CLASSES[key] || CLASSES.STRIKER || CLASSES.RAPTOR;

  setPlayerClass(cls, botTarget);

  botTarget.team = team;
  const isCyan = (team === 'CYAN');
  const flameCol = isCyan ? '#00e5ff' : '#f97316';

  const botIdx = botTarget.id ? (parseInt(botTarget.id.replace('bot_', ''), 10) - 1) : 0;
  const namePool = BOT_NAMES_BY_CLASS[key] || BOT_NAMES_BY_CLASS.STRIKER;
  const resolvedBotName = (botTarget.name && typeof botTarget.name === 'string' && botTarget.name.trim())
    ? namePool[Math.abs(botIdx) % namePool.length]
    : (namePool[Math.abs(botIdx) % namePool.length] || `BOT ${Math.abs(botIdx) + 1}`);
  botTarget.name = resolvedBotName;
  const botRank = resolveDeterministicBotRank(botTarget.botIndex ?? botIdx, botTarget.name);
  botTarget.rankId = botRank.rankId;
  botTarget.rankIndex = botRank.rankIndex;

  if (key === 'RAPTOR') {
    botTarget.currentWeapon = WEAPONS.SNIPER;
  } else if (key === 'ENFORCER') {
    botTarget.currentWeapon = WEAPONS.SHOTGUN;
  } else {
    botTarget.currentWeapon = WEAPONS.AK47;
  }

  const prof = BOT_CLASS_PROFILES[key] || BOT_CLASS_PROFILES.STRIKER;
  botTarget.customVisuals = {
    ...(botTarget.customVisuals || {}),
    ...(prof.visuals || {}),
    jetpackColor: flameCol
  };

  botTarget.strikerDashCooldown = Math.floor(Math.random() * 25 + 15);
  botTarget.enforcerBlastCooldown = Math.floor(Math.random() * 35 + 20);
  botTarget.enforcerGroundSlamCooldown = 0;
  botTarget.raptorHoverTimer = 0;
}

/**
 * Automatyczny dobór zróżnicowanych klas dla botów na bazie wyboru gracza:
 * - W trybie drużynowym (TDM): po jednej różnej klasie na drużynę; jeśli gracz wybierze daną klasę,
 *   automat dobiera 2 pozostałe dla botów bez duplikatów.
 * - W trybie FFA (Każdy na Każdego): zróżnicowane klasy z minimalną powtarzalnością.
 */
export function balanceBotClasses(humanPlayer = player, activeBotsList = null, mode = null, explicitBotTeams = null) {
  const bList = Array.isArray(activeBotsList) ? activeBotsList : getActiveBots();
  if (!bList || bList.length === 0) return;

  const curMode = mode || (deathmatchState && deathmatchState.active ? deathmatchState.mode : deathmatchConfig?.mode || 'TDM');
  const isFFA = (typeof isDeathmatchFFA === 'function' ? isDeathmatchFFA() : false) || (curMode === 'FFA');

  const pClassRaw = (humanPlayer?.currentClass?.id || 'RAPTOR').toUpperCase();
  const pClassId = (pClassRaw === 'AERO') ? 'RAPTOR' : ((pClassRaw === 'PLAYMAKER' || pClassRaw === 'SWEEPER') ? 'STRIKER' : pClassRaw);

  const ALL_CLASSES = ['RAPTOR', 'STRIKER', 'ENFORCER'];
  const remainingClasses = ALL_CLASSES.filter(c => c !== pClassId);

  const wsBotTeams = (Array.isArray(explicitBotTeams) && explicitBotTeams.length > 0)
    ? explicitBotTeams
    : ((typeof window !== 'undefined' && window.wsState?.connected && Array.isArray(window.wsState.botTeams))
        ? window.wsState.botTeams
        : null);

  if (isFFA) {
    // Tryb FFA: Minimalna powtarzalność. Rotacja: 2 pozostałe klasy, następnie klasa gracza
    const ffaRoster = [remainingClasses[0], remainingClasses[1], pClassId];
    bList.forEach((b, idx) => {
      const targetClassKey = ffaRoster[idx % ffaRoster.length];
      const assignedTeam = (wsBotTeams && wsBotTeams[idx]) ? wsBotTeams[idx] : (b.team || `FFA_BOT_${idx + 1}`);
      applyBotClassAndConfig(b, targetClassKey, assignedTeam);
    });
  } else {
    // Tryb Drużynowy (TDM):
    // Po jednej różnej klasie w drużynach.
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
      if (b.team === pTeam) {
        allies.push(b);
      } else {
        enemies.push(b);
      }
    });

    // Sojusznicy gracza: Gracz ma pClassId, więc sojusznicy dobierają pozostałe klasy
    const allyPool = [...remainingClasses];
    allies.forEach((ally, i) => {
      const clsKey = allyPool[i % allyPool.length];
      applyBotClassAndConfig(ally, clsKey, pTeam);
    });

    // Drużyna przeciwna: Wróg 1 otrzymuje drugą z pozostałych klas, kolejni bez duplikatu
    let enemyPool;
    if (allies.length > 0) {
      enemyPool = [remainingClasses[1], pClassId, remainingClasses[0]];
    } else {
      enemyPool = [remainingClasses[0], remainingClasses[1], pClassId];
    }

    enemies.forEach((enemy, i) => {
      const clsKey = enemyPool[i % enemyPool.length];
      applyBotClassAndConfig(enemy, clsKey, enemyTeam);
    });
  }
}

/**
 * Zwraca wysokość bezpiecznego podłoża/platformy pod pozycją (x, feetY),
 * lub null jeśli poniżej znajduje się śmiertelne niebezpieczeństwo (kwas w A2, głęboka rzeka w A3, przepaść).
 */
export function getSafeSurfaceBelow(x, feetY, arenaId = '') {
  const effectiveId = arenaId || (typeof activeArenaId !== 'undefined' ? activeArenaId : '');
  const isA1 = (effectiveId === 'ARENA_1' || effectiveId === 'arena-1' || effectiveId === 'HALLELUJAH' || effectiveId === 'HALLELUJAH_MOUNTAINS');
  const isA2 = (effectiveId === 'ARENA_2' || effectiveId === 'arena-2' || effectiveId === 'ARENA_2_SECTOR_X' || effectiveId === 'ARENA_2_PANDORA');
  const isA3 = (effectiveId === 'ARENA_3' || effectiveId === 'arena-3' || effectiveId === 'ARENA_FOUNDRY');

  if (isA1) {
    let closestTopY = Infinity;
    const plats = (Array.isArray(ARENA_PLATFORMS) && ARENA_PLATFORMS.length > 0)
      ? ARENA_PLATFORMS
      : (typeof window !== 'undefined' && window.arena1 && Array.isArray(window.arena1.platforms) ? window.arena1.platforms : []);
    for (let i = 0; i < plats.length; i++) {
      const plat = plats[i];
      if (!plat || plat.solid === false || plat.isWall || plat.intact === false) continue;
      if (typeof plat.hp === 'number' && plat.hp <= 0) continue;
      const pLeft = plat.x || 0;
      const pWidth = plat.width || plat.w || 0;
      if (x >= pLeft - 8 && x <= pLeft + pWidth + 8) {
        let pTopY = (typeof plat.y === 'number') ? plat.y : 2100;
        if ((plat.isSlope || Array.isArray(plat.surfacePoints)) && typeof getPlatformSurfaceY === 'function') {
          pTopY = getPlatformSurfaceY(plat, x, 3960);
        }
        if (typeof pTopY === 'number' && !isNaN(pTopY) && pTopY >= feetY - 32 && pTopY < closestTopY && pTopY < 3620) {
          closestTopY = pTopY;
        }
      }
    }
    return closestTopY < Infinity ? closestTopY : null;
  }

  if (isA2) {
    const hazardY = (ACID_SURGE_SYSTEM && typeof ACID_SURGE_SYSTEM.currentY === 'number')
      ? ACID_SURGE_SYSTEM.currentY
      : ((ARENA_2_CONFIG && ARENA_2_CONFIG.hazardZoneY) || 1440);

    let closestTopY = Infinity;
    if (Array.isArray(ARENA_PLATFORMS)) {
      for (let i = 0; i < ARENA_PLATFORMS.length; i++) {
        const plat = ARENA_PLATFORMS[i];
        if (!plat || plat.solid === false || plat.isWall) continue;
        if (x >= plat.x - 12 && x <= plat.x + plat.w + 12) {
          let topY = plat.y;
          if (plat.isSlope && typeof getPlatformSurfaceY === 'function') {
            topY = getPlatformSurfaceY(plat, x, 1600);
          }
          if (typeof topY === 'number' && topY >= feetY - 32 && topY < closestTopY && topY < hazardY - 35) {
            closestTopY = topY;
          }
        }
      }
    }
    return closestTopY < Infinity ? closestTopY : null;
  }

  if (isA3) {
    // Kanał rzeczny: śmiertelna woda między X: 1560 a 2840
    if (x >= 1560 && x <= 2840) {
      if (Array.isArray(ARENA_3_BRIDGE_BLOCKS)) {
        for (let i = 0; i < ARENA_3_BRIDGE_BLOCKS.length; i++) {
          const block = ARENA_3_BRIDGE_BLOCKS[i];
          if (block && block.intact && x >= block.x - 4 && x <= block.x + block.w + 4) {
            if (block.y >= feetY - 6) {
              return block.y;
            }
          }
        }
      }
      return null; // Brak nienaruszonego przęsła mostu – bezpośrednio pod stopami jest głęboka woda!
    }

    // Poza otwartą rzeką: stałe podłoże i platformy dżungli
    let closestTopY = Infinity;
    if (Array.isArray(ARENA_PLATFORMS)) {
      for (let i = 0; i < ARENA_PLATFORMS.length; i++) {
        const plat = ARENA_PLATFORMS[i];
        if (!plat || plat.solid === false || plat.isWall || plat.type === 'water') continue;
        if (plat.intact === false) continue;
        if (x >= plat.x - 10 && x <= plat.x + plat.w + 10) {
          if (typeof plat.y === 'number' && plat.y >= feetY - 6 && plat.y < closestTopY) {
            closestTopY = plat.y;
          }
        }
      }
    }
    return closestTopY < Infinity ? closestTopY : 1200;
  }

  // Arena 4: Obsidian Caldera (smertelne jezioro magmy poza obrysem platform)
  const isA4 = (effectiveId === 'ARENA_4' || effectiveId === 'arena-4' || effectiveId === 'OBSIDIAN_CALDERA' || effectiveId === 'CALDERA' || effectiveId === 'OBSIDIAN' || effectiveId === 'KRATER' || effectiveId === 'PLATFORMA_MORSKA' || effectiveId === 'RIG_08' || effectiveId === 'OFFSHORE_RIG' || effectiveId === 'OIL_RIG_TYPHOON' || effectiveId === 'TYPHOON' || effectiveId === 'TYFON' || effectiveId === 'OIL_RIG' || effectiveId === 'SPACE_STATION' || effectiveId === 'ARES' || effectiveId === 'ARES_ORBITAL_STATION');
  if (isA4) {
    let closestTopY = Infinity;
    const plats = (Array.isArray(ARENA_PLATFORMS) && ARENA_PLATFORMS.length > 0)
      ? ARENA_PLATFORMS
      : (typeof window !== 'undefined' && window.arena4 && Array.isArray(window.arena4.platforms) ? window.arena4.platforms : []);
    for (let i = 0; i < plats.length; i++) {
      const plat = plats[i];
      if (!plat || plat.solid === false || plat.isWall) continue;
      const pLeft = plat.x || 0;
      const pWidth = plat.width || plat.w || 0;
      let pTopY = (typeof plat.y === 'number') ? plat.y : 780;
      if (plat.isSlope && typeof getPlatformSurfaceY === 'function') {
        pTopY = getPlatformSurfaceY(plat, x, 1400);
      }
      if (x >= pLeft - 8 && x <= pLeft + pWidth + 8) {
        if (pTopY >= feetY - 32 && pTopY < closestTopY && pTopY < 1380) {
          closestTopY = pTopY;
        }
      }
    }
    return closestTopY < Infinity ? closestTopY : null;
  }

  // Arena 1 (Stadion) lub domyślny grunt
  let closestTopY = Infinity;
  if (Array.isArray(ARENA_PLATFORMS)) {
    for (let i = 0; i < ARENA_PLATFORMS.length; i++) {
      const plat = ARENA_PLATFORMS[i];
      if (!plat || plat.solid === false || plat.isWall) continue;
      if (x >= plat.x - 10 && x <= plat.x + plat.w + 10) {
        if (typeof plat.y === 'number' && plat.y >= feetY - 6 && plat.y < closestTopY) {
          closestTopY = plat.y;
        }
      }
    }
  }
  return closestTopY < Infinity ? closestTopY : 1000;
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
  return 'medium';
}

export let currentBotDifficulty = getStoredBotDifficulty();

export function getBotDifficulty() {
  return currentBotDifficulty || getStoredBotDifficulty();
}

export function setBotDifficulty(diff) {
  let d = 'medium';
  if (diff === 'easy' || diff === 'latwy') {
    d = 'easy';
  } else if (diff === 'hard' || diff === 'trudny' || diff === 'veteran') {
    d = 'hard';
  } else {
    d = 'medium';
  }
  currentBotDifficulty = d;
  for (let i = 0; i < bots.length; i++) {
    if (bots[i]) {
      bots[i].difficulty = d;
    }
  }
  try {
    localStorage.setItem('kih_bot_diff_v1', d);
  } catch (_) {}
  return d;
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
  const botClass = (CLASSES && CLASSES[profile.classKey]) ? CLASSES[profile.classKey] : (CLASSES?.STRIKER || CLASSES?.RAPTOR);
  const instanceKeys = (index === 0) ? botKeys : { left: false, right: false, up: false, down: false, space: false };
  const initialName = profile.name || `BOT ${index + 1}`;
  const initialRank = resolveDeterministicBotRank(index, initialName);

  const instance = createPlayerInstance({
    isBot: true,
    active: effectiveActive,
    frozen: false,
    team: profile.team || 'ORANGE',
    facing: profile.facing || -1,
    x: START_X + 600 + (index * 80),
    y: 0,
    w: 24,
    h: 70,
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
    jetFuel: botClass?.stats?.jetMax || 100,
    jetMax: botClass?.stats?.jetMax || 100,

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
  return instance;
}

/**
 * Główna instancja bota (Bot 1) dla 100% kompatybilności wstecznej
 */
export const bot = createBotInstance(0, getStoredBotEnabled());

/**
 * Tablica wszystkich instancji botów
 */
export const bots = [bot];

export let botCount = getStoredSinglePlayerBotCount();

// Natychmiastowa inicjalizacja instancji botów pod kątem zapisanego stanu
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

// Cache aktywnych botów do eliminacji alokacji tablic w każdej klatce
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

export function getMpBotLayoutDescription(count) {
  return getMpMatchRosterSummary(mpMatchConfig);
}

/**
 * Główna pętla sztucznej inteligencji bota (reakcje, taktyka, celowanie, fizyka)
 */
export function updateBotBrain(_unusedBall, humanPlayer, groundY, spawnGrass, botTarget = bot, allCombatants = null) {
  if (!botTarget || !botTarget.active) return;
  updateWeaponState(botTarget);
  const bKeys = botTarget.botKeys || botKeys;

  const curArenaObj = typeof getActiveArena === 'function' ? getActiveArena() : null;
  const currentArenaId = (curArenaObj?.id) || activeArenaId || 'ARENA_2';
  const isA1 = (currentArenaId === 'arena-1' || currentArenaId === 'ARENA_1' || currentArenaId === 'HALLELUJAH' || currentArenaId === 'HALLELUJAH_MOUNTAINS');
  const isA2 = (currentArenaId === 'arena-2' || currentArenaId === 'ARENA_2' || currentArenaId === 'ARENA_2_SECTOR_X' || currentArenaId === 'ARENA_2_PANDORA');
  const isA3 = (currentArenaId === 'arena-3' || currentArenaId === 'ARENA_3' || currentArenaId === 'ARENA_FOUNDRY');
  const isA5 = (currentArenaId === 'arena-5' || currentArenaId === 'ARENA_5' || currentArenaId === 'PREFAB_TOWER');

  botTarget.isHolstered = false;
  botTarget.holsterWeight = 0.0;

  // Podczas odliczania przedmeczowego (Lockdown 3s) bot stoi w pozycji gotowości i nie atakuje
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
  const meleeTargets = targetEnemy ? [targetEnemy] : [];

  // Obsługa stanu śmierci oraz rozpuszczania w kwasie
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
    updatePlayer(bKeys, null, groundY, null, spawnGrass, botTarget, allCombatants || meleeTargets);
    return;
  }

  // Obsługa oszołomienia po Spartan Kick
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
    updatePlayer(bKeys, null, groundY, null, spawnGrass, botTarget, meleeTargets);
    return;
  }

  // =========================================================================
  // TRYB ZATRZYMANIA W MIEJSCU (BOT FROZEN / STANDSTILL)
  // =========================================================================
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
    updatePlayer(bKeys, null, groundY, null, spawnGrass, botTarget, meleeTargets);
    return;
  }

  const botCenterX = botTarget.x + botTarget.w / 2;
  const botCenterY = botTarget.y + botTarget.h / 2;

  // Dekrementacja timerów decyzyjnych, strzeleckich oraz umiejętności klasowych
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
  }
  if (botTarget.strikerDashCooldown > 0) botTarget.strikerDashCooldown--;
  if (botTarget.enforcerBlastCooldown > 0) botTarget.enforcerBlastCooldown--;
  if (botTarget.enforcerGroundSlamCooldown > 0) botTarget.enforcerGroundSlamCooldown--;
  if (botTarget.raptorHoverTimer > 0) botTarget.raptorHoverTimer--;

  const botClassId = (botTarget.currentClass?.id || 'STRIKER').toUpperCase();
  const isEnforcer = (botClassId === 'ENFORCER');
  const isStriker = (botClassId === 'STRIKER' || botClassId === 'PLAYMAKER' || botClassId === 'SWEEPER');
  const isRaptor = (botClassId === 'RAPTOR' || botClassId === 'AERO');
  const diffCfg = getBotDifficultyConfig(botTarget);

  // 1. WYBÓR BRONI NA BAZIE DYSTANSU DO WROGA I KLASY (ARENY BOJOWE 2 i 3)
  const distToEnemy = targetEnemy ? Math.hypot((targetEnemy.x + targetEnemy.w / 2) - botCenterX, (targetEnemy.y + targetEnemy.h / 2) - botCenterY) : Infinity;
  selectBotWeaponForRange(botTarget, distToEnemy, { isRaptor, isEnforcer });

  const isShowcase = (typeof window !== 'undefined' && window.isMenuShowcase);
  const isTargetingHuman = targetEnemy ? (!targetEnemy.isBot || targetEnemy === humanPlayer) : false;
  const canEngageTarget = targetEnemy ? (isShowcase || !isTargetingHuman || isBotVisibleToPlayer(botTarget)) : false;

  tryBotGrenadeThrow(
    botTarget,
    targetEnemy,
    { canEngageTarget, distToEnemy, diffCfg },
    { throwTacticalGrenade }
  );

  // =========================================================================
  // 2. CZAS REAKCJI I TAKTYCZNA MASZYNA STANÓW
  // =========================================================================
  const targetY = targetEnemy ? targetEnemy.y : (isA1 ? 1850 : (isA2 ? 420 : (isA3 ? 1130 : groundY)));
  const hitReach = botTarget.currentClass?.stats?.hitReach || 56;
  const hipX = botCenterX;
  const hipY = botTarget.y + botTarget.h - 40 + (botTarget.pelvisY || 0);

  // Inteligentna ewaluacja nawigacji pod przeszkodami i figurami (w każdej klatce)
  const currentTargetX = (typeof botTarget.lastTargetX === 'number') ? botTarget.lastTargetX : (targetEnemy ? (targetEnemy.x + targetEnemy.w / 2) : botCenterX);
  const isUnderFigure = evaluateBotUnstuck(botTarget, bKeys, currentTargetX, targetY, currentArenaId, groundY, spawnGrass);

  if (botTarget.decisionTimer <= 0) {
    const dRange = Math.max(1, diffCfg.decisionMax - diffCfg.decisionMin);
    botTarget.decisionTimer = Math.floor(Math.random() * dRange + diffCfg.decisionMin);

    // Dynamiczny błąd kąta celowania:
    // Łatwy (nowy): ±30° do ±48°, Średni (dawny łatwy): ±16° do ±28°, Trudny (dawny średni): ±6° do ±14°
    const errRange = Math.max(1, diffCfg.aimErrorMax - diffCfg.aimErrorMin);
    const errorDeg = (diffCfg.aimErrorMin + Math.random() * errRange) * (Math.random() < 0.5 ? -1 : 1);
    botTarget.aimErrorAngle = errorDeg * (Math.PI / 180);

    // Punkt docelowy nawigacji
    let targetX;
    if (targetEnemy && (!targetEnemy.isDead || (targetEnemy.isZombie && targetEnemy.hasHead && !targetEnemy.decapitated))) {
      const isLyingZombie = !!(targetEnemy.isZombie && targetEnemy.isDead);
      const isEnemyDown = ((targetEnemy.staggerTimer > 0) || targetEnemy.isProne || isLyingZombie);
      if (isEnemyDown) {
        const enemyX = targetEnemy.x + (targetEnemy.w || 24) / 2;
        const dirFromEnemy = Math.sign(botCenterX - enemyX) || (botTarget.facing ? -botTarget.facing : 1);
        targetX = enemyX + dirFromEnemy * (isLyingZombie ? 110 : 140);
      } else {
        targetX = targetEnemy.x + targetEnemy.w / 2;
      }
    } else {
      targetX = isA1 ? 2000 : (isA2 ? 2000 : (isA3 ? 2200 : botCenterX));
    }
    botTarget.lastTargetX = targetX;
    botTarget.lastTargetY = targetY;

    // Ewakuacja przed falą kwasu w Arenie 2
    if (isA2 && ACID_SURGE_SYSTEM && (ACID_SURGE_SYSTEM.state === 'WARNING' || ACID_SURGE_SYSTEM.state === 'RISING' || ACID_SURGE_SYSTEM.state === 'FLOODED')) {
      if (botTarget.y > 900) {
        // Natychmiastowa ucieczka na wyższy poziom (Centralny Hub X: 2000 lub rampy)
        targetX = (botCenterX < 2000) ? 1750 : 2250;
      }
    }

    // W Arenie 5 (Prefabrykator Orbitalny): unikanie strefy zrzutu klocków (Squash) oraz ucieczka przed dolnym utylizatorem
    if (isA5 && typeof window !== 'undefined' && window.arena5State) {
      const a5 = window.arena5State;
      const crane = a5.crane;
      if (crane && (crane.phase === 'WARNING' || crane.phase === 'FALLING') && crane.shape) {
        const dropLeft = crane.dropX - 15;
        const dropRight = crane.dropX + crane.shape.w * 80 + 15;
        if (botCenterX >= dropLeft && botCenterX <= dropRight) {
          const distToLeft = Math.abs(botCenterX - dropLeft);
          const distToRight = Math.abs(botCenterX - dropRight);
          let escapeX = (distToLeft < distToRight) ? (dropLeft - 50) : (dropRight + 50);
          if (escapeX < 180) escapeX = dropRight + 50;
          if (escapeX > 1420) escapeX = dropLeft - 50;
          targetX = Math.max(180, Math.min(1420, escapeX));

          if (isStriker && botTarget.jetFuel >= 45 && botTarget.strikerDashCooldown <= 0) {
            triggerStrikerAirDash(botTarget, (escapeX < botCenterX ? -1 : 1), spawnGrass);
            botTarget.strikerDashCooldown = 70;
          }
        }
      }
      if (a5.recyclerY < 1200 && botTarget.y > a5.recyclerY - 120) {
        bKeys.up = true;
      }
      if (botTarget._jumpAttemptCooldown > 0) {
        botTarget._jumpAttemptCooldown--;
      }
      if (!isUnderFigure && botTarget.onGround && !botTarget.isJumping && Math.abs(botTarget.vx || 0) < 0.25 && (bKeys.left || bKeys.right) && (!botTarget._jumpAttemptCooldown || botTarget._jumpAttemptCooldown <= 0)) {
        bKeys.up = true;
        botTarget._jumpAttemptCooldown = 22;
      }
    }

    // Martwa strefa (deadzone) - pomijana jeśli bot ucieka spod figury
    const diffX = targetX - botCenterX;
    if (!isUnderFigure) {
      if (Math.abs(diffX) < 35) {
        bKeys.left = false;
        bKeys.right = false;
      } else if (diffX > 0) {
        bKeys.right = true;
        bKeys.left = false;
      } else {
        bKeys.left = true;
        bKeys.right = false;
      }
    }

    // Bezpieczeństwo krawędzi platform: zapobieganie spadaniu w kwas lub głęboką rzekę
    if (botTarget.onGround && !botTarget.isJumping) {
      const moveDir = bKeys.right ? 1 : (bKeys.left ? -1 : 0);
      if (moveDir !== 0) {
        const lookaheadX = botCenterX + moveDir * 32;
        const safeAhead = getSafeSurfaceBelow(lookaheadX, botTarget.y + botTarget.h + 8, currentArenaId);
        if (safeAhead === null) {
          // Przed botem jest otchłań kwasu lub rwąca woda bez mostu
          if (Math.abs(diffX) > 60 && (botTarget.jetFuel || 0) > 15) {
            bKeys.up = true; // Przeskocz wyrwę z użyciem odrzutu!
          } else if (isEnforcer && botTarget.enforcerBlastCooldown <= 0) {
            triggerEnforcerBlastJump(botTarget, moveDir * 0.95, spawnGrass);
            botTarget.enforcerBlastCooldown = 85;
          } else {
            bKeys.left = false;
            bKeys.right = false;
          }
        }
      }
    }

    // Nawigacja wertykalna: wspinaczka (zablokowana pod figurami)
    if (targetY < botTarget.y - 48 && !isUnderFigure) {
      if (!botTarget.isJumping) {
        if (isEnforcer && botTarget.enforcerBlastCooldown <= 0 && botTarget.onGround) {
          // Kolos wykonuje potężny wyskok pneumatyczny z kruszeniem ziemi na wyższą platformę
          const blastDirX = Math.abs(diffX) > 25 ? (Math.sign(diffX) * 0.9) : (botTarget.facing || 1) * 0.3;
          triggerEnforcerBlastJump(botTarget, blastDirX, spawnGrass);
          botTarget.enforcerBlastCooldown = diffCfg.enforcerClimbCooldown;
        } else if (!isEnforcer) {
          bKeys.up = true;
        }
      }
    }

    // Bezpieczny zeskok z kładki (drop-through) – wyłącznie jeśli pod spodem jest stabilny grunt
    if (targetY > botTarget.y + 70) {
      if (botTarget.onGround && botTarget.currentPlatform && (botTarget.currentPlatform.isDropThrough === true || botTarget.currentPlatform.type === 'catwalk' || botTarget.currentPlatform.type === 'cyber_catwalk')) {
        const platThick = botTarget.currentPlatform.thickness || botTarget.currentPlatform.h || 20;
        const testFeetY = botTarget.y + botTarget.h + platThick + 14;
        const safeBelow = getSafeSurfaceBelow(botCenterX, testFeetY, currentArenaId);

        // Zeskok dozwolony WYŁĄCZNIE wtedy, gdy poniżej jest potwierdzona bezpieczna platforma
        if (safeBelow !== null && safeBelow <= targetY + 140) {
          botTarget.dropThroughTimer = 20;
          botTarget.dropThroughPlatform = botTarget.currentPlatform;
          botTarget._dropThroughOriginY = (typeof botTarget.currentGroundY === 'number') ? botTarget.currentGroundY : (botTarget.y + (botTarget.h || 72));
          botTarget.y += 4;
          botTarget.currentPlatform = null;
          botTarget.onGround = false;
          botTarget.isJumping = true;
          botTarget.vy = Math.max(botTarget.vy || 0, 4.2);
        }
      }
    }
  }

  // UMIEJĘTNOŚCI SPECJALNE KLAS, JETPACK, STRAFE, CELOWANIE, OSTRZAŁ I KOPNIAK
  const isAirborne = botTarget.isJumping || !botTarget.onGround;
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
      spawnGrass
    },
    {
      triggerEnforcerBlastJump,
      triggerEnforcerGroundSlam,
      triggerStrikerAirDash,
      triggerStrikerGroundDash,
      getSafeSurfaceBelow
    }
  );

  const acidHazardY = (isA2 && ACID_SURGE_SYSTEM && typeof ACID_SURGE_SYSTEM.currentY === 'number')
    ? ACID_SURGE_SYSTEM.currentY
    : ((ARENA_2_CONFIG && ARENA_2_CONFIG.hazardZoneY) || 1440);

  updateBotJetpackFlight(
    botTarget,
    targetEnemy,
    bKeys,
    {
      isEnforcer,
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
      acidHazardY
    },
    {
      shouldBotJetpackAssistStep,
      getSafeSurfaceBelow,
      getJetpackNozzlePos,
      spawnJetpackSparks
    }
  );

  updateBotCombatStrafe(botTarget, targetEnemy, bKeys, { distToEnemy });

  updateBotAimAndFire(
    botTarget,
    targetEnemy,
    { botCenterX, botCenterY, distToEnemy, diffCfg, canEngageTarget },
    { shootWeapon }
  );

  tryBotSpartanKick(
    botTarget,
    targetEnemy,
    { hitReach, hipX, hipY, diffCfg, meleeTargets },
    { executeReleaseKick }
  );

  // 8. WYWOŁANIE FIZYKI POSTACI
  updatePlayer(bKeys, null, groundY, null, spawnGrass, botTarget, meleeTargets);
}

if (typeof window !== 'undefined') {
  window.setBotCount = setBotCount;
  window.setBotEnabled = setBotEnabled;
}
