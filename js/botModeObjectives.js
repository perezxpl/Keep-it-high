// =========================================================================
// BOTMODEOBJECTIVES.JS - MAKRO-CELE TRYBU, PATROL I SEPARACJA SOJUSZNIKOW
// Czysty modul pomocniczy dla botNavigation.js (kierunek: botNavigation -> botModeObjectives).
// ZERO importow zwrotnych do bot*.js ani modulow z legacy SCC; ZERO alokacji per-frame.
// =========================================================================

import { deathmatchState, deathmatchConfig, isDeathmatchFFA } from './deathmatch/state.js';
import { killstreakState } from './killstreaks/state.js';
import { normalizeActiveGameMode } from './gameModes.js';
import { ctfState, CTF_FLAG_STATES, getEnemyFlagKey, getTeamFlagKey, getCombatantCtfId } from './ctf/state.js';

function isEnemyCombatant(botTarget, cand) {
  if (!cand || cand === botTarget) return false;
  const isLyingZombie = !!(cand.isZombie && cand.isDead && cand.hasHead && !cand.decapitated);
  if (cand.isDead && !isLyingZombie) return false;
  if (cand.isBot && !cand.active && !isLyingZombie) return false;
  const tBot = botTarget.team;
  if (!cand.isZombie && tBot && tBot === cand.team && !(typeof tBot === 'string' && tBot.charCodeAt(0) === 70 && tBot.startsWith('FFA_'))) {
    return false;
  }
  return true;
}

export function hasAnyAliveEnemy(botTarget, humanPlayer, allCombatants) {
  if (!botTarget) return false;
  if (isEnemyCombatant(botTarget, humanPlayer)) return true;
  if (Array.isArray(allCombatants)) {
    for (let i = 0; i < allCombatants.length; i++) {
      if (isEnemyCombatant(botTarget, allCombatants[i])) return true;
    }
  }
  return false;
}

/**
 * Wyznacza waypoint patrolu ku srodkowi areny lub najblizszemu zywemu wrogowi (nigdy w martwy rog mapy).
 */
export function resolvePatrolTargetCore(botTarget, humanPlayer, allCombatants, arenaId, isA1, isA2, isA3, isA5, brain, arenaHelpers) {
  const effectiveId = arenaHelpers.resolveArenaId(arenaId);
  const arenaW = arenaHelpers.getArenaHorizontalWidth(effectiveId);
  const botCenterX = botTarget.x + (botTarget.w || 24) * 0.5;
  const botCenterY = botTarget.y + (botTarget.h || 70) * 0.5;
  const centerX = isA1 ? 2000 : (isA2 ? 2000 : (isA3 ? 2200 : (isA5 ? 800 : 1600)));
  let bestEnemy = isEnemyCombatant(botTarget, humanPlayer) ? humanPlayer : null;
  let bestDist = bestEnemy
    ? Math.sqrt(((bestEnemy.x + (bestEnemy.w || 24) * 0.5) - botCenterX) ** 2 + ((bestEnemy.y + (bestEnemy.h || 70) * 0.5) - botCenterY) ** 2)
    : Infinity;

  if (Array.isArray(allCombatants)) {
    for (let i = 0; i < allCombatants.length; i++) {
      const c = allCombatants[i];
      if (!isEnemyCombatant(botTarget, c)) continue;
      const d = Math.sqrt(((c.x + (c.w || 24) * 0.5) - botCenterX) ** 2 + ((c.y + (c.h || 70) * 0.5) - botCenterY) ** 2);
      if (d < bestDist) {
        bestDist = d;
        bestEnemy = c;
      }
    }
  }

  const rawX = bestEnemy ? (bestEnemy.x + (bestEnemy.w || 24) * 0.5) : centerX;
  const safeX = Math.max(220, Math.min(arenaW - 220, rawX));
  const safeY = bestEnemy ? bestEnemy.y : (isA1 ? 1850 : (isA2 ? 420 : (isA3 ? 1130 : 900)));
  if (brain) {
    brain.patrolTargetX = safeX;
    brain.patrolTargetY = safeY;
  }
  return safeX;
}

