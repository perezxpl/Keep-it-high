// =========================================================================
// JS/MENUSHOWCASEGLITCH.JS - TAKTYCZNE ZACIECIE EKRANU PRZY ZMIANIE MAPY W MENU
// Efekt: micro-stutter freeze + poziome rozwarstwienie (slice tear) +
// aberracja chromatyczna RGB + skanlinie CRT i krotkie zerwanie sygnalu.
// WYDAJNOSC 60 FPS MOBILE: ZERO ctx.shadowBlur, ZERO ctx.filter, ZERO alokacji w draw()
// =========================================================================

const glitchRuntime = {
  freezeCanvas: null,
  freezeCtx: null,
  freezeW: 0,
  freezeH: 0,
  capturedPhase: 'NONE',
  captureStage: 0,
  seed: 1
};

// Pre-alokowane pasma zaciecia (zero alokacji per frame)
const SLICE_BANDS = Object.freeze([
  Object.freeze({ y0: 0.00, y1: 0.11, dir: 1, amp: 0.72, jitterY: 0.12 }),
  Object.freeze({ y0: 0.11, y1: 0.21, dir: -1, amp: 1.05, jitterY: -0.18 }),
  Object.freeze({ y0: 0.21, y1: 0.34, dir: 1, amp: 0.54, jitterY: 0.08 }),
  Object.freeze({ y0: 0.34, y1: 0.45, dir: -1, amp: 1.24, jitterY: 0.22 }),
  Object.freeze({ y0: 0.45, y1: 0.58, dir: 1, amp: 0.88, jitterY: -0.14 }),
  Object.freeze({ y0: 0.58, y1: 0.69, dir: -1, amp: 1.15, jitterY: 0.16 }),
  Object.freeze({ y0: 0.69, y1: 0.82, dir: 1, amp: 0.66, jitterY: -0.10 }),
  Object.freeze({ y0: 0.82, y1: 0.91, dir: -1, amp: 1.02, jitterY: 0.14 }),
  Object.freeze({ y0: 0.91, y1: 1.00, dir: 1, amp: 0.60, jitterY: -0.08 })
]);

function pseudoRand(n) {
  const x = Math.sin(n * 127.1 + 311.7) * 43758.5453123;
  return x - Math.floor(x);
}

function ensureFreezeBuffer(srcCanvas) {
  if (typeof document === 'undefined' || !srcCanvas) return null;
  const w = Math.max(1, srcCanvas.width | 0);
  const h = Math.max(1, srcCanvas.height | 0);
  if (!glitchRuntime.freezeCanvas) {
    glitchRuntime.freezeCanvas = document.createElement('canvas');
    glitchRuntime.freezeCtx = glitchRuntime.freezeCanvas.getContext('2d');
  }
  if (!glitchRuntime.freezeCtx) return null;
  if (glitchRuntime.freezeW !== w || glitchRuntime.freezeH !== h) {
    glitchRuntime.freezeCanvas.width = w;
    glitchRuntime.freezeCanvas.height = h;
    glitchRuntime.freezeW = w;
    glitchRuntime.freezeH = h;
  }
  return glitchRuntime.freezeCanvas;
}

function captureCanvasIntoFreeze(srcCanvas) {
  const buf = ensureFreezeBuffer(srcCanvas);
  if (!buf || !glitchRuntime.freezeCtx || !srcCanvas) return false;
  try {
    glitchRuntime.freezeCtx.setTransform(1, 0, 0, 1, 0, 0);
    glitchRuntime.freezeCtx.clearRect(0, 0, buf.width, buf.height);
    glitchRuntime.freezeCtx.drawImage(srcCanvas, 0, 0, buf.width, buf.height);
    return true;
  } catch (_) {
    return false;
  }
}

export function resetMenuShowcaseGlitch(nextSeed = 1) {
  glitchRuntime.capturedPhase = 'NONE';
  glitchRuntime.captureStage = 0;
  glitchRuntime.seed = (Number(nextSeed) || 1) + 0.37;
}

/**
 * Zwraca true, jesli w fazie OUT nalezy chwilowo zamrozic render starej areny
 * (prawdziwy efekt zaciecia obrazu przed przeskoczeniem na kolejna mape).
 */
export function shouldFreezeMenuShowcaseFrame(trans, outDuration) {
  if (!trans || trans.phase !== 'OUT') return false;
  if (glitchRuntime.capturedPhase !== 'OUT' || glitchRuntime.captureStage === 0) return false;
  const p = Math.min(1, Math.max(0, trans.timer / Math.max(0.05, outDuration)));
  // Dwustopniowe zaciecie: krotki przeskok 1 klatki przy p ~ 0.36, poza tym zamrozenie + rwanie pasm
  if (p >= 0.34 && p <= 0.41 && glitchRuntime.captureStage === 1) {
    return false;
  }
  return true;
}

/**
 * Renderuje taktyczne zaciecie ekranu (slice tear + RGB chromatic shift + CRT scanlines + blackout cut)
 * podczas przejscia miedzy mapami w tle menu glownego.
 */
