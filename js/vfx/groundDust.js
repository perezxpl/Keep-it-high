// =========================================================================
// VFX/GROUNDDUST.JS - MIEKKI KURZ I ZWIR POD STOPAMI (PLATFORM-AWARE)
// Pre-baked offscreen sprites (zero fillRect clouds, zero per-frame allocs),
// twardy limit puli (PC / mobile) i jednorazowe wyznaczenie floorY w spawnie.
// =========================================================================

import { isTouchDevice } from '../config.js';
import { camera, getCanvasLogicalWidth, getCanvasLogicalHeight } from '../camera.js';

export const MAX_GROUND_DUST_PC = 52;
export const MAX_GROUND_DUST_MOBILE = 30;

export const groundDustParticles = [];

const GRIT_COLORS_WARM = ['#9c8c78', '#786858', '#b8a892', '#52493f'];
const GRIT_COLORS_COOL = ['#94a3b8', '#64748b', '#cbd5e1', '#475569'];

let _overwriteIdx = 0;
let _dustSprites = null;

const _resolver = {
  getPlatforms: null,
  getCustomObstacles: null,
  getGroundY: null,
  getArenaId: null,
  isGroundAt: null
};

function isMobilePerfMode() {
  if (isTouchDevice) return true;
  if (typeof window === 'undefined') return false;
  return (window.innerWidth <= 1024)
    && (('ontouchstart' in window) || (typeof navigator !== 'undefined' && navigator.maxTouchPoints > 0));
}

export function getMaxGroundDustParticles() {
  return isMobilePerfMode() ? MAX_GROUND_DUST_MOBILE : MAX_GROUND_DUST_PC;
}

/**
 * Rejestruje lekkie dostawcy geometrii i stanu swiata bez cyklicznych importow.
 */
export function registerGroundDustWorldProviders(providers) {
  if (!providers || typeof providers !== 'object') return;
  if (typeof providers.getPlatforms === 'function') _resolver.getPlatforms = providers.getPlatforms;
  if (typeof providers.getCustomObstacles === 'function') _resolver.getCustomObstacles = providers.getCustomObstacles;
  if (typeof providers.getGroundY === 'function') _resolver.getGroundY = providers.getGroundY;
  if (typeof providers.getArenaId === 'function') _resolver.getArenaId = providers.getArenaId;
  if (typeof providers.isGroundAt === 'function') _resolver.isGroundAt = providers.isGroundAt;
}

function buildSoftCloudSprite(coreRgba, midRgba, edgeRgba, lobes) {
  const size = 48;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const sctx = c.getContext('2d');
  if (!sctx) return c;

  for (let i = 0; i < lobes.length; i++) {
    const lb = lobes[i];
    const grad = sctx.createRadialGradient(lb.x, lb.y, 1, lb.x, lb.y, lb.r);
    grad.addColorStop(0.0, coreRgba);
    grad.addColorStop(0.48, midRgba);
    grad.addColorStop(0.82, edgeRgba);
    grad.addColorStop(1.0, 'rgba(0, 0, 0, 0)');
    sctx.fillStyle = grad;
    sctx.beginPath();
    sctx.arc(lb.x, lb.y, lb.r, 0, Math.PI * 2);
    sctx.fill();
  }
  return c;
}

/**
 * Leniwa inicjalizacja dwoch pre-baked sprajtow chmur pylu (raz na sesje).
 * Brak ctx.filter i setTransform dla pelnej kompatybilnosci mobile / verify-syntax.
 */
function ensureDustSprites() {
  if (_dustSprites || typeof document === 'undefined') return _dustSprites;
  const warm = buildSoftCloudSprite(
    'rgba(210, 194, 170, 0.72)',
    'rgba(156, 138, 114, 0.42)',
    'rgba(104, 90, 76, 0.14)',
    [
      { x: 22, y: 24, r: 17 },
      { x: 30, y: 21, r: 14 },
      { x: 18, y: 28, r: 13 }
    ]
  );
  const cool = buildSoftCloudSprite(
    'rgba(203, 213, 225, 0.70)',
    'rgba(148, 163, 184, 0.40)',
    'rgba(71, 85, 105, 0.14)',
    [
      { x: 25, y: 24, r: 17 },
      { x: 17, y: 22, r: 13 },
      { x: 30, y: 27, r: 13 }
    ]
  );
  _dustSprites = [warm, cool];
  return _dustSprites;
}

