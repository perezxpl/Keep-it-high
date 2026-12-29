// =============================================================================
// PLAYER/MATCHRESET.JS - CENTRALNY RESET STANU TYMCZASOWEGO MECZU
// Zeruje pancerz, killstreaki, podniesiona bron, statusy i statystyki rundy,
// zachowujac trwaly postep konta (XP, ranga, wyglad, ustawienia, zbrojownia).
// Standard: Zero emojis, ES Module, 0 cycles
// =============================================================================

import { WEAPONS, bullets, bulletParticles, cancelReload } from '../weapons/transform.js';
import { clearJuggernautMode } from './juggernaut.js';
import { resetCharacterPoseToStanding } from './spawnGrounder.js';
import { resetMovementFeelState } from './movementFeel.js';
import { resetPlayerFeedbackState } from './feedback.js';
import { resetPlayerRollState } from './roll.js';
import { resetTurboFlightState } from './turboFlight.js';
import { resetCameraImpulses } from '../camera/impulse.js';
import { clearCameraOverride } from '../cameraOverride.js';
import { extinguishCombatant } from '../weapons/flamethrower/burn.js';
import { clearFlamethrowerState } from '../weapons/flamethrower/state.js';
import { activeGlassShards } from '../weapons/molotov.js';
import {
  restorePlayerArmoryLoadout,
  clearPendingMatchLoadout
} from '../loadout/state.js';
import {
  activeProjectiles,
  clearRubbleParticles,
  clearExplosionEffects,
  clearExplosionCraters,
  clearGrenadeSmokeParticles
} from '../projectiles/state.js';
import { clearPlayerThrownTomahawks } from '../projectiles/tomahawk.js';
import { clearBulletCasings, clearExplosionParticles } from '../particles.js';
import { clearGore } from '../world/gore.js';
import { clearWorldParticles } from '../world/state.js';
import { clearBulletRendererEffects } from '../weapons/bulletRenderer.js';
import { clearBarrelExplosionParticles } from '../obstacles/state.js';
import { clearLightingState } from '../lighting/state.js';
import { hazardsState, resetHazardsState } from '../hazards/state.js';
import { resetPickups } from '../pickup/index.js';
import { resetCalloutMatchState } from '../callouts/logic.js';
import { initKillstreaks } from '../killstreaks/logic.js';
import { deathmatchState, resetDeathmatchState } from '../deathmatch/state.js';
import { resetCtfState } from '../ctf/state.js';
import { isZombieModeActive, resetZombieState } from '../zombie/state.js';
import { combatFeedState, resetCombatFeed } from '../ui/combatFeed.js';
import { clearXpPopups } from '../ui/rankHud.js';

export const DEFAULT_MATCH_WEAPON_AMMO = Object.freeze({
  AK47: { magSize: 30, currentAmmo: 30, reserveAmmo: 90, reloadTime: 2.0 },
  SHOTGUN: { magSize: 8, currentAmmo: 8, reserveAmmo: 64, reloadTime: 2.5 },
  SNIPER: { magSize: 5, currentAmmo: 5, reserveAmmo: 25, reloadTime: 2.8 },
  GLOCK: { magSize: 17, currentAmmo: 17, reserveAmmo: 68, reloadTime: 1.4 },
  REVOLVER: { magSize: 6, currentAmmo: 6, reserveAmmo: 36, reloadTime: 2.2 },
  SAWED_OFF: { magSize: 2, currentAmmo: 2, reserveAmmo: 18, reloadTime: 1.8 },
  RPG7: { magSize: 1, currentAmmo: 1, reserveAmmo: 3, reloadTime: 2.6 },
  FLAMETHROWER: { magSize: 100, currentAmmo: 100, reserveAmmo: 200, reloadTime: 2.6 },
  MINIGUN: { magSize: 150, currentAmmo: 150, reserveAmmo: 300, reloadTime: 3.5 }
});

/**
 * Przywraca domyslny zapas amunicji i resetuje timery przeladowania broni dla postaci.
 */
