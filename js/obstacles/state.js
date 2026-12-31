// =========================================================================
// OBSTACLES.JS - WIELOPOZIOMOWE WYSPY ARENY I OBSŁUGA KOLIZJI PLATFORM
// =========================================================================

import { CONFIG, ARENA_LEFT, ARENA_RIGHT, START_X, ARENA_WIDTH } from '../config.js';
import {
  triggerScreenShake, spawnJetpackSparks,
  resolveSegmentCollision, distToSegment, triggerHitstop,
  spawnBodyGibs, spawnBloodSpurt, spawnDroppedWeapon, spawnGroundPuff,
  registerWorldObstacles, setActiveArenaId, GROUND_Y, world,
  isGroundAt, resetGroundSegments, resetColliders, JUNGLE_CANYON_PROFILE,
  LEFT_MASSIF_AND_RAMP_PROFILE, CENTRAL_HILL_PROFILE, RIGHT_MASSIF_PROFILE,
  getCaveCeilingY, getCaveCeilingInfo, drawCaveTerrain,
  LOWER_CAVERN_FLOOR, LOWER_CAVERN_SHELVES, getLowerCavernCeilingY,
  clearGore, clearWorldParticles
} from '../world.js';
import { clearExplosionParticles, clearBulletCasings } from '../particles.js';
import { groundMatchCombatants } from '../player/spawnGrounder.js';
import { calculateArena5Zoom, getCanvasLogicalWidth, getCanvasLogicalHeight, isMobileDevice } from '../camera.js';
import { spawnLightShockwave } from '../lighting/index.js';

var _arenaResetCallbacks = [];
export function registerArenaResetCallback(cb) {
  if (!_arenaResetCallbacks) _arenaResetCallbacks = [];
  if (typeof cb === 'function' && !_arenaResetCallbacks.includes(cb)) {
    _arenaResetCallbacks.push(cb);
  }
}
import { getActiveArena, setActiveArena, ARENAS, onArenaChange } from '../arenas/index.js';
import arena2, {
  ARENA_2_PLATFORMS, ARENA_2_CONFIG, ARENA_2_PANDORA_PLATFORMS,
  applyPandoraUpdraft, checkPandoraUpdraft, ARENA_CYBER_STADIUM_PLATFORMS, ARENA_CYBER_STADIUM_BARRICADES,
  ARENA_2_BRIDGES, resetArena2Bridges, ARENA_2_COVERS, ARENA_2_BARRELS,
  ARENA_2_SUPPLY, ACID_SURGE_SYSTEM
} from '../arenas/arena2.js';
import arena3, {
  ARENA_3_PLATFORMS, ARENA_3_CUSTOM_OBJECTS, GROUND_LEFT_POINTS,
  GROUND_RIGHT_POINTS, LEFT_OVAL_POINTS, RIGHT_OVAL_POINTS,
  getSafeArena3Spawn, isArena3SpawnSafe, getSafeSurfaceBelow
} from '../arenas/arena3.js';
import { initDeathmatch, resetDeathmatchState, deathmatchState, deathmatchConfig, isDeathmatchFFA } from '../deathmatch/index.js';
import { balanceBotClasses, getActiveBots } from '../bot.js';
import { resetPickups } from '../pickup/index.js';
import { restorePlayerArmoryLoadout } from '../loadout/index.js';
import { resetZombieState } from '../zombie/index.js';

export {
  ARENA_2_PLATFORMS, ARENA_2_CONFIG, ARENA_2_PANDORA_PLATFORMS, applyPandoraUpdraft, checkPandoraUpdraft,
  ARENA_CYBER_STADIUM_PLATFORMS, ARENA_CYBER_STADIUM_BARRICADES, ARENA_2_BRIDGES, resetArena2Bridges,
  ARENA_2_COVERS, ARENA_2_BARRELS, ARENA_2_SUPPLY, ACID_SURGE_SYSTEM, ARENA_3_PLATFORMS, ARENA_3_CUSTOM_OBJECTS,
  getActiveArena, setActiveArena, ARENAS, onArenaChange,
  getSafeArena3Spawn, isArena3SpawnSafe, getSafeSurfaceBelow
};

export const obstacles = [];
export const customObstacles = [];
export let _activePlayer = null;
export let _activeBot = null;
export function setActiveBot(b) { _activeBot = b; }
export function setActiveEntities(_ballUnused, p, botObj) {
  if (p) _activePlayer = p;
  if (botObj) _activeBot = botObj;
}

var _onSpawnHitSparks = null;
export function registerHitSparkCallback(fn) { _onSpawnHitSparks = fn; }
export function spawnObstacleSparks(x, y, nx = 0, ny = -1, count = 4) {
  if (typeof _onSpawnHitSparks === 'function') {
    _onSpawnHitSparks(x, y, nx, ny, count);
  }
}

import { normalizeObstacleType, isBottomAnchored } from './palette.js';
import {
  refreshActivePolygonCache as _refreshPolygonCacheInDAG,
  getActivePolygonPlatforms,
  getActivePolygonCovers,
  hasActiveClosedPolygons,
  getPolygonWalkableSurfaceInfoAtX
} from './polygonCollision.js';
export { getActivePolygonPlatforms, getActivePolygonCovers, hasActiveClosedPolygons };

/**
 * Znajduje najbliższą powierzchnię (platformę, grunt lub przeszkodę) pod dolną krawędzią obiektu w zasięgu snapThreshold.
 */
