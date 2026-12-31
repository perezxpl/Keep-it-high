// =========================================================================
// PLAYER/POSTURECLEARANCE.JS - PRZESWIT SUFITU, OPTYMALNA POZYCJA I KAT STOKU
// Czysty modul lisciowy DAG (importuje wylacznie polygonCollision.js).
// Zero alokacji w petli update()/draw(), 0 cykli, ZERO EMOJIS.
// =========================================================================

import { getActivePolygonPlatforms } from '../obstacles/polygonCollision.js';

export const POSTURE_STAND_H = 72;
export const POSTURE_CROUCH_H = 45;
export const POSTURE_PRONE_H = 26;
export const POSTURE_STAGGER_H = 15;
export const CEILING_CLEARANCE_PAD = 3;
export const NEED_STAND_CLEARANCE = POSTURE_STAND_H + CEILING_CLEARANCE_PAD; // 75 px
export const NEED_CROUCH_CLEARANCE = POSTURE_CROUCH_H + CEILING_CLEARANCE_PAD; // 48 px
export const DEFAULT_CEILING_PROBE_MAX = 180;
export const MAX_CRAWL_SLOPE_RAD = 0.96; // ~55 deg
export const CRAWL_SLOPE_LERP_RATE = 18.0; // ~18 / s (~0.30 na klatke 60 FPS)

const _probeXs = [0, 0, 0];
const _polyBoundsScratch = { minX: 0, maxX: 0, minY: 0, maxY: 0 };
const _slopePtScratch = { x: 0, y: 0 };
const _slopeShScratch = { x: 0, y: 0 };
const _slopePivScratch = { x: 0, y: 0 };

/**
 * Zwraca pelna wysokosc stojacej postaci (z zachowaniem rollPrevHeight w trakcie przewrotu).
 */
export function getPlayerStandHeight(p) {
  if (!p) return POSTURE_STAND_H;
  if (p.isRolling && p.rollPrevHeight > 0) return p.rollPrevHeight;
  return (typeof p.h === 'number' && p.h > 0) ? p.h : POSTURE_STAND_H;
}

/**
 * Zwraca aktualna wysokosc kolidera postaci z pelna hierarchia:
 * stagger -> 15, prone -> hitboxHeight || 26, crouch -> hitboxHeight || 45, domyslnie p.h || 72.
 */
export function getPlayerColliderHeight(p) {
  if (!p) return POSTURE_STAND_H;
  if (p.staggerTimer > 0) return POSTURE_STAGGER_H;
  if (p.isProne) {
    const hh = p.hitboxHeight;
    return (typeof hh === 'number' && hh > 0 && hh <= 34) ? hh : POSTURE_PRONE_H;
  }
  if (p.isCrouching) {
    const hh = p.hitboxHeight;
    return (typeof hh === 'number' && hh > 0 && hh <= 54) ? hh : POSTURE_CROUCH_H;
  }
  return (typeof p.h === 'number' && p.h > 0) ? p.h : POSTURE_STAND_H;
}

/**
 * Minimalny przeswit potrzebny, aby dana postac mogla bezpiecznie wstac.
 */
export function getNeededStandClearance(p) {
  const standH = getPlayerStandHeight(p);
  const need = standH + CEILING_CLEARANCE_PAD;
  return need > NEED_STAND_CLEARANCE ? need : NEED_STAND_CLEARANCE;
}

/**
 * Wyznacza bezpieczne Y podstawy stop postaci (z ochrona przed nieaktualnym currentGroundY).
 */
export function getPlayerFeetY(p) {
  if (!p) return 0;
  const colH = getPlayerColliderHeight(p);
  const rawFeetY = (typeof p.y === 'number' && Number.isFinite(p.y) ? p.y : 0) + colH;
  if (
    p.onGround &&
    typeof p.currentGroundY === 'number' &&
    Number.isFinite(p.currentGroundY) &&
    Math.abs(rawFeetY - p.currentGroundY) <= 14
  ) {
    return p.currentGroundY;
  }
  return rawFeetY;
}

