// =========================================================================
// WORLD/GORE.JS - SYSTEM GORE: KREW, PLAMY, ODCIĘTA GŁOWA, GIBS I UPUSZCZONA BROŃ
// Wydzielony moduł z js/world.js
// =========================================================================

import { CONFIG } from '../config.js';
import { camera, getCanvasLogicalWidth, getCanvasLogicalHeight } from '../camera.js';
import {
  GROUND_Y,
  _worldPlatforms,
  _worldCustomObstacles,
  isGroundAt
} from './state.js';
import { getActiveArena } from '../arenas/index.js';
import { getRiverbankGroundY } from '../arenas/arena3/state.js';
import { spawnDroppedWeapon as spawnInteractiveDroppedWeapon } from '../pickup/index.js';
import { playSound } from '../audio/index.js';
import { resolveCircleVsClosedPolygon, intersectSegmentWithClosedPolygon } from '../obstacles/polygonCollision.js';

const _gorePolyHit = { hit: false, nx: 0, ny: 0, pen: 0, hitX: 0, hitY: 0, edgeIndex: -1, walkable: false };
const _goreSegHit = { hit: false, t: 0, x: 0, y: 0, hitX: 0, hitY: 0, nx: 0, ny: 0, edgeIndex: -1, walkable: false };

function getGoreAbyssY(curArena, groundY) {
  const arenaFloor = curArena?.abyssDeathY ?? curArena?.height ?? 0;
  return Math.max(groundY + 500, arenaFloor + 400);
}
import {
  bloodDecals,
  getSurfaceYForPlatform,
  getDecalSupportingSurfaceInfo,
  getDecalSupportingSurfaceY,
  findBloodSegmentHit,
  addBloodDecal,
  spawnBloodDecal,
  updateBloodDecals,
  removeBloodDecalsOnPlatform,
  removeBloodDecalsInArea,
  drawBloodDecals
} from './bloodDecals.js';

export {
  bloodDecals,
  getSurfaceYForPlatform,
  getDecalSupportingSurfaceInfo,
  getDecalSupportingSurfaceY,
  findBloodSegmentHit,
  addBloodDecal,
  spawnBloodDecal,
  updateBloodDecals,
  removeBloodDecalsOnPlatform,
  removeBloodDecalsInArea,
  drawBloodDecals
};

// =========================================================================
// SYSTEM GORE: KREW, PLAMY, ODCIĘTA GŁOWA, GIBS I UPUSZCZONA BROŃ
// =========================================================================
export const MAX_BLOOD_PARTICLES = 136;
export const MAX_BODY_GIBS = 36;
export const MAX_HEAD_GIBS = 8;
export const MAX_BLOOD_MIST = 24;

export const bloodParticles = [];
export const bloodMistPuffs = [];
export const headGibs = [];
export const bodyGibs = [];
export const droppedWeapons = [];

export const KINETIC_GORE_TIERS = {
  rocket:    { forceMult: 2.45, gibSpeedMin: 18.0, gibSpeedMax: 30.0, gibCount: 12, trailFrames: 48, bloodCount: 38, bloodSpeedMult: 3.20, spread: 0.78, mistCount: 5 },
  airstrike: { forceMult: 2.55, gibSpeedMin: 19.0, gibSpeedMax: 31.0, gibCount: 13, trailFrames: 50, bloodCount: 40, bloodSpeedMult: 3.30, spread: 0.80, mistCount: 6 },
  grenade:   { forceMult: 1.75, gibSpeedMin: 11.0, gibSpeedMax: 18.0, gibCount: 7,  trailFrames: 36, bloodCount: 24, bloodSpeedMult: 2.00, spread: 0.82, mistCount: 4 },
  sniper:    { forceMult: 1.45, gibSpeedMin: 9.0,  gibSpeedMax: 14.5, gibCount: 2,  trailFrames: 18, bloodCount: 18, bloodSpeedMult: 2.25, spread: 0.20, mistCount: 0 },
  shotgun:   { forceMult: 1.40, gibSpeedMin: 8.0,  gibSpeedMax: 13.0, gibCount: 3,  trailFrames: 16, bloodCount: 16, bloodSpeedMult: 1.65, spread: 0.62, mistCount: 0 },
  revolver:  { forceMult: 1.25, gibSpeedMin: 6.5,  gibSpeedMax: 10.5, gibCount: 2,  trailFrames: 12, bloodCount: 12, bloodSpeedMult: 1.48, spread: 0.34, mistCount: 0 },
  heavy:     { forceMult: 1.20, gibSpeedMin: 6.0,  gibSpeedMax: 10.0, gibCount: 2,  trailFrames: 10, bloodCount: 10, bloodSpeedMult: 1.35, spread: 0.40, mistCount: 0 },
  bullet:    { forceMult: 1.00, gibSpeedMin: 4.5,  gibSpeedMax: 8.0,  gibCount: 1,  trailFrames: 0,  bloodCount: 7,  bloodSpeedMult: 1.08, spread: 0.44, mistCount: 0 }
};

function resolveKineticVector(x, y, ctx = {}) {
  let nx = 0;
  let ny = 0;
  if (typeof ctx.originX === 'number' && typeof ctx.originY === 'number') {
    const dx = x - ctx.originX;
    const dy = y - ctx.originY;
    const d = Math.hypot(dx, dy);
    if (d > 0.001) {
      nx = dx / d;
      ny = dy / d;
    }
  }
  if (Math.hypot(nx, ny) < 0.001 && (typeof ctx.dirX === 'number' || typeof ctx.dirY === 'number')) {
    const d = Math.hypot(ctx.dirX || 0, ctx.dirY || 0);
    if (d > 0.001) {
      nx = (ctx.dirX || 0) / d;
      ny = (ctx.dirY || 0) / d;
    }
  }
  if (Math.hypot(nx, ny) < 0.001) {
    nx = (ctx.facing || 1) * 0.7;
    ny = -0.7;
  }
  return { nx, ny };
}

function shapeGroundOrAirVelocity(nx, ny, speed, isAirborne, victimVx = 0, victimVy = 0, rocketVx = 0, rocketVy = 0) {
  let vx = nx * speed;
  let vy = ny * speed;
  if (isAirborne) {
    // Pelny wektor 360 stopni + dziedziczenie 55% pedu ofiary + przeniesienie wektora rakiety
    vx += (victimVx || 0) * 0.55 + (rocketVx || 0) * 0.32;
    vy += (victimVy || 0) * 0.55 + (rocketVy || 0) * 0.32;
  } else {
    // Cel na ziemi: potezna fontanna odbita od podloza (-vy) + silny odrzut poziomy
    if (vy > -1.4) {
      vy = -Math.abs(vy) * 0.68 - Math.max(4.5, speed * 0.52);
    } else {
      vy -= Math.max(2.6, speed * 0.28);
    }
    vx = vx * 1.18 + (victimVx || 0) * 0.25 + (rocketVx || 0) * 0.22;
  }
  return { vx, vy };
}

export function spawnBloodMistBurst(x, y, nx = 0, ny = -1, count = 5, isAirborne = false) {
  if (!CONFIG.GORE_ENABLED || count <= 0) return;
  const clamped = Math.min(6, count);
  while (bloodMistPuffs.length + clamped > MAX_BLOOD_MIST && bloodMistPuffs.length > 0) {
    bloodMistPuffs.shift();
  }
  for (let i = 0; i < clamped; i++) {
    const ang = Math.atan2(ny, nx) + (Math.random() - 0.5) * 1.9;
    let vx = Math.cos(ang) * (1.8 + Math.random() * 3.8);
    let vy = Math.sin(ang) * (1.8 + Math.random() * 3.8);
    if (!isAirborne && vy > 0.2) vy = -Math.abs(vy) * 0.75 - 0.8;
    const maxLife = 15 + Math.floor(Math.random() * 7); // ~250 - 360 ms
    bloodMistPuffs.push({
      x: x + (Math.random() - 0.5) * 18,
      y: y + (Math.random() - 0.5) * 18,
      vx,
      vy,
      r: 14 + Math.random() * 12,
      grow: 1.35 + Math.random() * 0.85,
      life: maxLife,
      maxLife,
      color: (i % 2 === 0) ? '#7f1d1d' : '#b91c1c'
    });
  }
}

