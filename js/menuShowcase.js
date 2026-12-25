// =========================================================================
// MENUSHOWCASE.JS - ŻYWY ZEWIASZ ROZGRYWKI W TLE MENU GŁÓWNEGO (LIVE MENU SHOWCASE)
// Rotacja po 5 arenach, hot-drop botów, pre-symulacja (pre-warm 45 klatek),
// kamera akcji (director camera) oraz taktyczny efekt przejścia (Tactical Feed Cut).
// ZERO ctx.shadowBlur, stałe 60 FPS w Chrome, brak emotikonów.
// =========================================================================

import { 
  bots, 
  getActiveBots, 
  setBotEnabled, 
  isBotEnabled, 
  getBotCount, 
  setBotCount, 
  applyBotClassAndConfig, 
  updateBotBrain 
} from './bot.js';
import { deathmatchState } from './deathmatch/state.js';
import { drawPlayer } from './player/renderer.js';
import { evaluateSpawnSafety, findDynamicSafeSpawns } from './player/spawnSafety.js';
import { extinguishCombatant } from './weapons/flamethrower.js';
import { checkPlayerPlatformLanding } from './obstacles/playerPhysics.js';
import { 
  switchArena, 
  activeArenaId, 
  drawObstacles, 
  ARENA_PLATFORMS, 
  customObstacles 
} from './obstacles.js';
import { 
  updateBullets, 
  bullets, 
  drawBullets, 
  drawBurningEffects 
} from './weapons.js';
import {
  updateProjectiles,
  activeProjectiles,
  drawProjectiles
} from './projectiles.js';
import {
  updateParticles, 
  drawParticles, 
  updateJetpackParticles, 
  drawJetpackParticles 
} from './world/state.js';
import { 
  updateGore, 
  drawGore, 
  drawBloodDecals 
} from './world/gore.js';
import { clearAllVisualEffects } from './player/matchReset.js';
import {
  resetMenuShowcaseGlitch,
  shouldFreezeMenuShowcaseFrame,
  drawMenuShowcaseGlitchTransition
} from './menuShowcaseGlitch.js';
import { 
  updateLighting, 
  drawLighting, 
  drawShockwaves, 
  drawCinematicVignette 
} from './lighting/index.js';
import { 
  renderArenaBackground, 
  renderArenaForeground, 
  getActiveArena 
} from './renderer.js';
import { 
  camera, 
  getCanvasLogicalWidth, 
  getCanvasLogicalHeight, 
  setCameraArenaId,
  calculateMenuShowcaseZoom,
  getArenaCameraProfile,
  computeArenaMinZoom,
  computeEffectiveCameraBounds,
  isMobileDevice,
  getCameraGroundY
} from './camera.js';
import { resetCameraImpulses } from './camera/impulse.js';
import { updateArena2 } from './arenas/arena2/state.js';
import { updateArena3 } from './arenas/arena3.js';

// Cykl aren: wszystkie 4 aktywne areny
export const SHOWCASE_ARENAS = ['ARENA_2', 'ARENA_3', 'ARENA_4', 'ARENA_5'];

