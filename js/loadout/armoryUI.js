// =============================================================================
// JS/LOADOUT/ARMORYUI.JS - WOJSKOWA ZBROJOWNIA // MODUŁ EKWIPUNKU I KIESZENI
// Minimalistyczny interfejs militarny, Orbitron/Rajdhani, ZERO EMOJIS
// =============================================================================

import { WEAPONS } from '../weapons/transform.js';
import { saveStoredLoadout, getStoredLoadout } from './state.js';
import { equipPocket1Slot } from './logic.js';
import { playUiClick, playUiHover } from '../uiManager.js';
import { drawWeaponPreview } from './weaponPreviews.js';
import { renderKillstreakSelectors } from '../killstreaks/selectorUI.js';

/**
 * Katalog taktyczny uzbrojenia dla Zbrojowni
 */
export const ARMORY_CATALOG = {
  pocket1: {
    slot0: [
      {
        id: 'AK47',
        name: 'AK-47',
        fullName: 'Karabin Szturmowy AK-47',
        category: 'GŁÓWNA',
        caliber: '7.62x39MM SOVIET',
        typeLabel: 'AUTOMATYCZNY',
        dmg: 26,
        rpm: 600,
        mag: 30,
        reserve: 90,
        reload: '2.2s',
        stats: { dmgBar: 65, rpmBar: 85, magBar: 80, relBar: 65 },
        desc: 'Uniwersalny karabin automatyczny o wysokiej sile ognia i stabilnej balistyce na średnim dystansie.'
      },
      {
        id: 'SHOTGUN',
        name: 'SPAS-12',
        fullName: 'Strzelba Bojowa SPAS-12',
        category: 'GŁÓWNA',
        caliber: '12 GAUGE BUCKSHOT',
        typeLabel: 'PUMP-ACTION',
        dmg: 112,
        rpm: 75,
        mag: 8,
        reserve: 64,
        reload: '2.4s',
        stats: { dmgBar: 95, rpmBar: 25, magBar: 40, relBar: 55 },
        desc: 'Potężna strzelba gładkolufowa bliskiego zasięgu. Ekstremalny odrzut kinetyczny i rozrywanie celów.'
      },
      {
        id: 'SNIPER',
        name: 'BARRETT .50',
        fullName: 'Karabin Wyborowy Barrett .50',
        category: 'GŁÓWNA',
        caliber: '.50 BMG (12.7x99MM)',
        typeLabel: 'BOLT-ACTION',
        dmg: 120,
        rpm: 55,
        mag: 5,
        reserve: 25,
        reload: '2.8s',
        stats: { dmgBar: 100, rpmBar: 18, magBar: 25, relBar: 40 },
        desc: 'Ciężki karabin przeciwsprzętowy dalekiego zasięgu z celownikiem laserowym i dekapitacją jednym strzałem.'
      },
      {
        id: 'FLAMETHROWER',
        name: 'MIOTACZ OGNIA',
        fullName: 'Miotacz Ognia M2 Vulcan',
        category: 'GŁÓWNA',
        caliber: 'NAPALM-B / ZAGĘSZCZONY GAZ',
        typeLabel: 'STRUMIEŃ CIĄGŁY',
        dmg: 85,
        rpm: 900,
        mag: 100,
        reserve: 200,
        reload: '2.6s',
        stats: { dmgBar: 88, rpmBar: 95, magBar: 90, relBar: 60 },
        desc: 'Miotacz ciekłego napalmu. Wyrzuca opadający łuk ognia z grawitacją i tworzy płonące plamy rozlane na powierzchniach.'
      },
      {
        id: 'MINIGUN',
        name: 'M134 MINIGUN',
        fullName: 'Ciężki Karabin Maszynowy M134 Vulcan',
        category: 'GŁÓWNA',
        caliber: '7.62x51MM ROTARY',
        typeLabel: 'OBROTOWY CIĘŻKI KM',
        dmg: 75,
        rpm: 1200,
        mag: 150,
        reserve: 300,
        reload: '3.5s',
        stats: { dmgBar: 75, rpmBar: 100, magBar: 98, relBar: 35 },
        desc: '6-lufowy obrotowy karabin maszynowy z biodra. Wymaga rozkręcenia luf, ale oferuje bezkonkurencyjną szybkostrzelność i siłę ognia.'
      }
    ],
    slot1: [
      {
        id: 'GLOCK',
        name: 'GLOCK 17',
        fullName: 'Pistolet Wojskowy Glock 17',
        category: 'DODATKOWA',
        caliber: '9x19MM PARABELLUM',
        typeLabel: 'SEMI-AUTO',
        dmg: 24,
        rpm: 200,
        mag: 17,
        reserve: 68,
        reload: '1.4s',
        stats: { dmgBar: 45, rpmBar: 60, magBar: 65, relBar: 92 },
        desc: 'Niezawodny pistolet boczny o błyskawicznym przeładowaniu. Idealny do szybkiego dobijania wrogów po wyczerpaniu magazynka.'
      },
      {
        id: 'REVOLVER',
        name: 'MAGNUM .44',
        fullName: 'Ciężki Rewolwer Magnum .44',
        category: 'DODATKOWA',
        caliber: '.44 REMINGTON MAGNUM',
        typeLabel: 'DOUBLE-ACTION',
        dmg: 55,
        rpm: 120,
        mag: 6,
        reserve: 30,
        reload: '2.2s',
        stats: { dmgBar: 82, rpmBar: 35, magBar: 25, relBar: 60 },
        desc: 'Klasyczny rewolwer o dewastującej sile rażenia. Potężny pocisk .44 powala przeciwnika w dwóch celnych strzałach.'
      },
      {
        id: 'SAWED_OFF',
        name: 'OBRZYN 12G',
        fullName: 'Jednoręczna Strzelba Obrzyn',
        category: 'DODATKOWA',
        caliber: '12 GAUGE BUCKSHOT',
        typeLabel: 'BREAK-ACTION',
        dmg: 96,
        rpm: 180,
        mag: 2,
        reserve: 24,
        reload: '1.8s',
        stats: { dmgBar: 92, rpmBar: 45, magBar: 15, relBar: 75 },
        desc: 'Skrócona dubeltówka do walki w zwarciu. Dwie natychmiastowe salwy śrutu czyszczą ciasne korytarze.'
      },
      {
        id: 'RPG7',
        name: 'RPG-7',
        fullName: 'Wyrzutnia Rakiet RPG-7',
        category: 'DODATKOWA',
        caliber: 'PG-7V 85MM HEAT',
        typeLabel: 'WYRZUTNIA',
        dmg: 150,
        rpm: 23,
        mag: 1,
        reserve: 3,
        reload: '2.6s',
        stats: { dmgBar: 100, rpmBar: 12, magBar: 8, relBar: 45 },
        desc: 'Legendarny ręczny granatnik przeciwpancerny. Wystrzeliwuje rakietę kumulacyjną o potężnej sile eksplozji obszarowej z efektem Rocket Jump.'
      }
    ],
    slot2: [
      {
        id: 'KNIFE',
        name: 'NÓŻ M9',
        fullName: 'Nóż Bojowy M9 Bayonet',
        category: 'BIAŁA',
        caliber: 'STAL 420HC',
        typeLabel: 'BROŃ BIAŁA',
        isMelee: true,
        dmg: 35,
        range: '55 PX',
        speed: 'BŁYSKAWICZNA',
        stats: { dmgBar: 40, reachBar: 55, speedBar: 95 },
        desc: 'Standardowy nóż piechoty z ząbkowanym grzbietem. Błyskawiczna 3-uderzeniowa sekwencja pchnięć i cięć w zwarciu.'
      },
      {
        id: 'MACHETE',
        name: 'MACZETA KUKRI',
        fullName: 'Maczeta Taktyczna Kukri',
        category: 'BIAŁA',
        caliber: 'STAL SPRĘŻYNOWA 1075',
        typeLabel: 'BROŃ BIAŁA',
        isMelee: true,
        dmg: 45,
        range: '68 PX',
        speed: 'ŚREDNIA',
        stats: { dmgBar: 55, reachBar: 75, speedBar: 65 },
        desc: 'Ciężka nepalska maczeta o zakrzywionym profilu. Szeroki łuk cięcia i obrażenia wielocelowe przy zamachu.'
      },
      {
        id: 'AXE',
        name: 'TOMAHAWK',
        fullName: 'Toporek Bojowy Tomahawk',
        category: 'BIAŁA',
        caliber: 'KUTA STAL SK-5',
        typeLabel: 'BROŃ BIAŁA',
        isMelee: true,
        dmg: 55,
        range: '60 PX',
        speed: 'CIĘŻKA',
        stats: { dmgBar: 70, reachBar: 65, speedBar: 45 },
        desc: 'Militarny toporek szturmowy. Brutalna siła uderzenia obuchowego, powalający impet ciosu i możliwość rzutu balistycznego.'
      }
    ]
  },
  pocket2: [
    {
      id: 'GRENADE',
      name: 'M67 FRAG',
      fullName: 'Granat Odłamkowy M67 HE',
      category: 'MIOTANA',
      caliber: 'MATERIAŁ COMP B (180G)',
      typeLabel: 'TAKTYCZNY',
      dmg: 130,
      radius: '180 PX',
      fuse: '5.0s (OD ZAWLECZKI)',
      stats: { dmgBar: 100, radBar: 90, fuseBar: 75 },
      desc: 'Gotowanie zapalnika od wyciągnięcia zawleczki. Destrukcja odłamkowa, tworzenie kraterów i niszczenie platform.'
    },
    {
      id: 'MOLOTOV',
      name: 'KOKTAJL MOŁOTOWA',
      fullName: 'Butelek Zapalający Mołotow',
      category: 'MIOTANA',
      caliber: 'NAPALM / BENZYNA + OLEJ',
      typeLabel: 'ZAPALAJĄCY',
      dmg: 95,
      radius: '160 PX + KAŁUŻE OGNIA',
      fuse: 'UDAROWY (PRZY ROZBICIU)',
      stats: { dmgBar: 85, radBar: 95, fuseBar: 100 },
      desc: 'Szklana butelka z płonącym knotem. Rozbija się przy uderzeniu, rozlewając morze lepkiego napalmu i podpalając teren oraz wrogów.'
    }
  ]
};

