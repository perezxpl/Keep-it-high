// =============================================================================
// JS/UI/CROSSHAIRCREATORTAB.JS
// Dynamicznie wstrzykiwana zakladka CELOWNIK w Kreatorze Postaci (0 HTML w index.html).
// Podglad Canvas 50/50 (#141920 | #D9A45B) uzywa tej samej funkcji renderCrosshairGraphic co mecz.
// =============================================================================

import { playUiClick, playUiHover } from '../audio/index.js';
import {
  CROSSHAIR_SHAPES,
  CROSSHAIR_COLORS,
  CROSSHAIR_SIZE_MIN,
  CROSSHAIR_SIZE_MAX,
  CROSSHAIR_SIZE_STEP,
  CROSSHAIR_THICKNESS_MIN,
  CROSSHAIR_THICKNESS_MAX,
  CROSSHAIR_THICKNESS_STEP,
  getCrosshairSettings,
  saveCrosshairSettings,
  resetCrosshairSettings,
  renderCrosshairGraphic
} from '../game/crosshair.js';

const PREVIEW_DARK_BG = '#141920';
const PREVIEW_LIGHT_BG = '#D9A45B';
const PREVIEW_BASE_SPREAD = 5.5;
const PREVIEW_BURST_SHOTS = 4;
const PREVIEW_BURST_INTERVAL_MS = 105;

const _previewState = {
  initialized: false,
  rafId: null,
  lastTickMs: 0,
  burstRemaining: 0,
  burstNextShotMs: 0,
  spreadPx: PREVIEW_BASE_SPREAD,
  bloomPx: 0,
  hitFlash: 0,
  cssW: 0,
  cssH: 0,
  dpr: 0
};

function isTabActive() {
  if (typeof document === 'undefined') return false;
  const pane = document.getElementById('creator-tab-crosshair');
  return !!(pane && pane.classList.contains('active') && pane.style.display !== 'none');
}

function formatThickness(val) {
  const num = Number(val);
  return `${Number.isFinite(num) ? num.toFixed(1) : '2.0'} px`;
}

