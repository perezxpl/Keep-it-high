// =============================================================================
// JS/NETWORKPLAYERS.JS - ZARZADZANIE PULA ZDALNYCH GRACZY (DO 6 GRACZY W MECZU)
// Obsluga do 5 zdalnych graczy (Sloty 1..5) + 1 lokalny gracz (Slot 0) = max 6 graczy.
// Standard: Zero emojis, modularyzacja ES, wysoka wydajnosc interpolacji 60 FPS.
// =============================================================================

import { CONFIG } from './config.js';
import { createPlayerInstance, setPlayerClass, setPlayerGender, normalizeGender, getJetpackNozzlePos, computeTargetTurboFlightAngle } from './player.js';
import { stepTurboBodySpring, resetTurboFlightState, stepFlightKinematicsTelemetry } from './player/turboFlight.js';
import { resetCharacterPoseToStanding } from './player/spawnGrounder.js';
import { updatePlayerFeedback, resetPlayerFeedbackState } from './player/feedback.js';
import { initPlayerRagdoll, updatePlayerRagdoll } from './player/death.js';
import { WEAPONS } from './weapons.js';
import { spawnDroppedWeapon } from './pickup/index.js';
import { extinguishCombatant } from './weapons/flamethrower.js';
import { getActiveArena } from './arenas/index.js';
import { ARENA_PLATFORMS, getPlatformBounds, getPlatformSurfaceY } from './obstacles.js';
import { GROUND_Y, spawnJetpackSparks, spawnBloodDrip, spawnBloodFountain } from './world.js';
import { getJetpackFlamePalette } from './player/jetpack.js';
import { resolveRankBadgeInfo } from './progression.js';
import { isValidShopSkinForSlot } from './shop/catalog.js';
import {
  resetRemoteInterpolationBuffer,
  sampleRemoteSnapshotState,
  applyRemoteSampleToPlayer
} from './network/interpolation.js';

export const MAX_MATCH_PLAYERS = 6;
export const MAX_REMOTE_PLAYERS = 5;

// Dynamiczna mapa przechowujaca instancje zdalnych graczy (key: peerId lub slotId, value: PlayerInstance)
export const remotePlayers = new Map();

// Glowna instancja pierwszego zdalnego gracza (dla pelnej kompatybilnosci wstecznej z istniejacym kodem)
const initialGroundY = (typeof GROUND_Y === 'number' && GROUND_Y > 0) ? GROUND_Y : 500;
export const remotePlayer = createPlayerInstance({
  isIntro: false,
  x: 2600,
  y: initialGroundY - 70,
  facing: -1
});
Object.assign(remotePlayer, {
  active: false,
  isRemote: true,
  name: 'Gracz 2',
  slotIndex: 1,
  targetX: 2600,
  targetY: initialGroundY - 70,
  groundY: initialGroundY,
  currentGroundY: initialGroundY,
  stridePhase: 0,
  isJetpacking: false,
  team: 'ORANGE'
});

if (typeof window !== 'undefined') {
  window.remotePlayers = remotePlayers;
  window.remotePlayer = remotePlayer;
}

/**
 * Zwraca tablice wszystkich aktywnych zdalnych graczy w meczu
 * @returns {Array<Object>}
 */
export function getActiveRemotePlayers() {
  const activeList = [];
  for (const rp of remotePlayers.values()) {
    if (rp && rp.active) {
      activeList.push(rp);
    }
  }
  // Jesli mapa jest pusta, ale glowny remotePlayer jest aktywny (np. polaczenie 1v1 legacy)
  if (activeList.length === 0 && remotePlayer && remotePlayer.active) {
    activeList.push(remotePlayer);
  }
  return activeList;
}

/**
 * Zapisuje znormalizowana range i XP na obiekcie zdalnego gracza (z fallbackiem do SZEREGOWY).
 */
export function applyRemoteRankMetadata(target, rankId = null, rankXp = null) {
  if (!target) return null;
  const info = resolveRankBadgeInfo({
    rankId: (typeof rankId === 'string' && rankId.trim()) ? rankId : undefined,
    xp: (typeof rankXp === 'number' && Number.isFinite(rankXp)) ? rankXp : undefined
  });
  target.rankId = info.rankId;
  target.rankIndex = info.rankIndex;
  if (typeof rankXp === 'number' && Number.isFinite(rankXp)) {
    target.rankXp = Math.max(0, Math.round(rankXp));
  } else if (typeof target.rankXp !== 'number') {
    target.rankXp = 0;
  }
  return info;
}

/**
 * Waliduje i scala zdalne customVisuals / kompaktowe sc (shopCosmetics) wg katalogu sklepu.
 * Pominiete klucze przy pelnym snapshocie customVisuals czyszcza dany slot kosmetyczny (null).
 */
