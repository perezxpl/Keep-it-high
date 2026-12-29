// =========================================================================
// UI/MENUPRELOADGATE.JS - BRAMKA PRELOADU I DEKODOWANIA TLA MENU GLOWNEGO
// Czeka wylacznie na zasoby aktywnej areny menu (attract-mode) + wspolne
// sprite'y przed odslonieciem Menu Glownego. ZERO narzutu po starcie.
// ZERO emotikonow, pelna ochrona timeout + Promise.allSettled.
// =========================================================================

export const DEFAULT_PRELOAD_TIMEOUT_MS = 4800;
export const DEFAULT_CURTAIN_FADE_MS = 250;

/**
 * Normalizuje identyfikator areny do formatu ARENA_1..ARENA_5.
 */
export function normalizeArenaTag(arenaId) {
  if (!arenaId) return '';
  const up = String(arenaId).toUpperCase().replace(/[^A-Z0-9]/g, '');
  if (up.includes('ARENA1') || up.includes('HALLELUJAH')) return 'ARENA_1';
  if (up.includes('ARENA2') || up.includes('PANDORA') || up.includes('SECTORX')) return 'ARENA_2';
  if (up.includes('ARENA3') || up.includes('FOUNDRY') || up.includes('JUNGLE')) return 'ARENA_3';
  if (up.includes('ARENA4') || up.includes('ARENA6') || up.includes('ORBITALBELT') || up.includes('PASORBITALNY') || up.includes('CANYON') || up.includes('ZAPORA') || up.includes('WRECK') || up.includes('WRAK')) return 'ARENA_4';
  if (up.includes('ARENA5') || up.includes('PREFAB') || up.includes('ORBITAL')) return 'ARENA_5';
  return up;
}

/**
 * Rozpoznaje, czy dany URL assetu nalezy do konkretnej areny.
 * Zwraca 'ARENA_1'..'ARENA_5' lub null dla assetow wspolnych.
 */
export function extractArenaAssetTag(url) {
  if (!url || typeof url !== 'string') return null;
  const clean = url.toLowerCase();
  if (/\/?assets\/arena1[_/]/.test(clean)) return 'ARENA_1';
  if (/\/?assets\/arena2[_/]/.test(clean)) return 'ARENA_2';
  if (/\/?assets\/arena3[_/]/.test(clean)) return 'ARENA_3';
  if (/\/?assets\/arena4[_/]/.test(clean)) return 'ARENA_4';
  if (/\/?assets\/arena5[_/]/.test(clean)) return 'ARENA_5';
  return null;
}

/**
 * Czy bramka startowa powinna czekac na ten URL dla aktywnej areny menu?
 * - Zasoby innych, nieuzywanych aren sa pomijane.
 * - Zasoby aktywnej areny oraz zasoby wspolne sa ladowane i dekodowane.
 */
export function shouldWaitForAsset(url, activeArenaId) {
  if (!url || typeof url !== 'string') return false;
  const assetTag = extractArenaAssetTag(url);
  if (!assetTag) return true;
  const activeTag = normalizeArenaTag(activeArenaId);
  if (!activeTag) return true;
  return assetTag === activeTag;
}

/**
 * Pobiera aktualna liste przechwyconych obrazow z boot-trackera.
 */
export function getBootTrackedImages() {
  if (typeof window === 'undefined') return [];
  const list = window.__bootTrackedImages;
  return Array.isArray(list) ? list : [];
}

/**
 * Bezpiecznie przywraca natywny konstruktor Image i usuwa boot-tracker.
 * Po zakonczeniu startu narzut wynosi dokladnie 0.
 */
export function uninstallBootImageTracker() {
  if (typeof window === 'undefined') return;
  if (typeof window.__restoreBootImage === 'function') {
    try {
      window.__restoreBootImage();
    } catch (_) {}
  }
  window.__bootTrackedImages = null;
  window.__restoreBootImage = null;
}

function getImageUrl(img) {
  if (!img) return '';
  if (typeof img.getAttribute === 'function') {
    const attr = img.getAttribute('src');
    if (attr) return attr;
  }
  return img.currentSrc || img.src || '';
}

function isImageLoadedOk(img) {
  return !!(img && img.complete && img.naturalWidth > 0);
}

/**
 * Dekoduje obraz w bezpieczny sposob (bledy dekodowania nigdy nie blokuja gry).
 */
function safeDecodeImage(img) {
  if (!img || typeof img.decode !== 'function') return Promise.resolve();
  try {
    const p = img.decode();
    if (p && typeof p.then === 'function') {
      return p.catch(() => {});
    }
  } catch (_) {}
  return Promise.resolve();
}

/**
 * Czeka na pobranie i zdekodowanie pojedynczego obrazu.
 */
