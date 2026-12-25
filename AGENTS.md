# Instrukcje i Architektura dla Agenta AI (Projekt: Keep-it-high)

## Twarde Zasady Weryfikacji i Limitu Rozmiaru Plików
- **Limit 1500 linii**: Wszystkie pliki `.js`, `.css` oraz `.html` w repozytorium podlegają twardemu limitowi **1500 linii** (`MAX_LINES = 1500` w `scripts/verify-syntax.js`).
- **Zakaz podnoszenia `LEGACY_CAPS`**: Nie wolno zwiększać wartości w mapie `LEGACY_CAPS` w `scripts/verify-syntax.js`. Istniejące sufity tymczasowe można wyłącznie **zmniejszać** lub **usuwać** po refaktoryzacji pliku do <= 1500 linii.
- **Obowiązkowa weryfikacja przed zakończeniem**: Przed zakończeniem każdego zadania (oraz przed commitem i pushem) należy uruchomić:
  ```bash
  node scripts/verify-syntax.js
  ```

## 0. Obowiązkowy Start Każdego Zadania — Synchronizacja z Git
- **Zasada Bezwzględna**: Przed przystąpieniem do analizy kodu, planowania czy jakiejkolwiek edycji plików, agent ma BEZWZGLĘDNY OBOWIĄZEK sprawdzić stan zdalnego repozytorium i pobrać najnowsze zmiany:
  ```bash
  git pull origin main
  ```
- **Weryfikacja zmian**: Jeśli na gałęzi `main` pojawiły się nowe commity, agent analizuje co doszło i kontynuuje zadanie bezpośrednio na zaktualizowanym kodzie, aby nigdy nie nadpisać cudzej pracy.

## 1. Korzystanie z CodeGraph (MCP)
- **Zasada Główna**: Przed rozpoczęciem analizy kodu, szukaniem funkcji, zmiennych czy powiązań między plikami JS, ZAWSZE używaj narzędzia CodeGraph (`codegraph_explore` lub `codegraph explore "<zapytanie>"`).
- **Synchronizacja**: Po każdym dodaniu nowego pliku `.js` lub większej refaktoryzacji uruchom `codegraph sync`, aby zaktualizować graf powiązań.

## 2. Architektura Projektu — Co Gdzie Trafia (Mapa Modułów)
Projekt wykorzystuje natywne moduły ES (`type="module"`). **`js/main.js` jest wyłącznie koordynatorem pętli gry (`update()` / `draw()`) oraz inicjalizacji** — NIE dopisuj tam nowej logiki rozgrywki, sterowania ani rysowania.

Każdą nową funkcję umieszczaj w odpowiednim module domenowym:

### Style CSS (`css/`)
Arkusze ładowane kolejno w `index.html` przez `<link rel="stylesheet">` (bez `@import`, z zachowaniem kolejności kaskady):
- `css/base.css` — reset, płótno, kursory, `#rotate-device`, `#loading-overlay`, panel DEV.
- `css/multiplayer.css` — panel P2P (`#multi-panel`, `#mp-modal`) i czat gry (`#game-chat`).
- `css/menu.css` — kontener nakładek UI, nagłówek menu, karta gracza, arkusz rang, kafelki służby.
- `css/menu-hub.css` — centrum dowodzenia menu głównego (przycisk startu, nawigacja, statystyki).
- `css/briefing.css` — Odprawa Taktyczna (karuzela map, opcje bitwy, karty operatorów, stopka, media queries).
- `css/settings.css` — uniwersalne przyciski `.ui-btn*` i okno Ustawień.
- `css/creator.css` — okno Kreatora Postaci.
- `css/pause-mp.css` — kontener pauzy, przycisk pauzy HUD, karty wyboru areny/botów i roster MP.
- `css/pause-menu.css` — 3-zakładkowe Taktyczne Menu Pauzy (`Tactical Pause Hub`) oraz responsywność mobile landscape.
- `css/ranks.css` — modal Stopni Wojskowych i Premii XP.
- `css/armory.css` — Zbrojownia i selektor nagród za serie zabójstw.

