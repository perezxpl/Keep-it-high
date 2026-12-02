// =========================================================================
// PROJECTILES/EFFECTS.JS - GRUZ, KULE OGNIA EKSPLOZJI, KRATERY I DYM
// =========================================================================

import { getActiveArena } from '../arenas/index.js';
import { isGroundAt } from '../world.js';
import { ARENA_PLATFORMS, activeArenaId, getPlatformSurfaceY } from '../obstacles.js';
import {
  rubbleParticles,
  explosionEffects,
  explosionCraters,
  grenadeSmokeParticles,
  getProjectileViewBounds
} from './state.js';

const RUBBLE_COLORS = ['#475569', '#334155', '#64748b', '#94a3b8', '#1e293b', '#f97316'];

/**
 * Fizyczne czasteczki gruzu i betonu odbijajace sie od podloza
 */
export function spawnRubbleDebris(x, y, count = 12) {
  const clampedCount = Math.min(count, 12);

  while (rubbleParticles.length + clampedCount > 40 && rubbleParticles.length > 0) {
    rubbleParticles.shift();
  }

  for (let i = 0; i < clampedCount; i++) {
    const angle = Math.random() * Math.PI * 2;
    const speed = Math.random() * 6.5 + 2.5;

    rubbleParticles.push({
      x: x + (Math.random() - 0.5) * 20,
      y: y + (Math.random() - 0.5) * 20,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed - (Math.random() * 4.5 + 2.0),
      size: Math.random() * 5 + 3,
      angle: Math.random() * Math.PI * 2,
      vRot: (Math.random() - 0.5) * 0.35,
      color: RUBBLE_COLORS[Math.floor(Math.random() * RUBBLE_COLORS.length)],
      bounces: 0,
      maxBounces: 2,
      isGrounded: false,
      life: 180,
      maxLife: 180,
      alpha: 1.0
    });
  }
}

export function updateRubbleParticles(groundY, platforms) {
  while (rubbleParticles.length > 40) {
    rubbleParticles.shift();
  }

  const curArena = getActiveArena?.();
  const isA2 = (curArena?.id === 'arena-2' || activeArenaId === 'ARENA_2' || activeArenaId === 'arena-2' || activeArenaId === 'ARENA_2_PANDORA' || activeArenaId === 'ARENA_2_SECTOR_X');
  const isA3 = (curArena?.id === 'arena-3' || activeArenaId === 'ARENA_3' || activeArenaId === 'arena-3' || activeArenaId === 'ARENA_FOUNDRY');

  for (let i = rubbleParticles.length - 1; i >= 0; i--) {
    const r = rubbleParticles[i];
    r.life--;
    if (r.life <= 0) {
      rubbleParticles.splice(i, 1);
      continue;
    }

    if (r.life < 40) {
      r.alpha = r.life / 40;
    }

    if (!r.isGrounded) {
      r.vy += 0.38;
      r.x += r.vx;
      r.y += r.vy;
      r.angle += r.vRot;

      let platFloorY = Infinity;
      const activePlats = platforms || ARENA_PLATFORMS;
      if (Array.isArray(activePlats)) {
        for (let j = 0; j < activePlats.length; j++) {
          const p = activePlats[j];
          if (!p || p.solid === false) continue;
          if (r.x >= p.x - 4 && r.x <= p.x + p.w + 4) {
            const py = (p.surfacePoints && typeof getPlatformSurfaceY === 'function')
              ? getPlatformSurfaceY(p, r.x, groundY)
              : ((p.y !== undefined) ? p.y : (groundY - (p.relY || 0)));
            if (py < platFloorY && r.y >= py - 8 && r.y <= py + 20) {
              platFloorY = py;
            }
          }
        }
      }

      if (platFloorY !== Infinity) {
        r.y = platFloorY;
        r.vy = -r.vy * 0.45;
        r.vx *= 0.65;
        r.bounces++;
        if (r.bounces >= r.maxBounces || Math.abs(r.vy) < 0.6) {
          r.isGrounded = true;
          r.vy = 0;
          r.vx = 0;
        }
      } else if (!isA2 && !isA3 && (typeof isGroundAt === 'function' ? isGroundAt(r.x, 2) : true)) {
        if (r.y >= groundY) {
          r.y = groundY;
          r.vy = -r.vy * 0.45;
          r.vx *= 0.65;
          r.bounces++;
          if (r.bounces >= r.maxBounces || Math.abs(r.vy) < 0.6) {
            r.isGrounded = true;
            r.vy = 0;
            r.vx = 0;
          }
        }
      } else if (isA2 && r.y >= 1440) {
        rubbleParticles.splice(i, 1);
        continue;
      } else if (r.y > 1700) {
        rubbleParticles.splice(i, 1);
        continue;
      }
    }
  }

  while (rubbleParticles.length > 40) {
    rubbleParticles.shift();
  }
}