/**
 * Utrzymuje stopy postaci zakotwiczone w tym samym punkcie podloza podczas zmiany colH.
 */
export function syncColliderHeightFootAnchor(p) {
  if (!p || p.isRolling || (p.staggerTimer > 0)) return;
  const newColH = getPlayerColliderHeight(p);
  if (typeof p.lastColH === 'number' && Number.isFinite(p.lastColH) && p.lastColH !== newColH) {
    const deltaH = newColH - p.lastColH;
    if (deltaH > 0) {
      p.y -= deltaH;
    } else if (p.onGround && typeof p.currentGroundY === 'number' && Number.isFinite(p.currentGroundY)) {
      const expectedY = p.currentGroundY - newColH;
      if (Math.abs((p.y - deltaH) - expectedY) <= 16) {
        p.y = expectedY;
      } else {
        p.y -= deltaH;
      }
    } else {
      p.y -= deltaH;
    }
  }
  p.lastColH = newColH;
}

function getPolygonWindingSignFast(poly) {
  const n = poly.length;
  if (n < 3) return 1;
  const p0 = poly[0];
  if (poly._sa2Len === n && poly._sa2X0 === p0.x && poly._sa2Y0 === p0.y && typeof poly._sa2Val === 'number') {
    return poly._sa2Val <= 0 ? 1 : -1;
  }
  let area2 = 0;
  for (let i = 0; i < n; i++) {
    const a = poly[i];
    const b = poly[(i + 1) % n];
    area2 += (b.x - a.x) * (b.y + a.y);
  }
  poly._sa2Len = n;
  poly._sa2X0 = p0.x;
  poly._sa2Y0 = p0.y;
  poly._sa2Val = area2;
  return area2 <= 0 ? 1 : -1;
}

function fillPolyBoundsScratch(poly) {
  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;
  for (let i = 0; i < poly.length; i++) {
    const pt = poly[i];
    if (pt.x < minX) minX = pt.x;
    if (pt.x > maxX) maxX = pt.x;
    if (pt.y < minY) minY = pt.y;
    if (pt.y > maxY) maxY = pt.y;
  }
  _polyBoundsScratch.minX = minX;
  _polyBoundsScratch.maxX = maxX;
  _polyBoundsScratch.minY = minY;
  _polyBoundsScratch.maxY = maxY;
  return _polyBoundsScratch;
}

/**
 * Mierzy realna wolna wysokosc pionowa (w px) nad podstawa stop postaci
 * probkujac lewa, srodkowa i prawa krawedz hitboxa w gore przeciwko pelnym,
 * nieprzelotowym wielokatom (w tym obracajacym sie planetoidom i 6 ruchomym odlamkom A4)
 * oraz litym brylo-sufitom. OBOWIAZKOWO ignoruje wszystkie platformy oneWay.
 * Zero alokacji w petli.
 */
