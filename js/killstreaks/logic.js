// =============================================================================
// JS/KILLSTREAKS/LOGIC.JS - LOGIKA SERII ZABÓJSTW I AKTYWACJA NAGRÓD
// Obsługa liczników na jedno życie, wygasania timerów i uruchamiania wsparcia
// =============================================================================

import {
  KILLSTREAKS,
  killstreakState,
  getKillstreakDef,
  getEquippedKillstreakDefs,
  getNextKillstreakGoal,
  setKillstreakNotification,
  triggerKillstreakUnlockAnim,
  triggerKillstreakActivateAnim
} from './state.js';
import { triggerCombatFeedBanner } from '../ui/combatFeed.js';
import { isTouchDevice } from '../config.js';
import { player } from '../player/state.js';
import { getActiveArena, activeArenaId } from '../obstacles.js';
import { initCarePackages, spawnCarePackage, updateCarePackages } from './carePackage.js';
import { spawnMortarStrike, updateMortarStrikes, spawnAttackDrone, updateAttackDrones } from './supportStrikes.js';
import { initSentryGuns, spawnSentryGun, updateSentryGuns } from './sentryGun.js';
import { resetDroneTransports, updateDroneTransports } from './droneTransports.js';
import { activateJuggernautMode } from '../player/juggernaut.js';
import { playSound } from '../audio/index.js';
import {
  activateArena1VtolGunship,
  resetArena1AirshipCombat
} from '../arenas/arena1/airshipCombat.js';
import {
  resetTacticalFlares,
  equipTacticalFlare,
  cancelHeldTacticalFlare,
  updateTacticalFlares,
  registerTacticalFlareIgnitionHandler
} from './tacticalFlare.js';
import {
  isOrbitalControlActive,
  hasOrbitalCoreModule,
  tryActivateOrbitalControl,
  deactivateOrbitalControl,
  resetOrbitalKillstreakBridge
} from './arenaSpecialBridge.js';

export function isArena1ActiveForKillstreaks() {
  const curArena = typeof getActiveArena === 'function' ? getActiveArena() : null;
  const aid = curArena?.id || activeArenaId || (typeof window !== 'undefined' ? window.activeArenaId : null);
  return (aid === 'arena-1' || aid === 'ARENA_1' || activeArenaId === 'ARENA_1' || activeArenaId === 'arena-1' || activeArenaId === 'HALLELUJAH_MOUNTAINS');
}

export function isArena4ActiveForKillstreaks() {
  const curArena = typeof getActiveArena === 'function' ? getActiveArena() : null;
  const aid = curArena?.id || activeArenaId || (typeof window !== 'undefined' ? window.activeArenaId : null);
  return (
    aid === 'arena-4' || aid === 'ARENA_4' ||
    activeArenaId === 'ARENA_4' || activeArenaId === 'arena-4' ||
    activeArenaId === 'ARENA_4_ORBITAL_BELT' || activeArenaId === 'ORBITAL_BELT'
  );
}

registerTacticalFlareIgnitionHandler((flare) => {
  if (!flare) return false;
  const owner = flare.owner || player;
  if (flare.flareType === 'MORTAR_STRIKE') {
    if (!flare.fromNetwork) {
      const idx = killstreakState.availableStreaks.indexOf('MORTAR_STRIKE');
      if (idx !== -1) {
        killstreakState.availableStreaks.splice(idx, 1);
      } else if (!flare.fromDev) {
        return false;
      }
    }
    spawnMortarStrike(flare.x, owner, { targetY: flare.y, fromFlare: true });
    triggerKillstreakActivateAnim('MORTAR_STRIKE');
    setKillstreakNotification('[NALOT] FLARA ZAPALONA', 'SALWA RAKIETOWA VTOL W DRODZE NA SYGNAL', '#ef4444', 3.4, 'MORTAR_STRIKE');
    return true;
  }

  if (flare.flareType === 'GUNSHIP_SUPPORT') {
    if (!isArena1ActiveForKillstreaks() && !flare.fromDev && !flare.fromNetwork) {
      return false;
    }
    if (!flare.fromNetwork) {
      if ((killstreakState.vtolGunshipReady || 0) > 0) {
        killstreakState.vtolGunshipReady = Math.max(0, killstreakState.vtolGunshipReady - 1);
      } else {
        const availIdx = killstreakState.availableStreaks.indexOf('VTOL_GUNSHIP');
        if (availIdx !== -1) {
          killstreakState.availableStreaks.splice(availIdx, 1);
        } else if (!flare.fromDev) {
          return false;
        }
      }
    }
    return activateVtolGunship(owner, {
      flareX: flare.x,
      flareY: flare.y,
      fromFlare: true,
      fromDev: true
    });
  }

  return false;
});

