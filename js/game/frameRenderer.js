// =============================================================================
// JS/GAME/FRAMERENDERER.JS
// Wydzielony potok renderowania klatki z js/main.js (bez nowych alokacji w pętli).
// =============================================================================

import {
  canvas, ctx, W, H, GROUND_Y, camera,
  applyCameraTransform,
  drawGround, drawParticles, drawDistanceMarkers, drawHUD,
  isTouchDevice,
  drawJetpackParticles,
  drawBloodDecals, drawGore, drawSeveredHeads
} from '../world.js';
import {
  player, drawPlayer, drawPlayerMarker, drawGrenadeTrajectory
} from '../player.js';
import { drawPlayerNameplate } from '../player/renderer/nameplate.js';
import { drawKillEffects } from '../player/renderer/killEffects.js';
import { drawProjectiles } from '../projectiles.js';
import {
  renderArenaBackground, renderArenaForeground,
  DEBUG_COLLIDERS, drawDebugColliders, isDebugCollidersEnabled,
  drawArenaOverscrollMaskAndFrame
} from '../renderer.js';
import {
  drawObstacles, activeArenaId, getObstacleDef,
  drawSingleObstacleByType, arenaScore, calculateObstaclePlacement
} from '../obstacles.js';
import { bot, getActiveBots } from '../bot.js';
import {
  drawBullets, drawBarrelSmoke, getMuzzlePosition,
  drawSniperLaserSight, drawBurningEffects
} from '../weapons.js';
import { computeCrosshairAimHit } from '../weapons/muzzleOcclusion.js';
import {
  remotePlayer, wsState, isChatActive, getActiveRemotePlayers
} from '../network.js';
import { leftStick, rightStick, btnCluster } from '../mobileControls.js';
import { isDeathmatchFFA } from '../deathmatch/index.js';
import { drawCtfWorld, drawCtfHUD } from '../ctf/renderer.js';
import { drawArena4TopEdgeArrows } from '../arenas/arena4/topEdgeHud.js';
import { drawKillstreakWorld, drawKillstreakHUD } from '../killstreaks/index.js';
import { drawPickupsWorld, drawPickupPrompt } from '../pickup/index.js';
import { drawLighting, drawShockwaves, drawCinematicVignette } from '../lighting/index.js';
import { drawZombieSystem, drawZombieHUD, getActiveZombies, isZombieModeActive } from '../zombie/index.js';
import { drawBarrels, drawBarrelTunnelWarnings } from '../hazards/index.js';
import { drawMenuShowcase } from '../menuShowcase.js';
import { drawCallouts } from '../callouts/index.js';
import { editorState } from '../dev/obstacleEditor.js';
import { weaponEditorState } from '../dev/weaponEditor.js';
import { beginSection, endSection, drawMobilePerfHUD } from '../dev/mobilePerfMonitor.js';
import { mouseState } from '../input/index.js';
import { isOrbitalControlActive } from '../killstreaks/arenaSpecialBridge.js';
import { isTurretExitLatchBlockingInput } from '../input/orbitalControlAdapter.js';
import {
  getCrosshairSettings,
  updateCrosshairDynamicSpread,
  renderCrosshairGraphic
} from './crosshair.js';

const _crosshairAimHit = { blocked: false, x: 0, y: 0, dist: 0, nx: 0, ny: 0, dangerClose: false, originX: 0, originY: 0 };
const _crosshairAimOpts = { clearanceRadius: 0, rpgSelfBlastRadius: 0, groundY: 1200 };
const _crosshairPosOut = { x: 0, y: 0, dangerClose: false };
const _nameplateOptsScratch = { localPlayer: null, camera: null, isMobile: false, isFFA: false };
const _drawActorsScratch = [];
const _drawBurnScratch = [];
const _drawKsCombatantsScratch = [];
let _cachedDevMenuEl = null;

/**
 * Wyznacza pozycje ekranowa/swiata celownika:
 * - PC (myszka): ZAWSZE dokladne wspolrzedne kursora bez raycastu i bez clampingu o sciany!
 * - Mobile (dotyk): dotychczasowy wskaznik kierunku/trajektorii (computeCrosshairAimHit).
 */