let _activeSlotIndex = 0; // 0 = Główna, 1 = Dodatkowa, 2 = Rezerwa, 3 = Miotana (Pocket 2)
let _currentArmoryView = 'SLOTS'; // 'SLOTS' (Przegląd slotów) lub 'PICKER' (Okno wyboru broni dla slotu)
let _playerRef = null;
let _closeCallback = null;
let _lastOpenPickerTime = 0;

/**
 * Pobranie danych uzbrojenia z katalogu taktycznego
 */
export function getCatalogWeapon(id, categoryType = null) {
  if (categoryType === 'slot0') {
    const found = ARMORY_CATALOG.pocket1.slot0.find(w => w.id === id);
    if (found) return found;
  } else if (categoryType === 'slot1') {
    const found = ARMORY_CATALOG.pocket1.slot1.find(w => w.id === id);
    if (found) return found;
  } else if (categoryType === 'slot2') {
    const found = ARMORY_CATALOG.pocket1.slot2.find(w => w.id === id);
    if (found) return found;
  } else if (categoryType === 'throw') {
    const found = ARMORY_CATALOG.pocket2.find(w => w.id === id);
    if (found) return found;
  }

  const all = [
    ...ARMORY_CATALOG.pocket1.slot0,
    ...ARMORY_CATALOG.pocket1.slot1,
    ...ARMORY_CATALOG.pocket1.slot2,
    ...ARMORY_CATALOG.pocket2
  ];
  const item = all.find(w => w.id === id);
  if (item) return item;

  const raw = (WEAPONS && WEAPONS[id]) ? WEAPONS[id] : (WEAPONS?.AK47 || {});
  return {
    id: id,
    name: raw.name || id,
    fullName: raw.fullName || raw.name || id,
    category: raw.category || 'BROŃ',
    caliber: raw.caliber || '7.62MM',
    typeLabel: raw.auto ? 'AUTOMATYCZNY' : 'SEMI-AUTO',
    dmg: raw.damage || 25,
    rpm: Math.round(60 / ((raw.fireRate || 10) / 60)) || 600,
    mag: raw.magSize || 30,
    reserve: raw.maxReserve || 90,
    reload: `${((raw.reloadTime || 120) / 60).toFixed(1)}s`,
    stats: { dmgBar: 60, rpmBar: 70, magBar: 70, relBar: 65 },
    desc: 'Standardowe wyposażenie taktyczne pola walki.'
  };
}

