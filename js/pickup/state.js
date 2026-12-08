// =========================================================================
// PICKUP/STATE.JS - STAN SYSTEMU PODNOSZENIA BRONI I INTERAKCJI ZE ŚWIATEM
// Standard: Zero emojis, modularyzacja ES, strict DAG
// =========================================================================

export const pickupState = {
  droppedWeapons: [],
  maxDroppedWeapons: 16
};

export const pickupPromptState = {
  currentInteractable: null,
  isHoldingTouch: false,
  activeTouchId: null,
  isHoldingMouse: false,
  touchButtonBounds: {
    x: 0,
    y: 0,
    w: 104,
    h: 28,
    r: 21,
    hitR: 38,
    hitHalfW: 64,
    hitHalfH: 26,
    active: false
  },
  rightStickProgress: {
    active: false,
    progress: 0.0,
    type: null,
    flashTimer: 0.0,
    flashType: null
  },
  promptAlpha: 0.0
};

/**
 * Resetuje stan podnoszenia przedmiotow (np. przy zmianie areny lub restarcie meczu)
 */
export function resetPickupState() {
  pickupState.droppedWeapons.length = 0;
  pickupPromptState.currentInteractable = null;
  pickupPromptState.isHoldingTouch = false;
  pickupPromptState.activeTouchId = null;
  pickupPromptState.isHoldingMouse = false;
  pickupPromptState.touchButtonBounds.active = false;
  pickupPromptState.rightStickProgress.active = false;
  pickupPromptState.rightStickProgress.progress = 0.0;
  pickupPromptState.rightStickProgress.type = null;
  pickupPromptState.rightStickProgress.flashTimer = 0.0;
  pickupPromptState.rightStickProgress.flashType = null;
  pickupPromptState.promptAlpha = 0.0;
}
