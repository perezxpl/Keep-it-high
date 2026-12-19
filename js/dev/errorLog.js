// =============================================================================
// DEV/ERRORLOG.JS - LEKKI REJESTRATOR BLEDOW DLA PANELU DEV (MOBILE / MP)
// Bezalokacyjny w normalnej grze bufor ostatnich 25 bledow (ZERO EMOJIS)
// =============================================================================

export const MAX_ERROR_LOG_ENTRIES = 25;

export const errorLogState = {
  entries: [],
  totalCount: 0,
  initialized: false,
  copyBtnEl: null
};

function formatShortStack(rawStack) {
  if (!rawStack) return '';
  const lines = String(rawStack).split('\n');
  const trimmed = [];
  for (let i = 0; i < lines.length && trimmed.length < 5; i++) {
    const line = lines[i].trim();
    if (line) trimmed.push(line);
  }
  return trimmed.join('\n  ');
}

function formatTimestamp(ms) {
  const d = new Date(ms);
  const hh = String(d.getHours()).padStart(2, '0');
  const mm = String(d.getMinutes()).padStart(2, '0');
  const ss = String(d.getSeconds()).padStart(2, '0');
  const mmm = String(d.getMilliseconds()).padStart(3, '0');
  return `${hh}:${mm}:${ss}.${mmm}`;
}

function fallbackCopyText(text) {
  if (typeof document === 'undefined' || !document.body) return false;
  try {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.setAttribute('readonly', '');
    ta.style.cssText = 'position:fixed;left:-9999px;top:0;opacity:0;';
    document.body.appendChild(ta);
    ta.focus();
    ta.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(ta);
    return ok;
  } catch (_) {
    return false;
  }
}

export function updateDevErrorCopyButtonUI(btnOverride = null) {
  const btn = btnOverride || errorLogState.copyBtnEl || (typeof document !== 'undefined' ? document.getElementById('dev-error-copy-btn') : null);
  if (!btn) return;
  const count = errorLogState.totalCount;
  btn.textContent = `KOPIUJ B\u0141\u0118DY (${count})`;
  if (count > 0) {
    btn.style.borderColor = '#ef4444';
    btn.style.color = '#fca5a5';
    btn.style.boxShadow = '0 0 10px rgba(239, 68, 68, 0.35)';
  } else {
    btn.style.borderColor = '#64748b';
    btn.style.color = '#cbd5e1';
    btn.style.boxShadow = '';
  }
}

export function recordDevError(source, errorOrMsg, extraLocation = '') {
  const src = String(source || 'UNKNOWN').slice(0, 32);
  let msg = '';
  let stack = '';

  if (errorOrMsg && typeof errorOrMsg === 'object') {
    msg = String(errorOrMsg.message || errorOrMsg.reason || errorOrMsg.name || errorOrMsg);
    stack = formatShortStack(errorOrMsg.stack || '');
  } else {
    msg = String(errorOrMsg ?? 'Unknown error');
  }

  if (extraLocation && !stack) {
    stack = String(extraLocation).slice(0, 180);
  }
  msg = msg.slice(0, 260);

  const now = Date.now();
  errorLogState.totalCount += 1;

  const entries = errorLogState.entries;
  const last = entries.length > 0 ? entries[entries.length - 1] : null;
  if (last && last.source === src && last.message === msg) {
    last.count += 1;
    last.lastTs = now;
  } else {
    if (entries.length >= MAX_ERROR_LOG_ENTRIES) {
      entries.shift();
    }
    entries.push({
      ts: now,
      lastTs: now,
      source: src,
      message: msg,
      stack,
      count: 1
    });
  }

  updateDevErrorCopyButtonUI();
}

export function clearDevErrorLog() {
  errorLogState.entries.length = 0;
  errorLogState.totalCount = 0;
  updateDevErrorCopyButtonUI();
}

export function getDevErrorReport() {
  const lines = [];
  const win = typeof window !== 'undefined' ? window : null;
  const arenaId = win?.activeArenaId || 'unknown';
  const gs = win?.GAME_STATE?.current || win?.gameState || 'unknown';
  const ws = win?.wsState || null;
  const dm = win?.deathmatchState || null;
  const ua = (typeof navigator !== 'undefined' && navigator.userAgent) ? navigator.userAgent : 'node';

  lines.push('=== MAD OPS DEV ERROR LOG ===');
  lines.push(`DATA: ${new Date().toISOString()}`);
  lines.push(`ARENA: ${arenaId} | STAN: ${gs} | TRYB: ${dm?.mode || 'N/A'} | CZAS: ${typeof dm?.timeRemaining === 'number' ? dm.timeRemaining.toFixed(2) : 'N/A'}`);
  if (ws && ws.connected) {
    lines.push(`MP: room=${ws.roomCode || ws.roomId || '?'} host=${Boolean(ws.isHost)} players=${ws.playersCount || 1} ping=${ws.ping ?? '?'}ms`);
  } else {
    lines.push('MP: offline');
  }
  lines.push(`SUMA BLEDOW: ${errorLogState.totalCount} (WPISY: ${errorLogState.entries.length}/${MAX_ERROR_LOG_ENTRIES})`);
  lines.push(`UA: ${ua}`);
  lines.push('');

  if (errorLogState.entries.length === 0) {
    lines.push('Brak zarejestrowanych bledow.');
  } else {
    for (let i = 0; i < errorLogState.entries.length; i++) {
      const e = errorLogState.entries[i];
      const repeatInfo = e.count > 1 ? ` (x${e.count}, ostatni ${formatTimestamp(e.lastTs)})` : '';
      lines.push(`[${i + 1}] ${formatTimestamp(e.ts)} [${e.source}] ${e.message}${repeatInfo}`);
      if (e.stack) {
        lines.push(`  ${e.stack}`);
      }
    }
  }
  return lines.join('\n');
}

export function copyDevErrorsToClipboard(btnOverride = null) {
  const btn = btnOverride || errorLogState.copyBtnEl || (typeof document !== 'undefined' ? document.getElementById('dev-error-copy-btn') : null);
  const report = getDevErrorReport();

  const onCopied = () => {
    if (!btn) return;
    btn.textContent = 'SKOPIOWANO!';
    btn.style.borderColor = '#22c55e';
    btn.style.color = '#4ade80';
    btn.style.boxShadow = '0 0 12px rgba(34, 197, 94, 0.55)';
    setTimeout(() => {
      updateDevErrorCopyButtonUI(btn);
    }, 1800);
  };

  if (typeof navigator !== 'undefined' && navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
    navigator.clipboard.writeText(report).then(onCopied).catch(() => {
      fallbackCopyText(report);
      onCopied();
    });
  } else {
    fallbackCopyText(report);
    onCopied();
  }
  return report;
}

export function registerDevErrorCopyButton(btnEl) {
  errorLogState.copyBtnEl = btnEl || null;
  updateDevErrorCopyButtonUI(errorLogState.copyBtnEl);
}

export function initDevErrorLog() {
  if (errorLogState.initialized || typeof window === 'undefined') return;
  errorLogState.initialized = true;

  window.addEventListener('error', (event) => {
    const loc = event?.filename ? `${event.filename}:${event.lineno || 0}:${event.colno || 0}` : '';
    recordDevError('WINDOW_ERROR', event?.error || event?.message || 'Unknown window error', loc);
  });

  window.addEventListener('unhandledrejection', (event) => {
    recordDevError('PROMISE_REJECT', event?.reason || 'Unhandled promise rejection');
  });

  window.recordDevError = recordDevError;
  window.getDevErrorReport = getDevErrorReport;
  window.clearDevErrorLog = clearDevErrorLog;
}