export function clearGore() {
  bloodParticles.length = 0;
  bloodMistPuffs.length = 0;
  bloodDecals.length = 0;
  headGibs.length = 0;
  bodyGibs.length = 0;
  droppedWeapons.length = 0;
}

export function spawnBloodSpurt(x, y, dirX, dirY, count = 10, speedMult = 1.0, kineticCtx = null) {
  if (!CONFIG.GORE_ENABLED) return;
  const clampedCount = Math.min(count, 44);
  while (bloodParticles.length + clampedCount > MAX_BLOOD_PARTICLES && bloodParticles.length > 0) {
    bloodParticles.shift();
  }
  const hasCtx = kineticCtx && typeof kineticCtx === 'object';
  const tier = hasCtx ? (KINETIC_GORE_TIERS[kineticCtx.weaponType || kineticCtx.damageKind || 'bullet'] || KINETIC_GORE_TIERS.bullet) : null;
  const spreadRad = hasCtx && typeof kineticCtx.spread === 'number'
    ? kineticCtx.spread
    : (tier ? tier.spread : 0.85);
  const isAirborne = hasCtx ? !!kineticCtx.isAirborne : false;
  const victimVx = hasCtx ? (kineticCtx.victimVx || 0) : 0;
  const victimVy = hasCtx ? (kineticCtx.victimVy || 0) : 0;
  const rocketVx = hasCtx ? (kineticCtx.rocketVx || 0) : 0;
  const rocketVy = hasCtx ? (kineticCtx.rocketVy || 0) : 0;
  const { nx, ny } = hasCtx
    ? resolveKineticVector(x, y, { ...kineticCtx, dirX: kineticCtx.dirX ?? dirX, dirY: kineticCtx.dirY ?? dirY })
    : resolveKineticVector(x, y, { dirX, dirY });
  const baseAngle = Math.atan2(ny, nx);
  const effMult = speedMult * (tier ? (0.65 + tier.bloodSpeedMult * 0.35) : 1.0);

  for (let i = 0; i < clampedCount; i++) {
    const angle = baseAngle + (Math.random() - 0.5) * spreadRad * 2;
    const spd = (Math.random() * 5.8 + 3.0) * effMult;
    let vx = Math.cos(angle) * spd;
    let vy = Math.sin(angle) * spd;
    if (hasCtx) {
      const shaped = shapeGroundOrAirVelocity(Math.cos(angle), Math.sin(angle), spd, isAirborne, victimVx, victimVy, rocketVx, rocketVy);
      vx = shaped.vx;
      vy = shaped.vy;
    }
    bloodParticles.push({
      x: x + (Math.random() * 6 - 3),
      y: y + (Math.random() * 6 - 3),
      vx,
      vy,
      size: Math.random() * 3.0 + 2.0,
      life: 1.0,
      decay: Math.random() * 0.006 + 0.004,
      color: Math.random() < 0.35 ? '#7f1d1d' : (Math.random() < 0.7 ? '#991b1b' : '#b91c1c')
    });
  }
}

export function spawnKineticGoreBurst(x, y, ctx = {}) {
  if (!CONFIG.GORE_ENABLED) return;
  const kind = ctx.weaponType || ctx.damageKind || 'bullet';
  const tier = KINETIC_GORE_TIERS[kind] || KINETIC_GORE_TIERS.bullet;
  const force = Math.max(0.45, Math.min(2.4, typeof ctx.force === 'number' ? ctx.force : 1.0));
  const isAirborne = !!ctx.isAirborne;
  const isLethal = !!ctx.isLethal;
  const victimVx = ctx.victimVx || 0;
  const victimVy = ctx.victimVy || 0;
  const rocketVx = ctx.rocketVx || 0;
  const rocketVy = ctx.rocketVy || 0;
  const { nx, ny } = resolveKineticVector(x, y, ctx);

  // 1. Gesty, daleki rozbryzg krwi + krotka chmura krwawej mgielki dla RPG / granatu
  const bloodCount = Math.min(44, Math.max(6, Math.round(tier.bloodCount * (isLethal ? 1.1 : 0.65) * Math.min(1.25, 0.7 + force * 0.35))));
  spawnBloodSpurt(x, y, nx, ny, bloodCount, tier.bloodSpeedMult * (0.72 + force * 0.28), {
    ...ctx,
    dirX: nx,
    dirY: ny,
    isAirborne,
    victimVx,
    victimVy,
    rocketVx,
    rocketVy,
    spread: tier.spread
  });
  if (isLethal && tier.mistCount > 0) {
    spawnBloodMistBurst(x, y, nx, ny, tier.mistCount, isAirborne);
  }

  // 2. Potezny wyrzut 11-14 szczatkow (gibs) z kinetyka ziemia vs powietrze + smuga krwi w locie
  if (isLethal && (kind === 'rocket' || kind === 'airstrike' || kind === 'grenade' || ctx.spawnGibs)) {
    const allTypes = ['arm', 'leg', 'torso_chunk', 'boot', 'pelvis', 'arm', 'leg', 'torso_chunk', 'boot', 'torso_chunk', 'pelvis', 'arm', 'leg', 'torso_chunk'];
    const baseCount = tier.gibCount;
    const gibCount = Math.min(allTypes.length, Math.max(baseCount, Math.round(baseCount * Math.min(1.18, 0.85 + force * 0.25))));
    while (bodyGibs.length + gibCount > MAX_BODY_GIBS && bodyGibs.length > 0) {
      bodyGibs.shift();
    }
    const baseAngle = Math.atan2(ny, nx);
    let arterialAssigned = 0;
    for (let i = 0; i < gibCount; i++) {
      const spread = (Math.random() - 0.5) * tier.spread * 2.2;
      const ang = baseAngle + spread;
      const spd = (tier.gibSpeedMin + Math.random() * (tier.gibSpeedMax - tier.gibSpeedMin)) * (0.80 + force * 0.22);
      const shaped = shapeGroundOrAirVelocity(Math.cos(ang), Math.sin(ang), spd, isAirborne, victimVx, victimVy, rocketVx, rocketVy);
      const rotBoost = isAirborne ? 0.52 : 0.72;
      const gibType = allTypes[i % allTypes.length];
      const isMajorGib = (gibType === 'torso_chunk' || gibType === 'pelvis' || gibType === 'leg');
      const giveArterial = isMajorGib && arterialAssigned < 3;
      if (giveArterial) arterialAssigned++;
      bodyGibs.push({
        type: gibType,
        x: x + (Math.random() * 14 - 7),
        y: y + (Math.random() * 16 - 8),
        vx: shaped.vx,
        vy: shaped.vy,
        rot: Math.random() * Math.PI * 2,
        vRot: (Math.random() < 0.5 ? -1 : 1) * (0.22 + Math.random() * rotBoost),
        scale: (kind === 'rocket' || kind === 'airstrike') ? (1.05 + Math.random() * 0.45) : (0.95 + Math.random() * 0.25),
        facing: shaped.vx >= 0 ? 1 : -1,
        visuals: ctx.visuals || {},
        groundBounces: 0,
        life: 320,
        trailTimer: tier.trailFrames > 0 ? Math.round(tier.trailFrames * (0.75 + Math.random() * 0.45)) : 0,
        arterialTrailTimer: giveArterial ? Math.round(28 + Math.random() * 24) : 0
      });
    }
    playSound('gore_gib', { x, y, gainScale: kind === 'rocket' || kind === 'airstrike' ? 1.25 : 1.05 });
  }
}

