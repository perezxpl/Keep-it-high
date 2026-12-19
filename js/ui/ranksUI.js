// =============================================================================
// JS/UI/RANKSUI.JS - Karta gracza, nick, statystyki i modal stopni wojskowych
// =============================================================================

import { playUiClick, playUiHover } from '../audio/index.js';
import {
  getCurrentRank,
  getNextRank,
  getPlayerXP,
  getRankProgress,
  getPlayerStatsSummary,
  resetPlayerStats,
  RANKS,
  XP_RULES
} from '../progression.js';
import { applyRankBadgeToElement, getRankBadgeSvg } from './rankBadges.js';

export function updateMenuRankDisplay() {
  const currentXp = getPlayerXP();
  const rank = getCurrentRank(currentXp);
  const nextRank = getNextRank(currentXp);
  const progress = getRankProgress(currentXp);

  const iconEl = document.getElementById('menu-rank-icon');
  const nameEl = document.getElementById('menu-rank-name');
  const tierEl = document.getElementById('menu-rank-tier');
  const xpEl = document.getElementById('menu-rank-xp-text');
  const barFillEl = document.getElementById('menu-rank-bar-fill');
  const nextBadgeEl = document.getElementById('menu-rank-next-badge');
  const missingXpEl = document.getElementById('menu-rank-missing-xp');
  const rewardEl = document.getElementById('menu-rank-reward-badge');

  if (iconEl) applyRankBadgeToElement(iconEl, rank.id);
  if (nameEl) nameEl.textContent = rank.name.toUpperCase();
  if (tierEl) tierEl.textContent = `TIER ${(rank.tier !== undefined ? rank.tier : 1).toString().padStart(2, '0')}`;
  if (xpEl) xpEl.textContent = `${currentXp.toLocaleString('pl-PL')} XP`;
  if (barFillEl) barFillEl.style.width = `${Math.min(100, Math.round(progress * 100))}%`;

  let rewardText = '';
  if (nextRank && Array.isArray(nextRank.unlocks) && nextRank.unlocks.length > 0) {
    const raw = nextRank.unlocks[0];
    const label = typeof raw === 'string' ? raw : (raw?.label || raw?.name || '');
    if (label) rewardText = `NAGRODA: ${label.toUpperCase()}`;
  }

  if (nextRank) {
    const left = Math.max(0, nextRank.minXp - currentXp);
    if (nextBadgeEl) nextBadgeEl.textContent = `NASTĘPNY: ${nextRank.name.toUpperCase()}`;
    if (missingXpEl) {
      missingXpEl.style.display = '';
      missingXpEl.textContent = `BRAKUJE ${left.toLocaleString('pl-PL')} XP`;
    } else if (nextBadgeEl) {
      nextBadgeEl.textContent = `NASTĘPNY: ${nextRank.name} (${nextRank.minXp} XP / brakuje ${left} XP)`;
    }
    if (rewardEl) {
      rewardEl.textContent = rewardText;
      rewardEl.style.display = rewardText ? 'inline-block' : 'none';
    }
  } else {
    if (nextBadgeEl) nextBadgeEl.textContent = 'STOPIEŃ MAKSYMALNY';
    if (missingXpEl) {
      missingXpEl.textContent = '';
      missingXpEl.style.display = 'none';
    }
    if (rewardEl) rewardEl.style.display = 'none';
  }

  // Synchronizacja karty rangi w menu pauzy
  const pRankName = document.getElementById('pause-rank-name');
  const pRankIcon = document.getElementById('pause-rank-icon');
  const pRankXp = document.getElementById('pause-rank-xp');
  const pRankFill = document.getElementById('pause-rank-bar-fill');
  const pRankNext = document.getElementById('pause-rank-next');
  const pRankReward = document.getElementById('pause-rank-reward');

  if (pRankIcon) applyRankBadgeToElement(pRankIcon, rank.id);
  if (pRankName) pRankName.textContent = rank.name.toUpperCase();
  if (pRankXp) pRankXp.textContent = nextRank ? `${currentXp} / ${nextRank.minXp} XP` : `${currentXp} XP (MAX)`;
  if (pRankFill) pRankFill.style.width = `${Math.min(100, Math.round(progress * 100))}%`;
  if (pRankNext) pRankNext.textContent = nextRank ? `NASTĘPNY: ${nextRank.name.toUpperCase()}` : 'STOPIEŃ MAKSYMALNY';
  if (pRankReward) {
    pRankReward.textContent = rewardText;
    pRankReward.style.display = rewardText ? 'inline-block' : 'none';
  }

  // Synchronizacja nicku operatora
  const nickInput = document.getElementById('operator-nick-input');
  const savedNick = (typeof localStorage !== 'undefined' ? (localStorage.getItem('kih_operator_nick') || localStorage.getItem('kih_player_nick')) : '') || '';
  if (nickInput && !nickInput.value && savedNick) {
    nickInput.value = savedNick;
  }
  if (savedNick && typeof window !== 'undefined' && window.player) {
    window.player.name = savedNick;
  }

  // Aktualizacja statystyk Karty Gracza (uczciwe statystyki PvP)
  const stats = getPlayerStatsSummary();
  const elPlayerKills = document.getElementById('menu-stat-player-kills');
  const elBotKills = document.getElementById('menu-stat-bot-kills');
  const elKills = document.getElementById('menu-stat-kills');
  const elDeaths = document.getElementById('menu-stat-deaths');
  const elKd = document.getElementById('menu-stat-kd');
  const elWins = document.getElementById('menu-stat-wins');
  const elLosses = document.getElementById('menu-stat-losses');
  const elMatches = document.getElementById('menu-stat-matches');
  const elWinRate = document.getElementById('menu-stat-winrate');

  if (elPlayerKills) elPlayerKills.textContent = stats.playerKills || 0;
  if (elBotKills) elBotKills.textContent = stats.botKills || 0;
  if (elKills) elKills.textContent = stats.kills;
  if (elDeaths) elDeaths.textContent = stats.pvpDeaths || 0;
  if (elKd) elKd.textContent = stats.pvpKdRatio;
  if (elWins) elWins.textContent = stats.pvpWins || 0;
  if (elLosses) elLosses.textContent = stats.pvpLosses || 0;
  if (elMatches) elMatches.textContent = stats.pvpMatches || 0;
  if (elWinRate) elWinRate.textContent = stats.winRate;
}

