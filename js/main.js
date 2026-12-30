import { CONFIG, FRAME_DURATION, ARENA_LEFT, ARENA_RIGHT, ARENA_WIDTH, ARENA_CONFIGS } from './config.js';
import {
  canvas, W, H, GROUND_Y, camera, world,
  initCanvas, setupCanvas, resize, resizeCanvas, updateCamera, clampCamera,
  spawnGrass, updateParticles,
  updateJetpackParticles,
  consumeHitstop, updateGore,
  updateSeveredHeads
} from './world.js';
import {
  player, updatePlayer, setPlayerClass, throwTacticalGrenade, ragdollPerf
} from './player.js';
import { updateKillEffects } from './player/renderer/killEffects.js';
import { updateProjectiles } from './projectiles.js';
import { getActiveArena } from './renderer.js';
import {
  obstacles, checkObstacleCollisions, checkPlayerPlatformLanding,
  switchArena, activeArenaId, customObstacles,
  arenaScore, ARENA_PLATFORMS, setActiveBot,
  updateMovableObstacles, resetArena
} from './obstacles.js';
import {
  bot, updateBotBrain, getActiveBots,
  isBotEnabled, setBotEnabled, getBotDifficulty, setBotDifficulty, getBotCount, setBotCount
} from './bot.js';
import { WEAPONS, updateBullets, shootWeapon, updateWeaponState } from './weapons.js';
import { initPlayerLoadout, initArmoryUI } from './loadout/index.js';
import {
  remotePlayer, initNetwork, sendPlayerState,
  updateRemotePlayer, sendBotsState, updateRemoteBots,
  isChatActive, updateCursorVisibility, getActiveRemotePlayers,
  isMatchHost, isMatchClient, isMatchActive, shouldClientRunLocalBotFallback
} from './network.js';
import { flushNetworkQueue } from './networkQueue.js';
import {
  leftStick, rightStick, btnCluster,
  updateButtonLayout, updateMobileControlStates
} from './mobileControls.js';
import { setAudioGameState, updateAudio } from './audio/index.js';
import { updateDeathmatch, refreshDeathmatchParticipants, deathmatchState } from './deathmatch/index.js';
import { updateCtf } from './ctf/logic.js';
import { initKillstreaks, initKillstreakSelectorUI, updateKillstreaks } from './killstreaks/index.js';
import { initPickups, updatePickups } from './pickup/index.js';
import { initLighting, updateLighting } from './lighting/index.js';
import { updateZombieSystem, getActiveZombies, isZombieModeActive, sendZombiesState } from './zombie/index.js';
import { updateHazards } from './hazards/index.js';
import { initMenuShowcase, updateMenuShowcase, stopMenuShowcase } from './menuShowcase.js';
import { updateCallouts } from './callouts/index.js';
import {
  editorState,
  initObstacleEditorUI,
  renderEditorPalette,
  updateEditorPaletteHighlight
} from './dev/obstacleEditor.js';
import {
  initWeaponEditorUI,
  updateWeaponEditorFreeze,
  weaponEditorState
} from './dev/weaponEditor.js';
import { updatePhysicsWatchdog } from './dev/physicsWatchdog.js';
import {
  toggleDevPanel,
  syncDevBotButtonUI,
  syncDevArenaButtonUI,
  toggleArena,
  initDevMainControls,
  updateDevZoomLabel,
  initDevZoomUI,
  updateDevTouchButtonUI,
  toggleTouchControls,
  initTouchControlsDevUI,
  initModularGearDevUI,
  initDevPerfUI
} from './dev/devPanel.js';
import {
  isPerfMonitorEnabled,
  beginFrame,
  endFrame,
  beginSection,
  endSection,
  initMobilePerfMonitor,
  recordUpdTimings
} from './dev/mobilePerfMonitor.js';
import { initKillstreaksDevUI } from './dev/killstreakDevUI.js';
import { recordDevError } from './dev/errorLog.js';
import {
  keys,
  mouseState,
  inputSession,
  resetInputState,
  gamepadState,
  triggerPlayerShoot,
  updatePlayerInputAndCombat,
  initAllInputHandlers
} from './input/index.js';
import { createFrameRenderer } from './game/frameRenderer.js';
import { BIOME_TELEPORT_TARGETS, createMatchLifecycle } from './game/matchLifecycle.js';
import { bootstrapGameUI } from './game/uiBootstrap.js';
import { initOrbitalEngineHooks } from './game/orbitalBridgeInit.js';

