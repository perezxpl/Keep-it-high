// =========================================================================
// PICKUP/LOGIC.JS - FIZYKA LEŻĄCEJ BRONI, ZAMIANA EKWIPUNKU I PRZECHWYTYWANIE
// Standard: Zero emojis, modularyzacja ES, strict DAG
// =========================================================================

import { CONFIG, ARENA_LEFT, ARENA_RIGHT, isTouchDevice } from '../config.js';
import { WEAPONS, getWeaponAmmo, cancelReload } from '../weapons/transform.js';
import { saveStoredLoadout } from '../loadout/state.js';
import { triggerScreenShake, worldToScreen } from '../camera.js';
import { spawnRicochetSparks } from '../particles.js';
import { triggerCombatFeedBanner } from '../ui/combatFeed.js';
import { keys } from '../input/keyboardMouse.js';
import { gamepadState } from '../input/gamepad.js';
import { activeProjectiles, retrieveThrownTomahawk } from '../projectiles.js';
import { activeCarePackages, awardCarePackageLoot } from '../killstreaks/carePackage.js';
import { ARENA_PLATFORMS, customObstacles, getPlatformBounds, getPlatformSurfaceInfo } from '../obstacles.js';
import { GROUND_Y, isGroundAt, _worldPlatforms } from '../world/state.js';
import { getActiveArena } from '../arenas/index.js';
import { getRiverbankGroundY } from '../arenas/arena3/state.js';
import { pickupState, pickupPromptState } from './state.js';

/**
 * Spawnuje fizyczny przedmiot broni leżącej na ziemi z zapamiętaną liczbą naboi
 */
export function spawnDroppedWeapon(x, y, vx = 0, vy = 0, weapon = null, facing = 1, ammoState = null, owner = null) {
  if (!weapon) return null;
  const wepId = weapon.id || (typeof weapon === 'string' ? weapon : 'AK47');
  const baseWep = WEAPONS[wepId] || WEAPONS.AK47;

  // Zapamietanie dokladnej liczby naboi w momencie upadku
  let currentAmmo = baseWep.magSize || 30;
  let reserveAmmo = baseWep.reserveAmmo ?? 90;

  if (ammoState && typeof ammoState.currentAmmo === 'number') {
    currentAmmo = ammoState.currentAmmo;
    if (typeof ammoState.reserveAmmo === 'number') {
      reserveAmmo = ammoState.reserveAmmo;
    }
  } else if (owner) {
    const ownerAmmo = getWeaponAmmo(owner, baseWep);
    if (ownerAmmo) {
      currentAmmo = ownerAmmo.currentAmmo;
      reserveAmmo = ownerAmmo.reserveAmmo;
    }
  }

  const dropFacing = (facing === -1) ? -1 : 1;
  const baseVx = (typeof vx === 'number' && !isNaN(vx)) ? vx : 0;
  const initialVx = baseVx * 0.25 + dropFacing * (1.2 + Math.random() * 0.8);

  const baseVy = (typeof vy === 'number' && !isNaN(vy)) ? vy : 0;
  let initialVy = 1.0 + Math.random() * 0.8;
  if (baseVy < -1.0) {
    // Przy silnym wybuchu lub odrzucie minimalny, bezpieczny impuls (max 2 px/frame)
    initialVy = Math.max(-2.0, baseVy * 0.20) + 0.5;
  } else if (baseVy > 0) {
    initialVy = Math.min(8.0, baseVy * 0.40 + 1.0);
  }

  const posX = (typeof x === 'number' && !isNaN(x)) ? x : 500;
  const posY = (typeof y === 'number' && !isNaN(y)) ? y : 500;

  const dropObj = {
    id: `dropped_${Date.now()}_${Math.floor(Math.random() * 10000)}`,
    weaponId: wepId,
    weapon: baseWep,
    name: baseWep.name || wepId,
    fullName: baseWep.fullName || baseWep.name || wepId,
    isMelee: !!baseWep.isMelee,
    x: posX,
    y: posY,
    startY: posY,
    vx: initialVx,
    vy: initialVy,
    rot: 0,
    vRot: (Math.random() * 0.16 + 0.08) * dropFacing,
    facing: dropFacing,
    bounces: 0,
    isGrounded: false,
    stuckPlatform: null,
    stuckOffsetX: 0,
    currentAmmo: Math.max(0, currentAmmo),
    reserveAmmo: Math.max(0, reserveAmmo),
    magSize: baseWep.magSize || 30,
    life: 15.0, // 15 sekund trwania w swiecie gry przed zniknieciem
    maxLife: 15.0,
    pickupRadius: 66
  };

  if (owner && owner.isDead) {
    owner._droppedWeaponThisDeath = true;
  }

  pickupState.droppedWeapons.push(dropObj);
  if (pickupState.droppedWeapons.length > pickupState.maxDroppedWeapons) {
    pickupState.droppedWeapons.shift();
  }

  return dropObj;
}

