// =========================================================================
// UI/ACTIONBUTTONRENDERER.JS - RENDEROWANIE PRZECIAGALNEGO PRZYCISKU AKCJI
// Industrial Hazard style: zero shadowBlur, zero ctx.filter, zero alokacji canvas.
// Stany: ROLL (Tap ziemia), PRONE (Tap kucanie), STAND (Tap lezenie),
//        DASH (Tap lot), KICK (#FF8A00 drag->release), TURBO (Hold lot), CANCEL.
// =========================================================================

const HAZARD_ORANGE = '#FF8A00';
const TURBO_CYAN = '#38BDF8';

export function drawDynamicActionSymbol(ctx, mode, cx, cy, isPressed, player, visualState = {}) {
  ctx.save();
  ctx.translate(cx, cy);

  const isArmedKick = visualState.gestureState === 'ARMED_KICK';
  const isHoldingTurbo = visualState.gestureState === 'HOLDING_TURBO';
  const isCancelled = visualState.gestureState === 'CANCELLED_DRAG';
  const isDisabled = Boolean(visualState.disabled);

  let mainColor = isPressed ? 'rgba(255, 255, 255, 0.88)' : 'rgba(255, 255, 255, 0.54)';
  let faintColor = isPressed ? 'rgba(255, 255, 255, 0.50)' : 'rgba(255, 255, 255, 0.28)';
  if (isArmedKick) {
    mainColor = HAZARD_ORANGE;
    faintColor = 'rgba(255, 138, 0, 0.55)';
  } else if (isHoldingTurbo) {
    mainColor = TURBO_CYAN;
    faintColor = 'rgba(56, 189, 248, 0.55)';
  } else if (isCancelled || isDisabled) {
    mainColor = 'rgba(148, 163, 184, 0.45)';
    faintColor = 'rgba(148, 163, 184, 0.22)';
  }

  ctx.shadowColor = 'transparent';
  ctx.shadowBlur = 0;
  ctx.strokeStyle = mainColor;
  ctx.fillStyle = mainColor;
  ctx.lineWidth = 2.0;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  const drawLabel = (txt, yOff = 10.5) => {
    ctx.font = '800 7.5px Rajdhani, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(txt, 0, yOff);
  };

  if (isCancelled) {
    ctx.beginPath();
    ctx.moveTo(-5, -8);
    ctx.lineTo(5, 2);
    ctx.moveTo(5, -8);
    ctx.lineTo(-5, 2);
    ctx.stroke();
    drawLabel('CANCEL');
  } else if (isHoldingTurbo) {
    ctx.beginPath();
    ctx.moveTo(-6, -2);
    ctx.lineTo(0, -9);
    ctx.lineTo(6, -2);
    ctx.moveTo(-4, 3);
    ctx.lineTo(0, -2);
    ctx.lineTo(4, 3);
    ctx.stroke();
    drawLabel('TURBO');
  } else if (isArmedKick || mode === 'KICK') {
    ctx.beginPath();
    ctx.arc(-4, -8, 2.3, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(-3, -5);
    ctx.lineTo(-1, 0);
    ctx.lineTo(-4, 5);
    ctx.moveTo(-1, 0);
    ctx.lineTo(5, -3);
    ctx.lineTo(9, -4);
    ctx.stroke();
    ctx.strokeStyle = faintColor;
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.arc(0, -2, 10, -0.65, 0.15);
    ctx.stroke();
    drawLabel('KICK');
  } else if (mode === 'PRONE') {
    const pFacing = player ? (player.facing || 1) : 1;
    ctx.beginPath();
    ctx.arc(pFacing * 6, -3, 2.3, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(pFacing * 3, -1);
    ctx.lineTo(-pFacing * 8, -1);
    ctx.stroke();
    ctx.strokeStyle = faintColor;
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(-10, 2);
    ctx.lineTo(10, 2);
    ctx.stroke();
    drawLabel('PRONE');
  } else if (mode === 'STAND') {
    ctx.beginPath();
    ctx.arc(0, -8, 2.3, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(0, -5);
    ctx.lineTo(0, 3);
    ctx.stroke();
    ctx.strokeStyle = faintColor;
    ctx.beginPath();
    ctx.moveTo(-5, -2);
    ctx.lineTo(0, -7);
    ctx.lineTo(5, -2);
    ctx.stroke();
    drawLabel('STAND');
  } else if (mode === 'JUKE' || mode === 'DASH') {
    ctx.beginPath();
    ctx.moveTo(-7, -8);
    ctx.lineTo(-1, -3);
    ctx.lineTo(-7, 2);
    ctx.moveTo(0, -8);
    ctx.lineTo(6, -3);
    ctx.lineTo(0, 2);
    ctx.stroke();
    drawLabel('DASH');
  } else if (mode === 'ROLL') {
    // Ikona zwinietego przewrotu (okragla strzalka obrotu 360)
    const dir = (player && player.facing < 0) ? -1 : 1;
    ctx.save();
    ctx.scale(dir, 1);
    ctx.beginPath();
    ctx.arc(0, -3, 6.2, -Math.PI * 0.85, Math.PI * 0.68, false);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(-1.2, 3.2);
    ctx.lineTo(-5.8, 2.8);
    ctx.lineTo(-3.2, -1.0);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
    drawLabel('ROLL');
  }

  ctx.restore();
}

export function drawActionButton(ctx, pAction, player, timeMs) {
  if (!pAction || !(pAction.x > 0)) return;

  const isPressed = Boolean(pAction.active);
  const gState = pAction.gestureState || 'IDLE';
  const isArmedKick = gState === 'ARMED_KICK';
  const isHoldingTurbo = gState === 'HOLDING_TURBO';
  const isCancelled = gState === 'CANCELLED_DRAG';
  const mode = pAction.currentMode || 'ROLL';
  const cdRatio = Math.max(0, Math.min(1, pAction.cooldownRatio || 0));

  const bx = pAction.x;
  const by = pAction.y;
  const r = pAction.r || 27;
  const kx = bx + (pAction.knobOffsetX || 0);
  const ky = by + (pAction.knobOffsetY || 0);

  // Strefa bazowa przycisku (pierścień zewnętrzny zostaje na miejscu, gdy gałka się przesuwa)
  ctx.beginPath();
  ctx.arc(bx, by, r, 0, Math.PI * 2);
  ctx.fillStyle = isArmedKick
    ? 'rgba(255, 138, 0, 0.14)'
    : (isHoldingTurbo
      ? 'rgba(56, 189, 248, 0.12)'
      : (isPressed ? 'rgba(255, 255, 255, 0.16)' : 'rgba(15, 23, 42, 0.28)'));
  ctx.fill();

  // Zewnętrzny pierścień (Dual-Stroke / Dark Halo + kolor stanu)
  ctx.strokeStyle = isArmedKick ? 'rgba(0, 0, 0, 0.52)' : (isPressed ? 'rgba(0, 0, 0, 0.42)' : 'rgba(0, 0, 0, 0.26)');
  ctx.lineWidth = isArmedKick ? 3.8 : (isPressed ? 3.3 : 2.5);
  ctx.stroke();

  if (isArmedKick) {
    ctx.strokeStyle = HAZARD_ORANGE;
    ctx.lineWidth = 2.4;
  } else if (isHoldingTurbo) {
    const pulse = 0.65 + 0.30 * Math.sin((timeMs || 0) * 0.015);
    ctx.strokeStyle = `rgba(56, 189, 248, ${pulse.toFixed(2)})`;
    ctx.lineWidth = 2.2;
  } else if (isCancelled) {
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.38)';
    ctx.lineWidth = 1.4;
  } else {
    ctx.strokeStyle = isPressed ? 'rgba(255, 255, 255, 0.48)' : 'rgba(255, 255, 255, 0.22)';
    ctx.lineWidth = isPressed ? 1.6 : 1.1;
  }
  ctx.stroke();

  // Wskaźnik strefy anulowania podczas uzbrojonego przeciągnięcia
  if (isArmedKick || isCancelled) {
    ctx.beginPath();
    ctx.arc(bx, by, 14, 0, Math.PI * 2);
    ctx.strokeStyle = isCancelled ? 'rgba(248, 113, 113, 0.55)' : 'rgba(255, 255, 255, 0.22)';
    ctx.lineWidth = 1.2;
    ctx.stroke();

    // Linka łącząca środek przycisku z przesuniętą gałką
    ctx.beginPath();
    ctx.moveTo(bx, by);
    ctx.lineTo(kx, ky);
    ctx.strokeStyle = isArmedKick ? 'rgba(255, 138, 0, 0.65)' : 'rgba(148, 163, 184, 0.35)';
    ctx.lineWidth = 2.0;
    ctx.stroke();
  }

  // Wewnętrzny pierścień gałki
  ctx.beginPath();
  ctx.arc(kx, ky, r - 4, 0, Math.PI * 2);
  ctx.fillStyle = isArmedKick ? 'rgba(255, 138, 0, 0.16)' : (isPressed ? 'rgba(255, 255, 255, 0.08)' : 'rgba(255, 255, 255, 0.03)');
  ctx.fill();
  ctx.strokeStyle = isArmedKick ? 'rgba(255, 138, 0, 0.85)' : (isPressed ? 'rgba(255, 255, 255, 0.22)' : 'rgba(255, 255, 255, 0.10)');
  ctx.lineWidth = isArmedKick ? 1.6 : 1.0;
  ctx.stroke();

  // Subtelna wskazówka przeciągnięcia (drag-to-kick chevron) nad przyciskiem w stanie spoczynku
  if (!isPressed && !isArmedKick && !isCancelled && !isHoldingTurbo) {
    ctx.beginPath();
    ctx.moveTo(bx - 4, by - r - 3.5);
    ctx.lineTo(bx, by - r - 7.0);
    ctx.lineTo(bx + 4, by - r - 3.5);
    ctx.strokeStyle = 'rgba(255, 138, 0, 0.45)';
    ctx.lineWidth = 1.4;
    ctx.stroke();
  }

  // Symbol + etykieta wewnątrz gałki (podąża za palcem podczas przeciągania)
  drawDynamicActionSymbol(ctx, mode, kx, ky, isPressed, player, {
    gestureState: gState,
    disabled: Boolean(pAction.disabled)
  });

  // Łuk cooldownu (ROLL na ziemi / DASH w locie)
  if (!isArmedKick && !isHoldingTurbo && cdRatio > 0) {
    ctx.beginPath();
    ctx.arc(bx, by, r - 1.5, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * (1 - cdRatio));
    ctx.strokeStyle = (mode === 'JUKE' || mode === 'DASH')
      ? 'rgba(56, 189, 248, 0.72)'
      : 'rgba(255, 138, 0, 0.72)';
    ctx.lineWidth = 2.2;
    ctx.stroke();
  }
}
