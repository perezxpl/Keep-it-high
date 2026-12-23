// =========================================================================
// JS/SHOP/UI.JS - SKLEP LEGENDARNY, KOSTIUMY, ZESTAWY I ZYWA PRZYMIERZALNIA
// Obsluguje pojedyncze przedmioty, 3 Legendarne Kostiumy (wyzwania + zakup),
// Zestaw Serafina (1-click equip) oraz Aureole Serafina.
// ZERO emotikonow, ZERO backdrop-filter, ZERO ciezkich cieni
// =========================================================================

import { playUiClick, playUiHover } from '../audio/index.js';
import { drawPlayer, getLocalPlayerCustomVisuals } from '../player/renderer.js';
import { preloadLegendaryCosmeticSprites } from '../player/renderer/legendaryCosmetics.js';
import { CLASSES } from '../classes/index.js';
import {
  SHOP_CATALOG,
  SHOP_BUNDLES,
  SHOP_CATEGORIES,
  getShopEntryById,
  getBundleItems,
  getShopItemsByCategory,
  formatShopPrice
} from './catalog.js';
import {
  shopState,
  isItemOwned,
  isItemEarnedByChallenge,
  isBundleOwned,
  getBundleOwnedCount,
  isItemEquipped,
  isBundleFullyEquipped,
  equipShopBundle,
  toggleEquipShopItem,
  getEquippedShopCosmetics,
  syncShopCosmeticsToPlayer
} from './state.js';
import { getChallengeStatusForItem } from './challenges.js';
import { requestPurchase } from './service.js';

const previewRuntime = {
  rafId: null,
  dummy: null,
  canvas: null,
  lastItemId: null
};

// Pre-alokowane drobiny podgladu w przymierzalni (zero alokacji per frame)
const PREVIEW_PARTICLES = [];
for (let i = 0; i < 22; i++) {
  PREVIEW_PARTICLES.push({
    phase: i / 22,
    xOff: Math.sin(i * 2.35) * 34,
    speed: 0.48 + (i % 5) * 0.13,
    size: 3.2 + (i % 3) * 1.4,
    rotDir: (i % 2 === 0) ? 1 : -1
  });
}