export function waitForSingleImage(img) {
  return new Promise((resolve) => {
    if (!img) {
      resolve({ ok: false, src: '' });
      return;
    }

    const src = getImageUrl(img);
    if (!src) {
      resolve({ ok: false, src: '' });
      return;
    }

    if (isImageLoadedOk(img)) {
      safeDecodeImage(img).then(() => resolve({ ok: true, src }));
      return;
    }

    if (img.complete && img.naturalWidth === 0) {
      resolve({ ok: false, src });
      return;
    }

    let settled = false;
    const cleanup = () => {
      if (typeof img.removeEventListener === 'function') {
        img.removeEventListener('load', onLoad);
        img.removeEventListener('error', onError);
      }
    };
    const finish = (ok) => {
      if (settled) return;
      settled = true;
      cleanup();
      resolve({ ok, src });
    };
    const onLoad = () => {
      safeDecodeImage(img).then(() => finish(isImageLoadedOk(img)));
    };
    const onError = () => {
      finish(false);
    };

    if (typeof img.addEventListener === 'function') {
      img.addEventListener('load', onLoad, { once: true });
      img.addEventListener('error', onError, { once: true });
    } else {
      const prevLoad = img.onload;
      const prevError = img.onerror;
      img.onload = function (...args) {
        if (typeof prevLoad === 'function') prevLoad.apply(this, args);
        onLoad();
      };
      img.onerror = function (...args) {
        if (typeof prevError === 'function') prevError.apply(this, args);
        onError();
      };
    }

    // Re-check w razie gdyby status zmienil sie przed podpieciem listenerow
    if (img.complete) {
      if (img.naturalWidth > 0) onLoad();
      else onError();
    }
  });
}

/**
 * Normalizuje klucz URL do deduplikacji (ignoruje roznice w ./ oraz ?v=...).
 */