/**
 * Zabezpieczona obsługa szybkiego kliknięcia (Quick Tap / Click)
 * Reaguje wyłącznie na celowe, szybkie kliknięcie / tapnięcie.
 * Całkowicie ignoruje gesty przewijania (scroll), przeciągania oraz długie przytrzymanie palca.
 */
let _globalLastTapTime = 0;

export function bindQuickTap(el, handler, { maxDist = 8, maxDuration = 350, minDuration = 10 } = {}) {
  if (!el || typeof handler !== 'function') return;

  el._quickTapAction = handler;
  if (el._quickTapBound) return;
  el._quickTapBound = true;

  let touchStartX = 0;
  let touchStartY = 0;
  let touchStartTime = 0;
  let isScrollOrDrag = false;

  el.addEventListener('touchstart', (e) => {
    if (e.touches && e.touches.length === 1) {
      touchStartX = e.touches[0].clientX;
      touchStartY = e.touches[0].clientY;
      touchStartTime = Date.now();
      isScrollOrDrag = false;
    } else {
      isScrollOrDrag = true;
    }
  }, { passive: true });

  el.addEventListener('touchmove', (e) => {
    if (isScrollOrDrag) return;
    if (e.touches && e.touches.length > 0) {
      const dx = e.touches[0].clientX - touchStartX;
      const dy = e.touches[0].clientY - touchStartY;
      if (Math.hypot(dx, dy) > maxDist) {
        isScrollOrDrag = true; // Przewijanie strony - blokujemy akcję
      }
    }
  }, { passive: true });

  el.addEventListener('touchcancel', () => {
    isScrollOrDrag = true;
  }, { passive: true });

  el.addEventListener('touchend', (e) => {
    if (isScrollOrDrag) {
      return; // Użytkownik przewijał stronę - ignorujemy
    }

    const duration = Date.now() - touchStartTime;
    if (duration >= minDuration && duration <= maxDuration) {
      if (e.changedTouches && e.changedTouches.length > 0) {
        const dx = e.changedTouches[0].clientX - touchStartX;
        const dy = e.changedTouches[0].clientY - touchStartY;
        if (Math.hypot(dx, dy) > maxDist) {
          isScrollOrDrag = true;
          return;
        }
      }

      _globalLastTapTime = Date.now();
      // Kluczowe: e.preventDefault() z passive:false blokuje generowanie syntetycznego kliknięcia myszy przez przeglądarkę
      if (typeof e.preventDefault === 'function') {
        e.preventDefault();
      }
      e.stopPropagation();
      if (typeof el._quickTapAction === 'function') {
        el._quickTapAction(e);
      }
    }
  }, { passive: false });

  el.addEventListener('click', (e) => {
    if (Date.now() - _globalLastTapTime < 500) {
      if (typeof e.preventDefault === 'function') e.preventDefault();
      e.stopPropagation();
      return;
    }
    if (isScrollOrDrag) {
      isScrollOrDrag = false;
      if (typeof e.preventDefault === 'function') e.preventDefault();
      e.stopPropagation();
      return;
    }
    e.stopPropagation();
    if (typeof el._quickTapAction === 'function') {
      el._quickTapAction(e);
    }
  });
}

