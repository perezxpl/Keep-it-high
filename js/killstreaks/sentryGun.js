// =============================================================================
// JS/KILLSTREAKS/SENTRYGUN.JS - WIEŻYCZKA STRAŻNICZA (SENTRY GUN)
// Moduł automatycznego działka obrotowego na statywie taktycznym (7-killstreak)
// Styl: Modern Military (ZERO EMOJIS, taktyczne lasery, balistyka, pancerz kompozytowy)
// =============================================================================

import { triggerScreenShake } from '../camera.js';
import { GROUND_Y, spawnGroundPuff, spawnJetpackSparks } from '../world/state.js';
import { ARENA_PLATFORMS, getActiveArena, activeArenaId, getPlatformSurfaceY, hasClearLineOfSight } from '../obstacles.js';
import { getRiverbankGroundY } from '../arenas/arena3/state.js';
import { detonateGrenadeExplosion } from '../projectiles.js';
import { bullets } from '../weapons/transform.js';
import { triggerCombatFeedBanner } from '../ui/combatFeed.js';
import { killstreakState, setKillstreakNotification } from './state.js';
import { getSentryTurretSheet, SENTRY_SHEET_RECTS } from './droneModel.js';
import { isArena3ActiveForDrones, spawnShipDroneTransport } from './droneTransports.js';
import { findArena1GroundedSupportY } from '../arenas/arena1/vtolDelivery.js';

export const activeSentryGuns = [];

/**
 * Wyznacza aktualne podparcie pod wieżyczką (z uwzględnieniem zawalonych mostów, kładek i kraterów)
 */
function getSentryArenaSupportInfo(x, curY) {
  const curArena = typeof getActiveArena === 'function' ? getActiveArena() : null;
  const aid = curArena?.id || activeArenaId;
  const isA1 = (aid === 'arena-1' || activeArenaId === 'ARENA_1' || activeArenaId === 'arena-1' || activeArenaId === 'HALLELUJAH_MOUNTAINS');
  const isA2 = (aid === 'arena-2' || activeArenaId === 'ARENA_2' || activeArenaId === 'arena-2' || activeArenaId === 'ARENA_2_SECTOR_X' || activeArenaId === 'ARENA_2_PANDORA');
  const isA3 = (aid === 'arena-3' || activeArenaId === 'ARENA_3' || activeArenaId === 'arena-3' || activeArenaId === 'ARENA_FOUNDRY');
  const isA4 = (aid === 'arena-4' || activeArenaId === 'ARENA_4' || activeArenaId === 'arena-4' || activeArenaId === 'OBSIDIAN_CALDERA' || activeArenaId === 'CALDERA' || activeArenaId === 'OBSIDIAN' || activeArenaId === 'KRATER');
  const isA5 = (aid === 'arena-5' || activeArenaId === 'ARENA_5' || activeArenaId === 'arena-5' || activeArenaId === 'PREFAB_TOWER');

  let groundY = GROUND_Y || 960;
  let hazardY = null;

  if (isA1) {
    groundY = curArena?.abyssDeathY ?? 3960;
    hazardY = curArena?.abyssDeathY ?? 3960;
  } else if (isA2) {
    const acidY = (typeof curArena?.acidSurge?.currentY === 'number')
      ? curArena.acidSurge.currentY
      : (curArena?.hazardZoneY ?? 1440);
    groundY = acidY;
    hazardY = acidY;
  } else if (isA3) {
    groundY = (typeof getRiverbankGroundY === 'function') ? getRiverbankGroundY(x) : 1200;
    hazardY = 1315;
  } else if (isA4) {
    groundY = 1400;
    hazardY = 1380;
  } else if (isA5) {
    const a5Floor = (typeof window !== 'undefined' && typeof window.arena5State?.currentFloorY === 'number')
      ? window.arena5State.currentFloorY
      : 1400;
    groundY = a5Floor;
    hazardY = a5Floor + 20;
  }

  let bestY = groundY;
  if (isA1) {
    const polySurf = findArena1GroundedSupportY(x, curY, 28);
    if (typeof polySurf === 'number' && !isNaN(polySurf) && polySurf >= curY - 18 && polySurf < bestY) {
      bestY = polySurf;
    }
  }
  const plats = ARENA_PLATFORMS || [];
  for (const plat of plats) {
    if (!plat || plat.solid === false || plat.isWall || plat.isPlatform === false || plat.type === 'water' || plat.destroyed) continue;
    if (plat.intact === false) continue;
    if ((plat.isBridgeBlock || plat.isRampBlock || plat.isCanopyBlock || plat.isSniperSlab || plat.isTowerBlock) && plat.y >= 1295) continue;
    if (isA3 && (plat.id === 'ground_left' || plat.id === 'ground_right' || plat.id === 'riverbank_left_oval' || plat.id === 'riverbank_right_oval')) continue;

    const minX = (plat._minX !== undefined) ? plat._minX : (plat.x !== undefined ? plat.x : 0);
    const maxX = (plat._maxX !== undefined) ? plat._maxX : (minX + (plat.w || 0));
    if (x >= minX - 8 && x <= maxX + 8) {
      const topY = (plat.surfacePoints && typeof getPlatformSurfaceY === 'function')
        ? getPlatformSurfaceY(plat, x, groundY)
        : ((plat.y !== undefined) ? plat.y : (groundY - (plat.relY || 0)));
      if (typeof topY === 'number' && !isNaN(topY) && topY >= curY - 16 && topY < bestY) {
        bestY = topY;
      }
    }
  }

  return {
    supportY: bestY,
    effectiveGroundY: groundY,
    hazardY,
    isA2,
    isA3,
    isA4,
    isA5
  };
}