export function measureCeilingClearance(
  player,
  platforms = null,
  customObs = null,
  groundY = 500,
  arenaId = null,
  maxProbe = DEFAULT_CEILING_PROBE_MAX
) {
  if (!player) return maxProbe;

  const pw = (typeof player.w === 'number' && player.w > 0) ? player.w : 24;
  const pxBase = (typeof player.x === 'number' && Number.isFinite(player.x)) ? player.x : 0;
  const feetY = getPlayerFeetY(player);
  const centerX = pxBase + pw * 0.5;
  const inset = Math.min(3, pw * 0.14);

  _probeXs[0] = pxBase + inset;
  _probeXs[1] = centerX;
  _probeXs[2] = pxBase + pw - inset;

  const leftProbeX = _probeXs[0];
  const rightProbeX = _probeXs[2];
  const slopeTan = (player.onGround && Number.isFinite(player.groundSlope))
    ? Math.max(-1.0, Math.min(1.0, player.groundSlope))
    : 0;

  let minClearance = maxProbe;

  // Strop dolnego tunelu w Arenie 3 (The Foundry)
  const resolvedArenaId = arenaId || (typeof window !== 'undefined' ? window.activeArenaId : null);
  if (resolvedArenaId === 'ARENA_3' || resolvedArenaId === 'ARENA_FOUNDRY') {
    const isUnderHatch = (centerX >= 750 && centerX <= 950) || (centerX >= 3450 && centerX <= 3650);
    if (!isUnderHatch && feetY > 970) {
      const dist = feetY - 970;
      if (dist > 0 && dist < minClearance) minClearance = dist;
    }
  }

  let platList = null;
  if (Array.isArray(platforms)) {
    platList = platforms;
  } else if (typeof window !== 'undefined' && Array.isArray(window.ARENA_PLATFORMS)) {
    platList = window.ARENA_PLATFORMS;
  } else {
    platList = getActivePolygonPlatforms();
  }

  if (Array.isArray(platList)) {
    const platLen = platList.length;
    for (let i = 0; i < platLen; i++) {
      const plat = platList[i];
      if (
        !plat ||
        plat.solid === false ||
        plat.blocksMovement === false ||
        plat.oneWay ||
        plat.isPlatform === false ||
        plat.type === 'water' ||
        plat.isJumpPad ||
        plat.type === 'jump_pad' ||
        plat.destroyed
      ) {
        continue;
      }
      if (plat.intact === false && plat.y >= 1310) continue;

      if (plat.isClosedPolygon && Array.isArray(plat.polygon) && plat.polygon.length >= 3) {
        const poly = plat.polygon;
        const b = plat._polyBounds || fillPolyBoundsScratch(poly);
        if (rightProbeX < b.minX || leftProbeX > b.maxX || b.minY > feetY || b.maxY < feetY - minClearance) {
          continue;
        }
        const windingSign = getPolygonWindingSignFast(poly);
        const n = poly.length;
        for (let e = 0; e < n; e++) {
          const a = poly[e];
          const c = poly[(e + 1) % n];
          const edx = c.x - a.x;
          if (Math.abs(edx) <= 1e-4) continue;
          const minEx = a.x < c.x ? a.x : c.x;
          const maxEx = a.x > c.x ? a.x : c.x;
          if (rightProbeX < minEx || leftProbeX > maxEx) continue;

          const edy = c.y - a.y;
          const len = Math.sqrt(edx * edx + edy * edy);
          if (len <= 1e-5) continue;
          // Wylacznie spodnie krawedzie sufitowe (normalna zewnetrzna skierowana w dol: ny > 0.12)
          const ny = (-edx / len) * windingSign;
          if (ny <= 0.12) continue;

          for (let k = 0; k < 3; k++) {
            const sx = _probeXs[k];
            if (sx < minEx || sx > maxEx) continue;
            const iy = a.y + ((sx - a.x) / edx) * edy;
            const slopeAdj = (sx - centerX) * slopeTan;
            const clampedAdj = slopeAdj < -12 ? -12 : (slopeAdj > 12 ? 12 : slopeAdj);
            const probeFloorY = feetY + clampedAdj;
            if (iy < probeFloorY - 6) {
              const dist = feetY - iy;
              if (dist < minClearance) {
                minClearance = dist;
              }
            }
          }
        }
        continue;
      }

      // Pelne bryly prostokatne (z wykluczeniem platform przelotowych / drop-through i podloza)
      if (plat.isDropThrough || plat.dropThrough || plat.allowDropThrough === true) continue;
      const isCeilingSolid = !!(
        plat.blocksCeiling ||
        plat.isA5Block ||
        plat.isWall ||
        (plat.blocksMovement === true && !plat.isTerrain && plat.kind !== 'floor' && !plat.isSlope)
      );
      if (!isCeilingSolid) continue;

      const platW = (plat.w !== undefined) ? plat.w : (plat.width || 0);
      if (platW <= 0) continue;
      const minX = plat.x || 0;
      const maxX = minX + platW;
      if (rightProbeX <= minX || leftProbeX >= maxX) continue;

      const topY = (plat.y !== undefined) ? plat.y : (groundY - (plat.relY || 0));
      if (!Number.isFinite(topY)) continue;
      const thick = plat.h ?? plat.height ?? plat.thickness ?? 20;
      const bottomY = topY + thick;
      if (bottomY < feetY - 6) {
        const dist = feetY - bottomY;
        if (dist < minClearance) {
          minClearance = dist;
        }
      }
    }
  }

  if (Array.isArray(customObs)) {
    for (let i = 0; i < customObs.length; i++) {
      const obs = customObs[i];
      if (!obs || obs.exploded || obs.oneWay || !(obs.solid || obs.isPlatform)) continue;
      const obsLeft = obs.x || 0;
      const obsRight = obsLeft + (obs.w || 40);
      if (rightProbeX <= obsLeft || leftProbeX >= obsRight) continue;
      const obsTop = (obs.y !== undefined) ? obs.y : (groundY - (obs.relY || 0));
      const obsBottom = obsTop + (obs.h || 20);
      if (obsBottom < feetY - 6) {
        const dist = feetY - obsBottom;
        if (dist < minClearance) {
          minClearance = dist;
        }
      }
    }
  }

  return minClearance > 0 ? minClearance : 0;
}

