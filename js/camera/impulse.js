// =========================================================================
// CAMERA/IMPULSE.JS - KIERUNKOWY CAMERA KICK, ROLL, PUNCH-ZOOM I TRAUMA SHAKE
// Czysty modul ES bez cyklicznych importow (stan wylacznie w obiekcie stanu).
// Wszystkie impulsy sa nakladane wylacznie wizualnie w macierzy renderu,
// bez modyfikacji logicznych camera.x / camera.y / camera.zoom.
// =========================================================================

export const CAMERA_IMPULSE_CONFIG = Object.freeze({
  KICK_STIFFNESS: 0.28,
  KICK_DAMPING: 0.64,
  MAX_KICK_PX: 24,
  ROLL_STIFFNESS: 0.24,
  ROLL_DAMPING: 0.68,
  MAX_ROLL_RAD: 0.026,
  ROLL_OVERSCAN_THRESHOLD: 0.0004,
  ROLL_OVERSCAN_FACTOR: 2.15,
  ZOOM_STIFFNESS: 0.22,
  ZOOM_DAMPING: 0.66,
  ZOOM_MIN: -0.025,
  ZOOM_MAX: 0.045,
  MOBILE_SCALE: 0.85,
  MAX_TRAUMA: 32,
  DEFAULT_TRAUMA_DECAY: 0.82,
  SHAKE_PHASE_STEP: 1.55,
  EXPLOSION_FULL_DIST: 220,
  EXPLOSION_ZERO_DIST: 1100,
  LANDING_MIN_IMPACT_VY: 7.8,
  POS_EPS: 0.06,
  VEL_EPS: 0.05,
  ROLL_EPS: 0.0002,
  ZOOM_EPS: 0.00025,
  TRAUMA_EPS: 0.25
});

export const cameraImpulseState = {
  kickX: 0,
  kickY: 0,
  kickVx: 0,
  kickVy: 0,
  roll: 0,
  rollVel: 0,
  zoomOffset: 0,
  zoomVel: 0,
  trauma: 0,
  traumaDecay: CAMERA_IMPULSE_CONFIG.DEFAULT_TRAUMA_DECAY,
  shakePhase: 0,
  shakeSeed: 1.37,
  shakeX: 0,
  shakeY: 0,
  rollOverscanScale: 1
};

const _transformOut = {
  kickX: 0,
  kickY: 0,
  roll: 0,
  zoomOffset: 0,
  rollOverscanScale: 1,
  hasPivotTransform: false
};

const _shakeOut = {
  active: false,
  trauma: 0,
  shakeX: 0,
  shakeY: 0
};

function clamp(v, minV, maxV) {
  return v < minV ? minV : (v > maxV ? maxV : v);
}

function getMobileScale(isMobileOverride) {
  if (typeof isMobileOverride === 'boolean') {
    return isMobileOverride ? CAMERA_IMPULSE_CONFIG.MOBILE_SCALE : 1.0;
  }
  if (typeof window !== 'undefined' && window.isTouchDevice === true) {
    return CAMERA_IMPULSE_CONFIG.MOBILE_SCALE;
  }
  return 1.0;
}

export function canTriggerCameraImpulse() {
  if (typeof window === 'undefined') return true;
  if (window.uiManager && window.uiManager.settings && window.uiManager.settings.screenShake === false) {
    return false;
  }
  if (window.GAME_STATE?.current === 'MENU' || window.gameState === 'MENU' || window.isMenuShowcase) {
    return false;
  }
  return true;
}

export function isLocalHumanEntity(entity) {
  if (!entity || entity.isBot || entity.isRemote || entity.isAiTestControlled || entity.isZombie) {
    return false;
  }
  if (typeof window !== 'undefined' && window.player) {
    return entity === window.player;
  }
  return true;
}

export function addCameraKick(dx, dy) {
  if (!canTriggerCameraImpulse()) return;
  if (!Number.isFinite(dx) && !Number.isFinite(dy)) return;
  const s = getMobileScale();
  const maxV = CAMERA_IMPULSE_CONFIG.MAX_KICK_PX * 1.1;
  cameraImpulseState.kickVx = clamp(cameraImpulseState.kickVx + (Number(dx) || 0) * s, -maxV, maxV);
  cameraImpulseState.kickVy = clamp(cameraImpulseState.kickVy + (Number(dy) || 0) * s, -maxV, maxV);
}

