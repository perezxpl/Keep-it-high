// =========================================================================
// WEAPONS/BULLETRENDERER.JS - FILMOWY SYSTEM BALISTYKI I RENDEROWANIA POCISKÓW
// Ostre igły naddźwiękowe (Sharp Supersonic Tracers), fizyczne dziury po kulach
// (Bullet Hole Decals z mikropęknięciami), szybkie iskry rykoszetowe i fale Macha.
// Całkowity brak rozmytego bluru na ścianach.
// =========================================================================

import { drawBulletCasings } from '../particles.js';
import { isTouchDevice } from '../config.js';
import { camera, getCanvasLogicalWidth, getCanvasLogicalHeight, triggerScreenShake } from '../camera.js';
import { bullets, bulletParticles, getMuzzlePosition } from './transform.js';
import { playSound } from '../audio/index.js';
import { drawSurfaceFires, drawFlamethrowerStreams } from './flamethrower.js';
import { resolveEntityCosmetics } from '../player/renderer/legendaryCosmetics.js';

/**
 * Profile balistyczne i wizualne dla poszczególnych rodzajów broni
 * Ostre, wąskie smugi igłowe o wysokiej prędkości naddźwiękowej.
 */
export const BALLISTIC_PROFILES = {
  AK47: {
    name: 'AK-47 (7.62x39mm)',
    tracerLengthMult: 0.95,
    glowWidth: 2.4,
    glowColor: 'rgba(245, 158, 11, 0.22)',
    bodyWidth: 1.5,
    bodyGradient: ['#f59e0b', '#dc2626'],
    coreWidth: 0.9,
    coreColor: '#ffffff',
    tipRadius: 1.1,
    tipColor: '#ffffff',
    holeRadius: 2.5,
    smokeChance: 0.20,
    smokeColor: 'rgba(203, 213, 225, ',
    impactSparks: 6
  },
  SHOTGUN: {
    name: 'SPAS-12 (12 Gauge Buckshot)',
    tracerLengthMult: 0.55,
    glowWidth: 1.8,
    glowColor: 'rgba(249, 115, 22, 0.25)',
    bodyWidth: 1.2,
    bodyGradient: ['#ea580c', '#991b1b'],
    coreWidth: 0.7,
    coreColor: '#ffedd5',
    tipRadius: 0.9,
    tipColor: '#fff7ed',
    holeRadius: 1.6,
    smokeChance: 0.12,
    smokeColor: 'rgba(156, 163, 175, ',
    sparkChance: 0.08,
    impactSparks: 4
  },
  SAWED_OFF: {
    name: 'Sawed-Off (12G Double Barrel)',
    tracerLengthMult: 0.50,
    glowWidth: 2.0,
    glowColor: 'rgba(239, 68, 68, 0.28)',
    bodyWidth: 1.3,
    bodyGradient: ['#f97316', '#7f1d1d'],
    coreWidth: 0.8,
    coreColor: '#fed7aa',
    tipRadius: 1.0,
    tipColor: '#ffffff',
    holeRadius: 1.8,
    smokeChance: 0.15,
    smokeColor: 'rgba(148, 163, 184, ',
    sparkChance: 0.10,
    impactSparks: 4
  },
  REVOLVER: {
    name: 'Magnum .44 Hand Cannon',
    tracerLengthMult: 1.15,
    glowWidth: 2.8,
    glowColor: 'rgba(251, 191, 36, 0.30)',
    bodyWidth: 1.8,
    bodyGradient: ['#f59e0b', '#b45309'],
    coreWidth: 1.0,
    coreColor: '#ffffff',
    tipRadius: 1.4,
    tipColor: '#ffffff',
    holeRadius: 3.2,
    shockwaveRing: true,
    smokeChance: 0.35,
    smokeColor: 'rgba(226, 232, 240, ',
    impactSparks: 9,
    impactShake: 1.6
  },
  GLOCK: {
    name: 'Glock 17 (9x19mm Parabellum)',
    tracerLengthMult: 0.70,
    glowWidth: 1.8,
    glowColor: 'rgba(250, 204, 21, 0.22)',
    bodyWidth: 1.2,
    bodyGradient: ['#facc15', '#f97316'],
    coreWidth: 0.7,
    coreColor: '#fef9c3',
    tipRadius: 0.9,
    tipColor: '#ffffff',
    holeRadius: 1.9,
    smokeChance: 0.15,
    smokeColor: 'rgba(203, 213, 225, ',
    impactSparks: 4
  },
  MINIGUN: {
    name: 'M134 Vulcan (7.62x51mm Rotary)',
    tracerLengthMult: 0.90,
    glowWidth: 2.2,
    glowColor: 'rgba(250, 204, 21, 0.24)',
    bodyWidth: 1.4,
    bodyGradient: ['#facc15', '#ea580c'],
    coreWidth: 0.85,
    coreColor: '#ffffff',
    tipRadius: 1.1,
    tipColor: '#ffffff',
    holeRadius: 2.3,
    smokeChance: 0.18,
    smokeColor: 'rgba(203, 213, 225, ',
    impactSparks: 5
  },
  SNIPER: {
    name: 'Barrett .50 BMG Anti-Material',
    tracerLengthMult: 1.65,
    glowWidth: 3.6,
    glowColor: 'rgba(56, 189, 248, 0.30)',
    midWidth: 1.8,
    midGradient: ['#38bdf8', '#0284c7'],
    coreWidth: 1.0,
    coreColor: '#ffffff',
    tipRadius: 1.6,
    tipColor: '#ffffff',
    holeRadius: 4.2,
    machCavitation: true,
    smokeChance: 0.45,
    smokeColor: 'rgba(224, 242, 254, ',
    impactSparks: 14,
    impactShake: 2.8
  }
};

