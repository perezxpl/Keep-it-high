// =========================================================================
// JS/CTF/LOGIC.JS - LOGIKA TRYBU CTF, FIZYKA FLAGI, AI 5v5, AUDIO I SYNC
// ZERO EMOJIS, ZERO export let, zero alokacji w goracych petlach
// =========================================================================

import {
  CTF_SCORE_LIMIT,
  CTF_RETURN_TIMEOUT,
  CTF_PICKUP_RADIUS,
  CTF_CAPTURE_RADIUS,
  CTF_DROP_REGRAB_COOLDOWN,
  CTF_FLAG_STATES,
  ctfState,
  normalizeCtfArenaKey,
  getCtfBaseDefaults,
  getTeamFlagKey,
  getEnemyFlagKey,
  getCombatantCtfId,
  getCarriedFlagForEntity,
  resetCtfState
} from './state.js';
import { findPlatformLandingY } from '../particles/particleCollisions.js';
import { getPolygonWalkableSurfaceInfoAtX } from '../obstacles/polygonCollision.js';
import { audioState } from '../audio/state.js';
import { ensureAudioContext } from '../audio/logic.js';
import { triggerCombatFeedBanner } from '../ui/combatFeed.js';
import {
  deathmatchState,
  DEATHMATCH_MODES,
  DEATHMATCH_PHASES,
  TEAMS,
  finishDeathmatch
} from '../deathmatch/index.js';
import { getActiveArena } from '../arenas/index.js';
import { arena5State } from '../arenas/arena5/state.js';

const FLAG_GRAVITY = 680;
const FLAG_BOUNCE = 0.28;
const FLAG_THROW_SPEED = 460;
const _flagList = [ctfState.flags.blue, ctfState.flags.red];
const _teamBotsScratch = { CYAN: [], ORANGE: [] };

/**
 * Krotkie, dyskretne sygnaly dzwiekowe Web Audio dla zdarzen CTF (bez plikow audio, bezpieczne na iOS).
 */
export function playCtfSound(eventType) {
  if (audioState.muted) return false;
  if ((audioState.sfxVolume ?? 1) <= 0.001 || (audioState.masterVolume ?? 1) <= 0.001) return false;
  if (audioState.gameState === 'MENU') return false;

  const ctx = audioState.ctx || ensureAudioContext(false);
  if (!ctx || ctx.state !== 'running') return false;
  const dest = audioState.sfxGain || audioState.masterGain || ctx.destination;
  if (!dest) return false;

  try {
    const now = ctx.currentTime + 0.004;
    const playTone = (type, f0, f1, delay, dur, amp) => {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(f0, now + delay);
      if (f1 !== f0) {
        osc.frequency.exponentialRampToValueAtTime(f1, now + delay + dur);
      }
      g.gain.setValueAtTime(0.0001, now + delay);
      g.gain.linearRampToValueAtTime(amp, now + delay + 0.012);
      g.gain.exponentialRampToValueAtTime(0.0001, now + delay + dur);
      osc.connect(g);
      g.connect(dest);
      osc.start(now + delay);
      osc.stop(now + delay + dur + 0.01);
    };

    if (eventType === 'capture') {
      playTone('triangle', 523.25, 523.25, 0.00, 0.14, 0.28);
      playTone('triangle', 659.25, 659.25, 0.09, 0.16, 0.28);
      playTone('triangle', 783.99, 1046.5, 0.18, 0.26, 0.30);
    } else if (eventType === 'steal') {
      playTone('sawtooth', 330, 494, 0.00, 0.14, 0.16);
      playTone('triangle', 494, 622, 0.08, 0.14, 0.20);
    } else if (eventType === 'return') {
      playTone('sine', 440, 660, 0.00, 0.15, 0.22);
      playTone('sine', 660, 880, 0.08, 0.14, 0.18);
    } else if (eventType === 'drop') {
      playTone('triangle', 320, 190, 0.00, 0.10, 0.16);
    }
    return true;
  } catch (_) {
    return false;
  }
}

/**
 * Dociska punkt (x, refY) do najblizszej solidnej powierzchni podloza lub platformy.
 * Zapobiega wiszeniu masztu w powietrzu i stawianiu nad strefa smierci.
 */
