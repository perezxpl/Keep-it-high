// =============================================================================
// JS/AUDIO/LOGIC.JS - SILNIK AUDIO, MIKSER, PRZESTRZEN 2D I PETLE STANOW
// =============================================================================

import { AUDIO_CONFIG, SOUND_CATALOG, WEAPON_FIRE_SOUND_MAP, audioState } from './state.js';
import {
  loadAudioManifest,
  preloadConfiguredSamples,
  getReadySampleForSound,
  playDecodedSample
} from './samples.js';
import { playSynthSound, createSynthJetpackVoice, createSynthMinigunVoice } from './synth.js';
import { updateMenuMusic, stopMenuMusicImmediate } from './music.js';

function applyGainLevels() {
  const ctx = audioState.ctx;
  if (!ctx) return;
  const now = ctx.currentTime;
  const headroom = AUDIO_CONFIG.MASTER_HEADROOM ?? 1.0;
  const masterVal = audioState.muted ? 0 : Math.max(0, Math.min(1.5, audioState.masterVolume * headroom));
  const sfxVal = Math.max(0, Math.min(1.5, audioState.sfxVolume));
  const musicVal = Math.max(0, Math.min(1.5, audioState.musicVolume));

  if (audioState.masterGain) {
    audioState.masterGain.gain.setValueAtTime(masterVal, now);
  }
  if (audioState.sfxGain) {
    audioState.sfxGain.gain.setValueAtTime(sfxVal, now);
  }
  if (audioState.uiGain) {
    audioState.uiGain.gain.setValueAtTime(sfxVal, now);
  }
  if (audioState.musicGain) {
    // Indywidualne suwaki menu/bitwy aplikowane sa w music.js (niezalezne sterowanie).
    audioState.musicGain.gain.setValueAtTime(1.0, now);
  }
}

function isContextSuspendedOrInterrupted(ctx) {
  return !!ctx && (ctx.state === 'suspended' || ctx.state === 'interrupted');
}

function configureAudioSession() {
  if (audioState.audioSessionConfigured) return;
  try {
    if (typeof navigator !== 'undefined' && navigator.audioSession && 'type' in navigator.audioSession) {
      navigator.audioSession.type = 'playback';
      audioState.audioSessionConfigured = true;
    }
  } catch (_) {}
}

function resumeAudioContext(ctx) {
  if (!ctx) return;
  configureAudioSession();
  if (!isContextSuspendedOrInterrupted(ctx)) return;
  try {
    const p = ctx.resume?.();
    if (p && typeof p.catch === 'function') {
      p.catch(() => {});
    }
  } catch (_) {}
}

function playSilentUnlockBuffer(ctx) {
  if (!ctx || audioState.silentUnlockDone) return;
  if (typeof ctx.createBuffer !== 'function' || typeof ctx.createBufferSource !== 'function') return;
  try {
    // Jednoprobkowy cichy bufor wybudza sprzetowy tor audio na iOS Safari podczas pierwszego gestu
    const sampleRate = Math.max(8000, Math.min(96000, ctx.sampleRate || 22050));
    const buffer = ctx.createBuffer(1, 1, sampleRate);
    const src = ctx.createBufferSource();
    src.buffer = buffer;
    src.connect(ctx.destination);
    src.onended = () => {
      try { src.disconnect(); } catch (_) {}
    };
    src.start(0);
    audioState.silentUnlockDone = true;
  } catch (_) {}
}

export function ensureAudioContext() {
  if (typeof window === 'undefined') return null;
  const AudioCtx = window.AudioContext || window.webkitAudioContext;
  if (!AudioCtx) return null;

  if (!audioState.ctx) {
    try {
      configureAudioSession();
      const ctx = new AudioCtx();
      const masterGain = ctx.createGain();
      const compressor = ctx.createDynamicsCompressor();
      const sfxGain = ctx.createGain();
      const uiGain = ctx.createGain();
      const musicGain = ctx.createGain();

      compressor.threshold.setValueAtTime(-6, ctx.currentTime);
      compressor.knee.setValueAtTime(8, ctx.currentTime);
      compressor.ratio.setValueAtTime(3.5, ctx.currentTime);
      compressor.attack.setValueAtTime(0.002, ctx.currentTime);
      compressor.release.setValueAtTime(0.10, ctx.currentTime);

      sfxGain.connect(compressor);
      uiGain.connect(compressor);
      compressor.connect(masterGain);
      musicGain.connect(masterGain);
      masterGain.connect(ctx.destination);

      audioState.ctx = ctx;
      audioState.masterGain = masterGain;
      audioState.compressor = compressor;
      audioState.sfxGain = sfxGain;
      audioState.uiGain = uiGain;
      audioState.musicGain = musicGain;

      if (typeof ctx.addEventListener === 'function') {
        ctx.addEventListener('statechange', () => {
          if (ctx.state === 'interrupted') {
            audioState.silentUnlockDone = false;
          } else if (ctx.state === 'running') {
            applyGainLevels();
            if (audioState.manifestLoaded) {
              preloadConfiguredSamples();
            }
          }
        });
      }

      applyGainLevels();

      if (!audioState.manifestLoaded && !audioState.manifestLoading) {
        loadAudioManifest();
      } else if (audioState.manifestLoaded) {
        preloadConfiguredSamples();
      }
    } catch (_) {
      return null;
    }
  }

  return audioState.ctx;
}

