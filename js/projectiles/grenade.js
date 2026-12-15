// =========================================================================
// PROJECTILES/GRENADE.JS - SUPER-GRANAT M67 HE I ODBICIA BALISTYCZNE
// =========================================================================

import { CONFIG, ARENA_LEFT, ARENA_RIGHT } from '../config.js';
import { getActiveArena } from '../arenas/index.js';
import { isGroundAt } from '../world.js';
import { ARENA_PLATFORMS, activeArenaId, getPlatformSurfaceY } from '../obstacles.js';
import { resolveCircleVsClosedPolygon, intersectSegmentWithClosedPolygon } from '../obstacles/polygonCollision.js';
import { getRiverbankGroundY } from '../arenas/arena3/state.js';
import { spawnRicochetSparks } from '../particles.js';
import { playSound } from '../audio/index.js';
import { activeProjectiles, getGrenadeSprite } from './state.js';
import { spawnGrenadeSmokePuff } from './effects.js';
import { detonateGrenadeExplosion } from './explosion.js';
import { clampThrowOrigin } from '../weapons/muzzleOcclusion.js';
const _grenadeSpawnOcc = { x: 0, y: 0, blocked: false };

// Bazowy czas lontu granatu M67 HE (150 klatek @ 60 FPS = 2500 ms; wczesniej 300 klatek = 5000 ms)
export const GRENADE_MAX_FUSE = 150;
const _grenadePolyHit = { hit: false, nx: 0, ny: 0, pen: 0, hitX: 0, hitY: 0, edgeIndex: -1, walkable: false };
const _grenadeSegHit = { hit: false, t: 0, x: 0, y: 0, hitX: 0, hitY: 0, nx: 0, ny: 0, edgeIndex: -1, walkable: false };

/**
 * Klasa super-granatu dla klasy Aero
 */
export class AeroSuperGrenade {
  constructor(shooter, targetX, targetY, customPower = 1.0, spawnOriginX = null, spawnOriginY = null, initialFuse = null) {
    this.id = 'grenade_' + Date.now() + '_' + Math.floor(Math.random() * 1000);
    this.shooter = shooter;
    this.team = shooter?.team || (shooter?.isBot ? 'BOT' : (shooter?.isRemote ? 'P2' : 'P1'));

    const defStartX = shooter ? (shooter.x + shooter.w / 2 + (shooter.facing || 1) * 14) : targetX;
    const defStartY = shooter ? (shooter.y + shooter.h * 0.42) : targetY;
    let startX = (typeof spawnOriginX === 'number' && !isNaN(spawnOriginX)) ? spawnOriginX : defStartX;
    let startY = (typeof spawnOriginY === 'number' && !isNaN(spawnOriginY)) ? spawnOriginY : defStartY;
    if (shooter && typeof shooter.x === 'number' && typeof shooter.y === 'number') {
      clampThrowOrigin(shooter, shooter.x + (shooter.w || 24) * 0.5, shooter.y + (shooter.h || 70) * 0.38, startX, startY, _grenadeSpawnOcc);
      startX = _grenadeSpawnOcc.x;
      startY = _grenadeSpawnOcc.y;
    }

    this.x = startX;
    this.y = startY;
    this.prevX = startX;
    this.prevY = startY;

    const dx = targetX - startX;
    const dy = targetY - startY;
    const angle = Math.atan2(dy, dx);

    const speedMult = (typeof customPower === 'number' && customPower > 0) ? Math.max(0.35, Math.min(1.8, customPower)) : 1.0;
    const initialSpeed = (960 / 60) * speedMult;
    this.vx = Math.cos(angle) * initialSpeed + (shooter ? (shooter.vx || 0) * 0.35 : 0);
    this.vy = Math.sin(angle) * initialSpeed + (shooter ? (shooter.vy || 0) * 0.25 : 0) - (3.2 * Math.min(1.2, speedMult));

    this.radius = 9;
    this.rot = angle;
    this.vRot = (Math.random() * 0.15 + 0.18) * (this.vx >= 0 ? 1 : -1);

    this.bounces = 0;
    this.maxBounces = 5;
    this.restitution = 0.58;

    this.maxFuse = GRENADE_MAX_FUSE;
    this.fuse = (typeof initialFuse === 'number' && !isNaN(initialFuse) && initialFuse > 0)
      ? Math.max(1, Math.min(GRENADE_MAX_FUSE, Math.round(initialFuse)))
      : GRENADE_MAX_FUSE;
    this.detonated = false;

    this.blastRadius = 145;
    this.smokeTimer = 0;
  }

