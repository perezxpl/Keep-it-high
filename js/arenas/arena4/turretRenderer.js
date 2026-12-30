// =========================================================================
// ARENAS/ARENA4/TURRETRENDERER.JS - KAZAMATY, RUCHOME LUFY Z ODRZUTEM I TERMINALE
// Czysty modul-lisc (0 importow, 0 cykli).
// Kolejnosc warstw per planetoida (wywolywana przez renderer.js):
//   1) drawPlanetoidTerminalAndBulkhead (wnetrze jaskini: grodz zamka, kable, konsola)
//   2) drawPlanetoidMovingBarrels       (ruchome lufy na barrelPivot z odrzutem)
//   3) [korpus wielokatow skalnych w renderer.js]
//   4) drawPlanetoidCasemateShield      (nieruchoma przednia oslona pancernej kazamaty)
//   5) drawPlanetoidTurretAimAndMuzzleFx (wiazka ladowania P-03, blyski wylotu, dym)
// Gotowe sloty pod podmiane na sprite'y WebP w Etapie 2B (casemateAnchor, barrelPivot,
// recoilAxis, muzzleOffset, setTurretSpriteRegistry).
// ZERO shadowBlur > 0, ZERO gradientow, ZERO ctx.filter, ZERO alokacji w draw().
// ZERO EMOJIS.
// =========================================================================

function drawBarrelHeatOverlay(ctx, tipX, cy, halfH, heat) {
  if (!heat || heat <= 0.15) return;
  const t = Math.min(1, (heat - 0.15) / 0.85);
  const prevComp = ctx.globalCompositeOperation || 'source-over';
  ctx.globalCompositeOperation = 'lighter';

  ctx.fillStyle = t > 0.55 ? '#dc2626' : '#991b1b';
  ctx.globalAlpha = t * 0.44;
  ctx.fillRect(tipX - 74, cy - halfH * 0.72, 74, halfH * 1.44);

  ctx.fillStyle = '#f97316';
  ctx.globalAlpha = t * t * 0.50;
  ctx.fillRect(tipX - 46, cy - halfH * 0.52, 44, halfH * 1.04);

  if (t > 0.35) {
    ctx.fillStyle = '#fbbf24';
    ctx.globalAlpha = (t - 0.35) * 0.58;
    ctx.fillRect(tipX - 22, cy - halfH * 0.32, 21, halfH * 0.64);
  }

  ctx.globalAlpha = 1;
  ctx.globalCompositeOperation = prevComp;
}

let _turretSpriteRegistry = null;

export function setTurretSpriteRegistry(registry) {
  _turretSpriteRegistry = registry || null;
}

export function getTurretSpriteRegistry() {
  return _turretSpriteRegistry;
}

export function getTurretMountMetadata(ps) {
  if (!ps || !ps.def || !ps.def.turret) return null;
  const t = ps.def.turret;
  return {
    planetoidId: ps.id,
    type: t.type,
    casemateAnchor: t.casemateAnchor || { localX: t.localX, localY: t.localY },
    barrelPivot: t.barrelPivot || { localX: t.localX, localY: t.localY },
    recoilAxis: t.recoilAxis || { dx: -1, dy: 0 },
    muzzleOffset: t.muzzleOffset || { x: t.barrelLen || 52, y: 0 },
    sprites: (_turretSpriteRegistry && _turretSpriteRegistry[ps.id]) || t.sprites || null
  };
}

function getPlanetoidSprites(ps, overrideSlots) {
  if (overrideSlots && overrideSlots[ps.id]) return overrideSlots[ps.id];
  if (_turretSpriteRegistry && _turretSpriteRegistry[ps.id]) return _turretSpriteRegistry[ps.id];
  return (ps.def && ps.def.turret && ps.def.turret.sprites) || null;
}

function isDrawableSprite(img) {
  return !!(img && img.complete && img.naturalWidth > 0 && img.naturalHeight > 0);
}

/**
 * WARSTWA 1 (w lokalnej przestrzeni planetoidy):
 * Pancerna grodz z tylu gniazda dziala, gruby przewod zasilajaco-sterowniczy
 * po scianie/podlodze jaskini oraz konsola terminala bojowego z pulsujaca dioda statusu.
 */
