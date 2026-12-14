// =========================================================================
// DEV/COLLISIONEDITOR.JS - UNIWERSALNY PODGLAD I EDYTOR KOLIZJI (WSZYSTKIE ARENY)
// Presety (6 rol), linie 2-pkt, luki 3-pkt (kolanka), wielokaty/wstegi, SNAP, usuwanie, log dla agenta.
// ZERO narzutu gdy preview=false i enabled=false; ZERO clip/pattern/gradient/shadowBlur/filter/gCO; ZERO EMOJIS.
// =========================================================================

import { ARENA_1_VINE_CHAINS, ARENA_1_GAP_VINES } from '../arenas/arena1/layout.js';
import { setArena1DebugCollisions } from '../arenas/arena1/state.js';
import { getActiveArena } from '../arenas/index.js';
import { ARENA_PLATFORMS, refreshActivePolygonCache } from '../obstacles/state.js';
import { isPolygonEdgeWalkable, getActivePolygonPlatforms, hasActiveClosedPolygons, pointInPolygon } from '../obstacles/polygonCollision.js';
import { camera } from '../camera.js';
import {
  COLLISION_PRESETS,
  getPresetForFlags,
  getFlagsStyle,
  ensureClockwisePolygon,
  computeCustomLinePolygon,
  computeDefaultArcControlPoint,
  sampleQuadraticBezier,
  computeCustomArcPolygon,
  computeCustomPolylineRibbon,
  computeCustomClosedPolygon,
  findSnapTarget,
  fmtPtsInline,
  formatAgentCollisionLog
} from './collisionEditorGeometry.js';

export {
  COLLISION_PRESETS,
  computeCustomLinePolygon,
  computeCustomArcPolygon,
  computeCustomPolylineRibbon,
  computeCustomClosedPolygon,
  ensureClockwisePolygon,
  findSnapTarget
};

const MAX_UNDO_STEPS = 60, TOUCH_HIT_RADIUS_PX = 24, MOUSE_HIT_RADIUS_PX = 14, SNAP_RADIUS_PX = 14, MIN_RECT_SIZE = 16;

const ARENA_LAYOUT_FILES = {
  ARENA_1: 'js/arenas/arena1/layout.js', ARENA_2: 'js/arenas/arena2/layout.js',
  ARENA_3: 'js/arenas/arena3/layout.js', ARENA_4: 'js/arenas/arena4/geometry.js', ARENA_5: 'js/arenas/arena5/state.js'
};

export const collisionEditorState = {
  previewEnabled: false, enabled: false, mode: 'MOVE', freeCamera: true, arenaKey: 'ARENA_1',
  dirtyIds: new Set(), undoStack: [], selected: null, selectedObjectKey: null,
  dragging: null, panning: null, pendingLineStart: null, pendingArcStart: null, pendingPolyPoints: [],
  hoverWorld: null, snapEnabled: true, snapTarget: null,
  defaultLinePreset: 'ONEWAY', defaultLineThickness: 24, defaultArcSegments: 6, customLineSeq: 0, lastStatusMsg: ''
};

const _baselines = new Map(), _syncUICallbacks = new Set();
let _toolbarEl = null, _inspectorEl = null, _modalEl = null, _modalTextarea = null, _modalToggleBtn = null;
let _modalMode = 'AGENT_LOG', _boundCanvas = null, _keyBound = false, _savedBotFrozen = null, _savedSpawnProt = null;
const clamp = (v, lo, hi) => (v < lo ? lo : (v > hi ? hi : v));

export function getActiveCollisionArenaKey() {
  const cur = (typeof getActiveArena === 'function') ? getActiveArena() : null;
  const raw = String(cur?.id || (typeof window !== 'undefined' ? window.activeArenaId : '') || 'ARENA_1').trim().toUpperCase();
  if (raw === 'ARENA-1' || raw === 'ARENA_1' || raw === 'HALLELUJAH' || raw === 'HALLELUJAH_MOUNTAINS') return 'ARENA_1';
  if (raw === 'ARENA-2' || raw === 'ARENA_2' || raw === 'ARENA_2_PANDORA' || raw === 'ARENA_2_SECTOR_X') return 'ARENA_2';
  if (raw === 'ARENA-3' || raw === 'ARENA_3' || raw === 'ARENA_FOUNDRY') return 'ARENA_3';
  if (raw === 'ARENA-4' || raw === 'ARENA_4' || raw === 'OBSIDIAN_CALDERA' || raw === 'ARES') return 'ARENA_4';
  if (raw === 'ARENA-5' || raw === 'ARENA_5' || raw === 'PREFAB_TOWER') return 'ARENA_5';
  return raw || 'ARENA_2';
}

function getActivePlatformsList() {
  if (Array.isArray(ARENA_PLATFORMS) && ARENA_PLATFORMS.length > 0) return ARENA_PLATFORMS;
  const cur = (typeof getActiveArena === 'function') ? getActiveArena() : null;
  if (Array.isArray(cur?.platforms) && cur.platforms.length > 0) return cur.platforms;
  const polys = getActivePolygonPlatforms();
  return Array.isArray(polys) ? polys : [];
}

const getPlatformKey = (plat, idx) => (plat && plat.id) ? String(plat.id) : `plat_${idx}`;
const getMountainById = (id) => getActivePolygonPlatforms().find(m => m && m.id === id) || null;
const getVineById = (id) => ARENA_1_VINE_CHAINS.find(v => v && v.id === id) || null;

function findPlatformByKey(targetKey) {
  const list = getActivePlatformsList();
  for (let i = 0; i < list.length; i++) {
    if (list[i] && getPlatformKey(list[i], i) === targetKey) return { plat: list[i], index: i };
  }
  return null;
}

function syncPhysicsProvider(plat = null) {
  if (plat) { plat._minX = undefined; plat._cachedBounds = null; }
  try { refreshActivePolygonCache(); } catch (_) {}
}

export function readCollisionFlags(p) {
  if (!p) return { ...COLLISION_PRESETS.SOLID };
  const blocksMovement = (p.blocksMovement !== false && p.solid !== false);
  const oneWay = !!(p.oneWay || p.isDropThrough || p.dropThrough);
  const allowDropThrough = (p.allowDropThrough !== undefined) ? !!p.allowDropThrough
    : !!(p.isDropThrough || p.dropThrough || p.oneWay || p.type === 'catwalk' || p.type === 'cyber_catwalk' || p.type === 'floating_hex');
  const blocksBullets = (p.blocksBullets !== undefined) ? !!p.blocksBullets
    : (!p.ignoreProjectiles && !p.passThroughBullets && !p.isVine && p.solid !== false && !oneWay);
  return { blocksMovement, oneWay, allowDropThrough, blocksBullets, isCover: !!p.isCover };
}

export function applyCollisionFlags(plat, flags) {
  if (!plat || !flags) return;
  plat.blocksMovement = !!flags.blocksMovement;
  plat.oneWay = !!flags.oneWay;
  plat.allowDropThrough = !!flags.allowDropThrough;
  plat.isDropThrough = !!flags.allowDropThrough;
  plat.dropThrough = !!flags.allowDropThrough;
  plat.blocksBullets = !!flags.blocksBullets;
  plat.isCover = !!flags.isCover;
  plat.solid = !!(flags.blocksMovement || flags.blocksBullets);
  plat.isPlatform = !!flags.blocksMovement;
  plat.blocksCeiling = !!(flags.blocksMovement && !flags.oneWay);
  syncPhysicsProvider(plat);
}

function ensureBaselinesForArena() {
  const arenaKey = getActiveCollisionArenaKey(), list = getActivePlatformsList();
  for (let i = 0; i < list.length; i++) {
    const p = list[i];
    if (!p || p.isCustomDrawn) continue;
    const key = getPlatformKey(p, i), bKey = `${arenaKey}:${key}`;
    if (_baselines.has(bKey)) continue;
    _baselines.set(bKey, {
      key, kind: (Array.isArray(p.polygon) && p.polygon.length >= 3) ? 'poly' : 'rect', flags: readCollisionFlags(p),
      polygon: Array.isArray(p.polygon) ? p.polygon.map(pt => ({ x: Math.round(pt.x), y: Math.round(pt.y) })) : null,
      surfacePoints: Array.isArray(p.surfacePoints) ? p.surfacePoints.map(pt => ({ x: Math.round(pt.x), y: Math.round(pt.y) })) : null,
      x: typeof p.x === 'number' ? Math.round(p.x) : 0, y: typeof p.y === 'number' ? Math.round(p.y) : 0,
      w: Math.round(p.w ?? p.width ?? 0), h: Math.round(p.h ?? p.height ?? 0)
    });
  }
}

function getPolySpanAtX(poly, px) {
  if (!Array.isArray(poly) || poly.length < 3) return null;
  let minY = Infinity, maxY = -Infinity, hits = 0;
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i], b = poly[(i + 1) % poly.length];
    if (px < Math.min(a.x, b.x) - 1e-6 || px > Math.max(a.x, b.x) + 1e-6) continue;
    const dx = b.x - a.x;
    if (Math.abs(dx) <= 1e-6) { minY = Math.min(minY, a.y, b.y); maxY = Math.max(maxY, a.y, b.y); }
    else { const y = a.y + clamp((px - a.x) / dx, 0, 1) * (b.y - a.y); if (y < minY) minY = y; if (y > maxY) maxY = y; }
    hits++;
  }
  return (hits > 0 && minY <= maxY) ? { minY, maxY } : null;
}

function recomputeTornGapVines() {
  const upper = getMountainById('a1_torn_upper'), lower = getMountainById('a1_torn_lower');
  if (!upper || !lower) return;
  for (const list of [ARENA_1_GAP_VINES.rear, ARENA_1_GAP_VINES.front]) {
    if (!Array.isArray(list)) continue;
    for (const v of list) {
      const up = getPolySpanAtX(upper.polygon, v.x), lo = getPolySpanAtX(lower.polygon, v.x);
      if (up && lo && lo.minY > up.maxY + 12) { v.topY = Math.round(up.maxY); v.bottomY = Math.round(lo.minY); }
    }
  }
}

export function recomputePolygonBounds(obj) {
  if (!obj) return;
  const pts = (Array.isArray(obj.polygon) && obj.polygon.length >= 3) ? obj.polygon
    : (Array.isArray(obj.surfacePoints) && obj.surfacePoints.length >= 2 ? obj.surfacePoints : null);
  if (!pts) return;
  if (Array.isArray(obj.polygon) && Array.isArray(obj.surfacePoints) && !obj.isCustomDrawn) {
    for (let i = 0; i < Math.min(obj.surfacePoints.length, obj.polygon.length); i++) obj.polygon[i] = obj.surfacePoints[i];
  }
  let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
  for (const pt of pts) {
    if (pt.x < minX) minX = pt.x; if (pt.x > maxX) maxX = pt.x;
    if (pt.y < minY) minY = pt.y; if (pt.y > maxY) maxY = pt.y;
  }
  const w = Math.max(1, maxX - minX), h = Math.max(1, maxY - minY);
  obj._polyBounds = { minX, maxX, minY, maxY };
  obj.x = minX; obj.y = minY; obj.w = w; obj.h = h; obj.width = w; obj.height = h;
  if (typeof obj.thickness === 'number') obj.thickness = h;
  if (typeof obj.rockDepth === 'number') obj.rockDepth = h;
  obj._minX = undefined; obj._cachedBounds = null;
  if (obj.id === 'a1_torn_upper' || obj.id === 'a1_torn_lower') recomputeTornGapVines();
}

function syncCustomGeometry(obj) {
  if (!obj || !obj.isCustomDrawn) return;
  const kind = obj.customKind || 'line';
  if (kind === 'arc' && obj.arcStart && obj.arcCtrl && obj.arcEnd) {
    const res = computeCustomArcPolygon(obj.arcStart, obj.arcCtrl, obj.arcEnd, obj.lineThickness || 24, obj.arcSegments || 6);
    obj.polygon = res.polygon; obj.surfacePoints = res.surfacePoints;
    recomputePolygonBounds(obj);
  } else if (kind === 'polyline' && Array.isArray(obj.polyPoints) && obj.polyPoints.length >= 2) {
    const res = computeCustomPolylineRibbon(obj.polyPoints, obj.lineThickness || 24);
    obj.polygon = res.polygon; obj.surfacePoints = res.surfacePoints;
    recomputePolygonBounds(obj);
  } else if (kind === 'polygon' && Array.isArray(obj.polygon) && obj.polygon.length >= 3) {
    const res = computeCustomClosedPolygon(obj.polygon);
    obj.polygon = res.polygon; obj.surfacePoints = res.surfacePoints;
    recomputePolygonBounds(obj);
  } else if (obj.lineStart && obj.lineEnd) {
    const res = computeCustomLinePolygon(obj.lineStart, obj.lineEnd, obj.lineThickness || 24);
    obj.polygon = res.polygon; obj.surfacePoints = res.surfacePoints;
    recomputePolygonBounds(obj);
  }
}

