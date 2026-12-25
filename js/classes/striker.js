// =========================================================================
// KLASA ŚREDNIA: STRIKER – Szturmowiec / Strzelec (Rocket Boots)
// Specjalność: Buty odrzutowe (Rocket Boots), super doskoki w powietrzu
//              (50% paliwa), dopalacz naziemny z podwójnego wychylenia,
//              precyzyjne i atomowe strzały z dopalacza w bucie.
// =========================================================================
import { CONFIG } from '../config.js';
import { triggerScreenShake, spawnJetpackSparks } from '../world.js';
import { getJetpackFlamePalette } from '../player/jetpack.js';
import { playSound } from '../audio/index.js';
import {
  hasJetpackEquipped,
  ensureRaptorFlightState,
  resetRaptorFlightRuntime,
  updateRaptorFlightTimers,
  drawJetpackJukeAfterimages
} from './aero.js';

export const VALID_GENDERS = Object.freeze(['male', 'female']);

export const GENDER_LABELS = Object.freeze({
  male: 'MĘŻCZYZNA',
  female: 'KOBIETA'
});

export function normalizeGender(raw) {
  return String(raw || '').trim().toLowerCase() === 'female' ? 'female' : 'male';
}

export function hasRocketBootsEquipped(player) {
  if (!player || player.isZombie) return false;
  if (player.equipment && typeof player.equipment === 'object' && typeof player.equipment.rocketBoots === 'boolean') {
    return player.equipment.rocketBoots === true;
  }
  return player.hasRocketBoots === true;
}

export function getStrikerFlameColor(player) {
  if (player?.customVisuals?.jetpackColor) return player.customVisuals.jetpackColor;
  return (player?.team === 'ORANGE') ? '#f97316' : '#00e5ff';
}

export const STRIKER_BASELINE_BODY = Object.freeze({
  w: 26,
  h: 72,
  thighLen: 25.2,
  shinLen: 24.2,
  upperArmLen: 15.0,
  forearmLen: 13.5
});

export const STRIKER_BASELINE_STATS = Object.freeze({
  hp: 100,
  maxHp: 100,
  walkMax: 2.1,
  jogMax: 4.0,
  sprintMax: 6.6,
  accel: 0.22,
  decel: 0.85,
  jumpForce: 9.8,
  chargeSpeed: 0.045,
  hitReach: 60,
  whiffReach: 90,
  jetMax: CONFIG.JETPACK_MAX_FUEL,
  spartanKnockback: 12.0,
  spartanStagger: 18,
  spartanDamage: 14,
  knockback: 1.10,
  knockbackMultiplier: 1.10,
  kickCooldown: 0.45
});

export const StrikerClass = {
  id: 'STRIKER',
  name: 'Operator',
  tier: 'UNIFIED',
  role: 'Operator Taktyczny',

  // 1. ANATOMIA SZKIELETU IK – Ujednolicona postura bazowa ze Strikera
  body: { ...STRIKER_BASELINE_BODY },

  // 2. Statystyki fizyczne i ruchowe – Ujednolicona baza ze Strikera (dla obu plci i botow)
  stats: { ...STRIKER_BASELINE_STATS },

  // 3. Kolorystyka i dane wizualne renderera – Grafit / Urban Slate PMC
  visuals: {
    sculptedMuscles: true,     // Aktywuje rzeźbioną muskulaturę (bicepsy, tricepsy, barki, łydki)
    muscleMult: 1.08,          // +8% do zdefiniowanej masy mięśniowej (atletyczny operator sił specjalnych)
    sleeveLengthMult: 0.90,    // Dopasowany rękaw bojowy eksponujący zarys rzeźbionego bicepsa
    hasRocketBoots: false,     // Odseparowane za flaga ekwipunku (rocketBoots: false domyslnie)
    jerseyFront0: '#18181b',
    jerseyFront1: '#334155',
    jerseyFront2: '#475569',
    jerseyFront3: '#1e293b',
    jerseyBack0: '#0f172a',
    jerseyBack1: '#1e293b',
    jerseyBack2: '#09090b',
    jerseyStripe: '#475569',
    armColorFront: '#334155',
    armColorBack: '#1e293b',
    skinLight: '#fed7aa',
    skinMid: '#f5b078',
    skinDark: '#b45309',
    skinBack: '#de935e',
    shortsColor0: '#1e293b',
    shortsColor1: '#334155',
    shortsColor2: '#0f172a',
    legThighFront: '#334155',
    legShinFront: '#475569',
    legThighBack: '#1e293b',
    legShinBack: '#0f172a',
    bootColor: '#18181b',
    bootBack: '#09090b',
    bootAccent: '#64748b',
    crestColor: '#94a3b8',
    seamColor: '#0f172a',
    crosshairColor: '#ef4444',
    number: '10'
  },

  // 4. Cykl życia (Lifecycle Hooks)
  onInit(player) {
    if (!player) return;
    player.gender = normalizeGender(player.gender);
    const prevEquip = (player.equipment && typeof player.equipment === 'object') ? player.equipment : null;
    const jetpackFlag = prevEquip && typeof prevEquip.jetpack === 'boolean'
      ? prevEquip.jetpack
      : (player.hasJetpack !== false);
    const rocketBootsFlag = prevEquip && typeof prevEquip.rocketBoots === 'boolean'
      ? prevEquip.rocketBoots
      : (player.hasRocketBoots === true);
    player.equipment = {
      ...(prevEquip || {}),
      jetpack: jetpackFlag,
      rocketBoots: rocketBootsFlag
    };
    player.hasRocketBoots = rocketBootsFlag;
    player.jetFuel = this.stats.jetMax;
    player.jetMax = this.stats.jetMax;
    initRocketBootsState(player);
    if (hasJetpackEquipped(player)) {
      ensureRaptorFlightState(player);
      resetRaptorFlightRuntime(player);
    }
  },

  onDestroy(player) {
    if (player?.rocketBoots) {
      player.rocketBoots.dashing = false;
    }
    resetRaptorFlightRuntime(player);
  },

  // Wywoływane co klatkę – pasywki i cooldowny
  onUpdate(player, ball, keys) {
    if (hasJetpackEquipped(player)) {
      updateRaptorFlightTimers(player);
      if (player.isJumping && typeof player.airVx === 'number' && !(player.raptorFlight?.jukeTimer > 0)) {
        if (player.intendedVx !== undefined && Math.abs(player.intendedVx) > 0.05) {
          if (Math.sign(player.airVx) === Math.sign(player.intendedVx) && Math.abs(player.airVx) >= Math.abs(player.intendedVx)) {
            // Zachowaj wyzszy ped wyskoku ze sprintu
          } else {
            player.airVx += (player.intendedVx - player.airVx) * 0.08;
          }
        }
      }
    }
    if (hasRocketBootsEquipped(player)) {
      updateRocketBootsPhysics(player);
    } else if (player?.rocketBoots?.dashing) {
      player.rocketBoots.dashing = false;
      player.rocketBoots.dashType = 'NONE';
      player.rocketBoots.dashInputSource = 'NONE';
      player.rocketBoots.dashTimer = 0;
    }
  },

  onPrePhysics(player, keys) {},
  onPostPhysics(player) {},
  onJump(player, spawnGrass) {},
  onDrawUnder(ctx, player) {
    drawJetpackJukeAfterimages(ctx, player);
  },
  onDrawOverlay(ctx, player) {}
};

