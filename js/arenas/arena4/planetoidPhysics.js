// =========================================================================
// ARENAS/ARENA4/PLANETOIDPHYSICS.JS - BEZALOKACYJNA FIZYKA OBROTU PLANETOID
// Obraca wielokaty w miejscu (0 alokacji), aktualizuje _polyBounds i AABB,
// symuluje ciezka bezwladnosc katowa (rozpedzanie/hamowanie/powrot z masa),
// wypycha postacie i beczki (anty-zaklinowanie), ratuje boty jetpackiem
// i gasi/zrzuca wiszacy ogien. ZERO strumieni wypychajacych.
// Czysty modul DAG (importuje tylko layout + moduly-liscie). ZERO EMOJIS.
// =========================================================================

import {
  ARENA_4_PLANETOID_DEFS,
  ARENA_4_PLATFORMS,
  ARENA_4_WORLD_W,
  ARENA_4_WORLD_H
} from './layout.js';
import {
  resolveAABBvsClosedPolygon,
  resolveCircleVsClosedPolygon
} from '../../obstacles/polygonCollision.js';
import { spawnFireEdgeDrip } from '../../hazards/fireSurface.js';
import { getOrbitalEngineHooks } from '../../killstreaks/arenaSpecialBridge.js';
import { getPlayerColliderHeight } from '../../player/postureClearance.js';

const _polyHitScratch = {
  hit: false, t: 0, x: 0, y: 0, hitX: 0, hitY: 0, nx: 0, ny: 0, edgeIndex: -1, walkable: false
};
const _mtvOptsScratch = { vy: 0, prevBottom: 0, prevX: 0, prevY: 0 };

function createPlanetoidRuntimeState(def) {
  const plats = [];
  for (let i = 0; i < ARENA_4_PLATFORMS.length; i++) {
    const p = ARENA_4_PLATFORMS[i];
    if (p && p.planetoidId === def.id) {
      plats.push(p);
    }
  }
  return {
    id: def.id,
    def,
    cx: def.cx,
    cy: def.cy,
    radius: def.radius,
    angle: 0,
    prevAngle: 0,
    omega: 0,
    angularVelocity: 0,
    angularAccelCurrent: 0,
    torqueRumble: 0,
    spinThrustLevel: 0,
    isBrakingSpin: false,
    spinInput: 0,
    cos: 1,
    sin: 0,
    isControlled: false,
    returning: false,
    terminalX: def.cx + def.terminal.localX,
    terminalY: def.cy + def.terminal.localY,
    turretX: def.cx + def.turret.localX,
    turretY: def.cy + def.turret.localY,
    turretRelAngle: 0,
    turretRelVel: 0,
    turretWorldAngle: def.turret.baseAngle,
    turretRecoil: 0,
    recoilL: 0,
    recoilR: 0,
    barrelHeatL: 0,
    barrelHeatR: 0,
    lastFiredBarrel: 0,
    mortarRecoil: 0,
    mortarSmokeTimer: 0,
    mortarHeat: 0,
    railRecoil: 0,
    railHeat: 0,
    plasmaPhase: 'IDLE',
    plasmaChargeTimer: 0,
    plasmaChargeStage: 0,
    plasmaBeamTimer: 0,
    plasmaBeamElapsed: 0,
    plasmaCooldownTimer: 0,
    plasmaHeat: 0,
    plasmaAudioTimer: 0,
    plasmaLastSegSfx: 0,
    plasmaFxAccum: 0,
    plasmaShakeTimer: 0,
    muzzleFlashTimer: 0,
    muzzleFlashMax: 0.08,
    terminalPulseTimer: 0,
    localPlayerNearTerminal: false,
    chargeRatio: 0,
    platforms: plats
  };
}

export const planetoidStates = [
  createPlanetoidRuntimeState(ARENA_4_PLANETOID_DEFS[0]),
  createPlanetoidRuntimeState(ARENA_4_PLANETOID_DEFS[1]),
  createPlanetoidRuntimeState(ARENA_4_PLANETOID_DEFS[2])
];

