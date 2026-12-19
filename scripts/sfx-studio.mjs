// =============================================================================
// SCRIPTS/SFX-STUDIO.MJS - LOKALNY PIPELINE SFX (ELEVENLABS + FFMPEG + A/B)
// Narzedzie deweloperskie do przygotowania statycznych plikow audio MAD OPS.
// Sama gra w przegladarce NIE laczy sie z zadnym zewnetrznym API.
// =============================================================================

import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { buildPreviewHtml } from './sfx-preview.mjs';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = path.resolve(__dirname, '..');

const DEFAULT_RECIPES_PATH = path.join(ROOT, 'scripts', 'sfx-recipes.json');
const AUDIO_ASSETS_DIR = path.join(ROOT, 'assets', 'audio');
const AUDIO_MANIFEST_PATH = path.join(AUDIO_ASSETS_DIR, 'manifest.json');
const TMP_SFX_DIR = path.join(ROOT, 'tmp_sfx');
const RAW_DIR = path.join(TMP_SFX_DIR, 'raw');
const READY_DIR = path.join(TMP_SFX_DIR, 'ready');
const PREVIEW_HTML_PATH = path.join(TMP_SFX_DIR, 'preview.html');

const ELEVENLABS_SFX_URL = 'https://api.elevenlabs.io/v1/sound-generation?output_format=mp3_44100_128';
const ELEVENLABS_QUOTA_URL = 'https://api.elevenlabs.io/v1/user/subscription';
const CREDITS_PER_SECOND = 40;
const MIN_DURATION_SEC = 0.5;
const MAX_DURATION_SEC = 3.0;
const DEFAULT_PROMPT_INFLUENCE = 0.55;
const WAV_TARGET_PEAK_DBFS = -3.0;
const WAV_LOOP_CROSSFADE_SEC = 0.12;
const ALLOWED_WAVES = new Set(['all', 'missing', 'replacements']);

// -----------------------------------------------------------------------------
// Pomocniki: .env, CLI args, wykrywanie ffmpeg / ffprobe
// -----------------------------------------------------------------------------

function parseDotEnvFile(filePath) {
  const vars = {};
  if (!fs.existsSync(filePath)) return vars;
  const content = fs.readFileSync(filePath, 'utf8');
  for (const rawLine of content.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith('#')) continue;
    const eqIdx = line.indexOf('=');
    if (eqIdx <= 0) continue;
    const key = line.slice(0, eqIdx).trim();
    let val = line.slice(eqIdx + 1).trim();
    if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) {
      val = val.slice(1, -1);
    }
    if (key) vars[key] = val;
  }
  return vars;
}

function loadLocalEnv() {
  const envPaths = [path.join(ROOT, '.env'), path.join(ROOT, '.env.local')];
  const merged = {};
  for (const envPath of envPaths) {
    Object.assign(merged, parseDotEnvFile(envPath));
  }
  for (const [k, v] of Object.entries(merged)) {
    if (process.env[k] === undefined || process.env[k] === '') {
      process.env[k] = v;
    }
  }
}

function printHelp() {
  console.log([
    'MAD OPS SFX Studio - lokalny pipeline generowania, obrobki i odsluchu A/B',
    '',
    'Uzycie:',
    '  node scripts/sfx-studio.mjs [opcje]',
    '',
    'Opcje:',
    '  --dry-run                    (domyslne) Lista receptur, koszt kredytow, brak requestow generujacych',
    '  --generate                   Wygeneruj dzwieki przez ElevenLabs API i wykonaj post-processing ffmpeg',
    '  --reprocess                  Przepusc ponownie istniejace pliki z tmp_sfx/raw/ przez filtry ffmpeg (0 kredytow)',
    '  --quota                      Sprawdz stan kredytow konta ElevenLabs (GET /v1/user/subscription)',
    '  --wave <all|missing|replacements>  Filtr fali receptur (domyslnie: all)',
    '  --only id1,id2               Przetworz wylacznie wybrane pozycje z pliku receptur',
    '  --variants <n>               Liczba wariantow na pozycje (domyslnie: 1)',
    '  --force                      Nadpisz istniejace surowe pliki w tmp_sfx/raw/',
    '  --preview-only               Wygeneruj wylacznie strone odsluchu A/B (tmp_sfx/preview.html)',
    '  --prepare-music <sciezka>    Lokalna obrobka zewnetrznego .mp3 do tmp_sfx/ready/menu_music.mp3 (44100 Hz stereo 112k -16 LUFS)',
    '  --start <sek>                Poczatek wycinka dla --prepare-music (domyslnie: 0)',
    '  --end <sek>                  Koniec wycinka dla --prepare-music (np. 60; domyslnie: koniec utworu)',
    '  --recipes <sciezka>          Alternatywny plik receptur JSON (domyslnie: scripts/sfx-recipes.json)',
    '  --help, -h                   Pokaz pomoc'
  ].join('\n'));
}

