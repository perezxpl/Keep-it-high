/**
 * Moduł progresji i rang wojskowych dla Fragball (Keep-it-high)
 * System czysto statystyczny / prestiżowy oparty na punktach XP w localStorage.
 */

export const RANKS = [
  {
    id: 'SZEREGOWY',
    tier: 1,
    name: 'Szeregowy',
    short: 'Szer.',
    minXp: 0,
    icon: '━',
    desc: 'Podstawowy stopień rekruta. Chrzest bojowy na arenie walki.',
    unlocks: [
      { type: 'WEAPON', label: 'Karabin AK-47' },
      { type: 'STREAK', label: 'Seria: [UAV] Radar (3 fragi)' }
    ]
  },
  {
    id: 'ST_SZEREGOWY',
    tier: 2,
    name: 'Starszy Szeregowy',
    short: 'St. szer.',
    minXp: 400,
    icon: '━━',
    desc: 'Weteran pierwszych potyczek o potwierdzonej dyscyplinie.',
    unlocks: [
      { type: 'CAMO', label: 'Kamuflaż broni: Pustynny DPM' },
      { type: 'TITLE', label: 'Tytuł: Operator Polowy' }
    ]
  },
  {
    id: 'KAPRAL',
    tier: 3,
    name: 'Kapral',
    short: 'Kpr.',
    minXp: 1000,
    icon: '▲▲',
    desc: 'Młodszy podoficer. Wysoka skuteczność w starciach kontaktowych.',
    unlocks: [
      { type: 'WEAPON', label: 'Strzelba bojowa Shotgun' },
      { type: 'PERK', label: 'Atut: Zwinne Dłonie (-30% czas przeładowania)' }
    ]
  },
  {
    id: 'ST_KAPRAL',
    tier: 4,
    name: 'Starszy Kapral',
    short: 'St. kpr.',
    minXp: 1800,
    icon: '▲▲━',
    desc: 'Doświadczony operator sekcji szturmowej na arenie.',
    unlocks: [
      { type: 'STREAK', label: 'Seria: [ZRZUT] Skrzynia Zaopatrzenia (4 fragi)' },
      { type: 'CAMO', label: 'Kamuflaż broni: Miejski Cyfrowy' }
    ]
  },
  {
    id: 'PLUTONOWY',
    tier: 5,
    name: 'Plutonowy',
    short: 'Plut.',
    minXp: 3000,
    icon: '▲▲▲',
    desc: 'Lider natarcia. Doskonała precyzja i mobilność jetpacka.',
    unlocks: [
      { type: 'WEAPON', label: 'Pistolet Maszynowy SMG / MP5' },
      { type: 'PERK', label: 'Atut: Szabrownik (Pakiety amunicji z wrogów)' }
    ]
  },
  {
    id: 'SIERZANT',
    tier: 6,
    name: 'Sierżant',
    short: 'Sierż.',
    minXp: 4600,
    icon: '▲▲▲━',
    desc: 'Taktyczny kręgosłup drużyny w defensywie i ataku.',
    unlocks: [
      { type: 'STREAK', label: 'Seria: [NALOT] Ostrzał Moździerzowy (5 fragów)' },
      { type: 'CAMO', label: 'Kamuflaż broni: Tygrys Leśny' }
    ]
  },
  {
    id: 'CHORAZY',
    tier: 7,
    name: 'Chorąży',
    short: 'Chor.',
    minXp: 6800,
    icon: '◈',
    desc: 'Starszy podoficer koordynujący kluczowe przełamania wroga.',
    unlocks: [
      { type: 'WEAPON', label: 'Barrett .50 Karabin Wyborowy' },
      { type: 'PERK', label: 'Atut: Kamizelka Flak (-40% obrażeń od wybuchów)' }
    ]
  },
  {
    id: 'PODPORUCZNIK',
    tier: 8,
    name: 'Podporucznik',
    short: 'Ppor.',
    minXp: 9500,
    icon: '◈◈',
    desc: 'Oficer polowy o bezwzględnej celności i instynkcie walki.',
    unlocks: [
      { type: 'STREAK', label: 'Seria: [SENTRY] Wieżyczka Strażnicza (7 fragów)' },
      { type: 'CAMO', label: 'Kamuflaż broni: Arktyczny Śnieg' }
    ]
  },
  {
    id: 'KAPITAN',
    tier: 9,
    name: 'Kapitan',
    short: 'Kpt.',
    minXp: 13000,
    icon: '◈◈◈',
    desc: 'Dowódca operacji specjalnych. Prowadzi drużynę do wiktorii.',
    unlocks: [
      { type: 'WEAPON', label: 'Wyrzutnia Rakiet RPG-7' },
      { type: 'PERK', label: 'Atut: Lekki Krok (+10% prędkości sprintu/wślizgu)' },
      { type: 'GEAR', label: 'Nakrycie: Elitarny Beret Komandosa' }
    ]
  },
  {
    id: 'MAJOR',
    tier: 10,
    name: 'Major',
    short: 'Mjr.',
    minXp: 18000,
    icon: '◆',
    desc: 'Starszy oficer areny i mistrz manewrów powietrznych.',
    unlocks: [
      { type: 'STREAK', label: 'Seria: [DRON] Bojowy Dron Wsparcia (9 fragów)' },
      { type: 'CAMO', label: 'Kamuflaż broni: Taktyczna Czerń Midnight' }
    ]
  },
  {
    id: 'PULKOWNIK',
    tier: 11,
    name: 'Pułkownik',
    short: 'Płk.',
    minXp: 25000,
    icon: '◆◆',
    desc: 'Żywa legenda frontu budząca respekt wszystkich rywali.',
    unlocks: [
      { type: 'STREAK', label: 'Seria: [KOLOS] Pancerz Juggernaut (11 fragów)' },
      { type: 'GEAR', label: 'Maska: Balistyczna Maska Bojowa Specnazu' }
    ]
  },
  {
    id: 'GENERAL',
    tier: 12,
    name: 'Generał Areny',
    short: 'Gen.',
    minXp: 35000,
    icon: '◈ ◆ ◈',
    desc: 'Maksymalny stopień wojskowy. Absolutna elita Modern Military.',
    unlocks: [
      { type: 'CAMO', label: 'Prestiż: Złote Pokrycie Broni (Gold Plated)' },
      { type: 'FLAME', label: 'Jetpack: Złoty Płomień Wiktorii' }
    ]
  }
];