export function getPlanetoidStateById(id) {
  for (let i = 0; i < planetoidStates.length; i++) {
    if (planetoidStates[i].id === id) return planetoidStates[i];
  }
  return null;
}

export function normalizeAngleDelta(a) {
  let d = a;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  return d;
}

/**
 * Bezalokacyjna rotacja wszystkich wielokatow i punktow kotwicznych planetoidy w miejscu.
 * Aktualizuje pt.x/pt.y, plat._polyBounds, plat.x/y/w/h oraz plat.surfacePoints.
 */
export function applyPlanetoidRotationInPlace(ps) {
  const c = Math.cos(ps.angle);
  const s = Math.sin(ps.angle);
  ps.cos = c;
  ps.sin = s;

  const cx = ps.cx;
  const cy = ps.cy;
  const def = ps.def;

  ps.terminalX = cx + def.terminal.localX * c - def.terminal.localY * s;
  ps.terminalY = cy + def.terminal.localX * s + def.terminal.localY * c;

  ps.turretX = cx + def.turret.localX * c - def.turret.localY * s;
  ps.turretY = cy + def.turret.localX * s + def.turret.localY * c;
  ps.turretWorldAngle = def.turret.baseAngle + ps.angle + ps.turretRelAngle;

  const plats = ps.platforms;
  for (let i = 0; i < plats.length; i++) {
    const plat = plats[i];
    if (plat.isClosedPolygon && Array.isArray(plat.polygon)) {
      const poly = plat.polygon;
      let minX = Infinity;
      let maxX = -Infinity;
      let minY = Infinity;
      let maxY = -Infinity;
      for (let v = 0; v < poly.length; v++) {
        const pt = poly[v];
        const wx = cx + pt.localX * c - pt.localY * s;
        const wy = cy + pt.localX * s + pt.localY * c;
        pt.x = wx;
        pt.y = wy;
        if (wx < minX) minX = wx;
        if (wx > maxX) maxX = wx;
        if (wy < minY) minY = wy;
        if (wy > maxY) maxY = wy;
      }
      const b = plat._polyBounds;
      if (b) {
        b.minX = minX;
        b.maxX = maxX;
        b.minY = minY;
        b.maxY = maxY;
      }
      plat._minX = minX;
      plat._maxX = maxX;
      plat._minY = minY;
      plat._maxY = maxY;
      const w = maxX - minX;
      const h = maxY - minY;
      plat.x = minX;
      plat.y = minY;
      plat.w = w;
      plat.h = h;
      plat.width = w;
      plat.height = h;

      if (Array.isArray(plat.surfacePoints)) {
        for (let sp = 0; sp < plat.surfacePoints.length; sp++) {
          const spt = plat.surfacePoints[sp];
          spt.x = cx + spt.localX * c - spt.localY * s;
          spt.y = cy + spt.localX * s + spt.localY * c;
        }
      }
    } else if (plat.isOrbitalGrate && Array.isArray(plat.surfacePoints) && plat.surfacePoints.length >= 2) {
      const p0 = plat.surfacePoints[0];
      const p1 = plat.surfacePoints[1];
      const x0 = cx + p0.localX * c - p0.localY * s;
      const y0 = cy + p0.localX * s + p0.localY * c;
      const x1 = cx + p1.localX * c - p1.localY * s;
      const y1 = cy + p1.localX * s + p1.localY * c;
      // Utrzymaj kolejnosc lewy -> prawy dla getPlatformSurfaceY
      if (x0 <= x1) {
        p0.x = x0; p0.y = y0;
        p1.x = x1; p1.y = y1;
      } else {
        p0.x = x1; p0.y = y1;
        p1.x = x0; p1.y = y0;
      }
      const minX = p0.x;
      const maxX = p1.x;
      const minY = p0.y < p1.y ? p0.y : p1.y;
      const maxY = p0.y > p1.y ? p0.y : p1.y;
      plat.x = minX;
      plat.y = minY;
      plat.w = Math.max(8, maxX - minX);
      plat.h = Math.max(18, (maxY - minY) + 18);
      plat.width = plat.w;
      plat.height = plat.h;
      plat.startY = p0.y;
      plat.endY = p1.y;
      // Jesli kratownica obroci sie niemal do pionu, przestaje byc podloga (gracze spadaja w dol)
      plat.solid = Math.abs(c) >= 0.52;
    }
  }
}