export function findSupportingSurface(px, bottomY, w, h, groundY = GROUND_Y, snapThreshold = 16, platforms = ARENA_PLATFORMS, obstacles = customObstacles, rawBottomY = null) {
  if (snapThreshold <= 0) return null;

  const minOverlap = Math.min(6, w * 0.25);
  const candidates = [];

  const checkCandidate = (surfaceY, type, name = '') => {
    const dist1 = Math.abs(bottomY - surfaceY);
    const dist2 = (rawBottomY !== null && rawBottomY !== undefined) ? Math.abs(rawBottomY - surfaceY) : dist1;
    const dist = Math.min(dist1, dist2);

    if (dist <= snapThreshold) {
      candidates.push({ y: surfaceY, dist, type, name });
    }
  };

  // 1. Grunt (GROUND_Y) – sprawdzamy tylko jeśli segment podłoża jest nienaruszony
  if (typeof isGroundAt !== 'function' || isGroundAt(px + w * 0.5)) {
    checkCandidate(groundY, 'ground', 'Grunt');
  }

  // 2. Platformy areny (ARENA_PLATFORMS)
  if (Array.isArray(platforms)) {
    for (const plat of platforms) {
      if (!plat || plat.solid === false || plat.isWall) continue;
      const platLeft = plat.x;
      const platRight = plat.x + plat.w;
      const overlap = Math.min(px + w, platRight) - Math.max(px, platLeft);

      if (overlap >= minOverlap) {
        const platTopY = (plat.isClosedPolygon || plat.isSlope || plat.type === 'ramp' || plat.surfacePoints)
          ? getPlatformSurfaceY(plat, px + w * 0.5, groundY)
          : (plat.y !== undefined ? plat.y : (groundY - plat.relY));
        if (typeof platTopY === 'number' && !Number.isNaN(platTopY)) {
          checkCandidate(platTopY, 'platform', plat.name || plat.type || 'Platforma');

          if (plat.props && Array.isArray(plat.props)) {
            for (const prop of plat.props) {
              if (prop.type === 'altar_pedestal') {
                const propLeft = plat.x + (prop.rx || 0);
                const propRight = propLeft + prop.w;
                const propOverlap = Math.min(px + w, propRight) - Math.max(px, propLeft);
                if (propOverlap >= minOverlap) {
                  const propTopY = platTopY - prop.h;
                  checkCandidate(propTopY, 'prop', 'Piedestał Ołtarza');
                }
              }
            }
          }
        }
      }
    }
  }

  // 3. Postawione przeszkody (customObstacles)
  if (Array.isArray(obstacles)) {
    for (const obs of obstacles) {
      if (!obs || obs.team || obs.holeCx !== undefined || obs.id?.startsWith('goal') || obs.type === 'goal') {
        continue;
      }
      const obsLeft = obs.x;
      const obsRight = obs.x + obs.w;
      const overlap = Math.min(px + w, obsRight) - Math.max(px, obsLeft);

      if (overlap >= minOverlap) {
        const obsTopY = obs.y !== undefined ? obs.y : (groundY - obs.relY);

        if (obs.type === 'metal_ramp_left') {
          const cx = px + w / 2;
          const t = Math.max(0, Math.min(1, (cx - obs.x) / obs.w));
          const rampY = obsTopY + t * obs.h;
          checkCandidate(rampY, 'ramp', 'Rampa Lewa');
        } else if (obs.type === 'metal_ramp_right') {
          const cx = px + w / 2;
          const t = Math.max(0, Math.min(1, (cx - obs.x) / obs.w));
          const rampY = obsTopY + (1 - t) * obs.h;
          checkCandidate(rampY, 'ramp', 'Rampa Prawa');
        } else {
          checkCandidate(obsTopY, 'obstacle', obs.name || obs.type || 'Przeszkoda');
        }
      }
    }
  }

  if (candidates.length === 0) return null;

  candidates.sort((a, b) => a.dist - b.dist || a.y - b.y);
  return candidates[0];
}

/**
 * Oblicza dokładne współrzędne położenia obiektu w edytorze uwzględniając siatkę, Bottom Anchor i Surface Magnet.
 */
export function calculateObstaclePlacement(def, worldX, worldY, options = {}) {
  if (!def) {
    return {
      x: Math.round(worldX),
      y: Math.round(worldY),
      w: 40,
      h: 20,
      bottomY: Math.round(worldY) + 20,
      isSnappedToSurface: false,
      surfaceY: null,
      surfaceName: ''
    };
  }

  const snapToGrid = options.snapToGrid !== undefined ? options.snapToGrid : true;
  const gridSize = options.gridSize || 20;
  const groundY = options.groundY !== undefined ? options.groundY : (typeof GROUND_Y === 'number' ? GROUND_Y : 500);
  const snapThreshold = options.surfaceSnapActive === false ? 0 : (options.snapThreshold !== undefined ? options.snapThreshold : 16);
  const platforms = options.platforms || ARENA_PLATFORMS;
  const obstacles = options.obstacles || customObstacles;

  const norm = normalizeObstacleType(def.type);
  let defaultW = 40;
  let defaultH = 20;
  if (norm === 'ammo_depot') {
    defaultW = 32;
    defaultH = 24;
  } else if (norm === 'sandbags') {
    defaultW = 48;
    defaultH = 24;
  }
  const w = (def.w && def.w > 0) ? def.w : defaultW;
  const h = (def.h && def.h > 0) ? def.h : defaultH;

  // 1. Wyrównanie poziome X (wyśrodkowane wokół kursora)
  const rawX = worldX - w / 2;
  const px = snapToGrid ? Math.round(rawX / gridSize) * gridSize : Math.round(rawX);

  // 2. Wyrównanie pionowe Y (Bottom Anchor dla obiektów stojących, Top Anchor dla platform)
  const isBottom = isBottomAnchored(def);
  const rawBottom = worldY + h / 2;
  const rawTop = worldY - h / 2;
  let py;

  if (isBottom) {
    // Obiekty stojące na ziemi / platformach: przyciągaj DOLNĄ krawędź (y + h) do linii siatki Y
    if (snapToGrid) {
      const snappedBottom = Math.round((rawBottom - groundY) / gridSize) * gridSize + groundY;
      py = snappedBottom - h;
    } else {
      py = Math.round(worldY - h / 2);
    }
  } else if (def.anchor === 'center') {
    if (snapToGrid) {
      const snappedCenter = Math.round((worldY - groundY) / gridSize) * gridSize + groundY;
      py = snappedCenter - h / 2;
    } else {
      py = Math.round(worldY - h / 2);
    }
  } else {
    // Platformy / kładki (np. catwalk): przyciągaj GÓRNĄ krawędź chodu (y) do linii siatki Y
    if (snapToGrid) {
      const snappedTop = Math.round((rawTop - groundY) / gridSize) * gridSize + groundY;
      py = snappedTop;
    } else {
      py = Math.round(worldY - h / 2);
    }
  }

  // 3. Inteligentne przyciąganie do powierzchni (Surface Snapping / Magnet)
  // Sprawdź czy pod dolną krawędzią znajduje się platforma lub grunt w odległości < snapThreshold
  let isSnappedToSurface = false;
  let surfaceY = null;
  let surfaceName = '';

  if (snapThreshold > 0) {
    const bottomY = py + h;
    const surface = findSupportingSurface(px, bottomY, w, h, groundY, snapThreshold, platforms, obstacles, rawBottom);
    if (surface) {
      // Ustaw pionową pozycję obiektu dokładnie tak, aby jego dolna krawędź przylegała do krawędzi platformy:
      // object.y = platform.y - object.height;
      py = surface.y - h;
      isSnappedToSurface = true;
      surfaceY = surface.y;
      surfaceName = surface.name;
    }
  }

  return {
    x: px,
    y: py,
    w,
    h,
    bottomY: py + h,
    isSnappedToSurface,
    surfaceY,
    surfaceName
  };
}

export function clearCustomObstacles() {
  customObstacles.length = 0;
}

export function undoCustomObstacle() {
  return customObstacles.pop();
}

export function setCustomObstacles(newList) {
  customObstacles.length = 0;
  obstacles.length = 0;
  if (Array.isArray(newList)) {
    for (const obs of newList) {
      if (obs) {
        const norm = normalizeObstacleType(obs.type);
        if (!obs.w || obs.w <= 0) {
          obs.w = norm === 'ammo_depot' ? 32 : (norm === 'sandbags' ? 48 : 40);
        }
        if (!obs.h || obs.h <= 0) {
          obs.h = norm === 'ammo_depot' ? 24 : (norm === 'sandbags' ? 24 : 20);
        }
        if (norm === 'ammo_depot') {
          if (obs.isPickup === undefined) obs.isPickup = true;
          if (obs.isInteractable === undefined) obs.isInteractable = true;
        }
        customObstacles.push(obs);
        obstacles.push(obs);
      }
    }
  }
}

