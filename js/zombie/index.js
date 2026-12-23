// =========================================================================
// ZOMBIE/INDEX.JS - GŁÓWNY PUNKT WEJŚCIA MODUŁU TRYBU ZOMBIE
// Eksportuje API dla pętli gry, obsługi śmierci, zrzutów i interfejsu UI.
// =========================================================================

import {
  zombieState,
  ZOMBIE_CONFIG,
  isZombieModeActive,
  setZombieModeActive,
  resetZombieState,
  createZombieInstance,
  registerCorpseForReanimation
} from './state.js';

import {
  updateZombieSystem as updateZombieSystemLogic,
  getActiveZombies,
  onCharacterRespawnCorpse,
  cureInfection
} from './logic.js';
import { updatePlayerFeedback } from '../player/feedback.js';

import {
  drawZombieSystem,
  drawZombieHUD
} from './renderer.js';

import {
  serializeZombiesState,
  sendZombiesState,
  applyRemoteZombiesState,
  applyRemoteZombieDamage
} from './network.js';

export {
  zombieState,
  ZOMBIE_CONFIG,
  isZombieModeActive,
  setZombieModeActive,
  resetZombieState,
  createZombieInstance,
  registerCorpseForReanimation
};

export function updateZombieSystem(dt, player, bots = [], groundY = 800) {
  updateZombieSystemLogic(dt, player, bots, groundY);
  for (let i = 0; i < zombieState.zombies.length; i++) {
    const z = zombieState.zombies[i];
    if (!z) continue;
    if (z.isDead) {
      z.hitFlash = 0;
      z.hitFlashJustTriggered = false;
    } else {
      updatePlayerFeedback(z);
    }
  }
}

export {
  getActiveZombies,
  onCharacterRespawnCorpse,
  cureInfection
};

export {
  drawZombieSystem,
  drawZombieHUD,
  serializeZombiesState,
  sendZombiesState,
  applyRemoteZombiesState,
  applyRemoteZombieDamage
};

// Synchroniczna ekspozycja globalna dla systemów walki wręcz i konsoli deweloperskiej
if (typeof window !== 'undefined') {
  window.getActiveZombies = getActiveZombies;
  window.cureInfection = cureInfection;
  window.isZombieModeActive = isZombieModeActive;
  window.setZombieModeActive = setZombieModeActive;
  window.zombieState = zombieState;
  window.sendZombiesState = sendZombiesState;
  window.serializeZombiesState = serializeZombiesState;
}
