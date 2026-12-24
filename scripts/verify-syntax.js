// =============================================================================
// SCRIPTS/VERIFY-SYNTAX.JS - AUTOMATYCZNA KOMPLEKSOWA WERYFIKACJA KODU
// 1. Składnia ECMAScript (SourceTextModule - brak zduplikowanych deklaracji)
// 2. Poprawność importów i eksportów (Module Linking - brak nieistniejących symboli)
// 2.2. Bramka anty-cyklowa ES Modules (0 cykli w AI js/bot*.js + ratchet legacy)
// 2.5. Wykonanie startowe gry w V8 (Runtime Evaluation)
// 3. Brak emotikonów w git diff (ZERO EMOJIS)
// 4. Twardy limit rozmiaru plików .js/.css/.html (MAX_LINES = 1500 + LEGACY_CAPS)
// =============================================================================

import vm from 'node:vm';
import fs from 'node:fs';
import path from 'node:path';
import { execSync, spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { buildImportGraphFromDisk, evaluateImportCycleGate } from './lib/import-cycle-check.mjs';
import { LEGACY_IMPORT_CYCLES, LEGACY_SMALL_CYCLES } from './lib/legacy-import-cycles.mjs';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

if (typeof vm.SourceTextModule !== 'function') {
  const reexec = spawnSync(
    process.execPath,
    ['--experimental-vm-modules', __filename, ...process.argv.slice(2)],
    { stdio: 'inherit' }
  );
  process.exit(reexec.status ?? 1);
}

const rootDir = path.resolve(__dirname, '..');
const jsDir = path.join(rootDir, 'js');

let hasErrors = false;
const modulesMap = new Map();
const allJsFilePaths = [];

function scanJsFiles(dir) {
  const entries = fs.readdirSync(dir, { withFileTypes: true });
  for (const entry of entries) {
    const fullPath = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      scanJsFiles(fullPath);
    } else if (entry.isFile() && entry.name.endsWith('.js')) {
      allJsFilePaths.push(fullPath);
    }
  }
}

scanJsFiles(jsDir);

