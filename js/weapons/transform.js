// =========================================================================
// WEAPONS/TRANSFORM.JS - KATALOG BRONI, AMUNICJA I KINEMATYKA TRZYMANIA BRONI
// Wydzielony moduł z js/weapons.js
// =========================================================================

import { WEAPON_CONFIG } from '../config.js';
import { spawnDroppedMagazine } from '../particles.js';
import { getArmAnglesForTarget } from '../player/ik.js';
import { playSound } from '../audio/index.js';
import { applyWeaponWallPullback } from './muzzleOcclusion.js';
import { getPlayerColliderHeight, getProneSlopeTransformPivot, rotatePointAroundPivot, applySlopeAwareWeaponPullback, projectMuzzleToWorldOnSlope } from '../player/postureClearance.js';
const _wallPullScratch = { pivotX: 0, pivotY: 0, angle: 0, pullback: 0, tuckAngle: 0, blocked: false };
const _proneSlopePivot = { active: false, angle: 0, pivotX: 0, pivotY: 0, cos: 1, sin: 0 };
const _proneAimScratch = { x: 0, y: 0 };
const _shoulderScratch = { rightShoulderX: 0, rightShoulderY: 0, leftShoulderX: 0, leftShoulderY: 0, shoulderX: 0, shoulderY: 0, hipX: 0, hipY: 0, charFacing: 1 };
const _minigunPivotScratch = { angle: 0, pivotX: 0, pivotY: 0, directAngle: 0 };
const _holdScratch = { pivotX: 0, pivotY: 0, angle: 0, charFacing: 1, nominalPivotX: 0, nominalPivotY: 0, nominalAngle: 0, wallPullback: 0, wallTuckAngle: 0, wallBlocked: false, hipX: 0, hipY: 0, torsoTilt: 0, rightShoulderX: 0, rightShoulderY: 0, shoulderPocketX: 0, shoulderPocketY: 0, aimX: 0, aimY: 0, weight: 0, kickback: 0, muzzleRise: 0, rightHandTarget: { x: 0, y: 0 }, leftHandTarget: { x: 0, y: 0 }, leftHandLocal: { x: 0, y: 0 }, barrelLen: 20, barrelOffsetY: 0, chuteOffsetX: 14.71, chuteOffsetY: 10.63, bladeTip: { x: 0, y: 0 }, bladeHilt: { x: 0, y: 0 }, isMagInGun: true, heldMag: false, boltOffset: 0, cylinderSwing: 0, breakAngle: 0, isTwoHandedHandgun: false, straightArms: false };
const _muzzleScratch = { muzzleX: 0, muzzleY: 0, nominalMuzzleX: 0, nominalMuzzleY: 0, nominalBarrelAngle: 0, shoulderX: 0, shoulderY: 0, aimAngle: 0, barrelAngle: 0, charFacing: 1, barrelLen: 20, barrelOffsetY: 0, aimX: 0, aimY: 0, gunPivotX: 0, gunPivotY: 0 };

export const WEAPONS = {
  AK47: {
    id: 'AK47',
    name: 'AK-47',
    auto: true,             // Ciągły ogień przy trzymaniu LPM / drążka
    fireRate: 6,            // Strzał co 6 klatek (~10 strz./s przy 60 FPS)
    damage: 13,
    bulletSpeed: 39,
    spread: 0.042,          // Bazowy rozrzut w radianach
    crouchSpreadMult: 0.55, // Redukcja rozrzutu w kucaniu (-45%)
    recoil: 0.65,           // Siła odrzutu wizualnego
    crouchRecoilMult: 0.45,
    muzzleRise: 0.045,      // Podrzut lufy w górę na strzał (rad)
    kickbackDistance: 2.8,  // Cofnięcie samej broni w tył (px)
    bodyPush: 0.032,        // Subtelne wytrącenie z równowagi żywej postaci
    ragdollPushMult: 0.85,  // Standardowy, realistyczny impuls śmierci
    pellets: 1,
    bulletColor: '#facc15',
    gravity: 0.045,         // Subtelny opad balistyczny na dalekim dystansie
    drag: 0.994,            // Aerodynamiczne tarcie powietrza 7.62x39mm
    maxPierces: 0,          // Amunicja karabinowa zatrzymuje się w celu
    magSize: WEAPON_CONFIG.AK47.magSize,
    currentAmmo: WEAPON_CONFIG.AK47.currentAmmo,
    reserveAmmo: WEAPON_CONFIG.AK47.reserveAmmo,
    reloadTime: WEAPON_CONFIG.AK47.reloadTime,
    reloadDuration: Math.round(WEAPON_CONFIG.AK47.reloadTime * 60)
  },
  SHOTGUN: {
    id: 'SHOTGUN',
    name: 'SHOTGUN',
    auto: false,            // Semi-auto
    fireRate: 35,           // Odstęp między wystrzałami
    damage: 9,              // Obrażenia na pojedynczy śrut
    bulletSpeed: 32,
    spread: 0.165,          // Stożek śrutu
    crouchSpreadMult: 0.65,
    recoil: 2.5,            // Silny odrzut wizualny
    crouchRecoilMult: 0.42,
    muzzleRise: 0.185,      // Skok lufy ku górze (rad)
    kickbackDistance: 5.8,  // Silne cofnięcie broni ku barkowi
    bodyPush: 0.095,        // Silny odrzut kinetyczny żywej postaci od każdego śrutu
    ragdollPushMult: 2.20,  // Potężne katapultowanie bezwładnego ciała w tył
    pellets: 6,
    bulletColor: '#fb923c',
    gravity: 0.110,         // Wyraźny opad ciężkich ołowianych śrucin
    drag: 0.978,            // Wysoki opór powietrza dla śrutu (drastyczny spadek zasięgu)
    maxPierces: 0,
    magSize: WEAPON_CONFIG.SHOTGUN.magSize,
    currentAmmo: WEAPON_CONFIG.SHOTGUN.currentAmmo,
    reserveAmmo: WEAPON_CONFIG.SHOTGUN.reserveAmmo,
    reloadTime: WEAPON_CONFIG.SHOTGUN.reloadTime,
    reloadDuration: Math.round(WEAPON_CONFIG.SHOTGUN.reloadTime * 60)
  },
  SNIPER: {
    id: 'SNIPER',
    name: 'Barrett .50',
    auto: false,            // Semi-auto precyzyjna snajperka
    fireRate: 68,           // Cooldown klatek (~1.13s między strzałami)
    cooldown: 68,
    damage: 90,             // Potężne obrażenia .50 BMG
    bulletSpeed: 78.0,      // Ponaddźwiękowa balistyka w stylu Soldat
    spread: 0.003,          // Bezwzględna precyzja
    crouchSpreadMult: 0.35, // Niemal zero rozrzutu w przysiadzie / leżeniu
    recoil: 4.8,            // Silny wizualny odrzut
    crouchRecoilMult: 0.40,
    recoilImpulse: 4.8,     // Fizyczny odrzut gracza w tył
    screenShake: 12,        // Wstrząs ekranu przy wystrzale
    muzzleRise: 0.22,       // Podrzut lufy
    kickbackDistance: 7.8,  // Silne cofnięcie broni
    bodyPush: 0.22,         // Odrzut trafionego przeciwnika
    ragdollPushMult: 3.5,   // Katapultowanie zwłok
    pellets: 1,
    bulletColor: '#38bdf8', // Lśniący błękitno-biały pocisk smugowy
    gravity: 0.015,         // Ponaddźwiękowa, płaska trajektoria Barrett .50 BMG
    drag: 0.998,            // Znikomy opór aerodynamiczny dla ciężkiego pocisku .50
    maxPierces: 2,          // Przebija do 2 ciał (trafia łącznie do 3 postaci - collateral do 3 fragów!)
    fleshDrag: 0.78,        // Zachowuje 78% prędkości po przebiciu tkanki/kości
    fleshDamageMult: 0.75,  // 75% siły kinetycznej na kolejny cel w linii
    magSize: WEAPON_CONFIG.SNIPER.magSize,
    currentAmmo: WEAPON_CONFIG.SNIPER.currentAmmo,
    reserveAmmo: WEAPON_CONFIG.SNIPER.reserveAmmo,
    reloadTime: WEAPON_CONFIG.SNIPER.reloadTime,
    reloadDuration: Math.round(WEAPON_CONFIG.SNIPER.reloadTime * 60)
  },
  FLAMETHROWER: {
    id: 'FLAMETHROWER',
    name: 'MIOTACZ OGNIA',
    fullName: 'Miotacz Ognia M2 Vulcan',
    category: 'PRIMARY',
    auto: true,             // Ciągły strumień ognia przy trzymaniu spustu
    fireRate: 2,            // Strumień wypływający co 2 klatki (~30 klatek ognia / s)
    damage: 4,              // Ciągłe obrażenia bezpośrednie + DoT podpalenia
    bulletSpeed: 19.5,      // Prędkość wylotowa ciekłego napalmu
    spread: 0.055,          // Stożek rozproszenia płomieni
    crouchSpreadMult: 0.70,
    recoil: 0.25,           // Równomierny, pulsujący odrzut ciśnieniowy
    crouchRecoilMult: 0.50,
    recoilImpulse: 0.15,
    screenShake: 1.2,
    muzzleRise: 0.04,
    kickbackDistance: 1.2,
    bodyPush: 0.04,
    ragdollPushMult: 1.2,
    pellets: 1,
    bulletColor: '#f97316',
    isFlamethrower: true,
    gravity: 0.145,         // Wyraźny łuk grawitacyjny opadania strumienia cieczy
    drag: 0.985,
    maxPierces: 0,
    magSize: WEAPON_CONFIG?.FLAMETHROWER?.magSize ?? 100,
    currentAmmo: WEAPON_CONFIG?.FLAMETHROWER?.currentAmmo ?? 100,
    reserveAmmo: WEAPON_CONFIG?.FLAMETHROWER?.reserveAmmo ?? 200,
    reloadTime: WEAPON_CONFIG?.FLAMETHROWER?.reloadTime ?? 2.6,
    reloadDuration: Math.round((WEAPON_CONFIG?.FLAMETHROWER?.reloadTime ?? 2.6) * 60)
  },
  MINIGUN: {
    id: 'MINIGUN',
    name: 'M134 MINIGUN',
    fullName: 'Ciezki Karabin Maszynowy M134 Vulcan',
    category: 'PRIMARY',
    auto: true,
    fireRate: 3,            // ~20 strzalow / s przy 60 FPS
    damage: 12,             // 12 dmg na pocisk (potezna fala ognia)
    bulletSpeed: 44,        // Pocisk 7.62x51mm
    spread: 0.022,          // Zwarta smuga ognia w osi luf
    crouchSpreadMult: 0.65, // Lepsze skupienie w przysiadzie
    recoil: 0.45,           // Lekki odrzut wizualny
    crouchRecoilMult: 0.40,
    muzzleRise: 0.008,      // Subtelna wibracja luf bez znoszenia celowania
    kickbackDistance: 1.6,  // Delikatne cofniecie broni
    bodyPush: 0.045,        // Spowolnienie/odpychanie trafionego wroga
    ragdollPushMult: 1.35,  // Solidny impuls na zwloki
    pellets: 1,
    bulletColor: '#facc15',
    gravity: 0.038,         // Płaska balistyka karabinowa
    drag: 0.995,
    maxPierces: 0,
    isMinigun: true,
    magSize: WEAPON_CONFIG?.MINIGUN?.magSize ?? 150,
    currentAmmo: WEAPON_CONFIG?.MINIGUN?.currentAmmo ?? 150,
    reserveAmmo: WEAPON_CONFIG?.MINIGUN?.reserveAmmo ?? 300,
    reloadTime: WEAPON_CONFIG?.MINIGUN?.reloadTime ?? 3.5,
    reloadDuration: Math.round((WEAPON_CONFIG?.MINIGUN?.reloadTime ?? 3.5) * 60)
  },
  GLOCK: {
    id: 'GLOCK',
    name: 'Glock 17',
    fullName: 'GLOCK 17',
    category: 'SECONDARY',
    auto: false,             // Semi-auto precyzyjny pistolet bojowy (pojedynczy strzał na kliknięcie)
    fireRate: 18,            // Realistyczny cykl spustu semi-auto (~3.3 strzałów/s przy 60 FPS)
    damage: 24,              // 4-5 celnych trafień eliminuje cel (100 HP), headshot x2.25 = 54
    bulletSpeed: 45,         // Szybki pocisk 9x19mm Parabellum
    spread: 0.020,           // Wysoka celność pierwszego strzału
    crouchSpreadMult: 0.60,
    recoil: 1.1,             // Sprężysty odrzut zamka blowback
    crouchRecoilMult: 0.50,
    muzzleRise: 0.075,
    kickbackDistance: 2.0,
    bodyPush: 0.026,
    ragdollPushMult: 0.90,
    pellets: 1,
    bulletColor: '#fde047',
    gravity: 0.065,         // Lekki opad pistoletowy 9mm
    drag: 0.990,            // Standardowe tarcie powietrza dla naboju 9x19mm
    maxPierces: 0,
    magSize: WEAPON_CONFIG.GLOCK.magSize,
    currentAmmo: WEAPON_CONFIG.GLOCK.currentAmmo,
    reserveAmmo: WEAPON_CONFIG.GLOCK.reserveAmmo,
    reloadTime: WEAPON_CONFIG.GLOCK.reloadTime,
    reloadDuration: Math.round(WEAPON_CONFIG.GLOCK.reloadTime * 60)
  },
  REVOLVER: {
    id: 'REVOLVER',
    name: 'Magnum .44',
    fullName: 'MAGNUM .44',
    category: 'SECONDARY',
    auto: false,
    fireRate: 28,
    damage: 55,
    bulletSpeed: 56,
    spread: 0.012,
    crouchSpreadMult: 0.50,
    recoil: 2.6,
    crouchRecoilMult: 0.45,
    muzzleRise: 0.16,
    kickbackDistance: 4.2,
    bodyPush: 0.08,
    ragdollPushMult: 1.8,
    pellets: 1,
    bulletColor: '#fbbf24',
    gravity: 0.048,         // Potężny pocisk Magnum .44 z umiarkowanym opadem
    drag: 0.993,
    maxPierces: 1,          // Przebija 1 ciało (trafia łącznie do 2 postaci - collateral do 2 fragów!)
    fleshDrag: 0.65,        // Zachowuje 65% prędkości po pierwszym ciele
    fleshDamageMult: 0.65,  // 65% siły na drugi cel
    magSize: WEAPON_CONFIG.REVOLVER.magSize,
    currentAmmo: WEAPON_CONFIG.REVOLVER.currentAmmo,
    reserveAmmo: WEAPON_CONFIG.REVOLVER.reserveAmmo,
    reloadTime: WEAPON_CONFIG.REVOLVER.reloadTime,
    reloadDuration: Math.round(WEAPON_CONFIG.REVOLVER.reloadTime * 60)
  },
  SAWED_OFF: {
    id: 'SAWED_OFF',
    name: 'Obrzyn 12G',
    fullName: 'SAWED-OFF 12G',
    category: 'SECONDARY',
    auto: false,
    fireRate: 20,
    damage: 12,
    bulletSpeed: 33,
    spread: 0.22,
    crouchSpreadMult: 0.70,
    recoil: 3.2,
    crouchRecoilMult: 0.50,
    muzzleRise: 0.20,
    kickbackDistance: 5.5,
    bodyPush: 0.12,
    ragdollPushMult: 2.4,
    pellets: 8,
    bulletColor: '#fb923c',
    gravity: 0.120,         // Krótka lufa obrzyna: szybki opad śrutu
    drag: 0.975,            // Bardzo wysoki opór powietrza (krótki zabójczy dystans)
    maxPierces: 0,
    magSize: WEAPON_CONFIG.SAWED_OFF.magSize,
    currentAmmo: WEAPON_CONFIG.SAWED_OFF.currentAmmo,
    reserveAmmo: WEAPON_CONFIG.SAWED_OFF.reserveAmmo,
    reloadTime: WEAPON_CONFIG.SAWED_OFF.reloadTime,
    reloadDuration: Math.round(WEAPON_CONFIG.SAWED_OFF.reloadTime * 60)
  },
  RPG7: {
    id: 'RPG7',
    name: 'RPG-7',
    fullName: 'Wyrzutnia Rakiet RPG-7',
    category: 'SECONDARY',
    auto: false,             // Pojedynczy strzał na kliknięcie
    fireRate: 45,            // Cooldown między strzałami
    damage: 150,             // Bezpośrednie trafienie naddźwiękową rakietą kumulacyjną
    bulletSpeed: 21,         // Szybkość początkowa lotu rakiety
    spread: 0.010,           // Precyzyjny lot w osi celowania
    crouchSpreadMult: 0.50,
    recoil: 4.2,             // Potężny odrzut wizualny
    crouchRecoilMult: 0.45,
    recoilImpulse: 3.8,      // Kinetyczny odrzut operatora w tył
    screenShake: 15,         // Wstrząs ekranu przy wystrzale
    muzzleRise: 0.22,        // Podrzut wyrzutni na ramieniu
    kickbackDistance: 6.5,   // Silne cofnięcie broni
    bodyPush: 0.35,
    ragdollPushMult: 3.8,    // Katapultowanie zwłok po wybuchu
    pellets: 1,
    bulletColor: '#f97316',
    isRocket: true,
    gravity: 0.025,         // Rakieta z napędem rakietowym: minimalny opad
    drag: 0.998,
    maxPierces: 0,          // Eksploduje przy pierwszym trafieniu
    magSize: WEAPON_CONFIG?.RPG7?.magSize ?? 1,
    currentAmmo: WEAPON_CONFIG?.RPG7?.currentAmmo ?? 1,
    reserveAmmo: WEAPON_CONFIG?.RPG7?.reserveAmmo ?? 3,
    reloadTime: WEAPON_CONFIG?.RPG7?.reloadTime ?? 2.6,
    reloadDuration: Math.round((WEAPON_CONFIG?.RPG7?.reloadTime ?? 2.6) * 60)
  },
  KNIFE: {
    id: 'KNIFE',
    name: 'Nóż M9',
    fullName: 'Nóż M9',
    category: 'MELEE',
    isMelee: true,
    auto: false,
    fireRate: 16,
    damage: 35,
    range: 58,
    bulletSpeed: 0, pellets: 0, magSize: 0, currentAmmo: 0, reserveAmmo: 0,
    reloadTime: 0, reloadDuration: 0, recoil: 0,
    bodyPush: 3.2,
    ragdollPushMult: 1.5
  },
  MACHETE: {
    id: 'MACHETE',
    name: 'Maczeta Kukri',
    fullName: 'Maczeta Kukri',
    category: 'MELEE',
    isMelee: true,
    auto: false,
    fireRate: 24,
    damage: 44,
    range: 72,
    bulletSpeed: 0, pellets: 0, magSize: 0, currentAmmo: 0, reserveAmmo: 0,
    reloadTime: 0, reloadDuration: 0, recoil: 0,
    bodyPush: 5.5,
    ragdollPushMult: 2.0
  },
  AXE: {
    id: 'AXE',
    name: 'Toporek Tomahawk',
    fullName: 'Toporek Tomahawk',
    category: 'MELEE',
    isMelee: true,
    auto: false,
    fireRate: 32,
    damage: 55,
    range: 64,
    bulletSpeed: 0, pellets: 0, magSize: 0, currentAmmo: 0, reserveAmmo: 0,
    reloadTime: 0, reloadDuration: 0, recoil: 0,
    bodyPush: 8.0,
    ragdollPushMult: 2.8
  },
  NANO_SABER: {
    id: 'NANO_SABER',
    name: 'Nano-Saber',
    fullName: 'Nano-Saber // Ostrze Plazmowe',
    category: 'MELEE',
    isMelee: true,
    auto: false,
    fireRate: 16,
    damage: 50,
    range: 85,
    bulletSpeed: 0, pellets: 0, magSize: 0, currentAmmo: 0, reserveAmmo: 0,
    reloadTime: 0, reloadDuration: 0, recoil: 0,
    bodyPush: 6.0,
    ragdollPushMult: 2.2
  },
  GRENADE: {
    id: 'GRENADE',
    name: 'GRENADE',
    fullName: 'HE GRENADE',
    type: 'TACTICAL',
    cooldown: 3.5,
    maxCooldown: 3.5,
    damage: 85,
    radius: 90
  }
};

