// =========================================================================
// JS/PLAYER/RENDERER/KILLEFFECTAUDIO.JS - PROCEDURALNE DZWIEKI KILL FX
// Podpiete pod istniejacy silnik Web Audio (audioState + ensureAudioContext):
// - ZERO osobnego AudioContext, ZERO plikow audio, bezpieczne na iOS
// - Respektuje globalne wyciszenie (muted) oraz suwak glosnosci SFX
// - Odtwarza dzwiek wylacznie w zasiegu kamery lub przy zabojstwie lokalnym
// =========================================================================

import { audioState } from '../../audio/state.js';
import { ensureAudioContext } from '../../audio/logic.js';
import { camera, getCanvasLogicalWidth, getCanvasLogicalHeight } from '../../camera.js';

const _lastKillFxSoundAt = {
  killfx_gravity: 0,
  killfx_katana: 0,
  killfx_cryo: 0
};

function getSharedNoiseBuffer(ctx) {
  if (audioState.noiseBuffer && audioState.noiseBuffer.sampleRate === ctx.sampleRate) {
    return audioState.noiseBuffer;
  }
  const length = Math.floor(ctx.sampleRate * 1.2);
  const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < length; i++) {
    data[i] = Math.random() * 2 - 1;
  }
  audioState.noiseBuffer = buffer;
  return buffer;
}

function isWorldPointInCameraHearingRange(x, y) {
  if (!camera || typeof x !== 'number' || typeof y !== 'number') return true;
  const zoom = Math.max(0.25, camera.zoom || 1);
  const viewW = (typeof camera.viewWidth === 'number' && camera.viewWidth > 0)
    ? camera.viewWidth
    : (getCanvasLogicalWidth() / zoom);
  const viewH = (typeof camera.viewHeight === 'number' && camera.viewHeight > 0)
    ? camera.viewHeight
    : (getCanvasLogicalHeight() / zoom);
  const margin = 140;
  return (
    x >= camera.x - margin &&
    x <= camera.x + viewW + margin &&
    y >= camera.y - margin &&
    y <= camera.y + viewH + margin
  );
}

function computeStereoPan(x) {
  if (!camera || typeof x !== 'number') return 0;
  const zoom = Math.max(0.25, camera.zoom || 1);
  const viewW = (typeof camera.viewWidth === 'number' && camera.viewWidth > 0)
    ? camera.viewWidth
    : (getCanvasLogicalWidth() / zoom);
  if (viewW <= 1) return 0;
  const center = camera.x + viewW * 0.5;
  const norm = (x - center) / (viewW * 0.55);
  return Math.max(-0.75, Math.min(0.75, norm));
}

function createStage(ctx, destNode, pan, durationSec) {
  const now = ctx.currentTime;
  const stageGain = ctx.createGain();
  let outNode = stageGain;
  if (typeof ctx.createStereoPanner === 'function' && Math.abs(pan) > 0.03) {
    const panner = ctx.createStereoPanner();
    panner.pan.setValueAtTime(pan, now);
    stageGain.connect(panner);
    outNode = panner;
  }
  outNode.connect(destNode);
  const cleanupMs = Math.max(80, Math.round(durationSec * 1000) + 80);
  if (typeof setTimeout === 'function') {
    setTimeout(() => {
      try { stageGain.disconnect(); } catch (_) {}
      if (outNode !== stageGain) {
        try { outNode.disconnect(); } catch (_) {}
      }
    }, cleanupMs);
  }
  return { now, out: stageGain };
}

