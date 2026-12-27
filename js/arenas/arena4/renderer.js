// =========================================================================
// ARENAS/ARENA4/RENDERER.JS - RENDERER TLA WEBP I MGIELEK WODOSPADU (60 FPS)
// ZERO shadowBlur, ZERO clip(), ZERO alokacji w draw(), ZERO gradientow per-frame.
// =========================================================================

import { ARENA_4_WORLD_W, ARENA_4_WORLD_H } from './layout.js';
import { arena4State } from './state.js';
import { getCanvasLogicalWidth, getCanvasLogicalHeight } from '../../camera.js';

const BG_IMAGE_URL = 'assets/arena4_canyon_ctf.webp';

let _bgImg = null;
let _bgLoadInit = false;
let _bgMobileCanvas = null;

function isImgReady(img) {
  return !!(img && img.complete && img.naturalWidth > 0 && img.naturalHeight > 0);
}

function isMobileViewport() {
  if (typeof window === 'undefined') return false;
  const minDim = Math.min(window.innerWidth || 1920, window.innerHeight || 1080);
  return (
    ('ontouchstart' in window) ||
    (typeof navigator !== 'undefined' && navigator.maxTouchPoints > 0) ||
    minDim <= 768
  );
}

function bakeMobileBackdrop() {
  if (!isImgReady(_bgImg) || typeof document === 'undefined') return null;
  if (_bgMobileCanvas) return _bgMobileCanvas;
  const maxW = 1400;
  const iw = _bgImg.naturalWidth;
  const ih = _bgImg.naturalHeight;
  const scale = Math.min(1, maxW / iw);
  const tw = Math.max(1, Math.round(iw * scale));
  const th = Math.max(1, Math.round(ih * scale));
  const off = document.createElement('canvas');
  off.width = tw;
  off.height = th;
  const octx = off.getContext('2d');
  if (!octx) return null;
  octx.drawImage(_bgImg, 0, 0, iw, ih, 0, 0, tw, th);
  _bgMobileCanvas = off;
  return _bgMobileCanvas;
}

export function preloadArena4Backdrop() {
  if (_bgLoadInit || typeof Image === 'undefined') return;
  _bgLoadInit = true;
  const img = new Image();
  img.onload = () => {
    if (isImgReady(img) && isMobileViewport()) {
      bakeMobileBackdrop();
    }
  };
  img.onerror = () => {};
  img.src = BG_IMAGE_URL;
  _bgImg = img;
}

/**
 * Rysuje malarskie tlo Areny 4 w przestrzeni swiata (skala 1:1 do 4000x1714)
 * wywolywane w renderArenaBackground przed transformacja kamery.
 */
export function drawArena4Background(ctx, camera) {
  if (!ctx) return;
  preloadArena4Backdrop();

  const W = getCanvasLogicalWidth();
  const H = getCanvasLogicalHeight();
  const camX = (camera && typeof camera.x === 'number') ? camera.x : 0;
  const camY = (camera && typeof camera.y === 'number') ? camera.y : 0;
  const zoom = (camera && typeof camera.zoom === 'number' && camera.zoom > 0) ? camera.zoom : 1;

  ctx.save();
  ctx.fillStyle = '#0c1318';
  ctx.fillRect(0, 0, W, H);

  const src = (isMobileViewport() && _bgMobileCanvas) ? _bgMobileCanvas : (isImgReady(_bgImg) ? _bgImg : null);
  if (src) {
    const sw = src.naturalWidth || src.width;
    const sh = src.naturalHeight || src.height;
    const dx = -camX * zoom;
    const dy = -camY * zoom;
    const dw = ARENA_4_WORLD_W * zoom;
    const dh = ARENA_4_WORLD_H * zoom;
    ctx.drawImage(src, 0, 0, sw, sh, dx, dy, dw, dh);
  }
  ctx.restore();
}

/**
 * Rysuje lekkie animowane mgielki wodospadu i subtelne akcenty baz w przestrzeni swiata.
 * ZERO shadowBlur, ZERO clip(), ZERO alokacji.
 */
export function drawArena4Foreground(ctx, camera) {
  if (!ctx) return;
  const camX = (camera && typeof camera.x === 'number') ? camera.x : 0;
  const camY = (camera && typeof camera.y === 'number') ? camera.y : 0;
  const zoom = (camera && typeof camera.zoom === 'number' && camera.zoom > 0) ? camera.zoom : 1;
  const viewW = (camera && typeof camera.viewWidth === 'number') ? camera.viewWidth : (getCanvasLogicalWidth() / zoom);
  const viewH = (camera && typeof camera.viewHeight === 'number') ? camera.viewHeight : (getCanvasLogicalHeight() / zoom);

  const minX = camX - 120;
  const maxX = camX + viewW + 120;
  const minY = camY - 120;
  const maxY = camY + viewH + 120;

  ctx.save();
  const t = arena4State.animTime;
  const pool = arena4State.mistPool;

  // 1. Lekkie, polprzezroczyste obloczki mgly znad wodospadu i przepasci
  ctx.fillStyle = '#d8e8ee';
  for (let i = 0; i < pool.length; i++) {
    const p = pool[i];
    if (p.x + p.radius < minX || p.x - p.radius > maxX || p.y + p.radius < minY || p.y - p.radius > maxY) {
      continue;
    }
    const pulse = 0.78 + 0.22 * Math.sin(t * 1.4 + p.phase);
    ctx.globalAlpha = p.alpha * pulse;
    ctx.beginPath();
    ctx.arc(p.x, p.y, p.radius, 0, Math.PI * 2);
    ctx.fill();
  }

  // 2. Subtelny puls swiatel ostrzegawczych przy wejsciach do dolnych tuneli (cyjan / bursztyn)
  const beaconPulse = 0.16 + 0.10 * Math.sin(t * 3.0);
  if (900 >= minX && 820 <= maxX && 1450 >= minY && 1380 <= maxY) {
    ctx.globalAlpha = beaconPulse;
    ctx.fillStyle = '#38bdf8';
    ctx.beginPath();
    ctx.arc(870, 1425, 22, 0, Math.PI * 2);
    ctx.fill();
  }
  if (3180 >= minX && 3100 <= maxX && 1450 >= minY && 1380 <= maxY) {
    ctx.globalAlpha = beaconPulse;
    ctx.fillStyle = '#f59e0b';
    ctx.beginPath();
    ctx.arc(3130, 1425, 22, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.restore();
}
