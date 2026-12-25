// =========================================================================
// TEST-KINETIC-GORE.JS - KINETYKA ZIEMIA VS POWIETRZE, WYBUCHY I LIMITY PULI
// Weryfikuje:
// 1. Rakieta vs cel NA ZIEMI (podbicie w gore vy < -4, mocniejszy impuls niz pistolet)
// 2. Rakieta vs cel W LOCIE (nad celem -> w dol + dziedziczenie pedu; z lewej -> mocno w prawo)
// 3. Granat (odrzut zywego celu na ziemi/w powietrzu + fala + odlamki + pelny rygor GPU)
// 4. Snajperka/strzelba (kierunkowy stozek wylotowy zgodny z kierunkiem lotu pocisku)
// 5. Twarde limity puli pod mobile (FIFO)
// =========================================================================

import assert from 'assert';

if (typeof globalThis.window === 'undefined') {
  globalThis.window = {
    innerWidth: 1113,
    innerHeight: 513,
    devicePixelRatio: 1,
    location: { search: '' },
    addEventListener: () => {},
    removeEventListener: () => {}
  };
}
if (typeof globalThis.document === 'undefined') {
  globalThis.document = {
    getElementById: () => null,
    querySelector: () => null,
    createElement: () => ({ width: 0, height: 0, getContext: () => null }),
    addEventListener: () => {}
  };
}
if (typeof globalThis.performance === 'undefined') {
  globalThis.performance = { now: () => Date.now() };
}
if (typeof globalThis.Image === 'undefined') {
  globalThis.Image = class { constructor() { this.complete = false; this.naturalWidth = 0; this.naturalHeight = 0; } };
}

const { CONFIG } = await import('../js/config.js');
const { camera } = await import('../js/camera.js');
const {
  MAX_BLOOD_PARTICLES,
  MAX_BODY_GIBS,
  MAX_HEAD_GIBS,
  MAX_BLOOD_MIST,
  bloodParticles,
  bloodMistPuffs,
  bodyGibs,
  headGibs,
  clearGore,
  spawnKineticGoreBurst,
  spawnBloodSpurt,
  updateGore,
  drawGore
} = await import('../js/world/gore.js');
const { RpgRocket } = await import('../js/weapons/rocket.js');
const { detonateGrenadeExplosion } = await import('../js/projectiles/explosion.js');
const { explosionEffects } = await import('../js/projectiles/state.js');
const { updateExplosionEffects, drawExplosionEffects } = await import('../js/projectiles/effects.js');
const { createPlayerInstance } = await import('../js/player/state.js');
const { updatePlayer } = await import('../js/player/index.js');
const { handlePlayerDeath, initPlayerRagdoll, updatePlayerRagdoll, _setRagdollBroadphaseStatsEnabled, _resetRagdollBroadphaseStats, _getRagdollBroadphaseStats } = await import('../js/player/death.js');
const { perfState, setPerfMonitorEnabled, beginFrame, recordUpdTimings, endFrame, generatePerfReportText } = await import('../js/dev/mobilePerfMonitor.js');
const { resetCharacterPoseToStanding } = await import('../js/player/spawnGrounder.js');
const { ARENA_PLATFORMS, switchArena } = await import('../js/obstacles.js');
const { pointInPolygon } = await import('../js/obstacles/polygonCollision.js');

CONFIG.GORE_ENABLED = true;

function makeGpuSpyCtx() {
  let _shadowBlur = 0;
  let _filter = 'none';
  let _gco = 'source-over';
  const spy = {
    save: 0,
    restore: 0,
    clip: 0,
    createPattern: 0,
    createLinearGradient: 0,
    createRadialGradient: 0,
    shadowBlurWrites: 0,
    filterWrites: 0,
    gcoChanges: 0,
    strokes: 0,
    fills: 0
  };
  const ctx = {
    canvas: { width: 1113, height: 513, clientWidth: 1113, clientHeight: 513 },
    fillStyle: '#000',
    strokeStyle: '#000',
    lineWidth: 1,
    lineCap: 'butt',
    globalAlpha: 1,
    get shadowBlur() { return _shadowBlur; },
    set shadowBlur(v) { _shadowBlur = v; if (v !== 0) spy.shadowBlurWrites++; },
    get filter() { return _filter; },
    set filter(v) { _filter = v; if (v && v !== 'none') spy.filterWrites++; },
    get globalCompositeOperation() { return _gco; },
    set globalCompositeOperation(v) { _gco = v; if (v !== 'source-over') spy.gcoChanges++; },
    save() { spy.save++; },
    restore() { spy.restore++; },
    translate() {},
    rotate() {},
    scale() {},
    beginPath() {},
    closePath() {},
    moveTo() {},
    lineTo() {},
    arc() {},
    ellipse() {},
    rect() {},
    roundRect() {},
    fillRect() { spy.fills++; },
    fill() { spy.fills++; },
    stroke() { spy.strokes++; },
    drawImage() {},
    clip() { spy.clip++; },
    createPattern() { spy.createPattern++; return {}; },
    createLinearGradient() { spy.createLinearGradient++; return { addColorStop() {} }; },
    createRadialGradient() { spy.createRadialGradient++; return { addColorStop() {} }; }
  };
  return { ctx, spy };
}

