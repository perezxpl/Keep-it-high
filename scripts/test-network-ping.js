// =============================================================================
// SCRIPTS/TEST-NETWORK-PING.JS - TESTY JEDNOSTKOWE POMIARU RTT I HUD PINGU
// Weryfikuje wygładzanie 3 probek, progi kolorow, timeout > 7000 ms, reset,
// formatowanie etykiet oraz renderowanie plakietki na Canvas HUD.
// =============================================================================

import assert from 'node:assert';
import {
  WS_PING_INTERVAL_MS,
  WS_PING_TIMEOUT_MS,
  PING_HISTORY_SIZE,
  getPingTier,
  recordPingSample,
  checkPingTimeout,
  resetPingMetrics,
  computeNetworkPingInfo,
  formatPingLabel,
  renderMatchPingBadge
} from '../js/network/ping.js';

function createMockCtx() {
  const texts = [];
  const rects = [];
  const arcs = [];
  return {
    texts,
    rects,
    arcs,
    font: '',
    fillStyle: '',
    strokeStyle: '',
    lineWidth: 1,
    textAlign: 'left',
    textBaseline: 'alphabetic',
    save() {},
    restore() {},
    beginPath() {},
    fill() {},
    stroke() {},
    measureText(str) {
      return { width: String(str).length * 6.5 };
    },
    roundRect(x, y, w, h, r) {
      rects.push({ x, y, w, h, r });
    },
    rect(x, y, w, h) {
      rects.push({ x, y, w, h, r: 0 });
    },
    arc(x, y, r) {
      arcs.push({ x, y, r });
    },
    fillText(str, x, y) {
      texts.push({ str, x, y });
    }
  };
}

function run() {
  assert.strictEqual(WS_PING_INTERVAL_MS, 2500, 'Interwal pingowania musi wynosic 2500 ms');
  assert.strictEqual(WS_PING_TIMEOUT_MS, 7000, 'Timeout PONG musi wynosic 7000 ms');
  assert.strictEqual(PING_HISTORY_SIZE, 3, 'Okno sredniej kroczacej musi miec 3 probki');

  console.log('1. Wygladzanie sredniej kroczacej z 3 probek...');
  const state = { ping: 0, pingMs: null, pingStatus: 'connecting', pingHistory: [], lastPongAt: 0, lastPingSentAt: 0 };
  assert.strictEqual(recordPingSample(state, 30, 1000), 30);
  assert.strictEqual(recordPingSample(state, 60, 3500), 45);
  assert.strictEqual(recordPingSample(state, 90, 6000), 60);
  // 4. probka wypycha najstarsza (30): srednia z [60, 90, 120] = 90
  assert.strictEqual(recordPingSample(state, 120, 8500), 90);
  assert.strictEqual(state.pingMs, 90);
  assert.strictEqual(state.ping, 90);
  assert.strictEqual(state.pingStatus, 'online');
  assert.strictEqual(recordPingSample(state, Number.NaN, 9000), null);

  console.log('2. Progi kolorow jakosci pingu (< 95, 95..150, > 150, offline)...');
  assert.strictEqual(getPingTier(0, 'online'), 'good');
  assert.strictEqual(getPingTier(60, 'online'), 'good');
  assert.strictEqual(getPingTier(94, 'online'), 'good');
  assert.strictEqual(getPingTier(95, 'online'), 'warn');
  assert.strictEqual(getPingTier(120, 'online'), 'warn');
  assert.strictEqual(getPingTier(150, 'online'), 'warn');
  assert.strictEqual(getPingTier(151, 'online'), 'bad');
  assert.strictEqual(getPingTier(240, 'online'), 'bad');
  assert.strictEqual(getPingTier(35, 'offline'), 'offline');
  assert.strictEqual(getPingTier(null, 'online'), 'offline');
  assert.strictEqual(computeNetworkPingInfo({ pingMs: 92, pingStatus: 'online' }).tier, 'good');
  assert.strictEqual(computeNetworkPingInfo({ pingMs: 115, pingStatus: 'online' }).tier, 'warn');
  assert.strictEqual(computeNetworkPingInfo({ pingMs: 170, pingStatus: 'online' }).tier, 'bad');

  console.log('3. Timeout PONG (> 7000 ms) oraz reset po rozlaczeniu...');
  assert.strictEqual(checkPingTimeout(state, 8500 + 7000), false, 'Dokladnie 7000 ms nie powinno jeszcze wygaszac');
  assert.strictEqual(state.pingMs, 90);
  assert.strictEqual(checkPingTimeout(state, 8500 + 7001), true, 'Powyzej 7000 ms musi wyzerowac pingMs');
  assert.strictEqual(state.pingMs, null);
  assert.strictEqual(state.pingHistory.length, 0);
  assert.strictEqual(state.pingStatus, 'connecting');
  assert.strictEqual(formatPingLabel(computeNetworkPingInfo(state)), '--- ms');

  resetPingMetrics(state, 'offline');
  assert.strictEqual(state.pingMs, null);
  assert.strictEqual(state.pingStatus, 'offline');
  assert.strictEqual(formatPingLabel(computeNetworkPingInfo(state)), 'OFFLINE');

  console.log('4. Renderowanie plakietki HUD na desktopie i mobile (odstep od przycisku pauzy)...');
  const desktopCtx = createMockCtx();
  renderMatchPingBadge(desktopCtx, 1280, 720, false, { pingMs: 38, status: 'online', tier: 'good' });
  assert.strictEqual(desktopCtx.texts.length, 1);
  assert.strictEqual(desktopCtx.texts[0].str, '38 ms');
  assert.strictEqual(desktopCtx.rects.length, 1);
  assert.ok(desktopCtx.rects[0].x + desktopCtx.rects[0].w <= 1280 - 14);

  const mobileCtx = createMockCtx();
  renderMatchPingBadge(mobileCtx, 844, 390, true, { pingMs: 165, status: 'online', tier: 'bad' });
  assert.strictEqual(mobileCtx.texts.length, 1);
  assert.strictEqual(mobileCtx.texts[0].str, '165 ms');
  // Przycisk pauzy mobile zajmuje right: 6px + width: 26px = [812..838], plakietka musi konczyc sie <= 804
  assert.ok(mobileCtx.rects[0].x + mobileCtx.rects[0].w <= 844 - 40, 'Plakietka HUD mobile nie moze nachodzic na przycisk pauzy');

  console.log('[PASS] Testy jednostkowe RTT pingu oraz HUD przeszly pomyslnie.');
}

run();