/**
 * Inicjalizacja nasłuchu zdarzeń dla Zbrojowni
 */
export function initArmoryUI(playerInstance) {
  if (playerInstance) {
    _playerRef = playerInstance;
  }

  const armoryOverlay = document.getElementById('armory-overlay');
  const closeBtn = document.getElementById('armory-close-btn');
  const pickerBackBtn = document.getElementById('armory-picker-header-back-btn');

  if (closeBtn) bindQuickTap(closeBtn, () => closeArmory());
  if (pickerBackBtn) bindQuickTap(pickerBackBtn, () => closeSlotPicker());

  // Kliknięcie w ciemne tło (backdrop) poza oknem zamyka lub cofa okno
  if (armoryOverlay) {
    bindQuickTap(armoryOverlay, (e) => {
      if (e.target === armoryOverlay) {
        if (_currentArmoryView === 'PICKER') {
          closeSlotPicker();
        } else {
          closeArmory();
        }
      }
    });
  }

  // Kafelki slotów w widoku głównym ekwipunku
  for (let i = 0; i < 3; i++) {
    const slotCard = document.getElementById(`armory-slot-card-${i}`);
    if (slotCard) {
      slotCard.addEventListener('mouseenter', () => playUiHover());
      bindQuickTap(slotCard, () => openSlotPicker(i));
    }
  }

  const slotThrowCard = document.getElementById('armory-slot-card-throwable');
  if (slotThrowCard) {
    slotThrowCard.addEventListener('mouseenter', () => playUiHover());
    bindQuickTap(slotThrowCard, () => openSlotPicker(3));
  }

  // Zamknięcie klawiszem ESC / Powrót z podokna do przeglądu slotów
  window.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      if (armoryOverlay && armoryOverlay.style.display === 'flex') {
        const pickerModal = document.getElementById('armory-picker-modal');
        if (pickerModal && (pickerModal.classList.contains('active') || pickerModal.style.display !== 'none')) {
          closeSlotPicker();
        } else {
          closeArmory();
        }
      }
    }
  });

  // Odświeżanie proporcji kafelków broni przy zmianie rozmiaru okna / rotacji urządzenia
  window.addEventListener('resize', () => {
    if (armoryOverlay && armoryOverlay.style.display === 'flex') {
      renderArmoryUI();
    }
  });
}

/**
 * Otwarcie modalnego okna Zbrojowni (zawsze zaczyna od widoku slotów)
 */
export function openArmory(playerInstance = null, onClose = null) {
  if (playerInstance) _playerRef = playerInstance;
  if (onClose) _closeCallback = onClose;

  const overlay = document.getElementById('armory-overlay');
  if (!overlay) return;

  _currentArmoryView = 'SLOTS';
  const pickerModal = document.getElementById('armory-picker-modal');
  if (pickerModal) {
    pickerModal.classList.remove('active');
    pickerModal.style.setProperty('display', 'none', 'important');
  }

  overlay.style.display = 'flex';
  renderArmoryUI();
  renderKillstreakSelectors();
}

/**
 * Zamknięcie Zbrojowni i zapis
 */