export function spawnBloodFountain(x, y, facing, count = 4) {
  if (!CONFIG.GORE_ENABLED) return;
  const clampedCount = Math.min(count, 4);
  while (bloodParticles.length + clampedCount > 40 && bloodParticles.length > 0) {
    bloodParticles.shift();
  }
  for (let i = 0; i < clampedCount; i++) {
    bloodParticles.push({
      x: x + (Math.random() * 4 - 2),
      y: y,
      vx: (facing * (Math.random() * 2.2 + 0.5)) + (Math.random() - 0.5) * 1.4,
      vy: -(Math.random() * 4.5 + 2.8),
      size: Math.random() * 2.6 + 2.0,
      life: 1.0,
      decay: Math.random() * 0.008 + 0.006,
      color: Math.random() < 0.35 ? '#7f1d1d' : (Math.random() < 0.7 ? '#991b1b' : '#b91c1c')
    });
  }
}

export function spawnBloodDrip(x, y, vx = 0, vy = 1.0, count = 2) {
  if (!CONFIG.GORE_ENABLED) return;
  const clampedCount = Math.min(count, 2);
  while (bloodParticles.length + clampedCount > 40 && bloodParticles.length > 0) {
    bloodParticles.shift();
  }
  for (let i = 0; i < clampedCount; i++) {
    bloodParticles.push({
      x: x + (Math.random() * 4 - 2),
      y: y + (Math.random() * 2),
      vx: vx + (Math.random() - 0.5) * 1.2,
      vy: vy + Math.random() * 1.5,
      size: Math.random() * 2.4 + 1.8,
      life: 1.0,
      decay: 0.006,
      color: Math.random() < 0.35 ? '#7f1d1d' : (Math.random() < 0.7 ? '#991b1b' : '#b91c1c')
    });
  }
}

export function spawnHeadGib(x, y, vx, vy, facing, visuals) {
  if (!CONFIG.GORE_ENABLED) return;
  while (headGibs.length >= 8) {
    headGibs.shift();
  }
  headGibs.push({
    x,
    y,
    vx: vx * 1.05 + (facing * 2.0),
    vy: vy - 4.5,
    rot: 0,
    vRot: (Math.random() * 0.25 + 0.15) * facing,
    facing: facing || 1,
    visuals: visuals || {},
    radius: 7.5,
    groundBounces: 0,
    life: 300,
    sprayTimer: 45
  });
  spawnBloodSpurt(x, y, vx, vy - 3, 24, 1.4);
  playSound('gore_gib', { x, y });
}

export function spawnLimbGib(type, x, y, vx = 0, vy = 0, facing = 1, visuals = {}) {
  if (!CONFIG.GORE_ENABLED) return;
  while (bodyGibs.length >= 16) {
    bodyGibs.shift();
  }
  bodyGibs.push({
    type,
    x,
    y,
    vx: (vx || 0) * 0.45 + (Math.random() - 0.5) * 2.5 + (facing || 1) * 1.5,
    vy: (vy || 0) * 0.35 - (Math.random() * 2.5 + 4.0),
    rot: Math.random() * Math.PI * 2,
    vRot: (Math.random() - 0.5) * 0.45,
    facing: facing || 1,
    visuals: visuals || {},
    groundBounces: 0,
    life: 360
  });
  spawnBloodSpurt(x, y, (vx || 0) * 0.5, -2.5, 18, 1.3);
  playSound('gore_gib', { x, y, gainScale: 0.9 });
}

export function spawnBodyGibs(cx, cy, facing, visuals, kineticCtx = null) {
  if (!CONFIG.GORE_ENABLED) return;
  if (kineticCtx && typeof kineticCtx === 'object') {
    spawnKineticGoreBurst(cx, cy, {
      ...kineticCtx,
      facing,
      visuals,
      isLethal: true,
      spawnGibs: true
    });
    return;
  }
  const types = ['arm', 'leg', 'torso_chunk', 'boot', 'pelvis'];
  while (bodyGibs.length + types.length > MAX_BODY_GIBS && bodyGibs.length > 0) {
    bodyGibs.shift();
  }
  for (const t of types) {
    const angle = Math.random() * Math.PI * 2;
    const spd = Math.random() * 7.0 + 3.5;
    bodyGibs.push({
      type: t,
      x: cx + (Math.random() * 12 - 6),
      y: cy + (Math.random() * 16 - 8),
      vx: Math.cos(angle) * spd,
      vy: Math.sin(angle) * spd - 3.5,
      rot: Math.random() * Math.PI * 2,
      vRot: (Math.random() - 0.5) * 0.42,
      facing: Math.random() < 0.5 ? 1 : -1,
      visuals: visuals || {},
      groundBounces: 0,
      life: 280,
      trailTimer: 26
    });
  }
  spawnBloodSpurt(cx, cy, 0, -1, 20, 1.6);
  playSound('gore_gib', { x: cx, y: cy, gainScale: 1.15 });
}

export function spawnDroppedWeapon(x, y, vx, vy, weapon, facing, ammoState = null, owner = null) {
  if (!weapon) return null;
  return spawnInteractiveDroppedWeapon(x, y, vx, vy, weapon, facing, ammoState, owner);
}

export function spawnKnockedHelmet(x, y, vx, vy, facing = 1, visuals = null) {
  const dir = (vx && Math.abs(vx) > 0.2) ? Math.sign(vx) : -facing;
  while (droppedWeapons.length >= 20) {
    droppedWeapons.shift();
  }
  droppedWeapons.push({
    isHelmet: true,
    helmetColor: visuals?.helmetColor || '#27272a',
    visorColor: visuals?.helmetVisorGlow || '#00e5ff',
    x,
    y,
    vx: (vx || 0) * 0.18 + dir * (3.2 + Math.random() * 2.2),
    vy: -Math.abs(vy || 0) * 0.12 - (4.8 + Math.random() * 2.0),
    rot: 0,
    vRot: dir * (0.24 + Math.random() * 0.18),
    facing: facing || 1,
    bounces: 0,
    life: 420
  });
}

export function spawnVestShreds(x, y, vx = 0, vy = 0, vestColor = '#18181b') {
  while (droppedWeapons.length + 6 > 20 && droppedWeapons.length > 0) {
    droppedWeapons.shift();
  }
  for (let i = 0; i < 6; i++) {
    const ang = -Math.PI * 0.85 + Math.random() * Math.PI * 0.7;
    const spd = 2.2 + Math.random() * 3.8;
    droppedWeapons.push({
      isVestScrap: true,
      scrapColor: i % 2 === 0 ? vestColor : '#27272a',
      x: x + (Math.random() - 0.5) * 10,
      y: y + (Math.random() - 0.5) * 12,
      vx: Math.cos(ang) * spd + (vx || 0) * 0.1,
      vy: Math.sin(ang) * spd - 2.0,
      rot: Math.random() * Math.PI * 2,
      vRot: (Math.random() - 0.5) * 0.35,
      facing: 1,
      bounces: 1,
      life: 180 + Math.floor(Math.random() * 60)
    });
  }
}

