// =============================================================================
// JS/GAME/MATCHLIFECYCLE.JS
// Wydzielony cykl życia rundy, spawnu klasy i narzędzi teleportacji z js/main.js.
// =============================================================================

import { START_X } from '../config.js';
import {
  canvas, W, H, GROUND_Y, camera,
  updateDistance, clampCamera,
  clearDesertSandstorm, clearWinterBlizzard, clearGore
} from '../world.js';
import {
  player, setPlayerClass, setPlayerGender, normalizeGender
} from '../player.js';
import { resetAllMatchState } from '../player/matchReset.js';
import { evaluateSpawnSafety, findDynamicSafeSpawns } from '../player/spawnSafety.js';
import { getActiveArena } from '../renderer.js';
import {
  resetObstacles, updateProceduralObstacles, updateProceduralBirds,
  activeArenaId, resetArena, getSafeArena3Spawn
} from '../obstacles.js';
import { CLASSES } from '../classes/index.js';
import { bot, getActiveBots, balanceBotClasses } from '../bot.js';
import { clearBulletCasings } from '../weapons.js';
import { extinguishCombatant } from '../weapons/flamethrower.js';
import {
  networkState, wsState, sendPlayerState, sendReturnToLobby,
  getActiveRemotePlayers, resetRemotePlayerMatchState, isMatchHost, isMatchActive
} from '../network.js';
import { syncMpRosterUI } from '../networkUI.js';
import { leftStick } from '../mobileControls.js';
import { uiManager } from '../uiManager.js';
import { notifyRoundStart } from '../dev/mobilePerfMonitor.js';
import { inputSession } from '../input/index.js';

export const BIOME_TELEPORT_TARGETS = {
  STADIUM: 0,
  DESERT: 800,
  WINTER: 1600,
  JUNGLE: 2400,
  HELL: 3200
};

