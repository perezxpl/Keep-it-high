// =========================================================================
// ARENAS/ARENA2/PROPEDITOR.JS - MOBILNY EDYTOR UKLADANIA SPRITE'OW (DEV)
// Dotykowy kitbashing modulow z flanszami (4000x2400), stos Undo/Redo >= 50,
// suwak linijkowy 0,0, uchwyty narozne >= 24 px, eksport do visualProps.js.
// ZERO EMOJIS.
// =========================================================================

import { camera, screenToWorld } from '../../camera.js';
import { ARENA_PLATFORMS } from '../../obstacles.js';
import { ARENA_2_CONFIG, ARENA_2_LABYRINTH_V8 } from './layout.js';
import { ARENA_2_VALVE_STATES } from './state.js';
import {
  KITBASH_ATLAS_URLS,
  KITBASH_SPRITE_ORDER,
  KITBASH_SPRITES,
  getKitbashSpriteDef,
  getKitbashSpriteFrame
} from './kitbashCatalog.js';
import {
  ARENA2_VISUAL_PROPS,
  arena2KitbashState,
  cloneVisualPropsList,
  saveArena2KitbashDraft,
  exportArena2VisualPropsCode,
  normalizeKitbashRot
} from './visualProps.js';
import {
  openRenamePropModal,
  closeRenamePropModal,
  renderPropListDrawer
} from './propEditorList.js';

const WORLD_W = ARENA_2_CONFIG.width || 4000;
const WORLD_H = ARENA_2_CONFIG.height || 2400;
const MAX_UNDO_STEPS = 64;
const LAYER_CYCLE = ['plan2', 'plan1', 'foreground'];
const LAYER_SHORT = { plan2: 'P2', plan1: 'P1', foreground: 'FG' };
const CATEGORY_TABS = ['WSZYSTKIE', 'MIEDZ', 'STAL', 'USZKODZONE', 'ZLACZA'];

export const propEditorState = {
  enabled: false,
  selectedId: null,
  showCollisions: true,
  freeScale: false,
  sliderMode: 'SCALE', // 'SCALE' | 'OFFSET_X' | 'OFFSET_Y'
  pickerOpen: false,
  pickerCategory: 'WSZYSTKIE',
  listOpen: false,
  listLayer: 'all',
  listQuery: '',
  undoStack: [],
  redoStack: [],
  nextSeq: 1,
  statusMsg: ''
};

const _syncCallbacks = new Set();
const _activePointers = new Map();
const _atlasImgs = { kitbash_pipes_basic: null, kitbash_pipes_damaged: null, kitbash_pipes_fittings: null };

let _props = [];
let _gesture = null; // { kind: 'move' | 'handle' | 'pan' | 'pinch', ... }
let _boundCanvas = null;
let _boundTouchAction = '';
let _keyBound = false;
let _savedBotFrozen = null;
let _savedSpawnProt = null;
let _savedHudPauseDisplay = null;
let _prevFreeCam = false;

let _rootEl = null;
let _topBarEl = null;
let _drawerEl = null;
let _listDrawerEl = null;
let _rulerBarEl = null;
let _bottomBarEl = null;
let _exportModalEl = null;
let _exportTextareaEl = null;

let _rulerDrag = null; // { pointerId, startX, mode, baseItem, pushedUndo, deltaLabel }
let _rulerThumbEl = null;
let _rulerDeltaEl = null;
let _rulerInfoEl = null;

const clamp = (v, lo, hi) => (v < lo ? lo : (v > hi ? hi : v));

function notifySync() {
  _syncCallbacks.forEach((cb) => {
    try { cb(); } catch (_) {}
  });
}

export function registerPropEditorSync(cb) {
  if (typeof cb === 'function') _syncCallbacks.add(cb);
}

export function isPropEditorEnabled() {
  return !!propEditorState.enabled;
}

function ensureAtlasImages() {
  if (typeof Image === 'undefined') return;
  if (!_atlasImgs.kitbash_pipes_basic) {
    const imgB = new Image();
    imgB.onload = () => { if (propEditorState.pickerOpen) renderPickerDrawer(); };
    imgB.src = KITBASH_ATLAS_URLS.kitbash_pipes_basic;
    _atlasImgs.kitbash_pipes_basic = imgB;
  }
  if (!_atlasImgs.kitbash_pipes_damaged) {
    const imgD = new Image();
    imgD.onload = () => { if (propEditorState.pickerOpen) renderPickerDrawer(); };
    imgD.src = KITBASH_ATLAS_URLS.kitbash_pipes_damaged;
    _atlasImgs.kitbash_pipes_damaged = imgD;
  }
  if (!_atlasImgs.kitbash_pipes_fittings) {
    const imgF = new Image();
    imgF.onload = () => { if (propEditorState.pickerOpen) renderPickerDrawer(); };
    imgF.src = KITBASH_ATLAS_URLS.kitbash_pipes_fittings;
    _atlasImgs.kitbash_pipes_fittings = imgF;
  }
}

function getAtlasImageForDef(def) {
  if (!def) return null;
  ensureAtlasImages();
  return _atlasImgs[def.atlas] || null;
}

function initWorkingProps() {
  const source = Array.isArray(arena2KitbashState.draftProps)
    ? arena2KitbashState.draftProps
    : ARENA2_VISUAL_PROPS;
  _props = cloneVisualPropsList(source);
  arena2KitbashState.draftProps = _props;
  let maxSeq = 0;
  for (let i = 0; i < _props.length; i++) {
    const m = /^prop_(\d+)$/.exec(_props[i].id || '');
    if (m) maxSeq = Math.max(maxSeq, Number(m[1]) || 0);
  }
  propEditorState.nextSeq = Math.max(propEditorState.nextSeq, maxSeq + 1);
  if (propEditorState.selectedId && !findItemById(propEditorState.selectedId)) {
    propEditorState.selectedId = null;
  }
}

function persistDraft() {
  saveArena2KitbashDraft(_props, arena2KitbashState.hideLegacyPipes);
  arena2KitbashState.draftProps = _props;
}

function findItemIndexById(id) {
  if (!id) return -1;
  for (let i = 0; i < _props.length; i++) {
    if (_props[i].id === id) return i;
  }
  return -1;
}

function findItemById(id) {
  const idx = findItemIndexById(id);
  return idx >= 0 ? _props[idx] : null;
}

function makeSnapshot() {
  return {
    props: cloneVisualPropsList(_props),
    selectedId: propEditorState.selectedId
  };
}

function pushUndoSnapshot() {
  propEditorState.undoStack.push(makeSnapshot());
  if (propEditorState.undoStack.length > MAX_UNDO_STEPS) {
    propEditorState.undoStack.shift();
  }
  propEditorState.redoStack.length = 0;
}

export function undoPropEdit() {
  if (propEditorState.undoStack.length === 0) return false;
  propEditorState.redoStack.push(makeSnapshot());
  const prev = propEditorState.undoStack.pop();
  _props = cloneVisualPropsList(prev.props);
  propEditorState.selectedId = prev.selectedId;
  propEditorState.statusMsg = 'COFNIETO';
  persistDraft();
  syncEditorUI();
  return true;
}

export function redoPropEdit() {
  if (propEditorState.redoStack.length === 0) return false;
  propEditorState.undoStack.push(makeSnapshot());
  const next = propEditorState.redoStack.pop();
  _props = cloneVisualPropsList(next.props);
  propEditorState.selectedId = next.selectedId;
  propEditorState.statusMsg = 'PONOWIONO';
  persistDraft();
  syncEditorUI();
  return true;
}

function genPropId() {
  let id = `prop_${propEditorState.nextSeq++}`;
  while (findItemById(id)) {
    id = `prop_${propEditorState.nextSeq++}`;
  }
  return id;
}

function getCameraCenterWorld() {
  const camZoom = (camera && camera.zoom) ? camera.zoom : 0.8;
  const vw = (camera && camera.viewWidth) ? camera.viewWidth : ((typeof window !== 'undefined' ? window.innerWidth : 1280) / camZoom);
  const vh = (camera && camera.viewHeight) ? camera.viewHeight : ((typeof window !== 'undefined' ? window.innerHeight : 720) / camZoom);
  const cx = (camera ? camera.x : 0) + vw * 0.5;
  const cy = (camera ? camera.y : 0) + vh * 0.5;
  return { x: clamp(cx, 60, WORLD_W - 60), y: clamp(cy, 60, WORLD_H - 60) };
}