// ARENA 2 & ARENA 3 geometrie i obiekty zaimportowane autonomicznie z js/arenas/arena2.js i arena3.js
export const ARENA_FOUNDRY_WALLS = [
  // 1. Lewa pionowa ściana mostu skalnego przy wejściu do lewego szybu / rampy
  // Od szczytu mostu (y: 580) w dół do stropu pieczary (y: 780). Poniżej y: 780 przestrzeń otwarta!
  {
    id: 'left_shaft_bridge_wall',
    name: 'Ściana Pomostu Lewego Szybu',
    x: 944,
    y: 580,
    w: 12,
    h: 200,
    solid: true,
    isWall: true,
    pushSide: 'left'
  },
  // 2. Prawa pionowa ściana mostu skalnego przy zejściu do prawego szybu
  // Od krawędzi mostu (y: 580) w dół do stropu pieczary (y: 780). Poniżej y: 780 przestrzeń otwarta!
  {
    id: 'right_shaft_bridge_wall',
    name: 'Ściana Pomostu Prawego Szybu',
    x: 2294,
    y: 580,
    w: 12,
    h: 200,
    solid: true,
    isWall: true,
    pushSide: 'right'
  },
  // 3. Pionowa lita ściana urwiska skalnego po prawej stronie szybu
  // Od krawędzi prawego masywu (y: 580) w dół do samego spągu jaskini (y: 1180)
  {
    id: 'right_shaft_cliff_wall',
    name: 'Ściana Urwiska Prawego Szybu',
    x: 2476,
    y: 580,
    w: 16,
    h: 600,
    solid: true,
    isWall: true,
    pushSide: 'left'
  }
];

export const ARENA_FOUNDRY_PLATFORMS = ARENA_3_PLATFORMS;

export const ladders = [];

export const ARENA_FOUNDRY_BARRICADES = [];

const _initArena = getActiveArena();
export let activeArenaId = (_initArena && (_initArena.id === 'arena-5' || _initArena.id === 'ARENA_5'))
  ? 'ARENA_5'
  : ((_initArena && _initArena.id === 'arena-3') ? 'ARENA_3' : 'ARENA_2');
setActiveArenaId(activeArenaId);
export const ARENA_PLATFORMS = [...(_initArena?.platforms || ARENA_2_PLATFORMS)];
if (typeof window !== 'undefined') {
  window.ARENA_PLATFORMS = ARENA_PLATFORMS;
}
export const GROUND_BARRICADES = [];
if (_initArena && Array.isArray(_initArena.customObjects)) {
  customObstacles.push(..._initArena.customObjects);
}
export const arenaScore = { cyan: 0, orange: 0 };

export function refreshActivePolygonCache(arenaObj = null) {
  const cur = arenaObj || (typeof getActiveArena === 'function' ? getActiveArena() : null);
  _refreshPolygonCacheInDAG(ARENA_PLATFORMS, cur);
}

refreshActivePolygonCache(_initArena);

// Subskrypcja zmian areny dla natychmiastowej synchronizacji platform i obiektów
onArenaChange((newArena) => {
  if (newArena && (newArena.id === 'arena-1' || newArena.id === 'ARENA_1')) {
    activeArenaId = 'ARENA_1';
  } else if (newArena && (newArena.id === 'arena-5' || newArena.id === 'ARENA_5')) {
    activeArenaId = 'ARENA_5';
  } else if (newArena && (newArena.id === 'arena-3' || newArena.id === 'ARENA_3')) {
    activeArenaId = 'ARENA_3';
  } else {
    activeArenaId = 'ARENA_2';
  }
  setActiveArenaId(activeArenaId);
  if (typeof window !== 'undefined') {
    window.activeArenaId = activeArenaId;
    window.ARENA_PLATFORMS = ARENA_PLATFORMS;
    window.getActiveArena = getActiveArena;
  }
  if (typeof window !== 'undefined' && window.camera && !window.isMenuShowcase) {
    window.camera._initialized = false;
    window.camera.aimZoomFactor = 0;
    window.camera.aimZoomHoldFrames = 0;
  }

  ARENA_PLATFORMS.length = 0;
  if (newArena && Array.isArray(newArena.platforms)) {
    ARENA_PLATFORMS.push(...newArena.platforms);
  }
  customObstacles.length = 0;
  if (newArena && Array.isArray(newArena.customObjects)) {
    customObstacles.push(...newArena.customObjects);
  }

  GROUND_BARRICADES.length = 0;
  refreshActivePolygonCache(newArena);
});

registerWorldObstacles(ARENA_PLATFORMS, customObstacles, {
  get activeArenaId() { return activeArenaId; },
  arenaScore
});

export let arenaSnapshot = {
  arena2Platforms: JSON.parse(JSON.stringify(ARENA_2_PLATFORMS)),
  arena3Platforms: JSON.parse(JSON.stringify(ARENA_FOUNDRY_PLATFORMS)),
  customObstacles: []
};

export function saveArenaSnapshot() {
  arenaSnapshot = {
    arena2Platforms: JSON.parse(JSON.stringify(ARENA_2_PLATFORMS)),
    arena3Platforms: JSON.parse(JSON.stringify(ARENA_FOUNDRY_PLATFORMS)),
    customObstacles: JSON.parse(JSON.stringify(customObstacles))
  };
  if (typeof world !== 'undefined' && world) {
    world.initialState = arenaSnapshot;
  }
}

