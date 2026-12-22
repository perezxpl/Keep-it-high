// =========================================================================
// PLAYER/DEATH.JS - DYNAMICZNY SILNIK FIZYKI ŚMIERCI I RAGDOLLA (VERLET)
// Odpowiada za punktowy impuls zgonu, bezwładność kończyn i układanie ciała.
// =========================================================================

import { CONFIG, ARENA_LEFT, ARENA_RIGHT, START_X } from '../config.js';
import { GROUND_Y, triggerScreenShake, spawnBloodDecal, spawnBloodFountain, spawnBloodDrip, spawnBloodSpurt, isGroundAt } from '../world.js';
import { ARENA_PLATFORMS, customObstacles, getPlatformSurfaceY, getPlatformBounds, getActiveArena } from '../obstacles.js';
import { resolveCircleVsClosedPolygon, intersectSegmentWithClosedPolygon } from '../obstacles/polygonCollision.js';
import { getArmAnglesForTarget } from './ik.js';
import { WEAPONS } from '../weapons.js';
import { extinguishCombatant } from '../weapons/flamethrower.js';
import { evaluateSpawnSafety, findDynamicSafeSpawns } from './spawnSafety.js';
import { ACID_SURGE_SYSTEM } from '../arenas/arena2/state.js';
import { getRiverbankGroundY, getSafeArena3Spawn, getSafeSurfaceBelow } from '../arenas/arena3/state.js';
import { deathmatchState } from '../deathmatch/state.js';
import { clearPlayerThrownTomahawks } from '../projectiles.js';
import { spawnDroppedWeapon } from '../pickup/index.js';
import { restorePlayerArmoryLoadout, applyPendingMatchLoadoutOnRespawn } from '../loadout/index.js';
import { setPlayerClass } from './state.js';
import { resetCharacterPoseToStanding } from './spawnGrounder.js';
import { onCharacterRespawnCorpse } from '../zombie/index.js';
import { clearJuggernautMode } from './juggernaut.js';
import { resolveEntityCosmetics } from './renderer/legendaryCosmetics.js';
import { triggerKillEffect } from './renderer/killEffects.js';

const _ragPolyHit = { hit: false, nx: 0, ny: 0, pen: 0, hitX: 0, hitY: 0, edgeIndex: -1, walkable: false };
const _ragSegHit = { hit: false, t: 0, x: 0, y: 0, hitX: 0, hitY: 0, nx: 0, ny: 0, edgeIndex: -1, walkable: false };
const _ragNodes = [null, null, null, null, null, null];

function resolveRagdollNodePolygons(n, applyImpulse, rag = null) {
  if (!Array.isArray(ARENA_PLATFORMS)) return;
  for (let pass = 0; pass < 2; pass++) {
    let anyHit = false;
    const stepVx = n.x - n.oldX;
    const stepVy = n.y - n.oldY;
    const swept = applyImpulse && pass === 0 && (stepVx * stepVx + stepVy * stepVy > n.r * n.r);
    for (let i = 0; i < ARENA_PLATFORMS.length; i++) {
      const plat = ARENA_PLATFORMS[i];
      if (!plat || plat.solid === false || plat.intact === false || plat.destroyed) continue;
      if (!(plat.isClosedPolygon && Array.isArray(plat.polygon) && plat.polygon.length >= 3)) continue;
      if (swept) {
        const seg = intersectSegmentWithClosedPolygon(n.oldX, n.oldY, n.x, n.y, plat.polygon, plat._polyBounds || null, _ragSegHit);
        if (seg) {
          n.x = seg.hitX + seg.nx * n.r;
          n.y = seg.hitY + seg.ny * n.r;
        }
      }
      const hit = resolveCircleVsClosedPolygon(n.x, n.y, n.r, plat.polygon, plat._polyBounds || null, _ragPolyHit);
      if (!hit) continue;
      anyHit = true;
      const pushX = hit.nx * hit.pen;
      const pushY = hit.ny * hit.pen;
      n.x += pushX;
      n.y += pushY;

      if (applyImpulse) {
        const vx = n.x - n.oldX;
        const vy = n.y - n.oldY;
        const vn = vx * hit.nx + vy * hit.ny;
        if (vn < 0) {
          const bounce = (Math.abs(vn) > 1.2) ? 0.15 : 0;
          const friction = hit.walkable ? 0.68 : 0.85;
          const tx = -hit.ny;
          const ty = hit.nx;
          const vt = (vx * tx + vy * ty) * friction;
          const outVn = -vn * bounce;
          const newVx = tx * vt + hit.nx * outVn;
          const newVy = ty * vt + hit.ny * outVn;
          n.oldX = n.x - newVx;
          n.oldY = n.y - newVy;
          if (Math.abs(vn) > 1.4 && rag && (n === rag.chest || n === rag.pelvis)) {
            triggerScreenShake(1.5);
            spawnBloodSpurt(hit.hitX, hit.hitY, (Math.random() - 0.5) * 4, -2.0, 7, 0.9);
          }
        }
      } else {
        n.oldX += pushX;
        n.oldY += pushY;
      }
    }
    if (!anyHit) break;
  }
}

