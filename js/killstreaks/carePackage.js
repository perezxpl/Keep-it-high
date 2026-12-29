// =============================================================================
// JS/KILLSTREAKS/CAREPACKAGE.JS - ZRZUT ZAOPATRZENIA (CARE PACKAGE)
// Moduł zrzutu skrzyń ze spadochronem, przechwytywania i przydziału łupów
// Styl: Modern Military (ZERO EMOJIS, taktyczne flary, skrzynie US-MIL)
// =============================================================================

import { isTouchDevice } from '../config.js';
import { triggerScreenShake } from '../camera.js';
import { playSound } from '../audio/index.js';
import { GROUND_Y, spawnGroundPuff, spawnJetpackSparks } from '../world/state.js';
import { ARENA_PLATFORMS, getActiveArena, activeArenaId, getPlatformSurfaceY } from '../obstacles.js';
import { getRiverbankGroundY } from '../arenas/arena3/state.js';
import { arena5State, CELL_SIZE, COLS, SHAFT_LEFT, SHAFT_RIGHT, BASE_FLOOR_Y } from '../arenas/arena5/state.js';
import { WEAPONS, getWeaponAmmo } from '../weapons/transform.js';
import { triggerCombatFeedBanner } from '../ui/combatFeed.js';
import { killstreakState, setKillstreakNotification, triggerKillstreakUnlockAnim, triggerKillstreakActivateAnim } from './state.js';
import { spawnMortarStrike, spawnAttackDrone } from './supportStrikes.js';
import { spawnSentryGun } from './sentryGun.js';
import { addDynamicLight } from '../lighting/index.js';
import { cureInfection, isZombieModeActive } from '../zombie/index.js';
import { activateJuggernautMode } from '../player/juggernaut.js';
import { isArena3ActiveForDrones, spawnShipDroneTransport } from './droneTransports.js';
import { activateArena1VtolGunship } from '../arenas/arena1/airshipCombat.js';
import {
  enqueueArena1VtolDelivery,
  registerVtolDeliveryTouchdownHandler,
  resetVtolDeliveryState,
  resolveArena1SupplyDropZone,
  findArena1GroundedSupportY
} from '../arenas/arena1/vtolDelivery.js';
import {
  drawCarePackageCrate,
  drawCargoParachute,
  spawnCarePackageTouchdownFx,
  updateCarePackageVisualFx,
  drawCarePackageVisualFx,
  resetCarePackageVisualFx,
  hasCarePackageVisualFx
} from './carePackageVisuals.js';

function getKeys() {
  if (typeof window !== 'undefined' && window.keys) return window.keys;
  return {};
}

export const activeCarePackages = [];
export const activeFlares = [];
killstreakState.activeCarePackages = activeCarePackages;

registerVtolDeliveryTouchdownHandler((drop) => {
  const crate = activeCarePackages.find(c => c && c.id === drop.crateId);
  if (!crate || crate.isOpen) return;
  crate.awaitingVtol = false;
  crate.isFalling = false;
  crate.isGrounded = true;
  crate.x = drop.dropX - crate.w * 0.5;
  crate.y = drop.dropGroundY - crate.h;
  crate.landingY = drop.dropGroundY;
  crate.parachuteAlpha = 0;
  crate.landingBounceTimer = 0.18;
  spawnGroundPuff(drop.dropX, drop.dropGroundY);
});

function isActiveArena1(curArena) {
  return !!(curArena?.id === 'arena-1' || activeArenaId === 'ARENA_1' || activeArenaId === 'arena-1' || activeArenaId === 'HALLELUJAH_MOUNTAINS');
}

function isActiveArena4(curArena) {
  return !!(curArena?.id === 'arena-4' || activeArenaId === 'ARENA_4' || activeArenaId === 'arena-4' || activeArenaId === 'ARENA_4_ORBITAL_BELT');
}

function isActiveArena5(curArena) {
  return !!(curArena?.id === 'arena-5' || activeArenaId === 'ARENA_5' || activeArenaId === 'arena-5' || activeArenaId === 'PREFAB_TOWER');
}

function hasCrateHorizontalSupport(centerX, crateW, blockLeft, blockRight) {
  if (blockRight <= blockLeft) return false;
  if (centerX < blockLeft || centerX > blockRight) return false;
  const crateLeft = centerX - crateW * 0.5;
  const crateRight = centerX + crateW * 0.5;
  const overlap = Math.min(crateRight, blockRight) - Math.max(crateLeft, blockLeft);
  return overlap >= Math.min(crateW * 0.5, blockRight - blockLeft);
}

/**
 * Oblicza wysokość powierzchni lądowania (ziemia / platforma) pod danym X
 */
