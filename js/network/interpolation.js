// =============================================================================
// NETWORK/INTERPOLATION.JS - BUFOR MIGAWKOWY I PREDYKCJA ZDALNYCH GRACZY
// Czysty modul bez zaleznosci zwrotnych (0 cycles w js/network/)
// Standard: Zero emojis, modularyzacja ES
// =============================================================================

export const INTERP_CONFIG = Object.freeze({
  MAX_SNAPSHOTS: 10,
  BASE_DELAY_MS: 70,
  MIN_DELAY_MS: 55,
  MAX_DELAY_MS: 110,
  MAX_EXTRAPOLATION_MS: 140,
  SNAP_DISTANCE_PX: 260,
  FRAME_MS: 1000 / 60,
  DEFAULT_GRAVITY: 0.38
});

function lerp(a, b, t) {
  return a + (b - a) * t;
}

function lerpOptional(a, b, t, fallback = undefined) {
  const hasA = typeof a === 'number' && !Number.isNaN(a);
  const hasB = typeof b === 'number' && !Number.isNaN(b);
  if (hasA && hasB) return lerp(a, b, t);
  if (hasB) return b;
  if (hasA) return a;
  return fallback;
}

function lerpAngle(a, b, t) {
  const hasA = typeof a === 'number' && !Number.isNaN(a);
  const hasB = typeof b === 'number' && !Number.isNaN(b);
  if (!hasA && !hasB) return 0;
  if (!hasA) return b;
  if (!hasB) return a;
  let diff = b - a;
  while (diff < -Math.PI) diff += Math.PI * 2;
  while (diff > Math.PI) diff -= Math.PI * 2;
  return a + diff * t;
}

function computeColHeight(snap) {
  if (!snap) return 70;
  if ((snap.staggerTimer || 0) > 0) return 15;
  if (snap.isProne) return snap.hitboxHeight || 26;
  return snap.h || 70;
}

function decodeRelOrRaw(raw, rel, refGroundY) {
  if (typeof rel === 'number' && !Number.isNaN(rel)) {
    return refGroundY - rel;
  }
  return (typeof raw === 'number' && !Number.isNaN(raw)) ? raw : undefined;
}

/**
 * Tworzy nowy stan bufora interpolacji migawek dla zdalnego gracza.
 */
export function createRemoteInterpolationState() {
  return {
    snapshots: [],
    lastArrivalTime: null,
    avgIntervalMs: 33.3,
    jitterMs: 0,
    interpDelayMs: INTERP_CONFIG.BASE_DELAY_MS,
    lastSeq: null,
    lastSenderTs: null
  };
}

/**
 * Zapewnia istnienie stanu bufora interpolacji na obiekcie zdalnego gracza.
 */
export function ensureRemoteInterpolationState(rp) {
  if (!rp) return null;
  if (!rp._interpState || !Array.isArray(rp._interpState.snapshots)) {
    rp._interpState = createRemoteInterpolationState();
  }
  return rp._interpState;
}

/**
 * Czysci bufor migawek zdalnego gracza (np. respawn, init_sync, teleport).
 * @param {Object} rp - Zdalny gracz
 * @param {boolean} [preserveSeq=false] - Zachowuje ostatni seq przed spoznieniami sieci przy respawnie
 */
export function resetRemoteInterpolationBuffer(rp, preserveSeq = false) {
  if (!rp) return;
  const prevSeq = (preserveSeq && rp._interpState) ? rp._interpState.lastSeq : null;
  const fresh = createRemoteInterpolationState();
  fresh.lastSeq = prevSeq;
  rp._interpState = fresh;
}