export function snapCtfPointToSurface(x, refY, arenaKey, activeArena, platforms, groundY = 1200) {
  const key = normalizeCtfArenaKey(arenaKey);
  if (key === 'ARENA_5') {
    const floorY = (typeof arena5State?.currentFloorY === 'number') ? arena5State.currentFloorY : 1200;
    const platY = findPlatformLandingY(x, refY - 220, floorY + 20, floorY, platforms);
    return (platY !== Infinity && platY <= floorY) ? platY : floorY;
  }

  let bestY = Infinity;
  const searchTop = refY - 140;
  const searchBot = refY + 260;

  if (Array.isArray(platforms)) {
    for (let i = 0; i < platforms.length; i++) {
      const p = platforms[i];
      if (!p || p.destroyed || p.isDestroyed || p.intact === false || p.solid === false || p.isPlatform === false || p.isWall || p.isVine) continue;

      if (p.isClosedPolygon || (Array.isArray(p.polygon) && p.polygon.length >= 3)) {
        const b = p._polyBounds;
        if (b && (x < b.minX - 6 || x > b.maxX + 6)) continue;
        const info = getPolygonWalkableSurfaceInfoAtX(p.polygon, x);
        if (info && info.surfaceY >= searchTop && info.surfaceY <= searchBot && info.surfaceY < bestY) {
          bestY = info.surfaceY;
        }
        continue;
      }

      if (typeof p.x === 'number' && typeof p.w === 'number' && x >= p.x + 8 && x <= p.x + p.w - 8) {
        const topY = typeof p.y === 'number' ? p.y : (typeof p.relY === 'number' ? groundY - p.relY : Infinity);
        if (topY >= searchTop && topY <= searchBot && topY < bestY) {
          bestY = topY;
        }
      }
    }
  }

  if (bestY < Infinity) return bestY;

  const landed = findPlatformLandingY(x, searchTop, searchBot, groundY, platforms);
  if (landed !== Infinity) return landed;
  return refY;
}

function getArenaHorizontalBounds(arenaKey, activeArena) {
  if (arenaKey === 'ARENA_5') return { minX: 40, maxX: 1560 };
  if (arenaKey === 'ARENA_4') {
    const w = (activeArena && typeof activeArena.width === 'number') ? activeArena.width : 6600;
    return { minX: 65, maxX: Math.max(800, w - 65) };
  }
  if (arenaKey === 'ARENA_3') return { minX: 40, maxX: 4360 };
  const w = (activeArena && typeof activeArena.width === 'number') ? activeArena.width : 4000;
  return { minX: 40, maxX: Math.max(800, w - 40) };
}

function isFlagInDeathZone(flag, arenaKey, activeArena) {
  const bounds = getArenaHorizontalBounds(arenaKey, activeArena);
  if (flag.x < bounds.minX - 35 || flag.x > bounds.maxX + 35) return true;
  if (arenaKey === 'ARENA_1') {
    const abyssY = (activeArena && typeof activeArena.abyssDeathY === 'number') ? activeArena.abyssDeathY : 3680;
    return flag.y >= abyssY - 20;
  }
  if (arenaKey === 'ARENA_2') {
    const acidY = (activeArena?.acidSurge && typeof activeArena.acidSurge.currentY === 'number')
      ? activeArena.acidSurge.currentY
      : (activeArena?.hazardZoneY ?? 2260);
    return flag.y >= acidY - 8;
  }
  if (arenaKey === 'ARENA_3') {
    const riverY = (typeof activeArena?.waterY === 'number' ? activeArena.waterY : 1245) + 18;
    const inRiver = (flag.x >= 1560 && flag.x <= 2840 && flag.y >= riverY);
    return inRiver || flag.y >= 1360;
  }
  if (arenaKey === 'ARENA_5') {
    const recY = (typeof arena5State?.recyclerY === 'number') ? arena5State.recyclerY : 1500;
    return flag.y >= recY - 10;
  }
  if (arenaKey === 'ARENA_4') {
    const hazardY = (activeArena && typeof activeArena.hazardZoneY === 'number') ? activeArena.hazardZoneY : 3520;
    return flag.y >= hazardY;
  }
  return flag.y >= 2400;
}

function returnFlagToBase(flag, announce = true, reasonText = null) {
  if (!flag) return;
  if (flag.carrierRef) {
    flag.carrierRef.carryingFlagTeam = null;
  }
  flag.state = CTF_FLAG_STATES.AT_BASE;
  flag.x = flag.baseX;
  flag.y = flag.baseY;
  flag.vx = 0;
  flag.vy = 0;
  flag.grounded = true;
  flag.carrierId = null;
  flag.carrierRef = null;
  flag.returnTimer = 0;
  flag.dropCooldown = 0;
  flag.droppedById = null;
  ctfState.dirtySync = true;

  if (announce) {
    const label = flag.team === TEAMS.CYAN ? 'NIEBIESKICH' : 'CZERWONYCH';
    triggerCombatFeedBanner('SYSTEM', reasonText || `FLAGA ${label} WRÓCIŁA DO BAZY`);
    playCtfSound('return');
  }
}

