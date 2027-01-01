// =========================================================================
// BOTCOMBAT.JS - LOADOUT, BALISTYKA, PERCEPCJA, GRANATY, KLASY I JETPACK
// Czysty modul bez importow zwrotnych do bot.js / player.js / botNavigation.js
// =========================================================================

import { WEAPONS, bullets, getWeaponAmmo, reloadWeapon, cancelReload } from './weapons/transform.js';
import { getJetpackFlamePalette } from './player/jetpack.js';
import { isDeathmatchFFA, deathmatchState, deathmatchConfig } from './deathmatch/state.js';
import { checkBotRayClear, ensureBotBrainState, isSameCombatTeam, getMuzzleBarrelBlockingDist, getArenaHorizontalWidth } from './botSensors.js';
import { explosionEffects, activeProjectiles } from './projectiles/state.js';
import { isAboveArena4TopEdge } from './arenas/arena4/layout.js';

const _ballisticsScratch = { speed: 39, gravity: 0.045, isRocket: false, isShortRange: false, maxLeadFrames: 18 };
const _leadScratch = { x: 0, y: 0, leadFrames: 0, projSpeed: 39, clamped: false };
const _explosiveSafetyOut = { safe: true, reason: 'OK' };

const BOT_PERCEPTION_RANGE_BY_WEAPON = {
  SNIPER: 1350, AK47: 1050, MINIGUN: 1050, RPG7: 1050,
  GLOCK: 920, REVOLVER: 920, SHOTGUN: 880, SAWED_OFF: 880,
  FLAMETHROWER: 880, KNIFE: 880, MACHETE: 880, AXE: 880, NANO_SABER: 880
};

function isFfaModeActive() {
  return (typeof isDeathmatchFFA === 'function' ? isDeathmatchFFA() : false) ||
    (typeof deathmatchState !== 'undefined' && deathmatchState.mode === 'FFA') ||
    (typeof deathmatchConfig !== 'undefined' && deathmatchConfig.mode === 'FFA') ||
    (typeof window !== 'undefined' && window.deathmatchState?.mode === 'FFA');
}

function getBotIndexNumber(botTarget) {
  if (typeof botTarget?.botIndex === 'number') return Math.abs(botTarget.botIndex);
  if (botTarget?.id) {
    const parsed = parseInt(String(botTarget.id).replace('bot_', ''), 10);
    if (!isNaN(parsed)) return Math.abs(parsed - 1);
  }
  return 0;
}

function isWeaponExplosive(wepOrId) {
  if (!wepOrId) return false;
  const id = typeof wepOrId === 'string' ? wepOrId : wepOrId.id;
  return id === 'RPG7' || Boolean(typeof wepOrId === 'object' && wepOrId.isRocket);
}

function isWeaponLoaded(botTarget, wepId) {
  const wep = WEAPONS[wepId];
  if (!wep) return false;
  if (wep.isMelee) return true;
  const ammo = getWeaponAmmo(botTarget, wep);
  return !ammo || (!ammo.isReloading && ammo.currentAmmo > 0);
}

function hasWeaponAnyAmmo(botTarget, wepId) {
  const wep = WEAPONS[wepId];
  if (!wep) return false;
  if (wep.isMelee) return true;
  const ammo = getWeaponAmmo(botTarget, wep);
  return !ammo || ammo.currentAmmo > 0 || ammo.reserveAmmo > 0;
}

function syncBotLoadoutSlots(botTarget, brain) {
  if (!botTarget || !brain || !Array.isArray(brain.loadout) || !botTarget.loadout?.pocket1) return;
  if (!Array.isArray(botTarget.loadout.pocket1.slots)) {
    botTarget.loadout.pocket1.slots = ['AK47', 'GLOCK', 'KNIFE'];
  }
  const len = brain.loadout.length;
  botTarget.loadout.pocket1.slots.length = len;
  for (let i = 0; i < len; i++) {
    botTarget.loadout.pocket1.slots[i] = brain.loadout[i];
  }
  botTarget.loadout.pocket1.activeSlotIndex = Math.max(0, Math.min(len - 1, brain.activeLoadoutIndex || 0));
}

function switchBotToOwnedSlot(botTarget, brain, slotIdx, cooldownFrames) {
  if (!botTarget || !brain || !Array.isArray(brain.loadout)) return false;
  if (slotIdx < 0 || slotIdx >= brain.loadout.length) return false;
  const nextId = brain.loadout[slotIdx];
  const nextWep = WEAPONS[nextId];
  if (!nextWep) return false;
  if (botTarget.currentWeapon && botTarget.currentWeapon.id !== nextId) {
    cancelReload(botTarget, botTarget.currentWeapon);
  }
  botTarget.currentWeapon = nextWep;
  if (!nextWep.isMelee && nextId !== 'GRENADE') botTarget._previousFirearm = nextWep;
  botTarget.isReloading = false;
  botTarget.reloadTimer = 0;
  botTarget.reloadProgress = 0;
  botTarget.burstShotsRemaining = 0;
  brain.activeLoadoutIndex = slotIdx;
  brain.lastObservedWeaponId = nextId;
  brain.weaponSwitchCooldown = Math.max(0, cooldownFrames || 0);
  syncBotLoadoutSlots(botTarget, brain);
  return true;
}

/**
 * Przydziela uczciwy, trwaly zestaw broni przy spawnie bota (zero magicznego wyczarowywania w walce).
 */
export function initBotFairLoadout(botTarget, role = 'ASSAULT', opts = {}) {
  if (!botTarget) return null;
  const brain = ensureBotBrainState(botTarget);
  const idx = getBotIndexNumber(botTarget);
  const normRole = String(role || botTarget.combatRole || 'ASSAULT').toUpperCase();

  let primaryId = 'AK47';
  let secondaryId = (idx % 2 === 1) ? 'REVOLVER' : 'GLOCK';
  if (normRole === 'RECON') {
    primaryId = 'SNIPER';
    secondaryId = 'GLOCK';
  } else if (normRole === 'BREACHER') {
    primaryId = 'SHOTGUN';
    secondaryId = (idx % 2 === 1) ? 'GLOCK' : 'REVOLVER';
  }

  if (opts.preserveCurrentWeapon && botTarget.currentWeapon?.id && WEAPONS[botTarget.currentWeapon.id]) {
    const curId = botTarget.currentWeapon.id;
    if (curId !== primaryId && curId !== 'GRENADE') {
      primaryId = curId;
      if (secondaryId === curId) secondaryId = (curId === 'GLOCK') ? 'REVOLVER' : 'GLOCK';
    }
  }

  if (!Array.isArray(brain.loadout)) {
    brain.loadout = [primaryId, secondaryId, 'KNIFE'];
  } else {
    brain.loadout.length = 3;
    brain.loadout[0] = primaryId;
    brain.loadout[1] = secondaryId;
    brain.loadout[2] = 'KNIFE';
  }

  brain.activeLoadoutIndex = 0;
  brain.lastObservedWeaponId = primaryId;
  brain.weaponSwitchCooldown = 0;
  botTarget.currentWeapon = WEAPONS[primaryId] || WEAPONS.AK47;
  if (!botTarget.currentWeapon.isMelee) botTarget._previousFirearm = botTarget.currentWeapon;

  if (botTarget.loadout?.pocket2) {
    const throwType = ((normRole === 'BREACHER' || normRole === 'ASSAULT') && (idx % 3 === 2)) ? 'MOLOTOV' : 'GRENADE';
    if (!Array.isArray(botTarget.loadout.pocket2.throwables)) {
      botTarget.loadout.pocket2.throwables = [throwType];
    } else {
      botTarget.loadout.pocket2.throwables[0] = throwType;
      botTarget.loadout.pocket2.throwables.length = 1;
    }
    botTarget.loadout.pocket2.activeThrowableIndex = 0;
  }

  syncBotLoadoutSlots(botTarget, brain);
  return brain.loadout;
}