export const XP_REWARDS = {
  PLAYER_KILL: 25,
  BOT_KILL: 5,
  ZOMBIE_KILL: 3,
  ENEMY_KILL: 5, // Alias wstecznej kompatybilności
  ONE_SHOT_DOUBLE: 30,
  ONE_SHOT_TRIPLE: 45,
  DOUBLE_KILL: 15,
  TRIPLE_KILL: 25,
  REVENGE_KILL: 15,
  DEATHMATCH_1ST: 100,
  DEATHMATCH_2ND: 80,
  DEATHMATCH_3RD: 60,
  DEATHMATCH_PARTICIPATION: 40
};

export const XP_RULES = [
  {
    id: 'DM_1ST',
    title: '1. Miejsce — Deathmatch Online',
    category: 'Deathmatch Online',
    xp: 100,
    icon: '#1',
    badgeClass: 'xp-badge-goal',
    desc: 'Najwięcej eliminacji w meczu online na Arenie.',
    tip: 'Zdominuj platformy, unikaj zagrożeń i eliminuj żywych rywali.'
  },
  {
    id: 'DM_2ND',
    title: '2. Miejsce — Deathmatch Online',
    category: 'Deathmatch Online',
    xp: 80,
    icon: '#2',
    badgeClass: 'xp-badge-win',
    desc: 'Drugi wynik eliminacji w meczu Deathmatch Online.',
    tip: 'Wicemistrzostwo bitwy z wysoką premią doświadczenia.'
  },
  {
    id: 'DM_3RD',
    title: '3. Miejsce — Deathmatch Online',
    category: 'Deathmatch Online',
    xp: 60,
    icon: '#3',
    badgeClass: 'xp-badge-kill',
    desc: 'Trzecie miejsce na podium w starciu Deathmatch Online.',
    tip: 'Utrzymanie się na podium w dynamicznym starciu wielu rywali.'
  },
  {
    id: 'DM_PARTICIPATION',
    title: 'Udział w Meczu Online',
    category: 'Deathmatch Online',
    xp: 40,
    icon: 'DM',
    badgeClass: 'xp-badge-win',
    desc: 'Ukończenie pełnego meczu Deathmatch poza podium.',
    tip: 'Gwarantowana premia bojowa za rozegranie pełnego spotkania.'
  },
  {
    id: 'KILL_PLAYER',
    title: 'Eliminacja Gracza (PvP)',
    category: 'Walka PvP',
    xp: 25,
    icon: 'PVP',
    badgeClass: 'xp-badge-goal',
    desc: 'Zlikwidowanie żywego gracza online — 5x więcej XP niż za bota AI.',
    tip: 'Poluj na prawdziwych operatorów drużyny przeciwnej, aby szybko awansować.'
  },
  {
    id: 'KILL_BOT',
    title: 'Eliminacja Bota (AI)',
    category: 'Walka AI',
    xp: 5,
    icon: 'BOT',
    badgeClass: 'xp-badge-kill',
    desc: 'Zlikwidowanie bota uzupełniającego braki w składzie drużyny.',
    tip: 'Boty dopełniają składy i dają bazowe wsparcie punktowe (+5 XP).'
  },
  {
    id: 'KILL_ZOMBIE',
    title: 'Eliminacja Zombie',
    category: 'Plaga Zombie',
    xp: 3,
    icon: 'ZMB',
    badgeClass: 'xp-badge-melee',
    desc: 'Ostateczne uśmiercenie zombie w trybie Plagi Zombie.',
    tip: 'Celuj w głowę lub użyj maczety / ognia, aby zombie nie wstał.'
  },
  {
    id: 'one_shot_collateral',
    title: '1 strzał = 2/3 trupy',
    category: 'Medale Bojowe',
    xp: 30,
    icon: '1=2',
    badgeClass: 'xp-badge-kill',
    desc: 'Przebicie i zabicie 2 lub 3 przeciwników jednym pociskiem (+30 / +45 XP; bez zombie).',
    tip: 'Ustaw wrogów w jednej linii z Barrettem .50 lub Magnum .44.'
  },
  {
    id: 'multi_kill_combo',
    title: 'Seria Wielobójstw',
    category: 'Medale Bojowe',
    xp: 15,
    icon: '2X',
    badgeClass: 'xp-badge-kill',
    desc: 'Podwójne (+15 XP), potrójne (+25 XP) i wyższe serie zabójstw w odstępie do 2s (bez zombie).',
    tip: 'Łącz krótkie serie z karabinka, granaty i RPG-7 w szybkim tempie.'
  },
  {
    id: 'revenge_kill',
    title: 'Zemsta',
    category: 'Medale Bojowe',
    xp: 15,
    icon: 'ZEM',
    badgeClass: 'xp-badge-kill',
    desc: 'Zabicie oprawcy, który ostatnio Cię wyeliminował — zanim zginiesz ponownie.',
    tip: 'Zapoluj na przeciwnika zaraz po odrodzeniu, unikając wcześniejszej śmierci.'
  },
  {
    id: 'SPARTAN',
    title: 'Spartan Kick',
    category: 'Walka Wręcz',
    xp: 10,
    icon: 'KICK',
    badgeClass: 'xp-badge-melee',
    desc: 'Wepchnięcie rywala potężnym kopnięciem w kwas, lawę lub przepaść.',
    tip: 'Użyj Spacji lub PPM, aby odrzucić nacierającego wroga.'
  },
  {
    id: 'LOSS',
    title: 'Porażka w Meczu',
    category: 'Wynik',
    xp: 0,
    icon: 'LOSS',
    badgeClass: 'xp-badge-loss',
    desc: 'Koniec spotkania zwycięstwem drużyny przeciwnej.',
    tip: 'Zero kary punktowej — zgromadzone wcześniej XP nie przepada.'
  }
];

