// =============================================================================
// JS/CALLOUTS/LOGIC.JS - LOGIKA MEDALI BOJOWYCH, WIELOBÓJSTW I ZEMSTY
// Śledzenie serii zabójstw (do 2s między zgonami), trafień jednym pociskiem
// ("1 strzał = 2/3 trupy"), zemsty przed ponownym zgonem oraz bonusowego XP.
// =============================================================================

import { CALLOUT_CONFIG, calloutState } from './state.js';
import { player } from '../player/state.js';
import { addPlayerXP, notifyXpGained } from '../progression.js';
import { isHazardName } from '../ui/combatFeed.js';
import { playSound } from '../audio/index.js';

function getNowMs() {
  return (typeof performance !== 'undefined' && typeof performance.now === 'function')
    ? performance.now()
    : Date.now();
}

function isZombieActor(entity, flag) {
  if (flag === true) return true;
  return Boolean(entity && entity.isZombie === true);
}

function isSameEntity(a, b) {
  if (!a || !b) return false;
  if (a === b) return true;
  if (a.peerId && b.peerId && a.peerId === b.peerId) return true;
  if (a.id && b.id && a.id === b.id) return true;
  return false;
}

function isLocalPlayerActor(actor, actorId, flag) {
  if (flag === true) return true;
  if (actor && actor === player) return true;
  if (actorId && actorId === 'player') return true;
  if (player.peerId && actorId && actorId === player.peerId) return true;
  return false;
}

function isInvalidOpponent(actor, name, opts = {}) {
  if (opts.isHazard || opts.isSelf) return true;
  if (typeof actor === 'string') return true;
  if (actor && (actor.isSelf || actor.isHazard || actor === player)) return true;
  if (actor && actor.name && isHazardName(actor.name)) return true;
  if (name && isHazardName(name)) return true;
  return false;
}

function getVictimDedupeKey(victim, opts) {
  if (opts.victimId) return `id:${opts.victimId}`;
  if (victim && victim.peerId) return `peer:${victim.peerId}`;
  if (victim && victim.id) return `ent:${victim.id}`;
  if (opts.victimName) return `name:${opts.victimName}`;
  return null;
}

function matchesRevengeTarget(victim, opts, target) {
  if (!target) return false;
  if (victim && target.ref && isSameEntity(victim, target.ref)) return true;
  const vPeer = (victim && victim.peerId) || opts.victimPeerId || null;
  if (vPeer && target.peerId && vPeer === target.peerId) return true;
  const vId = (victim && victim.id) || opts.victimId || null;
  if (vId && target.id && vId === target.id) return true;
  const vName = (victim && victim.name) || opts.victimName || null;
  if (!vPeer && !vId && vName && target.name && vName === target.name) return true;
  return false;
}

function getOneShotDescriptor(count) {
  const trupWord = count >= 5 ? 'TRUPÓW' : 'TRUPY';
  const xp = count === 2
    ? CALLOUT_CONFIG.XP_BONUSES.ONE_SHOT_2
    : (count === 3 ? CALLOUT_CONFIG.XP_BONUSES.ONE_SHOT_3 : CALLOUT_CONFIG.XP_BONUSES.ONE_SHOT_4_PLUS);

  return {
    kind: 'ONESHOT',
    priority: 3,
    xp,
    notifyLabel: `1 STRZAŁ = ${count} ${trupWord}`,
    notifyColor: '#38bdf8',
    accentColor: '#38bdf8',
    secondaryColor: '#fef08a',
    bgTop: '#081b2e',
    bgBottom: '#0f172a',
    words: [
      { text: '1', tilt: -0.10, scale: 1.06, color: '#fef08a', row: 0 },
      { text: 'STRZAŁ =', tilt: 0.04, scale: 0.88, color: '#e0f2fe', row: 0 },
      { text: `${count}`, tilt: -0.08, scale: 1.32, color: '#38bdf8', row: 1 },
      { text: trupWord, tilt: 0.07, scale: 1.05, color: '#ffffff', row: 1 }
    ]
  };
}