// -----------------------------------------------------------------------------
// 1. Składnia modułów ES oraz integralność ciągów tekstowych
// -----------------------------------------------------------------------------
console.log('--- 1. Weryfikacja skladni modulow ES (SourceTextModule) ---');
for (const filePath of allJsFilePaths) {
  const rel = path.relative(rootDir, filePath).replace(/\\/g, '/');
  const code = fs.readFileSync(filePath, 'utf8');

  if (/[^a-zA-Z0-9_$]gba\(|^\s*gba\(/.test(code)) {
    console.error(`[STRING SYNTAX ERROR] ${rel}: Wykryto uszkodzone wywolanie gba(...) zamiast rgba(...)`);
    hasErrors = true;
  }

  try {
    const mod = new vm.SourceTextModule(code, {
      identifier: filePath
    });
    modulesMap.set(filePath, mod);
  } catch (err) {
    console.error(`[SYNTAX ERROR] ${rel}: ${err.message}`);
    hasErrors = true;
  }
}
console.log(`Przeskanowano plikow JS: ${allJsFilePaths.length} (OK).`);

// -----------------------------------------------------------------------------
// 2. Weryfikacja powiązań importów i eksportów (Module Linking)
// -----------------------------------------------------------------------------
console.log('\n--- 2. Weryfikacja poprawnosci importow i eksportow (Module Linking) ---');
function linker(specifier, referencingModule) {
  let targetPath;
  if (specifier.startsWith('./') || specifier.startsWith('../')) {
    targetPath = path.resolve(path.dirname(referencingModule.identifier), specifier);
  } else {
    targetPath = path.resolve(rootDir, specifier);
  }

  // Obsługa ewentualnego braku rozszerzenia .js
  if (!targetPath.endsWith('.js') && fs.existsSync(targetPath + '.js')) {
    targetPath += '.js';
  }

  if (!fs.existsSync(targetPath)) {
    throw new Error(`Plik importowany nie istnieje: ${specifier}`);
  }

  if (!modulesMap.has(targetPath)) {
    const code = fs.readFileSync(targetPath, 'utf8');
    const mod = new vm.SourceTextModule(code, { identifier: targetPath });
    modulesMap.set(targetPath, mod);
  }

  return modulesMap.get(targetPath);
}

let linkedCount = 0;
for (const [filePath, mod] of modulesMap.entries()) {
  const rel = path.relative(rootDir, filePath).replace(/\\/g, '/');
  try {
    mod.link(linker);
    linkedCount++;
  } catch (err) {
    console.error(`[LINK ERROR] ${rel}: ${err.message}`);
    hasErrors = true;
  }
}
console.log(`Powiazano i zweryfikowano importy w ${linkedCount} modulach.`);

// -----------------------------------------------------------------------------
// 2.2. Bramka anty-cyklowa ES Modules (Import Cycle Gate)
// - Wymusza 0 wewnetrznych cykli w modulach AI (js/bot*.js)
// - Pilnuje mechanizmu zapadkowego (ratchet) dla historycznych cykli legacy
// -----------------------------------------------------------------------------
console.log('\n--- 2.2. Weryfikacja cykli importow ES Modules (Import Cycle Gate) ---');
try {
  const importGraph = buildImportGraphFromDisk(rootDir, {
    scanDirs: ['js', 'server'],
    importMapHtmlPath: 'index.html'
  });
  const cycleGate = evaluateImportCycleGate(importGraph, {
    forbiddenPattern: (f) => /^js\/bot[^/]*\.js$/.test(f),
    enforceStrictSubgraph: true,
    legacyCyclicEdges: LEGACY_IMPORT_CYCLES,
    legacyCycles: LEGACY_SMALL_CYCLES
  });

  if (!cycleGate.ok) {
    for (const cyc of cycleGate.forbiddenSubgraphCycles) {
      console.error(`[IMPORT CYCLE ERROR] Wykryto zabroniony cykl wewnatrz modulow AI (js/bot*.js): ${cyc}`);
    }
    for (const cyc of cycleGate.forbiddenCycles) {
      console.error(`[IMPORT CYCLE ERROR] Wykryto zabroniony cykl dotykajacy modulow AI (js/bot*.js): ${cyc}`);
    }
    for (const cyc of cycleGate.newCycles) {
      console.error(`[IMPORT CYCLE ERROR] Wykryto nowy cykl importow: ${cyc}`);
    }
    if (cycleGate.newCyclicEdges.length > 0) {
      console.error(`[IMPORT CYCLE ERROR] Nowe krawedzie cykliczne (${cycleGate.newCyclicEdges.length}):`);
      const shown = cycleGate.newCyclicEdges.slice(0, 25);
      for (const edge of shown) {
        console.error(`  ${edge}`);
      }
      if (cycleGate.newCyclicEdges.length > shown.length) {
        console.error(`  ... oraz ${cycleGate.newCyclicEdges.length - shown.length} kolejnych.`);
      }
    }
    hasErrors = true;
  } else {
    const sccSummary = cycleGate.sccs.map((c) => `${c.length}w`).join(', ') || 'brak';
    console.log(
      `Przeskanowano graf ${importGraph.size} modulow (js/ + server/). ` +
      `AI js/bot*.js: 0 cykli wewnetrznych. ` +
      `SCC legacy: [${sccSummary}], zamrozonych krawedzi ratchet: ${cycleGate.knownLegacyEdgeCount} (OK).`
    );
  }

  if (cycleGate.staleLegacyEntries.length > 0) {
    const shownStale = cycleGate.staleLegacyEntries.slice(0, 25);
    for (const entry of shownStale) {
      console.log(`[INFO] Stale LEGACY_IMPORT_CYCLES entry resolved - remove from allowlist: ${entry}`);
    }
    if (cycleGate.staleLegacyEntries.length > shownStale.length) {
      console.log(
        `[INFO] ... oraz ${cycleGate.staleLegacyEntries.length - shownStale.length} kolejnych wpisow LEGACY_IMPORT_CYCLES do usuniecia.`
      );
    }
  }
} catch (cycleErr) {
  console.error(`[IMPORT CYCLE ERROR] Nie udalo sie zbudowac grafu importow: ${cycleErr.message}`);
  hasErrors = true;
}

// -----------------------------------------------------------------------------
// 2.5. Weryfikacja wykonania modulow w srodowisku V8 (Runtime Module Evaluation)
// Wykrywa bledy Temporal Dead Zone (TDZ), cykliczne referencje przed inicjalizacja
// oraz wykonuje testowe wywołania krytycznych rendererów postaci i broni
// -----------------------------------------------------------------------------
console.log('\n--- 2.5. Weryfikacja wykonania startowego gry (Runtime Evaluation) ---');
try {
  const mockGradient = { addColorStop: () => {} };
  const mockContext = {
    fillRect: () => {}, clearRect: () => {}, save: () => {}, restore: () => {},
    beginPath: () => {}, closePath: () => {}, stroke: () => {}, fill: () => {},
    arc: () => {}, moveTo: () => {}, lineTo: () => {}, resetTransform: () => {},
    scale: () => {}, translate: () => {}, rotate: () => {}, drawImage: () => {},
    createLinearGradient: () => mockGradient, createRadialGradient: () => mockGradient,
    ellipse: () => {}, rect: () => {}, roundRect: () => {}, quadraticCurveTo: () => {},
    strokeRect: () => {}, measureText: () => ({ width: 10 }), setLineDash: () => {},
    fillText: () => {}, strokeText: () => {}, clip: () => {}, bezierCurveTo: () => {},
    createPattern: () => ({})
  };
  const mockElement = {
    style: {}, classList: { add: () => {}, remove: () => {}, toggle: () => {}, contains: () => false },
    addEventListener: () => {}, setAttribute: () => {}, getAttribute: () => null,
    dataset: {}, offsetWidth: 100, offsetHeight: 50, offsetLeft: 0, offsetTop: 0,
    appendChild: () => {}, querySelectorAll: () => [], querySelector: () => null,
    getContext: () => mockContext, width: 1280, height: 720, clientWidth: 1280, clientHeight: 720,
    getBoundingClientRect: () => ({ left: 0, top: 0, width: 1280, height: 720 })
  };

  globalThis.window = { innerWidth: 1280, innerHeight: 720, addEventListener: () => {}, requestAnimationFrame: () => {} };
  globalThis.requestAnimationFrame = () => {};
  globalThis.document = {
    querySelector: () => mockElement, querySelectorAll: () => [], getElementById: () => mockElement,
    createElement: () => mockElement, appendChild: () => {}, body: mockElement, addEventListener: () => {}
  };
  Object.defineProperty(globalThis, 'navigator', { value: { maxTouchPoints: 0 }, configurable: true });
  globalThis.location = { search: '', hash: '' };
  globalThis.performance = { now: () => Date.now() };
  globalThis.Image = class {
    constructor() {
      this.complete = true;
      this.naturalWidth = 100;
      this.naturalHeight = 100;
    }
  };
  globalThis.Audio = class {};
  globalThis.localStorage = { getItem: () => null, setItem: () => {}, removeItem: () => {} };

  const evalModules = new Map();
  function evalLinker(specifier, referencingModule) {
    let p = specifier.startsWith('.')
      ? path.resolve(path.dirname(referencingModule.identifier), specifier)
      : path.resolve(rootDir, 'js', specifier);
    if (!p.endsWith('.js') && fs.existsSync(p + '.js')) p += '.js';
    const norm = p.toLowerCase();
    if (!evalModules.has(norm)) {
      const code = fs.readFileSync(p, 'utf8');
      evalModules.set(norm, new vm.SourceTextModule(code, { identifier: p }));
    }
    return evalModules.get(norm);
  }

  const mainPath = path.resolve(jsDir, 'main.js');
  const mainCode = fs.readFileSync(mainPath, 'utf8');
  const mainMod = new vm.SourceTextModule(mainCode, { identifier: mainPath });
  evalModules.set(mainPath.toLowerCase(), mainMod);

  await mainMod.link(evalLinker);
  await mainMod.evaluate();

  // Smoke test wywołań rendererów postaci i uzbrojenia
  const limbsPathNorm = path.resolve(jsDir, 'player/limbs.js').toLowerCase();
  const limbsMod = evalModules.get(limbsPathNorm);
  if (limbsMod && limbsMod.namespace && typeof limbsMod.namespace.drawHandheldGrenade === 'function') {
    limbsMod.namespace.drawHandheldGrenade(mockContext, 10, 10, 1.0, 0.5);
  }

  // Smoke test transformacji chwytu i animacji dla wszystkich typów uzbrojenia (wykrywanie TDZ i błędów runtime)
  const transformPathNorm = path.resolve(jsDir, 'weapons/transform.js').toLowerCase();
  const transformMod = evalModules.get(transformPathNorm);
  if (transformMod && transformMod.namespace && typeof transformMod.namespace.getWeaponHoldTransform === 'function') {
    const allWepIds = ['AK47', 'SHOTGUN', 'SNIPER', 'GLOCK', 'REVOLVER', 'SAWED_OFF', 'RPG7', 'MINIGUN', 'KNIFE', 'MACHETE', 'AXE'];
    for (const wepId of allWepIds) {
      for (const moving of [false, true]) {
        for (const attacking of [false, true]) {
          transformMod.namespace.getWeaponHoldTransform({
            facing: 1,
            currentWeapon: { id: wepId, isMelee: (wepId === 'KNIFE' || wepId === 'MACHETE' || wepId === 'AXE') },
            x: 100, y: 100, w: 24, h: 70,
            vx: moving ? 2.5 : 0,
            stridePhase: 1.2,
            onGround: true,
            pelvisY: -11.8,
            isProne: false,
            isCrouching: false,
            meleeState: attacking ? {
              weaponId: wepId,
              phase: 'ACTIVE',
              timer: 10,
              cfg: { type: wepId === 'AXE' ? 'OVERHEAD_CHOP' : 'SLASH', windupFrames: 8, activeFrames: 6, recoveryFrames: 12, totalFrames: 26, arcStart: -1.15, arcEnd: 1.10 }
            } : null
          });
        }
      }
    }
  }

  // Smoke test rysowania broni trzymanej w rekach (w tym RPG-7)
  const weaponRendererPathNorm = path.resolve(jsDir, 'weapons/renderer.js').toLowerCase();
  const weaponRendererMod = evalModules.get(weaponRendererPathNorm);
  if (weaponRendererMod && weaponRendererMod.namespace && typeof weaponRendererMod.namespace.drawHeldWeapon === 'function') {
    const allWepIds = ['AK47', 'SHOTGUN', 'SNIPER', 'GLOCK', 'REVOLVER', 'SAWED_OFF', 'RPG7', 'MINIGUN', 'KNIFE', 'MACHETE', 'AXE'];
    for (const wepId of allWepIds) {
      weaponRendererMod.namespace.drawHeldWeapon(mockContext, {
        currentWeapon: { id: wepId },
        facing: 1, x: 100, y: 100, w: 24, h: 70, pelvisY: -11.8, isDead: false,
        muzzleFlashTimer: 0.1,
        ammo: { [wepId]: { currentAmmo: 5, reserveAmmo: 20 } },
        reloadProgress: 0.5,
        isReloading: true
      });
    }
  }

  // Smoke test noszenia broni w kaburach i na plecach (w tym RPG-7 na plecach)
  const holstersPathNorm = path.resolve(jsDir, 'player/holsters.js').toLowerCase();
  const holstersMod = evalModules.get(holstersPathNorm);
  if (holstersMod && holstersMod.namespace && typeof holstersMod.namespace.drawBackWeapon === 'function') {
    holstersMod.namespace.drawBackWeapon(mockContext, {
      loadout: { pocket1: { slots: ['AK47', 'RPG7', 'KNIFE'], activeSlotIndex: 0 } },
      currentWeapon: { id: 'AK47' },
      facing: 1, x: 100, y: 100, w: 24, h: 70, isDead: false
    }, 1, 10, 10);
  }

  // Smoke test podgladu broni w Zbrojowni
  const previewsPathNorm = path.resolve(jsDir, 'loadout/weaponPreviews.js').toLowerCase();
  const previewsMod = evalModules.get(previewsPathNorm);
  if (previewsMod && previewsMod.namespace && typeof previewsMod.namespace.drawWeaponPreview === 'function') {
    previewsMod.namespace.drawWeaponPreview(mockElement, 'RPG7');
  }

  // Smoke test logiki bota dla wszystkich klas i stanow w powietrzu/na ziemi (wykrywanie TDZ i bledow runtime)
  const botPathNorm = path.resolve(jsDir, 'bot.js').toLowerCase();
  const botMod = evalModules.get(botPathNorm);
  if (botMod && botMod.namespace && typeof botMod.namespace.updateBotBrain === 'function') {
    const dummyHuman = { x: 500, y: 500, w: 24, h: 70, vx: 0, vy: 0, isDead: false, team: 'CYAN' };
    for (const classKey of ['ENFORCER', 'STRIKER', 'RAPTOR']) {
      for (const inAir of [false, true]) {
        const dummyBot = {
          x: 400, y: inAir ? 400 : 500, w: 30, h: 74, vx: 0, vy: inAir ? 1.0 : 0,
          facing: 1, isDead: false, team: 'ORANGE', hp: 100, maxHp: 100,
          currentClass: { id: classKey },
          onGround: !inAir,
          isJumping: inAir,
          isGroundSlamming: false,
          jetFuel: 100,
          jetMax: 100,
          strikerDashCooldown: 0,
          enforcerBlastCooldown: 0,
          enforcerGroundSlamCooldown: 0,
          grenadeCooldown: 0,
          shootCooldown: 0,
          botKeys: { left: false, right: false, up: false, down: false, space: false }
        };
        botMod.namespace.updateBotBrain(null, dummyHuman, 570, null, dummyBot, [dummyHuman, dummyBot]);
      }
    }
  }

  // Smoke test Enforcer Ground Slam i kolizji sciennych (wykrywanie ReferenceError w ARENA_PLATFORMS)
  const enforcerPathNorm = path.resolve(jsDir, 'classes/enforcer.js').toLowerCase();
  const enforcerMod = evalModules.get(enforcerPathNorm);
  if (enforcerMod && enforcerMod.namespace && typeof enforcerMod.namespace.executeEnforcerGroundSlamImpact === 'function') {
    const dummySlammer = { x: 800, y: 1100, w: 30, h: 74, team: 'ORANGE', isDead: false, facing: 1 };
    const dummyVictim = { x: 845, y: 1130, w: 24, h: 70, team: 'CYAN', isDead: false, hp: 100 };
    enforcerMod.namespace.executeEnforcerGroundSlamImpact(dummySlammer, 1200, [dummySlammer, dummyVictim]);
  }

  // Smoke test areny 5 (fizyka, opadanie klockow, detonacje linii, rysowanie)
  const arena5PathNorm = path.resolve(jsDir, 'arenas/arena5/index.js').toLowerCase();
  const arena5Mod = evalModules.get(arena5PathNorm);
  if (arena5Mod && arena5Mod.namespace && arena5Mod.namespace.Arena5PrefabTower) {
    const a5Instance = new arena5Mod.namespace.Arena5PrefabTower();
    a5Instance.init();
    const dummyC1 = { x: 400, y: 1130, w: 24, h: 70, hp: 100, isDead: false, vy: 0 };
    const dummyC2 = { x: 800, y: 1130, w: 24, h: 70, hp: 100, isDead: false, vy: 0 };
    a5Instance.update(1 / 60, [dummyC1, dummyC2]);
    a5Instance.onBulletHit({ x: 500, y: 800, damage: 50, vx: 10, vy: 0 });
    a5Instance.onExplosion(500, 800, 150);
    a5Instance.draw(mockContext, { x: 400, y: 600, zoom: 0.75, viewWidth: 1600, viewHeight: 900 });
  }

  // Smoke test Live Menu Showcase (start, update, draw, blokada XP, stop)
  const showcasePathNorm = path.resolve(jsDir, 'menuShowcase.js').toLowerCase();
  const showcaseMod = evalModules.get(showcasePathNorm);
  if (showcaseMod && showcaseMod.namespace && typeof showcaseMod.namespace.startMenuShowcase === 'function') {
    const { startMenuShowcase, updateMenuShowcase, drawMenuShowcase, stopMenuShowcase, menuShowcaseState } = showcaseMod.namespace;
    startMenuShowcase();
    if (globalThis.window.isMenuShowcase !== true) {
      throw new Error('window.isMenuShowcase nie zostalo ustawione na true!');
    }
    const progPathNorm = path.resolve(jsDir, 'progression.js').toLowerCase();
    const progMod = evalModules.get(progPathNorm);
    const xpBefore = progMod.namespace.getPlayerXP();
    progMod.namespace.addPlayerXP(100);
    progMod.namespace.recordKill(1);
    progMod.namespace.recordMatchResult('WIN');
    const xpAfter = progMod.namespace.getPlayerXP();
    if (xpBefore !== xpAfter) {
      throw new Error('XP zmienilo sie w trakcie showcase!');
    }
    for (let f = 0; f < 30; f++) {
      updateMenuShowcase(1 / 60);
    }
    drawMenuShowcase(mockContext, { x: 1800, y: 950, zoom: 0.86, viewWidth: 1488, viewHeight: 837 });
    stopMenuShowcase();
    if (globalThis.window.isMenuShowcase !== false) {
      throw new Error('stopMenuShowcase() nie ustawilo window.isMenuShowcase = false!');
    }
  }

  console.log('Graf modulow wykonany poprawnie w V8 bez bledow TDZ/inicjalizacji (OK).');
} catch (evalErr) {
  console.error(`[RUNTIME EVALUATION ERROR] ${evalErr.stack || evalErr.message}`);
  hasErrors = true;
}

// -----------------------------------------------------------------------------
// 3. Weryfikacja braku emotikonów w git diff (ZERO EMOJIS)
// -----------------------------------------------------------------------------
console.log('\n--- 3. Weryfikacja braku emotikonow w git diff (ZERO EMOJIS) ---');
try {
  const gitDiff = execSync('git diff HEAD', { cwd: rootDir, encoding: 'utf8' });
  const emojiRegex = /[\uD83C-\uDBFF\uDC00-\uDFFF\u2600-\u27BF]/;
  const lines = gitDiff.split('\n');
  let currentFile = '';
  const foundEmojis = [];

  for (const line of lines) {
    if (line.startsWith('diff --git')) {
      currentFile = line;
      continue;
    }
    // Sprawdzamy wyłącznie nowo dodane linie w plikach kodu (pomijamy pliki dokumentacji markdown)
    if (line.startsWith('+') && !line.startsWith('+++')) {
      const isDoc = currentFile.includes('.md');
      if (!isDoc && emojiRegex.test(line)) {
        foundEmojis.push({ file: currentFile, line });
      }
    }
  }

  if (foundEmojis.length > 0) {
    console.error('[EMOJI ERROR] Wykryto niedozwolone emotikony w dodanym kodzie:');
    foundEmojis.forEach(e => console.error(`  ${e.file}\n    ${e.line}`));
    hasErrors = true;
  } else {
    console.log('Brak emotikonow w zmianach git (OK).');
  }
} catch (e) {}

// -----------------------------------------------------------------------------
// 4. Twardy limit rozmiaru plikow .js, .css i .html (MAX_LINES + LEGACY_CAPS)
// -----------------------------------------------------------------------------
console.log('\n--- 4. Weryfikacja limitu 1500 linii (JS / CSS / HTML) ---');
const MAX_LINES = 1500;
const LEGACY_CAPS = {
  'js/weapons/renderer.js': 2187,
  'js/weapons.js': 2142,
  'js/weapons/transform.js': 2078,
  'js/arenas/arena5/physics.js': 1983,
  'js/ui/hudCanvas.js': 1977,
  'js/particles.js': 1770,
  'index.html': 1663,
  'js/zombie/logic.js': 1591,
  'js/obstacles/renderer.js': 1580,
  'js/main.js': 1536
};

const IGNORED_DIRS = new Set(['node_modules', '.codegraph', 'reports', 'assets', '.git', 'dist']);
const checkedLineFiles = [];

function scanSourceFilesForLineLimit(dir) {
  const entries = fs.readdirSync(dir, { withFileTypes: true });
  for (const entry of entries) {
    if (IGNORED_DIRS.has(entry.name)) continue;
    const fullPath = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      scanSourceFilesForLineLimit(fullPath);
    } else if (entry.isFile() && /\.(js|css|html)$/i.test(entry.name)) {
      checkedLineFiles.push(fullPath);
    }
  }
}

function countFileLines(content) {
  if (!content) return 0;
  const lines = content.split(/\r?\n/);
  if (lines.length > 1 && lines[lines.length - 1] === '') {
    lines.pop();
  }
  return lines.length;
}

scanSourceFilesForLineLimit(rootDir);

let lineLimitErrors = 0;
for (const filePath of checkedLineFiles) {
  const rel = path.relative(rootDir, filePath).replace(/\\/g, '/');
  const content = fs.readFileSync(filePath, 'utf8');
  const lineCount = countFileLines(content);
  const cap = Object.prototype.hasOwnProperty.call(LEGACY_CAPS, rel) ? LEGACY_CAPS[rel] : MAX_LINES;
  if (lineCount > cap) {
    console.error(`[LINE LIMIT ERROR] ${rel}: ${lineCount} linii (limit: ${cap})`);
    hasErrors = true;
    lineLimitErrors++;
  }
}

if (lineLimitErrors === 0) {
  console.log(`Sprawdzono limit linii w ${checkedLineFiles.length} plikach JS/CSS/HTML (OK).`);
}

if (hasErrors) {
  console.error('\n[BLAD] Weryfikacja zakonczona niepowodzeniem! Popraw powyzsze bledy przed commitem.');
  process.exit(1);
} else {
  console.log('\n[SUKCES] Kod przeszedl pelna weryfikacje (skladnia, importy/eksporty, bramka cykli, zero emotikonow, limit linii).');
  process.exit(0);
}
