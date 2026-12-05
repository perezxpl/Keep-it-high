// =========================================================================
// ZOMBIE/STATE.JS - STAN, KONFIGURACJA I INSTANCJE TRYBU ZOMBIE
// Odpowiada za rejestr aktywnych zombie, leżących ciał do reanimacji oraz infekcję.
// =========================================================================

import { DEFAULT_VISUALS } from '../player/hair.js';
import { CLASSES } from '../classes/index.js';

export const STORAGE_KEY_ZOMBIE_MODE = 'kih_zombie_mode_v2';

export const ZOMBIE_CONFIG = {
  SPEED: 1.05,              // Wyraźnie powolne człapanie z daleka
  AGGRO_SPEED: 3.15,        // 3x szybszy, agresywny zryw ku ofierze (wyraźnie zauważalne przyspieszenie!)
  AGGRO_RANGE_X: 280,       // Zasięg uruchomienia zrywu i wyciągnięcia rąk (mniejszy niż połowa ekranu, żeby gracz widział sam moment reakcji!)
  AGGRO_RANGE_Y: 150,
  MAX_HP: 100,              // Wytrzymałość zombie
  BITE_RANGE: 36,           // Poprzedni ogólny zasięg (pozostawiony dla kompatybilności)
  BITE_TRIGGER_RANGE: 32,   // Dystans rozpoczęcia zamachu
  BITE_HIT_RANGE: 34,       // Dystans trafienia po zakończeniu zamachu (ciało przy ciele)
  BITE_WINDUP: 0.30,        // Krótki, czytelny zamach przed złapaniem (gracz ma czas odskoczyć lub kopnąć)
  GRAB_HOLD_DURATION: 0.45, // Czas fizycznego przytrzymania i wgryzienia
  BITE_DAMAGE: 12,          // Obrażenia od pojedynczego ugryzienia
  BITE_COOLDOWN: 1.5,       // Czas odnowienia po ataku (sekundy)
  INFECTION_CHANCE: 0.30,   // 30% szansy na zakażenie przy UDAJĄCYM SIĘ ugryzieniu (zamiast 100%)
  INFECTION_DURATION: 35,   // Czas trwania infekcji (sekundy)
  INFECTION_DPS: 2.2,       // Utrata życia na sekundę podczas infekcji
  REANIMATE_DELAY: 2.8,     // Czas leżenia ciała przed powstaniem jako zombie (sekundy)
  REVIVE_DELAY: 4.0,        // Czas po powaleniu bez dekapitacji przed ponownym wstaniem (sekundy)
  MAX_ZOMBIES: 8,           // Twardy limit maksymalnie 8 aktywnych zombie na arenie (zamiast 35!)
  MAX_CORPSES: 6,           // Twardy limit maksymalnie 6 ciał na arenie
  CORPSE_LIFESPAN: 8.0,     // Skrócenie czasu zanikania zwłok do 8 sekund
  DECAY_DURATION: 6.0       // Czas rozkładu po dekapitacji (6 sekund)
};

// Tryb ZOMBIE jest odlozony (archiwizacja): mechanika zostaje w repozytorium,
// ale nie da sie jej wlaczyc. Zmien na true tylko przy przywracaniu trybu.
export const ZOMBIE_MODE_ARCHIVED = true;

function getStoredZombieMode() {
  if (ZOMBIE_MODE_ARCHIVED) {
    try { localStorage.removeItem(STORAGE_KEY_ZOMBIE_MODE); } catch (_) {}
    return false;
  }
  try {
    if (typeof window !== 'undefined' && window.location && window.location.search) {
      const params = new URLSearchParams(window.location.search);
      const qz = params.get('zombie');
      if (qz === '1' || qz === 'true' || qz === 'on') return true;
      if (qz === '0' || qz === 'false' || qz === 'off') return false;
    }
  } catch (_) {}
  try {
    const val = localStorage.getItem(STORAGE_KEY_ZOMBIE_MODE);
    return val === 'true' || val === 'on';
  } catch (_) {
    return false;
  }
}