export function addCameraRoll(angleVel) {
  if (!canTriggerCameraImpulse() || !Number.isFinite(angleVel) || angleVel === 0) return;
  const s = getMobileScale();
  const maxV = CAMERA_IMPULSE_CONFIG.MAX_ROLL_RAD * 1.15;
  cameraImpulseState.rollVel = clamp(cameraImpulseState.rollVel + angleVel * s, -maxV, maxV);
}

export function addCameraPunchZoom(impulse) {
  if (!canTriggerCameraImpulse() || !Number.isFinite(impulse) || impulse === 0) return;
  const s = getMobileScale();
  cameraImpulseState.zoomVel = clamp(
    cameraImpulseState.zoomVel + impulse * s,
    CAMERA_IMPULSE_CONFIG.ZOOM_MIN,
    CAMERA_IMPULSE_CONFIG.ZOOM_MAX
  );
}

export function addCameraTrauma(intensity, decay = CAMERA_IMPULSE_CONFIG.DEFAULT_TRAUMA_DECAY) {
  if (!canTriggerCameraImpulse() || !Number.isFinite(intensity) || intensity <= 0) return;
  const clamped = Math.min(CAMERA_IMPULSE_CONFIG.MAX_TRAUMA, intensity);
  if (clamped >= cameraImpulseState.trauma * 0.75) {
    cameraImpulseState.shakeSeed = (cameraImpulseState.shakeSeed + 1.93 + Math.random() * 2.4) % 62.83;
  }
  cameraImpulseState.trauma = Math.min(CAMERA_IMPULSE_CONFIG.MAX_TRAUMA, Math.max(cameraImpulseState.trauma, clamped));
  if (typeof decay === 'number' && Number.isFinite(decay)) {
    cameraImpulseState.traumaDecay = clamp(decay, 0.5, 0.96);
  }
}

export function triggerWeaponCameraKick(weapon, aimAngle = 0, isCrouchingOrProne = false) {
  if (!weapon || !canTriggerCameraImpulse()) return;
  const kick = Number(weapon.kickbackDistance) || 0;
  const rise = Number(weapon.muzzleRise) || 0;
  if (kick <= 0 && rise <= 0) return;

  const crouchMult = isCrouchingOrProne ? (Number(weapon.crouchRecoilMult) || 0.45) : 1.0;
  let baseForce = (kick * 0.98 + rise * 12.0) * crouchMult;
  if (kick < 2.4 && rise < 0.1) {
    baseForce *= 0.68;
  }

  const angle = Number.isFinite(aimAngle) ? aimAngle : 0;
  const dirX = -Math.cos(angle);
  const dirY = -Math.sin(angle);
  const kickVel = clamp(baseForce, 0.9, 11.2);
  addCameraKick(dirX * kickVel, dirY * kickVel);

  const isHeavyWeapon = kick >= 4.8 || weapon.id === 'SHOTGUN' || weapon.id === 'SAWED_OFF' || weapon.id === 'SNIPER' || weapon.id === 'RPG7';
  if (isHeavyWeapon) {
    const heavyRatio = clamp((kick - 4.8) / 3.0, 0, 1);
    const zoomTarget = (0.010 + heavyRatio * 0.008) * (isCrouchingOrProne ? 0.75 : 1.0);
    addCameraPunchZoom(zoomTarget / 1.04);
    const rollSign = Math.abs(dirX) > 0.12 ? Math.sign(dirX) : (Math.random() < 0.5 ? -1 : 1);
    const rollTarget = (0.004 + heavyRatio * 0.003) * (isCrouchingOrProne ? 0.75 : 1.0);
    addCameraRoll((rollSign * rollTarget) / 1.07);
    addCameraTrauma((2.2 + heavyRatio * 2.4) * crouchMult, 0.76);
  }
}