export function addPropAtCameraCenter(spriteId) {
  const def = getKitbashSpriteDef(spriteId);
  if (!def) return null;
  pushUndoSnapshot();
  const center = getCameraCenterWorld();
  const layer = def.defaultLayer || 'plan1';
  const item = {
    id: genPropId(),
    name: `${LAYER_SHORT[layer] || 'P1'} ${def.label}`,
    sprite: def.id,
    layer,
    x: Math.round(center.x - def.defaultW * 0.5),
    y: Math.round(center.y - def.defaultH * 0.5),
    w: def.defaultW,
    h: def.defaultH,
    rot: 0,
    flipX: false
  };
  _props.push(item);
  propEditorState.selectedId = item.id;
  propEditorState.pickerOpen = false;
  propEditorState.statusMsg = `DODANO: ${def.label}`;
  persistDraft();
  syncEditorUI();
  return item;
}

export function duplicateSelectedProp() {
  const src = findItemById(propEditorState.selectedId);
  if (!src) return null;
  pushUndoSnapshot();
  const copy = {
    id: genPropId(),
    name: src.name ? `${src.name} (kopia)` : '',
    sprite: src.sprite,
    layer: src.layer,
    x: src.x + 24,
    y: src.y + 24,
    w: src.w,
    h: src.h,
    rot: src.rot,
    flipX: src.flipX
  };
  _props.push(copy);
  propEditorState.selectedId = copy.id;
  propEditorState.statusMsg = 'SKOPIOWANO';
  persistDraft();
  syncEditorUI();
  return copy;
}

export function renameSelectedProp(nextName) {
  const item = findItemById(propEditorState.selectedId);
  if (!item) return false;
  const clean = String(nextName || '').trim().slice(0, 48);
  if (clean === (item.name || '')) return false;
  pushUndoSnapshot();
  item.name = clean;
  propEditorState.statusMsg = clean ? `NAZWA: ${clean}` : 'WYCZYSZCZONO NAZWE';
  persistDraft();
  syncEditorUI();
  return true;
}

function focusCameraOnProp(item) {
  if (!item || !camera) return;
  const zoom = camera.zoom || 0.8;
  const vw = camera.viewWidth || ((typeof window !== 'undefined' ? window.innerWidth : 1280) / zoom);
  const vh = camera.viewHeight || ((typeof window !== 'undefined' ? window.innerHeight : 720) / zoom);
  camera.x = item.x + item.w * 0.5 - vw * 0.5;
  camera.y = item.y + item.h * 0.5 - vh * 0.5;
  clampFreeCamera();
}

export function rotateSelectedProp90() {
  const item = findItemById(propEditorState.selectedId);
  if (!item) return false;
  pushUndoSnapshot();
  const cx = item.x + item.w * 0.5;
  const cy = item.y + item.h * 0.5;
  const oldW = item.w;
  const oldH = item.h;
  item.rot = normalizeKitbashRot(item.rot + 90);
  item.w = oldH;
  item.h = oldW;
  item.x = Math.round(cx - item.w * 0.5);
  item.y = Math.round(cy - item.h * 0.5);
  propEditorState.statusMsg = `OBROT: ${item.rot}`;
  persistDraft();
  syncEditorUI();
  return true;
}

export function flipSelectedPropX() {
  const item = findItemById(propEditorState.selectedId);
  if (!item) return false;
  pushUndoSnapshot();
  item.flipX = !item.flipX;
  propEditorState.statusMsg = item.flipX ? 'ODBICIE: TAK' : 'ODBICIE: NIE';
  persistDraft();
  syncEditorUI();
  return true;
}

export function cycleSelectedPropLayer() {
  const item = findItemById(propEditorState.selectedId);
  if (!item) return false;
  pushUndoSnapshot();
  const idx = LAYER_CYCLE.indexOf(item.layer);
  item.layer = LAYER_CYCLE[(idx + 1) % LAYER_CYCLE.length];
  propEditorState.statusMsg = `WARSTWA: ${LAYER_SHORT[item.layer]}`;
  persistDraft();
  syncEditorUI();
  return true;
}

export function shiftSelectedPropZ(delta) {
  const idx = findItemIndexById(propEditorState.selectedId);
  if (idx < 0) return false;
  const item = _props[idx];
  const step = delta < 0 ? -1 : 1;
  let targetIdx = -1;
  for (let i = idx + step; i >= 0 && i < _props.length; i += step) {
    if (_props[i].layer === item.layer) {
      targetIdx = i;
      break;
    }
  }
  if (targetIdx < 0) {
    const fallbackIdx = idx + step;
    if (fallbackIdx < 0 || fallbackIdx >= _props.length) return false;
    targetIdx = fallbackIdx;
  }
  pushUndoSnapshot();
  _props.splice(idx, 1);
  _props.splice(targetIdx, 0, item);
  propEditorState.statusMsg = delta < 0 ? 'PRZESUNITO NIZEJ' : 'PRZESUNITO WYZEJ';
  persistDraft();
  syncEditorUI();
  return true;
}

export function deleteSelectedProp() {
  const idx = findItemIndexById(propEditorState.selectedId);
  if (idx < 0) return false;
  pushUndoSnapshot();
  _props.splice(idx, 1);
  propEditorState.selectedId = null;
  propEditorState.statusMsg = 'USUNIETO';
  persistDraft();
  syncEditorUI();
  return true;
}

function getCornerHandles(item) {
  return [
    { key: 'tl', x: item.x, y: item.y },
    { key: 'tr', x: item.x + item.w, y: item.y },
    { key: 'bl', x: item.x, y: item.y + item.h },
    { key: 'br', x: item.x + item.w, y: item.y + item.h }
  ];
}

function hitTestCornerHandle(item, wx, wy) {
  if (!item) return null;
  const zoom = (camera && camera.zoom > 0) ? camera.zoom : 1;
  const hitRadius = Math.max(28 / zoom, 18);
  const handles = getCornerHandles(item);
  let best = null;
  let bestDist = hitRadius;
  for (let i = 0; i < handles.length; i++) {
    const h = handles[i];
    const d = Math.hypot(wx - h.x, wy - h.y);
    if (d <= bestDist) {
      bestDist = d;
      best = h.key;
    }
  }
  return best;
}

function hitTestPropAtWorld(wx, wy) {
  const zoom = (camera && camera.zoom > 0) ? camera.zoom : 1;
  const pad = 6 / zoom;
  for (let l = LAYER_CYCLE.length - 1; l >= 0; l--) {
    const layer = LAYER_CYCLE[l];
    for (let i = _props.length - 1; i >= 0; i--) {
      const p = _props[i];
      if (p.layer !== layer) continue;
      if (wx >= p.x - pad && wx <= p.x + p.w + pad && wy >= p.y - pad && wy <= p.y + p.h + pad) {
        return p;
      }
    }
  }
  return null;
}

function applyCornerResize(item, baseBox, handleKey, wx, wy) {
  const minSz = 16;
  const anchorX = (handleKey === 'tl' || handleKey === 'bl') ? (baseBox.x + baseBox.w) : baseBox.x;
  const anchorY = (handleKey === 'tl' || handleKey === 'tr') ? (baseBox.y + baseBox.h) : baseBox.y;
  const dirX = (handleKey === 'tl' || handleKey === 'bl') ? -1 : 1;
  const dirY = (handleKey === 'tl' || handleKey === 'tr') ? -1 : 1;

  let rawW = Math.max(minSz, (wx - anchorX) * dirX);
  let rawH = Math.max(minSz, (wy - anchorY) * dirY);

  if (!propEditorState.freeScale && baseBox.h > 0 && baseBox.w > 0) {
    const aspect = baseBox.w / baseBox.h;
    const scaleW = rawW / baseBox.w;
    const scaleH = rawH / baseBox.h;
    const chosenScale = Math.abs(scaleW - 1) >= Math.abs(scaleH - 1) ? scaleW : scaleH;
    rawW = Math.max(minSz, baseBox.w * chosenScale);
    rawH = Math.max(minSz, rawW / aspect);
    if (rawH < minSz) {
      rawH = minSz;
      rawW = Math.max(minSz, rawH * aspect);
    }
  }

  const nw = Math.round(rawW);
  const nh = Math.round(rawH);
  item.w = nw;
  item.h = nh;
  item.x = Math.round(dirX < 0 ? (anchorX - nw) : anchorX);
  item.y = Math.round(dirY < 0 ? (anchorY - nh) : anchorY);
}