export const zombieState = {
  enabled: getStoredZombieMode(),
  zombies: [],
  corpses: [],
  stats: {
    totalSpawned: 0,
    killed: 0,
    decapitations: 0
  }
};

/**
 * Zwraca czy plaga zombie jest aktualnie włączona
 */
export function isZombieModeActive() {
  return !ZOMBIE_MODE_ARCHIVED && !!zombieState.enabled;
}

/**
 * Przełącza stan aktywności trybu zombie i zapisuje w localStorage oraz synchronizuje z uiManager
 */
export function setZombieModeActive(active, options = {}) {
  const isRemote = !!(options && options.isRemote);
  const boolVal = ZOMBIE_MODE_ARCHIVED ? false : !!active;
  const changed = (zombieState.enabled !== boolVal);
  zombieState.enabled = boolVal;
  try {
    localStorage.setItem(STORAGE_KEY_ZOMBIE_MODE, boolVal ? 'true' : 'false');
  } catch (_) {}
  if (typeof window !== 'undefined' && window.uiManager && window.uiManager.settings) {
    window.uiManager.settings.zombieMode = boolVal ? 'on' : 'off';
  }
  if (!zombieState.enabled) {
    resetZombieState();
  }
  if (changed && !isRemote && typeof window !== 'undefined' && typeof window.broadcastNetworkPacket === 'function') {
    try {
      window.broadcastNetworkPacket({
        type: 'zombie_toggle',
        zombieMode: zombieState.enabled
      });
    } catch (_) {}
  }
}

/**
 * Czyści aktywne jednostki i zwłoki
 */
export function resetZombieState() {
  zombieState.zombies.length = 0;
  zombieState.corpses.length = 0;
}

const FALLBACK_OPERATOR_PRESETS = [
  {
    name: 'POLEGŁY SZTURMOWIEC',
    classKey: 'STRIKER',
    visuals: {
      torsoStyle: 'short_sleeve',
      torsoColor: '#18181b',
      pantsStyle: 'cargo_long',
      pantsColor: '#27272a',
      shoesStyle: 'combat_boots',
      hairStyle: 'buzzcut',
      headgearStyle: 'cap_forward',
      headgearColor: '#18181b',
      hasVest: true,
      vestColor: '#18181b'
    }
  },
  {
    name: 'POLEGŁY ZWIADOWCA',
    classKey: 'RAPTOR',
    visuals: {
      torsoStyle: 'long_sleeve',
      torsoColor: '#283618',
      pantsStyle: 'cargo_long',
      pantsColor: '#1b2a1a',
      shoesStyle: 'combat_boots',
      hairStyle: 'military_fade',
      headgearStyle: 'beret',
      headgearColor: '#283618',
      hasHelmet: true,
      helmetColor: '#283618'
    }
  },
  {
    name: 'POLEGŁY ENFORCER',
    classKey: 'ENFORCER',
    visuals: {
      torsoStyle: 'sleeveless',
      torsoColor: '#18181b',
      pantsStyle: 'cargo_long',
      pantsColor: '#18181b',
      shoesStyle: 'combat_boots',
      hairStyle: 'buzzcut',
      headgearStyle: 'marcus_bandana',
      headgearColor: '#18181b',
      hasVest: true,
      vestColor: '#27272a'
    }
  }
];

/**
 * Przekształca bazowy zestaw wizualny poległego operatora w lekko podgniłą, zakrwawioną wersję nieumarłego:
 * - zachowuje w 100% oryginalny mundur, kamuflaż, fason spodni, buty, kamizelkę, hełm, fryzurę i zarost
 * - nadaje skórze ziemisto-oliwkowy, blady odcień martwicy ("lekko podgnita")
 * - dodaje żółte martwe oczy, zbroczone krwią usta i dłonie oraz plamy krwi na mundurze ("zakrwawiona")
 */
