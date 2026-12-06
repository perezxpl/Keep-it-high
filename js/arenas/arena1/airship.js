// =========================================================================
// ARENAS/ARENA1/AIRSHIP.JS - STATEK SZTURMOWY VTOL 2.5D W TLE GOR ALLELUJA
// Etap 3: Wylacznie lot patrolowy w glebi (ZERO kolizji, ZERO strzelania)
// ZERO clip/pattern/gradient/shadowBlur/filter/gCO na #game, saveDelta === 0
// =========================================================================

import { ARENA_1_CONFIG } from './layout.js';

const VTOL_HULL_URL = 'assets/arena1_vtol_hull.webp';
const HULL_BASE_W = 620;
const HULL_ASPECT = 294 / 768;

// Ciezka kinematyka lotu gunshipa (twarde limity predkosci i przyspieszen, zero efektu ping-ponga)
export const ARENA_1_AIRSHIP_PHYSICS = {
  GUNSHIP_SUPPORT: {
    maxVx: 195,
    maxVy: 105,
    maxAccelX: 230,
    maxAccelY: 145,
    maxVDepth: 0.36,
    maxAccelDepth: 0.65
  },
  STRIKE_RUN: {
    maxVx: 470,
    maxVy: 105,
    maxAccelX: 380,
    maxAccelY: 150,
    maxVDepth: 0.42,
    maxAccelDepth: 0.75
  },
  maxRollRad: 0.14,
  rollLerpRate: 1.9,
  maxRollRate: 0.28,
  cullPadPx: 150
};

// Znormalizowane kotwice (u, v) w [0..1] skalibrowane 1:1 na assets/arena1_vtol_hull.webp
export const ARENA_1_AIRSHIP_ANCHORS = {
  rotors: [
    { name: 'rotor_L', u: 0.1914, v: 0.218, wFrac: 0.242, hFrac: 0.132, phaseOffset: 0.0 },
    { name: 'rotor_R', u: 0.8086, v: 0.220, wFrac: 0.242, hFrac: 0.132, phaseOffset: 1.85 }
  ],
  navLights: [
    { name: 'nav_L_red', u: 0.018, v: 0.238, kind: 'red' },
    { name: 'nav_R_green', u: 0.982, v: 0.244, kind: 'green' }
  ],
  strobes: [
    { name: 'strobe_dorsal_L', u: 0.453, v: 0.148, delay: 0.0 },
    { name: 'strobe_dorsal_R', u: 0.540, v: 0.149, delay: 0.11 },
    { name: 'strobe_ventral', u: 0.500, v: 0.946, delay: 0.55 }
  ],
  thrusters: [
    { name: 'thruster_L', u: 0.376, v: 0.778 },
    { name: 'thruster_R', u: 0.622, v: 0.776 }
  ],
  cannon: { name: 'cannon_nose', u: 0.500, v: 0.865 },
  rocketPods: [
    { name: 'pod_L', u: 0.285, v: 0.555 },
    { name: 'pod_R', u: 0.715, v: 0.555 }
  ]
};

// Malownicze korytarze powietrzne ZA 9 bryłami gor, ponad chmurami (X: 350..3650, Y: 320..2900)
const AIRSHIP_CORRIDORS = [
  {
    name: 'UPPER_CENTRAL_VALLEY',
    entry: { x: 1850, y: 740, depth: 0.24 },
    hover: [
      { x: 2040, y: 1080, depth: 0.84 },
      { x: 2230, y: 1120, depth: 0.88 },
      { x: 1900, y: 1030, depth: 0.81 }
    ],
    depart: { x: 1580, y: 840, depth: 0.20 }
  },
  {
    name: 'EAST_WATERFALL_GORGE',
    entry: { x: 3180, y: 1160, depth: 0.24 },
    hover: [
      { x: 3340, y: 1240, depth: 0.86 },
      { x: 3480, y: 1300, depth: 0.82 },
      { x: 3220, y: 1190, depth: 0.88 }
    ],
    depart: { x: 2880, y: 1420, depth: 0.22 }
  },
  {
    name: 'CENTRAL_CANYON_VISTA',
    entry: { x: 2140, y: 1860, depth: 0.25 },
    hover: [
      { x: 1890, y: 1960, depth: 0.90 },
      { x: 1680, y: 1920, depth: 0.85 },
      { x: 2080, y: 2040, depth: 0.82 }
    ],
    depart: { x: 2380, y: 2180, depth: 0.21 }
  },
  {
    name: 'LOWER_CHASM_SWEEP',
    entry: { x: 2340, y: 2560, depth: 0.24 },
    hover: [
      { x: 2050, y: 2630, depth: 0.87 },
      { x: 1790, y: 2540, depth: 0.83 },
      { x: 2240, y: 2690, depth: 0.79 }
    ],
    depart: { x: 1620, y: 2240, depth: 0.22 }
  },
  {
    name: 'WEST_NORTH_CORRIDOR',
    entry: { x: 1020, y: 1360, depth: 0.24 },
    hover: [
      { x: 960, y: 1280, depth: 0.85 },
      { x: 1220, y: 1240, depth: 0.89 },
      { x: 840, y: 1340, depth: 0.78 }
    ],
    depart: { x: 1480, y: 980, depth: 0.20 }
  }
];