function parseWaveArg(raw) {
  const wave = String(raw || '').trim().toLowerCase();
  if (!ALLOWED_WAVES.has(wave)) {
    throw new Error(`Nieprawidlowa wartosc --wave: "${raw}". Dozwolone: all, missing, replacements.`);
  }
  return wave;
}

function parseNonNegativeFloat(raw, flagName) {
  const val = Number.parseFloat(raw);
  if (!Number.isFinite(val) || val < 0) {
    throw new Error(`Nieprawidlowa wartosc ${flagName}: "${raw}". Oczekiwano liczby >= 0.`);
  }
  return val;
}

function parseArgs(argv) {
  const opts = {
    generate: false,
    reprocess: false,
    dryRun: false,
    quota: false,
    previewOnly: false,
    force: false,
    variants: 1,
    wave: 'all',
    only: null,
    prepareMusic: null,
    musicStart: 0,
    musicEnd: null,
    recipesPath: DEFAULT_RECIPES_PATH,
    help: false
  };

  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === '--help' || arg === '-h') {
      opts.help = true;
    } else if (arg === '--generate') {
      opts.generate = true;
    } else if (arg === '--reprocess') {
      opts.reprocess = true;
    } else if (arg === '--dry-run') {
      opts.dryRun = true;
    } else if (arg === '--quota') {
      opts.quota = true;
    } else if (arg === '--preview-only') {
      opts.previewOnly = true;
    } else if (arg === '--force') {
      opts.force = true;
    } else if (arg === '--wave') {
      opts.wave = parseWaveArg(argv[++i]);
    } else if (arg.startsWith('--wave=')) {
      opts.wave = parseWaveArg(arg.slice('--wave='.length));
    } else if (arg === '--variants' || arg.startsWith('--variants=')) {
      const raw = arg === '--variants' ? argv[++i] : arg.slice('--variants='.length);
      const n = Number.parseInt(raw, 10);
      if (!Number.isFinite(n) || n < 1 || n > 10) {
        throw new Error(`Nieprawidlowa wartosc --variants: "${raw}". Dozwolone: 1..10.`);
      }
      opts.variants = n;
    } else if (arg === '--only' || arg.startsWith('--only=')) {
      const raw = (arg === '--only' ? argv[++i] : arg.slice('--only='.length)) || '';
      const ids = raw.split(',').map((s) => s.trim()).filter(Boolean);
      opts.only = opts.only ? [...new Set([...opts.only, ...ids])] : ids;
    } else if (arg === '--prepare-music' || arg.startsWith('--prepare-music=')) {
      const raw = arg === '--prepare-music' ? argv[++i] : arg.slice('--prepare-music='.length);
      if (!raw) throw new Error('Brak sciezki pliku MP3 dla --prepare-music.');
      opts.prepareMusic = path.resolve(process.cwd(), raw);
    } else if (arg === '--start' || arg.startsWith('--start=')) {
      const raw = arg === '--start' ? argv[++i] : arg.slice('--start='.length);
      opts.musicStart = parseNonNegativeFloat(raw, '--start');
    } else if (arg === '--end' || arg.startsWith('--end=')) {
      const raw = arg === '--end' ? argv[++i] : arg.slice('--end='.length);
      opts.musicEnd = parseNonNegativeFloat(raw, '--end');
    } else if (arg === '--recipes' || arg.startsWith('--recipes=')) {
      const raw = arg === '--recipes' ? argv[++i] : arg.slice('--recipes='.length);
      if (!raw) throw new Error('Brak sciezki dla --recipes.');
      opts.recipesPath = path.resolve(ROOT, raw);
    } else {
      throw new Error(`Nieznana flaga: ${arg}. Uzyj --help aby zobaczyc dostepne opcje.`);
    }
  }

  if (opts.musicEnd !== null && opts.musicEnd <= opts.musicStart) {
    throw new Error(`Nieprawidlowy zakres muzyki: --end (${opts.musicEnd}) musi byc wieksze niz --start (${opts.musicStart}).`);
  }

  if (opts.previewOnly || opts.prepareMusic || opts.reprocess) {
    opts.generate = false;
  } else if (!opts.generate) {
    opts.dryRun = true;
  }

  return opts;
}

function canExecuteBinary(binPath, args = ['-version']) {
  const res = spawnSync(binPath, args, { stdio: 'ignore', windowsHide: true });
  return res.status === 0;
}