/**
 * Zwraca wysokość najbliższej platformy lub ziemi pod danym punktem (x, y)
 */
function getSurfaceUnderPoint(x, y, groundY) {
  const curArena = (typeof getActiveArena === 'function') ? getActiveArena() : null;
  const isA1 = (curArena?.id === 'arena-1');
  const isA2 = (curArena?.id === 'arena-2');
  const isA3 = (curArena?.id === 'arena-3');
  let baseGroundY = groundY;
  if (isA3 && typeof getRiverbankGroundY === 'function') {
    baseGroundY = getRiverbankGroundY(x);
  }
  const hasGround = (typeof isGroundAt === 'function') ? isGroundAt(x) : true;
  const arenaAbyssFloor = Math.max(
    groundY + 600,
    ((curArena?.abyssDeathY ?? curArena?.height ?? 2400) + 600)
  );
  let floor = isA1
    ? ((curArena?.abyssDeathY ?? 3960) + 900)
    : ((isA2 || (!hasGround && !isA3)) ? arenaAbyssFloor : baseGroundY);

  if (Array.isArray(ARENA_PLATFORMS)) {
    for (let i = 0; i < ARENA_PLATFORMS.length; i++) {
      const plat = ARENA_PLATFORMS[i];
      if (!plat || plat.isWall || plat.solid === false || plat.isPlatform === false || plat.intact === false || plat.destroyed) continue;
      if (plat.isClosedPolygon || (Array.isArray(plat.polygon) && plat.polygon.length >= 3)) continue;
      if (isA3 && (plat.id === 'ground_left' || plat.id === 'ground_right' || plat.id === 'riverbank_left_oval' || plat.id === 'riverbank_right_oval' || plat.id === 'world_boundary_left' || plat.id === 'world_boundary_right')) continue;
      const bnds = (typeof getPlatformBounds === 'function') ? getPlatformBounds(plat) : { minX: plat.x, maxX: plat.x + plat.w };
      if (x >= bnds.minX - 6 && x <= bnds.maxX + 6) {
        const topY = (plat.surfacePoints && plat.surfacePoints.length >= 2 && typeof getPlatformSurfaceY === 'function')
          ? getPlatformSurfaceY(plat, x, groundY)
          : ((plat.y !== undefined) ? (typeof getPlatformSurfaceY === 'function' ? getPlatformSurfaceY(plat, x, groundY) : plat.y) : (groundY - (plat.relY || 0)));
        if (typeof topY === 'number' && !Number.isNaN(topY) && y <= topY + 16 && topY < floor) {
          floor = topY;
        }
      }
    }
  }
  if (Array.isArray(customObstacles)) {
    for (const obs of customObstacles) {
      const topY = obs.y !== undefined ? obs.y : (groundY - obs.relY);
      if (x >= obs.x - 6 && x <= obs.x + obs.w + 6) {
        if (typeof topY === 'number' && !Number.isNaN(topY) && y <= topY + 16 && topY < floor) {
          floor = topY;
        }
      }
    }
  }
  return floor;
}

/**
 * Sztywny więz odległości (odcinek kręgosłupa miednica-klatka)
 */
function solveDistanceConstraint(p1, p2, targetDist) {
  const dx = p2.x - p1.x;
  const dy = p2.y - p1.y;
  const dist = Math.hypot(dx, dy) || 0.001;
  const diff = (dist - targetDist) / dist;
  const offsetX = dx * diff * 0.5;
  const offsetY = dy * diff * 0.5;
  p1.x += offsetX;
  p1.y += offsetY;
  p2.x -= offsetX;
  p2.y -= offsetY;
}

/**
 * Więz maksymalnej odległości (zapobiega rozciąganiu rąk i nóg)
 */
function solveMaxDistanceConstraint(p1, p2, maxDist) {
  const dx = p2.x - p1.x;
  const dy = p2.y - p1.y;
  const dist = Math.hypot(dx, dy) || 0.001;
  if (dist > maxDist) {
    const diff = (dist - maxDist) / dist;
    p1.x += dx * diff * 0.5;
    p1.y += dy * diff * 0.5;
    p2.x -= dx * diff * 0.5;
    p2.y -= dy * diff * 0.5;
  }
}