export const SHOWCASE_ARENA_CONFIG = {
  ARENA_2: {
    id: 'ARENA_2',
    name: 'TOKSYCZNE SCIEKI // SEKTOR X',
    tag: 'LIVE FEED // SEKTOR 02: TOKSYCZNE SCIEKI',
    deathY: 2240,
    safeFloorY: 1360,
    minX: 1600,
    maxX: 2480,
    centerX: 2040,
    centerY: 1300,
    zoom: 0.86,
    hasBall: false,
    spawns: [
      { x: 1660, y: 1288, facing: 1, classKey: 'RAPTOR', team: 'CYAN' },
      { x: 1780, y: 1288, facing: 1, classKey: 'STRIKER', team: 'CYAN' },
      { x: 1920, y: 1288, facing: 1, classKey: 'ENFORCER', team: 'CYAN' },
      { x: 2080, y: 1288, facing: -1, classKey: 'ENFORCER', team: 'ORANGE' },
      { x: 2220, y: 1288, facing: -1, classKey: 'STRIKER', team: 'ORANGE' },
      { x: 2380, y: 1288, facing: -1, classKey: 'RAPTOR', team: 'ORANGE' }
    ]
  },
  ARENA_3: {
    id: 'ARENA_3',
    name: 'MILITARNA DŻUNGLA // ZAPOMNIANY SEKTOR',
    tag: 'LIVE FEED // SEKTOR 03: MILITARNA DŻUNGLA',
    deathY: 1350,
    safeFloorY: 1000,
    minX: 1600,
    maxX: 2800,
    centerX: 2200,
    centerY: 950,
    zoom: 0.86,
    hasBall: false,
    spawns: [
      { x: 1820, y: 928, facing: 1, classKey: 'RAPTOR', team: 'CYAN' },
      { x: 1980, y: 928, facing: 1, classKey: 'STRIKER', team: 'CYAN' },
      { x: 2120, y: 928, facing: 1, classKey: 'ENFORCER', team: 'CYAN' },
      { x: 2280, y: 928, facing: -1, classKey: 'ENFORCER', team: 'ORANGE' },
      { x: 2420, y: 928, facing: -1, classKey: 'STRIKER', team: 'ORANGE' },
      { x: 2580, y: 928, facing: -1, classKey: 'RAPTOR', team: 'ORANGE' }
    ]
  },
  ARENA_4: {
    id: 'ARENA_4',
    name: 'OBSIDIAN CALDERA // KRATER MAGMOWY',
    tag: 'LIVE FEED // SEKTOR 04: OBSIDIAN CALDERA',
    deathY: 1400,
    safeFloorY: 960,
    minX: 700,
    maxX: 2500,
    centerX: 1600,
    centerY: 850,
    zoom: 0.86,
    hasBall: false,
    spawns: [
      { x: 1000, y: 968, facing: 1, classKey: 'RAPTOR', team: 'CYAN' },
      { x: 1450, y: 448, facing: 1, classKey: 'STRIKER', team: 'CYAN' },
      { x: 1480, y: 848, facing: 1, classKey: 'ENFORCER', team: 'CYAN' },
      { x: 1720, y: 848, facing: -1, classKey: 'ENFORCER', team: 'ORANGE' },
      { x: 1750, y: 448, facing: -1, classKey: 'STRIKER', team: 'ORANGE' },
      { x: 2200, y: 968, facing: -1, classKey: 'RAPTOR', team: 'ORANGE' }
    ]
  },
  ARENA_5: {
    id: 'ARENA_5',
    name: 'PREFABRYKATOR ORBITALNY // SEKTOR 05',
    tag: 'LIVE FEED // SEKTOR 05: PREFABRYKATOR ORBITALNY',
    deathY: 1450,
    safeFloorY: 1200,
    minX: 200,
    maxX: 1400,
    centerX: 800,
    centerY: 950,
    zoom: 0.84,
    hasBall: false,
    spawns: [
      { x: 350, y: 1128, facing: 1, classKey: 'RAPTOR', team: 'CYAN' },
      { x: 550, y: 1128, facing: 1, classKey: 'STRIKER', team: 'CYAN' },
      { x: 720, y: 1128, facing: 1, classKey: 'ENFORCER', team: 'CYAN' },
      { x: 880, y: 1128, facing: -1, classKey: 'ENFORCER', team: 'ORANGE' },
      { x: 1050, y: 1128, facing: -1, classKey: 'STRIKER', team: 'ORANGE' },
      { x: 1250, y: 1128, facing: -1, classKey: 'RAPTOR', team: 'ORANGE' }
    ]
  }
};

const ARENA_CYCLE_DURATION = 9.5; // Czas bitwy na arenie przed zacieciem i zmiana sektora
const TRANSITION_OUT_DURATION = 0.28; // 280ms zaciecia sygnalu (stutter freeze + slice tear)
const TRANSITION_IN_DURATION = 0.34; // 340ms dociagniecia sygnalu nowej areny (de-glitch lock-in)
const TRANSITION_TOTAL_DURATION = TRANSITION_OUT_DURATION + TRANSITION_IN_DURATION;

// Parametry filmowej kamery reżyserskiej w menu głównym (odporne na niestabilny dt)
const CAMERA_MIN_HOLD_SEC = 4.6;      // Minimalny czas utrzymania celu (histereza 4-6 s)
const CAMERA_DEATH_LINGER_SEC = 1.2;  // Spokojne zatrzymanie w miejscu eliminacji (1.0-1.4 s)
const CAMERA_POS_LERP_60HZ = 0.032;   // Miękki lerp wykładniczy na tick 60 Hz (0.025-0.045)
const CAMERA_ZOOM_LERP_60HZ = 0.026;  // Łagodna interpolacja przybliżenia
const CAMERA_MAX_STEP_PX_60HZ = 10.0; // Twardy limit prędkości panningu (8-12 px/tick)
const CAMERA_MAX_ZOOM_STEP_60HZ = 0.0035; // Twardy limit zmiany zoomu (<= 0.004/tick)

export const menuShowcaseState = {
  active: false,
  initialized: false,
  currentArenaId: 'ARENA_2',
  arenaTimer: 0,
  totalTime: 0,
  savedSettings: {
    botEnabled: true,
    botCount: 1
  },
  transition: {
    phase: 'NONE', // 'NONE', 'OUT', 'IN'
    timer: 0,
    hasSwapped: false,
    nextArenaId: 'ARENA_2'
  },
  badge: {
    text: '',
    timer: 0
  },
  camera: {
    initialized: false,
    currentX: 1800,
    currentY: 950,
    targetX: 1800,
    targetY: 950,
    currentZoom: 0.86,
    targetZoom: 0.86,
    focusBotIndex: -1,
    holdTimer: 0,
    lingerTimer: 0,
    lastFocusX: 1800,
    lastFocusY: 950
  }
};

export function isMenuShowcaseActive() {
  return menuShowcaseState.active;
}

/**
 * Rozmieszcza boty na kluczowych centralnych platformach danej mapy
 */
