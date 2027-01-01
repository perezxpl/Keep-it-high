// =============================================================================
// WEAPONS/FLAMETHROWER/STREAM.JS - Strumień ognia w locie i główna pętla update
// =============================================================================

import { checkRayObstacleCollision, obstacles, ARENA_PLATFORMS, getPlatformSurfaceInfo } from '../../obstacles.js';
import { intersectSegmentWithClosedPolygon, resolveCircleVsClosedPolygon } from '../../obstacles/polygonCollision.js';
import {
  isWalkableFireNormal,
  spawnFireEdgeDrip,
  applyFireWake,
  updateFireVisualPools
} from '../../hazards/fireVisuals.js';
import { computeMuzzleOcclusion } from '../muzzleOcclusion.js';
const _flameOcclusion = { blocked: false, pullback: 0, tuckAngle: 0, safeX: 0, safeY: 0, hitX: 0, hitY: 0, nx: 0, ny: 0, hitDist: 0, barrelLen: 0, originX: 0, originY: 0 };
import { spawnBloodSpurt } from '../../world.js';
import { isDeathmatchFFA, deathmatchState, deathmatchConfig } from '../../deathmatch/index.js';
import { getActiveArena } from '../../arenas/index.js';
import { isAboveArena4TopEdge } from '../../arenas/arena4/layout.js';
import { GROUND_Y, isGroundAt } from '../../world/state.js';

const _streamPolyHit = { hit: false, t: 0, x: 0, y: 0, hitX: 0, hitY: 0, nx: 0, ny: 0, edgeIndex: -1, walkable: false };
import { getRiverbankGroundY } from '../../arenas/arena3/state.js';
import {
  FLAME_CELL_SIZE,
  FLAME_ROW_STREAM,
  getFlameSpritesheet,
  activeFlameStreams,
  activeSurfaceFires,
  activeImpactSplashes,
  activeFuelGlobs,
  getSegmentAABBHitT
} from './state.js';
import {
  igniteCombatant,
  handleZombieFireDeath,
  handleFireDeath,
  updateBurningCombatants
} from './burn.js';
import {
  spawnBurningFuelGlob,
  spawnImpactSplash,
  spawnSurfaceFire
} from './surfaceFire.js';

/**
 * Klasa pojedynczej cząstki strumienia ognia (Flying Flame Particle)
 */
export class FlameParticle {
  constructor(shooter, startX, startY, angle, speed, weapon = null, options = {}) {
    this.shooter = shooter;
    this.shooterId = shooter ? (shooter.id || (shooter.isBot ? `bot_${shooter.botIndex}` : 'player')) : 'p_default';
    this.team = shooter?.team || (shooter?.isBot ? 'BOT' : (shooter?.isRemote ? 'P2' : 'P1'));
    this.x = startX;
    this.y = startY;
    this.prevX = startX;
    this.prevY = startY;
    this.angle = angle;
    this.baseSpeed = speed || 19.5;
    this.vx = Math.cos(angle) * this.baseSpeed + (shooter?.vx || 0) * 0.16;
    this.vy = Math.sin(angle) * this.baseSpeed + (shooter?.vy || 0) * 0.16;

    this.isSpine = options.isSpine ?? false;

    this.curlSpeed = (Math.random() - 0.5) * 0.055;
    this.rotOffset = (Math.random() - 0.5) * 0.22;
    this.rot = this.angle + this.rotOffset;
    this.turbulenceSeed = Math.random() * 100;

    if (this.isSpine) {
      this.life = 34 + Math.floor(Math.random() * 4);
      this.startRadius = 4.5;
      this.drag = 0.965;
    } else {
      this.life = 30 + Math.floor(Math.random() * 6);
      this.startRadius = 5.5;
      this.drag = 0.958;
    }

    this.radius = this.startRadius;
    this.maxLife = this.life;
    this.damage = weapon?.damage || 4;
    this.dead = false;
    this.hitCombatants = new Set();
    this.hitBarrels = new Set();
  }

