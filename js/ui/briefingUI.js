// =============================================================================
// JS/UI/BRIEFINGUI.JS - Odprawa taktyczna, karuzela map, operatorzy i opcje bitwy
// =============================================================================

import { playUiClick, playUiHover } from '../audio/index.js';
import {
  deathmatchConfig,
  setDeathmatchMode,
  setDeathmatchPlayerTeam,
  setDeathmatchWinCondition,
  setDeathmatchFragLimit,
  setDeathmatchDuration,
  DEATHMATCH_MODES,
  TEAMS,
  WIN_CONDITIONS
} from '../deathmatch/index.js';
import { setBotDifficulty, getBotDifficulty, getBotCount, isBotEnabled } from '../bot.js';
import { syncDevBotButtonUI, syncDevZombieButtonUI } from '../dev/devPanel.js';
import { isZombieModeActive, setZombieModeActive } from '../zombie/index.js';
import { bindQuickTap } from './uiState.js';
import { closeRanksModal } from './ranksUI.js';
import { saveSettings, syncFormControls } from './settingsUI.js';
import { applyAppearanceForClass } from './creatorUI.js';

export function updateMpArenaUI(arenaId) {
  const norm = (arenaId === 'ARENA_5' || arenaId === 'arena-5' || arenaId === 'PREFAB_TOWER') ? 'arena-5' :
               (arenaId === 'ARENA_4' || arenaId === 'arena-4') ? 'arena-4' :
               (arenaId === 'ARENA_3' || arenaId === 'arena-3') ? 'arena-3' : 'arena-2';
  document.querySelectorAll('.mp-arena-card').forEach(b => {
    const isTarget = b.dataset.arena === norm;
    b.classList.toggle('active', isTarget);
  });
}

export function updateArenaSelectUI(ui, arenaId) {
  const norm = (arenaId === 'ARENA_5' || arenaId === 'arena-5' || arenaId === 'PREFAB_TOWER') ? 'ARENA_5' :
               (arenaId === 'ARENA_4' || arenaId === 'arena-4') ? 'ARENA_4' :
               (arenaId === 'ARENA_3' || arenaId === 'arena-3') ? 'ARENA_3' : 'ARENA_2';
  const foundIdx = ui.briefingArenas.findIndex(a => a.id === norm);
  if (foundIdx !== -1) {
    ui.currentBriefingIndex = foundIdx;
  }
  syncBriefingUI(ui);
}

export function syncBriefingUI(ui) {
  if (ui.currentBriefingIndex < 0) ui.currentBriefingIndex = 0;
  if (ui.currentBriefingIndex >= ui.briefingArenas.length) {
    ui.currentBriefingIndex = ui.briefingArenas.length - 1;
  }
  const arena = ui.briefingArenas[ui.currentBriefingIndex];
  if (!arena) return;

  // 1. Zaktualizuj elementy aktywnej mapy w karuzeli
  const badgeEl = document.getElementById('briefing-arena-badge');
  const counterEl = document.getElementById('briefing-arena-counter');
  const nameEl = document.getElementById('briefing-arena-name');
  const tagEl = document.getElementById('briefing-arena-tag');
  const descEl = document.getElementById('briefing-arena-desc');
  const imgEl = document.getElementById('briefing-arena-img');

  if (badgeEl) badgeEl.textContent = arena.badge;
  if (counterEl) counterEl.textContent = arena.counter;
  if (nameEl) nameEl.textContent = arena.name;
  if (tagEl) tagEl.textContent = arena.tag;
  if (descEl) descEl.textContent = arena.desc;
  if (imgEl && imgEl.getAttribute('src') !== arena.img) {
    imgEl.src = arena.img;
    imgEl.alt = arena.name;
  }

  // 2. Kropki paginacji karuzeli
  document.querySelectorAll('#briefing-carousel-dots .carousel-dot').forEach((dot, idx) => {
    dot.classList.toggle('active', idx === ui.currentBriefingIndex);
  });

  // 3. Synchronizacja panelu odprawy ONLINE oraz wspolnych zasad bitwy
  const panelOnline = document.getElementById('briefing-panel-online');
  if (panelOnline) panelOnline.style.display = 'flex';

  // 4. Synchronizacja stanu Deathmatch oraz trudności botów uzupełniających
  syncDeathmatchUI(ui);
  syncBotDiffUI();
  syncBotActiveUI();

  // 7. Przełącz arenę w tle silnika gry (tylko jeśli uległa zmianie)
  if (typeof window !== 'undefined' && typeof window.switchArena === 'function') {
    const curId = window.activeArenaId;
    if (curId !== arena.id) {
      ui._isSwitchingArena = true;
      try {
        window.switchArena(arena.id);
      } finally {
        ui._isSwitchingArena = false;
      }
    }
  }

  // 8. Synchronizacja wybranego operatora (KROK 3) i serii zabójstw (KROK 4)
  const activeOpClass = ui.selectedClassId || (typeof window !== 'undefined' && window.player?.currentClass?.id) || 'STRIKER';
  document.querySelectorAll('#briefing-operator-grid .briefing-op-card').forEach(c => {
    c.classList.toggle('active', c.dataset.opClass === activeOpClass);
  });
  if (typeof window !== 'undefined' && typeof window.renderKillstreakSelectors === 'function') {
    window.renderKillstreakSelectors();
  }

  // 9. Aktualizacja tekstu przycisku START (ONLINE)
  const launchBtn = document.getElementById('btn-arena-launch');
  if (launchBtn) {
    const btnText = launchBtn.querySelector('.btn-text');
    if (btnText) {
      const ws = (typeof window !== 'undefined' && window.wsState);
      const isMatched = (ws && (ws.status === 'matched' || ws.status === 'in_game'));
      const isSearching = (ws && (ws.status === 'searching' || ws.status === 'connecting'));
      const isP2P = (typeof window !== 'undefined' && window.networkState && window.networkState.status === 'connected');
      if (isSearching) {
        btnText.textContent = 'ANULUJ SZUKANIE...';
      } else if (isMatched || isP2P) {
        btnText.textContent = '▶ WEJDŹ DO BITWY';
      } else {
        btnText.textContent = '▶ SZUKAJ MECZU';
      }
    }
  }
}