### Sterowanie i Wejście (`js/input/`)
- `js/input/index.js` — punkt wejścia łączący wszystkie urządzenia sterujące (`initAllInputHandlers`).
- `js/input/keyboardMouse.js` — obsługa zdarzeń klawiatury i myszy PC (`keys`, `mouseState`, `inputSession`).
- `js/input/touchHandlers.js` — obsługa zdarzeń dotykowych ekranu mobilnego, wirtualnych drążków i kieszeni.
- `js/input/gamepad.js` — obsługa kontrolerów / padów (`gamepadState`, `applyDeadzone`, `initGamepadHandlers`, `pollGamepadInput`).
- `js/input/playerController.js` — logika klatkowa wejścia: celowanie, strzelanie, auto-przeładowanie, timery drążków, ciąg jetpacka.
- `js/mobileControls.js` — definicje i układ geometryczny wirtualnych drążków (`leftStick`, `rightStick`, `pockets`, `btnCluster`).

### Postać Gracza (`js/player/`)
- `js/player/state.js` — domyślne statystyki, fabryka instancji (`createPlayerInstance`), zmiana klasy (`setPlayerClass`), skok.
- `js/player/matchReset.js` — centralny reset tymczasowego stanu meczowego (`resetCombatantMatchState`, `resetAllMatchState`).
- `js/player/index.js` — główna pętla fizyki i cyklu życia postaci w klatce (`updatePlayer`).
- `js/player/actions.js` — akcje bojowe: kopnięcie Spartan Kick, rzut granatem.
- `js/player/locomotion.js` — trajektorie stóp, chód, bieg, sprint i kucanie (`evaluateCrouchState`).
- `js/player/ik.js` — kinematyka odwrotna (2-bone IK) dla rąk i nóg.
- `js/player/death.js` — fizyka ragdolla, śmierć i rozczłonkowanie.
- `js/player/renderer.js` (fasada i koordynator `drawPlayer` dla `js/player/renderer/`: `poseTargets.js`, `poseSolver.js`, `head.js`, `body.js`, `overlays.js`) — główny potok rysowania sylwetki gracza.
- `js/player/marker.js` — taktyczny wskaźnik nad głową lokalnego gracza.
- `js/player/limbs.js` (fasada dla `js/player/limbs/`: `wounds.js`, `equipment.js`, `arms.js`, `legs.js`), `armor.js`, `hair.js`, `facialHair.js`, `headgear.js`, `mask.js`, `neck.js`, `torso.js`, `pants.js`, `shoes.js`, `holsters.js`, `jetpack.js`, `juggernaut.js`, `spawnSafety.js`, `spawnGrounder.js` — części ciała, rany, kosmetyka, ekwipunek wizualny, uziemienie i bezpieczeństwo spawnu.

### Klasy Postaci (`js/classes/`)
- `js/classes/index.js` — rejestr klas (`CLASSES`, `CLASS_LIST`, `DEFAULT_CLASS`).
- `js/classes/aero.js` — Klasa 1: Raptor (plecak odrzutowy, zwrotność w powietrzu).
- `js/classes/striker.js` — Klasa 2: Striker (buty odrzutowe Rocket Boots, super dashe w powietrzu i naziemne).
- `js/classes/enforcer.js` — Klasa 3: Enforcer (kolos, wstrząsy ziemi, taran).

### Uzbrojenie i Pociski (`js/weapons/`, `js/weapons.js`, `js/projectiles.js`)
- `js/weapons/transform.js` — katalog uzbrojenia (`WEAPONS`), chwyty 2D (IK rąk, cięcia wręcz), balistyka i odrzut.
- `js/weapons/renderer.js`, `bulletRenderer.js` — renderowanie broni, smug, łusek i celownika laserowego.
- `js/weapons/rocket.js`, `flamethrower.js` (fasada dla `js/weapons/flamethrower/`: `state.js`, `burn.js`, `surfaceFire.js`, `surfaceRenderer.js`, `stream.js`, `renderer.js`), `molotov.js`, `armorBallistics.js` — rakiety RPG-7, miotacz ognia, Mołotow i balistyka pancerza.
- `js/weapons.js` — wystrzeliwanie (`shootWeapon`), walka wręcz (`executeMeleeAttack`), pętla pocisków (`updateBullets`), przeładowanie (`reloadWeapon`).
- `js/projectiles.js` (fasada i pętla dla `js/projectiles/`: `state.js`, `effects.js`, `explosion.js`, `grenade.js`, `tomahawk.js`) — granaty taktyczne, tomahawk, eksplozje i niszczenie terenu.