export function recomputeVineChain(ch) {
  if (!ch || !Array.isArray(ch.segments)) return;
  const segCount = Math.max(1, ch.segmentCount || ch.segments.length || 5);
  if (!Array.isArray(ch.points)) ch.points = [];
  ch.points.length = 0;
  for (let i = 0; i <= segCount; i++) {
    const t = i / segCount;
    ch.points.push({ x: Math.round((ch.x1 + (ch.x2 - ch.x1) * t) * 10) / 10, y: Math.round((ch.y1 + (ch.y2 - ch.y1) * t + 4 * ch.sag * t * (1 - t)) * 10) / 10 });
  }
  for (let i = 0; i < ch.segments.length && i < segCount; i++) {
    const seg = ch.segments[i], p0 = ch.points[i], p1 = ch.points[i + 1], flip = p0.x > p1.x;
    const xL = flip ? p1.x : p0.x, yL = flip ? p1.y : p0.y, xR = flip ? p0.x : p1.x, yR = flip ? p0.y : p1.y;
    seg.x = xL; seg.y = Math.min(yL, yR); seg.w = Math.max(12, xR - xL); seg.h = Math.max(18, Math.max(yL, yR) - seg.y + 14);
    seg.width = seg.w; seg.height = seg.h; seg.x1 = xL; seg.y1 = yL; seg.x2 = xR; seg.y2 = yR;
    seg.surfacePoints = [{ x: xL, y: yL }, { x: xR, y: yR }];
  }
}

function getWorldLimits() {
  const cur = (typeof getActiveArena === 'function') ? getActiveArena() : null;
  return { minX: -400, maxX: Math.max(2400, cur?.width || 4000) + 400, minY: -400, maxY: Math.max(1600, Math.min(52000, cur?.height || 4000)) + 400 };
}

function snapshotTarget(kind, key) {
  const wasDirty = collisionEditorState.dirtyIds.has(key);
  if (kind === 'mountain') {
    const m = getMountainById(key);
    return m ? { kind, key, surfCount: m.surfacePoints?.length || 0, polygon: m.polygon.map(p => ({ ...p })), flags: readCollisionFlags(m), wasDirty } : null;
  }
  if (kind === 'vine') {
    const ch = getVineById(key);
    return ch ? { kind, key, x1: ch.x1, y1: ch.y1, x2: ch.x2, y2: ch.y2, sag: ch.sag, wasDirty } : null;
  }
  const p = findPlatformByKey(key)?.plat;
  if (!p) return null;
  if (p.isCustomDrawn) {
    const ck = p.customKind || 'line';
    if (ck === 'arc') {
      return { kind: 'custom_arc', key, arcStart: { ...p.arcStart }, arcCtrl: { ...p.arcCtrl }, arcEnd: { ...p.arcEnd }, arcSegments: p.arcSegments || 6, lineThickness: p.lineThickness || 24, flags: readCollisionFlags(p), wasDirty };
    }
    if (ck === 'polyline') {
      return { kind: 'custom_polyline', key, polyPoints: (p.polyPoints || []).map(pt => ({ ...pt })), lineThickness: p.lineThickness || 24, flags: readCollisionFlags(p), wasDirty };
    }
    if (ck === 'line' && p.lineStart && p.lineEnd) {
      return { kind: 'custom_line', key, lineStart: { ...p.lineStart }, lineEnd: { ...p.lineEnd }, lineThickness: p.lineThickness || 24, flags: readCollisionFlags(p), wasDirty };
    }
  }
  if (kind === 'flags') return { kind, key, flags: readCollisionFlags(p), wasDirty };
  if (kind === 'poly' || p.customKind === 'polygon') {
    return {
      kind: 'poly', key, hasPoly: Array.isArray(p.polygon) && p.polygon.length >= 3, surfCount: p.surfacePoints?.length || 0,
      polygon: Array.isArray(p.polygon) ? p.polygon.map(pt => ({ ...pt })) : null,
      surfacePoints: Array.isArray(p.surfacePoints) ? p.surfacePoints.map(pt => ({ ...pt })) : null,
      flags: readCollisionFlags(p), wasDirty
    };
  }
  if (kind === 'rect') return { kind, key, x: p.x, y: p.y, w: p.w ?? p.width ?? 40, h: p.h ?? p.height ?? 20, flags: readCollisionFlags(p), wasDirty };
  return null;
}

function pushUndoSnapshot(snap) {
  if (!snap) return;
  collisionEditorState.undoStack.push(snap);
  if (collisionEditorState.undoStack.length > MAX_UNDO_STEPS) collisionEditorState.undoStack.shift();
  syncToolbarUI();
}

export function undoCollisionEdit() {
  const snap = collisionEditorState.undoStack.pop();
  if (!snap) return false;
  const list = getActivePlatformsList();
  if (snap.kind === 'custom_add') {
    const idx = list.findIndex(p => p && p.id === snap.key);
    if (idx >= 0) list.splice(idx, 1);
    collisionEditorState.dirtyIds.delete(snap.key);
    if (collisionEditorState.selectedObjectKey === snap.key) { collisionEditorState.selected = null; collisionEditorState.selectedObjectKey = null; }
  } else if (snap.kind === 'custom_del') {
    list.splice(Math.min(snap.index, list.length), 0, snap.obj);
    collisionEditorState.dirtyIds.add(snap.key);
  } else if (snap.kind === 'existing_del') {
    const p = findPlatformByKey(snap.key)?.plat;
    if (p) {
      p.deletedByEditor = snap.prevDeleted;
      p.solid = snap.prevSolid;
      p.isPlatform = snap.prevIsPlatform;
      p.intact = snap.prevIntact;
      if (snap.flags) applyCollisionFlags(p, snap.flags);
    }
  } else if (snap.kind === 'mountain') {
    const m = getMountainById(snap.key);
    if (m) {
      m.polygon.length = 0; m.surfacePoints.length = 0;
      snap.polygon.forEach((pt, i) => { const c = { ...pt }; m.polygon.push(c); if (i < snap.surfCount) m.surfacePoints.push(c); });
      recomputePolygonBounds(m);
      if (snap.flags) applyCollisionFlags(m, snap.flags);
    }
  } else if (snap.kind === 'vine') {
    const ch = getVineById(snap.key);
    if (ch) { Object.assign(ch, { x1: snap.x1, y1: snap.y1, x2: snap.x2, y2: snap.y2, sag: snap.sag }); recomputeVineChain(ch); }
  } else {
    const p = findPlatformByKey(snap.key)?.plat;
    if (p) {
      if (snap.kind === 'custom_line') {
        p.lineStart = { ...snap.lineStart }; p.lineEnd = { ...snap.lineEnd }; p.lineThickness = snap.lineThickness; syncCustomGeometry(p);
      } else if (snap.kind === 'custom_arc') {
        p.arcStart = { ...snap.arcStart }; p.arcCtrl = { ...snap.arcCtrl }; p.arcEnd = { ...snap.arcEnd };
        p.arcSegments = snap.arcSegments; p.lineThickness = snap.lineThickness; syncCustomGeometry(p);
      } else if (snap.kind === 'custom_polyline') {
        p.polyPoints = snap.polyPoints.map(pt => ({ ...pt })); p.lineThickness = snap.lineThickness; syncCustomGeometry(p);
      } else if (snap.kind === 'poly') {
        if (snap.hasPoly && Array.isArray(p.polygon)) {
          p.polygon.length = 0; snap.polygon.forEach(pt => p.polygon.push({ ...pt }));
          if (Array.isArray(p.surfacePoints)) { p.surfacePoints.length = 0; for (let i = 0; i < snap.surfCount && i < p.polygon.length; i++) p.surfacePoints.push(p.polygon[i]); }
        } else if (Array.isArray(snap.surfacePoints) && Array.isArray(p.surfacePoints)) {
          p.surfacePoints.length = 0; snap.surfacePoints.forEach(pt => p.surfacePoints.push({ ...pt }));
        }
        recomputePolygonBounds(p);
      } else if (snap.kind === 'rect') {
        p.x = snap.x; p.y = snap.y; p.w = snap.w; p.h = snap.h;
        if ('width' in p) p.width = snap.w; if ('height' in p) p.height = snap.h;
      }
      if (snap.flags) applyCollisionFlags(p, snap.flags);
    }
  }
  if (!snap.wasDirty && snap.kind !== 'custom_del') collisionEditorState.dirtyIds.delete(snap.key);
  syncPhysicsProvider();
  collisionEditorState.selected = null;
  syncToolbarUI();
  return true;
}

export function setObjectCollisionFlags(platKey, nextFlags, recordUndo = true) {
  ensureBaselinesForArena();
  const p = findPlatformByKey(platKey)?.plat;
  if (!p) return false;
  if (recordUndo) pushUndoSnapshot(snapshotTarget('flags', platKey));
  applyCollisionFlags(p, { ...readCollisionFlags(p), ...nextFlags });
  collisionEditorState.dirtyIds.add(platKey);
  collisionEditorState.selectedObjectKey = platKey;
  syncToolbarUI();
  return true;
}

export function applyObjectCollisionPreset(platKey, presetKey, recordUndo = true) {
  const pre = COLLISION_PRESETS[presetKey];
  return pre ? setObjectCollisionFlags(platKey, { blocksMovement: pre.blocksMovement, oneWay: pre.oneWay, allowDropThrough: pre.allowDropThrough, blocksBullets: pre.blocksBullets, isCover: pre.isCover }, recordUndo) : false;
}

function registerCustomObject(obj, sel, recordUndo) {
  const list = getActivePlatformsList();
  syncCustomGeometry(obj);
  list.push(obj);
  syncPhysicsProvider();
  if (recordUndo) pushUndoSnapshot({ kind: 'custom_add', key: obj.id });
  collisionEditorState.dirtyIds.add(obj.id);
  collisionEditorState.selectedObjectKey = obj.id;
  collisionEditorState.selected = sel;
  collisionEditorState.lastStatusMsg = `DODANO ${obj.id}`;
  syncToolbarUI();
  return obj;
}

export function createCustomDrawnLine(x1, y1, x2, y2, opts = {}, recordUndo = true) {
  ensureBaselinesForArena();
  const presetKey = (opts.presetKey && COLLISION_PRESETS[opts.presetKey]) ? opts.presetKey : collisionEditorState.defaultLinePreset;
  const preset = COLLISION_PRESETS[presetKey] || COLLISION_PRESETS.ONEWAY;
  const thickness = clamp(Math.round(Number(opts.thickness || collisionEditorState.defaultLineThickness || 24)), 6, 200);
  collisionEditorState.customLineSeq++;
  const id = opts.id || `custom_line_${collisionEditorState.customLineSeq}`;
  const obj = {
    id, name: `Linia ${collisionEditorState.customLineSeq}`, type: 'custom_drawn_line',
    isCustomDrawn: true, customKind: 'line', isClosedPolygon: true, isGround: true, indestructible: true,
    lineStart: { x: Math.round(x1), y: Math.round(y1) }, lineEnd: { x: Math.round(x2), y: Math.round(y2) },
    lineThickness: thickness, polygon: [], surfacePoints: []
  };
  applyCollisionFlags(obj, opts.flags || preset);
  return registerCustomObject(obj, { kind: 'custom_line', id, sub: 'center', x: Math.round((obj.lineStart.x + obj.lineEnd.x) * 0.5), y: Math.round((obj.lineStart.y + obj.lineEnd.y) * 0.5), label: id }, recordUndo);
}

export function createCustomDrawnArc(x1, y1, cx, cy, x2, y2, opts = {}, recordUndo = true) {
  ensureBaselinesForArena();
  const presetKey = (opts.presetKey && COLLISION_PRESETS[opts.presetKey]) ? opts.presetKey : collisionEditorState.defaultLinePreset;
  const preset = COLLISION_PRESETS[presetKey] || COLLISION_PRESETS.ONEWAY;
  const thickness = clamp(Math.round(Number(opts.thickness || collisionEditorState.defaultLineThickness || 24)), 6, 200);
  const segments = clamp(Math.round(Number(opts.segments || collisionEditorState.defaultArcSegments || 6)), 2, 24);
  const start = { x: Math.round(x1), y: Math.round(y1) }, end = { x: Math.round(x2), y: Math.round(y2) };
  const ctrl = (cx != null && cy != null) ? { x: Math.round(cx), y: Math.round(cy) } : computeDefaultArcControlPoint(start, end);
  collisionEditorState.customLineSeq++;
  const id = opts.id || `custom_arc_${collisionEditorState.customLineSeq}`;
  const obj = {
    id, name: `Luk ${collisionEditorState.customLineSeq}`, type: 'custom_drawn_arc',
    isCustomDrawn: true, customKind: 'arc', isClosedPolygon: true, isGround: true, indestructible: true,
    arcStart: start, arcCtrl: ctrl, arcEnd: end, arcSegments: segments, lineThickness: thickness, polygon: [], surfacePoints: []
  };
  applyCollisionFlags(obj, opts.flags || preset);
  return registerCustomObject(obj, { kind: 'custom_arc', id, sub: 'ctrl', x: ctrl.x, y: ctrl.y, label: `${id} [C]` }, recordUndo);
}