// Wielowarstwowe ikony inline SVG dla 3 legendarnych kostiumow (bez <defs> ID)
const COSTUME_SVG_ICONS = Object.freeze({
  costume_seraphim: `<svg class="shop-item-svg" viewBox="0 0 128 128" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
    <g stroke="#0A0D12" stroke-width="2.2" stroke-linejoin="round">
      <path d="M22 114 L32 82 L49 74 L79 74 L96 82 L106 114 Z" fill="#1A202B"/>
      <path d="M26 106 L34 80 L50 75 L46 98 L30 110 Z" fill="#EDEAE0"/>
      <path d="M102 106 L94 80 L78 75 L82 98 L98 110 Z" fill="#B8C0CC"/>
      <path d="M46 78 L82 78 L78 114 L50 114 Z" fill="#EDEAE0"/>
      <path d="M64 78 L82 78 L78 114 L64 114 Z" fill="#D4D9E2"/>
      <path d="M51 82 L64 88 L77 82 L75 88 L64 94 L53 88 Z" fill="#F5C451"/>
      <path d="M64 94 L71 101 L64 109 L57 101 Z" fill="#F5C451"/>
      <path d="M64 97 L68 101 L64 105 L60 101 Z" fill="#FFF6CC" stroke="none"/>
      <path d="M54 66 L74 66 L76 80 L52 80 Z" fill="#1A202B"/>
      <path d="M40 48 C40 24 51 14 64 14 C77 14 88 24 88 48 L85 68 L64 76 L43 68 Z" fill="#EDEAE0"/>
      <path d="M64 14 C77 14 88 24 88 48 L85 68 L64 76 Z" fill="#C4CBD6"/>
      <path d="M60 12 L68 12 L67 42 L61 42 Z" fill="#F5C451"/>
      <path d="M43 44 L64 38 L85 44 L81 60 L64 65 L47 60 Z" fill="#F5C451"/>
      <path d="M48 47 L63 42 L61 49 L49 53 Z" fill="#FFF6CC" stroke="none"/>
      <path d="M66 43 L81 47 L79 52 L66 48 Z" fill="#D49B2A" stroke="none"/>
      <path d="M48 63 L64 68 L80 63 L76 72 L64 76 L52 72 Z" fill="#252E3D"/>
      <path d="M29 86 L46 80 L45 85 L31 90 Z" fill="#F5C451"/>
      <path d="M99 86 L82 80 L83 85 L97 90 Z" fill="#C99428"/>
    </g>
  </svg>`,

  costume_cyber_ronin: `<svg class="shop-item-svg" viewBox="0 0 128 128" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
    <g stroke="#0A0D12" stroke-width="2.2" stroke-linejoin="round">
      <path d="M16 112 L26 84 L48 76 L80 76 L102 84 L112 112 Z" fill="#171C26"/>
      <path d="M14 96 L28 76 L49 74 L44 90 L22 104 Z" fill="#2A3345"/>
      <path d="M114 96 L100 76 L79 74 L84 90 L106 104 Z" fill="#1E2534"/>
      <path d="M18 106 L30 92 L46 89 L42 102 L24 114 Z" fill="#232B3B"/>
      <path d="M110 106 L98 92 L82 89 L86 102 L104 114 Z" fill="#171D29"/>
      <path d="M26 78 L47 75 L46 80 L25 83 Z" fill="#FF5C18"/>
      <path d="M102 78 L81 75 L82 80 L103 83 Z" fill="#FF8A00"/>
      <path d="M47 79 L81 79 L77 114 L51 114 Z" fill="#222A3A"/>
      <path d="M51 89 L77 89 L76 96 L52 96 Z" fill="#323D52"/>
      <path d="M52 100 L76 100 L75 107 L53 107 Z" fill="#2A3345"/>
      <path d="M56 83 L72 83 L69 87 L59 87 Z" fill="#FF8A00"/>
      <path d="M36 52 L28 70 L46 74 L82 74 L100 70 L92 52 Z" fill="#1F2736"/>
      <path d="M38 46 L44 22 L64 14 L84 22 L90 46 L84 62 L64 70 L44 62 Z" fill="#171C26"/>
      <path d="M44 24 L64 16 L84 24 L88 42 L64 36 L40 42 Z" fill="#2A3345"/>
      <path d="M64 10 L70 28 L64 35 L58 28 Z" fill="#FF5C18"/>
      <path d="M42 26 L56 32 L54 36 L39 32 Z" fill="#FF8A00"/>
      <path d="M86 26 L72 32 L74 36 L89 32 Z" fill="#FF8A00"/>
      <path d="M44 43 L64 39 L84 43 L81 50 L64 47 L47 50 Z" fill="#0B0E14"/>
      <path d="M47 45 L64 42 L81 45 L79 48 L64 45 L49 48 Z" fill="#FF8A00" stroke="none"/>
      <path d="M53 45 L64 43 L75 45 L64 45.6 Z" fill="#FFE082" stroke="none"/>
      <path d="M45 53 L64 50 L83 53 L79 69 L64 75 L49 69 Z" fill="#2A3242"/>
      <path d="M50 58 L56 64 L60 58 L64 65 L68 58 L72 64 L78 58 L75 68 L64 72 L53 68 Z" fill="#D6D1C4"/>
      <path d="M54 64 L58 58 L61 65 L64 59 L67 65 L70 58 L74 64" stroke="#0A0D12" stroke-width="1.6" fill="none"/>
    </g>
  </svg>`,

  costume_reaper_ghost: `<svg class="shop-item-svg" viewBox="0 0 128 128" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
    <g stroke="#0A0D12" stroke-width="2.2" stroke-linejoin="round">
      <path d="M18 114 L29 80 L48 72 L80 72 L99 80 L110 114 Z" fill="#1A1F28"/>
      <path d="M36 74 L48 64 L80 64 L92 74 L84 86 L44 86 Z" fill="#272F3E"/>
      <path d="M44 84 L84 84 L80 114 L48 114 Z" fill="#353F50"/>
      <path d="M49 74 L57 74 L55 114 L47 114 Z" fill="#7D889B"/>
      <path d="M71 74 L79 74 L81 114 L73 114 Z" fill="#7D889B"/>
      <rect x="52" y="94" width="24" height="14" rx="1" fill="#222936"/>
      <path d="M35 66 C34 32 45 14 64 14 C83 14 94 32 93 66 L85 78 L64 82 L43 78 Z" fill="#1A1F28"/>
      <path d="M40 42 C41 24 50 18 64 18 C78 18 87 24 88 42 L84 48 L44 48 Z" fill="#2A3240"/>
      <path d="M44 46 L84 46 L82 64 L74 74 L64 78 L54 74 L46 64 Z" fill="#E8E4D8"/>
      <path d="M64 46 L84 46 L82 64 L74 74 L64 78 Z" fill="#CFCAC0"/>
      <path d="M49 52 L60 54 L58 61 L50 59 Z" fill="#0B0E14"/>
      <path d="M79 52 L68 54 L70 61 L78 59 Z" fill="#0B0E14"/>
      <path d="M64 59 L67 65 L61 65 Z" fill="#0B0E14"/>
      <path d="M55 69 L73 69 M57 67 L57 74 M61 67 L61 75 M67 67 L67 75 M71 67 L71 74" stroke="#0B0E14" stroke-width="1.8"/>
      <rect x="39" y="29" width="50" height="14" rx="3" fill="#232B38"/>
      <circle cx="48" cy="36" r="6" fill="#12161E"/>
      <circle cx="64" cy="34" r="6.5" fill="#12161E"/>
      <circle cx="80" cy="36" r="6" fill="#12161E"/>
      <circle cx="48" cy="36" r="3.4" fill="#FF9E1B" stroke="none"/>
      <circle cx="64" cy="34" r="3.8" fill="#FF9E1B" stroke="none"/>
      <circle cx="80" cy="36" r="3.4" fill="#FF9E1B" stroke="none"/>
      <circle cx="47.5" cy="35.3" r="1.4" fill="#FFF0B8" stroke="none"/>
      <circle cx="63.5" cy="33.2" r="1.6" fill="#FFF0B8" stroke="none"/>
      <circle cx="79.5" cy="35.3" r="1.4" fill="#FFF0B8" stroke="none"/>
    </g>
  </svg>`
});

function getItemArtworkHtml(item) {
  if (!item) return '';
  if (item.iconType && COSTUME_SVG_ICONS[item.iconType]) {
    return COSTUME_SVG_ICONS[item.iconType];
  }
  if (!item.iconUrl) return '';
  return `<img class="shop-item-img" src="${item.iconUrl}" alt="${item.name}" loading="eager" decoding="async" draggable="false" />`;
}

function getShopContainer() {
  if (typeof document === 'undefined') return null;
  return document.getElementById('shop-screen');
}

function closeShopScreen() {
  playUiClick();
  stopShopPreviewLoop();
  if (typeof window !== 'undefined' && typeof window.setGameState === 'function') {
    const prev = window.GAME_STATE?.previous;
    const target = (prev && prev !== 'SHOP' && prev !== 'PLAYING') ? prev : 'MENU';
    window.setGameState(target);
  }
}

export function stopShopPreviewLoop() {
  if (previewRuntime.rafId !== null && typeof cancelAnimationFrame === 'function') {
    cancelAnimationFrame(previewRuntime.rafId);
  }
  previewRuntime.rafId = null;
  previewRuntime.canvas = null;
}