### Ekwipunek i Zestawy Bojowe (`js/loadout/`)
- `js/loadout/state.js`, `logic.js`, `armoryUI.js`, `weaponPreviews.js`, `index.js` — sloty i kieszenie, szybkie przełączanie, interfejs Zbrojowni i podgląd uzbrojenia.

### Areny (`js/arenas/`)
- `js/arenas/index.js` — rejestr i przełączanie aren (`getActiveArena`).
- `js/arenas/arena1/` i `js/arenas/arena1.js` — Arena 1 (Gory Alleluja / Sektor 01: `layout.js`, `state.js`, `geometry.js`, `background.js`, `airship.js`, `vtolAirstrike.js`, `vtolDelivery.js`, `airshipCombat.js`, `renderer.js`).
- `js/arenas/arena2/` — Arena 2 (Toksyczna Rafineria / Sektor X: `layout.js`, `state.js`, `renderer.js`, `sewerPipes.js`, `submergedSkeletons.js`).
- `js/arenas/arena3/` — Arena 3 (Tajemnicza Dżungla): `layout.js`, `destructibles.js`, `state.js`, `backdrop.js`, `background.js`, `water.js`, `destruction.js`, `weatheredAssets.js`, `rubbleRenderer.js`, `terrainRenderer.js`, `towersRenderer.js`, `rampsRenderer.js`, `bridgeRenderer.js` i koordynator `renderer.js`.
- `js/arenas/arena4/` i `js/arenas/arena4.js` — Arena 4 (Obsidian Caldera).
- `js/arenas/arena5/` — Arena 5 (Prefabrykator Orbitalny / Sektor 05).

### Tryb Deathmatch (`js/deathmatch/`)
- `js/deathmatch/state.js`, `logic.js`, `renderer.js`, `index.js` — konfiguracja, warunki zwycięstwa, TDM/FFA, HUD bitwy i podium z nagrodami XP.

### Przeszkody, Kolizje, Oświetlenie i Zagrożenia (`js/obstacles/`, `js/lighting/`, `js/hazards/`)
- `js/obstacles/` — `state.js`, `palette.js`, `platforms.js`, `collisions.js`, `polygonCollision.js`, `playerPhysics.js`, `raycast.js`, `renderer.js`, `materials.js`, `procedural.js`.
- `js/lighting/` — `state.js`, `logic.js`, `renderer.js`, `index.js` (dynamiczne światła, fale uderzeniowe, winieta).
- `js/hazards/` — `state.js`, `logic.js`, `renderer.js`, `index.js`.

### AI, Boty, Zombie i Sieć (`js/bot*.js`, `js/zombie/`, `js/network*.js`)
- `js/bot.js` (wspierany przez `js/botTargeting.js`, `js/botCombat.js`, `js/botSensors.js`) i `js/botNavigation.js` — profile i klasy botów, czujniki geometrii/LOS/zagrożeń/łupów, celowanie/strzelanie, walka/umiejętności klasowe oraz uwalnianie spod przeszkód i konstrukcji.
- `js/zombie/` — `state.js`, `logic.js`, `renderer.js`, `network.js`, `index.js`.
- `js/network.js` (fasada dla `js/network/`: `state.js`, `senders.js`, `combatSync.js`, `peerSession.js`, `handlers.js`, `backfill.js`, `ping.js`, `interpolation.js`), `js/networkMatch.js`, `js/networkPlayers.js`, `js/networkQueue.js`, `js/networkUI.js`, `js/networkWebSocket.js` (wspierany przez `js/network/wsTransport.js`, `js/network/wsPingProbe.js`) — P2P WebRTC (PeerJS), WebSocket (kody pokoi, matchmaking, Join-in-Progress, RTT ping), bufor interpolacji migawek i predykcji, backfill botów, lobby i synchronizacja.