let _hullImg = null;
let _assetInit = false;
let _fogSilhouetteCanvas = null;
let _rotorDiscCanvas = null;
let _haloWhiteCanvas = null;
let _haloRedCanvas = null;
let _haloGreenCanvas = null;
let _haloAmberCanvas = null;

function clamp(val, minVal, maxVal) {
  return val < minVal ? minVal : (val > maxVal ? maxVal : val);
}

function isHullReady(img) {
  return !!(img && img.complete && img.naturalWidth > 0 && img.naturalHeight > 0);
}

function nextDeterministicUnit(state) {
  let x = (state.prngState | 0) || 0x5A17C301;
  x ^= x << 13;
  x ^= x >>> 17;
  x ^= x << 5;
  state.prngState = x >>> 0;
  return (state.prngState & 0xfffffff) / 0x10000000;
}

function createHaloSprite(innerRgba, midRgba, outerRgba) {
  if (typeof document === 'undefined') return null;
  const size = 64;
  const off = document.createElement('canvas');
  off.width = size;
  off.height = size;
  const octx = off.getContext('2d');
  if (!octx) return null;
  const r = size * 0.5;
  const grad = octx.createRadialGradient(r, r, 0, r, r, r);
  grad.addColorStop(0.00, innerRgba);
  grad.addColorStop(0.32, midRgba);
  grad.addColorStop(0.70, outerRgba);
  grad.addColorStop(1.00, 'rgba(0, 0, 0, 0)');
  octx.fillStyle = grad;
  octx.fillRect(0, 0, size, size);
  return off;
}

function createRotorDiscSprite() {
  if (typeof document === 'undefined') return null;
  const size = 96;
  const off = document.createElement('canvas');
  off.width = size;
  off.height = size;
  const octx = off.getContext('2d');
  if (!octx) return null;
  const r = size * 0.5;
  const grad = octx.createRadialGradient(r, r, 4, r, r, r);
  grad.addColorStop(0.00, 'rgba(220, 242, 245, 0.16)');
  grad.addColorStop(0.52, 'rgba(195, 228, 232, 0.24)');
  grad.addColorStop(0.86, 'rgba(232, 249, 252, 0.42)');
  grad.addColorStop(0.96, 'rgba(205, 238, 242, 0.18)');
  grad.addColorStop(1.00, 'rgba(205, 238, 242, 0.0)');
  octx.fillStyle = grad;
  octx.fillRect(0, 0, size, size);
  return off;
}

function bakeFogSilhouetteCanvas() {
  if (_fogSilhouetteCanvas || !isHullReady(_hullImg) || typeof document === 'undefined') return _fogSilhouetteCanvas;
  const iw = _hullImg.naturalWidth;
  const ih = _hullImg.naturalHeight;
  const maxDim = 512;
  const scale = Math.min(1, maxDim / Math.max(iw, ih));
  const tw = Math.max(1, Math.round(iw * scale));
  const th = Math.max(1, Math.round(ih * scale));
  const off = document.createElement('canvas');
  off.width = tw;
  off.height = th;
  const octx = off.getContext('2d');
  if (!octx) return null;

  octx.drawImage(_hullImg, 0, 0, iw, ih, 0, 0, tw, th);
  octx.globalCompositeOperation = 'source-atop';
  octx.fillStyle = '#6dbbb2';
  octx.fillRect(0, 0, tw, th);
  octx.globalCompositeOperation = 'source-over';

  _fogSilhouetteCanvas = off;
  return _fogSilhouetteCanvas;
}

function ensureHullImage() {
  if (_assetInit || typeof Image === 'undefined') return;
  _assetInit = true;
  const img = new Image();
  img.onload = () => {
    if (isHullReady(img)) {
      bakeFogSilhouetteCanvas();
    }
  };
  img.onerror = () => {};
  img.src = VTOL_HULL_URL;
  _hullImg = img;
}