export function sanitizeRemoteVisualsMerge(existingVisuals, incomingVisuals = null, incomingSc = null) {
  const merged = { ...(existingVisuals || {}) };
  const hasFullIncoming = Boolean(incomingVisuals && typeof incomingVisuals === 'object');
  if (hasFullIncoming) {
    Object.assign(merged, incomingVisuals);
  }
  const scObj = (incomingSc && typeof incomingSc === 'object') ? incomingSc : null;
  if (hasFullIncoming || scObj) {
    const rawJetpack = scObj?.jetpackSkin !== undefined ? scObj.jetpackSkin : (hasFullIncoming ? incomingVisuals.jetpackSkin : merged.jetpackSkin);
    const rawBoots = scObj?.bootsSkin !== undefined ? scObj.bootsSkin : (hasFullIncoming ? incomingVisuals.bootsSkin : merged.bootsSkin);
    const rawTrail = scObj?.trailEffect !== undefined ? scObj.trailEffect : (hasFullIncoming ? incomingVisuals.trailEffect : merged.trailEffect);
    const rawHead = scObj?.headSkin !== undefined ? scObj.headSkin : (hasFullIncoming ? incomingVisuals.headSkin : merged.headSkin);
    const rawCostume = scObj?.costumeSkin !== undefined ? scObj.costumeSkin : (hasFullIncoming ? incomingVisuals.costumeSkin : merged.costumeSkin);
    const rawKillFx = scObj?.killFxSkin !== undefined ? scObj.killFxSkin : (hasFullIncoming ? incomingVisuals.killFxSkin : merged.killFxSkin);

    merged.jetpackSkin = isValidShopSkinForSlot('jetpackSkin', rawJetpack) ? rawJetpack : null;
    merged.bootsSkin = isValidShopSkinForSlot('bootsSkin', rawBoots) ? rawBoots : null;
    merged.trailEffect = isValidShopSkinForSlot('effectSkin', rawTrail) ? rawTrail : null;
    merged.headSkin = isValidShopSkinForSlot('headSkin', rawHead) ? rawHead : null;
    merged.costumeSkin = isValidShopSkinForSlot('costumeSkin', rawCostume) ? rawCostume : null;
    merged.killFxSkin = isValidShopSkinForSlot('killFxSkin', rawKillFx) ? rawKillFx : null;
  }
  return merged;
}

/**
 * Pobiera lub tworzy instancje zdalnego gracza dla danego ID i slotu
 * @param {string} id - Identyfikator gracza (peerId lub socketId)
 * @param {number} slotIndex - Numer slotu na arenie (1..5)
 * @param {string} [name] - Nazwa gracza
 * @param {string} [team] - Druzyna (CYAN lub ORANGE)
 * @param {Object} [customVisuals] - Niestandardowy wyglad gracza z kreatora
 * @param {string} [classId] - Id klasy postaci gracza
 * @param {string} [rankId] - Identyfikator rangi wojskowej gracza
 * @param {number} [rankXp] - Doswiadczenie XP gracza
 * @returns {Object} Instancja gracza
 */
export function getOrCreateRemotePlayer(id, slotIndex = 1, name = null, team = null, customVisuals = null, classId = null, rankId = null, rankXp = null, gender = null) {
  const resolvedIncomingGender = (gender !== null && gender !== undefined && String(gender).trim() !== '')
    ? normalizeGender(gender)
    : ((customVisuals && customVisuals.gender) ? normalizeGender(customVisuals.gender) : null);

  if (remotePlayers.has(id)) {
    const existing = remotePlayers.get(id);
    if (name) existing.name = name;
    if (team) existing.team = team;
    if (customVisuals && typeof customVisuals === 'object') {
      existing.customVisuals = sanitizeRemoteVisualsMerge(existing.customVisuals, customVisuals, null);
      existing._visualsDirty = true;
    }
    if (resolvedIncomingGender && existing.gender !== resolvedIncomingGender) {
      setPlayerGender(resolvedIncomingGender, existing, { skipUi: true });
    } else if (resolvedIncomingGender && existing.customVisuals && existing.customVisuals.gender !== resolvedIncomingGender) {
      existing.customVisuals.gender = resolvedIncomingGender;
      existing._visualsDirty = true;
    }
    if (classId && existing.classId !== classId) {
      setPlayerClass(classId, existing);
      if (resolvedIncomingGender) {
        setPlayerGender(resolvedIncomingGender, existing, { skipUi: true });
      }
    }
    if ((typeof rankId === 'string' && rankId.trim()) || (typeof rankXp === 'number' && Number.isFinite(rankXp))) {
      applyRemoteRankMetadata(existing, rankId, rankXp);
    } else if (!existing.rankId) {
      applyRemoteRankMetadata(existing, null, null);
    }
    existing.active = true;
    return existing;
  }

  // Weryfikacja limitu zdalnych graczy (5 w TDM/FFA, 9 w CTF 5v5)
  const currentActiveCount = getActiveRemotePlayers().length;
  const isCtfCap = (typeof window !== 'undefined') && Boolean(
    (window.wsState && window.wsState.maxPlayers > MAX_MATCH_PLAYERS) ||
    window.wsState?.gameMode === 'ctf' ||
    window.deathmatchState?.mode === 'CTF' ||
    window.ctfState?.active
  );
  const maxRemoteAllowed = isCtfCap ? 9 : MAX_REMOTE_PLAYERS;
  if (currentActiveCount >= maxRemoteAllowed) {
    console.warn(`[MULTIPLAYER] Osiagnieto limit ${maxRemoteAllowed + 1} graczy na mecz. Ignorowanie gracza: ${id}`);
    return null;
  }

  const assignedSlot = (typeof slotIndex === 'number' && slotIndex >= 0 && slotIndex <= maxRemoteAllowed) ? slotIndex : (currentActiveCount + 1);
  const halfCap = isCtfCap ? 5 : 3;
  const defaultTeam = (assignedSlot < halfCap) ? 'CYAN' : 'ORANGE';
  const effectiveTeam = team || defaultTeam;
  const effectiveName = name || `Gracz ${assignedSlot + 1}`;

  // Wspolrzedne poczatkowe na podstawie slotu
  const startX = (effectiveTeam === 'CYAN') ? (400 + assignedSlot * 70) : (2500 + Math.max(0, assignedSlot - halfCap) * 70);
  const startFacing = (effectiveTeam === 'CYAN') ? 1 : -1;
  const initialYaw = (startFacing < 0) ? Math.PI : 0;

  const initialGender = resolvedIncomingGender || 'male';
  const newPlayer = createPlayerInstance({
    isIntro: false,
    x: startX,
    y: initialGroundY - 70,
    facing: startFacing,
    gender: initialGender
  });

  Object.assign(newPlayer, {
    active: true,
    isRemote: true,
    peerId: id,
    slotIndex: assignedSlot,
    name: effectiveName,
    team: effectiveTeam,
    rankId: 'SZEREGOWY',
    rankIndex: 0,
    rankXp: 0,
    facing: startFacing,
    yaw: initialYaw,
    targetYaw: initialYaw,
    shootPoseWeight: 0,
    gaitMode: 'IDLE',
    targetX: startX,
    targetY: initialGroundY - 70,
    groundY: initialGroundY,
    currentGroundY: initialGroundY,
    targetGroundY: initialGroundY,
    hasReceivedState: false,
    stridePhase: 0,
    isJetpacking: false,
    hp: 100,
    maxHp: 100,
    isDead: false,
    respawnTimer: 0,
    _ragdollDeathActive: false,
    _hasAuthoritativeDeathImpulse: false,
    _activeDeathEpoch: null,
    _deathTimestamp: 0,
    _deathOriginX: null,
    _deathOriginY: null,
    _deathLifeEpoch: null,
    _lastLifeEpoch: 0,
    lastDamageImpulse: null,
    lastDamageHitPoint: null
  });

  if (classId) {
    setPlayerClass(classId, newPlayer);
  }
  setPlayerGender(initialGender, newPlayer, { skipUi: true });
  applyRemoteRankMetadata(newPlayer, rankId, rankXp);

  if (customVisuals && typeof customVisuals === 'object' && Object.keys(customVisuals).length > 0) {
    newPlayer.customVisuals = { ...sanitizeRemoteVisualsMerge(null, customVisuals, null), gender: initialGender };
  } else {
    applyTeamVisualsToRemotePlayer(newPlayer, effectiveTeam);
    if (newPlayer.customVisuals) newPlayer.customVisuals.gender = initialGender;
  }
  newPlayer._visualsDirty = true;

  remotePlayers.set(id, newPlayer);
  resetRemoteInterpolationBuffer(newPlayer, false);

  // Synchronizacja z legacy remotePlayer jesli to pierwszy zdalny gracz
  if (remotePlayers.size === 1) {
    Object.assign(remotePlayer, {
      active: true,
      peerId: id,
      slotIndex: assignedSlot,
      name: effectiveName,
      team: effectiveTeam,
      gender: newPlayer.gender,
      rankId: newPlayer.rankId,
      rankIndex: newPlayer.rankIndex,
      rankXp: newPlayer.rankXp,
      x: newPlayer.x,
      y: newPlayer.y,
      targetX: newPlayer.targetX,
      targetY: newPlayer.targetY,
      facing: newPlayer.facing,
      yaw: newPlayer.yaw,
      targetYaw: newPlayer.targetYaw,
      customVisuals: newPlayer.customVisuals,
      _visualsDirty: true
    });
  }

  return newPlayer;
}