function playGravitySynth(ctx, out, now, gain) {
  // 1. Zassanie sinusoidy (180 Hz -> 55 Hz -> 140 Hz, ~220 ms)
  const osc = ctx.createOscillator();
  const g = ctx.createGain();
  osc.type = 'sine';
  osc.frequency.setValueAtTime(180, now);
  osc.frequency.exponentialRampToValueAtTime(55, now + 0.13);
  osc.frequency.exponentialRampToValueAtTime(140, now + 0.21);

  g.gain.setValueAtTime(0.0001, now);
  g.gain.linearRampToValueAtTime(gain * 0.65, now + 0.04);
  g.gain.linearRampToValueAtTime(gain * 0.92, now + 0.19);
  g.gain.exponentialRampToValueAtTime(0.0001, now + 0.225);
  osc.connect(g);
  g.connect(out);
  osc.start(now);
  osc.stop(now + 0.24);

  // 2. Gleboki basowy impuls kolapsu (t = +205 ms)
  const sub = ctx.createOscillator();
  const subG = ctx.createGain();
  sub.type = 'sine';
  sub.frequency.setValueAtTime(108, now + 0.205);
  sub.frequency.exponentialRampToValueAtTime(34, now + 0.36);

  subG.gain.setValueAtTime(0.0001, now + 0.20);
  subG.gain.linearRampToValueAtTime(gain * 1.10, now + 0.212);
  subG.gain.exponentialRampToValueAtTime(0.0001, now + 0.38);
  sub.connect(subG);
  subG.connect(out);
  sub.start(now + 0.20);
  sub.stop(now + 0.40);

  // Subtelny szum zapadniecia fali uderzeniowej
  const noise = ctx.createBufferSource();
  noise.buffer = getSharedNoiseBuffer(ctx);
  const flt = ctx.createBiquadFilter();
  flt.type = 'bandpass';
  flt.Q.setValueAtTime(1.4, now + 0.20);
  flt.frequency.setValueAtTime(950, now + 0.20);
  flt.frequency.exponentialRampToValueAtTime(220, now + 0.34);
  const nG = ctx.createGain();
  nG.gain.setValueAtTime(0.0001, now + 0.20);
  nG.gain.linearRampToValueAtTime(gain * 0.36, now + 0.21);
  nG.gain.exponentialRampToValueAtTime(0.0001, now + 0.34);
  noise.connect(flt);
  flt.connect(nG);
  nG.connect(out);
  noise.start(now + 0.20, 0.1, 0.16);
  noise.stop(now + 0.36);
}

function playKatanaSynth(ctx, out, now, gain) {
  // 1. Szybki, ostry swist stali (szum pasmowy 2200 Hz -> 6000 Hz, ~165 ms)
  const noise = ctx.createBufferSource();
  noise.buffer = getSharedNoiseBuffer(ctx);
  const flt = ctx.createBiquadFilter();
  flt.type = 'bandpass';
  flt.Q.setValueAtTime(2.6, now);
  flt.frequency.setValueAtTime(2200, now);
  flt.frequency.exponentialRampToValueAtTime(6000, now + 0.12);

  const nG = ctx.createGain();
  nG.gain.setValueAtTime(0.0001, now);
  nG.gain.linearRampToValueAtTime(gain * 0.92, now + 0.012);
  nG.gain.exponentialRampToValueAtTime(0.0001, now + 0.17);
  noise.connect(flt);
  flt.connect(nG);
  nG.connect(out);
  noise.start(now, 0.05, 0.19);
  noise.stop(now + 0.19);

  // 2. Metaliczny dzwonkowy ton ostrza (~2800 Hz + harmoniczna)
  const ring = ctx.createOscillator();
  const ringG = ctx.createGain();
  ring.type = 'triangle';
  ring.frequency.setValueAtTime(2840, now + 0.008);
  ring.frequency.exponentialRampToValueAtTime(2520, now + 0.18);

  ringG.gain.setValueAtTime(0.0001, now + 0.008);
  ringG.gain.linearRampToValueAtTime(gain * 0.44, now + 0.015);
  ringG.gain.exponentialRampToValueAtTime(0.0001, now + 0.19);
  ring.connect(ringG);
  ringG.connect(out);
  ring.start(now + 0.008);
  ring.stop(now + 0.20);

  const overtone = ctx.createOscillator();
  const ovG = ctx.createGain();
  overtone.type = 'sine';
  overtone.frequency.setValueAtTime(4260, now + 0.018);
  overtone.frequency.exponentialRampToValueAtTime(3680, now + 0.15);
  ovG.gain.setValueAtTime(0.0001, now + 0.018);
  ovG.gain.linearRampToValueAtTime(gain * 0.20, now + 0.024);
  ovG.gain.exponentialRampToValueAtTime(0.0001, now + 0.16);
  overtone.connect(ovG);
  ovG.connect(out);
  overtone.start(now + 0.018);
  overtone.stop(now + 0.17);
}