export function resetArena() {
  if (typeof resetZombieState === 'function') {
    resetZombieState();
  }
  if (!arenaSnapshot) {
    saveArenaSnapshot();
  }

  ARENA_PLATFORMS.length = 0;
  if (activeArenaId === 'ARENA_1' || activeArenaId === 'arena-1' || activeArenaId === 'HALLELUJAH_MOUNTAINS') {
    const curArena = getActiveArena();
    if (typeof curArena?.reset === 'function') {
      curArena.reset();
    }
    if (curArena && Array.isArray(curArena.platforms)) {
      ARENA_PLATFORMS.push(...curArena.platforms);
    }
    customObstacles.length = 0;
    obstacles.length = 0;
    GROUND_BARRICADES.length = 0;
  } else if (activeArenaId === 'ARENA_5' || activeArenaId === 'arena-5' || activeArenaId === 'PREFAB_TOWER') {
    const curArena = getActiveArena();
    ARENA_PLATFORMS.length = 0;
    if (typeof curArena?.reset === 'function') {
      curArena.reset();
    }
    if (curArena && Array.isArray(curArena.platforms)) {
      ARENA_PLATFORMS.push(...curArena.platforms);
    }
    customObstacles.length = 0;
    obstacles.length = 0;
    GROUND_BARRICADES.length = 0;
  } else if (activeArenaId === 'ARENA_4' || activeArenaId === 'arena-4' || activeArenaId === 'ARENA_4_CANYON_DAM') {
    const curArena = getActiveArena();
    ARENA_PLATFORMS.length = 0;
    if (typeof curArena?.reset === 'function') {
      curArena.reset();
    }
    if (curArena && Array.isArray(curArena.platforms)) {
      ARENA_PLATFORMS.push(...curArena.platforms);
    }
    customObstacles.length = 0;
    obstacles.length = 0;
    GROUND_BARRICADES.length = 0;
  } else if (activeArenaId === 'ARENA_3' || activeArenaId === 'ARENA_FOUNDRY') {
    if (typeof arena3 !== 'undefined' && typeof arena3.reset === 'function') {
      arena3.reset();
    }
    ARENA_PLATFORMS.push(...ARENA_3_PLATFORMS);
  } else {
    const curArenaElse = typeof getActiveArena === 'function' ? getActiveArena() : null;
    const hasClosedPolysElse = Boolean(curArenaElse && Array.isArray(curArenaElse.platforms) && curArenaElse.platforms.some(p => p && p.isClosedPolygon));
    if (hasClosedPolysElse) {
      if (typeof curArenaElse.reset === 'function') curArenaElse.reset();
      ARENA_PLATFORMS.push(...curArenaElse.platforms);
    } else {
      ARENA_PLATFORMS.push(...JSON.parse(JSON.stringify(arenaSnapshot.arena2Platforms)));
      if (typeof resetArena2Bridges === 'function') resetArena2Bridges();
    }
  }

  for (const cb of _arenaResetCallbacks) {
    try {
      cb();
    } catch (e) {
      console.warn('Error in arena reset callback:', e);
    }
  }
  clearExplosionParticles();
  if (typeof resetGroundSegments === 'function') {
    resetGroundSegments();
  }

  const curArenaReset = typeof getActiveArena === 'function' ? getActiveArena() : null;
  refreshActivePolygonCache(curArenaReset);
  const resetGroundY = (activeArenaId === 'ARENA_1' || activeArenaId === 'arena-1' || activeArenaId === 'HALLELUJAH_MOUNTAINS')
    ? (curArenaReset?.mainDeckY ?? 2100)
    : ((activeArenaId === 'ARENA_5' || activeArenaId === 'arena-5' || activeArenaId === 'PREFAB_TOWER')
      ? (curArenaReset?.mainDeckY ?? 1200)
      : ((activeArenaId === 'ARENA_4' || activeArenaId === 'arena-4' || activeArenaId === 'ARENA_4_CANYON_DAM')
        ? (curArenaReset?.mainDeckY ?? 1232)
        : ((activeArenaId === 'ARENA_3' || activeArenaId === 'ARENA_FOUNDRY' || activeArenaId === 'arena-3') ? 1200 : 1350)));
  const botsListReset = (typeof getActiveBots === 'function')
    ? getActiveBots()
    : ((typeof window !== 'undefined' && typeof window.getActiveBots === 'function')
      ? window.getActiveBots()
      : (_activeBot ? [_activeBot] : []));
  const isFFAReset = (typeof isDeathmatchFFA === 'function' ? isDeathmatchFFA() : false) ||
    (deathmatchState && deathmatchState.mode === 'FFA') ||
    (deathmatchConfig && deathmatchConfig.mode === 'FFA');
  groundMatchCombatants(curArenaReset, _activePlayer, botsListReset, ARENA_PLATFORMS, customObstacles, resetGroundY, isLocalClientPlayer, isFFAReset);
}

if (typeof window !== 'undefined') {
  window.ARENA_PLATFORMS = ARENA_PLATFORMS;
}

if (typeof world !== 'undefined' && world) {
  world.initialState = arenaSnapshot;
  world.resetArena = resetArena;
  world.saveInitialState = saveArenaSnapshot;
  Object.defineProperty(world, 'platforms', {
    get() { return ARENA_PLATFORMS; },
    set(v) {
      if (Array.isArray(v)) {
        ARENA_PLATFORMS.length = 0;
        ARENA_PLATFORMS.push(...v);
        refreshActivePolygonCache();
      }
    },
    configurable: true
  });
}

function isLocalClientPlayer(playerObj) {
  if (!playerObj) return false;
  if (playerObj.team === 'ORANGE') return true;
  if (playerObj.team === 'CYAN') return false;
  if (typeof window !== 'undefined') {
    if (typeof window.isMatchClient === 'function' && window.isMatchClient()) return true;
    if (window.wsState && window.wsState.connected && !window.wsState.isHost) return true;
    if (window.networkState && window.networkState.isConnected && !window.networkState.isHost) return true;
  }
  return false;
}

