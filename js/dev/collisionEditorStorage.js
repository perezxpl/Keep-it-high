// =========================================================================
// DEV/COLLISIONEDITORSTORAGE.JS - AUTOZAPIS SZKICOW I MODAL EKSPORTU KOLIZJI
// Trwaly zapis w localStorage per arena (bezpieczny dla Node.js/CI, ZERO EMOJIS).
// =========================================================================

import { ensureClockwisePolygon, fmtPtsInline } from './collisionEditorGeometry.js';

const DRAFT_KEY_PREFIX = 'keepithigh_col_editor_draft_v1_';

const roundPt = (pt) => ({ x: Math.round(Number(pt?.x) || 0), y: Math.round(Number(pt?.y) || 0) });
const roundPts = (arr) => (Array.isArray(arr) ? arr.map(roundPt) : null);

export function getCollisionDraftStorageKey(arenaKey) {
  return `${DRAFT_KEY_PREFIX}${String(arenaKey || 'ARENA_2').trim().toUpperCase()}`;
}

export function computeArenaBaseLayoutSignature(platformsList, opts = {}) {
  const list = Array.isArray(platformsList) ? platformsList : [];
  const normKey = opts.arenaKey ? String(opts.arenaKey).trim().toUpperCase() : '';
  const baselines = opts.baselines instanceof Map ? opts.baselines : null;
  const getPlatformKey = opts.getPlatformKey || ((plat, idx) => (plat && plat.id) ? String(plat.id) : `plat_${idx}`);
  const parts = [];
  for (let i = 0; i < list.length; i++) {
    const p = list[i];
    if (!p || p.isCustomDrawn) continue;
    const key = getPlatformKey(p, i);
    const base = (baselines && normKey) ? baselines.get(`${normKey}:${key}`) : null;
    const src = base || p;
    const x = Math.round(Number(src.x) || 0);
    const y = Math.round(Number(src.y) || 0);
    const w = Math.round(Number(src.w ?? src.width ?? 0));
    const h = Math.round(Number(src.h ?? src.height ?? 0));
    const nPts = Array.isArray(src.polygon) ? src.polygon.length : 0;
    parts.push(`${key}:${x},${y},${w},${h},${nPts}`);
  }
  const raw = parts.join(';');
  let hash = 2166136261;
  for (let i = 0; i < raw.length; i++) {
    hash ^= raw.charCodeAt(i);
    hash = Math.imul(hash, 16777619) >>> 0;
  }
  return `${parts.length}:${hash.toString(16).padStart(8, '0')}`;
}

function getSafeStorage() {
  try {
    if (typeof localStorage === 'undefined' || !localStorage) return null;
    if (typeof localStorage.getItem !== 'function' || typeof localStorage.setItem !== 'function' || typeof localStorage.removeItem !== 'function') {
      return null;
    }
    return localStorage;
  } catch (_) {
    return null;
  }
}

export function clearCollisionDraft(arenaKey) {
  const storage = getSafeStorage();
  if (!storage) return false;
  try {
    storage.removeItem(getCollisionDraftStorageKey(arenaKey));
    return true;
  } catch (_) {
    return false;
  }
}

export function loadCollisionDraft(arenaKey) {
  const storage = getSafeStorage();
  if (!storage) return null;
  try {
    const raw = storage.getItem(getCollisionDraftStorageKey(arenaKey));
    if (!raw || typeof raw !== 'string') return null;
    const parsed = JSON.parse(raw);
    if (!parsed || parsed.version !== 1) return null;
    return parsed;
  } catch (_) {
    return null;
  }
}

