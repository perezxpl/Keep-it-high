// =========================================================================
// ARENAS/ARENA4/TURRETP02MORTAR.JS - DZIALO P-02 KOPALNIA (SIEGE_MORTAR)
// Logika bojowa ciezkiego mozdzierza termobarycznego (NAPALM_MORTAR):
// - wystrzal co 1.48 s, odrzut i nagrzewanie lufy mortarHeat,
// - glowna detonacja sejsmiczna (130 direct / 92 splash 210 px),
// - wyrzut i fizyka 5 sub-pociskow kasetowych (34 DMG / 68 px),
// - beczki paliwowe, VFX mortarFx.js oraz audio P-02.
// ZERO importow zwrotnych (importuje wylacznie lisc ./mortarFx.js). ZERO EMOJIS.
// =========================================================================

import {
  orbitalMortarBomblets,
  P02_CLUSTER_COUNT,
  P02_CLUSTER_DAMAGE,
  P02_CLUSTER_RADIUS,
  P02_IGNORE_OWN_DIST,
  spawnMortarMuzzleFx,
  spawnMortarTrail,
  spawnMortarBlast,
  spawnMortarClusterBomblets,
  stepMortarBombletKinematics,
  stepMortarFx,
  tickP02BarrelSteam,
  resetMortarFx
} from './mortarFx.js';
import { ARENA_4_WORLD_W, ARENA_4_WORLD_H } from './layout.js';
import { intersectSegmentWithClosedPolygon } from '../../obstacles/polygonCollision.js';

export const P02_MORTAR_LIFE = 320;
export const P02_SHAKE_FIRE = 6.0;
export const P02_SHAKE_BLAST = 11.5;
export const P02_SHAKE_SUB = 3.0;

function isLocalP02Operator(owner) {
  if (!owner || owner.isRemote || owner.isBot) return false;
  if (typeof window !== 'undefined' && window.player) return owner === window.player;
  return true;
}

// Prealokowane bufory predyktora balistycznego P-02 (ZERO alokacji na klatke)
const _predStateScratch = { x: 0, y: 0, prevX: 0, prevY: 0, vx: 0, vy: 0, gravity: 0, distTraveled: 0 };
const _predPolyHitScratch = { hit: false, t: 0, x: 0, y: 0, hitX: 0, hitY: 0, nx: 0, ny: 0, edgeIndex: -1, walkable: false };

/**
 * Wspoldzielony krok kinematyki pocisku P-02 (1:1 miedzy lotem rzeczywistym a predyktorem).
 */
export function stepP02BallisticPoint(state, stepScale) {
  state.prevX = state.x;
  state.prevY = state.y;
  if (state.gravity > 0) state.vy += state.gravity * stepScale;
  state.x += state.vx * stepScale;
  state.y += state.vy * stepScale;
  state.distTraveled += Math.hypot(state.x - state.prevX, state.y - state.prevY);
}

/**
 * Deterministyczny predyktor miejsca uderzenia bomby P-02 w obracane wielokaty skalne.
 * Zapisuje wynik w przekazanym statycznym obiekcie outResult (ZERO alokacji na klatke).
 */
