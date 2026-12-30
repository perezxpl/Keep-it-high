// =========================================================================
// DEV/MOBILEPERFMONITOR.JS - REJESTRATOR WYDAJNOŚCI MOBILNEJ (PERF BLACKBOX)
// Ultra-lekki monitor wydajności mobilnej (< 0.05ms na klatkę),
// profilowanie podziału klatki (update, bg, fg, players, fx, hud),
// detekcja opóźnień kompozytora/GPU (gpuGapMs) oraz rejestrator zacięć.
// =========================================================================

import { bullets, bulletParticles } from '../weapons/transform.js';
import { bulletHoles } from '../weapons/bulletRenderer.js';
import { bloodParticles, bloodDecals, headGibs, bodyGibs, droppedWeapons as droppedGoreWeapons } from '../world/gore.js';
import { rubbleParticles, explosionCraters } from '../projectiles.js';
import { pickupState } from '../pickup/state.js';
import { lightingState } from '../lighting/state.js';
import { bulletCasings } from '../particles.js';
import { hazardsState } from '../hazards/state.js';
import { zombieState } from '../zombie/state.js';

const RING_BUFFER_SIZE = 120;
const MAX_RECORDED_SPIKES = 20;
const HISTOGRAM_BUCKETS = 256; // 0..254 ms (1 ms) + kubelek 255 dla >= 255 ms
const MAX_LOAF_ENTRIES = 10;
const MAX_LOAF_SCRIPTS = 2;
const SPIKE_THRESHOLD_MS = 26.0;
const GC_DROP_THRESHOLD_MB = 1.5;
const BYTES_PER_MB = 1048576;

function createEmptyTimings() {
  return {
    updateMs: 0, upd_aiMs: 0, upd_physMs: 0, upd_ragMs: 0, upd_projMs: 0, upd_otherMs: 0,
    bgMs: 0, fgMs: 0, playersMs: 0, fxMs: 0, hudMs: 0
  };
}

export const perfState = {
  enabled: false,
  frameCount: 0, lastFrameTime: 0, lastFrameWallStart: 0, lastDrawEndTime: 0,
  roundStartTime: 0, lastGameState: '', pendingRoundReset: false, hasMeasuredDelta: false,

  // Bufor pierścieniowy czasów klatek (okno kroczące, zero alokacji)
  frameDeltas: new Float32Array(RING_BUFFER_SIZE),
  deltaSortScratch: new Float32Array(RING_BUFFER_SIZE),
  deltaIndex: 0, deltaCount: 0,

  // Prealokowany histogram czasów klatek sesji (1 KB, zero alokacji)
  frameHistogram: new Uint32Array(HISTOGRAM_BUCKETS),
  histogramTotalFrames: 0,

  // Bezstratne liczniki zacięć (BEZ throttle 500 ms)
  totalSpikesAll: 0, spikes26to50: 0, spikes50to100: 0, spikes100to150: 0, spikesOver150: 0,
  maxDeltaMs: 0, totalSpikeTimeMs: 0, lastAnySpikeTimeMs: 0,
  spikeIntervalSumMs: 0, spikeIntervalCount: 0, avgSpikeIntervalSec: 0,

  // Prawdziwe sesyjne percentyle z histogramu
  sessionP95Ms: 0, sessionP95Fps: 0, sessionP99Ms: 0, sessionP99Fps: 0, sessionP999Ms: 0, sessionP999Fps: 0,

  // Bieżące i uśrednione statystyki klatki
  currentFps: 60, onePercentLowFps: 60, currentFrameDelta: 16.6,
  currentGpuGapMs: 0, currentGapMs: 0, currentRafDelayMs: 0, currentUnmeasuredLoopMs: 0, currentExecTotalMs: 0, currentLoopTotalMs: 0,
  smoothedFps: 60, smoothedExecMs: 4.0, smoothedGpuWaitMs: 0,
  slowestPhasesText: 'FG 0.0ms | PLAYERS 0.0ms',

  // Observer Long Animation Frame (LoAF — Chrome Android 123+)
  loafSupported: false, loafObserver: null,
  loafCount: 0, loafTotalDurationMs: 0, loafTotalBlockingMs: 0, loafTotalStyleLayoutMs: 0,
  loafEntries: [],

  // Lekka detekcja GC i tempa alokacji (performance.memory na Chrome)
  memorySupported: false,
  heapCurrentMB: 0, heapPeakMB: 0, heapPrevMB: 0, heapAllocSumMB: 0,
  heapFirstMB: -1, heapChanged: false, heapSampleCount: 0,
  heapFirstSampleTimeMs: 0, heapLastSampleTimeMs: 0,
  gcCount: 0, gcTotalFreedMB: 0, lastGcFrame: -999, lastGcFreedMB: 0,

  // Prealokowany skalarny snapshot poprzedniej klatki N-1 (ZERO alokacji)
  prevFrame: {
    valid: false, timeSec: 0, loopTotalMs: 0, jsExec: 0,
    updateMs: 0, bgMs: 0, fgMs: 0, playersMs: 0, fxMs: 0, hudMs: 0,
    upd_aiMs: 0, upd_physMs: 0, upd_ragMs: 0, upd_projMs: 0, upd_otherMs: 0
  },

  // Sekcje i ich pomiary w bieżącej klatce
  sectionStarts: { update: 0, bg: 0, fg: 0, players: 0, fx: 0, hud: 0 },
  currentTimings: createEmptyTimings(),
  lastTimings: createEmptyTimings(),

  // Czarna skrzynka zacięć (TOP 20 z throttle 500 ms) + DOM
  spikes: [], lastSpikeTimeMs: 0, lastRecentSpike: null, lastSnapshot: null, copyBtnEl: null
};

/**
 * Sprawdza czy monitor jest włączony
 */
export function isPerfMonitorEnabled() {
  return perfState.enabled;
}

/**
 * Włącza lub wyłącza monitor wydajności
 */
export function setPerfMonitorEnabled(val) {
  const nextVal = Boolean(val);
  if (perfState.enabled === nextVal) return;
  perfState.enabled = nextVal;

  syncCopyButtonVisibility();

  if (typeof window !== 'undefined' && typeof window.syncDevPerfButtonUI === 'function') {
    window.syncDevPerfButtonUI();
  }
}

/**
 * Przełącza stan monitora
 */
export function togglePerfMonitor() {
  setPerfMonitorEnabled(!perfState.enabled);
}

/**
 * Czyści wszystkie liczniki sesyjne, histogram, zacięcia, LoAF i statystyki GC
 * (bez rozłączania observera LoAF ani zmiany flagi enabled)
 */
export function reset() {
  perfState.frameCount = perfState.lastFrameTime = perfState.lastFrameWallStart = perfState.lastDrawEndTime = 0;
  perfState.roundStartTime = (typeof performance !== 'undefined' && typeof performance.now === 'function') ? performance.now() : 0;
  perfState.pendingRoundReset = perfState.hasMeasuredDelta = false;

  perfState.frameDeltas.fill(0);
  perfState.deltaSortScratch.fill(0);
  perfState.deltaIndex = perfState.deltaCount = 0;
  perfState.frameHistogram.fill(0);
  perfState.histogramTotalFrames = 0;

  perfState.totalSpikesAll = perfState.spikes26to50 = perfState.spikes50to100 = perfState.spikes100to150 = perfState.spikesOver150 = 0;
  perfState.maxDeltaMs = perfState.totalSpikeTimeMs = perfState.lastAnySpikeTimeMs = 0;
  perfState.spikeIntervalSumMs = perfState.spikeIntervalCount = perfState.avgSpikeIntervalSec = 0;
  perfState.sessionP95Ms = perfState.sessionP95Fps = perfState.sessionP99Ms = perfState.sessionP99Fps = perfState.sessionP999Ms = perfState.sessionP999Fps = 0;

  perfState.currentFps = perfState.onePercentLowFps = perfState.smoothedFps = 60;
  perfState.currentFrameDelta = 16.6;
  perfState.currentGpuGapMs = perfState.currentGapMs = perfState.currentRafDelayMs = perfState.currentUnmeasuredLoopMs = perfState.currentExecTotalMs = perfState.currentLoopTotalMs = perfState.smoothedGpuWaitMs = 0;
  perfState.smoothedExecMs = 4.0;
  perfState.slowestPhasesText = 'FG 0.0ms | PLAYERS 0.0ms';

  perfState.loafCount = perfState.loafTotalDurationMs = perfState.loafTotalBlockingMs = perfState.loafTotalStyleLayoutMs = 0;
  perfState.loafEntries.length = 0;

  perfState.memorySupported = false;
  perfState.heapCurrentMB = perfState.heapPeakMB = perfState.heapPrevMB = perfState.heapAllocSumMB = 0;
  perfState.heapFirstMB = -1;
  perfState.heapChanged = false;
  perfState.heapSampleCount = 0;
  perfState.heapFirstSampleTimeMs = perfState.heapLastSampleTimeMs = perfState.gcCount = perfState.gcTotalFreedMB = perfState.lastGcFreedMB = 0;
  perfState.lastGcFrame = -999;

  const pf = perfState.prevFrame;
  pf.valid = false;
  pf.timeSec = pf.loopTotalMs = pf.jsExec = 0;
  pf.updateMs = pf.bgMs = pf.fgMs = pf.playersMs = pf.fxMs = pf.hudMs = 0;
  pf.upd_aiMs = pf.upd_physMs = pf.upd_ragMs = pf.upd_projMs = pf.upd_otherMs = 0;

  perfState.spikes.length = 0;
  perfState.lastSpikeTimeMs = 0;
  perfState.lastRecentSpike = perfState.lastSnapshot = null;
}