console.log('--- TEST 1: Rakieta vs cel NA ZIEMI (isAirborne=false -> podbicie w gore vy < -4) ---');
clearGore();
spawnKineticGoreBurst(500, 500, {
  weaponType: 'rocket',
  originX: 485,
  originY: 495,
  force: 1.2,
  isAirborne: false,
  isLethal: true
});
assert.ok(bodyGibs.length >= 5, `Rakieta powinna wyrzucic >= 5 szczatkow (jest ${bodyGibs.length})`);
const avgGroundGibVy = bodyGibs.reduce((s, g) => s + g.vy, 0) / bodyGibs.length;
const avgGroundGibSpd = bodyGibs.reduce((s, g) => s + Math.hypot(g.vx, g.vy), 0) / bodyGibs.length;
assert.ok(avgGroundGibVy < -4.0, `Cel NA ZIEMI musi dostac podbicie w gore (avgVy=${avgGroundGibVy.toFixed(2)})`);
assert.ok(bodyGibs.every(g => g.trailTimer > 0), 'Szczatki po rakiecie musza miec trailTimer dla smugi kropli krwi');

// Porownanie z pistoletem / standardowym pociskiem
clearGore();
spawnBloodSpurt(500, 500, 1, 0, 8, 1.0, { weaponType: 'bullet', dirX: 1, dirY: 0, isAirborne: false });
const avgBulletSpd = bloodParticles.reduce((s, p) => s + Math.hypot(p.vx, p.vy), 0) / bloodParticles.length;
assert.ok(avgGroundGibSpd > avgBulletSpd * 1.4, `Rakieta (${avgGroundGibSpd.toFixed(1)}) musi miec wyraznie wieksza predkosc niz pistolet (${avgBulletSpd.toFixed(1)})`);

console.log('--- TEST 2: Rakieta vs cel W LOCIE (nad celem -> w dol + ped; z lewej -> mocno w prawo) ---');
clearGore();
spawnKineticGoreBurst(600, 350, {
  weaponType: 'rocket',
  originX: 600,
  originY: 290, // wybuch NAD lecaca postacia
  force: 1.2,
  isAirborne: true,
  victimVx: 14.0,
  victimVy: 3.0,
  isLethal: true
});
const avgDownVy = bodyGibs.reduce((s, g) => s + g.vy, 0) / bodyGibs.length;
const avgInheritedVx = bodyGibs.reduce((s, g) => s + g.vx, 0) / bodyGibs.length;
assert.ok(avgDownVy > 6.0, `Wybuch NAD lecaca postacia musi ciskac szczatki W DOL (avgVy=${avgDownVy.toFixed(2)})`);
assert.ok(avgInheritedVx > 1.5, `Szczatki w locie musza dziedziczyc ped ofiary vx=+14 (avgVx=${avgInheritedVx.toFixed(2)})`);

clearGore();
spawnKineticGoreBurst(600, 350, {
  weaponType: 'rocket',
  originX: 540,
  originY: 350, // wybuch Z LEWEJ strony lecacej postaci
  force: 1.2,
  isAirborne: true,
  victimVx: 2.0,
  victimVy: 0,
  isLethal: true
});
const avgRightVx = bodyGibs.reduce((s, g) => s + g.vx, 0) / bodyGibs.length;
assert.ok(avgRightVx > 6.0, `Wybuch Z LEWEJ strony musi ciskac szczatkami mocno W PRAWO (avgVx=${avgRightVx.toFixed(2)})`);

console.log('--- TEST 3: Granat (odrzut zywego celu na ziemi/w powietrzu + fala + odlamki + rygor GPU) ---');
clearGore();
explosionEffects.length = 0;
const groundedTarget = { id: 'g1', x: 540, y: 430, w: 26, h: 70, vx: 0, vy: 0, hp: 100, isDead: false, onGround: true, facing: 1 };
const airTarget = { id: 'a1', x: 488, y: 360, w: 26, h: 70, vx: 0, vy: 0, hp: 100, isDead: false, onGround: false, facing: 1 };
detonateGrenadeExplosion(500, 320, 220, null, 500, [], [], [groundedTarget, airTarget], null, 'GRENADE');
assert.ok(groundedTarget.vx > 2.0 && groundedTarget.vy < -2.0, `Granat musi odrzucic cel na ziemi w bok i w gore (vx=${groundedTarget.vx.toFixed(2)}, vy=${groundedTarget.vy.toFixed(2)})`);
assert.ok(airTarget.vy > 3.0, `Granat nad celem w powietrzu musi odrzucic go W DOL (vy=${airTarget.vy.toFixed(2)})`);
assert.ok(explosionEffects.length >= 1, 'Granat musi wygenerowac efekt wybuchu');
const ef = explosionEffects[explosionEffects.length - 1];
assert.ok(Array.isArray(ef.shrapnel) && ef.shrapnel.length >= 10, `Granat musi miec >= 10 odlamkow (ma ${ef.shrapnel?.length})`);
assert.ok(ef.shockwaveFrames > 0, 'Granat musi miec aktywny pierscien fali uderzeniowej');

