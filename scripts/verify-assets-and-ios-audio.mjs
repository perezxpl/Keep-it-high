import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = path.resolve(__dirname, '..');
const AUDIO_DIR = path.join(ROOT, 'assets', 'audio');
const ALLOWED_WAV_LOOPS = new Set(['jetpack_loop.wav', 'minigun_loop.wav']);

function hasValidMp3Header(buf) {
  if (!buf || buf.length < 3) return false;
  if (buf[0] === 0x49 && buf[1] === 0x44 && buf[2] === 0x33) return true; // ID3
  return buf[0] === 0xff && (buf[1] & 0xe0) === 0xe0; // MPEG sync frame (e.g. 0xFF 0xFB / 0xF3 / 0xF2)
}

function hasValidWavHeader(buf) {
  return buf && buf.length >= 44
    && buf.toString('ascii', 0, 4) === 'RIFF'
    && buf.toString('ascii', 8, 12) === 'WAVE';
}

function hasValidWebpHeader(buf) {
  return buf && buf.length >= 12
    && buf.toString('ascii', 0, 4) === 'RIFF'
    && buf.toString('ascii', 8, 12) === 'WEBP';
}

// 1. Verify assets/audio/ directory has 0 .ogg files, only 2 loop .wav files (22050 Hz mono 16-bit PCM), and valid .mp3 files
const audioEntries = fs.readdirSync(AUDIO_DIR);
const oggFiles = audioEntries.filter((f) => f.toLowerCase().endsWith('.ogg'));
const wavFiles = audioEntries.filter((f) => f.toLowerCase().endsWith('.wav')).sort();
const mp3Files = audioEntries.filter((f) => f.toLowerCase().endsWith('.mp3')).sort();

assert.equal(oggFiles.length, 0, `Expected 0 .ogg files in assets/audio/, found: ${oggFiles.join(', ')}`);
assert.deepEqual(wavFiles, [...ALLOWED_WAV_LOOPS].sort(), `Only loop WAVs allowed in assets/audio/, found: ${wavFiles.join(', ')}`);
assert.ok(mp3Files.length === 105, `Expected 105 .mp3 files in assets/audio/, found: ${mp3Files.length}`);

for (const file of mp3Files) {
  const full = path.join(AUDIO_DIR, file);
  const buf = fs.readFileSync(full);
  assert.ok(buf.length > 0, `Empty MP3 file: ${file}`);
  assert.ok(hasValidMp3Header(buf), `Invalid MP3 header in ${file}: ${buf.subarray(0, 4).toString('hex')}`);
}

for (const file of wavFiles) {
  const full = path.join(AUDIO_DIR, file);
  const buf = fs.readFileSync(full);
  assert.ok(hasValidWavHeader(buf), `Invalid WAV header in ${file}`);
  const audioFmt = buf.readUInt16LE(20);
  const channels = buf.readUInt16LE(22);
  const sampleRate = buf.readUInt32LE(24);
  const bitsPerSample = buf.readUInt16LE(34);
  assert.equal(audioFmt, 1, `${file} must be uncompressed PCM`);
  assert.equal(channels, 1, `${file} must be mono`);
  assert.equal(sampleRate, 22050, `${file} must be 22050 Hz`);
  assert.equal(bitsPerSample, 16, `${file} must be 16-bit`);
}
console.log(`[PASS] Audited assets/audio/: 0 .ogg, ${mp3Files.length} valid .mp3, ${wavFiles.length} lean mono 22050Hz .wav loops.`);

// 2. Verify audio manifest references resolve cleanly (0 .ogg, 0 missing files)
const manifest = JSON.parse(fs.readFileSync(path.join(AUDIO_DIR, 'manifest.json'), 'utf8'));
let audioEntryCount = 0;
for (const [soundId, spec] of Object.entries(manifest.files || {})) {
  if (spec === null) continue;
  const srcList = typeof spec === 'string'
    ? [spec]
    : (Array.isArray(spec) ? spec : (Array.isArray(spec?.src) ? spec.src : (spec?.src ? [spec.src] : [])));
  assert.ok(srcList.length > 0, `Sound ${soundId} has empty src`);
  for (const rel of srcList) {
    const cleanRel = rel.split('?')[0];
    assert.ok(!/\.ogg$/i.test(cleanRel), `Manifest entry ${soundId} still references .ogg: ${cleanRel}`);
    if (/\.wav$/i.test(cleanRel)) {
      assert.ok(ALLOWED_WAV_LOOPS.has(cleanRel), `Non-loop .wav referenced in manifest (${soundId}): ${cleanRel}`);
    }
    const full = path.join(AUDIO_DIR, cleanRel);
    assert.ok(fs.existsSync(full), `Missing manifest audio file: ${full}`);
    assert.ok(fs.statSync(full).size > 0, `Empty manifest audio file: ${full}`);
    audioEntryCount++;
  }
}
console.log(`[PASS] Verified ${audioEntryCount} manifest audio references (0 .ogg, 0 missing).`);

