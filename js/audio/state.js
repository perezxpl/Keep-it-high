// =============================================================================
// JS/AUDIO/STATE.JS - KONFIGURACJA, KATALOG DŹWIĘKÓW I WSPÓŁDZIELONY STAN AUDIO
// =============================================================================

export const AUDIO_CONFIG = {
  MANIFEST_URL: './assets/audio/manifest.json?v=v706_p03_plasma_audio',
  DEFAULT_BASE_PATH: './assets/audio/',
  ENABLE_GAMEPLAY_SYNTH: false,
  ENABLE_UI_SYNTH_FALLBACK: true,
  MAX_ACTIVE_VOICES: 14,
  DEFAULT_HEARING_RADIUS: 1850,
  PAN_MAX: 0.88,
  MASTER_HEADROOM: 0.72
};

export const WEAPON_FIRE_SOUND_MAP = {
  AK47: 'weapon_ak47',
  SHOTGUN: 'weapon_shotgun',
  SNIPER: 'weapon_sniper',
  GLOCK: 'weapon_glock',
  REVOLVER: 'weapon_revolver',
  SAWED_OFF: 'weapon_sawed_off',
  RPG7: 'weapon_rpg7',
  FLAMETHROWER: 'weapon_flamethrower',
  MINIGUN: 'weapon_minigun'
};

/**
 * Katalog wszystkich identyfikatorów dźwiękowych (Etap 1 + UI + Syrena).
 * Każdy wpis może zostać nadpisany zewnętrznym plikiem w assets/audio/manifest.json.
 */