export function drawPlanetoidTerminalAndBulkhead(ctx, ps, nowTime, spriteSlots = null) {
  if (!ctx || !ps || !ps.def) return;
  const def = ps.def;
  const term = def.terminal;
  const tDef = def.turret;
  const tx = term.localX;
  const ty = term.localY;
  const isCtrl = !!ps.isControlled;
  const firePulse = ps.terminalPulseTimer > 0 ? Math.min(1, ps.terminalPulseTimer / 0.30) : 0;
  const pulse = 0.60 + 0.40 * Math.sin(nowTime * (isCtrl ? 11.5 : 4.8));
  const termColor = isCtrl ? '#facc15' : def.accentColor;
  const sprites = getPlanetoidSprites(ps, spriteSlots);

  // TRYB ZINTEGROWANEGO MALOWANEGO STANOWISKA WEBP (P-01 / P-02 hasBakedStation lub turret_p01_station.webp):
  // ZERO pudelka konsoli, ZERO wektorowych kabli, ZERO szarych prostokatow zamka,
  // ZERO wielkiego okregu! Wylacznie 2.5 px dioda statusu na monitorze + prompt [3] PANEL.
  const hasBakedCradleMode = !!(
    def.hasBakedStation &&
    sprites &&
    isDrawableSprite(sprites.cradle) &&
    isDrawableSprite(sprites.barrelLeft) &&
    isDrawableSprite(sprites.barrelRight)
  );
  const hasBakedMortarMode = !!(
    def.hasBakedStation &&
    tDef.type === 'NAPALM_MORTAR' &&
    sprites &&
    isDrawableSprite(sprites.barrel)
  );
  const hasBakedRailgunMode = !!(
    def.hasBakedStation &&
    tDef.type === 'RAILGUN' &&
    sprites &&
    isDrawableSprite(sprites.barrel)
  );
  if ((hasBakedCradleMode || hasBakedMortarMode || hasBakedRailgunMode || (sprites && isDrawableSprite(sprites.station))) && typeof ctx.drawImage === 'function') {
    const ledAlpha = isCtrl ? (0.55 + pulse * 0.45) : (0.35 + pulse * 0.30);
    const spriteOffX = (typeof def.unifiedSpriteOffsetX === 'number') ? def.unifiedSpriteOffsetX : 0;
    const spriteOffY = (typeof def.unifiedSpriteOffsetY === 'number') ? def.unifiedSpriteOffsetY : 0;
    const ledDx = ((typeof term.ledOffsetX === 'number') ? term.ledOffsetX : 9.5) + spriteOffX;
    const ledDy = ((typeof term.ledOffsetY === 'number') ? term.ledOffsetY : -40.5) + spriteOffY;
    const scr = term.screenRect;
    const promptDy = ((typeof term.promptOffsetY === 'number') ? term.promptOffsetY : -62) + spriteOffY;

    // Subtelna 2.5 px dioda statusu w rogu ramki namalowanego monitora konsoli
    const idleLedColor = def.accentColor || '#38bdf8';
    ctx.fillStyle = firePulse > 0.15 ? '#fef08a' : (isCtrl ? '#facc15' : idleLedColor);
    ctx.globalAlpha = ledAlpha;
    ctx.fillRect(tx + ledDx, ty + ledDy, 2.5, 2.5);
    // Delikatna pulsacja na ciemnym ekranie podczas aktywacji / strzalu
    if (isCtrl || firePulse > 0.08) {
      ctx.globalAlpha = 0.14 + Math.max(firePulse * 0.22, pulse * 0.10);
      if (scr) {
        ctx.fillRect(tx + scr.x + spriteOffX, ty + scr.y + spriteOffY, scr.w, scr.h);
      } else {
        ctx.fillRect(tx - 12 + spriteOffX, ty - 50 + spriteOffY, 22, 13);
      }
    }
    ctx.globalAlpha = 1;

    // Minimalistyczny prompt tekstowy [3] PANEL wylacznie w zasiegu interakcji (lub gdy aktywny)
    if (isCtrl || ps.localPlayerNearTerminal) {
      ctx.font = 'bold 9px monospace';
      ctx.fillStyle = isCtrl ? '#facc15' : '#e2e8f0';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'bottom';
      ctx.fillText(isCtrl ? '[AKTYWNY]' : '[3] PANEL', tx, ty + promptDy);
    }
    return;
  }

  // 1. Zintegrowany zamek dziala po wewnetrznej stronie grodzi kazamaty (tuz obok terminala)
  // Orientacja wg baseAngle: +X w strone pancerza/lufy, -X do wnetrza izby bojowej (odrzut w glab!)
  const breech = term.breechAnchor;
  if (breech) {
    const bx = breech.localX;
    const by = breech.localY;
    const charge = ps.chargeRatio || 0;
    const heat = ps.railHeat || 0;
    ctx.save();
    ctx.translate(bx, by);
    ctx.rotate(tDef.baseAngle);

    // Rama grodzi kazamaty wtopiona w sciane skalna
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(-6, -28, 16, 56);
    ctx.strokeStyle = isCtrl ? termColor : '#64748b';
    ctx.lineWidth = 1.8;
    ctx.strokeRect(-6, -28, 16, 56);

    // Pancerny blok zamkowy wystajacy do wnetrza izby bojowej
    ctx.fillStyle = '#1e293b';
    ctx.fillRect(-20, -20, 18, 40);
    ctx.strokeStyle = '#94a3b8';
    ctx.lineWidth = 1.4;
    ctx.strokeRect(-20, -20, 18, 40);

    // Oporopowrotnik / cylinder odrzutu cofajacy sie fizycznie do wnetrza izby przy kazdym strzale!
    if (tDef.type === 'TWIN_AUTOCANNON') {
      const recL = (ps.recoilL || 0) * 0.85;
      const recR = (ps.recoilR || 0) * 0.85;
      // Dwa rownolegle tloki zamkowe (lewa/prawa lufa)
      for (let b = 0; b < 2; b++) {
        const rec = b === 0 ? recL : recR;
        const py = b === 0 ? -9 : 9;
        // Prowadnica oporopowrotnika
        ctx.fillStyle = '#334155';
        ctx.fillRect(-24, py - 4.5, 22, 9);
        // Ruchomy tlok cofajacy sie wzdluz -X do izby
        ctx.fillStyle = '#cbd5e1';
        ctx.fillRect(-22 - rec, py - 2.6, 18, 5.2);
        ctx.fillStyle = rec > 3 ? '#38bdf8' : '#475569';
        ctx.fillRect(-25 - rec, py - 3.6, 4, 7.2);
      }
      // Diody statusu zamka
      ctx.fillStyle = firePulse > 0.1 ? '#fef08a' : (isCtrl ? '#facc15' : '#38bdf8');
      ctx.globalAlpha = 0.60 + Math.max(firePulse * 0.40, pulse * 0.30);
      ctx.fillRect(-16, -18, 7, 3);
      ctx.fillRect(-16, 15, 7, 3);
      ctx.globalAlpha = 1;
    } else if (tDef.type === 'NAPALM_MORTAR') {
      const rec = (ps.mortarRecoil || 0) * 0.85;
      // Masywny cylinder hydrauliczny oporopowrotnika i kurek zaplonowy
      ctx.fillStyle = '#3b2d24';
      ctx.fillRect(-26, -14, 24, 28);
      ctx.strokeStyle = '#927962';
      ctx.lineWidth = 1.3;
      ctx.strokeRect(-26, -14, 24, 28);

      // Ruchomy zamek mozdzierza wsuwajacy sie w glab izby przy odrzucie
      ctx.fillStyle = '#6b5546';
      ctx.fillRect(-24 - rec, -9, 20, 18);
      ctx.fillStyle = '#cbd5e1';
      ctx.fillRect(-29 - rec, -6, 6, 12);
      // Zbiornik zaplonowy / dioda cisnienia
      ctx.fillStyle = (rec > 4 || firePulse > 0.1) ? '#fef08a' : '#f97316';
      ctx.globalAlpha = 0.65 + Math.max(firePulse * 0.35, pulse * 0.25);
      ctx.fillRect(-19 - rec, -4, 9, 8);
      ctx.globalAlpha = 1;
    } else {
      // RAILGUN: podwojne szyny zamkowe, centralny amortyzator odrzutu + 4 diody ladowania!
      const rec = (ps.railRecoil || 0) * 0.85;
      ctx.fillStyle = '#29354a';
      ctx.fillRect(-26, -18, 24, 36);
      // Ruchomy blok zamka elektromagnetycznego
      ctx.fillStyle = '#475569';
      ctx.fillRect(-22 - rec, -12, 18, 24);
      ctx.fillStyle = (heat > 0.2 || charge > 0.1) ? '#f0abfc' : '#22d3ee';
      ctx.fillRect(-25 - rec, -10, 4, 20);
      ctx.fillStyle = '#e2e8f0';
      ctx.fillRect(-18 - rec, -3, 12, 6);

      // 4 segmenty LED ladowania kondensatorow Railguna (widoczne bezposrednio z izby bojowej)
      for (let seg = 0; seg < 4; seg++) {
        const thresh = (seg + 1) * 0.24;
        const lit = charge >= thresh || (firePulse > 0.15);
        ctx.fillStyle = lit ? '#f0abfc' : (heat > 0.2 ? '#a855f7' : '#334155');
        ctx.globalAlpha = lit ? 0.95 : 0.55;
        ctx.fillRect(-18, -16 + seg * 9, 5, 6);
      }
      ctx.globalAlpha = 1;
    }

    // Nity grodzi kazamaty
    ctx.fillStyle = '#cbd5e1';
    ctx.fillRect(-4, -24, 2.5, 2.5);
    ctx.fillRect(-4, 21.5, 2.5, 2.5);
    ctx.restore();
  }

  // 2. Krotkie opancerzone przewody wpiete bezposrednio z korpusu zamka do stojacej obok konsoli
  const waypoints = term.cableWaypoints;
  if (Array.isArray(waypoints) && waypoints.length >= 2) {
    // Gorny przewod sterowniczy (bezposrednie wpiecie z zamka do ekranu konsoli)
    ctx.strokeStyle = '#1e293b';
    ctx.lineWidth = 6.5;
    ctx.beginPath();
    ctx.moveTo(waypoints[0][0], waypoints[0][1] - 28);
    for (let w = 1; w < waypoints.length; w++) {
      ctx.lineTo(waypoints[w][0], waypoints[w][1] - (w === waypoints.length - 1 ? 4 : 18));
    }
    ctx.stroke();

    // Dolny przewod zasilajacy po podlodze izby
    ctx.lineWidth = 6.5;
    ctx.beginPath();
    ctx.moveTo(waypoints[0][0], waypoints[0][1] - 6);
    for (let w = 1; w < waypoints.length; w++) {
      ctx.lineTo(waypoints[w][0], waypoints[w][1] - (w === waypoints.length - 1 ? -6 : 4));
    }
    ctx.stroke();

    // Wewnetrzna zyla sygnalowa (pulsuje przy przejeciu / strzale / ladowaniu)
    ctx.strokeStyle = firePulse > 0.1 ? '#fef08a' : termColor;
    ctx.globalAlpha = isCtrl ? (0.72 + pulse * 0.28) : (0.36 + pulse * 0.18);
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.moveTo(waypoints[0][0], waypoints[0][1] - 28);
    for (let w = 1; w < waypoints.length; w++) {
      ctx.lineTo(waypoints[w][0], waypoints[w][1] - (w === waypoints.length - 1 ? 4 : 18));
    }
    ctx.moveTo(waypoints[0][0], waypoints[0][1] - 6);
    for (let w = 1; w < waypoints.length; w++) {
      ctx.lineTo(waypoints[w][0], waypoints[w][1] - (w === waypoints.length - 1 ? -6 : 4));
    }
    ctx.stroke();
    ctx.globalAlpha = 1;

    // Opaski zaciskowe przewodow
    ctx.fillStyle = '#94a3b8';
    for (let w = 1; w < waypoints.length - 1; w++) {
      ctx.fillRect(waypoints[w][0] - 2.5, waypoints[w][1] - 8, 5, 6);
    }
  }

  // 3. Konsola terminala bojowego (opcjonalny sprite WebP w Etapie 2B)
  if (sprites && isDrawableSprite(sprites.terminal) && typeof ctx.drawImage === 'function') {
    ctx.drawImage(sprites.terminal, tx - 22, ty - 56, 44, 56);
  } else {
    // Subtelny znacznik zasiegu wewnatrz komory (bez wystajacego kolka przez sciane)
    ctx.strokeStyle = termColor;
    ctx.globalAlpha = isCtrl ? 0.52 : (0.20 + pulse * 0.14);
    ctx.lineWidth = isCtrl ? 2.0 : 1.3;
    ctx.beginPath();
    ctx.arc(tx, ty - 26, 36, 0, Math.PI * 2);
    ctx.stroke();
    ctx.globalAlpha = 1;

    // Cokol pancerny
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(tx - 19, ty - 8, 38, 8);
    ctx.fillStyle = '#1e293b';
    ctx.fillRect(tx - 16, ty - 50, 32, 44);
    ctx.strokeStyle = termColor;
    ctx.lineWidth = 2;
    ctx.strokeRect(tx - 16, ty - 50, 32, 44);

    // Ekran taktyczny konsoli
    ctx.fillStyle = '#0b1322';
    ctx.fillRect(tx - 12, ty - 45, 24, 18);
    ctx.fillStyle = termColor;
    ctx.globalAlpha = 0.65 + Math.max(firePulse * 0.35, pulse * 0.25);
    ctx.fillRect(tx - 10, ty - 43, 20, 14);
    ctx.globalAlpha = 1;

    // Pasek celownika na ekranie
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(tx - 8, ty - 37, 16, 2);
    ctx.fillRect(tx - 1, ty - 41, 2, 10);

    // Dioda statusu pulsujaca podczas przejecia/ostrzalu
    const ledAlpha = isCtrl ? (0.55 + pulse * 0.45) : (0.35 + pulse * 0.35);
    ctx.fillStyle = firePulse > 0.15 ? '#ffffff' : (isCtrl ? '#fde047' : termColor);
    ctx.globalAlpha = ledAlpha;
    ctx.beginPath();
    ctx.arc(tx + 10, ty - 18, isCtrl ? 3.8 : 2.8, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 1;

    // Panel klawiszy
    ctx.fillStyle = '#475569';
    ctx.fillRect(tx - 11, ty - 22, 14, 7);
    ctx.fillStyle = '#94a3b8';
    ctx.fillRect(tx - 9, ty - 20, 4, 3);
    ctx.fillRect(tx - 3, ty - 20, 4, 3);
  }

  // Etykieta taktyczna konsoli
  ctx.font = 'bold 10px monospace';
  ctx.fillStyle = '#f8fafc';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'bottom';
  ctx.fillText(`${def.code} ${tDef.short}`, tx, ty - 54);
  ctx.font = 'bold 9px monospace';
  ctx.fillStyle = termColor;
  ctx.fillText(isCtrl ? '[AKTYWNY]' : '[3] PANEL', tx, ty - 65);
}

/**
 * WARSTWA 2 (w lokalnej przestrzeni planetoidy, PRZED wielokatami skaly i przednia tarcza kazamaty):
 * Ruchome lufy obracajace sie na barrelPivot z fizycznym odrzutem wzdluz recoilAxis.
 */
export function drawPlanetoidMovingBarrels(ctx, ps, orbitalControlState, nowTime, spriteSlots = null) {
  if (!ctx || !ps || !ps.def || !ps.def.turret) return;
  const tDef = ps.def.turret;
  const pivot = tDef.barrelPivot || { localX: tDef.localX, localY: tDef.localY };
  const recoilAxis = tDef.recoilAxis || { dx: -1, dy: 0 };
  const localBarrelAngle = tDef.baseAngle + (ps.turretRelAngle || 0);
  const sprites = getPlanetoidSprites(ps, spriteSlots);

  const def = ps.def;
  const useBakedCradle = !!(
    tDef.type === 'TWIN_AUTOCANNON' &&
    def.hasBakedStation &&
    sprites &&
    isDrawableSprite(sprites.cradle) &&
    isDrawableSprite(sprites.barrelLeft) &&
    isDrawableSprite(sprites.barrelRight) &&
    typeof ctx.drawImage === 'function'
  );

  // Ruchomy malowany tlok odrzutu (turret_p01_recoil_bolt.webp) wylacznie w starszym trybie bez wmalowanej kazamaty!
  if (!useBakedCradle && tDef.type === 'TWIN_AUTOCANNON' && sprites && isDrawableSprite(sprites.recoilBolt) && typeof ctx.drawImage === 'function') {
    const anchor = tDef.casemateAnchor || pivot;
    const activeRec = Math.max(ps.recoilL || 0, ps.recoilR || 0) * 0.85;
    ctx.save();
    ctx.translate(anchor.localX, anchor.localY);
    ctx.rotate(tDef.baseAngle);
    ctx.drawImage(sprites.recoilBolt, -61 + recoilAxis.dx * activeRec, -10, 40, 20);
    ctx.restore();
  }

  ctx.save();
  ctx.translate(pivot.localX, pivot.localY);
  ctx.rotate(localBarrelAngle);

  if (tDef.type === 'TWIN_AUTOCANNON') {
    const spacing = tDef.barrelSpacing || 8;
    const recL = ps.recoilL || 0;
    const recR = ps.recoilR || 0;
    const heatL = ps.barrelHeatL || 0;
    const heatR = ps.barrelHeatR || 0;
    const len = tDef.barrelLen || 52;

    if (useBakedCradle) {
      // Warstwa 1: 2x ruchoma wezsza lufa (turret_p01_barrel.webp) BEZ odbicia pionowego (spojne swiatlo z lewej-gory)
      const tipRestX = (typeof tDef.barrelTipRestX === 'number') ? tDef.barrelTipRestX : 91;
      const bW = (typeof tDef.barrelDrawW === 'number') ? tDef.barrelDrawW : 218;
      const bH = (typeof tDef.barrelDrawH === 'number') ? tDef.barrelDrawH : 35;
      const leftX = tipRestX + recoilAxis.dx * recL;
      const rightX = tipRestX + recoilAxis.dx * recR;
      ctx.drawImage(sprites.barrelLeft, leftX, -spacing - bH * 0.5, bW, bH);
      drawBarrelHeatOverlay(ctx, leftX + bW, -spacing, bH * 0.42, heatL);
      ctx.drawImage(sprites.barrelRight, rightX, spacing - bH * 0.5, bW, bH);
      drawBarrelHeatOverlay(ctx, rightX + bW, spacing, bH * 0.42, heatR);

      // Warstwa 2: baza z perforowanymi oslonami (turret_p01_cradle.webp) PRZYKRYWA wsuwajace sie nasady obu luf
      const cX = (typeof tDef.cradleDrawX === 'number') ? tDef.cradleDrawX : -70;
      const cW = (typeof tDef.cradleDrawW === 'number') ? tDef.cradleDrawW : 252;
      const cH = (typeof tDef.cradleDrawH === 'number') ? tDef.cradleDrawH : 158;
      ctx.drawImage(sprites.cradle, cX, -cH * 0.5, cW, cH);
    } else if (sprites && isDrawableSprite(sprites.barrelLeft) && isDrawableSprite(sprites.barrelRight) && typeof ctx.drawImage === 'function') {
      if (isDrawableSprite(sprites.station)) {
        // Heroiczna skala P-01: 2 masywne malowane lufy (~108 px wystajace z jarzma, ~15.5 px grubosci kazda)
        // wylaniajace sie czysto ze szczeliny jarzma kazamaty
        const drawW = 128;
        const drawH = 22;
        ctx.drawImage(sprites.barrelLeft, 22 + recoilAxis.dx * recL, -spacing - drawH * 0.5, drawW, drawH);
        ctx.drawImage(sprites.barrelRight, 22 + recoilAxis.dx * recR, spacing - drawH * 0.5, drawW, drawH);
      } else {
        ctx.drawImage(sprites.barrelLeft, -6 + recoilAxis.dx * recL, -spacing - 8, len + 16, 16);
        ctx.drawImage(sprites.barrelRight, -6 + recoilAxis.dx * recR, spacing - 8, len + 16, 16);
      }
    } else {
      // Dwie rownolegle lufy cofajace sie naprzemiennie (recoilL / recoilR)
      for (let b = 0; b < 2; b++) {
        const rec = b === 0 ? recL : recR;
        const offX = recoilAxis.dx * rec;
        const cy = b === 0 ? -spacing : spacing;

        // Glowny korpus lufy (wsuwa sie w glab kazamaty podczas odrzutu)
        ctx.fillStyle = '#475569';
        ctx.fillRect(-4 + offX, cy - 4.2, len + 2, 8.4);
        ctx.fillStyle = '#94a3b8';
        ctx.fillRect(-2 + offX, cy - 3.6, len - 2, 5.0);
        ctx.fillStyle = '#e2e8f0';
        ctx.fillRect(4 + offX, cy - 3.2, len - 14, 1.8);

        // Kolnierz chlodzacy po srodku lufy
        ctx.fillStyle = '#334155';
        ctx.fillRect(16 + offX, cy - 5.0, 12, 10.0);
        ctx.fillStyle = '#1e293b';
        ctx.fillRect(19 + offX, cy - 4.5, 2, 9.0);
        ctx.fillRect(23 + offX, cy - 4.5, 2, 9.0);

        // Hamulec wylotowy
        ctx.fillStyle = '#1e293b';
        ctx.fillRect(len - 10 + offX, cy - 4.8, 11, 9.6);
        ctx.fillStyle = tDef.color;
        ctx.fillRect(len - 8 + offX, cy - 3.2, 6, 2.0);
        ctx.fillRect(len - 8 + offX, cy + 1.2, 6, 2.0);
        drawBarrelHeatOverlay(ctx, len + offX, cy, 6.2, b === 0 ? heatL : heatR);
      }
    }
  } else if (tDef.type === 'NAPALM_MORTAR') {
    const rec = ps.mortarRecoil || 0;
    const offX = recoilAxis.dx * rec;
    const len = tDef.barrelLen || 52;
    const useBakedMortar = !!(
      def.hasBakedStation &&
      sprites &&
      isDrawableSprite(sprites.barrel) &&
      typeof ctx.drawImage === 'function'
    );
    const mHeat = ps.mortarHeat || 0;

    if (useBakedMortar) {
      // Warstwa 1 (POD planetoid_p02.webp): pojedyncza ciezka lufa mozdzierza z odrzutem ~42 px
      const tipRestX = (typeof tDef.barrelTipRestX === 'number') ? tDef.barrelTipRestX : -40;
      const bW = (typeof tDef.barrelDrawW === 'number') ? tDef.barrelDrawW : 190;
      const bH = (typeof tDef.barrelDrawH === 'number') ? tDef.barrelDrawH : 121;
      ctx.drawImage(sprites.barrel, tipRestX + offX, -bH * 0.5, bW, bH);
      drawBarrelHeatOverlay(ctx, tipRestX + bW + offX, 0, bH * 0.24, mHeat);
    } else if (sprites && isDrawableSprite(sprites.barrel) && typeof ctx.drawImage === 'function') {
      ctx.drawImage(sprites.barrel, -10 + offX, -20, len + 20, 40);
      drawBarrelHeatOverlay(ctx, len + 10 + offX, 0, 18, mHeat);
    } else {
      // Zewnetrzna rura paliwowa u gory lufy (cofa sie razem z lufa)
      ctx.fillStyle = '#7c2d12';
      ctx.fillRect(2 + offX, -16, len - 14, 4.5);
      ctx.fillStyle = '#f97316';
      ctx.fillRect(10 + offX, -15, len - 28, 2.2);

      // Cylinder oporopowrotnika hydraulicznego u spodu
      ctx.fillStyle = '#334155';
      ctx.fillRect(-4 + offX * 0.55, 11, 34, 6);
      ctx.fillStyle = '#cbd5e1';
      ctx.fillRect(22 + offX, 12.2, 16, 3.6);

      // Krotka, masywna, gruba lufa mozdzierza
      ctx.fillStyle = '#3b2d24';
      ctx.fillRect(-8 + offX, -13, len + 4, 26);
      ctx.fillStyle = '#6b5546';
      ctx.fillRect(-4 + offX, -11, len - 4, 15);
      ctx.fillStyle = '#a68974';
      ctx.fillRect(2 + offX, -10, len - 14, 4);

      // Pierscienie wzmacniajace i ciezki kolnierz hamulca wylotowego
      ctx.fillStyle = '#1f1916';
      ctx.fillRect(14 + offX, -14.5, 7, 29);
      ctx.fillRect(len - 12 + offX, -15.5, 13, 31);
      ctx.fillStyle = '#f97316';
      ctx.fillRect(len - 9 + offX, -12, 6, 4);
      ctx.fillRect(len - 9 + offX, 8, 6, 4);
      // Wylot lufy (ciemny otwor kalibru)
      ctx.fillStyle = '#0c0a09';
      ctx.fillRect(len - 2 + offX, -9, 3, 18);
      drawBarrelHeatOverlay(ctx, len + offX, 0, 16, mHeat);
    }
  } else {
    // P-03 RAILGUN: dluga, dwuszynowa (dzielona) lufa z wyraznym przeswitem posrodku
    const rec = ps.railRecoil || 0;
    const offX = recoilAxis.dx * rec;
    const len = tDef.barrelLen || 72;
    const halfGap = (tDef.railGap || 10) * 0.5; // 5 px -> 10 px przeswit po srodku
    const charge = ps.chargeRatio || 0;
    const heat = ps.railHeat || 0;
    const useBakedRailgun = !!(
      def.hasBakedStation &&
      sprites &&
      isDrawableSprite(sprites.barrel) &&
      typeof ctx.drawImage === 'function'
    );

    if (useBakedRailgun) {
      // Warstwa 1 (POD planetoid_p03.webp): lufa plazmowa (turret_p03_barrel.webp) skierowana w lewo.
      // Poniewaz baseAngle=Math.PI, ctx.scale(-1, -1) zachowuje poprawne gorne-lewe oswietlenie (bez obrotu do gory nogami)
      // oraz naturalny kierunek wylotu wzdluz turretRelAngle; odrzut +rec cofa lufe w prawo do wnetrza kazamaty.
      const tipRestX = (typeof tDef.barrelTipRestX === 'number') ? tDef.barrelTipRestX : 285;
      const bW = (typeof tDef.barrelDrawW === 'number') ? tDef.barrelDrawW : 356;
      const bH = (typeof tDef.barrelDrawH === 'number') ? tDef.barrelDrawH : 140;
      ctx.save();
      ctx.scale(-1, -1);
      ctx.drawImage(sprites.barrel, -tipRestX + rec, -bH * 0.5, bW, bH);
      ctx.restore();

      // Subtelne ladowanie plazmowe na czubku i wzdluz szyn akceleratora (cyan-white)
      if (charge > 0.02 || (orbitalControlState && orbitalControlState.railCharging && orbitalControlState.planetoid === ps)) {
        const cVal = Math.max(0.08, charge);
        const coreH = 3.0 + cVal * 11.0;
        const glowStart = tipRestX - 242 + offX;
        const glowLen = 224 * (0.45 + 0.55 * cVal);

        ctx.fillStyle = '#38bdf8';
        ctx.globalAlpha = 0.28 + cVal * 0.45;
        ctx.fillRect(glowStart, -coreH * 0.85, glowLen, coreH * 1.7);

        ctx.fillStyle = '#e0f2fe';
        ctx.globalAlpha = 0.55 + cVal * 0.45;
        ctx.fillRect(glowStart + 10, -coreH * 0.30, glowLen * 0.88, coreH * 0.60);

        ctx.strokeStyle = '#bae6fd';
        ctx.lineWidth = 1.4 + cVal * 1.2;
        ctx.beginPath();
        for (let a = 0; a < 4; a++) {
          const ax = glowStart + 16 + a * 38 + Math.sin(nowTime * 42 + a * 3.1) * 4;
          const midY = Math.sin(nowTime * 68 + a * 5.7) * 9;
          ctx.moveTo(ax, -16);
          ctx.lineTo(ax + 4, midY);
          ctx.lineTo(ax - 3, 16);
        }
        ctx.stroke();
        ctx.globalAlpha = 1;
      }
    } else {
      if (sprites && isDrawableSprite(sprites.barrel) && typeof ctx.drawImage === 'function') {
        ctx.drawImage(sprites.barrel, -12 + offX, -21, len + 22, 42);
      } else {
        // Tylny jarzmowy mostek laczacy obie szyny (wsuwa sie w kazamate)
        ctx.fillStyle = '#1e293b';
        ctx.fillRect(-10 + offX, -14, 22, 28);

        // Gorna szyna i dolna szyna z czystym przeswitem po srodku (-halfGap .. +halfGap)
        for (let s = 0; s < 2; s++) {
          const yTop = s === 0 ? -(halfGap + 7.5) : halfGap;
          ctx.fillStyle = '#334155';
          ctx.fillRect(0 + offX, yTop, len + 2, 7.5);
          ctx.fillStyle = '#94a3b8';
          ctx.fillRect(2 + offX, yTop + (s === 0 ? 1.0 : 2.5), len - 4, 3.8);
          ctx.fillStyle = '#e2e8f0';
          ctx.fillRect(8 + offX, yTop + (s === 0 ? 1.0 : 4.8), len - 16, 1.4);

          // Cewki elektromagnetyczne wzdluz szyn
          ctx.fillStyle = heat > 0.15 ? '#e879f9' : '#64748b';
          for (let cxPos = 18; cxPos <= len - 14; cxPos += 14) {
            ctx.fillRect(cxPos + offX, yTop + (s === 0 ? -1.5 : 6.0), 5, 3.0);
          }

          // Krawedz przewodzaca od strony przeswitu
          ctx.fillStyle = (charge > 0.02 || heat > 0.2) ? '#f0abfc' : '#22d3ee';
          ctx.fillRect(10 + offX, s === 0 ? -(halfGap + 1.4) : halfGap, len - 12, 1.6);
        }
      }

      // Przeswit miedzy szynami podczas fazy ladowania (0.42 s): narastajacy rdzen i luki!
      // Rysowane rowniez przy aktywnym dzielonym sprite WebP (przezroczysty kanal posrodku lufy)
      if (charge > 0.02 || (orbitalControlState && orbitalControlState.railCharging && orbitalControlState.planetoid === ps)) {
        const cVal = Math.max(0.08, charge);
        const coreH = 1.6 + cVal * (halfGap * 1.45);
        const coreLen = (len - 10) * (0.35 + 0.65 * cVal);

        ctx.fillStyle = '#c084fc';
        ctx.globalAlpha = 0.35 + cVal * 0.55;
        ctx.fillRect(10 + offX, -coreH * 0.65, coreLen, coreH * 1.3);

        ctx.fillStyle = '#ffffff';
        ctx.globalAlpha = 0.65 + cVal * 0.35;
        ctx.fillRect(12 + offX, -coreH * 0.28, coreLen * 0.92, coreH * 0.56);

        // Przeskakujace luki elektryczne miedzy gorna a dolna szyna (deterministyczne, 0 alokacji)
        ctx.strokeStyle = '#f5d0fe';
        ctx.lineWidth = 1.3 + cVal * 1.1;
        ctx.beginPath();
        for (let a = 0; a < 4; a++) {
          const ax = 16 + a * ((len - 24) / 3.2) + Math.sin(nowTime * 42 + a * 3.1) * 4 + offX;
          const midY = Math.sin(nowTime * 68 + a * 5.7) * (halfGap * 0.55);
          ctx.moveTo(ax, -halfGap);
          ctx.lineTo(ax + 3, midY);
          ctx.lineTo(ax - 2, halfGap);
        }
        ctx.stroke();
        ctx.globalAlpha = 1;
      }
    }
  }

  ctx.restore();
}

/**
 * WARSTWA 3 (w lokalnej przestrzeni planetoidy, PO korpusie skaly):
 * Nieruchoma pancerna kazamata / jarzmo wtopione gleboko w skale:
 * plyty pancerza, nity, zebra chlodzace i przednia oslona jarzma przykrywajaca nasade lufy.
 */
export function drawPlanetoidCasemateShield(ctx, ps, nowTime, spriteSlots = null) {
  if (!ctx || !ps || !ps.def || !ps.def.turret) return;
  const tDef = ps.def.turret;
  const anchor = tDef.casemateAnchor || { localX: tDef.localX, localY: tDef.localY };
  const sprites = getPlanetoidSprites(ps, spriteSlots);
  const isCtrl = !!ps.isControlled;

  // W trybie hasBakedStation (P-01 z planetoid_p01.webp + cradle + barrel,
  // P-02 z planetoid_p02.webp + barrel, P-03 z planetoid_p03.webp + barrel)
  // kazamata jest juz wmalowana — NIE rysuj starej station/casemateShield!
  if (ps.def.hasBakedStation && sprites && (
    (isDrawableSprite(sprites.cradle) && isDrawableSprite(sprites.barrelLeft)) ||
    (tDef.type === 'NAPALM_MORTAR' && isDrawableSprite(sprites.barrel)) ||
    (tDef.type === 'RAILGUN' && isDrawableSprite(sprites.barrel))
  )) {
    return;
  }

  ctx.save();
  ctx.translate(anchor.localX, anchor.localY);
  ctx.rotate(tDef.baseAngle);

  // Zintegrowany malowany zespol stanowiska P-01 (kazamata + grodz + zamek + kable + konsola)
  // Skala w swiecie: 204x102 px (proporcjonalnie do zolnierza 72 px!)
  if (sprites && isDrawableSprite(sprites.station) && typeof ctx.drawImage === 'function') {
    ctx.drawImage(sprites.station, -128, -52, 204, 102);
    ctx.restore();
    return;
  }

  if (sprites && isDrawableSprite(sprites.casemateShield) && typeof ctx.drawImage === 'function') {
    if (tDef.type === 'RAILGUN') {
      ctx.drawImage(sprites.casemateShield, -54, -40, 84, 80);
      const heat = ps.railHeat || 0;
      const charge = ps.chargeRatio || 0;
      if (heat > 0.10 || charge > 0.15) {
        ctx.fillStyle = heat > 0.45 ? '#f0abfc' : '#c084fc';
        ctx.globalAlpha = Math.min(0.85, 0.25 + Math.max(heat * 0.65, charge * 0.55));
        for (let ry = -18; ry <= 18; ry += 9) {
          ctx.fillRect(-48, ry - 1.2, 10, 2.4);
        }
        ctx.globalAlpha = 1;
      }
    } else if (tDef.type === 'NAPALM_MORTAR') {
      ctx.drawImage(sprites.casemateShield, -48, -38, 76, 76);
    } else {
      ctx.drawImage(sprites.casemateShield, -44, -36, 70, 72);
    }
    ctx.restore();
    return;
  }

  if (tDef.type === 'TWIN_AUTOCANNON') {
    // Nieruchoma kazamata Podwojnego Dzialka (stalowo-bazaltowa)
    ctx.fillStyle = '#1e293b';
    ctx.beginPath();
    ctx.moveTo(-34, -28);
    ctx.lineTo(6, -24);
    ctx.lineTo(16, -15);
    ctx.lineTo(16, 15);
    ctx.lineTo(6, 24);
    ctx.lineTo(-34, 28);
    ctx.lineTo(-42, 16);
    ctx.lineTo(-42, -16);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = isCtrl ? tDef.color : '#64748b';
    ctx.lineWidth = 2.2;
    ctx.stroke();

    // Przednia plyta oslony jarzma przykrywajaca nasady luf
    ctx.fillStyle = '#334155';
    ctx.fillRect(-20, -18, 30, 36);
    ctx.strokeStyle = '#94a3b8';
    ctx.lineWidth = 1.4;
    ctx.strokeRect(-20, -18, 30, 36);

    // Zebra chlodzace kazamaty
    ctx.fillStyle = '#0f172a';
    for (let ry = -13; ry <= 13; ry += 6.5) {
      ctx.fillRect(-35, ry - 1.5, 11, 3);
    }
    // Nity pancerne
    ctx.fillStyle = '#cbd5e1';
    ctx.fillRect(-17, -15, 2.5, 2.5);
    ctx.fillRect(-17, 12.5, 2.5, 2.5);
    ctx.fillRect(5, -15, 2.5, 2.5);
    ctx.fillRect(5, 12.5, 2.5, 2.5);

    // Akcent statusu
    ctx.fillStyle = tDef.color;
    ctx.fillRect(-8, -5, 12, 10);
  } else if (tDef.type === 'NAPALM_MORTAR') {
    // Masywna przemyslowo-gornicza kazamata Mozdzierza
    ctx.fillStyle = '#29201a';
    ctx.beginPath();
    ctx.moveTo(-38, -32);
    ctx.lineTo(4, -27);
    ctx.lineTo(15, -17);
    ctx.lineTo(15, 17);
    ctx.lineTo(4, 27);
    ctx.lineTo(-38, 32);
    ctx.lineTo(-46, 18);
    ctx.lineTo(-46, -18);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = isCtrl ? '#f97316' : '#927962';
    ctx.lineWidth = 2.4;
    ctx.stroke();

    // Ciezka tarcza jarzma
    ctx.fillStyle = '#47362b';
    ctx.fillRect(-22, -21, 32, 42);
    ctx.strokeStyle = '#b48a68';
    ctx.lineWidth = 1.5;
    ctx.strokeRect(-22, -21, 32, 42);

    // Zebra chlodzace i zbiornik zaplonowy
    ctx.fillStyle = '#1c1512';
    for (let ry = -16; ry <= 16; ry += 8) {
      ctx.fillRect(-39, ry - 2, 13, 4);
    }
    ctx.fillStyle = '#f97316';
    ctx.fillRect(-14, -8, 12, 16);
    ctx.fillStyle = '#fef08a';
    ctx.globalAlpha = 0.5 + 0.35 * Math.sin(nowTime * 6.5);
    ctx.fillRect(-11, -5, 6, 10);
    ctx.globalAlpha = 1;

    // Ciezke sruby/nity
    ctx.fillStyle = '#d6b892';
    ctx.fillRect(-19, -18, 3, 3);
    ctx.fillRect(-19, 15, 3, 3);
    ctx.fillRect(5, -18, 3, 3);
    ctx.fillRect(5, 15, 3, 3);
  } else {
    // Forteczna kazamata Dziala Szynowego (P-03) z rozgrzewanymi zebrami chlodzacymi
    const heat = ps.railHeat || 0;
    const charge = ps.chargeRatio || 0;
    ctx.fillStyle = '#171f2e';
    ctx.beginPath();
    ctx.moveTo(-44, -36);
    ctx.lineTo(8, -30);
    ctx.lineTo(20, -18);
    ctx.lineTo(20, 18);
    ctx.lineTo(8, 30);
    ctx.lineTo(-44, 36);
    ctx.lineTo(-52, 20);
    ctx.lineTo(-52, -20);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = isCtrl ? '#a855f7' : '#64748b';
    ctx.lineWidth = 2.6;
    ctx.stroke();

    // Przednia plyta opancerzenia jarzma
    ctx.fillStyle = '#29354a';
    ctx.fillRect(-24, -22, 38, 44);
    ctx.strokeStyle = '#94a3b8';
    ctx.lineWidth = 1.6;
    ctx.strokeRect(-24, -22, 38, 44);

    // Rozgrzewane zebra chlodzace po bokach kazamaty
    const finColor = heat > 0.45 ? '#f0abfc' : (heat > 0.12 || charge > 0.25 ? '#c084fc' : '#22d3ee');
    ctx.fillStyle = '#0f172a';
    for (let ry = -22; ry <= 22; ry += 8.8) {
      ctx.fillRect(-44, ry - 2.2, 16, 4.4);
    }
    ctx.fillStyle = finColor;
    ctx.globalAlpha = 0.35 + Math.max(heat * 0.65, charge * 0.55);
    for (let ry = -22; ry <= 22; ry += 8.8) {
      ctx.fillRect(-42, ry - 1.2, 12, 2.4);
    }
    ctx.globalAlpha = 1;

    // Kondensator centralny i nity
    ctx.fillStyle = charge > 0.05 ? '#e879f9' : '#a855f7';
    ctx.fillRect(-10, -7, 16, 14);
    ctx.fillStyle = '#cbd5e1';
    ctx.fillRect(-21, -19, 3, 3);
    ctx.fillRect(-21, 16, 3, 3);
    ctx.fillRect(9, -19, 3, 3);
    ctx.fillRect(9, 16, 3, 3);
  }

  ctx.restore();
}

/**
 * WARSTWA 4 (w przestrzeni swiata, po postaciach):
 * Wiazka ladowania bojowego strzalu Railguna (P-03) oraz efekty wylotu
 * (blysk przy aktywnej lufie P-01, dym z hamulca P-02, impuls P-03).
 * Czysty widok przed lufa podczas celowania (bez linii lasera celowniczego).
 */
export function drawPlanetoidTurretAimAndMuzzleFx(ctx, ps, orbitalControlState, nowTime) {
  if (!ctx || !ps || !ps.def || !ps.def.turret) return;
  const tDef = ps.def.turret;
  const tx = ps.turretX;
  const ty = ps.turretY;

  // 1. Wlasciwa wiazka ladowania strzalu Railguna (P-03) — tylko podczas aktywnego ladowania
  if (ps.isControlled && tDef.type === 'RAILGUN' && orbitalControlState && orbitalControlState.railCharging) {
    const aimA = ps.turretWorldAngle;
    const mLenBase = (tDef.muzzleOffset && tDef.muzzleOffset.x) || tDef.barrelLen || 52;
    const muzzleStartDist = Math.max(0, mLenBase - (ps.railRecoil || 0));
    const muzzleStartX = tx + Math.cos(aimA) * muzzleStartDist;
    const muzzleStartY = ty + Math.sin(aimA) * muzzleStartDist;
    const cr = ps.chargeRatio || 0;
    ctx.save();
    ctx.globalAlpha = 0.45 + cr * 0.55;
    ctx.strokeStyle = ps.def.hasBakedStation ? '#38bdf8' : '#e879f9';
    ctx.lineWidth = 2 + cr * 5;
    ctx.beginPath();
    ctx.moveTo(muzzleStartX, muzzleStartY);
    ctx.lineTo(orbitalControlState.railAimEndX, orbitalControlState.railAimEndY);
    ctx.stroke();
    ctx.restore();
  }

  // 2. Efekty wylotowe na czubku lufy (w ukladzie obrotu lufy)
  const hasFlash = ps.muzzleFlashTimer > 0;
  const hasMortarSmoke = (tDef.type === 'NAPALM_MORTAR' && ps.mortarSmokeTimer > 0);
  if (!hasFlash && !hasMortarSmoke) return;

  ctx.save();
  ctx.translate(tx, ty);
  ctx.rotate(ps.turretWorldAngle);

  const mLen = (tDef.muzzleOffset && tDef.muzzleOffset.x) || tDef.barrelLen || 52;
  const flashFrac = hasFlash ? Math.min(1, ps.muzzleFlashTimer / Math.max(0.02, ps.muzzleFlashMax || 0.08)) : 0;

  if (tDef.type === 'TWIN_AUTOCANNON' && hasFlash) {
    const spacing = tDef.barrelSpacing || 8;
    const isRight = ps.lastFiredBarrel === 1;
    const activeRec = isRight ? (ps.recoilR || 0) : (ps.recoilL || 0);
    const fy = isRight ? spacing : -spacing;
    const fx = mLen - activeRec;
    const age = 1 - flashFrac;
    const flick = 0.88 + 0.24 * Math.sin(nowTime * 95 + (isRight ? 2.1 : 0));
    const prevComp = ctx.globalCompositeOperation || 'source-over';

    // 1. Krotki pierscien fali podmuchu (shock ring)
    ctx.strokeStyle = '#fef3c7';
    ctx.globalAlpha = flashFrac * 0.65;
    ctx.lineWidth = 1.5 + flashFrac * 2.5;
    ctx.beginPath();
    ctx.arc(fx + 10 + age * 14, fy, 11 + age * 32, 0, Math.PI * 2);
    ctx.stroke();

    ctx.globalCompositeOperation = 'lighter';

    // 2. Zewnetrzna asymetryczna gwiazda ognia + 2 boczne wyrzuty z hamulca wylotowego (V-vents)
    const fwdOuter = (62 * flashFrac + 22) * flick;
    const sideLen = (44 * flashFrac + 14) * flick;
    ctx.fillStyle = '#ea580c';
    ctx.globalAlpha = flashFrac * 0.72;
    ctx.beginPath();
    ctx.moveTo(fx - 2, fy - 12 * flashFrac - 4);
    ctx.lineTo(fx + fwdOuter, fy + (isRight ? 3 : -3) * flashFrac);
    ctx.lineTo(fx - 2, fy + 12 * flashFrac + 4);
    ctx.closePath();
    ctx.fill();

    // Boczne strumienie gazow (V-shaped side vents skierowane lekko do tylu)
    ctx.fillStyle = '#fb923c';
    ctx.globalAlpha = flashFrac * 0.82;
    ctx.beginPath();
    ctx.moveTo(fx - 1, fy - 4);
    ctx.lineTo(fx - 24 * flashFrac - 6, fy - sideLen);
    ctx.lineTo(fx - 10 * flashFrac - 2, fy - 4);
    ctx.closePath();
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(fx - 1, fy + 4);
    ctx.lineTo(fx - 24 * flashFrac - 6, fy + sideLen);
    ctx.lineTo(fx - 10 * flashFrac - 2, fy + 4);
    ctx.closePath();
    ctx.fill();

    // 3. Dlugi plomien osiowy (#f59e0b -> #fbbf24)
    const fwdMid = (52 * flashFrac + 14) * flick;
    ctx.fillStyle = '#fbbf24';
    ctx.globalAlpha = flashFrac * 0.92;
    ctx.beginPath();
    ctx.moveTo(fx - 1, fy - 8 * flashFrac - 3);
    ctx.lineTo(fx + fwdMid, fy);
    ctx.lineTo(fx - 1, fy + 8 * flashFrac + 3);
    ctx.closePath();
    ctx.fill();

    // 4. Rozblysk rdzenia (#fffbe6) + ostre igly gwiazdy
    ctx.fillStyle = '#fffbe6';
    ctx.globalAlpha = Math.min(1, flashFrac * 1.15);
    ctx.beginPath();
    ctx.arc(fx + 6, fy, 11 * flashFrac + 4, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(fx - 6 * flashFrac, fy - 24 * flashFrac - 5);
    ctx.lineTo(fx + 4, fy - 4);
    ctx.lineTo(fx + 32 * flashFrac + 10, fy);
    ctx.lineTo(fx + 4, fy + 4);
    ctx.lineTo(fx - 6 * flashFrac, fy + 24 * flashFrac + 5);
    ctx.lineTo(fx - 3, fy);
    ctx.closePath();
    ctx.fill();

    ctx.globalCompositeOperation = prevComp;
  } else if (tDef.type === 'NAPALM_MORTAR') {
    const rec = ps.mortarRecoil || 0;
    const fx = mLen - rec;
    const prevComp = ctx.globalCompositeOperation || 'source-over';

    // Ciezki oblok ciemnego dymu prochowego z lufy i szczelin hamulca podczas powrotu hydraulicznego
    if (hasMortarSmoke) {
      const sFrac = Math.min(1, ps.mortarSmokeTimer / 0.58);
      const age = 1 - sFrac;
      ctx.fillStyle = '#292524';
      for (let k = 0; k < 6; k++) {
        const spreadA = (k - 2.5) * 0.30 + Math.sin(nowTime * 7 + k) * 0.08;
        const dist = 16 + age * (92 + k * 14);
        const px = fx + Math.cos(spreadA) * dist;
        const py = Math.sin(spreadA) * dist * 0.90;
        const rad = 14 + age * (24 + (k % 2) * 8);
        ctx.globalAlpha = sFrac * (0.52 - (k % 3) * 0.07);
        ctx.beginPath();
        ctx.arc(px, py, rad, 0, Math.PI * 2);
        ctx.fill();
      }
      // Boczne smugi dymu ze szczelin perforowanego hamulca wylotowego
      ctx.fillStyle = '#57534e';
      for (let pair = 0; pair < 3; pair++) {
        const sx = fx - 14 - pair * 19;
        const sideDist = 26 + age * (68 - pair * 10);
        const sRad = 10 + age * (16 - pair * 2);
        ctx.globalAlpha = sFrac * (0.46 - pair * 0.07);
        ctx.beginPath();
        ctx.arc(sx, -sideDist, sRad, 0, Math.PI * 2);
        ctx.arc(sx, sideDist, sRad, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.fillStyle = '#fb923c';
      ctx.globalAlpha = sFrac * sFrac * 0.58;
      ctx.beginPath();
      ctx.arc(fx + 14 + age * 22, 0, 18 * sFrac + 8, 0, Math.PI * 2);
      ctx.fill();
    }

    if (hasFlash) {
      const age = 1 - flashFrac;
      const flick = 0.90 + 0.20 * Math.sin(nowTime * 82);

      // Szeroki pierscien fali nadcisnienia przy wylocie (czytelny na panoramie orbitalnej)
      ctx.strokeStyle = '#fef3c7';
      ctx.globalAlpha = flashFrac * 0.72;
      ctx.lineWidth = Math.max(2.5, 8.5 * flashFrac);
      ctx.beginPath();
      ctx.arc(fx + 16 + age * 26, 0, 22 + age * 92, 0, Math.PI * 2);
      ctx.stroke();

      ctx.globalCompositeOperation = 'lighter';

      // 3 pary ostrych bocznych strug ognia z perforowanego hamulca wylotowego
      for (let pair = 0; pair < 3; pair++) {
        const sx = fx - 14 - pair * 19;
        const ventLen = (96 - pair * 16) * flashFrac * flick + 20;
        const ventHalfW = (11 - pair * 1.4) * flashFrac + 3.5;
        ctx.fillStyle = pair === 0 ? '#fb923c' : '#ea580c';
        ctx.globalAlpha = flashFrac * (0.90 - pair * 0.12);
        ctx.beginPath();
        ctx.moveTo(sx - ventHalfW, -18);
        ctx.lineTo(sx - 6, -18 - ventLen);
        ctx.lineTo(sx + ventHalfW, -18);
        ctx.closePath();
        ctx.fill();
        ctx.beginPath();
        ctx.moveTo(sx - ventHalfW, 18);
        ctx.lineTo(sx - 6, 18 + ventLen);
        ctx.lineTo(sx + ventHalfW, 18);
        ctx.closePath();
        ctx.fill();

        ctx.fillStyle = '#fffbeb';
        ctx.globalAlpha = flashFrac * (0.92 - pair * 0.14);
        ctx.beginPath();
        ctx.moveTo(sx - ventHalfW * 0.45, -18);
        ctx.lineTo(sx - 3, -18 - ventLen * 0.56);
        ctx.lineTo(sx + ventHalfW * 0.45, -18);
        ctx.closePath();
        ctx.fill();
        ctx.beginPath();
        ctx.moveTo(sx - ventHalfW * 0.45, 18);
        ctx.lineTo(sx - 3, 18 + ventLen * 0.56);
        ctx.lineTo(sx + ventHalfW * 0.45, 18);
        ctx.closePath();
        ctx.fill();
      }

      // Masywny warstwowy plomien osiowy (#ea580c -> #fb923c -> #fffbeb)
      ctx.fillStyle = '#ea580c';
      ctx.globalAlpha = flashFrac * 0.80;
      ctx.beginPath();
      ctx.moveTo(fx - 4, -36 * flashFrac - 10);
      ctx.lineTo(fx + (135 * flashFrac + 34) * flick, 0);
      ctx.lineTo(fx - 4, 36 * flashFrac + 10);
      ctx.closePath();
      ctx.fill();

      ctx.fillStyle = '#fb923c';
      ctx.globalAlpha = flashFrac * 0.92;
      ctx.beginPath();
      ctx.moveTo(fx - 2, -24 * flashFrac - 6);
      ctx.lineTo(fx + (102 * flashFrac + 24) * flick, 0);
      ctx.lineTo(fx - 2, 24 * flashFrac + 6);
      ctx.closePath();
      ctx.fill();

      ctx.fillStyle = '#fffbeb';
      ctx.globalAlpha = Math.min(1, flashFrac * 1.15);
      ctx.beginPath();
      ctx.arc(fx + 10, 0, 22 * flashFrac + 8, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.moveTo(fx, -13 * flashFrac - 4);
      ctx.lineTo(fx + (66 * flashFrac + 14) * flick, 0);
      ctx.lineTo(fx, 13 * flashFrac + 4);
      ctx.closePath();
      ctx.fill();

      ctx.globalCompositeOperation = prevComp;
    }
  } else if (hasFlash) {
    // RAILGUN / PLASMA: ostry impuls plazmowy z koncowki lufy (uwzglednia odrzut railRecoil)
    const rec = ps.railRecoil || 0;
    const fx = mLen - rec;
    ctx.fillStyle = ps.def.hasBakedStation ? '#38bdf8' : '#c084fc';
    ctx.globalAlpha = flashFrac * 0.78;
    ctx.beginPath();
    ctx.moveTo(fx - 6, -18 * flashFrac);
    ctx.lineTo(fx + 42 * flashFrac + 14, 0);
    ctx.lineTo(fx - 6, 18 * flashFrac);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = '#e0f2fe';
    ctx.globalAlpha = flashFrac * 0.92;
    ctx.beginPath();
    ctx.arc(fx + 4, 0, 14 * flashFrac + 4, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#ffffff';
    ctx.globalAlpha = flashFrac;
    ctx.beginPath();
    ctx.arc(fx + 4, 0, 8 * flashFrac + 2.5, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.globalAlpha = 1;
  ctx.restore();
}