/**
 * Resetuje czas startu rundy przy rozpoczęciu nowego meczu.
 * Pełny reset sesji uruchomi się przy najbliższej klatce PLAYING,
 * aby raport po zakończeniu meczu w lobby pozostał czytelny do startu kolejnej rundy.
 */
export function notifyRoundStart() {
  perfState.roundStartTime = performance.now();
  perfState.lastSpikeTimeMs = 0;
  perfState.lastRecentSpike = null;
  perfState.pendingRoundReset = true;
}

/**
 * Inicjalizacja automatycznej aktywacji wyłącznie z parametrów URL (?perf=1 / ?debug=1 / ?aiTest=1).
 * Domyślnie licznik FPS i przycisk kopiowania logów są ukryte i włączane w panelu DEV.
 */
export function initMobilePerfMonitor() {
  if (typeof window === 'undefined') return;

  let shouldEnable = false;
  try {
    const params = new URLSearchParams(window.location.search);
    if (params.get('perf') === '1' || params.get('debug') === '1' || params.get('aiTest') === '1') {
      shouldEnable = true;
    } else if (window.localStorage) {
      window.localStorage.removeItem('mobile_perf_monitor');
    }
  } catch (_) {}

  if (shouldEnable) {
    setPerfMonitorEnabled(true);
  }

  initLoafObserver();
  initMobilePerfCopyButton();
}

/**
 * Bezpieczne wykrycie i podpięcie observera Long Animation Frame (Chrome Android 123+)
 */
function isLoafSupported() {
  try {
    if (typeof PerformanceObserver === 'undefined') return false;
    const types = PerformanceObserver.supportedEntryTypes;
    return Array.isArray(types) && types.includes('long-animation-frame');
  } catch (_) {
    return false;
  }
}

function shortenScriptUrl(rawUrl) {
  if (!rawUrl || typeof rawUrl !== 'string') return 'inline';
  const clean = rawUrl.split('?')[0].split('#')[0];
  const slashIdx = clean.lastIndexOf('/');
  const base = slashIdx >= 0 ? clean.slice(slashIdx + 1) : clean;
  return base || 'inline';
}

function shortenInvoker(rawInvoker) {
  if (!rawInvoker || typeof rawInvoker !== 'string') return '';
  const clean = rawInvoker.replace(/https?:\/\/[^/\s]+/g, '').trim();
  return clean.length > 48 ? `${clean.slice(0, 45)}...` : clean;
}

function handleLoafEntry(entry) {
  if (!perfState.enabled || !entry) return;
  const duration = Number(entry.duration) || 0;
  if (duration < 50) return;

  const startTime = Number(entry.startTime) || 0;
  const renderStart = Number(entry.renderStart) || 0;
  const styleAndLayoutStart = Number(entry.styleAndLayoutStart) || 0;
  const blockingDuration = Math.max(0, Number(entry.blockingDuration) || 0);

  const workMs = renderStart > 0 ? Math.max(0, renderStart - startTime) : duration;
  const styleAndLayoutMs = styleAndLayoutStart > 0
    ? Math.max(0, (startTime + duration) - styleAndLayoutStart)
    : 0;
  const renderGapMs = (renderStart > 0 && styleAndLayoutStart > 0)
    ? Math.max(0, styleAndLayoutStart - renderStart)
    : Math.max(0, duration - workMs - styleAndLayoutMs);

  perfState.loafCount++;
  perfState.loafTotalDurationMs += duration;
  perfState.loafTotalBlockingMs += blockingDuration;
  perfState.loafTotalStyleLayoutMs += styleAndLayoutMs;

  const scripts = [];
  if (Array.isArray(entry.scripts) && entry.scripts.length > 0) {
    const sortedScripts = entry.scripts
      .filter((s) => s && (Number(s.duration) || 0) >= 0)
      .slice()
      .sort((a, b) => (Number(b.duration) || 0) - (Number(a.duration) || 0));

    const limit = Math.min(MAX_LOAF_SCRIPTS, sortedScripts.length);
    for (let i = 0; i < limit; i++) {
      const s = sortedScripts[i];
      scripts.push({
        sourceFile: shortenScriptUrl(s.sourceURL),
        fn: s.sourceFunctionName || '(anon)',
        invoker: shortenInvoker(s.invoker),
        invokerType: s.invokerType || '',
        duration: Number((Number(s.duration) || 0).toFixed(1)),
        forcedStyleAndLayoutDuration: Number((Number(s.forcedStyleAndLayoutDuration) || 0).toFixed(1))
      });
    }
  }

  const refNow = startTime > 0 ? startTime : (perfState.lastDrawEndTime || 0);
  const roundTimeSec = perfState.roundStartTime > 0
    ? Math.max(0, (refNow - perfState.roundStartTime) / 1000)
    : 0;

  const record = {
    roundTimeSec: Number(roundTimeSec.toFixed(1)),
    duration: Number(duration.toFixed(1)),
    blockingDuration: Number(blockingDuration.toFixed(1)),
    workMs: Number(workMs.toFixed(1)),
    renderGapMs: Number(renderGapMs.toFixed(1)),
    styleAndLayoutMs: Number(styleAndLayoutMs.toFixed(1)),
    scripts
  };

  perfState.loafEntries.push(record);
  if (perfState.loafEntries.length > MAX_LOAF_ENTRIES) {
    let minIdx = 0;
    let minDur = perfState.loafEntries[0].duration;
    for (let i = 1; i < perfState.loafEntries.length; i++) {
      if (perfState.loafEntries[i].duration < minDur) {
        minDur = perfState.loafEntries[i].duration;
        minIdx = i;
      }
    }
    perfState.loafEntries.splice(minIdx, 1);
  }
}

export function initLoafObserver(forceReinit = false) {
  if (forceReinit && perfState.loafObserver) {
    try {
      perfState.loafObserver.disconnect();
    } catch (_) {}
    perfState.loafObserver = null;
  }
  if (perfState.loafObserver) return perfState.loafSupported;

  const supported = isLoafSupported();
  perfState.loafSupported = supported;
  if (!supported) return false;

  try {
    const obs = new PerformanceObserver((list) => {
      if (!list || typeof list.getEntries !== 'function') return;
      const entries = list.getEntries();
      for (let i = 0; i < entries.length; i++) {
        handleLoafEntry(entries[i]);
      }
    });
    obs.observe({ type: 'long-animation-frame', buffered: false });
    perfState.loafObserver = obs;
    return true;
  } catch (_) {
    perfState.loafSupported = false;
    perfState.loafObserver = null;
    return false;
  }
}

/**
 * Lekki, bezalokacyjny odczyt sterty JS (Chrome/Android performance.memory)
 */
function sampleMemory(now) {
  let usedMB = -1;
  try {
    if (typeof performance !== 'undefined' && performance.memory && typeof performance.memory.usedJSHeapSize === 'number') {
      const bytes = performance.memory.usedJSHeapSize;
      if (Number.isFinite(bytes) && bytes >= 0) {
        usedMB = bytes / BYTES_PER_MB;
      }
    }
  } catch (_) {
    usedMB = -1;
  }

  if (usedMB < 0) {
    perfState.memorySupported = false;
    return;
  }

  perfState.memorySupported = true;
  perfState.heapCurrentMB = usedMB;
  perfState.heapSampleCount++;
  if (perfState.heapFirstMB < 0) {
    perfState.heapFirstMB = usedMB;
  } else if (usedMB !== perfState.heapFirstMB) {
    perfState.heapChanged = true;
  }
  if (usedMB > perfState.heapPeakMB) {
    perfState.heapPeakMB = usedMB;
  }
  if (perfState.heapFirstSampleTimeMs === 0) {
    perfState.heapFirstSampleTimeMs = now;
  }
  if (perfState.heapPrevMB > 0) {
    const diff = usedMB - perfState.heapPrevMB;
    if (diff > 0) {
      perfState.heapAllocSumMB += diff;
    } else if (-diff >= GC_DROP_THRESHOLD_MB) {
      const freed = -diff;
      perfState.gcCount++;
      perfState.gcTotalFreedMB += freed;
      perfState.lastGcFrame = perfState.frameCount;
      perfState.lastGcFreedMB = freed;
    }
  }
  perfState.heapPrevMB = usedMB;
  perfState.heapLastSampleTimeMs = now;
}

/**
 * Rozpoczęcie nowej klatki w pętli gry loop(now) (ZERO alokacji)
 */