function getTwoPointerMetrics() {
  const pts = Array.from(_activePointers.values());
  if (pts.length < 2) return null;
  const p0 = pts[0];
  const p1 = pts[1];
  return {
    cx: (p0.x + p1.x) * 0.5,
    cy: (p0.y + p1.y) * 0.5,
    dist: Math.max(10, Math.hypot(p1.x - p0.x, p1.y - p0.y))
  };
}

function clampFreeCamera() {
  if (!camera) return;
  const z = clamp(camera.zoom || 0.8, 0.28, 2.0);
  camera.zoom = z;
  const canvasW = (typeof window !== 'undefined' ? window.innerWidth : 1280);
  const canvasH = (typeof window !== 'undefined' ? window.innerHeight : 720);
  camera.viewWidth = canvasW / z;
  camera.viewHeight = canvasH / z;
  const minX = -350;
  const maxX = Math.max(minX, WORLD_W + 350 - camera.viewWidth);
  const minY = -300;
  const maxY = Math.max(minY, WORLD_H + 300 - camera.viewHeight);
  camera.x = clamp(camera.x, minX, maxX);
  camera.y = clamp(camera.y, minY, maxY);
  camera.targetX = camera.x;
  camera.targetY = camera.y;
}

function onCanvasPointerDown(e) {
  if (!propEditorState.enabled) return;
  e.stopImmediatePropagation();
  e.preventDefault();
  try { _boundCanvas?.setPointerCapture(e.pointerId); } catch (_) {}

  _activePointers.set(e.pointerId, { x: e.clientX, y: e.clientY });

  if (_activePointers.size === 2) {
    const m = getTwoPointerMetrics();
    const midWorld = screenToWorld(m.cx, m.cy);
    _gesture = {
      kind: 'pinch',
      startDist: m.dist,
      startZoom: camera.zoom || 0.8,
      anchorWorldX: midWorld.x,
      anchorWorldY: midWorld.y
    };
    return;
  }

  if (_activePointers.size > 2) return;

  const wPos = screenToWorld(e.clientX, e.clientY);
  const sel = findItemById(propEditorState.selectedId);

  if (sel) {
    const handleKey = hitTestCornerHandle(sel, wPos.x, wPos.y);
    if (handleKey) {
      pushUndoSnapshot();
      _gesture = {
        kind: 'handle',
        pointerId: e.pointerId,
        itemId: sel.id,
        handleKey,
        baseBox: { x: sel.x, y: sel.y, w: sel.w, h: sel.h }
      };
      return;
    }

    const selPad = 8 / ((camera && camera.zoom > 0) ? camera.zoom : 1);
    if (wPos.x >= sel.x - selPad && wPos.x <= sel.x + sel.w + selPad && wPos.y >= sel.y - selPad && wPos.y <= sel.y + sel.h + selPad) {
      pushUndoSnapshot();
      _gesture = {
        kind: 'move',
        pointerId: e.pointerId,
        itemId: sel.id,
        startWorldX: wPos.x,
        startWorldY: wPos.y,
        baseX: sel.x,
        baseY: sel.y
      };
      return;
    }
  }

  _gesture = {
    kind: 'pan',
    pointerId: e.pointerId,
    startClientX: e.clientX,
    startClientY: e.clientY,
    startCamX: camera ? camera.x : 0,
    startCamY: camera ? camera.y : 0,
    moved: false
  };
}

function onCanvasPointerMove(e) {
  if (!propEditorState.enabled) return;
  if (_activePointers.has(e.pointerId)) {
    _activePointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
  }
  if (!_gesture) return;
  e.stopImmediatePropagation();
  e.preventDefault();

  if (_gesture.kind === 'pinch' && _activePointers.size >= 2) {
    const m = getTwoPointerMetrics();
    const ratio = m.dist / _gesture.startDist;
    const nextZoom = clamp(_gesture.startZoom * ratio, 0.28, 2.0);
    camera.zoom = nextZoom;
    camera.x = _gesture.anchorWorldX - (m.cx / nextZoom);
    camera.y = _gesture.anchorWorldY - (m.cy / nextZoom);
    clampFreeCamera();
    return;
  }

  if (_gesture.pointerId !== e.pointerId) return;

  if (_gesture.kind === 'move') {
    const item = findItemById(_gesture.itemId);
    if (!item) return;
    const wPos = screenToWorld(e.clientX, e.clientY);
    item.x = Math.round(_gesture.baseX + (wPos.x - _gesture.startWorldX));
    item.y = Math.round(_gesture.baseY + (wPos.y - _gesture.startWorldY));
    syncRulerInfoOnly();
  } else if (_gesture.kind === 'handle') {
    const item = findItemById(_gesture.itemId);
    if (!item) return;
    const wPos = screenToWorld(e.clientX, e.clientY);
    applyCornerResize(item, _gesture.baseBox, _gesture.handleKey, wPos.x, wPos.y);
    syncRulerInfoOnly();
  } else if (_gesture.kind === 'pan') {
    const distMoved = Math.hypot(e.clientX - _gesture.startClientX, e.clientY - _gesture.startClientY);
    if (distMoved > 7) _gesture.moved = true;
    const z = (camera && camera.zoom > 0) ? camera.zoom : 1;
    camera.x = _gesture.startCamX - (e.clientX - _gesture.startClientX) / z;
    camera.y = _gesture.startCamY - (e.clientY - _gesture.startClientY) / z;
    clampFreeCamera();
  }
}

function onCanvasPointerUp(e) {
  if (!propEditorState.enabled) return;
  e.stopImmediatePropagation();
  e.preventDefault();
  try { _boundCanvas?.releasePointerCapture(e.pointerId); } catch (_) {}
  _activePointers.delete(e.pointerId);

  if (_gesture && _gesture.kind === 'pinch') {
    if (_activePointers.size < 2) _gesture = null;
    syncEditorUI();
    return;
  }

  if (_gesture && _gesture.pointerId === e.pointerId) {
    if (_gesture.kind === 'pan' && !_gesture.moved) {
      const wPos = screenToWorld(e.clientX, e.clientY);
      const hit = hitTestPropAtWorld(wPos.x, wPos.y);
      propEditorState.selectedId = hit ? hit.id : null;
      if (hit) propEditorState.pickerOpen = false;
    } else if (_gesture.kind === 'move' || _gesture.kind === 'handle') {
      persistDraft();
    }
    _gesture = null;
    syncEditorUI();
  }
}

function onCanvasWheel(e) {
  if (!propEditorState.enabled) return;
  e.stopImmediatePropagation();
  e.preventDefault();
  const curZ = (camera && camera.zoom) ? camera.zoom : 0.8;
  const factor = e.deltaY < 0 ? 1.12 : 0.89;
  const nextZ = clamp(curZ * factor, 0.28, 2.0);
  const wBefore = screenToWorld(e.clientX, e.clientY);
  camera.zoom = nextZ;
  camera.x = wBefore.x - (e.clientX / nextZ);
  camera.y = wBefore.y - (e.clientY / nextZ);
  clampFreeCamera();
  syncEditorUI();
}

function blockTouchInCapture(e) {
  if (propEditorState.enabled) {
    e.stopImmediatePropagation();
    e.preventDefault();
  }
}