### Świat, Kamera, UI, Progresja, Killstreaks, Callouts, Audio i Narzędzia
- `js/world/`, `js/world.js`, `js/camera.js`, `js/particles.js`, `js/background.js` — świat, kamera, cząsteczki, teren, gore.
- `js/ui/` (`hudCanvas.js`, `mobileTopHud.js`, `combatFeed.js`, `classSelectModal.js`, `rankBadges.js`, `rankHud.js`, `uiState.js`, `ranksUI.js`, `settingsUI.js`, `briefingUI.js`, `lobbyTemplate.js`, `lobbyPreview.js`, `lobbyHub.js`, `pauseMenu.js`, `fullscreen.js`, `creatorTiles.js`, `creatorUI.js`, `screenRouter.js`), `manifest.json` oraz fasada `js/uiManager.js`.
- `js/progression.js` — rangi wojskowe, XP i statystyki w `localStorage`.
- `js/killstreaks/` — `state.js`, `carePackage.js`, `carePackageVisuals.js`, `droneModel.js`, `dronePhysics.js`, `droneTransports.js`, `supportStrikes.js`, `sentryGun.js`, `tacticalFlare.js` (rzucana flara sygnalizacyjna dla `#2 NALOT` i `#3 DZIALKO VTOL`), `logic.js`, `renderer.js`, `index.js`.
- `js/callouts/` — `state.js`, `logic.js`, `renderer.js`, `index.js` (medale bojowe i dymki).
- `js/pickup/` — `state.js`, `logic.js`, `renderer.js`, `index.js`.
- `js/menuShowcase.js`, `js/menuShowcaseGlitch.js`, `js/menuFight/index.js` — żywy zwiastun w tle menu i efekt taktycznego zacięcia ekranu przy zmianie mapy.
- `js/audio/` (`state.js`, `samples.js`, `synth.js`, `logic.js`, `music.js`, `index.js`) oraz `assets/audio/`.
- `js/dev/` — `devPanel.js`, `obstacleEditor.js`, `weaponEditor.js`, `killstreakDevUI.js`, `mobilePerfMonitor.js`, `physicsWatchdog.js`, `collisionEditor.js`, `arena1CollisionEditor.js`.

## 3. Limity Wielkości Plików i Zasady Jakości Kodu
1. **Limity linii kodu (`.js`, `.css`, `.html`)**:
   - **Miękki limit (~800–1000 linii)**: Gdy plik przekracza 1000 linii, wydziel nowe funkcje lub sekcje do osobnego podmodułu w odpowiednim katalogu.
   - **Twardy limit (1500 linii)**: Żaden nowy ani istniejący plik `.js`, `.css` czy `.html` nie może rosnąć powyżej 1500 linii. Pliki historyczne wpisane do `LEGACY_CAPS` w `scripts/verify-syntax.js` mają zamrożony sufit — nie wolno podnosić ich limitu (można go tylko obniżać lub usuwać po refaktoryzacji).
2. **Bezpieczeństwo stanu między modułami ES**:
   - Zmienne modyfikowane z wielu modułów przechowuj zawsze jako właściwości eksportowanych obiektów (`state.prop = ...`), a NIE jako prymitywy `export let`.
3. **Obowiązkowa aktualizacja `importmap` w `index.html`**:
   - Po utworzeniu każdego nowego pliku `.js` dopisz go do `<script type="importmap">` w `index.html` i zaktualizuj cache-buster `?v=...`. W plikach `.js` używaj czystych ścieżek względnych (bez `?v=...`).
4. **Bezwzględny wymóg walidacji przed commitem**:
   - **Zakaz polegania na samym `node -c`**: `node -c` nie wykrywa kolizji i błędów specyficznych dla modułów ES.
   - Przed KAŻDYM zatwierdzeniem zmian (`git commit`) i wypchnięciem (`git push`) uruchom:
     ```bash
     node scripts/verify-syntax.js
     ```
   - Skrypt weryfikuje składnię ES (`SourceTextModule`), powiązania importów/eksportów, wykonanie startowe w V8, brak emotikonów w `git diff` oraz twardy limit 1500 linii dla `.js`, `.css` i `.html`.
5. **Weryfikacja referencji po refaktoryzacji**:
   - Po przeniesieniu funkcji między plikami upewnij się, że nie zostały niezaimportowane wywołania (`ReferenceError`) ani zduplikowane eksporty.