function updateSentryGravity(sentry, supportInfo, safeDt) {
  const { supportY, hazardY, isA3 } = supportInfo;
  const frameStep = safeDt * 60;

  if (supportY > sentry.y + 1.5) {
    sentry.isFalling = true;
    sentry.vy = Math.min(20, (sentry.vy || 0) + 0.55 * frameStep);
    sentry.y += sentry.vy * frameStep;
    if (sentry.y >= supportY) {
      const impactVy = sentry.vy;
      sentry.y = supportY;
      sentry.vy = 0;
      sentry.isFalling = false;
      if (impactVy > 5) {
        spawnGroundPuff(sentry.x, sentry.y);
        triggerScreenShake(Math.min(3.5, impactVy * 0.22));
      }
    }
  } else {
    sentry.isFalling = false;
    sentry.vy = 0;
    if (Math.abs(supportY - sentry.y) <= 16) {
      sentry.y = supportY;
    }
  }

  if (hazardY !== null && sentry.y >= hazardY) {
    if (isA3 && typeof window !== 'undefined' && typeof window.spawnArena3WaterSplash === 'function') {
      window.spawnArena3WaterSplash(sentry.x, 1308);
    }
    sentry.hp = 0;
  }
}

/**
 * Płynna interpolacja kątowa z obsługą zawijania wokół PI
 */
function lerpAngle(current, target, factor) {
  let diff = (target - current) % (Math.PI * 2);
  if (diff < -Math.PI) diff += Math.PI * 2;
  if (diff > Math.PI) diff -= Math.PI * 2;
  return current + diff * factor;
}

/**
 * Inicjalizacja / reset modułu wieżyczek
 */
export function initSentryGuns() {
  activeSentryGuns.length = 0;
}

/**
 * Rozstawia wieżyczkę strażniczą w wybranym punkcie X na podłożu lub platformie
 * @param {object} owner - podmiot rozstawiający (gracz lub bot)
 * @param {number} targetX - preferowana współrzędna X
 */
export function spawnSentryGun(owner, targetX, options = {}) {
  if (!owner) return null;

  const curArena = typeof getActiveArena === 'function' ? getActiveArena() : null;
  const minX = (typeof curArena?.bounds?.minX === 'number') ? (curArena.bounds.minX + 60) : 100;
  const maxX = (typeof curArena?.bounds?.maxX === 'number') ? (curArena.bounds.maxX - 60) : ((typeof curArena?.width === 'number') ? (curArena.width - 60) : 2800);
  const safeX = Math.max(minX, Math.min(maxX, (typeof targetX === 'number' && !isNaN(targetX)) ? targetX : owner.x));
  const spawnRefY = (typeof options.targetY === 'number' && isFinite(options.targetY))
    ? (options.targetY - 18)
    : ((typeof owner.y === 'number' && !isNaN(owner.y)) ? (owner.y - 24) : 0);
  const surfaceY = getSentryArenaSupportInfo(safeX, spawnRefY).supportY;

  const facing = (typeof options.facing === 'number') ? options.facing : (owner.facing || 1);
  const initialYaw = facing > 0 ? 0 : Math.PI;
  const sentryId = options.sentryId || `sentry_${Date.now()}_${Math.floor(Math.random() * 1000)}`;
  const shipDelivery = !options.directPlace && isArena3ActiveForDrones();

  const sentry = {
    id: sentryId,
    owner,
    team: owner.team || null,
    x: safeX,
    y: surfaceY,
    spawnRefY,
    vy: 0,
    isFalling: false,
    w: 36,
    h: 42,
    facing,
    yaw: initialYaw,
    targetYaw: initialYaw,
    hp: 120,
    maxHp: 120,
    life: 30.0,
    totalLife: 30.0,
    state: shipDelivery ? 'INBOUND' : 'DEPLOYING', // 'INBOUND', 'DEPLOYING', 'ACTIVE', 'DESTROYED'
    inboundTimer: shipDelivery ? 0.90 : 0,
    deployTimer: options.directPlace ? 0.55 : 0.65,
    fireCooldown: 0.20,
    burstCount: 0,
    burstMax: 6,
    burstInterval: 0.065,
    burstCooldown: 0.52,
    lockedTarget: null,
    laserScanTimer: 0,
    muzzleFlashTimer: 0,
    gunRecoil: 0,
    barrelSpin: 0,
    barrelHeat: 0,
    shells: [],
    deathTimer: 0
  };

  activeSentryGuns.push(sentry);

  if (shipDelivery) {
    spawnShipDroneTransport({
      cargoType: 'SENTRY',
      showTurret: false,
      targetX: safeX,
      targetY: surfaceY - 40,
      approachDuration: 0.90,
      returnDuration: 0.95,
      arcLift: 112,
      returnOnArrive: true,
      owner,
      onArrive: () => {
        if (sentry.state === 'INBOUND') {
          sentry.state = 'DEPLOYING';
          sentry.deployTimer = 0.65;
          spawnGroundPuff(sentry.x, sentry.y);
          spawnJetpackSparks(sentry.x, sentry.y - 14, 1, 10, ['#38bdf8', '#fbbf24', '#ffffff'], 0, -2.5);
          triggerScreenShake(2.2);
        }
      }
    });
  } else {
    spawnGroundPuff(safeX, surfaceY);
    triggerScreenShake(1.6);
  }

  if (!owner.isBot && !owner.isRemote) {
    triggerCombatFeedBanner(
      'KILL',
      shipDelivery
        ? '[SENTRY] DRON DOSTAWCZY WYLATUJE Z WIEŻYCZKĄ MINIGUN'
        : '[SENTRY] WIEŻYCZKA AUTO-MINIGUN ROZSTAWIONA - SEKTOR ZABEZPIECZONY'
    );
  }

  const isHost = (typeof window !== 'undefined' && typeof window.isMatchHost === 'function') ? window.isMatchHost() : true;
  if (!options.fromNetwork && !owner.isRemote && (!owner.isBot || isHost)) {
    if (typeof window !== 'undefined' && typeof window.sendKillstreakEvent === 'function') {
      window.sendKillstreakEvent({
        subType: 'SENTRY_GUN',
        sentryId,
        targetX: Math.round(safeX),
        targetY: Math.round(surfaceY),
        facing,
        directPlace: Boolean(options.directPlace)
      }, owner);
    }
  }

  return sentry;
}