let _xpNotificationCallback = null;
export function setXpNotificationCallback(fn) {
  _xpNotificationCallback = fn;
}

let _rankUpCallback = null;
export function setRankUpCallback(fn) {
  _rankUpCallback = fn;
}

export function notifyXpGained(text, amount, color) {
  if (typeof window !== 'undefined' && window.isMenuShowcase) return;
  if (typeof _xpNotificationCallback === 'function') {
    _xpNotificationCallback(text, amount, color);
  }
}

export function getPlayerXP() {
  if (typeof localStorage === 'undefined') return 0;
  try {
    const parsed = parseInt(localStorage.getItem('fragball_xp') || '0', 10);
    return Number.isFinite(parsed) && !Number.isNaN(parsed) ? Math.max(0, parsed) : 0;
  } catch (_) {
    return 0;
  }
}

export function addPlayerXP(amount) {
  if (typeof window !== 'undefined' && window.isMenuShowcase) return getPlayerXP();
  const delta = parseInt(amount, 10);
  if (!Number.isFinite(delta) || Number.isNaN(delta)) return getPlayerXP();
  const current = getPlayerXP();
  const prevRank = getCurrentRank(current);
  const updated = Math.max(0, current + delta);
  localStorage.setItem('fragball_xp', updated.toString());
  const newRank = getCurrentRank(updated);
  if (newRank.id !== prevRank.id) {
    if (typeof _rankUpCallback === 'function') {
      _rankUpCallback(newRank);
    }
  }
  return updated;
}

export function getCurrentRank(xp = getPlayerXP()) {
  const safeXp = Number.isFinite(xp) ? xp : getPlayerXP();
  let rank = RANKS[0];
  for (let i = RANKS.length - 1; i >= 0; i--) {
    if (safeXp >= RANKS[i].minXp) {
      rank = RANKS[i];
      break;
    }
  }
  return rank;
}

export function getNextRank(xp = getPlayerXP()) {
  const current = getCurrentRank(xp);
  const currentIndex = RANKS.findIndex(r => r.id === current.id);
  if (currentIndex < RANKS.length - 1) {
    return RANKS[currentIndex + 1];
  }
  return null; // Osiągnięto rangę maksymalną
}

export function getRankProgress(xp = getPlayerXP()) {
  const current = getCurrentRank(xp);
  const next = getNextRank(xp);
  if (!next) return 1.0;
  const span = next.minXp - current.minXp;
  if (span <= 0) return 1.0;
  return Math.min(1.0, Math.max(0.0, (xp - current.minXp) / span));
}

const RANK_INSIGNIA_META = {
  SZEREGOWY: { tierGroup: 'enlisted', tierColor: '#7dd3fc', borderColor: '#38bdf8', insigniaType: 'bars', insigniaCount: 1 },
  ST_SZEREGOWY: { tierGroup: 'enlisted', tierColor: '#7dd3fc', borderColor: '#00e5ff', insigniaType: 'bars', insigniaCount: 2 },
  KAPRAL: { tierGroup: 'nco', tierColor: '#fbbf24', borderColor: '#f59e0b', insigniaType: 'chevrons', insigniaCount: 2 },
  ST_KAPRAL: { tierGroup: 'nco', tierColor: '#fbbf24', borderColor: '#f59e0b', insigniaType: 'chevrons_bar', insigniaCount: 2 },
  PLUTONOWY: { tierGroup: 'nco', tierColor: '#fbbf24', borderColor: '#f59e0b', insigniaType: 'chevrons', insigniaCount: 3 },
  SIERZANT: { tierGroup: 'nco', tierColor: '#fde047', borderColor: '#f59e0b', insigniaType: 'chevrons_bar', insigniaCount: 3 },
  CHORAZY: { tierGroup: 'warrant', tierColor: '#e2e8f0', borderColor: '#67e8f9', insigniaType: 'diamonds', insigniaCount: 1 },
  PODPORUCZNIK: { tierGroup: 'warrant', tierColor: '#e2e8f0', borderColor: '#67e8f9', insigniaType: 'diamonds', insigniaCount: 2 },
  KAPITAN: { tierGroup: 'warrant', tierColor: '#ffffff', borderColor: '#38bdf8', insigniaType: 'diamonds', insigniaCount: 3 },
  MAJOR: { tierGroup: 'command', tierColor: '#facc15', borderColor: '#eab308', insigniaType: 'stars', insigniaCount: 1 },
  PULKOWNIK: { tierGroup: 'command', tierColor: '#facc15', borderColor: '#f59e0b', insigniaType: 'stars', insigniaCount: 2 },
  GENERAL: { tierGroup: 'command', tierColor: '#fef08a', borderColor: '#ef4444', insigniaType: 'stars_crown', insigniaCount: 3 }
};

