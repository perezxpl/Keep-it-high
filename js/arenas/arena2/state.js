// =========================================================================
// ARENAS/ARENA2/STATE.JS - TOKSYCZNE SCIEKI // SEKTOR X
// Stan fizyki kwasu, iskier, bąbli i wiszących rur sufitowych
// Wymiary: 4000 x 2400 px
// =========================================================================

import { triggerScreenShake } from '../../camera.js';
import { playAcidSurgeSiren as playUnifiedAcidSiren } from '../../audio/index.js';
import {
  ARENA_2_CONFIG,
  ARENA_2_PLATFORMS,
  ARENA_2_HANGING_PIPES,
  getActiveHangingPipes,
  ARENA_2_BARRELS,
  ARENA_2_SUPPLY,
  ARENA_2_EMERGENCY_BEACONS,
  ARENA_2_VALVE,
  ARENA_2_STEAM_VENTS,
  ARENA_2_TURBINE_ZONE,
  ARENA_2_SLUICE_BAYS
} from './layout.js';

export * from './layout.js';

// =========================================================================
// SYSTEM ZRZUTU I ZALANIA KWASEM (TOXIC ACID SURGE SYSTEM)
// =========================================================================

/**
 * Odtwarza syntetyczną dwutonową przemysłową syrenę alarmową (delegacja do js/audio/)
 */
export function playAcidSurgeSiren() {
  if (typeof window !== 'undefined' && window.ACID_SIREN_ENABLED === false) return;
  playUnifiedAcidSiren();
}

export const ACID_SURGE_SYSTEM = {
  // Poziomy kwasu (wysokosc swiata = 2400 px)
  baseY: 2160,       // Poziom spoczynkowy pod dolnymi dokami (Y = 1760)
  peakY: 1480,       // Kulminacyjny moment zalan: zalewa dolne doki i dolne rampy, zostawia ~1480 px nad kwasem
  currentY: 2160,    // Aktualny poziom Y (interpolowany)

  // Maszyna stanów: 'CALM' | 'WARNING' | 'RISING' | 'FLOODED' | 'DRAINING'
  state: 'CALM',
  timer: 30.0,       // Odliczanie (w sekundach)

  // Stany animacji i fizyki srodowiska (Etap 4)
  sluiceOpen: 0,
  sluiceStreamIntensity: 0,
  vortexIntensity: 0,
  turbinePower: 0,
  turbineSpeed: 0.45,
  turbineAngle: 0,

  durations: {
    calm: 30.0,      // 30 sekund normalnego stanu
    warning: 3.5,    // 3.5 sekundy alarmu ostrzegawczego przed zalaniem
    rising: 3.5,     // 3.5 sekundy płynnego podnoszenia się cieczy
    flooded: 15.0,   // 15 sekund utrzymywania wysokiego stanu
    draining: 4.0    // 4 sekundy spływania kwasu
  },

  // Easing dla płynnego ruchu cieczy
  easeInOutQuad(t) {
    return t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
  },

  update(dt) {
    if (typeof window !== 'undefined' && typeof window.isMatchClient === 'function' && window.isMatchClient()) {
      // Klient w grze sieciowej: stan i pozycję kwasu synchronizuje autorytatywnie Host
      return;
    }

    const prevState = this.state;
    this.timer -= dt;

    switch (this.state) {
      case 'CALM':
        this.currentY = this.baseY;
        if (this.timer <= 0) {
          this.state = 'WARNING';
          this.timer = this.durations.warning;
          playAcidSurgeSiren();
        }
        break;

      case 'WARNING':
        this.currentY = this.baseY;
        // Wstrząsy zapowiadające zalanie
        if (Math.random() < 0.25 && typeof triggerScreenShake === 'function') {
          triggerScreenShake(2);
        }
        if (this.timer <= 0) {
          this.state = 'RISING';
          this.timer = this.durations.rising;
        }
        break;

      case 'RISING': {
        const progress = 1 - (this.timer / this.durations.rising);
        this.currentY = this.baseY - (this.baseY - this.peakY) * this.easeInOutQuad(progress);
        if (this.timer <= 0) {
          this.state = 'FLOODED';
          this.timer = this.durations.flooded;
          this.currentY = this.peakY;
        }
        break;
      }

      case 'FLOODED':
        this.currentY = this.peakY;
        if (this.timer <= 0) {
          this.state = 'DRAINING';
          this.timer = this.durations.draining;
        }
        break;

      case 'DRAINING': {
        const progress = 1 - (this.timer / this.durations.draining);
        this.currentY = this.peakY + (this.baseY - this.peakY) * this.easeInOutQuad(progress);
        if (this.timer <= 0) {
          this.state = 'CALM';
          this.timer = this.durations.calm;
          this.currentY = this.baseY;
          if (ARENA_2_VALVE.state === 'TRIGGERED') {
            ARENA_2_VALVE.state = 'COOLDOWN';
            ARENA_2_VALVE.cooldownTimer = ARENA_2_VALVE.cooldownDuration;
          }
        }
        break;
      }
    }

    const sendAcid = (typeof window !== 'undefined' && window.sendAcidSurgeSync) ? window.sendAcidSurgeSync : null;
    if (typeof window !== 'undefined' && typeof window.isMatchHost === 'function' && window.isMatchHost() &&
        typeof window.isMatchActive === 'function' && window.isMatchActive() && typeof sendAcid === 'function') {
      this._syncTimer = (this._syncTimer || 0) + dt;
      if (prevState !== this.state || this._syncTimer >= 1.0) {
        this._syncTimer = 0;
        sendAcid(this);
      }
    }
  }
};

// =========================================================================
// 3. PREALOKOWANE STRUKTURY DLA 60 FPS (ZERO GC ALLOCATIONS)
// =========================================================================
// Podwodne bąble kwasu w głębi toni
const ACID_BUBBLES_COUNT = 28;
export const _acidBubbles = [];
for (let i = 0; i < ACID_BUBBLES_COUNT; i++) {
  _acidBubbles.push({
    x: 100 + (i * 135.4) % 3800,
    y: 2160 + (i * 22.8) % 200,
    size: 2.5 + (i % 4) * 1.5,
    speedY: 0.6 + (i % 3) * 0.4,
    phase: i * 0.52,
    life: Math.random() * 80
  });
}

// Cząsteczki pyłu przemysłowego w hali
const INDUSTRIAL_DUST_COUNT = 32;
export const _industrialDust = [];
for (let i = 0; i < INDUSTRIAL_DUST_COUNT; i++) {
  _industrialDust.push({
    baseX: 80 + (i * 120.5) % 3840,
    baseY: 160 + (i * 62.7) % 1920,
    size: 1.4 + (i % 3) * 0.8,
    speedX: ((i % 5) - 2) * 3.5,
    speedY: -4.0 - (i % 4) * 2.5,
    phase: i * 0.4,
    colorType: (i % 3) // 0: amber, 1: smoke, 2: cyan
  });
}

// Stała tablica 28 cząstek unoszących się oparów toksycznych (Steam Motes)
export const TOXIC_VAPOR_COUNT = 28;
export const _toxicVaporParticles = [];
for (let i = 0; i < TOXIC_VAPOR_COUNT; i++) {
  _toxicVaporParticles.push({
    baseX: 100 + (i * 135.7) % 3800,
    radius: 14 + (i % 5) * 2.8, // promień w przedziale 14–26 px
    speed: 1.15 + (i % 4) * 0.42, // szybkość falowania poziomego
    amp: 12 + (i % 5) * 3.2, // amplituda falowania (12–25 px)
    driftSpeed: 0.12 + (i % 3) * 0.035, // pionowy dryf w górę (ok. 6–8s cykl)
    phase: i * 0.49
  });
}