function normalizeSnapshot(raw, now) {
  const facing = (raw.facing === -1) ? -1 : 1;
  const defaultYaw = facing < 0 ? Math.PI : 0;
  const x = (typeof raw.x === 'number' && !Number.isNaN(raw.x)) ? raw.x : 0;
  const y = (typeof raw.y === 'number' && !Number.isNaN(raw.y)) ? raw.y : undefined;
  const relY = (typeof raw.relY === 'number' && !Number.isNaN(raw.relY)) ? raw.relY : undefined;

  let curGroundY = null;
  let relCurGroundY;
  if (raw.relCurrentGroundY === null || raw.currentGroundY === null || raw.onGround === false) {
    curGroundY = null;
    relCurGroundY = null;
  } else {
    relCurGroundY = (typeof raw.relCurrentGroundY === 'number' && !Number.isNaN(raw.relCurrentGroundY))
      ? raw.relCurrentGroundY
      : undefined;
    curGroundY = (typeof raw.currentGroundY === 'number' && !Number.isNaN(raw.currentGroundY))
      ? raw.currentGroundY
      : undefined;
  }

  return {
    receiptTime: now,
    seq: (typeof raw.seq === 'number' && Number.isFinite(raw.seq)) ? raw.seq : null,
    senderTs: (typeof raw.serverTs === 'number' && Number.isFinite(raw.serverTs))
      ? raw.serverTs
      : ((typeof raw.senderTs === 'number' && Number.isFinite(raw.senderTs)) ? raw.senderTs : null),
    x,
    y,
    relY,
    vx: (typeof raw.vx === 'number' && !Number.isNaN(raw.vx)) ? raw.vx : 0,
    vy: (typeof raw.vy === 'number' && !Number.isNaN(raw.vy)) ? raw.vy : 0,
    aimX: (typeof raw.aimX === 'number' && !Number.isNaN(raw.aimX)) ? raw.aimX : x + facing * 120,
    aimY: (typeof raw.aimY === 'number' && !Number.isNaN(raw.aimY)) ? raw.aimY : undefined,
    relAimY: (typeof raw.relAimY === 'number' && !Number.isNaN(raw.relAimY)) ? raw.relAimY : undefined,
    aimAngle: (typeof raw.aimAngle === 'number' && !Number.isNaN(raw.aimAngle)) ? raw.aimAngle : 0,
    yaw: (typeof raw.yaw === 'number' && !Number.isNaN(raw.yaw)) ? raw.yaw : defaultYaw,
    targetYaw: (typeof raw.targetYaw === 'number' && !Number.isNaN(raw.targetYaw)) ? raw.targetYaw : defaultYaw,
    headPitch: (typeof raw.headPitch === 'number' && !Number.isNaN(raw.headPitch)) ? raw.headPitch : 0,
    torsoTilt: (typeof raw.torsoTilt === 'number' && !Number.isNaN(raw.torsoTilt)) ? raw.torsoTilt : 0,
    shootPoseWeight: (typeof raw.shootPoseWeight === 'number' && !Number.isNaN(raw.shootPoseWeight)) ? raw.shootPoseWeight : undefined,
    holsterWeight: (typeof raw.holsterWeight === 'number' && !Number.isNaN(raw.holsterWeight)) ? raw.holsterWeight : undefined,
    stridePhase: (typeof raw.stridePhase === 'number' && !Number.isNaN(raw.stridePhase)) ? raw.stridePhase : undefined,
    facing,
    onGround: raw.onGround !== undefined ? !!raw.onGround : true,
    isJumping: !!raw.isJumping,
    isCrouching: !!raw.isCrouching,
    isProne: !!raw.isProne,
    isRunning: !!raw.isRunning,
    isAiming: !!raw.isAiming,
    isJetpacking: !!raw.isJetpacking,
    isTurboFlying: !!raw.isTurboFlying,
    turboIntensity: (typeof raw.turboIntensity === 'number' && !Number.isNaN(raw.turboIntensity)) ? raw.turboIntensity : 0,
    isKickCharging: !!raw.isKickCharging,
    kickCharge: (typeof raw.kickCharge === 'number' && !Number.isNaN(raw.kickCharge)) ? raw.kickCharge : 0,
    isHolstered: !!raw.isHolstered,
    currentWeapon: raw.currentWeapon || null,
    currentWeaponId: raw.currentWeaponId || raw.weaponId || null,
    gaitMode: raw.gaitMode || (raw.isCrouching ? 'CROUCH' : 'IDLE'),
    h: (typeof raw.h === 'number' && raw.h > 0) ? raw.h : undefined,
    hitboxHeight: (typeof raw.hitboxHeight === 'number' && raw.hitboxHeight > 0) ? raw.hitboxHeight : undefined,
    pelvisY: (typeof raw.pelvisY === 'number' && !Number.isNaN(raw.pelvisY)) ? raw.pelvisY : undefined,
    staggerTimer: (typeof raw.staggerTimer === 'number' && !Number.isNaN(raw.staggerTimer)) ? raw.staggerTimer : 0,
    staggerLanded: !!raw.staggerLanded,
    groundY: (typeof raw.groundY === 'number' && !Number.isNaN(raw.groundY)) ? raw.groundY : undefined,
    relGroundY: (typeof raw.relGroundY === 'number' && !Number.isNaN(raw.relGroundY)) ? raw.relGroundY : undefined,
    currentGroundY: curGroundY,
    relCurrentGroundY: relCurGroundY
  };
}