function normalizeAssetKey(url) {
  if (!url || typeof url !== 'string') return '';
  return url.split('#')[0].split('?')[0].replace(/^\.\//, '').toLowerCase();
}

function dedupeTrackedImages(images, activeArenaId) {
  const seenSrc = new Set();
  const seenObj = new Set();
  const result = [];
  for (let i = 0; i < images.length; i++) {
    const img = images[i];
    if (!img || seenObj.has(img)) continue;
    const src = getImageUrl(img);
    if (!src || !shouldWaitForAsset(src, activeArenaId)) continue;
    seenObj.add(img);
    const key = normalizeAssetKey(src);
    if (seenSrc.has(key)) continue;
    seenSrc.add(key);
    result.push(img);
  }
  return result;
}

/**
 * Aktualizuje minimalistyczny pasek postepu kurtyny ladowania.
 */
export function updateLoadingCurtainProgress(ratio, statusText) {
  if (typeof document === 'undefined') return;
  const clamped = Math.max(0, Math.min(1, Number(ratio) || 0));
  const bar = document.getElementById('loading-progress-bar');
  if (bar) {
    bar.style.transform = `scaleX(${clamped.toFixed(4)})`;
  }
  if (typeof statusText === 'string') {
    const txt = document.getElementById('loading-text');
    if (txt) txt.textContent = statusText;
  }
}

let _curtainDismissed = false;

/**
 * Plynnie odslania ekran i usuwa kurtyne ladowania z DOM.
 */
export function dismissLoadingCurtain({ fadeMs = DEFAULT_CURTAIN_FADE_MS } = {}) {
  if (_curtainDismissed || typeof document === 'undefined') return;
  _curtainDismissed = true;
  const overlay = document.getElementById('loading-overlay');
  if (!overlay) return;

  updateLoadingCurtainProgress(1, 'GOTOWE');
  overlay.style.transition = `opacity ${fadeMs}ms ease`;
  overlay.style.pointerEvents = 'none';
  overlay.style.opacity = '0';

  const removeOverlay = () => {
    overlay.style.display = 'none';
    try { overlay.remove(); } catch (_) {}
  };

  if (typeof setTimeout === 'function') {
    setTimeout(removeOverlay, Math.max(0, fadeMs) + 40);
  } else {
    removeOverlay();
  }
}

/**
 * Czeka na wszystkie zasoby aktywnej areny menu i wspolne sprite'y,
 * z dekodowaniem oraz twardym timeoutem awaryjnym.
 */
export async function waitForMenuPreloadAssets({
  activeArenaId = '',
  trackedImages = null,
  timeoutMs = DEFAULT_PRELOAD_TIMEOUT_MS,
  onProgress = null,
  warmupDrawFn = null,
  nowFn = () => (typeof performance !== 'undefined' && performance.now ? performance.now() : Date.now())
} = {}) {
  const startMs = nowFn();

  // Faza 1: uruchom 1. rozgrzewkowa klatke za kurtyna, aby wyzwolic leniwe new Image()
  if (typeof warmupDrawFn === 'function') {
    try {
      warmupDrawFn();
    } catch (_) {}
  }

  // Krotki tick pozwala skonczyc przypisania .src wykonywane zaraz po new Image()
  await new Promise((r) => setTimeout(r, 0));

  const sourceList = Array.isArray(trackedImages) ? trackedImages : getBootTrackedImages();
  const candidates = dedupeTrackedImages(sourceList, activeArenaId);
  const total = candidates.length;

  let loadedCount = 0;
  let failedCount = 0;
  let settledCount = 0;
  let timedOut = false;

  if (typeof onProgress === 'function') {
    onProgress(total === 0 ? 1 : 0.08, total === 0 ? 'GOTOWE' : 'ŁADOWANIE 0%');
  }

  if (total > 0) {
    let timeoutHandle = null;
    const allPromises = candidates.map((img) =>
      waitForSingleImage(img).then((res) => {
        settledCount++;
        if (res.ok) loadedCount++;
        else failedCount++;
        if (typeof onProgress === 'function') {
          const pct = Math.round((settledCount / total) * 100);
          onProgress(Math.max(0.08, settledCount / total), `ŁADOWANIE ${pct}%`);
        }
        return res;
      })
    );

    const allSettled = Promise.allSettled(allPromises);
    const emergencyTimeout = new Promise((resolve) => {
      timeoutHandle = setTimeout(() => {
        timedOut = true;
        resolve('timeout');
      }, Math.max(50, Number(timeoutMs) || DEFAULT_PRELOAD_TIMEOUT_MS));
    });

    await Promise.race([allSettled, emergencyTimeout]);
    if (timeoutHandle !== null) {
      clearTimeout(timeoutHandle);
    }
  }

  // Faza 2: po pobraniu/zdekodowaniu wykonaj 2 klatki renderu za kurtyna
  // (zapewnia wypieczenie offscreen canvasow i 100% gotowe tlo na canvasie)
  if (typeof warmupDrawFn === 'function') {
    await new Promise((r) => setTimeout(r, 0));
    try {
      warmupDrawFn();
      warmupDrawFn();
    } catch (_) {}
  }

  const report = {
    activeArenaId: normalizeArenaTag(activeArenaId) || String(activeArenaId || ''),
    totalTracked: sourceList.length,
    awaitedCount: total,
    loadedCount,
    failedCount,
    pendingAtExit: Math.max(0, total - settledCount),
    timedOut,
    elapsedMs: Math.round((nowFn() - startMs) * 10) / 10,
    done: true
  };

  if (typeof window !== 'undefined') {
    window.__menuPreloadReport = report;
  }

  return report;
}

let _gateStarted = false;

/**
 * Glowny punkt startowy bramki preloadu dla js/main.js.
 * - W trybie MENU: czeka na dekodowanie zasobow aktywnej areny + 2 klatki warm-up za kurtyna.
 * - W trybach autostart/aiTest/non-MENU: 1 szybka klatka warm-up + natychmiastowe odsloniecie.
 */
export function startMenuPreloadGate({
  isMenuBoot = true,
  activeArenaId = '',
  warmupDrawFn = null,
  timeoutMs = DEFAULT_PRELOAD_TIMEOUT_MS,
  fadeMs = DEFAULT_CURTAIN_FADE_MS
} = {}) {
  if (_gateStarted) return Promise.resolve(null);
  _gateStarted = true;

  if (!isMenuBoot) {
    if (typeof warmupDrawFn === 'function') {
      try { warmupDrawFn(); } catch (_) {}
    }
    uninstallBootImageTracker();
    if (typeof window !== 'undefined') {
      window.__menuPreloadReport = {
        activeArenaId: normalizeArenaTag(activeArenaId) || '',
        totalTracked: 0,
        awaitedCount: 0,
        loadedCount: 0,
        failedCount: 0,
        pendingAtExit: 0,
        timedOut: false,
        skippedNonMenu: true,
        elapsedMs: 0,
        done: true
      };
    }
    dismissLoadingCurtain({ fadeMs });
    return Promise.resolve(typeof window !== 'undefined' ? window.__menuPreloadReport : null);
  }

  updateLoadingCurtainProgress(0.05, 'ŁADOWANIE...');

  return waitForMenuPreloadAssets({
    activeArenaId,
    timeoutMs,
    onProgress: updateLoadingCurtainProgress,
    warmupDrawFn
  }).then((report) => {
    uninstallBootImageTracker();
    if (typeof requestAnimationFrame === 'function') {
      requestAnimationFrame(() => {
        dismissLoadingCurtain({ fadeMs });
      });
    } else {
      dismissLoadingCurtain({ fadeMs });
    }
    return report;
  }).catch(() => {
    uninstallBootImageTracker();
    dismissLoadingCurtain({ fadeMs });
    return null;
  });
}