// =========================================================================
// SYSTEM BUTÓW ODRZUTOWYCH (ROCKET BOOTS) DLA KLASY STRIKER
// =========================================================================

export function initRocketBootsState(p) {
  if (!p) return;
  p.rocketBoots = {
    dashing: false,
    dashTimer: 0,
    dashMaxTimer: 18,
    dashDir: 0,
    dashDirX: 0,
    dashDirY: 0,
    dashType: 'NONE', // 'GROUND' | 'AIR'
    dashSpeed: 0,
    dashInputSource: 'NONE', // 'KEYBOARD' | 'STICK'

    // Ziemia – podwójne naciśnięcie klawisza (okno do 300 ms)
    lastTapLeftTime: 0,
    lastTapRightTime: 0,
    prevKeyLeft: false,
    prevKeyRight: false,
    prevKeyUp: false,

    // Ziemia – podwójny wyrzut drążka w lewo/prawo (okno do 300 ms)
    lastGroundStickFlickTime: 0,
    lastGroundStickFlickDir: 0,
    groundStickWasCentered: true,

    // Powietrze – gotowość drążka na pojedynczy wyrzut po uprzednim cofnięciu / wyskoku
    airStickReady: false,
    prevAirborne: false,
    touchAirDashReady: false,

    // Klawiatura PC – ładowanie siły klawiszem X (PC Charge Dash)
    isKeyCharging: false,
    keyChargeStartTime: 0,
    keyChargeRatio: 0,
    keyChargePower: 0,

    // Ładowanie siły drążka dotykowego przed wychyleniem (Mobile Charge Dash)
    touchChargeStartTime: 0,
    touchChargeRatio: 0, // 0.0 do 1.0 (do wizualizacji i HUD)
    touchChargePower: 0, // 0.35 do 1.0 (skalowanie siły i prędkości)
    isTouchCharging: false,
    dashPower: 1.0
  };
}

/**
 * Sprawdza, czy gracz znajduje się w pozycji klęczącej / kucającej lub leżącej.
 * Podczas klękania (CROUCH) lub leżenia (PRONE) wszelkie formy dasha są bezwzględnie zablokowane.
 */
export function isPlayerCrouchingOrProne(player) {
  if (!player) return false;
  return !!(
    player.isCrouching ||
    player.isProne ||
    player.state === 'CROUCH' ||
    player.state === 'PRONE' ||
    player.crouchToggled ||
    (player.staggerTimer > 0) ||
    ((player.staggerRecoveryTimer || 0) > 0)
  );
}

/**
 * Przetwarza wejście gracza (klawisze, drążek, pad) dla Butów Odrzutowych Strikera.
 * Wywoływane co klatkę z playerController.js.
 */