export function switchBriefingTab(tabId = 'match') {
  const valid = (tabId === 'streaks' || tabId === 'p2p') ? tabId : 'match';
  document.querySelectorAll('#briefing-panel-tabs .briefing-panel-tab').forEach(btn => {
    btn.classList.toggle('active', btn.dataset.briefingTab === valid);
  });
  const paneMap = {
    match: 'briefing-pane-match',
    streaks: 'briefing-pane-streaks',
    p2p: 'briefing-pane-p2p'
  };
  Object.entries(paneMap).forEach(([key, elId]) => {
    const pane = document.getElementById(elId);
    if (pane) pane.classList.toggle('active', key === valid);
  });
}

export function selectBriefingOperator(ui, classId) {
  if (!classId) return;
  ui.selectedClassId = classId;
  document.querySelectorAll('#briefing-operator-grid .briefing-op-card').forEach(c => {
    c.classList.toggle('active', c.dataset.opClass === classId);
  });
  if (typeof window !== 'undefined' && window.CLASSES && window.CLASSES[classId]) {
    const cls = window.CLASSES[classId];
    if (typeof window.setPlayerClass === 'function' && window.player) {
      window.setPlayerClass(cls, window.player);
    }
  }
  applyAppearanceForClass(ui, classId);
  updateMainMenuOperatorPreview(ui);
}

