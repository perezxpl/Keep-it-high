// =============================================================================
// WEAPONS/FLAMETHROWER/SURFACEFIRE.JS - Krople napalmu, rozbryzgi i ogień na powierzchni
// =============================================================================

import {
  checkRayObstacleCollision,
  obstacles,
  ARENA_PLATFORMS,
  getPlatformSurfaceInfo,
  getPlatformSurfaceY
} from '../../obstacles.js';
import {
  intersectSegmentWithClosedPolygon,
  isPointInsideSolidPlatform,
  resolveCircleVsClosedPolygon
} from '../../obstacles/polygonCollision.js';

const _firePolyHit = { hit: false, t: 0, x: 0, y: 0, hitX: 0, hitY: 0, nx: 0, ny: 0, edgeIndex: -1, walkable: false };
import { isDeathmatchFFA, deathmatchState, deathmatchConfig } from '../../deathmatch/index.js';
import { getActiveArena } from '../../arenas/index.js';
import { getRiverbankGroundY } from '../../arenas/arena3/state.js';
import {
  FLAME_CELL_SIZE,
  FLAME_ROW_PILOT,
  getFlameSpritesheet,
  activeSurfaceFires,
  activeImpactSplashes,
  activeFuelGlobs,
  getSegmentAABBHitT
} from './state.js';
import {
  igniteCombatant,
  handleZombieFireDeath,
  handleFireDeath
} from './burn.js';
import { renderFireCluster } from './surfaceRenderer.js';

/**
 * Klasa fizycznej kropli płonącego napalmu / ciekłego paliwa (Burning Fuel Glob)
 */
export class BurningFuelGlob {
  constructor(x, y, vx, vy, shooter, team, fuelAmount = 1.0, radius = null, options = null) {
    this.x = x;
    this.y = y;
    this.prevX = x;
    this.prevY = y;
    this.vx = vx;
    this.vy = vy;
    this.shooter = shooter;
    this.team = team;
    this.fuelAmount = Math.max(0.35, Math.min(2.0, Number.isFinite(fuelAmount) ? fuelAmount : 1.0));
    this.radius = (typeof radius === 'number' && Number.isFinite(radius) && radius > 0) ? radius : (2.4 + Math.random() * 2.6);
    this.life = 60 + Math.floor(Math.random() * 50);
    this.maxLife = this.life;
    this.bounced = false;
    this.dead = false;
    this.isSecondary = !!(options && options.isSecondary);
    this.inheritedLife = (options && typeof options.inheritedLife === 'number' && Number.isFinite(options.inheritedLife))
      ? options.inheritedLife
      : null;
    this.generation = (options && typeof options.generation === 'number' && Number.isFinite(options.generation))
      ? options.generation
      : 0;
  }

