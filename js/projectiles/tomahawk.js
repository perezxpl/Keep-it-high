// =========================================================================
// PROJECTILES/TOMAHAWK.JS - RZUCONY TOPOREK TOMAHAWK, TRAFIENIA I PODNOSZENIE
// =========================================================================

import { CONFIG, ARENA_LEFT, ARENA_RIGHT } from '../config.js';
import { getActiveArena } from '../arenas/index.js';
import { applyHitReaction } from '../player/feedback.js';
import {
  triggerScreenShake,
  triggerHitstop,
  spawnBloodSpurt,
  spawnBloodFountain,
  spawnBloodDrip,
  spawnHeadGib,
  spawnLimbGib,
  spawnDroppedWeapon,
  spawnKnockedHelmet
} from '../world.js';
import { drawWeaponBloodOverlay } from '../weapons/renderer.js';
import { DEFAULT_VISUALS } from '../player/hair.js';
import { ARENA_PLATFORMS, activeArenaId, getPlatformSurfaceY } from '../obstacles.js';
import { intersectSegmentWithClosedPolygon } from '../obstacles/polygonCollision.js';
const _tomahawkSegHit = { hit: false, t: 0, x: 0, y: 0, hitX: 0, hitY: 0, nx: 0, ny: 0, edgeIndex: -1, walkable: false };
import { isDeathmatchFFA } from '../deathmatch/index.js';
import { getRiverbankGroundY } from '../arenas/arena3/state.js';
import { isEnforcerPoiseActive } from '../classes/enforcer.js';
import { resolveTorsoVestImpact } from '../weapons/armorBallistics.js';
import { spawnRicochetSparks } from '../particles.js';
import { triggerCombatFeedBanner } from '../ui/combatFeed.js';
import { activeProjectiles, getAxeSprite } from './state.js';
import { clampThrowOrigin } from '../weapons/muzzleOcclusion.js';
const _tomahawkSpawnOcc = { x: 0, y: 0, blocked: false };

/**
 * Rzucony Toporek Tomahawk (Thrown Ballistic Tomahawk)
 */
export class ThrownTomahawk {
  constructor(shooter, targetX, targetY, customPower = 1.0, spawnOriginX = null, spawnOriginY = null) {
    this.id = 'tomahawk_' + Date.now() + '_' + Math.floor(Math.random() * 1000);
    this.type = 'TOMAHAWK';
    this.shooter = shooter;
    this.team = shooter?.team || (shooter?.isBot ? 'BOT' : (shooter?.isRemote ? 'P2' : 'P1'));

    const defStartX = shooter ? (shooter.x + (shooter.w || 24) * 0.5 + (shooter.facing || 1) * 16) : targetX;
    const defStartY = shooter ? (shooter.y + (shooter.h || 70) * 0.40) : targetY;
    let startX = (typeof spawnOriginX === 'number' && !isNaN(spawnOriginX)) ? spawnOriginX : defStartX;
    let startY = (typeof spawnOriginY === 'number' && !isNaN(spawnOriginY)) ? spawnOriginY : defStartY;
    if (shooter && typeof shooter.x === 'number' && typeof shooter.y === 'number') {
      clampThrowOrigin(shooter, shooter.x + (shooter.w || 24) * 0.5, shooter.y + (shooter.h || 70) * 0.38, startX, startY, _tomahawkSpawnOcc);
      startX = _tomahawkSpawnOcc.x;
      startY = _tomahawkSpawnOcc.y;
    }

    this.x = startX;
    this.y = startY;
    this.prevX = startX;
    this.prevY = startY;

    const dx = targetX - startX;
    const dy = targetY - startY;
    const angle = Math.atan2(dy, dx);

    const speedMult = (typeof customPower === 'number' && customPower > 0) ? Math.max(0.4, Math.min(1.8, customPower)) : 1.0;
    const initialSpeed = 19.5 * speedMult;

    this.vx = Math.cos(angle) * initialSpeed + (shooter ? (shooter.vx || 0) * 0.35 : 0);
    this.vy = Math.sin(angle) * initialSpeed + (shooter ? (shooter.vy || 0) * 0.25 : 0) - 2.4;

    this.radius = 12;
    this.rot = angle;
    const throwDir = shooter?.facing || (this.vx >= 0 ? 1 : -1);
    this.vRot = throwDir * 0.42;

    this.state = 'FLYING';
    this.damage = 65;
    this.stuckPlatform = null;
    this.stuckOffsetX = 0;
    this.stickAngle = 0;
    this.pickupRadius = 42;
    this.hitCombatants = new Set();
    this.groundTimer = 0;
    this.bloodTimer = (shooter && shooter.meleeBloodTimer > 0) ? shooter.meleeBloodTimer : 0;

    if (shooter) {
      shooter.axeThrown = true;
    }
  }

