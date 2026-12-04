// =============================================================================
// JS/UI/PAUSEMENU.JS - 3-ZAKLADKOWY TACTICAL PAUSE HUB
// 1. TABELA WYNIKOW (odznaki rang, K/D/PKT, ping, grupowanie TDM / FFA / Zombie)
// 2. KLASA I BRON (pendingMatchLoadout nakladany automatycznie przy respawnie)
// 3. OPCJE (osadzony panel dzwieku, grafiki i sterowania)
// Standard: Zero emojis, ES Module, 0 cykli w js/ui/
// =============================================================================

import { playUiClick, playUiHover, playUiResume } from '../audio/index.js';
import { CLASSES } from '../classes/index.js';
import { deathmatchState, DEATHMATCH_MODES, TEAMS } from '../deathmatch/index.js';
import { isZombieModeActive, zombieState } from '../zombie/index.js';
import { getActiveBots } from '../bot.js';
import { getActiveRemotePlayers } from '../networkPlayers.js';
import { isNetworkActive, wsState } from '../network.js';
import { getNetworkPingInfo } from '../networkWebSocket.js';
import { getPingTier, formatPingLabel } from '../network/ping.js';
import { resolveRankBadgeInfo, getLocalPlayerRankInfo, resolveDeterministicBotRank } from '../progression.js';
import {
  ARMORY_CATALOG,
  getStoredLoadout,
  setPendingMatchLoadout,
  getPendingMatchLoadout,
  clearPendingMatchLoadout,
  createPendingLoadoutSpec,
  normalizeLoadoutClassId
} from '../loadout/index.js';
import { syncFormControls, switchTab as switchSettingsTab } from './settingsUI.js';
import { bindQuickTap } from './uiState.js';
import { toggleFullscreen, syncFullscreenButtonsUI } from './fullscreen.js';

export const PAUSE_TABS = ['scoreboard', 'loadout', 'settings'];

export const pauseMenuState = {
  activeTab: 'scoreboard',
  isBound: false,
  _uiRef: null,
  _leaveConfirmArmed: false,
  _leaveConfirmTimer: null,
  _refreshInterval: null
};