/**
 * Usuwa zdalnego gracza z sesji gry po rozlaczeniu
 * @param {string} id - Identyfikator gracza
 */
export function removeRemotePlayer(id) {
  if (remotePlayers.has(id)) {
    const rp = remotePlayers.get(id);
    rp.active = false;
    rp.isDead = true;
    remotePlayers.delete(id);
  }

  if (remotePlayer.peerId === id) {
    remotePlayer.active = false;
    remotePlayer.peerId = null;
    const remaining = getActiveRemotePlayers();
    const nextRp = remaining.find((cand) => cand && cand !== remotePlayer);
    if (nextRp) {
      remotePlayer.active = true;
      remotePlayer.peerId = nextRp.peerId;
      remotePlayer.slotIndex = nextRp.slotIndex;
      remotePlayer.name = nextRp.name;
      remotePlayer.team = nextRp.team;
      remotePlayer.x = nextRp.x;
      remotePlayer.y = nextRp.y;
      remotePlayer.targetX = nextRp.targetX;
      remotePlayer.targetY = nextRp.targetY;
      remotePlayer.facing = nextRp.facing;
      remotePlayer.yaw = nextRp.yaw;
      remotePlayer.targetYaw = nextRp.targetYaw;
      remotePlayer.hp = nextRp.hp;
      remotePlayer.maxHp = nextRp.maxHp;
      remotePlayer.isDead = nextRp.isDead;
      remotePlayer.currentWeapon = nextRp.currentWeapon;
      remotePlayer.gender = nextRp.gender || 'male';
      remotePlayer.customVisuals = nextRp.customVisuals;
      remotePlayer._visualsDirty = true;
    }
  }
}

/**
 * Czysci wszystkich zdalnych graczy przy powrocie do lobby lub restarcie
 */
export function clearAllRemotePlayers() {
  for (const rp of remotePlayers.values()) {
    if (rp) {
      rp.active = false;
      rp.isDead = true;
    }
  }
  remotePlayers.clear();
  remotePlayer.active = false;
}

/**
 * Przypisuje taktyczne barwy druzynowe do sylwetki zdalnego gracza
 * @param {Object} p - Obiekt gracza
 * @param {string} team - Druzyna (CYAN lub ORANGE)
 */
export function applyTeamVisualsToRemotePlayer(p, team) {
  if (!p) return;
  p.team = team;
  const isCyan = (team === 'CYAN');
  if (!p.customVisuals) p.customVisuals = {};
  if (!p.customVisuals.pantsColor) p.customVisuals.pantsColor = isCyan ? '#0284c7' : '#ea580c';
  if (!p.customVisuals.torsoColor) p.customVisuals.torsoColor = isCyan ? '#0369a1' : '#c2410c';
  if (!p.customVisuals.jetpackColor) p.customVisuals.jetpackColor = isCyan ? '#38bdf8' : '#fb923c';
  if (!p.customVisuals.headgearColor) p.customVisuals.headgearColor = isCyan ? '#0c4a6e' : '#7c2d12';
}