export function getCarePackageSurfaceY(x, options = {}) {
  const curArena = typeof getActiveArena === 'function' ? getActiveArena() : null;
  const isA1 = (curArena?.id === 'arena-1' || activeArenaId === 'ARENA_1' || activeArenaId === 'arena-1' || activeArenaId === 'HALLELUJAH_MOUNTAINS');
  const isA2 = (curArena?.id === 'arena-2' || activeArenaId === 'ARENA_2' || activeArenaId === 'arena-2' || activeArenaId === 'ARENA_2_SECTOR_X' || activeArenaId === 'ARENA_2_PANDORA');
  const isA3 = (curArena?.id === 'arena-3' || activeArenaId === 'ARENA_3' || activeArenaId === 'arena-3' || activeArenaId === 'ARENA_FOUNDRY');
  const isA5 = isActiveArena5(curArena);

  const crateW = (typeof options.crateW === 'number' && options.crateW > 0) ? options.crateW : 38;
  const fromBottomY = (typeof options.fromBottomY === 'number') ? options.fromBottomY : null;
  const targetY = (typeof options.targetY === 'number' && isFinite(options.targetY)) ? options.targetY : null;

  let groundY = GROUND_Y || 960;
  if (isA1) {
    groundY = curArena?.abyssDeathY ?? 3960;
    if (fromBottomY !== null) {
      const a1Surf = findArena1GroundedSupportY(x, fromBottomY, crateW);
      return (typeof a1Surf === 'number') ? a1Surf : groundY;
    }
    const zone = resolveArena1SupplyDropZone(x, targetY, crateW);
    return (zone && typeof zone.y === 'number') ? zone.y : groundY;
  } else if (isA2) {
    groundY = (typeof curArena?.acidSurge?.currentY === 'number')
      ? (curArena.acidSurge.currentY - 10)
      : (curArena?.hazardZoneY ?? 1440);
  } else if (isA3) {
    groundY = (typeof getRiverbankGroundY === 'function') ? getRiverbankGroundY(x) : 1200;
  } else if (isA5) {
    groundY = (typeof arena5State?.currentFloorY === 'number')
      ? arena5State.currentFloorY
      : (curArena?.mainDeckY ?? BASE_FLOOR_Y);
  }

  let highestY = groundY;
  const plats = ARENA_PLATFORMS || [];
  for (const plat of plats) {
    if (!plat || plat.solid === false || plat.isWall || plat.intact === false || plat.isVine) continue;
    if (typeof plat.hp === 'number' && plat.hp <= 0) continue;
    if (plat.cellRef && (plat.cellRef.hp <= 0 || plat.cellRef.isFalling)) continue;
    if (isA3 && (plat.id === 'ground_left' || plat.id === 'ground_right' || plat.id === 'riverbank_left_oval' || plat.id === 'riverbank_right_oval')) continue;

    let blockLeft = plat.x;
    let blockRight = blockLeft + (plat.w ?? plat.width ?? 0);
    if (plat.isClosedPolygon && Array.isArray(plat.surfacePoints) && plat.surfacePoints.length >= 2) {
      blockLeft = Math.min(plat.surfacePoints[0].x, plat.surfacePoints[plat.surfacePoints.length - 1].x);
      blockRight = Math.max(plat.surfacePoints[0].x, plat.surfacePoints[plat.surfacePoints.length - 1].x);
    }
    if (!hasCrateHorizontalSupport(x, crateW, blockLeft, blockRight)) continue;

    const topY = ((plat.isClosedPolygon || plat.surfacePoints) && typeof getPlatformSurfaceY === 'function')
      ? getPlatformSurfaceY(plat, x, groundY)
      : ((plat.y !== undefined) ? plat.y : (groundY - (plat.relY || 0)));
    if (typeof topY === 'number' && !isNaN(topY) && topY > 80) {
      if (fromBottomY !== null) {
        if (topY >= fromBottomY - 6 && topY < highestY) {
          highestY = topY;
        }
      } else if (targetY !== null) {
        if (topY >= targetY - 40 && topY < highestY) {
          highestY = topY;
        }
      } else if (topY < highestY) {
        highestY = topY;
      }
    }
  }

  if (isA5 && arena5State?.gridRows) {
    const minRow = arena5State.minFloorRow || 0;
    const maxRow = (arena5State.highestRowIndex || 0) + 4;
    const col = Math.max(0, Math.min(COLS - 1, Math.floor((x - SHAFT_LEFT) / CELL_SIZE)));
    for (let r = minRow; r <= maxRow; r++) {
      const rowData = arena5State.gridRows.get(r);
      const cell = rowData ? rowData[col] : null;
      if (!cell || cell.hp <= 0 || cell.isFalling) continue;
      const cellW = cell.w || CELL_SIZE;
      if (!hasCrateHorizontalSupport(x, crateW, cell.x, cell.x + cellW)) continue;
      const topY = cell.y;
      if (typeof topY === 'number' && !isNaN(topY) && topY > 80) {
        if (fromBottomY !== null) {
          if (topY >= fromBottomY - 6 && topY < highestY) {
            highestY = topY;
          }
        } else if (targetY !== null) {
          if (topY >= targetY - 40 && topY < highestY) {
            highestY = topY;
          }
        } else if (topY < highestY) {
          highestY = topY;
        }
      }
    }
  }

  return highestY;
}

function resolveCarePackageSideCollisions(crate, prevBottomY) {
  const curArena = typeof getActiveArena === 'function' ? getActiveArena() : null;
  const isA5 = isActiveArena5(curArena);
  const blocks = [];

  const plats = ARENA_PLATFORMS || [];
  for (const plat of plats) {
    if (!plat || plat.solid === false || plat.isWall || plat.intact === false || plat.isVine || plat.isClosedPolygon) continue;
    if (!plat.isA5Block && !plat.isCover) continue;
    if (typeof plat.hp === 'number' && plat.hp <= 0) continue;
    if (plat.cellRef && (plat.cellRef.hp <= 0 || plat.cellRef.isFalling)) continue;
    const w = plat.w ?? plat.width ?? 0;
    const h = plat.h ?? plat.height ?? plat.thickness ?? 0;
    if (w <= 0 || h <= 0 || typeof plat.y !== 'number') continue;
    blocks.push({ left: plat.x, right: plat.x + w, top: plat.y, bottom: plat.y + h });
  }

  if (isA5 && arena5State?.gridRows) {
    const minRow = arena5State.minFloorRow || 0;
    const maxRow = (arena5State.highestRowIndex || 0) + 4;
    for (let r = minRow; r <= maxRow; r++) {
      const rowData = arena5State.gridRows.get(r);
      if (!rowData) continue;
      for (let c = 0; c < COLS; c++) {
        const cell = rowData[c];
        if (!cell || cell.hp <= 0 || cell.isFalling) continue;
        const cw = cell.w || CELL_SIZE;
        const ch = cell.h || CELL_SIZE;
        blocks.push({ left: cell.x, right: cell.x + cw, top: cell.y, bottom: cell.y + ch });
      }
    }
  }

  for (const blk of blocks) {
    if (blk.top < prevBottomY - 2 && blk.bottom > crate.y + 2) {
      const cx = crate.x + crate.w * 0.5;
      if (cx < blk.left && crate.x + crate.w > blk.left) {
        crate.x = blk.left - crate.w;
      } else if (cx > blk.right && crate.x < blk.right) {
        crate.x = blk.right;
      }
    }
  }

  if (isA5) {
    crate.x = Math.max(SHAFT_LEFT + 2, Math.min(SHAFT_RIGHT - crate.w - 2, crate.x));
  }
}

/**
 * Inicjalizacja / reset modułu skrzyń zrzutowych
 */