// Pęcherze gazu pęczniejące na tafli kwasu i wyrzucające 2–3 mikro-kropelki cieczy
export const SURFACE_BUBBLES_COUNT = 32;
export const _surfaceBubbles = [];
for (let i = 0; i < SURFACE_BUBBLES_COUNT; i++) {
  _surfaceBubbles.push({
    x: 100 + (i * 118.5) % 3800,
    maxRadius: 2.2 + (i % 4) * 0.58, // promień 2–4 px
    cycleDuration: 1.8 + (i % 5) * 0.35, // 1.8–3.2 sekundy
    phase: i * 0.38,
    droplets: [
      { vx: -16 + (i % 7) * 4.5, vy: -38 - (i % 3) * 8, size: 1.2 },
      { vx: 2 + ((i + 1) % 5) * 3.2, vy: -48 - (i % 4) * 6, size: 1.5 },
      { vx: 15 - ((i + 2) % 6) * 4.2, vy: -34 - (i % 5) * 7, size: 1.0 }
    ]
  });
}

/** Zwraca falujące lustro toksycznego kwasu (jednolita, stała formuła fali) */
export function getAcidSurfaceY(x, time) {
  const curY = (typeof ACID_SURGE_SYSTEM !== 'undefined') ? ACID_SURGE_SYSTEM.currentY : 2160;
  return curY + Math.sin(time * 3.0 + x * 0.02) * 5.0;
}

// =========================================================================
// 7. SYSTEM EFEKTÓW ZGONU W KWASIE (ACID DEATH FX SYSTEM)
// =========================================================================

export const _acidSplashParticles = [];
export const _acidDebrisList = [];
export const _acidSmokeParticles = [];
export const _acidBoilEmitters = [];

/**
 * 1. Gejzer kropel kwasu (Acid Splash Geyser) - limit twardy 28 cząstek
 */
export function createAcidSplash(x, y) {
  if (_acidSplashParticles.length >= 28) return;
  const count = 14;
  for (let i = 0; i < count; i++) {
    const angle = -Math.PI / 2 + (Math.random() - 0.5) * 1.15;
    const speed = 4.0 + Math.random() * 5.0;
    _acidSplashParticles.push({
      x: x + (Math.random() - 0.5) * 16,
      y: y + (Math.random() - 0.5) * 4,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed,
      gravity: 0.34,
      size: 2.0 + Math.random() * 1.8,
      color: Math.random() < 0.55 ? '#4ade80' : '#86efac',
      alpha: 1.0,
      life: 0,
      maxLife: 28 + Math.random() * 10
    });
  }
}

/**
 * Mniejszy rozbryzg przy wpadnięciu odłamka/broni
 */
export function createAcidMiniSplash(x, y) {
  if (_acidSplashParticles.length >= 28) return;
  const count = 6;
  for (let i = 0; i < count; i++) {
    const angle = -Math.PI / 2 + (Math.random() - 0.5) * 1.2;
    const speed = 2.0 + Math.random() * 3.0;
    _acidSplashParticles.push({
      x: x + (Math.random() - 0.5) * 6,
      y: y,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed,
      gravity: 0.34,
      size: 1.4 + Math.random() * 1.4,
      color: '#86efac',
      alpha: 0.9,
      life: 0,
      maxLife: 20 + Math.random() * 8
    });
  }
}

/**
 * 2. Cząstki ulatującego dymu/oparów toksycznych - limit twardy 18 cząstek
 */
export function spawnAcidSmoke(x, y) {
  if (_acidSmokeParticles.length >= 18) return;
  _acidSmokeParticles.push({
    x: x,
    y: y,
    vx: (Math.random() - 0.5) * 1.2,
    vy: -1.4 - Math.random() * 1.4,
    radius: 4.0 + Math.random() * 3.0,
    maxRadius: 14.0 + Math.random() * 6.0,
    alpha: 0.55,
    color: Math.random() < 0.6 ? '#4ade80' : '#86efac',
    life: 0,
    maxLife: 35 + Math.random() * 15
  });
}

/**
 * 3. Wyrzut upuszczonej broni/hełmu z fizyką balistyczną (vy = -7, vx = random(-2, 2))
 */
export function spawnAcidDebris(x, y, weaponObj) {
  if (_acidDebrisList.length >= 3) return;
  const isHelmet = Math.random() < 0.5;
  _acidDebrisList.push({
    x: x,
    y: y,
    vx: (Math.random() - 0.5) * 4.0, // random(-2, 2)
    vy: -7.0,                       // vy = -7
    gravity: 0.35,
    rot: Math.random() * Math.PI * 2,
    rotSpeed: (Math.random() - 0.5) * 0.28,
    isHelmet: isHelmet,
    weaponName: weaponObj ? (weaponObj.name || weaponObj.id || 'RIFLE') : 'RIFLE',
    active: true
  });
}

/**
 * 4. Emiter wrzenia małych bąbli pękających na tafli kwasu przez 2.5 sekundy
 */
export function spawnAcidBoilEmitter(x, y, duration = 2.5) {
  if (_acidBoilEmitters.length >= 3) return;
  _acidBoilEmitters.push({
    x: x,
    y: y,
    duration: duration,
    timer: 0,
    spawnCooldown: 0,
    bubbles: []
  });
}

/**
 * Aktualizacja cząstek efektów kwasu
 */
export function updateAcidDeathEffects(dt) {
  const hazardY = ARENA_2_CONFIG.hazardZoneY;

  // 1. Gejzery kropel
  for (let i = _acidSplashParticles.length - 1; i >= 0; i--) {
    const sp = _acidSplashParticles[i];
    sp.x += sp.vx;
    sp.y += sp.vy;
    sp.vy += sp.gravity;
    sp.life++;
    sp.alpha = Math.max(0, 1 - (sp.life / sp.maxLife));
    if (sp.life >= sp.maxLife || (sp.vy > 0 && sp.y >= hazardY + 15)) {
      _acidSplashParticles.splice(i, 1);
    }
  }

  // 2. Wyrzucone obiekty broni/hełmu (balistyka)
  for (let i = _acidDebrisList.length - 1; i >= 0; i--) {
    const d = _acidDebrisList[i];
    d.x += d.vx;
    d.y += d.vy;
    d.vy += d.gravity;
    d.rot += d.rotSpeed;

    // Po łuku wpada do kwasu
    if (d.y >= hazardY && d.vy > 0) {
      createAcidMiniSplash(d.x, hazardY);
      _acidDebrisList.splice(i, 1);
    }
  }

  // 3. Dym toksyczny
  for (let i = _acidSmokeParticles.length - 1; i >= 0; i--) {
    const sm = _acidSmokeParticles[i];
    sm.x += sm.vx;
    sm.y += sm.vy;
    sm.vy *= 0.98;
    sm.life++;
    const progress = sm.life / sm.maxLife;
    sm.radius += (sm.maxRadius - sm.radius) * 0.04;
    sm.currentAlpha = sm.alpha * (1 - progress);
    if (sm.life >= sm.maxLife) {
      _acidSmokeParticles.splice(i, 1);
    }
  }

  // 4. Emitery wrzenia
  for (let i = _acidBoilEmitters.length - 1; i >= 0; i--) {
    const em = _acidBoilEmitters[i];
    em.timer += dt;

    if (em.timer < em.duration) {
      em.spawnCooldown -= dt;
      if (em.spawnCooldown <= 0) {
        em.spawnCooldown = 0.08 + Math.random() * 0.06;
        em.bubbles.push({
          x: em.x + (Math.random() - 0.5) * 36,
          life: 0,
          maxLife: 18 + Math.random() * 14,
          maxR: 1.8 + Math.random() * 2.2,
          droplets: [
            { vx: -0.6 + Math.random() * 1.2, vy: -1.2 - Math.random() * 1.5, size: 1.0 },
            { vx: -0.8 + Math.random() * 1.6, vy: -1.0 - Math.random() * 1.2, size: 0.8 }
          ]
        });
      }
    }

    for (let b = em.bubbles.length - 1; b >= 0; b--) {
      const bub = em.bubbles[b];
      bub.life++;
      if (bub.life >= bub.maxLife) {
        em.bubbles.splice(b, 1);
      }
    }

    if (em.timer >= em.duration && em.bubbles.length === 0) {
      _acidBoilEmitters.splice(i, 1);
    }
  }
}



