// =========================================================================
// ARENAS/ARENA2/PROPEDITORLIST.JS - LISTA NAZW RUR I MODAL NAZEWNICTWA (DEV)
// Wydzielony panel listy nazwanych elementow oraz inline rename pod dotyk.
// ZERO EMOJIS.
// =========================================================================

import { getKitbashSpriteDef } from './kitbashCatalog.js';

const LAYER_SHORT = { plan2: 'P2', plan1: 'P1', foreground: 'FG' };
const LAYER_COLORS = { plan2: '#94a3b8', plan1: '#f59e0b', foreground: '#38bdf8' };
const FILTER_TABS = [
  { key: 'all', label: 'WSZYSTKIE' },
  { key: 'plan2', label: 'P2' },
  { key: 'plan1', label: 'P1' },
  { key: 'foreground', label: 'FG' }
];

let _renameModalEl = null;
let _exportModalEl = null;
let _exportTextareaEl = null;

function stopEvt(e) {
  if (e && typeof e.stopPropagation === 'function') e.stopPropagation();
}

export function isPropExportModalOpen() {
  return !!(_exportModalEl && _exportModalEl.style && _exportModalEl.style.display === 'flex');
}

export function closePropExportModal() {
  if (_exportModalEl && _exportModalEl.style) {
    _exportModalEl.style.display = 'none';
  }
}

export function openPropExportModal(code, onCopy) {
  if (typeof document === 'undefined' || !document.body || typeof document.body.appendChild !== 'function') return;
  if (!_exportModalEl) {
    _exportModalEl = document.createElement('div');
    _exportModalEl.id = 'a2-prop-export-modal';
    _exportModalEl.style.cssText =
      'position:fixed;inset:0;z-index:10090;background:rgba(2,6,23,0.88);' +
      'display:none;align-items:center;justify-content:center;padding:12px;';
    _exportModalEl.addEventListener('pointerdown', stopEvt);
    _exportModalEl.addEventListener('touchstart', stopEvt, { passive: true });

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

    const mkExpBtn = (id, label, onClick, extraCss = '') => {
      const b = document.createElement('button');
      b.type = 'button';
      b.id = id;
      b.textContent = label;
      b.style.cssText =
        'padding:7px 10px;min-height:34px;border-radius:6px;border:1px solid #475569;' +
        'background:#1e293b;color:#f8fafc;font-family:monospace;font-size:11px;font-weight:700;' +
        'cursor:pointer;touch-action:manipulation;white-space:nowrap;' + extraCss;
      b.addEventListener('pointerdown', stopEvt);
      b.addEventListener('touchstart', stopEvt, { passive: true });
      b.addEventListener('click', (e) => { stopEvt(e); e.preventDefault(); onClick(); });
      return b;
    };

    const bar = document.createElement('div');
    bar.style.cssText = 'display:flex;gap:8px;flex-wrap:wrap;justify-content:flex-end;';
    bar.appendChild(mkExpBtn('a2-exp-select', 'ZAZNACZ', () => {
      _exportTextareaEl.focus();
      _exportTextareaEl.select();
    }));
    bar.appendChild(mkExpBtn('a2-exp-copy', 'KOPIUJ', () => {
      if (typeof _exportModalEl._onCopy === 'function') _exportModalEl._onCopy(_exportTextareaEl.value);
    }, 'background:#0284c7;border-color:#38bdf8;'));
    bar.appendChild(mkExpBtn('a2-exp-close', 'ZAMKNIJ', () => {
      closePropExportModal();
    }, 'background:#334155;'));

    box.appendChild(hdr);
    box.appendChild(_exportTextareaEl);
    box.appendChild(bar);
    _exportModalEl.appendChild(box);
    document.body.appendChild(_exportModalEl);
  }

  _exportModalEl._onCopy = onCopy;
  _exportTextareaEl.value = code;
  _exportModalEl.style.display = 'flex';
  _exportTextareaEl.focus();
  _exportTextareaEl.select();
  if (typeof onCopy === 'function') onCopy(code);
}