export function initCarePackages() {
  activeCarePackages.length = 0;
  activeFlares.length = 0;
  resetVtolDeliveryState();
  resetCarePackageVisualFx();
}

/**
 * Tworzy nowy zrzut zaopatrzenia w wybranym punkcie X
 * @param {object} owner - podmiot wzywający (np. gracz)
 * @param {number} targetX - docelowa pozycja X na mapie
 */
export function spawnCarePackage(owner, targetX, options = {}) {
  const safeX = (typeof targetX === 'number' && !isNaN(targetX)) ? targetX : 500;
  const packageType = (options.packageType === 'SENTRY_GUN') ? 'SENTRY_GUN' : 'STANDARD';
  const targetY = (typeof options.targetY === 'number' && isFinite(options.targetY)) ? options.targetY : null;
  const curArena = typeof getActiveArena === 'function' ? getActiveArena() : null;
  const isA1 = isActiveArena1(curArena);

  const crateId = options.crateId || `cp_${Date.now()}_${Math.floor(Math.random() * 1000)}`;

  if (isA1) {
    const refY = (targetY !== null)
      ? targetY
      : ((owner && typeof owner.y === 'number') ? (owner.y + (owner.h || 70)) : null);
    const dropInfo = enqueueArena1VtolDelivery({
      crateId,
      packageType,
      rawX: safeX,
      rawY: refY,
      owner
    });

    const crate = {
      id: crateId,
      packageType,
      owner,
      x: dropInfo.dropX - 19,
      y: dropInfo.dropGroundY - 28,
      w: 38,
      h: 28,
      vy: 0,
      awaitingDrone: false,
      awaitingVtol: true,
      isFalling: false,
      isGrounded: false,
      parachuteAlpha: 1.0,
      swayTimer: Math.random() * Math.PI * 2,
      captureProgress: 0.0,
      capturingEntity: null,
      isOpen: false,
      openedTimer: 0,
      floatingNotice: null,
      landingY: dropInfo.dropGroundY,
      minLandingY: null
    };
    activeCarePackages.push(crate);

    if (owner && !owner.isBot && !owner.isRemote) {
      triggerCombatFeedBanner(
        'KILL',
        packageType === 'SENTRY_GUN'
          ? '[SENTRY] FLARA AKTYWNA - VTOL DOSTARCZA PACZKE Z WIEZYCZKA'
          : '[ZRZUT] FLARA TAKTYCZNA AKTYWNA - VTOL W DRODZE'
      );
    }

    const isHost = (typeof window !== 'undefined' && typeof window.isMatchHost === 'function') ? window.isMatchHost() : true;
    if (!options.fromNetwork && owner && !owner.isRemote && (!owner.isBot || isHost)) {
      if (typeof window !== 'undefined' && typeof window.sendKillstreakEvent === 'function') {
        window.sendKillstreakEvent({
          subType: 'CARE_PACKAGE',
          crateId,
          packageType,
          targetX: Math.round(dropInfo.dropX),
          targetY: Math.round(dropInfo.dropGroundY)
        }, owner);
      }
    }
    return crate;
  }

  const landingY = getCarePackageSurfaceY(safeX, { crateW: 38, targetY });

  // 1. Dodanie flary dymnej na podłożu
  activeFlares.push({
    id: `flare_${crateId}`,
    crateId,
    packageType,
    x: safeX,
    y: landingY,
    timer: 16.0,
    extinguishing: false,
    particles: []
  });

  // 2. Utworzenie skrzyni (na Arenie 3 dostarczanej przez drona transportowego z okrętu)
  const shipDelivery = isArena3ActiveForDrones();
  const dropAltitudeY = Math.max(95, landingY - (shipDelivery ? 255 : 480));
  const crate = {
    id: crateId,
    packageType,
    owner,
    x: safeX - 19,
    y: dropAltitudeY,
    w: 38,
    h: 28,
    vy: shipDelivery ? 3.4 : 2.8,
    awaitingDrone: shipDelivery,
    awaitingVtol: false,
    isFalling: !shipDelivery,
    isGrounded: false,
    parachuteAlpha: 1.0,
    deployProgress: 0.0,
    landingBounceTimer: 0,
    swayTimer: Math.random() * Math.PI * 2,
    captureProgress: 0.0,
    capturingEntity: null,
    isOpen: false,
    openedTimer: 0,
    floatingNotice: null,
    landingY,
    minLandingY: (targetY !== null) ? (targetY - 40) : null
  };
  activeCarePackages.push(crate);

  if (shipDelivery) {
    spawnShipDroneTransport({
      cargoType: packageType === 'SENTRY_GUN' ? 'SENTRY' : 'CRATE',
      showTurret: false,
      targetX: safeX,
      targetY: dropAltitudeY - 15,
      approachDuration: 1.25,
      returnDuration: 1.05,
      arcLift: 135,
      returnOnArrive: true,
      owner,
      onArrive: (tr) => {
        crate.awaitingDrone = false;
        crate.isFalling = true;
        crate.x = tr.x - crate.w * 0.5;
        crate.y = tr.y + 15;
      }
    });
  }

  if (owner && !owner.isBot && !owner.isRemote) {
    triggerCombatFeedBanner(
      'KILL',
      packageType === 'SENTRY_GUN'
        ? '[SENTRY] FLARA AKTYWNA - PACZKA Z WIEZYCZKA W DRODZE'
        : '[ZRZUT] FLARA TAKTYCZNA AKTYWNA - SKRZYNIA W DRODZE'
    );
  }

  const isHost = (typeof window !== 'undefined' && typeof window.isMatchHost === 'function') ? window.isMatchHost() : true;
  if (!options.fromNetwork && owner && !owner.isRemote && (!owner.isBot || isHost)) {
    if (typeof window !== 'undefined' && typeof window.sendKillstreakEvent === 'function') {
      window.sendKillstreakEvent({
        subType: 'CARE_PACKAGE',
        crateId,
        packageType,
        targetX: Math.round(safeX),
        ...(targetY !== null ? { targetY: Math.round(targetY) } : {})
      }, owner);
    }
  }
  return crate;
}