/**
 * Czysty helper zwracajacy pelne metadane odznaki rangi dla rankId, indeksu rangi lub XP.
 * Zachowuje wsteczna kompatybilnosc (brak danych -> Szeregowy o indeksie 0).
 */
export function resolveRankBadgeInfo(input = null) {
  let rankIndex = 0;

  if (typeof input === 'string' && input.trim()) {
    const cleanId = input.trim().toUpperCase();
    const found = RANKS.findIndex(r => r.id === cleanId);
    rankIndex = found >= 0 ? found : 0;
  } else if (typeof input === 'number' && Number.isFinite(input)) {
    const matched = getCurrentRank(Math.max(0, input));
    const found = RANKS.findIndex(r => r.id === matched.id);
    rankIndex = found >= 0 ? found : 0;
  } else if (input && typeof input === 'object') {
    if (typeof input.rankId === 'string' && input.rankId.trim()) {
      const cleanId = input.rankId.trim().toUpperCase();
      const found = RANKS.findIndex(r => r.id === cleanId);
      if (found >= 0) {
        rankIndex = found;
      } else if (typeof input.xp === 'number' && Number.isFinite(input.xp)) {
        const matched = getCurrentRank(Math.max(0, input.xp));
        const xpIdx = RANKS.findIndex(r => r.id === matched.id);
        rankIndex = xpIdx >= 0 ? xpIdx : 0;
      } else if (typeof input.rankXp === 'number' && Number.isFinite(input.rankXp)) {
        const matched = getCurrentRank(Math.max(0, input.rankXp));
        const xpIdx = RANKS.findIndex(r => r.id === matched.id);
        rankIndex = xpIdx >= 0 ? xpIdx : 0;
      } else if (typeof input.rankIndex === 'number' && Number.isFinite(input.rankIndex)) {
        rankIndex = Math.max(0, Math.min(RANKS.length - 1, Math.round(input.rankIndex)));
      }
    } else if (typeof input.xp === 'number' && Number.isFinite(input.xp)) {
      const matched = getCurrentRank(Math.max(0, input.xp));
      const xpIdx = RANKS.findIndex(r => r.id === matched.id);
      rankIndex = xpIdx >= 0 ? xpIdx : 0;
    } else if (typeof input.rankXp === 'number' && Number.isFinite(input.rankXp)) {
      const matched = getCurrentRank(Math.max(0, input.rankXp));
      const xpIdx = RANKS.findIndex(r => r.id === matched.id);
      rankIndex = xpIdx >= 0 ? xpIdx : 0;
    } else if (typeof input.rankIndex === 'number' && Number.isFinite(input.rankIndex)) {
      rankIndex = Math.max(0, Math.min(RANKS.length - 1, Math.round(input.rankIndex)));
    }
  }

  const rankObj = RANKS[rankIndex] || RANKS[0];
  const meta = RANK_INSIGNIA_META[rankObj.id] || RANK_INSIGNIA_META.SZEREGOWY;
  return {
    rankId: rankObj.id,
    rankIndex,
    tier: rankObj.tier || (rankIndex + 1),
    label: rankObj.name,
    shortLabel: rankObj.short || rankObj.name,
    tierGroup: meta.tierGroup,
    tierColor: meta.tierColor,
    borderColor: meta.borderColor,
    insigniaType: meta.insigniaType,
    insigniaCount: meta.insigniaCount
  };
}

/**
 * Zwraca pelna informacje o aktualnej randze lokalnego gracza na bazie XP z localStorage.
 */
export function getLocalPlayerRankInfo() {
  return resolveRankBadgeInfo(getPlayerXP());
}

const BOT_PREFIX_TO_RANK_ID = {
  PVT: 'SZEREGOWY',
  SPEC: 'ST_SZEREGOWY',
  CPL: 'KAPRAL',
  STAFF: 'PLUTONOWY',
  SGT: 'SIERZANT',
  WO: 'CHORAZY',
  LT: 'PODPORUCZNIK',
  CAPT: 'KAPITAN',
  MAJ: 'MAJOR',
  COL: 'PULKOWNIK',
  GEN: 'GENERAL',
  CHIEF: 'CHORAZY'
};

const BOT_RANK_POOL = [
  'SZEREGOWY',
  'ST_SZEREGOWY',
  'KAPRAL',
  'ST_KAPRAL',
  'PLUTONOWY',
  'SIERZANT',
  'CHORAZY',
  'PODPORUCZNIK',
  'KAPITAN',
  'MAJOR',
  'PULKOWNIK'
];

/**
 * Deterministycznie wylicza range bota na podstawie jego stopnia w nazwie lub indeksu.
 */