  update(groundY, platforms, customObs, combatants, ball) {
    if (this.dead) return false;

    this.prevX = this.x;
    this.prevY = this.y;

    this.life--;
    if (this.life <= 0) {
      this.dead = true;
      return false;
    }

    const progress = 1.0 - (this.life / this.maxLife);

    // 1. Fizyka lotu: gwałtowny wyrzut z wyhamowaniem i unoszeniem termicznym
    this.vx *= this.drag;
    this.vy *= this.drag;

    if (progress < 0.55) {
      this.vy += 0.05;
    } else {
      this.vy -= 0.065;
      this.vx += Math.sin(this.life * 0.35 + this.turbulenceSeed) * 0.10;
    }

    this.x += this.vx;
    this.y += this.vy;
    this.angle = Math.atan2(this.vy, this.vx);

    this.rotOffset += this.curlSpeed * progress;
    this.rot = this.angle + this.rotOffset;

    this.radius = this.startRadius + Math.pow(progress, 0.9) * (this.isSpine ? 18 : 23);

    const obs = customObs || obstacles;
    let mapHit = checkRayObstacleCollision(this.prevX, this.prevY, this.x, this.y, groundY, obs, null);

    // Jesli przekazano dedykowana liste platform (inna niz globalna ARENA_PLATFORMS), sprawdz zamkniete wielokaty bezposrednio
    if (Array.isArray(platforms) && platforms !== ARENA_PLATFORMS) {
      for (let pi = 0; pi < platforms.length; pi++) {
        const plat = platforms[pi];
        if (!plat || plat.intact === false || plat.destroyed || plat.solid === false || plat.ignoreProjectiles || plat.passThroughBullets || plat.isVine) continue;
        if (plat.isClosedPolygon || (Array.isArray(plat.polygon) && plat.polygon.length >= 3)) {
          if (Array.isArray(plat.polygon) && plat.polygon.length >= 3) {
            const ph = intersectSegmentWithClosedPolygon(this.prevX, this.prevY, this.x, this.y, plat.polygon, plat._polyBounds || null, _streamPolyHit)
              || resolveCircleVsClosedPolygon(this.x, this.y, Math.min(5, this.radius * 0.4), plat.polygon, plat._polyBounds || null, _streamPolyHit);
            if (ph) {
              const candT = (typeof ph.t === 'number') ? ph.t : 0.5;
              if (!mapHit || candT < mapHit.t) {
                mapHit = {
                  hit: true,
                  t: candT,
                  x: ph.hitX,
                  y: ph.hitY,
                  nx: ph.nx,
                  ny: ph.ny,
                  source: plat.id || 'polygon'
                };
              }
            }
          }
          continue;
        }
      }
    }

    const activeArena = (typeof getActiveArena === 'function') ? getActiveArena() : null;
    if (!mapHit && activeArena && typeof activeArena.onBulletHit === 'function') {
      const dummyHit = {
        x: this.x,
        y: this.y,
        prevX: this.prevX,
        prevY: this.prevY,
        vx: this.vx,
        vy: this.vy,
        damage: this.damage,
        shooter: this.shooter,
        isFire: true
      };
      if (activeArena.onBulletHit(dummyHit)) {
        mapHit = {
          hit: true,
          t: 0.5,
          x: this.x,
          y: this.y,
          nx: -Math.sign(this.vx || 1),
          ny: 0
        };
      }
    }

    const maxT = mapHit ? mapHit.t : 1.0;

    // 2A. Kolizja strumienia ognia z beczkami
    const hazBarrels = (typeof window !== 'undefined' && Array.isArray(window.hazardsBarrels)) ? window.hazardsBarrels : null;
    if (hazBarrels && hazBarrels.length > 0) {
      const rPad = Math.min(7, this.radius * 0.35);
      for (let bi = 0; bi < hazBarrels.length; bi++) {
        const bar = hazBarrels[bi];
        if (!bar || bar.isDead || this.hitBarrels.has(bar)) continue;
        const barT = getSegmentAABBHitT(this.prevX, this.prevY, this.x, this.y, bar.x - rPad, bar.y - rPad, bar.x + bar.w + rPad, bar.y + bar.h + rPad);
        if (barT !== null && barT <= maxT) {
          this.hitBarrels.add(bar);
          const hitX = this.prevX + (this.x - this.prevX) * barT;
          const hitY = this.prevY + (this.y - this.prevY) * barT;
          if (typeof window.damageBarrel === 'function') {
            window.damageBarrel(bar, Math.max(3, Math.round(this.damage * 0.9)), this.shooter, this.vx * 0.15, this.vy * 0.15);
          }
          if (typeof window.igniteBarrel === 'function') {
            window.igniteBarrel(bar, this.shooter, 2.2);
          }
          spawnImpactSplash(hitX, hitY, -Math.sign(this.vx || 1), -0.4);
          this.life -= 10;
        }
      }
    }

    // 2. Kolizje z postaciami (Gracze, boty i zombie)
    const targets = Array.isArray(combatants) ? combatants : [];
    const isFFA = (typeof isDeathmatchFFA === 'function' ? isDeathmatchFFA() : false) ||
      (deathmatchState && deathmatchState.mode === 'FFA') ||
      (deathmatchConfig && deathmatchConfig.mode === 'FFA');

    for (const ch of targets) {
      if (!ch || ch === this.shooter) continue;
      const isLyingZombie = !!(ch.isZombie && ch.isDead && ch.hasHead && !ch.decapitated);
      if (ch.isZombie) {
        if (ch.isDead && !isLyingZombie) continue;
      } else {
        if (ch.isDead) continue;
        if (ch.isBot && !ch.active) continue;
      }
      if (!isFFA && !ch.isZombie && this.shooter && this.shooter.team && ch.team && this.shooter.team === ch.team) continue;
      if (!ch.isZombie && ch.spawnProtectionTimer && ch.spawnProtectionTimer > 0) continue;
      if (this.hitCombatants.has(ch)) continue;

      const hitW = ch.w || 24;
      const hitH = ch.h || 70;
      let chLeft = ch.x;
      let chRight = ch.x + hitW;
      let chTop = ch.y - 20;
      let chBottom = ch.y + hitH;

      if (ch.isProne || ch.staggerTimer > 0 || isLyingZombie || (ch.isZombie && ch.isCrawling)) {
        chTop = ch.y + hitH - (ch.isCrawling ? 20 : 24);
        chBottom = ch.y + hitH + 2;
        chLeft = ch.x - (ch.facing === 1 ? 14 : 38);
        chRight = ch.x + hitW + (ch.facing === 1 ? 38 : 14);
      } else if (ch.isZombie && ch.riseTimer > 0) {
        chTop = ch.y + hitH - 52;
        chBottom = ch.y + hitH;
      } else if (ch.isCrouching) {
        chTop = ch.y + 12;
      }

      const hitT = getSegmentAABBHitT(this.prevX, this.prevY, this.x, this.y, chLeft, chTop, chRight, chBottom);
      if (hitT !== null && hitT <= maxT) {
        const losHit = checkRayObstacleCollision(this.prevX, this.prevY, ch.x + hitW * 0.5, ch.y + hitH * 0.45, groundY, obs, null);
        if (losHit && losHit.t < 0.92) {
          continue;
        }

        this.hitCombatants.add(ch);

        if (isLyingZombie) {
          ch.downedHp = (ch.downedHp !== undefined ? ch.downedHp : 60) - this.damage * 1.5;
          igniteCombatant(ch, this.shooter, 120, {
            intensity: 0.38,
            additiveIntensity: 0.14,
            additiveDuration: 26,
            maxDuration: 265,
            maxIntensity: 1.0
          });
          if (ch.downedHp <= 0) {
            handleZombieFireDeath(ch, this.shooter, groundY, true);
          }
        } else {
          ch.hp = Math.max(0, (ch.hp !== undefined ? ch.hp : 100) - this.damage);
          ch.lastAttacker = this.shooter;
          ch.lastAttackerTimer = 240;

          igniteCombatant(ch, this.shooter, 120, {
            intensity: 0.36,
            additiveIntensity: 0.14,
            additiveDuration: 26,
            maxDuration: 265,
            maxIntensity: 1.0
          });

          ch.vx += this.vx * 0.035;

          if (Math.random() < 0.35) {
            spawnBloodSpurt(ch.x + hitW * 0.5, ch.y + hitH * 0.4, this.vx * 0.2, -1.2, 4, 0.7);
          }

          if (ch.hp <= 0) {
            if (ch.isZombie) {
              handleZombieFireDeath(ch, this.shooter, groundY, false);
            } else if (!ch.isDead && !ch.isAcidDying) {
              handleFireDeath(ch, this.shooter, groundY);
            }
          }
        }

        this.life -= 8;
      }
    }

    // 4. Uderzenie w powierzchnię (Ziemia, platformy, przeszkody solidne)
    if (mapHit) {
      this.x = mapHit.x;
      this.y = mapHit.y;
      this.dead = true;

      if (mapHit.source === 'acid_pool') {
        return false;
      }

      const hNx = mapHit.nx || 0;
      const hNy = mapHit.ny !== undefined ? mapHit.ny : -1;
      const customW = 26 + Math.random() * 12;
      const customLife = 180 + Math.floor(Math.random() * 70);
      const customIntensity = 0.65 + Math.random() * 0.55;

      if (isWalkableFireNormal(hNx, hNy)) {
        spawnSurfaceFire(mapHit.x, mapHit.y, hNx, hNy, this.shooter, this.team, customW, customLife, customIntensity, {
          platforms: Array.isArray(platforms) ? platforms : ARENA_PLATFORMS,
          customObs: obs,
          groundY
        });
      } else {
        // Pionowa sciana lub sufit: kropla grawitacyjna z puli zamiast pionowego paska ognia
        spawnFireEdgeDrip(
          mapHit.x + hNx * 3.0,
          mapHit.y + (hNy > 0.4 ? 3.0 : 1.0),
          hNx * (0.55 + Math.random() * 0.55),
          0.9 + Math.random() * 0.8,
          this.shooter,
          this.team,
          0.65 + Math.random() * 0.4,
          customLife - 20,
          1
        );
      }
      spawnImpactSplash(mapHit.x, mapHit.y, hNx, hNy);
      return false;
    }

    // Uderzenie w podłoże terenu (wyłącznie na arenach posiadających płaski grunt lub rzekę A3)
    let effectiveGroundY = groundY;
    let groundNx = 0;
    let groundNy = -1;

    const curArena = (typeof getActiveArena === 'function') ? getActiveArena() : null;
    const isA1 = (curArena?.id === 'arena-1');
    const isA2 = (curArena?.id === 'arena-2');
    const isA3 = (curArena?.id === 'arena-3');

    if (isA1) {
      if (this.y >= (curArena?.abyssDeathY ?? 3960)) {
        this.dead = true;
        return false;
      }
      return true;
    }
    if (isA2) {
      const acidY = (typeof curArena?.acidSurge?.currentY === 'number')
        ? curArena.acidSurge.currentY
        : (curArena?.hazardZoneY ?? 2600);
      if (this.y >= acidY) {
        this.dead = true;
        return false;
      }
      return true;
    }
    if (isA3 && typeof getRiverbankGroundY === 'function') {
      const terrY = getRiverbankGroundY(this.x);
      const inRiverZone = (this.x >= 1650 && this.x <= 2750);
      const inWater = (inRiverZone && this.y >= 1305) || (!inRiverZone && terrY >= 1345 && this.y >= 1345);
      if (inWater) {
        this.dead = true;
        return false;
      }
      effectiveGroundY = terrY;
      const slope = (getRiverbankGroundY(this.x + 4) - getRiverbankGroundY(this.x - 4)) / 8;
      const sLen = Math.hypot(slope, 1);
      groundNx = slope / sLen;
      groundNy = -1 / sLen;
    }

    const hasGround = isA3 || (typeof isGroundAt === 'function' ? isGroundAt(this.x) : true);
    if (hasGround && this.y >= effectiveGroundY - 4) {
      this.y = effectiveGroundY - 1;
      this.dead = true;
      const customW = 28 + Math.random() * 12;
      const customLife = 180 + Math.floor(Math.random() * 70);
      const customIntensity = 0.70 + Math.random() * 0.50;
      spawnSurfaceFire(this.x, effectiveGroundY, groundNx, groundNy, this.shooter, this.team, customW, customLife, customIntensity);
      spawnImpactSplash(this.x, effectiveGroundY, groundNx, groundNy);
      return false;
    }

    return true;
  }