export function evaluateSentryPlacementAtPlayer(entity) {
  if (!entity || entity.isDead || !(entity.carriedSentryCount > 0)) {
    return { canPlace: false, x: entity?.x || 0, y: entity?.y || 0, facing: entity?.facing || 1, reason: 'NONE' };
  }
  const curArena = typeof getActiveArena === 'function' ? getActiveArena() : null;
  const minX = (typeof curArena?.bounds?.minX === 'number') ? (curArena.bounds.minX + 60) : 100;
  const maxX = (typeof curArena?.bounds?.maxX === 'number') ? (curArena.bounds.maxX - 60) : ((typeof curArena?.width === 'number') ? (curArena.width - 60) : 2800);
  const centerX = Math.max(minX, Math.min(maxX, entity.x + (entity.w || 24) * 0.5));
  const feetY = entity.y + (entity.h || 70);
  const facing = entity.facing || 1;

  const supportInfo = getSentryArenaSupportInfo(centerX, feetY - 18);
  const surfaceY = supportInfo.supportY;
  const surfaceValid = (
    typeof surfaceY === 'number' &&
    isFinite(surfaceY) &&
    surfaceY >= feetY - 22 &&
    surfaceY <= feetY + 34 &&
    (supportInfo.hazardY === null || surfaceY < supportInfo.hazardY - 8)
  );
  const groundedEnough = Boolean(entity.onGround || Math.abs(surfaceY - feetY) <= 18);
  const canPlace = Boolean(surfaceValid && groundedEnough);

  return {
    canPlace,
    x: centerX,
    y: surfaceValid ? surfaceY : feetY,
    facing,
    reason: canPlace ? 'OK' : 'NO_SURFACE'
  };
}

export function deployCarriedSentry(entity) {
  if (!entity || entity.isDead || !(entity.carriedSentryCount > 0)) return null;
  const evalRes = evaluateSentryPlacementAtPlayer(entity);
  if (!evalRes.canPlace) {
    if (!entity.isBot && !entity.isRemote) {
      setKillstreakNotification(
        '[SENTRY] STAN NA POWIERZCHNI',
        'ZEJDZ NA STALA POLKE ABY POSTAWIC WIEZYCZKE',
        '#f59e0b',
        1.8,
        'SENTRY_GUN'
      );
    }
    return null;
  }

  entity.carriedSentryCount = Math.max(0, (entity.carriedSentryCount || 0) - 1);
  if (!entity.isBot && !entity.isRemote) {
    killstreakState.carriedSentryCount = entity.carriedSentryCount;
  }

  return spawnSentryGun(entity, evalRes.x, {
    targetY: evalRes.y,
    facing: evalRes.facing,
    directPlace: true
  });
}

export function applyRemoteSentryDestroyed(sentryId, combatants = []) {
  if (!sentryId) return;
  const sentry = activeSentryGuns.find(s => s.id === sentryId);
  if (!sentry || sentry.state === 'DESTROYED') return;
  sentry._remoteDestroyed = true;
  sentry.hp = 0;
  sentry.state = 'DESTROYED';
  sentry.deathTimer = 2.4;
  triggerScreenShake(3.8);
  spawnGroundPuff(sentry.x, sentry.y);
  spawnJetpackSparks(sentry.x, sentry.y - 15, 1, 24, ['#ef4444', '#f97316', '#fbbf24', '#ffffff'], 0, -3.5);
  detonateGrenadeExplosion(
    sentry.x,
    sentry.y - 14,
    55,
    sentry.owner,
    sentry.y,
    ARENA_PLATFORMS,
    null,
    combatants,
    null
  );
  if (sentry.owner && !sentry.owner.isBot && !sentry.owner.isRemote) {
    triggerCombatFeedBanner('DEATH', '[SENTRY] WIEŻYCZKA STRAŻNICZA ZNISZCZONA PRZEZ WROGA');
  }
}

/**
 * Aktualizacja logiki wieżyczek, celowania wielopodmiotowego, balistyki i zniszczeń
 * @param {number} dt
 * @param {Array} combatants
 */