export function resolveDeterministicBotRank(index = 0, name = '') {
  const upperName = String(name || '').trim().toUpperCase();
  const prefixMatch = upperName.match(/^([A-Z]+)[.\s]/);
  if (prefixMatch && BOT_PREFIX_TO_RANK_ID[prefixMatch[1]]) {
    return resolveRankBadgeInfo(BOT_PREFIX_TO_RANK_ID[prefixMatch[1]]);
  }
  const safeIdx = Math.abs(Math.round(Number(index) || 0));
  const poolId = BOT_RANK_POOL[(safeIdx * 3 + 1) % BOT_RANK_POOL.length];
  return resolveRankBadgeInfo(poolId);
}

// =============================================================================
// STATYSTYKI BOJOWE GRACZA (DOSSIER)
// =============================================================================
export const DEFAULT_PLAYER_STATS = {
  matchesPlayed: 0,
  matchesWon: 0,
  matchesLost: 0,
  kills: 0,
  playerKills: 0,
  botKills: 0,
  zombieKills: 0,
  deaths: 0,
  pvpDeaths: 0,
  pvpWins: 0,
  pvpLosses: 0,
  pvpMatches: 0
};

const STATS_STORAGE_KEY = 'fragball_player_stats_v1';
const LEGACY_STATS_STORAGE_KEY = 'player_stats';
const _recentKillRecords = new Map();
const KILL_DEDUPE_WINDOW_MS = 1200;

/**
 * Normalizuje poziom trudnosci botow do skali liczbowej 1 (easy) / 2 (medium) / 3 (hard).
 * Zwraca null dla nieznanych lub brakujacych wartosci (fail-closed).
 */
export function resolveBotDifficultyLevel(rawDiff) {
  if (rawDiff === 1 || rawDiff === '1') return 1;
  if (rawDiff === 2 || rawDiff === '2') return 2;
  if (rawDiff === 3 || rawDiff === '3') return 3;
  if (typeof rawDiff === 'string') {
    const norm = rawDiff.trim().toLowerCase();
    if (norm === 'easy' || norm === 'latwy' || norm === 'rekrut') return 1;
    if (norm === 'medium' || norm === 'sredni' || norm === 'normal') return 2;
    if (norm === 'hard' || norm === 'trudny' || norm === 'veteran' || norm === 'elita') return 3;
  }
  return null;
}

function resolveLocalPlayerId(localPlayer = null) {
  if (localPlayer && (localPlayer.peerId || localPlayer.id)) {
    return String(localPlayer.peerId || localPlayer.id);
  }
  if (typeof window !== 'undefined') {
    if (window.wsState?.connected && window.wsState?.socketId) {
      return String(window.wsState.socketId);
    }
    if (window.player && (window.player.peerId || window.player.id)) {
      return String(window.player.peerId || window.player.id);
    }
  }
  return null;
}

/**
 * Sprawdza, czy wskazany obiekt reprezentuje innego zywego gracza (nie bota, nie zombie, nie hazard, nie lokalnego gracza).
 */
export function isOtherHumanEntity(entity, localPlayer = null) {
  if (!entity || typeof entity !== 'object') return false;
  if (entity.isBot === true || entity.isZombie === true || entity.isHazard === true || entity.isSelf === true) {
    return false;
  }
  const lp = localPlayer || (typeof window !== 'undefined' ? window.player : null);
  if (lp && entity === lp) return false;
  const entityId = entity.peerId || entity.id || null;
  const localId = resolveLocalPlayerId(lp);
  if (localId && entityId && String(entityId) === String(localId)) return false;
  if (entity.isRemote === true || entity.isHuman === true) return true;
  if (Boolean(entity.peerId) && !entity.isBot) return true;
  if (entity.isBot === false && Boolean(entityId)) return true;
  return false;
}

/**
 * Buduje aktualny kontekst meczu ze stanu sieci, botow i trybu deathmatch.
 */
