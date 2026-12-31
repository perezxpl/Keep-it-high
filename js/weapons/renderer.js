// =========================================================================
// WEAPONS/RENDERER.JS - RENDEROWANIE BRONI, LASERA I CELOWNIKA
// Wydzielony moduł z js/weapons.js
// =========================================================================

import { camera, getCanvasLogicalWidth, getCanvasLogicalHeight } from '../camera.js';
import { getWeaponHoldTransform, getMuzzlePosition } from './transform.js';
import { computeCrosshairAimHit } from './muzzleOcclusion.js';
import { drawBullets, drawBarrelSmoke } from './bulletRenderer.js';
import {
  drawPilotFlame,
  drawFlamethrowerStreams,
  drawSurfaceFires,
  drawBurningEffects
} from './flamethrower.js';

export { drawBullets, drawBarrelSmoke, drawPilotFlame, drawFlamethrowerStreams, drawSurfaceFires, drawBurningEffects };

const _sniperLaserHit = { blocked: false, x: 0, y: 0, dist: 0, nx: 0, ny: 0, dangerClose: false, originX: 0, originY: 0 };

/** Rysuje przerywany czerwony promien lasera z lufy do punktu celowania (zatrzymany na kolizjach) */
export function drawSniperLaserSight(ctx, playerObj) {
  if (!ctx || !playerObj || playerObj.isDead || playerObj.orbitalControlActive) return;
  const wep = playerObj.currentWeapon;
  if (!wep || wep.id !== 'SNIPER') return;
  if (playerObj.throwAnim && playerObj.throwAnim.active) return;
  const hWeight = (typeof playerObj.holsterWeight === 'number') ? playerObj.holsterWeight : (playerObj.isHolstered ? 1.0 : 0.0);
  if (hWeight >= 0.5) return;
  if (typeof window !== 'undefined' && window.isTouchDevice && window.player === playerObj) {
    const rs = window.rightStick;
    if (!rs || !rs.active || rs.armedMode === 'GRENADE' || (typeof rs.power === 'number' && rs.power <= 0.05)) return;
  }

  const muzzle = getMuzzlePosition(playerObj, wep);
  const startX = muzzle.muzzleX;
  const startY = muzzle.muzzleY;

  let targetX = (typeof playerObj.aimX === 'number' && !isNaN(playerObj.aimX)) ? playerObj.aimX : (startX + (playerObj.facing || 1) * 350);
  let targetY = (typeof playerObj.aimY === 'number' && !isNaN(playerObj.aimY)) ? playerObj.aimY : startY;

  if (playerObj.isProne && typeof muzzle.barrelAngle === 'number') {
    const laserDist = Math.max(350, Math.sqrt((targetX - startX) ** 2 + (targetY - startY) ** 2));
    targetX = startX + Math.cos(muzzle.barrelAngle) * laserDist;
    targetY = startY + Math.sin(muzzle.barrelAngle) * laserDist;
  }

  computeCrosshairAimHit(playerObj, targetX, targetY, null, _sniperLaserHit);
  targetX = _sniperLaserHit.x;
  targetY = _sniperLaserHit.y;

  ctx.save();
  // Przerywana czerwona wiązka celownika laserowego w stylu Soldat (zero kosztu shadowBlur)
  ctx.setLineDash([5, 5]);
  ctx.lineDashOffset = (performance.now() * -0.03) % 10;

  // Zewnętrzna poświata lasera
  ctx.strokeStyle = 'rgba(239, 68, 68, 0.28)';
  ctx.lineWidth = 2.6;
  ctx.beginPath();
  ctx.moveTo(startX, startY);
  ctx.lineTo(targetX, targetY);
  ctx.stroke();

  // Ostra linia rdzenia lasera
  ctx.strokeStyle = 'rgba(239, 68, 68, 0.85)';
  ctx.lineWidth = 1.2;
  ctx.stroke();

  // Kropka lasera celowniczego w punkcie (aimX, aimY)
  ctx.setLineDash([]);
  ctx.fillStyle = 'rgba(239, 68, 68, 0.35)';
  ctx.beginPath();
  ctx.arc(targetX, targetY, 4.0, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(targetX, targetY, 1.6, 0, Math.PI * 2);
  ctx.fill();

  ctx.restore();
}

// =========================================================================
// PRE-RENDEROWANE MODULARNE SPRITE'Y UZBROJENIA W ROZGRYWCE
// =========================================================================

const WEAPON_PARTS_PATHS = {
  AK47_BODY: './assets/weapons/ak47_body.webp?v=v256_modular_melee_weapons',
  AK47_MAG: './assets/weapons/ak47_mag.webp?v=v256_modular_melee_weapons',
  AK47_BOLT: './assets/weapons/ak47_bolt.webp?v=v256_modular_melee_weapons',
  SHOTGUN_BODY: './assets/weapons/shotgun_body.webp?v=v256_modular_melee_weapons',
  SHOTGUN_PUMP: './assets/weapons/shotgun_pump.webp?v=v256_modular_melee_weapons',
  SHOTGUN_SHELL: './assets/weapons/shotgun_shell.webp?v=v256_modular_melee_weapons',
  SNIPER_BODY: './assets/weapons/sniper_body.webp?v=v256_modular_melee_weapons',
  SNIPER_MAG: './assets/weapons/sniper_mag.webp?v=v256_modular_melee_weapons',
  SNIPER_BOLT: './assets/weapons/sniper_bolt.webp?v=v256_modular_melee_weapons',
  GLOCK_FRAME: './assets/weapons/glock_frame.webp?v=v256_modular_melee_weapons',
  GLOCK_SLIDE: './assets/weapons/glock_slide.webp?v=v256_modular_melee_weapons',
  GLOCK_MAG: './assets/weapons/glock_mag.webp?v=v256_modular_melee_weapons',
  REVOLVER_BODY: './assets/weapons/revolver_body.webp?v=v256_modular_melee_weapons',
  REVOLVER_CYLINDER: './assets/weapons/revolver_cylinder.webp?v=v256_modular_melee_weapons',
  SAWED_OFF_BODY: './assets/weapons/sawed_off_body.webp?v=v256_modular_melee_weapons',
  SAWED_OFF_BARRELS: './assets/weapons/sawed_off_barrels.webp?v=v256_modular_melee_weapons',
  RPG7: './assets/weapons/rpg7.webp?v=v336_rpg7_modular_rocket_reload',
  RPG7_BODY: './assets/weapons/rpg7_body.webp?v=v336_rpg7_modular_rocket_reload',
  RPG7_ROCKET: './assets/weapons/rpg7_rocket.webp?v=v336_rpg7_modular_rocket_reload',
  FLAMETHROWER: './assets/weapons/flamethrower.webp?v=v487_flamethrower_modular_reload',
  FLAMETHROWER_BODY: './assets/weapons/flamethrower_body.webp?v=v487_flamethrower_modular_reload',
  FLAMETHROWER_CANISTER: './assets/weapons/flamethrower_canister.webp?v=v487_flamethrower_modular_reload',
  MINIGUN: './assets/weapons/minigun.webp?v=v515_minigun_hd_sprite_and_ammo_belt',
  MINIGUN_BODY: './assets/weapons/minigun_body.webp?v=v515_minigun_hd_sprite_and_ammo_belt',
  MINIGUN_BARRELS: './assets/weapons/minigun_barrels_sheet.webp?v=v515_minigun_hd_sprite_and_ammo_belt',
  KNIFE: './assets/weapons/knife.webp?v=v256_modular_melee_weapons',
  MACHETE: './assets/weapons/machete.webp?v=v256_modular_melee_weapons',
  AXE: './assets/weapons/axe.webp?v=v256_modular_melee_weapons'
};

const _partSpriteCache = {};
const _partMipCache = {};

function createWeaponMipmap(img) {
  if (typeof document === 'undefined') return img;
  try {
    const scale = 0.20; // 20% oryginalnego rozmiaru (ok. 250px)
    const nw = img.naturalWidth || img.width;
    const nh = img.naturalHeight || img.height;
    if (!nw || !nh) return img;
    const w = Math.max(16, Math.round(nw * scale));
    const h = Math.max(16, Math.round(nh * scale));
    const oc = document.createElement('canvas');
    oc.width = w;
    oc.height = h;
    const octx = oc.getContext('2d');
    if (!octx) return img;
    octx.imageSmoothingEnabled = true;
    octx.imageSmoothingQuality = 'high';
    octx.drawImage(img, 0, 0, w, h);
    oc._isMip = true;
    oc._origW = nw;
    oc._origH = nh;
    oc.complete = true;
    oc.naturalWidth = nw;
    oc.naturalHeight = nh;
    return oc;
  } catch (_) {
    return img;
  }
}

export function drawWeaponSprite(ctx, sprite, dx = 0, dy = 0) {
  if (!sprite || !ctx) return;
  if (sprite._isMip) {
    ctx.drawImage(sprite, dx, dy, sprite._origW, sprite._origH);
  } else {
    ctx.drawImage(sprite, dx, dy);
  }
}

export function getWeaponPartSprite(partId) {
  const skipMip = (partId === 'MINIGUN_BARRELS');
  if (!skipMip && _partMipCache[partId]) return _partMipCache[partId];
  if (_partSpriteCache[partId]) {
    const img = _partSpriteCache[partId];
    if (!skipMip && img.complete && img.naturalWidth > 0) {
      const mip = createWeaponMipmap(img);
      if (mip && mip._isMip) {
        _partMipCache[partId] = mip;
        return mip;
      }
    }
    return img;
  }
  const p = WEAPON_PARTS_PATHS[partId];
  if (!p) return null;
  const img = new Image();
  img.src = p;
  if (!skipMip) {
    img.onload = () => {
      try {
        const mip = createWeaponMipmap(img);
        if (mip && mip._isMip) {
          _partMipCache[partId] = mip;
        }
      } catch (_) {}
    };
  }
  _partSpriteCache[partId] = img;
  return img;
}

// Natychmiastowe pre-loadowanie sprite'ów w przeglądarce
if (typeof window !== 'undefined') {
  window.getWeaponPartSprite = getWeaponPartSprite;
  for (const k of Object.keys(WEAPON_PARTS_PATHS)) {
    getWeaponPartSprite(k);
  }
}

/**
 * Konfiguracja punktów obrotu (pivotów) sprite'ów broni w pikselach tekstury.
 * Obiekt jest w pełni modyfikowalny na żywo przez Edytor Broni (DEV).
 */
export const WEAPON_SPRITE_PIVOTS = {
  AK47: { x: 335.0, y: 79.5 },
  SHOTGUN: { x: 310.5, walkX: 350.0, y: 33.0 },
  SNIPER: { x: 325.5, y: 141.0 },
  GLOCK: { x: -76.0, walkX: 162.0, y: -100.0 },
  REVOLVER: { x: -94.5, y: 41.0 },
  SAWED_OFF: { x: 160.0, walkX: 286.0, y: -164.5 },
  RPG7: {
    x: 720.0,
    walkX: 376.0,
    y: 177.5
  },
  FLAMETHROWER: {
    x: 348.0,
    walkX: 348.0,
    y: 115.0
  },
  MINIGUN: {
    x: 72.0,
    walkX: 72.0,
    y: 76.0
  },
  KNIFE: { x: 243.5, y: 67.0 },
  MACHETE: { x: 296.5, walkX: 47.5, y: 38.0 },
  AXE: { x: 218.0, y: 222.0 }
};

export function getWeaponSpritePivot(wepId, w = 1.0) {
  const pvt = WEAPON_SPRITE_PIVOTS[wepId] || { x: 0, y: 0 };
  const aimX = (typeof pvt.x === 'number') ? pvt.x : 0;
  const walkX = (typeof pvt.walkX === 'number') ? pvt.walkX : aimX;
  const aimY = (typeof pvt.y === 'number') ? pvt.y : 0;
  const walkY = (typeof pvt.walkY === 'number') ? pvt.walkY : aimY;
  const weight = Math.max(0, Math.min(1, (typeof w === 'number') ? w : 1.0));
  return {
    x: walkX + (aimX - walkX) * weight,
    y: walkY + (aimY - walkY) * weight
  };
}

/**
 * Renderowanie smugi cięcia broni białej (Melee Slash Trail) w przestrzeni świata
 */
export function drawMeleeSlashTrail(ctx, p) {
  if (!p || !p.meleeTrail || p.meleeTrail.length < 2) return;

  const trail = p.meleeTrail;
  const wepId = trail[trail.length - 1].weaponId || 'KNIFE';

  ctx.save();

  if (wepId === 'MACHETE') {
    // 1. Zróżnicowane wstęgi cięć maczety taktycznej Kukri (Machete 3-Hit Cleave Ribbons)
    const lastPoint = trail[trail.length - 1];
    const moveName = lastPoint.moveName || 'HEAVY_CLEAVE';

    if (moveName === 'UNDERHAND_CLEAVE' || moveName === 'BACKHAND_CLEAVE' || moveName === 'RISING_SLASH') {
      // Ruch 1: Zamaszysta wstęga cięcia powrotnego z dołu w górę w odcieniach turkusu i mięty (Underhand Turquoise Cleave)
      for (let i = 0; i < trail.length - 1; i++) {
        const pA = trail[i];
        const pB = trail[i + 1];
        const alpha = Math.min(1.0, Math.max(0, pA.life * pB.life));
        if (alpha <= 0.02) continue;

        ctx.save();
        ctx.globalAlpha = alpha * 0.45;
        ctx.fillStyle = '#0d9488';
        ctx.beginPath();
        ctx.moveTo(pA.hilt.x, pA.hilt.y);
        ctx.lineTo(pA.tip.x, pA.tip.y);
        ctx.lineTo(pB.tip.x, pB.tip.y);
        ctx.lineTo(pB.hilt.x, pB.hilt.y);
        ctx.closePath();
        ctx.fill();

        ctx.globalAlpha = alpha * 0.80;
        ctx.fillStyle = '#2dd4bf';
        ctx.beginPath();
        const midTipA = { x: (pA.tip.x * 2 + pA.hilt.x) / 3, y: (pA.tip.y * 2 + pA.hilt.y) / 3 };
        const midTipB = { x: (pB.tip.x * 2 + pB.hilt.x) / 3, y: (pB.tip.y * 2 + pB.hilt.y) / 3 };
        ctx.moveTo(midTipA.x, midTipA.y);
        ctx.lineTo(pA.tip.x, pA.tip.y);
        ctx.lineTo(pB.tip.x, pB.tip.y);
        ctx.lineTo(midTipB.x, midTipB.y);
        ctx.closePath();
        ctx.fill();
        ctx.restore();
      }

      ctx.beginPath();
      ctx.strokeStyle = '#ccfbf1';
      ctx.lineWidth = 2.4;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      for (let i = 0; i < trail.length; i++) {
        const pt = trail[i].tip;
        if (i === 0) ctx.moveTo(pt.x, pt.y);
        else ctx.lineTo(pt.x, pt.y);
      }
      ctx.stroke();

    } else if (moveName === 'EXECUTION_CHOP') {
      // Ruch 3: Szeroka, niszczycielska wstęga rąbnięcia z góry w barwach błękitno-białych (Execution Chop)
      for (let i = 0; i < trail.length - 1; i++) {
        const pA = trail[i];
        const pB = trail[i + 1];
        const alpha = Math.min(1.0, Math.max(0, pA.life * pB.life));
        if (alpha <= 0.02) continue;

        ctx.save();
        ctx.globalAlpha = alpha * 0.55;
        ctx.fillStyle = '#2563eb';
        ctx.beginPath();
        ctx.moveTo(pA.hilt.x, pA.hilt.y);
        ctx.lineTo(pA.tip.x, pA.tip.y);
        ctx.lineTo(pB.tip.x, pB.tip.y);
        ctx.lineTo(pB.hilt.x, pB.hilt.y);
        ctx.closePath();
        ctx.fill();

        ctx.globalAlpha = alpha * 0.85;
        ctx.fillStyle = '#93c5fd';
        ctx.beginPath();
        const midTipA = { x: (pA.tip.x * 3 + pA.hilt.x) / 4, y: (pA.tip.y * 3 + pA.hilt.y) / 4 };
        const midTipB = { x: (pB.tip.x * 3 + pB.hilt.x) / 4, y: (pB.tip.y * 3 + pB.hilt.y) / 4 };
        ctx.moveTo(midTipA.x, midTipA.y);
        ctx.lineTo(pA.tip.x, pA.tip.y);
        ctx.lineTo(pB.tip.x, pB.tip.y);
        ctx.lineTo(midTipB.x, midTipB.y);
        ctx.closePath();
        ctx.fill();
        ctx.restore();
      }

      ctx.beginPath();
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 3.2;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      for (let i = 0; i < trail.length; i++) {
        const pt = trail[i].tip;
        if (i === 0) ctx.moveTo(pt.x, pt.y);
        else ctx.lineTo(pt.x, pt.y);
      }
      ctx.stroke();

    } else {
      // Ruch 1: Głęboka lazurowo-srebrzysta wstęga cięcia ukośnego z góry (Heavy Cleave)
      for (let i = 0; i < trail.length - 1; i++) {
        const pA = trail[i];
        const pB = trail[i + 1];
        const alpha = Math.min(1.0, Math.max(0, pA.life * pB.life));
        if (alpha <= 0.02) continue;

        ctx.save();
        ctx.globalAlpha = alpha * 0.45;
        ctx.fillStyle = '#0284c7';
        ctx.beginPath();
        ctx.moveTo(pA.hilt.x, pA.hilt.y);
        ctx.lineTo(pA.tip.x, pA.tip.y);
        ctx.lineTo(pB.tip.x, pB.tip.y);
        ctx.lineTo(pB.hilt.x, pB.hilt.y);
        ctx.closePath();
        ctx.fill();

        // Jasny rdzeń wstęgi
        ctx.globalAlpha = alpha * 0.75;
        ctx.fillStyle = '#38bdf8';
        ctx.beginPath();
        const midTipA = { x: (pA.tip.x * 2 + pA.hilt.x) / 3, y: (pA.tip.y * 2 + pA.hilt.y) / 3 };
        const midTipB = { x: (pB.tip.x * 2 + pB.hilt.x) / 3, y: (pB.tip.y * 2 + pB.hilt.y) / 3 };
        ctx.moveTo(midTipA.x, midTipA.y);
        ctx.lineTo(pA.tip.x, pA.tip.y);
        ctx.lineTo(pB.tip.x, pB.tip.y);
        ctx.lineTo(midTipB.x, midTipB.y);
        ctx.closePath();
        ctx.fill();
        ctx.restore();
      }

      ctx.beginPath();
      ctx.strokeStyle = '#f8fafc';
      ctx.lineWidth = 2.4;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      for (let i = 0; i < trail.length; i++) {
        const pt = trail[i].tip;
        if (i === 0) ctx.moveTo(pt.x, pt.y);
        else ctx.lineTo(pt.x, pt.y);
      }
      ctx.stroke();
    }

  } else if (wepId === 'AXE') {
    // 2. Druzgocąca, płomienno-pomarańczowa smuga rąbnięcia toporkiem (Heavy Fire Chop)
    for (let i = 0; i < trail.length - 1; i++) {
      const pA = trail[i];
      const pB = trail[i + 1];
      const alpha = Math.min(1.0, Math.max(0, pA.life * pB.life));
      if (alpha <= 0.02) continue;

      ctx.save();
      ctx.globalAlpha = alpha * 0.5;
      ctx.fillStyle = '#ea580c';
      ctx.beginPath();
      ctx.moveTo(pA.hilt.x, pA.hilt.y);
      ctx.lineTo(pA.tip.x, pA.tip.y);
      ctx.lineTo(pB.tip.x, pB.tip.y);
      ctx.lineTo(pB.hilt.x, pB.hilt.y);
      ctx.closePath();
      ctx.fill();

      // Rdzeń obucha topora
      ctx.globalAlpha = alpha * 0.8;
      ctx.fillStyle = '#fef08a';
      ctx.beginPath();
      const headA = { x: (pA.tip.x * 3 + pA.hilt.x) / 4, y: (pA.tip.y * 3 + pA.hilt.y) / 4 };
      const headB = { x: (pB.tip.x * 3 + pB.hilt.x) / 4, y: (pB.tip.y * 3 + pB.hilt.y) / 4 };
      ctx.moveTo(headA.x, headA.y);
      ctx.lineTo(pA.tip.x, pA.tip.y);
      ctx.lineTo(pB.tip.x, pB.tip.y);
      ctx.lineTo(headB.x, headB.y);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }

    ctx.beginPath();
    ctx.strokeStyle = '#ffedd5';
    ctx.lineWidth = 2.8;
    ctx.lineCap = 'round';
    for (let i = 0; i < trail.length; i++) {
      const pt = trail[i].tip;
      if (i === 0) ctx.moveTo(pt.x, pt.y);
      else ctx.lineTo(pt.x, pt.y);
    }
    ctx.stroke();

  } else {
    // 3. NÓŻ BOJOWY M9 - ZRÓŻNICOWANE SMUGI DLA 3 RUCHÓW COMBO
    const moveType = trail[trail.length - 1].moveType || 'SLASH';

    if (moveType === 'SLASH') {
      // Ruch 1: Szybka, srebrzysto-błękitna wstęga cięcia ukośnego z góry (Forehand Slash)
      for (let i = 0; i < trail.length - 1; i++) {
        const pA = trail[i];
        const pB = trail[i + 1];
        const alpha = Math.min(1.0, Math.max(0, pA.life * pB.life));
        if (alpha <= 0.02) continue;

        ctx.save();
        ctx.globalAlpha = alpha * 0.40;
        ctx.fillStyle = '#0284c7';
        ctx.beginPath();
        ctx.moveTo(pA.hilt.x, pA.hilt.y);
        ctx.lineTo(pA.tip.x, pA.tip.y);
        ctx.lineTo(pB.tip.x, pB.tip.y);
        ctx.lineTo(pB.hilt.x, pB.hilt.y);
        ctx.closePath();
        ctx.fill();

        ctx.globalAlpha = alpha * 0.70;
        ctx.fillStyle = '#bae6fd';
        ctx.beginPath();
        const midA = { x: (pA.tip.x * 2 + pA.hilt.x) / 3, y: (pA.tip.y * 2 + pA.hilt.y) / 3 };
        const midB = { x: (pB.tip.x * 2 + pB.hilt.x) / 3, y: (pB.tip.y * 2 + pB.hilt.y) / 3 };
        ctx.moveTo(midA.x, midA.y);
        ctx.lineTo(pA.tip.x, pA.tip.y);
        ctx.lineTo(pB.tip.x, pB.tip.y);
        ctx.lineTo(midB.x, midB.y);
        ctx.closePath();
        ctx.fill();
        ctx.restore();
      }

      ctx.beginPath();
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 1.8;
      ctx.lineCap = 'round';
      for (let i = 0; i < trail.length; i++) {
        const pt = trail[i].tip;
        if (i === 0) ctx.moveTo(pt.x, pt.y);
        else ctx.lineTo(pt.x, pt.y);
      }
      ctx.stroke();

    } else if (moveType === 'BACKHAND') {
      // Ruch 2: Błyskawiczna srebrzysto-różowa wstęga podcięcia powrotnego z dołu (Backhand Slice)
      for (let i = 0; i < trail.length - 1; i++) {
        const pA = trail[i];
        const pB = trail[i + 1];
        const alpha = Math.min(1.0, Math.max(0, pA.life * pB.life));
        if (alpha <= 0.02) continue;

        ctx.save();
        ctx.globalAlpha = alpha * 0.45;
        ctx.fillStyle = '#e11d48';
        ctx.beginPath();
        ctx.moveTo(pA.hilt.x, pA.hilt.y);
        ctx.lineTo(pA.tip.x, pA.tip.y);
        ctx.lineTo(pB.tip.x, pB.tip.y);
        ctx.lineTo(pB.hilt.x, pB.hilt.y);
        ctx.closePath();
        ctx.fill();

        ctx.globalAlpha = alpha * 0.75;
        ctx.fillStyle = '#fecdd3';
        ctx.beginPath();
        const midA = { x: (pA.tip.x * 2 + pA.hilt.x) / 3, y: (pA.tip.y * 2 + pA.hilt.y) / 3 };
        const midB = { x: (pB.tip.x * 2 + pB.hilt.x) / 3, y: (pB.tip.y * 2 + pB.hilt.y) / 3 };
        ctx.moveTo(midA.x, midA.y);
        ctx.lineTo(pA.tip.x, pA.tip.y);
        ctx.lineTo(pB.tip.x, pB.tip.y);
        ctx.lineTo(midB.x, midB.y);
        ctx.closePath();
        ctx.fill();
        ctx.restore();
      }

      ctx.beginPath();
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 1.8;
      ctx.lineCap = 'round';
      for (let i = 0; i < trail.length; i++) {
        const pt = trail[i].tip;
        if (i === 0) ctx.moveTo(pt.x, pt.y);
        else ctx.lineTo(pt.x, pt.y);
      }
      ctx.stroke();

    } else {
      // Ruch 3: Aerodynamiczny, igłowy strumień pchnięcia sztychem (Lethal Piston Thrust)
      for (let i = 0; i < trail.length - 1; i++) {
        const pA = trail[i];
        const pB = trail[i + 1];
        const alpha = Math.min(1.0, Math.max(0, pA.life * pB.life));
        if (alpha <= 0.02) continue;

        ctx.save();
        ctx.globalAlpha = alpha * 0.70;
        ctx.strokeStyle = '#f8fafc';
        ctx.lineWidth = 2.4;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(pA.tip.x, pA.tip.y);
        ctx.lineTo(pB.tip.x, pB.tip.y);
        ctx.stroke();

        ctx.globalAlpha = alpha * 0.40;
        ctx.fillStyle = '#94a3b8';
        ctx.beginPath();
        ctx.moveTo(pA.hilt.x, pA.hilt.y);
        ctx.lineTo(pA.tip.x, pA.tip.y);
        ctx.lineTo(pB.tip.x, pB.tip.y);
        ctx.closePath();
        ctx.fill();
        ctx.restore();
      }
    }
  }

  ctx.restore();
}

/**
 * Rysuje modularny korpus i 6 obrotowych luf Miniguna M134 HD wraz z plynnie przechodzacym zarzeniem termicznym
 */
export function drawMinigunModularSprite(ctx, p, s, pivotSpriteX, pivotSpriteY, barrelPhase = 0) {
  const imgBody = getWeaponPartSprite('MINIGUN_BODY');
  const imgBarrels = getWeaponPartSprite('MINIGUN_BARRELS');
  if (!imgBody || !imgBody.complete || imgBody.naturalWidth <= 0) {
    return false;
  }

  const col = Math.floor(Math.abs(barrelPhase || 0)) % 4;
  const heat = (p && typeof p.minigunHeat === 'number') ? Math.max(0, Math.min(1, p.minigunHeat)) : 0;

  ctx.save();
  ctx.scale(s, s);
  ctx.translate(-pivotSpriteX, -pivotSpriteY);

  // 1. Warstwa obrotowego bloku 6 luf (694x152 na komorke, offset wzgledem minigun_body: 569, 159)
  if (imgBarrels && imgBarrels.complete && imgBarrels.naturalWidth > 0) {
    const cellW = 694;
    const cellH = 152;
    const srcX = col * cellW;
    const bx = 569;
    const by = 159;

    if (heat <= 0.06) {
      ctx.drawImage(imgBarrels, srcX, 0, cellW, cellH, bx, by, cellW, cellH);
    } else if (heat < 0.48) {
      ctx.drawImage(imgBarrels, srcX, 0, cellW, cellH, bx, by, cellW, cellH);
      const warmAlpha = Math.min(1, (heat - 0.06) / 0.34);
      const prevAlpha = ctx.globalAlpha;
      ctx.globalAlpha = prevAlpha * warmAlpha;
      ctx.drawImage(imgBarrels, srcX, cellH, cellW, cellH, bx, by, cellW, cellH);
      ctx.globalAlpha = prevAlpha;
    } else if (heat < 0.85) {
      ctx.drawImage(imgBarrels, srcX, cellH, cellW, cellH, bx, by, cellW, cellH);
      const hotAlpha = Math.min(1, (heat - 0.48) / 0.32);
      const prevAlpha = ctx.globalAlpha;
      ctx.globalAlpha = prevAlpha * hotAlpha;
      ctx.drawImage(imgBarrels, srcX, cellH * 2, cellW, cellH, bx, by, cellW, cellH);
      ctx.globalAlpha = prevAlpha;
    } else {
      ctx.drawImage(imgBarrels, srcX, cellH * 2, cellW, cellH, bx, by, cellW, cellH);
    }
  }

  // 2. Korpus silnika, D-grip, gorna raczka chainsaw i podajnik na wierzchu nasady luf
  drawWeaponSprite(ctx, imgBody, 0, 0);
  ctx.restore();
  return true;
}

/**
 * Rysuje dynamiczny, przewijany pas amunicji 7.62mm laczacy plecak/zasobnik z podajnikiem Miniguna
 */
function drawMinigunAmmoBelt(ctx, p, hold, hWeight) {
  if (!ctx || !p || !hold || typeof hold.hipX !== 'number') return;

  const charFacing = hold.charFacing || 1;
  const cosT = Math.cos(hold.torsoTilt || 0);
  const sinT = Math.sin(hold.torsoTilt || 0);

  // Wylot zasobnika amunicji przy dolnej czesci plecow / pasa
  const packLocalX = -charFacing * 6.5;
  const packLocalY = -2.5;
  const startX = hold.hipX + (packLocalX * cosT - packLocalY * sinT);
  const startY = hold.hipY + (packLocalX * sinT + packLocalY * cosT);

  // Punkt wejscia do metalowego podajnika Miniguna
  const chuteLocalX = (typeof hold.chuteOffsetX === 'number') ? hold.chuteOffsetX : 14.71;
  const chuteLocalY = (typeof hold.chuteOffsetY === 'number') ? hold.chuteOffsetY : 10.63;
  const effAngle = (hWeight > 0.01) ? (hold.angle + hWeight * 0.35) : hold.angle;
  const cosA = Math.cos(effAngle);
  const sinA = Math.sin(effAngle);
  const endX = hold.pivotX + (cosA * chuteLocalX - sinA * chuteLocalY) * charFacing;
  const endY = hold.pivotY + (sinA * chuteLocalX + cosA * chuteLocalY) + (hWeight > 0.01 ? hWeight * 14 : 0);

  const chord = Math.sqrt((endX - startX) ** 2 + (endY - startY) ** 2);
  if (chord < 3) return;

  const vxSway = Math.max(-5, Math.min(5, (p.vx || 0) * 0.55));
  const vySag = Math.min(4.5, Math.abs(p.vy || 0) * 0.25);
  const recoilJitter = (p.muzzleFlashTimer > 0) ? ((Math.random() - 0.5) * 1.1) : 0;
  const ctrlX = (startX + endX) * 0.5 - vxSway + recoilJitter;
  const ctrlY = Math.max(startY, endY) + 9.5 + vySag;

  const wepAmmo = (p.ammo && p.ammo.MINIGUN) ? p.ammo.MINIGUN : null;
  const hasRounds = !wepAmmo || wepAmmo.currentAmmo > 0;

  ctx.save();
  if (hWeight > 0.01) {
    ctx.globalAlpha = Math.max(0, 1.0 - hWeight);
  }

  // 1. Elastyczna stalowa szyna / ogniwa lancuchowe M13
  ctx.lineCap = 'round';
  ctx.strokeStyle = '#0f172a';
  ctx.lineWidth = 3.6;
  ctx.beginPath();
  ctx.moveTo(startX, startY);
  ctx.quadraticCurveTo(ctrlX, ctrlY, endX, endY);
  ctx.stroke();

  ctx.strokeStyle = '#334155';
  ctx.lineWidth = 1.8;
  ctx.stroke();

  // 2. Przesuwajace sie mosiezne naboje 7.62x51mm wzdluz krzywej Beziera
  if (hasRounds) {
    const numLinks = Math.max(7, Math.min(14, Math.round(chord / 2.4)));
    const scroll = ((p.minigunBarrelPhase || 0) * 0.25) % 1.0;

    for (let i = 0; i < numLinks; i++) {
      const t = (i + scroll) / numLinks;
      if (t < 0.04 || t > 0.96) continue;

      const inv = 1 - t;
      const bx = inv * inv * startX + 2 * inv * t * ctrlX + t * t * endX;
      const by = inv * inv * startY + 2 * inv * t * ctrlY + t * t * endY;

      const dxdt = 2 * inv * (ctrlX - startX) + 2 * t * (endX - ctrlX);
      const dydt = 2 * inv * (ctrlY - startY) + 2 * t * (endY - ctrlY);
      const tLen = Math.sqrt(dxdt * dxdt + dydt * dydt) || 1;
      const tx = dxdt / tLen;
      const ty = dydt / tLen;

      // Wektor prostopadly do tasmy skierowany w przod / na zewnatrz krzywej
      const nx = -ty * charFacing;
      const ny = tx * charFacing;
      const ang = Math.atan2(ny, nx);

      ctx.save();
      ctx.translate(bx, by);
      ctx.rotate(ang);

      // Mosiezna luska
      ctx.fillStyle = '#d97706';
      ctx.fillRect(-2.1, -0.75, 2.7, 1.5);
      // Blysk mosiadzu
      ctx.fillStyle = '#fde047';
      ctx.fillRect(-1.8, -0.65, 2.0, 0.5);
      // Miedziany ostry pocisk
      ctx.fillStyle = '#c2410c';
      ctx.beginPath();
      ctx.moveTo(0.6, -0.65);
      ctx.lineTo(2.3, 0);
      ctx.lineTo(0.6, 0.65);
      ctx.closePath();
      ctx.fill();
      // Ciemna obejma ogniwa M13
      ctx.fillStyle = '#1e293b';
      ctx.fillRect(-1.1, -0.95, 1.2, 1.9);

      ctx.restore();
    }
  }

  ctx.restore();
}

/**
 * Renderowanie broni w rękach strzelca
 */
export function drawHeldWeapon(ctx, p, cachedHold = null) {
  if (!p || !p.currentWeapon || p.isDead) return;
  if (p.currentWeapon.id === 'AXE' && p.axeThrown) return;

  // Renderowanie smugi cięcia broni białej w przestrzeni świata
  drawMeleeSlashTrail(ctx, p);

  const hWeight = (typeof p.holsterWeight === 'number') ? p.holsterWeight : (p.isHolstered ? 1.0 : 0.0);
  if (hWeight >= 0.99) return; // Całkowicie schowana

  const hold = cachedHold || getWeaponHoldTransform(p);
  const weapon = p.currentWeapon;

  if (weapon.id === 'MINIGUN') {
    drawMinigunAmmoBelt(ctx, p, hold, hWeight);
  }

  ctx.save();
  if (hWeight > 0.01) {
    ctx.globalAlpha = Math.max(0, 1.0 - hWeight);
    ctx.translate(hold.pivotX, hold.pivotY + hWeight * 14);
    ctx.scale(hold.charFacing, 1);
    ctx.rotate(hold.angle + hWeight * 0.35);
  } else {
    ctx.translate(hold.pivotX, hold.pivotY);
    ctx.scale(hold.charFacing, 1);
    ctx.rotate(hold.angle);
  }

  if (weapon.id === 'AK47') {
    const imgBody = getWeaponPartSprite('AK47_BODY');
    const imgMag = getWeaponPartSprite('AK47_MAG');
    const imgBolt = getWeaponPartSprite('AK47_BOLT');

    if (imgBody && imgBody.complete && imgBody.naturalWidth > 0 &&
        imgMag && imgMag.complete && imgMag.naturalWidth > 0 &&
        imgBolt && imgBolt.complete && imgBolt.naturalWidth > 0) {
      
      const s = 44.8 / 1272; // Skala z pikseli sprite\'a do jednostek gry
      const pvt = getWeaponSpritePivot('AK47', hold.weight);
      const pivotSpriteX = pvt.x;
      const pivotSpriteY = pvt.y;

      // 1. Rysowanie korpusu broni, magazynka i suwadła w osi broni
      ctx.save();
      ctx.scale(s, s);
      ctx.translate(-pivotSpriteX, -pivotSpriteY);

      // A. Magazynek wpięty w gnieździe broni (gdy nie jest wypięty)
      if (hold.isMagInGun !== false) {
        drawWeaponSprite(ctx, imgMag, 546, 120);
      }

      // B. Korpus bazowy (kolba, komora, lufa, łoże, chwyt i przyrządy celownicze)
      drawWeaponSprite(ctx, imgBody, 0, 0);

      // C. Suwadło zamka z rączką (ruchome blowback przy strzale oraz odciąganie przy przeładowaniu)
      const boltPx = (hold.boltOffset || 0) * (1272 / 44.8);
      drawWeaponSprite(ctx, imgBolt, 556 + boltPx, 50);

      ctx.restore();

      // 2. Magazynek trzymany w lewej dłoni podczas przeładowania (IK lewej ręki)
      if (hold.heldMag && hold.heldMag.type === 'AK47') {
        ctx.save();
        ctx.translate(hold.heldMag.x, hold.heldMag.y);
        ctx.rotate(hold.heldMag.angle || 0);
        ctx.scale(s, s);
        // Środek chwytu dłoni na korpusie magazynka
        drawWeaponSprite(ctx, imgMag, -90, -90);
        ctx.restore();
      }

      // 3. Płomień wylotowy ze szczelin kompensatora na końcu lufy
      if (p.muzzleFlashTimer > 0) {
        drawMuzzleFlash(ctx, 34.0, -0.2, 11, false);
      }
    } else {
      // Proceduralny fallback w trakcie ładowania assetów
      ctx.fillStyle = '#78350f';
      ctx.beginPath();
      ctx.moveTo(0, -1);
      ctx.lineTo(-10.2, 1.5);
      ctx.lineTo(-10.2, 6.2);
      ctx.lineTo(-5.2, 4.5);
      ctx.lineTo(0, 2.5);
      ctx.closePath();
      ctx.fill();

      ctx.fillStyle = '#1e293b';
      ctx.fillRect(-10.8, 1.5, 1.4, 4.8);

      ctx.fillStyle = '#78350f';
      ctx.beginPath();
      ctx.moveTo(1, 2);
      ctx.lineTo(-1, 7);
      ctx.lineTo(2.2, 7.5);
      ctx.lineTo(4, 2);
      ctx.closePath();
      ctx.fill();

      ctx.fillStyle = '#0f172a';
      ctx.fillRect(0, -2.5, 14, 4.5);
      ctx.fillStyle = '#1e293b';
      ctx.fillRect(0, -1.8, 14, 3.5);

      if (hold.isMagInGun !== false) {
        ctx.fillStyle = '#334155';
        ctx.beginPath();
        ctx.moveTo(6.5, 2.0);
        ctx.quadraticCurveTo(8.5, 8.5, 13.5, 10.5);
        ctx.lineTo(11.2, 11.5);
        ctx.quadraticCurveTo(5.5, 9.5, 4.0, 2.0);
        ctx.closePath();
        ctx.fill();
        ctx.strokeStyle = '#1e293b';
        ctx.lineWidth = 0.6;
        ctx.stroke();
      }

      if (hold.heldMag && hold.heldMag.type === 'AK47') {
        ctx.save();
        ctx.translate(hold.heldMag.x, hold.heldMag.y);
        ctx.rotate(hold.heldMag.angle);
        ctx.fillStyle = '#334155';
        ctx.beginPath();
        ctx.moveTo(-1.0, -3.5);
        ctx.quadraticCurveTo(1.0, 3.0, 6.0, 5.0);
        ctx.lineTo(3.8, 6.0);
        ctx.quadraticCurveTo(-1.8, 3.8, -3.5, -3.5);
        ctx.closePath();
        ctx.fill();
        ctx.strokeStyle = '#1e293b';
        ctx.lineWidth = 0.6;
        ctx.stroke();
        ctx.restore();
      }

      const akBolt = hold.boltOffset || 0;
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(4.0 + akBolt, -2.8, 3.2, 1.4);
      ctx.fillStyle = '#334155';
      ctx.fillRect(4.0 + akBolt, -2.4, 2.2, 1.0);

      ctx.fillStyle = '#78350f';
      ctx.fillRect(14, -2.2, 8.5, 3.8);
      ctx.fillStyle = '#92400e';
      ctx.fillRect(14, -2.2, 8.5, 1.0);

      ctx.fillStyle = '#1e293b';
      ctx.fillRect(22.5, -1.4, 11.5, 2.4);
      ctx.fillStyle = '#334155';
      ctx.fillRect(22.5, -2.2, 4, 1.2);
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(29.5, -3.2, 1.5, 2.0);
      ctx.fillStyle = '#090d16';
      ctx.fillRect(32.5, -1.6, 1.5, 2.8);

      if (p.muzzleFlashTimer > 0) {
        drawMuzzleFlash(ctx, 34, -0.2, 11, false);
      }
    }
  } else if (weapon.id === 'SHOTGUN') {
    const imgBody = getWeaponPartSprite('SHOTGUN_BODY');
    const imgPump = getWeaponPartSprite('SHOTGUN_PUMP');
    const imgShell = getWeaponPartSprite('SHOTGUN_SHELL');

    if (imgBody && imgBody.complete && imgBody.naturalWidth > 0 &&
        imgPump && imgPump.complete && imgPump.naturalWidth > 0) {
      
      const s = 39.0 / 1334;
      const pvt = getWeaponSpritePivot('SHOTGUN', hold.weight);
      const pivotSpriteX = pvt.x;
      const pivotSpriteY = pvt.y;

      // 1. Warstwy w osi komory zamkowej i lufy
      ctx.save();
      ctx.scale(s, s);
      ctx.translate(-pivotSpriteX, -pivotSpriteY);

      // A. Korpus bazowy (składana kolba z hakiem, komora, lufa z osłoną termiczną, magazynek rurowy)
      drawWeaponSprite(ctx, imgBody, 0, 0);

      // B. Ruchome czółenko pump-action (ślizga się wzdłuż osi magazynka rurowego)
      const pumpShiftPx = (p.pumpOffset || 0) * (1334 / 39.0);
      drawWeaponSprite(ctx, imgPump, 780 + pumpShiftPx, 65);

      ctx.restore();

      // 2. Łuska 12-gauge trzymana w dłoni podczas ręcznego ładowania do komory
      if (hold.heldMag && hold.heldMag.type === 'SHOTGUN_SHELL') {
        ctx.save();
        ctx.translate(hold.heldMag.x, hold.heldMag.y);
        ctx.rotate(hold.heldMag.angle || 0);
        if (imgShell && imgShell.complete && imgShell.naturalWidth > 0) {
          const shellScale = 6.4 / 140;
          ctx.scale(shellScale, shellScale);
          drawWeaponSprite(ctx, imgShell, -70, -28);
        } else {
          ctx.fillStyle = '#dc2626';
          ctx.fillRect(-2.8, -1.2, 5.0, 2.4);
          ctx.fillStyle = '#eab308';
          ctx.fillRect(-4.0, -1.3, 1.4, 2.6);
        }
        ctx.restore();
      }

      // 3. Płomień wylotowy ze szczelin wylotowych strzelby
      if (p.muzzleFlashTimer > 0) {
        drawMuzzleFlash(ctx, hold.barrelLen || 29.50, (typeof hold.barrelOffsetY === 'number') ? hold.barrelOffsetY : -3.90, 15, true);
      }
    } else {
      // Proceduralny fallback w trakcie ładowania assetów
      ctx.fillStyle = '#3f2712';
      ctx.beginPath();
      ctx.moveTo(0, -1);
      ctx.lineTo(-10.4, 1.8);
      ctx.lineTo(-10.4, 6.8);
      ctx.lineTo(-4.8, 4.8);
      ctx.lineTo(0, 3.0);
      ctx.closePath();
      ctx.fill();

      ctx.fillStyle = '#0f172a';
      ctx.fillRect(-11.0, 1.8, 1.4, 5.0);

      ctx.fillStyle = '#3f2712';
      ctx.fillRect(0, 2.5, 3.2, 5);

      ctx.fillStyle = '#1e293b';
      ctx.fillRect(0, -2.6, 11, 5.4);
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(0, -3.2, 11, 1.2);

      ctx.fillStyle = '#334155';
      ctx.fillRect(11, -2.4, 17, 3.0);
      ctx.fillStyle = '#1e293b';
      ctx.fillRect(11, 0.6, 14, 2.4);

      const pumpX = 13 + (p.pumpOffset || 0);
      ctx.fillStyle = '#3f2712';
      ctx.fillRect(pumpX, -0.2, 7.5, 3.8);
      ctx.strokeStyle = '#1e293b';
      ctx.lineWidth = 0.7;
      ctx.strokeRect(pumpX, -0.2, 7.5, 3.8);

      if (hold.heldMag && hold.heldMag.type === 'SHOTGUN_SHELL') {
        ctx.save();
        ctx.translate(hold.heldMag.x, hold.heldMag.y);
        ctx.rotate(hold.heldMag.angle);
        ctx.fillStyle = '#dc2626';
        ctx.fillRect(-2.8, -1.2, 5.0, 2.4);
        ctx.fillStyle = '#eab308';
        ctx.fillRect(-4.0, -1.3, 1.4, 2.6);
        ctx.restore();
      }

      ctx.fillStyle = '#090d16';
      ctx.fillRect(26.5, -2.6, 1.5, 3.4);

      if (p.muzzleFlashTimer > 0) {
        drawMuzzleFlash(ctx, hold.barrelLen || 29.50, (typeof hold.barrelOffsetY === 'number') ? hold.barrelOffsetY : -3.90, 15, true);
      }
    }
  } else if (weapon.id === 'SNIPER') {
    const imgBody = getWeaponPartSprite('SNIPER_BODY');
    const imgMag = getWeaponPartSprite('SNIPER_MAG');
    const imgBolt = getWeaponPartSprite('SNIPER_BOLT');

    if (imgBody && imgBody.complete && imgBody.naturalWidth > 0 &&
        imgMag && imgMag.complete && imgMag.naturalWidth > 0 &&
        imgBolt && imgBolt.complete && imgBolt.naturalWidth > 0) {
      
      const s = 58.5 / 1353;
      const pvt = getWeaponSpritePivot('SNIPER', hold.weight);
      const pivotSpriteX = pvt.x;
      const pivotSpriteY = pvt.y;

      // 1. Warstwy w osi komory zamkowej i lufy
      ctx.save();
      ctx.scale(s, s);
      ctx.translate(-pivotSpriteX, -pivotSpriteY);

      // A. Masywny magazynek pudełkowy 5-nabojowy .50 BMG (wpięty w gnieździe)
      if (hold.isMagInGun !== false) {
        drawWeaponSprite(ctx, imgMag, 470, 160);
      }

      // B. Korpus bazowy (kolba PRS, komora, luneta snajperska, łoże, dwójnóg, lufa ryflowana, hamulec wylotowy)
      drawWeaponSprite(ctx, imgBody, 0, 0);

      // C. Ruchoma dźwignia zamka czterotaktowego (ruch w tył przy przeładowaniu)
      const boltPx = (hold.boltOffset || 0) * (1353 / 58.5);
      drawWeaponSprite(ctx, imgBolt, 480 + boltPx, 70);

      ctx.restore();

      // 2. Magazynek pudełkowy trzymany w lewej ręce i wsuwany do gniazda
      if (hold.heldMag && hold.heldMag.type === 'SNIPER') {
        ctx.save();
        ctx.translate(hold.heldMag.x, hold.heldMag.y);
        ctx.rotate(hold.heldMag.angle || 0);
        ctx.scale(s, s);
        // Środek chwytu dłoni na korpusie magazynka .50
        drawWeaponSprite(ctx, imgMag, -80, -90);
        ctx.restore();
      }

      // 3. Potężny płomień wylotowy Barretta .50
      if (p.muzzleFlashTimer > 0) {
        drawSniperMuzzleFlash(ctx, 44.5, -0.4, 20);
      }
    } else {
      // Proceduralny fallback w trakcie ładowania assetów
      ctx.fillStyle = '#0f172a';
      ctx.beginPath();
      ctx.moveTo(0, -1.0);
      ctx.lineTo(-11.5, 1.2);
      ctx.lineTo(-12.2, 6.5);
      ctx.lineTo(-5.5, 4.5);
      ctx.lineTo(0, 2.5);
      ctx.closePath();
      ctx.fill();

      ctx.fillStyle = '#020617';
      ctx.fillRect(-13.0, 0.8, 1.8, 5.8);

      ctx.fillStyle = '#1e293b';
      ctx.fillRect(-10.8, -2.8, 7.8, 3.2);
      ctx.fillStyle = '#334155';
      ctx.fillRect(-10.8, -2.8, 7.8, 0.9);

      ctx.fillStyle = '#0f172a';
      ctx.beginPath();
      ctx.moveTo(0.5, 2.0);
      ctx.lineTo(-1.5, 7.5);
      ctx.lineTo(1.8, 8.2);
      ctx.lineTo(3.8, 2.0);
      ctx.closePath();
      ctx.fill();

      ctx.fillStyle = '#0f172a';
      ctx.fillRect(0, -3.2, 18, 5.8);
      ctx.fillStyle = '#1e293b';
      ctx.fillRect(0, -2.5, 17, 4.4);
      ctx.fillStyle = '#334155';
      ctx.fillRect(3, -1.5, 6, 2.2);
      ctx.fillStyle = '#090d16';
      ctx.fillRect(4, -1.0, 4.5, 1.4);

      const sniperBolt = hold.boltOffset || 0;
      ctx.fillStyle = '#475569';
      ctx.fillRect(4.5 + sniperBolt, -2.2, 2.0, 2.8);
      ctx.fillStyle = '#090d16';
      ctx.beginPath();
      ctx.arc(5.5 + sniperBolt, -2.6, 1.4, 0, Math.PI * 2);
      ctx.fill();

      if (hold.isMagInGun !== false) {
        ctx.fillStyle = '#090d16';
        ctx.fillRect(6.5, 2.6, 6.0, 7.2);
        ctx.strokeStyle = '#1e293b';
        ctx.lineWidth = 0.6;
        ctx.strokeRect(6.5, 2.6, 6.0, 7.2);
      }

      if (hold.heldMag && hold.heldMag.type === 'SNIPER') {
        ctx.save();
        ctx.translate(hold.heldMag.x, hold.heldMag.y);
        ctx.rotate(hold.heldMag.angle);
        ctx.fillStyle = '#090d16';
        ctx.fillRect(-3.0, -3.6, 6.0, 7.2);
        ctx.strokeStyle = '#1e293b';
        ctx.lineWidth = 0.6;
        ctx.strokeRect(-3.0, -3.6, 6.0, 7.2);
        ctx.fillStyle = '#eab308';
        ctx.fillRect(-1.5, -4.5, 3.0, 1.2);
        ctx.restore();
      }

      ctx.fillStyle = '#090d16';
      ctx.fillRect(-2, -4.2, 22, 1.2);

      ctx.fillStyle = '#334155';
      ctx.fillRect(2.5, -5.4, 2.0, 1.4);
      ctx.fillRect(11.5, -5.4, 2.0, 1.4);
      ctx.fillStyle = '#1e293b';
      ctx.fillRect(0.5, -7.0, 15, 2.2);
      ctx.fillStyle = '#090d16';
      ctx.fillRect(7, -8.4, 2.4, 1.6);
      ctx.fillStyle = '#090d16';
      ctx.fillRect(-3, -7.8, 3.8, 3.6);
      ctx.fillStyle = '#334155';
      ctx.fillRect(-3, -7.2, 1.2, 2.4);
      ctx.fillStyle = '#090d16';
      ctx.fillRect(15, -8.2, 4.5, 4.4);
      ctx.fillStyle = '#38bdf8';
      ctx.fillRect(19.2, -7.5, 0.9, 3.0);

      ctx.fillStyle = '#1e293b';
      ctx.fillRect(15.5, -2.6, 13.5, 4.2);
      ctx.fillStyle = '#090d16';
      ctx.fillRect(17.5, -1.2, 2.0, 1.4);
      ctx.fillRect(21.5, -1.2, 2.0, 1.4);
      ctx.fillRect(25.5, -1.2, 2.0, 1.4);

      ctx.fillStyle = '#090d16';
      ctx.fillRect(21, 2.0, 8, 1.3);

      ctx.fillStyle = '#334155';
      ctx.fillRect(29, -1.7, 12, 2.4);
      ctx.fillStyle = '#64748b';
      ctx.fillRect(29, -1.1, 12, 0.7);

      ctx.fillStyle = '#0f172a';
      ctx.fillRect(41, -2.8, 4.5, 4.8);
      ctx.fillStyle = '#1e293b';
      ctx.fillRect(41, -2.2, 4.0, 3.6);
      ctx.fillStyle = '#090d16';
      ctx.fillRect(42.0, -2.4, 1.0, 4.0);
      ctx.fillRect(43.5, -2.4, 1.0, 4.0);

      if (p.muzzleFlashTimer > 0) {
        drawSniperMuzzleFlash(ctx, 44.5, -0.4, 20);
      }
    }
  } else if (weapon.id === 'GLOCK') {
    // -------------------------------------------------------------
    // GLOCK 17 TACTICAL HANDGUN RENDERER
    // -------------------------------------------------------------
    const imgFrame = getWeaponPartSprite('GLOCK_FRAME');
    const imgSlide = getWeaponPartSprite('GLOCK_SLIDE');
    const imgMag = getWeaponPartSprite('GLOCK_MAG');

    const glockSlideOffset = hold.boltOffset || 0;
    const isSlideBack = (p.muzzleFlashTimer > 0) ? -2.2 : glockSlideOffset;

    if (imgFrame && imgFrame.complete && imgFrame.naturalWidth > 0 &&
        imgSlide && imgSlide.complete && imgSlide.naturalWidth > 0) {
      
      const s = 15.7 / 835;
      const pvt = getWeaponSpritePivot('GLOCK', hold.weight);
      const pivotSpriteX = pvt.x;
      const pivotSpriteY = pvt.y;

      // 1. Warstwy pistoletu w osi broni
      ctx.save();
      ctx.scale(s, s);
      ctx.translate(-pivotSpriteX, -pivotSpriteY);

      // A. Polimerowy szkielet (chwyt, kabłąk, lufa wewnętrzna)
      drawWeaponSprite(ctx, imgFrame, 2, 140);

      // B. Zamek stalowy (Tenifer Slide) z ruchem blowbacku
      const slideShiftPx = isSlideBack * (835 / 15.7);
      drawWeaponSprite(ctx, imgSlide, 44 + slideShiftPx, 2);

      ctx.restore();

      // 2. Magazynek 9mm trzymany w lewej dłoni podczas przeładowania
      if (hold.heldMag && hold.heldMag.type === 'GLOCK') {
        ctx.save();
        ctx.translate(hold.heldMag.x, hold.heldMag.y);
        ctx.rotate(hold.heldMag.angle || 0);
        if (imgMag && imgMag.complete && imgMag.naturalWidth > 0) {
          const magScale = 7.5 / 220;
          ctx.scale(magScale, magScale);
          drawWeaponSprite(ctx, imgMag, -50, -110);
        } else {
          ctx.fillStyle = '#18181b';
          ctx.fillRect(-1.8, -4.0, 3.5, 7.5);
          ctx.fillStyle = '#facc15';
          ctx.fillRect(-1.0, -5.2, 2.2, 1.4);
          ctx.fillStyle = '#09090b';
          ctx.fillRect(-2.2, 3.2, 4.2, 1.2);
        }
        ctx.restore();
      }

      // 3. Płomień wylotowy
      if (p.muzzleFlashTimer > 0) {
        drawMuzzleFlash(ctx, hold.barrelLen || 15.60, hold.barrelOffsetY !== undefined ? hold.barrelOffsetY : 5.50, 9, false);
      }
    } else {
      // Proceduralny fallback w trakcie ładowania assetów
      ctx.fillStyle = '#18181b';
      ctx.beginPath();
      ctx.moveTo(1.2, 0.5);
      ctx.lineTo(-2.2, 7.2);
      ctx.lineTo(1.8, 7.5);
      ctx.lineTo(4.2, 1.2);
      ctx.closePath();
      ctx.fill();

      ctx.strokeStyle = '#27272a';
      ctx.lineWidth = 0.6;
      ctx.beginPath();
      ctx.moveTo(-0.2, 2.5); ctx.lineTo(2.8, 2.8);
      ctx.moveTo(-1.0, 4.5); ctx.lineTo(2.2, 4.8);
      ctx.moveTo(-1.8, 6.2); ctx.lineTo(1.5, 6.5);
      ctx.stroke();

      ctx.strokeStyle = '#18181b';
      ctx.lineWidth = 1.0;
      ctx.beginPath();
      ctx.moveTo(3.5, 1.2);
      ctx.lineTo(3.5, 3.8);
      ctx.lineTo(1.0, 3.8);
      ctx.stroke();

      ctx.strokeStyle = '#ef4444';
      ctx.lineWidth = 0.8;
      ctx.beginPath();
      ctx.moveTo(2.4, 2.0);
      ctx.lineTo(1.8, 3.2);
      ctx.stroke();

      ctx.fillStyle = '#18181b';
      ctx.fillRect(4.0, -0.6, 7.0, 2.2);

      if (hold.isMagInGun !== false) {
        ctx.fillStyle = '#09090b';
        ctx.fillRect(-2.2, 7.0, 3.8, 1.2);
      }

      if (hold.heldMag && hold.heldMag.type === 'GLOCK') {
        ctx.save();
        ctx.translate(hold.heldMag.x, hold.heldMag.y);
        ctx.rotate(hold.heldMag.angle);
        ctx.fillStyle = '#18181b';
        ctx.fillRect(-1.8, -4.0, 3.5, 7.5);
        ctx.fillStyle = '#facc15';
        ctx.fillRect(-1.0, -5.2, 2.2, 1.4);
        ctx.fillStyle = '#09090b';
        ctx.fillRect(-2.2, 3.2, 4.2, 1.2);
        ctx.restore();
      }

      ctx.fillStyle = '#090d16';
      ctx.fillRect(8.5, -2.0, 4.5, 1.8);

      ctx.save();
      ctx.translate(isSlideBack, 0);

      ctx.fillStyle = '#27272a';
      ctx.fillRect(-2.0, -3.2, 14.5, 3.0);
      ctx.fillStyle = '#3f3f46';
      ctx.fillRect(-2.0, -3.2, 14.5, 0.8);

      ctx.fillStyle = '#18181b';
      ctx.fillRect(-1.0, -3.0, 0.8, 2.4);
      ctx.fillRect(0.6, -3.0, 0.8, 2.4);
      ctx.fillRect(2.2, -3.0, 0.8, 2.4);

      ctx.fillStyle = '#09090b';
      ctx.fillRect(4.5, -3.0, 3.2, 1.6);
      ctx.fillStyle = '#52525b';
      ctx.fillRect(7.2, -2.6, 0.8, 1.0);

      ctx.fillStyle = '#18181b';
      ctx.fillRect(-1.8, -4.2, 1.2, 1.2);
      ctx.fillRect(11.0, -4.2, 1.2, 1.2);
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(-1.5, -3.8, 0.6, 0.6);
      ctx.fillRect(11.3, -3.8, 0.6, 0.6);

      ctx.restore();

      if (p.muzzleFlashTimer > 0) {
        drawMuzzleFlash(ctx, hold.barrelLen || 15.60, hold.barrelOffsetY !== undefined ? hold.barrelOffsetY : 5.50, 9, false);
      }
    }
  } else if (weapon.id === 'REVOLVER') {
    // -------------------------------------------------------------
    // MAGNUM .44 HEAVY REVOLVER RENDERER
    // -------------------------------------------------------------
    const imgBody = getWeaponPartSprite('REVOLVER_BODY');
    const imgCyl = getWeaponPartSprite('REVOLVER_CYLINDER');
    const cylSwing = hold.cylinderSwing || 0;

    if (imgBody && imgBody.complete && imgBody.naturalWidth > 0) {
      const s = 20.2 / 1040;
      const pvt = getWeaponSpritePivot('REVOLVER', hold.weight);
      const pivotSpriteX = pvt.x;
      const pivotSpriteY = pvt.y;

      ctx.save();
      ctx.scale(s, s);
      ctx.translate(-pivotSpriteX, -pivotSpriteY);

      // Korpus ze stali nierdzewnej i lufą 6 cali z wentylowaną szyną
      drawWeaponSprite(ctx, imgBody, 2, 2);

      // Bębenek 6-komorowy .44 Magnum z animacją odchylenia (Swing-Out) podczas przeładowania
      if (imgCyl && imgCyl.complete && imgCyl.naturalWidth > 0) {
        if (cylSwing > 0.01) {
          ctx.save();
          // Stalowe ramię zawiasu bębenka (crane / yoke)
          ctx.fillStyle = '#475569';
          ctx.fillRect(382, 130, 26, 52 * cylSwing);

          // Odchylenie bębenka w dół i lekko w lewo z kątem otwarcia
          ctx.translate(380 + cylSwing * 28, 90 + cylSwing * 125);
          ctx.rotate(cylSwing * 0.28);
          drawWeaponSprite(ctx, imgCyl, 0, 0);

          // Stalowy pręt wyrzutnika (ejector rod) wystający z osi bębenka
          ctx.fillStyle = '#cbd5e1';
          ctx.fillRect((imgCyl._origW || imgCyl.naturalWidth) * 0.32, -18 * cylSwing, 12, 22 * cylSwing);

          ctx.restore();
        } else {
          drawWeaponSprite(ctx, imgCyl, 380, 90);
        }
      }

      ctx.restore();

      // Szybkoładowacz (Speedloader) w lewej ręce gracza
      if (hold.heldMag && hold.heldMag.type === 'REVOLVER_SPEEDLOADER') {
        ctx.save();
        ctx.translate(hold.heldMag.x, hold.heldMag.y);
        ctx.rotate(hold.heldMag.angle || 0);

        // Uchwyt korpusu szybkoładowacza
        ctx.fillStyle = '#0f172a';
        ctx.beginPath();
        ctx.arc(0, 0, 3.8, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = '#64748b';
        ctx.fillRect(-1.5, -5.2, 3.0, 2.6); // metalowe pokrętło zwalniające

        // 6 mosiężnych nabojów .44 Magnum (widok z boku wiązki)
        ctx.fillStyle = '#f59e0b'; // mosiężna łuska
        ctx.fillRect(1.5, -3.2, 4.6, 2.0);
        ctx.fillRect(1.5, 1.2, 4.6, 2.0);

        // Miedziane stożki pocisków
        ctx.fillStyle = '#b45309';
        ctx.fillRect(6.1, -3.0, 1.8, 1.6);
        ctx.fillRect(6.1, 1.4, 1.8, 1.6);

        ctx.restore();
      }

      if (p.muzzleFlashTimer > 0) {
        drawMuzzleFlash(ctx, hold.barrelLen || 27.40, hold.barrelOffsetY !== undefined ? hold.barrelOffsetY : 1.10, 14, false);
      }
    } else {
      // Proceduralny fallback w trakcie ładowania assetów
      ctx.fillStyle = '#78350f';
      ctx.beginPath();
      ctx.moveTo(-1.3, 0.5);
      ctx.lineTo(-5.3, 8.5);
      ctx.lineTo(-2.7, 8.8);
      ctx.lineTo(0.7, 1.8);
      ctx.closePath();
      ctx.fill();

      ctx.fillStyle = '#94a3b8';
      ctx.fillRect(-2.5, -2.5, 15.5, 3.2);

      // Bębenek z odchyleniem
      ctx.fillStyle = '#64748b';
      ctx.fillRect(1.5 + cylSwing * 1.5, -3.2 + cylSwing * 3.5, 5.5, 4.8);
      ctx.fillStyle = '#334155';
      ctx.fillRect(2.5 + cylSwing * 1.5, -2.2 + cylSwing * 3.5, 3.5, 1.2);
      ctx.fillRect(2.5 + cylSwing * 1.5, -0.2 + cylSwing * 3.5, 3.5, 1.2);

      ctx.fillStyle = '#cbd5e1';
      ctx.fillRect(7.0, -2.4, 9.5, 2.6);
      ctx.fillStyle = '#64748b';
      ctx.fillRect(7.0, -3.4, 8.5, 1.0);

      ctx.fillStyle = '#475569';
      ctx.fillRect(-3.2, -3.8, 1.6, 2.2);
      ctx.fillStyle = '#f97316';
      ctx.fillRect(15.5, -3.6, 1.0, 1.4);

      if (p.muzzleFlashTimer > 0) {
        drawMuzzleFlash(ctx, hold.barrelLen || 27.40, hold.barrelOffsetY !== undefined ? hold.barrelOffsetY : 1.10, 14, false);
      }
    }
  } else if (weapon.id === 'SAWED_OFF') {
    // -------------------------------------------------------------
    // SAWED-OFF 12G DOUBLE-BARREL RENDERER
    // -------------------------------------------------------------
    const imgBody = getWeaponPartSprite('SAWED_OFF_BODY');
    const imgBarrels = getWeaponPartSprite('SAWED_OFF_BARRELS');

    if (imgBody && imgBody.complete && imgBody.naturalWidth > 0 &&
        imgBarrels && imgBarrels.complete && imgBarrels.naturalWidth > 0) {
      
      const s = 23.0 / 1160;
      const pvt = getWeaponSpritePivot('SAWED_OFF', hold.weight);
      const pivotSpriteX = pvt.x;
      const pivotSpriteY = pvt.y;

      ctx.save();
      ctx.scale(s, s);
      ctx.translate(-pivotSpriteX, -pivotSpriteY);

      // A. Drewniany zaokrąglony chwyt birdshead i stalowa baskila
      drawWeaponSprite(ctx, imgBody, 2, 2);

      // B. Skrócone podwójne lufy 12 Gauge z czółenkiem
      const isReloadBreak = p.isReloading && (p.reloadProgress > 0.2 && p.reloadProgress < 0.85);
      const breakAngle = (typeof hold.breakAngle === 'number') ? hold.breakAngle : (isReloadBreak ? 1.25 : 0.0);

      if (breakAngle > 0.01) {
        ctx.save();
        ctx.translate(510, 140);
        ctx.rotate(breakAngle);
        drawWeaponSprite(ctx, imgBarrels, -10, -130);

        // Odsłonięte komory nabojowe 12G z płytą wyrzutnika (ejector plate)
        ctx.fillStyle = '#0f172a';
        ctx.beginPath();
        ctx.arc(-2, -105, 12, 0, Math.PI * 2);
        ctx.arc(-2, -82, 12, 0, Math.PI * 2);
        ctx.fill();

        // Stalowa krawędź wyrzutnika
        ctx.fillStyle = '#94a3b8';
        ctx.fillRect(-10, -118, 5, 48);

        // Jeśli naboje zostały załadowane do komór (u >= 0.75), rysuj złote kryzy i spłonki w komorach
        const relProg = p.reloadProgress || (typeof hold.breakAngle === 'number' && hold.breakAngle > 0 ? (hold.heldMag ? 0.70 : 0.85) : 0);
        if (p.isReloading && relProg >= 0.75) {
          ctx.fillStyle = '#eab308'; // mosiężna kryza
          ctx.beginPath();
          ctx.arc(-2, -105, 10, 0, Math.PI * 2);
          ctx.arc(-2, -82, 10, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = '#78350f'; // miedziana spłonka
          ctx.beginPath();
          ctx.arc(-2, -105, 3.5, 0, Math.PI * 2);
          ctx.arc(-2, -82, 3.5, 0, Math.PI * 2);
          ctx.fill();
        }

        ctx.restore();
      } else {
        drawWeaponSprite(ctx, imgBarrels, 500, 10);
      }

      ctx.restore();

      // Dwa czerwone naboje śrutowe 12G trzymane w lewej dłoni podczas wprowadzania do komór
      if (hold.heldMag && hold.heldMag.type === 'SAWED_OFF_SHELLS') {
        ctx.save();
        ctx.translate(hold.heldMag.x, hold.heldMag.y);
        ctx.rotate(hold.heldMag.angle || 0);

        // Nabój 1 (górny): czerwony kartusz z mosiężną bazą i kryzą
        ctx.fillStyle = '#dc2626'; // czerwony plastikowy korpus
        ctx.fillRect(1.5, -3.8, 5.0, 2.0);
        ctx.fillStyle = '#eab308'; // mosiężna podstawa
        ctx.fillRect(-1.0, -3.8, 2.5, 2.0);
        ctx.fillStyle = '#ca8a04'; // kryza łuski
        ctx.fillRect(-1.5, -4.2, 0.6, 2.8);

        // Nabój 2 (dolny): równoległy nabój 12G
        ctx.fillStyle = '#dc2626';
        ctx.fillRect(1.5, -0.8, 5.0, 2.0);
        ctx.fillStyle = '#eab308';
        ctx.fillRect(-1.0, -0.8, 2.5, 2.0);
        ctx.fillStyle = '#ca8a04';
        ctx.fillRect(-1.5, -1.2, 0.6, 2.8);

        ctx.restore();
      }

      if (p.muzzleFlashTimer > 0) {
        drawMuzzleFlash(ctx, hold.barrelLen || 32.40, (typeof hold.barrelOffsetY === 'number') ? hold.barrelOffsetY : -1.00, 15, true);
      }
    } else {
      // Proceduralny fallback w trakcie ładowania assetów
      ctx.fillStyle = '#78350f';
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(-3.5, 6.5);
      ctx.lineTo(-0.8, 7.2);
      ctx.lineTo(2.8, 1.5);
      ctx.closePath();
      ctx.fill();

      ctx.fillStyle = '#475569';
      ctx.fillRect(-1.5, -2.5, 7.5, 4.2);

      const breakAngle = hold.breakAngle || 0;
      ctx.save();
      ctx.translate(6.0, -1.0);
      ctx.rotate(breakAngle);
      ctx.fillStyle = '#1e293b';
      ctx.fillRect(0, -1.8, 13.0, 3.8);
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(0, -0.2, 13.0, 0.8);
      ctx.fillStyle = '#000000';
      ctx.fillRect(13.0, -1.6, 0.8, 3.4);
      ctx.fillStyle = '#92400e';
      ctx.fillRect(0, 2.0, 7.0, 1.8);
      ctx.restore();

      if (hold.heldMag && hold.heldMag.type === 'SAWED_OFF_SHELLS') {
        ctx.save();
        ctx.translate(hold.heldMag.x, hold.heldMag.y);
        ctx.rotate(hold.heldMag.angle || 0);
        ctx.fillStyle = '#dc2626';
        ctx.fillRect(1.5, -3.8, 5.0, 2.0);
        ctx.fillRect(1.5, -0.8, 5.0, 2.0);
        ctx.fillStyle = '#eab308';
        ctx.fillRect(-1.0, -3.8, 2.5, 2.0);
        ctx.fillRect(-1.0, -0.8, 2.5, 2.0);
        ctx.restore();
      }

      if (p.muzzleFlashTimer > 0) {
        drawMuzzleFlash(ctx, hold.barrelLen || 32.40, (typeof hold.barrelOffsetY === 'number') ? hold.barrelOffsetY : -1.00, 15, true);
      }
    }
  } else if (weapon.id === 'RPG7') {
    // -------------------------------------------------------------
    // RPG-7 SHOULDER-FIRED ROCKET LAUNCHER RENDERER (MODULAR ROCKET & TUBE)
    // -------------------------------------------------------------
    const imgLauncher = getWeaponPartSprite('RPG7_BODY') || getWeaponPartSprite('RPG7');
    const imgRocket = getWeaponPartSprite('RPG7_ROCKET');
    if (imgLauncher && imgLauncher.complete && imgLauncher.naturalWidth > 0) {
      const s = 57.0 / 1302;
      const pvt = getWeaponSpritePivot('RPG7', hold.weight);
      const pivotSpriteX = pvt.x;
      const pivotSpriteY = pvt.y;

      const wepAmmo = (p.ammo && p.ammo.RPG7) ? p.ammo.RPG7 : null;
      const hasRocketLoaded = wepAmmo ? (wepAmmo.currentAmmo > 0) : true;
      const isReloading = !!(p.isReloading && (p.currentWeapon?.id === 'RPG7' || wepAmmo?.isReloading));
      const reloadProg = p.reloadProgress || 0;

      ctx.save();
      ctx.scale(s, s);
      ctx.translate(-pivotSpriteX, -pivotSpriteY);

      // 1. Głowica rakiety PG-7V: renderowana najpierw (pod lufą),
      // dzięki czemu wsuwany trzpień naturalnie chowa się W ŚRODKU stalowej rury!
      if (imgRocket && imgRocket.complete && imgRocket.naturalWidth > 0) {
        if (hasRocketLoaded && !isReloading) {
          drawWeaponSprite(ctx, imgRocket, 0, 0);
        } else if (isReloading) {
          const gripRocketX = 1170;
          const gripRocketY = 166;
          const handSprX = hold.leftHandLocal ? (pivotSpriteX + hold.leftHandLocal.x / s) : pivotSpriteX;
          const handSprY = hold.leftHandLocal ? (pivotSpriteY + hold.leftHandLocal.y / s) : pivotSpriteY;

          if (reloadProg >= 0.20 && reloadProg < 0.44) {
            // Faza 2: Ręka wyciąga rakietę z zasobnika za głową i niesie ją nad barkiem ku wylotowi lufy!
            const t = (reloadProg - 0.20) / 0.24;
            const sCurve = 0.5 - 0.5 * Math.cos(t * Math.PI);
            const tilt = (1.0 - sCurve) * (-0.52);

            ctx.save();
            ctx.translate(handSprX, handSprY);
            ctx.rotate(tilt);
            drawWeaponSprite(ctx, imgRocket, -gripRocketX, -gripRocketY);
            ctx.restore();
          } else if (reloadProg >= 0.44 && reloadProg < 0.80) {
            // Faza 3: Osiowe wsuwanie trzpienia rakiety w głąb rury (trzonek wchodzi w lufę)
            const t = (reloadProg - 0.44) / 0.36;
            const offsetX = (1.0 - t) * 178;
            const jiggleY = (t < 1.0) ? Math.sin(t * Math.PI * 6) * 0.8 : 0;
            ctx.save();
            ctx.translate(offsetX, jiggleY);
            drawWeaponSprite(ctx, imgRocket, 0, 0);
            ctx.restore();
          } else if (reloadProg >= 0.80) {
            // Faza 4 i 5: Rakieta w pełni osadzona i zaryglowana w gnieździe lufy
            drawWeaponSprite(ctx, imgRocket, 0, 0);
          }
        }
      }

      // 2. Rura wyrzutni (korpus) renderowana na wierzchu:
      // Opaque korpus zasłania chowany w lufie trzpień rakiety, a wylot lufy
      // eksponuje wysuwającą się głowicę PG-7V!
      drawWeaponSprite(ctx, imgLauncher, 0, 0);

      ctx.restore();

      if (p.muzzleFlashTimer > 0) {
        drawMuzzleFlash(ctx, hold.barrelLen || 32.00, (typeof hold.barrelOffsetY === 'number') ? hold.barrelOffsetY : -1.00, 22, true);
      }
    }
  } else if (weapon.id === 'FLAMETHROWER') {
    // -------------------------------------------------------------
    // TACTICAL M2 VULCAN FLAMETHROWER RENDERER (MODULAR BODY & CANISTER)
    // -------------------------------------------------------------
    const imgBody = getWeaponPartSprite('FLAMETHROWER_BODY') || getWeaponPartSprite('FLAMETHROWER');
    const imgCanister = getWeaponPartSprite('FLAMETHROWER_CANISTER');
    if (imgBody && imgBody.complete && imgBody.naturalWidth > 0) {
      const s = 48.0 / 1290;
      const pvt = getWeaponSpritePivot('FLAMETHROWER', hold.weight);
      const pivotSpriteX = pvt.x;
      const pivotSpriteY = pvt.y;

      const wepAmmo = (p.ammo && p.ammo.FLAMETHROWER) ? p.ammo.FLAMETHROWER : null;
      const isReloading = !!(p.isReloading && (p.currentWeapon?.id === 'FLAMETHROWER' || wepAmmo?.isReloading));

      ctx.save();
      ctx.scale(s, s);
      ctx.translate(-pivotSpriteX, -pivotSpriteY);

      // 1. Podwieszona butla paliwowa (gdy jest zamontowana w gnieździe broni)
      if (imgCanister && imgCanister.complete && imgCanister.naturalWidth > 0) {
        if (hold.isMagInGun !== false) {
          drawWeaponSprite(ctx, imgCanister, 0, 0);
        }
      }

      // 2. Korpus miotacza ognia (lufa, osłona termiczna, komora, kolba i chwyty)
      drawWeaponSprite(ctx, imgBody, 0, 0);

      ctx.restore();

      // 3. Butla paliwowa trzymana w dłoni podczas przeładowania (heldMag)
      if (imgCanister && imgCanister.complete && imgCanister.naturalWidth > 0 && hold.heldMag && hold.heldMag.type === 'FLAMETHROWER_CANISTER') {
        ctx.save();
        ctx.translate(hold.heldMag.x, hold.heldMag.y);
        ctx.rotate(hold.heldMag.angle || 0);
        ctx.scale(s, s);
        // Punkt chwytu dłoni na kołnierzu butli (750, 160)
        drawWeaponSprite(ctx, imgCanister, -750, -160);
        ctx.restore();
      }

      // Dokładna pozycja dyszy zapalnika na sprajcie flamethrower_body.png (x=1288, y=68.5) niezależnie od wagi marszu/celowania
      const nozzleX = (1288.0 - pivotSpriteX) * s;
      const nozzleY = (68.5 - pivotSpriteY) * s;

      // Pilot light / płomyk zapalnika na wylocie dyszy - widoczny gdy gracz trzyma broń i nie przeładowuje
      if (!isReloading) {
        drawPilotFlame(ctx, nozzleX, nozzleY, 0, 1);
      }
    } else {
      // Rezerwowy podglad proceduralny
      ctx.fillStyle = '#1e293b';
      ctx.fillRect(-6, -4, 34, 8);
      ctx.fillStyle = '#475569';
      ctx.fillRect(6, 2, 12, 6);
      ctx.fillStyle = '#f97316';
      ctx.fillRect(28, -3.5, 4, 3.5);
      drawPilotFlame(ctx, 32.0, -1.8, 0, 1);
    }
  } else if (weapon.id === 'MINIGUN') {
    // -------------------------------------------------------------
    // M134 VULCAN ROTARY MINIGUN (HD MODULAR BODY, 6 ROTATING BARRELS & HEAT)
    // -------------------------------------------------------------
    const pvt = getWeaponSpritePivot('MINIGUN', hold.weight);
    const drawn = drawMinigunModularSprite(
      ctx,
      p,
      53.0 / 1261,
      pvt.x,
      pvt.y,
      (typeof p.minigunBarrelPhase === 'number') ? p.minigunBarrelPhase : 0
    );

    if (drawn) {
      if (p.muzzleFlashTimer > 0) {
        const bLen = (typeof hold.barrelLen === 'number') ? hold.barrelLen : 50.0;
        const bOffY = (typeof hold.barrelOffsetY === 'number') ? hold.barrelOffsetY : 6.66;
        drawMuzzleFlash(ctx, bLen, bOffY, 14, false);
      }
    } else {
      // Rezerwowy podglad proceduralny podczas ładowania PNG
      ctx.fillStyle = '#1e293b';
      ctx.fillRect(-2, -3, 30, 8);
      ctx.fillStyle = '#475569';
      ctx.fillRect(28, -2, 20, 6);
    }
  } else if (weapon.id === 'KNIFE') {
    // -------------------------------------------------------------
    // M9 BAYONET COMBAT KNIFE RENDERER
    // -------------------------------------------------------------
    const imgKnife = getWeaponPartSprite('KNIFE');
    if (imgKnife && imgKnife.complete && imgKnife.naturalWidth > 0) {
      const s = 24.7 / 1275;
      const pvt = getWeaponSpritePivot('KNIFE', hold.weight);
      const pivotSpriteX = pvt.x;
      const pivotSpriteY = pvt.y;

      ctx.save();
      ctx.scale(s, s);
      ctx.translate(-pivotSpriteX, -pivotSpriteY);
      drawWeaponSprite(ctx, imgKnife, 2, 2);
      ctx.restore();
    } else {
      // Proceduralny fallback w trakcie ładowania assetów
      ctx.fillStyle = '#1c1917';
      ctx.fillRect(-4.0, -1.6, 5.0, 3.2);
      ctx.fillStyle = '#292524';
      ctx.fillRect(-3.0, -1.6, 1.0, 3.2);
      ctx.fillRect(-1.5, -1.6, 1.0, 3.2);

      ctx.fillStyle = '#64748b';
      ctx.fillRect(-5.2, -2.0, 1.2, 4.0);

      ctx.fillStyle = '#94a3b8';
      ctx.fillRect(1.0, -4.0, 1.5, 8.0);

      ctx.fillStyle = '#cbd5e1';
      ctx.beginPath();
      ctx.moveTo(2.5, -2.2);
      ctx.lineTo(16.5, -2.2);
      ctx.lineTo(19.5, 0.5);
      ctx.lineTo(15.5, 2.2);
      ctx.lineTo(2.5, 2.2);
      ctx.closePath();
      ctx.fill();

      ctx.fillStyle = '#475569';
      ctx.fillRect(4.5, -0.6, 9.0, 1.2);
      ctx.fillStyle = '#64748b';
      for (let s = 4; s < 12; s += 2) {
        ctx.fillRect(s, -3.0, 1.0, 0.9);
      }
    }
  } else if (weapon.id === 'MACHETE') {
    // -------------------------------------------------------------
    // TACTICAL KUKRI MACHETE RENDERER
    // -------------------------------------------------------------
    const imgMachete = getWeaponPartSprite('MACHETE');
    if (imgMachete && imgMachete.complete && imgMachete.naturalWidth > 0) {
      const s = 28.0 / 1242;
      const pvt = getWeaponSpritePivot('MACHETE', hold.weight);
      const pivotSpriteX = pvt.x;
      const pivotSpriteY = pvt.y;

      ctx.save();
      ctx.scale(s, s);
      ctx.translate(-pivotSpriteX, -pivotSpriteY);
      drawWeaponSprite(ctx, imgMachete, 2, 2);
      ctx.restore();
    } else {
      // Proceduralny fallback w trakcie ładowania assetów
      ctx.fillStyle = '#451a03';
      ctx.fillRect(-3.0, -1.5, 6.0, 3.0);
      ctx.fillStyle = '#78350f';
      ctx.fillRect(-4.0, -2.2, 1.2, 4.4);

      ctx.fillStyle = '#e2e8f0';
      ctx.beginPath();
      ctx.moveTo(3.0, -1.8);
      ctx.lineTo(14.0, -3.5);
      ctx.lineTo(24.0, 1.0);
      ctx.lineTo(18.0, 4.5);
      ctx.lineTo(8.0, 2.2);
      ctx.lineTo(3.0, 1.5);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#64748b';
      ctx.fillRect(5.0, -0.4, 11.0, 1.0);
    }
  } else if (weapon.id === 'AXE') {
    // -------------------------------------------------------------
    // TACTICAL TOMAHAWK AXE RENDERER
    // -------------------------------------------------------------
    const imgAxe = getWeaponPartSprite('AXE');
    if (imgAxe && imgAxe.complete && imgAxe.naturalWidth > 0) {
      const s = 19.5 / 1115;
      const pvt = getWeaponSpritePivot('AXE', hold.weight);
      const pivotSpriteX = pvt.x;
      const pivotSpriteY = pvt.y;

      ctx.save();
      ctx.scale(s, s);
      ctx.translate(-pivotSpriteX, -pivotSpriteY);
      drawWeaponSprite(ctx, imgAxe, 2, 2);
      ctx.restore();
    } else {
      // Proceduralny fallback w trakcie ładowania assetów
      ctx.fillStyle = '#27272a';
      ctx.fillRect(-4.0, -1.8, 16.0, 2.6);
      ctx.fillStyle = '#94a3b8';
      ctx.beginPath();
      ctx.moveTo(11.0, -7.0);
      ctx.lineTo(15.5, -5.5);
      ctx.lineTo(14.0, 6.5);
      ctx.lineTo(9.5, 5.0);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#64748b';
      ctx.beginPath();
      ctx.moveTo(10.0, -1.5);
      ctx.lineTo(5.5, -1.0);
      ctx.lineTo(10.0, 0.5);
      ctx.closePath();
      ctx.fill();
    }
  } else if (weapon.id === 'NANO_SABER') {
    // -------------------------------------------------------------
    // CYBERNETIC NANO-SABER (PLAZMOWE OSTRZE HIGH-TECH)
    // -------------------------------------------------------------
    ctx.save();
    // 1. Rekojeść kompozytowa
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(-4.0, -2.0, 9.0, 4.0);
    ctx.fillStyle = '#334155';
    ctx.fillRect(-2.5, -2.4, 6.0, 4.8);
    // Emiter plazmowy
    ctx.fillStyle = '#00e5ff';
    ctx.fillRect(4.5, -2.6, 2.0, 5.2);

    // 2. Energetyczne ostrze plazmowe
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';

    // Zewnętrzna poświata plazmowa (szeroka, bez rozmycia)
    ctx.fillStyle = 'rgba(0, 229, 255, 0.45)';
    ctx.beginPath();
    ctx.moveTo(6.0, -3.2);
    ctx.lineTo(32.0, -1.8);
    ctx.lineTo(38.0, 0.0);
    ctx.lineTo(32.0, 1.8);
    ctx.lineTo(6.0, 3.2);
    ctx.closePath();
    ctx.fill();

    // Wewnętrzny laser plazmowy
    ctx.fillStyle = '#38bdf8';
    ctx.beginPath();
    ctx.moveTo(6.5, -1.8);
    ctx.lineTo(31.0, -0.9);
    ctx.lineTo(36.5, 0.0);
    ctx.lineTo(31.0, 0.9);
    ctx.lineTo(6.5, 1.8);
    ctx.closePath();
    ctx.fill();

    // Przegrzany biały rdzeń
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.moveTo(7.0, -0.8);
    ctx.lineTo(33.0, 0.0);
    ctx.lineTo(7.0, 0.8);
    ctx.closePath();
    ctx.fill();

    ctx.restore();
    ctx.restore();
  }

  // Dynamiczne ociekanie krwią broni białej po zabójstwie wroga
  if (p.meleeBloodTimer > 0 && (weapon.id === 'KNIFE' || weapon.id === 'MACHETE' || weapon.id === 'AXE')) {
    drawWeaponBloodOverlay(ctx, weapon.id, p.meleeBloodTimer);
  }

  ctx.restore();
}

/**
 * Proceduralna powłoka ściekającej krwi na broni białej
 * Obejmuje nóż bojowy, maczetę kukri oraz toporek tomahawk.
 * Zapewnia głęboką barwę krwi, jaśniejsze świeże strugi na krawędziach tnących,
 * animowane krople wydłużające się i zwisające z ostrza oraz mokry połysk.
 */
export function drawWeaponBloodOverlay(ctx, weaponId, bloodTimer) {
  if (!ctx || !bloodTimer || bloodTimer <= 0) return;

  const alpha = bloodTimer > 90 ? 1.0 : Math.max(0, bloodTimer / 90.0);
  if (alpha <= 0.01) return;

  ctx.save();

  // Animacja fazy pulsowania i wydłużania kropel krwi wzdłuż krawędzi
  const t = (420 - bloodTimer) * 0.12;

  if (weaponId === 'KNIFE') {
    // 1. Warstwa bazowa zakrzepłej krwi na czubku i krawędzi tnącej
    ctx.fillStyle = `rgba(127, 29, 29, ${alpha * 0.92})`;
    ctx.beginPath();
    ctx.moveTo(8.0, 0.4);
    ctx.lineTo(16.5, -1.2);
    ctx.lineTo(19.8, 0.5);
    ctx.lineTo(16.0, 2.3);
    ctx.lineTo(7.5, 2.3);
    ctx.closePath();
    ctx.fill();

    // 2. Jaśniejszy strumień świeżej krwi wzdłuż krawędzi tnącej
    ctx.fillStyle = `rgba(185, 28, 28, ${alpha * 0.95})`;
    ctx.beginPath();
    ctx.moveTo(5.0, 1.2);
    ctx.lineTo(19.5, 0.5);
    ctx.lineTo(16.0, 2.3);
    ctx.lineTo(5.0, 2.3);
    ctx.closePath();
    ctx.fill();

    // 3. Rozbryzgi i plamy krwi na zbroczu i płazie noża
    ctx.fillStyle = `rgba(153, 27, 27, ${alpha * 0.85})`;
    ctx.beginPath();
    ctx.arc(6.5, -0.4, 1.2, 0, Math.PI * 2);
    ctx.arc(10.0, 0.2, 1.4, 0, Math.PI * 2);
    ctx.arc(13.5, -0.2, 1.1, 0, Math.PI * 2);
    ctx.arc(15.2, -1.0, 0.9, 0, Math.PI * 2);
    ctx.fill();

    // 4. Dyskretne mikrokrople na krawędzi tnącej
    ctx.fillStyle = `rgba(136, 19, 55, ${alpha * 0.95})`;
    ctx.beginPath();
    ctx.arc(19.2, 0.7, 0.45, 0, Math.PI * 2);
    ctx.arc(13.5, 2.3, 0.40, 0, Math.PI * 2);
    ctx.fill();

    // 5. Mokry połysk (mokra lśniąca krew)
    ctx.strokeStyle = `rgba(254, 202, 202, ${alpha * 0.55})`;
    ctx.lineWidth = 0.6;
    ctx.beginPath();
    ctx.moveTo(9.0, 1.8);
    ctx.lineTo(18.0, 0.8);
    ctx.stroke();

  } else if (weaponId === 'MACHETE') {
    // 1. Warstwa krwi na zakrzywionym brzuścu i szpicu kukri
    ctx.fillStyle = `rgba(127, 29, 29, ${alpha * 0.94})`;
    ctx.beginPath();
    ctx.moveTo(8.9, 0.3);
    ctx.lineTo(15.9, -2.2);
    ctx.lineTo(26.1, 0.3);
    ctx.lineTo(20.4, 4.0);
    ctx.lineTo(12.9, 2.5);
    ctx.lineTo(8.9, 1.1);
    ctx.closePath();
    ctx.fill();

    // 2. Świeża krew wzdłuż najbardziej tnącej części brzuśca
    ctx.fillStyle = `rgba(185, 28, 28, ${alpha * 0.95})`;
    ctx.beginPath();
    ctx.moveTo(11.9, 1.5);
    ctx.lineTo(25.9, 0.3);
    ctx.lineTo(20.1, 3.9);
    ctx.lineTo(14.9, 3.1);
    ctx.closePath();
    ctx.fill();

    // 3. Zakrzepłe smugi i rozbryzgi wzdłuż głowni
    ctx.fillStyle = `rgba(153, 27, 27, ${alpha * 0.88})`;
    ctx.beginPath();
    ctx.arc(10.4, -0.2, 1.4, 0, Math.PI * 2);
    ctx.arc(14.4, 0.1, 1.6, 0, Math.PI * 2);
    ctx.arc(17.9, 0.8, 1.8, 0, Math.PI * 2);
    ctx.arc(22.4, -0.2, 1.2, 0, Math.PI * 2);
    ctx.fill();

    // 4. Dyskretne mikrokrople na brzuścu kukri
    ctx.fillStyle = `rgba(136, 19, 55, ${alpha * 0.95})`;
    ctx.beginPath();
    ctx.arc(19.9, 3.9, 0.50, 0, Math.PI * 2);
    ctx.arc(25.7, 0.5, 0.45, 0, Math.PI * 2);
    ctx.fill();

    // 5. Mokry refleks świetlny na powierzchni krwi
    ctx.strokeStyle = `rgba(254, 202, 202, ${alpha * 0.55})`;
    ctx.lineWidth = 0.7;
    ctx.beginPath();
    ctx.moveTo(12.9, 1.8);
    ctx.quadraticCurveTo(17.9, 3.1, 24.4, 0.5);
    ctx.stroke();

  } else if (weaponId === 'AXE') {
    // 1. Głęboka, zakrzepła krew na całym stalowym ostrzu tomahawka (axe bit & beard)
    ctx.fillStyle = `rgba(127, 29, 29, ${alpha * 0.94})`;
    ctx.beginPath();
    ctx.moveTo(11.16, 3.34); // szpic brody siekiery
    ctx.quadraticCurveTo(12.4, 4.05, 13.93, 4.25); // dół łuku ostrza
    ctx.quadraticCurveTo(14.8, 4.18, 15.52, 3.97); // czubek przedni (toe)
    ctx.lineTo(15.15, 2.30); // przednia krawędź głowicy
    ctx.lineTo(13.50, 2.10); // płaz/policzek głowicy
    ctx.quadraticCurveTo(12.2, 2.75, 11.16, 3.34); // gardziel pod brodą
    ctx.closePath();
    ctx.fill();

    // 2. Krew na górnym szpicu/kolcu tomahawka (top armor-piercing spike)
    ctx.fillStyle = `rgba(127, 29, 29, ${alpha * 0.92})`;
    ctx.beginPath();
    ctx.moveTo(13.75, -3.53); // szpic kolca
    ctx.lineTo(14.90, -1.50); // prawy bok kolca
    ctx.lineTo(13.95, -1.50); // lewy bok kolca
    ctx.closePath();
    ctx.fill();

    // 3. Świeża krew wzdłuż samej krawędzi tnącej (bright arterial cutting bevel)
    ctx.fillStyle = `rgba(185, 28, 28, ${alpha * 0.96})`;
    ctx.beginPath();
    ctx.moveTo(11.16, 3.34);
    ctx.quadraticCurveTo(12.4, 4.05, 13.93, 4.25);
    ctx.quadraticCurveTo(14.8, 4.18, 15.52, 3.97);
    ctx.lineTo(15.35, 3.50);
    ctx.quadraticCurveTo(14.7, 3.82, 13.93, 3.90);
    ctx.quadraticCurveTo(12.5, 3.75, 11.45, 3.10);
    ctx.closePath();
    ctx.fill();

    // Świeża krew na czubku górnego kolca
    ctx.fillStyle = `rgba(185, 28, 28, ${alpha * 0.96})`;
    ctx.beginPath();
    ctx.moveTo(13.75, -3.53);
    ctx.lineTo(14.45, -2.50);
    ctx.lineTo(13.95, -2.50);
    ctx.closePath();
    ctx.fill();

    // 4. Rozbryzgi i plamy krwi na policzku i oku głowicy (blood splatters on cheek)
    ctx.fillStyle = `rgba(153, 27, 27, ${alpha * 0.88})`;
    ctx.beginPath();
    ctx.arc(13.50, 2.00, 0.85, 0, Math.PI * 2);
    ctx.arc(14.25, 1.35, 0.65, 0, Math.PI * 2);
    ctx.arc(14.65, 2.70, 0.75, 0, Math.PI * 2);
    ctx.arc(12.75, 2.55, 0.60, 0, Math.PI * 2);
    ctx.arc(14.15, -0.65, 0.70, 0, Math.PI * 2);
    ctx.fill();

    // 5. Dyskretne mikrokrople zakrzepłej krwi na krawędzi (napięcie powierzchniowe na stali)
    ctx.fillStyle = `rgba(136, 19, 55, ${alpha * 0.95})`;
    ctx.beginPath();
    ctx.arc(11.16, 3.34, 0.45, 0, Math.PI * 2);
    ctx.arc(13.93, 4.25, 0.50, 0, Math.PI * 2);
    ctx.arc(15.50, 3.97, 0.40, 0, Math.PI * 2);
    ctx.fill();

    // 6. Mokry połysk wzdłuż łuku krawędzi rąbiącej
    ctx.strokeStyle = `rgba(254, 202, 202, ${alpha * 0.55})`;
    ctx.lineWidth = 0.6;
    ctx.beginPath();
    ctx.moveTo(11.45, 3.45);
    ctx.quadraticCurveTo(12.6, 3.95, 13.93, 4.15);
    ctx.quadraticCurveTo(14.8, 4.08, 15.35, 3.90);
    ctx.stroke();

    // Połysk na kolcu
    ctx.beginPath();
    ctx.moveTo(13.80, -3.40);
    ctx.lineTo(14.30, -2.20);
    ctx.stroke();
  }

  ctx.restore();
}

function drawMuzzleFlash(ctx, mx, my, size, isShotgun) {
  ctx.save();
  ctx.translate(mx, my);

  // Zewnętrzny obłok żaru (zastępuje ciężki shadowBlur)
  ctx.fillStyle = 'rgba(251, 146, 60, 0.35)';
  ctx.beginPath();
  ctx.moveTo(0, -size * 0.55);
  ctx.lineTo(size * 1.2, -size * 0.22);
  ctx.lineTo(size * 1.6, 0);
  ctx.lineTo(size * 1.2, size * 0.22);
  ctx.lineTo(0, size * 0.55);
  ctx.lineTo(size * 0.35, 0);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = '#f97316';
  ctx.beginPath();
  ctx.moveTo(0, -size * 0.35);
  ctx.lineTo(size * 0.9, -size * 0.15);
  ctx.lineTo(size * 1.3, 0);
  ctx.lineTo(size * 0.9, size * 0.15);
  ctx.lineTo(0, size * 0.35);
  ctx.lineTo(size * 0.25, 0);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = '#facc15';
  ctx.beginPath();
  ctx.moveTo(0, -size * 0.5);
  ctx.lineTo(size * 0.7, 0);
  ctx.lineTo(0, size * 0.5);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(2, 0, size * 0.22, 0, Math.PI * 2);
  ctx.fill();

  ctx.restore();
}

function drawSniperMuzzleFlash(ctx, mx, my, size) {
  ctx.save();
  ctx.translate(mx, my);

  // Zewnętrzna poświata energii balistycznej (zastępuje shadowBlur)
  ctx.fillStyle = 'rgba(56, 189, 248, 0.30)';
  ctx.beginPath();
  ctx.moveTo(0, -size * 0.55);
  ctx.lineTo(size * 1.4, -size * 0.18);
  ctx.lineTo(size * 1.9, 0);
  ctx.lineTo(size * 1.4, size * 0.18);
  ctx.lineTo(0, size * 0.55);
  ctx.lineTo(size * 0.4, 0);
  ctx.closePath();
  ctx.fill();

  // Potężny błysk centralny z lufy .50 BMG
  ctx.fillStyle = '#f97316';
  ctx.beginPath();
  ctx.moveTo(0, -size * 0.35);
  ctx.lineTo(size * 1.1, -size * 0.12);
  ctx.lineTo(size * 1.6, 0);
  ctx.lineTo(size * 1.1, size * 0.12);
  ctx.lineTo(0, size * 0.35);
  ctx.lineTo(size * 0.3, 0);
  ctx.closePath();
  ctx.fill();

  // Wyrzut płomienia i gazów w bok/tył ze szczelin hamulca wylotowego (Muzzle brake side vents)
  ctx.fillStyle = '#fb923c';
  ctx.beginPath();
  ctx.moveTo(-2, -2);
  ctx.lineTo(-size * 0.45, -size * 0.65);
  ctx.lineTo(-size * 0.15, -size * 0.4);
  ctx.closePath();
  ctx.fill();

  ctx.beginPath();
  ctx.moveTo(-2, 2);
  ctx.lineTo(-size * 0.45, size * 0.65);
  ctx.lineTo(-size * 0.15, size * 0.4);
  ctx.closePath();
  ctx.fill();

  // Biały rdzeń wybuchu
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(2, 0, size * 0.26, 0, Math.PI * 2);
  ctx.fill();

  ctx.restore();
}