/**
 * Zwraca maksymalna dopuszczalna pozycje ('STAND' | 'CROUCH' | 'PRONE') dla zadanego przeswitu.
 */
export function getMaxAllowedPosture(player, headroom) {
  if (!Number.isFinite(headroom)) return 'STAND';
  if (headroom < NEED_CROUCH_CLEARANCE) return 'PRONE';
  if (headroom < getNeededStandClearance(player)) return 'CROUCH';
  return 'STAND';
}

function postureToRank(posture) {
  if (posture === 'PRONE') return 0;
  if (posture === 'CROUCH') return 1;
  return 2;
}

/**
 * Ustawia wskazana pozycje na obiekcie gracza i utrzymuje kotwice stop w tym samym miejscu.
 */
export function applyPostureToPlayer(player, posture, forcedByCeiling = false) {
  if (!player) return 'STAND';
  const standH = getPlayerStandHeight(player);
  if (posture === 'PRONE') {
    player.isProne = true;
    player.isCrouching = false;
    player.state = 'PRONE';
    player.hitboxHeight = POSTURE_PRONE_H;
  } else if (posture === 'CROUCH') {
    player.isProne = false;
    player.isCrouching = true;
    player.state = 'CROUCH';
    player.hitboxHeight = POSTURE_CROUCH_H;
  } else {
    player.isProne = false;
    player.isCrouching = false;
    player.state = player.isJumping ? 'JUMP' : 'STAND';
    player.hitboxHeight = standH;
  }
  player._forcedPosture = forcedByCeiling ? posture : 'NONE';
  syncColliderHeightFootAnchor(player);
  return posture;
}

/**
 * Deterministyczna maszyna ograniczen pozycji pod niskim stropem:
 * - automatycznie zniza postac przy wejsciu w szczeline / obrocie planetoidy
 * - blokuje wstawanie i skok gdy brak miejsca, podnoszac prone -> crouch gdy 48 <= headroom < 75
 * - plynnie zwalnia wymuszona pozycje po wyjsciu na otwarta przestrzen (>= 75 px)
 */