/**
 * Inicjalizacja bezwładnego szkieletu w DOKŁADNYM układzie z ostatniej klatki życia
 */
export function initPlayerRagdoll(p, groundY) {
  const hipX = p.x + p.w / 2;
  const hipY = p.y + p.h - 40 + (p.pelvisY || 0);
  const facing = p.facing || 1;

  const torsoAngle = p.pose?.torsoTilt || p.torsoTilt || 0;
  const chestX = hipX + 22 * Math.sin(torsoAngle);
  const chestY = hipY - 22 * Math.cos(torsoAngle);

  // Rzeczywiste współrzędne kończyn z ostatniej klatki animacji (tylko gdy poza jest zainicjalizowana)
  const hasValidPose = !!(
    p.pose &&
    p.pose.initialized &&
    typeof p.pose.footFrontX === 'number' &&
    typeof p.pose.footFrontY === 'number' &&
    Math.hypot(p.pose.footFrontX - hipX, p.pose.footFrontY - hipY) < 120
  );
  const fFX = hasValidPose ? p.pose.footFrontX : (hipX + 10 * facing);
  const fFY = hasValidPose ? p.pose.footFrontY : (hipY + 44);
  const fBX = (hasValidPose && typeof p.pose.footBackX === 'number') ? p.pose.footBackX : (hipX - 10 * facing);
  const fBY = (hasValidPose && typeof p.pose.footBackY === 'number') ? p.pose.footBackY : (hipY + 44);

  // Pozycje dłoni obliczone z geometrii barków
  const shArmLen = p.upperArmLen + p.forearmLen;
  const armFrontSwing = hasValidPose ? (p.pose.armFrontSwing || 0) : 0;
  const armBackSwing = hasValidPose ? (p.pose.armBackSwing || 0) : 0;
  const hFX = chestX + Math.sin(armFrontSwing) * shArmLen * facing;
  const hFY = chestY + Math.cos(armFrontSwing) * shArmLen;
  const hBX = chestX + Math.sin(armBackSwing) * shArmLen * facing;
  const hBY = chestY + Math.cos(armBackSwing) * shArmLen;

  // Zachowanie pędu postaci + punktowy impuls od kuli/wybuchu
  const baseVx = Math.max(-28, Math.min(28, p.vx || 0));
  const baseVy = Math.max(-28, Math.min(28, p.vy || 0));
  const rawImp = p.deathImpulse || { vx: -facing * 3.5, vy: -1.2 };
  const imp = {
    vx: Math.max(-24, Math.min(24, rawImp.vx || 0)),
    vy: Math.max(-24, Math.min(24, rawImp.vy || 0))
  };
  const hitY = p.deathHitPoint?.y ?? (hipY - 10);

  // Podział energii kinetycznej w zależności od miejsca trafienia
  const isUpper = hitY < hipY - 6;
  const chestImpX = imp.vx * (isUpper ? 1.15 : 0.45);
  const chestImpY = imp.vy * (isUpper ? 1.15 : 0.45);
  const pelvisImpX = imp.vx * (isUpper ? 0.45 : 1.15);
  const pelvisImpY = imp.vy * (isUpper ? 0.45 : 1.15);

  // Ograniczenie początkowej prędkości pionowej – zwłoki nigdy nie powinny być katapultowane w niebo
  const initChestVy = Math.max(-3.5, Math.min(8.0, baseVy * 0.4 + chestImpY));
  const initPelvisVy = Math.max(-3.0, Math.min(8.0, baseVy * 0.4 + pelvisImpY));
  const initLimbVy = Math.max(-2.5, Math.min(6.0, baseVy * 0.3 + imp.vy * 0.3));

  p.ragdoll = {
    pelvis:    { x: hipX,   y: hipY,   oldX: hipX - (baseVx + pelvisImpX), oldY: hipY - initPelvisVy, r: 8 },
    chest:     { x: chestX, y: chestY, oldX: chestX - (baseVx + chestImpX), oldY: chestY - initChestVy, r: 8 },
    footFront: { x: fFX,    y: fFY,    oldX: fFX - (baseVx * 0.8 + imp.vx * 0.3), oldY: fFY - initLimbVy, r: 5 },
    footBack:  { x: fBX,    y: fBY,    oldX: fBX - (baseVx * 0.8 + imp.vx * 0.3), oldY: fBY - initLimbVy, r: 5 },
    handFront: { x: hFX,    y: hFY,    oldX: hFX - (baseVx * 0.9 + imp.vx * 0.6), oldY: hFY - initLimbVy, r: 4 },
    handBack:  { x: hBX,    y: hBY,    oldX: hBX - (baseVx * 0.9 + imp.vx * 0.6), oldY: hBY - initLimbVy, r: 4 },

    torsoLen: 22,
    legMax: (p.thighLen + p.shinLen) * 0.96,
    armMax: (p.upperArmLen + p.forearmLen) * 0.95
  };
}