function unlockAudioFromGesture() {
  audioState.hasUserGesture = true;
  const ctx = ensureAudioContext();
  if (!ctx) return;

  resumeAudioContext(ctx);
  playSilentUnlockBuffer(ctx);
  if (!audioState.manifestLoaded && !audioState.manifestLoading) {
    loadAudioManifest();
  }
}

function handleVisibilityResume() {
  if (typeof document !== 'undefined' && document.hidden) return;
  if (!audioState.hasUserGesture) return;
  const ctx = audioState.ctx;
  if (!ctx) return;

  if (isContextSuspendedOrInterrupted(ctx)) {
    resumeAudioContext(ctx);
    playSilentUnlockBuffer(ctx);
  }
}

function bindUnlockListeners() {
  if (typeof window === 'undefined' || typeof document === 'undefined') return;
  if (audioState.unlockListenersBound) return;
  audioState.unlockListenersBound = true;

  const events = ['pointerdown', 'touchstart', 'touchend', 'mousedown', 'click', 'keydown'];
  for (const evt of events) {
    window.addEventListener?.(evt, unlockAudioFromGesture, { passive: true });
  }
  document.addEventListener?.('visibilitychange', handleVisibilityResume);
  window.addEventListener?.('pageshow', handleVisibilityResume);
}

export function initAudio() {
  audioState.initialized = true;
  bindUnlockListeners();
  if (typeof window !== 'undefined' && typeof fetch === 'function') {
    loadAudioManifest();
  }
}

export function syncAudioSettings(settings) {
  if (!settings || typeof settings !== 'object') return;
  if (typeof settings.masterVolume === 'number') {
    audioState.masterVolume = Math.max(0, Math.min(1, settings.masterVolume / 100));
  }
  if (typeof settings.sfxVolume === 'number') {
    audioState.sfxVolume = Math.max(0, Math.min(1, settings.sfxVolume / 100));
  }
  if (typeof settings.musicVolume === 'number') {
    audioState.musicVolume = Math.max(0, Math.min(1, settings.musicVolume / 100));
  }
  if (typeof settings.muteAll === 'boolean') {
    audioState.muted = settings.muteAll;
    if (audioState.muted) {
      stopAllLoops(0);
    }
  }
  if (typeof settings.acidSiren === 'boolean') {
    audioState.acidSirenEnabled = settings.acidSiren;
  }
  applyGainLevels();
}

export function stopAllJetpackVoices() {
  for (const [entity, entry] of audioState.jetpackVoices.entries()) {
    try {
      entry?.voice?.stop?.();
    } catch (_) {}
    audioState.jetpackVoices.delete(entity);
  }
}

export function stopAllMinigunVoices() {
  for (const [entity, entry] of audioState.minigunVoices.entries()) {
    try {
      entry?.voice?.stop?.();
    } catch (_) {}
    audioState.minigunVoices.delete(entity);
  }
}

function finalizeLoopHandle(handle) {
  if (!handle || handle.cleaned) return;
  handle.stopped = true;
  handle.cleaned = true;
  if (handle.fadeTimer !== null && handle.fadeTimer !== undefined) {
    try { clearTimeout(handle.fadeTimer); } catch (_) {}
    handle.fadeTimer = null;
  }
  audioState.activeLoops?.delete(handle);
  audioState.fadingLoops?.delete(handle);
  try { handle.source?.stop?.(); } catch (_) {}
  try { handle.source?.disconnect?.(); } catch (_) {}
  try { handle.gainNode?.disconnect?.(); } catch (_) {}
  try { handle.panner?.disconnect?.(); } catch (_) {}
  handle.source = null;
  handle.gainNode = null;
  handle.panner = null;
}

export function stopLoop(handle, fadeSec = 0) {
  if (!handle || handle.cleaned) return false;
  audioState.activeLoops?.delete(handle);
  if (handle.fadeTimer !== null && handle.fadeTimer !== undefined) {
    try { clearTimeout(handle.fadeTimer); } catch (_) {}
    handle.fadeTimer = null;
  }

  const dur = (typeof fadeSec === 'number' && fadeSec > 0) ? fadeSec : 0;
  const ctx = audioState.ctx;
  if (dur > 0 && ctx && handle.gainNode && !audioState.muted && ctx.state === 'running') {
    handle.stopped = true;
    audioState.fadingLoops?.add(handle);
    const now = ctx.currentTime;
    const g = handle.gainNode.gain;
    try {
      if (typeof g.cancelScheduledValues === 'function') g.cancelScheduledValues(now);
      if (typeof g.setValueAtTime === 'function') g.setValueAtTime(Math.max(0.0001, g.value || 0.0001), now);
      if (typeof g.linearRampToValueAtTime === 'function') {
        g.linearRampToValueAtTime(0.0001, now + dur);
      } else if (typeof g.setTargetAtTime === 'function') {
        g.setTargetAtTime(0.0001, now, Math.max(0.015, dur * 0.3));
      }
    } catch (_) {}
    const timer = setTimeout(() => finalizeLoopHandle(handle), Math.ceil(dur * 1000) + 35);
    if (timer && typeof timer.unref === 'function') timer.unref();
    handle.fadeTimer = timer;
    return true;
  }

  finalizeLoopHandle(handle);
  return true;
}

