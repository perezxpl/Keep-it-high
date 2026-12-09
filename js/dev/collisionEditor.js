// =========================================================================
// DEV/COLLISIONEDITOR.JS - UNIWERSALNY PODGLAD I EDYTOR KOLIZJI (WSZYSTKIE ARENY)
// Obsluga: ARENA_1 (poligony gor + liany), inne areny (poligony/rampy + prostokaty 4 narozniki + srodek).
// ZERO narzutu gdy preview=false i enabled=false; ZERO clip/pattern/gradient/shadowBlur/filter/gCO.
// =========================================================================

import { ARENA_1_VINE_CHAINS, ARENA_1_GAP_VINES } from '../arenas/arena1/layout.js';
import { setArena1DebugCollisions } from '../arenas/arena1/state.js';
import { getActiveArena } from '../arenas/index.js';
import { ARENA_PLATFORMS } from '../obstacles/state.js';
import {
  isPolygonEdgeWalkable,
  getActivePolygonPlatforms,
  hasActiveClosedPolygons
} from '../obstacles/polygonCollision.js';
import { camera } from '../camera.js';

const MAX_UNDO_STEPS = 60;
const TOUCH_HIT_RADIUS_PX = 24;
const MOUSE_HIT_RADIUS_PX = 14;
const MIN_RECT_SIZE = 16;

export const collisionEditorState = {
  previewEnabled: false,
  enabled: false,
  mode: 'MOVE', // 'MOVE' | 'ADD' | 'DEL'
  freeCamera: true,
  arenaKey: 'ARENA_1',
  dirtyIds: new Set(),
  undoStack: [],
  selected: null,
  dragging: null,
  panning: null,
  lastStatusMsg: ''
};

let _toolbarEl = null;
let _modalEl = null;
let _modalTextarea = null;
let _modalToggleBtn = null;
let _modalShowAll = false;
let _boundCanvas = null;
let _savedBotFrozen = null;
let _savedSpawnProt = null;
let _syncUICallbacks = new Set();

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

function getPlatformKey(plat, idx) {
  return (plat && plat.id) ? String(plat.id) : `plat_${idx}`;
}

function findPlatformByKey(targetKey) {
  const list = getActivePlatformsList();
  for (let i = 0; i < list.length; i++) {
    const p = list[i];
    if (p && getPlatformKey(p, i) === targetKey) return { plat: p, index: i };
  }
  return null;
}

const getMountainById = (id) => getActivePolygonPlatforms().find(m => m && m.id === id) || null;
const getVineById = (id) => ARENA_1_VINE_CHAINS.find(v => v && v.id === id) || null;

function getPolySpanAtX(poly, px) {
  if (!Array.isArray(poly) || poly.length < 3) return null;
  let minY = Infinity, maxY = -Infinity, hits = 0;
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i], b = poly[(i + 1) % poly.length];
    if (px < Math.min(a.x, b.x) - 1e-6 || px > Math.max(a.x, b.x) + 1e-6) continue;
    const dx = b.x - a.x;
    if (Math.abs(dx) <= 1e-6) {
      minY = Math.min(minY, a.y, b.y);
      maxY = Math.max(maxY, a.y, b.y);
    } else {
      const y = a.y + clamp((px - a.x) / dx, 0, 1) * (b.y - a.y);
      if (y < minY) minY = y;
      if (y > maxY) maxY = y;
    }
    hits++;
  }
  return (hits > 0 && minY <= maxY) ? { minY, maxY } : null;
}

function recomputeTornGapVines() {
  const upper = getMountainById('a1_torn_upper');
  const lower = getMountainById('a1_torn_lower');
  if (!upper || !lower) return;
  for (const list of [ARENA_1_GAP_VINES.rear, ARENA_1_GAP_VINES.front]) {
    if (!Array.isArray(list)) continue;
    for (let i = 0; i < list.length; i++) {
      const v = list[i];
      const up = getPolySpanAtX(upper.polygon, v.x);
      const lo = getPolySpanAtX(lower.polygon, v.x);
      if (up && lo && lo.minY > up.maxY + 12) {
        v.topY = Math.round(up.maxY);
        v.bottomY = Math.round(lo.minY);
      }
    }
  }
}

export function recomputePolygonBounds(obj) {
  if (!obj) return;
  const pts = (Array.isArray(obj.polygon) && obj.polygon.length >= 3)
    ? obj.polygon
    : (Array.isArray(obj.surfacePoints) && obj.surfacePoints.length >= 2 ? obj.surfacePoints : null);
  if (!pts) return;
  if (Array.isArray(obj.polygon) && Array.isArray(obj.surfacePoints)) {
    const sLen = Math.min(obj.surfacePoints.length, obj.polygon.length);
    for (let i = 0; i < sLen; i++) obj.polygon[i] = obj.surfacePoints[i];
  }
  let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
  for (let i = 0; i < pts.length; i++) {
    const pt = pts[i];
    if (pt.x < minX) minX = pt.x;
    if (pt.x > maxX) maxX = pt.x;
    if (pt.y < minY) minY = pt.y;
    if (pt.y > maxY) maxY = pt.y;
  }
  const w = Math.max(1, maxX - minX);
  const h = Math.max(1, maxY - minY);
  obj._polyBounds = { minX, maxX, minY, maxY };
  obj.x = minX; obj.y = minY; obj.w = w; obj.h = h;
  obj.width = w; obj.height = h;
  if (typeof obj.thickness === 'number') obj.thickness = h;
  if (typeof obj.rockDepth === 'number') obj.rockDepth = h;
  if (obj.id === 'a1_torn_upper' || obj.id === 'a1_torn_lower') recomputeTornGapVines();
}

export function recomputeVineChain(ch) {
  if (!ch || !Array.isArray(ch.segments)) return;
  const segCount = Math.max(1, ch.segmentCount || ch.segments.length || 5);
  if (!Array.isArray(ch.points)) ch.points = [];
  ch.points.length = 0;
  for (let i = 0; i <= segCount; i++) {
    const t = i / segCount;
    ch.points.push({
      x: Math.round((ch.x1 + (ch.x2 - ch.x1) * t) * 10) / 10,
      y: Math.round((ch.y1 + (ch.y2 - ch.y1) * t + 4 * ch.sag * t * (1 - t)) * 10) / 10
    });
  }
  for (let i = 0; i < ch.segments.length && i < segCount; i++) {
    const seg = ch.segments[i], p0 = ch.points[i], p1 = ch.points[i + 1];
    const flip = p0.x > p1.x;
    const xL = flip ? p1.x : p0.x, yL = flip ? p1.y : p0.y;
    const xR = flip ? p0.x : p1.x, yR = flip ? p0.y : p1.y;
    const minY = Math.min(yL, yR), maxY = Math.max(yL, yR);
    seg.x = xL; seg.y = minY;
    seg.w = Math.max(12, xR - xL); seg.h = Math.max(18, maxY - minY + 14);
    seg.width = seg.w; seg.height = seg.h;
    seg.x1 = xL; seg.y1 = yL; seg.x2 = xR; seg.y2 = yR;
    if (Array.isArray(seg.surfacePoints) && seg.surfacePoints.length >= 2) {
      seg.surfacePoints[0].x = xL; seg.surfacePoints[0].y = yL;
      seg.surfacePoints[1].x = xR; seg.surfacePoints[1].y = yR;
    } else {
      seg.surfacePoints = [{ x: xL, y: yL }, { x: xR, y: yR }];
    }
  }
}

