// =========================================================================
// PROJECTILES.JS - CIENKA FASADA I ORKIESTRATOR POCISKOW / EKSPLOZJI
// Podmoduly w js/projectiles/: state.js, effects.js, explosion.js, grenade.js, tomahawk.js
// =========================================================================

import {
  updateExplosionParticles,
  drawDustClouds,
  drawConcreteDebris,
  drawShrapnelStreaks,
  drawRicochetSparks,
  drawPowderSmoke,
  drawExplosionSmokeBackground,
  drawExplosionFireAndSparks
} from './particles.js';
import {
  MolotovCocktail,
  spawnMolotovCocktail,
  updateGlassShards,
  drawGlassShards
} from './weapons/molotov.js';
import {
  activeProjectiles,
  rubbleParticles,
  explosionEffects,
  explosionCraters,
  clearRubbleParticles,
  clearExplosionEffects,
  clearExplosionCraters,
  getProjectileViewBounds
} from './projectiles/state.js';
import {
  spawnRubbleDebris,
  updateRubbleParticles,
  drawRubbleParticles,
  spawnExplosionEffect,
  updateExplosionEffects,
  drawExplosionEffects,
  addExplosionCrater,
  drawExplosionCraters,
  spawnGrenadeSmokePuff,
  updateGrenadeSmoke,
  drawGrenadeSmoke
} from './projectiles/effects.js';
import { AeroSuperGrenade, spawnAeroSuperGrenade } from './projectiles/grenade.js';
import {
  ThrownTomahawk,
  spawnThrownTomahawk,
  retrieveThrownTomahawk,
  clearPlayerThrownTomahawks
} from './projectiles/tomahawk.js';
import { detonateGrenadeExplosion, destroyPlatformSegments } from './projectiles/explosion.js';

export {
  MolotovCocktail,
  spawnMolotovCocktail,
  activeProjectiles,
  rubbleParticles,
  explosionEffects,
  explosionCraters,
  clearRubbleParticles,
  clearExplosionEffects,
  clearExplosionCraters,
  AeroSuperGrenade,
  spawnAeroSuperGrenade,
  ThrownTomahawk,
  spawnThrownTomahawk,
  retrieveThrownTomahawk,
  clearPlayerThrownTomahawks,
  detonateGrenadeExplosion,
  destroyPlatformSegments,
  spawnRubbleDebris,
  updateRubbleParticles,
  drawRubbleParticles,
  spawnExplosionEffect,
  updateExplosionEffects,
  drawExplosionEffects,
  addExplosionCrater,
  drawExplosionCraters,
  spawnGrenadeSmokePuff,
  updateGrenadeSmoke,
  drawGrenadeSmoke
};

/**
 * Zbiorcza aktualizacja wszystkich pociskow i efektow
 */
export function updateProjectiles(groundY, platforms, customObs, combatants, ball) {
  if (typeof window !== 'undefined' && Array.isArray(window.activeProjectiles) && window.activeProjectiles !== activeProjectiles) {
    for (const p of window.activeProjectiles) {
      if (!activeProjectiles.includes(p)) activeProjectiles.push(p);
    }
  }
  for (let i = activeProjectiles.length - 1; i >= 0; i--) {
    const p = activeProjectiles[i];
    const isAlive = p.update(groundY, platforms, customObs, combatants, ball);
    if (!isAlive || p.detonated) {
      activeProjectiles.splice(i, 1);
      if (typeof window !== 'undefined' && Array.isArray(window.activeProjectiles)) {
        const idx = window.activeProjectiles.indexOf(p);
        if (idx !== -1) window.activeProjectiles.splice(idx, 1);
      }
    }
  }

  updateExplosionParticles(1 / 60, groundY, platforms);
  updateRubbleParticles(groundY, platforms);
  updateExplosionEffects();
  updateGrenadeSmoke();
  updateGlassShards(groundY, platforms);

  for (let i = explosionCraters.length - 1; i >= 0; i--) {
    const c = explosionCraters[i];
    if (c.life !== undefined) {
      c.life--;
      if (c.life <= 0) {
        explosionCraters.splice(i, 1);
      }
    }
  }
  while (explosionCraters.length > 25) {
    explosionCraters.shift();
  }
  while (activeProjectiles.length > 20) {
    activeProjectiles.shift();
  }
}

/**
 * Zbiorcze renderowanie pociskow i warstw czasteczek we wlasciwej kolejnosci
 */
export function drawProjectiles(ctx) {
  if (typeof window !== 'undefined' && Array.isArray(window.activeProjectiles) && window.activeProjectiles !== activeProjectiles) {
    for (const p of window.activeProjectiles) {
      if (!activeProjectiles.includes(p)) activeProjectiles.push(p);
    }
  }

  // 1. Slady przypalenia po wybuchu na podlozu
  drawExplosionCraters(ctx);

  // 2. Pyl betonowy w tle
  drawDustClouds(ctx);

  // 3. Ciezki gruz zniszczonego terenu
  drawConcreteDebris(ctx);
  drawRubbleParticles(ctx);

  // 4. KROK 1: Dym w tle - zwykly tryb ('source-over')
  drawExplosionSmokeBackground(ctx);
  drawPowderSmoke(ctx);
  drawGrenadeSmoke(ctx);

  // 5. KROK 2: Ogien, blysk i iskry - tryb rozswietlenia ('lighter' - Additive Blending)
  drawExplosionFireAndSparks(ctx);

  // 6. Smugi naddzwiekowego szrapnela i iskry rykoszetu
  drawShrapnelStreaks(ctx);
  drawRicochetSparks(ctx);
  drawGlassShards(ctx);

  // 7. Pociski lecace
  const bounds = getProjectileViewBounds(ctx);
  const viewLeft = bounds.viewLeft;
  const viewRight = bounds.viewRight;
  for (let i = 0; i < activeProjectiles.length; i++) {
    const p = activeProjectiles[i];
    if (p.x + 40 < viewLeft || p.x - 40 > viewRight) continue;
    p.draw(ctx);
  }

  // 8. Blysk, kula ognia i fala uderzeniowa
  drawExplosionEffects(ctx);
}

if (typeof window !== 'undefined') {
  window.AeroSuperGrenade = AeroSuperGrenade;
  window.spawnAeroSuperGrenade = spawnAeroSuperGrenade;
  window.MolotovCocktail = MolotovCocktail;
  window.spawnMolotovCocktail = spawnMolotovCocktail;
  window.activeProjectiles = activeProjectiles;
  window.rubbleParticles = rubbleParticles;
  window.explosionCraters = explosionCraters;
  window.explosionEffects = explosionEffects;
  window.updateProjectiles = updateProjectiles;
  window.drawProjectiles = drawProjectiles;
}