export function updateMainMenuOperatorPreview(ui) {
  if (!document.getElementById('menu-status-card')) return;
  const classId = ui.selectedClassId || (typeof window !== 'undefined' && window.player?.currentClass?.id) || 'STRIKER';
  const classConfig = {
    RAPTOR: {
      name: 'RAPTOR',
      badge: 'LEKKA // ZWIADOWCA',
      hp: '85 HP',
      badgeClass: 'op-badge-raptor op-badge-green',
      traitText: 'PLECAK ODRZUTOWY (JETPACK)',
      traitClass: 'text-raptor text-emerald',
      traitDesc: 'Maksymalna mobilność powietrzna, pełny ciąg i sprint 7.4'
    },
    STRIKER: {
      name: 'STRIKER',
      badge: 'ŚREDNIA // SZTURMOWIEC',
      hp: '100 HP',
      badgeClass: 'op-badge-striker op-badge-blue',
      traitText: 'TURBO BUTY (ROCKET DASH)',
      traitClass: 'text-striker text-sky',
      traitDesc: 'Dopalacze w butach, wyważona masa i uniki powietrzne'
    },
    ENFORCER: {
      name: 'ENFORCER',
      badge: 'CIĘŻKA // KOLOS',
      hp: '140 HP',
      badgeClass: 'op-badge-enforcer op-badge-red',
      traitText: 'TŁOKI KINETYCZNE & SPARTAN KICK',
      traitClass: 'text-enforcer text-rose',
      traitDesc: 'Wyskok z przysiadu, potężny taran i niszczycielski cios'
    }
  };

  const cfg = classConfig[classId] || classConfig.STRIKER;

  const nameEl = document.getElementById('menu-op-active-name');
  if (nameEl) nameEl.textContent = cfg.name;

  const badgeEl = document.getElementById('menu-op-class-badge');
  if (badgeEl) {
    badgeEl.textContent = cfg.badge;
    badgeEl.className = `menu-op-class-badge ${cfg.badgeClass}`;
  }

  const hpEl = document.getElementById('menu-op-hp-badge');
  if (hpEl) hpEl.textContent = cfg.hp;

  const traitEl = document.getElementById('menu-op-trait-text');
  if (traitEl) {
    traitEl.textContent = cfg.traitText;
    traitEl.className = `menu-op-trait-text ${cfg.traitClass}`;
  }

  const descEl = document.getElementById('menu-op-trait-desc');
  if (descEl) descEl.textContent = cfg.traitDesc;

  document.querySelectorAll('#menu-op-quick-selector .menu-op-pill-btn').forEach(btn => {
    btn.classList.toggle('active', btn.dataset.menuOp === classId);
  });
}

export function syncBotCountUI(count = getBotCount()) {
  const c = parseInt(count, 10) || 1;
  document.querySelectorAll('.dm-bot-count-toggle-group button, #dm-bot-count-toggle-group button, #a3-bot-count-toggle-group button, #a4-bot-count-toggle-group button, #a5-bot-count-toggle-group button').forEach(btn => {
    btn.classList.toggle('active', parseInt(btn.dataset.botCount, 10) === c);
  });
}

export function syncBotDiffUI(diff = getBotDifficulty()) {
  const d = (diff === 'easy' || diff === 'hard') ? diff : 'medium';
  document.querySelectorAll('.dm-diff-toggle-group button, #dm-diff-toggle-group button, #a3-diff-toggle-group button, #a4-diff-toggle-group button, #a5-diff-toggle-group button').forEach(btn => {
    btn.classList.toggle('active', btn.dataset.botDiff === d);
  });
}

export function syncBotActiveUI(isActive = isBotEnabled()) {
  const active = !!isActive;
  document.querySelectorAll('#a3-bot-toggle-group button, #a4-bot-toggle-group button, #a5-bot-toggle-group button').forEach(btn => {
    btn.classList.toggle('active', (btn.dataset.botState === 'active') === active);
  });
  const a3CountRow = document.getElementById('a3-bot-count-row');
  if (a3CountRow) a3CountRow.style.display = active ? 'flex' : 'none';
  const a4CountRow = document.getElementById('a4-bot-count-row');
  if (a4CountRow) a4CountRow.style.display = active ? 'flex' : 'none';
  const a5CountRow = document.getElementById('a5-bot-count-row');
  if (a5CountRow) a5CountRow.style.display = active ? 'flex' : 'none';

  if (typeof syncDevBotButtonUI === 'function') {
    syncDevBotButtonUI();
  }
}