export const bullets = [];
export const bulletParticles = [];

export function spawnBulletSparks(x, y, color = '#facc15', count = 4) {
  if (bulletParticles.length > 120) {
    bulletParticles.splice(0, bulletParticles.length - 110);
  }
  for (let i = 0; i < count; i++) {
    const angle = Math.random() * Math.PI * 2;
    const spd = Math.random() * 4.2 + 1.6;
    const initialLife = 0.85 + Math.random() * 0.45;
    bulletParticles.push({
      prevX: x,
      prevY: y,
      x,
      y,
      vx: Math.cos(angle) * spd,
      vy: Math.sin(angle) * spd - 1.2,
      size: Math.random() * 2.2 + 1.2,
      color,
      life: initialLife,
      maxLife: initialLife,
      gravity: 0.20,
      friction: 0.94,
      decay: 0.045
    });
  }
}

export function spawnHitSparks(x, y, nx = 0, ny = -1, count = 4) {
  if (bulletParticles.length > 120) {
    bulletParticles.splice(0, bulletParticles.length - 110);
  }
  const baseAngle = Math.atan2(ny, nx);
  for (let i = 0; i < count; i++) {
    const spread = (Math.random() - 0.5) * (Math.PI * 0.75);
    const angle = baseAngle + spread;
    const speed = Math.random() * 5.4 + 2.0;
    const initialLife = 0.75 + Math.random() * 0.45;
    bulletParticles.push({
      prevX: x,
      prevY: y,
      x,
      y,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed,
      size: Math.random() * 2.4 + 1.2,
      color: Math.random() < 0.65 ? '#facc15' : (Math.random() < 0.85 ? '#fb923c' : '#ffffff'),
      life: initialLife,
      maxLife: initialLife,
      gravity: 0.24,
      friction: 0.93,
      decay: 0.045
    });
  }
}

function ease(t) {
  return 0.5 - 0.5 * Math.cos(t * Math.PI);
}

function lerp(a, b, t) {
  return a + (b - a) * t;
}

function lerpAngle(a, b, t) {
  let diff = (b - a) % (Math.PI * 2);
  if (diff < -Math.PI) diff += Math.PI * 2;
  if (diff > Math.PI) diff -= Math.PI * 2;
  return a + diff * t;
}

/**
 * Obliczenie pozycji anatomicznych barków strzelca (z uwzględnieniem praworęczności)
 */
export function getShooterShoulderPos(shooter) {
  const charFacing = shooter.facing || 1;
  const hipX = shooter.x + shooter.w / 2;
  const colH = getPlayerColliderHeight(shooter);
  let hipY = shooter.y + colH - 40 + (shooter.pelvisY || 0);
  if (shooter.isProne) {
    const floorY = (typeof shooter.currentGroundY === 'number') ? shooter.currentGroundY : (shooter.groundY || (shooter.y + colH));
    hipY = floorY - 6.0;
  } else if (shooter.staggerTimer > 0) {
    const floorY = (typeof shooter.currentGroundY === 'number') ? shooter.currentGroundY : (shooter.groundY || (shooter.y + 15));
    hipY = floorY - 6;
  }
  const torsoTilt = shooter.pose?.torsoTilt || shooter.torsoTilt || 0;

  const lySh = shooter.isProne ? 19.5 : 21.0;
  const shoulderBaseX = hipX + (lySh * Math.sin(torsoTilt));
  const shoulderBaseY = hipY - (lySh * Math.cos(torsoTilt));

  const yaw = shooter.yaw || 0;
  const cosYaw = Math.cos(yaw);
  const sinYaw = Math.sin(yaw);

  const shOffsetHoriz = (cosYaw * 1.4) - (sinYaw * 4.5);
  const shoulderTilt = shooter.pose?.shoulderTilt || 0;

  const rightShoulderX = shoulderBaseX + shOffsetHoriz;
  const rightShoulderY = shoulderBaseY - (shoulderTilt * 4 * cosYaw);

  const leftShoulderX = shoulderBaseX - shOffsetHoriz;
  const leftShoulderY = shoulderBaseY + (shoulderTilt * 4 * cosYaw);

  const s = _shoulderScratch;
  s.rightShoulderX = rightShoulderX; s.rightShoulderY = rightShoulderY;
  s.leftShoulderX = leftShoulderX; s.leftShoulderY = leftShoulderY;
  s.shoulderX = rightShoulderX; s.shoulderY = rightShoulderY;
  s.hipX = hipX; s.hipY = hipY; s.charFacing = charFacing;
  return s;
}

/**
 * Oblicza wysokość Y w przestrzeni świata, przy której broń celuje idealnie poziomo (kąt 0 rad)
 */
export function getWeaponLevelAimY(shooter) {
  if (!shooter) return 0;
  const { rightShoulderY, hipX, hipY, charFacing } = getShooterShoulderPos(shooter);
  const weapon = shooter.currentWeapon || WEAPONS.AK47;
  const wepKey = (weapon && weapon.id && WEAPON_GRIP_CONFIGS[weapon.id]) ? weapon.id : 'AK47';
  const gripCfg = WEAPON_GRIP_CONFIGS[wepKey] || WEAPON_GRIP_CONFIGS.AK47;
  const isPistol = (weapon.id === 'GLOCK' || weapon.id === 'REVOLVER' || weapon.id === 'SAWED_OFF');
  const isTwoHandedHandgun = (weapon.id === 'GLOCK' || weapon.id === 'REVOLVER' || (!weapon.isMelee && Math.abs((gripCfg.foreGripX || 0) - (gripCfg.rearGripX || 0)) < 4.0));
  const isCrouch = !!(shooter.isCrouching || shooter.isProne);
  const crouchDropY = isCrouch ? 4.0 : 0;
  const braceOffsetY = isCrouch ? 1.0 : 0;

  if (isTwoHandedHandgun) {
    const torsoTilt = shooter.pose?.torsoTilt || shooter.torsoTilt || 0;
    const headBobY = (shooter.headBob || 0) * 0.35;
    const eyeWorldY = hipY - (30.5 * Math.cos(torsoTilt) - 2.7 * charFacing * Math.sin(torsoTilt)) - 2.1 + headBobY + crouchDropY;
    return eyeWorldY;
  }

  if (weapon.isMelee || weapon.id === 'KNIFE' || weapon.id === 'MACHETE' || weapon.id === 'AXE') {
    return rightShoulderY + (weapon.id === 'KNIFE' ? 2.0 : 0.0) + crouchDropY;
  }

  if (weapon.id === 'MINIGUN') {
    return hipY - 4.0 + crouchDropY;
  }

  // Broń długa opierana o dołek strzelecki barku (Shoulder Pocket)
  const shoulderPocketY = rightShoulderY - (isPistol ? 0.5 : 2.2) + braceOffsetY;
  return shoulderPocketY;
}

export const WEAPON_GRIP_CONFIGS = {
  AK47: {
    rearGripX: 3.00,
    rearGripY: 2.20,
    foreGripX: 14.60,
    foreGripY: -1.50,
    angleOffset: 0.000,
    barrelLen: 30.80,
    barrelOffsetY: 0.00,
    stockLen: 13.60
  },
  SHOTGUN: { rearGripX: 3.90, walkRearGripX: 0.80, rearGripY: 1.80, foreGripX: 13.00, foreGripY: 0.50, angleOffset: 0.000, barrelLen: 29.50, barrelOffsetY: -3.90, stockLen: 11.00 },
  SNIPER: { rearGripX: 1.20, rearGripY: 1.80, foreGripX: 13.70, foreGripY: -2.10, angleOffset: 0.000, barrelLen: 34.80, stockLen: 15.10 },
  GLOCK: { rearGripX: 10.30, walkRearGripX: -0.40, rearGripY: 4.00, foreGripX: 1.80, foreGripY: 6.40, angleOffset: 0.009, walkAngleOffset: 0.733, barrelLen: 15.60, barrelOffsetY: 5.50, stockLen: 4.00 },
  REVOLVER: { rearGripX: 10.30, walkRearGripX: -0.40, rearGripY: 4.00, foreGripX: 1.80, foreGripY: 6.40, angleOffset: 0.017, walkAngleOffset: 0.733, barrelLen: 27.40, barrelOffsetY: 1.10, stockLen: 4.00 },
  SAWED_OFF: { rearGripX: -0.90, walkRearGripX: -3.80, rearGripY: 6.30, foreGripX: 9.30, foreGripY: 4.20, angleOffset: 0.026, walkAngleOffset: 0.689, barrelLen: 32.40, barrelOffsetY: -1.00, stockLen: 4.50 },
  RPG7: {
    rearGripX: 0.70,
    walkRearGripX: 12.30,
    rearGripY: 1.60,
    foreGripX: -8.60,
    foreGripY: 0.60,
    angleOffset: 0.000,
    walkAngleOffset: -0.035,
    barrelLen: 32.00,
    barrelOffsetY: -1.00,
    stockLen: 19.00
  },
  FLAMETHROWER: {
    rearGripX: -0.20,
    walkRearGripX: -0.20,
    rearGripY: 3.60,
    foreGripX: 7.00,
    foreGripY: 4.70,
    angleOffset: 0.000,
    barrelLen: 35.00,
    barrelOffsetY: -1.73,
    stockLen: 12.80
  },
  MINIGUN: {
    rearGripX: 0.00,
    walkRearGripX: 0.00,
    rearGripY: 0.00,
    foreGripX: 15.85,
    walkForeGripX: 15.85,
    foreGripY: -2.27,
    walkForeGripY: -2.27,
    angleOffset: 0.000,
    walkAngleOffset: 0.000,
    barrelLen: 50.00,
    barrelOffsetY: 6.66,
    chuteOffsetX: 14.71,
    chuteOffsetY: 10.63,
    stockLen: 0.00
  },
  KNIFE: { rearGripX: 0.00, rearGripY: 0.00, foreGripX: 6.50, foreGripY: 7.40, angleOffset: 0.785, barrelLen: 19.50, stockLen: 0.00 },
  MACHETE: { rearGripX: 0.00, walkRearGripX: 2.90, rearGripY: 0.00, foreGripX: 10.40, foreGripY: -0.90, angleOffset: -0.454, walkAngleOffset: -0.689, barrelLen: 33.60, stockLen: 0.00 },
  AXE: { rearGripX: 0.0, rearGripY: 0.0, foreGripX: -4.0, foreGripY: 0.0, angleOffset: 0.0, barrelLen: 18.0, stockLen: 0.0 },
  NANO_SABER: { rearGripX: 0.00, walkRearGripX: 2.90, rearGripY: 0.00, foreGripX: 10.40, foreGripY: -0.90, angleOffset: -0.454, walkAngleOffset: -0.689, barrelLen: 34.00, stockLen: 0.00 }
};

/**
 * Sekwencja 3-uderzeniowego combo nożem bojowym (Knife 3-Hit Combo Chain)
 */