function dropFlagFromCarrier(flag, impulseVx = 0, impulseVy = -180, throwerId = null, regrabCd = 0) {
  if (!flag) return;
  const prevCarrier = flag.carrierRef;
  if (prevCarrier) {
    flag.x = prevCarrier.x + (prevCarrier.w || 24) * 0.5;
    flag.y = prevCarrier.y + (prevCarrier.h || 70) * 0.55;
    prevCarrier.carryingFlagTeam = null;
  }
  flag.state = CTF_FLAG_STATES.DROPPED;
  flag.carrierId = null;
  flag.carrierRef = null;
  flag.vx = impulseVx;
  flag.vy = impulseVy;
  flag.grounded = false;
  flag.returnTimer = CTF_RETURN_TIMEOUT;
  flag.dropCooldown = regrabCd;
  flag.droppedById = throwerId;
  ctfState.dirtySync = true;
}

function attachFlagToCarrier(flag, entity, announce = true) {
  if (!flag || !entity) return;
  const cid = getCombatantCtfId(entity);
  flag.state = CTF_FLAG_STATES.CARRIED;
  flag.carrierId = cid;
  flag.carrierRef = entity;
  flag.vx = 0;
  flag.vy = 0;
  flag.grounded = false;
  flag.returnTimer = 0;
  flag.dropCooldown = 0;
  flag.droppedById = null;
  flag.x = entity.x + (entity.w || 24) * 0.5;
  flag.y = entity.y + (entity.h || 70) * 0.4;
  entity.carryingFlagTeam = flag.team;
  ctfState.dirtySync = true;

  if (announce) {
    const thiefTeam = (entity.team === TEAMS.CYAN) ? 'NIEBIESCY' : 'CZERWONI';
    triggerCombatFeedBanner('SYSTEM', `${thiefTeam} UKRADLI FLAGĘ!`);
    playCtfSound('steal');
  }
}

/**
 * Inicjalizuje sesje CTF na aktywnej arenie i dociska obie bazy do powierzchni platform.
 */
export function initCtfMatch(arenaId, activeArena = null, platforms = null, groundY = 1200) {
  const arena = activeArena || (typeof getActiveArena === 'function' ? getActiveArena() : null);
  const key = normalizeCtfArenaKey(arenaId || arena?.id || 'ARENA_2');
  resetCtfState(key);
  ctfState.active = true;

  const platList = Array.isArray(platforms)
    ? platforms
    : (Array.isArray(arena?.platforms) ? arena.platforms : ((typeof window !== 'undefined' && Array.isArray(window.ARENA_PLATFORMS)) ? window.ARENA_PLATFORMS : []));
  const bases = getCtfBaseDefaults(key);

  const blueY = snapCtfPointToSurface(bases.blue.x, bases.blue.y, key, arena, platList, groundY);
  const redY = snapCtfPointToSurface(bases.red.x, bases.red.y, key, arena, platList, groundY);

  ctfState.flags.blue.baseX = bases.blue.x;
  ctfState.flags.blue.baseY = blueY;
  ctfState.flags.blue.x = bases.blue.x;
  ctfState.flags.blue.y = blueY;

  ctfState.flags.red.baseX = bases.red.x;
  ctfState.flags.red.baseY = redY;
  ctfState.flags.red.x = bases.red.x;
  ctfState.flags.red.y = redY;

  if (deathmatchState) {
    deathmatchState.teamScores[TEAMS.CYAN] = 0;
    deathmatchState.teamScores[TEAMS.ORANGE] = 0;
  }
  ctfState.dirtySync = true;
}

export function stopCtfMatch(combatants = null) {
  if (Array.isArray(combatants)) {
    for (let i = 0; i < combatants.length; i++) {
      if (combatants[i]) combatants[i].carryingFlagTeam = null;
    }
  }
  ctfState.active = false;
  ctfState.mobileDropBtn.visible = false;
}

/**
 * Rzut / podanie niesionej flagi w kierunku celowania (klawisz F na PC, przycisk na mobile).
 */
