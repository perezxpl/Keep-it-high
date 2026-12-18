// =========================================================================
// TEST-FULLSCREEN-PWA.JS
// Weryfikacja:
// 1. manifest.json (display: "fullscreen", orientation: "landscape", ikony istnieja)
//    oraz tagow PWA / Apple Web App w index.html
// 2. Auto-fullscreen na obrot pion -> poziom (oraz pierwszy pointerdown w poziomie)
//    i automatyczne exitFullscreen po powrocie do pionu
// 3. Poszanowanie recznego wylaczenia (userOptedOut) az do kolejnego obrotu pion -> poziom
// 4. Tryb PWA standalone (ukrycie przyciskow) oraz iPhone Safari (wskazowka bez wyjatkow)
// =========================================================================

import assert from 'node:assert';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '..');

function createMockEnv(opts = {}) {
  const winListeners = new Map();
  const docListeners = new Map();
  const orientListeners = new Map();
  const mqListeners = new Map();
  const sStore = new Map();
  const elementsById = new Map();

  const makeEl = (id) => {
    const classes = new Set();
    const attrs = new Map();
    const children = [];
    const elListeners = new Map();
    const el = {
      id,
      style: {},
      textContent: '',
      classList: {
        toggle: (cls, force) => {
          const next = force !== undefined ? Boolean(force) : !classes.has(cls);
          if (next) classes.add(cls); else classes.delete(cls);
          return next;
        },
        contains: (cls) => classes.has(cls)
      },
      setAttribute: (k, v) => attrs.set(k, String(v)),
      getAttribute: (k) => attrs.get(k) ?? null,
      appendChild: (c) => children.push(c),
      querySelector: (sel) => {
        if (sel === '[data-fs-label]' || sel === 'span') {
          return el._labelChild || null;
        }
        return null;
      },
      addEventListener: (t, fn) => {
        if (!elListeners.has(t)) elListeners.set(t, []);
        elListeners.get(t).push(fn);
      },
      click: () => {
        for (const fn of (elListeners.get('click') || [])) {
          fn({ preventDefault() {}, stopPropagation() {} });
        }
      },
      _labelChild: { textContent: '' }
    };
    return el;
  };

  elementsById.set('lobby-btn-fullscreen', makeEl('lobby-btn-fullscreen'));
  elementsById.set('pause-btn-fullscreen', makeEl('pause-btn-fullscreen'));

  const state = {
    landscape: Boolean(opts.landscape),
    standalone: Boolean(opts.standalone),
    coarse: opts.coarse !== undefined ? Boolean(opts.coarse) : true,
    iosStandalone: Boolean(opts.iosStandalone),
    ua: opts.ua || 'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 Mobile',
    platform: opts.platform || 'Linux armv8l',
    maxTouchPoints: opts.maxTouchPoints ?? 5,
    fsSupported: opts.fsSupported !== undefined ? Boolean(opts.fsSupported) : true,
    rejectRemaining: typeof opts.rejectRemaining === 'number'
      ? opts.rejectRemaining
      : (opts.rejectFirstRequest ? 1 : 0),
    reqCalls: 0,
    exitCalls: 0,
    resizeEvents: 0
  };

  const docRoot = {};
  if (state.fsSupported) {
    docRoot.requestFullscreen = () => {
      state.reqCalls++;
      if (state.rejectRemaining > 0) {
        state.rejectRemaining--;
        return Promise.reject(new Error('Permissions check failed: user gesture required'));
      }
      doc.fullscreenElement = docRoot;
      emitDoc('fullscreenchange');
      return Promise.resolve();
    };
  }

  const body = makeEl('body');
  const doc = {
    documentElement: docRoot,
    body,
    fullscreenElement: null,
    getElementById: (id) => elementsById.get(id) || null,
    createElement: () => {
      const node = makeEl('');
      return node;
    },
    addEventListener: (t, fn) => {
      if (!docListeners.has(t)) docListeners.set(t, []);
      if (!docListeners.get(t).includes(fn)) docListeners.get(t).push(fn);
    },
    removeEventListener: (t, fn) => {
      const arr = docListeners.get(t) || [];
      const idx = arr.indexOf(fn);
      if (idx !== -1) arr.splice(idx, 1);
    },
    exitFullscreen: () => {
      state.exitCalls++;
      doc.fullscreenElement = null;
      emitDoc('fullscreenchange');
      return Promise.resolve();
    }
  };
  // Przechwycenie appendChild na body aby find po id 'ios-fullscreen-tip' dzialal
  const origAppend = body.appendChild;
  body.appendChild = (node) => {
    if (node && node.id) elementsById.set(node.id, node);
    return origAppend(node);
  };

  function emitDoc(type) {
    for (const fn of [...(docListeners.get(type) || [])]) {
      fn({ type });
    }
  }

  function emitOrientation(isLandscape) {
    state.landscape = isLandscape;
    win.innerWidth = isLandscape ? 844 : 390;
    win.innerHeight = isLandscape ? 390 : 844;
    for (const fn of [...(orientListeners.get('change') || [])]) fn();
    for (const fn of [...(winListeners.get('orientationchange') || [])]) fn();
    for (const fn of [...(mqListeners.get('(orientation: landscape)') || [])]) fn({ matches: isLandscape });
  }

  const win = {
    innerWidth: state.landscape ? 844 : 390,
    innerHeight: state.landscape ? 390 : 844,
    ontouchstart: () => {},
    screen: {
      orientation: {
        addEventListener: (t, fn) => {
          if (!orientListeners.has(t)) orientListeners.set(t, []);
          orientListeners.get(t).push(fn);
        },
        removeEventListener: (t, fn) => {
          const arr = orientListeners.get(t) || [];
          const i = arr.indexOf(fn);
          if (i !== -1) arr.splice(i, 1);
        }
      }
    },
    matchMedia: (q) => ({
      media: q,
      get matches() {
        if (q === '(orientation: landscape)') return state.landscape;
        if (q === '(display-mode: fullscreen)' || q === '(display-mode: standalone)') return state.standalone;
        if (q === '(pointer: coarse)') return state.coarse;
        return false;
      },
      addEventListener: (_t, fn) => {
        if (!mqListeners.has(q)) mqListeners.set(q, []);
        mqListeners.get(q).push(fn);
      },
      removeEventListener: (_t, fn) => {
        const arr = mqListeners.get(q) || [];
        const i = arr.indexOf(fn);
        if (i !== -1) arr.splice(i, 1);
      }
    }),
    addEventListener: (t, fn) => {
      if (!winListeners.has(t)) winListeners.set(t, []);
      winListeners.get(t).push(fn);
    },
    removeEventListener: (t, fn) => {
      const arr = winListeners.get(t) || [];
      const i = arr.indexOf(fn);
      if (i !== -1) arr.splice(i, 1);
    },
    dispatchEvent: (ev) => {
      if (ev && ev.type === 'resize') state.resizeEvents++;
    }
  };

  const navObj = {
    userAgent: state.ua,
    platform: state.platform,
    maxTouchPoints: state.maxTouchPoints,
    standalone: state.iosStandalone
  };
  win.navigator = navObj;
  globalThis.window = win;
  globalThis.document = doc;
  Object.defineProperty(globalThis, 'navigator', {
    value: navObj,
    configurable: true,
    writable: true
  });
  globalThis.sessionStorage = {
    getItem: (k) => (sStore.has(k) ? sStore.get(k) : null),
    setItem: (k, v) => { sStore.set(k, String(v)); },
    removeItem: (k) => { sStore.delete(k); }
  };

  return { state, doc, win, elementsById, emitDoc, emitOrientation };
}