function findExecutableInWinGet(exeName) {
  const localAppData = process.env.LOCALAPPDATA;
  if (!localAppData) return null;

  const linkCandidate = path.join(localAppData, 'Microsoft', 'WinGet', 'Links', exeName);
  if (fs.existsSync(linkCandidate) && canExecuteBinary(linkCandidate)) {
    return linkCandidate;
  }

  const pkgsDir = path.join(localAppData, 'Microsoft', 'WinGet', 'Packages');
  if (!fs.existsSync(pkgsDir)) return null;

  try {
    const entries = fs.readdirSync(pkgsDir, { withFileTypes: true });
    for (const entry of entries) {
      if (!entry.isDirectory() || !/ffmpeg/i.test(entry.name)) continue;
      const pkgDir = path.join(pkgsDir, entry.name);
      const subEntries = fs.readdirSync(pkgDir, { withFileTypes: true });
      for (const sub of subEntries) {
        if (!sub.isDirectory()) continue;
        const binCandidate = path.join(pkgDir, sub.name, 'bin', exeName);
        if (fs.existsSync(binCandidate) && canExecuteBinary(binCandidate)) {
          return binCandidate;
        }
      }
    }
  } catch {
    return null;
  }
  return null;
}

function resolveMediaTool(baseName) {
  const exeName = process.platform === 'win32' ? `${baseName}.exe` : baseName;
  if (canExecuteBinary(baseName)) {
    return { path: baseName, source: 'PATH' };
  }
  if (process.platform === 'win32') {
    const wingetPath = findExecutableInWinGet(exeName);
    if (wingetPath) {
      return { path: wingetPath, source: 'WinGet' };
    }
  }
  return null;
}

// -----------------------------------------------------------------------------
// Receptury i kalkulacja kredytow
// -----------------------------------------------------------------------------

function normalizeRecipe(raw, defaults = {}) {
  if (!raw || typeof raw !== 'object') {
    throw new Error('Nieprawidlowy wpis receptury (oczekiwano obiektu).');
  }
  const id = String(raw.id || '').trim();
  if (!/^[a-z0-9_-]+$/i.test(id)) {
    throw new Error(`Nieprawidlowe id receptury: "${raw.id}".`);
  }
  const durationSeconds = Number(raw.durationSeconds);
  if (
    raw.durationSeconds === null ||
    raw.durationSeconds === undefined ||
    !Number.isFinite(durationSeconds) ||
    durationSeconds < MIN_DURATION_SEC ||
    durationSeconds > MAX_DURATION_SEC
  ) {
    throw new Error(
      `Receptura "${id}" musi miec jawne durationSeconds w zakresie ${MIN_DURATION_SEC}..${MAX_DURATION_SEC} (otrzymano: ${raw.durationSeconds}).`
    );
  }

  const prompt = String(raw.prompt || '').trim();
  if (!prompt) {
    throw new Error(`Receptura "${id}" ma pusty prompt.`);
  }

  const rawInfluence = raw.promptInfluence ?? defaults.promptInfluence ?? DEFAULT_PROMPT_INFLUENCE;
  const promptInfluence = Number(rawInfluence);
  if (!Number.isFinite(promptInfluence) || promptInfluence < 0 || promptInfluence > 1) {
    throw new Error(`Receptura "${id}" ma nieprawidlowe promptInfluence: ${rawInfluence}.`);
  }

  const type = raw.type || defaults.type || 'mp3_oneshot';
  if (type !== 'mp3_oneshot' && type !== 'wav_loop') {
    throw new Error(`Receptura "${id}" ma nieobslugiwany typ: "${type}". Dozwolone: mp3_oneshot, wav_loop.`);
  }

  const defaultExt = type === 'wav_loop' ? '.wav' : '.mp3';
  const targetFile = String(raw.targetFile || `${id}${defaultExt}`).trim();
  const profile = raw.profile || defaults.profile || (id.startsWith('ui_') ? 'ui' : 'sfx');
  const loop = Boolean(raw.loop ?? defaults.loop ?? (type === 'wav_loop'));
  const wave = String(raw.wave || defaults.wave || 'missing').trim().toLowerCase();

  return {
    id,
    wave,
    category: String(raw.category || 'general'),
    manifestKey: String(raw.manifestKey || id),
    targetFile,
    type,
    profile,
    durationSeconds,
    promptInfluence,
    loop,
    prompt,
    existingFile: raw.existingFile ? String(raw.existingFile) : null
  };
}

function loadRecipes(recipesPath) {
  if (!fs.existsSync(recipesPath)) {
    throw new Error(`Nie znaleziono pliku receptur: ${recipesPath}`);
  }
  const parsed = JSON.parse(fs.readFileSync(recipesPath, 'utf8'));
  if (!parsed || !Array.isArray(parsed.recipes)) {
    throw new Error(`Plik receptur musi zawierac tablice "recipes": ${recipesPath}`);
  }
  const defaults = parsed.defaults || {};
  const recipes = parsed.recipes.map((entry) => normalizeRecipe(entry, defaults));
  const seen = new Set();
  for (const r of recipes) {
    if (seen.has(r.id)) {
      throw new Error(`Zduplikowane id receptury: "${r.id}".`);
    }
    seen.add(r.id);
  }
  return {
    meta: { version: parsed.version || 2, wave: parsed.wave || 'all', description: parsed.description || '' },
    recipes
  };
}