export function updateGore(groundY, platforms = null, obstacles = null) {
  const plats = platforms || _worldPlatforms;
  const obsList = obstacles || _worldCustomObstacles;

  // Uaktualnij czas życia i alpha plam krwi (zanikanie po 5 sekundach)
  updateBloodDecals();

  for (let i = bloodMistPuffs.length - 1; i >= 0; i--) {
    const m = bloodMistPuffs[i];
    m.x += m.vx;
    m.y += m.vy;
    m.vx *= 0.90;
    m.vy *= 0.90;
    m.r += m.grow;
    m.life--;
    if (m.life <= 0) bloodMistPuffs.splice(i, 1);
  }

  while (bloodParticles.length > MAX_BLOOD_PARTICLES) {
    bloodParticles.shift();
  }

  for (let i = bloodParticles.length - 1; i >= 0; i--) {
    const p = bloodParticles[i];
    const prevX = p.x;
    const prevY = p.y;
    p.x += p.vx;
    p.y += p.vy;
    p.vy += CONFIG.GRAVITY * 0.85;
    p.vx *= 0.98;
    p.life -= p.decay;

    const segHit = findBloodSegmentHit(prevX, prevY, p.x, p.y, groundY, plats, obsList);
    if (segHit) {
      const impactSpeed = Math.hypot(p.vx, p.vy);

      // 1. Organiczny rozbryzg dopasowany do kata trafionej krawedzi z wycinkowym clampingiem
      addBloodDecal(segHit.x, segHit.y, Math.min(1.45, (p.size || 2.0) / 2.0), p.vx, segHit.platform, segHit);

      // 2. Dynamiczny rozbryzg kropel odbijajacych sie wzdluz normalnej powierzchni
      if (!p.isSplash && impactSpeed > 1.8 && Math.random() < 0.40 && bloodParticles.length < 38) {
        const splashCount = Math.min(2, Math.floor(impactSpeed * 0.4) + 1);
        for (let s = 0; s < splashCount; s++) {
          bloodParticles.push({
            x: segHit.x + segHit.nx * 2.0,
            y: segHit.y + segHit.ny * 2.0,
            vx: segHit.nx * (Math.random() * 1.6 + 0.6) + (Math.random() - 0.5) * (impactSpeed * 0.45 + 1.0),
            vy: segHit.ny * (Math.random() * 1.6 + 0.6) - Math.random() * 0.9,
            size: Math.random() * 1.4 + 1.0,
            life: 0.35,
            decay: 0.045,
            color: '#b91c1c',
            isSplash: true
          });
        }
      }

      bloodParticles.splice(i, 1);
      continue;
    }

    const hasGround = (typeof isGroundAt === 'function') ? isGroundAt(p.x) : true;
    const curArenaBp = (typeof getActiveArena === 'function') ? getActiveArena() : null;
    if (!hasGround && p.y > getGoreAbyssY(curArenaBp, groundY)) {
      bloodParticles.splice(i, 1);
      continue;
    }

    if (p.life <= 0) {
      bloodParticles.splice(i, 1);
    }
  }

  while (bloodParticles.length > MAX_BLOOD_PARTICLES) {
    bloodParticles.shift();
  }

  for (let i = headGibs.length - 1; i >= 0; i--) {
    const hg = headGibs[i];
    const prevX = hg.x;
    const prevY = hg.y;
    hg.x += hg.vx;
    hg.y += hg.vy;
    hg.vy += CONFIG.GRAVITY;
    hg.rot += hg.vRot;
    hg.vx *= 0.985;
    hg.life--;

    if (hg.sprayTimer > 0) {
      if (Math.hypot(hg.vx, hg.vy) <= 0.65) {
        hg.sprayTimer = 0;
      } else {
        hg.sprayTimer--;
        if (hg.sprayTimer % 3 === 0) {
          spawnBloodSpurt(hg.x, hg.y, -hg.vx * 0.4, -hg.vy * 0.4, 2, 0.6);
        }
      }
    }

    const curArena = (typeof getActiveArena === 'function') ? getActiveArena() : null;
    const isA3 = (curArena?.id === 'arena-3');
    let baseGroundY = groundY;
    let slope = 0;
    if (isA3 && typeof getRiverbankGroundY === 'function') {
      baseGroundY = getRiverbankGroundY(hg.x);
      slope = (getRiverbankGroundY(hg.x + 4) - getRiverbankGroundY(hg.x - 4)) / 8;
    }
    const hasGround = (typeof isGroundAt === 'function') ? isGroundAt(hg.x) : true;
    const abyssY = getGoreAbyssY(curArena, groundY);
    let floorY = (!hasGround && !isA3) ? (abyssY + 200) : (baseGroundY - hg.radius);
    let landed = false;

    if (hasGround && hg.y >= floorY) {
      landed = true;
    } else if (Array.isArray(plats)) {
      for (const plat of plats) {
        if (!plat || plat.solid === false || plat.intact === false || plat.destroyed) continue;
        if (isA3 && (plat.id === 'ground_left' || plat.id === 'ground_right' || plat.id === 'riverbank_left_oval' || plat.id === 'riverbank_right_oval' || plat.id === 'world_boundary_left' || plat.id === 'world_boundary_right')) continue;
        if (plat.isClosedPolygon || (Array.isArray(plat.polygon) && plat.polygon.length >= 3)) {
          if (Array.isArray(plat.polygon) && plat.polygon.length >= 3) {
            const r = hg.radius || 8;
            const seg = intersectSegmentWithClosedPolygon(prevX, prevY, hg.x, hg.y, plat.polygon, plat._polyBounds || null, _goreSegHit);
            if (seg) {
              hg.x = seg.hitX + seg.nx * r;
              hg.y = seg.hitY + seg.ny * r;
            }
            const hit = resolveCircleVsClosedPolygon(hg.x, hg.y, r, plat.polygon, plat._polyBounds || null, _gorePolyHit);
            if (hit) {
              hg.x += hit.nx * hit.pen;
              hg.y += hit.ny * hit.pen;
              const vn = hg.vx * hit.nx + hg.vy * hit.ny;
              if (vn < -1.2 && hg.groundBounces < 4) {
                hg.vx = (hg.vx - 1.48 * vn * hit.nx) * 0.78;
                hg.vy = (hg.vy - 1.48 * vn * hit.ny) * 0.78;
                hg.vRot *= 0.7;
                hg.groundBounces++;
                addBloodDecal(hit.hitX, hit.hitY, 1.0, hg.vx, plat);
              } else if (hit.walkable) {
                hg.vy = 0;
                hg.vx *= 0.85;
                hg.vRot = 0;
              } else if (vn < 0) {
                hg.vx -= vn * hit.nx;
                hg.vy -= vn * hit.ny;
              }
              break;
            }
          }
          continue;
        }
        if (plat.isWall) continue;
        const minX = plat.x !== undefined ? plat.x : 0;
        const maxX = minX + (plat.w || 0);
        if (hg.x >= minX && hg.x <= maxX) {
          const topY = getSurfaceYForPlatform(plat, hg.x, groundY);
          if (typeof topY === 'number' && !isNaN(topY) && hg.y >= topY - hg.radius && hg.y <= topY + 8 && hg.vy > 0) {
            floorY = topY - hg.radius;
            landed = true;
            break;
          }
        }
      }
    }

    if (landed) {
      hg.y = floorY;
      if (Math.abs(hg.vy) > 1.2 && hg.groundBounces < 4) {
        hg.vy = -hg.vy * 0.48;
        hg.vx *= 0.75;
        if (Math.abs(slope) > 0.03) {
          hg.vx += slope * 0.35;
        }
        hg.vRot *= 0.7;
        hg.groundBounces++;
        addBloodDecal(hg.x, floorY + hg.radius);
      } else {
        if (Math.abs(slope) > 0.03) {
          hg.vx += slope * 0.30;
          hg.vx *= 0.94;
          hg.vy = hg.vx * slope;
          hg.vRot = hg.vx * 0.18;
        } else {
          hg.vy = 0;
          hg.vx *= 0.85;
          hg.vRot = 0;
        }
      }
    }

    if (hg.life <= 0 || (!hasGround && hg.y > abyssY)) {
      headGibs.splice(i, 1);
    }
  }

  for (let i = bodyGibs.length - 1; i >= 0; i--) {
    const bg = bodyGibs[i];
    const prevX = bg.x;
    const prevY = bg.y;
    bg.x += bg.vx;
    bg.y += bg.vy;
    bg.vy += CONFIG.GRAVITY;
    bg.rot += bg.vRot;
    bg.vx *= 0.992;
    bg.life--;

    // Lecace szczatki po rakiecie/granacie zostawiaja smuge kropli krwi wylacznie z aktualnej pozycji szczatka
    const gibSpeed = Math.hypot(bg.vx, bg.vy);
    if (bg.arterialTrailTimer > 0) {
      if (gibSpeed <= 0.65) {
        bg.arterialTrailTimer = 0;
      } else {
        bg.arterialTrailTimer--;
        if (bg.arterialTrailTimer % 3 === 0) {
          if (bloodParticles.length >= MAX_BLOOD_PARTICLES) bloodParticles.shift();
          const jetAng = (bg.rot || 0) + (Math.random() - 0.5) * 0.6;
          bloodParticles.push({
            x: bg.x,
            y: bg.y,
            vx: bg.vx * 0.55 + Math.cos(jetAng) * 2.2,
            vy: bg.vy * 0.55 + Math.sin(jetAng) * 2.2 - 0.6,
            size: 2.0 + Math.random() * 1.5,
            life: 0.90,
            decay: 0.011,
            color: Math.random() < 0.4 ? '#b91c1c' : '#991b1b'
          });
        }
      }
    }
    if (bg.trailTimer > 0) {
      if (gibSpeed <= 0.65) {
        bg.trailTimer = 0;
      } else {
        bg.trailTimer--;
        if (bg.trailTimer % 4 === 0 && bloodParticles.length < MAX_BLOOD_PARTICLES) {
          bloodParticles.push({
            x: bg.x,
            y: bg.y,
            vx: bg.vx * 0.45 + (Math.random() - 0.5) * 1.4,
            vy: bg.vy * 0.45 + (Math.random() - 0.5) * 1.2,
            size: 1.8 + Math.random() * 1.4,
            life: 0.85,
            decay: 0.011,
            color: '#991b1b'
          });
        }
      }
    }

    // Ciagly test krawedzi (w tym skosnych poligonow ARENA_1) dla odbic i turlania szczatkow
    const gibHit = findBloodSegmentHit(prevX, prevY, bg.x, bg.y, groundY, plats, obsList);
    if (gibHit) {
      bg.x = gibHit.x + gibHit.nx * 3.5;
      bg.y = gibHit.y + gibHit.ny * 3.5;
      const vn = bg.vx * gibHit.nx + bg.vy * gibHit.ny;
      if (vn < -1.3 && bg.groundBounces < 4) {
        const bounce = 0.52;
        bg.vx = (bg.vx - (1 + bounce) * vn * gibHit.nx) * 0.78;
        bg.vy = (bg.vy - (1 + bounce) * vn * gibHit.ny) * 0.78;
        bg.vRot = (bg.vx * 0.14) + (Math.random() - 0.5) * 0.25;
        bg.groundBounces++;
        addBloodDecal(gibHit.x, gibHit.y, 0.95, bg.vx, gibHit.platform, gibHit);
      } else if (gibHit.ny < -0.5) {
        const slopeTan = -gibHit.nx / Math.max(0.35, -gibHit.ny);
        if (Math.abs(slopeTan) > 0.08) {
          bg.vx = (bg.vx + slopeTan * 0.35) * 0.95;
          bg.vy = bg.vx * slopeTan;
          bg.vRot = bg.vx * 0.18;
        } else {
          bg.vy = 0;
          bg.vx *= 0.84;
          bg.vRot *= 0.75;
        }
      }
    } else {
      if (Array.isArray(plats)) {
        for (let pi = 0; pi < plats.length; pi++) {
          const plat = plats[pi];
          if (!plat || plat.solid === false || plat.intact === false || plat.destroyed) continue;
          if (!(plat.isClosedPolygon && Array.isArray(plat.polygon) && plat.polygon.length >= 3)) continue;
          const hit = resolveCircleVsClosedPolygon(bg.x, bg.y, 4, plat.polygon, plat._polyBounds || null, _gorePolyHit);
          if (hit) {
            bg.x += hit.nx * hit.pen;
            bg.y += hit.ny * hit.pen;
            const vn = bg.vx * hit.nx + bg.vy * hit.ny;
            if (vn < -1.3 && bg.groundBounces < 4) {
              bg.vx = (bg.vx - 1.52 * vn * hit.nx) * 0.78;
              bg.vy = (bg.vy - 1.52 * vn * hit.ny) * 0.78;
              bg.vRot = (bg.vx * 0.14) + (Math.random() - 0.5) * 0.25;
              bg.groundBounces++;
            } else if (hit.walkable) {
              bg.vy = 0;
              bg.vx *= 0.84;
              bg.vRot *= 0.75;
            } else if (vn < 0) {
              bg.vx -= vn * hit.nx;
              bg.vy -= vn * hit.ny;
            }
            break;
          }
        }
      }
      const hasGround = (typeof isGroundAt === 'function') ? isGroundAt(bg.x) : true;
      const curArenaBg = (typeof getActiveArena === 'function') ? getActiveArena() : null;
      if (!hasGround && bg.y > getGoreAbyssY(curArenaBg, groundY)) {
        bodyGibs.splice(i, 1);
        continue;
      }
    }

    if (bg.life <= 0) {
      bodyGibs.splice(i, 1);
    }
  }

  for (let i = droppedWeapons.length - 1; i >= 0; i--) {
    const dw = droppedWeapons[i];
    const prevX = dw.x;
    const prevY = dw.y;
    dw.x += dw.vx;
    dw.y += dw.vy;
    dw.vy += CONFIG.GRAVITY;
    dw.rot += dw.vRot;
    dw.vx *= 0.98;
    dw.life--;

    const curArena = (typeof getActiveArena === 'function') ? getActiveArena() : null;
    const isA3 = (curArena?.id === 'arena-3');
    let baseGroundY = groundY;
    let slope = 0;
    if (isA3 && typeof getRiverbankGroundY === 'function') {
      baseGroundY = getRiverbankGroundY(dw.x);
      slope = (getRiverbankGroundY(dw.x + 4) - getRiverbankGroundY(dw.x - 4)) / 8;
    }
    const hasGround = (typeof isGroundAt === 'function') ? isGroundAt(dw.x) : true;
    const abyssY = getGoreAbyssY(curArena, groundY);
    let floorY = (!hasGround && !isA3) ? (abyssY + 200) : (baseGroundY - 4);
    let landed = false;

    if (hasGround && dw.y >= floorY) {
      landed = true;
    } else if (Array.isArray(plats)) {
      for (const plat of plats) {
        if (!plat || plat.solid === false || plat.intact === false || plat.destroyed) continue;
        if (isA3 && (plat.id === 'ground_left' || plat.id === 'ground_right' || plat.id === 'riverbank_left_oval' || plat.id === 'riverbank_right_oval' || plat.id === 'world_boundary_left' || plat.id === 'world_boundary_right')) continue;
        if (plat.isClosedPolygon || (Array.isArray(plat.polygon) && plat.polygon.length >= 3)) {
          if (Array.isArray(plat.polygon) && plat.polygon.length >= 3) {
            const seg = intersectSegmentWithClosedPolygon(prevX, prevY, dw.x, dw.y, plat.polygon, plat._polyBounds || null, _goreSegHit);
            if (seg) {
              dw.x = seg.hitX + seg.nx * 4;
              dw.y = seg.hitY + seg.ny * 4;
            }
            const hit = resolveCircleVsClosedPolygon(dw.x, dw.y, 4, plat.polygon, plat._polyBounds || null, _gorePolyHit);
            if (hit) {
              dw.x += hit.nx * hit.pen;
              dw.y += hit.ny * hit.pen;
              const vn = dw.vx * hit.nx + dw.vy * hit.ny;
              if (vn < -1.2 && dw.bounces < 3) {
                dw.vx = (dw.vx - 1.45 * vn * hit.nx) * 0.72;
                dw.vy = (dw.vy - 1.45 * vn * hit.ny) * 0.72;
                dw.vRot *= 0.6;
                dw.bounces++;
              } else if (hit.walkable) {
                dw.vy = 0;
                dw.vx *= 0.82;
                dw.vRot = 0;
              } else if (vn < 0) {
                dw.vx -= vn * hit.nx;
                dw.vy -= vn * hit.ny;
              }
              break;
            }
          }
          continue;
        }
        if (plat.isWall) continue;
        const minX = plat.x !== undefined ? plat.x : 0;
        const maxX = minX + (plat.w || 0);
        if (dw.x >= minX && dw.x <= maxX) {
          const topY = getSurfaceYForPlatform(plat, dw.x, groundY);
          if (typeof topY === 'number' && !isNaN(topY) && dw.y >= topY - 4 && dw.y <= topY + 8 && dw.vy > 0) {
            floorY = topY - 4;
            landed = true;
            break;
          }
        }
      }
    }

    if (landed) {
      dw.y = floorY;
      if (Math.abs(dw.vy) > 1.2 && dw.bounces < 3) {
        dw.vy = -dw.vy * 0.45;
        dw.vx *= 0.72;
        if (Math.abs(slope) > 0.03) {
          dw.vx += slope * 0.35;
        }
        dw.vRot *= 0.6;
        dw.bounces++;
      } else {
        if (Math.abs(slope) > 0.03) {
          dw.vx += slope * 0.30;
          dw.vx *= 0.94;
          dw.vy = dw.vx * slope;
          dw.vRot = dw.vx * 0.15;
        } else {
          dw.vy = 0;
          dw.vx *= 0.82;
          dw.vRot = 0;
        }
      }
    }

    if (dw.life <= 0 || (!hasGround && dw.y > abyssY)) {
      droppedWeapons.splice(i, 1);
    }
  }
}