function getWorldLimits() {
  const cur = (typeof getActiveArena === 'function') ? getActiveArena() : null;
  const maxW = Math.max(2400, cur?.width || 4000);
  const maxH = Math.max(1600, Math.min(52000, cur?.height || 4000));
  return { minX: -400, maxX: maxW + 400, minY: -400, maxY: maxH + 400 };
}

function snapshotTarget(kind, key) {
  if (kind === 'mountain') {
    const m = getMountainById(key);
    if (!m) return null;
    return {
      kind: 'mountain', key,
      surfCount: Array.isArray(m.surfacePoints) ? m.surfacePoints.length : 0,
      polygon: m.polygon.map(p => ({ x: p.x, y: p.y })),
      wasDirty: collisionEditorState.dirtyIds.has(key)
    };
  }
  if (kind === 'vine') {
    const ch = getVineById(key);
    if (!ch) return null;
    return {
      kind: 'vine', key, x1: ch.x1, y1: ch.y1, x2: ch.x2, y2: ch.y2, sag: ch.sag,
      wasDirty: collisionEditorState.dirtyIds.has(key)
    };
  }
  const found = findPlatformByKey(key);
  if (!found) return null;
  const p = found.plat;
  if (kind === 'poly') {
    return {
      kind: 'poly', key,
      hasPoly: Array.isArray(p.polygon) && p.polygon.length >= 3,
      surfCount: Array.isArray(p.surfacePoints) ? p.surfacePoints.length : 0,
      polygon: Array.isArray(p.polygon) ? p.polygon.map(pt => ({ x: pt.x, y: pt.y })) : null,
      surfacePoints: Array.isArray(p.surfacePoints) ? p.surfacePoints.map(pt => ({ x: pt.x, y: pt.y })) : null,
      wasDirty: collisionEditorState.dirtyIds.has(key)
    };
  }
  if (kind === 'rect') {
    return {
      kind: 'rect', key,
      x: p.x, y: p.y, w: p.w ?? p.width ?? 40, h: p.h ?? p.height ?? 20,
      wasDirty: collisionEditorState.dirtyIds.has(key)
    };
  }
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
  if (snap.kind === 'mountain') {
    const m = getMountainById(snap.key);
    if (m) {
      const rebuilt = snap.polygon.map(p => ({ x: p.x, y: p.y }));
      m.polygon.length = 0;
      m.surfacePoints.length = 0;
      for (let i = 0; i < rebuilt.length; i++) {
        m.polygon.push(rebuilt[i]);
        if (i < snap.surfCount) m.surfacePoints.push(rebuilt[i]);
      }
      recomputePolygonBounds(m);
    }
  } else if (snap.kind === 'vine') {
    const ch = getVineById(snap.key);
    if (ch) {
      ch.x1 = snap.x1; ch.y1 = snap.y1; ch.x2 = snap.x2; ch.y2 = snap.y2; ch.sag = snap.sag;
      recomputeVineChain(ch);
    }
  } else if (snap.kind === 'poly') {
    const found = findPlatformByKey(snap.key);
    if (found) {
      const p = found.plat;
      if (snap.hasPoly && Array.isArray(p.polygon)) {
        const rebuilt = snap.polygon.map(pt => ({ x: pt.x, y: pt.y }));
        p.polygon.length = 0;
        for (let i = 0; i < rebuilt.length; i++) p.polygon.push(rebuilt[i]);
        if (Array.isArray(p.surfacePoints)) {
          p.surfacePoints.length = 0;
          for (let i = 0; i < snap.surfCount && i < rebuilt.length; i++) p.surfacePoints.push(rebuilt[i]);
        }
      } else if (Array.isArray(snap.surfacePoints) && Array.isArray(p.surfacePoints)) {
        p.surfacePoints.length = 0;
        for (let i = 0; i < snap.surfacePoints.length; i++) p.surfacePoints.push({ x: snap.surfacePoints[i].x, y: snap.surfacePoints[i].y });
      }
      recomputePolygonBounds(p);
    }
  } else if (snap.kind === 'rect') {
    const found = findPlatformByKey(snap.key);
    if (found) {
      const p = found.plat;
      p.x = snap.x; p.y = snap.y; p.w = snap.w; p.h = snap.h;
      if ('width' in p) p.width = snap.w;
      if ('height' in p) p.height = snap.h;
    }
  }
  if (!snap.wasDirty) collisionEditorState.dirtyIds.delete(snap.key);
  collisionEditorState.selected = null;
  syncToolbarUI();
  return true;
}

export function moveMountainVertex(mountainId, polyIdx, newX, newY, recordUndo = true) {
  const m = getMountainById(mountainId);
  if (!m || polyIdx < 0 || polyIdx >= m.polygon.length) return false;
  if (recordUndo) pushUndoSnapshot(snapshotTarget('mountain', mountainId));
  m.polygon[polyIdx].x = Math.round(clamp(newX, -200, 4200));
  m.polygon[polyIdx].y = Math.round(clamp(newY, -100, 3960));
  const sLen = Array.isArray(m.surfacePoints) ? m.surfacePoints.length : 0;
  if (polyIdx < sLen) m.surfacePoints[polyIdx] = m.polygon[polyIdx];
  recomputePolygonBounds(m);
  collisionEditorState.dirtyIds.add(mountainId);
  return true;
}

export function insertMountainVertex(mountainId, edgeIdx, newX, newY, recordUndo = true) {
  const m = getMountainById(mountainId);
  if (!m || edgeIdx < 0 || edgeIdx >= m.polygon.length) return false;
  if (recordUndo) pushUndoSnapshot(snapshotTarget('mountain', mountainId));
  const pt = { x: Math.round(clamp(newX, -200, 4200)), y: Math.round(clamp(newY, -100, 3960)) };
  m.polygon.splice(edgeIdx + 1, 0, pt);
  const sLen = Array.isArray(m.surfacePoints) ? m.surfacePoints.length : 0;
  if (edgeIdx < sLen - 1) m.surfacePoints.splice(edgeIdx + 1, 0, pt);
  recomputePolygonBounds(m);
  collisionEditorState.dirtyIds.add(mountainId);
  return true;
}

export function deleteMountainVertex(mountainId, polyIdx, recordUndo = true) {
  const m = getMountainById(mountainId);
  if (!m || polyIdx < 0 || polyIdx >= m.polygon.length || m.polygon.length <= 4) return false;
  const sLen = Array.isArray(m.surfacePoints) ? m.surfacePoints.length : 0;
  const isSurface = polyIdx < sLen;
  if (isSurface && sLen <= 3) return false;
  if (recordUndo) pushUndoSnapshot(snapshotTarget('mountain', mountainId));
  m.polygon.splice(polyIdx, 1);
  if (isSurface) m.surfacePoints.splice(polyIdx, 1);
  recomputePolygonBounds(m);
  collisionEditorState.dirtyIds.add(mountainId);
  return true;
}

export function moveVineHandle(vineId, handleKind, newX, newY, recordUndo = true) {
  const ch = getVineById(vineId);
  if (!ch) return false;
  if (recordUndo) pushUndoSnapshot(snapshotTarget('vine', vineId));
  const rx = Math.round(clamp(newX, 0, 4000));
  const ry = Math.round(clamp(newY, 0, 3920));
  if (handleKind === 'start') { ch.x1 = rx; ch.y1 = ry; }
  else if (handleKind === 'end') { ch.x2 = rx; ch.y2 = ry; }
  else if (handleKind === 'sag') { ch.sag = Math.round(clamp(ry - (ch.y1 + ch.y2) * 0.5, -120, 260)); }
  else return false;
  recomputeVineChain(ch);
  collisionEditorState.dirtyIds.add(vineId);
  return true;
}