export function closeRenamePropModal() {
  if (_renameModalEl && _renameModalEl.style) {
    _renameModalEl.style.display = 'none';
  }
}

export function openRenamePropModal(item, onCommitName) {
  if (!item || typeof document === 'undefined' || !document.body || typeof document.body.appendChild !== 'function') {
    return false;
  }

  closeRenamePropModal();

  const modal = document.createElement('div');
  modal.id = 'a2-prop-rename-modal';
  modal.style.cssText =
    'position:fixed;inset:0;z-index:10065;background:rgba(2,6,23,0.82);' +
    'display:flex;align-items:center;justify-content:center;padding:12px;box-sizing:border-box;';
  modal.addEventListener('pointerdown', stopEvt);
  modal.addEventListener('touchstart', stopEvt, { passive: true });

  const card = document.createElement('div');
  card.style.cssText =
    'width:min(420px,94vw);background:#0f172a;border:1px solid #38bdf8;border-radius:10px;' +
    'padding:14px;display:flex;flex-direction:column;gap:10px;color:#e2e8f0;font-family:monospace;';

  const title = document.createElement('div');
  title.textContent = 'NAZWA ELEMENTU';
  title.style.cssText = 'font-size:13px;font-weight:700;color:#38bdf8;letter-spacing:0.5px;';

  const def = getKitbashSpriteDef(item.sprite);
  const sub = document.createElement('div');
  sub.textContent = `${item.id} | ${def ? def.label : item.sprite} | ${LAYER_SHORT[item.layer] || 'P1'}`;
  sub.style.cssText = 'font-size:11px;color:#94a3b8;';

  const input = document.createElement('input');
  input.id = 'a2-rename-input';
  input.type = 'text';
  input.maxLength = 48;
  input.value = item.name || (def ? def.label : item.sprite) || '';
  input.placeholder = 'Np. P1 Rura glowna lewa';
  input.style.cssText =
    'width:100%;padding:9px 10px;border-radius:6px;border:1px solid #475569;' +
    'background:#020617;color:#f8fafc;font-family:monospace;font-size:13px;box-sizing:border-box;';

  const btnRow = document.createElement('div');
  btnRow.style.cssText = 'display:flex;gap:8px;justify-content:flex-end;';

  const mkActionBtn = (id, text, bg, border, onClick) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.id = id;
    b.textContent = text;
    b.style.cssText =
      `padding:8px 14px;border-radius:6px;border:1px solid ${border};` +
      `background:${bg};color:#f8fafc;font-family:monospace;font-size:12px;font-weight:700;cursor:pointer;`;
    b.addEventListener('click', (e) => {
      stopEvt(e);
      onClick();
    });
    return b;
  };

  const cleanup = () => {
    if (modal.parentNode) modal.parentNode.removeChild(modal);
    if (_renameModalEl === modal) _renameModalEl = null;
  };

  const commit = () => {
    const nextName = String(input.value || '').trim().slice(0, 48);
    cleanup();
    if (typeof onCommitName === 'function') onCommitName(nextName);
  };

  input.addEventListener('keydown', (e) => {
    stopEvt(e);
    if (e.key === 'Enter') {
      e.preventDefault();
      commit();
    } else if (e.key === 'Escape') {
      e.preventDefault();
      cleanup();
    }
  });

  btnRow.appendChild(mkActionBtn('a2-rename-cancel', 'ANULUJ', '#334155', '#64748b', cleanup));
  btnRow.appendChild(mkActionBtn('a2-rename-save', 'ZAPISZ', '#15803d', '#4ade80', commit));

  card.appendChild(title);
  card.appendChild(sub);
  card.appendChild(input);
  card.appendChild(btnRow);
  modal.appendChild(card);
  document.body.appendChild(modal);
  _renameModalEl = modal;

  if (typeof input.focus === 'function') input.focus();
  if (typeof input.select === 'function') input.select();
  return true;
}