export function stopAllLoops(fadeSec = 0) {
  if (audioState.activeLoops) {
    for (const handle of Array.from(audioState.activeLoops)) {
      stopLoop(handle, fadeSec);
    }
  }
  if (fadeSec <= 0 && audioState.fadingLoops) {
    for (const handle of Array.from(audioState.fadingLoops)) {
      finalizeLoopHandle(handle);
    }
  }
}

export function setAudioGameState(newState) {
  const prevState = audioState.gameState;
  const resolved = newState || 'MENU';
  audioState.gameState = resolved;
  if (resolved === 'MENU' || resolved === 'ARENA_SELECT' || resolved === 'CREATOR') {
    audioState.inLiveMatch = false;
  } else if (resolved === 'PLAYING' || resolved === 'CLASS_SELECT') {
    audioState.inLiveMatch = true;
  }
  if (prevState !== audioState.gameState && audioState.gameState !== 'PLAYING') {
    stopAllJetpackVoices();
    stopAllMinigunVoices();
    stopAllLoops(0);
  }
}

const BACKGROUND_SFX_IDS = new Set([
  'player_jump',
  'player_land',
  'weapon_reload_start',
  'weapon_reload_end',
  'weapon_pump',
  'weapon_dry_fire',
  'weapon_melee_swing',
  'grenade_throw',
  'player_death',
  'hit_ricochet'
]);

const _spatialScratch = { gainScale: 1.0, pan: 0, audible: true };

function computeSpatialAttenuationInto(x, y, maxDistance, soundId, out) {
  if (typeof x !== 'number' || typeof y !== 'number' || Number.isNaN(x) || Number.isNaN(y)) {
    out.gainScale = 1.0;
    out.pan = 0;
    out.audible = true;
    return out;
  }

  let listenerX = x;
  let listenerY = y;
  let halfViewW = 720;
  let isNearLocalPlayer = false;

  if (typeof window !== 'undefined') {
    const cam = window.camera;
    const localPlayer = window.player;
    if (localPlayer && typeof localPlayer.x === 'number') {
      const px = localPlayer.x + (localPlayer.w || 24) * 0.5;
      const py = localPlayer.y + (localPlayer.h || 70) * 0.5;
      if (Math.hypot(x - px, y - py) <= 95) {
        isNearLocalPlayer = true;
      }
    }
    if (cam && typeof cam.viewWidth === 'number' && typeof cam.x === 'number') {
      const zoom = cam.zoom || 1;
      const worldViewW = cam.viewWidth / zoom;
      const worldViewH = (cam.viewHeight || 720) / zoom;
      listenerX = cam.x + worldViewW * 0.5;
      listenerY = cam.y + worldViewH * 0.5;
      halfViewW = Math.max(380, worldViewW * 0.5);
    } else if (localPlayer && typeof localPlayer.x === 'number') {
      listenerX = localPlayer.x + (localPlayer.w || 24) * 0.5;
      listenerY = localPlayer.y + (localPlayer.h || 70) * 0.5;
    }
  }

  if (isNearLocalPlayer) {
    out.gainScale = 1.0;
    out.pan = 0;
    out.audible = true;
    return out;
  }

  const dx = x - listenerX;
  const dy = y - listenerY;
  const dist = Math.hypot(dx, dy);
  const radius = maxDistance || AUDIO_CONFIG.DEFAULT_HEARING_RADIUS;

  if (dist >= radius) {
    out.gainScale = 0;
    out.pan = 0;
    out.audible = false;
    return out;
  }

  const t = Math.max(0, 1 - dist / radius);
  let gainScale = Math.pow(t, 1.65);
  if (BACKGROUND_SFX_IDS.has(soundId)) {
    gainScale *= 0.55;
  }
  out.gainScale = gainScale;
  out.pan = Math.max(-AUDIO_CONFIG.PAN_MAX, Math.min(AUDIO_CONFIG.PAN_MAX, dx / halfViewW));
  out.audible = true;
  return out;
}

function computeSpatialAttenuation(x, y, maxDistance, soundId = '') {
  return computeSpatialAttenuationInto(x, y, maxDistance, soundId, _spatialScratch);
}