/**
 * Wyznacza efektywna wysokosc podloza aktywnej areny dla fizyki ragdolla zdalnych graczy
 * (niezaleznie od wysokosci viewportu GROUND_Y uzywanej przy dekodowaniu pakietow relY).
 */
export function resolveRemotePhysicsGroundY(fallbackGroundY = GROUND_Y) {
  const baseY = (typeof fallbackGroundY === 'number' && !Number.isNaN(fallbackGroundY) && fallbackGroundY > 0)
    ? fallbackGroundY
    : 1000;
  const curArena = (typeof getActiveArena === 'function') ? getActiveArena() : null;
  const aId = curArena?.id || curArena?.alias || '';
  if (aId === 'arena-2' || aId === 'ARENA_2') return Math.max(baseY, 1600);
  if (aId === 'arena-3') return Math.max(baseY, 1200);
  if (aId === 'arena-4' || aId === 'ARENA_4') return Math.max(baseY, (typeof curArena?.height === 'number' ? curArena.height + 14 : 4414));
  if (aId === 'arena-5') {
    if (typeof window !== 'undefined' && typeof window.arena5State?.currentFloorY === 'number') {
      return window.arena5State.currentFloorY;
    }
    return Math.max(baseY, 1200);
  }
  return baseY;
}

/**
 * Uruchamia ragdoll dla zabitego zdalnego gracza (z deduplikacja i impulsem trafienia).
 */
export function triggerRemotePlayerDeathRagdoll(rp, options = {}) {
  if (!rp) return false;
  const incomingEpoch = (options.deathEpoch !== undefined && options.deathEpoch !== null) ? options.deathEpoch : null;

  if (rp._ragdollDeathActive && rp.ragdoll && !options.force) {
    // Jesli zgon byl najpierw wykryty fallbackiem (bez impulsu sieciowego),
    // uzupelnij predkosc ragdolla gdy kill_event dotrze z impulsem w pierwszych klatkach.
    if (options.deathImpulse && !rp._hasAuthoritativeDeathImpulse && (Date.now() - (rp._deathTimestamp || 0)) < 250) {
      rp._hasAuthoritativeDeathImpulse = true;
      rp.deathImpulse = {
        vx: Number(options.deathImpulse.vx) || 0,
        vy: Number(options.deathImpulse.vy) || -1.2
      };
      if (options.deathHitPoint) {
        rp.deathHitPoint = { ...options.deathHitPoint };
      }
      const impVx = Math.max(-24, Math.min(24, rp.deathImpulse.vx));
      const impVy = Math.max(-5.5, Math.min(8.0, rp.deathImpulse.vy));
      const rag = rp.ragdoll;
      rag.chest.oldX = rag.chest.x - impVx * 0.95;
      rag.chest.oldY = rag.chest.y - impVy * 0.95;
      rag.pelvis.oldX = rag.pelvis.x - impVx * 0.65;
      rag.pelvis.oldY = rag.pelvis.y - impVy * 0.65;
    }
    if (options.decapitated && !rp.decapitated) {
      rp.hasHead = false;
      rp.decapitated = true;
      rp.neckFountainTimer = 65;
    }
    return false;
  }

  const physicsGroundY = (typeof options.groundY === 'number' && options.groundY > 0)
    ? options.groundY
    : resolveRemotePhysicsGroundY(rp.groundY || GROUND_Y);

  const rawImp = options.deathImpulse
    || rp.deathImpulse
    || rp.lastDamageImpulse
    || {
        vx: (typeof rp.vx === 'number' && Math.abs(rp.vx) > 0.5) ? (rp.vx * 0.9) : (-(rp.facing || 1) * 4.2),
        vy: (typeof rp.vy === 'number' && Math.abs(rp.vy) > 0.5) ? Math.min(6, Math.max(-3.5, rp.vy * 0.6 - 1.0)) : -1.4
      };

  rp.isDead = true;
  rp.hp = 0;
  rp.hitFlash = 0;
  rp.hitFlashJustTriggered = false;
  rp.onGround = false;
  rp.isJumping = false;
  rp.isJetpacking = false;
  rp.isRunning = false;
  rp.isAiming = false;
  rp.isShooting = false;
  rp.isCrouching = false;
  rp.isProne = false;
  rp.staggerTimer = 0;
  rp.burnTimer = 0;
  rp.burnIntensity = 0;
  rp.burnAttacker = null;
  rp.respawnTimer = (typeof options.respawnTimer === 'number') ? options.respawnTimer : 180;
  rp.bleedTimer = 90;
  rp.isSettled = false;

  if (options.decapitated) {
    rp.hasHead = false;
    rp.decapitated = true;
    rp.neckFountainTimer = 65;
  }

  rp.deathImpulse = {
    vx: Number(rawImp.vx) || 0,
    vy: Number(rawImp.vy) || -1.2
  };
  rp._hasAuthoritativeDeathImpulse = Boolean(options.deathImpulse || rp.lastDamageImpulse);
  rp.deathHitPoint = options.deathHitPoint
    || rp.deathHitPoint
    || rp.lastDamageHitPoint
    || { x: rp.x + (rp.w || 24) * 0.5, y: rp.y + 18 };
  rp._deathTimestamp = Date.now();
  rp._deathOriginX = rp.x;
  rp._deathOriginY = rp.y;
  if (incomingEpoch !== null) rp._activeDeathEpoch = incomingEpoch;
  rp._ragdollDeathActive = true;
  rp.ragdoll = null;
  initPlayerRagdoll(rp, physicsGroundY);
  if (!rp._droppedWeaponThisDeath) {
    const wep = rp.currentWeapon || (rp.weaponId ? WEAPONS[rp.weaponId] : null);
    if (wep) {
      rp._droppedWeaponThisDeath = true;
      const dropFacing = rp.facing || 1;
      const dropVx = (Number(rp.deathImpulse?.vx) || Number(rp.vx) || 0) * 0.35 + dropFacing * 2.0;
      const dropVy = Number(rp.deathImpulse?.vy) || -3.6;
      spawnDroppedWeapon(
        rp.x + (rp.w || 24) * 0.5,
        rp.y + 24,
        dropVx,
        dropVy,
        wep,
        dropFacing,
        null,
        rp
      );
    }
  }
  if (rp.pose) {
    rp.pose.initialized = false;
  }
  return true;
}