export function prepareArena1AirshipBuffers() {
  ensureHullImage();
  if (typeof document === 'undefined') return;
  if (!_rotorDiscCanvas) _rotorDiscCanvas = createRotorDiscSprite();
  if (!_haloWhiteCanvas) _haloWhiteCanvas = createHaloSprite('rgba(255,255,255,1)', 'rgba(224,248,255,0.68)', 'rgba(186,230,253,0.16)');
  if (!_haloRedCanvas) _haloRedCanvas = createHaloSprite('rgba(255,220,220,1)', 'rgba(248,74,74,0.72)', 'rgba(220,38,38,0.18)');
  if (!_haloGreenCanvas) _haloGreenCanvas = createHaloSprite('rgba(225,255,235,1)', 'rgba(52,235,138,0.72)', 'rgba(16,185,129,0.18)');
  if (!_haloAmberCanvas) _haloAmberCanvas = createHaloSprite('rgba(255,244,214,0.9)', 'rgba(251,191,105,0.52)', 'rgba(180,145,95,0.12)');
  if (isHullReady(_hullImg) && !_fogSilhouetteCanvas) {
    bakeFogSilhouetteCanvas();
  }
}

if (typeof window !== 'undefined') {
  ensureHullImage();
}

export const arena1AirshipState = {
  phase: 'APPROACH',
  x: 1850,
  y: 740,
  vx: 0,
  vy: 0,
  depth: 0.24,
  vDepth: 0,
  startX: 1850,
  startY: 740,
  startDepth: 0.24,
  targetX: 2040,
  targetY: 1080,
  targetDepth: 0.84,
  rollAngle: 0,
  bobY: 0,
  rotorPhase: 0,
  phaseTimer: 0,
  phaseDuration: 4.2,
  routeIndex: 0,
  hoverIndex: 0,
  visible: false,
  lastScreenRect: null,
  lastDrawMetrics: null,
  combatDirective: null,
  prngState: 0x5A17C301
};

export function setAirshipCombatDirective(directive) {
  const s = arena1AirshipState;
  if (!directive || typeof directive !== 'object') {
    s.combatDirective = null;
    return null;
  }
  s.combatDirective = {
    mode: directive.mode || 'STRIKE_RUN',
    x: clamp(typeof directive.x === 'number' ? directive.x : s.x, 350, 3650),
    y: clamp(typeof directive.y === 'number' ? directive.y : s.y, 320, 2900),
    depth: clamp(typeof directive.depth === 'number' ? directive.depth : 0.42, 0.18, 0.92),
    followRate: clamp(typeof directive.followRate === 'number' ? directive.followRate : 3.4, 1.0, 8.0),
    hoverAmp: clamp(typeof directive.hoverAmp === 'number' ? directive.hoverAmp : 7.5, 0, 14)
  };
  s.phase = s.combatDirective.mode;
  return s.combatDirective;
}

export function clearAirshipCombatDirective() {
  const s = arena1AirshipState;
  if (!s.combatDirective && s.phase !== 'STRIKE_RUN' && s.phase !== 'GUNSHIP_SUPPORT') return;
  s.combatDirective = null;
  const corridor = AIRSHIP_CORRIDORS[s.routeIndex % AIRSHIP_CORRIDORS.length];
  if (s.depth > 0.65) {
    startPhaseTransition('DEPART', corridor.depart.x, corridor.depart.y, corridor.depart.depth, 3.8);
  } else {
    const deepDepth = 0.24 + nextDeterministicUnit(s) * 0.12;
    startPhaseTransition('PATROL_DEEP', corridor.entry.x, corridor.entry.y, deepDepth, 4.4);
  }
}

export function getAirshipAnchorScreenPos(anchor, metrics = arena1AirshipState.lastDrawMetrics) {
  if (!anchor || !metrics) return null;
  const lx = (anchor.u - 0.5) * metrics.drawW;
  const ly = (anchor.v - 0.5) * metrics.drawH;
  const cosR = Math.cos(metrics.rollAngle || 0);
  const sinR = Math.sin(metrics.rollAngle || 0);
  return {
    x: metrics.screenX + (lx * cosR - ly * sinR),
    y: metrics.screenY + (lx * sinR + ly * cosR),
    drawW: metrics.drawW,
    drawH: metrics.drawH
  };
}

