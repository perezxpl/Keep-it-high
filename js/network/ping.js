// =============================================================================
// JS/NETWORK/PING.JS - POMIAR RTT, WYGLADZANIE PROBKI ORAZ RENDEROWANIE HUD PINGU
// Czysty modul bez zaleznosci zwrotnych (0 cycles w js/network/)
// Standard: Zero emojis, ES Module
// =============================================================================

export const WS_PING_INTERVAL_MS = 2500;
export const WS_PING_TIMEOUT_MS = 7000;
export const PING_HISTORY_SIZE = 3;

export const PING_TIER_GOOD_MAX = 59;
export const PING_TIER_WARN_MAX = 120;

export const PING_PALETTE = {
  good: {
    dot: '#22c55e',
    text: '#86efac',
    border: 'rgba(34, 197, 94, 0.45)',
    bg: 'rgba(6, 22, 16, 0.80)'
  },
  warn: {
    dot: '#eab308',
    text: '#fde047',
    border: 'rgba(234, 179, 8, 0.48)',
    bg: 'rgba(24, 18, 6, 0.80)'
  },
  bad: {
    dot: '#ef4444',
    text: '#fca5a5',
    border: 'rgba(239, 68, 68, 0.50)',
    bg: 'rgba(28, 8, 10, 0.82)'
  },
  offline: {
    dot: '#64748b',
    text: '#94a3b8',
    border: 'rgba(100, 116, 139, 0.42)',
    bg: 'rgba(10, 15, 26, 0.80)'
  }
};

/**
 * Zwraca prog jakosciowy pingu ('good' < 60, 'warn' 60..120, 'bad' > 120, 'offline').
 */
export function getPingTier(pingMs, status = 'online') {
  if (status !== 'online' || typeof pingMs !== 'number' || !Number.isFinite(pingMs) || pingMs < 0) {
    return 'offline';
  }
  if (pingMs < 60) return 'good';
  if (pingMs <= 120) return 'warn';
  return 'bad';
}

/**
 * Rejestruje nowa probke RTT, wygładza srednia z ostatnich 3 probek i aktualizuje stan.
 */
export function recordPingSample(stateObj, sampleMs, now = Date.now()) {
  if (!stateObj || typeof sampleMs !== 'number' || !Number.isFinite(sampleMs)) return null;
  const clamped = Math.max(0, Math.min(9999, Math.round(sampleMs)));

  if (!Array.isArray(stateObj.pingHistory)) {
    stateObj.pingHistory = [];
  }
  stateObj.pingHistory.push(clamped);
  if (stateObj.pingHistory.length > PING_HISTORY_SIZE) {
    stateObj.pingHistory.splice(0, stateObj.pingHistory.length - PING_HISTORY_SIZE);
  }

  let sum = 0;
  for (let i = 0; i < stateObj.pingHistory.length; i++) {
    sum += stateObj.pingHistory[i];
  }
  const smoothed = Math.round(sum / stateObj.pingHistory.length);

  stateObj.pingMs = smoothed;
  stateObj.ping = smoothed;
  stateObj.pingStatus = 'online';
  stateObj.lastPongAt = now;
  return smoothed;
}

/**
 * Sprawdza czy uplynal limit czasu oczekiwania na PONG (> 7000 ms).
 * Gdy brak odpowiedzi przez > 7000 ms, zeruje pingMs = null i czysci historie.
 */
export function checkPingTimeout(stateObj, now = Date.now(), timeoutMs = WS_PING_TIMEOUT_MS) {
  if (!stateObj) return false;
  const refTime = (typeof stateObj.lastPongAt === 'number' && stateObj.lastPongAt > 0)
    ? stateObj.lastPongAt
    : (typeof stateObj.lastPingSentAt === 'number' ? stateObj.lastPingSentAt : 0);

  if (refTime > 0 && (now - refTime) > timeoutMs) {
    const hadValue = (stateObj.pingMs !== null && stateObj.pingMs !== undefined) || (stateObj.pingHistory && stateObj.pingHistory.length > 0);
    stateObj.pingMs = null;
    stateObj.ping = 0;
    stateObj.pingHistory = [];
    if (stateObj.pingStatus === 'online') {
      stateObj.pingStatus = 'connecting';
    }
    return hadValue;
  }
  return false;
}

