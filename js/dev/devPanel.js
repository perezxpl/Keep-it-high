// =========================================================================
// DEV/DEVPANEL.JS - NARZĘDZIA DEWELOPERSKIE (PANEL DEV, BOT, ARENA, ZOOM, PAD, PANCERZ)
// Wydzielony moduł z js/main.js
// =========================================================================

import {
  W,
  H,
  GROUND_Y,
  camera,
  clampCamera,
  devZoomLevel,
  setDevZoom,
  isTouchDevice,
  setTouchDevice,
  spawnKnockedHelmet,
  spawnVestShreds
} from '../world.js';
import { player } from '../player.js';
import { bot, isBotEnabled, setBotEnabled } from '../bot.js';
import { switchArena, activeArenaId } from '../obstacles.js';
import { getActiveArena, setDebugColliders } from '../renderer.js';
import { sendArenaSwitch, updateCursorVisibility } from '../network.js';
import { uiManager } from '../uiManager.js';
import { updateButtonLayout } from '../mobileControls.js';
import { editorState, renderEditorPalette } from './obstacleEditor.js';
import { isPerfMonitorEnabled, setPerfMonitorEnabled, togglePerfMonitor, copyPerfReportToClipboard } from './mobilePerfMonitor.js';
import { isBotNavOverlayEnabled, toggleBotNavOverlay } from './botNavDebugOverlay.js';
import {
  isBotBlackboxEnabled,
  toggleBotBlackbox,
  resetBotBlackbox,
  copyBotBlackboxReportToClipboard,
  getBotBlackboxStats
} from './botBlackbox.js';
import { initDevErrorLog, registerDevErrorCopyButton, copyDevErrorsToClipboard } from './errorLog.js';
import {
  isCollisionPreviewEnabled,
  toggleCollisionPreview,
  isCollisionEditorEnabled,
  setCollisionEditorEnabled,
  toggleCollisionEditor,
  registerCollisionEditorSync,
  onCollisionEditorArenaSwitch
} from './collisionEditor.js';
import {
  isPropEditorEnabled,
  setPropEditorEnabled,
  registerPropEditorSync
} from '../arenas/arena2/propEditor.js';
import {
  advanceCostumeChallengesHalfwayForDev,
  syncShopCosmeticsToPlayer,
  renderShopUI,
  isShopOpen
} from '../shop/index.js';

export function syncDevPanelPosition() {
  if (typeof document === 'undefined' || typeof window === 'undefined') return;
  const devPanelContainer = document.getElementById('dev-panel-container');
  if (!devPanelContainer || devPanelContainer.dataset.userDragged === '1') return;

  const isMobile = (
    window.innerWidth < 768 ||
    !!isTouchDevice ||
    ('ontouchstart' in window) ||
    (navigator && navigator.maxTouchPoints > 0)
  );
  devPanelContainer.classList.toggle('dev-panel-mobile', isMobile);
}
if (typeof window !== 'undefined') {
  window.syncDevPanelPosition = syncDevPanelPosition;
  window.addEventListener('resize', syncDevPanelPosition);
}

// =========================================================================
// PANEL DEWELOPERSKI (PRZECIĄGANIE, PRZEŁĄCZANIE, BOT, ARENA)
// =========================================================================
export function toggleDevPanel() {
  const devMenu = document.getElementById('dev-menu');
  const devToggleBtn = document.getElementById('dev-toggle-btn');
  if (!devMenu) return;
  const isHidden = devMenu.classList.toggle('dev-menu-hidden');
  if (devToggleBtn) {
    if (isHidden) devToggleBtn.classList.remove('active');
    else devToggleBtn.classList.add('active');
  }
  updateCursorVisibility();
}
if (typeof window !== 'undefined') {
  window.toggleDevPanel = toggleDevPanel;
}

export function syncDevBotButtonUI() {
  const btn = document.getElementById('dev-bot-toggle-btn');
  if (!btn) return;
  const active = (typeof isBotEnabled === 'function') ? isBotEnabled() : bot.active;
  if (active) {
    btn.textContent = 'BOT: ON';
    btn.style.background = 'rgba(168, 85, 247, 0.35)';
    btn.style.borderColor = '#c084fc';
    btn.style.color = '#ffffff';
    btn.style.boxShadow = '0 0 12px rgba(168, 85, 247, 0.6)';
  } else {
    btn.textContent = 'BOT: OFF';
    btn.style.background = '';
    btn.style.borderColor = '#a855f7';
    btn.style.color = '#c084fc';
    btn.style.boxShadow = '';
  }
}

if (typeof window !== 'undefined') {
  window.syncDevBotButtonUI = syncDevBotButtonUI;
}

export function syncDevArenaButtonUI() {
  const devArenaBtn = document.getElementById('dev-arena-btn');
  if (!devArenaBtn) return;
  const curArena = (typeof getActiveArena === 'function') ? getActiveArena() : null;
  const curId = (curArena && curArena.id) ? curArena.id : (activeArenaId || window.activeArenaId);
  if (curId === 'arena-5' || curId === 'ARENA_5' || curId === 'PREFAB_TOWER') {
    devArenaBtn.textContent = 'Arena: 5 (Prefab)';
    devArenaBtn.style.background = 'linear-gradient(135deg, rgba(234, 179, 8, 0.25), rgba(249, 115, 22, 0.25))';
    devArenaBtn.style.borderColor = '#eab308';
    devArenaBtn.style.color = '#fef08a';
    devArenaBtn.style.boxShadow = '0 0 12px rgba(234, 179, 8, 0.45)';
  } else if (curId === 'arena-4' || curId === 'ARENA_4' || curId === 'ARMORED_TRAIN' || curId === 'SPACE_STATION' || curId === 'ARES') {
    devArenaBtn.textContent = 'Arena: 4 (Ares)';
    devArenaBtn.style.background = 'linear-gradient(135deg, rgba(56, 189, 248, 0.25), rgba(14, 165, 233, 0.25))';
    devArenaBtn.style.borderColor = '#38bdf8';
    devArenaBtn.style.color = '#bae6fd';
    devArenaBtn.style.boxShadow = '0 0 12px rgba(56, 189, 248, 0.45)';
  } else if (curId === 'arena-3' || curId === 'ARENA_3' || curId === 'ARENA_FOUNDRY') {
    devArenaBtn.textContent = 'Arena: 3 (Dżungla)';
    devArenaBtn.style.background = 'linear-gradient(135deg, rgba(34, 197, 94, 0.25), rgba(16, 185, 129, 0.25))';
    devArenaBtn.style.borderColor = '#22c55e';
    devArenaBtn.style.color = '#86efac';
    devArenaBtn.style.boxShadow = '0 0 12px rgba(34, 197, 94, 0.45)';
  } else if (curId === 'arena-1' || curId === 'ARENA_1' || curId === 'HALLELUJAH' || curId === 'HALLELUJAH_MOUNTAINS') {
    devArenaBtn.textContent = 'Arena: 1 (Alleluja)';
    devArenaBtn.style.background = 'linear-gradient(135deg, rgba(20, 184, 166, 0.28), rgba(56, 189, 248, 0.25))';
    devArenaBtn.style.borderColor = '#14b8a6';
    devArenaBtn.style.color = '#99f6e4';
    devArenaBtn.style.boxShadow = '0 0 12px rgba(20, 184, 166, 0.50)';
  } else {
    devArenaBtn.textContent = 'Arena: 2 (Sektor X)';
    devArenaBtn.style.background = 'linear-gradient(135deg, rgba(245, 158, 11, 0.25), rgba(16, 185, 129, 0.25))';
    devArenaBtn.style.borderColor = '#f59e0b';
    devArenaBtn.style.color = '#fde68a';
    devArenaBtn.style.boxShadow = '0 0 12px rgba(245, 158, 11, 0.55)';
  }
}

