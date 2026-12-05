// =============================================================================
// JS/UI/LOBBYPREVIEW.JS - PODGLAD BOHATERA LOBBY ORAZ LISTA GRACZY W POKOJU
// Czysty modul bez importow zwrotnych do lobbyHub.js / renderer.js / classes/
// =============================================================================

import { WEAPONS } from '../weapons/transform.js';
import { getStoredLoadout } from '../loadout/state.js';
import { getCurrentRank, getPlayerXP } from '../progression.js';
import { applyRankBadgeToElement } from './rankBadges.js';
import { DEFAULT_CLASS_APPEARANCES } from './uiState.js';
import { getPingTier } from '../network/ping.js';
import { getEffectivePlayerNick } from './lobbyTemplate.js';

export function renderLobbyHeroPreviewWithDeps(ui, lobbyState, { CLASSES, drawPlayer }) {
  const canvas = document.getElementById('lobby-hero-preview-canvas');
  const p = (typeof window !== 'undefined' && window.player) ? window.player : null;
  const classId = String((ui && ui.selectedClassId) || p?.currentClass?.id || 'STRIKER').toUpperCase();
  const classObj = CLASSES[classId] || CLASSES.STRIKER || CLASSES.RAPTOR;

  const nick = getEffectivePlayerNick();
  const rank = getCurrentRank(getPlayerXP());
  const armory = p?.armoryLoadout || getStoredLoadout();
  const slots = armory?.pocket1?.slots || p?.loadout?.pocket1?.slots || ['AK47', 'GLOCK', 'KNIFE'];
  const activeSlotIdx = armory?.pocket1?.activeSlotIndex || 0;
  const weaponId = slots[activeSlotIdx] || slots[0] || 'AK47';
  const weaponObj = WEAPONS[weaponId] || WEAPONS.AK47 || null;

  // Aktualizacja identyfikatorow i karty profilu
  const topNick = document.getElementById('lobby-topbar-nick');
  const topRank = document.getElementById('lobby-topbar-rank');
  const topBadge = document.getElementById('lobby-topbar-badge');
  if (topNick) topNick.textContent = nick.toUpperCase();
  if (topRank) topRank.textContent = rank.name.toUpperCase();
  if (topBadge) applyRankBadgeToElement(topBadge, rank.id);

  const heroNick = document.getElementById('lobby-hero-nick');
  const heroRank = document.getElementById('lobby-hero-rank');
  const heroClass = document.getElementById('lobby-hero-class');
  const heroWeapon = document.getElementById('lobby-hero-weapon');
  const stageBadge = document.getElementById('lobby-hero-stage-badge');
  if (heroNick) heroNick.textContent = nick.toUpperCase();
  if (heroRank) heroRank.textContent = rank.name.toUpperCase();
  if (heroClass) heroClass.textContent = `${classObj.name || classId} // ${classObj.stats?.hp || 100} HP`;
  if (heroWeapon) heroWeapon.textContent = weaponObj ? (weaponObj.name || weaponObj.id) : weaponId;
  if (stageBadge) stageBadge.textContent = classObj.name || classId;

  document.querySelectorAll('.lobby-op-chip').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.opClass === classId);
  });

  if (!canvas || typeof canvas.getContext !== 'function') return;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  const cw = canvas.width || 220;
  const ch = canvas.height || 230;
  ctx.clearRect(0, 0, cw, ch);

  // Siatka taktyczna i linia gruntu
  ctx.save();
  ctx.strokeStyle = 'rgba(0, 229, 255, 0.06)';
  ctx.lineWidth = 1;
  for (let gx = 24; gx < cw; gx += 24) {
    ctx.beginPath(); ctx.moveTo(gx, 0); ctx.lineTo(gx, ch); ctx.stroke();
  }
  for (let gy = 24; gy < ch; gy += 24) {
    ctx.beginPath(); ctx.moveTo(0, gy); ctx.lineTo(cw, gy); ctx.stroke();
  }
  const floorY = ch - 30;
  ctx.strokeStyle = 'rgba(56, 189, 248, 0.45)';
  ctx.lineWidth = 1.5;
  ctx.beginPath(); ctx.moveTo(26, floorY); ctx.lineTo(cw - 26, floorY); ctx.stroke();
  ctx.fillStyle = 'rgba(0, 0, 0, 0.48)';
  ctx.beginPath(); ctx.ellipse(cw / 2, floorY + 2, 28, 5, 0, 0, Math.PI * 2); ctx.fill();
  ctx.restore();

  const bodyDef = classObj.body || { w: 24, h: 70, thighLen: 25, shinLen: 24, upperArmLen: 14, forearmLen: 13 };
  const app = (ui && ui.classAppearances && ui.classAppearances[classId])
    || DEFAULT_CLASS_APPEARANCES[classId]
    || DEFAULT_CLASS_APPEARANCES.STRIKER;

  if (!lobbyState.heroDummyPlayer) {
    lobbyState.heroDummyPlayer = {
      _isCreatorPreview: true,
      _isCreatorDummy: true,
      onGround: true,
      isJumping: false,
      isProne: false,
      isCrouching: false,
      state: 'STAND',
      vx: 0,
      vy: 0,
      currentGroundY: 0,
      groundY: 0,
      pelvisY: -11.8,
      facing: 1,
      yaw: 0,
      gaitMode: 'IDLE',
      stridePhase: 0,
      torsoTilt: 0,
      torsoTiltVel: 0,
      headPitch: 0,
      headBob: 0,
      headBobVel: 0,
      kneeJuggleWeight: 0,
      hp: 100,
      maxHp: 100,
      hasHead: true,
      decapitated: false,
      isGibbed: false,
      dismembered: { armFront: false, armBack: false, legFront: false, legBack: false },
      isDead: false,
      staggerTimer: 0,
      jetFuel: 150,
      jetMax: 150,
      isJetpacking: false,
      hasHelmet: false,
      hasVest: false,
      pose: { initialized: false }
    };
  }

  const dummy = lobbyState.heroDummyPlayer;
  dummy.currentClass = classObj;
  dummy.w = bodyDef.w;
  dummy.h = bodyDef.h;
  dummy.x = -bodyDef.w / 2;
  dummy.y = -bodyDef.h;
  dummy.thighLen = bodyDef.thighLen;
  dummy.shinLen = bodyDef.shinLen;
  dummy.upperArmLen = bodyDef.upperArmLen;
  dummy.forearmLen = bodyDef.forearmLen;
  dummy.customVisuals = { ...app, hasVest: false, hasHelmet: false };
  dummy.hasVest = false;
  dummy.vestHp = 0;
  dummy.vestMaxHp = 60;
  dummy.hasHelmet = false;
  dummy.isJuggernaut = false;
  dummy.burnTimer = 0;
  dummy.burnIntensity = 0;
  dummy.isAcidDying = false;
  dummy.currentWeapon = weaponObj;
  dummy.isHolstered = !weaponObj;
  dummy.holsterWeight = weaponObj ? 0.0 : 1.0;
  dummy.aimAngle = -0.04;
  dummy.aimX = 120;
  dummy.aimY = -36;

  ctx.save();
  ctx.translate(cw / 2, floorY);
  ctx.scale(1.68, 1.68);
  drawPlayer(ctx, 0, dummy);
  ctx.restore();
}