export function resetCombatantAmmo(entity) {
  if (!entity) return;
  if (!entity.ammo || typeof entity.ammo !== 'object') {
    entity.ammo = {};
  }
  for (const [wepId, def] of Object.entries(DEFAULT_MATCH_WEAPON_AMMO)) {
    const existing = entity.ammo[wepId];
    if (existing && typeof existing === 'object') {
      existing.magSize = def.magSize;
      existing.currentAmmo = def.currentAmmo;
      existing.reserveAmmo = def.reserveAmmo;
      existing.reloadTime = def.reloadTime;
      existing.reloadDuration = Math.round(def.reloadTime * 60);
      existing.isReloading = false;
      existing.reloadTimer = 0;
    } else {
      entity.ammo[wepId] = {
        magSize: def.magSize,
        currentAmmo: def.currentAmmo,
        reserveAmmo: def.reserveAmmo,
        reloadTime: def.reloadTime,
        reloadDuration: Math.round(def.reloadTime * 60),
        isReloading: false,
        reloadTimer: 0
      };
    }
  }
  entity.isReloading = false;
  entity.reloadTimer = 0;
  entity.reloadDuration = 0;
  entity.emptyAmmoAlert = 0;
}

/**
 * Zeruje tymczasowy pancerz, helmy, Juggernauta, efekty statusowe, statystyki rundy
 * oraz przywraca bazowy ekwipunek ze Zbrojowni dla pojedynczej postaci (gracz / bot).
 */
export function resetCombatantMatchState(entity, options = {}) {
  if (!entity) return;

  // 1. Pancerz, kamizelka kevlarowa, helm taktyczny i tryb Juggernaut
  clearJuggernautMode(entity);
  entity.isJuggernaut = false;
  entity.juggernautDeployAnim = 0;
  entity.carriedSentryCount = 0;
  entity.holdingFlareType = null;
  entity._flareFromDev = false;
  entity._flareThrowBlockFrames = 0;
  entity.hasVest = false;
  entity.vestHp = 0;
  entity.vestMaxHp = 60;
  entity.hasHelmet = false;
  entity.helmetHits = 0;
  entity.headshotImmunityTimer = 0;
  if (entity.visuals && typeof entity.visuals === 'object') {
    entity.visuals.hasVest = false;
    entity.visuals.hasHelmet = false;
  }
  if (entity.customVisuals && typeof entity.customVisuals === 'object') {
    entity.customVisuals.hasVest = false;
    entity.customVisuals.hasHelmet = false;
  }

  // 2. Efekty statusowe i fizyka obrazen / zgonu
  extinguishCombatant(entity);
  entity.isDead = false;
  entity.isSquashed = false;
  entity.isCrushed = false;
  entity.isGibbed = false;
  entity.hasHead = true;
  entity.decapitated = false;
  entity.severedHead = null;
  entity.dismembered = {
    armFront: false,
    armBack: false,
    legFront: false,
    legBack: false
  };
  entity.isAcidDying = false;
  entity.acidDeath = {
    active: false,
    timer: 0,
    maxDuration: 1.2,
    splashTriggered: false,
    dissolved: false
  };
  entity.infected = false;
  entity.infectionTimer = 0;
  entity.zombieBiteCount = 0;
  entity.spawnProtectionTimer = 0;
  entity.staggerTimer = 0;
  entity.staggerLanded = false;
  entity.staggerRecoveryTimer = 0;
  entity.staggerImmunityTimer = 0;
  entity.slowTimer = 0;
  entity.bleedTimer = 0;
  entity.neckFountainTimer = 0;
  entity.respawnTimer = 0;
  entity.ragdoll = null;
  entity.deathImpulse = null;
  entity.deathHitPoint = null;
  entity.lastDamageImpulse = null;
  entity.lastDamageHitPoint = null;
  entity.killer = null;
  entity.killerBulletId = null;
  entity.killedByHeadshot = false;
  entity.lastAttacker = null;
  entity.lastAttackerTimer = 0;
  entity._dmDeathRecorded = false;
  entity._progKillRecorded = false;
  entity._fragRecorded = false;
  entity._calloutDeathRecorded = false;
  entity._droppedWeaponThisDeath = false;
  entity.axeThrown = false;
  entity.meleeBloodTimer = 0;

  // 3. Statystyki biezacego meczu
  entity.carryingFlagTeam = null;
  entity.kills = 0;
  entity.deaths = 0;
  entity.score = 0;
  entity.headshots = 0;
  entity.assists = 0;
  entity.fragCount = 0;
  entity.streak = 0;

  // 4. Ruch, pozycja i czyszczenie cooldownow
  const baseMaxHp = entity.currentClass?.stats?.maxHp || entity.currentClass?.stats?.hp || 100;
  entity.maxHp = baseMaxHp;
  entity.hp = baseMaxHp;
  const baseJetMax = entity.currentClass?.stats?.jetMax || entity.jetMax || 144;
  entity.jetMax = baseJetMax;
  entity.jetFuel = baseJetMax;

  resetCharacterPoseToStanding(entity, { facing: entity.facing });
  resetMovementFeelState(entity);
  resetPlayerFeedbackState(entity);
  resetPlayerRollState(entity);
  resetTurboFlightState(entity);
  entity.shootCooldown = 0;
  entity.grenadeCooldown = 0;

  // 5. Ekwipunek bazowy ze Zbrojowni i usuniecie broni / granatow z poprzedniego meczu
  if (!options.preservePendingLoadout) {
    clearPendingMatchLoadout(entity);
  }
  clearPlayerThrownTomahawks(entity);
  resetCombatantAmmo(entity);

  if (!entity.isBot && !entity.isRemote) {
    cancelReload(entity, entity.currentWeapon);
    restorePlayerArmoryLoadout(entity);
  } else if (entity.isBot) {
    const fallbackWep = (entity.combatRole === 'RECON')
      ? WEAPONS.SNIPER
      : ((entity.combatRole === 'BREACHER') ? WEAPONS.SHOTGUN : WEAPONS.AK47);
    if (fallbackWep) {
      entity.currentWeapon = fallbackWep;
      entity._previousFirearm = fallbackWep;
    }
  }
}