function pickArenaDustVariant() {
  const raw = _resolver.getArenaId ? String(_resolver.getArenaId() || '') : '';
  const id = raw.toUpperCase();
  if (id.includes('ARENA_1') || id.includes('ARENA-1') || id.includes('ARENA_5') || id.includes('ARENA-5') || id.includes('PREFAB')) {
    return Math.random() < 0.78 ? 1 : 0;
  }
  if (id.includes('ARENA_3') || id.includes('ARENA-3') || id.includes('FOUNDRY') || id.includes('ARENA_4') || id.includes('CALDERA')) {
    return Math.random() < 0.76 ? 0 : 1;
  }
  return Math.random() < 0.5 ? 0 : 1;
}

/**
 * Jednorazowe wyznaczenie powierzchni podloza/platformy pod punktem (x, y).
 * Obsluguje prostokaty, rampy (isSlope), wielokaty zamkniete oraz przeszkody.
 */
export function resolveGroundDustFloorY(x, y, fallbackGroundY = 1000, platforms = null, customObstacles = null, isGroundAtFn = null) {
  let bestFloor = Infinity;
  const minAcceptY = y - 18;
  const maxAcceptY = y + 90;

  if (Array.isArray(platforms)) {
    for (let i = 0; i < platforms.length; i++) {
      const p = platforms[i];
      if (!p || p.solid === false || p.isWall || p.destroyed || p.isDestroyed || p.intact === false) continue;

      if (p.isClosedPolygon || (Array.isArray(p.polygon) && p.polygon.length >= 3)) {
        const b = p._polyBounds;
        if (b && (x < b.minX - 4 || x > b.maxX + 4)) continue;
        const poly = p.polygon;
        if (Array.isArray(poly) && poly.length >= 3) {
          for (let j = 0, n = poly.length; j < n; j++) {
            const a = poly[j];
            const c = poly[(j + 1) % n];
            const minEx = a.x < c.x ? a.x : c.x;
            const maxEx = a.x > c.x ? a.x : c.x;
            if (x < minEx - 2 || x > maxEx + 2) continue;
            const dx = c.x - a.x;
            if (Math.abs(dx) < 0.001) continue;
            const t = (x - a.x) / dx;
            if (t < -0.02 || t > 1.02) continue;
            const clampedT = t < 0 ? 0 : (t > 1 ? 1 : t);
            const edgeY = a.y + (c.y - a.y) * clampedT;
            if (edgeY >= minAcceptY && edgeY <= maxAcceptY && edgeY < bestFloor) {
              bestFloor = edgeY;
            }
          }
          continue;
        }
      }

      const left = p.x;
      const w = p.w;
      if (typeof left !== 'number' || typeof w !== 'number' || w <= 0) continue;
      if (x < left - 4 || x > left + w + 4) continue;

      let topY = NaN;
      if (p.isSlope && typeof p.y1 === 'number' && typeof p.y2 === 'number') {
        const t = Math.max(0, Math.min(1, (x - left) / w));
        topY = p.y1 + (p.y2 - p.y1) * t;
      } else if (typeof p.y === 'number') {
        topY = p.y;
      } else if (typeof p.relY === 'number') {
        topY = fallbackGroundY - p.relY;
      }
      if (Number.isFinite(topY) && topY >= minAcceptY && topY <= maxAcceptY && topY < bestFloor) {
        bestFloor = topY;
      }
    }
  }

  if (Array.isArray(customObstacles)) {
    for (let i = 0; i < customObstacles.length; i++) {
      const obs = customObstacles[i];
      if (!obs || obs.exploded) continue;
      const ow = obs.w || 30;
      if (x < obs.x - 4 || x > obs.x + ow + 4) continue;
      const topY = (typeof obs.y === 'number') ? obs.y : (fallbackGroundY - (obs.relY || 0));
      if (Number.isFinite(topY) && topY >= minAcceptY && topY <= maxAcceptY && topY < bestFloor) {
        bestFloor = topY;
      }
    }
  }

  if (Number.isFinite(bestFloor)) return bestFloor;

  if (Number.isFinite(fallbackGroundY) && fallbackGroundY >= minAcceptY && fallbackGroundY <= maxAcceptY) {
    if (typeof isGroundAtFn !== 'function' || isGroundAtFn(x)) {
      return fallbackGroundY;
    }
  }

  return y + 1;
}

