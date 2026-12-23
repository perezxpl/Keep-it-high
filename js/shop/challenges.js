// =========================================================================
// JS/SHOP/CHALLENGES.JS - SYSTEM WYZWAN ODBLOKOWUJACYCH LEGENDARNE KOSTIUMY
// Walidacja uczciwych meczow PvP (bramka v9J + blokada ?aiTest=1 i menu showcase)
// Zapis w localStorage pod kluczem mad_ops_costume_challenges_v1
// Wspoldzielony stan na obiekcie costumeChallengeState (ZERO export let)
// =========================================================================

import { isRankedStatsEligible, hasOtherHumanPlayer } from '../progression.js';
import { getShopItemById } from './catalog.js';
import { shopState, unlockShopItem, isItemOwned, isItemEarnedByChallenge } from './state.js';
import { triggerCombatFeedBanner } from '../ui/combatFeed.js';

export const COSTUME_CHALLENGES_STORAGE_KEY = 'mad_ops_costume_challenges_v1';

export const MELEE_CHALLENGE_WEAPONS = Object.freeze([
  'KNIFE',
  'MACHETE',
  'AXE',
  'NANO_SABER',
  'TOMAHAWK'
]);

export const COSTUME_CHALLENGES = Object.freeze([
  Object.freeze({
    id: 'seraphim_wins',
    itemId: 'costume_seraphim',
    target: 30,
    title: 'Wygraj 30 uczciwych meczów',
    shortDesc: 'WYGRANE MECZE PVP',
    unitLabel: 'WYGRANYCH MECZÓW'
  }),
  Object.freeze({
    id: 'ronin_melee',
    itemId: 'costume_cyber_ronin',
    target: 50,
    title: '50 eliminacji bronią białą lub Tomahawkiem w uczciwych meczach',
    shortDesc: 'BROŃ BIAŁA / TOMAHAWK',
    unitLabel: 'ELIMINACJI'
  }),
  Object.freeze({
    id: 'reaper_juggernaut',
    itemId: 'costume_reaper_ghost',
    target: 5,
    title: 'Wezwij serię JUGGERNAUT 5 razy w uczciwych meczach',
    shortDesc: 'SERIA JUGGERNAUT',
    unitLabel: 'WEZWAŃ JUGGERNAUTA'
  })
]);

function createEmptyProgress() {
  return {
    seraphim_wins: 0,
    ronin_melee: 0,
    reaper_juggernaut: 0
  };
}

export const costumeChallengeState = {
  isLoaded: false,
  progress: createEmptyProgress()
};

function getSafeStorage(storageOverride) {
  if (storageOverride) return storageOverride;
  if (typeof localStorage !== 'undefined') return localStorage;
  return null;
}

export function getChallengeById(challengeId) {
  const key = String(challengeId || '').trim();
  for (let i = 0; i < COSTUME_CHALLENGES.length; i++) {
    if (COSTUME_CHALLENGES[i].id === key) return COSTUME_CHALLENGES[i];
  }
  return null;
}

export function getChallengeByItemId(itemId) {
  const key = String(itemId || '').trim();
  for (let i = 0; i < COSTUME_CHALLENGES.length; i++) {
    if (COSTUME_CHALLENGES[i].itemId === key) return COSTUME_CHALLENGES[i];
  }
  return null;
}

export function isAiTestSession(matchContext = null) {
  if (matchContext && typeof matchContext === 'object') {
    if (matchContext.isAiTest === true) return true;
    if (matchContext.isAiTest === false) return false;
  }
  if (typeof window !== 'undefined' && window.location && typeof window.location.search === 'string') {
    try {
      const params = new URLSearchParams(window.location.search);
      if (params.get('aiTest') === '1') return true;
    } catch (_) {}
  }
  return false;
}

/**
 * Sprawdza twarda bramke uczciwego meczu PvP dla wyzwan kostiumowych:
 * - blokuje tryb testowy ?aiTest=1 oraz pokaz w tle menu (window.isMenuShowcase),
 * - wymaga spelnienia bramki uczciwych statystyk z v9J (isRankedStatsEligible),
 * - opcjonalnie wymaga udzialu innego zywego gracza (dla wygranych meczow).
 */