export function predictMortarImpact(planetoidState, turretDef, platforms, outResult) {
  if (!outResult) return null;
  outResult.active = false;
  outResult.hit = false;
  outResult.x = 0;
  outResult.y = 0;
  outResult.impactVx = 0;
  outResult.impactVy = 0;
  outResult.ticks = 0;
  outResult.dist = 0;

  if (!planetoidState || !turretDef || !Array.isArray(platforms)) return outResult;

  const cosA = Math.cos(planetoidState.turretWorldAngle);
  const sinA = Math.sin(planetoidState.turretWorldAngle);
  const muzzleLen = (turretDef.muzzleOffset && typeof turretDef.muzzleOffset.x === 'number')
    ? turretDef.muzzleOffset.x
    : (turretDef.barrelLen || 150);

  const st = _predStateScratch;
  st.x = planetoidState.turretX + cosA * muzzleLen;
  st.y = planetoidState.turretY + sinA * muzzleLen;
  st.prevX = st.x;
  st.prevY = st.y;
  st.vx = cosA * turretDef.projectileSpeed;
  st.vy = sinA * turretDef.projectileSpeed;
  st.gravity = turretDef.gravity || 0;
  st.distTraveled = 0;

  outResult.active = true;
  const ownId = planetoidState.id;

  for (let tick = 1; tick <= P02_MORTAR_LIFE; tick++) {
    stepP02BallisticPoint(st, 1);

    if (st.x < -80 || st.x > ARENA_4_WORLD_W + 80 || st.y < -260 || st.y > ARENA_4_WORLD_H + 120) {
      outResult.x = st.x;
      outResult.y = st.y;
      outResult.impactVx = st.vx;
      outResult.impactVy = st.vy;
      outResult.ticks = tick;
      outResult.dist = st.distTraveled;
      return outResult;
    }

    const ignoreOwn = st.distTraveled < P02_IGNORE_OWN_DIST;
    const x1 = st.prevX;
    const y1 = st.prevY;
    const x2 = st.x;
    const y2 = st.y;
    const segMinX = x1 < x2 ? x1 : x2;
    const segMaxX = x1 > x2 ? x1 : x2;
    const segMinY = y1 < y2 ? y1 : y2;
    const segMaxY = y1 > y2 ? y1 : y2;

    let bestT = 1.0001;
    let bestX = x2;
    let bestY = y2;
    let hitAny = false;

    for (let i = 0; i < platforms.length; i++) {
      const plat = platforms[i];
      if (!plat || !plat.blocksBullets || plat.solid === false) continue;
      if (ignoreOwn && plat.planetoidId === ownId) continue;

      if (plat.isClosedPolygon && Array.isArray(plat.polygon)) {
        const b = plat._polyBounds;
        if (b && (segMaxX < b.minX - 2 || segMinX > b.maxX + 2 || segMaxY < b.minY - 2 || segMinY > b.maxY + 2)) {
          continue;
        }
        const h = intersectSegmentWithClosedPolygon(x1, y1, x2, y2, plat.polygon, b, _predPolyHitScratch);
        if (h && h.hit && h.t < bestT) {
          bestT = h.t;
          bestX = h.x;
          bestY = h.y;
          hitAny = true;
        }
      } else if (plat.isWall) {
        const dx = x2 - x1;
        if (Math.abs(dx) > 1e-5) {
          const edgeX = dx > 0 ? plat.x : (plat.x + plat.w);
          const t = (edgeX - x1) / dx;
          if (t >= 0 && t <= 1 && t < bestT) {
            bestT = t;
            bestX = edgeX;
            bestY = y1 + (y2 - y1) * t;
            hitAny = true;
          }
        }
      }
    }

    if (hitAny) {
      outResult.hit = true;
      outResult.x = bestX;
      outResult.y = bestY;
      outResult.impactVx = st.vx;
      outResult.impactVy = st.vy;
      outResult.ticks = tick;
      outResult.dist = st.distTraveled;
      return outResult;
    }
  }

  outResult.x = st.x;
  outResult.y = st.y;
  outResult.impactVx = st.vx;
  outResult.impactVy = st.vy;
  outResult.ticks = P02_MORTAR_LIFE;
  outResult.dist = st.distTraveled;
  return outResult;
}

function applyP02SplashDamage(hitX, hitY, radius, splashDmg, combatants, directTarget, kbX, kbY, kbLift, edgeFloor, owner, ownerTeam, ownerName, deps) {
  if (!Array.isArray(combatants)) return;
  const span = 1 - edgeFloor;
  for (let i = 0; i < combatants.length; i++) {
    const tgt = combatants[i];
    if (!tgt || tgt === directTarget || !deps.isHostile(tgt, owner, ownerTeam)) continue;
    const cx = tgt.x + (tgt.w || 24) * 0.5;
    const cy = tgt.y + (tgt.h || 70) * 0.5;
    const d = Math.hypot(cx - hitX, cy - hitY);
    if (d > radius) continue;
    const factor = edgeFloor + span * (1 - d / Math.max(1, radius));
    const px = d > 1 ? ((cx - hitX) / d) : 0;
    const py = d > 1 ? ((cy - hitY) / d) : -1;
    deps.applyDamage(
      tgt,
      Math.round(splashDmg * factor),
      cx,
      cy,
      px * kbX * factor,
      py * kbY * factor - kbLift * Math.max(0.42, factor),
      owner,
      ownerName,
      'ORBITAL_MORTAR'
    );
  }
}

