// =========================================================================
// PLAYER/RENDERER/COSMETICPARTICLES.JS - PULA CZASTECZEK KOSMETYCZNYCH (60 FPS)
// Obsluguje czasteczki angel_wings, obsidian_cyber_wings, reaper_wings i phoenix_trail.
// ZERO ctx.shadowBlur, ZERO ctx.clip(), ZERO export let, ZERO alokacji w draw()
// =========================================================================

export const MAX_COSMETIC_PARTICLES = 160;

export const cosmeticState = {
  pool: [],
  cursor: 0,
  lastStepMs: 0,
  lastDrawFrameMs: -1
};

for (let i = 0; i < MAX_COSMETIC_PARTICLES; i++) {
  cosmeticState.pool.push({
    active: false,
    x: 0,
    y: 0,
    vx: 0,
    vy: 0,
    size: 2.5,
    angle: 0,
    vAngle: 0,
    seed: (i * 1.6180339) % 6.28318,
    alpha: 0,
    life: 0,
    maxLife: 0.6,
    color: '#facc15',
    coreColor: '#fffbeb',
    kind: 'ember'
  });
}

const VALID_WING_SKINS = { angel_wings: true, obsidian_cyber_wings: true, reaper_wings: true };

function clamp(v, lo, hi) {
  return v < lo ? lo : (v > hi ? hi : v);
}

export function spawnCosmeticParticle(x, y, vx, vy, size, lifeSec, color, kind, coreColor = '#fffbeb', initialAngle = null) {
  const slot = cosmeticState.pool[cosmeticState.cursor];
  cosmeticState.cursor = (cosmeticState.cursor + 1) % MAX_COSMETIC_PARTICLES;
  slot.active = true;
  slot.x = x;
  slot.y = y;
  slot.vx = vx;
  slot.vy = vy;
  slot.size = size;
  slot.seed = ((cosmeticState.cursor * 2.39996) % 6.28318);
  slot.angle = (initialAngle !== null) ? initialAngle : slot.seed;
  slot.vAngle = (kind === 'obsidian_shard')
    ? (((cosmeticState.cursor & 1) ? 1 : -1) * (4.2 + (cosmeticState.cursor % 4) * 1.1))
    : ((kind === 'phoenix_feather') ? (((cosmeticState.cursor & 1) ? 1 : -1) * 2.6) : 0);
  slot.alpha = 1;
  slot.life = 0;
  slot.maxLife = lifeSec;
  slot.color = color;
  slot.coreColor = coreColor;
  slot.kind = kind;
}

export function getWingWorldOrigin(p) {
  const fDir = (p && p.facing < 0) ? -1 : 1;
  const cx = (p?.x || 0) + (p?.w || 24) * 0.5;
  const cy = (p?.y || 0) + (p?.h || 70) * 0.38;
  return { x: cx - fDir * 14, y: cy, cx, cy, fDir };
}