function escapeHtml(text) {
  return String(text || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function getWeaponShortName(id, slotCategory) {
  const list = slotCategory === 'pocket2'
    ? ARMORY_CATALOG.pocket2
    : (ARMORY_CATALOG.pocket1?.[slotCategory] || []);
  const found = list.find(w => w.id === id);
  return found ? found.name : String(id || '---');
}

/**
 * Generuje czysty wektorowy symbol odznaki rangi w SVG (zero emotikon).
 */
export function renderRankInsigniaSvg(rankInfo, size = 18) {
  const info = rankInfo || resolveRankBadgeInfo(null);
  const border = info.borderColor || '#38bdf8';
  const fill = info.tierColor || '#7dd3fc';
  const type = info.insigniaType || 'bars';
  const count = info.insigniaCount || 1;

  let inner = '';
  if (type === 'bars') {
    if (count === 1) {
      inner = `<rect x="6" y="10.2" width="12" height="2.4" rx="0.6" fill="${fill}"/>`;
    } else {
      inner = `<rect x="6" y="8" width="12" height="2.2" rx="0.6" fill="${fill}"/><rect x="6" y="12.2" width="12" height="2.2" rx="0.6" fill="${fill}"/>`;
    }
  } else if (type === 'chevrons' || type === 'chevrons_bar') {
    const startY = count === 2 ? 10.5 : 8.5;
    const step = 3.2;
    for (let i = 0; i < count; i++) {
      const y = startY + i * step;
      inner += `<polyline points="7.5,${y + 1.8} 12,${y - 1.5} 16.5,${y + 1.8}" fill="none" stroke="${fill}" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="miter"/>`;
    }
    if (type === 'chevrons_bar') {
      inner += `<rect x="7.5" y="16.2" width="9" height="1.6" rx="0.4" fill="${fill}"/>`;
    }
  } else if (type === 'diamonds') {
    if (count === 1) {
      inner = `<polygon points="12,6.5 15.8,11.5 12,16.5 8.2,11.5" fill="${fill}"/>`;
    } else if (count === 2) {
      inner = `<polygon points="9.2,7.5 11.7,11.5 9.2,15.5 6.7,11.5" fill="${fill}"/><polygon points="14.8,7.5 17.3,11.5 14.8,15.5 12.3,11.5" fill="${fill}"/>`;
    } else {
      inner = `<polygon points="12,5.8 14.2,9 12,12.2 9.8,9" fill="${fill}"/><polygon points="8.6,10.6 10.6,13.6 8.6,16.6 6.6,13.6" fill="${fill}"/><polygon points="15.4,10.6 17.4,13.6 15.4,16.6 13.4,13.6" fill="${fill}"/>`;
    }
  } else {
    const starPath = (cx, cy, rOut) => {
      const rIn = rOut * 0.42;
      const pts = [];
      for (let i = 0; i < 8; i++) {
        const r = (i % 2 === 0) ? rOut : rIn;
        const a = (i * Math.PI) / 4 - Math.PI / 2;
        pts.push(`${(cx + Math.cos(a) * r).toFixed(1)},${(cy + Math.sin(a) * r).toFixed(1)}`);
      }
      return `<polygon points="${pts.join(' ')}" fill="${fill}"/>`;
    };
    if (count === 1) {
      inner = starPath(12, 11.5, 4.6);
    } else if (count === 2) {
      inner = starPath(8.8, 11.5, 3.6) + starPath(15.2, 11.5, 3.6);
    } else {
      inner = starPath(12, 8.6, 3.1) + starPath(8.2, 13.8, 2.9) + starPath(15.8, 13.8, 2.9);
      if (type === 'stars_crown') {
        inner += `<rect x="8.2" y="4.5" width="7.6" height="1.5" rx="0.5" fill="#ef4444"/>`;
      }
    }
  }

  return `<svg class="pause-rank-svg" viewBox="0 0 24 24" width="${size}" height="${size}" aria-hidden="true">` +
    `<path d="M5 3 H19 Q20.5 3 20.5 4.5 V14.5 L12 20.5 L3.5 14.5 V4.5 Q3.5 3 5 3 Z" fill="#0b1222" stroke="${border}" stroke-width="1.5"/>` +
    inner +
    `</svg>`;
}

/**
 * Buduje znormalizowane dane tabeli wynikow dla wszystkich uczestnikow meczu
 * (gracz lokalny, zdalni gracze, boty AI) w trybach TDM, FFA oraz Zombie.
 */
export function buildPauseScoreboardData(options = {}) {
  const localPlayer = options.localPlayer !== undefined
    ? options.localPlayer
    : ((typeof window !== 'undefined' && window.player) ? window.player : null);
  const activeBots = Array.isArray(options.activeBots)
    ? options.activeBots
    : (typeof getActiveBots === 'function' ? getActiveBots() : []);
  const remotePlayers = Array.isArray(options.remotePlayers)
    ? options.remotePlayers
    : (typeof getActiveRemotePlayers === 'function' ? getActiveRemotePlayers() : []);
  const dm = options.dmState || deathmatchState;
  const zombieActive = (options.zombieActive !== undefined) ? !!options.zombieActive : isZombieModeActive();
  const zStats = options.zombieStats || zombieState?.stats || {};
  const ws = options.wsStateRef || wsState;
  const networkOnline = (options.networkActive !== undefined) ? !!options.networkActive : isNetworkActive();
  const localPingInfo = options.localPingInfo || getNetworkPingInfo();
  const localRankInfo = options.localRankInfo || getLocalPlayerRankInfo();

  const rawMode = zombieActive
    ? 'ZOMBIE'
    : ((dm?.mode === DEATHMATCH_MODES.FFA || ws?.mode === 'FFA') ? 'FFA' : 'TDM');

  const participants = Array.isArray(dm?.participants) ? dm.participants : [];
  const wsRoomPlayers = Array.isArray(ws?.roomPlayers) ? ws.roomPlayers : [];
  const seenRefs = new Set();
  const entries = [];

  const pushEntry = (entityRef, dmEntry = null, indexFallback = 0) => {
    if (!entityRef && !dmEntry) return;
    if (entityRef && seenRefs.has(entityRef)) return;
    if (entityRef) seenRefs.add(entityRef);

    const isLocal = !!(
      (localPlayer && entityRef === localPlayer) ||
      (dmEntry && dmEntry.isPlayer && !entityRef?.isRemote && !entityRef?.isBot)
    );
    const isBot = !!entityRef?.isBot;
    const team = entityRef?.team || dmEntry?.team || (isLocal ? (dm?.playerTeam || TEAMS.CYAN) : TEAMS.ORANGE);
    const rawName = (entityRef?.name && String(entityRef.name).trim())
      || (dmEntry?.name && String(dmEntry.name).replace(/\s*\[(TY|AI)\]$/i, '').trim())
      || (isLocal ? 'OPERATOR' : (isBot ? `BOT ${indexFallback + 1}` : `GRACZ ${indexFallback + 1}`));

    const kills = Math.max(0, Number(dmEntry?.kills ?? entityRef?.kills ?? 0) || 0);
    const deaths = Math.max(0, Number(dmEntry?.deaths ?? entityRef?.deaths ?? 0) || 0);
    const points = (typeof dmEntry?.points === 'number' && Number.isFinite(dmEntry.points))
      ? Math.round(dmEntry.points)
      : (kills * 100);

    let rankInfo;
    if (isLocal) {
      rankInfo = localRankInfo;
    } else if (isBot) {
      rankInfo = resolveDeterministicBotRank(entityRef?.botIndex ?? indexFallback, rawName);
    } else {
      const wsPlayer = wsRoomPlayers.find(rp => rp && entityRef?.peerId && rp.id === entityRef.peerId);
      rankInfo = resolveRankBadgeInfo({
        rankId: entityRef?.rankId || wsPlayer?.rankId || null,
        xp: entityRef?.rankXp ?? wsPlayer?.rankXp
      });
    }

    let pingLabel = 'LOKALNY';
    let pingTier = 'local';
    if (isBot) {
      pingLabel = 'BOT';
      pingTier = 'bot';
    } else if (networkOnline) {
      if (isLocal) {
        pingLabel = formatPingLabel(localPingInfo);
        pingTier = localPingInfo.tier || 'offline';
      } else {
        const wsPlayer = wsRoomPlayers.find(rp => rp && entityRef?.peerId && rp.id === entityRef.peerId);
        const rpPing = (typeof entityRef?.pingMs === 'number' && Number.isFinite(entityRef.pingMs))
          ? Math.round(entityRef.pingMs)
          : ((typeof wsPlayer?.pingMs === 'number' && Number.isFinite(wsPlayer.pingMs)) ? Math.round(wsPlayer.pingMs) : null);
        if (rpPing !== null) {
          pingLabel = `${rpPing} ms`;
          pingTier = getPingTier(rpPing, 'online');
        } else {
          pingLabel = 'ONLINE';
          pingTier = 'good';
        }
      }
    }

    entries.push({
      id: entityRef?.peerId || entityRef?.id || dmEntry?.id || `row_${entries.length}`,
      name: rawName,
      isLocal,
      isBot,
      isDead: !!entityRef?.isDead,
      team,
      kills,
      deaths,
      points,
      rankInfo,
      pingLabel,
      pingTier
    });
  };

  for (let i = 0; i < participants.length; i++) {
    const pEntry = participants[i];
    if (!pEntry) continue;
    const ref = pEntry.ref || null;
    if (ref && ref.isBot && ref.active === false) continue;
    if (ref && ref.isRemote && ref.active === false) continue;
    pushEntry(ref, pEntry, i);
  }

  if (localPlayer && !seenRefs.has(localPlayer)) {
    const dmSelf = participants.find(p => p && p.isPlayer);
    pushEntry(localPlayer, dmSelf || null, 0);
  }
  remotePlayers.forEach((rp, idx) => {
    if (rp && rp.active && !seenRefs.has(rp)) {
      const dmMatch = participants.find(p => p && (p.ref === rp || (rp.peerId && p.id === rp.peerId)));
      pushEntry(rp, dmMatch || null, idx);
    }
  });
  activeBots.forEach((b, idx) => {
    if (b && b.active && !seenRefs.has(b)) {
      const dmMatch = participants.find(p => p && (p.ref === b || (b.id && p.id === b.id)));
      pushEntry(b, dmMatch || null, idx);
    }
  });

  const sortRows = (a, b) => {
    if (b.points !== a.points) return b.points - a.points;
    if (b.kills !== a.kills) return b.kills - a.kills;
    if (a.deaths !== b.deaths) return a.deaths - b.deaths;
    return a.name.localeCompare(b.name);
  };

  const localTeam = (localPlayer?.team === TEAMS.ORANGE || dm?.playerTeam === TEAMS.ORANGE)
    ? TEAMS.ORANGE
    : TEAMS.CYAN;

  if (rawMode === 'TDM') {
    const cyanRows = entries.filter(e => e.team === TEAMS.CYAN).sort(sortRows);
    const orangeRows = entries.filter(e => e.team !== TEAMS.CYAN).sort(sortRows);
    const cyanScore = (typeof dm?.teamScores?.[TEAMS.CYAN] === 'number')
      ? dm.teamScores[TEAMS.CYAN]
      : cyanRows.reduce((acc, r) => acc + r.kills, 0);
    const orangeScore = (typeof dm?.teamScores?.[TEAMS.ORANGE] === 'number')
      ? dm.teamScores[TEAMS.ORANGE]
      : orangeRows.reduce((acc, r) => acc + r.kills, 0);

    const groups = localTeam === TEAMS.CYAN
      ? [
          { team: TEAMS.CYAN, label: 'DRUŻYNA NIEBIESKA (ALPHA)', score: cyanScore, rows: cyanRows },
          { team: TEAMS.ORANGE, label: 'DRUŻYNA CZERWONA (BETA)', score: orangeScore, rows: orangeRows }
        ]
      : [
          { team: TEAMS.ORANGE, label: 'DRUŻYNA CZERWONA (BETA)', score: orangeScore, rows: orangeRows },
          { team: TEAMS.CYAN, label: 'DRUŻYNA NIEBIESKA (ALPHA)', score: cyanScore, rows: cyanRows }
        ];

    return {
      mode: 'TDM',
      networkOnline,
      cyanScore,
      orangeScore,
      localTeam,
      groups,
      entries: [...cyanRows, ...orangeRows].sort(sortRows),
      zombieKilled: zStats?.killed || 0
    };
  }

  const sorted = [...entries].sort(sortRows);
  return {
    mode: rawMode,
    networkOnline,
    cyanScore: 0,
    orangeScore: 0,
    localTeam,
    groups: [
      {
        team: 'ALL',
        label: rawMode === 'ZOMBIE' ? 'PRZETRWANIE // PLAGA ZOMBIE' : 'KLASYFIKACJA FREE-FOR-ALL',
        score: sorted.reduce((acc, r) => acc + r.kills, 0),
        rows: sorted
      }
    ],
    entries: sorted,
    zombieKilled: zStats?.killed || 0
  };
}

function renderScoreboardRowsHtml(rows) {
  if (!rows || rows.length === 0) {
    return '<div class="pause-sb-empty">Brak aktywnych uczestnikow w meczu.</div>';
  }
  return rows.map((row) => {
    const rowCls = [
      'pause-sb-row',
      row.isLocal ? 'is-local' : '',
      row.isDead ? 'is-dead' : '',
      row.team === TEAMS.CYAN ? 'team-cyan' : (row.team === TEAMS.ORANGE ? 'team-orange' : 'team-ffa')
    ].filter(Boolean).join(' ');
    const badgeSvg = renderRankInsigniaSvg(row.rankInfo, 18);
    const selfTag = row.isLocal ? '<span class="pause-sb-tag tag-you">TY</span>' : '';
    const deadTag = row.isDead ? '<span class="pause-sb-tag tag-dead">MARTWY</span>' : '';
    return `
      <div class="${rowCls}">
        <div class="pause-sb-cell pause-sb-player">
          <span class="pause-sb-badge" title="${escapeHtml(row.rankInfo?.label || 'Szeregowy')}">${badgeSvg}</span>
          <span class="pause-sb-name">${escapeHtml(row.name)}</span>
          ${selfTag}${deadTag}
        </div>
        <div class="pause-sb-cell pause-sb-num">${row.kills}</div>
        <div class="pause-sb-cell pause-sb-num">${row.deaths}</div>
        <div class="pause-sb-cell pause-sb-num pause-sb-pts">${row.points}</div>
        <div class="pause-sb-cell pause-sb-ping ping-${row.pingTier}">${escapeHtml(row.pingLabel)}</div>
      </div>
    `;
  }).join('');
}

export function renderPauseScoreboard() {
  const host = document.getElementById('pause-pane-scoreboard');
  if (!host) return;
  const data = buildPauseScoreboardData();

  let summaryHtml = '';
  if (data.mode === 'TDM') {
    summaryHtml = `
      <div class="pause-sb-summary">
        <div class="pause-sb-team-pill team-cyan ${data.localTeam === TEAMS.CYAN ? 'is-yours' : ''}">
          <span>NIEBIESCY</span><strong>${data.cyanScore}</strong>
        </div>
        <span class="pause-sb-vs">VS</span>
        <div class="pause-sb-team-pill team-orange ${data.localTeam === TEAMS.ORANGE ? 'is-yours' : ''}">
          <strong>${data.orangeScore}</strong><span>CZERWONI</span>
        </div>
      </div>
    `;
  } else {
    const extra = data.mode === 'ZOMBIE' ? ` // ELIMINACJE ZOMBIE: ${data.zombieKilled}` : '';
    summaryHtml = `
      <div class="pause-sb-summary">
        <span class="pause-sb-mode-pill">${data.mode === 'ZOMBIE' ? 'TRYB PLAGI ZOMBIE' : 'KAŻDY NA KAŻDEGO (FFA)'}${extra}</span>
      </div>
    `;
  }

  const groupsHtml = data.groups.map((grp) => `
    <div class="pause-sb-group ${grp.team === TEAMS.CYAN ? 'team-cyan' : (grp.team === TEAMS.ORANGE ? 'team-orange' : '')}">
      ${data.mode === 'TDM' ? `<div class="pause-sb-group-hdr"><span>${escapeHtml(grp.label)}</span><strong>${grp.score} FRAGOW</strong></div>` : ''}
      <div class="pause-sb-head">
        <span>OPERATOR</span>
        <span>K</span>
        <span>D</span>
        <span>PKT</span>
        <span>PING</span>
      </div>
      <div class="pause-sb-rows">
        ${renderScoreboardRowsHtml(grp.rows)}
      </div>
    </div>
  `).join('');

  host.innerHTML = `${summaryHtml}<div class="pause-sb-groups">${groupsHtml}</div>`;
}

function getLivePlayerSpec(p) {
  const stored = getStoredLoadout();
  const classId = normalizeLoadoutClassId(p?.currentClass?.id || p?.selectedClass || 'STRIKER');
  const slots = Array.isArray(p?.loadout?.pocket1?.slots) ? p.loadout.pocket1.slots : stored.pocket1.slots;
  const throwId = p?.loadout?.pocket2?.throwables?.[0] || stored.pocket2?.throwables?.[0] || 'GRENADE';
  return {
    classId,
    slots: [slots[0] || 'AK47', slots[1] || 'GLOCK', slots[2] || 'KNIFE'],
    throwableId: throwId === 'MOLOTOV' ? 'MOLOTOV' : 'GRENADE'
  };
}

function isPendingDifferentFromLive(liveSpec, pendingSpec) {
  if (!pendingSpec) return false;
  if (pendingSpec.classId !== liveSpec.classId) return true;
  if (pendingSpec.throwableId !== liveSpec.throwableId) return true;
  for (let i = 0; i < 3; i++) {
    if ((pendingSpec.slots[i] || '') !== (liveSpec.slots[i] || '')) return true;
  }
  return false;
}

export function renderPauseLoadoutTab() {
  const host = document.getElementById('pause-pane-loadout');
  if (!host) return;

  const p = (typeof window !== 'undefined' && window.player) ? window.player : null;
  const liveSpec = getLivePlayerSpec(p);
  const pendingSpec = getPendingMatchLoadout(p);
  const selectedSpec = pendingSpec || createPendingLoadoutSpec(p);
  const hasQueuedChange = !!pendingSpec && isPendingDifferentFromLive(liveSpec, pendingSpec);

  const classCardsMeta = [
    { id: 'RAPTOR', title: 'RAPTOR', tag: 'ZWIAD // JETPACK', hp: CLASSES?.RAPTOR?.stats?.hp || 100 },
    { id: 'STRIKER', title: 'STRIKER', tag: 'SZTURM // ROCKET BOOTS', hp: CLASSES?.STRIKER?.stats?.hp || 100 },
    { id: 'ENFORCER', title: 'ENFORCER', tag: 'KOLOS // KINETIC PISTONS', hp: CLASSES?.ENFORCER?.stats?.hp || 140 }
  ];

  const queuePreview = `${selectedSpec.classId} · ${getWeaponShortName(selectedSpec.slots[0], 'slot0')} + ${getWeaponShortName(selectedSpec.slots[1], 'slot1')} + ${getWeaponShortName(selectedSpec.slots[2], 'slot2')} + ${getWeaponShortName(selectedSpec.throwableId, 'pocket2')}`;
  const deadSuffix = (p && p.isDead) ? ' (ODRODZENIE W TOKU — NAŁOŻY SIĘ PRZY RESPAWNIE)' : '';
  const statusBanner = hasQueuedChange
    ? `<div class="pause-loadout-banner is-pending" id="pause-loadout-status">
         <strong>ZMIANA KLASY I BRONI ZOSTANIE ZASTOSOWANA PO NASTĘPNYM RESPAWNIE${deadSuffix}</strong>
         <span>ZESTAW OCZEKUJĄCY: ${escapeHtml(queuePreview)}</span>
       </div>`
    : `<div class="pause-loadout-banner" id="pause-loadout-status">
         <strong>AKTYWNY ZESTAW: ${escapeHtml(liveSpec.classId)} · ${escapeHtml(getWeaponShortName(liveSpec.slots[0], 'slot0'))}</strong>
         <span>Wybór nowej klasy lub broni zapisuje się jako zestaw oczekujący i wejdzie przy następnym respawnie.</span>
       </div>`;

  const renderWeaponChips = (items, slotKey, currentId) => items.map((w) => {
    const isActive = (w.id === currentId);
    return `<button type="button" class="pause-wep-chip${isActive ? ' active' : ''}" data-pause-slot="${slotKey}" data-pause-weapon="${w.id}">
      <span class="pause-wep-name">${escapeHtml(w.name)}</span>
      <span class="pause-wep-sub">DMG ${w.dmg}</span>
    </button>`;
  }).join('');

  host.innerHTML = `
    ${statusBanner}
    <div class="pause-loadout-section">
      <div class="pause-sec-lbl">KLASA OPERATORA</div>
      <div class="pause-class-grid">
        ${classCardsMeta.map((c) => `
          <button type="button" class="pause-class-card${selectedSpec.classId === c.id ? ' active' : ''}" data-pause-class="${c.id}">
            <div class="pause-class-top">
              <strong>${c.title}</strong>
              <span>${c.hp} HP</span>
            </div>
            <div class="pause-class-tag">${c.tag}</div>
          </button>
        `).join('')}
      </div>
    </div>
    <div class="pause-loadout-weapons-grid">
      <div class="pause-loadout-section">
        <div class="pause-sec-lbl">BROŃ GŁÓWNA (SLOT 1)</div>
        <div class="pause-wep-list">${renderWeaponChips(ARMORY_CATALOG.pocket1.slot0, 'slot0', selectedSpec.slots[0])}</div>
      </div>
      <div class="pause-loadout-section">
        <div class="pause-sec-lbl">BROŃ DODATKOWA (SLOT 2)</div>
        <div class="pause-wep-list">${renderWeaponChips(ARMORY_CATALOG.pocket1.slot1, 'slot1', selectedSpec.slots[1])}</div>
      </div>
      <div class="pause-loadout-section">
        <div class="pause-sec-lbl">BROŃ BIAŁA (SLOT 3)</div>
        <div class="pause-wep-list">${renderWeaponChips(ARMORY_CATALOG.pocket1.slot2, 'slot2', selectedSpec.slots[2])}</div>
      </div>
      <div class="pause-loadout-section">
        <div class="pause-sec-lbl">WYPOSAŻENIE MIOTANE (KIESZEŃ 2)</div>
        <div class="pause-wep-list">${renderWeaponChips(ARMORY_CATALOG.pocket2, 'throwable', selectedSpec.throwableId)}</div>
      </div>
    </div>
  `;

  host.querySelectorAll('[data-pause-class]').forEach((btn) => {
    btn.addEventListener('mouseenter', () => playUiHover());
    btn.addEventListener('click', () => {
      playUiClick();
      const targetPlayer = (typeof window !== 'undefined' && window.player) ? window.player : null;
      if (!targetPlayer) return;
      const spec = setPendingMatchLoadout(targetPlayer, { classId: btn.dataset.pauseClass });
      if (pauseMenuState._uiRef && spec) {
        pauseMenuState._uiRef.selectedClassId = spec.classId;
      }
      renderPauseLoadoutTab();
      syncPauseLoadoutPendingIndicator();
    });
  });

  host.querySelectorAll('[data-pause-weapon]').forEach((btn) => {
    btn.addEventListener('mouseenter', () => playUiHover());
    btn.addEventListener('click', () => {
      playUiClick();
      const targetPlayer = (typeof window !== 'undefined' && window.player) ? window.player : null;
      if (!targetPlayer) return;
      const slotKey = btn.dataset.pauseSlot;
      const wepId = btn.dataset.pauseWeapon;
      const patch = (slotKey === 'throwable') ? { throwableId: wepId } : { [slotKey]: wepId };
      setPendingMatchLoadout(targetPlayer, patch);
      renderPauseLoadoutTab();
      syncPauseLoadoutPendingIndicator();
    });
  });
}

function syncPauseLoadoutPendingIndicator() {
  const p = (typeof window !== 'undefined' && window.player) ? window.player : null;
  const dot = document.getElementById('pause-tab-loadout-dot');
  if (!dot) return;
  const liveSpec = getLivePlayerSpec(p);
  const pendingSpec = getPendingMatchLoadout(p);
  const hasQueued = !!pendingSpec && isPendingDifferentFromLive(liveSpec, pendingSpec);
  dot.classList.toggle('visible', hasQueued);
}

export function mountSettingsIntoPause(ui = pauseMenuState._uiRef) {
  const mount = document.getElementById('pause-settings-mount');
  const settingsBox = document.querySelector('.settings-modal-box');
  if (!mount || !settingsBox) return;

  if (settingsBox.parentElement !== mount) {
    mount.appendChild(settingsBox);
  }
  settingsBox.classList.add('in-pause-embed');

  if (ui) {
    syncFormControls(ui);
  }
  // Ustawiamy zakladke dzwieku jesli wczesniej otwarta byla przedmeczowa zakladka rozgrywki
  const gameplayPane = document.getElementById('tab-gameplay');
  if (gameplayPane && gameplayPane.classList.contains('active')) {
    switchSettingsTab('audio');
  }
}

export function restorePauseEmbeddedSettingsIfNeeded() {
  const mount = document.getElementById('pause-settings-mount');
  const settingsOverlay = document.getElementById('settings-overlay');
  const settingsBox = document.querySelector('.settings-modal-box');
  if (settingsBox && settingsOverlay && mount && settingsBox.parentElement === mount) {
    settingsBox.classList.remove('in-pause-embed');
    settingsOverlay.appendChild(settingsBox);
  }
}

export function resetPauseLeaveConfirmation() {
  pauseMenuState._leaveConfirmArmed = false;
  if (pauseMenuState._leaveConfirmTimer) {
    clearTimeout(pauseMenuState._leaveConfirmTimer);
    pauseMenuState._leaveConfirmTimer = null;
  }
  const leaveBtn = document.getElementById('pause-btn-menu');
  if (leaveBtn) {
    leaveBtn.classList.remove('confirming');
    const txt = leaveBtn.querySelector('.btn-text');
    if (txt) txt.textContent = 'OPUŚĆ MECZ';
  }
}

function stopPauseLiveRefresh() {
  if (pauseMenuState._refreshInterval) {
    clearInterval(pauseMenuState._refreshInterval);
    pauseMenuState._refreshInterval = null;
  }
}

function startPauseLiveRefresh() {
  stopPauseLiveRefresh();
  pauseMenuState._refreshInterval = setInterval(() => {
    const pauseEl = document.getElementById('pause-overlay');
    if (!pauseEl || pauseEl.style.display === 'none') {
      stopPauseLiveRefresh();
      return;
    }
    if (pauseMenuState.activeTab === 'scoreboard') {
      renderPauseScoreboard();
    }
  }, 500);
}

export function openPauseTab(tabId = 'scoreboard', ui = pauseMenuState._uiRef) {
  const validTab = PAUSE_TABS.includes(tabId) ? tabId : 'scoreboard';
  pauseMenuState.activeTab = validTab;

  document.querySelectorAll('#pause-tabs-nav .pause-tab-btn').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.pauseTab === validTab);
  });

  const paneSb = document.getElementById('pause-pane-scoreboard');
  const paneLo = document.getElementById('pause-pane-loadout');
  const paneOp = document.getElementById('pause-pane-settings');
  if (paneSb) paneSb.classList.toggle('active', validTab === 'scoreboard');
  if (paneLo) paneLo.classList.toggle('active', validTab === 'loadout');
  if (paneOp) paneOp.classList.toggle('active', validTab === 'settings');

  if (validTab === 'scoreboard') {
    renderPauseScoreboard();
    startPauseLiveRefresh();
  } else {
    stopPauseLiveRefresh();
  }

  if (validTab === 'loadout') {
    renderPauseLoadoutTab();
  } else if (validTab === 'settings') {
    mountSettingsIntoPause(ui);
    syncFullscreenButtonsUI();
  }
  syncPauseLoadoutPendingIndicator();
}