export function syncDeathmatchUI(ui) {
  const curMode = deathmatchConfig.mode || DEATHMATCH_MODES.TDM;
  const curTeam = deathmatchConfig.playerTeam || TEAMS.CYAN;
  const curWinCond = deathmatchConfig.winCondition || WIN_CONDITIONS.BOTH;
  const curFragLimit = deathmatchConfig.fragLimit || 25;
  const curDuration = deathmatchConfig.duration || 300;

  // 1. Tryb bitwy (TDM / FFA)
  document.querySelectorAll('.dm-mode-toggle-group button, #dm-mode-toggle-group button').forEach(btn => {
    btn.classList.toggle('active', btn.dataset.dmMode === curMode);
  });

  // 2. Drużyna (ukrywana w trybie FFA)
  document.querySelectorAll('.dm-team-select-row, #dm-team-select-row').forEach(row => {
    row.style.display = (curMode === DEATHMATCH_MODES.FFA) ? 'none' : '';
  });
  document.querySelectorAll('.dm-team-note-row, #dm-team-note-row').forEach(row => {
    row.style.display = (curMode === DEATHMATCH_MODES.FFA) ? 'none' : 'block';
  });
  document.querySelectorAll('.dm-team-toggle-group button, #dm-team-toggle-group button').forEach(btn => {
    btn.classList.toggle('active', btn.dataset.dmTeam === curTeam);
  });

  // 3. Warunek zwycięstwa (BOTH / FRAGS / TIME)
  document.querySelectorAll('.dm-wincond-toggle-group button').forEach(btn => {
    btn.classList.toggle('active', btn.dataset.dmWinCond === curWinCond);
  });

  // 4. Limit fragów (10, 15, 25, 40, 50)
  document.querySelectorAll('.dm-frag-limit-toggle-group button').forEach(btn => {
    const val = parseInt(btn.dataset.dmFragLimit, 10);
    btn.classList.toggle('active', val === curFragLimit);
  });

  // 5. Czas trwania bitwy (180, 300, 420, 600, 900)
  document.querySelectorAll('.dm-duration-toggle-group button').forEach(btn => {
    const val = parseInt(btn.dataset.dmDuration, 10);
    btn.classList.toggle('active', val === curDuration);
  });

  // 6. Ukrywanie zbędnych wierszy w zależności od warunku zwycięstwa
  const isTimeOnly = (curWinCond === WIN_CONDITIONS.TIME);
  const isFragsOnly = (curWinCond === WIN_CONDITIONS.FRAGS);

  document.querySelectorAll('.dm-frag-limit-row').forEach(row => {
    row.style.display = isTimeOnly ? 'none' : '';
  });
  document.querySelectorAll('.dm-duration-row').forEach(row => {
    row.style.display = isFragsOnly ? 'none' : '';
  });

  // 6.5. Tryb Zombie w Odprawie Taktycznej
  const isZActive = (typeof isZombieModeActive === 'function') ? isZombieModeActive() : (ui.settings.zombieMode === 'on' || ui.settings.zombieMode === true);
  document.querySelectorAll('.dm-zombie-toggle-group button').forEach(btn => {
    const val = btn.dataset.zombieVal;
    btn.classList.toggle('active', (val === 'on' && isZActive) || (val === 'off' && !isZActive));
  });

  // 7. Dwukierunkowa synchronizacja z kontrolkami <select> w oknie Ustawień (jeśli istnieją)
  const winCondSelect = document.getElementById('setting-win-condition');
  if (winCondSelect && winCondSelect.value !== curWinCond) winCondSelect.value = curWinCond;
  const fragLimitSelect = document.getElementById('setting-frag-limit');
  if (fragLimitSelect && parseInt(fragLimitSelect.value, 10) !== curFragLimit) fragLimitSelect.value = String(curFragLimit);
  const durationSelect = document.getElementById('setting-match-duration');
  if (durationSelect && parseInt(durationSelect.value, 10) !== curDuration) durationSelect.value = String(curDuration);
  const modeSelect = document.getElementById('setting-game-mode');
  if (modeSelect && modeSelect.value !== curMode) modeSelect.value = curMode;
}

/**
 * Podpina zdarzenia DOM ekranu Odprawy Taktycznej (karuzela map, parametry bitwy, P2P, launch).
 */