export function createUndeadVisuals(baseVisuals = {}) {
  const v = {
    ...DEFAULT_VISUALS,
    ...baseVisuals
  };

  return {
    ...v,
    // Martwicza, blada trupia skora (jasny, widoczny kontrast na ciemnych tlach)
    skinLight: '#d8ead2',
    skinMid:   '#b6ceb0',
    skinBack:  '#8ea888',
    skinDark:  '#556b52',

    // Zdjecie rekawic i poszarpane krotkie rekawy odslaniajace blade przedramiona
    hasTacticalGloves: false,
    torsoStyle: 'short_sleeve',
    sleeveLengthMult: 0.72,

    // Cechy fizjonomiczne nieumarłego
    isZombieVisuals: true,
    eyeColor: '#facc15',
    eyeGlow: '#fef08a',
    bloodSplatter: true,

    // Zachowane oryginalne barwy munduru i kamuflażu poległego operatora
    jerseyFront0: v.jerseyFront0,
    jerseyFront1: v.jerseyFront1,
    jerseyFront2: v.jerseyFront2,
    jerseyFront3: v.jerseyFront3,
    jerseyBack0: v.jerseyBack0,
    jerseyBack1: v.jerseyBack1,
    jerseyBack2: v.jerseyBack2,
    jerseyStripe: v.jerseyStripe,

    shortsColor0: v.shortsColor0,
    shortsColor1: v.shortsColor1,
    shortsColor2: v.shortsColor2,

    armColorFront: v.armColorFront,
    armColorBack: v.armColorBack,
    legThighFront: v.legThighFront,
    legShinFront: v.legShinFront,
    legThighBack: v.legThighBack,
    legShinBack: v.legShinBack,

    bootColor: v.bootColor,
    bootBack: v.bootBack,
    bootAccent: v.bootAccent,

    hairStyle: v.hairStyle,
    hairColor: v.hairColor,
    beardStyle: v.beardStyle,
    beardColor: v.beardColor,
    headgearStyle: v.headgearStyle,
    headgearColor: v.headgearColor,
    maskStyle: v.maskStyle,
    maskColor: v.maskColor,
    torsoColor: v.torsoColor,
    pantsStyle: v.pantsStyle,
    pantsColor: v.pantsColor,
    shoesStyle: v.shoesStyle,
    shoesColor: v.shoesColor,

    hasVest: v.hasVest,
    vestColor: v.vestColor,
    vestStyle: v.vestStyle,
    hasHelmet: v.hasHelmet,
    helmetColor: v.helmetColor,
    helmetStyle: v.helmetStyle
  };
}

/**
 * Tworzy nową instancję wrogiego zombie NPC zachowującego model i tożsamość poległego operatora
 */