export function resetAllPlanetoidPhysics() {
  for (let i = 0; i < planetoidStates.length; i++) {
    const ps = planetoidStates[i];
    ps.angle = 0;
    ps.prevAngle = 0;
    ps.omega = 0;
    ps.angularVelocity = 0;
    ps.angularAccelCurrent = 0;
    ps.torqueRumble = 0;
    ps.spinThrustLevel = 0;
    ps.isBrakingSpin = false;
    ps.spinInput = 0;
    ps.isControlled = false;
    ps.returning = false;
    ps.turretRelAngle = 0;
    ps.turretRelVel = 0;
    ps.turretRecoil = 0;
    ps.recoilL = 0;
    ps.recoilR = 0;
    ps.barrelHeatL = 0;
    ps.barrelHeatR = 0;
    ps.lastFiredBarrel = 0;
    ps.mortarRecoil = 0;
    ps.mortarSmokeTimer = 0;
    ps.mortarHeat = 0;
    ps.railRecoil = 0;
    ps.railHeat = 0;
    ps.plasmaPhase = 'IDLE';
    ps.plasmaChargeTimer = 0;
    ps.plasmaChargeStage = 0;
    ps.plasmaBeamTimer = 0;
    ps.plasmaBeamElapsed = 0;
    ps.plasmaCooldownTimer = 0;
    ps.plasmaHeat = 0;
    ps.plasmaAudioTimer = 0;
    ps.plasmaLastSegSfx = 0;
    ps.plasmaFxAccum = 0;
    ps.plasmaShakeTimer = 0;
    ps.muzzleFlashTimer = 0;
    ps.muzzleFlashMax = 0.08;
    ps.terminalPulseTimer = 0;
    ps.localPlayerNearTerminal = false;
    ps.chargeRatio = 0;
    applyPlanetoidRotationInPlace(ps);
  }
}

function getActiveBarrelsList() {
  const hooks = getOrbitalEngineHooks();
  if (hooks && typeof hooks.getActiveBarrels === 'function') {
    const list = hooks.getActiveBarrels();
    if (Array.isArray(list)) return list;
  }
  if (typeof window !== 'undefined' && Array.isArray(window.hazardsBarrels)) {
    return window.hazardsBarrels;
  }
  return null;
}

function getActiveSurfaceFiresList() {
  const hooks = getOrbitalEngineHooks();
  if (hooks && typeof hooks.getActiveSurfaceFires === 'function') {
    const list = hooks.getActiveSurfaceFires();
    if (Array.isArray(list)) return list;
  }
  return null;
}

function isEntityPinnedOperator(entity, pinnedOperator) {
  return !!(entity && pinnedOperator && entity === pinnedOperator);
}

/**
 * Aktualizuje interakcje postaci z obracajaca sie planetoida:
 * - zsuwanie po przechylonej skale i utrata gruntu przy duzym kacie
 * - bezpieczne wypychanie MTV (anty-zaklinowanie w kanalach)
 * - impuls ratunkowy jetpackiem dla botow przy |angle| > 0.14
 */