/**
 * Aktualizuje aktywny slot po faktycznym podniesieniu broni z mapy.
 */
export function registerBotPickedUpWeapon(botTarget, weaponId, brainArg = null) {
  if (!botTarget || !weaponId || !WEAPONS[weaponId]) return false;
  const brain = brainArg || ensureBotBrainState(botTarget);
  if (!Array.isArray(brain.loadout) || brain.loadout.length === 0) {
    initBotFairLoadout(botTarget, botTarget.combatRole || 'ASSAULT');
  }

  const existingIdx = brain.loadout.indexOf(weaponId);
  if (existingIdx !== -1) {
    brain.activeLoadoutIndex = existingIdx;
  } else {
    const activeIdx = Math.max(0, Math.min(brain.loadout.length - 1, brain.activeLoadoutIndex || 0));
    const slotToReplace = (WEAPONS[brain.loadout[activeIdx]]?.isMelee && brain.loadout.length > 0) ? 0 : activeIdx;
    brain.loadout[slotToReplace] = weaponId;
    brain.activeLoadoutIndex = slotToReplace;
  }

  brain.lastObservedWeaponId = weaponId;
  brain.weaponSwitchCooldown = 45;
  botTarget.currentWeapon = WEAPONS[weaponId];
  if (!botTarget.currentWeapon.isMelee && weaponId !== 'GRENADE') {
    botTarget._previousFirearm = botTarget.currentWeapon;
  }
  syncBotLoadoutSlots(botTarget, brain);
  return true;
}

function scoreOwnedWeaponForRange(wepId, distToEnemy, hasLos, muzzleObstacleDist, allyNearTarget) {
  const wep = WEAPONS[wepId];
  if (!wep) return -999;
  if (wep.isMelee) return distToEnemy < 82 ? 85 : -40;
  if (wepId === 'RPG7' || wep.isRocket) {
    if (distToEnemy < 220 || muzzleObstacleDist < 125 || allyNearTarget || !hasLos) return -120;
    return distToEnemy <= 780 ? 84 : 62;
  }
  if (wepId === 'SNIPER') return distToEnemy > 500 ? 96 : (distToEnemy > 380 ? 82 : (distToEnemy > 250 ? 54 : 24));
  if (wepId === 'SHOTGUN' || wepId === 'SAWED_OFF') return distToEnemy < 165 ? 94 : (distToEnemy < 215 ? 76 : 28);
  if (wepId === 'FLAMETHROWER' || wep.isFlamethrower) return distToEnemy < 210 ? 92 : (distToEnemy < 255 ? 60 : 10);
  if (wepId === 'MINIGUN') return (distToEnemy >= 120 && distToEnemy <= 520) ? 90 : 58;
  if (wepId === 'AK47') return (distToEnemy >= 140 && distToEnemy <= 620) ? 82 : (distToEnemy < 140 ? 64 : 68);
  if (wepId === 'GLOCK' || wepId === 'REVOLVER') return distToEnemy <= 260 ? 66 : (distToEnemy <= 380 ? 58 : 44);
  return 50;
}

/**
 * Uczciwy dobor broni bota wylacznie sposrod posiadanych slotow w brain.loadout
 * z realistycznym cooldownem przelaczania i twarda ochrona przed samobojstwem z RPG-7.
 */
export function selectBotFairWeapon(botTarget, distToEnemy, opts = {}) {
  if (!botTarget) return;
  const { hasLos = true, muzzleObstacleDist = Infinity, allyNearTarget = false, diffCfg = null } = opts;
  const brain = opts.brain || ensureBotBrainState(botTarget);
  if (brain.weaponSwitchCooldown > 0) brain.weaponSwitchCooldown--;

  const curWep = botTarget.currentWeapon || WEAPONS.AK47;
  const curWepId = curWep.id || 'AK47';

  if (!Array.isArray(brain.loadout) || brain.loadout.length === 0) {
    const srcSlots = botTarget.loadout?.pocket1?.slots;
    if (Array.isArray(srcSlots) && srcSlots.length > 0) {
      brain.loadout = srcSlots.slice(0, 3).map((id) => (id && WEAPONS[id]) ? id : 'AK47');
    } else {
      brain.loadout = [curWepId, curWepId === 'GLOCK' ? 'AK47' : 'GLOCK', 'KNIFE'];
    }
    const existingIdx = brain.loadout.indexOf(curWepId);
    brain.activeLoadoutIndex = existingIdx >= 0 ? existingIdx : 0;
    brain.lastObservedWeaponId = curWepId;
  }

  // Synchronizacja gdy bron zostala przypisana z zewnatrz (np. zrzut lub test)
  if (brain.lastObservedWeaponId !== curWepId && WEAPONS[curWepId]) {
    const foundIdx = brain.loadout.indexOf(curWepId);
    if (foundIdx !== -1) {
      brain.activeLoadoutIndex = foundIdx;
    } else {
      brain.loadout[0] = curWepId;
      brain.activeLoadoutIndex = 0;
      if (isWeaponExplosive(curWepId)) {
        if (brain.loadout.length < 2) brain.loadout.push('GLOCK');
        else if (isWeaponExplosive(brain.loadout[1]) || WEAPONS[brain.loadout[1]]?.isMelee) brain.loadout[1] = 'GLOCK';
      }
      syncBotLoadoutSlots(botTarget, brain);
    }
    brain.lastObservedWeaponId = curWepId;
  }

  const switchCdFrames = diffCfg?.weaponSwitchCooldown || (diffCfg?.level === 3 ? 46 : (diffCfg?.level === 1 ? 72 : 58));
  const activeAmmo = !curWep.isMelee ? getWeaponAmmo(botTarget, curWep) : null;

  // Priorytet 1: natychmiastowa ochrona przed samobojstwem / friendly fire z RPG-7 (tylko posiadane sloty)
  if (isWeaponExplosive(curWep) && (distToEnemy < 190 || muzzleObstacleDist < 125 || allyNearTarget)) {
    let bestSafeIdx = -1;
    let bestSafeTier = -1;
    let bestSafeScore = -999;
    for (let i = 0; i < brain.loadout.length; i++) {
      const candId = brain.loadout[i];
      const candWep = WEAPONS[candId];
      if (!candWep || isWeaponExplosive(candWep)) continue;
      const tier = !candWep.isMelee
        ? (isWeaponLoaded(botTarget, candId) ? 3 : (hasWeaponAnyAmmo(botTarget, candId) ? 2 : 0))
        : 1;
      const sc = scoreOwnedWeaponForRange(candId, distToEnemy, hasLos, muzzleObstacleDist, false);
      if (tier > bestSafeTier || (tier === bestSafeTier && sc > bestSafeScore)) {
        bestSafeTier = tier;
        bestSafeScore = sc;
        bestSafeIdx = i;
      }
    }
    if (bestSafeIdx !== -1) switchBotToOwnedSlot(botTarget, brain, bestSafeIdx, 50);
  } else if (brain.weaponSwitchCooldown <= 0) {
    // Priorytet 2: pusty magazynek lub przeladowanie pod bliskim ostrzalem z LOS -> bron zapasowa z loadoutu
    const magEmptyOrReloading = !!(!curWep.isMelee && ((activeAmmo && activeAmmo.currentAmmo <= 0) || botTarget.isReloading));
    let switched = false;
    if (magEmptyOrReloading && hasLos && distToEnemy < 320) {
      let bestBackupIdx = -1;
      let bestBackupScore = -999;
      for (let i = 0; i < brain.loadout.length; i++) {
        if (i === brain.activeLoadoutIndex) continue;
        const candId = brain.loadout[i];
        const candWep = WEAPONS[candId];
        if (!candWep || candWep.isMelee || !isWeaponLoaded(botTarget, candId)) continue;
        if (isWeaponExplosive(candWep) && (distToEnemy < 220 || muzzleObstacleDist < 125 || allyNearTarget)) continue;
        const sc = scoreOwnedWeaponForRange(candId, distToEnemy, hasLos, muzzleObstacleDist, allyNearTarget);
        if (sc > bestBackupScore) { bestBackupScore = sc; bestBackupIdx = i; }
      }
      if (bestBackupIdx !== -1) switched = switchBotToOwnedSlot(botTarget, brain, bestBackupIdx, switchCdFrames);
    }

    // Priorytet 3: optymalizacja dystansu wylacznie w ramach posiadanych slotow z histereza +14
    if (!switched && isFinite(distToEnemy)) {
      const curScore = scoreOwnedWeaponForRange(curWepId, distToEnemy, hasLos, muzzleObstacleDist, allyNearTarget) + 14;
      let bestIdx = brain.activeLoadoutIndex;
      let bestScore = curScore;
      for (let i = 0; i < brain.loadout.length; i++) {
        if (i === brain.activeLoadoutIndex) continue;
        const candId = brain.loadout[i];
        const candWep = WEAPONS[candId];
        if (!candWep || (!candWep.isMelee && !isWeaponLoaded(botTarget, candId))) continue;
        if (isWeaponExplosive(candWep) && (distToEnemy < 220 || muzzleObstacleDist < 125 || allyNearTarget)) continue;
        const sc = scoreOwnedWeaponForRange(candId, distToEnemy, hasLos, muzzleObstacleDist, allyNearTarget);
        if (sc > bestScore) { bestScore = sc; bestIdx = i; }
      }
      if (bestIdx !== brain.activeLoadoutIndex) switchBotToOwnedSlot(botTarget, brain, bestIdx, switchCdFrames);
    }
  }

  // Aktywne przeladowanie za oslona lub przy pustym magazynku
  const activeWep = botTarget.currentWeapon;
  if (activeWep && !activeWep.isMelee && !botTarget.isReloading) {
    const ammo = getWeaponAmmo(botTarget, activeWep);
    if (ammo && ammo.reserveAmmo > 0) {
      const magCap = activeWep.magSize || 12;
      if (ammo.currentAmmo <= 0 || (!hasLos && ammo.currentAmmo < magCap * 0.45)) {
        reloadWeapon(botTarget, activeWep);
      }
    }
  }
}