export function emitWingFlightBurst(p, skinId, mode = 'thrust', exhaustAngle = Math.PI * 0.5) {
  if (!p || !VALID_WING_SKINS[skinId] || p._isCreatorPreview || p._isLobbyPreview) return;
  const orig = getWingWorldOrigin(p);
  const baseVx = (p.vx || 0) * 14;
  const exCos = Math.cos(exhaustAngle);
  const exSin = Math.sin(exhaustAngle);

  if (skinId === 'angel_wings') {
    if (mode === 'ignite' || mode === 'juke' || mode === 'turbo_ignite') {
      spawnCosmeticParticle(
        orig.cx, orig.cy + 14,
        exCos * 35, exSin * 35 + 18,
        mode === 'juke' ? 28 : 22,
        0.34, '#F5C451', 'angel_ring', '#FFFBEB', exhaustAngle
      );
      const featherCount = mode === 'juke' ? 6 : 4;
      for (let i = 0; i < featherCount; i++) {
        const spread = (Math.random() - 0.5) * 1.4;
        const spd = 55 + Math.random() * 85;
        spawnCosmeticParticle(
          orig.x + (Math.random() - 0.5) * 26,
          orig.y + (Math.random() - 0.5) * 20,
          Math.cos(exhaustAngle + spread) * spd - baseVx * 0.25,
          Math.sin(exhaustAngle + spread) * spd + 15,
          5.2 + Math.random() * 2.8,
          0.78 + Math.random() * 0.45,
          (i % 3 === 0) ? '#F5C451' : '#FAF6EC',
          'angel_feather', '#FFFBEB'
        );
      }
      const moteCount = mode === 'juke' ? 7 : 5;
      for (let i = 0; i < moteCount; i++) {
        const spread = (Math.random() - 0.5) * 1.8;
        const spd = 40 + Math.random() * 110;
        spawnCosmeticParticle(
          orig.x + (Math.random() - 0.5) * 30,
          orig.y + (Math.random() - 0.5) * 24,
          Math.cos(exhaustAngle + spread) * spd,
          Math.sin(exhaustAngle + spread) * spd,
          3.4 + Math.random() * 2.8,
          0.42 + Math.random() * 0.28,
          (i % 2 === 0) ? '#FFFBEB' : '#F5C451',
          'angel_mote', '#FFFFFF'
        );
      }
      return;
    }

    if (mode === 'turbo_stream') {
      if (Math.random() < 0.72) {
        const spd = 95 + Math.random() * 85;
        const sp = (Math.random() - 0.5) * 0.65;
        spawnCosmeticParticle(
          orig.x + (Math.random() - 0.5) * 22,
          orig.y + (Math.random() - 0.5) * 18,
          Math.cos(exhaustAngle + sp) * spd,
          Math.sin(exhaustAngle + sp) * spd,
          3.6 + Math.random() * 2.8,
          0.36 + Math.random() * 0.22,
          (Math.random() < 0.48) ? '#FFFBEB' : '#F5C451',
          'angel_mote', '#FFFFFF'
        );
      }
      if (Math.random() < 0.44) {
        const spd = 50 + Math.random() * 65;
        const sp = (Math.random() - 0.5) * 0.9;
        spawnCosmeticParticle(
          orig.x + (Math.random() - 0.5) * 26,
          orig.y + (Math.random() - 0.5) * 20,
          Math.cos(exhaustAngle + sp) * spd,
          Math.sin(exhaustAngle + sp) * spd,
          4.8 + Math.random() * 2.4,
          0.75 + Math.random() * 0.4,
          (Math.random() < 0.35) ? '#F5C451' : '#FAF6EC',
          'angel_feather', '#FFFFFF'
        );
      }
      return;
    }

    if (Math.random() < 0.45) {
      spawnCosmeticParticle(
        orig.x - orig.fDir * (4 + Math.random() * 18) + (Math.random() - 0.5) * 14,
        orig.y + (Math.random() - 0.5) * 18,
        (Math.random() - 0.5) * 34 - baseVx * 0.15,
        28 + Math.random() * 44,
        2.8 + Math.random() * 2.4,
        0.38 + Math.random() * 0.26,
        (Math.random() < 0.42) ? '#FFFBEB' : '#F5C451',
        'angel_mote', '#FFFFFF'
      );
    }
    return;
  }

  if (skinId === 'reaper_wings') {
    if (mode === 'ignite' || mode === 'juke' || mode === 'turbo_ignite') {
      spawnCosmeticParticle(
        orig.cx, orig.cy + 14,
        exCos * 36, exSin * 36 + 16,
        mode === 'juke' ? 28 : 22,
        0.34, '#E8E4D8', 'reaper_ring', '#FF9E1B', exhaustAngle
      );
      const featherCount = mode === 'juke' ? 6 : 4;
      for (let i = 0; i < featherCount; i++) {
        const spread = (Math.random() - 0.5) * 1.45;
        const spd = 55 + Math.random() * 88;
        spawnCosmeticParticle(
          orig.x + (Math.random() - 0.5) * 26,
          orig.y + (Math.random() - 0.5) * 20,
          Math.cos(exhaustAngle + spread) * spd - baseVx * 0.25,
          Math.sin(exhaustAngle + spread) * spd + 14,
          5.2 + Math.random() * 2.8,
          0.78 + Math.random() * 0.44,
          (i % 4 === 0) ? '#334155' : '#1A1F28',
          'reaper_feather', (i % 3 === 0) ? '#E8E4D8' : '#94A3B8'
        );
      }
      const wispCount = mode === 'juke' ? 6 : 4;
      for (let i = 0; i < wispCount; i++) {
        const spread = (Math.random() - 0.5) * 1.7;
        const spd = 45 + Math.random() * 95;
        spawnCosmeticParticle(
          orig.x + (Math.random() - 0.5) * 28,
          orig.y + (Math.random() - 0.5) * 22,
          Math.cos(exhaustAngle + spread) * spd,
          Math.sin(exhaustAngle + spread) * spd,
          3.2 + Math.random() * 2.6,
          0.42 + Math.random() * 0.26,
          (i % 3 === 0) ? '#FF9E1B' : '#E8E4D8',
          'reaper_wisp', '#FFF0B8'
        );
      }
      return;
    }

    if (mode === 'turbo_stream') {
      if (Math.random() < 0.68) {
        const spd = 95 + Math.random() * 85;
        const sp = (Math.random() - 0.5) * 0.62;
        spawnCosmeticParticle(
          orig.x + (Math.random() - 0.5) * 22,
          orig.y + (Math.random() - 0.5) * 18,
          Math.cos(exhaustAngle + sp) * spd,
          Math.sin(exhaustAngle + sp) * spd,
          3.4 + Math.random() * 2.6,
          0.34 + Math.random() * 0.22,
          (Math.random() < 0.38) ? '#FF9E1B' : '#E8E4D8',
          'reaper_wisp', '#FFF0B8'
        );
      }
      if (Math.random() < 0.46) {
        const spd = 52 + Math.random() * 68;
        const sp = (Math.random() - 0.5) * 0.9;
        spawnCosmeticParticle(
          orig.x + (Math.random() - 0.5) * 26,
          orig.y + (Math.random() - 0.5) * 20,
          Math.cos(exhaustAngle + sp) * spd,
          Math.sin(exhaustAngle + sp) * spd,
          4.8 + Math.random() * 2.4,
          0.74 + Math.random() * 0.38,
          '#1A1F28',
          'reaper_feather', '#E8E4D8'
        );
      }
      return;
    }

    if (Math.random() < 0.42) {
      spawnCosmeticParticle(
        orig.x - orig.fDir * (4 + Math.random() * 18) + (Math.random() - 0.5) * 14,
        orig.y + (Math.random() - 0.5) * 18,
        (Math.random() - 0.5) * 36 - baseVx * 0.15,
        24 + Math.random() * 42,
        2.8 + Math.random() * 2.2,
        0.38 + Math.random() * 0.24,
        (Math.random() < 0.36) ? '#FF9E1B' : '#E8E4D8',
        'reaper_wisp', '#FFF0B8'
      );
    }
    return;
  }

  // OBSIDIAN CYBER WINGS
  if (mode === 'ignite' || mode === 'juke' || mode === 'turbo_ignite') {
    spawnCosmeticParticle(
      orig.cx, orig.cy + 12,
      exCos * 45, exSin * 45 + 16,
      mode === 'juke' ? 28 : 22,
      0.30, '#FF5C18', 'obsidian_ring', '#FACC15', exhaustAngle
    );
    const streakCount = mode === 'juke' ? 7 : 5;
    for (let i = 0; i < streakCount; i++) {
      const sp = (Math.random() - 0.5) * 0.9;
      const ang = exhaustAngle + sp;
      const spd = 120 + Math.random() * 115;
      spawnCosmeticParticle(
        orig.x + (Math.random() - 0.5) * 24,
        orig.y + (Math.random() - 0.5) * 18,
        Math.cos(ang) * spd,
        Math.sin(ang) * spd,
        7.5 + Math.random() * 5.0,
        0.24 + Math.random() * 0.16,
        (i % 2 === 0) ? '#FF5C18' : '#FACC15',
        'obsidian_streak', '#FFFBEB', ang
      );
    }
    const shardCount = mode === 'juke' ? 5 : 3;
    for (let i = 0; i < shardCount; i++) {
      const sp = (Math.random() - 0.5) * 1.3;
      const spd = 65 + Math.random() * 80;
      spawnCosmeticParticle(
        orig.x + (Math.random() - 0.5) * 22,
        orig.y + (Math.random() - 0.5) * 18,
        Math.cos(exhaustAngle + sp) * spd,
        Math.sin(exhaustAngle + sp) * spd,
        4.2 + Math.random() * 2.2,
        0.52 + Math.random() * 0.30,
        '#161B26', 'obsidian_shard', '#FF8A00'
      );
    }
    return;
  }

  if (mode === 'turbo_stream') {
    const sp = (Math.random() - 0.5) * 0.45;
    const ang = exhaustAngle + sp;
    const spd = 145 + Math.random() * 95;
    spawnCosmeticParticle(
      orig.x + (Math.random() - 0.5) * 18,
      orig.y + (Math.random() - 0.5) * 16,
      Math.cos(ang) * spd,
      Math.sin(ang) * spd,
      8.0 + Math.random() * 4.5,
      0.22 + Math.random() * 0.14,
      (Math.random() < 0.5) ? '#FF5C18' : '#FF8A00',
      'obsidian_streak', '#FFFBEB', ang
    );
    if (Math.random() < 0.45) {
      spawnCosmeticParticle(
        orig.x + (Math.random() - 0.5) * 22,
        orig.y + (Math.random() - 0.5) * 18,
        Math.cos(ang) * (spd * 0.55),
        Math.sin(ang) * (spd * 0.55),
        3.8 + Math.random() * 2.0,
        0.48 + Math.random() * 0.25,
        '#161B26', 'obsidian_shard', '#FACC15'
      );
    }
    return;
  }

  if (Math.random() < 0.55) {
    const sp = (Math.random() - 0.5) * 0.65;
    const ang = exhaustAngle + sp;
    const spd = 95 + Math.random() * 80;
    spawnCosmeticParticle(
      orig.x - orig.fDir * (4 + Math.random() * 18),
      orig.y + (Math.random() - 0.5) * 16,
      Math.cos(ang) * spd - baseVx * 0.15,
      Math.sin(ang) * spd + 10,
      6.2 + Math.random() * 3.8,
      0.20 + Math.random() * 0.14,
      (Math.random() < 0.48) ? '#FF5C18' : '#FF8A00',
      'obsidian_streak', '#FFFBEB', ang
    );
  }
  if (Math.random() < 0.35) {
    spawnCosmeticParticle(
      orig.x + (Math.random() - 0.5) * 22,
      orig.y + (Math.random() - 0.5) * 14,
      (Math.random() - 0.5) * 52,
      -10 + Math.random() * 38,
      2.6 + Math.random() * 1.8,
      0.42 + Math.random() * 0.26,
      '#FACC15', 'obsidian_ember', '#FFFBEB'
    );
  }
}