function resolveEntitiesAgainstPlanetoid(ps, dt, deltaAngle, combatants, pinnedOperator) {
  if (!Array.isArray(combatants) || combatants.length === 0) return;

  const absAngle = Math.abs(ps.angle);
  const absOmega = Math.abs(ps.omega);
  const isTilted = absAngle > 0.03 || absOmega > 0.005;
  if (!isTilted) return;

  const sinA = Math.sin(ps.angle);
  const checkRad = ps.radius + 95;
  const checkRadSq = checkRad * checkRad;
  const plats = ps.platforms;
  const dtScale = dt * 60;

  for (let i = 0; i < combatants.length; i++) {
    const c = combatants[i];
    if (!c || c.isDead || c.isRemote) continue;
    if (isEntityPinnedOperator(c, pinnedOperator)) continue;

    const pW = c.w || 24;
    const pH = getPlayerColliderHeight(c);
    const cx = c.x + pW * 0.5;
    const cy = c.y + pH * 0.5;
    const dxC = cx - ps.cx;
    const dyC = cy - ps.cy;
    if (dxC * dxC + dyC * dyC > checkRadSq) continue;

    const standingOnThisPlanetoid = !!(c.onGround && c.currentPlatform && c.currentPlatform.planetoidId === ps.id);

    // 1. Zsuwanie i utrata gruntu na przechylajacej sie skale (standardowa grawitacja +Y!)
    if (standingOnThisPlanetoid) {
      if (Math.abs(deltaAngle) > 1e-5) {
        // Styczny ruch punktu pod stopami (delikatny carry, zanim przechyl zrzuci postac)
        const feetRelX = cx - ps.cx;
        const feetRelY = (c.y + pH) - ps.cy;
        const carryX = -deltaAngle * feetRelY;
        const carryY = deltaAngle * feetRelX;
        c.x += carryX * 0.55;
        c.y += carryY * 0.55;
      }

      if (absAngle > 0.10) {
        const slideDir = sinA >= 0 ? 1 : -1;
        const slidePush = Math.min(2.6, Math.abs(sinA) * 0.72) * dtScale;
        c.vx = (c.vx || 0) + slideDir * slidePush;
        c.airVx = c.vx;
      }

      // Przy mocniejszym przechyle (> ~28 deg) postac realnie traci grunt i musi ratowac sie jetpackiem
      if (absAngle > 0.48) {
        c.onGround = false;
        c.currentPlatform = null;
        c.vy = Math.max(c.vy || 0, 1.4);
      }
    }

    // 2. Impuls ratunkowy jetpackiem dla botow na przechylonej planetoidzie (|angle| > 0.14)
    if (c.isBot && absAngle > 0.14 && (standingOnThisPlanetoid || !c.onGround)) {
      if (typeof c.jetFuel === 'number' && c.jetFuel < 45) {
        c.jetFuel = 45;
      }
      if (c.vy > -4.6) {
        c.vy = Math.min(c.vy || 0, -5.6);
      }
      const awayX = dxC >= 0 ? 1 : -1;
      c.vx = (c.vx || 0) * 0.88 + awayX * 0.65;
      c.airVx = c.vx;
      c.onGround = false;
      c.currentPlatform = null;
      c.isJetpacking = true;
    }

    // 3. Bezpieczne wypychanie z obracajacych sie wielokatow (anty-zaklinowanie w kanalach)
    for (let pass = 0; pass < 3; pass++) {
      let pushedAny = false;
      for (let pi = 0; pi < plats.length; pi++) {
        const plat = plats[pi];
        if (!plat || !plat.isClosedPolygon || !Array.isArray(plat.polygon)) continue;
        const b = plat._polyBounds;
        if (b && (c.x + pW <= b.minX || c.x >= b.maxX || c.y + pH <= b.minY || c.y >= b.maxY)) continue;

        _mtvOptsScratch.vy = c.vy || 0;
        _mtvOptsScratch.prevBottom = c.y + pH;
        _mtvOptsScratch.prevX = c.x;
        _mtvOptsScratch.prevY = c.y;
        const res = resolveAABBvsClosedPolygon(c.x, c.y, pW, pH, plat.polygon, b, _mtvOptsScratch);
        if (res && res.hit) {
          c.x += res.dx;
          c.y += res.dy;
          pushedAny = true;

          // Nadaj predkosc stycznej sciany, aby postac odskoczyla w strone kanalu zamiast wnikac
          const hitRelX = (c.x + pW * 0.5) - ps.cx;
          const hitRelY = (c.y + pH * 0.5) - ps.cy;
          const wallVx = (-ps.omega * hitRelY) * dt;
          const wallVy = (ps.omega * hitRelX) * dt;
          const vn = (c.vx || 0) * res.nx + (c.vy || 0) * res.ny;
          if (vn < 0) {
            c.vx = (c.vx || 0) - res.nx * vn + wallVx * 0.45;
            c.vy = (c.vy || 0) - res.ny * vn + wallVy * 0.45;
          } else {
            c.vx = (c.vx || 0) + res.nx * 0.45;
            c.vy = (c.vy || 0) + res.ny * 0.45;
          }
          if (res.ny > -0.62) {
            c.onGround = false;
          }
        }
      }
      if (!pushedAny) break;
    }

    // Clamp w granicach sektora
    if (c.x < 64) c.x = 64;
    else if (c.x + pW > ARENA_4_WORLD_W - 64) c.x = ARENA_4_WORLD_W - 64 - pW;
    if (c.y < 16) c.y = 16;
  }
}

