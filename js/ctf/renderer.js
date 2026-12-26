// =========================================================================
// JS/CTF/RENDERER.JS - RENDEROWANIE BAZ, ANIMOWANYCH FLAG, HUD I WSKAZNIKOW
// 60 FPS: ZERO shadowBlur, ZERO clip(), ZERO alokacji w petli draw()
// =========================================================================

import {
  CTF_RETURN_TIMEOUT,
  CTF_FLAG_STATES,
  ctfState,
  isEntityCarryingFlag
} from './state.js';

const TEAM_COLORS = Object.freeze({
  CYAN: Object.freeze({
    primary: '#38BDF8',
    dark: '#0369A1',
    light: '#E0F2FE',
    ring: 'rgba(56, 189, 248, 0.24)'
  }),
  ORANGE: Object.freeze({
    primary: '#EF4444',
    dark: '#991B1B',
    light: '#FEE2E2',
    ring: 'rgba(239, 68, 68, 0.24)'
  })
});

const OUTLINE = '#0A0D12';

function drawWavyFlagCloth(ctx, x, y, dir, width, height, col, t) {
  const segs = 4;
  const segW = width / segs;

  ctx.beginPath();
  ctx.moveTo(x, y);
  for (let i = 1; i <= segs; i++) {
    const px = x + dir * segW * i;
    const wave = Math.sin(t * 7.2 + i * 1.15) * (1.8 + i * 0.75);
    ctx.lineTo(px, y + wave);
  }
  // Wciecie ogona (swallowtail)
  const tipX = x + dir * (width - 4);
  const midWave = Math.sin(t * 7.2 + segs * 1.15) * 4.2;
  ctx.lineTo(tipX, y + height * 0.5 + midWave);
  for (let i = segs; i >= 0; i--) {
    const px = x + dir * segW * i;
    const wave = Math.sin(t * 7.2 + i * 1.15) * (1.8 + i * 0.75);
    ctx.lineTo(px, y + height + wave);
  }
  ctx.closePath();

  ctx.fillStyle = col.primary;
  ctx.fill();
  ctx.strokeStyle = OUTLINE;
  ctx.lineWidth = 1.6;
  ctx.stroke();

  // Pasek taktyczny na fladze
  ctx.beginPath();
  ctx.moveTo(x + dir * 2, y + height * 0.48);
  for (let i = 1; i < segs; i++) {
    const px = x + dir * segW * i;
    const wave = Math.sin(t * 7.2 + i * 1.15) * (1.6 + i * 0.7);
    ctx.lineTo(px, y + height * 0.48 + wave);
  }
  ctx.strokeStyle = col.light;
  ctx.lineWidth = 2;
  ctx.stroke();
}

function drawFlagBase(ctx, flag, t) {
  const col = TEAM_COLORS[flag.team] || TEAM_COLORS.CYAN;
  const bx = flag.baseX;
  const by = flag.baseY;
  const pulse = 0.75 + 0.25 * Math.sin(t * 3.4);

  // Strefa przejecia na podlozu
  ctx.fillStyle = col.ring;
  ctx.beginPath();
  ctx.ellipse(bx, by - 2, 42, 6, 0, 0, Math.PI * 2);
  ctx.fill();

  ctx.strokeStyle = col.primary;
  ctx.globalAlpha = 0.55 * pulse;
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.ellipse(bx, by - 2, 42, 6, 0, 0, Math.PI * 2);
  ctx.stroke();
  ctx.globalAlpha = 1;

  // Niski taktyczny postument stalowy
  ctx.fillStyle = '#1E293B';
  ctx.strokeStyle = OUTLINE;
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  ctx.moveTo(bx - 22, by);
  ctx.lineTo(bx - 16, by - 11);
  ctx.lineTo(bx + 16, by - 11);
  ctx.lineTo(bx + 22, by);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Pasek koloru druzyny na postumencie
  ctx.fillStyle = col.primary;
  ctx.fillRect(bx - 12, by - 8, 24, 3);

  // Maszt bazowy (widoczny zawsze, ze szczytem wskazujacym czy flaga jest w bazie)
  const poleH = 66;
  ctx.fillStyle = '#94A3B8';
  ctx.fillRect(bx - 2, by - 11 - poleH, 4, poleH);
  ctx.strokeStyle = OUTLINE;
  ctx.lineWidth = 1.3;
  ctx.strokeRect(bx - 2, by - 11 - poleH, 4, poleH);

  // Glowica masztu
  ctx.beginPath();
  ctx.arc(bx, by - 11 - poleH, 4.2, 0, Math.PI * 2);
  ctx.fillStyle = (flag.state === CTF_FLAG_STATES.AT_BASE) ? col.primary : '#475569';
  ctx.fill();
  ctx.stroke();

  if (flag.state === CTF_FLAG_STATES.AT_BASE) {
    const dir = (flag.team === 'CYAN') ? 1 : -1;
    drawWavyFlagCloth(ctx, bx + dir * 2, by - 11 - poleH + 3, dir, 34, 20, col, t);
  }
}