camera.x = 100;
camera.y = 100;
camera.zoom = 1.0;
camera.viewWidth = 1113;
camera.viewHeight = 513;
updateExplosionEffects();
const gpuSpy = makeGpuSpyCtx();
drawExplosionEffects(gpuSpy.ctx);
assert.strictEqual(gpuSpy.spy.save, gpuSpy.spy.restore, `Niezbalansowane save/restore: ${gpuSpy.spy.save} vs ${gpuSpy.spy.restore}`);
assert.strictEqual(gpuSpy.spy.clip, 0, 'Zakaz ctx.clip() w drawExplosionEffects');
assert.strictEqual(gpuSpy.spy.createPattern, 0, 'Zakaz ctx.createPattern()');
assert.strictEqual(gpuSpy.spy.createLinearGradient, 0, 'Zakaz ctx.createLinearGradient()');
assert.strictEqual(gpuSpy.spy.createRadialGradient, 0, 'Zakaz ctx.createRadialGradient()');
assert.strictEqual(gpuSpy.spy.shadowBlurWrites, 0, 'Zakaz shadowBlur');
assert.strictEqual(gpuSpy.spy.filterWrites, 0, 'Zakaz filter');
assert.strictEqual(gpuSpy.spy.gcoChanges, 0, 'Zakaz zmian globalCompositeOperation');
assert.ok(gpuSpy.spy.strokes >= 2, 'Pierscien fali uderzeniowej i odlamki musza zostac narysowane');

console.log('--- TEST 4: Snajperka / strzelba (kierunkowy stozek wylotowy w prawo) ---');
clearGore();
spawnBloodSpurt(500, 400, 78, 0, 14, 1.85, { weaponType: 'sniper', dirX: 78, dirY: 0, isAirborne: true });
const sniperAvgVx = bloodParticles.reduce((s, p) => s + p.vx, 0) / bloodParticles.length;
assert.ok(sniperAvgVx > 5.0 && bloodParticles.every(p => p.vx > 0), `Strzal SNIPER w prawo musi generowac ciasny stozek wylotowy w prawo (avgVx=${sniperAvgVx.toFixed(2)})`);

clearGore();
spawnBloodSpurt(500, 400, 32, 0, 14, 1.5, { weaponType: 'shotgun', dirX: 32, dirY: 0, isAirborne: true });
const shotgunAvgVx = bloodParticles.reduce((s, p) => s + p.vx, 0) / bloodParticles.length;
assert.ok(shotgunAvgVx > 3.5, `Strzal SHOTGUN w prawo musi generowac rozbryzg w prawo (avgVx=${shotgunAvgVx.toFixed(2)})`);

console.log('--- TEST 6: Bezposrednie trafienie rakieta RPG-7 (na ziemi i w locie) -> >=11 gibs, >=28 krwi, mgla ---');
clearGore();
explosionEffects.length = 0;
const directBot = { id: 'bot_rpg_1', x: 610, y: 430, w: 26, h: 70, vx: 0, vy: 0, hp: 100, isDead: false, isBot: true, active: true, onGround: true, facing: -1 };
const directRocket = new RpgRocket({ id: 'shooter_1', team: 'CYAN' }, 595, 455, 0, { damage: 150 });
directRocket.update(500, [], [], [directBot], null);
assert.strictEqual(directBot.isDead, true, 'Bezposrednie trafienie RPG musi zabic bota');
assert.strictEqual(directBot.isGibbed, true, 'Bezposrednie trafienie RPG musi rozerwac bota (isGibbed=true)');
assert.ok(bodyGibs.length >= 11, `Bezposrednie RPG musi wyrzucic >= 11 szczatkow (jest ${bodyGibs.length})`);
const avgDirectGibSpd = bodyGibs.reduce((s, g) => s + Math.hypot(g.vx, g.vy), 0) / bodyGibs.length;
assert.ok(avgDirectGibSpd >= 14.0, `Srednia predkosc szczatkow po bezposrednim RPG musi byc >= 14 (jest ${avgDirectGibSpd.toFixed(1)})`);
assert.ok(bloodMistPuffs.length >= 4, `Bezposrednie RPG musi wygenerowac chmure krwawej mgly (>= 4 kleby, jest ${bloodMistPuffs.length})`);
assert.ok(bloodParticles.length >= 28, `Bezposrednie RPG musi wygenerowac >= 28 kropli krwi (jest ${bloodParticles.length})`);

