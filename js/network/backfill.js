// =============================================================================
// JS/NETWORK/BACKFILL.JS - DYNAMICZNE ZARZADZANIE PULA BOTOW (HOST BACKFILL)
// Czyste funkcje bez cykli importow z js/network/state.js czy wsState.
// =============================================================================

import { findDynamicSafeSpawns } from '../player/spawnSafety.js';
import { extinguishCombatant } from '../weapons/flamethrower.js';

function distSqToNearestHuman(botEntity, humanCombatants) {
  if (!botEntity || !Array.isArray(humanCombatants) || humanCombatants.length === 0) {
    return Infinity;
  }
  const bx = Number(botEntity.x) || 0;
  const by = Number(botEntity.y) || 0;
  let minDistSq = Infinity;
  for (let i = 0; i < humanCombatants.length; i++) {
    const h = humanCombatants[i];
    if (!h || h.isDead) continue;
    const dx = (Number(h.x) || 0) - bx;
    const dy = (Number(h.y) || 0) - by;
    const d2 = dx * dx + dy * dy;
    if (d2 < minDistSq) minDistSq = d2;
  }
  return minDistSq;
}

/**
 * Wybiera indeks bota w tablicy activeBots do usuniecia przy wejsciu zywego gracza:
 * 1) W trybie TDM preferuje bota z druzyny targetTeam (zeby zachowac rowne sklady).
 * 2) Preferuje bota martwego (isDead), a w grupie o tym samym statusie najdalszego od graczy.
 */
export function selectBotIndexToRemove(activeBots, options = {}) {
  if (!Array.isArray(activeBots) || activeBots.length === 0) return -1;
  const mode = String(options.mode || 'TEAMS').toUpperCase();
  const targetTeam = options.targetTeam || null;
  const humans = Array.isArray(options.humanCombatants) ? options.humanCombatants : [];

  let candidateIndices = [];
  if (mode !== 'FFA' && targetTeam) {
    for (let i = 0; i < activeBots.length; i++) {
      if (activeBots[i] && activeBots[i].team === targetTeam) {
        candidateIndices.push(i);
      }
    }
  }
  if (candidateIndices.length === 0) {
    for (let i = 0; i < activeBots.length; i++) {
      if (activeBots[i]) candidateIndices.push(i);
    }
  }
  if (candidateIndices.length === 0) return -1;

  let bestIdx = candidateIndices[candidateIndices.length - 1];
  let bestScore = -Infinity;

  for (const idx of candidateIndices) {
    const b = activeBots[idx];
    const deadBonus = b.isDead ? 1e14 : 0;
    const distScore = distSqToNearestHuman(b, humans);
    const finiteDist = Number.isFinite(distScore) ? Math.min(distScore, 1e12) : 1e12;
    // Remisy rozstrzygamy wyzszym indeksem (determinizm i mniej tasowania tablicy)
    const totalScore = deadBonus + finiteDist + idx * 0.001;
    if (totalScore > bestScore) {
      bestScore = totalScore;
      bestIdx = idx;
    }
  }

  return bestIdx;
}

/**
 * Dobiera zbalansowana druzyne dla przywracanego bota (TDM vs FFA).
 */
export function pickBalancedBotTeam(activeBots = [], remotePlayersList = [], localPlayer = null, mode = 'TEAMS', leftTeamHint = null) {
  if (String(mode || 'TEAMS').toUpperCase() === 'FFA') {
    return `FFA_BOT_${(Array.isArray(activeBots) ? activeBots.length : 0) + 1}`;
  }
  let cyanCount = 0;
  let orangeCount = 0;
  const countEntity = (e) => {
    if (!e) return;
    if (e.team === 'ORANGE') orangeCount++;
    else if (e.team === 'CYAN') cyanCount++;
  };
  countEntity(localPlayer);
  if (Array.isArray(remotePlayersList)) remotePlayersList.forEach(countEntity);
  if (Array.isArray(activeBots)) activeBots.forEach(countEntity);

  if (cyanCount < orangeCount) return 'CYAN';
  if (orangeCount < cyanCount) return 'ORANGE';
  if (leftTeamHint === 'CYAN' || leftTeamHint === 'ORANGE') return leftTeamHint;
  return 'ORANGE';
}

/**
 * Ustawia przywracanego bota na bezpiecznym spawnie areny z poprawnymi polami synchronizacji pionowej.
 */