/**
 * Wykonuje zamiane posiadanej broni na bron lezaca
 */
export function performWeaponSwap(player, droppedWeapon) {
  if (!player || player.isDead || !droppedWeapon) return false;
  if (!player.loadout?.pocket1?.slots) return false;

  const currentWep = player.currentWeapon || WEAPONS.AK47;
  const currentWepId = currentWep.id || 'AK47';

  // 1. Zapis stanu amunicji posiadanej broni przed jej upuszczeniem
  const oldAmmo = getWeaponAmmo(player, currentWep);
  const oldMagAmmo = oldAmmo ? oldAmmo.currentAmmo : (currentWep.magSize || 30);
  const oldResAmmo = oldAmmo ? oldAmmo.reserveAmmo : (currentWep.reserveAmmo ?? 90);

  // 2. Upuszczenie posiadanej broni pod nogi gracza (z naturalnej wysokosci pasa w dol)
  spawnDroppedWeapon(
    player.x + (player.w || 24) * 0.5,
    player.y + (player.h ? player.h * 0.5 : 35),
    (player.facing || 1) * 1.5,
    1.2,
    currentWep,
    player.facing || 1,
    { currentAmmo: oldMagAmmo, reserveAmmo: oldResAmmo },
    player
  );

  // 3. Wstawienie nowo podniesionej broni do aktywnego slotu kieszeni 1
  const activeIdx = Math.max(0, Math.min(2, player.loadout.pocket1.activeSlotIndex || 0));
  player.loadout.pocket1.slots[activeIdx] = droppedWeapon.weaponId;

  // 4. Natychmiastowe wyposazenie nowej broni w rece gracza
  const targetWep = droppedWeapon.weapon || WEAPONS[droppedWeapon.weaponId] || WEAPONS.AK47;
  cancelReload(player, player.currentWeapon);
  player.currentWeapon = targetWep;
  if (!targetWep.isMelee && targetWep.id !== 'GRENADE') {
    player._previousFirearm = targetWep;
  }
  player.isHolstered = false;

  // 5. Przywrocenie zapamietanej liczby naboi z podniesionego egzemplarza
  const newAmmo = getWeaponAmmo(player, targetWep);
  if (newAmmo) {
    newAmmo.currentAmmo = droppedWeapon.currentAmmo;
    newAmmo.reserveAmmo = droppedWeapon.reserveAmmo;
    newAmmo.isReloading = false;
    newAmmo.reloadTimer = 0;
  }

  // 6. Reset timera przeladowania na ciele postaci
  player.isReloading = false;
  player.reloadTimer = 0;
  player.reloadProgress = 0;
  player.shootTimer = 12; // krotkie opoznienie gotowosci po przelaczeniu

  // 7. Usuniecie podniesionego egzemplarza ze swiata
  const dropIdx = pickupState.droppedWeapons.indexOf(droppedWeapon);
  if (dropIdx !== -1) {
    pickupState.droppedWeapons.splice(dropIdx, 1);
  }

  // 8. Podniesiona bron jest tymczasowa w danym zyciu - nie nadpisujemy trwalej zbrojowni w localStorage

  // 9. Efekty wizualne i dzwiekowe oraz powiadomienie na banerze
  triggerScreenShake(2.0);
  spawnRicochetSparks(player.x + (player.w || 24) * 0.5, player.y + 24, 0, -1, 6);
  const ammoBadge = targetWep.isMelee ? 'BIAŁA' : `${newAmmo?.currentAmmo ?? 0}/${newAmmo?.reserveAmmo ?? 0}`;
  triggerCombatFeedBanner('KILL', `[BROŃ] PODNIESIONO ${droppedWeapon.fullName} (${ammoBadge})`);

  return true;
}