/**
 * Czysto resetuje stan smierci i ragdolla zdalnego gracza przy odrodzeniu lub restarcie rundy.
 */
export function resetRemotePlayerRespawnState(rp, spawnOpts = {}) {
  if (!rp) return;
  resetRemoteInterpolationBuffer(rp, true);
  resetPlayerFeedbackState(rp);
  rp.isDead = false;
  rp._droppedWeaponThisDeath = false;
  rp._ragdollDeathActive = false;
  rp._hasAuthoritativeDeathImpulse = false;
  rp._activeDeathEpoch = null;
  rp._deathTimestamp = 0;
  rp._deathOriginX = null;
  rp._deathOriginY = null;
  rp._deathLifeEpoch = null;
  rp.deathInitDone = false;
  rp.ragdoll = null;
  rp.deathImpulse = null;
  rp.deathHitPoint = null;
  rp.lastDamageImpulse = null;
  rp.lastDamageHitPoint = null;
  rp.severedHead = null;
  rp.hasHead = true;
  rp.decapitated = false;
  rp.isGibbed = false;
  rp.isAcidDying = false;
  rp.acidDeath = {
    active: false,
    timer: 0,
    maxDuration: 1.2,
    splashTriggered: false,
    dissolved: false
  };
  rp.bleedTimer = 0;
  rp.neckFountainTimer = 0;
  rp.respawnTimer = 0;
  rp.corpseAngle = 0;
  rp.corpseRotVel = 0;
  rp.deathTilt = 0;
  rp.deathRotVel = 0;
  rp.isSettled = false;
  rp.torsoTilt = 0;
  rp.torsoTiltVel = 0;
  rp.headBobVel = 0;
  rp.pelvisY = -11.8;
  rp.dismembered = {
    armFront: false,
    armBack: false,
    legFront: false,
    legBack: false
  };
  if (typeof extinguishCombatant === 'function') {
    try { extinguishCombatant(rp); } catch (_) {}
  }

  if (typeof spawnOpts.x === 'number' && !Number.isNaN(spawnOpts.x)) {
    rp.x = spawnOpts.x;
    rp.targetX = spawnOpts.x;
    rp.prevX = spawnOpts.x;
    rp.oldX = spawnOpts.x;
  }
  if (typeof spawnOpts.y === 'number' && !Number.isNaN(spawnOpts.y)) {
    rp.y = spawnOpts.y;
    rp.targetY = spawnOpts.y;
    rp.prevY = spawnOpts.y;
    rp.oldY = spawnOpts.y;
  }
  resetCharacterPoseToStanding(rp, {
    facing: rp.facing,
    onGround: spawnOpts.onGround !== undefined ? !!spawnOpts.onGround : true
  });
  if (typeof spawnOpts.currentGroundY === 'number') {
    rp.currentGroundY = spawnOpts.currentGroundY;
    rp.targetGroundY = spawnOpts.currentGroundY;
  } else if (rp.onGround) {
    rp.currentGroundY = rp.y + (rp.h || 70);
  }
}

/**
 * Pelny reset stanu meczowego zdalnego gracza miedzy meczami (pancerz, helm, Juggernaut,
 * statystyki K/D/PKT, bufor interpolacji oraz stan smierci/efektow).
 */
export function resetRemotePlayerMatchState(rp, spawnOpts = {}) {
  if (!rp) return;
  resetRemotePlayerRespawnState(rp, spawnOpts);
  resetRemoteInterpolationBuffer(rp, false);

  rp.isJuggernaut = false;
  rp.juggernautDeployAnim = 0;
  rp.hasVest = false;
  rp.vestHp = 0;
  rp.vestMaxHp = 60;
  rp.hasHelmet = false;
  rp.helmetHits = 0;
  rp.headshotImmunityTimer = 0;
  if (rp.visuals && typeof rp.visuals === 'object') {
    rp.visuals.hasVest = false;
    rp.visuals.hasHelmet = false;
  }
  if (rp.customVisuals && typeof rp.customVisuals === 'object') {
    rp.customVisuals.hasVest = false;
    rp.customVisuals.hasHelmet = false;
  }

  rp.kills = 0;
  rp.deaths = 0;
  rp.score = 0;
  rp.headshots = 0;
  rp.assists = 0;

  const baseMaxHp = rp.currentClass?.stats?.maxHp || rp.currentClass?.stats?.hp || 100;
  rp.maxHp = baseMaxHp;
  rp.hp = baseMaxHp;
}

