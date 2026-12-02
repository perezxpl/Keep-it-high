// =============================================================================
// NETWORK/HANDLERS.JS - ROUTING I PRZETWARZANIE PRZYCHODZACYCH PAKIETOW
// =============================================================================

import { player, setPlayerClass } from '../player.js';
import { WEAPONS, shootWeapon } from '../weapons.js';
import { customObstacles, obstacles, setCustomObstacles, clearCustomObstacles, undoCustomObstacle, activeArenaId, switchArena, normalizeObstacleType } from '../obstacles.js';
import { spawnJetpackSparks, GROUND_Y, triggerScreenShake, resize } from '../world.js';
import { getActiveBots, setBotCount, botCount, balanceBotClasses, setBotDifficulty } from '../bot.js';
import { refreshDeathmatchParticipants, deathmatchState, TEAMS, finishDeathmatch } from '../deathmatch/index.js';
import { triggerCombatFeedBanner } from '../ui/combatFeed.js';
import { ACID_SURGE_SYSTEM, playAcidSurgeSiren } from '../arenas/arena2/state.js';
import { spawnAeroSuperGrenade, spawnThrownTomahawk, spawnMolotovCocktail } from '../projectiles.js';
import { applyRemoteZombiesState, applyRemoteZombieDamage, setZombieModeActive } from '../zombie/index.js';
import { updatePingUI, closeMultiplayerModal, addChatMessageToUI, syncMpBotUI } from '../networkUI.js';
import { mpMatchConfig, setMpPlayerTeam, saveMpMatchConfig } from '../networkMatch.js';
import {
  remotePlayer,
  remotePlayers,
  getActiveRemotePlayers,
  getOrCreateRemotePlayer,
  removeRemotePlayer,
  applyTeamVisualsToRemotePlayer
} from '../networkPlayers.js';
import { wsState } from '../networkWebSocket.js';
import {
  networkState,
  sessionMeta,
  applyTeamVisuals,
  isMatchHost,
  resolveRemoteSender
} from './state.js';
import { broadcastMpRoster } from './senders.js';
import {
  applyLocalPlayerDamage,
  applyRemoteBotDamage,
  handleKillEventPacket,
  handleKillstreakEventPacket
} from './combatSync.js';
import { disconnectNetwork } from './peerSession.js';

function updateDevArenaButtonUI(arenaId) {
  const btn = document.getElementById('dev-arena-btn');
  if (!btn) return;
  const isA3 = (arenaId === 'ARENA_3' || arenaId === 'ARENA_FOUNDRY');
  const isA2 = (arenaId === 'ARENA_2' || arenaId === 'ARENA_2_PANDORA' || arenaId === 'ARENA_2_SECTOR_X');
  btn.textContent = isA3 ? 'Arena: 3 (D\u017Cungla)' : (isA2 ? 'Arena: 2 (Sektor X)' : 'Arena: 1');
  btn.style.background = isA3 ? 'linear-gradient(135deg, rgba(34, 197, 94, 0.25), rgba(234, 179, 8, 0.25))' : (isA2 ? 'linear-gradient(135deg, rgba(234, 179, 8, 0.25), rgba(239, 68, 68, 0.25))' : '');
  btn.style.borderColor = isA3 ? '#22c55e' : (isA2 ? '#eab308' : '#06b6d4');
  btn.style.color = isA3 ? '#86efac' : (isA2 ? '#fef08a' : '#22d3ee');
  btn.style.boxShadow = isA3 ? '0 0 12px rgba(34, 197, 94, 0.45)' : (isA2 ? '0 0 12px rgba(234, 179, 8, 0.55)' : '');
}