export function deployShowcaseBots(arenaId) {
  const config = SHOWCASE_ARENA_CONFIG[arenaId] || SHOWCASE_ARENA_CONFIG.ARENA_2;
  const activeBots = getActiveBots();
  const spawns = config.spawns;

  for (let i = 0; i < spawns.length && i < activeBots.length; i++) {
    const b = activeBots[i];
    const sp = spawns[i];
    if (!b || !sp) continue;

    applyBotClassAndConfig(b, sp.classKey, sp.team);
    b.difficulty = 'hard';

    b.x = sp.x + (Math.random() - 0.5) * 40;
    b.y = sp.y;
    b.vx = (Math.random() - 0.5) * 2;
    b.vy = 0;
    b.facing = sp.facing;

    // Podwyższona wytrzymałość dla widowiskowych, ciągłych starć w menu
    b.hp = 220;
    b.maxHp = 220;
    b.hasVest = true;
    b.vestHp = 100;
    b.vestMaxHp = 100;
    b.hasHelmet = true;
    b.helmetHits = 2;

    b.isDead = false;
    b.isAcidDying = false;
    b.acidDeath = null;
    b.respawnTimer = 0;
    b.spawnProtectionTimer = 0;
    b.frozen = false;
    b.decisionTimer = 0;

    b.jetFuel = 100;
    b.jetMax = 100;
    b.isJetpacking = false;

    if (b.ammo) {
      for (const wKey of Object.keys(b.ammo)) {
        if (b.ammo[wKey]) {
          b.ammo[wKey].currentAmmo = b.ammo[wKey].magSize || 30;
          b.ammo[wKey].reserveAmmo = 999;
          b.ammo[wKey].isReloading = false;
        }
      }
    }
    b.reloadTimer = 0;
    b.shootCooldown = Math.floor(Math.random() * 8);
  }
}

/**
 * Wykonuje pre-symulację w tle (pre-warm ~45 klatek),
 * aby gracz po mignięciu od razu widział toczącą się bitwę w locie.
 */
export function runPreWarmSimulation(arenaId, frameCount = 45) {
  const config = SHOWCASE_ARENA_CONFIG[arenaId] || SHOWCASE_ARENA_CONFIG.ARENA_2;
  const effectiveGroundY = config.deathY + 100;
  const activeBots = getActiveBots();

  // Oczyszczenie starych pocisków i rakiet
  if (Array.isArray(bullets)) bullets.length = 0;
  if (Array.isArray(activeProjectiles)) activeProjectiles.length = 0;

  const dt = 1 / 60;
  for (let step = 0; step < frameCount; step++) {
    // 1. Decyzje sztucznej inteligencji i fizyka botów
    for (let i = 0; i < activeBots.length; i++) {
      const b = activeBots[i];
      if (!b || !b.active || b.isDead) continue;
      updateBotBrain(null, null, effectiveGroundY, null, b, activeBots);
      checkPlayerPlatformLanding(b, effectiveGroundY);
    }

    // 2. Balistyka pocisków i rakiet
    updateBullets(effectiveGroundY, ARENA_PLATFORMS, null, activeBots);
    updateProjectiles(effectiveGroundY, ARENA_PLATFORMS, customObstacles, activeBots, null);

    // 3. Mechaniki specyficzne dla map
    if (arenaId === 'ARENA_2') {
      try { updateArena2(dt, activeBots); } catch (_) {}
    } else if (arenaId === 'ARENA_3') {
      try { updateArena3(dt, activeBots); } catch (_) {}
    } else {
      try {
        const curArena = getActiveArena();
        if (curArena && typeof curArena.update === 'function') {
          curArena.update(dt, activeBots);
        }
      } catch (_) {}
    }
  }
}

function isShowcaseBotAlive(bot) {
  return !!(bot && bot.active && !bot.isDead && !(bot.acidDeath && bot.acidDeath.dissolved));
}

function getSafeShowcaseBounds(arenaId, zoom, canvasWidth, canvasHeight) {
  const profile = getArenaCameraProfile(arenaId);
  const isMobile = isMobileDevice();
  const minZoom = computeArenaMinZoom(profile, canvasWidth, canvasHeight, isMobile);
  const safeZoom = Math.max(minZoom, zoom);
  const viewWidth = canvasWidth / safeZoom;
  const viewHeight = canvasHeight / safeZoom;
  const groundFloor = getCameraGroundY();
  const eff = computeEffectiveCameraBounds(
    profile, canvasWidth, canvasHeight, viewWidth, viewHeight, safeZoom,
    groundFloor, 1200, null, false
  );
  return {
    minCamX: eff.minCamX,
    maxCamX: eff.maxCamX,
    minCamY: eff.minCamY,
    maxCamY: eff.maxCamY,
    minZoom,
    safeZoom,
    viewWidth,
    viewHeight
  };
}

function pickShowcaseFocusBotIndex(activeBots, excludeIndex = -1) {
  if (!Array.isArray(activeBots) || activeBots.length === 0) return -1;
  const aliveIndices = [];
  for (let i = 0; i < activeBots.length; i++) {
    if (isShowcaseBotAlive(activeBots[i])) aliveIndices.push(i);
  }
  if (aliveIndices.length === 0) return -1;
  const otherIndices = (excludeIndex >= 0 && aliveIndices.length > 1)
    ? aliveIndices.filter(idx => idx !== excludeIndex)
    : aliveIndices;
  return otherIndices[Math.floor(Math.random() * otherIndices.length)];
}