export const KNIFE_COMBO_MOVES = [
  {
    step: 0, name: 'FOREHAND_SLASH', label: 'Cięcie ukośne z góry', type: 'SLASH',
    totalFrames: 19, windupFrames: 5, activeFrames: 6, recoveryFrames: 8, cooldownFrames: 12,
    arcStart: -0.90, arcEnd: 1.05, reach: 58, width: 28, damage: 30, backstabMultiplier: 1.8,
    lungeForce: 2.0, bodyPush: 3.2, hitstopFrames: 2, screenShake: 4
  },
  {
    step: 1, name: 'BACKHAND_SLICE', label: 'Cięcie powrotne z dołu', type: 'BACKHAND',
    totalFrames: 19, windupFrames: 5, activeFrames: 6, recoveryFrames: 8, cooldownFrames: 12,
    arcStart: 0.95, arcEnd: -0.85, reach: 58, width: 28, damage: 34, backstabMultiplier: 2.0,
    lungeForce: 2.2, bodyPush: 3.6, hitstopFrames: 2, screenShake: 5
  },
  {
    step: 2, name: 'LETHAL_THRUST', label: 'Śmiertelne pchnięcie sztychem', type: 'THRUST',
    totalFrames: 25, windupFrames: 7, activeFrames: 7, recoveryFrames: 11, cooldownFrames: 22,
    reach: 66, width: 24, damage: 42, backstabMultiplier: 2.0,
    lungeForce: 3.8, bodyPush: 6.0, hitstopFrames: 4, screenShake: 8
  }
];

/**
 * Sekwencja 2-uderzeniowego combo maczetą taktyczną Kukri (Machete 2-Hit Continuous Cleave Chain)
 */
export const MACHETE_COMBO_MOVES = [
  {
    step: 0, name: 'OVERHEAD_CLEAVE', label: 'Zamaszyste cięcie z góry na dół', type: 'OVERHEAD_CLEAVE',
    totalFrames: 36, windupFrames: 12, activeFrames: 10, recoveryFrames: 14, cooldownFrames: 22,
    arcStart: -1.90, arcEnd: 1.20, reach: 80, width: 44, damage: 42, backstabMultiplier: 1.6,
    lungeForce: 1.4, bodyPush: 5.5, hitstopFrames: 4, screenShake: 9, cleave: true
  },
  {
    step: 1, name: 'UNDERHAND_CLEAVE', label: 'Zamaszyste cięcie powrotne z dołu w górę', type: 'UNDERHAND_CLEAVE',
    totalFrames: 34, windupFrames: 10, activeFrames: 10, recoveryFrames: 14, cooldownFrames: 34,
    arcStart: 1.55, arcEnd: -1.45, reach: 80, width: 44, damage: 46, backstabMultiplier: 1.7,
    lungeForce: 1.4, bodyPush: 6.0, hitstopFrames: 4, screenShake: 10, cleave: true
  }
];

/**
 * Konfiguracje fizyki i kinematyki broni białych (Melee Attack Physics)
 */
export const MELEE_CONFIGS = {
  KNIFE: {
    id: 'KNIFE',
    name: 'Nóż Bojowy M9',
    type: 'COMBO',
    comboMoves: KNIFE_COMBO_MOVES,
    totalFrames: 19, windupFrames: 5, activeFrames: 6, recoveryFrames: 8,
    reach: 58, width: 28, damage: 35, backstabMultiplier: 1.8,
    lungeForce: 2.2, bodyPush: 3.5, hitstopFrames: 2, screenShake: 5,
  },
  MACHETE: {
    id: 'MACHETE',
    name: 'Maczeta Kukri',
    type: 'COMBO',
    comboMoves: MACHETE_COMBO_MOVES,
    totalFrames: 36, windupFrames: 12, activeFrames: 10, recoveryFrames: 14,
    arcStart: -1.90, arcEnd: 1.20,
    reach: 80, width: 44, damage: 44, backstabMultiplier: 1.6,
    lungeForce: 1.4, bodyPush: 5.5, hitstopFrames: 4, screenShake: 9, cleave: true,
  },
  AXE: {
    id: 'AXE',
    name: 'Toporek Tomahawk',
    type: 'OVERHEAD_CHOP',
    totalFrames: 26, windupFrames: 9, activeFrames: 6, recoveryFrames: 11, cooldownFrames: 28,
    arcStart: -2.25, // głębokie odchylenie topora za głowę (~ -129 st)
    arcEnd: 1.15,    // potężne rąbnięcie w dół (+66 st)
    reach: 64, width: 32, damage: 55, backstabMultiplier: 1.4,
    lungeForce: 3.0, downwardImpact: 1.8, bodyPush: 8.0, staggerDuration: 22,
    hitstopFrames: 6, screenShake: 14,
    cleave: false
  },
  NANO_SABER: {
    id: 'NANO_SABER',
    name: 'Nano-Saber // Ostrze Plazmowe',
    type: 'COMBO',
    comboMoves: MACHETE_COMBO_MOVES,
    totalFrames: 24, windupFrames: 6, activeFrames: 9, recoveryFrames: 9,
    arcStart: -2.10, arcEnd: 1.40,
    reach: 85, width: 50, damage: 50, backstabMultiplier: 1.8,
    lungeForce: 3.2, bodyPush: 6.0, hitstopFrames: 3, screenShake: 6, cleave: true,
    plasmaBlade: true
  }
};

/**
 * Oblicza pełny kąt celowania 360 st. oraz ergonomiczny punkt obrotu chwytu dla Miniguna M134.
 */
function computeMinigunAimAndPivot(hipX, hipY, aimX, aimY, charFacing, baseOffsetY, barrelOffsetY, muzzleRise = 0) {
  const originY = hipY - 4.0 + baseOffsetY;
  const dx0 = (aimX - hipX) * charFacing;
  const dy0 = aimY - originY;
  let baseAngle = Math.atan2(dy0, dx0);
  if (baseAngle < -Math.PI / 2) baseAngle = Math.max(-1.68, baseAngle);
  else if (baseAngle > Math.PI / 2) baseAngle = Math.min(1.68, baseAngle);

  const down0 = Math.max(0, Math.min(1.6, baseAngle));
  const up0 = Math.max(0, Math.min(1.6, -baseAngle));
  const pivotX0 = hipX + (1.5 - down0 * 1.2 + up0 * 4.5) * charFacing;
  const pivotY0 = originY - down0 * 8.2 + up0 * 1.5;

  const dist0 = Math.sqrt(dx0 * dx0 + dy0 * dy0);
  let aimAngle = baseAngle;
  if (dist0 > 30) {
    const dx1 = (aimX - pivotX0) * charFacing;
    const dy1 = aimY - pivotY0;
    const dist1 = Math.sqrt(dx1 * dx1 + dy1 * dy1);
    let refinedAngle = Math.atan2(dy1, dx1);
    if (dist1 > 20 && barrelOffsetY) {
      const parallax = Math.max(-0.35, Math.min(0.35, barrelOffsetY / dist1));
      refinedAngle -= Math.asin(parallax);
    }
    if (refinedAngle < -Math.PI / 2) refinedAngle = Math.max(-1.68, refinedAngle);
    else if (refinedAngle > Math.PI / 2) refinedAngle = Math.min(1.68, refinedAngle);
    const blend = Math.min(1.0, (dist0 - 30) / 35);
    aimAngle = lerpAngle(baseAngle, refinedAngle, blend);
  }

  const finalAngle = aimAngle - muzzleRise;
  const downF = Math.max(0, Math.min(1.6, finalAngle));
  const upF = Math.max(0, Math.min(1.6, -finalAngle));
  const pivotX = hipX + (1.5 - downF * 1.2 + upF * 4.5) * charFacing;
  const pivotY = originY - downF * 8.2 + upF * 1.5;

  const mp = _minigunPivotScratch;
  mp.angle = finalAngle; mp.pivotX = pivotX; mp.pivotY = pivotY; mp.directAngle = baseAngle;
  return mp;
}

/**
 * Wyliczenie transformacji broni i wektorów podparcia dłoni dla praworęcznego strzelca
 */