/**
 * Losuje zawartość zrzutu zgodnie z zatwierdzoną tabelą nagród:
 * 35% Ciężki Pancerz (100 HP kamizelki + hełm FAST + 100 HP)
 * 25% Pełna Amunicja (wszystkie bronie na max + reset granatów)
 * 20% Nalot Moździerzowy [NALOT] (5-killstreak)
 * 12% Wieżyczka Strażnicza [SENTRY] (7-killstreak)
 * 9% Dron Bojowy [DRON] (9-killstreak wsparcia z powietrza)
 * 4% Pancerz Juggernaut [KOLOS] (11-killstreak 250 HP)
 */
export function rollCarePackageLoot() {
  const curArena = typeof getActiveArena === 'function' ? getActiveArena() : null;
  const roll = Math.random() * 100;
  if (isActiveArena1(curArena)) {
    if (roll < 28) return 'HEAVY_ARMOR';
    if (roll < 48) return 'FULL_AMMO';
    if (roll < 67) return 'MORTAR_STRIKE';
    if (roll < 79) return 'SENTRY_GUN';
    if (roll < 88) return 'ATTACK_DRONE';
    if (roll < 95) return 'VTOL_GUNSHIP'; // Rzadka nagroda 7% wylacznie na ARENA_1
    return 'JUGGERNAUT';
  }
  if (isActiveArena4(curArena)) {
    if (roll < 27) return 'HEAVY_ARMOR';
    if (roll < 46) return 'FULL_AMMO';
    if (roll < 64) return 'MORTAR_STRIKE';
    if (roll < 76) return 'SENTRY_GUN';
    if (roll < 85) return 'ATTACK_DRONE';
    if (roll < 95) return 'ORBITAL_TURRET'; // Rzadka nagroda 10% wylacznie na ARENA_4
    return 'JUGGERNAUT';
  }
  if (roll < 30) return 'HEAVY_ARMOR';
  if (roll < 52) return 'FULL_AMMO';
  if (roll < 72) return 'MORTAR_STRIKE';
  if (roll < 85) return 'SENTRY_GUN';
  if (roll < 95) return 'ATTACK_DRONE';
  return 'JUGGERNAUT';
}

/**
 * Przyznanie nagrody podmiotowi, który przechwycił zrzut
 */
