// =============================================================================
// NETWORK/SENDERS.JS - SERIALIZACJA I WYSYLANIE PAKIETOW SIECIOWYCH
// =============================================================================

import { player, normalizeGender } from '../player.js';
import { GROUND_Y } from '../world.js';
import { getActiveBots, setBotCount, balanceBotClasses } from '../bot.js';
import { refreshDeathmatchParticipants, TEAMS } from '../deathmatch/index.js';
import { getLocalPlayerCustomVisuals } from '../player/hair.js';
import { isZombieModeActive } from '../zombie/index.js';
import { mpMatchConfig, getTotalMpBotCount, setMpTeamBots } from '../networkMatch.js';
import { getActiveRemotePlayers } from '../networkPlayers.js';
import { wsState } from '../networkWebSocket.js';
import { getLocalPlayerRankInfo, getPlayerXP } from '../progression.js';
import { isValidShopSkinForSlot } from '../shop/catalog.js';
import {
  networkState,
  applyTeamVisuals,
  broadcastNetworkPacket,
  isNetworkActive,
  isMatchHost,
  isMatchActive,
  encodeNetworkY
} from './state.js';

export function sendPlayerState(localPlayer) {
  if (!isNetworkActive()) return;

  const now = performance.now();
  const isIdle = (
    Math.abs(localPlayer.vx || 0) < 0.05 &&
    Math.abs(localPlayer.vy || 0) < 0.05 &&
    !localPlayer.isAiming &&
    !localPlayer.isJetpacking &&
    !localPlayer.isJumping &&
    !localPlayer.isKickCharging
  );
  const minInterval = (wsState && wsState.connected) ? (isIdle ? 100 : 33) : 20;
  const deathTransition = (Boolean(localPlayer.isDead) !== Boolean(networkState._lastSentIsDead));
  if (!deathTransition && (now - networkState.lastStateSent < minInterval)) return;
  networkState.lastStateSent = now;
  networkState._lastSentIsDead = !!localPlayer.isDead;
  networkState._pStateSeq = (networkState._pStateSeq || 0) + 1;

  const resolvedGender = normalizeGender(localPlayer.gender || localPlayer.customVisuals?.gender);
  const rawActiveVisuals = {
    ...(typeof getLocalPlayerCustomVisuals === 'function' ? getLocalPlayerCustomVisuals() : {}),
    ...(localPlayer.customVisuals || {}),
    gender: resolvedGender
  };
  // Kompaktowa walidacja kosmetykow sklepowych: pomijamy null, aby nie marnowac bajtow w WS (limit 2048 B)
  const activeVisuals = { ...rawActiveVisuals };
  const compactShopCosmetics = {};
  if (isValidShopSkinForSlot('jetpackSkin', activeVisuals.jetpackSkin)) {
    compactShopCosmetics.jetpackSkin = activeVisuals.jetpackSkin;
  } else {
    delete activeVisuals.jetpackSkin;
  }
  if (isValidShopSkinForSlot('bootsSkin', activeVisuals.bootsSkin)) {
    compactShopCosmetics.bootsSkin = activeVisuals.bootsSkin;
  } else {
    delete activeVisuals.bootsSkin;
  }
  if (isValidShopSkinForSlot('effectSkin', activeVisuals.trailEffect)) {
    compactShopCosmetics.trailEffect = activeVisuals.trailEffect;
  } else {
    delete activeVisuals.trailEffect;
  }
  if (isValidShopSkinForSlot('headSkin', activeVisuals.headSkin)) {
    compactShopCosmetics.headSkin = activeVisuals.headSkin;
  } else {
    delete activeVisuals.headSkin;
  }
  if (isValidShopSkinForSlot('costumeSkin', activeVisuals.costumeSkin)) {
    compactShopCosmetics.costumeSkin = activeVisuals.costumeSkin;
  } else {
    delete activeVisuals.costumeSkin;
  }
  if (isValidShopSkinForSlot('killFxSkin', activeVisuals.killFxSkin)) {
    compactShopCosmetics.killFxSkin = activeVisuals.killFxSkin;
  } else {
    delete activeVisuals.killFxSkin;
  }
  const hasCompactSc = Object.keys(compactShopCosmetics).length > 0;
  let visualsToSend = undefined;
  let scToSend = undefined;
  if (Object.keys(activeVisuals).length > 0) {
    const visualsKey = JSON.stringify(activeVisuals);
    if (visualsKey !== networkState._lastSentVisualsKey || (now - (networkState._lastVisualsSent || 0)) > 2500) {
      visualsToSend = activeVisuals;
      scToSend = hasCompactSc ? compactShopCosmetics : undefined;
      networkState._lastSentVisualsKey = visualsKey;
      networkState._lastVisualsSent = now;
    }
  }

  const refGroundY = (typeof GROUND_Y === 'number' && GROUND_Y > 0) ? GROUND_Y : 1000;
  const curGroundY = (typeof localPlayer.currentGroundY === 'number' && !Number.isNaN(localPlayer.currentGroundY))
    ? Math.round(localPlayer.currentGroundY * 10) / 10
    : null;
  const relCurGroundY = (curGroundY !== null)
    ? encodeNetworkY(curGroundY, refGroundY)
    : null;
  const basePlayerGroundY = (typeof localPlayer.groundY === 'number' && !Number.isNaN(localPlayer.groundY) && localPlayer.groundY > 0)
    ? Math.round(localPlayer.groundY * 10) / 10
    : undefined;
  const relBaseGroundY = (basePlayerGroundY !== undefined)
    ? encodeNetworkY(basePlayerGroundY, refGroundY)
    : undefined;

  try {
    broadcastNetworkPacket({
      type: 'p_state',
      seq: networkState._pStateSeq,
      x: Math.round(localPlayer.x * 10) / 10,
      y: Math.round(localPlayer.y * 10) / 10,
      relY: encodeNetworkY(localPlayer.y, refGroundY),
      vx: Math.round(localPlayer.vx * 10) / 10,
      vy: Math.round(localPlayer.vy * 10) / 10,
      facing: localPlayer.facing,
      yaw: (typeof localPlayer.yaw === 'number') ? Math.round(localPlayer.yaw * 100) / 100 : (localPlayer.facing < 0 ? 3.14 : 0),
      targetYaw: (typeof localPlayer.targetYaw === 'number') ? Math.round(localPlayer.targetYaw * 100) / 100 : (localPlayer.facing < 0 ? 3.14 : 0),
      headPitch: (typeof localPlayer.headPitch === 'number') ? Math.round(localPlayer.headPitch * 100) / 100 : 0,
      torsoTilt: (typeof localPlayer.torsoTilt === 'number') ? Math.round(localPlayer.torsoTilt * 100) / 100 : 0,
      shootPoseWeight: (typeof localPlayer.shootPoseWeight === 'number') ? Math.round(localPlayer.shootPoseWeight * 100) / 100 : (localPlayer.isAiming ? 1 : 0),
      holsterWeight: (typeof localPlayer.holsterWeight === 'number') ? Math.round(localPlayer.holsterWeight * 100) / 100 : 0,
      stridePhase: (typeof localPlayer.stridePhase === 'number') ? Math.round(localPlayer.stridePhase * 100) / 100 : 0,
      aimX: Math.round(localPlayer.aimX),
      aimY: Math.round(localPlayer.aimY),
      relAimY: encodeNetworkY(localPlayer.aimY, refGroundY),
      aimAngle: Math.round((localPlayer.aimAngle || 0) * 100) / 100,
      isJumping: !!localPlayer.isJumping,
      isCrouching: !!localPlayer.isCrouching,
      isProne: !!localPlayer.isProne,
      staggerTimer: localPlayer.staggerTimer || 0,
      staggerLanded: !!localPlayer.staggerLanded,
      isRunning: !!localPlayer.isRunning,
      isAiming: !!localPlayer.isAiming,
      onGround: !!localPlayer.onGround,
      currentGroundY: curGroundY,
      relCurrentGroundY: relCurGroundY,
      groundY: basePlayerGroundY,
      relGroundY: relBaseGroundY,
      h: (typeof localPlayer.h === 'number' && localPlayer.h > 0) ? Math.round(localPlayer.h * 10) / 10 : undefined,
      hitboxHeight: (typeof localPlayer.hitboxHeight === 'number' && localPlayer.hitboxHeight > 0) ? Math.round(localPlayer.hitboxHeight * 10) / 10 : undefined,
      pelvisY: (typeof localPlayer.pelvisY === 'number' && !Number.isNaN(localPlayer.pelvisY)) ? Math.round(localPlayer.pelvisY * 100) / 100 : -11.8,
      isKickCharging: !!localPlayer.isKickCharging,
      kickCharge: Math.round((localPlayer.kickCharge || 0) * 100) / 100,
      hp: localPlayer.hp,
      maxHp: localPlayer.maxHp || 100,
      hasVest: !!localPlayer.hasVest,
      hasHelmet: !!localPlayer.hasHelmet,
      helmetHits: Math.max(0, Math.round(localPlayer.helmetHits ?? 0)),
      vestHp: Math.round(localPlayer.vestHp || 0),
      vestMaxHp: Math.round(localPlayer.vestMaxHp || 60),
      isJuggernaut: !!localPlayer.isJuggernaut,
      isDead: !!localPlayer.isDead,
      lifeEpoch: localPlayer._lifeEpoch || 0,
      deathEpoch: localPlayer._deathEpoch || 0,
      spawnProtectionTimer: Math.max(0, Math.round(localPlayer.spawnProtectionTimer || 0)),
      ...(localPlayer.isDead && localPlayer.deathImpulse ? {
        impVx: Math.round((localPlayer.deathImpulse.vx || 0) * 100) / 100,
        impVy: Math.round((localPlayer.deathImpulse.vy || 0) * 100) / 100,
        decapitated: !!localPlayer.decapitated
      } : {}),
      ...(localPlayer.isDead && localPlayer.deathHitPoint ? {
        hitX: Math.round(localPlayer.deathHitPoint.x * 10) / 10,
        hitY: Math.round(localPlayer.deathHitPoint.y * 10) / 10,
        relHitY: encodeNetworkY(localPlayer.deathHitPoint.y, refGroundY)
      } : {}),
      selectedClass: localPlayer.selectedClass || localPlayer.currentClass?.id || 'STRIKER',
      classId: localPlayer.currentClass?.id || localPlayer.selectedClass || 'STRIKER',
      gender: resolvedGender,
      ...(visualsToSend ? { customVisuals: visualsToSend } : {}),
      ...(scToSend ? { sc: scToSend } : {}),
      team: localPlayer.team,
      name: localPlayer.name,
      rankId: localPlayer.rankId || getLocalPlayerRankInfo().rankId,
      rankXp: getPlayerXP(),
      currentWeaponId: localPlayer.currentWeapon ? localPlayer.currentWeapon.id : 'AK47',
      isHolstered: !!localPlayer.isHolstered,
      isJetpacking: !!localPlayer.isJetpacking,
      isTurboFlying: !!localPlayer.isTurboFlying,
      turboIntensity: Math.round((localPlayer.turboIntensity || 0) * 100) / 100,
      ...((localPlayer.isTurboFlying || (localPlayer.turboIntensity || 0) > 0.01 || Math.abs(localPlayer.turboBodyAngle || 0) > 0.002) ? {
        ...(typeof localPlayer.turboBodyAngle === 'number' && Number.isFinite(localPlayer.turboBodyAngle)
          ? { turboBodyAngle: Math.round(localPlayer.turboBodyAngle * 1000) / 1000 }
          : {}),
        ...(typeof localPlayer.turboFlightAngle === 'number' && Number.isFinite(localPlayer.turboFlightAngle)
          ? { turboFlightAngle: Math.round(localPlayer.turboFlightAngle * 1000) / 1000 }
          : {})
      } : {}),
      ...(localPlayer.isRolling ? {
        isRolling: true,
        rollStage: (localPlayer.rollStage === 'DIVE' || localPlayer.rollStage === 'ROLL') ? localPlayer.rollStage : 'ROLL',
        rollProgress: Math.round(Math.max(0, Math.min(1, Number.isFinite(localPlayer.rollProgress) ? localPlayer.rollProgress : 0)) * 1000) / 1000,
        rollDir: (localPlayer.rollDir && localPlayer.rollDir < 0) ? -1 : 1,
        ...((typeof localPlayer.rollPrevHeight === 'number' && Number.isFinite(localPlayer.rollPrevHeight) && localPlayer.rollPrevHeight > 0)
          ? { rollPrevHeight: Math.round(localPlayer.rollPrevHeight * 10) / 10 }
          : {})
      } : {}),
      jetFuel: Math.round(localPlayer.jetFuel || 0),
      burnTimer: Math.max(0, Math.round(localPlayer.burnTimer || 0)),
      burnIntensity: Math.round((localPlayer.burnIntensity || 0) * 100) / 100,
      gaitMode: localPlayer.gaitMode || 'IDLE'
    });
  } catch (e) {
    console.warn('[P2P] Send player state error:', e);
  }
}