/**
 * Filmowa kamera reżyserska dla Live Menu Showcase (jedyne źródło prawdy w MENU).
 * - Stabilne śledzenie wybranego bota z histerezą (min. 4.6 s utrzymania celu)
 * - Po śmierci celu kamera zostaje w miejscu eliminacji przez 1.2 s (linger)
 * - Wstępny clamp (targetX, targetY, targetZoom) przed interpolacją (brak odbić od krawędzi)
 * - Miękkie wygładzanie wykładnicze odporne na dt + twardy limit prędkości (px/tick, zoom/tick)
 * - Zero wstrząsów i impulsów kamery w menu
 */
export function updateDirectorCamera(arenaId, dt = 1 / 60, activeBots = getActiveBots(), snap = false) {
  const config = SHOWCASE_ARENA_CONFIG[arenaId] || SHOWCASE_ARENA_CONFIG.ARENA_2;
  const canvasWidth = (typeof getCanvasLogicalWidth === 'function') ? getCanvasLogicalWidth() : 1920;
  const canvasHeight = (typeof getCanvasLogicalHeight === 'function') ? getCanvasLogicalHeight() : 1080;
  const safeDt = Number.isFinite(dt) ? Math.max(0, Math.min(dt, 0.05)) : (1 / 60);
  const tickScale = safeDt * 60;
  const camState = menuShowcaseState.camera;

  const baseZoom = calculateMenuShowcaseZoom(canvasWidth, canvasHeight, arenaId, config);
  const baseBounds = getSafeShowcaseBounds(arenaId, baseZoom, canvasWidth, canvasHeight);
  const minZoom = baseBounds.minZoom;

  if (snap || !camState.initialized) {
    const startIdx = pickShowcaseFocusBotIndex(activeBots, -1);
    camState.focusBotIndex = startIdx;
    camState.holdTimer = 0;
    camState.lingerTimer = 0;

    if (startIdx >= 0 && activeBots[startIdx]) {
      const b = activeBots[startIdx];
      camState.lastFocusX = b.x + (b.w || 24) * 0.5;
      camState.lastFocusY = Math.min(b.y + (b.h || 70) * 0.45, config.safeFloorY + 40);
    } else {
      camState.lastFocusX = config.centerX;
      camState.lastFocusY = config.centerY;
    }

    const desiredZoom = Math.max(minZoom, Math.min(1.6, baseZoom * (startIdx >= 0 ? 1.03 : 1.0)));
    const targetBounds = getSafeShowcaseBounds(arenaId, desiredZoom, canvasWidth, canvasHeight);
    const clampedTargetX = Math.max(targetBounds.minCamX, Math.min(targetBounds.maxCamX, camState.lastFocusX - targetBounds.viewWidth * 0.5));
    const clampedTargetY = Math.max(targetBounds.minCamY, Math.min(targetBounds.maxCamY, camState.lastFocusY - targetBounds.viewHeight * 0.54));

    camState.targetZoom = desiredZoom;
    camState.currentZoom = desiredZoom;
    camState.targetX = clampedTargetX;
    camState.targetY = clampedTargetY;
    camState.currentX = clampedTargetX;
    camState.currentY = clampedTargetY;
    camState.initialized = true;
  } else {
    const currentBot = (camState.focusBotIndex >= 0 && Array.isArray(activeBots))
      ? activeBots[camState.focusBotIndex]
      : null;

    if (isShowcaseBotAlive(currentBot)) {
      camState.lastFocusX = currentBot.x + (currentBot.w || 24) * 0.5;
      camState.lastFocusY = Math.min(currentBot.y + (currentBot.h || 70) * 0.45, config.safeFloorY + 40);
      camState.lingerTimer = 0;
      camState.holdTimer += safeDt;

      if (camState.holdTimer >= CAMERA_MIN_HOLD_SEC) {
        const nextIdx = pickShowcaseFocusBotIndex(activeBots, camState.focusBotIndex);
        if (nextIdx >= 0) {
          camState.focusBotIndex = nextIdx;
        }
        camState.holdTimer = 0;
      }
    } else {
      // Cel wyeliminowany: płynne zatrzymanie (linger) bez nagłego przeskoku
      camState.lingerTimer += safeDt;
      if (camState.lingerTimer >= CAMERA_DEATH_LINGER_SEC) {
        const nextIdx = pickShowcaseFocusBotIndex(activeBots, camState.focusBotIndex);
        camState.focusBotIndex = nextIdx;
        camState.lingerTimer = 0;
        camState.holdTimer = 0;
        if (nextIdx < 0) {
          camState.lastFocusX = config.centerX;
          camState.lastFocusY = config.centerY;
        }
      }
    }

    const focusLocked = isShowcaseBotAlive(activeBots[camState.focusBotIndex]);
    const desiredZoom = Math.max(minZoom, Math.min(1.6, baseZoom * (focusLocked ? 1.03 : 1.0)));
    const zoomAlpha = 1 - Math.pow(1 - CAMERA_ZOOM_LERP_60HZ, tickScale);
    const rawDz = (desiredZoom - camState.currentZoom) * zoomAlpha;
    const maxDz = CAMERA_MAX_ZOOM_STEP_60HZ * tickScale;
    const dz = Math.max(-maxDz, Math.min(maxDz, rawDz));
    camState.targetZoom = desiredZoom;
    camState.currentZoom = Math.max(minZoom, Math.min(1.6, camState.currentZoom + dz));

    // Wstępny clamp celu do bezpiecznych granic areny PRZED interpolacją
    const targetBounds = getSafeShowcaseBounds(arenaId, desiredZoom, canvasWidth, canvasHeight);
    const clampedFocusX = Math.max(config.minX, Math.min(config.maxX, camState.lastFocusX));
    const clampedFocusY = Math.min(camState.lastFocusY, config.safeFloorY + 40);
    const clampedTargetX = Math.max(targetBounds.minCamX, Math.min(targetBounds.maxCamX, clampedFocusX - targetBounds.viewWidth * 0.5));
    const clampedTargetY = Math.max(targetBounds.minCamY, Math.min(targetBounds.maxCamY, clampedFocusY - targetBounds.viewHeight * 0.54));

    camState.targetX = clampedTargetX;
    camState.targetY = clampedTargetY;

    // Miękka interpolacja wykładnicza + twardy limit prędkości (px/tick)
    const posAlpha = 1 - Math.pow(1 - CAMERA_POS_LERP_60HZ, tickScale);
    let dx = (clampedTargetX - camState.currentX) * posAlpha;
    let dy = (clampedTargetY - camState.currentY) * posAlpha;
    const dist = Math.hypot(dx, dy);
    const maxStep = CAMERA_MAX_STEP_PX_60HZ * tickScale;
    if (dist > maxStep && dist > 0) {
      const ratio = maxStep / dist;
      dx *= ratio;
      dy *= ratio;
    }

    camState.currentX += dx;
    camState.currentY += dy;

    // Końcowy clamp względem bieżącego zoomu (zero pustych pasów przy krawędziach)
    const curBounds = getSafeShowcaseBounds(arenaId, camState.currentZoom, canvasWidth, canvasHeight);
    camState.currentX = Math.max(curBounds.minCamX, Math.min(curBounds.maxCamX, camState.currentX));
    camState.currentY = Math.max(curBounds.minCamY, Math.min(curBounds.maxCamY, camState.currentY));
  }

  camera.zoom = camState.currentZoom;
  camera.targetZoom = camState.targetZoom;
  camera.minZoom = minZoom;
  camera.viewWidth = canvasWidth / camState.currentZoom;
  camera.viewHeight = canvasHeight / camState.currentZoom;
  camera.x = camState.currentX;
  camera.y = camState.currentY;
  camera.targetX = camState.targetX;
  camera.targetY = camState.targetY;
  camera._initialized = true;

  // Całkowite wyzerowanie wstrząsów i impulsów kamery w menu showcase
  resetCameraImpulses();
  camera.shakeIntensity = 0;
  camera.shakeDecay = 0;
  camera.shakeX = 0;
  camera.shakeY = 0;
}

