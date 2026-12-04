// =============================================================================
// JS/UI/FULLSCREEN.JS - AUTO-FULLSCREEN NA OBRÓT EKRANU ORAZ WSPARCIE PWA / IOS
// Czysty modul UI bez zaleznosci zwrotnych (0 cycles)
// Standard: Zero emojis, modularyzacja ES
// =============================================================================

export const IOS_TIP_STORAGE_KEY = 'kih_ios_fs_tip_dismissed';
export const IOS_FULLSCREEN_TIP_TEXT =
  'IPHONE: KLIKNIJ UDOSTĘPNIJ -> DO EKRANU POCZĄTKOWEGO LUB UKRYJ PASEK NARZĘDZI W SAFARI, ABY GRAĆ BEZ GÓRNEGO PASKA';

export const fullscreenState = {
  initialized: false,
  autoEnteredFullscreen: false,
  userOptedOut: false,
  gestureArmed: false,
  lastLandscape: null,
  iosTipVisible: false,
  _enterAttemptedInLandscape: false,
  _handlers: null,
  _landscapeMq: null
};

function safeSessionGet(key) {
  try {
    return typeof sessionStorage !== 'undefined' ? sessionStorage.getItem(key) : null;
  } catch (_) {
    return null;
  }
}

function safeSessionSet(key, val) {
  try {
    if (typeof sessionStorage !== 'undefined') {
      sessionStorage.setItem(key, String(val));
    }
  } catch (_) {}
}

function safeMatchMedia(query, win = globalThis.window) {
  try {
    if (win && typeof win.matchMedia === 'function') {
      return win.matchMedia(query);
    }
  } catch (_) {}
  return null;
}

/**
 * Sprawdza, czy gra działa jako zainstalowana aplikacja PWA (standalone / fullscreen).
 */
export function isStandaloneApp(win = globalThis.window, nav = globalThis.navigator) {
  if (nav && nav.standalone === true) return true;
  const mqFs = safeMatchMedia('(display-mode: fullscreen)', win);
  if (mqFs && mqFs.matches === true) return true;
  const mqStandalone = safeMatchMedia('(display-mode: standalone)', win);
  if (mqStandalone && mqStandalone.matches === true) return true;
  return false;
}

/**
 * Wykrywa mobilną przeglądarkę iPhone/iPad poza trybem standalone PWA.
 */
export function isIOSBrowser(win = globalThis.window, nav = globalThis.navigator) {
  if (!nav) return false;
  const ua = String(nav.userAgent || '');
  const isIOSUA = /iPad|iPhone|iPod/i.test(ua);
  const isIPadOS = (nav.platform === 'MacIntel' && (nav.maxTouchPoints || 0) > 1);
  return (isIOSUA || isIPadOS) && !isStandaloneApp(win, nav);
}

/**
 * Wykrywa urządzenie mobilne (dotykowe / coarse pointer / mobilny UA).
 */
export function isMobileDevice(win = globalThis.window, nav = globalThis.navigator) {
  const mqCoarse = safeMatchMedia('(pointer: coarse)', win);
  if (mqCoarse && mqCoarse.matches === true) return true;
  const ua = String(nav?.userAgent || '');
  if (/Android|webOS|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini|Mobile/i.test(ua)) {
    return true;
  }
  const hasTouch = Boolean((win && ('ontouchstart' in win)) || ((nav?.maxTouchPoints || 0) > 0));
  if (hasTouch && ((win?.innerWidth || 0) <= 1024 || (win?.innerHeight || 0) <= 1024)) {
    return true;
  }
  return false;
}

/**
 * Sprawdza, czy aktualna orientacja ekranu jest pozioma (landscape).
 */
export function isLandscapeOrientation(win = globalThis.window) {
  const mq = safeMatchMedia('(orientation: landscape)', win);
  if (mq && typeof mq.matches === 'boolean') {
    return mq.matches;
  }
  if (!win) return false;
  return (win.innerWidth || 0) > (win.innerHeight || 0);
}

/**
 * Sprawdza dostępność natywnego Fullscreen API na elemencie dokumentu.
 */
export function isFullscreenSupported(doc = globalThis.document) {
  const root = doc?.documentElement;
  if (!root) return false;
  return Boolean(
    typeof root.requestFullscreen === 'function' ||
    typeof root.webkitRequestFullscreen === 'function' ||
    typeof root.mozRequestFullScreen === 'function' ||
    typeof root.msRequestFullscreen === 'function'
  );
}

/**
 * Zwraca true, gdy przeglądarka jest obecnie w trybie pełnego ekranu lub PWA standalone.
 */
