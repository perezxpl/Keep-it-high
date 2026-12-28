// =============================================================================
// WEAPONS/FLAMETHROWER/SURFACERENDERER.JS - Render ognia powierzchniowego i kropel
// =============================================================================

import { ARENA_PLATFORMS, getPlatformSurfaceY } from '../../obstacles.js';
import { getActiveArena } from '../../arenas/index.js';
import { getRiverbankGroundY } from '../../arenas/arena3/state.js';
import {
  drawSurfaceFireOrganic,
  drawFireVisualPools,
  isWalkableFireNormal
} from '../../hazards/fireVisuals.js';
import {
  activeSurfaceFires,
  activeFuelGlobs
} from './state.js';

let _charFireGlowCanvas = null;

export function getCharFireGlowSprite() {
  if (_charFireGlowCanvas) return _charFireGlowCanvas;
  if (typeof document === 'undefined') return null;
  const c = document.createElement('canvas');
  c.width = 64;
  c.height = 64;
  const gctx = c.getContext('2d');
  if (!gctx) return null;
  const grad = gctx.createRadialGradient(32, 32, 2, 32, 32, 31);
  grad.addColorStop(0.0, 'rgba(255, 250, 220, 0.85)');
  grad.addColorStop(0.28, 'rgba(249, 115, 22, 0.60)');
  grad.addColorStop(0.62, 'rgba(220, 38, 38, 0.22)');
  grad.addColorStop(1.0, 'rgba(127, 29, 29, 0.0)');
  gctx.fillStyle = grad;
  gctx.fillRect(0, 0, 64, 64);
  _charFireGlowCanvas = c;
  return _charFireGlowCanvas;
}

export function drawFuelGlobs(ctx, camera) {
  if (!ctx || activeFuelGlobs.length === 0) return;
  let minX = -10000;
  let maxX = 10000;
  let minY = -10000;
  let maxY = 10000;
  if (camera && typeof camera.x === 'number' && typeof camera.y === 'number') {
    const zoom = (camera.zoom && camera.zoom > 0) ? camera.zoom : 1;
    const viewW = camera.viewWidth || (1920 / zoom);
    const viewH = camera.viewHeight || (1080 / zoom);
    const margin = 80;
    minX = camera.x - margin;
    maxX = camera.x + viewW + margin;
    minY = camera.y - margin;
    maxY = camera.y + viewH + margin;
  }
  for (let i = 0; i < activeFuelGlobs.length; i++) {
    const g = activeFuelGlobs[i];
    if (g.dead) continue;
    if (g.x < minX || g.x > maxX || g.y < minY || g.y > maxY) continue;
    g.draw(ctx);
  }
}

const _singleFireScratch = [null];

export function renderFireCluster(ctx, cluster) {
  if (!ctx || !cluster || !Array.isArray(cluster.fires) || cluster.fires.length === 0) return;
  const first = cluster.fires[0];
  if (!first || !isWalkableFireNormal(first.nx, first.ny)) return;
  const curArena = typeof getActiveArena === 'function' ? getActiveArena() : null;
  drawSurfaceFireOrganic(
    ctx,
    null,
    cluster.fires,
    ARENA_PLATFORMS,
    curArena,
    getPlatformSurfaceY,
    getRiverbankGroundY
  );
}

/**
 * Renderowanie rozlanego ognia na powierzchniach (organiczne 3-warstwowe plomienie,
 * ciepla poswiata 'lighter', dym, iskry, krople grawitacyjne i spalenizna).
 * Zero alokacji, zero shadowBlur, zero gradientow, zero ctx.filter.
 */
export function drawSurfaceFires(ctx, camera) {
  if (!ctx) return;

  drawFuelGlobs(ctx, camera);

  const curArena = typeof getActiveArena === 'function' ? getActiveArena() : null;
  if (activeSurfaceFires.length === 0) {
    drawFireVisualPools(ctx, camera);
    return;
  }

  drawSurfaceFireOrganic(
    ctx,
    camera,
    activeSurfaceFires,
    ARENA_PLATFORMS,
    curArena,
    getPlatformSurfaceY,
    getRiverbankGroundY
  );
}

export function drawSingleSurfaceFire(ctx, fire) {
  if (!ctx || !fire || fire.dead) return;
  _singleFireScratch[0] = fire;
  const curArena = typeof getActiveArena === 'function' ? getActiveArena() : null;
  drawSurfaceFireOrganic(
    ctx,
    null,
    _singleFireScratch,
    ARENA_PLATFORMS,
    curArena,
    getPlatformSurfaceY,
    getRiverbankGroundY
  );
  _singleFireScratch[0] = null;
}