export function drawRubbleParticles(ctx) {
  if (!ctx || rubbleParticles.length === 0) return;
  const bounds = getProjectileViewBounds(ctx);
  const viewLeft = bounds.viewLeft;
  const viewRight = bounds.viewRight;

  ctx.save();
  // 1. Gruz szary/betonowy - 1 wspolna sciezka i 1 wywolanie fill()
  ctx.fillStyle = '#475569';
  ctx.beginPath();
  let hasRubble = false;

  for (let i = 0; i < rubbleParticles.length; i++) {
    const r = rubbleParticles[i];
    if (r.color === '#f97316') continue;
    if (r.x + (r.size || 6) < viewLeft || r.x - (r.size || 6) > viewRight) continue;
    hasRubble = true;
    const s = r.size || 4;
    ctx.rect(r.x - s * 0.5, r.y - s * 0.38, s, s * 0.75);
  }
  if (hasRubble) {
    ctx.fill();
  }

  // 2. Zarzace iskry / odlamki pomaranczowe - 1 wspolny fill()
  ctx.fillStyle = '#f97316';
  ctx.beginPath();
  let hasSparks = false;

  for (let i = 0; i < rubbleParticles.length; i++) {
    const r = rubbleParticles[i];
    if (r.color !== '#f97316') continue;
    if (r.x + (r.size || 6) < viewLeft || r.x - (r.size || 6) > viewRight) continue;
    hasSparks = true;
    const s = r.size || 4;
    ctx.rect(r.x - s * 0.5, r.y - s * 0.38, s, s * 0.75);
  }
  if (hasSparks) {
    ctx.fill();
  }

  ctx.restore();
}

/**
 * Blysk i rozrastajaca sie fala uderzeniowa eksplozji
 */
export function spawnExplosionEffect(x, y, maxRadius = 145, options = {}) {
  while (explosionEffects.length >= 15) {
    explosionEffects.shift();
  }
  explosionEffects.push({
    x,
    y,
    currentRadius: 10,
    maxRadius,
    shockwaveRadius: 15,
    maxShockwaveRadius: maxRadius * 1.25,
    life: 28,
    maxLife: 28,
    flashAlpha: 1.0,
    flashFrames: 2,
    flashRadius: 60,
    isToxic: !!options.isToxic,
    glowColor: options.glowColor || null
  });
}

export function updateExplosionEffects() {
  while (explosionEffects.length > 15) {
    explosionEffects.shift();
  }
  for (let i = explosionEffects.length - 1; i >= 0; i--) {
    const ef = explosionEffects[i];
    ef.life--;
    if (ef.life <= 0) {
      explosionEffects.splice(i, 1);
      continue;
    }

    if (ef.flashFrames > 0) {
      ef.flashFrames--;
    }

    const progress = 1 - (ef.life / ef.maxLife);
    ef.currentRadius = 10 + (ef.maxRadius - 10) * Math.sin(progress * Math.PI * 0.5);
    ef.shockwaveRadius = 15 + (ef.maxShockwaveRadius - 15) * progress;
    ef.flashAlpha = Math.max(0, 1 - progress * 1.5);
  }
}

let _normalFireSprite = null;
let _toxicFireSprite = null;

function getExplosionFireSprite(isToxic = false) {
  if (typeof document === 'undefined') return null;
  if (isToxic) {
    if (!_toxicFireSprite) {
      _toxicFireSprite = document.createElement('canvas');
      _toxicFireSprite.width = 128;
      _toxicFireSprite.height = 128;
      const c = _toxicFireSprite.getContext('2d');
      if (c) {
        const g = c.createRadialGradient(64, 64, 0, 64, 64, 64);
        g.addColorStop(0.0, 'rgba(255, 255, 255, 1.0)');
        g.addColorStop(0.25, 'rgba(220, 252, 231, 0.95)');
        g.addColorStop(0.55, 'rgba(74, 222, 128, 0.85)');
        g.addColorStop(0.85, 'rgba(22, 163, 74, 0.55)');
        g.addColorStop(1.0, 'rgba(0, 0, 0, 0)');
        c.fillStyle = g;
        c.fillRect(0, 0, 128, 128);
      }
    }
    return _toxicFireSprite;
  }
  if (!_normalFireSprite) {
    _normalFireSprite = document.createElement('canvas');
    _normalFireSprite.width = 128;
    _normalFireSprite.height = 128;
    const c = _normalFireSprite.getContext('2d');
    if (c) {
      const g = c.createRadialGradient(64, 64, 0, 64, 64, 64);
      g.addColorStop(0.0, 'rgba(255, 255, 255, 1.0)');
      g.addColorStop(0.25, 'rgba(254, 215, 170, 0.95)');
      g.addColorStop(0.55, 'rgba(249, 115, 22, 0.80)');
      g.addColorStop(0.85, 'rgba(239, 68, 68, 0.50)');
      g.addColorStop(1.0, 'rgba(0, 0, 0, 0)');
      c.fillStyle = g;
      c.fillRect(0, 0, 128, 128);
    }
  }
  return _normalFireSprite;
}

