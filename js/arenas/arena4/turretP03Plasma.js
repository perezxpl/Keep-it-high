// =========================================================================
// ARENAS/ARENA4/TURRETP03PLASMA.JS - DZIALO P-03 BASTION (RAILGUN / PLAZMA)
// Logika bojowa dziala szynowo-plazmowego P-03:
// - prealokowana pula wiazek orbitalBeams (0 alokacji w petli),
// - cykl ladowania railCharging / railChargeTimer i podglad konca linii,
// - przeszywajacy raycast przez cele i skaly, impuls dla dryfujacych skal,
// - obrazenia, odrzut, czas zaniku wiazki orbitalBeams oraz audio P-03.
// Czysty modul-lisc (0 importow, 0 cykli DAG). ZERO EMOJIS.
// =========================================================================

export const MAX_ORBITAL_BEAMS = 8;

export const orbitalBeams = new Array(MAX_ORBITAL_BEAMS);
for (let i = 0; i < MAX_ORBITAL_BEAMS; i++) {
  orbitalBeams[i] = { active: false, x1: 0, y1: 0, x2: 0, y2: 0, life: 0, maxLife: 0.28, color: '#a855f7' };
}

let _beamCursor = 0;

function clamp(v, lo, hi) {
  return v < lo ? lo : (v > hi ? hi : v);
}

export function allocOrbitalBeam(x1, y1, x2, y2, color, maxLife = 0.28) {
  let slot = null;
  for (let i = 0; i < MAX_ORBITAL_BEAMS; i++) {
    const idx = (_beamCursor + i) % MAX_ORBITAL_BEAMS;
    if (!orbitalBeams[idx].active) {
      slot = orbitalBeams[idx];
      _beamCursor = (idx + 1) % MAX_ORBITAL_BEAMS;
      break;
    }
  }
  if (!slot) {
    slot = orbitalBeams[_beamCursor];
    _beamCursor = (_beamCursor + 1) % MAX_ORBITAL_BEAMS;
  }
  slot.active = true;
  slot.x1 = x1;
  slot.y1 = y1;
  slot.x2 = x2;
  slot.y2 = y2;
  slot.life = maxLife;
  slot.maxLife = maxLife;
  slot.color = color;
  return slot;
}

export function fireP03PlasmaShot(ps, cosA, sinA, muzzleLen, combatants, fromNetwork, deps) {
  const tDef = ps.def.turret;
  const ctrl = deps.controlState;
  const hooks = deps.getHooks();

  const kick = tDef.recoilKick || 14;
  ps.railRecoil = kick;
  ps.railHeat = 1.0;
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

  // Przeszywajacy strzal szynowy: przebija wszystkie cele na linii az do grubej skaly
  const endX = mx + cosA * (tDef.range || 5000);
  const endY = my + sinA * (tDef.range || 5000);
  const wallHit = deps.raycastPolygons(mx, my, endX, endY, ps.id);
  const fx2 = wallHit ? wallHit.x : endX;
  const fy2 = wallHit ? wallHit.y : endY;

  if (wallHit && wallHit.plat) {
    deps.applyBulletImpulseToAsteroid(wallHit.plat, fx2, fy2, cosA, sinA, 'ORBITAL_RAILGUN', tDef.damage);
  }

  allocOrbitalBeam(mx, my, fx2, fy2, ps.def.hasBakedStation ? '#38bdf8' : tDef.color, 0.32);

  const segDx = fx2 - mx;
  const segDy = fy2 - my;
  const segLenSq = Math.max(1, segDx * segDx + segDy * segDy);
  if (Array.isArray(combatants)) {
    for (let i = 0; i < combatants.length; i++) {
      const tgt = combatants[i];
      if (!deps.isHostile(tgt, ctrl.owner, ctrl.ownerTeam)) continue;
      const cx = tgt.x + (tgt.w || 24) * 0.5;
      const cy = tgt.y + (tgt.h || 70) * 0.5;
      const proj = clamp(((cx - mx) * segDx + (cy - my) * segDy) / segLenSq, 0, 1);
      const qx = mx + segDx * proj;
      const qy = my + segDy * proj;
      const dSq = (cx - qx) * (cx - qx) + (cy - qy) * (cy - qy);
      if (dSq <= 34 * 34) {
        deps.applyDamage(
          tgt,
          tDef.damage,
          qx,
          qy,
          cosA * 10.5,
          sinA * 6.5 - 3.2,
          ctrl.owner,
          ctrl.ownerName,
          'ORBITAL_RAILGUN'
        );
      }
    }
  }

  if (hooks) {
    if (typeof hooks.screenShake === 'function') hooks.screenShake(9);
    if (typeof hooks.playSound === 'function') hooks.playSound('sniper_shot', { x: mx, y: my });
    if (wallHit && typeof hooks.spawnSparks === 'function') hooks.spawnSparks(fx2, fy2, '#c084fc', 12);
    if (typeof hooks.addLight === 'function') {
      hooks.addLight({ x: mx, y: my, radius: 340, color: '#a855f7', intensity: 1.0, duration: 0.24, expand: true });
    }
  }
}

export function updateP03Control(ps, safeDt, combatants, fireFn, deps) {
  const tDef = ps.def.turret;
  const ctrl = deps.controlState;

  // Krotki sygnal linii lasera przed strzalem
  if (ctrl.railCharging) {
    ctrl.railChargeTimer += safeDt;
    const cTime = tDef.chargeTime || 0.42;
    ps.chargeRatio = Math.min(1, ctrl.railChargeTimer / cTime);
    const aimA = ps.turretWorldAngle;
    const mLen = (tDef.muzzleOffset && typeof tDef.muzzleOffset.x === 'number')
      ? tDef.muzzleOffset.x
      : (tDef.barrelLen || 44);
    const sx = ps.turretX + Math.cos(aimA) * mLen;
    const sy = ps.turretY + Math.sin(aimA) * mLen;
    const ex = sx + Math.cos(aimA) * (tDef.range || 5000);
    const ey = sy + Math.sin(aimA) * (tDef.range || 5000);
    const hit = deps.raycastPolygons(sx, sy, ex, ey, ps.id);
    ctrl.railAimEndX = hit ? hit.x : ex;
    ctrl.railAimEndY = hit ? hit.y : ey;

    if (ctrl.railChargeTimer >= cTime) {
      ctrl.railCharging = false;
      ctrl.railChargeTimer = 0;
      ps.chargeRatio = 0;
      fireFn(ps, aimA, combatants, false);
    }
  } else if (ctrl.inputFiring && ctrl.fireCooldown <= 0 && ctrl.ammoLeft > 0) {
    ctrl.railCharging = true;
    ctrl.railChargeTimer = 0;
    ps.chargeRatio = 0.02;
    const hooks = deps.getHooks();
    if (hooks && typeof hooks.playSound === 'function') {
      hooks.playSound('ui_click', { x: ps.turretX, y: ps.turretY });
    }
  } else {
    ps.chargeRatio = 0;
  }
}

export function updateP03Beams(safeDt) {
  for (let i = 0; i < MAX_ORBITAL_BEAMS; i++) {
    const bm = orbitalBeams[i];
    if (!bm.active) continue;
    bm.life -= safeDt;
    if (bm.life <= 0) bm.active = false;
  }
}

export function resetP03Turret(deps) {
  for (let i = 0; i < MAX_ORBITAL_BEAMS; i++) {
    orbitalBeams[i].active = false;
  }
  _beamCursor = 0;
  deps.controlState.railCharging = false;
  deps.controlState.railChargeTimer = 0;
}