export function renderPropListDrawer(drawerEl, props, selectedId, filterState, callbacks) {
  if (!drawerEl || typeof document === 'undefined') return;

  const list = Array.isArray(props) ? props : [];
  const layerFilter = (filterState && filterState.layer) ? filterState.layer : 'all';
  const query = (filterState && filterState.query) ? String(filterState.query).trim().toLowerCase() : '';

  const filtered = [];
  for (let i = 0; i < list.length; i++) {
    const it = list[i];
    if (!it) continue;
    if (layerFilter !== 'all' && it.layer !== layerFilter) continue;
    if (query) {
      const hay = `${it.name || ''} ${it.sprite || ''} ${it.id || ''}`.toLowerCase();
      if (!hay.includes(query)) continue;
    }
    filtered.push(it);
  }

  drawerEl._listState = { layerFilter, callbacks };

  if (!drawerEl._listHeaderBuilt) {
    drawerEl.innerHTML = '';
    drawerEl._listHeaderBuilt = true;

    const head = document.createElement('div');
    head.style.cssText = 'display:flex;gap:5px;align-items:center;justify-content:space-between;flex-wrap:wrap;margin-bottom:6px;';

    const tabsWrap = document.createElement('div');
    tabsWrap.style.cssText = 'display:flex;gap:4px;align-items:center;flex-wrap:wrap;';
    drawerEl._tabBtns = {};

    for (let i = 0; i < FILTER_TABS.length; i++) {
      const t = FILTER_TABS[i];
      const tb = document.createElement('button');
      tb.type = 'button';
      tb.textContent = t.label;
      tb.addEventListener('click', (e) => {
        stopEvt(e);
        const st = drawerEl._listState;
        if (st && st.callbacks && st.callbacks.onChangeFilter) {
          st.callbacks.onChangeFilter(t.key, drawerEl._searchInput ? drawerEl._searchInput.value : '');
        }
      });
      drawerEl._tabBtns[t.key] = tb;
      tabsWrap.appendChild(tb);
    }

    const countLbl = document.createElement('span');
    countLbl.style.cssText = 'font-family:monospace;font-size:10px;font-weight:700;color:#94a3b8;margin-left:4px;';
    drawerEl._countLbl = countLbl;
    tabsWrap.appendChild(countLbl);

    const search = document.createElement('input');
    search.id = 'a2-list-search';
    search.type = 'text';
    search.placeholder = 'Szukaj nazwy...';
    search.style.cssText =
      'padding:5px 8px;border-radius:5px;border:1px solid #334155;background:#020617;' +
      'color:#f8fafc;font-family:monospace;font-size:11px;width:130px;flex:1;min-width:100px;max-width:180px;';
    search.addEventListener('input', (e) => {
      stopEvt(e);
      const st = drawerEl._listState;
      if (st && st.callbacks && st.callbacks.onChangeFilter) {
        st.callbacks.onChangeFilter(st.layerFilter, search.value);
      }
    });
    search.addEventListener('keydown', stopEvt);
    drawerEl._searchInput = search;

    const closeBtn = document.createElement('button');
    closeBtn.type = 'button';
    closeBtn.textContent = 'ZAMKNIJ';
    closeBtn.style.cssText =
      'padding:5px 9px;border-radius:5px;border:1px solid #f87171;background:#7f1d1d;' +
      'color:#f8fafc;font-family:monospace;font-size:10px;font-weight:700;cursor:pointer;';
    closeBtn.addEventListener('click', (e) => {
      stopEvt(e);
      const st = drawerEl._listState;
      if (st && st.callbacks && st.callbacks.onClose) st.callbacks.onClose();
    });

    const rowsWrap = document.createElement('div');
    rowsWrap.style.cssText =
      'display:flex;flex-direction:column;gap:4px;max-height:36vh;overflow-y:auto;touch-action:pan-y;padding-right:2px;';
    drawerEl._rowsWrap = rowsWrap;

    head.appendChild(tabsWrap);
    head.appendChild(search);
    head.appendChild(closeBtn);
    drawerEl.appendChild(head);
    drawerEl.appendChild(rowsWrap);
  }

  for (let i = 0; i < FILTER_TABS.length; i++) {
    const t = FILTER_TABS[i];
    const tb = drawerEl._tabBtns[t.key];
    const active = layerFilter === t.key;
    tb.style.cssText =
      `padding:5px 8px;border-radius:5px;font-family:monospace;font-size:10px;font-weight:700;cursor:pointer;` +
      `border:1px solid ${active ? '#38bdf8' : '#334155'};` +
      `background:${active ? '#0284c7' : '#0f172a'};color:#f8fafc;`;
  }
  if (drawerEl._countLbl) drawerEl._countLbl.textContent = `RURY: ${filtered.length}/${list.length}`;
  if (drawerEl._searchInput && drawerEl._searchInput.value !== ((filterState && filterState.query) || '')) {
    drawerEl._searchInput.value = (filterState && filterState.query) || '';
  }

  const rowsWrap = drawerEl._rowsWrap;
  rowsWrap.innerHTML = '';

  for (let i = 0; i < filtered.length; i++) {
    const it = filtered[i];
    const isSel = it.id === selectedId;
    const def = getKitbashSpriteDef(it.sprite);
    const displayName = it.name || (def ? def.label : it.sprite) || it.id;

    const row = document.createElement('div');
    row.style.cssText =
      `display:flex;align-items:center;justify-content:space-between;gap:6px;padding:6px 8px;border-radius:6px;cursor:pointer;` +
      `border:1px solid ${isSel ? '#38bdf8' : '#1e293b'};` +
      `background:${isSel ? '#0c4a6e' : '#0f172a'};font-family:monospace;font-size:11px;color:#e2e8f0;`;
    row.addEventListener('click', (e) => {
      stopEvt(e);
      if (callbacks && callbacks.onSelectProp) callbacks.onSelectProp(it);
    });

    const left = document.createElement('div');
    left.style.cssText = 'display:flex;align-items:center;gap:6px;min-width:0;flex:1;';

    const badge = document.createElement('span');
    badge.textContent = LAYER_SHORT[it.layer] || 'P1';
    badge.style.cssText =
      `padding:2px 5px;border-radius:4px;font-size:9px;font-weight:700;background:#020617;` +
      `border:1px solid ${LAYER_COLORS[it.layer] || '#64748b'};color:${LAYER_COLORS[it.layer] || '#e2e8f0'};flex-shrink:0;`;

    const nameEl = document.createElement('span');
    nameEl.textContent = displayName;
    nameEl.style.cssText = 'font-weight:700;color:#f8fafc;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;';

    const metaEl = document.createElement('span');
    metaEl.textContent = `(${it.sprite} ${it.x},${it.y})`;
    metaEl.style.cssText = 'font-size:10px;color:#94a3b8;flex-shrink:0;';

    left.appendChild(badge);
    left.appendChild(nameEl);
    left.appendChild(metaEl);

    const renameBtn = document.createElement('button');
    renameBtn.type = 'button';
    renameBtn.textContent = 'NAZWA';
    renameBtn.style.cssText =
      'padding:4px 7px;border-radius:4px;border:1px solid #475569;background:#1e293b;' +
      'color:#e2e8f0;font-family:monospace;font-size:10px;font-weight:700;cursor:pointer;flex-shrink:0;';
    renameBtn.addEventListener('click', (e) => {
      stopEvt(e);
      if (callbacks && callbacks.onRenameProp) callbacks.onRenameProp(it);
    });

    row.appendChild(left);
    row.appendChild(renameBtn);
    rowsWrap.appendChild(row);
  }
}