const DEFAULT_PROFILE = BALLISTIC_PROFILES.AK47;

// Pula fizycznych przestrzelin / kraterów na ścianach (Bullet Hole Decals)
export const bulletHoles = [];
export const MAX_BULLET_HOLES = 20;

// Pre-renderowane szablony przestrzelin na małym offscreen canvasie (optymalizacja GPU)
let bulletHoleCanvases = null;

function initBulletHoleCanvases() {
  if (bulletHoleCanvases || typeof document === 'undefined') return;
  bulletHoleCanvases = [];
  const size = 32;
  const center = size / 2;

  for (let v = 0; v < 3; v++) {
    const c = document.createElement('canvas');
    c.width = size;
    c.height = size;
    const hctx = c.getContext('2d');
    const r = 5.0;

    // 1. Osmolenie
    hctx.fillStyle = 'rgba(15, 23, 42, 0.40)';
    hctx.beginPath();
    hctx.arc(center, center, r * 1.6, 0, Math.PI * 2);
    hctx.fill();

    // 2. Mikropęknięcia
    hctx.strokeStyle = '#020617';
    hctx.lineWidth = 0.9;
    hctx.beginPath();
    const crackCount = 4 + v;
    for (let i = 0; i < crackCount; i++) {
      const a = (Math.PI * 2 * i / crackCount) + (i % 2 === 0 ? 0.2 : -0.2);
      const startX = center + Math.cos(a) * (r * 0.85);
      const startY = center + Math.sin(a) * (r * 0.85);
      const midX = center + Math.cos(a) * (r + 4.5);
      const midY = center + Math.sin(a) * (r + 4.5);
      const bendA = a + (i % 2 === 0 ? 0.4 : -0.4);
      hctx.moveTo(startX, startY);
      hctx.lineTo(midX, midY);
      hctx.lineTo(midX + Math.cos(bendA) * 3.0, midY + Math.sin(bendA) * 3.0);
    }
    hctx.stroke();

    // 3. Wyszczerbiony brzeg wlotu
    hctx.fillStyle = '#334155';
    hctx.beginPath();
    hctx.arc(center, center, r * 1.15, 0, Math.PI * 2);
    hctx.fill();

    // 4. Czarny otwór wlotowy
    hctx.fillStyle = '#020617';
    hctx.beginPath();
    hctx.arc(center, center, r, 0, Math.PI * 2);
    hctx.fill();

    // 5. Cień
    hctx.fillStyle = '#000000';
    hctx.beginPath();
    hctx.arc(center, center + 0.5, r * 0.65, 0, Math.PI * 2);
    hctx.fill();

    bulletHoleCanvases.push(c);
  }
}

// Pule cząstek w locie (Tracer Smoke, Mach Condensation Rings & Barrel Heat Smoke)
const machRings = [];
const tracerVaporPuffs = [];
const barrelSmokePuffs = [];
const MAX_MACH_RINGS = 16;
const MAX_VAPOR_PUFFS = 20;
const MAX_BARREL_SMOKE_PC = 48;
const MAX_BARREL_SMOKE_MOBILE = 26;
let _barrelSmokeOverwriteIdx = 0;
const _heatedShooters = [];
const NON_FIREARM_IDS = new Set(['KNIFE', 'MACHETE', 'AXE', 'NANO_SABER', 'GRENADE', 'TOMAHAWK', 'FLAMETHROWER']);

function isBulletVfxMobile() {
  if (isTouchDevice) return true;
  if (typeof window === 'undefined') return false;
  return (window.innerWidth <= 1024)
    && (('ontouchstart' in window) || (typeof navigator !== 'undefined' && navigator.maxTouchPoints > 0));
}

function getMaxBarrelSmokePuffs() {
  return isBulletVfxMobile() ? MAX_BARREL_SMOKE_MOBILE : MAX_BARREL_SMOKE_PC;
}

let barrelSmokeCanvas = null;

function initBarrelSmokeCanvas() {
  if (barrelSmokeCanvas || typeof document === 'undefined') return;
  const size = 32;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const sctx = c.getContext('2d');
  const half = size / 2;
  const grad = sctx.createRadialGradient(half, half, 1, half, half, half);
  grad.addColorStop(0.0, 'rgba(130, 138, 150, 0.88)');
  grad.addColorStop(0.42, 'rgba(165, 172, 182, 0.56)');
  grad.addColorStop(0.76, 'rgba(182, 190, 200, 0.22)');
  grad.addColorStop(1.0, 'rgba(182, 190, 200, 0)');
  sctx.fillStyle = grad;
  sctx.fillRect(0, 0, size, size);
  barrelSmokeCanvas = c;
}

/**
 * Dodaje ulatujący obłoczek dymu termicznego z rozgrzanych luf broni (np. M134 Minigun)
 */