  draw(ctx) {
    if (this.dead || !ctx) return;
    const sheet = getFlameSpritesheet();
    const progress = Math.max(0, Math.min(1.0, 1.0 - (this.life / this.maxLife)));
    const frameIdx = Math.min(7, Math.floor(progress * 8));

    ctx.save();
    ctx.translate(this.x, this.y);
    ctx.rotate(this.rot);

    const drawSize = this.radius * 2.0;
    const endAlpha = Math.pow(this.life / this.maxLife, 0.65);

    if (sheet && sheet.complete && sheet.naturalWidth > 0) {
      const sx = frameIdx * FLAME_CELL_SIZE;
      const sy = FLAME_ROW_STREAM * FLAME_CELL_SIZE;
      ctx.globalAlpha = Math.min(0.95, endAlpha * 1.05);
      ctx.drawImage(sheet, sx, sy, FLAME_CELL_SIZE, FLAME_CELL_SIZE, -drawSize * 0.5, -drawSize * 0.5, drawSize, drawSize);
    } else {
      ctx.globalAlpha = Math.min(0.95, endAlpha);
      ctx.fillStyle = progress > 0.70 ? '#78350f' : (progress > 0.45 ? '#dc2626' : (progress > 0.25 ? '#ea580c' : '#f97316'));
      ctx.beginPath();
      ctx.arc(0, 0, this.radius, 0, Math.PI * 2);
      ctx.fill();

      if (progress < 0.35) {
        ctx.fillStyle = '#fef08a';
        ctx.beginPath();
        ctx.arc(0, 0, this.radius * 0.5, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.restore();
  }
}

/**
 * Wystrzelenie strumienia płomieni z miotacza ognia
 */
export function spawnFlamethrowerStream(shooter, muzzleX, muzzleY, theta, weapon) {
  if (!shooter) return;
  if (shooter.isBot && isAboveArena4TopEdge(shooter, getActiveArena()?.id || '')) return;

  while (activeFlameStreams.length > 90) {
    activeFlameStreams.shift();
  }

  const effectiveGroundY = (typeof shooter.groundY === 'number' && shooter.groundY > 0)
    ? shooter.groundY
    : (typeof GROUND_Y === 'number' && GROUND_Y > 0 ? GROUND_Y : 500);

  const chestX = shooter.x + (shooter.w || 24) * 0.5;
  const chestY = shooter.y + (shooter.h || 70) * 0.35;
  computeMuzzleOcclusion(shooter, chestX, chestY, muzzleX, muzzleY, theta, _flameOcclusion, obstacles);
  if (_flameOcclusion.blocked) {
    shooter._lastFlameMuzzle = { x: _flameOcclusion.safeX, y: _flameOcclusion.safeY, timer: 6 };
    spawnSurfaceFire(_flameOcclusion.hitX, _flameOcclusion.hitY, _flameOcclusion.nx || 0, _flameOcclusion.ny || -1, shooter, shooter.team);
    spawnImpactSplash(_flameOcclusion.hitX, _flameOcclusion.hitY, _flameOcclusion.nx || 0, _flameOcclusion.ny || -1);
    return;
  }

  shooter._lastFlameMuzzle = { x: muzzleX, y: muzzleY, timer: 6 };

  const spread = weapon?.spread || 0.055;
  const baseSpd = weapon?.bulletSpeed || 19.5;

  const spineAngle = theta + (Math.random() - 0.5) * (spread * 0.35);
  const spineSpd = baseSpd * (0.97 + Math.random() * 0.08);
  const pSpine = new FlameParticle(shooter, muzzleX, muzzleY, spineAngle, spineSpd, weapon, { isSpine: true });
  activeFlameStreams.push(pSpine);

  const billowAngle = theta + (Math.random() - 0.5) * (spread * 1.15);
  const billowSpd = baseSpd * (0.88 + Math.random() * 0.16);
  const pBillow = new FlameParticle(shooter, muzzleX, muzzleY, billowAngle, billowSpd, weapon, { isSpine: false });
  activeFlameStreams.push(pBillow);
}

function _onDripIgniteSurface(hx, hy, nx, ny, drip) {
  const fireW = 16 + drip.fuel * 18;
  const fireLife = Math.min(150, Math.floor(drip.inheritedLife));
  const fireIntensity = 0.55 + drip.fuel * 0.50;
  if (fireLife > 16) {
    spawnSurfaceFire(hx, hy, nx, ny, drip.shooter, drip.team, fireW, fireLife, fireIntensity, {
      allowRefresh: false,
      generation: drip.generation
    });
  }
}

/**
 * Główna pętla aktualizacji strumienia ognia i rozlanego ognia
 */
export function updateFlamethrower(groundY, platforms, customObs, combatants, ball) {
  for (let i = activeFlameStreams.length - 1; i >= 0; i--) {
    const p = activeFlameStreams[i];
    const alive = p.update(groundY, platforms, customObs, combatants, ball);
    if (!alive || p.dead) {
      activeFlameStreams.splice(i, 1);
    }
  }

  for (let i = activeImpactSplashes.length - 1; i >= 0; i--) {
    const splash = activeImpactSplashes[i];
    const alive = splash.update();
    if (!alive || splash.dead) {
      activeImpactSplashes.splice(i, 1);
    }
  }

  for (let i = activeFuelGlobs.length - 1; i >= 0; i--) {
    const glob = activeFuelGlobs[i];
    const alive = glob.update(groundY, platforms, customObs);
    if (!alive || glob.dead) {
      activeFuelGlobs.splice(i, 1);
    }
  }

  // Podmuch od przebiegajacych postaci, jetpacka/turbo oraz pobliskich eksplozji
  applyFireWake(activeSurfaceFires, combatants);

  for (let i = activeSurfaceFires.length - 1; i >= 0; i--) {
    const fire = activeSurfaceFires[i];
    const alive = fire.update(combatants, ball, groundY, customObs, platforms);
    if (!alive || fire.dead) {
      activeSurfaceFires.splice(i, 1);
    }
  }

  // Aktualizacja prealokowanych pul (krople grawitacyjne, dym, iskry, spalenizna)
  const curArena = (typeof getActiveArena === 'function') ? getActiveArena() : null;
  const activePlats = Array.isArray(platforms) ? platforms : ARENA_PLATFORMS;
  const obsList = customObs || obstacles;
  updateFireVisualPools(
    groundY,
    activePlats,
    obsList,
    curArena,
    checkRayObstacleCollision,
    intersectSegmentWithClosedPolygon,
    resolveCircleVsClosedPolygon,
    getPlatformSurfaceInfo,
    getRiverbankGroundY,
    _onDripIgniteSurface
  );

  const targets = Array.isArray(combatants) ? combatants : [];
  for (const ch of targets) {
    if (ch && ch._lastFlameMuzzle && ch._lastFlameMuzzle.timer > 0) {
      ch._lastFlameMuzzle.timer--;
    }
  }
  if (typeof window !== 'undefined' && window.player && window.player._lastFlameMuzzle && window.player._lastFlameMuzzle.timer > 0) {
    window.player._lastFlameMuzzle.timer--;
  }

  updateBurningCombatants(targets, groundY);
}