  update(groundY = 500, platforms = null, customObs = null) {
    if (this.dead) return false;
    if (!Number.isFinite(this.x) || !Number.isFinite(this.y) || !Number.isFinite(this.vx) || !Number.isFinite(this.vy) || !Number.isFinite(this.life)) {
      this.dead = true;
      return false;
    }

    this.prevX = this.x;
    this.prevY = this.y;

    this.vy += 0.34;
    this.vx *= 0.992;

    this.x += this.vx;
    this.y += this.vy;

    this.life--;
    if (this.life <= 0) {
      this.dead = true;
      return false;
    }

    const curArena = typeof getActiveArena === 'function' ? getActiveArena() : null;
    const isA1 = curArena?.id === 'arena-1';
    const isA2 = curArena?.id === 'arena-2';
    const isA3 = curArena?.id === 'arena-3';
    const isA4 = curArena?.id === 'arena-4';

    if (isA1 && this.y >= (curArena?.abyssDeathY ?? 3960)) {
      this.dead = true;
      return false;
    }

    // 1. Zgaszenie w kwasie lub głębokiej wodzie
    if (isA2) {
      const acidY = (typeof curArena?.acidSurge?.currentY === 'number') ? curArena.acidSurge.currentY : 1440;
      if (this.y >= acidY) {
        this.dead = true;
        return false;
      }
    }
    if (isA3) {
      const inRiverZone = (this.x >= 1650 && this.x <= 2750);
      const terrY = typeof getRiverbankGroundY === 'function' ? getRiverbankGroundY(this.x) : 1200;
      const inWater = (inRiverZone && this.y >= 1305) || (!inRiverZone && terrY >= 1345 && this.y >= 1345);
      if (inWater) {
        this.dead = true;
        return false;
      }
    }
    if (isA4 && this.y >= 1380) {
      this.dead = true;
      return false;
    }

    // 2. Kolizje z przeszkodami i zniszczalnymi klockami
    const obs = customObs || obstacles;
    let hit = checkRayObstacleCollision(this.prevX, this.prevY, this.x, this.y, groundY, obs, null);
    if (!hit && curArena && typeof curArena.onBulletHit === 'function') {
      const dummyHit = {
        x: this.x,
        y: this.y,
        prevX: this.prevX,
        prevY: this.prevY,
        vx: this.vx,
        vy: this.vy,
        damage: 1,
        shooter: this.shooter,
        isFire: true
      };
      if (curArena.onBulletHit(dummyHit)) {
        hit = {
          hit: true,
          t: 0.5,
          x: this.x,
          y: this.y,
          nx: -Math.sign(this.vx || 1),
          ny: 0
        };
      }
    }

    // 2B. Kolizja kropli napalmu z beczkami
    const hazBarrels = (typeof window !== 'undefined' && Array.isArray(window.hazardsBarrels)) ? window.hazardsBarrels : null;
    if (hazBarrels && hazBarrels.length > 0) {
      const maxGlobT = hit ? hit.t : 1.0;
      for (let bi = 0; bi < hazBarrels.length; bi++) {
        const bar = hazBarrels[bi];
        if (!bar || bar.isDead) continue;
        const barT = getSegmentAABBHitT(this.prevX, this.prevY, this.x, this.y, bar.x - 3, bar.y - 3, bar.x + bar.w + 3, bar.y + bar.h + 3);
        if (barT !== null && barT <= maxGlobT) {
          const hitX = this.prevX + (this.x - this.prevX) * barT;
          const hitY = this.prevY + (this.y - this.prevY) * barT;
          if (typeof window.damageBarrel === 'function') {
            window.damageBarrel(bar, Math.max(4, Math.round(8 * this.fuelAmount)), this.shooter, this.vx * 0.15, this.vy * 0.15);
          }
          if (typeof window.igniteBarrel === 'function') {
            window.igniteBarrel(bar, this.shooter, 2.2);
          }
          spawnImpactSplash(hitX, hitY, -Math.sign(this.vx || 1), -0.5);
          this.dead = true;
          return false;
        }
      }
    }

    // 3. Kolizje z platformami areny
    const activePlats = Array.isArray(platforms) ? platforms : ARENA_PLATFORMS;
    if (!hit && Array.isArray(activePlats)) {
      for (let pi = 0; pi < activePlats.length; pi++) {
        const plat = activePlats[pi];
        if (!plat || plat.intact === false || plat.destroyed || plat.solid === false || plat.isPlatform === false || plat.type === 'water') continue;
        if (plat.ignoreProjectiles || plat.passThroughBullets || plat.isVine) continue;
        if (plat.isClosedPolygon || (Array.isArray(plat.polygon) && plat.polygon.length >= 3)) {
          if (Array.isArray(plat.polygon) && plat.polygon.length >= 3) {
            const ph = intersectSegmentWithClosedPolygon(this.prevX, this.prevY, this.x, this.y, plat.polygon, plat._polyBounds || null, _firePolyHit)
              || resolveCircleVsClosedPolygon(this.x, this.y, 3, plat.polygon, plat._polyBounds || null, _firePolyHit);
            if (ph) {
              hit = {
                hit: true,
                t: (typeof ph.t === 'number') ? ph.t : 0.5,
                x: ph.hitX,
                y: ph.hitY,
                nx: ph.nx,
                ny: ph.ny,
                platform: plat
              };
              break;
            }
          }
          continue;
        }
        const pLeft = plat.x;
        const pRight = plat.x + (plat.w || 0);
        if (this.x >= pLeft && this.x <= pRight) {
          const isSloped = !!(plat.isSlope || (Array.isArray(plat.surfacePoints) && plat.surfacePoints.length >= 2));
          const surf = isSloped ? getPlatformSurfaceInfo(plat, this.x, groundY) : null;
          const topY = surf ? surf.surfaceY : (plat.y !== undefined ? plat.y : (groundY - (plat.relY || 0)));
          const pNx = surf ? (surf.nx || 0) : 0;
          const pNy = surf ? (surf.ny !== undefined ? surf.ny : -1) : -1;
          if (this.vy > 0 && this.prevY <= topY + 6 && this.y >= topY - 2) {
            hit = {
              hit: true,
              t: (topY - this.prevY) / (this.y - this.prevY || 1),
              x: this.x,
              y: topY,
              nx: pNx,
              ny: pNy,
              platform: plat
            };
            break;
          }
        }
      }
    }

    // 4. Kolizja z podłożem areny (wyłącznie na arenach ze stałym płaskim gruntem lub A3)
    if (!hit) {
      let groundSurfaceY = groundY;
      let gNx = 0;
      let gNy = -1;
      if (isA3 && typeof getRiverbankGroundY === 'function') {
        const terrY = getRiverbankGroundY(this.x);
        if (this.y >= terrY) {
          groundSurfaceY = terrY;
          const slope = (getRiverbankGroundY(this.x + 4) - getRiverbankGroundY(this.x - 4)) / 8;
          const sLen = Math.hypot(slope, 1);
          gNx = slope / sLen;
          gNy = -1 / sLen;
          hit = { hit: true, x: this.x, y: groundSurfaceY, nx: gNx, ny: gNy };
        }
      } else if (!isA1 && !isA2 && !isA4 && this.y >= groundY) {
        hit = { hit: true, x: this.x, y: groundY, nx: 0, ny: -1 };
      }
    }

    if (hit) {
      const hx = hit.x;
      const hy = hit.y;
      const nx = hit.nx || 0;
      const ny = hit.ny !== undefined ? hit.ny : -1;

      const spawnOpts = this.isSecondary
        ? { allowRefresh: false, generation: this.generation }
        : null;

      if (Math.abs(nx) > 0.55) {
        this.x = hx + nx * 3;
        this.y = hy;
        let wallLife = 145 + Math.floor(this.fuelAmount * 70);
        if (this.inheritedLife !== null) {
          wallLife = Math.min(wallLife, Math.floor(this.inheritedLife));
        }
        if (wallLife > 12) {
          spawnSurfaceFire(
            hx,
            hy,
            nx,
            0,
            this.shooter,
            this.team,
            18 + this.fuelAmount * 14,
            wallLife,
            0.60 + this.fuelAmount * 0.45,
            spawnOpts
          );
        }
        if (this.isSecondary) {
          this.dead = true;
          return false;
        }
        this.vx = nx * (0.25 + Math.random() * 0.45);
        this.vy = 1.4 + Math.random() * 0.9;
        this.fuelAmount *= 0.55;
        this.life = Math.min(this.life, 36);
        this.bounced = true;
        return true;
      }

      if (ny > 0.55) {
        this.x = hx;
        this.y = hy + 3;
        this.vx *= 0.65;
        this.vy = Math.max(0.8, Math.abs(this.vy) * 0.30);
        this.fuelAmount *= 0.75;
        this.bounced = true;
        spawnImpactSplash(hx, hy, nx, ny);
        return true;
      }

      const fireW = 16 + this.fuelAmount * 22;
      let fireLife = 160 + Math.floor(this.fuelAmount * 90);
      if (this.inheritedLife !== null) {
        fireLife = Math.min(fireLife, Math.floor(this.inheritedLife));
      }
      const fireIntensity = 0.55 + this.fuelAmount * 0.65;
      if (fireLife > 12) {
        spawnSurfaceFire(hx, hy, nx, ny, this.shooter, this.team, fireW, fireLife, fireIntensity, spawnOpts);
      }

      if (!this.isSecondary && Math.abs(this.vx) > 4.5 && !this.bounced) {
        this.x = hx;
        this.y = hy - 2;
        this.vx *= 0.45;
        this.vy = -Math.abs(this.vy) * 0.25;
        this.fuelAmount *= 0.6;
        this.bounced = true;
        return true;
      }

      this.dead = true;
      return false;
    }

    return true;
  }