export function switchArena(arenaId, playerObj, botObj) {
  setActiveArena(arenaId);
  const currentArena = getActiveArena();
  if (currentArena.id === 'arena-1' || currentArena.id === 'ARENA_1') {
    activeArenaId = 'ARENA_1';
  } else if (currentArena.id === 'arena-5' || currentArena.id === 'ARENA_5') {
    activeArenaId = 'ARENA_5';
  } else if (currentArena.id === 'arena-4' || currentArena.id === 'ARENA_4') {
    activeArenaId = 'ARENA_4';
  } else if (currentArena.id === 'arena-3') {
    activeArenaId = 'ARENA_3';
  } else {
    activeArenaId = 'ARENA_2';
  }
  setActiveArenaId(activeArenaId);
  if (typeof window !== 'undefined') {
    window.activeArenaId = activeArenaId;
    window.ARENA_PLATFORMS = ARENA_PLATFORMS;
    window.getActiveArena = getActiveArena;
  }
  if (typeof window !== 'undefined' && window.camera && !window.isMenuShowcase) {
    window.camera._initialized = false;
    window.camera.aimZoomFactor = 0;
    window.camera.aimZoomHoldFrames = 0;
  }
  const gravMult = (typeof currentArena?.gravityMultiplier === 'number') ? currentArena.gravityMultiplier : 1.0;
  CONFIG.GRAVITY = 0.38 * gravMult;
  if (playerObj) {
    _activePlayer = playerObj;
    playerObj.isHolstered = false;
    playerObj.holsterWeight = 0.0;
  }

  // Całkowity reset i czyszczenie koliderów fizyki, aby nie zostały niewidzialne przeszkody
  if (typeof resetColliders === 'function') {
    resetColliders();
  }
  resetPickups();
  if (typeof resetZombieState === 'function') {
    resetZombieState();
  }
  ARENA_PLATFORMS.length = 0;
  GROUND_BARRICADES.length = 0;
  customObstacles.length = 0;

  const hasClosedPolyPlatforms = Boolean(
    currentArena &&
    Array.isArray(currentArena.platforms) &&
    currentArena.platforms.some(p => p && p.isClosedPolygon)
  );
  if (currentArena && Array.isArray(currentArena.platforms)) {
    if (activeArenaId === 'ARENA_5' || activeArenaId === 'ARENA_1' || activeArenaId === 'ARENA_4' || (hasClosedPolyPlatforms && activeArenaId !== 'ARENA_2')) {
      ARENA_PLATFORMS.push(...currentArena.platforms);
    } else {
      const rawPlats = (activeArenaId === 'ARENA_2' && arenaSnapshot?.arena2Platforms)
        ? arenaSnapshot.arena2Platforms
        : currentArena.platforms;
      const clonedPlats = JSON.parse(JSON.stringify(rawPlats));
      ARENA_PLATFORMS.push(...clonedPlats);
    }
    if (activeArenaId === 'ARENA_3') {
      arenaSnapshot.arena3Platforms = JSON.parse(JSON.stringify(currentArena.platforms));
      const gL = ARENA_PLATFORMS.find(p => p && p.id === 'ground_left');
      if (gL) gL.surfacePoints = GROUND_LEFT_POINTS;
      const gR = ARENA_PLATFORMS.find(p => p && p.id === 'ground_right');
      if (gR) gR.surfacePoints = GROUND_RIGHT_POINTS;
      const rL = ARENA_PLATFORMS.find(p => p && p.id === 'riverbank_left_oval');
      if (rL) rL.surfacePoints = LEFT_OVAL_POINTS;
      const rR = ARENA_PLATFORMS.find(p => p && p.id === 'riverbank_right_oval');
      if (rR) rR.surfacePoints = RIGHT_OVAL_POINTS;
    }
  }
  refreshActivePolygonCache(currentArena);

  if (currentArena && Array.isArray(currentArena.customObjects)) {
    customObstacles.push(...currentArena.customObjects);
  }

  if (typeof currentArena?.reset === 'function') {
    currentArena.reset();
  }
  clearGore();
  clearWorldParticles();
  clearBulletCasings();
  clearExplosionParticles();
  clearBarrelExplosionParticles();
  if (typeof window !== 'undefined') {
    if (Array.isArray(window.ARENA_3_WATER_SPLASHES)) window.ARENA_3_WATER_SPLASHES.length = 0;
    if (Array.isArray(window.BRIDGE_SPLINTERS)) window.BRIDGE_SPLINTERS.length = 0;
    if (Array.isArray(window.STONE_DEBRIS)) window.STONE_DEBRIS.length = 0;
    if (typeof window.clearBulletRendererEffects === 'function') {
      window.clearBulletRendererEffects();
    }
  }

  const groundY = (typeof GROUND_Y === 'number' && GROUND_Y > 0) ? GROUND_Y : 1000;
  const targetBot = botObj || _activeBot;
  const getBotsList = () => {
    if (Array.isArray(botObj)) return botObj;
    if (typeof window !== 'undefined' && typeof window.getActiveBots === 'function') {
      const wBots = window.getActiveBots();
      if (Array.isArray(wBots)) return wBots;
    }
    if (botObj) {
      if (botObj.active === false) return [];
      return [botObj];
    }
    return (targetBot && targetBot.active !== false) ? [targetBot] : [];
  };
  const activeBots = getBotsList();
  const rPlayer = (typeof window !== 'undefined' && window.remotePlayer && window.remotePlayer.active) ? window.remotePlayer : null;

  if (activeArenaId === 'ARENA_1') {
    resetDeathmatchState();
    arenaScore.cyan = 0;
    arenaScore.orange = 0;

    if (typeof currentArena?.reset === 'function') {
      currentArena.reset();
    }
    ARENA_PLATFORMS.length = 0;
    if (currentArena && Array.isArray(currentArena.platforms)) {
      ARENA_PLATFORMS.push(...currentArena.platforms);
    }
    refreshActivePolygonCache(currentArena);

    const deckY = (currentArena && typeof currentArena.mainDeckY === 'number') ? currentArena.mainDeckY : 2100;
    initDeathmatch(playerObj, activeBots, rPlayer);
    const isFFA1 = (typeof isDeathmatchFFA === 'function' ? isDeathmatchFFA() : false) || (deathmatchState && deathmatchState.mode === 'FFA');
    balanceBotClasses(playerObj, activeBots, isFFA1 ? 'FFA' : 'TDM');
    groundMatchCombatants(currentArena, playerObj, activeBots, ARENA_PLATFORMS, customObstacles, deckY, isLocalClientPlayer, isFFA1);
    if (playerObj) restorePlayerArmoryLoadout(playerObj);
  } else if (activeArenaId === 'ARENA_5') {
    resetDeathmatchState();
    GROUND_BARRICADES.length = 0;
    customObstacles.length = 0;
    obstacles.length = 0;
    arenaScore.cyan = 0;
    arenaScore.orange = 0;

    if (typeof currentArena?.reset === 'function') {
      currentArena.reset();
    }
    ARENA_PLATFORMS.length = 0;
    if (currentArena && Array.isArray(currentArena.platforms)) {
      ARENA_PLATFORMS.push(...currentArena.platforms);
    }
    refreshActivePolygonCache(currentArena);

    if (typeof window !== 'undefined' && window.camera && !window.isMenuShowcase) {
      const cW = getCanvasLogicalWidth();
      const cH = getCanvasLogicalHeight();
      const a5Z = calculateArena5Zoom(cW, cH, isMobileDevice());
      const vW = cW / a5Z;
      const vH = cH / a5Z;
      window.camera.zoom = a5Z;
      window.camera.targetZoom = a5Z;
      window.camera.minZoom = a5Z;
      window.camera.viewWidth = vW;
      window.camera.viewHeight = vH;
      window.camera.x = vW > 1600 ? (1600 - vW) * 0.5 : 0;
      window.camera.targetX = window.camera.x;
      window.camera.y = 1200 - vH;
      window.camera.targetY = 1200 - vH;
    }

    const floorY = (currentArena && typeof currentArena.mainDeckY === 'number') ? currentArena.mainDeckY : 1200;
    initDeathmatch(playerObj, activeBots, rPlayer);
    const isCtf5 = (deathmatchState && deathmatchState.mode === 'CTF');
    balanceBotClasses(playerObj, activeBots, isCtf5 ? 'CTF' : 'FFA');
    groundMatchCombatants(currentArena, playerObj, activeBots, ARENA_PLATFORMS, customObstacles, floorY, isLocalClientPlayer, !isCtf5);
    if (playerObj) restorePlayerArmoryLoadout(playerObj);
  } else if (activeArenaId === 'ARENA_4') {
    resetDeathmatchState();
    GROUND_BARRICADES.length = 0;
    arenaScore.cyan = 0;
    arenaScore.orange = 0;

    if (typeof currentArena?.reset === 'function') {
      currentArena.reset();
    }
    ARENA_PLATFORMS.length = 0;
    if (currentArena && Array.isArray(currentArena.platforms)) {
      ARENA_PLATFORMS.push(...currentArena.platforms);
    }
    refreshActivePolygonCache(currentArena);

    const deckY4 = (currentArena && typeof currentArena.mainDeckY === 'number') ? currentArena.mainDeckY : 1232;
    initDeathmatch(playerObj, activeBots, rPlayer);
    const isFFA4 = (typeof isDeathmatchFFA === 'function' ? isDeathmatchFFA() : false) || (deathmatchState && deathmatchState.mode === 'FFA');
    balanceBotClasses(playerObj, activeBots, isFFA4 ? 'FFA' : (deathmatchState?.mode || 'TDM'));
    groundMatchCombatants(currentArena, playerObj, activeBots, ARENA_PLATFORMS, customObstacles, deckY4, isLocalClientPlayer, isFFA4);
    if (playerObj) restorePlayerArmoryLoadout(playerObj);
  } else if (activeArenaId === 'ARENA_3') {
    resetDeathmatchState();
    GROUND_BARRICADES.push(...ARENA_FOUNDRY_BARRICADES);
    arenaScore.cyan = 0;
    arenaScore.orange = 0;

    if (typeof currentArena?.reset === 'function') {
      currentArena.reset();
    }
    ARENA_PLATFORMS.length = 0;
    if (currentArena && Array.isArray(currentArena.platforms)) {
      ARENA_PLATFORMS.push(...currentArena.platforms);
    }
    refreshActivePolygonCache(currentArena);

    initDeathmatch(playerObj, activeBots, rPlayer);
    const isFFA3 = (typeof isDeathmatchFFA === 'function' ? isDeathmatchFFA() : false) || (deathmatchState && deathmatchState.mode === 'FFA');
    groundMatchCombatants(currentArena, playerObj, activeBots, ARENA_PLATFORMS, customObstacles, 1200, isLocalClientPlayer, isFFA3);
    if (playerObj) restorePlayerArmoryLoadout(playerObj);
  } else {
    arenaScore.cyan = 0;
    arenaScore.orange = 0;
    initDeathmatch(playerObj, activeBots, rPlayer);
    const isFFA2 = (typeof isDeathmatchFFA === 'function' ? isDeathmatchFFA() : false) ||
      (deathmatchState && deathmatchState.mode === 'FFA') ||
      (deathmatchConfig && deathmatchConfig.mode === 'FFA');
    groundMatchCombatants(currentArena, playerObj, activeBots, ARENA_PLATFORMS, customObstacles, 1350, isLocalClientPlayer, isFFA2);
    if (playerObj) restorePlayerArmoryLoadout(playerObj);
  }

  return activeArenaId;
}