export function startLoop(soundId, opts = {}) {
  const def = SOUND_CATALOG[soundId];
  if (!def) return null;

  if (typeof window !== 'undefined' && window.isMenuShowcase && !soundId.startsWith('ui_')) {
    return null;
  }
  if (audioState.muted) return null;
  if (!def.allowInAnyState && !opts.force && audioState.gameState !== 'PLAYING') {
    return null;
  }
  if (!audioState.hasUserGesture && !opts.force) {
    return null;
  }

  const ctx = ensureAudioContext();
  if (!ctx) return null;
  if (isContextSuspendedOrInterrupted(ctx)) {
    if (audioState.hasUserGesture) {
      resumeAudioContext(ctx);
      playSilentUnlockBuffer(ctx);
    }
    if (isContextSuspendedOrInterrupted(ctx)) return null;
  }

  const destNode = (def.bus === 'ui')
    ? audioState.uiGain
    : (def.bus === 'music' ? (audioState.musicGain || audioState.sfxGain) : audioState.sfxGain);
  if (!destNode) return null;

  const customSample = getReadySampleForSound(soundId);
  if (!customSample) return null;

  let spatialGain = 1.0;
  let pan = typeof opts.pan === 'number' ? opts.pan : 0;
  if (def.spatial && opts.spatial !== false) {
    const sp = computeSpatialAttenuationInto(opts.x, opts.y, opts.maxDistance || def.maxDistance, soundId, _spatialScratch);
    spatialGain = sp.audible ? sp.gainScale : 0.0001;
    if (typeof opts.pan !== 'number') pan = sp.pan;
  }

  const gainMul = typeof opts.gain === 'number'
    ? opts.gain
    : (typeof opts.gainScale === 'number' ? opts.gainScale : 1.0);
  const targetGain = Math.max(0.0001, Math.min(1.4, def.volume * spatialGain * gainMul));
  const fadeInSec = (typeof opts.fadeInSec === 'number' && opts.fadeInSec > 0) ? opts.fadeInSec : 0;
  const initGain = fadeInSec > 0 ? 0.0001 : targetGain;
  const pitch = Math.max(0.25, Math.min(4.0, typeof opts.pitch === 'number' ? opts.pitch : 1.0));

  const sampleVoice = playDecodedSample({
    buffer: customSample.buffer,
    entry: customSample.entry,
    ctx,
    destNode,
    gainValue: initGain,
    pitchJitter: 0,
    pitchMultiplier: pitch,
    pan,
    loop: true
  });
  if (!sampleVoice) return null;

  const entryVolume = customSample.entry?.volume ?? 1.0;
  if (fadeInSec > 0 && sampleVoice.gainNode?.gain && typeof sampleVoice.gainNode.gain.setTargetAtTime === 'function') {
    const effTarget = Math.max(0.0001, targetGain * entryVolume);
    sampleVoice.gainNode.gain.setTargetAtTime(effTarget, ctx.currentTime, Math.max(0.015, fadeInSec * 0.35));
  }

  const handle = {
    soundId,
    def,
    entryVolume,
    source: sampleVoice.source,
    gainNode: sampleVoice.gainNode,
    panner: sampleVoice.panner,
    stopped: false,
    cleaned: false,
    fadeTimer: null
  };
  if (!audioState.activeLoops) audioState.activeLoops = new Set();
  audioState.activeLoops.add(handle);
  return handle;
}

export function updateLoop(handle, opts = {}) {
  if (!handle || handle.stopped || handle.cleaned) return false;
  const ctx = audioState.ctx;
  if (!ctx || !handle.gainNode) return false;
  if (audioState.muted) {
    stopLoop(handle, 0);
    return false;
  }

  const def = handle.def;
  let spatialGain = 1.0;
  let pan = typeof opts.pan === 'number' ? opts.pan : 0;
  if (def.spatial && opts.spatial !== false) {
    const sp = computeSpatialAttenuationInto(opts.x, opts.y, opts.maxDistance || def.maxDistance, handle.soundId, _spatialScratch);
    spatialGain = sp.audible ? sp.gainScale : 0.0001;
    if (typeof opts.pan !== 'number') pan = sp.pan;
  }

  const gainMul = typeof opts.gain === 'number'
    ? opts.gain
    : (typeof opts.gainScale === 'number' ? opts.gainScale : 1.0);
  const effGain = Math.max(0.0001, Math.min(1.4, def.volume * spatialGain * gainMul) * (handle.entryVolume || 1.0));
  const now = ctx.currentTime;

  if (typeof handle.gainNode.gain?.setTargetAtTime === 'function') {
    handle.gainNode.gain.setTargetAtTime(effGain, now, 0.03);
  }
  if (typeof opts.pitch === 'number' && handle.source?.playbackRate && typeof handle.source.playbackRate.setTargetAtTime === 'function') {
    const clampedPitch = Math.max(0.25, Math.min(4.0, opts.pitch));
    handle.source.playbackRate.setTargetAtTime(clampedPitch, now, 0.035);
  }
  if (handle.panner && typeof handle.panner.pan?.setTargetAtTime === 'function') {
    handle.panner.pan.setTargetAtTime(Math.max(-1, Math.min(1, pan)), now, 0.03);
  }
  return true;
}

function getNowMs() {
  if (typeof performance !== 'undefined' && typeof performance.now === 'function') {
    return performance.now();
  }
  return Date.now();
}

