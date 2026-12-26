// =============================================================================
// SERVER/GAMEMODES.JS - AKTYWNE TRYBY GRY PO STRONIE SERWERA
// Modul lisciowy (0 importow). Tryb ZOMBIE jest odlozony: zadanie 'zombie'
// (lub flaga zombieMode) bezpiecznie spada do 'tdm'.
// =============================================================================

export const ACTIVE_GAME_MODES = Object.freeze(['tdm', 'ffa', 'ctf']);

/**
 * Normalizuje tryb gry do aktywnej postaci kanonicznej: 'tdm' | 'ffa' | 'ctf'.
 */
export function normalizeGameMode(rawMode) {
  const m = String(rawMode || '').trim().toLowerCase();
  return ACTIVE_GAME_MODES.includes(m) ? m : 'tdm';
}