export function updateSentryGuns(dt = (1 / 60), combatants = []) {
  const safeDt = (typeof dt === 'number' && dt > 0 && dt < 1) ? dt : (1 / 60);

  for (let i = activeSentryGuns.length - 1; i >= 0; i--) {
    const sentry = activeSentryGuns[i];

    // 1. Obsługa stanu zniszczenia i wygasania zgliszcz
    if (sentry.state === 'DESTROYED') {
      sentry.deathTimer -= safeDt;
      // Aktualizacja opadających łusek
      for (let sIdx = sentry.shells.length - 1; sIdx >= 0; sIdx--) {
        const s = sentry.shells[sIdx];
        s.x += s.vx * safeDt;
        s.y += s.vy * safeDt;
        s.vy += 450 * safeDt;
        s.rot += s.vRot * safeDt;
        s.life -= safeDt;
        if (s.life <= 0) sentry.shells.splice(sIdx, 1);
      }
      if (sentry.deathTimer <= 0 && sentry.shells.length === 0) {
        activeSentryGuns.splice(i, 1);
      }
      continue;
    }

    // 1.5. Oczekiwanie na zrzut przez drona transportowego z okrętu
    if (sentry.state === 'INBOUND') {
      sentry.y = getSentryArenaSupportInfo(sentry.x, sentry.spawnRefY ?? 0).supportY;
      sentry.inboundTimer = (sentry.inboundTimer || 0) - safeDt;
      sentry.laserScanTimer += safeDt;
      if (sentry.inboundTimer <= -0.35) {
        // Zabezpieczenie na wypadek przerwania lotu drona
        sentry.state = 'DEPLOYING';
        sentry.deployTimer = 0.65;
        spawnGroundPuff(sentry.x, sentry.y);
      }
      continue;
    }

    const supportInfo = getSentryArenaSupportInfo(sentry.x, sentry.y);
    updateSentryGravity(sentry, supportInfo, safeDt);

    // 2. Faza rozstawiania statywu hydraulicznego
    if (sentry.state === 'DEPLOYING') {
      if (sentry.hp <= 0) {
        sentry.state = 'DESTROYED';
        sentry.deathTimer = 2.0;
        continue;
      }
      sentry.deployTimer -= safeDt;
      if (sentry.deployTimer <= 0) {
        sentry.state = 'ACTIVE';
        spawnGroundPuff(sentry.x, sentry.y);
        if (sentry.owner && !sentry.owner.isBot && !sentry.owner.isRemote) {
          triggerCombatFeedBanner('KILL', '[SENTRY] AUTO-MINIGUN ONLINE - OBRONA AKTYWNA');
        }
      }
      continue;
    }

    // 3. Faza aktywna bojowo
    sentry.life -= safeDt;
    if (sentry.life <= 0) {
      // Wygaśnięcie czasu misji (złożenie i wyłączenie)
      sentry.state = 'DESTROYED';
      sentry.deathTimer = 1.8;
      spawnJetpackSparks(sentry.x, sentry.y - 15, 1, 12, ['#94a3b8', '#64748b', '#00e5ff'], 0, -2);
      if (sentry.owner && !sentry.owner.isBot && !sentry.owner.isRemote) {
        triggerCombatFeedBanner('KILL', '[SENTRY] WIEŻYCZKA STRAŻNICZA - MISJA ZAKOŃCZONA (30S)');
      }
      continue;
    }

    if (sentry.gunRecoil > 0) sentry.gunRecoil = Math.max(0, sentry.gunRecoil - safeDt * 24);
    if (sentry.muzzleFlashTimer > 0) sentry.muzzleFlashTimer -= safeDt;

    // Obrót i nagrzewanie luf gatlinga auto-miniguna
    if (sentry.lockedTarget) {
      sentry.barrelSpin = (sentry.barrelSpin || 0) + safeDt * 34;
    } else {
      sentry.barrelSpin = (sentry.barrelSpin || 0) + safeDt * 5;
    }
    if (sentry.muzzleFlashTimer > 0) {
      sentry.barrelHeat = Math.min(1, (sentry.barrelHeat || 0) + safeDt * 1.45);
    } else {
      sentry.barrelHeat = Math.max(0, (sentry.barrelHeat || 0) - safeDt * 0.24);
    }

    // Aktualizacja wyrzuconych mosiężnych łusek
    for (let sIdx = sentry.shells.length - 1; sIdx >= 0; sIdx--) {
      const s = sentry.shells[sIdx];
      s.x += s.vx * safeDt;
      s.y += s.vy * safeDt;
      s.vy += 450 * safeDt;
      s.rot += s.vRot * safeDt;
      s.life -= safeDt;
      if (s.life <= 0) sentry.shells.splice(sIdx, 1);
    }

    // Kolizje pocisków wroga z pancerzem wieżyczki
    const pivotX = sentry.x;
    const pivotY = sentry.y - 36;
    const hitBox = { x: sentry.x - 18, y: sentry.y - 44, w: 36, h: 44 };

    if (Array.isArray(bullets)) {
      for (let bIdx = bullets.length - 1; bIdx >= 0; bIdx--) {
        const b = bullets[bIdx];
        if (!b || b.life <= 0) continue;
        if (b.shooter === sentry.owner) continue;
        if (sentry.team && b.shooter?.team && b.shooter.team === sentry.team) continue;

        if (b.x >= hitBox.x && b.x <= hitBox.x + hitBox.w && b.y >= hitBox.y && b.y <= hitBox.y + hitBox.h) {
          sentry.hp -= (b.damage || 12);
          b.life = 0;
          bullets.splice(bIdx, 1);
          spawnJetpackSparks(b.x, b.y, 1, 6, ['#fbbf24', '#ffffff', '#f97316'], 0, -1.8);
          triggerScreenShake(1.2);
          if (sentry.hp <= 0) break;
        }
      }
    }

    // Detonacja zniszczonej wieżyczki
    if (sentry.hp <= 0) {
      sentry.hp = 0;
      sentry.state = 'DESTROYED';
      sentry.deathTimer = 2.4;
      triggerScreenShake(3.8);
      spawnGroundPuff(sentry.x, sentry.y);
      spawnJetpackSparks(sentry.x, sentry.y - 15, 1, 24, ['#ef4444', '#f97316', '#fbbf24', '#ffffff'], 0, -3.5);
      detonateGrenadeExplosion(
        sentry.x,
        sentry.y - 14,
        55,
        sentry.owner,
        sentry.y,
        ARENA_PLATFORMS,
        null,
        combatants,
        null
      );
      if (sentry.owner && !sentry.owner.isBot && !sentry.owner.isRemote) {
        triggerCombatFeedBanner('DEATH', '[SENTRY] WIEŻYCZKA STRAŻNICZA ZNISZCZONA PRZEZ WROGA');
      }
      if (!sentry._remoteDestroyed && typeof window !== 'undefined' && typeof window.sendKillstreakEvent === 'function') {
        window.sendKillstreakEvent({ subType: 'SENTRY_DESTROYED', sentryId: sentry.id }, sentry.owner);
      }
      continue;
    }

    // 4. Wyszukiwanie wrogów w zasięgu wzroku (560px) i z czystą linią strzału (brak przeszkód)
    let nearestEnemy = null;
    let nearestDist = 560;
    const targets = Array.isArray(combatants) ? combatants : [];
    const isFFA = (typeof window !== 'undefined' && window.deathmatchState?.mode === 'FFA');

    for (const c of targets) {
      if (!c || c === sentry.owner || c.isDead || c.active === false) continue;
      if (!isFFA && !c.isZombie && sentry.team && c.team && sentry.team === c.team) continue;

      const tx = c.x + (c.w || 24) / 2;
      const ty = c.y + (c.h || 60) * 0.45;
      const dist = Math.hypot(tx - pivotX, ty - pivotY);
      if (dist < nearestDist && hasClearLineOfSight(pivotX, pivotY, tx, ty, supportInfo.effectiveGroundY)) {
        nearestDist = dist;
        nearestEnemy = c;
      }
    }

    sentry.lockedTarget = nearestEnemy;
    sentry.laserScanTimer += safeDt;

    // 5. Celowanie i ogień zaporowy
    if (nearestEnemy) {
      const tx = nearestEnemy.x + nearestEnemy.w / 2;
      const ty = nearestEnemy.y + nearestEnemy.h * 0.45;
      const aimAngle = Math.atan2(ty - pivotY, tx - pivotX);
      sentry.targetYaw = aimAngle;
      sentry.yaw = lerpAngle(sentry.yaw, sentry.targetYaw, 0.22);

      let angleDiff = (sentry.targetYaw - sentry.yaw) % (Math.PI * 2);
      if (angleDiff < -Math.PI) angleDiff += Math.PI * 2;
      if (angleDiff > Math.PI) angleDiff -= Math.PI * 2;
      const isAimed = Math.abs(angleDiff) < 0.28;

      if (sentry.fireCooldown > 0) {
        sentry.fireCooldown -= safeDt;
      } else if (isAimed) {
        sentry.burstCount++;
        sentry.muzzleFlashTimer = 0.08;
        sentry.gunRecoil = 4.8;

        const aimCos = Math.cos(sentry.yaw);
        const aimSin = Math.sin(sentry.yaw);
        const barrelLen = 36;
        const muzzleX = pivotX + aimCos * barrelLen;
        const muzzleY = pivotY + aimSin * barrelLen;
        const spd = 30;

        // Wyrzut łuski nabojowej w górę i w bok
        if (sentry.shells.length < 18) {
          sentry.shells.push({
            x: pivotX - aimCos * 4,
            y: pivotY - 2,
            vx: -aimCos * 35 + (Math.random() - 0.5) * 15,
            vy: -55 - Math.random() * 30,
            rot: Math.random() * Math.PI * 2,
            vRot: (Math.random() - 0.5) * 20,
            life: 0.8,
            maxLife: 0.8
          });
        }

        // Pocisk smugowy
        if (Array.isArray(bullets)) {
          bullets.push({
            x: muzzleX,
            y: muzzleY,
            prevX: muzzleX,
            prevY: muzzleY,
            originX: muzzleX,
            originY: muzzleY,
            weaponId: 'SENTRY_MINIGUN',
            vx: aimCos * spd,
            vy: aimSin * spd,
            damage: 7.5,
            ballPush: 0.14,
            bodyPush: 0.04,
            ragdollPushMult: 1.15,
            color: (sentry.owner?.isBot) ? '#f43f5e' : '#00e5ff',
            shooter: sentry.owner,
            life: 60,
            isSniper: false
          });
        }

        if (sentry.burstCount >= sentry.burstMax) {
          sentry.burstCount = 0;
          sentry.fireCooldown = sentry.burstCooldown;
        } else {
          sentry.fireCooldown = sentry.burstInterval;
        }
      }
    } else {
      // Tryb patrolowy: płynne skanowanie sektora
      const baseAngle = sentry.facing > 0 ? 0 : Math.PI;
      const sweepAngle = Math.sin(sentry.laserScanTimer * 2.2) * 0.85;
      sentry.targetYaw = baseAngle + sweepAngle;
      sentry.yaw = lerpAngle(sentry.yaw, sentry.targetYaw, 0.08);
      sentry.burstCount = 0;
      if (sentry.fireCooldown > 0) sentry.fireCooldown -= safeDt;
    }
  }
}