export function enforcePlayerPostureClearance(player, opts = null) {
  if (
    !player ||
    player.isDead ||
    player.isZombie ||
    player.isRolling ||
    (player.staggerTimer > 0) ||
    player.isAcidDying ||
    player._isCreatorPreview ||
    player._isLobbyPreview
  ) {
    return player?.isProne ? 'PRONE' : (player?.isCrouching ? 'CROUCH' : 'STAND');
  }

  const wantStand = !!(opts && opts.wantStand);
  const crouchHeld = !!(opts && opts.crouchInputHeld);
  const isGrounded = (player.onGround !== undefined)
    ? (Boolean(player.onGround) && !player.isJumping)
    : !player.isJumping;

  if (!isGrounded) {
    player._forcedPosture = 'NONE';
    player._ceilingHeadroom = DEFAULT_CEILING_PROBE_MAX;
    if (wantStand) {
      player.crouchToggled = false;
      player.enteredProneViaStickDown = false;
      return applyPostureToPlayer(player, 'STAND', false);
    }
    return player.isProne ? 'PRONE' : (player.isCrouching ? 'CROUCH' : 'STAND');
  }

  const headroom = measureCeilingClearance(
    player,
    opts ? opts.platforms : null,
    opts ? opts.customObstacles : null,
    opts && typeof opts.groundY === 'number' ? opts.groundY : 500,
    opts ? opts.arenaId : null
  );
  player._ceilingHeadroom = headroom;
  const maxAllowed = getMaxAllowedPosture(player, headroom);

  let desired = 'STAND';
  if (wantStand) {
    player.crouchToggled = false;
    player.enteredProneViaStickDown = false;
    desired = 'STAND';
  } else if (player.isProne) {
    if (player._forcedPosture === 'PRONE' && !crouchHeld) {
      desired = player.crouchToggled ? 'CROUCH' : 'STAND';
    } else {
      desired = 'PRONE';
    }
  } else if (player.isCrouching) {
    if (player._forcedPosture === 'CROUCH' && !crouchHeld && !player.crouchToggled) {
      desired = 'STAND';
    } else {
      desired = 'CROUCH';
    }
  } else {
    desired = 'STAND';
  }

  const desiredRank = postureToRank(desired);
  const maxRank = postureToRank(maxAllowed);
  const effRank = desiredRank < maxRank ? desiredRank : maxRank;
  const forced = effRank < desiredRank;
  const finalPosture = effRank === 0 ? 'PRONE' : (effRank === 1 ? 'CROUCH' : 'STAND');

  return applyPostureToPlayer(player, finalPosture, forced);
}

/**
 * Obsluguje jawne zadanie wstania (klawisz W / Ctrl up / przycisk STAND na mobile / skok).
 * W szczelinie 42 px utrzymuje PRONE, w przesmyku 63 px podnosi optymalnie do CROUCH,
 * a na otwartej przestrzeni (>= 75 px) podnosi do STAND.
 */
export function requestStandUpWithClearance(player, platforms = null, customObs = null, groundY = 500, arenaId = null) {
  return enforcePlayerPostureClearance(player, {
    wantStand: true,
    crouchInputHeld: false,
    platforms,
    customObstacles: customObs,
    groundY,
    arenaId
  });
}

// =========================================================================
// SLEDZENIE NORMALNEJ PODLOZA I WYGLADZANY KAT STOKU CZOLGANIA
// =========================================================================

/**
 * Wygladza player.crawlSlopeAngle w strone docelowego kata stoku (lub 0 w powietrzu / poza prone).
 */
export function stepCrawlSlopeAngle(p, targetAngle = null, dt = 1 / 60) {
  if (!p) return 0;
  let desired = 0;
  const canTilt = Boolean(p.onGround && p.isProne && !p.isDead && !p.isRolling && !p.isZombie);
  if (canTilt) {
    let raw = targetAngle;
    if (raw === null || raw === undefined) {
      const nx = Number.isFinite(p.groundNormalX) ? p.groundNormalX : 0;
      const ny = Number.isFinite(p.groundNormalY) && p.groundNormalY < 0 ? p.groundNormalY : -1;
      raw = Math.atan2(nx, -ny);
    }
    if (Number.isFinite(raw)) {
      desired = raw < -MAX_CRAWL_SLOPE_RAD ? -MAX_CRAWL_SLOPE_RAD : (raw > MAX_CRAWL_SLOPE_RAD ? MAX_CRAWL_SLOPE_RAD : raw);
    }
  }
  const cur = Number.isFinite(p.crawlSlopeAngle) ? p.crawlSlopeAngle : 0;
  const safeDt = (typeof dt === 'number' && Number.isFinite(dt) && dt > 0) ? Math.min(0.05, dt) : (1 / 60);
  const alpha = Math.min(1.0, CRAWL_SLOPE_LERP_RATE * safeDt);
  let next = cur + (desired - cur) * alpha;
  if (Math.abs(desired - next) < 0.001) next = desired;
  p.crawlSlopeAngle = Number.isFinite(next) ? next : 0;
  return p.crawlSlopeAngle;
}