export {
  leftStick,
  rightStick,
  btnCluster,
  updateButtonLayout,
  keys,
  mouseState,
  inputSession,
  resetInputState,
  gamepadState,
  triggerPlayerShoot,
  editorState,
  initObstacleEditorUI,
  renderEditorPalette,
  updateEditorPaletteHighlight,
  toggleDevPanel,
  syncDevBotButtonUI,
  syncDevArenaButtonUI,
  toggleArena,
  updateDevZoomLabel,
  initDevZoomUI,
  updateDevTouchButtonUI,
  toggleTouchControls,
  initTouchControlsDevUI,
  initModularGearDevUI,
  initCanvas,
  setupCanvas,
  resize,
  resizeCanvas
};

if (typeof window !== 'undefined') {
  window.updateButtonLayout = updateButtonLayout;
  window.leftStick = leftStick;
  window.rightStick = rightStick;
  window.btnCluster = btnCluster;
  window.initCanvas = initCanvas;
  window.setupCanvas = initCanvas;
  window.resize = resize;
  window.resizeCanvas = resize;
}

const canvasEl = document.getElementById('game');
initCanvas(canvasEl);
if (canvas) {
  canvas.addEventListener('contextmenu', (e) => e.preventDefault());
} else if (canvasEl) {
  canvasEl.addEventListener('contextmenu', (e) => e.preventDefault());
}
resize(player);
updateButtonLayout(W, H);
setActiveBot(bot);
if (typeof window !== 'undefined') {
  window.getActiveBots = getActiveBots;
  window.isBotEnabled = isBotEnabled;
  window.setBotEnabled = setBotEnabled;
  window.getBotDifficulty = getBotDifficulty;
  window.setBotDifficulty = setBotDifficulty;
  window.getBotCount = getBotCount;
  window.setBotCount = setBotCount;
  window.refreshDeathmatchParticipants = refreshDeathmatchParticipants;
  window.deathmatchState = deathmatchState;
}
// Pełna inicjalizacja aktywnej areny ze startowego adresu URL (?arena=5 / ?arena=4 / ?arena=3 / ?arena=2)
const initialArena = getActiveArena();
const initialArenaId = initialArena?.id || 'arena-2';
switchArena(initialArenaId, player, getActiveBots());
window.activeArenaId = activeArenaId;
syncDevArenaButtonUI();
syncDevBotButtonUI();
camera.targetX = player.x - (camera.viewWidth || (W / camera.zoom)) / 2;
camera.x = camera.targetX;
camera.targetY = player.y - (camera.viewHeight || (H / camera.zoom)) * 0.72;
camera.y = camera.targetY;
clampCamera();

window.addEventListener('resize', () => {
  resize(player);
  updateButtonLayout(W, H);
});

// ==========================================
// STAN GRY I CYKL ŻYCIA MECZU
// ==========================================
export const GAME_STATE = {
  current: 'MENU', // 'MENU' | 'PLAYING' | 'SETTINGS' | 'PAUSED' | 'ARENA_SELECT' | 'CLASS_SELECT' | 'CREATOR' | 'ARMORY'
  previous: 'MENU'
};

export let gameState = GAME_STATE.current;

export function setGameState(newState) {
  if (GAME_STATE.current === newState) return;
  const prevState = GAME_STATE.current;
  GAME_STATE.previous = prevState;
  GAME_STATE.current = newState;
  gameState = newState;
  if (typeof window !== 'undefined') {
    window.gameState = newState;
  }
  setAudioGameState(newState);
  resetInputState();
  if (newState === 'ARENA_SELECT' || newState === 'PLAYING' || newState === 'CREATOR' || newState === 'ARMORY' || newState === 'SHOP') {
    stopMenuShowcase();
  } else if (newState === 'MENU') {
    initMenuShowcase();
  }
  if (newState === 'PLAYING' && camera) {
    camera._initialized = false;
  }
  if (typeof window !== 'undefined' && window.uiManager) {
    window.uiManager.syncUI(newState);
  }
  updateCursorVisibility();
}

const {
  teleportToDistance,
  devSetClass,
  startRound,
  concludeMatchAndReturnToLobby,
  selectPlayerClass,
  openClassSelect
} = createMatchLifecycle({ setGameState });

export {
  BIOME_TELEPORT_TARGETS,
  teleportToDistance,
  devSetClass,
  startRound,
  concludeMatchAndReturnToLobby,
  selectPlayerClass,
  openClassSelect
};