export function ensurePauseMenuDOM() {
  const overlay = document.getElementById('pause-overlay');
  if (!overlay) return;
  if (overlay.querySelector('#pause-tabs-nav')) return;

  overlay.innerHTML = `
    <div class="pause-modal-box pause-hub-box">
      <div class="pause-hub-top">
        <div class="pause-header-row">
          <div class="pause-title-col">
            <div class="pause-badge" id="pause-live-badge">GRA W TOKU // ONLINE</div>
            <h2 class="pause-title">MENU TAKTYCZNE</h2>
          </div>
          <div class="pause-arena-info" id="pause-match-info">ARENA: SEKTOR 02</div>
        </div>
        <nav class="pause-tabs-nav" id="pause-tabs-nav" aria-label="Zakładki menu pauzy">
          <button type="button" class="pause-tab-btn active" data-pause-tab="scoreboard" id="pause-tab-btn-scoreboard">TABELA WYNIKÓW</button>
          <button type="button" class="pause-tab-btn" data-pause-tab="loadout" id="pause-tab-btn-loadout">
            <span>KLASA I BROŃ</span>
            <span class="pause-tab-pending-dot" id="pause-tab-loadout-dot"></span>
          </button>
          <button type="button" class="pause-tab-btn" data-pause-tab="settings" id="pause-tab-btn-settings">OPCJE</button>
        </nav>
      </div>

      <div class="pause-tab-body" id="pause-tab-body">
        <section class="pause-tab-pane active" id="pause-pane-scoreboard"></section>
        <section class="pause-tab-pane" id="pause-pane-loadout"></section>
        <section class="pause-tab-pane" id="pause-pane-settings">
          <div class="pause-display-bar" id="pause-display-bar">
            <span class="pause-display-label">TRYB WYŚWIETLANIA EKRANU</span>
            <button type="button" class="ui-btn ui-btn-secondary pause-fs-btn" id="pause-btn-fullscreen">
              <span data-fs-label>PEŁNY EKRAN</span>
            </button>
          </div>
          <div id="pause-settings-mount" class="pause-settings-mount"></div>
        </section>
      </div>

      <div class="pause-footer-actions">
        <button id="pause-btn-resume" class="ui-btn ui-btn-primary pause-footer-btn" type="button">
          <span class="btn-text">WZNÓW</span>
          <span class="btn-badge">[ESC]</span>
        </button>
        <button id="pause-btn-menu" class="ui-btn ui-btn-danger pause-footer-btn" type="button">
          <span class="btn-text">OPUŚĆ MECZ</span>
        </button>
      </div>
    </div>
  `;
}