export function spawnBarrelSmoke(x, y, heat = 0.5, inheritVx = 0, driftY = 0) {
  const maxCap = getMaxBarrelSmokePuffs();
  if (barrelSmokePuffs.length > maxCap) {
    barrelSmokePuffs.length = maxCap;
    if (_barrelSmokeOverwriteIdx >= maxCap) _barrelSmokeOverwriteIdx = 0;
  }
  const hClamp = Math.max(0.1, Math.min(1.0, heat));
  // Czas zycia: ok. 28-44 klatek (0.47-0.73 s przy 60 FPS)
  const maxLife = 0.47 + Math.random() * 0.20 + hClamp * 0.08;
  const puff = {
    x: x + (Math.random() - 0.5) * 3.0,
    y: y + (Math.random() - 0.5) * 3.0,
    vx: inheritVx + (Math.random() - 0.5) * 0.36,
    vy: -(0.62 + Math.random() * 0.46 + hClamp * 0.30) + driftY,
    radius: 5.0 + Math.random() * 2.0,
    maxRadius: 13.0 + Math.random() * 4.5 + hClamp * 2.0,
    seed: Math.random() * Math.PI * 2,
    age: 0,
    life: maxLife,
    maxLife,
    baseAlpha: 0.50 + hClamp * 0.18,
    alpha: 0.45
  };
  if (barrelSmokePuffs.length < maxCap) {
    barrelSmokePuffs.push(puff);
    return;
  }
  if (_barrelSmokeOverwriteIdx >= maxCap) _barrelSmokeOverwriteIdx = 0;
  barrelSmokePuffs[_barrelSmokeOverwriteIdx] = puff;
  _barrelSmokeOverwriteIdx = (_barrelSmokeOverwriteIdx + 1) % maxCap;
}

/**
 * Wytwarza dym z nagrzanej lufy dla wszystkich broni palnych (poza bronią biala,
 * granatami, tomahawkiem, miotaczem ognia oraz minigunem, ktory ma osobne chlodzenie).
 */
export function triggerWeaponBarrelSmoke(shooter, weapon, muzzleX, muzzleY, aimAngle = 0) {
  if (!weapon || !Number.isFinite(muzzleX) || !Number.isFinite(muzzleY)) return;
  const id = String(weapon.id || '').toUpperCase();
  if (weapon.isMelee || weapon.isGrenade || weapon.isFlamethrower || NON_FIREARM_IDS.has(id)) return;
  if (id === 'MINIGUN') return;

  const isHeavy = (
    id === 'SHOTGUN' || id === 'SAWED_OFF' || id === 'SNIPER' || id === 'RPG7' || weapon.isRocket ||
    (typeof weapon.kickbackDistance === 'number' && weapon.kickbackDistance >= 4.5)
  );
  const cosA = Math.cos(aimAngle);
  const sinA = Math.sin(aimAngle);
  const baseVx = (shooter ? (shooter.vx || 0) * 0.08 : 0) + cosA * 0.38;
  const driftY = sinA * 0.16;

  if (isHeavy) {
    const count = isBulletVfxMobile() ? 2 : 3;
    for (let i = 0; i < count; i++) {
      const off = i * 5.0;
      spawnBarrelSmoke(muzzleX + cosA * off, muzzleY + sinA * off, 0.78 + Math.random() * 0.20, baseVx + cosA * (i * 0.24), driftY);
    }
    if (shooter) {
      shooter.barrelHeat = Math.min(1.0, (shooter.barrelHeat || 0) + 0.38);
    }
  } else {
    const heatInc = id === 'REVOLVER' ? 0.30 : (id === 'GLOCK' ? 0.20 : 0.24);
    const nextHeat = shooter ? Math.min(1.0, (shooter.barrelHeat || 0) + heatInc) : heatInc;
    if (shooter) {
      shooter.barrelHeat = nextHeat;
      shooter._barrelShotCounter = (shooter._barrelShotCounter || 0) + 1;
      const emitWisp = (nextHeat > 0.24 && ((shooter._barrelShotCounter % 2 === 0) || Math.random() < 0.55));
      if (emitWisp) {
        spawnBarrelSmoke(muzzleX, muzzleY, Math.max(0.45, nextHeat * 0.78), baseVx * 0.85, driftY * 0.75);
      }
    } else if (Math.random() < 0.50) {
      spawnBarrelSmoke(muzzleX, muzzleY, 0.55, baseVx * 0.85, driftY * 0.75);
    }
  }

  if (shooter && typeof shooter === 'object') {
    shooter._lastSmokeMuzzleX = muzzleX;
    shooter._lastSmokeMuzzleY = muzzleY;
    shooter._lastSmokeAngle = aimAngle;
    if (_heatedShooters.indexOf(shooter) === -1) {
      if (_heatedShooters.length >= 24) _heatedShooters.shift();
      _heatedShooters.push(shooter);
    }
  }
}

/**
 * Zwraca konfigurację balistyczną dla danego identyfikatora broni
 */
export function getBallisticProfile(weaponId) {
  if (!weaponId) return DEFAULT_PROFILE;
  const key = String(weaponId).toUpperCase();
  return BALLISTIC_PROFILES[key] || DEFAULT_PROFILE;
}

/**
 * Dodaje fizyczną dziurę po kuli na ścianie lub platformie z mikropęknięciami
 */