export function sendKillstreakEvent(payload, owner = null) {
  if (!isNetworkActive() || !payload || !payload.subType) return;
  let ownerBotIdx = -1;
  if (owner && owner.isBot) {
    const activeBots = getActiveBots();
    ownerBotIdx = activeBots.indexOf(owner);
  }
  try {
    broadcastNetworkPacket({
      type: 'killstreak_event',
      ...payload,
      ...(ownerBotIdx >= 0 ? { ownerBotIdx } : {}),
      senderName: (owner && owner.name) ? owner.name : (player?.name || 'OPERATOR'),
      senderTeam: (owner && owner.team) ? owner.team : (player?.team || null)
    });
  } catch (e) {
    console.warn('[NET] Send killstreak event error:', e);
  }
}

export function sendShootEvent(weaponId, muzzleX, muzzleY, aimAngle) {
  if (!isNetworkActive()) return;
  try {
    broadcastNetworkPacket({
      type: 'shoot',
      weaponId: weaponId,
      x: Math.round(muzzleX * 10) / 10,
      y: Math.round(muzzleY * 10) / 10,
      relY: Math.round((GROUND_Y - muzzleY) * 10) / 10,
      aimAngle: Math.round(aimAngle * 1000) / 1000
    });
  } catch (e) { }
}