let lastArenaToggleTime = 0;
export const toggleArena = (e) => {
  if (e) {
    if (typeof e.stopPropagation === 'function') e.stopPropagation();
    if (typeof e.preventDefault === 'function') e.preventDefault();
  }
  const now = performance.now();
  if (now - lastArenaToggleTime < 300) return;
  lastArenaToggleTime = now;

  let nextArena = 'ARENA_1';
  const curArena = (typeof getActiveArena === 'function') ? getActiveArena() : null;
  const curId = (curArena && curArena.id) ? curArena.id : (activeArenaId || window.activeArenaId);
  if (curId === 'arena-1' || curId === 'ARENA_1' || curId === 'HALLELUJAH' || curId === 'HALLELUJAH_MOUNTAINS') {
    nextArena = 'ARENA_2';
  } else if (curId === 'arena-2' || curId === 'ARENA_2' || curId === 'ARENA_2_PANDORA' || curId === 'ARENA_2_SECTOR_X') {
    nextArena = 'ARENA_3';
  } else if (curId === 'arena-3' || curId === 'ARENA_3' || curId === 'ARENA_FOUNDRY') {
    nextArena = 'ARENA_4';
  } else if (curId === 'arena-4' || curId === 'ARENA_4' || curId === 'ARMORED_TRAIN' || curId === 'SPACE_STATION' || curId === 'ARES') {
    nextArena = 'ARENA_5';
  } else {
    nextArena = 'ARENA_1';
  }
  const currentBots = (typeof window !== 'undefined' && typeof window.getActiveBots === 'function') ? window.getActiveBots() : bot;
  switchArena(nextArena, player, currentBots);
  window.activeArenaId = activeArenaId;
  sendArenaSwitch(nextArena);
  onCollisionEditorArenaSwitch();
  if (isPropEditorEnabled() && nextArena !== 'ARENA_2') {
    setPropEditorEnabled(false);
  }
  syncDevArenaButtonUI();
  if (typeof window !== 'undefined' && typeof window.syncKillstreakDevArenaUI === 'function') {
    window.syncKillstreakDevArenaUI();
  }
  if (typeof uiManager !== 'undefined' && uiManager && typeof uiManager.updateMpArenaUI === 'function') {
    uiManager.updateMpArenaUI(nextArena);
  }
  if (nextArena !== 'ARENA_5') {
    camera.targetX = player.x - (camera.viewWidth || (W / camera.zoom)) / 2;
    camera.x = camera.targetX;
    const curVAnchor = (nextArena === 'ARENA_4' || nextArena === 'arena-4' || nextArena === 'SPACE_STATION' || nextArena === 'ARES') ? 0.60 : 0.72;
    camera.targetY = player.y - (camera.viewHeight || (H / camera.zoom)) * curVAnchor;
    camera.y = camera.targetY;
    clampCamera();
  }
  if (editorState.active) {
    renderEditorPalette();
  }
};