export function closeArmory() {
  const overlay = document.getElementById('armory-overlay');
  if (overlay) {
    overlay.style.display = 'none';
  }

  const pickerModal = document.getElementById('armory-picker-modal');
  if (pickerModal) {
    pickerModal.classList.remove('active');
    pickerModal.style.setProperty('display', 'none', 'important');
  }
  _currentArmoryView = 'SLOTS';

  if (_playerRef && _playerRef.loadout) {
    if (_playerRef.armoryLoadout) {
      saveStoredLoadout(_playerRef.armoryLoadout);
    } else {
      saveStoredLoadout(_playerRef.loadout);
    }
    // Zsynchronizuj bieżącą broń z aktywnym slotem
    const curSlotId = _playerRef.loadout.pocket1?.slots?.[_playerRef.loadout.pocket1?.activeSlotIndex || 0] || 'AK47';
    if (WEAPONS[curSlotId]) {
      _playerRef.currentWeapon = WEAPONS[curSlotId];
    }
  }

  if (typeof _closeCallback === 'function') {
    const cb = _closeCallback;
    _closeCallback = null;
    cb();
  }
}

if (typeof window !== 'undefined') {
  window.openArmory = openArmory;
  window.closeArmory = closeArmory;
  window.openSlotPicker = openSlotPicker;
}

/**
 * Wejście do dedykowanego okna wyboru broni dla danego slotu
 */
let _pickerOpenedTime = 0;
let _slotsOpenedTime = 0;

export function openSlotPicker(slotIndex) {
  const now = Date.now();
  if (now - _slotsOpenedTime < 350) return;
  if (now - _lastOpenPickerTime < 350) return;
  _lastOpenPickerTime = now;
  _pickerOpenedTime = now;

  playUiClick();
  _activeSlotIndex = slotIndex;
  _currentArmoryView = 'PICKER';

  const pickerModal = document.getElementById('armory-picker-modal');
  if (pickerModal) {
    pickerModal.classList.add('active');
    pickerModal.style.setProperty('display', 'flex', 'important');
  }
  renderArmoryUI();
}

/**
 * Powrót z okna wyboru broni do przeglądu slotów ekwipunku
 */
export function closeSlotPicker() {
  const now = Date.now();
  if (now - _pickerOpenedTime < 300) return;
  _slotsOpenedTime = now;

  playUiClick();
  _currentArmoryView = 'SLOTS';

  const pickerModal = document.getElementById('armory-picker-modal');
  if (pickerModal) {
    pickerModal.classList.remove('active');
    pickerModal.style.setProperty('display', 'none', 'important');
  }
  renderArmoryUI();
}

// Globalna ekspozycja dla pewności działania interakcji z HTML
if (typeof window !== 'undefined') {
  window.openSlotPicker = openSlotPicker;
  window.closeSlotPicker = closeSlotPicker;
}

/**
 * Renderowanie dynamicznej zawartości Zbrojowni
 */
