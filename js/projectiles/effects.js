// =========================================================================
// PROJECTILES/EFFECTS.JS - GRUZ, KULE OGNIA EKSPLOZJI, KRATERY I DYM
// =========================================================================

import { getActiveArena } from '../arenas/index.js';
import { isGroundAt } from '../world.js';
import { ARENA_PLATFORMS, activeArenaId, getPlatformSurfaceY } from '../obstacles.js';
import { resolveCircleVsClosedPolygon, intersectSegmentWithClosedPolygon } from '../obstacles/polygonCollision.js';
import {
  rubbleParticles,
  explosionEffects,
  explosionCraters,
  grenadeSmokeParticles,
  getProjectileViewBounds
} from './state.js';

const RUBBLE_COLORS = ['#475569', '#334155', '#64748b', '#94a3b8', '#1e293b', '#f97316'];
const _rubblePolyHit = { hit: false, nx: 0, ny: 0, pen: 0, hitX: 0, hitY: 0, edgeIndex: -1, walkable: false };
const _rubbleSegHit = { hit: false, t: 0, x: 0, y: 0, hitX: 0, hitY: 0, nx: 0, ny: 0, edgeIndex: -1, walkable: false };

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
      const prevX = r.x;
      const prevY = r.y;
      r.vy += 0.38;
      r.x += r.vx;
      r.y += r.vy;
      r.angle += r.vRot;

      let platFloorY = Infinity;
      let polyBounce = false;
      const activePlats = platforms || ARENA_PLATFORMS;
      if (Array.isArray(activePlats)) {
        for (let j = 0; j < activePlats.length; j++) {
          const p = activePlats[j];
          if (!p || p.solid === false || p.intact === false || p.destroyed) continue;
          if (p.isClosedPolygon || (Array.isArray(p.polygon) && p.polygon.length >= 3)) {
            if (Array.isArray(p.polygon) && p.polygon.length >= 3) {
              const seg = intersectSegmentWithClosedPolygon(prevX, prevY, r.x, r.y, p.polygon, p._polyBounds || null, _rubbleSegHit);
              if (seg) {
                r.x = seg.hitX + seg.nx * 3;
                r.y = seg.hitY + seg.ny * 3;
              }
              const hit = resolveCircleVsClosedPolygon(r.x, r.y, 3, p.polygon, p._polyBounds || null, _rubblePolyHit)
                || (seg ? seg : null);
              if (hit) {
                if (hit.pen) {
                  r.x += hit.nx * hit.pen;
                  r.y += hit.ny * hit.pen;
                }
                const vn = r.vx * hit.nx + r.vy * hit.ny;
                if (vn < 0) {
                  r.vx = (r.vx - 1.45 * vn * hit.nx) * 0.65;
                  r.vy = (r.vy - 1.45 * vn * hit.ny) * 0.65;
                  r.bounces++;
                  if (hit.walkable && (r.bounces >= r.maxBounces || Math.abs(vn) < 0.6)) {
                    r.isGrounded = true;
                    r.vy = 0;
                    r.vx = 0;
                  }
                }
                polyBounce = true;
                break;
              }
            }
            continue;
          }
          if (r.x >= p.x - 4 && r.x <= p.x + p.w + 4) {
            const py = (p.surfacePoints && typeof getPlatformSurfaceY === 'function')
              ? getPlatformSurfaceY(p, r.x, groundY)
              : ((p.y !== undefined) ? p.y : (groundY - (p.relY || 0)));
            if (typeof py === 'number' && !Number.isNaN(py) && py < platFloorY && r.y >= py - 8 && r.y <= py + 20) {
              platFloorY = py;
            }
          }
        }
      }

      if (!polyBounce && platFloorY !== Infinity) {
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
      } else if (isA2 && r.y >= (curArena?.acidSurge?.currentY ?? curArena?.hazardZoneY ?? 2160)) {
        rubbleParticles.splice(i, 1);
        continue;
      } else if (r.y > Math.max(1700, (curArena?.height || 1600) + 100)) {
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
  const isGrounded = !!options.isGrounded;
  const isHeavy = options.sourceWeapon === 'RPG7' || options.sourceWeapon === 'MORTAR';
  const shrapnelCount = isHeavy ? 22 : 12;
  const shrapnel = [];
  for (let i = 0; i < shrapnelCount; i++) {
    let ang = (i / shrapnelCount) * Math.PI * 2 + (Math.random() - 0.5) * 0.26;
    let vx = Math.cos(ang);
    let vy = Math.sin(ang);
    if (isGrounded && vy > 0.12) {
      vy = -Math.abs(vy) * 0.85 - 0.25;
      const norm = Math.hypot(vx, vy) || 1;
      vx /= norm;
      vy /= norm;
    }
    const spd = (isHeavy ? 14.5 : 9.5) + Math.random() * (isHeavy ? 11.5 : 8.5);
    shrapnel.push({
      x,
      y,
      vx: vx * spd,
      vy: vy * spd,
      len: (isHeavy ? 14 : 10) + Math.random() * 12,
      life: (isHeavy ? 14 : 11) + Math.floor(Math.random() * 8),
      maxLife: isHeavy ? 22 : 19
    });
  }

  const smokeCount = isHeavy ? 12 : 7;
  const smokePuffs = [];
  for (let i = 0; i < smokeCount; i++) {
    let ang = (i / smokeCount) * Math.PI * 2 + (Math.random() - 0.5) * 0.42;
    let dx = Math.cos(ang);
    let dy = Math.sin(ang);
    if (isGrounded && dy > 0.15) dy = -Math.abs(dy) * 0.72;
    const spd = (1.8 + Math.random() * 3.4) * (isHeavy ? 1.35 : 1.0);
    smokePuffs.push({
      x: x + dx * (8 + Math.random() * (isHeavy ? 18 : 12)),
      y: y + dy * (8 + Math.random() * (isHeavy ? 18 : 12)),
      vx: dx * spd,
      vy: dy * spd - (isGrounded ? 1.4 : 0.6),
      r: (isHeavy ? 22 : 14) + Math.random() * (isHeavy ? 18 : 14),
      grow: (isHeavy ? 0.85 : 0.65) + Math.random() * 0.55,
      dark: i % 2 === 0
    });
  }

  explosionEffects.push({
    x,
    y,
    currentRadius: isHeavy ? 18 : 12,
    maxRadius: isHeavy ? maxRadius * 1.18 : maxRadius,
    shockwaveRadius: 18,
    maxShockwaveRadius: maxRadius * (isHeavy ? 1.65 : 1.42),
    shockwaveFrames: isHeavy ? 15 : 13,
    shockwaveMaxFrames: isHeavy ? 15 : 13,
    isHeavy,
    life: isHeavy ? 38 : 30,
    maxLife: isHeavy ? 38 : 30,
    flashAlpha: 1.0,
    flashFrames: isHeavy ? 4 : 3,
    flashRadius: isHeavy ? 78 : 52,
    isToxic: !!options.isToxic,
    glowColor: options.glowColor || null,
    isGrounded,
    shrapnel,
    smokePuffs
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

    if (ef.flashFrames > 0) ef.flashFrames--;
    if (ef.shockwaveFrames > 0) ef.shockwaveFrames--;

    const progress = 1 - (ef.life / ef.maxLife);
    ef.currentRadius = 12 + (ef.maxRadius - 12) * Math.sin(progress * Math.PI * 0.5);
    const swProg = 1 - (ef.shockwaveFrames / (ef.shockwaveMaxFrames || 13));
    ef.shockwaveRadius = 16 + (ef.maxShockwaveRadius - 16) * (1 - (1 - swProg) * (1 - swProg));
    ef.flashAlpha = Math.max(0, 1 - progress * 1.6);

    if (Array.isArray(ef.shrapnel)) {
      for (let s = ef.shrapnel.length - 1; s >= 0; s--) {
        const sh = ef.shrapnel[s];
        sh.x += sh.vx;
        sh.y += sh.vy;
        sh.vy += 0.28;
        sh.vx *= 0.94;
        sh.vy *= 0.94;
        sh.life--;
        if (sh.life <= 0) ef.shrapnel.splice(s, 1);
      }
    }

    if (Array.isArray(ef.smokePuffs)) {
      for (let k = 0; k < ef.smokePuffs.length; k++) {
        const sm = ef.smokePuffs[k];
        sm.x += sm.vx;
        sm.y += sm.vy;
        sm.vx *= 0.92;
        sm.vy = sm.vy * 0.92 - 0.04;
        sm.r += sm.grow;
      }
    }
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
    const maxR = Math.max(ef.currentRadius || 40, ef.shockwaveRadius || 60, ef.flashRadius || 60) + 40;
    if (ef.x + maxR < viewLeft || ef.x - maxR > viewRight) continue;

    const progress = 1 - (ef.life / ef.maxLife);
    const alpha = Math.max(0, 1 - progress);

    ctx.save();
    try {
      // 1. Kontrastowe kleby ciemnego grafitowego dymu (swietnie czytelne na jasnym niebie ARENA_1)
      if (Array.isArray(ef.smokePuffs) && ef.smokePuffs.length > 0) {
        const smokeAlpha = Math.max(0, (1 - progress) * 0.62);
        if (smokeAlpha > 0.02) {
          ctx.globalAlpha = smokeAlpha;
          for (let k = 0; k < ef.smokePuffs.length; k++) {
            const sm = ef.smokePuffs[k];
            ctx.fillStyle = sm.dark ? '#161a22' : '#2b3240';
            ctx.beginPath();
            ctx.arc(sm.x, sm.y, sm.r, 0, Math.PI * 2);
            ctx.fill();
          }
        }
      }

      // 2. Pre-baked kula ognia (lub goracy rdzen fallback w headless)
      const sprite = getExplosionFireSprite(ef.isToxic);
      if (sprite) {
        ctx.globalAlpha = Math.min(1, alpha * 1.05);
        ctx.drawImage(sprite, ef.x - ef.currentRadius, ef.y - ef.currentRadius, ef.currentRadius * 2, ef.currentRadius * 2);
      } else if (alpha > 0.05) {
        ctx.globalAlpha = alpha * 0.85;
        ctx.fillStyle = ef.isToxic ? '#22c55e' : '#ff6b00';
        ctx.beginPath();
        ctx.arc(ef.x, ef.y, ef.currentRadius * 0.65, 0, Math.PI * 2);
        ctx.fill();
      }

      // 3. Ostro rozszerzajacy sie pierscien fali uderzeniowej (dla RPG-7 podwojny!) z ciemnym konturem
      if (ef.shockwaveFrames > 0) {
        const swAlpha = ef.shockwaveFrames / (ef.shockwaveMaxFrames || 13);
        const ringW = Math.max(1.6, (ef.isHeavy ? 6.4 : 5.2) * swAlpha);
        ctx.globalAlpha = swAlpha * 0.62;
        ctx.strokeStyle = '#0f121a';
        ctx.lineWidth = ringW + 2.6;
        ctx.beginPath();
        ctx.arc(ef.x, ef.y, ef.shockwaveRadius, 0, Math.PI * 2);
        ctx.stroke();

        ctx.globalAlpha = swAlpha * 0.94;
        ctx.strokeStyle = ef.isToxic ? '#bbf7d0' : '#fffbeb';
        ctx.lineWidth = ringW;
        ctx.beginPath();
        ctx.arc(ef.x, ef.y, ef.shockwaveRadius, 0, Math.PI * 2);
        ctx.stroke();

        if (ef.isHeavy && ef.shockwaveRadius > 26) {
          const innerR = ef.shockwaveRadius * 0.72;
          ctx.globalAlpha = swAlpha * 0.45;
          ctx.strokeStyle = '#0f121a';
          ctx.lineWidth = Math.max(1.5, ringW * 0.75) + 1.8;
          ctx.beginPath();
          ctx.arc(ef.x, ef.y, innerR, 0, Math.PI * 2);
          ctx.stroke();

          ctx.globalAlpha = swAlpha * 0.82;
          ctx.strokeStyle = '#ff6b00';
          ctx.lineWidth = Math.max(1.2, ringW * 0.65);
          ctx.beginPath();
          ctx.arc(ef.x, ef.y, innerR, 0, Math.PI * 2);
          ctx.stroke();
        }
      }

      // 4. Ostre, promieniste odlamki (shrapnel streaks) w ciemnej obwodce
      if (Array.isArray(ef.shrapnel) && ef.shrapnel.length > 0) {
        ctx.lineCap = 'butt';
        for (let s = 0; s < ef.shrapnel.length; s++) {
          const sh = ef.shrapnel[s];
          const spd = Math.hypot(sh.vx, sh.vy);
          if (spd < 0.2) continue;
          const dx = sh.vx / spd;
          const dy = sh.vy / spd;
          const shA = Math.max(0, sh.life / (sh.maxLife || 19));
          const tx = sh.x - dx * sh.len;
          const ty = sh.y - dy * sh.len;

          ctx.globalAlpha = shA * 0.78;
          ctx.strokeStyle = '#0f121a';
          ctx.lineWidth = 3.2;
          ctx.beginPath();
          ctx.moveTo(tx, ty);
          ctx.lineTo(sh.x, sh.y);
          ctx.stroke();

          ctx.globalAlpha = shA * 0.96;
          ctx.strokeStyle = '#ff6b00';
          ctx.lineWidth = 1.8;
          ctx.beginPath();
          ctx.moveTo(tx + dx * (sh.len * 0.2), ty + dy * (sh.len * 0.2));
          ctx.lineTo(sh.x, sh.y);
          ctx.stroke();
        }
      }

      // 5. Krotki goracy blysk rdzenia (#ff6b00 -> #fffbeb)
      if (ef.flashFrames > 0) {
        const fRad = ef.flashRadius || 56;
        ctx.globalAlpha = 0.88;
        ctx.fillStyle = ef.isToxic ? '#4ade80' : '#ff6b00';
        ctx.beginPath();
        ctx.arc(ef.x, ef.y, fRad * 1.15, 0, Math.PI * 2);
        ctx.fill();

        ctx.globalAlpha = 0.98;
        ctx.fillStyle = '#fffbeb';
        ctx.beginPath();
        ctx.arc(ef.x, ef.y, fRad * 0.68, 0, Math.PI * 2);
        ctx.fill();
      }
    } finally {
      ctx.restore();
    }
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
