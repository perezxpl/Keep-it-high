// =============================================================================
// NETWORK/COMBATSYNC.JS - OBRAZENIA SIECIOWE, ZABOJSTWA, KILLSTREAKS I BOTY
// =============================================================================

import { player, getJetpackNozzlePos } from '../player.js';
import { activateJuggernautMode } from '../player/juggernaut.js';
import { WEAPONS, spawnBulletSparks, shouldDecapitateHeadshot, isMeleeStrikeWeapon } from '../weapons.js';
import { spawnArmorRicochetEffects, resolveHelmetImpact, resolveTorsoVestImpact } from '../weapons/armorBallistics.js';
import { isEnforcerPoiseActive } from '../classes/enforcer.js';
import {
  spawnJetpackSparks,
  GROUND_Y,
  triggerScreenShake,
  spawnBloodSpurt,
  spawnBloodFountain,
  spawnHeadGib,
  spawnLimbGib
} from '../world.js';
import { getJetpackFlamePalette } from '../player/jetpack.js';
import { applyHitReaction, updatePlayerFeedback } from '../player/feedback.js';
import { getActiveBots } from '../bot.js';
import { triggerCombatFeedBanner, triggerCombatFeedEvent } from '../ui/combatFeed.js';
import {
  resetKillstreak,
  registerKillstreakKill,
  spawnCarePackage,
  applyRemoteCarePackageOpened,
  spawnMortarStrike,
  spawnSentryGun,
  applyRemoteSentryDestroyed,
  spawnAttackDrone,
  activateVtolGunship
} from '../killstreaks/index.js';
import { spawnRemoteBurningFlare } from '../killstreaks/tacticalFlare.js';
import { handleRemoteOrbitalKillstreakEvent } from '../killstreaks/arenaSpecialBridge.js';
import { registerCalloutKill, onPlayerDeathCallout } from '../callouts/index.js';
import { triggerKillEffect } from '../player/renderer/killEffects.js';
import { isValidKillFxSkin } from '../shop/catalog.js';
import { recordKill } from '../progression.js';
import { recordCostumeMeleeKill } from '../shop/challenges.js';
import {
  remotePlayers,
  getActiveRemotePlayers,
  getOrCreateRemotePlayer,
  triggerRemotePlayerDeathRagdoll,
  resolveRemotePhysicsGroundY
} from '../networkPlayers.js';
import { wsState } from '../networkWebSocket.js';
import {
  networkState,
  broadcastNetworkPacket,
  isMatchHost,
  getLocalNetworkId,
  resolveRemoteSender,
  resolveEffectiveCollisionHeight,
  encodeNetworkY,
  decodeNetworkY
} from './state.js';
import { sendKillBroadcast } from './senders.js';

