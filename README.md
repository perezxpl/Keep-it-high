# MAD OPS

[![Deploy static content to Pages](https://github.com/perezxpl/Keep-it-high/actions/workflows/static.yml/badge.svg)](https://github.com/perezxpl/Keep-it-high/actions/workflows/static.yml)

Taktyczna strzelanka aren 2D oparta na fizyce, kinematyce odwrotnej (IK) i natywnych modułach ECMAScript (`HTML5 Canvas` + `Web Audio API` + `WebRTC` / `WebSocket`). Gra działa bezpośrednio w przeglądarce bez zewnętrznych silników gry i jest wdrażana automatycznie pod adresem:

- **Wersja online (GitHub Pages):** https://perezxpl.github.io/Keep-it-high/

---

## Najważniejsze funkcje

### Tryby rozgrywki
- **Team Deathmatch (TDM)** — starcia drużynowe (Niebiescy vs Pomarańczowi) z limitem czasu, fragów lub obu warunków naraz.
- **Free-For-All (FFA)** — każdy na każdego przeciwko botom AI lub innym graczom.
- **Tryb Zombie** — opcjonalna fala zombie uruchamiana w odprawie taktycznej.
- **Multiplayer Online** — sesje wieloosobowe P2P (`PeerJS` WebRTC) oraz opcjonalny dedykowany serwer matchmakingu WebSocket (`server/`) dla maksymalnie 6 graczy na mecz, z czatem meczowym i automatycznym uzupełnianiem składu botami.

### 4 aktywne areny bojowe
1. **Góry Alleluja (`SEKTOR 01` / `arena-1`)** — wiszące góry ponad chmurami, skośne liany i przelot Rozerwanej Góry.
2. **Toksyczna Rafineria (`SEKTOR 02` / `arena-2`)** — przemysłowy kompleks z centralnym wentylatorem i zrzutami żrącego kwasu.
3. **Tajemnicza Dżungla (`SEKTOR 03` / `arena-3`)** — nocna arena ze zniszczalnymi mostami linowymi, rampami i wieżami strażniczymi.
4. **Prefabrykator Orbitalny (`SEKTOR 05` / `arena-5`)** — dynamicznie rosnąca wieża kontenerów z suwnicą oraz detonacjami pełnych linii.

### Klasy operatorów
- **Raptor (`LIGHT`, 85 HP)** — zwiadowca wyposażony w plecak odrzutowy (`Jetpack`) o najwyższej zwrotności w powietrzu.
- **Striker (`MEDIUM`)** — szturmowiec z butami odrzutowymi (`Rocket Boots`), super doskokiem w powietrzu i dopalaczem naziemnym.
- **Enforcer (`HEAVY`, 140 HP)** — ciężki kolos z kinetycznymi tłokami (`Blast Jump` oraz `Ground Slam`) i wzmocnionym pancerzem.

### Arsenał, serie zabójstw i progresja
- **Broń palna i ciężka:** `AK-47`, `SHOTGUN` (SPAS-12), `Barrett .50`, `Miotacz Ognia`, `M134 Minigun`, `Glock 17`, `Magnum .44`, `Obrzyn 12G`, `RPG-7`.
- **Walka wręcz i miotana:** `Nóż M9`, `Maczeta Kukri`, `Toporek Tomahawk` (z rzutem i odzyskiem), `Nano-Saber`, `Granat`, `Koktajl Mołotowa`.
- **Nagrody za serie zabójstw (Killstreaks):** `Radar UAV` (3), `Zrzut Zaopatrzenia` (4), `Nalot Moździerzowy` (5), `Wieżyczka Strażnicza` (7), `Dron Bojowy` (9).
- **Kreator postaci i rangi XP:** pełna personalizacja wyglądu operatora (włosy, zarost, nakrycie głowy, maska, kołnierz, tors, spodnie, buty oraz styl i kolor plecaka odrzutowego) oraz progresja stopni wojskowych zapisywana w `localStorage`.
- **Wieloplatformowe wejście i audio:** obsługa PC, kontrolerów (Gamepad API: Xbox / DualShock / DualSense) oraz urządzeń mobilnych (ekran dotykowy Dual-Stick + kieszenie broni). Zasoby `.webp` i `.mp3` wraz z lekkimi pętlami `.wav` (22050 Hz mono PCM) oraz obsługą `navigator.audioSession` są przystosowane pod iOS Safari / WebKit, Androida i desktop.

---

## Sterowanie

### Klawiatura i mysz (PC)
| Akcja | Klawisz / Przycisk |
| --- | --- |
| Ruch w lewo / prawo | `A` / `D` lub `Strzałka w lewo` / `Strzałka w prawo` |
| Skok / Jetpack (Raptor w powietrzu) | `W` lub `Strzałka w górę` |
| Kucanie / Zeskok z platformy (2x szybko) | `S` lub `Strzałka w dół`, `Ctrl` |
| Sprint / Dopalacz Rocket Boots | `Shift` lub `C` (`X` ładowanie butów Strikera) |
| Celowanie | Ruch myszą |
| Strzał / Atak bronią białą | `LPM` (Lewy Przycisk Myszy) |
| Kopniak / Rzut Toporkiem Tomahawk | `PPM` (Prawy Przycisk Myszy) lub `Spacja` (kopniak) |
| Przeładowanie | `R` |
| Rzut granatem lub Mołotowem | `G` |
| Podniesienie / zamiana broni | `E` |
| Wybór broni i szybka zmiana | `1`, `2`, `3`, `Q`, kółko myszy |
| Aktywacja nagrody Killstreak | `K` lub `4` (gdy nagroda jest gotowa) |
| Czat w meczu | `T` |
| Pauza / Powrót | `Esc` lub `P` |
| Narzędzia DEV / Edytor broni / Arena | `` ` `` (`~`), `F6`, `M` (`F2` / `0`) |

Dodatkowo gra automatycznie obsługuje podłączony kontroler (**Gamepad API**: gałki ruchu i celowania, spusty `LT`/`RT`, `A`/`Cross` skok, `B`/`Circle` kucanie, `X`/`Square` przeładowanie, `Y`/`Triangle` zmiana broni, `LB`/`RB` granat i kopniak) oraz interfejs dotykowy **Dual-Stick** na ekranach mobilnych.

---

## Uruchomienie lokalne (bez budowania)

Lokalnie projekt nie wymaga żadnego kroku kompilacji ani bundlowania — przeglądarka ładuje bezpośrednio `index.html`, `js/main.js` oraz arkusze `css/*.css` poprzez `importmap`.

### 1. Klient gry
Wymagany jest lokalny serwer HTTP (z uwagi na natywne moduły ES):

- **Python (Windows / macOS / Linux):**
  ```bash
  python server.py
  ```
  Następnie otwórz `http://localhost:8000/`.
- **Windows (bez Pythona):** uruchom [Uruchom_Serwer_Lokalny.bat](Uruchom_Serwer_Lokalny.bat).

### 2. Opcjonalny serwer matchmakingu (WebSocket)
Szczegóły wdrożenia w chmurze opisano w [server/README.md](server/README.md). Uruchomienie lokalne:
```bash
cd server
npm install
npm start
```
Serwer nasłuchuje domyślnie na porcie `3000` (`ws://localhost:3000`).

---

## Budowanie produkcyjne, testy i CI

Do uruchamiania testów automatycznych oraz paczkowania produkcyjnego wymagany jest Node.js (CI używa Node 22 LTS):

```bash
npm install
```

Dostępne polecenia:
- `npm run build` — buduje katalog `dist/` za pomocą `esbuild` ([scripts/build-static.mjs](scripts/build-static.mjs)): 1 zminifikowana paczka JS (`target: ['es2020', 'safari15']`), 1 paczka CSS, przepisany `dist/index.html` oraz kopia `assets/`.
- `npm run test:ci` — uruchamia pakiet 8 czystych testów jednostkowych Node w `scripts/` (kolizje aren, destrukcja mostu i wież, fizyka beczek i kwasu, headshoty i callouty, punktacja i backfill botów, bezpieczeństwo respawnu, zamiana broni).
- `node scripts/verify-syntax.js` — sprawdza składnię ES (`vm.SourceTextModule`), wiązanie importów/eksportów, próbne wykonanie grafu modułów w V8, brak emotikonów w `git diff` oraz limit `1500` linii dla `.js`, `.css` i `.html`.
- `node scripts/verify-assets-and-ios-audio.mjs` — weryfikuje brak plików `.ogg`/`.png` w `assets/`, poprawność nagłówków `.mp3`/`.wav`/`.webp`, spójność [assets/audio/manifest.json](assets/audio/manifest.json), brak martwych ścieżek w kodzie oraz obsługę Web Audio pod iOS Safari.
- `npm run playtest:a5` / `npm run playtest:a3` — zautomatyzowane testy fizyki i wydajności w Playwright z udziałem `physicsWatchdog.js`.

Workflow GitHub Actions ([.github/workflows/static.yml](.github/workflows/static.yml)) przy każdym pushu na `main` uruchamia kolejno `verify-syntax.js`, `verify-assets-and-ios-audio.mjs`, `npm run test:ci`, `npm run build`, a następnie wdraża wyłącznie wygenerowany katalog `./dist` na GitHub Pages.

---

## Struktura projektu

```text
Keep-it-high/
├── index.html                  # Punkt startowy HTML, UI menu/odprawy oraz importmap
├── server.py                   # Lokalny serwer HTTP bez cache z typami MIME (.webp, .mp3)
├── package.json                # Zależności developerskie (esbuild, playwright) i skrypty CI
├── .github/workflows/          # Pipeline CI oraz wdrożenie ./dist na GitHub Pages
├── assets/                     # Tekstury .webp/.svg oraz nagrania audio .mp3/.wav i manifest.json
├── css/                        # 10 tematycznych arkuszy stylów ładowanych kaskadowo
├── js/
│   ├── main.js                 # Koordynator pętli gry (update / draw) i inicjalizacji
│   ├── arenas/                 # Implementacje 4 aren (arena1, arena2, arena3, arena5)
│   ├── audio/                  # Silnik Web Audio API utwardzony pod iOS Safari / WebKit
│   ├── classes/                # Klasy operatorów: Raptor, Striker, Enforcer
│   ├── deathmatch/             # Logika trybów TDM / FFA, HUD i podium
│   ├── input/                  # Obsługa klawiatury/myszy, gamepada oraz sterowania dotykowego
│   ├── killstreaks/            # Nagrody za serie zabójstw (UAV, zrzut, moździerz, sentry, dron)
│   ├── loadout/                # Ekwipunek bojowy, Zbrojownia i podglądy broni
│   ├── network*.js / network/  # Synchronizacja P2P WebRTC, WebSocket i czat
│   ├── obstacles/ / hazards/   # Kolizje, materiały, beczki wybuchowe i kwas
│   ├── player/                 # Fizyka postaci, kinematyka IK, ragdoll i renderer
│   ├── projectiles/            # Granaty, tomahawki, eksplozje i niszczenie terenu
│   ├── ui/ / uiManager.js      # Ekrany menu, odprawa, ustawienia, kreator postaci i rangi XP
│   ├── weapons/ / weapons.js   # Balistyka, odrzut, miotacz ognia, Mołotow i RPG-7
│   └── zombie/                 # Tryb hordy zombie
├── scripts/                    # Skrypty budowania (build-static.mjs), walidatory i testy Node/Playwright
└── server/                     # Opcjonalny serwer matchmakingu Node.js + WebSocket
```

---

## Prawa autorskie i licencja

`MAD OPS` (repozytorium: `Keep-it-high`) jest projektem **własnościowym (All Rights Reserved)**. Cały kod źródłowy, mechanika rozgrywki, grafika, układy interfejsu oraz dokumentacja są chronione prawem autorskim i stanowią własność autora (`perezxpl`).

Kopiowanie, modyfikowanie, dystrybucja, sublicencjonowanie, ponowny hosting, publiczne udostępnianie lub jakiekolwiek wykorzystanie komercyjne oprogramowania albo jego zasobów (w całości lub w części) bez uprzedniej, wyraźnej pisemnej zgody właściciela praw autorskich jest surowo zabronione. Zobacz pełną treść w pliku [LICENSE](LICENSE). Informacje o źródłach zewnętrznych nagrań audio CC0 znajdują się w [assets/audio/README.md](assets/audio/README.md).