/**
 * Podniesienie lezacego toporka tomahawk przez gracza
 */
export function performTomahawkPickup(player, tomahawk) {
  if (!player || !tomahawk) return false;
  return retrieveThrownTomahawk(tomahawk, player);
}

/**
 * Przechwycenie zrzutu zaopatrzenia (Care Package)
 */
export function performCarePackageCapture(player, crate) {
  if (!player || !crate) return false;
  crate.captureProgress = 1.0;
  awardCarePackageLoot(crate, player, player);
  return true;
}

function resolveArenaKey() {
  const curArena = (typeof getActiveArena === 'function') ? getActiveArena() : null;
  const aId = curArena?.id || (typeof window !== 'undefined' && window.activeArenaId) || '';
  if (aId === 'arena-1' || aId === 'ARENA_1' || aId === 'HALLELUJAH_MOUNTAINS') return 'A1';
  if (aId === 'arena-2' || aId === 'ARENA_2' || aId === 'ARENA_2_SECTOR_X' || aId === 'ARENA_2_PANDORA') return 'A2';
  if (aId === 'arena-3' || aId === 'ARENA_3' || aId === 'ARENA_FOUNDRY') return 'A3';
  if (aId === 'arena-4' || aId === 'ARENA_4' || aId === 'OBSIDIAN_CALDERA' || aId === 'CALDERA') return 'A4';
  if (aId === 'arena-5' || aId === 'ARENA_5' || aId === 'PREFAB_TOWER') return 'A5';
  return 'DEFAULT';
}

function getActivePlatformsList() {
  if (typeof window !== 'undefined' && Array.isArray(window.ARENA_PLATFORMS)) {
    return window.ARENA_PLATFORMS;
  }
  if (Array.isArray(ARENA_PLATFORMS) && ARENA_PLATFORMS.length > 0) {
    return ARENA_PLATFORMS;
  }
  return Array.isArray(_worldPlatforms) ? _worldPlatforms : [];
}

function hasSolidFloorAt(arenaKey, x) {
  if (arenaKey === 'A1' || arenaKey === 'A2' || arenaKey === 'A4') return false;
  if (arenaKey === 'A3') return (x <= 1750 || x >= 2650);
  if (arenaKey === 'A5') return (x >= -40 && x <= 1640);
  return (typeof isGroundAt === 'function') ? isGroundAt(x) : true;
}

function isPlatformSupportValid(plat, arenaKey, activePlats, activeObs) {
  if (!plat || plat.isDestroyed || plat.destroyed || plat.crumbling || plat.exploded || plat.solid === false || plat.isWall) {
    return false;
  }
  if (plat.isCrossbar || plat.id?.startsWith('crossbar')) return false;
  if (plat.isCeiling || plat.isHanging || plat.id?.startsWith('ceil_') || plat.id?.startsWith('ceiling')) return false;
  if (arenaKey === 'A3' && (
    plat.id === 'ground_left' ||
    plat.id === 'ground_right' ||
    plat.id === 'riverbank_left_oval' ||
    plat.id === 'riverbank_right_oval'
  )) {
    return false;
  }
  const inPlats = Array.isArray(activePlats) && activePlats.includes(plat);
  const inObs = Array.isArray(activeObs) && activeObs.includes(plat);
  return inPlats || inObs;
}

function resolvePlatformSupportSurface(plat, x, baseGroundY) {
  if (!plat) return null;
  const bounds = (typeof getPlatformBounds === 'function') ? getPlatformBounds(plat) : null;
  const minX = (bounds && typeof bounds.minX === 'number')
    ? bounds.minX
    : ((plat.x !== undefined) ? plat.x : 0);
  const maxX = (bounds && typeof bounds.maxX === 'number')
    ? bounds.maxX
    : (minX + (plat.w !== undefined ? plat.w : (plat.width || 0)));

  if (x < minX - 4 || x > maxX + 4) return null;

  const info = (typeof getPlatformSurfaceInfo === 'function')
    ? getPlatformSurfaceInfo(plat, x, baseGroundY)
    : {
        surfaceY: (plat.y !== undefined) ? plat.y : (baseGroundY - (plat.relY || 0)),
        slope: 0,
        angle: 0
      };
  if (!info || typeof info.surfaceY !== 'number' || Number.isNaN(info.surfaceY)) {
    return null;
  }
  return info;
}