export function isFullscreenActive(
  doc = globalThis.document,
  win = globalThis.window,
  nav = globalThis.navigator
) {
  if (isStandaloneApp(win, nav)) return true;
  if (!doc) return false;
  return Boolean(
    doc.fullscreenElement ||
    doc.webkitFullscreenElement ||
    doc.mozFullScreenElement ||
    doc.msFullscreenElement
  );
}

function dispatchSafeResize(win = globalThis.window) {
  try {
    if (win && typeof win.dispatchEvent === 'function' && typeof Event === 'function') {
      win.dispatchEvent(new Event('resize'));
    }
  } catch (_) {}
}

/**
 * Zamyka pasek podpowiedzi dla iOS Safari i zapamiętuje decyzję w sessionStorage.
 */
export function dismissIOSFullscreenTip(persist = true) {
  fullscreenState.iosTipVisible = false;
  if (persist) {
    safeSessionSet(IOS_TIP_STORAGE_KEY, '1');
  }
  const doc = globalThis.document;
  if (doc && typeof doc.getElementById === 'function') {
    const el = doc.getElementById('ios-fullscreen-tip');
    if (el) el.style.display = 'none';
  }
}

/**
 * Wyświetla kompaktowy, zamykany pasek wskazówki na iPhone Safari (raz na sesję).
 */
export function showIOSFullscreenTip(force = false) {
  if (!isIOSBrowser()) return false;
  if (!force && safeSessionGet(IOS_TIP_STORAGE_KEY) === '1') {
    return false;
  }

  fullscreenState.iosTipVisible = true;
  const doc = globalThis.document;
  if (!doc || typeof doc.getElementById !== 'function') return true;

  let banner = doc.getElementById('ios-fullscreen-tip');
  if (!banner && typeof doc.createElement === 'function' && doc.body) {
    banner = doc.createElement('div');
    banner.id = 'ios-fullscreen-tip';
    banner.className = 'ios-fullscreen-tip';
    banner.setAttribute('role', 'status');

    const textSpan = doc.createElement('span');
    textSpan.className = 'ios-fullscreen-tip-text';
    textSpan.textContent = IOS_FULLSCREEN_TIP_TEXT;

    const closeBtn = doc.createElement('button');
    closeBtn.type = 'button';
    closeBtn.id = 'ios-fullscreen-tip-close';
    closeBtn.className = 'ios-fullscreen-tip-close';
    closeBtn.setAttribute('aria-label', 'Zamknij wskazówkę');
    closeBtn.textContent = 'X';
    closeBtn.addEventListener('click', (e) => {
      if (e) {
        e.preventDefault();
        e.stopPropagation();
      }
      dismissIOSFullscreenTip(true);
    });

    banner.appendChild(textSpan);
    banner.appendChild(closeBtn);
    doc.body.appendChild(banner);
  }

  if (banner) {
    banner.style.display = 'flex';
  }
  return true;
}

function hideIOSTipTemporary() {
  fullscreenState.iosTipVisible = false;
  const doc = globalThis.document;
  if (doc && typeof doc.getElementById === 'function') {
    const el = doc.getElementById('ios-fullscreen-tip');
    if (el) el.style.display = 'none';
  }
}

function disarmGestureFallback() {
  if (!fullscreenState.gestureArmed || !fullscreenState._handlers?.onFirstGesture) return;
  fullscreenState.gestureArmed = false;
  const doc = globalThis.document;
  const fn = fullscreenState._handlers.onFirstGesture;
  try {
    doc?.removeEventListener?.('click', fn, { capture: true });
    doc?.removeEventListener?.('touchend', fn, { capture: true });
  } catch (_) {}
}

function armGestureFallback() {
  if (fullscreenState.gestureArmed) return;
  const doc = globalThis.document;
  if (!doc || typeof doc.addEventListener !== 'function') return;
  if (!fullscreenState._handlers?.onFirstGesture) return;

  fullscreenState.gestureArmed = true;
  const fn = fullscreenState._handlers.onFirstGesture;
  try {
    doc.addEventListener('click', fn, { capture: true, passive: true });
    doc.addEventListener('touchend', fn, { capture: true, passive: true });
  } catch (_) {}
}

/**
 * Próbuje przejść w natywny pełny ekran bez zgłaszania nieobsłużonych odrzuceń obietnicy.
 */