function getMultiKillDescriptor(count) {
  let xp = CALLOUT_CONFIG.XP_BONUSES.MULTI_KILL;
  let words;
  let accentColor = '#f59e0b';
  let notifyLabel = `SERIA ${count} ZABÓJSTW`;

  if (count === 2) {
    xp = CALLOUT_CONFIG.XP_BONUSES.DOUBLE_KILL;
    notifyLabel = 'PODWÓJNE ZABÓJSTWO';
    accentColor = '#fbbf24';
    words = [
      { text: 'PODWÓJNE', tilt: -0.09, scale: 1.04, color: '#fef08a', row: 0 },
      { text: 'ZABÓJSTWO', tilt: 0.06, scale: 1.10, color: '#f59e0b', row: 1 }
    ];
  } else if (count === 3) {
    xp = CALLOUT_CONFIG.XP_BONUSES.TRIPLE_KILL;
    notifyLabel = 'POTRÓJNE ZABÓJSTWO';
    accentColor = '#fb923c';
    words = [
      { text: 'POTRÓJNE', tilt: -0.10, scale: 1.08, color: '#ffedd5', row: 0 },
      { text: 'ZABÓJSTWO', tilt: 0.07, scale: 1.12, color: '#fb923c', row: 1 }
    ];
  } else if (count === 4) {
    xp = CALLOUT_CONFIG.XP_BONUSES.QUAD_KILL;
    notifyLabel = 'POCZWÓRNE ZABÓJSTWO';
    accentColor = '#f97316';
    words = [
      { text: 'POCZWÓRNE', tilt: -0.08, scale: 1.06, color: '#fed7aa', row: 0 },
      { text: 'ZABÓJSTWO', tilt: 0.06, scale: 1.14, color: '#f97316', row: 1 }
    ];
  } else if (count === 5) {
    xp = CALLOUT_CONFIG.XP_BONUSES.PENTA_KILL;
    notifyLabel = 'PIĘCIOKROTNE ZABÓJSTWO';
    accentColor = '#ef4444';
    words = [
      { text: 'PIĘCIOKROTNE', tilt: -0.07, scale: 1.02, color: '#fecaca', row: 0 },
      { text: 'ZABÓJSTWO', tilt: 0.06, scale: 1.14, color: '#ef4444', row: 1 }
    ];
  } else {
    words = [
      { text: 'SERIA', tilt: -0.09, scale: 0.96, color: '#fecaca', row: 0 },
      { text: `${count}x`, tilt: 0.08, scale: 1.26, color: '#ef4444', row: 0 },
      { text: 'ZABÓJSTW', tilt: -0.04, scale: 1.06, color: '#ffffff', row: 1 }
    ];
    accentColor = '#ef4444';
  }

  return {
    kind: 'MULTIKILL',
    priority: 2,
    xp,
    notifyLabel,
    notifyColor: accentColor,
    accentColor,
    secondaryColor: '#ffffff',
    bgTop: '#291507',
    bgBottom: '#17111c',
    words
  };
}

function getRevengeDescriptor(targetName) {
  const cleanName = (targetName && typeof targetName === 'string')
    ? targetName.trim().slice(0, 14).toUpperCase()
    : '';
  const words = [
    { text: 'ZEMSTA', tilt: -0.09, scale: 1.24, color: '#ff4757', row: 0 }
  ];
  if (cleanName) {
    words.push({ text: cleanName, tilt: 0.05, scale: 0.78, color: '#ffeaa7', row: 1 });
  }

  return {
    kind: 'REVENGE',
    priority: 4,
    xp: CALLOUT_CONFIG.XP_BONUSES.REVENGE,
    notifyLabel: cleanName ? `ZEMSTA (${cleanName})` : 'ZEMSTA',
    notifyColor: '#ff6b6b',
    accentColor: '#ff4757',
    secondaryColor: '#ffd166',
    bgTop: '#2b0912',
    bgBottom: '#160d18',
    words
  };
}

function getHeadshotDescriptor() {
  return {
    kind: 'HEADSHOT',
    priority: 1,
    xp: CALLOUT_CONFIG.XP_BONUSES.HEADSHOT,
    notifyLabel: 'HEADSHOT',
    notifyColor: '#f87171',
    accentColor: '#ef4444',
    secondaryColor: '#fef08a',
    bgTop: '#2a090e',
    bgBottom: '#160d18',
    words: [
      { text: 'HEADSHOT', tilt: -0.075, scale: 1.20, color: '#fef2f2', row: 0 }
    ]
  };
}