export function awardCarePackageLoot(crate, recipient, player) {
  crate.isOpen = true;
  crate.isGrounded = false;
  crate.openedTimer = 2.4;

  triggerScreenShake(2.5);
  spawnJetpackSparks(crate.x + crate.w / 2, crate.y + crate.h / 2, 1, 14, ['#facc15', '#00e5ff', '#ffffff', '#22c55e'], 0, -2.5);

  const isPlayer = (recipient === player);
  const isDedicatedSentry = (crate.packageType === 'SENTRY_GUN');

  // W trybie Zombie: pierwszeństwo ma ampułka antywirusowa leczaca infekcje (z wyjatkiem dedykowanej paczki SENTRY)
  if (!isDedicatedSentry && typeof isZombieModeActive === 'function' && isZombieModeActive()) {
    if (recipient.infected || Math.random() < 0.40) {
      cureInfection(recipient);
      playSound('pickup_health', { x: crate.x + crate.w / 2, y: crate.y + crate.h / 2 });
      const label = 'AMPUŁKA ANTYDOTUM (WYLECZONO!)';
      crate.floatingNotice = { text: `[+] ${label}`, color: '#22c55e', y: crate.y - 12, alpha: 1.0 };
      if (isPlayer) {
        triggerCombatFeedBanner('KILL', `[ZRZUT] OTRZYMANO: ${label}`);
        killstreakState.recentNotification = {
          title: '[ZRZUT] ANTYWIRUS',
          text: label,
          color: '#22c55e'
        };
        killstreakState.notificationTimer = 3.5;
      } else {
        triggerCombatFeedBanner('DEATH', `[UWAGA] BOT UŻYŁ: ${label}`);
      }
      return;
    }
  }

  const loot = isDedicatedSentry ? 'SENTRY_GUN' : rollCarePackageLoot();
  const isHost = (typeof window !== 'undefined' && typeof window.isMatchHost === 'function') ? window.isMatchHost() : true;
  if (recipient && !recipient.isRemote && (!recipient.isBot || isHost)) {
    if (typeof window !== 'undefined' && typeof window.sendKillstreakEvent === 'function') {
      window.sendKillstreakEvent({
        subType: 'CARE_PACKAGE_OPENED',
        crateId: crate.id,
        loot
      }, recipient);
    }
  }

  switch (loot) {
    case 'HEAVY_ARMOR': {
      recipient.hasVest = true;
      recipient.vestHp = 100;
      recipient.vestMaxHp = 100;
      recipient.hasHelmet = true;
      recipient.helmetHits = recipient.isJuggernaut ? 3 : 2;
      recipient.hp = recipient.maxHp || 100;
      if (recipient.visuals) {
        recipient.visuals.hasVest = true;
        recipient.visuals.hasHelmet = true;
      }
      playSound('pickup_armor', { x: crate.x + crate.w / 2, y: crate.y + crate.h / 2 });

      const label = 'CIĘŻKI PANCERZ (100 HP) + HEŁM';
      crate.floatingNotice = { text: `[+] ${label}`, color: '#22c55e', y: crate.y - 12, alpha: 1.0 };

      if (isPlayer) {
        triggerCombatFeedBanner('KILL', `[ZRZUT] OTRZYMANO: ${label}`);
        killstreakState.recentNotification = {
          title: '[ZRZUT] ZAOPATRZENIE',
          text: label,
          color: '#22c55e'
        };
        killstreakState.notificationTimer = 3.5;
      } else {
        triggerCombatFeedBanner('DEATH', `[UWAGA] BOT PRZECHWYCIŁ: ${label}`);
      }
      break;
    }

    case 'FULL_AMMO': {
      for (const wepId of ['AK47', 'SHOTGUN', 'SNIPER', 'FLAMETHROWER']) {
        const ammo = getWeaponAmmo(recipient, wepId);
        if (ammo) {
          ammo.currentAmmo = ammo.magSize;
          ammo.reserveAmmo = (wepId === 'SHOTGUN' ? 64 : (wepId === 'SNIPER' ? 25 : (wepId === 'FLAMETHROWER' ? 200 : 120)));
          ammo.isReloading = false;
          ammo.reloadTimer = 0;
        }
      }
      if (recipient.grenadeCooldown !== undefined) {
        recipient.grenadeCooldown = 0;
      }
      playSound('pickup_ammo', { x: crate.x + crate.w / 2, y: crate.y + crate.h / 2 });

      const label = 'PEŁNA AMUNICJA I GRANATY';
      crate.floatingNotice = { text: `[+] ${label}`, color: '#38bdf8', y: crate.y - 12, alpha: 1.0 };

      if (isPlayer) {
        triggerCombatFeedBanner('KILL', `[ZRZUT] OTRZYMANO: ${label}`);
        killstreakState.recentNotification = {
          title: '[ZRZUT] ZAOPATRZENIE',
          text: label,
          color: '#38bdf8'
        };
        killstreakState.notificationTimer = 3.5;
      } else {
        triggerCombatFeedBanner('DEATH', `[UWAGA] BOT PRZECHWYCIŁ: ${label}`);
      }
      break;
    }

    case 'MORTAR_STRIKE': {
      const label = 'NALOT MOŹDZIERZOWY [NALOT]';
      crate.floatingNotice = { text: `[+] ${label}`, color: '#f59e0b', y: crate.y - 12, alpha: 1.0 };

      if (isPlayer) {
        killstreakState.availableStreaks.push('MORTAR_STRIKE');
        triggerKillstreakUnlockAnim('MORTAR_STRIKE');
        triggerCombatFeedBanner('KILL', `[ZRZUT] ODBLOKOWANO: ${label} [KLAWISZ 4]`);
        setKillstreakNotification('[ZRZUT] SERIA ZABÓJSTW', `${label} GOTOWY DO UŻYCIA [KLAWISZ 4]`, '#ef4444', 4.0, 'MORTAR_STRIKE');
      } else {
        spawnMortarStrike(player ? player.x : crate.x, recipient, {
          targetY: player ? (player.y + (player.h || 70)) : crate.y
        });
        triggerCombatFeedBanner('DEATH', `[UWAGA] BOT WEZWAŁ: ${label}!`);
      }
      break;
    }

    case 'SENTRY_GUN': {
      const label = 'WIEŻYCZKA STRAŻNICZA [SENTRY]';
      crate.floatingNotice = { text: `[+] ${label}`, color: '#00e5ff', y: crate.y - 12, alpha: 1.0 };

      if (recipient && !recipient.isBot) {
        recipient.carriedSentryCount = (recipient.carriedSentryCount || 0) + 1;
        if (isPlayer) {
          killstreakState.carriedSentryCount = recipient.carriedSentryCount;
          triggerKillstreakUnlockAnim('SENTRY_GUN');
          const placeHint = isTouchDevice ? '[DOTKNIJ POSTAW SENTRY]' : '[KLAWISZ B]';
          triggerCombatFeedBanner('KILL', `[SENTRY] ODEBRANO WIEZYCZKE! POSTAW GDZIE STOISZ ${placeHint}`);
          setKillstreakNotification('[SENTRY] GOTOWA DO ROZSTAWIENIA', `STAN NA POWIERZCHNI I NACISNIJ ${placeHint}`, '#38bdf8', 4.5, 'SENTRY_GUN');
        }
      } else if (recipient) {
        spawnSentryGun(recipient, recipient.x + (recipient.facing || 1) * 28, {
          targetY: recipient.y + (recipient.h || 70),
          directPlace: true
        });
        triggerCombatFeedBanner('DEATH', `[UWAGA] BOT ROZSTAWIŁ: ${label}!`);
      }
      break;
    }

    case 'ATTACK_DRONE': {
      const label = 'DRON BOJOWY [DRON] (25S)';
      crate.floatingNotice = { text: `[+] ${label}`, color: '#00e5ff', y: crate.y - 12, alpha: 1.0 };

      spawnAttackDrone(recipient);

      if (isPlayer) {
        triggerKillstreakActivateAnim('ATTACK_DRONE');
        triggerCombatFeedBanner('KILL', `[ZRZUT] WSPARCIE POWIETRZNE: ${label}`);
        setKillstreakNotification('[ZRZUT] WSPARCIE POWIETRZNE', 'DRON BOJOWY WSPIERA OPERATORA PRZEZ 25S', '#10b981', 4.0, 'ATTACK_DRONE');
      } else {
        triggerCombatFeedBanner('DEATH', `[UWAGA] BOT URUCHOMIŁ: ${label}!`);
      }
      break;
    }

    case 'VTOL_GUNSHIP': {
      const label = 'DZIALKO VTOL [#3] (30S)';
      crate.floatingNotice = { text: `[+] ${label}`, color: '#14b8a6', y: crate.y - 12, alpha: 1.0 };

      if (isPlayer) {
        killstreakState.vtolGunshipReady = (killstreakState.vtolGunshipReady || 0) + 1;
        triggerKillstreakUnlockAnim('VTOL_GUNSHIP');
        triggerCombatFeedBanner('KILL', `[ZRZUT] RZADKA NAGRODA: #3 DZIALKO VTOL! [KLAWISZ 3 / HUD]`);
        setKillstreakNotification('[ZRZUT] #3 DZIALKO VTOL', 'WSPARCIE BLISKIE VTOL (30S) GOTOWE [KLAWISZ 3]', '#14b8a6', 4.2, 'VTOL_GUNSHIP');
      } else {
        activateArena1VtolGunship(recipient);
        triggerCombatFeedBanner('DEATH', `[UWAGA] BOT WEZWAL: ${label}!`);
      }
      break;
    }

    case 'ORBITAL_TURRET': {
      const label = 'KONTROLA PLANETOIDY [#3] (12S)';
      crate.floatingNotice = { text: `[+] ${label}`, color: '#a855f7', y: crate.y - 12, alpha: 1.0 };

      if (isPlayer) {
        killstreakState.orbitalTurretReady = (killstreakState.orbitalTurretReady || 0) + 1;
        triggerKillstreakUnlockAnim('ORBITAL_TURRET');
        triggerCombatFeedBanner('KILL', '[ZRZUT] RZADKA NAGRODA: #3 KONTROLA PLANETOIDY! [TERMINAL + KLAWISZ 3]');
        setKillstreakNotification('[ZRZUT] #3 KONTROLA PLANETOIDY', 'PODEJDZ DO TERMINALA W RDZENIU [KLAWISZ 3]', '#a855f7', 4.2, 'ORBITAL_TURRET');
      } else {
        triggerCombatFeedBanner('DEATH', `[UWAGA] BOT ZDOBYL: ${label}!`);
      }
      break;
    }

    case 'JUGGERNAUT': {
      activateJuggernautMode(recipient);

      const label = 'PANCERZ JUGGERNAUT + MINIGUN [KOLOS]';
      crate.floatingNotice = { text: `[KOLOS] ${label}`, color: '#eab308', y: crate.y - 12, alpha: 1.0 };

      if (isPlayer) {
        triggerKillstreakActivateAnim('JUGGERNAUT');
        triggerCombatFeedBanner('KILL', `[ZRZUT] JACKPOT! ${label}`);
        setKillstreakNotification('[ZRZUT] PANCERZ JUGGERNAUT', 'PANCERZ EOD 250 HP + M134 MINIGUN AKTYWNE!', '#eab308', 5.0, 'JUGGERNAUT');
      } else {
        triggerCombatFeedBanner('DEATH', `[UWAGA] BOT ZDOBYŁ: ${label}!`);
      }
      break;
    }
  }
}