export function sendObstacleAdd(obstacle) {
  if (isNetworkActive()) {
    try { broadcastNetworkPacket({ type: 'obs_add', obs: obstacle }); } catch (_) {}
  }
}

export function sendObstacleRemove(obs) {
  if (isNetworkActive()) {
    try { broadcastNetworkPacket({ type: 'obs_rem', x: obs.x, y: obs.y, type: obs.type }); } catch (_) {}
  }
}

export function sendObstacleClear() {
  if (isNetworkActive()) {
    try { broadcastNetworkPacket({ type: 'obs_clr' }); } catch (_) {}
  }
}

export function sendObstacleUndo() {
  if (isNetworkActive()) {
    try { broadcastNetworkPacket({ type: 'obs_undo' }); } catch (_) {}
  }
}

export function sendArenaSwitch(arenaId) {
  if (isNetworkActive()) {
    try { broadcastNetworkPacket({ type: 'arena_sw', arenaId, zombieMode: isZombieModeActive() }); } catch (_) {}
  }
}

export function sendReturnToLobby() {
  if (isNetworkActive()) {
    try { broadcastNetworkPacket({ type: 'return_to_lobby' }); } catch (_) {}
  }
}

export function sendBotsState(activeBotsList, options = {}) {
  if (!isMatchHost() || !isMatchActive()) return;
  const now = performance.now();
  const minInterval = (wsState && wsState.connected) ? 40 : 22;
  if (!options.force && now - (networkState.lastBotsStateSent || 0) < minInterval) return;
  networkState.lastBotsStateSent = now;

  const refGroundY = (typeof GROUND_Y === 'number' && GROUND_Y > 0) ? GROUND_Y : 1000;
  try {
    broadcastNetworkPacket({
      type: 'bots_state',
      bots: activeBotsList.map((b, idx) => {
        const curBotGroundY = (typeof b.currentGroundY === 'number' && !Number.isNaN(b.currentGroundY))
          ? Math.round(b.currentGroundY * 10) / 10
          : null;
        const baseBotGroundY = (typeof b.groundY === 'number' && !Number.isNaN(b.groundY) && b.groundY > 0)
          ? Math.round(b.groundY * 10) / 10
          : undefined;
        return {
          idx,
          id: b.id,
          x: Math.round(b.x * 10) / 10,
          y: Math.round(b.y * 10) / 10,
          relY: encodeNetworkY(b.y, refGroundY),
          vx: Math.round((b.vx || 0) * 10) / 10,
          vy: Math.round((b.vy || 0) * 10) / 10,
          facing: b.facing || 1,
          aimX: Math.round(b.aimX || 0),
          aimY: Math.round(b.aimY || 0),
          relAimY: encodeNetworkY(b.aimY || 0, refGroundY),
          aimAngle: Math.round((b.aimAngle || 0) * 100) / 100,
          isJumping: !!b.isJumping,
          isCrouching: !!b.isCrouching,
          isProne: !!b.isProne,
          staggerTimer: b.staggerTimer || 0,
          staggerLanded: !!b.staggerLanded,
          onGround: !!b.onGround,
          currentGroundY: curBotGroundY,
          relCurrentGroundY: curBotGroundY !== null ? encodeNetworkY(curBotGroundY, refGroundY) : null,
          groundY: baseBotGroundY,
          relGroundY: baseBotGroundY !== undefined ? encodeNetworkY(baseBotGroundY, refGroundY) : undefined,
          h: (typeof b.h === 'number' && b.h > 0) ? Math.round(b.h * 10) / 10 : undefined,
          hitboxHeight: (typeof b.hitboxHeight === 'number' && b.hitboxHeight > 0) ? Math.round(b.hitboxHeight * 10) / 10 : undefined,
          pelvisY: (typeof b.pelvisY === 'number' && !Number.isNaN(b.pelvisY)) ? Math.round(b.pelvisY * 100) / 100 : -11.8,
          torsoTilt: (typeof b.torsoTilt === 'number') ? Math.round(b.torsoTilt * 100) / 100 : 0,
          gaitMode: b.gaitMode || 'IDLE',
          isRunning: !!b.isRunning,
          isJetpacking: !!b.isJetpacking,
          isTurboFlying: !!b.isTurboFlying,
          turboIntensity: Math.round((b.turboIntensity || 0) * 100) / 100,
          ...((b.isTurboFlying || (b.turboIntensity || 0) > 0.01 || Math.abs(b.turboBodyAngle || 0) > 0.002) ? {
            ...(typeof b.turboBodyAngle === 'number' && Number.isFinite(b.turboBodyAngle)
              ? { turboBodyAngle: Math.round(b.turboBodyAngle * 1000) / 1000 }
              : {}),
            ...(typeof b.turboFlightAngle === 'number' && Number.isFinite(b.turboFlightAngle)
              ? { turboFlightAngle: Math.round(b.turboFlightAngle * 1000) / 1000 }
              : {})
          } : {}),
          ...(b.isRolling ? {
            isRolling: true,
            rollStage: (b.rollStage === 'DIVE' || b.rollStage === 'ROLL') ? b.rollStage : 'ROLL',
            rollProgress: Math.round(Math.max(0, Math.min(1, Number.isFinite(b.rollProgress) ? b.rollProgress : 0)) * 1000) / 1000,
            rollDir: (b.rollDir && b.rollDir < 0) ? -1 : 1,
            ...((typeof b.rollPrevHeight === 'number' && Number.isFinite(b.rollPrevHeight) && b.rollPrevHeight > 0)
              ? { rollPrevHeight: Math.round(b.rollPrevHeight * 10) / 10 }
              : {})
          } : {}),
          hp: (typeof b.hp === 'number') ? b.hp : 100,
          maxHp: b.maxHp || 100,
          hasVest: !!b.hasVest,
          vestHp: Math.round(b.vestHp || 0),
          vestMaxHp: Math.round(b.vestMaxHp || 60),
          hasHelmet: !!b.hasHelmet,
          helmetHits: Math.max(0, Math.round(b.helmetHits ?? 0)),
          isJuggernaut: !!b.isJuggernaut,
          isDead: !!b.isDead,
          gender: normalizeGender(b.gender || b.customVisuals?.gender),
          combatRole: b.combatRole || 'ASSAULT',
          selectedClass: b.selectedClass || b.currentClass?.id || 'STRIKER',
          currentWeaponId: b.currentWeapon ? b.currentWeapon.id : 'AK47',
          team: b.team || 'ORANGE',
          name: b.name
        };
      })
    });
  } catch (e) { }
}

