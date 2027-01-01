// =========================================================================
// ARENAS/ARENA4/TOPEDGEHUD.JS - WSKAZNIK KIERUNKOWY PRZY GORNEJ KRAWEDZI
// Lekka strzalka HUD wskazujaca zywe postacie ponad gorna krawedzia ekranu
// na Arenie 4. ZERO shadowBlur, ZERO gradientow, ZERO alokacji na klatke.
// ZERO EMOJIS.
// =========================================================================

import { isDeathmatchFFA } from '../../deathmatch/state.js';

const _arrowLayoutScratch = {
  visible: false,
  screenX: 0,
  tipY: 0,
  baseY: 0,
  halfW: 7,
  height: 10,
  avoidingTopBar: false
};

/**
 * Oblicza pozycje ekranowa strzalki przy gornej krawedzi dla encji ponad kadrem.
 * Zapisuje wynik w przekazanym obiekcie out (zero alokacji).
 */
export function computeTopEdgeArrowLayout(entity, screenW, camX, camY, zoom, isMobile = false, out = _arrowLayoutScratch) {
  out.visible = false;
  if (!entity || entity.isDead || !(screenW > 0) || !(zoom > 0)) return out;
  const ex = entity.x;
  const ey = entity.y;
  if (typeof ex !== 'number' || typeof ey !== 'number' || !Number.isFinite(ex) || !Number.isFinite(ey)) {
    return out;
  }
  if (!Number.isFinite(camX) || !Number.isFinite(camY)) return out;

  // Postac jest ponad widoczna gorna krawedzia ekranu (ey < camY)
  if (ey >= camY) return out;

  const ew = (typeof entity.w === 'number' && Number.isFinite(entity.w)) ? entity.w : 24;
  const rawScreenX = ((ex + ew * 0.5) - camX) * zoom;
  const sidePad = isMobile ? 26 : 32;
  const maxScreenX = Math.max(sidePad, screenW - sidePad);
  const clampedX = rawScreenX < sidePad ? sidePad : (rawScreenX > maxScreenX ? maxScreenX : rawScreenX);

  // Ominiecie centralnego paska wyniku/czasu (DM/TDM: 240x26 @ y=6 mobile, 330x33 @ y=8 desktop)
  const avoidHalfW = isMobile ? 128 : 174;
  const centerX = screenW * 0.5;
  const avoidingTopBar = Math.abs(clampedX - centerX) < avoidHalfW;
  const tipY = avoidingTopBar ? (isMobile ? 38 : 47) : (isMobile ? 8 : 10);
  const height = isMobile ? 10 : 12;

  out.visible = true;
  out.screenX = clampedX;
  out.tipY = tipY;
  out.baseY = tipY + height;
  out.halfW = isMobile ? 7 : 8;
  out.height = height;
  out.avoidingTopBar = avoidingTopBar;
  return out;
}

function resolveArrowColor(entity, localPlayer, isFfa) {
  if (entity === localPlayer) return '#facc15';
  if (!isFfa && localPlayer && entity.team && localPlayer.team && entity.team === localPlayer.team) {
    return '#38bdf8';
  }
  return '#ef4444';
}

/**
 * Rysuje kompaktowe strzalki skierowane w gore dla zywych postaci ponad kadrem na ARENA_4.
 * Brak shadowBlur, brak gradientow, brak ctx.filter, zero alokacji w petli klatki.
 */
export function drawArena4TopEdgeArrows(ctx, screenW, screenH, camX, camY, zoom, combatants, localPlayer = null, isMobile = false) {
  if (!ctx || !Array.isArray(combatants) || combatants.length === 0) return 0;
  if (!(screenW > 0) || !(screenH > 0) || !(zoom > 0)) return 0;

  const isFfa = (typeof isDeathmatchFFA === 'function') ? isDeathmatchFFA() : false;
  let drawn = 0;

  ctx.save();
  ctx.shadowBlur = 0;
  ctx.globalAlpha = 0.94;
  ctx.lineWidth = 1.6;
  ctx.strokeStyle = '#090d16';
  ctx.lineJoin = 'miter';

  // Najpierw pozostale postacie, a na koncu lokalny gracz (zawsze na wierzchu)
  for (let pass = 0; pass < 2; pass++) {
    for (let i = 0; i < combatants.length; i++) {
      const entity = combatants[i];
      if (!entity || entity.isDead) continue;
      const isLocal = (entity === localPlayer);
      if ((pass === 0 && isLocal) || (pass === 1 && !isLocal)) continue;

      const layout = computeTopEdgeArrowLayout(entity, screenW, camX, camY, zoom, isMobile, _arrowLayoutScratch);
      if (!layout.visible) continue;

      const sx = layout.screenX;
      const tipY = layout.tipY;
      const baseY = layout.baseY;
      const hw = isLocal ? (layout.halfW + 1.5) : layout.halfW;
      const h = isLocal ? (layout.height + 2) : layout.height;
      const notchY = tipY + h * 0.72;
      const endY = tipY + h;

      ctx.fillStyle = resolveArrowColor(entity, localPlayer, isFfa);
      ctx.beginPath();
      ctx.moveTo(sx, tipY);
      ctx.lineTo(sx + hw, endY);
      ctx.lineTo(sx, notchY);
      ctx.lineTo(sx - hw, endY);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Krotki wspornik / grot wewnetrzny dla lokalnego gracza (czytelny nad kazdym tlem)
      if (isLocal) {
        ctx.strokeStyle = '#090d16';
        ctx.fillStyle = '#fef9c3';
        ctx.beginPath();
        ctx.moveTo(sx, tipY + 2.5);
        ctx.lineTo(sx + hw * 0.36, notchY - 0.5);
        ctx.lineTo(sx - hw * 0.36, notchY - 0.5);
        ctx.closePath();
        ctx.fill();
      }
      drawn++;
    }
  }

  ctx.restore();
  return drawn;
}