/**
 * Zapisuje znormalizowana normalna stoku (nx, ny) z kolizji (ny < 0) oraz aktualizuje
 * groundSlope, groundSlopeAngle i wygladzony crawlSlopeAngle.
 */
export function setPlayerGroundNormal(p, nx, ny, dt = 1 / 60) {
  if (!p) return;
  let unx = 0;
  let uny = -1;
  if (Number.isFinite(nx) && Number.isFinite(ny) && ny < -1e-4) {
    const len = Math.sqrt(nx * nx + ny * ny);
    if (len > 1e-5) {
      unx = nx / len;
      uny = ny / len;
    }
  }
  p.groundNormalX = unx;
  p.groundNormalY = uny;

  const rawAngle = Math.atan2(unx, -uny);
  const worldSlope = Math.abs(uny) > 1e-4 ? -(unx / uny) : 0;
  const clampedSlope = Math.max(-1.45, Math.min(1.45, Number.isFinite(worldSlope) ? worldSlope : 0));
  p.groundSlope = Math.abs(clampedSlope) > 0.005 ? clampedSlope : 0;
  p.groundSlopeAngle = Math.abs(rawAngle) > 0.004 ? rawAngle : 0;

  stepCrawlSlopeAngle(p, rawAngle, dt);
}

/**
 * Wylicza normalna (nx, ny) ze wspolczynnika kierunkowego stoku swiata dy/dx (>0 opada w prawo).
 */
export function setPlayerGroundNormalFromSlope(p, worldSlope, dt = 1 / 60) {
  const s = Number.isFinite(worldSlope) ? Math.max(-1.45, Math.min(1.45, worldSlope)) : 0;
  const invLen = 1 / Math.sqrt(s * s + 1);
  setPlayerGroundNormal(p, s * invLen, -invLen, dt);
}

/**
 * Zeruje normalna podloza po oderwaniu od ziemi i plynnie cofa crawlSlopeAngle do 0.
 */
export function clearPlayerGroundNormal(p, dt = 1 / 60) {
  if (!p) return;
  p.groundNormalX = 0;
  p.groundNormalY = -1;
  p.groundSlope = 0;
  p.groundSlopeAngle = 0;
  stepCrawlSlopeAngle(p, 0, dt);
}

// =========================================================================
// TRANSFORMACJE PRZESTRZENI CZOLGANIA NA STOKU (RENDERER I WYLOT BRONI)
// =========================================================================

/**
 * Wypelnia przekazany obiekt parametrami obrotu czolgania wokol punktu styku z podlozem (centerX, floorY).
 * Zero alokacji w petli.
 */
export function getProneSlopeTransformPivot(p, out) {
  const angle = (
    p &&
    p.isProne &&
    !p.isDead &&
    !p.isRolling &&
    !p.isZombie &&
    Number.isFinite(p.crawlSlopeAngle)
  ) ? p.crawlSlopeAngle : 0;
  const active = Math.abs(angle) > 0.002;
  out.active = active;
  out.angle = active ? angle : 0;
  out.pivotX = p ? ((p.x || 0) + ((p.w || 24) * 0.5)) : 0;
  out.pivotY = p ? getPlayerFeetY(p) : 0;
  out.cos = active ? Math.cos(angle) : 1;
  out.sin = active ? Math.sin(angle) : 0;
  return out;
}

/**
 * Obraca punkt (x, y) wokol (px, py) o zadany (cos, sin) do obiektu out (zero alokacji).
 */
export function rotatePointAroundPivot(x, y, px, py, cos, sin, out) {
  const dx = x - px;
  const dy = y - py;
  out.x = px + dx * cos - dy * sin;
  out.y = py + dx * sin + dy * cos;
  return out;
}

