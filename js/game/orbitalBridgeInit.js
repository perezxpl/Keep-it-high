// =========================================================================
// JS/GAME/ORBITALBRIDGEINIT.JS - PODPIECIE HOOKOW SILNIKA POD ARENE 4
// Rejestruje callbacki efektow (wybuchy, ogien, iskry, dzwiek, siec, beczki)
// w bezcyklicznym moscie js/killstreaks/arenaSpecialBridge.js.
// ZERO EMOJIS.
// =========================================================================

import { registerOrbitalEngineHooks } from '../killstreaks/arenaSpecialBridge.js';
import { spawnExplosionEffect } from '../projectiles.js';
import { spawnBulletSparks } from '../weapons.js';
import { activeSurfaceFires, activeFuelGlobs } from '../weapons/flamethrower/state.js';
import { BurningFuelGlob } from '../weapons/flamethrower/surfaceFire.js';
import { igniteCombatant } from '../weapons/flamethrower/burn.js';
import { hazardsState } from '../hazards/state.js';
import { damageBarrel } from '../hazards/logic.js';
import { triggerScreenShake } from '../camera.js';
import { playSound } from '../audio/index.js';
import { addDynamicLight } from '../lighting/index.js';
import { triggerCombatFeedBanner } from '../ui/combatFeed.js';

let _initialized = false;

export function initOrbitalEngineHooks() {
  if (_initialized) return;
  _initialized = true;

  registerOrbitalEngineHooks({
    spawnExplosion(x, y, radius) {
      try { spawnExplosionEffect(x, y, radius); } catch (_) {}
    },
    spawnNapalmFire(x, y, owner, team) {
      try {
        for (let i = 0; i < 6; i++) {
          const spreadAngle = -Math.PI * 0.85 + (i / 5) * Math.PI * 0.70;
          const spd = 2.4 + (i % 3) * 1.4;
          activeFuelGlobs.push(new BurningFuelGlob(
            x,
            y - 6,
            Math.cos(spreadAngle) * spd,
            Math.sin(spreadAngle) * spd - 1.5,
            owner,
            team,
            1.15,
            3.6
          ));
        }
      } catch (_) {}
    },
    spawnSparks(x, y, color, count) {
      try { spawnBulletSparks(x, y, color || '#38bdf8', count || 6); } catch (_) {}
    },
    screenShake(intensity) {
      try { triggerScreenShake(intensity || 4); } catch (_) {}
    },
    playSound(id, opts) {
      try { playSound(id, opts); } catch (_) {}
    },
    addLight(lightDef) {
      try { addDynamicLight(lightDef); } catch (_) {}
    },
    combatFeed(type, msg) {
      try { triggerCombatFeedBanner(type, msg); } catch (_) {}
    },
    sendKillstreakEvent(payload, owner) {
      if (typeof window !== 'undefined' && typeof window.sendKillstreakEvent === 'function') {
        window.sendKillstreakEvent(payload, owner);
      }
    },
    getActiveSurfaceFires() {
      return activeSurfaceFires;
    },
    getActiveBarrels() {
      return hazardsState.barrels;
    },
    damageBarrel(barrel, dmg, attacker, vx, vy) {
      try { damageBarrel(barrel, dmg, attacker, vx, vy); } catch (_) {}
    },
    igniteCombatant(target, attacker, durationFrames, options) {
      try { igniteCombatant(target, attacker, durationFrames, options); } catch (_) {}
    }
  });
}