function resolveRemoteFloorSurfaceY(x, feetY, fallbackGroundY) {
  let floorY = fallbackGroundY;
  if (!Array.isArray(ARENA_PLATFORMS) || typeof x !== 'number') return floorY;
  for (const plat of ARENA_PLATFORMS) {
    if (!plat || plat.isWall || plat.solid === false || plat.isPlatform === false) continue;
    if (plat.isCrossbar || plat.isCeiling || plat.isHanging || plat.id?.startsWith('ceil_') || plat.id?.startsWith('crossbar')) continue;
    const bnds = (typeof getPlatformBounds === 'function')
      ? getPlatformBounds(plat)
      : { minX: plat.x || 0, maxX: (plat.x || 0) + (plat.w || 0) };
    if (x >= bnds.minX - 4 && x <= bnds.maxX + 4) {
      const topY = (typeof getPlatformSurfaceY === 'function')
        ? getPlatformSurfaceY(plat, x, fallbackGroundY)
        : plat.y;
      if (typeof topY === 'number' && !Number.isNaN(topY) && topY >= feetY - 12 && topY < floorY) {
        floorY = topY;
      }
    }
  }
  return floorY;
}

/**
 * Aktualizacja i interpolacja pozycji wszystkich aktywnych zdalnych graczy w klatce update()
 * @param {number} groundY - Wysokosc odniesienia GROUND_Y do dekodowania relY
 * @param {number|null} [physicsGroundY] - Efektywna wysokosc dna aktywnej areny dla kolizji ragdolla
 * @param {number|null} [now] - Opcjonalny znacznik czasu ms (do deterministycznych testow)
 */