export function beginFrame(now) {
  if (!perfState.enabled) return;

  if (perfState.pendingRoundReset) {
    const gs = (typeof window !== 'undefined' && window.GAME_STATE && window.GAME_STATE.current) || '';
    if (gs === 'PLAYING') {
      reset();
    }
  }

  const tNow = (typeof now === 'number' && now > 0) ? now : performance.now();
  const wallNow = performance.now();
  perfState.frameCount++;
  perfState.lastFrameWallStart = wallNow;
  perfState.currentRafDelayMs = Math.max(0, wallNow - tNow);
  perfState.hasMeasuredDelta = false;

  if (perfState.lastFrameTime > 0) {
    const delta = tNow - perfState.lastFrameTime;
    perfState.currentFrameDelta = delta;

    if (delta > 0) {
      perfState.hasMeasuredDelta = true;
      const rawFps = 1000 / delta;
      perfState.currentFps = rawFps;

      // Zapis do bufora pierścieniowego
      perfState.frameDeltas[perfState.deltaIndex] = delta;
      perfState.deltaIndex = (perfState.deltaIndex + 1) % RING_BUFFER_SIZE;
      if (perfState.deltaCount < RING_BUFFER_SIZE) {
        perfState.deltaCount++;
      }

      // 1% Low FPS (okno) obliczany co 15 klatek bez alokacji
      if (perfState.frameCount % 15 === 0 && perfState.deltaCount >= 10) {
        calculateOnePercentLow();
      }

      // Wygładzanie FPS do wskaźnika
      perfState.smoothedFps = perfState.smoothedFps * 0.9 + rawFps * 0.1;
    }

    // Obliczanie GPU Gap na tym samym zegarze ściennym (wallNow - lastDrawEndTime)
    // oraz zachowanie kompatybilności gdy brak lastDrawEndTime
    if (perfState.lastDrawEndTime > 0) {
      const timeSinceLastDraw = Math.max(wallNow - perfState.lastDrawEndTime, tNow - perfState.lastDrawEndTime);
      perfState.currentGpuGapMs = Math.max(0, timeSinceLastDraw - 16.66);
      perfState.smoothedGpuWaitMs = perfState.smoothedGpuWaitMs * 0.85 + perfState.currentGpuGapMs * 0.15;
    }
  }

  perfState.lastFrameTime = tNow;

  // Zerowanie czasów bieżącej klatki
  const ct = perfState.currentTimings;
  ct.updateMs = ct.upd_aiMs = ct.upd_physMs = ct.upd_ragMs = ct.upd_projMs = ct.upd_otherMs = 0;
  ct.bgMs = ct.fgMs = ct.playersMs = ct.fxMs = ct.hudMs = 0;
  ct.fx_obstaclesMs = ct.fx_particlesMs = ct.fx_decalsMs = ct.fx_bulletsMs = ct.fx_projectilesMs = 0;
  ct.fx_jetpackMs = ct.fx_goreMs = ct.fx_pickupsMs = ct.fx_zombiesMs = ct.fx_hazardsMs = 0;
  ct.fx_miscMs = ct.fx_lightingMs = ct.fx_vignetteMs = 0;
}

/**
 * Rozpoczęcie pomiaru wybranego etapu
 */
export function beginSection(name) {
  if (!perfState.enabled) return;
  perfState.sectionStarts[name] = performance.now();
}

/**
 * Zakończenie pomiaru wybranego etapu
 */
export function endSection(name) {
  if (!perfState.enabled) return;
  const start = perfState.sectionStarts[name];
  if (start > 0) {
    const elapsed = performance.now() - start;
    const key = name.endsWith('Ms') ? name : `${name}Ms`;
    perfState.currentTimings[key] = (perfState.currentTimings[key] || 0) + elapsed;
    if (name.startsWith('fx_')) {
      perfState.currentTimings.fxMs = (perfState.currentTimings.fxMs || 0) + elapsed;
    }
    perfState.sectionStarts[name] = 0;
  }
}

/**
 * Zapisuje bezalokacyjnie rozbicie czasu update() dla bieżącej klatki
 */
export function recordUpdTimings(aiMs, physMs, ragMs, projMs, otherMs) {
  if (!perfState.enabled) return;
  const ct = perfState.currentTimings;
  ct.upd_aiMs += aiMs > 0 ? aiMs : 0;
  ct.upd_physMs += physMs > 0 ? physMs : 0;
  ct.upd_ragMs += ragMs > 0 ? ragMs : 0;
  ct.upd_projMs += projMs > 0 ? projMs : 0;
  ct.upd_otherMs += otherMs > 0 ? otherMs : 0;
}

/**
 * Bezalokacyjne wyznaczenie 2 najwolniejszych etapów klatki do mini-HUD
 */
function updateSlowestPhasesText(t) {
  let max1 = t.updateMs;
  let name1 = 'UPDATE';
  let max2 = -1;
  let name2 = 'BG';

  if (t.bgMs >= max1) { max2 = max1; name2 = name1; max1 = t.bgMs; name1 = 'BG'; }
  else if (t.bgMs > max2) { max2 = t.bgMs; name2 = 'BG'; }

  if (t.fgMs >= max1) { max2 = max1; name2 = name1; max1 = t.fgMs; name1 = 'FG'; }
  else if (t.fgMs > max2) { max2 = t.fgMs; name2 = 'FG'; }

  if (t.playersMs >= max1) { max2 = max1; name2 = name1; max1 = t.playersMs; name1 = 'PLAYERS'; }
  else if (t.playersMs > max2) { max2 = t.playersMs; name2 = 'PLAYERS'; }

  if (t.fxMs >= max1) { max2 = max1; name2 = name1; max1 = t.fxMs; name1 = 'FX'; }
  else if (t.fxMs > max2) { max2 = t.fxMs; name2 = 'FX'; }

  if (t.hudMs >= max1) { max2 = max1; name2 = name1; max1 = t.hudMs; name1 = 'HUD'; }
  else if (t.hudMs > max2) { max2 = t.hudMs; name2 = 'HUD'; }

  perfState.slowestPhasesText = `${name1} ${max1.toFixed(1)}ms | ${name2} ${max2.toFixed(1)}ms`;
}

/**
 * Zapisuje klatkę do histogramu oraz bezstratnych liczników zacięć (ZERO alokacji)
 */
function recordSessionFrameStats(delta, now) {
  const bucket = delta >= 255 ? 255 : (delta > 0 ? Math.floor(delta) : 0);
  perfState.frameHistogram[bucket]++;
  perfState.histogramTotalFrames++;

  if (delta > perfState.maxDeltaMs) {
    perfState.maxDeltaMs = delta;
  }

  if (delta >= SPIKE_THRESHOLD_MS) {
    perfState.totalSpikesAll++;
    perfState.totalSpikeTimeMs += delta;

    if (delta < 50) {
      perfState.spikes26to50++;
    } else if (delta < 100) {
      perfState.spikes50to100++;
    } else if (delta < 150) {
      perfState.spikes100to150++;
    } else {
      perfState.spikesOver150++;
    }

    if (perfState.lastAnySpikeTimeMs > 0) {
      const intervalMs = now - perfState.lastAnySpikeTimeMs;
      if (intervalMs >= 0) {
        perfState.spikeIntervalSumMs += intervalMs;
        perfState.spikeIntervalCount++;
        perfState.avgSpikeIntervalSec = (perfState.spikeIntervalSumMs / perfState.spikeIntervalCount) / 1000;
      }
    }
    perfState.lastAnySpikeTimeMs = now;
  }
}

function storePrevFrameSnapshot(now, loopTotalMs, execTotal, t) {
  const pf = perfState.prevFrame;
  pf.valid = true;
  pf.timeSec = perfState.roundStartTime > 0 ? Math.max(0, (now - perfState.roundStartTime) / 1000) : 0;
  pf.loopTotalMs = loopTotalMs;
  pf.jsExec = execTotal;
  pf.updateMs = t.updateMs;
  pf.bgMs = t.bgMs;
  pf.fgMs = t.fgMs;
  pf.playersMs = t.playersMs;
  pf.fxMs = t.fxMs;
  pf.hudMs = t.hudMs;
  pf.upd_aiMs = Number.isFinite(t.upd_aiMs) ? t.upd_aiMs : 0;
  pf.upd_physMs = Number.isFinite(t.upd_physMs) ? t.upd_physMs : 0;
  pf.upd_ragMs = Number.isFinite(t.upd_ragMs) ? t.upd_ragMs : 0;
  pf.upd_projMs = Number.isFinite(t.upd_projMs) ? t.upd_projMs : 0;
  pf.upd_otherMs = Number.isFinite(t.upd_otherMs) ? t.upd_otherMs : 0;
}

/**
 * Zakończenie klatki po wykonaniu draw() (ZERO alokacji w normalnych klatkach)
 */