function resetUiAnimState() {
  if (!killstreakState.uiAnim) killstreakState.uiAnim = {};
  killstreakState.uiAnim.killBump = 0;
  killstreakState.uiAnim.unlockPop = 0;
  killstreakState.uiAnim.activateFlash = 0;
  killstreakState.uiAnim.activateColor = '#00e5ff';
  killstreakState.uiAnim.smoothProgress = 0;
  killstreakState.uiAnim.notifEnter = 0;
  killstreakState.uiAnim.shimmerPos = -0.35;
}

/**
 * Inicjalizacja / reset całego stanu sesji serii zabójstw (np. nowy mecz)
 */
export function initKillstreaks() {
  killstreakState.currentStreak = 0;
  killstreakState.highestStreak = 0;
  killstreakState.lastAwardedThreshold = 0;
  killstreakState.availableStreaks = [];
  killstreakState.activeStreaks = [];
  killstreakState.uavScanPhase = 0;
  killstreakState.recentNotification = null;
  killstreakState.notificationTimer = 0;
  resetUiAnimState();
  killstreakState.hudButtonBounds = null;
  killstreakState.vtolGunshipReady = 0;
  killstreakState.vtolHudButtonBounds = null;
  killstreakState.orbitalTurretReady = 0;
  killstreakState.orbitalHudButtonBounds = null;
  killstreakState.carriedSentryCount = 0;
  killstreakState.sentryPlaceHudButtonBounds = null;
  if (player) {
    player.carriedSentryCount = 0;
  }
  cancelHeldTacticalFlare(player, { notify: false });
  resetTacticalFlares();
  initCarePackages();
  initSentryGuns();
  resetDroneTransports();
  resetArena1AirshipCombat();
  resetOrbitalKillstreakBridge();
}

/**
 * Rejestracja eliminacji wroga przez gracza (przyznaje postęp serii)
 * @returns {object|null} Zwraca definicję odblokowanego killstreaka, jeśli próg został przekroczony
 */