export function renderRoomPlayersListView({
  wsState,
  networkState,
  lobbyHubState,
  localPing,
  remotePlayers,
  botActive,
  botCount
}) {
  const listEl = document.getElementById('lobby-room-players-list');
  if (!listEl) return;
  const nick = getEffectivePlayerNick();
  const classId = String((lobbyHubState._uiRef && lobbyHubState._uiRef.selectedClassId) || window.player?.currentClass?.id || 'STRIKER').toUpperCase();
  const useWs = !!(wsState && wsState.connected && wsState.roomId);
  const isHost = useWs ? !!wsState.isHost : (!networkState.isConnected || networkState.isHost);

  const entries = [];
  if (useWs && Array.isArray(wsState.roomPlayers) && wsState.roomPlayers.length > 0) {
    for (const p of wsState.roomPlayers) {
      if (!p) continue;
      const isMe = wsState.socketId && p.id === wsState.socketId;
      const pIsHost = wsState.hostId ? (p.id === wsState.hostId) : (isMe && wsState.isHost);
      const rawPing = (typeof p.pingMs === 'number' && Number.isFinite(p.pingMs))
        ? Math.round(p.pingMs)
        : (isMe ? localPing : null);
      entries.push({
        name: `${String(p.name || 'GRACZ').toUpperCase()}${isMe ? ' [TY]' : ''}`,
        role: pIsHost ? 'HOST' : 'GRACZ',
        team: p.team || 'CYAN',
        classId: String(p.classId || 'STRIKER').toUpperCase(),
        isLocal: !!isMe,
        pingMs: rawPing
      });
    }
  } else {
    entries.push({
      name: `${nick.toUpperCase()} [TY]`,
      role: isHost ? 'HOST' : 'KLIENT',
      team: 'CYAN',
      classId,
      isLocal: true,
      pingMs: localPing
    });
    const remotes = Array.isArray(remotePlayers) ? remotePlayers : [];
    for (const rp of remotes) {
      if (!rp) continue;
      entries.push({
        name: String(rp.name || 'GRACZ').toUpperCase(),
        role: isHost ? 'KLIENT' : 'HOST',
        team: rp.team || 'ORANGE',
        classId: String(rp.currentClass?.id || rp.classId || 'STRIKER').toUpperCase(),
        isLocal: false,
        pingMs: null
      });
    }
  }

  const isOpenVis = useWs
    ? (wsState.visibility === 'open')
    : (lobbyHubState.roomVisibility === 'public');

  listEl.innerHTML = '';
  for (const p of entries) {
    const row = document.createElement('div');
    row.className = `lobby-room-player-row${p.isLocal ? ' is-local' : ''}`;
    const nameSpan = document.createElement('span');
    nameSpan.textContent = p.name;
    const rightWrap = document.createElement('span');
    rightWrap.className = 'lobby-room-player-meta';
    const roleSpan = document.createElement('span');
    roleSpan.style.color = p.role === 'HOST' ? '#00e5ff' : '#38bdf8';
    roleSpan.textContent = `${p.role} · ${p.classId}`;
    rightWrap.appendChild(roleSpan);
    if (typeof p.pingMs === 'number' && Number.isFinite(p.pingMs)) {
      const pingSpan = document.createElement('span');
      const pTier = getPingTier(p.pingMs, 'online');
      pingSpan.className = `lobby-room-player-ping tier-${pTier}`;
      pingSpan.textContent = `${p.pingMs} ms`;
      rightWrap.appendChild(pingSpan);
    }
    row.appendChild(nameSpan);
    row.appendChild(rightWrap);
    listEl.appendChild(row);
  }

  const botRow = document.createElement('div');
  botRow.className = 'lobby-room-player-row';
  const botLbl = document.createElement('span');
  botLbl.style.color = '#94a3b8';
  botLbl.textContent = botActive ? `BOTY AI W POKOJU: ${botCount}` : 'BOTY AI: WYLACZONE';
  const botTag = document.createElement('span');
  botTag.style.color = '#64748b';
  botTag.textContent = isOpenVis ? 'DOBIERANIE OTWARTE' : 'TYLKO ZAPROSZENIA';
  botRow.appendChild(botLbl);
  botRow.appendChild(botTag);
  listEl.appendChild(botRow);
}