export function getAirshipAnchorWorldPos(anchor, camera = null) {
  const s = arena1AirshipState;
  const u = anchor ? anchor.u : 0.5;
  const v = anchor ? anchor.v : 0.5;
  const m = s.lastDrawMetrics;
  if (m && m.zoom > 0) {
    const sp = getAirshipAnchorScreenPos({ u, v }, m);
    if (sp) {
      return {
        x: m.camX + sp.x / m.zoom,
        y: m.camY + sp.y / m.zoom
      };
    }
  }
  if (camera && typeof camera === 'object' && (camera.zoom || 1) > 0) {
    const zoom = camera.zoom || 1;
    const camX = camera.x || 0;
    const camY = camera.y || 0;
    const viewW = (typeof camera.viewWidth === 'number' && camera.viewWidth > 0) ? camera.viewWidth : 1920 / zoom;
    const viewH = (typeof camera.viewHeight === 'number' && camera.viewHeight > 0) ? camera.viewHeight : 1080 / zoom;
    const W = viewW * zoom;
    const H = viewH * zoom;
    const worldW = ARENA_1_CONFIG.width || 4000;
    const worldH = ARENA_1_CONFIG.height || 4000;
    const camCenterX = camX + viewW * 0.5;
    const camCenterY = camY + viewH * 0.5;
    const parallax = 0.42 + 0.58 * s.depth;
    const effCamCenterX = worldW * 0.5 + (camCenterX - worldW * 0.5) * parallax;
    const effCamCenterY = worldH * 0.5 + (camCenterY - worldH * 0.5) * parallax;
    const screenX = W * 0.5 + (s.x - effCamCenterX) * zoom;
    const screenY = H * 0.5 + (s.y + s.bobY - effCamCenterY) * zoom;
    const depthT = clamp((s.depth - 0.18) / (0.92 - 0.18), 0, 1);
    const scale = (0.24 + 0.54 * depthT) * zoom;
    const hullAspect = isHullReady(_hullImg) ? (_hullImg.naturalHeight / _hullImg.naturalWidth) : HULL_ASPECT;
    const drawW = HULL_BASE_W * scale;
    const drawH = drawW * hullAspect;
    const sp = getAirshipAnchorScreenPos({ u, v }, { screenX, screenY, drawW, drawH, rollAngle: s.rollAngle });
    if (sp) {
      return {
        x: camX + sp.x / zoom,
        y: camY + sp.y / zoom
      };
    }
  }
  const depthT = clamp((s.depth - 0.18) / (0.92 - 0.18), 0, 1);
  const baseScale = 0.24 + 0.54 * depthT;
  const drawW = HULL_BASE_W * baseScale;
  const drawH = drawW * HULL_ASPECT;
  const lx = (u - 0.5) * drawW;
  const ly = (v - 0.5) * drawH;
  const cosR = Math.cos(s.rollAngle || 0);
  const sinR = Math.sin(s.rollAngle || 0);
  return {
    x: s.x + (lx * cosR - ly * sinR),
    y: s.y + s.bobY + (lx * sinR + ly * cosR)
  };
}

function startPhaseTransition(nextPhase, targetX, targetY, targetDepth, duration) {
  const s = arena1AirshipState;
  s.phase = nextPhase;
  s.startX = s.x;
  s.startY = s.y;
  s.startDepth = s.depth;
  s.targetX = clamp(targetX, 350, 3650);
  s.targetY = clamp(targetY, 320, 2900);
  s.targetDepth = clamp(targetDepth, 0.18, 0.92);
  s.phaseTimer = 0;
  s.phaseDuration = Math.max(1.2, duration);
}

export function resetArena1Airship() {
  const s = arena1AirshipState;
  const first = AIRSHIP_CORRIDORS[0];
  s.prngState = 0x5A17C301;
  s.routeIndex = 0;
  s.hoverIndex = 0;
  s.x = first.entry.x;
  s.y = first.entry.y;
  s.depth = first.entry.depth;
  s.vx = 0;
  s.vy = 0;
  s.vDepth = 0;
  s.rollAngle = 0;
  s.bobY = 0;
  s.rotorPhase = 0;
  s.visible = false;
  s.lastScreenRect = null;
  s.lastDrawMetrics = null;
  s.combatDirective = null;

  const firstHover = first.hover[0];
  startPhaseTransition('APPROACH', firstHover.x, firstHover.y, firstHover.depth, 4.2);
}

resetArena1Airship();