export function detonateP02Bomblet(b, hitX, hitY, combatants, nx, ny, directBarrel, deps) {
  const hooks = deps.getHooks();
  const radius = b.blastRadius || P02_CLUSTER_RADIUS;
  spawnMortarBlast(hitX, hitY, radius, true, nx, ny);
  deps.applyExplosionImpulseToAsteroids(hitX, hitY, radius, { sourceWeapon: 'ORBITAL_MORTAR' });
  deps.damageBarrelsInRadius(hitX, hitY, radius, b.damage, b.damage, b.owner, directBarrel);
  applyP02SplashDamage(hitX, hitY, radius, b.damage, combatants, null, 7.5, 4.5, 2.8, 0.35, b.owner, b.ownerTeam, b.ownerName, deps);
  if (hooks) {
    if (typeof hooks.screenShake === 'function') hooks.screenShake(deps.getScaledShake(P02_SHAKE_SUB, hitX, hitY, 1.0));
    if (typeof hooks.playSound === 'function') {
      const localOp = isLocalP02Operator(b.owner);
      hooks.playSound('turret_p02_mortar_sub', {
        x: hitX,
        y: hitY,
        pitch: 0.92 + (Math.abs(hitX * 0.013) % 0.16),
        pitchJitter: 0.04,
        gainScale: localOp ? 0.78 : 0.68,
        cooldownMs: 55,
        spatial: !localOp
      });
    }
    if (typeof hooks.addLight === 'function') {
      hooks.addLight({ x: hitX, y: hitY, radius: 190, color: '#fb923c', intensity: 0.80, duration: 0.16, expand: true });
    }
  }
}

export function detonateP02Mortar(proj, hitX, hitY, combatants, directTarget, nx, ny, directBarrel, deps) {
  const hooks = deps.getHooks();
  const radius = proj.blastRadius || 210;
  const splashDmg = proj.splashDamage || 92;
  const dirSpd = Math.hypot(proj.vx, proj.vy) || 1;

  spawnMortarBlast(hitX, hitY, radius, false, nx, ny);
  spawnMortarClusterBomblets(
    hitX,
    hitY,
    nx,
    ny,
    proj.clusterCount || P02_CLUSTER_COUNT,
    proj.clusterDamage || P02_CLUSTER_DAMAGE,
    proj.clusterRadius || P02_CLUSTER_RADIUS,
    proj.planetoidId,
    proj.owner,
    proj.ownerTeam,
    proj.ownerName
  );
  deps.applyExplosionImpulseToAsteroids(hitX, hitY, radius, { sourceWeapon: 'ORBITAL_MORTAR' });
  deps.damageBarrelsInRadius(hitX, hitY, radius, splashDmg, proj.damage || 130, proj.owner, directBarrel);

  if (directTarget && deps.isHostile(directTarget, proj.owner, proj.ownerTeam)) {
    deps.applyDamage(
      directTarget,
      proj.damage,
      hitX,
      hitY,
      (proj.vx / dirSpd) * (proj.knockbackDirectX || 16.5),
      (proj.vy / dirSpd) * (proj.knockbackDirectY || 9.0) - (proj.knockbackDirectLift || 5.5),
      proj.owner,
      proj.ownerName,
      'ORBITAL_MORTAR'
    );
  }

  applyP02SplashDamage(
    hitX,
    hitY,
    radius,
    splashDmg,
    combatants,
    directTarget,
    proj.knockbackSplashX || 13.5,
    proj.knockbackSplashY || 7.5,
    proj.knockbackSplashLift || 4.8,
    0.28,
    proj.owner,
    proj.ownerTeam,
    proj.ownerName,
    deps
  );

  if (hooks) {
    if (typeof hooks.spawnExplosion === 'function') hooks.spawnExplosion(hitX, hitY, radius);
    if (typeof hooks.screenShake === 'function') hooks.screenShake(deps.getScaledShake(P02_SHAKE_BLAST, hitX, hitY, 3.8));
    if (typeof hooks.playSound === 'function') {
      const localOp = isLocalP02Operator(proj.owner);
      hooks.playSound('turret_p02_mortar_blast', {
        x: hitX,
        y: hitY,
        pitch: 0.98,
        pitchJitter: 0.04,
        gainScale: localOp ? 1.0 : 0.90,
        cooldownMs: 100,
        spatial: !localOp
      });
    }
    if (typeof hooks.addLight === 'function') {
      hooks.addLight({ x: hitX, y: hitY, radius: 520, color: '#f97316', intensity: 1.0, duration: 0.42, expand: true });
    }
    if (typeof hooks.spawnNapalmFire === 'function') {
      hooks.spawnNapalmFire(hitX, hitY, proj.owner, proj.ownerTeam);
    }
  }
}