const rpgEf = explosionEffects[explosionEffects.length - 1];
assert.ok(rpgEf && rpgEf.isHeavy && rpgEf.shrapnel.length >= 18 && rpgEf.smokePuffs.length >= 10, 'Wybuch RPG musi miec >=18 odlamkow i >=10 klebow ciezkiego dymu');

console.log('--- TEST 7: Brak przycinania knockbacku RPG w fizyce (updatePlayer) + rygor GPU drawGore/drawExplosionEffects ---');
const survivor = createPlayerInstance({ x: 660, y: 430 });
survivor.hp = 100;
survivor.spawnProtectionTimer = 0;
survivor.onGround = true;
survivor.isDead = false;
survivor.vx = 0;
survivor.airVx = 0;
detonateGrenadeExplosion(560, 455, 220, null, 500, [], [], [survivor], null, 'RPG7', { rocketVx: 21, rocketVy: 0 });
assert.ok(survivor.knockbackTimer >= 24 && survivor.vx > 10, `Zywy cel na skraju RPG musi dostac mocny odrzut i knockbackTimer (vx=${survivor.vx.toFixed(1)}, kb=${survivor.knockbackTimer})`);
const vxAfterHit = survivor.vx;
for (let f = 0; f < 10; f++) {
  updatePlayer(survivor, { left: false, right: false, jump: false, crouch: false, shoot: false }, 500, []);
}
assert.ok(survivor.vx > vxAfterHit * 0.75, `Fizyka NIE moze natychmiast przycinac knockbacku RPG do predkosci biegu (po 10 klatkach vx=${survivor.vx.toFixed(1)} vs start ${vxAfterHit.toFixed(1)})`);

const fullGpuSpy = makeGpuSpyCtx();
drawExplosionEffects(fullGpuSpy.ctx);
drawGore(fullGpuSpy.ctx);
assert.strictEqual(fullGpuSpy.spy.save, fullGpuSpy.spy.restore, `Niezbalansowane save/restore w drawExplosionEffects+drawGore: ${fullGpuSpy.spy.save} vs ${fullGpuSpy.spy.restore}`);
assert.strictEqual(fullGpuSpy.spy.clip + fullGpuSpy.spy.createPattern + fullGpuSpy.spy.createLinearGradient + fullGpuSpy.spy.createRadialGradient + fullGpuSpy.spy.shadowBlurWrites + fullGpuSpy.spy.filterWrites + fullGpuSpy.spy.gcoChanges, 0, 'Zakaz naruszen GPU w renderze RPG + blood mist');

console.log('--- TEST 8: ZERO fontanny krwi z powietrza po wysadzeniu (gibbed) — krew wylacznie z lecacych gibs ---');
clearGore();
explosionEffects.length = 0;
const airVictim = createPlayerInstance({ isBot: true, active: true, team: 'ORANGE', x: 1200, y: 650 });
airVictim.hp = 35;
airVictim.isDead = false;
airVictim.onGround = false;
airVictim.spawnProtectionTimer = 0;
airVictim.bleedTimer = 90;
airVictim.neckFountainTimer = 65;
airVictim.bleeding = true;
const deathOriginX = airVictim.x + (airVictim.w || 26) * 0.5;
const deathOriginY = airVictim.y + (airVictim.h || 70) * 0.5;
detonateGrenadeExplosion(deathOriginX - 20, deathOriginY, 220, null, 1400, [], [], [airVictim], null, 'RPG7', { rocketVx: 21, rocketVy: 0 });
assert.strictEqual(airVictim.isDead, true, 'Eksplozja RPG musi zabic postac w powietrzu');
assert.strictEqual(airVictim.isGibbed, true, 'Eksplozja RPG musi ustawic isGibbed=true');
assert.strictEqual(airVictim.bleedTimer, 0, 'Po gibbed bleedTimer musi byc wyzerowany');
assert.strictEqual(airVictim.neckFountainTimer, 0, 'Po gibbed neckFountainTimer musi byc wyzerowany');

// Czyscimy poczatkowy rozbryzg z klatki wybuchu, przesuwamy gibs o 4 klatki dalej i sprawdzamy nastepne 30 klatek
for (let f = 0; f < 4; f++) updateGore(1400, [], []);
bloodParticles.length = 0;

let spawnedFromMovingGibs = 0;
let phantomNearDeathPoint = 0;
for (let f = 0; f < 30; f++) {
  const beforeLen = bloodParticles.length;
  handlePlayerDeath(airVictim, 1400, [airVictim]);
  updateGore(1400, [], []);
  for (let i = beforeLen; i < bloodParticles.length; i++) {
    const bp = bloodParticles[i];
    if (Math.hypot(bp.x - deathOriginX, bp.y - deathOriginY) <= 45) {
      phantomNearDeathPoint++;
    }
    const nearAnyGib = bodyGibs.some(g => Math.hypot(bp.x - g.x, bp.y - g.y) <= 28) ||
      headGibs.some(g => Math.hypot(bp.x - g.x, bp.y - g.y) <= 28);
    if (nearAnyGib) spawnedFromMovingGibs++;
  }
}
assert.strictEqual(phantomNearDeathPoint, 0, `W pustym miejscu smierci (1200, 650) po gibbed nie moze powstac zadna kropla krwi (wykryto ${phantomNearDeathPoint})`);
assert.ok(spawnedFromMovingGibs > 0, `Lecace szczatki po wybuchu powinny zostawiac naturalne krople tetnicze (wykryto ${spawnedFromMovingGibs})`);