  draw(ctx) {
    if (this.dead || !ctx) return;
    const spd = Math.hypot(this.vx, this.vy);
    const angle = Math.atan2(this.vy, this.vx);
    const dropLen = Math.max(4.0, spd * 0.55);
    const dropH = this.radius * 0.85;
    const alpha = Math.min(1.0, (this.life / this.maxLife) * 1.2);

    ctx.save();
    ctx.translate(this.x, this.y);
    ctx.rotate(angle);
    ctx.globalAlpha = alpha;

    ctx.fillStyle = '#ea580c';
    ctx.beginPath();
    ctx.ellipse(0, 0, dropLen, dropH, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#fef08a';
    ctx.beginPath();
    ctx.ellipse(dropLen * 0.15, 0, dropLen * 0.55, dropH * 0.60, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.ellipse(dropLen * 0.35, 0, dropLen * 0.25, dropH * 0.35, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();
  }
}

export function spawnBurningFuelGlob(x, y, vx, vy, shooter, team, fuelAmount = 1.0, radius = null, options = null) {
  if (!Number.isFinite(x) || !Number.isFinite(y)) return null;
  if (options && options.isSecondary) {
    if ((typeof options.inheritedLife === 'number' && options.inheritedLife <= 12) || (options.generation || 0) > 2) {
      return null;
    }
  }
  while (activeFuelGlobs.length >= 45) {
    activeFuelGlobs.shift();
  }
  const glob = new BurningFuelGlob(x, y, vx, vy, shooter, team, fuelAmount, radius, options);
  activeFuelGlobs.push(glob);
  return glob;
}

/**
 * Klasa rozbryzgu napalmu przy uderzeniu w ścianę / przeszkodę (Impact Splash)
 */
export class ImpactSplash {
  constructor(x, y, nx, ny) {
    this.x = x;
    this.y = y;
    this.nx = nx;
    this.ny = ny;
    this.angle = Math.atan2(ny, nx);
    this.life = 14;
    this.maxLife = 14;
    this.dead = false;
  }

  update() {
    this.life--;
    if (this.life <= 0) {
      this.dead = true;
      return false;
    }
    return true;
  }

  draw(ctx) {
    if (this.dead || !ctx) return;
    const sheet = getFlameSpritesheet();
    const progress = Math.max(0, Math.min(1.0, 1.0 - (this.life / this.maxLife)));
    const frameIdx = 4 + Math.min(3, Math.floor(progress * 4));

    ctx.save();
    ctx.translate(this.x, this.y);
    ctx.rotate(this.angle);

    const drawSize = 34 + progress * 18;
    if (sheet && sheet.complete && sheet.naturalWidth > 0) {
      const sx = frameIdx * FLAME_CELL_SIZE;
      const sy = FLAME_ROW_PILOT * FLAME_CELL_SIZE;
      ctx.globalAlpha = Math.min(1.0, (this.life / this.maxLife) * 1.15);
      ctx.drawImage(sheet, sx, sy, FLAME_CELL_SIZE, FLAME_CELL_SIZE, -drawSize * 0.5, -drawSize * 0.5, drawSize, drawSize);
    } else {
      ctx.globalAlpha = Math.min(1.0, (this.life / this.maxLife));
      ctx.fillStyle = '#ea580c';
      ctx.beginPath();
      ctx.arc(0, 0, drawSize * 0.35, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#fef08a';
      ctx.beginPath();
      ctx.arc(0, 0, drawSize * 0.18, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }
}

export function spawnImpactSplash(x, y, nx, ny) {
  while (activeImpactSplashes.length >= 25) {
    activeImpactSplashes.shift();
  }
  activeImpactSplashes.push(new ImpactSplash(x, y, nx, ny));
}

/**
 * Klasa rozlanego ognia na powierzchni (Surface Fire / Napalm Puddle)
 */
export class SurfaceFire {
  constructor(x, y, nx, ny, shooter, team, customWidth = null, customLife = null, customIntensity = null, options = null) {
    this.x = Number.isFinite(x) ? x : 0;
    this.y = Number.isFinite(y) ? y : 0;
    this.nx = Number.isFinite(nx) ? nx : 0;
    this.ny = Number.isFinite(ny) ? ny : -1;
    this.shooter = shooter;
    this.team = team;

    let ang = Math.atan2(this.ny, this.nx) + Math.PI * 0.5;
    while (ang > Math.PI) ang -= Math.PI * 2;
    while (ang < -Math.PI) ang += Math.PI * 2;
    this.surfaceAngle = Number.isFinite(ang) ? ang : 0;

    this.width = (typeof customWidth === 'number' && Number.isFinite(customWidth) && customWidth > 0) ? customWidth : (34 + Math.random() * 10);
    this.life = (typeof customLife === 'number' && Number.isFinite(customLife) && customLife > 0) ? customLife : (240 + Math.floor(Math.random() * 45));
    this.maxLife = this.life;
    this.intensity = (typeof customIntensity === 'number' && Number.isFinite(customIntensity)) ? customIntensity : (0.75 + Math.random() * 0.5);
    this.seed = Math.random() * 1000;
    this.animTimer = Math.random() * 8;
    this.flowTimer = 0;
    this.supportCheckTimer = Math.floor(Math.random() * 6);
    this.edgeDripTimer = 0;
    this.generation = (options && typeof options.generation === 'number' && Number.isFinite(options.generation)) ? options.generation : 0;
    this.damageCooldown = new Map();
    this.dead = false;
  }

  update(combatants, ball, groundY = 500, customObs = null) {
    if (this.dead) return false;
    if (!Number.isFinite(this.life) || !Number.isFinite(this.x) || !Number.isFinite(this.y)) {
      this.dead = true;
      return false;
    }

    this.life--;
    if (this.life <= 0) {
      this.dead = true;
      return false;
    }

    this.animTimer += 0.22;

    const curArena = typeof getActiveArena === 'function' ? getActiveArena() : null;
    if (curArena?.id === 'arena-1' && this.y >= 3860) {
      this.dead = true;
      return false;
    }
    if (curArena?.id === 'arena-2') {
      const acidY = (typeof curArena?.acidSurge?.currentY === 'number') ? curArena.acidSurge.currentY : 1440;
      if (this.y >= acidY) {
        this.dead = true;
        return false;
      }
    }
    if (curArena?.id === 'arena-3' && this.y >= 1390) {
      this.dead = true;
      return false;
    }

    const isWall = Math.abs(this.nx) > 0.55;
    const isSlope = !isWall && Math.abs(this.surfaceAngle) > 0.22;

    // Weryfikacja podparcia ściany lub podłoża (co 6 klatek)
    this.supportCheckTimer++;
    if (this.supportCheckTimer % 6 === 0) {
      const isA1 = curArena?.id === 'arena-1';
      const isA2 = curArena?.id === 'arena-2';
      const isA3 = curArena?.id === 'arena-3';
      const isA4 = curArena?.id === 'arena-4';
      const obs = customObs || obstacles;
      let hasSupport = false;

      if (isWall) {
        const wallHit = checkRayObstacleCollision(this.x + this.nx * 6, this.y, this.x - this.nx * 18, this.y, groundY, obs, null);
        if (wallHit) hasSupport = true;

        if (!hasSupport && Array.isArray(ARENA_PLATFORMS)) {
          const probeX = this.x - this.nx * 6;
          for (let pi = 0; pi < ARENA_PLATFORMS.length; pi++) {
            const plat = ARENA_PLATFORMS[pi];
            if (!plat || plat.intact === false || plat.destroyed || plat.solid === false) continue;
            if (plat.isClosedPolygon || (Array.isArray(plat.polygon) && plat.polygon.length >= 3)) {
              if (Array.isArray(plat.polygon) && plat.polygon.length >= 3) {
                if (isPointInsideSolidPlatform(probeX, this.y, plat, groundY) || resolveCircleVsClosedPolygon(probeX, this.y, 4, plat.polygon, plat._polyBounds || null, _firePolyHit)) {
                  hasSupport = true;
                  break;
                }
              }
              continue;
            }
            const pw = plat.w ?? plat.width ?? 0;
            const ph = plat.h ?? plat.height ?? plat.thickness ?? 24;
            if (!plat.isWall && plat.oneWay && ph < 24) continue;
            const py = plat.y !== undefined ? plat.y : (groundY - (plat.relY || 0));
            if (probeX >= plat.x - 4 && probeX <= plat.x + pw + 4 && this.y >= py - 4 && this.y <= py + ph + 4) {
              hasSupport = true;
              break;
            }
          }
        }

        if (!hasSupport) {
          const childLife = Math.floor(this.life - 16);
          const childGen = (this.generation || 0) + 1;
          if (childLife > 18 && childGen <= 2) {
            spawnBurningFuelGlob(
              this.x + this.nx * 3,
              this.y,
              this.nx * 0.5,
              1.0,
              this.shooter,
              this.team,
              Math.max(0.45, this.intensity * 0.75),
              null,
              { isSecondary: true, inheritedLife: childLife, generation: childGen }
            );
          }
          this.dead = true;
          return false;
        }
      } else {
        this.edgeDripTimer += 6;
        if (isA3 && typeof getRiverbankGroundY === 'function') {
          const terrY = getRiverbankGroundY(this.x);
          if (Math.abs(terrY - this.y) < 14) hasSupport = true;
        }
        if (!hasSupport && !isA1 && !isA2 && !isA4 && Math.abs(this.y - groundY) < 14) {
          hasSupport = true;
        }
        if (!hasSupport && Array.isArray(ARENA_PLATFORMS)) {
          for (let pi = 0; pi < ARENA_PLATFORMS.length; pi++) {
            const plat = ARENA_PLATFORMS[pi];
            if (!plat || plat.intact === false || plat.destroyed || plat.solid === false || plat.isPlatform === false || plat.type === 'water') continue;
            if (plat.isClosedPolygon || (Array.isArray(plat.polygon) && plat.polygon.length >= 3)) {
              if (Array.isArray(plat.polygon) && plat.polygon.length >= 3) {
                const ph = resolveCircleVsClosedPolygon(this.x, this.y + 3, 10, plat.polygon, plat._polyBounds || null, _firePolyHit);
                if (ph && ph.walkable) {
                  hasSupport = true;
                  break;
                }
              }
              continue;
            }
            const pw = plat.w ?? plat.width ?? 0;
            if (this.x >= plat.x - 4 && this.x <= plat.x + pw + 4) {
              const isSloped = !!(plat.isSlope || (Array.isArray(plat.surfacePoints) && plat.surfacePoints.length >= 2));
              const platTopY = isSloped ? getPlatformSurfaceY(plat, this.x, groundY) : (plat.y !== undefined ? plat.y : (groundY - (plat.relY || 0)));
              if (typeof platTopY === 'number' && !Number.isNaN(platTopY) && Math.abs(platTopY - this.y) < 12) {
                hasSupport = true;
                const canEdgeDrip = (this.generation === 0 && this.life > 36 && this.edgeDripTimer >= 36);
                if (canEdgeDrip && this.x < plat.x + 4) {
                  const rawEdgeY = isSloped ? getPlatformSurfaceY(plat, plat.x, groundY) : platTopY;
                  const edgeY = (typeof rawEdgeY === 'number') ? rawEdgeY : platTopY;
                  this.edgeDripTimer = 0;
                  spawnBurningFuelGlob(
                    plat.x - 2,
                    edgeY + 2,
                    -0.6 - Math.random() * 0.6,
                    0.8,
                    this.shooter,
                    this.team,
                    this.intensity * 0.6,
                    null,
                    { isSecondary: true, inheritedLife: Math.floor(this.life - 16), generation: 1 }
                  );
                } else if (canEdgeDrip && this.x > plat.x + pw - 4) {
                  const rawEdgeY = isSloped ? getPlatformSurfaceY(plat, plat.x + pw, groundY) : platTopY;
                  const edgeY = (typeof rawEdgeY === 'number') ? rawEdgeY : platTopY;
                  this.edgeDripTimer = 0;
                  spawnBurningFuelGlob(
                    plat.x + pw + 2,
                    edgeY + 2,
                    0.6 + Math.random() * 0.6,
                    0.8,
                    this.shooter,
                    this.team,
                    this.intensity * 0.6,
                    null,
                    { isSecondary: true, inheritedLife: Math.floor(this.life - 16), generation: 1 }
                  );
                }
                break;
              }
            }
          }
        }
        if (!hasSupport) {
          const supportHit = checkRayObstacleCollision(this.x, this.y - 4, this.x, this.y + 12, groundY, obs, null);
          if (supportHit) hasSupport = true;
        }

        if (!hasSupport && (isA1 || isA2 || isA4 || this.y < groundY - 20)) {
          const childLife = Math.floor(this.life - 16);
          const childGen = (this.generation || 0) + 1;
          if (childLife > 18 && childGen <= 2) {
            spawnBurningFuelGlob(
              this.x,
              this.y,
              (Math.random() - 0.5) * 1.0,
              0.8,
              this.shooter,
              this.team,
              this.intensity * 0.8,
              null,
              { isSecondary: true, inheritedLife: childLife, generation: childGen }
            );
          }
          this.dead = true;
          return false;
        }
      }
    }

    // Dynamiczne spływanie napalmu po ścianach lub skarpach
    if (isWall) {
      const dripSpeed = 0.16 + Math.min(0.24, (this.intensity || 0.7) * 0.16);
      this.y += dripSpeed;
      this.flowTimer++;
      if (this.flowTimer % 40 === 0 && Math.random() < 0.35 && this.life > 36 && (this.generation || 0) < 2) {
        spawnBurningFuelGlob(
          this.x + this.nx * 3,
          this.y + Math.min(12, this.width * 0.25),
          this.nx * (0.45 + Math.random() * 0.5),
          1.1,
          this.shooter,
          this.team,
          this.intensity * 0.5,
          null,
          { isSecondary: true, inheritedLife: Math.floor(this.life - 16), generation: (this.generation || 0) + 1 }
        );
      }

      const baseFootX = this.x + this.nx * 10;
      const obs = customObs || obstacles;
      let floorTouchY = null;

      const isA1 = (curArena?.id === 'arena-1');
      const isA2 = (curArena?.id === 'arena-2');
      const isA3 = (curArena?.id === 'arena-3');
      const isA4 = (curArena?.id === 'arena-4');
      if (isA3 && typeof getRiverbankGroundY === 'function') {
        const ry = getRiverbankGroundY(baseFootX);
        if (this.y >= ry - 3 && ry < 1300) floorTouchY = ry;
      } else if (!isA1 && !isA2 && !isA4 && this.y >= groundY - 3) {
        floorTouchY = groundY;
      }

      if (floorTouchY === null) {
        const downHit = checkRayObstacleCollision(baseFootX, this.y - 6, baseFootX, this.y + 5, groundY, obs, null);
        if (downHit && (downHit.ny === undefined || downHit.ny < -0.45)) {
          floorTouchY = downHit.y;
        }
      }

      if (floorTouchY !== null) {
        this.x = this.x + this.nx * 16;
        this.y = floorTouchY;
        this.nx = 0;
        this.ny = -1;
        this.surfaceAngle = 0;
        this.width = Math.max(24, this.width * 0.85);
      }
    } else if (isSlope) {
      const slideDir = this.surfaceAngle > 0 ? 1 : -1;
      this.x += slideDir * 0.22;
      if (curArena?.id === 'arena-3' && typeof getRiverbankGroundY === 'function') {
        this.y = getRiverbankGroundY(this.x);
      } else if (Array.isArray(ARENA_PLATFORMS)) {
        for (const plat of ARENA_PLATFORMS) {
          if (!plat || plat.intact === false || (!plat.isClosedPolygon && !plat.isSlope && !Array.isArray(plat.surfacePoints))) continue;
          if (this.x >= plat.x && this.x <= plat.x + (plat.w || 0)) {
            const info = getPlatformSurfaceInfo(plat, this.x, groundY);
            if (info && typeof info.surfaceY === 'number' && Number.isFinite(info.surfaceY) && Math.abs(info.surfaceY - this.y) < 16) {
              this.y = info.surfaceY;
              if (plat.isClosedPolygon && Number.isFinite(info.nx) && Number.isFinite(info.ny) && Number.isFinite(info.angle)) {
                this.nx = info.nx;
                this.ny = info.ny;
                this.surfaceAngle = info.angle;
              }
              break;
            }
          }
        }
      }
    }

    for (const [ch, timer] of this.damageCooldown.entries()) {
      if (timer <= 1) {
        this.damageCooldown.delete(ch);
      } else {
        this.damageCooldown.set(ch, timer - 1);
      }
    }

    const targets = Array.isArray(combatants) ? combatants : [];
    const isFFA = (typeof isDeathmatchFFA === 'function' ? isDeathmatchFFA() : false) ||
      (deathmatchState && deathmatchState.mode === 'FFA') ||
      (deathmatchConfig && deathmatchConfig.mode === 'FFA');

    let fireLeft, fireRight, fireTop, fireBottom, losOriginX, losOriginY;
    if (isWall) {
      const halfSpan = this.width * 0.60;
      fireLeft = this.nx > 0 ? (this.x - 4) : (this.x - 28);
      fireRight = this.nx > 0 ? (this.x + 28) : (this.x + 4);
      fireTop = this.y - halfSpan - 22;
      fireBottom = this.y + halfSpan + 4;
      losOriginX = this.x + this.nx * 5;
      losOriginY = this.y;
    } else {
      const halfW = this.width * 0.55;
      fireLeft = this.x - halfW;
      fireRight = this.x + halfW;
      fireTop = this.y - 28;
      fireBottom = this.y + 4;
      losOriginX = this.x;
      losOriginY = this.y - 6;
    }
    const obs = customObs || obstacles;

    for (const ch of targets) {
      if (!ch) continue;
      const isLyingZombie = !!(ch.isZombie && ch.isDead && ch.hasHead && !ch.decapitated);
      if (ch.isZombie) {
        if (ch.isDead && !isLyingZombie) continue;
      } else {
        if (ch.isDead) continue;
        if (ch.isBot && !ch.active) continue;
      }
      if (!isFFA && !ch.isZombie && this.shooter && this.shooter.team && ch.team && this.shooter.team === ch.team) continue;
      if (!ch.isZombie && ch.spawnProtectionTimer && ch.spawnProtectionTimer > 0) continue;

      const hitW = ch.w || 24;
      const hitH = ch.h || 70;
      const isLowProfile = isLyingZombie || (ch.isZombie && ch.isCrawling);
      const chLeft = isLowProfile ? ch.x - (ch.facing === 1 ? 14 : 38) : ch.x;
      const chRight = isLowProfile ? ch.x + hitW + (ch.facing === 1 ? 38 : 14) : ch.x + hitW;
      const chTop = isLowProfile ? ch.y + hitH - 24 : ch.y;
      const chBottom = ch.y + hitH;

      const overlaps = !(chRight < fireLeft || chLeft > fireRight || chBottom < fireTop || chTop > fireBottom);
      if (overlaps) {
        const wallBetween = checkRayObstacleCollision(losOriginX, losOriginY, ch.x + hitW * 0.5, ch.y + hitH * 0.45, groundY, obs, null);
        if (wallBetween && wallBetween.t < 0.92) {
          continue;
        }

        if (!ch.burnTimer || ch.burnTimer <= 0 || !this.damageCooldown.has(ch)) {
          igniteCombatant(ch, this.shooter, 65, {
            intensity: 0.24,
            additiveIntensity: 0.11,
            additiveDuration: 18,
            maxDuration: 165,
            maxIntensity: 0.85
          });
        }

        if (!this.damageCooldown.has(ch)) {
          this.damageCooldown.set(ch, 11);
          const fireTickDmg = 4;
          if (isLyingZombie) {
            ch.downedHp = (ch.downedHp !== undefined ? ch.downedHp : 60) - fireTickDmg * 1.5;
            if (ch.downedHp <= 0) {
              handleZombieFireDeath(ch, this.shooter, groundY, true);
            }
          } else {
            ch.hp = Math.max(0, (ch.hp !== undefined ? ch.hp : 100) - fireTickDmg);
            ch.lastAttacker = this.shooter;
            ch.lastAttackerTimer = 240;

            if (ch.hp <= 0) {
              if (ch.isZombie) {
                handleZombieFireDeath(ch, this.shooter, this.y, false);
              } else if (!ch.isDead && !ch.isAcidDying) {
                handleFireDeath(ch, this.shooter, this.y);
              }
            }
          }
        }
      }
    }

    const hazBarrels = (typeof window !== 'undefined' && Array.isArray(window.hazardsBarrels)) ? window.hazardsBarrels : null;
    if (hazBarrels && hazBarrels.length > 0) {
      for (let bi = 0; bi < hazBarrels.length; bi++) {
        const bar = hazBarrels[bi];
        if (!bar || bar.isDead) continue;
        const barLeft = bar.x;
        const barRight = bar.x + bar.w;
        const barTop = bar.y;
        const barBottom = bar.y + bar.h;
        if (!(barRight < fireLeft || barLeft > fireRight || barBottom < fireTop || barTop > fireBottom)) {
          if (typeof window.igniteBarrel === 'function') {
            window.igniteBarrel(bar, this.shooter, 2.0);
          }
          if (!this.damageCooldown.has(bar)) {
            this.damageCooldown.set(bar, 12);
            if (typeof window.damageBarrel === 'function') {
              window.damageBarrel(bar, 5, this.shooter, 0, 0);
            }
          }
        }
      }
    }

    return true;
  }

  draw(ctx) {
    if (this.dead || !ctx) return;
    const fadeIn = Math.min(1.0, (this.maxLife - this.life) / 12);
    const fadeOut = Math.min(1.0, this.life / 36);
    const alpha = fadeIn * fadeOut;
    if (alpha <= 0.01) return;

    renderFireCluster(ctx, {
      fires: [this],
      surfaceAngle: this.surfaceAngle,
      cx: this.x,
      cy: this.y,
      minT: -this.width * 0.65,
      maxT: this.width * 0.65,
      totalW: this.width * 1.3,
      avgTimer: this.animTimer,
      maxLifeRatio: alpha,
      clusterSeed: Math.abs(this.x * 12.9898 + this.y * 78.233) % 1000
    });
  }
}

/**
 * Spawnowanie rozlanego ognia na powierzchni
 */
export function spawnSurfaceFire(x, y, nx, ny, shooter, team, customWidth = null, customLife = null, customIntensity = null, options = null) {
  if (!Number.isFinite(x) || !Number.isFinite(y)) return null;
  const allowRefresh = !(options && options.allowRefresh === false);
  const generation = (options && typeof options.generation === 'number' && Number.isFinite(options.generation)) ? options.generation : 0;

  if (typeof ny === 'number' && ny > 0.55) {
    if (allowRefresh || (typeof customLife === 'number' && customLife > 28 && generation < 2)) {
      spawnBurningFuelGlob(
        x,
        y + 3,
        (Math.random() - 0.5) * 1.4,
        0.7 + Math.random() * 0.7,
        shooter,
        team,
        0.65,
        null,
        allowRefresh ? null : { isSecondary: true, inheritedLife: Math.floor(customLife - 16), generation: generation + 1 }
      );
    }
    return null;
  }

  while (activeSurfaceFires.length >= 65) {
    activeSurfaceFires.shift();
  }

  const isIncomingWall = Math.abs(nx || 0) > 0.55;

  for (const existing of activeSurfaceFires) {
    if (existing.dead) continue;
    const isExistingWall = Math.abs(existing.nx || 0) > 0.55;
    if (isIncomingWall !== isExistingWall) continue;
    if (isIncomingWall && Math.sign(existing.nx || 0) !== Math.sign(nx || 0)) continue;

    const distSq = (existing.x - x) * (existing.x - x) + (existing.y - y) * (existing.y - y);
    if (distSq < 18 * 18 && (!shooter || existing.shooter === shooter)) {
      if (!allowRefresh) {
        return existing;
      }
      existing.life = Math.min(existing.maxLife, existing.life + 45);
      existing.width = Math.min(isIncomingWall ? 72 : 64, existing.width + 4);
      if (typeof customIntensity === 'number' && Number.isFinite(customIntensity)) {
        existing.intensity = Math.min(1.6, Math.max(existing.intensity, customIntensity + 0.15));
      }
      return existing;
    }
  }

  const fire = new SurfaceFire(x, y, nx, ny, shooter, team, customWidth, customLife, customIntensity, options);
  activeSurfaceFires.push(fire);
  return fire;
}
