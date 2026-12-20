// =============================================================================
// JS/AUDIO/MUSIC.JS - TAKTYCZNA MUZYKA MENU Z PŁYNNYM ZAPĘTLANIEM I FADE
// =============================================================================

import { SOUND_CATALOG, audioState } from './state.js';
import { getReadySampleForSound } from './samples.js';

const MENU_STATES = new Set(['MENU', 'ARENA_SELECT', 'CREATOR']);
const LIVE_MATCH_STATES = new Set(['PLAYING', 'CLASS_SELECT', 'PAUSED']);

const seamlessLoopCache = new WeakMap();

/**
 * Określa, czy w bieżącym stanie gry powinna grać muzyka w tle menu / lobby.
 */
export function shouldPlayMenuMusic(gameState = audioState.gameState) {
  if (MENU_STATES.has(gameState)) {
    return true;
  }
  if (LIVE_MATCH_STATES.has(gameState)) {
    return false;
  }
  // Ekrany nakładkowe (SETTINGS / ARMORY): graj tylko wtedy, gdy nie jesteśmy w trakcie żywego meczu
  return !audioState.inLiveMatch;
}

/**
 * Buduje bezszwowy bufor pętli muzycznej na podstawie loopStart/loopEnd z manifestu,
 * nakładając łagodnie wybrzmienie końca frazy na start kolejnego powtórzenia.
 */
function getSeamlessMusicBuffer(ctx, srcBuffer, loopStartSec, loopEndSec) {
  if (!srcBuffer || typeof srcBuffer.getChannelData !== 'function' || typeof ctx.createBuffer !== 'function') {
    return srcBuffer;
  }

  const cached = seamlessLoopCache.get(srcBuffer);
  if (cached) return cached;

  const sr = srcBuffer.sampleRate || 48000;
  const startSec = (typeof loopStartSec === 'number' && loopStartSec >= 0) ? loopStartSec : 0;
  const endSec = (typeof loopEndSec === 'number' && loopEndSec > startSec && loopEndSec < srcBuffer.duration)
    ? loopEndSec
    : srcBuffer.duration;

  if (startSec <= 0.001 && Math.abs(endSec - srcBuffer.duration) < 0.05) {
    seamlessLoopCache.set(srcBuffer, srcBuffer);
    return srcBuffer;
  }

  const startIdx = Math.max(0, Math.floor(startSec * sr));
  const endIdx = Math.min(srcBuffer.length, Math.floor(endSec * sr));
  const loopFrames = Math.max(1, endIdx - startIdx);
  const fadeFrames = Math.min(Math.round(sr * 0.14), Math.floor(loopFrames * 0.05));
  const tailAvailable = Math.max(0, srcBuffer.length - endIdx);
  const declickFrames = Math.min(Math.round(sr * 0.004), fadeFrames);

  const channels = Math.max(1, srcBuffer.numberOfChannels || 1);
  const outBuf = ctx.createBuffer(channels, loopFrames, sr);

  for (let ch = 0; ch < channels; ch++) {
    const srcData = srcBuffer.getChannelData(ch);
    const dstData = outBuf.getChannelData(ch);
    dstData.set(srcData.subarray(startIdx, endIdx));

    // Nałóż naturalne wybrzmienie po endIdx na początek pętli i wyeliminuj ewentualny klik na 0s
    const overlapLen = Math.min(fadeFrames, tailAvailable);
    for (let i = 0; i < overlapLen; i++) {
      const headEnv = i < declickFrames ? (i / declickFrames) : 1.0;
      const tailEnv = Math.cos((i / overlapLen) * Math.PI * 0.5);
      dstData[i] = dstData[i] * headEnv + srcData[endIdx + i] * tailEnv;
    }
  }

  seamlessLoopCache.set(srcBuffer, outBuf);
  return outBuf;
}

const ARENA_PLAYLISTS = {
  arena1: ['arena1_music', 'arena1_music_2'],
  arena2: ['arena2_music', 'arena2_music_2']
};

function getPlaylistStorageKey(groupKey) {
  return `keep_it_high_${groupKey}_track_idx`;
}

