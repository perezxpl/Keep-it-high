// =========================================================================
// ARENAS/ARENA4/TURRETP01FLAK.JS - DZIALO P-01 ODLAMEK (TWIN_AUTOCANNON)
// Logika bojowa podwojnego dzialka przeciwlotniczego HE-Flak:
// - ciagly ogien naprzemienny L/R (0.165 s), nagrzewanie luf i odrzut,
// - detekcja odcinkowa (slab), detonacja zblizeniowa airburst (40 px),
// - splash 96 px, knockback, beczki paliwowe, VFX flakFx.js i audio P-01.
// ZERO importow zwrotnych (importuje wylacznie lisc ./flakFx.js). ZERO EMOJIS.
// =========================================================================

import {
  segHitScratch,
  closestPointOnSegmentToBox,
  spawnFlakBlast,
  spawnMuzzleSmokePuffs,
  stepFlakFx,
  tickP01BarrelVentSteam,
  resetFlakFx
} from './flakFx.js';

export const P01_IGNORE_OWN_DIST = 180;
export const P01_SHAKE_FIRE = 4.2;
export const P01_SHAKE_BLAST = 6.5;

function isLocalP01Operator(owner) {
  if (!owner || owner.isRemote || owner.isBot) return false;
  if (typeof window !== 'undefined' && window.player) return owner === window.player;
  return true;
}

export function detonateP01Flak(proj, hitX, hitY, combatants, directTarget, isAirburst, nx, ny, directBarrel, deps) {
  const hooks = deps.getHooks();
  const radius = proj.blastRadius || 96;
  const splashDmg = proj.splashDamage || 46;
  const dirSpd = Math.hypot(proj.vx, proj.vy) || 1;
  const dirX = proj.vx / dirSpd;
  const dirY = proj.vy / dirSpd;

  spawnFlakBlast(hitX, hitY, radius, isAirburst, nx, ny);
  deps.applyExplosionImpulseToAsteroids(hitX, hitY, radius, { sourceWeapon: 'ORBITAL_AUTOCANNON' });
  deps.damageBarrelsInRadius(hitX, hitY, radius, splashDmg, proj.damage || 72, proj.owner, directBarrel);

  let hitTargetOrBarrel = Boolean(directBarrel);
  if (directTarget && deps.isHostile(directTarget, proj.owner, proj.ownerTeam)) {
    hitTargetOrBarrel = true;
    deps.applyDamage(
      directTarget,
      proj.damage,
      hitX,
      hitY,
      dirX * (proj.knockbackDirectX || 11.5),
      dirY * (proj.knockbackDirectY || 6.5) - (proj.knockbackDirectLift || 3.4),
      proj.owner,
      proj.ownerName,
      'ORBITAL_AUTOCANNON'
    );
  }

  if (Array.isArray(combatants)) {
    for (let i = 0; i < combatants.length; i++) {
      const tgt = combatants[i];
      if (!tgt || tgt === directTarget) continue;
      if (!deps.isHostile(tgt, proj.owner, proj.ownerTeam)) continue;
      const cx = tgt.x + (tgt.w || 24) * 0.5;
      const cy = tgt.y + (tgt.h || 70) * 0.5;
      const d = Math.hypot(cx - hitX, cy - hitY);
      if (d <= radius) {
        hitTargetOrBarrel = true;
        const edgeRatio = 1 - (d / Math.max(1, radius));
        const factor = 0.30 + 0.70 * edgeRatio;
        const px = d > 1 ? ((cx - hitX) / d) : dirX;
        const py = d > 1 ? ((cy - hitY) / d) : -1;
        deps.applyDamage(
          tgt,
          Math.round(splashDmg * factor),
          cx,
          cy,
          px * (proj.knockbackSplashX || 8.5) * factor,
          py * (proj.knockbackSplashY || 5.5) * factor - (proj.knockbackSplashLift || 2.6),
          proj.owner,
          proj.ownerName,
          'ORBITAL_AUTOCANNON'
        );
      }
    }
  }

  if (!hitTargetOrBarrel && hooks && typeof hooks.getActiveBarrels === 'function') {
    const barrels = hooks.getActiveBarrels();
    if (Array.isArray(barrels)) {
      for (let i = 0; i < barrels.length; i++) {
        const b = barrels[i];
        if (!b || b.isDead) continue;
        const bx = b.x + (b.w || 26) * 0.5;
        const by = b.y + (b.h || 38) * 0.5;
        if (Math.hypot(bx - hitX, by - hitY) <= radius) {
          hitTargetOrBarrel = true;
          break;
        }
      }
    }
  }

  if (hooks) {
    if (typeof hooks.playSound === 'function') {
      const localOp = isLocalP01Operator(proj.owner);
      hooks.playSound('turret_p01_flak_airburst', {
        x: hitX,
        y: hitY,
        pitch: isAirburst ? 1.06 : 0.96,
        pitchJitter: 0.03,
        gainScale: localOp ? (isAirburst ? 0.88 : 0.95) : (isAirburst ? 0.72 : 0.82),
        cooldownMs: 80,
        spatial: !localOp
      });
      if (hitTargetOrBarrel) {
        hooks.playSound('turret_p01_flak_hit', {
          x: hitX,
          y: hitY,
          pitch: directTarget ? 1.04 : (directBarrel ? 0.92 : 1.0),
          pitchJitter: 0.04,
          gainScale: localOp ? (directTarget ? 1.0 : 0.92) : 0.80,
          cooldownMs: 65,
          spatial: !localOp
        });
      }
    }
    if (typeof hooks.screenShake === 'function') {
      hooks.screenShake(deps.getScaledShake(P01_SHAKE_BLAST, hitX, hitY, 2.0));
    }
    if (typeof hooks.addLight === 'function') {
      hooks.addLight({
        x: hitX,
        y: hitY,
        radius: isAirburst ? 210 : 250,
        color: '#fb923c',
        intensity: 0.90,
        duration: 0.14,
        expand: true
      });
    }
  }
}