export function registerKillstreakKill() {
  killstreakState.currentStreak += 1;
  if (killstreakState.currentStreak > killstreakState.highestStreak) {
    killstreakState.highestStreak = killstreakState.currentStreak;
  }
  if (killstreakState.uiAnim) {
    killstreakState.uiAnim.killBump = 1.0;
  }

  const streak = killstreakState.currentStreak;
  const isMobile = !!(
    isTouchDevice ||
    (typeof window !== 'undefined' && (window.innerWidth <= 850 || ('ontouchstart' in window) || (navigator && navigator.maxTouchPoints > 0)))
  );
  const keyHint = isMobile ? '[DOTKNIJ WIDGET]' : '[KLAWISZ 4]';

  // ARENA_1: Bonusowa nagroda #3 DZIALKO VTOL dokladnie przy 7 zabojstwach z rzedu (tylko Gory Alleluja)
  let unlockedVtol = false;
  if (streak === 7 && isArena1ActiveForKillstreaks()) {
    killstreakState.vtolGunshipReady = (killstreakState.vtolGunshipReady || 0) + 1;
    killstreakState.lastAwardedThreshold = streak;
    unlockedVtol = true;
    triggerKillstreakUnlockAnim('VTOL_GUNSHIP');
  }

  // ARENA_4: Bonusowa nagroda #3 KONTROLA PLANETOIDY dokladnie przy 5 zabojstwach z rzedu (tylko Pas Orbitalny)
  let unlockedOrbital = false;
  if (streak === 5 && isArena4ActiveForKillstreaks()) {
    killstreakState.orbitalTurretReady = (killstreakState.orbitalTurretReady || 0) + 1;
    killstreakState.lastAwardedThreshold = streak;
    unlockedOrbital = true;
    triggerKillstreakUnlockAnim('ORBITAL_TURRET');
  }

  // Sprawdzamy czy osiągnięto próg którejkolwiek z wybranych nagród (max 3 w zestawie)
  const equippedDefs = getEquippedKillstreakDefs();
  const awarded = equippedDefs.find(k => k.killsRequired === streak);
  if (awarded) {
    // Dodajemy nagrodę do dostępnych zasobów gracza
    killstreakState.availableStreaks.push(awarded.id);
    killstreakState.lastAwardedThreshold = streak;
    triggerKillstreakUnlockAnim(awarded.id);

    const specialSuffix = unlockedVtol
      ? ' + #3 DZIALKO VTOL [3]'
      : (unlockedOrbital ? ' + #3 KONTROLA PLANETOIDY [3]' : '');
    const notifMsg = `SERIA ${streak}: ODBLOKOWANO ${awarded.name.toUpperCase()}! ${keyHint}${specialSuffix}`;
    setKillstreakNotification(
      `SERIA ZABÓJSTW [${streak}]`,
      `${awarded.tag} ${awarded.name.toUpperCase()} GOTOWY DO UŻYCIA ${keyHint}${specialSuffix}`,
      awarded.accent || '#00e5ff',
      4.0,
      awarded.id
    );

    triggerCombatFeedBanner('KILL', notifMsg);
    return awarded;
  }

  if (unlockedOrbital) {
    const orbDef = getKillstreakDef('ORBITAL_TURRET');
    const orbHint = isMobile ? '[TERMINAL + #3 ORBITA]' : '[TERMINAL + KLAWISZ 3]';
    const orbMsg = `SERIA 5: ODBLOKOWANO #3 KONTROLA PLANETOIDY! ${orbHint}`;
    setKillstreakNotification(
      'SERIA ZABÓJSTW [5]',
      `#3 KONTROLA PLANETOIDY GOTOWA ${orbHint}`,
      orbDef?.accent || '#a855f7',
      4.2,
      'ORBITAL_TURRET'
    );
    triggerCombatFeedBanner('KILL', orbMsg);
    return orbDef;
  }

  if (unlockedVtol) {
    const vtolDef = getKillstreakDef('VTOL_GUNSHIP');
    const vtolHint = isMobile ? '[DOTKNIJ #3 DZIALKO]' : '[KLAWISZ 3]';
    const vtolMsg = `SERIA 7: ODBLOKOWANO #3 DZIALKO VTOL! ${vtolHint}`;
    setKillstreakNotification(
      'SERIA ZABÓJSTW [7]',
      `#3 DZIALKO VTOL GOTOWE DO UŻYCIA ${vtolHint}`,
      vtolDef?.accent || '#14b8a6',
      4.2,
      'VTOL_GUNSHIP'
    );
    triggerCombatFeedBanner('KILL', vtolMsg);
    return vtolDef;
  }

  // Natychmiastowy feedback o postępie w serii na bieżące zabójstwo (dla każdego fraga)
  const nextGoal = getNextKillstreakGoal(streak);
  if (nextGoal) {
    const left = nextGoal.killsRequired - streak;
    const fragUnit = left === 1 ? 'FRAG' : ((left >= 2 && left <= 4) ? 'FRAGI' : 'FRAGÓW');
    setKillstreakNotification(
      `SERIA ZABÓJSTW: ${streak}`,
      `CEL: ${nextGoal.tag} ${nextGoal.name.toUpperCase()} ZA ${left} ${fragUnit}`,
      nextGoal.accent || '#38bdf8',
      2.2,
      nextGoal.id
    );
  }

  return null;
}

export function grantVtolGunshipCharge(sourceLabel = 'ZRZUT', options = {}) {
  if (!isArena1ActiveForKillstreaks() && !options.force) return false;
  killstreakState.vtolGunshipReady = (killstreakState.vtolGunshipReady || 0) + 1;
  triggerKillstreakUnlockAnim('VTOL_GUNSHIP');
  const def = getKillstreakDef('VTOL_GUNSHIP');
  const isMobile = !!(
    isTouchDevice ||
    (typeof window !== 'undefined' && (window.innerWidth <= 850 || ('ontouchstart' in window) || (navigator && navigator.maxTouchPoints > 0)))
  );
  const hint = isMobile ? '[DOTKNIJ #3 DZIALKO]' : '[KLAWISZ 3 / KLIK]';
  setKillstreakNotification(
    `[${sourceLabel}] #3 DZIALKO VTOL`,
    `WSPARCIE BLISKIE VTOL (30S) GOTOWE ${hint}`,
    def?.accent || '#14b8a6',
    4.0,
    'VTOL_GUNSHIP'
  );
  triggerCombatFeedBanner('KILL', `[${sourceLabel}] ZDOBYTO: #3 DZIALKO VTOL! ${hint}`);
  return true;
}

