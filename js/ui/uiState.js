// =============================================================================
// JS/UI/UISTATE.JS - Stan, konfiguracja domyślna oraz helpery zdarzeń UI
// =============================================================================

export const SETTINGS_STORAGE_KEY = 'keep_it_high_settings_v1';
export const LEGACY_CLASS_APPEARANCES_STORAGE_KEY = 'keep_it_high_class_appearances_v1';
export const APPEARANCE_STORAGE_KEY = 'keep_it_high_appearance_v1';

export const DEFAULT_SETTINGS = {
  // Rozgrywka i Zasady Bitwy
  winCondition: 'BOTH',     // 'BOTH' (Czas lub Fragi), 'FRAGS' (Tylko Fragi), 'TIME' (Tylko Czas)
  fragLimit: 25,            // Pułap fragów do zwycięstwa (10, 15, 20, 25, 30, 40, 50)
  matchDuration: 300,       // Długość meczu w sekundach (180, 300, 420, 600, 900)
  deathmatchMode: 'TDM',    // 'TDM' (Drużynowy) lub 'FFA' (Każdy na Każdego)
  playerTeam: 'CYAN',       // 'CYAN' (Niebiescy) lub 'ORANGE' (Czerwoni)
  botDifficulty: 'medium',  // 'easy', 'medium', 'hard' (w otwartym meczu wymuszane 'medium')
  botCount: 5,              // Domyślny backfill botów AI w otwartym pokoju (do 6 miejsc)

  // Audio i Dźwięk
  masterVolume: 80,
  sfxVolume: 85,
  musicVolume: 55,
  acidSiren: true,
  muteAll: false,

  // Grafika i Silnik
  goreEnabled: true,
  screenShake: true,
  cameraLead: true,
  cameraSmooth: true,
  debugColliders: false
};

export const DEFAULT_GENDER_APPEARANCES = {
  male: {
    hairStyle: 'spiky',
    hairColor: '#18181b',
    beardStyle: 'stubble',
    beardColor: '#18181b',
    headgearStyle: 'cap_forward',
    headgearColor: '#1e293b',
    maskStyle: 'none',
    maskColor: '#18181b',
    neckStyle: 'dogtags',
    torsoStyle: 'short_sleeve',
    torsoColor: '#0284c7',
    pantsStyle: 'cargo_long',
    pantsColor: '#0f172a',
    shoesStyle: 'combat_boots',
    shoesColor: '#18181b',
    jetpackStyle: 'classic',
    jetpackColor: '#00e5ff'
  },
  female: {
    hairStyle: 'ponytail',
    hairColor: '#3b2314',
    beardStyle: 'clean',
    beardColor: '#3b2314',
    headgearStyle: 'none',
    headgearColor: '#1e293b',
    maskStyle: 'none',
    maskColor: '#18181b',
    neckStyle: 'dogtags',
    torsoStyle: 'short_sleeve',
    torsoColor: '#0284c7',
    pantsStyle: 'cargo_long',
    pantsColor: '#0f172a',
    shoesStyle: 'combat_boots',
    shoesColor: '#18181b',
    jetpackStyle: 'classic',
    jetpackColor: '#00e5ff'
  }
};

export const GENDER_STORAGE_KEY = 'keep_it_high_gender_v1';
export const GENDER_APPEARANCES_STORAGE_KEY = 'keep_it_high_gender_appearances_v1';
export const ONBOARDING_COMPLETED_STORAGE_KEY = 'keep_it_high_onboarding_completed_v1';
export const OPERATOR_NICK_STORAGE_KEY = 'kih_operator_nick';
export const PLAYER_NICK_STORAGE_KEY = 'kih_player_nick';
export const DEFAULT_OPERATOR_NICK = 'OPERATOR';