export function movePlatformPolyVertex(platKey, ptIdx, newX, newY, recordUndo = true) {
  const found = findPlatformByKey(platKey);
  if (!found) return false;
  const p = found.plat;
  const arr = (Array.isArray(p.polygon) && p.polygon.length >= 3) ? p.polygon : p.surfacePoints;
  if (!Array.isArray(arr) || ptIdx < 0 || ptIdx >= arr.length) return false;
  if (recordUndo) pushUndoSnapshot(snapshotTarget('poly', platKey));
  const lim = getWorldLimits();
  arr[ptIdx].x = Math.round(clamp(newX, lim.minX, lim.maxX));
  arr[ptIdx].y = Math.round(clamp(newY, lim.minY, lim.maxY));
  recomputePolygonBounds(p);
  collisionEditorState.dirtyIds.add(platKey);
  return true;
}

export function insertPlatformPolyVertex(platKey, edgeIdx, newX, newY, recordUndo = true) {
  const found = findPlatformByKey(platKey);
  if (!found) return false;
  const p = found.plat;
  const arr = (Array.isArray(p.polygon) && p.polygon.length >= 3) ? p.polygon : p.surfacePoints;
  if (!Array.isArray(arr) || edgeIdx < 0 || edgeIdx >= arr.length) return false;
  if (recordUndo) pushUndoSnapshot(snapshotTarget('poly', platKey));
  const lim = getWorldLimits();
  const pt = { x: Math.round(clamp(newX, lim.minX, lim.maxX)), y: Math.round(clamp(newY, lim.minY, lim.maxY)) };
  arr.splice(edgeIdx + 1, 0, pt);
  if (arr === p.polygon && Array.isArray(p.surfacePoints) && edgeIdx < p.surfacePoints.length - 1) {
    p.surfacePoints.splice(edgeIdx + 1, 0, pt);
  }
  recomputePolygonBounds(p);
  collisionEditorState.dirtyIds.add(platKey);
  return true;
}

export function deletePlatformPolyVertex(platKey, ptIdx, recordUndo = true) {
  const found = findPlatformByKey(platKey);
  if (!found) return false;
  const p = found.plat;
  const arr = (Array.isArray(p.polygon) && p.polygon.length >= 3) ? p.polygon : p.surfacePoints;
  if (!Array.isArray(arr) || ptIdx < 0 || ptIdx >= arr.length) return false;
  const minPts = (arr === p.polygon) ? 4 : 3;
  if (arr.length <= minPts) return false;
  if (recordUndo) pushUndoSnapshot(snapshotTarget('poly', platKey));
  arr.splice(ptIdx, 1);
  if (arr === p.polygon && Array.isArray(p.surfacePoints) && ptIdx < p.surfacePoints.length) {
    p.surfacePoints.splice(ptIdx, 1);
  }
  recomputePolygonBounds(p);
  collisionEditorState.dirtyIds.add(platKey);
  return true;
}

export function moveRectHandle(platKey, handleKind, newX, newY, recordUndo = true) {
  const found = findPlatformByKey(platKey);
  if (!found) return false;
  const p = found.plat;
  const curW = p.w ?? p.width ?? 40;
  const curH = p.h ?? p.height ?? 20;
  if (recordUndo) pushUndoSnapshot(snapshotTarget('rect', platKey));
  const rx = Math.round(newX), ry = Math.round(newY);
  let x = p.x, y = p.y, w = curW, h = curH;
  const right = x + w, bottom = y + h;
  if (handleKind === 'center') {
    x = Math.round(rx - w * 0.5);
    y = Math.round(ry - h * 0.5);
  } else if (handleKind === 'nw') {
    x = Math.min(rx, right - MIN_RECT_SIZE);
    y = Math.min(ry, bottom - MIN_RECT_SIZE);
    w = right - x; h = bottom - y;
  } else if (handleKind === 'ne') {
    w = Math.max(MIN_RECT_SIZE, rx - x);
    y = Math.min(ry, bottom - MIN_RECT_SIZE);
    h = bottom - y;
  } else if (handleKind === 'se') {
    w = Math.max(MIN_RECT_SIZE, rx - x);
    h = Math.max(MIN_RECT_SIZE, ry - y);
  } else if (handleKind === 'sw') {
    x = Math.min(rx, right - MIN_RECT_SIZE);
    w = right - x;
    h = Math.max(MIN_RECT_SIZE, ry - y);
  } else {
    return false;
  }
  p.x = Math.round(x); p.y = Math.round(y);
  p.w = Math.round(w); p.h = Math.round(h);
  if ('width' in p) p.width = p.w;
  if ('height' in p) p.height = p.h;
  collisionEditorState.dirtyIds.add(platKey);
  return true;
}

export function exportModifiedCoords(includeAll = false) {
  const arenaKey = getActiveCollisionArenaKey();
  const dirty = collisionEditorState.dirtyIds;
  const useAll = includeAll || dirty.size === 0;
  const out = [`// ARENA: ${arenaKey} - Eksport kordynatow z Edytora Kolizji`];

  if (hasActiveClosedPolygons()) {
    const polys = getActivePolygonPlatforms();
    const mtns = useAll ? polys : polys.filter(m => dirty.has(m.id));
    for (let i = 0; i < mtns.length; i++) {
      const m = mtns[i];
      const fmt = (arr) => arr.map(p => `  { x: ${Math.round(p.x)}, y: ${Math.round(p.y)} }`).join(',\n');
      const sLen = Array.isArray(m.surfacePoints) ? m.surfacePoints.length : 0;
      out.push(`\n// GORA: ${m.id} (${m.name || m.id})`);
      if (sLen > 0) {
        out.push(`topPoints: [\n${fmt(m.surfacePoints)}\n],`);
        out.push(`restPolygonPoints: [\n${fmt(m.polygon.slice(sLen))}\n]`);
      } else {
        out.push(`polygon: [\n${fmt(m.polygon)}\n]`);
      }
    }
    if (arenaKey === 'ARENA_1') {
      const vines = useAll ? ARENA_1_VINE_CHAINS : ARENA_1_VINE_CHAINS.filter(v => dirty.has(v.id));
      for (let i = 0; i < vines.length; i++) {
        const v = vines[i];
        out.push(`\n// LIANA: ${v.id}`);
        out.push(`{ id: '${v.id}', start: { x: ${Math.round(v.x1)}, y: ${Math.round(v.y1)} }, end: { x: ${Math.round(v.x2)}, y: ${Math.round(v.y2)} }, sag: ${Math.round(v.sag)} }`);
      }
      return out.join('\n');
    }
  }

  const list = getActivePlatformsList();
  for (let i = 0; i < list.length; i++) {
    const p = list[i];
    if (!p) continue;
    if (p.isClosedPolygon && hasActiveClosedPolygons()) continue;
    const key = getPlatformKey(p, i);
    if (!useAll && !dirty.has(key)) continue;
    const hasPoly = Array.isArray(p.polygon) && p.polygon.length >= 3;
    const hasSurf = Array.isArray(p.surfacePoints) && p.surfacePoints.length >= 2;
    if (hasPoly || hasSurf) {
      const fmt = (arr) => arr.map(pt => `{ x: ${Math.round(pt.x)}, y: ${Math.round(pt.y)} }`).join(', ');
      out.push(`\n// OBIEKT #${i}: ${key}`);
      if (hasSurf) out.push(`surfacePoints: [ ${fmt(p.surfacePoints)} ],`);
      if (hasPoly) out.push(`polygon: [ ${fmt(p.polygon)} ]`);
    } else {
      const w = Math.round(p.w ?? p.width ?? 0);
      const h = Math.round(p.h ?? p.height ?? 0);
      out.push(`{ index: ${i}, id: '${key}', x: ${Math.round(p.x)}, y: ${Math.round(p.y)}, w: ${w}, h: ${h}, dropThrough: ${!!(p.dropThrough || p.isDropThrough || p.oneWay)}, isCover: ${!!p.isCover} },`);
    }
  }
  return out.join('\n');
}

