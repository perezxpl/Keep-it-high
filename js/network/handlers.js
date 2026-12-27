// =============================================================================
// NETWORK/HANDLERS.JS - ROUTING I PRZETWARZANIE PRZYCHODZACYCH PAKIETOW
// =============================================================================

import { player, setPlayerClass, setPlayerGender, normalizeGender } from '../player.js';
import { resetPlayerFeedbackState } from '../player/feedback.js';
import { WEAPONS, shootWeapon } from '../weapons.js';
import { customObstacles, obstacles, setCustomObstacles, clearCustomObstacles, undoCustomObstacle, activeArenaId, switchArena, normalizeObstacleType } from '../obstacles.js';
import { spawnJetpackSparks, GROUND_Y, triggerScreenShake, resize } from '../world.js';
import { getActiveBots, setBotCount, setBotEnabled, botCount, balanceBotClasses, setBotDifficulty, enforceOpenMatchBotDifficulty } from '../bot.js';
import { refreshDeathmatchParticipants, deathmatchState, TEAMS, DEATHMATCH_PHASES, finishDeathmatch } from '../deathmatch/index.js';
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
  applyTeamVisualsToRemotePlayer,
  applyRemoteRankMetadata,
  sanitizeRemoteVisualsMerge,
  triggerRemotePlayerDeathRagdoll,
  resetRemotePlayerRespawnState,
  resetRemotePlayerMatchState,
  resolveRemotePhysicsGroundY
} from '../networkPlayers.js';
import { wsState } from '../networkWebSocket.js';
import {
  networkState,
  sessionMeta,
  applyTeamVisuals,
  isMatchHost,
  resolveRemoteSender,
  decodeNetworkY,
  resolveEffectiveCollisionHeight,
  markBotsStateReceived
} from './state.js';
import { broadcastMpRoster } from './senders.js';
import {
  applyLocalPlayerDamage,
  applyRemoteBotDamage,
  handleKillEventPacket,
  handleKillstreakEventPacket
} from './combatSync.js';
import { disconnectNetwork } from './peerSession.js';
import {
  resetRemoteInterpolationBuffer,
  pushRemoteSnapshot,
  sampleRemoteSnapshotState,
  applyRemoteSampleToPlayer
} from './interpolation.js';

function updateDevArenaButtonUI(arenaId) {
  const btn = document.getElementById('dev-arena-btn');
  if (!btn) return;
  const isA1 = (arenaId === 'ARENA_1' || arenaId === 'arena-1' || arenaId === 'HALLELUJAH' || arenaId === 'HALLELUJAH_MOUNTAINS');
  const isA3 = (arenaId === 'ARENA_3' || arenaId === 'ARENA_FOUNDRY');
  const isA4 = (arenaId === 'ARENA_4' || arenaId === 'arena-4' || arenaId === 'ARENA_4_CANYON_DAM');
  const isA2 = (arenaId === 'ARENA_2' || arenaId === 'ARENA_2_PANDORA' || arenaId === 'ARENA_2_SECTOR_X');
  btn.textContent = isA1 ? 'Arena: 1 (Alleluja)' : (isA3 ? 'Arena: 3 (D\u017Cungla)' : (isA4 ? 'Arena: 4 (Kanion)' : (isA2 ? 'Arena: 2 (Sektor X)' : 'Arena: 5 (Prefab)')));
  btn.style.background = isA1 ? 'linear-gradient(135deg, rgba(20, 184, 166, 0.28), rgba(56, 189, 248, 0.25))' : (isA3 ? 'linear-gradient(135deg, rgba(34, 197, 94, 0.25), rgba(234, 179, 8, 0.25))' : (isA2 ? 'linear-gradient(135deg, rgba(234, 179, 8, 0.25), rgba(239, 68, 68, 0.25))' : ''));
  btn.style.borderColor = isA1 ? '#14b8a6' : (isA3 ? '#22c55e' : (isA2 ? '#eab308' : '#06b6d4'));
  btn.style.color = isA1 ? '#99f6e4' : (isA3 ? '#86efac' : (isA2 ? '#fef08a' : '#22d3ee'));
  btn.style.boxShadow = isA1 ? '0 0 12px rgba(20, 184, 166, 0.50)' : (isA3 ? '0 0 12px rgba(34, 197, 94, 0.45)' : (isA2 ? '0 0 12px rgba(234, 179, 8, 0.55)' : ''));
}