export function renderArmoryUI() {
  const p = _playerRef || window.player;
  if (!p || !p.loadout) return;

  const armory = p.armoryLoadout || getStoredLoadout();
  const slots = armory.pocket1?.slots || p.loadout.pocket1?.slots || ['AK47', 'GLOCK', 'KNIFE'];
  const throwables = armory.pocket2?.throwables || p.loadout.pocket2?.throwables || ['GRENADE'];

  const pickerModal = document.getElementById('armory-picker-modal');

  // -------------------------------------------------------------------------
  // 1. AKTUALIZACJA DANYCH I OBSŁUGI KLIKNIĘĆ W KAFELKI SLOTÓW EKWIPUNKU
  // -------------------------------------------------------------------------
  // Zabezpieczona obsługa szybkiego kliknięcia (brak przypadkowego klikania przy scrollu)
  const bindSlot = (cardEl, idx) => {
    if (!cardEl) return;
    cardEl.onclick = null;
    cardEl.ontouchend = null;
    cardEl.style.cursor = 'pointer';
    bindQuickTap(cardEl, (e) => {
      if (Date.now() - _slotsOpenedTime < 350) {
        if (e) {
          if (typeof e.preventDefault === 'function') e.preventDefault();
          if (typeof e.stopPropagation === 'function') e.stopPropagation();
        }
        return;
      }
      openSlotPicker(idx);
    });
  };

  for (let i = 0; i < 3; i++) {
    bindSlot(document.getElementById(`armory-slot-card-${i}`), i);
  }
  bindSlot(document.getElementById('armory-slot-card-throwable'), 3);

  // Aktualizacja kafelka Slot 1 (Główna)
  const slot0Def = getCatalogWeapon(slots[0] || 'AK47', 'slot0');
  const name0 = document.getElementById('armory-slot-name-0');
  const det0 = document.getElementById('armory-slot-details-0');
  const dmg0 = document.getElementById('armory-slot-stat-dmg-0');
  const rpm0 = document.getElementById('armory-slot-stat-rpm-0');
  const mag0 = document.getElementById('armory-slot-stat-mag-0');
  if (name0) name0.textContent = slot0Def.fullName || slot0Def.name;
  if (det0) det0.textContent = `${slot0Def.caliber} · ${slot0Def.typeLabel}`;
  if (dmg0) dmg0.textContent = `DMG: ${slot0Def.dmg}`;
  if (rpm0) rpm0.textContent = `RPM: ${slot0Def.rpm}`;
  if (mag0) mag0.textContent = `MAG: ${slot0Def.mag}`;

  // Aktualizacja kafelka Slot 2 (Dodatkowa)
  const slot1Def = getCatalogWeapon(slots[1] || 'GLOCK', 'slot1');
  const name1 = document.getElementById('armory-slot-name-1');
  const det1 = document.getElementById('armory-slot-details-1');
  const dmg1 = document.getElementById('armory-slot-stat-dmg-1');
  const rpm1 = document.getElementById('armory-slot-stat-rpm-1');
  const mag1 = document.getElementById('armory-slot-stat-mag-1');
  if (name1) name1.textContent = slot1Def.fullName || slot1Def.name;
  if (det1) det1.textContent = `${slot1Def.caliber} · ${slot1Def.typeLabel}`;
  if (dmg1) dmg1.textContent = `DMG: ${slot1Def.dmg}`;
  if (rpm1) rpm1.textContent = `RPM: ${slot1Def.rpm}`;
  if (mag1) mag1.textContent = `MAG: ${slot1Def.mag}`;

  // Aktualizacja kafelka Slot 3 (Broń Biała)
  const slot2Def = getCatalogWeapon(slots[2] || 'KNIFE', 'slot2');
  const name2 = document.getElementById('armory-slot-name-2');
  const det2 = document.getElementById('armory-slot-details-2');
  const dmg2 = document.getElementById('armory-slot-stat-dmg-2');
  const reach2 = document.getElementById('armory-slot-stat-reach-2');
  const speed2 = document.getElementById('armory-slot-stat-speed-2');
  if (name2) name2.textContent = slot2Def.fullName || slot2Def.name;
  if (det2) det2.textContent = `${slot2Def.caliber} · ${slot2Def.typeLabel}`;
  if (dmg2) dmg2.textContent = `DMG: ${slot2Def.dmg}`;
  if (reach2) reach2.textContent = `ZASIĘG: ${slot2Def.range || '55 PX'}`;
  if (speed2) speed2.textContent = slot2Def.speed || 'SZYBKI';

  // Aktualizacja kafelka Kieszeń 2 (Miotana)
  const throwDef = getCatalogWeapon(throwables[0] || 'GRENADE', 'throw');
  const nameThrow = document.getElementById('armory-slot-name-throw');
  const detThrow = document.getElementById('armory-slot-details-throw');
  const dmgThrow = document.getElementById('armory-slot-stat-dmg-throw');
  const radThrow = document.getElementById('armory-slot-stat-rad-throw');
  const fuseThrow = document.getElementById('armory-slot-stat-fuse-throw');
  if (nameThrow) nameThrow.textContent = throwDef.fullName || throwDef.name;
  if (detThrow) detThrow.textContent = `${throwDef.caliber} · ZAPALNIK ${throwDef.fuse}`;
  if (dmgThrow) dmgThrow.textContent = `DMG: ${throwDef.dmg}`;
  if (radThrow) radThrow.textContent = `PROMIEŃ: ${throwDef.radius}`;
  if (fuseThrow) fuseThrow.textContent = `CZAS: ${throwDef.fuse}`;

  // 1.5. Renderowanie pełnych schematów wizualnych dla wyposażonych slotów
  const canvas0 = document.getElementById('armory-slot-canvas-0');
  const canvas1 = document.getElementById('armory-slot-canvas-1');
  const canvas2 = document.getElementById('armory-slot-canvas-2');
  const canvasThrow = document.getElementById('armory-slot-canvas-throw');
  if (canvas0) drawWeaponPreview(canvas0, slots[0] || 'AK47');
  if (canvas1) drawWeaponPreview(canvas1, slots[1] || 'GLOCK');
  if (canvas2) drawWeaponPreview(canvas2, slots[2] || 'KNIFE');
  if (canvasThrow) drawWeaponPreview(canvasThrow, throwables[0] || 'GRENADE');

  requestAnimationFrame(() => {
    const c0 = document.getElementById('armory-slot-canvas-0');
    const c1 = document.getElementById('armory-slot-canvas-1');
    const c2 = document.getElementById('armory-slot-canvas-2');
    const cThrow = document.getElementById('armory-slot-canvas-throw');
    if (c0) drawWeaponPreview(c0, slots[0] || 'AK47');
    if (c1) drawWeaponPreview(c1, slots[1] || 'GLOCK');
    if (c2) drawWeaponPreview(c2, slots[2] || 'KNIFE');
    if (cThrow) drawWeaponPreview(cThrow, throwables[0] || 'GRENADE');
  });

  // -------------------------------------------------------------------------
  // 2. JEŚLI OTWARTE JEST OKNO WYBORU (PICKER), RENDERUJEMY BRONIE
  // -------------------------------------------------------------------------
  if (_currentArmoryView === 'PICKER') {
    if (pickerModal) {
      pickerModal.classList.add('active');
      pickerModal.style.setProperty('display', 'flex', 'important');
    }

    const tagEl = document.getElementById('armory-picker-slot-tag');
    const titleEl = document.getElementById('armory-picker-slot-title');
    const counterEl = document.getElementById('armory-picker-counter');
    const listContainer = document.getElementById('armory-weapons-grid');

    let availableList = [];
    let currentEquippedId = '';
    let slotTagText = '';
    let slotTitleText = '';

    if (_activeSlotIndex === 0) {
      slotTagText = 'SLOT 1 // KIESZEŃ 1: BROŃ GŁÓWNA';
      slotTitleText = 'WYBIERZ BROŃ GŁÓWNĄ';
      availableList = ARMORY_CATALOG.pocket1.slot0;
      currentEquippedId = slots[0];
    } else if (_activeSlotIndex === 1) {
      slotTagText = 'SLOT 2 // KIESZEŃ 1: BROŃ DODATKOWA';
      slotTitleText = 'WYBIERZ BROŃ DODATKOWĄ';
      availableList = ARMORY_CATALOG.pocket1.slot1;
      currentEquippedId = slots[1];
    } else if (_activeSlotIndex === 2) {
      slotTagText = 'SLOT 3 // KIESZEŃ 1: BROŃ BIAŁA';
      slotTitleText = 'WYBIERZ BROŃ BIAŁĄ';
      availableList = ARMORY_CATALOG.pocket1.slot2;
      currentEquippedId = slots[2];
    } else {
      slotTagText = 'KIESZEŃ 2 // WYPOSAŻENIE MIOTANE & TAKTYCZNE';
      slotTitleText = 'WYBIERZ BROŃ MIOTANĄ';
      availableList = ARMORY_CATALOG.pocket2;
      currentEquippedId = throwables[0] || 'GRENADE';
    }

    if (tagEl) tagEl.textContent = slotTagText;
    if (titleEl) titleEl.textContent = slotTitleText;
    if (counterEl) counterEl.textContent = `${availableList.length} DOSTĘPNE`;

    if (!listContainer) return;
    listContainer.innerHTML = '';

    availableList.forEach((wep) => {
      const isEquipped = (wep.id === currentEquippedId);
      const cardEl = document.createElement('div');
      cardEl.className = `armory-weapon-card ${isEquipped ? 'equipped' : ''}`;

      const isThrow = (_activeSlotIndex === 3);
      const isMelee = (_activeSlotIndex === 2);

      let statsHtml = '';
      if (isMelee) {
        statsHtml = `
          <div class="armory-stats-grid">
            <div class="armory-stat-row">
              <span class="stat-lbl">OBRAŻENIA</span>
              <div class="stat-bar-track"><div class="stat-bar-fill" style="width: ${wep.stats.dmgBar}%"></div></div>
              <span class="stat-val">${wep.dmg}</span>
            </div>
            <div class="armory-stat-row">
              <span class="stat-lbl">ZASIĘG CIĘCIA</span>
              <div class="stat-bar-track"><div class="stat-bar-fill" style="width: ${wep.stats.reachBar}%"></div></div>
              <span class="stat-val">${wep.range}</span>
            </div>
            <div class="armory-stat-row">
              <span class="stat-lbl">SZYBKOŚĆ ATAKU</span>
              <div class="stat-bar-track"><div class="stat-bar-fill" style="width: ${wep.stats.speedBar}%"></div></div>
              <span class="stat-val">${wep.speed}</span>
            </div>
          </div>
        `;
      } else if (!isThrow) {
        statsHtml = `
          <div class="armory-stats-grid">
            <div class="armory-stat-row">
              <span class="stat-lbl">OBRAŻENIA</span>
              <div class="stat-bar-track"><div class="stat-bar-fill" style="width: ${wep.stats.dmgBar}%"></div></div>
              <span class="stat-val">${wep.dmg}</span>
            </div>
            <div class="armory-stat-row">
              <span class="stat-lbl">SZYBKOŚĆ OGNIA</span>
              <div class="stat-bar-track"><div class="stat-bar-fill" style="width: ${wep.stats.rpmBar}%"></div></div>
              <span class="stat-val">${wep.rpm} RPM</span>
            </div>
            <div class="armory-stat-row">
              <span class="stat-lbl">MAGAZYNEK</span>
              <div class="stat-bar-track"><div class="stat-bar-fill" style="width: ${wep.stats.magBar}%"></div></div>
              <span class="stat-val">${wep.mag} / ${wep.reserve}</span>
            </div>
            <div class="armory-stat-row">
              <span class="stat-lbl">PRZEŁADOWANIE</span>
              <div class="stat-bar-track"><div class="stat-bar-fill" style="width: ${wep.stats.relBar}%"></div></div>
              <span class="stat-val">${wep.reload}</span>
            </div>
          </div>
        `;
      } else {
        statsHtml = `
          <div class="armory-stats-grid">
            <div class="armory-stat-row">
              <span class="stat-lbl">OBRAŻENIA OBSZAROWE</span>
              <div class="stat-bar-track"><div class="stat-bar-fill" style="width: ${wep.stats.dmgBar}%"></div></div>
              <span class="stat-val">${wep.dmg} MAX</span>
            </div>
            <div class="armory-stat-row">
              <span class="stat-lbl">PROMIEŃ RAŻENIA</span>
              <div class="stat-bar-track"><div class="stat-bar-fill" style="width: ${wep.stats.radBar}%"></div></div>
              <span class="stat-val">${wep.radius}</span>
            </div>
            <div class="armory-stat-row">
              <span class="stat-lbl">ZAPALNIK CZASOWY</span>
              <div class="stat-bar-track"><div class="stat-bar-fill" style="width: ${wep.stats.fuseBar}%"></div></div>
              <span class="stat-val">${wep.fuse}</span>
            </div>
          </div>
        `;
      }

      cardEl.innerHTML = `
        <div class="armory-card-header">
          <div class="armory-card-title-col">
            <h3 class="armory-card-name">${wep.fullName}</h3>
            <div class="armory-card-meta">
              <span class="armory-meta-tag">[${wep.category}]</span>
              <span class="armory-meta-caliber">${wep.caliber}</span>
              <span class="armory-meta-type">${wep.typeLabel}</span>
            </div>
          </div>
          <div class="armory-card-status">
            ${isEquipped ? '<span class="equipped-badge">WYPOSAŻONO</span>' : ''}
          </div>
        </div>
        <div class="armory-card-preview-frame">
          <canvas class="armory-weapon-canvas" data-weapon-id="${wep.id}" width="480" height="140"></canvas>
        </div>
        <p class="armory-card-desc">${wep.desc}</p>
        ${statsHtml}
      `;

      cardEl.addEventListener('mouseenter', () => playUiHover());

      const handleEquip = (e) => {
        if (Date.now() - _pickerOpenedTime < 350) {
          if (e) {
            if (typeof e.preventDefault === 'function') e.preventDefault();
            if (typeof e.stopPropagation === 'function') e.stopPropagation();
          }
          return;
        }
        equipArmoryWeapon(_activeSlotIndex, wep.id);
      };

      if (!isEquipped) {
        cardEl.style.cursor = 'pointer';
        bindQuickTap(cardEl, handleEquip);
      }

      listContainer.appendChild(cardEl);

      const weaponCanvas = cardEl.querySelector('.armory-weapon-canvas');
      if (weaponCanvas) {
        drawWeaponPreview(weaponCanvas, wep.id);
      }
    });

    // Drugi przebieg w klatce animacji zapewnia dokładne wymiary po reflow DOM
    requestAnimationFrame(() => {
      const allCanvases = listContainer.querySelectorAll('.armory-weapon-canvas');
      allCanvases.forEach((c) => {
        const wid = c.getAttribute('data-weapon-id');
        if (wid) drawWeaponPreview(c, wid);
      });
    });
  } else {
    if (pickerModal) {
      pickerModal.classList.remove('active');
      pickerModal.style.setProperty('display', 'none', 'important');
    }
  }
}