function screenToWorld(clientX, clientY) {
  const rect = _boundCanvas ? _boundCanvas.getBoundingClientRect() : { left: 0, top: 0 };
  const zoom = (camera && camera.zoom) ? camera.zoom : 1;
  return { x: (camera ? camera.x : 0) + (clientX - rect.left) / zoom, y: (camera ? camera.y : 0) + (clientY - rect.top) / zoom };
}

function findNearestHandle(wx, wy, hitR) {
  const arenaKey = getActiveCollisionArenaKey();
  let best = null, bestDist = hitR;

  if (arenaKey === 'ARENA_1') {
    for (let i = 0; i < ARENA_1_VINE_CHAINS.length; i++) {
      const v = ARENA_1_VINE_CHAINS[i];
      const cands = [
        { kind: 'vine', id: v.id, sub: 'start', x: v.x1, y: v.y1, label: `${v.id} [START]` },
        { kind: 'vine', id: v.id, sub: 'end', x: v.x2, y: v.y2, label: `${v.id} [END]` },
        { kind: 'vine', id: v.id, sub: 'sag', x: (v.x1 + v.x2) * 0.5, y: (v.y1 + v.y2) * 0.5 + v.sag, label: `${v.id} [SAG]` }
      ];
      for (let k = 0; k < cands.length; k++) {
        const d = Math.hypot(wx - cands[k].x, wy - cands[k].y);
        if (d <= bestDist) { bestDist = d; best = cands[k]; }
      }
    }
  }
  const hasPolys = hasActiveClosedPolygons();
  if (hasPolys) {
    const polys = getActivePolygonPlatforms();
    for (let i = 0; i < polys.length; i++) {
      const m = polys[i], b = m._polyBounds;
      if (b && (wx < b.minX - hitR || wx > b.maxX + hitR || wy < b.minY - hitR || wy > b.maxY + hitR)) continue;
      const sLen = Array.isArray(m.surfacePoints) ? m.surfacePoints.length : 0;
      for (let k = 0; k < m.polygon.length; k++) {
        const pt = m.polygon[k], d = Math.hypot(wx - pt.x, wy - pt.y);
        if (d <= bestDist) {
          bestDist = d;
          best = { kind: 'mountain', id: m.id, polyIdx: k, x: pt.x, y: pt.y, label: `${m.id} [${k < sLen ? 'S' : 'P'}#${k}]` };
        }
      }
    }
    if (arenaKey === 'ARENA_1') return best;
  }

  const list = getActivePlatformsList();
  for (let i = 0; i < list.length; i++) {
    const p = list[i];
    if (!p || p.intact === false || p.destroyed || (hasPolys && p.isClosedPolygon)) continue;
    const key = getPlatformKey(p, i);
    const pts = (Array.isArray(p.polygon) && p.polygon.length >= 3) ? p.polygon : (Array.isArray(p.surfacePoints) && p.surfacePoints.length >= 2 ? p.surfacePoints : null);
    if (pts) {
      for (let k = 0; k < pts.length; k++) {
        const d = Math.hypot(wx - pts[k].x, wy - pts[k].y);
        if (d <= bestDist) { bestDist = d; best = { kind: 'poly', id: key, ptIdx: k, x: pts[k].x, y: pts[k].y, label: `${key} [#${k}]` }; }
      }
    } else if (typeof p.x === 'number' && typeof p.y === 'number') {
      const w = p.w ?? p.width ?? 0, h = p.h ?? p.height ?? 0;
      if (w <= 0 || h <= 0 || w > 12000 || h > 12000) continue;
      const cands = [
        { sub: 'nw', x: p.x, y: p.y }, { sub: 'ne', x: p.x + w, y: p.y },
        { sub: 'se', x: p.x + w, y: p.y + h }, { sub: 'sw', x: p.x, y: p.y + h },
        { sub: 'center', x: p.x + w * 0.5, y: p.y + h * 0.5 }
      ];
      for (let k = 0; k < cands.length; k++) {
        const d = Math.hypot(wx - cands[k].x, wy - cands[k].y);
        if (d <= bestDist) { bestDist = d; best = { kind: 'rect', id: key, sub: cands[k].sub, x: cands[k].x, y: cands[k].y, label: `${key} [${cands[k].sub.toUpperCase()}]` }; }
      }
    }
  }
  return best;
}

function findNearestPolyEdge(wx, wy, hitR) {
  let best = null, bestDist = hitR;
  const targets = hasActiveClosedPolygons()
    ? getActivePolygonPlatforms().map(m => ({ kind: 'mountain', id: m.id, pts: m.polygon, closed: true }))
    : getActivePlatformsList().map((p, i) => {
      if (!p) return null;
      if (Array.isArray(p.polygon) && p.polygon.length >= 3) return { kind: 'poly', id: getPlatformKey(p, i), pts: p.polygon, closed: true };
      if (Array.isArray(p.surfacePoints) && p.surfacePoints.length >= 2) return { kind: 'poly', id: getPlatformKey(p, i), pts: p.surfacePoints, closed: false };
      return null;
    }).filter(Boolean);

  for (let i = 0; i < targets.length; i++) {
    const tgt = targets[i], n = tgt.pts.length;
    const edgeCount = tgt.closed ? n : (n - 1);
    for (let k = 0; k < edgeCount; k++) {
      const a = tgt.pts[k], c = tgt.pts[(k + 1) % n];
      const vx = c.x - a.x, vy = c.y - a.y, lenSq = vx * vx + vy * vy;
      if (lenSq < 1) continue;
      const t = clamp(((wx - a.x) * vx + (wy - a.y) * vy) / lenSq, 0, 1);
      const px = a.x + vx * t, py = a.y + vy * t, d = Math.hypot(wx - px, wy - py);
      if (d <= bestDist) { bestDist = d; best = { kind: tgt.kind, id: tgt.id, edgeIdx: k, x: px, y: py }; }
    }
  }
  return best;
}