export function saveCollisionDraft(arenaKey, platformsList, dirtyIds, helpers = {}) {
  const storage = getSafeStorage();
  if (!storage) return false;
  const normKey = String(arenaKey || 'ARENA_2').trim().toUpperCase();
  const list = Array.isArray(platformsList) ? platformsList : [];
  const dirty = dirtyIds instanceof Set ? dirtyIds : new Set();
  const readCollisionFlags = helpers.readCollisionFlags || ((p) => ({
    blocksMovement: p?.blocksMovement !== false && p?.solid !== false,
    oneWay: !!(p?.oneWay || p?.isDropThrough || p?.dropThrough),
    allowDropThrough: !!(p?.allowDropThrough ?? (p?.isDropThrough || p?.dropThrough || p?.oneWay)),
    blocksBullets: p?.blocksBullets !== undefined ? !!p.blocksBullets : true,
    isCover: !!p?.isCover
  }));
  const getPlatformKey = helpers.getPlatformKey || ((plat, idx) => (plat && plat.id) ? String(plat.id) : `plat_${idx}`);

  const customObjects = [];
  const modifiedExisting = [];
  const deletedExistingIds = [];

  for (let i = 0; i < list.length; i++) {
    const p = list[i];
    if (!p) continue;
    const key = getPlatformKey(p, i);
    if (p.isCustomDrawn) {
      if (p.deletedByEditor) continue;
      const customKind = p.customKind || 'line';
      const entry = {
        id: p.id || key,
        name: p.name || key,
        customKind,
        flags: readCollisionFlags(p),
        lineThickness: Math.round(Number(p.lineThickness) || 24)
      };
      if (customKind === 'arc' && p.arcStart && p.arcCtrl && p.arcEnd) {
        entry.arcStart = roundPt(p.arcStart);
        entry.arcCtrl = roundPt(p.arcCtrl);
        entry.arcEnd = roundPt(p.arcEnd);
        entry.arcSegments = Math.round(Number(p.arcSegments) || 6);
      } else if (customKind === 'polyline') {
        entry.polyPoints = roundPts(p.polyPoints || p.surfacePoints || []) || [];
      } else if (customKind === 'polygon') {
        entry.polygon = roundPts(p.polygon || []) || [];
      } else if (p.lineStart && p.lineEnd) {
        entry.lineStart = roundPt(p.lineStart);
        entry.lineEnd = roundPt(p.lineEnd);
      }
      customObjects.push(entry);
      continue;
    }

    if (p.deletedByEditor === true) {
      deletedExistingIds.push(key);
      continue;
    }

    if (dirty.has(key)) {
      const isPoly = (Array.isArray(p.polygon) && p.polygon.length >= 3) || (Array.isArray(p.surfacePoints) && p.surfacePoints.length >= 2);
      modifiedExisting.push({
        id: key,
        kind: isPoly ? 'poly' : 'rect',
        flags: readCollisionFlags(p),
        polygon: Array.isArray(p.polygon) ? roundPts(p.polygon) : null,
        surfacePoints: Array.isArray(p.surfacePoints) ? roundPts(p.surfacePoints) : null,
        x: Math.round(Number(p.x) || 0),
        y: Math.round(Number(p.y) || 0),
        w: Math.round(Number(p.w ?? p.width ?? 0)),
        h: Math.round(Number(p.h ?? p.height ?? 0))
      });
    }
  }

  if (customObjects.length === 0 && modifiedExisting.length === 0 && deletedExistingIds.length === 0) {
    return clearCollisionDraft(normKey);
  }

  try {
    const baseSignature = computeArenaBaseLayoutSignature(list, {
      arenaKey: normKey,
      baselines: helpers.baselines,
      getPlatformKey
    });
    const payload = {
      version: 1,
      arenaKey: normKey,
      baseSignature,
      savedAt: Date.now(),
      customObjects,
      modifiedExisting,
      deletedExistingIds
    };
    storage.setItem(getCollisionDraftStorageKey(normKey), JSON.stringify(payload));
    return true;
  } catch (_) {
    return false;
  }
}

function updateSeqFromId(state, id) {
  if (!state || typeof id !== 'string') return;
  const m = /_(\d+)$/.exec(id);
  if (m) {
    const n = parseInt(m[1], 10);
    if (Number.isFinite(n) && n > (state.customLineSeq || 0)) {
      state.customLineSeq = n;
    }
  }
}