export function buildCurrentMatchStatsContext() {
  if (typeof window === 'undefined') {
    return { isMultiplayer: false, botDifficulty: null, botCount: null, hasOtherHumanPlayer: false, localPlayer: null };
  }
  const ws = window.wsState || null;
  const ns = window.networkState || null;
  const wsActive = Boolean(ws && ws.connected && (ws.status === 'matched' || ws.status === 'in_game'));
  const p2pHasPeer = Boolean(ns && ns.isConnected && (ns.conn || (ns.clientConnections && ns.clientConnections.size > 0)));
  const matchActiveFn = (typeof window.isMatchActive === 'function') ? Boolean(window.isMatchActive()) : false;
  const isMultiplayer = wsActive || p2pHasPeer || matchActiveFn;

  const activeBots = (typeof window.getActiveBots === 'function') ? window.getActiveBots() : null;
  const activeBotList = Array.isArray(activeBots) ? activeBots.filter(b => b && b.active !== false) : null;
  const botCount = activeBotList ? activeBotList.length : null;

  let roomDiffLevel = null;
  if (wsActive) {
    if (ws.visibility !== 'private') {
      roomDiffLevel = 2;
    } else {
      roomDiffLevel = resolveBotDifficultyLevel(
        ws.botDifficulty !== undefined
          ? ws.botDifficulty
          : (typeof window.getBotDifficulty === 'function' ? window.getBotDifficulty() : null)
      );
    }
  } else if (typeof window.getBotDifficulty === 'function') {
    roomDiffLevel = resolveBotDifficultyLevel(window.getBotDifficulty());
  }

  let effectiveDiffLevel = roomDiffLevel;
  if (activeBotList && activeBotList.length > 0) {
    for (let i = 0; i < activeBotList.length; i++) {
      const bLevel = resolveBotDifficultyLevel(activeBotList[i]?.difficulty);
      if (bLevel !== null) {
        effectiveDiffLevel = (effectiveDiffLevel === null) ? bLevel : Math.min(effectiveDiffLevel, bLevel);
      }
    }
  }

  const dm = window.deathmatchState || null;
  const lp = window.player || null;
  const wsHasOtherHuman = Boolean(
    wsActive && (
      (Array.isArray(ws.roomPlayers) && ws.roomPlayers.some(p => p && !p.isBot && (!ws.socketId || p.id !== ws.socketId))) ||
      (typeof ws.playersCount === 'number' && ws.playersCount >= 2)
    )
  );
  const dmHasOtherHuman = Boolean(
    dm?.hadOtherHumanPlayer ||
    (Array.isArray(dm?.participants) && dm.participants.some(p => p && p.ref && isOtherHumanEntity(p.ref, lp)))
  );
  const hasOtherHumanPlayer = Boolean(dmHasOtherHuman || wsHasOtherHuman || p2pHasPeer);

  return {
    isMultiplayer,
    botDifficulty: effectiveDiffLevel,
    botCount,
    hasOtherHumanPlayer,
    localPlayer: lp
  };
}

/**
 * Twarda bramka uczciwego zliczania statystyk Menu:
 * zwraca true WYLACZNIE wtedy, gdy:
 *   1) mecz to tryb Multiplayer / Online (nigdy offline / TYLKO BOTY), oraz
 *   2) poziom trudnosci botow >= 2 (blokujemy poziom 1 / easy) LUB czysty mecz PvP z 0 botow.
 */
export function isRankedStatsEligible(matchContext = null) {
  if (typeof window !== 'undefined' && window.isMenuShowcase && !matchContext?.allowShowcase) {
    return false;
  }
  const ctx = (matchContext && typeof matchContext === 'object')
    ? matchContext
    : buildCurrentMatchStatsContext();

  if (ctx.isOffline === true || ctx.isMultiplayer === false || ctx.isOnline === false) {
    return false;
  }
  const isMp = Boolean(ctx.isMultiplayer === true || ctx.isOnline === true);
  if (!isMp) return false;

  const hasBotCount = typeof ctx.botCount === 'number' && Number.isFinite(ctx.botCount) && ctx.botCount >= 0;
  if (hasBotCount && ctx.botCount === 0) {
    return true;
  }

  const rawDiff = (ctx.botDifficulty !== undefined) ? ctx.botDifficulty : ctx.botDifficultyLevel;
  const diffLevel = resolveBotDifficultyLevel(rawDiff);
  if (diffLevel === null) return false;
  return diffLevel >= 2;
}

/**
 * Sprawdza, czy w meczu uczestniczyl co najmniej jeden inny zywy gracz.
 */
export function hasOtherHumanPlayer(matchContext = null) {
  if (matchContext && typeof matchContext === 'object') {
    if (typeof matchContext.hasOtherHumanPlayer === 'boolean') {
      return matchContext.hasOtherHumanPlayer;
    }
    if (typeof matchContext.otherHumanCount === 'number') {
      return matchContext.otherHumanCount > 0;
    }
    if (Array.isArray(matchContext.participants)) {
      const lp = matchContext.localPlayer || null;
      const localId = resolveLocalPlayerId(lp);
      return matchContext.participants.some(p => {
        if (!p || p.isBot === true || p.isZombie === true) return false;
        if (p.ref) return isOtherHumanEntity(p.ref, lp);
        if (p.isRemote === true || p.isHuman === true) return true;
        return Boolean(p.id && localId && String(p.id) !== localId);
      });
    }
  }
  return buildCurrentMatchStatsContext().hasOtherHumanPlayer;
}

export function classifyVictimTargetType(victim) {
  if (!victim) return 'BOT';
  if (typeof victim === 'string') {
    const up = victim.toUpperCase();
    if (up === 'PLAYER' || up === 'HUMAN' || up === 'PVP') return 'PLAYER';
    if (up === 'ZOMBIE') return 'ZOMBIE';
    return 'BOT';
  }
  if (victim.isZombie) return 'ZOMBIE';
  if (victim.isRemote || victim.isHuman || (Boolean(victim.peerId) && !victim.isBot)) return 'PLAYER';
  if (victim.isBot) return 'BOT';
  return 'BOT';
}

function toSafeNonNegInt(val, fallback = 0) {
  const n = Number(val);
  return (Number.isFinite(n) && n >= 0) ? Math.floor(n) : fallback;
}