function onEditorKeyDown(e) {
  if (!propEditorState.enabled) return;
  const tag = e.target && e.target.tagName ? e.target.tagName.toUpperCase() : '';
  if (tag === 'TEXTAREA' || tag === 'INPUT') {
    if (e.key === 'Escape' && _exportModalEl && _exportModalEl.style.display === 'flex') {
      _exportModalEl.style.display = 'none';
      e.stopImmediatePropagation();
      e.preventDefault();
    }
    return;
  }

  e.stopImmediatePropagation();
  if (e.key === 'Escape') {
    e.preventDefault();
    if (_exportModalEl && _exportModalEl.style.display === 'flex') {
      _exportModalEl.style.display = 'none';
    } else if (propEditorState.pickerOpen) {
      propEditorState.pickerOpen = false;
      syncEditorUI();
    } else {
      setPropEditorEnabled(false);
    }
    return;
  }
  if ((e.ctrlKey || e.metaKey) && (e.code === 'KeyZ' || e.key === 'z' || e.key === 'Z')) {
    e.preventDefault();
    if (e.shiftKey) redoPropEdit();
    else undoPropEdit();
    return;
  }
  if ((e.ctrlKey || e.metaKey) && (e.code === 'KeyY' || e.key === 'y' || e.key === 'Y')) {
    e.preventDefault();
    redoPropEdit();
    return;
  }
  if (e.key === 'Delete' || e.key === 'Backspace') {
    e.preventDefault();
    deleteSelectedProp();
  }
}

function applyBotAndPlayerProtection(freeze) {
  if (typeof window === 'undefined') return;
  const bots = (typeof window.getActiveBots === 'function')
    ? window.getActiveBots()
    : (window.bot ? [window.bot] : []);
  if (freeze) {
    if (!_savedBotFrozen) _savedBotFrozen = bots.map((b) => ({ ref: b, frozen: !!b?.frozen }));
    for (const b of bots) if (b) b.frozen = true;
    if (window.player && _savedSpawnProt === null) {
      _savedSpawnProt = window.player.spawnProtectionTimer || 0;
      window.player.spawnProtectionTimer = 9999;
    }
  } else {
    if (Array.isArray(_savedBotFrozen)) {
      for (const x of _savedBotFrozen) if (x.ref) x.ref.frozen = x.frozen;
      _savedBotFrozen = null;
    }
    if (window.player && _savedSpawnProt !== null) {
      window.player.spawnProtectionTimer = _savedSpawnProt;
      _savedSpawnProt = null;
    }
  }
}

function attachListeners() {
  if (typeof document === 'undefined') return;
  const canvas = document.getElementById('game');
  if (!canvas || _boundCanvas === canvas || typeof canvas.addEventListener !== 'function') return;
  _boundCanvas = canvas;
  _boundTouchAction = canvas.style ? canvas.style.touchAction : '';
  if (canvas.style) canvas.style.touchAction = 'none';
  canvas.addEventListener('pointerdown', onCanvasPointerDown, true);
  canvas.addEventListener('pointermove', onCanvasPointerMove, true);
  canvas.addEventListener('pointerup', onCanvasPointerUp, true);
  canvas.addEventListener('pointercancel', onCanvasPointerUp, true);
  canvas.addEventListener('wheel', onCanvasWheel, { capture: true, passive: false });
  canvas.addEventListener('touchstart', blockTouchInCapture, { capture: true, passive: false });
  canvas.addEventListener('touchmove', blockTouchInCapture, { capture: true, passive: false });
  canvas.addEventListener('touchend', blockTouchInCapture, { capture: true, passive: false });
  if (!_keyBound && typeof window !== 'undefined' && typeof window.addEventListener === 'function') {
    window.addEventListener('keydown', onEditorKeyDown, true);
    _keyBound = true;
  }
}

function detachListeners() {
  if (_boundCanvas) {
    if (_boundCanvas.style) _boundCanvas.style.touchAction = _boundTouchAction || '';
    _boundCanvas.removeEventListener('pointerdown', onCanvasPointerDown, true);
    _boundCanvas.removeEventListener('pointermove', onCanvasPointerMove, true);
    _boundCanvas.removeEventListener('pointerup', onCanvasPointerUp, true);
    _boundCanvas.removeEventListener('pointercancel', onCanvasPointerUp, true);
    _boundCanvas.removeEventListener('wheel', onCanvasWheel, true);
    _boundCanvas.removeEventListener('touchstart', blockTouchInCapture, true);
    _boundCanvas.removeEventListener('touchmove', blockTouchInCapture, true);
    _boundCanvas.removeEventListener('touchend', blockTouchInCapture, true);
    _boundCanvas = null;
  }
  if (_keyBound && typeof window !== 'undefined' && typeof window.removeEventListener === 'function') {
    window.removeEventListener('keydown', onEditorKeyDown, true);
    _keyBound = false;
  }
  _activePointers.clear();
  _gesture = null;
}

// =========================================================================
// RYSOWANIE NA PLOTNIE: SIATKA KOLIZJI ORAZ BIALA RAMKA Z 4 UCHWYTAMI
// =========================================================================
function drawBlueprintCollisions(ctx, b) {
  const step = 200;
  const startX = Math.max(0, Math.floor(b.viewLeft / step) * step);
  const endX = Math.min(WORLD_W, Math.ceil(b.viewRight));
  const startY = Math.max(0, Math.floor(b.viewTop / step) * step);
  const endY = Math.min(WORLD_H, Math.ceil(b.viewBottom));

  ctx.save();
  try {
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.16)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (let x = startX; x <= endX; x += step) {
      ctx.moveTo(x, startY);
      ctx.lineTo(x, endY);
    }
    for (let y = startY; y <= endY; y += step) {
      ctx.moveTo(startX, y);
      ctx.lineTo(endX, y);
    }
    ctx.stroke();

    for (let i = 0; i < ARENA_PLATFORMS.length; i++) {
      const p = ARENA_PLATFORMS[i];
      if (!p || p.x + p.w < b.viewLeft || p.x > b.viewRight || p.y + p.h < b.viewTop || p.y > b.viewBottom) continue;
      let fill = 'rgba(56, 189, 248, 0.12)';
      let stroke = 'rgba(56, 189, 248, 0.72)';
      if (p.kind === 'tunnel_shell') {
        fill = 'rgba(248, 113, 113, 0.13)';
        stroke = 'rgba(248, 113, 113, 0.78)';
      } else if (p.isCover || p.kind === 'valve') {
        fill = 'rgba(251, 146, 60, 0.16)';
        stroke = 'rgba(251, 146, 60, 0.85)';
      }
      ctx.fillStyle = fill;
      ctx.fillRect(p.x, p.y, p.w, p.h);
      ctx.strokeStyle = stroke;
      ctx.lineWidth = 1.6;
      ctx.strokeRect(p.x + 0.5, p.y + 0.5, p.w - 1, p.h - 1);
    }

    const segs = ARENA_2_LABYRINTH_V8.tunnelSegments || [];
    if (typeof ctx.setLineDash === 'function') ctx.setLineDash([6, 4]);
    ctx.strokeStyle = 'rgba(34, 211, 238, 0.85)';
    ctx.lineWidth = 1.8;
    for (let i = 0; i < segs.length; i++) {
      const t = segs[i];
      if (!t || !t.hatch) continue;
      const h = t.hatch;
      let hx = t.x;
      let hy = t.y;
      let hw = 160;
      let hh = 32;
      if (t.orient === 'H') {
        hx = h.pos;
        hw = h.size;
        hy = h.side === 'top' ? t.y : (t.y + t.h - 32);
        hh = 32;
      } else {
        hy = h.pos;
        hh = h.size;
        hx = h.side === 'left' ? t.x : (t.x + t.w - 32);
        hw = 32;
      }
      ctx.strokeRect(hx, hy, hw, hh);
    }
    if (typeof ctx.setLineDash === 'function') ctx.setLineDash([]);

    ctx.font = '700 11px monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'bottom';
    for (let i = 0; i < ARENA_2_VALVE_STATES.length; i++) {
      const v = ARENA_2_VALVE_STATES[i];
      ctx.fillStyle = '#fde047';
      ctx.fillText(`ZAWOR ${v.id}`, v.x + v.w * 0.5, v.y - 4);
    }
  } finally {
    ctx.restore();
  }
}