function collectSurfaceCandidates(activePlats, activeObs) {
  const out = [];
  if (Array.isArray(activePlats)) {
    for (let i = 0; i < activePlats.length; i++) out.push(activePlats[i]);
  }
  if (Array.isArray(activeObs)) {
    for (let i = 0; i < activeObs.length; i++) out.push(activeObs[i]);
  }
  return out;
}

/**
 * Oblicza wlasciwa wysokosc podloza dla aktywnej areny pod dana wspolrzedna X
 */
export function getArenaGroundYAt(x) {
  const curArena = (typeof getActiveArena === 'function') ? getActiveArena() : null;
  const arenaKey = resolveArenaKey();

  if (arenaKey === 'A1') {
    return (curArena && typeof curArena.abyssDeathY === 'number') ? curArena.abyssDeathY : 3960;
  }
  if (arenaKey === 'A3') {
    return (typeof getRiverbankGroundY === 'function') ? getRiverbankGroundY(x) : 900;
  }
  if (arenaKey === 'A4') {
    return (curArena && typeof curArena.mainDeckY === 'number') ? curArena.mainDeckY : 1040;
  }
  if (arenaKey === 'A5') {
    if (curArena && typeof curArena.mainDeckY === 'number') {
      return curArena.mainDeckY;
    }
    if (typeof window !== 'undefined' && typeof window.arena5State?.currentFloorY === 'number') {
      return window.arena5State.currentFloorY;
    }
    return 1200;
  }
  if (arenaKey === 'A2') {
    return (typeof curArena?.acidSurge?.currentY === 'number')
      ? (curArena.acidSurge.currentY - 10)
      : (curArena?.hazardZoneY ?? 1440);
  }
  return GROUND_Y || 1000;
}

/**
 * Zwraca poziom najblizszej powierzchni pod obiektem (platforma lub podloze areny)
 */
export function getGroundSurfaceBelow(x, currentY, startY = null) {
  const activePlats = getActivePlatformsList();
  const activeObs = Array.isArray(customObstacles) ? customObstacles : [];
  const arenaKey = resolveArenaKey();

  const baseGroundY = getArenaGroundYAt(x);
  const hasGround = hasSolidFloorAt(arenaKey, x);
  let surfaceY = hasGround ? (baseGroundY - 4) : (baseGroundY + 1200);

  const candidates = collectSurfaceCandidates(activePlats, activeObs);
  for (const plat of candidates) {
    if (!isPlatformSupportValid(plat, arenaKey, activePlats, activeObs)) continue;
    const surf = resolvePlatformSupportSurface(plat, x, baseGroundY);
    if (!surf) continue;
    const isOneWay = Boolean(plat.oneWay || plat.isDropThrough);
    if (isOneWay && typeof startY === 'number' && surf.surfaceY < startY - 10) continue;
    if (surf.surfaceY >= currentY - 8 && (surf.surfaceY - 4) < surfaceY) {
      surfaceY = surf.surfaceY - 4;
    }
  }

  return surfaceY;
}

/**
 * Glowna petla aktualizacji fizyki lezacej broni i interakcji z graczem
 */
