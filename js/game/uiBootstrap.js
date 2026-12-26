// =============================================================================
// JS/GAME/UIBOOTSTRAP.JS
// Wydzielona inicjalizacja UI, audio, parametrów URL i bramki preloadu z js/main.js.
// =============================================================================

import { camera } from '../world.js';
import { player } from '../player.js';
import { resetAllMatchState } from '../player/matchReset.js';
import { triggerKillEffect } from '../player/renderer/killEffects.js';
import { getActiveArena } from '../renderer.js';
import { activeArenaId, resetArena } from '../obstacles.js';
import { bot, getActiveBots, balanceBotClasses } from '../bot.js';
import { openArmory, closeArmory } from '../loadout/index.js';
import {
  remotePlayer, networkState, wsState, disconnectNetwork,
  getActiveRemotePlayers, resetRemotePlayerMatchState
} from '../network.js';
import { leftStick, rightStick, pockets } from '../mobileControls.js';
import { uiManager } from '../uiManager.js';
import { initAutoLandscapeFullscreen } from '../ui/fullscreen.js';
import { initAudio } from '../audio/index.js';
import { initDeathmatch, deathmatchState } from '../deathmatch/index.js';
import { initMenuShowcase, menuShowcaseState } from '../menuShowcase.js';
import { startMenuPreloadGate } from '../ui/menuPreloadGate.js';
import { checkAndInitAutoPlaytest } from '../dev/physicsWatchdog.js';