export function updateStationaryCamera(arenaId) {
  updateDirectorCamera(arenaId, 1 / 60, getActiveBots(), true);
}

/**
 * Uruchamia Live Menu Showcase
 */
export function startMenuShowcase() {
  if (menuShowcaseState.active) return;

  if (typeof window !== 'undefined') {
    window.isMenuShowcase = true;
  }

  menuShowcaseState.active = true;
  menuShowcaseState.initialized = true;
  menuShowcaseState.totalTime = 0;
  menuShowcaseState.arenaTimer = 0;

  // Zapamiętaj ustawienia gracza bez ich nadpisywania w localStorage
  menuShowcaseState.savedSettings.botEnabled = (typeof isBotEnabled === 'function') ? isBotEnabled() : true;
  menuShowcaseState.savedSettings.botCount = (typeof getBotCount === 'function') ? getBotCount() : 1;

  // Włącz 6 botów na potrzeby showcase z flagą skipStorage
  setBotEnabled(true, { skipStorage: true });
  setBotCount(6, { skipStorage: true });

  // Wybierz losową arenę startową
  const randomIdx = Math.floor(Math.random() * SHOWCASE_ARENAS.length);
  const startArena = SHOWCASE_ARENAS[randomIdx];
  menuShowcaseState.currentArenaId = startArena;

  const config = SHOWCASE_ARENA_CONFIG[startArena];
  menuShowcaseState.badge.text = config.tag;
  menuShowcaseState.badge.timer = 0;

  // Załaduj mapę
  try {
    switchArena(startArena, null, getActiveBots());
    if (typeof setCameraArenaId === 'function') {
      setCameraArenaId(startArena);
    }
  } catch (_) {}

  if (deathmatchState) {
    deathmatchState.active = false;
    deathmatchState.matchPhase = 'ACTIVE';
  }

  deployShowcaseBots(startArena);
  runPreWarmSimulation(startArena, 45);

  // Natychmiastowe, czyste ustawienie kamery reżyserskiej na nowej arenie
  updateDirectorCamera(startArena, 1 / 60, getActiveBots(), true);
}