/**
 * Wyposażenie broni w wybranym slocie i powrót do widoku slotów
 */
export function equipArmoryWeapon(slotIndex, weaponId) {
  const p = _playerRef || window.player;
  if (!p || !p.loadout) return;

  playUiClick();

  if (!p.armoryLoadout) {
    p.armoryLoadout = getStoredLoadout();
  }

  if (slotIndex >= 0 && slotIndex <= 2) {
    p.loadout.pocket1.slots[slotIndex] = weaponId;
    p.armoryLoadout.pocket1.slots[slotIndex] = weaponId;
    saveStoredLoadout(p.armoryLoadout);

    // Jeśli ten slot jest aktualnie trzymany w dłoniach, załóż broń natychmiast
    if (p.loadout.pocket1.activeSlotIndex === slotIndex) {
      equipPocket1Slot(p, slotIndex);
    }
  } else if (slotIndex === 3) {
    if (!Array.isArray(p.loadout.pocket2.throwables)) {
      p.loadout.pocket2.throwables = ['GRENADE'];
    }
    if (!Array.isArray(p.armoryLoadout.pocket2.throwables)) {
      p.armoryLoadout.pocket2.throwables = ['GRENADE'];
    }
    p.loadout.pocket2.throwables[0] = weaponId;
    p.armoryLoadout.pocket2.throwables[0] = weaponId;
    saveStoredLoadout(p.armoryLoadout);
  }

  // Płynne zamknięcie okna wyboru i powrót do widoku slotów
  closeSlotPicker();
  if (typeof window !== 'undefined' && typeof window.refreshLobbyHeroPreview === 'function') {
    window.refreshLobbyHeroPreview();
  }
}