export function fireP02MortarShot(ps, cosA, sinA, muzzleLen, fromNetwork, deps) {
  const tDef = ps.def.turret;
  const ctrl = deps.controlState;
  const hooks = deps.getHooks();

  const kick = tDef.recoilKick || 42;
  ps.mortarRecoil = kick;
  ps.mortarSmokeTimer = 0.58;
  ps.mortarHeat = 1.0;
  ps.turretRecoil = kick;
  ps.muzzleFlashTimer = 0.16;
  ps.muzzleFlashMax = 0.16;
  ps.terminalPulseTimer = 0.30;

  const mx = ps.turretX + cosA * muzzleLen;
  const my = ps.turretY + sinA * muzzleLen;

  if (!fromNetwork) {
    ctrl.ammoLeft = Math.max(0, ctrl.ammoLeft - 1);
    ctrl.fireCooldown = tDef.fireInterval;
  }

  const p = deps.allocProjectile();
  p.active = true;
  p.kind = tDef.type;
  p.planetoidId = ps.id;
  p.x = mx;
  p.y = my;
  p.prevX = mx;
  p.prevY = my;
  p.vx = cosA * tDef.projectileSpeed;
  p.vy = sinA * tDef.projectileSpeed;
  p.gravity = tDef.gravity || 0;
  p.damage = tDef.damage;
  p.splashDamage = tDef.splashDamage || 0;
  p.blastRadius = tDef.blastRadius || 0;
  p.airburstRadius = tDef.airburstRadius || 0;
  p.airburstArmDist = tDef.airburstArmDist || 0;
  p.distTraveled = 0;
  p.knockbackDirectX = tDef.knockbackDirectX || 4.5;
  p.knockbackDirectY = tDef.knockbackDirectY || 2.5;
  p.knockbackDirectLift = tDef.knockbackDirectLift || 1.2;
  p.knockbackSplashX = tDef.knockbackSplashX || 0;
  p.knockbackSplashY = tDef.knockbackSplashY || 0;
  p.knockbackSplashLift = tDef.knockbackSplashLift || 0;
  p.clusterCount = tDef.clusterCount || 0;
  p.clusterDamage = tDef.clusterDamage || 0;
  p.clusterRadius = tDef.clusterRadius || 0;
  p.whistlePlayed = false;
  p.life = P02_MORTAR_LIFE; // 5.33 s przy 60 FPS - wspolny limit z predyktorem predictMortarImpact
  p.color = tDef.color;
  p.owner = ctrl.owner;
  p.ownerTeam = ctrl.ownerTeam;
  p.ownerName = ctrl.ownerName;

  spawnMortarMuzzleFx(mx, my, cosA, sinA);
  if (hooks) {
    if (typeof hooks.screenShake === 'function') hooks.screenShake(P02_SHAKE_FIRE);
    if (typeof hooks.playSound === 'function') {
      const localOp = !fromNetwork && isLocalP02Operator(ctrl.owner);
      hooks.playSound('turret_p02_mortar_fire', {
        x: mx,
        y: my,
        pitch: 0.96,
        pitchJitter: 0.03,
        gainScale: localOp ? 1.0 : 0.88,
        cooldownMs: 120,
        spatial: !localOp
      });
    }
    if (typeof hooks.addLight === 'function') {
      hooks.addLight({ x: mx, y: my, radius: 340, color: '#fb923c', intensity: 0.95, duration: 0.18, expand: true });
    }
  }
}

export function updateP02Control(ps, combatants, fireFn, deps) {
  const ctrl = deps.controlState;
  ps.chargeRatio = 0;
  if (ctrl.inputFiring && ctrl.fireCooldown <= 0 && ctrl.ammoLeft > 0) {
    fireFn(ps, ps.turretWorldAngle, combatants, false);
  }
}