function estimateBubbleHeight(descriptor) {
  let maxRow = 0;
  const words = descriptor && Array.isArray(descriptor.words) ? descriptor.words : [];
  for (let i = 0; i < words.length; i++) {
    const r = words[i].row || 0;
    if (r > maxRow) maxRow = r;
  }
  const baseH = maxRow >= 1
    ? CALLOUT_CONFIG.ESTIMATED_TWO_ROW_H
    : CALLOUT_CONFIG.ESTIMATED_SINGLE_ROW_H;
  const xpPad = (descriptor && descriptor.xp > 0) ? CALLOUT_CONFIG.XP_BADGE_TOP_PAD_PX : 0;
  return baseH + xpPad;
}

function computeStaggerOffset(worldX, worldY, descriptor) {
  const estH = estimateBubbleHeight(descriptor);
  const gap = CALLOUT_CONFIG.MIN_VERTICAL_GAP_PX;
  const halfH = estH * 0.5;
  const kind = descriptor ? descriptor.kind : '';

  // Zbierz pobliskie aktywne dymki (w poziomie) aby dobrać pierwszy bezkolizyjny slot Y
  const nearby = [];
  for (let i = 0; i < calloutState.bubbles.length; i++) {
    const b = calloutState.bubbles[i];
    if ((b.lifetime - b.age) <= 0.12) continue;
    const dx = Math.abs((b.worldX + b.offsetX) - worldX);
    if (dx < 260) {
      nearby.push(b);
    }
  }

  let chosenOffsetY = 0;
  const stepY = Math.max(estH + gap, 68);
  for (let slot = 0; slot < 8; slot++) {
    const candidateY = -(slot * stepY);
    const candCenterY = worldY + candidateY;
    let collides = false;
    for (let i = 0; i < nearby.length; i++) {
      const other = nearby[i];
      const otherH = other.estHeight || CALLOUT_CONFIG.ESTIMATED_TWO_ROW_H;
      const otherCenterY = other.worldY + other.offsetY;
      const minDist = halfH + otherH * 0.5 + gap;
      if (Math.abs(candCenterY - otherCenterY) < minDist) {
        collides = true;
        break;
      }
    }
    if (!collides) {
      chosenOffsetY = candidateY;
      break;
    }
    if (slot === 7) {
      chosenOffsetY = -(nearby.length * stepY);
    }
  }

  const nearbyCount = nearby.length;
  const sideDir = (nearbyCount % 2 === 0) ? 1 : -1;
  const horizontalNudge = nearbyCount > 0
    ? sideDir * (26 + Math.min(3, nearbyCount) * 12)
    : (kind === 'REVENGE' ? -20 : 12);

  return {
    offsetX: horizontalNudge,
    offsetY: chosenOffsetY,
    estHeight: estH
  };
}

function findBubbleById(id) {
  if (!id) return null;
  for (let i = 0; i < calloutState.bubbles.length; i++) {
    if (calloutState.bubbles[i].id === id) return calloutState.bubbles[i];
  }
  return null;
}

function findQueuedById(id) {
  if (!id) return null;
  for (let i = 0; i < calloutState.pendingQueue.length; i++) {
    if (calloutState.pendingQueue[i].id === id) return calloutState.pendingQueue[i];
  }
  return null;
}

function spawnCalloutBubble(descriptor, worldX, worldY, forcedId = null) {
  const { offsetX, offsetY, estHeight } = computeStaggerOffset(worldX, worldY, descriptor);
  const bubbleId = (forcedId !== null && forcedId !== undefined) ? forcedId : calloutState.nextBubbleId++;
  const bubble = {
    id: bubbleId,
    kind: descriptor.kind,
    priority: descriptor.priority || 1,
    worldX,
    worldY,
    offsetX,
    offsetY,
    estHeight,
    age: 0,
    lifetime: CALLOUT_CONFIG.BUBBLE_LIFETIME_SEC,
    popAge: 0,
    tilt: descriptor.kind === 'REVENGE'
      ? -0.055
      : (descriptor.kind === 'HEADSHOT'
        ? -0.045
        : (descriptor.kind === 'ONESHOT' ? 0.045 : ((bubbleId % 2 === 0) ? -0.035 : 0.035))),
    tailDir: (bubbleId % 2 === 0) ? -1 : 1,
    accentColor: descriptor.accentColor,
    secondaryColor: descriptor.secondaryColor,
    bgTop: descriptor.bgTop,
    bgBottom: descriptor.bgBottom,
    words: descriptor.words,
    xpText: descriptor.xp > 0 ? `+${descriptor.xp} XP` : '',
    layoutVersion: 1,
    _cachedLayout: null,
    smoothResolveY: 0,
    _hasResolvedPos: false
  };

  calloutState.bubbles.push(bubble);
  while (calloutState.bubbles.length > CALLOUT_CONFIG.MAX_ACTIVE_BUBBLES) {
    calloutState.bubbles.shift();
  }
  return bubble;
}