export function drawArena2PropEditorOverlay(ctx, b) {
  if (!ctx || !propEditorState.enabled) return;

  if (propEditorState.showCollisions) {
    drawBlueprintCollisions(ctx, b);
  }

  const sel = findItemById(propEditorState.selectedId);
  if (!sel) return;

  if (_rulerDrag || (_gesture && (_gesture.kind === 'move' || _gesture.kind === 'handle'))) {
    return;
  }

  const zoom = (camera && camera.zoom > 0) ? camera.zoom : 1;
  const lineW = 1.0 / zoom;
  const handleR = 4.5 / zoom;

  ctx.save();
  try {
    ctx.strokeStyle = 'rgba(2, 6, 23, 0.55)';
    ctx.lineWidth = lineW + 1.0 / zoom;
    ctx.strokeRect(sel.x, sel.y, sel.w, sel.h);

    ctx.strokeStyle = 'rgba(255, 255, 255, 0.88)';
    ctx.lineWidth = lineW;
    ctx.strokeRect(sel.x, sel.y, sel.w, sel.h);

    const corners = getCornerHandles(sel);
    for (let i = 0; i < corners.length; i++) {
      const c = corners[i];
      ctx.beginPath();
      ctx.arc(c.x, c.y, handleR, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(255, 255, 255, 0.92)';
      ctx.fill();
      ctx.lineWidth = 1.0 / zoom;
      ctx.strokeStyle = 'rgba(15, 23, 42, 0.9)';
      ctx.stroke();
    }

    const nameTag = sel.name ? `${sel.name} (${sel.sprite})` : sel.sprite;
    const lbl = `${nameTag} [${LAYER_SHORT[sel.layer]}] ${sel.w}x${sel.h} ${sel.rot}deg${sel.flipX ? ' FX' : ''}`;
    const fontPx = clamp(Math.round(10 / zoom), 9, 18);
    ctx.font = `700 ${fontPx}px monospace`;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'alphabetic';
    const tw = (typeof ctx.measureText === 'function') ? ctx.measureText(lbl).width : lbl.length * fontPx * 0.6;
    const padX = 6 / zoom;
    const boxH = fontPx + 6 / zoom;
    const boxW = tw + padX * 2;
    const bx = sel.x;
    const by = sel.y - boxH - 6 / zoom;
    ctx.fillStyle = 'rgba(2, 6, 23, 0.82)';
    ctx.fillRect(bx, by, boxW, boxH);
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.45)';
    ctx.lineWidth = 1.0 / zoom;
    ctx.strokeRect(bx, by, boxW, boxH);
    ctx.fillStyle = '#f8fafc';
    ctx.fillText(lbl, bx + padX, by + boxH - 4 / zoom);
  } finally {
    ctx.restore();
  }
}

// =========================================================================
// DOM INTERFEJSU MOBILNEGO (GORNY PASEK, SUWAK LINIJKOWY 0,0, DOLNY PASEK)
// =========================================================================
function mkBtn(id, label, onTap, extraCss = '') {
  const b = document.createElement('button');
  b.type = 'button';
  b.id = id;
  b.textContent = label;
  b.style.cssText =
    'padding:7px 10px;min-height:34px;border-radius:6px;border:1px solid #475569;' +
    'background:#1e293b;color:#f8fafc;font-family:monospace;font-size:11px;font-weight:700;' +
    'cursor:pointer;touch-action:manipulation;white-space:nowrap;flex-shrink:0;' + extraCss;
  b.addEventListener('pointerdown', (e) => e.stopPropagation());
  b.addEventListener('touchstart', (e) => e.stopPropagation(), { passive: true });
  b.addEventListener('click', (e) => {
    e.stopPropagation();
    e.preventDefault();
    onTap();
  });
  return b;
}

function openExportModal() {
  if (typeof document === 'undefined' || !document.body || typeof document.body.appendChild !== 'function') return;
  if (!_exportModalEl) {
    _exportModalEl = document.createElement('div');
    _exportModalEl.id = 'a2-prop-export-modal';
    _exportModalEl.style.cssText =
      'position:fixed;inset:0;z-index:10090;background:rgba(2,6,23,0.88);' +
      'display:none;align-items:center;justify-content:center;padding:12px;';
    _exportModalEl.addEventListener('pointerdown', (e) => e.stopPropagation());
    _exportModalEl.addEventListener('touchstart', (e) => e.stopPropagation(), { passive: true });

    const box = document.createElement('div');
    box.style.cssText =
      'width:min(740px,96vw);max-height:90vh;background:#0f172a;border:1px solid #38bdf8;' +
      'border-radius:10px;padding:12px;display:flex;flex-direction:column;gap:8px;' +
      'color:#e2e8f0;font-family:monospace;';

    const hdr = document.createElement('div');
    hdr.style.cssText = 'font-size:12px;font-weight:700;color:#38bdf8;';
    hdr.textContent = 'EKSPORT ARENA2_VISUAL_PROPS (WKLEJ DO js/arenas/arena2/visualProps.js)';

    _exportTextareaEl = document.createElement('textarea');
    _exportTextareaEl.readOnly = true;
    _exportTextareaEl.style.cssText =
      'width:100%;height:52vh;background:#020617;color:#bef264;border:1px solid #334155;' +
      'border-radius:6px;padding:8px;font-size:11px;font-family:monospace;resize:none;box-sizing:border-box;';

    const bar = document.createElement('div');
    bar.style.cssText = 'display:flex;gap:8px;flex-wrap:wrap;justify-content:flex-end;';
    bar.appendChild(mkBtn('a2-exp-select', 'ZAZNACZ', () => {
      _exportTextareaEl.focus();
      _exportTextareaEl.select();
    }));
    bar.appendChild(mkBtn('a2-exp-copy', 'KOPIUJ', () => {
      copyToClipboard(_exportTextareaEl.value);
    }, 'background:#0284c7;border-color:#38bdf8;'));
    bar.appendChild(mkBtn('a2-exp-close', 'ZAMKNIJ', () => {
      _exportModalEl.style.display = 'none';
    }, 'background:#334155;'));

    box.appendChild(hdr);
    box.appendChild(_exportTextareaEl);
    box.appendChild(bar);
    _exportModalEl.appendChild(box);
    document.body.appendChild(_exportModalEl);
  }

  const code = exportArena2VisualPropsCode(_props);
  _exportTextareaEl.value = code;
  _exportModalEl.style.display = 'flex';
  _exportTextareaEl.focus();
  _exportTextareaEl.select();
  copyToClipboard(code);
}

function copyToClipboard(text) {
  propEditorState.statusMsg = 'SKOPIOWANO KOD';
  if (typeof navigator !== 'undefined' && navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
    navigator.clipboard.writeText(text).catch(() => {});
  }
  syncEditorUI();
}

function nudgeSelectedProp(stepDir) {
  const item = findItemById(propEditorState.selectedId);
  if (!item) return;
  pushUndoSnapshot();
  if (propEditorState.sliderMode === 'SCALE') {
    const pct = stepDir > 0 ? 1.01 : 0.99;
    const cx = item.x + item.w * 0.5;
    const cy = item.y + item.h * 0.5;
    let nw = Math.round(item.w * pct);
    if (nw === item.w) nw += stepDir;
    nw = Math.max(16, nw);
    const nh = Math.max(16, Math.round(nw * (item.h / item.w)));
    item.w = nw;
    item.h = nh;
    item.x = Math.round(cx - nw * 0.5);
    item.y = Math.round(cy - nh * 0.5);
  } else if (propEditorState.sliderMode === 'OFFSET_X') {
    item.x += stepDir;
  } else {
    item.y += stepDir;
  }
  persistDraft();
  syncEditorUI();
}