export function isFairChallengeContext(matchContext = null, { requireOtherHuman = false } = {}) {
  if (typeof window !== 'undefined' && window.isMenuShowcase && !matchContext?.allowShowcase) {
    return false;
  }
  if (isAiTestSession(matchContext)) {
    return false;
  }
  if (!isRankedStatsEligible(matchContext)) {
    return false;
  }
  if (requireOtherHuman && !hasOtherHumanPlayer(matchContext)) {
    return false;
  }
  return true;
}

export function isMeleeOrTomahawkWeapon(weaponId) {
  if (!weaponId) return false;
  const norm = String(weaponId).trim().toUpperCase();
  return MELEE_CHALLENGE_WEAPONS.includes(norm);
}

export function loadCostumeChallenges(storageOverride = null) {
  const storage = getSafeStorage(storageOverride);
  const clean = createEmptyProgress();
  if (storage && typeof storage.getItem === 'function') {
    try {
      const raw = storage.getItem(COSTUME_CHALLENGES_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        const src = (parsed && typeof parsed.progress === 'object') ? parsed.progress : parsed;
        for (let i = 0; i < COSTUME_CHALLENGES.length; i++) {
          const ch = COSTUME_CHALLENGES[i];
          const val = Number(src?.[ch.id]);
          if (Number.isFinite(val) && val > 0) {
            clean[ch.id] = Math.min(ch.target, Math.floor(val));
          }
        }
      }
    } catch (_) {}
  }
  costumeChallengeState.progress = clean;
  costumeChallengeState.isLoaded = true;
  return costumeChallengeState;
}

export function saveCostumeChallenges(storageOverride = null) {
  const storage = getSafeStorage(storageOverride);
  if (!storage || typeof storage.setItem !== 'function') return false;
  try {
    storage.setItem(COSTUME_CHALLENGES_STORAGE_KEY, JSON.stringify({
      version: 1,
      progress: costumeChallengeState.progress
    }));
    return true;
  } catch (_) {
    return false;
  }
}

function ensureChallengesLoaded(storageOverride = null) {
  if (!costumeChallengeState.isLoaded || storageOverride) {
    loadCostumeChallenges(storageOverride);
  }
}

export function getChallengeStatusForItem(itemId) {
  const ch = getChallengeByItemId(itemId);
  if (!ch) return null;
  if (!costumeChallengeState.isLoaded) loadCostumeChallenges();
  const rawCount = Number(costumeChallengeState.progress[ch.id]) || 0;
  const current = Math.max(0, Math.min(ch.target, Math.floor(rawCount)));
  const completed = current >= ch.target;
  const ratio = ch.target > 0 ? Math.min(1, current / ch.target) : 0;
  const earnedByChallenge = isItemEarnedByChallenge(ch.itemId);
  return {
    id: ch.id,
    itemId: ch.itemId,
    title: ch.title,
    shortDesc: ch.shortDesc,
    unitLabel: ch.unitLabel,
    current,
    target: ch.target,
    ratio,
    completed,
    earnedByChallenge
  };
}

function notifyCostumeUnlockedByChallenge(itemId) {
  const item = getShopItemById(itemId);
  const name = item ? item.name : String(itemId || 'KOSTIUM').toUpperCase();
  const msg = `ODBLOKOWANO KOSTIUM: ${name} // ZDOBYTO W WALCE`;
  try {
    triggerCombatFeedBanner('SYSTEM', msg);
  } catch (_) {}
  if (shopState.isOpen) {
    shopState.checkoutStatus = 'success';
    shopState.checkoutMessage = `Wyzwanie ukończone: odblokowano kostium ${name} (ZDOBYTO W WALCE).`;
  }
}