/**
 * Zwraca parametry balistyczne aktywnej broni bezalokacyjnie.
 */
export function getWeaponBallistics(weapon) {
  const wep = weapon || WEAPONS.AK47;
  const id = wep.id || 'AK47';
  const speed = (typeof wep.bulletSpeed === 'number' && wep.bulletSpeed > 1) ? wep.bulletSpeed : 39;
  const gravity = (typeof wep.gravity === 'number') ? wep.gravity : 0.045;
  const isRocket = Boolean(wep.isRocket || id === 'RPG7');
  const isShortRange = Boolean(wep.isFlamethrower || id === 'FLAMETHROWER' || id === 'SHOTGUN' || id === 'SAWED_OFF');
  _ballisticsScratch.speed = speed;
  _ballisticsScratch.gravity = gravity;
  _ballisticsScratch.isRocket = isRocket;
  _ballisticsScratch.isShortRange = isShortRange;
  _ballisticsScratch.maxLeadFrames = isRocket ? 42 : (isShortRange ? 16 : 30);
  return _ballisticsScratch;
}

/**
 * Oblicza balistyczny punkt wyprzedzenia celu z korekta na sciany oraz splash RPG w nogi.
 */
export function computeBallisticLeadPoint(botTarget, targetEnemy, distToEnemy, diffCfg, arenaId = '', groundY = 3960, out = _leadScratch) {
  const res = out || _leadScratch;
  const wep = botTarget?.currentWeapon || WEAPONS.AK47;
  const ball = getWeaponBallistics(wep);
  const tW = targetEnemy?.w || 24;
  const tH = targetEnemy?.h || 70;
  const isLyingZombie = !!(targetEnemy?.isZombie && (targetEnemy.isDead || (targetEnemy.riseTimer && targetEnemy.riseTimer > 0.4)));
  const isEnemyDown = !!((targetEnemy?.staggerTimer > 0) || targetEnemy?.isProne || isLyingZombie);
  const tFacing = targetEnemy?.facing || 1;

  const baseTx = isLyingZombie ? (targetEnemy.x + tW * 0.5 + tFacing * 18) : (targetEnemy.x + tW * 0.5);
  let baseTy = isLyingZombie ? (targetEnemy.y + tH - 8) : (isEnemyDown ? (targetEnemy.y + 8) : (targetEnemy.y + tH * 0.5));
  if (ball.isRocket && targetEnemy?.onGround && !targetEnemy.isJumping && !isLyingZombie) {
    baseTy = targetEnemy.y + tH - 8;
  }

  let rawLead = Math.max(0, Math.min(ball.maxLeadFrames, (distToEnemy || 0) / ball.speed));
  let leadFactor = (diffCfg && typeof diffCfg.leadPrediction === 'number') ? diffCfg.leadPrediction : 0.38;
  if ((wep.id === 'SHOTGUN' || wep.id === 'SAWED_OFF') && distToEnemy < 170) leadFactor *= 0.45;
  if (wep.id === 'FLAMETHROWER' || wep.isFlamethrower) rawLead = Math.min(18, rawLead);

  const effLead = rawLead * leadFactor;
  const gravComp = Math.min(48, 0.5 * ball.gravity * rawLead * rawLead * (0.4 + 0.6 * leadFactor));

  let predX = baseTx + (targetEnemy?.vx || 0) * effLead;
  let predY = baseTy + (targetEnemy?.vy || 0) * effLead * 0.65 - gravComp;
  let clamped = false;

  if ((Math.abs(predX - baseTx) > 4 || Math.abs(predY - baseTy) > 4) && !checkBotRayClear(baseTx, baseTy, predX, predY, arenaId, groundY)) {
    const pullX = baseTx + (predX - baseTx) * 0.35;
    const pullY = baseTy + (predY - baseTy) * 0.35;
    clamped = true;
    if (checkBotRayClear(baseTx, baseTy, pullX, pullY, arenaId, groundY)) { predX = pullX; predY = pullY; }
    else { predX = baseTx; predY = baseTy; }
  }

  res.x = predX;
  res.y = predY;
  res.leadFrames = effLead;
  res.projSpeed = ball.speed;
  res.clamped = clamped;
  return res;
}

/**
 * Plynne, ograniczone predkoscia katowa sledzenie celu (brak przeskokow 180 st. w 1 klatce).
 */
export function stepBotAngularAim(botTarget, desiredAngle, diffCfg, brain, originX, originY) {
  if (!botTarget || !brain) return desiredAngle;
  if (!brain.aimInitialized) {
    if (typeof botTarget.aimX === 'number' && !isNaN(botTarget.aimX) && typeof botTarget.aimY === 'number' && !isNaN(botTarget.aimY)) {
      brain.aimAngle = Math.atan2(botTarget.aimY - originY, botTarget.aimX - originX);
    } else {
      brain.aimAngle = (botTarget.facing || 1) >= 0 ? 0 : Math.PI;
    }
    brain.aimInitialized = true;
  }

  let delta = desiredAngle - brain.aimAngle;
  while (delta > Math.PI) delta -= Math.PI * 2;
  while (delta < -Math.PI) delta += Math.PI * 2;

  const maxTurn = diffCfg?.maxTurnRadPerFrame || 0.145;
  const aimLerp = diffCfg?.aimLerp || 0.125;
  let step = delta * Math.min(1, aimLerp * 2.2);
  if (step > maxTurn) step = maxTurn;
  else if (step < -maxTurn) step = -maxTurn;

  brain.aimAngle += step;
  while (brain.aimAngle > Math.PI) brain.aimAngle -= Math.PI * 2;
  while (brain.aimAngle < -Math.PI) brain.aimAngle += Math.PI * 2;

  botTarget.aimAngle = brain.aimAngle;
  botTarget.aimX = originX + Math.cos(brain.aimAngle) * 160;
  botTarget.aimY = originY + Math.sin(brain.aimAngle) * 160;
  return brain.aimAngle;
}