function filterRecipes(recipes, wave, onlyIds) {
  const byWave = wave === 'all' ? recipes : recipes.filter((r) => r.wave === wave);
  if (!onlyIds || onlyIds.length === 0) return byWave;
  const knownAllIds = new Set(recipes.map((r) => r.id));
  const missing = onlyIds.filter((id) => !knownAllIds.has(id));
  if (missing.length > 0) {
    throw new Error(`Nieznane ID w --only: ${missing.join(', ')}.`);
  }
  const wanted = new Set(onlyIds);
  const matched = byWave.filter((r) => wanted.has(r.id));
  if (matched.length === 0) {
    throw new Error(`Brak pozycji z --only w wybranej fali (--wave ${wave}).`);
  }
  return matched;
}

function estimateCredits(durationSeconds, variants) {
  return Math.ceil(durationSeconds * CREDITS_PER_SECOND * variants);
}

function printCostTable(recipes, variants, modeLabel, waveLabel) {
  const rows = recipes.map((r) => ({
    id: r.id,
    wave: r.wave,
    cat: r.category,
    target: r.targetFile,
    mode: r.type === 'wav_loop' ? 'wav_loop' : `mp3:${r.profile}`,
    dur: `${r.durationSeconds.toFixed(1)}s`,
    inf: r.promptInfluence.toFixed(2),
    cost: estimateCredits(r.durationSeconds, variants)
  }));

  const totalSec = recipes.reduce((sum, r) => sum + r.durationSeconds * variants, 0);
  const totalCredits = rows.reduce((sum, row) => sum + row.cost, 0);

  const wId = Math.max(2, ...rows.map((r) => r.id.length));
  const wWave = Math.max(4, ...rows.map((r) => r.wave.length));
  const wCat = Math.max(9, ...rows.map((r) => r.cat.length));
  const wTarget = Math.max(6, ...rows.map((r) => r.target.length));
  const wMode = Math.max(6, ...rows.map((r) => r.mode.length));

  const pad = (s, w) => String(s).padEnd(w, ' ');
  const padL = (s, w) => String(s).padStart(w, ' ');

  console.log(`\n=== SFX STUDIO [${modeLabel}] | Wave: ${waveLabel} | Pozycji: ${recipes.length} | Warianty: ${variants} ===`);
  const header = `${pad('ID', wId)}  ${pad('WAVE', wWave)}  ${pad('KATEGORIA', wCat)}  ${pad('TARGET', wTarget)}  ${pad('PROFIL', wMode)}  ${padL('CZAS', 5)}  ${padL('INF', 4)}  ${padL('KREDYTY', 7)}`;
  const sep = '-'.repeat(header.length);
  console.log(header);
  console.log(sep);
  for (const row of rows) {
    console.log(
      `${pad(row.id, wId)}  ${pad(row.wave, wWave)}  ${pad(row.cat, wCat)}  ${pad(row.target, wTarget)}  ${pad(row.mode, wMode)}  ${padL(row.dur, 5)}  ${padL(row.inf, 4)}  ${padL(row.cost, 7)}`
    );
  }
  console.log(sep);
  console.log(
    `SUMA: ${recipes.length} pozycji x ${variants} war. = ${totalSec.toFixed(1)}s | SZACOWANY KOSZT: ${totalCredits} kredytow (${CREDITS_PER_SECOND} kred./s)`
  );
  return { totalSec, totalCredits };
}

// -----------------------------------------------------------------------------
// API ElevenLabs (Quota + Sound Generation)
// -----------------------------------------------------------------------------

function requireApiKey() {
  const key = (process.env.ELEVENLABS_API_KEY || '').trim();
  if (!key) {
    throw new Error(
      'Brak klucza ELEVENLABS_API_KEY. Utworz lokalny plik .env na podstawie .env.example i uzupelnij klucz.'
    );
  }
  return key;
}

async function fetchQuota() {
  const key = (process.env.ELEVENLABS_API_KEY || '').trim();
  if (!key) {
    console.log('[QUOTA] Brak ELEVENLABS_API_KEY w .env / srodowisku — pomijam zapytanie do API.');
    return null;
  }
  const res = await fetch(ELEVENLABS_QUOTA_URL, {
    method: 'GET',
    headers: { 'xi-api-key': key, Accept: 'application/json' }
  });
  if (!res.ok) {
    const body = await res.text().catch(() => '');
    throw new Error(`Blad sprawdzania limitu ElevenLabs (HTTP ${res.status}): ${body.slice(0, 300)}`);
  }
  const data = await res.json();
  const used = Number(data.character_count ?? 0);
  const limit = Number(data.character_limit ?? 0);
  const remaining = Math.max(0, limit - used);
  const tier = data.tier || 'unknown';
  const resetUnix = Number(data.next_character_count_reset_unix || 0);
  const resetStr = resetUnix > 0 ? new Date(resetUnix * 1000).toISOString().slice(0, 10) : 'brak danych';

  console.log(`\n[QUOTA] Tier: ${tier} | Wykorzystane: ${used} / ${limit} | Pozostalo: ${remaining} kredytow | Reset: ${resetStr}`);
  return { tier, used, limit, remaining, resetStr };
}

