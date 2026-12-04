// =============================================================================
// JS/UI/SCREENROUTER.JS - Przełączanie ekranów UI, menu główne, pauza i zbrojownia
// =============================================================================

import { isTouchDevice } from '../config.js';
import { playUiClick, playUiHover, playUiPause, playUiResume } from '../audio/index.js';
import { syncDevPanelPosition } from '../dev/devPanel.js';
import { syncCopyButtonVisibility } from '../dev/mobilePerfMonitor.js';
import { updateMenuRankDisplay, closeRanksModal } from './ranksUI.js';
import { saveSettings, applySettings, syncFormControls } from './settingsUI.js';
import { syncBriefingUI, selectBriefingOperator, updateMainMenuOperatorPreview } from './briefingUI.js';
import { initLobbyHub, syncLobbyHubUI, openLobbyTab, restoreEmbeddedModalsIfNeeded } from './lobbyHub.js';
import { ensureLobbyServerProbe, stopLobbyPingProbe } from '../networkWebSocket.js';
import { isNetworkActive } from '../network/state.js';
import { initAllCreatorTiles } from './creatorTiles.js';
import { openCreatorClassEditor, stopCreatorPreview } from './creatorUI.js';

export function syncUI(ui, gameState) {
  const menuEl = document.getElementById('main-menu-overlay');
  const settingsEl = document.getElementById('settings-overlay');
  const creatorEl = document.getElementById('creator-overlay');
  const armoryEl = document.getElementById('armory-overlay');
  const pauseEl = document.getElementById('pause-overlay');
  const hudPauseBtn = document.getElementById('hud-pause-btn');
  const devPanel = document.getElementById('dev-panel-container');
  const gameContainer = document.getElementById('game-container');
  const canvasEl = document.getElementById('game');
  const overlayContainer = document.getElementById('ui-overlay-container');

  const isLiveMatchPause = (typeof window !== 'undefined' && window.GAME_STATE && (window.GAME_STATE.previous === 'PAUSED' || window.GAME_STATE.previous === 'PLAYING'));
  const isMenuMode = (gameState !== 'PLAYING' && gameState !== 'PAUSED' && !(isLiveMatchPause && (gameState === 'SETTINGS' || gameState === 'ARMORY')));
  if (overlayContainer) {
    overlayContainer.classList.toggle('menu-backdrop', isMenuMode);
  }

  // Ukryj domyślnie wszystkie ekrany UI
  if (menuEl) menuEl.style.display = 'none';
  if (settingsEl) settingsEl.style.display = 'none';
  if (creatorEl) creatorEl.style.display = 'none';
  if (armoryEl) armoryEl.style.display = 'none';
  if (pauseEl) pauseEl.style.display = 'none';
  const arenaSelectEl = document.getElementById('screen-arena-select');
  if (arenaSelectEl && gameState !== 'ARENA_SELECT') {
    arenaSelectEl.classList.add('hidden');
  }
  if (menuEl && gameState !== 'ARENA_SELECT') {
    menuEl.classList.remove('in-arena-select');
  }
  if (gameState !== 'ARENA_SELECT') {
    restoreEmbeddedModalsIfNeeded();
  }
  if (gameState === 'PLAYING') closeRanksModal();
  stopCreatorPreview(ui);
  if (typeof syncCopyButtonVisibility === 'function') {
    syncCopyButtonVisibility(gameState);
  }

  const isCursorActive = (gameState !== 'PLAYING');

  if (gameContainer) {
    if (isCursorActive) gameContainer.classList.add('cursor-visible');
    else gameContainer.classList.remove('cursor-visible');
  }
  if (canvasEl) {
    canvasEl.style.cursor = isCursorActive ? 'default' : 'none';
  }

  switch (gameState) {
    case 'MENU':
      updateMenuRankDisplay();
      if (menuEl) {
        menuEl.style.display = 'flex';
        menuEl.classList.remove('in-arena-select');
      }
      if (hudPauseBtn) hudPauseBtn.style.display = 'none';
      if (devPanel) devPanel.style.display = 'none';
      {
        const menuMainView = document.getElementById('menu-main-view');
        const arenaSelectNode = document.getElementById('screen-arena-select');
        if (menuMainView) menuMainView.style.display = 'block';
        if (arenaSelectNode) arenaSelectNode.classList.add('hidden');
      }
      break;

    case 'ARENA_SELECT':
      if (menuEl) {
        menuEl.style.display = 'flex';
        menuEl.classList.add('in-arena-select');
      }
      if (hudPauseBtn) hudPauseBtn.style.display = 'none';
      if (devPanel) devPanel.style.display = 'none';
      {
        const menuMainView = document.getElementById('menu-main-view');
        const arenaSelectNode = document.getElementById('screen-arena-select');
        if (menuMainView) menuMainView.style.display = 'none';
        if (arenaSelectNode) arenaSelectNode.classList.remove('hidden');
        syncLobbyHubUI(ui);
        ensureLobbyServerProbe();
      }
      break;

    case 'CLASS_SELECT':
      if (hudPauseBtn) hudPauseBtn.style.display = 'none';
      if (devPanel) devPanel.style.display = 'none';
      break;

    case 'PLAYING':
      if (!isNetworkActive()) {
        stopLobbyPingProbe({ preservePingState: false });
      }
      if (hudPauseBtn) {
        const isTouch = (typeof window !== 'undefined' && typeof window.isTouchDevice === 'boolean')
          ? window.isTouchDevice
          : !!isTouchDevice;
        hudPauseBtn.style.display = isTouch ? 'flex' : 'none';
      }
      if (devPanel) devPanel.style.display = 'flex';
      if (typeof syncDevPanelPosition === 'function') syncDevPanelPosition();
      break;

    case 'SETTINGS':
      if (settingsEl) settingsEl.style.display = 'flex';
      if (hudPauseBtn) hudPauseBtn.style.display = 'none';
      syncFormControls(ui);
      break;

    case 'CREATOR':
      if (creatorEl) creatorEl.style.display = 'flex';
      if (hudPauseBtn) hudPauseBtn.style.display = 'none';
      initAllCreatorTiles(ui);
      openCreatorClassEditor(ui, ui.activeCreatorClass || 'RAPTOR');
      break;

    case 'ARMORY':
      if (armoryEl) armoryEl.style.display = 'flex';
      if (hudPauseBtn) hudPauseBtn.style.display = 'none';
      break;

    case 'PAUSED':
      updateMenuRankDisplay();
      if (pauseEl) pauseEl.style.display = 'flex';
      if (hudPauseBtn) hudPauseBtn.style.display = 'none';
      if (devPanel) devPanel.style.display = 'flex';

      {
        const matchInfoEl = document.getElementById('pause-match-info');
        if (matchInfoEl && ui.callbacks && typeof ui.callbacks.getMatchInfo === 'function') {
          matchInfoEl.textContent = ui.callbacks.getMatchInfo();
        }
      }
      break;
  }
}