/**
 * Obsluga beczek na obracajacej sie planetoidzie bez modyfikacji js/hazards/logic.js.
 */
function resolveBarrelsAgainstPlanetoid(ps, dt) {
  const absAngle = Math.abs(ps.angle);
  const absOmega = Math.abs(ps.omega);
  if (absAngle <= 0.03 && absOmega <= 0.005) return;

  const barrels = getActiveBarrelsList();
  if (!barrels || barrels.length === 0) return;

  const sinA = Math.sin(ps.angle);
  const checkRad = ps.radius + 80;
  const checkRadSq = checkRad * checkRad;
  const plats = ps.platforms;
  const dtScale = dt * 60;

  for (let i = 0; i < barrels.length; i++) {
    const b = barrels[i];
    if (!b || b.isDead) continue;
    const bw = b.w || 26;
    const bh = b.h || 38;
    const bx = b.x + bw * 0.5;
    const by = b.y + bh * 0.5;
    const dx = bx - ps.cx;
    const dy = by - ps.cy;
    if (dx * dx + dy * dy > checkRadSq) continue;

    // Inwaliduj O(1) cache spoczynku beczki z js/hazards/logic.js
    b._restValid = false;
    b._restPlat = null;

    if (absAngle > 0.08) {
      const slide = sinA * 0.58 * dtScale;
      b.vx = (b.vx || 0) + slide;
      b.rotVel = (b.rotVel || 0) + sinA * 0.028 * dtScale;
      if (absAngle > 0.36) {
        b.onGround = false;
        b.vy = Math.max(b.vy || 0, 1.2);
      }
    }

    for (let pi = 0; pi < plats.length; pi++) {
      const plat = plats[pi];
      if (!plat || !plat.isClosedPolygon || !Array.isArray(plat.polygon)) continue;
      const bnds = plat._polyBounds;
      if (bnds && (b.x + bw <= bnds.minX || b.x >= bnds.maxX || b.y + bh <= bnds.minY || b.y >= bnds.maxY)) continue;
      const res = resolveAABBvsClosedPolygon(b.x, b.y, bw, bh, plat.polygon, bnds);
      if (res && res.hit) {
        b.x += res.dx;
        b.y += res.dy;
        if (res.ny > -0.62) {
          b.onGround = false;
        }
      }
    }
  }
}

/**
 * Zapobiega wiszeniu ognia powierzchniowego w pustym kosmosie podczas obrotu planetoidy.
 * Ogniska, ktore stracily chodzona krawedz wielokata, zamieniane sa w spadajace krople.
 */