function buildPrecisionRulerBar() {
  const wrap = document.createElement('div');
  wrap.id = 'a2-prop-ruler-bar';
  wrap.style.cssText =
    'display:flex;flex-direction:column;gap:4px;padding:5px 8px;' +
    'background:rgba(2,6,23,0.92);border:1px solid rgba(148,163,184,0.35);border-radius:8px;' +
    'width:min(680px,96vw);pointer-events:auto;box-sizing:border-box;';
  wrap.addEventListener('pointerdown', (e) => e.stopPropagation());
  wrap.addEventListener('touchstart', (e) => e.stopPropagation(), { passive: true });

  const modeRow = document.createElement('div');
  modeRow.style.cssText = 'display:flex;align-items:center;gap:4px;flex-wrap:wrap;';
  modeRow.appendChild(mkBtn('a2-sl-scale', 'SKALA', () => { propEditorState.sliderMode = 'SCALE'; syncEditorUI(); }, 'min-height:26px;padding:3px 8px;font-size:10px;'));
  modeRow.appendChild(mkBtn('a2-sl-offx', 'PRZESUW X', () => { propEditorState.sliderMode = 'OFFSET_X'; syncEditorUI(); }, 'min-height:26px;padding:3px 8px;font-size:10px;'));
  modeRow.appendChild(mkBtn('a2-sl-offy', 'PRZESUW Y', () => { propEditorState.sliderMode = 'OFFSET_Y'; syncEditorUI(); }, 'min-height:26px;padding:3px 8px;font-size:10px;'));
  modeRow.appendChild(mkBtn('a2-ed-freescale', 'WOLNA SKALA', () => {
    propEditorState.freeScale = !propEditorState.freeScale;
    syncEditorUI();
  }, 'min-height:26px;padding:3px 8px;font-size:10px;'));

  _rulerInfoEl = document.createElement('span');
  _rulerInfoEl.style.cssText = 'margin-left:auto;color:#94a3b8;font-size:10px;font-weight:700;font-family:monospace;';
  modeRow.appendChild(_rulerInfoEl);

  const trackRow = document.createElement('div');
  trackRow.style.cssText = 'display:flex;align-items:center;gap:6px;';

  trackRow.appendChild(mkBtn('a2-sl-dec', '-1', () => nudgeSelectedProp(-1), 'min-height:28px;padding:3px 9px;'));

  const track = document.createElement('div');
  track.id = 'a2-prop-ruler-track';
  track.style.cssText =
    'position:relative;flex:1;height:28px;border-radius:6px;background:#0f172a;' +
    'border:1px solid #334155;overflow:hidden;touch-action:none;cursor:ew-resize;' +
    'background-image:repeating-linear-gradient(90deg,rgba(148,163,184,0.28) 0 1px,transparent 1px 14px);';

  const zeroTick = document.createElement('div');
  zeroTick.style.cssText = 'position:absolute;left:50%;top:2px;bottom:2px;width:2px;background:#38bdf8;transform:translateX(-50%);pointer-events:none;';
  track.appendChild(zeroTick);

  _rulerThumbEl = document.createElement('div');
  _rulerThumbEl.style.cssText =
    'position:absolute;left:50%;top:3px;bottom:3px;width:10px;border-radius:4px;' +
    'background:#f8fafc;border:1px solid #0284c7;transform:translateX(-50%);pointer-events:none;';
  track.appendChild(_rulerThumbEl);

  _rulerDeltaEl = document.createElement('span');
  _rulerDeltaEl.style.cssText =
    'position:absolute;left:50%;top:50%;transform:translate(-50%,-50%);' +
    'font-family:monospace;font-size:10px;font-weight:700;color:#e2e8f0;' +
    'background:rgba(2,6,23,0.78);padding:1px 5px;border-radius:3px;pointer-events:none;';
  _rulerDeltaEl.textContent = '0,0';
  track.appendChild(_rulerDeltaEl);

  track.addEventListener('pointerdown', (e) => {
    e.stopPropagation();
    e.preventDefault();
    const sel = findItemById(propEditorState.selectedId);
    if (!sel) return;
    try { track.setPointerCapture(e.pointerId); } catch (_) {}
    pushUndoSnapshot();
    _rulerDrag = {
      pointerId: e.pointerId,
      startX: e.clientX,
      trackW: Math.max(120, track.getBoundingClientRect().width || 240),
      baseItem: { x: sel.x, y: sel.y, w: sel.w, h: sel.h }
    };
  });

  track.addEventListener('pointermove', (e) => {
    if (!_rulerDrag || _rulerDrag.pointerId !== e.pointerId) return;
    e.stopPropagation();
    e.preventDefault();
    const sel = findItemById(propEditorState.selectedId);
    if (!sel) return;
    const dx = e.clientX - _rulerDrag.startX;
    const norm = clamp(dx / (_rulerDrag.trackW * 0.48), -1, 1);
    const b = _rulerDrag.baseItem;

    if (propEditorState.sliderMode === 'SCALE') {
      const pct = Math.round(norm * 60); // -60% .. +60%
      const factor = Math.max(0.15, 1 + pct / 100);
      const nw = Math.max(16, Math.round(b.w * factor));
      const nh = Math.max(16, Math.round(b.h * factor));
      sel.w = nw;
      sel.h = nh;
      sel.x = Math.round(b.x + (b.w - nw) * 0.5);
      sel.y = Math.round(b.y + (b.h - nh) * 0.5);
      _rulerDeltaEl.textContent = pct === 0 ? '0,0' : `${pct > 0 ? '+' : ''}${pct}%`;
    } else if (propEditorState.sliderMode === 'OFFSET_X') {
      const off = Math.round(norm * 120);
      sel.x = b.x + off;
      _rulerDeltaEl.textContent = off === 0 ? '0,0' : `${off > 0 ? '+' : ''}${off}px`;
    } else {
      const off = Math.round(norm * 120);
      sel.y = b.y + off;
      _rulerDeltaEl.textContent = off === 0 ? '0,0' : `${off > 0 ? '+' : ''}${off}px`;
    }
    _rulerThumbEl.style.left = `${50 + norm * 45}%`;
    syncRulerInfoOnly();
  });

  const endRulerDrag = (e) => {
    if (!_rulerDrag || _rulerDrag.pointerId !== e.pointerId) return;
    e.stopPropagation();
    try { track.releasePointerCapture(e.pointerId); } catch (_) {}
    _rulerDrag = null;
    _rulerThumbEl.style.left = '50%';
    _rulerDeltaEl.textContent = '0,0';
    persistDraft();
    syncEditorUI();
  };
  track.addEventListener('pointerup', endRulerDrag);
  track.addEventListener('pointercancel', endRulerDrag);

  trackRow.appendChild(track);
  trackRow.appendChild(mkBtn('a2-sl-inc', '+1', () => nudgeSelectedProp(1), 'min-height:28px;padding:3px 9px;'));

  wrap.appendChild(modeRow);
  wrap.appendChild(trackRow);
  return wrap;
}

