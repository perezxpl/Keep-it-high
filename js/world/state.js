// =========================================================================
// WORLD.JS - MODUŁ ZAMKNIĘTEJ ARENY BOJOWEJ + SYSTEM GORE & KINEMATYKA ŚMIERCI
// =========================================================================

import { CONFIG, START_X, ARENA_LEFT, ARENA_RIGHT, ARENA_WIDTH, MAP_WIDTH, isTouchDevice, setTouchDevice, ARENA_2_PANDORA } from '../config.js';
import { spawnConcreteDebris, spawnRicochetSparks } from '../particles.js';
import { drawPandoraBackground } from '../background.js';
import {
  camera,
  updateCamera,
  clampCamera,
  getArenaBounds,
  world,
  devZoomLevel,
  setDevZoom,
  triggerScreenShake,
  applyCameraTransform,
  restoreCameraTransform,
  worldToScreen,
  screenToWorld,
  getCanvasLogicalWidth,
  getCanvasLogicalHeight,
  shakeImpulse,
  setCameraCanvas,
  setCameraGroundY,
  setCameraArenaId,
  getCameraArenaId,
  setCameraMouseScreenPos,
  mouseScreenPos,
  updateCanvasDimensionsCache
} from '../camera.js';
import { playSound } from '../audio/index.js';
import {
  spawnGroundDust,
  updateGroundDust,
  drawGroundDust,
  clearGroundDust,
  registerGroundDustWorldProviders
} from '../vfx/groundDust.js';
export { isTouchDevice, setTouchDevice, ARENA_2_PANDORA, MAP_WIDTH, clearGroundDust };

export const centerX = MAP_WIDTH / 2; // 1800

export var _worldPlatforms = [];
export var _worldCustomObstacles = [];
export var platforms = [];
export var slopes = [];
export var walls = [];
export var obstacles = [];

export function resetColliders() {
  platforms = [];
  slopes = [];
  walls = [];
  obstacles = [];
  _worldPlatforms = [];
  _worldCustomObstacles = [];
}

export var activeArenaId = 'ARENA_2';
export const ladders = [];
export let _worldArenaState = {
  get activeArenaId() { return activeArenaId; },
  set activeArenaId(val) { activeArenaId = val; },
  arenaScore: { cyan: 0, orange: 0 }
};

export function registerWorldObstacles(platforms, obstacles, arenaState) {
  if (platforms) _worldPlatforms = platforms;
  if (obstacles) _worldCustomObstacles = obstacles;
  if (arenaState) {
    if (arenaState.activeArenaId) {
      activeArenaId = arenaState.activeArenaId;
      if (typeof setCameraArenaId === 'function') setCameraArenaId(activeArenaId);
    }
    if (arenaState.arenaScore) _worldArenaState.arenaScore = arenaState.arenaScore;
  }
}

export function setActiveArenaId(id) {
  activeArenaId = id;
  if (typeof setCameraArenaId === 'function') {
    setCameraArenaId(id);
  }
}

export function getOptimizedDPR() {
  if (typeof window === 'undefined') return 1;
  const isTouchMobile = (window.innerWidth <= 1024) && (('ontouchstart' in window) || (navigator && navigator.maxTouchPoints > 0));
  if (isTouchMobile) {
    // Na urządzeniach mobilnych (iOS Safari, Android Mali/Adreno GPU) DPR 1.25 zapewnia ostry obraz
    // jednocześnie drastycznie redukując overdraw i obciążenie rasteryzacji GPU o ponad 50%
    return Math.min(window.devicePixelRatio || 1, 1.25);
  }
  // Na PC (w tym Opera GX / Chrome) zachowujemy stabilne 1.0 (natywne 1080p/1440p)
  // eliminując 4-krotne przeciążenie karty graficznej i gwarantując stałe 60 FPS
  return 1.0;
}

export let canvas = null;
export let ctx = null;
export let W = window.innerWidth;
export let H = window.innerHeight;
export let DPR = getOptimizedDPR();
export let GROUND_Y = 1000;

/**
 * Renderuje pasy ostrzegawcze (żółto-czarne skośne pasy przemysłowe)
 */
