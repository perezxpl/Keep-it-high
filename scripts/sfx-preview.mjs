// =============================================================================
// SCRIPTS/SFX-PREVIEW.MJS - GENERATOR STRONY ODSLUCHU A/B (tmp_sfx/preview.html)
// Wydzielony szablon HTML/CSS/JS dla scripts/sfx-studio.mjs.
// =============================================================================

import fs from 'node:fs';
import path from 'node:path';

function escapeHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function readAudioManifestFiles(manifestPath) {
  if (!fs.existsSync(manifestPath)) return {};
  try {
    const parsed = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
    return parsed.files || {};
  } catch {
    return {};
  }
}

function resolveCurrentAsset(recipe, ctx) {
  const candidates = [];
  if (recipe.existingFile) candidates.push(recipe.existingFile);

  const entry = ctx.manifestFiles[recipe.manifestKey];
  let isExplicitNull = false;
  if (entry === null) {
    isExplicitNull = true;
  } else if (typeof entry === 'string') {
    candidates.push(entry);
  } else if (Array.isArray(entry) && entry.length > 0) {
    candidates.push(String(entry[0]));
  } else if (entry && typeof entry === 'object') {
    if (Array.isArray(entry.src) && entry.src.length > 0) candidates.push(String(entry.src[0]));
    else if (typeof entry.src === 'string') candidates.push(entry.src);
  }

  candidates.push(recipe.targetFile);

  for (const rel of candidates) {
    const clean = rel.split('?')[0];
    const abs = path.join(ctx.audioAssetsDir, clean);
    if (fs.existsSync(abs)) {
      return {
        ...ctx.inspectFileInfo(abs, `../assets/audio/${clean}`, ctx.ffprobePath),
        fromManifestKey: entry !== undefined && entry !== null ? recipe.manifestKey : null,
        isSharedPlaceholder: clean !== recipe.targetFile
      };
    }
  }

  return { missing: true, isExplicitNull, name: isExplicitNull ? 'null w manifest.json' : 'brak pliku' };
}

function resolveReadyVariants(recipe, ctx) {
  const results = [];
  const primaryPath = path.join(ctx.readyDir, recipe.targetFile);
  if (fs.existsSync(primaryPath)) {
    results.push({
      label: 'READY',
      ...ctx.inspectFileInfo(primaryPath, `./ready/${recipe.targetFile}`, ctx.ffprobePath)
    });
  }

  if (fs.existsSync(ctx.readyDir)) {
    const ext = path.extname(recipe.targetFile);
    const base = recipe.targetFile.slice(0, -ext.length);
    const escapedBase = base.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const escapedExt = ext.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const re = new RegExp(`^${escapedBase}_v(\\d+)${escapedExt}$`);
    const extra = fs.readdirSync(ctx.readyDir)
      .map((name) => ({ name, match: re.exec(name) }))
      .filter((x) => x.match)
      .sort((a, b) => Number(a.match[1]) - Number(b.match[1]));
    for (const item of extra) {
      results.push({
        label: `v${item.match[1]}`,
        ...ctx.inspectFileInfo(path.join(ctx.readyDir, item.name), `./ready/${item.name}`, ctx.ffprobePath)
      });
    }
  }
  return results;
}