export function updatePickups(dt = (1 / 60), player = null, combatants = [], camera = null) {
  const safeDt = (typeof dt === 'number' && dt > 0 && dt < 1) ? dt : (1 / 60);

  // 1. Aktualizacja fizyki upuszczonych broni w swiecie
  const activePlats = getActivePlatformsList();
  const activeObs = Array.isArray(customObstacles) ? customObstacles : [];
  const arenaKey = resolveArenaKey();
  const curArena = (typeof getActiveArena === 'function') ? getActiveArena() : null;
  const surfaceCandidates = collectSurfaceCandidates(activePlats, activeObs);

  for (let i = pickupState.droppedWeapons.length - 1; i >= 0; i--) {
    const dw = pickupState.droppedWeapons[i];
    dw.life -= safeDt;

    if (dw.isGrounded) {
      if (dw.stuckPlatform) {
        if (!isPlatformSupportValid(dw.stuckPlatform, arenaKey, activePlats, activeObs)) {
          dw.isGrounded = false;
          dw.stuckPlatform = null;
          dw.vy = 1.0;
        } else {
          // Synchronizacja z poruszajaca sie, pochyłą lub obracajaca platforma (np. rampy A2/A3/A4, klocki A5)
          const platX = (dw.stuckPlatform.x !== undefined) ? dw.stuckPlatform.x : 0;
          if (typeof dw._lastPlatX === 'number' && platX !== dw._lastPlatX) {
            dw.x = platX + dw.stuckOffsetX;
          }
          dw._lastPlatX = platX;

          const baseGround = getArenaGroundYAt(dw.x);
          const surf = resolvePlatformSupportSurface(dw.stuckPlatform, dw.x, baseGround);
          if (!surf) {
            dw.isGrounded = false;
            dw.stuckPlatform = null;
            dw.vy = 1.0;
          } else {
            const targetY = surf.surfaceY - 4;
            if (targetY - dw.y > 14) {
              dw.isGrounded = false;
              dw.stuckPlatform = null;
              dw.vy = 1.0;
            } else {
              dw.y = targetY;
              dw.rot = (Math.abs(surf.angle) <= 0.7) ? surf.angle : 0;
            }
          }
        }
      } else {
        const hasGround = hasSolidFloorAt(arenaKey, dw.x);
        const expectedFloorY = getArenaGroundYAt(dw.x) - 4;
        if (!hasGround || (expectedFloorY - dw.y) > 4) {
          dw.isGrounded = false;
          dw.vy = 1.5;
        } else {
          dw.y = expectedFloorY;
        }
      }
    } else {
      const prevY = dw.y;
      // Zwiekszona, dynamiczna grawitacja - szybki, naturalny upadek broni na podloze
      dw.vy += (CONFIG.GRAVITY || 0.38) * 1.5;
      if (dw.vy > 16.0) dw.vy = 16.0;
      dw.vx *= 0.96;
      dw.x += dw.vx;
      dw.y += dw.vy;
      dw.rot += dw.vRot;

      const baseGroundY = getArenaGroundYAt(dw.x);
      let riverbankSlope = 0;
      if (arenaKey === 'A3' && typeof getRiverbankGroundY === 'function') {
        riverbankSlope = (getRiverbankGroundY(dw.x + 4) - getRiverbankGroundY(dw.x - 4)) / 8;
      }

      const hasGround = hasSolidFloorAt(arenaKey, dw.x);
      let landed = false;
      let floorY = hasGround ? (baseGroundY - 4) : (baseGroundY + 1200);
      let hitPlat = null;
      let hitSurf = null;

      // 1. Detekcja kolizji z platformami i przeszkodami (swept collision)
      if (dw.vy > 0) {
        let highestSurfY = null;
        for (const plat of surfaceCandidates) {
          if (!isPlatformSupportValid(plat, arenaKey, activePlats, activeObs)) continue;
          const surf = resolvePlatformSupportSurface(plat, dw.x, baseGroundY);
          if (!surf) continue;

          const topY = surf.surfaceY;
          const isOneWay = Boolean(plat.oneWay || plat.isDropThrough);
          if (isOneWay && typeof dw.startY === 'number' && topY < dw.startY - 10) continue;

          const underMargin = isOneWay ? 8 : Math.max(12, Math.abs(dw.vy || 0) + 8);
          if (prevY <= topY + underMargin && dw.y >= topY - 4) {
            if (highestSurfY === null || topY < highestSurfY) {
              highestSurfY = topY;
              hitPlat = plat;
              hitSurf = surf;
            }
          }
        }

        if (highestSurfY !== null) {
          floorY = highestSurfY - 4;
          landed = true;
        }
      }

      // 2. Ladowanie na ziemi areny jesli nie trafiono platformy
      if (!landed && hasGround && dw.vy > 0) {
        const floorMargin = Math.max(12, Math.abs(dw.vy || 0) + 8);
        if (prevY <= baseGroundY + floorMargin && dw.y >= baseGroundY - 4) {
          floorY = baseGroundY - 4;
          landed = true;
          hitPlat = null;
          hitSurf = null;
        }
      }

      // 3. Obsluga ladowania i ewentualnego pojedynczego odbicia
      if (landed) {
        dw.y = floorY;
        const slopeFactor = hitSurf ? (-hitSurf.slope) : riverbankSlope;
        if (Math.abs(dw.vy) > 3.0 && dw.bounces < 1) {
          dw.vy = -Math.min(2.0, dw.vy * 0.25);
          dw.vx *= 0.50;
          if (Math.abs(slopeFactor) > 0.03) dw.vx += slopeFactor * 0.30;
          dw.vRot *= 0.35;
          dw.bounces++;
          spawnRicochetSparks(dw.x, floorY, 0, -1, 3);
        } else {
          dw.isGrounded = true;
          dw.vy = 0;
          dw.vx = 0;
          dw.vRot = 0;
          if (hitPlat) {
            const platX = (hitPlat.x !== undefined) ? hitPlat.x : 0;
            dw.stuckPlatform = hitPlat;
            dw.stuckOffsetX = dw.x - platX;
            dw._lastPlatX = platX;
            dw.rot = (hitSurf && Math.abs(hitSurf.angle) <= 0.7) ? hitSurf.angle : 0;
          } else {
            dw.stuckPlatform = null;
            dw._lastPlatX = 0;
            dw.rot = (arenaKey === 'A3' && Math.abs(riverbankSlope) > 0.03)
              ? Math.max(-0.7, Math.min(0.7, Math.atan(riverbankSlope)))
              : 0;
          }
        }
      }
    }

    const abyssRefY = (arenaKey === 'A4' && typeof curArena?.deathY === 'number')
      ? curArena.deathY
      : getArenaGroundYAt(dw.x);
    const maxAbyssOffset = (arenaKey === 'A1') ? 80 : 800;
    if (dw.life <= 0 || dw.y > abyssRefY + maxAbyssOffset) {
      pickupState.droppedWeapons.splice(i, 1);
    }
  }

  // 2. Detekcja najblizszego obiektu interaktywnego dla lokalnego gracza
  if (!player || player.isDead) {
    pickupPromptState.promptAlpha = Math.max(0, pickupPromptState.promptAlpha - safeDt * 6.0);
    if (pickupPromptState.promptAlpha <= 0) {
      pickupPromptState.currentInteractable = null;
      pickupPromptState.touchButtonBounds.active = false;
      pickupPromptState.isHoldingTouch = false;
    }
    return;
  }

  const pMidX = player.x + (player.w || 24) * 0.5;
  const pMidY = player.y + (player.h || 70) * 0.5;

  let bestTarget = null;
  let bestDist = Infinity;
  let bestType = null;

  // A. Sprawdz lezace bronie (zasieg ~66px, wylacznie uziemione na podlozu/platformie)
  for (const dw of pickupState.droppedWeapons) {
    if (!dw || dw.life <= 0 || !dw.isGrounded) continue;
    const d = Math.hypot(pMidX - dw.x, pMidY - (dw.y - 6));
    if (d <= dw.pickupRadius && d < bestDist) {
      bestDist = d;
      bestTarget = dw;
      bestType = 'WEAPON';
    }
  }

  // B. Sprawdz wbity toporek tomahawk (zasieg ~64px)
  if (Array.isArray(activeProjectiles)) {
    for (const proj of activeProjectiles) {
      if (proj && proj.type === 'TOMAHAWK' && proj.state === 'GROUNDED') {
        const d = Math.hypot(pMidX - proj.x, pMidY - proj.y);
        if (d <= (proj.pickupRadius || 62) && d < bestDist) {
          bestDist = d;
          bestTarget = proj;
          bestType = 'TOMAHAWK';
        }
      }
    }
  }

  // C. Sprawdz zrzut zaopatrzenia na ziemi (zasieg ~75px)
  if (Array.isArray(activeCarePackages)) {
    for (const crate of activeCarePackages) {
      if (crate && crate.isGrounded && !crate.isOpen) {
        const cx = crate.x + crate.w * 0.5;
        const cy = crate.y + crate.h * 0.5;
        const d = Math.hypot(pMidX - cx, pMidY - cy);
        if (d <= 75 && d < bestDist) {
          bestDist = d;
          bestTarget = crate;
          bestType = 'CARE_PACKAGE';
        }
      }
    }
  }

  // 3. Obsluga zaznaczonego kandydata do interakcji
  if (bestTarget && bestType) {
    let candidate = pickupPromptState.currentInteractable;
    if (!candidate || candidate.target !== bestTarget || candidate.type !== bestType) {
      let label = 'ZAMIEŃ';
      let sublabel = '';
      let holdDuration = 0.40;

      if (bestType === 'WEAPON') {
        label = bestTarget.name || bestTarget.fullName || 'BROŃ';
        sublabel = bestTarget.isMelee ? 'BROŃ BIAŁA' : `NABOJE: ${bestTarget.currentAmmo} / ${bestTarget.reserveAmmo}`;
        holdDuration = 0.40;
      } else if (bestType === 'TOMAHAWK') {
        label = 'TOMAHAWK';
        sublabel = 'PRZYTRZYMAJ ABY ODZYSKAĆ';
        holdDuration = 0.30;
      } else if (bestType === 'CARE_PACKAGE') {
        label = 'ZRZUT ZAOPATRZENIA';
        sublabel = 'PRZECHWYĆ SKRZYNIĘ';
        holdDuration = 1.20;
      }

      candidate = {
        type: bestType,
        target: bestTarget,
        x: bestType === 'CARE_PACKAGE' ? (bestTarget.x + bestTarget.w * 0.5) : bestTarget.x,
        y: bestType === 'CARE_PACKAGE' ? (bestTarget.y + bestTarget.h * 0.5) : bestTarget.y,
        label,
        sublabel,
        progress: (bestType === 'CARE_PACKAGE' && typeof bestTarget.captureProgress === 'number') ? bestTarget.captureProgress : 0.0,
        holdDuration
      };
      pickupPromptState.currentInteractable = candidate;
    } else {
      // Odswiezenie pozycji w czasie rzeczywistym
      candidate.x = bestType === 'CARE_PACKAGE' ? (bestTarget.x + bestTarget.w * 0.5) : bestTarget.x;
      candidate.y = bestType === 'CARE_PACKAGE' ? (bestTarget.y + bestTarget.h * 0.5) : bestTarget.y;
    }

    // Plynne pojawienie sie przycisku
    pickupPromptState.promptAlpha = Math.min(1.0, pickupPromptState.promptAlpha + safeDt * 6.5);

    // Przeliczenie pozycji na ekranie: pod bronią na PC (nie zasłania postaci) lub wyłączony pływający przycisk dla WEAPON na dotyku (zamiana na kieszeni)
    const w = (typeof window !== 'undefined') ? (window.innerWidth || 1920) : 1920;
    const h = (typeof window !== 'undefined') ? (window.innerHeight || 1080) : 1080;
    if (isTouchDevice && bestType === 'WEAPON') {
      pickupPromptState.touchButtonBounds.active = false;
    } else {
      const yOffset = (bestType === 'CARE_PACKAGE') ? -36 : 18;
      const scrPos = worldToScreen(candidate.x, candidate.y + yOffset, camera);
      const btnX = Math.max(48, Math.min(w - 48, scrPos.x));
      const btnY = Math.max(28, Math.min(h - 32, scrPos.y));

      pickupPromptState.touchButtonBounds.x = btnX;
      pickupPromptState.touchButtonBounds.y = btnY;
      pickupPromptState.touchButtonBounds.r = 21;
      pickupPromptState.touchButtonBounds.hitR = 35;
      pickupPromptState.touchButtonBounds.active = true;
    }

    // Sprawdzenie intencji przytrzymania przycisku interakcji (lub kieszeni broni palnej na dotyku)
    const isHoldingPocketSwap = !!(
      isTouchDevice &&
      bestType === 'WEAPON' &&
      typeof window !== 'undefined' &&
      window.pockets?.firearm?.active &&
      window.pockets?.firearm?.swapIntent
    );
    const isHoldingKey = !!(keys.KeyE || keys.KeyF || keys.interact);
    const isHoldingPad = !!(gamepadState.buttons && (gamepadState.buttons.west || gamepadState.buttons.south));
    const isHolding = pickupPromptState.isHoldingTouch || pickupPromptState.isHoldingMouse || isHoldingPocketSwap || isHoldingKey || isHoldingPad;

    if (isHolding) {
      candidate.progress += safeDt / candidate.holdDuration;
      if (bestType === 'CARE_PACKAGE') {
        bestTarget.captureProgress = candidate.progress;
        bestTarget.capturingEntity = player;
      }

      if (candidate.progress >= 1.0) {
        if (bestType === 'WEAPON') {
          performWeaponSwap(player, bestTarget);
          if (typeof window !== 'undefined' && window.pockets?.firearm?.swapIntent) {
            window.pockets.firearm.swapCompleted = true;
          }
        } else if (bestType === 'TOMAHAWK') {
          performTomahawkPickup(player, bestTarget);
        } else if (bestType === 'CARE_PACKAGE') {
          performCarePackageCapture(player, bestTarget);
        }
        candidate.progress = 0.0;
        pickupPromptState.isHoldingTouch = false;
        pickupPromptState.isHoldingMouse = false;
        pickupPromptState.currentInteractable = null;
        pickupPromptState.touchButtonBounds.active = false;
      }
    } else {
      candidate.progress = Math.max(0, candidate.progress - safeDt * 2.6);
      if (bestType === 'CARE_PACKAGE') {
        bestTarget.captureProgress = candidate.progress;
        if (bestTarget.captureProgress <= 0) {
          bestTarget.capturingEntity = null;
        }
      }
    }
  } else {
    // Brak kandydata w zasiegu: plynne wygaszanie
    pickupPromptState.promptAlpha = Math.max(0, pickupPromptState.promptAlpha - safeDt * 6.0);
    if (pickupPromptState.promptAlpha <= 0) {
      pickupPromptState.currentInteractable = null;
      pickupPromptState.touchButtonBounds.active = false;
      pickupPromptState.isHoldingTouch = false;
      pickupPromptState.isHoldingMouse = false;
    }
  }
}