  update(groundY, platforms, customObs, combatants, ball) {
    if (this.bloodTimer > 0) {
      this.bloodTimer--;
      const interval = (this.bloodTimer > 320) ? 80 : 150;
      if (this.bloodTimer % interval === 0 && Math.random() < 0.4) {
        spawnBloodDrip(this.x, this.y, (this.vx || 0) * 0.2, (this.vy || 0) * 0.2 + 0.8, 1);
      }
    }

    if (this.state === 'FLYING') {
      this.prevX = this.x;
      this.prevY = this.y;

      const grav = (CONFIG.GRAVITY || 0.38) * 0.82;
      this.vy += grav;

      this.x += this.vx;
      this.y += this.vy;
      this.rot += this.vRot;

      const curArena = getActiveArena?.();
      const isA3 = (curArena?.id === 'arena-3' || activeArenaId === 'ARENA_3' || activeArenaId === 'arena-3' || activeArenaId === 'ARENA_FOUNDRY');
      const arenaLeft = (typeof curArena?.bounds?.minX === 'number') ? curArena.bounds.minX : ARENA_LEFT;
      const arenaRight = isA3 ? 4400 : ((typeof curArena?.width === 'number') ? curArena.width : ((typeof curArena?.bounds?.maxX === 'number') ? curArena.bounds.maxX : ARENA_RIGHT));

      // 1. Odbicia / ograniczenia na scianach bocznych areny
      if (this.x - this.radius <= arenaLeft) {
        this.x = arenaLeft + this.radius;
        this.vx = -this.vx * 0.35;
        this.vRot = -this.vRot * 0.6;
        spawnRicochetSparks(this.x, this.y, 1, 0, 4);
      } else if (this.x + this.radius >= arenaRight) {
        this.x = arenaRight - this.radius;
        this.vx = -this.vx * 0.35;
        this.vRot = -this.vRot * 0.6;
        spawnRicochetSparks(this.x, this.y, -1, 0, 4);
      }

      // 2. Trafienie w przeciwnikow (Combatants Hit / Decapitation / Cleave)
      if (Array.isArray(combatants)) {
        const isNetConnected = (typeof window !== 'undefined') && Boolean(window.isNetworkActive?.() || window.wsState?.connected || window.networkState?.isConnected);
        const isNetHost = (typeof window !== 'undefined' && typeof window.isMatchHost === 'function')
          ? window.isMatchHost()
          : Boolean(typeof window !== 'undefined' && window.networkState?.isHost);
        for (const ch of combatants) {
          const isLyingZombie = !!(ch.isZombie && ch.isDead && ch.hasHead && !ch.decapitated);
          if (!ch || ch === this.shooter || (ch.isDead && !isLyingZombie) || this.hitCombatants.has(ch)) continue;
          if (ch.isBot && !ch.active && !isLyingZombie) continue;
          if (!isDeathmatchFFA() && !ch.isZombie && this.team && ch.team && this.team === ch.team) continue;
          if (isNetConnected && !ch.isZombie) {
            if (this.shooter && this.shooter.isRemote && !ch.isRemote) continue;
            if (!isNetHost && this.shooter && this.shooter.isBot && !ch.isRemote && !ch.isBot) continue;
          }

          let chLeft = ch.x;
          let chRight = ch.x + (ch.w || 24);
          let chTop = ch.y;
          let chBottom = ch.y + (ch.h || 70);

          if (ch.isProne || (ch.staggerTimer > 0) || isLyingZombie) {
            chTop = ch.y + (ch.h || 70) - 24;
            chBottom = ch.y + (ch.h || 70) + 4;
            chLeft = ch.x - (ch.facing === 1 ? 22 : 38);
            chRight = ch.x + (ch.w || 24) + (ch.facing === 1 ? 38 : 22);
          }

          if (this.x + this.radius >= chLeft && this.x - this.radius <= chRight &&
              this.y + this.radius >= chTop && this.y - this.radius <= chBottom) {
            this.hitCombatants.add(ch);

            if (ch.isZombie) {
              ch.spawnProtectionTimer = 0;
            }
            if ((!ch.isZombie && ch.spawnProtectionTimer && ch.spawnProtectionTimer > 0) || (this.shooter && this.shooter.spawnProtectionTimer && this.shooter.spawnProtectionTimer > 0)) {
              spawnRicochetSparks(this.x, this.y, Math.sign(this.vx || 1), -0.5, 6);
              this.vx = Math.sign(this.vx || 1) * 1.5;
              this.vy = -1.8;
              this.vRot = (this.vx >= 0 ? 1 : -1) * 0.15;
              break;
            }

            let isHeadshot = false;
            let isLegshot = false;
            let isTorsoShot = false;

            if (ch.isProne || (ch.staggerTimer > 0) || (ch.isZombie && ch.isDead)) {
              if (ch.facing === 1) {
                isHeadshot = (this.x >= ch.x + (ch.w || 24) * 0.55);
                isLegshot = (this.x <= ch.x - 2);
                isTorsoShot = !isHeadshot && !isLegshot;
              } else {
                isHeadshot = (this.x <= ch.x + (ch.w || 24) * 0.45);
                isLegshot = (this.x >= ch.x + (ch.w || 24) + 2);
                isTorsoShot = !isHeadshot && !isLegshot;
              }
            } else if (ch.isCrouching) {
              isHeadshot = (this.y <= ch.y + 24);
              isLegshot = (this.y >= ch.y + 44);
              isTorsoShot = !isHeadshot && !isLegshot;
            } else {
              isHeadshot = (this.y <= ch.y + 20);
              isLegshot = (this.y >= ch.y + 42);
              isTorsoShot = !isHeadshot && !isLegshot;
            }

            let totalDamage = 0;
            let helmetAbsorbed = false;

            if (isHeadshot) {
              const hasHelm = !!(ch.hasHelmet || ch.visuals?.hasHelmet);
              const hasImmunity = ((ch.headshotImmunityTimer || 0) > 0);

              if (hasImmunity) {
                totalDamage = 40;
                helmetAbsorbed = true;
                spawnRicochetSparks(this.x, this.y, Math.sign(this.vx || 1), -0.5, 6);
              } else if (hasHelm) {
                helmetAbsorbed = true;
                totalDamage = 45;

                ch.hasHelmet = false;
                if (ch.visuals) ch.visuals.hasHelmet = false;
                ch.helmetHits = 0;
                ch.headshotImmunityTimer = 25;

                spawnKnockedHelmet(this.x, this.y - 4, this.vx * 0.8, this.vy - 3.5, ch.facing, ch.visuals || ch.currentClass?.visuals);
                spawnRicochetSparks(this.x, this.y, Math.sign(this.vx || 1), -0.5, 12);
                triggerScreenShake(14);

                if (typeof window !== 'undefined' && typeof window.syncArmorDevButtons === 'function') {
                  window.syncArmorDevButtons();
                }
              } else {
                totalDamage = Math.max(250, (ch.hp !== undefined ? ch.hp : 100) + 100);
                triggerScreenShake(26);
                triggerHitstop(8);
              }
            } else if (isTorsoShot) {
              totalDamage = Math.round(this.damage * 1.15);
            } else {
              totalDamage = Math.round(this.damage * 0.65);
              ch.staggerTimer = Math.max(ch.staggerTimer || 0, 22);
              triggerScreenShake(12);
              triggerHitstop(4);
            }

            if (ch.currentClass?.id === 'ENFORCER' && isEnforcerPoiseActive(ch)) {
              totalDamage = Math.round(totalDamage * 0.82);
            }

            if (!isHeadshot) {
              const vestRes = resolveTorsoVestImpact({
                target: ch,
                totalDamage,
                isHeadshot,
                isTorsoShot,
                hitPtX: this.x,
                hitPtY: this.y,
                vx: this.vx * 0.6,
                vy: this.vy - 2.0
              });
              totalDamage = vestRes.totalDamage;
            }

            ch.hp = Math.max(0, (ch.hp !== undefined ? ch.hp : 100) - totalDamage);
            if (!ch.isDead && ch.hp > 0) applyHitReaction(ch, { damage: totalDamage, dirX: this.vx, isArmorHit: false, isHeadshot });
            ch.killer = this.shooter;
            ch.lastAttacker = this.shooter;
            ch.lastAttackerTimer = 240;

            if (ch.isZombie && ch.isDead && isLyingZombie) {
              if (isHeadshot) {
                ch.hasHead = false;
                ch.decapitated = true;
                ch.severedHead = null;
                ch.reviveTimer = 0;
                ch.neckFountainTimer = 65;
                triggerHitstop(4);
                triggerScreenShake(20);
                const targetVisuals = ch.visuals || DEFAULT_VISUALS;
                spawnHeadGib(ch.x + (ch.w || 24) * 0.5, ch.y + (ch.h || 70) - 10, Math.sign(this.vx || 1) * 6.0, -7.0, ch.facing, targetVisuals);
                spawnBloodFountain(ch.x + (ch.w || 24) * 0.5, ch.y + (ch.h || 70) - 6, ch.facing, 6);
                triggerCombatFeedBanner('KILL', '[DEKAPITACJA] ZOMBIE \u015ACI\u0118TY TOPOREM!');
                if (typeof window !== 'undefined') {
                  if (typeof window.recordKill === 'function' && this.shooter === window.player) {
                    window.recordKill(ch);
                  }
                  if (typeof window.registerKillstreakKill === 'function' && this.shooter === window.player) {
                    window.registerKillstreakKill();
                  }
                }
              } else {
                ch.reviveTimer = Math.max(ch.reviveTimer, 3.5);
                spawnBloodSpurt(this.x, this.y, Math.sign(this.vx || 1) * 4.0, -1.8, 14, 1.1);
              }
            }

            if (isLegshot && ch.isZombie && !ch.isDead && !ch.isCrawling && ch.hp > 0) {
              ch.legHp = 0;
              if (!ch.dismembered) ch.dismembered = { armFront: false, armBack: false, legFront: true, legBack: false };
              else ch.dismembered.legFront = true;
              const targetVisuals = ch._cachedVisuals || { ...DEFAULT_VISUALS, ...(ch.visuals || {}), ...(ch.customVisuals || {}) };
              spawnLimbGib('leg', this.x, this.y, Math.sign(this.vx || 1) * 3.8, -2.5, ch.facing, targetVisuals);
              spawnBloodSpurt(this.x, this.y, Math.sign(this.vx || 1) * 4.0, -1.8, 16, 1.3);
              ch.isCrawling = true;
              ch.isReaching = false;
              ch.reachBlend = 0;
              ch.crawlPhase = 0;
              ch.h = 26;
              ch.w = 34;
              ch.y += 44;
              ch.groundY = ch.y + ch.h;
              ch.vy = 0;
              ch.onGround = true;
              triggerCombatFeedBanner('HIT', '[ODSTRZELENIE N\u00D3G] ZOMBIE STRACI\u0141 NOG\u0118 OD TOPOKA I CZO\u0141GA SI\u0118!');
            }

            if (ch.hp <= 0 && !ch.isDead) {
              ch.isDead = true;
              ch.killer = this.shooter;
              ch.killerWeaponId = 'TOMAHAWK';
              ch.killerBulletId = null;
              ch.killedByHeadshot = Boolean(isHeadshot && !helmetAbsorbed);
              ch.respawnTimer = 180;
              ch.corpseAngle = 0;
              ch.corpseRotVel = 0;
              this.bloodTimer = 420;
              if (this.shooter) {
                this.shooter.meleeBloodTimer = 420;
              }
              ch.hasHead = true;
              ch.decapitated = false;
              ch.neckFountainTimer = 0;
              if (ch.dismembered) {
                ch.dismembered.armFront = false;
                ch.dismembered.armBack = false;
                ch.dismembered.legFront = false;
                ch.dismembered.legBack = false;
              }
              const throwDir = Math.sign(this.vx || 1);
              ch.deathHitPoint = { x: this.x, y: this.y };
              ch.deathImpulse = {
                vx: throwDir * (isHeadshot ? 9.0 : 7.5),
                vy: isHeadshot ? 1.8 : (isLegshot ? -2.5 : -1.0)
              };
              ch.bleedTimer = 90;
              spawnBloodSpurt(this.x, this.y, throwDir * 5.0, -2.5, isHeadshot ? 32 : (isTorsoShot ? 22 : 14), 1.4);
              spawnBloodDrip(this.x, this.y, throwDir * 2.2, -1.0, 8);

              if (ch.isZombie) {
                if (isHeadshot) {
                  ch.hasHead = false;
                  ch.decapitated = true;
                  ch.severedHead = null;
                  ch.reviveTimer = 0;
                  ch.neckFountainTimer = 65;
                  const targetVisuals = ch.visuals || DEFAULT_VISUALS;
                  spawnHeadGib(ch.x + (ch.w || 24) * 0.5, ch.y + 2, throwDir * 6.0, -7.0, ch.facing, targetVisuals);
                  spawnBloodFountain(ch.x + (ch.w || 24) * 0.5, ch.y + 14, ch.facing, 6);
                  triggerCombatFeedBanner('KILL', '[DEKAPITACJA] ZOMBIE \u015ACI\u0118TY TOPOREM!');
                } else {
                  ch.hasHead = true;
                  ch.decapitated = false;
                  ch.severedHead = null;
                  ch.reviveTimer = 4.0;
                  triggerCombatFeedBanner('KILL', '[POWALENIE] ZOMBIE POWALONY! WSTANIE ZA 4s!');
                }
              }

              if (ch.currentWeapon) {
                spawnDroppedWeapon(
                  ch.x + (ch.w || 24) * 0.5,
                  ch.y + 24,
                  throwDir * 3.6,
                  -4.2,
                  ch.currentWeapon,
                  ch.facing,
                  null,
                  ch
                );
              }

              if (typeof window !== 'undefined' && ch.isZombie) {
                if (typeof window.recordKill === 'function' && this.shooter === window.player) {
                  window.recordKill(ch);
                }
                if (typeof window.registerKillstreakKill === 'function' && this.shooter === window.player) {
                  window.registerKillstreakKill();
                }
              }
            } else if (totalDamage > 0) {
              spawnBloodSpurt(this.x, this.y, Math.sign(this.vx || 1) * 4.0, -1.8, isHeadshot ? 16 : 8, 1.1);
            }

            if (isNetConnected && this.shooter && !this.shooter.isRemote && typeof window !== 'undefined' && typeof window.sendDamageEvent === 'function') {
              if (ch.isRemote) {
                const tomImpVx = Math.round(Math.sign(this.vx || 1) * (isHeadshot ? 7.5 : 5.5) * 100) / 100;
                const tomImpVy = -1.8;
                ch.lastDamageImpulse = { vx: tomImpVx, vy: tomImpVy };
                ch.lastDamageHitPoint = { x: this.x, y: this.y };
                window.sendDamageEvent({
                  target: 'player',
                  targetId: ch.peerId || null,
                  damage: totalDamage,
                  isHeadshot,
                  isTorsoShot,
                  hitX: this.x,
                  hitY: this.y,
                  impVx: tomImpVx,
                  impVy: tomImpVy,
                  weaponId: 'TOMAHAWK'
                });
              } else if (ch.isZombie && !isNetHost) {
                window.sendDamageEvent({
                  target: 'zombie',
                  zombieId: ch.id,
                  damage: totalDamage,
                  isHeadshot,
                  isTorsoShot,
                  hitX: this.x,
                  hitY: this.y,
                  weaponId: 'TOMAHAWK'
                });
              } else if (ch.isBot && !isNetHost) {
                const bIdx = (typeof window.getBotIndex === 'function')
                  ? window.getBotIndex(ch)
                  : (ch.botId || ch.id);
                window.sendDamageEvent({
                  target: 'bot',
                  botId: ch.botId || ch.id,
                  botIdx: bIdx,
                  damage: totalDamage,
                  isHeadshot,
                  isTorsoShot,
                  hitX: this.x,
                  hitY: this.y,
                  weaponId: 'TOMAHAWK'
                });
              }
            }

            ch.vx += Math.sign(this.vx || 1) * (isHeadshot ? 7.5 : 5.5);
            ch.vy -= 1.8;

            this.vx = Math.sign(this.vx || 1) * 1.5;
            this.vy = -1.8;
            this.vRot = (this.vx >= 0 ? 1 : -1) * 0.15;
            break;
          }
        }
      }

      // 4. Kolizja z platformami (wbicie w platforme / wielokat skalny)
      const activePlats = platforms || ARENA_PLATFORMS;
      if (Array.isArray(activePlats)) {
        for (const plat of activePlats) {
          if (!plat || plat.solid === false) continue;
          if (plat.ignoreProjectiles || plat.passThroughBullets || plat.isVine) continue;
          if (isA3 && (plat.id === 'ground_left' || plat.id === 'ground_right' || plat.id === 'riverbank_left_oval' || plat.id === 'riverbank_right_oval')) {
            continue;
          }
          if (plat.isClosedPolygon || (Array.isArray(plat.polygon) && plat.polygon.length >= 3)) {
            if (Array.isArray(plat.polygon) && plat.polygon.length >= 3) {
              const polyHit = intersectSegmentWithClosedPolygon(this.prevX, this.prevY, this.x, this.y, plat.polygon, plat._polyBounds || null, _tomahawkSegHit);
              if (polyHit && polyHit.hit) {
                this.state = 'GROUNDED';
                this.x = polyHit.hitX;
                this.y = polyHit.hitY;
                this.stickAngle = (this.vx >= 0 ? 0.38 : -0.38);
                this.vx = 0;
                this.vy = 0;
                this.vRot = 0;
                this.stuckPlatform = plat;
                this.stuckOffsetX = this.x - (plat.x || 0);
                this.stuckOffsetY = this.y - (plat.y !== undefined ? plat.y : 0);
                spawnRicochetSparks(this.x, this.y, polyHit.nx, polyHit.ny, 7);
                triggerScreenShake(2.5);
                break;
              }
            }
            continue;
          }
          const platX = plat.x;
          const platW = plat.w;
          const topY = (plat.surfacePoints && plat.surfacePoints.length >= 2 && typeof getPlatformSurfaceY === 'function')
            ? getPlatformSurfaceY(plat, this.x, groundY)
            : ((plat.y !== undefined) ? plat.y : (groundY - (plat.relY || 0)));

          if (typeof topY === 'number' && !Number.isNaN(topY) && this.x >= platX && this.x <= platX + platW && this.prevY <= topY + 4 && this.y >= topY - 4) {
            this.state = 'GROUNDED';
            this.y = topY - 3;
            this.stickAngle = (this.vx >= 0 ? 0.38 : -0.38);
            this.vx = 0;
            this.vy = 0;
            this.vRot = 0;
            this.stuckPlatform = plat;
            this.stuckOffsetX = this.x - platX;
            this.stuckOffsetY = -3;
            spawnRicochetSparks(this.x, topY, 0, -1, 7);
            triggerScreenShake(2.5);
            break;
          }
        }
      }

      // 5. Kolizja z podlozem (wbicie w ziemie / spod areny — bez falszywego gruntu na A1/A2/A4)
      if (this.state === 'FLYING') {
        const isNoFlatGround = (curArena?.id === 'arena-1' || curArena?.id === 'arena-2' || curArena?.id === 'arena-4');
        const floorY = (isA3 && typeof getRiverbankGroundY === 'function')
          ? getRiverbankGroundY(this.x)
          : (isNoFlatGround ? (curArena?.abyssDeathY ?? curArena?.hazardZoneY ?? 2600) : groundY);
        if (this.y >= floorY - 4) {
          this.state = 'GROUNDED';
          this.y = floorY - 3;
          this.stickAngle = (this.vx >= 0 ? 0.38 : -0.38);
          this.vx = 0;
          this.vy = 0;
          this.vRot = 0;
          spawnRicochetSparks(this.x, floorY, 0, -1, 7);
          triggerScreenShake(2.5);
        }
      }
    }

    // STAN SPOCZYNKU NA PODLOZU (GROUNDED)
    if (this.state === 'GROUNDED') {
      this.groundTimer++;

      if (this.stuckPlatform) {
        this.x = (this.stuckPlatform.x || 0) + this.stuckOffsetX;
        const platY = (this.stuckPlatform.y !== undefined) ? this.stuckPlatform.y : (groundY - (this.stuckPlatform.relY || 0));
        this.y = (this.stuckPlatform.isClosedPolygon && typeof this.stuckOffsetY === 'number')
          ? (platY + this.stuckOffsetY)
          : (platY - 3);
      }

      if (this.shooter && this.shooter.isBot && !this.shooter.isDead) {
        const pX = this.shooter.x + (this.shooter.w || 24) * 0.5;
        const pY = this.shooter.y + (this.shooter.h || 70) * 0.5;
        const dist = Math.hypot(pX - this.x, pY - this.y);

        if (dist <= this.pickupRadius) {
          retrieveThrownTomahawk(this, this.shooter);
          return false;
        }
      }
    }

    return true;
  }