export function activateVtolGunship(customOwner = null, options = {}) {
  const isRemoteOrCustom = Boolean(customOwner && customOwner !== player);
  const owner = customOwner || player;
  if (!isArena1ActiveForKillstreaks() && !options.force && !options.fromNetwork) {
    return false;
  }
  if (!options.fromNetwork && !options.fromDev && !isRemoteOrCustom) {
    if ((killstreakState.vtolGunshipReady || 0) <= 0) {
      return false;
    }
    killstreakState.vtolGunshipReady = Math.max(0, killstreakState.vtolGunshipReady - 1);
  }

  const activated = activateArena1VtolGunship(owner, options);
  if (activated && !isRemoteOrCustom && !options.fromNetwork) {
    triggerKillstreakActivateAnim('VTOL_GUNSHIP');
    setKillstreakNotification(
      '[VTOL] #3 DZIALKO POKLADOWE',
      'WSPARCIE BLISKIE AKTYWNE PRZEZ 30S',
      '#14b8a6',
      3.5,
      'VTOL_GUNSHIP'
    );
  }
  return activated;
}

export function equipVtolGunshipFlare(options = {}) {
  if (!isArena1ActiveForKillstreaks() && !options.force) {
    return false;
  }
  if (player && player.holdingFlareType === 'GUNSHIP_SUPPORT') {
    cancelHeldTacticalFlare(player, { notify: true });
    return true;
  }
  const hasCharge = (killstreakState.vtolGunshipReady || 0) > 0 ||
    killstreakState.availableStreaks.includes('VTOL_GUNSHIP') ||
    !!options.fromDev;
  if (!hasCharge) {
    return false;
  }
  return equipTacticalFlare(player, 'GUNSHIP_SUPPORT', { fromDev: !!options.fromDev });
}

export function grantOrbitalTurretCharge(sourceLabel = 'ZRZUT', options = {}) {
  if (!isArena4ActiveForKillstreaks() && !options.force) return false;
  killstreakState.orbitalTurretReady = (killstreakState.orbitalTurretReady || 0) + 1;
  triggerKillstreakUnlockAnim('ORBITAL_TURRET');
  const def = getKillstreakDef('ORBITAL_TURRET');
  const isMobile = !!(
    isTouchDevice ||
    (typeof window !== 'undefined' && (window.innerWidth <= 850 || ('ontouchstart' in window) || (navigator && navigator.maxTouchPoints > 0)))
  );
  const hint = isMobile ? '[TERMINAL + #3 ORBITA]' : '[TERMINAL + KLAWISZ 3]';
  setKillstreakNotification(
    `[${sourceLabel}] #3 KONTROLA PLANETOIDY`,
    `PODEPNIJ SIE W RDZENIU NA 12S ${hint}`,
    def?.accent || '#a855f7',
    4.0,
    'ORBITAL_TURRET'
  );
  triggerCombatFeedBanner('KILL', `[${sourceLabel}] ZDOBYTO: #3 KONTROLA PLANETOIDY! ${hint}`);
  return true;
}

export function activateOrbitalTurret(customOwner = null, options = {}) {
  const owner = customOwner || player;
  const isLocalOwner = Boolean(!customOwner || customOwner === player);
  if (!isArena4ActiveForKillstreaks() && !options.force && !options.fromNetwork) {
    return false;
  }

  // Ponowne nacisniecie podczas sterowania odpina operatora natychmiast
  if (isLocalOwner && !options.fromNetwork && isOrbitalControlActive(owner)) {
    deactivateOrbitalControl('toggle');
    return true;
  }

  const hasCoreModule = hasOrbitalCoreModule(owner);
  if (!options.fromNetwork && !options.fromDev && isLocalOwner) {
    if (!hasCoreModule && (killstreakState.orbitalTurretReady || 0) <= 0) {
      return false;
    }
  }

  const activated = tryActivateOrbitalControl(owner, {
    planetoidId: options.planetoidId || null,
    duration: options.duration,
    fromNetwork: !!options.fromNetwork,
    allowNearestFallback: !!options.fromDev
  });

  if (!activated) {
    if (isLocalOwner && !options.fromNetwork) {
      setKillstreakNotification(
        '[ORBITA] BRAK TERMINALA',
        'PODEJDZ DO TERMINALA W RDZENIU PLANETOIDY',
        '#f59e0b',
        2.4,
        'ORBITAL_TURRET'
      );
    }
    return false;
  }

  if (!options.fromNetwork && !options.fromDev && isLocalOwner && (killstreakState.orbitalTurretReady || 0) > 0) {
    killstreakState.orbitalTurretReady = Math.max(0, (killstreakState.orbitalTurretReady || 0) - 1);
  }
  if (isLocalOwner && !options.fromNetwork) {
    triggerKillstreakActivateAnim('ORBITAL_TURRET');
  }
  return true;
}