export function endFrame(loopTotalMsArg = 0) {
  if (!perfState.enabled) return;

  const now = performance.now();
  perfState.lastDrawEndTime = now;

  const t = perfState.currentTimings;
  const execTotal = t.updateMs + t.bgMs + t.fgMs + t.playersMs + t.fxMs + t.hudMs;
  const loopWallMs = perfState.lastFrameWallStart > 0 ? Math.max(0, now - perfState.lastFrameWallStart) : execTotal;
  const loopTotalMs = (typeof loopTotalMsArg === 'number' && loopTotalMsArg > 0) ? Math.max(loopTotalMsArg, loopWallMs) : loopWallMs;
  perfState.currentExecTotalMs = execTotal;
  perfState.currentLoopTotalMs = loopTotalMs;
  perfState.currentGapMs = Math.max(0, perfState.currentFrameDelta - execTotal);
  perfState.currentUnmeasuredLoopMs = Math.max(0, loopTotalMs - execTotal);
  perfState.smoothedExecMs = perfState.smoothedExecMs * 0.85 + execTotal * 0.15;

  // Bezalokacyjne wyznaczenie 2 najwolniejszych etapów dla mini-HUD
  updateSlowestPhasesText(t);

  // Monitorowanie zmiany stanu rundy
  const currentGameState = (typeof window !== 'undefined' && window.GAME_STATE && window.GAME_STATE.current) || '';
  if (currentGameState === 'PLAYING' && perfState.lastGameState !== 'PLAYING') {
    perfState.roundStartTime = now;
  }
  perfState.lastGameState = currentGameState;

  const roundElapsedMs = (perfState.roundStartTime > 0) ? (now - perfState.roundStartTime) : 0;
  const inActiveMeasure = (currentGameState === 'PLAYING' && roundElapsedMs >= 2000);
  const effectiveDeltaMs = perfState.hasMeasuredDelta ? perfState.currentFrameDelta : 0;
  const worstMs = Math.max(effectiveDeltaMs, loopTotalMs);
  const isSelfStall = (loopTotalMs >= SPIKE_THRESHOLD_MS);
  const isSpikeFrame = (inActiveMeasure && worstMs >= SPIKE_THRESHOLD_MS);

  // Próbkowanie pamięci JS (Chrome): na starcie rundy, co 15 klatek oraz przy każdej ścince >= 26 ms
  if (perfState.frameCount === 1 || perfState.frameCount % 15 === 0 || isSpikeFrame) {
    sampleMemory(now);
  }

  // Bezstratny histogram i liczniki zacięć (PRZED jakimkolwiek throttle 500 ms)
  if (inActiveMeasure && perfState.hasMeasuredDelta) {
    recordSessionFrameStats(perfState.currentFrameDelta, now);
    if (perfState.frameCount % 60 === 0) {
      updateSessionPercentiles();
    }
  }

  // Detekcja zacięcia (Lag Spike Recorder — TOP 20 z throttle 500 ms)
  // Uwzględnia zarówno ciężką bieżącą klatkę (loopTotalMs >= 26ms) jak i dużą deltę po klatce N-1.
  if (isSpikeFrame) {
    recordLagSpike(now, worstMs, isSelfStall);
  }

  // Zapisujemy lastTimings tylko gdy klatka wykonała rzeczywiste rysowanie/fizykę
  if (execTotal > 0) {
    Object.assign(perfState.lastTimings, t);
    if (perfState.frameCount % 60 === 0) {
      perfState.lastSnapshot = createSnapshotEntry(now, t);
    }
  }

  // Skalarny zapis zakończonej klatki jako N-1 dla następnej klatki (ZERO alokacji)
  storePrevFrameSnapshot(now, loopTotalMs, execTotal, t);
}

/**
 * Tworzy pełny obiekt kontekstu wydajnościowego z licznikami obiektów
 */
function createSnapshotEntry(now, timingSource) {
  const delta = perfState.currentFrameDelta;
  const fps = perfState.currentFps;
  const execTotal = perfState.currentExecTotalMs;
  const gpuGap = perfState.currentGpuGapMs;
  const isStallFrame = (execTotal === 0);

  const curArenaId = (typeof window !== 'undefined' && (window.activeArenaId || (window.getActiveArena && window.getActiveArena()?.id))) || 'arena-3';
  const cam = (typeof window !== 'undefined' && window.camera) ? window.camera : { x: 0, y: 0, zoom: 1 };
  const p = (typeof window !== 'undefined' && window.player) ? window.player : { x: 0, y: 0, hp: 100 };

  // Liczniki aktywnych obiektów
  const bList = (typeof window !== 'undefined' && Array.isArray(window.bullets)) ? window.bullets : bullets;
  const bpList = (typeof window !== 'undefined' && Array.isArray(window.bulletParticles)) ? window.bulletParticles : bulletParticles;
  const bhList = (typeof window !== 'undefined' && Array.isArray(window.bulletHoles)) ? window.bulletHoles : bulletHoles;
  const bloodList = (typeof window !== 'undefined' && Array.isArray(window.bloodParticles)) ? window.bloodParticles : bloodParticles;
  const decalList = (typeof window !== 'undefined' && Array.isArray(window.bloodDecals)) ? window.bloodDecals : bloodDecals;
  const rubbleList = (typeof window !== 'undefined' && Array.isArray(window.rubbleParticles)) ? window.rubbleParticles : rubbleParticles;
  const craterList = (typeof window !== 'undefined' && Array.isArray(window.explosionCraters)) ? window.explosionCraters : explosionCraters;

  const stoneDebris = (typeof window !== 'undefined' && Array.isArray(window.STONE_DEBRIS)) ? window.STONE_DEBRIS.length : 0;
  const waterSplashes = (typeof window !== 'undefined' && Array.isArray(window.ARENA_3_WATER_SPLASHES)) ? window.ARENA_3_WATER_SPLASHES.length : 0;
  const splinters = (typeof window !== 'undefined' && Array.isArray(window.BRIDGE_SPLINTERS)) ? window.BRIDGE_SPLINTERS.length : 0;

  // Zliczanie botów widocznych w kadrze
  let botsInView = 0;
  const allBots = (typeof window !== 'undefined' && typeof window.getActiveBots === 'function')
    ? window.getActiveBots()
    : ((typeof window !== 'undefined' && Array.isArray(window.bots)) ? window.bots : []);

  const camL = cam.x - 40;
  const camR = cam.x + ((typeof window !== 'undefined' ? window.innerWidth : 1920) / (cam.zoom || 0.6)) + 40;
  const camT = cam.y - 40;
  const camB = cam.y + ((typeof window !== 'undefined' ? window.innerHeight : 1080) / (cam.zoom || 0.6)) + 40;

  for (const b of allBots) {
    if (b && !b.isDead && b.x >= camL && b.x <= camR && b.y >= camT && b.y <= camB) {
      botsInView++;
    }
  }

  // Stan Areny (Arena 1: telemetria potoku GPU, Arena 3: most i pylony, Arena 4: pas orbitalny)
  let bridgeStatus = 'N/A';
  if (curArenaId.includes('arena-1') || curArenaId.includes('ARENA_1')) {
    if (typeof window !== 'undefined' && typeof window.getArena1PerfTelemetry === 'function') {
      const a1 = window.getArena1PerfTelemetry();
      bridgeStatus = a1?.summary || 'ARENA_1';
    }
  } else if (curArenaId.includes('arena-4') || curArenaId.includes('ARENA_4')) {
    if (typeof window !== 'undefined' && typeof window.getArena4PerfTelemetry === 'function') {
      const a4 = window.getArena4PerfTelemetry();
      bridgeStatus = a4?.summary || `zoom=${(cam.zoom || 1).toFixed(3)}`;
    } else {
      bridgeStatus = `zoom=${(cam.zoom || 1).toFixed(3)}`;
    }
  } else if (curArenaId.includes('arena-3') || curArenaId.includes('ARENA_3')) {
    const pylons = (typeof window !== 'undefined' && window.ARENA_3_PYLONS) ? window.ARENA_3_PYLONS : null;
    const bridgeBlocks = (typeof window !== 'undefined' && Array.isArray(window.ARENA_3_BRIDGE_BLOCKS)) ? window.ARENA_3_BRIDGE_BLOCKS : [];
    const rampBlocks = (typeof window !== 'undefined' && Array.isArray(window.ARENA_3_RAMP_BLOCKS)) ? window.ARENA_3_RAMP_BLOCKS : [];

    const leftPylon = pylons?.left?.intact ? 'OK' : 'BROKEN';
    const rightPylon = pylons?.right?.intact ? 'OK' : 'BROKEN';
    const brokenBridge = bridgeBlocks.filter(b => b && !b.intact).length;
    const brokenRamp = rampBlocks.filter(b => b && !b.intact).length;

    bridgeStatus = `Pylony: L=${leftPylon}, R=${rightPylon} | Zniszczone belki: most=${brokenBridge}/${bridgeBlocks.length}, rampy=${brokenRamp}/${rampBlocks.length}`;
  }

  return {
    timeSec: ((now - (perfState.roundStartTime || now)) / 1000).toFixed(1),
    arenaId: curArenaId,
    fps: Number(fps.toFixed(1)),
    frameDeltaMs: Number(delta.toFixed(1)),
    loopTotalMs: Number(perfState.currentLoopTotalMs.toFixed(1)),
    execTotalMs: Number(execTotal.toFixed(1)),
    gpuGapMs: Number(gpuGap.toFixed(1)),
    gapMs: Number(perfState.currentGapMs.toFixed(1)),
    rafDelayMs: Number(perfState.currentRafDelayMs.toFixed(1)),
    unmeasuredLoopMs: Number(perfState.currentUnmeasuredLoopMs.toFixed(1)),
    isStallFrame,
    selfStall: false,
    prevFrameSummary: '',
    cam: { x: Math.round(cam.x), y: Math.round(cam.y) },
    player: { x: Math.round(p.x), y: Math.round(p.y), hp: Math.round(p.hp || 0) },
    timings: {
      updateMs: Number(timingSource.updateMs.toFixed(1)),
      bgMs: Number(timingSource.bgMs.toFixed(1)),
      fgMs: Number(timingSource.fgMs.toFixed(1)),
      playersMs: Number(timingSource.playersMs.toFixed(1)),
      fxMs: Number(timingSource.fxMs.toFixed(1)),
      hudMs: Number(timingSource.hudMs.toFixed(1))
    },
    updBreakdown: {
      ai: Number((Number.isFinite(timingSource.upd_aiMs) ? timingSource.upd_aiMs : 0).toFixed(1)),
      phys: Number((Number.isFinite(timingSource.upd_physMs) ? timingSource.upd_physMs : 0).toFixed(1)),
      rag: Number((Number.isFinite(timingSource.upd_ragMs) ? timingSource.upd_ragMs : 0).toFixed(1)),
      proj: Number((Number.isFinite(timingSource.upd_projMs) ? timingSource.upd_projMs : 0).toFixed(1)),
      other: Number((Number.isFinite(timingSource.upd_otherMs) ? timingSource.upd_otherMs : 0).toFixed(1))
    },
    fxBreakdown: {
      obst: Number((timingSource.fx_obstaclesMs || 0).toFixed(1)),
      part: Number((timingSource.fx_particlesMs || 0).toFixed(1)),
      decal: Number((timingSource.fx_decalsMs || 0).toFixed(1)),
      bul: Number((timingSource.fx_bulletsMs || 0).toFixed(1)),
      proj: Number((timingSource.fx_projectilesMs || 0).toFixed(1)),
      jet: Number((timingSource.fx_jetpackMs || 0).toFixed(1)),
      gore: Number((timingSource.fx_goreMs || 0).toFixed(1)),
      pick: Number((timingSource.fx_pickupsMs || 0).toFixed(1)),
      haz: Number((timingSource.fx_hazardsMs || 0).toFixed(1)),
      zomb: Number((timingSource.fx_zombiesMs || 0).toFixed(1)),
      misc: Number((timingSource.fx_miscMs || 0).toFixed(1)),
      light: Number((timingSource.fx_lightingMs || 0).toFixed(1)),
      vig: Number((timingSource.fx_vignetteMs || 0).toFixed(1))
    },
    objects: {
      bullets: bList ? bList.length : 0,
      bulletParticles: bpList ? bpList.length : 0,
      bulletHoles: bhList ? bhList.length : 0,
      blood: bloodList ? bloodList.length : 0,
      bloodDecals: decalList ? decalList.length : 0,
      barrels: (hazardsState && Array.isArray(hazardsState.barrels)) ? hazardsState.barrels.length : 0,
      acidPools: (hazardsState && Array.isArray(hazardsState.acidPools)) ? hazardsState.acidPools.length : 0,
      zombiesActive: (zombieState && Array.isArray(zombieState.zombies)) ? zombieState.zombies.length : 0,
      zombieCorpses: (zombieState && Array.isArray(zombieState.corpses)) ? zombieState.corpses.length : 0,
      rubble: rubbleList ? rubbleList.length : 0,
      craters: craterList ? craterList.length : 0,
      gibs: (headGibs ? headGibs.length : 0) + (bodyGibs ? bodyGibs.length : 0),
      droppedGore: droppedGoreWeapons ? droppedGoreWeapons.length : 0,
      droppedPickups: pickupState?.droppedWeapons ? pickupState.droppedWeapons.length : 0,
      lights: lightingState?.activeLights ? lightingState.activeLights.length : 0,
      casings: bulletCasings ? bulletCasings.length : 0,
      stoneDebris,
      waterSplashes,
      splinters,
      botsInView
    },
    bridgeStatus
  };
}

