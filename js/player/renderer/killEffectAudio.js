// =========================================================================
// PLAYER/RENDERER/KILLEFFECTAUDIO.JS - PROCEDURALNE DZWIEKI WEB AUDIO DLA KILL FX
// Zero plikow audio, wspoldzielony AudioContext (audioState), bezpieczne na iOS
// =========================================================================

import { audioState } from '../../audio/state.js';
import { ensureAudioContext } from '../../audio/logic.js';
import { camera, getCanvasLogicalWidth, getCanvasLogicalHeight } from '../../camera.js';

const _lastKillFxSoundAt = {
  killfx_8bit: 0,
  killfx_cards: 0
};

function getSharedNoiseBuffer(ctx) {
  if (audioState.noiseBuffer && audioState.noiseBuffer.sampleRate === ctx.sampleRate) {
    return audioState.noiseBuffer;
  }
  const len = Math.floor(ctx.sampleRate * 0.45);
  const buf = ctx.createBuffer(1, len, ctx.sampleRate);
  const data = buf.getChannelData(0);
  for (let i = 0; i < len; i++) {
    data[i] = Math.random() * 2 - 1;
  }
  audioState.noiseBuffer = buf;
  return buf;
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
  const marginX = Math.max(180, viewW * 0.16);
  const marginY = Math.max(150, viewH * 0.18);
  return (
    x >= camera.x - marginX &&
    x <= camera.x + viewW + marginX &&
    y >= camera.y - marginY &&
    y <= camera.y + viewH + marginY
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

function createStage(ctx, destNode, pan) {
  if (typeof ctx.createStereoPanner === 'function' && Math.abs(pan) > 0.03) {
    const panner = ctx.createStereoPanner();
    panner.pan.setValueAtTime(pan, ctx.currentTime);
    panner.connect(destNode);
    return panner;
  }
  return destNode;
}

function play8BitSynth(ctx, out, now, gain, isHeadshot) {
  // 1. Schodkowe zejscie fali prostokatnej (540 Hz -> 400 Hz -> 270 Hz -> 140 Hz, ~220 ms)
  const osc = ctx.createOscillator();
  const oscG = ctx.createGain();
  osc.type = 'square';
  osc.frequency.setValueAtTime(540, now);
  osc.frequency.setValueAtTime(400, now + 0.052);
  osc.frequency.setValueAtTime(270, now + 0.106);
  osc.frequency.setValueAtTime(140, now + 0.162);

  oscG.gain.setValueAtTime(0.0001, now);
  oscG.gain.linearRampToValueAtTime(gain * 0.52, now + 0.006);
  oscG.gain.setValueAtTime(gain * 0.46, now + 0.175);
  oscG.gain.exponentialRampToValueAtTime(0.0001, now + 0.228);

  const lpf = ctx.createBiquadFilter();
  lpf.type = 'lowpass';
  lpf.frequency.setValueAtTime(3400, now);

  osc.connect(lpf);
  lpf.connect(oscG);
  oscG.connect(out);
  osc.start(now);
  osc.stop(now + 0.235);

  // 2. Krotki, ostry trzask szumu 8-bit na starcie rozpadu
  const noise = ctx.createBufferSource();
  noise.buffer = getSharedNoiseBuffer(ctx);
  const flt = ctx.createBiquadFilter();
  flt.type = 'bandpass';
  flt.Q.setValueAtTime(1.8, now);
  flt.frequency.setValueAtTime(2400, now);

  const nG = ctx.createGain();
  nG.gain.setValueAtTime(0.0001, now);
  nG.gain.linearRampToValueAtTime(gain * 0.62, now + 0.004);
  nG.gain.exponentialRampToValueAtTime(0.0001, now + 0.068);

  noise.connect(flt);
  flt.connect(nG);
  nG.connect(out);
  noise.start(now, 0.02, 0.075);
  noise.stop(now + 0.078);

  // 3. Headshot: klasyczny 2-tonowy dzwiek monety (988 Hz -> 1318 Hz, ~140 ms)
  if (isHeadshot) {
    const coinStart = now + 0.075;
    const coin = ctx.createOscillator();
    const coinG = ctx.createGain();
    coin.type = 'square';
    coin.frequency.setValueAtTime(988, coinStart);
    coin.frequency.setValueAtTime(1318, coinStart + 0.055);

    coinG.gain.setValueAtTime(0.0001, coinStart);
    coinG.gain.linearRampToValueAtTime(gain * 0.42, coinStart + 0.006);
    coinG.gain.setValueAtTime(gain * 0.36, coinStart + 0.095);
    coinG.gain.exponentialRampToValueAtTime(0.0001, coinStart + 0.145);

    const coinLpf = ctx.createBiquadFilter();
    coinLpf.type = 'lowpass';
    coinLpf.frequency.setValueAtTime(4200, coinStart);

    coin.connect(coinLpf);
    coinLpf.connect(coinG);
    coinG.connect(out);
    coin.start(coinStart);
    coin.stop(coinStart + 0.155);
  }
}

function playCardsSynth(ctx, out, now, gain, isHeadshot) {
  // Seria 6 krotkich, ostrych impulsow tasowania / wachlowania talii (1800-4500 Hz, 26-34 ms)
  const noiseBuf = getSharedNoiseBuffer(ctx);
  const pulseCount = isHeadshot ? 7 : 6;
  const freqs = [2100, 2650, 3250, 3900, 4400, 2900, 4500];
  let offset = 0;

  for (let i = 0; i < pulseCount; i++) {
    const t0 = now + offset;
    const stepMs = 0.026 + (i % 3) * 0.004;
    offset += stepMs;

    const src = ctx.createBufferSource();
    src.buffer = noiseBuf;

    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.Q.setValueAtTime(2.8, t0);
    bp.frequency.setValueAtTime(freqs[i % freqs.length], t0);

    const pG = ctx.createGain();
    const amp = gain * (0.68 + (i === 0 ? 0.16 : 0) - i * 0.05);
    pG.gain.setValueAtTime(0.0001, t0);
    pG.gain.linearRampToValueAtTime(Math.max(0.08, amp), t0 + 0.003);
    pG.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.024);

    src.connect(bp);
    bp.connect(pG);
    pG.connect(out);
    src.start(t0, (i * 0.037) % 0.28, 0.03);
    src.stop(t0 + 0.03);
  }

  // Headshot: subtelny, ostry blysk zlotego Asa na koncu wachlarza
  if (isHeadshot) {
    const tAce = now + offset - 0.02;
    const ace = ctx.createOscillator();
    const aceG = ctx.createGain();
    ace.type = 'triangle';
    ace.frequency.setValueAtTime(1760, tAce);
    ace.frequency.exponentialRampToValueAtTime(2637, tAce + 0.09);

    aceG.gain.setValueAtTime(0.0001, tAce);
    aceG.gain.linearRampToValueAtTime(gain * 0.30, tAce + 0.008);
    aceG.gain.exponentialRampToValueAtTime(0.0001, tAce + 0.12);

    ace.connect(aceG);
    aceG.connect(out);
    ace.start(tAce);
    ace.stop(tAce + 0.125);
  }
}

/**
 * Odtwarza proceduralny dzwiek Web Audio dla wybranego efektu eliminacji.
 * Bezpieczne przy wyciszeniu, braku gestu uzytkownika na iOS i poza zasięgiem kamery.
 */
export function playKillEffectSound(killFxId, opts = {}) {
  if (killFxId !== 'killfx_8bit' && killFxId !== 'killfx_cards') return false;
  if (audioState.muted) return false;
  if ((audioState.sfxVolume ?? 1) <= 0.001 || (audioState.masterVolume ?? 1) <= 0.001) return false;

  const forcePreview = Boolean(opts.forcePreview);
  if (!forcePreview && audioState.gameState === 'MENU') return false;

  const isLocalKiller = Boolean(opts.isLocalKiller);
  if (!forcePreview && !isLocalKiller) {
    if (!isWorldPointInCameraHearingRange(opts.x, opts.y)) return false;
  }

  const nowMs = (typeof performance !== 'undefined' && typeof performance.now === 'function')
    ? performance.now()
    : Date.now();
  if (!forcePreview && (nowMs - (_lastKillFxSoundAt[killFxId] || 0)) < 95) {
    return false;
  }

  let ctx = audioState.ctx;
  if (forcePreview) {
    ctx = ensureAudioContext(true);
    if (ctx && ctx.state === 'suspended' && typeof ctx.resume === 'function') {
      try { ctx.resume().catch(() => {}); } catch (_) {}
    }
  } else if (!ctx) {
    ctx = ensureAudioContext(false);
  }

  if (!ctx || ctx.state !== 'running') return false;

  const dest = audioState.sfxGain || audioState.masterGain || ctx.destination;
  if (!dest) return false;

  _lastKillFxSoundAt[killFxId] = nowMs;

  try {
    const isHeadshot = Boolean(opts.isHeadshot);
    const pan = forcePreview ? 0 : computeStereoPan(opts.x);
    const baseGain = (isHeadshot ? 0.56 : 0.44) * (forcePreview ? 0.92 : (isLocalKiller ? 1.0 : 0.78));
    const stage = createStage(ctx, dest, pan);
    const t0 = ctx.currentTime + 0.004;

    if (killFxId === 'killfx_8bit') {
      play8BitSynth(ctx, stage, t0, baseGain, isHeadshot);
    } else if (killFxId === 'killfx_cards') {
      playCardsSynth(ctx, stage, t0, baseGain, isHeadshot);
    }
    return true;
  } catch (_) {
    return false;
  }
}