function pushDustEntry(entry) {
  const maxCap = getMaxGroundDustParticles();
  if (groundDustParticles.length > maxCap) {
    groundDustParticles.length = maxCap;
    if (_overwriteIdx >= maxCap) _overwriteIdx = 0;
  }
  if (groundDustParticles.length < maxCap) {
    groundDustParticles.push(entry);
    return;
  }
  if (_overwriteIdx >= maxCap) _overwriteIdx = 0;
  groundDustParticles[_overwriteIdx] = entry;
  _overwriteIdx = (_overwriteIdx + 1) % maxCap;
}

/**
 * Spawnuje miekkie, rozszerzajace sie obloki pylu (75%) oraz drobiny zwiru (25%),
 * respektujac powierzchnie platformy wyznaczona raz w momencie spawnu.
 */
export function spawnGroundDust(x, y, options = null) {
  if (!Number.isFinite(x) || !Number.isFinite(y)) return;

  const mobile = isMobilePerfMode();
  const baseCount = (options && typeof options.count === 'number')
    ? Math.max(1, Math.min(12, Math.round(options.count)))
    : (mobile ? 5 : 7);

  const fallbackGroundY = _resolver.getGroundY ? _resolver.getGroundY() : 1000;
  const platforms = _resolver.getPlatforms ? _resolver.getPlatforms() : null;
  const obstacles = _resolver.getCustomObstacles ? _resolver.getCustomObstacles() : null;
  const isGroundAtFn = _resolver.isGroundAt;
  const floorY = resolveGroundDustFloorY(x, y, fallbackGroundY, platforms, obstacles, isGroundAtFn);
  const spawnY = Math.min(y, floorY) - 1;

  for (let i = 0; i < baseCount; i++) {
    const isCloud = (i === 0) ? true : (Math.random() < 0.75);
    const spreadX = (Math.random() * 24 - 12);
    const variant = pickArenaDustVariant();

    if (isCloud) {
      const maxLife = 0.52 + Math.random() * 0.30;
      const baseRadius = 8.5 + Math.random() * 4.5;
      pushDustEntry({
        kind: 'cloud',
        x: x + spreadX,
        y: spawnY - Math.random() * 2.5,
        vx: (Math.random() * 3.2 - 1.6),
        vy: -(0.35 + Math.random() * 1.15),
        floorY,
        baseRadius,
        scale: 0.55,
        startScale: 0.55,
        endScale: 1.55 + Math.random() * 0.25,
        age: 0,
        maxLife,
        baseAlpha: 0.42 + Math.random() * 0.22,
        alpha: 0.32,
        variant,
        rot: Math.random() * Math.PI * 2,
        vRot: (Math.random() - 0.5) * 0.04
      });
    } else {
      const maxLife = 0.48 + Math.random() * 0.34;
      const palette = variant === 0 ? GRIT_COLORS_WARM : GRIT_COLORS_COOL;
      pushDustEntry({
        kind: 'grit',
        x: x + spreadX * 0.85,
        y: spawnY - 1,
        vx: (Math.random() * 4.4 - 2.2),
        vy: -(1.6 + Math.random() * 2.6),
        floorY,
        size: 1.6 + Math.random() * 1.6,
        age: 0,
        maxLife,
        alpha: 0.92,
        color: palette[Math.floor(Math.random() * palette.length)],
        rot: Math.random() * Math.PI * 2,
        vRot: (Math.random() - 0.5) * 0.28,
        bounces: 0
      });
    }
  }
}

