// =========================================================================
// GAMEMODES.JS - CENTRALNA LISTA AKTYWNYCH TRYBOW GRY
// Modul lisciowy (0 importow). Tryb ZOMBIE jest odlozony (js/zombie/ zachowany
// jako baza pod przyszly scenariusz) - kazde zadanie ZOMBIE spada do TDM.
// =========================================================================

export const ACTIVE_GAME_MODES = Object.freeze(['TDM', 'FFA', 'CTF']);
export const DEFAULT_GAME_MODE = 'TDM';

/**
 * Zamienia dowolny zapis trybu (np. 'zombie', 'ffa', 'CTF', null) na aktywny tryb
 * w kanonicznej postaci wielkimi literami ('TDM' | 'FFA' | 'CTF'). Nieznane i archiwalne -> 'TDM'.
 */
export function normalizeActiveGameMode(raw) {
  const key = String(raw || '').trim().toUpperCase();
  return ACTIVE_GAME_MODES.includes(key) ? key : DEFAULT_GAME_MODE;
}

export function isActiveGameMode(raw) {
  return ACTIVE_GAME_MODES.includes(String(raw || '').trim().toUpperCase());
}
