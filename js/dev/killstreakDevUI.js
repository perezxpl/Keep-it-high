// =========================================================================
// DEV/KILLSTREAKDEVUI.JS - ZAKŁADKA TESTOWANIA SERII ZABÓJSTW W PANELU DEV
// Szybkie wywoływanie wszystkich nagród (UAV, Zrzut, Nalot, Sentry, Dron, Kolos),
// dodawanie fragów do serii oraz testowanie stosu kolejki nagród na HUD.
// =========================================================================

import {
  KILLSTREAKS,
  killstreakState,
  triggerKillstreakUnlockAnim,
  setKillstreakNotification
} from '../killstreaks/state.js';
import {
  activateKillstreak,
  equipVtolGunshipFlare,
  grantVtolGunshipCharge,
  grantOrbitalTurretCharge,
  activateOrbitalTurret,
  registerKillstreakKill,
  initKillstreaks,
  isArena1ActiveForKillstreaks,
  isArena4ActiveForKillstreaks
} from '../killstreaks/logic.js';
import { getArena4OrbitalHandler } from '../killstreaks/arenaSpecialBridge.js';
import { player } from '../player.js';
import { clearJuggernautMode } from '../player/juggernaut.js';
import { restorePlayerArmoryLoadout } from '../loadout/index.js';

let instantActivateMode = true;
let vtolRewardBtn = null;
let orbitalRewardBtn = null;
let spawnCoreRockBtn = null;
let giveCoreModuleBtn = null;

function bindDevAction(el, handler) {
  let lastTriggerMs = 0;
  const wrapped = (e) => {
    if (e) {
      e.stopPropagation();
      e.preventDefault();
    }
    const now = Date.now();
    if (now - lastTriggerMs < 180) return;
    lastTriggerMs = now;
    handler(e);
  };
  el.addEventListener('click', wrapped);
  el.addEventListener('touchend', wrapped);
}

export function syncKillstreakDevArenaUI() {
  if (vtolRewardBtn) {
    const onA1 = (typeof isArena1ActiveForKillstreaks === 'function') ? isArena1ActiveForKillstreaks() : true;
    vtolRewardBtn.classList.toggle('dev-btn-disabled-hint', !onA1);
    vtolRewardBtn.textContent = onA1 ? 'DZIALKO VTOL (7)' : 'DZIALKO (TYLKO A1)';
    vtolRewardBtn.title = onA1
      ? '#3 DZIALKO VTOL (7 fragow) - 30s bliskiego wsparcia miniguna na ARENA_1'
      : 'Dostepne wylacznie na ARENA_1 (Podniebne Szczyty)';
  }
  if (orbitalRewardBtn) {
    const onA4 = (typeof isArena4ActiveForKillstreaks === 'function') ? isArena4ActiveForKillstreaks() : false;
    orbitalRewardBtn.classList.toggle('dev-btn-disabled-hint', !onA4);
    orbitalRewardBtn.textContent = onA4 ? 'ORBITA PLANETOIDA (5)' : 'ORBITA (TYLKO A4)';
    orbitalRewardBtn.title = onA4
      ? '#3 KONTROLA PLANETOIDY (5 fragow) - natychmiastowe podpiecie / nadanie ladunku na ARENA_4'
      : 'Dostepne wylacznie na ARENA_4 (Pas Orbitalny)';
  }
  if (spawnCoreRockBtn) {
    const onA4 = (typeof isArena4ActiveForKillstreaks === 'function') ? isArena4ActiveForKillstreaks() : false;
    spawnCoreRockBtn.classList.toggle('dev-btn-disabled-hint', !onA4);
    spawnCoreRockBtn.textContent = onA4 ? 'SPAWN CORE ROCK' : 'CORE ROCK (TYLKO A4)';
  }
  if (giveCoreModuleBtn) {
    const onA4 = (typeof isArena4ActiveForKillstreaks === 'function') ? isArena4ActiveForKillstreaks() : false;
    giveCoreModuleBtn.classList.toggle('dev-btn-disabled-hint', !onA4);
    giveCoreModuleBtn.textContent = onA4 ? 'DAJ MODUL DZIAL' : 'MODUL (TYLKO A4)';
  }
}

if (typeof window !== 'undefined') {
  window.syncKillstreakDevArenaUI = syncKillstreakDevArenaUI;
}

/**
 * Inicjalizuje sekcje SERIE ZABOJSTW wewnatrz #dev-sec-killstreaks (bez duplikatow)
 */