function enqueueCalloutBubble(descriptor, worldX, worldY, soundId = null) {
  const now = getNowMs();
  const id = calloutState.nextBubbleId++;
  const intervalMs = CALLOUT_CONFIG.MIN_CALLOUT_INTERVAL_MS;

  // Pierwszy dymek po przerwie >= 800ms pojawia się natychmiast
  if (calloutState.releaseCooldownMs <= 0 && calloutState.pendingQueue.length === 0) {
    const bubble = spawnCalloutBubble(descriptor, worldX, worldY, id);
    calloutState.releaseCooldownMs = intervalMs;
    calloutState.lastReleaseAtMs = now;
    if (soundId) playSound(soundId);
    return { id: bubble.id, bubble, queued: false };
  }

  const priority = descriptor.priority || 1;
  const maxQueue = CALLOUT_CONFIG.MAX_PENDING_QUEUE;
  if (calloutState.pendingQueue.length >= maxQueue) {
    let lowestIdx = -1;
    let lowestPri = Infinity;
    for (let i = 0; i < calloutState.pendingQueue.length; i++) {
      const p = calloutState.pendingQueue[i].priority || 1;
      if (p < lowestPri) {
        lowestPri = p;
        lowestIdx = i;
      }
    }
    if (lowestIdx >= 0 && priority >= lowestPri) {
      calloutState.pendingQueue.splice(lowestIdx, 1);
    } else {
      return null;
    }
  }

  calloutState.pendingQueue.push({
    id,
    descriptor,
    worldX,
    worldY,
    soundId,
    priority,
    enqueuedAtMs: now
  });
  return { id, bubble: null, queued: true };
}

function upgradeCalloutBubble(bubble, descriptor, newWorldX, newWorldY) {
  bubble.worldX = newWorldX;
  bubble.worldY = newWorldY;
  bubble.age = 0;
  bubble.popAge = 0;
  bubble.priority = descriptor.priority || bubble.priority || 1;
  bubble.estHeight = estimateBubbleHeight(descriptor);
  bubble.accentColor = descriptor.accentColor;
  bubble.secondaryColor = descriptor.secondaryColor;
  bubble.bgTop = descriptor.bgTop;
  bubble.bgBottom = descriptor.bgBottom;
  bubble.words = descriptor.words;
  bubble.xpText = descriptor.xp > 0 ? `+${descriptor.xp} XP` : '';
  bubble.layoutVersion = (bubble.layoutVersion || 1) + 1;
  bubble._cachedLayout = null;
  return bubble;
}

function upgradeQueuedCallout(entry, descriptor, newWorldX, newWorldY) {
  entry.descriptor = descriptor;
  entry.worldX = newWorldX;
  entry.worldY = newWorldY;
  entry.priority = descriptor.priority || entry.priority || 1;
  return entry;
}

function grantCalloutXp(label, deltaXp, color) {
  if (!deltaXp || deltaXp <= 0) return;
  addPlayerXP(deltaXp);
  notifyXpGained(label, deltaXp, color);
}

export function initCallouts() {
  resetCalloutMatchState();
}

export function clearPendingCallouts() {
  calloutState.pendingQueue.length = 0;
  calloutState.releaseCooldownMs = 0;
}

export function resetCalloutMatchState() {
  calloutState.bubbles = [];
  calloutState.pendingQueue = [];
  calloutState.releaseCooldownMs = 0;
  calloutState.lastReleaseAtMs = 0;
  calloutState.multiKillCount = 0;
  calloutState.lastKillAtMs = 0;
  calloutState.lastMultiKillBubbleId = null;
  calloutState.lastMultiKillSpawnAtMs = 0;
  calloutState.revengeTarget = null;
  calloutState.bulletKills.clear();
  calloutState.recentVictimKills.clear();
}

