// =========================================================================
// UI/MOBILETOPHUD.JS - 1-LINIOWY ULTRA-KOMPAKTOWY STATUS BAR DLA URZĄDZEŃ MOBILNYCH
// Uwalnia ponad 100px pionowego pola widzenia w lewym górnym rogu ekranu!
// Zero emojis, czysta typografia militarna, wyłącznie wskaźnik HP + Pancerz
// =========================================================================

/**
 * Rysuje ultra-kompaktowy pasek statusu dla ekranów mobilnych (tylko HP + Pancerz)
 * Wysokość: zaledwie 15px na y = 6px.
 */
export function drawMobileTopLeftHUD(ctx, player, hudX, hudY, options = {}) {
  if (!ctx || !player) return;

  const maxHp = player.maxHp || 100;
  const curHp = Math.max(0, player.hp ?? 100);
  const hpRatio = Math.max(0, Math.min(1, curHp / maxHp));
  const trailRatio = options.trailRatio !== undefined ? options.trailRatio : hpRatio;
  const hpBorderCol = options.hpBorderCol || '#22c55e';

  const hasVest = !!(player.hasVest && (player.vestHp || 0) > 0);
  const isJuggArmor = !!(hasVest && player.isJuggernaut && !player.isZombie);
  const vestHp = Math.max(0, player.vestHp || 0);
  const vestMaxHp = player.vestMaxHp || (isJuggArmor ? 250 : 60);
  const vestRatio = Math.max(0, Math.min(1.0, vestHp / vestMaxHp));
  const hasHelmet = !!(player.hasHelmet || player.visuals?.hasHelmet);

  const hpBoxX = hudX;
  const hpBoxW = 72;
  const armorBoxH = 11;
  const hpBoxY = (hasVest && vestRatio > 0) ? (hudY + armorBoxH + 2) : hudY;
  const hpBoxH = 15;

  // 0. OSOBNY PASEK HP PANCERZA NA MOBILNYM HUD (KOLOS LUB KAMIZELKA)
  if (hasVest && vestRatio > 0) {
    ctx.beginPath();
    ctx.fillStyle = isJuggArmor ? 'rgba(28, 19, 6, 0.78)' : 'rgba(6, 12, 22, 0.74)';
    if (ctx.roundRect) ctx.roundRect(hpBoxX, hudY, hpBoxW, armorBoxH, 2.5);
    else ctx.rect(hpBoxX, hudY, hpBoxW, armorBoxH);
    ctx.fill();

    ctx.fillStyle = isJuggArmor ? '#eab308' : '#0284c7';
    ctx.fillRect(hpBoxX + 1, hudY + 1, Math.max(2, (hpBoxW - 2) * vestRatio), armorBoxH - 2);

    ctx.strokeStyle = isJuggArmor ? '#facc15' : '#38bdf8';
    ctx.lineWidth = 1.0;
    if (ctx.roundRect) {
      ctx.beginPath();
      ctx.roundRect(hpBoxX, hudY, hpBoxW, armorBoxH, 2.5);
      ctx.stroke();
    } else {
      ctx.strokeRect(hpBoxX, hudY, hpBoxW, armorBoxH);
    }

    ctx.save();
    ctx.font = '900 7.5px monospace';
    ctx.textBaseline = 'middle';
    ctx.textAlign = 'left';
    const armTxt = `ARM ${Math.round(vestHp)}`;
    ctx.strokeStyle = '#000000';
    ctx.lineWidth = 1.8;
    ctx.strokeText(armTxt, hpBoxX + 4, hudY + armorBoxH / 2 + 0.5);
    ctx.fillStyle = isJuggArmor ? '#fef9c3' : '#e0f2fe';
    ctx.fillText(armTxt, hpBoxX + 4, hudY + armorBoxH / 2 + 0.5);
    ctx.restore();
  }

  // 1. TŁO I WYPEŁNIENIE MODUŁU HP
  ctx.beginPath();
  ctx.fillStyle = 'rgba(6, 12, 22, 0.70)';
  if (ctx.roundRect) ctx.roundRect(hpBoxX, hpBoxY, hpBoxW, hpBoxH, 3);
  else ctx.rect(hpBoxX, hpBoxY, hpBoxW, hpBoxH);
  ctx.fill();

  // Ślad obrażeń
  if (trailRatio > hpRatio + 0.005) {
    const trailW = Math.max(2, (hpBoxW - 2) * trailRatio);
    ctx.fillStyle = '#fb7185';
    ctx.fillRect(hpBoxX + 1, hpBoxY + 1, trailW, hpBoxH - 2);
  }

  // Właściwe wypełnienie aktualnego HP
  if (hpRatio > 0) {
    const fillW = Math.max(2, (hpBoxW - 2) * hpRatio);
    let hpColor = '#22c55e';
    if (hpRatio <= 0.25) hpColor = '#ef4444';
    else if (hpRatio <= 0.55) hpColor = '#f59e0b';

    ctx.fillStyle = hpColor;
    ctx.fillRect(hpBoxX + 1, hpBoxY + 1, fillW, hpBoxH - 2);
  }

  // Obramowanie modułu HP
  ctx.strokeStyle = hasHelmet ? '#06b6d4' : hpBorderCol;
  ctx.lineWidth = 1.0;
  if (ctx.roundRect) {
    ctx.beginPath();
    ctx.roundRect(hpBoxX, hpBoxY, hpBoxW, hpBoxH, 3);
    ctx.stroke();
  } else {
    ctx.strokeRect(hpBoxX, hpBoxY, hpBoxW, hpBoxH);
  }

  // Tekst HP wewnątrz
  ctx.save();
  ctx.font = '900 8.5px monospace';
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'left';
  const helmIcon = hasHelmet ? '^' : '';
  const hpTxt = `HP ${Math.round(curHp)}${helmIcon}`;
  ctx.strokeStyle = '#000000';
  ctx.lineWidth = 2.0;
  ctx.strokeText(hpTxt, hpBoxX + 4, hpBoxY + hpBoxH / 2 + 0.5);
  ctx.fillStyle = '#ffffff';
  ctx.fillText(hpTxt, hpBoxX + 4, hpBoxY + hpBoxH / 2 + 0.5);
  ctx.restore();

  // 2. ULTRA-CIENKI PASEK PALIWA JETPACK / TURBO
  const maxJet = player.jetMax || 125;
  if (player.equipment?.jetpack !== false && maxJet > 0) {
    const jetY = hpBoxY + hpBoxH + 2;
    const jetH = 5;
    const curJet = Math.max(0, player.jetFuel ?? 0);
    const jetRatio = Math.max(0, Math.min(1, curJet / maxJet));
    const isTurboHud = !player.isRolling && (!!player.isTurboFlying || (player.turboIntensity || 0) > 0.05);

    ctx.fillStyle = isTurboHud ? 'rgba(6, 22, 34, 0.80)' : 'rgba(6, 12, 22, 0.68)';
    ctx.fillRect(hpBoxX, jetY, hpBoxW, jetH);

    if (jetRatio > 0) {
      const fillW = Math.max(2, (hpBoxW - 2) * jetRatio);
      ctx.fillStyle = isTurboHud ? '#00e5ff' : (jetRatio < 0.20 ? '#ef4444' : '#f59e0b');
      ctx.fillRect(hpBoxX + 1, jetY + 1, fillW, jetH - 2);
      if (isTurboHud) {
        ctx.fillStyle = '#7ef9ff';
        ctx.fillRect(hpBoxX + 1, jetY + 1, fillW, 1.5);
      }
    }

    ctx.strokeStyle = isTurboHud ? '#38bdf8' : 'rgba(148, 163, 184, 0.45)';
    ctx.lineWidth = 0.8;
    ctx.strokeRect(hpBoxX, jetY, hpBoxW, jetH);
  }
}