export function fireP01FlakShot(ps, cosA, sinA, muzzleLen, fromNetwork, deps) {
  const tDef = ps.def.turret;
  const ctrl = deps.controlState;
  const hooks = deps.getHooks();

  // Naprzemienne cofanie luf L/R oraz dokladny offset wylotu
  const spacing = tDef.barrelSpacing || 8;
  const kick = tDef.recoilKick || 14;
  const firedIdx = ctrl.barrelToggle ? 1 : 0;
  ctrl.barrelToggle = firedIdx ? 0 : 1;
  ps.lastFiredBarrel = firedIdx;

  let sideOff = 0;
  if (firedIdx === 0) {
    ps.recoilL = kick;
    ps.barrelHeatL = Math.min(1, (ps.barrelHeatL || 0) + 0.16);
    sideOff = -spacing;
  } else {
    ps.recoilR = kick;
    ps.barrelHeatR = Math.min(1, (ps.barrelHeatR || 0) + 0.16);
    sideOff = spacing;
  }
  ps.turretRecoil = kick;
  ps.muzzleFlashTimer = 0.095;
  ps.muzzleFlashMax = 0.095;
  ps.terminalPulseTimer = 0.30;

  const mx = ps.turretX + cosA * muzzleLen - sinA * sideOff;
  const my = ps.turretY + sinA * muzzleLen + cosA * sideOff;

  if (!fromNetwork) {
    ctrl.ammoLeft = Math.max(0, ctrl.ammoLeft - 1);
    if (tDef.burstCount > 1 && tDef.burstCooldown > 0) {
      ctrl.burstShotsFired = (ctrl.burstShotsFired || 0) + 1;
      if (ctrl.burstShotsFired >= tDef.burstCount) {
        ctrl.fireCooldown = tDef.burstCooldown;
        ctrl.burstShotsFired = 0;
        ctrl.burstResetTimer = 0;
      } else {
        ctrl.fireCooldown = tDef.fireInterval;
        ctrl.burstResetTimer = tDef.burstCooldown;
      }
    } else {
      ctrl.fireCooldown = tDef.fireInterval;
    }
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
  p.life = 135;
  p.color = tDef.color;
  p.owner = ctrl.owner;
  p.ownerTeam = ctrl.ownerTeam;
  p.ownerName = ctrl.ownerName;

  spawnMuzzleSmokePuffs(mx, my, cosA, sinA);
  if (hooks) {
    if (typeof hooks.screenShake === 'function') hooks.screenShake(P01_SHAKE_FIRE);
    if (typeof hooks.playSound === 'function') {
      const localOp = !fromNetwork && isLocalP01Operator(ctrl.owner);
      hooks.playSound('turret_p01_flak_fire', {
        x: mx,
        y: my,
        pitch: firedIdx === 0 ? 0.95 : 1.05,
        pitchJitter: 0.02,
        gainScale: localOp ? 1.0 : 0.88,
        cooldownMs: 55,
        spatial: !localOp
      });
    }
    if (typeof hooks.addLight === 'function') {
      hooks.addLight({ x: mx, y: my, radius: 220, color: '#fb923c', intensity: 0.85, duration: 0.09, expand: false });
    }
  }
}

export function updateP01Control(ps, safeDt, combatants, fireFn, deps) {
  const tDef = ps.def.turret;
  const ctrl = deps.controlState;
  ps.chargeRatio = 0;

  if (tDef.burstCount > 1 && !ctrl.inputFiring && ctrl.burstShotsFired > 0) {
    ctrl.burstResetTimer -= safeDt;
    if (ctrl.burstResetTimer <= 0) {
      ctrl.burstShotsFired = 0;
      ctrl.burstResetTimer = 0;
    }
  }
  if (ctrl.inputFiring && ctrl.fireCooldown <= 0 && ctrl.ammoLeft > 0) {
    fireFn(ps, ps.turretWorldAngle, combatants, false);
  }
}

export function stepP01Projectile(p, combatants, hooks, deps) {
  // 1. Kolizja z wielokatami planetoid (bezpieczenstwo wlasnej kazamaty: distTraveled < 180 px)
  const ignoreOwn = p.distTraveled < P01_IGNORE_OWN_DIST;
  const wallHit = deps.raycastPolygons(p.prevX, p.prevY, p.x, p.y, ignoreOwn ? p.planetoidId : null);
  if (wallHit && wallHit.hit) {
    deps.applyBulletImpulseToAsteroid(wallHit.plat, wallHit.x, wallHit.y, p.vx, p.vy, 'ORBITAL_AUTOCANNON', p.damage);
    detonateP01Flak(p, wallHit.x, wallHit.y, combatants, null, false, wallHit.nx, wallHit.ny, null, deps);
    p.active = false;
    return;
  }

  // 1b. Bezposrednie trafienie P-01 w beczke paliwowa
  const hitB = deps.findBarrelHitOnSegment(p.prevX, p.prevY, p.x, p.y, hooks);
  if (hitB) {
    detonateP01Flak(p, segHitScratch.qx, segHitScratch.qy, combatants, null, false, 0, -1, hitB, deps);
    p.active = false;
    return;
  }

  // 2. Kolizja z wrogimi celami (+ segment sweep i detonacja zblizeniowa flak)
  if (Array.isArray(combatants)) {
    for (let j = 0; j < combatants.length; j++) {
      const tgt = combatants[j];
      if (!deps.isHostile(tgt, p.owner, p.ownerTeam)) continue;
      const tx = tgt.x;
      const ty = tgt.y;
      const tw = tgt.w || 24;
      const th = tgt.h || 70;
      const res = closestPointOnSegmentToBox(p.prevX, p.prevY, p.x, p.y, tx - 8, ty - 8, tx + tw + 8, ty + th + 8, segHitScratch);
      if (res.hit) {
        detonateP01Flak(p, res.qx, res.qy, combatants, tgt, false, 0, -1, null, deps);
        p.active = false;
        return;
      }
    }

    // Airburst flak: zblizeniowa detonacja na celach w locie po bezpiecznym dystansie
    if (p.airburstRadius > 0 && p.distTraveled >= (p.airburstArmDist || 260)) {
      const abRadSq = p.airburstRadius * p.airburstRadius;
      for (let j = 0; j < combatants.length; j++) {
        const tgt = combatants[j];
        if (!deps.isHostile(tgt, p.owner, p.ownerTeam)) continue;
        if (tgt.onGround) continue;
        const tx = tgt.x;
        const ty = tgt.y;
        const tw = tgt.w || 24;
        const th = tgt.h || 70;
        const res = closestPointOnSegmentToBox(p.prevX, p.prevY, p.x, p.y, tx, ty, tx + tw, ty + th, segHitScratch);
        if (res.distSq <= abRadSq) {
          detonateP01Flak(p, res.qx, res.qy, combatants, null, true, 0, -1, null, deps);
          p.active = false;
          return;
        }
      }
    }
  }
}

export function stepP01FallbackProjectile(p, combatants, deps) {
  const ignoreOwn = p.distTraveled < P01_IGNORE_OWN_DIST;
  const wallHit = deps.raycastPolygons(p.prevX, p.prevY, p.x, p.y, ignoreOwn ? p.planetoidId : null);
  if (wallHit && wallHit.hit) {
    deps.applyBulletImpulseToAsteroid(wallHit.plat, wallHit.x, wallHit.y, p.vx, p.vy, 'ORBITAL_AUTOCANNON', p.damage);
    detonateP01Flak(p, wallHit.x, wallHit.y, combatants, null, false, wallHit.nx, wallHit.ny, null, deps);
    p.active = false;
    return;
  }
  if (!Array.isArray(combatants)) return;
  for (let j = 0; j < combatants.length; j++) {
    const tgt = combatants[j];
    if (!deps.isHostile(tgt, p.owner, p.ownerTeam)) continue;
    const tx = tgt.x;
    const ty = tgt.y;
    const tw = tgt.w || 24;
    const th = tgt.h || 70;
    if (p.x >= tx - 8 && p.x <= tx + tw + 8 && p.y >= ty - 8 && p.y <= ty + th + 8) {
      const spd = Math.hypot(p.vx, p.vy) || 1;
      deps.applyDamage(tgt, p.damage, p.x, p.y, (p.vx / spd) * 4.5, (p.vy / spd) * 2.5 - 1.2, p.owner, p.ownerName, 'ORBITAL_AUTOCANNON');
      p.active = false;
      return;
    }
  }
}

export function updateP01Fx(safeDt, stepScale) {
  stepFlakFx(safeDt, stepScale);
}

export function tickP01Ambient(safeDt, ps) {
  tickP01BarrelVentSteam(safeDt, ps);
}

export function resetP01Turret() {
  resetFlakFx();
}