export function getBotPerceptionRange(botTarget) {
  return BOT_PERCEPTION_RANGE_BY_WEAPON[botTarget?.currentWeapon?.id || 'AK47'] || 1000;
}

export function isTargetWithinEngagementRange(botTarget, targetEnemy, distToEnemy, brain) {
  if (!botTarget || !targetEnemy) return false;
  if (distToEnemy <= getBotPerceptionRange(botTarget)) return true;
  if (brain) {
    if (brain.recentAttackerRef === targetEnemy && brain.attackerAwarenessTimer > 0) return true;
    if (brain.heardTargetRef === targetEnemy && brain.heardStimulusTimer > 0) return true;
  }
  return false;
}

/**
 * Wykrywa bodzce dzwiekowe (bliskie wystrzaly i eksplozje wrogow) bez alokacji na klatke.
 */
export function detectCombatAudioStimulus(botTarget, humanPlayer, allCombatants, brain, isFFA = false) {
  if (!botTarget || !brain) return false;
  const botMidX = botTarget.x + (botTarget.w || 24) * 0.5;
  const botMidY = botTarget.y + (botTarget.h || 70) * 0.5;
  let bestEnemy = null;
  let bestDist = Infinity;
  let bestX = 0;
  let bestY = 0;

  const checkShooter = (c) => {
    if (!c || c === botTarget || c.isDead || (c.isBot && !c.active)) return;
    if (!isFFA && !c.isZombie && isSameCombatTeam(botTarget, c)) return;
    const wep = c.currentWeapon;
    if (!wep || wep.isMelee) return;
    if (!(c.muzzleFlashTimer > 0 || c.isShooting || (c.shootPoseTimer || 0) >= 18)) return;
    const cx = c.x + (c.w || 24) * 0.5;
    const cy = c.y + (c.h || 70) * 0.5;
    const d = Math.sqrt((cx - botMidX) ** 2 + (cy - botMidY) ** 2);
    const id = wep.id || '';
    const hearRange = (id === 'SNIPER' || id === 'RPG7' || id === 'SHOTGUN' || id === 'MINIGUN') ? 950 : 820;
    if (d <= hearRange && d < bestDist) { bestDist = d; bestEnemy = c; bestX = cx; bestY = cy; }
  };

  if (humanPlayer) checkShooter(humanPlayer);
  if (Array.isArray(allCombatants)) {
    for (let i = 0; i < allCombatants.length; i++) {
      if (allCombatants[i] !== humanPlayer) checkShooter(allCombatants[i]);
    }
  }
  if (!bestEnemy && Array.isArray(bullets)) {
    for (let i = bullets.length - 1; i >= 0 && i >= bullets.length - 20; i--) {
      const b = bullets[i];
      if (!b || !b.shooter || b.shooter === botTarget || b.shooter.isDead) continue;
      if (!isFFA && !b.shooter.isZombie && isSameCombatTeam(botTarget, b.shooter)) continue;
      const d = Math.sqrt((((typeof b.originX === 'number') ? b.originX : b.x) - botMidX) ** 2 + (((typeof b.originY === 'number') ? b.originY : b.y) - botMidY) ** 2);
      if (d <= 850 && d < bestDist) {
        bestDist = d;
        bestEnemy = b.shooter;
        bestX = b.shooter.x + (b.shooter.w || 24) * 0.5;
        bestY = b.shooter.y + (b.shooter.h || 70) * 0.5;
      }
    }
  }
  if (!bestEnemy && Array.isArray(activeProjectiles)) {
    for (let i = 0; i < activeProjectiles.length; i++) {
      const p = activeProjectiles[i];
      if (!p || p.detonated || p.type !== 'ROCKET' || !p.shooter || p.shooter === botTarget || p.shooter.isDead) continue;
      if (!isFFA && isSameCombatTeam(botTarget, p.shooter)) continue;
      const d = Math.sqrt((p.x - botMidX) ** 2 + (p.y - botMidY) ** 2);
      if (d <= 900 && d < bestDist) {
        bestDist = d;
        bestEnemy = p.shooter;
        bestX = p.shooter.x + (p.shooter.w || 24) * 0.5;
        bestY = p.shooter.y + (p.shooter.h || 70) * 0.5;
      }
    }
  }
  if (!bestEnemy && Array.isArray(explosionEffects) && explosionEffects.length > 0) {
    for (let i = explosionEffects.length - 1; i >= 0 && i >= explosionEffects.length - 6; i--) {
      const ex = explosionEffects[i];
      if (!ex || typeof ex.x !== 'number' || typeof ex.y !== 'number') continue;
      if (((ex.x - botMidX) ** 2 + (ex.y - botMidY) ** 2) <= 846400) {
        brain.heardStimulusTimer = Math.max(brain.heardStimulusTimer || 0, 90);
        brain.heardX = ex.x;
        brain.heardY = ex.y;
        break;
      }
    }
  }
  if (bestEnemy) {
    brain.heardStimulusTimer = 120;
    brain.heardX = bestX;
    brain.heardY = bestY;
    brain.heardTargetRef = bestEnemy;
    return true;
  }
  return false;
}

/**
 * Sprawdza, czy w promieniu razenia (blastRadius + 30 px) stoi zywy sojusznik.
 */
export function isFriendlyInBlastRadius(botTarget, targetX, targetY, blastRadius, allCombatants) {
  if (!botTarget || !Array.isArray(allCombatants) || allCombatants.length === 0 || isFfaModeActive()) return false;
  const safeR = (blastRadius || 145) + 30;
  for (let i = 0; i < allCombatants.length; i++) {
    const c = allCombatants[i];
    if (!c || c === botTarget || c.isDead || !isSameCombatTeam(botTarget, c)) continue;
    if ((((c.x + (c.w || 24) * 0.5) - targetX) ** 2 + ((c.y + (c.h || 70) * 0.5) - targetY) ** 2) <= safeR * safeR) return true;
  }
  return false;
}

/**
 * Twardy filtr bezpieczenstwa dla granatow, Molotowa i RPG-7 (min dystans, czysty tor, sufit, sojusznicy).
 */
export function evaluateExplosiveShotSafety(botTarget, aimX, aimY, opts = {}) {
  const out = _explosiveSafetyOut;
  out.safe = true;
  out.reason = 'OK';
  if (!botTarget) return out;

  const { weaponType = 'GRENADE', arenaId = '', groundY = 3960, allCombatants = null, brain = null, launchAimX = null, launchAimY = null } = opts;
  const ox = botTarget.x + (botTarget.w || 24) * 0.5;
  const oy = botTarget.y + 20;
  const dx = aimX - ox;
  const dy = aimY - oy;
  const distToAim = Math.sqrt(dx * dx + dy * dy);
  const minSafeDist = weaponType === 'RPG7' ? 190 : 175;
  const blastRadius = weaponType === 'MOLOTOV' ? 140 : 145;

  if (distToAim < minSafeDist) {
    out.safe = false;
    out.reason = 'TOO_CLOSE';
    return out;
  }

  if (launchAimX !== null && launchAimY !== null && weaponType !== 'RPG7') {
    if (brain && brain.overheadBlocked && (botTarget.y - brain.overheadCeilingY) < 55) {
      out.safe = false;
      out.reason = 'PATH_BLOCKED';
      return out;
    }
    const ldx = launchAimX - ox;
    const ldy = launchAimY - oy;
    const lLen = Math.sqrt(ldx * ldx + ldy * ldy) || 1;
    const probeLen = Math.min(105, lLen);
    if (!checkBotRayClear(ox, oy, ox + (ldx / lLen) * probeLen, oy + (ldy / lLen) * probeLen, arenaId, groundY)) {
      out.safe = false;
      out.reason = 'PATH_BLOCKED';
      return out;
    }
  } else {
    const dirX = dx / (distToAim || 1);
    const dirY = dy / (distToAim || 1);
    const probeLen = weaponType === 'RPG7' ? 135 : 115;
    if ((brain && brain.muzzleObstacleDist < (weaponType === 'RPG7' ? 125 : 95)) ||
        !checkBotRayClear(ox, oy, ox + dirX * probeLen, oy + dirY * probeLen, arenaId, groundY) ||
        getMuzzleBarrelBlockingDist(ox, oy, dirX, dirY, weaponType === 'RPG7' ? 125 : 95) < Infinity) {
      out.safe = false;
      out.reason = 'PATH_BLOCKED';
      return out;
    }
  }

  if (isFriendlyInBlastRadius(botTarget, aimX, aimY, blastRadius, allCombatants)) {
    out.safe = false;
    out.reason = 'ALLY_IN_BLAST';
    return out;
  }
  return out;
}