// 3. Verify 0 .png files in assets/, valid WebP headers, and all assets/ references in index.html, js/, css/
function walkFiles(dir, extRegex, out = []) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, e.name);
    if (e.isDirectory()) walkFiles(full, extRegex, out);
    else if (extRegex.test(e.name)) out.push(full);
  }
  return out;
}

const ALLOWED_ICON_PNGS = new Map([
  ['assets/icons/favicon-16x16.png', [16, 16]],
  ['assets/icons/favicon-32x32.png', [32, 32]],
  ['assets/icons/apple-touch-icon.png', [180, 180]],
  ['assets/icons/icon-192.png', [192, 192]],
  ['assets/icons/icon-512.png', [512, 512]]
]);

function hasValidPngHeader(buf) {
  return buf && buf.length >= 24
    && buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47
    && buf[4] === 0x0d && buf[5] === 0x0a && buf[6] === 0x1a && buf[7] === 0x0a;
}

const assetsPngs = walkFiles(path.join(ROOT, 'assets'), /\.png$/i);
const unexpectedPngs = assetsPngs.filter((f) => !ALLOWED_ICON_PNGS.has(path.relative(ROOT, f).replace(/\\/g, '/')));
assert.equal(unexpectedPngs.length, 0, `Unexpected .png files in assets/: ${unexpectedPngs.map((f) => path.relative(ROOT, f)).join(', ')}`);

for (const [relIcon, [expectedW, expectedH]] of ALLOWED_ICON_PNGS.entries()) {
  const fullIcon = path.join(ROOT, relIcon);
  assert.ok(fs.existsSync(fullIcon), `Missing required icon PNG: ${relIcon}`);
  const buf = fs.readFileSync(fullIcon);
  assert.ok(hasValidPngHeader(buf), `Invalid PNG header in ${relIcon}`);
  const w = buf.readUInt32BE(16);
  const h = buf.readUInt32BE(20);
  assert.equal(w, expectedW, `Icon ${relIcon} width mismatch: expected ${expectedW}, got ${w}`);
  assert.equal(h, expectedH, `Icon ${relIcon} height mismatch: expected ${expectedH}, got ${h}`);
}

const assetsWebps = walkFiles(path.join(ROOT, 'assets'), /\.webp$/i);
for (const webpFile of assetsWebps) {
  const hdr = fs.readFileSync(webpFile).subarray(0, 12);
  assert.ok(hasValidWebpHeader(hdr), `Invalid WebP header in ${path.relative(ROOT, webpFile)}`);
}

