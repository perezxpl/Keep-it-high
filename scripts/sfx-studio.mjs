// =============================================================================
// SCRIPTS/SFX-STUDIO.MJS - LOKALNY PIPELINE SFX (ELEVENLABS + FFMPEG + A/B)
// Narzedzie deweloperskie do przygotowania statycznych plikow audio MAD OPS.
// Sama gra w przegladarce NIE laczy sie z zadnym zewnetrznym API.
// =============================================================================

import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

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
    '  --dry-run            (domyslne) Lista receptur, szacowany koszt kredytow, brak requestow generujacych',
    '  --generate           Wygeneruj dzwieki przez ElevenLabs API i wykonaj post-processing ffmpeg',
    '  --quota              Sprawdz stan kredytow konta ElevenLabs (GET /v1/user/subscription)',
    '  --only id1,id2       Przetworz wylacznie wybrane pozycje z pliku receptur',
    '  --variants <n>       Liczba wariantow na pozycje (domyslnie: 1)',
    '  --force              Nadpisz istniejace surowe pliki w tmp_sfx/raw/',
    '  --preview-only       Wygeneruj wylacznie strone odsluchu A/B (tmp_sfx/preview.html)',
    '  --recipes <sciezka>  Alternatywny plik receptur JSON (domyslnie: scripts/sfx-recipes.json)',
    '  --help, -h           Pokaz pomoc'
  ].join('\n'));
}

function parseArgs(argv) {
  const opts = {
    generate: false,
    dryRun: false,
    quota: false,
    previewOnly: false,
    force: false,
    variants: 1,
    only: null,
    recipesPath: DEFAULT_RECIPES_PATH,
    help: false
  };

  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === '--help' || arg === '-h') {
      opts.help = true;
    } else if (arg === '--generate') {
      opts.generate = true;
    } else if (arg === '--dry-run') {
      opts.dryRun = true;
    } else if (arg === '--quota') {
      opts.quota = true;
    } else if (arg === '--preview-only') {
      opts.previewOnly = true;
    } else if (arg === '--force') {
      opts.force = true;
    } else if (arg === '--variants') {
      const raw = argv[++i];
      const n = Number.parseInt(raw, 10);
      if (!Number.isFinite(n) || n < 1 || n > 10) {
        throw new Error(`Nieprawidlowa wartosc --variants: "${raw}". Dozwolone: 1..10.`);
      }
      opts.variants = n;
    } else if (arg.startsWith('--variants=')) {
      const raw = arg.slice('--variants='.length);
      const n = Number.parseInt(raw, 10);
      if (!Number.isFinite(n) || n < 1 || n > 10) {
        throw new Error(`Nieprawidlowa wartosc --variants: "${raw}". Dozwolone: 1..10.`);
      }
      opts.variants = n;
    } else if (arg === '--only') {
      const raw = argv[++i] || '';
      const ids = raw.split(',').map((s) => s.trim()).filter(Boolean);
      opts.only = opts.only ? [...new Set([...opts.only, ...ids])] : ids;
    } else if (arg.startsWith('--only=')) {
      const raw = arg.slice('--only='.length);
      const ids = raw.split(',').map((s) => s.trim()).filter(Boolean);
      opts.only = opts.only ? [...new Set([...opts.only, ...ids])] : ids;
    } else if (arg === '--recipes') {
      const raw = argv[++i];
      if (!raw) throw new Error('Brak sciezki po --recipes.');
      opts.recipesPath = path.resolve(ROOT, raw);
    } else if (arg.startsWith('--recipes=')) {
      const raw = arg.slice('--recipes='.length);
      if (!raw) throw new Error('Brak sciezki w --recipes=.');
      opts.recipesPath = path.resolve(ROOT, raw);
    } else {
      throw new Error(`Nieznana flaga: ${arg}. Uzyj --help aby zobaczyc dostepne opcje.`);
    }
  }

  if (opts.previewOnly) {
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

  return {
    id,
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
    meta: { version: parsed.version || 1, wave: parsed.wave || 'custom', description: parsed.description || '' },
    recipes
  };
}