export function getPlayerStats() {
  try {
    const raw = localStorage.getItem(STATS_STORAGE_KEY) || localStorage.getItem(LEGACY_STATS_STORAGE_KEY);
    if (!raw) return { ...DEFAULT_PLAYER_STATS };
    const p = JSON.parse(raw);
    if (!p || typeof p !== 'object') return { ...DEFAULT_PLAYER_STATS };
    const totalKills = toSafeNonNegInt(p.kills, 0);
    const pKills = toSafeNonNegInt(p.playerKills, 0);
    const bKills = (p.botKills !== undefined && Number.isFinite(Number(p.botKills)) && Number(p.botKills) >= 0)
      ? Math.floor(Number(p.botKills))
      : Math.max(0, totalKills - pKills);
    const zKills = toSafeNonNegInt(p.zombieKills, 0);
    const matchesPlayed = (p.matchesPlayed !== undefined) ? toSafeNonNegInt(p.matchesPlayed, 0) : toSafeNonNegInt(p.matches, 0);
    const matchesWon = (p.matchesWon !== undefined) ? toSafeNonNegInt(p.matchesWon, 0) : toSafeNonNegInt(p.wins, 0);
    const matchesLost = (p.matchesLost !== undefined) ? toSafeNonNegInt(p.matchesLost, 0) : toSafeNonNegInt(p.losses, 0);
    return {
      matchesPlayed,
      matchesWon,
      matchesLost,
      kills: Math.max(totalKills, pKills + bKills),
      playerKills: pKills,
      botKills: bKills,
      zombieKills: zKills,
      deaths: toSafeNonNegInt(p.deaths, 0),
      pvpDeaths: toSafeNonNegInt(p.pvpDeaths, 0),
      pvpWins: toSafeNonNegInt(p.pvpWins, 0),
      pvpLosses: toSafeNonNegInt(p.pvpLosses, 0),
      pvpMatches: toSafeNonNegInt(p.pvpMatches, 0)
    };
  } catch (e) {
    console.warn('[PROG] Błąd odczytu statystyk gracza:', e);
    return { ...DEFAULT_PLAYER_STATS };
  }
}

export function savePlayerStats(stats) {
  try {
    localStorage.setItem(STATS_STORAGE_KEY, JSON.stringify(stats));
  } catch (e) {
    console.warn('[PROG] Błąd zapisu statystyk gracza:', e);
  }
}

export function recordMatchResult(result, matchContext = null) {
  if (typeof window !== 'undefined' && window.isMenuShowcase && !matchContext?.allowShowcase) return getPlayerStats();
  if (!isRankedStatsEligible(matchContext)) return getPlayerStats();
  if (!hasOtherHumanPlayer(matchContext)) return getPlayerStats();

  const stats = getPlayerStats();
  stats.matchesPlayed = (stats.matchesPlayed || 0) + 1;
  stats.pvpMatches = (stats.pvpMatches || 0) + 1;
  if (result === 'WIN') {
    stats.matchesWon = (stats.matchesWon || 0) + 1;
    stats.pvpWins = (stats.pvpWins || 0) + 1;
  } else if (result === 'LOSS') {
    stats.matchesLost = (stats.matchesLost || 0) + 1;
    stats.pvpLosses = (stats.pvpLosses || 0) + 1;
  }
  savePlayerStats(stats);
  return stats;
}

export function recordKill(targetOrOpts = 'BOT', amountOverride = 1, matchContext = null) {
  if (typeof window !== 'undefined' && window.isMenuShowcase && !matchContext?.allowShowcase) return getPlayerStats();

  let targetType = 'BOT';
  let victim = null;
  let victimId = null;
  let count = 1;
  let resolvedCtx = matchContext;
  let localPlayerRef = (matchContext && matchContext.localPlayer) || null;

  if (typeof targetOrOpts === 'number') {
    count = Math.max(1, parseInt(targetOrOpts, 10) || 1);
    targetType = 'BOT';
  } else if (typeof targetOrOpts === 'string') {
    targetType = classifyVictimTargetType(targetOrOpts);
    count = Math.max(1, parseInt(amountOverride, 10) || 1);
  } else if (targetOrOpts && typeof targetOrOpts === 'object') {
    const isOptionsObj = ('targetType' in targetOrOpts || 'victim' in targetOrOpts || 'victimId' in targetOrOpts || 'count' in targetOrOpts || 'matchContext' in targetOrOpts) && !('hp' in targetOrOpts) && !('x' in targetOrOpts);
    if (isOptionsObj) {
      victim = targetOrOpts.victim || null;
      victimId = targetOrOpts.victimId || victim?.peerId || victim?.id || null;
      targetType = targetOrOpts.targetType ? classifyVictimTargetType(targetOrOpts.targetType) : classifyVictimTargetType(victim);
      count = Math.max(1, parseInt(targetOrOpts.count ?? amountOverride, 10) || 1);
      if (targetOrOpts.matchContext && !resolvedCtx) resolvedCtx = targetOrOpts.matchContext;
      if (targetOrOpts.localPlayer && !localPlayerRef) localPlayerRef = targetOrOpts.localPlayer;
    } else {
      victim = targetOrOpts;
      victimId = victim.peerId || victim.id || null;
      targetType = classifyVictimTargetType(victim);
      count = Math.max(1, parseInt(amountOverride, 10) || 1);
    }
  }

  // Ochrona przed podwojnym naliczeniem tego samego zgonu (np. z deathmatch i kill_event)
  if (victim && victim._progKillRecorded) {
    return getPlayerStats();
  }
  if (victimId) {
    const now = (typeof performance !== 'undefined' && performance.now) ? performance.now() : Date.now();
    for (const [k, ts] of _recentKillRecords.entries()) {
      if ((now - ts) > KILL_DEDUPE_WINDOW_MS) _recentKillRecords.delete(k);
    }
    const prevTs = _recentKillRecords.get(String(victimId));
    if (prevTs !== undefined && (now - prevTs) <= KILL_DEDUPE_WINDOW_MS) {
      return getPlayerStats();
    }
    _recentKillRecords.set(String(victimId), now);
  }
  if (victim) {
    victim._progKillRecorded = true;
  }

  const eligible = isRankedStatsEligible(resolvedCtx);
  const stats = getPlayerStats();
  let xpPerKill = XP_REWARDS.BOT_KILL;
  let notifyText = '';
  let notifyColor = '#38bdf8';
  let statsChanged = false;

  if (targetType === 'PLAYER') {
    const isValidHumanVictim = victim ? isOtherHumanEntity(victim, localPlayerRef) : true;
    if (eligible && isValidHumanVictim) {
      stats.playerKills = (stats.playerKills || 0) + count;
      stats.kills = (stats.kills || 0) + count;
      statsChanged = true;
    }
    xpPerKill = XP_REWARDS.PLAYER_KILL;
    notifyColor = '#facc15';
  } else if (targetType === 'ZOMBIE') {
    if (eligible) {
      stats.zombieKills = (stats.zombieKills || 0) + count;
      statsChanged = true;
    }
    xpPerKill = XP_REWARDS.ZOMBIE_KILL;
    notifyColor = '#4ade80';
  } else {
    if (eligible) {
      stats.botKills = (stats.botKills || 0) + count;
      stats.kills = (stats.kills || 0) + count;
      statsChanged = true;
    }
    xpPerKill = XP_REWARDS.BOT_KILL;
    notifyColor = '#38bdf8';
  }

  if (statsChanged) {
    savePlayerStats(stats);
  }

  const xpEarned = xpPerKill * count;
  addPlayerXP(xpEarned);

  if (targetType === 'PLAYER') {
    notifyText = `+${xpEarned} XP GRACZ (PvP)!`;
  } else if (targetType === 'ZOMBIE') {
    notifyText = `+${xpEarned} XP ZOMBIE`;
  } else {
    notifyText = `+${xpEarned} XP BOT (AI)`;
  }
  notifyXpGained(notifyText, xpEarned, notifyColor);
  return stats;
}