/**
 * Taktyczny i bezpieczny rzut granatem 2.5s / Molotowem (czysty tor, brak friendly fire, lob na LKP).
 */
export function tryBotGrenadeThrow(botTarget, targetEnemy, ctx, deps) {
  const {
    canEngageTarget, distToEnemy, diffCfg, brain,
    allCombatants = null, currentArenaId = '', groundY = 3960, rng = Math.random
  } = ctx;
  const { throwTacticalGrenade } = deps;
  if (!botTarget || typeof throwTacticalGrenade !== 'function') return false;
  if (isAboveArena4TopEdge(botTarget, currentArenaId)) {
    if (botTarget.throwAnim && botTarget.throwAnim.active && botTarget.throwAnim.aiming) {
      botTarget.throwAnim.active = false;
      botTarget.throwAnim.aiming = false;
    }
    return false;
  }
  if (botTarget.isRolling || botTarget.isTurboFlying || botTarget.turboFlightHold) return false;

  if (botTarget.throwAnim && botTarget.throwAnim.active && botTarget.throwAnim.aiming) {
    throwTacticalGrenade(botTarget, botTarget.throwAnim.targetX, botTarget.throwAnim.targetY, botTarget.throwAnim.power || 1.0);
    return true;
  }
  if (botTarget.grenadeCooldown > 0 || !botTarget.onGround) return false;
  if (brain && (brain.rescueActive || brain.hazardActive || brain.backstabReactTimer > 0 || brain.reactionTimer > 0 || brain.targetAcquireTimer > 0 || brain.gapCrossTimer > 0 || brain.verticalFlankMode === 'GAP_CROSS')) return false;
  if (!canEngageTarget || botTarget.decisionTimer > 1) return false;

  const chance = diffCfg?.grenadeChance || 0;
  if (chance <= 0) return false;

  const botCenterX = botTarget.x + (botTarget.w || 24) * 0.5;
  const botCenterY = botTarget.y + (botTarget.h || 70) * 0.5;
  const oy = botTarget.y + 20;
  const throwable = botTarget.loadout?.pocket2?.throwables?.[botTarget.loadout?.pocket2?.activeThrowableIndex || 0] || 'GRENADE';
  const weaponType = throwable === 'MOLOTOV' ? 'MOLOTOV' : 'GRENADE';

  if (targetEnemy && !targetEnemy.isDead && (!brain || brain.hasLos) && distToEnemy >= 190 && distToEnemy <= 520) {
    const aimX = targetEnemy.x + (targetEnemy.w || 24) * 0.5 + (targetEnemy.vx || 0) * 12;
    const aimY = targetEnemy.y + (targetEnemy.h || 70) * 0.5;
    if (!evaluateExplosiveShotSafety(botTarget, aimX, aimY, { weaponType, arenaId: currentArenaId, groundY, allCombatants, brain }).safe) return false;
    if (rng() < chance) {
      throwTacticalGrenade(botTarget, aimX, aimY, 1.0);
      botTarget.grenadeCooldown = diffCfg.grenadeCooldown;
      return true;
    }
    return false;
  }

  const lkpActiveTimer = brain ? Math.max(brain.lastKnownTimer || 0, brain.memoryTimer || 0) : 0;
  if (brain && !brain.hasLos && (diffCfg?.level || 2) >= 2 && lkpActiveTimer > 35) {
    const lkpX = brain.lastKnownX;
    const lkpY = brain.lastKnownY;
    const distLast = Math.sqrt((lkpX - botCenterX) ** 2 + (lkpY - botCenterY) ** 2);
    if (distLast >= 180 && distLast <= 520) {
      const apexX = (botCenterX + lkpX) * 0.5;
      const apexY = Math.min(botCenterY, lkpY) - Math.max(95, Math.min(155, distLast * 0.30));
      const arcClear = checkBotRayClear(botCenterX, oy, apexX, apexY, currentArenaId, groundY) &&
        checkBotRayClear(apexX, apexY, lkpX, lkpY - 12, currentArenaId, groundY);
      if (!arcClear) return false;
      if (!evaluateExplosiveShotSafety(botTarget, lkpX, lkpY, { weaponType, arenaId: currentArenaId, groundY, allCombatants, brain, launchAimX: apexX, launchAimY: apexY }).safe) return false;
      if (rng() < chance * (diffCfg.level === 3 ? 1.45 : 1.1)) {
        throwTacticalGrenade(botTarget, apexX, apexY, 1.0);
        botTarget.grenadeCooldown = diffCfg.grenadeCooldown;
        return true;
      }
    }
  }
  return false;
}

/**
 * Umiejetnosci specjalne klas: Enforcer (Blast Jump & Ground Slam) oraz Striker (Rocket Boots Dash)
 */