export function updateStrikerBootsInput(player, keys, leftStick, gamepadState) {
  if (!hasRocketBootsEquipped(player)) return;
  if (!player || player.isDead || (player.staggerTimer > 0) || ((player.staggerRecoveryTimer || 0) > 0)) return;
  if (!player.rocketBoots) initRocketBootsState(player);

  const rb = player.rocketBoots;

  // =========================================================================
  // WYKLUCZENIE MOŻLIWOŚCI DASHU PODCZAS KLĘKANIA LUB LEŻENIA:
  // Postać w pozycji klęczącej/kucającej (CROUCH) lub leżącej (PRONE)
  // nie może ładować energii ani odpalać żadnego rodzaju dasha!
  // =========================================================================
  if (isPlayerCrouchingOrProne(player)) {
    if (rb.dashing) {
      rb.dashing = false;
      rb.dashType = 'NONE';
      rb.dashInputSource = 'NONE';
    }
    rb.isTouchCharging = false;
    rb.touchChargeStartTime = 0;
    rb.touchChargeRatio = 0;
    rb.touchChargePower = 0;
    rb.touchAirDashReady = false;
    rb.isKeyCharging = false;
    rb.keyChargeStartTime = 0;
    rb.keyChargeRatio = 0;
    rb.keyChargePower = 0;
    return;
  }

  const now = performance.now();
  const FLICK_WINDOW_MS = 300; // Okno czasowe na podwójny wyrzut drążka / tapnięcie (do 300 ms) na ziemi

  const isAirborne = (!player.onGround || player.isJumping || Math.abs(player.vy) > 0.5);

  // 1. ODCZYT KLAWISZY (Klawiatura / D-pad)
  const keyLeft = !!(keys && (keys.left || keys.KeyA));
  const keyRight = !!(keys && (keys.right || keys.KeyD));
  const keyUp = !!(keys && (keys.up || keys.space || keys.KeyW));
  const keyDown = !!(keys && (keys.down || keys.KeyS)); // Dół - wykluczony z dashowania!

  const justPressedLeft = keyLeft && !rb.prevKeyLeft;
  const justPressedRight = keyRight && !rb.prevKeyRight;
  const justPressedUp = keyUp && !rb.prevKeyUp;
  rb.prevKeyLeft = keyLeft;
  rb.prevKeyRight = keyRight;
  rb.prevKeyUp = keyUp;

  // 2. ODCZYT DRĄŻKA ANALOGOWEGO (Dotykowy leftStick lub Gałka Pad)
  let stickX = 0;
  let stickY = 0;
  if (leftStick && leftStick.active) {
    stickX = leftStick.axisX;
    stickY = leftStick.axisY;
  } else if (gamepadState && gamepadState.connected) {
    stickX = gamepadState.leftStick.x;
    stickY = gamepadState.leftStick.y;
  }

  const stickMag = Math.hypot(stickX, stickY);
  const isStickAimingDown = stickY > 0.38 && (stickY > Math.abs(stickX) * 0.7);

  // =========================================================================
  // 3. STEROWANIE MOBILNE: ŁADOWANIE SIŁY PRZED WYCHYLENIEM (CHARGE DASH)
  // Gdy gracz przytrzyma lewy drążek w centrum, drążek ładuje energię (touchChargeRatio 0..1).
  // Wychylenie w dół (klękanie / kucanie / zeskakiwanie) wyklucza ładowanie i dashowanie!
  // Wychylenie drążka w dowolnym kierunku poza dołem (lewo, prawo, góra, skos) uwalnia dash
  // z siłą zależną od naładowania, a zużycie paliwa i prędkość skalują się proporcjonalnie.
  // =========================================================================
  const isTouchStick = !!(leftStick && leftStick.active);
  const isStickCentered = (stickMag < 0.38);
  const isHoldingChargeZone = isStickCentered && !isStickAimingDown;

  if (isTouchStick) {
    if (isAirborne) {
      // =====================================================================
      // W POWIETRZU NA TELEFONIE:
      // Dash aktywuje się DOPIERO po nowym wychyleniu drążka ze środka!
      // Każde powtórzenie wymaga powrotu drążka do środka (stickMag < 0.35)
      // i posiadania odpowiedniej ilości paliwa (50%).
      // =====================================================================
      rb.isTouchCharging = false;
      rb.touchChargeRatio = 0;
      rb.touchChargePower = 0;

      if (stickMag < 0.35) {
        // Drążek jest w strefie neutralnej – zyskuje gotowość do wyzwolenia dasha przy nowym wychyleniu!
        rb.touchAirDashReady = true;
      } else if (rb.touchAirDashReady && stickMag >= 0.55) {
        // Nowe, świadome wychylenie ze środka na zewnątrz w zadanym kierunku!
        const fuelCost = (player.jetMax || CONFIG.JETPACK_MAX_FUEL || 144) * 0.50;
        if ((player.jetFuel || 0) >= fuelCost) {
          player.jetFuel = Math.max(0, player.jetFuel - fuelCost);
          const nx = stickX / stickMag;
          const ny = stickY / stickMag;
          triggerStrikerAirDash(player, nx, ny, 1.0);
          rb.touchAirDashReady = false; // Zużyte – wymaga powrotu do środka przed kolejnym dashem!
          return;
        }
      }
    } else {
      // =====================================================================
      // NA ZIEMI NA TELEFONIE:
      // Swobodne skakanie z nóg bez dasha + chwilowe opóźnienie ładowania (220 ms)
      // =====================================================================
      if (isHoldingChargeZone) {
        if ((player.jetFuel || 0) >= 5) {
          if (!rb.isTouchCharging) {
            rb.isTouchCharging = true;
            rb.touchChargeStartTime = now;
            rb.touchChargeRatio = 0;
            rb.touchChargePower = 0;
          } else {
            const holdMs = now - rb.touchChargeStartTime;
            // Chwilowe opóźnienie: 220 ms w centrum (pozwala na swobodny podskok i bieg)
            const CHARGE_DELAY = 220;
            const FULL_CHARGE = 460;
            if (holdMs >= CHARGE_DELAY) {
              const rawRatio = Math.min(1.0, (holdMs - CHARGE_DELAY) / FULL_CHARGE);
              const maxFuelRatio = Math.min(1.0, Math.max(0.1, (player.jetFuel || 0) / ((player.jetMax || CONFIG.JETPACK_MAX_FUEL || 144) * 0.50)));
              rb.touchChargeRatio = Math.min(rawRatio, maxFuelRatio);
              rb.touchChargePower = 0.35 + 0.65 * rb.touchChargeRatio;
            } else {
              rb.touchChargeRatio = 0;
              rb.touchChargePower = 0;
            }
          }
          if (rb.touchChargeRatio > 0.05) {
            emitBootsChargeSparks(player, rb.touchChargeRatio);
          }
        } else {
          rb.isTouchCharging = false;
          rb.touchChargeRatio = 0;
          rb.touchChargePower = 0;
        }
      } else if (stickMag >= 0.55 && !isStickAimingDown) {
        // Wychylenie drążka odpala dash na ziemi TYLKO JEŚLI gracz celowo naładował siłę (> 0.15):
        if (rb.isTouchCharging && rb.touchChargeRatio >= 0.15) {
          const power = rb.touchChargePower || 0.35;
          const nx = stickX / stickMag;
          const ny = stickY / stickMag;

          if (stickY <= -0.50) {
            // Celowo naładowany wyskok dashem w górę:
            const fuelCost = (player.jetMax || CONFIG.JETPACK_MAX_FUEL || 144) * 0.50 * power;
            player.jetFuel = Math.max(0, player.jetFuel - fuelCost);
            player.onGround = false;
            player.isJumping = true;
            player.y -= 3;
            triggerStrikerAirDash(player, nx, ny, power);
          } else if (Math.abs(stickX) >= 0.45) {
            // Celowo naładowany Ground Dash po ziemi:
            const startFuel = 12.0 * power;
            player.jetFuel = Math.max(0, player.jetFuel - startFuel);
            triggerStrikerGroundDash(player, Math.sign(stickX), 'STICK', power);
          }

          rb.isTouchCharging = false;
          rb.touchChargeStartTime = 0;
          rb.touchChargeRatio = 0;
          rb.touchChargePower = 0;
          return;
        } else {
          // Brak naładowania: postać swobodnie podskakuje z nóg lub biegnie!
          rb.isTouchCharging = false;
          rb.touchChargeRatio = 0;
          rb.touchChargePower = 0;
        }
      }
    }
  } else {
    rb.isTouchCharging = false;
    rb.touchChargeStartTime = 0;
    rb.touchChargeRatio = 0;
    rb.touchChargePower = 0;
  }

  // =========================================================================
  // 3B. KLAWIATURA PC: ŁADOWANIE SIŁY BUTÓW KLAWISZEM X (PC CHARGE DASH)
  // Gracz przytrzymuje klawisz X, ładując energię (0..1 w ~450ms).
  // Zwolnienie klawisza X natychmiast uwalnia Rocket Boots Dash ze skalowaną siłą:
  // - Sam klawisz X (lub X + W): wyskok dashem w górę (zastępuje 2x W!)
  // - X + W + A / X + W + D: wyskok po skosie w górę
  // - X + A / X + D: dash w lewo / w prawo (Ground Dash na ziemi, Air Dash w locie)
  // - X + S (w locie): pikowanie w dół
  // =========================================================================
  const keyCharge = !!(keys && (keys.KeyX || keys.bootsCharge));
  const justReleasedKeyCharge = (rb.isKeyCharging && !keyCharge);

  if (keyCharge) {
    if ((player.jetFuel || 0) >= 5) {
      if (!rb.isKeyCharging) {
        rb.isKeyCharging = true;
        rb.keyChargeStartTime = now;
        rb.keyChargeRatio = 0;
        rb.keyChargePower = 0.35;
      } else {
        const holdMs = now - rb.keyChargeStartTime;
        const FULL_CHARGE = 450;
        const rawRatio = Math.min(1.0, holdMs / FULL_CHARGE);
        const maxFuelRatio = Math.min(1.0, Math.max(0.1, (player.jetFuel || 0) / ((player.jetMax || CONFIG.JETPACK_MAX_FUEL || 144) * 0.50)));
        rb.keyChargeRatio = Math.min(rawRatio, maxFuelRatio);
        rb.keyChargePower = 0.35 + 0.65 * rb.keyChargeRatio;
      }
      rb.touchChargeRatio = rb.keyChargeRatio;
      rb.touchChargePower = rb.keyChargePower;
      if (rb.keyChargeRatio > 0.05) {
        emitBootsChargeSparks(player, rb.keyChargeRatio);
      }
    } else {
      rb.isKeyCharging = false;
      rb.keyChargeRatio = 0;
      rb.keyChargePower = 0;
      rb.touchChargeRatio = 0;
      rb.touchChargePower = 0;
    }
  } else if (justReleasedKeyCharge) {
    const power = rb.keyChargePower || 0.35;

    // Odczyt trzymanego kierunku (WASD / Strzałki)
    const dirUp = !!(keys && (keys.up || keys.KeyW));
    const dirLeft = !!(keys && (keys.left || keys.KeyA));
    const dirRight = !!(keys && (keys.right || keys.KeyD));
    const dirDown = !!(keys && (keys.down || keys.KeyS));
    const hasDirection = dirUp || dirLeft || dirRight || (isAirborne && dirDown);

    // KIERUNEK JEST ZAWSZE WYMAGANY:
    // Klawisz X służy wyłącznie do ładowania siły.
    // Aktywacja po puszczeniu następuje TYLKO POD WARUNKIEM trzymania kierunku!
    if (hasDirection) {
      if (isAirborne) {
        let nx = 0;
        let ny = 0;
        if (dirUp) {
          if (dirLeft) { nx = -0.707; ny = -0.707; }
          else if (dirRight) { nx = 0.707; ny = -0.707; }
          else { nx = 0; ny = -1.0; }
        } else if (dirDown) {
          if (dirLeft) { nx = -0.707; ny = 0.707; }
          else if (dirRight) { nx = 0.707; ny = 0.707; }
          else { nx = 0; ny = 1.0; }
        } else if (dirLeft) {
          nx = -1.0; ny = 0;
        } else if (dirRight) {
          nx = 1.0; ny = 0;
        }

        const fuelCost = (player.jetMax || CONFIG.JETPACK_MAX_FUEL || 144) * 0.50 * power;
        if ((player.jetFuel || 0) >= fuelCost) {
          player.jetFuel = Math.max(0, player.jetFuel - fuelCost);
          triggerStrikerAirDash(player, nx, ny, power);
        }
      } else {
        // NA ZIEMI:
        if (dirUp) {
          // Trzymane W (lub W+A / W+D) przy puszczeniu X: rakietowy wyskok dashem w górę ze skalowaną siłą!
          let nx = 0;
          let ny = -1.0;
          if (dirLeft) { nx = -0.707; ny = -0.707; }
          else if (dirRight) { nx = 0.707; ny = -0.707; }

          const fuelCost = (player.jetMax || CONFIG.JETPACK_MAX_FUEL || 144) * 0.50 * power;
          if ((player.jetFuel || 0) >= fuelCost) {
            player.jetFuel = Math.max(0, player.jetFuel - fuelCost);
            player.onGround = false;
            player.isJumping = true;
            player.y -= 3;
            triggerStrikerAirDash(player, nx, ny, power);
          }
        } else if (dirLeft) {
          // Trzymane A przy puszczeniu X: Ground Dash w lewo ze skalowaną siłą
          const startFuel = 12.0 * power;
          if ((player.jetFuel || 0) >= startFuel) {
            player.jetFuel = Math.max(0, player.jetFuel - startFuel);
            triggerStrikerGroundDash(player, -1, 'KEYBOARD', power);
          }
        } else if (dirRight) {
          // Trzymane D przy puszczeniu X: Ground Dash w prawo ze skalowaną siłą
          const startFuel = 12.0 * power;
          if ((player.jetFuel || 0) >= startFuel) {
            player.jetFuel = Math.max(0, player.jetFuel - startFuel);
            triggerStrikerGroundDash(player, 1, 'KEYBOARD', power);
          }
        }
      }
    }

    rb.isKeyCharging = false;
    rb.keyChargeStartTime = 0;
    rb.keyChargeRatio = 0;
    rb.keyChargePower = 0;
    rb.touchChargeRatio = 0;
    rb.touchChargePower = 0;
    return;
  }

  // =========================================================================
  // OBSŁUGA PODTRZYMANIA AKTYWNEGO GROUND DASHA (ZIEMIA, PLATFORMA ORAZ ZBIEG Z PLATFORMY)
  // Gdy gracz rozpędza się na platformie i wybiega z niej w powietrze, dash NIE rozłącza się,
  // dopóki gracz nadal trzyma kierunek i ma paliwo!
  // =========================================================================
  if (rb.dashing && rb.dashType === 'GROUND') {
    let continueGroundDash = false;

    if ((player.jetFuel || 0) <= 0 || isPlayerCrouchingOrProne(player)) {
      continueGroundDash = false;
    } else {
      const arenaRightLimit = (player.arenaWidth || 4350) - (player.w || 24) - 10;
      if ((rb.dashDir < 0 && player.x <= 15) || (rb.dashDir > 0 && player.x >= arenaRightLimit)) {
        continueGroundDash = false;
      } else if (rb.dashInputSource === 'KEYBOARD') {
        if (rb.dashDir === -1 && keyLeft && !keyDown) continueGroundDash = true;
        if (rb.dashDir === 1 && keyRight && !keyDown) continueGroundDash = true;
      } else if (rb.dashInputSource === 'STICK') {
        if (!isStickAimingDown && Math.abs(stickX) >= 0.40 && Math.sign(stickX) === rb.dashDir) {
          continueGroundDash = true;
        }
      }
    }

    if (!continueGroundDash) {
      if (isAirborne && Math.abs(player.vx) > 5.0) {
        player.isSprintJump = true;
        player.sprintJumpTimer = 65;
        player.airVx = player.vx;
        player.jumpLaunchSpeed = Math.abs(player.vx);
      }
      rb.dashing = false;
      rb.dashType = 'NONE';
      rb.dashInputSource = 'NONE';
    } else {
      const power = rb.dashPower || 1.0;
      const fuelDrain = 0.50 + 0.65 * power;
      player.jetFuel = Math.max(0, (player.jetFuel || 0) - fuelDrain);
      if (player.jetFuel <= 0) {
        if (isAirborne && Math.abs(player.vx) > 5.0) {
          player.isSprintJump = true;
          player.sprintJumpTimer = 65;
          player.airVx = player.vx;
          player.jumpLaunchSpeed = Math.abs(player.vx);
        }
        rb.dashing = false;
        rb.dashType = 'NONE';
        rb.dashInputSource = 'NONE';
        return;
      }

      // Zbalansowana prędkość wyższa od sprintu Raptora (7.4)
      rb.dashSpeed = 9.2 + 2.6 * power;
      player.facing = rb.dashDir;
      player.vx = rb.dashDir * rb.dashSpeed;
      player.airVx = player.vx;
      return;
    }
  }

  // =========================================================================
  // OBSŁUGA PRZEJŚĆ ZIEMIA <-> POWIETRZE
  // =========================================================================
  if (isAirborne && !rb.prevAirborne) {
    if (!rb.dashing) {
      rb.airStickReady = (stickMag < 0.35);
      rb.touchAirDashReady = (stickMag < 0.35);
    }
  } else if (!isAirborne && rb.prevAirborne) {
    rb.airStickReady = false;
    rb.touchAirDashReady = false;
    if (rb.dashType === 'AIR') {
      rb.dashing = false;
      rb.dashType = 'NONE';
    }
  }
  rb.prevAirborne = isAirborne;

  // =========================================================================
  // TRYB 1: POWIETRZE (AIR SUPER DASH NA KLAWIATURZE / PADZIE)
  // =========================================================================
  if (isAirborne) {
    let reqAirX = 0;
    let reqAirY = 0;

    // Drążek fizyczny (gamepad):
    if (!isTouchStick) {
      if (stickMag < 0.35) {
        rb.airStickReady = true;
      } else if (rb.airStickReady && stickMag >= 0.60 && !isStickAimingDown) {
        rb.airStickReady = false;
        reqAirX = stickX / stickMag;
        reqAirY = stickY / stickMag;
      }
    }

    // Klawiatura w powietrzu:
    if (!keyDown && reqAirX === 0 && reqAirY === 0) {
      if (justPressedUp) {
        if (keyLeft) { reqAirX = -0.707; reqAirY = -0.707; }
        else if (keyRight) { reqAirX = 0.707; reqAirY = -0.707; }
        else { reqAirX = 0; reqAirY = -1.0; }
      } else if (justPressedLeft) {
        if (keyUp) { reqAirX = -0.707; reqAirY = -0.707; }
        else { reqAirX = -1.0; reqAirY = 0; }
      } else if (justPressedRight) {
        if (keyUp) { reqAirX = 0.707; reqAirY = -0.707; }
        else { reqAirX = 1.0; reqAirY = 0; }
      }
    }

    if (reqAirX !== 0 || reqAirY !== 0) {
      const fuelCost = (player.jetMax || CONFIG.JETPACK_MAX_FUEL || 144) * 0.50;
      if ((player.jetFuel || 0) >= fuelCost) {
        player.jetFuel = Math.max(0, player.jetFuel - fuelCost);
        triggerStrikerAirDash(player, reqAirX, reqAirY, 1.0);
      }
    }

    return;
  }

  // =========================================================================
  // TRYB 2: ZIEMIA – DETEKCJA STARTU DLA KLAWIATURY / PADA
  // =========================================================================
  let triggerGroundDir = 0;
  let triggerSource = 'NONE';

  // Klawiatura na ziemi: 2x tap w 300 ms (lewo / prawo)
  if (!keyDown) {
    if (justPressedLeft) {
      const dt = now - (rb.lastTapLeftTime || 0);
      if (dt > 0 && dt <= FLICK_WINDOW_MS) {
        triggerGroundDir = -1;
        triggerSource = 'KEYBOARD';
        rb.lastTapLeftTime = 0;
      } else {
        rb.lastTapLeftTime = now;
      }
    } else if (justPressedRight) {
      const dt = now - (rb.lastTapLeftTime || 0);
      if (dt > 0 && dt <= FLICK_WINDOW_MS) {
        triggerGroundDir = -1;
        triggerSource = 'KEYBOARD';
        rb.lastTapLeftTime = 0;
      } else {
        rb.lastTapLeftTime = now;
      }
    } else if (justPressedRight) {
      const dt = now - (rb.lastTapRightTime || 0);
      if (dt > 0 && dt <= FLICK_WINDOW_MS) {
        triggerGroundDir = 1;
        triggerSource = 'KEYBOARD';
        rb.lastTapRightTime = 0;
      } else {
        rb.lastTapRightTime = now;
      }
    }
  }

  // Fizyczny gamepad na ziemi (jeśli nie dotyk):
  if (!isTouchStick && triggerGroundDir === 0) {
    if (stickMag < 0.35) {
      rb.groundStickWasCentered = true;
    } else if (stickMag >= 0.50) {
      if (stickY <= -0.50) {
        if (rb.groundStickWasCentered) {
          rb.groundStickWasCentered = false;
          const dt = now - (rb.lastGroundUpFlickTime || 0);
          if (dt > 0 && dt <= FLICK_WINDOW_MS) {
            rb.lastGroundUpFlickTime = 0;
            const fuelCost = (player.jetMax || CONFIG.JETPACK_MAX_FUEL || 144) * 0.50;
            if ((player.jetFuel || 0) >= fuelCost) {
              player.jetFuel = Math.max(0, player.jetFuel - fuelCost);
              player.onGround = false;
              player.isJumping = true;
              player.y -= 3;
              triggerStrikerAirDash(player, stickX / stickMag, stickY / stickMag, 1.0);
              return;
            }
          } else {
            rb.lastGroundUpFlickTime = now;
          }
        }
      } else if (!isStickAimingDown && Math.abs(stickX) >= 0.45) {
        if (rb.groundStickWasCentered) {
          rb.groundStickWasCentered = false;
          const flickDir = Math.sign(stickX);
          const dt = now - (rb.lastGroundStickFlickTime || 0);
          if (dt > 0 && dt <= FLICK_WINDOW_MS && flickDir === rb.lastGroundStickFlickDir) {
            triggerGroundDir = flickDir;
            triggerSource = 'STICK';
            rb.lastGroundStickFlickTime = 0;
          } else {
            rb.lastGroundStickFlickTime = now;
            rb.lastGroundStickFlickDir = flickDir;
          }
        }
      }
    }
  }

  if (triggerGroundDir !== 0 && (player.jetFuel || 0) >= 5) {
    triggerStrikerGroundDash(player, triggerGroundDir, triggerSource, 1.0);
  }
}