export function initDevMainControls({ teleportToDistance, devSetClass }) {
  const devPanelContainer = document.getElementById('dev-panel-container');
  const devToggleBtn = document.getElementById('dev-toggle-btn');
  const devMenu = document.getElementById('dev-menu');

  let isDraggingDev = false;
  let devDragStartX = 0;
  let devDragStartY = 0;
  let devPanelStartLeft = 0;
  let devPanelStartTop = 0;
  let devHasMoved = false;

  if (devToggleBtn && devPanelContainer) {
    devToggleBtn.addEventListener('pointerdown', (e) => {
      e.stopPropagation();
      isDraggingDev = true;
      devHasMoved = false;
      devDragStartX = e.clientX;
      devDragStartY = e.clientY;
      devPanelStartLeft = devPanelContainer.offsetLeft;
      devPanelStartTop = devPanelContainer.offsetTop;
      try { devToggleBtn.setPointerCapture(e.pointerId); } catch (_) { }
    });

    devToggleBtn.addEventListener('pointermove', (e) => {
      if (!isDraggingDev) return;
      e.stopPropagation();
      const dx = e.clientX - devDragStartX;
      const dy = e.clientY - devDragStartY;
      if (!devHasMoved && Math.hypot(dx, dy) >= 6) {
        devHasMoved = true;
      }
      if (devHasMoved) {
        const newLeft = devPanelStartLeft + dx;
        const newTop = devPanelStartTop + dy;
        const maxLeft = Math.max(10, window.innerWidth - devToggleBtn.offsetWidth - 10);
        const maxTop = Math.max(10, window.innerHeight - devToggleBtn.offsetHeight - 10);
        devPanelContainer.dataset.userDragged = '1';
        devPanelContainer.style.right = 'auto';
        devPanelContainer.style.flexDirection = 'row';
        devPanelContainer.style.left = Math.max(8, Math.min(maxLeft, newLeft)) + 'px';
        devPanelContainer.style.top = Math.max(8, Math.min(maxTop, newTop)) + 'px';
      }
    });

    const handleDevPointerUp = (e) => {
      if (!isDraggingDev) return;
      e.stopPropagation();
      isDraggingDev = false;
      try { devToggleBtn.releasePointerCapture(e.pointerId); } catch (_) { }
      if (!devHasMoved) {
        toggleDevPanel();
      }
    };

    devToggleBtn.addEventListener('pointerup', handleDevPointerUp);
    devToggleBtn.addEventListener('pointercancel', handleDevPointerUp);
    devPanelContainer.addEventListener('pointerdown', (e) => { e.stopPropagation(); });
  }

  document.querySelectorAll('.dev-btn[data-meters]').forEach((btn) => {
    const handler = (e) => {
      e.stopPropagation(); e.preventDefault();
      const meters = parseInt(btn.getAttribute('data-meters'), 10);
      if (!isNaN(meters) && typeof teleportToDistance === 'function') teleportToDistance(meters);
    };
    btn.addEventListener('click', handler);
    btn.addEventListener('touchend', handler);
  });

  document.querySelectorAll('.dev-class-btn').forEach((btn) => {
    const handler = (e) => {
      e.stopPropagation(); e.preventDefault();
      const classId = btn.getAttribute('data-class');
      if (typeof devSetClass === 'function') devSetClass(classId);
    };
    btn.addEventListener('click', handler);
    btn.addEventListener('touchend', handler);
  });

  const devBotToggleBtn = document.getElementById('dev-bot-toggle-btn');
  let devBotFreezeBtn = document.getElementById('dev-bot-freeze-btn');

  if (devBotToggleBtn) {
    const toggleBot = (e) => {
      e.stopPropagation();
      e.preventDefault();
      const nextActive = (typeof isBotEnabled === 'function') ? !isBotEnabled() : !bot.active;
      if (typeof setBotEnabled === 'function') {
        setBotEnabled(nextActive);
      } else {
        bot.active = nextActive;
      }
      syncDevBotButtonUI();
      if (typeof uiManager !== 'undefined' && uiManager && typeof uiManager.syncBotActiveUI === 'function') {
        uiManager.syncBotActiveUI(nextActive);
      }
      if (nextActive) {
        bot.x = player.x + (player.facing || 1) * 350;
        bot.y = GROUND_Y - bot.h;
        bot.vx = 0;
        bot.vy = 0;
        bot.facing = -(player.facing || 1);
        bot.isJumping = false;
        bot.isCharging = false;
        bot.kickState = 'IDLE';
        bot.gaitMode = 'IDLE';
        bot.dropThroughTimer = 0;
        bot.airVx = 0;
      }
    };
    devBotToggleBtn.addEventListener('click', toggleBot);
    devBotToggleBtn.addEventListener('touchend', toggleBot);
  }

  if (!devBotFreezeBtn && devMenu) {
    devBotFreezeBtn = document.createElement('button');
    devBotFreezeBtn.className = 'dev-btn';
    devBotFreezeBtn.id = 'dev-bot-freeze-btn';
    devBotFreezeBtn.style.cssText = 'border-color: #eab308; color: #facc15; font-weight: 600; margin-left: 2px;';
    devBotFreezeBtn.textContent = 'BOT: RUCH';

    if (devBotToggleBtn && devBotToggleBtn.parentNode) {
      devBotToggleBtn.parentNode.insertBefore(devBotFreezeBtn, devBotToggleBtn.nextSibling);
    } else {
      devMenu.appendChild(devBotFreezeBtn);
    }
  }

  if (devBotFreezeBtn) {
    const toggleFreeze = (e) => {
      e.stopPropagation();
      e.preventDefault();
      bot.frozen = !bot.frozen;
      if (bot.frozen) {
        devBotFreezeBtn.textContent = 'BOT: STOI';
        devBotFreezeBtn.style.background = 'rgba(234, 179, 8, 0.35)';
        devBotFreezeBtn.style.borderColor = '#facc15';
        devBotFreezeBtn.style.color = '#ffffff';
        devBotFreezeBtn.style.boxShadow = '0 0 10px rgba(234, 179, 8, 0.6)';
      } else {
        devBotFreezeBtn.textContent = 'BOT: RUCH';
        devBotFreezeBtn.style.background = '';
        devBotFreezeBtn.style.borderColor = '#eab308';
        devBotFreezeBtn.style.color = '#facc15';
        devBotFreezeBtn.style.boxShadow = '';
      }
    };
    devBotFreezeBtn.addEventListener('click', toggleFreeze);
    devBotFreezeBtn.addEventListener('touchend', toggleFreeze);
  }

  window.toggleArena = toggleArena;
  window.switchArena = (id) => {
    const currentBots = (typeof window !== 'undefined' && typeof window.getActiveBots === 'function') ? window.getActiveBots() : bot;
    switchArena(id, player, currentBots);
    window.activeArenaId = activeArenaId;
    sendArenaSwitch(id);
    onCollisionEditorArenaSwitch();
    syncDevArenaButtonUI();
    if (typeof window !== 'undefined' && typeof window.syncKillstreakDevArenaUI === 'function') {
      window.syncKillstreakDevArenaUI();
    }
    if (typeof uiManager !== 'undefined' && uiManager && !uiManager._isSwitchingArena) {
      if (typeof uiManager.updateMpArenaUI === 'function') uiManager.updateMpArenaUI(id);
      const norm = (id === 'ARENA_5' || id === 'arena-5' || id === 'PREFAB_TOWER') ? 'ARENA_5' :
                   ((id === 'ARENA_4' || id === 'arena-4') ? 'ARENA_4' :
                   ((id === 'ARENA_3' || id === 'arena-3') ? 'ARENA_3' :
                   ((id === 'ARENA_1' || id === 'arena-1' || id === 'HALLELUJAH' || id === 'HALLELUJAH_MOUNTAINS') ? 'ARENA_1' : 'ARENA_2')));
      const curSelected = uiManager.briefingArenas?.[uiManager.currentBriefingIndex]?.id;
      if (curSelected !== norm && typeof uiManager.updateArenaSelectUI === 'function') {
        uiManager.updateArenaSelectUI(id);
      }
    }
    if (id !== 'ARENA_5' && id !== 'arena-5' && id !== 'PREFAB_TOWER') {
      camera.targetX = player.x - (camera.viewWidth || (W / camera.zoom)) / 2;
      camera.x = camera.targetX;
      camera.targetY = player.y - (camera.viewHeight || (H / camera.zoom)) * 0.72;
      camera.y = camera.targetY;
      clampCamera();
    }
  };

  const devArenaBtn = document.getElementById('dev-arena-btn');
  if (devArenaBtn) {
    devArenaBtn.addEventListener('click', toggleArena);
    devArenaBtn.addEventListener('touchend', toggleArena);
    syncDevArenaButtonUI();
  }

  // Zwijanie / rozwijanie sekcji panelu DEV (wygodne pod kciuk na mobile)
  document.querySelectorAll('.dev-section-hdr').forEach((hdr) => {
    const toggleSec = (e) => {
      e.stopPropagation();
      e.preventDefault();
      const sec = hdr.closest('.dev-section');
      if (!sec) return;
      const collapsed = sec.classList.toggle('collapsed');
      const ind = hdr.querySelector('.dev-sec-ind');
      if (ind) ind.textContent = collapsed ? '[+]' : '[-]';
    };
    hdr.addEventListener('click', toggleSec);
    hdr.addEventListener('touchend', toggleSec);
  });

  initDevCollisionUI();
  initDevBotNavOverlayUI();
  initDevBotBlackboxUI();
  syncDevPanelPosition();
}