function resolveSurfaceFiresAgainstPlanetoid(ps) {
  if (Math.abs(ps.omega) <= 0.008 && Math.abs(ps.angle) <= 0.10) return;

  const fires = getActiveSurfaceFiresList();
  if (!fires || fires.length === 0) return;

  const checkRad = ps.radius + 70;
  const checkRadSq = checkRad * checkRad;
  const plats = ps.platforms;

  for (let i = 0; i < fires.length; i++) {
    const f = fires[i];
    if (!f || f.dead) continue;
    const dx = f.x - ps.cx;
    const dy = f.y - ps.cy;
    if (dx * dx + dy * dy > checkRadSq) continue;

    let supported = false;
    for (let pi = 0; pi < plats.length; pi++) {
      const plat = plats[pi];
      if (!plat || !plat.isClosedPolygon || !Array.isArray(plat.polygon)) continue;
      const b = plat._polyBounds;
      if (b && (f.x < b.minX - 12 || f.x > b.maxX + 12 || f.y < b.minY - 14 || f.y > b.maxY + 14)) continue;
      const hit = resolveCircleVsClosedPolygon(f.x, f.y + 3, 10, plat.polygon, b, _polyHitScratch);
      if (hit && hit.walkable) {
        supported = true;
        break;
      }
    }

    if (!supported) {
      const childLife = Math.floor((f.life || 80) - 18);
      if (childLife > 18) {
        spawnFireEdgeDrip(
          f.x,
          f.y + 2,
          Math.sin(ps.angle) * 1.4,
          1.1,
          f.shooter || null,
          f.team || null,
          (f.intensity || 0.8) * 0.75,
          childLife,
          Math.min(2, (f.generation || 0) + 1)
        );
      }
      f.dead = true;
    }
  }
}

const TURRET_RETURN_SPEED = 1.6; // rad/s: plynny powrot lufy do pozycji neutralnej (0) po wyjsciu z terminala

/**
 * Klatkowa aktualizacja obrotu 3 planetoid z realna bezwladnoscia katowa,
 * ciezkim rozruchem i wyhamowywaniem oraz auto-poziomowaniem do 0 deg.
 */