function onPointerDown(e) {
  if (!collisionEditorState.enabled) return;
  e.stopImmediatePropagation();
  e.preventDefault();
  syncArenaChangeIfNeeded();
  const zoom = (camera && camera.zoom) ? camera.zoom : 1;
  const hitWorld = ((e.pointerType === 'touch') ? TOUCH_HIT_RADIUS_PX : MOUSE_HIT_RADIUS_PX) / Math.max(0.2, zoom);
  const wPos = screenToWorld(e.clientX, e.clientY);
  const mode = collisionEditorState.mode;

  if (mode === 'ADD') {
    const edge = findNearestPolyEdge(wPos.x, wPos.y, hitWorld * 1.15);
    const ok = edge && (edge.kind === 'mountain'
      ? insertMountainVertex(edge.id, edge.edgeIdx, wPos.x, wPos.y, true)
      : insertPlatformPolyVertex(edge.id, edge.edgeIdx, wPos.x, wPos.y, true));
    if (ok) {
      collisionEditorState.selected = { kind: edge.kind, id: edge.id, x: Math.round(wPos.x), y: Math.round(wPos.y), label: `${edge.id} [+PKT]` };
      syncToolbarUI();
    }
    return;
  }
  const hit = findNearestHandle(wPos.x, wPos.y, hitWorld);
  if (mode === 'DEL') {
    if (hit && (hit.kind === 'mountain' || hit.kind === 'poly')) {
      if (hit.kind === 'mountain') deleteMountainVertex(hit.id, hit.polyIdx, true);
      else deletePlatformPolyVertex(hit.id, hit.ptIdx, true);
      collisionEditorState.selected = null;
      syncToolbarUI();
    }
    return;
  }
  if (hit) {
    pushUndoSnapshot(snapshotTarget(hit.kind, hit.id));
    collisionEditorState.dragging = { ...hit, pointerId: e.pointerId };
    collisionEditorState.selected = { ...hit };
    try { _boundCanvas?.setPointerCapture(e.pointerId); } catch (_) {}
  } else if (collisionEditorState.freeCamera) {
    collisionEditorState.panning = { pointerId: e.pointerId, startClientX: e.clientX, startClientY: e.clientY, startCamX: camera.x, startCamY: camera.y };
    try { _boundCanvas?.setPointerCapture(e.pointerId); } catch (_) {}
  }
}

function onPointerMove(e) {
  if (!collisionEditorState.enabled) return;
  const drag = collisionEditorState.dragging, pan = collisionEditorState.panning;
  if (!drag && !pan) return;
  e.stopImmediatePropagation();
  e.preventDefault();
  if (drag && drag.pointerId === e.pointerId) {
    const wPos = screenToWorld(e.clientX, e.clientY);
    if (drag.kind === 'mountain') {
      moveMountainVertex(drag.id, drag.polyIdx, wPos.x, wPos.y, false);
      const pt = getMountainById(drag.id)?.polygon[drag.polyIdx];
      if (pt) { drag.x = pt.x; drag.y = pt.y; collisionEditorState.selected = { ...drag }; }
    } else if (drag.kind === 'vine') {
      moveVineHandle(drag.id, drag.sub, wPos.x, wPos.y, false);
      const ch = getVineById(drag.id);
      if (ch) {
        drag.x = drag.sub === 'start' ? ch.x1 : (drag.sub === 'end' ? ch.x2 : (ch.x1 + ch.x2) * 0.5);
        drag.y = drag.sub === 'start' ? ch.y1 : (drag.sub === 'end' ? ch.y2 : (ch.y1 + ch.y2) * 0.5 + ch.sag);
        collisionEditorState.selected = { ...drag };
      }
    } else if (drag.kind === 'poly') {
      movePlatformPolyVertex(drag.id, drag.ptIdx, wPos.x, wPos.y, false);
      const found = findPlatformByKey(drag.id);
      const arr = found?.plat?.polygon || found?.plat?.surfacePoints;
      if (arr && arr[drag.ptIdx]) { drag.x = arr[drag.ptIdx].x; drag.y = arr[drag.ptIdx].y; collisionEditorState.selected = { ...drag }; }
    } else if (drag.kind === 'rect') {
      moveRectHandle(drag.id, drag.sub, wPos.x, wPos.y, false);
      drag.x = Math.round(wPos.x); drag.y = Math.round(wPos.y);
      collisionEditorState.selected = { ...drag };
    }
  } else if (pan && pan.pointerId === e.pointerId) {
    const zoom = (camera && camera.zoom) ? camera.zoom : 1;
    const lim = getWorldLimits();
    camera.x = clamp(pan.startCamX - (e.clientX - pan.startClientX) / zoom, lim.minX, lim.maxX - (camera.viewWidth || 1000));
    camera.y = clamp(pan.startCamY - (e.clientY - pan.startClientY) / zoom, lim.minY, lim.maxY - (camera.viewHeight || 600));
  }
}

function onPointerUp(e) {
  if (!collisionEditorState.enabled) return;
  if (collisionEditorState.dragging || collisionEditorState.panning) {
    e.stopImmediatePropagation();
    e.preventDefault();
    try { _boundCanvas?.releasePointerCapture(e.pointerId); } catch (_) {}
  }
  collisionEditorState.dragging = null;
  collisionEditorState.panning = null;
  syncToolbarUI();
}

function blockTouchInCapture(e) {
  if (!collisionEditorState.enabled) return;
  e.stopImmediatePropagation();
  e.preventDefault();
}

function applyBotAndPlayerProtection(freeze) {
  if (typeof window === 'undefined') return;
  const bots = (typeof window.getActiveBots === 'function') ? window.getActiveBots() : (window.bot ? [window.bot] : []);
  if (freeze) {
    if (!_savedBotFrozen) _savedBotFrozen = bots.map(b => ({ ref: b, frozen: !!b?.frozen }));
    for (let i = 0; i < bots.length; i++) if (bots[i]) bots[i].frozen = true;
    if (window.player && _savedSpawnProt === null) {
      _savedSpawnProt = window.player.spawnProtectionTimer || 0;
      window.player.spawnProtectionTimer = 9999;
    }
  } else {
    if (Array.isArray(_savedBotFrozen)) {
      for (let i = 0; i < _savedBotFrozen.length; i++) if (_savedBotFrozen[i].ref) _savedBotFrozen[i].ref.frozen = _savedBotFrozen[i].frozen;
      _savedBotFrozen = null;
    }
    if (window.player && _savedSpawnProt !== null) {
      window.player.spawnProtectionTimer = _savedSpawnProt;
      _savedSpawnProt = null;
    }
  }
}

function syncArenaChangeIfNeeded() {
  const curKey = getActiveCollisionArenaKey();
  if (collisionEditorState.arenaKey !== curKey) {
    collisionEditorState.arenaKey = curKey;
    collisionEditorState.dirtyIds.clear();
    collisionEditorState.undoStack.length = 0;
    collisionEditorState.selected = null;
    collisionEditorState.dragging = null;
    collisionEditorState.panning = null;
    syncToolbarUI();
  }
}

export function onCollisionEditorArenaSwitch() {
  syncArenaChangeIfNeeded();
  if (collisionEditorState.enabled) {
    setCollisionEditorEnabled(false);
  }
  if (collisionEditorState.previewEnabled) {
    setArena1DebugCollisions(getActiveCollisionArenaKey() === 'ARENA_1');
  }
  notifySyncCallbacks();
}

function notifySyncCallbacks() {
  _syncUICallbacks.forEach(cb => { try { cb(); } catch (_) {} });
}

export function registerCollisionEditorSync(cb) {
  if (typeof cb === 'function') _syncUICallbacks.add(cb);
}

export function isCollisionPreviewEnabled() {
  return !!collisionEditorState.previewEnabled;
}

export function isCollisionEditorEnabled() {
  return !!collisionEditorState.enabled;
}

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
  window._syncUniversalCollisionPreview = (val) => {
    collisionEditorState.previewEnabled = !!val;
    setArena1DebugCollisions(!!val);
    syncGlobalOverlayHook();
    notifySyncCallbacks();
  };
}

export function setCollisionPreviewEnabled(flag) {
  const next = !!flag;
  collisionEditorState.previewEnabled = next;
  setArena1DebugCollisions(next);
  syncGlobalOverlayHook();
  notifySyncCallbacks();
  return next;
}

export function toggleCollisionPreview() {
  return setCollisionPreviewEnabled(!collisionEditorState.previewEnabled);
}