function drawCrosshairPreviewCanvas() {
  if (typeof document === 'undefined') return;
  const canvas = document.getElementById('creator-crosshair-preview-canvas');
  if (!canvas || canvas.isConnected === false) return;

  const rect = canvas.getBoundingClientRect ? canvas.getBoundingClientRect() : null;
  const cssW = Math.max(180, Math.round((rect && rect.width) || canvas.clientWidth || 260));
  const cssH = Math.max(72, Math.round((rect && rect.height) || canvas.clientHeight || 96));
  const dpr = Math.max(1, Math.min(2, (typeof window !== 'undefined' && window.devicePixelRatio) || 1));

  if (_previewState.cssW !== cssW || _previewState.cssH !== cssH || _previewState.dpr !== dpr) {
    _previewState.cssW = cssW;
    _previewState.cssH = cssH;
    _previewState.dpr = dpr;
    canvas.width = Math.round(cssW * dpr);
    canvas.height = Math.round(cssH * dpr);
  }

  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  if (typeof ctx.setTransform === 'function') {
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  const halfW = cssW * 0.5;
  const midY = cssH * 0.5;

  // Lewa polowa: ciemne tlo tunelu (#141920)
  ctx.fillStyle = PREVIEW_DARK_BG;
  ctx.fillRect(0, 0, halfW, cssH);

  // Prawa polowa: jasny blysk / beton (#D9A45B)
  ctx.fillStyle = PREVIEW_LIGHT_BG;
  ctx.fillRect(halfW, 0, cssW - halfW, cssH);

  // Subtelna linia podzialu
  ctx.fillStyle = 'rgba(255, 255, 255, 0.22)';
  ctx.fillRect(Math.floor(halfW), 0, 1, cssH);

  // Etykiety referencyjne
  ctx.font = '700 9px Orbitron, monospace';
  ctx.textBaseline = 'top';
  ctx.textAlign = 'left';
  ctx.fillStyle = 'rgba(226, 232, 240, 0.55)';
  ctx.fillText('TUNEL', 8, 6);
  ctx.textAlign = 'right';
  ctx.fillStyle = 'rgba(15, 23, 42, 0.65)';
  ctx.fillText('BŁYSK', cssW - 8, 6);

  // Ten sam renderer co w meczu (100% zgodnosci 1:1)
  const settings = getCrosshairSettings();
  const renderSpread = settings.dynamicSpread ? _previewState.spreadPx : 0;
  renderCrosshairGraphic(ctx, halfW, midY, settings, renderSpread, _previewState.hitFlash, null);
}

function tickCrosshairPreview(nowMs) {
  if (!_previewState.rafId) return;
  if (!isTabActive()) {
    stopCrosshairPreview();
    return;
  }

  const prevMs = _previewState.lastTickMs || nowMs;
  const dtMs = Math.max(0, Math.min(80, nowMs - prevMs));
  _previewState.lastTickMs = nowMs;
  const dtFrames = dtMs > 0 ? (dtMs / (1000 / 60)) : 1;

  if (_previewState.burstRemaining > 0 && nowMs >= _previewState.burstNextShotMs) {
    _previewState.burstRemaining -= 1;
    _previewState.burstNextShotMs = nowMs + PREVIEW_BURST_INTERVAL_MS;
    _previewState.bloomPx = Math.min(18.0, _previewState.bloomPx + 7.2);
    _previewState.hitFlash = _previewState.burstRemaining === 1 ? 0.85 : 0;
  }

  _previewState.bloomPx *= Math.pow(0.84, dtFrames);
  if (_previewState.bloomPx < 0.04) _previewState.bloomPx = 0;

  if (_previewState.hitFlash > 0) {
    _previewState.hitFlash = Math.max(0, _previewState.hitFlash - 0.09 * dtFrames);
  }

  const targetSpread = PREVIEW_BASE_SPREAD + _previewState.bloomPx;
  const rate = targetSpread > _previewState.spreadPx ? 0.52 : 0.20;
  const alpha = 1.0 - Math.pow(1.0 - rate, dtFrames);
  _previewState.spreadPx += (targetSpread - _previewState.spreadPx) * alpha;

  const isSettled = (
    _previewState.burstRemaining === 0 &&
    _previewState.bloomPx === 0 &&
    _previewState.hitFlash === 0 &&
    Math.abs(_previewState.spreadPx - PREVIEW_BASE_SPREAD) < 0.05
  );

  if (isSettled) {
    _previewState.spreadPx = PREVIEW_BASE_SPREAD;
    drawCrosshairPreviewCanvas();
    stopCrosshairPreview();
    return;
  }

  drawCrosshairPreviewCanvas();
  if (typeof requestAnimationFrame === 'function') {
    _previewState.rafId = requestAnimationFrame(tickCrosshairPreview);
  }
}

export function triggerCrosshairPreviewBurst() {
  if (!isTabActive()) return;
  const nowMs = (typeof performance !== 'undefined' && typeof performance.now === 'function')
    ? performance.now()
    : Date.now();
  _previewState.burstRemaining = PREVIEW_BURST_SHOTS;
  _previewState.burstNextShotMs = nowMs;
  _previewState.lastTickMs = nowMs;
  if (!_previewState.rafId && typeof requestAnimationFrame === 'function') {
    _previewState.rafId = requestAnimationFrame(tickCrosshairPreview);
  }
}

export function startCrosshairPreviewIfActive() {
  if (!isTabActive()) {
    stopCrosshairPreview();
    return;
  }
  drawCrosshairPreviewCanvas();
  const needsAnim = (
    _previewState.burstRemaining > 0 ||
    _previewState.bloomPx > 0 ||
    _previewState.hitFlash > 0 ||
    Math.abs(_previewState.spreadPx - PREVIEW_BASE_SPREAD) >= 0.05
  );
  if (needsAnim && !_previewState.rafId && typeof requestAnimationFrame === 'function') {
    _previewState.lastTickMs = (typeof performance !== 'undefined' && typeof performance.now === 'function')
      ? performance.now()
      : Date.now();
    _previewState.rafId = requestAnimationFrame(tickCrosshairPreview);
  }
}

export function stopCrosshairPreview() {
  if (_previewState.rafId && typeof cancelAnimationFrame === 'function') {
    cancelAnimationFrame(_previewState.rafId);
  }
  _previewState.rafId = null;
  _previewState.burstRemaining = 0;
  _previewState.bloomPx = 0;
  _previewState.hitFlash = 0;
  _previewState.spreadPx = PREVIEW_BASE_SPREAD;
}

export function syncCrosshairCreatorTabUI() {
  if (typeof document === 'undefined') return;
  const pane = document.getElementById('creator-tab-crosshair');
  if (!pane) return;

  const s = getCrosshairSettings();

  pane.querySelectorAll('.crosshair-shape-btn').forEach((btn) => {
    const active = btn.dataset.crosshairShape === s.shape;
    btn.classList.toggle('active', active);
    btn.setAttribute('aria-pressed', active ? 'true' : 'false');
  });

  pane.querySelectorAll('.crosshair-color-swatch').forEach((btn) => {
    const active = btn.dataset.crosshairColor === s.color;
    btn.classList.toggle('active', active);
    btn.setAttribute('aria-pressed', active ? 'true' : 'false');
  });

  const sizeSlider = pane.querySelector('#crosshair-size-slider');
  const sizeVal = pane.querySelector('#crosshair-size-val');
  if (sizeSlider) sizeSlider.value = String(s.size);
  if (sizeVal) sizeVal.textContent = `${s.size}%`;

  const thickSlider = pane.querySelector('#crosshair-thickness-slider');
  const thickVal = pane.querySelector('#crosshair-thickness-val');
  if (thickSlider) thickSlider.value = String(s.thickness);
  if (thickVal) thickVal.textContent = formatThickness(s.thickness);

  const outlineBtn = pane.querySelector('#crosshair-outline-toggle');
  if (outlineBtn) {
    outlineBtn.classList.toggle('active', s.outline);
    outlineBtn.setAttribute('aria-pressed', s.outline ? 'true' : 'false');
    outlineBtn.textContent = s.outline ? 'WŁ.' : 'WYŁ.';
  }

  const dynBtn = pane.querySelector('#crosshair-dynamic-toggle');
  if (dynBtn) {
    dynBtn.classList.toggle('active', s.dynamicSpread);
    dynBtn.setAttribute('aria-pressed', s.dynamicSpread ? 'true' : 'false');
    dynBtn.textContent = s.dynamicSpread ? 'WŁ.' : 'WYŁ.';
  }

  if (isTabActive()) {
    drawCrosshairPreviewCanvas();
  }
}

function buildCrosshairTabPane() {
  const pane = document.createElement('div');
  pane.id = 'creator-tab-crosshair';
  pane.className = 'creator-tab-pane';
  pane.style.display = 'none';

  const shapeButtonsHtml = CROSSHAIR_SHAPES.map(
    (sh) => `<button type="button" class="crosshair-shape-btn" data-crosshair-shape="${sh.id}" aria-pressed="false">${sh.label}</button>`
  ).join('');

  const colorSwatchesHtml = CROSSHAIR_COLORS.map(
    (c) => `<button type="button" class="crosshair-color-swatch" data-crosshair-color="${c.hex}" title="${c.label}" aria-label="Kolor ${c.label}" aria-pressed="false" style="background:${c.hex};"></button>`
  ).join('');

  pane.innerHTML = `
    <div class="crosshair-tab-layout">
      <div class="crosshair-preview-card">
        <canvas id="creator-crosshair-preview-canvas" class="crosshair-preview-canvas" width="280" height="96" title="Kliknij lub dotknij, aby zasymulować serię strzałów"></canvas>
        <div class="crosshair-preview-hint">Kliknij lub dotknij podgląd, aby zasymulować serię</div>
      </div>

      <div class="crosshair-controls-grid">
        <div class="crosshair-ctrl-row">
          <span class="crosshair-ctrl-label">KSZTAŁT</span>
          <div class="crosshair-shapes-group">${shapeButtonsHtml}</div>
        </div>

        <div class="crosshair-ctrl-row">
          <span class="crosshair-ctrl-label">KOLOR</span>
          <div class="crosshair-colors-group">${colorSwatchesHtml}</div>
        </div>

        <div class="crosshair-sliders-row">
          <label class="crosshair-slider-field" for="crosshair-size-slider">
            <span class="crosshair-slider-head">
              <span class="crosshair-ctrl-label">ROZMIAR</span>
              <span id="crosshair-size-val" class="crosshair-slider-val">100%</span>
            </span>
            <input id="crosshair-size-slider" class="ui-slider crosshair-slider" type="range" min="${CROSSHAIR_SIZE_MIN}" max="${CROSSHAIR_SIZE_MAX}" step="${CROSSHAIR_SIZE_STEP}" value="100" />
          </label>

          <label class="crosshair-slider-field" for="crosshair-thickness-slider">
            <span class="crosshair-slider-head">
              <span class="crosshair-ctrl-label">GRUBOŚĆ</span>
              <span id="crosshair-thickness-val" class="crosshair-slider-val">2.0 px</span>
            </span>
            <input id="crosshair-thickness-slider" class="ui-slider crosshair-slider" type="range" min="${CROSSHAIR_THICKNESS_MIN}" max="${CROSSHAIR_THICKNESS_MAX}" step="${CROSSHAIR_THICKNESS_STEP}" value="2" />
          </label>
        </div>

        <div class="crosshair-toggles-row">
          <div class="crosshair-toggle-item">
            <span class="crosshair-ctrl-label">CIEMNY OBRYS</span>
            <button type="button" id="crosshair-outline-toggle" class="crosshair-toggle-btn" aria-pressed="true">WŁ.</button>
          </div>

          <div class="crosshair-toggle-item">
            <span class="crosshair-ctrl-label">DYNAMICZNA CELNOŚĆ</span>
            <button type="button" id="crosshair-dynamic-toggle" class="crosshair-toggle-btn" aria-pressed="true">WŁ.</button>
          </div>

          <button type="button" id="crosshair-reset-btn" class="crosshair-reset-btn">Domyślne</button>
        </div>
      </div>
    </div>
  `;

  return pane;
}

function bindCrosshairTabEvents(pane) {
  const previewCanvas = pane.querySelector('#creator-crosshair-preview-canvas');
  if (previewCanvas) {
    previewCanvas.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      playUiClick();
      triggerCrosshairPreviewBurst();
    });
  }

  pane.querySelectorAll('.crosshair-shape-btn').forEach((btn) => {
    btn.addEventListener('mouseenter', () => playUiHover());
    btn.addEventListener('click', () => {
      playUiClick();
      saveCrosshairSettings({ shape: btn.dataset.crosshairShape });
      syncCrosshairCreatorTabUI();
    });
  });

  pane.querySelectorAll('.crosshair-color-swatch').forEach((btn) => {
    btn.addEventListener('mouseenter', () => playUiHover());
    btn.addEventListener('click', () => {
      playUiClick();
      saveCrosshairSettings({ color: btn.dataset.crosshairColor });
      syncCrosshairCreatorTabUI();
    });
  });

  const sizeSlider = pane.querySelector('#crosshair-size-slider');
  if (sizeSlider) {
    sizeSlider.addEventListener('input', () => {
      saveCrosshairSettings({ size: Number(sizeSlider.value) });
      syncCrosshairCreatorTabUI();
    });
  }

  const thickSlider = pane.querySelector('#crosshair-thickness-slider');
  if (thickSlider) {
    thickSlider.addEventListener('input', () => {
      saveCrosshairSettings({ thickness: Number(thickSlider.value) });
      syncCrosshairCreatorTabUI();
    });
  }

  const outlineBtn = pane.querySelector('#crosshair-outline-toggle');
  if (outlineBtn) {
    outlineBtn.addEventListener('mouseenter', () => playUiHover());
    outlineBtn.addEventListener('click', () => {
      playUiClick();
      const cur = getCrosshairSettings();
      saveCrosshairSettings({ outline: !cur.outline });
      syncCrosshairCreatorTabUI();
    });
  }

  const dynBtn = pane.querySelector('#crosshair-dynamic-toggle');
  if (dynBtn) {
    dynBtn.addEventListener('mouseenter', () => playUiHover());
    dynBtn.addEventListener('click', () => {
      playUiClick();
      const cur = getCrosshairSettings();
      saveCrosshairSettings({ dynamicSpread: !cur.dynamicSpread });
      syncCrosshairCreatorTabUI();
    });
  }

  const resetBtn = pane.querySelector('#crosshair-reset-btn');
  if (resetBtn) {
    resetBtn.addEventListener('mouseenter', () => playUiHover());
    resetBtn.addEventListener('click', () => {
      playUiClick();
      resetCrosshairSettings();
      syncCrosshairCreatorTabUI();
    });
  }
}

export function initCrosshairCreatorTab() {
  if (typeof document === 'undefined') return null;
  const tabsBar = document.querySelector('.creator-tabs-bar');
  const optionsCol = document.querySelector('.creator-options-col');
  if (!tabsBar || !optionsCol) return null;

  let tabBtn = tabsBar.querySelector('.creator-tab-btn[data-creator-tab="crosshair"]');
  if (!tabBtn) {
    tabBtn = document.createElement('button');
    tabBtn.className = 'creator-tab-btn';
    tabBtn.type = 'button';
    tabBtn.dataset.creatorTab = 'crosshair';
    tabBtn.title = 'Kształt, kolor i dynamiczna celność celownika';
    tabBtn.innerHTML = '<span class="btn-text">CELOWNIK</span>';
    tabsBar.appendChild(tabBtn);
  }

  let pane = document.getElementById('creator-tab-crosshair');
  if (!pane) {
    pane = buildCrosshairTabPane();
    optionsCol.appendChild(pane);
    bindCrosshairTabEvents(pane);
  }

  _previewState.initialized = true;
  syncCrosshairCreatorTabUI();
  return pane;
}