export function enterFullscreen({ auto = false } = {}) {
  const doc = globalThis.document;
  const win = globalThis.window;
  const nav = globalThis.navigator;
  if (isStandaloneApp(win, nav)) return Promise.resolve(false);

  if (!isFullscreenSupported(doc)) {
    if (isIOSBrowser(win, nav)) {
      showIOSFullscreenTip(false);
    }
    return Promise.resolve(false);
  }

  const root = doc.documentElement;
  const req = root.requestFullscreen || root.webkitRequestFullscreen || root.mozRequestFullScreen || root.msRequestFullscreen;
  if (typeof req !== 'function') return Promise.resolve(false);

  try {
    const result = req.call(root, { navigationUI: 'hide' });
    if (isFullscreenActive(doc, win, nav)) {
      fullscreenState.autoEnteredFullscreen = Boolean(auto);
      disarmGestureFallback();
    }
    return Promise.resolve(result)
      .then(() => {
        fullscreenState.autoEnteredFullscreen = Boolean(auto);
        if (isFullscreenActive(doc, win, nav)) {
          disarmGestureFallback();
        }
        syncFullscreenButtonsUI();
        return true;
      })
      .catch(() => {
        if (!isFullscreenActive(doc, win, nav)) {
          fullscreenState.autoEnteredFullscreen = false;
        }
        syncFullscreenButtonsUI();
        return false;
      });
  } catch (_) {
    return Promise.resolve(false);
  }
}

/**
 * Wychodzi z trybu pełnego ekranu (bezpiecznie w try/catch).
 */
export function exitFullscreen({ manual = false } = {}) {
  const doc = globalThis.document;
  if (manual) {
    fullscreenState.userOptedOut = true;
    disarmGestureFallback();
  }
  fullscreenState.autoEnteredFullscreen = false;

  if (!doc) return Promise.resolve(false);
  const exitFn = doc.exitFullscreen || doc.webkitExitFullscreen || doc.mozCancelFullScreen || doc.msExitFullscreen;
  if (typeof exitFn !== 'function') {
    syncFullscreenButtonsUI();
    return Promise.resolve(false);
  }

  try {
    const result = exitFn.call(doc);
    return Promise.resolve(result)
      .then(() => {
        syncFullscreenButtonsUI();
        return true;
      })
      .catch(() => {
        syncFullscreenButtonsUI();
        return false;
      });
  } catch (_) {
    syncFullscreenButtonsUI();
    return Promise.resolve(false);
  }
}

/**
 * Ręczny przełącznik pełnego ekranu dla przycisków w Lobby Hub oraz Menu Pauzy.
 */
export function toggleFullscreen() {
  const doc = globalThis.document;
  const win = globalThis.window;
  const nav = globalThis.navigator;

  if (isStandaloneApp(win, nav)) {
    syncFullscreenButtonsUI();
    return Promise.resolve(false);
  }

  if (isIOSBrowser(win, nav) && !isFullscreenSupported(doc)) {
    showIOSFullscreenTip(true);
    syncFullscreenButtonsUI();
    return Promise.resolve(false);
  }

  if (isFullscreenActive(doc, win, nav)) {
    return exitFullscreen({ manual: true });
  }

  fullscreenState.userOptedOut = false;
  return enterFullscreen({ auto: false });
}

function updateFullscreenButtonElement(btn, active, standalone) {
  if (!btn) return;
  if (standalone) {
    btn.style.display = 'none';
    return;
  }
  btn.style.display = '';
  btn.classList.toggle('is-active', active);
  btn.setAttribute('aria-pressed', active ? 'true' : 'false');

  const labelEl = btn.querySelector('[data-fs-label]') || btn.querySelector('span');
  if (labelEl) {
    labelEl.textContent = active ? 'TRYB OKNA' : 'PEŁNY EKRAN';
  }
}

/**
 * Odświeża widoczność oraz stan przycisków pełnego ekranu w Lobby Hub i Menu Pauzy.
 */
export function syncFullscreenButtonsUI() {
  const doc = globalThis.document;
  if (!doc || typeof doc.getElementById !== 'function') return;

  const standalone = isStandaloneApp();
  const active = isFullscreenActive();
  updateFullscreenButtonElement(doc.getElementById('lobby-btn-fullscreen'), active, standalone);
  updateFullscreenButtonElement(doc.getElementById('pause-btn-fullscreen'), active, standalone);
}

/**
 * Reaguje na obrót urządzenia pomiędzy pionem a poziomem.
 */
export function handleOrientationChange() {
  const win = globalThis.window;
  const doc = globalThis.document;
  const nav = globalThis.navigator;

  const landscape = isLandscapeOrientation(win);
  const prevLandscape = fullscreenState.lastLandscape;
  fullscreenState.lastLandscape = landscape;

  if (!isMobileDevice(win, nav) || isStandaloneApp(win, nav)) {
    syncFullscreenButtonsUI();
    return;
  }

  if (landscape) {
    if (prevLandscape === false) {
      fullscreenState.userOptedOut = false;
      fullscreenState._enterAttemptedInLandscape = false;
    }
    if (fullscreenState.userOptedOut) {
      syncFullscreenButtonsUI();
      return;
    }

    if (isFullscreenSupported(doc)) {
      if (!isFullscreenActive(doc, win, nav) && !fullscreenState._enterAttemptedInLandscape) {
        fullscreenState._enterAttemptedInLandscape = true;
        armGestureFallback();
        enterFullscreen({ auto: true });
      }
    } else if (isIOSBrowser(win, nav)) {
      showIOSFullscreenTip(false);
    }
  } else {
    fullscreenState._enterAttemptedInLandscape = false;
    disarmGestureFallback();
    hideIOSTipTemporary();
    if (fullscreenState.autoEnteredFullscreen && isFullscreenActive(doc, win, nav)) {
      exitFullscreen({ manual: false });
    }
  }

  syncFullscreenButtonsUI();
}