export function throwOrDropCarriedFlag(entity, aimX = null, aimY = null, options = {}) {
  if (!ctfState.active || !entity || entity.isDead) return false;
  const flag = getCarriedFlagForEntity(entity);
  if (!flag) return false;

  const isNetClient = !options.authoritative && typeof window !== 'undefined' && typeof window.isMatchClient === 'function' && window.isMatchClient();
  if (isNetClient) {
    if (typeof window.broadcastNetworkPacket === 'function') {
      window.broadcastNetworkPacket({
        type: 'ctf_drop',
        aimX: typeof aimX === 'number' ? Math.round(aimX) : Math.round(entity.aimX || (entity.x + (entity.facing || 1) * 120)),
        aimY: typeof aimY === 'number' ? Math.round(aimY) : Math.round(entity.aimY || entity.y)
      });
    }
    return true;
  }

  const cx = entity.x + (entity.w || 24) * 0.5;
  const cy = entity.y + (entity.h || 70) * 0.45;
  const tx = (typeof aimX === 'number' && Number.isFinite(aimX)) ? aimX : (typeof entity.aimX === 'number' ? entity.aimX : cx + (entity.facing || 1) * 140);
  const ty = (typeof aimY === 'number' && Number.isFinite(aimY)) ? aimY : (typeof entity.aimY === 'number' ? entity.aimY : cy - 40);

  let dx = tx - cx;
  let dy = ty - cy;
  const len = Math.hypot(dx, dy);
  if (len > 1) {
    dx /= len;
    dy /= len;
  } else {
    dx = entity.facing >= 0 ? 1 : -1;
    dy = -0.35;
  }

  const vx = dx * FLAG_THROW_SPEED;
  const vy = Math.min(-120, dy * FLAG_THROW_SPEED - 110);
  dropFlagFromCarrier(flag, vx, vy, getCombatantCtfId(entity), CTF_DROP_REGRAB_COOLDOWN);
  playCtfSound('drop');
  return true;
}

function findCombatantByCtfId(combatants, cid) {
  if (!cid || !Array.isArray(combatants)) return null;
  for (let i = 0; i < combatants.length; i++) {
    const c = combatants[i];
    if (c && getCombatantCtfId(c) === cid) return c;
  }
  return null;
}

/**
 * Dynamiczny przydzial rol AI 5v5 dla kazdej druzyny (co 0.5 s):
 * - CARRIER: wraca do bazy / broni sie gdy wlasna flaga skradziona
 * - INTERCEPT (do 2 botow): sciga skradziona/upuszczona wlasna flage
 * - DEFEND (1 bot): pilnuje bazy wlasnej druzyny
 * - ATTACK (pozostali 2-3): atakuja flage wroga lub eskortuja wlasnego nosiciela
 */
function updateCtfBotRoles(combatants) {
  _teamBotsScratch.CYAN.length = 0;
  _teamBotsScratch.ORANGE.length = 0;

  for (let i = 0; i < combatants.length; i++) {
    const c = combatants[i];
    if (!c || !c.isBot || !c.active) continue;
    if (c.team === TEAMS.CYAN) _teamBotsScratch.CYAN.push(c);
    else if (c.team === TEAMS.ORANGE) _teamBotsScratch.ORANGE.push(c);
  }

  const teams = [TEAMS.CYAN, TEAMS.ORANGE];
  for (let t = 0; t < 2; t++) {
    const team = teams[t];
    const teamBots = _teamBotsScratch[team];
    const ownFlag = ctfState.flags[getTeamFlagKey(team)];
    const enemyFlag = ctfState.flags[getEnemyFlagKey(team)];
    const ownThreatened = (ownFlag.state !== CTF_FLAG_STATES.AT_BASE);
    let interceptorsAssigned = 0;
    let defendersAssigned = 0;

    for (let i = 0; i < teamBots.length; i++) {
      const b = teamBots[i];
      const bid = getCombatantCtfId(b);
      if (!bid) continue;
      let slot = ctfState.botRoles[bid];
      if (!slot) {
        slot = { role: 'ATTACK', x: enemyFlag.x, y: enemyFlag.y, targetId: 'ctf_attack' };
        ctfState.botRoles[bid] = slot;
      }

      // 1. Nosiciel flagi wroga
      if (enemyFlag.state === CTF_FLAG_STATES.CARRIED && (enemyFlag.carrierRef === b || enemyFlag.carrierId === bid)) {
        slot.role = 'CARRIER';
        if (ownFlag.state === CTF_FLAG_STATES.AT_BASE) {
          slot.x = ownFlag.baseX;
          slot.y = ownFlag.baseY - 36;
          slot.targetId = 'ctf_score_home';
        } else {
          // Wlasna flaga skradziona: trzymaj sie defensywnie blisko bazy lub poluj na wrogiego nosiciela
          slot.x = ownFlag.baseX + (team === TEAMS.CYAN ? 110 : -110);
          slot.y = ownFlag.baseY - 36;
          slot.targetId = 'ctf_hold_base';
        }
        continue;
      }

      // 2. Posicg / Odzyskanie (do 2 botow gdy wlasna flaga skradziona lub upuszczona)
      if (ownThreatened && interceptorsAssigned < 2) {
        interceptorsAssigned++;
        slot.role = 'INTERCEPT';
        slot.x = ownFlag.x;
        slot.y = ownFlag.y - 24;
        slot.targetId = 'ctf_recover_own';
        continue;
      }

      // 3. Obronca (1 bot pilnuje okolic wlasnej bazy)
      if (defendersAssigned < 1) {
        defendersAssigned++;
        slot.role = 'DEFEND';
        const patrolOffset = (team === TEAMS.CYAN ? 95 : -95);
        slot.x = ownFlag.baseX + patrolOffset;
        slot.y = ownFlag.baseY - 36;
        slot.targetId = 'ctf_defend_base';
        continue;
      }

      // 4. Atakujacy / Eskorta
      if (enemyFlag.state === CTF_FLAG_STATES.CARRIED && enemyFlag.carrierRef && enemyFlag.carrierRef.team === team) {
        slot.role = 'ESCORT';
        slot.x = enemyFlag.x + ((i % 2 === 0) ? -70 : 70);
        slot.y = enemyFlag.y - 24;
        slot.targetId = 'ctf_escort_carrier';
      } else {
        slot.role = 'ATTACK';
        slot.x = enemyFlag.x;
        slot.y = enemyFlag.y - 24;
        slot.targetId = 'ctf_steal_enemy';
      }
    }
  }
}