export function updateBotClassAbilities(botTarget, targetEnemy, bKeys, ctx, deps) {
  const {
    isAirborne,
    isEnforcer,
    isStriker,
    botCenterX,
    botCenterY,
    distToEnemy,
    diffCfg,
    isA1,
    isA2,
    isA3,
    currentArenaId,
    spawnGrass,
    brain
  } = ctx;
  const {
    triggerEnforcerBlastJump,
    triggerEnforcerGroundSlam,
    triggerStrikerAirDash,
    triggerStrikerGroundDash,
    getSafeSurfaceBelow
  } = deps;

  if (!botTarget || botTarget.isRolling || botTarget.isTurboFlying || botTarget.turboFlightHold) return;

  if (isEnforcer) {
    if (botTarget.onGround && !botTarget.isJumping && botTarget.enforcerBlastCooldown <= 0) {
      let shouldBlast = false;
      let bDirX = 0;

      if (targetEnemy && !targetEnemy.isDead && distToEnemy < 100 && (!brain || !brain.edgeCliffAhead)) {
        shouldBlast = true;
        bDirX = Math.sign(targetEnemy.x - botCenterX) * 0.6;
      } else if ((isA2 && botTarget.y > 900) || (isA3 && botCenterX >= 1540 && botCenterX <= 2860 && botTarget.y > 1150) || (isA1 && botTarget.y > 3450)) {
        shouldBlast = true;
        bDirX = (botCenterX < 2000 ? 1.0 : -1.0);
      }

      if (shouldBlast) {
        triggerEnforcerBlastJump(botTarget, bDirX, spawnGrass);
        bKeys.up = false;
        botTarget.enforcerBlastCooldown = diffCfg.enforcerStompCooldown;
      }
    } else if (isAirborne && !botTarget.isGroundSlamming && (!botTarget.enforcerGroundSlamCooldown || botTarget.enforcerGroundSlamCooldown <= 0) && (botTarget.vy || 0) > -1.5) {
      if (targetEnemy && !targetEnemy.isDead) {
        const safeUnder = getSafeSurfaceBelow(botCenterX, botTarget.y + botTarget.h + 8, currentArenaId);
        if (safeUnder !== null) {
          const enemyMidX = targetEnemy.x + (targetEnemy.w || 24) * 0.5;
          const xDiff = enemyMidX - botCenterX;
          const yDiff = targetEnemy.y - botTarget.y;
          if (Math.abs(xDiff) < 42 && yDiff > 50 && yDiff < 320) {
            botTarget.vx = Math.sign(xDiff) * Math.min(2.0, Math.abs(xDiff) * 0.08);
            triggerEnforcerGroundSlam(botTarget);
            botTarget.enforcerGroundSlamCooldown = 180;
          }
        }
      }
    }
  }

  if (isStriker && botTarget.strikerDashCooldown <= 0) {
    const isAirborneNow = botTarget.isJumping || !botTarget.onGround;
    const isGroundedNow = botTarget.onGround && !botTarget.isJumping;
    const jetMax = botTarget.jetMax || 144;
    const airDashCost = jetMax * 0.50;
    const groundDashCost = jetMax * 0.15;

    if (isAirborneNow && (botTarget.jetFuel || 0) >= airDashCost) {
      let triggerAir = false;
      let nx = 0;
      let ny = 0;

      if (brain && brain.rescueActive && (botTarget.vy || 0) > 0.2) {
        if (!brain.overheadBlocked) {
          const feetY = botTarget.y + (botTarget.h || 70);
          if (brain.lastOverhangClearTimer > 0 && feetY > (brain.rescueTargetY || botCenterY) + 18) {
            // Po wyjsciu spod nawisu wznos sie pionowo w gore zamiast w bok skaly
            nx = 0;
            ny = -0.95;
            triggerAir = true;
          } else {
            const dxR = (brain.rescueTargetX || 2000) - botCenterX;
            const dyR = ((brain.rescueTargetY || botCenterY) - 45) - botCenterY;
            const rMag = Math.sqrt(dxR * dxR + dyR * dyR) || 1;
            nx = dxR / rMag;
            ny = Math.min(-0.35, Math.max(-0.85, dyR / rMag));
            triggerAir = true;
          }
        }
      } else if (targetEnemy && !targetEnemy.isDead && distToEnemy >= 140 && distToEnemy <= 380 && (!brain || (brain.hasLos && !brain.overheadBlocked)) && (botTarget.jetFuel || 0) >= jetMax * 0.75) {
        const dxE = (targetEnemy.x + (targetEnemy.w || 24) / 2) - botCenterX;
        const dyE = (targetEnemy.y + (targetEnemy.h || 70) / 2) - botCenterY;
        const dMag = Math.sqrt(dxE * dxE + dyE * dyE) || 1;
        nx = dxE / dMag;
        ny = Math.max(-0.8, Math.min(0.4, dyE / dMag));
        triggerAir = true;
      }

      if (triggerAir) {
        botTarget.jetFuel = Math.max(0, botTarget.jetFuel - airDashCost);
        triggerStrikerAirDash(botTarget, nx, ny, 1.0);
        botTarget.strikerDashCooldown = diffCfg.strikerAirCooldown;
      }
    } else if (isGroundedNow && !(botTarget.rocketBoots && botTarget.rocketBoots.dashing) && (botTarget.jetFuel || 0) >= jetMax * 0.42) {
      let triggerGround = false;
      let gDir = 0;

      const safeForDash = !brain || (brain.edgeStatus === 'SAFE_WALK' && !brain.edgeCliffAhead && brain.verticalFlankMode === 'NONE');
      if (brain && brain.hazardActive && brain.hazardUrgency >= 2 && !brain.edgeCliffAhead) {
        gDir = brain.hazardSafeDir || 1;
        triggerGround = true;
      } else if (targetEnemy && !targetEnemy.isDead && distToEnemy > 290 && safeForDash && (!brain || brain.hasLos)) {
        gDir = Math.sign(targetEnemy.x - botCenterX) || botTarget.facing || 1;
        triggerGround = true;
      } else if (targetEnemy && !targetEnemy.isDead && botTarget.hp < 35 && distToEnemy < 180 && safeForDash) {
        gDir = -Math.sign(targetEnemy.x - botCenterX) || -botTarget.facing || -1;
        triggerGround = true;
      }

      const arenaW = getArenaHorizontalWidth(currentArenaId);
      const hitsBorder = (gDir < 0 && botTarget.x < 140) || (gDir > 0 && botTarget.x > arenaW - 140);
      if (triggerGround && gDir !== 0 && !hitsBorder) {
        botTarget.jetFuel = Math.max(0, botTarget.jetFuel - groundDashCost);
        triggerStrikerGroundDash(botTarget, gDir, 'STICK', 1.0);
        botTarget.strikerDashCooldown = diffCfg.strikerGroundCooldown;
      }
    }
  }
}

/**
 * Lot jetpackiem z rezerwa paliwa (>= 28%) oraz priorytetowym trybem ratunkowym RECOVER
 */