export function createCustomDrawnPolyline(points, opts = {}, recordUndo = true) {
  if (!Array.isArray(points) || points.length < 2) return null;
  ensureBaselinesForArena();
  const presetKey = (opts.presetKey && COLLISION_PRESETS[opts.presetKey]) ? opts.presetKey : collisionEditorState.defaultLinePreset;
  const preset = COLLISION_PRESETS[presetKey] || COLLISION_PRESETS.ONEWAY;
  const thickness = clamp(Math.round(Number(opts.thickness || collisionEditorState.defaultLineThickness || 24)), 6, 200);
  collisionEditorState.customLineSeq++;
  const id = opts.id || `custom_poly_${collisionEditorState.customLineSeq}`;
  const cleanPts = points.map(pt => ({ x: Math.round(pt.x), y: Math.round(pt.y) }));
  const obj = {
    id, name: `Wstega ${collisionEditorState.customLineSeq}`, type: 'custom_drawn_polyline',
    isCustomDrawn: true, customKind: 'polyline', isClosedPolygon: true, isGround: true, indestructible: true,
    polyPoints: cleanPts, lineThickness: thickness, polygon: [], surfacePoints: []
  };
  applyCollisionFlags(obj, opts.flags || preset);
  return registerCustomObject(obj, { kind: 'poly', id, ptIdx: 0, x: cleanPts[0].x, y: cleanPts[0].y, label: `${id} [#0]` }, recordUndo);
}

export function createCustomDrawnPolygon(points, opts = {}, recordUndo = true) {
  if (!Array.isArray(points) || points.length < 3) return null;
  ensureBaselinesForArena();
  const presetKey = (opts.presetKey && COLLISION_PRESETS[opts.presetKey]) ? opts.presetKey : collisionEditorState.defaultLinePreset;
  const preset = COLLISION_PRESETS[presetKey] || COLLISION_PRESETS.SOLID;
  collisionEditorState.customLineSeq++;
  const id = opts.id || `custom_shape_${collisionEditorState.customLineSeq}`;
  const obj = {
    id, name: `Wielokat ${collisionEditorState.customLineSeq}`, type: 'custom_drawn_polygon',
    isCustomDrawn: true, customKind: 'polygon', isClosedPolygon: true, isGround: true, indestructible: true,
    polygon: ensureClockwisePolygon(points), surfacePoints: []
  };
  applyCollisionFlags(obj, opts.flags || preset);
  return registerCustomObject(obj, { kind: 'poly', id, ptIdx: 0, x: obj.polygon[0].x, y: obj.polygon[0].y, label: `${id} [#0]` }, recordUndo);
}

export function moveCustomLineHandle(platKey, sub, newX, newY, recordUndo = true) {
  const p = findPlatformByKey(platKey)?.plat;
  if (!p?.isCustomDrawn || !p.lineStart || !p.lineEnd) return false;
  if (recordUndo) pushUndoSnapshot(snapshotTarget('custom_line', platKey));
  const lim = getWorldLimits(), rx = Math.round(clamp(newX, lim.minX, lim.maxX)), ry = Math.round(clamp(newY, lim.minY, lim.maxY));
  if (sub === 'start') { p.lineStart.x = rx; p.lineStart.y = ry; }
  else if (sub === 'end') { p.lineEnd.x = rx; p.lineEnd.y = ry; }
  else if (sub === 'center') {
    const dx = Math.round(rx - (p.lineStart.x + p.lineEnd.x) * 0.5), dy = Math.round(ry - (p.lineStart.y + p.lineEnd.y) * 0.5);
    p.lineStart.x += dx; p.lineStart.y += dy; p.lineEnd.x += dx; p.lineEnd.y += dy;
  } else return false;
  syncCustomGeometry(p); syncPhysicsProvider(p); collisionEditorState.dirtyIds.add(platKey);
  return true;
}

export function moveCustomArcHandle(platKey, sub, newX, newY, recordUndo = true) {
  const p = findPlatformByKey(platKey)?.plat;
  if (!p?.isCustomDrawn || p.customKind !== 'arc') return false;
  if (recordUndo) pushUndoSnapshot(snapshotTarget('custom_arc', platKey));
  const lim = getWorldLimits(), rx = Math.round(clamp(newX, lim.minX, lim.maxX)), ry = Math.round(clamp(newY, lim.minY, lim.maxY));
  if (sub === 'start') { p.arcStart.x = rx; p.arcStart.y = ry; }
  else if (sub === 'ctrl') { p.arcCtrl.x = rx; p.arcCtrl.y = ry; }
  else if (sub === 'end') { p.arcEnd.x = rx; p.arcEnd.y = ry; }
  else if (sub === 'center') {
    const mx = (p.arcStart.x + p.arcEnd.x) * 0.5, my = (p.arcStart.y + p.arcEnd.y) * 0.5;
    const dx = Math.round(rx - mx), dy = Math.round(ry - my);
    p.arcStart.x += dx; p.arcStart.y += dy; p.arcCtrl.x += dx; p.arcCtrl.y += dy; p.arcEnd.x += dx; p.arcEnd.y += dy;
  } else return false;
  syncCustomGeometry(p); syncPhysicsProvider(p); collisionEditorState.dirtyIds.add(platKey);
  return true;
}

export function setCustomArcSegments(platKey, segments, recordUndo = true) {
  const p = findPlatformByKey(platKey)?.plat;
  if (!p?.isCustomDrawn || p.customKind !== 'arc') return false;
  if (recordUndo) pushUndoSnapshot(snapshotTarget('custom_arc', platKey));
  p.arcSegments = clamp(Math.round(Number(segments) || 6), 2, 24);
  syncCustomGeometry(p); syncPhysicsProvider(p); collisionEditorState.dirtyIds.add(platKey); syncToolbarUI();
  return true;
}

export function setCustomLineThickness(platKey, thickness, recordUndo = true) {
  const p = findPlatformByKey(platKey)?.plat;
  if (!p?.isCustomDrawn || p.customKind === 'polygon') return false;
  if (recordUndo) pushUndoSnapshot(snapshotTarget(p.customKind === 'arc' ? 'custom_arc' : (p.customKind === 'polyline' ? 'custom_polyline' : 'custom_line'), platKey));
  p.lineThickness = clamp(Math.round(Number(thickness) || 24), 6, 200);
  syncCustomGeometry(p); syncPhysicsProvider(p); collisionEditorState.dirtyIds.add(platKey); syncToolbarUI();
  return true;
}

export function deleteCustomDrawnLine(platKey, recordUndo = true) {
  const list = getActivePlatformsList(), idx = list.findIndex(p => p && getPlatformKey(p, 0) === platKey && p.isCustomDrawn);
  if (idx < 0) return false;
  const obj = list[idx];
  if (recordUndo) pushUndoSnapshot({ kind: 'custom_del', key: platKey, index: idx, obj });
  list.splice(idx, 1);
  collisionEditorState.dirtyIds.delete(platKey);
  if (collisionEditorState.selectedObjectKey === platKey) { collisionEditorState.selected = null; collisionEditorState.selectedObjectKey = null; }
  syncPhysicsProvider();
  collisionEditorState.lastStatusMsg = `USUNIETO ${platKey}`;
  syncToolbarUI();
  return true;
}

export function deleteCollisionObject(platKey, recordUndo = true) {
  ensureBaselinesForArena();
  const p = findPlatformByKey(platKey)?.plat;
  if (!p) return false;
  if (p.isCustomDrawn) return deleteCustomDrawnLine(platKey, recordUndo);
  if (recordUndo) {
    pushUndoSnapshot({
      kind: 'existing_del', key: platKey, flags: readCollisionFlags(p),
      prevSolid: p.solid, prevIsPlatform: p.isPlatform, prevIntact: p.intact,
      prevDeleted: !!p.deletedByEditor, wasDirty: collisionEditorState.dirtyIds.has(platKey)
    });
  }
  p.deletedByEditor = true;
  p.blocksMovement = false;
  p.blocksBullets = false;
  p.solid = false;
  p.isPlatform = false;
  p.intact = false;
  syncPhysicsProvider(p);
  collisionEditorState.dirtyIds.add(platKey);
  if (collisionEditorState.selectedObjectKey === platKey) { collisionEditorState.selected = null; collisionEditorState.selectedObjectKey = null; }
  collisionEditorState.lastStatusMsg = `USUNIETO ${platKey}`;
  syncToolbarUI();
  return true;
}

export function moveMountainVertex(mountainId, polyIdx, newX, newY, recordUndo = true) {
  ensureBaselinesForArena();
  const m = getMountainById(mountainId);
  if (!m || polyIdx < 0 || polyIdx >= m.polygon.length) return false;
  if (recordUndo) pushUndoSnapshot(snapshotTarget('mountain', mountainId));
  m.polygon[polyIdx].x = Math.round(clamp(newX, -200, 4200)); m.polygon[polyIdx].y = Math.round(clamp(newY, -100, 3960));
  if (polyIdx < (m.surfacePoints?.length || 0)) m.surfacePoints[polyIdx] = m.polygon[polyIdx];
  recomputePolygonBounds(m); collisionEditorState.dirtyIds.add(mountainId);
  return true;
}

export function insertMountainVertex(mountainId, edgeIdx, newX, newY, recordUndo = true) {
  ensureBaselinesForArena();
  const m = getMountainById(mountainId);
  if (!m || edgeIdx < 0 || edgeIdx >= m.polygon.length) return false;
  if (recordUndo) pushUndoSnapshot(snapshotTarget('mountain', mountainId));
  const pt = { x: Math.round(clamp(newX, -200, 4200)), y: Math.round(clamp(newY, -100, 3960)) };
  m.polygon.splice(edgeIdx + 1, 0, pt);
  if (edgeIdx < (m.surfacePoints?.length || 0) - 1) m.surfacePoints.splice(edgeIdx + 1, 0, pt);
  recomputePolygonBounds(m); collisionEditorState.dirtyIds.add(mountainId);
  return true;
}

export function deleteMountainVertex(mountainId, polyIdx, recordUndo = true) {
  ensureBaselinesForArena();
  const m = getMountainById(mountainId);
  if (!m || polyIdx < 0 || polyIdx >= m.polygon.length || m.polygon.length <= 4) return false;
  const sLen = m.surfacePoints?.length || 0, isSurf = polyIdx < sLen;
  if (isSurf && sLen <= 3) return false;
  if (recordUndo) pushUndoSnapshot(snapshotTarget('mountain', mountainId));
  m.polygon.splice(polyIdx, 1); if (isSurf) m.surfacePoints.splice(polyIdx, 1);
  recomputePolygonBounds(m); collisionEditorState.dirtyIds.add(mountainId);
  return true;
}

export function moveVineHandle(vineId, handleKind, newX, newY, recordUndo = true) {
  const ch = getVineById(vineId);
  if (!ch) return false;
  if (recordUndo) pushUndoSnapshot(snapshotTarget('vine', vineId));
  const rx = Math.round(clamp(newX, 0, 4000)), ry = Math.round(clamp(newY, 0, 3920));
  if (handleKind === 'start') { ch.x1 = rx; ch.y1 = ry; }
  else if (handleKind === 'end') { ch.x2 = rx; ch.y2 = ry; }
  else if (handleKind === 'sag') { ch.sag = Math.round(clamp(ry - (ch.y1 + ch.y2) * 0.5, -120, 260)); }
  else return false;
  recomputeVineChain(ch); collisionEditorState.dirtyIds.add(vineId);
  return true;
}

export function movePlatformPolyVertex(platKey, ptIdx, newX, newY, recordUndo = true) {
  ensureBaselinesForArena();
  const p = findPlatformByKey(platKey)?.plat;
  if (!p) return false;
  const isPl = p.customKind === 'polyline' && Array.isArray(p.polyPoints);
  const arr = isPl ? p.polyPoints : ((Array.isArray(p.polygon) && p.polygon.length >= 3) ? p.polygon : p.surfacePoints);
  if (!Array.isArray(arr) || ptIdx < 0 || ptIdx >= arr.length) return false;
  if (recordUndo) pushUndoSnapshot(snapshotTarget(isPl ? 'custom_polyline' : 'poly', platKey));
  const lim = getWorldLimits();
  arr[ptIdx].x = Math.round(clamp(newX, lim.minX, lim.maxX)); arr[ptIdx].y = Math.round(clamp(newY, lim.minY, lim.maxY));
  if (p.isCustomDrawn) syncCustomGeometry(p); else recomputePolygonBounds(p);
  syncPhysicsProvider(p); collisionEditorState.dirtyIds.add(platKey);
  return true;
}

export function insertPlatformPolyVertex(platKey, edgeIdx, newX, newY, recordUndo = true) {
  ensureBaselinesForArena();
  const p = findPlatformByKey(platKey)?.plat;
  if (!p) return false;
  const isPl = p.customKind === 'polyline' && Array.isArray(p.polyPoints);
  const arr = isPl ? p.polyPoints : ((Array.isArray(p.polygon) && p.polygon.length >= 3) ? p.polygon : p.surfacePoints);
  if (!Array.isArray(arr) || edgeIdx < 0 || edgeIdx >= arr.length) return false;
  if (recordUndo) pushUndoSnapshot(snapshotTarget(isPl ? 'custom_polyline' : 'poly', platKey));
  const lim = getWorldLimits(), pt = { x: Math.round(clamp(newX, lim.minX, lim.maxX)), y: Math.round(clamp(newY, lim.minY, lim.maxY)) };
  arr.splice(edgeIdx + 1, 0, pt);
  if (!isPl && arr === p.polygon && Array.isArray(p.surfacePoints) && edgeIdx < p.surfacePoints.length - 1) p.surfacePoints.splice(edgeIdx + 1, 0, pt);
  if (p.isCustomDrawn) syncCustomGeometry(p); else recomputePolygonBounds(p);
  syncPhysicsProvider(p); collisionEditorState.dirtyIds.add(platKey);
  return true;
}

