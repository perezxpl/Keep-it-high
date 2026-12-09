export const GAME_STATES = {
  MENU: 'MENU',
  PLAYING: 'PLAYING',
  SETTINGS: 'SETTINGS',
  PAUSED: 'PAUSED',
  CLASS_SELECT: 'CLASS_SELECT',
  ARENA_SELECT: 'ARENA_SELECT'
};

export const JUMP_VELOCITY_SCALE = Math.SQRT1_2;

export const CONFIG = {
  GRAVITY: 0.38,
  JUMP_FORCE: Number((9.8 * JUMP_VELOCITY_SCALE).toFixed(4)),
  ACCEL: 0.24,
  DECEL: 0.84,
  CROUCH_SPEED: 1.6,
  WALK_MAX: 2.2,
  JOG_MAX: 4.2,
  SPRINT_MAX: 6.8,

  // SYSTEM EFEKTÓW GORE / ROZCZŁONKOWANIA
  GORE_ENABLED: true,
  MAX_BLOOD_DECALS: 60,

  // SYSTEM BALANSU KOPNIĘCIA BOJOWEGO (SPARTAN KICK)
  BASE_KNOCKBACK: 10.5,       // Bazowy knockback dla postaci
  BASE_BARREL_IMPULSE: 9.5,   // Bazowy impuls dla ruchomych przeszkód (beczek)

  // SYSTEM OGRANICZENIA KAMERY (CAMERA CLAMPING) I CELOWANIA (SOLDAT STYLE LOOK-AHEAD)
  CAMERA_CLAMPING: true,
  CAMERA_SMOOTH_SPEED: 0.08,
  CAMERA_AIM_LEAD_ENABLED: true,
  CAMERA_AIM_MAX_LEAD_X: 180,
  CAMERA_AIM_MAX_LEAD_Y: 110,
  CAMERA_AIM_MOBILE_MAX_LEAD_X: 340,
  CAMERA_AIM_MOBILE_MAX_LEAD_Y: 140,
  CAMERA_SNIPER_ZOOM_MULT: 0.88,
  CAMERA_SNIPER_LEAD_MULT: 1.40,
  CAMERA_SMALL_SCREEN_AIM_ZOOM_OUT: 0.15,
  CAMERA_AIM_ZOOM_HOLD_FRAMES: 24
};

// =========================================================================
// STATYSTYKI KOPNIĘCIA PRZYPISANE DO RÓL KLAS
// =========================================================================
export const KICK_CONFIG = {
  BASE_KNOCKBACK: 10.5,
  BASE_BARREL_IMPULSE: 9.5,
  CLASSES: {
    RAPTOR: {
      kickForce: 0.85,      // Lekkie, szybkie kopnięcie
      knockback: 0.70,      // Niski odrzut
      cooldown: 0.35        // Najkrótszy cooldown: 0.35s (~21 klatek)
    },
    STRIKER: {
      kickForce: 1.30,      // Zbalansowana siła i precyzja
      knockback: 1.00,      // Umiarkowany odrzut
      cooldown: 0.50        // Zbalansowany cooldown: 0.50s (~30 klatek)
    },
    ENFORCER: {
      kickForce: 1.15,      // Ciężki wykop
      knockback: 1.50,      // Najwyższy knockback / taranowanie
      cooldown: 0.70        // Najdłuższy cooldown: 0.70s (~42 klatki)
    },
    // Aliasy wstecznej kompatybilności
    AERO: {
      kickForce: 0.85,
      knockback: 0.70,
      cooldown: 0.35
    },
    PLAYMAKER: {
      kickForce: 1.30,
      knockback: 1.00,
      cooldown: 0.50
    },
    SWEEPER: {
      kickForce: 1.25,
      knockback: 1.25,
      cooldown: 0.55
    }
  }
};

export const FRAME_DURATION = 1000 / 60; // 16.666 ms (dokładnie 60 FPS)
export const START_X = 0;
export const ARENA_WIDTH = 3600;
export const ARENA_HEIGHT = 1300;
export const MAP_WIDTH = ARENA_WIDTH;
export const MAP_HEIGHT = ARENA_HEIGHT;
export const ARENA_LEFT = START_X; // 0
export const ARENA_RIGHT = START_X + ARENA_WIDTH; // 3600

// =========================================================================
// OFICJALNA KONFIGURACJA MAP I AREN BITWY
// =========================================================================
export const ARENA_CONFIGS = {
  ARENA_2: {
    id: 'ARENA_2',
    name: 'Toksyczne Scieki',
    displayName: 'Toksyczne Scieki (Sektor X)',
    sector: 'SEKTOR X',
    desc: 'Ciężkie przemysłowe kanały ściekowe, centralny wentylator i okresowe zrzuty żrącego kwasu.'
  },
  ARENA_3: {
    id: 'ARENA_3',
    name: 'Tajemnicza Dżungla',
    displayName: 'Tajemnicza Dżungla',
    sector: 'SEKTOR 03',
    desc: 'Gęsta roślinność, organiczne platformy i dzikie pole walki.'
  }
};

