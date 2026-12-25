// =============================================================================
// JS/CALLOUTS/INDEX.JS - PUNKT WEJŚCIA MODUŁU DYMKÓW MEDALI BOJOWYCH
// =============================================================================

export { CALLOUT_CONFIG, calloutState } from './state.js';
export {
  initCallouts,
  resetCalloutMatchState,
  clearPendingCallouts,
  onPlayerDeathCallout,
  registerCalloutKill,
  updateCallouts
} from './logic.js';
export { drawCallouts, resolveCalloutScreenPositions } from './renderer.js';