// =========================================================================
// SEKCJA KOLIZJE: UNIWERSALNY KOLOROWY PODGLAD I EDYTOR KOLIZJI (WSZYSTKIE ARENY)
// =========================================================================
export function syncDevCollisionButtonUI() {
  const btn = document.getElementById('dev-collision-btn');
  if (btn) {
    const isColActive = isCollisionPreviewEnabled() || isCollisionEditorEnabled();
    if (isColActive) {
      btn.textContent = 'PODGLAD KOLIZJI: WL';
      btn.style.borderColor = '#a3e635';
      btn.style.color = '#ecfccb';
      btn.style.background = 'rgba(132, 204, 22, 0.28)';
      btn.style.boxShadow = '0 0 10px rgba(163, 230, 53, 0.45)';
    } else {
      btn.textContent = 'PODGLAD KOLIZJI: WYL';
      btn.style.borderColor = 'rgba(163, 230, 53, 0.30)';
      btn.style.color = '#94a3b8';
      btn.style.background = 'transparent';
      btn.style.boxShadow = 'none';
    }
  }

  const edBtn = document.getElementById('dev-col-editor-btn');
  if (edBtn) {
    const on = isCollisionEditorEnabled();
    edBtn.textContent = on ? 'EDYTOR KOLIZJI: WL' : 'EDYTOR KOLIZJI: WYL';
    edBtn.style.background = on ? 'rgba(56, 189, 248, 0.32)' : '';
    edBtn.style.borderColor = on ? '#38bdf8' : 'rgba(56, 189, 248, 0.40)';
    edBtn.style.color = on ? '#ffffff' : '#7dd3fc';
  }

  const propEdBtn = document.getElementById('dev-prop-editor-btn');
  if (propEdBtn) {
    const propOn = isPropEditorEnabled();
    propEdBtn.textContent = propOn ? 'EDYTOR RUR (A2): WL' : 'EDYTOR RUR (A2): WYL';
    propEdBtn.style.background = propOn ? 'rgba(245, 158, 11, 0.32)' : '';
    propEdBtn.style.borderColor = propOn ? '#f59e0b' : 'rgba(245, 158, 11, 0.45)';
    propEdBtn.style.color = propOn ? '#ffffff' : '#fcd34d';
  }
}
if (typeof window !== 'undefined') {
  window.syncDevCollisionButtonUI = syncDevCollisionButtonUI;
}

export function initDevCollisionUI() {
  const colHost = document.getElementById('dev-sec-collisions') || document.getElementById('dev-menu');
  if (!colHost) return;

  let devCollisionBtn = document.getElementById('dev-collision-btn');
  if (!devCollisionBtn) {
    devCollisionBtn = document.createElement('button');
    devCollisionBtn.className = 'dev-btn';
    devCollisionBtn.id = 'dev-collision-btn';
    devCollisionBtn.title = 'Kolorowy podglad kolizji biezacej areny [Skrot: F1 / ~]';
    colHost.appendChild(devCollisionBtn);
  }

  let lastToggleTime = 0;
  const handleToggle = (e) => {
    e.stopPropagation();
    e.preventDefault();
    const now = Date.now();
    if (now - lastToggleTime < 250) return;
    lastToggleTime = now;
    const next = toggleCollisionPreview();
    setDebugColliders(next || isCollisionEditorEnabled());
    syncDevCollisionButtonUI();
  };
  devCollisionBtn.addEventListener('click', handleToggle);
  devCollisionBtn.addEventListener('touchend', handleToggle);

  let edBtn = document.getElementById('dev-col-editor-btn');
  if (!edBtn) {
    edBtn = document.createElement('button');
    edBtn.className = 'dev-btn';
    edBtn.id = 'dev-col-editor-btn';
    edBtn.title = 'Interaktywny edytor kolizji biezacej areny (przeciaganie wierzcholkow/prostokatow + eksport)';
    edBtn.style.fontWeight = '700';
    colHost.appendChild(edBtn);
  }
  let lastEdToggle = 0;
  const handleEdToggle = (e) => {
    e.stopPropagation();
    e.preventDefault();
    const now = Date.now();
    if (now - lastEdToggle < 250) return;
    lastEdToggle = now;
    if (!isCollisionEditorEnabled() && isPropEditorEnabled()) {
      setPropEditorEnabled(false);
    }
    const enablingCol = !isCollisionEditorEnabled();
    if (enablingCol && typeof window !== 'undefined' && window.GAME_STATE && window.GAME_STATE.current !== 'PLAYING') {
      const curArena = (typeof getActiveArena === 'function') ? getActiveArena() : null;
      const curId = (curArena && curArena.id) ? curArena.id : (activeArenaId || window.activeArenaId || 'ARENA_1');
      if (typeof uiManager !== 'undefined' && uiManager && typeof uiManager.callbacks?.onSelectArena === 'function') {
        uiManager.callbacks.onSelectArena(curId);
      } else if (typeof window.setGameState === 'function') {
        window.setGameState('PLAYING');
      }
      const devMenu = document.getElementById('dev-menu');
      const devToggleBtn = document.getElementById('dev-toggle-btn');
      if (devMenu && devMenu.classList && typeof devMenu.classList.add === 'function') devMenu.classList.add('dev-menu-hidden');
      if (devToggleBtn && devToggleBtn.classList && typeof devToggleBtn.classList.remove === 'function') devToggleBtn.classList.remove('active');
      updateCursorVisibility();
    }
    const on = toggleCollisionEditor();
    setDebugColliders(on || isCollisionPreviewEnabled());
    syncDevCollisionButtonUI();
  };
  edBtn.addEventListener('click', handleEdToggle);
  edBtn.addEventListener('touchend', handleEdToggle);

  let propEdBtn = document.getElementById('dev-prop-editor-btn');
  if (!propEdBtn) {
    propEdBtn = document.createElement('button');
    propEdBtn.className = 'dev-btn';
    propEdBtn.id = 'dev-prop-editor-btn';
    propEdBtn.title = 'Mobilny edytor ukladania modulow rur i tuneli z flanszami (Arena 2)';
    propEdBtn.style.fontWeight = '700';
    colHost.appendChild(propEdBtn);
  }
  let lastPropToggle = 0;
  const handlePropToggle = (e) => {
    e.stopPropagation();
    e.preventDefault();
    const now = Date.now();
    if (now - lastPropToggle < 250) return;
    lastPropToggle = now;
    const enabling = !isPropEditorEnabled();
    if (enabling) {
      if (isCollisionEditorEnabled()) {
        setCollisionEditorEnabled(false);
        setDebugColliders(isCollisionPreviewEnabled());
      }
      const curArena = (typeof getActiveArena === 'function') ? getActiveArena() : null;
      const curId = (curArena && curArena.id) ? curArena.id : (activeArenaId || (typeof window !== 'undefined' ? window.activeArenaId : ''));
      const isA2 = (curId === 'arena-2' || curId === 'ARENA_2' || curId === 'ARENA_2_SECTOR_X' || curId === 'ARENA_2_PANDORA');
      const isLivePlaying = (typeof window !== 'undefined' && window.GAME_STATE && window.GAME_STATE.current === 'PLAYING');
      if (!isLivePlaying && typeof uiManager !== 'undefined' && uiManager && typeof uiManager.callbacks?.onSelectArena === 'function') {
        uiManager.callbacks.onSelectArena('ARENA_2');
        syncDevArenaButtonUI();
      } else if (!isLivePlaying && typeof window !== 'undefined' && typeof window.setGameState === 'function') {
        window.setGameState('PLAYING');
      }
      if (!isA2 && (isLivePlaying || !(typeof uiManager !== 'undefined' && uiManager && typeof uiManager.callbacks?.onSelectArena === 'function'))) {
        const currentBots = (typeof window !== 'undefined' && typeof window.getActiveBots === 'function') ? window.getActiveBots() : bot;
        switchArena('ARENA_2', player, currentBots);
        if (typeof window !== 'undefined') window.activeArenaId = activeArenaId;
        sendArenaSwitch('ARENA_2');
        onCollisionEditorArenaSwitch();
        syncDevArenaButtonUI();
        camera.targetX = player.x - (camera.viewWidth || (W / camera.zoom)) / 2;
        camera.x = camera.targetX;
        camera.targetY = player.y - (camera.viewHeight || (H / camera.zoom)) * 0.72;
        camera.y = camera.targetY;
        clampCamera();
      }
      const devMenu = document.getElementById('dev-menu');
      const devToggleBtn = document.getElementById('dev-toggle-btn');
      if (devMenu && devMenu.classList && typeof devMenu.classList.add === 'function') {
        devMenu.classList.add('dev-menu-hidden');
      }
      if (devToggleBtn && devToggleBtn.classList && typeof devToggleBtn.classList.remove === 'function') {
        devToggleBtn.classList.remove('active');
      }
      updateCursorVisibility();
    }
    setPropEditorEnabled(enabling);
    syncDevCollisionButtonUI();
  };
  propEdBtn.addEventListener('click', handlePropToggle);
  propEdBtn.addEventListener('touchend', handlePropToggle);

  registerCollisionEditorSync(syncDevCollisionButtonUI);
  registerPropEditorSync(syncDevCollisionButtonUI);
  syncDevCollisionButtonUI();
}

