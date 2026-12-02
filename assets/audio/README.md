# Zewnetrzne pliki dzwiekowe (`assets/audio/`)

Gra korzysta wylacznie z prawdziwych nagran audio w domenie publicznej (**CC0 1.0 Universal**) zapisanych w tym katalogu (sztuczna synteza rozgrywki w `js/audio/state.js` jest wylaczona flaga `ENABLE_GAMEPLAY_SYNTH: false`).

## Zrodla uzytych paczek CC0 1.0 (Public Domain)
- **Free Firearm Sound Library (`buddingmonkey/FreeFirearmsSFXLibrary`, CC0 1.0)** — 192 kHz sciezki Master Tracks zza strzelca (bez przesuniec fazowych mikrofonow frontowych): AK-47, Benelli Nova, Winchester Model 12, Tikka, Walther PPQ 9mm, Smith & Wesson, a takze prawdziwe mechaniki broni (przeladowanie, suchy strzal, magazynek, suwadlo, przeladowanie strzelby).
- **Kenney Impact, RPG & Sci-Fi Sounds (`CC0 1.0`)** — trafienia w cialo (`impact_punch_*`), trafienia w kamizelke i tarcze (`impact_plate_*`, `impact_metal_*`), rykoszety (`impact_tin_*`, `impact_generic_*`), tupniecie Enforcera (`impact_mining_*`), kopniecia i odbicia pilki (`impact_soft_*`), slupek (`impact_bell_heavy_*`), skok i ladowanie (`footstep_concrete_*`), sub-basowy wstrzas eksplozji (`lowFrequency_explosion_*`, `explosionCrunch_*`), rzut (`cloth3`), interfejs UI (`ui_click`, `ui_pause`, `ui_resume`), oraz cisnieniowy zrywny strumien gazu dla miotacza ognia (`sci-fi-sounds/thrusterFire_*`).
- **OpenGameArt CC0, Freesound CC0 (`LilMati/459884`) & `lavenderdotpet/CC0-Public-Domain-Sounds` (`CC0 1.0 Universal`)** — taktyczna muzyka w tle menu (`menu_music.mp3` — *Eyes in the Shadows* autorstwa Tsorthan Grove, CC0 1.0), autentyczny spalany ciekly napalm / propan miotacza ognia (`weapon_flamethrower_*.mp3`), wielowarstwowe eksplozje plenerowe i przeciwpancerne (`25-CC0-bang-firework-sfx` + `Warfork CC0` + `Muffled Distant Explosion` + `BB_2HTC Boom`), realistyczne trafienia, przebicia pancerza/helmu oraz ciecia noza (`75-cc0-breaking-falling-hit-sfx`, `100-CC0-wood-metal-SFX`, `Kenney RPG knifeSlice`, `Warfork CC0 blade_strike`, `Wet Break`, `steam hisses`), szybkie ciecia ostrza i rzuty (`Micro Pack - Organic Wooshes/Slash`, `Swishes Sound Pack`, `War on Water/throwgrenade`), rakieta RPG-7 (`missile.wav`), dopalacz Rocket Boots (`sci-fi-sfx/rocket_01.ogg`), plynna petla silnika odrzutowego (`engine_loop.ogg`), headshot i rozczlonkowanie (`Wet Break 1..6`), lekki opor oporzadzenia i ciala przy zgonie (`cloth1/3` + `impact_soft_medium`), fanfara bramki (`theircoming3.ogg`), syrena i dzwonek testowy (`alarm2.ogg`, `Ding.ogg`).

## Podmiana dowolnego dzwieku na wlasny

Jesli chcesz zastapic wybrany efekt wlasnym nagraniem (`.mp3` dla one-shotow i muzyki lub bezszwowy `.wav` PCM 22050 Hz mono dla petli — pelna zgodnosc z iOS Safari / WebKit), **nie musisz modyfikowac kodu JavaScript**:

1. Wrzuc plik do katalogu `assets/audio/`.
2. Zaktualizuj odpowiedni wpis w `assets/audio/manifest.json`:

```json
"weapon_ak47": {
  "src": ["weapon_ak47_1.mp3", "weapon_ak47_2.mp3"],
  "volume": 1.10,
  "pitchJitter": 0.03
}
```

Silnik automatycznie wybierze losowy wariant z tablicy, zastosuje opcjonalny `volume`, `pitchJitter` i `loop`.
W konsoli przegladarki mozesz przetestowac kazdy efekt komenda `KeepItHighAudio.test('weapon_ak47')` albo wyswietlic wszystkie ID przez `KeepItHighAudio.list()`.