/**
 * Wymusza ucieczke ze skrajnego rogu mapy (x < 220 lub x > worldWidth - 220 po ~1.2 s)
 * oraz lekko rozprasza sklejone sojusznicze boty (|dx| < 36 && |dy| < 48).
 */
export function updateCornerEscapeAndAllySeparationCore(botTarget, allCombatants, targetEnemy, arenaId, brain, targetX, arenaHelpers) {
  if (!botTarget || !brain) return targetX;
  if (brain.navActive) {
    brain.allySeparateTimer = 0;
    brain.cornerEscapeTimer = 0;
    return targetX;
  }
  const effectiveId = arenaHelpers.resolveArenaId(arenaId);
  const arenaW = arenaHelpers.getArenaHorizontalWidth(effectiveId);
  const botCenterX = botTarget.x + (botTarget.w || 24) * 0.5;
  const botCenterY = botTarget.y + (botTarget.h || 70) * 0.5;

  const inClimbOrEscape = !!(brain.climbPhase === 'EXIT_SHADOW' || brain.climbPhase === 'ASCEND_CLEAR' || brain.verticalEscapeActive);
  const nearCorner = botCenterX < 220 || botCenterX > arenaW - 220;
  if (nearCorner && !inClimbOrEscape && (Math.abs(botTarget.vx || 0) < 2.4 || !targetEnemy || !brain.hasLos)) {
    brain.cornerTime++;
    if (brain.cornerTime >= 72) {
      brain.cornerEscapeTimer = 95;
      brain.cornerTime = 0;
    }
  } else if (!nearCorner) {
    brain.cornerTime = Math.max(0, brain.cornerTime - 2);
  }

  let outX = targetX;
  if (brain.cornerEscapeTimer > 0) {
    brain.cornerEscapeTimer--;
    const dirToCenter = botCenterX < arenaW * 0.5 ? 1 : -1;
    if (!inClimbOrEscape && !brain.rescueActive && !brain.hazardActive && (!targetEnemy || !brain.hasLos || (outX - botCenterX) * dirToCenter <= 0 || Math.abs(outX - botCenterX) < 90)) {
      outX = Math.max(240, Math.min(arenaW - 240, botCenterX + dirToCenter * 520));
    }
  }

  const inDirectLosFight = !!(targetEnemy && !targetEnemy.isDead && brain.hasLos);
  if (!inDirectLosFight && !inClimbOrEscape && !brain.rescueActive && !brain.hazardActive && brain.gapCrossTimer <= 0 && brain.state !== 'TAKE_COVER') {
    if (brain.allySeparateTimer > 0) {
      brain.allySeparateTimer--;
    } else if (Array.isArray(allCombatants) && ((brain.tickCounter + (botTarget.botIndex || 0)) % 2 === 0)) {
      for (let i = 0; i < allCombatants.length; i++) {
        const other = allCombatants[i];
        if (!other || other === botTarget || other.isDead || (other.isBot && !other.active)) continue;
        if (!botTarget.team || botTarget.team !== other.team || (typeof botTarget.team === 'string' && botTarget.team.charCodeAt(0) === 70 && botTarget.team.startsWith('FFA_'))) continue;
        const dx = botCenterX - (other.x + (other.w || 24) * 0.5);
        const dy = botCenterY - (other.y + (other.h || 70) * 0.5);
        if (Math.abs(dx) < 95 && Math.abs(dy) < 75) {
          let sepDir = Math.abs(dx) >= 4
            ? (dx > 0 ? 1 : -1)
            : (((botTarget.botIndex || 0) < (other.botIndex || 0)) ? -1 : 1);
          const objX = (brain.modeObjective && brain.modeObjective.active) ? brain.modeObjective.x : outX;
          if (botCenterX > arenaW - 240 && sepDir > 0) sepDir = -1;
          else if (botCenterX < 240 && sepDir < 0) sepDir = 1;
          else if (botCenterX > arenaW - 900 && sepDir > 0 && (outX < botCenterX - 180 || objX < botCenterX - 180)) sepDir = -1;
          else if (botCenterX < 900 && sepDir < 0 && (outX > botCenterX + 180 || objX > botCenterX + 180)) sepDir = 1;
          brain.allySeparateDir = sepDir;
          brain.allySeparateTimer = 34;
          break;
        }
      }
    }
    if (brain.allySeparateTimer > 0 && brain.allySeparateDir !== 0) {
      if (brain.state === 'PATROL' || brain.state === 'FLANK' || Math.abs(outX - botCenterX) < 160 || nearCorner) {
        const offsetMag = 180 + Math.abs((brain.patrolOffsetX || 0) * 0.35);
        outX = Math.max(200, Math.min(arenaW - 200, botCenterX + brain.allySeparateDir * offsetMag));
      }
    }
  } else {
    brain.allySeparateTimer = 0;
  }

  if ((brain.state === 'PATROL' || brain.state === 'FLANK') && !inClimbOrEscape && !brain.rescueActive && !brain.hazardActive) {
    outX = Math.max(190, Math.min(arenaW - 190, outX));
  }
  return outX;
}