function formatPrevFrameSummary(pf) {
  if (!pf || !pf.valid) return '';
  return `PrevFrame: total=${pf.loopTotalMs.toFixed(1)}ms, js=${pf.jsExec.toFixed(1)}ms [upd=${pf.updateMs.toFixed(1)}, ai=${pf.upd_aiMs.toFixed(1)}, bg=${pf.bgMs.toFixed(1)}, pl=${pf.playersMs.toFixed(1)}, fx=${pf.fxMs.toFixed(1)}, hud=${pf.hudMs.toFixed(1)}]`;
}

/**
 * Rejestruje szczegółowy zrzut kontekstu zacięcia (Lag Spike)
 */
function recordLagSpike(now, worstMs = 0, isSelfStall = false) {
  const isStallFrame = !isSelfStall && (perfState.currentExecTotalMs === 0);
  const timingSource = isStallFrame ? perfState.lastTimings : perfState.currentTimings;

  // Grupowanie / throttle: zapisujemy zdarzenie max raz na 500ms
  // Jeśli w oknie 500ms wystąpi gorszy lag lub prawdziwa ciężka klatka (selfStall), zachowujemy jej podział faz
  const timeSinceLastSpike = now - perfState.lastSpikeTimeMs;
  const isWithinWindow = timeSinceLastSpike < 500 && perfState.lastRecentSpike !== null;

  const spikeEntry = createSnapshotEntry(now, timingSource);
  spikeEntry.selfStall = !!isSelfStall;
  spikeEntry.isStallFrame = isStallFrame;
  if (isSelfStall && worstMs > spikeEntry.frameDeltaMs) {
    spikeEntry.frameDeltaMs = Number(worstMs.toFixed(1));
    if (worstMs > 0) spikeEntry.fps = Number((1000 / worstMs).toFixed(1));
  }
  if (!isSelfStall && perfState.currentLoopTotalMs < 20 && perfState.prevFrame.valid) {
    spikeEntry.prevFrameSummary = formatPrevFrameSummary(perfState.prevFrame);
  }
  const gcLikely = perfState.memorySupported && (perfState.frameCount - perfState.lastGcFrame <= 1) && perfState.lastGcFreedMB >= GC_DROP_THRESHOLD_MB;
  spikeEntry.gcLikely = gcLikely;
  spikeEntry.gcFreedMB = gcLikely ? Number(perfState.lastGcFreedMB.toFixed(1)) : 0;
  perfState.lastSnapshot = spikeEntry;

  if (isWithinWindow && perfState.lastRecentSpike) {
    const prev = perfState.lastRecentSpike;
    if (spikeEntry.selfStall && !prev.selfStall) {
      // Zastąp lekką klatkę N prawdziwą ciężką klatką N-1
      const maxDelta = Math.max(prev.frameDeltaMs, spikeEntry.frameDeltaMs);
      Object.assign(prev, spikeEntry);
      prev.frameDeltaMs = maxDelta;
    } else if (!spikeEntry.selfStall && prev.selfStall) {
      // Klatka N przyszła tuż po przechwyconej ciężkiej klatce N-1 — zachowaj podział faz z N-1!
      if (spikeEntry.frameDeltaMs > prev.frameDeltaMs) {
        prev.frameDeltaMs = spikeEntry.frameDeltaMs;
        prev.fps = spikeEntry.fps;
      }
      if (spikeEntry.gcLikely && !prev.gcLikely) {
        prev.gcLikely = true;
        prev.gcFreedMB = spikeEntry.gcFreedMB;
      }
    } else if (spikeEntry.frameDeltaMs > prev.frameDeltaMs) {
      Object.assign(prev, spikeEntry);
    } else if (spikeEntry.gcLikely && !prev.gcLikely) {
      prev.gcLikely = true;
      prev.gcFreedMB = spikeEntry.gcFreedMB;
    }
  } else {
    perfState.spikes.push(spikeEntry);
    perfState.lastRecentSpike = spikeEntry;
    perfState.lastSpikeTimeMs = now;
    if (perfState.spikes.length > MAX_RECORDED_SPIKES) {
      // Zachowaj 20 najgorszych zacięć (usuń to z najmniejszą deltą)
      let minIdx = 0;
      let minDelta = perfState.spikes[0].frameDeltaMs;
      for (let i = 1; i < perfState.spikes.length; i++) {
        if (perfState.spikes[i].frameDeltaMs < minDelta) {
          minDelta = perfState.spikes[i].frameDeltaMs;
          minIdx = i;
        }
      }
      if (perfState.spikes[minIdx] === perfState.lastRecentSpike) {
        perfState.lastRecentSpike = null;
      }
      perfState.spikes.splice(minIdx, 1);
    }
  }
}