function filterRecipes(recipes, onlyIds) {
  if (!onlyIds || onlyIds.length === 0) return recipes;
  const knownIds = new Set(recipes.map((r) => r.id));
  const missing = onlyIds.filter((id) => !knownIds.has(id));
  if (missing.length > 0) {
    throw new Error(`Nieznane ID w --only: ${missing.join(', ')}.`);
  }
  const wanted = new Set(onlyIds);
  return recipes.filter((r) => wanted.has(r.id));
}

function estimateCredits(durationSeconds, variants) {
  return Math.ceil(durationSeconds * CREDITS_PER_SECOND * variants);
}

function printCostTable(recipes, variants, modeLabel) {
  const rows = recipes.map((r) => ({
    id: r.id,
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
  const wCat = Math.max(9, ...rows.map((r) => r.cat.length));
  const wTarget = Math.max(6, ...rows.map((r) => r.target.length));
  const wMode = Math.max(6, ...rows.map((r) => r.mode.length));

  const pad = (s, w) => String(s).padEnd(w, ' ');
  const padL = (s, w) => String(s).padStart(w, ' ');

  console.log(`\n=== SFX STUDIO [${modeLabel}] | Pozycji: ${recipes.length} | Warianty: ${variants} ===`);
  const header = `${pad('ID', wId)}  ${pad('KATEGORIA', wCat)}  ${pad('TARGET', wTarget)}  ${pad('PROFIL', wMode)}  ${padL('CZAS', 5)}  ${padL('INF', 4)}  ${padL('KREDYTY', 7)}`;
  const sep = '-'.repeat(header.length);
  console.log(header);
  console.log(sep);
  for (const row of rows) {
    console.log(
      `${pad(row.id, wId)}  ${pad(row.cat, wCat)}  ${pad(row.target, wTarget)}  ${pad(row.mode, wMode)}  ${padL(row.dur, 5)}  ${padL(row.inf, 4)}  ${padL(row.cost, 7)}`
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
  // Twarda ochrona kosztow: duration_seconds nigdy nie moze byc null/undefined/poza zakresem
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

function processWithFfmpeg(ffmpegPath, recipe, rawPath, readyPath) {
  fs.mkdirSync(path.dirname(readyPath), { recursive: true });

  if (recipe.type === 'wav_loop') {
    const peakDb = detectMaxVolumeDb(ffmpegPath, rawPath);
    const gainDb = peakDb === null ? 0 : (WAV_TARGET_PEAK_DBFS - peakDb);
    const clampedGain = Math.max(-24, Math.min(24, gainDb));
    const filter = `highpass=f=40,volume=${clampedGain.toFixed(2)}dB`;
    const args = [
      '-hide_banner', '-loglevel', 'error', '-y',
      '-i', rawPath,
      '-af', filter,
      '-ac', '1',
      '-ar', '22050',
      '-c:a', 'pcm_s16le',
      '-map_metadata', '-1',
      readyPath
    ];
    const res = spawnSync(ffmpegPath, args, { encoding: 'utf8', windowsHide: true });
    if (res.status !== 0) {
      throw new Error(`Blad ffmpeg (wav_loop) dla "${recipe.id}": ${res.stderr || res.stdout}`);
    }
    return;
  }

  const isUi = recipe.profile === 'ui';
  const sampleRate = isUi ? '22050' : '44100';
  const bitrate = isUi ? '64k' : '96k';
  const trimBothEnds = [
    'silenceremove=start_periods=1:start_duration=0:start_threshold=-45dB:detection=peak',
    'areverse',
    'silenceremove=start_periods=1:start_duration=0:start_threshold=-45dB:detection=peak',
    'areverse',
    'highpass=f=80',
    'loudnorm=I=-14:TP=-1.0:LRA=11'
  ].join(',');

  const args = [
    '-hide_banner', '-loglevel', 'error', '-y',
    '-i', rawPath,
    '-af', trimBothEnds,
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

function getVariantFileName(targetFile, variantIdx) {
  const ext = path.extname(targetFile);
  const base = targetFile.slice(0, -ext.length);
  return `${base}_v${variantIdx}${ext}`;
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

// -----------------------------------------------------------------------------
// Generowanie strony odsluchu A/B (tmp_sfx/preview.html)
// -----------------------------------------------------------------------------

function readAudioManifestFiles() {
  if (!fs.existsSync(AUDIO_MANIFEST_PATH)) return {};
  try {
    const parsed = JSON.parse(fs.readFileSync(AUDIO_MANIFEST_PATH, 'utf8'));
    return parsed.files || {};
  } catch {
    return {};
  }
}

function resolveCurrentAsset(recipe, manifestFiles, ffprobePath) {
  const candidates = [];
  if (recipe.existingFile) candidates.push(recipe.existingFile);

  const entry = manifestFiles[recipe.manifestKey];
  let isExplicitNull = false;
  if (entry === null) {
    isExplicitNull = true;
  } else if (typeof entry === 'string') {
    candidates.push(entry);
  } else if (Array.isArray(entry) && entry.length > 0) {
    candidates.push(String(entry[0]));
  } else if (entry && typeof entry === 'object') {
    if (Array.isArray(entry.src) && entry.src.length > 0) candidates.push(String(entry.src[0]));
    else if (typeof entry.src === 'string') candidates.push(entry.src);
  }

  candidates.push(recipe.targetFile);

  for (const rel of candidates) {
    const clean = rel.split('?')[0];
    const abs = path.join(AUDIO_ASSETS_DIR, clean);
    if (fs.existsSync(abs)) {
      return {
        ...inspectFileInfo(abs, `../assets/audio/${clean}`, ffprobePath),
        fromManifestKey: entry !== undefined && entry !== null ? recipe.manifestKey : null,
        isSharedPlaceholder: clean !== recipe.targetFile
      };
    }
  }

  return { missing: true, isExplicitNull, name: isExplicitNull ? 'null w manifest.json' : 'brak pliku' };
}

function resolveReadyVariants(recipe, ffprobePath) {
  const results = [];
  const primaryPath = path.join(READY_DIR, recipe.targetFile);
  if (fs.existsSync(primaryPath)) {
    results.push({
      label: 'READY',
      ...inspectFileInfo(primaryPath, `./ready/${recipe.targetFile}`, ffprobePath)
    });
  }

  if (fs.existsSync(READY_DIR)) {
    const ext = path.extname(recipe.targetFile);
    const base = recipe.targetFile.slice(0, -ext.length);
    const escapedBase = base.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const escapedExt = ext.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const re = new RegExp(`^${escapedBase}_v(\\d+)${escapedExt}$`);
    const extra = fs.readdirSync(READY_DIR)
      .map((name) => ({ name, match: re.exec(name) }))
      .filter((x) => x.match)
      .sort((a, b) => Number(a.match[1]) - Number(b.match[1]));
    for (const item of extra) {
      results.push({
        label: `v${item.match[1]}`,
        ...inspectFileInfo(path.join(READY_DIR, item.name), `./ready/${item.name}`, ffprobePath)
      });
    }
  }
  return results;
}

function escapeHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function buildPreviewHtml(recipes, meta, ffprobePath) {
  const manifestFiles = readAudioManifestFiles();
  const items = recipes.map((r) => ({
    id: r.id,
    category: r.category,
    targetFile: r.targetFile,
    type: r.type,
    profile: r.profile,
    durationSeconds: r.durationSeconds,
    promptInfluence: r.promptInfluence,
    credits1x: estimateCredits(r.durationSeconds, 1),
    prompt: r.prompt,
    current: resolveCurrentAsset(r, manifestFiles, ffprobePath),
    readyList: resolveReadyVariants(r, ffprobePath)
  }));

  const totalCredits = items.reduce((s, x) => s + x.credits1x, 0);
  const safeJson = JSON.stringify(items).replace(/</g, '\\u003c');
  const generatedAt = new Date().toISOString().replace('T', ' ').slice(0, 19);

  return `<!DOCTYPE html>
<html lang="pl">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>MAD OPS SFX Studio - Odsluch A/B (${escapeHtml(meta.wave)})</title>
<style>
  :root {
    --bg: #0c1015;
    --panel: #131a22;
    --panel-alt: #18212b;
    --line: #273444;
    --text: #dce6f2;
    --muted: #7f92a8;
    --accent: #f59e0b;
    --ok: #22c55e;
    --bad: #ef4444;
    --mono: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
  }
  * { box-sizing: border-box; }
  body {
    margin: 0;
    padding: 20px 20px 128px;
    background: var(--bg);
    color: var(--text);
    font-family: system-ui, -apple-system, Segoe UI, sans-serif;
    font-size: 13px;
  }
  header {
    display: flex;
    flex-wrap: wrap;
    justify-content: space-between;
    align-items: flex-end;
    gap: 12px;
    padding-bottom: 14px;
    border-bottom: 1px solid var(--line);
    margin-bottom: 16px;
  }
  h1 { margin: 0; font-size: 18px; letter-spacing: 0.08em; text-transform: uppercase; }
  .sub { color: var(--muted); font-family: var(--mono); font-size: 11px; margin-top: 4px; }
  .filters { display: flex; flex-wrap: wrap; gap: 6px; }
  .pill {
    background: var(--panel);
    color: var(--text);
    border: 1px solid var(--line);
    padding: 5px 10px;
    font-size: 11px;
    font-family: var(--mono);
    text-transform: uppercase;
    cursor: pointer;
  }
  .pill.active { border-color: var(--accent); color: var(--accent); background: #1e241c; }
  .grid { display: flex; flex-direction: column; gap: 10px; }
  .card {
    background: var(--panel);
    border: 1px solid var(--line);
    padding: 12px;
    display: grid;
    grid-template-columns: minmax(220px, 1.15fr) minmax(240px, 1fr) minmax(240px, 1fr) 150px;
    gap: 12px;
    align-items: start;
  }
  .card.approved { border-left: 3px solid var(--ok); }
  .card.rejected { border-left: 3px solid var(--bad); }
  .id { font-family: var(--mono); font-size: 13px; font-weight: 700; color: #fff; }
  .meta { font-family: var(--mono); font-size: 11px; color: var(--muted); margin-top: 4px; }
  .prompt { margin-top: 6px; font-size: 11px; color: #a8b9cc; line-height: 1.35; }
  .slot {
    background: var(--panel-alt);
    border: 1px solid var(--line);
    padding: 8px;
  }
  .slot-title {
    font-family: var(--mono);
    font-size: 10px;
    letter-spacing: 0.08em;
    color: var(--muted);
    margin-bottom: 6px;
    text-transform: uppercase;
  }
  .file-info { font-family: var(--mono); font-size: 11px; margin-bottom: 5px; color: var(--text); }
  .tag-warn { color: var(--accent); }
  .empty { font-family: var(--mono); font-size: 11px; color: var(--muted); padding: 8px 0; }
  audio { width: 100%; height: 32px; display: block; margin-top: 4px; }
  .actions { display: flex; flex-direction: column; gap: 6px; }
  .btn {
    border: 1px solid var(--line);
    background: var(--panel-alt);
    color: var(--text);
    padding: 6px 8px;
    font-family: var(--mono);
    font-size: 11px;
    text-transform: uppercase;
    cursor: pointer;
    text-align: center;
  }
  .btn.ok.active { background: #143322; border-color: var(--ok); color: var(--ok); }
  .btn.bad.active { background: #3b171b; border-color: var(--bad); color: var(--bad); }
  .cmd-bar {
    position: fixed;
    left: 0;
    right: 0;
    bottom: 0;
    background: #0a0e13;
    border-top: 1px solid var(--line);
    padding: 10px 20px;
    display: flex;
    flex-wrap: wrap;
    gap: 10px;
    align-items: center;
  }
  .stats { font-family: var(--mono); font-size: 11px; color: var(--muted); min-width: 240px; }
  .cmd-box {
    flex: 1;
    min-width: 260px;
    background: #131a22;
    border: 1px solid var(--line);
    color: var(--accent);
    padding: 7px 10px;
    font-family: var(--mono);
    font-size: 11px;
  }
  .copy-btn {
    background: var(--accent);
    color: #111;
    border: none;
    padding: 8px 14px;
    font-family: var(--mono);
    font-size: 11px;
    font-weight: 700;
    text-transform: uppercase;
    cursor: pointer;
  }
  @media (max-width: 980px) {
    .card { grid-template-columns: 1fr; }
  }
</style>
</head>
<body>
<header>
  <div>
    <h1>MAD OPS SFX Studio // A/B Preview</h1>
    <div class="sub">Fala: ${escapeHtml(meta.wave)} | Pozycji: ${items.length} | Koszt 1x: ${totalCredits} kredytow | Zbudowano: ${escapeHtml(generatedAt)} UTC</div>
  </div>
  <div class="filters" id="filters">
    <button class="pill active" data-filter="all">Wszystkie</button>
    <button class="pill" data-filter="ready">Gotowe</button>
    <button class="pill" data-filter="rejected">Odrzucone</button>
    <button class="pill" data-filter="missing">Brak nowego</button>
  </div>
</header>
<main class="grid" id="list"></main>
<div class="cmd-bar">
  <div class="stats" id="stats"></div>
  <input class="cmd-box" id="cmd" readonly value="">
  <button class="copy-btn" id="copyBtn">Kopiuj komende</button>
</div>
<script>
const ITEMS = ${safeJson};
const STORAGE_KEY = 'madops_sfx_review_${escapeHtml(meta.wave)}';
let filter = 'all';
let state = {};
try { state = JSON.parse(localStorage.getItem(STORAGE_KEY) || '{}') || {}; } catch { state = {}; }

function saveState() {
  try { localStorage.setItem(STORAGE_KEY, JSON.stringify(state)); } catch {}
}

function fmtDur(sec) {
  return (typeof sec === 'number' && isFinite(sec)) ? sec.toFixed(2) + 's' : '--';
}

function esc(s) {
  return String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;' }[c]));
}

function updateSummary() {
  const rejected = ITEMS.filter((x) => state[x.id] === 'rejected');
  const approved = ITEMS.filter((x) => state[x.id] === 'approved');
  const ready = ITEMS.filter((x) => x.readyList.length > 0);
  const regenCredits = rejected.reduce((s, x) => s + x.credits1x, 0);
  document.getElementById('stats').textContent =
    'OK: ' + approved.length + ' | ODRZ: ' + rejected.length + ' | READY: ' + ready.length + '/' + ITEMS.length + ' | RE-GEN: ' + regenCredits + ' kr.';
  const cmdEl = document.getElementById('cmd');
  if (rejected.length > 0) {
    cmdEl.value = 'node scripts/sfx-studio.mjs --generate --force --only ' + rejected.map((x) => x.id).join(',');
  } else {
    cmdEl.value = 'node scripts/sfx-studio.mjs --generate --only <id1,id2>';
  }
}

function renderSlotCurrent(item) {
  const cur = item.current;
  if (!cur || cur.missing) {
    return '<div class="empty">BRAK (' + esc(cur ? cur.name : 'cichy hook') + ')</div>';
  }
  const warn = cur.isSharedPlaceholder ? ' <span class="tag-warn">[placeholder]</span>' : '';
  return '<div class="file-info">' + esc(cur.name) + warn + ' | ' + cur.sizeKb + ' KB | <span class="dur">' + fmtDur(cur.durationSec) + '</span></div>' +
    '<audio controls preload="none" src="' + esc(cur.url) + '"></audio>';
}

function renderSlotReady(item) {
  if (!item.readyList.length) {
    return '<div class="empty">NIE WYGENEROWANO</div>';
  }
  return item.readyList.map((r) =>
    '<div class="file-info">[' + esc(r.label) + '] ' + esc(r.name) + ' | ' + r.sizeKb + ' KB | <span class="dur">' + fmtDur(r.durationSec) + '</span></div>' +
    '<audio controls preload="none" src="' + esc(r.url) + '"></audio>'
  ).join('');
}

function render() {
  const list = document.getElementById('list');
  const visible = ITEMS.filter((item) => {
    const st = state[item.id] || 'pending';
    if (filter === 'ready') return item.readyList.length > 0;
    if (filter === 'rejected') return st === 'rejected';
    if (filter === 'missing') return item.readyList.length === 0;
    return true;
  });

  if (!visible.length) {
    list.innerHTML = '<div class="empty">Brak pozycji pasujacych do filtra.</div>';
    updateSummary();
    return;
  }

  list.innerHTML = visible.map((item) => {
    const st = state[item.id] || 'pending';
    const cls = st === 'approved' ? ' approved' : (st === 'rejected' ? ' rejected' : '');
    return '<section class="card' + cls + '" data-id="' + esc(item.id) + '">' +
      '<div>' +
        '<div class="id">' + esc(item.id) + '</div>' +
        '<div class="meta">' + esc(item.category) + ' | ' + esc(item.type === 'wav_loop' ? 'wav_loop' : 'mp3:' + item.profile) + ' | ' + item.durationSeconds.toFixed(1) + 's | ' + item.credits1x + ' kr.</div>' +
        '<div class="prompt">' + esc(item.prompt) + '</div>' +
      '</div>' +
      '<div class="slot"><div class="slot-title">OBECNY (assets/audio/)</div>' + renderSlotCurrent(item) + '</div>' +
      '<div class="slot"><div class="slot-title">NOWY (tmp_sfx/ready/)</div>' + renderSlotReady(item) + '</div>' +
      '<div class="actions">' +
        '<button class="btn ok' + (st === 'approved' ? ' active' : '') + '" data-act="approved">Zatwierdz</button>' +
        '<button class="btn bad' + (st === 'rejected' ? ' active' : '') + '" data-act="rejected">Odrzuc</button>' +
        '<button class="btn" data-act="pending">Reset</button>' +
      '</div>' +
    '</section>';
  }).join('');

  list.querySelectorAll('audio').forEach((el) => {
    el.addEventListener('loadedmetadata', () => {
      const prev = el.previousElementSibling;
      const span = prev ? prev.querySelector('.dur') : null;
      if (span && isFinite(el.duration)) span.textContent = el.duration.toFixed(2) + 's';
    });
  });

  updateSummary();
}

document.getElementById('list').addEventListener('click', (ev) => {
  const btn = ev.target.closest('button[data-act]');
  if (!btn) return;
  const card = btn.closest('.card');
  if (!card) return;
  const id = card.getAttribute('data-id');
  const act = btn.getAttribute('data-act');
  if (act === 'pending') delete state[id];
  else state[id] = act;
  saveState();
  render();
});

document.getElementById('filters').addEventListener('click', (ev) => {
  const pill = ev.target.closest('button[data-filter]');
  if (!pill) return;
  filter = pill.getAttribute('data-filter');
  document.querySelectorAll('#filters .pill').forEach((p) => p.classList.toggle('active', p === pill));
  render();
});

document.getElementById('copyBtn').addEventListener('click', () => {
  const cmdEl = document.getElementById('cmd');
  const copyBtn = document.getElementById('copyBtn');
  const done = () => {
    copyBtn.textContent = 'Skopiowano';
    setTimeout(() => { copyBtn.textContent = 'Kopiuj komende'; }, 1200);
  };
  if (navigator.clipboard && navigator.clipboard.writeText) {
    navigator.clipboard.writeText(cmdEl.value).then(done).catch(() => {
      cmdEl.select();
      document.execCommand('copy');
      done();
    });
  } else {
    cmdEl.select();
    document.execCommand('copy');
    done();
  }
});

render();
</script>
</body>
</html>
`;
}

function writePreviewHtml(allRecipes, meta, ffprobePath) {
  fs.mkdirSync(TMP_SFX_DIR, { recursive: true });
  const html = buildPreviewHtml(allRecipes, meta, ffprobePath);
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

  const { meta, recipes: allRecipes } = loadRecipes(opts.recipesPath);
  const selected = filterRecipes(allRecipes, opts.only);

  const ffmpegTool = resolveMediaTool('ffmpeg');
  const ffprobeTool = resolveMediaTool('ffprobe');

  if (ffmpegTool) {
    console.log(`[FFMPEG] Dostepny: ${ffmpegTool.path} (${ffmpegTool.source})`);
  } else {
    console.warn('[FFMPEG] Nie znaleziono ffmpeg. Zainstaluj przez: winget install Gyan.FFmpeg (a potem zrestartuj IDE).');
  }

  if (opts.quota) {
    await fetchQuota();
  }

  if (opts.previewOnly) {
    const out = writePreviewHtml(allRecipes, meta, ffprobeTool ? ffprobeTool.path : null);
    console.log(`[PREVIEW] Wygenerowano strone odsluchu A/B: ${path.relative(ROOT, out).replace(/\\/g, '/')}`);
    return;
  }

  if (opts.dryRun) {
    printCostTable(selected, opts.variants, 'DRY-RUN');
    const out = writePreviewHtml(allRecipes, meta, ffprobeTool ? ffprobeTool.path : null);
    console.log(`[PREVIEW] Wygenerowano strone odsluchu A/B: ${path.relative(ROOT, out).replace(/\\/g, '/')}`);
    console.log('[DRY-RUN] Nie wyslano zadnych zapytan generujacych (0 wydanych kredytow).');
    console.log('[HINT] Aby wygenerowac: node scripts/sfx-studio.mjs --generate --only <id1,id2>');
    return;
  }

  // Tryb --generate
  if (!ffmpegTool) {
    throw new Error('Tryb --generate wymaga ffmpeg. Zainstaluj: winget install Gyan.FFmpeg');
  }
  const apiKey = requireApiKey();
  printCostTable(selected, opts.variants, 'GENERATE');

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
        processWithFfmpeg(ffmpegTool.path, recipe, rawPath, readyPath);
        skippedCount++;
      } else {
        process.stdout.write(`[GEN]  ${recipe.id} v${v} (${recipe.durationSeconds.toFixed(1)}s, ${estimateCredits(recipe.durationSeconds, 1)} kr.) ... `);
        const bytes = await generateRawClip(recipe, apiKey, rawPath);
        processWithFfmpeg(ffmpegTool.path, recipe, rawPath, readyPath);
        const readyKb = (fs.statSync(readyPath).size / 1024).toFixed(1);
        console.log(`OK (raw ${(bytes / 1024).toFixed(1)} KB -> ready ${readyKb} KB)`);
        generatedCount++;
      }

      if (opts.variants > 1 && v === 1) {
        fs.copyFileSync(readyPath, path.join(READY_DIR, recipe.targetFile));
      }
    }
  }

  const out = writePreviewHtml(allRecipes, meta, ffprobeTool ? ffprobeTool.path : null);
  console.log(`\n[DONE] Wygenerowano: ${generatedCount}, pominieto (istnieje raw): ${skippedCount}.`);
  console.log(`[PREVIEW] Otworz w przegladarce: ${path.relative(ROOT, out).replace(/\\/g, '/')}`);
}

main().catch((err) => {
  console.error(`\n[BLAD] ${err && err.message ? err.message : err}`);
  process.exit(1);
});