export function restoreCollisionDraft(arenaKey, helpers) {
  const draft = loadCollisionDraft(arenaKey);
  if (!draft) return { restoredCount: 0, invalidatedStale: false };

  const {
    getActivePlatformsList,
    findPlatformByKey,
    getPlatformKey,
    applyCollisionFlags,
    recomputePolygonBounds,
    syncCustomGeometry,
    syncPhysicsProvider,
    ensureBaselinesForArena,
    baselines,
    state
  } = helpers;

  if (typeof ensureBaselinesForArena === 'function') {
    ensureBaselinesForArena();
  }

  const list = getActivePlatformsList();
  const currentSignature = computeArenaBaseLayoutSignature(list, { arenaKey, baselines, getPlatformKey });
  if (!draft.baseSignature || draft.baseSignature !== currentSignature) {
    clearCollisionDraft(arenaKey);
    return { restoredCount: 0, invalidatedStale: true };
  }

  let restoredCount = 0;

  if (Array.isArray(draft.deletedExistingIds)) {
    for (const id of draft.deletedExistingIds) {
      const hit = findPlatformByKey(id);
      const p = hit?.plat;
      if (!p || p.isCustomDrawn) continue;
      if (!p.deletedByEditor) {
        p.deletedByEditor = true;
        p.blocksMovement = false;
        p.blocksBullets = false;
        p.solid = false;
        p.isPlatform = false;
        p.intact = false;
        state.dirtyIds.add(id);
        restoredCount++;
      }
    }
  }

  if (Array.isArray(draft.modifiedExisting)) {
    for (const entry of draft.modifiedExisting) {
      if (!entry || !entry.id) continue;
      const hit = findPlatformByKey(entry.id);
      const p = hit?.plat;
      if (!p || p.isCustomDrawn || p.deletedByEditor) continue;

      if (entry.kind === 'poly') {
        if (Array.isArray(entry.polygon) && Array.isArray(p.polygon)) {
          const sLen = Array.isArray(entry.surfacePoints) ? entry.surfacePoints.length : 0;
          p.polygon.length = 0;
          for (const pt of entry.polygon) p.polygon.push(roundPt(pt));
          if (Array.isArray(p.surfacePoints)) {
            p.surfacePoints.length = 0;
            for (let i = 0; i < sLen && i < p.polygon.length; i++) {
              p.surfacePoints.push(p.polygon[i]);
            }
          }
          recomputePolygonBounds(p);
        } else if (Array.isArray(entry.surfacePoints) && Array.isArray(p.surfacePoints)) {
          p.surfacePoints.length = 0;
          for (const pt of entry.surfacePoints) p.surfacePoints.push(roundPt(pt));
          recomputePolygonBounds(p);
        }
      } else {
        p.x = Math.round(Number(entry.x) || 0);
        p.y = Math.round(Number(entry.y) || 0);
        p.w = Math.round(Number(entry.w) || 0);
        p.h = Math.round(Number(entry.h) || 0);
        if ('width' in p) p.width = p.w;
        if ('height' in p) p.height = p.h;
      }

      if (entry.flags) applyCollisionFlags(p, entry.flags);
      state.dirtyIds.add(entry.id);
      restoredCount++;
    }
  }

  if (Array.isArray(draft.customObjects)) {
    for (const item of draft.customObjects) {
      if (!item || !item.id) continue;
      if (list.some(p => p && p.id === item.id)) continue;
      updateSeqFromId(state, item.id);

      const kind = item.customKind || 'line';
      const thickness = Math.round(Number(item.lineThickness) || 24);
      let obj = null;

      if (kind === 'arc' && item.arcStart && item.arcCtrl && item.arcEnd) {
        obj = {
          id: item.id,
          name: item.name || item.id,
          type: 'custom_drawn_arc',
          isCustomDrawn: true,
          customKind: 'arc',
          isClosedPolygon: true,
          isGround: true,
          indestructible: true,
          arcStart: roundPt(item.arcStart),
          arcCtrl: roundPt(item.arcCtrl),
          arcEnd: roundPt(item.arcEnd),
          arcSegments: Math.round(Number(item.arcSegments) || 6),
          lineThickness: thickness,
          polygon: [],
          surfacePoints: []
        };
      } else if (kind === 'polyline' && Array.isArray(item.polyPoints) && item.polyPoints.length >= 2) {
        obj = {
          id: item.id,
          name: item.name || item.id,
          type: 'custom_drawn_polyline',
          isCustomDrawn: true,
          customKind: 'polyline',
          isClosedPolygon: true,
          isGround: true,
          indestructible: true,
          polyPoints: roundPts(item.polyPoints),
          lineThickness: thickness,
          polygon: [],
          surfacePoints: []
        };
      } else if (kind === 'polygon' && Array.isArray(item.polygon) && item.polygon.length >= 3) {
        obj = {
          id: item.id,
          name: item.name || item.id,
          type: 'custom_drawn_polygon',
          isCustomDrawn: true,
          customKind: 'polygon',
          isClosedPolygon: true,
          isGround: true,
          indestructible: true,
          polygon: ensureClockwisePolygon(item.polygon),
          surfacePoints: []
        };
      } else if (item.lineStart && item.lineEnd) {
        obj = {
          id: item.id,
          name: item.name || item.id,
          type: 'custom_drawn_line',
          isCustomDrawn: true,
          customKind: 'line',
          isClosedPolygon: true,
          isGround: true,
          indestructible: true,
          lineStart: roundPt(item.lineStart),
          lineEnd: roundPt(item.lineEnd),
          lineThickness: thickness,
          polygon: [],
          surfacePoints: []
        };
      }

      if (!obj) continue;
      if (item.flags) applyCollisionFlags(obj, item.flags);
      syncCustomGeometry(obj);
      list.push(obj);
      state.dirtyIds.add(obj.id);
      restoredCount++;
    }
  }

  if (restoredCount > 0 && typeof syncPhysicsProvider === 'function') {
    syncPhysicsProvider();
  }
  return { restoredCount, invalidatedStale: false };
}