export function drawMenuShowcaseGlitchTransition(ctx, canvasWidth, canvasHeight, trans, outDuration, inDuration) {
  if (!ctx || !trans || trans.phase === 'NONE') return;

  const isOut = trans.phase === 'OUT';
  const elapsed = isOut ? trans.timer : (trans.timer - outDuration);
  const dur = Math.max(0.05, isOut ? outDuration : inDuration);
  const p = Math.min(1, Math.max(0, elapsed / dur));

  // Schodkowy zegar stuttera (~24 Hz): wyrazne skoki klatek zamiast plynnego falowania
  const stepTick = Math.floor(elapsed * 24);
  const frameSeed = glitchRuntime.seed * 19.3 + stepTick * 3.71 + (isOut ? 0 : 97.1);

  // Intensywnosc: OUT narasta ostro do zaciecia/cutu; IN gwaltownie opada i dociaga obraz do ostrosci
  const intensity = isOut
    ? Math.min(1.0, 0.28 + Math.pow(p, 1.35) * 0.92)
    : Math.max(0.0, Math.pow(1.0 - p, 1.85) * 0.95);

  const srcCanvas = ctx.canvas;
  let hasBuf = false;

  if (isOut) {
    if (glitchRuntime.capturedPhase !== 'OUT') {
      hasBuf = captureCanvasIntoFreeze(srcCanvas);
      glitchRuntime.capturedPhase = 'OUT';
      glitchRuntime.captureStage = hasBuf ? 1 : 0;
    } else if (p >= 0.34 && p <= 0.42 && glitchRuntime.captureStage === 1) {
      hasBuf = captureCanvasIntoFreeze(srcCanvas);
      glitchRuntime.captureStage = 2;
    } else {
      hasBuf = !!(glitchRuntime.freezeCanvas && glitchRuntime.captureStage > 0);
    }
  } else {
    // W fazie IN kopiujemy swieza klatke nowej mapy do bufora, aby moc rozwarstwic jej pasma bez self-draw
    if (intensity > 0.06) {
      hasBuf = captureCanvasIntoFreeze(srcCanvas);
      glitchRuntime.capturedPhase = 'IN';
    }
  }

  ctx.save();
  ctx.shadowBlur = 0;

  // 1. Bazowe ciemne tlo pod rozwarstwionymi pasmami (zapobiega przeswitom po przesunieciu krawedzi)
  if (hasBuf && intensity > 0.08) {
    ctx.fillStyle = '#070a10';
    ctx.fillRect(0, 0, canvasWidth, canvasHeight);

    const buf = glitchRuntime.freezeCanvas;
    const bw = buf.width;
    const bh = buf.height;
    const maxShiftPx = (canvasWidth < 768 ? 28 : 48) * intensity;

    // 2. Poziome rozwarstwienie ekranu (slice tear) z losowymi skokami stuttera
    for (let i = 0; i < SLICE_BANDS.length; i++) {
      const band = SLICE_BANDS[i];
      const r1 = pseudoRand(frameSeed + i * 11.3);
      const r2 = pseudoRand(frameSeed + i * 29.7 + 5.1);

      // Wiekszosc pasm lekko drzy, a 3-4 pasma wyrywa ostro w bok
      const tearBoost = r1 > 0.56 ? (1.0 + (r1 - 0.56) * 2.2) : 0.24;
      const dx = band.dir * maxShiftPx * band.amp * tearBoost * (0.45 + r2 * 0.75);
      const dy = (r1 > 0.72 ? band.jitterY * 14 * intensity : 0);

      const sy = Math.floor(band.y0 * bh);
      const sh = Math.max(1, Math.ceil((band.y1 - band.y0) * bh));
      const dYPos = band.y0 * canvasHeight + dy;
      const dH = (band.y1 - band.y0) * canvasHeight + 1;

      ctx.drawImage(buf, 0, sy, bw, sh, dx, dYPos, canvasWidth, dH);

      // Cienki rozblysk chromatyczny na rozerwanych krawedziach (cyan / bursztyn-czerwien)
      if (r1 > 0.60 && intensity > 0.18) {
        const edgeH = Math.max(1.5, Math.min(4.5, 1.5 + intensity * 3.0));
        ctx.globalCompositeOperation = 'lighter';
        ctx.fillStyle = (i & 1)
          ? `rgba(0, 229, 255, ${(0.22 * intensity).toFixed(3)})`
          : `rgba(255, 92, 24, ${(0.22 * intensity).toFixed(3)})`;
        ctx.fillRect(0, dYPos, canvasWidth, edgeH);
        ctx.globalCompositeOperation = 'source-over';
      }
    }

    // 3. Subtelna aberracja chromatyczna (przesuniete cienkie paski RGB bez drogich filtrow)
    if (intensity > 0.22) {
      ctx.globalCompositeOperation = 'lighter';
      const chromaShift = Math.round(5 + intensity * 12);
      const stripeCount = isOut ? 4 : 3;
      for (let s = 0; s < stripeCount; s++) {
        const ry = pseudoRand(frameSeed + 71.4 + s * 17.9);
        const rh = pseudoRand(frameSeed + 93.1 + s * 13.3);
        const y = Math.floor(ry * canvasHeight);
        const h = Math.max(4, Math.floor((0.025 + rh * 0.055) * canvasHeight));
        const sy = Math.floor((y / Math.max(1, canvasHeight)) * bh);
        const sh = Math.max(1, Math.floor((h / Math.max(1, canvasHeight)) * bh));

        ctx.globalAlpha = 0.22 * intensity;
        ctx.drawImage(buf, 0, sy, bw, sh, chromaShift, y, canvasWidth, h);
        ctx.fillStyle = (s & 1) ? 'rgba(0, 229, 255, 0.26)' : 'rgba(255, 138, 0, 0.24)';
        ctx.fillRect(0, y, canvasWidth, h);
      }
      ctx.globalAlpha = 1;
      ctx.globalCompositeOperation = 'source-over';
    }
  }

  // 4. Taktyczne bloki zaniku sygnalu (dropout blocks) i poziome skanlinie CRT
  if (intensity > 0.14) {
    const blockCount = isOut ? 6 : 4;
    for (let k = 0; k < blockCount; k++) {
      const rx = pseudoRand(frameSeed + 141.2 + k * 23.1);
      const ry = pseudoRand(frameSeed + 197.8 + k * 31.7);
      const rw = pseudoRand(frameSeed + 251.3 + k * 19.3);
      const bx = rx * canvasWidth * 0.78;
      const by = ry * canvasHeight * 0.92;
      const bwPx = (0.09 + rw * 0.24) * canvasWidth;
      const bhPx = 3 + Math.floor(rw * 14 * intensity);

      ctx.fillStyle = (k % 3 === 0)
        ? `rgba(255, 138, 0, ${(0.24 * intensity).toFixed(3)})`
        : ((k % 3 === 1)
          ? `rgba(0, 229, 255, ${(0.18 * intensity).toFixed(3)})`
          : `rgba(6, 9, 14, ${(0.72 * intensity).toFixed(3)})`);
      ctx.fillRect(bx, by, bwPx, bhPx);
    }

    // Skanlinie poziome (lekkie, 1 co 6 px)
    ctx.fillStyle = `rgba(0, 0, 0, ${(0.20 * intensity).toFixed(3)})`;
    for (let y = 0; y < canvasHeight; y += 6) {
      ctx.fillRect(0, y, canvasWidth, 2);
    }
  }

  // 5. Krotkie, ostre zerwanie sygnalu w punkcie ciecia (hard digital cut + pozioma linia synchronizacji)
  let blackoutAlpha = 0;
  if (isOut && p > 0.72) {
    const cutP = (p - 0.72) / 0.28;
    blackoutAlpha = Math.min(0.96, cutP * cutP * 1.15);
  } else if (!isOut && p < 0.28) {
    const lockP = 1.0 - (p / 0.28);
    blackoutAlpha = lockP * lockP * 0.88;
  }

  if (blackoutAlpha > 0.01) {
    ctx.fillStyle = `rgba(7, 10, 15, ${blackoutAlpha.toFixed(3)})`;
    ctx.fillRect(0, 0, canvasWidth, canvasHeight);

    // Jasna cienka linia synchronizacji CRT przelatujaca przez ekran w momencie przeskoku
    const syncY = isOut
      ? canvasHeight * (0.48 + (p - 0.72) * 0.4)
      : canvasHeight * (0.52 - p * 0.6);
    ctx.fillStyle = `rgba(255, 138, 0, ${(blackoutAlpha * 0.85).toFixed(3)})`;
    ctx.fillRect(0, syncY, canvasWidth, 2);
    ctx.fillStyle = `rgba(224, 242, 254, ${(blackoutAlpha * 0.65).toFixed(3)})`;
    ctx.fillRect(canvasWidth * 0.12, syncY + 3, canvasWidth * 0.76, 1);
  }

  // 6. Dyskretny komunikat zerwania sygnalu nad dolnym paskiem LIVE FEED (ZERO emotikonow)
  if (intensity > 0.30) {
    const isMobile = canvasWidth < 768;
    const tagX = 24;
    const tagY = canvasHeight - 60;
    const tagText = isOut ? 'SIGNAL INTERRUPT // SWITCHING SECTOR' : 'FEED LOCKED // SYNCING';
    ctx.font = `700 ${isMobile ? 9 : 10}px Orbitron, monospace`;
    const tw = ctx.measureText(tagText).width;
    ctx.fillStyle = `rgba(8, 11, 16, ${(0.82 * Math.min(1, intensity * 1.2)).toFixed(3)})`;
    ctx.fillRect(tagX, tagY, tw + 16, 18);
    ctx.fillStyle = isOut ? '#ff8a00' : '#00e5ff';
    ctx.fillRect(tagX, tagY, 3, 18);
    ctx.fillStyle = '#eef2f6';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText(tagText, tagX + 9, tagY + 9.5);
  }

  ctx.restore();
}