export const SOUND_CATALOG = {
  // --- Uzbrojenie ---
  weapon_ak47: { bus: 'sfx', volume: 0.56, pitchJitter: 0.03, cooldownMs: 55, spatial: true, maxDistance: 1750 },
  weapon_shotgun: { bus: 'sfx', volume: 0.68, pitchJitter: 0.03, cooldownMs: 90, spatial: true, maxDistance: 1850 },
  weapon_pump: { bus: 'sfx', volume: 0.42, pitchJitter: 0.03, cooldownMs: 80, spatial: true, maxDistance: 950 },
  weapon_sniper: { bus: 'sfx', volume: 0.76, pitchJitter: 0.02, cooldownMs: 120, spatial: true, maxDistance: 2200 },
  weapon_glock: { bus: 'sfx', volume: 0.52, pitchJitter: 0.04, cooldownMs: 55, spatial: true, maxDistance: 1600 },
  weapon_revolver: { bus: 'sfx', volume: 0.64, pitchJitter: 0.03, cooldownMs: 70, spatial: true, maxDistance: 1850 },
  weapon_sawed_off: { bus: 'sfx', volume: 0.68, pitchJitter: 0.03, cooldownMs: 90, spatial: true, maxDistance: 1800 },
  weapon_rpg7: { bus: 'sfx', volume: 0.72, pitchJitter: 0.03, cooldownMs: 140, spatial: true, maxDistance: 2050 },
  weapon_flamethrower: { bus: 'sfx', volume: 0.70, pitchJitter: 0.03, cooldownMs: 70, spatial: true, maxDistance: 1650 },
  weapon_minigun: { bus: 'sfx', volume: 0.62, pitchJitter: 0.035, cooldownMs: 25, spatial: true, maxDistance: 1950 },
  minigun_loop: { bus: 'sfx', volume: 0.88, pitchJitter: 0.0, cooldownMs: 0, spatial: true, maxDistance: 1950, loop: true },
  weapon_melee_swing: { bus: 'sfx', volume: 0.22, pitchJitter: 0.05, cooldownMs: 65, spatial: true, maxDistance: 850 },
  weapon_melee_hit: { bus: 'sfx', volume: 0.54, pitchJitter: 0.04, cooldownMs: 60, spatial: true, maxDistance: 1100 },
  weapon_dry_fire: { bus: 'sfx', volume: 0.44, pitchJitter: 0.03, cooldownMs: 100, spatial: true, maxDistance: 750 },
  weapon_reload_start: { bus: 'sfx', volume: 0.42, pitchJitter: 0.03, cooldownMs: 120, spatial: true, maxDistance: 800 },
  weapon_reload_end: { bus: 'sfx', volume: 0.46, pitchJitter: 0.03, cooldownMs: 120, spatial: true, maxDistance: 850 },
  weapon_switch: { bus: 'sfx', volume: 0.34, pitchJitter: 0.03, cooldownMs: 90, spatial: true, maxDistance: 750 },

  // --- Granaty i Eksplozje ---
  grenade_throw: { bus: 'sfx', volume: 0.24, pitchJitter: 0.04, cooldownMs: 90, spatial: true, maxDistance: 950 },
  grenade_bounce: { bus: 'sfx', volume: 0.30, pitchJitter: 0.05, cooldownMs: 110, spatial: true, maxDistance: 1050 },
  glass_shatter: { bus: 'sfx', volume: 0.58, pitchJitter: 0.06, cooldownMs: 70, spatial: true, maxDistance: 1500 },
  molotov_burn_ignite: { bus: 'sfx', volume: 0.52, pitchJitter: 0.04, cooldownMs: 120, spatial: true, maxDistance: 1600 },
  explosion_grenade: { bus: 'sfx', volume: 0.82, pitchJitter: 0.04, cooldownMs: 75, spatial: true, maxDistance: 2300 },
  explosion_rpg: { bus: 'sfx', volume: 0.78, pitchJitter: 0.04, cooldownMs: 75, spatial: true, maxDistance: 2500 },
  explosion_heavy: { bus: 'sfx', volume: 0.80, pitchJitter: 0.04, cooldownMs: 70, spatial: true, maxDistance: 2500 },
  explosion_toxic: { bus: 'sfx', volume: 0.72, pitchJitter: 0.04, cooldownMs: 75, spatial: true, maxDistance: 2300 },
  mortar_ship_fire: { bus: 'sfx', volume: 0.56, pitchJitter: 0.05, cooldownMs: 90, spatial: false, allowInAnyState: false },
  ui_mortar_lock: { bus: 'ui', volume: 0.45, pitchJitter: 0.02, cooldownMs: 120, spatial: false, allowInAnyState: false },

  // --- Trafienia, Pancerz i Rykoszety ---
  hit_flesh: { bus: 'sfx', volume: 0.48, pitchJitter: 0.05, cooldownMs: 55, spatial: true, maxDistance: 1200 },
  hit_headshot: { bus: 'sfx', volume: 0.64, pitchJitter: 0.03, cooldownMs: 60, spatial: true, maxDistance: 1350 },
  hit_armor: { bus: 'sfx', volume: 0.48, pitchJitter: 0.04, cooldownMs: 55, spatial: true, maxDistance: 1200 },
  hit_helmet_break: { bus: 'sfx', volume: 0.64, pitchJitter: 0.04, cooldownMs: 70, spatial: true, maxDistance: 1450 },
  hit_shield: { bus: 'sfx', volume: 0.42, pitchJitter: 0.05, cooldownMs: 70, spatial: true, maxDistance: 1100 },
  hit_ricochet: { bus: 'sfx', volume: 0.20, pitchJitter: 0.06, cooldownMs: 70, spatial: true, maxDistance: 1000 },

  // --- Klasy i Ruch Gracza ---
  jetpack_loop: { bus: 'sfx', volume: 0.16, pitchJitter: 0.0, cooldownMs: 0, spatial: true, maxDistance: 1050, loop: true },
  rocket_boots_dash: { bus: 'sfx', volume: 0.48, pitchJitter: 0.04, cooldownMs: 90, spatial: true, maxDistance: 1350 },
  enforcer_piston_jump: { bus: 'sfx', volume: 0.56, pitchJitter: 0.03, cooldownMs: 120, spatial: true, maxDistance: 1550 },
  enforcer_ground_slam: { bus: 'sfx', volume: 0.72, pitchJitter: 0.04, cooldownMs: 120, spatial: true, maxDistance: 1850 },
  player_jump: { bus: 'sfx', volume: 0.18, pitchJitter: 0.04, cooldownMs: 110, spatial: true, maxDistance: 750 },
  player_land: { bus: 'sfx', volume: 0.28, pitchJitter: 0.05, cooldownMs: 120, spatial: true, maxDistance: 850 },
  player_death: { bus: 'sfx', volume: 0.28, pitchJitter: 0.04, cooldownMs: 90, spatial: true, maxDistance: 1200 },
  gore_gib: { bus: 'sfx', volume: 0.50, pitchJitter: 0.05, cooldownMs: 75, spatial: true, maxDistance: 1300 },
  pickup_weapon: { bus: 'sfx', volume: 0.46, pitchJitter: 0.03, cooldownMs: 120, spatial: true, maxDistance: 950 },
  pickup_ammo: { bus: 'sfx', volume: 0.46, pitchJitter: 0.03, cooldownMs: 120, spatial: true, maxDistance: 950 },
  pickup_health: { bus: 'sfx', volume: 0.44, pitchJitter: 0.02, cooldownMs: 120, spatial: true, maxDistance: 950 },
  pickup_armor: { bus: 'sfx', volume: 0.48, pitchJitter: 0.03, cooldownMs: 120, spatial: true, maxDistance: 950 },

  // --- Arena 2 i UI ---
  acid_siren: { bus: 'sfx', volume: 0.55, pitchJitter: 0.0, cooldownMs: 1200, spatial: false, allowInAnyState: false },

  // --- Arena 4: Dzialo P-01 Odlamek (Twin HE-Flak) ---
  turret_p01_flak_fire: { bus: 'sfx', volume: 0.72, pitchJitter: 0.02, cooldownMs: 55, spatial: true, maxDistance: 3200 },
  turret_p01_flak_airburst: { bus: 'sfx', volume: 0.66, pitchJitter: 0.03, cooldownMs: 115, spatial: true, maxDistance: 3200 },
  turret_p01_flak_hit: { bus: 'sfx', volume: 0.60, pitchJitter: 0.04, cooldownMs: 105, spatial: true, maxDistance: 3000 },

  // --- Arena 4: Dzialo P-02 Kopalnia (120mm Siege Mortar) ---
  turret_p02_mortar_fire: { bus: 'sfx', volume: 0.98, pitchJitter: 0.03, cooldownMs: 120, spatial: true, maxDistance: 3600 },
  turret_p02_mortar_whistle: { bus: 'sfx', volume: 0.62, pitchJitter: 0.04, cooldownMs: 380, spatial: true, maxDistance: 3400 },
  turret_p02_mortar_blast: { bus: 'sfx', volume: 1.0, pitchJitter: 0.04, cooldownMs: 100, spatial: true, maxDistance: 4200 },
  turret_p02_mortar_sub: { bus: 'sfx', volume: 0.86, pitchJitter: 0.04, cooldownMs: 55, spatial: true, maxDistance: 3400 },

  // --- Arena 4: Dzialo P-03 Bastion (Plasma Beam Reactor) ---
  turret_p03_coil_step: { bus: 'sfx', volume: 0.90, pitchJitter: 0.0, cooldownMs: 120, spatial: true, maxDistance: 3600 },
  turret_p03_surge: { bus: 'sfx', volume: 0.95, pitchJitter: 0.0, cooldownMs: 200, spatial: true, maxDistance: 3800 },
  turret_p03_ignite: { bus: 'sfx', volume: 1.0, pitchJitter: 0.02, cooldownMs: 300, spatial: true, maxDistance: 4400 },
  turret_p03_beam_loop: { bus: 'sfx', volume: 0.78, pitchJitter: 0.0, cooldownMs: 0, spatial: true, maxDistance: 4400, loop: true },
  turret_p03_bore_loop: { bus: 'sfx', volume: 0.72, pitchJitter: 0.0, cooldownMs: 0, spatial: true, maxDistance: 4200, loop: true },
  turret_p03_shutdown: { bus: 'sfx', volume: 0.85, pitchJitter: 0.02, cooldownMs: 200, spatial: true, maxDistance: 3800 },
  ui_click: { bus: 'ui', volume: 0.40, pitchJitter: 0.02, cooldownMs: 25, spatial: false, allowInAnyState: true },
  ui_hover: { bus: 'ui', volume: 0.22, pitchJitter: 0.02, cooldownMs: 25, spatial: false, allowInAnyState: true },
  ui_pause: { bus: 'ui', volume: 0.45, pitchJitter: 0.0, cooldownMs: 50, spatial: false, allowInAnyState: true },
  ui_resume: { bus: 'ui', volume: 0.45, pitchJitter: 0.0, cooldownMs: 50, spatial: false, allowInAnyState: true },
  ui_callout_multikill: { bus: 'ui', volume: 0.34, pitchJitter: 0.02, cooldownMs: 120, spatial: false, allowInAnyState: false },
  ui_callout_oneshot: { bus: 'ui', volume: 0.36, pitchJitter: 0.01, cooldownMs: 120, spatial: false, allowInAnyState: false },
  ui_callout_revenge: { bus: 'ui', volume: 0.34, pitchJitter: 0.02, cooldownMs: 150, spatial: false, allowInAnyState: false },
  ui_callout_headshot: { bus: 'ui', volume: 0.34, pitchJitter: 0.02, cooldownMs: 120, spatial: false, allowInAnyState: false },
  ui_test_tone: { bus: 'sfx', volume: 0.48, pitchJitter: 0.0, cooldownMs: 80, spatial: false, allowInAnyState: true },
  ui_countdown_tick: { bus: 'ui', volume: 0.48, pitchJitter: 0.0, cooldownMs: 80, spatial: false, allowInAnyState: true },
  ui_countdown_go: { bus: 'ui', volume: 0.56, pitchJitter: 0.0, cooldownMs: 120, spatial: false, allowInAnyState: true },
  ui_match_victory: { bus: 'ui', volume: 0.50, pitchJitter: 0.0, cooldownMs: 500, spatial: false, allowInAnyState: true },
  ui_match_defeat: { bus: 'ui', volume: 0.48, pitchJitter: 0.0, cooldownMs: 500, spatial: false, allowInAnyState: true },

  // --- Muzyka Menu / Lobby oraz Aren ---
  menu_music: { bus: 'music', volume: 0.85, pitchJitter: 0.0, cooldownMs: 0, spatial: false, allowInAnyState: true, loop: true },
  arena1_music: { bus: 'music', volume: 0.52, pitchJitter: 0.0, cooldownMs: 0, spatial: false, allowInAnyState: true, loop: false },
  arena1_music_2: { bus: 'music', volume: 0.52, pitchJitter: 0.0, cooldownMs: 0, spatial: false, allowInAnyState: true, loop: false },
  arena2_music: { bus: 'music', volume: 0.52, pitchJitter: 0.0, cooldownMs: 0, spatial: false, allowInAnyState: true, loop: false },
  arena2_music_2: { bus: 'music', volume: 0.52, pitchJitter: 0.0, cooldownMs: 0, spatial: false, allowInAnyState: true, loop: false }
};