export function getWeaponHoldTransform(p) {
  const charFacing = p.facing || 1;
  const { rightShoulderX, rightShoulderY, leftShoulderX, leftShoulderY, hipX, hipY } = getShooterShoulderPos(p);
  const weapon = p.currentWeapon || WEAPONS.AK47;
  const wepKey = (weapon && weapon.id && WEAPON_GRIP_CONFIGS[weapon.id]) ? weapon.id : 'AK47';
  const gripCfg = WEAPON_GRIP_CONFIGS[wepKey] || WEAPON_GRIP_CONFIGS.AK47;
  const isShotgun = (weapon.id === 'SHOTGUN');
  const isSniper = (weapon.id === 'SNIPER');
  const isRpg = (weapon.id === 'RPG7');
  const isFlamethrower = (weapon.id === 'FLAMETHROWER');
  const isMinigun = (weapon.id === 'MINIGUN');
  const isPistol = (weapon.id === 'GLOCK' || weapon.id === 'REVOLVER' || weapon.id === 'SAWED_OFF');
  const isTwoHandedHandgun = (weapon.id === 'GLOCK' || weapon.id === 'REVOLVER' || (!weapon.isMelee && Math.abs((gripCfg.foreGripX || 0) - (gripCfg.rearGripX || 0)) < 4.0));
  const isKnife = (weapon.id === 'KNIFE');
  const isMachete = (weapon.id === 'MACHETE');
  const isAxe = (weapon.id === 'AXE');
  const isMelee = !!(weapon.isMelee || isKnife || isMachete || isAxe);
  const isCrouch = !!(p.isCrouching || p.isProne);
  const wepAmmo = (p.ammo && weapon?.id) ? p.ammo[weapon.id] : null;
  const isReloading = !!(p.isReloading || p.currentWeaponAmmo?.isReloading || wepAmmo?.isReloading);

  const isStaggered = (p.staggerTimer > 0);
  const recTimer = (p.staggerRecoveryTimer > 0) ? p.staggerRecoveryTimer : 0;
  const isThrowing = !!(p.throwAnim && p.throwAnim.active);
  let slingWeight = 0;
  if (isStaggered || isThrowing) {
    slingWeight = 1.0;
  } else if (recTimer > 0) {
    slingWeight = Math.min(1.0, recTimer / 8.0);
  }

  // Pozycja pasa taktycznego (tactical sling) na klatce piersiowej leżącej postaci:
  // x = hipX + 4 * p.facing, y = hipY - 4 (tuż nad ziemią, na klatce)
  // Kąt broni: zablokowany wzdłuż leżącego torsu (0 = równolegle do podłoża)
  const slingPivotX = hipX + 4 * charFacing;
  const slingPivotY = hipY - 4;
  const slingAngle = 0;

  if (slingWeight >= 1.0) {
    // 3. POZYCJA BRONI I RAMION – PAS TAKTYCZNY:
    // CAŁKOWICIE odetnij broń i ramiona od śledzenia kursora myszy (aimAngle).
    // Broń nie może sterczeć w powietrze ani celować w niebo.
    const rightHandWorldX = slingPivotX + 2 * charFacing;
    const rightHandWorldY = slingPivotY + 3;
    const leftHandWorldX = slingPivotX + (isSniper ? 18 : 14) * charFacing;
    const leftHandWorldY = slingPivotY + 2;

    const h = _holdScratch;
    h.pivotX = slingPivotX; h.pivotY = slingPivotY; h.angle = slingAngle; h.charFacing = charFacing;
    h.nominalPivotX = slingPivotX; h.nominalPivotY = slingPivotY; h.nominalAngle = slingAngle;
    h.wallPullback = 0; h.wallTuckAngle = 0; h.wallBlocked = false;
    h.hipX = hipX; h.hipY = hipY; h.torsoTilt = p.pose?.torsoTilt || p.torsoTilt || 0;
    h.rightShoulderX = rightShoulderX; h.rightShoulderY = rightShoulderY;
    h.shoulderPocketX = rightShoulderX; h.shoulderPocketY = rightShoulderY;
    h.aimX = slingPivotX + 50 * charFacing; h.aimY = slingPivotY;
    h.weight = 0; h.kickback = 0; h.muzzleRise = 0;
    h.rightHandTarget.x = rightHandWorldX; h.rightHandTarget.y = rightHandWorldY;
    h.leftHandTarget.x = leftHandWorldX; h.leftHandTarget.y = leftHandWorldY;
    h.leftHandLocal.x = 0; h.leftHandLocal.y = 0;
    h.barrelLen = gripCfg.barrelLen; h.barrelOffsetY = 0;
    h.bladeTip.x = slingPivotX; h.bladeTip.y = slingPivotY;
    h.bladeHilt.x = slingPivotX; h.bladeHilt.y = slingPivotY;
    h.isMagInGun = true; h.heldMag = false; h.boltOffset = 0;
    h.cylinderSwing = 0; h.breakAngle = 0; h.isTwoHandedHandgun = false; h.straightArms = false;
    return h;
  }

  let aimX = (typeof p.aimX === 'number' && !isNaN(p.aimX)) ? p.aimX : (rightShoulderX + charFacing * 120);
  let aimY = (typeof p.aimY === 'number' && !isNaN(p.aimY)) ? p.aimY : rightShoulderY;
  getProneSlopeTransformPivot(p, _proneSlopePivot);
  if (_proneSlopePivot.active) {
    rotatePointAroundPivot(aimX, aimY, _proneSlopePivot.pivotX, _proneSlopePivot.pivotY, _proneSlopePivot.cos, -_proneSlopePivot.sin, _proneAimScratch);
    aimX = _proneAimScratch.x; aimY = _proneAimScratch.y;
  }

  // DYNAMICZNA KINEMATYKA PORUSZANIA SIĘ I UGIĘCIA RAMION (LOCOMOTION & ARM FLEXION)
  const speed = Math.abs(p.vx || 0);
  const isMoving = speed > 0.1 && (p.onGround || !p.isJumping);
  const strideP = p.stridePhase || 0;
  const isSprint = (p.gaitMode === 'SPRINT');
  const isJog = (p.gaitMode === 'JOG');
  const isAimActive = !!(p.isAiming || p.isShooting || (p.shootPoseTimer > 0));

  // W marszu (WALK) i w spoczynku (IDLE) ręce z bronią jednoręczną są opuszczone lub w gardzie,
  // a w tempie szybszym niż chód (JOG i SPRINT) dynamicznie ugięte w łokciach z asymetrią pompowania
  const isFasterThanWalk = (isSprint || isJog || (speed > 2.2)) && !p.isCrouching && !p.isProne;
  const isOneHandRunWeapon = (isAxe || isPistol || isKnife || isMachete) && !p.meleeState;
  const targetRunWeight = (isOneHandRunWeapon && isFasterThanWalk) ? 1.0 : 0.0;
  p.axeRunWeight = (typeof p.axeRunWeight === 'number')
    ? p.axeRunWeight + (targetRunWeight - p.axeRunWeight) * 0.22
    : targetRunWeight;
  if (p.axeRunWeight < 0.005) p.axeRunWeight = 0;
  else if (p.axeRunWeight > 0.995) p.axeRunWeight = 1;
  const wRun = p.axeRunWeight;

  const runP = Math.sin(strideP);
  // Asymetria biegu jednorącz: ręka z bronią trzymana zwarcie (Weapon Retention, małe wahadło),
  // a ręka wolna pracuje dynamicznie jako biomechaniczna przeciwwaga (Counter-balance, pełne wahadło)
  const pumpXWeapon = (isSprint ? 3.2 : 2.0) * runP;
  const pumpYWeapon = (isSprint ? 1.8 : 1.0) * Math.abs(Math.sin(strideP * 2));
  const pumpXLeft = (isSprint ? 8.2 : 5.4) * -runP;
  const pumpYLeft = (isSprint ? 3.0 : 1.8) * Math.abs(Math.sin(strideP * 2));

  // Dynamiczny kąt przedramienia prawej ręki w biegu (od łokcia do dłoni z IK):
  // Zapewnia idealnie równoległą pozycję lufy / broni względem przedramienia w biegu
  const runHandDx = 13.0 + pumpXWeapon;
  const runHandDy = 12.0 - pumpYWeapon;
  const upperL = p.upperArmLen || 14;
  const foreL = p.forearmLen || 13;
  const runArmIK = getArmAnglesForTarget(runHandDx, runHandDy, upperL, foreL, 1);
  const runElbowX = Math.sin(runArmIK.swing) * upperL;
  const runElbowY = Math.cos(runArmIK.swing) * upperL;
  const runForearmAngle = Math.atan2(runHandDy - runElbowY, runHandDx - runElbowX);

  let axeEffDx = 1.0, axeEffDy = 25.0, axeEffAngle = -0.05;
  let axePalmOffsetX = 0, axePalmOffsetY = 0;
  if (isAxe) {
    const perpAngle = Math.atan2(25.0, 1.0) - Math.PI / 2;
    axeEffDx = lerp(1.0, runHandDx, wRun);
    axeEffDy = lerp(25.0, runHandDy, wRun);
    const runAxeAngle = -0.88 + runP * 0.12;
    axeEffAngle = lerpAngle(perpAngle, runAxeAngle, wRun);

    // Dynamiczny offset środka dłoni (palm grasp center) względem nadgarstka:
    const idleArmIK = getArmAnglesForTarget(1.0, 25.0, upperL, foreL, 1);
    const idleElbowX = Math.sin(idleArmIK.swing) * upperL;
    const idleElbowY = Math.cos(idleArmIK.swing) * upperL;
    const idleForearmAngle = Math.atan2(25.0 - idleElbowY, 1.0 - idleElbowX);

    const axeForearmAngle = lerpAngle(idleForearmAngle, runForearmAngle, wRun);
    const axePalmDist = 2.4;
    axePalmOffsetX = Math.cos(axeForearmAngle) * axePalmDist;
    axePalmOffsetY = Math.sin(axeForearmAngle) * axePalmDist;
  }

  let pistolEffDx = 1.8, pistolEffDy = 23.5, pistolEffAngle = 0.65;
  if (isPistol) {
    pistolEffDx = lerp(1.8, runHandDx, wRun);
    pistolEffDy = lerp(23.5, runHandDy, wRun);
    pistolEffAngle = lerpAngle(0.65, runForearmAngle, wRun);
  }

  let knifeEffDx = 7.5, knifeEffDy = 16.0, knifeEffAngle = -0.22;
  if (isKnife) {
    knifeEffDx = lerp(7.5, runHandDx, wRun);
    knifeEffDy = lerp(16.0, runHandDy, wRun);
    knifeEffAngle = lerpAngle(-0.22, runForearmAngle, wRun);
  }

  let macheteEffDx = 9.5, macheteEffDy = 17.0, macheteEffAngle = -0.95;
  if (isMachete) {
    macheteEffDx = lerp(9.5, runHandDx, wRun);
    macheteEffDy = lerp(17.0, runHandDy, wRun);
    macheteEffAngle = lerpAngle(-0.95, runForearmAngle, wRun);
  }

  // STAN 1: Luźne trzymanie (Low-Ready / Patrol Carry / Melee Ready)
  const headBobOffset = (p.headBob || 0) * 0.70;
  const crouchDropY = isCrouch ? 4 : 0;
  let loosePivotX, loosePivotY, directAngle, looseAimAngle;
  let handTargetX, handTargetY;

  if (isKnife) {
    handTargetX = rightShoulderX + knifeEffDx * charFacing;
    handTargetY = rightShoulderY + knifeEffDy + crouchDropY;
    // Broń biała niemiotana (nóż) ma stałe celowanie przed siebie w osi poziomej
    directAngle = 0;
    looseAimAngle = knifeEffAngle;
  } else if (isMachete) {
    handTargetX = rightShoulderX + macheteEffDx * charFacing;
    handTargetY = rightShoulderY + macheteEffDy + crouchDropY;
    // Broń biała niemiotana (maczeta) ma stałe celowanie przed siebie w osi poziomej
    directAngle = 0;
    looseAimAngle = macheteEffAngle;
  } else if (isAxe) {
    handTargetX = rightShoulderX + axeEffDx * charFacing;
    handTargetY = rightShoulderY + axeEffDy + crouchDropY;
    directAngle = Math.atan2(aimY - handTargetY, (aimX - handTargetX) * charFacing);
    looseAimAngle = axeEffAngle;
  } else if (isPistol) {
    handTargetX = rightShoulderX + pistolEffDx * charFacing;
    handTargetY = rightShoulderY + pistolEffDy + crouchDropY;
    directAngle = Math.atan2(aimY - handTargetY, (aimX - handTargetX) * charFacing);
    looseAimAngle = pistolEffAngle;
  } else if (isMinigun) {
    const mgPose = computeMinigunAimAndPivot(hipX, hipY, aimX, aimY, charFacing, headBobOffset + crouchDropY, gripCfg.barrelOffsetY, 0);
    loosePivotX = mgPose.pivotX;
    loosePivotY = mgPose.pivotY;
    directAngle = mgPose.directAngle;
    looseAimAngle = mgPose.angle;
  } else if (isFlamethrower) {
    // Miotacz ognia w spoczynku/marszu: oparcie kolby o bark w postawie taktycznej gotowości
    const patAngle = 0.14;
    const patPocketX = rightShoulderX - 0.5 * charFacing;
    const patPocketY = rightShoulderY + 0.2 + crouchDropY + headBobOffset;
    loosePivotX = patPocketX + Math.cos(patAngle) * (gripCfg.stockLen || 12.80) * charFacing;
    loosePivotY = patPocketY + Math.sin(patAngle) * (gripCfg.stockLen || 12.80);
    directAngle = Math.atan2(aimY - loosePivotY, (aimX - loosePivotX) * charFacing);
    if (directAngle < -Math.PI / 2) directAngle = Math.max(-1.66, directAngle);
    else if (directAngle > Math.PI / 2 + 0.35) directAngle = Math.min(Math.PI / 2 + 0.35, directAngle);
    looseAimAngle = directAngle + patAngle;
  } else {
    loosePivotX = hipX + (isSniper ? 6.5 : (isShotgun ? 7.6 : 5.2)) * charFacing;
    loosePivotY = hipY - (isSniper ? 11.5 : (isShotgun ? 9.0 : 9.5)) + headBobOffset + crouchDropY;
    directAngle = Math.atan2(aimY - loosePivotY, (aimX - loosePivotX) * charFacing);
    if (directAngle < -Math.PI / 2) directAngle = Math.max(-1.66, directAngle);
    else if (directAngle > Math.PI / 2 + 0.35) directAngle = Math.min(Math.PI / 2 + 0.35, directAngle);
    looseAimAngle = directAngle + (isSniper ? 0.22 : (isShotgun ? 0.22 : 0.26));
  }

  // DYNAMICZNE KOŁYSANIE BRONI W RUCHU BEZ CELOWANIA (WEAPON SWAY & BOB)
  let swayX = 0;
  let swayY = 0;
  let swayPitch = 0;

  const shouldApplySway = isMelee || !isAimActive;

  if (shouldApplySway) {
    if (isMoving) {
      // Pionowy bobbing w takt każdego kroku (stridePhase * 2)
      const bobAmp = isSprint ? 3.8 : (isJog ? 2.5 : 1.4);
      const bobY = Math.sin(strideP * 2) * bobAmp;

      // Poziome kołysanie przód-tył
      const swayAmp = isSprint ? 3.2 : (isJog ? 2.0 : 1.0);
      swayX = Math.cos(strideP) * swayAmp * charFacing;

      // Kołysanie kątowe lufy / głowicy broni
      const pitchAmp = isSprint ? 0.14 : (isJog ? 0.08 : 0.035);
      swayPitch = Math.sin(strideP) * pitchAmp;

      // W sprincie taktyczne obniżenie broni (Tactical Sprint)
      const sprintDrop = isSprint ? 2.5 : 0;
      const sprintAngleDroop = isSprint ? 0.18 : 0;

      swayY = bobY + sprintDrop;
      swayPitch += sprintAngleDroop;
    } else {
      // Subtelny oddech na postoju
      swayY = Math.sin(performance.now() * 0.003) * 0.8;
      swayPitch = Math.sin(performance.now() * 0.003) * 0.02;
    }
  }

  if (isKnife || isMachete || isAxe || isPistol) {
    if (wRun < 0.5) {
      handTargetX += swayX;
      handTargetY += swayY;
      looseAimAngle += swayPitch;
    }
    loosePivotX = handTargetX + (isAxe ? axePalmOffsetX * charFacing : 0);
    loosePivotY = handTargetY + (isAxe ? axePalmOffsetY : 0);
  } else {
    loosePivotX += swayX;
    loosePivotY += swayY;
    looseAimAngle += swayPitch;
  }

  // STAN 2: Prowadzenie ognia (Shoulder-Braced / Combat Stance - Uniesienie broni do oka)
  const braceOffsetY = isCrouch ? 1.0 : 0;
  const shoulderPocketX = rightShoulderX + (isPistol ? 6.5 : -0.5) * charFacing;
  const shoulderPocketY = rightShoulderY - (isPistol ? 0.5 : 2.2) + braceOffsetY;
  const stockLen = gripCfg.stockLen || 0;
  const muzzleRise = (p.muzzleRise || 0) * (isCrouch ? 0.55 : 1.0);

  let shoulderPivotX;
  let shoulderPivotY;
  let shoulderAimAngle;

  if (isKnife) {
    // Dynamiczne wysunięcie noża w stronę kursora (Combat Knife Extension)
    const knifeReachDist = 14.5;
    shoulderAimAngle = directAngle;
    const knifeHandX = rightShoulderX + Math.cos(directAngle) * knifeReachDist * charFacing;
    const knifeHandY = rightShoulderY + Math.sin(directAngle) * knifeReachDist + braceOffsetY;
    shoulderPivotX = knifeHandX;
    shoulderPivotY = knifeHandY;
  } else if (isMachete) {
    // Gotowość bojowa z uniesioną maczetą kukri (Machete Slashing Stance):
    shoulderAimAngle = -0.90 + directAngle * 0.40;
    const macheteHandX = rightShoulderX + 12.0 * charFacing;
    const macheteHandY = rightShoulderY + 4.0 + braceOffsetY;
    shoulderPivotX = macheteHandX;
    shoulderPivotY = macheteHandY;
  } else if (isAxe) {
    // Toporek trzymany w dłoni (w spoczynku prostopadle, w biegu ugięty pod kątem do przodu)
    const axeSwayBlend = 1 - wRun;
    shoulderAimAngle = axeEffAngle + swayPitch * axeSwayBlend;
    const axeHandX = rightShoulderX + axeEffDx * charFacing + swayX * axeSwayBlend;
    const axeHandY = rightShoulderY + axeEffDy + braceOffsetY + swayY * axeSwayBlend;
    shoulderPivotX = axeHandX + axePalmOffsetX * charFacing;
    shoulderPivotY = axeHandY + axePalmOffsetY;
  } else if (isTwoHandedHandgun) {
    if (isReloading) {
      // W trakcie przeładowania pistoletu / rewolweru broń trzymana jest w strefie roboczej klatki piersiowej (Workspace Retention)
      const crouchDropY = isCrouch ? 3.0 : 0;
      shoulderPivotX = rightShoulderX + 11.5 * charFacing;
      shoulderPivotY = rightShoulderY + 6.5 + crouchDropY;
      shoulderAimAngle = (weapon.id === 'REVOLVER' ? -0.22 : -0.15);
    } else {
      // Postawa oburęczna z w pełni wyprostowanymi ramionami na wysokości oczu (Modern Isosceles Eye-Level Extension)
      const torsoTilt = p.pose?.torsoTilt || p.torsoTilt || 0;
      const headBobY = (p.headBob || 0) * 0.35;
      const crouchDropY = isCrouch ? 4.0 : 0;
      const eyeWorldX = hipX + (30.5 * Math.sin(torsoTilt) + 2.7 * charFacing * Math.cos(torsoTilt));
      const eyeWorldY = hipY - (30.5 * Math.cos(torsoTilt) - 2.7 * charFacing * Math.sin(torsoTilt)) - 2.1 + headBobY + crouchDropY;

      let rawPistolAngle = Math.atan2(aimY - eyeWorldY, (aimX - eyeWorldX) * charFacing);
      if (rawPistolAngle < -Math.PI / 2) rawPistolAngle = Math.max(-1.66, rawPistolAngle);
      else if (rawPistolAngle > Math.PI / 2 + 0.35) rawPistolAngle = Math.min(Math.PI / 2 + 0.35, rawPistolAngle);
      shoulderAimAngle = rawPistolAngle - muzzleRise;

      const chestCenterX = (rightShoulderX + leftShoulderX) * 0.5;
      const chestCenterY = (rightShoulderY + leftShoulderY) * 0.5;
      const totalArmReach = (p.upperArmLen || 14) + (p.forearmLen || 13);

      // Wyprostowane ramiona celujące w linii wzroku na wysokość oczu
      const targetReach = totalArmReach * 0.96;
      const Dx = (eyeWorldX - chestCenterX) * charFacing;
      const Dy = eyeWorldY - chestCenterY;
      const c = Dx * Dx + Dy * Dy - targetReach * targetReach;
      const b = Dx * Math.cos(shoulderAimAngle) + Dy * Math.sin(shoulderAimAngle);
      const discr = Math.max(0, b * b - c);
      const extT = -b + Math.sqrt(discr);

      const aimHandX = eyeWorldX + Math.cos(shoulderAimAngle) * extT * charFacing;
      const aimHandY = eyeWorldY + Math.sin(shoulderAimAngle) * extT;

      shoulderPivotX = aimHandX;
      shoulderPivotY = aimHandY;
    }
  } else if (isMinigun) {
    // Pelny zakres celowania 360 st. z ergonomicznym chwytem M134 Vulcan i kompensacja paralaksy luf
    const mgPose = computeMinigunAimAndPivot(hipX, hipY, aimX, aimY, charFacing, braceOffsetY, gripCfg.barrelOffsetY, muzzleRise);
    shoulderAimAngle = mgPose.angle;
    shoulderPivotX = mgPose.pivotX;
    shoulderPivotY = mgPose.pivotY;
  } else {
    if (weapon.id === 'SAWED_OFF' && isReloading) {
      // W trakcie przeładowania obrzyn trzymany jest w strefie roboczej klatki piersiowej (Workspace Retention)
      const crouchDropY = isCrouch ? 3.0 : 0;
      shoulderPivotX = rightShoulderX + 9.5 * charFacing;
      shoulderPivotY = rightShoulderY + 7.0 + crouchDropY;
      shoulderAimAngle = -0.18;
    } else {
      let rawShoulderAngle = Math.atan2(aimY - shoulderPocketY, (aimX - shoulderPocketX) * charFacing);
      if (rawShoulderAngle < -Math.PI / 2) rawShoulderAngle = Math.max(-1.66, rawShoulderAngle);
      else if (rawShoulderAngle > Math.PI / 2 + 0.35) rawShoulderAngle = Math.min(Math.PI / 2 + 0.35, rawShoulderAngle);
      shoulderAimAngle = rawShoulderAngle - muzzleRise;
      shoulderPivotX = shoulderPocketX + Math.cos(shoulderAimAngle) * stockLen * charFacing;
      shoulderPivotY = shoulderPocketY + Math.sin(shoulderAimAngle) * stockLen;
    }
  }

  const w = (typeof p.shootPoseWeight === 'number') ? p.shootPoseWeight : 0.0;
  const effectiveW = isReloading ? 1.0 : w;
  const rawPivotX = loosePivotX + (shoulderPivotX - loosePivotX) * effectiveW;
  const rawPivotY = loosePivotY + (shoulderPivotY - loosePivotY) * effectiveW;
  const pumpShift = isShotgun ? (p.pumpOffset || 0) : 0;
  // Wyprostowana ręka taktyczna z naturalnym, sprężystym ugięciem łokcia
  const aimForeGripX = (typeof gripCfg.foreGripX === 'number') ? gripCfg.foreGripX : 0;
  const walkForeGripX = (typeof gripCfg.walkForeGripX === 'number') ? gripCfg.walkForeGripX : aimForeGripX;
  const foreGripDistX = lerp(walkForeGripX, aimForeGripX, effectiveW) + pumpShift;
  const aimForeGripY = (typeof gripCfg.foreGripY === 'number') ? gripCfg.foreGripY : 0;
  const walkForeGripY = (typeof gripCfg.walkForeGripY === 'number') ? gripCfg.walkForeGripY : aimForeGripY;
  const foreGripDistY = lerp(walkForeGripY, aimForeGripY, effectiveW);

  // KINEMATYKA PROCEDURALNA PRZEŁADOWANIA BRONI
  const relTimer = (typeof p.reloadTimer === 'number') ? p.reloadTimer : (wepAmmo?.reloadTimer ?? 0);
  const relDur = (typeof p.reloadDuration === 'number' && p.reloadDuration > 0) ? p.reloadDuration : (wepAmmo?.reloadDuration || 120);
  const u = isReloading
    ? ((typeof p.reloadProgress === 'number' && p.reloadProgress >= 0) ? p.reloadProgress : Math.max(0, Math.min(1.0, 1.0 - (relTimer / relDur))))
    : 0;

  let reloadAngleOffset = 0;
  let reloadPivotShiftX = 0;
  let reloadPivotShiftY = 0;
  let leftHandLocalX = foreGripDistX;
  let leftHandLocalY = foreGripDistY;
  let isMagInGun = true;
  let heldMag = null;
  let boltOffset = 0;
  let cylinderSwing = 0;
  let breakAngle = 0;

  if (isReloading && u >= 0 && u <= 1.0) {
    const reloadEnv = Math.sin(u * Math.PI);
    reloadAngleOffset = (isRpg ? -0.10 : (isShotgun ? -0.28 : (weapon.id === 'REVOLVER' ? -0.32 : (weapon.id === 'SAWED_OFF' ? -0.24 : (isPistol ? -0.24 : -0.20))))) * reloadEnv;
    reloadPivotShiftX = (isRpg ? -1.0 : (isPistol ? -1.5 : -2.5)) * reloadEnv * charFacing;
    reloadPivotShiftY = (isRpg ? 0.8 : (isPistol ? 1.2 : 1.8)) * reloadEnv;

    if (isSniper) {
      // -------------------------------------------------------------
      // SNIPER (.50 BMG) RELOAD ANIMATION
      // -------------------------------------------------------------
      if (u < 0.20) {
        // Faza 1: Ruch ręki ku zatrzaskowi magazynka (16.5, 1.0) -> (7.0, 6.0)
        const t = u / 0.20;
        leftHandLocalX = lerp(foreGripDistX, 7.0, ease(t));
        leftHandLocalY = lerp(foreGripDistY, 6.0, ease(t));
        isMagInGun = true;
      } else if (u < 0.34) {
        // Faza 2: Zwolnienie zatrzasku i wypięcie magazynka w dół
        const t = (u - 0.20) / 0.14;
        leftHandLocalX = lerp(7.0, 5.0, t);
        leftHandLocalY = lerp(6.0, 12.0, t);
        isMagInGun = (u < 0.24);
        if (u >= 0.23 && u <= 0.28) {
          reloadAngleOffset += Math.sin((u - 0.23) / 0.05 * Math.PI) * 0.05;
        }
      } else if (u < 0.52) {
        // Faza 3: Sięgnięcie do ładownicy przy oporządzeniu
        const t = (u - 0.34) / 0.18;
        leftHandLocalX = lerp(5.0, -2.0, ease(t));
        leftHandLocalY = lerp(12.0, 17.0, ease(t));
        isMagInGun = false;
      } else if (u < 0.72) {
        // Faza 4: Wyciągnięcie nowego magazynka i uniesienie ku gniazdu
        const t = (u - 0.52) / 0.20;
        leftHandLocalX = lerp(-2.0, 7.0, ease(t));
        leftHandLocalY = lerp(17.0, 5.5, ease(t));
        isMagInGun = false;
        heldMag = { type: 'SNIPER', x: leftHandLocalX, y: leftHandLocalY, angle: -0.15 };
        if (t > 0.88) {
          // Zatrzaśnięcie magazynka w gnieździe (Mag slap)
          const snapT = (t - 0.88) / 0.12;
          reloadAngleOffset -= Math.sin(snapT * Math.PI) * 0.10;
          reloadPivotShiftY -= Math.sin(snapT * Math.PI) * 1.5;
        }
      } else if (u < 0.82) {
        // Faza 5: Magazynek zaryglowany, ruch ręki w górę do rączki zamka
        isMagInGun = true;
        const t = (u - 0.72) / 0.10;
        leftHandLocalX = lerp(7.0, 3.5, ease(t));
        leftHandLocalY = lerp(5.5, -3.5, ease(t));
      } else if (u < 0.90) {
        // Faza 6: Cykl zamka (odciągnięcie w tył i zaryglowanie w przód)
        isMagInGun = true;
        const t = (u - 0.82) / 0.08;
        const pull = Math.sin(t * Math.PI);
        boltOffset = -pull * 4.8;
        leftHandLocalX = 3.5 + boltOffset;
        leftHandLocalY = -3.5;
        if (t > 0.5) reloadAngleOffset += Math.sin(t * Math.PI) * 0.06;
      } else {
        // Faza 7: Powrót ręki na łoże karabinu
        isMagInGun = true;
        const t = (u - 0.90) / 0.10;
        leftHandLocalX = lerp(3.5, foreGripDistX, ease(t));
        leftHandLocalY = lerp(-3.5, foreGripDistY, ease(t));
      }
    } else if (isShotgun) {
      // -------------------------------------------------------------
      // SHOTGUN RELOAD ANIMATION (ŁADOWANIE NABOI DO RURY)
      // -------------------------------------------------------------
      isMagInGun = true;
      if (u < 0.16) {
        // Sięgnięcie do ładownicy z nabojami
        const t = u / 0.16;
        leftHandLocalX = lerp(foreGripDistX, -3.0, ease(t));
        leftHandLocalY = lerp(foreGripDistY, 15.0, ease(t));
      } else if (u < 0.44) {
        // Nabój 1: pobranie i wciśnięcie do okna ładowania od spodu
        const t = (u - 0.16) / 0.28;
        leftHandLocalX = lerp(-3.0, 5.5, ease(t));
        leftHandLocalY = lerp(15.0, 4.0, ease(t));
        if (t < 0.85) {
          heldMag = { type: 'SHOTGUN_SHELL', x: leftHandLocalX, y: leftHandLocalY, angle: 0.35 };
        } else {
          reloadAngleOffset -= Math.sin((t - 0.85) / 0.15 * Math.PI) * 0.06;
        }
      } else if (u < 0.72) {
        // Nabój 2: powtórzenie cyklu ładowania
        const tSub = (u - 0.44) / 0.28;
        if (tSub < 0.45) {
          const t = tSub / 0.45;
          leftHandLocalX = lerp(5.5, -3.0, ease(t));
          leftHandLocalY = lerp(4.0, 15.0, ease(t));
        } else {
          const t = (tSub - 0.45) / 0.55;
          leftHandLocalX = lerp(-3.0, 5.5, ease(t));
          leftHandLocalY = lerp(15.0, 4.0, ease(t));
          if (t < 0.85) {
            heldMag = { type: 'SHOTGUN_SHELL', x: leftHandLocalX, y: leftHandLocalY, angle: 0.35 };
          } else {
            reloadAngleOffset -= Math.sin((t - 0.85) / 0.15 * Math.PI) * 0.06;
          }
        }
      } else if (u < 0.80) {
        // Przejście ręki na czółenko
        const t = (u - 0.72) / 0.08;
        leftHandLocalX = lerp(5.5, foreGripDistX, ease(t));
        leftHandLocalY = lerp(4.0, foreGripDistY, ease(t));
      } else if (u < 0.89) {
        // Przeładowanie pompką (Pump action): szarpnięcie w tył i rygiel w przód
        const t = (u - 0.80) / 0.09;
        const pull = Math.sin(t * Math.PI);
        p.pumpOffset = -pull * 4.5;
        leftHandLocalX = foreGripDistX + p.pumpOffset;
        leftHandLocalY = foreGripDistY;
        reloadAngleOffset += Math.sin(t * Math.PI) * 0.07;
      } else {
        p.pumpOffset = 0;
        const t = (u - 0.89) / 0.11;
        leftHandLocalX = foreGripDistX;
        leftHandLocalY = foreGripDistY;
      }
    } else if (weapon.id === 'REVOLVER') {
      // -------------------------------------------------------------
      // MAGNUM .44 REVOLVER RELOAD ANIMATION (CYLINDER SWING & SPEEDLOADER)
      // -------------------------------------------------------------
      if (u < 0.20) {
        // Faza 1: Odchylenie bębenka w lewo (Swing-out) - lewa ręka sięga do przodu bębenka
        const t = u / 0.20;
        leftHandLocalX = lerp(foreGripDistX, 10.5, ease(t));
        leftHandLocalY = lerp(foreGripDistY, 2.5, ease(t));
        cylinderSwing = ease(t);
        reloadAngleOffset = -0.32 * ease(t);
        reloadPivotShiftY = 1.4 * ease(t);
      } else if (u < 0.38) {
        // Faza 2: Wciśnięcie pręta wyrzutnika (Ejector Rod Strike) - pchnięcie w tył, wylatują łuski
        const t = (u - 0.20) / 0.18;
        cylinderSwing = 1.0;
        const strike = Math.sin(t * Math.PI);
        // Lewa dłoń energicznie uderza w pręt wyrzutnika (od przodu w stronę bębenka)
        leftHandLocalX = 10.5 - strike * 4.8;
        leftHandLocalY = 2.5 + strike * 0.8;
        reloadAngleOffset = -0.36 - strike * 0.08;
      } else if (u < 0.58) {
        // Faza 3: Sięgnięcie lewą ręką do ładownicy przy pasie po speedloader .44
        const t = (u - 0.38) / 0.20;
        cylinderSwing = 1.0;
        leftHandLocalX = lerp(6.0, -3.5, ease(t));
        leftHandLocalY = lerp(3.0, 15.5, ease(t));
        reloadAngleOffset = -0.26;
        if (t > 0.65) {
          heldMag = { type: 'REVOLVER_SPEEDLOADER', x: leftHandLocalX, y: leftHandLocalY, angle: -0.18 };
        }
      } else if (u < 0.78) {
        // Faza 4: Wyciągnięcie szybkoładowacza z ładownicy i wprowadzenie 6 nabojów do komór
        const t = (u - 0.58) / 0.20;
        cylinderSwing = 1.0;
        leftHandLocalX = lerp(-3.5, 5.0, ease(t));
        leftHandLocalY = lerp(15.5, 3.2, ease(t));
        reloadAngleOffset = -0.22;
        heldMag = { type: 'REVOLVER_SPEEDLOADER', x: leftHandLocalX, y: leftHandLocalY, angle: -0.18 };
        if (t > 0.82) {
          // Zwolnienie nabojów ze speedloadera do komór bębenka (kliknięcie rygla)
          const snapT = (t - 0.82) / 0.18;
          reloadAngleOffset -= Math.sin(snapT * Math.PI) * 0.08;
        }
      } else if (u < 0.90) {
        // Faza 5: Energiczne zatrzaśnięcie bębenka (Cylinder Snap-in) ruchem lewej dłoni / nadgarstka
        const t = (u - 0.78) / 0.12;
        cylinderSwing = Math.max(0, 1.0 - ease(Math.min(1.0, t * 1.3)));
        leftHandLocalX = lerp(5.0, foreGripDistX, ease(t));
        leftHandLocalY = lerp(3.2, foreGripDistY, ease(t));
        if (t > 0.40) {
          // Dynamiczne drgnięcie rewolweru przy zatrzaśnięciu zatrzasku
          const snap = Math.sin((t - 0.40) / 0.60 * Math.PI);
          reloadAngleOffset += snap * 0.11;
          reloadPivotShiftY -= snap * 1.2;
        }
      } else {
        // Faza 6: Powrót dłoni do stabilnego chwytu bojowego
        cylinderSwing = 0;
        leftHandLocalX = foreGripDistX;
        leftHandLocalY = foreGripDistY;
      }
    } else if (weapon.id === 'SAWED_OFF') {
      // -------------------------------------------------------------
      // SAWED-OFF 12G DOUBLE-BARREL RELOAD ANIMATION (BREAK-ACTION & 2 SHELLS)
      // -------------------------------------------------------------
      const maxBreakAngle = 1.25; // Pełne, szerokie i dynamiczne złamanie baskili (~72 stopnie)
      if (u < 0.22) {
        // Faza 1: Odchylenie / głębokie złamanie luf w dół (Break-Action Hinge Open)
        const t = u / 0.22;
        leftHandLocalX = lerp(foreGripDistX, 4.0, ease(t));
        leftHandLocalY = lerp(foreGripDistY, -0.5, ease(t));
        breakAngle = ease(t) * maxBreakAngle;
        reloadAngleOffset = -0.22 * ease(t);
        reloadPivotShiftY = 1.2 * ease(t);
      } else if (u < 0.38) {
        // Faza 2: Automatyczny wyrzut 2 pustych łusek ze sprężynowego wyrzutnika
        const t = (u - 0.22) / 0.16;
        breakAngle = maxBreakAngle;
        const snap = Math.sin(t * Math.PI);
        leftHandLocalX = lerp(4.0, -4.0, ease(t));
        leftHandLocalY = lerp(-0.5, 16.0, ease(t));
        reloadAngleOffset = -0.24 - snap * 0.08;
      } else if (u < 0.58) {
        // Faza 3: Sięgnięcie lewą ręką do ładownicy przy pasie po 2 naboje 12G
        const t = (u - 0.38) / 0.20;
        breakAngle = maxBreakAngle;
        leftHandLocalX = lerp(-4.0, -4.5, ease(t));
        leftHandLocalY = lerp(16.0, 16.5, ease(t));
        reloadAngleOffset = -0.20;
        if (t > 0.60) {
          heldMag = { type: 'SAWED_OFF_SHELLS', x: leftHandLocalX, y: leftHandLocalY, angle: -0.22 };
        }
      } else if (u < 0.78) {
        // Faza 4: Uniesienie 2 czerwonych nabojów i wsunięcie do obu komór
        const t = (u - 0.58) / 0.20;
        breakAngle = maxBreakAngle;
        leftHandLocalX = lerp(-4.5, 7.5, ease(t));
        leftHandLocalY = lerp(16.5, 5.0, ease(t));
        reloadAngleOffset = -0.16;
        heldMag = { type: 'SAWED_OFF_SHELLS', x: leftHandLocalX, y: leftHandLocalY, angle: -0.22 + ease(t) * 0.45 };
        if (t > 0.85) {
          const snapT = (t - 0.85) / 0.15;
          reloadAngleOffset -= Math.sin(snapT * Math.PI) * 0.08;
        }
      } else if (u < 0.90) {
        // Faza 5: Zatrzaśnięcie luf obrzyna (Barrels Snap Shut) ruchem lewej dłoni
        const t = (u - 0.78) / 0.12;
        breakAngle = Math.max(0, maxBreakAngle * (1.0 - ease(Math.min(1.0, t * 1.3))));
        leftHandLocalX = lerp(7.5, foreGripDistX, ease(t));
        leftHandLocalY = lerp(5.0, foreGripDistY, ease(t));
        if (t > 0.40) {
          const snap = Math.sin((t - 0.40) / 0.60 * Math.PI);
          reloadAngleOffset += snap * 0.14;
          reloadPivotShiftY -= snap * 1.4;
        }
      } else {
        // Faza 6: Powrót do stabilnego chwytu bojowego na łożu
        breakAngle = 0;
        leftHandLocalX = foreGripDistX;
        leftHandLocalY = foreGripDistY;
      }
    } else if (isPistol) {
      // -------------------------------------------------------------
      // GLOCK 17 RELOAD ANIMATION (TACTICAL 9MM MAG SWAP & SLIDE RACK)
      // -------------------------------------------------------------
      if (u < 0.22) {
        // Faza 1: Zwolnienie zatrzasku magazynka i opuszczenie lewej ręki do pasa
        const t = u / 0.22;
        leftHandLocalX = lerp(foreGripDistX, -2.0, ease(t));
        leftHandLocalY = lerp(foreGripDistY, 14.0, ease(t));
        isMagInGun = (u < 0.12);
      } else if (u < 0.45) {
        // Faza 2: Chwyt nowego magazynka 9mm przy ładownicy
        const t = (u - 0.22) / 0.23;
        leftHandLocalX = lerp(-2.0, -1.0, ease(t));
        leftHandLocalY = lerp(14.0, 12.0, ease(t));
        isMagInGun = false;
        heldMag = { type: 'GLOCK', x: leftHandLocalX, y: leftHandLocalY, angle: -0.25 };
      } else if (u < 0.70) {
        // Faza 3: Uniesienie magazynka i wprowadzenie do gniazda w chwycie
        const t = (u - 0.45) / 0.25;
        leftHandLocalX = lerp(-1.0, 0.8, ease(t));
        leftHandLocalY = lerp(12.0, 6.0, ease(t));
        isMagInGun = false;
        heldMag = { type: 'GLOCK', x: leftHandLocalX, y: leftHandLocalY, angle: -0.15 };
        if (t > 0.85) {
          // Zatrzaśnięcie magazynka w chwycie (Mag slap)
          const snapT = (t - 0.85) / 0.15;
          reloadAngleOffset -= Math.sin(snapT * Math.PI) * 0.09;
          reloadPivotShiftY -= Math.sin(snapT * Math.PI) * 1.2;
        }
      } else if (u < 0.84) {
        // Faza 4: Magazynek zaryglowany, ruch ręki w górę na zamek (Slide Rack)
        isMagInGun = true;
        const t = (u - 0.70) / 0.14;
        leftHandLocalX = lerp(0.8, 1.5, ease(t));
        leftHandLocalY = lerp(6.0, -3.2, ease(t));
      } else if (u < 0.92) {
        // Faza 5: Odciągnięcie zamka i zrzut (Chambering 9mm round)
        isMagInGun = true;
        const t = (u - 0.84) / 0.08;
        const pull = Math.sin(t * Math.PI);
        boltOffset = -pull * 2.8;
        leftHandLocalX = 1.5 + boltOffset;
        leftHandLocalY = -3.2;
        if (t > 0.5) reloadAngleOffset += Math.sin(t * Math.PI) * 0.05;
      } else {
        // Faza 6: Powrót ręki do dwuręcznego chwytu pistoletu
        isMagInGun = true;
        const t = (u - 0.92) / 0.08;
        leftHandLocalX = lerp(1.5, foreGripDistX, ease(t));
        leftHandLocalY = lerp(-3.2, foreGripDistY, ease(t));
      }
    } else if (isFlamethrower) {
      // -------------------------------------------------------------
      // FLAMETHROWER RELOAD ANIMATION (WYMIANA BUTLI NAPALMU POD LUFA)
      // -------------------------------------------------------------
      if (u < 0.20) {
        // Faza 1: Ruch ręki z przedniego chwytu ku kołnierzowi podwieszonej butli paliwowej
        const t = u / 0.20;
        leftHandLocalX = lerp(foreGripDistX, 15.0, ease(t));
        leftHandLocalY = lerp(foreGripDistY, 2.5, ease(t));
        isMagInGun = true;
        heldMag = null;
      } else if (u < 0.40) {
        // Faza 2: Odkręcenie i wyjęcie pustego kartusza w dół
        const t = (u - 0.20) / 0.20;
        leftHandLocalX = lerp(15.0, 12.5, t);
        leftHandLocalY = lerp(2.5, 16.5, t);
        isMagInGun = false;
        heldMag = { type: 'FLAMETHROWER_CANISTER', x: leftHandLocalX, y: leftHandLocalY, angle: 0.12 * t };
      } else if (u < 0.62) {
        // Faza 3: Pusty kartusz upuszczony na ziemię, ręka sięga do zasobnika po nową butlę
        const t = (u - 0.40) / 0.22;
        leftHandLocalX = lerp(12.5, 1.5, ease(t));
        leftHandLocalY = lerp(16.5, 18.0, ease(t));
        isMagInGun = false;
        heldMag = null;
      } else if (u < 0.85) {
        // Faza 4: Uniesienie nowej butli i dokręcenie w gnieździe pod lufą
        const t = (u - 0.62) / 0.23;
        leftHandLocalX = lerp(1.5, 15.0, ease(t));
        leftHandLocalY = lerp(18.0, 2.5, ease(t));
        if (t < 0.70) {
          isMagInGun = false;
          heldMag = { type: 'FLAMETHROWER_CANISTER', x: leftHandLocalX, y: leftHandLocalY, angle: -0.15 * (1 - t) };
        } else {
          isMagInGun = true;
          heldMag = null;
          const snapT = (t - 0.70) / 0.30;
          reloadAngleOffset -= Math.sin(snapT * Math.PI) * 0.08;
          reloadPivotShiftY -= Math.sin(snapT * Math.PI) * 1.2;
        }
      } else {
        // Faza 5: Powrót dłoni na przedni chwyt pionowy (vertical foregrip)
        const t = (u - 0.85) / 0.15;
        const s = ease(t);
        leftHandLocalX = lerp(15.0, foreGripDistX, s);
        leftHandLocalY = lerp(2.5, foreGripDistY, s);
        isMagInGun = true;
        heldMag = null;
      }
    } else if (isRpg) {
      // -------------------------------------------------------------
      // RPG-7 SHOULDER LAUNCHER RELOAD ANIMATION
      // -------------------------------------------------------------
      // Rura wyrzutni opiera się stabilnie na ramieniu strzelca.
      // Lewa ręka opuszcza chwyt przedni, wędruje wysoko za głowę / ponad bark
      // do zasobnika rakiet na plecach, wyciąga rakietę PG-7V, przenosi ją
      // łukiem nad wyrzutnią, osiuje przed wylotem i wsuwa w głąb lufy!
      if (u < 0.20) {
        // Faza 1: Ruch lewej ręki w górę i za głowę ku zasobnikowi rakiet na plecach
        const t = u / 0.20;
        const s = ease(t);
        leftHandLocalX = lerp(foreGripDistX, -22.0, s);
        // Ręka unosi się wysoko ponad bark i potylicę (ujemne Y to góra)
        leftHandLocalY = lerp(foreGripDistY, -16.0, s) - Math.sin(s * Math.PI) * 3.5;
      } else if (u < 0.44) {
        // Faza 2: Dobycie nowej rakiety PG-7V, uniesienie jej nad barkiem i przeniesienie przed lufę
        const t = (u - 0.20) / 0.24;
        const s = ease(t);
        leftHandLocalX = lerp(-22.0, 27.5, s);
        // Naturalny łuk nad korpusem wyrzutni i opadnięcie na oś przewodu lufy (-0.6)
        const baseArcY = lerp(-16.0, -0.6, s);
        const humpY = -Math.sin(s * Math.PI) * 4.5;
        leftHandLocalY = baseArcY + humpY;
        reloadAngleOffset += Math.sin(t * Math.PI) * 0.03;
      } else if (u < 0.80) {
        // Faza 3: Fizyczne osiowe wsuwanie trzpienia i głowicy rakiety w głąb lufy
        const t = (u - 0.44) / 0.36;
        leftHandLocalX = lerp(27.5, 19.7, t);
        leftHandLocalY = -0.6 + Math.sin(t * Math.PI * 6) * 0.25;
        reloadPivotShiftX -= Math.sin(t * Math.PI) * 0.8 * charFacing;
      } else if (u < 0.86) {
        // Faza 4: Dociśnięcie i zaryglowanie głowicy w kołnierzu lufy (Lock slap)
        const snapT = (u - 0.80) / 0.06;
        leftHandLocalX = 19.7 - Math.sin(snapT * Math.PI) * 0.8;
        leftHandLocalY = -0.6;
        reloadAngleOffset -= Math.sin(snapT * Math.PI) * 0.07;
        reloadPivotShiftX -= Math.sin(snapT * Math.PI) * 2.2 * charFacing;
        reloadPivotShiftY -= Math.sin(snapT * Math.PI) * 0.6;
      } else {
        // Faza 5: Powrót ręki na przedni chwyt wspierający wyrzutni
        const t = (u - 0.86) / 0.14;
        const s = ease(t);
        leftHandLocalX = lerp(19.7, foreGripDistX, s);
        leftHandLocalY = lerp(-0.6, foreGripDistY, s);
      }
    } else if (weapon.id === 'MINIGUN') {
      // -------------------------------------------------------------
      // M134 MINIGUN RELOAD ANIMATION (AMMO BELT & CHUTE FEED)
      // -------------------------------------------------------------
      if (u < 0.25) {
        // Faza 1: Sięgnięcie lewą ręką ku dolnemu podajnikowi taśmy
        const t = u / 0.25;
        leftHandLocalX = lerp(foreGripDistX, 10.0, ease(t));
        leftHandLocalY = lerp(foreGripDistY, 12.0, ease(t));
      } else if (u < 0.55) {
        // Faza 2: Sięgnięcie do zasobnika amunicyjnego przy biodrze
        const t = (u - 0.25) / 0.30;
        leftHandLocalX = lerp(10.0, -3.5, ease(t));
        leftHandLocalY = lerp(12.0, 16.0, ease(t));
        if (t > 0.5) reloadAngleOffset = -0.12 * Math.sin((t - 0.5) / 0.5 * Math.PI);
      } else if (u < 0.82) {
        // Faza 3: Wprowadzenie nowej taśmy amunicji do komory podajnika
        const t = (u - 0.55) / 0.27;
        leftHandLocalX = lerp(-3.5, 10.0, ease(t));
        leftHandLocalY = lerp(16.0, 11.0, ease(t));
        if (t > 0.8) {
          const snapT = (t - 0.8) / 0.2;
          reloadAngleOffset -= Math.sin(snapT * Math.PI) * 0.08;
          reloadPivotShiftY -= Math.sin(snapT * Math.PI) * 1.2;
        }
      } else {
        // Faza 4: Powrót ręki na górny pałąk piły (chainsaw handle)
        const t = (u - 0.82) / 0.18;
        leftHandLocalX = lerp(10.0, foreGripDistX, ease(t));
        leftHandLocalY = lerp(11.0, foreGripDistY, ease(t));
      }
    } else {
      // -------------------------------------------------------------
      // AK-47 RELOAD ANIMATION (ROCK & LOCK + CHARGING HANDLE)
      // -------------------------------------------------------------
      if (u < 0.20) {
        // Faza 1: Ruch ręki ku gniazdu magazynka
        const t = u / 0.20;
        leftHandLocalX = lerp(foreGripDistX, 6.5, ease(t));
        leftHandLocalY = lerp(foreGripDistY, 6.0, ease(t));
        isMagInGun = true;
      } else if (u < 0.34) {
        // Faza 2: Wypięcie magazynka łukowego (w dół i tył)
        const t = (u - 0.20) / 0.14;
        leftHandLocalX = lerp(6.5, 4.5, t);
        leftHandLocalY = lerp(6.0, 11.5, t);
        isMagInGun = (u < 0.24);
        if (u >= 0.23 && u <= 0.28) {
          reloadAngleOffset += Math.sin((u - 0.23) / 0.05 * Math.PI) * 0.05;
        }
      } else if (u < 0.52) {
        // Faza 3: Sięgnięcie do ładownicy przy pasie
        const t = (u - 0.34) / 0.18;
        leftHandLocalX = lerp(4.5, -2.0, ease(t));
        leftHandLocalY = lerp(11.5, 16.0, ease(t));
        isMagInGun = false;
      } else if (u < 0.72) {
        // Faza 4: Wyciągnięcie i włożenie nowego magazynka (Rock & Lock)
        const t = (u - 0.52) / 0.20;
        leftHandLocalX = lerp(-2.0, 6.5, ease(t));
        leftHandLocalY = lerp(16.0, 5.5, ease(t));
        isMagInGun = false;
        heldMag = { type: 'AK47', x: leftHandLocalX, y: leftHandLocalY, angle: -0.25 };
        if (t > 0.88) {
          // Rock & Lock zatrzaśnięcie
          const snapT = (t - 0.88) / 0.12;
          reloadAngleOffset -= Math.sin(snapT * Math.PI) * 0.08;
          reloadPivotShiftY -= Math.sin(snapT * Math.PI) * 1.2;
        }
      } else if (u < 0.82) {
        // Faza 5: Magazynek zaryglowany, sięgnięcie do suwadła zamka
        isMagInGun = true;
        const t = (u - 0.72) / 0.10;
        leftHandLocalX = lerp(6.5, 8.0, ease(t));
        leftHandLocalY = lerp(5.5, -2.2, ease(t));
      } else if (u < 0.90) {
        // Faza 6: Odciągnięcie suwadła zamka i zrzut
        isMagInGun = true;
        const t = (u - 0.82) / 0.08;
        const pull = Math.sin(t * Math.PI);
        boltOffset = -pull * 4.2;
        leftHandLocalX = 8.0 + boltOffset;
        leftHandLocalY = -2.2;
        if (t > 0.5) reloadAngleOffset += Math.sin(t * Math.PI) * 0.05;
      } else {
        // Faza 7: Powrót ręki na łoże
        isMagInGun = true;
        const t = (u - 0.90) / 0.10;
        leftHandLocalX = lerp(8.0, foreGripDistX, ease(t));
        leftHandLocalY = lerp(-2.2, foreGripDistY, ease(t));
      }
    }
  }

  const blendedAngle = lerpAngle(looseAimAngle, shoulderAimAngle, effectiveW) + reloadAngleOffset;
  const kickback = p.weaponKickback || 0;

  let finalPivotX = rawPivotX - Math.cos(blendedAngle) * kickback * charFacing + reloadPivotShiftX;
  let finalPivotY = rawPivotY - Math.sin(blendedAngle) * kickback + reloadPivotShiftY;

  // Proceduralna kinematyka i trajektoria poszczególnych broni białych (Melee Physics)
  let meleeAngleOffset = 0;
  if (isMelee) {
    const ms = p.meleeState;
    const wepId = weapon.id || 'KNIFE';
    const cfg = (ms && ms.cfg) ? ms.cfg : (MELEE_CONFIGS[wepId] || MELEE_CONFIGS.KNIFE);

    if (ms) {
      const timer = ms.timer;
      const wFrames = cfg.windupFrames || 2;
      const aFrames = cfg.activeFrames || 3;
      const rFrames = cfg.recoveryFrames || 5;

      if (isMachete) {
        // Proceduralna kinematyka 2D profilu maczety (Machete 2D Profile Sweeps)
        const isMove1 = (cfg.name === 'UNDERHAND_CLEAVE' || cfg.type === 'UNDERHAND_CLEAVE' || cfg.name === 'BACKHAND_CLEAVE' || ms.comboStep === 1);
        let dx, dy, targetAngle;

        if (ms.phase === 'WINDUP') {
          const u = Math.min(1.0, Math.max(0.0, timer / Math.max(1, wFrames)));
          const s = ease(u);
          if (isMove1) {
            // Ruch 1 (Cięcie powrotne z dołu w górę): Przygotowanie zamachu z tyłu-dołu (~7:30, +89 st)
            dx = lerp(13.0, -3.0, s);
            dy = lerp(14.0, 16.0, s);
            targetAngle = lerp(1.10, 1.55, s);
            leftHandLocalX = -2.0 * s;
            leftHandLocalY = -3.0 * s;
          } else {
            // Ruch 0 (Zamaszyste cięcie z góry na dół): Wysokie uniesienie za bark / nad głowę (~10:30, -109 st)
            dx = lerp(12.0, -4.0, s);
            dy = lerp(4.0, -14.0, s);
            targetAngle = lerp(-0.90, -1.90, s);
            leftHandLocalX = 4.0 * s;
            leftHandLocalY = -2.0 * s;
          }
          p.meleeTorsoTilt = 0;
        } else if (ms.phase === 'ACTIVE') {
          const activeTimer = timer - wFrames;
          const u = Math.min(1.0, Math.max(0.0, activeTimer / Math.max(1, aFrames)));
          const s = Math.sin(u * Math.PI * 0.5);
          const t = u;
          const inv = 1 - t;
          if (isMove1) {
            // Ruch 1: Potężny powrotny zamach omiatający od dołu w górę przed twarz (~1:30, -83 st)
            dx = inv * inv * (-3.0) + 2 * inv * t * 24.0 + t * t * 15.0;
            dy = inv * inv * 16.0 + 2 * inv * t * 6.0 + t * t * (-12.0);
            targetAngle = lerp(1.55, -1.45, s);
            leftHandLocalX = lerp(-2.0, 2.0, s);
            leftHandLocalY = lerp(-3.0, 2.0, s);
          } else {
            // Ruch 0: Zamaszyste cięcie po łuku w dół przed kolana (~5:00, +69 st)
            dx = inv * inv * (-4.0) + 2 * inv * t * 25.0 + t * t * 16.0;
            dy = inv * inv * (-14.0) + 2 * inv * t * (-2.0) + t * t * 16.0;
            targetAngle = lerp(-1.90, 1.20, s);
            leftHandLocalX = lerp(4.0, -4.0, s);
            leftHandLocalY = lerp(-2.0, 2.0, s);
          }
          p.meleeTorsoTilt = 0;
        } else { // RECOVERY
          const recTimer = timer - wFrames - aFrames;
          const u = Math.min(1.0, Math.max(0.0, recTimer / Math.max(1, rFrames)));
          const s = ease(u);
          if (isMove1) {
            // Ruch 1: Płynny powrót z wysokiego wykończenia do neutralnej pozycji gotowości
            dx = lerp(15.0, 12.0, s);
            dy = lerp(-12.0, 4.0, s);
            targetAngle = lerp(-1.45, -0.90, s);
            leftHandLocalX = lerp(2.0, 0.0, s);
            leftHandLocalY = lerp(2.0, 0.0, s);
          } else {
            // Ruch 0: Wyhamowanie w dolnej strefie (13, 14), skąd natychmiast płynnie startuje Ruch 1
            dx = lerp(16.0, 13.0, s);
            dy = lerp(16.0, 14.0, s);
            targetAngle = lerp(1.20, 1.10, s);
            leftHandLocalX = lerp(-4.0, 0.0, s);
            leftHandLocalY = lerp(2.0, 0.0, s);
          }
          p.meleeTorsoTilt = 0;
        }

        const aimBias = (typeof directAngle === 'number') ? directAngle * 0.40 : 0;
        const cosB = Math.cos(aimBias);
        const sinB = Math.sin(aimBias);
        const rotX = dx * cosB - dy * sinB;
        const rotY = dx * sinB + dy * cosB;

        finalPivotX = rightShoulderX + rotX * charFacing;
        finalPivotY = rightShoulderY + rotY + braceOffsetY;
        meleeAngleOffset = (targetAngle + aimBias) - blendedAngle;
      } else {
        let shiftForward = 0;
        let shiftY = 0;

        if (ms.phase === 'WINDUP') {
          const u = Math.min(1.0, timer / Math.max(1, wFrames));
          const s = ease(u);
          if (cfg.name === 'FOREHAND_SLASH') {
            // Nóż Ruch 1: Uniesienie łokcia i ostrza w prawo-górę (-48 st), garda lewej dłoni przy szyi
            meleeAngleOffset = cfg.arcStart * s;
            shiftForward = -6.0 * s;
            shiftY = -6.0 * s;
            leftHandLocalX = -4.0 * s;
            leftHandLocalY = -8.0 * s;
            p.meleeTorsoTilt = -0.10 * charFacing * s;
          } else if (cfg.name === 'BACKHAND_SLICE') {
            // Nóż Ruch 2: Błyskawiczny obrót nadgarstka, ostrze od dołu-lewej (+51 st)
            meleeAngleOffset = cfg.arcStart * s;
            shiftForward = -4.0 * s;
            shiftY = 6.0 * s;
            leftHandLocalX = 2.0 * s;
            leftHandLocalY = -3.0 * s;
            p.meleeTorsoTilt = 0.06 * charFacing * s;
          } else if (cfg.name === 'LETHAL_THRUST' || cfg.type === 'THRUST') {
            // Nóż Ruch 3: Głębokie cofnięcie ostrza do żeber, lewa ręka odciągnięta w tył (ładowanie energii)
            shiftForward = -10.0 * s;
            shiftY = -2.0 * s;
            leftHandLocalX = -10.0 * s;
            leftHandLocalY = 3.0 * s;
            p.meleeTorsoTilt = -0.16 * charFacing * s;
          } else if (cfg.type === 'OVERHEAD_CHOP') {
            // Toporek Zamach (Windup): dłoń wędruje głęboko za ucho/głowę, toporek odchyla się w tył
            const sWind = ease(u);
            meleeAngleOffset = -2.25 * sWind; // głębokie odchylenie głowicy topora za głowę (~ -129 st)
            shiftForward = -11.0 * sWind - Math.sin(u * Math.PI) * 2.0; // organiczny łuk zamachu za plecy
            shiftY = -28.0 * sWind;           // uniesienie dłoni na wysokość głowy/ucha
            leftHandLocalX = 10.0 * sWind;    // lewa ręka unosi się w przód dla stabilizacji i celowania
            leftHandLocalY = -6.0 * sWind;
            p.meleeTorsoTilt = -0.26 * charFacing * sWind; // wyraźne odchylenie tułowia w tył (ładowanie energii)
          }
        } else if (ms.phase === 'ACTIVE') {
          const activeTimer = timer - wFrames;
          const u = Math.min(1.0, Math.max(0.0, activeTimer / Math.max(1, aFrames)));
          const s = Math.sin(u * Math.PI * 0.5);

          if (cfg.name === 'FOREHAND_SLASH') {
            // Nóż Ruch 1: Cięcie ukośne z góry w dół w poprzek klatki (-48 st -> +54 st)
            meleeAngleOffset = lerp(cfg.arcStart, cfg.arcEnd, s);
            shiftForward = lerp(-6.0, 20.0, s);
            shiftY = lerp(-6.0, 8.0, s);
            leftHandLocalX = -4.0;
            leftHandLocalY = -7.0;
            p.meleeTorsoTilt = lerp(-0.10, 0.16, s) * charFacing;
          } else if (cfg.name === 'BACKHAND_SLICE') {
            // Nóż Ruch 2: Błyskawiczne podcięcie z dołu w górę (+51 st -> -46 st)
            meleeAngleOffset = lerp(cfg.arcStart, cfg.arcEnd, s);
            shiftForward = lerp(-4.0, 18.0, s);
            shiftY = lerp(6.0, -8.0, s);
            leftHandLocalX = 2.0;
            leftHandLocalY = -3.0;
            p.meleeTorsoTilt = lerp(0.06, -0.12, s) * charFacing;
          } else if (cfg.name === 'LETHAL_THRUST' || cfg.type === 'THRUST') {
            // Nóż Ruch 3: Eksplozja tłokowa prosto w celownik z maksymalnym wyprostem
            const thrustProg = Math.sin(u * Math.PI * 0.5);
            shiftForward = -10.0 + 38.0 * thrustProg;
            shiftY = -2.0 + 1.0 * u;
            leftHandLocalX = -10.0;
            leftHandLocalY = 3.0;
            p.meleeTorsoTilt = 0.22 * charFacing * thrustProg;
          } else if (cfg.type === 'OVERHEAD_CHOP') {
            // Toporek Uderzenie (Active): owalna trajektoria zamachu zza głowy, nad hełmem i w dół
            const inv = 1.0 - u, bezT = u;
            shiftForward = inv * inv * (-11.0) + 2 * inv * bezT * 6.0 + bezT * bezT * 15.5;
            shiftY = inv * inv * (-28.0) + 2 * inv * bezT * (-40.0) + bezT * bezT * (-9.5);
            const sChop = 1.0 - Math.pow(1.0 - u, 1.8);
            meleeAngleOffset = lerp(-2.25, 1.15, sChop);
            leftHandLocalX = lerp(10.0, -9.0, sChop);
            leftHandLocalY = lerp(-6.0, -4.0, sChop);
            p.meleeTorsoTilt = lerp(-0.26, 0.35, sChop) * charFacing;
          }
        } else { // RECOVERY
          const recTimer = timer - wFrames - aFrames;
          const u = Math.min(1.0, Math.max(0.0, recTimer / Math.max(1, rFrames)));
          const s = ease(u);

          if (cfg.name === 'FOREHAND_SLASH') {
            meleeAngleOffset = lerp(cfg.arcEnd, 0.0, s);
            shiftForward = lerp(20.0, 0.0, s);
            shiftY = lerp(8.0, 0.0, s);
            leftHandLocalX = lerp(-4.0, 0.0, s);
            leftHandLocalY = lerp(-7.0, 0.0, s);
            p.meleeTorsoTilt = lerp(0.16, 0.0, s) * charFacing;
          } else if (cfg.name === 'BACKHAND_SLICE') {
            meleeAngleOffset = lerp(cfg.arcEnd, 0.0, s);
            shiftForward = lerp(18.0, 0.0, s);
            shiftY = lerp(-8.0, 0.0, s);
            leftHandLocalX = lerp(2.0, 0.0, s);
            leftHandLocalY = lerp(-3.0, 0.0, s);
            p.meleeTorsoTilt = lerp(-0.12, 0.0, s) * charFacing;
          } else if (cfg.name === 'LETHAL_THRUST' || cfg.type === 'THRUST') {
            shiftForward = 28.0 * (1.0 - s);
            leftHandLocalX = lerp(-10.0, 0.0, s);
            leftHandLocalY = lerp(3.0, 0.0, s);
            p.meleeTorsoTilt = 0.22 * charFacing * (1.0 - s);
          } else if (cfg.type === 'OVERHEAD_CHOP') {
            // Toporek Wyhamowanie (Recovery): elastyczne wygaszenie pędu, subtelne odbicie i powrót do opuszczonych rąk
            const sRec = ease(u);
            const rebound = Math.sin(u * Math.PI) * 4.5;
            meleeAngleOffset = lerp(1.15, 0.0, sRec) - rebound * 0.04;
            shiftForward = lerp(15.5, 0.0, sRec);
            shiftY = lerp(-9.5, 0.0, sRec) - rebound * 0.8;
            leftHandLocalX = lerp(-9.0, 0.0, sRec);
            leftHandLocalY = lerp(-4.0, 0.0, sRec);
            p.meleeTorsoTilt = lerp(0.35, 0.0, sRec) * charFacing;
          }
        }

        if (cfg.type === 'OVERHEAD_CHOP') {
          finalPivotX += shiftForward * charFacing;
          finalPivotY += shiftY;
        } else {
          const attackVectorAngle = (isMelee && typeof directAngle === 'number') ? directAngle : blendedAngle;
          finalPivotX += Math.cos(attackVectorAngle) * shiftForward * charFacing - Math.sin(attackVectorAngle) * shiftY * charFacing;
          finalPivotY += Math.sin(attackVectorAngle) * shiftForward + Math.cos(attackVectorAngle) * shiftY;
        }
      }
    } else if (p.meleeAttackTimer > 0 && !isMachete) {
      const meleeProg = p.meleeAttackTimer / 12;
      const thrustDist = Math.sin(meleeProg * Math.PI) * 14.0;
      finalPivotX += Math.cos(blendedAngle) * thrustDist * charFacing;
      finalPivotY += Math.sin(blendedAngle) * thrustDist;
    } else {
      const isMeleeStance = isKnife && !p.isProne;
      p.meleeTorsoTilt = isMeleeStance ? 0.04 * charFacing : 0;
    }
  }

  const aimAngleOffset = (typeof gripCfg.angleOffset === 'number') ? gripCfg.angleOffset : 0;
  const walkAngleOffset = (typeof gripCfg.walkAngleOffset === 'number') ? gripCfg.walkAngleOffset : aimAngleOffset;
  const effectiveAngleOffset = lerp(walkAngleOffset, aimAngleOffset, effectiveW);
  let proneAimAngle = blendedAngle + meleeAngleOffset + effectiveAngleOffset;

  if (p.isProne) {
    const proneColH = p.hitboxHeight || 26;
    const floorY = (typeof p.currentGroundY === 'number') ? p.currentGroundY : (p.groundY || (p.y + proneColH) || 560);
    const crawlP = p.crawlPhase || 0;
    const isCrawling = speed > 0.08;

    // Szeroki i naturalny zakres celowania z podparcia na łokciach w leżeniu
    // Umożliwia celowanie w górę (do -67.6 st) przy uniesieniu klatki oraz w dół (+24 st)
    const minProneAngle = -1.18;
    const maxProneAngle = 0.42;
    const rawProneAim = shoulderAimAngle + reloadAngleOffset + (gripCfg.angleOffset || 0);
    const fireAngle = Math.max(minProneAngle, Math.min(maxProneAngle, rawProneAim));

    // 1. Stabilna pozycja strzelecka z podparcia na łokciach (Prone Bipod/Elbow Rest Stance)
    let firePivotX, firePivotY;
    if (isTwoHandedHandgun || isPistol || isMelee) {
      // Pistolety, rewolwery i broń biała: stabilne wysunięcie rąk w przód przed klatkę piersiową
      const proneForwardReach = (weapon.id === 'GLOCK' || weapon.id === 'REVOLVER') ? 13.5 : (isKnife ? 13.0 : 15.0);
      firePivotX = rightShoulderX + Math.cos(fireAngle) * proneForwardReach * charFacing - Math.cos(fireAngle) * kickback * 0.5 * charFacing + reloadPivotShiftX;
      firePivotY = rightShoulderY + Math.sin(fireAngle) * proneForwardReach - Math.sin(fireAngle) * kickback * 0.5 + reloadPivotShiftY;
    } else if (isMinigun) {
      // Minigun w leżeniu (Ground Rest)
      const proneForwardReach = 11.5;
      firePivotX = rightShoulderX + Math.cos(fireAngle) * proneForwardReach * charFacing - Math.cos(fireAngle) * kickback * 0.5 * charFacing + reloadPivotShiftX;
      firePivotY = rightShoulderY + Math.sin(fireAngle) * proneForwardReach + 3.0 - Math.sin(fireAngle) * kickback * 0.5 + reloadPivotShiftY;
    } else {
      // Broń długa (karabinki, strzelby, snajperka, RPG): kolba oparta stabilnie o dołek strzelecki barku
      const stockButtX = rightShoulderX + 1.2 * charFacing;
      const stockButtY = rightShoulderY + 0.5;
      const effectiveStockLen = Math.max(8.0, stockLen);
      firePivotX = stockButtX + Math.cos(fireAngle) * effectiveStockLen * charFacing - Math.cos(fireAngle) * kickback * 0.65 * charFacing + reloadPivotShiftX;
      firePivotY = stockButtY + Math.sin(fireAngle) * effectiveStockLen - Math.sin(fireAngle) * kickback * 0.65 + reloadPivotShiftY;
    }

    // Bezpieczny prześwit nad podłożem (zamek i dłonie nie wnikają w grunt)
    firePivotY = Math.min(floorY - 8.5, firePivotY);

    // 2. Pozycja czołgania z bronią (Tactical Cradle Crawl)
    const crawlSwayX = isCrawling ? Math.cos(crawlP) * 2.8 * charFacing : 0;
    const crawlBobY = isCrawling ? Math.abs(Math.sin(crawlP)) * 1.4 : 0;
    const crawlPitch = -0.12 + Math.sin(crawlP) * 0.06 + reloadAngleOffset;
    const cradlePivotX = rightShoulderX + 7.5 * charFacing + crawlSwayX + reloadPivotShiftX;
    const cradlePivotY = (floorY - 9.5) - crawlBobY + reloadPivotShiftY;

    if (isCrawling) {
      // Podczas czołgania broń kołysze się przy ziemi, chyba że gracz aktywnie strzela / celuje
      const proneFireBlend = Math.min(1.0, w * 1.25);
      finalPivotX = lerp(cradlePivotX, firePivotX, proneFireBlend);
      finalPivotY = lerp(cradlePivotY, firePivotY, proneFireBlend);
      proneAimAngle = lerpAngle(crawlPitch, fireAngle, proneFireBlend);
    } else {
      // W spoczynku w leżeniu strzelec zawsze przyjmuje stabilną postawę strzelecką z podparcia na łokciach
      finalPivotX = firePivotX;
      finalPivotY = firePivotY;
      proneAimAngle = fireAngle;
    }

    if (!isReloading && !isTwoHandedHandgun && !isPistol && !isMelee) {
      leftHandLocalX = Math.min(12.0, leftHandLocalX);
    }
  }

  const nominalPivotX = finalPivotX, nominalPivotY = finalPivotY, nominalAngle = proneAimAngle;
  _wallPullScratch.pullback = 0; _wallPullScratch.tuckAngle = 0; _wallPullScratch.blocked = false;
  if (!isMelee && !p._isCreatorPreview && slingWeight < 1.0) {
    applySlopeAwareWeaponPullback(p, _proneSlopePivot, rightShoulderX, rightShoulderY, finalPivotX, finalPivotY, proneAimAngle, charFacing, gripCfg.barrelLen || 20, gripCfg.barrelOffsetY || 0, applyWeaponWallPullback, _wallPullScratch);
    finalPivotX = _wallPullScratch.pivotX; finalPivotY = _wallPullScratch.pivotY; proneAimAngle = _wallPullScratch.angle;
  }

  const aimRearGripX = (typeof gripCfg.rearGripX === 'number') ? gripCfg.rearGripX : 0;
  const walkRearGripX = (typeof gripCfg.walkRearGripX === 'number') ? gripCfg.walkRearGripX : aimRearGripX;
  const rearGripDistX = lerp(walkRearGripX, aimRearGripX, effectiveW);
  const aimRearGripY = (typeof gripCfg.rearGripY === 'number') ? gripCfg.rearGripY : 0;
  const walkRearGripY = (typeof gripCfg.walkRearGripY === 'number') ? gripCfg.walkRearGripY : aimRearGripY;
  const rearGripDistY = lerp(walkRearGripY, aimRearGripY, effectiveW);

  let rightHandWorldX = finalPivotX + (Math.cos(proneAimAngle) * rearGripDistX - Math.sin(proneAimAngle) * rearGripDistY) * charFacing;
  let rightHandWorldY = finalPivotY + (Math.sin(proneAimAngle) * rearGripDistX + Math.cos(proneAimAngle) * rearGripDistY);

  if (isAxe && !p.isProne && !p.meleeState) {
    rightHandWorldX -= axePalmOffsetX * charFacing;
    rightHandWorldY -= axePalmOffsetY;
  }
  let leftHandWorldX;
  let leftHandWorldY;

  if ((isAxe || isPistol || isKnife || isMachete) && !p.isProne) {
    // Lewa ręka: dynamiczna przeciwwaga (Counter-balance) w biegu, garda/zwis w spoczynku, chwyt oburęczny przy celowaniu
    const runSway = isMoving ? Math.sin(strideP) * 2.0 : 0;
    const breatheSway = !isMoving ? Math.sin(performance.now() * 0.003) * 0.6 : 0;
    const runTrailX = leftShoulderX + (10.5 + pumpXLeft) * charFacing;
    const runTrailY = leftShoulderY + 12.8 - pumpYLeft + headBobOffset;

    let idleTrailX = leftShoulderX - (1.2 + runSway * 0.4) * charFacing;
    let idleTrailY = leftShoulderY + 24.2 + headBobOffset + Math.abs(runSway) * 0.25 + breatheSway;
    if (isKnife) {
      idleTrailX = rightShoulderX + (2.0 + Math.cos(directAngle) * 5.0) * charFacing;
      idleTrailY = rightShoulderY + 4.0 + headBobOffset + Math.sin(directAngle) * 4.0;
    } else if (isMachete) {
      idleTrailX = leftShoulderX + (10.0 + Math.cos(directAngle) * 3.5) * charFacing;
      idleTrailY = leftShoulderY + 6.0 + headBobOffset + Math.sin(directAngle) * 2.5;
    }

    const trailX = lerp(idleTrailX, runTrailX, wRun);
    const trailY = lerp(idleTrailY, runTrailY, wRun);

    if (isPistol) {
      const gripTargetX = finalPivotX + (Math.cos(proneAimAngle) * leftHandLocalX - Math.sin(proneAimAngle) * leftHandLocalY) * charFacing;
      const gripTargetY = finalPivotY + (Math.sin(proneAimAngle) * leftHandLocalX + Math.cos(proneAimAngle) * leftHandLocalY);
      const pistolGripBlend = isReloading ? 1.0 : w;
      leftHandWorldX = lerp(trailX, gripTargetX, pistolGripBlend);
      leftHandWorldY = lerp(trailY, gripTargetY, pistolGripBlend);
    } else {
      leftHandWorldX = trailX + (leftHandLocalX || 0) * charFacing;
      leftHandWorldY = trailY + (leftHandLocalY || 0);
    }
  } else {
    leftHandWorldX = finalPivotX + (Math.cos(proneAimAngle) * leftHandLocalX - Math.sin(proneAimAngle) * leftHandLocalY) * charFacing;
    leftHandWorldY = finalPivotY + (Math.sin(proneAimAngle) * leftHandLocalX + Math.cos(proneAimAngle) * leftHandLocalY);
  }

  if (slingWeight > 0) {
    finalPivotX = lerp(finalPivotX, slingPivotX, slingWeight);
    finalPivotY = lerp(finalPivotY, slingPivotY, slingWeight);
    proneAimAngle = lerpAngle(proneAimAngle, slingAngle, slingWeight);
    rightHandWorldX = lerp(rightHandWorldX, slingPivotX + 2 * charFacing, slingWeight);
    rightHandWorldY = lerp(rightHandWorldY, slingPivotY + 3, slingWeight);
    leftHandWorldX = lerp(leftHandWorldX, slingPivotX + (isSniper ? 18 : 14) * charFacing, slingWeight);
    leftHandWorldY = lerp(leftHandWorldY, slingPivotY + 2, slingWeight);
  }

  const barrelLength = gripCfg.barrelLen;
  const bladeReach = (wepKey === 'MACHETE' ? 25.5 : (wepKey === 'AXE' ? 26.0 : 22.0));
  const hiltReach = (wepKey === 'MACHETE' ? 1.6 : 0.5);
  const tipX = finalPivotX + Math.cos(proneAimAngle) * bladeReach * charFacing;
  const tipY = finalPivotY + Math.sin(proneAimAngle) * bladeReach;
  const hiltX = finalPivotX + Math.cos(proneAimAngle) * hiltReach * charFacing;
  const hiltY = finalPivotY + Math.sin(proneAimAngle) * hiltReach;

  const h = _holdScratch;
  h.pivotX = finalPivotX; h.pivotY = finalPivotY; h.angle = proneAimAngle; h.charFacing = charFacing;
  h.nominalPivotX = nominalPivotX; h.nominalPivotY = nominalPivotY; h.nominalAngle = nominalAngle;
  h.wallPullback = _wallPullScratch.pullback; h.wallTuckAngle = _wallPullScratch.tuckAngle; h.wallBlocked = _wallPullScratch.blocked;
  h.hipX = hipX; h.hipY = hipY; h.torsoTilt = p.pose?.torsoTilt || p.torsoTilt || 0;
  h.rightShoulderX = rightShoulderX; h.rightShoulderY = rightShoulderY;
  h.shoulderPocketX = shoulderPocketX; h.shoulderPocketY = shoulderPocketY; h.aimX = aimX; h.aimY = aimY;
  h.weight = w; h.kickback = kickback; h.muzzleRise = muzzleRise;
  h.rightHandTarget.x = rightHandWorldX; h.rightHandTarget.y = rightHandWorldY;
  h.leftHandTarget.x = leftHandWorldX; h.leftHandTarget.y = leftHandWorldY;
  h.leftHandLocal.x = leftHandLocalX; h.leftHandLocal.y = leftHandLocalY;
  h.barrelLen = barrelLength;
  h.barrelOffsetY = (typeof gripCfg.barrelOffsetY === 'number') ? gripCfg.barrelOffsetY : 0;
  h.chuteOffsetX = (typeof gripCfg.chuteOffsetX === 'number') ? gripCfg.chuteOffsetX : 14.71;
  h.chuteOffsetY = (typeof gripCfg.chuteOffsetY === 'number') ? gripCfg.chuteOffsetY : 10.63;
  h.bladeTip.x = tipX; h.bladeTip.y = tipY; h.bladeHilt.x = hiltX; h.bladeHilt.y = hiltY;
  h.isMagInGun = isMagInGun; h.heldMag = heldMag; h.boltOffset = boltOffset;
  h.cylinderSwing = cylinderSwing || 0; h.breakAngle = breakAngle || 0;
  h.isTwoHandedHandgun = !!isTwoHandedHandgun;
  h.straightArms = !!(isTwoHandedHandgun && !p.isProne && w > 0.40 && !isReloading);
  return h;
}