export function playSound(soundId, opts = {}) {
  const def = SOUND_CATALOG[soundId];
  if (!def) return false;

  if (typeof window !== 'undefined' && window.isMenuShowcase && !soundId.startsWith('ui_')) {
    return false;
  }

  if (audioState.muted) return false;
  if (!def.allowInAnyState && !opts.force && audioState.gameState !== 'PLAYING') {
    return false;
  }

  // Ochrona przed brakiem gestu (Autoplay Policy w Chrome/Opera GX)
  if (!audioState.hasUserGesture && !opts.force) {
    return false;
  }

  const ctx = ensureAudioContext();
  if (!ctx) return false;
  if (isContextSuspendedOrInterrupted(ctx)) {
    if (audioState.hasUserGesture) {
      resumeAudioContext(ctx);
      playSilentUnlockBuffer(ctx);
    }
    if (isContextSuspendedOrInterrupted(ctx)) return false;
  }

  const nowMs = getNowMs();
  const minSoundCooldown = soundId.startsWith('hit_')
    ? 55
    : (soundId === 'weapon_minigun' ? 25 : (soundId.startsWith('weapon_') ? 45 : 0));
  const cooldownMs = opts.cooldownMs !== undefined ? opts.cooldownMs : Math.max(def.cooldownMs || 0, minSoundCooldown);
  if (cooldownMs > 0) {
    const lastMs = audioState.lastPlayedAt.get(soundId) || 0;
    if (nowMs - lastMs < cooldownMs) return false;
  }

  // Twardy limit maksymalnej liczby jednoczesnych głosów Web Audio (polyphony cap)
  if (audioState.activeVoiceCount >= AUDIO_CONFIG.MAX_ACTIVE_VOICES) {
    return false;
  }

  let spatialGain = 1.0;
  let pan = typeof opts.pan === 'number' ? opts.pan : 0;
  if (def.spatial && opts.spatial !== false) {
    const spatial = computeSpatialAttenuation(opts.x, opts.y, opts.maxDistance || def.maxDistance, soundId);
    if (!spatial.audible) return false;
    spatialGain = spatial.gainScale;
    if (typeof opts.pan !== 'number') {
      pan = spatial.pan;
    }
  }

  const gainScale = typeof opts.gainScale === 'number' ? opts.gainScale : 1.0;
  const finalGain = Math.max(0.001, Math.min(1.4, def.volume * spatialGain * gainScale));
  if (finalGain < 0.008) return false;

  const destNode = (def.bus === 'ui')
    ? audioState.uiGain
    : (def.bus === 'music' ? (audioState.musicGain || audioState.sfxGain) : audioState.sfxGain);
  if (!destNode) return false;

  const jitter = (typeof opts.pitchJitter === 'number') ? opts.pitchJitter : (def.pitchJitter || 0);
  const randPitch = jitter > 0 ? (1 + (Math.random() * 2 - 1) * jitter) : 1.0;
  const pitch = (typeof opts.pitch === 'number' ? opts.pitch : 1.0) * randPitch;

  // 1. Najpierw sprawdzamy czy skonfigurowano zewnetrzny plik w manifest.json / runtimeOverride
  const customSample = getReadySampleForSound(soundId);
  if (customSample) {
    const played = playDecodedSample({
      buffer: customSample.buffer,
      entry: customSample.entry,
      ctx,
      destNode,
      gainValue: finalGain,
      pitchJitter: jitter,
      pitchMultiplier: typeof opts.pitch === 'number' ? opts.pitch : 1.0,
      pan,
      loop: false
    });
    if (played) {
      audioState.lastPlayedAt.set(soundId, nowMs);
      return true;
    }
  }

  // 2. Jesli brak zewnetrznego pliku (lub jeszcze sie laduje) -> brak syntezy w rozgrywce (tylko opcjonalny fallback UI)
  const allowSynth = (def.bus === 'ui')
    ? AUDIO_CONFIG.ENABLE_UI_SYNTH_FALLBACK
    : AUDIO_CONFIG.ENABLE_GAMEPLAY_SYNTH;
  if (!allowSynth) {
    return false;
  }

  const synthOk = playSynthSound(soundId, ctx, destNode, {
    gain: finalGain,
    pitch,
    pan,
    power: opts.power,
    impactVy: opts.impactVy,
    isSprintJump: opts.isSprintJump
  });
  if (synthOk) {
    audioState.lastPlayedAt.set(soundId, nowMs);
  }
  return synthOk;
}

export function playWeaponFireSound(weaponId, x, y, opts = {}) {
  // Dla Miniguna: jezeli ciagly glos petli (minigunVoices) jest juz aktywny dla strzelca,
  // nie odtwarzaj osobnych, ucietych pojedynczych wystrzalow, aby dzwiek plynnie sie zlewal
  if (weaponId === 'MINIGUN' && opts.shooter && audioState.minigunVoices.has(opts.shooter)) {
    return true;
  }
  const soundId = WEAPON_FIRE_SOUND_MAP[weaponId];
  if (!soundId) return false;
  return playSound(soundId, { ...opts, x, y });
}

