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
  SUPPLY_DROP: {
    maxVx: 680,
    maxVy: 360,
    maxAccelX: 600,
    maxAccelY: 340,
    maxVDepth: 0.30,
    maxAccelDepth: 0.60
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
  cannon: { name: 'cannon_nose', u: 0.500, v: 0.915 },
  cargoBay: { name: 'cargo_bay', u: 0.500, v: 0.855 },
  rocketPods: [
    { name: 'pod_L', u: 0.285, v: 0.555 },
    { name: 'pod_R', u: 0.715, v: 0.555 }
  ]
};

export const ARENA_1_AIRSHIP_PATROL_DEPTH = {
  min: 0.16,
  max: 0.32
};

const TURRET_MAX_CONE_RAD = (68 * Math.PI) / 180;
const TURRET_FORESHORTEN = {
  minShiftBasePx: 10,
  maxShiftBasePx: 22,
  retractShiftBasePx: 4,
  recoilKickBasePx: 3.5,
  virtualDepthDz: 540
};

// Dalekie korytarze patrolowe w tle kanionu (BEZCZYNNY PATROL WYLACZNIE depth 0.16..0.32)
const AIRSHIP_CORRIDORS = [
  {
    name: 'DEEP_UPPER_CROSSING',
    waypoints: [
      { x: 1120, y: 660, depth: 0.24 },
      { x: 2280, y: 740, depth: 0.28 },
      { x: 3320, y: 860, depth: 0.22 }
    ],
    depart: { x: 1750, y: 780, depth: 0.24 }
  },
  {
    name: 'DEEP_EAST_WATERFALL_HORIZON',
    waypoints: [
      { x: 3420, y: 1180, depth: 0.25 },
      { x: 2560, y: 1380, depth: 0.30 },
      { x: 1640, y: 1240, depth: 0.21 }
    ],
    depart: { x: 2920, y: 1280, depth: 0.24 }
  },
  {
    name: 'DEEP_CENTRAL_VALLEY',
    waypoints: [
      { x: 860, y: 1520, depth: 0.23 },
      { x: 1960, y: 1720, depth: 0.29 },
      { x: 3120, y: 1640, depth: 0.20 }
    ],
    depart: { x: 2140, y: 1680, depth: 0.23 }
  },
  {
    name: 'DEEP_LOWER_MIST_SWEEP',
    waypoints: [
      { x: 2960, y: 2260, depth: 0.22 },
      { x: 1840, y: 2380, depth: 0.27 },
      { x: 780, y: 2040, depth: 0.19 }
    ],
    depart: { x: 1880, y: 2140, depth: 0.22 }
  },
  {
    name: 'DEEP_WEST_HIGH_PASS',
    waypoints: [
      { x: 640, y: 1120, depth: 0.21 },
      { x: 1520, y: 880, depth: 0.26 },
      { x: 2680, y: 690, depth: 0.24 }
    ],
    depart: { x: 1240, y: 960, depth: 0.24 }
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
  turret: {
    deployProgress: 0,
    targetDeploy: 0,
    localAngle: Math.PI * 0.5,
    targetLocalAngle: Math.PI * 0.5,
    aimAngle: Math.PI * 0.5,
    aimDirX: 0,
    aimDirY: 0.28,
    targetAimDirX: 0,
    targetAimDirY: 0.28,
    barrelSpin: 0,
    spinRate: 0,
    targetSpinRate: 0,
    recoil: 0
  },
  prngState: 0x5A17C301
};

export function setAirshipTurretControl(ctrl = null) {
  const s = arena1AirshipState;
  const t = s.turret;
  if (!ctrl || !ctrl.deploy) {
    t.targetDeploy = 0;
    t.targetLocalAngle = Math.PI * 0.5;
    t.targetAimDirX = 0;
    t.targetAimDirY = 0.22;
    t.targetSpinRate = 0;
    return;
  }
  t.targetDeploy = 1;
  t.targetSpinRate = ctrl.firing ? 30 : (ctrl.spinning ? 14 : 2.5);
  if (typeof ctrl.recoilImpulse === 'number' && ctrl.recoilImpulse > 0) {
    t.recoil = clamp(t.recoil + ctrl.recoilImpulse, 0, 1);
  }
  if (typeof ctrl.aimWorldX === 'number' && typeof ctrl.aimWorldY === 'number') {
    const mountPos = getAirshipAnchorWorldPos(ARENA_1_AIRSHIP_ANCHORS.cannon, ctrl.camera || null);
    const dx = ctrl.aimWorldX - mountPos.x;
    const dy = Math.max(24, ctrl.aimWorldY - mountPos.y);
    const worldAngle = Math.atan2(dy, dx);
    const desiredLocal = worldAngle - (s.rollAngle || 0);
    t.targetLocalAngle = clamp(desiredLocal, Math.PI * 0.5 - TURRET_MAX_CONE_RAD, Math.PI * 0.5 + TURRET_MAX_CONE_RAD);

    // 3D projekcja w skrocie perspektywicznym (lufy skierowane w ekran z glebi dz = virtualDepthDz)
    const cosR = Math.cos(-(s.rollAngle || 0));
    const sinR = Math.sin(-(s.rollAngle || 0));
    const ldx = dx * cosR - dy * sinR;
    const ldy = dx * sinR + dy * cosR;
    const len3d = Math.max(1, Math.hypot(ldx, ldy, TURRET_FORESHORTEN.virtualDepthDz));
    t.targetAimDirX = clamp(ldx / len3d, -0.92, 0.92);
    t.targetAimDirY = clamp(ldy / len3d, -0.18, 0.90);
  } else {
    t.targetLocalAngle = Math.PI * 0.5;
    t.targetAimDirX = 0;
    t.targetAimDirY = 0.28;
  }
}

export function setAirshipCombatDirective(directive) {
  const s = arena1AirshipState;
  if (!directive || typeof directive !== 'object') {
    s.combatDirective = null;
    return null;
  }
  const nextDir = {
    mode: directive.mode || 'STRIKE_RUN',
    x: clamp(typeof directive.x === 'number' ? directive.x : s.x, 350, 3650),
    y: clamp(typeof directive.y === 'number' ? directive.y : s.y, 260, 2900),
    depth: clamp(typeof directive.depth === 'number' ? directive.depth : 0.42, 0.18, 0.92),
    followRate: clamp(typeof directive.followRate === 'number' ? directive.followRate : 3.4, 1.0, 8.0),
    hoverAmp: clamp(typeof directive.hoverAmp === 'number' ? directive.hoverAmp : 7.5, 0, 14)
  };
  if (typeof directive.maxVx === 'number') nextDir.maxVx = directive.maxVx;
  if (typeof directive.maxVy === 'number') nextDir.maxVy = directive.maxVy;
  if (typeof directive.maxAccelX === 'number') nextDir.maxAccelX = directive.maxAccelX;
  if (typeof directive.maxAccelY === 'number') nextDir.maxAccelY = directive.maxAccelY;
  if (typeof directive.maxVDepth === 'number') nextDir.maxVDepth = directive.maxVDepth;
  if (typeof directive.maxAccelDepth === 'number') nextDir.maxAccelDepth = directive.maxAccelDepth;
  s.combatDirective = nextDir;
  s.phase = s.combatDirective.mode;
  return s.combatDirective;
}

export function clearAirshipCombatDirective() {
  const s = arena1AirshipState;
  s.turret.targetDeploy = 0;
  s.turret.targetLocalAngle = Math.PI * 0.5;
  s.turret.targetSpinRate = 0;
  if (!s.combatDirective && s.phase !== 'STRIKE_RUN' && s.phase !== 'GUNSHIP_SUPPORT' && s.phase !== 'SUPPLY_DROP') return;
  s.combatDirective = null;
  const corridor = AIRSHIP_CORRIDORS[s.routeIndex % AIRSHIP_CORRIDORS.length];
  if (s.depth > 0.50) {
    startPhaseTransition('DEPART', corridor.depart.x, corridor.depart.y, corridor.depart.depth, 4.2);
  } else {
    const deepDepth = clamp(0.22 + nextDeterministicUnit(s) * 0.08, ARENA_1_AIRSHIP_PATROL_DEPTH.min, ARENA_1_AIRSHIP_PATROL_DEPTH.max);
    const wp = corridor.waypoints[0];
    startPhaseTransition('PATROL_DEEP', wp.x, wp.y, deepDepth, 5.6);
  }
}

function getCannonMuzzleLocalOffset(drawW, drawH) {
  const t = arena1AirshipState.turret;
  const cannon = ARENA_1_AIRSHIP_ANCHORS.cannon;
  const deploy = clamp(t.deployProgress || 0, 0, 1);
  const recoil = clamp(t.recoil || 0, 0, 1);
  const hullScale = drawW / HULL_BASE_W;
  const dropY = (3 + 7 * deploy) * hullScale;
  const mountLx = (cannon.u - 0.5) * drawW;
  const mountLy = (cannon.v - 0.5) * drawH + dropY;

  const ax = typeof t.aimDirX === 'number' ? t.aimDirX : 0;
  const ay = typeof t.aimDirY === 'number' ? t.aimDirY : 0.28;
  const aimMag = clamp(Math.hypot(ax, ay), 0, 1);
  const nx = aimMag > 0.001 ? (ax / aimMag) : 0;
  const ny = aimMag > 0.001 ? (ay / aimMag) : 1;

  // Skrot perspektywiczny: 10..22 px w bazowej skali kadluba (zamiast dlugiej lufy w dol)
  const targetShiftBase = TURRET_FORESHORTEN.minShiftBasePx +
    (TURRET_FORESHORTEN.maxShiftBasePx - TURRET_FORESHORTEN.minShiftBasePx) * aimMag;
  const deployedShiftBase = TURRET_FORESHORTEN.retractShiftBasePx +
    (targetShiftBase - TURRET_FORESHORTEN.retractShiftBasePx) * deploy;
  const shiftBasePx = Math.max(2, deployedShiftBase - TURRET_FORESHORTEN.recoilKickBasePx * recoil * deploy);
  const shiftPx = shiftBasePx * hullScale;

  return {
    mountLx,
    mountLy,
    tipLx: mountLx + nx * shiftPx,
    tipLy: mountLy + ny * shiftPx,
    barrelLen: shiftPx,
    shiftBasePx,
    aimMag,
    nx,
    ny,
    dropY
  };
}

export function getAirshipCannonMuzzleScreenPos(metrics = arena1AirshipState.lastDrawMetrics) {
  if (!metrics) return null;
  const off = getCannonMuzzleLocalOffset(metrics.drawW, metrics.drawH);
  const cosR = Math.cos(metrics.rollAngle || 0);
  const sinR = Math.sin(metrics.rollAngle || 0);
  return {
    x: metrics.screenX + (off.tipLx * cosR - off.tipLy * sinR),
    y: metrics.screenY + (off.tipLx * sinR + off.tipLy * cosR),
    mountX: metrics.screenX + (off.mountLx * cosR - off.mountLy * sinR),
    mountY: metrics.screenY + (off.mountLx * sinR + off.mountLy * cosR),
    drawW: metrics.drawW,
    drawH: metrics.drawH
  };
}

export function getAirshipCannonMuzzleWorldPos(camera = null) {
  const s = arena1AirshipState;
  const m = s.lastDrawMetrics;
  if (m && m.zoom > 0) {
    const sp = getAirshipCannonMuzzleScreenPos(m);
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
    const depthT = clamp((s.depth - 0.16) / (0.92 - 0.16), 0, 1);
    const scale = (0.22 + 0.56 * depthT) * zoom;
    const hullAspect = isHullReady(_hullImg) ? (_hullImg.naturalHeight / _hullImg.naturalWidth) : HULL_ASPECT;
    const drawW = HULL_BASE_W * scale;
    const drawH = drawW * hullAspect;
    const sp = getAirshipCannonMuzzleScreenPos({ screenX, screenY, drawW, drawH, rollAngle: s.rollAngle });
    if (sp) {
      return {
        x: camX + sp.x / zoom,
        y: camY + sp.y / zoom
      };
    }
  }
  const depthT = clamp((s.depth - 0.16) / (0.92 - 0.16), 0, 1);
  const baseScale = 0.22 + 0.56 * depthT;
  const drawW = HULL_BASE_W * baseScale;
  const drawH = drawW * HULL_ASPECT;
  const off = getCannonMuzzleLocalOffset(drawW, drawH);
  const cosR = Math.cos(s.rollAngle || 0);
  const sinR = Math.sin(s.rollAngle || 0);
  return {
    x: s.x + (off.tipLx * cosR - off.tipLy * sinR),
    y: s.y + s.bobY + (off.tipLx * sinR + off.tipLy * cosR)
  };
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
  s.targetDepth = clamp(targetDepth, ARENA_1_AIRSHIP_PATROL_DEPTH.min, 0.92);
  s.phaseTimer = 0;
  s.phaseDuration = Math.max(1.2, duration);
}

export function resetArena1Airship() {
  const s = arena1AirshipState;
  const first = AIRSHIP_CORRIDORS[0];
  const wp0 = first.waypoints[0];
  const wp1 = first.waypoints[1];
  s.prngState = 0x5A17C301;
  s.routeIndex = 0;
  s.hoverIndex = 1;
  s.x = wp0.x;
  s.y = wp0.y;
  s.depth = wp0.depth;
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
  s.turret.deployProgress = 0;
  s.turret.targetDeploy = 0;
  s.turret.localAngle = Math.PI * 0.5;
  s.turret.targetLocalAngle = Math.PI * 0.5;
  s.turret.aimAngle = Math.PI * 0.5;
  s.turret.aimDirX = 0;
  s.turret.aimDirY = 0.28;
  s.turret.targetAimDirX = 0;
  s.turret.targetAimDirY = 0.28;
  s.turret.barrelSpin = 0;
  s.turret.spinRate = 0;
  s.turret.targetSpinRate = 0;
  s.turret.recoil = 0;

  // Bezczynny patrol startuje od razu daleko w tle kanionu (depth 0.24 -> 0.28)
  startPhaseTransition('PATROL_DEEP', wp1.x, wp1.y, wp1.depth, 7.6);
}

resetArena1Airship();

function advanceAirshipPhase() {
  const s = arena1AirshipState;
  const corridor = AIRSHIP_CORRIDORS[s.routeIndex % AIRSHIP_CORRIDORS.length];
  const jitter = (nextDeterministicUnit(s) - 0.5) * 60;

  if (s.phase === 'DEPART') {
    const hop = nextDeterministicUnit(s) > 0.55 ? 2 : 1;
    s.routeIndex = (s.routeIndex + hop) % AIRSHIP_CORRIDORS.length;
    s.hoverIndex = 0;
    const nextCorridor = AIRSHIP_CORRIDORS[s.routeIndex];
    const wp = nextCorridor.waypoints[0];
    const deepDepth = clamp(wp.depth + (nextDeterministicUnit(s) - 0.5) * 0.04, ARENA_1_AIRSHIP_PATROL_DEPTH.min, ARENA_1_AIRSHIP_PATROL_DEPTH.max);
    startPhaseTransition('PATROL_DEEP', wp.x + jitter, wp.y, deepDepth, 7.8);
    return;
  }

  // Spokojne krazenie wylacznie po odleglych korytarzach PATROL_DEEP (depth 0.16..0.32)
  s.hoverIndex++;
  if (s.hoverIndex >= corridor.waypoints.length) {
    const hop = nextDeterministicUnit(s) > 0.6 ? 2 : 1;
    s.routeIndex = (s.routeIndex + hop) % AIRSHIP_CORRIDORS.length;
    s.hoverIndex = 0;
  }
  const activeCorridor = AIRSHIP_CORRIDORS[s.routeIndex % AIRSHIP_CORRIDORS.length];
  const wp = activeCorridor.waypoints[s.hoverIndex % activeCorridor.waypoints.length];
  const deepDepth = clamp(wp.depth + (nextDeterministicUnit(s) - 0.5) * 0.04, ARENA_1_AIRSHIP_PATROL_DEPTH.min, ARENA_1_AIRSHIP_PATROL_DEPTH.max);
  const legDuration = 6.8 + nextDeterministicUnit(s) * 2.6;
  startPhaseTransition('PATROL_DEEP', wp.x + jitter, wp.y + jitter * 0.45, deepDepth, legDuration);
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
      : ((dir.mode === 'SUPPLY_DROP')
        ? ARENA_1_AIRSHIP_PHYSICS.SUPPLY_DROP
        : ARENA_1_AIRSHIP_PHYSICS.STRIKE_RUN);

    const maxVx = typeof dir.maxVx === 'number' ? Math.min(dir.maxVx, prof.maxVx) : prof.maxVx;
    const maxVy = typeof dir.maxVy === 'number' ? Math.min(dir.maxVy, prof.maxVy) : prof.maxVy;
    const maxAx = typeof dir.maxAccelX === 'number' ? Math.min(dir.maxAccelX, prof.maxAccelX) : prof.maxAccelX;
    const maxAy = typeof dir.maxAccelY === 'number' ? Math.min(dir.maxAccelY, prof.maxAccelY) : prof.maxAccelY;
    const maxVd = typeof dir.maxVDepth === 'number' ? Math.min(dir.maxVDepth, prof.maxVDepth) : prof.maxVDepth;
    const maxAd = typeof dir.maxAccelDepth === 'number' ? Math.min(dir.maxAccelDepth, prof.maxAccelDepth) : prof.maxAccelDepth;

    const stepX = stepAxisKinematic(prevX, s.vx, dir.x, maxVx, maxAx, safeDt, 350, 3650, 1.0);
    const stepY = stepAxisKinematic(prevY, s.vy, dir.y, maxVy, maxAy, safeDt, 260, 2900, 1.0);
    const stepD = stepAxisKinematic(prevD, s.vDepth, dir.depth, maxVd, maxAd, safeDt, 0.16, 0.94, 0.002);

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
    const smoothT = rawT * rawT * rawT * (rawT * (rawT * 6 - 15) + 10);

    const desX = s.startX + (s.targetX - s.startX) * smoothT;
    const desY = s.startY + (s.targetY - s.startY) * smoothT;
    const desD = s.startDepth + (s.targetDepth - s.startDepth) * smoothT;

    const follow = 1 - Math.exp(-safeDt * 4.2);
    s.x = clamp(prevX + (desX - prevX) * follow, 350, 3650);
    s.y = clamp(prevY + (desY - prevY) * follow, 320, 2900);
    s.depth = clamp(prevD + (desD - prevD) * follow, 0.16, 0.94);

    const instVx = (s.x - prevX) / safeDt;
    const instVy = (s.y - prevY) / safeDt;
    const instVd = (s.depth - prevD) / safeDt;
    const velBlend = 1 - Math.exp(-safeDt * 5.0);
    s.vx += (instVx - s.vx) * velBlend;
    s.vy += (instVy - s.vy) * velBlend;
    s.vDepth += (instVd - s.vDepth) * velBlend;
  }

  const hoverScale = s.combatDirective ? (s.combatDirective.hoverAmp || 5.0) : 4.2;
  s.bobY = Math.sin(animTime * 1.35 + 0.4) * hoverScale + Math.cos(animTime * 0.68) * 2.2;

  // Twarde wygladzanie przechylu rollAngle (max +-0.14 rad, wolny lerp <= 2.2/s i limit |dRoll/dt|)
  const maxRoll = ARENA_1_AIRSHIP_PHYSICS.maxRollRad;
  const targetRoll = clamp(s.vx / 1450, -maxRoll, maxRoll);
  const rollBlend = 1 - Math.exp(-safeDt * ARENA_1_AIRSHIP_PHYSICS.rollLerpRate);
  const maxRollDelta = ARENA_1_AIRSHIP_PHYSICS.maxRollRate * safeDt;
  const rollStep = clamp((targetRoll - s.rollAngle) * rollBlend, -maxRollDelta, maxRollDelta);
  s.rollAngle = clamp(s.rollAngle + rollStep, -maxRoll, maxRoll);

  // Aktualizacja ruchomej wiezyczki miniguna pod dziobem (rozkladanie, sledzenie kata, obrot luf, odrzut)
  const t = s.turret;
  const depStep = 2.6 * safeDt;
  if (t.deployProgress < t.targetDeploy) {
    t.deployProgress = Math.min(t.targetDeploy, t.deployProgress + depStep);
  } else if (t.deployProgress > t.targetDeploy) {
    t.deployProgress = Math.max(t.targetDeploy, t.deployProgress - depStep);
  }
  const angBlend = 1 - Math.exp(-safeDt * 9.5);
  t.localAngle = clamp(
    t.localAngle + (t.targetLocalAngle - t.localAngle) * angBlend,
    Math.PI * 0.5 - TURRET_MAX_CONE_RAD,
    Math.PI * 0.5 + TURRET_MAX_CONE_RAD
  );
  t.aimAngle = t.localAngle + s.rollAngle;
  t.aimDirX += (t.targetAimDirX - t.aimDirX) * angBlend;
  t.aimDirY += (t.targetAimDirY - t.aimDirY) * angBlend;
  t.spinRate += (t.targetSpinRate - t.spinRate) * (1 - Math.exp(-safeDt * 7.0));
  t.barrelSpin = (t.barrelSpin + t.spinRate * safeDt) % (Math.PI * 200);
  if (t.recoil > 0) t.recoil = Math.max(0, t.recoil - safeDt * 11.0);

  const climbEffort = clamp(-s.vy / 260, -0.25, 0.65);
  const combatBoost = s.combatDirective ? 6 : 0;
  const spinSpeed = 24 + (1 + climbEffort) * 10 + combatBoost;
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

function drawChinMinigunTurret(ctx, drawW, drawH, hullAlpha, fogAlpha) {
  const t = arena1AirshipState.turret;
  const deploy = clamp(t.deployProgress || 0, 0, 1);
  if (deploy <= 0.02 && fogAlpha > 0.50) return;

  const off = getCannonMuzzleLocalOffset(drawW, drawH);
  const hullScale = drawW / HULL_BASE_W;
  const yokeW = Math.max(8, 38 * hullScale);
  const yokeH = Math.max(5, (14 + 6 * deploy) * hullScale);
  const discR = Math.max(3.6, (7.5 + 6.5 * deploy) * hullScale);
  const boreRingR = discR * 0.54;
  const boreR = Math.max(1.0, discR * 0.175);
  const turretAlpha = clamp(hullAlpha * (1 - fogAlpha * 0.45), 0.30, 1.0);

  ctx.save();
  try {
    // 1. Pancerne jarzmo/gniazdo pod wneka dziobowa (oliwkowy grafit spojny z kadlubem)
    ctx.globalAlpha = turretAlpha;
    ctx.fillStyle = '#18201c';
    ctx.fillRect(off.mountLx - yokeW * 0.5 - 1, off.mountLy - yokeH * 0.65 - 1, yokeW + 2, yokeH + 2);
    ctx.fillStyle = '#38463d';
    ctx.fillRect(off.mountLx - yokeW * 0.5, off.mountLy - yokeH * 0.65, yokeW, yokeH);
    ctx.fillStyle = '#58695b';
    ctx.fillRect(off.mountLx - yokeW * 0.42, off.mountLy - yokeH * 0.55, yokeW * 0.84, Math.max(1.5, yokeH * 0.28));

    // 2. Krotki, perspektywicznie skrocony korpus wiazki luf (od nasady do tarczy wylotowej)
    const segDx = off.tipLx - off.mountLx;
    const segDy = off.tipLy - off.mountLy;
    const segLen = Math.hypot(segDx, segDy);
    const tiltAng = segLen > 0.2 ? Math.atan2(segDy, segDx) : Math.PI * 0.5;
    if (segLen > 1.2) {
      ctx.save();
      ctx.translate(off.mountLx, off.mountLy);
      ctx.rotate(tiltAng);
      const bodyHalfH = discR * 0.88;
      ctx.fillStyle = '#141a18';
      ctx.fillRect(-1, -bodyHalfH - 1, segLen + 2, bodyHalfH * 2 + 2);
      ctx.fillStyle = '#2d3832';
      ctx.fillRect(0, -bodyHalfH, segLen, bodyHalfH * 2);
      ctx.fillStyle = '#47574c';
      ctx.fillRect(segLen * 0.32, -bodyHalfH * 0.92, Math.max(1.8, segLen * 0.28), bodyHalfH * 1.84);
      ctx.restore();
    }

    // 3. Czolowa, lekko eliptyczna tarcza wylotowa z 6 obracajacymi sie otworami luf
    const squashX = 1 - 0.16 * off.aimMag;
    ctx.save();
    ctx.translate(off.tipLx, off.tipLy);
    ctx.rotate(tiltAng);
    ctx.scale(squashX, 1);

    // Zewnetrzny ciemny kontur + stalowy pierscien obejmy
    ctx.fillStyle = '#111715';
    ctx.beginPath();
    ctx.arc(0, 0, discR + 1.2, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#5f6f70';
    ctx.beginPath();
    ctx.arc(0, 0, discR, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#8a9b9c';
    ctx.beginPath();
    ctx.arc(-discR * 0.10, -discR * 0.10, discR * 0.84, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#1d2624';
    ctx.beginPath();
    ctx.arc(0, 0, discR * 0.78, 0, Math.PI * 2);
    ctx.fill();

    // 6 ciemnych otworow luf obracajacych sie po okregu zgodnie z barrelSpin
    const spin = t.barrelSpin || 0;
    for (let k = 0; k < 6; k++) {
      const phi = spin + k * (Math.PI / 3);
      const bx = Math.cos(phi) * boreRingR;
      const by = Math.sin(phi) * boreRingR;
      ctx.fillStyle = '#6f8082';
      ctx.beginPath();
      ctx.arc(bx, by, boreR + 0.7, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#090d0c';
      ctx.beginPath();
      ctx.arc(bx, by, boreR, 0, Math.PI * 2);
      ctx.fill();
    }

    // Centralna piasta obrotowa
    ctx.fillStyle = '#47574c';
    ctx.beginPath();
    ctx.arc(0, 0, Math.max(1.2, discR * 0.22), 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#a3b5b5';
    ctx.beginPath();
    ctx.arc(-discR * 0.05, -discR * 0.05, Math.max(0.7, discR * 0.09), 0, Math.PI * 2);
    ctx.fill();

    // Subtelne wtopienie w mgle atmosferyczna 2.5D przy mniejszym depth (zero clip/gradient)
    if (fogAlpha > 0.08) {
      ctx.globalAlpha = clamp(fogAlpha * 0.72, 0, 0.65);
      ctx.fillStyle = '#6dbbb2';
      ctx.beginPath();
      ctx.arc(0, 0, discR + 1.2, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  } finally {
    ctx.restore();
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

  const depthT = clamp((s.depth - 0.16) / (0.92 - 0.16), 0, 1);
  const scale = (0.22 + 0.56 * depthT) * zoom;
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

    // 2b. Ruchoma wiezyczka obrotowego miniguna pod dziobem (chin-mounted turret)
    drawChinMinigunTurret(ctx, drawW, drawH, hullAlpha, fogAlpha);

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