console.log('--- TEST 9: Zwykle (nie-gibbed) krwawienie gasnie natychmiast po pozniejszym wysadzeniu lub respie ---');
clearGore();
const normalCorpse = createPlayerInstance({ isBot: true, active: true, team: 'ORANGE', x: 800, y: 830 });
normalCorpse.hp = 0;
normalCorpse.isDead = true;
normalCorpse.isGibbed = false;
normalCorpse.respawnTimer = 120;
normalCorpse.bleedTimer = 40;
normalCorpse.neckFountainTimer = 30;
handlePlayerDeath(normalCorpse, 900, [normalCorpse]);
handlePlayerDeath(normalCorpse, 900, [normalCorpse]);
assert.ok(bloodParticles.length > 0, 'Zwykle (nie-gibbed) cialo powinno normalnie krwawic ze swojej pozycji');

// Pozniejsze wysadzenie albo respawn musi natychmiast uciszyc krwawienie
resetCharacterPoseToStanding(normalCorpse);
assert.strictEqual(normalCorpse.bleedTimer, 0, 'Respawn musi wyzerowac bleedTimer');
assert.strictEqual(normalCorpse.neckFountainTimer, 0, 'Respawn musi wyzerowac neckFountainTimer');
assert.strictEqual(normalCorpse.isGibbed, false, 'Respawn musi wyzerowac isGibbed');

console.log('--- TEST 5: Twarde limity puli pod mobile (FIFO po serii wybuchow) ---');
clearGore();
for (let i = 0; i < 12; i++) {
  spawnKineticGoreBurst(500 + i * 10, 400, {
    weaponType: 'rocket',
    originX: 480,
    originY: 400,
    force: 1.5,
    isAirborne: i % 2 === 0,
    isLethal: true
  });
}
assert.ok(bloodParticles.length <= MAX_BLOOD_PARTICLES && MAX_BLOOD_PARTICLES <= 136, `bloodParticles (${bloodParticles.length}) > MAX (${MAX_BLOOD_PARTICLES})`);
assert.ok(bodyGibs.length <= MAX_BODY_GIBS && MAX_BODY_GIBS <= 36, `bodyGibs (${bodyGibs.length}) > MAX (${MAX_BODY_GIBS})`);
assert.ok(headGibs.length <= MAX_HEAD_GIBS, `headGibs (${headGibs.length}) > MAX (${MAX_HEAD_GIBS})`);
assert.ok(bloodMistPuffs.length <= MAX_BLOOD_MIST, `bloodMistPuffs (${bloodMistPuffs.length}) > MAX (${MAX_BLOOD_MIST})`);
clearGore();
explosionEffects.length = 0;

console.log('--- TEST 10: Arena 2 — brak tunelowania zwlok/ragdolli przez cienkie scianki TUNNEL_* (16 px) i luki custom_arc_* (12 px) ---');
switchArena('ARENA_2');
const A2_GROUND_Y = 2327;

function makeRagdollTestCorpse(cx, cy, vx, vy) {
  const corpse = createPlayerInstance({ x: cx - 13, y: cy - 32, isDead: true, hp: 0, vx, vy, facing: vx < 0 ? -1 : 1 });
  corpse.deathImpulse = { vx: 0, vy: 0 };
  initPlayerRagdoll(corpse, A2_GROUND_Y);
  const rag = corpse.ragdoll;
  const nodes = [rag.pelvis, rag.chest, rag.footFront, rag.footBack, rag.handFront, rag.handBack];
  for (let ni = 0; ni < nodes.length; ni++) {
    const n = nodes[ni];
    n.x = cx;
    n.y = cy + (ni === 1 ? -14 : 0);
    n.oldX = n.x - vx;
    n.oldY = n.y - vy;
  }
  return { corpse, nodes };
}

function assertRagdollFinite(nodes, label) {
  for (let ni = 0; ni < nodes.length; ni++) {
    const n = nodes[ni];
    assert.ok(
      Number.isFinite(n.x) && Number.isFinite(n.y) && Number.isFinite(n.oldX) && Number.isFinite(n.oldY),
      `${label}: wykryto NaN/Infinity w wezle ${ni} (${n.x}, ${n.y}, ${n.oldX}, ${n.oldY})`
    );
  }
}