// Bezpieczne pobieranie granic areny z fallbackiem (Safe Arena Bounds Clamping Fallback)
export const arenaLeft = (typeof world !== 'undefined' && world?.bounds?.minX !== undefined)
  ? world.bounds.minX
  : (typeof ARENA_LEFT !== 'undefined' ? ARENA_LEFT : 0);

export const arenaRight = (typeof world !== 'undefined' && world?.bounds?.maxX !== undefined)
  ? world.bounds.maxX
  : (typeof ARENA_RIGHT !== 'undefined' ? ARENA_RIGHT : (typeof ARENA_WIDTH !== 'undefined' ? ARENA_WIDTH : 2400));

window.teleportToDistance = teleportToDistance;
window.devSetClass = devSetClass;
window.setPlayerClass = setPlayerClass;
window.arenaLeft = arenaLeft;
window.arenaRight = arenaRight;
window.world = (typeof world !== 'undefined' && world) ? world : {
  bounds: { minX: arenaLeft, maxX: arenaRight, arenaWidth: arenaRight - arenaLeft }
};
window.camera = (typeof camera !== 'undefined') ? camera : null;
window.resetArena = resetArena;
window.throwTacticalGrenade = () => throwTacticalGrenade(player);
window.shootWeapon = shootWeapon;
window.WEAPONS = WEAPONS;
window.startRound = startRound;
window.concludeMatchAndReturnToLobby = concludeMatchAndReturnToLobby;

if (typeof window !== 'undefined') {
  window.gameState = GAME_STATE.current;
  window.setGameState = setGameState;
  window.GAME_STATE = GAME_STATE;
  window.ARENA_CONFIGS = ARENA_CONFIGS;
  window.stopMenuShowcase = stopMenuShowcase;
  window.initMenuShowcase = initMenuShowcase;
}
window.selectPlayerClass = selectPlayerClass;
window.openClassSelect = openClassSelect;

const mpModal = document.getElementById('mp-modal') || document.getElementById('multi-panel') || document.querySelector('.mp-modal');
const _cachedDevMenuEl = document.getElementById('dev-menu');
const _mainMeleeTargetsScratch = [];
const _headEntitiesScratch = [];
const _curCombatantsScratch = [];
const _combatantsScratch = [];
const _aiCombatantsScratch = [];

// Inicjalizacja narzędzi deweloperskich, sieci i urządzeń wejścia
initDevMainControls({ teleportToDistance, devSetClass });
initObstacleEditorUI();
initDevZoomUI();
initTouchControlsDevUI();
initModularGearDevUI();
initDevPerfUI();
initMobilePerfMonitor();
initWeaponEditorUI();
initKillstreaksDevUI();
initNetwork();
initKillstreaks();
initOrbitalEngineHooks();
initKillstreakSelectorUI();
initPickups();
initLighting();
initPlayerLoadout(player);
initArmoryUI(player);

initAllInputHandlers({
  GAME_STATE,
  setGameState,
  selectPlayerClass,
  teleportToDistance,
  BIOME_TELEPORT_TARGETS,
  devSetClass,
  toggleDevPanel,
  toggleArena
});