export function triggerExplosionCameraImpulse(worldX, worldY, camCenterX, camCenterY, power = 1.0) {
  if (!canTriggerCameraImpulse()) return;
  const p = Number.isFinite(power) ? Math.max(0.1, power) : 1.0;
  const dx = (Number.isFinite(camCenterX) ? camCenterX : 0) - (Number.isFinite(worldX) ? worldX : 0);
  const dy = (Number.isFinite(camCenterY) ? camCenterY : 0) - (Number.isFinite(worldY) ? worldY : 0);
  const dist = Math.hypot(dx, dy);

  const fullDist = CAMERA_IMPULSE_CONFIG.EXPLOSION_FULL_DIST;
  const zeroDist = CAMERA_IMPULSE_CONFIG.EXPLOSION_ZERO_DIST;
  if (dist >= zeroDist) return;

  const atten = dist <= fullDist ? 1.0 : Math.max(0, 1 - (dist - fullDist) / (zeroDist - fullDist));
  const scaled = atten * p;
  if (scaled <= 0.02) return;

  const normX = dist > 1 ? dx / dist : 0;
  const normY = dist > 1 ? dy / dist : -1;
  const kickMag = clamp(scaled * 10.5, 0, 15.5);
  addCameraKick(normX * kickMag, normY * kickMag);

  const blastSide = Math.abs(dx) > 12 ? -Math.sign(dx) : (Math.random() < 0.5 ? -1 : 1);
  addCameraRoll(blastSide * clamp(scaled * 0.012, 0, 0.017));
  addCameraPunchZoom(clamp(scaled * 0.016, 0, 0.022));
  addCameraTrauma(clamp(scaled * 16.5, 0, 28), 0.80);
}

export function triggerLandingCameraThump(impactVy, vx = 0) {
  if (!canTriggerCameraImpulse()) return;
  const vy = Number.isFinite(impactVy) ? impactVy : 0;
  if (vy <= CAMERA_IMPULSE_CONFIG.LANDING_MIN_IMPACT_VY) return;

  const ratio = clamp((vy - CAMERA_IMPULSE_CONFIG.LANDING_MIN_IMPACT_VY) / 8.0, 0.25, 1.0);
  const downVel = 5.8 + ratio * 3.2;
  addCameraKick(0, downVel);

  const side = Math.abs(vx) > 0.6 ? Math.sign(vx) : 0;
  if (side !== 0) {
    addCameraRoll(side * ((0.003 + ratio * 0.0014) / 1.07));
  }
}

export function triggerMeleeImpactCameraImpulse(dirX = 1, isSpartanKick = false) {
  if (!canTriggerCameraImpulse()) return;
  const sign = dirX < 0 ? -1 : 1;
  if (isSpartanKick) {
    addCameraKick(sign * 10.5, -2.0);
    addCameraPunchZoom(0.024 / 1.04);
    addCameraRoll((sign * 0.009) / 1.07);
    addCameraTrauma(12.5, 0.74);
  } else {
    addCameraKick(sign * 4.8, -0.8);
    addCameraPunchZoom(0.009 / 1.04);
    addCameraRoll((sign * 0.0035) / 1.07);
    addCameraTrauma(4.5, 0.72);
  }
}