export function getPlatformBounds(plat) {
  if (!plat) return { minX: 0, maxX: 0, minY: 0, maxY: 0, cx: 0, cy: 0 };
  const pw = (plat.w !== undefined ? plat.w : (plat.width || 100));
  const thick = (plat.h !== undefined ? plat.h : (plat.height !== undefined ? plat.height : (plat.thickness || 20)));
  const angle = plat.angle || 0;

  // Sprawdź pamięć podręczną granic platformy (unika 20k+ alokacji obiektów i trygonometrii na sekundę)
  const b = plat._cachedBounds;
  if (b && plat._cbX === plat.x && plat._cbY === plat.y && plat._cbW === pw && plat._cbH === thick && plat._cbA === angle) {
    return b;
  }

  let minX, maxX, minY, maxY, cx, cy;
  if (Math.abs(angle) > 0.01) {
    cx = plat.x + pw / 2;
    cy = plat.y + thick / 2;
    const cosA = Math.abs(Math.cos(angle));
    const sinA = Math.abs(Math.sin(angle));
    const hw = pw / 2;
    const hh = thick / 2;
    const halfBoxW = hw * cosA + hh * sinA;
    const halfBoxH = hw * sinA + hh * cosA;
    minX = cx - halfBoxW;
    maxX = cx + halfBoxW;
    minY = cy - halfBoxH;
    maxY = cy + halfBoxH;
  } else {
    const topY = (plat.y !== undefined) ? plat.y : 0;
    minX = plat.x;
    maxX = plat.x + pw;
    minY = topY;
    maxY = topY + thick;
    cx = plat.x + pw / 2;
    cy = topY + thick / 2;
  }

  plat._cbX = plat.x;
  plat._cbY = plat.y;
  plat._cbW = pw;
  plat._cbH = thick;
  plat._cbA = angle;
  let out = plat._cachedBounds;
  if (!out) {
    out = { minX, maxX, minY, maxY, cx, cy };
    plat._cachedBounds = out;
  } else {
    out.minX = minX;
    out.maxX = maxX;
    out.minY = minY;
    out.maxY = maxY;
    out.cx = cx;
    out.cy = cy;
  }
  return out;
}

const _surfaceInfoScratch = { surfaceY: 0, slope: 0, nx: 0, ny: -1, angle: 0 };
const _obbCornerX = new Float64Array(4);
const _obbCornerY = new Float64Array(4);

function _setSurfaceInfo(surfaceY, slope, nx, ny, angle) {
  _surfaceInfoScratch.surfaceY = surfaceY;
  _surfaceInfoScratch.slope = slope;
  _surfaceInfoScratch.nx = nx;
  _surfaceInfoScratch.ny = ny;
  _surfaceInfoScratch.angle = angle;
  return _surfaceInfoScratch;
}

function _getSurfacePtY(pt, groundY) {
  return (pt && pt.y !== undefined ? pt.y : (groundY - ((pt && pt.relY) || 0)));
}

