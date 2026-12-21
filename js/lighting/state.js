// =========================================================================
// LIGHTING/STATE.JS - REJESTR DYNAMICZNYCH ŚWIATEŁ I EFEKTÓW KINOWYCH
// =========================================================================

export const LIGHT_PRESETS = {
  // Rozbłyski luf przy wystrzale (Muzzle Flashes)
  MUZZLE_SMALL: { radius: 65, color: '#ffb347', intensity: 0.85, duration: 0.05 },
  MUZZLE_MEDIUM: { radius: 95, color: '#ff9922', intensity: 0.90, duration: 0.07 },
  MUZZLE_LARGE: { radius: 130, color: '#ffaa33', intensity: 0.90, duration: 0.09 },
  MUZZLE_SNIPER: { radius: 150, color: '#ffe082', intensity: 0.95, duration: 0.10 },
  MUZZLE_SHOTGUN: { radius: 140, color: '#ff8811', intensity: 0.90, duration: 0.09 },
  MUZZLE_ROCKET: { radius: 160, color: '#ff7700', intensity: 0.95, duration: 0.12 },

  // Eksplozje (Explosion Flashes - zoptymalizowane pod 60 FPS bez oślepiającego blura)
  EXPLOSION_GRENADE: { radius: 180, color: '#ffaa33', intensity: 0.85, duration: 0.28 },
  EXPLOSION_RPG: { radius: 210, color: '#ff9922', intensity: 0.88, duration: 0.30 },
  EXPLOSION_MORTAR: { radius: 240, color: '#ff8800', intensity: 0.90, duration: 0.32 },
  EXPLOSION_CRATE: { radius: 160, color: '#ffbb44', intensity: 0.85, duration: 0.25 },

  // Ciągłe / mobilne źródła światła
  JETPACK_ORANGE: { radius: 65, color: '#ff8800', intensity: 0.60, duration: 0.05 },
  JETPACK_BLUE: { radius: 65, color: '#00ccff', intensity: 0.60, duration: 0.05 },
  ROCKET_IN_FLIGHT: { radius: 85, color: '#ff9933', intensity: 0.70, duration: 0.06 },
  FLARE_CARE_PACKAGE: { radius: 120, color: '#ff2222', intensity: 0.75, duration: 0.20 }
};

export const lightingState = {
  enabled: true,
  activeLights: [],
  activeShockwaves: [],
  vignetteAlpha: 0.38,
  // Domyślna jasność otoczenia dla aren (0.0 = pełna czerń, 1.0 = pełne słońce)
  ambientByArena: {
    'ARENA_1': 0.90,            // Gory Alleluja (jasne niebo ponad chmurami)
    'arena-1': 0.90,
    'HALLELUJAH_MOUNTAINS': 0.90,
    'ARENA_2': 0.65,            // Toksyczna Rafineria (klimatyczny półmrok)
    'arena-2': 0.65,
    'ARENA_2_SECTOR_X': 0.65,
    'ARENA_2_PANDORA': 0.65,
    'ARENA_3': 0.60,            // Nocna Dżungla (głęboki nocny półmrok)
    'arena-3': 0.60,
    'ARENA_FOUNDRY': 0.60,
    'ARENA_4': 0.55,            // Platforma Wiertnicza Tyfon (mroczny sztorm morski)
    'arena-4': 0.55,
    'OIL_RIG_TYPHOON': 0.55,
    'TYPHOON': 0.55,
    'ARMORED_TRAIN': 0.70
  }
};

/**
 * Dodaje dynamiczne źródło światła do sceny.
 */
export function addDynamicLight(lightDef) {
  if (!lightingState.enabled || !lightDef) return;

  while (lightingState.activeLights.length >= 20) {
    lightingState.activeLights.shift();
  }

  lightingState.activeLights.push({
    x: lightDef.x || 0,
    y: lightDef.y || 0,
    radius: lightDef.radius || 100,
    color: lightDef.color || '#ffaa33',
    intensity: lightDef.intensity !== undefined ? lightDef.intensity : 1.0,
    duration: lightDef.duration || 0.1,
    maxDuration: lightDef.duration || 0.1,
    life: lightDef.duration || 0.1,
    flicker: !!lightDef.flicker,
    expand: !!lightDef.expand,
    followEntity: lightDef.followEntity || null
  });
}

export const MAX_ACTIVE_SHOCKWAVES = 6;

/**
 * Dodaje rozszerzającą się falę świetlną (Shockwave) dla eksplozji.
 */
export function addShockwave(x, y, maxRadius = 140, duration = 0.28, color = '#ff8a00', intensity = 1.0) {
  if (!lightingState.enabled || !Number.isFinite(x) || !Number.isFinite(y)) return;

  const list = lightingState.activeShockwaves;
  while (list.length >= MAX_ACTIVE_SHOCKWAVES) {
    list.shift();
  }

  const safeDur = Math.max(0.08, duration || 0.28);
  const safeMaxR = Math.max(24, maxRadius || 140);
  const safeIntensity = Math.max(0.15, Math.min(1.5, intensity !== undefined ? intensity : 1.0));

  list.push({
    x,
    y,
    radius: 10,
    maxRadius: safeMaxR,
    life: safeDur,
    maxLife: safeDur,
    maxDuration: safeDur,
    color: color || '#ff8a00',
    intensity: safeIntensity
  });
}

/**
 * Wygodny alias do wyzwalania fali świetlnej z eksplozji (skala przez maxRadius i intensity).
 */
export function spawnLightShockwave(x, y, maxRadius = 160, intensity = 1.0, options = null) {
  const duration = (options && typeof options.duration === 'number') ? options.duration : 0.30;
  const color = (options && typeof options.color === 'string') ? options.color : '#ff8a00';
  addShockwave(x, y, maxRadius, duration, color, intensity);
}

/**
 * Czyści wszystkie aktywne światła i fale (np. przy zmianie areny lub respawnie).
 */
export function clearLightingState() {
  lightingState.activeLights.length = 0;
  lightingState.activeShockwaves.length = 0;
}