/** Sprawdza, czy w localStorage istnieją jakiekolwiek wcześniejsze zapisy profilu gracza (migracja sprzed v9C). */
export function hasExistingProfileData(storage = (typeof localStorage !== 'undefined' ? localStorage : null)) {
  if (!storage || typeof storage.getItem !== 'function') return false;
  try {
    if (storage.getItem(GENDER_STORAGE_KEY)) return true;
    if (storage.getItem(GENDER_APPEARANCES_STORAGE_KEY)) return true;
    if (storage.getItem(LEGACY_CLASS_APPEARANCES_STORAGE_KEY)) return true;
    if (storage.getItem(APPEARANCE_STORAGE_KEY)) return true;
    const opNick = String(storage.getItem(OPERATOR_NICK_STORAGE_KEY) || '').trim();
    const plNick = String(storage.getItem(PLAYER_NICK_STORAGE_KEY) || '').trim();
    if (opNick || plNick) return true;
    if (storage.getItem('fragball_xp') || storage.getItem('player_stats')) return true;
  } catch (_) {}
  return false;
}

/** Zwraca true, jeśli profil przeszedł pierwszy kreator lub został zmigrowany z wcześniejszych zapisów. */
export function resolveOnboardingCompleted(storage = (typeof localStorage !== 'undefined' ? localStorage : null)) {
  if (!storage || typeof storage.getItem !== 'function') return false;
  try {
    const rawFlag = storage.getItem(ONBOARDING_COMPLETED_STORAGE_KEY);
    if (rawFlag === '1' || rawFlag === 'true') return true;
    if (rawFlag === '0' || rawFlag === 'false') return false;
    if (hasExistingProfileData(storage)) {
      if (typeof storage.setItem === 'function') {
        storage.setItem(ONBOARDING_COMPLETED_STORAGE_KEY, '1');
      }
      return true;
    }
  } catch (_) {}
  return false;
}

/** Zapisuje stan ukończenia onboardingu w obiekcie UI i localStorage. */
export function setOnboardingCompleted(ui, completed = true, storage = (typeof localStorage !== 'undefined' ? localStorage : null)) {
  const val = !!completed;
  if (ui) {
    ui.onboardingCompleted = val;
    if (val) ui.isOnboardingActive = false;
  }
  try {
    if (storage && typeof storage.setItem === 'function') {
      storage.setItem(ONBOARDING_COMPLETED_STORAGE_KEY, val ? '1' : '0');
    }
  } catch (_) {}
  return val;
}

/** Sprawdza, czy URL zawiera parametry autostartu / testów / pokoju pomijające onboarding. */
export function hasAutoStartUrlParams(search = (typeof window !== 'undefined' && window.location ? window.location.search : '')) {
  if (!search) return false;
  try {
    const sp = new URLSearchParams(search);
    return !!(
      sp.get('autostart') ||
      sp.has('aiTest') ||
      sp.get('room') ||
      sp.get('join') ||
      sp.get('gender') ||
      sp.get('class')
    );
  } catch (_) {
    return false;
  }
}

/** Decyduje, czy wejście z Menu Głównego powinno otworzyć onboarding w Kreatorze Postaci. */
export function shouldStartOnboarding(ui, search = (typeof window !== 'undefined' && window.location ? window.location.search : '')) {
  if (hasAutoStartUrlParams(search)) return false;
  if (ui && typeof ui.onboardingCompleted === 'boolean') return !ui.onboardingCompleted;
  return !resolveOnboardingCompleted();
}

/** Sanityzuje nick operatora (max 14 znaków, bezpieczny fallback). */
export function sanitizeOperatorNick(rawNick, fallback = DEFAULT_OPERATOR_NICK) {
  let clean = String(rawNick || '').trim();
  if (clean.length > 14) clean = clean.substring(0, 14).trim();
  return clean || fallback;
}

/** Zapisuje i synchronizuje nick operatora w localStorage, polach input oraz window.player. */
export function persistOperatorNick(rawNick, { storage = (typeof localStorage !== 'undefined' ? localStorage : null), allowEmptyStorage = false } = {}) {
  const trimmed = String(rawNick || '').trim().substring(0, 14);
  const effective = trimmed || DEFAULT_OPERATOR_NICK;
  try {
    if (storage && typeof storage.setItem === 'function') {
      const valueToStore = allowEmptyStorage ? trimmed : effective;
      storage.setItem(OPERATOR_NICK_STORAGE_KEY, valueToStore);
      storage.setItem(PLAYER_NICK_STORAGE_KEY, valueToStore);
    }
  } catch (_) {}
  if (typeof document !== 'undefined' && typeof document.getElementById === 'function') {
    const creatorInput = document.getElementById('creator-nick-input');
    if (creatorInput && document.activeElement !== creatorInput) {
      creatorInput.value = allowEmptyStorage ? trimmed : effective;
    }
    const menuInput = document.getElementById('operator-nick-input');
    if (menuInput && document.activeElement !== menuInput) {
      menuInput.value = allowEmptyStorage ? trimmed : effective;
    }
  }
  if (typeof window !== 'undefined' && window.player) {
    window.player.name = effective;
  }
  return effective;
}

