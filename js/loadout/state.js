// =========================================================================
// LOADOUT/STATE.JS - KONFIGURACJA EKWIPUNKU I KIESZENI BOJOWYCH
// =========================================================================

import { WEAPONS, cancelReload } from '../weapons/transform.js';
import { resetLocalThrowableArmedMode } from '../killstreaks/arenaSpecialBridge.js';

export const STORAGE_KEY_LOADOUT = 'keep_it_high_loadout';

export function getDefaultLoadout() {
  return {
    pocket1: {
      // Slot 1: Broń Główna (Primary: AK47, SHOTGUN, SNIPER)
      // Slot 2: Broń Dodatkowa (Secondary: GLOCK, REVOLVER, SAWED_OFF)
      // Slot 3: Broń Biała (Melee: KNIFE, MACHETE, AXE)
      slots: ['AK47', 'GLOCK', 'KNIFE'],
      activeSlotIndex: 0
    },
    pocket2: {
      // Broń Miotana (Throwables)
      throwables: ['GRENADE'],
      activeThrowableIndex: 0
    },
    previousSlotIndex: 1
  };
}

export var DEFAULT_LOADOUT = getDefaultLoadout();

/**
 * Bezpieczny odczyt zapisanego zestawu uzbrojenia z localStorage
 */
export function getStoredLoadout() {
  const fallback = getDefaultLoadout();
  if (typeof window === 'undefined' || !window.localStorage) {
    return fallback;
  }
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY_LOADOUT);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw);
    const rawSlots = Array.isArray(parsed?.pocket1?.slots) ? parsed.pocket1.slots : fallback.pocket1.slots;
    
    // Ścisła walidacja ról bojowych slotów:
    const validSlot0 = ['AK47', 'SHOTGUN', 'SNIPER', 'FLAMETHROWER', 'MINIGUN'];
    const validSlot1 = ['GLOCK', 'REVOLVER', 'SAWED_OFF', 'RPG7'];
    const validSlot2 = ['KNIFE', 'MACHETE', 'AXE'];

    const s0 = validSlot0.includes(rawSlots[0]) ? rawSlots[0] : 'AK47';
    const s1 = validSlot1.includes(rawSlots[1]) ? rawSlots[1] : 'GLOCK';
    const s2 = validSlot2.includes(rawSlots[2]) ? rawSlots[2] : 'KNIFE';

    const validatedSlots = [s0, s1, s2];

    return {
      pocket1: {
        slots: validatedSlots,
        activeSlotIndex: Math.max(0, Math.min(validatedSlots.length - 1, Number(parsed?.pocket1?.activeSlotIndex) || 0))
      },
      pocket2: {
        throwables: Array.isArray(parsed?.pocket2?.throwables) && parsed.pocket2.throwables.length > 0
          ? parsed.pocket2.throwables.map(t => (t === 'MOLOTOV' ? 'MOLOTOV' : 'GRENADE'))
          : ['GRENADE'],
        activeThrowableIndex: 0
      },
      previousSlotIndex: 1
    };
  } catch (_) {
    return fallback;
  }
}

/**
 * Zapis konfiguracji uzbrojenia do localStorage
 */
export function saveStoredLoadout(loadout) {
  if (typeof window === 'undefined' || !window.localStorage || !loadout) return;
  try {
    const fallback = getDefaultLoadout();
    window.localStorage.setItem(STORAGE_KEY_LOADOUT, JSON.stringify({
      pocket1: {
        slots: loadout.pocket1?.slots || fallback.pocket1.slots,
        activeSlotIndex: loadout.pocket1?.activeSlotIndex || 0
      },
      pocket2: {
        throwables: loadout.pocket2?.throwables || fallback.pocket2.throwables,
        activeThrowableIndex: loadout.pocket2?.activeThrowableIndex || 0
      }
    }));
  } catch (_) {}
}

/**
 * Inicjalizacja loadoutu dla postaci gracza
 */