/**
 * Krok fizyki cząsteczkowej Verlet: grawitacja, tarcie, kolizje z ziemią i więzy
 */
export function updatePlayerRagdoll(p, groundY) {
  if (!p.ragdoll) {
    initPlayerRagdoll(p, groundY);
  }

  const rag = p.ragdoll;
  _ragNodes[0] = rag.pelvis;
  _ragNodes[1] = rag.chest;
  _ragNodes[2] = rag.footFront;
  _ragNodes[3] = rag.footBack;
  _ragNodes[4] = rag.handFront;
  _ragNodes[5] = rag.handBack;

  // 1. Integracja pozycji z tłumieniem i grawitacją
  for (let ni = 0; ni < 6; ni++) {
    const n = _ragNodes[ni];
    let vx = (n.x - n.oldX) * 0.985;
    let vy = (n.y - n.oldY) * 0.985 + 0.38;

    vx = Math.max(-28, Math.min(28, vx));
    // Zabezpieczenie przed wystrzałami w górę (Verlet velocity blowout cap)
    if (vy < -5.5) vy = -5.5;
    if (vy > 28) vy = 28;

    n.oldX = n.x;
    n.oldY = n.y;
    n.x += vx;
    n.y += vy;

    // Kolizja z zamknietymi wielokatami (luki, rury, skaly)
    resolveRagdollNodePolygons(n, true, rag);

    // Kolizja z podłożem
    const floorY = getSurfaceUnderPoint(n.x, n.y, groundY);
    if (n.y >= floorY - n.r) {
      n.y = floorY - n.r;

      const curArena = typeof getActiveArena === 'function' ? getActiveArena() : null;
      let slope = 0;
      if (curArena?.id === 'arena-3' && typeof getRiverbankGroundY === 'function') {
        slope = (getRiverbankGroundY(n.x + 4) - getRiverbankGroundY(n.x - 4)) / 8;
      }
      if (Math.abs(slope) > 0.03) {
        n.oldX -= slope * 0.25;
      }

      const curVx = n.x - n.oldX;
      n.oldX = n.x - curVx * 0.68; // Tarcie o podłoże

      const curVy = n.y - n.oldY;
      if (curVy > 1.2) {
        n.oldY = n.y + Math.min(curVy * 0.15, 1.2); // Tłumiony, realistyczny odskok
        if (n === rag.chest || n === rag.pelvis) {
          triggerScreenShake(1.5);
          if (floorY < groundY + 500) {
            spawnBloodDecal(n.x, floorY, 1.4, curVx);
            spawnBloodSpurt(n.x, floorY, (Math.random() - 0.5) * 4, -2.0, 7, 0.9);
          }
        }
      } else {
        if (n.oldY > n.y) {
          n.oldY = n.y; // Spoczynek – zapobiegaj fałszywemu pędowi ku górze
        }
      }
    }

    // Ściany areny
    const curArena = typeof getActiveArena === 'function' ? getActiveArena() : null;
    const wallRight = (curArena?.id === 'arena-3') ? 4400 : ((typeof curArena?.width === 'number') ? curArena.width : ARENA_RIGHT);
    if (n.x < ARENA_LEFT + n.r) { n.x = ARENA_LEFT + n.r; n.oldX = n.x; }
    if (n.x > wallRight - n.r) { n.x = wallRight - n.r; n.oldX = n.x; }
  }

  // 2. Relaksacja więzów szkieletu
  for (let i = 0; i < 6; i++) {
    solveDistanceConstraint(rag.pelvis, rag.chest, rag.torsoLen);

    solveMaxDistanceConstraint(rag.pelvis, rag.footFront, rag.legMax);
    solveMaxDistanceConstraint(rag.pelvis, rag.footBack, rag.legMax);
    solveMaxDistanceConstraint(rag.chest, rag.handFront, rag.armMax);
    solveMaxDistanceConstraint(rag.chest, rag.handBack, rag.armMax);

    // Zabezpieczenie przed zapadaniem się stawów
    for (let ni = 0; ni < 6; ni++) {
      const n = _ragNodes[ni];
      resolveRagdollNodePolygons(n, false, rag);
      const fl = getSurfaceUnderPoint(n.x, n.y, groundY);
      const minY = fl - n.r;
      if (n.y > minY) {
        const delta = n.y - minY;
        n.y = minY;
        n.oldY -= delta; // Przesuń oldY o tę samą deltę – zapobiega wstrzykiwaniu energii kinetycznej w górę
      }
    }
  }

  // Synchronizacja współrzędnych gracza z miednicą
  p.x = rag.pelvis.x - p.w / 2;
  p.y = rag.pelvis.y - p.h + 20;
  p.vx = Math.max(-28, Math.min(28, rag.pelvis.x - rag.pelvis.oldX));
  p.vy = Math.max(-28, Math.min(28, rag.pelvis.y - rag.pelvis.oldY));
}