/**
 * Reset serii zabójstw po zgonie gracza.
 * Uwaga: odblokowane nagrody w `availableStreaks` NIE przepadają – gracz może ich użyć po odrodzeniu!
 */
export function resetKillstreak() {
  killstreakState.currentStreak = 0;
  killstreakState.lastAwardedThreshold = 0;
  cancelHeldTacticalFlare(player, { notify: false });
  if (isOrbitalControlActive(player)) {
    deactivateOrbitalControl('operator_dead');
  }
  if (killstreakState.uiAnim) {
    killstreakState.uiAnim.smoothProgress = 0;
    killstreakState.uiAnim.killBump = 0;
  }
}

/**
 * Aktywacja wskazanej nagrody z ekwipunku gracza
 * @param {string} streakId - np. 'UAV'
 * @returns {boolean} true jeśli aktywowano pomyślnie
 */
export function activateKillstreak(streakId) {
  if (!streakId) return false;

  if (streakId === 'VTOL_GUNSHIP') {
    return equipVtolGunshipFlare();
  }
  if (streakId === 'ORBITAL_TURRET') {
    return activateOrbitalTurret();
  }

  const idx = killstreakState.availableStreaks.indexOf(streakId);
  if (idx === -1) {
    return false;
  }

  const def = getKillstreakDef(streakId);
  if (!def) return false;

  // Obsługa nagrody: UAV (Radar Taktyczny)
  if (streakId === 'UAV') {
    // Usunięcie nagrody z zasobów
    killstreakState.availableStreaks.splice(idx, 1);

    // Sprawdzenie czy UAV już nie działa (jeśli działa, przedłużamy czas)
    const existing = killstreakState.activeStreaks.find(s => s.id === 'UAV');
    if (existing) {
      existing.timeRemaining = Math.max(existing.timeRemaining, def.duration || 20);
    } else {
      killstreakState.activeStreaks.push({
        id: 'UAV',
        name: def.name,
        tag: def.tag,
        duration: def.duration || 20,
        timeRemaining: def.duration || 20,
        startedAt: Date.now()
      });
    }

    triggerKillstreakActivateAnim('UAV');
    setKillstreakNotification('[UAV] RADAR TAKTYCZNY', 'SKANOWANIE OBSZARU AKTYWNE PRZEZ 20S', def.accent || '#00e5ff', 3.0, 'UAV');
    if (typeof window !== 'undefined' && typeof window.sendKillstreakEvent === 'function') {
      window.sendKillstreakEvent({ subType: 'UAV' }, player);
    }
    return true;
  }

  // Obsługa nagrody: CARE_PACKAGE (Zrzut Zaopatrzenia)
  if (streakId === 'CARE_PACKAGE') {
    killstreakState.availableStreaks.splice(idx, 1);
    const curArena = typeof getActiveArena === 'function' ? getActiveArena() : null;
    const minX = (typeof curArena?.bounds?.minX === 'number') ? (curArena.bounds.minX + 80) : 120;
    const maxX = (typeof curArena?.bounds?.maxX === 'number') ? (curArena.bounds.maxX - 80) : ((typeof curArena?.width === 'number') ? (curArena.width - 80) : 2800);
    const dropTargetX = Math.max(minX, Math.min(maxX, (player?.x || 600) + (player?.facing || 1) * 75));
    const dropTargetY = player ? (player.y + (player.h || 70)) : null;

    spawnCarePackage(player, dropTargetX, { targetY: dropTargetY });
    triggerKillstreakActivateAnim('CARE_PACKAGE');

    setKillstreakNotification(
      '[ZRZUT] FLARA TAKTYCZNA',
      isArena1ActiveForKillstreaks() ? 'VTOL Z PACZKA W DRODZE' : 'TRANSPORT ZAOPATRZENIA W DRODZE',
      def.accent || '#f97316',
      3.5,
      'CARE_PACKAGE'
    );
    return true;
  }

  // Obsługa nagrody: MORTAR_STRIKE (Nalot Moździerzowy -> rzucana flara sygnalizacyjna)
  if (streakId === 'MORTAR_STRIKE') {
    return equipTacticalFlare(player, 'MORTAR_STRIKE');
  }

  // Obsługa nagrody: SENTRY_GUN (Wieżyczka Strażnicza -> paczka z wieżyczką do odebrania i ręcznego postawienia)
  if (streakId === 'SENTRY_GUN') {
    killstreakState.availableStreaks.splice(idx, 1);
    const curArena = typeof getActiveArena === 'function' ? getActiveArena() : null;
    const minX = (typeof curArena?.bounds?.minX === 'number') ? (curArena.bounds.minX + 80) : 120;
    const maxX = (typeof curArena?.bounds?.maxX === 'number') ? (curArena.bounds.maxX - 80) : ((typeof curArena?.width === 'number') ? (curArena.width - 80) : 2800);
    const facing = player?.facing || 1;
    const dropTargetX = Math.max(minX, Math.min(maxX, (player?.x || 600) + facing * 75));
    const dropTargetY = player ? (player.y + (player.h || 70)) : null;

    spawnCarePackage(player, dropTargetX, { packageType: 'SENTRY_GUN', targetY: dropTargetY });
    triggerKillstreakActivateAnim('SENTRY_GUN');

    setKillstreakNotification(
      '[SENTRY] ZRZUT WIEZYCZKI',
      isArena1ActiveForKillstreaks()
        ? 'VTOL W DRODZE - ODBIERZ PACZKE I POSTAW'
        : 'FLARA AKTYWNA - ODBIERZ PACZKE I POSTAW',
      def.accent || '#38bdf8',
      3.8,
      'SENTRY_GUN'
    );
    return true;
  }

  // Obsługa nagrody: ATTACK_DRONE (Dron Bojowy)
  if (streakId === 'ATTACK_DRONE') {
    killstreakState.availableStreaks.splice(idx, 1);
    spawnAttackDrone(player);
    triggerKillstreakActivateAnim('ATTACK_DRONE');

    setKillstreakNotification('[DRON] WSPARCIE POWIETRZNE', 'DRON BOJOWY AKTYWNY PRZEZ 25S', def.accent || '#10b981', 3.5, 'ATTACK_DRONE');
    return true;
  }

  // Obsługa nagrody: JUGGERNAUT (Pancerz Juggernaut + M134 Minigun)
  if (streakId === 'JUGGERNAUT') {
    killstreakState.availableStreaks.splice(idx, 1);
    activateJuggernautMode(player);
    triggerKillstreakActivateAnim('JUGGERNAUT');

    setKillstreakNotification('[KOLOS] PANCERZ JUGGERNAUT', 'OSOBNE 250 HP PANCERZA + M134 MINIGUN!', def.accent || '#eab308', 4.5, 'JUGGERNAUT');
    triggerCombatFeedBanner('KILL', '[KOLOS] WYPOSAŻONO PANCERZ JUGGERNAUT (250 HP PANCERZA + M134 MINIGUN)!');
    if (typeof window !== 'undefined' && typeof window.sendKillstreakEvent === 'function') {
      window.sendKillstreakEvent({ subType: 'JUGGERNAUT' }, player);
    }
    return true;
  }

  // W przypadku kolejnych nagród w trakcie wdrażania informujemy gracza bez utraty slotu
  killstreakState.recentNotification = {
    title: `${def.tag} ${def.name.toUpperCase()}`,
    text: 'SYSTEM BOJOWY W TRAKCIE KALIBRACJI',
    color: '#facc15'
  };
  killstreakState.notificationTimer = 2.5;
  return false;
}