export function applyRemoteCarePackageOpened(data, owner) {
  if (!data || !data.crateId) return;
  const crate = activeCarePackages.find(c => c.id === data.crateId);
  if (crate && !crate.isOpen) {
    crate.isOpen = true;
    crate.isGrounded = false;
    crate.openedTimer = 2.4;
    triggerScreenShake(2.5);
    spawnJetpackSparks(crate.x + crate.w / 2, crate.y + crate.h / 2, 1, 14, ['#facc15', '#00e5ff', '#ffffff', '#22c55e'], 0, -2.5);
  }

  const lootLabels = {
    HEAVY_ARMOR: ['[+] CIĘŻKI PANCERZ + HEŁM', '#22c55e'],
    FULL_AMMO: ['[+] PEŁNA AMUNICJA', '#38bdf8'],
    MORTAR_STRIKE: ['[+] NALOT MOŹDZIERZOWY', '#f59e0b'],
    SENTRY_GUN: ['[+] WIEŻYCZKA SENTRY', '#00e5ff'],
    ATTACK_DRONE: ['[+] DRON BOJOWY', '#00e5ff'],
    VTOL_GUNSHIP: ['[+] #3 DZIALKO VTOL', '#14b8a6'],
    JUGGERNAUT: ['[KOLOS] JUGGERNAUT 250 HP', '#eab308']
  };
  const info = lootLabels[data.loot] || ['[+] ZAOPATRZENIE', '#facc15'];
  if (crate) {
    crate.floatingNotice = { text: info[0], color: info[1], y: crate.y - 12, alpha: 1.0 };
  }

  if (owner) {
    if (data.loot === 'HEAVY_ARMOR') {
      owner.hasVest = true;
      owner.vestHp = 100;
      owner.vestMaxHp = 100;
      owner.hasHelmet = true;
      owner.helmetHits = owner.isJuggernaut ? 3 : 2;
      if (owner.visuals) {
        owner.visuals.hasVest = true;
        owner.visuals.hasHelmet = true;
      }
    } else if (data.loot === 'JUGGERNAUT') {
      activateJuggernautMode(owner, { fromNetwork: true });
    }
  }
}

/**
 * Główna pętla aktualizacji fizyki, kolizji i przechwytywania zrzutów
 */