export function emitWingGroundWash(cx, floorY, skinId, power = 1.0) {
  if (!VALID_WING_SKINS[skinId]) return;
  const pScale = clamp(power || 1.0, 0.6, 1.6);
  if (skinId === 'angel_wings') {
    spawnCosmeticParticle(cx, floorY - 3, 0, -4, 20 * pScale, 0.32, '#F5C451', 'angel_ring', '#FFFBEB', 0);
    for (let i = 0; i < 2; i++) {
      const side = i === 0 ? -1 : 1;
      spawnCosmeticParticle(
        cx + side * (8 + Math.random() * 14), floorY - 4,
        side * (48 + Math.random() * 55) * pScale, -18 - Math.random() * 26,
        4.6 + Math.random() * 2.0, 0.62 + Math.random() * 0.28,
        (Math.random() < 0.4) ? '#F5C451' : '#FAF6EC', 'angel_feather', '#FFFFFF'
      );
    }
  } else if (skinId === 'reaper_wings') {
    spawnCosmeticParticle(cx, floorY - 3, 0, -4, 20 * pScale, 0.32, '#E8E4D8', 'reaper_ring', '#FF9E1B', 0);
    for (let i = 0; i < 2; i++) {
      const side = i === 0 ? -1 : 1;
      spawnCosmeticParticle(
        cx + side * (8 + Math.random() * 14), floorY - 4,
        side * (50 + Math.random() * 56) * pScale, -18 - Math.random() * 28,
        4.6 + Math.random() * 2.0, 0.62 + Math.random() * 0.28,
        '#1A1F28', 'reaper_feather', '#E8E4D8'
      );
    }
  } else {
    spawnCosmeticParticle(cx, floorY - 3, 0, -4, 20 * pScale, 0.28, '#FF5C18', 'obsidian_ring', '#FACC15', 0);
    for (let i = 0; i < 3; i++) {
      const side = (i % 2 === 0) ? -1 : 1;
      spawnCosmeticParticle(
        cx + side * (6 + Math.random() * 16), floorY - 4,
        side * (65 + Math.random() * 68) * pScale, -22 - Math.random() * 34,
        2.8 + Math.random() * 1.8, 0.38 + Math.random() * 0.22,
        (i === 0) ? '#FACC15' : '#FF5C18', 'obsidian_ember', '#FFFBEB'
      );
    }
  }
}