function advanceAirshipPhase() {
  const s = arena1AirshipState;
  const corridor = AIRSHIP_CORRIDORS[s.routeIndex % AIRSHIP_CORRIDORS.length];
  const jitter = (nextDeterministicUnit(s) - 0.5) * 44;

  if (s.phase === 'APPROACH') {
    s.hoverIndex = 1;
    const wp = corridor.hover[1 % corridor.hover.length];
    startPhaseTransition('HOVER_PATROL', wp.x + jitter, wp.y, wp.depth, 3.4);
  } else if (s.phase === 'HOVER_PATROL') {
    if (s.hoverIndex < corridor.hover.length) {
      const wp = corridor.hover[s.hoverIndex % corridor.hover.length];
      s.hoverIndex++;
      startPhaseTransition('HOVER_PATROL', wp.x + jitter, wp.y + jitter * 0.4, wp.depth, 3.6);
    } else {
      startPhaseTransition('DEPART', corridor.depart.x + jitter, corridor.depart.y, corridor.depart.depth, 4.3);
    }
  } else if (s.phase === 'DEPART') {
    const hop = nextDeterministicUnit(s) > 0.6 ? 2 : 1;
    s.routeIndex = (s.routeIndex + hop) % AIRSHIP_CORRIDORS.length;
    const nextCorridor = AIRSHIP_CORRIDORS[s.routeIndex];
    const deepDepth = 0.22 + nextDeterministicUnit(s) * 0.12;
    startPhaseTransition('PATROL_DEEP', nextCorridor.entry.x, nextCorridor.entry.y, deepDepth, 5.2);
  } else {
    s.hoverIndex = 0;
    const wp = corridor.hover[0];
    startPhaseTransition('APPROACH', wp.x + jitter * 0.5, wp.y, wp.depth, 4.4);
  }
}

function stepAxisKinematic(pos, vel, target, maxSpeed, maxAccel, dt, minPos, maxPos, eps = 1.0) {
  const err = target - pos;
  const absErr = Math.abs(err);
  // Krytycznie tlumiona krzywa hamowania bez przeregulowania (brak efektu sprezyny)
  const brakeSpeed = Math.sqrt(2 * (maxAccel * 0.72) * absErr);
  const desVel = absErr < eps ? 0 : Math.sign(err) * Math.min(maxSpeed, brakeSpeed);
  const maxDv = maxAccel * dt;
  const dv = clamp(desVel - vel, -maxDv, maxDv);
  const nextVel = clamp(vel + dv, -maxSpeed, maxSpeed);
  const nextPos = clamp(pos + nextVel * dt, minPos, maxPos);
  const clampedVel = (nextPos === minPos && nextVel < 0) || (nextPos === maxPos && nextVel > 0) ? 0 : nextVel;
  return { pos: nextPos, vel: clampedVel };
}

