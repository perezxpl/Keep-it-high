// =============================================================================
// WEAPONS/FLAMETHROWER/RENDERER.JS - Render strumienia, płonących postaci i dyszy
// =============================================================================

import {
  FLAME_CELL_SIZE,
  FLAME_ROW_STREAM,
  FLAME_ROW_SURFACE,
  getFlameSpritesheet,
  activeFlameStreams,
  activeImpactSplashes
} from './state.js';
import { extinguishCombatant } from './burn.js';
import { getCharFireGlowSprite } from './surfaceRenderer.js';

/**
 * Renderowanie strumienia ciekłego napalmu w locie (Liquid Napalm Stream Pipeline)
 */
export function drawFlamethrowerStreams(ctx, camera) {
  if (!ctx || (activeFlameStreams.length === 0 && activeImpactSplashes.length === 0)) return;

  let minX = -10000, maxX = 10000, minY = -10000, maxY = 10000;
  if (camera && typeof camera.x === 'number' && typeof camera.y === 'number') {
    const zoom = camera.zoom || 1;
    const viewW = camera.viewWidth || (1920 / zoom);
    const viewH = camera.viewHeight || (1080 / zoom);
    const margin = 120;
    minX = camera.x - margin;
    maxX = camera.x + viewW + margin;
    minY = camera.y - margin;
    maxY = camera.y + viewH + margin;
  }

  // 1. Rozbryzgi uderzeniowe na przeszkodach
  for (const splash of activeImpactSplashes) {
    if (splash.x < minX || splash.x > maxX || splash.y < minY || splash.y > maxY) continue;
    splash.draw(ctx);
  }

  if (activeFlameStreams.length === 0) return;

  const sheet = getFlameSpritesheet();
  const hasSheet = !!(sheet && sheet.complete && sheet.naturalWidth > 0);

  // 2. Grupowanie cząstek według strzelca
  const streamGroups = new Map();
  for (const p of activeFlameStreams) {
    if (p.dead) continue;
    if (p.x < minX || p.x > maxX || p.y < minY || p.y > maxY) continue;
    const sId = p.shooterId || 'default';
    let grp = streamGroups.get(sId);
    if (!grp) {
      grp = { shooter: p.shooter, particles: [] };
      streamGroups.set(sId, grp);
    }
    grp.particles.push(p);
  }

  for (const { shooter, particles } of streamGroups.values()) {
    const spineNodes = [];
    const billows = [];

    for (const p of particles) {
      if (p.isSpine) spineNodes.push(p);
      else billows.push(p);
    }

    spineNodes.sort((a, b) => a.life - b.life);

    // 1. Rdzeń dyszy ciśnieniowej (Muzzle Pressure Jet)
    if (shooter?._lastFlameMuzzle && shooter._lastFlameMuzzle.timer > 0) {
      const muzX = shooter._lastFlameMuzzle.x;
      const muzY = shooter._lastFlameMuzzle.y;

      const nearSpine = [];
      for (const p of spineNodes) {
        const prog = 1.0 - (p.life / p.maxLife);
        if (prog < 0.20) {
          const dist = Math.hypot(p.x - muzX, p.y - muzY);
          if (dist < 85) {
            nearSpine.push({ p, dist, prog });
          }
        }
      }
      nearSpine.sort((a, b) => a.dist - b.dist);

      if (nearSpine.length > 0) {
        ctx.save();
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';

        let curX = muzX;
        let curY = muzY;

        for (let i = 0; i < nearSpine.length; i++) {
          const { p, dist } = nearSpine[i];
          const tDist = Math.min(1.0, dist / 85);
          const outerW = 4.0 + tDist * 6.0;
          const innerW = 2.0 + tDist * 3.0;
          const jetAlpha = Math.max(0, 1.0 - tDist * 0.7);

          ctx.beginPath();
          ctx.moveTo(curX, curY);
          ctx.lineTo(p.x, p.y);
          ctx.strokeStyle = `rgba(234, 88, 12, ${0.75 * jetAlpha})`;
          ctx.lineWidth = outerW;
          ctx.stroke();

          ctx.beginPath();
          ctx.moveTo(curX, curY);
          ctx.lineTo(p.x, p.y);
          ctx.strokeStyle = `rgba(254, 240, 138, ${0.95 * jetAlpha})`;
          ctx.lineWidth = innerW;
          ctx.stroke();

          curX = p.x;
          curY = p.y;
        }

        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.arc(muzX, muzY, 2.5, 0, Math.PI * 2);
        ctx.fill();

        ctx.restore();
      }
    }

    // WARSTWA A: Pełna bryła płomienia (source-over)
    ctx.save();
    ctx.globalCompositeOperation = 'source-over';

    for (let i = 0; i < spineNodes.length; i++) {
      const p = spineNodes[i];
      p.draw(ctx);

      if (i < spineNodes.length - 1) {
        const nextP = spineNodes[i + 1];
        const dx = nextP.x - p.x;
        const dy = nextP.y - p.y;
        const dist = Math.hypot(dx, dy);

        if (dist > p.radius * 0.45 && dist < 120) {
          const steps = dist > p.radius * 1.05 ? [0.33, 0.67] : [0.5];
          for (const t of steps) {
            const midX = p.x + dx * t;
            const midY = p.y + dy * t;
            const midRad = p.radius + (nextP.radius - p.radius) * t;
            const midLife = p.life + (nextP.life - p.life) * t;
            const midMaxLife = p.maxLife + (nextP.maxLife - p.maxLife) * t;
            const midProgress = Math.max(0, Math.min(1.0, 1.0 - (midLife / midMaxLife)));
            const frameIdx = Math.min(7, Math.floor(midProgress * 8));
            const drawSize = midRad * 2.0;
            const endAlpha = Math.pow(midLife / midMaxLife, 0.65);

            ctx.save();
            ctx.translate(midX, midY);
            ctx.rotate(p.rot + (nextP.rot - p.rot) * t);
            if (hasSheet) {
              const sx = frameIdx * FLAME_CELL_SIZE;
              const sy = FLAME_ROW_STREAM * FLAME_CELL_SIZE;
              ctx.globalAlpha = Math.min(0.95, endAlpha * 1.05);
              ctx.drawImage(sheet, sx, sy, FLAME_CELL_SIZE, FLAME_CELL_SIZE, -drawSize * 0.5, -drawSize * 0.5, drawSize, drawSize);
            } else {
              ctx.globalAlpha = Math.min(0.95, endAlpha);
              ctx.fillStyle = midProgress > 0.70 ? '#78350f' : (midProgress > 0.45 ? '#dc2626' : (midProgress > 0.25 ? '#ea580c' : '#f97316'));
              ctx.beginPath();
              ctx.arc(0, 0, midRad, 0, Math.PI * 2);
              ctx.fill();

              if (midProgress < 0.35) {
                ctx.fillStyle = '#fef08a';
                ctx.beginPath();
                ctx.arc(0, 0, midRad * 0.5, 0, Math.PI * 2);
                ctx.fill();
              }
            }
            ctx.restore();
          }
        }
      }
    }

    for (const p of billows) {
      p.draw(ctx);
    }

    ctx.restore();

    // WARSTWA B: Żarzący się rdzeń plazmowy (lighter)
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';

    for (let i = 0; i < spineNodes.length; i++) {
      const p = spineNodes[i];
      const progress = 1.0 - (p.life / p.maxLife);
      if (progress < 0.70) {
        const frameIdx = Math.min(7, Math.floor(progress * 8));
        const drawSize = p.radius * 2.0;
        const coreSize = drawSize * 0.58;
        const coreAlpha = (1.0 - progress / 0.70) * 0.34;

        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.rotate(p.rot);
        ctx.globalAlpha = coreAlpha;

        if (hasSheet) {
          const sx = frameIdx * FLAME_CELL_SIZE;
          const sy = FLAME_ROW_STREAM * FLAME_CELL_SIZE;
          ctx.drawImage(sheet, sx, sy, FLAME_CELL_SIZE, FLAME_CELL_SIZE, -coreSize * 0.5, -coreSize * 0.5, coreSize, coreSize);
        } else {
          ctx.fillStyle = progress < 0.25 ? '#ffffff' : '#fef08a';
          ctx.beginPath();
          ctx.arc(0, 0, coreSize * 0.5, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();
      }

      if (i < spineNodes.length - 1) {
        const nextP = spineNodes[i + 1];
        const dx = nextP.x - p.x;
        const dy = nextP.y - p.y;
        const dist = Math.hypot(dx, dy);

        if (dist > p.radius * 0.45 && dist < 120) {
          const steps = dist > p.radius * 1.05 ? [0.33, 0.67] : [0.5];
          for (const t of steps) {
            const midLife = p.life + (nextP.life - p.life) * t;
            const midMaxLife = p.maxLife + (nextP.maxLife - p.maxLife) * t;
            const midProgress = Math.max(0, Math.min(1.0, 1.0 - (midLife / midMaxLife)));
            if (midProgress < 0.70) {
              const midX = p.x + dx * t;
              const midY = p.y + dy * t;
              const midRad = p.radius + (nextP.radius - p.radius) * t;
              const drawSize = midRad * 2.0;
              const coreSize = drawSize * 0.58;
              const coreAlpha = (1.0 - midProgress / 0.70) * 0.34;
              const frameIdx = Math.min(7, Math.floor(midProgress * 8));

              ctx.save();
              ctx.translate(midX, midY);
              ctx.rotate(p.rot + (nextP.rot - p.rot) * t);
              ctx.globalAlpha = coreAlpha;

              if (hasSheet) {
                const sx = frameIdx * FLAME_CELL_SIZE;
                const sy = FLAME_ROW_STREAM * FLAME_CELL_SIZE;
                ctx.drawImage(sheet, sx, sy, FLAME_CELL_SIZE, FLAME_CELL_SIZE, -coreSize * 0.5, -coreSize * 0.5, coreSize, coreSize);
              } else {
                ctx.fillStyle = midProgress < 0.25 ? '#ffffff' : '#fef08a';
                ctx.beginPath();
                ctx.arc(0, 0, coreSize * 0.5, 0, Math.PI * 2);
                ctx.fill();
              }
              ctx.restore();
            }
          }
        }
      }
    }

    ctx.restore();
  }
}

function buildCharacterFlameAnchors(cx, topY, feetY, bodyHalfW, isHorizontal, level, now, seed) {
  const anchors = [];
  if (isHorizontal) {
    const baseCount = level >= 0.72 ? 6 : (level >= 0.38 ? 4 : 2);
    for (let i = 0; i < baseCount; i++) {
      const u = baseCount === 1 ? 0 : (i / (baseCount - 1)) * 2 - 1;
      const sway = Math.sin(now * 2.1 + i * 1.9 + seed) * 3;
      anchors.push({
        x: cx + u * bodyHalfW * 0.78 + sway * 0.4,
        y: feetY - 6 - (Math.cos(i * 2.1 + seed) * 0.5 + 0.5) * 10,
        size: (0.65 + (1 - Math.abs(u) * 0.35) * 0.45) * (0.55 + level * 0.75),
        isUpper: false
      });
    }
    return anchors;
  }

  const hSpan = Math.max(24, feetY - topY);
  anchors.push({ x: cx - bodyHalfW * 0.45, y: feetY - hSpan * 0.22, size: 0.65 + level * 0.45, isUpper: false });
  anchors.push({ x: cx + bodyHalfW * 0.42, y: feetY - hSpan * 0.34, size: 0.70 + level * 0.50, isUpper: false });

  if (level >= 0.26) {
    anchors.push({ x: cx, y: feetY - hSpan * 0.48, size: 0.80 + level * 0.55, isUpper: false });
  }
  if (level >= 0.40) {
    anchors.push({ x: cx - bodyHalfW * 0.62, y: feetY - hSpan * 0.66, size: 0.75 + level * 0.60, isUpper: true });
    anchors.push({ x: cx + bodyHalfW * 0.60, y: feetY - hSpan * 0.70, size: 0.75 + level * 0.60, isUpper: true });
  }
  if (level >= 0.70) {
    anchors.push({ x: cx + Math.sin(now * 2.4 + seed) * 3, y: feetY - hSpan * 0.88, size: 0.90 + level * 0.65, isUpper: true });
    anchors.push({ x: cx, y: feetY - hSpan * 0.10, size: 0.60 + level * 0.40, isUpper: false });
  }
  return anchors;
}

function traceOrganicFlameLick(ctx, bx, by, baseW, tipX, tipY, curlShift) {
  const h = by - tipY;
  const bulgeL = bx - baseW * 1.15;
  const bulgeR = bx + baseW * 1.15;
  ctx.moveTo(bx - baseW * 0.72, by + 2);
  ctx.bezierCurveTo(
    bulgeL, by - h * 0.30,
    tipX - baseW * 0.55 + curlShift, by - h * 0.72,
    tipX, tipY
  );
  ctx.bezierCurveTo(
    tipX + baseW * 0.45 + curlShift, by - h * 0.70,
    bulgeR, by - h * 0.28,
    bx + baseW * 0.72, by + 2
  );
  ctx.closePath();
}

function drawCharacterFire(ctx, ch, now, isLyingZombie, sheet) {
  const rawDur = ch.burnTimer || 0;
  if (rawDur <= 0) return;

  const baseInt = (typeof ch.burnIntensity === 'number' && ch.burnIntensity > 0)
    ? ch.burnIntensity
    : Math.min(0.85, Math.max(0.22, rawDur / 160));
  const fade = Math.min(1.0, rawDur / 28);
  const level = Math.max(0.08, Math.min(1.0, baseInt)) * fade;
  if (level <= 0.03) return;

  const w = ch.w || 24;
  const h = ch.h || 70;
  const isHorizontal = !!(isLyingZombie || (ch.isZombie && ch.isCrawling) || ch.isProne || (ch.staggerTimer > 0));
  const cx = ch.x + w * 0.5;
  const feetY = ch.y + h - (isHorizontal ? 2 : 0);
  const rawTopY = isHorizontal ? (feetY - 22) : (ch.isCrouching ? (ch.y + 16) : (ch.y + 3));
  const bodyHalfW = isHorizontal ? 24 : Math.max(12, w * 0.52);
  const midY = (rawTopY + feetY) * 0.5;

  const seed = ((typeof ch.botIndex === 'number' ? ch.botIndex : 0) * 17.3) + (ch.isBot ? 5.1 : 1.7);
  const windX = Math.max(-22, Math.min(22, -(ch.vx || 0) * 1.55));
  const windY = Math.max(-10, Math.min(12, -(ch.vy || 0) * 0.55));

  const anchors = buildCharacterFlameAnchors(cx, rawTopY, feetY, bodyHalfW, isHorizontal, level, now, seed);
  if (anchors.length === 0) return;

  const tongues = new Array(anchors.length);
  for (let i = 0; i < anchors.length; i++) {
    const a = anchors[i];
    const phase = now * (2.8 + (i % 3) * 0.5) + i * 2.17 + seed;
    const waveA = Math.sin(phase);
    const waveB = Math.cos(phase * 1.71);
    const flameH = (11 + level * 20) * a.size * (0.80 + waveA * 0.24);
    const tipX = a.x + windX * (0.55 + (a.isUpper ? 0.55 : 0.25)) + waveB * (3.5 + level * 3.8);
    const tipY = a.y - flameH + windY * 0.45;
    const halfBase = (2.8 + level * 3.0) * Math.min(1.2, a.size);
    const curlShift = Math.sin(phase * 1.35 + 1.0) * (2.6 + level * 2.4);
    tongues[i] = { x: a.x, y: a.y, tipX, tipY, halfBase, curlShift };
  }

  ctx.save();

  const numSmoke = level >= 0.72 ? 4 : (level >= 0.38 ? 2 : 1);
  ctx.fillStyle = '#18181b';
  ctx.globalAlpha = (0.08 + level * 0.14) * fade;
  ctx.beginPath();
  for (let s = 0; s < numSmoke; s++) {
    const cycle = (now * 0.16 + s * (1 / numSmoke) + seed * 0.13) % 1.0;
    const prog = cycle < 0 ? cycle + 1.0 : cycle;
    const sStartY = level >= 0.68 ? (rawTopY - 4) : (midY - 8);
    const sx = cx + windX * (0.5 + prog * 1.5) + Math.sin(prog * 5.2 + s * 2.1 + seed) * (4 + level * 6);
    const sy = sStartY - 12 - prog * (24 + level * 28) + windY * prog;
    const sr = (2.8 + level * 3.2) + prog * (5.0 + level * 6.0);
    ctx.moveTo(sx + sr, sy);
    ctx.arc(sx, sy, sr, 0, Math.PI * 2);
  }
  ctx.fill();

  if (level >= 0.30) {
    const numGlobs = Math.min(anchors.length, level >= 0.70 ? 5 : 3);
    ctx.fillStyle = '#220303';
    ctx.globalAlpha = Math.min(0.82, (0.35 + level * 0.45) * fade);
    ctx.beginPath();
    for (let g = 0; g < numGlobs; g++) {
      const a = anchors[g];
      const gx = a.x + Math.sin(g * 4.3 + seed) * 2.2;
      const gy = a.y;
      const gr = 1.5 + level * 1.4;
      ctx.moveTo(gx + gr, gy);
      ctx.arc(gx, gy, gr, 0, Math.PI * 2);
    }
    ctx.fill();

    ctx.fillStyle = '#ea580c';
    ctx.globalAlpha = Math.min(0.92, (0.45 + level * 0.45) * fade);
    ctx.beginPath();
    for (let g = 0; g < numGlobs; g++) {
      const a = anchors[g];
      const gx = a.x + Math.sin(g * 4.3 + seed) * 2.2;
      const gy = a.y;
      const gr = 0.8 + level * 0.85;
      ctx.moveTo(gx + gr, gy);
      ctx.arc(gx, gy, gr, 0, Math.PI * 2);
    }
    ctx.fill();
  }

  ctx.fillStyle = '#dc2626';
  ctx.globalAlpha = (0.44 + level * 0.34) * fade;
  ctx.beginPath();
  for (let i = 0; i < tongues.length; i++) {
    const t = tongues[i];
    traceOrganicFlameLick(ctx, t.x, t.y, t.halfBase, t.tipX, t.tipY, t.curlShift);
  }
  ctx.fill();

  ctx.fillStyle = '#f97316';
  ctx.globalAlpha = (0.58 + level * 0.34) * fade;
  ctx.beginPath();
  for (let i = 0; i < tongues.length; i++) {
    const t = tongues[i];
    const midTipX = t.x + (t.tipX - t.x) * 0.80;
    const midTipY = t.y + (t.tipY - t.y) * 0.80;
    traceOrganicFlameLick(ctx, t.x, t.y, t.halfBase * 0.66, midTipX, midTipY, t.curlShift * 0.85);
  }
  ctx.fill();

  ctx.save();
  ctx.globalCompositeOperation = 'lighter';

  const glowSprite = getCharFireGlowSprite();
  if (glowSprite) {
    const glowCY = isHorizontal ? midY : (feetY - (feetY - rawTopY) * (0.28 + level * 0.25));
    const glowW = (bodyHalfW * 2 + 24 + level * 22);
    const glowH = isHorizontal ? 38 : ((feetY - rawTopY) * (0.55 + level * 0.62) + 18);
    ctx.globalAlpha = (0.22 + level * 0.42) * fade;
    ctx.drawImage(glowSprite, cx + windX * 0.20 - glowW * 0.5, glowCY - glowH * 0.5, glowW, glowH);
  }

  ctx.fillStyle = '#fde047';
  ctx.globalAlpha = (0.48 + level * 0.36) * fade;
  ctx.beginPath();
  for (let i = 0; i < tongues.length; i++) {
    const t = tongues[i];
    const coreTipX = t.x + (t.tipX - t.x) * 0.58;
    const coreTipY = t.y + (t.tipY - t.y) * 0.58;
    traceOrganicFlameLick(ctx, t.x, t.y, t.halfBase * 0.38, coreTipX, coreTipY, t.curlShift * 0.6);
  }
  ctx.fill();

  if (level >= 0.56) {
    ctx.fillStyle = '#ffffff';
    ctx.globalAlpha = Math.min(0.65, (level - 0.48) * 1.15) * fade;
    ctx.beginPath();
    for (let i = 0; i < tongues.length; i++) {
      const t = tongues[i];
      const wTipX = t.x + (t.tipX - t.x) * 0.34;
      const wTipY = t.y + (t.tipY - t.y) * 0.34;
      traceOrganicFlameLick(ctx, t.x, t.y, t.halfBase * 0.20, wTipX, wTipY, t.curlShift * 0.35);
    }
    ctx.fill();
  }

  const numSparks = level >= 0.72 ? 8 : (level >= 0.38 ? 5 : 2);
  ctx.fillStyle = '#fef08a';
  ctx.globalAlpha = (0.58 + level * 0.38) * fade;
  ctx.beginPath();
  for (let p = 0; p < numSparks; p++) {
    const spPhase = (now * 0.42 + p * (1 / numSparks) + seed * 0.27) % 1.0;
    const prog = spPhase < 0 ? spPhase + 1.0 : spPhase;
    const anchor = anchors[p % anchors.length];
    const px = anchor.x + windX * (0.3 + prog * 1.25) + Math.sin(prog * 8.5 + p * 2.5 + seed) * (3 + level * 4.5);
    const py = anchor.y - prog * (18 + level * 28) + windY * prog;
    const pr = (0.85 + level * 0.85) * (1.0 - prog * 0.45);
    ctx.moveTo(px + pr, py);
    ctx.arc(px, py, pr, 0, Math.PI * 2);
  }
  if (level >= 0.62) {
    for (let d = 0; d < 2; d++) {
      const dPhase = (now * 0.32 + d * 0.5 + seed * 0.41) % 1.0;
      const dProg = dPhase < 0 ? dPhase + 1.0 : dPhase;
      const dx = cx + (d === 0 ? -bodyHalfW * 0.35 : bodyHalfW * 0.35) + windX * 0.25 * dProg;
      const dy = feetY - 8 + dProg * 16;
      const dr = 1.15 * (1.0 - dProg * 0.5);
      ctx.moveTo(dx + dr, dy);
      ctx.arc(dx, dy, dr, 0, Math.PI * 2);
    }
  }
  ctx.fill();

  if (level >= 0.45 && sheet && sheet.complete && sheet.naturalWidth > 0) {
    const count = level >= 0.78 ? 2 : 1;
    for (let k = 0; k < count; k++) {
      const frameIdx = Math.floor(now * 2.1 + seed + k * 3) % 8;
      const sx = frameIdx * FLAME_CELL_SIZE;
      const sy = FLAME_ROW_SURFACE * FLAME_CELL_SIZE;
      const spW = 24 + level * 14;
      const spH = 26 + level * 18;
      const oy = k === 0 ? (midY + 6) : (rawTopY + 14);
      ctx.globalAlpha = Math.min(0.28, (level - 0.35) * 0.42) * fade;
      ctx.drawImage(sheet, sx, sy, FLAME_CELL_SIZE, FLAME_CELL_SIZE, cx + windX * 0.25 - spW * 0.5, oy - spH * 0.6, spW, spH);
    }
  }

  ctx.restore();
  ctx.restore();
}

/**
 * Renderowanie płomieni na podpalonych postaciach i piłce
 */
export function drawBurningEffects(ctx, combatants, ball) {
  if (!ctx) return;
  const sheet = getFlameSpritesheet();
  const now = performance.now() * 0.012;

  const targets = Array.isArray(combatants) ? combatants : [];
  for (const ch of targets) {
    if (!ch) continue;
    const isLyingZombie = !!(ch.isZombie && ch.isDead && ch.hasHead && !ch.decapitated);
    if (ch.isZombie) {
      if (ch.isDead && !isLyingZombie) {
        if (ch.burnTimer > 0 || ch.burnAttacker) extinguishCombatant(ch);
        continue;
      }
    } else {
      if (ch.isDead) {
        if (ch.burnTimer > 0 || ch.burnAttacker) extinguishCombatant(ch);
        continue;
      }
    }
    if (!ch.burnTimer || ch.burnTimer <= 0) continue;

    drawCharacterFire(ctx, ch, now, isLyingZombie, sheet);
  }
}

/**
 * Rysuje mały, żywy płomyk pilotujący (Pilot Flame) bezpośrednio u wylotu dyszy miotacza ognia.
 */
export function drawPilotFlame(ctx, muzzleX, muzzleY, angle, facing = 1) {
  if (!ctx) return;
  const now = performance.now() * 0.013;
  const flicker1 = Math.sin(now * 2.1 + muzzleX * 0.25);
  const flicker2 = Math.cos(now * 2.9 + muzzleY * 0.35);
  const flameLen = 8.4 + flicker1 * 1.9;
  const flameH = 2.15 + flicker2 * 0.45;
  const liftY = -1.1 + flicker2 * 0.55;

  ctx.save();
  ctx.translate(muzzleX, muzzleY);
  ctx.rotate(angle);
  ctx.scale(facing, 1);

  ctx.globalCompositeOperation = 'lighter';
  ctx.fillStyle = 'rgba(234, 88, 12, 0.08)';
  ctx.beginPath();
  ctx.arc(3.8, liftY * 0.45, 6.2, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = 'rgba(251, 146, 60, 0.16)';
  ctx.beginPath();
  ctx.arc(3.4, liftY * 0.45, 3.6, 0, Math.PI * 2);
  ctx.fill();

  ctx.globalCompositeOperation = 'source-over';
  ctx.fillStyle = 'rgba(234, 88, 12, 0.90)';
  ctx.beginPath();
  ctx.moveTo(-0.3, -1.15);
  ctx.quadraticCurveTo(flameLen * 0.52, liftY - flameH, flameLen, liftY);
  ctx.quadraticCurveTo(flameLen * 0.52, liftY + flameH * 0.80, -0.3, 1.15);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = '#f97316';
  ctx.beginPath();
  ctx.moveTo(-0.1, -0.85);
  ctx.quadraticCurveTo(flameLen * 0.45, liftY * 0.8 - flameH * 0.72, flameLen * 0.82, liftY * 0.85);
  ctx.quadraticCurveTo(flameLen * 0.45, liftY * 0.8 + flameH * 0.58, -0.1, 0.85);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = '#fef08a';
  ctx.beginPath();
  ctx.ellipse(2.1, liftY * 0.2, 2.6, 1.05, liftY * 0.08, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.ellipse(1.1, 0.0, 1.4, 0.68, 0, 0, Math.PI * 2);
  ctx.fill();

  ctx.restore();
}