export function testSound(soundId, opts = {}) {
  audioState.hasUserGesture = true;
  return playSound(soundId, { ...opts, force: true, cooldownMs: 0, spatial: false });
}

// =============================================================================
// INTERFEJS ZGODNY Z ISTNIEJACYMI FUNKCJAMI W UIMANAGER I ARENA 2
// =============================================================================

export function playUiClick() {
  audioState.hasUserGesture = true;
  playSound('ui_click', { force: true });
}

export function playUiHover() {
  if (!audioState.hasUserGesture) return;
  playSound('ui_hover', { force: true });
}

export function playUiPause() {
  audioState.hasUserGesture = true;
  playSound('ui_pause', { force: true });
}

export function playUiResume() {
  audioState.hasUserGesture = true;
  playSound('ui_resume', { force: true });
}

export function playTestTone() {
  audioState.hasUserGesture = true;
  playSound('ui_test_tone', { force: true, cooldownMs: 50 });
}

export function playAcidSurgeSiren() {
  if (!audioState.acidSirenEnabled) return false;
  return playSound('acid_siren');
}

// =============================================================================
// AKTUALIZACJA KLATKOWA: CIAGLY JETPACK ORAZ LADOWANIE I ZGONY POSTACI
// =============================================================================

function createJetpackVoice(ctx, destNode, pan, initialGain) {
  const customSample = getReadySampleForSound('jetpack_loop');
  if (customSample) {
    const sampleVoice = playDecodedSample({
      buffer: customSample.buffer,
      entry: customSample.entry,
      ctx,
      destNode,
      gainValue: Math.max(0.0001, initialGain),
      pitchJitter: 0,
      pitchMultiplier: 1.0,
      pan,
      loop: true
    });
    if (sampleVoice) {
      return {
        type: 'sample',
        source: sampleVoice.source,
        gainNode: sampleVoice.gainNode,
        panner: sampleVoice.panner,
        entryVolume: customSample.entry?.volume ?? 1.0,
        stop: () => {
          try { sampleVoice.source.stop(); } catch (_) {}
          try { sampleVoice.source.disconnect(); } catch (_) {}
          try { sampleVoice.gainNode.disconnect(); } catch (_) {}
          if (sampleVoice.panner) {
            try { sampleVoice.panner.disconnect(); } catch (_) {}
          }
        }
      };
    }
  }
  if (!AUDIO_CONFIG.ENABLE_GAMEPLAY_SYNTH) {
    return null;
  }
  return createSynthJetpackVoice(ctx, destNode);
}

function updateEntityJetpack(entity, isPlaying, dt) {
  const rf = entity.raptorFlight;
  const isRaptorJuking = !!(rf && rf.jukeTimer > 0);
  const isRaptorIgniting = !!(rf && rf.ignitionTimer > 0);
  const turboInt = (typeof entity.turboIntensity === 'number' && entity.turboIntensity > 0)
    ? Math.min(1, entity.turboIntensity)
    : 0;
  const isTurbo = !!entity.isTurboFlying || turboInt > 0.05;
  const shouldPlay = isPlaying
    && !audioState.muted
    && !entity.isDead
    && (!!entity.isJetpacking || isRaptorJuking || isTurbo)
    && audioState.hasUserGesture;

  let record = audioState.jetpackVoices.get(entity);

  if (!shouldPlay) {
    if (!record) return;
    record.releaseTimer += dt;
    const ctx = audioState.ctx;
    if (ctx && record.voice?.gainNode) {
      record.voice.gainNode.gain.setTargetAtTime(0.0001, ctx.currentTime, 0.02);
    }
    if (record.releaseTimer >= 0.09) {
      try { record.voice.stop(); } catch (_) {}
      audioState.jetpackVoices.delete(entity);
    }
    return;
  }

  const ctx = ensureAudioContext();
  if (!ctx || ctx.state !== 'running' || !audioState.sfxGain) return;

  const def = SOUND_CATALOG.jetpack_loop;
  const ex = entity.x + (entity.w || 24) * 0.5;
  const ey = entity.y + (entity.h || 70) * 0.5;
  const spatial = computeSpatialAttenuation(ex, ey, def.maxDistance);

  if (!spatial.audible) {
    if (record) {
      record.releaseTimer += dt;
      record.voice.gainNode.gain.setTargetAtTime(0.0001, ctx.currentTime, 0.02);
      if (record.releaseTimer >= 0.09) {
        try { record.voice.stop(); } catch (_) {}
        audioState.jetpackVoices.delete(entity);
      }
    }
    return;
  }

  const power = Math.max(0.25, Math.min(1.4, entity.jetpackPower ?? 1.0));
  const isLocalEntity = (typeof window !== 'undefined' && window.player && entity === window.player);
  const entityWeight = isLocalEntity ? 1.0 : 0.45;
  const targetGain = def.volume * spatial.gainScale * entityWeight * (0.55 + 0.55 * power) * (1.0 + turboInt * 0.22);

  if (!record) {
    const voice = createJetpackVoice(ctx, audioState.sfxGain, spatial.pan, 0.0001);
    if (!voice) return;
    record = { voice, releaseTimer: 0 };
    audioState.jetpackVoices.set(entity, record);
  }

  record.releaseTimer = 0;
  const now = ctx.currentTime;
  const v = record.voice;
  const effectiveGain = v.type === 'sample' ? (targetGain * (v.entryVolume || 1.0)) : targetGain;
  v.gainNode.gain.setTargetAtTime(Math.max(0.0001, effectiveGain), now, 0.03);

  if (v.panner) {
    v.panner.pan.setTargetAtTime(spatial.pan, now, 0.03);
  }
  if (v.type === 'sample' && v.source?.playbackRate) {
    let targetPitch = 0.74 + power * 0.40;
    if (typeof entity.vy === 'number' && entity.vy < -2.0) {
      targetPitch += Math.min(0.06, (-entity.vy - 2.0) * 0.015);
    }
    if (isRaptorJuking || isRaptorIgniting) {
      targetPitch = Math.max(targetPitch, isRaptorJuking ? 1.32 : 1.30);
    }
    targetPitch *= (1.0 + turboInt * 0.25);
    targetPitch = Math.max(0.82, Math.min(turboInt > 0.05 ? 1.58 : 1.38, targetPitch));
    v.source.playbackRate.setTargetAtTime(targetPitch, now, 0.04);
  }
  if (v.type === 'synth') {
    if (v.filter) {
      v.filter.frequency.setTargetAtTime(380 + power * 420 + turboInt * 320, now, 0.04);
    }
    if (v.humOsc) {
      v.humOsc.frequency.setTargetAtTime(72 + power * 36 + turboInt * 28, now, 0.04);
    }
  }
}

