// =========================================================================
// DEV/ARENA1COLLISIONEDITOR.JS - INTERAKTYWNY EDYTOR KOLIZJI ARENA_1 (MYSZ + DOTYK)
// Przeciaganie wierzcholkow gor (surfacePoints + polygon) i lian na zywo,
// stos Undo (>=40), WOLNA KAMERA + PAUZA botow oraz eksport kordynatow do schowka.
// ZERO narzutu gdy enabled=false; ZERO clip/pattern/gradient/shadowBlur/filter/gCO.
// =========================================================================

import { ARENA_1_MOUNTAINS, ARENA_1_VINE_CHAINS, ARENA_1_GAP_VINES } from '../arenas/arena1/layout.js';
import { setArena1DebugCollisions } from '../arenas/arena1/state.js';
import { camera } from '../camera.js';

const MAX_UNDO_STEPS = 60;
const TOUCH_HIT_RADIUS_PX = 24;
const MOUSE_HIT_RADIUS_PX = 14;

export const arena1CollisionEditorState = {
  enabled: false,
  mode: 'MOVE', // 'MOVE' | 'ADD' | 'DEL'
  freeCamera: true,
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
let _syncDevBtnCb = null;

const clamp = (v, lo, hi) => (v < lo ? lo : (v > hi ? hi : v));
const getMountainById = (id) => ARENA_1_MOUNTAINS.find(m => m && m.id === id) || null;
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

export function recomputeMountainGeometry(m) {
  if (!m || !Array.isArray(m.polygon) || m.polygon.length < 3) return;
  if (Array.isArray(m.surfacePoints)) {
    const sLen = Math.min(m.surfacePoints.length, m.polygon.length);
    for (let i = 0; i < sLen; i++) m.polygon[i] = m.surfacePoints[i];
  }
  let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
  for (let i = 0; i < m.polygon.length; i++) {
    const pt = m.polygon[i];
    if (pt.x < minX) minX = pt.x;
    if (pt.x > maxX) maxX = pt.x;
    if (pt.y < minY) minY = pt.y;
    if (pt.y > maxY) maxY = pt.y;
  }
  const w = Math.max(1, maxX - minX);
  const h = Math.max(1, maxY - minY);
  m._polyBounds = { minX, maxX, minY, maxY };
  m.x = minX; m.y = minY; m.w = w; m.h = h;
  m.width = w; m.height = h; m.thickness = h; m.rockDepth = h;
  if (m.id === 'a1_torn_upper' || m.id === 'a1_torn_lower') recomputeTornGapVines();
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

function snapshotTarget(kind, id) {
  if (kind === 'mountain') {
    const m = getMountainById(id);
    if (!m) return null;
    return {
      kind: 'mountain', id,
      surfCount: Array.isArray(m.surfacePoints) ? m.surfacePoints.length : 0,
      polygon: m.polygon.map(p => ({ x: p.x, y: p.y })),
      wasDirty: arena1CollisionEditorState.dirtyIds.has(id)
    };
  }
  if (kind === 'vine') {
    const ch = getVineById(id);
    if (!ch) return null;
    return {
      kind: 'vine', id, x1: ch.x1, y1: ch.y1, x2: ch.x2, y2: ch.y2, sag: ch.sag,
      wasDirty: arena1CollisionEditorState.dirtyIds.has(id)
    };
  }
  return null;
}

function pushUndoSnapshot(snap) {
  if (!snap) return;
  const stack = arena1CollisionEditorState.undoStack;
  stack.push(snap);
  if (stack.length > MAX_UNDO_STEPS) stack.shift();
  syncToolbarUI();
}

export function undoArena1CollisionEdit() {
  const snap = arena1CollisionEditorState.undoStack.pop();
  if (!snap) return false;
  if (snap.kind === 'mountain') {
    const m = getMountainById(snap.id);
    if (m) {
      const rebuilt = snap.polygon.map(p => ({ x: p.x, y: p.y }));
      m.polygon.length = 0;
      m.surfacePoints.length = 0;
      for (let i = 0; i < rebuilt.length; i++) {
        m.polygon.push(rebuilt[i]);
        if (i < snap.surfCount) m.surfacePoints.push(rebuilt[i]);
      }
      recomputeMountainGeometry(m);
    }
  } else if (snap.kind === 'vine') {
    const ch = getVineById(snap.id);
    if (ch) {
      ch.x1 = snap.x1; ch.y1 = snap.y1; ch.x2 = snap.x2; ch.y2 = snap.y2; ch.sag = snap.sag;
      recomputeVineChain(ch);
    }
  }
  if (!snap.wasDirty) arena1CollisionEditorState.dirtyIds.delete(snap.id);
  arena1CollisionEditorState.selected = null;
  syncToolbarUI();
  return true;
}

export function moveMountainVertex(mountainId, polyIdx, newX, newY, recordUndo = true) {
  const m = getMountainById(mountainId);
  if (!m || polyIdx < 0 || polyIdx >= m.polygon.length) return false;
  if (recordUndo) pushUndoSnapshot(snapshotTarget('mountain', mountainId));
  m.polygon[polyIdx].x = Math.round(clamp(newX, -200, 4200));
  m.polygon[polyIdx].y = Math.round(clamp(newY, -100, 3960));
  if (polyIdx < m.surfacePoints.length) m.surfacePoints[polyIdx] = m.polygon[polyIdx];
  recomputeMountainGeometry(m);
  arena1CollisionEditorState.dirtyIds.add(mountainId);
  return true;
}

export function insertMountainVertex(mountainId, edgeIdx, newX, newY, recordUndo = true) {
  const m = getMountainById(mountainId);
  if (!m || edgeIdx < 0 || edgeIdx >= m.polygon.length) return false;
  if (recordUndo) pushUndoSnapshot(snapshotTarget('mountain', mountainId));
  const pt = { x: Math.round(clamp(newX, -200, 4200)), y: Math.round(clamp(newY, -100, 3960)) };
  m.polygon.splice(edgeIdx + 1, 0, pt);
  if (edgeIdx < m.surfacePoints.length - 1) m.surfacePoints.splice(edgeIdx + 1, 0, pt);
  recomputeMountainGeometry(m);
  arena1CollisionEditorState.dirtyIds.add(mountainId);
  return true;
}

export function deleteMountainVertex(mountainId, polyIdx, recordUndo = true) {
  const m = getMountainById(mountainId);
  if (!m || polyIdx < 0 || polyIdx >= m.polygon.length || m.polygon.length <= 4) return false;
  const isSurface = polyIdx < m.surfacePoints.length;
  if (isSurface && m.surfacePoints.length <= 3) return false;
  if (recordUndo) pushUndoSnapshot(snapshotTarget('mountain', mountainId));
  m.polygon.splice(polyIdx, 1);
  if (isSurface) m.surfacePoints.splice(polyIdx, 1);
  recomputeMountainGeometry(m);
  arena1CollisionEditorState.dirtyIds.add(mountainId);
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
  arena1CollisionEditorState.dirtyIds.add(vineId);
  return true;
}

export function exportModifiedCoords(includeAll = false) {
  const dirty = arena1CollisionEditorState.dirtyIds;
  const useAll = includeAll || dirty.size === 0;
  const out = ['// ARENA_1 (Gory Alleluja) - Eksport kordynatow z Edytora Kolizji'];
  const mtns = useAll ? ARENA_1_MOUNTAINS : ARENA_1_MOUNTAINS.filter(m => dirty.has(m.id));
  for (let i = 0; i < mtns.length; i++) {
    const m = mtns[i];
    const fmt = (arr) => arr.map(p => `  { x: ${Math.round(p.x)}, y: ${Math.round(p.y)} }`).join(',\n');
    out.push(`\n// GORA: ${m.id} (${m.name || m.id})`);
    out.push(`topPoints: [\n${fmt(m.surfacePoints)}\n],`);
    out.push(`restPolygonPoints: [\n${fmt(m.polygon.slice(m.surfacePoints.length))}\n]`);
  }
  const vines = useAll ? ARENA_1_VINE_CHAINS : ARENA_1_VINE_CHAINS.filter(v => dirty.has(v.id));
  for (let i = 0; i < vines.length; i++) {
    const v = vines[i];
    out.push(`\n// LIANA: ${v.id}`);
    out.push(`{ id: '${v.id}', start: { x: ${Math.round(v.x1)}, y: ${Math.round(v.y1)} }, end: { x: ${Math.round(v.x2)}, y: ${Math.round(v.y2)} }, sag: ${Math.round(v.sag)} }`);
  }
  return out.join('\n');
}

function screenToWorld(clientX, clientY) {
  const rect = _boundCanvas ? _boundCanvas.getBoundingClientRect() : { left: 0, top: 0 };
  const zoom = (camera && camera.zoom) ? camera.zoom : 1;
  return { x: (camera ? camera.x : 0) + (clientX - rect.left) / zoom, y: (camera ? camera.y : 0) + (clientY - rect.top) / zoom };
}

function findNearestHandle(wx, wy, hitR) {
  let best = null, bestDist = hitR;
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
  for (let i = 0; i < ARENA_1_MOUNTAINS.length; i++) {
    const m = ARENA_1_MOUNTAINS[i], b = m._polyBounds;
    if (b && (wx < b.minX - hitR || wx > b.maxX + hitR || wy < b.minY - hitR || wy > b.maxY + hitR)) continue;
    const sLen = m.surfacePoints.length;
    for (let k = 0; k < m.polygon.length; k++) {
      const pt = m.polygon[k], d = Math.hypot(wx - pt.x, wy - pt.y);
      if (d <= bestDist) {
        bestDist = d;
        const isSurf = k < sLen;
        best = { kind: 'mountain', id: m.id, polyIdx: k, isSurface: isSurf, x: pt.x, y: pt.y, label: `${m.id} [${isSurf ? 'S' : 'P'}#${k}]` };
      }
    }
  }
  return best;
}

function findNearestMountainEdge(wx, wy, hitR) {
  let best = null, bestDist = hitR;
  for (let i = 0; i < ARENA_1_MOUNTAINS.length; i++) {
    const m = ARENA_1_MOUNTAINS[i], b = m._polyBounds;
    if (b && (wx < b.minX - hitR || wx > b.maxX + hitR || wy < b.minY - hitR || wy > b.maxY + hitR)) continue;
    for (let k = 0; k < m.polygon.length; k++) {
      const a = m.polygon[k], c = m.polygon[(k + 1) % m.polygon.length];
      const vx = c.x - a.x, vy = c.y - a.y, lenSq = vx * vx + vy * vy;
      if (lenSq < 1) continue;
      const t = clamp(((wx - a.x) * vx + (wy - a.y) * vy) / lenSq, 0, 1);
      const px = a.x + vx * t, py = a.y + vy * t, d = Math.hypot(wx - px, wy - py);
      if (d <= bestDist) { bestDist = d; best = { mountainId: m.id, edgeIdx: k, x: px, y: py }; }
    }
  }
  return best;
}

function onPointerDown(e) {
  if (!arena1CollisionEditorState.enabled) return;
  e.stopImmediatePropagation();
  e.preventDefault();
  const zoom = (camera && camera.zoom) ? camera.zoom : 1;
  const hitWorld = ((e.pointerType === 'touch') ? TOUCH_HIT_RADIUS_PX : MOUSE_HIT_RADIUS_PX) / Math.max(0.2, zoom);
  const wPos = screenToWorld(e.clientX, e.clientY);
  const mode = arena1CollisionEditorState.mode;

  if (mode === 'ADD') {
    const edge = findNearestMountainEdge(wPos.x, wPos.y, hitWorld * 1.15);
    if (edge && insertMountainVertex(edge.mountainId, edge.edgeIdx, wPos.x, wPos.y, true)) {
      arena1CollisionEditorState.selected = { kind: 'mountain', id: edge.mountainId, polyIdx: edge.edgeIdx + 1, x: Math.round(wPos.x), y: Math.round(wPos.y), label: `${edge.mountainId} [+PKT]` };
      syncToolbarUI();
    }
    return;
  }
  const hit = findNearestHandle(wPos.x, wPos.y, hitWorld);
  if (mode === 'DEL') {
    if (hit && hit.kind === 'mountain') {
      deleteMountainVertex(hit.id, hit.polyIdx, true);
      arena1CollisionEditorState.selected = null;
      syncToolbarUI();
    }
    return;
  }
  if (hit) {
    pushUndoSnapshot(snapshotTarget(hit.kind, hit.id));
    arena1CollisionEditorState.dragging = { ...hit, pointerId: e.pointerId };
    arena1CollisionEditorState.selected = { ...hit };
    try { _boundCanvas?.setPointerCapture(e.pointerId); } catch (_) {}
  } else if (arena1CollisionEditorState.freeCamera) {
    arena1CollisionEditorState.panning = { pointerId: e.pointerId, startClientX: e.clientX, startClientY: e.clientY, startCamX: camera.x, startCamY: camera.y };
    try { _boundCanvas?.setPointerCapture(e.pointerId); } catch (_) {}
  }
}

function onPointerMove(e) {
  if (!arena1CollisionEditorState.enabled) return;
  const drag = arena1CollisionEditorState.dragging, pan = arena1CollisionEditorState.panning;
  if (!drag && !pan) return;
  e.stopImmediatePropagation();
  e.preventDefault();
  if (drag && drag.pointerId === e.pointerId) {
    const wPos = screenToWorld(e.clientX, e.clientY);
    if (drag.kind === 'mountain') {
      moveMountainVertex(drag.id, drag.polyIdx, wPos.x, wPos.y, false);
      const pt = getMountainById(drag.id)?.polygon[drag.polyIdx];
      if (pt) { drag.x = pt.x; drag.y = pt.y; arena1CollisionEditorState.selected = { ...drag }; }
    } else if (drag.kind === 'vine') {
      moveVineHandle(drag.id, drag.sub, wPos.x, wPos.y, false);
      const ch = getVineById(drag.id);
      if (ch) {
        drag.x = drag.sub === 'start' ? ch.x1 : (drag.sub === 'end' ? ch.x2 : (ch.x1 + ch.x2) * 0.5);
        drag.y = drag.sub === 'start' ? ch.y1 : (drag.sub === 'end' ? ch.y2 : (ch.y1 + ch.y2) * 0.5 + ch.sag);
        arena1CollisionEditorState.selected = { ...drag };
      }
    }
  } else if (pan && pan.pointerId === e.pointerId) {
    const zoom = (camera && camera.zoom) ? camera.zoom : 1;
    camera.x = clamp(pan.startCamX - (e.clientX - pan.startClientX) / zoom, -300, 4300 - (camera.viewWidth || 1000));
    camera.y = clamp(pan.startCamY - (e.clientY - pan.startClientY) / zoom, -250, 4250 - (camera.viewHeight || 600));
  }
}

function onPointerUp(e) {
  if (!arena1CollisionEditorState.enabled) return;
  if (arena1CollisionEditorState.dragging || arena1CollisionEditorState.panning) {
    e.stopImmediatePropagation();
    e.preventDefault();
    try { _boundCanvas?.releasePointerCapture(e.pointerId); } catch (_) {}
  }
  arena1CollisionEditorState.dragging = null;
  arena1CollisionEditorState.panning = null;
  syncToolbarUI();
}

function blockTouchInCapture(e) {
  if (!arena1CollisionEditorState.enabled) return;
  e.stopImmediatePropagation();
  e.preventDefault();
}

function applyBotAndPlayerProtection(freeze) {
  if (typeof window === 'undefined') return;
  const bots = (typeof window.getActiveBots === 'function') ? window.getActiveBots() : (window.bot ? [window.bot] : []);
  if (freeze) {
    _savedBotFrozen = bots.map(b => ({ ref: b, frozen: !!b?.frozen }));
    for (let i = 0; i < bots.length; i++) if (bots[i]) bots[i].frozen = true;
    if (window.player) {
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

export function setArena1CollisionEditorFreeCamera(flag) {
  arena1CollisionEditorState.freeCamera = !!flag;
  if (typeof window !== 'undefined') window._arena1EditorFreeCam = arena1CollisionEditorState.enabled && arena1CollisionEditorState.freeCamera;
  applyBotAndPlayerProtection(arena1CollisionEditorState.enabled && arena1CollisionEditorState.freeCamera);
  syncToolbarUI();
}

export function setArena1CollisionEditorMode(mode) {
  if (mode === 'MOVE' || mode === 'ADD' || mode === 'DEL') {
    arena1CollisionEditorState.mode = mode;
    syncToolbarUI();
  }
}

function openExportModal() {
  if (typeof document === 'undefined' || !document.body || typeof document.body.appendChild !== 'function') return;
  if (!_modalEl) {
    _modalEl = document.createElement('div');
    _modalEl.id = 'a1-col-export-modal';
    _modalEl.style.cssText = 'position:fixed;inset:0;z-index:10050;background:rgba(2,6,23,0.82);display:flex;align-items:center;justify-content:center;padding:12px;';
    const box = document.createElement('div');
    box.style.cssText = 'width:min(680px,96vw);max-height:86vh;background:#0f172a;border:1px solid #38bdf8;border-radius:8px;padding:12px;display:flex;flex-direction:column;gap:8px;color:#e2e8f0;font-family:monospace;';
    const hdr = document.createElement('div');
    hdr.style.cssText = 'font-size:12px;font-weight:700;';
    hdr.textContent = 'EKSPORT KORDYNATOW ARENA_1 (WKLEJ AGENTOWI)';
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
    const selBtn = mkBtn('ZAZNACZ WSZYSTKO', '#1e293b', () => { _modalTextarea.focus(); _modalTextarea.select(); });
    const copyBtn = mkBtn('KOPIUJ', '#0284c7', () => copyTextToClipboard(_modalTextarea.value));
    const closeBtn = mkBtn('ZAMKNIJ', '#334155', () => { _modalEl.style.display = 'none'; });
    bar.append(_modalToggleBtn, selBtn, copyBtn, closeBtn);
    box.append(hdr, _modalTextarea, bar);
    _modalEl.appendChild(box);
    _modalEl.addEventListener('pointerdown', (ev) => ev.stopPropagation());
    document.body.appendChild(_modalEl);
  }
  _modalShowAll = arena1CollisionEditorState.dirtyIds.size === 0;
  refreshExportModalText();
  _modalEl.style.display = 'flex';
  copyTextToClipboard(_modalTextarea.value);
}

function refreshExportModalText() {
  if (!_modalTextarea || !_modalToggleBtn) return;
  _modalTextarea.value = exportModifiedCoords(_modalShowAll);
  _modalToggleBtn.textContent = _modalShowAll ? 'POKAZ: WSZYSTKIE' : `POKAZ: TYLKO ZMIENIONE (${arena1CollisionEditorState.dirtyIds.size})`;
}

function copyTextToClipboard(text) {
  const count = arena1CollisionEditorState.dirtyIds.size;
  arena1CollisionEditorState.lastStatusMsg = `SKOPIOWANO (${count > 0 ? count : ARENA_1_MOUNTAINS.length + ARENA_1_VINE_CHAINS.length} OBIEKTOW)`;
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
  _toolbarEl.style.cssText = 'position:fixed;left:50%;bottom:8px;transform:translateX(-50%);z-index:10040;display:none;align-items:center;gap:5px;flex-wrap:wrap;justify-content:center;padding:6px 8px;background:rgba(2,6,23,0.90);border:1px solid #38bdf8;border-radius:8px;max-width:98vw;font-family:monospace;pointer-events:auto;';
  _toolbarEl.addEventListener('pointerdown', (e) => e.stopPropagation());
  _toolbarEl.addEventListener('touchstart', (e) => e.stopPropagation(), { passive: false });
  const mk = (id, label, onClick) => {
    const b = document.createElement('button');
    b.type = 'button'; b.id = id; b.textContent = label;
    b.style.cssText = 'padding:6px 9px;border-radius:5px;border:1px solid #475569;background:#1e293b;color:#e2e8f0;font-size:11px;font-weight:700;cursor:pointer;touch-action:manipulation;';
    b.addEventListener('click', (e) => { e.stopPropagation(); e.preventDefault(); onClick(); });
    return b;
  };
  _toolbarEl.append(
    mk('a1-ed-move', 'PRZESUN', () => setArena1CollisionEditorMode('MOVE')),
    mk('a1-ed-add', '+ PKT', () => setArena1CollisionEditorMode('ADD')),
    mk('a1-ed-del', '- PKT', () => setArena1CollisionEditorMode('DEL')),
    mk('a1-ed-undo', 'COFNIJ (0)', () => undoArena1CollisionEdit()),
    mk('a1-ed-cam', 'WOLNA KAMERA: WL', () => setArena1CollisionEditorFreeCamera(!arena1CollisionEditorState.freeCamera)),
    mk('a1-ed-zout', 'ZOOM -', () => { camera.zoom = clamp((camera.zoom || 0.8) - 0.12, 0.28, 2.0); }),
    mk('a1-ed-zin', 'ZOOM +', () => { camera.zoom = clamp((camera.zoom || 0.8) + 0.12, 0.28, 2.0); }),
    mk('a1-ed-copy', 'KOPIUJ', () => openExportModal()),
    mk('a1-ed-test', 'TESTUJ', () => setArena1CollisionEditorEnabled(false))
  );
  document.body.appendChild(_toolbarEl);
}

function syncToolbarUI() {
  if (!_toolbarEl) return;
  _toolbarEl.style.display = arena1CollisionEditorState.enabled ? 'flex' : 'none';
  const m = arena1CollisionEditorState.mode;
  const setAct = (id, active, col) => {
    const el = document.getElementById(id);
    if (el) { el.style.background = active ? col : '#1e293b'; el.style.borderColor = active ? '#f8fafc' : '#475569'; }
  };
  setAct('a1-ed-move', m === 'MOVE', '#0284c7');
  setAct('a1-ed-add', m === 'ADD', '#15803d');
  setAct('a1-ed-del', m === 'DEL', '#b91c1c');
  setAct('a1-ed-cam', arena1CollisionEditorState.freeCamera, '#7c3aed');
  const undoBtn = document.getElementById('a1-ed-undo');
  if (undoBtn) undoBtn.textContent = `COFNIJ (${arena1CollisionEditorState.undoStack.length})`;
  const camBtn = document.getElementById('a1-ed-cam');
  if (camBtn) camBtn.textContent = arena1CollisionEditorState.freeCamera ? 'WOLNA KAMERA: WL' : 'WOLNA KAMERA: WYL';
  const copyBtn = document.getElementById('a1-ed-copy');
  if (copyBtn) copyBtn.textContent = arena1CollisionEditorState.dirtyIds.size > 0 ? `KOPIUJ (${arena1CollisionEditorState.dirtyIds.size})` : 'KOPIUJ';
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

export function registerArena1CollisionEditorSync(cb) { _syncDevBtnCb = typeof cb === 'function' ? cb : null; }
export function isArena1CollisionEditorEnabled() { return !!arena1CollisionEditorState.enabled; }

export function setArena1CollisionEditorEnabled(flag) {
  const next = !!flag;
  arena1CollisionEditorState.enabled = next;
  arena1CollisionEditorState.dragging = null;
  arena1CollisionEditorState.panning = null;
  if (next) {
    setArena1DebugCollisions(true);
    ensureToolbarDOM();
    attachCanvasListeners();
    if (typeof window !== 'undefined') {
      window._drawArena1CollisionEditorOverlay = drawArena1CollisionEditor;
      window._arena1EditorFreeCam = !!arena1CollisionEditorState.freeCamera;
    }
    applyBotAndPlayerProtection(arena1CollisionEditorState.freeCamera);
  } else {
    detachCanvasListeners();
    if (typeof window !== 'undefined') {
      window._drawArena1CollisionEditorOverlay = null;
      window._arena1EditorFreeCam = false;
    }
    applyBotAndPlayerProtection(false);
    if (_modalEl) _modalEl.style.display = 'none';
  }
  syncToolbarUI();
  if (_syncDevBtnCb) _syncDevBtnCb();
  return next;
}

export function toggleArena1CollisionEditor() { return setArena1CollisionEditorEnabled(!arena1CollisionEditorState.enabled); }

export function drawArena1CollisionEditor(ctx, view) {
  if (!ctx || !arena1CollisionEditorState.enabled) return;
  const zoom = (camera && camera.zoom) ? camera.zoom : 1;
  const rHandle = clamp(6.5 / zoom, 4.5, 11);
  const lineW = clamp(1.8 / zoom, 1.2, 3.0);
  const active = arena1CollisionEditorState.dragging || arena1CollisionEditorState.selected;

  ctx.save();
  try {
    ctx.lineWidth = lineW;
    for (let i = 0; i < ARENA_1_MOUNTAINS.length; i++) {
      const m = ARENA_1_MOUNTAINS[i], b = m._polyBounds;
      if (view && b && (b.maxX < view.left - 60 || b.minX > view.right + 60 || b.maxY < view.top - 60 || b.minY > view.bottom + 60)) continue;
      const sLen = m.surfacePoints.length;
      for (let k = 0; k < m.polygon.length; k++) {
        const pt = m.polygon[k];
        if (view && (pt.x < view.left - 40 || pt.x > view.right + 40 || pt.y < view.top - 40 || pt.y > view.bottom + 40)) continue;
        ctx.fillStyle = k < sLen ? '#bef264' : '#f87171';
        ctx.strokeStyle = '#0f172a';
        ctx.beginPath();
        ctx.arc(pt.x, pt.y, rHandle, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }
    }
    const dSize = rHandle * 1.25;
    for (let i = 0; i < ARENA_1_VINE_CHAINS.length; i++) {
      const v = ARENA_1_VINE_CHAINS[i];
      const handles = [{ x: v.x1, y: v.y1 }, { x: v.x2, y: v.y2 }, { x: (v.x1 + v.x2) * 0.5, y: (v.y1 + v.y2) * 0.5 + v.sag }];
      ctx.fillStyle = '#22d3ee';
      ctx.strokeStyle = '#0f172a';
      for (let k = 0; k < handles.length; k++) {
        const h = handles[k];
        ctx.beginPath();
        ctx.moveTo(h.x, h.y - dSize); ctx.lineTo(h.x + dSize, h.y);
        ctx.lineTo(h.x, h.y + dSize); ctx.lineTo(h.x - dSize, h.y);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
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
      if (typeof ctx.fillText === 'function') {
        ctx.fillText(labelText, boxX + padX, boxY + boxH - 6 / zoom);
      }
    }
  } finally {
    ctx.restore();
  }
}