function update() {
  const _pm = isPerfMonitorEnabled(), _u0 = _pm ? performance.now() : 0;
  let _uAi = 0, _uPhys = 0, _uGore = 0, _uProj = 0, _t = 0, _r0 = 0; ragdollPerf.enabled = _pm; ragdollPerf.accMs = 0;
  flushNetworkQueue();
  const currentArena = typeof getActiveArena === 'function' ? getActiveArena() : null;
  const gravMult = (typeof currentArena?.gravityMultiplier === 'number') ? currentArena.gravityMultiplier : 1.0;
  CONFIG.GRAVITY = 0.38 * gravMult;

  const isA5Active = (activeArenaId === 'ARENA_5' || activeArenaId === 'arena-5' || activeArenaId === 'PREFAB_TOWER');
  const isA4Active = (activeArenaId === 'ARENA_4' || activeArenaId === 'arena-4' || activeArenaId === 'ARENA_4_CANYON_DAM');
  const isA3Active = (activeArenaId === 'ARENA_3' || activeArenaId === 'arena-3' || activeArenaId === 'ARENA_FOUNDRY');
  const isA2Active = (activeArenaId === 'ARENA_2' || activeArenaId === 'arena-2' || activeArenaId === 'ARENA_2_PANDORA' || activeArenaId === 'ARENA_2_SECTOR_X');
  const isA1Active = (activeArenaId === 'ARENA_1' || activeArenaId === 'arena-1' || activeArenaId === 'HALLELUJAH_MOUNTAINS');
  const effectiveGroundY = isA5Active
    ? ((typeof window !== 'undefined' && typeof window.arena5State?.currentFloorY === 'number') ? window.arena5State.currentFloorY : 1200)
    : (isA1Active ? (currentArena?.abyssDeathY ?? 3960) : (isA4Active ? (currentArena?.abyssDeathY ?? 4320) : (isA2Active ? 1600 : (isA3Active ? 1200 : GROUND_Y))));

  // W grze sieciowej/online mecze toczą się bez zatrzymywania czasu (brak pauzy).
  // Wyświetlenie menu taktycznego (PAUSED) ani wejście w ustawienia w trakcie meczu nie wstrzymuje fizyki, botów ani odliczania.
  const isSettingsInLiveMatch = ((GAME_STATE.current === 'SETTINGS' || GAME_STATE.current === 'ARMORY') && (GAME_STATE.previous === 'PAUSED' || GAME_STATE.previous === 'PLAYING'));

  if (GAME_STATE.current === 'MENU' || (GAME_STATE.current === 'SETTINGS' && !isSettingsInLiveMatch)) {
    mouseState.lmbDown = false;
    mouseState.rmbDown = false;
    updateMenuShowcase(1 / 60);
    updateAudio(1 / 60, { gameState: GAME_STATE.current, activeArenaId });
    return;
  }

  if (consumeHitstop()) {
    updateCamera(player, null);
    return;
  }

  if (GAME_STATE.current === 'CREATOR' || GAME_STATE.current === 'SHOP' || (GAME_STATE.current === 'ARMORY' && !isSettingsInLiveMatch) || GAME_STATE.current === 'ARENA_SELECT' || (GAME_STATE.current === 'SETTINGS' && !isSettingsInLiveMatch)) {
    mouseState.lmbDown = false;
    mouseState.rmbDown = false;
    updateCamera(player, null, { disableAimLead: true });
    updateParticles();
    updateAudio(1 / 60, { gameState: GAME_STATE.current, activeArenaId });
    return;
  }

  // Wymuszenie stanu kursora systemowego w menu DEV / MULTI / CZAT / MENU TAKTYCZNE (PAUZA) / USTAWIENIA
  const isMpOpen = mpModal && !mpModal.classList.contains('mp-modal-hidden');
  const isDevOpen = (_cachedDevMenuEl && !_cachedDevMenuEl.classList.contains('dev-menu-hidden')) || weaponEditorState.isOpen;
  const isPauseOrSettingsOverlay = (GAME_STATE.current === 'PAUSED' || isSettingsInLiveMatch);

  if (isMpOpen || isDevOpen || isChatActive || isPauseOrSettingsOverlay) {
    if (canvas.style.cursor !== 'default') canvas.style.cursor = 'default';
    if (canvas.parentElement && !canvas.parentElement.classList.contains('cursor-visible')) {
      canvas.parentElement.classList.add('cursor-visible');
    }
    mouseState.lmbDown = false;
    mouseState.rmbDown = false;
  } else {
    if (canvas.style.cursor !== 'none') canvas.style.cursor = 'none';
    if (canvas.parentElement && canvas.parentElement.classList.contains('cursor-visible')) {
      canvas.parentElement.classList.remove('cursor-visible');
    }
  }

  // Przetwarzanie wejścia gracza (celowanie, strzał, przeładowanie, jetpack, timery drążków, pad)
  // W trybie Auto-Playtest (?aiTest=1) gracz lokalny jest sterowany autonomicznie przez AI bota
  if (player.isAiTestControlled) {
    updateWeaponState(player);
    updateWeaponEditorFreeze();
  } else {
    updatePlayerInputAndCombat(activeArenaId);
    updateWeaponEditorFreeze();
  }

  const activeRemotePlayers = (typeof getActiveRemotePlayers === 'function') ? getActiveRemotePlayers() : (remotePlayer?.active ? [remotePlayer] : []);
  if (activeRemotePlayers.length > 0) {
    if (_pm) { _t = performance.now(); _r0 = ragdollPerf.accMs; }
    updateRemotePlayer(GROUND_Y, effectiveGroundY);
    for (const rp of activeRemotePlayers) {
      updateWeaponState(rp);
    }
    if (_pm) _uPhys += Math.max(0, (performance.now() - _t) - (ragdollPerf.accMs - _r0));
  }

  const activeBots = (typeof getActiveBots === 'function') ? getActiveBots() : (bot.active ? [bot] : []);
  for (const b of activeBots) {
    if (b && b.active) {
      updateWeaponState(b);
    }
  }
  const activeZombies = (typeof getActiveZombies === 'function') ? getActiveZombies() : [];
  _mainMeleeTargetsScratch.length = 0;
  for (let i = 0; i < activeBots.length; i++) if (activeBots[i]) _mainMeleeTargetsScratch.push(activeBots[i]);
  for (let i = 0; i < activeRemotePlayers.length; i++) if (activeRemotePlayers[i]) _mainMeleeTargetsScratch.push(activeRemotePlayers[i]);
  for (let i = 0; i < activeZombies.length; i++) if (activeZombies[i]) _mainMeleeTargetsScratch.push(activeZombies[i]);

  if (_pm) { _t = performance.now(); _r0 = ragdollPerf.accMs; }
  if (player.isAiTestControlled) {
    _aiCombatantsScratch.length = 0;
    _aiCombatantsScratch.push(player);
    for (let i = 0; i < activeBots.length; i++) _aiCombatantsScratch.push(activeBots[i]);
    for (let i = 0; i < activeRemotePlayers.length; i++) _aiCombatantsScratch.push(activeRemotePlayers[i]);
    for (let i = 0; i < activeZombies.length; i++) _aiCombatantsScratch.push(activeZombies[i]);
    updateBotBrain(null, activeBots[0] || null, effectiveGroundY, spawnGrass, player, _aiCombatantsScratch);
    if (_pm) _uAi += Math.max(0, (performance.now() - _t) - (ragdollPerf.accMs - _r0));
  } else {
    updateMobileControlStates(player, leftStick, btnCluster);
    updatePlayer(keys, leftStick, effectiveGroundY, null, spawnGrass, player, _mainMeleeTargetsScratch);
    if (_pm) _uPhys += Math.max(0, (performance.now() - _t) - (ragdollPerf.accMs - _r0));
  }
  sendPlayerState(player);

  updateParticles();
  updateJetpackParticles();
  updateMovableObstacles(effectiveGroundY);
  if (_pm) _t = performance.now(); updateGore(effectiveGroundY, ARENA_PLATFORMS, customObstacles); if (_pm) _uGore += performance.now() - _t;
  updateKillEffects((FRAME_DURATION / 1000) || (1 / 60), effectiveGroundY, ARENA_PLATFORMS);

  _headEntitiesScratch.length = 0;
  _headEntitiesScratch.push(player);
  for (let i = 0; i < activeBots.length; i++) _headEntitiesScratch.push(activeBots[i]);
  for (let i = 0; i < activeZombies.length; i++) _headEntitiesScratch.push(activeZombies[i]);
  for (let i = 0; i < activeRemotePlayers.length; i++) _headEntitiesScratch.push(activeRemotePlayers[i]);
  if (_pm) _t = performance.now(); updateSeveredHeads(_headEntitiesScratch, effectiveGroundY, ARENA_PLATFORMS); if (_pm) _uGore += performance.now() - _t;

  // Aktualizacja cyklu życia specyficznego dla aktywnej areny (np. spadające skały, łańcuchy, wózki)
  const activeArena = getActiveArena();
  activeArena?.update?.((FRAME_DURATION / 1000) || (1 / 60), _headEntitiesScratch);

  if (_pm) _t = performance.now(); checkPlayerPlatformLanding(player, effectiveGroundY); checkObstacleCollisions(null, effectiveGroundY, null, null); if (_pm) _uPhys += performance.now() - _t;

  // Aktualizacja logiki serii zabójstw (Killstreaks) oraz podnoszenia broni (Pickups)
  const curActiveBots = (typeof getActiveBots === 'function') ? getActiveBots() : (bot?.active ? [bot] : []);
  _curCombatantsScratch.length = 0;
  _curCombatantsScratch.push(player);
  for (let i = 0; i < curActiveBots.length; i++) _curCombatantsScratch.push(curActiveBots[i]);
  for (let i = 0; i < activeRemotePlayers.length; i++) _curCombatantsScratch.push(activeRemotePlayers[i]);
  for (let i = 0; i < activeZombies.length; i++) _curCombatantsScratch.push(activeZombies[i]);
  updateKillstreaks((FRAME_DURATION / 1000) || (1 / 60), player, _curCombatantsScratch);
  updatePickups((FRAME_DURATION / 1000) || (1 / 60), player, _curCombatantsScratch, camera);

  // RESET SESJI POWIETRZNEJ JETPACKA DOPIERO PO WYLĄDOWANIU
  const curArenaObj = typeof getActiveArena === 'function' ? getActiveArena() : null;
  const hasNoFlatFloor = (curArenaObj?.id === 'arena-2' || activeArenaId === 'ARENA_2' || activeArenaId === 'ARENA_2_PANDORA' || activeArenaId === 'arena-2' || activeArenaId === 'ARENA_2_SECTOR_X' || curArenaObj?.id === 'arena-3' || activeArenaId === 'ARENA_3' || activeArenaId === 'arena-3' || activeArenaId === 'ARENA_FOUNDRY' || curArenaObj?.id === 'arena-4' || activeArenaId === 'ARENA_4' || activeArenaId === 'arena-4');

  const currentFloor = player.currentGroundY || player.lastGroundedFloorY || (hasNoFlatFloor ? effectiveGroundY : GROUND_Y);
  const isPlayerGrounded = hasNoFlatFloor
    ? !!(player.onGround && !player.isJumping && player.currentPlatform)
    : (!player.isJumping && (player.y >= currentFloor - player.h - 3));

  if (isPlayerGrounded || player.isDead) {
    inputSession.jetpackAirborneSession = false;
    if (leftStick) {
      leftStick.jetpackAirborneSession = false;
      leftStick.isJetpacking = false;
      leftStick.waitingForJetpackTap = false;
      leftStick.jetpackWindowTimer = 0;
    }
    inputSession.isJetpackActive = false;
    player.isJetpacking = false;
  }

  _combatantsScratch.length = 0;
  _combatantsScratch.push(player);
  for (let i = 0; i < activeBots.length; i++) _combatantsScratch.push(activeBots[i]);
  for (let i = 0; i < activeRemotePlayers.length; i++) _combatantsScratch.push(activeRemotePlayers[i]);
  for (let i = 0; i < activeZombies.length; i++) _combatantsScratch.push(activeZombies[i]);
  const combatants = _combatantsScratch;
  if (typeof window !== 'undefined') {
    window.combatants = combatants;
  }

  if (_pm) { _t = performance.now(); _r0 = ragdollPerf.accMs; }
  if (!isMatchClient() || shouldClientRunLocalBotFallback()) {
    for (const b of activeBots) {
      try {
        updateBotBrain(null, player, effectiveGroundY, spawnGrass, b, combatants);
        checkPlayerPlatformLanding(b, effectiveGroundY);
      } catch (err) {
        console.error('[BOT AI ERROR]', err);
        recordDevError('BOT_AI', err);
      }
    }
    if (isMatchHost() && isMatchActive() && activeBots.length > 0) {
      sendBotsState(activeBots);
    }
    if (_pm) _uAi += Math.max(0, (performance.now() - _t) - (ragdollPerf.accMs - _r0));
  } else {
    // Klient w grze sieciowej: odbiera autorytatywne pozycje botów od Hosta
    updateRemoteBots(activeBots, effectiveGroundY);
    for (const b of activeBots) {
      if (!b._hasNetGroundState) checkPlayerPlatformLanding(b, effectiveGroundY);
    }
    if (_pm) _uPhys += Math.max(0, (performance.now() - _t) - (ragdollPerf.accMs - _r0));
  }

  if (isA5Active) {
    activeArena?.resolvePenetration?.(combatants);
  }

  if (_pm) _t = performance.now(); updateBullets(effectiveGroundY, obstacles, null, combatants); updateProjectiles(effectiveGroundY, ARENA_PLATFORMS, customObstacles, combatants, null); if (_pm) _uProj += performance.now() - _t;
  updateLighting(1 / 60);
  if (isZombieModeActive()) {
    updateZombieSystem(1 / 60, player, activeBots, effectiveGroundY);
    if (isMatchHost()) sendZombiesState();
  }
  updateHazards((FRAME_DURATION / 1000) || (1 / 60), combatants, effectiveGroundY);
  updateAudio(1 / 60, { gameState: GAME_STATE.current, activeArenaId, player, bots: activeBots, remotePlayers: activeRemotePlayers });

  updateCamera(player, null, {
    disableAimLead: !!(editorState?.active || isChatActive || isPauseOrSettingsOverlay)
  });
  updateDeathmatch(1 / 60, player, activeBots, activeRemotePlayers, arenaScore);
  updateCtf((FRAME_DURATION / 1000) || (1 / 60), combatants, {
    groundY: effectiveGroundY,
    platforms: ARENA_PLATFORMS,
    activeArena,
    arenaScore
  });
  updateCallouts(1 / 60);
  if (_pm) { const _uRag = ragdollPerf.accMs + _uGore; recordUpdTimings(_uAi, _uPhys, _uRag, _uProj, Math.max(0, (performance.now() - _u0) - _uAi - _uPhys - _uRag - _uProj)); }
}

