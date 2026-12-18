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
    name: 'GÓRY ALLELUJA',
    tag: 'WYSOKIE SZCZYTY',
    desc: 'Wiszące góry ponad chmurami, skośne liany i przelot Rozerwanej Góry',
    img: './assets/arena1_preview.svg?v=v561_arena1_stage1'
  },
  {
    id: 'ARENA_2',
    badge: 'SEKTOR 02',
    counter: 'MAPA 2 / 5',
    name: 'TOKSYCZNE SCIEKI',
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
    img: './assets/arena3_preview.svg?v=v221_nocturnal_jungle_preview'
  },
  {
    id: 'ARENA_4',
    badge: 'SEKTOR 04',
    counter: 'MAPA 4 / 5',
    name: 'OBSIDIAN CALDERA',
    tag: 'WULKAN',
    desc: 'Wulkaniczny krater z gejzerami i jeziorem magmy',
    img: './assets/arena4_preview.svg?v=v410_obsidian_caldera'
  },
  {
    id: 'ARENA_5',
    badge: 'SEKTOR 05',
    counter: 'MAPA 5 / 5',
    name: 'PREFABRYKATOR ORBITALNY',
    tag: 'WIEŻA',
    desc: 'Rosnąca wieża kontenerów i detonacje linii',
    img: './assets/arena5_preview.svg?v=v1_prefab_tower'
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