/**
 * Emituje wzniecające się płomienie z dysz butów podczas ładowania siły dasha
 */
function emitBootsChargeSparks(player, chargeRatio = 0.5) {
  if (typeof spawnJetpackSparks !== 'function') return;
  const customFlame = getStrikerFlameColor(player);
  const colors = getJetpackFlamePalette(customFlame).particles;
  const facing = player.facing || 1;
  const ratio = Math.max(0.08, Math.min(1.0, chargeRatio));

  const currentFloor = player.currentGroundY || player.groundY || (player.y + (player.h || 70));
  const isGrounded = (player.onGround !== undefined) 
    ? (player.onGround && !player.isJumping) 
    : (player.y >= currentFloor - (player.h || 70) - 4);

  // Dokładne pozycje dysz na piętach obu butów (IK lub geometria ciała)
  let footBackX, footBackY, footFrontX, footFrontY;
  if (typeof player.pose?.footBackX === 'number' && typeof player.pose?.footFrontX === 'number') {
    footFrontX = player.pose.footFrontX - facing * 4;
    footFrontY = player.pose.footFrontY + 1;
    footBackX = player.pose.footBackX - facing * 4;
    footBackY = player.pose.footBackY + 1;
  } else {
    const hipX = player.x + (player.w || 24) / 2;
    const groundFeetY = player.y + (player.h || 70) - 2;
    footFrontX = hipX + facing * 4;
    footFrontY = groundFeetY;
    footBackX = hipX - facing * 6;
    footBackY = groundFeetY;
  }

  if (isGrounded) {
    // GDY POSTAĆ STOI NA PODSTAWIE (ZIEMIA / PLATFORMA):
    // Drobny strumyk ognia rozchodzący się wzdłuż powierzchni
    const floorY = currentFloor;
    const sparkCount = Math.max(1, Math.round(1 + 2 * ratio));
    const spreadSpeed = 3.2 + 4.5 * ratio;

    const feet = [
      { x: footBackX, y: floorY - 2 },
      { x: footFrontX, y: floorY - 2 }
    ];

    for (const f of feet) {
      spawnJetpackSparks(
        f.x - 2, f.y, facing, sparkCount, colors,
        -spreadSpeed, -Math.random() * 0.3, Math.PI, floorY
      );
      spawnJetpackSparks(
        f.x + 2, f.y, facing, sparkCount, colors,
        spreadSpeed, -Math.random() * 0.3, 0, floorY
      );
    }
  } else {
    // GDY POSTAĆ JEST W POWIETRZU:
    const thrustAngle = Math.PI * 0.5 - facing * 0.20;
    const sparkCount = Math.max(2, Math.round(1 + 3 * ratio));
    const thrustVx = -facing * (1.4 + 3.5 * ratio);
    const thrustVy = 2.0 + 4.0 * ratio;

    spawnJetpackSparks(footBackX, footBackY, facing, sparkCount, colors, thrustVx, thrustVy, thrustAngle);
    if (ratio > 0.20 || Math.random() < 0.65) {
      spawnJetpackSparks(footFrontX, footFrontY, facing, Math.max(1, sparkCount - 1), colors, thrustVx, thrustVy, thrustAngle);
    }
  }
}