export function syncDevPerfButtonUI() {
  const btn = document.getElementById('dev-perf-btn');
  if (!btn) return;
  const active = (typeof isPerfMonitorEnabled === 'function') ? isPerfMonitorEnabled() : false;
  if (active) {
    btn.textContent = 'PERF: ON';
    btn.style.background = 'rgba(56, 189, 248, 0.35)';
    btn.style.borderColor = '#38bdf8';
    btn.style.color = '#ffffff';
    btn.style.boxShadow = '0 0 12px rgba(56, 189, 248, 0.6)';
  } else {
    btn.textContent = 'PERF: OFF';
    btn.style.background = '';
    btn.style.borderColor = '#0284c7';
    btn.style.color = '#38bdf8';
    btn.style.boxShadow = '';
  }
}
if (typeof window !== 'undefined') {
  window.syncDevPerfButtonUI = syncDevPerfButtonUI;
}

export function initDevPerfUI() {
  let devPerfBtn = document.getElementById('dev-perf-btn');
  const devMenu = document.getElementById('dev-menu');

  if (!devPerfBtn && devMenu) {
    const sep = document.createElement('span');
    sep.style.cssText = 'color: rgba(255,255,255,0.25); margin: 0 3px;';
    sep.textContent = '|';
    devMenu.appendChild(sep);

    devPerfBtn = document.createElement('button');
    devPerfBtn.className = 'dev-btn';
    devPerfBtn.id = 'dev-perf-btn';
    devPerfBtn.title = 'Włącz / Wyłącz Rejestrator Wydajności Mobilnej (FPS / Spadki)';
    devMenu.appendChild(devPerfBtn);
  }

  if (devPerfBtn) {
    let lastToggleTime = 0;
    const handleToggle = (e) => {
      e.stopPropagation();
      e.preventDefault();
      const now = Date.now();
      if (now - lastToggleTime < 250) return;
      lastToggleTime = now;
      if (typeof togglePerfMonitor === 'function') {
        togglePerfMonitor();
      }
      syncDevPerfButtonUI();
    };
    devPerfBtn.addEventListener('click', handleToggle);
    devPerfBtn.addEventListener('touchend', handleToggle);
    syncDevPerfButtonUI();

    // Przycisk kopiowania logów wydajności bezpośrednio w panelu DEV
    let devPerfCopyBtn = document.getElementById('dev-perf-copy-btn');
    if (!devPerfCopyBtn && devMenu) {
      devPerfCopyBtn = document.createElement('button');
      devPerfCopyBtn.className = 'dev-btn';
      devPerfCopyBtn.id = 'dev-perf-copy-btn';
      devPerfCopyBtn.style.cssText = 'border-color: #0284c7; color: #38bdf8;';
      devPerfCopyBtn.title = 'Skopiuj raport wydajności FPS i zacięć do schowka';
      devPerfCopyBtn.textContent = 'KOPIUJ LOG FPS';

      const handleCopyLog = (e) => {
        e.stopPropagation();
        e.preventDefault();
        copyPerfReportToClipboard(devPerfCopyBtn);
      };
      devPerfCopyBtn.addEventListener('click', handleCopyLog);
      devPerfCopyBtn.addEventListener('touchend', handleCopyLog);

      if (devPerfBtn.parentNode) {
        devPerfBtn.parentNode.insertBefore(devPerfCopyBtn, devPerfBtn.nextSibling);
      } else {
        devMenu.appendChild(devPerfCopyBtn);
      }
    }

    // Rejestrator bledow krytycznych i przycisk kopiowania (widoczny wylacznie w panelu DEV)
    initDevErrorLog();
    let devErrorCopyBtn = document.getElementById('dev-error-copy-btn');
    if (!devErrorCopyBtn && devMenu) {
      devErrorCopyBtn = document.createElement('button');
      devErrorCopyBtn.className = 'dev-btn';
      devErrorCopyBtn.id = 'dev-error-copy-btn';
      devErrorCopyBtn.style.cssText = 'border-color: #64748b; color: #cbd5e1;';
      devErrorCopyBtn.title = 'Skopiuj rejestr ostatnich bledow JS/MP do schowka';
      devErrorCopyBtn.textContent = 'KOPIUJ B\u0141\u0118DY (0)';

      let lastErrCopyTime = 0;
      const handleCopyErrors = (e) => {
        e.stopPropagation();
        e.preventDefault();
        const now = Date.now();
        if (now - lastErrCopyTime < 250) return;
        lastErrCopyTime = now;
        copyDevErrorsToClipboard(devErrorCopyBtn);
      };
      devErrorCopyBtn.addEventListener('click', handleCopyErrors);
      devErrorCopyBtn.addEventListener('touchend', handleCopyErrors);

      const anchor = devPerfCopyBtn || devPerfBtn;
      if (anchor.parentNode) {
        anchor.parentNode.insertBefore(devErrorCopyBtn, anchor.nextSibling);
      } else {
        devMenu.appendChild(devErrorCopyBtn);
      }
    }
    registerDevErrorCopyButton(devErrorCopyBtn);
  }
}