export function applyLocalPlayerDamage(data, senderPeerId = null) {
  if (!player || player.isDead) return;
  if (player.spawnProtectionTimer && player.spawnProtectionTimer > 0) return;

  const myNetId = getLocalNetworkId();
  if (data.targetId) {
    if (remotePlayers.has(data.targetId)) return;
    if (wsState?.connected && wsState.socketId && data.targetId !== wsState.socketId) return;
  }

  const attacker = resolveRemoteSender(data.senderId || senderPeerId);
  const attackerId = attacker?.peerId || data.senderId || senderPeerId || 'remotePlayer';
  const attackerName = attacker?.name || (isMatchHost() ? 'GRACZ 2' : 'HOST');
  const attackerFacing = attacker?.facing || 1;
  const localName = player.name || (isMatchHost() ? 'HOST' : 'GRACZ 2');

  const hitPtX = (typeof data.hitX === 'number') ? data.hitX : (player.x + player.w / 2);
  const hitPtY = (data.relHitY !== undefined)
    ? (GROUND_Y - data.relHitY)
    : ((typeof data.hitY === 'number') ? data.hitY : (player.y + 20));

  const isKick = (data.weaponId === 'KICK' || data.weaponId === 'SPARTAN_KICK');
  if (isKick) {
    const isSpartan = (data.weaponId === 'SPARTAN_KICK');
    player.hp = Math.max(0, (player.hp !== undefined ? player.hp : 100) - (data.damage || 14));
    if (player.hp > 0 && !player.isDead) {
      applyHitReaction(player, { damage: data.damage || 14, dirX: attackerFacing, isArmorHit: false, isHeadshot: false });
    }
    player.lastAttacker = attacker;
    const isPlayerImmune = !!(player.staggerImmunityTimer && player.staggerImmunityTimer > 0);
    player.staggerTimer = isPlayerImmune ? 0 : (isSpartan ? (data.stagger || 50) : (data.stagger || 22));
    if (!isPlayerImmune) { player.staggerLanded = false; player.staggerRecoveryTimer = 0; }
    player.isJumping = true;
    player.onGround = false;
    if (typeof data.vx === 'number') {
      player.vx = data.vx;
      player.airVx = data.vx;
    }
    if (typeof data.vy === 'number') player.vy = data.vy;
    if (data.facing !== undefined) player.facing = data.facing;
    player.isCharging = false;
    player.isShooting = false;
    player.isCrouching = false;
    player.crouchToggled = false;
    player.isProne = false;

    spawnBulletSparks(hitPtX, hitPtY, '#ef4444', isSpartan ? 9 : 5);
    spawnBloodSpurt(hitPtX, hitPtY, attackerFacing * 2, -1, isSpartan ? 10 : 6, 1.0);
    triggerScreenShake(isSpartan ? 12 : 5);

    if (player.hp <= 0 && !player.isDead) {
      const kickImpVx = (typeof data.impVx === 'number')
        ? data.impVx
        : ((typeof data.vx === 'number') ? Math.max(-18, Math.min(18, data.vx * 0.75)) : attackerFacing * 7.5);
      const kickImpVy = (typeof data.impVy === 'number')
        ? data.impVy
        : ((typeof data.vy === 'number') ? Math.max(-6, Math.min(8, data.vy * 0.6)) : -2.2);
      player.deathImpulse = { vx: kickImpVx, vy: kickImpVy };
      player.deathHitPoint = { x: hitPtX, y: hitPtY };
      player.lastDamageImpulse = player.deathImpulse;
      player.lastDamageHitPoint = player.deathHitPoint;
      player._deathEpoch = (player._deathEpoch || 0) + 1;
      player.isDead = true;
      player.killer = attacker;
      player.killerBulletId = null;
      player.killedByHeadshot = false;
      player.respawnTimer = 180;
      if (!player._calloutDeathRecorded) {
        player._calloutDeathRecorded = true;
        onPlayerDeathCallout(attacker, {
          killerName: attackerName,
          killerPeerId: attackerId
        });
      }
      triggerCombatFeedBanner('DEATH', attackerName);
      sendKillBroadcast({
        killerId: attackerId,
        killerName: attackerName,
        killerTeam: attacker?.team || null,
        victimId: myNetId || 'player',
        victimName: localName,
        victimTeam: player.team || null,
        victimType: 'PLAYER',
        bulletId: null,
        weaponId: data.weaponId || 'SPARTAN_KICK',
        impVx: Math.round(kickImpVx * 100) / 100,
        impVy: Math.round(kickImpVy * 100) / 100,
        hitX: Math.round(hitPtX * 10) / 10,
        hitY: Math.round(hitPtY * 10) / 10,
        relHitY: encodeNetworkY(hitPtY, GROUND_Y),
        facing: player.facing || 1,
        deathEpoch: player._deathEpoch,
        victimX: Math.round(player.x * 10) / 10,
        victimY: Math.round(player.y * 10) / 10,
        relVictimY: encodeNetworkY(player.y, GROUND_Y),
        x: player.x,
        y: player.y - 52
      });
    }
    return;
  }

  if (data.ricocheted) {
    spawnArmorRicochetEffects({
      x: hitPtX,
      y: hitPtY,
      nx: typeof data.nx === 'number' ? data.nx : -attackerFacing,
      ny: typeof data.ny === 'number' ? data.ny : -0.7,
      isJuggernaut: !!(player.isJuggernaut && !player.isZombie),
      isHelmet: !!data.isHeadshot
    });
    return;
  }

  let damageMultiplier = 1.0;
  let helmetAbsorbed = false;
  let vestAbsorbed = false;

  if (data.isHeadshot) {
    const helmRes = resolveHelmetImpact({
      target: player,
      weaponId: data.weaponId,
      shotBurstId: data.shotBurstId ?? null,
      bulletVx: attackerFacing * 8,
      bulletVy: -4,
      hitPtX,
      hitPtY,
      attackerFacing
    });
    damageMultiplier = helmRes.damageMultiplier;
    helmetAbsorbed = helmRes.helmetAbsorbed;
  } else if (data.isTorsoShot) {
    damageMultiplier = 1.25;
  } else {
    damageMultiplier = 0.75;
  }

  let totalDamage = Math.round(data.damage * damageMultiplier);
  if (player.currentClass?.id === 'ENFORCER' && isEnforcerPoiseActive(player)) {
    totalDamage = Math.round(totalDamage * 0.82);
  }

  const vestRes = resolveTorsoVestImpact({
    target: player,
    totalDamage,
    isHeadshot: !!data.isHeadshot,
    isTorsoShot: !!data.isTorsoShot,
    hitPtX,
    hitPtY,
    vx: attackerFacing * 6,
    vy: -3
  });
  totalDamage = vestRes.totalDamage;
  vestAbsorbed = vestRes.vestAbsorbed;

  const fallbackImpVx = attackerFacing * (data.weaponId === 'SHOTGUN' || data.weaponId === 'SAWED_OFF' ? 9.5 : 5.5);
  const resolvedImpVx = (typeof data.impVx === 'number') ? data.impVx : fallbackImpVx;
  const resolvedImpVy = (typeof data.impVy === 'number') ? data.impVy : (data.isHeadshot ? -1.4 : -0.9);
  player.lastDamageImpulse = { vx: resolvedImpVx, vy: resolvedImpVy };
  player.lastDamageHitPoint = { x: hitPtX, y: hitPtY };

  player.hp = Math.max(0, (player.hp !== undefined ? player.hp : 100) - totalDamage);
  if (player.hp > 0 && !player.isDead) {
    applyHitReaction(player, {
      damage: totalDamage,
      dirX: attackerFacing,
      isArmorHit: !!(helmetAbsorbed || vestAbsorbed),
      isHeadshot: !!data.isHeadshot
    });
  }
  player.lastAttacker = attacker;
  player.lastAttackerTimer = 240;

  if (data.isHeadshot) {
    if (!helmetAbsorbed) {
      spawnBulletSparks(hitPtX, hitPtY, '#ef4444', 8);
      spawnBloodSpurt(hitPtX, hitPtY, attackerFacing * 3, -2, 12, 1.4);
    }
    triggerScreenShake(data.weaponId === 'SHOTGUN' ? 4.5 : 2.5);
  } else {
    if (!vestAbsorbed) {
      spawnBulletSparks(hitPtX, hitPtY, '#ef4444', 4);
      spawnBloodSpurt(hitPtX, hitPtY, attackerFacing * 2, -1, 5, 0.8);
    }
    triggerScreenShake(data.weaponId === 'SHOTGUN' ? 2.5 : 1.2);
  }

  if (player.hp <= 0 && !player.isDead) {
    const fatalHeadshot = Boolean(data.isHeadshot && !helmetAbsorbed && !isMeleeStrikeWeapon(data.weaponId));
    player.deathImpulse = { vx: resolvedImpVx, vy: resolvedImpVy };
    player.deathHitPoint = { x: hitPtX, y: hitPtY };
    player._deathEpoch = (player._deathEpoch || 0) + 1;
    player.isDead = true;
    player.killer = attacker;
    player.killerBulletId = data.bulletId || null;
    player.killedByHeadshot = fatalHeadshot;
    player.respawnTimer = 180;
    if (!player._calloutDeathRecorded) {
      player._calloutDeathRecorded = true;
      onPlayerDeathCallout(attacker, {
        killerName: attackerName,
        killerPeerId: attackerId
      });
    }
    triggerCombatFeedBanner('DEATH', attackerName);
    sendKillBroadcast({
      killerId: attackerId,
      killerName: attackerName,
      killerTeam: attacker?.team || null,
      victimId: myNetId || 'player',
      victimName: localName,
      victimTeam: player.team || null,
      victimType: 'PLAYER',
      bulletId: data.bulletId || null,
      weaponId: data.weaponId || null,
      killerKillFx: isValidKillFxSkin(attacker?.customVisuals?.killFxSkin) ? attacker.customVisuals.killFxSkin : null,
      isHeadshot: fatalHeadshot,
      decapitated: !!player.decapitated,
      impVx: Math.round(resolvedImpVx * 100) / 100,
      impVy: Math.round(resolvedImpVy * 100) / 100,
      hitX: Math.round(hitPtX * 10) / 10,
      hitY: Math.round(hitPtY * 10) / 10,
      relHitY: encodeNetworkY(hitPtY, GROUND_Y),
      facing: player.facing || 1,
      deathEpoch: player._deathEpoch,
      victimX: Math.round(player.x * 10) / 10,
      victimY: Math.round(player.y * 10) / 10,
      relVictimY: encodeNetworkY(player.y, GROUND_Y),
      x: player.x,
      y: player.y - 52
    });
  }
}