export function initMenuShowcase() {
  startMenuShowcase();
}

/**
 * Zatrzymuje Live Menu Showcase i przywraca stan gracza
 */
export function stopMenuShowcase() {
  if (!menuShowcaseState.active && !window?.isMenuShowcase) return;

  if (typeof window !== 'undefined') {
    window.isMenuShowcase = false;
  }

  menuShowcaseState.active = false;
  menuShowcaseState.initialized = false;
  menuShowcaseState.transition.phase = 'NONE';
  resetMenuShowcaseGlitch(0);
  menuShowcaseState.camera.initialized = false;
  menuShowcaseState.camera.focusBotIndex = -1;
  menuShowcaseState.camera.holdTimer = 0;
  menuShowcaseState.camera.lingerTimer = 0;

  // Przywróć oryginalne ustawienia bota gracza
  try {
    setBotEnabled(menuShowcaseState.savedSettings.botEnabled, { skipStorage: true });
    setBotCount(menuShowcaseState.savedSettings.botCount, { skipStorage: true });
  } catch (_) {}

  // Wyczyść pociski, krew, plamy i ślady ze zwiastuna
  clearAllVisualEffects();
  if (camera) {
    camera._initialized = false;
  }
}

/**
 * Główna pętla aktualizacji Live Menu Showcase
 */