export function updateCarePackages(dt = (1 / 60), player = null, combatants = []) {
  const safeDt = (typeof dt === 'number' && dt > 0 && dt < 1) ? dt : (1 / 60);
  const isMobile = !!(
    isTouchDevice ||
    (typeof window !== 'undefined' && (window.innerWidth <= 850 || ('ontouchstart' in window) || (navigator && navigator.maxTouchPoints > 0)))
  );

  // 0. Aktualizacja efektow zapadajacego sie spadochronu i kurzu po ladowaniu
  updateCarePackageVisualFx(safeDt);

  // 1. Aktualizacja flar dymnych
  for (let i = activeFlares.length - 1; i >= 0; i--) {
    const flare = activeFlares[i];
    flare.timer -= safeDt;

    // Generowanie cząsteczek dymu flary TYLKO gdy flara jeszcze płonie (FIFO <= 36)
    if (!flare.extinguishing && flare.timer > 0) {
      const isSentryFlare = (flare.packageType === 'SENTRY_GUN');
      addDynamicLight({
        x: flare.x,
        y: flare.y - 4,
        radius: 160,
        color: isSentryFlare ? '#06b6d4' : '#ff2222',
        intensity: 0.8,
        duration: 0.08,
        flicker: true
      });

      if (Math.random() < 0.65) {
        flare.particles.push({
          x: flare.x + (Math.random() - 0.5) * 8,
          y: flare.y - 2,
          vx: (Math.random() - 0.5) * 0.45,
          vy: -Math.random() * 1.8 - 0.9,
          r: 4.5 + Math.random() * 3.5,
          alpha: 0.65
        });
        if (flare.particles.length > 36) {
          flare.particles.shift();
        }
      }
    }

    // Aktualizacja istniejących kłębów dymu (szybsze wygaszanie po wylądowaniu)
    const fadeSpeed = flare.extinguishing ? 1.4 : 0.42;
    for (let p = flare.particles.length - 1; p >= 0; p--) {
      const part = flare.particles[p];
      part.x += part.vx;
      part.y += part.vy;
      part.r += safeDt * 7.5;
      part.alpha -= safeDt * fadeSpeed;
      if (part.alpha <= 0.02) flare.particles.splice(p, 1);
    }

    if ((flare.timer <= 0 || flare.extinguishing) && flare.particles.length === 0) {
      activeFlares.splice(i, 1);
    }
  }

  // 2. Aktualizacja skrzyń zrzutowych
  for (let i = activeCarePackages.length - 1; i >= 0; i--) {
    const crate = activeCarePackages[i];
    if (crate.awaitingDrone || crate.awaitingVtol) continue;

    if (crate.isOpen) {
      crate.openedTimer -= safeDt;
      if (crate.floatingNotice) {
        crate.floatingNotice.y -= safeDt * 16;
        crate.floatingNotice.alpha = Math.max(0, crate.floatingNotice.alpha - safeDt * 0.42);
      }
      if (crate.openedTimer <= 0) {
        activeCarePackages.splice(i, 1);
      }
      continue;
    }

    if (crate.isFalling) {
      const prevBottom = crate.y + crate.h;
      if (crate.parachuteAlpha <= 0.05) {
        crate.vy = Math.min(12, (crate.vy || 0) + 0.38);
      } else {
        crate.deployProgress = Math.min(1.0, (crate.deployProgress ?? 0) + safeDt / 0.34);
      }
      crate.y += crate.vy;
      crate.swayTimer += safeDt * 2.8;

      resolveCarePackageSideCollisions(crate, prevBottom);

      // Sprawdzenie lądowania na podłożu lub platformie wyłącznie przy podejściu od góry
      const fallMinY = (typeof crate.minLandingY === 'number') ? Math.max(prevBottom, crate.minLandingY) : prevBottom;
      const surfaceY = getCarePackageSurfaceY(crate.x + crate.w / 2, {
        crateW: crate.w,
        fromBottomY: fallMinY
      });
      if (crate.y + crate.h >= surfaceY) {
        const hadChute = crate.parachuteAlpha > 0.05;
        crate.y = surfaceY - crate.h;
        crate.vy = 0;
        crate.isFalling = false;
        crate.isGrounded = true;
        crate.landingY = surfaceY;
        crate.parachuteAlpha = 0;
        crate.landingBounceTimer = 0.18;
        triggerScreenShake(3.0);
        spawnGroundPuff(crate.x + crate.w / 2, crate.y + crate.h);
        if (hadChute) {
          spawnCarePackageTouchdownFx(crate.x + crate.w * 0.5, surfaceY, crate.packageType, {
            swayAngle: Math.sin(crate.swayTimer) * 0.08
          });
        }

        // Flara natychmiast wygasa po wylądowaniu paczki
        for (const flare of activeFlares) {
          if (flare.crateId === crate.id || Math.hypot(flare.x - (crate.x + crate.w / 2), flare.y - (crate.y + crate.h)) < 75) {
            flare.extinguishing = true;
            flare.timer = 0;
          }
        }
      }
    } else if (crate.isGrounded) {
      if (crate.landingBounceTimer > 0) {
        crate.landingBounceTimer = Math.max(0, crate.landingBounceTimer - safeDt);
      }
      const supportY = getCarePackageSurfaceY(crate.x + crate.w / 2, {
        crateW: crate.w,
        fromBottomY: crate.y + crate.h - 4
      });
      if (supportY > crate.y + crate.h + 2) {
        crate.isGrounded = false;
        crate.isFalling = true;
        crate.vy = Math.max(crate.vy || 0, 1.5);
        crate.landingY = supportY;
        crate.captureProgress = 0;
        crate.capturingEntity = null;
        continue;
      } else if (Math.abs(supportY - (crate.y + crate.h)) <= 2) {
        crate.y = supportY - crate.h;
        crate.landingY = supportY;
      }

      // Wygasanie spadochronu na ziemi
      if (crate.parachuteAlpha > 0) {
        crate.parachuteAlpha = Math.max(0, crate.parachuteAlpha - safeDt * 0.7);
      }

      // Logika przechwytywania skrzyni
      let capturingEntity = null;

      // Jesli przejecie prowadzi zunifikowany system dotykowego przycisku pod postacia (updatePickups),
      // nie dublujemy przyrostu postepu i nie kasujemy go w tej klatce.
      if (crate._touchCapturing) {
        continue;
      }

      // A. Sprawdzenie gracza (klawiatura PC [E] / interact)
      if (player && !player.isDead) {
        const px = player.x + (player.w || 32) / 2;
        const py = player.y + (player.h || 58) / 2;
        const cx = crate.x + crate.w / 2;
        const cy = crate.y + crate.h / 2;
        const distToPlayer = Math.hypot(px - cx, py - cy);

        if (distToPlayer <= 68) {
          const k = getKeys();
          const isHoldingInteract = !!(k.KeyE || k.interact);
          if (isHoldingInteract) {
            capturingEntity = player;
          }
        }
      }

      // B. Sprawdzenie botów (jeśli gracz nie przechwytuje)
      const isClient = (typeof window !== 'undefined' && typeof window.isMatchClient === 'function') ? window.isMatchClient() : false;
      if (!capturingEntity) {
        const list = Array.isArray(combatants) ? combatants : [];
        for (const c of list) {
          if (!c || c === player || c.isRemote || (isClient && c.isBot) || c.isDead || c.active === false) continue;
          const bx = c.x + (c.w || 32) / 2;
          const by = c.y + (c.h || 58) / 2;
          const cx = crate.x + crate.w / 2;
          const cy = crate.y + crate.h / 2;
          if (Math.hypot(bx - cx, by - cy) <= 56) {
            capturingEntity = c;
            break;
          }
        }
      }

      if (capturingEntity) {
        crate.capturingEntity = capturingEntity;
        const speed = (capturingEntity === player) ? (1 / 1.2) : (1 / 1.8);
        crate.captureProgress += safeDt * speed;

        if (crate.captureProgress >= 1.0) {
          awardCarePackageLoot(crate, capturingEntity, player);
        }
      } else if (crate.captureProgress > 0) {
        // Stopniowy spadek paska po przerwaniu interakcji
        crate.captureProgress = Math.max(0, crate.captureProgress - safeDt * 1.4);
        crate.capturingEntity = null;
      }
    }
  }
}

/**
 * Renderowanie flar, skrzyń zrzutowych, spadochronów i pasków postępu
 */