/**
 * Zwraca biezacy cel makro AI dla bota w trybie CTF (bez alokacji).
 */
export function getCtfBotObjective(bot, outObj) {
  if (!ctfState.active || !bot || !outObj) return null;
  const bid = getCombatantCtfId(bot);
  const roleData = bid ? ctfState.botRoles[bid] : null;
  if (!roleData) {
    const enemyFlag = ctfState.flags[getEnemyFlagKey(bot.team)];
    outObj.active = true;
    outObj.x = enemyFlag.x;
    outObj.y = enemyFlag.y - 24;
    outObj.id = 'ctf_steal_enemy';
    outObj.role = 'ATTACK';
    return outObj;
  }
  outObj.active = true;
  outObj.x = roleData.x;
  outObj.y = roleData.y;
  outObj.id = roleData.targetId;
  outObj.role = roleData.role;
  return outObj;
}

/**
 * Zwraca preferowany punkt spawnu po stronie bazy druzyny (Niebiescy -> lewa baza, Czerwoni -> prawa baza).
 */
export function getCtfTeamSpawnPoint(arena, team, fallbackSpawns = null) {
  if (!ctfState.active) return null;
  const flag = ctfState.flags[getTeamFlagKey(team)];
  const spawns = Array.isArray(fallbackSpawns) && fallbackSpawns.length > 0
    ? fallbackSpawns
    : (Array.isArray(arena?.spawns) ? arena.spawns : []);

  if (spawns.length > 0) {
    let best = null;
    let bestDist = Infinity;
    for (let i = 0; i < spawns.length; i++) {
      const s = spawns[i];
      if (!s || typeof s.x !== 'number') continue;
      const d = Math.hypot(s.x - flag.baseX, (s.y || flag.baseY) - flag.baseY);
      if (d < bestDist) {
        bestDist = d;
        best = s;
      }
    }
    if (best) return best;
  }

  return {
    x: flag.baseX + (team === TEAMS.CYAN ? 32 : -32),
    y: flag.baseY - 72,
    facing: team === TEAMS.CYAN ? 1 : -1
  };
}

/**
 * Glowna petla aktualizacji trybu CTF (wywolywana co klatke z js/main.js).
 */