export function syncDevBotNavOverlayButtonUI() {
  const btn = document.getElementById('dev-bot-nav-overlay-btn');
  if (!btn) return;
  const active = (typeof isBotNavOverlayEnabled === 'function') ? isBotNavOverlayEnabled() : false;
  if (active) {
    btn.textContent = 'NAVGRAPH A*: ON';
    btn.style.background = 'rgba(16, 185, 129, 0.35)';
    btn.style.borderColor = '#34d399';
    btn.style.color = '#ffffff';
    btn.style.boxShadow = '0 0 10px rgba(52, 211, 153, 0.5)';
  } else {
    btn.textContent = 'NAVGRAPH A*: OFF';
    btn.style.background = '';
    btn.style.borderColor = 'rgba(52, 211, 153, 0.45)';
    btn.style.color = '#6ee7b7';
    btn.style.boxShadow = '';
  }
}
if (typeof window !== 'undefined') {
  window.syncDevBotNavOverlayButtonUI = syncDevBotNavOverlayButtonUI;
}

export function initDevBotNavOverlayUI() {
  const host = document.getElementById('dev-sec-diag') || document.getElementById('dev-menu');
  if (!host) return;
  let btn = document.getElementById('dev-bot-nav-overlay-btn');
  if (!btn) {
    btn = document.createElement('button');
    btn.className = 'dev-btn';
    btn.id = 'dev-bot-nav-overlay-btn';
    btn.title = 'Podglad aktywnych sciezek NavGraph A*, biezacego waypointu i stanu AI botow (nad tunelami Areny 2)';
    btn.style.fontWeight = '700';
    host.appendChild(btn);
  }
  let lastToggleTime = 0;
  const handleToggle = (e) => {
    e.stopPropagation();
    e.preventDefault();
    const now = Date.now();
    if (now - lastToggleTime < 250) return;
    lastToggleTime = now;
    toggleBotNavOverlay();
    syncDevBotNavOverlayButtonUI();
  };
  btn.addEventListener('click', handleToggle);
  btn.addEventListener('touchend', handleToggle);
  syncDevBotNavOverlayButtonUI();
}

export function syncDevBotBlackboxButtonUI() {
  const btn = document.getElementById('dev-bot-blackbox-btn');
  if (!btn) return;
  const active = (typeof isBotBlackboxEnabled === 'function') ? isBotBlackboxEnabled() : false;
  if (active) {
    const stats = (typeof getBotBlackboxStats === 'function') ? getBotBlackboxStats() : null;
    const cnt = stats ? stats.incidentCount : 0;
    btn.textContent = `BOT BLACKBOX: ON (${cnt})`;
    btn.style.background = 'rgba(249, 115, 22, 0.35)';
    btn.style.borderColor = '#fb923c';
    btn.style.color = '#ffffff';
    btn.style.boxShadow = '0 0 10px rgba(249, 115, 22, 0.5)';
  } else {
    btn.textContent = 'BOT BLACKBOX: OFF';
    btn.style.background = '';
    btn.style.borderColor = 'rgba(251, 146, 60, 0.45)';
    btn.style.color = '#fdba74';
    btn.style.boxShadow = '';
  }
}
if (typeof window !== 'undefined') {
  window.syncDevBotBlackboxButtonUI = syncDevBotBlackboxButtonUI;
}

export function initDevBotBlackboxUI() {
  const host = document.getElementById('dev-sec-diag') || document.getElementById('dev-menu');
  if (!host) return;

  let toggleBtn = document.getElementById('dev-bot-blackbox-btn');
  if (!toggleBtn) {
    toggleBtn = document.createElement('button');
    toggleBtn.className = 'dev-btn';
    toggleBtn.id = 'dev-bot-blackbox-btn';
    toggleBtn.title = 'Wlacz / Wylacz rejestrator zacięc botow (WALL_PUSH, OSCILLATION, STALL_LOOP)';
    toggleBtn.style.fontWeight = '700';
    host.appendChild(toggleBtn);
  }
  let lastToggle = 0;
  const handleToggle = (e) => {
    e.stopPropagation();
    e.preventDefault();
    const now = Date.now();
    if (now - lastToggle < 250) return;
    lastToggle = now;
    toggleBotBlackbox();
    syncDevBotBlackboxButtonUI();
  };
  toggleBtn.addEventListener('click', handleToggle);
  toggleBtn.addEventListener('touchend', handleToggle);

  let copyBtn = document.getElementById('dev-bot-blackbox-copy-btn');
  if (!copyBtn) {
    copyBtn = document.createElement('button');
    copyBtn.className = 'dev-btn';
    copyBtn.id = 'dev-bot-blackbox-copy-btn';
    copyBtn.style.cssText = 'border-color: rgba(251, 146, 60, 0.55); color: #fdba74; font-weight: 700;';
    copyBtn.title = 'Skopiuj raport diagnostyki AI botow (Bot Blackbox) do schowka';
    copyBtn.textContent = 'KOPIUJ RAPORT BOTOW';
    host.appendChild(copyBtn);
  }
  let lastCopy = 0;
  const handleCopy = (e) => {
    e.stopPropagation();
    e.preventDefault();
    const now = Date.now();
    if (now - lastCopy < 250) return;
    lastCopy = now;
    copyBotBlackboxReportToClipboard(copyBtn);
  };
  copyBtn.addEventListener('click', handleCopy);
  copyBtn.addEventListener('touchend', handleCopy);

  let resetBtn = document.getElementById('dev-bot-blackbox-reset-btn');
  if (!resetBtn) {
    resetBtn = document.createElement('button');
    resetBtn.className = 'dev-btn';
    resetBtn.id = 'dev-bot-blackbox-reset-btn';
    resetBtn.style.cssText = 'border-color: rgba(148, 163, 184, 0.45); color: #cbd5e1;';
    resetBtn.title = 'Wyczysc zapisane incydenty Bot Blackbox bez przeladowywania mapy';
    resetBtn.textContent = 'RESET BOT BLACKBOX';
    host.appendChild(resetBtn);
  }
  let lastReset = 0;
  const handleReset = (e) => {
    e.stopPropagation();
    e.preventDefault();
    const now = Date.now();
    if (now - lastReset < 250) return;
    lastReset = now;
    resetBotBlackbox();
    syncDevBotBlackboxButtonUI();
  };
  resetBtn.addEventListener('click', handleReset);
  resetBtn.addEventListener('touchend', handleReset);

  syncDevBotBlackboxButtonUI();
}