export function initPauseMenu(ui) {
  pauseMenuState._uiRef = ui;
  ensurePauseMenuDOM();
  if (pauseMenuState.isBound) return;
  pauseMenuState.isBound = true;

  document.querySelectorAll('#pause-tabs-nav .pause-tab-btn').forEach((btn) => {
    btn.addEventListener('mouseenter', () => playUiHover());
    btn.addEventListener('click', () => {
      playUiClick();
      openPauseTab(btn.dataset.pauseTab || 'scoreboard', pauseMenuState._uiRef);
    });
  });

  const pauseFullscreenBtn = document.getElementById('pause-btn-fullscreen');
  if (pauseFullscreenBtn) {
    pauseFullscreenBtn.addEventListener('mouseenter', () => playUiHover());
    bindQuickTap(pauseFullscreenBtn, (e) => {
      if (e) { e.preventDefault(); e.stopPropagation(); }
      playUiClick();
      toggleFullscreen();
    });
  }

  const resumeBtn = document.getElementById('pause-btn-resume');
  if (resumeBtn) {
    resumeBtn.addEventListener('mouseenter', () => playUiHover());
    bindQuickTap(resumeBtn, () => {
      playUiResume();
      resetPauseLeaveConfirmation();
      if (pauseMenuState._uiRef?.callbacks?.onResume) {
        pauseMenuState._uiRef.callbacks.onResume();
      }
    });
  }

  const leaveBtn = document.getElementById('pause-btn-menu');
  if (leaveBtn) {
    leaveBtn.addEventListener('mouseenter', () => playUiHover());
    bindQuickTap(leaveBtn, () => {
      playUiClick();
      if (isNetworkActive() && !pauseMenuState._leaveConfirmArmed) {
        pauseMenuState._leaveConfirmArmed = true;
        leaveBtn.classList.add('confirming');
        const txt = leaveBtn.querySelector('.btn-text');
        if (txt) txt.textContent = 'POTWIERDŹ WYJŚCIE';
        if (pauseMenuState._leaveConfirmTimer) clearTimeout(pauseMenuState._leaveConfirmTimer);
        pauseMenuState._leaveConfirmTimer = setTimeout(() => {
          resetPauseLeaveConfirmation();
        }, 3000);
        return;
      }

      resetPauseLeaveConfirmation();
      restorePauseEmbeddedSettingsIfNeeded();
      const targetPlayer = (typeof window !== 'undefined' && window.player) ? window.player : null;
      if (targetPlayer) clearPendingMatchLoadout(targetPlayer);
      if (pauseMenuState._uiRef?.callbacks?.onReturnToMenu) {
        pauseMenuState._uiRef.callbacks.onReturnToMenu();
      }
    });
  }

  const pauseOverlay = document.getElementById('pause-overlay');
  if (pauseOverlay) {
    pauseOverlay.addEventListener('click', (e) => {
      if (e.target === pauseOverlay) {
        playUiResume();
        resetPauseLeaveConfirmation();
        if (pauseMenuState._uiRef?.callbacks?.onResume) {
          pauseMenuState._uiRef.callbacks.onResume();
        }
      }
    });
  }
}

export function onEnterPausedState(ui) {
  initPauseMenu(ui);
  resetPauseLeaveConfirmation();

  const badge = document.getElementById('pause-live-badge');
  if (badge) {
    badge.textContent = isNetworkActive() ? 'GRA W TOKU // ONLINE' : 'GRA LOKALNA // BOTY AI';
  }
  const matchInfoEl = document.getElementById('pause-match-info');
  if (matchInfoEl && ui?.callbacks?.getMatchInfo) {
    matchInfoEl.textContent = ui.callbacks.getMatchInfo();
  }

  openPauseTab('scoreboard', ui);
  syncFullscreenButtonsUI();
}

export function onLeavePausedState() {
  stopPauseLiveRefresh();
  resetPauseLeaveConfirmation();
  restorePauseEmbeddedSettingsIfNeeded();
}