export function updateMenuShowcase(dt = 1 / 60) {
  if (!menuShowcaseState.active) {
    startMenuShowcase();
  }

  const safeDt = Number.isFinite(dt) ? Math.max(0, Math.min(dt, 0.05)) : (1 / 60);
  menuShowcaseState.totalTime += safeDt;
  menuShowcaseState.arenaTimer += safeDt;
  menuShowcaseState.badge.timer += safeDt;

  const currentArenaId = menuShowcaseState.currentArenaId || 'ARENA_2';
  const config = SHOWCASE_ARENA_CONFIG[currentArenaId] || SHOWCASE_ARENA_CONFIG.ARENA_2;
  const effectiveGroundY = config.deathY + 100;
  const activeBots = getActiveBots();

  // -------------------------------------------------------------------------
  // 1. ZARZĄDZANIE CYKLEM AREN I CZYSTYM PRZEJŚCIEM (DARK CURTAIN CROSSFADE)
  // -------------------------------------------------------------------------
  if (menuShowcaseState.arenaTimer >= ARENA_CYCLE_DURATION && menuShowcaseState.transition.phase === 'NONE') {
    menuShowcaseState.transition.phase = 'OUT';
    menuShowcaseState.transition.timer = 0;
    menuShowcaseState.transition.hasSwapped = false;
    resetMenuShowcaseGlitch(menuShowcaseState.totalTime + 1);

    const available = SHOWCASE_ARENAS.filter(id => id !== currentArenaId);
    const nextArena = available[Math.floor(Math.random() * available.length)] || 'ARENA_2';
    menuShowcaseState.transition.nextArenaId = nextArena;
  }

  let swappedArenaThisTick = false;
  if (menuShowcaseState.transition.phase === 'OUT') {
    menuShowcaseState.transition.timer += safeDt;
    // W pełni zasłonięty ekran (alpha === 1.0): bezpieczna podmiana mapy i reset kamery
    if (menuShowcaseState.transition.timer >= TRANSITION_OUT_DURATION && !menuShowcaseState.transition.hasSwapped) {
      menuShowcaseState.transition.hasSwapped = true;
      swappedArenaThisTick = true;
      const nextId = menuShowcaseState.transition.nextArenaId;
      menuShowcaseState.currentArenaId = nextId;

      clearAllVisualEffects();
      try {
        switchArena(nextId, null, activeBots);
        if (typeof setCameraArenaId === 'function') {
          setCameraArenaId(nextId);
        }
      } catch (_) {}

      if (deathmatchState) {
        deathmatchState.active = false;
        deathmatchState.matchPhase = 'ACTIVE';
      }

      deployShowcaseBots(nextId);
      runPreWarmSimulation(nextId, 45);
      updateDirectorCamera(nextId, safeDt, activeBots, true);

      const nextConfig = SHOWCASE_ARENA_CONFIG[nextId];
      menuShowcaseState.badge.text = nextConfig.tag;
      menuShowcaseState.badge.timer = 0;

      menuShowcaseState.transition.phase = 'IN';
      menuShowcaseState.transition.timer = TRANSITION_OUT_DURATION;
    }
  } else if (menuShowcaseState.transition.phase === 'IN') {
    menuShowcaseState.transition.timer += safeDt;
    if (menuShowcaseState.transition.timer >= TRANSITION_TOTAL_DURATION) {
      menuShowcaseState.transition.phase = 'NONE';
      menuShowcaseState.transition.timer = 0;
      menuShowcaseState.arenaTimer = 0;
      resetMenuShowcaseGlitch(menuShowcaseState.totalTime);
    }
  }

  // Po podmianie areny w tej samej klatce kończymy tick, aby nie rysować starych danych
  if (swappedArenaThisTick) {
    return;
  }

  // -------------------------------------------------------------------------
  // 2. AKTUALIZACJA BOTÓW (AGRESJA BOT VS BOT & SZYBKI RESPAWN)
  // -------------------------------------------------------------------------
  for (let i = 0; i < activeBots.length; i++) {
    const b = activeBots[i];
    if (!b || !b.active) continue;

    // Szybki respawn zabitego bota (50 klatek), aby arena nigdy nie pustoszała
    if (b.isDead || (b.acidDeath && b.acidDeath.dissolved)) {
      b.respawnTimer = (b.respawnTimer || 50) - 1;
      if (b.respawnTimer <= 0) {
        // Respawn na bezpiecznym punkcie platformy (bez ognia, przepaści, kwasu ani wody)
        const sps = config.spawns;
        const curArena = getActiveArena();
        const safeShowcaseSpawns = sps.filter(cand => evaluateSpawnSafety(cand, curArena, b, effectiveGroundY).safe);
        const pool = safeShowcaseSpawns.length > 0 ? safeShowcaseSpawns : findDynamicSafeSpawns(curArena, b, effectiveGroundY, sps);
        const spRaw = sps[i % sps.length];
        const sp = pool.length > 0 ? pool[i % pool.length] : spRaw;
        applyBotClassAndConfig(b, spRaw.classKey || sp.classKey, spRaw.team || sp.team);
        b.difficulty = 'hard';
        b.x = sp.x;
        b.y = sp.y;
        b.vx = 0;
        b.vy = 0;
        b.hp = 220;
        b.maxHp = 220;
        b.hasVest = true;
        b.vestHp = 100;
        b.vestMaxHp = 100;
        b.hasHelmet = true;
        b.helmetHits = 2;
        b.isDead = false;
        extinguishCombatant(b);
        b.isAcidDying = false;
        b.acidDeath = null;
        b.respawnTimer = 0;
        b.decisionTimer = 0;
        b.jetFuel = 100;
        if (b.ammo) {
          for (const wKey of Object.keys(b.ammo)) {
            if (b.ammo[wKey]) {
              b.ammo[wKey].currentAmmo = b.ammo[wKey].magSize || 30;
              b.ammo[wKey].reserveAmmo = 999;
              b.ammo[wKey].isReloading = false;
            }
          }
        }
      }
      continue;
    }

    if (b.acidDeath && b.acidDeath.active) {
      continue;
    }

    // Zabezpieczenie przed wypadnięciem pod mapę
    if (b.y > (config.safeFloorY + 110)) {
      b.botKeys.up = true;
      b.isJetpacking = true;
      b.vy = Math.min(b.vy, -8.0);
    }
    if (b.y > (config.deathY - 40)) {
      const sps = config.spawns;
      const curArena = getActiveArena();
      const safeShowcaseSpawns = sps.filter(cand => evaluateSpawnSafety(cand, curArena, b, effectiveGroundY).safe);
      const sp = safeShowcaseSpawns.length > 0 ? safeShowcaseSpawns[i % safeShowcaseSpawns.length] : sps[i % sps.length];
      extinguishCombatant(b);
      b.x = sp.x;
      b.y = sp.y;
      b.vx = 0;
      b.vy = -4.5;
      b.isJetpacking = true;
    }

    // Granice poziome
    if (b.x < config.minX) {
      b.x = config.minX;
      b.vx = Math.max(2.5, b.vx + 2.5);
      b.botKeys.left = false;
      b.botKeys.right = true;
    } else if (b.x > config.maxX) {
      b.x = config.maxX;
      b.vx = Math.min(-2.5, b.vx - 2.5);
      b.botKeys.right = false;
      b.botKeys.left = true;
    }

    // AI walki bot vs bot (humanPlayer = null, allCombatants = activeBots)
    updateBotBrain(null, null, effectiveGroundY, null, b, activeBots);
    checkPlayerPlatformLanding(b, effectiveGroundY);
  }

  // -------------------------------------------------------------------------
  // 3. FIZYKA POCISKÓW, CZĄSTECZEK I OŚWIETLENIA
  // -------------------------------------------------------------------------
  updateBullets(effectiveGroundY, ARENA_PLATFORMS, null, activeBots);
  updateProjectiles(effectiveGroundY, ARENA_PLATFORMS, customObstacles, activeBots, null);

  updateParticles();
  updateJetpackParticles();
  updateGore(effectiveGroundY, ARENA_PLATFORMS, customObstacles);
  updateLighting(safeDt);

  // Aktualizacja mechanik mapy
  if (currentArenaId === 'ARENA_2') {
    try { updateArena2(safeDt, activeBots); } catch (_) {}
  } else if (currentArenaId === 'ARENA_3') {
    try { updateArena3(safeDt, activeBots); } catch (_) {}
  } else {
    try {
      const curArena = getActiveArena();
      if (curArena && typeof curArena.update === 'function') {
        curArena.update(safeDt, activeBots);
      }
    } catch (_) {}
  }

  // -------------------------------------------------------------------------
  // 4. FILMOWA KAMERA REŻYSERSKA (JEDYNE ŹRÓDŁO PRAWDY W MENU)
  // -------------------------------------------------------------------------
  updateDirectorCamera(currentArenaId, safeDt, activeBots, false);
}

/**
 * Renderuje Live Menu Showcase w przestrzeni Canvas
 */