export function handleNetworkData(data, senderPeerId = null) {
  if (!data || !data.type) return;

  switch (data.type) {
    case 'init_sync': {
      if (data.targetId && wsState?.connected && wsState.socketId && data.targetId !== wsState.socketId) {
        break;
      }
      if (wsState?.connected) {
        if (data.visibility) wsState.visibility = data.visibility;
        if (data.gameMode) wsState.gameMode = data.gameMode;
        if (typeof data.botFillEnabled === 'boolean') wsState.botFillEnabled = data.botFillEnabled;
        if (data.targetBotCount !== undefined) wsState.targetBotCount = data.targetBotCount;
        if (Array.isArray(data.botTeams)) wsState.botTeams = data.botTeams;
        if (data.inProgress) wsState.inProgress = true;
        const isPlayingNow = (typeof window !== 'undefined' && (window.GAME_STATE?.current === 'PLAYING' || window.gameState === 'PLAYING'));
        if (!isPlayingNow && data.inProgress) {
          wsState.pendingJiPSnapshot = data;
        }
      }
      if (data.arenaId && data.arenaId !== activeArenaId) {
        switchArena(data.arenaId, player, remotePlayer);
        updateDevArenaButtonUI(data.arenaId);
        if (typeof window !== 'undefined' && window.uiManager && typeof window.uiManager.updateMpArenaUI === 'function') {
          window.uiManager.updateMpArenaUI(data.arenaId);
        }
        for (const existingRp of getActiveRemotePlayers()) {
          resetRemoteInterpolationBuffer(existingRp, false);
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
        setBotCount(data.botCount, {
          isRemote: true,
          skipStorage: true,
          botTeams: Array.isArray(data.botTeams) ? data.botTeams : undefined
        });
        setBotEnabled(data.botCount > 0, { isRemote: true, skipStorage: true });
        syncMpBotUI(data.botCount);
      }
      if (wsState?.connected && wsState.visibility !== 'private') {
        enforceOpenMatchBotDifficulty();
      } else if (data.botDifficulty) {
        setBotDifficulty(data.botDifficulty, { isRemote: true, skipStorage: true });
      }
      if (data.team) {
        player.team = data.team;
      }
      if (data.hostProfile && typeof data.hostProfile === 'object') {
        const hp = data.hostProfile;
        const hostNetId = hp.id || hp.peerId || senderPeerId || null;
        if (hostNetId && (!wsState?.connected || hostNetId !== wsState.socketId)) {
          const rpHost = getOrCreateRemotePlayer(
            hostNetId,
            typeof hp.slotIndex === 'number' ? hp.slotIndex : 0,
            hp.name || null,
            hp.team || null,
            hp.customVisuals || null,
            hp.classId || null,
            hp.rankId || null,
            hp.rankXp,
            hp.gender || hp.customVisuals?.gender || null
          );
          if (rpHost) {
            resetRemoteInterpolationBuffer(rpHost, false);
            applyRemoteRankMetadata(rpHost, hp.rankId, hp.rankXp);
          }
        } else if (remotePlayer && remotePlayer.active) {
          if (hp.name) remotePlayer.name = hp.name;
          if (hp.team) remotePlayer.team = hp.team;
          if (hp.gender || hp.customVisuals?.gender) {
            setPlayerGender(hp.gender || hp.customVisuals?.gender, remotePlayer, { skipUi: true });
          }
          applyRemoteRankMetadata(remotePlayer, hp.rankId, hp.rankXp);
        }
      }
      applyTeamVisuals(false);
      balanceBotClasses(player, getActiveBots());
      refreshDeathmatchParticipants(player, getActiveBots(), getActiveRemotePlayers());
      if (typeof window !== 'undefined' && typeof window.syncMpRosterUI === 'function') {
        window.syncMpRosterUI();
      }
      if (data.deathmatch) {
        deathmatchState.timeRemaining = data.deathmatch.timeRemaining;
        if (typeof data.deathmatch.elapsedTime === 'number') {
          deathmatchState.elapsedTime = data.deathmatch.elapsedTime;
        }
        deathmatchState.mode = data.deathmatch.mode || deathmatchState.mode;
        if (data.inProgress || data.deathmatch.matchPhase === DEATHMATCH_PHASES.ACTIVE) {
          deathmatchState.matchPhase = DEATHMATCH_PHASES.ACTIVE;
          deathmatchState.countdownTimer = 0;
        }
        deathmatchState.playerTeam = player ? player.team : TEAMS.ORANGE;
        if (deathmatchState.teamScores) {
          deathmatchState.teamScores[TEAMS.CYAN] = data.deathmatch.scoreCyan || 0;
          deathmatchState.teamScores[TEAMS.ORANGE] = data.deathmatch.scoreOrange || 0;
        }
      }
      if (data.acidState && typeof ACID_SURGE_SYSTEM !== 'undefined') {
        ACID_SURGE_SYSTEM.state = data.acidState.state;
        ACID_SURGE_SYSTEM.timer = data.acidState.timer;
        const syncedAcidY = decodeNetworkY(data.acidState.currentY, data.acidState.relCurrentY, GROUND_Y);
        if (typeof syncedAcidY === 'number') {
          ACID_SURGE_SYSTEM.currentY = syncedAcidY;
        }
      }
      if (typeof data.zombieMode === 'boolean') {
        setZombieModeActive(data.zombieMode, { isRemote: true });
      }
      if (data.a3State && typeof window !== 'undefined' && typeof window.applyArena3StateSnapshot === 'function') {
        window.applyArena3StateSnapshot(data.a3State);
      }
      if (data.a5Grid && typeof window !== 'undefined' && typeof window.applyArena5GridSnapshot === 'function') {
        window.applyArena5GridSnapshot(data.a5Grid);
      }
      if (data.ctfState && typeof window !== 'undefined' && typeof window.applyCtfStateSnapshot === 'function') {
        const allCtfCombatants = [player, ...getActiveBots(), ...getActiveRemotePlayers()].filter(Boolean);
        window.applyCtfStateSnapshot(data.ctfState, allCtfCombatants);
      }
      if (data.clientSpawn && player) {
        player.x = data.clientSpawn.x;
        const decodedSpawnY = decodeNetworkY(data.clientSpawn.y, data.clientSpawn.relY, GROUND_Y);
        if (typeof decodedSpawnY === 'number') {
          player.y = decodedSpawnY;
        }
        player.prevX = player.x;
        player.prevY = player.y;
        player.oldX = player.x;
        player.oldY = player.y;
        player.facing = data.clientSpawn.facing || -1;
        player.vx = 0;
        player.vy = 0;
        player.onGround = true;
        player.currentGroundY = player.y + (player.h || 70);
      }
      if (typeof resize === 'function') {
        resize(player);
      }
      break;
    }

    case 'peer_joined': {
      getOrCreateRemotePlayer(
        data.peerId,
        data.slotIndex,
        data.name,
        data.team,
        data.customVisuals || null,
        data.classId || null,
        data.rankId || null,
        data.rankXp,
        data.gender || data.customVisuals?.gender || null
      );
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
      const targetRp = getOrCreateRemotePlayer(
        pid,
        slot,
        data.name,
        data.team,
        data.customVisuals || null,
        data.classId || data.selectedClass || null,
        data.rankId || null,
        data.rankXp,
        data.gender || data.customVisuals?.gender || null
      );
      if (!targetRp) break;

      const pktNow = (typeof data._receiptTime === 'number' && Number.isFinite(data._receiptTime)) ? data._receiptTime : Date.now();

      if (typeof data.seq === 'number') {
        if (typeof targetRp._lastSeq === 'number' && data.seq <= targetRp._lastSeq && (targetRp._lastSeq - data.seq) < 300) {
          break;
        }
        targetRp._lastSeq = data.seq;
      }

      let forceSnap = Boolean(data.isRespawn);
      if (typeof data.serverTs === 'number') {
        const sampleOffset = Date.now() - data.serverTs;
        if (typeof networkState._minServerOffset !== 'number' || sampleOffset < networkState._minServerOffset) {
          networkState._minServerOffset = sampleOffset;
        }
        const ageMs = sampleOffset - networkState._minServerOffset;
        if (ageMs > 250) forceSnap = true;
      }

      const wasDead = !!targetRp.isDead;
      const incomingDead = !!data.isDead;
      const refGroundY = (typeof GROUND_Y === 'number' && GROUND_Y > 0) ? GROUND_Y : 1000;
      const decodedTargetY = decodeNetworkY(data.y, data.relY, refGroundY);

      if (typeof data.lifeEpoch === 'number') {
        targetRp._lastLifeEpoch = data.lifeEpoch;
      }

      // Zabezpieczenie przed spoznionym pakietem p_state (isDead: false) wyslanym tuż przed zgonem
      if (wasDead && !incomingDead) {
        let isStaleAlivePacket = false;
        if (typeof data.lifeEpoch === 'number' && typeof targetRp._deathLifeEpoch === 'number') {
          isStaleAlivePacket = (data.lifeEpoch <= targetRp._deathLifeEpoch);
        } else {
          const elapsedSinceDeath = Date.now() - (targetRp._deathTimestamp || 0);
          const checkX = (typeof data.x === 'number') ? data.x : targetRp.x;
          const checkY = (typeof decodedTargetY === 'number') ? decodedTargetY : targetRp.y;
          const jumpDist = Math.hypot(
            checkX - (targetRp._deathOriginX ?? targetRp.x),
            checkY - (targetRp._deathOriginY ?? targetRp.y)
          );
          if (elapsedSinceDeath < 600 && !data.isRespawn && !(data.spawnProtectionTimer > 0) && jumpDist < 120) {
            isStaleAlivePacket = true;
          }
        }
        if (isStaleAlivePacket) {
          break;
        }
      }

      const incomingClass = data.classId || data.selectedClass;
      if (incomingClass && targetRp.selectedClass !== incomingClass && targetRp.classId !== incomingClass) {
        setPlayerClass(incomingClass, targetRp);
        applyTeamVisualsToRemotePlayer(targetRp, targetRp.team || data.team);
      }

      const incomingGender = data.gender || data.customVisuals?.gender;
      if (incomingGender !== undefined && incomingGender !== null) {
        const normGender = normalizeGender(incomingGender);
        if (targetRp.gender !== normGender) {
          setPlayerGender(normGender, targetRp, { skipUi: true });
        }
      }

      targetRp.active = true;
      if (data.customVisuals || data.sc || data.shopCosmetics) {
        targetRp.customVisuals = sanitizeRemoteVisualsMerge(
          targetRp.customVisuals,
          data.customVisuals || null,
          data.sc || data.shopCosmetics || null
        );
        if (targetRp.gender) targetRp.customVisuals.gender = targetRp.gender;
        targetRp._visualsDirty = true;
      }
      if (data.team) {
        targetRp.team = data.team;
      }
      if (data.name) {
        targetRp.name = data.name;
      }
      if (data.rankId !== undefined || data.rankXp !== undefined) {
        applyRemoteRankMetadata(targetRp, data.rankId, data.rankXp);
      } else if (!targetRp.rankId) {
        applyRemoteRankMetadata(targetRp, null, null);
      }

      // Gdy zdalny gracz juz nie zyje i kolejne p_state potwierdza smierc:
      // nie nadpisuj pozycji ragdolla ani pol interpolacji z sieci.
      if (wasDead && incomingDead) {
        targetRp.hp = 0;
        if (data.decapitated && !targetRp.decapitated) {
          targetRp.hasHead = false;
          targetRp.decapitated = true;
        }
        if (!targetRp._ragdollDeathActive || !targetRp.ragdoll) {
          const netImp = (typeof data.impVx === 'number')
            ? { vx: data.impVx, vy: (typeof data.impVy === 'number' ? data.impVy : -1.2) }
            : null;
          triggerRemotePlayerDeathRagdoll(targetRp, {
            deathImpulse: netImp,
            deathEpoch: data.deathEpoch,
            decapitated: !!data.decapitated,
            groundY: resolveRemotePhysicsGroundY(refGroundY)
          });
        }
        break;
      }

      const wepId = data.currentWeaponId || data.weaponId;
      const resolvedWeapon = (wepId && WEAPONS[wepId]) ? WEAPONS[wepId] : targetRp.currentWeapon;
      const hasRelCurGround = (typeof data.relCurrentGroundY === 'number' && !Number.isNaN(data.relCurrentGroundY));
      const hasRawCurGround = (typeof data.currentGroundY === 'number' && !Number.isNaN(data.currentGroundY));
      let decodedCurGroundY = null;
      if (hasRelCurGround || hasRawCurGround) {
        decodedCurGroundY = decodeNetworkY(data.currentGroundY, data.relCurrentGroundY, refGroundY);
      } else if (!(data.onGround === false || data.relCurrentGroundY === null || data.currentGroundY === null)) {
        if (data.onGround && typeof decodedTargetY === 'number') {
          decodedCurGroundY = decodedTargetY + resolveEffectiveCollisionHeight(targetRp);
        }
      }

      // Aktualizacja metadanymi stanu zdrowia, pancerza i odniesienia pionowego
      targetRp.targetX = data.x;
      targetRp._relY = (typeof data.relY === 'number' && !Number.isNaN(data.relY)) ? data.relY : undefined;
      if (typeof decodedTargetY === 'number') {
        targetRp.targetY = decodedTargetY;
      }
      if (typeof data.relGroundY === 'number' && !Number.isNaN(data.relGroundY)) {
        targetRp._relGroundY = data.relGroundY;
        targetRp.groundY = refGroundY - data.relGroundY;
      } else if (typeof data.groundY === 'number' && !Number.isNaN(data.groundY)) {
        targetRp._relGroundY = undefined;
        targetRp.groundY = data.groundY;
      } else if (typeof targetRp.groundY !== 'number' || targetRp.groundY <= 0) {
        targetRp.groundY = refGroundY;
      }
      targetRp._relCurrentGroundY = hasRelCurGround ? data.relCurrentGroundY : undefined;
      targetRp.targetGroundY = decodedCurGroundY;
      targetRp._relAimY = (typeof data.relAimY === 'number' && !Number.isNaN(data.relAimY)) ? data.relAimY : undefined;

      if (typeof data.h === 'number' && data.h > 0) targetRp.h = data.h;
      if (typeof data.hitboxHeight === 'number' && data.hitboxHeight > 0) targetRp.hitboxHeight = data.hitboxHeight;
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
      if (data.helmetHits !== undefined) targetRp.helmetHits = data.helmetHits;
      if (data.vestHp !== undefined) targetRp.vestHp = data.vestHp;
      if (data.vestMaxHp !== undefined) targetRp.vestMaxHp = data.vestMaxHp;
      if (data.isJuggernaut !== undefined) targetRp.isJuggernaut = !!data.isJuggernaut;
      if (data.jetFuel !== undefined) targetRp.jetFuel = data.jetFuel;

      if (!wasDead && incomingDead) {
        // Bezpieczny fallback wyzwalajacy ragdolla, gdy p_state z isDead:true dotrze przed kill_event
        resetRemoteInterpolationBuffer(targetRp, true);
        if (resolvedWeapon) targetRp.currentWeapon = resolvedWeapon;
        if (data.isHolstered !== undefined) targetRp.isHolstered = !!data.isHolstered;
        targetRp.vx = data.vx;
        targetRp.vy = data.vy;
        targetRp.facing = data.facing;
        if (!targetRp.hasReceivedState && typeof targetRp.targetX === 'number' && typeof targetRp.targetY === 'number') {
          targetRp.x = targetRp.targetX;
          targetRp.y = targetRp.targetY;
          targetRp.hasReceivedState = true;
        }
        targetRp._deathLifeEpoch = (typeof data.lifeEpoch === 'number') ? data.lifeEpoch : (targetRp._lastLifeEpoch ?? 0);
        const netImp = (typeof data.impVx === 'number')
          ? { vx: data.impVx, vy: (typeof data.impVy === 'number' ? data.impVy : -1.2) }
          : null;
        const hitPt = (typeof data.hitX === 'number')
          ? { x: data.hitX, y: decodeNetworkY(data.hitY, data.relHitY, refGroundY) ?? (targetRp.y + 18) }
          : null;
        triggerRemotePlayerDeathRagdoll(targetRp, {
          deathImpulse: netImp,
          deathHitPoint: hitPt,
          deathEpoch: data.deathEpoch,
          decapitated: !!data.decapitated,
          groundY: resolveRemotePhysicsGroundY(refGroundY)
        });
        break;
      }

      if (wasDead && !incomingDead) {
        // Czysty respawn zdalnego gracza: twarde czyszczenie bufora i przeskok na nowa pozycje
        resetRemotePlayerRespawnState(targetRp, {
          x: targetRp.targetX,
          y: targetRp.targetY,
          onGround: data.onGround !== undefined ? !!data.onGround : true,
          currentGroundY: targetRp.targetGroundY
        });
        forceSnap = true;
      } else {
        targetRp.isDead = false;
        if (typeof data.burnTimer === 'number') targetRp.burnTimer = data.burnTimer;
        if (typeof data.burnIntensity === 'number') targetRp.burnIntensity = data.burnIntensity;
      }

      const wasUninitialized = !targetRp.hasReceivedState;
      const snapRes = pushRemoteSnapshot(
        targetRp,
        { ...data, currentWeapon: resolvedWeapon },
        { now: pktNow, forceSnap: forceSnap || wasUninitialized }
      );
      if (!snapRes.accepted) break;

      if (snapRes.snapped) {
        const snapSample = sampleRemoteSnapshotState(targetRp, { now: pktNow, refGroundY });
        if (snapSample) {
          applyRemoteSampleToPlayer(targetRp, snapSample, WEAPONS);
        }
        if (targetRp.pose && !wasUninitialized) {
          targetRp.pose.initialized = false;
        }
        targetRp.hasReceivedState = true;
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
      setZombieModeActive(false, { isRemote: true });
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
      if (wsState?.connected && wsState.visibility !== 'private') {
        enforceOpenMatchBotDifficulty();
      } else if (data.botDifficulty) {
        setBotDifficulty(data.botDifficulty, { isRemote: true, skipStorage: true });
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
      if (remoteBots.length > 0) {
        markBotsStateReceived();
      }

      if (botCount !== remoteBots.length) {
        setBotCount(remoteBots.length, { isRemote: true });
        syncMpBotUI(remoteBots.length);
        balanceBotClasses(player, getActiveBots());
        refreshDeathmatchParticipants(player, getActiveBots(), getActiveRemotePlayers());
      }

      const refGroundY = (typeof GROUND_Y === 'number' && GROUND_Y > 0) ? GROUND_Y : 1000;
      const localBots = getActiveBots();
      remoteBots.forEach((rBot, idx) => {
        const localBot = localBots[idx];
        if (!localBot) return;
        const wasBotDead = !!localBot.isDead;
        if (rBot.selectedClass && localBot.selectedClass !== rBot.selectedClass) {
          setPlayerClass(rBot.selectedClass, localBot);
        }
        if (rBot.gender !== undefined && rBot.gender !== null) {
          const normBotGender = normalizeGender(rBot.gender);
          if (localBot.gender !== normBotGender) {
            localBot._explicitGender = true;
            setPlayerGender(normBotGender, localBot, { skipUi: true });
          }
        }
        if (rBot.combatRole) {
          localBot.combatRole = rBot.combatRole;
        }
        localBot.active = true;
        localBot.targetX = rBot.x;
        localBot._relY = (typeof rBot.relY === 'number' && !Number.isNaN(rBot.relY)) ? rBot.relY : undefined;
        const decodedBotY = decodeNetworkY(rBot.y, rBot.relY, refGroundY);
        if (typeof decodedBotY === 'number') {
          localBot.targetY = decodedBotY;
        }
        localBot.vx = rBot.vx;
        localBot.vy = rBot.vy;
        localBot.facing = rBot.facing;
        localBot.aimX = rBot.aimX;
        localBot._relAimY = (typeof rBot.relAimY === 'number' && !Number.isNaN(rBot.relAimY)) ? rBot.relAimY : undefined;
        const decodedBotAimY = decodeNetworkY(rBot.aimY, rBot.relAimY, refGroundY);
        if (typeof decodedBotAimY === 'number') {
          localBot.aimY = decodedBotAimY;
        }
        localBot.aimAngle = rBot.aimAngle;
        localBot.isJumping = !!rBot.isJumping;
        if (rBot.isCrouching !== undefined) localBot.isCrouching = !!rBot.isCrouching;
        localBot.isProne = !!rBot.isProne;
        if (rBot.staggerTimer !== undefined) localBot.staggerTimer = rBot.staggerTimer;
        if (rBot.staggerLanded !== undefined) localBot.staggerLanded = !!rBot.staggerLanded;
        if (rBot.h > 0) localBot.h = rBot.h;
        if (rBot.hitboxHeight > 0) localBot.hitboxHeight = rBot.hitboxHeight;
        if (typeof rBot.pelvisY === 'number' && !Number.isNaN(rBot.pelvisY)) localBot.pelvisY = rBot.pelvisY;
        if (typeof rBot.torsoTilt === 'number') localBot.torsoTilt = rBot.torsoTilt;
        if (rBot.gaitMode !== undefined) localBot.gaitMode = rBot.gaitMode;
        if (rBot.onGround !== undefined) {
          localBot.onGround = !!rBot.onGround;
          localBot._hasNetGroundState = true;
        }
        if (typeof rBot.relGroundY === 'number' && !Number.isNaN(rBot.relGroundY)) {
          localBot._relGroundY = rBot.relGroundY;
          localBot.groundY = refGroundY - rBot.relGroundY;
        } else if (typeof rBot.groundY === 'number' && !Number.isNaN(rBot.groundY)) {
          localBot._relGroundY = undefined;
          localBot.groundY = rBot.groundY;
        }
        const hasBotRelCurGround = (typeof rBot.relCurrentGroundY === 'number' && !Number.isNaN(rBot.relCurrentGroundY));
        const hasBotRawCurGround = (typeof rBot.currentGroundY === 'number' && !Number.isNaN(rBot.currentGroundY));
        if (hasBotRelCurGround || hasBotRawCurGround) {
          localBot._relCurrentGroundY = hasBotRelCurGround ? rBot.relCurrentGroundY : undefined;
          localBot.targetGroundY = decodeNetworkY(rBot.currentGroundY, rBot.relCurrentGroundY, refGroundY);
        } else if (rBot.onGround === false || rBot.relCurrentGroundY === null || rBot.currentGroundY === null) {
          localBot._relCurrentGroundY = undefined;
          localBot.targetGroundY = null;
          localBot.currentGroundY = null;
        }
        localBot.isRunning = !!rBot.isRunning;
        localBot.isJetpacking = !!rBot.isJetpacking;
        localBot.isTurboFlying = !!rBot.isTurboFlying;
        localBot.turboIntensity = (typeof rBot.turboIntensity === 'number' && Number.isFinite(rBot.turboIntensity))
          ? rBot.turboIntensity
          : (localBot.isTurboFlying ? 1 : 0);
        if (typeof rBot.turboBodyAngle === 'number' && Number.isFinite(rBot.turboBodyAngle)) {
          localBot.turboBodyAngle = rBot.turboBodyAngle;
          localBot._hasNetTurboBodyAngle = true;
        } else {
          localBot._hasNetTurboBodyAngle = false;
          if (!localBot.isTurboFlying && localBot.turboIntensity <= 0.01) {
            localBot.turboBodyAngle = 0;
          }
        }
        if (typeof rBot.turboFlightAngle === 'number' && Number.isFinite(rBot.turboFlightAngle)) {
          localBot.turboFlightAngle = rBot.turboFlightAngle;
          localBot._hasNetTurboFlightAngle = true;
        } else {
          localBot._hasNetTurboFlightAngle = false;
          if (!localBot.isTurboFlying && localBot.turboIntensity <= 0.01) {
            localBot.turboFlightAngle = 0;
          }
        }
        if (rBot.isRolling) {
          localBot.isRolling = true;
          localBot.rollStage = (rBot.rollStage === 'DIVE' || rBot.rollStage === 'ROLL') ? rBot.rollStage : 'ROLL';
          localBot.rollProgress = (typeof rBot.rollProgress === 'number' && Number.isFinite(rBot.rollProgress))
            ? Math.max(0, Math.min(1, rBot.rollProgress))
            : 0;
          localBot.rollDir = (rBot.rollDir && rBot.rollDir < 0) ? -1 : ((rBot.rollDir && rBot.rollDir > 0) ? 1 : (rBot.facing || 1));
          if (typeof rBot.rollPrevHeight === 'number' && Number.isFinite(rBot.rollPrevHeight) && rBot.rollPrevHeight > 0) {
            localBot.rollPrevHeight = rBot.rollPrevHeight;
          }
        } else {
          localBot.isRolling = false;
          localBot.rollStage = 'NONE';
          localBot.rollProgress = 0;
          localBot.rollPrevHeight = 0;
        }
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
        localBot.isDead = !!rBot.isDead;
        if (rBot.team) localBot.team = rBot.team;
        if (rBot.name) localBot.name = rBot.name;
        const wepId = rBot.currentWeaponId;
        if (wepId && WEAPONS[wepId]) {
          localBot.currentWeapon = WEAPONS[wepId];
        }
        if (localBot.isDead) {
          localBot.hitFlash = 0;
          localBot.hitFlashJustTriggered = false;
        }
        if (!localBot.hasReceivedState || (wasBotDead && !localBot.isDead)) {
          resetPlayerFeedbackState(localBot);
          localBot.x = localBot.targetX;
          localBot.y = localBot.targetY;
          if (localBot.targetGroundY !== undefined) {
            localBot.currentGroundY = localBot.targetGroundY;
          }
          if (localBot.pose) localBot.pose.initialized = false;
          localBot.hasReceivedState = true;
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
        const syncedAcidY = decodeNetworkY(data.currentY, data.relCurrentY, GROUND_Y);
        if (typeof syncedAcidY === 'number') {
          ACID_SURGE_SYSTEM.currentY = syncedAcidY;
        }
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

    case 'ctf_sync': {
      if (isMatchHost()) break;
      if (data.snapshot && typeof window !== 'undefined' && typeof window.applyCtfStateSnapshot === 'function') {
        const allCtfCombatants = [player, ...getActiveBots(), ...getActiveRemotePlayers()].filter(Boolean);
        window.applyCtfStateSnapshot(data.snapshot, allCtfCombatants);
      }
      break;
    }

    case 'ctf_drop': {
      if (!isMatchHost()) break;
      const pid = data.senderId || senderPeerId;
      let targetRp = (pid && remotePlayers.get(pid)) ? remotePlayers.get(pid) : null;
      if (!targetRp) targetRp = resolveRemoteSender(null);
      if (targetRp && targetRp.active && typeof window !== 'undefined' && typeof window.throwOrDropCarriedFlag === 'function') {
        const aimY = (data.relAimY !== undefined) ? (GROUND_Y - data.relAimY) : data.aimY;
        window.throwOrDropCarriedFlag(targetRp, data.aimX, aimY, { authoritative: true });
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
      for (const rp of getActiveRemotePlayers()) {
        resetRemotePlayerMatchState(rp);
      }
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
        wsState.inProgress = false;
      }
      if (typeof window !== 'undefined' && typeof window.concludeMatchAndReturnToLobby === 'function') {
        window.concludeMatchAndReturnToLobby({ isRemoteTrigger: true });
      }
      if (typeof window !== 'undefined' && typeof window.syncLobbyHubRoomState === 'function') {
        window.syncLobbyHubRoomState('return_to_lobby');
      }
      break;
    }
  }
}