export function updateAllPlanetoidPhysics(dt, combatants, pinnedOperator) {
  const safeDt = (typeof dt === 'number' && dt > 0 && dt < 0.1) ? dt : (1 / 60);

  for (let i = 0; i < planetoidStates.length; i++) {
    const ps = planetoidStates[i];
    const def = ps.def;
    ps.prevAngle = ps.angle;

    // Fizyczny powrot odrzutu luf (P-01: ~0.14 s, P-02: ~0.38 s, P-03: ~0.24 s)
    if (ps.recoilL > 0) {
      const rate = (def.turret.recoilKick || 14) / Math.max(0.05, def.turret.recoilReturnSec || 0.14);
      ps.recoilL = Math.max(0, ps.recoilL - safeDt * rate);
    }
    if (ps.recoilR > 0) {
      const rate = (def.turret.recoilKick || 14) / Math.max(0.05, def.turret.recoilReturnSec || 0.14);
      ps.recoilR = Math.max(0, ps.recoilR - safeDt * rate);
    }
    if (ps.barrelHeatL > 0) {
      ps.barrelHeatL = Math.max(0, ps.barrelHeatL - safeDt * 0.22);
    }
    if (ps.barrelHeatR > 0) {
      ps.barrelHeatR = Math.max(0, ps.barrelHeatR - safeDt * 0.22);
    }
    if (ps.mortarRecoil > 0) {
      const rate = (def.turret.recoilKick || 20) / Math.max(0.08, def.turret.recoilReturnSec || 0.38);
      ps.mortarRecoil = Math.max(0, ps.mortarRecoil - safeDt * rate);
    }
    if (ps.mortarSmokeTimer > 0) {
      ps.mortarSmokeTimer = Math.max(0, ps.mortarSmokeTimer - safeDt);
    }
    if (ps.mortarHeat > 0) {
      ps.mortarHeat = Math.max(0, ps.mortarHeat - safeDt * 0.24);
    }
    if (ps.railRecoil > 0 && ps.plasmaPhase !== 'FIRING') {
      const rate = (def.turret.recoilKick || 14) / Math.max(0.06, def.turret.recoilReturnSec || 0.24);
      ps.railRecoil = Math.max(0, ps.railRecoil - safeDt * rate);
    }
    if (ps.railHeat > 0 && ps.plasmaPhase !== 'FIRING') {
      ps.railHeat = Math.max(0, ps.railHeat - safeDt * 0.72);
    }
    if (ps.terminalPulseTimer > 0) {
      ps.terminalPulseTimer = Math.max(0, ps.terminalPulseTimer - safeDt);
    }
    if (def.turret.type === 'TWIN_AUTOCANNON') {
      ps.turretRecoil = ps.recoilL > ps.recoilR ? ps.recoilL : ps.recoilR;
    } else if (def.turret.type === 'NAPALM_MORTAR') {
      ps.turretRecoil = ps.mortarRecoil;
    } else if (def.turret.type === 'RAILGUN') {
      ps.turretRecoil = ps.railRecoil;
    } else if (ps.turretRecoil > 0) {
      ps.turretRecoil = Math.max(0, ps.turretRecoil - safeDt * 38);
    }
    if (ps.muzzleFlashTimer > 0) {
      ps.muzzleFlashTimer = Math.max(0, ps.muzzleFlashTimer - safeDt);
    }

    const prevOmega = ps.angularVelocity;
    let turretReturning = false;

    if (ps.isControlled) {
      ps.returning = false;
      const input = ps.spinInput;
      const hasInput = Math.abs(input) > 0.04;

      if (hasInput) {
        const targetOmega = input * def.maxAngularSpeed;
        const isReversing = (Math.abs(prevOmega) > 0.02) &&
          ((input > 0 && prevOmega < 0) || (input < 0 && prevOmega > 0));
        const accelRate = isReversing
          ? (def.angularAccel + def.angularDamping * 0.55)
          : def.angularAccel;
        const step = accelRate * safeDt;
        const diff = targetOmega - prevOmega;
        if (Math.abs(diff) <= step) {
          ps.angularVelocity = targetOmega;
        } else {
          ps.angularVelocity = prevOmega + (diff > 0 ? step : -step);
        }
        ps.isBrakingSpin = isReversing;
        ps.spinThrustLevel += (input - ps.spinThrustLevel) * Math.min(1, safeDt * 12);
      } else {
        // Ciezki wybieg i wyhamowywanie z realna masa po puszczeniu sterowania (~0.45-0.7 s)
        const absPrev = Math.abs(prevOmega);
        const dampRate = absPrev < 0.055 ? (def.angularDamping * 0.65) : def.angularDamping;
        const dampStep = dampRate * safeDt;
        if (absPrev <= dampStep) {
          ps.angularVelocity = 0;
          ps.isBrakingSpin = false;
        } else {
          ps.angularVelocity = prevOmega - (prevOmega > 0 ? dampStep : -dampStep);
          ps.isBrakingSpin = true;
        }
        const brakeRatio = Math.min(0.65, Math.abs(ps.angularVelocity) / Math.max(0.15, def.maxAngularSpeed));
        const targetThrust = ps.isBrakingSpin ? (ps.angularVelocity > 0 ? -brakeRatio : brakeRatio) : 0;
        ps.spinThrustLevel += (targetThrust - ps.spinThrustLevel) * Math.min(1, safeDt * 10);
      }

      ps.omega = ps.angularVelocity;
      ps.angularAccelCurrent = (ps.angularVelocity - prevOmega) / safeDt;

      const accelRatio = Math.min(1, Math.abs(ps.angularAccelCurrent) / Math.max(0.15, def.angularAccel));
      const targetRumble = (hasInput && accelRatio > 0.22)
        ? (accelRatio * 0.9)
        : (ps.isBrakingSpin ? 0.25 : 0);
      ps.torqueRumble += (targetRumble - ps.torqueRumble) * Math.min(1, safeDt * 10);
      ps.angle = normalizeAngleDelta(ps.angle + ps.angularVelocity * safeDt);
    } else {
      ps.spinInput = 0;
      // Plynny powrot lufy do linii prostej (turretRelAngle -> 0, czyli w osi baseAngle)
      if (Math.abs(ps.turretRelAngle) > 0) {
        const retStep = TURRET_RETURN_SPEED * safeDt;
        const dir = ps.turretRelAngle > 0 ? -1 : 1;
        ps.turretRelVel = dir * TURRET_RETURN_SPEED;
        if (Math.abs(ps.turretRelAngle) <= retStep || Math.abs(ps.turretRelAngle) <= 0.002) {
          ps.turretRelAngle = 0;
          ps.turretRelVel = 0;
        } else {
          ps.turretRelAngle += ps.turretRelVel * safeDt;
          if (Math.abs(ps.turretRelAngle) <= 0.002) {
            ps.turretRelAngle = 0;
            ps.turretRelVel = 0;
          }
        }
        ps.turretWorldAngle = def.turret.baseAngle + ps.angle + ps.turretRelAngle;
        turretReturning = true;
      } else if (ps.turretRelVel !== 0) {
        ps.turretRelVel = 0;
      }
      const angleErr = normalizeAngleDelta(-ps.angle);
      if (Math.abs(angleErr) > 0.0025 || Math.abs(ps.angularVelocity) > 0.004) {
        ps.returning = true;
        // Masywny, tlumiony powrot do 0 deg w ~4.5-6.0 s z zachowaniem bezwladnosci
        const maxReturnSpeed = Math.min(
          def.maxAngularSpeed * 0.92,
          Math.PI / Math.max(4.2, def.returnDuration || 5.2)
        );
        const desiredOmega = Math.max(-maxReturnSpeed, Math.min(maxReturnSpeed, angleErr * 1.45));
        const returnStep = Math.max(0.36, def.angularAccel * 1.25) * safeDt;
        const diff = desiredOmega - ps.angularVelocity;
        if (Math.abs(diff) <= returnStep) {
          ps.angularVelocity = desiredOmega;
        } else {
          ps.angularVelocity += (diff > 0 ? returnStep : -returnStep);
        }
        ps.omega = ps.angularVelocity;
        ps.angularAccelCurrent = (ps.angularVelocity - prevOmega) / safeDt;
        ps.isBrakingSpin = false;
        const retThrust = Math.max(-0.52, Math.min(0.52, ps.angularVelocity / Math.max(0.15, def.maxAngularSpeed)));
        ps.spinThrustLevel += (retThrust - ps.spinThrustLevel) * Math.min(1, safeDt * 6);
        ps.torqueRumble *= Math.max(0, 1 - safeDt * 8);
        ps.angle = normalizeAngleDelta(ps.angle + ps.angularVelocity * safeDt);

        if (Math.abs(ps.angle) < 0.003 && Math.abs(ps.angularVelocity) < 0.02) {
          ps.angle = 0;
          ps.angularVelocity = 0;
          ps.omega = 0;
          ps.angularAccelCurrent = 0;
          ps.torqueRumble = 0;
          ps.spinThrustLevel = 0;
          ps.isBrakingSpin = false;
          ps.returning = false;
        }
      } else {
        ps.angle = 0;
        ps.angularVelocity = 0;
        ps.omega = 0;
        ps.angularAccelCurrent = 0;
        ps.torqueRumble = 0;
        ps.spinThrustLevel = 0;
        ps.isBrakingSpin = false;
        ps.returning = false;
      }
    }

    const deltaAngle = normalizeAngleDelta(ps.angle - ps.prevAngle);
    if (Math.abs(deltaAngle) > 1e-7 || ps.isControlled || ps.returning || turretReturning || Math.abs(ps.angle) > 1e-6) {
      applyPlanetoidRotationInPlace(ps);
      resolveEntitiesAgainstPlanetoid(ps, safeDt, deltaAngle, combatants, pinnedOperator);
      resolveBarrelsAgainstPlanetoid(ps, safeDt);
      resolveSurfaceFiresAgainstPlanetoid(ps);
    }
  }
}

export function isPointInAbyss(x, y) {
  return y >= ARENA_4_WORLD_H + 80 || x < -120 || x > ARENA_4_WORLD_W + 120;
}