export function updateArena1Airship(dt, animTime = 0) {
  const safeDt = Math.min(Math.max(dt || (1 / 60), 0.001), 0.05);
  const s = arena1AirshipState;
  const prevX = s.x;
  const prevY = s.y;
  const prevD = s.depth;

  if (s.combatDirective) {
    const dir = s.combatDirective;
    s.phase = dir.mode || 'STRIKE_RUN';
    const prof = (dir.mode === 'GUNSHIP_SUPPORT')
      ? ARENA_1_AIRSHIP_PHYSICS.GUNSHIP_SUPPORT
      : ARENA_1_AIRSHIP_PHYSICS.STRIKE_RUN;

    const maxVx = typeof dir.maxVx === 'number' ? Math.min(dir.maxVx, prof.maxVx) : prof.maxVx;
    const maxVy = typeof dir.maxVy === 'number' ? Math.min(dir.maxVy, prof.maxVy) : prof.maxVy;
    const maxAx = typeof dir.maxAccelX === 'number' ? Math.min(dir.maxAccelX, prof.maxAccelX) : prof.maxAccelX;
    const maxAy = typeof dir.maxAccelY === 'number' ? Math.min(dir.maxAccelY, prof.maxAccelY) : prof.maxAccelY;

    const stepX = stepAxisKinematic(prevX, s.vx, dir.x, maxVx, maxAx, safeDt, 350, 3650, 1.0);
    const stepY = stepAxisKinematic(prevY, s.vy, dir.y, maxVy, maxAy, safeDt, 320, 2900, 1.0);
    const stepD = stepAxisKinematic(prevD, s.vDepth, dir.depth, prof.maxVDepth, prof.maxAccelDepth, safeDt, 0.18, 0.94, 0.002);

    s.x = stepX.pos;
    s.vx = stepX.vel;
    s.y = stepY.pos;
    s.vy = stepY.vel;
    s.depth = stepD.pos;
    s.vDepth = stepD.vel;
  } else {
    s.phaseTimer += safeDt;
    if (s.phaseTimer >= s.phaseDuration) {
      advanceAirshipPhase();
    }

    const rawT = clamp(s.phaseTimer / Math.max(0.1, s.phaseDuration), 0, 1);
    // Gładka krzywa S (quintic smootherstep) dla bezwładności bez szarpnięć na końcach trasy
    const smoothT = rawT * rawT * rawT * (rawT * (rawT * 6 - 15) + 10);

    const desX = s.startX + (s.targetX - s.startX) * smoothT;
    const desY = s.startY + (s.targetY - s.startY) * smoothT;
    const desD = s.startDepth + (s.targetDepth - s.startDepth) * smoothT;

    const follow = 1 - Math.exp(-safeDt * 4.2);
    s.x = clamp(prevX + (desX - prevX) * follow, 350, 3650);
    s.y = clamp(prevY + (desY - prevY) * follow, 320, 2900);
    s.depth = clamp(prevD + (desD - prevD) * follow, 0.18, 0.94);

    const instVx = (s.x - prevX) / safeDt;
    const instVy = (s.y - prevY) / safeDt;
    const instVd = (s.depth - prevD) / safeDt;
    const velBlend = 1 - Math.exp(-safeDt * 5.0);
    s.vx += (instVx - s.vx) * velBlend;
    s.vy += (instVy - s.vy) * velBlend;
    s.vDepth += (instVd - s.vDepth) * velBlend;
  }

  const hoverScale = s.combatDirective ? (s.combatDirective.hoverAmp || 5.0) : (s.phase === 'HOVER_PATROL' ? 9.5 : 5.5);
  s.bobY = Math.sin(animTime * 1.35 + 0.4) * hoverScale + Math.cos(animTime * 0.68) * 2.4;

  // Twarde wygladzanie przechylu rollAngle (max +-0.14 rad, wolny lerp <= 2.2/s i limit |dRoll/dt|)
  const maxRoll = ARENA_1_AIRSHIP_PHYSICS.maxRollRad;
  const targetRoll = clamp(s.vx / 1450, -maxRoll, maxRoll);
  const rollBlend = 1 - Math.exp(-safeDt * ARENA_1_AIRSHIP_PHYSICS.rollLerpRate);
  const maxRollDelta = ARENA_1_AIRSHIP_PHYSICS.maxRollRate * safeDt;
  const rollStep = clamp((targetRoll - s.rollAngle) * rollBlend, -maxRollDelta, maxRollDelta);
  s.rollAngle = clamp(s.rollAngle + rollStep, -maxRoll, maxRoll);

  const climbEffort = clamp(-s.vy / 260, -0.25, 0.65);
  const combatBoost = s.combatDirective ? 6 : 0;
  const spinSpeed = 24 + (1 + climbEffort) * 10 + (s.phase === 'APPROACH' ? 4 : 0) + combatBoost;
  s.rotorPhase = (s.rotorPhase + safeDt * spinSpeed) % (Math.PI * 200);
}

export function getArena1AirshipTelemetry() {
  const s = arena1AirshipState;
  return {
    phase: s.phase,
    x: Math.round(s.x),
    y: Math.round(s.y),
    depth: Number(s.depth.toFixed(2)),
    rollAngle: Number(s.rollAngle.toFixed(3)),
    visible: !!s.visible
  };
}

export function getArena1AirshipBufferStatus() {
  return {
    hullReady: isHullReady(_hullImg),
    fogWidth: _fogSilhouetteCanvas ? _fogSilhouetteCanvas.width : 0,
    fogHeight: _fogSilhouetteCanvas ? _fogSilhouetteCanvas.height : 0,
    rotorSize: _rotorDiscCanvas ? _rotorDiscCanvas.width : 0,
    haloSize: _haloWhiteCanvas ? _haloWhiteCanvas.width : 0
  };
}