/**
 * Współdzielony stan silnika audio (bez prymitywów export let między modułami ES).
 */
export const audioState = {
  ctx: null,
  masterGain: null,
  sfxGain: null,
  uiGain: null,
  musicGain: null,
  compressor: null,
  noiseBuffer: null,
  unlockListenersBound: false,
  hasUserGesture: false,
  silentUnlockDone: false,
  audioSessionConfigured: false,
  initialized: false,

  // Synchronizowane ustawienia użytkownika z uiManager
  masterVolume: 0.80,
  sfxVolume: 0.85,
  musicVolume: 0.55,
  muted: false,
  acidSirenEnabled: true,

  // Aktualny stan ekranu gry ('MENU' wycisza walkę w tle, 'PLAYING' włącza dźwięki rozgrywki)
  gameState: 'MENU',
  inLiveMatch: false,

  // Ochrona przed przesterowaniem i spamem klatek
  activeVoiceCount: 0,
  lastPlayedAt: new Map(),

  // Zewnętrzne pliki audio z assets/audio/manifest.json i nadpisania w locie
  manifestLoaded: false,
  manifestLoading: false,
  manifestBasePath: AUDIO_CONFIG.DEFAULT_BASE_PATH,
  manifestOverrides: new Map(),
  runtimeOverrides: new Map(),
  decodedBuffers: new Map(),
  loadingUrls: new Map(),
  failedUrls: new Set(),

  // Aktywne głosy ciągłe (np. jetpack, minigun, ogólne pętle SFX, muzyka menu) i wykrywanie krawędzi stanów postaci
  jetpackVoices: new Map(),
  minigunVoices: new Map(),
  activeLoops: new Set(),
  fadingLoops: new Set(),
  musicVoice: null,
  entityTrackers: new WeakMap()
};