export function buildPreviewHtml(recipes, options) {
  const manifestFiles = readAudioManifestFiles(options.audioManifestPath);
  const ctx = {
    audioAssetsDir: options.audioAssetsDir,
    readyDir: options.readyDir,
    ffprobePath: options.ffprobePath,
    inspectFileInfo: options.inspectFileInfo,
    manifestFiles
  };

  const items = recipes.map((r) => ({
    id: r.id,
    wave: r.wave,
    category: r.category,
    targetFile: r.targetFile,
    type: r.type,
    profile: r.profile,
    loop: Boolean(r.loop || r.type === 'wav_loop'),
    durationSeconds: r.durationSeconds,
    promptInfluence: r.promptInfluence,
    credits1x: options.estimateCredits(r.durationSeconds, 1),
    prompt: r.prompt,
    current: resolveCurrentAsset(r, ctx),
    readyList: resolveReadyVariants(r, ctx)
  }));

  const waveCounts = { all: items.length, missing: 0, replacements: 0 };
  for (const item of items) {
    waveCounts[item.wave] = (waveCounts[item.wave] || 0) + 1;
  }
  const extraWaves = Object.keys(waveCounts).filter((w) => w !== 'all' && w !== 'missing' && w !== 'replacements').sort();
  const waveTabs = ['all', 'missing', 'replacements', ...extraWaves];

  const totalCredits = items.reduce((s, x) => s + x.credits1x, 0);
  const missingCredits = items.filter((x) => x.wave === 'missing').reduce((s, x) => s + x.credits1x, 0);
  const replCredits = items.filter((x) => x.wave === 'replacements').reduce((s, x) => s + x.credits1x, 0);
  const safeJson = JSON.stringify(items).replace(/</g, '\\u003c');
  const generatedAt = new Date().toISOString().replace('T', ' ').slice(0, 19);
  const initialWave = options.initialWave && waveTabs.includes(options.initialWave) ? options.initialWave : 'all';

  const waveButtonsHtml = waveTabs.map((w) => {
    const label = w === 'all' ? 'ALL' : w.toUpperCase();
    const active = w === initialWave ? ' active' : '';
    return `<button class="pill wave-pill${active}" data-wave="${escapeHtml(w)}">${escapeHtml(label)} (${waveCounts[w] || 0})</button>`;
  }).join('');

  return `<!DOCTYPE html>
<html lang="pl">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>MAD OPS SFX Studio - Odsluch A/B</title>
<style>
  :root {
    --bg: #0c1015;
    --panel: #131a22;
    --panel-alt: #18212b;
    --line: #273444;
    --text: #dce6f2;
    --muted: #7f92a8;
    --accent: #f59e0b;
    --ok: #22c55e;
    --bad: #ef4444;
    --wave: #38bdf8;
    --mono: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
  }
  * { box-sizing: border-box; }
  body {
    margin: 0;
    padding: 20px 20px 132px;
    background: var(--bg);
    color: var(--text);
    font-family: system-ui, -apple-system, Segoe UI, sans-serif;
    font-size: 13px;
  }
  header {
    display: flex;
    flex-direction: column;
    gap: 10px;
    padding-bottom: 14px;
    border-bottom: 1px solid var(--line);
    margin-bottom: 16px;
  }
  .head-top {
    display: flex;
    flex-wrap: wrap;
    justify-content: space-between;
    align-items: flex-end;
    gap: 12px;
  }
  h1 { margin: 0; font-size: 18px; letter-spacing: 0.08em; text-transform: uppercase; }
  .sub { color: var(--muted); font-family: var(--mono); font-size: 11px; margin-top: 4px; }
  .bar-row { display: flex; flex-wrap: wrap; justify-content: space-between; gap: 10px; }
  .filters { display: flex; flex-wrap: wrap; gap: 6px; }
  .pill {
    background: var(--panel);
    color: var(--text);
    border: 1px solid var(--line);
    padding: 5px 10px;
    font-size: 11px;
    font-family: var(--mono);
    text-transform: uppercase;
    cursor: pointer;
  }
  .pill.active { border-color: var(--accent); color: var(--accent); background: #1e241c; }
  .pill.wave-pill.active { border-color: var(--wave); color: var(--wave); background: #102433; }
  .grid { display: flex; flex-direction: column; gap: 10px; }
  .card {
    background: var(--panel);
    border: 1px solid var(--line);
    padding: 12px;
    display: grid;
    grid-template-columns: minmax(220px, 1.15fr) minmax(240px, 1fr) minmax(240px, 1fr) 150px;
    gap: 12px;
    align-items: start;
  }
  .card.approved { border-left: 3px solid var(--ok); }
  .card.rejected { border-left: 3px solid var(--bad); }
  .id-row { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; }
  .id { font-family: var(--mono); font-size: 13px; font-weight: 700; color: #fff; }
  .badge {
    font-family: var(--mono);
    font-size: 10px;
    text-transform: uppercase;
    padding: 2px 6px;
    border: 1px solid var(--line);
    color: var(--wave);
    background: #0f1d2a;
  }
  .badge.missing { color: var(--accent); background: #221c10; }
  .meta { font-family: var(--mono); font-size: 11px; color: var(--muted); margin-top: 4px; }
  .prompt { margin-top: 6px; font-size: 11px; color: #a8b9cc; line-height: 1.35; }
  .slot {
    background: var(--panel-alt);
    border: 1px solid var(--line);
    padding: 8px;
  }
  .slot-title {
    font-family: var(--mono);
    font-size: 10px;
    letter-spacing: 0.08em;
    color: var(--muted);
    margin-bottom: 6px;
    text-transform: uppercase;
  }
  .file-info { font-family: var(--mono); font-size: 11px; margin-bottom: 5px; color: var(--text); }
  .tag-warn { color: var(--accent); }
  .empty { font-family: var(--mono); font-size: 11px; color: var(--muted); padding: 8px 0; }
  audio { width: 100%; height: 32px; display: block; margin-top: 4px; }
  .loop-row { margin-top: 6px; display: flex; align-items: center; gap: 6px; }
  .loop-btn {
    border: 1px solid var(--line);
    background: #101720;
    color: var(--muted);
    padding: 3px 8px;
    font-family: var(--mono);
    font-size: 10px;
    text-transform: uppercase;
    cursor: pointer;
  }
  .loop-btn.active { border-color: var(--wave); color: var(--wave); background: #102433; }
  .actions { display: flex; flex-direction: column; gap: 6px; }
  .btn {
    border: 1px solid var(--line);
    background: var(--panel-alt);
    color: var(--text);
    padding: 6px 8px;
    font-family: var(--mono);
    font-size: 11px;
    text-transform: uppercase;
    cursor: pointer;
    text-align: center;
  }
  .btn.ok.active { background: #143322; border-color: var(--ok); color: var(--ok); }
  .btn.bad.active { background: #3b171b; border-color: var(--bad); color: var(--bad); }
  .cmd-bar {
    position: fixed;
    left: 0;
    right: 0;
    bottom: 0;
    background: #0a0e13;
    border-top: 1px solid var(--line);
    padding: 10px 20px;
    display: flex;
    flex-wrap: wrap;
    gap: 10px;
    align-items: center;
  }
  .stats { font-family: var(--mono); font-size: 11px; color: var(--muted); min-width: 260px; }
  .cmd-box {
    flex: 1;
    min-width: 260px;
    background: #131a22;
    border: 1px solid var(--line);
    color: var(--accent);
    padding: 7px 10px;
    font-family: var(--mono);
    font-size: 11px;
  }
  .copy-btn {
    background: var(--accent);
    color: #111;
    border: none;
    padding: 8px 14px;
    font-family: var(--mono);
    font-size: 11px;
    font-weight: 700;
    text-transform: uppercase;
    cursor: pointer;
  }
  @media (max-width: 980px) {
    .card { grid-template-columns: 1fr; }
  }
</style>
</head>
<body>
<header>
  <div class="head-top">
    <div>
      <h1>MAD OPS SFX Studio // A/B Preview</h1>
      <div class="sub">Pozycji: ${items.length} (missing: ${missingCredits} kr. | replacements: ${replCredits} kr. | razem 1x: ${totalCredits} kr.) | ${escapeHtml(generatedAt)} UTC</div>
    </div>
  </div>
  <div class="bar-row">
    <div class="filters" id="waveFilters">${waveButtonsHtml}</div>
    <div class="filters" id="filters">
      <button class="pill active" data-filter="all">Wszystkie</button>
      <button class="pill" data-filter="ready">Gotowe</button>
      <button class="pill" data-filter="rejected">Odrzucone</button>
      <button class="pill" data-filter="missing">Brak nowego</button>
    </div>
  </div>
</header>
<main class="grid" id="list"></main>
<div class="cmd-bar">
  <div class="stats" id="stats"></div>
  <input class="cmd-box" id="cmd" readonly value="">
  <button class="copy-btn" id="copyBtn">Kopiuj komende</button>
</div>
<script>
const ITEMS = ${safeJson};
const STORAGE_KEY = 'madops_sfx_review_v2';
let waveFilter = ${JSON.stringify(initialWave)};
let filter = 'all';
let state = {};
try { state = JSON.parse(localStorage.getItem(STORAGE_KEY) || '{}') || {}; } catch { state = {}; }

function saveState() {
  try { localStorage.setItem(STORAGE_KEY, JSON.stringify(state)); } catch {}
}

function fmtDur(sec) {
  return (typeof sec === 'number' && isFinite(sec)) ? sec.toFixed(2) + 's' : '--';
}

function esc(s) {
  return String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;' }[c]));
}

function updateSummary() {
  const scoped = waveFilter === 'all' ? ITEMS : ITEMS.filter((x) => x.wave === waveFilter);
  const rejected = ITEMS.filter((x) => state[x.id] === 'rejected');
  const approved = scoped.filter((x) => state[x.id] === 'approved');
  const ready = scoped.filter((x) => x.readyList.length > 0);
  const regenCredits = rejected.reduce((s, x) => s + x.credits1x, 0);
  document.getElementById('stats').textContent =
    'FALA: ' + waveFilter.toUpperCase() + ' | OK: ' + approved.length + ' | ODRZ(ALL): ' + rejected.length + ' | READY: ' + ready.length + '/' + scoped.length + ' | RE-GEN: ' + regenCredits + ' kr.';
  const cmdEl = document.getElementById('cmd');
  if (rejected.length > 0) {
    cmdEl.value = 'node scripts/sfx-studio.mjs --generate --force --only ' + rejected.map((x) => x.id).join(',');
  } else if (waveFilter !== 'all') {
    cmdEl.value = 'node scripts/sfx-studio.mjs --generate --wave ' + waveFilter;
  } else {
    cmdEl.value = 'node scripts/sfx-studio.mjs --generate --only <id1,id2>';
  }
}

function renderAudioBlock(url, isWavLoop) {
  const loopAttr = isWavLoop ? ' loop' : '';
  const loopBtn = isWavLoop
    ? '<div class="loop-row"><button type="button" class="loop-btn active" data-loop-toggle="1">Petla: WL</button><button type="button" class="loop-btn" data-loop-play="1">Odtworz / Stop</button></div>'
    : '';
  return '<audio controls preload="none"' + loopAttr + ' src="' + esc(url) + '"></audio>' + loopBtn;
}

function renderSlotCurrent(item) {
  const cur = item.current;
  if (!cur || cur.missing) {
    return '<div class="empty">BRAK (' + esc(cur ? cur.name : 'cichy hook') + ')</div>';
  }
  const warn = cur.isSharedPlaceholder ? ' <span class="tag-warn">[placeholder]</span>' : '';
  return '<div class="file-info">' + esc(cur.name) + warn + ' | ' + cur.sizeKb + ' KB | <span class="dur">' + fmtDur(cur.durationSec) + '</span></div>' +
    renderAudioBlock(cur.url, item.type === 'wav_loop');
}

function renderSlotReady(item) {
  if (!item.readyList.length) {
    return '<div class="empty">NIE WYGENEROWANO</div>';
  }
  return item.readyList.map((r) =>
    '<div class="file-info">[' + esc(r.label) + '] ' + esc(r.name) + ' | ' + r.sizeKb + ' KB | <span class="dur">' + fmtDur(r.durationSec) + '</span></div>' +
    renderAudioBlock(r.url, item.type === 'wav_loop')
  ).join('');
}

function render() {
  const list = document.getElementById('list');
  const visible = ITEMS.filter((item) => {
    if (waveFilter !== 'all' && item.wave !== waveFilter) return false;
    const st = state[item.id] || 'pending';
    if (filter === 'ready') return item.readyList.length > 0;
    if (filter === 'rejected') return st === 'rejected';
    if (filter === 'missing') return item.readyList.length === 0;
    return true;
  });

  if (!visible.length) {
    list.innerHTML = '<div class="empty">Brak pozycji pasujacych do filtra.</div>';
    updateSummary();
    return;
  }

  list.innerHTML = visible.map((item) => {
    const st = state[item.id] || 'pending';
    const cls = st === 'approved' ? ' approved' : (st === 'rejected' ? ' rejected' : '');
    const badgeCls = item.wave === 'missing' ? 'badge missing' : 'badge';
    return '<section class="card' + cls + '" data-id="' + esc(item.id) + '">' +
      '<div>' +
        '<div class="id-row"><span class="id">' + esc(item.id) + '</span><span class="' + badgeCls + '">' + esc(item.wave) + '</span></div>' +
        '<div class="meta">' + esc(item.category) + ' | ' + esc(item.type === 'wav_loop' ? 'wav_loop' : 'mp3:' + item.profile) + ' | ' + item.durationSeconds.toFixed(1) + 's | ' + item.credits1x + ' kr.</div>' +
        '<div class="prompt">' + esc(item.prompt) + '</div>' +
      '</div>' +
      '<div class="slot"><div class="slot-title">OBECNY (assets/audio/)</div>' + renderSlotCurrent(item) + '</div>' +
      '<div class="slot"><div class="slot-title">NOWY (tmp_sfx/ready/)</div>' + renderSlotReady(item) + '</div>' +
      '<div class="actions">' +
        '<button class="btn ok' + (st === 'approved' ? ' active' : '') + '" data-act="approved">Zatwierdz</button>' +
        '<button class="btn bad' + (st === 'rejected' ? ' active' : '') + '" data-act="rejected">Odrzuc</button>' +
        '<button class="btn" data-act="pending">Reset</button>' +
      '</div>' +
    '</section>';
  }).join('');

  list.querySelectorAll('audio').forEach((el) => {
    el.addEventListener('loadedmetadata', () => {
      const prev = el.previousElementSibling;
      const span = prev ? prev.querySelector('.dur') : null;
      if (span && isFinite(el.duration)) span.textContent = el.duration.toFixed(2) + 's';
    });
  });

  updateSummary();
}

document.getElementById('list').addEventListener('click', (ev) => {
  const loopToggle = ev.target.closest('button[data-loop-toggle]');
  if (loopToggle) {
    const slot = loopToggle.closest('.slot');
    const audio = slot ? slot.querySelector('audio') : null;
    if (audio) {
      audio.loop = !audio.loop;
      loopToggle.classList.toggle('active', audio.loop);
      loopToggle.textContent = audio.loop ? 'Petla: WL' : 'Petla: WYL';
    }
    return;
  }
  const loopPlay = ev.target.closest('button[data-loop-play]');
  if (loopPlay) {
    const slot = loopPlay.closest('.slot');
    const audio = slot ? slot.querySelector('audio') : null;
    if (audio) {
      if (audio.paused) audio.play().catch(() => {});
      else { audio.pause(); audio.currentTime = 0; }
    }
    return;
  }
  const btn = ev.target.closest('button[data-act]');
  if (!btn) return;
  const card = btn.closest('.card');
  if (!card) return;
  const id = card.getAttribute('data-id');
  const act = btn.getAttribute('data-act');
  if (act === 'pending') delete state[id];
  else state[id] = act;
  saveState();
  render();
});

document.getElementById('waveFilters').addEventListener('click', (ev) => {
  const pill = ev.target.closest('button[data-wave]');
  if (!pill) return;
  waveFilter = pill.getAttribute('data-wave');
  document.querySelectorAll('#waveFilters .pill').forEach((p) => p.classList.toggle('active', p === pill));
  render();
});

document.getElementById('filters').addEventListener('click', (ev) => {
  const pill = ev.target.closest('button[data-filter]');
  if (!pill) return;
  filter = pill.getAttribute('data-filter');
  document.querySelectorAll('#filters .pill').forEach((p) => p.classList.toggle('active', p === pill));
  render();
});

document.getElementById('copyBtn').addEventListener('click', () => {
  const cmdEl = document.getElementById('cmd');
  const copyBtn = document.getElementById('copyBtn');
  const done = () => {
    copyBtn.textContent = 'Skopiowano';
    setTimeout(() => { copyBtn.textContent = 'Kopiuj komende'; }, 1200);
  };
  if (navigator.clipboard && navigator.clipboard.writeText) {
    navigator.clipboard.writeText(cmdEl.value).then(done).catch(() => {
      cmdEl.select();
      document.execCommand('copy');
      done();
    });
  } else {
    cmdEl.select();
    document.execCommand('copy');
    done();
  }
});

render();
</script>
</body>
</html>
`;
}