export function drawHazardStripes(ctx, x, y, w, h) {
  if (!ctx || w <= 0 || h <= 0) return;
  ctx.save();
  ctx.beginPath();
  ctx.rect(x, y, w, h);
  ctx.clip();
  ctx.fillStyle = '#eab308';
  ctx.fillRect(x, y, w, h);
  ctx.fillStyle = '#18181b';
  for (let sx = x - h; sx < x + w + h; sx += 12) {
    ctx.beginPath();
    ctx.moveTo(sx, y);
    ctx.lineTo(sx + 6, y);
    ctx.lineTo(sx - 2, y + h);
    ctx.lineTo(sx - 8, y + h);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();
}

// =========================================================================
// SEGMENTOWA ARCHITEKTURA PODŁOŻA I INDUSTRIALNE FUNDAMENTY
// =========================================================================
export const GROUND_SLAB_HEIGHT = 36; // realna grubość kładki przemysłowej
export const GROUND_SEG_WIDTH = 32;   // siatka segmentów o szerokości 30–40 px
export const PILLAR_SPACING = 120;    // industrialne belki nośne / filary schodzące w dół co 120 px
export const groundSegments = [];

let _nextGroundId = 1;
export function generateGroundId() {
  return 'ground_seg_' + (_nextGroundId++);
}

export function initGroundSegments() {
  groundSegments.length = 0;
  const startX = ARENA_LEFT - 320;
  const endX = ARENA_RIGHT + 320;
  for (let x = startX; x < endX; x += GROUND_SEG_WIDTH) {
    groundSegments.push({
      id: generateGroundId(),
      x: x,
      y: GROUND_Y,
      width: GROUND_SEG_WIDTH,
      height: GROUND_SLAB_HEIGHT,
      destroyed: false,
      scorchLeft: false,
      scorchRight: false
    });
  }
}

// Inicjalizacja segmentów poziomu zerowego
initGroundSegments();

export function isGroundAt(x, margin = 4) {
  if (activeArenaId === 'ARENA_5' || activeArenaId === 'arena-5' || activeArenaId === 'PREFAB_TOWER') {
    return true;
  }
  if (activeArenaId === 'ARENA_1' || activeArenaId === 'arena-1' || activeArenaId === 'HALLELUJAH_MOUNTAINS' || activeArenaId === 'ARENA_3' || activeArenaId === 'ARENA_FOUNDRY' || activeArenaId === 'arena-3' || activeArenaId === 'ARENA_2' || activeArenaId === 'ARENA_2_PANDORA' || activeArenaId === 'arena-2' || activeArenaId === 'ARENA_2_SECTOR_X' || activeArenaId === 'ARENA_4' || activeArenaId === 'arena-4' || activeArenaId === 'ARENA_4_ORBITAL_BELT' || activeArenaId === 'ARENA_4_CANYON_DAM') {
    return false;
  }
  for (let i = 0; i < groundSegments.length; i++) {
    const seg = groundSegments[i];
    if (seg.destroyed) continue;
    if (x >= seg.x - margin && x <= seg.x + seg.width + margin) {
      return true;
    }
  }
  return false;
}

if (typeof window !== 'undefined') {
  window.isGroundAt = isGroundAt;
}

export function isGroundSupporting(minX, maxX) {
  if (activeArenaId === 'ARENA_5' || activeArenaId === 'arena-5' || activeArenaId === 'PREFAB_TOWER') {
    return true;
  }
  if (activeArenaId === 'ARENA_1' || activeArenaId === 'arena-1' || activeArenaId === 'HALLELUJAH_MOUNTAINS' || activeArenaId === 'ARENA_3' || activeArenaId === 'ARENA_FOUNDRY' || activeArenaId === 'arena-3' || activeArenaId === 'ARENA_2' || activeArenaId === 'ARENA_2_PANDORA' || activeArenaId === 'arena-2' || activeArenaId === 'ARENA_2_SECTOR_X' || activeArenaId === 'ARENA_4' || activeArenaId === 'arena-4' || activeArenaId === 'ARENA_4_ORBITAL_BELT' || activeArenaId === 'ARENA_4_CANYON_DAM') {
    return false;
  }
  for (let i = 0; i < groundSegments.length; i++) {
    const seg = groundSegments[i];
    if (seg.destroyed) continue;
    if (seg.x + seg.width > minX && seg.x < maxX) {
      return true;
    }
  }
  return false;
}

export function findGroundHoleAt(x) {
  if (activeArenaId === 'ARENA_1' || activeArenaId === 'arena-1' || activeArenaId === 'HALLELUJAH_MOUNTAINS' || activeArenaId === 'ARENA_3' || activeArenaId === 'ARENA_FOUNDRY' || activeArenaId === 'arena-3' || activeArenaId === 'ARENA_2' || activeArenaId === 'ARENA_2_PANDORA' || activeArenaId === 'arena-2' || activeArenaId === 'ARENA_2_SECTOR_X' || activeArenaId === 'ARENA_4' || activeArenaId === 'arena-4' || activeArenaId === 'ARENA_4_ORBITAL_BELT' || activeArenaId === 'ARENA_4_CANYON_DAM') {
    return { holeStart: -600, holeEnd: 7200 };
  }
  if (isGroundAt(x, 0)) return null;
  let holeStart = ARENA_LEFT - 320;
  let holeEnd = ARENA_RIGHT + 320;
  for (let i = 0; i < groundSegments.length; i++) {
    const seg = groundSegments[i];
    if (!seg.destroyed) {
      if (seg.x + seg.width <= x && seg.x + seg.width > holeStart) {
        holeStart = seg.x + seg.width;
      }
      if (seg.x >= x && seg.x < holeEnd) {
        holeEnd = seg.x;
      }
    }
  }
  return { holeStart, holeEnd };
}

export function updateGroundEdgeFlags() {
  for (let i = 0; i < groundSegments.length; i++) {
    const seg = groundSegments[i];
    seg.scorchLeft = false;
    seg.scorchRight = false;
    if (seg.destroyed) continue;

    const prev = groundSegments[i - 1];
    if (prev && prev.destroyed) {
      seg.scorchLeft = true;
    }
    const next = groundSegments[i + 1];
    if (next && next.destroyed) {
      seg.scorchRight = true;
    }
  }
}

export function resetGroundSegments() {
  for (let i = 0; i < groundSegments.length; i++) {
    const seg = groundSegments[i];
    seg.destroyed = false;
    seg.scorchLeft = false;
    seg.scorchRight = false;
    seg.y = GROUND_Y;
  }
}

export function carveGroundHole(expX, expY, blastRadius = 85) {
  const topY = GROUND_Y;
  const bottomY = GROUND_Y + GROUND_SLAB_HEIGHT;
  const nearestY = Math.max(topY, Math.min(expY, bottomY));
  const distY = Math.abs(expY - nearestY);

  if (distY > blastRadius) {
    return [];
  }

  const reachX = Math.sqrt(Math.max(0, blastRadius * blastRadius - distY * distY));
  const effectiveRadius = Math.max(blastRadius * 0.70, reachX);
  const holeStart = expX - effectiveRadius;
  const holeEnd = expX + effectiveRadius;

  const destroyed = [];
  for (let i = 0; i < groundSegments.length; i++) {
    const seg = groundSegments[i];
    if (seg.destroyed) continue;

    const segLeft = seg.x;
    const segRight = seg.x + seg.width;

    if (segRight > holeStart && segLeft < holeEnd) {
      seg.destroyed = true;
      destroyed.push(seg);

      const segCenterX = seg.x + seg.width / 2;
      const segCenterY = seg.y + seg.height / 2;
      const sDx = segCenterX - expX;
      const sDy = segCenterY - expY;
      const dist = Math.sqrt(sDx * sDx + sDy * sDy) || 1;
      const normX = sDx / dist;
      const normY = sDy / dist;
      const speed = 150 + Math.random() * 160;
      if (typeof spawnConcreteDebris === 'function') {
        spawnConcreteDebris(segCenterX, segCenterY, 3, normX * speed, normY * speed - 50);
      }
      if (typeof spawnRicochetSparks === 'function') {
        spawnRicochetSparks(segCenterX, seg.y, 0, -1, 3);
      }
    }
  }

  updateGroundEdgeFlags();
  return destroyed;
}



setCameraArenaId(activeArenaId);
setCameraGroundY(GROUND_Y);

export {
  camera,
  updateCamera,
  clampCamera,
  getArenaBounds,
  world,
  devZoomLevel,
  setDevZoom,
  triggerScreenShake,
  shakeImpulse,
  applyCameraTransform,
  restoreCameraTransform,
  worldToScreen,
  screenToWorld,
  getCanvasLogicalWidth,
  getCanvasLogicalHeight,
  setCameraCanvas,
  setCameraGroundY,
  setCameraArenaId,
  getCameraArenaId,
  setCameraMouseScreenPos,
  mouseScreenPos
};

// =========================================================================
// SYSTEM HITSTOP (ZAMROŻENIE KLATKI PRZY EFEKTOWNEJ ŚMIERCI)
// =========================================================================
function isHitstopSuppressedInMenu() {
  if (typeof window === 'undefined') return false;
  return !!(window.isMenuShowcase || window.GAME_STATE?.current === 'MENU' || window.gameState === 'MENU');
}
export let hitstopFrames = 0;
export function triggerHitstop(frames = 5) {
  if (isHitstopSuppressedInMenu()) return;
  hitstopFrames = Math.max(hitstopFrames, frames);
}
export function consumeHitstop() {
  if (isHitstopSuppressedInMenu()) {
    hitstopFrames = 0;
    return false;
  }
  if (hitstopFrames > 0) {
    hitstopFrames--;
    return true;
  }
  return false;
}

export let currentDist = 0;
export let bestDistance = 0;
export const grassParticles = [];

// =========================================================================
// INTERFEJS WYBORU BRONI W DOLNYM LEWYM ROGU (PIONOWE MAŁE IKONY)
// =========================================================================
export const weaponButtons = [
  { id: 'AK47', name: 'AK', fullName: 'AK-47', type: 'AUTO', key: '1', x: 20, y: 0, w: 36, h: 36 },
  { id: 'SHOTGUN', name: 'SG', fullName: 'SHOTGUN', type: 'SEMI', key: '2', x: 20, y: 0, w: 36, h: 36 },
  { id: 'SNIPER', name: 'SR', fullName: 'BARRETT .50', type: 'SNIPER', key: '3', x: 20, y: 0, w: 36, h: 36 },
  { id: 'GRENADE', name: 'HE', fullName: 'GRENADE', type: 'TACTICAL', key: 'G', x: 20, y: 0, w: 36, h: 36 }
];

let visualViewportResizeBound = false;

export function initCanvas(canvasEl) {
  canvas = canvasEl;
  setCameraCanvas(canvasEl);
  try {
    ctx = canvas.getContext('2d', { alpha: false });
  } catch (_) {
    ctx = canvas.getContext('2d');
  }
  if (!ctx) ctx = canvas.getContext('2d');
  if (!visualViewportResizeBound && typeof window !== 'undefined' && window.visualViewport) {
    visualViewportResizeBound = true;
    window.visualViewport.addEventListener('resize', () => resize());
  }
  resize();
}

export const setupCanvas = initCanvas;
export const resizeCanvas = resize;

export function resize(player) {
  const vv = (typeof window !== 'undefined' && window.visualViewport) ? window.visualViewport : null;
  W = (vv && vv.width > 0) ? Math.ceil(vv.width) : window.innerWidth;
  H = (vv && vv.height > 0) ? Math.ceil(vv.height) : window.innerHeight;
  DPR = getOptimizedDPR();
  if (canvas && ctx) {
    const isTouch = (W <= 1024) && (('ontouchstart' in window) || (navigator && navigator.maxTouchPoints > 0));
    // Fill-Rate Limiter dla przeglądarek: 1920x1080 dla PC, 1280x720 (720p) dla urządzeń mobilnych
    // Zapobiega dławieniu GPU Metal na iOS oraz throttlowi układów Mali/Adreno w telefonach
    const MAX_PIXELS = isTouch ? (1280 * 720) : (1920 * 1080);
    const currentPixels = (W * DPR) * (H * DPR);
    let scaleDown = 1.0;
    if (currentPixels > MAX_PIXELS) {
      scaleDown = Math.sqrt(MAX_PIXELS / currentPixels);
    }
    const bufferW = Math.max(320, Math.ceil(W * DPR * scaleDown));
    const bufferH = Math.max(240, Math.ceil(H * DPR * scaleDown));

    canvas.width = bufferW;
    canvas.height = bufferH;
    if (canvas.style) {
      canvas.style.width = '100%';
      canvas.style.height = '100%';
    }
    ctx.resetTransform();
    ctx.scale(bufferW / W, bufferH / H);
    ctx.imageSmoothingEnabled = true;
  }
  updateCanvasDimensionsCache();
  GROUND_Y = 1000;
  setCameraGroundY(GROUND_Y);
  if (Array.isArray(groundSegments)) {
    for (const seg of groundSegments) {
      seg.y = GROUND_Y;
    }
  }
  invalidateSkyCache();
  const isA3 = (activeArenaId === 'ARENA_3' || activeArenaId === 'ARENA_FOUNDRY' || activeArenaId === 'arena-3');
  const isA2 = (activeArenaId === 'ARENA_2' || activeArenaId === 'ARENA_2_PANDORA' || activeArenaId === 'arena-2' || activeArenaId === 'ARENA_2_SECTOR_X');
  if (player && !isA3 && !isA2) {
    if (player.y >= GROUND_Y - player.h - 5 && player.currentGroundY === GROUND_Y) {
      player.y = GROUND_Y - player.h;
    }
  }
}



export function updateDistance(ballX) {
  currentDist = Math.max(0, Math.floor((ballX - START_X) / 14));
  if (currentDist > bestDistance) {
    bestDistance = currentDist;
  }
}

export function spawnGrass(x, y, dir) {
  const colors = ['#166534', '#78350f', '#f59e0b', '#334155'];
  for (let i = 0; i < 2; i++) {
    grassParticles.push({
      x: x + (Math.random() * 8 - 4),
      y: y - 2,
      vx: -dir * (Math.random() * 3.5 + 1.2) + (Math.random() * 1.5 - 0.75),
      vy: -(Math.random() * 3.2 + 1.2),
      size: Math.random() * 2.8 + 1.6,
      life: 1.0,
      color: colors[Math.floor(Math.random() * colors.length)]
    });
  }
}

/**
 * Spawnuje miekkie obloki pylu i drobiny zwiru pod stopami (deleguje do js/vfx/groundDust.js)
 * @param {number} x - Srodek postaci
 * @param {number} y - Poziom podloza/platformy
 * @param {object} [options] - Opcjonalne parametry (np. count)
 */
export function spawnGroundPuff(x, y, options = null) {
  spawnGroundDust(x, y, options);
}

registerGroundDustWorldProviders({
  getPlatforms: () => _worldPlatforms,
  getCustomObstacles: () => _worldCustomObstacles,
  getGroundY: () => GROUND_Y,
  getArenaId: () => activeArenaId,
  isGroundAt: (x) => isGroundAt(x)
});

export function updateParticles() {
  while (grassParticles.length > 30) {
    grassParticles.shift();
  }
  for (let i = grassParticles.length - 1; i >= 0; i--) {
    const gp = grassParticles[i];
    gp.x += gp.vx;
    gp.y += gp.vy;
    gp.vy += 0.25;
    gp.life -= 0.04;
    if (gp.life <= 0 || gp.y >= GROUND_Y) {
      grassParticles.splice(i, 1);
    }
  }
  updateGroundDust(1 / 60);
}

export function drawParticles(ctx) {
  for (const gp of grassParticles) {
    ctx.fillStyle = gp.color || '#166534';
    ctx.fillRect(gp.x, gp.y, gp.size, gp.size * 1.5);
  }
  drawGroundDust(ctx);
}


export let skyCacheVersion = 0;
export function invalidateSkyCache() {
  skyCacheVersion++;
}

// =========================================================================
// NEONOWY SYSTEM CZĄSTECZEK JETPACKA (CYJAN, BŁĘKIT, FIOLET)
// =========================================================================
export const MAX_JETPACK_PARTICLES_PC = 140;
export const MAX_JETPACK_PARTICLES_MOBILE = 72;
export const jetpackParticles = [];
let _jetpackOverwriteIdx = 0;

function isJetpackMobileMode() {
  if (isTouchDevice) return true;
  if (typeof window === 'undefined') return false;
  return (window.innerWidth <= 1024)
    && (('ontouchstart' in window) || (typeof navigator !== 'undefined' && navigator.maxTouchPoints > 0));
}

function getMaxJetpackParticles() {
  return isJetpackMobileMode() ? MAX_JETPACK_PARTICLES_MOBILE : MAX_JETPACK_PARTICLES_PC;
}

function pushJetpackParticle(entry) {
  const maxCap = getMaxJetpackParticles();
  if (jetpackParticles.length > maxCap) {
    jetpackParticles.length = maxCap;
    if (_jetpackOverwriteIdx >= maxCap) _jetpackOverwriteIdx = 0;
  }
  if (jetpackParticles.length < maxCap) {
    jetpackParticles.push(entry);
    return;
  }
  if (_jetpackOverwriteIdx >= maxCap) _jetpackOverwriteIdx = 0;
  jetpackParticles[_jetpackOverwriteIdx] = entry;
  _jetpackOverwriteIdx = (_jetpackOverwriteIdx + 1) % maxCap;
}

const _flameBatchColors = [];
const _flameBatchMap = Object.create(null);

export function spawnJetpackSparks(x, y, facing, count = 3, customColors = null, inheritVx = 0, inheritVy = 0, nozzleAngle = Math.PI / 2, floorY = null, isBoost = false) {
  const colors = customColors || ['#00e5ff', '#38bdf8', '#ffffff'];
  const actualCount = isJetpackMobileMode() ? Math.min(count, Math.max(2, Math.ceil(count * 0.72))) : count;

  for (let i = 0; i < actualCount; i++) {
    // Zwarty stożkowy rozrzut (+/- 12 stopni)
    const coneAngle = nozzleAngle + (Math.random() - 0.5) * 0.42;
    const thrustSpeed = (Math.random() * 4.5 + 3.5) * (isBoost ? 1.35 : 1.0);

    // Prędkość wylotowa z uwzględnieniem części pędu gracza
    const vx = Math.cos(coneAngle) * thrustSpeed + inheritVx * 0.30;
    const vy = Math.sin(coneAngle) * thrustSpeed + inheritVy * 0.30;

    const isSmoke = Math.random() < (isBoost ? 0.18 : 0.28);
    const col = isSmoke
      ? '#64748b'
      : colors[Math.floor(Math.random() * colors.length)];

    // Zwarte, drobne iskry w stylu Soldat (1.2 - 2.4 px) zamiast wielkich kul
    const baseSize = isSmoke
      ? (Math.random() * 1.5 + 2.5)
      : (Math.random() * 0.8 + (isBoost ? 1.5 : 1.2));

    pushJetpackParticle({
      x: x + (Math.random() * 1.6 - 0.8),
      y: y + (Math.random() * 1.6 - 0.8),
      vx,
      vy,
      size: baseSize,
      maxSize: isSmoke ? 6.8 : 2.5,
      life: 1.0,
      decay: isSmoke ? 0.035 : (isBoost ? 0.042 : 0.048),
      isFlame: !isSmoke,
      isBoost: !!isBoost,
      color: col,
      floorY: (typeof floorY === 'number') ? floorY : null
    });
  }
}

export function spawnJetpackGroundWash(x, floorY, intensity = 1.0, customColors = null) {
  if (!Number.isFinite(x) || !Number.isFinite(floorY)) return;
  const colors = customColors || ['#00e5ff', '#38bdf8', '#ffffff'];
  const clamped = Math.max(0.4, Math.min(1.8, intensity));
  const rawCount = Math.max(3, Math.min(6, Math.round(3 * clamped)));
  const count = isJetpackMobileMode() ? Math.min(rawCount, 4) : rawCount;

  for (let i = 0; i < count; i++) {
    const side = (i % 2 === 0) ? -1 : 1;
    const speed = (2.2 + Math.random() * 3.4) * clamped;
    const isDust = Math.random() < 0.60;
    const col = isDust
      ? '#94a3b8'
      : colors[Math.floor(Math.random() * colors.length)];

    pushJetpackParticle({
      x: x + side * (2 + Math.random() * 6),
      y: floorY - 1.5 - Math.random() * 2.5,
      vx: side * speed,
      vy: -(0.35 + Math.random() * 0.9),
      size: isDust ? (2.0 + Math.random() * 1.6) : (1.1 + Math.random() * 0.6),
      maxSize: isDust ? 6.0 : 2.0,
      life: 0.85,
      decay: isDust ? 0.042 : 0.060,
      isFlame: !isDust,
      isBoost: false,
      color: col,
      floorY
    });
  }
}

export function updateJetpackParticles() {
  for (let i = jetpackParticles.length - 1; i >= 0; i--) {
    const p = jetpackParticles[i];
    p.x += p.vx;
    p.y += p.vy;

    // Kontakt z podłożem: delikatny ślizg poziomy bez przerysowanych plam
    if (typeof p.floorY === 'number' && p.y >= p.floorY - 1) {
      p.y = p.floorY - 1;
      p.vy = 0;
      p.vx *= 0.85;
      p.life -= 0.03;
    }

    // Naturalny opór powietrza
    p.vx *= 0.94;
    p.vy *= 0.94;
    p.life -= p.decay;

    if (p.isFlame) {
      if (p.life < 0.45) {
        p.isFlame = false;
        p.color = '#64748b';
      }
    } else {
      p.size = Math.min(p.maxSize, p.size + 0.10);
      p.vy -= 0.02;
    }

    if (p.life <= 0) {
      const lastIdx = jetpackParticles.length - 1;
      if (i !== lastIdx) jetpackParticles[i] = jetpackParticles[lastIdx];
      jetpackParticles.pop();
    }
  }
}

export function clearWorldParticles() {
  grassParticles.length = 0;
  jetpackParticles.length = 0;
  _jetpackOverwriteIdx = 0;
  clearGroundDust();
}

export function drawJetpackParticles(ctx) {
  if (jetpackParticles.length === 0) return;

  const camW = typeof getCanvasLogicalWidth === 'function' ? getCanvasLogicalWidth() : 1920;
  const camH = typeof getCanvasLogicalHeight === 'function' ? getCanvasLogicalHeight() : 1080;
  const zoom = camera && camera.zoom ? camera.zoom : 1;
  const viewW = camera.viewWidth || (camW / zoom);
  const viewH = camera.viewHeight || (camH / zoom);
  const margin = 60;
  const minX = camera.x - margin;
  const maxX = camera.x + viewW + margin;
  const minY = camera.y - margin;
  const maxY = camera.y + viewH + margin;

  // 1. Dym: delikatne, małe chmurki zgrupowane w jedną ścieżkę
  ctx.save();
  ctx.fillStyle = '#64748b';
  ctx.globalAlpha = 0.30;
  ctx.beginPath();
  let hasSmoke = false;
  for (let i = 0; i < jetpackParticles.length; i++) {
    const p = jetpackParticles[i];
    if (p.isFlame) continue;
    if (p.x < minX || p.x > maxX || p.y < minY || p.y > maxY) continue;

    hasSmoke = true;
    ctx.moveTo(p.x + p.size, p.y);
    ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
  }
  if (hasSmoke) {
    ctx.fill();
  }
  ctx.restore();

  // 2. Iskry i mikro-smugi w stylu Soldat (odcinki linii zgrupowane po kolorze w trybie lighter, zero alokacji)
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  ctx.lineCap = 'round';

  for (let i = 0; i < _flameBatchColors.length; i++) {
    _flameBatchMap[_flameBatchColors[i]].length = 0;
  }
  _flameBatchColors.length = 0;

  for (let i = 0; i < jetpackParticles.length; i++) {
    const p = jetpackParticles[i];
    if (!p.isFlame) continue;
    if (p.x < minX || p.x > maxX || p.y < minY || p.y > maxY) continue;

    const col = p.color || '#00e5ff';
    let b = _flameBatchMap[col];
    if (!b) {
      b = [];
      _flameBatchMap[col] = b;
    }
    if (b.length === 0) {
      _flameBatchColors.push(col);
    }
    b.push(p);
  }

  // Rysowanie batched per kolor (bez save/translate/rotate/ellipse i bez alokacji Map/Array w pętli)
  ctx.lineWidth = 2.2;
  for (let c = 0; c < _flameBatchColors.length; c++) {
    const col = _flameBatchColors[c];
    const particles = _flameBatchMap[col];
    ctx.strokeStyle = col;
    ctx.beginPath();
    for (let i = 0; i < particles.length; i++) {
      const p = particles[i];
      const tailMult = (p.isBoost || (p.vx * p.vx + p.vy * p.vy) > 36) ? 1.7 : 1.25;
      ctx.moveTo(p.x, p.y);
      ctx.lineTo(p.x - p.vx * tailMult, p.y - p.vy * tailMult);
    }
    ctx.stroke();
  }

  // Biały rdzeń o wysokiej energii
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 1.0;
  ctx.beginPath();
  let hasCore = false;
  for (let i = 0; i < jetpackParticles.length; i++) {
    const p = jetpackParticles[i];
    if (!p.isFlame || p.life <= 0.5) continue;
    if (p.x < minX || p.x > maxX || p.y < minY || p.y > maxY) continue;

    hasCore = true;
    ctx.moveTo(p.x, p.y);
    ctx.lineTo(p.x - p.vx * 0.6, p.y - p.vy * 0.6);
  }
  if (hasCore) {
    ctx.stroke();
  }

  ctx.restore();
}

export function dist(x1, y1, x2, y2) {
  return Math.sqrt((x2 - x1) ** 2 + (y2 - y1) ** 2);
}

export function distToSegment(px, py, x1, y1, x2, y2) {
  const l2 = (x2 - x1) ** 2 + (y2 - y1) ** 2;
  if (l2 === 0) return { dist: Math.sqrt((px - x1) ** 2 + (py - y1) ** 2), t: 0 };
  const t = Math.max(0, Math.min(1, ((px - x1) * (x2 - x1) + (py - y1) * (y2 - y1)) / l2));
  return { dist: Math.sqrt((px - (x1 + t * (x2 - x1))) ** 2 + (py - (y1 + t * (y2 - y1))) ** 2), t };
}

export function resolveSegmentCollision(b, x1, y1, x2, y2, thickness, v1x, v1y, v2x, v2y, restitution, friction) {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const l2 = dx * dx + dy * dy;
  if (l2 === 0) return false;

  const t = Math.max(0, Math.min(1, ((b.x - x1) * dx + (b.y - y1) * dy) / l2));
  const px = x1 + t * dx;
  const py = y1 + t * dy;
  const d = Math.hypot(b.x - px, b.y - py);
  const cR = b.colRadius !== undefined ? b.colRadius : b.radius;
  const minDist = cR + thickness;

  if (d < minDist) {
    let nx = 0;
    let ny = -1;
    if (d > 0.0001) {
      nx = (b.x - px) / d;
      ny = (b.y - py) / d;
    } else {
      const len = Math.sqrt(dx * dx + dy * dy);
      if (len > 0) {
        nx = -dy / len;
        ny = dx / len;
      }
    }

    const pen = minDist - d;
    b.x += nx * pen;
    b.y += ny * pen;

    const svx = v1x + t * (v2x - v1x);
    const svy = v1y + t * (v2y - v1y);

    const rvx = b.vx - svx;
    const rvy = b.vy - svy;
    const vn = rvx * nx + rvy * ny;

    if (vn < 0) {
      const rest = restitution !== undefined ? restitution : 0.72;
      const fric = friction !== undefined ? friction : 0.35;
      const jn = -(1 + rest) * vn;
      const tx = -ny;
      const ty = nx;
      const vt = rvx * tx + rvy * ty;
      const jt = -vt * fric;

      b.vx += (jn * nx) + (jt * tx);
      b.vy += (jn * ny) + (jt * ty);
      b.spin += jt * 0.08;
    }
    return true;
  }
  return false;
}


let lastTime = performance.now();
let frameCount = 0;
export let currentFps = 60;

export function updateFps() {
  frameCount++;
  const now = performance.now();
  const elapsed = now - lastTime;
  if (elapsed >= 500) {
    const rawFps = (frameCount * 1000) / elapsed;
    currentFps = (rawFps >= 58.5 && rawFps <= 61.5) ? 60 : Math.round(rawFps);
    frameCount = 0;
    lastTime = now;
  }
}