async function generateRawClip(recipe, apiKey, outPath) {
  if (!Number.isFinite(recipe.durationSeconds) || recipe.durationSeconds < MIN_DURATION_SEC || recipe.durationSeconds > MAX_DURATION_SEC) {
    throw new Error(`Ochrona kosztow: niedozwolony duration_seconds (${recipe.durationSeconds}) dla "${recipe.id}".`);
  }

  const payload = {
    text: recipe.prompt,
    duration_seconds: recipe.durationSeconds,
    prompt_influence: recipe.promptInfluence,
    loop: Boolean(recipe.loop)
  };

  const res = await fetch(ELEVENLABS_SFX_URL, {
    method: 'POST',
    headers: {
      'xi-api-key': apiKey,
      'Content-Type': 'application/json',
      Accept: 'audio/mpeg'
    },
    body: JSON.stringify(payload)
  });

  if (!res.ok) {
    const body = await res.text().catch(() => '');
    throw new Error(`ElevenLabs HTTP ${res.status} dla "${recipe.id}": ${body.slice(0, 400)}`);
  }

  const arr = await res.arrayBuffer();
  const buf = Buffer.from(arr);
  if (buf.length < 256) {
    throw new Error(`Otrzymano zbyt maly plik audio (${buf.length} B) dla "${recipe.id}".`);
  }
  fs.mkdirSync(path.dirname(outPath), { recursive: true });
  fs.writeFileSync(outPath, buf);
  return buf.length;
}

// -----------------------------------------------------------------------------
// Post-processing ffmpeg i inspekcja ffprobe
// -----------------------------------------------------------------------------

function detectMaxVolumeDb(ffmpegPath, inputPath) {
  const res = spawnSync(
    ffmpegPath,
    ['-hide_banner', '-nostats', '-i', inputPath, '-af', 'volumedetect', '-f', 'null', '-'],
    { encoding: 'utf8', windowsHide: true }
  );
  const stderr = res.stderr || '';
  const match = /max_volume:\s*(-?\d+(?:\.\d+)?)\s*dB/i.exec(stderr);
  if (!match) return null;
  const val = Number.parseFloat(match[1]);
  return Number.isFinite(val) ? val : null;
}

function probeDurationSec(ffprobePath, filePath) {
  if (!ffprobePath || !fs.existsSync(filePath)) return null;
  const res = spawnSync(
    ffprobePath,
    ['-v', 'error', '-show_entries', 'format=duration', '-of', 'default=noprint_wrappers=1:nokey=1', filePath],
    { encoding: 'utf8', windowsHide: true }
  );
  if (res.status !== 0) return null;
  const val = Number.parseFloat((res.stdout || '').trim());
  return Number.isFinite(val) ? val : null;
}