function ensurePreviewDummy() {
  if (previewRuntime.dummy) return previewRuntime.dummy;
  const bodyDef = CLASSES?.STRIKER?.body || { w: 24, h: 70, thighLen: 25, shinLen: 24, upperArmLen: 14, forearmLen: 13 };
  previewRuntime.dummy = {
    _isCreatorPreview: true,
    _isLobbyPreview: true,
    onGround: true,
    isJumping: false,
    isProne: false,
    isCrouching: false,
    state: 'STAND',
    vx: 0,
    vy: 0,
    x: -bodyDef.w / 2,
    y: -bodyDef.h,
    w: bodyDef.w,
    h: bodyDef.h,
    currentGroundY: 0,
    groundY: 0,
    pelvisY: -11.8,
    facing: 1,
    yaw: 0,
    gaitMode: 'IDLE',
    stridePhase: 0,
    torsoTilt: 0,
    torsoTiltVel: 0,
    headPitch: 0,
    headBob: 0,
    headBobVel: 0,
    kneeJuggleWeight: 0,
    thighLen: bodyDef.thighLen,
    shinLen: bodyDef.shinLen,
    upperArmLen: bodyDef.upperArmLen,
    forearmLen: bodyDef.forearmLen,
    hp: 100,
    maxHp: 100,
    hasHead: true,
    decapitated: false,
    isGibbed: false,
    dismembered: { armFront: false, armBack: false, legFront: false, legBack: false },
    isDead: false,
    staggerTimer: 0,
    jetFuel: 144,
    jetMax: 144,
    isJetpacking: false,
    hasJetpack: true,
    hasRocketBoots: false,
    equipment: { jetpack: true, rocketBoots: false },
    hasHelmet: false,
    hasVest: false,
    currentClass: CLASSES?.STRIKER || null,
    loadout: {
      pocket1: { slots: ['AK47', 'GLOCK', 'KNIFE'], activeSlotIndex: 0 },
      pocket2: { throwables: ['GRENADE'], activeThrowableIndex: 0 }
    },
    currentWeapon: null,
    isHolstered: true,
    holsterWeight: 1.0,
    aimAngle: 0.04,
    aimX: 160,
    aimY: -44,
    rocketBoots: { dashing: false, isKeyCharging: false, isTouchCharging: false },
    pose: { initialized: false }
  };
  return previewRuntime.dummy;
}