function clampObjectiveX(x, arenaW) {
  return Math.max(220, Math.min(arenaW - 220, x));
}

export function ensureBotModeObjective(brain) {
  if (!brain) return null;
  if (!brain.modeObjective) {
    brain.modeObjective = {
      active: false,
      kind: 'PATROL_CENTER',
      x: 2000,
      y: 1850,
      targetId: null,
      refreshTimer: 0
    };
  }
  if (!brain._enemiesScratch) brain._enemiesScratch = [];
  if (!brain._teammatesScratch) brain._teammatesScratch = [];
  if (!brain._arenaCtxScratch) brain._arenaCtxScratch = { arenaId: '', mode: 'TDM', worldWidth: 4000, centerX: 2000, centerY: 1850 };
  return brain.modeObjective;
}

/**
 * Wypelnia prealokowane bufory enemies/teammates/arenaCtx bez alokacji tablic co klatke.
 */
function pushCombatCandidate(cand, botTarget, botTeam, botIsFFA, enemies, teammates) {
  if (!cand || cand === botTarget) return;
  const isLyingZombie = !!(cand.isZombie && cand.isDead && cand.hasHead && !cand.decapitated);
  if (cand.isDead && !isLyingZombie) return;
  if (cand.isBot && !cand.active && !isLyingZombie) return;
  const sameTeam = !botIsFFA && !cand.isZombie && botTeam && botTeam === cand.team && !(typeof botTeam === 'string' && botTeam.charCodeAt(0) === 70 && botTeam.startsWith('FFA_'));
  if (sameTeam) {
    if (!teammates.includes(cand)) teammates[teammates.length] = cand;
  } else if (!enemies.includes(cand)) {
    enemies[enemies.length] = cand;
  }
}

export function fillBotModeInputsCore(botTarget, humanPlayer, allCombatants, arenaId, brain, arenaHelpers) {
  ensureBotModeObjective(brain);
  const enemies = brain._enemiesScratch;
  const teammates = brain._teammatesScratch;
  enemies.length = 0;
  teammates.length = 0;

  const isFFA = isDeathmatchFFA();
  const botTeam = botTarget?.team;
  pushCombatCandidate(humanPlayer, botTarget, botTeam, isFFA, enemies, teammates);
  if (Array.isArray(allCombatants)) {
    for (let i = 0; i < allCombatants.length; i++) {
      pushCombatCandidate(allCombatants[i], botTarget, botTeam, isFFA, enemies, teammates);
    }
  }

  const ctx = brain._arenaCtxScratch;
  ctx.arenaId = arenaHelpers.resolveArenaId(arenaId);
  ctx.mode = isFFA ? 'FFA' : normalizeActiveGameMode(deathmatchState?.mode || deathmatchConfig?.mode);
  ctx.worldWidth = arenaHelpers.getArenaHorizontalWidth(ctx.arenaId);
  ctx.centerX = arenaHelpers.isArena1Id(ctx.arenaId) ? 2000 : (arenaHelpers.isArena2Id(ctx.arenaId) ? 2000 : (arenaHelpers.isArena3Id(ctx.arenaId) ? 2200 : (arenaHelpers.isArena5Id(ctx.arenaId) ? 800 : Math.round(ctx.worldWidth * 0.5))));
  ctx.centerY = arenaHelpers.isArena1Id(ctx.arenaId) ? 1850 : (arenaHelpers.isArena2Id(ctx.arenaId) ? 420 : (arenaHelpers.isArena3Id(ctx.arenaId) ? 1130 : 900));
  return ctx;
}