function processSeamlessWavLoop(ffmpegPath, ffprobePath, rawPath, readyPath, recipeId) {
  const tempLoopPath = `${readyPath}.seamtmp.wav`;
  const dur = probeDurationSec(ffprobePath, rawPath);
  const xf = (dur && dur > 0.3) ? Math.min(WAV_LOOP_CROSSFADE_SEC, dur * 0.25) : 0;

  try {
    let stage1Args;
    if (dur && xf > 0.02) {
      const tailStart = Number((dur - xf).toFixed(6));
      const xfStr = Number(xf.toFixed(6));
      const durStr = Number(dur.toFixed(6));
      const filterComplex = [
        `[0:a]highpass=f=40,asplit=3[h][m][t]`,
        `[t]atrim=start=${tailStart}:end=${durStr},asetpts=PTS-STARTPTS,afade=t=out:st=0:d=${xfStr}:curve=qsin[t_fade]`,
        `[h]atrim=start=0:end=${xfStr},asetpts=PTS-STARTPTS,afade=t=in:st=0:d=${xfStr}:curve=qsin[h_fade]`,
        `[t_fade][h_fade]amix=inputs=2:duration=first:normalize=0[seam]`,
        `[m]atrim=start=${xfStr}:end=${tailStart},asetpts=PTS-STARTPTS[mid]`,
        `[seam][mid]concat=n=2:v=0:a=1[out]`
      ].join(';');
      stage1Args = [
        '-hide_banner', '-loglevel', 'error', '-y',
        '-i', rawPath,
        '-filter_complex', filterComplex,
        '-map', '[out]',
        '-ac', '1',
        '-ar', '22050',
        '-c:a', 'pcm_f32le',
        tempLoopPath
      ];
    } else {
      stage1Args = [
        '-hide_banner', '-loglevel', 'error', '-y',
        '-i', rawPath,
        '-af', 'highpass=f=40',
        '-ac', '1',
        '-ar', '22050',
        '-c:a', 'pcm_f32le',
        tempLoopPath
      ];
    }

    const r1 = spawnSync(ffmpegPath, stage1Args, { encoding: 'utf8', windowsHide: true });
    if (r1.status !== 0) {
      throw new Error(`Blad ffmpeg (wav_loop crossfade) dla "${recipeId}": ${r1.stderr || r1.stdout}`);
    }

    const peakDb = detectMaxVolumeDb(ffmpegPath, tempLoopPath);
    const gainDb = peakDb === null ? 0 : (WAV_TARGET_PEAK_DBFS - peakDb);
    const clampedGain = Math.max(-24, Math.min(24, gainDb));
    const stage2Args = [
      '-hide_banner', '-loglevel', 'error', '-y',
      '-i', tempLoopPath,
      '-af', `volume=${clampedGain.toFixed(2)}dB`,
      '-ac', '1',
      '-ar', '22050',
      '-c:a', 'pcm_s16le',
      '-map_metadata', '-1',
      readyPath
    ];
    const r2 = spawnSync(ffmpegPath, stage2Args, { encoding: 'utf8', windowsHide: true });
    if (r2.status !== 0) {
      throw new Error(`Blad ffmpeg (wav_loop normalize) dla "${recipeId}": ${r2.stderr || r2.stdout}`);
    }
  } finally {
    if (fs.existsSync(tempLoopPath)) {
      fs.unlinkSync(tempLoopPath);
    }
  }
}

function isHeavySfxRecipe(recipe) {
  return (
    recipe.category === 'weapon-replace' ||
    recipe.category === 'explosion-replace' ||
    recipe.id === 'mortar_ship_fire'
  );
}

function processWithFfmpeg(ffmpegPath, ffprobePath, recipe, rawPath, readyPath) {
  fs.mkdirSync(path.dirname(readyPath), { recursive: true });

  if (recipe.type === 'wav_loop') {
    processSeamlessWavLoop(ffmpegPath, ffprobePath, rawPath, readyPath, recipe.id);
    return;
  }

  const isUi = recipe.profile === 'ui';
  const sampleRate = isUi ? '22050' : '44100';
  const bitrate = isUi ? '64k' : '96k';
  const highpassHz = isHeavySfxRecipe(recipe) ? 55 : 80;
  // Przycinamy cisze wylacznie na poczatku (brak opoznien startu) i zachowujemy
  // pelny naturalny ogon wybrzmienia; na ostatnich 30 ms nakladamy miekki fade-out.
  const filterChain = [
    'silenceremove=start_periods=1:start_duration=0:start_threshold=-45dB:detection=peak',
    'areverse',
    'afade=t=in:st=0:d=0.03:curve=qsin',
    'areverse',
    `highpass=f=${highpassHz}`,
    'loudnorm=I=-14:TP=-1.0:LRA=11'
  ].join(',');

  const args = [
    '-hide_banner', '-loglevel', 'error', '-y',
    '-i', rawPath,
    '-af', filterChain,
    '-ac', '1',
    '-ar', sampleRate,
    '-codec:a', 'libmp3lame',
    '-b:a', bitrate,
    '-write_id3v1', '0',
    '-id3v2_version', '0',
    '-map_metadata', '-1',
    readyPath
  ];

  const res = spawnSync(ffmpegPath, args, { encoding: 'utf8', windowsHide: true });
  if (res.status !== 0) {
    throw new Error(`Blad ffmpeg (mp3_oneshot) dla "${recipe.id}": ${res.stderr || res.stdout}`);
  }
}