export function updateBotJetpackFlight(botTarget, targetEnemy, bKeys, ctx, deps) {
  const {
    isEnforcer,
    isRaptor,
    isAirborne,
    isA1,
    isA2,
    isA3,
    isA5,
    currentArenaId,
    botCenterX,
    targetY,
    isUnderFigure,
    distToEnemy,
    diffCfg,
    acidHazardY,
    brain,
    coreFlightActive = false
  } = ctx;
  const {
    shouldBotJetpackAssistStep,
    getSafeSurfaceBelow,
    getJetpackNozzlePos,
    spawnJetpackSparks
  } = deps;

  if (botTarget.isTurboFlying || botTarget.turboFlightHold || botTarget.isRolling) {
    if (botTarget.isRolling) {
      botTarget.isJetpacking = false;
      botTarget.jetpackPower = 0;
    }
    return;
  }
  // Na Arenie 4 bot ponad gorna krawedzia (y < 0) natychmiast odcina ciag w gore, by wrocic w kadr
  if (isAboveArena4TopEdge(botTarget, currentArenaId)) {
    botTarget.isJetpacking = false;
    botTarget.jetpackPower = 0;
    if (bKeys) bKeys.up = false;
    return;
  }

  let wantsJetpack = false;
  let hoverMode = false;
  const jetMax = botTarget.jetMax || 144;
  const curFuel = botTarget.jetFuel || 0;
  const hasFuelReserve = curFuel > jetMax * 0.28;
  const feetY = botTarget.y + (botTarget.h || 70);
  const overheadBlocked = !!(brain && brain.overheadBlocked);
  const ceilClearance = (brain && brain.overheadCeilingY > -Infinity) ? (botTarget.y - brain.overheadCeilingY) : Infinity;
  const gapCrossActive = !!(brain && brain.gapCrossTimer > 0 && curFuel > jetMax * 0.22);

  if (brain && (brain.verticalFlankMode !== 'CLIMB_AROUND' || overheadBlocked || ceilClearance < 115)) {
    brain.climbThrustActive = false;
  }

  if (!isEnforcer && isAirborne && curFuel > jetMax * 0.02) {
    const safeDirectlyUnder = getSafeSurfaceBelow(botCenterX, feetY + 8, currentArenaId);
    const extremeDanger = !!(
      (isA2 && feetY > acidHazardY - 120) ||
      (isA3 && botCenterX >= 1540 && botCenterX <= 2860 && feetY > 1250) ||
      (isA1 && feetY > 3480)
    );
    const isEmergency = !!(
      extremeDanger ||
      (!gapCrossActive && !coreFlightActive && (
        (brain && brain.rescueActive) ||
        (safeDirectlyUnder === null && (botTarget.vy || 0) > -0.6) ||
        (isA2 && feetY > acidHazardY - 170) ||
        (isA3 && botCenterX >= 1540 && botCenterX <= 2860 && feetY > 1200) ||
        (isA1 && feetY > 3500)
      ))
    );
    const wantsClimb = !!(
      isEmergency ||
      (brain && brain.verticalFlankMode === 'CLIMB_AROUND') ||
      targetY < botTarget.y - 52
    );

    // 0. NAJWYZSZY PRIORYTET POD NAWISEM: wylot poziomy do exitX + delikatny hover bez walenia w brzuch gory
    if (overheadBlocked && wantsClimb) {
      if (!brain || !brain.navActive || brain.rescueActive) {
        const escDir = (brain.underhangEscapeDir || (brain.overheadExitX >= botCenterX ? 1 : -1));
        bKeys.left = escDir < 0;
        bKeys.right = escDir > 0;
      }

      const vy = botTarget.vy || 0;
      if (ceilClearance < 34) {
        // Zbyt blisko brzucha skaly: nie dobijaj w gore, podtrzymuj tylko przy szybkim spadaniu
        if (vy > 2.1) {
          wantsJetpack = true;
          hoverMode = true;
        }
      } else if (vy > 0.25 || (isEmergency && vy > -0.15 && ceilClearance > 54)) {
        wantsJetpack = true;
        hoverMode = true;
      }
    } else if (isEmergency) {
      // 1. RECOVER na otwartym niebie: po wyjsciu spod nawisu najpierw wzbij sie nad krawedz, potem laduj
      const targetLedgeX = brain ? brain.rescueTargetX : 2000;
      const targetLedgeY = brain ? brain.rescueTargetY : 1600;
      const clearingLip = !!(brain && brain.lastOverhangClearTimer > 0 && feetY > targetLedgeY + 14);

      if (clearingLip) {
        if (brain.lastOverhangExitDir < 0) {
          if (botCenterX > brain.lastOverhangMinX - 30) {
            bKeys.left = true;
            bKeys.right = false;
          } else {
            bKeys.left = false;
            bKeys.right = false;
          }
        } else if (brain.lastOverhangExitDir > 0) {
          if (botCenterX < brain.lastOverhangMaxX + 30) {
            bKeys.right = true;
            bKeys.left = false;
          } else {
            bKeys.left = false;
            bKeys.right = false;
          }
        }
        wantsJetpack = true;
      } else {
        if (!isUnderFigure) {
          if (botCenterX > targetLedgeX + 24) {
            bKeys.left = true;
            bKeys.right = false;
          } else if (botCenterX < targetLedgeX - 24) {
            bKeys.right = true;
            bKeys.left = false;
          }
        }

        if ((botTarget.vy || 0) > -0.4 || botTarget.y > targetLedgeY + 30) {
          wantsJetpack = true;
        } else if ((botTarget.vy || 0) < -1.8) {
          if (brain) {
            brain.rescuePulseCounter = (brain.rescuePulseCounter + 1) % 3;
            wantsJetpack = brain.rescuePulseCounter !== 2;
          } else {
            wantsJetpack = true;
          }
        } else {
          wantsJetpack = true;
        }
      }
    } else if (gapCrossActive && !overheadBlocked) {
      // 2A. Swiadomy przelot GAP_CROSS nad szczelina w strone gornej powierzchni sasiedniej wyspy
      if (brain.gapCrossDir < 0) {
        bKeys.left = true;
        bKeys.right = false;
      } else if (brain.gapCrossDir > 0) {
        bKeys.right = true;
        bKeys.left = false;
      }
      const destY = (brain.gapCrossTargetY || targetY) - 52;
      if (botTarget.y > destY || (botTarget.vy || 0) > -0.35) {
        wantsJetpack = true;
      } else if ((botTarget.vy || 0) < -2.0) {
        brain.rescuePulseCounter = (brain.rescuePulseCounter + 1) % 3;
        wantsJetpack = brain.rescuePulseCounter !== 2;
      } else {
        wantsJetpack = true;
      }
    } else if (brain && brain.verticalEscapeActive && !brain.verticalEscapeFuelRest && curFuel > jetMax * 0.08) {
      if (brain.verticalEscapePhase === 'CLIMB') {
        wantsJetpack = true;
      } else if (brain.verticalEscapePhase === 'CLEAR_LIP' && botTarget.y > (brain.verticalEscapeWallTopY || targetY) - 42) {
        wantsJetpack = true;
      }
    } else if (brain && brain.navActive && brain.navWantsFly && !brain.navFuelRest && curFuel > jetMax * 0.08 && (!overheadBlocked || brain.navMode === 3)) {
      if (brain.navWaypointY < feetY - 12 || (botTarget.vy || 0) > -0.6) {
        wantsJetpack = true;
      }
    } else if (brain && brain.navActive && brain.navFuelRest) {
      wantsJetpack = false;
    } else if (brain && brain.state === 'EVADE_HAZARD' && brain.hazardType === 'FIRE' && brain.fireForceJetpack && curFuel > jetMax * 0.08 && !overheadBlocked) {
      wantsJetpack = true;
    } else if (!overheadBlocked && !(brain && brain.targetAboveBlocked)) {
      // 2B. Ciagly ciag w CLIMB_AROUND (ceilClearance >= 115, start >= 35%, rezerwa 25%) oraz zwykly lot (> 28%)
      const isClimbAround = !!(brain && brain.verticalFlankMode === 'CLIMB_AROUND');
      const isExitShadow = !!(brain && brain.climbPhase === 'EXIT_SHADOW');
      const isAscendClear = !!(brain && brain.climbPhase === 'ASCEND_CLEAR' && !isUnderFigure && botTarget.y > (brain.climbClearY || targetY) + 24);
      const isTakeCover = !!(brain && brain.state === 'TAKE_COVER');
      const clearingClimbLip = !!(isClimbAround && !isExitShadow && brain.lastOverhangClearTimer > 0 && feetY > targetY + 16 && botTarget.y > (brain.lastOverhangTopY || -Infinity));
      if (clearingClimbLip) {
        if (brain.lastOverhangExitDir < 0 && botCenterX > brain.lastOverhangMinX - 32) {
          bKeys.left = true;
          bKeys.right = false;
        } else if (brain.lastOverhangExitDir > 0 && botCenterX < brain.lastOverhangMaxX + 32) {
          bKeys.right = true;
          bKeys.left = false;
        }
      }

      if (isExitShadow || isTakeCover) {
        brain.climbThrustActive = false;
      } else if (isAscendClear && curFuel > jetMax * (brain.climbShaftExitActive ? 0.12 : 0.16)) {
        wantsJetpack = true;
        brain.climbThrustActive = true;
      } else if (isClimbAround && ceilClearance >= 115) {
        if (!brain.climbThrustActive && curFuel >= jetMax * 0.35 && targetY < botTarget.y - 38) {
          brain.climbThrustActive = true;
        }
        if (brain.climbThrustActive) {
          if (curFuel <= jetMax * 0.25 || botTarget.y <= targetY + 32) {
            brain.climbThrustActive = false;
          } else if (!isUnderFigure) {
            wantsJetpack = true;
          }
        }
      }

      if (!wantsJetpack && hasFuelReserve && !isExitShadow && !isTakeCover) {
        const isGapCross = !!(brain && brain.verticalFlankMode === 'GAP_CROSS');
        if (
          clearingClimbLip ||
          isGapCross ||
          (targetY < botTarget.y - 52 && !isUnderFigure) ||
          shouldBotJetpackAssistStep(botTarget, bKeys, isUnderFigure, isA5)
        ) {
          wantsJetpack = true;
        }

        const isDroppingDown = !!(brain && brain.verticalFlankMode === 'DROP_DOWN');
        if (!isDroppingDown && isRaptor && diffCfg.kitingEnabled !== false && targetEnemy && !targetEnemy.isDead) {
          if (distToEnemy < 125 && !isUnderFigure) {
            bKeys.up = true;
            wantsJetpack = true;
            if (!brain || !brain.edgeCliffAhead) {
              if (targetEnemy.x > botCenterX) {
                bKeys.left = true;
                bKeys.right = false;
              } else {
                bKeys.right = true;
                bKeys.left = false;
              }
            }
          } else if (botTarget.y > targetEnemy.y - 110 && !isUnderFigure) {
            wantsJetpack = true;
          }
          if (botTarget.y < targetEnemy.y - 60 && (botTarget.vy || 0) > 0.1 && !isUnderFigure) {
            botTarget.vy = Math.min(botTarget.vy * 0.45, 0.35);
            wantsJetpack = true;
          }
        }
      }
    }
  }

  if (wantsJetpack) {
    botTarget.isJetpacking = true;
    botTarget.jetpackPower = hoverMode ? 0.65 : 1.0;
    const lift = hoverMode ? 0.56 : 0.72;
    const maxRise = hoverMode ? -1.8 : -6.8;
    botTarget.vy = Math.max(maxRise, (botTarget.vy || 0) - lift);
    botTarget.jetFuel = Math.max(0, curFuel - (hoverMode ? 0.44 : 0.70));

    const nozzle = getJetpackNozzlePos(botTarget);
    const flameCol = (botTarget.team === 'CYAN') ? '#00e5ff' : '#f97316';
    const flameColors = getJetpackFlamePalette(flameCol).particles;
    spawnJetpackSparks(nozzle.x, nozzle.y, botTarget.facing, hoverMode ? 1 : 2, flameColors, botTarget.vx || 0, botTarget.vy || 0, nozzle.angle);
  } else {
    botTarget.isJetpacking = false;
    botTarget.jetpackPower = 0;
  }
}