export function deletePlatformPolyVertex(platKey, ptIdx, recordUndo = true) {
  ensureBaselinesForArena();
  const p = findPlatformByKey(platKey)?.plat;
  if (!p) return false;
  const isPl = p.customKind === 'polyline' && Array.isArray(p.polyPoints);
  const arr = isPl ? p.polyPoints : ((Array.isArray(p.polygon) && p.polygon.length >= 3) ? p.polygon : p.surfacePoints);
  if (!Array.isArray(arr) || ptIdx < 0 || ptIdx >= arr.length || arr.length <= (isPl ? 2 : (arr === p.polygon ? 4 : 3))) return false;
  if (recordUndo) pushUndoSnapshot(snapshotTarget(isPl ? 'custom_polyline' : 'poly', platKey));
  arr.splice(ptIdx, 1);
  if (!isPl && arr === p.polygon && Array.isArray(p.surfacePoints) && ptIdx < p.surfacePoints.length) p.surfacePoints.splice(ptIdx, 1);
  if (p.isCustomDrawn) syncCustomGeometry(p); else recomputePolygonBounds(p);
  syncPhysicsProvider(p); collisionEditorState.dirtyIds.add(platKey);
  return true;
}

export function moveRectHandle(platKey, handleKind, newX, newY, recordUndo = true) {
  ensureBaselinesForArena();
  const p = findPlatformByKey(platKey)?.plat;
  if (!p) return false;
  if (recordUndo) pushUndoSnapshot(snapshotTarget('rect', platKey));
  const rx = Math.round(newX), ry = Math.round(newY);
  let x = p.x, y = p.y, w = p.w ?? p.width ?? 40, h = p.h ?? p.height ?? 20;
  const right = x + w, bottom = y + h;
  if (handleKind === 'center') { x = Math.round(rx - w * 0.5); y = Math.round(ry - h * 0.5); }
  else if (handleKind === 'nw') { x = Math.min(rx, right - MIN_RECT_SIZE); y = Math.min(ry, bottom - MIN_RECT_SIZE); w = right - x; h = bottom - y; }
  else if (handleKind === 'ne') { w = Math.max(MIN_RECT_SIZE, rx - x); y = Math.min(ry, bottom - MIN_RECT_SIZE); h = bottom - y; }
  else if (handleKind === 'se') { w = Math.max(MIN_RECT_SIZE, rx - x); h = Math.max(MIN_RECT_SIZE, ry - y); }
  else if (handleKind === 'sw') { x = Math.min(rx, right - MIN_RECT_SIZE); w = right - x; h = Math.max(MIN_RECT_SIZE, ry - y); }
  else return false;
  p.x = Math.round(x); p.y = Math.round(y); p.w = Math.round(w); p.h = Math.round(h);
  if ('width' in p) p.width = p.w; if ('height' in p) p.height = p.h;
  syncPhysicsProvider(p); collisionEditorState.dirtyIds.add(platKey);
  return true;
}

export function generateAgentCollisionLog() {
  ensureBaselinesForArena();
  const arenaKey = getActiveCollisionArenaKey(), curArena = (typeof getActiveArena === 'function') ? getActiveArena() : null;
  return formatAgentCollisionLog({
    arenaKey, arenaId: curArena?.id || arenaKey.toLowerCase(),
    targetFile: ARENA_LAYOUT_FILES[arenaKey] || 'js/arenas/arena2/layout.js',
    list: getActivePlatformsList(), baselines: _baselines, readCollisionFlags, getPlatformKey
  });
}

export function exportModifiedCoords(includeAll = false) {
  const arenaKey = getActiveCollisionArenaKey(), dirty = collisionEditorState.dirtyIds, useAll = includeAll || dirty.size === 0;
  const out = [`// ARENA: ${arenaKey} - Eksport kordynatow z Edytora Kolizji`];
  if (hasActiveClosedPolygons()) {
    const polys = getActivePolygonPlatforms(), mtns = useAll ? polys : polys.filter(m => dirty.has(m.id));
    for (const m of mtns) {
      const fmt = (arr) => arr.map(p => `  { x: ${Math.round(p.x)}, y: ${Math.round(p.y)} }`).join(',\n');
      const sLen = Array.isArray(m.surfacePoints) ? m.surfacePoints.length : 0;
      out.push(`\n// GORA: ${m.id} (${m.name || m.id})`);
      if (sLen > 0) out.push(`topPoints: [\n${fmt(m.surfacePoints)}\n],\nrestPolygonPoints: [\n${fmt(m.polygon.slice(sLen))}\n]`);
      else out.push(`polygon: [\n${fmt(m.polygon)}\n]`);
    }
    if (arenaKey === 'ARENA_1') {
      const vines = useAll ? ARENA_1_VINE_CHAINS : ARENA_1_VINE_CHAINS.filter(v => dirty.has(v.id));
      for (const v of vines) out.push(`\n// LIANA: ${v.id}\n{ id: '${v.id}', start: { x: ${Math.round(v.x1)}, y: ${Math.round(v.y1)} }, end: { x: ${Math.round(v.x2)}, y: ${Math.round(v.y2)} }, sag: ${Math.round(v.sag)} }`);
      return out.join('\n');
    }
  }
  const list = getActivePlatformsList();
  for (let i = 0; i < list.length; i++) {
    const p = list[i], key = p ? getPlatformKey(p, i) : '';
    if (!p || p.deletedByEditor || (p.isClosedPolygon && hasActiveClosedPolygons()) || (!useAll && !dirty.has(key))) continue;
    const hasPoly = Array.isArray(p.polygon) && p.polygon.length >= 3, hasSurf = Array.isArray(p.surfacePoints) && p.surfacePoints.length >= 2;
    if (hasPoly || hasSurf) {
      out.push(`\n// OBIEKT #${i}: ${key}`);
      if (hasSurf) out.push(`surfacePoints: [ ${fmtPtsInline(p.surfacePoints)} ],`);
      if (hasPoly) out.push(`polygon: [ ${fmtPtsInline(p.polygon)} ]`);
    } else {
      out.push(`{ index: ${i}, id: '${key}', x: ${Math.round(p.x)}, y: ${Math.round(p.y)}, w: ${Math.round(p.w ?? p.width ?? 0)}, h: ${Math.round(p.h ?? p.height ?? 0)}, dropThrough: ${!!(p.dropThrough || p.isDropThrough || p.oneWay)}, isCover: ${!!p.isCover} },`);
    }
  }
  return out.join('\n');
}

export function setCollisionSnapEnabled(flag) {
  collisionEditorState.snapEnabled = !!flag;
  if (!collisionEditorState.snapEnabled) collisionEditorState.snapTarget = null;
  syncToolbarUI();
  return collisionEditorState.snapEnabled;
}

export function resolveSnapPoint(wx, wy, excludeKey = null, extraPoints = null) {
  if (!collisionEditorState.snapEnabled) { collisionEditorState.snapTarget = null; return { x: Math.round(wx), y: Math.round(wy), snapped: false }; }
  const zoom = (camera && camera.zoom) ? camera.zoom : 1;
  const hitR = SNAP_RADIUS_PX / Math.max(0.2, zoom);
  const snap = findSnapTarget(wx, wy, hitR, getActivePlatformsList(), getPlatformKey, excludeKey, extraPoints);
  collisionEditorState.snapTarget = snap;
  return snap ? { x: snap.x, y: snap.y, snapped: true, sourceKey: snap.sourceKey } : { x: Math.round(wx), y: Math.round(wy), snapped: false };
}

function screenToWorld(clientX, clientY) {
  const rect = _boundCanvas ? _boundCanvas.getBoundingClientRect() : { left: 0, top: 0 }, zoom = (camera && camera.zoom) ? camera.zoom : 1;
  return { x: (camera ? camera.x : 0) + (clientX - rect.left) / zoom, y: (camera ? camera.y : 0) + (clientY - rect.top) / zoom };
}

function findObjectAtWorldPos(wx, wy) {
  const list = getActivePlatformsList();
  for (let i = list.length - 1; i >= 0; i--) {
    const p = list[i];
    if (!p || p.deletedByEditor || p.intact === false || p.destroyed) continue;
    const key = getPlatformKey(p, i);
    if (Array.isArray(p.polygon) && p.polygon.length >= 3) {
      const b = p._polyBounds;
      if (b && (wx < b.minX || wx > b.maxX || wy < b.minY || wy > b.maxY)) continue;
      if (pointInPolygon(wx, wy, p.polygon)) {
        const kind = p.isCustomDrawn ? (p.customKind === 'arc' ? 'custom_arc' : (p.customKind === 'line' ? 'custom_line' : 'poly'))
          : (hasActiveClosedPolygons() && p.isClosedPolygon ? 'mountain' : 'poly');
        return { kind, id: key, x: Math.round(wx), y: Math.round(wy), label: key };
      }
    } else if (typeof p.x === 'number' && typeof p.y === 'number') {
      const w = p.w ?? p.width ?? 0, h = p.h ?? p.height ?? 0;
      if (w > 0 && h > 0 && wx >= p.x && wx <= p.x + w && wy >= p.y && wy <= p.y + h) return { kind: 'rect', id: key, sub: 'center', x: Math.round(p.x + w * 0.5), y: Math.round(p.y + h * 0.5), label: key };
    }
  }
  return null;
}

function findNearestHandle(wx, wy, hitR) {
  const arenaKey = getActiveCollisionArenaKey();
  let best = null, bestDist = hitR;
  const pick = (cand) => { const d = Math.hypot(wx - cand.x, wy - cand.y); if (d <= bestDist) { bestDist = d; best = cand; } };
  if (arenaKey === 'ARENA_1') {
    for (const v of ARENA_1_VINE_CHAINS) {
      pick({ kind: 'vine', id: v.id, sub: 'start', x: v.x1, y: v.y1, label: `${v.id} [START]` });
      pick({ kind: 'vine', id: v.id, sub: 'end', x: v.x2, y: v.y2, label: `${v.id} [END]` });
      pick({ kind: 'vine', id: v.id, sub: 'sag', x: (v.x1 + v.x2) * 0.5, y: (v.y1 + v.y2) * 0.5 + v.sag, label: `${v.id} [SAG]` });
    }
  }
  const list = getActivePlatformsList();
  for (let i = 0; i < list.length; i++) {
    const p = list[i];
    if (!p || p.deletedByEditor || p.intact === false || p.destroyed) continue;
    const key = getPlatformKey(p, i);
    if (p.isCustomDrawn && p.customKind === 'arc' && p.arcStart && p.arcCtrl && p.arcEnd) {
      pick({ kind: 'custom_arc', id: key, sub: 'start', x: p.arcStart.x, y: p.arcStart.y, label: `${key} [A]` });
      pick({ kind: 'custom_arc', id: key, sub: 'ctrl', x: p.arcCtrl.x, y: p.arcCtrl.y, label: `${key} [C]` });
      pick({ kind: 'custom_arc', id: key, sub: 'end', x: p.arcEnd.x, y: p.arcEnd.y, label: `${key} [B]` });
      pick({ kind: 'custom_arc', id: key, sub: 'center', x: (p.arcStart.x + p.arcEnd.x) * 0.5, y: (p.arcStart.y + p.arcEnd.y) * 0.5, label: `${key} [MID]` });
      continue;
    }
    if (p.isCustomDrawn && p.lineStart && p.lineEnd) {
      pick({ kind: 'custom_line', id: key, sub: 'start', x: p.lineStart.x, y: p.lineStart.y, label: `${key} [A]` });
      pick({ kind: 'custom_line', id: key, sub: 'end', x: p.lineEnd.x, y: p.lineEnd.y, label: `${key} [B]` });
      pick({ kind: 'custom_line', id: key, sub: 'center', x: (p.lineStart.x + p.lineEnd.x) * 0.5, y: (p.lineStart.y + p.lineEnd.y) * 0.5, label: `${key} [MID]` });
      continue;
    }
    const pts = (p.customKind === 'polyline' && Array.isArray(p.polyPoints)) ? p.polyPoints
      : ((Array.isArray(p.polygon) && p.polygon.length >= 3) ? p.polygon : (Array.isArray(p.surfacePoints) && p.surfacePoints.length >= 2 ? p.surfacePoints : null));
    if (pts) {
      const b = p._polyBounds;
      if (b && p.customKind !== 'polyline' && (wx < b.minX - hitR || wx > b.maxX + hitR || wy < b.minY - hitR || wy > b.maxY + hitR)) continue;
      const isMtn = hasActiveClosedPolygons() && arenaKey === 'ARENA_1' && p.isClosedPolygon, sLen = p.surfacePoints?.length || 0;
      for (let k = 0; k < pts.length; k++) {
        pick(isMtn ? { kind: 'mountain', id: key, polyIdx: k, x: pts[k].x, y: pts[k].y, label: `${key} [${k < sLen ? 'S' : 'P'}#${k}]` }
          : { kind: 'poly', id: key, ptIdx: k, x: pts[k].x, y: pts[k].y, label: `${key} [#${k}]` });
      }
    } else if (typeof p.x === 'number' && typeof p.y === 'number') {
      const w = p.w ?? p.width ?? 0, h = p.h ?? p.height ?? 0;
      if (w <= 0 || h <= 0 || w > 12000 || h > 12000) continue;
      for (const [sub, x, y] of [['nw', p.x, p.y], ['ne', p.x + w, p.y], ['se', p.x + w, p.y + h], ['sw', p.x, p.y + h], ['center', p.x + w * 0.5, p.y + h * 0.5]]) {
        pick({ kind: 'rect', id: key, sub, x, y, label: `${key} [${sub.toUpperCase()}]` });
      }
    }
  }
  return best;
}