/**
 * Zeruje stan pomiaru pingu przy rozlaczeniu lub zamknieciu gniazda.
 */
export function resetPingMetrics(stateObj, nextStatus = 'offline') {
  if (!stateObj) return;
  stateObj.pingMs = null;
  stateObj.ping = 0;
  stateObj.pingStatus = nextStatus;
  stateObj.lastPongAt = 0;
  stateObj.lastPingSentAt = 0;
  stateObj.lastPingSent = 0;
  stateObj.pingHistory = [];
}

/**
 * Zwraca czysty obiekt informacji o pingu { pingMs, status, tier }.
 */
export function computeNetworkPingInfo(stateObj) {
  const status = (stateObj && (stateObj.pingStatus === 'online' || stateObj.pingStatus === 'connecting'))
    ? stateObj.pingStatus
    : 'offline';
  const pingMs = (status === 'online' && stateObj && typeof stateObj.pingMs === 'number' && Number.isFinite(stateObj.pingMs))
    ? Math.max(0, Math.round(stateObj.pingMs))
    : null;
  const tier = getPingTier(pingMs, status);
  return { pingMs, status, tier };
}

/**
 * Formatuje zwięzłą etykietę tekstową dla paska stanu lub HUD.
 */
export function formatPingLabel(pingInfo) {
  if (!pingInfo) return 'OFFLINE';
  if (pingInfo.pingMs !== null && pingInfo.status === 'online') {
    return `${pingInfo.pingMs} ms`;
  }
  if (pingInfo.status === 'connecting') {
    return '--- ms';
  }
  return 'OFFLINE';
}

/**
 * Rysuje kompaktowa etykiete pingu w prawym gornym rogu HUD podczas meczu multiplayer.
 */
export function renderMatchPingBadge(ctx, W, H, isMobile, pingInfo, options = {}) {
  if (!ctx || !pingInfo) return;

  const label = (pingInfo.pingMs !== null && pingInfo.status === 'online')
    ? `${pingInfo.pingMs} ms`
    : (pingInfo.status === 'connecting' ? '--- ms' : 'OFFLINE');
  const palette = PING_PALETTE[pingInfo.tier] || PING_PALETTE.offline;
  const safeRight = (typeof options.safeRight === 'number' && options.safeRight > 0) ? options.safeRight : 0;

  ctx.save();
  ctx.font = isMobile ? '800 9px monospace' : '800 10.5px monospace';
  const textW = ctx.measureText(label).width;
  const dotR = isMobile ? 2.6 : 3.2;
  const padX = isMobile ? 6 : 8;
  const gap = isMobile ? 4 : 5;
  const pillW = Math.ceil(padX + dotR * 2 + gap + textW + padX);
  const pillH = isMobile ? 20 : 24;

  // Odstep po prawej na mobile chroni przycisk pauzy HUD (.hud-pause-button 26x26) oraz notch safe-area
  const rightMargin = isMobile ? Math.max(40, safeRight + 38) : Math.max(14, safeRight + 14);
  const pillX = Math.round(W - rightMargin - pillW);
  const pillY = isMobile ? 7 : 10;

  ctx.fillStyle = palette.bg;
  ctx.strokeStyle = palette.border;
  ctx.lineWidth = 1.0;
  ctx.beginPath();
  if (ctx.roundRect) ctx.roundRect(pillX, pillY, pillW, pillH, isMobile ? 4 : 5);
  else ctx.rect(pillX, pillY, pillW, pillH);
  ctx.fill();
  ctx.stroke();

  const dotCx = pillX + padX + dotR;
  const midY = pillY + pillH * 0.5;
  ctx.fillStyle = palette.dot;
  ctx.beginPath();
  ctx.arc(dotCx, midY, dotR, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = palette.text;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText(label, dotCx + dotR + gap, midY + 0.5);
  ctx.restore();
}