function measureSnapshotDistance(prev, next) {
  if (!prev || !next) return 0;
  const dx = next.x - prev.x;
  let dy = 0;
  if (typeof prev.relY === 'number' && typeof next.relY === 'number') {
    dy = prev.relY - next.relY;
  } else if (typeof prev.y === 'number' && typeof next.y === 'number') {
    dy = next.y - prev.y;
  }
  return Math.hypot(dx, dy);
}

/**
 * Dodaje nowa migawke p_state do bufora z walidacja sekwencji, detekcja skokow i adaptacja jittera.
 */
export function pushRemoteSnapshot(rp, snapData, options = {}) {
  const st = ensureRemoteInterpolationState(rp);
  if (!st || !snapData) return { accepted: false, snapped: false, snapshot: null };

  const now = (typeof options.now === 'number' && Number.isFinite(options.now)) ? options.now : Date.now();
  const snap = normalizeSnapshot(snapData, now);

  // Odrzucanie spoznionych pakietow (out-of-order)
  if (snap.seq !== null) {
    if (st.lastSeq !== null && snap.seq <= st.lastSeq && (st.lastSeq - snap.seq) < 300) {
      return { accepted: false, snapped: false, snapshot: null };
    }
    st.lastSeq = snap.seq;
  } else if (snap.senderTs !== null) {
    if (st.lastSenderTs !== null && snap.senderTs < st.lastSenderTs) {
      return { accepted: false, snapped: false, snapshot: null };
    }
    st.lastSenderTs = snap.senderTs;
  }

  const snaps = st.snapshots;
  const prevSnap = snaps.length > 0 ? snaps[snaps.length - 1] : null;
  const jumpDist = prevSnap ? measureSnapshotDistance(prevSnap, snap) : 0;
  const shouldSnap = Boolean(options.forceSnap) || snaps.length === 0 || jumpDist > INTERP_CONFIG.SNAP_DISTANCE_PX;

  if (shouldSnap) {
    st.snapshots = [snap];
    st.lastArrivalTime = now;
    st.jitterMs = 0;
    st.interpDelayMs = INTERP_CONFIG.BASE_DELAY_MS;
    return { accepted: true, snapped: true, snapshot: snap };
  }

  // Adaptacja jitter buffera w bezpiecznym przedziale [55, 110] ms
  if (typeof st.lastArrivalTime === 'number') {
    const delta = Math.max(0, now - st.lastArrivalTime);
    if (delta >= 8 && delta <= 400) {
      st.avgIntervalMs = st.avgIntervalMs * 0.8 + Math.min(100, delta) * 0.2;
      const dev = Math.abs(delta - st.avgIntervalMs);
      st.jitterMs = st.jitterMs * 0.75 + Math.min(80, dev) * 0.25;
      const targetDelay = Math.max(
        INTERP_CONFIG.MIN_DELAY_MS,
        Math.min(INTERP_CONFIG.MAX_DELAY_MS, 60 + st.jitterMs * 1.4)
      );
      st.interpDelayMs = st.interpDelayMs * 0.85 + targetDelay * 0.15;
    }
  }
  st.lastArrivalTime = now;

  // Uporzadkowane wstawienie po czasie odbioru z zachowaniem limitu MAX_SNAPSHOTS
  if (snap.receiptTime < prevSnap.receiptTime) {
    snap.receiptTime = prevSnap.receiptTime;
  }
  snaps.push(snap);
  while (snaps.length > INTERP_CONFIG.MAX_SNAPSHOTS) {
    snaps.shift();
  }

  return { accepted: true, snapped: false, snapshot: snap };
}