function findNearestPolyEdge(wx, wy, hitR) {
  let best = null, bestDist = hitR;
  const list = getActivePlatformsList();
  for (let i = 0; i < list.length; i++) {
    const p = list[i];
    if (!p || p.deletedByEditor || (p.isCustomDrawn && p.customKind !== 'polygon' && p.customKind !== 'polyline')) continue;
    const key = getPlatformKey(p, i), isPl = p.customKind === 'polyline' && Array.isArray(p.polyPoints);
    const closed = !isPl && Array.isArray(p.polygon) && p.polygon.length >= 3;
    const pts = isPl ? p.polyPoints : (closed ? p.polygon : (Array.isArray(p.surfacePoints) && p.surfacePoints.length >= 2 ? p.surfacePoints : null));
    if (!pts) continue;
    const kind = (hasActiveClosedPolygons() && getActiveCollisionArenaKey() === 'ARENA_1' && p.isClosedPolygon) ? 'mountain' : 'poly';
    const n = pts.length, edgeCount = closed ? n : (n - 1);
    for (let k = 0; k < edgeCount; k++) {
      const a = pts[k], c = pts[(k + 1) % n], vx = c.x - a.x, vy = c.y - a.y, lenSq = vx * vx + vy * vy;
      if (lenSq < 1) continue;
      const t = clamp(((wx - a.x) * vx + (wy - a.y) * vy) / lenSq, 0, 1), px = a.x + vx * t, py = a.y + vy * t, d = Math.hypot(wx - px, wy - py);
      if (d <= bestDist) { bestDist = d; best = { kind, id: key, edgeIdx: k, x: px, y: py }; }
    }
  }
  return best;
}

function finishPolyDrawing(asPolygon) {
  const pts = collisionEditorState.pendingPolyPoints;
  if (asPolygon && pts.length >= 3) createCustomDrawnPolygon(pts, {}, true);
  else if (!asPolygon && pts.length >= 2) createCustomDrawnPolyline(pts, {}, true);
  else return false;
  collisionEditorState.pendingPolyPoints = [];
  collisionEditorState.hoverWorld = null;
  collisionEditorState.snapTarget = null;
  setCollisionEditorMode('MOVE');
  return true;
}

function onPointerDown(e) {
  if (!collisionEditorState.enabled) return;
  e.stopImmediatePropagation(); e.preventDefault();
  syncArenaChangeIfNeeded(); ensureBaselinesForArena();
  const zoom = (camera && camera.zoom) ? camera.zoom : 1;
  const hitWorld = ((e.pointerType === 'touch') ? TOUCH_HIT_RADIUS_PX : MOUSE_HIT_RADIUS_PX) / Math.max(0.2, zoom);
  const wPos = screenToWorld(e.clientX, e.clientY), mode = collisionEditorState.mode;

  if (mode === 'DRAW_LINE') {
    const sp = resolveSnapPoint(wPos.x, wPos.y);
    if (!collisionEditorState.pendingLineStart) {
      collisionEditorState.pendingLineStart = { x: sp.x, y: sp.y }; collisionEditorState.hoverWorld = { x: sp.x, y: sp.y };
      collisionEditorState.lastStatusMsg = `PKT A (${sp.x}, ${sp.y}) - KLIKNIJ PKT B`; syncToolbarUI();
    } else {
      const a = collisionEditorState.pendingLineStart;
      collisionEditorState.pendingLineStart = null; collisionEditorState.hoverWorld = null; collisionEditorState.snapTarget = null;
      if (Math.hypot(sp.x - a.x, sp.y - a.y) >= 4) createCustomDrawnLine(a.x, a.y, sp.x, sp.y, {}, true);
      else { collisionEditorState.lastStatusMsg = 'ODCINEK ZBYT KROTKI'; syncToolbarUI(); }
    }
    return;
  }
  if (mode === 'DRAW_ARC') {
    const sp = resolveSnapPoint(wPos.x, wPos.y);
    if (!collisionEditorState.pendingArcStart) {
      collisionEditorState.pendingArcStart = { x: sp.x, y: sp.y }; collisionEditorState.hoverWorld = { x: sp.x, y: sp.y };
      collisionEditorState.lastStatusMsg = `LUK A (${sp.x}, ${sp.y}) - KLIKNIJ PKT B`; syncToolbarUI();
    } else {
      const a = collisionEditorState.pendingArcStart;
      collisionEditorState.pendingArcStart = null; collisionEditorState.hoverWorld = null; collisionEditorState.snapTarget = null;
      if (Math.hypot(sp.x - a.x, sp.y - a.y) >= 8) {
        createCustomDrawnArc(a.x, a.y, null, null, sp.x, sp.y, {}, true);
        setCollisionEditorMode('MOVE');
      } else { collisionEditorState.lastStatusMsg = 'LUK ZBYT KROTKI'; syncToolbarUI(); }
    }
    return;
  }
  if (mode === 'DRAW_POLY') {
    const sp = resolveSnapPoint(wPos.x, wPos.y, null, collisionEditorState.pendingPolyPoints);
    collisionEditorState.pendingPolyPoints.push({ x: sp.x, y: sp.y });
    collisionEditorState.hoverWorld = { x: sp.x, y: sp.y };
    collisionEditorState.lastStatusMsg = `KSZTALT: ${collisionEditorState.pendingPolyPoints.length} PKT`;
    syncToolbarUI();
    return;
  }
  if (mode === 'ADD') {
    const edge = findNearestPolyEdge(wPos.x, wPos.y, hitWorld * 1.15);
    const ok = edge && (edge.kind === 'mountain' ? insertMountainVertex(edge.id, edge.edgeIdx, wPos.x, wPos.y, true) : insertPlatformPolyVertex(edge.id, edge.edgeIdx, wPos.x, wPos.y, true));
    if (ok) { collisionEditorState.selected = { kind: edge.kind, id: edge.id, x: Math.round(wPos.x), y: Math.round(wPos.y), label: `${edge.id} [+PKT]` }; collisionEditorState.selectedObjectKey = edge.id; syncToolbarUI(); }
    return;
  }
  const hit = findNearestHandle(wPos.x, wPos.y, hitWorld);
  if (mode === 'DEL') {
    if (hit?.kind === 'custom_line' || hit?.kind === 'custom_arc') deleteCollisionObject(hit.id, true);
    else if (hit && (hit.kind === 'mountain' || hit.kind === 'poly')) {
      if (hit.kind === 'mountain') deleteMountainVertex(hit.id, hit.polyIdx, true); else deletePlatformPolyVertex(hit.id, hit.ptIdx, true);
      collisionEditorState.selected = null; syncToolbarUI();
    }
    return;
  }
  if (hit) {
    pushUndoSnapshot(snapshotTarget(hit.kind, hit.id));
    collisionEditorState.dragging = { ...hit, pointerId: e.pointerId };
    collisionEditorState.selected = { ...hit }; collisionEditorState.selectedObjectKey = hit.id;
    syncToolbarUI();
    try { _boundCanvas?.setPointerCapture(e.pointerId); } catch (_) {}
  } else if (collisionEditorState.freeCamera) {
    collisionEditorState.panning = { pointerId: e.pointerId, startClientX: e.clientX, startClientY: e.clientY, startCamX: camera.x, startCamY: camera.y };
    try { _boundCanvas?.setPointerCapture(e.pointerId); } catch (_) {}
  } else {
    const picked = findObjectAtWorldPos(wPos.x, wPos.y);
    collisionEditorState.selected = picked; collisionEditorState.selectedObjectKey = picked ? picked.id : null; syncToolbarUI();
  }
}

function onPointerMove(e) {
  if (!collisionEditorState.enabled) return;
  const mode = collisionEditorState.mode;
  if (mode === 'DRAW_LINE' || mode === 'DRAW_ARC' || mode === 'DRAW_POLY') {
    const w = screenToWorld(e.clientX, e.clientY);
    const sp = resolveSnapPoint(w.x, w.y, null, mode === 'DRAW_POLY' ? collisionEditorState.pendingPolyPoints : null);
    collisionEditorState.hoverWorld = { x: sp.x, y: sp.y };
  }
  const drag = collisionEditorState.dragging, pan = collisionEditorState.panning;
  if (!drag && !pan) return;
  e.stopImmediatePropagation(); e.preventDefault();
  if (drag && drag.pointerId === e.pointerId) {
    const wPos = screenToWorld(e.clientX, e.clientY);
    const isEndpt = drag.sub !== 'center' && drag.sub !== 'ctrl';
    const sp = isEndpt ? resolveSnapPoint(wPos.x, wPos.y, drag.id) : { x: wPos.x, y: wPos.y };
    if (drag.kind === 'custom_line') {
      moveCustomLineHandle(drag.id, drag.sub, sp.x, sp.y, false);
      const p = findPlatformByKey(drag.id)?.plat;
      if (p) { drag.x = drag.sub === 'start' ? p.lineStart.x : (drag.sub === 'end' ? p.lineEnd.x : Math.round((p.lineStart.x + p.lineEnd.x) * 0.5)); drag.y = drag.sub === 'start' ? p.lineStart.y : (drag.sub === 'end' ? p.lineEnd.y : Math.round((p.lineStart.y + p.lineEnd.y) * 0.5)); }
    } else if (drag.kind === 'custom_arc') {
      moveCustomArcHandle(drag.id, drag.sub, sp.x, sp.y, false);
      const p = findPlatformByKey(drag.id)?.plat;
      if (p) {
        drag.x = drag.sub === 'start' ? p.arcStart.x : (drag.sub === 'ctrl' ? p.arcCtrl.x : (drag.sub === 'end' ? p.arcEnd.x : Math.round((p.arcStart.x + p.arcEnd.x) * 0.5)));
        drag.y = drag.sub === 'start' ? p.arcStart.y : (drag.sub === 'ctrl' ? p.arcCtrl.y : (drag.sub === 'end' ? p.arcEnd.y : Math.round((p.arcStart.y + p.arcEnd.y) * 0.5)));
      }
    } else if (drag.kind === 'mountain') {
      moveMountainVertex(drag.id, drag.polyIdx, sp.x, sp.y, false);
      const pt = getMountainById(drag.id)?.polygon[drag.polyIdx]; if (pt) { drag.x = pt.x; drag.y = pt.y; }
    } else if (drag.kind === 'vine') {
      moveVineHandle(drag.id, drag.sub, sp.x, sp.y, false);
      const ch = getVineById(drag.id);
      if (ch) { drag.x = drag.sub === 'start' ? ch.x1 : (drag.sub === 'end' ? ch.x2 : (ch.x1 + ch.x2) * 0.5); drag.y = drag.sub === 'start' ? ch.y1 : (drag.sub === 'end' ? ch.y2 : (ch.y1 + ch.y2) * 0.5 + ch.sag); }
    } else if (drag.kind === 'poly') {
      movePlatformPolyVertex(drag.id, drag.ptIdx, sp.x, sp.y, false);
      const pl = findPlatformByKey(drag.id)?.plat;
      const arr = (pl?.customKind === 'polyline' && Array.isArray(pl.polyPoints)) ? pl.polyPoints : (pl?.polygon || pl?.surfacePoints);
      if (arr?.[drag.ptIdx]) { drag.x = arr[drag.ptIdx].x; drag.y = arr[drag.ptIdx].y; }
    } else if (drag.kind === 'rect') {
      moveRectHandle(drag.id, drag.sub, sp.x, sp.y, false); drag.x = Math.round(sp.x); drag.y = Math.round(sp.y);
    }
    collisionEditorState.selected = { ...drag };
  } else if (pan && pan.pointerId === e.pointerId) {
    const zoom = (camera && camera.zoom) ? camera.zoom : 1, lim = getWorldLimits();
    camera.x = clamp(pan.startCamX - (e.clientX - pan.startClientX) / zoom, lim.minX, lim.maxX - (camera.viewWidth || 1000));
    camera.y = clamp(pan.startCamY - (e.clientY - pan.startClientY) / zoom, lim.minY, lim.maxY - (camera.viewHeight || 600));
  }
}

function onPointerUp(e) {
  if (!collisionEditorState.enabled) return;
  const pan = collisionEditorState.panning, drag = collisionEditorState.dragging;
  if (drag || pan) { e.stopImmediatePropagation(); e.preventDefault(); try { _boundCanvas?.releasePointerCapture(e.pointerId); } catch (_) {} }
  if (pan && Math.hypot(e.clientX - pan.startClientX, e.clientY - pan.startClientY) < 6) {
    const wPos = screenToWorld(e.clientX, e.clientY), picked = findObjectAtWorldPos(wPos.x, wPos.y);
    collisionEditorState.selected = picked; collisionEditorState.selectedObjectKey = picked ? picked.id : null;
  }
  collisionEditorState.dragging = null; collisionEditorState.panning = null; collisionEditorState.snapTarget = null; syncToolbarUI();
}