export function updateGroundDust(dt = 1 / 60) {
  if (groundDustParticles.length === 0) return;

  for (let i = groundDustParticles.length - 1; i >= 0; i--) {
    const p = groundDustParticles[i];
    p.age += dt;
    if (p.age >= p.maxLife) {
      const lastIdx = groundDustParticles.length - 1;
      if (i !== lastIdx) groundDustParticles[i] = groundDustParticles[lastIdx];
      groundDustParticles.pop();
      continue;
    }

    const t = p.age / p.maxLife;
    if (p.kind === 'cloud') {
      p.vx *= 0.92;
      p.vy *= 0.94;
      p.vy -= 0.022;
      p.x += p.vx;
      p.y += p.vy;
      p.rot += p.vRot;

      if (p.y > p.floorY - 1.5) {
        p.y = p.floorY - 1.5;
        p.vy = -Math.abs(p.vy) * 0.08;
        p.vx *= 0.86;
      }

      const easeOut = 1 - (1 - t) * (1 - t);
      p.scale = p.startScale + (p.endScale - p.startScale) * easeOut;
      const fadeIn = t < 0.14 ? (t / 0.14) : 1;
      const fadeOut = (1 - t) * (1 - t);
      p.alpha = p.baseAlpha * fadeIn * fadeOut;
    } else {
      p.vy += 0.24;
      p.x += p.vx;
      p.y += p.vy;
      p.rot += p.vRot;

      if (p.y >= p.floorY - p.size * 0.5) {
        p.y = p.floorY - p.size * 0.5;
        if (p.bounces < 2 && Math.abs(p.vy) > 0.8) {
          p.vy = -Math.abs(p.vy) * 0.36;
          p.vx *= 0.72;
          p.vRot *= 0.6;
          p.bounces++;
        } else {
          p.vy = 0;
          p.vx *= 0.78;
          p.vRot *= 0.5;
        }
      }

      p.alpha = t > 0.55 ? Math.max(0, 1 - (t - 0.55) / 0.45) : 0.92;
    }
  }
}

export function drawGroundDust(ctx) {
  if (!ctx || groundDustParticles.length === 0) return;

  const camW = typeof getCanvasLogicalWidth === 'function' ? getCanvasLogicalWidth() : 1920;
  const camH = typeof getCanvasLogicalHeight === 'function' ? getCanvasLogicalHeight() : 1080;
  const zoom = camera && camera.zoom ? camera.zoom : 1;
  const viewW = (camera && camera.viewWidth) || (camW / zoom);
  const viewH = (camera && camera.viewHeight) || (camH / zoom);
  const margin = 80;
  const minX = (camera ? camera.x : 0) - margin;
  const maxX = (camera ? camera.x : 0) + viewW + margin;
  const minY = (camera ? camera.y : 0) - margin;
  const maxY = (camera ? camera.y : 0) + viewH + margin;

  const sprites = ensureDustSprites();

  ctx.save();
  // 1. Miekkie, rozszerzajace sie obloki pylu (pre-baked offscreen sprites)
  for (let i = 0; i < groundDustParticles.length; i++) {
    const p = groundDustParticles[i];
    if (p.kind !== 'cloud' || p.alpha <= 0.015) continue;
    if (p.x < minX || p.x > maxX || p.y < minY || p.y > maxY) continue;

    const r = p.baseRadius * p.scale;
    const sprite = sprites ? sprites[p.variant || 0] : null;
    ctx.globalAlpha = p.alpha;
    if (sprite) {
      ctx.drawImage(sprite, p.x - r, p.y - r * 0.88, r * 2, r * 1.76);
    } else {
      ctx.fillStyle = p.variant === 0 ? '#b8a892' : '#cbd5e1';
      ctx.beginPath();
      ctx.arc(p.x, p.y, r * 0.55, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // 2. Drobne, obracajace sie odlamki zwiru i gruzu
  for (let i = 0; i < groundDustParticles.length; i++) {
    const p = groundDustParticles[i];
    if (p.kind !== 'grit' || p.alpha <= 0.02) continue;
    if (p.x < minX || p.x > maxX || p.y < minY || p.y > maxY) continue;

    const hs = p.size * 0.5;
    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.rotate(p.rot);
    ctx.globalAlpha = p.alpha;
    ctx.fillStyle = p.color;
    ctx.beginPath();
    ctx.moveTo(-hs, -hs * 0.65);
    ctx.lineTo(hs * 0.9, -hs * 0.95);
    ctx.lineTo(hs, hs * 0.7);
    ctx.lineTo(-hs * 0.7, hs * 0.85);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }
  ctx.restore();
}

export function clearGroundDust() {
  groundDustParticles.length = 0;
  _overwriteIdx = 0;
}
