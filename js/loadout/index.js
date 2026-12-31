// =========================================================================
// LOADOUT/INDEX.JS - GŁÓWNY PUNKT WEJŚCIA MODUŁU EKWIPUNKU
// =========================================================================

export {
  DEFAULT_LOADOUT,
  STORAGE_KEY_LOADOUT,
  VALID_LOADOUT_CLASSES,
  VALID_SLOT0_WEAPONS,
  VALID_SLOT1_WEAPONS,
  VALID_SLOT2_WEAPONS,
  VALID_THROWABLES,
  THROWABLE_WEAPON_IDS,
  isThrowableWeapon,
  isEntityUsingThrowable,
  normalizeLoadoutClassId,
  normalizeLoadoutGender,
  VALID_LOADOUT_GENDERS,
  normalizeLoadoutSlots,
  normalizeThrowableId,
  createPendingLoadoutSpec,
  setPendingMatchLoadout,
  getPendingMatchLoadout,
  clearPendingMatchLoadout,
  applyPendingMatchLoadoutOnRespawn,
  getDefaultLoadout,
  getStoredLoadout,
  saveStoredLoadout,
  initPlayerLoadout,
  restorePlayerArmoryLoadout
} from './state.js';

export {
  equipPocket1Slot,
  cyclePocket1,
  quickSwitchPocket1,
  cyclePocket2
} from './logic.js';

export {
  ARMORY_CATALOG,
  initArmoryUI,
  openArmory,
  closeArmory,
  openSlotPicker,
  closeSlotPicker,
  renderArmoryUI,
  getCatalogWeapon,
  equipArmoryWeapon,
  bindQuickTap
} from './armoryUI.js';

export {
  drawWeaponPreview
} from './weaponPreviews.js';