export function createExportModalController({ getActiveArenaKey, generateAgentLog, exportCoords, getDirtyCount, onCopied }) {
  let modalEl = null, modalTextarea = null, modalToggleBtn = null, modalMode = 'AGENT_LOG';

  const copyText = (text) => {
    if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
      navigator.clipboard.writeText(text).catch(() => {});
    }
    if (typeof onCopied === 'function') onCopied();
  };

  const refreshText = () => {
    if (!modalTextarea || !modalToggleBtn) return;
    if (modalMode === 'AGENT_LOG') {
      modalTextarea.value = generateAgentLog();
      modalToggleBtn.textContent = 'WIDOK: LOG DLA AGENTA';
    } else if (modalMode === 'RAW_DIRTY') {
      modalTextarea.value = exportCoords(false);
      modalToggleBtn.textContent = `WIDOK: SUROWE (${getDirtyCount()})`;
    } else {
      modalTextarea.value = exportCoords(true);
      modalToggleBtn.textContent = 'WIDOK: WSZYSTKIE';
    }
  };

  const open = (initialMode = 'AGENT_LOG') => {
    if (typeof document === 'undefined' || !document.body || typeof document.body.appendChild !== 'function') return;
    modalMode = initialMode;
    if (!modalEl) {
      modalEl = document.createElement('div');
      modalEl.id = 'col-export-modal';
      modalEl.style.cssText = 'position:fixed;inset:0;z-index:10050;background:rgba(2,6,23,0.84);display:flex;align-items:center;justify-content:center;padding:12px;';
      const box = document.createElement('div');
      box.style.cssText = 'width:min(720px,96vw);max-height:88vh;background:#0f172a;border:1px solid #38bdf8;border-radius:8px;padding:12px;display:flex;flex-direction:column;gap:8px;color:#e2e8f0;font-family:monospace;';
      const hdr = document.createElement('div');
      hdr.id = 'col-export-hdr';
      hdr.style.cssText = 'font-size:12px;font-weight:700;color:#38bdf8;';
      modalTextarea = document.createElement('textarea');
      modalTextarea.readOnly = true;
      modalTextarea.style.cssText = 'width:100%;height:50vh;background:#020617;color:#bef264;border:1px solid #334155;border-radius:4px;padding:8px;font-size:11px;font-family:monospace;resize:none;box-sizing:border-box;';
      const bar = document.createElement('div');
      bar.style.cssText = 'display:flex;gap:6px;flex-wrap:wrap;justify-content:flex-end;';
      const mkBtn = (txt, bg, fn) => {
        const b = document.createElement('button');
        b.type = 'button';
        b.textContent = txt;
        b.style.cssText = `padding:7px 10px;border-radius:5px;border:1px solid #475569;background:${bg};color:#f8fafc;font-size:11px;font-weight:700;cursor:pointer;`;
        b.addEventListener('click', (ev) => { ev.stopPropagation(); fn(); });
        return b;
      };
      modalToggleBtn = mkBtn('WIDOK: LOG DLA AGENTA', '#1e293b', () => {
        modalMode = modalMode === 'AGENT_LOG' ? 'RAW_DIRTY' : (modalMode === 'RAW_DIRTY' ? 'RAW_ALL' : 'AGENT_LOG');
        refreshText();
      });
      bar.append(
        modalToggleBtn,
        mkBtn('ZAZNACZ WSZYSTKO', '#1e293b', () => { modalTextarea.focus(); modalTextarea.select(); }),
        mkBtn('KOPIUJ', '#0284c7', () => copyText(modalTextarea.value)),
        mkBtn('ZAMKNIJ', '#334155', () => { modalEl.style.display = 'none'; })
      );
      box.append(hdr, modalTextarea, bar);
      modalEl.appendChild(box);
      modalEl.addEventListener('pointerdown', (ev) => ev.stopPropagation());
      document.body.appendChild(modalEl);
    }
    const hdrEl = document.getElementById('col-export-hdr');
    if (hdrEl) hdrEl.textContent = `LOG KOLIZJI ${getActiveArenaKey()} (SKOPIUJ I WKLEJ AGENTOWI)`;
    refreshText();
    modalEl.style.display = 'flex';
    modalTextarea.focus();
    modalTextarea.select();
    copyText(modalTextarea.value);
  };

  const close = () => {
    if (modalEl) modalEl.style.display = 'none';
  };

  return { open, close };
}