// =========================================================================
// DEV ZOOM CONTROLS (PRZYBLIŻANIE / ODDALANIE KAMERY W MENU DEV)
// =========================================================================
let devZoomLabel = null;

export function updateDevZoomLabel() {
  if (!devZoomLabel) return;
  if (devZoomLevel !== null) {
    devZoomLabel.textContent = `ZOOM: ${devZoomLevel.toFixed(2)}x`;
    devZoomLabel.style.color = '#38bdf8';
    devZoomLabel.style.borderColor = 'rgba(56, 189, 248, 0.4)';
  } else {
    const liveVal = (typeof camera !== 'undefined' && camera && typeof camera.zoom === 'number')
      ? ` (${camera.zoom.toFixed(2)}x)`
      : '';
    devZoomLabel.textContent = `ZOOM: Auto${liveVal}`;
    devZoomLabel.style.color = '#94a3b8';
    devZoomLabel.style.borderColor = 'rgba(148, 163, 184, 0.2)';
  }
}

export function initDevZoomUI() {
  const host = document.getElementById('dev-sec-diag') || document.getElementById('dev-menu');
  if (!host) return;

  devZoomLabel = document.createElement('span');
  devZoomLabel.className = 'dev-btn';
  devZoomLabel.id = 'dev-zoom-label';
  devZoomLabel.style.cssText = 'color: #94a3b8; font-weight: 700; cursor: default; user-select: none;';
  devZoomLabel.textContent = 'ZOOM: Auto';
  host.appendChild(devZoomLabel);

  const zoomOutBtn = document.createElement('button');
  zoomOutBtn.className = 'dev-btn';
  zoomOutBtn.id = 'dev-zoom-out-btn';
  zoomOutBtn.title = 'Oddal widok kamery (-0.25x)';
  zoomOutBtn.textContent = '- Oddal';
  const handleZoomOut = (e) => {
    e.stopPropagation(); e.preventDefault();
    const cur = devZoomLevel !== null ? devZoomLevel : camera.zoom;
    setDevZoom(cur - 0.25);
    updateDevZoomLabel();
  };
  zoomOutBtn.addEventListener('click', handleZoomOut);
  zoomOutBtn.addEventListener('touchend', handleZoomOut);
  host.appendChild(zoomOutBtn);

  const zoomResetBtn = document.createElement('button');
  zoomResetBtn.className = 'dev-btn';
  zoomResetBtn.id = 'dev-zoom-reset-btn';
  zoomResetBtn.title = 'Ustaw zoom dokładnie na 1.0x (widok 1:1)';
  zoomResetBtn.textContent = 'Reset (1.0x)';
  const handleZoomReset = (e) => {
    e.stopPropagation(); e.preventDefault();
    setDevZoom(1.0);
    updateDevZoomLabel();
  };
  zoomResetBtn.addEventListener('click', handleZoomReset);
  zoomResetBtn.addEventListener('touchend', handleZoomReset);
  host.appendChild(zoomResetBtn);

  const zoomInBtn = document.createElement('button');
  zoomInBtn.className = 'dev-btn';
  zoomInBtn.id = 'dev-zoom-in-btn';
  zoomInBtn.title = 'Przybliż widok kamery (+0.25x, max 2.5x)';
  zoomInBtn.textContent = '+ Przybliż';
  const handleZoomIn = (e) => {
    e.stopPropagation(); e.preventDefault();
    const cur = devZoomLevel !== null ? devZoomLevel : camera.zoom;
    setDevZoom(cur + 0.25);
    updateDevZoomLabel();
  };
  zoomInBtn.addEventListener('click', handleZoomIn);
  zoomInBtn.addEventListener('touchend', handleZoomIn);
  host.appendChild(zoomInBtn);

  const zoomAutoBtn = document.createElement('button');
  zoomAutoBtn.className = 'dev-btn';
  zoomAutoBtn.id = 'dev-zoom-auto-btn';
  zoomAutoBtn.title = 'Przywróć domyślny automatyczny zoom kamery';
  zoomAutoBtn.textContent = 'Auto';
  const handleZoomAuto = (e) => {
    e.stopPropagation(); e.preventDefault();
    setDevZoom(null);
    updateDevZoomLabel();
  };
  zoomAutoBtn.addEventListener('click', handleZoomAuto);
  zoomAutoBtn.addEventListener('touchend', handleZoomAuto);
  host.appendChild(zoomAutoBtn);

  updateDevZoomLabel();
}

let devTouchBtn = null;
export function updateDevTouchButtonUI() {
  if (!devTouchBtn) return;
  if (isTouchDevice) {
    devTouchBtn.textContent = 'PAD: WŁ';
    devTouchBtn.style.borderColor = '#0284c7';
    devTouchBtn.style.color = '#38bdf8';
    devTouchBtn.style.background = 'rgba(2, 132, 199, 0.22)';
    devTouchBtn.style.boxShadow = '0 0 10px rgba(56, 189, 248, 0.35)';
  } else {
    devTouchBtn.textContent = 'PAD: WYŁ';
    devTouchBtn.style.borderColor = 'rgba(255, 255, 255, 0.2)';
    devTouchBtn.style.color = '#94a3b8';
    devTouchBtn.style.background = 'transparent';
    devTouchBtn.style.boxShadow = 'none';
  }
}

export function toggleTouchControls(forceVal) {
  const nextVal = (typeof forceVal === 'boolean') ? forceVal : !isTouchDevice;
  setTouchDevice(nextVal);
  if (nextVal) {
    updateButtonLayout(W, H);
  }
  updateDevTouchButtonUI();
  syncDevPanelPosition();
  const hudPauseBtn = document.getElementById('hud-pause-btn');
  if (hudPauseBtn) {
    const isOverlayOpen = document.getElementById('pause-overlay')?.style.display === 'flex' ||
                          document.getElementById('main-menu-overlay')?.style.display === 'flex' ||
                          document.getElementById('settings-overlay')?.style.display === 'flex' ||
                          document.getElementById('creator-overlay')?.style.display === 'flex';
    if (!isOverlayOpen) {
      hudPauseBtn.style.display = nextVal ? 'flex' : 'none';
    }
  }
}
window.toggleTouchControls = toggleTouchControls;