if (typeof window !== 'undefined') { window.getWeaponHoldTransform = getWeaponHoldTransform; }

export function getMuzzlePosition(shooter, weapon) {
  const hold = getWeaponHoldTransform(shooter);
  const localMuzzleX = hold.barrelLen || 20;
  const localMuzzleY = hold.barrelOffsetY || 0;
  const c = Math.cos(hold.angle), s = Math.sin(hold.angle);
  const muzzleX = hold.pivotX + (c * localMuzzleX - s * localMuzzleY) * hold.charFacing;
  const muzzleY = hold.pivotY + (s * localMuzzleX + c * localMuzzleY);
  const barrelAngle = Math.atan2(s, c * hold.charFacing);
  const nomAng = (typeof hold.nominalAngle === 'number') ? hold.nominalAngle : hold.angle;
  const nc = Math.cos(nomAng), ns = Math.sin(nomAng);
  const nomPivX = (typeof hold.nominalPivotX === 'number') ? hold.nominalPivotX : hold.pivotX;
  const nomPivY = (typeof hold.nominalPivotY === 'number') ? hold.nominalPivotY : hold.pivotY;
  const m = _muzzleScratch;
  m.muzzleX = muzzleX; m.muzzleY = muzzleY;
  m.nominalMuzzleX = nomPivX + (nc * localMuzzleX - ns * localMuzzleY) * hold.charFacing;
  m.nominalMuzzleY = nomPivY + (ns * localMuzzleX + nc * localMuzzleY);
  m.nominalBarrelAngle = Math.atan2(ns, nc * hold.charFacing);
  m.shoulderX = hold.rightShoulderX; m.shoulderY = hold.rightShoulderY;
  m.aimAngle = hold.angle; m.barrelAngle = barrelAngle; m.charFacing = hold.charFacing;
  m.barrelLen = localMuzzleX; m.barrelOffsetY = localMuzzleY;
  m.aimX = hold.aimX; m.aimY = hold.aimY;
  m.gunPivotX = hold.pivotX; m.gunPivotY = hold.pivotY;
  return projectMuzzleToWorldOnSlope(shooter, m);
}

