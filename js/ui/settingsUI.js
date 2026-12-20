// =============================================================================
// JS/UI/SETTINGSUI.JS - Konfiguracja gry, zapis w localStorage i okno Ustawień
// =============================================================================

import { CONFIG } from '../config.js';
import { normalizeActiveGameMode } from '../gameModes.js';
import { playUiClick, playTestTone, syncAudioSettings } from '../audio/index.js';
import {
  deathmatchConfig,
  setDeathmatchMode,
  setDeathmatchPlayerTeam,
  setDeathmatchWinCondition,
  setDeathmatchFragLimit,
  setDeathmatchDuration
} from '../deathmatch/index.js';
import { setBotDifficulty, getBotDifficulty, setBotCount, getBotCount, enforceOpenMatchBotDifficulty } from '../bot.js';
import { DEFAULT_SETTINGS, SETTINGS_STORAGE_KEY } from './uiState.js';

export function loadSettings(ui) {
  try {
    const saved = localStorage.getItem(SETTINGS_STORAGE_KEY);
    if (saved) {
      const parsed = JSON.parse(saved);
      ui.settings = { ...DEFAULT_SETTINGS, ...parsed };
      delete ui.settings.zombieMode;
      ui.settings.deathmatchMode = normalizeActiveGameMode(ui.settings.deathmatchMode);
    }
  } catch (e) {
    console.warn('[UI] Błąd odczytu konfiguracji z localStorage:', e);
    ui.settings = { ...DEFAULT_SETTINGS };
  }

  if (deathmatchConfig) {
    if (deathmatchConfig.winCondition) ui.settings.winCondition = deathmatchConfig.winCondition;
    if (deathmatchConfig.fragLimit) ui.settings.fragLimit = deathmatchConfig.fragLimit;
    if (deathmatchConfig.duration) ui.settings.matchDuration = deathmatchConfig.duration;
    if (deathmatchConfig.mode) ui.settings.deathmatchMode = deathmatchConfig.mode;
    if (deathmatchConfig.playerTeam) ui.settings.playerTeam = deathmatchConfig.playerTeam;
  }
  if (typeof getBotDifficulty === 'function') {
    const diff = getBotDifficulty();
    if (diff) ui.settings.botDifficulty = diff;
  }
  if (typeof getBotCount === 'function') {
    const count = getBotCount();
    if (typeof count === 'number') ui.settings.botCount = count;
  }
}

export function saveSettings(ui) {
  try {
    localStorage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(ui.settings));
  } catch (e) {
    console.warn('[UI] Błąd zapisu konfiguracji do localStorage:', e);
  }
}

export function applySettings(ui) {
  // 0. Ustawienia rozgrywki i warunku zwycięstwa
  if (ui.settings.winCondition) setDeathmatchWinCondition(ui.settings.winCondition);
  if (ui.settings.fragLimit) setDeathmatchFragLimit(ui.settings.fragLimit);
  if (ui.settings.matchDuration) setDeathmatchDuration(ui.settings.matchDuration);
  if (ui.settings.deathmatchMode) setDeathmatchMode(ui.settings.deathmatchMode = normalizeActiveGameMode(ui.settings.deathmatchMode));
  if (ui.settings.playerTeam) setDeathmatchPlayerTeam(ui.settings.playerTeam);
  const isWsOpenMatch = (typeof window !== 'undefined' && window.wsState && window.wsState.connected && window.wsState.visibility !== 'private');
  if (isWsOpenMatch) {
    enforceOpenMatchBotDifficulty();
  } else if (ui.settings.botDifficulty) {
    setBotDifficulty(ui.settings.botDifficulty);
  }
  const isWsOnlineMatch = (typeof window !== 'undefined' && window.wsState && window.wsState.connected);
  const isAiTestUrl = (typeof window !== 'undefined' && window.location && new URLSearchParams(window.location.search).has('aiTest'));
  if (!isWsOnlineMatch && !isAiTestUrl && ui.settings.botCount !== undefined) {
    setBotCount(Math.max(1, ui.settings.botCount), { skipStorage: true });
  }

  // 1. Audio głośności
  syncAudioSettings(ui.settings);

  // 2. Opcje rozgrywki i silnika
  CONFIG.GORE_ENABLED = !!ui.settings.goreEnabled;
  CONFIG.CAMERA_AIM_LEAD_ENABLED = !!ui.settings.cameraLead;
  CONFIG.CAMERA_CLAMPING = !!ui.settings.cameraSmooth;

  if (typeof window !== 'undefined') {
    window.DEBUG_COLLIDERS = !!ui.settings.debugColliders;
    window.ACID_SIREN_ENABLED = !!ui.settings.acidSiren;
  }

  // Aktualizacja wskaźnika szybkiego wyciszenia w nagłówku menu
  const quickMuteBtn = document.getElementById('menu-quick-mute-btn');
  if (quickMuteBtn) {
    const isMuted = !!ui.settings.muteAll;
    const textSpan = quickMuteBtn.querySelector('.sound-btn-text');
    if (textSpan) {
      textSpan.textContent = isMuted ? 'DŹWIĘK: WYŁ' : 'DŹWIĘK: WŁ';
    } else {
      quickMuteBtn.textContent = isMuted ? 'DŹWIĘK: WYŁ' : 'DŹWIĘK: WŁ';
    }
    quickMuteBtn.classList.toggle('muted', isMuted);
  }

  syncFormControls(ui);
  if (typeof ui.syncDeathmatchUI === 'function') {
    ui.syncDeathmatchUI();
  }
}