export function drawExplosionEffects(ctx) {
  if (!ctx || explosionEffects.length === 0) return;
  const bounds = getProjectileViewBounds(ctx);
  const viewLeft = bounds.viewLeft;
  const viewRight = bounds.viewRight;
  for (let i = 0; i < explosionEffects.length; i++) {
    const ef = explosionEffects[i];
    const maxR = Math.max(ef.currentRadius || 40, ef.shockwaveRadius || 60, ef.flashRadius || 60);
    if (ef.x + maxR < viewLeft || ef.x - maxR > viewRight) continue;

    const progress = 1 - (ef.life / ef.maxLife);
    const alpha = Math.max(0, 1 - progress);

    ctx.save();

    const sprite = getExplosionFireSprite(ef.isToxic);
    if (sprite) {
      ctx.globalAlpha = alpha;
      ctx.drawImage(sprite, ef.x - ef.currentRadius, ef.y - ef.currentRadius, ef.currentRadius * 2, ef.currentRadius * 2);
    }

    if (ef.flashFrames > 0) {
      const fRad = ef.flashRadius || 60;
      ctx.fillStyle = 'rgba(255, 255, 255, 0.35)';
      ctx.beginPath();
      ctx.arc(ef.x, ef.y, fRad * 1.4, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = '#FFFFFF';
      ctx.beginPath();
      ctx.arc(ef.x, ef.y, fRad, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.restore();
  }
}

/**
 * Slady przypalenia po wybuchu (Craters / Scorch marks)
 */
export function addExplosionCrater(x, y, r) {
  explosionCraters.push({
    x,
    y,
    r: r || 25,
    life: 900
  });
  while (explosionCraters.length > 25) {
    explosionCraters.shift();
  }
}

export function drawExplosionCraters(ctx) {
  // Pusta funkcja - zachowana dla zgodnosci API
}

/**
 * Smugi dymu z lecacgo granatu (zoptymalizowane pod 60 FPS)
 */
export function spawnGrenadeSmokePuff(x, y) {
  if (grenadeSmokeParticles.length > 30) {
    grenadeSmokeParticles.shift();
  }
  grenadeSmokeParticles.push({
    x: x + (Math.random() - 0.5) * 4,
    y: y + (Math.random() - 0.5) * 4,
    vx: (Math.random() - 0.5) * 0.6,
    vy: (Math.random() - 0.5) * 0.6 - 0.3,
    size: Math.random() * 3.5 + 2,
    alpha: 0.65,
    life: 30,
    maxLife: 30
  });
}

export function updateGrenadeSmoke() {
  for (let i = grenadeSmokeParticles.length - 1; i >= 0; i--) {
    const s = grenadeSmokeParticles[i];
    s.life--;
    if (s.life <= 0) {
      grenadeSmokeParticles.splice(i, 1);
      continue;
    }
    s.x += s.vx;
    s.y += s.vy;
    s.size += 0.18;
    s.alpha = (s.life / s.maxLife) * 0.65;
  }
}

export function drawGrenadeSmoke(ctx) {
  if (grenadeSmokeParticles.length === 0) return;
  const bounds = getProjectileViewBounds(ctx);
  const viewLeft = bounds.viewLeft;
  const viewRight = bounds.viewRight;
  ctx.save();
  ctx.fillStyle = '#94a3b8';
  for (let i = 0; i < grenadeSmokeParticles.length; i++) {
    const s = grenadeSmokeParticles[i];
    if (s.x + s.size < viewLeft || s.x - s.size > viewRight) continue;
    ctx.globalAlpha = Math.max(0, s.alpha);
    ctx.beginPath();
    ctx.arc(s.x, s.y, s.size, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}