/**
 * Odpala Super Dash w powietrzu ze skalowaną siłą (power: 0.35 .. 1.0)
 */
export function triggerStrikerAirDash(player, dirX, dirY, power = 1.0) {
  if (!hasRocketBootsEquipped(player) || isPlayerCrouchingOrProne(player)) return;

  const rb = player.rocketBoots;
  rb.dashing = true;
  rb.dashType = 'AIR';
  rb.dashPower = power;
  rb.dashDirX = dirX;
  rb.dashDirY = dirY;
  rb.dashDir = Math.sign(dirX) || (player.facing || 1);
  // Krótszy, zwięzły wyskok dashem (8 - 11 klatek)
  rb.dashTimer = Math.round(7 + 4 * power);
  // Zbalansowana prędkość w powietrzu wyższa od sprintu Raptora (7.4)
  rb.dashSpeed = 10.5 + 3.0 * power;

  if (Math.abs(dirX) > 0.05) {
    player.facing = Math.sign(dirX);
  }

  player.vx = dirX * rb.dashSpeed;
  player.vy = dirY * rb.dashSpeed;
  player.airVx = player.vx;
  player.x += player.vx * 0.3;
  player.y += player.vy * 0.3;
  const isLocalHumanAir = (typeof window !== 'undefined' && window.player === player);
  triggerScreenShake(isLocalHumanAir ? (1.2 + 1.8 * power) : 0.5);
  playSound('rocket_boots_dash', {
    x: player.x + (player.w || 26) * 0.5,
    y: player.y + (player.h || 72) * 0.85,
    power
  });

  // Wybuch płomieni w kierunku przeciwnym do wektora lotu
  emitBootsBurstParticles(player, -dirX, -dirY, Math.round(6 + 6 * power));
}