function drawPreviewAmbientFx(ctx, entry, activeCos, pivotX, floorY, cssW, cssH, scale, nowSec) {
  const isAngel = activeCos.jetpackSkin === 'angel_wings';
  const isObsidian = activeCos.jetpackSkin === 'obsidian_cyber_wings';
  const isReaper = activeCos.jetpackSkin === 'reaper_wings';
  const isPhoenix = activeCos.trailEffect === 'phoenix_trail';
  const bootSkin = activeCos.bootsSkin || null;
  const isHermes = !!bootSkin;
  const isCostume = entry.category === 'COSTUME';

  ctx.save();

  if (isPhoenix) {
    ctx.globalCompositeOperation = 'lighter';
    for (let r = 0; r < 2; r++) {
      const rp = (nowSec * 0.85 + r * 0.5) % 1;
      const rx = (22 + rp * 34) * Math.min(1.25, scale * 0.65);
      const ry = 4.5 + rp * 5.0;
      ctx.globalAlpha = (1 - rp) * 0.48;
      ctx.strokeStyle = r === 0 ? '#ff7614' : '#facc15';
      ctx.lineWidth = 1.8 - rp * 0.9;
      ctx.beginPath();
      ctx.ellipse(pivotX, floorY, rx, ry, 0, 0, Math.PI * 2);
      ctx.stroke();
    }
    for (let i = 0; i < PREVIEW_PARTICLES.length; i++) {
      const e = PREVIEW_PARTICLES[i];
      const p = (nowSec * e.speed + e.phase) % 1;
      const ex = pivotX + e.xOff * 0.95 + Math.sin(nowSec * 4.5 + i) * 9;
      const ey = floorY - p * (cssH * 0.78);
      const fade = Math.sin(p * Math.PI);
      const sz = e.size * (0.65 + (1 - p) * 0.65);

      ctx.globalAlpha = fade * 0.82;
      if (i % 3 === 0) {
        ctx.save();
        ctx.translate(ex, ey);
        ctx.rotate(nowSec * 2.2 * e.rotDir + i);
        ctx.fillStyle = '#facc15';
        ctx.beginPath();
        ctx.moveTo(-sz * 1.4, 0);
        ctx.quadraticCurveTo(0, -sz * 0.6, sz * 1.4, 0);
        ctx.quadraticCurveTo(0, sz * 0.6, -sz * 1.4, 0);
        ctx.closePath();
        ctx.fill();
        ctx.restore();
      } else {
        ctx.fillStyle = (i % 2 === 0) ? '#ff5c18' : '#ff8a00';
        ctx.beginPath();
        ctx.moveTo(ex, ey - sz * 1.6);
        ctx.quadraticCurveTo(ex + sz * 0.85, ey, ex, ey + sz * 0.85);
        ctx.quadraticCurveTo(ex - sz * 0.85, ey, ex, ey - sz * 1.6);
        ctx.closePath();
        ctx.fill();

        ctx.fillStyle = '#fffbeb';
        ctx.beginPath();
        ctx.moveTo(ex, ey - sz * 0.75);
        ctx.lineTo(ex + sz * 0.35, ey + sz * 0.2);
        ctx.lineTo(ex, ey + sz * 0.45);
        ctx.lineTo(ex - sz * 0.35, ey + sz * 0.2);
        ctx.closePath();
        ctx.fill();
      }
    }
  } else if ((isAngel || isObsidian || isReaper) && !isCostume) {
    const ringP = (nowSec * 1.15) % 1;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = (1 - ringP) * 0.45;
    ctx.strokeStyle = isAngel ? '#f5c451' : (isReaper ? '#e8e4d8' : '#ff5c18');
    ctx.lineWidth = 1.8 - ringP * 1.0;
    ctx.beginPath();
    ctx.ellipse(pivotX - 10, floorY - 6, (22 + ringP * 38) * Math.min(1.25, scale * 0.65), 5 + ringP * 5, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();

    const count = 14;
    for (let i = 0; i < count; i++) {
      const e = PREVIEW_PARTICLES[i];
      const p = (nowSec * (e.speed * 0.8) + e.phase) % 1;
      const ex = pivotX - 28 * Math.min(1.4, scale * 0.7) + e.xOff * 0.85 + Math.sin(nowSec * 3.4 + i) * 9;
      const ey = floorY - cssH * (0.14 + (1 - p) * 0.58);
      const fade = Math.sin(p * Math.PI);

      if (isAngel || isReaper) {
        if (i % 2 === 0) {
          ctx.globalCompositeOperation = 'source-over';
          ctx.globalAlpha = fade * 0.92;
          ctx.save();
          ctx.translate(ex, ey);
          ctx.rotate(Math.sin(nowSec * 5.2 + i) * 0.65);
          const sz = e.size * 1.1;
          ctx.fillStyle = isReaper
            ? ((i % 4 === 0) ? '#334155' : '#1a1f28')
            : ((i % 4 === 0) ? '#f5c451' : '#faf6ec');
          ctx.strokeStyle = isReaper ? '#e8e4d8' : '#222733';
          ctx.lineWidth = 0.6;
          ctx.beginPath();
          ctx.moveTo(-sz * 1.35, 0.2);
          ctx.quadraticCurveTo(0, -sz * 0.62, sz * 1.35, -0.2);
          ctx.quadraticCurveTo(0, sz * 0.55, -sz * 1.35, 0.2);
          ctx.closePath();
          ctx.fill();
          ctx.stroke();
          ctx.restore();
        } else {
          ctx.globalCompositeOperation = 'lighter';
          const twinkle = 0.65 + 0.35 * Math.sin(nowSec * 14 + i);
          const sz = e.size * 0.82 * twinkle;
          ctx.globalAlpha = fade * (isReaper ? 0.78 : 0.9);
          ctx.fillStyle = isReaper
            ? ((i % 3 === 0) ? '#ff9e1b' : '#e8e4d8')
            : ((i % 3 === 0) ? '#fffbeb' : '#f5c451');
          ctx.beginPath();
          ctx.moveTo(ex, ey - sz * 1.4);
          ctx.lineTo(ex + sz * 0.35, ey - sz * 0.35);
          ctx.lineTo(ex + sz * 1.4, ey);
          ctx.lineTo(ex + sz * 0.35, ey + sz * 0.35);
          ctx.lineTo(ex, ey + sz * 1.4);
          ctx.lineTo(ex - sz * 0.35, ey + sz * 0.35);
          ctx.lineTo(ex - sz * 1.4, ey);
          ctx.lineTo(ex - sz * 0.35, ey - sz * 0.35);
          ctx.closePath();
          ctx.fill();
        }
      } else {
        if (i % 3 === 0) {
          ctx.globalCompositeOperation = 'source-over';
          ctx.globalAlpha = fade * 0.9;
          ctx.save();
          ctx.translate(ex, ey);
          ctx.rotate(nowSec * 3.8 * e.rotDir + i);
          const sz = e.size * 0.95;
          ctx.fillStyle = '#161b26';
          ctx.strokeStyle = '#ff8a00';
          ctx.lineWidth = 0.9;
          ctx.beginPath();
          ctx.moveTo(-sz, -sz * 0.35);
          ctx.lineTo(sz * 0.2, -sz * 0.65);
          ctx.lineTo(sz, sz * 0.15);
          ctx.lineTo(-sz * 0.3, sz * 0.65);
          ctx.closePath();
          ctx.fill();
          ctx.stroke();
          ctx.restore();
        } else {
          ctx.globalCompositeOperation = 'lighter';
          ctx.globalAlpha = fade * 0.92;
          ctx.save();
          ctx.translate(ex, ey);
          ctx.rotate(2.35);
          const len = e.size * 1.9;
          ctx.fillStyle = (i % 2 === 0) ? '#ff5c18' : '#facc15';
          ctx.beginPath();
          ctx.moveTo(len, 0);
          ctx.lineTo(-len * 0.8, -1.5);
          ctx.lineTo(-len, 0);
          ctx.lineTo(-len * 0.8, 1.5);
          ctx.closePath();
          ctx.fill();
          ctx.restore();
        }
      }
    }
  } else if (isHermes && !isCostume) {
    const streakA = bootSkin === 'ronin_boots' ? '#ff5c18' : (bootSkin === 'reaper_boots' ? '#e8e4d8' : '#f5c451');
    const streakB = bootSkin === 'ronin_boots' ? '#ff9d2e' : (bootSkin === 'reaper_boots' ? '#ff9e1b' : '#fff3c4');
    ctx.globalCompositeOperation = 'lighter';
    for (let i = 0; i < 6; i++) {
      const p = (nowSec * 1.8 + i * 0.17) % 1;
      const lx = pivotX - 8 - p * 95;
      const ly = floorY - 6 - (i % 3) * 11;
      ctx.globalAlpha = (1 - p) * 0.58;
      ctx.fillStyle = (i % 2 === 0) ? streakA : streakB;
      ctx.fillRect(lx - 18, ly, 22 * (1 - p * 0.4), 1.6);
    }
  }
  ctx.restore();
}

function drawPreviewFrame(canvas, entry) {
  if (!canvas || !entry || typeof canvas.getContext !== 'function') return;
  const stage = canvas.parentElement;
  const cssW = Math.max(120, Math.round((stage && stage.clientWidth) || canvas.width || 300));
  const cssH = Math.max(96, Math.round((stage && stage.clientHeight) || canvas.height || 200));
  const dpr = Math.min((typeof window !== 'undefined' && window.devicePixelRatio) || 1, 2);
  const targetW = Math.round(cssW * dpr);
  const targetH = Math.round(cssH * dpr);
  if (canvas.width !== targetW || canvas.height !== targetH) {
    canvas.width = targetW;
    canvas.height = targetH;
  }

  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  ctx.save();
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, cssW, cssH);

  const eq = getEquippedShopCosmetics();
  const isBundle = !!entry.isBundle;
  const isCostumeEntry = entry.category === 'COSTUME';

  const bundleItems = isBundle ? getBundleItems(entry.id) : [];
  const bundleSlotMap = {};
  for (let i = 0; i < bundleItems.length; i++) {
    const bi = bundleItems[i];
    if (bi && bi.equipSlot) bundleSlotMap[bi.equipSlot] = bi.id;
  }

  // Przymierzalnia laczy klikniety przedmiot z aktualnie zalozonymi pozostalymi slotami
  const previewWingSkin = isBundle
    ? (bundleSlotMap.jetpackSkin || eq.jetpackSkin)
    : (entry.equipSlot === 'jetpackSkin' ? entry.id : eq.jetpackSkin);
  const previewBootsSkin = isBundle
    ? (bundleSlotMap.bootsSkin || eq.bootsSkin)
    : (entry.equipSlot === 'bootsSkin' ? entry.id : eq.bootsSkin);
  const previewTrail = isBundle
    ? (bundleSlotMap.effectSkin || eq.effectSkin)
    : (entry.equipSlot === 'effectSkin' ? entry.id : eq.effectSkin);
  const previewHalo = isBundle
    ? (bundleSlotMap.headSkin || eq.headSkin)
    : (entry.equipSlot === 'headSkin' ? entry.id : eq.headSkin);
  const previewCostume = isBundle
    ? (bundleSlotMap.costumeSkin || eq.costumeSkin)
    : (isCostumeEntry ? entry.id : eq.costumeSkin);

  const isWingFocus = (entry.equipSlot === 'jetpackSkin' || (isBundle && !!bundleSlotMap.jetpackSkin));
  const isHermesFocus = (entry.equipSlot === 'bootsSkin');
  const isHaloFocus = (entry.equipSlot === 'headSkin');
  const isPhoenixFocus = (entry.id === 'phoenix_trail');
  const hasWingsVisible = !!previewWingSkin;
  const hasHaloVisible = !!previewHalo;
  const hasHermesVisible = !!previewBootsSkin;

  const floorY = Math.round(cssH * (hasWingsVisible || hasHaloVisible ? 0.90 : 0.88));
  const baseScale = Math.max(0.72, Math.min(2.05, (cssH * 0.62) / 88, (cssW * 0.64) / 92));
  const scale = isCostumeEntry
    ? Math.min(2.14, baseScale * 1.06)
    : (isHermesFocus ? Math.min(2.22, baseScale * 1.08) : (isHaloFocus ? Math.min(2.12, baseScale * 1.04) : baseScale));
  const pivotX = cssW * (hasWingsVisible ? 0.58 : (isHermesFocus ? 0.54 : 0.50));
  const nowSec = (typeof performance !== 'undefined' ? performance.now() : Date.now()) * 0.001;

  // Podest swietlny pod stopami operatora
  ctx.strokeStyle = entry.accentColor;
  ctx.globalAlpha = 0.55;
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.ellipse(pivotX, floorY, 34 * Math.min(1.3, scale * 0.65), 6.5, 0, 0, Math.PI * 2);
  ctx.stroke();

  ctx.globalAlpha = 0.16;
  ctx.fillStyle = entry.accentColor;
  ctx.beginPath();
  ctx.ellipse(pivotX, floorY, 28 * Math.min(1.3, scale * 0.65), 5.0, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.globalAlpha = 1;

  // Konfiguracja manekina operatora w przymierzalni
  const dummy = ensurePreviewDummy();
  const baseVis = (typeof getLocalPlayerCustomVisuals === 'function' ? getLocalPlayerCustomVisuals() : {}) || {};

  dummy.gender = (typeof window !== 'undefined' && window.player?.gender) || baseVis.gender || 'male';
  dummy.facing = 1;
  dummy.yaw = 0;
  dummy.onGround = !isWingFocus;
  dummy.isJumping = isWingFocus;
  dummy.isJetpacking = isWingFocus;
  dummy.vy = isWingFocus ? (Math.cos(nowSec * 3.8) * 2.2 - 1.2) : 0;
  dummy.vx = isHermesFocus ? 3.2 : 0;
  dummy.hasJetpack = hasWingsVisible || isPhoenixFocus;
  dummy.hasRocketBoots = hasHermesVisible;
  dummy.equipment.jetpack = hasWingsVisible || isPhoenixFocus;
  dummy.equipment.rocketBoots = hasHermesVisible;
  dummy.rocketBoots.dashing = isHermesFocus && (Math.sin(nowSec * 3.0) > -0.25);
  dummy.rocketBoots.isKeyCharging = isHermesFocus && !dummy.rocketBoots.dashing;
  dummy.currentWeapon = null;
  dummy.isHolstered = true;
  dummy.holsterWeight = 1.0;
  dummy.customVisuals = {
    ...baseVis,
    gender: dummy.gender,
    hasVest: false,
    hasHelmet: false,
    hasRocketBoots: hasHermesVisible,
    jetpackColor: isPhoenixFocus ? '#f97316' : (baseVis.jetpackColor || '#00e5ff'),
    jetpackSkin: previewWingSkin,
    bootsSkin: previewBootsSkin,
    trailEffect: previewTrail,
    headSkin: previewHalo,
    costumeSkin: previewCostume
  };
  dummy._visualsDirty = true;

  const bobY = isWingFocus ? (Math.sin(nowSec * 3.8) * 3.0 - 3.0) : 0;

  ctx.save();
  ctx.translate(pivotX, floorY + bobY);
  ctx.scale(scale, scale);
  drawPlayer(ctx, 0, dummy);
  ctx.restore();

  drawPreviewAmbientFx(ctx, entry, dummy.customVisuals, pivotX, floorY, cssW, cssH, scale, nowSec);

  ctx.restore();
}

function startShopPreviewLoop(canvas, entry) {
  stopShopPreviewLoop();
  if (!canvas || !entry || typeof requestAnimationFrame !== 'function') return;
  previewRuntime.canvas = canvas;
  previewRuntime.lastItemId = entry.id;
  preloadLegendaryCosmeticSprites();

  const tick = () => {
    if (!shopState.isOpen || previewRuntime.canvas !== canvas || !canvas.isConnected) {
      previewRuntime.rafId = null;
      return;
    }
    const activeEntry = getShopEntryById(shopState.selectedItemId) || entry;
    drawPreviewFrame(canvas, activeEntry);
    previewRuntime.rafId = requestAnimationFrame(tick);
  };
  drawPreviewFrame(canvas, entry);
  previewRuntime.rafId = requestAnimationFrame(tick);
}

function renderCardChallengeBarHtml(entry) {
  const ch = entry && entry.challengeId ? getChallengeStatusForItem(entry.id) : null;
  if (!ch) return '';
  const pct = Math.round(ch.ratio * 100);
  const earned = ch.earnedByChallenge || ch.completed;
  const text = earned
    ? 'UKOŃCZONO — ZDOBYTO W WALCE'
    : `${ch.current} / ${ch.target} ${ch.unitLabel}`;
  return `
    <div class="shop-card-challenge${earned ? ' is-done' : ''}">
      <div class="shop-challenge-track">
        <div class="shop-challenge-fill" style="width:${pct}%"></div>
      </div>
      <span class="shop-challenge-counter">${text}</span>
    </div>
  `;
}

function renderDetailChallengeBoxHtml(entry) {
  const ch = entry && entry.challengeId ? getChallengeStatusForItem(entry.id) : null;
  if (!ch) return '';
  const pct = Math.round(ch.ratio * 100);
  const earned = ch.earnedByChallenge || ch.completed;
  const counterText = earned
    ? 'UKOŃCZONO — ZDOBYTO W WALCE'
    : `${ch.current} / ${ch.target} ${ch.unitLabel}`;
  return `
    <div class="shop-detail-challenge${earned ? ' is-done' : ''}">
      <div class="shop-detail-challenge-hdr">
        <span class="shop-detail-challenge-lbl">WYZWANIE PVP</span>
        ${earned ? '<span class="shop-earned-badge">ZDOBYTO W WALCE</span>' : `<span class="shop-detail-challenge-pct">${pct}%</span>`}
      </div>
      <div class="shop-detail-challenge-title">${ch.title}</div>
      <div class="shop-challenge-track">
        <div class="shop-challenge-fill" style="width:${pct}%"></div>
      </div>
      <div class="shop-detail-challenge-counter">${counterText}</div>
    </div>
  `;
}

function renderBundleCardHtml(bundle, selected) {
  const ownedAll = isBundleOwned(bundle.id);
  const ownedPartial = getBundleOwnedCount(bundle.id);
  const equippedAll = isBundleFullyEquipped(bundle.id);
  const items = getBundleItems(bundle.id);
  const statusText = equippedAll
    ? 'ZESTAW ZAŁOŻONY'
    : (ownedAll ? 'POSIADANE' : formatShopPrice(bundle.pricePln, bundle.currency));
  const statusCls = equippedAll ? 'is-equipped' : (ownedAll ? 'is-owned' : 'is-price');
  const chipsHtml = items.map((it) => {
    const owned = isItemOwned(it.id);
    return `<span class="shop-bundle-chip${owned ? ' is-owned' : ''}">${it.name}</span>`;
  }).join('');

  return `
    <button type="button" class="shop-item-card shop-bundle-card${selected ? ' selected' : ''}${equippedAll ? ' equipped' : ''}" data-shop-item="${bundle.id}" style="--shop-accent:${bundle.accentColor};--shop-spot:${bundle.spotlightColor};">
      <div class="shop-card-top">
        <span class="shop-rarity-inline"><span class="shop-rarity-dot"></span>${bundle.badgeText}</span>
        <span class="shop-bundle-badges">
          <span class="shop-discount-tag">${bundle.discountLabel}</span>
          <span class="shop-slot-label">${ownedAll ? 'KOMPLET' : `${ownedPartial} / ${items.length}`}</span>
        </span>
      </div>
      <div class="shop-bundle-body">
        <div class="shop-bundle-art">${getItemArtworkHtml(bundle)}</div>
        <div class="shop-bundle-meta">
          <div class="shop-bundle-title">${bundle.name}</div>
          <div class="shop-bundle-chips">${chipsHtml}</div>
        </div>
      </div>
      <div class="shop-card-footer">
        <span class="shop-card-name">${bundle.mobilityLabel}</span>
        <span class="shop-bundle-price-wrap">
          ${ownedAll ? '' : `<span class="shop-old-price">${formatShopPrice(bundle.regularPricePln, bundle.currency)}</span>`}
          <span class="shop-card-status ${statusCls}">${statusText}</span>
        </span>
      </div>
    </button>
  `;
}

export function renderShopUI() {
  const root = getShopContainer();
  if (!root) return;
  preloadLegendaryCosmeticSprites();

  const filteredEntries = getShopItemsByCategory(shopState.activeCategory);
  let selectedEntry = getShopEntryById(shopState.selectedItemId);
  if (!selectedEntry || !filteredEntries.some((i) => i.id === selectedEntry.id)) {
    selectedEntry = filteredEntries[0] || SHOP_BUNDLES[0] || SHOP_CATALOG[0];
    shopState.selectedItemId = selectedEntry.id;
  }

  const ownedCount = shopState.ownedIds.length;
  const totalCount = SHOP_CATALOG.length;
  const isSelectedBundle = !!selectedEntry.isBundle;
  const isSelectedCostume = selectedEntry.category === 'COSTUME';
  const selectedOwned = isItemOwned(selectedEntry.id);
  const selectedEquipped = isItemEquipped(selectedEntry.id);
  const selectedEarned = isItemEarnedByChallenge(selectedEntry.id);

  const tabsHtml = SHOP_CATEGORIES.map((cat) => {
    const active = shopState.activeCategory === cat.id ? ' active' : '';
    return `<button type="button" class="shop-cat-btn${active}" data-shop-cat="${cat.id}">${cat.label}</button>`;
  }).join('');

  const cardsHtml = filteredEntries.map((entry) => {
    const selected = entry.id === selectedEntry.id;
    if (entry.isBundle) {
      return renderBundleCardHtml(entry, selected);
    }
    const owned = isItemOwned(entry.id);
    const equipped = isItemEquipped(entry.id);
    const earned = isItemEarnedByChallenge(entry.id);
    const statusText = equipped ? 'ZAŁOŻONO' : (owned ? 'POSIADANE' : formatShopPrice(entry.pricePln, entry.currency));
    const statusCls = equipped ? 'is-equipped' : (owned ? 'is-owned' : 'is-price');
    const rightTopBadge = earned
      ? '<span class="shop-earned-badge">ZDOBYTO W WALCE</span>'
      : `<span class="shop-slot-label">${entry.shortSlotLabel}</span>`;
    const challengeBarHtml = renderCardChallengeBarHtml(entry);

    return `
      <button type="button" class="shop-item-card${entry.category === 'COSTUME' ? ' shop-costume-card' : ''}${selected ? ' selected' : ''}${equipped ? ' equipped' : ''}" data-shop-item="${entry.id}" style="--shop-accent:${entry.accentColor};--shop-spot:${entry.spotlightColor};">
        <div class="shop-card-top">
          <span class="shop-rarity-inline"><span class="shop-rarity-dot"></span>${entry.badgeText}</span>
          ${rightTopBadge}
        </div>
        <div class="shop-card-art">
          ${getItemArtworkHtml(entry)}
        </div>
        ${challengeBarHtml}
        <div class="shop-card-footer">
          <span class="shop-card-name">${entry.name}</span>
          <span class="shop-card-status ${statusCls}">${statusText}</span>
        </div>
      </button>
    `;
  }).join('');

  let ctaLabel;
  if (isSelectedBundle) {
    if (selectedEquipped) ctaLabel = 'ZESTAW ZAŁOŻONY';
    else if (selectedOwned) ctaLabel = 'ZAŁÓŻ CAŁY ZESTAW';
    else ctaLabel = `KUP ZESTAW — ${formatShopPrice(selectedEntry.pricePln, selectedEntry.currency)}`;
  } else if (isSelectedCostume) {
    if (selectedEquipped) ctaLabel = 'ZAŁOŻONO (ZDEJMIJ)';
    else if (selectedOwned) ctaLabel = 'ZAŁÓŻ KOSTIUM';
    else ctaLabel = `KUP NATYCHMIAST — ${formatShopPrice(selectedEntry.pricePln, selectedEntry.currency)}`;
  } else {
    if (selectedEquipped) ctaLabel = 'ZAŁOŻONO';
    else if (selectedOwned) ctaLabel = 'ZAŁÓŻ';
    else ctaLabel = `KUP — ${formatShopPrice(selectedEntry.pricePln, selectedEntry.currency)}`;
  }

  const ctaClass = selectedEquipped ? 'shop-cta-btn is-equipped' : (selectedOwned ? 'shop-cta-btn is-owned' : 'shop-cta-btn is-primary');
  const statusBanner = shopState.checkoutMessage
    ? `<div class="shop-status-toast status-${shopState.checkoutStatus}">${shopState.checkoutMessage}</div>`
    : '';

  const bundleItemsListHtml = isSelectedBundle
    ? `<div class="shop-bundle-contents">
        ${getBundleItems(selectedEntry.id).map((it) => {
          const itOwned = isItemOwned(it.id);
          const itEq = isItemEquipped(it.id);
          const tag = itEq ? 'ZAŁOŻONO' : (itOwned ? 'POSIADANE' : it.shortSlotLabel);
          const cls = itEq ? 'is-eq' : (itOwned ? 'is-own' : '');
          return `<div class="shop-bundle-row ${cls}"><span class="shop-bundle-row-name">${it.name}</span><span class="shop-bundle-row-tag">${tag}</span></div>`;
        }).join('')}
      </div>`
    : '';

  const detailChallengeHtml = renderDetailChallengeBoxHtml(selectedEntry);

  const partialOwnedBundleBtn = (isSelectedBundle && !selectedOwned && getBundleOwnedCount(selectedEntry.id) > 0)
    ? `<button type="button" class="shop-secondary-btn" id="shop-equip-bundle-btn" data-bundle-id="${selectedEntry.id}">ZAŁÓŻ POSIADANE ELEMENTY (${getBundleOwnedCount(selectedEntry.id)}/${selectedEntry.itemIds.length})</button>`
    : '';

  const detailPriceText = selectedOwned
    ? (selectedEarned ? 'ZDOBYTO W WALCE' : 'POSIADANE')
    : formatShopPrice(selectedEntry.pricePln, selectedEntry.currency);

  root.innerHTML = `
    <div class="shop-shell">
      <header class="shop-header">
        <div class="shop-title-group">
          <h2 class="shop-title">SKLEP</h2>
          <span class="shop-subtitle">WYPOSAŻENIE LEGENDARNE</span>
        </div>
        <div class="shop-header-meta">
          <span class="shop-owned-pill">POSIADANE: ${ownedCount} / ${totalCount}</span>
          <button type="button" class="shop-back-btn" id="shop-close-btn">POWRÓT</button>
        </div>
      </header>

      <div class="shop-body">
        <section class="shop-catalog-col">
          <div class="shop-cats-bar" id="shop-cats-bar">${tabsHtml}</div>
          <div class="shop-cards-grid" id="shop-cards-grid">${cardsHtml}</div>
        </section>

        <aside class="shop-detail-col" style="--shop-accent:${selectedEntry.accentColor};--shop-spot:${selectedEntry.spotlightColor};">
          <div class="shop-detail-top">
            <span class="shop-rarity-inline"><span class="shop-rarity-dot"></span>${selectedEntry.badgeText}</span>
            <span class="shop-slot-label">${selectedEntry.mobilityLabel}</span>
          </div>
          <div class="shop-detail-stage">
            <canvas id="shop-preview-canvas" width="320" height="220"></canvas>
          </div>
          <div class="shop-detail-info">
            <div class="shop-detail-name-row">
              <h3 class="shop-detail-name">${selectedEntry.name}</h3>
              ${selectedEarned ? '<span class="shop-earned-badge">ZDOBYTO W WALCE</span>' : ''}
            </div>
            <p class="shop-detail-desc">${selectedEntry.description}</p>
            ${detailChallengeHtml}
            ${bundleItemsListHtml}
            <div class="shop-detail-specs">
              <div class="shop-spec-cell">
                <span class="shop-spec-lbl">KATEGORIA</span>
                <span class="shop-spec-val">${selectedEntry.categoryLabel}</span>
              </div>
              <div class="shop-spec-cell">
                <span class="shop-spec-lbl">STATUS / CENA</span>
                <span class="shop-spec-val ${selectedOwned ? 'is-owned' : 'is-gold'}">${detailPriceText}</span>
              </div>
            </div>
            ${statusBanner}
            <button type="button" class="${ctaClass}" id="shop-primary-cta" data-item-id="${selectedEntry.id}">
              ${ctaLabel}
            </button>
            ${partialOwnedBundleBtn}
            <div class="shop-cosmetic-note">Przedmiot wyłącznie kosmetyczny — brak przewagi w walce.</div>
          </div>
        </aside>
      </div>
    </div>
  `;

  const previewCanvas = root.querySelector('#shop-preview-canvas');
  if (previewCanvas) {
    startShopPreviewLoop(previewCanvas, selectedEntry);
  }

  const closeBtn = root.querySelector('#shop-close-btn');
  if (closeBtn) {
    closeBtn.addEventListener('mouseenter', () => playUiHover());
    closeBtn.addEventListener('click', closeShopScreen);
  }

  root.querySelectorAll('[data-shop-cat]').forEach((btn) => {
    btn.addEventListener('mouseenter', () => playUiHover());
    btn.addEventListener('click', () => {
      playUiClick();
      shopState.activeCategory = btn.getAttribute('data-shop-cat') || 'ALL';
      shopState.checkoutMessage = '';
      renderShopUI();
    });
  });

  root.querySelectorAll('[data-shop-item]').forEach((btn) => {
    btn.addEventListener('mouseenter', () => playUiHover());
    btn.addEventListener('click', () => {
      playUiClick();
      shopState.selectedItemId = btn.getAttribute('data-shop-item') || SHOP_CATALOG[0].id;
      shopState.checkoutMessage = '';
      renderShopUI();
    });
  });

  const equipBundleBtn = root.querySelector('#shop-equip-bundle-btn');
  if (equipBundleBtn) {
    equipBundleBtn.addEventListener('mouseenter', () => playUiHover());
    equipBundleBtn.addEventListener('click', () => {
      playUiClick();
      const bId = equipBundleBtn.getAttribute('data-bundle-id');
      if (bId && equipShopBundle(bId)) {
        syncShopCosmeticsToPlayer();
        shopState.checkoutStatus = 'success';
        shopState.checkoutMessage = `Założono posiadane elementy zestawu: ${selectedEntry.name}.`;
        renderShopUI();
      }
    });
  }

  const ctaBtn = root.querySelector('#shop-primary-cta');
  if (ctaBtn) {
    ctaBtn.addEventListener('mouseenter', () => playUiHover());
    ctaBtn.addEventListener('click', async () => {
      playUiClick();
      const id = ctaBtn.getAttribute('data-item-id');
      if (!id) return;
      if (isItemOwned(id)) {
        const wasEq = isItemEquipped(id);
        toggleEquipShopItem(id);
        syncShopCosmeticsToPlayer();
        shopState.checkoutStatus = 'success';
        shopState.checkoutMessage = wasEq
          ? `Zdjęto: ${selectedEntry.name}.`
          : (selectedEntry.isBundle ? `Założono cały zestaw: ${selectedEntry.name}.` : `Założono: ${selectedEntry.name}.`);
        renderShopUI();
        return;
      }
      ctaBtn.disabled = true;
      await requestPurchase(id);
      syncShopCosmeticsToPlayer();
      renderShopUI();
    });
  }
}