function drawDroppedFlag(ctx, flag, t) {
  const col = TEAM_COLORS[flag.team] || TEAM_COLORS.CYAN;
  const fx = flag.x;
  const fy = flag.y;

  ctx.save();
  ctx.translate(fx, fy);
  ctx.rotate(0.24);

  // Maszt wbity pod katem
  ctx.fillStyle = '#CBD5E1';
  ctx.fillRect(-1.8, -54, 3.6, 54);
  ctx.strokeStyle = OUTLINE;
  ctx.lineWidth = 1.3;
  ctx.strokeRect(-1.8, -54, 3.6, 54);

  ctx.beginPath();
  ctx.arc(0, -54, 3.8, 0, Math.PI * 2);
  ctx.fillStyle = col.primary;
  ctx.fill();
  ctx.stroke();

  drawWavyFlagCloth(ctx, 2, -51, 1, 30, 18, col, t + 1.2);
  ctx.restore();

  // Kolowy pasek odliczania powrotu (15 s)
  const ratio = Math.max(0, Math.min(1, (flag.returnTimer || 0) / CTF_RETURN_TIMEOUT));
  const ringY = fy - 68;
  ctx.beginPath();
  ctx.arc(fx, ringY, 10, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(10, 13, 18, 0.78)';
  ctx.fill();
  ctx.strokeStyle = 'rgba(148, 163, 184, 0.35)';
  ctx.lineWidth = 2.4;
  ctx.stroke();

  ctx.beginPath();
  ctx.arc(fx, ringY, 10, -Math.PI * 0.5, -Math.PI * 0.5 + Math.PI * 2 * ratio);
  ctx.strokeStyle = col.primary;
  ctx.lineWidth = 2.6;
  ctx.stroke();

  ctx.font = '700 9px Orbitron, monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#F8FAFC';
  ctx.fillText(String(Math.ceil(flag.returnTimer || 0)), fx, ringY + 0.5);
}

function drawCarriedFlag(ctx, flag, t) {
  const carrier = flag.carrierRef;
  if (!carrier || carrier.isDead) return;
  const col = TEAM_COLORS[flag.team] || TEAM_COLORS.CYAN;
  const facing = (carrier.facing >= 0) ? 1 : -1;
  const cx = carrier.x + (carrier.w || 24) * 0.5 - facing * 8;
  const cy = carrier.y + 24;

  ctx.save();
  ctx.translate(cx, cy);
  // Wpieta pod katem za plecami (odchylona do tylu, nie zaslania wizjera ani broni)
  ctx.rotate(-facing * 0.46);

  ctx.fillStyle = '#CBD5E1';
  ctx.fillRect(-1.6, -46, 3.2, 48);
  ctx.strokeStyle = OUTLINE;
  ctx.lineWidth = 1.2;
  ctx.strokeRect(-1.6, -46, 3.2, 48);

  ctx.beginPath();
  ctx.arc(0, -46, 3.4, 0, Math.PI * 2);
  ctx.fillStyle = col.primary;
  ctx.fill();
  ctx.stroke();

  drawWavyFlagCloth(ctx, -facing * 2, -43, -facing, 29, 17, col, t * 1.35);
  ctx.restore();
}

/**
 * Renderowanie baz oraz flag (na maszcie, na plecach nosiciela i upuszczonych) w przestrzeni swiata.
 */
export function drawCtfWorld(ctx, camera) {
  if (!ctfState.active || !ctx) return;
  const t = ctfState.animTime || 0;

  ctx.save();
  drawFlagBase(ctx, ctfState.flags.blue, t);
  drawFlagBase(ctx, ctfState.flags.red, t);

  if (ctfState.flags.blue.state === CTF_FLAG_STATES.DROPPED) {
    drawDroppedFlag(ctx, ctfState.flags.blue, t);
  } else if (ctfState.flags.blue.state === CTF_FLAG_STATES.CARRIED) {
    drawCarriedFlag(ctx, ctfState.flags.blue, t);
  }

  if (ctfState.flags.red.state === CTF_FLAG_STATES.DROPPED) {
    drawDroppedFlag(ctx, ctfState.flags.red, t);
  } else if (ctfState.flags.red.state === CTF_FLAG_STATES.CARRIED) {
    drawCarriedFlag(ctx, ctfState.flags.red, t);
  }
  ctx.restore();
}

function getFlagStatusShort(flag) {
  if (flag.state === CTF_FLAG_STATES.CARRIED) return 'SKRADZIONA';
  if (flag.state === CTF_FLAG_STATES.DROPPED) return `ZIEMIA ${Math.ceil(flag.returnTimer || 0)}s`;
  return 'W BAZIE';
}

function drawOffscreenFlagArrow(ctx, flag, W, H, camera, isMobile) {
  if (!camera) return;
  const zoom = camera.zoom || 1;
  const sx = (flag.x - camera.x) * zoom;
  const sy = (flag.y - 32 - camera.y) * zoom;

  const pad = isMobile ? 26 : 34;
  if (sx >= pad && sx <= W - pad && sy >= pad && sy <= H - pad) return;

  // Zawsze pokazuj flage skradziona lub upuszczona; flage w bazie pokazuj dyskretnie
  const urgent = (flag.state !== CTF_FLAG_STATES.AT_BASE);
  const col = TEAM_COLORS[flag.team] || TEAM_COLORS.CYAN;

  const cx = W * 0.5;
  const cy = H * 0.5;
  const dx = sx - cx;
  const dy = sy - cy;
  const ang = Math.atan2(dy, dx);

  const halfW = W * 0.5 - pad;
  const halfH = H * 0.5 - pad;
  const cos = Math.cos(ang);
  const sin = Math.sin(ang);
  const tx = Math.abs(cos) > 0.001 ? halfW / Math.abs(cos) : 1e9;
  const ty = Math.abs(sin) > 0.001 ? halfH / Math.abs(sin) : 1e9;
  const distEdge = Math.min(tx, ty);

  const ax = cx + cos * distEdge;
  const ay = cy + sin * distEdge;

  ctx.save();
  ctx.globalAlpha = urgent ? 0.94 : 0.58;

  // Strzalka kierunkowa przy krawedzi
  ctx.save();
  ctx.translate(ax, ay);
  ctx.rotate(ang);
  ctx.beginPath();
  ctx.moveTo(11, 0);
  ctx.lineTo(-7, -7);
  ctx.lineTo(-4, 0);
  ctx.lineTo(-7, 7);
  ctx.closePath();
  ctx.fillStyle = col.primary;
  ctx.fill();
  ctx.strokeStyle = OUTLINE;
  ctx.lineWidth = 1.5;
  ctx.stroke();
  ctx.restore();

  // Mala tarcza z mini-ikona flagi obok strzalki
  const bx = ax - cos * 19;
  const by = ay - sin * 19;
  ctx.beginPath();
  ctx.arc(bx, by, 10, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(10, 15, 26, 0.88)';
  ctx.fill();
  ctx.strokeStyle = col.primary;
  ctx.lineWidth = 1.6;
  ctx.stroke();

  // Mini ikonka flagi (czysta geometria, zero emotikonow)
  ctx.fillStyle = '#E2E8F0';
  ctx.fillRect(bx - 4, by - 5, 1.8, 10);
  ctx.fillStyle = col.primary;
  ctx.beginPath();
  ctx.moveTo(bx - 2.2, by - 5);
  ctx.lineTo(bx + 5.5, by - 2.5);
  ctx.lineTo(bx - 2.2, by + 0.5);
  ctx.closePath();
  ctx.fill();

  ctx.restore();
}

/**
 * Rysuje gorny HUD wyniku CTF, wskazniki krawedziowe flag oraz kontekstowy przycisk mobile RZUC FLAGE.
 */
export function drawCtfHUD(ctx, W, H, isMobile, localPlayer = null, camera = null) {
  if (!ctfState.active || !ctx) return;

  const bFlag = ctfState.flags.blue;
  const rFlag = ctfState.flags.red;

  // 1. Wskazniki kierunkowe na krawedzi ekranu
  drawOffscreenFlagArrow(ctx, bFlag, W, H, camera, isMobile);
  drawOffscreenFlagArrow(ctx, rFlag, W, H, camera, isMobile);

  // 2. Gorny zwarty pasek wyniku CTF: NIEBIESCY [0] - [0] CZERWONI + status obu flag
  const boxW = isMobile ? 318 : 446;
  const boxH = isMobile ? 32 : 42;
  const boxX = Math.round((W - boxW) * 0.5);
  const boxY = isMobile ? 5 : 8;

  // Proximity ghosting gdy lokalny gracz wlatuje pod gorny HUD
  let baseAlpha = isMobile ? 0.86 : 0.92;
  if (localPlayer && camera && typeof localPlayer.x === 'number') {
    const zoom = camera.zoom || 1;
    const pScreenX = (localPlayer.x + (localPlayer.w || 24) * 0.5 - camera.x) * zoom;
    const pScreenY = (localPlayer.y - camera.y) * zoom;
    if (Math.abs(pScreenX - W * 0.5) < (boxW * 0.5 + 40) && pScreenY < (boxY + boxH + 85)) {
      baseAlpha = 0.28;
    }
  }

  ctx.save();
  ctx.globalAlpha = baseAlpha;

  ctx.fillStyle = 'rgba(10, 16, 28, 0.88)';
  ctx.strokeStyle = 'rgba(148, 163, 184, 0.35)';
  ctx.lineWidth = 1.4;
  ctx.fillRect(boxX, boxY, boxW, boxH);
  ctx.strokeRect(boxX, boxY, boxW, boxH);

  // Boczne akcenty druzyn
  ctx.fillStyle = TEAM_COLORS.CYAN.primary;
  ctx.fillRect(boxX, boxY, 3, boxH);
  ctx.fillStyle = TEAM_COLORS.ORANGE.primary;
  ctx.fillRect(boxX + boxW - 3, boxY, 3, boxH);

  const midX = boxX + boxW * 0.5;
  const topRowY = boxY + (isMobile ? 11 : 14);
  const subRowY = boxY + (isMobile ? 24 : 31);

  ctx.textBaseline = 'middle';

  // Wynik centralny
  ctx.font = `900 ${isMobile ? 11 : 13}px Orbitron, monospace`;
  ctx.textAlign = 'center';
  ctx.fillStyle = '#F8FAFC';
  ctx.fillText(`CTF  ${ctfState.scores.CYAN}  -  ${ctfState.scores.ORANGE}`, midX, topRowY);

  ctx.font = `700 ${isMobile ? 8 : 9}px Rajdhani, sans-serif`;
  ctx.fillStyle = '#94A3B8';
  ctx.fillText(`CEL: ${ctfState.scoreLimit} PRZEJĘĆ`, midX, subRowY);

  // Lewa strona: NIEBIESCY + status flagi niebieskiej
  ctx.textAlign = 'left';
  ctx.font = `800 ${isMobile ? 9 : 11}px Orbitron, monospace`;
  ctx.fillStyle = TEAM_COLORS.CYAN.primary;
  ctx.fillText('NIEBIESCY', boxX + 10, topRowY);

  ctx.font = `700 ${isMobile ? 8 : 9.5}px Rajdhani, sans-serif`;
  ctx.fillStyle = bFlag.state === CTF_FLAG_STATES.AT_BASE ? '#94A3B8' : '#FACC15';
  ctx.fillText(`FLAGA: ${getFlagStatusShort(bFlag)}`, boxX + 10, subRowY);

  // Prawa strona: CZERWONI + status flagi czerwonej
  ctx.textAlign = 'right';
  ctx.font = `800 ${isMobile ? 9 : 11}px Orbitron, monospace`;
  ctx.fillStyle = TEAM_COLORS.ORANGE.primary;
  ctx.fillText('CZERWONI', boxX + boxW - 10, topRowY);

  ctx.font = `700 ${isMobile ? 8 : 9.5}px Rajdhani, sans-serif`;
  ctx.fillStyle = rFlag.state === CTF_FLAG_STATES.AT_BASE ? '#94A3B8' : '#FACC15';
  ctx.fillText(`FLAGA: ${getFlagStatusShort(rFlag)}`, boxX + boxW - 10, subRowY);

  // 3. Kontekstowy przycisk / wskazowka RZUC FLAGE gdy lokalny gracz niesie flage
  const carrying = isEntityCarryingFlag(localPlayer);
  const btn = ctfState.mobileDropBtn;
  if (carrying && localPlayer && !localPlayer.isDead) {
    if (isMobile) {
      const bw = 112;
      const bh = 32;
      const bx = Math.round(W * 0.5 - bw * 0.5);
      const by = Math.round(H - bh - 54);
      btn.visible = true;
      btn.x = bx;
      btn.y = by;
      btn.w = bw;
      btn.h = bh;

      ctx.globalAlpha = 0.94;
      ctx.fillStyle = 'rgba(20, 26, 38, 0.92)';
      ctx.strokeStyle = '#FF8A00';
      ctx.lineWidth = 1.8;
      ctx.fillRect(bx, by, bw, bh);
      ctx.strokeRect(bx, by, bw, bh);

      ctx.font = '800 10.5px Orbitron, monospace';
      ctx.textAlign = 'center';
      ctx.fillStyle = '#FF8A00';
      ctx.fillText('RZUĆ FLAGĘ', bx + bw * 0.5, by + bh * 0.5 + 0.5);
    } else {
      btn.visible = false;
      const hw = 188;
      const hh = 24;
      const hx = Math.round(W * 0.5 - hw * 0.5);
      const hy = boxY + boxH + 6;
      ctx.globalAlpha = 0.9;
      ctx.fillStyle = 'rgba(15, 23, 42, 0.85)';
      ctx.strokeStyle = '#FF8A00';
      ctx.lineWidth = 1.2;
      ctx.fillRect(hx, hy, hw, hh);
      ctx.strokeRect(hx, hy, hw, hh);

      ctx.font = '700 10px Orbitron, monospace';
      ctx.textAlign = 'center';
      ctx.fillStyle = '#FFE082';
      ctx.fillText('[F] RZUĆ / PODAJ FLAGĘ', hx + hw * 0.5, hy + hh * 0.5 + 0.5);
    }
  } else {
    btn.visible = false;
  }

  ctx.restore();
}