export function sendBotShootEvent(botIdx, weaponId, muzzleX, muzzleY, aimAngle) {
  if (!networkState.isHost || !isNetworkActive()) return;
  try {
    broadcastNetworkPacket({
      type: 'bot_shoot',
      botIdx: botIdx,
      weaponId: weaponId,
      x: Math.round(muzzleX * 10) / 10,
      y: Math.round(muzzleY * 10) / 10,
      relY: Math.round((GROUND_Y - muzzleY) * 10) / 10,
      aimAngle: Math.round(aimAngle * 1000) / 1000
    });
  } catch (e) { }
}

export function sendDamageEvent(damageData) {
  if (!isNetworkActive()) return;
  try {
    broadcastNetworkPacket({
      type: 'deal_dmg',
      ...damageData
    });
  } catch (_) {}
}

export function sendKillBroadcast(killData) {
  if (!isNetworkActive()) return;
  try {
    broadcastNetworkPacket({
      type: 'kill_event',
      ...killData
    });
  } catch (_) {}
}

export function sendGrenadeThrow(targetX, targetY, power, originX, originY, fuse = null, throwType = 'GRENADE') {
  if (!isNetworkActive()) return;
  try {
    broadcastNetworkPacket({
      type: 'grenade_throw',
      throwType: throwType || 'GRENADE',
      x: Math.round(targetX * 10) / 10,
      y: Math.round(targetY * 10) / 10,
      relY: Math.round((GROUND_Y - targetY) * 10) / 10,
      power: Math.round(power * 100) / 100,
      originX: originX != null ? Math.round(originX * 10) / 10 : null,
      originY: originY != null ? Math.round(originY * 10) / 10 : null,
      relOriginY: originY != null ? Math.round((GROUND_Y - originY) * 10) / 10 : null,
      fuse: (typeof fuse === 'number' && fuse > 0) ? Math.round(fuse) : null
    });
  } catch (_) {}
}