function decodeSnapshotAt(snap, refGroundY, mode = 'hold') {
  const y = decodeRelOrRaw(snap.y, snap.relY, refGroundY);
  const groundY = decodeRelOrRaw(snap.groundY, snap.relGroundY, refGroundY);
  const aimY = decodeRelOrRaw(snap.aimY, snap.relAimY, refGroundY);
  const colH = computeColHeight(snap);

  let currentGroundY = null;
  if (snap.onGround && !snap.isJumping) {
    if (snap.relCurrentGroundY !== null && snap.currentGroundY !== null) {
      const decodedCur = decodeRelOrRaw(snap.currentGroundY, snap.relCurrentGroundY, refGroundY);
      currentGroundY = (typeof decodedCur === 'number')
        ? decodedCur
        : (typeof y === 'number' ? y + colH : null);
    }
  }

  return {
    mode,
    x: snap.x,
    y,
    vx: snap.vx,
    vy: snap.vy,
    aimX: snap.aimX,
    aimY,
    aimAngle: snap.aimAngle,
    yaw: snap.yaw,
    targetYaw: snap.targetYaw,
    headPitch: snap.headPitch,
    torsoTilt: snap.torsoTilt,
    shootPoseWeight: snap.shootPoseWeight,
    holsterWeight: snap.holsterWeight,
    stridePhase: snap.stridePhase,
    facing: snap.facing,
    onGround: snap.onGround,
    isJumping: snap.isJumping,
    isCrouching: snap.isCrouching,
    isProne: snap.isProne,
    isRunning: snap.isRunning,
    isAiming: snap.isAiming,
    isJetpacking: snap.isJetpacking,
    isKickCharging: snap.isKickCharging,
    kickCharge: snap.kickCharge,
    isHolstered: snap.isHolstered,
    currentWeapon: snap.currentWeapon,
    currentWeaponId: snap.currentWeaponId,
    gaitMode: snap.gaitMode,
    h: snap.h,
    hitboxHeight: snap.hitboxHeight,
    pelvisY: snap.pelvisY,
    staggerTimer: snap.staggerTimer,
    staggerLanded: snap.staggerLanded,
    groundY,
    currentGroundY
  };
}