function onEditorKeyDown(e) {
  if (!collisionEditorState.enabled || e.key !== 'Escape') return;
  collisionEditorState.pendingLineStart = null; collisionEditorState.pendingArcStart = null;
  collisionEditorState.pendingPolyPoints = []; collisionEditorState.hoverWorld = null; collisionEditorState.snapTarget = null;
  setCollisionEditorMode('MOVE');
}

function blockTouchInCapture(e) { if (collisionEditorState.enabled) { e.stopImmediatePropagation(); e.preventDefault(); } }

function applyBotAndPlayerProtection(freeze) {
  if (typeof window === 'undefined') return;
  const bots = (typeof window.getActiveBots === 'function') ? window.getActiveBots() : (window.bot ? [window.bot] : []);
  if (freeze) {
    if (!_savedBotFrozen) _savedBotFrozen = bots.map(b => ({ ref: b, frozen: !!b?.frozen }));
    for (const b of bots) if (b) b.frozen = true;
    if (window.player && _savedSpawnProt === null) { _savedSpawnProt = window.player.spawnProtectionTimer || 0; window.player.spawnProtectionTimer = 9999; }
  } else {
    if (Array.isArray(_savedBotFrozen)) { for (const x of _savedBotFrozen) if (x.ref) x.ref.frozen = x.frozen; _savedBotFrozen = null; }
    if (window.player && _savedSpawnProt !== null) { window.player.spawnProtectionTimer = _savedSpawnProt; _savedSpawnProt = null; }
  }
}

function syncArenaChangeIfNeeded() {
  const curKey = getActiveCollisionArenaKey();
  if (collisionEditorState.arenaKey !== curKey) {
    Object.assign(collisionEditorState, { arenaKey: curKey, selected: null, selectedObjectKey: null, dragging: null, panning: null, pendingLineStart: null, pendingArcStart: null, pendingPolyPoints: [], hoverWorld: null, snapTarget: null });
    collisionEditorState.dirtyIds.clear(); collisionEditorState.undoStack.length = 0;
    ensureBaselinesForArena(); syncToolbarUI();
  }
}

export function onCollisionEditorArenaSwitch() {
  syncArenaChangeIfNeeded();
  if (collisionEditorState.enabled) setCollisionEditorEnabled(false);
  if (collisionEditorState.previewEnabled) setArena1DebugCollisions(getActiveCollisionArenaKey() === 'ARENA_1');
  notifySyncCallbacks();
}

const notifySyncCallbacks = () => _syncUICallbacks.forEach(cb => { try { cb(); } catch (_) {} });
export function registerCollisionEditorSync(cb) { if (typeof cb === 'function') _syncUICallbacks.add(cb); }
export function isCollisionPreviewEnabled() { return !!collisionEditorState.previewEnabled; }
export function isCollisionEditorEnabled() { return !!collisionEditorState.enabled; }

function syncGlobalOverlayHook() {
  if (typeof window === 'undefined') return;
  const active = collisionEditorState.previewEnabled || collisionEditorState.enabled;
  window._drawUniversalCollisionOverlay = active ? drawUniversalCollisionOverlay : null;
  window._drawArena1CollisionEditorOverlay = collisionEditorState.enabled ? drawCollisionEditorHandles : null;
  window._arena1EditorFreeCam = collisionEditorState.enabled && collisionEditorState.freeCamera;
  window._collisionEditorFreeCam = window._arena1EditorFreeCam;
  window.DEBUG_COLLIDERS = active;
}

if (typeof window !== 'undefined') {
  window._syncUniversalCollisionPreview = (val) => { collisionEditorState.previewEnabled = !!val; setArena1DebugCollisions(!!val); syncGlobalOverlayHook(); notifySyncCallbacks(); };
}

export function setCollisionPreviewEnabled(flag) {
  collisionEditorState.previewEnabled = !!flag; setArena1DebugCollisions(!!flag); syncGlobalOverlayHook(); notifySyncCallbacks();
  return collisionEditorState.previewEnabled;
}
export function toggleCollisionPreview() { return setCollisionPreviewEnabled(!collisionEditorState.previewEnabled); }
export function setCollisionEditorFreeCamera(flag) { collisionEditorState.freeCamera = !!flag; syncGlobalOverlayHook(); applyBotAndPlayerProtection(collisionEditorState.enabled && collisionEditorState.freeCamera); syncToolbarUI(); }

export function setCollisionEditorMode(mode) {
  if (mode === 'MOVE' || mode === 'ADD' || mode === 'DEL' || mode === 'DRAW_LINE' || mode === 'DRAW_ARC' || mode === 'DRAW_POLY') {
    if (mode !== 'DRAW_LINE') collisionEditorState.pendingLineStart = null;
    if (mode !== 'DRAW_ARC') collisionEditorState.pendingArcStart = null;
    if (mode !== 'DRAW_POLY') collisionEditorState.pendingPolyPoints = [];
    collisionEditorState.hoverWorld = null; collisionEditorState.snapTarget = null;
    collisionEditorState.mode = mode; syncToolbarUI();
  }
}

function openExportModal(initialMode = 'AGENT_LOG') {
  if (typeof document === 'undefined' || !document.body || typeof document.body.appendChild !== 'function') return;
  _modalMode = initialMode;
  if (!_modalEl) {
    _modalEl = document.createElement('div');
    _modalEl.id = 'col-export-modal';
    _modalEl.style.cssText = 'position:fixed;inset:0;z-index:10050;background:rgba(2,6,23,0.84);display:flex;align-items:center;justify-content:center;padding:12px;';
    const box = document.createElement('div');
    box.style.cssText = 'width:min(720px,96vw);max-height:88vh;background:#0f172a;border:1px solid #38bdf8;border-radius:8px;padding:12px;display:flex;flex-direction:column;gap:8px;color:#e2e8f0;font-family:monospace;';
    const hdr = document.createElement('div'); hdr.id = 'col-export-hdr'; hdr.style.cssText = 'font-size:12px;font-weight:700;color:#38bdf8;';
    _modalTextarea = document.createElement('textarea'); _modalTextarea.readOnly = true;
    _modalTextarea.style.cssText = 'width:100%;height:50vh;background:#020617;color:#bef264;border:1px solid #334155;border-radius:4px;padding:8px;font-size:11px;font-family:monospace;resize:none;box-sizing:border-box;';
    const bar = document.createElement('div'); bar.style.cssText = 'display:flex;gap:6px;flex-wrap:wrap;justify-content:flex-end;';
    const mkBtn = (txt, bg, fn) => {
      const b = document.createElement('button'); b.type = 'button'; b.textContent = txt;
      b.style.cssText = `padding:7px 10px;border-radius:5px;border:1px solid #475569;background:${bg};color:#f8fafc;font-size:11px;font-weight:700;cursor:pointer;`;
      b.addEventListener('click', (ev) => { ev.stopPropagation(); fn(); }); return b;
    };
    _modalToggleBtn = mkBtn('WIDOK: LOG DLA AGENTA', '#1e293b', () => { _modalMode = _modalMode === 'AGENT_LOG' ? 'RAW_DIRTY' : (_modalMode === 'RAW_DIRTY' ? 'RAW_ALL' : 'AGENT_LOG'); refreshExportModalText(); });
    bar.append(_modalToggleBtn, mkBtn('ZAZNACZ WSZYSTKO', '#1e293b', () => { _modalTextarea.focus(); _modalTextarea.select(); }), mkBtn('KOPIUJ', '#0284c7', () => copyTextToClipboard(_modalTextarea.value)), mkBtn('ZAMKNIJ', '#334155', () => { _modalEl.style.display = 'none'; }));
    box.append(hdr, _modalTextarea, bar); _modalEl.appendChild(box);
    _modalEl.addEventListener('pointerdown', (ev) => ev.stopPropagation());
    document.body.appendChild(_modalEl);
  }
  const hdrEl = document.getElementById('col-export-hdr');
  if (hdrEl) hdrEl.textContent = `LOG KOLIZJI ${getActiveCollisionArenaKey()} (SKOPIUJ I WKLEJ AGENTOWI)`;
  refreshExportModalText(); _modalEl.style.display = 'flex';
  _modalTextarea.focus(); _modalTextarea.select();
  copyTextToClipboard(_modalTextarea.value);
}

function refreshExportModalText() {
  if (!_modalTextarea || !_modalToggleBtn) return;
  if (_modalMode === 'AGENT_LOG') { _modalTextarea.value = generateAgentCollisionLog(); _modalToggleBtn.textContent = 'WIDOK: LOG DLA AGENTA'; }
  else if (_modalMode === 'RAW_DIRTY') { _modalTextarea.value = exportModifiedCoords(false); _modalToggleBtn.textContent = `WIDOK: SUROWE (${collisionEditorState.dirtyIds.size})`; }
  else { _modalTextarea.value = exportModifiedCoords(true); _modalToggleBtn.textContent = 'WIDOK: WSZYSTKIE'; }
}

function copyTextToClipboard(text) {
  collisionEditorState.lastStatusMsg = 'SKOPIOWANO LOG DLA AGENTA';
  if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) navigator.clipboard.writeText(text).catch(() => {});
  syncToolbarUI();
}

const _btnCss = 'padding:5px 8px;border-radius:4px;border:1px solid #475569;background:#1e293b;color:#e2e8f0;font-size:10px;font-weight:700;cursor:pointer;touch-action:manipulation;';
function mkToolbarBtn(id, label, onClick) {
  const b = document.createElement('button'); b.type = 'button'; b.id = id; b.textContent = label; b.style.cssText = _btnCss;
  b.addEventListener('click', (e) => { e.stopPropagation(); e.preventDefault(); onClick(); });
  return b;
}

function ensureToolbarDOM() {
  if (typeof document === 'undefined' || !document.body || typeof document.body.appendChild !== 'function' || _toolbarEl) return;
  const el = document.createElement('div');
  if (!el || typeof el.addEventListener !== 'function' || typeof el.append !== 'function') return;
  _toolbarEl = el; _toolbarEl.id = 'a1-col-editor-toolbar';
  _toolbarEl.style.cssText = 'position:fixed;left:50%;bottom:8px;transform:translateX(-50%);z-index:10040;display:none;flex-direction:column;gap:5px;padding:6px 8px;background:rgba(2,6,23,0.94);border:1px solid #38bdf8;border-radius:8px;max-width:98vw;font-family:monospace;pointer-events:auto;';
  _toolbarEl.addEventListener('pointerdown', (e) => e.stopPropagation());
  _toolbarEl.addEventListener('touchstart', (e) => e.stopPropagation(), { passive: false });
  _inspectorEl = document.createElement('div'); _inspectorEl.id = 'col-editor-inspector';
  _inspectorEl.style.cssText = 'display:none;align-items:center;gap:6px;flex-wrap:wrap;justify-content:center;padding-bottom:5px;border-bottom:1px solid #334155;font-size:10px;color:#e2e8f0;';
  const mainRow = document.createElement('div'); mainRow.style.cssText = 'display:flex;align-items:center;gap:5px;flex-wrap:wrap;justify-content:center;';
  const legend = document.createElement('span'); legend.style.cssText = 'font-size:10px;color:#94a3b8;display:inline-flex;gap:5px;align-items:center;';
  legend.innerHTML = '<b style="color:#f87171">STROP</b><b style="color:#38bdf8">PRZELOT</b><b style="color:#22c55e">RURA P1</b><b style="color:#fb923c">OSLONA</b><b style="color:#a855f7">BARIERA</b><b style="color:#94a3b8">DEKOR</b>';
  const statusSpan = document.createElement('span'); statusSpan.id = 'col-ed-status'; statusSpan.style.cssText = 'font-size:10px;color:#38bdf8;font-weight:700;';
  const toggleMode = (m) => setCollisionEditorMode(collisionEditorState.mode === m ? 'MOVE' : m);
  mainRow.append(
    legend,
    mkToolbarBtn('a1-ed-move', 'PRZESUN', () => setCollisionEditorMode('MOVE')),
    mkToolbarBtn('a1-ed-drawline', 'LINIA (2 PKT)', () => toggleMode('DRAW_LINE')),
    mkToolbarBtn('a1-ed-drawarc', 'LUK (KOLANKO)', () => toggleMode('DRAW_ARC')),
    mkToolbarBtn('a1-ed-drawpoly', 'KSZTALT', () => toggleMode('DRAW_POLY')),
    mkToolbarBtn('a1-ed-add', '+ PKT', () => setCollisionEditorMode('ADD')),
    mkToolbarBtn('a1-ed-del', '- PKT', () => setCollisionEditorMode('DEL')),
    mkToolbarBtn('a1-ed-snap', 'SNAP: WL', () => setCollisionSnapEnabled(!collisionEditorState.snapEnabled)),
    mkToolbarBtn('a1-ed-undo', 'COFNIJ (0)', () => undoCollisionEdit()),
    mkToolbarBtn('a1-ed-cam', 'WOLNA KAMERA: WL', () => setCollisionEditorFreeCamera(!collisionEditorState.freeCamera)),
    mkToolbarBtn('a1-ed-zout', 'ZOOM -', () => { camera.zoom = clamp((camera.zoom || 0.8) - 0.12, 0.28, 2.0); }),
    mkToolbarBtn('a1-ed-zin', 'ZOOM +', () => { camera.zoom = clamp((camera.zoom || 0.8) + 0.12, 0.28, 2.0); }),
    mkToolbarBtn('a1-ed-copy', 'Kopiuj log dla agenta', () => openExportModal('AGENT_LOG')),
    mkToolbarBtn('a1-ed-test', 'TESTUJ', () => setCollisionEditorEnabled(false)),
    statusSpan
  );
  _toolbarEl.append(_inspectorEl, mainRow); document.body.appendChild(_toolbarEl);
}