const draw = createFrameRenderer({ GAME_STATE, mpModal });

const TICK_MS = 1000 / 60; // 16.666667 ms (stały krok fizyki: dokładnie 60 Hz)
const MAX_DELTA = 75;      // Zabezpieczenie przed spiralą opóźnień przy lagach lub uśpieniu karty
let accumulator = 0;
let lastTime = 0;

// Automatyczna ciągła adaptacja do częstotliwości odświeżania monitora gracza (60Hz / 75Hz / 90Hz / 120Hz / 144Hz / 240Hz)
let detectedRefreshRate = 60;
let refreshSampleCount = 0;
let refreshSampleSum = 0;

function loop(now) {
  const loopWallStart = (typeof performance !== 'undefined') ? performance.now() : 0;
  requestAnimationFrame(loop);
  beginFrame(now);
  const frameLoopStartTime = loopWallStart || Date.now();
  const currentTime = (typeof now === 'number' && now > 0) ? now : frameLoopStartTime;
  if (lastTime === 0) {
    lastTime = currentTime;
    beginSection('update');
    update();
    endSection('update');
    draw();
    const firstLoopTotalMs = (typeof performance !== 'undefined') ? Math.max(0, performance.now() - loopWallStart) : 0;
    endFrame(firstLoopTotalMs);
    return;
  }

  let delta = currentTime - lastTime;
  lastTime = currentTime;

  // Ochrona przed skokami czasu (np. pauza GC w silniku przeglądarki lub wygaszenie ekranu)
  // Zapobiega "przeskakiwaniu" postaci i obiektów po chwilowym zacięciu
  if (delta > 100) {
    delta = TICK_MS;
    accumulator = 0;
  } else if (delta > MAX_DELTA) {
    delta = MAX_DELTA;
  }
  if (delta < 0) delta = 0;

  // Ciągła adaptacja do ekranów adaptacyjnych (iPhone ProMotion / Poco AdaptiveSync / Dynamic 120Hz <-> 60Hz)
  if (delta >= 3.0 && delta <= 30.0) {
    refreshSampleSum += delta;
    refreshSampleCount++;
    if (refreshSampleCount >= 60) {
      const avg = refreshSampleSum / refreshSampleCount;
      refreshSampleSum = 0;
      refreshSampleCount = 0;
      if (avg >= 15.0 && avg <= 18.2) {
        detectedRefreshRate = 60;
      } else if (avg >= 12.2 && avg <= 14.5) {
        detectedRefreshRate = 75;
      } else if (avg >= 10.0 && avg <= 12.0) {
        detectedRefreshRate = 90;
      } else if (avg >= 7.5 && avg <= 9.3) {
        detectedRefreshRate = 120;
      } else if (avg >= 6.4 && avg <= 7.4) {
        detectedRefreshRate = 144;
      } else if (avg >= 3.6 && avg <= 4.8) {
        detectedRefreshRate = 240;
      }
    }
  }

  // 1. Precyzyjne wygładzanie VSync dopasowane do częstotliwości (bez sztucznego zawyżania czasu klatki)
  if (detectedRefreshRate > 0) {
    const idealFrameMs = 1000 / detectedRefreshRate;
    const tolerance = detectedRefreshRate >= 120 ? 0.95 : (detectedRefreshRate >= 90 ? 1.1 : 1.4);
    if (Math.abs(delta - idealFrameMs) <= tolerance) {
      delta = idealFrameMs;
    }
  } else if (delta >= 15.2 && delta <= 18.0) {
    // Standardowe okno 60 Hz (16.67ms ± 1.4ms)
    delta = TICK_MS;
  }

  accumulator += delta;

  // Ochrona przed spiralą opóźnień: akumulator nie może przekroczyć 2.5 kroku fizyki
  if (accumulator > TICK_MS * 2.5) {
    accumulator = TICK_MS * 2.5;
  }

  // 2. Krok fizyki o stałej częstotliwości 60 Hz (maksymalnie 2 kroki na klatkę renderowania)
  let steps = 0;
  while (accumulator >= TICK_MS && steps < 2) {
    try {
      beginSection('update');
      update();
      endSection('update');
    } catch (err) {
      console.error('[GAME LOOP UPDATE ERROR]', err);
      recordDevError('LOOP_UPDATE', err);
    }
    accumulator -= TICK_MS;
    steps++;
  }

  // Ochrona przed ujemnym dryfem akumulatora (zapobiega gubieniu kroków i szarpaniu LTPO 120Hz)
  if (accumulator < 0) {
    accumulator = 0;
  }

  // 3. Renderowanie ściśle zsynchronizowane z krokiem fizyki (dokładnie 60 FPS):
  // Na monitorach 60Hz: steps === 1 w każdej klatce -> idealne 60 FPS bez gubienia klatek.
  // Na monitorach 120Hz/144Hz/240Hz: renderujemy dokładnie wtedy, gdy fizyka wykonała krok (stabilne 60 FPS bez przeciążania GPU).
  if (steps > 0) {
    try {
      draw();
    } catch (err) {
      console.error('[GAME LOOP DRAW ERROR]', err);
      recordDevError('LOOP_DRAW', err);
    }
  }

  // Monitoring anomalii fizyki i czasu wykonania klatki (Physics & Performance Watchdog)
  if (typeof window !== 'undefined') {
    window.lastPhysicsSteps = steps;
  }
  const frameExecMs = (typeof performance !== 'undefined') ? (performance.now() - frameLoopStartTime) : 0;
  if (typeof updatePhysicsWatchdog === 'function') {
    updatePhysicsWatchdog(delta / 1000, frameExecMs);
  }
  const loopTotalMs = (typeof performance !== 'undefined') ? Math.max(0, performance.now() - loopWallStart) : frameExecMs;
  endFrame(loopTotalMs);
}