function readStoredTrackIndex(groupKey, length) {
  if (!length) return 0;
  try {
    if (typeof localStorage !== 'undefined' && typeof localStorage.getItem === 'function') {
      const raw = Number.parseInt(localStorage.getItem(getPlaylistStorageKey(groupKey)) || '0', 10);
      if (Number.isFinite(raw) && raw >= 0) {
        return raw % length;
      }
    }
  } catch (_) {}
  return 0;
}

const playlistIndices = {
  arena1: readStoredTrackIndex('arena1', ARENA_PLAYLISTS.arena1.length),
  arena2: readStoredTrackIndex('arena2', ARENA_PLAYLISTS.arena2.length)
};

function writeStoredTrackIndex(groupKey, idx, length) {
  if (!groupKey || !length) return 0;
  const safeIdx = ((idx % length) + length) % length;
  playlistIndices[groupKey] = safeIdx;
  try {
    if (typeof localStorage !== 'undefined' && typeof localStorage.setItem === 'function') {
      localStorage.setItem(getPlaylistStorageKey(groupKey), String(safeIdx));
    }
  } catch (_) {}
  return safeIdx;
}

function advancePlaylistFromTrack(groupKey, trackId, playlist) {
  if (!groupKey || !Array.isArray(playlist) || playlist.length <= 1) return;
  const currentIdx = playlist.indexOf(trackId);
  const baseIdx = currentIdx >= 0 ? currentIdx : (playlistIndices[groupKey] || 0);
  writeStoredTrackIndex(groupKey, (baseIdx + 1) % playlist.length, playlist.length);
}

function resolveArenaPlaylistKey(rawId) {
  if (!rawId) return null;
  const cleaned = String(rawId).trim().toLowerCase().replace(/[-_]/g, '');
  if (cleaned === '1' || cleaned === 'arena1' || cleaned === 'hallelujah' || cleaned === 'hallelujahmountains' || cleaned === 'goryalleluja' || cleaned === 'alleluja') {
    return 'arena1';
  }
  if (cleaned === '2' || cleaned === 'arena2' || cleaned === 'pandora' || cleaned === 'arena2pandora' || cleaned === 'cyber' || cleaned === 'cyberstadium' || cleaned === 'sectorx' || cleaned === 'sektorx' || cleaned === 'arena2sectorx') {
    return 'arena2';
  }
  return null;
}

function resolveDesiredMusicPlan(gameState = audioState.gameState, activeArenaId = null) {
  if (shouldPlayMenuMusic(gameState)) {
    return { groupKey: null, trackId: 'menu_music', playlist: null, nextTrackId: null };
  }
  const resolvedArenaId = activeArenaId || (typeof window !== 'undefined' ? window.activeArenaId : null);
  const groupKey = resolveArenaPlaylistKey(resolvedArenaId);
  const playlist = groupKey ? ARENA_PLAYLISTS[groupKey] : null;
  if (playlist && playlist.length > 0) {
    const rawIdx = playlistIndices[groupKey] || 0;
    const idx = ((rawIdx % playlist.length) + playlist.length) % playlist.length;
    const nextIdx = (idx + 1) % playlist.length;
    return {
      groupKey,
      trackId: playlist[idx],
      playlist,
      nextTrackId: playlist.length > 1 ? playlist[nextIdx] : null
    };
  }
  return { groupKey: null, trackId: null, playlist: null, nextTrackId: null };
}

/**
 * Zatrzymuje natychmiast aktywny głos muzyki menu/areny i zwalnia węzły Web Audio.
 */
export function stopMenuMusicImmediate() {
  const voice = audioState.musicVoice;
  if (!voice) return;
  voice.stopped = true;
  if (voice.source) {
    voice.source.onended = null;
  }
  try { voice.source?.stop?.(); } catch (_) {}
  try { voice.source?.disconnect?.(); } catch (_) {}
  try { voice.fadeGain?.disconnect?.(); } catch (_) {}
  audioState.musicVoice = null;
}

function getTrackUserVolume() {
  return Math.max(0, Math.min(1, typeof audioState.musicVolume === 'number' ? audioState.musicVolume : 0.55));
}