export function addBulletHole(x, y, nx = 0, ny = -1, weaponId = 'AK47') {
  const prof = getBallisticProfile(weaponId);
  const baseRadius = prof.holeRadius || 2.4;
  const radius = baseRadius * (0.85 + Math.random() * 0.3);

  if (bulletHoles.length >= MAX_BULLET_HOLES) {
    bulletHoles.shift();
  }

  const variant = Math.floor(Math.random() * 3);

  bulletHoles.push({
    x,
    y,
    nx,
    ny,
    radius,
    variant,
    life: 720,      // 12 sekund pełnej widoczności przy 60 fps
    maxLife: 720,
    fadeTime: 90,   // 1.5 sekundy płynnego wygaszania
    alpha: 1.0
  });
}

/**
 * Aktualizacja efektów wizualnych pocisków w locie i na ścianach (co klatkę)
 */
export function updateBulletVisuals(bulletsList, dt = 1 / 60) {
  const activeBullets = bulletsList || bullets;

  // 1. Generowanie mikro-efektów w locie dla aktywnych pocisków
  for (let i = 0; i < activeBullets.length; i++) {
    const b = activeBullets[i];
    if (!b || b.life <= 0) continue;

    const prof = getBallisticProfile(b.weaponId);
    const spd = Math.hypot(b.vx, b.vy);
    if (spd < 1.0) continue;

    // A. Ostre pierścienie fali uderzeniowej Macha (Mach Cavitation Rings)
    if (prof.machCavitation || prof.shockwaveRing) {
      b.machDistTraveled = (b.machDistTraveled || 0) + spd;
      const ringInterval = prof.machCavitation ? 45 : 60;

      if (b.machDistTraveled >= ringInterval) {
        b.machDistTraveled = 0;
        if (machRings.length >= MAX_MACH_RINGS) {
          machRings.shift();
        }
        machRings.push({
          x: b.x,
          y: b.y,
          angle: Math.atan2(b.vy, b.vx),
          radius: prof.machCavitation ? 2.5 : 2.0,
          maxRadius: prof.machCavitation ? 16.0 : 12.0,
          growthRate: prof.machCavitation ? 75.0 : 55.0,
          alpha: 0.75,
          life: 1.0,
          decay: prof.machCavitation ? 5.5 : 6.5,
          color: prof.machCavitation ? 'rgba(56, 189, 248, ' : 'rgba(251, 191, 36, '
        });
      }
    }

    // B. Subtelne, wąskie mikro-smugi dymu smugowego
    if (prof.smokeChance && Math.random() < prof.smokeChance) {
      if (tracerVaporPuffs.length >= MAX_VAPOR_PUFFS) {
        tracerVaporPuffs.shift();
      }
      const dirX = b.vx / spd;
      const dirY = b.vy / spd;
      const puffX = b.x - dirX * (Math.random() * 6 + 3);
      const puffY = b.y - dirY * (Math.random() * 6 + 3);

      tracerVaporPuffs.push({
        x: puffX,
        y: puffY,
        vx: (Math.random() - 0.5) * 0.3 - dirX * 0.15,
        vy: (Math.random() - 0.5) * 0.3 - 0.25,
        radius: Math.random() * 1.2 + 0.8,
        maxRadius: Math.random() * 3.0 + 2.2,
        growthRate: 10.0,
        alpha: 0.30,
        life: 1.0,
        decay: 6.5,
        colorPrefix: prof.smokeColor
      });
    }

    // C. Drobne żarzące się odpryski prochu (dla strzelb)
    if (prof.sparkChance && Math.random() < prof.sparkChance) {
      if (bulletParticles.length < 50) {
        const spreadAngle = Math.atan2(b.vy, b.vx) + (Math.random() - 0.5) * 0.7;
        const sparkSpd = Math.random() * 2.5 + 1.0;
        bulletParticles.push({
          prevX: b.x,
          prevY: b.y,
          x: b.x,
          y: b.y,
          vx: Math.cos(spreadAngle) * sparkSpd,
          vy: Math.sin(spreadAngle) * sparkSpd,
          size: Math.random() * 1.2 + 0.8,
          color: Math.random() < 0.6 ? '#f97316' : '#ef4444',
          life: 0.4 + Math.random() * 0.25,
          maxLife: 0.65,
          gravity: 0.20,
          friction: 0.93,
          decay: 0.08
        });
      }
    }
  }

  // 2. Aktualizacja pierścieni fali Macha
  for (let i = machRings.length - 1; i >= 0; i--) {
    const ring = machRings[i];
    ring.radius += ring.growthRate * dt;
    ring.life -= ring.decay * dt;
    ring.alpha = Math.max(0, ring.life * 0.75);
    if (ring.life <= 0 || ring.radius >= ring.maxRadius) {
      machRings.splice(i, 1);
    }
  }

  // 3. Aktualizacja mikro-dymu
  for (let i = tracerVaporPuffs.length - 1; i >= 0; i--) {
    const p = tracerVaporPuffs[i];
    p.x += p.vx;
    p.y += p.vy;
    p.radius += p.growthRate * dt;
    p.life -= p.decay * dt;
    p.alpha = Math.max(0, p.life * 0.30);
    if (p.life <= 0 || p.radius >= p.maxRadius) {
      tracerVaporPuffs.splice(i, 1);
    }
  }

  // 3b. Chlodzenie nagrzanych luf wszystkich broni palnych (poza minigunem)
  for (let i = _heatedShooters.length - 1; i >= 0; i--) {
    const sh = _heatedShooters[i];
    if (!sh || sh.isDead) {
      if (sh) { sh.barrelHeat = 0; sh._barrelSmokeTick = 0; }
      const lastS = _heatedShooters.length - 1;
      if (i !== lastS) _heatedShooters[i] = _heatedShooters[lastS];
      _heatedShooters.pop();
      continue;
    }
    sh.barrelHeat = Math.max(0, (sh.barrelHeat || 0) - dt * 0.26);
    if (sh.barrelHeat <= 0.02) {
      sh.barrelHeat = 0;
      sh._barrelSmokeTick = 0;
      const lastS = _heatedShooters.length - 1;
      if (i !== lastS) _heatedShooters[i] = _heatedShooters[lastS];
      _heatedShooters.pop();
      continue;
    }
    if (sh.barrelHeat > 0.24 && !sh.isHolstered && !(sh.throwAnim && sh.throwAnim.active)) {
      const wep = sh.currentWeapon;
      const wepId = wep ? String(wep.id || '').toUpperCase() : '';
      if (wep && wepId !== 'MINIGUN' && !wep.isMelee && !wep.isGrenade && !wep.isFlamethrower && !NON_FIREARM_IDS.has(wepId)) {
        sh._barrelSmokeTick = (sh._barrelSmokeTick || 0) + 1;
        if (sh._barrelSmokeTick >= 5) {
          sh._barrelSmokeTick = 0;
          const m = typeof getMuzzlePosition === 'function' ? getMuzzlePosition(sh, wep) : null;
          const mx = (m && Number.isFinite(m.muzzleX)) ? m.muzzleX : sh._lastSmokeMuzzleX;
          const my = (m && Number.isFinite(m.muzzleY)) ? m.muzzleY : sh._lastSmokeMuzzleY;
          if (Number.isFinite(mx) && Number.isFinite(my)) {
            spawnBarrelSmoke(mx, my, Math.max(0.42, sh.barrelHeat * 0.75), (sh.vx || 0) * 0.08);
          }
        }
      }
    }
  }

  // 3c. Aktualizacja ulatującego dymu z nagrzanych luf
  for (let i = barrelSmokePuffs.length - 1; i >= 0; i--) {
    const s = barrelSmokePuffs[i];
    s.age += dt;
    s.life -= dt;
    if (s.life <= 0) {
      const lastP = barrelSmokePuffs.length - 1;
      if (i !== lastP) barrelSmokePuffs[i] = barrelSmokePuffs[lastP];
      barrelSmokePuffs.pop();
      continue;
    }
    const progress = Math.min(1, s.age / (s.maxLife || 1));
    s.vx *= 0.97;
    s.vy = Math.max(-1.6, s.vy - 0.45 * dt);
    s.x += s.vx + Math.sin(s.age * 5.2 + s.seed) * 0.24;
    s.y += s.vy;
    s.radius += (s.maxRadius - s.radius) * Math.min(1, dt * 3.8);
    const fadeIn = Math.min(1.0, progress / 0.12);
    const fadeOut = Math.pow(1.0 - progress, 1.35);
    s.alpha = Math.max(0, s.baseAlpha * fadeIn * fadeOut);
  }

  // 4. Aktualizacja dziur po kulach (wygaszanie najstarszych)
  for (let i = bulletHoles.length - 1; i >= 0; i--) {
    const h = bulletHoles[i];
    h.life--;
    if (h.life <= h.fadeTime) {
      h.alpha = Math.max(0, h.life / h.fadeTime);
    }
    if (h.life <= 0) {
      bulletHoles.splice(i, 1);
    }
  }
}