export function initTouchControlsDevUI() {
  const host = document.getElementById('dev-sec-diag') || document.getElementById('dev-menu');
  if (!host) return;

  devTouchBtn = document.createElement('button');
  devTouchBtn.className = 'dev-btn';
  devTouchBtn.id = 'dev-touch-toggle-btn';
  devTouchBtn.title = 'Włącz / Wyłącz ekranowy pad dotykowy (Wirtualny joystick i przyciski akcji) [Skrót: P]';
  const handleToggle = (e) => {
    e.stopPropagation(); e.preventDefault();
    toggleTouchControls();
  };
  devTouchBtn.addEventListener('click', handleToggle);
  devTouchBtn.addEventListener('touchend', handleToggle);
  host.appendChild(devTouchBtn);
  updateDevTouchButtonUI();
  syncDevPanelPosition();
}

export function initModularGearDevUI() {
  const host = document.getElementById('dev-sec-player') || document.getElementById('dev-menu');
  if (!host) return;

  // Przełącznik modularnego hełmu (spada po strzałach w głowę)
  const helmBtn = document.createElement('button');
  helmBtn.className = 'dev-btn';
  helmBtn.id = 'dev-helmet-btn';
  helmBtn.title = 'Załóż / Zdejmij hełm balistyczny (chroni przed headshotem na krótko!)';
  const updateHelmUI = () => {
    const hasH = !!player.hasHelmet;
    const hHits = Math.max(1, player.helmetHits || (player.isJuggernaut ? 3 : 2));
    helmBtn.textContent = hasH ? `HEŁM: WŁ (${hHits})` : 'HEŁM: BRAK';
    helmBtn.style.borderColor = hasH ? '#06b6d4' : '#64748b';
    helmBtn.style.color = hasH ? '#22d3ee' : '#94a3b8';
    helmBtn.style.background = hasH ? 'rgba(6, 182, 212, 0.2)' : 'transparent';
  };
  const handleHelm = (e) => {
    e.stopPropagation(); e.preventDefault();
    if (player.hasHelmet) {
      // Jeśli miał założony hełm – strąć go fizycznie w powietrze!
      spawnKnockedHelmet(
        player.x + player.w / 2,
        player.y + 6,
        -(player.facing || 1) * 5.2,
        -7.0,
        player.customVisuals?.helmetColor || player.currentClass?.visuals?.helmetColor || '#27272a',
        '#00e5ff'
      );
      player.hasHelmet = false;
      player.helmetHits = 0;
    } else {
      player.hasHelmet = true;
      player.helmetHits = player.isJuggernaut ? 3 : 2;
    }
    updateHelmUI();
  };
  helmBtn.addEventListener('click', handleHelm);
  helmBtn.addEventListener('touchend', handleHelm);
  host.appendChild(helmBtn);
  updateHelmUI();

  // Przełącznik modularnej kamizelki (chroni tylko tors, posiada 60 HP)
  const vestBtn = document.createElement('button');
  vestBtn.className = 'dev-btn';
  vestBtn.id = 'dev-vest-btn';
  vestBtn.title = 'Załóż / Zdejmij kamizelkę kuloodporną (posiada własne 60 HP na tors!)';
  const updateVestUI = () => {
    const hasV = !!(player.hasVest && (player.vestHp || 0) > 0);
    const vhp = Math.ceil(player.vestHp || (player.hasVest ? 60 : 0));
    vestBtn.textContent = hasV ? `${player.isJuggernaut ? 'PANCERZ' : 'KAMIZELKA'}: ${vhp} HP` : 'KAMIZELKA: BRAK';
    vestBtn.style.borderColor = hasV ? '#10b981' : '#64748b';
    vestBtn.style.color = hasV ? '#34d399' : '#94a3b8';
    vestBtn.style.background = hasV ? 'rgba(16, 185, 129, 0.2)' : 'transparent';
  };
  const handleVest = (e) => {
    e.stopPropagation(); e.preventDefault();
    if (player.hasVest && (player.vestHp || 0) > 0) {
      spawnVestShreds(player.x + player.w / 2, player.y + player.h * 0.45, -(player.facing || 1) * 3.5);
      player.hasVest = false;
      player.vestHp = 0;
    } else {
      player.hasVest = true;
      player.vestHp = 60;
      player.vestMaxHp = 60;
    }
    updateVestUI();
  };
  vestBtn.addEventListener('click', handleVest);
  vestBtn.addEventListener('touchend', handleVest);
  host.appendChild(vestBtn);
  updateVestUI();

  // Narzedzie testowe DEV: podbija postep wszystkich wyzwan kostiumowych o polowe celu
  const costumeChallengeBtn = document.createElement('button');
  costumeChallengeBtn.className = 'dev-btn';
  costumeChallengeBtn.id = 'dev-costume-challenges-btn';
  costumeChallengeBtn.style.cssText = 'border-color: #f59e0b; color: #facc15; font-weight: 700;';
  costumeChallengeBtn.title = 'Podbija postep wszystkich 3 wyzwan kostiumowych o 50% celu (2 klikniecia odblokuja wyzwaniem)';
  costumeChallengeBtn.textContent = 'KOSTIUMY: +POSTĘP WYZWAŃ';
  let lastCostumeStepMs = 0;
  const handleCostumeStep = (e) => {
    e.stopPropagation();
    e.preventDefault();
    const now = Date.now();
    if (now - lastCostumeStepMs < 200) return;
    lastCostumeStepMs = now;
    const results = advanceCostumeChallengesHalfwayForDev();
    syncShopCosmeticsToPlayer();
    if (isShopOpen()) renderShopUI();
    const anyUnlocked = Array.isArray(results) && results.some((r) => r && r.unlocked);
    costumeChallengeBtn.textContent = anyUnlocked ? 'KOSTIUMY: ODBLOKOWANO!' : 'KOSTIUMY: +50% WYZWAŃ';
    setTimeout(() => {
      costumeChallengeBtn.textContent = 'KOSTIUMY: +POSTĘP WYZWAŃ';
    }, 1500);
  };
  costumeChallengeBtn.addEventListener('click', handleCostumeStep);
  costumeChallengeBtn.addEventListener('touchend', handleCostumeStep);
  host.appendChild(costumeChallengeBtn);

  if (typeof window !== 'undefined') {
    window.syncArmorDevButtons = () => {
      updateHelmUI();
      updateVestUI();
    };
  }
}

window.addEventListener('wheel', (e) => {
  const devMenuEl = document.getElementById('dev-menu');
  const isDevOpen = devMenuEl && !devMenuEl.classList.contains('dev-menu-hidden');
  if (isDevOpen || e.altKey) {
    e.preventDefault();
    const current = devZoomLevel !== null ? devZoomLevel : camera.zoom;
    const delta = e.deltaY < 0 ? 0.15 : -0.15;
    setDevZoom(current + delta);
    updateDevZoomLabel();
  }
}, { passive: false });