function createMinigunVoice(ctx, destNode, pan, initialGain) {
  const customSample = getReadySampleForSound('minigun_loop');
  if (customSample) {
    const sampleVoice = playDecodedSample({
      buffer: customSample.buffer,
      entry: customSample.entry,
      ctx,
      destNode,
      gainValue: Math.max(0.0001, initialGain),
      pitchJitter: 0,
      pitchMultiplier: 1.0,
      pan,
      loop: true
    });
    if (sampleVoice) {
      return {
        type: 'sample',
        source: sampleVoice.source,
        gainNode: sampleVoice.gainNode,
        panner: sampleVoice.panner,
        entryVolume: customSample.entry?.volume ?? 1.0,
        stop: () => {
          try { sampleVoice.source.stop(); } catch (_) {}
          try { sampleVoice.source.disconnect(); } catch (_) {}
          try { sampleVoice.gainNode.disconnect(); } catch (_) {}
          if (sampleVoice.panner) {
            try { sampleVoice.panner.disconnect(); } catch (_) {}
          }
        }
      };
    }
  }
  return createSynthMinigunVoice(ctx, destNode);
}

function updateEntityMinigun(entity, isPlaying, dt) {
  const isMinigun = entity.currentWeapon && entity.currentWeapon.id === 'MINIGUN';
  const isRemoteFiring = (entity.remoteMinigunFireTimer || 0) > 0;
  if (isRemoteFiring) {
    entity.remoteMinigunFireTimer -= 1;
  }

  let hasAmmo = true;
  if (!entity.isRemote && !entity.isBot) {
    const ammo = entity.ammo ? entity.ammo.MINIGUN : null;
    if (ammo && (ammo.currentAmmo <= 0 || ammo.isReloading)) {
      hasAmmo = false;
    }
  }

  const isTriggerActive = (entity.isShooting && (entity.minigunSpin || 0) >= 0.70) || isRemoteFiring;
  const shouldPlay = isPlaying
    && !audioState.muted
    && !entity.isDead
    && !entity.isHolstered
    && (entity.staggerTimer || 0) <= 0
    && isMinigun
    && isTriggerActive
    && hasAmmo
    && audioState.hasUserGesture;

  let record = audioState.minigunVoices.get(entity);

  if (!shouldPlay) {
    if (!record) return;
    record.releaseTimer += dt;
    const ctx = audioState.ctx;
    if (ctx && record.voice?.gainNode) {
      record.voice.gainNode.gain.setTargetAtTime(0.0001, ctx.currentTime, 0.035);
    }
    if (record.releaseTimer >= 0.08) {
      try { record.voice.stop(); } catch (_) {}
      audioState.minigunVoices.delete(entity);
    }
    return;
  }

  const ctx = ensureAudioContext();
  if (!ctx || ctx.state !== 'running' || !audioState.sfxGain) return;

  const def = SOUND_CATALOG.minigun_loop || SOUND_CATALOG.weapon_minigun;
  const ex = entity.x + (entity.w || 24) * 0.5;
  const ey = entity.y + (entity.h || 70) * 0.5;
  const spatial = computeSpatialAttenuation(ex, ey, def.maxDistance || 1950);

  if (!spatial.audible) {
    if (record) {
      record.releaseTimer += dt;
      record.voice.gainNode.gain.setTargetAtTime(0.0001, ctx.currentTime, 0.035);
      if (record.releaseTimer >= 0.08) {
        try { record.voice.stop(); } catch (_) {}
        audioState.minigunVoices.delete(entity);
      }
    }
    return;
  }

  const isLocalEntity = (typeof window !== 'undefined' && window.player && entity === window.player);
  const entityWeight = isLocalEntity ? 1.0 : 0.65;
  const targetGain = (def.volume || 0.88) * spatial.gainScale * entityWeight;

  if (!record) {
    const voice = createMinigunVoice(ctx, audioState.sfxGain, spatial.pan, 0.0001);
    if (!voice) return;
    record = { voice, releaseTimer: 0 };
    audioState.minigunVoices.set(entity, record);
  }

  record.releaseTimer = 0;
  const now = ctx.currentTime;
  const v = record.voice;
  const effectiveGain = v.type === 'sample' ? (targetGain * (v.entryVolume || 1.0)) : targetGain;
  v.gainNode.gain.setTargetAtTime(Math.max(0.0001, effectiveGain), now, 0.025);

  if (v.panner && typeof v.panner.pan?.setTargetAtTime === 'function') {
    v.panner.pan.setTargetAtTime(spatial.pan, now, 0.03);
  }
}