/**
 * Uruchamia applyWeaponWallPullback w przestrzeni swiata, gdy postac lezy na nachylonym stoku,
 * a nastepnie mapuje skorygowany chwyt broni z powrotem do ukladu lokalnego stoku.
 */
export function applySlopeAwareWeaponPullback(
  p,
  slopePivot,
  rightShoulderX,
  rightShoulderY,
  finalPivotX,
  finalPivotY,
  proneAimAngle,
  charFacing,
  barrelLen,
  barrelOffsetY,
  pullbackFn,
  outScratch
) {
  if (!slopePivot || !slopePivot.active) {
    pullbackFn(p, rightShoulderX, rightShoulderY, finalPivotX, finalPivotY, proneAimAngle, charFacing, barrelLen, barrelOffsetY, outScratch);
    return;
  }
  const px = slopePivot.pivotX;
  const py = slopePivot.pivotY;
  const c = slopePivot.cos;
  const s = slopePivot.sin;
  const ang = slopePivot.angle;

  rotatePointAroundPivot(rightShoulderX, rightShoulderY, px, py, c, s, _slopeShScratch);
  rotatePointAroundPivot(finalPivotX, finalPivotY, px, py, c, s, _slopePivScratch);
  const worldLocalAngle = proneAimAngle + ang * charFacing;

  pullbackFn(
    p,
    _slopeShScratch.x,
    _slopeShScratch.y,
    _slopePivScratch.x,
    _slopePivScratch.y,
    worldLocalAngle,
    charFacing,
    barrelLen,
    barrelOffsetY,
    outScratch
  );

  rotatePointAroundPivot(outScratch.pivotX, outScratch.pivotY, px, py, c, -s, _slopePtScratch);
  outScratch.pivotX = _slopePtScratch.x;
  outScratch.pivotY = _slopePtScratch.y;
  outScratch.angle = outScratch.angle - ang * charFacing;
}

const _muzzleSlopeScratch = { active: false, angle: 0, pivotX: 0, pivotY: 0, cos: 1, sin: 0 };

/**
 * Transformuje wspolrzedne wylotu lufy i kat strzalu z ukladu lokalnego stoku czolgania
 * do ukladu swiata (w miejscu, zero alokacji), zachowujac 100% spojnosc z renderowaniem.
 */
export function projectMuzzleToWorldOnSlope(shooter, muzzleOut) {
  if (!shooter || !muzzleOut) return muzzleOut;
  getProneSlopeTransformPivot(shooter, _muzzleSlopeScratch);
  if (!_muzzleSlopeScratch.active) return muzzleOut;
  const px = _muzzleSlopeScratch.pivotX;
  const py = _muzzleSlopeScratch.pivotY;
  const c = _muzzleSlopeScratch.cos;
  const s = _muzzleSlopeScratch.sin;
  const ang = _muzzleSlopeScratch.angle;

  rotatePointAroundPivot(muzzleOut.muzzleX, muzzleOut.muzzleY, px, py, c, s, _slopePtScratch);
  muzzleOut.muzzleX = _slopePtScratch.x;
  muzzleOut.muzzleY = _slopePtScratch.y;

  rotatePointAroundPivot(muzzleOut.nominalMuzzleX, muzzleOut.nominalMuzzleY, px, py, c, s, _slopePtScratch);
  muzzleOut.nominalMuzzleX = _slopePtScratch.x;
  muzzleOut.nominalMuzzleY = _slopePtScratch.y;

  rotatePointAroundPivot(muzzleOut.shoulderX, muzzleOut.shoulderY, px, py, c, s, _slopePtScratch);
  muzzleOut.shoulderX = _slopePtScratch.x;
  muzzleOut.shoulderY = _slopePtScratch.y;

  rotatePointAroundPivot(muzzleOut.gunPivotX, muzzleOut.gunPivotY, px, py, c, s, _slopePtScratch);
  muzzleOut.gunPivotX = _slopePtScratch.x;
  muzzleOut.gunPivotY = _slopePtScratch.y;

  muzzleOut.barrelAngle += ang;
  muzzleOut.nominalBarrelAngle += ang;
  return muzzleOut;
}