/**
 * Sprawdza, czy stopy postaci są fizycznie zanurzone w widocznej tafli kwasu (z marginesem zanurzenia)
 */
export function isPlayerSubmergedInAcid(p, submergeDepth = 15) {
  if (!p) return false;
  const time = performance.now() * 0.001;
  const acidY = (typeof ACID_SURGE_SYSTEM !== 'undefined') ? ACID_SURGE_SYSTEM.currentY : (ARENA_2_CONFIG.hazardZoneY || 2160);
  const px = (p.x !== undefined ? p.x : 0) + (p.w || 24) * 0.5;
  const waveOffset = Math.sin(time * 3.0 + px * 0.02) * 5.0;
  const exactSurfaceY = acidY + waveOffset;
  const playerFeetY = (p.origin === 'bottom') ? p.y : (p.y + (p.h || 70));
  return playerFeetY >= (exactSurfaceY + submergeDepth);
}

/**
 * Rozpoczyna sekwencję zgonu gracza po wpadnięciu do kwasu (Etap 1: Inicjalizacja)
 */
export function triggerPlayerAcidDeath(p, hazardZoneY) {
  if (!p) return;
  if (p.spawnProtectionTimer && p.spawnProtectionTimer > 0) return;
  if (p.acidDeath && p.acidDeath.active) return;
  if (p.isDead) return;

  p.isAcidDying = true;
  p.killer = null;
  p.lastAttacker = null;
  p.lastAttackerTimer = 0;
  p.acidDeath = {
    active: true,
    timer: 0,
    maxDuration: 1.2, // 1.2 sekundy trwania efektu rozpuszczania
    hazardY: hazardZoneY,
    splashTriggered: true,
    smokeCount: 0,
    dissolved: false
  };

  // Postać NIE JEST jeszcze martwa (isDead pozostaje false do końca 1.2s)
  p.isDead = false;
  p.vx = 0;
  // Spowolnienie opadania - zanurzanie w gęstym kwasie
  p.vy = Math.min(Math.max((p.vy || 0) * 0.35, 0.3), 1.0);
  p.onGround = false;
  p.currentPlatform = null;
  p.currentGroundY = null;

  // Schowaj/upuść broń w ręku
  p.isHolstered = true;
  p.holsterWeight = 1.0;

  // Zablokuj sterowanie
  p.moveLeft = false;
  p.moveRight = false;
  p.isJumping = false;
  p.isJetpacking = false;
  p.isShooting = false;
  p.isAiming = false;
  p.isCrouching = false;
  p.isProne = false;
  p.isCharging = false;
  p.isJumpCharging = false;
  if (p.keys) {
    p.keys.left = false; p.keys.right = false; p.keys.up = false; p.keys.down = false;
    p.keys.KeyA = false; p.keys.KeyD = false; p.keys.KeyW = false; p.keys.KeyS = false;
    p.keys.space = false;
  }

  const deathX = p.x + (p.w || 24) / 2;

  // 1. Gejzer kropel (wyzwalany raz na początku zgonu)
  createAcidSplash(deathX, hazardZoneY);

  // 3. Wyrzut upuszczonej broni/hełmu z fizyką balistyczną (vy = -7, vx = random(-2, 2))
  spawnAcidDebris(deathX, p.y + 20, p.currentWeapon);

  // 4. Emiter wrzenia małych bąbli pękających na tafli kwasu przez 2.5 sekundy
  spawnAcidBoilEmitter(deathX, hazardZoneY, 2.5);
}

// =========================================================================
// 8. AKTUALIZACJA LOGIKI ARENY 2 (UPDATEARENA2)
// Obrażenia od żrącego kwasu oraz pełny 3-etapowy proces śmierci w kwasie
// =========================================================================
export function updateArena2(dt, players) {
  const safeDt = dt || (1 / 60);

  // 1. Zaktualizuj maszynę stanów kwasu
  ACID_SURGE_SYSTEM.update(safeDt);

  // 2. Dynamiczna synchronizacja poziomów w konfiguracji
  ARENA_2_CONFIG.hazardZoneY = ACID_SURGE_SYSTEM.currentY;
  ARENA_2_CONFIG.abyssDeathY = ACID_SURGE_SYSTEM.currentY + 90;

  // 3. Aktualizacja cząstek efektów zgonu w kwasie (rozbryzgi, wrzenie, dym, balistyka ekwipunku)
  updateAcidDeathEffects(safeDt);

  // 3B. Aktualizacja sluz, turbiny, zaworu awaryjnego oraz prealokowanych pul pary/iskier
  updateArena2Subsystems(safeDt, players);

  if (!Array.isArray(players)) return;

  const hazardZoneY = ARENA_2_CONFIG.hazardZoneY;

  for (let i = 0; i < players.length; i++) {
    const p = players[i];
    if (!p || p.isRemote) continue;

    const feetY = p.y + (p.h || 70);

    // Etap 2: Trwający proces rozpuszczania w kwasie (przez 1.2 sekundy)
    if (p.acidDeath && p.acidDeath.active) {
      p.acidDeath.timer += safeDt;
      p.isAcidDying = true;
      p.isDead = false;

      // Blokada ruchu poziomego i spowolnione, ociężałe zanurzanie w kwasie
      p.vx = 0;
      p.vy = Math.min(Math.max((p.vy || 0) * 0.85, 0.3), 1.0);
      p.y += p.vy;
      p.onGround = false;
      p.currentPlatform = null;
      p.currentGroundY = null;

      // Całkowita blokada sterowania
      p.moveLeft = false;
      p.moveRight = false;
      p.isJumping = false;
      p.isJetpacking = false;
      p.isShooting = false;
      p.isAiming = false;
      p.isCrouching = false;
      p.isProne = false;
      p.isCharging = false;
      p.isJumpCharging = false;
      if (p.keys) {
        p.keys.left = false; p.keys.right = false; p.keys.up = false; p.keys.down = false;
        p.keys.KeyA = false; p.keys.KeyD = false; p.keys.KeyW = false; p.keys.KeyS = false;
        p.keys.space = false;
      }

      // Płynny spadek życia w trakcie rozpuszczania
      p.hp = Math.max(0, p.maxHp * (1.0 - (p.acidDeath.timer / p.acidDeath.maxDuration)));

      // Generuj 15 cząstek ulatującego dymu proporcjonalnie w czasie trwania 1.2s
      const targetSmoke = Math.min(15, Math.floor((p.acidDeath.timer / p.acidDeath.maxDuration) * 15) + 1);
      while (p.acidDeath.smokeCount < targetSmoke && p.acidDeath.smokeCount < 15) {
        p.acidDeath.smokeCount++;
        spawnAcidSmoke(
          (p.x + (p.w || 24) / 2) + (Math.random() - 0.5) * 20,
          hazardZoneY + (Math.random() - 0.5) * 6
        );
      }

      // Etap 3: Dopiero po upływie 1.2 sekundy następuje właściwy zgon i respawn
      if (p.acidDeath.timer >= p.acidDeath.maxDuration) {
        p.isAcidDying = false;
        p.acidDeath.active = false;
        p.acidDeath.dissolved = true;
        p.hp = 0;
        p.isDead = true;
        p.killer = null;
        p.lastAttacker = null;
        p.lastAttackerTimer = 0;
        p.respawnTimer = 90; // Respawn po rozpuszczeniu
      }
      continue;
    }

    if (p.isDead) continue;

    // Etap 1: Wykrycie rzeczywistego zanurzenia stóp w widocznej cieczy (margines zanurzenia 15 px)
    const time = performance.now() * 0.001;
    const px = (p.x !== undefined ? p.x : 0) + (p.w || 24) * 0.5;
    const waveOffset = Math.sin(time * 3.0 + px * 0.02) * 5.0;
    const exactSurfaceY = hazardZoneY + waveOffset;
    const playerFeetY = (p.origin === 'bottom') ? p.y : (p.y + (p.h || 70));
    const SUBMERGE_DEPTH = 15; // margines zanurzenia: 15 pikseli w głąb widocznego kwasu

    if (playerFeetY >= (exactSurfaceY + SUBMERGE_DEPTH)) {
      triggerPlayerAcidDeath(p, exactSurfaceY);
    }
  }

  // 4. Fizyka uginania i kołysania wiszących platform sufitowych przy chodzeniu/skakaniu
  updateHangingPlatformsPhysics(safeDt, players);

  // 5. Aktualizacja cząstek iskier rykoszetu na platformach sufitowych
  updateCeilingPipeSparks(safeDt);
}