export function setCollisionEditorFreeCamera(flag) {
  collisionEditorState.freeCamera = !!flag;
  syncGlobalOverlayHook();
  applyBotAndPlayerProtection(collisionEditorState.enabled && collisionEditorState.freeCamera);
  syncToolbarUI();
}

export function setCollisionEditorMode(mode) {
  if (mode === 'MOVE' || mode === 'ADD' || mode === 'DEL') {
    collisionEditorState.mode = mode;
    syncToolbarUI();
  }
}

function openExportModal() {
  if (typeof document === 'undefined' || !document.body || typeof document.body.appendChild !== 'function') return;
  if (!_modalEl) {
    _modalEl = document.createElement('div');
    _modalEl.id = 'col-export-modal';
    _modalEl.style.cssText = 'position:fixed;inset:0;z-index:10050;background:rgba(2,6,23,0.82);display:flex;align-items:center;justify-content:center;padding:12px;';
    const box = document.createElement('div');
    box.style.cssText = 'width:min(680px,96vw);max-height:86vh;background:#0f172a;border:1px solid #38bdf8;border-radius:8px;padding:12px;display:flex;flex-direction:column;gap:8px;color:#e2e8f0;font-family:monospace;';
    const hdr = document.createElement('div');
    hdr.id = 'col-export-hdr';
    hdr.style.cssText = 'font-size:12px;font-weight:700;';
    _modalTextarea = document.createElement('textarea');
    _modalTextarea.readOnly = true;
    _modalTextarea.style.cssText = 'width:100%;height:48vh;background:#020617;color:#bef264;border:1px solid #334155;border-radius:4px;padding:8px;font-size:11px;font-family:monospace;resize:none;box-sizing:border-box;';
    const bar = document.createElement('div');
    bar.style.cssText = 'display:flex;gap:6px;flex-wrap:wrap;justify-content:flex-end;';
    const mkBtn = (txt, bg, fn) => {
      const b = document.createElement('button');
      b.type = 'button'; b.textContent = txt;
      b.style.cssText = `padding:7px 10px;border-radius:5px;border:1px solid #475569;background:${bg};color:#f8fafc;font-size:11px;font-weight:700;cursor:pointer;`;
      b.addEventListener('click', (ev) => { ev.stopPropagation(); fn(); });
      return b;
    };
    _modalToggleBtn = mkBtn('POKAZ: TYLKO ZMIENIONE', '#1e293b', () => { _modalShowAll = !_modalShowAll; refreshExportModalText(); });
    bar.append(
      _modalToggleBtn,
      mkBtn('ZAZNACZ WSZYSTKO', '#1e293b', () => { _modalTextarea.focus(); _modalTextarea.select(); }),
      mkBtn('KOPIUJ', '#0284c7', () => copyTextToClipboard(_modalTextarea.value)),
      mkBtn('ZAMKNIJ', '#334155', () => { _modalEl.style.display = 'none'; })
    );
    box.append(hdr, _modalTextarea, bar);
    _modalEl.appendChild(box);
    _modalEl.addEventListener('pointerdown', (ev) => ev.stopPropagation());
    document.body.appendChild(_modalEl);
  }
  const hdrEl = document.getElementById('col-export-hdr');
  if (hdrEl) hdrEl.textContent = `EKSPORT KORDYNATOW ${getActiveCollisionArenaKey()} (WKLEJ AGENTOWI)`;
  _modalShowAll = collisionEditorState.dirtyIds.size === 0;
  refreshExportModalText();
  _modalEl.style.display = 'flex';
  copyTextToClipboard(_modalTextarea.value);
}

function refreshExportModalText() {
  if (!_modalTextarea || !_modalToggleBtn) return;
  _modalTextarea.value = exportModifiedCoords(_modalShowAll);
  _modalToggleBtn.textContent = _modalShowAll ? 'POKAZ: WSZYSTKIE' : `POKAZ: TYLKO ZMIENIONE (${collisionEditorState.dirtyIds.size})`;
}

function copyTextToClipboard(text) {
  collisionEditorState.lastStatusMsg = `SKOPIOWANO (${collisionEditorState.dirtyIds.size || 'ALL'})`;
  if (typeof navigator !== 'undefined' && navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
    navigator.clipboard.writeText(text).catch(() => {});
  }
  syncToolbarUI();
}

function ensureToolbarDOM() {
  if (typeof document === 'undefined' || !document.body || typeof document.body.appendChild !== 'function' || _toolbarEl) return;
  const el = document.createElement('div');
  if (!el || typeof el.addEventListener !== 'function' || typeof el.append !== 'function') return;
  _toolbarEl = el;
  _toolbarEl.id = 'a1-col-editor-toolbar';
  _toolbarEl.style.cssText = 'position:fixed;left:50%;bottom:8px;transform:translateX(-50%);z-index:10040;display:none;align-items:center;gap:5px;flex-wrap:wrap;justify-content:center;padding:6px 8px;background:rgba(2,6,23,0.92);border:1px solid #38bdf8;border-radius:8px;max-width:98vw;font-family:monospace;pointer-events:auto;';
  _toolbarEl.addEventListener('pointerdown', (e) => e.stopPropagation());
  _toolbarEl.addEventListener('touchstart', (e) => e.stopPropagation(), { passive: false });
  const mk = (id, label, onClick) => {
    const b = document.createElement('button');
    b.type = 'button'; b.id = id; b.textContent = label;
    b.style.cssText = 'padding:6px 9px;border-radius:5px;border:1px solid #475569;background:#1e293b;color:#e2e8f0;font-size:11px;font-weight:700;cursor:pointer;touch-action:manipulation;';
    b.addEventListener('click', (e) => { e.stopPropagation(); e.preventDefault(); onClick(); });
    return b;
  };
  const legend = document.createElement('span');
  legend.style.cssText = 'font-size:10px;color:#94a3b8;display:inline-flex;gap:6px;align-items:center;margin-right:4px;';
  legend.innerHTML = '<b style="color:#bef264">GRZBIET</b><b style="color:#f87171">BRYLA</b><b style="color:#38bdf8">JEDNOSTR.</b><b style="color:#fb923c">OSLONA</b>';
  _toolbarEl.append(
    legend,
    mk('a1-ed-move', 'PRZESUN', () => setCollisionEditorMode('MOVE')),
    mk('a1-ed-add', '+ PKT', () => setCollisionEditorMode('ADD')),
    mk('a1-ed-del', '- PKT', () => setCollisionEditorMode('DEL')),
    mk('a1-ed-undo', 'COFNIJ (0)', () => undoCollisionEdit()),
    mk('a1-ed-cam', 'WOLNA KAMERA: WL', () => setCollisionEditorFreeCamera(!collisionEditorState.freeCamera)),
    mk('a1-ed-zout', 'ZOOM -', () => { camera.zoom = clamp((camera.zoom || 0.8) - 0.12, 0.28, 2.0); }),
    mk('a1-ed-zin', 'ZOOM +', () => { camera.zoom = clamp((camera.zoom || 0.8) + 0.12, 0.28, 2.0); }),
    mk('a1-ed-copy', 'KOPIUJ', () => openExportModal()),
    mk('a1-ed-test', 'TESTUJ', () => setCollisionEditorEnabled(false))
  );
  document.body.appendChild(_toolbarEl);
}