export function createZombieInstance(x, y, facing = 1, options = {}) {
  const instanceId = options.id || `zombie_${Date.now()}_${Math.floor(Math.random() * 10000)}`;

  let baseVisuals = options.charVisuals;
  let zClass = options.charClass;
  let origName = options.originalName;

  if (!baseVisuals) {
    const preset = FALLBACK_OPERATOR_PRESETS[Math.floor(Math.random() * FALLBACK_OPERATOR_PRESETS.length)];
    baseVisuals = {
      ...DEFAULT_VISUALS,
      ...(CLASSES[preset.classKey]?.visuals || {}),
      ...preset.visuals
    };
    zClass = CLASSES[preset.classKey] || CLASSES.STRIKER;
    origName = preset.name;
  }

  const undeadVisuals = options.customVisuals || createUndeadVisuals(baseVisuals);
  const zThighLen = 25;
  const zShinLen = 24;
  const zUpperArmLen = 14;
  const zForearmLen = 13;
  const zBody = {
    w: 24,
    h: 70,
    thighLen: zThighLen,
    shinLen: zShinLen,
    upperArmLen: zUpperArmLen,
    forearmLen: zForearmLen
  };

  const f = facing || 1;

  return {
    id: instanceId,
    name: origName ? `ZOMBIE [${origName}]` : 'ZOMBIE',
    originalName: origName || 'POLEGŁY OPERATOR',
    isZombie: true,
    isBot: true,
    active: true,          // Flaga aktywnosci dla silnika kolizji i balistyki
    team: 'ZOMBIE',        // Frakcja Zombie wroga dla wszystkich innych druzyn
    spawnProtectionTimer: 0, // Zombie nigdy nie posiada oslony odrodzenia

    x: options.rawCoords ? x : (x - (zBody.w || 24) * 0.5),
    y: options.rawCoords ? y : (y - 70),
    w: 24,
    h: 70,
    pelvisY: -11.8,
    isCrouching: false,
    crouching: false,
    crouchTimer: 0,
    crouchBlend: 0,
    crouchFactor: 0,
    crouchToggled: false,
    crouchHoldTimer: 0,
    sliding: false,
    slideTimer: 0,
    rollTimer: 0,
    isProne: false,
    staggerTimer: 0,
    gaitMode: 'IDLE',
    keys: { left: false, right: false, up: false, down: false },
    vx: 0,
    vy: 0,
    knockbackVx: 0,
    knockbackVy: 0,
    hitStunTimer: 0,
    onGround: true,
    facing: f,
    yaw: (f < 0 ? Math.PI : 0),

    hp: ZOMBIE_CONFIG.MAX_HP,
    maxHp: ZOMBIE_CONFIG.MAX_HP,

    isDead: false,
    hasHead: true,
    decapitated: false,
    severedHead: null,
    neckFountainTimer: 0,
    bleedTimer: 0,

    isAcidDying: false,
    acidDeath: { active: false, timer: 0, dissolved: false },

    // Pancerz i wyposazenie
    hasVest: !!baseVisuals.hasVest,
    vestHp: 0,
    hasHelmet: !!baseVisuals.hasHelmet,
    currentWeapon: null,
    isWeaponHolstered: true,

    // Klasa i anatomia konczyn (zawsze kompletne nogi o pelnych wymiarach)
    currentClass: zClass || CLASSES.STRIKER,
    charClass: zClass || CLASSES.STRIKER,
    body: zBody,
    charBody: zBody,
    thighLen: zThighLen,
    shinLen: zShinLen,
    upperArmLen: zUpperArmLen,
    forearmLen: zForearmLen,
    pose: { initialized: false },

    // Cykl zycia i animacja
    riseTimer: options.skipRise ? 0 : 1.4, // Czas wstawania z ziemi
    reviveTimer: 0,                        // Czas do powstania po powaleniu
    downedHp: 60,                          // Wytrzymalosc powalonego ciala przed rozszarpaniem
    maxDownedHp: 60,
    jumpCooldown: 0,                       // Ochrona przed spamem skokow
    decayTimer: 0,                         // Czas rozkladu po permanentnej dekapitacji
    attackCooldown: 0.6,
    attackAnim: 0,
    lastBiteHit: false,
    grabTargetId: null,
    _grabTarget: null,
    biteWindupTimer: 0,                    // Czas zamachu przed ugryzieniem
    walkAnim: Math.random() * 10,
    stridePhase: 0,
    twitchTimer: 0,
    isReaching: false,                     // Flaga agresji i wyciagania rak ku ofierze
    reachBlend: 0,                         // Wspolczynnik wyciagniecia rak i zrywu (0..1)
    reachAngle: 0,                         // Kat wycelowania rak ku klatce piersiowej ofiary
    isCrawling: false,                     // Tryb czolgania sie po odstrzeleniu nogi
    crawlPhase: 0,                         // Faza animacji podciagania sie na rekach
    legHp: 40,                             // Wytrzymalosc konczyn dolnych (odstrzelenie przy <= 0)
    maxLegHp: 40,

    // Cechy wizualne
    charVisuals: baseVisuals,
    customVisuals: undeadVisuals,
    visuals: undeadVisuals,
    _cachedVisuals: undeadVisuals,
    _visualsDirty: false,

    // Konczyny (zawsze kompletne nogi, brak chodzenia w powietrzu na kikutach)
    dismembered: {
      armFront: false,
      armBack: false,
      legFront: false,
      legBack: false
    }
  };
}

/**
 * Rejestruje leżące ciało do późniejszej reanimacji
 */
