import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import esbuild from 'esbuild';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '..');
const DIST_DIR = path.join(ROOT_DIR, 'dist');

const OPTIONAL_ROOT_FILES = ['favicon.ico', 'manifest.webmanifest', 'manifest.json', 'robots.txt', '.nojekyll'];

function dirSizeStats(dirPath) {
  let bytes = 0;
  let files = 0;
  for (const entry of fs.readdirSync(dirPath, { withFileTypes: true })) {
    const full = path.join(dirPath, entry.name);
    if (entry.isDirectory()) {
      const sub = dirSizeStats(full);
      bytes += sub.bytes;
      files += sub.files;
    } else if (entry.isFile()) {
      bytes += fs.statSync(full).size;
      files += 1;
    }
  }
  return { bytes, files };
}

function formatSize(bytes) {
  if (bytes >= 1048576) return `${(bytes / 1048576).toFixed(2)} MB`;
  return `${(bytes / 1024).toFixed(2)} KB`;
}

async function build() {
  const srcIndexPath = path.join(ROOT_DIR, 'index.html');
  const rawHtml = fs.readFileSync(srcIndexPath, 'utf8');

  // 1. Extract ordered local CSS stylesheets and main module script from source index.html
  const cssLinkRegex = /^[ \t]*<link\s+rel=["']stylesheet["']\s+href=["'](\.?\/?css\/[^"'?]+)(?:\?[^"']*)?["'][^>]*>\r?\n?/gm;
  const cssHrefs = [];
  let match;
  while ((match = cssLinkRegex.exec(rawHtml)) !== null) {
    cssHrefs.push(match[1]);
  }
  if (cssHrefs.length === 0) {
    throw new Error('Nie znaleziono zadnych arkuszy css/*.css w index.html');
  }

  for (const href of cssHrefs) {
    const cssPath = path.resolve(ROOT_DIR, href);
    if (!fs.existsSync(cssPath)) {
      throw new Error(`Brakujacy plik CSS wskazany w index.html: ${href}`);
    }
  }

  const moduleScriptRegex = /<script\s+type=["']module["']\s+src=["'](\.?\/?js\/[^"'?]+)(?:\?[^"']*)?["'][^>]*><\/script>/;
  const moduleMatch = rawHtml.match(moduleScriptRegex);
  if (!moduleMatch) {
    throw new Error('Nie znaleziono glownego modulu <script type="module" src="..."> w index.html');
  }
  const entryJsPath = path.resolve(ROOT_DIR, moduleMatch[1]);
  if (!fs.existsSync(entryJsPath)) {
    throw new Error(`Brakujacy plik wejsciowy JS: ${moduleMatch[1]}`);
  }

  // 2. Recreate clean dist/ directory
  fs.rmSync(DIST_DIR, { recursive: true, force: true });
  fs.mkdirSync(DIST_DIR, { recursive: true });

  // 3. Bundle & minify JS (ES module, iOS Safari 15+ compatible)
  const jsOutDir = path.join(DIST_DIR, 'js');
  const jsResult = await esbuild.build({
    entryPoints: [entryJsPath],
    bundle: true,
    minify: true,
    format: 'esm',
    target: ['es2020', 'safari15'],
    outdir: jsOutDir,
    entryNames: 'app.[hash]',
    metafile: true,
    logLevel: 'silent'
  });

  const jsOutputs = Object.keys(jsResult.metafile.outputs).filter((p) => p.endsWith('.js'));
  if (jsOutputs.length !== 1) {
    throw new Error(`Oczekiwano dokladnie 1 wyjsciowego pliku JS, otrzymano: ${jsOutputs.length}`);
  }
  const jsBundleFile = path.basename(jsOutputs[0]);

  // 4. Bundle & minify all CSS sheets in exact cascade order
  const cssOutDir = path.join(DIST_DIR, 'css');
  const cssStdin = cssHrefs
    .map((href) => `@import "${href.startsWith('./') ? href : `./${href}`}";`)
    .join('\n');

  const cssResult = await esbuild.build({
    stdin: {
      contents: cssStdin,
      resolveDir: ROOT_DIR,
      loader: 'css'
    },
    bundle: true,
    minify: true,
    outdir: cssOutDir,
    entryNames: 'app.[hash]',
    external: ['../assets/*', './assets/*', '/assets/*', 'http://*', 'https://*', 'data:*'],
    metafile: true,
    logLevel: 'silent'
  });

  const cssOutputs = Object.keys(cssResult.metafile.outputs).filter((p) => p.endsWith('.css'));
  if (cssOutputs.length !== 1) {
    throw new Error(`Oczekiwano dokladnie 1 wyjsciowego pliku CSS, otrzymano: ${cssOutputs.length}`);
  }
  const cssBundleFile = path.basename(cssOutputs[0]);

  // 5. Generate dist/index.html preserving external scripts, inline error handler, fonts, and DOM
  let distHtml = rawHtml.replace(/^[ \t]*<script\s+type=["']importmap["']>[\s\S]*?<\/script>\r?\n?/m, '');

  let insertedCssTag = false;
  distHtml = distHtml.replace(cssLinkRegex, () => {
    if (insertedCssTag) return '';
    insertedCssTag = true;
    return `  <link rel="stylesheet" href="css/${cssBundleFile}">\n`;
  });
  if (!insertedCssTag) {
    throw new Error('Nie udalo sie podmienic tagow CSS w dist/index.html');
  }

  distHtml = distHtml.replace(
    moduleScriptRegex,
    `<script type="module" src="js/${jsBundleFile}"></script>`
  );

  const distIndexPath = path.join(DIST_DIR, 'index.html');
  fs.writeFileSync(distIndexPath, distHtml, 'utf8');

  // 6. Copy static assets directory and optional root static files (no server/scripts/reports/docs)
  fs.cpSync(path.join(ROOT_DIR, 'assets'), path.join(DIST_DIR, 'assets'), { recursive: true });
  for (const rootFile of OPTIONAL_ROOT_FILES) {
    const srcFile = path.join(ROOT_DIR, rootFile);
    if (fs.existsSync(srcFile) && fs.statSync(srcFile).isFile()) {
      fs.copyFileSync(srcFile, path.join(DIST_DIR, rootFile));
    }
  }

  // 7. Print summary
  const srcJsStats = dirSizeStats(path.join(ROOT_DIR, 'js'));
  const srcCssStats = dirSizeStats(path.join(ROOT_DIR, 'css'));
  const jsOutBytes = fs.statSync(path.join(jsOutDir, jsBundleFile)).size;
  const cssOutBytes = fs.statSync(path.join(cssOutDir, cssBundleFile)).size;
  const distStats = dirSizeStats(DIST_DIR);

  console.log('--- BUILD STATYCZNY ZAKONCZONY ---');
  console.log(`Zrodla JS (${srcJsStats.files} plikow): ${formatSize(srcJsStats.bytes)} -> dist/js/${jsBundleFile}: ${formatSize(jsOutBytes)}`);
  console.log(`Zrodla CSS (${cssHrefs.length} arkuszy): ${formatSize(srcCssStats.bytes)} -> dist/css/${cssBundleFile}: ${formatSize(cssOutBytes)}`);
  console.log(`dist/index.html: ${formatSize(fs.statSync(distIndexPath).size)}`);
  console.log(`Calkowity rozmiar dist/ (${distStats.files} plikow): ${formatSize(distStats.bytes)} (${distStats.bytes} B)`);
}

build().catch((err) => {
  console.error('[BUILD ERROR]', err);
  process.exit(1);
});