export function applyRemoteBotDamage(data, senderPeerId = null) {
  if (!isMatchHost()) return;
  const activeBots = getActiveBots();
  const b = activeBots[data.botIdx];
  if (!b || !b.active || b.isDead) return;

  const attacker = resolveRemoteSender(data.senderId || senderPeerId);
  const attackerId = attacker?.peerId || data.senderId || senderPeerId || 'remotePlayer';
  const attackerName = attacker?.name || 'GRACZ 2';
  const attackerFacing = attacker?.facing || 1;

  const hitPtX = (typeof data.hitX === 'number') ? data.hitX : (b.x + b.w / 2);
  const hitPtY = (data.relHitY !== undefined)
    ? (GROUND_Y - data.relHitY)
    : ((typeof data.hitY === 'number') ? data.hitY : (b.y + 20));

  const isKick = (data.weaponId === 'KICK' || data.weaponId === 'SPARTAN_KICK');
  if (isKick) {
    const isSpartan = (data.weaponId === 'SPARTAN_KICK');
    b.hp = Math.max(0, (b.hp !== undefined ? b.hp : 100) - (data.damage || 14));
    if (b.hp > 0 && !b.isDead) {
      applyHitReaction(b, { damage: data.damage || 14, dirX: attackerFacing, isArmorHit: false, isHeadshot: false });
    }
    b.lastAttacker = attacker;
    const isBotImmune = !!(b.staggerImmunityTimer && b.staggerImmunityTimer > 0);
    b.staggerTimer = isBotImmune ? 0 : (isSpartan ? (data.stagger || 50) : (data.stagger || 22));
    if (!isBotImmune) { b.staggerLanded = false; b.staggerRecoveryTimer = 0; }
    b.isJumping = true;
    b.onGround = false;
    if (typeof data.vx === 'number') {
      b.vx = data.vx;
      b.airVx = data.vx;
    }
    if (typeof data.vy === 'number') b.vy = data.vy;
    if (data.facing !== undefined) b.facing = data.facing;
    b.isCharging = false;
    b.isShooting = false;
    b.isCrouching = false;
    b.isProne = false;

    spawnBulletSparks(hitPtX, hitPtY, '#ef4444', isSpartan ? 9 : 5);
    spawnBloodSpurt(hitPtX, hitPtY, attackerFacing * 2, -1, isSpartan ? 10 : 6, 1.0);

    if (b.hp <= 0 && !b.isDead) {
      b.isDead = true;
      b.killer = attacker;
      b.killerBulletId = null;
      b.killedByHeadshot = false;
      b.respawnTimer = 180;
      sendKillBroadcast({
        killerId: attackerId,
        killerName: attackerName,
        killerTeam: attacker?.team || null,
        victimId: b.id || `bot_${data.botIdx + 1}`,
        victimName: b.name || 'BOT AI',
        victimTeam: b.team || null,
        victimType: b.isZombie ? 'ZOMBIE' : 'BOT',
        bulletId: null,
        x: b.x,
        y: b.y - 52
      });
    }
    return;
  }

  if (data.ricocheted) {
    spawnArmorRicochetEffects({
      x: hitPtX,
      y: hitPtY,
      nx: typeof data.nx === 'number' ? data.nx : -attackerFacing,
      ny: typeof data.ny === 'number' ? data.ny : -0.7,
      isJuggernaut: !!(b.isJuggernaut && !b.isZombie),
      isHelmet: !!data.isHeadshot
    });
    return;
  }

  let botDamageMult = 1.0;
  let botHelmetAbsorbed = false;
  let botVestAbsorbed = false;

  if (data.isHeadshot) {
    const helmRes = resolveHelmetImpact({
      target: b,
      weaponId: data.weaponId,
      shotBurstId: data.shotBurstId ?? null,
      bulletVx: attackerFacing * 8,
      bulletVy: -4,
      hitPtX,
      hitPtY,
      attackerFacing
    });
    botDamageMult = helmRes.damageMultiplier;
    botHelmetAbsorbed = helmRes.helmetAbsorbed;
  } else if (data.isTorsoShot) {
    botDamageMult = 1.25;
  } else {
    botDamageMult = 0.75;
  }

  let dmg = Math.round((data.damage || 25) * botDamageMult);
  if (b.currentClass?.id === 'ENFORCER' && isEnforcerPoiseActive(b)) {
    dmg = Math.round(dmg * 0.82);
  }

  const vestRes = resolveTorsoVestImpact({
    target: b,
    totalDamage: dmg,
    isHeadshot: !!data.isHeadshot,
    isTorsoShot: !!data.isTorsoShot,
    hitPtX,
    hitPtY,
    vx: attackerFacing * 6,
    vy: -3
  });
  dmg = vestRes.totalDamage;
  botVestAbsorbed = vestRes.vestAbsorbed;

  b.hp = Math.max(0, (b.hp !== undefined ? b.hp : 100) - dmg);
  if (b.hp > 0 && !b.isDead) {
    applyHitReaction(b, {
      damage: dmg,
      dirX: attackerFacing,
      isArmorHit: !!(botHelmetAbsorbed || botVestAbsorbed),
      isHeadshot: !!data.isHeadshot
    });
  }
  b.lastAttacker = attacker;
  b.lastAttackerTimer = 240;

  if (!botHelmetAbsorbed && !botVestAbsorbed) {
    spawnBulletSparks(hitPtX, hitPtY, '#ef4444', 6);
    spawnBloodSpurt(hitPtX, hitPtY, attackerFacing * 2, -1, 6, 0.9);
  }

  if (b.hp <= 0 && !b.isDead) {
    const fatalHeadshot = Boolean(data.isHeadshot && !botHelmetAbsorbed && !isMeleeStrikeWeapon(data.weaponId));
    b.isDead = true;
    b.killer = attacker;
    b.killerBulletId = data.bulletId || null;
    b.killedByHeadshot = fatalHeadshot;
    b.respawnTimer = 180;
    const bVis = b.customVisuals || b.visuals || {};
    b.dismembered = { armFront: false, armBack: false, legFront: false, legBack: false };

    const shotDist = attacker ? Math.hypot((attacker.x || b.x) - b.x, (attacker.y || b.y) - b.y) : 999;

    if (fatalHeadshot) {
      if (shouldDecapitateHeadshot(b, data.weaponId, shotDist)) {
        b.hasHead = false;
        b.decapitated = true;
        b.neckFountainTimer = 65;
        spawnHeadGib(b.x + b.w / 2, b.y + 4, attackerFacing * 3.5, -6.0, b.facing, bVis);
        spawnBloodFountain(b.x + b.w / 2, b.y + 14, b.facing, 6);
      } else {
        b.hasHead = true;
        b.decapitated = false;
        b.neckFountainTimer = 0;
        b.headBobVel = attackerFacing * 0.45;
        spawnBloodSpurt(hitPtX, hitPtY, attackerFacing * 4.5, -2.0, 20, 1.35);
      }
    } else if (!data.isTorsoShot) {
      b.dismembered.legFront = true;
      spawnLimbGib('leg', hitPtX, hitPtY, attackerFacing * 2.5, -4.5, b.facing, bVis);
      spawnBloodFountain(b.x + b.w / 2, b.y + 45, b.facing, 5);
    } else if (Math.random() < 0.5) {
      b.dismembered.armFront = true;
      spawnLimbGib('arm', hitPtX, hitPtY, attackerFacing * 2.5, -4.5, b.facing, bVis);
      spawnBloodFountain(b.x + b.w / 2, b.y + 16, b.facing, 5);
    }

    sendKillBroadcast({
      killerId: attackerId,
      killerName: attackerName,
      killerTeam: attacker?.team || null,
      victimId: b.id || `bot_${data.botIdx + 1}`,
      victimName: b.name || 'BOT AI',
      victimTeam: b.team || null,
      victimType: b.isZombie ? 'ZOMBIE' : 'BOT',
      bulletId: data.bulletId || null,
      weaponId: data.weaponId || null,
      killerKillFx: isValidKillFxSkin(attacker?.customVisuals?.killFxSkin) ? attacker.customVisuals.killFxSkin : null,
      isHeadshot: fatalHeadshot,
      x: b.x,
      y: b.y - 52
    });
  }
}