export function openRanksModal() {
  renderRanksModal();
  const modalEl = document.getElementById('ranks-modal');
  if (modalEl) {
    modalEl.classList.remove('ranks-modal-hidden');
  }
}

export function closeRanksModal() {
  const modalEl = document.getElementById('ranks-modal');
  if (modalEl) {
    modalEl.classList.add('ranks-modal-hidden');
  }
}

export function switchRanksTab(tabId) {
  const ladderBtn = document.getElementById('ranks-tab-ladder-btn');
  const rulesBtn = document.getElementById('ranks-tab-rules-btn');
  const ladderView = document.getElementById('ranks-tab-ladder-view');
  const rulesView = document.getElementById('ranks-tab-rules-view');

  if (tabId === 'rules') {
    if (ladderBtn) ladderBtn.classList.remove('active');
    if (rulesBtn) rulesBtn.classList.add('active');
    if (ladderView) ladderView.style.display = 'none';
    if (rulesView) rulesView.style.display = 'block';
  } else {
    if (ladderBtn) ladderBtn.classList.add('active');
    if (rulesBtn) rulesBtn.classList.remove('active');
    if (ladderView) ladderView.style.display = 'block';
    if (rulesView) rulesView.style.display = 'none';
  }
}

export function renderRanksModal() {
  const currentXp = getPlayerXP();
  const rank = getCurrentRank(currentXp);
  const nextRank = getNextRank(currentXp);
  const progress = getRankProgress(currentXp);

  // 1. Karta Hero (Aktualny stopień)
  const heroIcon = document.getElementById('ranks-hero-icon');
  const heroName = document.getElementById('ranks-hero-name');
  const heroXp = document.getElementById('ranks-hero-xp-val');
  const heroNext = document.getElementById('ranks-hero-next');
  const heroFill = document.getElementById('ranks-hero-progress-fill');

  if (heroIcon) applyRankBadgeToElement(heroIcon, rank.id);
  if (heroName) heroName.textContent = rank.name.toUpperCase();
  if (heroXp) heroXp.textContent = `${currentXp.toLocaleString('pl-PL')} XP`;
  if (heroFill) heroFill.style.width = `${Math.min(100, Math.round(progress * 100))}%`;
  if (heroNext) {
    if (nextRank) {
      const left = Math.max(0, nextRank.minXp - currentXp);
      const percent = Math.min(100, Math.round(progress * 100));
      heroNext.textContent = `NASTĘPNY: ${nextRank.name} (${nextRank.minXp.toLocaleString('pl-PL')} XP / brakuje ${left.toLocaleString('pl-PL')} XP) [${percent}%]`;
    } else {
      heroNext.textContent = 'MAKSYMALNY STOPIEŃ WOJSKOWY: ELITA ARENY [100%]';
    }
  }

  // 2. Generowanie listy 12 rang wojskowych
  const ladderContainer = document.getElementById('ranks-ladder-container');
  if (ladderContainer && Array.isArray(RANKS)) {
    ladderContainer.innerHTML = '';
    RANKS.forEach((r, idx) => {
      const tierNum = (r.tier !== undefined ? r.tier : (idx + 1)).toString().padStart(2, '0');
      const isCurrent = (r.id === rank.id);
      const isUnlocked = (currentXp >= r.minXp);
      const missingXp = Math.max(0, r.minXp - currentXp);

      const card = document.createElement('div');
      card.className = `rank-ladder-card ${isCurrent ? 'current-rank' : (isUnlocked ? 'unlocked' : 'locked')}`;

      let statusHtml = '';
      if (isCurrent) {
        statusHtml = '<span class="rank-status-tag tag-current"><span class="tag-pulse-dot"></span>TWÓJ AKTUALNY STOPIEŃ</span>';
      } else if (isUnlocked) {
        statusHtml = '<span class="rank-status-tag tag-unlocked">ODBLOKOWANY</span>';
      } else {
        statusHtml = `<span class="rank-status-tag tag-locked">DO ZDOBYCIA (brakuje ${missingXp.toLocaleString('pl-PL')} XP)</span>`;
      }

      let unlocksHtml = '';
      if (Array.isArray(r.unlocks) && r.unlocks.length > 0) {
        const badges = r.unlocks.map(u => `<span class="rank-unlock-badge ${isUnlocked ? 'badge-unlocked' : 'badge-locked'}">${u.label}</span>`).join('');
        unlocksHtml = `
          <div class="rank-card-unlocks-row">
            <span class="rank-unlocks-label">ODBLOKOWUJE:</span>
            <div class="rank-unlocks-list">${badges}</div>
          </div>
        `;
      }

      card.innerHTML = `
        <div class="rank-card-insignia">
          <div class="rank-badge-sprite ladder-badge rank-sprite-${r.id}" data-rank-badge-id="${r.id}">${getRankBadgeSvg(r.id)}</div>
        </div>
        <div class="rank-card-details">
          <div class="rank-card-meta-row">
            <span class="rank-card-tier">TIER ${tierNum}</span>
            <span class="rank-card-xp-req">${r.minXp.toLocaleString('pl-PL')} XP</span>
          </div>
          <div class="rank-card-name-row">
            <span class="rank-card-name">${r.name}</span>
            <span class="rank-card-short">[${r.short.toUpperCase()}]</span>
          </div>
          <div class="rank-card-desc">${r.desc || 'Stopień bojowy Mad Ops.'}</div>
          ${unlocksHtml}
          <div class="rank-card-status-row">
            ${statusHtml}
          </div>
        </div>
      `;
      ladderContainer.appendChild(card);
    });
  }

  // 3. Generowanie tabeli zasad XP
  const rulesContainer = document.getElementById('ranks-rules-container');
  if (rulesContainer && Array.isArray(XP_RULES)) {
    rulesContainer.innerHTML = '';
    XP_RULES.forEach(rule => {
      const card = document.createElement('div');
      card.className = 'ranks-rule-card';
      card.innerHTML = `
        <div class="rule-icon-box">
          <span>${rule.icon}</span>
        </div>
        <div class="rule-details">
          <div class="rule-header-row">
            <span class="rule-category-badge">${rule.category.toUpperCase()}</span>
            <span class="rule-xp-badge ${rule.badgeClass}">${rule.xp > 0 ? `+${rule.xp} XP` : `${rule.xp} XP`}</span>
          </div>
          <div class="rule-title">${rule.title}</div>
          <div class="rule-desc">${rule.desc}</div>
          <div class="rule-tip">WSKAZÓWKA: ${rule.tip}</div>
        </div>
      `;
      rulesContainer.appendChild(card);
    });
  }
}