function renderPickerDrawer() {
  if (!_drawerEl) return;
  _drawerEl.style.display = propEditorState.pickerOpen ? 'flex' : 'none';
  if (!propEditorState.pickerOpen) return;

  _drawerEl.innerHTML = '';

  const tabs = document.createElement('div');
  tabs.style.cssText = 'display:flex;gap:6px;align-items:center;margin-bottom:4px;';
  for (let i = 0; i < CATEGORY_TABS.length; i++) {
    const cat = CATEGORY_TABS[i];
    const active = propEditorState.pickerCategory === cat;
    const tb = mkBtn(`a2-cat-${i}`, cat, () => {
      propEditorState.pickerCategory = cat;
      renderPickerDrawer();
    }, active ? 'background:#0284c7;border-color:#f8fafc;' : '');
    tabs.appendChild(tb);
  }
  tabs.appendChild(mkBtn('a2-cat-close', 'ZAMKNIJ', () => {
    propEditorState.pickerOpen = false;
    syncEditorUI();
  }, 'margin-left:auto;background:#334155;'));
  _drawerEl.appendChild(tabs);

  const strip = document.createElement('div');
  strip.style.cssText =
    'display:flex;gap:8px;overflow-x:auto;padding-bottom:4px;touch-action:pan-x;';

  for (let i = 0; i < KITBASH_SPRITE_ORDER.length; i++) {
    const sid = KITBASH_SPRITE_ORDER[i];
    const def = KITBASH_SPRITES[sid];
    if (!def) continue;
    if (propEditorState.pickerCategory !== 'WSZYSTKIE' && def.group !== propEditorState.pickerCategory) continue;

    const card = document.createElement('button');
    card.type = 'button';
    card.style.cssText =
      'display:flex;flex-direction:column;align-items:center;gap:4px;padding:6px;' +
      'min-width:96px;border-radius:8px;border:1px solid #475569;background:#0f172a;' +
      'color:#e2e8f0;font-family:monospace;font-size:10px;font-weight:700;cursor:pointer;flex-shrink:0;';
    card.addEventListener('pointerdown', (e) => e.stopPropagation());
    card.addEventListener('click', (e) => {
      e.stopPropagation();
      e.preventDefault();
      addPropAtCameraCenter(sid);
    });

    const thumb = document.createElement('canvas');
    thumb.width = 84;
    thumb.height = 54;
    thumb.style.cssText = 'width:84px;height:54px;background:#18221e;border-radius:4px;border:1px solid #334155;';
    const tctx = thumb.getContext ? thumb.getContext('2d') : null;
    const atlasImg = getAtlasImageForDef(def);
    const frame = getKitbashSpriteFrame(sid, 0, false);
    if (tctx && atlasImg && atlasImg.complete && atlasImg.naturalWidth > 0 && frame) {
      const scale = Math.min(76 / frame.sw, 46 / frame.sh);
      const dw = Math.max(1, Math.round(frame.sw * scale));
      const dh = Math.max(1, Math.round(frame.sh * scale));
      const dx = Math.round((84 - dw) * 0.5);
      const dy = Math.round((54 - dh) * 0.5);
      tctx.drawImage(atlasImg, frame.sx, frame.sy, frame.sw, frame.sh, dx, dy, dw, dh);
    }

    const lbl = document.createElement('span');
    lbl.textContent = def.label;
    card.appendChild(thumb);
    card.appendChild(lbl);
    strip.appendChild(card);
  }
  _drawerEl.appendChild(strip);
}

function ensureEditorDOM() {
  if (typeof document === 'undefined' || !document.body || typeof document.body.appendChild !== 'function' || _rootEl) return;

  _rootEl = document.createElement('div');
  _rootEl.id = 'a2-prop-editor-overlay';
  _rootEl.style.cssText =
    'position:fixed;inset:0;z-index:10045;pointer-events:none;display:none;' +
    'flex-direction:column;justify-content:space-between;padding:8px;box-sizing:border-box;';

  // Gorny pasek
  _topBarEl = document.createElement('div');
  _topBarEl.id = 'a2-prop-top-bar';
  _topBarEl.style.cssText =
    'display:flex;align-items:center;gap:5px;flex-wrap:wrap;justify-content:center;' +
    'padding:6px 8px;background:rgba(2,6,23,0.92);border:1px solid #38bdf8;' +
    'border-radius:8px;pointer-events:auto;align-self:center;max-width:98vw;';
  _topBarEl.addEventListener('pointerdown', (e) => e.stopPropagation());
  _topBarEl.addEventListener('touchstart', (e) => e.stopPropagation(), { passive: true });

  _topBarEl.appendChild(mkBtn('a2-ed-undo', 'COFNIJ', undoPropEdit));
  _topBarEl.appendChild(mkBtn('a2-ed-redo', 'PONOW', redoPropEdit));
  _topBarEl.appendChild(mkBtn('a2-ed-col', 'KOLIZJE', () => {
    propEditorState.showCollisions = !propEditorState.showCollisions;
    syncEditorUI();
  }));
  _topBarEl.appendChild(mkBtn('a2-ed-legacy', 'STARE RURY', () => {
    arena2KitbashState.hideLegacyPipes = !arena2KitbashState.hideLegacyPipes;
    persistDraft();
    syncEditorUI();
  }));
  _topBarEl.appendChild(mkBtn('a2-ed-list', 'LISTA RUR', () => {
    propEditorState.listOpen = !propEditorState.listOpen;
    if (propEditorState.listOpen) propEditorState.pickerOpen = false;
    syncEditorUI();
  }));
  _topBarEl.appendChild(mkBtn('a2-ed-zout', 'ZOOM -', () => {
    camera.zoom = clamp((camera.zoom || 0.8) - 0.14, 0.28, 2.0);
    clampFreeCamera();
    syncEditorUI();
  }));
  _topBarEl.appendChild(mkBtn('a2-ed-z100', '100%', () => {
    camera.zoom = 1.0;
    clampFreeCamera();
    syncEditorUI();
  }));
  _topBarEl.appendChild(mkBtn('a2-ed-zin', 'ZOOM +', () => {
    camera.zoom = clamp((camera.zoom || 0.8) + 0.14, 0.28, 2.0);
    clampFreeCamera();
    syncEditorUI();
  }));
  _topBarEl.appendChild(mkBtn('a2-ed-export', 'EKSPORT', openExportModal, 'background:#0284c7;border-color:#38bdf8;'));
  _topBarEl.appendChild(mkBtn('a2-ed-exit', 'WYJDZ', () => setPropEditorEnabled(false), 'background:#991b1b;border-color:#f87171;'));

  // Dolny blok (drawer + lista + linijka + pasek akcji)
  const bottomWrap = document.createElement('div');
  bottomWrap.style.cssText = 'display:flex;flex-direction:column;align-items:center;gap:6px;width:100%;pointer-events:none;';

  _listDrawerEl = document.createElement('div');
  _listDrawerEl.id = 'a2-prop-list-drawer';
  _listDrawerEl.style.cssText =
    'display:none;flex-direction:column;padding:8px;background:rgba(2,6,23,0.96);' +
    'border:1px solid #38bdf8;border-radius:10px;width:min(740px,96vw);pointer-events:auto;box-sizing:border-box;';
  _listDrawerEl.addEventListener('pointerdown', (e) => e.stopPropagation());
  _listDrawerEl.addEventListener('touchstart', (e) => e.stopPropagation(), { passive: true });

  _drawerEl = document.createElement('div');
  _drawerEl.id = 'a2-prop-picker-drawer';
  _drawerEl.style.cssText =
    'display:none;flex-direction:column;padding:8px;background:rgba(2,6,23,0.95);' +
    'border:1px solid #38bdf8;border-radius:10px;width:min(740px,96vw);pointer-events:auto;box-sizing:border-box;';
  _drawerEl.addEventListener('pointerdown', (e) => e.stopPropagation());
  _drawerEl.addEventListener('touchstart', (e) => e.stopPropagation(), { passive: true });

  _rulerBarEl = buildPrecisionRulerBar();

  _bottomBarEl = document.createElement('div');
  _bottomBarEl.id = 'a2-prop-bottom-bar';
  _bottomBarEl.style.cssText =
    'display:flex;align-items:center;gap:5px;overflow-x:auto;justify-content:flex-start;' +
    'padding:6px 8px;background:rgba(2,6,23,0.94);border:1px solid rgba(56,189,248,0.65);' +
    'border-radius:8px;pointer-events:auto;max-width:98vw;touch-action:pan-x;';
  _bottomBarEl.addEventListener('pointerdown', (e) => e.stopPropagation());
  _bottomBarEl.addEventListener('touchstart', (e) => e.stopPropagation(), { passive: true });

  _bottomBarEl.appendChild(mkBtn('a2-act-add', 'DODAJ', () => {
    propEditorState.pickerOpen = !propEditorState.pickerOpen;
    if (propEditorState.pickerOpen) propEditorState.listOpen = false;
    ensureAtlasImages();
    syncEditorUI();
  }, 'background:#15803d;border-color:#4ade80;'));
  _bottomBarEl.appendChild(mkBtn('a2-act-rename', 'NAZWA', () => {
    const sel = findItemById(propEditorState.selectedId);
    if (!sel) return;
    openRenamePropModal(sel, (nextName) => {
      renameSelectedProp(nextName);
    });
  }));
  _bottomBarEl.appendChild(mkBtn('a2-act-copy', 'KOPIUJ', duplicateSelectedProp));
  _bottomBarEl.appendChild(mkBtn('a2-act-rot', 'OBROC 90', rotateSelectedProp90));
  _bottomBarEl.appendChild(mkBtn('a2-act-flip', 'ODBIJ', flipSelectedPropX));
  _bottomBarEl.appendChild(mkBtn('a2-act-layer', 'WARSTWA', cycleSelectedPropLayer));
  _bottomBarEl.appendChild(mkBtn('a2-act-zdown', 'Z-', () => shiftSelectedPropZ(-1)));
  _bottomBarEl.appendChild(mkBtn('a2-act-zup', 'Z+', () => shiftSelectedPropZ(1)));
  _bottomBarEl.appendChild(mkBtn('a2-act-del', 'USUN', deleteSelectedProp, 'background:#7f1d1d;border-color:#f87171;'));

  bottomWrap.appendChild(_listDrawerEl);
  bottomWrap.appendChild(_drawerEl);
  bottomWrap.appendChild(_rulerBarEl);
  bottomWrap.appendChild(_bottomBarEl);

  _rootEl.appendChild(_topBarEl);
  _rootEl.appendChild(bottomWrap);
  document.body.appendChild(_rootEl);
}