export function onPlayerDeathCallout(killer, opts = {}) {
  // Śmierć gracza natychmiast kasuje serię wielobójstw oraz poprzedni cel zemsty
  calloutState.multiKillCount = 0;
  calloutState.lastKillAtMs = 0;
  calloutState.lastMultiKillBubbleId = null;
  calloutState.lastMultiKillSpawnAtMs = 0;

  const killerName = (killer && typeof killer === 'object' ? killer.name : null) || opts.killerName || null;
  if (isZombieActor(killer, opts.isZombie) || isInvalidOpponent(killer, killerName, opts)) {
    calloutState.revengeTarget = null;
    return;
  }

  const refObj = (killer && typeof killer === 'object') ? killer : null;
  const kPeer = (refObj && refObj.peerId) || opts.killerPeerId || null;
  const kId = (refObj && refObj.id) || opts.killerId || null;

  if (!refObj && !kPeer && !kId && !killerName) {
    calloutState.revengeTarget = null;
    return;
  }

  calloutState.revengeTarget = {
    ref: refObj,
    peerId: kPeer,
    id: kId,
    name: killerName,
    diedAtMs: getNowMs()
  };
}

export function registerCalloutKill(killer, victim, opts = {}) {
  if (!isLocalPlayerActor(killer, opts.killerId, opts.killerIsLocal)) return;
  if (victim && victim === player) return;
  if (isZombieActor(victim, opts.isZombie)) return;

  const now = getNowMs();
  const dedupeKey = getVictimDedupeKey(victim, opts);
  if (dedupeKey) {
    for (const [k, ts] of calloutState.recentVictimKills.entries()) {
      if ((now - ts) > CALLOUT_CONFIG.DEDUPE_WINDOW_MS) {
        calloutState.recentVictimKills.delete(k);
      }
    }
    const prevTs = calloutState.recentVictimKills.get(dedupeKey);
    if (prevTs !== undefined && (now - prevTs) <= CALLOUT_CONFIG.DEDUPE_WINDOW_MS) {
      return;
    }
    calloutState.recentVictimKills.set(dedupeKey, now);
  }

  const worldX = (typeof opts.x === 'number')
    ? opts.x
    : ((victim && typeof victim.x === 'number') ? victim.x : player.x);
  const worldY = (typeof opts.y === 'number')
    ? opts.y
    : ((victim && typeof victim.y === 'number') ? victim.y - 52 : player.y - 58);

  // 1. Sprawdzenie trafień jednym pociskiem ("1 strzał = 2/3 trupy")
  let triggeredOneShot = false;
  const bulletId = opts.bulletId || (victim && victim.killerBulletId) || null;
  if (bulletId) {
    for (const [bId, entry] of calloutState.bulletKills.entries()) {
      if ((now - entry.lastTime) > CALLOUT_CONFIG.BULLET_TRACK_TTL_MS) {
        calloutState.bulletKills.delete(bId);
      }
    }

    let bEntry = calloutState.bulletKills.get(bulletId);
    if (!bEntry) {
      bEntry = {
        count: 0,
        xSum: 0,
        ySum: 0,
        bubbleId: null,
        xpAwarded: 0,
        lastTime: now
      };
      calloutState.bulletKills.set(bulletId, bEntry);
    }

    bEntry.count += 1;
    bEntry.xSum += worldX;
    bEntry.ySum += worldY;
    bEntry.lastTime = now;

    if (bEntry.count >= 2) {
      triggeredOneShot = true;
      const desc = getOneShotDescriptor(bEntry.count);
      const midX = bEntry.xSum / bEntry.count;
      const midY = bEntry.ySum / bEntry.count;
      const xpDelta = Math.max(0, desc.xp - bEntry.xpAwarded);
      bEntry.xpAwarded = desc.xp;

      const existing = findBubbleById(bEntry.bubbleId);
      const existingQueued = !existing ? findQueuedById(bEntry.bubbleId) : null;
      if (existing) {
        upgradeCalloutBubble(existing, desc, midX, midY);
        playSound('ui_callout_oneshot');
      } else if (existingQueued) {
        upgradeQueuedCallout(existingQueued, desc, midX, midY);
      } else {
        const res = enqueueCalloutBubble(desc, midX, midY, 'ui_callout_oneshot');
        if (res) bEntry.bubbleId = res.id;
      }

      if (xpDelta > 0) {
        grantCalloutXp(desc.notifyLabel, xpDelta, desc.notifyColor);
      }
    }
  }

  // 2. Wielobójstwo czasowe (okno do 2s między kolejnymi zgonami)
  if ((now - calloutState.lastKillAtMs) <= CALLOUT_CONFIG.MULTI_KILL_WINDOW_MS) {
    calloutState.multiKillCount += 1;
  } else {
    calloutState.multiKillCount = 1;
    calloutState.lastMultiKillBubbleId = null;
  }
  calloutState.lastKillAtMs = now;

  if (!triggeredOneShot && calloutState.multiKillCount >= 2) {
    const count = calloutState.multiKillCount;
    const desc = getMultiKillDescriptor(count);
    const sameBurst = (now - calloutState.lastMultiKillSpawnAtMs) <= CALLOUT_CONFIG.SAME_BURST_MERGE_MS;
    const existing = sameBurst ? findBubbleById(calloutState.lastMultiKillBubbleId) : null;
    const existingQueued = (!existing && sameBurst) ? findQueuedById(calloutState.lastMultiKillBubbleId) : null;

    let xpDelta = desc.xp;
    if (existing) {
      const prevDesc = getMultiKillDescriptor(Math.max(2, count - 1));
      xpDelta = Math.max(0, desc.xp - prevDesc.xp);
      const avgX = (existing.worldX + worldX) * 0.5;
      const avgY = (existing.worldY + worldY) * 0.5;
      upgradeCalloutBubble(existing, desc, avgX, avgY);
      playSound('ui_callout_multikill');
    } else if (existingQueued) {
      const prevDesc = getMultiKillDescriptor(Math.max(2, count - 1));
      xpDelta = Math.max(0, desc.xp - prevDesc.xp);
      const avgX = (existingQueued.worldX + worldX) * 0.5;
      const avgY = (existingQueued.worldY + worldY) * 0.5;
      upgradeQueuedCallout(existingQueued, desc, avgX, avgY);
    } else {
      const res = enqueueCalloutBubble(desc, worldX, worldY, 'ui_callout_multikill');
      if (res) {
        calloutState.lastMultiKillBubbleId = res.id;
        calloutState.lastMultiKillSpawnAtMs = now;
      }
    }

    if (xpDelta > 0) {
      grantCalloutXp(desc.notifyLabel, xpDelta, desc.notifyColor);
    }
  }

  // 3. Zemsta (ważna wyłącznie przed kolejną śmiercią lokalnego gracza)
  if (calloutState.revengeTarget && matchesRevengeTarget(victim, opts, calloutState.revengeTarget)) {
    const revName = calloutState.revengeTarget.name || (victim && victim.name) || opts.victimName || '';
    calloutState.revengeTarget = null;
    const revDesc = getRevengeDescriptor(revName);
    enqueueCalloutBubble(revDesc, worldX, worldY, 'ui_callout_revenge');
    grantCalloutXp(revDesc.notifyLabel, revDesc.xp, revDesc.notifyColor);
  }

  // 4. Śmiertelny strzał w głowę ("HEADSHOT" - wyświetla się niezależnie od tego czy głowa odpadła)
  const isHeadshotKill = Boolean(opts.isHeadshot || (victim && victim.killedByHeadshot));
  if (isHeadshotKill) {
    const hsDesc = getHeadshotDescriptor();
    enqueueCalloutBubble(hsDesc, worldX, worldY, 'ui_callout_headshot');
    grantCalloutXp(hsDesc.notifyLabel, hsDesc.xp, hsDesc.notifyColor);
  }
}