export function registerCorpseForReanimation(char, surfaceY) {
  if (!isZombieModeActive()) return;
  if (!char) return;

  // Ciała pozbawione głowy (decapitated) oraz zmiażdżone (squashed/crushed/gibbed) NIGDY nie wstają jako zombie
  if (char.isSquashed || char.isCrushed || char.isGibbed || char.decapitated || !char.hasHead || (char.acidDeath && char.acidDeath.dissolved)) {
    return;
  }

  // Zabezpieczenie przed przekroczeniem limitu zombie na arenie
  if (zombieState.zombies.length + zombieState.corpses.length >= ZOMBIE_CONFIG.MAX_ZOMBIES) {
    return;
  }

  // Twarde ograniczenie limitu ciał (maksymalnie 6 ciał)
  while (zombieState.corpses.length >= ZOMBIE_CONFIG.MAX_CORPSES) {
    zombieState.corpses.shift();
  }

  const corpseX = char.ragdoll?.pelvis?.x ?? (char.x + (char.w || 24) * 0.5);
  const floorY = (typeof surfaceY === 'number' && surfaceY < 1500 && surfaceY !== Infinity)
    ? surfaceY
    : (char.y + (char.h || 70));

  const rawVisuals = {
    ...DEFAULT_VISUALS,
    ...(char.currentClass?.visuals || {}),
    ...(char._cachedVisuals || {}),
    ...(char.customVisuals || {}),
    ...(char.visuals || {})
  };

  const undeadVisuals = createUndeadVisuals(rawVisuals);
  const charClass = char.currentClass || CLASSES.STRIKER || null;
  const charBody = {
    w: 24,
    h: 70,
    thighLen: 25,
    shinLen: 24,
    upperArmLen: 14,
    forearmLen: 13
  };

  const facing = char.facing || 1;

  zombieState.corpses.push({
    id: `corpse_${Date.now()}_${Math.floor(Math.random() * 1000)}`,
    isCorpse: true,
    isZombie: true,
    isBot: true,
    active: true,
    team: 'ZOMBIE',
    spawnProtectionTimer: 0,
    isDead: true,
    hasHead: true,
    decapitated: false,
    centerX: corpseX,
    feetY: floorY,
    x: corpseX - 12,
    y: floorY - 70,
    w: 24,
    h: 70,
    thighLen: 25,
    shinLen: 24,
    upperArmLen: 14,
    forearmLen: 13,
    pelvisY: -11.8,
    isCrouching: false,
    crouching: false,
    crouchTimer: 0,
    crouchBlend: 0,
    crouchFactor: 0,
    crouchToggled: false,
    crouchHoldTimer: 0,
    sliding: false,
    slideTimer: 0,
    rollTimer: 0,
    isProne: false,
    staggerTimer: 0,
    gaitMode: 'IDLE',
    keys: { left: false, right: false, up: false, down: false },
    pose: { initialized: false },
    vx: 0,
    vy: 0,
    hp: 0,
    maxHp: ZOMBIE_CONFIG.MAX_HP,
    downedHp: 60,
    maxDownedHp: 60,
    jumpCooldown: 0,
    corpseX: corpseX,
    corpseY: floorY,
    facing: facing,
    yaw: (facing < 0 ? Math.PI : 0),
    groundY: floorY,
    timer: Math.min(ZOMBIE_CONFIG.REANIMATE_DELAY, ZOMBIE_CONFIG.CORPSE_LIFESPAN || 8.0),
    lifespan: ZOMBIE_CONFIG.CORPSE_LIFESPAN || 8.0,
    twitch: 0,
    walkAnim: 0,
    stridePhase: 0,
    lastBiteHit: false,
    grabTargetId: null,
    _grabTarget: null,
    isReaching: false,
    reachBlend: 0,
    isCrawling: false,
    crawlPhase: 0,
    legHp: 40,
    maxLegHp: 40,
    originalName: char.name || (char.isBot ? 'BOT' : 'OPERATOR'),

    // Pełna tożsamość i model poległego
    charVisuals: rawVisuals,
    customVisuals: undeadVisuals,
    visuals: undeadVisuals,
    _cachedVisuals: undeadVisuals,
    _visualsDirty: false,
    charClass: charClass,
    currentClass: charClass,
    body: charBody,
    charBody: charBody,
    dismembered: {
      armFront: false,
      armBack: false,
      legFront: false,
      legBack: false
    },
    currentWeapon: null,
    isWeaponHolstered: true
  });
}