export function resolveCrosshairPosition(isTouch, targetPlayer, opts, aimHitOut, computeAimHitFn, outPos) {
  const out = outPos || _crosshairPosOut;
  if (!isTouch) {
    out.x = targetPlayer ? targetPlayer.aimX : 0;
    out.y = targetPlayer ? targetPlayer.aimY : 0;
    out.dangerClose = false;
    return out;
  }
  computeAimHitFn(targetPlayer, targetPlayer.aimX, targetPlayer.aimY, opts, aimHitOut);
  out.x = aimHitOut.x;
  out.y = aimHitOut.y;
  out.dangerClose = !!aimHitOut.dangerClose;
  return out;
}

function drawCrosshair(targetCtx, x, y, customCol) {
  if (typeof x !== 'number' || isNaN(x)) return;

  const isEditorActive = !!(weaponEditorState?.isOpen);

  if (!isEditorActive) {
    // Ukryj celownik podczas obslugi dziala ARENA_4 lub blokady powrotnej po wyjsciu z dziala
    if (player.orbitalControlActive || isOrbitalControlActive(player) || isTurretExitLatchBlockingInput()) return;
    // Ukryj celownik podczas rzutu granatem lub gdy broń jest schowana
    if (player.throwAnim && player.throwAnim.active) return;
    if (player.isHolstered || !player.currentWeapon || (typeof player.holsterWeight === 'number' && player.holsterWeight >= 0.5)) return;

    // Ukryj celownik w walce w zwarciu (broń biała)
    const isMeleeWeapon = !!(player.currentWeapon?.isMelee || player.currentWeapon?.id === 'MACHETE' || player.currentWeapon?.id === 'KNIFE' || player.currentWeapon?.id === 'AXE' || player.meleeState);
    if (isMeleeWeapon) return;

    // Na urządzeniach dotykowych ukryj celownik każdej broni, gdy prawy drążek jest nieużywany lub w trybie granatu
    if (isTouchDevice) {
      const isAimingWithStick = rightStick && rightStick.active && (typeof rightStick.power === 'number' ? rightStick.power > 0.05 : true) && rightStick.armedMode !== 'GRENADE';
      if (!isAimingWithStick) return;
    }
  }

  const settings = getCrosshairSettings();
  const spreadPx = settings.dynamicSpread
    ? updateCrosshairDynamicSpread(player, player.currentWeapon, 1)
    : 0;
  renderCrosshairGraphic(targetCtx, x, y, settings, spreadPx, 0, customCol || null);
}