function finishPlaylistVoiceAndAdvance(voiceRecord, playlist) {
  if (!voiceRecord || voiceRecord.stopped || audioState.musicVoice !== voiceRecord) return;
  voiceRecord.stopped = true;
  if (voiceRecord.source) {
    voiceRecord.source.onended = null;
  }
  try { voiceRecord.source?.stop?.(); } catch (_) {}
  try { voiceRecord.source?.disconnect?.(); } catch (_) {}
  try { voiceRecord.fadeGain?.disconnect?.(); } catch (_) {}
  advancePlaylistFromTrack(voiceRecord.groupKey, voiceRecord.trackId, playlist || voiceRecord.playlist);
  audioState.musicVoice = null;
}

/**
 * Aktualizuje stan i płynne przejścia (fade-in / fade-out) muzyki menu oraz playlist aren co klatkę.
 */
export function updateMenuMusic(dt = 1 / 60, currentGameState = audioState.gameState, activeArenaId = null) {
  const ctx = audioState.ctx;
  const musicBus = audioState.musicGain;
  if (!ctx || ctx.state !== 'running' || !musicBus) return;

  const canPlayAudio = !audioState.muted && audioState.hasUserGesture;
  const plan = canPlayAudio
    ? resolveDesiredMusicPlan(currentGameState, activeArenaId)
    : { trackId: null, playlist: null, nextTrackId: null };
  const candidateTrackId = plan.trackId;
  const trackVol = candidateTrackId ? getTrackUserVolume(candidateTrackId) : 0;
  const desiredTrackId = (candidateTrackId && trackVol > 0.001) ? candidateTrackId : null;
  const def = desiredTrackId ? SOUND_CATALOG[desiredTrackId] : null;

  const voice = audioState.musicVoice;
  const now = ctx.currentTime;

  const samePlaylist = !!(voice && plan.playlist && plan.playlist.includes(voice.trackId));
  const keepCurrentVoice = !!(voice && desiredTrackId && (voice.trackId === desiredTrackId || samePlaylist));

  if (!desiredTrackId || !def || (voice && !keepCurrentVoice)) {
    if (!voice) return;
    voice.fadeOutTimer += dt;
    if (!voice.fadingOut) {
      voice.fadingOut = true;
      voice.fadeGain.gain.cancelScheduledValues(now);
      voice.fadeGain.gain.setValueAtTime(Math.max(0.0001, voice.fadeGain.gain.value), now);
      voice.fadeGain.gain.setTargetAtTime(0.0001, now, 0.14);
    }
    if (voice.fadeOutTimer >= 0.60) {
      // Przy wyjściu z areny po odsłuchaniu fragmentu (> 8 s) kolejna wizyta odpali już następny utwór
      if (Array.isArray(voice.playlist) && voice.playlist.length > 1 && (voice.elapsedSec || 0) >= 8.0) {
        advancePlaylistFromTrack(voice.groupKey, voice.trackId, voice.playlist);
      }
      stopMenuMusicImmediate();
    }
    return;
  }

  // Jeśli głos dla tej samej ścieżki / playlisty już gra -> kontroluj koniec utworu, głośność i prefetch
  if (voice) {
    voice.elapsedSec = (voice.elapsedSec || 0) + dt;
    if (plan.nextTrackId) {
      getReadySampleForSound(plan.nextTrackId);
    }

    // Dual guard końca utworu (działa nawet jeśli przeglądarka / WebView pominie zdarzenie onended)
    if (Array.isArray(voice.playlist) && voice.playlist.length > 1 && typeof voice.endTime === 'number') {
      if (now >= voice.endTime) {
        finishPlaylistVoiceAndAdvance(voice, voice.playlist);
        return;
      }
    }

    const pauseDuck = (currentGameState === 'PAUSED' && voice.trackId !== 'menu_music') ? 0.55 : 1.0;
    const activeDef = SOUND_CATALOG[voice.trackId] || def;
    const nearEndFade = (Array.isArray(voice.playlist) && voice.playlist.length > 1 && typeof voice.endTime === 'number' && now >= voice.endTime - 0.8)
      ? Math.max(0.0001, (voice.endTime - now) / 0.8)
      : 1.0;
    const targetGain = Math.max(0.0001, activeDef.volume * (voice.entryVolume || 1.0) * getTrackUserVolume(voice.trackId) * pauseDuck * nearEndFade);
    if (voice.fadingOut || Math.abs((voice.targetGain || 0) - targetGain) > 0.004) {
      voice.fadingOut = false;
      voice.fadeOutTimer = 0;
      voice.targetGain = targetGain;
      voice.fadeGain.gain.cancelScheduledValues(now);
      voice.fadeGain.gain.setValueAtTime(Math.max(0.0001, voice.fadeGain.gain.value), now);
      voice.fadeGain.gain.setTargetAtTime(targetGain, now, nearEndFade < 1.0 ? 0.08 : 0.12);
    }
    return;
  }

  // Pobierz gotowy zdekodowany bufor wybranej ścieżki (z fallbackiem na inny gotowy utwór z playlisty przy błędzie pobierania)
  let chosenTrackId = desiredTrackId;
  let sample = getReadySampleForSound(chosenTrackId);
  if (!sample || !sample.buffer) {
    if (plan.nextTrackId) {
      const nextSample = getReadySampleForSound(plan.nextTrackId);
      const primaryEntry = audioState.manifestOverrides.get(desiredTrackId);
      const primaryFailed = primaryEntry && Array.isArray(primaryEntry.urls)
        && primaryEntry.urls.length > 0
        && primaryEntry.urls.every((u) => audioState.failedUrls.has(u));
      if (primaryFailed && nextSample && nextSample.buffer) {
        chosenTrackId = plan.nextTrackId;
        sample = nextSample;
      } else {
        return;
      }
    } else {
      return;
    }
  }

  // Wstępne pobieranie kolejnego utworu z playlisty, żeby nie było ciszy przy przejściu
  if (plan.playlist && plan.playlist.length > 1) {
    const cIdx = plan.playlist.indexOf(chosenTrackId);
    const prefetchId = plan.playlist[(Math.max(0, cIdx) + 1) % plan.playlist.length];
    if (prefetchId && prefetchId !== chosenTrackId) {
      getReadySampleForSound(prefetchId);
    }
  }

  const chosenDef = SOUND_CATALOG[chosenTrackId] || def;
  const isMultiTrackPlaylist = !!(plan.playlist && plan.playlist.length > 1);
  const srcBuffer = isMultiTrackPlaylist
    ? sample.buffer
    : getSeamlessMusicBuffer(ctx, sample.buffer, sample.entry?.loopStart, sample.entry?.loopEnd);

  const src = ctx.createBufferSource();
  src.buffer = srcBuffer;
  src.loop = !isMultiTrackPlaylist;

  const fadeGain = ctx.createGain();
  const entryVol = (typeof sample.entry?.volume === 'number') ? sample.entry.volume : 1.0;
  const pauseDuck = (currentGameState === 'PAUSED' && chosenTrackId !== 'menu_music') ? 0.55 : 1.0;
  const targetGain = Math.max(0.0001, chosenDef.volume * entryVol * trackVol * pauseDuck);

  fadeGain.gain.setValueAtTime(0.0001, now);
  fadeGain.gain.setTargetAtTime(targetGain, now, 0.35);

  src.connect(fadeGain);
  fadeGain.connect(musicBus);

  const rawDur = (typeof srcBuffer?.duration === 'number' && srcBuffer.duration > 0) ? srcBuffer.duration : 0;
  const configuredEnd = (typeof sample.entry?.loopEnd === 'number' && sample.entry.loopEnd > 1)
    ? sample.entry.loopEnd
    : rawDur;
  const effectiveDur = rawDur > 0 ? Math.min(rawDur, configuredEnd) : configuredEnd;

  const voiceRecord = {
    groupKey: isMultiTrackPlaylist ? plan.groupKey : null,
    trackId: chosenTrackId,
    playlist: isMultiTrackPlaylist ? plan.playlist : null,
    source: src,
    fadeGain,
    entryVolume: entryVol,
    targetGain,
    endTime: isMultiTrackPlaylist && effectiveDur > 0 ? (now + effectiveDur) : null,
    elapsedSec: 0,
    fadingOut: false,
    fadeOutTimer: 0,
    stopped: false
  };

  if (isMultiTrackPlaylist) {
    src.onended = () => {
      if (voiceRecord.fadingOut) return;
      finishPlaylistVoiceAndAdvance(voiceRecord, plan.playlist);
    };
  }

  src.start(now);
  audioState.musicVoice = voiceRecord;
}