/**
 * Renderowanie wieżyczki strażniczej, statywu, pancerza mantlet, laserów i interfejsu
 * @param {CanvasRenderingContext2D} ctx
 * @param {object} camera
 */
export function drawSentryGuns(ctx, camera) {
  if (activeSentryGuns.length === 0) return;

  const sheet = getSentryTurretSheet();
  ctx.save();
  try {
    for (const sentry of activeSentryGuns) {
      const sx = sentry.x;
      const sy = sentry.y;

      // 0. ZNACZNIK STREFY ZRZUTU PODCZAS LOTU DRONA Z OKRĘTU
      if (sentry.state === 'INBOUND') {
        const pulse = 0.5 + 0.5 * Math.sin((sentry.laserScanTimer || 0) * 12);
        ctx.save();
        try {
          ctx.strokeStyle = `rgba(56, 189, 248, ${(0.45 + pulse * 0.45).toFixed(2)})`;
          ctx.lineWidth = 1.5;
          ctx.beginPath();
          ctx.moveTo(sx - 20, sy - 2); ctx.lineTo(sx + 20, sy - 2);
          ctx.moveTo(sx - 12, sy - 8); ctx.lineTo(sx - 12, sy - 2);
          ctx.moveTo(sx + 12, sy - 8); ctx.lineTo(sx + 12, sy - 2);
          ctx.stroke();

          ctx.font = '700 8px monospace';
          ctx.fillStyle = '#38bdf8';
          ctx.textAlign = 'center';
          ctx.fillText('[SENTRY // ZRZUT]', sx, sy - 13);
        } finally {
          ctx.restore();
        }
        continue;
      }

      const deployProg = (sentry.state === 'DEPLOYING')
        ? Math.max(0.18, 1 - (sentry.deployTimer / 0.65))
        : 1.0;
      const pivotX = sx;
      const pivotY = sy - 36 * deployProg;

      // 1. ŁUSKI NABOJOWE NA ZIEMI
      if (sentry.shells && sentry.shells.length > 0) {
        for (const s of sentry.shells) {
          const alpha = Math.max(0, s.life / s.maxLife);
          ctx.save();
          try {
            ctx.translate(s.x, s.y);
            ctx.rotate(s.rot);
            ctx.globalAlpha = alpha;
            ctx.fillStyle = '#fbbf24';
            ctx.fillRect(-2, -0.9, 4, 1.8);
            ctx.fillStyle = '#b45309';
            ctx.fillRect(-2, -0.9, 0.8, 1.8);
          } finally {
            ctx.restore();
          }
        }
      }

    // 2. CELOWNIK LASEROWY I RAMKA NAMIERZANIA
    if (sentry.state === 'ACTIVE') {
      const aimCos = Math.cos(sentry.yaw);
      const aimSin = Math.sin(sentry.yaw);
      const muzzleX = pivotX + aimCos * 36;
      const muzzleY = pivotY + aimSin * 36;

      if (sentry.lockedTarget) {
        const target = sentry.lockedTarget;
        const tx = target.x + target.w / 2;
        const ty = target.y + target.h * 0.45;
        const laserColor = sentry.owner?.isBot ? 'rgba(244, 63, 94, 0.3)' : 'rgba(0, 229, 255, 0.3)';
        const coreColor = sentry.owner?.isBot ? '#f43f5e' : '#ffffff';

        ctx.strokeStyle = laserColor;
        ctx.lineWidth = 3.2;
        ctx.beginPath();
        ctx.moveTo(muzzleX, muzzleY);
        ctx.lineTo(tx, ty);
        ctx.stroke();

        ctx.strokeStyle = coreColor;
        ctx.lineWidth = 1.0;
        ctx.beginPath();
        ctx.moveTo(muzzleX, muzzleY);
        ctx.lineTo(tx, ty);
        ctx.stroke();

        ctx.fillStyle = sentry.owner?.isBot ? '#f43f5e' : '#00e5ff';
        ctx.beginPath();
        ctx.arc(tx, ty, 3.5, 0, Math.PI * 2);
        ctx.fill();

        const bx = target.x - 4;
        const by = target.y - 4;
        const bw = target.w + 8;
        const bh = target.h + 8;
        const bracketLen = 6;

        ctx.strokeStyle = sentry.owner?.isBot ? '#f43f5e' : '#00e5ff';
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.moveTo(bx, by + bracketLen); ctx.lineTo(bx, by); ctx.lineTo(bx + bracketLen, by);
        ctx.moveTo(bx + bw - bracketLen, by); ctx.lineTo(bx + bw, by); ctx.lineTo(bx + bw, by + bracketLen);
        ctx.moveTo(bx, by + bh - bracketLen); ctx.lineTo(bx, by + bh); ctx.lineTo(bx + bracketLen, by + bh);
        ctx.moveTo(bx + bw - bracketLen, by + bh); ctx.lineTo(bx + bw, by + bh); ctx.lineTo(bx + bw, by + bh - bracketLen);
        ctx.stroke();

        ctx.font = '700 8px monospace';
        ctx.fillStyle = sentry.owner?.isBot ? '#f43f5e' : '#00e5ff';
        ctx.fillText('[SENTRY // LOCK]', bx, by - 3);
      } else {
        const scanDist = 85;
        const scanMidX = muzzleX + aimCos * (scanDist * 0.45);
        const scanMidY = muzzleY + aimSin * (scanDist * 0.45);
        const scanEndX = muzzleX + aimCos * scanDist;
        const scanEndY = muzzleY + aimSin * scanDist;

        ctx.lineWidth = 1.0;
        ctx.setLineDash([3, 4]);
        ctx.strokeStyle = sentry.owner?.isBot ? 'rgba(244, 63, 94, 0.56)' : 'rgba(0, 229, 255, 0.56)';
        ctx.beginPath();
        ctx.moveTo(muzzleX, muzzleY);
        ctx.lineTo(scanMidX, scanMidY);
        ctx.stroke();

        ctx.strokeStyle = sentry.owner?.isBot ? 'rgba(244, 63, 94, 0.20)' : 'rgba(0, 229, 255, 0.20)';
        ctx.beginPath();
        ctx.moveTo(scanMidX, scanMidY);
        ctx.lineTo(scanEndX, scanEndY);
        ctx.stroke();
        ctx.setLineDash([]);
      }
    }

    // 3. PODSTAWA STATYWU HYDRAULICZNEGO ZE SPRITE SHEETU (TRIPOD BASE)
    if (sentry.state !== 'DESTROYED') {
      if (sheet) {
        const rt = SENTRY_SHEET_RECTS.tripod;
        const tripodH = 42 * deployProg;
        const tripodW = (tripodH * (rt.w / rt.h)) * (0.72 + 0.28 * deployProg);
        ctx.drawImage(
          sheet,
          rt.x, rt.y, rt.w, rt.h,
          sx - tripodW * 0.5, sy - tripodH, tripodW, tripodH
        );
      } else {
        const legSpread = 16 * deployProg;
        const legHeight = 14 * deployProg;
        ctx.strokeStyle = '#1e293b';
        ctx.lineWidth = 3.2;
        ctx.beginPath();
        ctx.moveTo(sx, sy - legHeight); ctx.lineTo(sx - legSpread, sy);
        ctx.moveTo(sx, sy - legHeight); ctx.lineTo(sx + legSpread, sy);
        ctx.moveTo(sx, sy - legHeight); ctx.lineTo(sx, sy);
        ctx.stroke();
      }

      // 4. OBROTOWA GŁOWICA AUTO-MINIGUNA I ROTACYJNE LUFY GATLINGA
      ctx.save();
      try {
        ctx.translate(pivotX, pivotY);
        ctx.rotate(sentry.yaw);
        if (Math.cos(sentry.yaw) < 0) {
          ctx.scale(1, -1);
        }

        const recoilPx = Math.min(3.5, (sentry.gunRecoil || 0) * 0.72);
        if (sheet) {
          const rb = SENTRY_SHEET_RECTS.body;
          const bodyW = 35;
          const bodyH = bodyW * (rb.h / rb.w); // ~26.25px
          const heat = sentry.barrelHeat || 0;
          const heatIdx = heat >= 0.70 ? 2 : (heat >= 0.34 ? 1 : 0);
          const rBar = SENTRY_SHEET_RECTS.barrels[heatIdx];
          const barW = 29;
          const barH = barW * (rBar.h / rBar.w); // ~8.2px
          const spinVib = Math.sin(sentry.barrelSpin || 0) * (sentry.lockedTarget ? 0.55 : 0.15);

          // Lufy Gatlinga wychodzące z kołnierza wieżyczki + rotacyjna animacja
          ctx.drawImage(
            sheet,
            rBar.x, rBar.y, rBar.w, rBar.h,
            9 - recoilPx, -barH * 0.5 + spinVib, barW, barH
          );

          // Subtelny błysk rotacji na żebrach luf podczas ognia
          if (sentry.lockedTarget && Math.sin((sentry.barrelSpin || 0) * 1.5) > 0.25) {
            ctx.fillStyle = 'rgba(226, 232, 240, 0.28)';
            ctx.fillRect(15 - recoilPx, -barH * 0.22 + spinVib, 18, 1.3);
          }

          // Korpus pancerza i głowica FLIR
          ctx.drawImage(
            sheet,
            rb.x, rb.y, rb.w, rb.h,
            -19, -bodyH * 0.47, bodyW, bodyH
          );

          // Aktywny błysk źrenicy FLIR na górnym celowniku
          ctx.fillStyle = sentry.lockedTarget ? '#f43f5e' : '#00e5ff';
          ctx.beginPath();
          ctx.arc(-1, -bodyH * 0.33, 1.4, 0, Math.PI * 2);
          ctx.fill();
        } else {
          ctx.fillStyle = '#0f172a';
          ctx.fillRect(-12, -7, 22, 14);
          ctx.fillStyle = '#94a3b8';
          ctx.fillRect(8 - recoilPx, -3, 24, 6);
        }

        // Błysk wylotowy z obrotowych luf miniguna
        if (sentry.muzzleFlashTimer > 0) {
          const flashX = 37 - recoilPx;
          ctx.fillStyle = '#ffffff';
          ctx.beginPath();
          ctx.moveTo(flashX, 0);
          ctx.lineTo(flashX + 13, 0);
          ctx.lineTo(flashX + 2, -3.5);
          ctx.lineTo(flashX + 2, -9);
          ctx.lineTo(flashX + 2, -3.5);
          ctx.lineTo(flashX + 13, 0);
          ctx.lineTo(flashX + 2, 3.5);
          ctx.lineTo(flashX + 2, 9);
          ctx.lineTo(flashX + 2, 3.5);
          ctx.closePath();
          ctx.fill();

          ctx.fillStyle = sentry.owner?.isBot ? 'rgba(244, 63, 94, 0.50)' : 'rgba(251, 146, 60, 0.50)';
          ctx.beginPath();
          ctx.arc(flashX + 4, 0, 7.5, 0, Math.PI * 2);
          ctx.fill();
        }
      } finally {
        ctx.restore();
      }
    } else {
      // Zgliszcza zniszczonej wieżyczki
      ctx.fillStyle = '#1e293b';
      ctx.fillRect(sx - 10, sy - 14, 20, 8);
      ctx.fillStyle = 'rgba(100, 116, 139, 0.35)';
      ctx.beginPath();
      ctx.arc(sx + Math.sin(sentry.deathTimer * 5) * 4, sy - 20 - (2.4 - sentry.deathTimer) * 8, 8, 0, Math.PI * 2);
      ctx.fill();
    }

    // 5. PASEK HP I IDENTYFIKATOR TAKTYCZNY
    if (sentry.state === 'ACTIVE') {
      const hudY = sy - 56;
      const barW = 30;
      const barH = 3.5;
      const hpPct = Math.max(0, sentry.hp / sentry.maxHp);

      ctx.fillStyle = 'rgba(15, 23, 42, 0.85)';
      ctx.fillRect(sx - barW / 2 - 1, hudY - 1, barW + 2, barH + 2);

      let hpColor = '#22c55e';
      if (hpPct < 0.3) hpColor = '#ef4444';
      else if (hpPct < 0.6) hpColor = '#f59e0b';

      ctx.fillStyle = hpColor;
      ctx.fillRect(sx - barW / 2, hudY, barW * hpPct, barH);

      ctx.font = '700 7px monospace';
      ctx.fillStyle = sentry.owner?.isBot ? '#f43f5e' : '#00e5ff';
      ctx.textAlign = 'left';
      ctx.fillText('[MINIGUN]', sx - 17, hudY - 3);
      const lifeSec = Math.ceil(sentry.life);
      ctx.fillText(`${lifeSec}S`, sx + 11, hudY - 3);
    }
    }
  } finally {
    ctx.restore();
  }
}