  draw(ctx) {
    if (!ctx) return;

    ctx.save();
    ctx.translate(this.x, this.y);

    if (this.state === 'GROUNDED') {
      const pulse = 0.5 + 0.5 * Math.sin(performance.now() * 0.007);
      ctx.fillStyle = `rgba(249, 115, 22, ${0.12 + pulse * 0.16})`;
      ctx.beginPath();
      ctx.ellipse(0, 4, 16 + pulse * 4, 5 + pulse * 1.5, 0, 0, Math.PI * 2);
      ctx.fill();

      if (this.shooter && !this.shooter.isDead) {
        const pX = this.shooter.x + (this.shooter.w || 24) * 0.5;
        const pY = this.shooter.y + (this.shooter.h || 70) * 0.5;
        const dToShooter = Math.hypot(pX - this.x, pY - this.y);
        if (dToShooter < 260) {
          const alpha = Math.min(1.0, Math.max(0.2, 1.0 - (dToShooter - 120) / 140));
          ctx.fillStyle = `rgba(251, 146, 60, ${alpha * (0.75 + pulse * 0.25)})`;
          ctx.font = '900 8.5px monospace';
          ctx.textAlign = 'center';
          const bob = Math.sin(performance.now() * 0.006) * 3;
          ctx.fillText('\u25BC [PODNIE\u015A]', 0, -22 + bob);
        }
      }
    }

    ctx.rotate(this.state === 'GROUNDED' ? this.stickAngle : this.rot);

    const imgAxe = getAxeSprite();
    if (imgAxe && imgAxe.complete && imgAxe.naturalWidth > 0) {
      const s = 19.5 / 1115;
      const pivotSpriteX = 228.7;
      const pivotSpriteY = 206.0;

      ctx.save();
      ctx.scale(s, s);
      ctx.translate(-pivotSpriteX, -pivotSpriteY);
      ctx.drawImage(imgAxe, 0, 0);
      ctx.restore();
    } else {
      ctx.fillStyle = '#27272a';
      ctx.fillRect(-4.0, -1.8, 16.0, 2.6);
      ctx.fillStyle = '#94a3b8';
      ctx.beginPath();
      ctx.moveTo(11.0, -7.0);
      ctx.lineTo(15.5, -5.5);
      ctx.lineTo(14.0, 6.5);
      ctx.lineTo(9.5, 5.0);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#64748b';
      ctx.beginPath();
      ctx.moveTo(10.0, -1.5);
      ctx.lineTo(5.5, -1.0);
      ctx.lineTo(10.0, 0.5);
      ctx.closePath();
      ctx.fill();
    }

    if (this.bloodTimer > 0) {
      drawWeaponBloodOverlay(ctx, 'AXE', this.bloodTimer);
    }

    ctx.restore();
  }
}