const getA2Plat = (id) => {
  const pl = ARENA_PLATFORMS.find((item) => item && item.id === id);
  assert.ok(pl, `Brak platformy ${id} na Arenie 2`);
  return pl;
};

// 10A. Cienkie pionowe scianki TUNNEL_DSW_V1_LEFT / TUNNEL_DW_V1_LEFT (16 px) z obu stron przy 20-35 px/kl.
for (const id of ['TUNNEL_DSW_V1_LEFT', 'TUNNEL_DW_V1_LEFT']) {
  const wall = getA2Plat(id);
  const cy = wall.y + wall.h * 0.5;
  for (const spd of [22, 28, 35]) {
    const { corpse: cRight, nodes: nRight } = makeRagdollTestCorpse(wall.x - 16, cy, spd, 0);
    for (let f = 0; f < 12; f++) updatePlayerRagdoll(cRight, A2_GROUND_Y);
    assertRagdollFinite(nRight, `${id} RIGHT spd=${spd}`);
    for (let ni = 0; ni < nRight.length; ni++) {
      assert.ok(
        nRight[ni].x + nRight[ni].r <= wall.x + 0.5,
        `${id} RIGHT spd=${spd}: wezel ${ni} przelacial na prawa strone sciany (x=${nRight[ni].x.toFixed(1)}, r=${nRight[ni].r}, wallX=${wall.x})`
      );
    }
    const endSpdR = Math.hypot(cRight.ragdoll.pelvis.x - cRight.ragdoll.pelvis.oldX, cRight.ragdoll.pelvis.y - cRight.ragdoll.pelvis.oldY);
    assert.ok(endSpdR < spd * 0.5, `${id} RIGHT spd=${spd}: zwloki musza wytracic energie (endSpd=${endSpdR.toFixed(2)})`);

    const { corpse: cLeft, nodes: nLeft } = makeRagdollTestCorpse(wall.x + wall.w + 16, cy, -spd, 0);
    for (let f = 0; f < 12; f++) updatePlayerRagdoll(cLeft, A2_GROUND_Y);
    assertRagdollFinite(nLeft, `${id} LEFT spd=${spd}`);
    for (let ni = 0; ni < nLeft.length; ni++) {
      assert.ok(
        nLeft[ni].x - nLeft[ni].r >= wall.x + wall.w - 0.5,
        `${id} LEFT spd=${spd}: wezel ${ni} przelacial na lewa strone sciany (x=${nLeft[ni].x.toFixed(1)}, r=${nLeft[ni].r}, wallRight=${wall.x + wall.w})`
      );
    }
  }
}

// 10B. Cienkie poziome scianki TUNNEL_DW_H1_TOP_L / TUNNEL_DW_H1_BOT (16 px) od gory i od dolu
for (const id of ['TUNNEL_DW_H1_TOP_L', 'TUNNEL_DW_H1_BOT']) {
  const wall = getA2Plat(id);
  const cx = wall.x + wall.w * 0.5;
  for (const spd of [22, 28, 35]) {
    // Od gory (spadanie z duza predkoscia)
    const { corpse: cDown, nodes: nDown } = makeRagdollTestCorpse(cx, wall.y - 16, 0, spd);
    for (let f = 0; f < 14; f++) updatePlayerRagdoll(cDown, A2_GROUND_Y);
    assertRagdollFinite(nDown, `${id} DOWN spd=${spd}`);
    for (let ni = 0; ni < nDown.length; ni++) {
      assert.ok(
        nDown[ni].y + nDown[ni].r <= wall.y + 0.5,
        `${id} DOWN spd=${spd}: wezel ${ni} przelacial przez sufit/podloge tunelu (y=${nDown[ni].y.toFixed(1)}, r=${nDown[ni].r}, wallY=${wall.y})`
      );
    }
    const endVyD = Math.abs(cDown.ragdoll.pelvis.y - cDown.ragdoll.pelvis.oldY);
    assert.ok(endVyD < 4.0, `${id} DOWN spd=${spd}: zwloki musza sie ustabilizowac na sciance (endVy=${endVyD.toFixed(2)})`);

    // Od dolu (uderzenie w spod cienkiej scianki)
    const { corpse: cUp, nodes: nUp } = makeRagdollTestCorpse(cx, wall.y + wall.h + 18, 0, -spd);
    for (let f = 0; f < 10; f++) updatePlayerRagdoll(cUp, A2_GROUND_Y);
    assertRagdollFinite(nUp, `${id} UP spd=${spd}`);
    for (let ni = 0; ni < nUp.length; ni++) {
      assert.ok(
        nUp[ni].y - nUp[ni].r >= wall.y + wall.h - 0.5,
        `${id} UP spd=${spd}: wezel ${ni} przelacial od dolu przez scianke tunelu (y=${nUp[ni].y.toFixed(1)}, r=${nUp[ni].r}, wallBot=${wall.y + wall.h})`
      );
    }
  }
}