export function syncFormControls(ui) {
  const winCondSelect = document.getElementById('setting-win-condition');
  if (winCondSelect && ui.settings.winCondition) winCondSelect.value = ui.settings.winCondition;

  const fragLimitSelect = document.getElementById('setting-frag-limit');
  if (fragLimitSelect && ui.settings.fragLimit) fragLimitSelect.value = String(ui.settings.fragLimit);

  const matchDurationSelect = document.getElementById('setting-match-duration');
  if (matchDurationSelect && ui.settings.matchDuration) matchDurationSelect.value = String(ui.settings.matchDuration);

  const gameModeSelect = document.getElementById('setting-game-mode');
  if (gameModeSelect && ui.settings.deathmatchMode) gameModeSelect.value = ui.settings.deathmatchMode;

  const playerTeamSelect = document.getElementById('setting-player-team');
  if (playerTeamSelect && ui.settings.playerTeam) playerTeamSelect.value = ui.settings.playerTeam;

  const botDiffSelect = document.getElementById('setting-bot-difficulty');
  if (botDiffSelect && ui.settings.botDifficulty) {
    botDiffSelect.value = ui.settings.botDifficulty === 'normal' ? 'medium' : ui.settings.botDifficulty;
  }
  const rowBotDiff = document.getElementById('row-bot-difficulty');
  if (rowBotDiff) {
    rowBotDiff.style.display = 'none';
  }

  const botCountSlider = document.getElementById('setting-bot-count');
  const botCountVal = document.getElementById('val-bot-count');
  if (botCountSlider && ui.settings.botCount !== undefined) {
    botCountSlider.value = ui.settings.botCount;
    if (botCountVal) botCountVal.textContent = String(ui.settings.botCount);
  }

  const rowFragLimit = document.getElementById('row-frag-limit');
  if (rowFragLimit) {
    rowFragLimit.style.opacity = (ui.settings.winCondition === 'TIME') ? '0.4' : '1.0';
  }
  const rowMatchDuration = document.getElementById('row-match-duration');
  if (rowMatchDuration) {
    rowMatchDuration.style.opacity = (ui.settings.winCondition === 'FRAGS') ? '0.4' : '1.0';
  }
  const rowPlayerTeam = document.getElementById('row-player-team');
  if (rowPlayerTeam) {
    rowPlayerTeam.style.display = (ui.settings.deathmatchMode === 'FFA') ? 'none' : 'flex';
  }

  const masterSlider = document.getElementById('setting-master-vol');
  const masterVal = document.getElementById('val-master-vol');
  if (masterSlider) masterSlider.value = ui.settings.masterVolume;
  if (masterVal) masterVal.textContent = `${ui.settings.masterVolume}%`;

  const sfxSlider = document.getElementById('setting-sfx-vol');
  const sfxVal = document.getElementById('val-sfx-vol');
  if (sfxSlider) sfxSlider.value = ui.settings.sfxVolume;
  if (sfxVal) sfxVal.textContent = `${ui.settings.sfxVolume}%`;

  const musicSlider = document.getElementById('setting-music-vol');
  const musicVal = document.getElementById('val-music-vol');
  const musicVol = (typeof ui.settings.musicVolume === 'number') ? ui.settings.musicVolume : 55;
  if (musicSlider) musicSlider.value = musicVol;
  if (musicVal) musicVal.textContent = `${musicVol}%`;

  const battleMusicSlider = document.getElementById('setting-battle-music-vol');
  const battleMusicVal = document.getElementById('val-battle-music-vol');
  const battleMusicVol = (typeof ui.settings.battleMusicVolume === 'number') ? ui.settings.battleMusicVolume : 60;
  if (battleMusicSlider) battleMusicSlider.value = battleMusicVol;
  if (battleMusicVal) battleMusicVal.textContent = `${battleMusicVol}%`;

  const sirenToggle = document.getElementById('setting-acid-siren');
  if (sirenToggle) sirenToggle.checked = !!ui.settings.acidSiren;

  const muteToggle = document.getElementById('setting-mute-all');
  if (muteToggle) muteToggle.checked = !!ui.settings.muteAll;

  const goreToggle = document.getElementById('setting-gore-enabled');
  if (goreToggle) goreToggle.checked = !!ui.settings.goreEnabled;

  const shakeToggle = document.getElementById('setting-screen-shake');
  if (shakeToggle) shakeToggle.checked = !!ui.settings.screenShake;

  const leadToggle = document.getElementById('setting-camera-lead');
  if (leadToggle) leadToggle.checked = !!ui.settings.cameraLead;

  const smoothToggle = document.getElementById('setting-camera-smooth');
  if (smoothToggle) smoothToggle.checked = !!ui.settings.cameraSmooth;

  const collidersToggle = document.getElementById('setting-debug-colliders');
  if (collidersToggle) collidersToggle.checked = !!ui.settings.debugColliders;

  syncSettingsChips();
}