/**
 * Odpala dopalacz w butach na ziemi (Ground Rocket Dash) ze skalowaną siłą
 */
export function triggerStrikerGroundDash(player, dir, source = 'STICK', power = 1.0) {
  if (!hasRocketBootsEquipped(player) || isPlayerCrouchingOrProne(player)) return;

  const rb = player.rocketBoots;
  rb.dashing = true;
  rb.dashType = 'GROUND';
  rb.dashPower = power;
  rb.dashInputSource = source;
  rb.dashDir = dir;
  rb.dashDirX = dir;
  rb.dashDirY = 0;
  rb.dashTimer = (player && (player.isBot || player.isAiTestControlled)) ? Math.round(14 + 10 * power) : 0;
  // Zbalansowana prędkość naziemna wyższa od sprintu Raptora (7.4): 10.1 .. 11.8 px/klatkę
  rb.dashSpeed = 9.2 + 2.6 * power;
  player.facing = dir;
  player.vx = dir * rb.dashSpeed;
  player.airVx = player.vx;
  player.x += player.vx * 0.3;
  const isLocalHumanGround = (typeof window !== 'undefined' && window.player === player);
  triggerScreenShake(isLocalHumanGround ? (1.0 + 1.4 * power) : 0.5);
  playSound('rocket_boots_dash', {
    x: player.x + (player.w || 26) * 0.5,
    y: player.y + (player.h || 72) * 0.9,
    power: power * 0.85
  });

  // Wybuch płomieni z pięt na poziomie murawy
  emitBootsBurstParticles(player, -dir, 0, Math.round(5 + 6 * power));
}