export function placeBackfillBotAtSafeSpawn(botEntity, options = {}) {
  if (!botEntity) return;
  const groundY = (typeof options.groundY === 'number' && options.groundY > 0) ? options.groundY : 1000;
  const arena = options.arena || null;
  const enemies = Array.isArray(options.enemies) ? options.enemies : [];
  const bh = botEntity.h || 70;

  let spawnPt = null;
  if (arena && Array.isArray(arena.spawns) && arena.spawns.length > 0) {
    try {
      const safeList = findDynamicSafeSpawns(arena, botEntity, groundY, arena.spawns);
      const pool = (Array.isArray(safeList) && safeList.length > 0) ? safeList : arena.spawns;
      if (enemies.length > 0) {
        let bestDist = -1;
        for (const pt of pool) {
          let minD = Infinity;
          for (const en of enemies) {
            if (!en || en.isDead) continue;
            const d = Math.hypot((pt.x || 0) - (en.x || 0), (pt.y || 0) - (en.y || 0));
            if (d < minD) minD = d;
          }
          if (minD > bestDist) {
            bestDist = minD;
            spawnPt = pt;
          }
        }
      } else {
        spawnPt = pool[Math.floor(Math.random() * pool.length)];
      }
    } catch (_) {
      spawnPt = arena.spawns[0];
    }
  }

  if (spawnPt && typeof spawnPt.x === 'number' && typeof spawnPt.y === 'number') {
    botEntity.x = spawnPt.x;
    botEntity.y = spawnPt.y - 2;
    botEntity.facing = spawnPt.facing || 1;
  } else {
    botEntity.x = typeof botEntity.x === 'number' ? botEntity.x : 600;
    botEntity.y = groundY - bh - 2;
  }

  botEntity.prevX = botEntity.x;
  botEntity.prevY = botEntity.y;
  botEntity.oldX = botEntity.x;
  botEntity.oldY = botEntity.y;
  botEntity.vx = 0;
  botEntity.vy = 0;
  botEntity.airVx = 0;
  botEntity.knockbackVx = 0;
  botEntity.knockbackVy = 0;
  botEntity.onGround = true;
  botEntity.isJumping = false;
  botEntity.groundY = groundY;
  botEntity.currentGroundY = botEntity.y + bh;
  botEntity.isDead = false;
  botEntity.hp = botEntity.maxHp || botEntity.currentClass?.stats?.hp || 100;
  botEntity.staggerTimer = 0;
  botEntity.isAcidDying = false;
  if (botEntity.acidDeath) botEntity.acidDeath.active = false;
  if (typeof extinguishCombatant === 'function') {
    try { extinguishCombatant(botEntity); } catch (_) {}
  }
}

/**
 * Zwraca docelowa liczbe botow przy uwzglednieniu flagi botFillEnabled i limitu pokoju.
 */
export function computeDesiredBotCount({ botFillEnabled = true, targetBotCount = null, maxPlayers = 6, humanCount = 1 } = {}) {
  if (!botFillEnabled) return 0;
  const humans = Math.max(1, parseInt(humanCount, 10) || 1);
  const cap = Math.max(2, parseInt(maxPlayers, 10) || 6);
  if (typeof targetBotCount === 'number' && !Number.isNaN(targetBotCount)) {
    const cleanTarget = Math.max(0, Math.min(cap, Math.round(targetBotCount)));
    if (cleanTarget === 0) return 0;
    const totalGoal = Math.min(cap, 1 + cleanTarget);
    return Math.max(0, Math.min(cleanTarget, totalGoal - humans));
  }
  return Math.max(0, cap - humans);
}

/**
 * Uzgadnia pule botow z aktualna liczba zywych graczy bez zrywania pozycji ocalalych botow.
 */