export function initSettingsChips() {
  const selectsToChip = [
    'setting-win-condition',
    'setting-frag-limit',
    'setting-match-duration',
    'setting-game-mode',
    'setting-player-team',
    'setting-bot-difficulty'
  ];

  selectsToChip.forEach(id => {
    const select = document.getElementById(id);
    if (!select || select.dataset.chipsInit) return;
    select.dataset.chipsInit = 'true';

    const parentCol = select.parentElement;
    if (!parentCol) return;

    select.style.display = 'none';

    const group = document.createElement('div');
    group.className = 'setting-chips-group';
    group.dataset.chipFor = id;

    Array.from(select.options).forEach(opt => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'setting-chip-btn' + (opt.value === select.value ? ' active' : '');
      btn.textContent = opt.textContent.trim();
      btn.dataset.val = opt.value;

      btn.addEventListener('click', () => {
        playUiClick();
        select.value = opt.value;
        select.dispatchEvent(new Event('change', { bubbles: true }));
        group.querySelectorAll('.setting-chip-btn').forEach(b => b.classList.remove('active'));
        btn.classList.add('active');
      });

      group.appendChild(btn);
    });

    parentCol.appendChild(group);
  });
}

export function syncSettingsChips() {
  document.querySelectorAll('.setting-chips-group').forEach(group => {
    const forId = group.dataset.chipFor;
    const sel = document.getElementById(forId);
    if (sel) {
      group.querySelectorAll('.setting-chip-btn').forEach(btn => {
        btn.classList.toggle('active', btn.dataset.val === sel.value);
      });
    }
  });
}

export function switchTab(tabName) {
  document.querySelectorAll('.settings-tab-btn').forEach(btn => {
    btn.classList.toggle('active', btn.dataset.tab === tabName);
  });

  document.querySelectorAll('.tab-pane').forEach(pane => {
    pane.style.display = (pane.id === `tab-${tabName}`) ? 'block' : 'none';
    pane.classList.toggle('active', pane.id === `tab-${tabName}`);
  });
}