// =========================================================================
// 9. FIZYKA WISZĄCYCH PLATFORM SUFITOWYCH I BLOKOWANIE POCISKÓW
// =========================================================================

export const _ceilingPipeSparks = [];

export function spawnCeilingPipeSparks(x, y, vx, vy) {
  const count = 8;
  for (let i = 0; i < count; i++) {
    const angle = Math.atan2(-vy, -vx) + (Math.random() - 0.5) * 1.6;
    const speed = 2.5 + Math.random() * 5.0;
    _ceilingPipeSparks.push({
      x,
      y,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed,
      life: 0,
      maxLife: 14 + Math.random() * 10,
      color: Math.random() < 0.65 ? '#facc15' : '#fb923c'
    });
  }
}

export function updateCeilingPipeSparks(dt) {
  for (let i = _ceilingPipeSparks.length - 1; i >= 0; i--) {
    const sp = _ceilingPipeSparks[i];
    sp.x += sp.vx;
    sp.y += sp.vy;
    sp.vy += 0.30;
    sp.life++;
    if (sp.life >= sp.maxLife) {
      _ceilingPipeSparks.splice(i, 1);
    }
  }
}



/**
 * Fizyka dynamicznego uginania, kołysania i sprężystości wiszących platform sufitowych
 * Damped Harmonic Oscillator reagujący na ciężar gracza, kroki i lądowania
 */
export function updateHangingPlatformsPhysics(dt, players) {
  const charList = Array.isArray(players) ? players : [];
  const time = performance.now() * 0.001;
  const pipes = getActiveHangingPipes();

  for (let i = 0; i < pipes.length; i++) {
    const plat = pipes[i];
    let totalDownForce = 0;
    let totalTorque = 0;
    const platCenterX = plat.x + plat.w * 0.5;

    for (let c = 0; c < charList.length; c++) {
      const p = charList[c];
      if (!p || p.isDead) continue;

      const pW = p.w || 24;
      const pH = p.h || 70;
      const feetY = p.y + pH;
      const pCenterX = p.x + pW * 0.5;

      const isCurrentPlat = (p.currentPlatform === plat || (p.currentPlatform && p.currentPlatform.id === plat.id));
      const isOverPlatform = (pCenterX >= plat.x - 6 && pCenterX <= plat.x + plat.w + 6);
      const isDroppingThrough = (p.dropThroughTimer > 0 && (p.dropThroughPlatform === plat || (p.dropThroughPlatform && p.dropThroughPlatform.id === plat.id)));

      if (isDroppingThrough) {
        if (isCurrentPlat) {
          p.currentPlatform = null;
          p.onGround = false;
        }
        continue;
      }

      const isTouchingHeight = (Math.abs(feetY - plat.y) <= 18 || (isCurrentPlat && Math.abs(feetY - plat.y) <= 26));
      const isOnPlat = isCurrentPlat || (p.onGround && isOverPlatform && isTouchingHeight) || (isOverPlatform && isTouchingHeight && p.vy >= 0 && (!p.isJumping || p.vy > 0));

      if (isOnPlat && (!p.dropThroughTimer || p.dropThroughTimer <= 0 || (p.dropThroughPlatform !== plat && (!p.dropThroughPlatform || p.dropThroughPlatform.id !== plat.id)))) {
        // Pozycja znormalizowana wzdłuż belki: [-1, 1]
        const relX = Math.max(-1.0, Math.min(1.0, (pCenterX - platCenterX) / (plat.w * 0.5)));

        // Siła ugięcia pod ciężarem postaci
        let weight = 38.0;
        if (Math.abs(p.vx || 0) > 0.4) {
          // Rytmiczne pulsowanie kroków podczas chodu / sprintu
          weight += Math.sin(time * 16.0) * 8.5;
        }

        // Impuls z lądowania gracza
        if (p.vy > 1.2) {
          plat.vy += Math.min(6.5, p.vy * 0.65);
        }

        totalDownForce += weight;

        // Moment obrotowy przechylający platformę ku stronie, na której stoi gracz
        totalTorque += relX * 0.48;

        // Synchronizacja stóp gracza z ruchem i nachyleniem platformy
        if (p.onGround || isCurrentPlat) {
          p.currentPlatform = plat;
          const tiltOffsetY = (pCenterX - platCenterX) * Math.sin(plat.angle || 0);
          const surfaceY = plat.y + tiltOffsetY;
          p.y = surfaceY - pH;
          p.currentGroundY = surfaceY;
        }
      }
    }

    // Tłumiony oscylator sprężynowy pionowy: F = -k * dy - c * vy + F_ext
    const deltaY = plat.y - plat.baseY;
    const accelY = -plat.stiffness * deltaY - plat.damping * plat.vy + totalDownForce;
    plat.vy += accelY * dt;
    plat.y += plat.vy * dt;

    // Bezpieczne zakresy ugięcia (maks 15 px w dół, maks 4 px w górę)
    if (plat.y > plat.baseY + 15) {
      plat.y = plat.baseY + 15;
      if (plat.vy > 0) plat.vy = 0;
    } else if (plat.y < plat.baseY - 4) {
      plat.y = plat.baseY - 4;
      if (plat.vy < 0) plat.vy = 0;
    }

    // Tłumiony oscylator sprężynowy obrotowy: T = -k_ang * angle - c_ang * vAngle + T_ext
    const accelAngle = -plat.angularStiffness * (plat.angle || 0) - plat.angularDamping * (plat.vAngle || 0) + totalTorque;
    plat.vAngle = (plat.vAngle || 0) + accelAngle * dt;
    plat.angle = (plat.angle || 0) + plat.vAngle * dt;

    // Ograniczenie maksymalnego przechyłu kątowego (maks ~3.6 stopnia)
    const MAX_TILT = 0.062;
    if (plat.angle > MAX_TILT) {
      plat.angle = MAX_TILT;
      if (plat.vAngle > 0) plat.vAngle = 0;
    } else if (plat.angle < -MAX_TILT) {
      plat.angle = -MAX_TILT;
      if (plat.vAngle < 0) plat.vAngle = 0;
    }
  }
}