/**
 * Aktywuje pierwszy dostępny killstreak z kolejki (np. po wciśnięciu [4] lub kliknięciu widgetu)
 */
export function activateNextAvailableStreak() {
  if (!killstreakState.availableStreaks || killstreakState.availableStreaks.length === 0) {
    return false;
  }
  const nextId = killstreakState.availableStreaks[0];
  return activateKillstreak(nextId);
}

/**
 * Sprawdza czy dany killstreak jest aktualnie aktywny w świecie gry
 */
export function isKillstreakActive(id) {
  if (!id || !killstreakState.activeStreaks) return false;
  return killstreakState.activeStreaks.some(s => s.id === id && s.timeRemaining > 0);
}

/**
 * Pobiera pozostały czas trwania aktywnego killstreaka
 */
export function getKillstreakTimeRemaining(id) {
  if (!id || !killstreakState.activeStreaks) return 0;
  const found = killstreakState.activeStreaks.find(s => s.id === id);
  return found ? Math.max(0, found.timeRemaining) : 0;
}

/**
 * Pętla aktualizacji logiki killstreaków w każdej klatce gry
 * @param {number} dt - krok czasu w sekundach
 */
  // Aktualizacja skrzyń zrzutowych, flar taktycznych, nalotów artyleryjskich i dronów bojowych