export function updateCtf(dt, combatants = [], options = {}) {
  if (!ctfState.active) return;
  const safeDt = Math.min(0.05, Math.max(0.001, dt || (1 / 60)));
  ctfState.animTime += safeDt;

  if (deathmatchState && (deathmatchState.matchEnded || deathmatchState.matchPhase === DEATHMATCH_PHASES.COUNTDOWN)) {
    return;
  }

  const isClient = !options.authoritative && typeof window !== 'undefined' && typeof window.isMatchClient === 'function' && window.isMatchClient();
  const activeArena = options.arena || (typeof getActiveArena === 'function' ? getActiveArena() : null);
  const platforms = Array.isArray(options.platforms)
    ? options.platforms
    : ((typeof window !== 'undefined' && Array.isArray(window.ARENA_PLATFORMS)) ? window.ARENA_PLATFORMS : (activeArena?.platforms || []));
  const groundY = (typeof options.groundY === 'number' && Number.isFinite(options.groundY)) ? options.groundY : 1200;

  // Na Arenie 5 bazy podazaja w gore za poziomem podlogi/klockow wiezy
  if (ctfState.arenaKey === 'ARENA_5') {
    for (let f = 0; f < 2; f++) {
      const fl = _flagList[f];
      const snappedY = snapCtfPointToSurface(fl.baseX, fl.baseY, 'ARENA_5', activeArena, platforms, groundY);
      if (Number.isFinite(snappedY)) {
        fl.baseY = snappedY;
        if (fl.state === CTF_FLAG_STATES.AT_BASE) fl.y = snappedY;
      }
    }
  }

  // Tryb klienta MP: sledz pozycje nosiciela lokalnie, stan nadpisuje host przez applyCtfStateSnapshot
  if (isClient) {
    for (let i = 0; i < combatants.length; i++) {
      if (combatants[i]) combatants[i].carryingFlagTeam = null;
    }
    for (let f = 0; f < 2; f++) {
      const fl = _flagList[f];
      if (fl.state === CTF_FLAG_STATES.CARRIED && fl.carrierId) {
        const ref = findCombatantByCtfId(combatants, fl.carrierId);
        fl.carrierRef = ref;
        if (ref && !ref.isDead) {
          fl.x = ref.x + (ref.w || 24) * 0.5;
          fl.y = ref.y + (ref.h || 70) * 0.4;
          ref.carryingFlagTeam = fl.team;
        }
      } else {
        fl.carrierRef = null;
        if (fl.state === CTF_FLAG_STATES.DROPPED && fl.returnTimer > 0) {
          fl.returnTimer = Math.max(0, fl.returnTimer - safeDt);
        }
      }
    }
    return;
  }

  // Tryb Host / SP (autorytatywna symulacja)
  for (let i = 0; i < combatants.length; i++) {
    if (combatants[i]) combatants[i].carryingFlagTeam = null;
  }

  const bounds = getArenaHorizontalBounds(ctfState.arenaKey, activeArena);

  for (let f = 0; f < 2; f++) {
    const fl = _flagList[f];
    if (fl.dropCooldown > 0) {
      fl.dropCooldown = Math.max(0, fl.dropCooldown - safeDt);
      if (fl.dropCooldown <= 0) fl.droppedById = null;
    }

    if (fl.state === CTF_FLAG_STATES.CARRIED) {
      let carrier = fl.carrierRef;
      if (!carrier || !combatants.includes(carrier)) {
        carrier = findCombatantByCtfId(combatants, fl.carrierId);
        fl.carrierRef = carrier;
      }
      if (!carrier || carrier.isDead || (carrier.isBot && !carrier.active)) {
        const dropVx = carrier ? Math.max(-180, Math.min(180, (carrier.vx || 0) * 28)) : 0;
        dropFlagFromCarrier(fl, dropVx, -190, null, 0);
      } else {
        fl.x = carrier.x + (carrier.w || 24) * 0.5;
        fl.y = carrier.y + (carrier.h || 70) * 0.42;
        carrier.carryingFlagTeam = fl.team;
      }
    } else if (fl.state === CTF_FLAG_STATES.DROPPED) {
      fl.returnTimer -= safeDt;
      if (fl.returnTimer <= 0) {
        returnFlagToBase(fl, true);
        continue;
      }

      if (!fl.grounded) {
        const prevY = fl.y;
        fl.vy += FLAG_GRAVITY * safeDt;
        fl.x += fl.vx * safeDt;
        fl.y += fl.vy * safeDt;
        fl.vx *= Math.exp(-safeDt * 2.2);

        if (fl.x < bounds.minX) {
          fl.x = bounds.minX;
          fl.vx = Math.abs(fl.vx) * 0.4;
        } else if (fl.x > bounds.maxX) {
          fl.x = bounds.maxX;
          fl.vx = -Math.abs(fl.vx) * 0.4;
        }

        if (fl.vy > 0) {
          const floorY = findPlatformLandingY(fl.x, prevY, fl.y, groundY, platforms);
          if (floorY !== Infinity && fl.y >= floorY) {
            fl.y = floorY;
            if (Math.abs(fl.vy) > 95) {
              fl.vy = -fl.vy * FLAG_BOUNCE;
              fl.vx *= 0.65;
            } else {
              fl.vy = 0;
              fl.vx = 0;
              fl.grounded = true;
            }
          }
        }
      }

      if (isFlagInDeathZone(fl, ctfState.arenaKey, activeArena)) {
        returnFlagToBase(fl, true);
      }
    }
  }

  // Interakcje graczy/botow z flagami (kradziez, zwrot, przejecie)
  for (let i = 0; i < combatants.length; i++) {
    const c = combatants[i];
    if (!c || c.isDead || (c.isBot && !c.active)) continue;
    if (c.team !== TEAMS.CYAN && c.team !== TEAMS.ORANGE) continue;

    const cx = c.x + (c.w || 24) * 0.5;
    const cy = c.y + (c.h || 70) * 0.55;
    const cid = getCombatantCtfId(c);

    const ownFlag = ctfState.flags[getTeamFlagKey(c.team)];
    const enemyFlag = ctfState.flags[getEnemyFlagKey(c.team)];

    // A. Zwrot wlasnej upuszczonej flagi przy dotyku
    if (ownFlag.state === CTF_FLAG_STATES.DROPPED) {
      const dOwn = Math.hypot(cx - ownFlag.x, cy - (ownFlag.y - 16));
      if (dOwn <= CTF_PICKUP_RADIUS) {
        returnFlagToBase(ownFlag, true);
      }
    }

    // B. Kradziez / podniesienie flagi wroga (z bazy lub z ziemi)
    if (enemyFlag.state === CTF_FLAG_STATES.AT_BASE || enemyFlag.state === CTF_FLAG_STATES.DROPPED) {
      const blockedBySelfDrop = (enemyFlag.dropCooldown > 0 && enemyFlag.droppedById && enemyFlag.droppedById === cid);
      if (!blockedBySelfDrop) {
        const dEnemy = Math.hypot(cx - enemyFlag.x, cy - (enemyFlag.y - 18));
        if (dEnemy <= CTF_PICKUP_RADIUS) {
          attachFlagToCarrier(enemyFlag, c, true);
        }
      }
    }

    // C. Przejecie (Capture): nosiciel wrogiej flagi wchodzi do wlasnej bazy gdy wlasna flaga stoi w bazie
    if (enemyFlag.state === CTF_FLAG_STATES.CARRIED && (enemyFlag.carrierRef === c || (cid && enemyFlag.carrierId === cid))) {
      if (ownFlag.state === CTF_FLAG_STATES.AT_BASE) {
        const dBase = Math.hypot(cx - ownFlag.baseX, cy - (ownFlag.baseY - 24));
        if (dBase <= CTF_CAPTURE_RADIUS) {
          ctfState.scores[c.team] = (ctfState.scores[c.team] || 0) + 1;
          if (deathmatchState && deathmatchState.teamScores) {
            deathmatchState.teamScores[TEAMS.CYAN] = ctfState.scores.CYAN;
            deathmatchState.teamScores[TEAMS.ORANGE] = ctfState.scores.ORANGE;
          }

          returnFlagToBase(enemyFlag, false);
          const teamName = (c.team === TEAMS.CYAN) ? 'NIEBIESCY' : 'CZERWONI';
          triggerCombatFeedBanner('SYSTEM', `${teamName} PRZEJĘLI FLAGĘ! (${ctfState.scores.CYAN} : ${ctfState.scores.ORANGE})`);
          playCtfSound('capture');
          ctfState.dirtySync = true;

          if (ctfState.scores[c.team] >= (ctfState.scoreLimit || CTF_SCORE_LIMIT)) {
            if (deathmatchState && deathmatchState.active) {
              deathmatchState.winningTeam = c.team;
              finishDeathmatch('CTF_CAPTURE_LIMIT');
            }
            return;
          }
        }
      }
    }
  }

  // Aktualizacja rol AI 5v5 co 0.5 s
  ctfState.roleRefreshTimer -= safeDt;
  if (ctfState.roleRefreshTimer <= 0) {
    ctfState.roleRefreshTimer = 0.5;
    updateCtfBotRoles(combatants);
  }

  // Okresowa lub natychmiastowa synchronizacja MP z Hosta (kompaktowy pakiet ~140 B)
  if (typeof window !== 'undefined' && typeof window.isMatchHost === 'function' && window.isMatchHost() &&
      typeof window.isMatchActive === 'function' && window.isMatchActive() &&
      typeof window.broadcastNetworkPacket === 'function') {
    ctfState.syncTimer += safeDt;
    if (ctfState.dirtySync || ctfState.syncTimer >= 0.25) {
      ctfState.dirtySync = false;
      ctfState.syncTimer = 0;
      window.broadcastNetworkPacket({
        type: 'ctf_sync',
        snapshot: serializeCtfState()
      });
    }
  }
}