function getRayAABBHit(x1, y1, x2, y2, minX, minY, maxX, maxY) {
  let t0 = 0;
  let t1 = 1;
  const dx = x2 - x1;
  const dy = y2 - y1;

  if (Math.abs(dx) < 1e-6) {
    if (x1 < minX || x1 > maxX) return null;
  } else {
    let tx1 = (minX - x1) / dx;
    let tx2 = (maxX - x1) / dx;
    if (tx1 > tx2) { const tmp = tx1; tx1 = tx2; tx2 = tmp; }
    if (tx1 > t0) t0 = tx1;
    if (tx2 < t1) t1 = tx2;
    if (t0 > t1) return null;
  }

  if (Math.abs(dy) < 1e-6) {
    if (y1 < minY || y1 > maxY) return null;
  } else {
    let ty1 = (minY - y1) / dy;
    let ty2 = (maxY - y1) / dy;
    if (ty1 > ty2) { const tmp = ty1; ty1 = ty2; ty2 = tmp; }
    if (ty1 > t0) t0 = ty1;
    if (ty2 < t1) t1 = ty2;
    if (t0 > t1) return null;
  }

  if (t0 >= 0 && t0 <= 1) {
    return {
      hit: true,
      t: t0,
      x: x1 + dx * t0,
      y: y1 + dy * t0
    };
  }
  return null;
}

/**
 * Blokowanie strzałów przez wiszące platformy sufitowe (Plugin Lifecycle Hook)
 * Zatrzymuje pocisk, wyrzuca iskry i nadaje impuls kinetyczny platformie
 */
export function handleArena2BulletHit(bullet) {
  if (!bullet || bullet.isFire) return false;

  const x1 = (typeof bullet.prevX === 'number') ? bullet.prevX : bullet.x;
  const y1 = (typeof bullet.prevY === 'number') ? bullet.prevY : bullet.y;
  const x2 = bullet.x;
  const y2 = bullet.y;

  // 0. Interaktywny zawor awaryjnego zrzutu na center_hub
  if (ARENA_2_VALVE.state === 'READY' && ACID_SURGE_SYSTEM.state === 'CALM') {
    const vMinX = Math.min(x1, x2);
    const vMaxX = Math.max(x1, x2);
    const vMinY = Math.min(y1, y2);
    const vMaxY = Math.max(y1, y2);
    if (vMaxX >= ARENA_2_VALVE.x && vMinX <= ARENA_2_VALVE.x + ARENA_2_VALVE.w &&
        vMaxY >= ARENA_2_VALVE.y && vMinY <= ARENA_2_VALVE.y + ARENA_2_VALVE.h) {
      const vHit = getRayAABBHit(
        x1, y1, x2, y2,
        ARENA_2_VALVE.x, ARENA_2_VALVE.y,
        ARENA_2_VALVE.x + ARENA_2_VALVE.w, ARENA_2_VALVE.y + ARENA_2_VALVE.h
      );
      if (vHit) {
        const dmg = (typeof bullet.damage === 'number' && bullet.damage > 0) ? bullet.damage : 20;
        damageArena2Valve(dmg, vHit.x, vHit.y);
        return true;
      }
    }
  }

  const pipes = getActiveHangingPipes();

  for (let i = 0; i < pipes.length; i++) {
    const plat = pipes[i];
    const pw = plat.w || 550;
    const ph = plat.h || 16;
    const angle = plat.angle || 0;
    const cx = plat.x + pw * 0.5;
    const cy = plat.y + ph * 0.5;
    const tiltMargin = (pw * 0.5) * Math.abs(Math.sin(angle));
    const minX = plat.x - 2;
    const maxX = plat.x + pw + 2;
    const minY = plat.y - tiltMargin - 4;
    const maxY = plat.y + ph + tiltMargin + 4;

    const rayMinX = Math.min(x1, x2);
    const rayMaxX = Math.max(x1, x2);
    const rayMinY = Math.min(y1, y2);
    const rayMaxY = Math.max(y1, y2);
    if (rayMaxX < minX || rayMinX > maxX || rayMaxY < minY || rayMinY > maxY) {
      continue;
    }

    let hit = null;
    if (Math.abs(angle) > 0.005) {
      const cosA = Math.cos(-angle);
      const sinA = Math.sin(-angle);
      const lx1 = (x1 - cx) * cosA - (y1 - cy) * sinA;
      const ly1 = (x1 - cx) * sinA + (y1 - cy) * cosA;
      const lx2 = (x2 - cx) * cosA - (y2 - cy) * sinA;
      const ly2 = (x2 - cx) * sinA + (y2 - cy) * cosA;
      const localHit = getRayAABBHit(lx1, ly1, lx2, ly2, -pw * 0.5 - 2, -ph * 0.5 - 3, pw * 0.5 + 2, ph * 0.5 + 3);
      if (localHit) {
        const cosB = Math.cos(angle);
        const sinB = Math.sin(angle);
        hit = {
          hit: true,
          t: localHit.t,
          x: cx + localHit.x * cosB - localHit.y * sinB,
          y: cy + localHit.x * sinB + localHit.y * cosB
        };
      }
    } else {
      hit = getRayAABBHit(x1, y1, x2, y2, minX, minY, maxX, maxY);
    }

    if (hit) {
      const hitX = hit.x;
      const hitY = hit.y;

      // 1. Spawnowanie iskier rykoszetu
      spawnCeilingPipeSparks(hitX, hitY, bullet.vx || 0, bullet.vy || 0);

      // 2. Fizyczny impuls kinetyczny przekazany wiszącej belce
      const bulletVy = bullet.vy || 0;
      plat.vy += Math.max(-1.5, Math.min(3.5, bulletVy * 0.15 + 1.0));
      const relX = (hitX - cx) / (pw * 0.5);
      plat.vAngle += relX * 0.04;

      return true; // Pocisk ZABLOKOWANY!
    }
  }

  return false;
}

// =========================================================================
// 10. ETAP 4: ZAWOR ZRZUTU, CIAG TURBINY, GEJZERY PARY I PULE BEZALOKACYJNE
// =========================================================================

const NEAR_STEAM_POOL_SIZE = 28;
export const _nearSurfaceSteamPool = [];
for (let i = 0; i < NEAR_STEAM_POOL_SIZE; i++) {
  _nearSurfaceSteamPool.push({ active: false, x: 0, y: 0, vx: 0, vy: 0, r: 5, maxR: 15, life: 0, maxLife: 0.45, alpha: 0.42 });
}

const VALVE_FX_POOL_SIZE = 24;
export const _valveFxPool = [];
for (let i = 0; i < VALVE_FX_POOL_SIZE; i++) {
  _valveFxPool.push({ active: false, kind: 0, x: 0, y: 0, vx: 0, vy: 0, r: 2.5, maxR: 16, life: 0, maxLife: 0.4, color: '#facc15' });
}

const GEYSER_STEAM_POOL_SIZE = 36;
export const _geyserSteamPool = [];
for (let i = 0; i < GEYSER_STEAM_POOL_SIZE; i++) {
  _geyserSteamPool.push({ active: false, x: 0, y: 0, vx: 0, vy: 0, r: 7, maxR: 22, life: 0, maxLife: 0.42 });
}



let _nearSteamNextIdx = 0;
let _nearSteamSpawnCd = 0;
let _valveFxNextIdx = 0;
let _geyserSteamNextIdx = 0;
let _geyserEmitCd = 0;

const _airflowScratch = {
  active: false,
  type: 'NONE',
  ax: 0,
  ay: 0,
  impulseVx: 0,
  impulseVy: 0,
  gravityScale: 1.0,
  maxUpSpeed: 0,
  geyserTriggered: false
};