export function drawCarePackages(ctx, camera, player) {
  if (activeFlares.length === 0 && activeCarePackages.length === 0 && !hasCarePackageVisualFx()) return;

  const isMobile = !!(
    isTouchDevice ||
    (typeof window !== 'undefined' && (window.innerWidth <= 850 || ('ontouchstart' in window) || (navigator && navigator.maxTouchPoints > 0)))
  );
  const nowSec = performance.now() * 0.001;

  ctx.save();
  try {
    // 0. Efekt odczepionej, zapadajacej sie czaszy oraz tuman kurzu po ladowaniu
    drawCarePackageVisualFx(ctx, nowSec);

    // 1. Rysowanie flar taktycznych na podłożu
    for (const flare of activeFlares) {
      const isSentryFlare = (flare.packageType === 'SENTRY_GUN');
      const smokeRgb = isSentryFlare ? '6, 182, 212' : '249, 115, 22';
      const tipCol = isSentryFlare ? '#22d3ee' : '#f97316';

      // Kłęby dymu flary
      for (const p of flare.particles) {
        ctx.fillStyle = `rgba(${smokeRgb}, ${Math.max(0, p.alpha * 0.48)})`;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
        ctx.fill();
      }

      // Cylindryczny korpus flary na ziemi
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(flare.x - 3, flare.y - 6, 6, 6);

      if (!flare.extinguishing) {
        // Palący się czubek flary
        ctx.fillStyle = tipCol;
        ctx.fillRect(flare.x - 2, flare.y - 8, 4, 3);

        // Poświata termiczna flary
        const glow = 0.5 + 0.5 * Math.sin(performance.now() * 0.015);
        ctx.fillStyle = `rgba(${smokeRgb}, ${0.15 + glow * 0.12})`;
        ctx.beginPath();
        ctx.arc(flare.x, flare.y - 6, 22, 0, Math.PI * 2);
        ctx.fill();
      } else {
        // Wypalony kikut zgaszonej flary
        ctx.fillStyle = '#334155';
        ctx.fillRect(flare.x - 2, flare.y - 7, 4, 2);
      }
    }

    // 2. Rysowanie skrzyń zrzutowych i spadochronów
    for (const crate of activeCarePackages) {
      if (crate.awaitingDrone || crate.awaitingVtol) continue;
      const isSentryCrate = (crate.packageType === 'SENTRY_GUN');
      const cx = crate.x + crate.w / 2;
      const cy = crate.y + crate.h / 2;

      // A. Rysowanie 6-panelowego spadochronu 3D (dla paczek opadajacych na ARENA_2..5)
      if (crate.isFalling && crate.parachuteAlpha > 0.05) {
        const sway = Math.sin(crate.swayTimer) * 0.085;
        drawCargoParachute(ctx, cx, crate.y, {
          scale: 1.0,
          alpha: crate.parachuteAlpha,
          packageType: crate.packageType,
          deployProgress: crate.deployProgress ?? 1.0,
          swayAngle: sway,
          time: nowSec,
          crateW: crate.w
        });
      }

      // B. Rysowanie skrzyni bojowej z pre-baked sprite'a 96x84 + zywy beacon LED + ugiecie ladowania
      if (!crate.isOpen) {
        let bounceScaleY = 1.0;
        let bounceOffsetY = 0;
        if (crate.landingBounceTimer > 0) {
          const bf = Math.min(1, crate.landingBounceTimer / 0.18);
          const squash = Math.sin(bf * Math.PI) * 0.15;
          bounceScaleY = 1.0 - squash;
          bounceOffsetY = (crate.h * 0.5) * squash;
        }
        const crateAngle = crate.isFalling ? (Math.sin(crate.swayTimer - 0.65) * 0.065) : 0;
        drawCarePackageCrate(ctx, cx, cy, crate.w, crate.h, crate.packageType, {
          scale: 1.0,
          alpha: 1.0,
          angle: crateAngle,
          bounceScaleY,
          bounceOffsetY,
          time: nowSec,
          isGrounded: crate.isGrounded,
          isFalling: crate.isFalling
        });

        // C. Rysowanie pierścienia przechwytywania (Capture HUD Ring)
        if (crate.isGrounded) {
          const px = player ? (player.x + (player.w || 32) / 2) : 0;
          const py = player ? (player.y + (player.h || 58) / 2) : 0;
          const dist = Math.hypot(px - cx, py - cy);
          const inReach = (dist <= 72);

          if (inReach || crate.captureProgress > 0) {
            const ringY = crate.y - 26;
            const radius = 15;

            ctx.beginPath();
            ctx.arc(cx, ringY, radius, 0, Math.PI * 2);
            ctx.fillStyle = 'rgba(15, 23, 42, 0.85)';
            ctx.fill();

            ctx.strokeStyle = '#334155';
            ctx.lineWidth = 2.5;
            ctx.stroke();

            if (crate.captureProgress > 0) {
              ctx.beginPath();
              ctx.arc(
                cx,
                ringY,
                radius,
                -Math.PI / 2,
                -Math.PI / 2 + Math.PI * 2 * Math.min(1.0, crate.captureProgress)
              );
              ctx.strokeStyle = '#00e5ff';
              ctx.lineWidth = 3.0;
              ctx.stroke();
            }

            ctx.font = 'bold 8px monospace';
            ctx.fillStyle = '#f8fafc';
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.fillText(`${Math.round(crate.captureProgress * 100)}%`, cx, ringY);

            ctx.font = 'bold 9px monospace';
            ctx.fillStyle = (crate.captureProgress > 0) ? '#38bdf8' : '#e2e8f0';
            const k = getKeys();
            const promptText = isMobile
              ? (crate.captureProgress > 0 ? '[PRZECHWYTYWANIE...]' : '[STAŃ BLISKO]')
              : ((k.KeyE || k.interact) ? '[PRZECHWYTYWANIE...]' : (isSentryCrate ? '[E] ODBIERZ SENTRY' : '[E] PRZECHWYĆ ZRZUT'));
            ctx.fillText(promptText, cx, ringY - 14);
          }
        }
      }

      // D. Pływające powiadomienie po otwarciu
      if (crate.floatingNotice) {
        ctx.save();
        try {
          ctx.globalAlpha = Math.max(0, crate.floatingNotice.alpha);
          ctx.font = 'bold 11px monospace';
          ctx.fillStyle = crate.floatingNotice.color || '#22c55e';
          ctx.textAlign = 'center';
          ctx.fillText(crate.floatingNotice.text, cx, crate.floatingNotice.y);
        } finally {
          ctx.restore();
        }
      }
    }
  } finally {
    ctx.restore();
  }
}