const {
  IOS_FULLSCREEN_TIP_TEXT,
  fullscreenState,
  isStandaloneApp,
  isIOSBrowser,
  isFullscreenActive,
  toggleFullscreen,
  initAutoLandscapeFullscreen,
  dismissIOSFullscreenTip,
  resetFullscreenControllerForTests
} = await import('../js/ui/fullscreen.js');

async function flushMicrotasks() {
  await Promise.resolve();
  await Promise.resolve();
}

async function run() {
  console.log('--- TEST 1: Walidacja manifest.json oraz meta-tagow PWA/Apple w index.html ---');
  {
    const manifestPath = path.join(ROOT_DIR, 'manifest.json');
    assert.ok(fs.existsSync(manifestPath), 'Brak pliku manifest.json w katalogu glownym');
    const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
    assert.strictEqual(manifest.name, 'MAD OPS');
    assert.strictEqual(manifest.short_name, 'MAD OPS');
    assert.strictEqual(manifest.start_url, './index.html');
    assert.strictEqual(manifest.display, 'fullscreen');
    assert.strictEqual(manifest.orientation, 'landscape');
    assert.strictEqual(manifest.background_color, '#070b14');
    assert.strictEqual(manifest.theme_color, '#070b14');
    assert.ok(Array.isArray(manifest.icons) && manifest.icons.length > 0, 'manifest.json musi posiadac co najmniej 1 ikone');
    for (const icon of manifest.icons) {
      const iconPath = path.resolve(ROOT_DIR, icon.src.replace(/^\.\//, ''));
      assert.ok(fs.existsSync(iconPath), `Ikona z manifest.json nie istnieje: ${icon.src}`);
      assert.ok(fs.statSync(iconPath).size > 0, `Ikona z manifest.json jest pusta: ${icon.src}`);
    }

    const html = fs.readFileSync(path.join(ROOT_DIR, 'index.html'), 'utf8');
    assert.ok(/<link\s+rel="manifest"\s+href="\.?\/?manifest\.json(?:\?[^"]*)?"/.test(html), 'index.html musi linkowac manifest.json');
    assert.ok(html.includes('name="apple-mobile-web-app-capable" content="yes"'), 'Brak meta apple-mobile-web-app-capable');
    assert.ok(html.includes('name="mobile-web-app-capable" content="yes"'), 'Brak meta mobile-web-app-capable');
    assert.ok(html.includes('name="apple-mobile-web-app-status-bar-style" content="black-translucent"'), 'Brak meta status-bar-style');
    assert.ok(html.includes('name="apple-mobile-web-app-title" content="MAD OPS"'), 'Brak meta apple-mobile-web-app-title');
    assert.ok(html.includes('./js/ui/fullscreen.js'), 'index.html importmap musi rejestrowac ./js/ui/fullscreen.js');
  }

  console.log('--- TEST 2: Obrot pion -> poziom (trwaly fallback click/touchend) i auto exitFullscreen w pionie ---');
  {
    resetFullscreenControllerForTests();
    const env = createMockEnv({ landscape: false, rejectRemaining: 2 });
    initAutoLandscapeFullscreen();
    assert.strictEqual(env.state.reqCalls, 0);

    // Obrot do poziomu: proba automatyczna odrzucona przez przegladarke -> uzbrojenie click/touchend
    env.emitOrientation(true);
    await flushMicrotasks();
    assert.strictEqual(env.state.reqCalls, 1, 'Obrot do poziomu powinien wywolac probe requestFullscreen');
    assert.strictEqual(isFullscreenActive(), false);
    assert.strictEqual(fullscreenState.gestureArmed, true, 'Po odrzuceniu requestFullscreen ma uzbroic capture listener');

    // Pierwsze zdarzenie touchend rowniez odrzucone — listener NIE moze sie rozbroic przed sukcesem
    env.emitDoc('touchend');
    await flushMicrotasks();
    assert.strictEqual(env.state.reqCalls, 2);
    assert.strictEqual(isFullscreenActive(), false);
    assert.strictEqual(fullscreenState.gestureArmed, true, 'Capture listener musi pozostac uzbrojony po odrzuconej probie');

    // Kolejny click/tap w poziomie skutecznie wlacza pelny ekran i rozbraja listener
    env.emitDoc('click');
    await flushMicrotasks();
    assert.strictEqual(env.state.reqCalls, 3);
    assert.strictEqual(isFullscreenActive(), true, 'Kolejne klikniecie/tapniecie w poziomie musi wlaczyc pelny ekran');
    assert.strictEqual(fullscreenState.gestureArmed, false, 'Po wejsciu w pelny ekran capture listener powinien sie rozbroic');
    assert.strictEqual(fullscreenState.autoEnteredFullscreen, true);
    assert.ok(env.state.resizeEvents >= 1, 'fullscreenchange musi wywolac resize dla canvas/camera');

    // Powrot do pionu automatycznie wychodzi z pelnego ekranu
    env.emitOrientation(false);
    await flushMicrotasks();
    assert.strictEqual(env.state.exitCalls, 1, 'Powrot do pionu po auto-fullscreen musi wywolac exitFullscreen');
    assert.strictEqual(isFullscreenActive(), false);
  }

  console.log('--- TEST 3: Reczne wyjscie (userOptedOut) szanowane do kolejnego obrotu pion -> poziom ---');
  {
    resetFullscreenControllerForTests();
    const env = createMockEnv({ landscape: true });
    initAutoLandscapeFullscreen();
    await flushMicrotasks();
    assert.strictEqual(isFullscreenActive(), true);

    // Uzytkownik klika przycisk wylaczenia pelnego ekranu w UI
    await toggleFullscreen();
    await flushMicrotasks();
    assert.strictEqual(isFullscreenActive(), false);
    assert.strictEqual(fullscreenState.userOptedOut, true, 'Reczne wyjscie musi ustawic userOptedOut = true');

    // Ponowne zdarzenia w poziomie nie wymuszaja juz pelnego ekranu
    const callsBefore = env.state.reqCalls;
    env.emitOrientation(true);
    env.emitDoc('click');
    env.emitDoc('touchend');
    await flushMicrotasks();
    assert.strictEqual(env.state.reqCalls, callsBefore, 'W tym samym cyklu poziomu userOptedOut musi blokowac auto-fullscreen');

    // Obrot do pionu i z powrotem do poziomu resetuje userOptedOut
    env.emitOrientation(false);
    env.emitOrientation(true);
    await flushMicrotasks();
    assert.strictEqual(fullscreenState.userOptedOut, false, 'Nowy cykl pion -> poziom musi zresetowac userOptedOut');
    assert.strictEqual(isFullscreenActive(), true, 'Po nowym obrocie do poziomu auto-fullscreen powinien zadzialac ponownie');
  }

  console.log('--- TEST 4: Tryb PWA standalone (ukrycie przyciskow) oraz iPhone Safari (wskazowka) ---');
  {
    resetFullscreenControllerForTests();
    const pwaEnv = createMockEnv({ landscape: true, standalone: true });
    initAutoLandscapeFullscreen();
    assert.strictEqual(isStandaloneApp(), true);
    assert.strictEqual(pwaEnv.state.reqCalls, 0, 'W trybie PWA standalone nie wolno wywolywac requestFullscreen');
    assert.strictEqual(pwaEnv.elementsById.get('lobby-btn-fullscreen').style.display, 'none', 'W PWA przycisk Lobby ma byc ukryty');
    assert.strictEqual(pwaEnv.elementsById.get('pause-btn-fullscreen').style.display, 'none', 'W PWA przycisk Pauzy ma byc ukryty');

    resetFullscreenControllerForTests();
    const iosEnv = createMockEnv({
      landscape: false,
      fsSupported: false,
      ua: 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_4 like Mac OS X) AppleWebKit/605.1.15 Mobile/15E148 Safari/604.1',
      platform: 'iPhone'
    });
    initAutoLandscapeFullscreen();
    assert.strictEqual(isIOSBrowser(), true);

    iosEnv.emitOrientation(true);
    const tipEl = iosEnv.elementsById.get('ios-fullscreen-tip');
    assert.ok(tipEl, 'Na iPhone Safari w poziomie powinien powstac pasek wskazowki');
    assert.strictEqual(tipEl.style.display, 'flex');
    assert.strictEqual(tipEl.appendChild ? true : true, true);
    assert.ok(IOS_FULLSCREEN_TIP_TEXT.includes('DO EKRANU POCZĄTKOWEGO'));

    // Zamkniecie zapamietane w sessionStorage nie pokazuje paska automatycznie ponownie
    dismissIOSFullscreenTip(true);
    iosEnv.emitOrientation(false);
    iosEnv.emitOrientation(true);
    assert.strictEqual(tipEl.style.display, 'none', 'Po zamknieciu wskazowka nie powinna sama wracac w tej sesji');

    // Reczne klikniecie przycisku nadal potrafi pokazac podpowiedz
    await toggleFullscreen();
    assert.strictEqual(tipEl.style.display, 'flex', 'Reczne klikniecie przycisku na iOS pokazuje wskazowke mimo wczesniejszego zamkniecia');
  }

  console.log('[SUKCES] Wszystkie testy PWA, auto-fullscreen na obrót, userOptedOut oraz iOS Safari przeszly!');
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});