export function updateCallouts(dt = 1 / 60) {
  const step = (typeof dt === 'number' && dt > 0 && dt < 0.25) ? dt : (1 / 60);
  const stepMs = step * 1000;

  if (calloutState.releaseCooldownMs > 0) {
    calloutState.releaseCooldownMs = calloutState.releaseCooldownMs - stepMs;
    if (calloutState.releaseCooldownMs <= 0.001) {
      calloutState.releaseCooldownMs = 0;
    }
  }

  for (let i = calloutState.bubbles.length - 1; i >= 0; i--) {
    const b = calloutState.bubbles[i];
    b.age += step;
    b.popAge += step;
    if (b.age >= b.lifetime) {
      calloutState.bubbles.splice(i, 1);
    }
  }

  // Wypuść kolejny dymek z kolejki po upływie odstępu 800ms
  if (calloutState.pendingQueue.length > 0 && calloutState.releaseCooldownMs <= 0) {
    const next = calloutState.pendingQueue.shift();
    if (next && next.descriptor) {
      spawnCalloutBubble(next.descriptor, next.worldX, next.worldY, next.id);
      calloutState.releaseCooldownMs = CALLOUT_CONFIG.MIN_CALLOUT_INTERVAL_MS;
      calloutState.lastReleaseAtMs = getNowMs();
      if (next.soundId) playSound(next.soundId);
    }
  }
}