let bgSimulationInterval = null;
let lastBgTickTime = 0;

function handleBackgroundSimulation() {
  if (typeof document === 'undefined') return;

  if (document.hidden) {
    // Karta zminimalizowana lub w tle: gra sieciowa toczy się nieprzerwanie w czasie rzeczywistym
    if (!bgSimulationInterval) {
      lastBgTickTime = performance.now();
      bgSimulationInterval = setInterval(() => {
        if (!document.hidden) {
          if (bgSimulationInterval) {
            clearInterval(bgSimulationInterval);
            bgSimulationInterval = null;
          }
          return;
        }

        const isMatchActive = (GAME_STATE.current === 'PLAYING' || GAME_STATE.current === 'PAUSED' || (GAME_STATE.current === 'SETTINGS' && GAME_STATE.previous !== 'MENU'));
        if (!isMatchActive) {
          lastBgTickTime = performance.now();
          return;
        }

        const now = performance.now();
        const elapsed = now - lastBgTickTime;
        lastBgTickTime = now;

        // Stały krok fizyki TICK_MS (60 Hz). Nadrabiamy upływający czas do max 60 kroków na cykl.
        const steps = Math.min(60, Math.max(1, Math.floor(elapsed / TICK_MS)));
        for (let i = 0; i < steps; i++) {
          try {
            update();
          } catch (err) {
            console.error('[BG UPDATE ERROR]', err);
            recordDevError('BG_UPDATE', err);
          }
        }
      }, 1000 / 60);
    }
  } else {
    // Powrót do karty: zatrzymujemy interwał tła i płynnie wznawiamy pętlę renderowania
    if (bgSimulationInterval) {
      clearInterval(bgSimulationInterval);
      bgSimulationInterval = null;
    }

    const isMatchActive = (GAME_STATE.current === 'PLAYING' || GAME_STATE.current === 'PAUSED' || (GAME_STATE.current === 'SETTINGS' && GAME_STATE.previous !== 'MENU'));
    if (lastBgTickTime > 0 && isMatchActive) {
      const now = performance.now();
      const elapsed = now - lastBgTickTime;
      const steps = Math.min(30, Math.floor(elapsed / TICK_MS));
      for (let i = 0; i < steps; i++) {
        try {
          update();
        } catch (err) {
          console.error('[RESUME UPDATE ERROR]', err);
          recordDevError('RESUME_UPDATE', err);
        }
      }
    }

    lastBgTickTime = 0;
    lastTime = performance.now();
    accumulator = 0;
  }
}

if (typeof document !== 'undefined') {
  document.addEventListener('visibilitychange', handleBackgroundSimulation);
}

bootstrapGameUI({ GAME_STATE, setGameState, selectPlayerClass, startRound, draw });

requestAnimationFrame(loop);