/**
 * Rysuje podglad pozycji recznego stawiania wiezyczki tam, gdzie stoi gracz (100% GPU-safe).
 */
export function drawSentryPlacementPreview(ctx, player) {
  if (!ctx || !player || player.isDead || !(player.carriedSentryCount > 0)) return;
  const evalRes = evaluateSentryPlacementAtPlayer(player);
  const px = evalRes.x;
  const py = evalRes.y;
  const dir = evalRes.facing >= 0 ? 1 : -1;
  const mainCol = evalRes.canPlace ? '#22d3ee' : '#ef4444';
  const fillCol = evalRes.canPlace ? 'rgba(34, 211, 238, 0.22)' : 'rgba(239, 68, 68, 0.20)';
  const pulse = 0.65 + 0.35 * Math.sin(performance.now() * 0.01);

  ctx.save();
  try {
    ctx.globalAlpha = 0.72 * pulse;

    // Podstawa na powierzchni
    ctx.strokeStyle = mainCol;
    ctx.lineWidth = 2.0;
    ctx.beginPath();
    ctx.moveTo(px - 20, py - 2);
    ctx.lineTo(px + 20, py - 2);
    ctx.moveTo(px - 18, py - 8);
    ctx.lineTo(px - 18, py - 2);
    ctx.moveTo(px + 18, py - 8);
    ctx.lineTo(px + 18, py - 2);
    ctx.stroke();

    // Holograficzny statyw i wiezyczka
    ctx.fillStyle = fillCol;
    ctx.strokeStyle = mainCol;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(px, py - 34);
    ctx.lineTo(px - 14, py - 2);
    ctx.moveTo(px, py - 34);
    ctx.lineTo(px + 14, py - 2);
    ctx.stroke();

    ctx.fillRect(px - 12, py - 44, 24, 14);
    ctx.strokeRect(px - 12, py - 44, 24, 14);
    ctx.fillRect(px + (dir > 0 ? 10 : -32), py - 40, 22, 6);
    ctx.strokeRect(px + (dir > 0 ? 10 : -32), py - 40, 22, 6);

    // Strzalka kierunku ostrzalu
    const arrowX = px + dir * 38;
    ctx.beginPath();
    ctx.moveTo(arrowX, py - 37);
    ctx.lineTo(arrowX - dir * 7, py - 42);
    ctx.lineTo(arrowX - dir * 7, py - 32);
    ctx.closePath();
    ctx.fill();

    // Podpis taktyczny
    ctx.globalAlpha = 0.92;
    ctx.font = 'bold 8.5px monospace';
    ctx.textAlign = 'center';
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(px - 52, py - 62, 104, 13);
    ctx.fillStyle = mainCol;
    ctx.fillText(evalRes.canPlace ? '[SENTRY // OK]' : '[STAN NA ZIEMI]', px, py - 52);
  } finally {
    ctx.restore();
  }
}