## 4. Procedura Wdrażania Całkowicie Nowych Podsystemów Gry
1. **Zakaz upychania do istniejących plików**: Nowego podsystemu NIE wklejaj luzem do `js/main.js`, `js/world.js` ani `js/player.js`.
2. **Stworzenie dedykowanego katalogu domenowego**: Utwórz katalog `js/<nowy_moduł>/` z podziałem na `state.js`, `logic.js` (lub `physics.js`), `renderer.js` i `index.js`.
3. **Zasada „Maksymalnie 3 linijek w `main.js`”**: W `main.js` dodaj wyłącznie import z `index.js`, `initX()`, `updateX(...)` i `drawX(ctx, camera)`.
4. **Obowiązkowa rejestracja**: Dopisz nowe pliki do `importmap` w `index.html`, zaktualizuj `AGENTS.md` i uruchom `codegraph sync`.

## 5. Zarządzanie Gałęziami Git i Kopią Zapasową
- **Automatyczny `git pull origin main` przed startem**: Każde zadanie zaczynaj od pobrania aktualizacji z `origin/main`.
- **Obowiązkowy `git push origin main` po każdym zadaniu**: Po zrealizowaniu zadania, weryfikacji i utworzeniu commita wypchnij zmiany na `main` (`git push origin main`).
- **Bezwzględna ochrona `backup-main`**: NIGDY nie nadpisuj ani nie wypychaj zmian na gałąź `backup-main` bez wyraźnego, bezpośredniego polecenia użytkownika.

## 6. Standard Wizualny UI i Minimalizm Wojskowy (ZERO EMOJIS)
- **Bezwzględny zakaz tanich emotikon (ZERO EMOJIS)**: Pod żadnym pozorem NIE dodawaj emotikonek do kodu, menu, przycisków, HUD-u, kafelków ani komunikatów w grze. Stosuj profesjonalną typografię, surowe etykiety tekstowe, minimalistyczne ikony SVG lub geometryczne znaki wojskowe.
- **Minimalizm i czystość ekranów**: W kreatorze postać stoi w neutralnej pozie garderoby bez efektów bitewnych; ekrany wyboru map i HUD mają być zwarte, pozbawione zbędnych ozdobników i duplikacji informacji.

## 7. Zautomatyzowane Testy Fizyki i Wydajności (Automated Physics & Performance Playtesting)
Projekt posiada system symulacji oparty na Playwright i `js/dev/physicsWatchdog.js`:
```bash
node scripts/ai-playtest.js --arena=arena-5 --duration=25
node scripts/ai-playtest.js --arena=arena-3 --duration=25
npm run playtest:a5
npm run playtest:a3
```
Opcje CLI: `--arena=arena-5|arena-3|arena-4`, `--duration=25`, `--bots=5`, `--headless=true|false`, `--port=8000`.
Watchdog monitoruje: `TELEPORT_ANOMALY`, `BLOCK_PENETRATION`, `FALLING_BLOCK_GLITCH`, `SURFACE_JITTER`, `BLOCK_STATE_DESYNC`, `FRAME_STUTTER` (> 28 ms) i zapisuje raport do `reports/latest-playtest.md` oraz `reports/latest-playtest.json`. Po zmianach w fizyce lub renderowaniu uruchom test i usuń wykryte anomalie przed zakończeniem zadania.

## 8. Build Produkcyjny (`esbuild`) i Bramka CI (`.github/workflows/static.yml`)
- **Praca lokalna bez zmian**: lokalnie gra uruchamia się bezpośrednio ze źródłowego `index.html`, `js/main.js` i `css/*.css` (bez żadnego etapu budowania).
- **Komendy CI / produkcyjne**:
  - `npm run test:ci` — uruchamia pakiet czystych testów jednostkowych Node w `scripts/` (w tym `scripts/test-arena5-drop-jump-spawn.js`, `scripts/test-pause-menu-loadout.js`, `scripts/test-mp-interpolation-prediction.js`, `scripts/test-weapon-drops-physics.js`, `scripts/test-fullscreen-pwa.js`, `scripts/test-match-state-isolation.js`).
  - `npm run build` — generuje produkcyjny katalog `dist/` (`scripts/build-static.mjs` + `esbuild` dla 1 paczki JS i 1 paczki CSS + kopia `assets/`).
- Katalog `dist/` jest objęty `.gitignore` i ignorowany przez `scripts/verify-syntax.js`; generuje się go wyłącznie automatycznie w CI przed publikacją GitHub Pages lub lokalnie na żądanie.