export function bootstrapGameUI({ GAME_STATE, setGameState, selectPlayerClass, startRound, draw }) {
  if (typeof window === 'undefined') return;

  window.player = player;
  window.camera = camera;
  window.pockets = pockets;
  window.rightStick = rightStick;
  window.leftStick = leftStick;

  // Inicjalizacja podsystemu audio (Web Audio API + opcjonalne pliki z assets/audio/)
  initAudio();
  initAutoLandscapeFullscreen();

  // Inicjalizacja interfejsu Menu Głównego, Ustawień oraz Pauzy
  uiManager.init({
    onStartGame: () => {
      if (uiManager.shouldStartOnboarding && uiManager.shouldStartOnboarding()) {
        uiManager.isOnboardingActive = true;
        setGameState('CREATOR');
        return;
      }
      setGameState('ARENA_SELECT');
    },
    onSelectArena: (arenaId, genderId) => {
      const activeBots = (typeof getActiveBots === 'function') ? getActiveBots() : [bot];
      try {
        if (typeof window.switchArena === 'function') {
          window.switchArena(arenaId, player, activeBots);
        }
      } catch (err) {
        console.error('[ARENA SWITCH ERROR]', err);
      }
      selectPlayerClass(genderId || player.gender || uiManager.selectedGender || 'male');
      startRound();
      setGameState('PLAYING');
    },
    onBackToMenu: () => {
      setGameState('MENU');
    },
    onSelectClass: (genderId) => {
      selectPlayerClass(genderId || player.gender || 'male');
    },
    onOpenSettings: () => {
      setGameState('SETTINGS');
    },
    onCloseSettings: () => {
      setGameState(GAME_STATE.previous || 'MENU');
    },
    onOpenCreator: () => {
      setGameState('CREATOR');
    },
    onCloseCreator: (meta) => {
      if (uiManager.isOnboardingActive || meta?.completedOnboarding) {
        if (uiManager.isOnboardingActive) uiManager.completeOnboarding();
        setGameState('ARENA_SELECT');
        uiManager.openLobbyTab('quick');
        return;
      }
      setGameState(GAME_STATE.previous || 'MENU');
    },
    onOpenArmory: () => {
      openArmory(player, () => {
        setGameState(GAME_STATE.previous || 'MENU');
      });
      setGameState('ARMORY');
    },
    onCloseArmory: () => {
      closeArmory();
      setGameState(GAME_STATE.previous || 'MENU');
    },
    onPause: () => {
      setGameState('PAUSED');
    },
    onResume: () => {
      setGameState('PLAYING');
    },
    onRestartRound: () => {
      initDeathmatch(player, (typeof getActiveBots === 'function') ? getActiveBots() : [bot], remotePlayer);
      startRound();
      setGameState('PLAYING');
    },
    onChangeClass: () => {
      selectPlayerClass(player.gender || uiManager.selectedGender || 'male');
    },
    onReturnToMenu: () => {
      const activeBots = (typeof getActiveBots === 'function') ? getActiveBots() : (bot.active ? [bot] : []);
      const activeRemotes = (typeof getActiveRemotePlayers === 'function') ? getActiveRemotePlayers() : [];
      resetAllMatchState({
        player,
        bots: activeBots,
        remotePlayers: activeRemotes,
        networkState,
        resetArenaFn: resetArena,
        resetRemotePlayerMatchFn: resetRemotePlayerMatchState,
        resetArena: true,
        resetDeathmatch: true,
        resetZombie: true,
        forceResetZombie: true,
        resetHazards: true
      });
      if (typeof disconnectNetwork === 'function') {
        disconnectNetwork();
      }
      setGameState('MENU');
    },
    getMatchInfo: () => {
      const arena = getActiveArena();
      const arenaName = (activeArenaId === 'ARENA_5' || activeArenaId === 'arena-5' || activeArenaId === 'PREFAB_TOWER') ? 'Prefabrykator Orbitalny' :
                        (activeArenaId === 'ARENA_4' || activeArenaId === 'arena-4' || activeArenaId === 'OBSIDIAN_CALDERA' || activeArenaId === 'CALDERA' || activeArenaId === 'OBSIDIAN' || activeArenaId === 'KRATER' || activeArenaId === 'USS_TITAN' || activeArenaId === 'TITAN' || activeArenaId === 'LOTNISKOWIEC' || activeArenaId === 'OIL_RIG_TYPHOON' || activeArenaId === 'TYPHOON' || activeArenaId === 'TYFON' || activeArenaId === 'SPACE_STATION' || activeArenaId === 'ARES') ? 'Obsidian Caldera' :
                        (activeArenaId === 'ARENA_3' || activeArenaId === 'arena-3') ? 'Tajemnicza Dżungla' :
                        (arena?.name || 'Toksyczna Rafineria');
      let goalText = '';
      if (deathmatchState && deathmatchState.active) {
        const cond = deathmatchState.winCondition || 'BOTH';
        const frags = deathmatchState.fragLimit || 25;
        const mins = Math.round((deathmatchState.matchDuration || 300) / 60);
        if (cond === 'FRAGS') goalText = `   CEL: ${frags} FRAGOW`;
        else if (cond === 'TIME') goalText = `   CZAS: ${mins} MIN`;
        else goalText = `   CEL: ${frags} FRAGOW / ${mins} MIN`;
      }
      const roomText = (wsState && wsState.connected && wsState.roomId)
        ? `   POKÓJ: ${String(wsState.roomId).toUpperCase()} [${wsState.playersCount || 1}/${wsState.maxPlayers || 6}]`
        : '';
      return `ARENA: ${arenaName.toUpperCase()}${goalText}${roomText}`;
    }
  });

  if (typeof window !== 'undefined') {
    window.triggerKillEffect = triggerKillEffect;
  }

  balanceBotClasses(player, (typeof getActiveBots === 'function') ? getActiveBots() : [bot]);

  if (window.location) {
    const urlParams = new URLSearchParams(window.location.search);
    const autostartRaw = urlParams.get('gender') || urlParams.get('class') || urlParams.get('autostart');
    const autostartClass = autostartRaw ? (String(autostartRaw).toLowerCase() === 'female' ? 'female' : 'male') : null;
    const isAiTest = urlParams.get('aiTest') === '1' || urlParams.has('aiTest');
    if (autostartClass) selectPlayerClass(autostartClass);
    else if (isAiTest) selectPlayerClass('male');
    else if (urlParams.get('room') || urlParams.get('join')) setGameState('ARENA_SELECT');
    else setGameState('MENU');
    if (isAiTest && typeof checkAndInitAutoPlaytest === 'function') {
      checkAndInitAutoPlaytest();
    }
    if (urlParams.has('breach')) {
      const bx = Number(urlParams.get('breach')) || 1400;
      setTimeout(() => {
        if (typeof window.carveBreach === 'function') {
          window.carveBreach(bx);
        }
      }, 300);
    }
  } else {
    setGameState('MENU');
  }
  if (GAME_STATE.current === 'MENU' && !menuShowcaseState?.active) {
    initMenuShowcase();
  }
  startMenuPreloadGate({
    isMenuBoot: GAME_STATE.current === 'MENU',
    activeArenaId: menuShowcaseState?.currentArenaId || activeArenaId,
    warmupDrawFn: draw
  });
}