export function drawMenuShowcase(ctx, camera) {
  if (!ctx || !camera) return;

  const canvasWidth = (typeof getCanvasLogicalWidth === 'function') ? getCanvasLogicalWidth() : ctx.canvas.width;
  const canvasHeight = (typeof getCanvasLogicalHeight === 'function') ? getCanvasLogicalHeight() : ctx.canvas.height;
  const currentArenaId = menuShowcaseState.currentArenaId || 'ARENA_2';
  const config = SHOWCASE_ARENA_CONFIG[currentArenaId] || SHOWCASE_ARENA_CONFIG.ARENA_2;
  const effectiveGroundY = config.deathY + 100;
  const activeBots = getActiveBots();

  // Żelazna gwarancja 60 FPS: zero shadowBlur
  ctx.shadowBlur = 0;

  const trans = menuShowcaseState.transition;
  const isFrozenGlitch = shouldFreezeMenuShowcaseFrame(trans, TRANSITION_OUT_DURATION);

  // -------------------------------------------------------------------------
  // 1. TŁO I GEOMETRIA ARENY W PRZESTRZENI ŚWIATA (POMIJANE NA KLATKACH ZACIĘCIA)
  // -------------------------------------------------------------------------
  if (!isFrozenGlitch) {
    renderArenaBackground(ctx, camera);

    ctx.save();
    ctx.shadowBlur = 0;
    ctx.scale(camera.zoom, camera.zoom);
    ctx.translate(-camera.x, -camera.y);

    // Platformy i geometria areny
    drawObstacles(ctx, effectiveGroundY);
    renderArenaForeground(ctx, camera);

    // Cząsteczki, krew, smugi pocisków i rakiet
    drawParticles(ctx);
    drawBloodDecals(ctx);
    drawBullets(ctx);
    drawProjectiles(ctx);

    // Postacie botów bojowych (bez HUD-a, bez pasków zdrowia, bez celowników)
    for (let i = 0; i < activeBots.length; i++) {
      const b = activeBots[i];
      if (b && b.active && !b.isDead) {
        drawPlayer(ctx, effectiveGroundY, b);
      }
    }

    drawBurningEffects(ctx, activeBots, null);
    drawGore(ctx);
    drawJetpackParticles(ctx);
    drawShockwaves(ctx, camera);
    drawLighting(ctx, camera, currentArenaId);

    ctx.restore();

    // Winieta kinowa na krawędziach
    ctx.shadowBlur = 0;
    drawCinematicVignette(ctx);
  }

  // -------------------------------------------------------------------------
  // 2. TAKTYCZNE ZACIĘCIE EKRANU PRZY ZMIANIE MAPY (SLICE TEAR + RGB + SCANLINES)
  // -------------------------------------------------------------------------
  if (trans.phase !== 'NONE') {
    drawMenuShowcaseGlitchTransition(
      ctx,
      canvasWidth,
      canvasHeight,
      trans,
      TRANSITION_OUT_DURATION,
      TRANSITION_IN_DURATION
    );
  }

  // -------------------------------------------------------------------------
  // 3. DYSKRETNY NAPIS W LEWYM DOLNYM ROGU (LIVE FEED INDICATOR)
  // -------------------------------------------------------------------------
  const badgeTimer = menuShowcaseState.badge.timer;
  if (badgeTimer < 3.8) {
    const fadeAlpha = (badgeTimer > 3.0) 
      ? Math.max(0.0, 1.0 - (badgeTimer - 3.0) / 0.8) 
      : Math.min(1.0, badgeTimer / 0.25);

    if (fadeAlpha > 0.01) {
      ctx.save();
      ctx.globalAlpha = fadeAlpha;

      const badgeX = 24;
      const badgeY = canvasHeight - 34;
      const badgeH = 22;
      const isMobile = canvasWidth < 768;
      const fontSize = isMobile ? 9.5 : 11;
      const text = menuShowcaseState.badge.text || config.tag;

      ctx.font = `700 ${fontSize}px Orbitron, Rajdhani, monospace`;
      const textMetrics = ctx.measureText(text);
      const badgeW = textMetrics.width + 36;

      // Półprzezroczysty podkład
      ctx.fillStyle = 'rgba(6, 11, 20, 0.78)';
      ctx.fillRect(badgeX, badgeY, badgeW, badgeH);

      // Subtelny obrys
      ctx.strokeStyle = 'rgba(0, 229, 255, 0.35)';
      ctx.lineWidth = 1;
      ctx.strokeRect(badgeX, badgeY, badgeW, badgeH);

      // Migająca czerwona kropka REC/LIVE
      const dotBlink = Math.sin(menuShowcaseState.totalTime * 7) > 0;
      ctx.fillStyle = dotBlink ? '#ef4444' : '#7f1d1d';
      ctx.beginPath();
      ctx.arc(badgeX + 11, badgeY + badgeH * 0.5, 3.5, 0, Math.PI * 2);
      ctx.fill();

      // Tekst wskaźnika
      ctx.fillStyle = '#e0f2fe';
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.fillText(text, badgeX + 22, badgeY + badgeH * 0.5 + 0.5);

      ctx.restore();
    }
  }
}