/**
 * Zwraca dynamiczną pozę ragdolla do przekazania do renderera
 */
export function getRagdollRenderPose(p, groundY) {
  if (!p.ragdoll) {
    initPlayerRagdoll(p, groundY);
  }

  const rag = p.ragdoll;
  const dx = rag.chest.x - rag.pelvis.x;
  const dy = rag.chest.y - rag.pelvis.y;

  const torsoTilt = Math.atan2(dx, -dy);
  const facingDir = (rag.chest.x >= rag.pelvis.x) ? 1 : -1;

  const armRight = getArmAnglesForTarget(
    (rag.handFront.x - rag.chest.x) * facingDir,
    rag.handFront.y - rag.chest.y,
    p.upperArmLen,
    p.forearmLen,
    1
  );

  const armLeft = getArmAnglesForTarget(
    (rag.handBack.x - rag.chest.x) * facingDir,
    rag.handBack.y - rag.chest.y,
    p.upperArmLen,
    p.forearmLen,
    1
  );

  return {
    hipX: rag.pelvis.x,
    hipY: rag.pelvis.y,
    torsoTilt,
    headPitch: Math.sin(torsoTilt) * 0.45,
    footFrontX: rag.footFront.x,
    footFrontY: rag.footFront.y,
    footFrontAnkle: torsoTilt * 0.35,
    footBackX: rag.footBack.x,
    footBackY: rag.footBack.y,
    footBackAnkle: torsoTilt * 0.35,
    armFrontSwing: armRight.swing,
    armFrontElbow: armRight.elbow,
    armBackSwing: armLeft.swing,
    armBackElbow: armLeft.elbow
  };
}

/**
 * Wybiera bezpieczny punkt odrodzenia maksymalnie oddalony od wszystkich żywych przeciwników.
 * Automatycznie odrzuca pozycje z ogniem, kwasem, lawą, przepaścią, wodą lub opadającą suwnicą.
 */
export function getFarthestSpawnPoint(activeArena, respawningChar, combatantsList = null, groundY = GROUND_Y) {
  let rawCandidates = [];
  if (activeArena && Array.isArray(activeArena.spawns) && activeArena.spawns.length > 0) {
    rawCandidates = [...activeArena.spawns];
  } else {
    rawCandidates = [
      { x: START_X - 60, y: Math.min(580, groundY - 74), facing: 1 },
      { x: START_X + 600, y: Math.min(580, groundY - 74), facing: -1 }
    ];
  }

  let candidates = [];
  for (let i = 0; i < rawCandidates.length; i++) {
    const res = evaluateSpawnSafety(rawCandidates[i], activeArena, respawningChar, groundY);
    if (res.safe && res.adjustedSpawn) {
      candidates.push(res.adjustedSpawn);
    }
  }

  // Jeśli wszystkie predefiniowane spawny są zagrożone (np. spalone ogniem, pod suwnicą, w kwasie lub kraterach),
  // dynamicznie wyszukaj pewne punkty na stabilnych platformach i gruncie aktywnej areny.
  if (candidates.length === 0) {
    candidates = findDynamicSafeSpawns(activeArena, respawningChar, groundY, rawCandidates);
  }

  const isCyan = (respawningChar.team === 'CYAN' || (!respawningChar.team && !respawningChar.isBot));
  const isFFA = (typeof deathmatchState !== 'undefined' && deathmatchState.active && deathmatchState.mode === 'FFA');

  // Wyszukaj wszystkich żywych przeciwników
  const livingEnemies = [];
  let sourceCombatants = Array.isArray(combatantsList) && combatantsList.length > 0 ? combatantsList : null;
  if (!sourceCombatants && Array.isArray(respawningChar._targets) && respawningChar._targets.length > 0) {
    sourceCombatants = respawningChar._targets;
  }
  if (!sourceCombatants && typeof deathmatchState !== 'undefined' && Array.isArray(deathmatchState.participants)) {
    sourceCombatants = deathmatchState.participants.map(p => p.ref).filter(Boolean);
  }

  if (Array.isArray(sourceCombatants)) {
    for (const c of sourceCombatants) {
      if (!c || c === respawningChar || c.isDead || (c.isBot && !c.active)) continue;
      // W trybie drużynowym pomijaj sojuszników
      if (!isFFA && respawningChar.team && c.team && respawningChar.team === c.team) continue;
      livingEnemies.push(c);
    }
  }

  // Jeśli brak żywych wrogów, wybierz spawn według drużyny
  if (livingEnemies.length === 0) {
    const teamSpawns = candidates.filter(s => (isCyan ? (s.facing >= 0 || s.x < 2000) : (s.facing < 0 || s.x >= 2000)));
    const pool = (teamSpawns.length > 0) ? teamSpawns : candidates;
    return pool[Math.floor(Math.random() * pool.length)];
  }

  // Oblicz min-odległość do wroga dla każdego kandydata i wybierz ten o największej odległości
  let maxMinDist = -1;
  const scored = [];

  for (const s of candidates) {
    let minDist = Infinity;
    for (const enemy of livingEnemies) {
      const ex = enemy.x + (enemy.w || 24) * 0.5;
      const ey = enemy.y + (enemy.h || 70) * 0.5;
      const d = Math.hypot(s.x - ex, s.y - ey);
      if (d < minDist) {
        minDist = d;
      }
    }
    scored.push({ spawn: s, dist: minDist });
    if (minDist > maxMinDist) {
      maxMinDist = minDist;
    }
  }

  // Wybierz losowo spośród najlepszych (w obrębie 140px od maksimum)
  const topTier = scored.filter(item => item.dist >= maxMinDist - 140);
  if (topTier.length > 0) {
    return topTier[Math.floor(Math.random() * topTier.length)].spawn;
  }
  return candidates[0];
}