const _hazardEscapeScratch = {
  active: false,
  surgeState: 'CALM',
  currentY: 2160,
  peakY: 1480,
  turbineActive: false,
  turbineMinX: ARENA_2_TURBINE_ZONE.minX,
  turbineMaxX: ARENA_2_TURBINE_ZONE.maxX,
  turbineCenterX: ARENA_2_TURBINE_ZONE.centerX,
  leftGeyserActive: false,
  leftGeyserX: ARENA_2_STEAM_VENTS[0] ? ARENA_2_STEAM_VENTS[0].x : 820,
  leftGeyserY: ARENA_2_STEAM_VENTS[0] ? ARENA_2_STEAM_VENTS[0].y : 1720,
  rightGeyserActive: false,
  rightGeyserX: ARENA_2_STEAM_VENTS[1] ? ARENA_2_STEAM_VENTS[1].x : 3250,
  rightGeyserY: ARENA_2_STEAM_VENTS[1] ? ARENA_2_STEAM_VENTS[1].y : 1720,
  safeLedgeLeftX: 760,
  safeLedgeLeftY: 980,
  safeLedgeCenterX: 2040,
  safeLedgeCenterY: 1360,
  safeLedgeRightX: 3280,
  safeLedgeRightY: 1000
};

function spawnNearSurfaceSteam(x, y, vxScale = 0) {
  const slot = _nearSurfaceSteamPool[_nearSteamNextIdx];
  _nearSteamNextIdx = (_nearSteamNextIdx + 1) % NEAR_STEAM_POOL_SIZE;
  slot.active = true;
  slot.x = x + (Math.random() - 0.5) * 20;
  slot.y = y - 2;
  slot.vx = vxScale * 0.15 + (Math.random() - 0.5) * 0.9;
  slot.vy = -1.2 - Math.random() * 1.3;
  slot.r = 4.0 + Math.random() * 3.0;
  slot.maxR = 13.0 + Math.random() * 6.0;
  slot.life = 0;
  slot.maxLife = 0.36 + Math.random() * 0.22;
  slot.alpha = 0.36 + Math.random() * 0.14;
}

function spawnValveFx(kind, x, y, vx, vy, maxLife, color) {
  const slot = _valveFxPool[_valveFxNextIdx];
  _valveFxNextIdx = (_valveFxNextIdx + 1) % VALVE_FX_POOL_SIZE;
  slot.active = true;
  slot.kind = kind;
  slot.x = x;
  slot.y = y;
  slot.vx = vx;
  slot.vy = vy;
  slot.r = kind === 1 ? 5.5 : 2.4;
  slot.maxR = kind === 1 ? 19.0 : 2.6;
  slot.life = 0;
  slot.maxLife = maxLife;
  slot.color = color;
}

function spawnGeyserSteamPuff(x, y, vyScale = 1.0) {
  const slot = _geyserSteamPool[_geyserSteamNextIdx];
  _geyserSteamNextIdx = (_geyserSteamNextIdx + 1) % GEYSER_STEAM_POOL_SIZE;
  slot.active = true;
  slot.x = x + (Math.random() - 0.5) * 22;
  slot.y = y - 4;
  slot.vx = (Math.random() - 0.5) * 1.4;
  slot.vy = (-5.5 - Math.random() * 4.5) * vyScale;
  slot.r = 6.0 + Math.random() * 4.0;
  slot.maxR = 18.0 + Math.random() * 8.0;
  slot.life = 0;
  slot.maxLife = 0.34 + Math.random() * 0.18;
}

export function isDockSteamGeyserActive(vent) {
  if (!vent) return false;
  const st = ACID_SURGE_SYSTEM.state;
  if (st !== 'WARNING' && st !== 'RISING') return false;
  return ACID_SURGE_SYSTEM.currentY > (vent.y + 8);
}

export function triggerArena2EmergencyValve() {
  ARENA_2_VALVE.state = 'TRIGGERED';
  ARENA_2_VALVE.hp = 0;
  ARENA_2_VALVE.hitFlashTimer = 0.25;
  ARENA_2_VALVE.wheelSpinVel = 24.0;

  for (let i = 0; i < 10; i++) {
    const ang = -Math.PI * 0.5 + (Math.random() - 0.5) * 1.8;
    const spd = 2.6 + Math.random() * 4.2;
    spawnValveFx(0, ARENA_2_VALVE.cx, ARENA_2_VALVE.cy - 6, Math.cos(ang) * spd, Math.sin(ang) * spd, 0.38, i % 2 === 0 ? '#facc15' : '#fb923c');
  }
  for (let i = 0; i < 8; i++) {
    spawnValveFx(1, ARENA_2_VALVE.cx + (Math.random() - 0.5) * 14, ARENA_2_VALVE.cy - 14, (Math.random() - 0.5) * 2.2, -2.5 - Math.random() * 2.2, 0.55, i % 2 === 0 ? '#4ade80' : '#86efac');
  }

  if (ACID_SURGE_SYSTEM.state === 'CALM') {
    ACID_SURGE_SYSTEM.state = 'WARNING';
    ACID_SURGE_SYSTEM.timer = ACID_SURGE_SYSTEM.durations.warning;
    playAcidSurgeSiren();
    if (typeof triggerScreenShake === 'function') {
      triggerScreenShake(5);
    }
  }
}

export function damageArena2Valve(dmg, hitX, hitY) {
  if (ARENA_2_VALVE.state !== 'READY' || ACID_SURGE_SYSTEM.state !== 'CALM') return false;
  const amount = Math.max(1, Number(dmg) || 0);
  ARENA_2_VALVE.hp = Math.max(0, ARENA_2_VALVE.hp - amount);
  ARENA_2_VALVE.hitFlashTimer = 0.14;
  ARENA_2_VALVE.wheelSpinVel += 12.0;

  const sx = typeof hitX === 'number' ? hitX : ARENA_2_VALVE.cx;
  const sy = typeof hitY === 'number' ? hitY : ARENA_2_VALVE.cy;
  for (let i = 0; i < 5; i++) {
    spawnValveFx(0, sx, sy, (Math.random() - 0.5) * 5.0, -1.5 - Math.random() * 3.5, 0.28, '#facc15');
  }

  if (ARENA_2_VALVE.hp <= 0) {
    triggerArena2EmergencyValve();
  }
  return true;
}

export function handleArena2Explosion(expX, expY, radius) {
  const rad = radius || 140;
  let handled = false;

  if (ARENA_2_VALVE.state === 'READY' && ACID_SURGE_SYSTEM.state === 'CALM') {
    const distV = Math.hypot(expX - ARENA_2_VALVE.cx, expY - ARENA_2_VALVE.cy);
    if (distV <= rad + 28) {
      const dmg = Math.max(35, Math.round(90 * (1 - distV / (rad + 40))));
      damageArena2Valve(dmg, ARENA_2_VALVE.cx, ARENA_2_VALVE.cy);
      handled = true;
    }
  }

  const pipes = getActiveHangingPipes();
  for (let i = 0; i < pipes.length; i++) {
    const p = pipes[i];
    if (p && p.hangingPhysics) {
      const cx = p.x + p.w * 0.5;
      const cy = p.y;
      const dist = Math.hypot(expX - cx, expY - cy);
      if (dist < rad + 120) {
        const power = Math.max(0, 1 - dist / (rad + 120));
        p.vy += (expY > cy ? -1 : 1) * power * 4.5;
        p.vAngle += (expX < cx ? 1 : -1) * power * 0.04;
      }
    }
  }
  return handled;
}