function appendPresetAndThicknessControls(parent, showSegs) {
  for (const [pk, def] of Object.entries(COLLISION_PRESETS)) {
    const b = mkToolbarBtn(`ed-def-pre-${pk}`, def.tag, () => { collisionEditorState.defaultLinePreset = pk; syncToolbarUI(); });
    if (collisionEditorState.defaultLinePreset === pk) { b.style.background = '#0284c7'; b.style.borderColor = '#f8fafc'; }
    parent.append(b);
  }
  for (const th of [12, 16, 24, 36, 48]) {
    const b = mkToolbarBtn(`ed-def-th-${th}`, `${th}px`, () => { collisionEditorState.defaultLineThickness = th; syncToolbarUI(); });
    if (collisionEditorState.defaultLineThickness === th) { b.style.background = '#0f766e'; b.style.borderColor = '#f8fafc'; }
    parent.append(b);
  }
  if (showSegs) {
    for (const seg of [4, 6, 8]) {
      const b = mkToolbarBtn(`ed-def-seg-${seg}`, `${seg} seg`, () => { collisionEditorState.defaultArcSegments = seg; syncToolbarUI(); });
      if (collisionEditorState.defaultArcSegments === seg) { b.style.background = '#7c3aed'; b.style.borderColor = '#f8fafc'; }
      parent.append(b);
    }
  }
}

function renderInspectorDOM() {
  if (!_inspectorEl) return;
  _inspectorEl.innerHTML = '';
  const selKey = collisionEditorState.selectedObjectKey, p = selKey ? findPlatformByKey(selKey)?.plat : null;
  const mode = collisionEditorState.mode, inDraw = (mode === 'DRAW_LINE' || mode === 'DRAW_ARC' || mode === 'DRAW_POLY');
  if (!p && !inDraw) { _inspectorEl.style.display = 'none'; return; }
  _inspectorEl.style.display = 'flex';

  if (mode === 'DRAW_POLY') {
    const cnt = collisionEditorState.pendingPolyPoints.length;
    const info = document.createElement('span'); info.style.cssText = 'color:#facc15;font-weight:700;';
    info.textContent = `KSZTALT (${cnt} PKT): KLIKAJ PUNKTY`;
    _inspectorEl.append(info);
    if (cnt >= 3) {
      const bClose = mkToolbarBtn('ed-poly-close', 'ZAMKNIJ BRYLE', () => finishPolyDrawing(true)); bClose.style.background = '#15803d'; _inspectorEl.append(bClose);
    }
    if (cnt >= 2) {
      const bRib = mkToolbarBtn('ed-poly-ribbon', 'ZAKONCZ WSTEGE', () => finishPolyDrawing(false)); bRib.style.background = '#0284c7'; _inspectorEl.append(bRib);
    }
    if (cnt >= 1) {
      _inspectorEl.append(mkToolbarBtn('ed-poly-pop', 'COFNIJ PKT', () => { collisionEditorState.pendingPolyPoints.pop(); syncToolbarUI(); }));
    }
    const bCan = mkToolbarBtn('ed-poly-cancel', 'ANULUJ', () => setCollisionEditorMode('MOVE')); bCan.style.background = '#991b1b'; _inspectorEl.append(bCan);
    appendPresetAndThicknessControls(_inspectorEl, false);
    return;
  }

  if ((mode === 'DRAW_LINE' || mode === 'DRAW_ARC') && (!p || collisionEditorState.pendingLineStart || collisionEditorState.pendingArcStart)) {
    const info = document.createElement('span'); info.style.cssText = 'color:#facc15;font-weight:700;';
    if (mode === 'DRAW_ARC') info.textContent = collisionEditorState.pendingArcStart ? 'LUK 3-PKT: KLIKNIJ PKT B (ESC = ANULUJ)' : 'LUK 3-PKT: KLIKNIJ PKT A';
    else info.textContent = collisionEditorState.pendingLineStart ? 'LINIA 2-PKT: KLIKNIJ PKT B (ESC = ANULUJ)' : 'LINIA 2-PKT: KLIKNIJ PKT A';
    _inspectorEl.append(info);
    appendPresetAndThicknessControls(_inspectorEl, mode === 'DRAW_ARC');
    return;
  }

  if (!p) return;
  const flags = readCollisionFlags(p), activePreset = getPresetForFlags(flags);
  const title = document.createElement('span'); title.style.cssText = 'color:#facc15;font-weight:700;'; title.textContent = `${selKey} [${activePreset.tag}]`;
  _inspectorEl.append(title);
  for (const [pk, def] of Object.entries(COLLISION_PRESETS)) {
    const b = mkToolbarBtn(`ed-pre-${pk}`, def.tag, () => applyObjectCollisionPreset(selKey, pk, true));
    if (activePreset.tag === def.tag && activePreset.label === def.label) { b.style.background = '#0284c7'; b.style.borderColor = '#f8fafc'; }
    _inspectorEl.append(b);
  }
  for (const [prop, lbl] of [['blocksMovement', 'Ruch'], ['oneWay', 'Przelot'], ['allowDropThrough', 'Zeskok'], ['blocksBullets', 'Pociski']]) {
    const wrap = document.createElement('label'); wrap.style.cssText = 'display:inline-flex;align-items:center;gap:3px;cursor:pointer;color:#cbd5e1;';
    const inp = document.createElement('input'); inp.type = 'checkbox'; inp.checked = !!flags[prop];
    inp.addEventListener('change', (ev) => { ev.stopPropagation(); setObjectCollisionFlags(selKey, { [prop]: inp.checked }, true); });
    wrap.append(inp, document.createTextNode(lbl)); _inspectorEl.append(wrap);
  }
  if (p.isCustomDrawn && p.customKind !== 'polygon') {
    for (const th of [12, 16, 24, 36, 48]) {
      const b = mkToolbarBtn(`ed-th-${th}`, `${th}px`, () => setCustomLineThickness(selKey, th, true));
      if ((p.lineThickness || 24) === th) { b.style.background = '#0f766e'; b.style.borderColor = '#f8fafc'; }
      _inspectorEl.append(b);
    }
    if (p.customKind === 'arc') {
      for (const seg of [4, 6, 8]) {
        const b = mkToolbarBtn(`ed-seg-${seg}`, `${seg} seg`, () => setCustomArcSegments(selKey, seg, true));
        if ((p.arcSegments || 6) === seg) { b.style.background = '#7c3aed'; b.style.borderColor = '#f8fafc'; }
        _inspectorEl.append(b);
      }
    }
  }
  const delBtn = mkToolbarBtn('ed-del-obj', 'USUN OBIEKT', () => deleteCollisionObject(selKey, true));
  delBtn.style.background = '#991b1b';
  _inspectorEl.append(delBtn);
}

function syncToolbarUI() {
  if (!_toolbarEl) return;
  _toolbarEl.style.display = collisionEditorState.enabled ? 'flex' : 'none';
  const m = collisionEditorState.mode;
  const setAct = (id, active, col) => { const el = document.getElementById(id); if (el) { el.style.background = active ? col : '#1e293b'; el.style.borderColor = active ? '#f8fafc' : '#475569'; } };
  setAct('a1-ed-move', m === 'MOVE', '#0284c7'); setAct('a1-ed-drawline', m === 'DRAW_LINE', '#0f766e');
  setAct('a1-ed-drawarc', m === 'DRAW_ARC', '#9333ea'); setAct('a1-ed-drawpoly', m === 'DRAW_POLY', '#0369a1');
  setAct('a1-ed-add', m === 'ADD', '#15803d'); setAct('a1-ed-del', m === 'DEL', '#b91c1c');
  setAct('a1-ed-snap', collisionEditorState.snapEnabled, '#16a34a');
  setAct('a1-ed-cam', collisionEditorState.freeCamera, '#7c3aed');
  const snapBtn = document.getElementById('a1-ed-snap'); if (snapBtn) snapBtn.textContent = collisionEditorState.snapEnabled ? 'SNAP: WL' : 'SNAP: WYL';
  const undoBtn = document.getElementById('a1-ed-undo'); if (undoBtn) undoBtn.textContent = `COFNIJ (${collisionEditorState.undoStack.length})`;
  const camBtn = document.getElementById('a1-ed-cam'); if (camBtn) camBtn.textContent = collisionEditorState.freeCamera ? 'WOLNA KAMERA: WL' : 'WOLNA KAMERA: WYL';
  const copyBtn = document.getElementById('a1-ed-copy'); if (copyBtn) copyBtn.style.background = '#0284c7';
  const stEl = document.getElementById('col-ed-status'); if (stEl) stEl.textContent = collisionEditorState.lastStatusMsg || '';
  renderInspectorDOM();
}

function attachCanvasListeners() {
  if (typeof document === 'undefined') return;
  const canvas = document.getElementById('game');
  if (!canvas || _boundCanvas === canvas || typeof canvas.addEventListener !== 'function') return;
  _boundCanvas = canvas;
  canvas.addEventListener('pointerdown', onPointerDown, true); canvas.addEventListener('pointermove', onPointerMove, true);
  canvas.addEventListener('pointerup', onPointerUp, true); canvas.addEventListener('pointercancel', onPointerUp, true);
  canvas.addEventListener('touchstart', blockTouchInCapture, { capture: true, passive: false });
  canvas.addEventListener('touchmove', blockTouchInCapture, { capture: true, passive: false });
  canvas.addEventListener('touchend', blockTouchInCapture, { capture: true, passive: false });
  if (!_keyBound && typeof window !== 'undefined' && typeof window.addEventListener === 'function') { window.addEventListener('keydown', onEditorKeyDown, true); _keyBound = true; }
}

function detachCanvasListeners() {
  if (!_boundCanvas) return;
  _boundCanvas.removeEventListener('pointerdown', onPointerDown, true); _boundCanvas.removeEventListener('pointermove', onPointerMove, true);
  _boundCanvas.removeEventListener('pointerup', onPointerUp, true); _boundCanvas.removeEventListener('pointercancel', onPointerUp, true);
  _boundCanvas.removeEventListener('touchstart', blockTouchInCapture, true); _boundCanvas.removeEventListener('touchmove', blockTouchInCapture, true);
  _boundCanvas.removeEventListener('touchend', blockTouchInCapture, true);
  _boundCanvas = null;
}

export function setCollisionEditorEnabled(flag) {
  const next = !!flag;
  syncArenaChangeIfNeeded(); ensureBaselinesForArena();
  collisionEditorState.enabled = next; collisionEditorState.dragging = null; collisionEditorState.panning = null;
  if (next) {
    collisionEditorState.previewEnabled = true; setArena1DebugCollisions(true);
    ensureToolbarDOM(); attachCanvasListeners(); applyBotAndPlayerProtection(collisionEditorState.freeCamera);
  } else {
    collisionEditorState.pendingLineStart = null; collisionEditorState.pendingArcStart = null;
    collisionEditorState.pendingPolyPoints = []; collisionEditorState.hoverWorld = null; collisionEditorState.snapTarget = null;
    detachCanvasListeners(); applyBotAndPlayerProtection(false);
    if (_modalEl) _modalEl.style.display = 'none';
  }
  syncGlobalOverlayHook(); syncToolbarUI(); notifySyncCallbacks();
  return next;
}

export function toggleCollisionEditor() { return setCollisionEditorEnabled(!collisionEditorState.enabled); }