// 10C. Zaokraglone kolanka custom_arc_1 / custom_arc_6 (12 px) pod skosem z wysoka predkoscia
for (const id of ['custom_arc_1', 'custom_arc_6']) {
  const arc = getA2Plat(id);
  const poly = arc.polygon;
  const oPt = poly[4];
  const iPt = poly[13];
  const mx = (oPt.x + iPt.x) * 0.5;
  const my = (oPt.y + iPt.y) * 0.5;
  let nx = oPt.x - iPt.x;
  let ny = oPt.y - iPt.y;
  const len = Math.hypot(nx, ny);
  nx /= len;
  ny /= len;

  for (const sideSign of [1, -1]) {
    const startX = mx + nx * sideSign * 22;
    const startY = my + ny * sideSign * 22;
    if (pointInPolygon(startX, startY, poly)) continue;
    const spd = 28;
    const vx = -nx * sideSign * spd;
    const vy = -ny * sideSign * spd;
    const { corpse, nodes } = makeRagdollTestCorpse(startX, startY, vx, vy);
    const startSide = (startX - mx) * nx + (startY - my) * ny;
    updatePlayerRagdoll(corpse, A2_GROUND_Y);
    assertRagdollFinite(nodes, `${id} side=${sideSign}`);
    for (let ni = 0; ni < nodes.length; ni++) {
      const n = nodes[ni];
      assert.strictEqual(
        pointInPolygon(n.x, n.y, poly),
        false,
        `${id} side=${sideSign}: wezel ${ni} utknal wewnatrz luku 12 px (${n.x.toFixed(1)}, ${n.y.toFixed(1)})`
      );
      const endSide = (n.x - mx) * nx + (n.y - my) * ny;
      if (Math.abs(endSide) > 2 && Math.hypot(n.x - mx, n.y - my) < 60) {
        assert.strictEqual(
          Math.sign(endSide),
          Math.sign(startSide),
          `${id} side=${sideSign}: wezel ${ni} przelacial na druga strone luku 12 px (startSide=${startSide.toFixed(1)}, endSide=${endSide.toFixed(1)})`
        );
      }
    }
  }
}

console.log('--- TEST 11: Broadphase AABB dla 4 jednoczesnych szybkich ragdolli na Arenie 2 + raport Podział UPD ---');
_setRagdollBroadphaseStatsEnabled(true);
_resetRagdollBroadphaseStats();
const wallV1 = getA2Plat('TUNNEL_DSW_V1_LEFT');
const wallH1 = getA2Plat('TUNNEL_DW_H1_TOP_L');
const arc1 = getA2Plat('custom_arc_1');
const arcO = arc1.polygon[4];
const arcI = arc1.polygon[13];
const arcMx = (arcO.x + arcI.x) * 0.5;
const arcMy = (arcO.y + arcI.y) * 0.5;
const arcLen = Math.hypot(arcO.x - arcI.x, arcO.y - arcI.y);
const arcNx = (arcO.x - arcI.x) / arcLen;
const arcNy = (arcO.y - arcI.y) / arcLen;
const arcStartSign = pointInPolygon(arcMx + arcNx * 22, arcMy + arcNy * 22, arc1.polygon) ? -1 : 1;
const arcStartX = arcMx + arcNx * arcStartSign * 22;
const arcStartY = arcMy + arcNy * arcStartSign * 22;
const arcStartSide = (arcStartX - arcMx) * arcNx + (arcStartY - arcMy) * arcNy;

const quad = [
  makeRagdollTestCorpse(wallV1.x - 16, wallV1.y + wallV1.h * 0.5, 32, 0),
  makeRagdollTestCorpse(wallH1.x + wallH1.w * 0.5, wallH1.y - 16, 0, 32),
  makeRagdollTestCorpse(arcStartX, arcStartY, -arcNx * arcStartSign * 28, -arcNy * arcStartSign * 28),
  makeRagdollTestCorpse(1800, 900, 28, -4)
];
for (let f = 0; f < 10; f++) {
  for (let qi = 0; qi < quad.length; qi++) {
    updatePlayerRagdoll(quad[qi].corpse, A2_GROUND_Y);
  }
}
const bpStats = _getRagdollBroadphaseStats();
_setRagdollBroadphaseStatsEnabled(false);
for (let qi = 0; qi < quad.length; qi++) {
  assertRagdollFinite(quad[qi].nodes, `TEST11 ragdoll ${qi}`);
}
for (let ni = 0; ni < quad[0].nodes.length; ni++) {
  assert.ok(quad[0].nodes[ni].x + quad[0].nodes[ni].r <= wallV1.x + 0.5, `TEST11 V1: wezel ${ni} przelacial przez 16 px scianke`);
}
for (let ni = 0; ni < quad[1].nodes.length; ni++) {
  assert.ok(quad[1].nodes[ni].y + quad[1].nodes[ni].r <= wallH1.y + 0.5, `TEST11 H1: wezel ${ni} przelacial przez 16 px strop`);
}
for (let ni = 0; ni < quad[2].nodes.length; ni++) {
  const n = quad[2].nodes[ni];
  assert.strictEqual(pointInPolygon(n.x, n.y, arc1.polygon), false, `TEST11 arc1: wezel ${ni} utknal wewnatrz luku 12 px`);
  const endSide = (n.x - arcMx) * arcNx + (n.y - arcMy) * arcNy;
  if (Math.abs(endSide) > 2 && Math.hypot(n.x - arcMx, n.y - arcMy) < 60) {
    assert.strictEqual(Math.sign(endSide), Math.sign(arcStartSide), `TEST11 arc1: wezel ${ni} przelacial przez luk 12 px`);
  }
}
const avgCheckedPerSolidCall = (bpStats.rectChecks + bpStats.polyChecks) / Math.max(1, bpStats.solidCalls);
const avgFloorPerCall = bpStats.floorChecks / Math.max(1, bpStats.floorCalls);
assert.ok(
  avgCheckedPerSolidCall < ARENA_PLATFORMS.length * 0.25,
  `Broadphase musi mocno redukowac sprawdzane przeszkody (avg=${avgCheckedPerSolidCall.toFixed(2)} vs cala mapa ${ARENA_PLATFORMS.length})`
);
assert.ok(
  avgFloorPerCall < ARENA_PLATFORMS.length * 0.25,
  `Broadphase floor musi mocno redukowac sprawdzane platformy (avg=${avgFloorPerCall.toFixed(2)} vs cala mapa ${ARENA_PLATFORMS.length})`
);