function prepareMenuMusic(ffmpegPath, ffprobePath, srcPath, startSec, endSec) {
  if (!fs.existsSync(srcPath)) {
    throw new Error(`Nie znaleziono pliku zrodlowego muzyki: ${srcPath}`);
  }
  fs.mkdirSync(READY_DIR, { recursive: true });
  const outPath = path.join(READY_DIR, 'menu_music.mp3');

  const args = ['-hide_banner', '-loglevel', 'error', '-y'];
  if (startSec > 0) {
    args.push('-ss', String(startSec));
  }
  args.push('-i', srcPath);
  if (endSec !== null) {
    args.push('-t', String(Number((endSec - startSec).toFixed(3))));
  }
  args.push(
    '-af', 'loudnorm=I=-16:TP=-1.0:LRA=11',
    '-ac', '2',
    '-ar', '44100',
    '-codec:a', 'libmp3lame',
    '-b:a', '112k',
    '-write_id3v1', '0',
    '-id3v2_version', '0',
    '-map_metadata', '-1',
    outPath
  );

  const res = spawnSync(ffmpegPath, args, { encoding: 'utf8', windowsHide: true });
  if (res.status !== 0) {
    throw new Error(`Blad ffmpeg (--prepare-music): ${res.stderr || res.stdout}`);
  }

  const dur = probeDurationSec(ffprobePath, outPath);
  const sizeKb = (fs.statSync(outPath).size / 1024).toFixed(1);
  const loopEnd = dur !== null ? Number(dur.toFixed(2)) : (endSec !== null ? Number((endSec - startSec).toFixed(2)) : 60.0);

  console.log(`\n[MUSIC] Zapisano: ${path.relative(ROOT, outPath).replace(/\\/g, '/')} (${sizeKb} KB | ${dur !== null ? dur.toFixed(2) + 's' : '--'} | stereo 44100 Hz 112k -16 LUFS)`);
  console.log('[MUSIC] Sugerowany wpis do assets/audio/manifest.json:');
  console.log(JSON.stringify({
    menu_music: {
      src: 'menu_music.mp3',
      volume: 1.0,
      loop: true,
      loopStart: 0,
      loopEnd
    }
  }, null, 2));
}

function getVariantFileName(targetFile, variantIdx) {
  const ext = path.extname(targetFile);
  const base = targetFile.slice(0, -ext.length);
  return `${base}_v${variantIdx}${ext}`;
}

function inspectFileInfo(filePath, relUrl, ffprobePath) {
  if (!filePath || !fs.existsSync(filePath)) return null;
  const stat = fs.statSync(filePath);
  return {
    name: path.basename(filePath),
    url: relUrl,
    sizeKb: Number((stat.size / 1024).toFixed(1)),
    durationSec: probeDurationSec(ffprobePath, filePath)
  };
}

function writePreviewHtml(allRecipes, ffprobePath, initialWave = 'all') {
  fs.mkdirSync(TMP_SFX_DIR, { recursive: true });
  const html = buildPreviewHtml(allRecipes, {
    audioAssetsDir: AUDIO_ASSETS_DIR,
    audioManifestPath: AUDIO_MANIFEST_PATH,
    readyDir: READY_DIR,
    ffprobePath,
    initialWave,
    inspectFileInfo,
    estimateCredits
  });
  fs.writeFileSync(PREVIEW_HTML_PATH, html, 'utf8');
  return PREVIEW_HTML_PATH;
}

// -----------------------------------------------------------------------------
// Glowna petla CLI
// -----------------------------------------------------------------------------