export function emitWingDownstrokeBurst(p, skinId, fDir, intensity = 1.0) {
  if (!p || p._isCreatorPreview || p._isLobbyPreview) return;
  const orig = getWingWorldOrigin(p);
  const tipX = orig.x - fDir * 22;
  const tipY = orig.y - 4;

  if (skinId === 'angel_wings') {
    spawnCosmeticParticle(orig.cx - fDir * 6, orig.cy + 16, -fDir * 12, 26, 19 * intensity, 0.34, '#F5C451', 'angel_ring', '#FFFBEB', 0);
    const count = intensity > 1.1 ? 4 : 3;
    for (let i = 0; i < count; i++) {
      spawnCosmeticParticle(
        tipX + (Math.random() - 0.5) * 24, tipY + (Math.random() - 0.5) * 16,
        -fDir * (24 + Math.random() * 48) + (Math.random() - 0.5) * 32,
        42 + Math.random() * 58, 5.0 + Math.random() * 2.6, 0.82 + Math.random() * 0.45,
        (i === 0) ? '#F5C451' : '#FAF6EC', 'angel_feather', '#FFFFFF'
      );
    }
    for (let i = 0; i < 3; i++) {
      spawnCosmeticParticle(
        tipX + (Math.random() - 0.5) * 28, tipY + (Math.random() - 0.5) * 18,
        -fDir * (18 + Math.random() * 38) + (Math.random() - 0.5) * 26,
        28 + Math.random() * 52, 3.2 + Math.random() * 2.4, 0.44 + Math.random() * 0.28,
        (i % 2 === 0) ? '#FFFBEB' : '#F5C451', 'angel_mote', '#FFFFFF'
      );
    }
  } else if (skinId === 'reaper_wings') {
    spawnCosmeticParticle(orig.cx - fDir * 6, orig.cy + 16, -fDir * 14, 26, 19 * intensity, 0.34, '#E8E4D8', 'reaper_ring', '#FF9E1B', 0);
    const count = intensity > 1.1 ? 4 : 3;
    for (let i = 0; i < count; i++) {
      spawnCosmeticParticle(
        tipX + (Math.random() - 0.5) * 24, tipY + (Math.random() - 0.5) * 16,
        -fDir * (26 + Math.random() * 48) + (Math.random() - 0.5) * 32,
        42 + Math.random() * 56, 5.0 + Math.random() * 2.6, 0.80 + Math.random() * 0.44,
        (i === 0) ? '#2C3546' : '#1A1F28', 'reaper_feather', '#E8E4D8'
      );
    }
    for (let i = 0; i < 3; i++) {
      spawnCosmeticParticle(
        tipX + (Math.random() - 0.5) * 28, tipY + (Math.random() - 0.5) * 18,
        -fDir * (18 + Math.random() * 38) + (Math.random() - 0.5) * 26,
        26 + Math.random() * 50, 3.0 + Math.random() * 2.2, 0.42 + Math.random() * 0.26,
        (i === 0) ? '#FF9E1B' : '#E8E4D8', 'reaper_wisp', '#FFF0B8'
      );
    }
  } else {
    spawnCosmeticParticle(orig.cx - fDir * 6, orig.cy + 14, -fDir * 18, 30, 19 * intensity, 0.28, '#FF5C18', 'obsidian_ring', '#FACC15', 0);
    for (let i = 0; i < 3; i++) {
      const ang = Math.PI * 0.5 + fDir * (0.32 + Math.random() * 0.45);
      const spd = 110 + Math.random() * 85;
      spawnCosmeticParticle(
        tipX + (Math.random() - 0.5) * 22, tipY + (Math.random() - 0.5) * 14,
        Math.cos(ang) * spd, Math.sin(ang) * spd, 7.2 + Math.random() * 4.0, 0.22 + Math.random() * 0.14,
        (i === 0) ? '#FACC15' : '#FF5C18', 'obsidian_streak', '#FFFBEB', ang
      );
    }
    for (let i = 0; i < 2; i++) {
      spawnCosmeticParticle(
        tipX + (Math.random() - 0.5) * 22, tipY + (Math.random() - 0.5) * 16,
        -fDir * (30 + Math.random() * 45) + (Math.random() - 0.5) * 30,
        38 + Math.random() * 52, 4.0 + Math.random() * 2.0, 0.54 + Math.random() * 0.28,
        '#161B26', 'obsidian_shard', '#FF8A00'
      );
    }
  }
}