// Sprawdzenie formatowania wiersza "Podział UPD:" w raporcie Perf Blackbox
const prevGameState = globalThis.window.GAME_STATE;
const prevPerfEnabled = perfState.enabled;
const prevFrameCount = perfState.frameCount;
const prevRoundStart = perfState.roundStartTime;
const prevLastFrame = perfState.lastFrameTime;
const prevSpikes = perfState.spikes;
const prevLastSnap = perfState.lastSnapshot;
const prevLastGameState = perfState.lastGameState;
const prevLastSpikeT = perfState.lastSpikeTimeMs;
const prevLastRecent = perfState.lastRecentSpike;
globalThis.window.GAME_STATE = { current: 'PLAYING' };
perfState.lastGameState = 'PLAYING';
perfState.spikes = [];
perfState.lastSnapshot = null;
perfState.lastSpikeTimeMs = 0;
perfState.lastRecentSpike = null;
const origPerfNow = performance.now;
const tTestNow = 10000;
performance.now = () => tTestNow;
perfState.roundStartTime = tTestNow - 5000;
perfState.lastFrameTime = tTestNow - 35;
perfState.frameCount = 59;
setPerfMonitorEnabled(true);
beginFrame(tTestNow);
perfState.currentTimings.updateMs = 8.4;
recordUpdTimings(2.1, 1.4, 3.2, 0.9, 0.8);
endFrame();
performance.now = origPerfNow;
const perfReport = generatePerfReportText();
const updLines = perfReport.split('\n').filter((line) => line.includes('Podział UPD:'));
assert.ok(updLines.length >= 2, `Raport Perf Blackbox musi zawierac "Podział UPD:" w zacieciu oraz biezacym stanie (znaleziono ${updLines.length})`);
const updLineRe = /Podział UPD: ai=\d+(\.\d+)?ms, phys=\d+(\.\d+)?ms, rag=\d+(\.\d+)?ms, proj=\d+(\.\d+)?ms, other=\d+(\.\d+)?ms/;
for (const line of updLines) {
  assert.match(line, updLineRe, `Niepoprawny format wiersza Podział UPD: "${line}"`);
  assert.ok(!line.includes('NaN') && !line.includes('undefined'), `Wiersz Podział UPD zawiera NaN/undefined: "${line}"`);
}
setPerfMonitorEnabled(prevPerfEnabled);
globalThis.window.GAME_STATE = prevGameState;
perfState.lastGameState = prevLastGameState;
perfState.frameCount = prevFrameCount;
perfState.roundStartTime = prevRoundStart;
perfState.lastFrameTime = prevLastFrame;
perfState.spikes = prevSpikes;
perfState.lastSnapshot = prevLastSnap;
perfState.lastSpikeTimeMs = prevLastSpikeT;
perfState.lastRecentSpike = prevLastRecent;

console.log(`[OK] test-kinetic-gore: kinetyka ziemia vs powietrze, bezposrednie RPG (>=11 gibs + mgla), brak przycinania knockbacku, limity FIFO, rygor GPU, regresja ragdolla Areny 2 (TUNNEL_* / custom_arc_*), broadphase AABB (avg=${avgCheckedPerSolidCall.toFixed(1)}/${ARENA_PLATFORMS.length} przeszkod, floor=${avgFloorPerCall.toFixed(1)}/${ARENA_PLATFORMS.length}) oraz Podział UPD w Perf Blackbox zaliczone.`);