export function drawUniversalCollisionPreview(ctx, view) {
  if (!ctx || (!collisionEditorState.previewEnabled && !collisionEditorState.enabled)) return;
  if (getActiveCollisionArenaKey() === 'ARENA_1') return;
  const list = getActivePlatformsList(), hasDash = typeof ctx.setLineDash === 'function';
  ctx.save();
  try {
    for (let i = 0; i < list.length; i++) {
      const p = list[i];
      if (!p || p.deletedByEditor || p.intact === false || p.destroyed) continue;
      if (p.solid === false && p.blocksMovement === undefined && !p.isCustomDrawn) continue;
      const st = getFlagsStyle(readCollisionFlags(p)), isSel = collisionEditorState.selectedObjectKey === getPlatformKey(p, i);
      if (hasDash) ctx.setLineDash(st.dashed ? [6, 4] : []);
      if (Array.isArray(p.polygon) && p.polygon.length >= 3) {
        const b = p._polyBounds;
        if (view && b && (b.maxX < view.left || b.minX > view.right || b.maxY < view.top || b.minY > view.bottom)) continue;
        const poly = p.polygon, pn = poly.length;
        ctx.beginPath(); ctx.moveTo(poly[0].x, poly[0].y);
        for (let k = 1; k < pn; k++) ctx.lineTo(poly[k].x, poly[k].y);
        ctx.closePath(); ctx.fillStyle = st.fill; ctx.fill();
        ctx.beginPath();
        for (let k = 0; k < pn; k++) { if (st.dashed || !isPolygonEdgeWalkable(poly, k)) { ctx.moveTo(poly[k].x, poly[k].y); ctx.lineTo(poly[(k + 1) % pn].x, poly[(k + 1) % pn].y); } }
        ctx.strokeStyle = isSel ? '#facc15' : st.stroke; ctx.lineWidth = isSel ? 2.8 : 2; ctx.stroke();
        if (!st.dashed) {
          ctx.beginPath();
          for (let k = 0; k < pn; k++) { if (isPolygonEdgeWalkable(poly, k)) { ctx.moveTo(poly[k].x, poly[k].y); ctx.lineTo(poly[(k + 1) % pn].x, poly[(k + 1) % pn].y); } }
          ctx.strokeStyle = st.top; ctx.lineWidth = 3; ctx.stroke();
        }
      } else if (typeof p.x === 'number' && typeof p.y === 'number') {
        const w = p.w ?? p.width ?? 0, h = p.h ?? p.height ?? 0;
        if (w <= 0 || h <= 0) continue;
        if (view && (p.x + w < view.left || p.x > view.right || p.y + h < view.top || p.y > view.bottom)) continue;
        const dx = view ? Math.max(p.x, view.left) : p.x, dy = view ? Math.max(p.y, view.top) : p.y;
        const dw = (view ? Math.min(p.x + w, view.right) : (p.x + w)) - dx, dh = (view ? Math.min(p.y + h, view.bottom) : (p.y + h)) - dy;
        if (dw > 0 && dh > 0) {
          ctx.fillStyle = st.fill; ctx.fillRect(dx, dy, dw, dh);
          ctx.strokeStyle = isSel ? '#facc15' : st.stroke; ctx.lineWidth = isSel ? 2.8 : 2; ctx.strokeRect(dx, dy, dw, dh);
          if (!st.dashed && p.y >= (view ? view.top : -1e9)) { ctx.strokeStyle = st.top; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(dx, p.y); ctx.lineTo(dx + dw, p.y); ctx.stroke(); }
        }
      }
      if (!st.dashed && Array.isArray(p.surfacePoints) && p.surfacePoints.length >= 2) {
        ctx.strokeStyle = st.top; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(p.surfacePoints[0].x, p.surfacePoints[0].y);
        for (let k = 1; k < p.surfacePoints.length; k++) ctx.lineTo(p.surfacePoints[k].x, p.surfacePoints[k].y);
        ctx.stroke();
      }
      if (collisionEditorState.enabled && typeof p.x === 'number' && typeof p.y === 'number' && (p.w || 0) < 4000 && typeof ctx.fillText === 'function') {
        ctx.font = '700 10px monospace'; ctx.fillStyle = st.node; ctx.fillText(`[${st.tag}]`, p.x + 4, p.y - 4);
      }
    }
    if (hasDash) ctx.setLineDash([]);
  } finally { ctx.restore(); }
}

export function drawCollisionEditorHandles(ctx, view) {
  if (!ctx || !collisionEditorState.enabled) return;
  const arenaKey = getActiveCollisionArenaKey(), zoom = (camera && camera.zoom) ? camera.zoom : 1;
  const rH = clamp(6.5 / zoom, 4.5, 11), lineW = clamp(1.8 / zoom, 1.2, 3.0), active = collisionEditorState.dragging || collisionEditorState.selected;
  const hasDash = typeof ctx.setLineDash === 'function';
  const dot = (x, y, r, fill) => { ctx.fillStyle = fill; ctx.strokeStyle = '#0f172a'; ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill(); ctx.stroke(); };

  ctx.save();
  try {
    ctx.lineWidth = lineW;
    if (arenaKey === 'ARENA_1') {
      for (const m of getActivePolygonPlatforms()) {
        const b = m._polyBounds, sLen = m.surfacePoints?.length || 0;
        if (view && b && (b.maxX < view.left - 60 || b.minX > view.right + 60 || b.maxY < view.top - 60 || b.minY > view.bottom + 60)) continue;
        for (let k = 0; k < m.polygon.length; k++) dot(m.polygon[k].x, m.polygon[k].y, rH, ((k < sLen) || isPolygonEdgeWalkable(m.polygon, k) || isPolygonEdgeWalkable(m.polygon, k - 1)) ? '#bef264' : '#f87171');
      }
      const ds = rH * 1.25; ctx.fillStyle = '#22d3ee'; ctx.strokeStyle = '#0f172a';
      for (const v of ARENA_1_VINE_CHAINS) {
        for (const h of [{ x: v.x1, y: v.y1 }, { x: v.x2, y: v.y2 }, { x: (v.x1 + v.x2) * 0.5, y: (v.y1 + v.y2) * 0.5 + v.sag }]) {
          ctx.beginPath(); ctx.moveTo(h.x, h.y - ds); ctx.lineTo(h.x + ds, h.y); ctx.lineTo(h.x, h.y + ds); ctx.lineTo(h.x - ds, h.y); ctx.closePath(); ctx.fill(); ctx.stroke();
        }
      }
    } else {
      for (const p of getActivePlatformsList()) {
        if (!p || p.deletedByEditor || p.intact === false || p.destroyed || (p.solid === false && p.blocksMovement === undefined && !p.isCustomDrawn)) continue;
        const st = getFlagsStyle(readCollisionFlags(p));
        if (p.isCustomDrawn && p.customKind === 'arc' && p.arcStart && p.arcCtrl && p.arcEnd) {
          if (hasDash) ctx.setLineDash([4, 4]);
          ctx.strokeStyle = 'rgba(232,121,249,0.75)';
          ctx.beginPath(); ctx.moveTo(p.arcStart.x, p.arcStart.y); ctx.lineTo(p.arcCtrl.x, p.arcCtrl.y); ctx.lineTo(p.arcEnd.x, p.arcEnd.y); ctx.stroke();
          if (hasDash) ctx.setLineDash([]);
          dot(p.arcStart.x, p.arcStart.y, rH * 1.15, '#22d3ee'); dot(p.arcEnd.x, p.arcEnd.y, rH * 1.15, '#facc15');
          dot(p.arcCtrl.x, p.arcCtrl.y, rH * 1.35, '#e879f9');
          const mx = (p.arcStart.x + p.arcEnd.x) * 0.5, my = (p.arcStart.y + p.arcEnd.y) * 0.5, cs = rH * 1.2;
          ctx.fillStyle = '#bef264'; ctx.fillRect(mx - cs * 0.5, my - cs * 0.5, cs, cs); ctx.strokeRect(mx - cs * 0.5, my - cs * 0.5, cs, cs);
          continue;
        }
        if (p.isCustomDrawn && p.lineStart && p.lineEnd) {
          dot(p.lineStart.x, p.lineStart.y, rH * 1.1, '#22d3ee'); dot(p.lineEnd.x, p.lineEnd.y, rH * 1.1, '#facc15');
          const mx = (p.lineStart.x + p.lineEnd.x) * 0.5, my = (p.lineStart.y + p.lineEnd.y) * 0.5, cs = rH * 1.2;
          ctx.fillStyle = '#bef264'; ctx.fillRect(mx - cs * 0.5, my - cs * 0.5, cs, cs); ctx.strokeRect(mx - cs * 0.5, my - cs * 0.5, cs, cs);
          continue;
        }
        const pts = (p.customKind === 'polyline' && Array.isArray(p.polyPoints)) ? p.polyPoints
          : ((Array.isArray(p.polygon) && p.polygon.length >= 3) ? p.polygon : (Array.isArray(p.surfacePoints) && p.surfacePoints.length >= 2 ? p.surfacePoints : null));
        if (pts) {
          for (let k = 0; k < pts.length; k++) {
            const pt = pts[k];
            if (!view || (pt.x >= view.left - 40 && pt.x <= view.right + 40 && pt.y >= view.top - 40 && pt.y <= view.bottom + 40)) {
              dot(pt.x, pt.y, rH, (p.customKind !== 'polyline' && p.polygon && isPolygonEdgeWalkable(p.polygon, k)) ? '#bef264' : st.node);
            }
          }
        } else if (typeof p.x === 'number' && typeof p.y === 'number') {
          const w = p.w ?? p.width ?? 0, h = p.h ?? p.height ?? 0;
          if (w <= 0 || h <= 0 || w > 12000 || h > 12000) continue;
          if (view && (p.x + w < view.left - 40 || p.x > view.right + 40 || p.y + h < view.top - 40 || p.y > view.bottom + 40)) continue;
          for (const [cx, cy] of [[p.x, p.y], [p.x + w, p.y], [p.x + w, p.y + h], [p.x, p.y + h]]) dot(cx, cy, rH * 0.9, st.node);
          const cs = rH * 1.1; ctx.fillStyle = '#bef264'; ctx.fillRect(p.x + w * 0.5 - cs * 0.5, p.y + h * 0.5 - cs * 0.5, cs, cs); ctx.strokeRect(p.x + w * 0.5 - cs * 0.5, p.y + h * 0.5 - cs * 0.5, cs, cs);
        }
      }
    }
    if (collisionEditorState.mode === 'DRAW_LINE' && collisionEditorState.pendingLineStart) {
      const a = collisionEditorState.pendingLineStart, b = collisionEditorState.hoverWorld || a;
      ctx.strokeStyle = '#22d3ee'; ctx.lineWidth = lineW * 1.5;
      if (hasDash) ctx.setLineDash([6, 4]);
      ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
      if (hasDash) ctx.setLineDash([]);
      dot(a.x, a.y, rH * 1.2, '#facc15');
    } else if (collisionEditorState.mode === 'DRAW_ARC' && collisionEditorState.pendingArcStart) {
      const a = collisionEditorState.pendingArcStart, b = collisionEditorState.hoverWorld || a;
      const c = computeDefaultArcControlPoint(a, b), previewPts = sampleQuadraticBezier(a, c, b, collisionEditorState.defaultArcSegments || 6);
      ctx.strokeStyle = '#e879f9'; ctx.lineWidth = lineW * 1.5;
      if (hasDash) ctx.setLineDash([6, 4]);
      ctx.beginPath(); ctx.moveTo(previewPts[0].x, previewPts[0].y);
      for (let k = 1; k < previewPts.length; k++) ctx.lineTo(previewPts[k].x, previewPts[k].y);
      ctx.stroke();
      if (hasDash) ctx.setLineDash([]);
      dot(a.x, a.y, rH * 1.2, '#22d3ee'); dot(c.x, c.y, rH * 1.1, '#e879f9');
    } else if (collisionEditorState.mode === 'DRAW_POLY' && collisionEditorState.pendingPolyPoints.length > 0) {
      const pts = collisionEditorState.pendingPolyPoints, b = collisionEditorState.hoverWorld || pts[pts.length - 1];
      ctx.strokeStyle = '#38bdf8'; ctx.lineWidth = lineW * 1.5;
      if (hasDash) ctx.setLineDash([6, 4]);
      ctx.beginPath(); ctx.moveTo(pts[0].x, pts[0].y);
      for (let k = 1; k < pts.length; k++) ctx.lineTo(pts[k].x, pts[k].y);
      ctx.lineTo(b.x, b.y); ctx.stroke();
      if (hasDash) ctx.setLineDash([]);
      for (let k = 0; k < pts.length; k++) dot(pts[k].x, pts[k].y, rH * 1.1, k === 0 ? '#22c55e' : '#facc15');
    }
    if (collisionEditorState.snapTarget) {
      const st = collisionEditorState.snapTarget;
      ctx.strokeStyle = '#22c55e'; ctx.lineWidth = lineW * 1.5;
      ctx.beginPath(); ctx.arc(st.x, st.y, rH * 1.9, 0, Math.PI * 2); ctx.stroke();
    }
    if (active && typeof active.x === 'number' && typeof active.y === 'number') {
      const chR = rH * 2.1; ctx.strokeStyle = '#facc15'; ctx.lineWidth = lineW * 1.2;
      ctx.beginPath(); ctx.moveTo(active.x - chR, active.y); ctx.lineTo(active.x + chR, active.y); ctx.moveTo(active.x, active.y - chR); ctx.lineTo(active.x, active.y + chR); ctx.stroke();
      const lbl = `${active.label || active.id} X:${Math.round(active.x)} Y:${Math.round(active.y)}`, fPx = clamp(Math.round(13 / zoom), 11, 22);
      ctx.font = `700 ${fPx}px monospace`;
      const tw = (typeof ctx.measureText === 'function') ? ctx.measureText(lbl).width : (lbl.length * fPx * 0.62), padX = 8 / zoom, boxH = fPx + 10 / zoom, boxW = tw + padX * 2;
      const boxX = active.x - boxW * 0.5, boxY = active.y - 46 / zoom - boxH;
      ctx.fillStyle = 'rgba(2,6,23,0.92)'; ctx.fillRect(boxX, boxY, boxW, boxH);
      ctx.strokeStyle = '#facc15'; ctx.strokeRect(boxX, boxY, boxW, boxH);
      ctx.fillStyle = '#fef08a'; if (typeof ctx.fillText === 'function') ctx.fillText(lbl, boxX + padX, boxY + boxH - 6 / zoom);
    }
  } finally { ctx.restore(); }
}

export function drawUniversalCollisionOverlay(ctx, view) {
  if (!ctx || (!collisionEditorState.previewEnabled && !collisionEditorState.enabled)) return;
  drawUniversalCollisionPreview(ctx, view);
  if (collisionEditorState.enabled && getActiveCollisionArenaKey() !== 'ARENA_1') drawCollisionEditorHandles(ctx, view);
}