function packFlag(f) {
  return {
    s: f.state,
    x: Math.round(f.x),
    y: Math.round(f.y),
    bx: Math.round(f.baseX),
    by: Math.round(f.baseY),
    c: f.carrierId || null,
    t: Math.round((f.returnTimer || 0) * 10) / 10
  };
}

export function serializeCtfState() {
  if (!ctfState.active) return null;
  return {
    a: 1,
    k: ctfState.arenaKey,
    l: ctfState.scoreLimit,
    sb: ctfState.scores.CYAN || 0,
    sr: ctfState.scores.ORANGE || 0,
    b: packFlag(ctfState.flags.blue),
    r: packFlag(ctfState.flags.red)
  };
}

function unpackFlag(dst, src, prevScoreDelta) {
  if (!dst || !src) return;
  const prevState = dst.state;
  dst.state = src.s || CTF_FLAG_STATES.AT_BASE;
  if (typeof src.bx === 'number') dst.baseX = src.bx;
  if (typeof src.by === 'number') dst.baseY = src.by;
  if (typeof src.x === 'number') dst.x = src.x;
  if (typeof src.y === 'number') dst.y = src.y;
  dst.carrierId = src.c || null;
  dst.returnTimer = typeof src.t === 'number' ? src.t : 0;

  if (prevScoreDelta === 0) {
    if (prevState !== CTF_FLAG_STATES.CARRIED && dst.state === CTF_FLAG_STATES.CARRIED) {
      const thief = dst.team === TEAMS.CYAN ? 'CZERWONI' : 'NIEBIESCY';
      triggerCombatFeedBanner('SYSTEM', `${thief} UKRADLI FLAGĘ!`);
      playCtfSound('steal');
    } else if (prevState === CTF_FLAG_STATES.DROPPED && dst.state === CTF_FLAG_STATES.AT_BASE) {
      const label = dst.team === TEAMS.CYAN ? 'NIEBIESKICH' : 'CZERWONYCH';
      triggerCombatFeedBanner('SYSTEM', `FLAGA ${label} WRÓCIŁA DO BAZY`);
      playCtfSound('return');
    }
  }
}