/**
 * Spawnuje fizyczne uderzenie pocisku: ostra dziura po kuli + szybkie iskry rykoszetowe
 * ZERO rozmytego światła ani plam bluru na ścianach!
 */
export function spawnImpactVisuals(hitX, hitY, nx = 0, ny = -1, weaponId = 'AK47') {
  const prof = getBallisticProfile(weaponId);

  // 1. Fizyczna, ostra dziura po kuli (Bullet Hole Decal)
  addBulletHole(hitX, hitY, nx, ny, weaponId);
  playSound('hit_ricochet', { x: hitX, y: hitY });

  // 2. Szybkie, ostre iskry rykoszetowe (Motion-stretched Sparks) odbijające się od powierzchni
  const isShotgun = weaponId === 'SHOTGUN' || weaponId === 'SAWED_OFF';
  const sparkCount = isShotgun ? Math.min(2, prof.impactSparks || 2) : (prof.impactSparks || 5);
  const baseAngle = Math.atan2(ny, nx);

  if (bulletParticles.length > 50) {
    bulletParticles.splice(0, bulletParticles.length - 42);
  }

  for (let i = 0; i < sparkCount; i++) {
    const spread = (Math.random() - 0.5) * (Math.PI * 0.65);
    const angle = baseAngle + spread;
    const speed = Math.random() * 6.2 + 2.8;
    const initialLife = 0.35 + Math.random() * 0.25; // Szybkie wygasanie ~0.3s

    bulletParticles.push({
      prevX: hitX,
      prevY: hitY,
      x: hitX,
      y: hitY,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed,
      size: Math.random() * 1.6 + 1.0,
      color: Math.random() < 0.65 ? '#facc15' : (Math.random() < 0.85 ? '#fb923c' : '#ffffff'),
      life: initialLife,
      maxLife: initialLife,
      gravity: 0.26,
      friction: 0.92,
      decay: 0.065
    });
  }

  // 3. Wstrząs ekranu dla potężnych kalibrów (Magnum, Snajperka)
  if (prof.impactShake) {
    triggerScreenShake(prof.impactShake);
  }
}