function findMatchingCrate(targetId) {
  const list = killstreakState?.activeCarePackages;
  if (!Array.isArray(list) || !targetId) return null;
  for (let i = 0; i < list.length; i++) {
    const c = list[i];
    if (!c || c.isOpen || !c.isGrounded || c.awaitingVtol) continue;
    const cid = c.id || `crate_${i}`;
    if (cid === targetId) return c;
  }
  return null;
}

/**
 * Bezalokacyjnie wyznacza i odswieza co ~30-45 klatek makro-cel bota wynikajacy z trybu gry
 * (TDM, FFA, opcjonalne tryby strefowe/flagowe oraz fallback na centrum areny).
 */
export function resolveBotModeObjectiveCore(bot, brain, enemies, teammates, arenaContext, arenaHelpers) {
  const obj = ensureBotModeObjective(brain);
  if (!bot || !obj) return obj;

  const botCenterX = bot.x + (bot.w || 24) * 0.5;
  const botCenterY = bot.y + (bot.h || 70) * 0.5;
  const arenaId = arenaHelpers.resolveArenaId(arenaContext?.arenaId || '');
  const arenaW = arenaContext?.worldWidth || arenaHelpers.getArenaHorizontalWidth(arenaId);
  const isA1 = arenaHelpers.isArena1Id(arenaId);
  const centerX = typeof arenaContext?.centerX === 'number'
    ? arenaContext.centerX
    : (isA1 ? 2000 : (arenaHelpers.isArena2Id(arenaId) ? 2000 : (arenaHelpers.isArena3Id(arenaId) ? 2200 : (arenaHelpers.isArena5Id(arenaId) ? 800 : Math.round(arenaW * 0.5)))));
  const centerY = typeof arenaContext?.centerY === 'number'
    ? arenaContext.centerY
    : (isA1 ? 1850 : (arenaHelpers.isArena2Id(arenaId) ? 420 : (arenaHelpers.isArena3Id(arenaId) ? 1130 : 900)));

  const rawMode = arenaContext?.mode || (isDeathmatchFFA() ? 'FFA' : (deathmatchState?.mode || deathmatchConfig?.mode || 'TDM'));
  const mode = (rawMode === 'ZONE' || rawMode === 'KOTH' || rawMode === 'CTF' || rawMode === 'FLAG')
    ? rawMode
    : normalizeActiveGameMode(rawMode);

  const enemyCount = Array.isArray(enemies) ? enemies.length : 0;
  let needRefresh = !obj.active || obj.refreshTimer <= 0;

  if (!needRefresh) {
    if (obj.kind === 'SUPPLY') {
      const crate = findMatchingCrate(obj.targetId);
      if (!crate || ((botCenterX - obj.x) ** 2 + (botCenterY - obj.y) ** 2) < 1444) {
        needRefresh = true;
      }
    } else if (obj.kind === 'HUNT_ENEMY') {
      let locked = null;
      for (let i = 0; i < enemyCount; i++) {
        const e = enemies[i];
        if (!e || e.isDead) continue;
        const eid = e.id || e.name || 'enemy';
        if (eid === obj.targetId) {
          locked = e;
          break;
        }
      }
      if (!locked) {
        needRefresh = true;
      } else {
        obj.x = clampObjectiveX(locked.x + (locked.w || 24) * 0.5, arenaW);
        obj.y = locked.y;
        if (((botCenterX - obj.x) ** 2 + (botCenterY - obj.y) ** 2) < 3600 && !brain.hasLos) {
          needRefresh = true;
        }
      }
    } else if (obj.kind === 'PATROL_CENTER' && enemyCount > 0) {
      needRefresh = true;
    }
  }

  if (!needRefresh) {
    obj.x = Math.max(130, Math.min(arenaW - 130, obj.x));
    obj.refreshTimer--;
    return obj;
  }

  const botIdx = bot.botIndex || 0;
  const wasInactive = !obj.active;

  // 0. Aktywny tryb CTF (5v5): dynamiczne role przydzielane co 0.5s przez js/ctf/logic.js
  if (ctfState.active && (bot.team === 'CYAN' || bot.team === 'ORANGE')) {
    obj.refreshTimer = 16 + (botIdx * 3) % 8;
    obj.active = true;
    obj.kind = 'MODE_FLAG';
    const bid = getCombatantCtfId(bot);
    const assigned = bid ? ctfState.botRoles[bid] : null;
    if (assigned && typeof assigned.x === 'number' && typeof assigned.y === 'number') {
      obj.x = clampObjectiveX(assigned.x, arenaW);
      obj.y = assigned.y;
      obj.targetId = assigned.role || 'CTF_ROLE';
      return obj;
    }
    const ownKey = getTeamFlagKey(bot.team);
    const enemyKey = getEnemyFlagKey(bot.team);
    const ownFlag = ownKey ? ctfState.flags[ownKey] : null;
    const enemyFlag = enemyKey ? ctfState.flags[enemyKey] : null;
    if (bot.carryingFlagTeam && ownFlag) {
      obj.x = clampObjectiveX(ownFlag.baseX, arenaW);
      obj.y = ownFlag.baseY - 40;
      obj.targetId = 'CTF_CARRIER';
      return obj;
    }
    if (ownFlag && ownFlag.state !== CTF_FLAG_STATES.AT_BASE && (botIdx % 2 === 0)) {
      obj.x = clampObjectiveX(ownFlag.x, arenaW);
      obj.y = ownFlag.y - 30;
      obj.targetId = 'CTF_INTERCEPT';
      return obj;
    }
    if (enemyFlag) {
      const spread = ((botIdx % 3) === 0) ? 0 : (((botIdx % 2) === 0) ? -48 : 48);
      obj.x = clampObjectiveX(enemyFlag.x + spread, arenaW);
      obj.y = enemyFlag.y - 30;
      obj.targetId = 'CTF_ATTACK';
      return obj;
    }
  }

  obj.refreshTimer = wasInactive ? (10 + (botIdx * 7) % 25) : (32 + (botIdx * 5) % 14);
  obj.active = true;

  // 1. Opcjonalne tryby obiektowe (strefy / flagi), jesli przekazane w arenaContext
  if (arenaContext?.objectiveFlag?.active) {
    const f = arenaContext.objectiveFlag;
    obj.kind = 'MODE_FLAG';
    const spread = ((botIdx % 3) === 0) ? 0 : (((botIdx % 2) === 0) ? -75 : 75);
    obj.x = clampObjectiveX((f.x || centerX) + spread, arenaW);
    obj.y = typeof f.y === 'number' ? f.y : centerY;
    obj.targetId = f.id || 'mode_flag';
    return obj;
  }
  if (arenaContext?.objectiveZone?.active) {
    const z = arenaContext.objectiveZone;
    obj.kind = 'MODE_ZONE';
    const spread = ((botIdx % 3) === 0) ? 0 : (((botIdx % 2) === 0) ? -90 : 90);
    obj.x = clampObjectiveX((z.x || centerX) + spread, arenaW);
    obj.y = typeof z.y === 'number' ? z.y : centerY;
    obj.targetId = z.id || 'mode_zone';
    return obj;
  }

  // 2. Zbadaj najblizszego, drugiego najblizszego oraz srodek skupiska zywych wrogow
  let closest1 = null;
  let dist1 = Infinity;
  let closest2 = null;
  let dist2 = Infinity;
  let sumX = 0;
  let sumY = 0;
  let aliveCount = 0;
  for (let i = 0; i < enemyCount; i++) {
    const e = enemies[i];
    if (!e || e.isDead) continue;
    const ex = e.x + (e.w || 24) * 0.5;
    const ey = e.y + (e.h || 70) * 0.5;
    const d = Math.sqrt((ex - botCenterX) ** 2 + (ey - botCenterY) ** 2);
    sumX += ex;
    sumY += ey;
    aliveCount++;
    if (d < dist1) {
      dist2 = dist1;
      closest2 = closest1;
      dist1 = d;
      closest1 = e;
    } else if (d < dist2) {
      dist2 = d;
      closest2 = e;
    }
  }

  // 3. Sprawdz aktywne zrzuty (Care Package / SENTRY_GUN): max 1 najblizszy bot bez LOS w TDM
  const crates = killstreakState?.activeCarePackages;
  if (Array.isArray(crates) && crates.length > 0 && !brain.hasLos) {
    let bestCrate = null;
    let bestCrateDist = Infinity;
    let bestCrateId = null;
    for (let i = 0; i < crates.length; i++) {
      const c = crates[i];
      if (!c || c.isOpen || !c.isGrounded || c.awaitingVtol) continue;
      const cx = c.x + (c.w || 38) * 0.5;
      const cy = c.y + (c.h || 34) * 0.5;
      const d = Math.sqrt((cx - botCenterX) ** 2 + (cy - botCenterY) ** 2);
      if (d < bestCrateDist) {
        bestCrateDist = d;
        bestCrate = c;
        bestCrateId = c.id || `crate_${i}`;
      }
    }
    if (bestCrate) {
      let claimedByOther = false;
      if (mode === 'TDM' && Array.isArray(teammates)) {
        const crateX = bestCrate.x + (bestCrate.w || 38) * 0.5;
        const crateY = bestCrate.y + (bestCrate.h || 34) * 0.5;
        for (let i = 0; i < teammates.length; i++) {
          const tm = teammates[i];
          if (!tm || tm.isDead) continue;
          const tmObj = tm._brain?.modeObjective;
          if (tmObj && tmObj.active && tmObj.kind === 'SUPPLY' && tmObj.targetId === bestCrateId) {
            claimedByOther = true;
            break;
          }
          const tmD = Math.sqrt(((tm.x + (tm.w || 24) * 0.5) - crateX) ** 2 + ((tm.y + (tm.h || 70) * 0.5) - crateY) ** 2);
          if (tmD + 20 < bestCrateDist) {
            claimedByOther = true;
            break;
          }
        }
      }
      const ffaSupplyOk = (mode !== 'FFA') || (bestCrateDist < 520 && bestCrateDist < dist1 * 0.85);
      if (!claimedByOther && ffaSupplyOk) {
        obj.kind = 'SUPPLY';
        obj.x = clampObjectiveX(bestCrate.x + (bestCrate.w || 38) * 0.5, arenaW);
        obj.y = bestCrate.y;
        obj.targetId = bestCrateId;
        return obj;
      }
    }
  }

  // 4. Przydzial celu bojowego w TDM / FFA (z rozproszeniem po botIndex w TDM)
  if (aliveCount > 0 && closest1) {
    obj.kind = 'HUNT_ENEMY';
    if (mode === 'TDM') {
      const slot = botIdx % 3;
      let targetE = closest1;
      let spreadX = 0;
      if (slot === 1) {
        targetE = closest2 || closest1;
        spreadX = closest2 ? 55 : 110;
      } else if (slot === 2) {
        if (aliveCount >= 2) {
          const avgX = sumX / aliveCount;
          const avgY = sumY / aliveCount;
          obj.x = clampObjectiveX(avgX - 65, arenaW);
          obj.y = avgY - 35;
          obj.targetId = closest1.id || closest1.name || 'cluster';
          return obj;
        }
        spreadX = -110;
      }
      const rawX = targetE.x + (targetE.w || 24) * 0.5 + spreadX;
      obj.x = clampObjectiveX(rawX, arenaW);
      obj.y = targetE.y;
      obj.targetId = targetE.id || targetE.name || 'enemy';
    } else {
      obj.x = clampObjectiveX(closest1.x + (closest1.w || 24) * 0.5, arenaW);
      obj.y = closest1.y;
      obj.targetId = closest1.id || closest1.name || 'enemy';
    }
    return obj;
  }

  // 5. Fallback (wszyscy wrogowie w trakcie respawnu): taktyczny rozrzut w centrum areny
  const centerSpread = ((botIdx % 3) - 1) * 180;
  obj.kind = 'PATROL_CENTER';
  obj.x = clampObjectiveX(centerX + centerSpread, arenaW);
  obj.y = centerY;
  obj.targetId = 'center';
  return obj;
}