export function createFrameRenderer({ GAME_STATE, mpModal }) {
  return function draw() {
    // Podczas pobytu w menu przed rozpoczęciem gry renderujemy widowiskową walkę botów w tle
    const isSettingsInLiveMatch = ((GAME_STATE.current === 'SETTINGS' || GAME_STATE.current === 'ARMORY') && (GAME_STATE.previous === 'PAUSED' || GAME_STATE.previous === 'PLAYING'));
    const isGameLive = (GAME_STATE.current === 'PLAYING' || GAME_STATE.current === 'PAUSED' || isSettingsInLiveMatch);

    if (GAME_STATE.current === 'MENU' || (GAME_STATE.current === 'SETTINGS' && !isSettingsInLiveMatch)) {
      drawMenuShowcase(ctx, camera);
      return;
    }

    if (ctx) {
      ctx.fillStyle = '#000000';
      ctx.fillRect(0, 0, W, H);
    }
    if (!isGameLive) return;

    beginSection('bg');
    renderArenaBackground(ctx, camera);
    endSection('bg');

    applyCameraTransform(ctx, camera, W, H);

    const worldLeft = camera.x;
    const worldRight = camera.x + (camera.viewWidth || (W / camera.zoom));
    const worldWidth = worldRight - worldLeft;

    const isArena5Active = (activeArenaId === 'ARENA_5' || activeArenaId === 'arena-5' || activeArenaId === 'PREFAB_TOWER');
    const isArena4Active = (activeArenaId === 'ARENA_4' || activeArenaId === 'arena-4' || activeArenaId === 'ARENA_4_ORBITAL_BELT' || activeArenaId === 'ARENA_4_CANYON_DAM');
    const isArena2Active = (activeArenaId === 'ARENA_2' || activeArenaId === 'ARENA_2_PANDORA' || activeArenaId === 'arena-2' || activeArenaId === 'ARENA_2_SECTOR_X');
    const isArena3Active = (activeArenaId === 'ARENA_3' || activeArenaId === 'ARENA_FOUNDRY' || activeArenaId === 'arena-3');
    const isArena1Active = (activeArenaId === 'ARENA_1' || activeArenaId === 'arena-1' || activeArenaId === 'HALLELUJAH_MOUNTAINS');
    const effectiveDrawGroundY = isArena5Active
      ? ((typeof window !== 'undefined' && typeof window.arena5State?.currentFloorY === 'number') ? window.arena5State.currentFloorY : 1200)
      : (isArena1Active ? 3960 : (isArena4Active ? 4320 : (isArena2Active ? 1600 : (isArena3Active ? 1200 : GROUND_Y))));

    beginSection('fx_obstacles');
    if (!isArena1Active && !isArena2Active && !isArena3Active && !isArena4Active && !isArena5Active) {
      drawGround(ctx, worldLeft, worldWidth);
    }
    drawDistanceMarkers(ctx, worldLeft, worldRight);
    drawObstacles(ctx, GROUND_Y);
    endSection('fx_obstacles');

    beginSection('fx_particles');
    drawParticles(ctx);
    endSection('fx_particles');

    beginSection('fx_decals');
    drawBloodDecals(ctx);
    endSection('fx_decals');

    if (editorState.active) {
      if (editorState.snapToGrid) {
        ctx.save();
        const step = editorState.gridSize;
        const startX = Math.floor(worldLeft / step) * step;
        const endX = Math.ceil(worldRight / step) * step;
        const startY = Math.floor((camera.y - H / camera.zoom - GROUND_Y) / step) * step + GROUND_Y;
        const endY = Math.ceil((camera.y + H / camera.zoom - GROUND_Y) / step) * step + GROUND_Y;

        // Punkty siatki wyrównane do linii bazowej gruntu (GROUND_Y)
        ctx.fillStyle = 'rgba(0, 229, 255, 0.15)';
        for (let gx = startX; gx <= endX; gx += step) {
          for (let gy = startY; gy <= endY; gy += step) {
            if (gy === GROUND_Y) {
              ctx.fillStyle = 'rgba(16, 185, 129, 0.50)';
              ctx.fillRect(gx - 1.5, gy - 1.5, 3, 3);
              ctx.fillStyle = 'rgba(0, 229, 255, 0.15)';
            } else {
              ctx.fillRect(gx - 1, gy - 1, 2, 2);
            }
          }
        }
        ctx.restore();
      }

      if (editorState.selectedType) {
        const def = getObstacleDef(editorState.selectedType);
        if (def) {
          const worldX = camera.x + mouseState.screenX / camera.zoom;
          const worldY = camera.y + mouseState.screenY / camera.zoom;
          const placement = calculateObstaclePlacement(def, worldX, worldY, {
            snapToGrid: editorState.snapToGrid,
            gridSize: editorState.gridSize,
            groundY: GROUND_Y,
            surfaceSnapActive: editorState.surfaceSnap,
            snapThreshold: editorState.snapThreshold
          });

          const px = placement.x;
          const py = placement.y;
          const w = placement.w;
          const h = placement.h;
          const isSnapped = placement.isSnappedToSurface;

          ctx.save();
          ctx.globalAlpha = 0.65;
          drawSingleObstacleByType(ctx, def.type, px, py, w, h, GROUND_Y);

          ctx.strokeStyle = isSnapped ? '#10b981' : '#00e5ff';
          ctx.lineWidth = isSnapped ? 2.2 : 1.8;
          ctx.setLineDash([4, 4]);
          ctx.strokeRect(px - 2, py - 2, w + 4, h + 4);
          ctx.setLineDash([]);

          // Efekt podglądu przylegania do podłoża / platformy (Bottom Anchor Contact)
          if (isSnapped) {
            ctx.strokeStyle = '#34d399';
            ctx.lineWidth = 3;
            ctx.beginPath();
            ctx.moveTo(px - 3, py + h);
            ctx.lineTo(px + w + 3, py + h);
            ctx.stroke();
          }

          ctx.font = 'bold 10px monospace';
          ctx.fillStyle = isSnapped ? '#34d399' : '#00e5ff';
          ctx.textAlign = 'center';
          const magnetBadge = isSnapped ? ` [SNAP: ${placement.surfaceName || 'POWIERZCHNIA'}]` : '';
          ctx.fillText(`${def.name} (${w}x${h})${magnetBadge}`, px + w / 2, py - 6);
          ctx.restore();
        }
      }
    }

    beginSection('fx_bullets');
    drawBullets(ctx);
    endSection('fx_bullets');

    beginSection('fx_projectiles');
    drawProjectiles(ctx);
    endSection('fx_projectiles');

    beginSection('fx_jetpack');
    const activeBots = (typeof getActiveBots === 'function') ? getActiveBots() : (bot.active ? [bot] : []);
    const activeRemotePlayers = (typeof getActiveRemotePlayers === 'function') ? getActiveRemotePlayers() : (remotePlayer?.active ? [remotePlayer] : []);
    _drawActorsScratch.length = 0;
    _drawActorsScratch.push(player);
    for (let i = 0; i < activeBots.length; i++) _drawActorsScratch.push(activeBots[i]);
    for (let i = 0; i < activeRemotePlayers.length; i++) _drawActorsScratch.push(activeRemotePlayers[i]);
    drawSeveredHeads(ctx, _drawActorsScratch);
    drawJetpackParticles(ctx);
    endSection('fx_jetpack');

    beginSection('players');
    // Celownik laserowy snajperki Barrett .50 w stylu Soldat
    const isInTurretOrLatched = !!(player.orbitalControlActive || isOrbitalControlActive(player) || isTurretExitLatchBlockingInput());
    const isAimingWithStick = !isInTurretOrLatched && rightStick && rightStick.active && (typeof rightStick.power === 'number' ? rightStick.power > 0.05 : true) && rightStick.armedMode !== 'GRENADE';
    const isThrowingGrenade = !!(player.throwAnim && player.throwAnim.active);
    const isWeaponHolstered = !!(player.isHolstered || !player.currentWeapon || (typeof player.holsterWeight === 'number' && player.holsterWeight >= 0.5));

    const shouldDrawPlayerSniperLaser = !isInTurretOrLatched && !isThrowingGrenade && !isWeaponHolstered && (!isTouchDevice || isAimingWithStick);

    if (shouldDrawPlayerSniperLaser) {
      drawSniperLaserSight(ctx, player);
    }
    // Celowniki snajperskie botow i zdalnego gracza niewidoczne dla lokalnego gracza

    // Trajektoria balistyczna rzutu bronią miotaną (granatem) - białe kropki Soldat
    const isStickGrenadeAim = !isInTurretOrLatched && !!(rightStick && rightStick.active && rightStick.armedMode === 'GRENADE' && (typeof rightStick.power === 'number' ? rightStick.power > 0.03 : true));
    const isAnimGrenadeAim = !isInTurretOrLatched && !!(player.throwAnim && player.throwAnim.active && player.throwAnim.aiming);

    if (!player.isDead && !isInTurretOrLatched && (isStickGrenadeAim || isAnimGrenadeAim)) {
      const throwPower = isAnimGrenadeAim
        ? (player.throwAnim.power || 1.0)
        : Math.min(1.8, Math.max(0.6, (rightStick.power || 0.5) * 1.3));
      drawGrenadeTrajectory(ctx, player, player.aimX, player.aimY, throwPower, GROUND_Y);
    }

    drawPlayer(ctx, GROUND_Y, player);
    drawPlayerMarker(ctx, player);

    const isFfaMatch = (typeof isDeathmatchFFA === 'function' && isDeathmatchFFA()) || (wsState?.connected && wsState.mode === 'FFA');
    _nameplateOptsScratch.localPlayer = player;
    _nameplateOptsScratch.camera = camera;
    _nameplateOptsScratch.isMobile = isTouchDevice;
    _nameplateOptsScratch.isFFA = isFfaMatch;

    for (let i = 0; i < activeRemotePlayers.length; i++) {
      const rp = activeRemotePlayers[i];
      drawPlayer(ctx, GROUND_Y, rp);
      drawPlayerNameplate(ctx, rp, _nameplateOptsScratch);
    }

    for (let i = 0; i < activeBots.length; i++) {
      const b = activeBots[i];
      drawPlayer(ctx, GROUND_Y, b);
      drawPlayerNameplate(ctx, b, _nameplateOptsScratch);
    }
    endSection('players');

    beginSection('fx_gore');
    // Renderowanie efektów gore (krew w locie, odcięte głowy, urwane kończyny, upuszczona broń)
    drawGore(ctx);
    drawKillEffects(ctx, camera);
    endSection('fx_gore');

    beginSection('fx_pickups');
    drawPickupsWorld(ctx, camera);
    drawCtfWorld(ctx, camera);
    endSection('fx_pickups');

    if (isZombieModeActive()) {
      beginSection('fx_zombies'); drawZombieSystem(ctx, camera); endSection('fx_zombies');
    }

    beginSection('fx_misc');

    _drawBurnScratch.length = 0;
    _drawBurnScratch.push(player);
    for (let i = 0; i < activeBots.length; i++) _drawBurnScratch.push(activeBots[i]);
    for (let i = 0; i < activeRemotePlayers.length; i++) _drawBurnScratch.push(activeRemotePlayers[i]);
    if (typeof getActiveZombies === 'function') {
      const az = getActiveZombies();
      for (let i = 0; i < az.length; i++) _drawBurnScratch.push(az[i]);
    }
    drawBurningEffects(ctx, _drawBurnScratch, null);
    drawBarrelSmoke(ctx);

    if (!_cachedDevMenuEl) _cachedDevMenuEl = document.getElementById('dev-menu');
    const modalEl = mpModal || document.getElementById('mp-modal');
    const isDevOpenForCrosshair = _cachedDevMenuEl && !_cachedDevMenuEl.classList.contains('dev-menu-hidden');
    const isMpOpenForCrosshair = modalEl && !modalEl.classList.contains('mp-modal-hidden');
    const isEditorActive = !!(weaponEditorState?.isOpen);
    const isEditorFreezeActive = !!(weaponEditorState?.isOpen && weaponEditorState?.freezeAim);

    let shouldDrawCrosshair = !player.isDead && !isDevOpenForCrosshair && !isMpOpenForCrosshair && !isChatActive && GAME_STATE.current === 'PLAYING';
    const isMeleeCombat = !!(player.currentWeapon?.isMelee || player.currentWeapon?.id === 'MACHETE' || player.currentWeapon?.id === 'KNIFE' || player.currentWeapon?.id === 'AXE' || player.meleeState);
    if (isInTurretOrLatched || isThrowingGrenade || isWeaponHolstered || isMeleeCombat || (rightStick && rightStick.armedMode === 'GRENADE')) shouldDrawCrosshair = false;
    if (isTouchDevice && !isAimingWithStick) shouldDrawCrosshair = false;

    // Wymuś widoczność celownika w trybie edytora broni i zamrożonego celowania
    if (!player.isDead && isEditorActive) {
      if (isEditorFreezeActive) {
        // W zamrożonym celowaniu rysuj celownik w pozie celowania (AIM)
        shouldDrawCrosshair = (weaponEditorState.previewPose === 'AIM');
      } else {
        shouldDrawCrosshair = true;
      }
    }

    if (shouldDrawCrosshair) {
      if (isEditorFreezeActive && weaponEditorState?.previewPose === 'AIM') {
        const muzzle = getMuzzlePosition(player, player.currentWeapon);
        const chX = muzzle.muzzleX + Math.cos(muzzle.barrelAngle) * 300;
        const chY = muzzle.muzzleY + Math.sin(muzzle.barrelAngle) * 300;
        drawCrosshair(ctx, chX, chY);
      } else {
        const isRpg = !!(player.currentWeapon && player.currentWeapon.id === 'RPG7');
        _crosshairAimOpts.clearanceRadius = isRpg ? 7.5 : 0;
        _crosshairAimOpts.rpgSelfBlastRadius = isRpg ? 145 : 0;
        _crosshairAimOpts.groundY = effectiveDrawGroundY;
        resolveCrosshairPosition(isTouchDevice, player, _crosshairAimOpts, _crosshairAimHit, computeCrosshairAimHit, _crosshairPosOut);
        drawCrosshair(ctx, _crosshairPosOut.x, _crosshairPosOut.y, _crosshairPosOut.dangerClose ? '#f97316' : null);
      }
    }
    // Beczki i kaluze renderujemy PRZED przednim planem (fg), aby tunele je naturalnie zaslanialy
    drawBarrels(ctx, camera);
    endSection('fx_misc');

    // Renderowanie elementów areny na pierwszym planie (np. łańcuchy, ołtarz, stemple, ściany tuneli)
    beginSection('fg');
    renderArenaForeground(ctx, camera);
    endSection('fg');

    beginSection('fx_hazards');
    drawBarrelTunnelWarnings(ctx, camera);
    endSection('fx_hazards');

    beginSection('fx_lighting');
    const isDebugCol = (typeof isDebugCollidersEnabled === 'function') ? isDebugCollidersEnabled() : DEBUG_COLLIDERS;
    if (isDebugCol && typeof drawDebugColliders === 'function') {
      drawDebugColliders(ctx, effectiveDrawGroundY, player, { activeBots, remotePlayer });
    }

    drawShockwaves(ctx, camera);
    drawLighting(ctx, camera, activeArenaId);
    drawArenaOverscrollMaskAndFrame(ctx, camera, activeArenaId);
    endSection('fx_lighting');

    ctx.restore();

    beginSection('fx_vignette');
    drawCinematicVignette(ctx);
    if (isZombieModeActive()) drawZombieHUD(ctx);

    if (isDebugCol && (typeof window !== 'undefined' && !!window.DEBUG_MODE)) {
      ctx.save();
      ctx.font = 'bold 11px monospace';
      ctx.strokeStyle = '#000000';
      ctx.lineWidth = 2.5;
      ctx.fillStyle = '#ffffff';
      const dbgTxt = 'LINIE KOLIZJI: WŁ (PRZERYWANA BIAŁA LINIA) [F1 / ~ / DEV]';
      ctx.strokeText(dbgTxt, 16, 24);
      ctx.fillText(dbgTxt, 16, 24);
      ctx.restore();
    }
    endSection('fx_vignette');

    beginSection('hud');
    const isMatchRunning = (GAME_STATE.current === 'PLAYING' || GAME_STATE.current === 'PAUSED' || (GAME_STATE.current === 'SETTINGS' && GAME_STATE.previous !== 'MENU'));
    if (isMatchRunning) {
      drawHUD(ctx, player, leftStick, btnCluster, rightStick, null, false, { activeArenaId, arenaScore, bot, remotePlayer });
      const currentActiveBots = (typeof getActiveBots === 'function') ? getActiveBots() : (bot.active ? [bot] : []);
      const activeRemotes = (typeof getActiveRemotePlayers === 'function') ? getActiveRemotePlayers() : (remotePlayer.active ? [remotePlayer] : []);
      _drawKsCombatantsScratch.length = 0;
      _drawKsCombatantsScratch.push(player);
      for (let i = 0; i < currentActiveBots.length; i++) _drawKsCombatantsScratch.push(currentActiveBots[i]);
      for (let i = 0; i < activeRemotes.length; i++) _drawKsCombatantsScratch.push(activeRemotes[i]);
      if (typeof getActiveZombies === 'function') {
        const az = getActiveZombies();
        for (let i = 0; i < az.length; i++) _drawKsCombatantsScratch.push(az[i]);
      }
      drawKillstreakWorld(ctx, camera, _drawKsCombatantsScratch, player);
      drawKillstreakHUD(ctx, canvas, player);
      drawCtfHUD(ctx, W, H, isTouchDevice, player, camera);
      if (isArena4Active) {
        drawArena4TopEdgeArrows(ctx, W, H, camera.x, camera.y, camera.zoom, _drawKsCombatantsScratch, player, isTouchDevice);
      }
      drawCallouts(ctx, camera, canvas);
      drawPickupPrompt(ctx, camera, isTouchDevice);
    }

    if (editorState.active) {
      ctx.save();
      const bannerW = 500;
      const bannerH = 26;
      const bannerX = (W - bannerW) / 2;
      const bannerY = H - 38;

      ctx.fillStyle = 'rgba(15, 23, 42, 0.90)';
      ctx.strokeStyle = 'rgba(0, 229, 255, 0.45)';
      ctx.lineWidth = 1.2;
      if (ctx.roundRect) ctx.roundRect(bannerX, bannerY, bannerW, bannerH, 6);
      else ctx.rect(bannerX, bannerY, bannerW, bannerH);
      ctx.fill();
      ctx.stroke();

      ctx.font = 'bold 10px monospace';
      ctx.textAlign = 'center';
      ctx.strokeStyle = '#050810';
      ctx.lineWidth = 2.5;
      ctx.fillStyle = '#00e5ff';
      const currentToolLabel = editorState.selectedType ? `[NARZĘDZIE: ${getObstacleDef(editorState.selectedType)?.name || editorState.selectedType}]` : '[WYBIERZ PRZESZKODĘ Z MENU DEV]';
      const edTxt = `EDYTOR: ${currentToolLabel} | LPM: Postaw | PPM: Usuń/Anuluj | Ctrl+Z: Cofnij`;
      ctx.strokeText(edTxt, W / 2, bannerY + 17);
      ctx.fillText(edTxt, W / 2, bannerY + 17);
      ctx.restore();
    }
    endSection('hud');

    drawMobilePerfHUD(ctx);
  };
}