export function sendTomahawkThrow(targetX, targetY, power, originX, originY) {
  if (!isNetworkActive()) return;
  try {
    broadcastNetworkPacket({
      type: 'tomahawk_throw',
      x: Math.round(targetX * 10) / 10,
      y: Math.round(targetY * 10) / 10,
      relY: Math.round((GROUND_Y - targetY) * 10) / 10,
      power: Math.round(power * 100) / 100,
      originX: originX != null ? Math.round(originX * 10) / 10 : null,
      originY: originY != null ? Math.round(originY * 10) / 10 : null,
      relOriginY: originY != null ? Math.round((GROUND_Y - originY) * 10) / 10 : null
    });
  } catch (_) {}
}

export function sendDeathmatchSync(dmState) {
  if (!isMatchHost() || !isMatchActive()) return;
  try {
    broadcastNetworkPacket({
      type: 'dm_sync',
      timeRemaining: Math.round(dmState.timeRemaining * 10) / 10,
      elapsedTime: Math.round((dmState.elapsedTime || 0) * 10) / 10,
      scoreCyan: dmState.teamScores ? (dmState.teamScores[TEAMS.CYAN] || 0) : 0,
      scoreOrange: dmState.teamScores ? (dmState.teamScores[TEAMS.ORANGE] || 0) : 0,
      matchEnded: !!dmState.matchEnded,
      endReason: dmState.endReason || null,
      winCondition: dmState.winCondition || 'BOTH',
      fragLimit: dmState.fragLimit || 25,
      endCelebrationTimer: dmState.endCelebrationTimer || 0,
      zombieMode: isZombieModeActive()
    });
  } catch (_) {}
}