// =========================================================================
// DEFINICJA ARENY 2: TOKSYCZNE SCIEKI (SEKTOR X)
// Asymetryczna Kaskada Grawitacyjna 2.5D (4000x2400 PX)
// =========================================================================
export const ARENA_2_SECTOR_X = {
  id: 'ARENA_2',
  alias: 'ARENA_2_SECTOR_X',
  name: 'Toksyczne Scieki',
  subtitle: 'Sektor X // Kompleks kanalowy',
  width: 4000,
  height: 2400,
  bounds: { minX: 0, maxX: 4000, minY: 0, maxY: 2400 },
  hazardZoneY: 2160, // Poziom lustra toksycznego kwasu
  abyssDeathY: 2260,
  spawns: [
    { x: 240,  y: 948,  facing: 1 },  // Strefa Kadzi (Bastion Zachodni)
    { x: 3760, y: 888,  facing: -1 }, // Kotlownia z Suwnica (Bastion Wschodni)
    { x: 420,  y: 1688, facing: 1 },  // Dolny Dok Wlotowy C (Zachod)
    { x: 3560, y: 1688, facing: -1 }, // Dolny Dok Pomp D (Wschod)
    { x: 1230, y: 1179, facing: 1 },  // Rampa Kaskadowa Zachodnia
    { x: 2740, y: 1519, facing: -1 }, // Rampa Kaskadowa Wschodnia
    { x: 1988, y: 1348, facing: 1 }   // Most Kontrolny nad Odplywem
  ]
};
export const ARENA_2_CONFIG = ARENA_2_SECTOR_X;
export const ARENA_2_PANDORA = ARENA_2_SECTOR_X; // Alias wstecznej kompatybilności


// =========================================================================
// KONFIGURACJA AMUNICJI I PRZEŁADOWANIA BRONI GRACZA
// =========================================================================
export const WEAPON_CONFIG = {
  AK47: {
    magSize: 30,
    currentAmmo: 30,
    reserveAmmo: 90,
    reloadTime: 2.0 // ok. 2.0s (~120 klatek przy 60 FPS)
  },
  SHOTGUN: {
    magSize: 8,
    currentAmmo: 8,
    reserveAmmo: 64,
    reloadTime: 2.5 // ok. 2.5s (~150 klatek przy 60 FPS)
  },
  SNIPER: {
    magSize: 5,
    currentAmmo: 5,
    reserveAmmo: 25,
    reloadTime: 2.8 // ok. 2.8s (~168 klatek przy 60 FPS)
  },
  GLOCK: {
    magSize: 17,
    currentAmmo: 17,
    reserveAmmo: 68,
    reloadTime: 1.4 // ok. 1.4s (~84 klatki przy 60 FPS)
  },
  REVOLVER: {
    magSize: 6,
    currentAmmo: 6,
    reserveAmmo: 30,
    reloadTime: 2.2
  },
  SAWED_OFF: {
    magSize: 2,
    currentAmmo: 2,
    reserveAmmo: 24,
    reloadTime: 1.8
  },
  RPG7: {
    magSize: 1,
    currentAmmo: 1,
    reserveAmmo: 3,
    reloadTime: 2.6
  },
  FLAMETHROWER: {
    magSize: 100,
    currentAmmo: 100,
    reserveAmmo: 200,
    reloadTime: 2.6
  },
  MINIGUN: {
    magSize: 150,
    currentAmmo: 150,
    reserveAmmo: 300,
    reloadTime: 3.5
  },
  KNIFE: {
    magSize: 0,
    currentAmmo: 0,
    reserveAmmo: 0,
    reloadTime: 0
  },
  MACHETE: {
    magSize: 0,
    currentAmmo: 0,
    reserveAmmo: 0,
    reloadTime: 0
  },
  AXE: {
    magSize: 0,
    currentAmmo: 0,
    reserveAmmo: 0,
    reloadTime: 0
  }
};

// =========================================================================
// URZĄDZENIA DOTYKOWE (STEROWANIE MOBILNE / VIRTUAL JOYSTICK)
// =========================================================================
export let isTouchDevice = (typeof window !== 'undefined' && (
  'ontouchstart' in window ||
  (navigator && navigator.maxTouchPoints > 0) ||
  (window.matchMedia && (window.matchMedia('(pointer: coarse)').matches || window.matchMedia('(any-pointer: coarse)').matches)) ||
  (window.location && (new URLSearchParams(window.location.search).has('touch') || new URLSearchParams(window.location.search).has('mobile')))
));
if (typeof window !== 'undefined') {
  window.isTouchDevice = isTouchDevice;
}
export function setTouchDevice(val) {
  isTouchDevice = !!val;
  if (typeof window !== 'undefined') {
    window.isTouchDevice = isTouchDevice;
  }
}