export function reconcileBotPoolToAllocation(ctx = {}) {
  const botsArray = Array.isArray(ctx.botsArray) ? ctx.botsArray : [];
  const botFillEnabled = ctx.botFillEnabled !== false;
  const mode = String(ctx.mode || 'TEAMS').toUpperCase();
  const maxAllowedBots = botFillEnabled ? Math.max(0, parseInt(ctx.maxBots ?? ctx.maxPlayers ?? 6, 10) || 0) : 0;
  const desiredCount = botFillEnabled
    ? Math.max(0, Math.min(maxAllowedBots, parseInt(ctx.desiredCount, 10) || 0))
    : 0;
  const desiredTeams = Array.isArray(ctx.desiredTeams) ? ctx.desiredTeams : null;

  const getActiveList = () => {
    if (typeof ctx.getActiveBots === 'function') return ctx.getActiveBots();
    return botsArray.filter(b => b && b.active);
  };

  let activeNow = getActiveList();
  const previousCount = activeNow.length;
  const removedBots = [];
  const addedBots = [];

  if (!botFillEnabled || desiredCount === 0) {
    if (typeof ctx.setBotEnabled === 'function') {
      ctx.setBotEnabled(false, { isRemote: true, skipStorage: true });
    }
    if (typeof ctx.setBotCount === 'function') {
      ctx.setBotCount(0, { isRemote: true, skipStorage: true });
    }
    for (const b of botsArray) {
      if (b) {
        b.active = false;
        b.hp = 0;
      }
    }
    return {
      changed: previousCount !== 0,
      previousCount,
      nextCount: 0,
      removedBots: activeNow.map(b => b?.name || 'BOT'),
      addedBots
    };
  }

  // 1. Usuwanie nadmiarowych botow (od martwych i najdalszych z druzyny wchodzacego gracza)
  while (activeNow.length > desiredCount) {
    const removeIdx = selectBotIndexToRemove(activeNow, {
      mode,
      targetTeam: ctx.targetTeam || null,
      humanCombatants: ctx.humanCombatants || []
    });
    if (removeIdx < 0) break;

    const targetBot = activeNow[removeIdx];
    const lastActiveIdx = activeNow.length - 1;
    const swapBot = activeNow[lastActiveIdx];

    if (botsArray.length > lastActiveIdx && targetBot && swapBot && targetBot !== swapBot) {
      const realIdxTarget = botsArray.indexOf(targetBot);
      const realIdxLast = botsArray.indexOf(swapBot);
      if (realIdxTarget >= 0 && realIdxLast >= 0) {
        botsArray[realIdxTarget] = swapBot;
        botsArray[realIdxLast] = targetBot;
        swapBot.id = realIdxTarget;
        targetBot.id = realIdxLast;
      }
    }

    if (targetBot) {
      targetBot.active = false;
      targetBot.hp = 0;
      targetBot.isDead = false;
      removedBots.push(targetBot.name || `BOT_${removeIdx + 1}`);
    }

    const nextCount = activeNow.length - 1;
    if (typeof ctx.setBotCount === 'function') {
      ctx.setBotCount(nextCount, {
        isRemote: true,
        skipStorage: true,
        botTeams: desiredTeams || undefined
      });
    }
    activeNow = getActiveList();
    if (activeNow.length >= nextCount + 1) break;
  }

  // 2. Przywracanie brakujacych botow (gdy gracz wyszedl i backfill jest wlaczony)
  if (activeNow.length < desiredCount) {
    if (typeof ctx.setBotEnabled === 'function') {
      ctx.setBotEnabled(true, { isRemote: true, skipStorage: true });
    }
    const prevLen = activeNow.length;
    if (typeof ctx.setBotCount === 'function') {
      ctx.setBotCount(desiredCount, {
        isRemote: true,
        skipStorage: true,
        botTeams: desiredTeams || undefined
      });
    }
    activeNow = getActiveList();
    for (let i = prevLen; i < activeNow.length; i++) {
      const newBot = activeNow[i];
      if (!newBot) continue;
      if (desiredTeams && desiredTeams[i]) {
        newBot.team = desiredTeams[i];
      } else {
        newBot.team = pickBalancedBotTeam(
          activeNow.slice(0, i),
          ctx.remotePlayersList || [],
          ctx.localPlayer || null,
          mode,
          ctx.leftTeamHint || null
        );
      }
      placeBackfillBotAtSafeSpawn(newBot, {
        groundY: ctx.groundY,
        arena: ctx.arena,
        enemies: (ctx.humanCombatants || []).filter(h => mode === 'FFA' || (h && h.team !== newBot.team))
      });
      addedBots.push(newBot.name || `BOT_${i + 1}`);
    }
  }

  if (typeof ctx.balanceBotClasses === 'function' && activeNow.length > 0 && addedBots.length > 0) {
    ctx.balanceBotClasses(ctx.localPlayer || null, activeNow, mode, desiredTeams || null);
  }

  return {
    changed: previousCount !== activeNow.length || removedBots.length > 0 || addedBots.length > 0,
    previousCount,
    nextCount: activeNow.length,
    removedBots,
    addedBots
  };
}

export function applyHostBotFillOnPlayerJoined(ctx = {}) {
  const humanCount = Math.max(1, ctx.humanCount || (1 + (Array.isArray(ctx.remotePlayersList) ? ctx.remotePlayersList.length : 0)));
  const desiredCount = (typeof ctx.serverBotCount === 'number')
    ? (ctx.botFillEnabled === false ? 0 : Math.max(0, ctx.serverBotCount))
    : computeDesiredBotCount({
        botFillEnabled: ctx.botFillEnabled !== false,
        targetBotCount: ctx.targetBotCount ?? null,
        maxPlayers: ctx.maxPlayers || 6,
        humanCount
      });
  return reconcileBotPoolToAllocation({
    ...ctx,
    desiredCount,
    desiredTeams: Array.isArray(ctx.serverBotTeams) ? ctx.serverBotTeams : ctx.desiredTeams
  });
}

export function applyHostBotFillOnPlayerLeft(ctx = {}) {
  const humanCount = Math.max(1, ctx.humanCount || (1 + (Array.isArray(ctx.remotePlayersList) ? ctx.remotePlayersList.length : 0)));
  const desiredCount = (typeof ctx.serverBotCount === 'number')
    ? (ctx.botFillEnabled === false ? 0 : Math.max(0, ctx.serverBotCount))
    : computeDesiredBotCount({
        botFillEnabled: ctx.botFillEnabled !== false,
        targetBotCount: ctx.targetBotCount ?? null,
        maxPlayers: ctx.maxPlayers || 6,
        humanCount
      });
  return reconcileBotPoolToAllocation({
    ...ctx,
    desiredCount,
    desiredTeams: Array.isArray(ctx.serverBotTeams) ? ctx.serverBotTeams : ctx.desiredTeams
  });
}