/**
 * Pobranie obiektu stanu amunicji dla danego strzelca i broni
 */
export function getWeaponAmmo(shooter, weapon = shooter?.currentWeapon) {
  if (!shooter) return null;
  const wepId = weapon?.id || (typeof weapon === 'string' ? weapon : 'AK47');
  if (!shooter.ammo) {
    shooter.ammo = {};
  }
  if (!shooter.ammo[wepId]) {
    const baseWep = WEAPONS[wepId] || WEAPONS.AK47;
    const magSize = baseWep.magSize || (wepId === 'SHOTGUN' ? 8 : (wepId === 'SNIPER' ? 5 : 30));
    const reserveAmmo = baseWep.reserveAmmo ?? (wepId === 'SHOTGUN' ? 64 : (wepId === 'SNIPER' ? 25 : 90));
    const reloadTime = baseWep.reloadTime || (wepId === 'SHOTGUN' ? 2.5 : (wepId === 'SNIPER' ? 2.8 : 2.0));
    shooter.ammo[wepId] = {
      magSize,
      currentAmmo: magSize,
      reserveAmmo,
      reloadTime,
      reloadDuration: Math.round(reloadTime * 60),
      isReloading: false,
      reloadTimer: 0
    };
  }
  return shooter.ammo[wepId];
}