export function updateAllRemotePlayers(groundY, physicsGroundY = null, now = null) {
  const activeList = getActiveRemotePlayers();
  const sampleNow = (typeof now === 'number' && Number.isFinite(now)) ? now : Date.now();
  const refGroundYGlobal = (typeof groundY === 'number' && !Number.isNaN(groundY) && groundY > 0) ? groundY : GROUND_Y;
  const effectiveRagdollGroundY = (typeof physicsGroundY === 'number' && !Number.isNaN(physicsGroundY) && physicsGroundY > 0)
    ? physicsGroundY
    : resolveRemotePhysicsGroundY(refGroundYGlobal);

  for (const rp of activeList) {
    if (!rp || !rp.active) continue;

    const refGroundY = refGroundYGlobal;
    if (typeof rp._relGroundY === 'number' && !Number.isNaN(rp._relGroundY) && typeof refGroundY === 'number') {
      rp.groundY = refGroundY - rp._relGroundY;
    } else if (typeof rp.groundY !== 'number' || rp.groundY <= 0) {
      rp.groundY = refGroundY;
    }

    if (rp.isDead) {
      rp.hp = 0;
      rp.hitFlash = 0;
      rp.hitFlashJustTriggered = false;
      rp.burnTimer = 0;
      rp.burnIntensity = 0;
      rp.burnAttacker = null;
      rp.isJetpacking = false;
      rp.isRunning = false;
      rp.isAiming = false;
      rp.isShooting = false;

      const rpGibbedOrDissolved = !!(rp.isGibbed || rp.gibbed || (rp.acidDeath && (rp.acidDeath.active || rp.acidDeath.dissolved)));
      if (rpGibbedOrDissolved) {
        rp.bleedTimer = 0;
        rp.neckFountainTimer = 0;
        rp.bleeding = false;
        rp.bleedRate = 0;
      } else {
        if (!rp._ragdollDeathActive || !rp.ragdoll) {
          triggerRemotePlayerDeathRagdoll(rp, { groundY: effectiveRagdollGroundY });
        }
        if (rp.bleedTimer > 0) {
          rp.bleedTimer--;
          if (rp.bleedTimer % 2 === 0 && rp.ragdoll) {
            const woundX = rp.ragdoll.chest.x + (Math.random() * 8 - 4);
            const woundY = rp.ragdoll.chest.y + (Math.random() * 6 - 3);
            const pVx = rp.ragdoll.chest.x - rp.ragdoll.chest.oldX;
            const pVy = rp.ragdoll.chest.y - rp.ragdoll.chest.oldY;
            spawnBloodDrip(woundX, woundY, pVx * 0.35 + (Math.random() - 0.5) * 1.4, pVy * 0.35 + Math.random() * 1.2, 2);
          }
        }
        if (rp.neckFountainTimer > 0) {
          rp.neckFountainTimer--;
          if (rp.neckFountainTimer % 2 === 0) {
            const neckX = rp.ragdoll ? rp.ragdoll.chest.x : (rp.x + (rp.w || 24) / 2);
            const neckY = rp.ragdoll ? (rp.ragdoll.chest.y - 10) : (rp.y + 14);
            spawnBloodFountain(neckX, neckY, rp.facing || 1, 4);
          }
        }
        updatePlayerRagdoll(rp, effectiveRagdollGroundY);
      }
      if (rp.respawnTimer > 0) {
        rp.respawnTimer--;
      }
      continue;
    }

    // Spadek timerow animacji i wystrzalu
    if (rp.shootCooldown > 0) rp.shootCooldown--;
    if (rp.shootPoseTimer > 0) rp.shootPoseTimer--;
    if (rp.muzzleFlashTimer > 0) rp.muzzleFlashTimer--;
    if (rp.weaponKickback > 0.05) rp.weaponKickback *= 0.65; else rp.weaponKickback = 0;
    if (rp.muzzleRise > 0.005) rp.muzzleRise *= 0.72; else rp.muzzleRise = 0;
    if (rp.pumpTimer > 0) rp.pumpTimer--;
    if (rp.juggernautDeployAnim > 0) rp.juggernautDeployAnim = Math.max(0, rp.juggernautDeployAnim - 0.018);
    updatePlayerFeedback(rp);

    // Probkowanie bufora migawek (interpolacja z adaptacyjnym opoznieniem oraz ograniczona predykcja)
    const sample = sampleRemoteSnapshotState(rp, {
      now: sampleNow,
      refGroundY,
      physicsGroundY: effectiveRagdollGroundY,
      gravity: CONFIG.GRAVITY || 0.38,
      resolveFloorY: resolveRemoteFloorSurfaceY
    });

    if (sample) {
      applyRemoteSampleToPlayer(rp, sample, WEAPONS);
      rp.hasReceivedState = true;
      const effColH = (rp.staggerTimer > 0) ? 15 : ((rp.isProne) ? (rp.hitboxHeight || 26) : (rp.h || 70));
      rp._lastColH = effColH;
    } else {
      if (typeof rp._relY === 'number' && !Number.isNaN(rp._relY) && typeof refGroundY === 'number') {
        rp.targetY = refGroundY - rp._relY;
      }
      if (typeof rp._relCurrentGroundY === 'number' && !Number.isNaN(rp._relCurrentGroundY) && typeof refGroundY === 'number') {
        rp.targetGroundY = refGroundY - rp._relCurrentGroundY;
      }
      if (typeof rp._relAimY === 'number' && !Number.isNaN(rp._relAimY) && typeof refGroundY === 'number') {
        rp.aimY = refGroundY - rp._relAimY;
      }

      const effColH = (rp.staggerTimer > 0) ? 15 : ((rp.isProne) ? (rp.hitboxHeight || 26) : (rp.h || 70));
      if (typeof rp._lastColH === 'number' && rp._lastColH !== effColH && rp.onGround && rp.hasReceivedState) {
        rp.y -= (effColH - rp._lastColH);
      }
      rp._lastColH = effColH;

      const targetX = (typeof rp.targetX === 'number') ? rp.targetX : rp.x;
      const targetY = (typeof rp.targetY === 'number') ? rp.targetY : rp.y;
      const dx = targetX - rp.x;
      const dy = targetY - rp.y;
      const dist = Math.hypot(dx, dy);

      if (!rp.hasReceivedState || dist > 260) {
        rp.x = targetX;
        rp.y = targetY;
        if (rp.targetGroundY !== undefined) {
          rp.currentGroundY = rp.targetGroundY;
        } else {
          rp.currentGroundY = rp.onGround ? (rp.y + effColH) : null;
        }
        if (rp.pose && dist > 260) {
          rp.pose.initialized = false;
        }
        rp.burnTimer = 0;
        rp.burnIntensity = 0;
        rp.burnAttacker = null;
      } else {
        rp.x += dx * 0.65;
        rp.y += dy * 0.65;
        if (rp.onGround && !rp.isJumping) {
          const groundOffsetFromTop = (typeof rp.targetGroundY === 'number' && typeof targetY === 'number')
            ? (rp.targetGroundY - targetY)
            : effColH;
          rp.currentGroundY = rp.y + groundOffsetFromTop;
        } else {
          rp.currentGroundY = null;
        }
      }
    }

    // Obrot i orientacja sylwetki (yaw) - plynna interpolacja katowa
    let targetYaw = (typeof rp.targetYaw === 'number') ? rp.targetYaw : (rp.facing < 0 ? Math.PI : 0);
    if (rp.facing < 0 && Math.cos(targetYaw) > 0.1) {
      targetYaw = Math.PI;
    } else if (rp.facing > 0 && Math.cos(targetYaw) < -0.1) {
      targetYaw = 0;
    }
    if (typeof rp.yaw !== 'number') {
      rp.yaw = targetYaw;
    } else if (!sample) {
      let dyaw = targetYaw - rp.yaw;
      while (dyaw < -Math.PI) dyaw += Math.PI * 2;
      while (dyaw > Math.PI) dyaw -= Math.PI * 2;
      rp.yaw += dyaw * 0.35;
    }

    // Plynna waga pozycji celowania / trzymania broni przy ramieniu
    const isAimingOrShooting = (rp.shootPoseTimer > 0 || Math.abs((rp.aimX || 0) - rp.x) > 10);
    const targetPoseWeight = isAimingOrShooting ? 1 : 0;
    if (typeof rp.shootPoseWeight !== 'number') rp.shootPoseWeight = targetPoseWeight;
    else if (!sample || rp.shootPoseTimer > 0) {
      rp.shootPoseWeight += (targetPoseWeight - rp.shootPoseWeight) * 0.25;
    }

    if (!rp.gaitMode) rp.gaitMode = Math.abs(rp.vx || 0) > 0.1 ? 'JOG' : 'IDLE';

    // Animacja biegu / cyklu chodu (gdy migawka nie dostarcza stridePhase)
    const rSpeed = Math.abs(rp.vx || 0);
    if (rp.isRunning || rSpeed > 0.1) {
      rp.animTimer = (rp.animTimer || 0) + 0.22;
      if (!rp.isJumping && (!sample || typeof sample.stridePhase !== 'number')) {
        rp.stridePhase = (rp.stridePhase || 0) + rSpeed * 0.04;
      }
    }

    // Plynna orientacja sylwetki Iron Mana: zachowaj autorytatywny kat z sieci lub fallback do sprezyny katowej
    const remoteTurboInt = (typeof rp.turboIntensity === 'number' && rp.turboIntensity > 0) ? rp.turboIntensity : 0;
    if (rp.isDead || rp.isRolling || rp.onGround) {
      resetTurboFlightState(rp);
    } else if (rp.isTurboFlying || remoteTurboInt > 0.05) {
      rp.turboReleaseFrames = 0;
      if (!rp._hasNetTurboBodyAngle) {
        const rSpd = Math.hypot(rp.vx || 0, rp.vy || 0);
        const targetTurboAng = rp._hasNetTurboFlightAngle
          ? rp.turboFlightAngle
          : (rSpd > 0.6 ? computeTargetTurboFlightAngle(rp.vx || 0, rp.vy || -1, rp.facing || 1) : 0);
        stepTurboBodySpring(rp, targetTurboAng, true, 1, rp.vy || 0);
      }
    } else if (!rp._hasNetTurboBodyAngle && (Math.abs(rp.turboBodyAngle || 0) > 0.005 || Math.abs(rp.turboBodyAngVel || 0) > 0.005)) {
      rp.turboReleaseFrames = (rp.turboReleaseFrames || 0) + 1;
      const exitLean = Math.max(-0.22, Math.min(0.22, (rp.vx || 0) * 0.025)) * Math.max(0, 1 - rp.turboReleaseFrames / 18);
      stepTurboBodySpring(rp, exitLean, false, 1, rp.vy || 0);
    } else {
      rp.turboBodyAngle = 0;
      rp.turboBodyAngVel = 0;
      rp.turboFlightAngle = 0;
    }
    stepFlightKinematicsTelemetry(rp, rp.vy || 0, 1);

    // Czasteczki plomienia jetpacka u zdalnego gracza (pomin domyslny ogien przy legendarnych skrzydlach)
    const remoteWings = rp.customVisuals?.jetpackSkin;
    const hasCustomWings = (remoteWings === 'angel_wings' || remoteWings === 'obsidian_cyber_wings');
    if (rp.isJetpacking && !hasCustomWings) {
      const nozzle = getJetpackNozzlePos(rp);
      const defaultCol = (rp.team === 'CYAN') ? '#00e5ff' : '#f97316';
      const remoteFlameCol = rp.customVisuals?.jetpackColor || defaultCol;
      const remoteJetColors = getJetpackFlamePalette(remoteFlameCol).particles;
      spawnJetpackSparks(nozzle.x, nozzle.y, rp.facing, 4, remoteJetColors, rp.vx || 0, rp.vy || 0, nozzle.angle);
    }
  }

  // Synchronizacja legacy remotePlayer jesli aktywny
  if (remotePlayers.size > 0) {
    const firstActive = activeList[0];
    if (firstActive && remotePlayer !== firstActive) {
      remotePlayer.active = true;
      remotePlayer.peerId = firstActive.peerId;
      remotePlayer.slotIndex = firstActive.slotIndex;
      remotePlayer.x = firstActive.x;
      remotePlayer.y = firstActive.y;
      remotePlayer.vx = firstActive.vx;
      remotePlayer.vy = firstActive.vy;
      remotePlayer.facing = firstActive.facing;
      remotePlayer.hp = firstActive.hp;
      remotePlayer.team = firstActive.team;
      remotePlayer.name = firstActive.name;
      if (remotePlayer.gender !== firstActive.gender) {
        remotePlayer.gender = firstActive.gender || 'male';
        remotePlayer.customVisuals = firstActive.customVisuals;
        remotePlayer._visualsDirty = true;
      }
      remotePlayer.currentWeapon = firstActive.currentWeapon;
      remotePlayer.isAiming = firstActive.isAiming;
      remotePlayer.aimX = firstActive.aimX;
      remotePlayer.aimY = firstActive.aimY;
      remotePlayer.aimAngle = firstActive.aimAngle;
      remotePlayer.isDead = firstActive.isDead;
      remotePlayer.isHolstered = firstActive.isHolstered;
      remotePlayer.isCrouching = firstActive.isCrouching;
      remotePlayer.isProne = firstActive.isProne;
      remotePlayer.isJumping = firstActive.isJumping;
      remotePlayer.isJetpacking = firstActive.isJetpacking;
      remotePlayer.isTurboFlying = !!firstActive.isTurboFlying;
      remotePlayer.turboIntensity = firstActive.turboIntensity || 0;
      remotePlayer.turboBodyAngle = (typeof firstActive.turboBodyAngle === 'number' && Number.isFinite(firstActive.turboBodyAngle)) ? firstActive.turboBodyAngle : 0;
      remotePlayer.turboFlightAngle = (typeof firstActive.turboFlightAngle === 'number' && Number.isFinite(firstActive.turboFlightAngle)) ? firstActive.turboFlightAngle : 0;
      remotePlayer.isRolling = !!firstActive.isRolling;
      remotePlayer.rollStage = firstActive.isRolling ? (firstActive.rollStage || 'ROLL') : 'NONE';
      remotePlayer.rollProgress = firstActive.isRolling ? (firstActive.rollProgress || 0) : 0;
      remotePlayer.rollDir = firstActive.rollDir || firstActive.facing || 1;
      remotePlayer.rollPrevHeight = firstActive.isRolling ? (firstActive.rollPrevHeight || 0) : 0;
      remotePlayer.onGround = firstActive.onGround;
      remotePlayer.currentGroundY = firstActive.currentGroundY;
      remotePlayer.groundY = firstActive.groundY;
      remotePlayer.h = firstActive.h;
      remotePlayer.w = firstActive.w;
      remotePlayer.hitboxHeight = firstActive.hitboxHeight;
      remotePlayer.pelvisY = firstActive.pelvisY;
      remotePlayer.gaitMode = firstActive.gaitMode;
      remotePlayer.staggerTimer = firstActive.staggerTimer;
      remotePlayer.staggerLanded = firstActive.staggerLanded;
      remotePlayer.shootPoseTimer = firstActive.shootPoseTimer;
      remotePlayer.muzzleFlashTimer = firstActive.muzzleFlashTimer;
      remotePlayer.weaponKickback = firstActive.weaponKickback;
      remotePlayer.muzzleRise = firstActive.muzzleRise;
      remotePlayer.ragdoll = firstActive.ragdoll;
      remotePlayer.respawnTimer = firstActive.respawnTimer;
      remotePlayer.hasHead = firstActive.hasHead;
      remotePlayer.decapitated = firstActive.decapitated;
      remotePlayer._ragdollDeathActive = firstActive._ragdollDeathActive;
    }
  }
}