function updateEntityTrackers(entity, isPlaying) {
  let tracker = audioState.entityTrackers.get(entity);
  const onGround = !!entity.onGround;
  const isDead = !!entity.isDead;

  if (!tracker) {
    audioState.entityTrackers.set(entity, {
      wasOnGround: onGround,
      airborneFrames: 0,
      maxFallVy: 0,
      wasDead: isDead
    });
    return;
  }

  if (!isPlaying) {
    tracker.wasOnGround = onGround;
    tracker.airborneFrames = 0;
    tracker.maxFallVy = 0;
    tracker.wasDead = isDead;
    return;
  }

  // 1. Zgon postaci (jednorazowo na krawedzi przejscia zywy -> martwy)
  if (isDead && !tracker.wasDead) {
    const ex = entity.x + (entity.w || 24) * 0.5;
    const ey = entity.y + (entity.h || 70) * 0.35;
    playSound('player_death', { x: ex, y: ey });
  }
  tracker.wasDead = isDead;

  if (isDead) {
    tracker.wasOnGround = onGround;
    tracker.airborneFrames = 0;
    tracker.maxFallVy = 0;
    return;
  }

  // 2. Ladowanie na podlozu lub platformie (bez duplikowania Ground Slam Enforcera)
  if (!onGround) {
    tracker.airborneFrames++;
    const vy = entity.vy || 0;
    if (vy > tracker.maxFallVy) {
      tracker.maxFallVy = vy;
    }
  } else {
    if (!tracker.wasOnGround && tracker.airborneFrames >= 4 && tracker.maxFallVy > 3.2 && !entity.isGroundSlamming) {
      const ex = entity.x + (entity.w || 24) * 0.5;
      const ey = entity.y + (entity.h || 70);
      const scale = Math.min(1.35, Math.max(0.55, tracker.maxFallVy / 10));
      playSound('player_land', { x: ex, y: ey, impactVy: tracker.maxFallVy, gainScale: scale });
    }
    tracker.airborneFrames = 0;
    tracker.maxFallVy = 0;
  }

  tracker.wasOnGround = onGround;
}

export function updateAudio(dt = 1 / 60, context = {}) {
  const currentGameState = context.gameState ? context.gameState : audioState.gameState;
  const isPlaying = currentGameState === 'PLAYING';
  const activeEntities = new Set();

  if (context.player) activeEntities.add(context.player);
  if (Array.isArray(context.bots)) {
    for (const bot of context.bots) {
      if (bot) activeEntities.add(bot);
    }
  }
  if (Array.isArray(context.remotePlayers)) {
    for (const rp of context.remotePlayers) {
      if (rp) activeEntities.add(rp);
    }
  }

  for (const entity of activeEntities) {
    updateEntityTrackers(entity, isPlaying);
    updateEntityJetpack(entity, isPlaying, dt);
    updateEntityMinigun(entity, isPlaying, dt);
  }

  // Sprzatanie glosow jetpacka dla postaci usunietych z areny
  for (const [entity, record] of audioState.jetpackVoices.entries()) {
    if (!activeEntities.has(entity)) {
      try { record?.voice?.stop?.(); } catch (_) {}
      audioState.jetpackVoices.delete(entity);
    }
  }

  // Sprzatanie glosow miniguna dla postaci usunietych z areny
  for (const [entity, record] of audioState.minigunVoices.entries()) {
    if (!activeEntities.has(entity)) {
      try { record?.voice?.stop?.(); } catch (_) {}
      audioState.minigunVoices.delete(entity);
    }
  }

  // Taktyczna muzyka menu oraz aren z plynnym fade-in / fade-out i bezszwowa petla
  updateMenuMusic(dt, currentGameState, context.activeArenaId);
}