/**
 * Rysuje fizyczne dziury po kulach (Bullet Holes) na ścianach i przeszkodach
 */
function drawBulletHoles(ctx, minX, maxX, minY, maxY) {
  if (bulletHoles.length === 0) return;
  initBulletHoleCanvases();
  if (!bulletHoleCanvases) return;

  let currentAlpha = 1.0;
  ctx.save();
  ctx.globalAlpha = 1.0;

  for (let i = 0; i < bulletHoles.length; i++) {
    const h = bulletHoles[i];
    if (h.x < minX || h.x > maxX || h.y < minY || h.y > maxY) continue;
    if (h.alpha <= 0.02) continue;

    if (Math.abs(currentAlpha - h.alpha) > 0.03) {
      ctx.globalAlpha = h.alpha;
      currentAlpha = h.alpha;
    }

    const cvs = bulletHoleCanvases[(h.variant || 0) % bulletHoleCanvases.length];
    const drawSize = (h.radius / 5.0) * 32;
    ctx.drawImage(cvs, h.x - drawSize * 0.5, h.y - drawSize * 0.5, drawSize, drawSize);
  }

  ctx.restore();
}

/**
 * Rysuje pierścienie fali naddźwiękowej Macha (Mach Cavitation Rings)
 */
function drawMachRings(ctx, minX, maxX, minY, maxY) {
  if (machRings.length === 0) return;

  for (let i = 0; i < machRings.length; i++) {
    const ring = machRings[i];
    if (ring.x < minX || ring.x > maxX || ring.y < minY || ring.y > maxY) continue;
    if (ring.alpha <= 0.02) continue;

    ctx.save();
    ctx.translate(ring.x, ring.y);
    ctx.rotate(ring.angle);

    ctx.beginPath();
    ctx.ellipse(0, 0, ring.radius * 0.30, ring.radius, 0, 0, Math.PI * 2);
    ctx.strokeStyle = ring.color + ring.alpha.toFixed(3) + ')';
    ctx.lineWidth = Math.max(0.7, 1.2 * (ring.alpha / 0.75));
    ctx.stroke();

    ctx.restore();
  }
}

/**
 * Rysuje mikro-dym wzdłuż trajektorii pocisków smugowych
 */
function drawTracerSmoke(ctx, minX, maxX, minY, maxY) {
  if (tracerVaporPuffs.length === 0) return;

  for (let i = 0; i < tracerVaporPuffs.length; i++) {
    const p = tracerVaporPuffs[i];
    if (p.x < minX || p.x > maxX || p.y < minY || p.y > maxY) continue;
    if (p.alpha <= 0.02) continue;

    ctx.fillStyle = p.colorPrefix + p.alpha.toFixed(3) + ')';
    ctx.beginPath();
    ctx.arc(p.x, p.y, p.radius, 0, Math.PI * 2);
    ctx.fill();
  }
}

/**
 * Rysuje ulatujące smugi dymu z rozgrzanych luf broni (po zakończeniu ognia)
 */