export function handleNetworkData(data, senderPeerId = null) {
  if (!data || !data.type) return;

  switch (data.type) {
    case 'init_sync': {
      if (data.arenaId && data.arenaId !== activeArenaId) {
        switchArena(data.arenaId, player, remotePlayer);
        updateDevArenaButtonUI(data.arenaId);
        if (typeof window !== 'undefined' && window.uiManager && typeof window.uiManager.updateMpArenaUI === 'function') {
          window.uiManager.updateMpArenaUI(data.arenaId);
        }
      }
      if (data.customObstacles) {
        setCustomObstacles(data.customObstacles);
      }
      if (data.mpMatchConfig) {
        Object.assign(mpMatchConfig, data.mpMatchConfig);
        saveMpMatchConfig();
      }
      if (data.botCount !== undefined) {
        setBotCount(data.botCount, { isRemote: true });
        syncMpBotUI(data.botCount);
      }
      if (data.botDifficulty) {
        setBotDifficulty(data.botDifficulty);
      }
      if (data.team) {
        player.team = data.team;
      }
      applyTeamVisuals(false);
      balanceBotClasses(player, getActiveBots());
      refreshDeathmatchParticipants(player, getActiveBots(), getActiveRemotePlayers());
      if (typeof window !== 'undefined' && typeof window.syncMpRosterUI === 'function') {
        window.syncMpRosterUI();
      }
      if (data.deathmatch) {
        deathmatchState.timeRemaining = data.deathmatch.timeRemaining;
        deathmatchState.mode = data.deathmatch.mode || deathmatchState.mode;
        deathmatchState.playerTeam = player ? player.team : TEAMS.ORANGE;
        if (deathmatchState.teamScores) {
          deathmatchState.teamScores[TEAMS.CYAN] = data.deathmatch.scoreCyan || 0;
          deathmatchState.teamScores[TEAMS.ORANGE] = data.deathmatch.scoreOrange || 0;
        }
      }
      if (data.acidState && typeof ACID_SURGE_SYSTEM !== 'undefined') {
        ACID_SURGE_SYSTEM.state = data.acidState.state;
        ACID_SURGE_SYSTEM.timer = data.acidState.timer;
        ACID_SURGE_SYSTEM.currentY = data.acidState.currentY;
      }
      if (typeof data.zombieMode === 'boolean') {
        setZombieModeActive(data.zombieMode, { isRemote: true });
      }
      if (data.a3State && typeof window !== 'undefined' && typeof window.applyArena3StateSnapshot === 'function') {
        window.applyArena3StateSnapshot(data.a3State);
      }
      if (data.a4State && typeof window !== 'undefined' && typeof window.applyArena4StateSnapshot === 'function') {
        window.applyArena4StateSnapshot(data.a4State);
      }
      if (data.a5Grid && typeof window !== 'undefined' && typeof window.applyArena5GridSnapshot === 'function') {
        window.applyArena5GridSnapshot(data.a5Grid);
      }
      if (data.clientSpawn && player) {
        player.x = data.clientSpawn.x;
        player.y = data.clientSpawn.y;
        player.facing = data.clientSpawn.facing || -1;
        player.vx = 0;
        player.vy = 0;
      }
      if (typeof resize === 'function') {
        resize(player);
      }
      break;
    }

    case 'peer_joined': {
      getOrCreateRemotePlayer(data.peerId, data.slotIndex, data.name, data.team);
      refreshDeathmatchParticipants(player, getActiveBots(), getActiveRemotePlayers());
      triggerCombatFeedBanner('SYSTEM', `${data.name || 'NOWY GRACZ'} DO\u0141\u0104CZY\u0141 DO BITWY`);
      break;
    }

    case 'peer_left': {
      removeRemotePlayer(data.peerId);
      refreshDeathmatchParticipants(player, getActiveBots(), getActiveRemotePlayers());
      triggerCombatFeedBanner('SYSTEM', 'GRACZ OPUSCI\u0141 GRE');
      break;
    }

    case 'room_full': {
      alert(data.message || 'Pok\u00F3j jest pe\u0142ny (maksymalnie 6 graczy na mecz).');
      disconnectNetwork();
      break;
    }

    case 'p_state': {
      const pid = data.senderId || senderPeerId || 'remote_1';
      const slot = (typeof data.slotIndex === 'number') ? data.slotIndex : 1;
      const targetRp = getOrCreateRemotePlayer(pid, slot, data.name, data.team);
      if (!targetRp) break;

      if (typeof data.seq === 'number') {
        if (typeof targetRp._lastSeq === 'number' && data.seq <= targetRp._lastSeq && (targetRp._lastSeq - data.seq) < 300) {
          break;
        }
        targetRp._lastSeq = data.seq;
      }

      let forceSnap = false;
      if (typeof data.serverTs === 'number') {
        const sampleOffset = Date.now() - data.serverTs;
        if (typeof networkState._minServerOffset !== 'number' || sampleOffset < networkState._minServerOffset) {
          networkState._minServerOffset = sampleOffset;
        }
        const ageMs = sampleOffset - networkState._minServerOffset;
        if (ageMs > 120) forceSnap = true;
      }

      const wasDead = !!targetRp.isDead;
      targetRp.active = true;
      targetRp.targetX = data.x;
      targetRp.targetY = (typeof data.y === 'number') ? data.y : ((data.relY !== undefined) ? (GROUND_Y - data.relY) : data.y);
      if (typeof targetRp.groundY !== 'number') targetRp.groundY = GROUND_Y;
      if (typeof data.currentGroundY === 'number') {
        targetRp.currentGroundY = data.currentGroundY;
      } else if (typeof targetRp.currentGroundY !== 'number') {
        targetRp.currentGroundY = GROUND_Y;
      }
      if (data.onGround !== undefined) targetRp.onGround = !!data.onGround;
      targetRp.vx = data.vx;
      targetRp.vy = data.vy;
      targetRp.facing = data.facing;
      if (typeof data.yaw === 'number') {
        targetRp.targetYaw = data.yaw;
        if (typeof targetRp.yaw !== 'number') targetRp.yaw = data.yaw;
      } else if (typeof data.targetYaw === 'number') {
        targetRp.targetYaw = data.targetYaw;
        if (typeof targetRp.yaw !== 'number') targetRp.yaw = data.targetYaw;
      } else {
        targetRp.targetYaw = (data.facing < 0 ? Math.PI : 0);
      }
      if (typeof data.headPitch === 'number') targetRp.headPitch = data.headPitch;
      if (typeof data.torsoTilt === 'number') targetRp.torsoTilt = data.torsoTilt;
      if (typeof data.shootPoseWeight === 'number') targetRp.shootPoseWeight = data.shootPoseWeight;
      if (typeof data.holsterWeight === 'number') targetRp.holsterWeight = data.holsterWeight;
      if (typeof data.stridePhase === 'number') targetRp.stridePhase = data.stridePhase;
      targetRp.aimX = data.aimX;
      targetRp.aimY = (data.relAimY !== undefined) ? (GROUND_Y - data.relAimY) : data.aimY;
      targetRp.aimAngle = data.aimAngle;
      targetRp.isJumping = !!data.isJumping;
      if (data.isCrouching !== undefined) targetRp.isCrouching = !!data.isCrouching;
      if (data.isProne !== undefined) targetRp.isProne = !!data.isProne;
      if (data.staggerTimer !== undefined) targetRp.staggerTimer = data.staggerTimer;
      if (data.staggerLanded !== undefined) targetRp.staggerLanded = !!data.staggerLanded;
      targetRp.isRunning = !!data.isRunning;
      if (data.isAiming !== undefined) targetRp.isAiming = !!data.isAiming;
      targetRp.isKickCharging = !!data.isKickCharging;
      targetRp.kickCharge = data.kickCharge;
      targetRp.hp = data.hp;
      targetRp.maxHp = data.maxHp;
      if (data.hasVest !== undefined) {
        targetRp.hasVest = !!data.hasVest;
        if (targetRp.visuals) targetRp.visuals.hasVest = !!data.hasVest;
      }
      if (data.hasHelmet !== undefined) {
        targetRp.hasHelmet = !!data.hasHelmet;
        if (targetRp.visuals) targetRp.visuals.hasHelmet = !!data.hasHelmet;
      }
      if (data.helmetHits !== undefined) {
        targetRp.helmetHits = data.helmetHits;
      }
      if (data.vestHp !== undefined) {
        targetRp.vestHp = data.vestHp;
      }
      if (data.vestMaxHp !== undefined) {
        targetRp.vestMaxHp = data.vestMaxHp;
      }
      if (data.isJuggernaut !== undefined) {
        targetRp.isJuggernaut = !!data.isJuggernaut;
      }
      targetRp.isDead = !!data.isDead;
      if (targetRp.isDead) {
        targetRp.burnTimer = 0;
        targetRp.burnIntensity = 0;
      } else {
        if (typeof data.burnTimer === 'number') targetRp.burnTimer = data.burnTimer;
        if (typeof data.burnIntensity === 'number') targetRp.burnIntensity = data.burnIntensity;
      }
      targetRp.isJetpacking = !!data.isJetpacking;
      targetRp.jetFuel = data.jetFuel;
      if (data.gaitMode !== undefined) targetRp.gaitMode = data.gaitMode;
      if (data.customVisuals) {
        targetRp.customVisuals = { ...(targetRp.customVisuals || {}), ...data.customVisuals };
        targetRp._visualsDirty = true;
      }
      if (data.team) {
        targetRp.team = data.team;
      }
      if (data.name) {
        targetRp.name = data.name;
      }

      if (!targetRp.hasReceivedState || (wasDead && !targetRp.isDead) || forceSnap) {
        targetRp.x = targetRp.targetX;
        targetRp.y = targetRp.targetY;
        targetRp.hasReceivedState = true;
      }

      const incomingClass = data.classId || data.selectedClass;
      if (incomingClass && targetRp.selectedClass !== incomingClass && targetRp.classId !== incomingClass) {
        setPlayerClass(incomingClass, targetRp);
        applyTeamVisualsToRemotePlayer(targetRp, targetRp.team || data.team);
      }

      const wepId = data.currentWeaponId || data.weaponId;
      if (wepId && WEAPONS[wepId]) {
        targetRp.currentWeapon = WEAPONS[wepId];
      }
      if (data.isHolstered !== undefined) {
        targetRp.isHolstered = !!data.isHolstered;
      }
      break;
    }

    case 'shoot': {
      const pid = data.senderId || senderPeerId;
      let targetRp = (pid && remotePlayers.get(pid)) ? remotePlayers.get(pid) : null;
      if (!targetRp && pid) {
        targetRp = getOrCreateRemotePlayer(pid, data.slotIndex, data.name, data.team);
      }
      if (!targetRp) {
        targetRp = resolveRemoteSender(null);
      }
      if (!targetRp || !targetRp.active) break;

      const wep = WEAPONS[data.weaponId] || targetRp.currentWeapon || WEAPONS.AK47;
      targetRp.currentWeapon = wep;
      targetRp.isHolstered = false;
      targetRp.isAiming = true;
      targetRp.aimAngle = data.aimAngle;
      targetRp.facing = Math.cos(data.aimAngle) >= 0 ? 1 : -1;

      const shootOriginX = (typeof data.x === 'number') ? data.x : (targetRp.x + targetRp.w / 2);
      const shootOriginY = (data.relY !== undefined)
        ? (GROUND_Y - data.relY)
        : ((typeof data.y === 'number') ? data.y : (targetRp.y + 20));
      targetRp.aimX = shootOriginX + Math.cos(data.aimAngle) * 120;
      targetRp.aimY = shootOriginY + Math.sin(data.aimAngle) * 120;

      shootWeapon(targetRp, wep, shootOriginX, shootOriginY, data.aimAngle);
      break;
    }

    case 'hb': {
      sessionMeta.lastReceivedDataTime = performance.now();
      break;
    }

    case 'obs_add': {
      if (data.obs) {
        const obs = data.obs;
        if (obs.relY !== undefined) {
          obs.y = GROUND_Y - obs.relY;
        }
        const norm = normalizeObstacleType(obs.type);
        if (!obs.w || obs.w <= 0) obs.w = norm === 'ammo_depot' ? 32 : (norm === 'sandbags' ? 48 : 40);
        if (!obs.h || obs.h <= 0) obs.h = norm === 'ammo_depot' ? 24 : (norm === 'sandbags' ? 24 : 20);
        if (norm === 'ammo_depot') {
          if (obs.isPickup === undefined) obs.isPickup = true;
          if (obs.isInteractable === undefined) obs.isInteractable = true;
        }
        customObstacles.push(obs);
        obstacles.push(obs);
        spawnJetpackSparks(obs.x + obs.w / 2, obs.y + obs.h / 2, 0, 4);
      }
      break;
    }

    case 'obs_rem': {
      for (let i = customObstacles.length - 1; i >= 0; i--) {
        const o = customObstacles[i];
        if (Math.abs(o.x - data.x) < 5 && Math.abs(o.y - data.y) < 5) {
          spawnJetpackSparks(o.x + o.w / 2, o.y + o.h / 2, 0, 5);
          customObstacles.splice(i, 1);
          const obsIdx = obstacles.indexOf(o);
          if (obsIdx >= 0) obstacles.splice(obsIdx, 1);
          break;
        }
      }
      break;
    }

    case 'obs_clr': {
      clearCustomObstacles();
      break;
    }

    case 'obs_undo': {
      undoCustomObstacle();
      break;
    }

    case 'arena_sw': {
      if (data.arenaId) {
        if (typeof data.zombieMode === 'boolean') {
          setZombieModeActive(data.zombieMode, { isRemote: true });
        }
        switchArena(data.arenaId, player, remotePlayer);
        updateDevArenaButtonUI(data.arenaId);
        if (typeof window !== 'undefined' && window.uiManager && typeof window.uiManager.updateMpArenaUI === 'function') {
          window.uiManager.updateMpArenaUI(data.arenaId);
        }
      }
      break;
    }

    case 'zombie_toggle': {
      if (typeof data.zombieMode === 'boolean') {
        setZombieModeActive(data.zombieMode, { isRemote: true });
        if (typeof window !== 'undefined' && window.uiManager) {
          window.uiManager.settings.zombieMode = data.zombieMode ? 'on' : 'off';
          if (typeof window.uiManager.syncFormControls === 'function') window.uiManager.syncFormControls();
          if (typeof window.uiManager.syncDeathmatchUI === 'function') window.uiManager.syncDeathmatchUI();
        }
        if (typeof window !== 'undefined' && typeof window.syncDevZombieButtonUI === 'function') {
          window.syncDevZombieButtonUI();
        }
      }
      break;
    }

    case 'mp_roster_sync': {
      if (data.mpMatchConfig) {
        Object.assign(mpMatchConfig, data.mpMatchConfig);
        saveMpMatchConfig();
      }
      if (data.botCount !== undefined) {
        setBotCount(data.botCount, { isRemote: true });
        syncMpBotUI(data.botCount);
      }
      if (data.botDifficulty) {
        setBotDifficulty(data.botDifficulty);
      }
      applyTeamVisuals(false);
      balanceBotClasses(player, getActiveBots());
      refreshDeathmatchParticipants(player, getActiveBots(), getActiveRemotePlayers());
      if (typeof window !== 'undefined' && typeof window.syncMpRosterUI === 'function') {
        window.syncMpRosterUI();
      }
      break;
    }

    case 'mp_client_team_request': {
      if (networkState.isHost && data.team) {
        setMpPlayerTeam('client', data.team);
        broadcastMpRoster();
      }
      break;
    }

    case 'mp_bot_count': {
      if (data.count !== undefined) {
        setBotCount(data.count, { isRemote: true });
        syncMpBotUI(data.count);
        balanceBotClasses(player, getActiveBots());
        refreshDeathmatchParticipants(player, getActiveBots(), getActiveRemotePlayers());
      }
      break;
    }

    case 'bots_state': {
      if (isMatchHost()) break;
      const remoteBots = data.bots;
      if (!Array.isArray(remoteBots)) break;

      if (botCount !== remoteBots.length) {
        setBotCount(remoteBots.length, { isRemote: true });
        syncMpBotUI(remoteBots.length);
        balanceBotClasses(player, getActiveBots());
        refreshDeathmatchParticipants(player, getActiveBots(), getActiveRemotePlayers());
      }

      const localBots = getActiveBots();
      remoteBots.forEach((rBot, idx) => {
        const localBot = localBots[idx];
        if (!localBot) return;
        localBot.active = true;
        localBot.targetX = rBot.x;
        localBot.targetY = (typeof rBot.y === 'number') ? rBot.y : ((rBot.relY !== undefined) ? (GROUND_Y - rBot.relY) : rBot.y);
        localBot.vx = rBot.vx;
        localBot.vy = rBot.vy;
        localBot.facing = rBot.facing;
        localBot.aimX = rBot.aimX;
        localBot.aimY = (rBot.relAimY !== undefined) ? (GROUND_Y - rBot.relAimY) : rBot.aimY;
        localBot.aimAngle = rBot.aimAngle;
        localBot.isJumping = rBot.isJumping;
        localBot.isProne = rBot.isProne;
        localBot.isRunning = rBot.isRunning;
        localBot.isJetpacking = rBot.isJetpacking;
        localBot.hp = rBot.hp;
        localBot.maxHp = rBot.maxHp;
        if (rBot.hasVest !== undefined) {
          localBot.hasVest = !!rBot.hasVest;
          if (localBot.visuals) localBot.visuals.hasVest = !!rBot.hasVest;
        }
        if (rBot.vestHp !== undefined) localBot.vestHp = rBot.vestHp;
        if (rBot.vestMaxHp !== undefined) localBot.vestMaxHp = rBot.vestMaxHp;
        if (rBot.hasHelmet !== undefined) {
          localBot.hasHelmet = !!rBot.hasHelmet;
          if (localBot.visuals) localBot.visuals.hasHelmet = !!rBot.hasHelmet;
        }
        if (rBot.helmetHits !== undefined) localBot.helmetHits = rBot.helmetHits;
        if (rBot.isJuggernaut !== undefined) localBot.isJuggernaut = !!rBot.isJuggernaut;
        localBot.isDead = rBot.isDead;
        if (rBot.team) localBot.team = rBot.team;
        if (rBot.name) localBot.name = rBot.name;
        if (rBot.selectedClass && localBot.selectedClass !== rBot.selectedClass) {
          setPlayerClass(rBot.selectedClass, localBot);
        }
        const wepId = rBot.currentWeaponId;
        if (wepId && WEAPONS[wepId]) {
          localBot.currentWeapon = WEAPONS[wepId];
        }
      });
      break;
    }

    case 'bot_shoot': {
      const localBots = getActiveBots();
      const b = localBots[data.botIdx];
      if (b && b.active && !b.isDead) {
        const wep = WEAPONS[data.weaponId] || b.currentWeapon || WEAPONS.AK47;
        b.currentWeapon = wep;
        b.aimAngle = data.aimAngle;
        b.facing = Math.cos(data.aimAngle) >= 0 ? 1 : -1;
        const originX = (typeof data.x === 'number') ? data.x : (b.x + b.w / 2);
        const originY = (data.relY !== undefined) ? (GROUND_Y - data.relY) : data.y;
        shootWeapon(b, wep, originX, originY, data.aimAngle);
      }
      break;
    }

    case 'ping': {
      try {
        networkState.conn.send({
          type: 'pong',
          ts: data.ts
        });
      } catch (e) { }
      break;
    }

    case 'pong': {
      if (data.ts) {
        networkState.ping = Math.max(1, Math.round(performance.now() - data.ts));
        updatePingUI(networkState.ping);
      }
      break;
    }

    case 'chat_msg': {
      if (data.text) {
        const senderName = data.sender || (networkState.isHost ? 'P2' : 'P1');
        const senderCol = data.color || (networkState.isHost ? '#f97316' : '#00e5ff');
        addChatMessageToUI(senderName, data.text, senderCol);
      }
      break;
    }

    case 'deal_dmg': {
      if (data.target === 'player') {
        applyLocalPlayerDamage(data, senderPeerId);
      } else if (data.target === 'bot' && isMatchHost()) {
        applyRemoteBotDamage(data, senderPeerId);
      } else if (data.target === 'zombie' && isMatchHost()) {
        applyRemoteZombieDamage(data, senderPeerId);
      }
      break;
    }

    case 'kill_event': {
      handleKillEventPacket(data, senderPeerId);
      break;
    }

    case 'killstreak_event': {
      handleKillstreakEventPacket(data, senderPeerId);
      break;
    }

    case 'grenade_throw': {
      const pid = data.senderId || senderPeerId;
      const targetRp = (pid && remotePlayers.get(pid)) ? remotePlayers.get(pid) : remotePlayer;
      const originX = (typeof data.originX === 'number') ? data.originX : (targetRp.x + targetRp.w / 2);
      const originY = (data.relOriginY !== undefined)
        ? (GROUND_Y - data.relOriginY)
        : ((typeof data.originY === 'number') ? data.originY : (targetRp.y + 20));
      const targetY = (data.relY !== undefined) ? (GROUND_Y - data.relY) : data.y;
      if (data.throwType === 'MOLOTOV') {
        spawnMolotovCocktail(targetRp, data.x, targetY, data.power, originX, originY);
      } else {
        spawnAeroSuperGrenade(targetRp, data.x, targetY, data.power, originX, originY, data.fuse);
      }
      break;
    }

    case 'tomahawk_throw': {
      const pid = data.senderId || senderPeerId;
      const targetRp = (pid && remotePlayers.get(pid)) ? remotePlayers.get(pid) : remotePlayer;
      const originX = (typeof data.originX === 'number') ? data.originX : (targetRp.x + targetRp.w / 2);
      const originY = (data.relOriginY !== undefined)
        ? (GROUND_Y - data.relOriginY)
        : ((typeof data.originY === 'number') ? data.originY : (targetRp.y + 20));
      const targetY = (data.relY !== undefined) ? (GROUND_Y - data.relY) : data.y;
      spawnThrownTomahawk(targetRp, data.x, targetY, data.power, originX, originY);
      break;
    }

    case 'dm_sync': {
      if (isMatchHost()) break;
      if (typeof data.zombieMode === 'boolean') {
        setZombieModeActive(data.zombieMode);
      }
      deathmatchState.timeRemaining = data.timeRemaining;
      if (typeof data.elapsedTime === 'number') deathmatchState.elapsedTime = data.elapsedTime;
      if (data.winCondition) deathmatchState.winCondition = data.winCondition;
      if (data.fragLimit) deathmatchState.fragLimit = data.fragLimit;
      if (data.endReason) deathmatchState.endReason = data.endReason;
      if (deathmatchState.teamScores) {
        deathmatchState.teamScores[TEAMS.CYAN] = data.scoreCyan;
        deathmatchState.teamScores[TEAMS.ORANGE] = data.scoreOrange;
      }
      if (data.matchEnded && !deathmatchState.matchEnded) {
        finishDeathmatch(data.endReason || 'TIME_LIMIT');
      }
      break;
    }

    case 'zombies_state':
    case 'zombie_sync': {
      if (isMatchHost()) break;
      applyRemoteZombiesState(data);
      break;
    }

    case 'acid_sync': {
      if (isMatchHost()) break;
      if (typeof ACID_SURGE_SYSTEM !== 'undefined') {
        if (data.state === 'WARNING' && ACID_SURGE_SYSTEM.state === 'CALM') {
          playAcidSurgeSiren();
        }
        ACID_SURGE_SYSTEM.state = data.state;
        ACID_SURGE_SYSTEM.timer = data.timer;
        ACID_SURGE_SYSTEM.currentY = data.currentY;
      }
      break;
    }

    case 'a5_crane_drop': {
      if (typeof window !== 'undefined' && typeof window.applyRemoteCraneDrop === 'function') {
        window.applyRemoteCraneDrop(data);
      }
      break;
    }

    case 'a5_grid_sync': {
      if (typeof window !== 'undefined' && typeof window.applyArena5GridSnapshot === 'function') {
        window.applyArena5GridSnapshot(data.snapshot);
      }
      break;
    }

    case 'a4_geyser_sync': {
      if (typeof window !== 'undefined' && window.arena4 && Array.isArray(window.arena4.geysers)) {
        const g = window.arena4.geysers[data.geyserIdx];
        if (g) {
          g.state = data.state;
          if (typeof data.timer === 'number') g.timer = data.timer;
          if (data.state === 'ERUPTING') {
            triggerScreenShake(2.5);
            if (typeof window.arena4.spawnMagmaSplash === 'function') {
              window.arena4.spawnMagmaSplash(g.x, g.y, 22, true);
            }
          }
        }
      }
      break;
    }

    case 'a4_sync': {
      if (typeof window !== 'undefined' && typeof window.applyArena4StateSnapshot === 'function') {
        window.applyArena4StateSnapshot(data.snapshot);
      }
      break;
    }

    case 'a3_block_break': {
      if (typeof window !== 'undefined' && Array.isArray(window.ARENA_3_BRIDGE_BLOCKS)) {
        const blk = window.ARENA_3_BRIDGE_BLOCKS[data.idx];
        if (blk && blk.intact && typeof window.breakBridgeBlock === 'function') {
          window.breakBridgeBlock(blk, data.impX || 0, data.impY || 0, data.angImp || 0);
        }
      }
      break;
    }

    case 'a3_pylon_destroy': {
      if (typeof window !== 'undefined' && typeof window.destroyPylon === 'function') {
        window.destroyPylon(data.side || 'left');
      }
      break;
    }

    case 'a3_sync': {
      if (typeof window !== 'undefined' && typeof window.applyArena3StateSnapshot === 'function') {
        window.applyArena3StateSnapshot(data.snapshot);
      }
      break;
    }

    case 'start_game': {
      closeMultiplayerModal();
      if (typeof window !== 'undefined' && typeof window.startRound === 'function') {
        window.startRound();
      }
      if (typeof window !== 'undefined' && typeof window.setGameState === 'function') {
        window.setGameState('PLAYING');
      }
      if (typeof resize === 'function') {
        resize(player);
      }
      break;
    }

    case 'return_to_lobby': {
      if (wsState && wsState.connected) {
        wsState.status = 'matched';
      }
      if (typeof window !== 'undefined' && typeof window.concludeMatchAndReturnToLobby === 'function') {
        window.concludeMatchAndReturnToLobby({ isRemoteTrigger: true });
      }
      break;
    }
  }
}