export function emitPhoenixTrailIfNeeded(p, v, isGrounded) {
  if (!p || !v || v.trailEffect !== 'phoenix_trail' || p.isDead || p._isCreatorPreview || p._isLobbyPreview) return;
  const activeBurst = !!(p.isJetpacking || p.isTurboFlying || v.bootsDashing || (!isGrounded && (p.vy || 0) < -4.0));
  if (!activeBurst) return;
  if (Math.random() > 0.65) return;

  const cx = (p.x || 0) + (p.w || 24) * 0.5 + (Math.random() - 0.5) * 16;
  const cy = (p.y || 0) + (p.h || 70) * 0.74;
  const roll = Math.random();
  if (roll < 0.42) {
    spawnCosmeticParticle(cx, cy, (Math.random() - 0.5) * 42 - (p.vx || 0) * 0.16, 14 + Math.random() * 44, 4.5 + Math.random() * 3.0, 0.38 + Math.random() * 0.24, '#FF6A00', 'phoenix_flame', '#FFFBEB');
  } else if (roll < 0.74) {
    spawnCosmeticParticle(cx, cy, (Math.random() - 0.5) * 56 - (p.vx || 0) * 0.2, 20 + Math.random() * 46, 4.2 + Math.random() * 2.2, 0.48 + Math.random() * 0.28, '#FACC15', 'phoenix_feather', '#FF5C18');
  } else {
    spawnCosmeticParticle(cx, cy, (Math.random() - 0.5) * 50 - (p.vx || 0) * 0.18, 24 + Math.random() * 52, 2.4 + Math.random() * 2.0, 0.32 + Math.random() * 0.22, '#FFFBEB', 'ember', '#FACC15');
  }
}