function drawSpinningRotor(ctx, cx, cy, discW, discH, rotorPhase, offsetPhase, baseAlpha) {
  const pulse = 0.82 + 0.14 * Math.sin(rotorPhase * 0.45 + offsetPhase);
  if (_rotorDiscCanvas) {
    ctx.globalAlpha = baseAlpha * 0.82 * pulse;
    ctx.drawImage(_rotorDiscCanvas, cx - discW * 0.5, cy - discH * 0.5, discW, discH);
  } else {
    ctx.fillStyle = `rgba(215, 238, 242, ${(baseAlpha * 0.24).toFixed(3)})`;
    ctx.fillRect(cx - discW * 0.45, cy - 2, discW * 0.9, 4);
  }

  // 3 szybkie perspektywicznie splaszczone smugi lopat wirujace wokol piasty
  const rx = discW * 0.45;
  const ry = discH * 0.34;
  const bladeThickness = Math.max(1.4, discH * 0.11);
  for (let b = 0; b < 3; b++) {
    const theta = rotorPhase + offsetPhase + b * ((Math.PI * 2) / 3);
    const cosT = Math.cos(theta);
    const sinT = Math.sin(theta);
    const bx0 = 0;
    const bx1 = cosT * rx;
    const minX = Math.min(bx0, bx1);
    const spanW = Math.max(3, Math.abs(bx1 - bx0));
    const by = cy + sinT * ry - bladeThickness * 0.5;
    const frontFactor = 0.55 + 0.45 * sinT;
    ctx.globalAlpha = baseAlpha * clamp(0.18 + 0.26 * frontFactor, 0.1, 0.52);
    ctx.fillStyle = sinT >= 0 ? '#e6f7fa' : '#a9d5dc';
    ctx.fillRect(cx + minX, by, spanW, bladeThickness);
  }
}