function renderListDrawer() {
  if (!_listDrawerEl) return;
  _listDrawerEl.style.display = propEditorState.listOpen ? 'flex' : 'none';
  if (!propEditorState.listOpen) return;
  renderPropListDrawer(
    _listDrawerEl,
    _props,
    propEditorState.selectedId,
    { layer: propEditorState.listLayer, query: propEditorState.listQuery },
    {
      onChangeFilter: (layer, query) => {
        propEditorState.listLayer = layer;
        propEditorState.listQuery = query;
        renderListDrawer();
      },
      onSelectProp: (it) => {
        propEditorState.selectedId = it.id;
        focusCameraOnProp(it);
        propEditorState.statusMsg = it.name || it.sprite;
        syncEditorUI();
      },
      onRenameProp: (it) => {
        propEditorState.selectedId = it.id;
        syncEditorUI();
        openRenamePropModal(it, (nextName) => {
          renameSelectedProp(nextName);
        });
      },
      onClose: () => {
        propEditorState.listOpen = false;
        syncEditorUI();
      }
    }
  );
}

function syncRulerInfoOnly() {
  if (!_rulerInfoEl) return;
  const sel = findItemById(propEditorState.selectedId);
  if (!sel) {
    _rulerInfoEl.textContent = `ELEMENTY: ${_props.length} | TAPNIJ RURE`;
  } else {
    const nm = sel.name ? `${sel.name} | ` : '';
    _rulerInfoEl.textContent = `${nm}${sel.w}x${sel.h} | X:${sel.x} Y:${sel.y} | ${LAYER_SHORT[sel.layer]}`;
  }
}

function setBtnStyle(id, active, activeBg = '#0284c7', disabled = false) {
  if (typeof document === 'undefined') return;
  const el = document.getElementById(id);
  if (!el) return;
  el.disabled = !!disabled;
  el.style.opacity = disabled ? '0.45' : '1';
  el.style.background = active ? activeBg : '#1e293b';
  el.style.borderColor = active ? '#f8fafc' : '#475569';
}

function syncEditorUI() {
  if (!_rootEl) return;
  _rootEl.style.display = propEditorState.enabled ? 'flex' : 'none';
  if (!propEditorState.enabled) return;

  const sel = findItemById(propEditorState.selectedId);
  const hasSel = !!sel;

  const undoBtn = document.getElementById('a2-ed-undo');
  if (undoBtn) undoBtn.textContent = `COFNIJ (${propEditorState.undoStack.length})`;
  const redoBtn = document.getElementById('a2-ed-redo');
  if (redoBtn) redoBtn.textContent = `PONOW (${propEditorState.redoStack.length})`;

  setBtnStyle('a2-ed-undo', false, '#1e293b', propEditorState.undoStack.length === 0);
  setBtnStyle('a2-ed-redo', false, '#1e293b', propEditorState.redoStack.length === 0);
  setBtnStyle('a2-ed-col', propEditorState.showCollisions, '#0f766e');
  setBtnStyle('a2-ed-legacy', !arena2KitbashState.hideLegacyPipes, '#7c3aed');
  setBtnStyle('a2-ed-list', propEditorState.listOpen, '#0284c7');

  const legacyBtn = document.getElementById('a2-ed-legacy');
  if (legacyBtn) {
    legacyBtn.textContent = arena2KitbashState.hideLegacyPipes ? 'STARE RURY: UKRYTE' : 'STARE RURY: WIDOCZNE';
  }
  const zBtn = document.getElementById('a2-ed-z100');
  if (zBtn && camera) zBtn.textContent = `${Math.round((camera.zoom || 1) * 100)}%`;

  setBtnStyle('a2-sl-scale', propEditorState.sliderMode === 'SCALE', '#0284c7');
  setBtnStyle('a2-sl-offx', propEditorState.sliderMode === 'OFFSET_X', '#0284c7');
  setBtnStyle('a2-sl-offy', propEditorState.sliderMode === 'OFFSET_Y', '#0284c7');
  setBtnStyle('a2-ed-freescale', propEditorState.freeScale, '#b45309');

  setBtnStyle('a2-act-add', propEditorState.pickerOpen, '#15803d');
  setBtnStyle('a2-act-rename', false, '#0f766e', !hasSel);
  setBtnStyle('a2-act-copy', false, '#1e293b', !hasSel);
  setBtnStyle('a2-act-rot', false, '#1e293b', !hasSel);
  setBtnStyle('a2-act-flip', hasSel && sel.flipX, '#0284c7', !hasSel);
  setBtnStyle('a2-act-layer', false, '#1e293b', !hasSel);
  setBtnStyle('a2-act-zdown', false, '#1e293b', !hasSel);
  setBtnStyle('a2-act-zup', false, '#1e293b', !hasSel);
  setBtnStyle('a2-act-del', false, '#7f1d1d', !hasSel);

  const layerBtn = document.getElementById('a2-act-layer');
  if (layerBtn) layerBtn.textContent = hasSel ? `WARSTWA: ${LAYER_SHORT[sel.layer]}` : 'WARSTWA';

  syncRulerInfoOnly();
  renderPickerDrawer();
  renderListDrawer();
}

export function setPropEditorEnabled(flag) {
  const next = !!flag;
  if (propEditorState.enabled === next) return next;

  propEditorState.enabled = next;
  arena2KitbashState.editorActive = next;

  if (next) {
    ensureAtlasImages();
    initWorkingProps();
    ensureEditorDOM();
    attachListeners();
    applyBotAndPlayerProtection(true);
    if (typeof window !== 'undefined') {
      _prevFreeCam = !!window._collisionEditorFreeCam;
      window._collisionEditorFreeCam = true;
      window._propEditorActive = true;
      window._drawArena2PropEditorOverlay = drawArena2PropEditorOverlay;
    }
    const pauseBtn = typeof document !== 'undefined' ? document.getElementById('hud-pause-btn') : null;
    if (pauseBtn && pauseBtn.style) {
      _savedHudPauseDisplay = pauseBtn.style.display;
      pauseBtn.style.display = 'none';
    }
    syncEditorUI();
  } else {
    propEditorState.pickerOpen = false;
    propEditorState.listOpen = false;
    closeRenamePropModal();
    detachListeners();
    applyBotAndPlayerProtection(false);
    persistDraft();
    if (typeof window !== 'undefined') {
      window._collisionEditorFreeCam = _prevFreeCam;
      window._propEditorActive = false;
      window._drawArena2PropEditorOverlay = null;
    }
    if (_rootEl) _rootEl.style.display = 'none';
    if (_listDrawerEl) _listDrawerEl.style.display = 'none';
    if (_exportModalEl) _exportModalEl.style.display = 'none';
    const pauseBtn = typeof document !== 'undefined' ? document.getElementById('hud-pause-btn') : null;
    if (pauseBtn && pauseBtn.style && _savedHudPauseDisplay !== null) {
      pauseBtn.style.display = _savedHudPauseDisplay;
      _savedHudPauseDisplay = null;
    }
  }
  notifySync();
  return next;
}

export function togglePropEditor() {
  return setPropEditorEnabled(!propEditorState.enabled);
}

export function getPropEditorProps() {
  return _props;
}
