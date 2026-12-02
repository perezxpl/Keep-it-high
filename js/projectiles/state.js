// =========================================================================
// PROJECTILES/STATE.JS - ZYWE TABLICE STANU, SPRITE'Y, RESET I VIEW BOUNDS
// =========================================================================

import { camera } from '../world.js';
import { registerArenaResetCallback } from '../obstacles.js';

const GRENADE_SPRITE_PATH = './assets/weapons/grenade.webp?v=v257_m67_grenade_gameplay_sprite';
let _grenadeSprite = null;

export function getGrenadeSprite() {
  if (_grenadeSprite) return _grenadeSprite;
  if (typeof Image === 'undefined') return null;
  _grenadeSprite = new Image();
  _grenadeSprite.src = GRENADE_SPRITE_PATH;
  return _grenadeSprite;
}

if (typeof window !== 'undefined') {
  getGrenadeSprite();
}

const AXE_SPRITE_PATH = './assets/weapons/axe.webp?v=v256_modular_melee_weapons';
let _axeSprite = null;

export function getAxeSprite() {
  if (_axeSprite) return _axeSprite;
  if (typeof Image === 'undefined') return null;
  _axeSprite = new Image();
  _axeSprite.src = AXE_SPRITE_PATH;
  return _axeSprite;
}

if (typeof window !== 'undefined') {
  getAxeSprite();
}

// Aktywne tablice stanu zdefiniowane raz (zachowanie zywych referencji)
export const activeProjectiles = [];
export const rubbleParticles = [];
export const explosionEffects = [];
export const explosionCraters = [];
export const grenadeSmokeParticles = [];

// Statyczny bufor granic widoku (zero alokacji na klatke)
const _viewBounds = {
  viewLeft: 0,
  viewRight: 1920
};

export function getProjectileViewBounds(ctx, pad = 100) {
  const camZoom = (camera && camera.zoom) ? camera.zoom : 1;
  const camX = (camera && typeof camera.x === 'number') ? camera.x : 0;
  const canvasW = (ctx && ctx.canvas && ctx.canvas.width) ? ctx.canvas.width : 1920;
  _viewBounds.viewLeft = camX - pad;
  _viewBounds.viewRight = camX + (canvasW / camZoom) + pad;
  return _viewBounds;
}

export function clearRubbleParticles() {
  rubbleParticles.length = 0;
}

export function clearExplosionEffects() {
  explosionEffects.length = 0;
}

export function clearExplosionCraters() {
  explosionCraters.length = 0;
}

export function clearGrenadeSmokeParticles() {
  grenadeSmokeParticles.length = 0;
}

if (typeof registerArenaResetCallback === 'function') {
  registerArenaResetCallback(() => {
    clearRubbleParticles();
    clearExplosionEffects();
    clearExplosionCraters();
  });
}