export function initPlayerLoadout(p) {
  if (!p) return;
  const stored = getStoredLoadout();
  p.armoryLoadout = JSON.parse(JSON.stringify(stored));
  p.loadout = JSON.parse(JSON.stringify(stored));
  const curSlotId = p.loadout.pocket1.slots[p.loadout.pocket1.activeSlotIndex] || 'AK47';
  if (WEAPONS && WEAPONS[curSlotId]) {
    p.currentWeapon = WEAPONS[curSlotId];
  }
}

export const VALID_LOADOUT_CLASSES = ['STRIKER'];
export const VALID_LOADOUT_GENDERS = ['male', 'female'];
export const VALID_SLOT0_WEAPONS = ['AK47', 'SHOTGUN', 'SNIPER', 'FLAMETHROWER', 'MINIGUN'];
export const VALID_SLOT1_WEAPONS = ['GLOCK', 'REVOLVER', 'SAWED_OFF', 'RPG7'];
export const VALID_SLOT2_WEAPONS = ['KNIFE', 'MACHETE', 'AXE'];
export const VALID_THROWABLES = ['GRENADE', 'MOLOTOV'];
export const THROWABLE_WEAPON_IDS = Object.freeze([
  'GRENADE',
  'MOLOTOV',
  'C4',
  'DYNAMITE',
  'SHURIKEN',
  'THROWING_KNIFE',
  'AXE'
]);

/**
 * Sprawdza, czy przekazana bron lub jej identyfikator nalezy do broni miotanych.
 */
export function isThrowableWeapon(weaponOrId) {
  if (!weaponOrId) return false;
  if (typeof weaponOrId === 'string') {
    return THROWABLE_WEAPON_IDS.includes(weaponOrId.toUpperCase());
  }
  const id = String(weaponOrId.id || '').toUpperCase();
  if (THROWABLE_WEAPON_IDS.includes(id)) return true;
  return Boolean(
    weaponOrId.isThrowable ||
    weaponOrId.canThrow ||
    weaponOrId.category === 'THROWABLE' ||
    weaponOrId.type === 'TACTICAL'
  );
}

/**
 * Sprawdza, czy postac aktualnie trzyma, celuje lub rzuca dowolna bronia miotana.
 */
export function isEntityUsingThrowable(p, rightStickObj = null) {
  if (!p) return false;
  if (isThrowableWeapon(p.currentWeapon)) return true;
  if (p.throwAnim && p.throwAnim.active) return true;
  if (p.throwMode || p.holdingFlareType || p.axeThrown) return true;
  const rs = rightStickObj || ((typeof window !== 'undefined' && window.player === p) ? window.rightStick : null);
  return Boolean(rs && rs.armedMode === 'GRENADE');
}

// Ujednolicony profil bazowy: kazdy stary classId (RAPTOR/ENFORCER/AERO...) migruje do 'STRIKER'.
export function normalizeLoadoutClassId() {
  return 'STRIKER';
}

export function normalizeLoadoutGender(rawGender) {
  return String(rawGender || '').trim().toLowerCase() === 'female' ? 'female' : 'male';
}

export function normalizeLoadoutSlots(rawSlots = [], fallbackSlots = ['AK47', 'GLOCK', 'KNIFE']) {
  const s0 = VALID_SLOT0_WEAPONS.includes(rawSlots[0]) ? rawSlots[0] : (VALID_SLOT0_WEAPONS.includes(fallbackSlots[0]) ? fallbackSlots[0] : 'AK47');
  const s1 = VALID_SLOT1_WEAPONS.includes(rawSlots[1]) ? rawSlots[1] : (VALID_SLOT1_WEAPONS.includes(fallbackSlots[1]) ? fallbackSlots[1] : 'GLOCK');
  const s2 = VALID_SLOT2_WEAPONS.includes(rawSlots[2]) ? rawSlots[2] : (VALID_SLOT2_WEAPONS.includes(fallbackSlots[2]) ? fallbackSlots[2] : 'KNIFE');
  return [s0, s1, s2];
}