export function recordDeath(amountOrOpts = 1, matchContext = null) {
  let count = 1;
  let killer = null;
  let localPlayerRef = (matchContext && matchContext.localPlayer) || null;
  let resolvedCtx = matchContext;
  let isHazard = false;

  if (amountOrOpts && typeof amountOrOpts === 'object') {
    count = Math.max(1, parseInt(amountOrOpts.amount ?? 1, 10) || 1);
    killer = amountOrOpts.killer || null;
    if (amountOrOpts.localPlayer && !localPlayerRef) localPlayerRef = amountOrOpts.localPlayer;
    if (amountOrOpts.matchContext && !resolvedCtx) resolvedCtx = amountOrOpts.matchContext;
    isHazard = Boolean(amountOrOpts.isHazard);
  } else {
    count = Math.max(1, parseInt(amountOrOpts, 10) || 1);
  }

  if (typeof window !== 'undefined' && window.isMenuShowcase && !resolvedCtx?.allowShowcase) return getPlayerStats();
  if (!isRankedStatsEligible(resolvedCtx)) return getPlayerStats();

  const stats = getPlayerStats();
  stats.deaths = (stats.deaths || 0) + count;
  if (!isHazard && isOtherHumanEntity(killer, localPlayerRef)) {
    stats.pvpDeaths = (stats.pvpDeaths || 0) + count;
  }
  savePlayerStats(stats);
  return stats;
}

export function resetPlayerStats() {
  const def = { ...DEFAULT_PLAYER_STATS };
  savePlayerStats(def);
  try {
    localStorage.removeItem(LEGACY_STATS_STORAGE_KEY);
  } catch (_) {}
  _recentKillRecords.clear();
  return def;
}

export function getPlayerStatsSummary() {
  const s = getPlayerStats();
  const pKills = s.playerKills || 0;
  const pDeaths = s.pvpDeaths || 0;
  const pMatches = s.pvpMatches || 0;
  const pWins = s.pvpWins || 0;

  let pvpKdRatio = '-';
  if (pDeaths > 0) {
    pvpKdRatio = (pKills / pDeaths).toFixed(2);
  } else if (pMatches > 0 && pKills > 0) {
    pvpKdRatio = pKills.toFixed(2);
  }

  const kdRatio = pvpKdRatio;
  const winRate = pMatches === 0
    ? '-'
    : `${Math.round((pWins / pMatches) * 100)}%`;

  return {
    ...s,
    kdRatio,
    pvpKdRatio,
    winRate
  };
}

// Opcjonalne wystawienie w celach pomocniczych/debugowania w konsoli przeglądarki
if (typeof window !== 'undefined') {
  window.FragballProgression = {
    RANKS,
    XP_REWARDS,
    XP_RULES,
    setXpNotificationCallback,
    notifyXpGained,
    getPlayerXP,
    addPlayerXP,
    getCurrentRank,
    getNextRank,
    getRankProgress,
    getPlayerStats,
    savePlayerStats,
    recordMatchResult,
    recordKill,
    recordDeath,
    resetPlayerStats,
    getPlayerStatsSummary,
    resolveBotDifficultyLevel,
    isOtherHumanEntity,
    isRankedStatsEligible,
    hasOtherHumanPlayer,
    buildCurrentMatchStatsContext
  };
}