  update(groundY, platforms, customObs, combatants, ball) {
    if (this.detonated) return false;

    const prevBounces = this.bounces;
    this.prevX = this.x;
    this.prevY = this.y;

    const grav = (CONFIG.GRAVITY || 0.38) * 0.95;
    this.vy += grav;

    this.x += this.vx;
    this.y += this.vy;
    this.rot += this.vRot;

    this.smokeTimer++;
    if (this.smokeTimer % 2 === 0) {
      spawnGrenadeSmokePuff(this.x, this.y);
    }

    const curArena = getActiveArena?.();
    const isA1 = (curArena?.id === 'arena-1' || activeArenaId === 'ARENA_1' || activeArenaId === 'arena-1' || activeArenaId === 'HALLELUJAH_MOUNTAINS');
    const isA4 = (curArena?.id === 'arena-4' || activeArenaId === 'ARENA_4' || activeArenaId === 'arena-4' || activeArenaId === 'OBSIDIAN_CALDERA' || activeArenaId === 'CALDERA' || activeArenaId === 'OBSIDIAN' || activeArenaId === 'KRATER' || activeArenaId === 'OIL_RIG' || activeArenaId === 'PLATFORMA_MORSKA' || activeArenaId === 'PLATFORMA_WIERTNICZA');
    const isA3 = (curArena?.id === 'arena-3' || activeArenaId === 'ARENA_3' || activeArenaId === 'arena-3' || activeArenaId === 'ARENA_FOUNDRY');
    const isA2 = (curArena?.id === 'arena-2' || activeArenaId === 'ARENA_2' || activeArenaId === 'arena-2' || activeArenaId === 'ARENA_2_PANDORA' || activeArenaId === 'ARENA_2_SECTOR_X');
    const activePlats = platforms || ARENA_PLATFORMS;
    const arenaLeft = (typeof curArena?.bounds?.minX === 'number') ? curArena.bounds.minX : ARENA_LEFT;
    const arenaRight = isA3 ? 4400 : ((typeof curArena?.width === 'number') ? curArena.width : ((typeof curArena?.bounds?.maxX === 'number') ? curArena.bounds.maxX : ARENA_RIGHT));

    // 1. Odbicia od bocznych granic mapy
    if (this.x - this.radius <= arenaLeft) {
      this.x = arenaLeft + this.radius;
      this.vx = -this.vx * this.restitution;
      this.vRot = -this.vRot * 0.8;
      this.bounces++;
    } else if (this.x + this.radius >= arenaRight) {
      this.x = arenaRight - this.radius;
      this.vx = -this.vx * this.restitution;
      this.vRot = -this.vRot * 0.8;
      this.bounces++;
    }

    // 2. Odbicie od poziomu terenu / rzeki / kwasu
    if (isA1) {
      const a1AbyssY = curArena?.abyssDeathY ?? 3960;
      if (this.y + this.radius >= a1AbyssY) {
        this.active = false;
      }
    } else if (isA2) {
      const acidLevelY = (typeof curArena?.acidSurge?.currentY === 'number')
        ? curArena.acidSurge.currentY
        : (curArena?.hazardZoneY ?? 1440);
      if (this.y + this.radius >= acidLevelY) {
        if (this.prevY + this.radius < acidLevelY) {
          if (typeof window.spawnAcidSplash === 'function') {
            window.spawnAcidSplash(this.x, acidLevelY, 14);
          }
        }
        this.vx *= 0.82;
        this.vy = Math.min(1.2, (this.vy + 0.06) * 0.74);
        this.vRot *= 0.72;
      }
    } else if (isA4) {
      const oceanSurfaceY = 1380;
      if (this.y + this.radius >= oceanSurfaceY) {
        if (this.prevY + this.radius < oceanSurfaceY) {
          if (typeof window.spawnMagmaSplash === 'function' || typeof window.spawnOceanSplash === 'function') {
            const splashFn = window.spawnMagmaSplash || window.spawnOceanSplash;
            splashFn(this.x, oceanSurfaceY, 16);
          }
        }
        this.vx *= 0.82;
        this.vy = Math.min(1.4, (this.vy + 0.08) * 0.74);
        this.vRot *= 0.72;
        if (this.fuse > 0.05) {
          this.fuse = 0.02;
        }
      }
    } else if (isA3) {
      const gx = this.x;
      const terrainY = (typeof getRiverbankGroundY === 'function') ? getRiverbankGroundY(gx) : 1200;

      const inRiverZone = (gx >= 1650 && gx <= 2750);
      const waterSurfaceY = inRiverZone ? 1305 : 1345;
      const inWater = (inRiverZone && this.y + this.radius >= 1305) || (!inRiverZone && terrainY >= 1345 && this.y + this.radius >= 1345);

      if (inWater) {
        if (this.prevY + this.radius < waterSurfaceY) {
          if (typeof window.spawnArena3WaterSplash === 'function') {
            window.spawnArena3WaterSplash(this.x, waterSurfaceY, inRiverZone ? 14 : 8);
          }
        }
        this.vx *= 0.84;
        this.vy = Math.min(1.4, (this.vy + 0.08) * 0.76);
        this.vRot *= 0.75;
      }

      if (this.y + this.radius >= terrainY) {
        this.y = terrainY - this.radius;

        let slope = 0;
        if (typeof getRiverbankGroundY === 'function') {
          slope = (getRiverbankGroundY(gx + 4) - getRiverbankGroundY(gx - 4)) / 8;
        }

        const len = Math.hypot(slope, 1);
        const nx = slope / len;
        const ny = -1 / len;
        const vDotN = this.vx * nx + this.vy * ny;

        if (vDotN < -0.6 && this.bounces < this.maxBounces) {
          const rest = inWater ? 0.22 : (this.restitution * 0.7);
          this.vx = (this.vx - (1 + rest) * vDotN * nx) * (inWater ? 0.65 : 0.85);
          this.vy = (this.vy - (1 + rest) * vDotN * ny) * (inWater ? 0.65 : 0.85);
          this.vRot *= 0.75;
          this.bounces++;
        } else {
          if (Math.abs(slope) > 0.02) {
            this.vx += slope * (inWater ? 0.22 : 0.42);
            this.vx *= (inWater ? 0.88 : 0.94);
            this.vy = this.vx * slope;
            this.vRot = (this.vx / this.radius) * 0.8;
          } else {
            this.vy = 0;
            this.vx *= (inWater ? 0.75 : 0.82);
            if (Math.abs(this.vx) < 0.1) {
              this.vx = 0;
              this.vRot = 0;
            }
          }
        }
      }
    } else {
      const hasGround = (typeof isGroundAt === 'function') ? isGroundAt(this.x, 2) : true;
      if (hasGround && this.y + this.radius >= groundY) {
        this.y = groundY - this.radius;
        this.vy = -this.vy * this.restitution;
        this.vx *= 0.82;
        this.vRot *= 0.75;
        this.bounces++;
        if (this.bounces > this.maxBounces) {
          this.vy = 0;
          this.vx *= 0.65;
        }
      }
    }

    // 2B. Autorytatywne kolizje z dynamicznymi elementami aktywnej areny
    if (curArena && typeof curArena.onGrenadeCollision === 'function') {
      curArena.onGrenadeCollision(this);
    }

    // 3. Kolizje z platformami, scianami i wielokatami skalnymi
    if (Array.isArray(activePlats)) {
      for (const plat of activePlats) {
        if (!plat || plat.solid === false) continue;
        if (plat.ignoreProjectiles || plat.passThroughBullets || plat.isVine) continue;
        if (isA3 && (plat.id === 'ground_left' || plat.id === 'ground_right' || plat.id === 'riverbank_left_oval' || plat.id === 'riverbank_right_oval' || plat.id === 'world_boundary_left' || plat.id === 'world_boundary_right')) {
          continue;
        }

        if (plat.isClosedPolygon || (Array.isArray(plat.polygon) && plat.polygon.length >= 3)) {
          if (Array.isArray(plat.polygon) && plat.polygon.length >= 3) {
            const segHit = intersectSegmentWithClosedPolygon(this.prevX, this.prevY, this.x, this.y, plat.polygon, plat._polyBounds || null, _grenadeSegHit);
            if (segHit && segHit.hit) {
              this.x = segHit.hitX + segHit.nx * this.radius;
              this.y = segHit.hitY + segHit.ny * this.radius;
            }
            const polyHit = resolveCircleVsClosedPolygon(this.x, this.y, this.radius, plat.polygon, plat._polyBounds || null, _grenadePolyHit)
              || (segHit && segHit.hit ? { hit: true, nx: segHit.nx, ny: segHit.ny, pen: 0, hitX: segHit.hitX, hitY: segHit.hitY } : null);
            if (polyHit && polyHit.hit) {
              this.x += polyHit.nx * polyHit.pen;
              this.y += polyHit.ny * polyHit.pen;
              const vDotN = this.vx * polyHit.nx + this.vy * polyHit.ny;
              if (vDotN < 0) {
                this.vx = (this.vx - (1 + this.restitution) * vDotN * polyHit.nx) * 0.92;
                this.vy = (this.vy - (1 + this.restitution) * vDotN * polyHit.ny) * 0.92;
              }
              this.vRot *= 0.75;
              this.bounces++;
              spawnRicochetSparks(polyHit.hitX, polyHit.hitY, polyHit.nx * 2, polyHit.ny * 2, 5);
              break;
            }
          }
          continue;
        }

        const platX = plat.x;
        const platW = plat.w;
        const thick = plat.h || plat.thickness || 20;
        const topY = (plat.surfacePoints && typeof getPlatformSurfaceY === 'function')
          ? getPlatformSurfaceY(plat, this.x, groundY)
          : ((plat.y !== undefined) ? plat.y : (groundY - (plat.relY || 0)));
        if (typeof topY !== 'number' || Number.isNaN(topY)) continue;
        const bottomY = topY + thick;

        if ((plat.isWall || plat.pushSide) && plat.solid !== false) {
          if (this.y + this.radius >= topY && this.y - this.radius <= bottomY) {
            if (this.prevX + this.radius <= platX + 4 && this.x + this.radius >= platX) {
              this.x = platX - this.radius;
              this.vx = -Math.abs(this.vx) * this.restitution;
              this.bounces++;
              break;
            } else if (this.prevX - this.radius >= platX + platW - 4 && this.x - this.radius <= platX + platW) {
              this.x = platX + platW + this.radius;
              this.vx = Math.abs(this.vx) * this.restitution;
              this.bounces++;
              break;
            }
          }
          continue;
        }

        if (plat.isA5Block || (thick >= 40 && !plat.oneWay && !plat.isSlope)) {
          if (this.x + this.radius >= platX && this.x - this.radius <= platX + platW &&
              this.y + this.radius >= topY && this.y - this.radius <= bottomY) {
            const dTop = (this.y + this.radius) - topY;
            const dBottom = bottomY - (this.y - this.radius);
            const dLeft = (this.x + this.radius) - platX;
            const dRight = (platX + platW) - (this.x - this.radius);
            const minPen = Math.min(dTop, dBottom, dLeft, dRight);

            if (minPen === dTop && this.vy >= 0) {
              this.y = topY - this.radius;
              this.vy = -this.vy * this.restitution;
              this.vx *= 0.85;
              this.vRot *= 0.75;
              this.bounces++;
              spawnRicochetSparks(this.x, topY, 0, -2, 5);
              break;
            } else if (minPen === dBottom && this.vy <= 0) {
              this.y = bottomY + this.radius;
              this.vy = -this.vy * this.restitution;
              this.bounces++;
              spawnRicochetSparks(this.x, bottomY, 0, 2, 5);
              break;
            } else if (minPen === dLeft && this.vx >= 0) {
              this.x = platX - this.radius;
              this.vx = -Math.abs(this.vx) * this.restitution;
              this.vRot = -this.vRot * 0.8;
              this.bounces++;
              spawnRicochetSparks(platX, this.y, -2, 0, 5);
              break;
            } else if (minPen === dRight && this.vx <= 0) {
              this.x = platX + platW + this.radius;
              this.vx = Math.abs(this.vx) * this.restitution;
              this.vRot = -this.vRot * 0.8;
              this.bounces++;
              spawnRicochetSparks(platX + platW, this.y, 2, 0, 5);
              break;
            }
          }
          continue;
        }

        if (this.x >= platX - this.radius && this.x <= platX + platW + this.radius) {
          if (this.vy > 0 && this.prevY + this.radius <= topY + 10 && this.y + this.radius >= topY - 6) {
            this.y = topY - this.radius;
            if (plat.isSlope || plat.isRampBlock) {
              this.vy = -this.vy * this.restitution * 0.85;
              this.vx = (this.vx + (plat.startY < plat.endY ? 1.2 : -1.2)) * 0.88;
            } else {
              this.vy = -this.vy * this.restitution;
              this.vx *= 0.85;
            }
            this.vRot *= 0.75;
            this.bounces++;
            break;
          } else if (!plat.oneWay && this.vy < 0 && this.prevY - this.radius >= bottomY - 8 && this.y - this.radius <= bottomY + 4) {
            this.y = bottomY + this.radius;
            this.vy = -this.vy * this.restitution;
            this.bounces++;
            break;
          }
        }
      }
    }

    // 3B. Kolizje z pylonami mostu Areny 3
    if (isA3 && typeof window !== 'undefined' && window.ARENA_3_PYLONS) {
      for (const side of ['left', 'right']) {
        const pylon = window.ARENA_3_PYLONS[side];
        if (!pylon || !pylon.intact) continue;
        const pLeft = pylon.x - 28;
        const pRight = pylon.x + 28;
        const pTop = pylon.topY;
        const pBottom = pylon.caissonBottomY || 1395;
        if (this.y + this.radius >= pTop && this.y - this.radius <= pBottom) {
          if (this.prevX + this.radius <= pLeft + 4 && this.x + this.radius >= pLeft) {
            this.x = pLeft - this.radius;
            this.vx = -Math.abs(this.vx) * this.restitution;
            this.bounces++;
            break;
          } else if (this.prevX - this.radius >= pRight - 4 && this.x - this.radius <= pRight) {
            this.x = pRight + this.radius;
            this.vx = Math.abs(this.vx) * this.restitution;
            this.bounces++;
            break;
          }
        }
      }
    }

    // 4. Detekcja bezposredniego kontaktu z wrogim graczem / botem
    if (Array.isArray(combatants)) {
      for (const ch of combatants) {
        if (!ch || ch === this.shooter || ch.isDead) continue;
        const chCenterX = ch.x + ch.w / 2;
        const chCenterY = ch.y + ch.h / 2;
        const distToChar = Math.hypot(chCenterX - this.x, chCenterY - this.y);

        if (distToChar <= this.radius + Math.min(ch.w, ch.h) * 0.55) {
          const hitAngle = Math.atan2(this.y - chCenterY, this.x - chCenterX);
          this.vx = Math.cos(hitAngle) * Math.max(2.2, Math.abs(this.vx) * 0.55);
          this.vy = Math.sin(hitAngle) * Math.max(1.8, Math.abs(this.vy) * 0.55);
          this.vRot = (Math.random() - 0.5) * 0.35;
          this.bounces++;
          break;
        }
      }
    }

    // Iskry zapalnika ostrzegajace przed eksplozja w ostatnich 30% lontu (0.75 s)
    if (this.fuse < Math.round(this.maxFuse * 0.30) && this.fuse % 4 === 0) {
      spawnRicochetSparks(this.x, this.y - 6, (Math.random() - 0.5) * 2, -1, 1);
    }

    if (this.bounces > prevBounces) {
      playSound('grenade_bounce', { x: this.x, y: this.y });
    }

    // 5. Odliczanie zapalnika czasowego
    this.fuse--;
    if (this.fuse <= 0) {
      this.detonate(groundY, activePlats, customObs, combatants, ball);
      return false;
    }

    return true;
  }