export function updateRemoteBots(activeBots, groundY) {
  if (!Array.isArray(activeBots) || activeBots.length === 0) return;
  const refGroundY = (typeof GROUND_Y === 'number' && GROUND_Y > 0) ? GROUND_Y : 1000;
  for (const b of activeBots) {
    if (!b.active) continue;
    if (typeof b._relGroundY === 'number' && !Number.isNaN(b._relGroundY)) {
      b.groundY = refGroundY - b._relGroundY;
    } else if (typeof b.groundY !== 'number' || b.groundY <= 0) {
      b.groundY = groundY;
    }
    if (typeof b._relY === 'number' && !Number.isNaN(b._relY)) {
      b.targetY = refGroundY - b._relY;
    }
    if (typeof b._relCurrentGroundY === 'number' && !Number.isNaN(b._relCurrentGroundY)) {
      b.targetGroundY = refGroundY - b._relCurrentGroundY;
    }
    if (typeof b._relAimY === 'number' && !Number.isNaN(b._relAimY)) {
      b.aimY = refGroundY - b._relAimY;
    }

    if (b.shootCooldown > 0) b.shootCooldown--;
    if (b.shootPoseTimer > 0) b.shootPoseTimer--;
    if (b.muzzleFlashTimer > 0) b.muzzleFlashTimer--;
    if (b.weaponKickback > 0.05) b.weaponKickback *= 0.65; else b.weaponKickback = 0;
    if (b.muzzleRise > 0.005) b.muzzleRise *= 0.72; else b.muzzleRise = 0;
    if (b.pumpTimer > 0) b.pumpTimer--;
    if (b.isDead) {
      b.hitFlash = 0;
      b.hitFlashJustTriggered = false;
    } else {
      updatePlayerFeedback(b);
    }

    const effColH = resolveEffectiveCollisionHeight(b);
    if (typeof b._lastColH === 'number' && b._lastColH !== effColH && b.onGround && b.hasReceivedState) {
      b.y -= (effColH - b._lastColH);
    }
    b._lastColH = effColH;

    if (typeof b.targetX === 'number' && typeof b.targetY === 'number') {
      const dx = b.targetX - b.x;
      const dy = b.targetY - b.y;
      const dist = Math.hypot(dx, dy);
      if (dist > 180) {
        b.x = b.targetX;
        b.y = b.targetY;
        if (b.targetGroundY !== undefined) {
          b.currentGroundY = b.targetGroundY;
        } else {
          b.currentGroundY = b.onGround ? (b.y + effColH) : null;
        }
        if (b.pose) b.pose.initialized = false;
      } else {
        b.x += dx * 0.45;
        b.y += dy * 0.45;
        if (b._hasNetGroundState) {
          if (b.onGround && !b.isJumping) {
            const groundOffsetFromTop = (typeof b.targetGroundY === 'number')
              ? (b.targetGroundY - b.targetY)
              : effColH;
            b.currentGroundY = b.y + groundOffsetFromTop;
          } else {
            b.currentGroundY = null;
          }
        }
      }
    }

    const speed = Math.abs(b.vx || 0);
    if (b.isRunning || speed > 0.1) {
      b.animTimer = (b.animTimer || 0) + 0.22;
      if (!b.isJumping) {
        b.stridePhase = (b.stridePhase || 0) + speed * 0.04;
      }
    }

    if (b.isJetpacking) {
      const nozzle = getJetpackNozzlePos(b);
      const flameCol = b.team === 'CYAN' ? '#00e5ff' : '#f97316';
      const jetColors = getJetpackFlamePalette(flameCol).particles;
      spawnJetpackSparks(nozzle.x, nozzle.y, b.facing || 1, 3, jetColors, b.vx || 0, b.vy || 0, nozzle.angle);
    }
  }
}