async function main() {
  loadLocalEnv();
  const opts = parseArgs(process.argv.slice(2));
  if (opts.help) {
    printHelp();
    return;
  }

  const ffmpegTool = resolveMediaTool('ffmpeg');
  const ffprobeTool = resolveMediaTool('ffprobe');

  if (ffmpegTool) {
    console.log(`[FFMPEG] Dostepny: ${ffmpegTool.path} (${ffmpegTool.source})`);
  } else {
    console.warn('[FFMPEG] Nie znaleziono ffmpeg. Zainstaluj przez: winget install Gyan.FFmpeg (a potem zrestartuj IDE).');
  }

  if (opts.prepareMusic) {
    if (!ffmpegTool) {
      throw new Error('Tryb --prepare-music wymaga ffmpeg. Zainstaluj: winget install Gyan.FFmpeg');
    }
    prepareMenuMusic(
      ffmpegTool.path,
      ffprobeTool ? ffprobeTool.path : null,
      opts.prepareMusic,
      opts.musicStart,
      opts.musicEnd
    );
    return;
  }

  const { recipes: allRecipes } = loadRecipes(opts.recipesPath);
  const selected = filterRecipes(allRecipes, opts.wave, opts.only);

  if (opts.quota) {
    await fetchQuota();
  }

  if (opts.previewOnly) {
    const out = writePreviewHtml(allRecipes, ffprobeTool ? ffprobeTool.path : null, opts.wave);
    console.log(`[PREVIEW] Wygenerowano strone odsluchu A/B: ${path.relative(ROOT, out).replace(/\\/g, '/')}`);
    return;
  }

  if (opts.reprocess) {
    if (!ffmpegTool) {
      throw new Error('Tryb --reprocess wymaga ffmpeg. Zainstaluj: winget install Gyan.FFmpeg');
    }
    const ffprobePath = ffprobeTool ? ffprobeTool.path : null;
    fs.mkdirSync(READY_DIR, { recursive: true });

    let reprocessedCount = 0;
    let missingRawCount = 0;

    console.log(`\n=== SFX STUDIO [REPROCESS] | Wave: ${opts.wave} | Pozycji: ${selected.length} | Koszt: 0 kredytow ===`);
    for (const recipe of selected) {
      for (let v = 1; v <= opts.variants; v++) {
        const rawPath = path.join(RAW_DIR, `${recipe.id}_v${v}.mp3`);
        const variantTargetName = opts.variants > 1 ? getVariantFileName(recipe.targetFile, v) : recipe.targetFile;
        const readyPath = path.join(READY_DIR, variantTargetName);

        if (!fs.existsSync(rawPath)) {
          missingRawCount++;
          continue;
        }
        const hpLabel = recipe.type === 'wav_loop' ? '40 Hz' : `${isHeavySfxRecipe(recipe) ? 55 : 80} Hz`;
        processWithFfmpeg(ffmpegTool.path, ffprobePath, recipe, rawPath, readyPath);
        const readyKb = (fs.statSync(readyPath).size / 1024).toFixed(1);
        const readyDur = probeDurationSec(ffprobePath, readyPath);
        const durStr = readyDur !== null ? `${readyDur.toFixed(2)}s` : '--';
        console.log(`[REPROC] ${recipe.id} v${v} (HP ${hpLabel}) -> ${variantTargetName} (${readyKb} KB, ${durStr})`);
        reprocessedCount++;

        if (opts.variants > 1 && v === 1) {
          fs.copyFileSync(readyPath, path.join(READY_DIR, recipe.targetFile));
        }
      }
    }

    const out = writePreviewHtml(allRecipes, ffprobePath, opts.wave);
    console.log(`\n[DONE] Przetworzono ponownie: ${reprocessedCount}, brak pliku raw: ${missingRawCount} (0 kredytow).`);
    console.log(`[PREVIEW] Otworz w przegladarce: ${path.relative(ROOT, out).replace(/\\/g, '/')}`);
    return;
  }

  if (opts.dryRun) {
    printCostTable(selected, opts.variants, 'DRY-RUN', opts.wave);
    const out = writePreviewHtml(allRecipes, ffprobeTool ? ffprobeTool.path : null, opts.wave);
    console.log(`[PREVIEW] Wygenerowano strone odsluchu A/B: ${path.relative(ROOT, out).replace(/\\/g, '/')}`);
    console.log('[DRY-RUN] Nie wyslano zadnych zapytan generujacych (0 wydanych kredytow).');
    console.log('[HINT] Aby wygenerowac: node scripts/sfx-studio.mjs --generate --only <id1,id2>');
    return;
  }

  if (!ffmpegTool) {
    throw new Error('Tryb --generate wymaga ffmpeg. Zainstaluj: winget install Gyan.FFmpeg');
  }
  const apiKey = requireApiKey();
  const ffprobePath = ffprobeTool ? ffprobeTool.path : null;
  printCostTable(selected, opts.variants, 'GENERATE', opts.wave);

  fs.mkdirSync(RAW_DIR, { recursive: true });
  fs.mkdirSync(READY_DIR, { recursive: true });

  let generatedCount = 0;
  let skippedCount = 0;

  for (const recipe of selected) {
    for (let v = 1; v <= opts.variants; v++) {
      const rawPath = path.join(RAW_DIR, `${recipe.id}_v${v}.mp3`);
      const variantTargetName = opts.variants > 1 ? getVariantFileName(recipe.targetFile, v) : recipe.targetFile;
      const readyPath = path.join(READY_DIR, variantTargetName);

      if (fs.existsSync(rawPath) && !opts.force) {
        console.log(`[SKIP] ${recipe.id} v${v}: istnieje surowy plik (${path.basename(rawPath)}). Uzyj --force aby nadpisac.`);
        processWithFfmpeg(ffmpegTool.path, ffprobePath, recipe, rawPath, readyPath);
        skippedCount++;
      } else {
        process.stdout.write(`[GEN]  ${recipe.id} v${v} (${recipe.durationSeconds.toFixed(1)}s, ${estimateCredits(recipe.durationSeconds, 1)} kr.) ... `);
        const bytes = await generateRawClip(recipe, apiKey, rawPath);
        processWithFfmpeg(ffmpegTool.path, ffprobePath, recipe, rawPath, readyPath);
        const readyKb = (fs.statSync(readyPath).size / 1024).toFixed(1);
        console.log(`OK (raw ${(bytes / 1024).toFixed(1)} KB -> ready ${readyKb} KB)`);
        generatedCount++;
      }

      if (opts.variants > 1 && v === 1) {
        fs.copyFileSync(readyPath, path.join(READY_DIR, recipe.targetFile));
      }
    }
  }

  const out = writePreviewHtml(allRecipes, ffprobePath, opts.wave);
  console.log(`\n[DONE] Wygenerowano: ${generatedCount}, pominieto (istnieje raw): ${skippedCount}.`);
  console.log(`[PREVIEW] Otworz w przegladarce: ${path.relative(ROOT, out).replace(/\\/g, '/')}`);
}

main().catch((err) => {
  console.error(`\n[BLAD] ${err && err.message ? err.message : err}`);
  process.exit(1);
});