export function initKillstreaksDevUI() {
  if (typeof document === 'undefined') return;
  const host = document.getElementById('dev-sec-killstreaks') || document.getElementById('dev-menu');
  if (!host || document.getElementById('dev-ks-mode-btn')) return;

  // Przelacznik trybu testowania: Odpal natychmiast vs Dodaj do stosu kolejki
  const modeBtn = document.createElement('button');
  modeBtn.className = 'dev-btn';
  modeBtn.id = 'dev-ks-mode-btn';
  modeBtn.type = 'button';
  modeBtn.title = 'Przelacz: natychmiastowa aktywacja nagrody albo dodanie jej do kolejki na HUD';
  const syncModeBtnUI = () => {
    if (instantActivateMode) {
      modeBtn.textContent = 'TRYB: ODPAL';
      modeBtn.style.borderColor = '#eab308';
      modeBtn.style.color = '#facc15';
      modeBtn.style.background = 'rgba(234, 179, 8, 0.16)';
    } else {
      modeBtn.textContent = 'TRYB: KOLEJKA';
      modeBtn.style.borderColor = '#38bdf8';
      modeBtn.style.color = '#7dd3fc';
      modeBtn.style.background = 'rgba(56, 189, 248, 0.16)';
    }
  };
  syncModeBtnUI();
  bindDevAction(modeBtn, () => {
    instantActivateMode = !instantActivateMode;
    syncModeBtnUI();
  });
  host.appendChild(modeBtn);

  // Przycisk +1 FRAG (test progresu paska i progow serii)
  const addKillBtn = document.createElement('button');
  addKillBtn.className = 'dev-btn';
  addKillBtn.id = 'dev-ks-kill-btn';
  addKillBtn.type = 'button';
  addKillBtn.title = 'Zarejestruj +1 eliminacje do biezacej serii zabojstw';
  addKillBtn.style.cssText = 'border-color: #22c55e; color: #4ade80; font-weight: 700;';
  addKillBtn.textContent = '+1 FRAG';
  bindDevAction(addKillBtn, () => {
    registerKillstreakKill();
  });
  host.appendChild(addKillBtn);

  // Przyciski wszystkich nagrod z katalogu KILLSTREAKS (w tym ZRZUT, #2 NALOT i #3 DZIALKO VTOL)
  for (const ks of KILLSTREAKS) {
    const ksBtn = document.createElement('button');
    ksBtn.className = 'dev-btn dev-ks-reward-btn';
    ksBtn.id = `dev-ks-btn-${ks.id}`;
    ksBtn.dataset.streakId = ks.id;
    ksBtn.type = 'button';
    ksBtn.title = `${ks.name} (${ks.killsRequired} fragow) - ${ks.desc}`;
    const accent = ks.accent || '#00e5ff';
    ksBtn.style.cssText = `border-color: ${accent}; color: ${accent}; font-weight: 700;`;
    ksBtn.textContent = `${ks.short} (${ks.killsRequired})`;
    if (ks.id === 'VTOL_GUNSHIP') vtolRewardBtn = ksBtn;
    if (ks.id === 'ORBITAL_TURRET') orbitalRewardBtn = ksBtn;

    bindDevAction(ksBtn, () => {
      if (ks.id === 'VTOL_GUNSHIP') {
        if (!isArena1ActiveForKillstreaks()) {
          setKillstreakNotification('[DEV] VTOL', 'DOSTEPNE TYLKO NA ARENA_1', '#94a3b8', 2.0, 'VTOL_GUNSHIP');
          return;
        }
        if (instantActivateMode) {
          if (player?.holdingFlareType !== 'GUNSHIP_SUPPORT' && (killstreakState.vtolGunshipReady || 0) <= 0) {
            grantVtolGunshipCharge('DEV', { force: true });
          }
          equipVtolGunshipFlare({ force: true });
        } else {
          grantVtolGunshipCharge('DEV', { force: true });
        }
        return;
      }
      if (ks.id === 'ORBITAL_TURRET') {
        if (!isArena4ActiveForKillstreaks()) {
          setKillstreakNotification('[DEV] ORBITA', 'DOSTEPNE TYLKO NA ARENA_4', '#94a3b8', 2.0, 'ORBITAL_TURRET');
          return;
        }
        if (instantActivateMode) {
          if ((killstreakState.orbitalTurretReady || 0) <= 0) {
            grantOrbitalTurretCharge('DEV', { force: true });
          }
          activateOrbitalTurret(player, { fromDev: true, force: true });
        } else {
          grantOrbitalTurretCharge('DEV', { force: true });
        }
        return;
      }
      if (instantActivateMode) {
        if (ks.id === 'MORTAR_STRIKE' && player?.holdingFlareType === 'MORTAR_STRIKE') {
          activateKillstreak('MORTAR_STRIKE');
          return;
        }
        if (!killstreakState.availableStreaks.includes(ks.id)) {
          killstreakState.availableStreaks.push(ks.id);
        }
        activateKillstreak(ks.id);
      } else {
        killstreakState.availableStreaks.push(ks.id);
        triggerKillstreakUnlockAnim(ks.id);
        setKillstreakNotification(
          `[DEV] DODANO ${ks.tag}`,
          `${ks.name.toUpperCase()} W KOLEJCE (${killstreakState.availableStreaks.length})`,
          accent,
          2.6,
          ks.id
        );
      }
    });

    host.appendChild(ksBtn);
  }

  // Przyciski DEV dla Modulu Dzial na ARENA_4 (natychmiastowy test na telefonie bez czekania)
  const coreBtn = document.createElement('button');
  coreBtn.className = 'dev-btn';
  coreBtn.id = 'dev-a4-spawn-core-btn';
  coreBtn.type = 'button';
  coreBtn.title = 'Natychmiast przywolaj dryfujaca skale z Modulem Dzial na ARENA_4';
  coreBtn.style.cssText = 'border-color: #22d3ee; color: #67e8f9; font-weight: 700;';
  coreBtn.textContent = 'SPAWN CORE ROCK';
  spawnCoreRockBtn = coreBtn;
  bindDevAction(coreBtn, () => {
    if (!isArena4ActiveForKillstreaks()) {
      setKillstreakNotification('[DEV] CORE ROCK', 'DOSTEPNE TYLKO NA ARENA_4', '#94a3b8', 2.0, 'ORBITAL_TURRET');
      return;
    }
    const h = getArena4OrbitalHandler();
    if (h && typeof h.devSpawnCoreRock === 'function') {
      h.devSpawnCoreRock();
      setKillstreakNotification('[DEV] CORE ROCK', 'PRZYWOLANO SKALE Z MODULEM DZIAL', '#22d3ee', 2.2, 'ORBITAL_TURRET');
    }
  });
  host.appendChild(coreBtn);

  const giveModBtn = document.createElement('button');
  giveModBtn.className = 'dev-btn';
  giveModBtn.id = 'dev-a4-give-core-btn';
  giveModBtn.type = 'button';
  giveModBtn.title = 'Przyznaj lokalnemu graczowi Modul Dzial do odblokowania terminali P-01/P-02/P-03';
  giveModBtn.style.cssText = 'border-color: #f59e0b; color: #fcd34d; font-weight: 700;';
  giveModBtn.textContent = 'DAJ MODUL DZIAL';
  giveCoreModuleBtn = giveModBtn;
  bindDevAction(giveModBtn, () => {
    if (!isArena4ActiveForKillstreaks()) {
      setKillstreakNotification('[DEV] MODUL', 'DOSTEPNE TYLKO NA ARENA_4', '#94a3b8', 2.0, 'ORBITAL_TURRET');
      return;
    }
    const h = getArena4OrbitalHandler();
    if (h && typeof h.devGrantCoreModule === 'function') {
      h.devGrantCoreModule(player);
      setKillstreakNotification('[DEV] MODUL DZIAL', 'TERMINALE P-01/P-02/P-03 ODBLOKOWANE', '#22c55e', 2.4, 'ORBITAL_TURRET');
    }
  });
  host.appendChild(giveModBtn);

  // Przycisk RESETU serii i efektow aktywnych
  const resetBtn = document.createElement('button');
  resetBtn.className = 'dev-btn';
  resetBtn.id = 'dev-ks-reset-btn';
  resetBtn.type = 'button';
  resetBtn.title = 'Wyczysc biezaca serie, kolejke nagrod oraz status Kolosa';
  resetBtn.style.cssText = 'border-color: rgba(239, 68, 68, 0.55); color: #f87171; font-weight: 600;';
  resetBtn.textContent = 'RESET SERII';
  bindDevAction(resetBtn, () => {
    initKillstreaks();
    if (player && player.isJuggernaut) {
      clearJuggernautMode(player);
      player.hp = player.maxHp;
      player.vestHp = 0;
      player.hasVest = false;
      player.hasHelmet = false;
      if (player.visuals) {
        player.visuals.hasVest = false;
        player.visuals.hasHelmet = false;
      }
      restorePlayerArmoryLoadout(player);
    }
  });
  host.appendChild(resetBtn);
  syncKillstreakDevArenaUI();
}