/**
 * Pętla aktualizacji stanu śmierci i respawnu (wywoływana w pętli gracza)
 */
export function handlePlayerDeath(player, groundY, combatants = null) {
  // Jednorazowe wyzwolenie legendarnego Kill FX zabojcy (z deduplikacja 90ms)
  if (!player._killFxTriggeredThisDeath) {
    player._killFxTriggeredThisDeath = true;
    const killerRef = player.killer || player.lastAttacker;
    if (killerRef && typeof killerRef === 'object' && killerRef !== player && !killerRef.isHazard) {
      const fx = resolveEntityCosmetics(killerRef).killFxSkin;
      if (fx) {
        triggerKillEffect(fx, (player.x || 0) + (player.w || 24) * 0.5, (player.y || 0) + (player.h || 70) * 0.45);
      }
    }
  }

  // Gwarantowane jednorazowe upuszczenie broni przy zgonie postaci
  if (!player._droppedWeaponThisDeath && player.currentWeapon) {
    player._droppedWeaponThisDeath = true;
    const dropFacing = player.facing || 1;
    const dropVx = (player.deathImpulse?.vx || player.vx || 0) * 0.35 + dropFacing * 2.0;
    const dropVy = (player.deathImpulse?.vy || -3.6);
    spawnDroppedWeapon(
      player.x + (player.w || 24) * 0.5,
      player.y + 24,
      dropVx,
      dropVy,
      player.currentWeapon,
      dropFacing,
      null,
      player
    );
  }

  player.respawnTimer--;

  player.kickMode = 'GROUND';
  player.kickState = 'IDLE';
  player.bicycleTimer = 0;
  player.spinVolleyTimer = 0;
  player.scissorTimer = 0;

  if (player.isReloading) {
    player.isReloading = false;
    player.reloadTimer = 0;
    if (player.ammo) {
      for (const k in player.ammo) {
        player.ammo[k].isReloading = false;
        player.ammo[k].reloadTimer = 0;
      }
    }
  }

  const isGibbedOrDissolved = !!(player.isGibbed || player.gibbed || (player.acidDeath && (player.acidDeath.active || player.acidDeath.dissolved)));
  if (isGibbedOrDissolved) {
    // Postac rozerwana/rozpuszczona — ZERO stacjonarnego krwawienia z pustego powietrza w (player.x, player.y)!
    player.bleedTimer = 0;
    player.neckFountainTimer = 0;
    player.bleeding = false;
    player.bleedRate = 0;
    player.vx = 0;
    player.vy = 0;
  } else {
    if (player.bleedTimer === undefined) {
      player.bleedTimer = 90;
    }
    // Swobodne lanie się i kapanie krwi z bezwładnego, nierozerwanego ciała
    if (player.bleedTimer > 0) {
      player.bleedTimer--;
      if (player.bleedTimer % 2 === 0) {
        const woundX = (player.ragdoll ? player.ragdoll.chest.x : (player.x + player.w / 2)) + (Math.random() * 8 - 4);
        const woundY = (player.ragdoll ? player.ragdoll.chest.y : (player.y + player.h / 2)) + (Math.random() * 6 - 3);
        const pVx = player.ragdoll ? (player.ragdoll.chest.x - player.ragdoll.chest.oldX) : (player.vx || 0);
        const pVy = player.ragdoll ? (player.ragdoll.chest.y - player.ragdoll.chest.oldY) : (player.vy || 0);
        spawnBloodDrip(woundX, woundY, pVx * 0.35 + (Math.random() - 0.5) * 1.4, pVy * 0.35 + Math.random() * 1.2, 2);
      }
    }

    if (player.neckFountainTimer > 0) {
      player.neckFountainTimer--;
      if (player.neckFountainTimer % 2 === 0) {
        const neckX = player.ragdoll ? player.ragdoll.chest.x : (player.x + player.w / 2);
        const neckY = player.ragdoll ? (player.ragdoll.chest.y - 10) : (player.y + 14);
        spawnBloodFountain(neckX, neckY, player.facing, 4);
      }
    }

    updatePlayerRagdoll(player, groundY);
  }
  player.vx = Math.max(-28, Math.min(28, player.vx || 0));
  player.vy = Math.max(-28, Math.min(28, player.vy || 0));

  // Respawn: odnowienie stanu i przywrócenie kompletnych kończyn
  if (player.respawnTimer <= 0) {
    onCharacterRespawnCorpse(player, groundY);
    extinguishCombatant(player);
    player._lifeEpoch = (player._lifeEpoch || 0) + 1;
    player._killFxTriggeredThisDeath = false;
    player.lastDamageImpulse = null;
    player.lastDamageHitPoint = null;
    player.isDead = false;
    player.isSquashed = false;
    player.isCrushed = false;
    player.isGibbed = false;
    player.infected = false;
    player.infectionTimer = 0;
    player.zombieBiteCount = 0;
    player._droppedWeaponThisDeath = false;
    player.axeThrown = false;
    player.meleeBloodTimer = 0;
    clearPlayerThrownTomahawks(player);
    clearJuggernautMode(player);
    player.isAcidDying = false;
    player.hp = player.maxHp;
    player.killer = null;
    player.killerBulletId = null;
    player.killedByHeadshot = false;
    player.lastAttacker = null;
    player.lastAttackerTimer = 0;
    player._fragRecorded = false;
    player._dmDeathRecorded = false;
    player._calloutDeathRecorded = false;
    player.acidDeath = {
      active: false,
      timer: 0,
      maxDuration: 1.2,
      splashTriggered: false,
      dissolved: false
    };

    // Odnowienie zapasu amunicji po odrodzeniu
    if (player.ammo) {
      const wepDefaults = {
        AK47: { currentAmmo: 30, reserveAmmo: 90, reloadTime: 2.0 },
        SHOTGUN: { currentAmmo: 8, reserveAmmo: 64, reloadTime: 2.5 },
        SNIPER: { currentAmmo: 5, reserveAmmo: 25, reloadTime: 2.8 },
        GLOCK: { currentAmmo: 17, reserveAmmo: 68, reloadTime: 1.4 },
        REVOLVER: { currentAmmo: 6, reserveAmmo: 36, reloadTime: 2.2 },
        SAWED_OFF: { currentAmmo: 2, reserveAmmo: 18, reloadTime: 1.8 },
        RPG7: { currentAmmo: 1, reserveAmmo: 3, reloadTime: 2.6 },
        FLAMETHROWER: { currentAmmo: 100, reserveAmmo: 200, reloadTime: 2.6 },
        MINIGUN: { currentAmmo: 150, reserveAmmo: 300, reloadTime: 3.5 }
      };
      for (const [wepId, def] of Object.entries(wepDefaults)) {
        if (!player.ammo[wepId]) {
          player.ammo[wepId] = {
            magSize: def.currentAmmo,
            currentAmmo: def.currentAmmo,
            reserveAmmo: def.reserveAmmo,
            reloadTime: def.reloadTime,
            reloadDuration: Math.round(def.reloadTime * 60),
            isReloading: false,
            reloadTimer: 0
          };
        } else {
          player.ammo[wepId].currentAmmo = def.currentAmmo;
          player.ammo[wepId].reserveAmmo = def.reserveAmmo;
          player.ammo[wepId].isReloading = false;
          player.ammo[wepId].reloadTimer = 0;
        }
      }
    }
    player.isReloading = false;
    player.reloadTimer = 0;
    player.emptyAmmoAlert = 0;

    // Przywrócenie początkowego uzbrojenia (lub nałożenie oczekującego zestawu z menu pauzy) przy odrodzeniu
    if (player.isBot) {
      if (player.combatRole === 'RECON' || player.classType === 'AERO') player.currentWeapon = WEAPONS.SNIPER;
      else if (player.combatRole === 'BREACHER' || player.classType === 'STRIKER') player.currentWeapon = WEAPONS.SHOTGUN;
      else player.currentWeapon = WEAPONS.AK47;
    } else {
      applyPendingMatchLoadoutOnRespawn(player, { setPlayerClass });
    }

    player.hasHead = true;
    player.decapitated = false;
    player.isGibbed = false;
    player.neckFountainTimer = 0;
    player.bleedTimer = 0;
    player.deathSpiralTimer = 0;
    player.deathInitDone = false;
    player.corpseAngle = 0;
    player.corpseRotVel = 0;
    player.deathTilt = 0;
    player.deathRotVel = 0;
    player.isSettled = false;
    player.pelvisY = -11.8;
    player.torsoTilt = 0;
    player.torsoTiltVel = 0;
    player.headBobVel = 0;
    player.severedHead = null;
    player.ragdoll = null;
    player.deathHitPoint = null;
    player.deathImpulse = null;

    player.dismembered = {
      armFront: false,
      armBack: false,
      legFront: false,
      legBack: false
    };

    if (player.pose) player.pose.initialized = false;

    player.spawnProtectionTimer = 150; // 2.5 sekundy nietykalności i zakazu zadawania obrażeń

    const activeArena = typeof getActiveArena === 'function' ? getActiveArena() : null;
    const isCyan = (player.team === 'CYAN' || (!player.team && !player.isBot));
    const scatterX = (Math.random() - 0.5) * 24;

    const chosenSpawn = getFarthestSpawnPoint(activeArena, player, combatants, groundY);
    const isA3Respawn = (activeArena?.id === 'arena-3' || activeArena?.alias === 'JUNGLE_ARENA' || activeArena?.alias === 'ARENA_3' || activeArena?.alias === 'ARENA_FOUNDRY');
    if (chosenSpawn) {
      const baseSpawnX = chosenSpawn.x !== undefined ? chosenSpawn.x : (isCyan ? 530 : 3470);
      const baseSpawnY = chosenSpawn.y !== undefined ? chosenSpawn.y : 350;
      const baseFacing = chosenSpawn.facing !== undefined ? chosenSpawn.facing : (baseSpawnX < 2000 ? 1 : -1);

      const scatteredCheck = evaluateSpawnSafety(
        { x: baseSpawnX + scatterX, y: baseSpawnY, facing: baseFacing },
        activeArena,
        player,
        groundY
      );
      const verifiedSpawn = (scatteredCheck.safe && scatteredCheck.adjustedSpawn)
        ? scatteredCheck.adjustedSpawn
        : (evaluateSpawnSafety({ x: baseSpawnX, y: baseSpawnY, facing: baseFacing }, activeArena, player, groundY).adjustedSpawn || { x: baseSpawnX, y: baseSpawnY, facing: baseFacing });

      player.x = verifiedSpawn.x;
      player.y = verifiedSpawn.y;
      player.facing = verifiedSpawn.facing;

      if (isA3Respawn) {
        const safeCandidate = getSafeArena3Spawn({ x: player.x, y: player.y, facing: player.facing }, player.h || 72, player.team || (isCyan ? 'CYAN' : 'ORANGE'));
        if (safeCandidate) {
          player.x = safeCandidate.x;
          player.y = safeCandidate.y;
        }
      }
    } else {
      player.x = player.isBot ? (START_X + 600 + scatterX) : (START_X - 60);
      if (isA3Respawn) {
        const safeA3Fallback = getSafeArena3Spawn({ x: player.x, y: 1120, facing: player.isBot ? -1 : 1 }, player.h || 72, isCyan ? 'CYAN' : 'ORANGE');
        if (safeA3Fallback) {
          player.x = safeA3Fallback.x;
          player.y = safeA3Fallback.y;
        } else {
          const safeBankX = isCyan ? 450 : 3950;
          const fallbackGroundY = (typeof getRiverbankGroundY === 'function') ? getRiverbankGroundY(safeBankX) : 1200;
          player.x = safeBankX;
          player.y = fallbackGroundY - (player.h || 72);
        }
      } else {
        player.y = groundY - player.h;
      }
      player.facing = player.isBot ? -1 : 1;
    }
    const baseJetMax = player.currentClass?.stats?.jetMax || player.jetMax || 144;
    player.jetMax = baseJetMax;
    player.jetFuel = baseJetMax;
    resetCharacterPoseToStanding(player, { facing: player.facing, onGround: true });
  }
}