export function clearAllVisualEffects() {
  if (Array.isArray(bullets)) bullets.length = 0;
  if (Array.isArray(bulletParticles)) bulletParticles.length = 0;
  if (Array.isArray(activeProjectiles)) activeProjectiles.length = 0;
  if (Array.isArray(activeGlassShards)) activeGlassShards.length = 0;
  clearRubbleParticles();
  clearExplosionEffects();
  clearExplosionCraters();
  clearGrenadeSmokeParticles();
  clearFlamethrowerState();
  clearBulletCasings();
  clearExplosionParticles();
  clearBulletRendererEffects();
  clearWorldParticles();
  clearBarrelExplosionParticles();
  clearGore();
  clearLightingState();
}

/**
 * Centralny reset calego tymczasowego stanu meczowego (gracz, boty, zdalni gracze,
 * killstreaki, bronie na ziemi, pociski, ogien, efekty i statystyki rundy).
 */
export function resetAllMatchState(context = {}) {
  const {
    player = null,
    bots = [],
    remotePlayers = [],
    networkState = null,
    resetArenaFn = null,
    resetRemotePlayerMatchFn = null,
    resetDeathmatch = false,
    resetArena = false,
    resetZombie = true,
    forceResetZombie = false,
    resetHazards = true
  } = context;

  // 1. Podsystemy swiata, killstreaków, pickupów i efektów bitewnych
  if (resetArena && typeof resetArenaFn === 'function') {
    resetArenaFn();
  }
  if (resetZombie && (!isZombieModeActive() || forceResetZombie)) {
    resetZombieState();
  }

  initKillstreaks();
  resetCalloutMatchState();
  resetPickups();

  if (resetDeathmatch) {
    resetDeathmatchState();
    resetCtfState();
  } else if (deathmatchState && deathmatchState.active) {
    deathmatchState.teamScores.CYAN = 0;
    deathmatchState.teamScores.ORANGE = 0;
    if (Array.isArray(deathmatchState.participants)) {
      for (const pEntry of deathmatchState.participants) {
        if (!pEntry) continue;
        pEntry.kills = 0;
        pEntry.deaths = 0;
        pEntry.points = 0;
      }
    }
  }

  // 2. Czyszczenie pociskow, granatow, ognia, odlamkow i krwawych sladow
  clearAllVisualEffects();
  resetCameraImpulses();
  clearCameraOverride();

  if (resetHazards) {
    resetHazardsState();
    hazardsState.currentArenaId = null;
  }

  if (combatFeedState) {
    resetCombatFeed();
  }
  clearXpPopups();

  // 3. Reset postaci lokalnego gracza i botów
  if (player) {
    resetCombatantMatchState(player);
  }
  if (Array.isArray(bots)) {
    for (const b of bots) {
      if (b) resetCombatantMatchState(b);
    }
  }

  // 4. Reset zdalnych graczy i flag wysyłania stanu w multiplayerze
  if (Array.isArray(remotePlayers)) {
    for (const rp of remotePlayers) {
      if (!rp) continue;
      if (typeof resetRemotePlayerMatchFn === 'function') {
        resetRemotePlayerMatchFn(rp);
      } else {
        resetCombatantMatchState(rp);
      }
    }
  }

  // Dodatkowe czyszczenie po resecie postaci/areny, aby zadna resztkowa kropla nie przetrwala
  clearGore();

  if (networkState && typeof networkState === 'object') {
    networkState.lastStateSent = 0;
    networkState.lastBotsStateReceivedAt = 0;
    networkState.matchEnteredAt = 0;
    networkState._lastSentIsDead = false;
  }
}
