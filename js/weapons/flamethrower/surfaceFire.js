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
import {
  renderFireCluster,
  drawSingleSurfaceFire
} from './surfaceRenderer.js';
import {
  isWalkableFireNormal,
  computePlatformHorizontalSpan,
  measureCeilingClearance,
  spawnFireEdgeDrip,
  emitFireSmoke,
  emitFireEmber,
  spawnFireScorch,
  FIRE_MAX_CEILING_PROBE
} from '../../hazards/fireVisuals.js';

const _spanScratch = {
  valid: false,
  leftX: 0,
  rightX: 0,
  clippedLeft: false,
  clippedRight: false,
  edgeLeftY: 0,
  edgeRightY: 0,
  platformId: null
};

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
      } else if (!isA1 && !isA2 && this.y >= groundY) {
        hit = { hit: true, x: this.x, y: groundY, nx: 0, ny: -1 };
      }
    }

    if (hit) {
      const hx = hit.x;
      const hy = hit.y;
      const nx = hit.nx || 0;
      const ny = hit.ny !== undefined ? hit.ny : -1;

      const spawnOpts = this.isSecondary
        ? { allowRefresh: false, generation: this.generation, platforms: activePlats, customObs: obs, groundY }
        : { platforms: activePlats, customObs: obs, groundY };

      if (ny > 0.55) {
        // Sufit: kropla odbija sie w dol bez klejenia ognia do stropu
        this.x = hx;
        this.y = hy + 3;
        this.vx *= 0.65;
        this.vy = Math.max(0.8, Math.abs(this.vy) * 0.30);
        this.fuelAmount *= 0.75;
        this.bounced = true;
        spawnImpactSplash(hx, hy, nx, ny);
        return true;
      }

      if (!isWalkableFireNormal(nx, ny)) {
        // Pionowa sciana lub stromy bok rury: brak pionowego paska WALL!
        // Paliwo splywa grawitacyjnie w dol (lub konczy lot po odbiciu), nie klejac sie do sciany.
        if (this.isSecondary || this.bounced) {
          this.dead = true;
          return false;
        }
        const dripLife = this.inheritedLife !== null
          ? Math.min(130, Math.floor(this.inheritedLife - 14))
          : (110 + Math.floor(this.fuelAmount * 50));
        if (dripLife > 16 && (this.generation || 0) < 2) {
          spawnFireEdgeDrip(
            hx + nx * 3.0,
            hy + 1.0,
            nx * (0.40 + Math.random() * 0.45),
            1.15 + Math.random() * 0.85,
            this.shooter,
            this.team,
            this.fuelAmount * 0.65,
            dripLife,
            (this.generation || 0) + 1
          );
        }
        this.dead = true;
        return false;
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
    this.fxEmitTimer = Math.floor(Math.random() * 10);
    this.generation = (options && typeof options.generation === 'number' && Number.isFinite(options.generation)) ? options.generation : 0;
    this.damageCooldown = new Map();
    this.dead = false;

    // Nowe pola fizyczno-wizualne (sway, sufit cache'owany przy powstaniu, zasieg na krawedzi)
    this.sway = 0;
    this.windVx = 0;
    this.wakeStir = 0;
    this.spanLeft = (options && Number.isFinite(options.spanLeft)) ? options.spanLeft : (this.x - this.width * 0.5);
    this.spanRight = (options && Number.isFinite(options.spanRight)) ? options.spanRight : (this.x + this.width * 0.5);
    this.platformId = (options && options.platformId !== undefined) ? options.platformId : null;

    if (options && Number.isFinite(options.ceilingClearance)) {
      this.ceilingClearance = options.ceilingClearance;
    } else {
      const plats = (options && Array.isArray(options.platforms)) ? options.platforms : ARENA_PLATFORMS;
      const obsList = (options && Array.isArray(options.customObs)) ? options.customObs : obstacles;
      const gY = (options && Number.isFinite(options.groundY)) ? options.groundY : 1200;
      this.ceilingClearance = measureCeilingClearance(this.x, this.y, gY, plats, obsList, checkRayObstacleCollision, FIRE_MAX_CEILING_PROBE);
    }
    this.ceilingY = (this.ceilingClearance < FIRE_MAX_CEILING_PROBE - 1) ? (this.y - this.ceilingClearance) : -Infinity;
  }

  update(combatants, ball, groundY = 500, customObs = null, platforms = null) {
    if (this.dead) return false;
    if (!Number.isFinite(this.life) || !Number.isFinite(this.x) || !Number.isFinite(this.y)) {
      this.dead = true;
      return false;
    }

    // Ochrona: gdyby pionowy segment zostal wstrzykniety z zewnatrz, natychmiast zamien go w krople
    if (!isWalkableFireNormal(this.nx, this.ny)) {
      const childLife = Math.floor(this.life - 16);
      const childGen = (this.generation || 0) + 1;
      if (childLife > 18 && childGen <= 2) {
        spawnFireEdgeDrip(
          this.x + (this.nx || 0) * 3,
          this.y + 1,
          (this.nx || 0) * 0.5,
          1.1,
          this.shooter,
          this.team,
          Math.max(0.45, this.intensity * 0.7),
          childLife,
          childGen
        );
      }
      this.dead = true;
      return false;
    }

    this.life--;
    if (this.life <= 0) {
      spawnFireScorch(this.x, this.y, this.spanLeft, this.spanRight, this.surfaceAngle);
      this.dead = true;
      return false;
    }

    this.animTimer += 0.22;
    this.fxEmitTimer++;

    const curArena = typeof getActiveArena === 'function' ? getActiveArena() : null;
    const activePlats = Array.isArray(platforms) ? platforms : ARENA_PLATFORMS;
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

    const isSlope = Math.abs(this.surfaceAngle) > 0.22;

    // Emisja dymu i iskier do prealokowanych pul (staly niski budzet na 60 FPS)
    const fadeOut = Math.min(1.0, this.life / 48);
    const sway = Number.isFinite(this.sway) ? this.sway : 0;
    const wakeBoost = Number.isFinite(this.wakeStir) ? this.wakeStir : 0;
    const smokeEvery = (this.life < 48) ? 22 : 14;
    if ((this.fxEmitTimer % smokeEvery) === 0 && Math.random() < (0.58 + wakeBoost * 0.25)) {
      const sx = this.spanLeft + Math.random() * Math.max(4, this.spanRight - this.spanLeft);
      const lift = Math.min(26, Math.max(10, (this.ceilingClearance || 60) * 0.45));
      emitFireSmoke(
        sx + sway * 0.35,
        this.y - lift,
        sway * 0.045 + (Math.random() - 0.5) * 0.24,
        -0.55 - Math.random() * 0.45,
        4.5 + Math.min(4.5, (this.width || 30) * 0.08),
        this.ceilingY,
        fadeOut * 0.55
      );
    }
    const emberEvery = wakeBoost > 0.25 ? 7 : 15;
    if ((this.fxEmitTimer % emberEvery) === 0 && fadeOut > 0.18 && Math.random() < (0.48 + wakeBoost * 0.35)) {
      const ex = this.spanLeft + Math.random() * Math.max(4, this.spanRight - this.spanLeft);
      emitFireEmber(
        ex + sway * 0.25,
        this.y - 8 - Math.random() * Math.min(18, (this.ceilingClearance || 50) * 0.35),
        sway * 0.09 + (Math.random() - 0.5) * 0.8,
        -0.95 - Math.random() * 1.15,
        this.ceilingY,
        fadeOut > 0.5 ? 1 : 0
      );
    }

    // Weryfikacja podparcia podloza i kapania z krawedzi (co 6 klatek)
    this.supportCheckTimer++;
    if (this.supportCheckTimer % 6 === 0) {
      const isA1 = curArena?.id === 'arena-1';
      const isA2 = curArena?.id === 'arena-2';
      const isA3 = curArena?.id === 'arena-3';
      const obs = customObs || obstacles;
      let hasSupport = false;

      this.edgeDripTimer += 6;
      if (isA3 && typeof getRiverbankGroundY === 'function') {
        const terrY = getRiverbankGroundY(this.x);
        if (Math.abs(terrY - this.y) < 14) hasSupport = true;
      }
      if (!hasSupport && !isA1 && !isA2 && Math.abs(this.y - groundY) < 14) {
        hasSupport = true;
      }
      if (!hasSupport && Array.isArray(activePlats)) {
        for (let pi = 0; pi < activePlats.length; pi++) {
          const plat = activePlats[pi];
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
              break;
            }
          }
        }
      }
      if (!hasSupport) {
        const supportHit = checkRayObstacleCollision(this.x, this.y - 4, this.x, this.y + 12, groundY, obs, null);
        if (supportHit && isWalkableFireNormal(supportHit.nx || 0, supportHit.ny !== undefined ? supportHit.ny : -1)) {
          hasSupport = true;
        }
      }

      if (!hasSupport && (isA1 || isA2 || this.y < groundY - 20)) {
        const childLife = Math.floor(this.life - 16);
        const childGen = (this.generation || 0) + 1;
        if (childLife > 18 && childGen <= 2) {
          spawnFireEdgeDrip(
            this.x,
            this.y + 1,
            (Math.random() - 0.5) * 0.9,
            0.9,
            this.shooter,
            this.team,
            this.intensity * 0.75,
            childLife,
            childGen
          );
        }
        this.dead = true;
        return false;
      }

      // Przyciecie zasiegu do aktualnej krawedzi + grawitacyjne kapanie z urwiska/rury
      const span = computePlatformHorizontalSpan(
        this.x,
        this.y,
        this.width * 0.5,
        groundY,
        activePlats,
        curArena?.id || null,
        getPlatformSurfaceY,
        getRiverbankGroundY,
        _spanScratch
      );
      if (span.valid) {
        this.spanLeft = span.leftX;
        this.spanRight = span.rightX;
        this.platformId = span.platformId;
        const canEdgeDrip = (this.generation === 0 && this.life > 38 && this.edgeDripTimer >= 36);
        if (canEdgeDrip && span.clippedLeft) {
          this.edgeDripTimer = 0;
          spawnFireEdgeDrip(
            span.leftX - 3.0,
            span.edgeLeftY + 2.0,
            -0.55 - Math.random() * 0.55,
            0.85,
            this.shooter,
            this.team,
            this.intensity * 0.60,
            Math.floor(this.life - 18),
            1
          );
        } else if (canEdgeDrip && span.clippedRight) {
          this.edgeDripTimer = 0;
          spawnFireEdgeDrip(
            span.rightX + 3.0,
            span.edgeRightY + 2.0,
            0.55 + Math.random() * 0.55,
            0.85,
            this.shooter,
            this.team,
            this.intensity * 0.60,
            Math.floor(this.life - 18),
            1
          );
        }
      }
    }

    // Splywanie napalmu po lagodnych skarpach (nigdy po pionowej scianie)
    if (isSlope) {
      const slideDir = this.surfaceAngle > 0 ? 1 : -1;
      const nextX = this.x + slideDir * 0.22;
      if (curArena?.id === 'arena-3' && typeof getRiverbankGroundY === 'function') {
        this.x = nextX;
        this.y = getRiverbankGroundY(this.x);
      } else if (Array.isArray(ARENA_PLATFORMS)) {
        for (let pi = 0; pi < ARENA_PLATFORMS.length; pi++) {
          const plat = ARENA_PLATFORMS[pi];
          if (!plat || plat.intact === false || (!plat.isClosedPolygon && !plat.isSlope && !Array.isArray(plat.surfacePoints))) continue;
          if (nextX >= plat.x && nextX <= plat.x + (plat.w || 0)) {
            const info = getPlatformSurfaceInfo(plat, nextX, groundY);
            if (info && typeof info.surfaceY === 'number' && Number.isFinite(info.surfaceY) && Math.abs(info.surfaceY - this.y) < 16) {
              if (plat.isClosedPolygon && Number.isFinite(info.nx) && Number.isFinite(info.ny) && !isWalkableFireNormal(info.nx, info.ny)) {
                // Koniec chodzonego luku (przejscie w pionowa scianke) -> kropla grawitacyjna zamiast klejenia do sciany!
                const childLife = Math.floor(this.life - 18);
                if (childLife > 18 && (this.generation || 0) < 2) {
                  spawnFireEdgeDrip(
                    nextX + slideDir * 3.0,
                    info.surfaceY + 2.0,
                    slideDir * (0.6 + Math.random() * 0.5),
                    0.95,
                    this.shooter,
                    this.team,
                    this.intensity * 0.65,
                    childLife,
                    (this.generation || 0) + 1
                  );
                }
                break;
              }
              this.x = nextX;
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

    const fireLeft = Math.min(this.spanLeft, this.x - this.width * 0.52);
    const fireRight = Math.max(this.spanRight, this.x + this.width * 0.52);
    const fireTop = this.y - Math.min(28, Math.max(12, (this.ceilingClearance || 28) - 2));
    const fireBottom = this.y + 4;
    const losOriginX = this.x;
    const losOriginY = this.y - 6;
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
    if (typeof drawSingleSurfaceFire === 'function') {
      drawSingleSurfaceFire(ctx, this);
    } else if (typeof renderFireCluster === 'function') {
      renderFireCluster(ctx, { fires: [this], nx: this.nx, surfaceAngle: this.surfaceAngle });
    }
  }
}

/**
 * Spawnowanie rozlanego ognia na powierzchni (wylacznie na gornych/poziomych lub lagodnie
 * nachylonych powierzchniach; pionowe scianki i krawedzie zamieniaja nadmiar w grawitacyjne krople).
 */
export function spawnSurfaceFire(x, y, nx, ny, shooter, team, customWidth = null, customLife = null, customIntensity = null, options = null) {
  if (!Number.isFinite(x) || !Number.isFinite(y)) return null;
  const allowRefresh = !(options && options.allowRefresh === false);
  const generation = (options && typeof options.generation === 'number' && Number.isFinite(options.generation)) ? options.generation : 0;

  // Twarde odrzucenie pionowych scianek oraz sufitow: paliwo spada grawitacyjnie z puli kropel
  if (!isWalkableFireNormal(nx, ny)) {
    const dripLife = (typeof customLife === 'number' && Number.isFinite(customLife))
      ? Math.floor(customLife - 16)
      : 120;
    if ((allowRefresh || dripLife > 20) && generation < 2) {
      const safeNx = Number.isFinite(nx) ? nx : 0;
      const safeNy = Number.isFinite(ny) ? ny : 0;
      spawnFireEdgeDrip(
        x + safeNx * 3.0,
        y + (safeNy > 0.4 ? 3.0 : 1.0),
        safeNx * (0.45 + Math.random() * 0.55) + (Math.random() - 0.5) * 0.5,
        0.85 + Math.random() * 0.75,
        shooter,
        team,
        Math.min(1.1, Math.max(0.45, (customIntensity || 0.75) * 0.75)),
        dripLife,
        generation + 1
      );
    }
    return null;
  }

  const curArena = typeof getActiveArena === 'function' ? getActiveArena() : null;
  const plats = (options && Array.isArray(options.platforms)) ? options.platforms : ARENA_PLATFORMS;
  const obsList = (options && Array.isArray(options.customObs)) ? options.customObs : obstacles;
  const groundY = (options && Number.isFinite(options.groundY))
    ? options.groundY
    : ((typeof curArena?.groundY === 'number') ? curArena.groundY : 1200);

  let desiredWidth = (typeof customWidth === 'number' && Number.isFinite(customWidth) && customWidth > 0)
    ? customWidth
    : (34 + Math.random() * 10);

  const span = computePlatformHorizontalSpan(
    x,
    y,
    desiredWidth * 0.5,
    groundY,
    plats,
    curArena?.id || null,
    getPlatformSurfaceY,
    getRiverbankGroundY,
    _spanScratch
  );

  let fireX = x;
  let spanLeft = x - desiredWidth * 0.5;
  let spanRight = x + desiredWidth * 0.5;
  let platformId = null;

  if (span.valid) {
    spanLeft = span.leftX;
    spanRight = span.rightX;
    platformId = span.platformId;
    const clampedW = Math.max(8, spanRight - spanLeft);
    desiredWidth = Math.min(desiredWidth, clampedW);
    fireX = Math.max(spanLeft + 2, Math.min(spanRight - 2, x));

    // Kapanie nadmiaru paliwa z krawedzi platformy / rury
    const dripLife = (typeof customLife === 'number' && Number.isFinite(customLife))
      ? Math.floor(customLife - 20)
      : 130;
    if (generation < 2 && dripLife > 20) {
      if (span.clippedLeft) {
        spawnFireEdgeDrip(
          spanLeft - 3.0,
          span.edgeLeftY + 2.0,
          -0.65 - Math.random() * 0.65,
          0.85,
          shooter,
          team,
          0.65,
          dripLife,
          generation + 1
        );
      }
      if (span.clippedRight) {
        spawnFireEdgeDrip(
          spanRight + 3.0,
          span.edgeRightY + 2.0,
          0.65 + Math.random() * 0.65,
          0.85,
          shooter,
          team,
          0.65,
          dripLife,
          generation + 1
        );
      }
    }
  }

  while (activeSurfaceFires.length >= 65) {
    activeSurfaceFires.shift();
  }

  for (let i = 0; i < activeSurfaceFires.length; i++) {
    const existing = activeSurfaceFires[i];
    if (existing.dead) continue;
    if (platformId && existing.platformId && existing.platformId !== platformId) continue;

    const distSq = (existing.x - fireX) * (existing.x - fireX) + (existing.y - y) * (existing.y - y);
    if (distSq < 18 * 18 && (!shooter || existing.shooter === shooter)) {
      if (!allowRefresh) {
        return existing;
      }
      existing.life = Math.min(existing.maxLife, existing.life + 45);
      existing.width = Math.min(64, existing.width + 4);
      if (span.valid) {
        existing.spanLeft = Math.max(spanLeft, Math.min(existing.spanLeft, fireX - existing.width * 0.5));
        existing.spanRight = Math.min(spanRight, Math.max(existing.spanRight, fireX + existing.width * 0.5));
      }
      if (typeof customIntensity === 'number' && Number.isFinite(customIntensity)) {
        existing.intensity = Math.min(1.6, Math.max(existing.intensity, customIntensity + 0.15));
      }
      return existing;
    }
  }

  const ceilingClearance = measureCeilingClearance(fireX, y, groundY, plats, obsList, checkRayObstacleCollision, FIRE_MAX_CEILING_PROBE);
  const fire = new SurfaceFire(fireX, y, nx, ny, shooter, team, desiredWidth, customLife, customIntensity, {
    generation,
    spanLeft,
    spanRight,
    platformId,
    ceilingClearance,
    platforms: plats,
    customObs: obsList,
    groundY
  });
  activeSurfaceFires.push(fire);

  // Krotki wyrzut 1-2 iskier przy zaplonie (flare-in)
  emitFireEmber(fireX, y - 6, (Math.random() - 0.5) * 1.4, -1.4 - Math.random() * 1.2, fire.ceilingY, 1);

  return fire;
}