/**
 * Podpina zdarzenia DOM okna Ustawień (zakładki, suwaki, przełączniki, selektory).
 */
export function bindSettingsDOM(ui) {
  document.querySelectorAll('.settings-tab-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      playUiClick();
      const tabName = btn.dataset.tab;
      switchTab(tabName);
    });
  });

  const closeSettingsHandler = () => {
    playUiClick();
    if (ui.callbacks && typeof ui.callbacks.onCloseSettings === 'function') {
      ui.callbacks.onCloseSettings();
    }
  };

  const settingsCloseBtn = document.getElementById('settings-close-btn');
  if (settingsCloseBtn) settingsCloseBtn.addEventListener('click', closeSettingsHandler);

  const settingsBackBtn = document.getElementById('settings-back-btn');
  if (settingsBackBtn) settingsBackBtn.addEventListener('click', closeSettingsHandler);

  const settingsOverlay = document.getElementById('settings-overlay');
  if (settingsOverlay) {
    settingsOverlay.addEventListener('click', (e) => {
      if (e.target === settingsOverlay) closeSettingsHandler();
    });
  }

  const settingsResetBtn = document.getElementById('settings-reset-btn');
  if (settingsResetBtn) {
    settingsResetBtn.addEventListener('click', () => {
      playUiClick();
      ui.settings = { ...DEFAULT_SETTINGS };
      saveSettings(ui);
      applySettings(ui);
    });
  }

  const bindVolumeSlider = (sliderId, valId, settingKey) => {
    const slider = document.getElementById(sliderId);
    if (!slider) return;
    slider.addEventListener('input', (e) => {
      ui.settings[settingKey] = parseInt(e.target.value, 10);
      document.getElementById(valId).textContent = `${ui.settings[settingKey]}%`;
      applySettings(ui);
    });
    slider.addEventListener('change', () => saveSettings(ui));
  };

  bindVolumeSlider('setting-master-vol', 'val-master-vol', 'masterVolume');
  bindVolumeSlider('setting-sfx-vol', 'val-sfx-vol', 'sfxVolume');
  bindVolumeSlider('setting-music-vol', 'val-music-vol', 'musicVolume');
  bindVolumeSlider('setting-battle-music-vol', 'val-battle-music-vol', 'battleMusicVolume');

  const bindCheckboxSetting = (elId, settingKey) => {
    const el = document.getElementById(elId);
    if (!el) return;
    el.addEventListener('change', (e) => {
      playUiClick();
      ui.settings[settingKey] = e.target.checked;
      saveSettings(ui);
      applySettings(ui);
    });
  };

  bindCheckboxSetting('setting-acid-siren', 'acidSiren');
  bindCheckboxSetting('setting-mute-all', 'muteAll');

  const testSoundBtn = document.getElementById('btn-test-sound');
  if (testSoundBtn) {
    testSoundBtn.addEventListener('click', () => {
      playTestTone();
    });
  }

  bindCheckboxSetting('setting-gore-enabled', 'goreEnabled');
  bindCheckboxSetting('setting-screen-shake', 'screenShake');
  bindCheckboxSetting('setting-camera-lead', 'cameraLead');
  bindCheckboxSetting('setting-camera-smooth', 'cameraSmooth');
  bindCheckboxSetting('setting-debug-colliders', 'debugColliders');

  const bindSelectSetting = (elId, settingKey, parseIntValue = false) => {
    const el = document.getElementById(elId);
    if (!el) return;
    el.addEventListener('change', (e) => {
      playUiClick();
      ui.settings[settingKey] = parseIntValue ? parseInt(e.target.value, 10) : e.target.value;
      saveSettings(ui);
      applySettings(ui);
    });
  };

  bindSelectSetting('setting-win-condition', 'winCondition');
  bindSelectSetting('setting-frag-limit', 'fragLimit', true);
  bindSelectSetting('setting-match-duration', 'matchDuration', true);
  bindSelectSetting('setting-game-mode', 'deathmatchMode');
  bindSelectSetting('setting-player-team', 'playerTeam');
  bindSelectSetting('setting-bot-difficulty', 'botDifficulty');
}