export function drawBarrelSmoke(ctx) {
  if (!ctx || barrelSmokePuffs.length === 0) return;
  initBarrelSmokeCanvas();

  const camW = typeof getCanvasLogicalWidth === 'function' ? getCanvasLogicalWidth() : 1920;
  const camH = typeof getCanvasLogicalHeight === 'function' ? getCanvasLogicalHeight() : 1080;
  const zoom = camera && camera.zoom ? camera.zoom : 1;
  const viewW = camera.viewWidth || (camW / zoom);
  const viewH = camera.viewHeight || (camH / zoom);
  const margin = 80;
  const minX = camera.x - margin;
  const maxX = camera.x + viewW + margin;
  const minY = camera.y - margin;
  const maxY = camera.y + viewH + margin;

  ctx.save();
  for (let i = 0; i < barrelSmokePuffs.length; i++) {
    const s = barrelSmokePuffs[i];
    if (s.alpha <= 0.015) continue;
    if (s.x < minX || s.x > maxX || s.y < minY || s.y > maxY) continue;

    ctx.globalAlpha = s.alpha;
    const r = s.radius;
    if (barrelSmokeCanvas) {
      ctx.drawImage(barrelSmokeCanvas, s.x - r, s.y - r, r * 2, r * 2);
    } else {
      ctx.fillStyle = 'rgba(203, 213, 225, 0.45)';
      ctx.beginPath();
      ctx.arc(s.x, s.y, r * 0.7, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.restore();
}

/**
 * Rysuje ostre iskry rykoszetowe z rozciąganiem wzdłuż wektora ruchu (zoptymalizowany batching)
 */
function drawBulletSparks(ctx, minX, maxX, minY, maxY) {
  if (bulletParticles.length === 0) return;

  ctx.save();
  ctx.lineCap = 'round';

  // Grupowanie iskier według koloru dla batched stroke (eliminacja 120x save/restore na klatkę)
  const sparkBatches = new Map();

  for (let i = 0; i < bulletParticles.length; i++) {
    const p = bulletParticles[i];
    if (p.x < minX || p.x > maxX || p.y < minY || p.y > maxY) continue;

    const progress = Math.max(0, Math.min(1, p.life / (p.maxLife || 1.0)));
    if (progress <= 0.02) continue;

    const color = p.color || '#facc15';
    let batch = sparkBatches.get(color);
    if (!batch) {
      batch = [];
      sparkBatches.set(color, batch);
    }
    batch.push(p);
  }

  // Rysowanie batched dla każdego koloru
  for (const [color, particles] of sparkBatches.entries()) {
    ctx.strokeStyle = color;
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    for (let i = 0; i < particles.length; i++) {
      const p = particles[i];
      const spd = Math.hypot(p.vx, p.vy);
      if (spd > 0.8) {
        const streakLen = Math.min(12, spd * 1.35);
        const dirX = p.vx / spd;
        const dirY = p.vy / spd;
        ctx.moveTo(p.x - dirX * streakLen, p.y - dirY * streakLen);
        ctx.lineTo(p.x, p.y);
      } else {
        ctx.moveTo(p.x - 0.5, p.y);
        ctx.lineTo(p.x + 0.5, p.y);
      }
    }
    ctx.stroke();
  }

  // Opcjonalny biały wierzchołek dla iskier o wysokiej energii w jednej ścieżce
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 0.8;
  ctx.beginPath();
  let hasWhiteHot = false;
  for (let i = 0; i < bulletParticles.length; i++) {
    const p = bulletParticles[i];
    if (p.x < minX || p.x > maxX || p.y < minY || p.y > maxY) continue;
    const progress = Math.max(0, Math.min(1, p.life / (p.maxLife || 1.0)));
    if (progress <= 0.35 || p.color === '#94a3b8' || p.color === '#64748b') continue;

    const spd = Math.hypot(p.vx, p.vy);
    if (spd > 0.8) {
      hasWhiteHot = true;
      const streakLen = Math.min(12, spd * 1.35);
      const dirX = p.vx / spd;
      const dirY = p.vy / spd;
      ctx.moveTo(p.x - dirX * Math.min(streakLen * 0.45, 2.8), p.y - dirY * Math.min(streakLen * 0.45, 2.8));
      ctx.lineTo(p.x, p.y);
    }
  }
  if (hasWhiteHot) {
    ctx.stroke();
  }

  ctx.restore();
}

/**
 * Główna procedura renderowania pocisków, przestrzelin i efektów balistycznych
 */
export function drawBullets(ctx) {
  if (!ctx) return;

  // 1. Wyrzucone łuski broni
  drawBulletCasings(ctx);

  const camW = typeof getCanvasLogicalWidth === 'function' ? getCanvasLogicalWidth() : 1920;
  const camH = typeof getCanvasLogicalHeight === 'function' ? getCanvasLogicalHeight() : 1080;
  const zoom = camera && camera.zoom ? camera.zoom : 1;
  const viewW = camera.viewWidth || (camW / zoom);
  const viewH = camera.viewHeight || (camH / zoom);
  const margin = 80;
  const minX = camera.x - margin;
  const maxX = camera.x + viewW + margin;
  const minY = camera.y - margin;
  const maxY = camera.y + viewH + margin;

  // 2. Fizyczne przestrzeliny na ścianach (Bullet Holes / Decals)
  drawBulletHoles(ctx, minX, maxX, minY, maxY);

  // 2b. Rozlany ogień na powierzchniach areny (Surface Fires / Napalm Puddles)
  drawSurfaceFires(ctx, camera);

  // 3. Pierścienie fali Macha i mikro-dym
  drawMachRings(ctx, minX, maxX, minY, maxY);
  drawTracerSmoke(ctx, minX, maxX, minY, maxY);

  // 4. Ostre iskry rykoszetowe (Motion-stretched Sparks)
  drawBulletSparks(ctx, minX, maxX, minY, maxY);

  // 4b. Strumień płomieni miotacza ognia w locie (Flame Streams)
  drawFlamethrowerStreams(ctx, camera);

  // 5. Smukle, szpiczaste igly predkosci (4-punktowe wielokaty, 100% GPU-safe, source-over)
  const activeBullets = bullets;
  if (!activeBullets || activeBullets.length === 0) return;

  const zoomScale = Math.min(1.22, Math.max(1, 0.85 / Math.max(0.45, zoom)));
  const outlineColor = 'rgba(15, 18, 26, 0.78)';
  const airWakeColor = 'rgba(18, 24, 34, 0.24)';

  ctx.save();
  try {
    ctx.lineJoin = 'miter';
    ctx.lineCap = 'butt';

    for (let i = 0; i < activeBullets.length; i++) {
      const b = activeBullets[i];
      if (b.x < minX || b.x > maxX || b.y < minY || b.y > maxY) continue;

      const spd = Math.hypot(b.vx, b.vy);
      if (spd < 0.1) continue;

      const dirX = b.vx / spd;
      const dirY = b.vy / spd;
      const perpX = -dirY;
      const perpY = dirX;
      const wId = b.weaponId || 'AK47';
      const isSniper = !!(b.isSniper || wId === 'SNIPER');
      const isShotgun = (wId === 'SHOTGUN' || wId === 'SAWED_OFF');
      const isPistol = (wId === 'GLOCK');
      const isRevolver = (wId === 'REVOLVER');

      // Smukla polowa szerokosci i dlugosc igly zalezna od klasy broni
      let halfW;
      let needleLen;
      if (isSniper) {
        halfW = 1.7 * zoomScale;
        needleLen = Math.max(85, Math.min(120, spd * 1.35));
      } else if (isShotgun) {
        halfW = 1.05 * zoomScale;
        needleLen = Math.max(20, Math.min(30, spd * 0.78));
      } else if (isPistol) {
        halfW = 1.2 * zoomScale;
        needleLen = Math.max(34, Math.min(46, spd * 0.88));
      } else if (isRevolver) {
        halfW = 1.4 * zoomScale;
        needleLen = Math.max(42, Math.min(54, spd * 0.90));
      } else {
        halfW = 1.3 * zoomScale;
        needleLen = Math.max(46, Math.min(64, spd * 1.35));
      }

      const isGoldenTracer = !!(b.tracerSkin === 'golden_tracers' || (b.shooter && resolveEntityCosmetics(b.shooter).tracerSkin === 'golden_tracers'));
      if (isGoldenTracer) {
        halfW *= 1.18;
        needleLen *= 1.16;
      }

      const tipX = b.x;
      const tipY = b.y;
      const shDist = needleLen * 0.20;
      const shX = tipX - dirX * shDist;
      const shY = tipY - dirY * shDist;
      const tailX = tipX - dirX * needleLen;
      const tailY = tipY - dirY * needleLen;

      // Warstwa 1: Ultra-cienka smuga rozcinanego powietrza za ogonem igly (air-wake)
      ctx.strokeStyle = isGoldenTracer ? 'rgba(250, 204, 21, 0.46)' : airWakeColor;
      ctx.lineWidth = isGoldenTracer ? 1.65 : 1.0;
      ctx.beginPath();
      ctx.moveTo(tipX - dirX * (needleLen * 0.78), tipY - dirY * (needleLen * 0.78));
      ctx.lineTo(tipX - dirX * (needleLen * (isGoldenTracer ? 1.85 : 1.55)), tipY - dirY * (needleLen * (isGoldenTracer ? 1.85 : 1.55)));
      ctx.stroke();

      // Warstwa 2: Ostry 4-punktowy wielokat igly (czubek 0 px -> bark 20% -> ogon 0 px)
      const bodyColor = isGoldenTracer
        ? '#f5c451'
        : (b.color || (isSniper ? '#0284c7' : (isShotgun ? '#ea580c' : '#f97316')));
      ctx.fillStyle = bodyColor;
      ctx.beginPath();
      ctx.moveTo(tipX, tipY);
      ctx.lineTo(shX + perpX * halfW, shY + perpY * halfW);
      ctx.lineTo(tailX, tailY);
      ctx.lineTo(shX - perpX * halfW, shY - perpY * halfW);
      ctx.closePath();
      ctx.fill();

      // Warstwa 3: Cienki, ostry kontur miter wycinajacy igle z jasnych chmur
      ctx.strokeStyle = isGoldenTracer ? 'rgba(113, 63, 18, 0.88)' : outlineColor;
      ctx.lineWidth = isSniper ? 1.25 : 1.1;
      ctx.stroke();

      // Wewnetrzna, jeszcze wezsza igla goracego rdzenia w przedniej polowie grotu
      const coreLen = needleLen * (isGoldenTracer ? 0.62 : 0.54);
      const coreShDist = coreLen * 0.26;
      const coreHalfW = halfW * 0.48;
      const coreShX = tipX - dirX * coreShDist;
      const coreShY = tipY - dirY * coreShDist;
      ctx.fillStyle = isGoldenTracer ? '#fffdf2' : (isSniper ? '#f0f9ff' : '#fffbeb');
      ctx.beginPath();
      ctx.moveTo(tipX - dirX * 0.8, tipY - dirY * 0.8);
      ctx.lineTo(coreShX + perpX * coreHalfW, coreShY + perpY * coreHalfW);
      ctx.lineTo(tipX - dirX * coreLen, tipY - dirY * coreLen);
      ctx.lineTo(coreShX - perpX * coreHalfW, coreShY - perpY * coreHalfW);
      ctx.closePath();
      ctx.fill();

      if (isGoldenTracer) {
        // Zloty blysk 4-ramienny na grocie pocisku (zero shadowBlur)
        const gs = 3.6 * zoomScale;
        ctx.fillStyle = '#fffbeb';
        ctx.beginPath();
        ctx.moveTo(tipX, tipY - gs);
        ctx.lineTo(tipX + gs * 0.3, tipY - gs * 0.3);
        ctx.lineTo(tipX + gs, tipY);
        ctx.lineTo(tipX + gs * 0.3, tipY + gs * 0.3);
        ctx.lineTo(tipX, tipY + gs);
        ctx.lineTo(tipX - gs * 0.3, tipY + gs * 0.3);
        ctx.lineTo(tipX - gs, tipY);
        ctx.lineTo(tipX - gs * 0.3, tipY - gs * 0.3);
        ctx.closePath();
        ctx.fill();
      }
    }
  } finally {
    ctx.restore();
  }
}

export function clearBulletRendererEffects() {
  bulletHoles.length = 0;
  machRings.length = 0;
  tracerVaporPuffs.length = 0;
  barrelSmokePuffs.length = 0;
  _barrelSmokeOverwriteIdx = 0;
  for (let i = 0; i < _heatedShooters.length; i++) {
    const sh = _heatedShooters[i];
    if (sh) {
      sh.barrelHeat = 0;
      sh._barrelSmokeTick = 0;
      sh._barrelShotCounter = 0;
    }
  }
  _heatedShooters.length = 0;
}
if (typeof window !== 'undefined') {
  window.clearBulletRendererEffects = clearBulletRendererEffects;
}
