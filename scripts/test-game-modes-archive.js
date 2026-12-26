// =========================================================================
// SCRIPTS/TEST-GAME-MODES-ARCHIVE.JS
// Potwierdza, ze jedynymi aktywnymi trybami sa TDM i FFA, a tryb ZOMBIE jest
// odlozony (spada do TDM), przy zachowaniu modulow js/zombie/ w repozytorium.
// =========================================================================

import assert from 'node:assert';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

globalThis.window = globalThis;
globalThis.addEventListener = () => {};
globalThis.innerWidth = 1920;
globalThis.innerHeight = 1080;
globalThis.devicePixelRatio = 1;
globalThis.requestAnimationFrame = () => 1;
globalThis.document = {
  createElement: () => ({ getContext: () => null, width: 1920, height: 1080, style: {} }),
  getElementById: () => null,
  querySelector: () => null,
  querySelectorAll: () => [],
  addEventListener: () => {}
};
globalThis.Image = class { constructor() { this.complete = true; this.src = ''; } };
const _store = new Map();
globalThis.localStorage = {
  getItem: (k) => (_store.has(k) ? _store.get(k) : null),
  setItem: (k, v) => _store.set(k, String(v)),
  removeItem: (k) => _store.delete(k)
};

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8');

await import('../js/config.js');
await import('../js/world.js');
await import('../js/obstacles.js');
await import('../js/player/state.js');
const client = await import('../js/gameModes.js');
const server = await import('../server/gameModes.js');
const zombie = await import('../js/zombie/state.js');

// a) aktywna lista trybow zawiera wylacznie TDM, FFA i CTF
assert.deepStrictEqual([...client.ACTIVE_GAME_MODES], ['TDM', 'FFA', 'CTF']);
assert.deepStrictEqual([...server.ACTIVE_GAME_MODES], ['tdm', 'ffa', 'ctf']);

// b) zadanie ZOMBIE (klient i serwer) bezpiecznie spada do TDM
for (const raw of ['ZOMBIE', 'zombie', ' Zombie ', 'plaga', '', null, undefined]) {
  assert.strictEqual(client.normalizeActiveGameMode(raw), 'TDM', `klient: ${raw}`);
  assert.strictEqual(server.normalizeGameMode(raw), 'tdm', `serwer: ${raw}`);
}
assert.strictEqual(client.normalizeActiveGameMode('ffa'), 'FFA');
assert.strictEqual(client.normalizeActiveGameMode('TDM'), 'TDM');
assert.strictEqual(client.normalizeActiveGameMode('ctf'), 'CTF');
assert.strictEqual(server.normalizeGameMode('FFA'), 'ffa');
assert.strictEqual(server.normalizeGameMode('CTF'), 'ctf');
assert.strictEqual(server.normalizeGameMode('TEAMS'), 'tdm');

// mechanika zombie nie daje sie wlaczyc w zadnej sciezce
assert.strictEqual(zombie.ZOMBIE_MODE_ARCHIVED, true);
assert.strictEqual(zombie.isZombieModeActive(), false);
zombie.setZombieModeActive(true);
assert.strictEqual(zombie.isZombieModeActive(), false);
zombie.setZombieModeActive(true, { isRemote: true });
assert.strictEqual(zombie.isZombieModeActive(), false);
assert.strictEqual(zombie.zombieState.zombies.length, 0);

// UI nie oferuje ZOMBIE
for (const rel of ['index.html', 'js/ui/lobbyTemplate.js']) {
  const src = read(rel);
  assert.ok(!/data-quick-mode="ZOMBIE"/.test(src), `${rel}: kafel ZOMBIE`);
  assert.ok(!/data-room-mode="ZOMBIE"/.test(src), `${rel}: przycisk ZOMBIE`);
  assert.ok(!/dev-zombie-btn|setting-zombie-mode/.test(src), `${rel}: przelacznik ZOMBIE`);
}

// c) moduly js/zombie/ pozostaja w repozytorium
for (const f of ['index.js', 'logic.js', 'network.js', 'renderer.js', 'state.js']) {
  assert.ok(fs.existsSync(path.join(ROOT, 'js', 'zombie', f)), `brak js/zombie/${f}`);
}

console.log('[OK] test-game-modes-archive: aktywne tryby TDM/FFA, ZOMBIE odlozony, js/zombie/ zachowany');