export function normalizeThrowableId(rawId) {
  return rawId === 'MOLOTOV' ? 'MOLOTOV' : 'GRENADE';
}

/**
 * Zwraca kompletny, zwalidowany opis zestawu oczekujacego na nastepny respawn.
 */
export function createPendingLoadoutSpec(p, partial = {}) {
  const stored = getStoredLoadout();
  const prevPending = p?.pendingMatchLoadout || null;
  const baseClassId = normalizeLoadoutClassId(
    partial.classId || prevPending?.classId || p?.currentClass?.id || p?.selectedClass || 'STRIKER'
  );
  const gender = normalizeLoadoutGender(partial.gender ?? prevPending?.gender ?? p?.gender);
  const baseSlots = normalizeLoadoutSlots(
    prevPending?.slots || p?.armoryLoadout?.pocket1?.slots || p?.loadout?.pocket1?.slots || stored.pocket1.slots,
    stored.pocket1.slots
  );
  const rawInputSlots = Array.isArray(partial.slots)
    ? partial.slots
    : [
        partial.slot0 ?? partial.primaryWeaponId ?? baseSlots[0],
        partial.slot1 ?? partial.secondaryWeaponId ?? baseSlots[1],
        partial.slot2 ?? partial.meleeWeaponId ?? baseSlots[2]
      ];
  const slots = normalizeLoadoutSlots(rawInputSlots, baseSlots);
  const baseThrow = prevPending?.throwableId || p?.armoryLoadout?.pocket2?.throwables?.[0] || p?.loadout?.pocket2?.throwables?.[0] || stored.pocket2?.throwables?.[0] || 'GRENADE';
  const throwableId = normalizeThrowableId(partial.throwableId ?? partial.throwable ?? baseThrow);

  return {
    classId: baseClassId,
    gender,
    slots,
    throwableId,
    updatedAt: Date.now()
  };
}

/**
 * Zapisuje nowy wybor klasy i/lub uzbrojenia jako zestaw oczekujacy do zastosowania po nastepnym respawnie.
 * NIE modyfikuje zywej postaci (klasy, HP, hitboxa ani broni w rece).
 */
export function setPendingMatchLoadout(p, partial = {}) {
  if (!p) return null;
  const spec = createPendingLoadoutSpec(p, partial);
  p.pendingMatchLoadout = spec;

  // Aktualizujemy zestaw Zbrojowni oraz localStorage pod przyszly respawn, nie zmieniajac aktywnego p.loadout / p.currentWeapon
  const armoryPayload = {
    pocket1: {
      slots: [...spec.slots],
      activeSlotIndex: 0
    },
    pocket2: {
      throwables: [spec.throwableId],
      activeThrowableIndex: 0
    },
    previousSlotIndex: 1
  };
  p.armoryLoadout = armoryPayload;
  saveStoredLoadout(armoryPayload);
  return spec;
}

export function getPendingMatchLoadout(p) {
  return p?.pendingMatchLoadout || null;
}

export function clearPendingMatchLoadout(p) {
  if (p) p.pendingMatchLoadout = null;
}

/**
 * Przywraca poczatkowe uzbrojenie wybrane w zbrojowni (wywolywane po smierci / respawnie)
 */