function interpolatePair(s0, s1, alpha, refGroundY) {
  const targetSnap = (alpha >= 0.5) ? s1 : s0;

  let relY;
  let y;
  if (typeof s0.relY === 'number' && typeof s1.relY === 'number') {
    relY = lerp(s0.relY, s1.relY, alpha);
    y = refGroundY - relY;
  } else {
    y = lerpOptional(
      decodeRelOrRaw(s0.y, s0.relY, refGroundY),
      decodeRelOrRaw(s1.y, s1.relY, refGroundY),
      alpha
    );
  }

  let groundY;
  if (typeof s0.relGroundY === 'number' && typeof s1.relGroundY === 'number') {
    groundY = refGroundY - lerp(s0.relGroundY, s1.relGroundY, alpha);
  } else {
    groundY = lerpOptional(
      decodeRelOrRaw(s0.groundY, s0.relGroundY, refGroundY),
      decodeRelOrRaw(s1.groundY, s1.relGroundY, refGroundY),
      alpha
    );
  }

  let aimY;
  if (typeof s0.relAimY === 'number' && typeof s1.relAimY === 'number') {
    aimY = refGroundY - lerp(s0.relAimY, s1.relAimY, alpha);
  } else {
    aimY = lerpOptional(
      decodeRelOrRaw(s0.aimY, s0.relAimY, refGroundY),
      decodeRelOrRaw(s1.aimY, s1.relAimY, refGroundY),
      alpha
    );
  }

  const colH = computeColHeight(targetSnap);
  let currentGroundY = null;
  if (targetSnap.onGround && !targetSnap.isJumping) {
    if (typeof s0.relCurrentGroundY === 'number' && typeof s1.relCurrentGroundY === 'number') {
      currentGroundY = refGroundY - lerp(s0.relCurrentGroundY, s1.relCurrentGroundY, alpha);
    } else if (targetSnap.relCurrentGroundY !== null && targetSnap.currentGroundY !== null) {
      const decTargetGround = decodeRelOrRaw(targetSnap.currentGroundY, targetSnap.relCurrentGroundY, refGroundY);
      currentGroundY = (typeof decTargetGround === 'number')
        ? decTargetGround
        : (typeof y === 'number' ? y + colH : null);
    } else if (typeof y === 'number') {
      currentGroundY = y + colH;
    }
  }

  return {
    mode: 'interpolated',
    x: lerp(s0.x, s1.x, alpha),
    y,
    vx: lerp(s0.vx, s1.vx, alpha),
    vy: lerp(s0.vy, s1.vy, alpha),
    aimX: lerp(s0.aimX, s1.aimX, alpha),
    aimY,
    aimAngle: lerpAngle(s0.aimAngle, s1.aimAngle, alpha),
    yaw: lerpAngle(s0.yaw, s1.yaw, alpha),
    targetYaw: targetSnap.targetYaw,
    headPitch: lerp(s0.headPitch, s1.headPitch, alpha),
    torsoTilt: lerp(s0.torsoTilt, s1.torsoTilt, alpha),
    shootPoseWeight: lerpOptional(s0.shootPoseWeight, s1.shootPoseWeight, alpha),
    holsterWeight: lerpOptional(s0.holsterWeight, s1.holsterWeight, alpha),
    stridePhase: lerpOptional(s0.stridePhase, s1.stridePhase, alpha),
    facing: targetSnap.facing,
    onGround: targetSnap.onGround,
    isJumping: targetSnap.isJumping,
    isCrouching: targetSnap.isCrouching,
    isProne: targetSnap.isProne,
    isRunning: targetSnap.isRunning,
    isAiming: targetSnap.isAiming,
    isJetpacking: targetSnap.isJetpacking,
    isKickCharging: targetSnap.isKickCharging,
    kickCharge: targetSnap.kickCharge,
    isHolstered: targetSnap.isHolstered,
    currentWeapon: targetSnap.currentWeapon,
    currentWeaponId: targetSnap.currentWeaponId,
    gaitMode: targetSnap.gaitMode,
    h: targetSnap.h,
    hitboxHeight: targetSnap.hitboxHeight,
    pelvisY: targetSnap.pelvisY,
    staggerTimer: targetSnap.staggerTimer,
    staggerLanded: targetSnap.staggerLanded,
    groundY,
    currentGroundY
  };
}