  detonate(groundY, platforms, customObs, combatants, ball) {
    if (this.detonated) return;
    this.detonated = true;

    detonateGrenadeExplosion(this.x, this.y, this.blastRadius, this.shooter, groundY, platforms, customObs, combatants, ball, 'GRENADE');
  }

  draw(ctx) {
    if (this.detonated) return;

    ctx.save();
    try {
      ctx.translate(this.x, this.y);
      ctx.rotate(this.rot);

      // Ciemna obwodka kontrastowa granatu (czytelna na jasnym niebie i chmurach ARENA_1)
      ctx.strokeStyle = 'rgba(15, 18, 26, 0.88)';
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.ellipse(0, 0, 8.2, 10.6, 0, 0, Math.PI * 2);
      ctx.stroke();

      const img = getGrenadeSprite();
      if (img && img.complete && img.naturalWidth > 0) {
        const s = 0.0212;
        ctx.save();
        ctx.scale(s, s);
        ctx.drawImage(img, -333, -520);
        ctx.restore();

        const fuseFrac = Math.max(0, Math.min(1, this.fuse / Math.max(1, this.maxFuse)));
        const progress = 1 - fuseFrac;
        const blinkSpeed = 0.08 + Math.pow(progress, 2.5) * 0.70;
        const isLit = (Math.sin((fuseFrac * 300) * blinkSpeed) > 0);

        ctx.fillStyle = 'rgba(15, 18, 26, 0.90)';
        ctx.beginPath();
        ctx.arc(0, -9.5, 3.4, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = isLit ? '#ef4444' : '#450a0a';
        ctx.beginPath();
        ctx.arc(0, -9.5, 2.3, 0, Math.PI * 2);
        ctx.fill();
        if (isLit) {
          ctx.fillStyle = '#fffbeb';
          ctx.beginPath();
          ctx.arc(0, -9.5, 1.0, 0, Math.PI * 2);
          ctx.fill();
        }
      } else {
        ctx.fillStyle = '#2d3748';
        ctx.strokeStyle = '#0f121a';
        ctx.lineWidth = 2.0;
        ctx.beginPath();
        if (ctx.roundRect) ctx.roundRect(-6, -9, 12, 18, 4);
        else ctx.rect(-6, -9, 12, 18);
        ctx.fill();
        ctx.stroke();

        ctx.fillStyle = '#65a30d';
        ctx.fillRect(-6, -2, 12, 4);

        ctx.fillStyle = '#94a3b8';
        ctx.fillRect(-2, -12, 4, 3);
        ctx.strokeStyle = '#cbd5e1';
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.moveTo(2, -11);
        ctx.lineTo(6, -6);
        ctx.lineTo(6, 4);
        ctx.stroke();

        const fuseFrac = Math.max(0, Math.min(1, this.fuse / Math.max(1, this.maxFuse)));
        const progress = 1 - fuseFrac;
        const blinkSpeed = 0.08 + Math.pow(progress, 2.5) * 0.70;
        const isLit = (Math.sin((fuseFrac * 300) * blinkSpeed) > 0);

        ctx.fillStyle = 'rgba(15, 18, 26, 0.90)';
        ctx.beginPath();
        ctx.arc(0, -5, 3.4, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = isLit ? '#ef4444' : '#450a0a';
        ctx.beginPath();
        ctx.arc(0, -5, 2.3, 0, Math.PI * 2);
        ctx.fill();
        if (isLit) {
          ctx.fillStyle = '#fffbeb';
          ctx.beginPath();
          ctx.arc(0, -5, 1.0, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    } finally {
      ctx.restore();
    }
  }
}

/**
 * Wystrzelenie super-granatu z postaci
 */
export function spawnAeroSuperGrenade(shooter, targetX, targetY, customPower = 1.0, spawnOriginX = null, spawnOriginY = null, initialFuse = null) {
  const grenade = new AeroSuperGrenade(shooter, targetX, targetY, customPower, spawnOriginX, spawnOriginY, initialFuse);
  activeProjectiles.push(grenade);
  if (typeof window !== 'undefined' && Array.isArray(window.activeProjectiles) && window.activeProjectiles !== activeProjectiles) {
    window.activeProjectiles.push(grenade);
  }
  return grenade;
}