/** Odczytuje aktualny nick operatora z pól UI, window.player lub localStorage. */
export function readStoredOperatorNick(storage = (typeof localStorage !== 'undefined' ? localStorage : null)) {
  try {
    if (storage && typeof storage.getItem === 'function') {
      const saved = String(storage.getItem(OPERATOR_NICK_STORAGE_KEY) || storage.getItem(PLAYER_NICK_STORAGE_KEY) || '').trim();
      if (saved) return saved.substring(0, 14);
    }
  } catch (_) {}
  if (typeof window !== 'undefined' && window.player?.name) {
    const pName = String(window.player.name).trim();
    if (pName) return pName.substring(0, 14);
  }
  return '';
}

/** Normalizuje dowolna wartosc (takze stare classId) do 'male' | 'female'. Stare klasy -> 'male'. */
export function toGenderId(raw) {
  return String(raw || '').trim().toLowerCase() === 'female' ? 'female' : 'male';
}

/** Czyste, taktyczne ikony wektorowe SVG wyboru plci (zero emoji / zero Unicode). */
export function getGenderIconSvg(genderId, size = 16) {
  const s = Number(size) > 0 ? Math.round(Number(size)) : 16;
  if (toGenderId(genderId) === 'female') {
    return `<svg class="gender-icon" viewBox="0 0 24 24" width="${s}" height="${s}" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="9" r="5"></circle><line x1="12" y1="14" x2="12" y2="21"></line><line x1="8.5" y1="18" x2="15.5" y2="18"></line></svg>`;
  }
  return `<svg class="gender-icon" viewBox="0 0 24 24" width="${s}" height="${s}" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="10" cy="14" r="5"></circle><line x1="13.8" y1="10.2" x2="20" y2="4"></line><polyline points="15 4 20 4 20 9"></polyline></svg>`;
}

export const BRIEFING_ARENAS = [
  {
    id: 'ARENA_1',
    badge: 'SEKTOR 01',
    counter: 'MAPA 1 / 5',
    name: 'PODNIEBNE SZCZYTY',
    tag: 'WYSOKIE SZCZYTY',
    desc: 'Wiszące góry ponad chmurami, skośne liany i przelot Rozerwanej Góry',
    img: './assets/arena1_preview.webp?v=v671_webp_previews'
  },
  {
    id: 'ARENA_2',
    badge: 'SEKTOR 02',
    counter: 'MAPA 2 / 5',
    name: 'TOKSYCZNY LABIRYNT',
    tag: 'DEATHMATCH',
    desc: 'Przemyslowe kanaly sciekowe z wielka turbina i zrzutami kwasu',
    img: './assets/arena2_preview.webp?v=clean_no_hud'
  },
  {
    id: 'ARENA_3',
    badge: 'SEKTOR 03',
    counter: 'MAPA 3 / 5',
    name: 'TAJEMNICZA DŻUNGLA',
    tag: 'ARENA TAKTYCZNA',
    desc: 'Dżungla nocą, mosty i platformy w koronach drzew',
    img: './assets/arena3_preview.webp?v=v671_webp_previews'
  },
  {
    id: 'ARENA_4',
    badge: 'SEKTOR 04',
    counter: 'MAPA 4 / 5',
    name: 'PAS ORBITALNY',
    tag: 'PLANETOIDY 360',
    desc: '3 uzbrojone planetoidy z kanalami, obracane z terminali w rdzeniu + 3 strumienie przelotu',
    img: './assets/arena4_preview.webp?v=v685_orbital_belt'
  },
  {
    id: 'ARENA_5',
    badge: 'SEKTOR 05',
    counter: 'MAPA 5 / 5',
    name: 'PREFABRYKATOR ORBITALNY',
    tag: 'WIEŻA',
    desc: 'Rosnąca wieża kontenerów i detonacje linii',
    img: './assets/arena5_preview.webp?v=v671_webp_previews'
  }
];