/**
 * Inicjalizuje kontroler automatycznego pełnego ekranu przy obrocie telefonu.
 */
export function initAutoLandscapeFullscreen() {
  if (fullscreenState.initialized) {
    syncFullscreenButtonsUI();
    return;
  }
  fullscreenState.initialized = true;

  const win = globalThis.window;
  const doc = globalThis.document;

  const onOrientation = () => handleOrientationChange();
  const onFullscreenChange = () => {
    if (!isFullscreenActive()) {
      fullscreenState.autoEnteredFullscreen = false;
    } else {
      disarmGestureFallback();
    }
    dispatchSafeResize();
    syncFullscreenButtonsUI();
  };
  const onFirstGesture = () => {
    if (!isMobileDevice() || !isLandscapeOrientation() || fullscreenState.userOptedOut || isStandaloneApp()) {
      disarmGestureFallback();
      return;
    }
    if (isFullscreenActive()) {
      disarmGestureFallback();
      return;
    }
    if (isFullscreenSupported()) {
      // Nie rozbrajamy nasłuchu przed sukcesem — jeśli requestFullscreen() zostanie odrzucone,
      // kolejne kliknięcie / tapnięcie w poziomie ponownie podejmie próbę wejścia w pełny ekran.
      enterFullscreen({ auto: true });
    } else if (isIOSBrowser()) {
      disarmGestureFallback();
      showIOSFullscreenTip(false);
    } else {
      disarmGestureFallback();
    }
  };

  fullscreenState._handlers = { onOrientation, onFullscreenChange, onFirstGesture };

  try {
    win?.screen?.orientation?.addEventListener?.('change', onOrientation);
  } catch (_) {}
  try {
    win?.addEventListener?.('orientationchange', onOrientation);
  } catch (_) {}
  const mq = safeMatchMedia('(orientation: landscape)', win);
  if (mq) {
    fullscreenState._landscapeMq = mq;
    try {
      if (typeof mq.addEventListener === 'function') mq.addEventListener('change', onOrientation);
      else if (typeof mq.addListener === 'function') mq.addListener(onOrientation);
    } catch (_) {}
  }

  try {
    doc?.addEventListener?.('fullscreenchange', onFullscreenChange);
    doc?.addEventListener?.('webkitfullscreenchange', onFullscreenChange);
  } catch (_) {}

  fullscreenState.lastLandscape = isLandscapeOrientation(win);
  if (isMobileDevice() && fullscreenState.lastLandscape && !isStandaloneApp()) {
    handleOrientationChange();
  } else {
    syncFullscreenButtonsUI();
  }
}

/**
 * Resetuje stan kontrolera (wyłącznie na potrzeby testów jednostkowych).
 */
export function resetFullscreenControllerForTests() {
  disarmGestureFallback();
  const win = globalThis.window;
  const doc = globalThis.document;
  const h = fullscreenState._handlers;
  if (h) {
    try { win?.screen?.orientation?.removeEventListener?.('change', h.onOrientation); } catch (_) {}
    try { win?.removeEventListener?.('orientationchange', h.onOrientation); } catch (_) {}
    try {
      const mq = fullscreenState._landscapeMq;
      if (mq && typeof mq.removeEventListener === 'function') mq.removeEventListener('change', h.onOrientation);
      else if (mq && typeof mq.removeListener === 'function') mq.removeListener(h.onOrientation);
    } catch (_) {}
    try {
      doc?.removeEventListener?.('fullscreenchange', h.onFullscreenChange);
      doc?.removeEventListener?.('webkitfullscreenchange', h.onFullscreenChange);
    } catch (_) {}
  }
  fullscreenState.initialized = false;
  fullscreenState.autoEnteredFullscreen = false;
  fullscreenState.userOptedOut = false;
  fullscreenState.gestureArmed = false;
  fullscreenState.lastLandscape = null;
  fullscreenState.iosTipVisible = false;
  fullscreenState._enterAttemptedInLandscape = false;
  fullscreenState._handlers = null;
  fullscreenState._landscapeMq = null;
}