export function handleKillEventPacket(data, senderPeerId) {
  const myNetId = getLocalNetworkId();
  const isVictimMe = (myNetId && data.victimId === myNetId) || (!wsState?.connected && data.victimId === 'player' && data.killerId !== myNetId);
  const isKillerMe = !isVictimMe && (
    (myNetId && data.killerId === myNetId) ||
    data.killerId === 'player' ||
    (!wsState?.connected && data.killerId === 'remotePlayer' && !remotePlayers.has(data.killerId) && (!isMatchHost() || data.victimId !== 'player'))
  );

  let victimObj = (data.victimId && remotePlayers.has(data.victimId)) ? remotePlayers.get(data.victimId) : null;
  if (!victimObj && !isVictimMe && data.victimType !== 'BOT' && data.victimType !== 'ZOMBIE') {
    const fallbackSender = resolveRemoteSender(data.victimId || senderPeerId);
    if (fallbackSender && fallbackSender.active && !fallbackSender.isBot && !fallbackSender.isZombie) {
      if (!data.victimId || data.victimId === 'player' || fallbackSender.peerId === data.victimId || (!wsState?.connected && remotePlayers.size <= 1)) {
        victimObj = fallbackSender;
      }
    }
  }

  if (!isVictimMe && victimObj && !victimObj.isBot && !victimObj.isZombie) {
    if (!victimObj.hasReceivedState && typeof data.victimX === 'number') {
      victimObj.x = data.victimX;
      const decY = decodeNetworkY(data.victimY, data.relVictimY, GROUND_Y);
      if (typeof decY === 'number') victimObj.y = decY;
      victimObj.hasReceivedState = true;
    }
    victimObj._deathLifeEpoch = victimObj._lastLifeEpoch ?? 0;
    const deathImp = (typeof data.impVx === 'number')
      ? { vx: data.impVx, vy: (typeof data.impVy === 'number' ? data.impVy : -1.2) }
      : (victimObj.lastDamageImpulse || null);
    const decodedHitY = decodeNetworkY(data.hitY, data.relHitY, GROUND_Y);
    const deathHitPt = (typeof data.hitX === 'number' && typeof decodedHitY === 'number')
      ? { x: data.hitX, y: decodedHitY }
      : (victimObj.lastDamageHitPoint || null);
    triggerRemotePlayerDeathRagdoll(victimObj, {
      deathImpulse: deathImp,
      deathHitPoint: deathHitPt,
      deathEpoch: data.deathEpoch,
      decapitated: !!data.decapitated,
      groundY: resolveRemotePhysicsGroundY(GROUND_Y)
    });
  }

  const killerObjForFx = isKillerMe
    ? player
    : ((data.killerId && remotePlayers.get(data.killerId)) || resolveRemoteSender(data.killerId || data.senderId || senderPeerId));
  const resolvedKillFx = isValidKillFxSkin(data.killerKillFx)
    ? data.killerKillFx
    : (isValidKillFxSkin(killerObjForFx?.customVisuals?.killFxSkin) ? killerObjForFx.customVisuals.killFxSkin : null);
  if (resolvedKillFx) {
    const fxTarget = isVictimMe ? player : victimObj;
    const decVictimY = decodeNetworkY(data.victimY, data.relVictimY, GROUND_Y);
    const fxX = (typeof data.victimX === 'number')
      ? data.victimX + ((fxTarget?.w || 24) * 0.5)
      : (fxTarget ? (fxTarget.x + (fxTarget.w || 24) * 0.5) : (typeof data.x === 'number' ? data.x : null));
    const fxY = (typeof decVictimY === 'number')
      ? decVictimY + ((fxTarget?.h || 70) * 0.45)
      : (fxTarget ? (fxTarget.y + (fxTarget.h || 70) * 0.45) : (typeof data.y === 'number' ? data.y + 32 : null));
    if (typeof fxX === 'number' && typeof fxY === 'number' && Number.isFinite(fxX) && Number.isFinite(fxY)) {
      triggerKillEffect(fxX, fxY, resolvedKillFx, {
        isHeadshot: Boolean(data.isHeadshot),
        isLocalKiller: isKillerMe
      });
    }
  }

  if (isVictimMe) {
    resetKillstreak();
    player._calloutDeathRecorded = true;
    const kRef = resolveRemoteSender(data.killerId || data.senderId || senderPeerId);
    onPlayerDeathCallout(kRef, {
      killerName: data.killerName || 'PRZECIWNIK',
      killerId: data.killerId || null,
      killerPeerId: data.killerId || null,
      isZombie: Boolean(data.isZombie)
    });
    triggerCombatFeedEvent({
      type: 'PLAYER_DEATH',
      victim: player,
      killerName: data.killerName || 'PRZECIWNIK',
      killerTeam: data.killerTeam || null
    });
  } else if (isKillerMe) {
    const resolvedVictimType = data.victimType || (data.isZombie ? 'ZOMBIE' : (victimObj && victimObj.isBot ? 'BOT' : 'PLAYER'));
    recordKill({
      targetType: resolvedVictimType,
      victim: victimObj,
      victimId: data.victimId || null
    });
    if (data.weaponId) {
      recordCostumeMeleeKill(data.weaponId, victimObj || resolvedVictimType);
    }
    const isTurretKill = !!(data.killedByTurret || data.killedByKillstreak || (typeof data.weaponId === 'string' && data.weaponId.startsWith('ORBITAL_')));
    if (!isTurretKill) {
      registerKillstreakKill();
    }
    registerCalloutKill(player, null, {
      killerIsLocal: true,
      bulletId: data.bulletId || null,
      victimId: data.victimId || null,
      victimName: data.victimName || null,
      isZombie: Boolean(data.isZombie),
      isHeadshot: Boolean(data.isHeadshot),
      x: typeof data.x === 'number' ? data.x : undefined,
      y: typeof data.y === 'number' ? data.y : undefined
    });
    triggerCombatFeedEvent({
      type: 'PLAYER_KILL',
      killer: player,
      victimName: data.victimName || 'PRZECIWNIK',
      victimTeam: data.victimTeam || null
    });
  } else {
    triggerCombatFeedEvent({
      type: 'COMBAT_KILL',
      killerName: data.killerName || 'OPERATOR',
      killerTeam: data.killerTeam || null,
      victimName: data.victimName || 'PRZECIWNIK',
      victimTeam: data.victimTeam || null
    });
  }
}