export function updateKillstreaks(dt = (1 / 60), playerOverride = null, combatantsOverride = null) {
  const safeDt = (typeof dt === 'number' && dt > 0 && dt < 1) ? dt : (1 / 60);

  // Aktualizacja animacji radaru UAV
  killstreakState.uavScanPhase += safeDt * 3.0;
  if (killstreakState.uavScanPhase > Math.PI * 2) {
    killstreakState.uavScanPhase -= Math.PI * 2;
  }

  // Odliczanie aktywnego powiadomienia
  if (killstreakState.notificationTimer > 0) {
    killstreakState.notificationTimer = Math.max(0, killstreakState.notificationTimer - safeDt);
    if (killstreakState.notificationTimer === 0) {
      killstreakState.recentNotification = null;
    }
  }

  // Aktualizacja mikro-animacji HUD (pop, flash, shimmer, smoothProgress, banner ease-out)
  if (killstreakState.uiAnim) {
    const anim = killstreakState.uiAnim;
    if (anim.killBump > 0) anim.killBump = Math.max(0, anim.killBump - safeDt * 3.8);
    if (anim.unlockPop > 0) anim.unlockPop = Math.max(0, anim.unlockPop - safeDt * 2.2);
    if (anim.activateFlash > 0) anim.activateFlash = Math.max(0, anim.activateFlash - safeDt * 3.2);
    if (anim.shimmerPos < 1.45) anim.shimmerPos += safeDt * 2.4;
    if (killstreakState.notificationTimer > 0 && anim.notifEnter < 1) {
      anim.notifEnter = Math.min(1, anim.notifEnter + safeDt * 5.8);
    }
    const equippedCount = getEquippedKillstreakDefs().length;
    const nextGoal = getNextKillstreakGoal(killstreakState.currentStreak || 0);
    let targetProg = 0;
    if (equippedCount > 0) {
      targetProg = nextGoal
        ? Math.max(0, Math.min(1, (killstreakState.currentStreak || 0) / nextGoal.killsRequired))
        : 1.0;
    }
    anim.smoothProgress += (targetProg - anim.smoothProgress) * Math.min(1, safeDt * 12);
  }

  // Odliczanie czasu trwania aktywnych nagród
  for (let i = killstreakState.activeStreaks.length - 1; i >= 0; i--) {
    const streak = killstreakState.activeStreaks[i];
    streak.timeRemaining -= safeDt;

    if (streak.timeRemaining <= 0) {
      // Wygaśnięcie nagrody
      killstreakState.activeStreaks.splice(i, 1);
      setKillstreakNotification(`${streak.tag} WYGASŁ`, 'WSPARCIE TAKTYCZNE ZAKOŃCZONE', '#94a3b8', 2.0, streak.id);
    }
  }

  const activePlayer = playerOverride || player;
  const combatantsList = Array.isArray(combatantsOverride)
    ? combatantsOverride
    : (activePlayer ? [activePlayer] : []);

  updateTacticalFlares(safeDt, activePlayer);
  updateDroneTransports(safeDt);
  updateCarePackages(safeDt, activePlayer, combatantsList);
  updateMortarStrikes(safeDt, combatantsList);
  updateAttackDrones(safeDt, combatantsList);
  updateSentryGuns(safeDt, combatantsList);
}