export function updateCameraImpulses(isMobileOverride) {
  const st = cameraImpulseState;
  const cfg = CAMERA_IMPULSE_CONFIG;

  // 1. Directional camera kick spring (2D)
  if (st.kickX !== 0 || st.kickY !== 0 || st.kickVx !== 0 || st.kickVy !== 0) {
    st.kickVx = (st.kickVx - st.kickX * cfg.KICK_STIFFNESS) * cfg.KICK_DAMPING;
    st.kickVy = (st.kickVy - st.kickY * cfg.KICK_STIFFNESS) * cfg.KICK_DAMPING;
    st.kickX = clamp(st.kickX + st.kickVx, -cfg.MAX_KICK_PX, cfg.MAX_KICK_PX);
    st.kickY = clamp(st.kickY + st.kickVy, -cfg.MAX_KICK_PX, cfg.MAX_KICK_PX);
    if (
      Math.abs(st.kickX) < cfg.POS_EPS && Math.abs(st.kickY) < cfg.POS_EPS &&
      Math.abs(st.kickVx) < cfg.VEL_EPS && Math.abs(st.kickVy) < cfg.VEL_EPS
    ) {
      st.kickX = 0;
      st.kickY = 0;
      st.kickVx = 0;
      st.kickVy = 0;
    }
  }

  // 2. Subtle camera roll spring + automatic overscan scale
  if (st.roll !== 0 || st.rollVel !== 0) {
    st.rollVel = (st.rollVel - st.roll * cfg.ROLL_STIFFNESS) * cfg.ROLL_DAMPING;
    st.roll = clamp(st.roll + st.rollVel, -cfg.MAX_ROLL_RAD, cfg.MAX_ROLL_RAD);
    if (Math.abs(st.roll) < cfg.ROLL_EPS && Math.abs(st.rollVel) < cfg.ROLL_EPS) {
      st.roll = 0;
      st.rollVel = 0;
    }
  }
  const absRoll = Math.abs(st.roll);
  st.rollOverscanScale = absRoll > cfg.ROLL_OVERSCAN_THRESHOLD
    ? 1 + absRoll * cfg.ROLL_OVERSCAN_FACTOR
    : 1;

  // 3. Micro punch-zoom spring
  if (st.zoomOffset !== 0 || st.zoomVel !== 0) {
    st.zoomVel = (st.zoomVel - st.zoomOffset * cfg.ZOOM_STIFFNESS) * cfg.ZOOM_DAMPING;
    st.zoomOffset = clamp(st.zoomOffset + st.zoomVel, cfg.ZOOM_MIN, cfg.ZOOM_MAX);
    if (Math.abs(st.zoomOffset) < cfg.ZOOM_EPS && Math.abs(st.zoomVel) < cfg.ZOOM_EPS) {
      st.zoomOffset = 0;
      st.zoomVel = 0;
    }
  }

  // 4. Organic multi-frequency trauma shake
  if (st.trauma > cfg.TRAUMA_EPS) {
    const mobileScale = getMobileScale(isMobileOverride);
    st.shakePhase += cfg.SHAKE_PHASE_STEP;
    const p = st.shakePhase;
    const s = st.shakeSeed;
    const waveX = Math.sin(p) + 0.5 * Math.sin(p * 2.37 + s);
    const waveY = Math.sin(p * 1.19 + s * 1.7) + 0.5 * Math.sin(p * 2.83 + s * 0.6);
    const traumaRatio = st.trauma / cfg.MAX_TRAUMA;
    const effAmp = st.trauma * (0.45 + 0.55 * traumaRatio) * mobileScale;
    st.shakeX = (waveX / 1.5) * effAmp;
    st.shakeY = (waveY / 1.5) * effAmp;
    st.trauma *= st.traumaDecay;
    if (st.trauma <= cfg.TRAUMA_EPS) {
      st.trauma = 0;
      st.shakeX = 0;
      st.shakeY = 0;
    }
  } else {
    st.trauma = 0;
    st.shakeX = 0;
    st.shakeY = 0;
  }

  _shakeOut.active = st.trauma > 0;
  _shakeOut.trauma = st.trauma;
  _shakeOut.shakeX = st.shakeX;
  _shakeOut.shakeY = st.shakeY;
  return _shakeOut;
}

export function getCameraImpulseTransform() {
  const st = cameraImpulseState;
  _transformOut.kickX = st.kickX;
  _transformOut.kickY = st.kickY;
  _transformOut.roll = st.roll;
  _transformOut.zoomOffset = st.zoomOffset;
  _transformOut.rollOverscanScale = st.rollOverscanScale;
  _transformOut.hasPivotTransform = (st.roll !== 0 || st.zoomOffset !== 0 || st.rollOverscanScale !== 1);
  return _transformOut;
}

export function clearCameraTrauma() {
  const st = cameraImpulseState;
  st.trauma = 0;
  st.traumaDecay = CAMERA_IMPULSE_CONFIG.DEFAULT_TRAUMA_DECAY;
  st.shakePhase = 0;
  st.shakeX = 0;
  st.shakeY = 0;
}

export function resetCameraImpulses() {
  const st = cameraImpulseState;
  st.kickX = 0;
  st.kickY = 0;
  st.kickVx = 0;
  st.kickVy = 0;
  st.roll = 0;
  st.rollVel = 0;
  st.zoomOffset = 0;
  st.zoomVel = 0;
  clearCameraTrauma();
  st.rollOverscanScale = 1;
}