export function restorePlayerArmoryLoadout(p) {
  if (!p) return;
  const armory = p.armoryLoadout || (Array.isArray(p.loadout?.pocket1?.slots) && p.loadout.pocket1.slots.length > 0 ? p.loadout : getStoredLoadout());
  if (!armory) return;

  if (!p.loadout) {
    p.loadout = getDefaultLoadout();
  }

  // 1. Przywrocenie poczatkowych slotow broni ze zbrojowni
  if (Array.isArray(armory.pocket1?.slots)) {
    p.loadout.pocket1.slots = [...armory.pocket1.slots];
  }

  // 2. Przywrocenie wyposazenia kieszeni 2 (miotana)
  if (Array.isArray(armory.pocket2?.throwables)) {
    p.loadout.pocket2.throwables = [...armory.pocket2.throwables];
  }

  // 3. Po smierci gracz odradza sie z bronia glowna ze zbrojowni (slot 0)
  p.loadout.pocket1.activeSlotIndex = 0;
  p.loadout.previousSlotIndex = 1;

  // 4. Natychmiastowe wyposazenie w dlonie broni glownej ze zbrojowni
  const initialWepId = p.loadout.pocket1.slots[0] || 'AK47';
  const initialWeapon = WEAPONS[initialWepId] || WEAPONS.AK47;

  cancelReload(p, p.currentWeapon);
  p.currentWeapon = initialWeapon;
  p._previousFirearm = initialWeapon;
  p.isHolstered = false;
  p.isReloading = false;
  p.reloadTimer = 0;
  p.shootTimer = 0;
  p.isAiming = false;
  p.isShooting = false;
  p.throwMode = false;
  p.axeThrown = false;
  p.holdingFlareType = null;
  p._flareFromDev = false;
  p._flareThrowBlockFrames = 0;

  // 5. Pelne anulowanie trwajacej animacji / celowania / gotowania rzutu
  if (p.throwAnim && typeof p.throwAnim === 'object') {
    p.throwAnim.active = false;
    p.throwAnim.aiming = false;
    p.throwAnim.phase = 'IDLE';
    p.throwAnim.timer = 0;
    p.throwAnim.cookTimer = 0;
    p.throwAnim.spawned = false;
    p.throwAnim.throwType = null;
  }

  // 6. Przywrocenie prawego drazka mobilnego na tryb broni palnej (HUD + sterowanie)
  if (!p.isBot && !p.isRemote) {
    resetLocalThrowableArmedMode(p);
  }
}

/**
 * Aplikuje oczekujacy zestaw klasy i uzbrojenia w momencie respawnu gracza.
 * Gdy brak pendingMatchLoadout, przywraca biezace uzbrojenie ze zbrojowni.
 */
export function applyPendingMatchLoadoutOnRespawn(p, hooks = {}) {
  if (!p) return false;
  const pending = p.pendingMatchLoadout;
  if (!pending) {
    restorePlayerArmoryLoadout(p);
    return false;
  }

  const classId = normalizeLoadoutClassId(pending.classId);
  p.gender = normalizeLoadoutGender(pending.gender ?? p.gender);
  const slots = normalizeLoadoutSlots(pending.slots);
  const throwableId = normalizeThrowableId(pending.throwableId);

  const armoryPayload = {
    pocket1: {
      slots: [...slots],
      activeSlotIndex: 0
    },
    pocket2: {
      throwables: [throwableId],
      activeThrowableIndex: 0
    },
    previousSlotIndex: 1
  };
  p.armoryLoadout = armoryPayload;
  saveStoredLoadout(armoryPayload);

  const setClassFn = typeof hooks.setPlayerClass === 'function'
    ? hooks.setPlayerClass
    : ((typeof window !== 'undefined' && typeof window.setPlayerClass === 'function') ? window.setPlayerClass : null);

  if (setClassFn) {
    setClassFn(classId, p);
  }
  if (typeof hooks.applyAppearanceForClass === 'function') {
    hooks.applyAppearanceForClass(classId, p);
  }

  p.isCrouching = false;
  p.isProne = false;
  p.state = 'STAND';
  p.hitboxHeight = p.h || 70;
  p.maxHp = p.currentClass?.stats?.maxHp || p.currentClass?.stats?.hp || p.maxHp || 100;
  p.hp = p.maxHp;

  restorePlayerArmoryLoadout(p);
  p.pendingMatchLoadout = null;

  const syncNetFn = typeof hooks.sendPlayerState === 'function'
    ? hooks.sendPlayerState
    : ((typeof window !== 'undefined' && typeof window.sendPlayerState === 'function') ? window.sendPlayerState : null);
  if (syncNetFn) {
    try { syncNetFn(p); } catch (_) {}
  }

  return true;
}