export function stepP02Projectile(p, combatants, hooks, deps) {
  spawnMortarTrail(p.x, p.y, p.vx, p.vy, false);

  if (!p.whistlePlayed && p.vy > 4.2 && p.distTraveled > 380) {
    p.whistlePlayed = true;
    if (hooks && typeof hooks.playSound === 'function') {
      const localOp = isLocalP02Operator(p.owner);
      hooks.playSound('turret_p02_mortar_whistle', {
        x: p.x,
        y: p.y,
        pitch: 1.0,
        pitchJitter: 0.04,
        gainScale: localOp ? 0.65 : 0.55,
        cooldownMs: 380,
        spatial: !localOp
      });
    }
  }

  // 1. Kolizja z wielokatami planetoid (bezpieczenstwo wlasnej kazamaty: distTraveled < 180 px)
  const ignoreOwn = p.distTraveled < P02_IGNORE_OWN_DIST;
  const wallHit = deps.raycastPolygons(p.prevX, p.prevY, p.x, p.y, ignoreOwn ? p.planetoidId : null);
  if (wallHit && wallHit.hit) {
    detonateP02Mortar(p, wallHit.x, wallHit.y, combatants, null, wallHit.nx, wallHit.ny, null, deps);
    p.active = false;
    return;
  }

  // 1b. Bezposrednie trafienie P-02 w beczke paliwowa
  const segHit = deps.segHitScratch;
  const hitB = deps.findBarrelHitOnSegment(p.prevX, p.prevY, p.x, p.y, hooks);
  if (hitB) {
    detonateP02Mortar(p, segHit.qx, segHit.qy, combatants, null, 0, -1, hitB, deps);
    p.active = false;
    return;
  }

  // 2. Kolizja z wrogimi celami
  if (Array.isArray(combatants)) {
    for (let j = 0; j < combatants.length; j++) {
      const tgt = combatants[j];
      if (!deps.isHostile(tgt, p.owner, p.ownerTeam)) continue;
      const tx = tgt.x;
      const ty = tgt.y;
      const tw = tgt.w || 24;
      const th = tgt.h || 70;
      const res = deps.closestPointOnSegmentToBox(p.prevX, p.prevY, p.x, p.y, tx - 10, ty - 10, tx + tw + 10, ty + th + 10, segHit);
      if ((res && res.hit) || (p.x >= tx - 8 && p.x <= tx + tw + 8 && p.y >= ty - 8 && p.y <= ty + th + 8)) {
        detonateP02Mortar(p, res ? res.qx : p.x, res ? res.qy : p.y, combatants, tgt, 0, -1, null, deps);
        p.active = false;
        return;
      }
    }
  }
}

export function updateP02Bomblets(safeDt, stepScale, combatants, hooks, deps) {
  const segHit = deps.segHitScratch;
  for (let i = 0; i < orbitalMortarBomblets.length; i++) {
    const b = orbitalMortarBomblets[i];
    if (!b.active) continue;
    stepMortarBombletKinematics(b, safeDt, stepScale);
    if (b.x < -80 || b.x > deps.worldW + 80 || b.y < -260 || b.y > deps.worldH + 120) {
      b.active = false;
      continue;
    }
    const wHit = deps.raycastPolygons(b.prevX, b.prevY, b.x, b.y, null);
    if (wHit && wHit.hit) {
      detonateP02Bomblet(b, wHit.x, wHit.y, combatants, wHit.nx, wHit.ny, null, deps);
      b.active = false;
      continue;
    }
    const armed = (b.maxFuse - b.fuse) >= 0.08;
    const hitB = armed ? deps.findBarrelHitOnSegment(b.prevX, b.prevY, b.x, b.y, hooks) : null;
    if (hitB) {
      detonateP02Bomblet(b, segHit.qx, segHit.qy, combatants, 0, -1, hitB, deps);
      b.active = false;
      continue;
    }
    let hitAny = false;
    if (armed && Array.isArray(combatants)) {
      for (let j = 0; j < combatants.length; j++) {
        const tgt = combatants[j];
        if (!deps.isHostile(tgt, b.owner, b.ownerTeam)) continue;
        const res = deps.closestPointOnSegmentToBox(
          b.prevX,
          b.prevY,
          b.x,
          b.y,
          tgt.x - 6,
          tgt.y - 6,
          tgt.x + (tgt.w || 24) + 6,
          tgt.y + (tgt.h || 70) + 6,
          segHit
        );
        if (res.hit) {
          detonateP02Bomblet(b, res.qx, res.qy, combatants, 0, -1, null, deps);
          b.active = false;
          hitAny = true;
          break;
        }
      }
    }
    if (!hitAny && b.fuse <= 0) {
      detonateP02Bomblet(b, b.x, b.y, combatants, 0, -1, null, deps);
      b.active = false;
    }
  }
}

export function updateP02Fx(safeDt, stepScale) {
  stepMortarFx(safeDt, stepScale);
}

export function tickP02Ambient(safeDt, ps) {
  tickP02BarrelSteam(safeDt, ps);
}

export function resetP02Turret() {
  resetMortarFx();
}