export function getPlatformSurfaceInfo(plat, px, groundY) {
  if (!plat) {
    return _setSurfaceInfo(groundY, 0, 0, -1, 0);
  }

  // Zamkniete wielokaty (luki, rury, skaly): wylacznie prawdziwe chodzone krawedzie plat.polygon,
  // NIGDY fallback na prostokat AABB (plat.y / plat.x..plat.x+plat.w).
  if (plat.isClosedPolygon && Array.isArray(plat.polygon) && plat.polygon.length >= 3) {
    return getPolygonWalkableSurfaceInfoAtX(plat.polygon, px);
  }

  // Obsługa wielokątnych platform o zmiennym profilu (organic multi-segment slopes)
  if (Array.isArray(plat.surfacePoints) && plat.surfacePoints.length >= 2) {
    const pts = plat.surfacePoints;
    if (px <= pts[0].x) {
      const dx = pts[1].x - pts[0].x;
      const y0 = _getSurfacePtY(pts[0], groundY);
      const dy = _getSurfacePtY(pts[1], groundY) - y0;
      const len = Math.sqrt(dx * dx + dy * dy) || 1;
      return _setSurfaceInfo(y0, -dy / (dx || 1), dy / len, -dx / len, Math.atan2(dy, dx));
    }
    if (px >= pts[pts.length - 1].x) {
      const p0 = pts[pts.length - 2];
      const p1 = pts[pts.length - 1];
      const dx = p1.x - p0.x;
      const y1 = _getSurfacePtY(p1, groundY);
      const dy = y1 - _getSurfacePtY(p0, groundY);
      const len = Math.sqrt(dx * dx + dy * dy) || 1;
      return _setSurfaceInfo(y1, -dy / (dx || 1), dy / len, -dx / len, Math.atan2(dy, dx));
    }
    for (let i = 0; i < pts.length - 1; i++) {
      const p0 = pts[i];
      const p1 = pts[i + 1];
      if (px >= p0.x && px <= p1.x) {
        const dx = p1.x - p0.x;
        const y0 = _getSurfacePtY(p0, groundY);
        const y1 = _getSurfacePtY(p1, groundY);
        const dy = y1 - y0;
        const t = dx > 0 ? (px - p0.x) / dx : 0;
        const len = Math.sqrt(dx * dx + dy * dy) || 1;
        return _setSurfaceInfo(y0 + t * dy, -dy / (dx || 1), dy / len, -dx / len, Math.atan2(dy, dx));
      }
    }
  }

  if (plat.isSlope || plat.type === 'ramp') {
    const dx = plat.w || 1;
    let y0 = plat.startY !== undefined ? plat.startY : (groundY - (plat.startRelY || 0));
    let y1 = plat.endY !== undefined ? plat.endY : (groundY - (plat.endRelY || 0));
    if (plat.startY === undefined && plat.startRelY === undefined) {
      if (plat.id === 'ramp_left') {
        y0 = (plat.y !== undefined ? plat.y : 800) + (plat.h || 100);
        y1 = (plat.y !== undefined ? plat.y : 800);
      } else if (plat.id === 'ramp_right') {
        y0 = (plat.y !== undefined ? plat.y : 800);
        y1 = (plat.y !== undefined ? plat.y : 800) + (plat.h || 100);
      }
    }
    const dy = y1 - y0;
    const t = Math.max(0, Math.min(1, (px - plat.x) / dx));
    const len = Math.sqrt(dx * dx + dy * dy) || 1;
    return _setSurfaceInfo(y0 + t * dy, -dy / dx, -dy / len, -dx / len, Math.atan2(dy, dx));
  }

  // Obsługa obróconych klocków i odłamków (Fallen Debris OBB)
  if (plat.angle && Math.abs(plat.angle) > 0.01) {
    const thick = plat.h || plat.thickness || 20;
    const cx = plat.x + plat.w / 2;
    const cy = plat.y + thick / 2;
    const cosA = Math.cos(plat.angle);
    const sinA = Math.sin(plat.angle);
    const hw = plat.w / 2;
    const hh = thick / 2;

    _obbCornerX[0] = -hw * cosA + hh * sinA + cx; _obbCornerY[0] = -hw * sinA - hh * cosA + cy;
    _obbCornerX[1] =  hw * cosA + hh * sinA + cx; _obbCornerY[1] =  hw * sinA - hh * cosA + cy;
    _obbCornerX[2] =  hw * cosA - hh * sinA + cx; _obbCornerY[2] =  hw * sinA + hh * cosA + cy;
    _obbCornerX[3] = -hw * cosA - hh * sinA + cx; _obbCornerY[3] = -hw * sinA + hh * cosA + cy;

    let bestY = null;
    let bestSlope = 0;
    for (let i = 0; i < 4; i++) {
      const j = (i + 1) & 3;
      const x1 = _obbCornerX[i], y1 = _obbCornerY[i];
      const x2 = _obbCornerX[j], y2 = _obbCornerY[j];
      const minSegX = x1 < x2 ? x1 : x2;
      const maxSegX = x1 > x2 ? x1 : x2;
      if (px >= minSegX - 1.0 && px <= maxSegX + 1.0) {
        const dx = x2 - x1;
        const dy = y2 - y1;
        let yAtPx;
        if (Math.abs(dx) < 0.001) {
          yAtPx = y1 < y2 ? y1 : y2;
        } else {
          const t = Math.max(0, Math.min(1, (px - x1) / dx));
          yAtPx = y1 + t * dy;
        }
        if (bestY === null || yAtPx < bestY) {
          bestY = yAtPx;
          bestSlope = dx !== 0 ? -dy / dx : 0;
        }
      }
    }
    if (bestY !== null) {
      return _setSurfaceInfo(bestY, bestSlope, 0, -1, plat.angle);
    }
  }

  return _setSurfaceInfo((plat.y !== undefined) ? plat.y : (groundY - (plat.relY || 0)), 0, 0, -1, 0);
}

export function getPlatformSurfaceY(plat, px, groundY) {
  const info = getPlatformSurfaceInfo(plat, px, groundY);
  return info ? info.surfaceY : null;
}

// =========================================================================
// SYSTEM EKSPLOZJI BECZEK I CZĄSTECZEK OGNIOWYCH
// =========================================================================
export const barrelExplosionParticles = [];

export function clearBarrelExplosionParticles() {
  barrelExplosionParticles.length = 0;
}

export function spawnBarrelExplosion(cx, cy) {
  for (let i = 0; i < 28; i++) {
    const angle = Math.random() * Math.PI * 2;
    const speed = Math.random() * 7.5 + 2.5;
    barrelExplosionParticles.push({
      type: 'fire', x: cx, y: cy,
      vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed - 1.8,
      size: Math.random() * 8 + 6, life: 1.0, decay: Math.random() * 0.035 + 0.025,
      color: Math.random() < 0.4 ? '#f97316' : (Math.random() < 0.7 ? '#ef4444' : '#facc15')
    });
  }
  for (let i = 0; i < 16; i++) {
    const angle = Math.random() * Math.PI * 2;
    const speed = Math.random() * 3.5 + 1.0;
    barrelExplosionParticles.push({
      type: 'smoke', x: cx, y: cy,
      vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed - 2.8,
      size: Math.random() * 14 + 8, life: 1.0, decay: Math.random() * 0.02 + 0.015,
      color: '#334155'
    });
  }
}

export function updateBarrelExplosionParticles() {
  for (let i = barrelExplosionParticles.length - 1; i >= 0; i--) {
    const p = barrelExplosionParticles[i];
    p.x += p.vx;
    p.y += p.vy;
    p.vx *= 0.94;
    p.vy *= 0.94;
    if (p.type === 'smoke') {
      p.vy -= 0.04;
      p.size += 0.25;
    }
    p.life -= p.decay;
    if (p.life <= 0) {
      barrelExplosionParticles.splice(i, 1);
    }
  }
}