/**
 * Wyznacza percentyl czasu klatki z prealokowanego histogramu (zero alokacji)
 */
function getPercentileMsFromHistogram(percentile) {
  const total = perfState.histogramTotalFrames;
  if (total <= 0) return 0;
  const target = Math.max(1, Math.ceil(total * percentile));
  const hist = perfState.frameHistogram;
  let cum = 0;
  for (let i = 0; i < HISTOGRAM_BUCKETS; i++) {
    cum += hist[i];
    if (cum >= target) {
      if (i === HISTOGRAM_BUCKETS - 1) {
        return Math.max(255, Math.round(perfState.maxDeltaMs));
      }
      return i;
    }
  }
  return Math.round(perfState.maxDeltaMs);
}

function updateSessionPercentiles() {
  if (perfState.histogramTotalFrames <= 0) {
    perfState.sessionP95Ms = 0;
    perfState.sessionP95Fps = 0;
    perfState.sessionP99Ms = 0;
    perfState.sessionP99Fps = 0;
    perfState.sessionP999Ms = 0;
    perfState.sessionP999Fps = 0;
    return;
  }
  const p95 = getPercentileMsFromHistogram(0.95);
  const p99 = getPercentileMsFromHistogram(0.99);
  const p999 = getPercentileMsFromHistogram(0.999);
  perfState.sessionP95Ms = p95;
  perfState.sessionP95Fps = p95 > 0 ? Number((1000 / p95).toFixed(1)) : 0;
  perfState.sessionP99Ms = p99;
  perfState.sessionP99Fps = p99 > 0 ? Number((1000 / p99).toFixed(1)) : 0;
  perfState.sessionP999Ms = p999;
  perfState.sessionP999Fps = p999 > 0 ? Number((1000 / p999).toFixed(1)) : 0;
}

/**
 * Oblicza bieżący 1% Low FPS (okno kroczące 120 klatek) na prealokowanym buforze (zero alokacji)
 */
function calculateOnePercentLow() {
  const n = perfState.deltaCount;
  if (n < 5) return;
  const scratch = perfState.deltaSortScratch;
  for (let i = 0; i < n; i++) {
    scratch[i] = perfState.frameDeltas[i];
  }
  const view = scratch.subarray(0, n);
  view.sort();
  const p99Index = Math.min(n - 1, Math.floor(n * 0.99));
  const p99Delta = view[p99Index];
  if (p99Delta > 0) {
    perfState.onePercentLowFps = Math.round(1000 / p99Delta);
  }
}

/**
 * Renderuje kompaktowy mini-HUD w lewym górnym rogu ekranu (poniżej paska HP)
 */
export function drawMobilePerfHUD(ctx) {
  if (!perfState.enabled || !ctx) return;

  ctx.save();
  ctx.setTransform(1, 0, 0, 1, 0, 0); // Bezwzględne współrzędne ekranu (niezależne od kamery)

  const hudX = 10;
  const hudY = 36; // Poniżej mobilnego paska HP/Armor (Y: 4..24)
  const hudW = 310;
  const hudH = 50;

  // Półprzezroczyste tło ze stonowanym obrysem
  ctx.fillStyle = 'rgba(10, 15, 26, 0.85)';
  ctx.strokeStyle = 'rgba(56, 189, 248, 0.45)';
  ctx.lineWidth = 1.2;

  if (typeof ctx.roundRect === 'function') {
    ctx.beginPath();
    ctx.roundRect(hudX, hudY, hudW, hudH, 6);
    ctx.fill();
    ctx.stroke();
  } else {
    ctx.fillRect(hudX, hudY, hudW, hudH);
    ctx.strokeRect(hudX, hudY, hudW, hudH);
  }

  // Kolor wskaźnika FPS
  const fps = Math.round(perfState.smoothedFps);
  const lowFps = perfState.onePercentLowFps;
  let fpsColor = '#4ade80'; // Zielony (>= 52 FPS)
  if (fps < 38) fpsColor = '#f87171'; // Czerwony (< 38 FPS)
  else if (fps < 52) fpsColor = '#facc15'; // Żółty (< 52 FPS)

  ctx.font = 'bold 11px monospace';
  ctx.textBaseline = 'top';

  // Linia 1: FPS, 1% Low, Czas JS, GPU Wait
  ctx.fillStyle = fpsColor;
  ctx.fillText(`FPS: ${fps} (1% LOW: ${lowFps})`, hudX + 8, hudY + 6);

  ctx.fillStyle = '#94a3b8';
  ctx.fillText(` | JS: ${perfState.smoothedExecMs.toFixed(1)}ms | GPU: ${perfState.smoothedGpuWaitMs.toFixed(1)}ms`, hudX + 138, hudY + 6);

  // Linia 2: Najwolniejsze etapy klatki
  ctx.fillStyle = '#cbd5e1';
  ctx.fillText(`NAJWOLNIEJSZE: ${perfState.slowestPhasesText}`, hudX + 8, hudY + 20);

  // Linia 3: Bezstratny licznik zacięć + zapisane TOP zrzuty
  const spikeCount = perfState.totalSpikesAll;
  ctx.fillStyle = (spikeCount === 0) ? '#4ade80' : ((spikeCount < 5) ? '#fbbf24' : '#f87171');
  ctx.fillText(`ZACIĘCIA (>=26ms): ${spikeCount} (TOP ${perfState.spikes.length}/${MAX_RECORDED_SPIKES})`, hudX + 8, hudY + 34);

  ctx.restore();
}

/**
 * Inicjalizuje przycisk HTML do kopiowania raportu FPS
 */
export function initMobilePerfCopyButton() {
  if (typeof document === 'undefined') return;

  let btn = document.getElementById('perf-copy-btn');
  if (!btn) {
    btn = document.createElement('button');
    btn.id = 'perf-copy-btn';
    btn.type = 'button';
    btn.textContent = 'KOPIUJ LOG FPS';
    btn.title = 'Skopiuj pełny raport wydajności mobilnej i zacięć klatek do schowka';

    btn.style.cssText = 'position:fixed;top:92px;left:10px;z-index:999999;min-width:120px;min-height:30px;padding:4px 10px;' +
      'background:rgba(15,23,42,0.88);color:#38bdf8;border:1.5px solid #0284c7;border-radius:6px;' +
      'font-family:monospace;font-size:11px;font-weight:700;letter-spacing:0.4px;' +
      'box-shadow:0 4px 12px rgba(0,0,0,0.5),0 0 10px rgba(56,189,248,0.35);' +
      'cursor:pointer;user-select:none;touch-action:manipulation;display:none';

    let lastCopyTriggerTime = 0;
    const handleCopy = (e) => {
      e.stopPropagation();
      e.preventDefault();
      const t = Date.now();
      if (t - lastCopyTriggerTime < 600) return;
      lastCopyTriggerTime = t;
      copyPerfReportToClipboard(btn);
    };

    btn.addEventListener('click', handleCopy);
    btn.addEventListener('touchend', handleCopy);

    document.body.appendChild(btn);
    perfState.copyBtnEl = btn;
  }

  syncCopyButtonVisibility();
}

/**
 * Synchronizuje widoczność przycisku kopiowania (tylko gdy PERF jest włączony i trwa rozgrywka)
 */
export function syncCopyButtonVisibility(gameStateOverride = null) {
  const btn = perfState.copyBtnEl || (typeof document !== 'undefined' && document.getElementById('perf-copy-btn'));
  if (!btn) return;
  const curState = gameStateOverride || (typeof window !== 'undefined' && window.GAME_STATE ? window.GAME_STATE.current : null);
  const inMatch = !curState || curState === 'PLAYING' || curState === 'PAUSED';
  btn.style.display = (perfState.enabled && inMatch) ? 'block' : 'none';
}

/**
 * Kopiuje wygenerowany raport tekstowy do schowka z uniwersalnym fallbackiem
 */
export function copyPerfReportToClipboard(btn) {
  const report = generatePerfReportText();

  const onSuccess = () => {
    if (btn) {
      const origText = 'KOPIUJ LOG FPS';
      btn.textContent = 'SKOPIOWANO!';
      btn.style.borderColor = '#22c55e';
      btn.style.color = '#4ade80';
      btn.style.boxShadow = '0 0 14px rgba(34, 197, 94, 0.6)';

      setTimeout(() => {
        if (btn) {
          btn.textContent = origText;
          btn.style.borderColor = '#0284c7';
          btn.style.color = '#38bdf8';
          btn.style.boxShadow = '0 4px 12px rgba(0, 0, 0, 0.5), 0 0 10px rgba(56, 189, 248, 0.35)';
        }
      }, 2000);
    }
  };

  if (typeof navigator !== 'undefined' && navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
    navigator.clipboard.writeText(report).then(onSuccess).catch(() => {
      fallbackCopyText(report);
      onSuccess();
    });
  } else {
    fallbackCopyText(report);
    onSuccess();
  }
}