/**
 * Wystrzelenie / rzucenie toporkiem tomahawk
 */
export function spawnThrownTomahawk(shooter, targetX, targetY, customPower = 1.0, spawnOriginX = null, spawnOriginY = null) {
  const tomahawk = new ThrownTomahawk(shooter, targetX, targetY, customPower, spawnOriginX, spawnOriginY);
  activeProjectiles.push(tomahawk);
  if (typeof window !== 'undefined' && Array.isArray(window.activeProjectiles) && window.activeProjectiles !== activeProjectiles) {
    window.activeProjectiles.push(tomahawk);
  }
  return tomahawk;
}

/**
 * Podniesienie i zwrot toporka tomahawk do rak wlasciciela
 */
export function retrieveThrownTomahawk(tomahawk, player) {
  if (!tomahawk || !player) return false;
  player.axeThrown = false;
  if (tomahawk.bloodTimer > 0) {
    player.meleeBloodTimer = Math.max(player.meleeBloodTimer || 0, tomahawk.bloodTimer);
  }
  spawnRicochetSparks(tomahawk.x, tomahawk.y - 8, 0, -1, 6);
  triggerScreenShake(1.5);
  const idx = activeProjectiles.indexOf(tomahawk);
  if (idx !== -1) {
    activeProjectiles.splice(idx, 1);
  }
  if (typeof window !== 'undefined' && Array.isArray(window.activeProjectiles)) {
    const wIdx = window.activeProjectiles.indexOf(tomahawk);
    if (wIdx !== -1) window.activeProjectiles.splice(wIdx, 1);
  }
  return true;
}

/**
 * Czyszczenie lezacych w swiecie toporkow danego gracza
 */
export function clearPlayerThrownTomahawks(shooter) {
  if (!shooter) return;
  for (let i = activeProjectiles.length - 1; i >= 0; i--) {
    const proj = activeProjectiles[i];
    if (proj && proj.type === 'TOMAHAWK' && proj.shooter === shooter) {
      activeProjectiles.splice(i, 1);
    }
  }
  if (typeof window !== 'undefined' && Array.isArray(window.activeProjectiles)) {
    for (let i = window.activeProjectiles.length - 1; i >= 0; i--) {
      const proj = window.activeProjectiles[i];
      if (proj && proj.type === 'TOMAHAWK' && proj.shooter === shooter) {
        window.activeProjectiles.splice(i, 1);
      }
    }
  }
}