export function stepAndDrawCosmeticParticles(ctx) {
  if (!ctx) return;
  const nowMs = (typeof performance !== 'undefined') ? performance.now() : Date.now();
  if (nowMs - cosmeticState.lastDrawFrameMs < 8) return;
  const dt = cosmeticState.lastStepMs > 0
    ? Math.min(0.05, Math.max(0.001, (nowMs - cosmeticState.lastStepMs) * 0.001))
    : 0.016;
  cosmeticState.lastStepMs = nowMs;
  cosmeticState.lastDrawFrameMs = nowMs;

  const pool = cosmeticState.pool;
  let hasAny = false;
  for (let i = 0; i < pool.length; i++) {
    if (pool[i].active) { hasAny = true; break; }
  }
  if (!hasAny) return;

  ctx.save();
  for (let i = 0; i < pool.length; i++) {
    const pt = pool[i];
    if (!pt.active) continue;
    pt.life += dt;
    if (pt.life >= pt.maxLife) {
      pt.active = false;
      continue;
    }

    const progress = pt.life / pt.maxLife;
    const alpha = Math.max(0, 1 - progress);
    const kind = pt.kind;

    if (kind === 'angel_feather' || kind === 'reaper_feather') {
      const sway = Math.sin(pt.life * 8.2 + pt.seed);
      pt.vx = pt.vx * Math.pow(0.18, dt) + sway * 26 * dt;
      pt.vy = pt.vy * Math.pow(0.24, dt) + 28 * dt;
      pt.x += pt.vx * dt;
      pt.y += pt.vy * dt;
      pt.angle = sway * 0.65;
    } else if (kind === 'angel_ring' || kind === 'obsidian_ring' || kind === 'reaper_ring') {
      pt.x += pt.vx * dt;
      pt.y += pt.vy * dt;
      pt.vx *= Math.pow(0.25, dt);
      pt.vy *= Math.pow(0.25, dt);
    } else if (kind === 'obsidian_shard') {
      pt.vy += 120 * dt;
      pt.vx *= Math.pow(0.55, dt);
      pt.x += pt.vx * dt;
      pt.y += pt.vy * dt;
      pt.angle += pt.vAngle * dt;
    } else if (kind === 'obsidian_ember') {
      pt.vx += Math.sin(pt.life * 14 + pt.seed) * 45 * dt;
      pt.vy -= 42 * dt;
      pt.x += pt.vx * dt;
      pt.y += pt.vy * dt;
    } else if (kind === 'obsidian_streak') {
      pt.x += pt.vx * dt;
      pt.y += pt.vy * dt;
      pt.vx *= Math.pow(0.42, dt);
      pt.vy *= Math.pow(0.42, dt);
    } else if (kind === 'angel_mote' || kind === 'reaper_wisp') {
      pt.vx *= Math.pow(0.32, dt);
      pt.vy = pt.vy * Math.pow(0.35, dt) - 10 * dt;
      pt.x += pt.vx * dt;
      pt.y += pt.vy * dt;
    } else {
      pt.x += pt.vx * dt;
      pt.y += pt.vy * dt;
      if (kind === 'phoenix_feather') {
        pt.vx *= 0.96;
        pt.angle += pt.vAngle * dt;
      }
    }

    if (kind === 'angel_feather' || kind === 'reaper_feather') {
      ctx.globalCompositeOperation = 'source-over';
      ctx.globalAlpha = Math.min(1, alpha * 1.25);
      ctx.save();
      ctx.translate(pt.x, pt.y);
      ctx.rotate(pt.angle);
      const s = pt.size;
      ctx.fillStyle = pt.color;
      ctx.strokeStyle = kind === 'reaper_feather' ? '#0A0D12' : '#222733';
      ctx.lineWidth = 0.65;
      ctx.beginPath();
      ctx.moveTo(-s * 1.4, 0.2);
      ctx.quadraticCurveTo(-s * 0.2, -s * 0.68, s * 1.45, -0.3);
      ctx.quadraticCurveTo(s * 0.1, s * 0.56, -s * 1.4, 0.2);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.strokeStyle = pt.coreColor;
      ctx.lineWidth = 0.7;
      ctx.beginPath();
      ctx.moveTo(-s * 1.1, 0.1);
      ctx.quadraticCurveTo(0, -0.1, s * 1.15, -0.2);
      ctx.stroke();
      ctx.restore();
    } else if (kind === 'angel_mote' || kind === 'reaper_wisp') {
      ctx.globalCompositeOperation = 'lighter';
      const twinkle = 0.62 + 0.38 * Math.sin(pt.life * 22 + pt.seed);
      const s = pt.size * twinkle * (0.45 + alpha * 0.65);
      ctx.globalAlpha = alpha * (kind === 'reaper_wisp' ? 0.78 : 0.92);
      ctx.fillStyle = pt.color;
      ctx.beginPath();
      ctx.moveTo(pt.x, pt.y - s * 1.45);
      ctx.lineTo(pt.x + s * 0.36, pt.y - s * 0.36);
      ctx.lineTo(pt.x + s * 1.45, pt.y);
      ctx.lineTo(pt.x + s * 0.36, pt.y + s * 0.36);
      ctx.lineTo(pt.x, pt.y + s * 1.45);
      ctx.lineTo(pt.x - s * 0.36, pt.y + s * 0.36);
      ctx.lineTo(pt.x - s * 1.45, pt.y);
      ctx.lineTo(pt.x - s * 0.36, pt.y - s * 0.36);
      ctx.closePath();
      ctx.fill();
    } else if (kind === 'angel_ring' || kind === 'obsidian_ring' || kind === 'reaper_ring') {
      ctx.globalCompositeOperation = 'lighter';
      const rx = pt.size * (0.55 + progress * 1.65);
      const ry = rx * 0.28;
      ctx.globalAlpha = alpha * 0.62;
      ctx.strokeStyle = pt.color;
      ctx.lineWidth = Math.max(0.7, (1 - progress) * 2.4);
      ctx.beginPath();
      ctx.ellipse(pt.x, pt.y, rx, ry, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.globalAlpha = alpha * 0.45;
      ctx.strokeStyle = pt.coreColor;
      ctx.lineWidth = Math.max(0.5, (1 - progress) * 1.1);
      ctx.beginPath();
      ctx.ellipse(pt.x, pt.y, rx * 0.78, ry * 0.78, 0, 0, Math.PI * 2);
      ctx.stroke();
    } else if (kind === 'obsidian_streak') {
      ctx.globalCompositeOperation = 'lighter';
      const len = pt.size * (0.55 + alpha * 0.75);
      const w = 1.6 * (0.4 + alpha * 0.6);
      ctx.globalAlpha = alpha * 0.92;
      ctx.save();
      ctx.translate(pt.x, pt.y);
      ctx.rotate(pt.angle);
      ctx.fillStyle = pt.color;
      ctx.beginPath();
      ctx.moveTo(len, 0);
      ctx.lineTo(-len * 0.85, -w);
      ctx.lineTo(-len * 1.1, 0);
      ctx.lineTo(-len * 0.85, w);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = pt.coreColor;
      ctx.beginPath();
      ctx.moveTo(len * 0.65, 0);
      ctx.lineTo(-len * 0.4, -w * 0.45);
      ctx.lineTo(-len * 0.4, w * 0.45);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    } else if (kind === 'obsidian_shard') {
      ctx.globalCompositeOperation = 'source-over';
      ctx.globalAlpha = Math.min(1, alpha * 1.2);
      const s = pt.size;
      ctx.save();
      ctx.translate(pt.x, pt.y);
      ctx.rotate(pt.angle);
      ctx.fillStyle = pt.color;
      ctx.strokeStyle = pt.coreColor;
      ctx.lineWidth = 0.9;
      ctx.beginPath();
      ctx.moveTo(-s, -s * 0.35);
      ctx.lineTo(s * 0.2, -s * 0.65);
      ctx.lineTo(s, s * 0.15);
      ctx.lineTo(-s * 0.3, s * 0.65);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    } else if (kind === 'obsidian_ember') {
      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = alpha * 0.95;
      const s = pt.size * (0.5 + alpha * 0.5);
      ctx.fillStyle = pt.color;
      ctx.beginPath();
      ctx.moveTo(pt.x, pt.y - s * 1.15);
      ctx.lineTo(pt.x + s * 0.7, pt.y);
      ctx.lineTo(pt.x, pt.y + s * 1.15);
      ctx.lineTo(pt.x - s * 0.7, pt.y);
      ctx.closePath();
      ctx.fill();
    } else if (kind === 'phoenix_feather') {
      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = alpha;
      ctx.save();
      ctx.translate(pt.x, pt.y);
      ctx.rotate(pt.angle);
      const s = pt.size;
      ctx.fillStyle = pt.color;
      ctx.beginPath();
      ctx.moveTo(-s * 1.25, 0);
      ctx.quadraticCurveTo(0, -s * 0.55, s * 1.25, 0);
      ctx.quadraticCurveTo(0, s * 0.55, -s * 1.25, 0);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = pt.coreColor;
      ctx.fillRect(-s * 0.7, -s * 0.1, s * 1.4, s * 0.2);
      ctx.restore();
    } else if (kind === 'phoenix_flame') {
      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = alpha;
      const s = pt.size * (0.55 + alpha * 0.55);
      ctx.fillStyle = pt.color;
      ctx.beginPath();
      ctx.moveTo(pt.x, pt.y - s * 1.45);
      ctx.quadraticCurveTo(pt.x + s * 0.85, pt.y, pt.x, pt.y + s * 0.75);
      ctx.quadraticCurveTo(pt.x - s * 0.85, pt.y, pt.x, pt.y - s * 1.45);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = pt.coreColor;
      ctx.beginPath();
      ctx.moveTo(pt.x, pt.y - s * 0.72);
      ctx.lineTo(pt.x + s * 0.34, pt.y + s * 0.18);
      ctx.lineTo(pt.x, pt.y + s * 0.42);
      ctx.lineTo(pt.x - s * 0.34, pt.y + s * 0.18);
      ctx.closePath();
      ctx.fill();
    } else {
      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = alpha;
      ctx.fillStyle = pt.color;
      ctx.beginPath();
      ctx.moveTo(pt.x, pt.y - pt.size * 0.8);
      ctx.lineTo(pt.x + pt.size * 0.8, pt.y);
      ctx.lineTo(pt.x, pt.y + pt.size * 0.8);
      ctx.lineTo(pt.x - pt.size * 0.8, pt.y);
      ctx.closePath();
      ctx.fill();
    }
  }
  ctx.restore();
}
