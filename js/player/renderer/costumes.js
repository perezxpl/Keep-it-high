// =========================================================================
// PLAYER/RENDERER/COSTUMES.JS - DEDYKOWANY RENDERER 2.5D 3 LEGENDARNYCH KOSTIUMOW
// SERAFIN (costume_seraphim), CYBER-RONIN (costume_cyber_ronin), ZNIWIARZ (costume_reaper_ghost)
// Pelna zgodnosc z 2-bone IK, celowaniem, odbiciem lewo/prawo, Skrzydlami, Aureola i Butami Hermesa
// WYDAJNOSC 60 FPS MOBILE: ZERO ctx.shadowBlur, ZERO ctx.clip(), ZERO alokacji w draw()
// =========================================================================

export const VALID_COSTUME_SKINS = Object.freeze({
  costume_seraphim: true,
  costume_cyber_ronin: true,
  costume_reaper_ghost: true
});

export function isValidCostumeId(id) {
  return !!(typeof id === 'string' && VALID_COSTUME_SKINS[id]);
}

const OUTLINE = '#0A0D12';

const COSTUME_PALETTES = Object.freeze({
  costume_seraphim: Object.freeze({
    base: '#EDEAE0',
    shade: '#B8C0CC',
    dark: '#1A202B',
    joint: '#262F40',
    accent: '#F5C451',
    accentDim: '#C99428',
    highlight: '#FFF6CC',
    backBase: '#C8CDD6',
    backShade: '#97A1B2',
    backAccent: '#C99428'
  }),
  costume_cyber_ronin: Object.freeze({
    base: '#171C26',
    plate: '#2A3345',
    plateLight: '#3C4860',
    steel: '#64748B',
    accent: '#FF8A00',
    accentCrimson: '#FF5C18',
    highlight: '#FFE082',
    bone: '#D6D1C4',
    backBase: '#10141C',
    backPlate: '#1E2534',
    backAccent: '#C2560A'
  }),
  costume_reaper_ghost: Object.freeze({
    base: '#1A1F28',
    plate: '#353F50',
    plateLight: '#4C5A70',
    strap: '#8B96A8',
    skull: '#E8E4D8',
    skullShade: '#C8C3B6',
    accent: '#FF9E1B',
    highlight: '#FFF0B8',
    backBase: '#12161D',
    backPlate: '#252C39',
    backStrap: '#606B7D'
  })
});

function getPal(costumeId) {
  return COSTUME_PALETTES[costumeId] || null;
}

// =========================================================================
// 1. GLOWA / HELM KOSTIUMU (PROFILE, FRONT, BACK)
// =========================================================================

export function drawCostumeHead(ctx, p, costumeId, mode = 'profile', isFemale = false) {
  const pal = getPal(costumeId);
  if (!ctx || !pal) return;

  ctx.save();
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';

  if (costumeId === 'costume_seraphim') {
    drawSeraphimHead(ctx, pal, mode, isFemale);
  } else if (costumeId === 'costume_cyber_ronin') {
    drawCyberRoninHead(ctx, pal, mode, isFemale);
  } else if (costumeId === 'costume_reaper_ghost') {
    drawReaperGhostHead(ctx, pal, mode, isFemale);
  }

  ctx.restore();
}