/**
 * Emituje cząsteczki płomieni i iskier z podeszew butów w zadanym wektorze
 */
function emitBootsBurstParticles(player, thrustDirX, thrustDirY, count = 10) {
  if (typeof spawnJetpackSparks !== 'function') return;

  const customFlame = getStrikerFlameColor(player);
  const colors = getJetpackFlamePalette(customFlame).particles;

  const footX1 = player.x + (player.w || 24) / 2 + thrustDirX * 8;
  const footX2 = player.x + (player.w || 24) / 2 + thrustDirX * 3;
  const footY = player.y + (player.h || 70) - 4;

  const thrustAngle = Math.atan2(thrustDirY, thrustDirX);
  spawnJetpackSparks(footX1, footY, Math.sign(thrustDirX) || -1, count, colors, thrustDirX * 6, thrustDirY * 6, thrustAngle);
  spawnJetpackSparks(footX2, footY, Math.sign(thrustDirX) || -1, count, colors, thrustDirX * 6, thrustDirY * 6, thrustAngle);
}

/**
 * Wykonywane w każdej klatce fizyki gracza (obsługa pędu i smug ognia z butów)
 */
export function updateRocketBootsPhysics(player) {
  if (!player || !player.rocketBoots) return;
  const rb = player.rocketBoots;

  // Podczas klękania lub leżenia natychmiast wygaś aktywny dash
  if (isPlayerCrouchingOrProne(player)) {
    if (rb.dashing) {
      rb.dashing = false;
      rb.dashType = 'NONE';
      rb.dashInputSource = 'NONE';
    }
    return;
  }

  if (!rb.dashing) return;

  // Emisja płomieni z butów przez cały czas trwania zrywu
  if (typeof spawnJetpackSparks === 'function') {
    const customFlame = getStrikerFlameColor(player);
    const colors = getJetpackFlamePalette(customFlame).particles;
    const tX = -(rb.dashDirX || 0);
    const tY = -(rb.dashDirY || 0);
    const thrustAngle = Math.atan2(tY, tX);
    const footX = player.x + (player.w || 24) / 2 + tX * 6;
    const footY = player.y + (player.h || 70) - 3;
    spawnJetpackSparks(footX, footY, Math.sign(tX) || -1, 3, colors, tX * 5, tY * 5, thrustAngle);
  }

  if (rb.dashType === 'AIR') {
    rb.dashTimer--;
    // W powietrzu: utrzymujemy pełny wektor kierunkowy (góra, skosy, boki)
    player.vx = rb.dashDirX * rb.dashSpeed;
    player.vy = rb.dashDirY * rb.dashSpeed;
    player.airVx = player.vx;
    rb.dashSpeed *= 0.985;
    if (rb.dashTimer <= 0) {
      rb.dashing = false;
      rb.dashType = 'NONE';
    }
  } else if (rb.dashType === 'GROUND') {
    if (player.isBot || player.isAiTestControlled) {
      const bk = player.botKeys || player.keys;
      const holdingDir = !bk || (rb.dashDir < 0 ? !!bk.left : !!bk.right);
      if ((player.jetFuel || 0) <= 0 || !holdingDir || typeof rb.dashTimer !== 'number' || rb.dashTimer <= 0) {
        rb.dashing = false;
        rb.dashType = 'NONE';
        rb.dashInputSource = 'NONE';
        rb.dashTimer = 0;
        return;
      }
      rb.dashTimer--;
    }
    // Na ziemi: ciągła prędkość rakietowa dopóki gracz trzyma przycisk lub drążek
    player.vx = rb.dashDirX * rb.dashSpeed;
    player.airVx = player.vx;
  }
}