export function drawArena1Airship(ctx, camera, animTime = 0) {
  if (!ctx) return;
  prepareArena1AirshipBuffers();

  const s = arena1AirshipState;
  const W = (ctx.canvas && ctx.canvas.clientWidth) ? ctx.canvas.clientWidth : (ctx.canvas?.width || 1920);
  const H = (ctx.canvas && ctx.canvas.clientHeight) ? ctx.canvas.clientHeight : (ctx.canvas?.height || 1080);
  const zoom = (camera && camera.zoom) ? camera.zoom : 1;
  const camX = camera ? (camera.x || 0) : 0;
  const camY = camera ? (camera.y || 0) : 0;
  const viewW = (camera && typeof camera.viewWidth === 'number' && camera.viewWidth > 0) ? camera.viewWidth : (W / zoom);
  const viewH = (camera && typeof camera.viewHeight === 'number' && camera.viewHeight > 0) ? camera.viewHeight : (H / zoom);

  const worldW = ARENA_1_CONFIG.width || 4000;
  const worldH = ARENA_1_CONFIG.height || 4000;
  const camCenterX = camX + viewW * 0.5;
  const camCenterY = camY + viewH * 0.5;

  // 2.5D paralaksa i skala wzgledem glebi kanionu
  const parallax = 0.42 + 0.58 * s.depth;
  const effCamCenterX = worldW * 0.5 + (camCenterX - worldW * 0.5) * parallax;
  const effCamCenterY = worldH * 0.5 + (camCenterY - worldH * 0.5) * parallax;

  const screenX = W * 0.5 + (s.x - effCamCenterX) * zoom;
  const screenY = H * 0.5 + (s.y + s.bobY - effCamCenterY) * zoom;

  const depthT = clamp((s.depth - 0.18) / (0.92 - 0.18), 0, 1);
  const scale = (0.24 + 0.54 * depthT) * zoom;
  const hullAspect = isHullReady(_hullImg) ? (_hullImg.naturalHeight / _hullImg.naturalWidth) : HULL_ASPECT;
  const drawW = HULL_BASE_W * scale;
  const drawH = drawW * hullAspect;

  // Frustum culling na finalnych wspolrzednych ekranowych (z paralaksa) przeciwko pelnemu kadrowi [0..W, 0..H]
  // Zapas >= 150 px z kazdej strony na przechył, wirniki, gondole i swiatla (zero migniec na krawedziach)
  const cullPad = ARENA_1_AIRSHIP_PHYSICS.cullPadPx;
  const halfExtW = drawW * 0.5 + cullPad;
  const halfExtH = drawH * 0.5 + cullPad;
  if (
    W <= 0 ||
    H <= 0 ||
    screenX + halfExtW < 0 ||
    screenX - halfExtW > W ||
    screenY + halfExtH < 0 ||
    screenY - halfExtH > H
  ) {
    s.visible = false;
    s.lastScreenRect = null;
    return;
  }

  s.visible = true;
  s.lastScreenRect = { x: screenX - drawW * 0.5, y: screenY - drawH * 0.5, w: drawW, h: drawH };
  s.lastDrawMetrics = {
    screenX,
    screenY,
    drawW,
    drawH,
    rollAngle: s.rollAngle,
    depth: s.depth,
    zoom,
    camX,
    camY,
    viewW,
    viewH,
    W,
    H
  };

  const fogAlpha = clamp((1 - s.depth) * 0.78, 0.04, 0.74);
  const hullAlpha = clamp(0.62 + 0.38 * depthT, 0.58, 1.0);
  const lightAtten = clamp(0.35 + 0.65 * depthT, 0.35, 1.0);
  const hullX = -drawW * 0.5;
  const hullY = -drawH * 0.5;

  ctx.save();
  try {
    ctx.translate(screenX, screenY);
    ctx.rotate(s.rollAngle);

    // 1. Delikatny zar wylotu dysz (cieple rozmycie z pre-baked sprite'a 64x64)
    if (_haloAmberCanvas) {
      const thrustPulse = 0.24 + 0.10 * Math.sin(animTime * 9.5) + clamp(-s.vy / 380, 0, 0.14);
      ctx.globalAlpha = clamp(thrustPulse * lightAtten, 0.08, 0.52);
      const tSize = Math.max(12, drawW * 0.11);
      for (let i = 0; i < ARENA_1_AIRSHIP_ANCHORS.thrusters.length; i++) {
        const th = ARENA_1_AIRSHIP_ANCHORS.thrusters[i];
        const tx = hullX + th.u * drawW;
        const ty = hullY + th.v * drawH;
        ctx.drawImage(_haloAmberCanvas, tx - tSize * 0.5, ty - tSize * 0.38, tSize, tSize * 0.9);
      }
    }

    // 2. Malarski kadlub frontowy VTOL
    ctx.globalAlpha = hullAlpha;
    if (isHullReady(_hullImg)) {
      ctx.drawImage(_hullImg, hullX, hullY, drawW, drawH);
    } else {
      ctx.fillStyle = '#4e5d52';
      ctx.fillRect(hullX + drawW * 0.22, hullY + drawH * 0.15, drawW * 0.56, drawH * 0.70);
    }

    // 3. Animowane, perspektywicznie splaszczone wirniki w pustych gondolach
    for (let i = 0; i < ARENA_1_AIRSHIP_ANCHORS.rotors.length; i++) {
      const r = ARENA_1_AIRSHIP_ANCHORS.rotors[i];
      const rx = hullX + r.u * drawW;
      const ry = hullY + r.v * drawH;
      drawSpinningRotor(ctx, rx, ry, r.wFrac * drawW, r.hFrac * drawH, s.rotorPhase, r.phaseOffset, hullAlpha);
    }

    // 4. Mgla atmosferyczna kanionu 2.5D (wypieczona raz sylwetka #6dbbb2, zero ctx.filter)
    if (_fogSilhouetteCanvas) {
      ctx.globalAlpha = fogAlpha;
      ctx.drawImage(_fogSilhouetteCanvas, hullX, hullY, drawW, drawH);
    }

    // 5. Swiatla pozycyjne (lewe czerwone, prawe zielone)
    const navSize = Math.max(8, drawW * 0.058);
    const navPulse = 0.72 + 0.22 * Math.sin(animTime * 3.8);
    for (let i = 0; i < ARENA_1_AIRSHIP_ANCHORS.navLights.length; i++) {
      const nl = ARENA_1_AIRSHIP_ANCHORS.navLights[i];
      const spr = nl.kind === 'red' ? _haloRedCanvas : _haloGreenCanvas;
      if (!spr) continue;
      ctx.globalAlpha = navPulse * lightAtten;
      const nx = hullX + nl.u * drawW;
      const ny = hullY + nl.v * drawH;
      ctx.drawImage(spr, nx - navSize * 0.5, ny - navSize * 0.5, navSize, navSize);
    }

    // 6. Cykliczny podwojny stroboskop nawigacyjny (grzbiet i brzuch)
    if (_haloWhiteCanvas) {
      const strobeSize = Math.max(10, drawW * 0.072);
      const cycle = animTime % 1.8;
      const pulse1 = Math.max(0, 1 - Math.abs(cycle - 0.12) / 0.09);
      const pulse2 = Math.max(0, 1 - Math.abs(cycle - 0.34) / 0.09) * 0.85;
      const flash = Math.max(pulse1, pulse2);
      if (flash > 0.03) {
        for (let i = 0; i < ARENA_1_AIRSHIP_ANCHORS.strobes.length; i++) {
          const st = ARENA_1_AIRSHIP_ANCHORS.strobes[i];
          const sx = hullX + st.u * drawW;
          const sy = hullY + st.v * drawH;
          ctx.globalAlpha = clamp(flash * lightAtten, 0, 1);
          ctx.drawImage(_haloWhiteCanvas, sx - strobeSize * 0.5, sy - strobeSize * 0.5, strobeSize, strobeSize);
        }
      }
    }
  } finally {
    ctx.restore();
  }
}
