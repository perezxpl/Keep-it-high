// =========================================================================
// JS/PLAYER/MARKER.JS - TAKTYCZNY ZNACZNIK NAD GŁOWĄ GRACZA
// Wyrazisty błękitny trójkąt wskazujący na postać gracza (brak napisów)
// Płynna lewitacja, czarny kontrastowy obrys i neonowy blask
// =========================================================================

/**
 * Renderuje błękitny trójkąt wskazujący na postać lokalnego gracza
 * @param {CanvasRenderingContext2D} ctx
 * @param {object} player - instancja gracza lokalnego
 */
const _markerGradCache = new WeakMap();
const _MARKER_REFLECT_COL = 'rgba(255, 255, 255, 0.75)';

function getMarkerGrad(ctx, triH) {
  let grad = _markerGradCache.get(ctx);
  if (!grad) {
    grad = ctx.createLinearGradient(0, -triH, 0, 0);
    grad.addColorStop(0.0, '#38bdf8');
    grad.addColorStop(0.5, '#00f0ff');
    grad.addColorStop(1.0, '#0284c7');
    _markerGradCache.set(ctx, grad);
  }
  return grad;
}

export function drawPlayerMarker(ctx, player) {
  if (!ctx || !player || player.isDead || player._isCreatorPreview) return;
  if (player.isGibbed || (player.acidDeath && player.acidDeath.dissolved)) return;

  const headX = (player.head && typeof player.head.x === 'number')
    ? player.head.x
    : (player.x + (player.w || 26) * 0.5);

  const headY = (player.head && typeof player.head.y === 'number')
    ? player.head.y
    : player.y;

  if (!Number.isFinite(headX) || !Number.isFinite(headY)) return;

  // Organiczna, płynna lewitacja (delikatne unoszenie góra-dół w zakresie 2px)
  const bob = Math.sin(performance.now() * 0.007) * 2.0;

  // Pozycja czubka trójkąta (dolny wierzchołek skierowany bezpośrednio na hełm/głowę)
  const tipX = headX;
  const tipY = headY - 14 + bob;
  if (!Number.isFinite(tipX) || !Number.isFinite(tipY)) return;

  const halfW = 6.5;
  const triH = 9.5;

  ctx.save();
  try {
    ctx.translate(tipX, tipY);
    // 1. Błękitny gradient wertykalny z cache (bez alokacji shaderow co klatke)
    ctx.fillStyle = getMarkerGrad(ctx, triH);

    // 2. Ścieżka trójkąta wskazującego w dół na gracza
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(-halfW, -triH);
    ctx.lineTo(halfW, -triH);
    ctx.closePath();
    ctx.fill();

    // 3. Kontrastowy ciemny obrys zapewniający doskonałą czytelność na każdym tle areny
    ctx.strokeStyle = '#050810';
    ctx.lineWidth = 1.4;
    ctx.lineJoin = 'round';
    ctx.stroke();

    // 4. Wewnętrzny subtelny refleks świetlny na górnej krawędzi
    ctx.beginPath();
    ctx.moveTo(-halfW + 1.2, -triH + 1.0);
    ctx.lineTo(halfW - 1.2, -triH + 1.0);
    ctx.strokeStyle = _MARKER_REFLECT_COL;
    ctx.lineWidth = 1.0;
    ctx.stroke();
  } catch (_) {
    // Bezpieczne wygaszenie ewentualnego błędu bez przerywania pętli gry
  } finally {
    ctx.restore();
  }
}
