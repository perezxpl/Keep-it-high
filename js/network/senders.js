// =============================================================================
// NETWORK/SENDERS.JS - SERIALIZACJA I WYSYLANIE PAKIETOW SIECIOWYCH
// =============================================================================

import { player } from '../player.js';
import { GROUND_Y } from '../world.js';
import { getActiveBots, setBotCount, balanceBotClasses } from '../bot.js';
import { refreshDeathmatchParticipants, TEAMS } from '../deathmatch/index.js';
import { getLocalPlayerCustomVisuals } from '../player/hair.js';
import { isZombieModeActive } from '../zombie/index.js';
import { mpMatchConfig, getTotalMpBotCount, setMpTeamBots } from '../networkMatch.js';
import { getActiveRemotePlayers } from '../networkPlayers.js';
import { wsState } from '../networkWebSocket.js';
import {
  networkState,
  applyTeamVisuals,
  broadcastNetworkPacket,
  isNetworkActive,
  isMatchHost,
  isMatchActive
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
  if (now - networkState.lastStateSent < minInterval) return;
  networkState.lastStateSent = now;
  networkState._pStateSeq = (networkState._pStateSeq || 0) + 1;

  const activeVisuals = { ...(typeof getLocalPlayerCustomVisuals === 'function' ? getLocalPlayerCustomVisuals() : {}), ...(localPlayer.customVisuals || {}) };
  let visualsToSend = undefined;
  if (Object.keys(activeVisuals).length > 0) {
    const visualsKey = JSON.stringify(activeVisuals);
    if (visualsKey !== networkState._lastSentVisualsKey || (now - (networkState._lastVisualsSent || 0)) > 2500) {
      visualsToSend = activeVisuals;
      networkState._lastSentVisualsKey = visualsKey;
      networkState._lastVisualsSent = now;
    }
  }

  try {
    broadcastNetworkPacket({
      type: 'p_state',
      seq: networkState._pStateSeq,
      x: Math.round(localPlayer.x * 10) / 10,
      y: Math.round(localPlayer.y * 10) / 10,
      relY: Math.round((GROUND_Y - localPlayer.y) * 10) / 10,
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
      relAimY: Math.round((GROUND_Y - localPlayer.aimY) * 10) / 10,
      aimAngle: Math.round((localPlayer.aimAngle || 0) * 100) / 100,
      isJumping: !!localPlayer.isJumping,
      isCrouching: !!localPlayer.isCrouching,
      isProne: !!localPlayer.isProne,
      staggerTimer: localPlayer.staggerTimer || 0,
      staggerLanded: !!localPlayer.staggerLanded,
      isRunning: !!localPlayer.isRunning,
      isAiming: !!localPlayer.isAiming,
      onGround: !!localPlayer.onGround,
      currentGroundY: (typeof localPlayer.currentGroundY === 'number') ? Math.round(localPlayer.currentGroundY * 10) / 10 : undefined,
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
      selectedClass: localPlayer.selectedClass || localPlayer.currentClass?.id || 'STRIKER',
      classId: localPlayer.currentClass?.id || localPlayer.selectedClass || 'STRIKER',
      ...(visualsToSend ? { customVisuals: visualsToSend } : {}),
      team: localPlayer.team,
      name: localPlayer.name,
      currentWeaponId: localPlayer.currentWeapon ? localPlayer.currentWeapon.id : 'AK47',
      isHolstered: !!localPlayer.isHolstered,
      isJetpacking: !!localPlayer.isJetpacking,
      jetFuel: Math.round(localPlayer.jetFuel || 0),
      burnTimer: Math.max(0, Math.round(localPlayer.burnTimer || 0)),
      burnIntensity: Math.round((localPlayer.burnIntensity || 0) * 100) / 100,
      gaitMode: localPlayer.gaitMode || 'run'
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

export function sendBotsState(activeBotsList) {
  if (!isMatchHost() || !isMatchActive()) return;
  const now = performance.now();
  const minInterval = (wsState && wsState.connected) ? 40 : 22;
  if (now - (networkState.lastBotsStateSent || 0) < minInterval) return;
  networkState.lastBotsStateSent = now;

  try {
    broadcastNetworkPacket({
      type: 'bots_state',
      bots: activeBotsList.map((b, idx) => ({
        idx,
        id: b.id,
        x: Math.round(b.x * 10) / 10,
        y: Math.round(b.y * 10) / 10,
        relY: Math.round((GROUND_Y - b.y) * 10) / 10,
        vx: Math.round((b.vx || 0) * 10) / 10,
        vy: Math.round((b.vy || 0) * 10) / 10,
        facing: b.facing || 1,
        aimX: Math.round(b.aimX || 0),
        aimY: Math.round(b.aimY || 0),
        relAimY: Math.round((GROUND_Y - (b.aimY || 0)) * 10) / 10,
        aimAngle: Math.round((b.aimAngle || 0) * 100) / 100,
        isJumping: !!b.isJumping,
        isProne: !!b.isProne,
        isRunning: !!b.isRunning,
        isJetpacking: !!b.isJetpacking,
        hp: (typeof b.hp === 'number') ? b.hp : 100,
        maxHp: b.maxHp || 100,
        hasVest: !!b.hasVest,
        vestHp: Math.round(b.vestHp || 0),
        vestMaxHp: Math.round(b.vestMaxHp || 60),
        hasHelmet: !!b.hasHelmet,
        helmetHits: Math.max(0, Math.round(b.helmetHits ?? 0)),
        isJuggernaut: !!b.isJuggernaut,
        isDead: !!b.isDead,
        selectedClass: b.selectedClass || b.currentClass?.id || 'STRIKER',
        currentWeaponId: b.currentWeapon ? b.currentWeapon.id : 'AK47',
        team: b.team || 'ORANGE',
        name: b.name
      }))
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
  try {
    broadcastNetworkPacket({
      type: 'acid_sync',
      state: acidState.state,
      timer: Math.round(acidState.timer * 10) / 10,
      currentY: Math.round(acidState.currentY)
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