export function getArena2AirflowImpulse(entity, outImpulse) {
  const out = outImpulse || _airflowScratch;
  out.active = false;
  out.type = 'NONE';
  out.ax = 0;
  out.ay = 0;
  out.impulseVx = 0;
  out.impulseVy = 0;
  out.gravityScale = 1.0;
  out.maxUpSpeed = 0;
  out.geyserTriggered = false;

  if (!entity || entity.isDead || entity.isAcidDying || (entity.acidDeath && entity.acidDeath.active)) {
    return out;
  }

  const ew = entity.w || 24;
  const eh = entity.h || 70;
  const cx = entity.x + ew * 0.5;
  const feetY = (entity.origin === 'bottom') ? entity.y : (entity.y + eh);

  // 1. Gejzery pary na dolnych dokach
  for (let i = 0; i < ARENA_2_STEAM_VENTS.length; i++) {
    const vent = ARENA_2_STEAM_VENTS[i];
    if (!isDockSteamGeyserActive(vent)) continue;
    if (Math.abs(cx - vent.x) <= 38 && feetY >= vent.y - 150 && feetY <= vent.y + 24) {
      if (!entity._arena2GeyserCdTimer || entity._arena2GeyserCdTimer <= 0) {
        out.active = true;
        out.type = 'GEYSER';
        out.geyserTriggered = true;
        out.impulseVy = (typeof vent.impulseVy === 'number') ? vent.impulseVy : -17.2;
        out.impulseVx = (typeof vent.impulseVx === 'number') ? vent.impulseVx : (vent.dirX || (vent.x < 2000 ? 1 : -1)) * 5.8;
        return out;
      }
    }
  }

  // 2. Pionowy komin wywiewu cisnieniowego na Glownej Estakadzie (X = 1920..2160, Y = 580..1360)
  const st = ACID_SURGE_SYSTEM.state;
  const turbineActive = (st === 'WARNING' || st === 'RISING' || st === 'FLOODED');
  if (turbineActive && cx >= ARENA_2_TURBINE_ZONE.minX && cx <= ARENA_2_TURBINE_ZONE.maxX &&
      feetY <= ARENA_2_TURBINE_ZONE.bottomY && feetY >= ARENA_2_TURBINE_ZONE.topY) {
    if (entity.isCrouching || entity.isProne || (entity.dropThroughTimer > 0 && feetY <= 680)) {
      return out;
    }
    const heightSpan = ARENA_2_TURBINE_ZONE.taperY - ARENA_2_TURBINE_ZONE.topY;
    const heightFactor = feetY >= ARENA_2_TURBINE_ZONE.taperY
      ? 1.0
      : Math.max(0.0, (feetY - ARENA_2_TURBINE_ZONE.topY) / heightSpan);
    const edgeFactor = Math.max(0.45, 1.0 - Math.abs(cx - ARENA_2_TURBINE_ZONE.centerX) / 220);
    const strength = heightFactor * edgeFactor;
    if (strength > 0.02) {
      out.active = true;
      out.type = 'TURBINE';
      out.gravityScale = 1.0 - 0.85 * strength;
      out.ay = -0.62 * strength;
      out.maxUpSpeed = -6.8 * Math.max(0.35, strength);
      return out;
    }
  }

  return out;
}

export function applyArena2AirflowForces(entity, dt = 1 / 60) {
  if (!entity || entity.isDead || entity.isRemote) return false;
  const safeDt = (typeof dt === 'number' && dt > 0) ? dt : (1 / 60);
  const frameScale = safeDt * 60;

  if (entity._arena2GeyserCdTimer > 0) {
    entity._arena2GeyserCdTimer = Math.max(0, entity._arena2GeyserCdTimer - safeDt);
  }

  const imp = getArena2AirflowImpulse(entity, _airflowScratch);
  if (!imp.active) return false;

  if (imp.type === 'GEYSER' && imp.geyserTriggered) {
    entity.vy = Math.min(entity.vy || 0, imp.impulseVy);
    const dir = imp.impulseVx >= 0 ? 1 : -1;
    if (dir > 0) entity.vx = Math.max(entity.vx || 0, imp.impulseVx);
    else entity.vx = Math.min(entity.vx || 0, imp.impulseVx);
    entity.airVx = entity.vx;
    const ventY = (ARENA_2_STEAM_VENTS[0] && ARENA_2_STEAM_VENTS[0].y) || 1720;
    entity.y = Math.min(entity.y, ventY - (entity.h || 70) - 4);
    entity.onGround = false;
    entity.isJumping = true;
    entity.currentPlatform = null;
    entity.currentGroundY = null;
    entity._arena2GeyserCdTimer = 0.45;
    const cx = entity.x + (entity.w || 24) * 0.5;
    for (let i = 0; i < 6; i++) {
      spawnGeyserSteamPuff(cx, ventY, 1.35);
    }
    return true;
  }

  if (imp.type === 'TURBINE') {
    if (entity.rocketBoots && entity.rocketBoots.dashing && entity.rocketBoots.dashType === 'AIR') {
      return false;
    }
    const gravComp = 0.38 * (1.0 - imp.gravityScale) * frameScale;
    const lift = imp.ay * frameScale;
    let nextVy = (entity.vy || 0) - gravComp + lift;
    if (nextVy < imp.maxUpSpeed) {
      nextVy = Math.min(entity.vy || 0, imp.maxUpSpeed);
    }
    entity.vy = nextVy;
    if (entity.vy < -0.5 && entity.onGround) {
      entity.y -= 2;
      entity.onGround = false;
      entity.isJumping = true;
      entity.currentPlatform = null;
      entity.currentGroundY = null;
    } else if (!entity.onGround && entity.vy < -0.2) {
      entity.isJumping = true;
    }
    return true;
  }

  return false;
}

export function getArena2HazardEscapeState(outState) {
  const out = outState || _hazardEscapeScratch;
  const st = ACID_SURGE_SYSTEM.state;
  const active = (st === 'WARNING' || st === 'RISING' || st === 'FLOODED');
  out.active = active;
  out.surgeState = st;
  out.currentY = ACID_SURGE_SYSTEM.currentY;
  out.peakY = ACID_SURGE_SYSTEM.peakY;
  out.turbineActive = active;
  out.turbineMinX = ARENA_2_TURBINE_ZONE.minX;
  out.turbineMaxX = ARENA_2_TURBINE_ZONE.maxX;
  out.turbineCenterX = ARENA_2_TURBINE_ZONE.centerX;
  out.leftGeyserActive = isDockSteamGeyserActive(ARENA_2_STEAM_VENTS[0]);
  out.rightGeyserActive = isDockSteamGeyserActive(ARENA_2_STEAM_VENTS[1]);
  return out;
}