function extrapolateFromLatest(latest, rawExtrapMs, refGroundY, options) {
  const clampedMs = Math.max(0, Math.min(rawExtrapMs, INTERP_CONFIG.MAX_EXTRAPOLATION_MS));
  const limitReached = rawExtrapMs > INTERP_CONFIG.MAX_EXTRAPOLATION_MS;
  const dtFrames = clampedMs / INTERP_CONFIG.FRAME_MS;
  const base = decodeSnapshotAt(latest, refGroundY, limitReached ? 'extrap_clamped' : 'extrapolated');
  const colH = computeColHeight(latest);
  const gravity = (typeof options.gravity === 'number' && options.gravity > 0)
    ? options.gravity
    : INTERP_CONFIG.DEFAULT_GRAVITY;

  // Tlumienie poziome (zachowuje kierunek, hamuje przed odlotem przez sciany)
  const damp = latest.onGround ? 0.92 : 0.97;
  const factor = (1 - Math.pow(damp, dtFrames)) / (-Math.log(damp));
  const predX = latest.x + (latest.vx || 0) * factor;
  const decVx = (latest.vx || 0) * Math.pow(damp, dtFrames);

  let predY = base.y;
  let predVy = latest.vy || 0;
  let predOnGround = base.onGround;
  let predCurGround = base.currentGroundY;

  if (!latest.onGround && typeof base.y === 'number') {
    const rawVy = latest.vy || 0;
    predY = base.y + rawVy * dtFrames + 0.5 * gravity * dtFrames * dtFrames;
    predVy = Math.min(16, rawVy + gravity * dtFrames);

    // Przyciecie do podloza/platformy ponizej przewidywanego punktu (bez zapadania pod ziemie)
    const fallbackFloor = (typeof options.physicsGroundY === 'number' && !Number.isNaN(options.physicsGroundY) && options.physicsGroundY > 0)
      ? options.physicsGroundY
      : refGroundY;
    const resolvedFloor = (typeof options.resolveFloorY === 'function')
      ? options.resolveFloorY(predX, base.y + colH, fallbackFloor)
      : fallbackFloor;
    if (typeof resolvedFloor === 'number' && !Number.isNaN(resolvedFloor) && (predY + colH) >= resolvedFloor) {
      predY = resolvedFloor - colH;
      predVy = 0;
      predOnGround = true;
      predCurGround = resolvedFloor;
    }
  }

  return {
    ...base,
    x: predX,
    y: predY,
    vx: limitReached ? 0 : decVx,
    vy: limitReached ? 0 : predVy,
    isRunning: limitReached ? false : base.isRunning,
    onGround: predOnGround,
    currentGroundY: predCurGround
  };
}

function isSynchronousBurst(snaps, now) {
  if (snaps.length < 2) return true;
  if (now - snaps[snaps.length - 1].receiptTime > 12) return false;
  for (let i = 1; i < snaps.length; i++) {
    if (snaps[i].receiptTime - snaps[i - 1].receiptTime >= 15) {
      return false;
    }
  }
  return true;
}

/**
 * Probkuje bufor migawek w czasie renderTime = now - interpDelayMs
 * (interpolacja miedzy migawkami lub ograniczona ekstrapolacja do 140 ms).
 */
export function sampleRemoteSnapshotState(rp, options = {}) {
  const st = rp?._interpState;
  if (!st || !Array.isArray(st.snapshots) || st.snapshots.length === 0) {
    return null;
  }

  const now = (typeof options.now === 'number' && Number.isFinite(options.now)) ? options.now : Date.now();
  const refGroundY = (typeof options.refGroundY === 'number' && !Number.isNaN(options.refGroundY) && options.refGroundY > 0)
    ? options.refGroundY
    : 1000;
  const snaps = st.snapshots;
  const n = snaps.length;
  const oldest = snaps[0];
  const latest = snaps[n - 1];
  const renderTime = now - st.interpDelayMs;

  if (n === 1) {
    if (renderTime <= latest.receiptTime) {
      return decodeSnapshotAt(latest, refGroundY, 'hold');
    }
    return extrapolateFromLatest(latest, renderTime - latest.receiptTime, refGroundY, options);
  }

  if (renderTime < oldest.receiptTime) {
    if (isSynchronousBurst(snaps, now)) {
      return decodeSnapshotAt(latest, refGroundY, 'burst_latest');
    }
    return decodeSnapshotAt(oldest, refGroundY, 'warmup_hold');
  }

  if (renderTime <= latest.receiptTime) {
    for (let i = n - 2; i >= 0; i--) {
      const s0 = snaps[i];
      const s1 = snaps[i + 1];
      if (s0.receiptTime <= renderTime && renderTime <= s1.receiptTime) {
        const span = s1.receiptTime - s0.receiptTime;
        const alpha = (span > 0.001) ? Math.max(0, Math.min(1, (renderTime - s0.receiptTime) / span)) : 1;
        return interpolatePair(s0, s1, alpha, refGroundY);
      }
    }
    return decodeSnapshotAt(latest, refGroundY, 'hold');
  }

  return extrapolateFromLatest(latest, renderTime - latest.receiptTime, refGroundY, options);
}