// =================================================================
// FIZYKA I RENDEROWANIE ODPADAJACEJ GLOWY (severedHead)
// =================================================================
export function updateSeveredHeads(chars, groundY, platforms = null) {
  const plats = platforms || _worldPlatforms;
  for (const ch of chars) {
    const head = ch.severedHead;
    if (!head) continue;
    if (!head.onGround) {
      const prevX = head.x;
      const prevY = head.y;
      head.vy += 0.38;
      head.x += head.vx;
      head.y += head.vy;
      head.rotation += head.rotSpeed;
      const curArena = (typeof getActiveArena === 'function') ? getActiveArena() : null;
      const isA3 = (curArena?.id === 'arena-3');
      let baseGroundY = groundY;
      let slope = 0;
      if (isA3 && typeof getRiverbankGroundY === 'function') {
        baseGroundY = getRiverbankGroundY(head.x);
        slope = (getRiverbankGroundY(head.x + 4) - getRiverbankGroundY(head.x - 4)) / 8;
      }
      const hasGround = (typeof isGroundAt === 'function') ? isGroundAt(head.x) : true;
      const floorY = (!hasGround && !isA3) ? (getGoreAbyssY(curArena, groundY) + 200) : (baseGroundY - 6);
      if (hasGround && head.y >= floorY) {
        head.y = floorY;
        if (Math.abs(head.vy) > 1.2) {
          head.vy = -head.vy * 0.32;
          head.vx *= 0.78;
          if (Math.abs(slope) > 0.03) {
            head.vx += slope * 0.35;
          }
          head.rotSpeed *= 0.65;
          addBloodDecal(head.x, floorY + 6);
        } else {
          if (Math.abs(slope) > 0.03) {
            head.vx += slope * 0.32;
            head.vx *= 0.94;
            head.vy = head.vx * slope;
            head.rotSpeed = head.vx * 0.18;
            head.onGround = false;
          } else {
            head.vy = 0;
            head.onGround = true;
          }
        }
      }
      if (Array.isArray(plats)) {
        for (const plat of plats) {
          if (!plat || plat.solid === false || plat.intact === false || plat.destroyed) continue;
          if (isA3 && (plat.id === 'ground_left' || plat.id === 'ground_right' || plat.id === 'riverbank_left_oval' || plat.id === 'riverbank_right_oval' || plat.id === 'world_boundary_left' || plat.id === 'world_boundary_right')) continue;
          if (plat.isClosedPolygon || (Array.isArray(plat.polygon) && plat.polygon.length >= 3)) {
            if (Array.isArray(plat.polygon) && plat.polygon.length >= 3) {
              const seg = intersectSegmentWithClosedPolygon(prevX, prevY, head.x, head.y, plat.polygon, plat._polyBounds || null, _goreSegHit);
              if (seg) {
                head.x = seg.hitX + seg.nx * 6;
                head.y = seg.hitY + seg.ny * 6;
              }
              const hit = resolveCircleVsClosedPolygon(head.x, head.y, 6, plat.polygon, plat._polyBounds || null, _gorePolyHit);
              if (hit) {
                head.x += hit.nx * hit.pen;
                head.y += hit.ny * hit.pen;
                const vn = head.vx * hit.nx + head.vy * hit.ny;
                if (vn < 0) {
                  head.vx = (head.vx - 1.32 * vn * hit.nx) * 0.78;
                  head.vy = (head.vy - 1.32 * vn * hit.ny) * 0.78;
                  head.rotSpeed *= 0.65;
                  if (hit.walkable && Math.abs(head.vy) < 0.8) { head.vy = 0; head.onGround = true; }
                  addBloodDecal(hit.hitX, hit.hitY, 1.0, head.vx, plat);
                }
                break;
              }
            }
            continue;
          }
          if (plat.isWall) continue;
          const minX = plat.x !== undefined ? plat.x : 0;
          const maxX = minX + (plat.w || 0);
          if (head.x >= minX && head.x <= maxX) {
            const topY = getSurfaceYForPlatform(plat, head.x, groundY);
            if (typeof topY === 'number' && !isNaN(topY) && head.y >= topY - 6 && head.y <= topY + 4 && head.vy > 0) {
              head.y = topY - 6;
              head.vy = -head.vy * 0.32;
              head.vx *= 0.78;
              head.rotSpeed *= 0.65;
              if (Math.abs(head.vy) < 0.8) { head.vy = 0; head.onGround = true; }
              addBloodDecal(head.x, topY);
              break;
            }
          }
        }
      }
    } else {
      const curArena = (typeof getActiveArena === 'function') ? getActiveArena() : null;
      const isA3 = (curArena?.id === 'arena-3');
      let slope = 0;
      if (isA3 && typeof getRiverbankGroundY === 'function') {
        slope = (getRiverbankGroundY(head.x + 4) - getRiverbankGroundY(head.x - 4)) / 8;
      }
      if (Math.abs(slope) > 0.03) {
        head.onGround = false;
        head.vx += slope * 0.32;
      } else {
        head.vx *= 0.92;
        head.rotSpeed *= 0.88;
      }
    }
    head.life--;
    if (head.life <= head.fadeTimer) { head.alpha = Math.max(0, head.life / head.fadeTimer); }
    if (head.life <= 0) { ch.severedHead = null; }
  }
}