function incrementChallengeProgress(challengeId, delta = 1, storageOverride = null) {
  const ch = getChallengeById(challengeId);
  if (!ch) return { updated: false, unlocked: false, current: 0, target: 0 };
  ensureChallengesLoaded(storageOverride);

  const safeDelta = Math.max(1, Math.floor(Number(delta) || 1));
  const prevVal = Math.max(0, Math.min(ch.target, Math.floor(Number(costumeChallengeState.progress[ch.id]) || 0)));
  const nextVal = Math.min(ch.target, prevVal + safeDelta);
  const wasOwned = isItemOwned(ch.itemId);
  const wasChallengeEarned = isItemEarnedByChallenge(ch.itemId);

  costumeChallengeState.progress[ch.id] = nextVal;
  saveCostumeChallenges(storageOverride);

  let unlocked = false;
  if (nextVal >= ch.target && (!wasOwned || !wasChallengeEarned)) {
    unlockShopItem(ch.itemId, storageOverride, 'challenge');
    unlocked = true;
    notifyCostumeUnlockedByChallenge(ch.itemId);
  }

  return {
    updated: nextVal !== prevVal || unlocked,
    unlocked,
    challengeId: ch.id,
    itemId: ch.itemId,
    current: nextVal,
    target: ch.target
  };
}

/**
 * Zlicza wygrany uczciwy mecz PvP (wyzwanie SERAFIN: 30 wygranych).
 */
export function recordCostumeMatchWin(matchContext = null, storageOverride = null) {
  if (!isFairChallengeContext(matchContext, { requireOtherHuman: true })) {
    return { updated: false, unlocked: false, reason: 'UNFAIR_MATCH' };
  }
  return incrementChallengeProgress('seraphim_wins', 1, storageOverride);
}

/**
 * Zlicza eliminacje bronia biala lub Tomahawkiem w uczciwym meczu (wyzwanie CYBER-RONIN: 50 eliminacji).
 */
export function recordCostumeMeleeKill(weaponId, victim = null, matchContext = null, storageOverride = null) {
  if (!isMeleeOrTomahawkWeapon(weaponId)) {
    return { updated: false, unlocked: false, reason: 'NOT_MELEE_WEAPON' };
  }
  if (victim) {
    if (typeof victim === 'string' && victim.toUpperCase() === 'ZOMBIE') {
      return { updated: false, unlocked: false, reason: 'ZOMBIE_EXCLUDED' };
    }
    if (typeof victim === 'object' && victim.isZombie) {
      return { updated: false, unlocked: false, reason: 'ZOMBIE_EXCLUDED' };
    }
  }
  if (!isFairChallengeContext(matchContext, { requireOtherHuman: false })) {
    return { updated: false, unlocked: false, reason: 'UNFAIR_MATCH' };
  }
  return incrementChallengeProgress('ronin_melee', 1, storageOverride);
}

/**
 * Zlicza wezwanie serii JUGGERNAUT w uczciwym meczu (wyzwanie ZNIWIARZ: 5 wezwan).
 */
export function recordCostumeJuggernautCall(matchContext = null, storageOverride = null) {
  if (!isFairChallengeContext(matchContext, { requireOtherHuman: false })) {
    return { updated: false, unlocked: false, reason: 'UNFAIR_MATCH' };
  }
  return incrementChallengeProgress('reaper_juggernaut', 1, storageOverride);
}

/**
 * Narzedzie DEV: podbija postep wszystkich 3 wyzwan o polowe celu,
 * aby mozna bylo przetestowac pasek postepu oraz odblokowanie wyzwaniem w 2 klikniecia.
 */
export function advanceCostumeChallengesHalfwayForDev(storageOverride = null) {
  ensureChallengesLoaded(storageOverride);
  const results = [];
  for (let i = 0; i < COSTUME_CHALLENGES.length; i++) {
    const ch = COSTUME_CHALLENGES[i];
    const step = Math.max(1, Math.ceil(ch.target / 2));
    results.push(incrementChallengeProgress(ch.id, step, storageOverride));
  }
  return results;
}

export function resetCostumeChallenges(storageOverride = null) {
  costumeChallengeState.progress = createEmptyProgress();
  costumeChallengeState.isLoaded = true;
  saveCostumeChallenges(storageOverride);
  return costumeChallengeState;
}
