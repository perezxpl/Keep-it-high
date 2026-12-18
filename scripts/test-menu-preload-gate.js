import assert from 'node:assert/strict';
import {
  extractArenaAssetTag,
  normalizeArenaTag,
  shouldWaitForAsset,
  waitForMenuPreloadAssets
} from '../js/ui/menuPreloadGate.js';

function createFakeImage(src) {
  const listeners = { load: [], error: [] };
  const img = {
    src,
    currentSrc: src,
    complete: false,
    naturalWidth: 0,
    decodeCalled: 0,
    getAttribute(name) {
      return name === 'src' ? src : null;
    },
    addEventListener(type, cb) {
      listeners[type]?.push(cb);
    },
    removeEventListener(type, cb) {
      if (!listeners[type]) return;
      listeners[type] = listeners[type].filter((f) => f !== cb);
    },
    decode() {
      img.decodeCalled++;
      return Promise.resolve();
    },
    _triggerLoad(w = 256) {
      img.complete = true;
      img.naturalWidth = w;
      for (const cb of [...listeners.load]) cb();
      listeners.load.length = 0;
    },
    _triggerError() {
      img.complete = true;
      img.naturalWidth = 0;
      for (const cb of [...listeners.error]) cb();
      listeners.error.length = 0;
    }
  };
  return img;
}

async function runTests() {
  // 1. Rozpoznawanie tagow aren
  assert.equal(normalizeArenaTag('ARENA_2'), 'ARENA_2');
  assert.equal(normalizeArenaTag('arena-3'), 'ARENA_3');
  assert.equal(normalizeArenaTag('PREFAB_TOWER'), 'ARENA_5');
  assert.equal(extractArenaAssetTag('assets/arena2_bg.webp'), 'ARENA_2');
  assert.equal(extractArenaAssetTag('assets/arena2/gantry_deck.webp'), 'ARENA_2');
  assert.equal(extractArenaAssetTag('assets/arena3_warship_sheet.webp'), 'ARENA_3');
  assert.equal(extractArenaAssetTag('./assets/arena5_blocks_spritesheet.webp?v=123'), 'ARENA_5');
  assert.equal(extractArenaAssetTag('assets/arena1_bg.webp'), 'ARENA_1');
  assert.equal(extractArenaAssetTag('assets/weapons/m4a1.webp'), null);

  // 2. Filtrowanie: czekamy wylacznie na aktywna arene + zasoby wspolne
  assert.equal(shouldWaitForAsset('assets/arena2_bg.webp', 'ARENA_2'), true);
  assert.equal(shouldWaitForAsset('assets/arena2_bg.webp', 'ARENA_3'), false);
  assert.equal(shouldWaitForAsset('assets/arena3_warship_sheet.webp', 'ARENA_3'), true);
  assert.equal(shouldWaitForAsset('assets/arena3_warship_sheet.webp', 'ARENA_5'), false);
  assert.equal(shouldWaitForAsset('assets/weapons/m4a1.webp', 'ARENA_3'), true);
  assert.equal(shouldWaitForAsset('assets/barrel_sheet.webp', 'ARENA_5'), true);

  // 3. Kompletny preload + decode() + ignorowanie innych aren + warm-up draw
  {
    const a2Bg = createFakeImage('assets/arena2_bg.webp');
    const a3Ship = createFakeImage('assets/arena3_warship_sheet.webp');
    const sharedWeapon = createFakeImage('assets/weapons/m4a1.webp');
    const brokenShared = createFakeImage('assets/broken_sprite.webp');

    let drawCalls = 0;
    const progressEvents = [];

    const promise = waitForMenuPreloadAssets({
      activeArenaId: 'ARENA_3',
      trackedImages: [a2Bg, a3Ship, sharedWeapon, brokenShared],
      timeoutMs: 1500,
      warmupDrawFn: () => { drawCalls++; },
      onProgress: (ratio) => progressEvents.push(ratio)
    });

    setTimeout(() => {
      a3Ship._triggerLoad(768);
      sharedWeapon._triggerLoad(128);
      brokenShared._triggerError();
      // a2Bg celowo NIE laduje sie - nie powinno blokowac ARENA_3!
    }, 15);

    const report = await promise;
    assert.equal(report.activeArenaId, 'ARENA_3');
    assert.equal(report.awaitedCount, 3, 'Should ignore unused ARENA_2 asset');
    assert.equal(report.loadedCount, 2);
    assert.equal(report.failedCount, 1);
    assert.equal(report.timedOut, false);
    assert.equal(report.pendingAtExit, 0);
    assert.equal(a3Ship.decodeCalled, 1, 'Should decode active arena image');
    assert.equal(sharedWeapon.decodeCalled, 1, 'Should decode shared image');
    assert.equal(a2Bg.decodeCalled, 0, 'Should not decode ignored arena image');
    assert.equal(drawCalls, 3, 'Should run 1 pre-wait + 2 post-wait warm-up frames');
    assert.equal(progressEvents[progressEvents.length - 1], 1);
  }

  // 4. Twardy timeout awaryjny gdy obraz nigdy nie odpowiada
  {
    const stalled = createFakeImage('assets/arena5_blocks_spritesheet.webp');
    const report = await waitForMenuPreloadAssets({
      activeArenaId: 'ARENA_5',
      trackedImages: [stalled],
      timeoutMs: 80
    });
    assert.equal(report.timedOut, true);
    assert.equal(report.awaitedCount, 1);
    assert.equal(report.pendingAtExit, 1);
    assert.equal(report.done, true);
  }

  console.log('[PASS] test-menu-preload-gate.js');
}

runTests().catch((err) => {
  console.error('[FAIL] test-menu-preload-gate.js:', err);
  process.exit(1);
});