function playCryoSynth(ctx, out, now, gain) {
  // Seria 4 bardzo krotkich, wysokich krystalicznych trzaskow (3200 - 5800 Hz, ~200 ms)
  const cracks = [
    { delay: 0.000, f0: 5400, f1: 3600, dur: 0.048, amp: 0.56 },
    { delay: 0.032, f0: 4100, f1: 5800, dur: 0.042, amp: 0.46 },
    { delay: 0.072, f0: 3400, f1: 4950, dur: 0.052, amp: 0.40 },
    { delay: 0.118, f0: 4800, f1: 3250, dur: 0.068, amp: 0.34 }
  ];
  for (let i = 0; i < cracks.length; i++) {
    const c = cracks[i];
    const t0 = now + c.delay;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(c.f0, t0);
    osc.frequency.exponentialRampToValueAtTime(c.f1, t0 + c.dur);
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.linearRampToValueAtTime(gain * c.amp, t0 + 0.004);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + c.dur);
    osc.connect(g);
    g.connect(out);
    osc.start(t0);
    osc.stop(t0 + c.dur + 0.01);
  }

  // Krotki krystaliczny szum rozsypujacych sie odlamkow
  const noise = ctx.createBufferSource();
  noise.buffer = getSharedNoiseBuffer(ctx);
  const hp = ctx.createBiquadFilter();
  hp.type = 'highpass';
  hp.frequency.setValueAtTime(3600, now);
  const nG = ctx.createGain();
  nG.gain.setValueAtTime(0.0001, now);
  nG.gain.linearRampToValueAtTime(gain * 0.42, now + 0.01);
  nG.gain.exponentialRampToValueAtTime(0.0001, now + 0.20);
  noise.connect(hp);
  hp.connect(nG);
  nG.connect(out);
  noise.start(now, 0.2, 0.22);
  noise.stop(now + 0.22);
}

/**
 * Odtwarza proceduralny dzwiek wybranego efektu Kill FX przez wspoldzielony AudioContext.
 * Bezpieczne w srodowiskach Node, na iOS (gdy AudioContext jest zablokowany) oraz w MENU.
 */
export function playKillEffectSound(killFxId, { x = null, y = null, isLocalKiller = false, isHeadshot = false, forcePreview = false } = {}) {
  if (typeof window === 'undefined') return false;
  if (audioState.muted) return false;
  if ((audioState.masterVolume ?? 0.8) <= 0.001 || (audioState.sfxVolume ?? 0.85) <= 0.001) return false;

  if (!forcePreview) {
    if (window.isMenuShowcase || audioState.gameState === 'MENU') return false;
    if (!isLocalKiller && !isWorldPointInCameraHearingRange(x, y)) return false;
  }

  // Anty-spam (min. 90 ms miedzy identycznymi efektami)
  const nowMs = (typeof performance !== 'undefined' ? performance.now() : Date.now());
  if (!forcePreview && _lastKillFxSoundAt[killFxId] && (nowMs - _lastKillFxSoundAt[killFxId]) < 90) {
    return false;
  }

  const ctx = forcePreview ? ensureAudioContext() : audioState.ctx;
  if (!ctx) return false;

  if (ctx.state === 'suspended' || ctx.state === 'interrupted') {
    if (forcePreview) {
      try {
        const p = ctx.resume?.();
        if (p && typeof p.catch === 'function') p.catch(() => {});
      } catch (_) {}
    }
    if (ctx.state !== 'running') return false;
  }

  const destNode = forcePreview ? (audioState.uiGain || audioState.sfxGain) : audioState.sfxGain;
  if (!destNode) return false;

  const baseGain = isHeadshot ? 0.56 : 0.46;
  const pan = forcePreview ? 0 : computeStereoPan(x);

  try {
    if (killFxId === 'killfx_gravity') {
      const { now, out } = createStage(ctx, destNode, pan, 0.42);
      playGravitySynth(ctx, out, now, baseGain);
      _lastKillFxSoundAt[killFxId] = nowMs;
      return true;
    }
    if (killFxId === 'killfx_katana') {
      const { now, out } = createStage(ctx, destNode, pan, 0.24);
      playKatanaSynth(ctx, out, now, baseGain);
      _lastKillFxSoundAt[killFxId] = nowMs;
      return true;
    }
    if (killFxId === 'killfx_cryo') {
      const { now, out } = createStage(ctx, destNode, pan, 0.25);
      playCryoSynth(ctx, out, now, baseGain);
      _lastKillFxSoundAt[killFxId] = nowMs;
      return true;
    }
  } catch (_) {
    return false;
  }
  return false;
}