/**
 * Obsluga zdarzenia touchstart dla dotykowego przycisku podnoszenia
 */
export function handlePickupTouchStart(touchX, touchY, touchId) {
  if (!pickupPromptState.touchButtonBounds.active || pickupPromptState.promptAlpha < 0.2) return false;
  const b = pickupPromptState.touchButtonBounds;
  const d = Math.hypot(touchX - b.x, touchY - b.y);
  if (d <= b.hitR) {
    pickupPromptState.activeTouchId = touchId;
    pickupPromptState.isHoldingTouch = true;
    return true; // Przechwycono dotyk
  }
  return false;
}

/**
 * Obsluga zdarzenia touchmove
 */
export function handlePickupTouchMove(touchX, touchY, touchId) {
  if (typeof window !== 'undefined' && window.pockets?.firearm?.swapIntent && touchId === window.pockets.firearm.id) {
    const pFarm = window.pockets.firearm;
    const dFarm = Math.hypot(touchX - pFarm.x, touchY - pFarm.y);
    if (dFarm > (pFarm.r || 30) + 28) {
      pFarm.isDragging = true;
      pFarm.swapIntent = false;
    }
    return;
  }
  if (!pickupPromptState.isHoldingTouch || touchId !== pickupPromptState.activeTouchId) return;
  const b = pickupPromptState.touchButtonBounds;
  const d = Math.hypot(touchX - b.x, touchY - b.y);
  if (d > b.hitR * 1.6) {
    pickupPromptState.isHoldingTouch = false;
    pickupPromptState.activeTouchId = null;
  }
}

/**
 * Obsluga zdarzenia touchend / touchcancel
 */
export function handlePickupTouchEnd(touchId) {
  if (touchId === pickupPromptState.activeTouchId) {
    pickupPromptState.isHoldingTouch = false;
    pickupPromptState.activeTouchId = null;
  }
}