/**
 * Podpina zdarzenia DOM karty operatora (reset statystyk, callsign) i modala rang.
 */
export function bindRanksDOM() {
  const resetStatsBtn = document.getElementById('dev-reset-stats-btn');
  if (resetStatsBtn) {
    resetStatsBtn.addEventListener('mouseenter', () => playUiHover());
    resetStatsBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      playUiClick();
      const confirmed = window.confirm('Czy na pewno chcesz zresetować wszystkie statystyki i postęp rang? Tej operacji nie można cofnąć.');
      if (confirmed) {
        localStorage.removeItem('fragball_xp');
        resetPlayerStats();
        location.reload();
      }
    });
  }

  const nickInput = document.getElementById('operator-nick-input');
  const editIcon = document.querySelector('.callsign-edit-icon');
  const storedNick = (typeof localStorage !== 'undefined' ? (localStorage.getItem('kih_operator_nick') || localStorage.getItem('kih_player_nick')) : '') || '';

  if (nickInput) {
    if (storedNick) {
      nickInput.value = storedNick;
      if (typeof window !== 'undefined' && window.player) {
        window.player.name = storedNick;
      }
    }

    const saveNickAction = () => {
      let clean = (nickInput.value || '').trim();
      if (clean.length > 14) clean = clean.substring(0, 14);
      if (typeof localStorage !== 'undefined') {
        localStorage.setItem('kih_operator_nick', clean);
        localStorage.setItem('kih_player_nick', clean);
      }
      if (typeof window !== 'undefined' && window.player) {
        window.player.name = clean || 'REKRUT_01';
      }
    };

    nickInput.addEventListener('input', () => saveNickAction());
    nickInput.addEventListener('change', () => saveNickAction());
    nickInput.addEventListener('blur', () => saveNickAction());
    nickInput.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        saveNickAction();
        nickInput.blur();
      }
    });
  }

  if (editIcon && nickInput) {
    editIcon.addEventListener('click', () => {
      nickInput.focus();
      nickInput.select();
    });
  }

  const handleOpenRanksModal = () => {
    playUiClick();
    openRanksModal();
  };

  const rankClickableEl = document.getElementById('menu-player-rank-clickable');
  if (rankClickableEl) {
    rankClickableEl.addEventListener('mouseenter', () => playUiHover());
    rankClickableEl.addEventListener('click', handleOpenRanksModal);
  }

  const ranksMainBtn = document.getElementById('menu-btn-ranks-main');
  if (ranksMainBtn) {
    ranksMainBtn.addEventListener('mouseenter', () => playUiHover());
    ranksMainBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      handleOpenRanksModal();
    });
  }

  const playerCardEl = document.getElementById('menu-player-card');
  if (playerCardEl) {
    playerCardEl.addEventListener('click', () => {
      if (window.matchMedia && window.matchMedia('(max-width: 780px), (max-height: 430px)').matches) {
        playUiClick();
        playerCardEl.classList.toggle('stats-expanded');
      }
    });
  }

  const ranksCloseBtn = document.getElementById('ranks-close-btn');
  if (ranksCloseBtn) {
    ranksCloseBtn.addEventListener('mouseenter', () => playUiHover());
    ranksCloseBtn.addEventListener('click', () => {
      playUiClick();
      closeRanksModal();
    });
  }

  const ranksBackdrop = document.getElementById('ranks-backdrop');
  if (ranksBackdrop) {
    ranksBackdrop.addEventListener('click', () => {
      playUiClick();
      closeRanksModal();
    });
  }

  const tabLadderBtn = document.getElementById('ranks-tab-ladder-btn');
  if (tabLadderBtn) {
    tabLadderBtn.addEventListener('mouseenter', () => playUiHover());
    tabLadderBtn.addEventListener('click', () => {
      playUiClick();
      switchRanksTab('ladder');
    });
  }

  const tabRulesBtn = document.getElementById('ranks-tab-rules-btn');
  if (tabRulesBtn) {
    tabRulesBtn.addEventListener('mouseenter', () => playUiHover());
    tabRulesBtn.addEventListener('click', () => {
      playUiClick();
      switchRanksTab('rules');
    });
  }
}