/**
 * Strafe bojowy skalowany po trudnosci oraz bezpieczny wzgledem krawedzi
 */
export function updateBotCombatStrafe(botTarget, targetEnemy, bKeys, ctx) {
  const { distToEnemy, diffCfg, brain, currentArenaId, checkLookAheadEdge, evaluateLookAheadEdge, isUnderFigure } = ctx;
  if (!targetEnemy || targetEnemy.isDead) return;
  if (botTarget.isRolling || botTarget.isTurboFlying || botTarget.turboFlightHold) {
    botTarget.strafeDir = 0;
    botTarget.strafeTimer = 0;
    return;
  }
  if (isUnderFigure) {
    botTarget.strafeDir = 0;
    botTarget.strafeTimer = 0;
    return;
  }
  if (
    brain && (
      brain.navActive ||
      brain.rescueActive ||
      brain.hazardActive ||
      brain.state === 'TAKE_COVER' ||
      brain.state === 'RETREAT' ||
      (brain.edgeCommitTimer || 0) > 0 ||
      (brain.macroDetourTimer || 0) > 0 ||
      brain.climbPhase === 'EXIT_SHADOW' ||
      brain.unstuckActionTimer > 0 ||
      (brain.borderBounceTimer || 0) > 0 ||
      (brain.edgeBrakeTimer || 0) > 0 ||
      brain.edgeCliffAhead ||
      brain.overheadBlocked ||
      (brain.underhangLockTimer || 0) > 0 ||
      (brain.overheadBlocked === undefined && brain.overheadExitX !== null && brain.overheadExitX !== undefined && brain.overheadExitX !== 0)
    )
  ) {
    botTarget.strafeDir = 0;
    botTarget.strafeTimer = 0;
    return;
  }
  if (brain && !brain.hasLos) return;

  const jetMax = botTarget.jetMax || 144;
  const strafeFreq = diffCfg?.strafeFreq ?? 0.6;
  if (botTarget.idleDecisionTimer <= 0) {
    botTarget.idleDecisionTimer = Math.floor(Math.random() * 38 + 24);
    if (botTarget.currentWeapon === WEAPONS.SNIPER) {
      if (distToEnemy > 280 && Math.random() < 0.45) {
        bKeys.down = true;
        botTarget.crouchTimer = Math.floor(Math.random() * 35 + 25);
      } else {
        botTarget.strafeDir = 0;
        botTarget.strafeTimer = 0;
      }
    } else if (Math.random() < strafeFreq) {
      botTarget.strafeDir = Math.random() < 0.5 ? -1 : 1;
      botTarget.strafeTimer = Math.floor(Math.random() * 16 + 10);
      if (diffCfg?.level === 3 && botTarget.onGround && !botTarget.isJumping && Math.random() < 0.25 && (botTarget.jetFuel || 0) > jetMax * 0.35) {
        bKeys.up = true;
      }
    } else {
      botTarget.strafeDir = 0;
      botTarget.strafeTimer = 0;
    }
  }

  if (botTarget.strafeTimer > 0 && botTarget.strafeDir !== 0) {
    let dir = botTarget.strafeDir;
    const isDirUnsafe = (checkDir) => {
      if (!botTarget.onGround) return false;
      if (typeof evaluateLookAheadEdge === 'function') {
        return evaluateLookAheadEdge(botTarget, checkDir, currentArenaId, null) !== 'SAFE_WALK';
      }
      if (typeof checkLookAheadEdge === 'function') {
        return Boolean(checkLookAheadEdge(botTarget, checkDir, currentArenaId));
      }
      return false;
    };
    if (isDirUnsafe(dir)) {
      dir = -dir;
      if (isDirUnsafe(dir)) {
        botTarget.strafeDir = 0;
        botTarget.strafeTimer = 0;
        return;
      }
      botTarget.strafeDir = dir;
    }
    if (dir > 0) {
      bKeys.right = true;
      bKeys.left = false;
    } else {
      bKeys.left = true;
      bKeys.right = false;
    }
  }
}

/**
 * Spartan Melee Kick wykonywany przez bota w zwarciu
 */
export function tryBotSpartanKick(botTarget, targetEnemy, ctx, deps) {
  const { hitReach, hipX, hipY, diffCfg, meleeTargets } = ctx;
  const { executeReleaseKick } = deps;

  if (!botTarget || botTarget.isRolling || botTarget.isTurboFlying || botTarget.turboFlightHold) {
    if (botTarget) {
      botTarget.isCharging = false;
      botTarget.chargePower = 0;
    }
    return;
  }

  if (targetEnemy && !targetEnemy.isDead) {
    const isTargetVulnerableToKick = !(targetEnemy.staggerTimer > 0) && !((targetEnemy.staggerImmunityTimer || 0) > 0) && !targetEnemy.isProne;
    const distToEnemyFromHip = Math.sqrt(((targetEnemy.x + (targetEnemy.w || 24) / 2) - hipX) ** 2 + ((targetEnemy.y + (targetEnemy.h || 70) / 2) - hipY) ** 2);
    if (distToEnemyFromHip <= hitReach + 20 && isTargetVulnerableToKick) {
      if (!botTarget.isCharging && botTarget.kickState === 'IDLE' && botTarget.kickCooldown <= 0) {
        if (Math.random() < (diffCfg.kickChance !== undefined ? diffCfg.kickChance : 0.70)) {
          botTarget.isCharging = true;
          botTarget.chargePower = 0;
          botTarget.chargeTarget = Math.random() * 0.40 + 0.45;
        }
      } else if (botTarget.isCharging) {
        if (botTarget.chargePower >= botTarget.chargeTarget) {
          executeReleaseKick(botTarget, meleeTargets);
        }
      }
    } else if (botTarget.isCharging) {
      if (isTargetVulnerableToKick) {
        executeReleaseKick(botTarget, meleeTargets);
      } else {
        botTarget.isCharging = false;
        botTarget.chargePower = 0;
      }
    }
  }
}