export function applyCtfStateSnapshot(snap, combatants = null) {
  if (!snap || !snap.a) return;
  const prevBlue = ctfState.scores.CYAN || 0;
  const prevRed = ctfState.scores.ORANGE || 0;

  ctfState.active = true;
  if (snap.k) ctfState.arenaKey = normalizeCtfArenaKey(snap.k);
  if (typeof snap.l === 'number' && snap.l > 0) ctfState.scoreLimit = snap.l;
  ctfState.scores.CYAN = Number(snap.sb) || 0;
  ctfState.scores.ORANGE = Number(snap.sr) || 0;

  const blueDelta = ctfState.scores.CYAN - prevBlue;
  const redDelta = ctfState.scores.ORANGE - prevRed;
  const anyScoreDelta = Math.abs(blueDelta) + Math.abs(redDelta);

  unpackFlag(ctfState.flags.blue, snap.b, anyScoreDelta);
  unpackFlag(ctfState.flags.red, snap.r, anyScoreDelta);

  if (blueDelta > 0) {
    triggerCombatFeedBanner('SYSTEM', `NIEBIESCY PRZEJĘLI FLAGĘ! (${ctfState.scores.CYAN} : ${ctfState.scores.ORANGE})`);
    playCtfSound('capture');
  } else if (redDelta > 0) {
    triggerCombatFeedBanner('SYSTEM', `CZERWONI PRZEJĘLI FLAGĘ! (${ctfState.scores.CYAN} : ${ctfState.scores.ORANGE})`);
    playCtfSound('capture');
  }

  if (deathmatchState && deathmatchState.active && deathmatchState.mode === DEATHMATCH_MODES.CTF) {
    deathmatchState.teamScores[TEAMS.CYAN] = ctfState.scores.CYAN;
    deathmatchState.teamScores[TEAMS.ORANGE] = ctfState.scores.ORANGE;
    if (!deathmatchState.matchEnded) {
      if (ctfState.scores.CYAN >= ctfState.scoreLimit) {
        deathmatchState.winningTeam = TEAMS.CYAN;
        finishDeathmatch('CTF_CAPTURE_LIMIT');
      } else if (ctfState.scores.ORANGE >= ctfState.scoreLimit) {
        deathmatchState.winningTeam = TEAMS.ORANGE;
        finishDeathmatch('CTF_CAPTURE_LIMIT');
      }
    }
  }

  if (Array.isArray(combatants)) {
    for (let i = 0; i < combatants.length; i++) {
      if (combatants[i]) combatants[i].carryingFlagTeam = null;
    }
    for (let f = 0; f < 2; f++) {
      const fl = _flagList[f];
      if (fl.state === CTF_FLAG_STATES.CARRIED && fl.carrierId) {
        const ref = findCombatantByCtfId(combatants, fl.carrierId);
        fl.carrierRef = ref;
        if (ref) ref.carryingFlagTeam = fl.team;
      } else {
        fl.carrierRef = null;
      }
    }
  }
}

export function isCtfModeActive() {
  return !!ctfState.active;
}

if (typeof window !== 'undefined') {
  window.initCtfMatch = initCtfMatch;
  window.stopCtfMatch = stopCtfMatch;
  window.throwOrDropCarriedFlag = throwOrDropCarriedFlag;
  window.serializeCtfState = serializeCtfState;
  window.applyCtfStateSnapshot = applyCtfStateSnapshot;
  window.getCtfBotObjective = getCtfBotObjective;
  window.isCtfModeActive = isCtfModeActive;
}