/**
 * Tworzy świeży obiekt pól stanu dla fasady uiManager.
 */
export function createInitialUiState() {
  return {
    settings: { ...DEFAULT_SETTINGS },
    genderAppearances: {
      male: { ...DEFAULT_GENDER_APPEARANCES.male },
      female: { ...DEFAULT_GENDER_APPEARANCES.female }
    },
    activeCreatorGender: 'male',
    creatorView: 'editor',
    appearance: { ...DEFAULT_GENDER_APPEARANCES.male },
    selectedGender: 'male',
    onboardingCompleted: false,
    isOnboardingActive: false,
    callbacks: null,
    isInitialized: false,
    briefingArenas: BRIEFING_ARENAS.map(a => ({ ...a })),
    currentBriefingIndex: 0,
    _isSwitchingArena: false,
    activeCreatorTab: 'hair',
    creatorRafId: null,
    creatorDummyPlayer: null
  };
}

let _globalUiLastTapTime = 0;

/**
 * Zabezpieczona obsługa szybkiego kliknięcia (Quick Tap / Click).
 * Reaguje wyłącznie na celowe, szybkie kliknięcie / tapnięcie; ignoruje przewijanie i przeciąganie.
 */
export function bindQuickTap(el, handler, { maxDist = 8, maxDuration = 350, minDuration = 10 } = {}) {
  if (!el || typeof handler !== 'function') return;

  el._quickTapAction = handler;
  if (el._quickTapBound) return;
  el._quickTapBound = true;

  let touchStartX = 0;
  let touchStartY = 0;
  let touchStartTime = 0;
  let isScrollOrDrag = false;

  el.addEventListener('touchstart', (e) => {
    if (e.touches && e.touches.length === 1) {
      touchStartX = e.touches[0].clientX;
      touchStartY = e.touches[0].clientY;
      touchStartTime = Date.now();
      isScrollOrDrag = false;
    } else {
      isScrollOrDrag = true;
    }
  }, { passive: true });

  el.addEventListener('touchmove', (e) => {
    if (isScrollOrDrag) return;
    if (e.touches && e.touches.length > 0) {
      const dx = e.touches[0].clientX - touchStartX;
      const dy = e.touches[0].clientY - touchStartY;
      if (Math.hypot(dx, dy) > maxDist) {
        isScrollOrDrag = true;
      }
    }
  }, { passive: true });

  el.addEventListener('touchcancel', () => {
    isScrollOrDrag = true;
  }, { passive: true });

  el.addEventListener('touchend', (e) => {
    if (isScrollOrDrag) {
      return;
    }

    const duration = Date.now() - touchStartTime;
    if (duration >= minDuration && duration <= maxDuration) {
      if (e.changedTouches && e.changedTouches.length > 0) {
        const dx = e.changedTouches[0].clientX - touchStartX;
        const dy = e.changedTouches[0].clientY - touchStartY;
        if (Math.hypot(dx, dy) > maxDist) {
          isScrollOrDrag = true;
          return;
        }
      }

      _globalUiLastTapTime = Date.now();
      if (typeof e.preventDefault === 'function') {
        e.preventDefault();
      }
      e.stopPropagation();
      if (typeof el._quickTapAction === 'function') {
        el._quickTapAction(e);
      }
    }
  }, { passive: false });

  el.addEventListener('click', (e) => {
    if (Date.now() - _globalUiLastTapTime < 500) {
      if (typeof e.preventDefault === 'function') e.preventDefault();
      e.stopPropagation();
      return;
    }
    if (isScrollOrDrag) {
      isScrollOrDrag = false;
      if (typeof e.preventDefault === 'function') e.preventDefault();
      e.stopPropagation();
      return;
    }
    e.stopPropagation();
    if (typeof el._quickTapAction === 'function') {
      el._quickTapAction(e);
    }
  });
}