export function drawBarrelExplosionParticles(ctx, viewLeft, viewRight) {
  if (!barrelExplosionParticles || barrelExplosionParticles.length === 0) return;
  const vL = (typeof viewLeft === 'number') ? viewLeft : -100;
  const vR = (typeof viewRight === 'number') ? viewRight : 5000;
  for (const p of barrelExplosionParticles) {
    if (p.x + p.size < vL || p.x - p.size > vR) continue;
    ctx.save();
    ctx.globalAlpha = Math.max(0, p.life);
    if (p.type === 'fire') {
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(p.x, p.y, Math.max(1, p.size * p.life), 0, Math.PI * 2);
      ctx.fill();
    } else {
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(p.x, p.y, Math.max(1, p.size), 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }
}

// Procedura obsługi zgonu od eksplozji (całkowity gibbing vs wyrzut całego ciała)
function applyExplosionToEntity(ent, cx, cy, radius, maxDmg, groundY) {
  if (!ent || ent.isDead) return;

  const ex = ent.x + ent.w / 2;
  const ey = ent.y + ent.h / 2;
  const distE = Math.sqrt((ex - cx) ** 2 + (ey - cy) ** 2);

  if (distE <= radius) {
    const dmg = Math.round(maxDmg * (1 - distE / radius * 0.45));
    ent.hp = Math.max(0, (ent.hp !== undefined ? ent.hp : 100) - dmg);

    const nx = distE > 0.001 ? (ex - cx) / distE : (Math.random() < 0.5 ? -1 : 1);
    const push = (1 - distE / radius) * 16 + 8;

    ent.vx += nx * push;
    ent.vy = -Math.abs(push * 0.85) - 5.5;
    ent.isJumping = true;

    if (ent.hp <= 0 && !ent.isDead) {
      ent.isDead = true;
      ent.respawnTimer = 180;
      ent.corpseAngle = 0;
      ent.corpseFloorY = groundY;

      // Upuszczenie broni
      if (ent.currentWeapon) {
        spawnDroppedWeapon(ent.x + ent.w / 2, ent.y + 24, nx * 5.0, -6.0, ent.currentWeapon, ent.facing);
      }

      // WARUNEK: Strefa bezpośrednia (<= 65 px) = CAŁKOWITE ROZCZŁONKOWANIE (Gibbing)
      if (distE <= 65) {
        ent.isGibbed = true;
        ent.hasHead = false;
        ent.decapitated = false;

        triggerHitstop(2);
        triggerScreenShake(20);

        spawnBodyGibs(ent.x + ent.w / 2, ent.y + ent.h / 2, ent.facing, ent.currentClass?.visuals);
      } else {
        // WARUNEK: Strefa fali (65 - 120 px) = BRAK ROZCZŁONKOWANIA (całe ciało leci wysoko w powietrze)
        ent.isGibbed = false;
        ent.hasHead = true;
        ent.decapitated = false;
        ent.neckFountainTimer = 0;

        // Katapultowanie w górę z mocnym koziołkowaniem
        ent.vy = -13.5 - Math.random() * 3.5;
        ent.corpseRotVel = nx * (0.16 + Math.random() * 0.12);

        triggerScreenShake(12);

        spawnBloodSpurt(ex, ey, nx, -1, 15, 1.2);
      }
    }
  }
}

export function explodeBarrel(barrel, groundY) {
  if (!barrel || barrel.exploded) return;
  barrel.exploded = true;

  const idx = customObstacles.indexOf(barrel);
  if (idx !== -1) {
    customObstacles.splice(idx, 1);
  }

  const topY = barrel.y !== undefined ? barrel.y : (groundY - barrel.relY);
  const cx = barrel.x + barrel.w / 2;
  const cy = topY + barrel.h / 2;

  triggerScreenShake(10);
  spawnBarrelExplosion(cx, cy);
  spawnLightShockwave(cx, cy, 175, 0.88, { duration: 0.29, color: '#FF8A00' });

  const radius = 120;
  const maxDmg = 55;

  // 1. Gracz
  applyExplosionToEntity(_activePlayer, cx, cy, radius, maxDmg, groundY);

  // 2. Bot
  if (_activeBot && _activeBot.active) {
    applyExplosionToEntity(_activeBot, cx, cy, radius, maxDmg, groundY);
  }

  // 3. Detonacja łańcuchowa kolejnych beczek
  for (let i = customObstacles.length - 1; i >= 0; i--) {
    const other = customObstacles[i];
    if (other && other.type === 'explosive_barrel' && !other.exploded) {
      const otherTopY = other.y !== undefined ? other.y : (groundY - other.relY);
      const ocx = other.x + other.w / 2;
      const ocy = otherTopY + other.h / 2;
      if (((ocx - cx) ** 2 + (ocy - cy) ** 2) <= radius * radius) {
        explodeBarrel(other, groundY);
      }
    }
  }
}

/**
 * Aktualizacja fizyki i ruchu przeszkód (np. kopniętych beczek wybuchowych)
 */
export function updateMovableObstacles(groundY = 500) {
  for (let i = customObstacles.length - 1; i >= 0; i--) {
    const obs = customObstacles[i];
    if (!obs || obs.exploded) continue;

    // Przeszkody z nadaną prędkością lub oznaczone jako kopnięte
    if ((obs.vx !== undefined && Math.abs(obs.vx) > 0.01) ||
      (obs.vy !== undefined && Math.abs(obs.vy) > 0.01) ||
      obs.kicked) {
      obs.vy = (obs.vy || 0) + 0.55; // grawitacja
      obs.x += (obs.vx || 0);
      const curY = obs.y !== undefined ? obs.y : (groundY - obs.relY);
      obs.y = curY + obs.vy;

      const floorY = groundY - obs.h;
      if (obs.y >= floorY) {
        obs.y = floorY;
        if (Math.abs(obs.vy) > 3.0) {
          obs.vy = -obs.vy * 0.35; // odbicie od ziemi
          spawnObstacleSparks(obs.x + obs.w / 2, obs.y + obs.h, 0, -1, 3);
        } else {
          obs.vy = 0;
        }
        obs.vx = (obs.vx || 0) * 0.88; // tarcie podłoża
        if (Math.abs(obs.vx) < 0.15 && Math.abs(obs.vy) < 0.15) {
          obs.vx = 0;
          obs.vy = 0;
          obs.kicked = false;
        }
      }

      obs.relY = groundY - obs.y;

      // Odbicie od krawędzi areny
      if (obs.x < 100) {
        obs.x = 100;
        obs.vx = Math.abs(obs.vx || 0) * 0.5;
      } else if (obs.x > 1850) {
        obs.x = 1850;
        obs.vx = -Math.abs(obs.vx || 0) * 0.5;
      }

      // Detonacja przy zderzeniu z encjami przy dużej prędkości
      if (obs.type === 'explosive_barrel') {
        const speed = Math.sqrt((obs.vx || 0) ** 2 + (obs.vy || 0) ** 2);
        if (speed > 5.0) {
          const ocx = obs.x + obs.w / 2;
          const ocy = obs.y + obs.h / 2;
          const hitRadius = (obs.w / 2) + 16;

          // Trafienie w bota
          if (_activeBot && _activeBot.active && !_activeBot.isDead) {
            const bx = _activeBot.x + (_activeBot.w || 24) / 2;
            const by = _activeBot.y + (_activeBot.h || 70) / 2;
            if (((ocx - bx) ** 2 + (ocy - by) ** 2) <= (hitRadius + 18) ** 2) {
              explodeBarrel(obs, groundY);
              continue;
            }
          }

          // Trafienie w gracza (jeśli kopiącym był bot/inny podmiot)
          if (_activePlayer && !_activePlayer.isDead && obs.kickedBy !== _activePlayer) {
            const px = _activePlayer.x + (_activePlayer.w || 24) / 2;
            const py = _activePlayer.y + (_activePlayer.h || 70) / 2;
            if (((ocx - px) ** 2 + (ocy - py) ** 2) <= (hitRadius + 18) ** 2) {
              explodeBarrel(obs, groundY);
              continue;
            }
          }
        }
      }
    }
  }
}

export function resetObstacles() {
  obstacles.length = 0;
  customObstacles.length = 0;
}
export function resetBirds() { }
export function updateProceduralObstacles() { }
export function updateProceduralBirds() { }
export function drawBirds() { }