function drawSeraphimHead(ctx, pal, mode, isFemale) {
  const sx = isFemale ? 0.94 : 1.0;
  if (mode === 'profile') {
    // Opływowy ceramiczny helm taktyczny ze zlotym grzebieniem i gladkim zlotym wizjerem
    ctx.fillStyle = pal.dark;
    ctx.strokeStyle = OUTLINE;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(-4.8 * sx, 3.8);
    ctx.lineTo(3.8 * sx, 4.8);
    ctx.lineTo(5.6 * sx, 1.4);
    ctx.lineTo(-5.2 * sx, 0.8);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Glowna skorupa ceramiczna
    ctx.fillStyle = pal.base;
    ctx.beginPath();
    ctx.moveTo(-5.2 * sx, 2.2);
    ctx.quadraticCurveTo(-7.2 * sx, -1.6, -6.2 * sx, -6.2);
    ctx.quadraticCurveTo(-4.2 * sx, -10.2, 0.2 * sx, -10.2);
    ctx.quadraticCurveTo(5.0 * sx, -9.8, 6.2 * sx, -5.2);
    ctx.lineTo(6.6 * sx, -0.4);
    ctx.lineTo(4.8 * sx, 3.8);
    ctx.lineTo(-1.8 * sx, 3.2);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Chlodny cien na tylnej i dolnej krzywiznie helmu
    ctx.fillStyle = pal.shade;
    ctx.beginPath();
    ctx.moveTo(-5.0 * sx, 1.8);
    ctx.quadraticCurveTo(-6.6 * sx, -1.6, -5.6 * sx, -5.8);
    ctx.lineTo(-1.4 * sx, -5.6);
    ctx.lineTo(-1.0 * sx, 2.6);
    ctx.closePath();
    ctx.fill();

    // Zloty grzebien na gorze helmu
    ctx.fillStyle = pal.accent;
    ctx.strokeStyle = OUTLINE;
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(-4.4 * sx, -8.8);
    ctx.quadraticCurveTo(-0.4 * sx, -11.4, 4.6 * sx, -8.2);
    ctx.lineTo(3.4 * sx, -6.4);
    ctx.quadraticCurveTo(-0.4 * sx, -8.6, -3.6 * sx, -7.2);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Gladki, odbijajacy swiatlo zloty wizjer
    ctx.fillStyle = pal.accent;
    ctx.strokeStyle = OUTLINE;
    ctx.lineWidth = 1.25;
    ctx.beginPath();
    ctx.moveTo(0.2 * sx, -5.2);
    ctx.lineTo(6.1 * sx, -4.8);
    ctx.lineTo(6.5 * sx, -0.6);
    ctx.lineTo(1.4 * sx, 0.2);
    ctx.lineTo(-0.5 * sx, -2.6);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Ostry blysk na wizjerze (czytelnosc na ciemnych arenach)
    ctx.fillStyle = pal.highlight;
    ctx.beginPath();
    ctx.moveTo(1.2 * sx, -4.3);
    ctx.lineTo(5.3 * sx, -4.0);
    ctx.lineTo(4.7 * sx, -2.6);
    ctx.lineTo(0.8 * sx, -3.0);
    ctx.closePath();
    ctx.fill();

    // Tytanowa szczeka z cienka zlota linia
    ctx.fillStyle = pal.joint;
    ctx.strokeStyle = OUTLINE;
    ctx.lineWidth = 1.1;
    ctx.beginPath();
    ctx.moveTo(0.4 * sx, 0.8);
    ctx.lineTo(5.8 * sx, 0.2);
    ctx.lineTo(4.8 * sx, 3.6);
    ctx.lineTo(-0.4 * sx, 2.8);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Boczna oslona ucha z akcentem zlota
    ctx.fillStyle = pal.dark;
    ctx.beginPath();
    ctx.arc(-2.4 * sx, -1.6, 2.1, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = pal.accent;
    ctx.beginPath();
    ctx.arc(-2.4 * sx, -1.6, 0.9, 0, Math.PI * 2);
    ctx.fill();
    return;
  }

  // Widok front / back
  ctx.fillStyle = pal.base;
  ctx.strokeStyle = OUTLINE;
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.ellipse(0, -1.6, 5.8 * sx, 7.0, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = pal.shade;
  ctx.beginPath();
  ctx.ellipse(1.6 * sx, -1.4, 3.2 * sx, 6.2, 0, -Math.PI * 0.45, Math.PI * 0.45);
  ctx.fill();

  // Zloty grzebien
  ctx.fillStyle = pal.accent;
  ctx.fillRect(-1.1, -9.2, 2.2, 5.2);
  ctx.strokeRect(-1.1, -9.2, 2.2, 5.2);

  if (mode === 'front') {
    ctx.fillStyle = pal.accent;
    ctx.beginPath();
    ctx.moveTo(-4.6 * sx, -3.6);
    ctx.lineTo(0, -4.6);
    ctx.lineTo(4.6 * sx, -3.6);
    ctx.lineTo(3.8 * sx, 0.2);
    ctx.lineTo(0, 1.0);
    ctx.lineTo(-3.8 * sx, 0.2);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = pal.highlight;
    ctx.fillRect(-3.2 * sx, -3.1, 3.0 * sx, 1.2);
  }
}

function drawCyberRoninHead(ctx, pal, mode, isFemale) {
  const sx = isFemale ? 0.94 : 1.0;
  if (mode === 'profile') {
    // Oslona karku shikoro (segmentowana plyta z tylu helmu)
    ctx.fillStyle = pal.plate;
    ctx.strokeStyle = OUTLINE;
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(-4.2 * sx, -1.2);
    ctx.lineTo(-8.2 * sx, 2.6);
    ctx.lineTo(-5.8 * sx, 4.4);
    ctx.lineTo(-2.6 * sx, 2.6);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Kanciasty taktyczny helm kabuto
    ctx.fillStyle = pal.base;
    ctx.strokeStyle = OUTLINE;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(-5.6 * sx, 1.2);
    ctx.lineTo(-6.8 * sx, -5.2);
    ctx.lineTo(-3.2 * sx, -9.8);
    ctx.lineTo(2.4 * sx, -9.6);
    ctx.lineTo(6.2 * sx, -5.4);
    ctx.lineTo(6.4 * sx, -1.6);
    ctx.lineTo(4.8 * sx, 3.8);
    ctx.lineTo(-2.0 * sx, 3.2);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Gorna plyta pancerza kabuto (jasniejszy grafit dla czytelnosci)
    ctx.fillStyle = pal.plate;
    ctx.beginPath();
    ctx.moveTo(-5.8 * sx, -4.4);
    ctx.lineTo(-2.8 * sx, -9.0);
    ctx.lineTo(2.2 * sx, -8.8);
    ctx.lineTo(5.8 * sx, -4.8);
    ctx.lineTo(-1.0 * sx, -3.4);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Ostry samurajski grzebien czolowy (maedate) w karmazynie/bursztynie
    ctx.fillStyle = pal.accentCrimson;
    ctx.strokeStyle = OUTLINE;
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(2.4 * sx, -8.0);
    ctx.lineTo(6.8 * sx, -11.4);
    ctx.lineTo(5.6 * sx, -6.2);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Krawedz bursztynowa na skorupie
    ctx.strokeStyle = pal.accent;
    ctx.lineWidth = 1.25;
    ctx.beginPath();
    ctx.moveTo(-5.2 * sx, -4.6);
    ctx.lineTo(5.4 * sx, -4.6);
    ctx.stroke();

    // Waska, ostro swiecaca bursztynowa szczelina wizjera
    ctx.fillStyle = '#090C11';
    ctx.fillRect(0.2 * sx, -4.0, 6.2 * sx, 2.5);
    ctx.fillStyle = pal.accent;
    ctx.beginPath();
    ctx.moveTo(0.8 * sx, -3.5);
    ctx.lineTo(6.3 * sx, -3.2);
    ctx.lineTo(6.0 * sx, -1.9);
    ctx.lineTo(1.2 * sx, -2.2);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = pal.highlight;
    ctx.fillRect(2.0 * sx, -3.0, 3.6 * sx, 0.85);

    // Balistyczna polmaska Oni z ostrymi zebami w kolorze kosci/stali
    ctx.fillStyle = pal.plate;
    ctx.strokeStyle = OUTLINE;
    ctx.lineWidth = 1.3;
    ctx.beginPath();
    ctx.moveTo(-0.8 * sx, -0.8);
    ctx.lineTo(6.4 * sx, -1.0);
    ctx.lineTo(5.4 * sx, 4.2);
    ctx.lineTo(0.0 * sx, 3.6);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Zeby/szczeka Oni (wyrazny jasny kontrast na ciemnym karbonie)
    ctx.fillStyle = pal.bone;
    ctx.beginPath();
    ctx.moveTo(0.8 * sx, 1.0);
    ctx.lineTo(2.0 * sx, 2.5);
    ctx.lineTo(3.0 * sx, 0.8);
    ctx.lineTo(4.0 * sx, 2.6);
    ctx.lineTo(5.4 * sx, 0.6);
    ctx.lineTo(5.0 * sx, 3.4);
    ctx.lineTo(1.2 * sx, 3.0);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = OUTLINE;
    ctx.lineWidth = 0.9;
    ctx.stroke();
    return;
  }

  // Widok front / back
  ctx.fillStyle = pal.base;
  ctx.strokeStyle = OUTLINE;
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(-6.2 * sx, 1.0);
  ctx.lineTo(-5.8 * sx, -6.2);
  ctx.lineTo(0, -9.8);
  ctx.lineTo(5.8 * sx, -6.2);
  ctx.lineTo(6.2 * sx, 1.0);
  ctx.lineTo(3.8 * sx, 4.6);
  ctx.lineTo(-3.8 * sx, 4.6);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = pal.accentCrimson;
  ctx.beginPath();
  ctx.moveTo(0, -11.2);
  ctx.lineTo(2.4, -7.2);
  ctx.lineTo(0, -5.8);
  ctx.lineTo(-2.4, -7.2);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  if (mode === 'front') {
    ctx.fillStyle = pal.accent;
    ctx.fillRect(-4.4 * sx, -3.5, 8.8 * sx, 1.5);
    ctx.fillStyle = pal.highlight;
    ctx.fillRect(-2.6 * sx, -3.2, 5.2 * sx, 0.7);

    ctx.fillStyle = pal.bone;
    ctx.beginPath();
    ctx.moveTo(-3.6 * sx, 0.6);
    ctx.lineTo(-1.8 * sx, 2.6);
    ctx.lineTo(0, 0.8);
    ctx.lineTo(1.8 * sx, 2.6);
    ctx.lineTo(3.6 * sx, 0.6);
    ctx.lineTo(2.8 * sx, 3.6);
    ctx.lineTo(-2.8 * sx, 3.6);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  }
}

function drawReaperGhostHead(ctx, pal, mode, isFemale) {
  const sx = isFemale ? 0.94 : 1.0;
  if (mode === 'profile') {
    // Ciemny kaptur / helm balistyczny Spec-Ops
    ctx.fillStyle = pal.base;
    ctx.strokeStyle = OUTLINE;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(-5.6 * sx, 3.6);
    ctx.quadraticCurveTo(-7.6 * sx, -1.2, -6.6 * sx, -6.4);
    ctx.quadraticCurveTo(-4.4 * sx, -10.2, 0.4 * sx, -10.0);
    ctx.quadraticCurveTo(4.6 * sx, -9.6, 5.6 * sx, -5.4);
    ctx.lineTo(5.6 * sx, 2.6);
    ctx.lineTo(2.0 * sx, 4.4);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Krawedz skorupy helmu / kaptura (kontrastowa stal)
    ctx.fillStyle = pal.plate;
    ctx.beginPath();
    ctx.moveTo(-5.4 * sx, -4.6);
    ctx.quadraticCurveTo(-3.6 * sx, -9.2, 0.8 * sx, -9.2);
    ctx.quadraticCurveTo(4.2 * sx, -8.8, 5.2 * sx, -5.2);
    ctx.lineTo(-1.2 * sx, -3.6);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Bialo-kostna balistyczna maska czaszki
    ctx.fillStyle = pal.skull;
    ctx.strokeStyle = OUTLINE;
    ctx.lineWidth = 1.3;
    ctx.beginPath();
    ctx.moveTo(-0.6 * sx, -4.2);
    ctx.lineTo(5.6 * sx, -4.2);
    ctx.lineTo(6.4 * sx, -0.6);
    ctx.lineTo(5.2 * sx, 4.4);
    ctx.lineTo(0.2 * sx, 3.8);
    ctx.lineTo(-1.2 * sx, 0.6);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Ciemny oczodol, jama nosowa i zeby czaszki
    ctx.fillStyle = '#0B0E14';
    ctx.beginPath();
    ctx.ellipse(3.3 * sx, -2.0, 1.75, 1.35, -0.1, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(5.1 * sx, -0.2);
    ctx.lineTo(6.1 * sx, 0.6);
    ctx.lineTo(4.9 * sx, 0.9);
    ctx.closePath();
    ctx.fill();

    // Rzad linii zebow na szczece czaszki
    ctx.strokeStyle = '#0B0E14';
    ctx.lineWidth = 0.95;
    ctx.beginPath();
    ctx.moveTo(1.2 * sx, 2.2);
    ctx.lineTo(5.5 * sx, 2.2);
    ctx.moveTo(2.2 * sx, 1.5);
    ctx.lineTo(2.2 * sx, 3.4);
    ctx.moveTo(3.5 * sx, 1.5);
    ctx.lineTo(3.5 * sx, 3.6);
    ctx.moveTo(4.7 * sx, 1.5);
    ctx.lineTo(4.7 * sx, 3.4);
    ctx.stroke();

    // Potrojne gogle NVG na czole z 3 ostrymi bursztynowymi soczewkami
    ctx.fillStyle = pal.plate;
    ctx.strokeStyle = OUTLINE;
    ctx.lineWidth = 1.25;
    ctx.beginPath();
    ctx.moveTo(2.2 * sx, -8.8);
    ctx.lineTo(7.4 * sx, -8.4);
    ctx.lineTo(7.8 * sx, -4.4);
    ctx.lineTo(2.6 * sx, -4.6);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // 3 soczewki NVG (natychmiast rozpoznawalny znak Zniwiarza)
    ctx.fillStyle = pal.accent;
    ctx.beginPath();
    ctx.arc(4.2 * sx, -6.8, 1.25, 0, Math.PI * 2);
    ctx.arc(6.6 * sx, -7.2, 1.35, 0, Math.PI * 2);
    ctx.arc(6.5 * sx, -5.0, 1.20, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = pal.highlight;
    ctx.beginPath();
    ctx.arc(4.2 * sx, -6.8, 0.55, 0, Math.PI * 2);
    ctx.arc(6.6 * sx, -7.2, 0.60, 0, Math.PI * 2);
    ctx.arc(6.5 * sx, -5.0, 0.52, 0, Math.PI * 2);
    ctx.fill();
    return;
  }

  // Widok front / back
  ctx.fillStyle = pal.base;
  ctx.strokeStyle = OUTLINE;
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.ellipse(0, -1.6, 6.0 * sx, 7.2, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  if (mode === 'front') {
    // Maska czaszki
    ctx.fillStyle = pal.skull;
    ctx.beginPath();
    ctx.moveTo(-4.4 * sx, -3.2);
    ctx.lineTo(4.4 * sx, -3.2);
    ctx.lineTo(3.8 * sx, 3.6);
    ctx.lineTo(0, 5.0);
    ctx.lineTo(-3.8 * sx, 3.6);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Oczodoly
    ctx.fillStyle = '#0B0E14';
    ctx.beginPath();
    ctx.ellipse(-2.0 * sx, -1.2, 1.4, 1.2, 0, 0, Math.PI * 2);
    ctx.ellipse(2.0 * sx, -1.2, 1.4, 1.2, 0, 0, Math.PI * 2);
    ctx.fill();

    // Potrojne gogle NVG nad czolem
    ctx.fillStyle = pal.plate;
    ctx.fillRect(-5.2 * sx, -7.8, 10.4 * sx, 3.4);
    ctx.strokeRect(-5.2 * sx, -7.8, 10.4 * sx, 3.4);

    ctx.fillStyle = pal.accent;
    ctx.beginPath();
    ctx.arc(-3.2 * sx, -6.1, 1.2, 0, Math.PI * 2);
    ctx.arc(0, -6.5, 1.35, 0, Math.PI * 2);
    ctx.arc(3.2 * sx, -6.1, 1.2, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = pal.highlight;
    ctx.beginPath();
    ctx.arc(-3.2 * sx, -6.1, 0.5, 0, Math.PI * 2);
    ctx.arc(0, -6.5, 0.55, 0, Math.PI * 2);
    ctx.arc(3.2 * sx, -6.1, 0.5, 0, Math.PI * 2);
    ctx.fill();
  }
}

// =========================================================================
// 2. TULOW, MIEDNICA, PAS I KOLNIERZ KOSTIUMU
// =========================================================================

export function drawCostumeTorso(ctx, p, v, costumeId, shoulderHalfW, waistHalfW, waistY, fDir, neckBackX, neckFrontX, isLookingAway) {
  const pal = getPal(costumeId);
  if (!ctx || !pal) return;

  ctx.save();
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';

  const isFemale = !!(v && (v.isFemale || v.gender === 'female'));
  const shW = shoulderHalfW;
  const waW = waistHalfW;

  // 1. SZYJA / KOLNIERZ OPANCERZONY
  ctx.fillStyle = costumeId === 'costume_seraphim' ? pal.dark : (costumeId === 'costume_reaper_ghost' ? pal.plate : pal.base);
  ctx.strokeStyle = OUTLINE;
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.moveTo(neckBackX * 1.15, -29.2);
  ctx.lineTo(neckBackX * 1.25, -23.0);
  ctx.lineTo(neckFrontX * 1.28, -22.2);
  ctx.lineTo(neckFrontX * 1.10, -28.4);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Wysoki kolnierz balistyczny Zniwiarza
  if (costumeId === 'costume_reaper_ghost') {
    ctx.fillStyle = pal.plateLight;
    ctx.beginPath();
    ctx.moveTo(-fDir * (shW * 0.96), -23.6);
    ctx.lineTo(-fDir * (shW * 0.72), -28.4);
    ctx.lineTo(fDir * (shW * 0.65), -27.2);
    ctx.lineTo(fDir * (shW * 0.92), -22.6);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  }

  // 2. MIEDNICA I OSLONY BIODROWE
  ctx.fillStyle = costumeId === 'costume_seraphim' ? pal.dark : pal.base;
  ctx.strokeStyle = OUTLINE;
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(-fDir * waW, -2.4);
  ctx.lineTo(-fDir * (waW + (isFemale ? 1.8 : 0.7)), 4.4);
  ctx.lineTo(fDir * (waW + 0.6), 4.0);
  ctx.lineTo(fDir * waW, -2.4);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // 3. GLOWNA BRYLA PANCERZA TORSU
  const torsoTopY = -23.4;
  const torsoBotY = waistY + 1.2;

  if (costumeId === 'costume_seraphim') {
    // Baza tytanowa pod ceramika
    ctx.fillStyle = pal.dark;
    ctx.beginPath();
    ctx.moveTo(-fDir * (shW * 1.04), torsoTopY);
    ctx.lineTo(fDir * (shW * 1.08), torsoTopY + 0.8);
    ctx.lineTo(fDir * (waW * 1.02), torsoBotY);
    ctx.lineTo(-fDir * (waW * 1.02), torsoBotY);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Ceramiczny napierśnik #EDEAE0 z chlodnym cieniem #B8C0CC
    ctx.fillStyle = pal.base;
    ctx.beginPath();
    ctx.moveTo(-fDir * (shW * 0.95), torsoTopY + 0.5);
    ctx.lineTo(fDir * (shW * 1.12), torsoTopY + 1.2);
    ctx.lineTo(fDir * (waW * 1.04), -10.5);
    ctx.lineTo(fDir * (waW * 0.75), -5.6);
    ctx.lineTo(-fDir * (waW * 0.88), -6.6);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Cien na tylnej krawedzi napierśnika
    ctx.fillStyle = pal.shade;
    ctx.beginPath();
    ctx.moveTo(-fDir * (shW * 0.90), torsoTopY + 1.2);
    ctx.lineTo(-fDir * (shW * 0.15), torsoTopY + 1.6);
    ctx.lineTo(-fDir * (waW * 0.15), -6.2);
    ctx.lineTo(-fDir * (waW * 0.82), -6.8);
    ctx.closePath();
    ctx.fill();

    // Cienkie zlote linie podzialu plyt
    ctx.strokeStyle = pal.accent;
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(-fDir * (shW * 0.72), -18.0);
    ctx.lineTo(fDir * (shW * 0.95), -16.8);
    ctx.moveTo(-fDir * (waW * 0.65), -11.4);
    ctx.lineTo(fDir * (waW * 0.85), -10.8);
    ctx.stroke();

    // Zloto-bialy rdzen energetyczny na klatce piersiowej
    if (!isLookingAway) {
      const cx = fDir * (shW * 0.56);
      const cy = -16.8;
      ctx.fillStyle = pal.dark;
      ctx.strokeStyle = pal.accent;
      ctx.lineWidth = 1.1;
      ctx.beginPath();
      ctx.moveTo(cx, cy - 3.0);
      ctx.lineTo(cx + 2.2, cy);
      ctx.lineTo(cx, cy + 3.0);
      ctx.lineTo(cx - 2.2, cy);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = pal.highlight;
      ctx.beginPath();
      ctx.moveTo(cx, cy - 1.5);
      ctx.lineTo(cx + 1.0, cy);
      ctx.lineTo(cx, cy + 1.5);
      ctx.lineTo(cx - 1.0, cy);
      ctx.closePath();
      ctx.fill();
    }

    // Zloty pas i ceramiczna oslona bioder
    ctx.fillStyle = pal.dark;
    ctx.strokeStyle = OUTLINE;
    ctx.lineWidth = 1.3;
    ctx.fillRect(-waW - 0.4, -5.0, (waW + 0.4) * 2, 3.4);
    ctx.strokeRect(-waW - 0.4, -5.0, (waW + 0.4) * 2, 3.4);
    ctx.fillStyle = pal.accent;
    ctx.fillRect(fDir * (waW * 0.15) - 1.6, -4.6, 3.2, 2.5);
  } else if (costumeId === 'costume_cyber_ronin') {
    // Karbonowy korpus pancerza samurajskiego
    ctx.fillStyle = pal.base;
    ctx.beginPath();
    ctx.moveTo(-fDir * (shW * 1.08), torsoTopY);
    ctx.lineTo(fDir * (shW * 1.12), torsoTopY + 0.8);
    ctx.lineTo(fDir * (waW * 1.06), torsoBotY);
    ctx.lineTo(-fDir * (waW * 1.06), torsoBotY);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Segmentowane plyty piersiowe (do-maru) dla wyraznego kontrastu
    for (let i = 0; i < 3; i++) {
      const py = -21.8 + i * 5.2;
      const pw = (i === 0 ? shW : (i === 1 ? (shW + waW) * 0.5 : waW)) * 1.02;
      ctx.fillStyle = i === 0 ? pal.plateLight : pal.plate;
      ctx.strokeStyle = OUTLINE;
      ctx.lineWidth = 1.3;
      ctx.beginPath();
      ctx.moveTo(-fDir * pw, py);
      ctx.lineTo(fDir * pw, py + 0.6);
      ctx.lineTo(fDir * (pw * 0.94), py + 4.4);
      ctx.lineTo(-fDir * (pw * 0.94), py + 3.8);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }

    // Karmazynowo-bursztynowe krawedzie plyt pancerza
    ctx.strokeStyle = pal.accentCrimson;
    ctx.lineWidth = 1.35;
    ctx.beginPath();
    ctx.moveTo(-fDir * (shW * 0.96), -21.2);
    ctx.lineTo(fDir * (shW * 1.04), -20.6);
    ctx.stroke();

    ctx.strokeStyle = pal.accent;
    ctx.lineWidth = 1.15;
    ctx.beginPath();
    ctx.moveTo(-fDir * (waW * 0.92), -11.0);
    ctx.lineTo(fDir * (waW * 0.98), -10.5);
    ctx.stroke();

    // Pas taktyczny obi z bursztynowa klamra i tassetami
    ctx.fillStyle = pal.plate;
    ctx.strokeStyle = OUTLINE;
    ctx.lineWidth = 1.3;
    ctx.fillRect(-waW - 0.5, -5.2, (waW + 0.5) * 2, 3.8);
    ctx.strokeRect(-waW - 0.5, -5.2, (waW + 0.5) * 2, 3.8);

    ctx.fillStyle = pal.accent;
    ctx.fillRect(fDir * (waW * 0.35) - 1.5, -4.6, 3.0, 2.4);

    // Krotkie boczne tasety biodrowe
    ctx.fillStyle = pal.plate;
    ctx.beginPath();
    ctx.moveTo(-fDir * (waW * 0.85), -1.4);
    ctx.lineTo(fDir * (waW * 0.85), -1.4);
    ctx.lineTo(fDir * (waW * 1.05), 3.4);
    ctx.lineTo(-fDir * (waW * 1.05), 3.4);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  } else if (costumeId === 'costume_reaper_ghost') {
    // Gleboki matowy grafit bazowy
    ctx.fillStyle = pal.base;
    ctx.beginPath();
    ctx.moveTo(-fDir * (shW * 1.08), torsoTopY);
    ctx.lineTo(fDir * (shW * 1.12), torsoTopY + 0.8);
    ctx.lineTo(fDir * (waW * 1.06), torsoBotY);
    ctx.lineTo(-fDir * (waW * 1.06), torsoBotY);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Wyrazne stalowe plyty kamizelki taktycznej #353F50
    ctx.fillStyle = pal.plate;
    ctx.strokeStyle = OUTLINE;
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(-fDir * (shW * 0.94), -21.8);
    ctx.lineTo(fDir * (shW * 1.04), -21.2);
    ctx.lineTo(fDir * (waW * 1.06), -6.4);
    ctx.lineTo(-fDir * (waW * 0.96), -6.8);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Kontrastowy stalowy skos gornej plyty
    ctx.fillStyle = pal.plateLight;
    ctx.beginPath();
    ctx.moveTo(-fDir * (shW * 0.80), -21.4);
    ctx.lineTo(fDir * (shW * 0.96), -20.8);
    ctx.lineTo(fDir * (shW * 0.84), -14.8);
    ctx.lineTo(-fDir * (shW * 0.72), -15.4);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Kontrastowe szare pasy nosne (czytelnosc na ciemnych mapach)
    ctx.fillStyle = pal.strap;
    ctx.fillRect(fDir * (shW * 0.22) - 1.2, -23.0, 2.4, 16.5);
    ctx.strokeStyle = OUTLINE;
    ctx.lineWidth = 0.9;
    ctx.strokeRect(fDir * (shW * 0.22) - 1.2, -23.0, 2.4, 16.5);

    // Ladownice magazynkow na dole kamizelki
    ctx.fillStyle = pal.base;
    ctx.strokeStyle = pal.strap;
    ctx.lineWidth = 0.85;
    ctx.fillRect(-waW * 0.72, -12.6, waW * 1.48, 4.8);
    ctx.strokeRect(-waW * 0.72, -12.6, waW * 1.48, 4.8);

    // Pas Spec-Ops z kontrastowa klamra
    ctx.fillStyle = pal.plate;
    ctx.strokeStyle = OUTLINE;
    ctx.lineWidth = 1.3;
    ctx.fillRect(-waW - 0.5, -5.0, (waW + 0.5) * 2, 3.5);
    ctx.strokeRect(-waW - 0.5, -5.0, (waW + 0.5) * 2, 3.5);
    ctx.fillStyle = pal.strap;
    ctx.fillRect(fDir * (waW * 0.45) - 1.4, -4.4, 2.8, 2.3);
  }

  ctx.restore();
}

// =========================================================================
// 3. RAMIONA 2-BONE IK (NARAMIENNIKI + PRZEDRAMIONA KOSTIUMU)
// =========================================================================

export function drawCostumeUpperArm(ctx, upperLen, muscle, isFront, costumeId) {
  const pal = getPal(costumeId);
  if (!ctx || !pal) return;

  ctx.save();
  ctx.lineJoin = 'round';
  const armH = 3.5 * muscle;
  const pauldronH = 4.6 * muscle;

  if (costumeId === 'costume_seraphim') {
    // Tytanowy podklad ramienia
    ctx.fillStyle = pal.dark;
    ctx.strokeStyle = OUTLINE;
    ctx.lineWidth = 1.35;
    ctx.beginPath();
    ctx.roundRect ? ctx.roundRect(-1.0, -armH * 0.86, upperLen + 1.8, armH * 1.72, 2.0) : ctx.rect(-1.0, -armH * 0.86, upperLen + 1.8, armH * 1.72);
    ctx.fill();
    ctx.stroke();

    // Ceramiczny naramiennik + zlota krawedz
    ctx.fillStyle = isFront ? pal.base : pal.backBase;
    ctx.beginPath();
    ctx.arc(0, 0, pauldronH * 0.94, Math.PI * 0.5, -Math.PI * 0.5, false);
    ctx.lineTo(upperLen * 0.66, -armH * 1.08);
    ctx.lineTo(upperLen * 0.74, 0);
    ctx.lineTo(upperLen * 0.66, armH * 1.08);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.strokeStyle = isFront ? pal.accent : pal.backAccent;
    ctx.lineWidth = 1.25;
    ctx.beginPath();
    ctx.moveTo(upperLen * 0.54, -armH * 0.96);
    ctx.lineTo(upperLen * 0.62, 0);
    ctx.lineTo(upperLen * 0.54, armH * 0.96);
    ctx.stroke();
  } else if (costumeId === 'costume_cyber_ronin') {
    // Karbonowe ramie bazowe
    ctx.fillStyle = isFront ? pal.base : pal.backBase;
    ctx.strokeStyle = OUTLINE;
    ctx.lineWidth = 1.35;
    ctx.beginPath();
    ctx.roundRect ? ctx.roundRect(-1.0, -armH * 0.88, upperLen + 1.8, armH * 1.76, 1.5) : ctx.rect(-1.0, -armH * 0.88, upperLen + 1.8, armH * 1.76);
    ctx.fill();
    ctx.stroke();

    // Segmentowane samurajskie naramienniki (sode) z karmazynowo-bursztynowa krawedzia
    const pCol = isFront ? pal.plate : pal.backPlate;
    ctx.fillStyle = pCol;
    for (let i = 0; i < 2; i++) {
      const x0 = -1.2 + i * (upperLen * 0.34);
      const wSeg = upperLen * 0.42;
      const hSeg = (i === 0 ? pauldronH * 1.06 : pauldronH * 0.94);
      ctx.beginPath();
      ctx.moveTo(x0, -hSeg);
      ctx.lineTo(x0 + wSeg, -hSeg * 0.92);
      ctx.lineTo(x0 + wSeg + 0.8, hSeg * 0.92);
      ctx.lineTo(x0, hSeg);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }

    ctx.strokeStyle = isFront ? pal.accentCrimson : pal.backAccent;
    ctx.lineWidth = 1.3;
    ctx.beginPath();
    ctx.moveTo(-0.4, -pauldronH * 0.96);
    ctx.lineTo(-0.4, pauldronH * 0.96);
    ctx.stroke();

    ctx.strokeStyle = isFront ? pal.accent : pal.backAccent;
    ctx.lineWidth = 1.1;
    ctx.beginPath();
    ctx.moveTo(upperLen * 0.64, -pauldronH * 0.82);
    ctx.lineTo(upperLen * 0.64, pauldronH * 0.82);
    ctx.stroke();
  } else if (costumeId === 'costume_reaper_ghost') {
    // Matowy rekaw Spec-Ops z naramiennikiem i pasem taktycznym
    ctx.fillStyle = isFront ? pal.base : pal.backBase;
    ctx.strokeStyle = OUTLINE;
    ctx.lineWidth = 1.35;
    ctx.beginPath();
    ctx.roundRect ? ctx.roundRect(-1.2, -armH * 0.96, upperLen + 2.0, armH * 1.92, 2.0) : ctx.rect(-1.2, -armH * 0.96, upperLen + 2.0, armH * 1.92);
    ctx.fill();
    ctx.stroke();

    // Stalowa plyta naramienna
    ctx.fillStyle = isFront ? pal.plate : pal.backPlate;
    ctx.beginPath();
    ctx.arc(0, 0, armH * 1.08, Math.PI * 0.5, -Math.PI * 0.5, false);
    ctx.lineTo(upperLen * 0.54, -armH * 1.02);
    ctx.lineTo(upperLen * 0.54, armH * 1.02);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Szara naszywka / pasek kontrastowy
    ctx.fillStyle = isFront ? pal.strap : pal.backStrap;
    ctx.fillRect(upperLen * 0.22, -armH * 0.55, 2.4, armH * 1.1);
  }

  ctx.restore();
}

export function drawCostumeForearm(ctx, foreLen, elbowR, wristR, isFront, costumeId) {
  const pal = getPal(costumeId);
  if (!ctx || !pal) return;

  ctx.save();
  ctx.lineJoin = 'round';
  ctx.strokeStyle = OUTLINE;
  ctx.lineWidth = 1.3;

  // Przegub lokcia
  ctx.fillStyle = costumeId === 'costume_seraphim' ? pal.dark : (isFront ? pal.plate : pal.backPlate);
  ctx.beginPath();
  ctx.arc(0, 0, elbowR * 0.95, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Karwasz / przedramie pancerne
  const mainCol = costumeId === 'costume_seraphim'
    ? (isFront ? pal.base : pal.backBase)
    : (isFront ? pal.base : pal.backBase);
  ctx.fillStyle = mainCol;
  ctx.beginPath();
  ctx.moveTo(0, -elbowR * 0.98);
  ctx.lineTo(foreLen * 0.88, -wristR * 1.12);
  ctx.lineTo(foreLen * 0.88, wristR * 1.12);
  ctx.lineTo(0, elbowR * 0.98);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  if (costumeId === 'costume_seraphim') {
    ctx.fillStyle = isFront ? pal.accent : pal.backAccent;
    ctx.fillRect(foreLen * 0.22, -elbowR * 0.28, foreLen * 0.52, elbowR * 0.56);
  } else if (costumeId === 'costume_cyber_ronin') {
    ctx.fillStyle = isFront ? pal.plate : pal.backPlate;
    ctx.fillRect(foreLen * 0.14, -elbowR * 0.82, foreLen * 0.62, elbowR * 1.64);
    ctx.strokeRect(foreLen * 0.14, -elbowR * 0.82, foreLen * 0.62, elbowR * 1.64);
    ctx.fillStyle = isFront ? pal.accent : pal.backAccent;
    ctx.fillRect(foreLen * 0.64, -wristR * 0.95, 1.5, wristR * 1.9);
  } else if (costumeId === 'costume_reaper_ghost') {
    ctx.fillStyle = isFront ? pal.plate : pal.backPlate;
    ctx.fillRect(foreLen * 0.12, -elbowR * 0.72, foreLen * 0.55, elbowR * 1.44);
    ctx.strokeRect(foreLen * 0.12, -elbowR * 0.72, foreLen * 0.55, elbowR * 1.44);
    ctx.fillStyle = isFront ? pal.strap : pal.backStrap;
    ctx.fillRect(foreLen * 0.66, -wristR * 0.92, 1.6, wristR * 1.84);
  }

  ctx.restore();
}

// =========================================================================
// 4. NOGI 2-BONE IK (UDA, LYDKI I BUTY KOSTIUMU — ZGODNE Z BUTAMI HERMESA)
// =========================================================================

export function drawCostumeThigh(ctx, l1, thighHalfH, muscle, isFront, costumeId) {
  const pal = getPal(costumeId);
  if (!ctx || !pal) return;

  ctx.save();
  ctx.lineJoin = 'round';
  ctx.strokeStyle = OUTLINE;
  ctx.lineWidth = 1.45;

  const baseCol = costumeId === 'costume_seraphim'
    ? (isFront ? pal.base : pal.backBase)
    : (isFront ? pal.base : pal.backBase);

  // Glowny ksztalt opancerzonego uda (zgodny z geometria 2-bone IK)
  ctx.fillStyle = baseCol;
  ctx.beginPath();
  ctx.moveTo(0, thighHalfH);
  ctx.quadraticCurveTo(-thighHalfH * 0.4, 0, 0, -thighHalfH);
  ctx.lineTo(l1 - 1.0, -3.4 * muscle);
  ctx.lineTo(l1 - 1.0, 3.2 * muscle);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  if (costumeId === 'costume_seraphim') {
    // Tytanowa wstawka tylna + przednia plyta ceramiczna ze zlotym akcentem
    ctx.fillStyle = pal.dark;
    ctx.fillRect(l1 * 0.15, 0.8 * muscle, l1 * 0.72, thighHalfH * 0.65);

    ctx.fillStyle = isFront ? pal.shade : pal.backShade;
    ctx.beginPath();
    ctx.moveTo(l1 * 0.16, -thighHalfH * 0.94);
    ctx.lineTo(l1 * 0.86, -3.2 * muscle);
    ctx.lineTo(l1 * 0.82, 0.6 * muscle);
    ctx.lineTo(l1 * 0.12, 0.4 * muscle);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.strokeStyle = isFront ? pal.accent : pal.backAccent;
    ctx.lineWidth = 1.15;
    ctx.beginPath();
    ctx.moveTo(l1 * 0.22, -thighHalfH * 0.45);
    ctx.lineTo(l1 * 0.82, -1.6 * muscle);
    ctx.stroke();
  } else if (costumeId === 'costume_cyber_ronin') {
    // Przednia plyta pancerza udowego z bursztynowym paskiem
    ctx.fillStyle = isFront ? pal.plate : pal.backPlate;
    ctx.beginPath();
    ctx.moveTo(l1 * 0.14, -thighHalfH * 0.95);
    ctx.lineTo(l1 * 0.86, -3.3 * muscle);
    ctx.lineTo(l1 * 0.82, 1.2 * muscle);
    ctx.lineTo(l1 * 0.12, 1.5 * muscle);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.strokeStyle = isFront ? pal.accent : pal.backAccent;
    ctx.lineWidth = 1.15;
    ctx.beginPath();
    ctx.moveTo(l1 * 0.20, -thighHalfH * 0.65);
    ctx.lineTo(l1 * 0.82, -2.0 * muscle);
    ctx.stroke();
  } else if (costumeId === 'costume_reaper_ghost') {
    // Panel udowy Spec-Ops z pasami kontrastowymi
    ctx.fillStyle = isFront ? pal.plate : pal.backPlate;
    ctx.fillRect(l1 * 0.22, -thighHalfH * 0.78, l1 * 0.52, thighHalfH * 1.48);
    ctx.strokeRect(l1 * 0.22, -thighHalfH * 0.78, l1 * 0.52, thighHalfH * 1.48);

    ctx.fillStyle = isFront ? pal.strap : pal.backStrap;
    ctx.fillRect(l1 * 0.30, -thighHalfH * 0.92, 1.8, thighHalfH * 1.82);
    ctx.fillRect(l1 * 0.60, -thighHalfH * 0.84, 1.8, thighHalfH * 1.66);
  }

  ctx.restore();
}

export function drawCostumeShin(ctx, l2, calfBulge, achillesHalfW, muscle, isFront, costumeId) {
  const pal = getPal(costumeId);
  if (!ctx || !pal) return;

  ctx.save();
  ctx.lineJoin = 'round';
  ctx.strokeStyle = OUTLINE;
  ctx.lineWidth = 1.45;

  const endX = l2 - 3.6;

  // Przegub kolanowy / nakolannik
  ctx.fillStyle = costumeId === 'costume_seraphim'
    ? (isFront ? pal.accent : pal.backAccent)
    : (isFront ? pal.plate : pal.backPlate);
  ctx.beginPath();
  ctx.arc(0, -0.4 * muscle, 3.5 * muscle, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Glowna lydka
  ctx.fillStyle = costumeId === 'costume_seraphim'
    ? (isFront ? pal.dark : pal.dark)
    : (isFront ? pal.base : pal.backBase);
  ctx.beginPath();
  ctx.moveTo(0, -3.4 * muscle);
  ctx.lineTo(endX, -achillesHalfW * 1.25);
  ctx.lineTo(endX, achillesHalfW * 1.25);
  ctx.quadraticCurveTo(l2 * 0.36, calfBulge * 1.02, 0, 3.2 * muscle);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Przedni nagolennik (-Y to przod piszczeli!)
  if (costumeId === 'costume_seraphim') {
    ctx.fillStyle = isFront ? pal.base : pal.backBase;
    ctx.beginPath();
    ctx.moveTo(2.4, -3.8 * muscle);
    ctx.lineTo(endX, -achillesHalfW * 1.32);
    ctx.lineTo(endX - 0.8, 0.8 * muscle);
    ctx.lineTo(2.0, 0.6 * muscle);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.strokeStyle = isFront ? pal.accent : pal.backAccent;
    ctx.lineWidth = 1.1;
    ctx.beginPath();
    ctx.moveTo(3.2, -2.2 * muscle);
    ctx.lineTo(endX - 1.2, -1.2 * muscle);
    ctx.stroke();
  } else if (costumeId === 'costume_cyber_ronin') {
    ctx.fillStyle = isFront ? pal.plate : pal.backPlate;
    ctx.beginPath();
    ctx.moveTo(2.2, -3.9 * muscle);
    ctx.lineTo(endX, -achillesHalfW * 1.35);
    ctx.lineTo(endX - 0.8, 1.0 * muscle);
    ctx.lineTo(2.0, 0.8 * muscle);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.strokeStyle = isFront ? pal.accentCrimson : pal.backAccent;
    ctx.lineWidth = 1.15;
    ctx.beginPath();
    ctx.moveTo(2.6, -3.5 * muscle);
    ctx.lineTo(endX - 0.8, -achillesHalfW * 1.15);
    ctx.stroke();
  } else if (costumeId === 'costume_reaper_ghost') {
    // Nakolannik i wzmocnienie piszczeli Spec-Ops
    ctx.fillStyle = isFront ? pal.plateLight : pal.backPlate;
    ctx.beginPath();
    ctx.ellipse(1.2, -2.4 * muscle, 3.0 * muscle, 1.8 * muscle, 0.1, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = isFront ? pal.strap : pal.backStrap;
    ctx.fillRect(l2 * 0.25, -2.8 * muscle, 1.5, 5.4 * muscle);
    ctx.fillRect(l2 * 0.56, -2.4 * muscle, 1.5, 4.8 * muscle);
  }

  ctx.restore();
}

export function drawCostumeBootCollar(ctx, isFront, muscle, l2, achillesHalfW, costumeId) {
  const pal = getPal(costumeId);
  if (!ctx || !pal) return;

  ctx.save();
  ctx.strokeStyle = OUTLINE;
  ctx.lineWidth = 1.2;
  const collarTop = l2 - 6.2 * muscle;
  const collarH = 6.2 * muscle;
  const collarHalfW = achillesHalfW * 1.32;

  ctx.fillStyle = costumeId === 'costume_seraphim'
    ? (isFront ? pal.base : pal.backBase)
    : (isFront ? pal.plate : pal.backPlate);
  ctx.beginPath();
  if (ctx.roundRect) ctx.roundRect(collarTop, -collarHalfW, collarH, collarHalfW * 2, 1.0);
  else ctx.rect(collarTop, -collarHalfW, collarH, collarHalfW * 2);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = costumeId === 'costume_reaper_ghost'
    ? (isFront ? pal.strap : pal.backStrap)
    : (isFront ? pal.accent : pal.backAccent);
  ctx.fillRect(collarTop + 0.8, -collarHalfW, 1.4, collarHalfW * 2);
  ctx.restore();
}

export function drawCostumeBoot(ctx, bootLen, isFront, costumeId) {
  const pal = getPal(costumeId);
  if (!ctx || !pal) return;

  ctx.save();
  ctx.lineJoin = 'round';
  ctx.strokeStyle = OUTLINE;
  ctx.lineWidth = 1.3;

  const upperCol = costumeId === 'costume_seraphim'
    ? (isFront ? pal.base : pal.backBase)
    : (isFront ? pal.base : pal.backBase);
  const capCol = costumeId === 'costume_seraphim'
    ? (isFront ? pal.accent : pal.backAccent)
    : (costumeId === 'costume_cyber_ronin'
      ? (isFront ? pal.plate : pal.backPlate)
      : (isFront ? pal.plate : pal.backPlate));

  // Glowna bryla opancerzonego buta
  ctx.fillStyle = upperCol;
  ctx.beginPath();
  ctx.moveTo(-3.8, -4.2);
  ctx.quadraticCurveTo(-4.6, -1.2, -4.5, 2.4);
  ctx.lineTo(bootLen - 0.3, 2.4);
  ctx.quadraticCurveTo(bootLen + 1.3, 2.0, bootLen + 0.8, 0.2);
  ctx.quadraticCurveTo(bootLen + 0.2, -1.4, bootLen - 2.4, -1.6);
  ctx.quadraticCurveTo(3.2, -2.0, 2.4, -4.2);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Pancerz noska
  ctx.fillStyle = capCol;
  ctx.beginPath();
  ctx.moveTo(bootLen - 3.6, -1.4);
  ctx.quadraticCurveTo(bootLen + 0.3, -1.3, bootLen + 0.8, 0.2);
  ctx.quadraticCurveTo(bootLen + 1.2, 2.0, bootLen - 0.3, 2.3);
  ctx.lineTo(bootLen - 3.8, 2.3);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Akcentowa krawedz podeszwy / klamry
  if (costumeId === 'costume_cyber_ronin') {
    ctx.fillStyle = isFront ? pal.accent : pal.backAccent;
    ctx.fillRect(-3.4, -3.6, 5.4, 1.1);
  } else if (costumeId === 'costume_reaper_ghost') {
    ctx.fillStyle = isFront ? pal.strap : pal.backStrap;
    ctx.fillRect(-2.4, -2.8, 4.4, 1.1);
  }

  // Podeszwa taktyczna
  ctx.fillStyle = '#0A0D12';
  ctx.fillRect(-4.6, 2.4, bootLen + 5.4, 1.9);

  ctx.restore();
}