/**
 * Niezawodny fallback kopiowania do schowka przez ukryte textarea (kluczowe na telefonie po Wi-Fi)
 */
function fallbackCopyText(text) {
  if (typeof document === 'undefined') return;
  try {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.style.position = 'fixed';
    ta.style.left = '-9999px';
    ta.style.top = '0';
    ta.style.opacity = '0';
    ta.setAttribute('readonly', '');
    document.body.appendChild(ta);
    ta.focus();
    ta.select();
    ta.setSelectionRange(0, 999999);
    document.execCommand('copy');
    document.body.removeChild(ta);
  } catch (err) {
    console.warn('[MOBILE PERF] Fallback copy failed:', err);
  }
}

function sumHistogramRange(fromBucket, toBucketInclusive) {
  const hist = perfState.frameHistogram;
  let sum = 0;
  for (let i = fromBucket; i <= toBucketInclusive; i++) sum += hist[i];
  return sum;
}

function formatHistogramSummary() {
  const total = perfState.histogramTotalFrames;
  const pct = (n) => (total > 0 ? ((n / total) * 100).toFixed(1) : '0.0');
  const b0 = sumHistogramRange(0, 16);
  const b1 = sumHistogramRange(17, 25);
  const b2 = sumHistogramRange(26, 49);
  const b3 = sumHistogramRange(50, 99);
  const b4 = sumHistogramRange(100, 149);
  const b5 = sumHistogramRange(150, 255);
  return `<17ms: ${pct(b0)}% (${b0}) | 17-26ms: ${pct(b1)}% (${b1}) | 26-50ms: ${pct(b2)}% (${b2}) | 50-100ms: ${pct(b3)}% (${b3}) | 100-150ms: ${pct(b4)}% (${b4}) | >=150ms: ${pct(b5)}% (${b5})`;
}

/**
 * Generuje pełny, czytelny raport tekstowy ze specyfikacją urządzenia i zacięciami
 */