function updateArena2Subsystems(dt, players) {
  const st = ACID_SURGE_SYSTEM.state;

  // 1. Plynna animacja zasuw sluz, turbiny i wiru odplywu
  const targetSluice = (st === 'WARNING' || st === 'RISING' || st === 'FLOODED') ? 1.0 : 0.0;
  const sluiceStep = 2.8 * dt;
  if (ACID_SURGE_SYSTEM.sluiceOpen < targetSluice) {
    ACID_SURGE_SYSTEM.sluiceOpen = Math.min(targetSluice, ACID_SURGE_SYSTEM.sluiceOpen + sluiceStep);
  } else if (ACID_SURGE_SYSTEM.sluiceOpen > targetSluice) {
    ACID_SURGE_SYSTEM.sluiceOpen = Math.max(targetSluice, ACID_SURGE_SYSTEM.sluiceOpen - sluiceStep);
  }

  const targetStream = st === 'WARNING'
    ? 0.78 * ACID_SURGE_SYSTEM.sluiceOpen
    : ((st === 'RISING' || st === 'FLOODED') ? ACID_SURGE_SYSTEM.sluiceOpen : 0.0);
  const streamStep = 3.2 * dt;
  if (ACID_SURGE_SYSTEM.sluiceStreamIntensity < targetStream) {
    ACID_SURGE_SYSTEM.sluiceStreamIntensity = Math.min(targetStream, ACID_SURGE_SYSTEM.sluiceStreamIntensity + streamStep);
  } else {
    ACID_SURGE_SYSTEM.sluiceStreamIntensity = Math.max(targetStream, ACID_SURGE_SYSTEM.sluiceStreamIntensity - streamStep);
  }

  const targetVortex = (st === 'DRAINING') ? 1.0 : 0.0;
  const vortexStep = 3.5 * dt;
  if (ACID_SURGE_SYSTEM.vortexIntensity < targetVortex) {
    ACID_SURGE_SYSTEM.vortexIntensity = Math.min(targetVortex, ACID_SURGE_SYSTEM.vortexIntensity + vortexStep);
  } else {
    ACID_SURGE_SYSTEM.vortexIntensity = Math.max(targetVortex, ACID_SURGE_SYSTEM.vortexIntensity - vortexStep);
  }

  const targetTurbine = (st === 'WARNING' || st === 'RISING' || st === 'FLOODED') ? 1.0 : 0.0;
  const turbStep = 2.2 * dt;
  if (ACID_SURGE_SYSTEM.turbinePower < targetTurbine) {
    ACID_SURGE_SYSTEM.turbinePower = Math.min(targetTurbine, ACID_SURGE_SYSTEM.turbinePower + turbStep);
  } else {
    ACID_SURGE_SYSTEM.turbinePower = Math.max(targetTurbine, ACID_SURGE_SYSTEM.turbinePower - turbStep);
  }
  ACID_SURGE_SYSTEM.turbineSpeed = 0.45 + ACID_SURGE_SYSTEM.turbinePower * 3.35;
  ACID_SURGE_SYSTEM.turbineAngle = (ACID_SURGE_SYSTEM.turbineAngle + ACID_SURGE_SYSTEM.turbineSpeed * dt) % (Math.PI * 2);

  // 2. Zawor awaryjny (chlodzenie i obracanie kola)
  if (ARENA_2_VALVE.hitFlashTimer > 0) {
    ARENA_2_VALVE.hitFlashTimer = Math.max(0, ARENA_2_VALVE.hitFlashTimer - dt);
  }
  ARENA_2_VALVE.wheelAngle += ARENA_2_VALVE.wheelSpinVel * dt;
  ARENA_2_VALVE.wheelSpinVel *= Math.max(0, 1.0 - dt * 5.0);
  if (ARENA_2_VALVE.state === 'TRIGGERED' && st === 'CALM') {
    ARENA_2_VALVE.state = 'COOLDOWN';
    ARENA_2_VALVE.cooldownTimer = ARENA_2_VALVE.cooldownDuration;
  } else if (ARENA_2_VALVE.state === 'COOLDOWN') {
    ARENA_2_VALVE.cooldownTimer = Math.max(0, ARENA_2_VALVE.cooldownTimer - dt);
    if (ARENA_2_VALVE.cooldownTimer <= 0) {
      ARENA_2_VALVE.state = 'READY';
      ARENA_2_VALVE.hp = ARENA_2_VALVE.maxHp;
    }
  }

  // 3. Opary/syk pary przy ruchu lub locie jetpackiem do ~90 px nad tafla kwasu
  _nearSteamSpawnCd = Math.max(0, _nearSteamSpawnCd - dt);
  if (Array.isArray(players) && _nearSteamSpawnCd <= 0) {
    const acidY = ACID_SURGE_SYSTEM.currentY;
    for (let i = 0; i < players.length; i++) {
      const p = players[i];
      if (!p || p.isDead || p.isAcidDying || (p.acidDeath && p.acidDeath.active)) continue;
      const feetY = (p.origin === 'bottom') ? p.y : (p.y + (p.h || 70));
      const distAbove = acidY - feetY;
      if (distAbove > -10 && distAbove <= 90) {
        const movingOrJet = p.isJetpacking || Math.abs(p.vx || 0) > 0.6 || Math.abs(p.vy || 0) > 0.6;
        if (movingOrJet) {
          spawnNearSurfaceSteam(p.x + (p.w || 24) * 0.5, acidY, p.vx || 0);
          _nearSteamSpawnCd = 0.05;
          break;
        }
      }
    }
  }

  for (let i = 0; i < NEAR_STEAM_POOL_SIZE; i++) {
    const s = _nearSurfaceSteamPool[i];
    if (!s.active) continue;
    s.life += dt;
    if (s.life >= s.maxLife) {
      s.active = false;
      continue;
    }
    s.x += s.vx;
    s.y += s.vy;
    s.vy *= 0.96;
    const prog = s.life / s.maxLife;
    s.r += (s.maxR - s.r) * 0.08;
    s.alpha = (1.0 - prog) * 0.42;
  }

  // 4. Pula iskier/pary zaworu
  for (let i = 0; i < VALVE_FX_POOL_SIZE; i++) {
    const fx = _valveFxPool[i];
    if (!fx.active) continue;
    fx.life += dt;
    if (fx.life >= fx.maxLife) {
      fx.active = false;
      continue;
    }
    fx.x += fx.vx;
    fx.y += fx.vy;
    if (fx.kind === 0) fx.vy += 0.28;
    else fx.r += (fx.maxR - fx.r) * 0.1;
  }

  // 5. Pula gejzerow pary na dolnych dokach
  _geyserEmitCd = Math.max(0, _geyserEmitCd - dt);
  if (_geyserEmitCd <= 0) {
    let emitted = false;
    for (let v = 0; v < ARENA_2_STEAM_VENTS.length; v++) {
      const vent = ARENA_2_STEAM_VENTS[v];
      if (isDockSteamGeyserActive(vent)) {
        spawnGeyserSteamPuff(vent.x, vent.y, 1.0);
        emitted = true;
      }
    }
    if (emitted) _geyserEmitCd = 0.045;
  }

  for (let i = 0; i < GEYSER_STEAM_POOL_SIZE; i++) {
    const g = _geyserSteamPool[i];
    if (!g.active) continue;
    g.life += dt;
    if (g.life >= g.maxLife) {
      g.active = false;
      continue;
    }
    g.x += g.vx;
    g.y += g.vy;
    g.vy *= 0.95;
    g.r += (g.maxR - g.r) * 0.10;
  }
}

export function resetArena2State() {
  ACID_SURGE_SYSTEM.state = 'CALM';
  ACID_SURGE_SYSTEM.timer = ACID_SURGE_SYSTEM.durations.calm;
  ACID_SURGE_SYSTEM.currentY = ACID_SURGE_SYSTEM.baseY;
  ACID_SURGE_SYSTEM.sluiceOpen = 0;
  ACID_SURGE_SYSTEM.sluiceStreamIntensity = 0;
  ACID_SURGE_SYSTEM.vortexIntensity = 0;
  ACID_SURGE_SYSTEM.turbinePower = 0;
  ACID_SURGE_SYSTEM.turbineSpeed = 0.45;

  ARENA_2_CONFIG.hazardZoneY = ACID_SURGE_SYSTEM.baseY;
  ARENA_2_CONFIG.abyssDeathY = ACID_SURGE_SYSTEM.baseY + 100;

  ARENA_2_VALVE.hp = ARENA_2_VALVE.maxHp;
  ARENA_2_VALVE.state = 'READY';
  ARENA_2_VALVE.cooldownTimer = 0;
  ARENA_2_VALVE.hitFlashTimer = 0;
  ARENA_2_VALVE.wheelAngle = 0;
  ARENA_2_VALVE.wheelSpinVel = 0;

  _nearSteamSpawnCd = 0;
  _geyserEmitCd = 0;
  for (let i = 0; i < NEAR_STEAM_POOL_SIZE; i++) _nearSurfaceSteamPool[i].active = false;
  for (let i = 0; i < VALVE_FX_POOL_SIZE; i++) _valveFxPool[i].active = false;
  for (let i = 0; i < GEYSER_STEAM_POOL_SIZE; i++) _geyserSteamPool[i].active = false;
}