export function drawSeveredHeads(ctx, chars) {
  if (!CONFIG.GORE_ENABLED) return;
  for (const ch of chars) {
    const head = ch.severedHead;
    if (!head) continue;
    ctx.save();
    ctx.globalAlpha = Math.max(0, head.alpha);
    ctx.translate(head.x, head.y);
    ctx.rotate(head.rotation);
    ctx.scale(head.facing, 1);
    ctx.fillStyle = '#7f1d1d';
    ctx.beginPath();
    ctx.ellipse(0, 5, 4.2, 2.2, 0, 0, Math.PI * 2);
    ctx.fill();
    const vis = head.visuals;
    const faceGrad = ctx.createLinearGradient(-4.8, -6.0, 4.8, 6.0);
    faceGrad.addColorStop(0.0, (vis && vis.skinBack) ? vis.skinBack : '#de935e');
    faceGrad.addColorStop(0.5, (vis && vis.skinMid) ? vis.skinMid : '#f5b078');
    faceGrad.addColorStop(1.0, (vis && vis.skinLight) ? vis.skinLight : '#fed7aa');
    ctx.beginPath();
    ctx.ellipse(0, -1.0, 5.0, 5.8, 0, 0, Math.PI * 2);
    ctx.fillStyle = faceGrad;
    ctx.fill();
    ctx.fillStyle = '#2e160a';
    ctx.beginPath();
    ctx.arc(0, -2.5, 5.1, Math.PI * 0.85, Math.PI * 0.15, true);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.ellipse(-1.8, -1.5, 1.2, 0.9, 0, 0, Math.PI * 2);
    ctx.ellipse(2.0, -1.5, 1.2, 0.9, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#0f172a';
    ctx.beginPath();
    ctx.arc(-1.8, -1.5, 0.5, 0, Math.PI * 2);
    ctx.arc(2.0, -1.5, 0.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
}

export function drawGore(ctx) {
  if (!CONFIG.GORE_ENABLED) return;

  const camW = typeof getCanvasLogicalWidth === 'function' ? getCanvasLogicalWidth() : 1920;
  const camH = typeof getCanvasLogicalHeight === 'function' ? getCanvasLogicalHeight() : 1080;
  const zoom = camera && camera.zoom ? camera.zoom : 1;
  const viewW = camera.viewWidth || (camW / zoom);
  const viewH = camera.viewHeight || (camH / zoom);
  const margin = 70;
  const minX = camera.x - margin;
  const maxX = camera.x + viewW + margin;
  const minY = camera.y - margin;
  const maxY = camera.y + viewH + margin;

  if (bloodMistPuffs.length > 0) {
    ctx.save();
    try {
      for (let i = 0; i < bloodMistPuffs.length; i++) {
        const m = bloodMistPuffs[i];
        if (m.x + m.r < minX || m.x - m.r > maxX || m.y + m.r < minY || m.y - m.r > maxY) continue;
        const a = Math.max(0, (m.life / (m.maxLife || 18)) * 0.54);
        if (a <= 0.01) continue;
        ctx.globalAlpha = a;
        ctx.fillStyle = m.color || '#7f1d1d';
        ctx.beginPath();
        ctx.arc(m.x, m.y, m.r, 0, Math.PI * 2);
        ctx.fill();
      }
    } finally {
      ctx.restore();
    }
  }

  if (bloodParticles.length > 0) {
    ctx.save();
    try {
      // Przebieg 1: Wydluzone smugi szybkich kropel krwi wzdluz (vx, vy)
      ctx.strokeStyle = '#991b1b';
      ctx.lineWidth = 2.6;
      ctx.lineCap = 'round';
      ctx.beginPath();
      let hasStreaks = false;
      for (let i = 0; i < bloodParticles.length; i++) {
        const p = bloodParticles[i];
        if (p.x < minX || p.x > maxX || p.y < minY || p.y > maxY) continue;
        const spd = Math.hypot(p.vx, p.vy);
        if (spd > 1.2) {
          const tailLen = Math.min(18.0, spd * 1.45);
          const tailX = p.x - (p.vx / spd) * tailLen;
          const tailY = p.y - (p.vy / spd) * tailLen;
          ctx.moveTo(tailX, tailY);
          ctx.lineTo(p.x, p.y);
          hasStreaks = true;
        }
      }
      if (hasStreaks) ctx.stroke();

      // Przebieg 2: Wolne krople krwi (pojedynczy fill)
      ctx.fillStyle = '#991b1b';
      ctx.beginPath();
      let hasDrops = false;
      for (let i = 0; i < bloodParticles.length; i++) {
        const p = bloodParticles[i];
        if (p.x < minX || p.x > maxX || p.y < minY || p.y > maxY) continue;
        const spd = Math.hypot(p.vx, p.vy);
        if (spd <= 1.2) {
          const r = (p.size || 2.0) * 0.55;
          ctx.moveTo(p.x + r, p.y);
          ctx.arc(p.x, p.y, r, 0, Math.PI * 2);
          hasDrops = true;
        }
      }
      if (hasDrops) ctx.fill();
    } finally {
      ctx.restore();
    }
  }

  for (let i = 0; i < headGibs.length; i++) {
    const hg = headGibs[i];
    if (hg.x < minX || hg.x > maxX || hg.y < minY || hg.y > maxY) continue;

    ctx.save();
    ctx.translate(hg.x, hg.y);
    ctx.rotate(hg.rot);
    ctx.scale(hg.facing || 1, 1);

    const v = hg.visuals || {};
    const skinLight = v.skinLight || '#fed7aa';
    const skinMid = v.skinMid || '#f5b078';
    const skinDark = v.skinDark || '#c2410c';
    const skinBack = v.skinBack || '#de935e';

    // 1. Poszarpany kikut szyi z tętnicą i białą kością kręgosłupa
    ctx.fillStyle = '#7f1d1d';
    ctx.beginPath();
    ctx.ellipse(0, 4.8, 4.5, 2.5, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#991b1b';
    ctx.beginPath();
    ctx.ellipse(0, 4.8, 2.6, 1.4, 0, 0, Math.PI * 2);
    ctx.fill();

    // Odłamana biała kość kręgu szyjnego (Cervical Spine)
    ctx.fillStyle = '#f8fafc';
    ctx.fillRect(-1.0, 3.8, 2.0, 2.2);

    // 2. Anatomiczny owal głowy z karnacją postaci
    ctx.beginPath();
    ctx.ellipse(0, -1.0, 5.0, 5.8, 0, 0, Math.PI * 2);
    ctx.fillStyle = skinMid;
    ctx.fill();
    ctx.strokeStyle = '#09090b';
    ctx.lineWidth = 0.8;
    ctx.stroke();

    // 3. Włosy lub nakrycie głowy
    const isFemaleGib = String(v.gender || 'male').toLowerCase() === 'female';
    const rawHeadgear = String(v.headgearStyle || 'none').toLowerCase();
    const rawHair = String(v.hairStyle || (isFemaleGib ? 'ponytail' : 'none')).toLowerCase();

    if (rawHeadgear === 'beret') {
      ctx.fillStyle = v.headgearColor || '#7f1d1d';
      ctx.beginPath();
      ctx.moveTo(-5.5, -4.5);
      ctx.quadraticCurveTo(-3.0, -8.5, 3.5, -6.5);
      ctx.quadraticCurveTo(6.5, -5.0, 4.5, -2.5);
      ctx.closePath();
      ctx.fill();
    } else if (rawHeadgear === 'bandana' || rawHeadgear === 'marcus_bandana') {
      ctx.fillStyle = v.headgearColor || '#18181b';
      ctx.fillRect(-5.2, -5.5, 10.4, 3.2);
    } else if (rawHeadgear === 'balaclava') {
      ctx.fillStyle = v.headgearColor || '#18181b';
      ctx.beginPath();
      ctx.ellipse(0, -1.0, 5.2, 6.0, 0, 0, Math.PI * 2);
      ctx.fill();
      // Otwór na oczy z widoczną skórą
      ctx.fillStyle = skinMid;
      ctx.fillRect(0.2, -2.6, 4.2, 2.2);
    } else if (rawHair !== 'none' && rawHair !== 'brak' && rawHair !== 'shaved') {
      ctx.fillStyle = v.hairColor || v.hairColor0 || '#2e160a';
      ctx.beginPath();
      ctx.arc(0, -2.5, 5.2, Math.PI * 0.85, Math.PI * 0.15, true);
      ctx.fill();
      if (rawHair === 'ponytail' || rawHair === 'long_flowing') {
        ctx.beginPath();
        ctx.moveTo(-4.8, -2.5);
        ctx.quadraticCurveTo(-8.2, -0.5, -7.4, 3.4);
        ctx.quadraticCurveTo(-5.4, 1.8, -4.2, 0.2);
        ctx.closePath();
        ctx.fill();
      }
    }

    // 4. Zarost / Broda (tylko dla sylwetki męskiej)
    const rawBeard = String(v.beardStyle || v.facialHairStyle || 'clean').toLowerCase();
    if (!isFemaleGib && rawBeard !== 'clean' && rawBeard !== 'none' && rawBeard !== 'brak') {
      ctx.fillStyle = v.beardColor || v.facialHairColor || v.hairColor || '#2e160a';
      ctx.beginPath();
      ctx.arc(2.0, 1.8, 2.4, 0, Math.PI * 0.8);
      ctx.fill();
    }

    // 5. Zamknięte martwe oko w walce (krzyżyk X)
    ctx.strokeStyle = '#09090b';
    ctx.lineWidth = 1.1;
    ctx.beginPath();
    ctx.moveTo(1.2, -2.4); ctx.lineTo(3.2, -0.4);
    ctx.moveTo(3.2, -2.4); ctx.lineTo(1.2, -0.4);
    ctx.stroke();

    // Skrzepy krwi na twarzy
    ctx.fillStyle = 'rgba(153, 27, 27, 0.75)';
    ctx.beginPath();
    ctx.arc(0.5, 0.5, 1.2, 0, Math.PI * 2);
    ctx.arc(2.5, 2.5, 1.0, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();
  }

  for (let i = 0; i < bodyGibs.length; i++) {
    const bg = bodyGibs[i];
    if (bg.x < minX || bg.x > maxX || bg.y < minY || bg.y > maxY) continue;

    ctx.save();
    ctx.translate(bg.x, bg.y);
    ctx.rotate(bg.rot);
    ctx.scale(bg.facing || 1, 1);

    const v = bg.visuals || {};

    if (bg.type === 'arm') {
      // 1. Poszarpany kikut z białą kością ramienną (Humerus)
      ctx.fillStyle = '#7f1d1d';
      ctx.beginPath();
      ctx.ellipse(-5.5, 0, 2.5, 3.5, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#f8fafc';
      ctx.fillRect(-7.2, -1.0, 2.5, 2.0);

      // 2. Ramię w rękawie munduru taktycznego
      const armCol = v.torsoColor || v.armColorFront || '#334155';
      ctx.fillStyle = armCol;
      ctx.beginPath();
      if (ctx.roundRect) ctx.roundRect(-4.5, -2.8, 9.5, 5.6, 2);
      else ctx.rect(-4.5, -2.8, 9.5, 5.6);
      ctx.fill();
      ctx.strokeStyle = '#09090b';
      ctx.lineWidth = 0.8;
      ctx.stroke();

      // 3. Dłoń w taktycznej rękawicy
      const gloveCol = v.gloveColor || v.bootColor || '#18181b';
      ctx.fillStyle = gloveCol;
      ctx.beginPath();
      if (ctx.roundRect) ctx.roundRect(5.0, -2.2, 4.5, 4.4, 1.5);
      else ctx.rect(5.0, -2.2, 4.5, 4.4);
      ctx.fill();

      // Plama krwi na rękawie
      ctx.fillStyle = '#991b1b';
      ctx.fillRect(-2.5, -0.6, 4.0, 1.2);

    } else if (bg.type === 'leg') {
      // 1. Poszarpany kikut uda z białą kością udową (Femur)
      ctx.fillStyle = '#7f1d1d';
      ctx.beginPath();
      ctx.ellipse(0, -7.5, 3.8, 2.4, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#f8fafc';
      ctx.fillRect(-1.0, -9.2, 2.0, 2.5);

      // 2. Spodnie bojowe (Bojówki / Szorty taktyczne)
      const pantsCol = v.shortsColor0 || v.pantsColor || '#334155';
      ctx.fillStyle = pantsCol;
      ctx.beginPath();
      if (ctx.roundRect) ctx.roundRect(-3.2, -6.5, 6.4, 11.5, 2);
      else ctx.rect(-3.2, -6.5, 6.4, 11.5);
      ctx.fill();
      ctx.strokeStyle = '#09090b';
      ctx.lineWidth = 0.8;
      ctx.stroke();

      // 3. Ciężki but wojskowy z bieżnikiem
      const bootCol = v.bootColor || '#18181b';
      ctx.fillStyle = bootCol;
      ctx.beginPath();
      ctx.moveTo(-3.2, 5.0);
      ctx.lineTo(4.5, 5.0);
      ctx.lineTo(5.5, 9.0);
      ctx.lineTo(-3.2, 9.0);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#09090b';
      ctx.fillRect(-3.2, 8.5, 8.8, 1.5);

      // Plama krwi na spodniach
      ctx.fillStyle = '#991b1b';
      ctx.fillRect(-1.0, -3.0, 2.0, 5.0);

    } else if (bg.type === 'boot') {
      const bootCol = v.bootColor || '#18181b';
      ctx.fillStyle = bootCol;
      ctx.fillRect(-4, -2, 9, 5);
      ctx.fillStyle = '#7f1d1d';
      ctx.fillRect(-4, -4, 3, 2);
    } else {
      ctx.fillStyle = v.torsoColor || '#991b1b';
      ctx.fillRect(-5, -5, 10, 10);
      ctx.fillStyle = '#7f1d1d';
      ctx.fillRect(-5, -6, 10, 2);
    }

    ctx.restore();
  }

  for (let i = 0; i < droppedWeapons.length; i++) {
    const dw = droppedWeapons[i];
    if (dw.x < minX || dw.x > maxX || dw.y < minY || dw.y > maxY) continue;

    ctx.save();
    ctx.translate(dw.x, dw.y);
    ctx.rotate(dw.rot);
    ctx.scale(dw.facing, 1);

    if (dw.isHelmet) {
      // Strącony hełm balistyczny FAST z wizjerem i montażem NVG
      ctx.fillStyle = dw.helmetColor || '#27272a';
      ctx.strokeStyle = '#09090b';
      ctx.lineWidth = 1.0;
      ctx.beginPath();
      ctx.moveTo(-5.5, 1.5);
      ctx.lineTo(-6.8, -3.2);
      ctx.quadraticCurveTo(-6.2, -7.2, -1.0, -7.5);
      ctx.quadraticCurveTo(4.5, -7.2, 5.5, -3.0);
      ctx.lineTo(4.8, 0.2);
      ctx.quadraticCurveTo(-1.0, 0.5, -5.5, 1.5);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Szyna boczna ARC
      ctx.fillStyle = '#09090b';
      ctx.fillRect(-4.2, -2.2, 6.2, 1.5);
      // Montaż NVG shroud
      ctx.fillStyle = '#52525b';
      ctx.fillRect(4.0, -3.5, 1.4, 2.2);
    } else if (dw.isVestScrap) {
      // Odłamek zniszczonej kamizelki kuloodpornej
      ctx.fillStyle = dw.scrapColor || '#18181b';
      ctx.strokeStyle = '#09090b';
      ctx.lineWidth = 0.7;
      ctx.fillRect(-3.0, -2.0, 6.0, 4.0);
      ctx.strokeRect(-3.0, -2.0, 6.0, 4.0);
    } else if (dw.weapon && dw.weapon.id === 'AK47') {
      ctx.fillStyle = '#78350f';
      ctx.fillRect(-8, -1.5, 6, 3);
      ctx.fillStyle = '#1e293b';
      ctx.fillRect(-2, -2, 14, 4);
      ctx.fillStyle = '#334155';
      ctx.fillRect(4, 2, 4, 5);
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(12, -1, 10, 2);
    } else if (dw.weapon && dw.weapon.id === 'GLOCK') {
      ctx.fillStyle = '#18181b';
      ctx.fillRect(-2, 0, 3.5, 5.5);
      ctx.fillStyle = '#27272a';
      ctx.fillRect(-4, -2.5, 11, 2.8);
      ctx.fillStyle = '#090d16';
      ctx.fillRect(7, -1.8, 2, 1.6);
    } else if (dw.weapon) {
      ctx.fillStyle = '#3f2712';
      ctx.fillRect(-7, -1.5, 6, 3.5);
      ctx.fillStyle = '#1e293b';
      ctx.fillRect(-1, -2.5, 11, 5);
      ctx.fillStyle = '#334155';
      ctx.fillRect(10, -2, 14, 3);
    }

    ctx.restore();
  }
}

if (typeof window !== 'undefined') {
  window.bloodParticles = bloodParticles;
  window.bloodDecals = bloodDecals;
}