/**
 * Podpina zdarzenia DOM menu głównego, przycisku pauzy HUD, okna pauzy i zbrojowni.
 */
export function bindMenuAndPauseDOM(ui) {
  const bindCallbackBtn = (elId, cbName, soundFn = playUiClick) => {
    const btn = document.getElementById(elId);
    if (!btn) return;
    btn.addEventListener('mouseenter', () => playUiHover());
    btn.addEventListener('click', () => {
      soundFn();
      if (ui.callbacks && typeof ui.callbacks[cbName] === 'function') {
        ui.callbacks[cbName]();
      }
    });
  };

  // Menu główne
  bindCallbackBtn('menu-btn-play', 'onStartGame');

  const menuArmoryBtn = document.getElementById('menu-btn-armory');
  if (menuArmoryBtn) {
    menuArmoryBtn.addEventListener('mouseenter', () => playUiHover());
    menuArmoryBtn.addEventListener('click', () => {
      playUiClick();
      if (typeof window !== 'undefined' && typeof window.setGameState === 'function') {
        window.setGameState('ARENA_SELECT');
        openLobbyTab('armory');
      } else if (ui.callbacks && typeof ui.callbacks.onOpenArmory === 'function') {
        ui.callbacks.onOpenArmory();
      }
    });
  }

  const menuCreatorBtn = document.getElementById('menu-btn-creator');
  if (menuCreatorBtn) {
    menuCreatorBtn.addEventListener('mouseenter', () => playUiHover());
    menuCreatorBtn.addEventListener('click', () => {
      playUiClick();
      if (typeof window !== 'undefined' && typeof window.setGameState === 'function') {
        window.setGameState('ARENA_SELECT');
        openLobbyTab('creator');
      } else if (ui.callbacks && typeof ui.callbacks.onOpenCreator === 'function') {
        ui.callbacks.onOpenCreator();
      }
    });
  }

  bindCallbackBtn('menu-btn-settings', 'onOpenSettings');

  const multiBtn = document.getElementById('menu-btn-multi');
  if (multiBtn) {
    multiBtn.addEventListener('mouseenter', () => playUiHover());
    multiBtn.addEventListener('click', () => {
      playUiClick();
      const mpModal = document.getElementById('mp-modal');
      if (mpModal) mpModal.classList.remove('mp-modal-hidden');
    });
  }

  const quickMuteBtn = document.getElementById('menu-quick-mute-btn');
  if (quickMuteBtn) {
    quickMuteBtn.addEventListener('click', () => {
      playUiClick();
      ui.settings.muteAll = !ui.settings.muteAll;
      saveSettings(ui);
      applySettings(ui);
    });
  }

  document.querySelectorAll('#menu-op-quick-selector .menu-op-pill-btn').forEach(btn => {
    btn.addEventListener('mouseenter', () => playUiHover());
    btn.addEventListener('click', () => {
      playUiClick();
      const op = btn.dataset.menuOp;
      if (op) {
        selectBriefingOperator(ui, op);
        updateMainMenuOperatorPreview(ui);
      }
    });
  });

  // HUD & Menu pauzy
  bindCallbackBtn('hud-pause-btn', 'onPause', playUiPause);
  bindCallbackBtn('pause-btn-resume', 'onResume', playUiResume);

  const pauseOverlay = document.getElementById('pause-overlay');
  if (pauseOverlay) {
    pauseOverlay.addEventListener('click', (e) => {
      if (e.target === pauseOverlay) {
        playUiResume();
        if (ui.callbacks && typeof ui.callbacks.onResume === 'function') {
          ui.callbacks.onResume();
        }
      }
    });
  }

  bindCallbackBtn('pause-btn-armory', 'onOpenArmory');
  bindCallbackBtn('pause-btn-class', 'onChangeClass');
  bindCallbackBtn('pause-btn-settings', 'onOpenSettings');
  bindCallbackBtn('pause-btn-menu', 'onReturnToMenu');
}

export function bindArmoryDOM(ui) {
  const armoryCloseBtn = document.getElementById('armory-close-btn');
  if (armoryCloseBtn) {
    armoryCloseBtn.addEventListener('click', () => {
      playUiClick();
      if (ui.callbacks && typeof ui.callbacks.onCloseArmory === 'function') {
        ui.callbacks.onCloseArmory();
      }
    });
  }

  const armorySaveBtn = document.getElementById('armory-save-btn');
  if (armorySaveBtn) {
    armorySaveBtn.addEventListener('mouseenter', () => playUiHover());
    armorySaveBtn.addEventListener('click', () => {
      playUiClick();
      if (ui.callbacks && typeof ui.callbacks.onCloseArmory === 'function') {
        ui.callbacks.onCloseArmory();
      }
    });
  }
}