const codeFiles = [
  path.join(ROOT, 'index.html'),
  ...walkFiles(path.join(ROOT, 'js'), /\.(js|css|html)$/i),
  ...walkFiles(path.join(ROOT, 'css'), /\.(js|css|html)$/i)
];
const assetRefRegex = /['"](\.?\/?assets\/[^'"]+?\.(?:webp|png|svg|wav|mp3|ogg|json)(?:\?[^'"]*)?)['"]/gi;
let checkedRefs = 0;
for (const f of codeFiles) {
  const txt = fs.readFileSync(f, 'utf8');
  let m;
  while ((m = assetRefRegex.exec(txt)) !== null) {
    const raw = m[1];
    const cleanRel = raw.split('?')[0].replace(/^\.\//, '').replace(/\\/g, '/');
    assert.ok(!/\.ogg(\?|$)/i.test(raw), `Stale .ogg asset reference in ${path.relative(ROOT, f)}: ${raw}`);
    if (/\.png(\?|$)/i.test(raw)) {
      assert.ok(ALLOWED_ICON_PNGS.has(cleanRel), `Non-allowlisted .png asset reference in ${path.relative(ROOT, f)}: ${raw}`);
    }
    const rel = cleanRel;
    const full = path.join(ROOT, rel);
    assert.ok(fs.existsSync(full), `Dead asset reference in ${path.relative(ROOT, f)}: ${raw}`);
    assert.ok(fs.statSync(full).size > 0, `Empty asset file: ${full}`);
    checkedRefs++;
  }
}
console.log(`[PASS] Verified ${assetsWebps.length} WebP assets & ${checkedRefs} static URLs in index.html/js/css (0 dead links, 0 .png/.ogg).`);

// 4. Unit test iOS Safari/WebKit hardening in js/audio/*
const winListeners = new Map();
const docListeners = new Map();
let resumeCalls = 0;
let bufferStarts = 0;
let decodeCallbackUsed = false;

class FakeNode {
  connect() { return this; }
  disconnect() {}
}
class FakeGain extends FakeNode {
  constructor() {
    super();
    this.gain = {
      value: 1,
      setValueAtTime() {},
      setTargetAtTime() {},
      cancelScheduledValues() {},
      linearRampToValueAtTime() {},
      exponentialRampToValueAtTime() {}
    };
  }
}
class FakeCompressor extends FakeNode {
  constructor() {
    super();
    const p = { setValueAtTime() {} };
    this.threshold = p; this.knee = p; this.ratio = p; this.attack = p; this.release = p;
  }
}
class FakeBufferSource extends FakeNode {
  constructor() {
    super();
    this.buffer = null;
    this.onended = null;
    this.playbackRate = { setValueAtTime() {} };
  }
  start() { bufferStarts++; }
  stop() {}
}
class FakeAudioContext {
  constructor() {
    this.state = 'suspended';
    this.sampleRate = 44100;
    this.currentTime = 0;
    this.destination = {};
    this._listeners = new Map();
  }
  addEventListener(evt, fn) {
    if (!this._listeners.has(evt)) this._listeners.set(evt, []);
    this._listeners.get(evt).push(fn);
  }
  emit(evt) {
    for (const fn of (this._listeners.get(evt) || [])) fn();
  }
  createGain() { return new FakeGain(); }
  createDynamicsCompressor() { return new FakeCompressor(); }
  createBuffer(ch, len, sr) { return { numberOfChannels: ch, length: len, sampleRate: sr, getChannelData: () => new Float32Array(len) }; }
  createBufferSource() { return new FakeBufferSource(); }
  createOscillator() {
    const p = { setValueAtTime() {}, exponentialRampToValueAtTime() {}, linearRampToValueAtTime() {} };
    return Object.assign(new FakeNode(), { type: 'sine', frequency: p, start() {}, stop() {} });
  }
  createBiquadFilter() {
    const p = { setValueAtTime() {}, exponentialRampToValueAtTime() {}, linearRampToValueAtTime() {} };
    return Object.assign(new FakeNode(), { type: 'lowpass', frequency: p, Q: p });
  }
  createConstantSource() { return new FakeNode(); }
  resume() {
    resumeCalls++;
    this.state = 'running';
    return Promise.resolve();
  }
  decodeAudioData(buf, ok) {
    decodeCallbackUsed = true;
    ok({ duration: 0.1 });
    return undefined;
  }
}

globalThis.window = {
  AudioContext: FakeAudioContext,
  addEventListener(evt, fn) {
    if (!winListeners.has(evt)) winListeners.set(evt, []);
    winListeners.get(evt).push(fn);
  }
};
globalThis.document = {
  hidden: false,
  addEventListener(evt, fn) {
    if (!docListeners.has(evt)) docListeners.set(evt, []);
    docListeners.get(evt).push(fn);
  }
};
Object.defineProperty(globalThis, 'navigator', {
  configurable: true,
  value: { audioSession: { type: 'ambient' } }
});
globalThis.fetch = async () => ({
  ok: true,
  json: async () => ({ files: {} }),
  arrayBuffer: async () => new ArrayBuffer(8)
});

const rootUrl = `file:///${ROOT.replace(/\\/g, '/')}`;
const { audioState } = await import(`${rootUrl}/js/audio/state.js`);
const { initAudio, playSound } = await import(`${rootUrl}/js/audio/logic.js`);
const { loadAndDecodeSampleUrl } = await import(`${rootUrl}/js/audio/samples.js`);

initAudio();
assert.ok(winListeners.has('touchstart'), 'touchstart unlock listener bound');
assert.ok(winListeners.has('touchend'), 'touchend unlock listener bound');
assert.ok(winListeners.has('pointerdown'), 'pointerdown unlock listener bound');
assert.ok(winListeners.has('click'), 'click unlock listener bound');
assert.ok(docListeners.has('visibilitychange'), 'visibilitychange listener bound');

winListeners.get('touchend')[0]();
assert.equal(audioState.hasUserGesture, true);
assert.equal(audioState.silentUnlockDone, true);
assert.equal(globalThis.navigator.audioSession.type, 'playback');
assert.equal(resumeCalls, 1);
assert.equal(bufferStarts, 1);

audioState.ctx.state = 'interrupted';
audioState.ctx.emit('statechange');
assert.equal(audioState.silentUnlockDone, false, 'silentUnlockDone resets on interrupted statechange');

globalThis.document.hidden = false;
docListeners.get('visibilitychange')[0]();
assert.equal(resumeCalls, 2);
assert.equal(audioState.ctx.state, 'running');
assert.equal(audioState.silentUnlockDone, true);
assert.equal(bufferStarts, 2);

audioState.ctx.state = 'interrupted';
audioState.silentUnlockDone = false;
playSound('ui_click', { force: true });
assert.equal(resumeCalls, 3);
assert.equal(audioState.ctx.state, 'running');

const decoded = await loadAndDecodeSampleUrl('./assets/audio/ui_click_1.mp3');
assert.equal(decodeCallbackUsed, true);
assert.ok(decoded && decoded.duration === 0.1);

console.log('[PASS] iOS Safari/WebKit audio hardening unit tests passed.');