export function generatePerfReportText() {
  updateSessionPercentiles();
  const nowStr = new Date().toLocaleString('pl-PL');
  const ua = (typeof navigator !== 'undefined') ? navigator.userAgent : 'Brak danych';
  const dpr = (typeof window !== 'undefined') ? window.devicePixelRatio : 1;
  const screenW = (typeof window !== 'undefined') ? window.innerWidth : 0;
  const screenH = (typeof window !== 'undefined') ? window.innerHeight : 0;
  const canvasEl = (typeof document !== 'undefined') ? (document.getElementById('game') || document.getElementById('gameCanvas')) : null;
  const canvasW = (canvasEl && canvasEl.width) ? canvasEl.width : Math.round(screenW * dpr);
  const canvasH = (canvasEl && canvasEl.height) ? canvasEl.height : Math.round(screenH * dpr);
  const arena = (typeof window !== 'undefined' && (window.activeArenaId || (window.getActiveArena && window.getActiveArena()?.id))) || 'arena-3';

  const lines = [];
  lines.push(`========================================================================`);
  lines.push(`RAPORT WYDAJNOŚCI MOBILNEJ // KEEP-IT-HIGH (PERF BLACKBOX)`);
  lines.push(`========================================================================`);
  lines.push(`Data testu: ${nowStr}`);
  lines.push(`Urządzenie / Przeglądarka: ${ua}`);
  lines.push(`Ekran CSS: ${screenW} x ${screenH} px | DPR: ${dpr}`);
  lines.push(`Rozdzielczość Canvasu: ${canvasW} x ${canvasH} px`);
  lines.push(`Aktywna arena: ${arena}`);
  lines.push(`Przetworzonych klatek: ${perfState.frameCount} (w histogramie sesji: ${perfState.histogramTotalFrames})`);
  lines.push(`Bieżący uśredniony FPS: ${Math.round(perfState.smoothedFps)} | 1% Low (okno): ${perfState.onePercentLowFps} FPS`);
  if (perfState.histogramTotalFrames > 0) {
    lines.push(`1% Low (sesja): ${perfState.sessionP99Fps.toFixed(1)} FPS (${perfState.sessionP99Ms} ms) | 0.1% Low: ${perfState.sessionP999Fps.toFixed(1)} FPS (${perfState.sessionP999Ms} ms) | P95: ${perfState.sessionP95Fps.toFixed(1)} FPS (${perfState.sessionP95Ms} ms)`);
  } else {
    lines.push(`1% Low (sesja): N/A | 0.1% Low: N/A | P95: N/A`);
  }
  lines.push(`Najgorsza klatka (sesja): ${perfState.maxDeltaMs.toFixed(1)} ms | Łączny czas zacięć (>=26ms): ${perfState.totalSpikeTimeMs.toFixed(1)} ms | Śr. odstęp: ${perfState.spikeIntervalCount > 0 ? perfState.avgSpikeIntervalSec.toFixed(2) : '0.00'} s`);
  lines.push(`Średni czas wykonania JS: ${perfState.smoothedExecMs.toFixed(1)} ms`);
  lines.push(`Średni czas GPU Wait / VSync Stall: ${perfState.smoothedGpuWaitMs.toFixed(1)} ms`);
  lines.push(`Łączna liczba zacięć (>=26ms, bez throttle): ${perfState.totalSpikesAll} | Zapisane TOP zrzuty: ${perfState.spikes.length}/${MAX_RECORDED_SPIKES}`);
  lines.push(`Rozkład zacięć: 26-50ms: ${perfState.spikes26to50} | 50-100ms: ${perfState.spikes50to100} | 100-150ms: ${perfState.spikes100to150} | >=150ms: ${perfState.spikesOver150}`);
  lines.push(`Histogram klatek: ${formatHistogramSummary()}`);
  if (perfState.memorySupported) {
    if (!perfState.heapChanged && perfState.frameCount > 100) {
      lines.push(`Pamięć JS (Chrome): ${perfState.heapCurrentMB.toFixed(1)} MB (wartość zamrożona przez przeglądarkę — brak precyzyjnej telemetrii GC)`);
    } else {
      const elapsedSec = (perfState.heapLastSampleTimeMs > perfState.heapFirstSampleTimeMs)
        ? Math.max(0.1, (perfState.heapLastSampleTimeMs - perfState.heapFirstSampleTimeMs) / 1000)
        : Math.max(0.1, ((perfState.lastDrawEndTime || 0) - (perfState.roundStartTime || 0)) / 1000);
      const allocRate = perfState.heapAllocSumMB / elapsedSec;
      lines.push(`Pamięć JS (Chrome): Heap ${perfState.heapCurrentMB.toFixed(1)} MB (szczyt ${perfState.heapPeakMB.toFixed(1)} MB) | Alokacje ~${allocRate.toFixed(2)} MB/s | Wykryte GC: ${perfState.gcCount} (zwolniono ${perfState.gcTotalFreedMB.toFixed(1)} MB)`);
    }
  } else {
    lines.push(`Pamięć JS (Chrome): N/A (nieobsługiwane w tej przeglądarce)`);
  }
  if (perfState.loafSupported) {
    lines.push(`LoAF: ${perfState.loafCount} zdarzeń | Łącznie: ${perfState.loafTotalDurationMs.toFixed(1)} ms | Blocking: ${perfState.loafTotalBlockingMs.toFixed(1)} ms | Style/Layout: ${perfState.loafTotalStyleLayoutMs.toFixed(1)} ms`);
  } else {
    lines.push(`LoAF: nieobsługiwane w tej przeglądarce`);
  }
  lines.push(``);

  if (perfState.spikes.length === 0) {
    lines.push(`[STATUS]: BRAK ZAREJESTROWANYCH ZACIĘĆ. Rozgrywka działała płynnie powyżej 38 FPS.`);
  } else {
    lines.push(`------------------------------------------------------------------------`);
    lines.push(`ZAREJESTROWANE ZACIĘCIA KLATEK (DELTA >= 26 ms, SORTOWANE WG POWAGI):`);
    lines.push(`------------------------------------------------------------------------`);

    // Kopia posortowana wg najdłuższej delty (najgorsze zacięcia na górze)
    const sorted = [...perfState.spikes].sort((a, b) => b.frameDeltaMs - a.frameDeltaMs);

    sorted.forEach((sp, idx) => {
      const gcTag = sp.gcLikely ? ` [GC? -${Number(sp.gcFreedMB || 0).toFixed(1)}MB]` : '';
      lines.push(``);
      lines.push(`[#${idx + 1}] Czas: ${sp.timeSec}s rundy | Delta: ${sp.frameDeltaMs}ms (${sp.fps} FPS) | LoopTotal: ${sp.loopTotalMs ?? sp.execTotalMs}ms | JS Exec: ${sp.execTotalMs}ms | GPU Wait: ${sp.gpuGapMs}ms | Gap: ${sp.gapMs ?? Number(Math.max(0, sp.frameDeltaMs - sp.execTotalMs).toFixed(1))}ms (rAF=${sp.rafDelayMs ?? 0}ms, unmeas=${sp.unmeasuredLoopMs ?? 0}ms)${gcTag}`);
      lines.push(`     Współrzędne: Kamera (${sp.cam.x}, ${sp.cam.y}), Gracz (${sp.player.x}, ${sp.player.y}, HP: ${sp.player.hp})`);
      lines.push(`     Podział JS: update=${sp.timings.updateMs}ms, bg=${sp.timings.bgMs}ms, fg=${sp.timings.fgMs}ms, players=${sp.timings.playersMs}ms, fx=${sp.timings.fxMs}ms, hud=${sp.timings.hudMs}ms${sp.isStallFrame ? ' [STALL PRZED KLATKĄ / GPU WAIT]' : ''}`);
      if (sp.prevFrameSummary) {
        lines.push(`     ${sp.prevFrameSummary}`);
      }
      if (sp.updBreakdown) {
        lines.push(`     Podział UPD: ai=${sp.updBreakdown.ai}ms, phys=${sp.updBreakdown.phys}ms, rag=${sp.updBreakdown.rag}ms, proj=${sp.updBreakdown.proj}ms, other=${sp.updBreakdown.other}ms`);
      }
      if (sp.fxBreakdown) {
        lines.push(`     Podział FX: obst=${sp.fxBreakdown.obst}ms, part=${sp.fxBreakdown.part}ms, decal=${sp.fxBreakdown.decal}ms, bul=${sp.fxBreakdown.bul}ms, proj=${sp.fxBreakdown.proj}ms, jet=${sp.fxBreakdown.jet}ms, gore=${sp.fxBreakdown.gore}ms, pick=${sp.fxBreakdown.pick}ms, haz=${sp.fxBreakdown.haz}ms, zomb=${sp.fxBreakdown.zomb}ms, misc=${sp.fxBreakdown.misc}ms, light=${sp.fxBreakdown.light}ms, vig=${sp.fxBreakdown.vig}ms`);
      }
      lines.push(`     Obiekty: pociski=${sp.objects.bullets}, iskry=${sp.objects.bulletParticles}, dziury=${sp.objects.bulletHoles}, krew_cząstki=${sp.objects.blood}, plamy_krwi=${sp.objects.bloodDecals || 0}, beczki=${sp.objects.barrels || 0}, kałuże_kwasu=${sp.objects.acidPools || 0}, zombie_aktywne=${sp.objects.zombiesActive || 0}, zombie_zwłoki=${sp.objects.zombieCorpses || 0}, gruz=${sp.objects.rubble || 0}`);
      const extObj = [];
      if (sp.objects.gibs !== undefined) extObj.push(`gibs=${sp.objects.gibs}`);
      if (sp.objects.droppedGore !== undefined) extObj.push(`hełmy_złom=${sp.objects.droppedGore}`);
      if (sp.objects.droppedPickups !== undefined) extObj.push(`bronie_gleba=${sp.objects.droppedPickups}`);
      if (sp.objects.lights !== undefined) extObj.push(`światła=${sp.objects.lights}`);
      if (sp.objects.casings !== undefined) extObj.push(`łuski=${sp.objects.casings}`);
      if (extObj.length > 0) {
        lines.push(`              ${extObj.join(', ')}`);
      }
      lines.push(`              odłamki=${sp.objects.stoneDebris}, rozbryzgi_wody=${sp.objects.waterSplashes}, drzazgi=${sp.objects.splinters}, boty_w_kadrze=${sp.objects.botsInView}`);
      lines.push(`     Stan Areny: ${sp.bridgeStatus}`);
    });
  }

  lines.push(``);
  lines.push(`------------------------------------------------------------------------`);
  lines.push(`LONG ANIMATION FRAMES (LoAF — TOP ${MAX_LOAF_ENTRIES} NAJCIĘŻSZYCH):`);
  lines.push(`------------------------------------------------------------------------`);
  if (!perfState.loafSupported) {
    lines.push(`[STATUS]: LoAF nieobsługiwane w tej przeglądarce.`);
  } else if (perfState.loafEntries.length === 0) {
    lines.push(`[STATUS]: Brak zarejestrowanych Long Animation Frames (>= 50 ms).`);
  } else {
    const sortedLoaf = [...perfState.loafEntries].sort((a, b) => b.duration - a.duration);
    sortedLoaf.forEach((lf, idx) => {
      lines.push(`[#${idx + 1}] Czas: ${lf.roundTimeSec}s | Duration: ${lf.duration}ms | work=${lf.workMs}ms, rAF=${lf.renderGapMs}ms, styleLayout=${lf.styleAndLayoutMs}ms, blocking=${lf.blockingDuration}ms`);
      lf.scripts.forEach((s, sIdx) => {
        const inv = s.invoker ? ` [${s.invokerType || 'script'}: ${s.invoker}]` : (s.invokerType ? ` [${s.invokerType}]` : '');
        lines.push(`     Skrypt ${sIdx + 1}: ${s.sourceFile}:${s.fn} (${s.duration}ms, forcedLayout=${s.forcedStyleAndLayoutDuration}ms)${inv}`);
      });
    });
  }

  if (perfState.lastSnapshot) {
    const ls = perfState.lastSnapshot;
    lines.push(``);
    lines.push(`------------------------------------------------------------------------`);
    lines.push(`BIEŻĄCY STAN PODSYSTEMÓW (OSTATNIA PRÓBKA):`);
    lines.push(`------------------------------------------------------------------------`);
    lines.push(`Podział JS: update=${ls.timings.updateMs}ms, bg=${ls.timings.bgMs}ms, fg=${ls.timings.fgMs}ms, players=${ls.timings.playersMs}ms, fx=${ls.timings.fxMs}ms, hud=${ls.timings.hudMs}ms`);
    if (ls.updBreakdown) {
      lines.push(`Podział UPD: ai=${ls.updBreakdown.ai}ms, phys=${ls.updBreakdown.phys}ms, rag=${ls.updBreakdown.rag}ms, proj=${ls.updBreakdown.proj}ms, other=${ls.updBreakdown.other}ms`);
    }
    if (ls.fxBreakdown) {
      lines.push(`Podział FX: obst=${ls.fxBreakdown.obst}ms, part=${ls.fxBreakdown.part}ms, decal=${ls.fxBreakdown.decal}ms, bul=${ls.fxBreakdown.bul}ms, proj=${ls.fxBreakdown.proj}ms, jet=${ls.fxBreakdown.jet}ms, gore=${ls.fxBreakdown.gore}ms, pick=${ls.fxBreakdown.pick}ms, haz=${ls.fxBreakdown.haz}ms, zomb=${ls.fxBreakdown.zomb}ms, misc=${ls.fxBreakdown.misc}ms, light=${ls.fxBreakdown.light}ms, vig=${ls.fxBreakdown.vig}ms`);
    }
    lines.push(`Obiekty: pociski=${ls.objects.bullets}, iskry=${ls.objects.bulletParticles}, krew_cząstki=${ls.objects.blood}, plamy_krwi=${ls.objects.bloodDecals || 0}, zombie_aktywne=${ls.objects.zombiesActive || 0}, zombie_zwłoki=${ls.objects.zombieCorpses || 0}, gruz=${ls.objects.rubble || 0}`);
  }

  lines.push(``);
  lines.push(`========================================================================`);
  lines.push(`KONIEC RAPORTU`);
  lines.push(`========================================================================`);

  return lines.join('\n');
}

// Udostępnienie obiektu na window do celów diagnostycznych
if (typeof window !== 'undefined') {
  window.mobilePerfMonitor = {
    isPerfMonitorEnabled,
    setPerfMonitorEnabled,
    togglePerfMonitor,
    reset,
    initLoafObserver,
    getReportText: generatePerfReportText,
    getSpikes: () => [...perfState.spikes],
    getStats: () => {
      updateSessionPercentiles();
      return {
        fps: Math.round(perfState.smoothedFps),
        onePercentLow: perfState.onePercentLowFps,
        sessionOnePercentLowFps: perfState.sessionP99Fps,
        sessionPointOnePercentLowFps: perfState.sessionP999Fps,
        sessionP95Fps: perfState.sessionP95Fps,
        execMs: Number(perfState.smoothedExecMs.toFixed(1)),
        gpuWaitMs: Number(perfState.smoothedGpuWaitMs.toFixed(1)),
        spikeCount: perfState.spikes.length,
        totalSpikesAll: perfState.totalSpikesAll,
        spikes26to50: perfState.spikes26to50,
        spikes50to100: perfState.spikes50to100,
        spikes100to150: perfState.spikes100to150,
        spikesOver150: perfState.spikesOver150,
        maxDeltaMs: Number(perfState.maxDeltaMs.toFixed(1)),
        totalSpikeTimeMs: Number(perfState.totalSpikeTimeMs.toFixed(1)),
        avgSpikeIntervalSec: Number(perfState.avgSpikeIntervalSec.toFixed(2)),
        loafCount: perfState.loafCount,
        gcCount: perfState.gcCount,
        gcTotalFreedMB: Number(perfState.gcTotalFreedMB.toFixed(1))
      };
    }
  };
}