function syncToolbarUI() {
  if (!_toolbarEl) return;
  _toolbarEl.style.display = collisionEditorState.enabled ? 'flex' : 'none';
  const m = collisionEditorState.mode;
  const setAct = (id, active, col) => {
    const el = document.getElementById(id);
    if (el) { el.style.background = active ? col : '#1e293b'; el.style.borderColor = active ? '#f8fafc' : '#475569'; }
  };
  setAct('a1-ed-move', m === 'MOVE', '#0284c7');
  setAct('a1-ed-add', m === 'ADD', '#15803d');
  setAct('a1-ed-del', m === 'DEL', '#b91c1c');
  setAct('a1-ed-cam', collisionEditorState.freeCamera, '#7c3aed');
  const undoBtn = document.getElementById('a1-ed-undo');
  if (undoBtn) undoBtn.textContent = `COFNIJ (${collisionEditorState.undoStack.length})`;
  const camBtn = document.getElementById('a1-ed-cam');
  if (camBtn) camBtn.textContent = collisionEditorState.freeCamera ? 'WOLNA KAMERA: WL' : 'WOLNA KAMERA: WYL';
  const copyBtn = document.getElementById('a1-ed-copy');
  if (copyBtn) copyBtn.textContent = collisionEditorState.dirtyIds.size > 0 ? `KOPIUJ (${collisionEditorState.dirtyIds.size})` : 'KOPIUJ';
}

function attachCanvasListeners() {
  if (typeof document === 'undefined') return;
  const canvas = document.getElementById('game');
  if (!canvas || _boundCanvas === canvas || typeof canvas.addEventListener !== 'function') return;
  _boundCanvas = canvas;
  canvas.addEventListener('pointerdown', onPointerDown, true);
  canvas.addEventListener('pointermove', onPointerMove, true);
  canvas.addEventListener('pointerup', onPointerUp, true);
  canvas.addEventListener('pointercancel', onPointerUp, true);
  canvas.addEventListener('touchstart', blockTouchInCapture, { capture: true, passive: false });
  canvas.addEventListener('touchmove', blockTouchInCapture, { capture: true, passive: false });
  canvas.addEventListener('touchend', blockTouchInCapture, { capture: true, passive: false });
}

function detachCanvasListeners() {
  if (!_boundCanvas) return;
  _boundCanvas.removeEventListener('pointerdown', onPointerDown, true);
  _boundCanvas.removeEventListener('pointermove', onPointerMove, true);
  _boundCanvas.removeEventListener('pointerup', onPointerUp, true);
  _boundCanvas.removeEventListener('pointercancel', onPointerUp, true);
  _boundCanvas.removeEventListener('touchstart', blockTouchInCapture, true);
  _boundCanvas.removeEventListener('touchmove', blockTouchInCapture, true);
  _boundCanvas.removeEventListener('touchend', blockTouchInCapture, true);
  _boundCanvas = null;
}

export function setCollisionEditorEnabled(flag) {
  const next = !!flag;
  syncArenaChangeIfNeeded();
  collisionEditorState.enabled = next;
  collisionEditorState.dragging = null;
  collisionEditorState.panning = null;
  if (next) {
    collisionEditorState.previewEnabled = true;
    setArena1DebugCollisions(true);
    ensureToolbarDOM();
    attachCanvasListeners();
    applyBotAndPlayerProtection(collisionEditorState.freeCamera);
  } else {
    detachCanvasListeners();
    applyBotAndPlayerProtection(false);
    if (_modalEl) _modalEl.style.display = 'none';
  }
  syncGlobalOverlayHook();
  syncToolbarUI();
  notifySyncCallbacks();
  return next;
}

export function toggleCollisionEditor() {
  return setCollisionEditorEnabled(!collisionEditorState.enabled);
}

export function drawUniversalCollisionPreview(ctx, view) {
  if (!ctx || (!collisionEditorState.previewEnabled && !collisionEditorState.enabled)) return;
  const arenaKey = getActiveCollisionArenaKey();
  // Na ARENA_1 podglad obrysow rysuje juz drawArena1DebugCollisions (spiete z arena1State.debugCollisions)
  if (arenaKey === 'ARENA_1') return;

  const list = getActivePlatformsList();
  ctx.save();
  try {
    for (let i = 0; i < list.length; i++) {
      const p = list[i];
      if (!p || p.intact === false || p.destroyed || p.solid === false) continue;
      const isOneWay = !!(p.dropThrough || p.isDropThrough || p.oneWay);
      const isCover = !!(p.isCover || p.destructible);
      if (Array.isArray(p.polygon) && p.polygon.length >= 3) {
        const b = p._polyBounds;
        if (view && b && (b.maxX < view.left || b.minX > view.right || b.maxY < view.top || b.minY > view.bottom)) continue;
        const poly = p.polygon, pn = poly.length;
        ctx.beginPath();
        ctx.moveTo(poly[0].x, poly[0].y);
        for (let k = 1; k < pn; k++) ctx.lineTo(poly[k].x, poly[k].y);
        ctx.closePath();
        ctx.fillStyle = isCover ? 'rgba(251, 146, 60, 0.14)' : 'rgba(255, 72, 72, 0.10)';
        ctx.fill();
        ctx.beginPath();
        for (let k = 0; k < pn; k++) {
          if (isPolygonEdgeWalkable(poly, k)) continue;
          ctx.moveTo(poly[k].x, poly[k].y);
          ctx.lineTo(poly[(k + 1) % pn].x, poly[(k + 1) % pn].y);
        }
        ctx.strokeStyle = isCover ? 'rgba(251, 146, 60, 0.90)' : 'rgba(255, 72, 72, 0.85)';
        ctx.lineWidth = 2;
        ctx.stroke();
        ctx.beginPath();
        for (let k = 0; k < pn; k++) {
          if (!isPolygonEdgeWalkable(poly, k)) continue;
          ctx.moveTo(poly[k].x, poly[k].y);
          ctx.lineTo(poly[(k + 1) % pn].x, poly[(k + 1) % pn].y);
        }
        ctx.strokeStyle = 'rgba(205, 255, 64, 0.96)';
        ctx.lineWidth = 3;
        ctx.stroke();
      } else if (typeof p.x === 'number' && typeof p.y === 'number') {
        const w = p.w ?? p.width ?? 0, h = p.h ?? p.height ?? 0;
        if (w <= 0 || h <= 0) continue;
        if (view && (p.x + w < view.left || p.x > view.right || p.y + h < view.top || p.y > view.bottom)) continue;
        const dx = view ? Math.max(p.x, view.left) : p.x;
        const dy = view ? Math.max(p.y, view.top) : p.y;
        const dw = (view ? Math.min(p.x + w, view.right) : (p.x + w)) - dx;
        const dh = (view ? Math.min(p.y + h, view.bottom) : (p.y + h)) - dy;
        if (dw > 0 && dh > 0) {
          ctx.fillStyle = isCover ? 'rgba(251, 146, 60, 0.14)' : (isOneWay ? 'rgba(56, 189, 248, 0.10)' : 'rgba(255, 72, 72, 0.10)');
          ctx.fillRect(dx, dy, dw, dh);
          ctx.strokeStyle = isCover ? 'rgba(251, 146, 60, 0.92)' : (isOneWay ? 'rgba(56, 189, 248, 0.92)' : 'rgba(255, 72, 72, 0.85)');
          ctx.lineWidth = 2;
          ctx.strokeRect(dx, dy, dw, dh);
          if (!isOneWay && !isCover && p.y >= (view ? view.top : -1e9)) {
            ctx.strokeStyle = 'rgba(205, 255, 64, 0.95)';
            ctx.lineWidth = 3;
            ctx.beginPath();
            ctx.moveTo(dx, p.y); ctx.lineTo(dx + dw, p.y);
            ctx.stroke();
          }
        }
      }
      if (Array.isArray(p.surfacePoints) && p.surfacePoints.length >= 2) {
        ctx.strokeStyle = isOneWay ? 'rgba(56, 189, 248, 0.95)' : 'rgba(205, 255, 64, 0.96)';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(p.surfacePoints[0].x, p.surfacePoints[0].y);
        for (let k = 1; k < p.surfacePoints.length; k++) ctx.lineTo(p.surfacePoints[k].x, p.surfacePoints[k].y);
        ctx.stroke();
      }
    }
  } finally {
    ctx.restore();
  }
}

