import { CONFIG, FRAME_DURATION, START_X, GAME_STATES, ARENA_LEFT, ARENA_RIGHT, ARENA_WIDTH, ARENA_CONFIGS } from './config.js';
import {
  canvas, ctx, W, H, GROUND_Y, camera, world,
  initCanvas, setupCanvas, resize, resizeCanvas, updateCamera, updateDistance, clampCamera, applyCameraTransform,
  spawnGrass, updateParticles, dist,
  drawSky, drawGround, drawParticles, drawDistanceMarkers, drawHUD,
  clearDesertSandstorm, clearWinterBlizzard,
  isTouchDevice, setTouchDevice,
  jetpackParticles, spawnJetpackSparks, updateJetpackParticles, drawJetpackParticles,
  consumeHitstop, updateGore, drawBloodDecals, drawGore, clearGore,
  updateSeveredHeads, drawSeveredHeads,
  weaponButtons,
  devZoomLevel, setDevZoom,
  getCaveCeilingY,
  setCameraMouseScreenPos,
  spawnKnockedHelmet, spawnVestShreds, triggerScreenShake
} from './world.js';
import {
  player, playerJump, initiatePlayerJump, startJumpCharge, executeReleaseJump,
  startKickCharge, executeReleaseKick, findMeleeTarget,
  performKick, kick,
  updatePlayer, drawPlayer, drawPlayerMarker, setPlayerClass, setPlayerGender, normalizeGender, getJetpackNozzlePos,
  throwTacticalGrenade, prepareGrenadeThrow, releaseGrenadeThrow,
  drawGrenadeTrajectory, isCeilingBlockingStand, ragdollPerf
} from './player.js';
import { resetAllMatchState } from './player/matchReset.js';
import { drawPlayerNameplate } from './player/renderer/nameplate.js';
import { updateKillEffects, drawKillEffects, triggerKillEffect } from './player/renderer/killEffects.js';
import { updateProjectiles, drawProjectiles } from './projectiles.js';
import { renderArenaBackground, renderArenaForeground, getActiveArena, DEBUG_COLLIDERS, drawDebugColliders, isDebugCollidersEnabled, drawArenaOverscrollMaskAndFrame } from './renderer.js';
import {
  obstacles, checkObstacleCollisions, checkPlayerPlatformLanding, drawObstacles, resetObstacles,
  updateProceduralObstacles, updateProceduralBirds, switchArena, activeArenaId,
  customObstacles, OBSTACLE_PALETTE, getObstacleDef, clearCustomObstacles, undoCustomObstacle,
  drawSingleObstacleByType, arenaScore, ARENA_PLATFORMS, setActiveBot,
  calculateObstaclePlacement, findSupportingSurface, isBottomAnchored, normalizeObstacleType,
  updateMovableObstacles, resetArena, getSafeArena3Spawn
} from './obstacles.js';
import { CLASSES } from './classes/index.js';
import { bot, botKeys, updateBotBrain, getActiveBots, balanceBotClasses, isBotEnabled, setBotEnabled, getBotDifficulty, setBotDifficulty, getBotCount, setBotCount } from './bot.js';
import { triggerCombatFeedBanner, triggerCombatFeedEvent, updateCombatFeed, isHazardName } from './ui/combatFeed.js';
import { WEAPONS, updateBullets, drawBullets, drawBarrelSmoke, shootWeapon, getMuzzlePosition, reloadWeapon, getWeaponAmmo, clearBulletCasings, drawSniperLaserSight, updateWeaponState, drawBurningEffects } from './weapons.js';
import { computeCrosshairAimHit } from './weapons/muzzleOcclusion.js';
import { extinguishCombatant } from './weapons/flamethrower.js';
import { evaluateSpawnSafety, findDynamicSafeSpawns } from './player/spawnSafety.js';
import { initPlayerLoadout, initArmoryUI, openArmory, closeArmory } from './loadout/index.js';
import {
  remotePlayer, networkState, wsState, initNetwork, disconnectNetwork, sendPlayerState, sendShootEvent,
  sendObstacleAdd, sendObstacleRemove, sendObstacleClear, sendObstacleUndo,
  sendArenaSwitch, updateRemotePlayer, sendBotsState, updateRemoteBots, sendReturnToLobby,
  isChatActive, openChat, closeChat, updateCursorVisibility, getActiveRemotePlayers,
  resetRemotePlayerMatchState, isMatchHost, isMatchClient, isMatchActive, shouldClientRunLocalBotFallback
} from './network.js';
import { flushNetworkQueue } from './networkQueue.js';
import { syncMpRosterUI } from './networkUI.js';
import {
  leftStick, rightStick, btnCluster, pockets,
  updateButtonLayout, updateMobileControlStates,
  handleDynamicActionButtonPress, triggerRightStickKick,
  checkRightStickFlickOrTap
} from './mobileControls.js';
import { uiManager, playUiClick, playUiHover, playUiPause, playUiResume } from './uiManager.js';
import { initAutoLandscapeFullscreen } from './ui/fullscreen.js';
import { initAudio, setAudioGameState, updateAudio } from './audio/index.js';
import { recordKill, recordDeath } from './progression.js';
import { initDeathmatch, updateDeathmatch, resetDeathmatchState, refreshDeathmatchParticipants, deathmatchState, isDeathmatchFFA } from './deathmatch/index.js';
import { initKillstreaks, initKillstreakSelectorUI, updateKillstreaks, drawKillstreakWorld, drawKillstreakHUD, registerKillstreakKill, resetKillstreak } from './killstreaks/index.js';
import { initPickups, resetPickups, updatePickups, drawPickupsWorld, drawPickupPrompt } from './pickup/index.js';
import { initLighting, updateLighting, drawLighting, drawShockwaves, drawCinematicVignette } from './lighting/index.js';
import { updateZombieSystem, drawZombieSystem, drawZombieHUD, getActiveZombies, isZombieModeActive, resetZombieState, sendZombiesState } from './zombie/index.js';
import { updateHazards, drawHazards, initHazardsForArena, checkBarrelKickInteraction } from './hazards/index.js';
import { initMenuShowcase, updateMenuShowcase, drawMenuShowcase, stopMenuShowcase, menuShowcaseState } from './menuShowcase.js';
import { startMenuPreloadGate } from './ui/menuPreloadGate.js';
import { initCallouts, resetCalloutMatchState, onPlayerDeathCallout, registerCalloutKill, updateCallouts, drawCallouts } from './callouts/index.js';
import {
  editorState,
  initObstacleEditorUI,
  renderEditorPalette,
  updateEditorPaletteHighlight,
  placeSelectedObstacle,
  handleEditorRightClick
} from './dev/obstacleEditor.js';
import {
  initWeaponEditorUI,
  updateWeaponEditorFreeze,
  weaponEditorState
} from './dev/weaponEditor.js';
import {
  updatePhysicsWatchdog,
  checkAndInitAutoPlaytest
} from './dev/physicsWatchdog.js';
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
  initDevPerfUI,
  syncDevPerfButtonUI
} from './dev/devPanel.js';
import {
  isPerfMonitorEnabled,
  beginFrame,
  endFrame,
  beginSection,
  endSection,
  drawMobilePerfHUD,
  initMobilePerfMonitor,
  notifyRoundStart,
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

export const BIOME_TELEPORT_TARGETS = {
  STADIUM: 0,
  DESERT: 800,
  WINTER: 1600,
  JUNGLE: 2400,
  HELL: 3200
};

export function teleportToDistance(meters) {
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

export function devSetClass(target) {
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

export function startRound() {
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
window.startRound = startRound;

let isMatchConcluding = false;
/**
 * Zakończenie rozgrywki i powrót do lobby (Odprawa taktyczna / Pokój meczu)
 */
export function concludeMatchAndReturnToLobby(options = {}) {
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
window.concludeMatchAndReturnToLobby = concludeMatchAndReturnToLobby;

// ==========================================
// STAN GRY I SYSTEM WYBORU KLAS POSTACI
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
if (typeof window !== 'undefined') {
  window.gameState = GAME_STATE.current;
  window.setGameState = setGameState;
  window.GAME_STATE = GAME_STATE;
  window.ARENA_CONFIGS = ARENA_CONFIGS;
  window.stopMenuShowcase = stopMenuShowcase;
  window.initMenuShowcase = initMenuShowcase;
}

export function selectPlayerClass(targetClass) {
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
window.selectPlayerClass = selectPlayerClass;

export function openClassSelect() {
  selectPlayerClass(player.gender || uiManager.selectedGender || 'male');
}
window.openClassSelect = openClassSelect;

const mpModal = document.getElementById('mp-modal') || document.getElementById('multi-panel') || document.querySelector('.mp-modal');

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

const _crosshairAimHit = { blocked: false, x: 0, y: 0, dist: 0, nx: 0, ny: 0, dangerClose: false, originX: 0, originY: 0 };
const _crosshairAimOpts = { clearanceRadius: 0, rpgSelfBlastRadius: 0, groundY: 1200 };

function drawCrosshair(ctx, x, y, customCol) {
  if (typeof x !== 'number' || isNaN(x)) return;

  const isEditorActive = !!(weaponEditorState?.isOpen);

  if (!isEditorActive) {
    // Ukryj celownik podczas rzutu granatem lub gdy broń jest schowana
    if (player.throwAnim && player.throwAnim.active) return;
    if (player.isHolstered || !player.currentWeapon || (typeof player.holsterWeight === 'number' && player.holsterWeight >= 0.5)) return;

    // Ukryj celownik w walce w zwarciu (broń biała)
    const isMeleeWeapon = !!(player.currentWeapon?.isMelee || player.currentWeapon?.id === 'MACHETE' || player.currentWeapon?.id === 'KNIFE' || player.currentWeapon?.id === 'AXE' || player.meleeState);
    if (isMeleeWeapon) return;

    // Na urządzeniach dotykowych ukryj celownik każdej broni, gdy prawy drążek jest nieużywany lub w trybie granatu
    if (isTouchDevice) {
      const isAimingWithStick = rightStick && rightStick.active && (typeof rightStick.power === 'number' ? rightStick.power > 0.05 : true) && rightStick.armedMode !== 'GRENADE';
      if (!isAimingWithStick) return;
    }
  }

  const col = customCol || '#ef4444';

  const kick = player.weaponKickback || 0;
  const rise = player.muzzleRise || 0;
  const spreadGap = Math.min(18, 4 + kick * 1.5 + rise * 16);

  ctx.save();
  ctx.strokeStyle = col;
  ctx.lineWidth = 1.5;

  ctx.beginPath();
  ctx.arc(x, y, 7 + spreadGap * 0.35, 0, Math.PI * 2);
  ctx.stroke();

  ctx.beginPath();
  ctx.moveTo(x - spreadGap - 7, y); ctx.lineTo(x - spreadGap, y);
  ctx.moveTo(x + spreadGap, y); ctx.lineTo(x + spreadGap + 7, y);
  ctx.moveTo(x, y - spreadGap - 7); ctx.lineTo(x, y - spreadGap);
  ctx.moveTo(x, y + spreadGap); ctx.lineTo(x, y + spreadGap + 7);
  ctx.stroke();

  ctx.fillStyle = col;
  ctx.beginPath();
  ctx.arc(x, y, 2, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function update() {
  const _pm = isPerfMonitorEnabled(), _u0 = _pm ? performance.now() : 0;
  let _uAi = 0, _uPhys = 0, _uGore = 0, _uProj = 0, _t = 0, _r0 = 0; ragdollPerf.enabled = _pm; ragdollPerf.accMs = 0;
  flushNetworkQueue();
  const currentArena = typeof getActiveArena === 'function' ? getActiveArena() : null;
  const gravMult = (typeof currentArena?.gravityMultiplier === 'number') ? currentArena.gravityMultiplier : 1.0;
  CONFIG.GRAVITY = 0.38 * gravMult;

  const isA5Active = (activeArenaId === 'ARENA_5' || activeArenaId === 'arena-5' || activeArenaId === 'PREFAB_TOWER');
  const isA4Active = (activeArenaId === 'ARENA_4' || activeArenaId === 'arena-4' || activeArenaId === 'OBSIDIAN_CALDERA' || activeArenaId === 'CALDERA' || activeArenaId === 'OBSIDIAN' || activeArenaId === 'KRATER' || activeArenaId === 'USS_TITAN' || activeArenaId === 'TITAN' || activeArenaId === 'LOTNISKOWIEC' || activeArenaId === 'ARMORED_TRAIN' || activeArenaId === 'SPACE_STATION' || activeArenaId === 'ARES');
  const isA3Active = (activeArenaId === 'ARENA_3' || activeArenaId === 'arena-3' || activeArenaId === 'ARENA_FOUNDRY');
  const isA2Active = (activeArenaId === 'ARENA_2' || activeArenaId === 'arena-2' || activeArenaId === 'ARENA_2_PANDORA' || activeArenaId === 'ARENA_2_SECTOR_X');
  const isA1Active = (activeArenaId === 'ARENA_1' || activeArenaId === 'arena-1' || activeArenaId === 'HALLELUJAH_MOUNTAINS');
  const effectiveGroundY = isA5Active
    ? ((typeof window !== 'undefined' && typeof window.arena5State?.currentFloorY === 'number') ? window.arena5State.currentFloorY : 1200)
    : (isA1Active ? (currentArena?.abyssDeathY ?? 3960) : (isA2Active ? 1600 : (isA3Active ? 1200 : (isA4Active ? 1200 : GROUND_Y))));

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
  const mpModalEl = document.getElementById('mp-modal');
  const devMenuEl = document.getElementById('dev-menu');
  const isMpOpen = mpModalEl && !mpModalEl.classList.contains('mp-modal-hidden');
  const isDevOpen = (devMenuEl && !devMenuEl.classList.contains('dev-menu-hidden')) || weaponEditorState.isOpen;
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
  const mainMeleeTargets = [...activeBots, ...activeRemotePlayers, ...activeZombies].filter(Boolean);

  if (_pm) { _t = performance.now(); _r0 = ragdollPerf.accMs; }
  if (player.isAiTestControlled) {
    const aiCombatants = [player, ...activeBots, ...activeRemotePlayers, ...activeZombies];
    updateBotBrain(null, activeBots[0] || null, effectiveGroundY, spawnGrass, player, aiCombatants);
    if (_pm) _uAi += Math.max(0, (performance.now() - _t) - (ragdollPerf.accMs - _r0));
  } else {
    updateMobileControlStates(player, leftStick, btnCluster);
    updatePlayer(keys, leftStick, effectiveGroundY, null, spawnGrass, player, mainMeleeTargets);
    if (_pm) _uPhys += Math.max(0, (performance.now() - _t) - (ragdollPerf.accMs - _r0));
  }
  sendPlayerState(player);

  updateParticles();
  updateJetpackParticles();
  updateMovableObstacles(effectiveGroundY);
  if (_pm) _t = performance.now(); updateGore(effectiveGroundY, ARENA_PLATFORMS, customObstacles); if (_pm) _uGore += performance.now() - _t;
  updateKillEffects((FRAME_DURATION / 1000) || (1 / 60));

  const headEntities = [player, ...activeBots, ...activeZombies, ...activeRemotePlayers];
  if (_pm) _t = performance.now(); updateSeveredHeads(headEntities, effectiveGroundY, ARENA_PLATFORMS); if (_pm) _uGore += performance.now() - _t;

  // Aktualizacja cyklu życia specyficznego dla aktywnej areny (np. spadające skały, łańcuchy, wózki)
  const activeArena = getActiveArena();
  activeArena?.update?.((FRAME_DURATION / 1000) || (1 / 60), headEntities);

  if (_pm) _t = performance.now(); checkPlayerPlatformLanding(player, effectiveGroundY); checkObstacleCollisions(null, effectiveGroundY, null, null); if (_pm) _uPhys += performance.now() - _t;

  // Aktualizacja logiki serii zabójstw (Killstreaks) oraz podnoszenia broni (Pickups)
  const curActiveBots = (typeof getActiveBots === 'function') ? getActiveBots() : (bot?.active ? [bot] : []);
  const curCombatants = [player, ...curActiveBots, ...activeRemotePlayers];
  if (typeof getActiveZombies === 'function') {
    curCombatants.push(...getActiveZombies());
  }
  updateKillstreaks((FRAME_DURATION / 1000) || (1 / 60), player, curCombatants);
  updatePickups((FRAME_DURATION / 1000) || (1 / 60), player, curCombatants, camera);

  // RESET SESJI POWIETRZNEJ JETPACKA DOPIERO PO WYLĄDOWANIU
  const curArenaObj = typeof getActiveArena === 'function' ? getActiveArena() : null;
  const hasNoFlatFloor = (curArenaObj?.id === 'arena-2' || activeArenaId === 'ARENA_2' || activeArenaId === 'ARENA_2_PANDORA' || activeArenaId === 'arena-2' || activeArenaId === 'ARENA_2_SECTOR_X' || curArenaObj?.id === 'arena-3' || activeArenaId === 'ARENA_3' || activeArenaId === 'arena-3' || activeArenaId === 'ARENA_FOUNDRY' || curArenaObj?.id === 'arena-4' || activeArenaId === 'ARENA_4' || activeArenaId === 'arena-4' || activeArenaId === 'ARMORED_TRAIN');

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

  const combatants = [player, ...activeBots, ...activeRemotePlayers];
  if (typeof getActiveZombies === 'function') {
    combatants.push(...getActiveZombies());
  }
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
  updateCallouts(1 / 60);
  if (_pm) { const _uRag = ragdollPerf.accMs + _uGore; recordUpdTimings(_uAi, _uPhys, _uRag, _uProj, Math.max(0, (performance.now() - _u0) - _uAi - _uPhys - _uRag - _uProj)); }
}

function draw() {
  // Podczas pobytu w menu przed rozpoczęciem gry renderujemy widowiskową walkę botów w tle
  const isSettingsInLiveMatch = ((GAME_STATE.current === 'SETTINGS' || GAME_STATE.current === 'ARMORY') && (GAME_STATE.previous === 'PAUSED' || GAME_STATE.previous === 'PLAYING'));
  const isGameLive = (GAME_STATE.current === 'PLAYING' || GAME_STATE.current === 'PAUSED' || isSettingsInLiveMatch);

  if (GAME_STATE.current === 'MENU' || (GAME_STATE.current === 'SETTINGS' && !isSettingsInLiveMatch)) {
    drawMenuShowcase(ctx, camera);
    return;
  }

  if (ctx) {
    ctx.fillStyle = '#000000';
    ctx.fillRect(0, 0, W, H);
  }
  if (!isGameLive) return;

  beginSection('bg');
  renderArenaBackground(ctx, camera);
  endSection('bg');

  applyCameraTransform(ctx, camera, W, H);

  const worldLeft = camera.x;
  const worldRight = camera.x + (camera.viewWidth || (W / camera.zoom));
  const worldWidth = worldRight - worldLeft;

  const isArena5Active = (activeArenaId === 'ARENA_5' || activeArenaId === 'arena-5' || activeArenaId === 'PREFAB_TOWER');
  const isArena4Active = (activeArenaId === 'ARENA_4' || activeArenaId === 'arena-4' || activeArenaId === 'OBSIDIAN_CALDERA' || activeArenaId === 'CALDERA' || activeArenaId === 'OBSIDIAN' || activeArenaId === 'KRATER' || activeArenaId === 'USS_TITAN' || activeArenaId === 'TITAN' || activeArenaId === 'LOTNISKOWIEC' || activeArenaId === 'ARMORED_TRAIN');
  const isArena2Active = (activeArenaId === 'ARENA_2' || activeArenaId === 'ARENA_2_PANDORA' || activeArenaId === 'arena-2' || activeArenaId === 'ARENA_2_SECTOR_X');
  const isArena3Active = (activeArenaId === 'ARENA_3' || activeArenaId === 'ARENA_FOUNDRY' || activeArenaId === 'arena-3');
  const isArena1Active = (activeArenaId === 'ARENA_1' || activeArenaId === 'arena-1' || activeArenaId === 'HALLELUJAH_MOUNTAINS');
  const effectiveDrawGroundY = isArena5Active
    ? ((typeof window !== 'undefined' && typeof window.arena5State?.currentFloorY === 'number') ? window.arena5State.currentFloorY : 1200)
    : (isArena1Active ? 3960 : (isArena2Active ? 1600 : (isArena3Active ? 1200 : (isArena4Active ? 1200 : GROUND_Y))));

  beginSection('fx_obstacles');
  if (!isArena1Active && !isArena2Active && !isArena3Active && !isArena4Active && !isArena5Active) {
    drawGround(ctx, worldLeft, worldWidth);
  }
  drawDistanceMarkers(ctx, worldLeft, worldRight);
  drawObstacles(ctx, GROUND_Y);
  endSection('fx_obstacles');

  beginSection('fx_particles');
  drawParticles(ctx);
  endSection('fx_particles');

  beginSection('fx_decals');
  drawBloodDecals(ctx);
  endSection('fx_decals');

  if (editorState.active) {
    if (editorState.snapToGrid) {
      ctx.save();
      const step = editorState.gridSize;
      const startX = Math.floor(worldLeft / step) * step;
      const endX = Math.ceil(worldRight / step) * step;
      const startY = Math.floor((camera.y - H / camera.zoom - GROUND_Y) / step) * step + GROUND_Y;
      const endY = Math.ceil((camera.y + H / camera.zoom - GROUND_Y) / step) * step + GROUND_Y;

      // Punkty siatki wyrównane do linii bazowej gruntu (GROUND_Y)
      ctx.fillStyle = 'rgba(0, 229, 255, 0.15)';
      for (let gx = startX; gx <= endX; gx += step) {
        for (let gy = startY; gy <= endY; gy += step) {
          if (gy === GROUND_Y) {
            ctx.fillStyle = 'rgba(16, 185, 129, 0.50)';
            ctx.fillRect(gx - 1.5, gy - 1.5, 3, 3);
            ctx.fillStyle = 'rgba(0, 229, 255, 0.15)';
          } else {
            ctx.fillRect(gx - 1, gy - 1, 2, 2);
          }
        }
      }
      ctx.restore();
    }

    if (editorState.selectedType) {
      const def = getObstacleDef(editorState.selectedType);
      if (def) {
        const worldX = camera.x + mouseState.screenX / camera.zoom;
        const worldY = camera.y + mouseState.screenY / camera.zoom;
        const placement = calculateObstaclePlacement(def, worldX, worldY, {
          snapToGrid: editorState.snapToGrid,
          gridSize: editorState.gridSize,
          groundY: GROUND_Y,
          surfaceSnapActive: editorState.surfaceSnap,
          snapThreshold: editorState.snapThreshold
        });

        const px = placement.x;
        const py = placement.y;
        const w = placement.w;
        const h = placement.h;
        const isSnapped = placement.isSnappedToSurface;

        ctx.save();
        ctx.globalAlpha = 0.65;
        drawSingleObstacleByType(ctx, def.type, px, py, w, h, GROUND_Y);

        ctx.strokeStyle = isSnapped ? '#10b981' : '#00e5ff';
        ctx.lineWidth = isSnapped ? 2.2 : 1.8;
        ctx.setLineDash([4, 4]);
        ctx.strokeRect(px - 2, py - 2, w + 4, h + 4);
        ctx.setLineDash([]);

        // Efekt podglądu przylegania do podłoża / platformy (Bottom Anchor Contact)
        if (isSnapped) {
          ctx.strokeStyle = '#34d399';
          ctx.lineWidth = 3;
          ctx.beginPath();
          ctx.moveTo(px - 3, py + h);
          ctx.lineTo(px + w + 3, py + h);
          ctx.stroke();
        }

        ctx.font = 'bold 10px monospace';
        ctx.fillStyle = isSnapped ? '#34d399' : '#00e5ff';
        ctx.textAlign = 'center';
        const magnetBadge = isSnapped ? ` [SNAP: ${placement.surfaceName || 'POWIERZCHNIA'}]` : '';
        ctx.fillText(`${def.name} (${w}x${h})${magnetBadge}`, px + w / 2, py - 6);
        ctx.restore();
      }
    }
  }

  beginSection('fx_bullets');
  drawBullets(ctx);
  endSection('fx_bullets');

  beginSection('fx_projectiles');
  drawProjectiles(ctx);
  endSection('fx_projectiles');

  beginSection('fx_jetpack');
  const activeBots = (typeof getActiveBots === 'function') ? getActiveBots() : (bot.active ? [bot] : []);
  const activeRemotePlayers = (typeof getActiveRemotePlayers === 'function') ? getActiveRemotePlayers() : (remotePlayer?.active ? [remotePlayer] : []);
  drawSeveredHeads(ctx, [player, ...activeBots, ...activeRemotePlayers]);
  drawJetpackParticles(ctx);
  endSection('fx_jetpack');

  beginSection('players');
  // Celownik laserowy snajperki Barrett .50 w stylu Soldat
  const isAimingWithStick = rightStick && rightStick.active && (typeof rightStick.power === 'number' ? rightStick.power > 0.05 : true) && rightStick.armedMode !== 'GRENADE';
  const isThrowingGrenade = !!(player.throwAnim && player.throwAnim.active);
  const isWeaponHolstered = !!(player.isHolstered || !player.currentWeapon || (typeof player.holsterWeight === 'number' && player.holsterWeight >= 0.5));

  const shouldDrawPlayerSniperLaser = !isThrowingGrenade && !isWeaponHolstered && (!isTouchDevice || isAimingWithStick);

  if (shouldDrawPlayerSniperLaser) {
    drawSniperLaserSight(ctx, player);
  }
  // Celowniki snajperskie botow i zdalnego gracza niewidoczne dla lokalnego gracza

  // Trajektoria balistyczna rzutu bronią miotaną (granatem) - białe kropki Soldat
  const isStickGrenadeAim = !!(rightStick && rightStick.active && rightStick.armedMode === 'GRENADE' && (typeof rightStick.power === 'number' ? rightStick.power > 0.03 : true));
  const isAnimGrenadeAim = !!(player.throwAnim && player.throwAnim.active && player.throwAnim.aiming);

  if (!player.isDead && (isStickGrenadeAim || isAnimGrenadeAim)) {
    const throwPower = isAnimGrenadeAim
      ? (player.throwAnim.power || 1.0)
      : Math.min(1.8, Math.max(0.6, (rightStick.power || 0.5) * 1.3));
    drawGrenadeTrajectory(ctx, player, player.aimX, player.aimY, throwPower, GROUND_Y);
  }

  drawPlayer(ctx, GROUND_Y, player);
  drawPlayerMarker(ctx, player);

  const isFfaMatch = (typeof isDeathmatchFFA === 'function' && isDeathmatchFFA()) || (wsState?.connected && wsState.mode === 'FFA');
  const nameplateOpts = {
    localPlayer: player,
    camera,
    isMobile: isTouchDevice,
    isFFA: isFfaMatch
  };

  for (const rp of activeRemotePlayers) {
    drawPlayer(ctx, GROUND_Y, rp);
    drawPlayerNameplate(ctx, rp, nameplateOpts);
  }

  for (const b of activeBots) {
    drawPlayer(ctx, GROUND_Y, b);
    drawPlayerNameplate(ctx, b, nameplateOpts);
  }
  endSection('players');

  beginSection('fx_gore');
  // Renderowanie efektów gore (krew w locie, odcięte głowy, urwane kończyny, upuszczona broń)
  drawGore(ctx);
  drawKillEffects(ctx, camera);
  endSection('fx_gore');

  beginSection('fx_pickups');
  drawPickupsWorld(ctx, camera);
  endSection('fx_pickups');

  if (isZombieModeActive()) {
    beginSection('fx_zombies'); drawZombieSystem(ctx, camera); endSection('fx_zombies');
  }

  beginSection('fx_misc');

  drawBurningEffects(ctx, [player, ...activeBots, ...activeRemotePlayers, ...(typeof getActiveZombies === 'function' ? getActiveZombies() : [])], null);
  drawBarrelSmoke(ctx);

  const devMenuEl = document.getElementById('dev-menu');
  const modalEl = document.getElementById('mp-modal') || mpModal;
  const isDevOpenForCrosshair = devMenuEl && !devMenuEl.classList.contains('dev-menu-hidden');
  const isMpOpenForCrosshair = modalEl && !modalEl.classList.contains('mp-modal-hidden');
  const isEditorActive = !!(weaponEditorState?.isOpen);
  const isEditorFreezeActive = !!(weaponEditorState?.isOpen && weaponEditorState?.freezeAim);

  let shouldDrawCrosshair = !player.isDead && !isDevOpenForCrosshair && !isMpOpenForCrosshair && !isChatActive && GAME_STATE.current === 'PLAYING';
  const isMeleeCombat = !!(player.currentWeapon?.isMelee || player.currentWeapon?.id === 'MACHETE' || player.currentWeapon?.id === 'KNIFE' || player.currentWeapon?.id === 'AXE' || player.meleeState);
  if (isThrowingGrenade || isWeaponHolstered || isMeleeCombat || (rightStick && rightStick.armedMode === 'GRENADE')) shouldDrawCrosshair = false;
  if (isTouchDevice && !isAimingWithStick) shouldDrawCrosshair = false;

  // Wymuś widoczność celownika w trybie edytora broni i zamrożonego celowania
  if (!player.isDead && isEditorActive) {
    if (isEditorFreezeActive) {
      // W zamrożonym celowaniu rysuj celownik w pozie celowania (AIM)
      shouldDrawCrosshair = (weaponEditorState.previewPose === 'AIM');
    } else {
      shouldDrawCrosshair = true;
    }
  }

  if (shouldDrawCrosshair) {
    if (isEditorFreezeActive && weaponEditorState?.previewPose === 'AIM') {
      const muzzle = getMuzzlePosition(player, player.currentWeapon);
      const chX = muzzle.muzzleX + Math.cos(muzzle.barrelAngle) * 300;
      const chY = muzzle.muzzleY + Math.sin(muzzle.barrelAngle) * 300;
      drawCrosshair(ctx, chX, chY);
    } else {
      const isRpg = !!(player.currentWeapon && player.currentWeapon.id === 'RPG7');
      _crosshairAimOpts.clearanceRadius = isRpg ? 7.5 : 0;
      _crosshairAimOpts.rpgSelfBlastRadius = isRpg ? 145 : 0;
      _crosshairAimOpts.groundY = effectiveDrawGroundY;
      computeCrosshairAimHit(player, player.aimX, player.aimY, _crosshairAimOpts, _crosshairAimHit);
      drawCrosshair(ctx, _crosshairAimHit.x, _crosshairAimHit.y, _crosshairAimHit.dangerClose ? '#f97316' : null);
    }
  }
  endSection('fx_misc');

  // Renderowanie elementów areny na pierwszym planie (np. łańcuchy, ołtarz, stemple)
  beginSection('fg');
  renderArenaForeground(ctx, camera);
  endSection('fg');

  beginSection('fx_hazards');
  drawHazards(ctx, camera);
  endSection('fx_hazards');

  beginSection('fx_lighting');
  const isDebugCol = (typeof isDebugCollidersEnabled === 'function') ? isDebugCollidersEnabled() : DEBUG_COLLIDERS;
  if (isDebugCol && typeof drawDebugColliders === 'function') {
    drawDebugColliders(ctx, effectiveDrawGroundY, player, { activeBots, remotePlayer });
  }

  drawShockwaves(ctx, camera);
  drawLighting(ctx, camera, activeArenaId);
  drawArenaOverscrollMaskAndFrame(ctx, camera, activeArenaId);
  endSection('fx_lighting');

  ctx.restore();

  beginSection('fx_vignette');
  drawCinematicVignette(ctx);
  if (isZombieModeActive()) drawZombieHUD(ctx);

  if (isDebugCol && (typeof window !== 'undefined' && !!window.DEBUG_MODE)) {
    ctx.save();
    ctx.font = 'bold 11px monospace';
    ctx.strokeStyle = '#000000';
    ctx.lineWidth = 2.5;
    ctx.fillStyle = '#ffffff';
    const dbgTxt = 'LINIE KOLIZJI: WŁ (PRZERYWANA BIAŁA LINIA) [F1 / ~ / DEV]';
    ctx.strokeText(dbgTxt, 16, 24);
    ctx.fillText(dbgTxt, 16, 24);
    ctx.restore();
  }
  endSection('fx_vignette');

  beginSection('hud');
  const isMatchRunning = (GAME_STATE.current === 'PLAYING' || GAME_STATE.current === 'PAUSED' || (GAME_STATE.current === 'SETTINGS' && GAME_STATE.previous !== 'MENU'));
  if (isMatchRunning) {
    drawHUD(ctx, player, leftStick, btnCluster, rightStick, null, false, { activeArenaId, arenaScore, bot, remotePlayer });
    const currentActiveBots = (typeof getActiveBots === 'function') ? getActiveBots() : (bot.active ? [bot] : []);
    const activeRemotes = (typeof getActiveRemotePlayers === 'function') ? getActiveRemotePlayers() : (remotePlayer.active ? [remotePlayer] : []);
    const combatants = [player, ...currentActiveBots, ...activeRemotes];
    if (typeof getActiveZombies === 'function') {
      combatants.push(...getActiveZombies());
    }
    drawKillstreakWorld(ctx, camera, combatants, player);
    drawKillstreakHUD(ctx, canvas, player);
    drawCallouts(ctx, camera, canvas);
    drawPickupPrompt(ctx, camera, isTouchDevice);
  }

  if (editorState.active) {
    ctx.save();
    const bannerW = 500;
    const bannerH = 26;
    const bannerX = (W - bannerW) / 2;
    const bannerY = H - 38;

    ctx.fillStyle = 'rgba(15, 23, 42, 0.90)';
    ctx.strokeStyle = 'rgba(0, 229, 255, 0.45)';
    ctx.lineWidth = 1.2;
    if (ctx.roundRect) ctx.roundRect(bannerX, bannerY, bannerW, bannerH, 6);
    else ctx.rect(bannerX, bannerY, bannerW, bannerH);
    ctx.fill();
    ctx.stroke();

    ctx.font = 'bold 10px monospace';
    ctx.textAlign = 'center';
    ctx.strokeStyle = '#050810';
    ctx.lineWidth = 2.5;
    ctx.fillStyle = '#00e5ff';
    const currentToolLabel = editorState.selectedType ? `[NARZĘDZIE: ${getObstacleDef(editorState.selectedType)?.name || editorState.selectedType}]` : '[WYBIERZ PRZESZKODĘ Z MENU DEV]';
    const edTxt = `EDYTOR: ${currentToolLabel} | LPM: Postaw | PPM: Usuń/Anuluj | Ctrl+Z: Cofnij`;
    ctx.strokeText(edTxt, W / 2, bannerY + 17);
    ctx.fillText(edTxt, W / 2, bannerY + 17);
    ctx.restore();
  }
  endSection('hud');

  drawMobilePerfHUD(ctx);
}

const TICK_MS = 1000 / 60; // 16.666667 ms (stały krok fizyki: dokładnie 60 Hz)
const MAX_DELTA = 75;      // Zabezpieczenie przed spiralą opóźnień przy lagach lub uśpieniu karty
let accumulator = 0;
let lastTime = 0;

// Automatyczna ciągła adaptacja do częstotliwości odświeżania monitora gracza (60Hz / 75Hz / 90Hz / 120Hz / 144Hz / 240Hz)
let detectedRefreshRate = 60;
let refreshSampleCount = 0;
let refreshSampleSum = 0;

function loop(now) {
  requestAnimationFrame(loop);
  beginFrame(now);
  const frameLoopStartTime = (typeof performance !== 'undefined') ? performance.now() : Date.now();
  const currentTime = (typeof now === 'number' && now > 0) ? now : performance.now();
  if (lastTime === 0) {
    lastTime = currentTime;
    beginSection('update');
    update();
    endSection('update');
    draw();
    endFrame();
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
  endFrame();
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

if (typeof window !== 'undefined') {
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

requestAnimationFrame(loop);