export function sendAcidSurgeSync(acidState) {
  if (!isMatchHost() || !isMatchActive()) return;
  const refGroundY = (typeof GROUND_Y === 'number' && GROUND_Y > 0) ? GROUND_Y : 1000;
  try {
    broadcastNetworkPacket({
      type: 'acid_sync',
      state: acidState.state,
      timer: Math.round(acidState.timer * 10) / 10,
      currentY: Math.round(acidState.currentY),
      relCurrentY: encodeNetworkY(acidState.currentY, refGroundY)
    });
  } catch (_) {}
}

export function broadcastMpRoster() {
  const totalBots = getTotalMpBotCount();
  setBotCount(totalBots);
  applyTeamVisuals(networkState.isHost);
  balanceBotClasses(player, getActiveBots());
  refreshDeathmatchParticipants(player, getActiveBots(), getActiveRemotePlayers());
  if (typeof window !== 'undefined' && typeof window.syncMpRosterUI === 'function') {
    window.syncMpRosterUI();
  }

  if (networkState.isConnected && networkState.conn) {
    try {
      if (networkState.isHost) {
        networkState.conn.send({
          type: 'mp_roster_sync',
          mpMatchConfig: mpMatchConfig,
          botCount: totalBots
        });
      } else {
        networkState.conn.send({
          type: 'mp_client_team_request',
          team: mpMatchConfig.clientTeam
        });
      }
    } catch (_) {}
  }
}

export function broadcastMpBotCount(count) {
  setMpTeamBots('beta', count);
  broadcastMpRoster();
}