export function drawCollisionEditorHandles(ctx, view) {
  if (!ctx || !collisionEditorState.enabled) return;
  const arenaKey = getActiveCollisionArenaKey();
  const zoom = (camera && camera.zoom) ? camera.zoom : 1;
  const rHandle = clamp(6.5 / zoom, 4.5, 11);
  const lineW = clamp(1.8 / zoom, 1.2, 3.0);
  const active = collisionEditorState.dragging || collisionEditorState.selected;

  ctx.save();
  try {
    ctx.lineWidth = lineW;
    const hasPolys = hasActiveClosedPolygons();
    if (hasPolys) {
      const polys = getActivePolygonPlatforms();
      for (let i = 0; i < polys.length; i++) {
        const m = polys[i], b = m._polyBounds;
        if (view && b && (b.maxX < view.left - 60 || b.minX > view.right + 60 || b.maxY < view.top - 60 || b.minY > view.bottom + 60)) continue;
        const sLen = Array.isArray(m.surfacePoints) ? m.surfacePoints.length : 0;
        for (let k = 0; k < m.polygon.length; k++) {
          const pt = m.polygon[k];
          if (view && (pt.x < view.left - 40 || pt.x > view.right + 40 || pt.y < view.top - 40 || pt.y > view.bottom + 40)) continue;
          const isWalkableNode = (k < sLen) || isPolygonEdgeWalkable(m.polygon, k) || isPolygonEdgeWalkable(m.polygon, k - 1);
          ctx.fillStyle = isWalkableNode ? '#bef264' : '#f87171';
          ctx.strokeStyle = '#0f172a';
          ctx.beginPath(); ctx.arc(pt.x, pt.y, rHandle, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
        }
      }
    }
    if (arenaKey === 'ARENA_1') {
      const dSize = rHandle * 1.25;
      for (let i = 0; i < ARENA_1_VINE_CHAINS.length; i++) {
        const v = ARENA_1_VINE_CHAINS[i];
        const handles = [{ x: v.x1, y: v.y1 }, { x: v.x2, y: v.y2 }, { x: (v.x1 + v.x2) * 0.5, y: (v.y1 + v.y2) * 0.5 + v.sag }];
        ctx.fillStyle = '#22d3ee'; ctx.strokeStyle = '#0f172a';
        for (let k = 0; k < handles.length; k++) {
          const h = handles[k];
          ctx.beginPath();
          ctx.moveTo(h.x, h.y - dSize); ctx.lineTo(h.x + dSize, h.y);
          ctx.lineTo(h.x, h.y + dSize); ctx.lineTo(h.x - dSize, h.y);
          ctx.closePath(); ctx.fill(); ctx.stroke();
        }
      }
    } else {
      const list = getActivePlatformsList();
      for (let i = 0; i < list.length; i++) {
        const p = list[i];
        if (!p || p.intact === false || p.destroyed || p.solid === false || (hasPolys && p.isClosedPolygon)) continue;
        const pts = (Array.isArray(p.polygon) && p.polygon.length >= 3) ? p.polygon : (Array.isArray(p.surfacePoints) && p.surfacePoints.length >= 2 ? p.surfacePoints : null);
        if (pts) {
          for (let k = 0; k < pts.length; k++) {
            const pt = pts[k];
            if (view && (pt.x < view.left - 40 || pt.x > view.right + 40 || pt.y < view.top - 40 || pt.y > view.bottom + 40)) continue;
            ctx.fillStyle = '#bef264'; ctx.strokeStyle = '#0f172a';
            ctx.beginPath(); ctx.arc(pt.x, pt.y, rHandle, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
          }
        } else if (typeof p.x === 'number' && typeof p.y === 'number') {
          const w = p.w ?? p.width ?? 0, h = p.h ?? p.height ?? 0;
          if (w <= 0 || h <= 0 || w > 12000 || h > 12000) continue;
          if (view && (p.x + w < view.left - 40 || p.x > view.right + 40 || p.y + h < view.top - 40 || p.y > view.bottom + 40)) continue;
          const isOneWay = !!(p.dropThrough || p.isDropThrough || p.oneWay);
          const isCover = !!(p.isCover || p.destructible);
          const corners = [{ x: p.x, y: p.y }, { x: p.x + w, y: p.y }, { x: p.x + w, y: p.y + h }, { x: p.x, y: p.y + h }];
          ctx.fillStyle = isCover ? '#fb923c' : (isOneWay ? '#38bdf8' : '#f87171');
          ctx.strokeStyle = '#0f172a';
          for (let k = 0; k < corners.length; k++) {
            ctx.beginPath(); ctx.arc(corners[k].x, corners[k].y, rHandle * 0.9, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
          }
          const cx = p.x + w * 0.5, cy = p.y + h * 0.5, cs = rHandle * 1.1;
          ctx.fillStyle = '#bef264';
          ctx.fillRect(cx - cs * 0.5, cy - cs * 0.5, cs, cs);
          ctx.strokeRect(cx - cs * 0.5, cy - cs * 0.5, cs, cs);
        }
      }
    }

    if (active && typeof active.x === 'number' && typeof active.y === 'number') {
      const chR = rHandle * 2.1;
      ctx.strokeStyle = '#facc15';
      ctx.lineWidth = lineW * 1.2;
      ctx.beginPath();
      ctx.moveTo(active.x - chR, active.y); ctx.lineTo(active.x + chR, active.y);
      ctx.moveTo(active.x, active.y - chR); ctx.lineTo(active.x, active.y + chR);
      ctx.stroke();
      const labelText = `${active.label || active.id} X:${Math.round(active.x)} Y:${Math.round(active.y)}`;
      const fontPx = clamp(Math.round(13 / zoom), 11, 22);
      ctx.font = `700 ${fontPx}px monospace`;
      const tw = (typeof ctx.measureText === 'function') ? ctx.measureText(labelText).width : (labelText.length * fontPx * 0.62);
      const padX = 8 / zoom, boxH = fontPx + 10 / zoom, boxW = tw + padX * 2;
      const boxX = active.x - boxW * 0.5, boxY = active.y - 46 / zoom - boxH;
      ctx.fillStyle = 'rgba(2, 6, 23, 0.92)';
      ctx.fillRect(boxX, boxY, boxW, boxH);
      ctx.strokeStyle = '#facc15';
      ctx.strokeRect(boxX, boxY, boxW, boxH);
      ctx.fillStyle = '#fef08a';
      if (typeof ctx.fillText === 'function') ctx.fillText(labelText, boxX + padX, boxY + boxH - 6 / zoom);
    }
  } finally {
    ctx.restore();
  }
}

export function drawUniversalCollisionOverlay(ctx, view) {
  if (!ctx || (!collisionEditorState.previewEnabled && !collisionEditorState.enabled)) return;
  drawUniversalCollisionPreview(ctx, view);
  if (collisionEditorState.enabled && getActiveCollisionArenaKey() !== 'ARENA_1') {
    drawCollisionEditorHandles(ctx, view);
  }
}