export function bindBriefingDOM(ui) {
  const prevArenaBtn = document.getElementById('briefing-arena-prev');
  const nextArenaBtn = document.getElementById('briefing-arena-next');

  const handlePrevArena = () => {
    playUiClick();
    ui.currentBriefingIndex = (ui.currentBriefingIndex - 1 + ui.briefingArenas.length) % ui.briefingArenas.length;
    syncBriefingUI(ui);
  };

  const handleNextArena = () => {
    playUiClick();
    ui.currentBriefingIndex = (ui.currentBriefingIndex + 1) % ui.briefingArenas.length;
    syncBriefingUI(ui);
  };

  window.addEventListener('keydown', (e) => {
    const ranksModal = document.getElementById('ranks-modal');
    const isRanksOpen = (ranksModal && !ranksModal.classList.contains('ranks-modal-hidden'));
    const menuEl = document.getElementById('main-menu-overlay');
    const arenaSelectEl = document.getElementById('screen-arena-select');
    const isArenaSelectOpen = (menuEl && menuEl.style.display !== 'none' && arenaSelectEl && !arenaSelectEl.classList.contains('hidden'));

    if (e.key === 'Escape') {
      if (isRanksOpen) {
        closeRanksModal();
        return;
      }
      if (isArenaSelectOpen) {
        if (ui.callbacks && typeof ui.callbacks.onBackToMenu === 'function') {
          ui.callbacks.onBackToMenu();
        }
        return;
      }
    }

    if (isArenaSelectOpen && !isRanksOpen) {
      if (e.key === 'ArrowLeft') {
        e.preventDefault();
        handlePrevArena();
        return;
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        handleNextArena();
        return;
      } else if (e.key === 'Enter') {
        const tag = e.target && e.target.tagName ? e.target.tagName.toUpperCase() : '';
        if (tag === 'BUTTON' || tag === 'INPUT' || tag === 'SELECT' || tag === 'TEXTAREA') {
          return;
        }
        e.preventDefault();
        const launchBtn = document.getElementById('btn-arena-launch');
        if (launchBtn) launchBtn.click();
        return;
      }
    }

    const menuMainView = document.getElementById('menu-main-view');
    if (menuEl && menuEl.style.display !== 'none' && menuMainView && menuMainView.style.display !== 'none' && !isRanksOpen && !isArenaSelectOpen) {
      if (e.key === 'Enter') {
        const playBtn = document.getElementById('menu-btn-play');
        if (playBtn) playBtn.click();
      }
    }
  });

  // LOBBY MULTIPLAYER: Wybór mapy / areny
  document.querySelectorAll('.mp-arena-card').forEach(btn => {
    btn.addEventListener('mouseenter', () => playUiHover());
    btn.addEventListener('click', () => {
      playUiClick();
      const arenaId = btn.dataset.arena;
      if (!arenaId) return;
      updateMpArenaUI(arenaId);
      if (typeof window !== 'undefined' && typeof window.switchArena === 'function') {
        window.switchArena(arenaId);
      }
    });
  });

  if (prevArenaBtn) {
    prevArenaBtn.addEventListener('mouseenter', () => playUiHover());
    prevArenaBtn.addEventListener('click', handlePrevArena);
  }

  if (nextArenaBtn) {
    nextArenaBtn.addEventListener('mouseenter', () => playUiHover());
    nextArenaBtn.addEventListener('click', handleNextArena);
  }

  document.querySelectorAll('#briefing-carousel-dots .carousel-dot').forEach(dot => {
    dot.addEventListener('mouseenter', () => playUiHover());
    dot.addEventListener('click', () => {
      playUiClick();
      const idx = parseInt(dot.dataset.index, 10);
      if (!isNaN(idx)) {
        ui.currentBriefingIndex = idx;
        syncBriefingUI(ui);
      }
    });
  });

  const arenaCardEl = document.getElementById('briefing-arena-card');
  if (arenaCardEl) {
    let touchStartX = 0;
    let touchStartY = 0;
    arenaCardEl.addEventListener('touchstart', (e) => {
      if (e.touches && e.touches[0]) {
        touchStartX = e.touches[0].clientX;
        touchStartY = e.touches[0].clientY;
      }
    }, { passive: true });

    arenaCardEl.addEventListener('touchend', (e) => {
      if (e.changedTouches && e.changedTouches[0]) {
        const deltaX = e.changedTouches[0].clientX - touchStartX;
        const deltaY = e.changedTouches[0].clientY - touchStartY;
        if (Math.abs(deltaX) > 40 && Math.abs(deltaX) > Math.abs(deltaY) * 1.2) {
          if (deltaX < 0) {
            handleNextArena();
          } else {
            handlePrevArena();
          }
        }
      }
    }, { passive: true });
  }

  document.querySelectorAll('#dm-diff-toggle-group button, .dm-diff-toggle-group button').forEach(btn => {
    btn.addEventListener('mouseenter', () => playUiHover());
    btn.addEventListener('click', () => {
      playUiClick();
      const diff = btn.dataset.botDiff || 'medium';
      setBotDifficulty(diff);
      syncBotDiffUI(diff);
    });
  });

  syncDeathmatchUI(ui);

  const bindDmGroup = (selector, getValue, applyValue) => {
    document.querySelectorAll(selector).forEach(btn => {
      btn.addEventListener('mouseenter', () => playUiHover());
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        playUiClick();
        const val = getValue(btn);
        if (val) {
          applyValue(val);
          saveSettings(ui);
          syncDeathmatchUI(ui);
        }
      });
    });
  };

  bindDmGroup('.dm-mode-toggle-group button, #dm-mode-toggle-group button', (b) => b.dataset.dmMode, (mode) => {
    setDeathmatchMode(mode);
    ui.settings.deathmatchMode = mode;
  });

  bindDmGroup('.dm-team-toggle-group button, #dm-team-toggle-group button', (b) => b.dataset.dmTeam, (team) => {
    setDeathmatchPlayerTeam(team);
    ui.settings.playerTeam = team;
  });

  bindDmGroup('.dm-wincond-toggle-group button', (b) => b.dataset.dmWinCond, (cond) => {
    setDeathmatchWinCondition(cond);
    ui.settings.winCondition = cond;
  });

  bindDmGroup('.dm-frag-limit-toggle-group button', (b) => parseInt(b.dataset.dmFragLimit, 10), (limit) => {
    setDeathmatchFragLimit(limit);
    ui.settings.fragLimit = limit;
  });

  bindDmGroup('.dm-duration-toggle-group button', (b) => parseInt(b.dataset.dmDuration, 10), (dur) => {
    setDeathmatchDuration(dur);
    ui.settings.matchDuration = dur;
  });

  document.querySelectorAll('.dm-zombie-toggle-group button').forEach(btn => {
    btn.addEventListener('mouseenter', () => playUiHover());
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      playUiClick();
      const val = btn.dataset.zombieVal === 'on';
      setZombieModeActive(val);
      ui.settings.zombieMode = val ? 'on' : 'off';
      saveSettings(ui);
      syncDeathmatchUI(ui);
      syncFormControls(ui);
      if (typeof syncDevZombieButtonUI === 'function') syncDevZombieButtonUI();
    });
  });

  syncBotCountUI();
  syncBotDiffUI();
  syncBotActiveUI();

  document.querySelectorAll('#briefing-panel-tabs .briefing-panel-tab').forEach(tabBtn => {
    tabBtn.addEventListener('mouseenter', () => playUiHover());
    tabBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      playUiClick();
      const targetTab = tabBtn.dataset.briefingTab || 'match';
      switchBriefingTab(targetTab);
    });
  });

  const subtabHostBtn = document.getElementById('briefing-subtab-host');
  const subtabJoinBtn = document.getElementById('briefing-subtab-join');
  const hostPane = document.getElementById('briefing-mp-host-view');
  const joinPane = document.getElementById('briefing-mp-join-view');

  if (subtabHostBtn && subtabJoinBtn && hostPane && joinPane) {
    subtabHostBtn.addEventListener('click', () => {
      playUiClick();
      subtabHostBtn.classList.add('active');
      subtabJoinBtn.classList.remove('active');
      hostPane.style.display = 'block';
      joinPane.style.display = 'none';
    });
    subtabJoinBtn.addEventListener('click', () => {
      playUiClick();
      subtabJoinBtn.classList.add('active');
      subtabHostBtn.classList.remove('active');
      joinPane.style.display = 'block';
      hostPane.style.display = 'none';
    });
  }

  const briefingHostBtn = document.getElementById('briefing-mp-host-btn');
  if (briefingHostBtn) {
    briefingHostBtn.addEventListener('click', () => {
      playUiClick();
      const modalHostBtn = document.getElementById('mp-host-btn');
      if (modalHostBtn) modalHostBtn.click();

      const hostCreateRow = document.getElementById('briefing-mp-host-create-row');
      const hostInfo = document.getElementById('briefing-mp-host-info');
      if (hostCreateRow) hostCreateRow.style.display = 'none';
      if (hostInfo) hostInfo.style.display = 'block';

      const modalCodeVal = document.getElementById('mp-host-code-val');
      const briefingCodeVal = document.getElementById('briefing-mp-code-val');
      if (modalCodeVal && briefingCodeVal) {
        const syncInterval = setInterval(() => {
          if (modalCodeVal.textContent && modalCodeVal.textContent !== '------') {
            briefingCodeVal.textContent = modalCodeVal.textContent;
            clearInterval(syncInterval);
          }
        }, 300);
      }
    });
  }

  const briefingCopyCodeBtn = document.getElementById('briefing-mp-copy-code');
  if (briefingCopyCodeBtn) {
    briefingCopyCodeBtn.addEventListener('click', () => {
      playUiClick();
      const modalCopyCode = document.getElementById('mp-copy-code-btn');
      if (modalCopyCode) modalCopyCode.click();
    });
  }

  const briefingCopyLinkBtn = document.getElementById('briefing-mp-copy-link');
  if (briefingCopyLinkBtn) {
    briefingCopyLinkBtn.addEventListener('click', () => {
      playUiClick();
      const modalCopyLink = document.getElementById('mp-copy-link-btn');
      if (modalCopyLink) modalCopyLink.click();
    });
  }

  const briefingJoinBtn = document.getElementById('briefing-mp-join-btn');
  if (briefingJoinBtn) {
    briefingJoinBtn.addEventListener('click', () => {
      playUiClick();
      const joinInput = document.getElementById('briefing-mp-join-input');
      const modalJoinInput = document.getElementById('mp-join-input');
      const modalJoinBtn = document.getElementById('mp-join-btn');
      if (joinInput && modalJoinInput && modalJoinBtn) {
        modalJoinInput.value = joinInput.value.trim();
        modalJoinBtn.click();
      }
    });
  }

  const arenaBackBtn = document.getElementById('btn-arena-back');
  if (arenaBackBtn) {
    const handleBack = (e) => {
      if (e) {
        e.preventDefault();
        e.stopPropagation();
      }
      playUiClick();
      const ws = (typeof window !== 'undefined' && window.wsState);
      if (ws && (ws.status === 'connecting' || ws.status === 'searching')) {
        if (typeof window.cancelDedicatedMatchmaking === 'function') {
          window.cancelDedicatedMatchmaking();
        }
      }
      if (ui.callbacks && typeof ui.callbacks.onBackToMenu === 'function') {
        ui.callbacks.onBackToMenu();
      } else if (typeof window !== 'undefined' && typeof window.setGameState === 'function') {
        window.setGameState('MENU');
      }
    };
    arenaBackBtn.addEventListener('mouseenter', () => playUiHover());
    bindQuickTap(arenaBackBtn, handleBack);
  }

  document.querySelectorAll('#briefing-operator-grid .briefing-op-card').forEach(card => {
    card.addEventListener('mouseenter', () => playUiHover());
    card.addEventListener('click', (e) => {
      e.preventDefault();
      playUiClick();
      const opClass = card.dataset.opClass;
      if (opClass) {
        selectBriefingOperator(ui, opClass);
      }
    });
  });

  const launchMatchBtn = document.getElementById('btn-arena-launch');
  if (launchMatchBtn) {
    const handleLaunch = (e) => {
      if (e) {
        e.preventDefault();
        e.stopPropagation();
      }
      playUiClick();
      const currentArena = ui.briefingArenas[ui.currentBriefingIndex];
      const arenaId = currentArena ? currentArena.id : 'ARENA_2';
      const matchMode = (deathmatchConfig.mode === 'FFA') ? 'FFA' : 'TEAMS';

      const ws = (typeof window !== 'undefined' && window.wsState);
      if (ws && (ws.status === 'matched' || ws.status === 'in_game')) {
        const targetArena = (ws.connected && !ws.isHost && ws.arenaId) ? ws.arenaId : arenaId;
        if (typeof window.enterMultiplayerMatch === 'function') {
          window.enterMultiplayerMatch({ arenaId: targetArena });
        } else if (typeof window !== 'undefined' && typeof window.setGameState === 'function') {
          window.setGameState('PLAYING');
        }
        return;
      }

      const isP2PConnected = (typeof window !== 'undefined' && window.networkState && window.networkState.status === 'connected');
      if (isP2PConnected) {
        if (typeof window !== 'undefined' && window.networkState && window.networkState.conn) {
          try { window.networkState.conn.send({ type: 'start_game' }); } catch (_) {}
        }
        if (typeof window !== 'undefined' && typeof window.startRound === 'function') {
          window.startRound();
        }
        if (typeof window !== 'undefined' && typeof window.setGameState === 'function') {
          window.setGameState('PLAYING');
        }
        return;
      }

      if (ws && (ws.status === 'searching' || ws.status === 'connecting')) {
        if (typeof window.cancelDedicatedMatchmaking === 'function') {
          window.cancelDedicatedMatchmaking();
        }
        return;
      }

      if (typeof window.startDedicatedMatchmaking === 'function') {
        window.startDedicatedMatchmaking(window.player?.name || 'Operator', { arenaId, mode: matchMode });
      }
    };

    launchMatchBtn.addEventListener('mouseenter', () => playUiHover());
    bindQuickTap(launchMatchBtn, handleLaunch);
  }
}