/**
 * Aplikuje zinterpolowany lub ekstrapolowany stan migawki na obiekt zdalnego gracza.
 */
export function applyRemoteSampleToPlayer(rp, sample, weaponsRegistry = null) {
  if (!rp || !sample) return false;

  rp.x = sample.x;
  if (typeof sample.y === 'number' && !Number.isNaN(sample.y)) {
    rp.y = sample.y;
  }
  rp.vx = sample.vx;
  rp.vy = sample.vy;
  rp.facing = sample.facing;
  rp.onGround = sample.onGround;
  rp.isJumping = sample.isJumping;
  rp.isCrouching = sample.isCrouching;
  rp.isProne = sample.isProne;
  rp.isRunning = sample.isRunning;
  rp.isAiming = sample.isAiming;
  rp.isJetpacking = sample.isJetpacking;
  rp.isTurboFlying = !!sample.isTurboFlying;
  rp.turboIntensity = (typeof sample.turboIntensity === 'number' && !Number.isNaN(sample.turboIntensity)) ? sample.turboIntensity : 0;
  rp.isKickCharging = sample.isKickCharging;
  rp.kickCharge = sample.kickCharge;
  rp.isHolstered = sample.isHolstered;
  rp.gaitMode = sample.gaitMode;
  rp.staggerTimer = sample.staggerTimer;
  rp.staggerLanded = sample.staggerLanded;

  if (typeof sample.h === 'number') rp.h = sample.h;
  if (typeof sample.hitboxHeight === 'number') rp.hitboxHeight = sample.hitboxHeight;
  if (typeof sample.pelvisY === 'number') rp.pelvisY = sample.pelvisY;
  if (typeof sample.groundY === 'number') rp.groundY = sample.groundY;
  rp.currentGroundY = sample.currentGroundY;
  rp.targetGroundY = sample.currentGroundY;
  rp.targetX = sample.x;
  if (typeof sample.y === 'number') rp.targetY = sample.y;

  if (typeof sample.aimX === 'number') rp.aimX = sample.aimX;
  if (typeof sample.aimY === 'number') rp.aimY = sample.aimY;
  if (!(rp.shootPoseTimer > 0)) {
    rp.aimAngle = sample.aimAngle;
  }
  if (typeof sample.targetYaw === 'number') rp.targetYaw = sample.targetYaw;
  if (typeof sample.yaw === 'number') rp.yaw = sample.yaw;
  if (typeof sample.headPitch === 'number') rp.headPitch = sample.headPitch;
  if (typeof sample.torsoTilt === 'number') rp.torsoTilt = sample.torsoTilt;
  if (typeof sample.shootPoseWeight === 'number' && !(rp.shootPoseTimer > 0)) {
    rp.shootPoseWeight = sample.shootPoseWeight;
  }
  if (typeof sample.holsterWeight === 'number') rp.holsterWeight = sample.holsterWeight;
  if (typeof sample.stridePhase === 'number') rp.stridePhase = sample.stridePhase;

  if (sample.currentWeapon) {
    rp.currentWeapon = sample.currentWeapon;
  } else if (sample.currentWeaponId && weaponsRegistry && weaponsRegistry[sample.currentWeaponId]) {
    rp.currentWeapon = weaponsRegistry[sample.currentWeaponId];
  }

  return true;
}