export function createMatchLifecycle({ setGameState }) {
  let isMatchConcluding = false;

  function teleportToDistance(meters) {
    const targetX = START_X + (meters * 14);
    const isA3 = (activeArenaId === 'ARENA_3' || activeArenaId === 'arena-3' || activeArenaId === 'ARENA_FOUNDRY');
    let floorY = GROUND_Y;
    if (isA3) {
      const safeP = getSafeArena3Spawn({ x: targetX, y: 1130, facing: 1 }, player.h || 72, 'CYAN');
      floorY = safeP ? (safeP.y + (player.h || 72)) : 1200;
    }

    player.x = targetX;
    player.y = floorY - player.h;
    player.onGround = true;
    player.currentGroundY = floorY;
    player.vx = 0;
    player.vy = 0;
    player.isJumping = false;
    player.isCharging = false;
    player.isStickCharging = false;
    player.isJumpCharging = false;
    player.kickState = 'IDLE';
    player.gaitMode = 'IDLE';
    inputSession.isJetpackActive = false;
    inputSession.jetpackAirborneSession = false;
    leftStick.jetpackAirborneSession = false;

    camera.targetX = player.x - (camera.viewWidth || (W / camera.zoom)) / 2;
    camera.x = camera.targetX;
    camera.targetY = GROUND_Y - (camera.viewHeight || (H / camera.zoom)) * 0.72;
    camera.y = camera.targetY;
    clampCamera();

    clearDesertSandstorm();
    clearWinterBlizzard();
    clearGore();
    clearBulletCasings();

    resetObstacles();
    updateProceduralObstacles(targetX);
    updateProceduralBirds(targetX, GROUND_Y);
    updateDistance(targetX);
  }

  function selectPlayerClass(targetClass) {
    let cls = targetClass;
    let gender = null;
    if (typeof targetClass === 'string') {
      const lower = targetClass.trim().toLowerCase();
      if (lower === 'male' || lower === 'female') gender = lower;
      else cls = CLASSES[targetClass.toUpperCase()] || CLASSES[targetClass];
    }
    if (!cls || gender) cls = CLASSES.STRIKER;
    if (!gender) gender = normalizeGender(player.gender || uiManager.selectedGender);

    setPlayerGender(gender, player, { skipUi: true });
    if (typeof uiManager.selectGender === 'function') uiManager.selectGender(gender);
    setPlayerClass(cls, player);
    if (typeof uiManager.applyAppearanceForGender === 'function') {
      uiManager.applyAppearanceForGender(gender, player);
    }
    const activeBots = (typeof getActiveBots === 'function') ? getActiveBots() : (bot.active ? [bot] : []);
    balanceBotClasses(player, activeBots);
    setGameState('PLAYING');

    // Reset i respawn gracza po zatwierdzeniu wyboru klasy
    player.isDead = false;
    extinguishCombatant(player);
    player.deathTimer = 0;
    player.hp = player.currentClass?.stats?.hp || 100;
    player.maxHp = player.hp;

    const currentArena = typeof getActiveArena === 'function' ? getActiveArena() : null;
    const isA3 = (activeArenaId === 'ARENA_3' || activeArenaId === 'arena-3' || activeArenaId === 'ARENA_FOUNDRY');
    if (currentArena && Array.isArray(currentArena.spawns) && currentArena.spawns[0]) {
      const rawX = currentArena.spawns[0].x;
      const rawY = currentArena.spawns[0].y;
      const safety = evaluateSpawnSafety({ x: rawX, y: rawY, facing: 1 }, currentArena, player, GROUND_Y);
      if (safety.safe && safety.adjustedSpawn) {
        player.x = safety.adjustedSpawn.x;
        player.y = safety.adjustedSpawn.y;
      } else {
        const safeList = findDynamicSafeSpawns(currentArena, player, GROUND_Y, currentArena.spawns);
        if (safeList.length > 0) {
          player.x = safeList[0].x;
          player.y = safeList[0].y;
        } else if (isA3) {
          const safeP = getSafeArena3Spawn({ x: rawX, y: rawY, facing: 1 }, player.h || 72, 'CYAN');
          player.x = safeP ? safeP.x : rawX;
          player.y = safeP ? safeP.y : rawY;
        } else {
          player.x = rawX;
          player.y = rawY;
        }
      }
    } else {
      player.x = START_X;
      player.y = GROUND_Y - player.h;
    }
    if (typeof window !== 'undefined' && window.location) {
      const urlParams = new URLSearchParams(window.location.search);
      if (urlParams.has('spawnX')) player.x = Number(urlParams.get('spawnX'));
      if (urlParams.has('spawnY')) player.y = Number(urlParams.get('spawnY'));
    }

    player.vx = 0;
    player.vy = 0;
    player.airVx = 0;
    player.isJumping = false;
    player.onGround = true;
    player.currentGroundY = player.y + player.h;
    player.jetFuel = player.jetMax || 100;

    if (canvas && canvas.parentElement) {
      canvas.parentElement.classList.remove('cursor-visible');
    }
    if (canvas) canvas.style.cursor = 'none';

    if (camera) {
      camera.targetX = player.x - (camera.viewWidth || (W / (camera.zoom || 1))) / 2;
      camera.x = camera.targetX;
      camera.targetY = player.y - (camera.viewHeight || (H / (camera.zoom || 1))) * 0.72;
      camera.y = camera.targetY;
    }
  }

  function devSetClass(target) {
    let targetClass = null;
    if (typeof target === 'object') targetClass = target;
    else if (typeof target === 'string') {
      const lower = target.trim().toLowerCase();
      if (lower === 'male' || lower === 'female') {
        selectPlayerClass(lower);
        return;
      }
      targetClass = CLASSES[target.toUpperCase()];
    }
    else if (typeof target === 'number') {
      const classKeys = Object.keys(CLASSES);
      targetClass = CLASSES[classKeys[target % classKeys.length]];
    }

    if (targetClass) {
      setPlayerClass(targetClass);
    }
  }

  function startRound() {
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
      resetDeathmatch: false,
      resetZombie: true,
      resetHazards: true
    });
    notifyRoundStart();
    if (typeof isMatchActive === 'function' && isMatchActive() && player) {
      sendPlayerState(player);
    }
  }

  /**
   * Zakończenie rozgrywki i powrót do lobby (Odprawa taktyczna / Pokój meczu)
   */
  function concludeMatchAndReturnToLobby(options = {}) {
    if (isMatchConcluding) return;
    isMatchConcluding = true;

    // 1. Centralny reset wszystkich stanów meczowych (pancerz, killstreaki, ekwipunek, arena, statystyki)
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
    notifyRoundStart();

    // 2. Obsługa trybu sieciowego P2P oraz dedykowanego serwera WebSocket
    const isWsMultiplayer = !!(wsState && wsState.connected);
    const isP2PMultiplayer = !!(networkState && networkState.isConnected);
    const isMultiplayer = isWsMultiplayer || isP2PMultiplayer;

    if (isMultiplayer && player) {
      sendPlayerState(player);
    }
    if (isWsMultiplayer) {
      wsState.status = 'matched';
    }

    if (isMultiplayer && !options.isRemoteTrigger && isMatchHost()) {
      if (typeof sendReturnToLobby === 'function') {
        sendReturnToLobby();
      }
    }

    // 3. Przełączenie do widoku Lobby Hub (pokój lub szybki mecz)
    if (typeof window.openLobbyTab === 'function') window.openLobbyTab((networkState?.isConnected || networkState?.roomId) ? 'room' : 'quick');
    setGameState('ARENA_SELECT');

    if (typeof syncMpRosterUI === 'function') {
      syncMpRosterUI();
    }

    setTimeout(() => {
      isMatchConcluding = false;
    }, 400);
  }

  function openClassSelect() {
    selectPlayerClass(player.gender || uiManager.selectedGender || 'male');
  }

  return {
    teleportToDistance,
    devSetClass,
    startRound,
    concludeMatchAndReturnToLobby,
    selectPlayerClass,
    openClassSelect
  };
}