export function formatModifiedCoordsExport({ arenaKey, dirtyIds, includeAll, hasClosedPolygons, polygonPlatforms, vineChains, list, getPlatformKey }) {
  const useAll = includeAll || dirtyIds.size === 0;
  const out = [`// ARENA: ${arenaKey} - Eksport kordynatow z Edytora Kolizji`];
  if (hasClosedPolygons) {
    const mtns = useAll ? polygonPlatforms : polygonPlatforms.filter(m => dirtyIds.has(m.id));
    for (const m of mtns) {
      const fmt = (arr) => arr.map(p => `  { x: ${Math.round(p.x)}, y: ${Math.round(p.y)} }`).join(',\n');
      const sLen = Array.isArray(m.surfacePoints) ? m.surfacePoints.length : 0;
      out.push(`\n// GORA: ${m.id} (${m.name || m.id})`);
      if (sLen > 0) out.push(`topPoints: [\n${fmt(m.surfacePoints)}\n],\nrestPolygonPoints: [\n${fmt(m.polygon.slice(sLen))}\n]`);
      else out.push(`polygon: [\n${fmt(m.polygon)}\n]`);
    }
    if (arenaKey === 'ARENA_1') {
      const vines = useAll ? vineChains : vineChains.filter(v => dirtyIds.has(v.id));
      for (const v of vines) out.push(`\n// LIANA: ${v.id}\n{ id: '${v.id}', start: { x: ${Math.round(v.x1)}, y: ${Math.round(v.y1)} }, end: { x: ${Math.round(v.x2)}, y: ${Math.round(v.y2)} }, sag: ${Math.round(v.sag)} }`);
      return out.join('\n');
    }
  }
  for (let i = 0; i < list.length; i++) {
    const p = list[i], key = p ? getPlatformKey(p, i) : '';
    if (!p || p.deletedByEditor || (p.isClosedPolygon && hasClosedPolygons) || (!useAll && !dirtyIds.has(key))) continue;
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