/**
 * Rozpoczęcie przeładowania bieżącej broni gracza
 */
export function reloadWeapon(shooter, weapon = shooter?.currentWeapon) {
  if (!shooter || shooter.isDead) return false;
  const ammo = getWeaponAmmo(shooter, weapon);
  if (!ammo) return false;
  if (ammo.isReloading) return false;
  if (ammo.currentAmmo >= ammo.magSize) return false;
  if (ammo.reserveAmmo <= 0) return false;

  ammo.isReloading = true;
  ammo.reloadDuration = ammo.reloadDuration || Math.round((ammo.reloadTime || 2.0) * 60);
  ammo.reloadTimer = ammo.reloadDuration;
  ammo._magEjected = false;
  ammo._pumpEjected = false;
  ammo._cylCasingsEjected = false;
  ammo._sawedCasingsEjected = false;
  shooter.isReloading = true;
  shooter.reloadTimer = ammo.reloadTimer;
  shooter.reloadDuration = ammo.reloadDuration;
  shooter.reloadProgress = 0;
  playSound('weapon_reload_start', {
    x: shooter.x + (shooter.w || 24) * 0.5,
    y: shooter.y + (shooter.h || 70) * 0.45
  });
  return true;
}

/**
 * Anulowanie przeładowania (np. przy zmianie broni)
 */
export function cancelReload(shooter, weapon = shooter?.currentWeapon) {
  if (!shooter) return;
  const ammo = getWeaponAmmo(shooter, weapon);
  if (ammo) {
    ammo.isReloading = false;
    ammo.reloadTimer = 0;
    ammo._magEjected = false;
    ammo._pumpEjected = false;
    ammo._cylCasingsEjected = false;
    ammo._sawedCasingsEjected = false;
  }
  shooter.isReloading = false;
  shooter.reloadTimer = 0;
  shooter.reloadProgress = 0;
}

/**
 * Wystrzał z broni z obsługą amunicji i automatycznego przeładowania
 */