export function handleKillstreakEventPacket(data, senderPeerId) {
  if (!wsState?.connected && networkState.isHost && senderPeerId) {
    broadcastNetworkPacket({ ...data, senderId: senderPeerId }, senderPeerId);
  }
  const pid = data.senderId || senderPeerId;
  let owner = null;
  if (typeof data.ownerBotIdx === 'number' && data.ownerBotIdx >= 0) {
    const bots = getActiveBots();
    owner = bots[data.ownerBotIdx] || null;
  }
  if (!owner) {
    owner = (pid && remotePlayers.get(pid)) ? remotePlayers.get(pid) : null;
    if (!owner && pid) {
      owner = getOrCreateRemotePlayer(pid, data.slotIndex, data.senderName, data.senderTeam);
    }
    if (!owner) owner = resolveRemoteSender(null);
  }

  const ownerName = (owner && owner.name) ? owner.name : (data.senderName || 'OPERATOR');
  const ownerTeam = (owner && owner.team) ? owner.team : (data.senderTeam || null);
  const isFFA = (typeof window !== 'undefined' && window.deathmatchState?.mode === 'FFA');
  const isAlly = !isFFA && ownerTeam && player?.team && ownerTeam === player.team;
  const prefix = isAlly ? '[SOJUSZNIK]' : '[UWAGA]';
  const bannerType = isAlly ? 'KILL' : 'DEATH';

  switch (data.subType) {
    case 'UAV':
      triggerCombatFeedBanner(bannerType, `${prefix} ${ownerName} URUCHOMI\u0141 RADAR UAV`);
      break;
    case 'CARE_PACKAGE':
      spawnCarePackage(owner, data.targetX, {
        fromNetwork: true,
        crateId: data.crateId,
        packageType: data.packageType,
        targetY: data.targetY
      });
      triggerCombatFeedBanner(
        bannerType,
        data.packageType === 'SENTRY_GUN'
          ? `${prefix} ${ownerName} WEZWAL ZRZUT WIEZYCZKI SENTRY`
          : `${prefix} ${ownerName} WEZWA\u0141 ZRZUT ZAOPATRZENIA`
      );
      break;
    case 'CARE_PACKAGE_OPENED':
      applyRemoteCarePackageOpened(data, owner);
      if (data.loot === 'JUGGERNAUT') {
        triggerCombatFeedBanner(bannerType, `${prefix} ${ownerName} ZDOBY\u0141 PANCERZ JUGGERNAUT (250 HP)!`);
      }
      break;
    case 'MORTAR_STRIKE':
      spawnMortarStrike(data.targetX, owner, {
        fromNetwork: true,
        fromFlare: !!data.fromFlare,
        offsets: data.offsets,
        targetY: data.targetY
      });
      if (data.fromFlare && typeof data.targetX === 'number' && typeof data.targetY === 'number') {
        spawnRemoteBurningFlare('MORTAR_STRIKE', data.targetX, data.targetY, owner);
      }
      triggerCombatFeedBanner(bannerType, `${prefix} ${ownerName} WEZWA\u0141 NALOT MO\u0179DZIERZOWY!`);
      break;
    case 'SENTRY_GUN':
      spawnSentryGun(owner, data.targetX, {
        fromNetwork: true,
        sentryId: data.sentryId,
        facing: data.facing,
        targetY: data.targetY,
        directPlace: data.directPlace !== false
      });
      triggerCombatFeedBanner(bannerType, `${prefix} ${ownerName} ROZSTAWI\u0141 WIE\u017BYCZK\u0118 SENTRY`);
      break;
    case 'SENTRY_DESTROYED': {
      const allCombatants = [player, ...getActiveRemotePlayers(), ...getActiveBots()].filter(Boolean);
      applyRemoteSentryDestroyed(data.sentryId, allCombatants);
      break;
    }
    case 'ATTACK_DRONE':
      spawnAttackDrone(owner, { fromNetwork: true });
      triggerCombatFeedBanner(bannerType, `${prefix} ${ownerName} URUCHOMI\u0141 DRONA BOJOWEGO!`);
      break;
    case 'VTOL_GUNSHIP':
      activateVtolGunship(owner, {
        fromNetwork: true,
        duration: data.duration,
        flareX: data.flareX,
        flareY: data.flareY
      });
      if (typeof data.flareX === 'number' && typeof data.flareY === 'number') {
        spawnRemoteBurningFlare('GUNSHIP_SUPPORT', data.flareX, data.flareY, owner);
      }
      triggerCombatFeedBanner(bannerType, `${prefix} ${ownerName} WEZWA\u0141 #3 DZIALKO VTOL!`);
      break;
    case 'ORBITAL_TURRET_START':
    case 'ORBITAL_TURRET_STOP':
    case 'ORBITAL_TURRET_FIRE':
      handleRemoteOrbitalKillstreakEvent(data, owner);
      if (data.subType === 'ORBITAL_TURRET_START') {
        triggerCombatFeedBanner(bannerType, `${prefix} ${ownerName} PRZEJAL KONTROLE PLANETOIDY ${data.planetoidId || ''}!`);
      }
      break;
    case 'JUGGERNAUT':
      if (owner) {
        activateJuggernautMode(owner, { fromNetwork: true });
      }
      triggerCombatFeedBanner(bannerType, `${prefix} ${ownerName} AKTYWOWA\u0141 PANCERZ JUGGERNAUT (250 HP + MINIGUN)!`);
      break;
  }
}
