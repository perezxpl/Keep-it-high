// =========================================================================
// TEST-ARENA2-TURBO-COLLISION.JS
// Regresja: brak tunelowania na Arenie 2 podczas lotu 360 deg Turbo
// przez cienkie scianki tuneli (~16 px, TUNNEL_DW_*, TUNNEL_DSW_*, ...)
// oraz zamkniete wielokaty / luki kolanek (custom_arc_*).
// =========================================================================

import assert from 'node:assert/strict';

globalThis.window = globalThis;
globalThis.addEventListener = () => {};
globalThis.removeEventListener = () => {};
globalThis.innerWidth = 1280;
globalThis.innerHeight = 720;
globalThis.devicePixelRatio = 1;
globalThis.document = {
  createElement: () => ({
    getContext: () => null,
    width: 1280,
    height: 720,
    style: {}
  }),
  getElementById: () => null,
  querySelector: () => null,
  querySelectorAll: () => [],
  addEventListener: () => {},
  removeEventListener: () => {}
};
globalThis.Image = class {
  constructor() {
    this.naturalWidth = 64;
    this.naturalHeight = 64;
    this.width = 64;
    this.height = 64;
    this.complete = true;
    this.src = '';
  }
};
globalThis.performance = { now: () => 1000 };
globalThis.localStorage = { getItem: () => null, setItem: () => {}, removeItem: () => {} };

await import('../js/config.js');
await import('../js/world.js');
await import('../js/player/state.js');
const { ARENA_PLATFORMS, switchArena, checkPlayerPlatformLanding } = await import('../js/obstacles.js');
const { pointInPolygon, isPointInsideSolidPlatform } = await import('../js/obstacles/polygonCollision.js');
const { TURBO_FLIGHT_CONFIG } = await import('../js/player/turboFlight.js');

switchArena('ARENA_2');

const GROUND_Y = 2327;
const PW = 26;
const PH = 72;

function makeTurboActor(x, y, vx, vy) {
  return {
    x,
    y,
    w: PW,
    h: PH,
    vx,
    vy,
    airVx: vx,
    facing: vx < 0 ? -1 : 1,
    onGround: false,
    isJumping: true,
    isTurboFlying: true,
    isDead: false,
    hp: 100,
    maxHp: 100,
    jetFuel: 144,
    jetMax: 144,
    dropThroughTimer: 0,
    dropThroughPlatform: null,
    staggerTimer: 0
  };
}

function assertFinite(p, label) {
  assert.ok(
    Number.isFinite(p.x) && Number.isFinite(p.y) && Number.isFinite(p.vx) && Number.isFinite(p.vy),
    `${label}: wykryto NaN/Infinity (${p.x}, ${p.y}, ${p.vx}, ${p.vy})`
  );
}

function stepFrames(p, frames) {
  for (let f = 0; f < frames; f++) {
    p.x += p.vx;
    p.y += p.vy;
    checkPlayerPlatformLanding(p, GROUND_Y);
  }
}

const getPlat = (id) => {
  const pl = ARENA_PLATFORMS.find((item) => item && item.id === id);
  assert.ok(pl, `Brak platformy ${id} na Arenie 2`);
  return pl;
};

// 1. Cienkie poziome scianki tunelu (~16 px): od gory i od dolu, 1x (60 FPS) oraz 2x (30 FPS)
{
  const hIds = ['TUNNEL_DW_H1_TOP_L', 'TUNNEL_DW_H1_BOT'];
  for (const id of hIds) {
    const wall = getPlat(id);
    const cx = wall.x + wall.w * 0.5 - PW * 0.5;

    // Od dolu (wznoszenie Turbo 13.6, zaplon 16.0, 2x 27.2)
    for (const vy of [-TURBO_FLIGHT_CONFIG.TURBO_MAX_SPEED, -16.0, -27.2]) {
      const p = makeTurboActor(cx, wall.y + wall.h + 2, 0, vy);
      stepFrames(p, 4);
      assertFinite(p, `${id} UP vy=${vy}`);
      assert.ok(
        p.y >= wall.y + wall.h - 0.5,
        `${id} UP vy=${vy}: przebicie lub wyparcie w bok (x=${p.x.toFixed(1)}, y=${p.y.toFixed(1)}, wallBot=${wall.y + wall.h})`
      );
      assert.ok(Math.abs(p.x - cx) < 1, `${id} UP vy=${vy}: nie powinno wypychac poziomo (x=${p.x.toFixed(1)} vs ${cx.toFixed(1)})`);
    }

    // Od gory (nurkowanie Turbo 23.5 oraz max clamp 28.0)
    for (const vy of [TURBO_FLIGHT_CONFIG.TURBO_MAX_DIVE_VY, 28.0]) {
      const p = makeTurboActor(cx, wall.y - PH - 4, 0, vy);
      stepFrames(p, 4);
      assertFinite(p, `${id} DOWN vy=${vy}`);
      assert.ok(
        p.y + PH <= wall.y + 0.5,
        `${id} DOWN vy=${vy}: przebicie od gory (feetY=${(p.y + PH).toFixed(1)}, wallTop=${wall.y})`
      );
    }

    // Plynny slizg po suficie przy locie ukosnym NE (vy ujemne wyzerowane, vx zachowane)
    const pSlide = makeTurboActor(cx - 20, wall.y + wall.h + 2, 12.0, -10.0);
    stepFrames(pSlide, 2);
    assertFinite(pSlide, `${id} SLIDE NE`);
    assert.ok(pSlide.y >= wall.y + wall.h - 0.5, `${id} SLIDE NE: przebicie sufitu (y=${pSlide.y.toFixed(1)})`);
    assert.ok(pSlide.vx > 8.0, `${id} SLIDE NE: powinna zostac predkosc pozioma slizgu (vx=${pSlide.vx.toFixed(2)})`);
  }

  // Pelny skan wszystkich 20 poziomych scianek TUNNEL_* (<= 18 px)
  const allThinH = ARENA_PLATFORMS.filter((pl) => pl && pl.id.startsWith('TUNNEL_') && pl.h <= 18);
  assert.ok(allThinH.length >= 18, `Oczekiwano >= 18 poziomych scianek TUNNEL_*, znaleziono ${allThinH.length}`);
  for (const wall of allThinH) {
    const cx = wall.x + wall.w * 0.5 - PW * 0.5;
    const pUp = makeTurboActor(cx, wall.y + wall.h + 2, 0, -27.2);
    stepFrames(pUp, 3);
    assertFinite(pUp, `${wall.id} UP 2x`);
    assert.ok(pUp.y >= wall.y + wall.h - 0.5, `${wall.id} UP 2x: przebicie (y=${pUp.y.toFixed(1)}, wallBot=${wall.y + wall.h})`);

    const pDown = makeTurboActor(cx, wall.y - PH - 4, 0, 28.0);
    stepFrames(pDown, 3);
    assertFinite(pDown, `${wall.id} DOWN 2x`);
    assert.ok(pDown.y + PH <= wall.y + 0.5, `${wall.id} DOWN 2x: przebicie (feetY=${(pDown.y + PH).toFixed(1)}, wallTop=${wall.y})`);

    const pDiag = makeTurboActor(cx, wall.y + wall.h + 2, 10.0, -27.2);
    stepFrames(pDiag, 1);
    assertFinite(pDiag, `${wall.id} DIAG 2x`);
    assert.ok(pDiag.y >= wall.y + wall.h - 0.5, `${wall.id} DIAG 2x: przebicie (y=${pDiag.y.toFixed(1)}, wallBot=${wall.y + wall.h})`);
  }
}

// 2. Cienkie pionowe scianki tunelu (~16 px): z lewej i z prawej, 1x oraz 2x + slizg pionowy
{
  const vIds = ['TUNNEL_DSW_V1_LEFT', 'TUNNEL_DW_V1_LEFT', 'TUNNEL_DSW_V1_RIGHT_T'];
  for (const id of vIds) {
    const wall = getPlat(id);
    const cy = wall.y + wall.h * 0.5 - PH * 0.5;

    for (const vx of [TURBO_FLIGHT_CONFIG.TURBO_MAX_SPEED, 16.0, 27.2]) {
      const pR = makeTurboActor(wall.x - PW - 2, cy, vx, 0);
      stepFrames(pR, 3);
      assertFinite(pR, `${id} RIGHT vx=${vx}`);
      assert.ok(
        pR.x + PW <= wall.x + 0.5,
        `${id} RIGHT vx=${vx}: przebicie z lewej (right=${(pR.x + PW).toFixed(1)}, wallX=${wall.x})`
      );

      const pL = makeTurboActor(wall.x + wall.w + 2, cy, -vx, 0);
      stepFrames(pL, 3);
      assertFinite(pL, `${id} LEFT vx=-${vx}`);
      assert.ok(
        pL.x >= wall.x + wall.w - 0.5,
        `${id} LEFT vx=-${vx}: przebicie z prawej (x=${pL.x.toFixed(1)}, wallRight=${wall.x + wall.w})`
      );
    }

    // Slizg pionowy przy uderzeniu pod skosem w pionowa scianke (vy zachowane)
    if (id !== 'TUNNEL_DSW_V1_RIGHT_T') {
      const pSlide = makeTurboActor(wall.x - PW - 2, cy, 12.0, -10.0);
      stepFrames(pSlide, 2);
      assertFinite(pSlide, `${id} SLIDE`);
      assert.ok(pSlide.x + PW <= wall.x + 0.5, `${id} SLIDE: przebicie (right=${(pSlide.x + PW).toFixed(1)})`);
      assert.ok(pSlide.vy < -7.0, `${id} SLIDE: powinna zostac predkosc pionowa slizgu (vy=${pSlide.vy.toFixed(2)})`);
    }
  }

  const allThinV = ARENA_PLATFORMS.filter((pl) => pl && pl.id.startsWith('TUNNEL_') && pl.w <= 18);
  assert.ok(allThinV.length >= 9, `Oczekiwano >= 9 pionowych scianek TUNNEL_*, znaleziono ${allThinV.length}`);
  for (const wall of allThinV) {
    const cy = wall.y + wall.h * 0.5 - PH * 0.5;
    const pR = makeTurboActor(wall.x - PW - 2, cy, 27.2, 0);
    stepFrames(pR, 3);
    assertFinite(pR, `${wall.id} RIGHT 2x`);
    assert.ok(pR.x + PW <= wall.x + 0.5, `${wall.id} RIGHT 2x: przebicie`);

    const pL = makeTurboActor(wall.x + wall.w + 2, cy, -27.2, 0);
    stepFrames(pL, 3);
    assertFinite(pL, `${wall.id} LEFT 2x`);
    assert.ok(pL.x >= wall.x + wall.w - 0.5, `${wall.id} LEFT 2x: przebicie`);
  }
}

// 3. Zaokraglone kolanka custom_arc_1 i custom_arc_6 (12 px) pod skosem + pelny skan custom_arc_*
{
  for (const id of ['custom_arc_1', 'custom_arc_6']) {
    const arc = getPlat(id);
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

    // Przypadek regresyjny: dawniej (9.8, -8.8) omijalo podkroki i przelatywalo na druga strone
    for (const offset of [-30, -15, 0, 15, 30]) {
      for (const [vx, vy] of [[9.8, -8.8], [-9.8, 8.8], [9.8, 8.8], [-9.8, -8.8], [13.6, -13.6], [-20, 20]]) {
        const sx = mx - nx * 10 - PW * 0.5;
        const sy = my - ny * 10 - PH * 0.5 + offset;
        if (sy + PH > GROUND_Y) continue;
        if (pointInPolygon(sx + PW * 0.5, sy + PH * 0.5, poly)) continue;
        const p = makeTurboActor(sx, sy, vx, vy);
        const startSide = (p.x + PW * 0.5 - mx) * nx + (p.y + PH * 0.5 - my) * ny;
        stepFrames(p, 1);
        assertFinite(p, `${id} offset=${offset} v=[${vx},${vy}]`);
        const endSide = (p.x + PW * 0.5 - mx) * nx + (p.y + PH * 0.5 - my) * ny;
        assert.equal(
          pointInPolygon(p.x + PW * 0.5, p.y + PH * 0.5, poly),
          false,
          `${id} offset=${offset} v=[${vx},${vy}]: postac utknela wewnatrz luku`
        );
        if (Math.abs(startSide) > 6 && Math.abs(endSide) > 6 && Math.hypot(p.x + PW * 0.5 - mx, p.y + PH * 0.5 - my) < 60) {
          assert.equal(
            Math.sign(endSide),
            Math.sign(startSide),
            `${id} offset=${offset} v=[${vx},${vy}]: przebicie na druga strone luku (startSide=${startSide.toFixed(1)}, endSide=${endSide.toFixed(1)})`
          );
        }
      }
    }
  }

  // Pelny skan wszystkich lukow custom_arc_* (0 przebic, 0 NaN, 0 utkniec)
  const arcs = ARENA_PLATFORMS.filter((pl) => pl && pl.id.startsWith('custom_arc_') && pl.isClosedPolygon);
  assert.ok(arcs.length >= 20, `Oczekiwano >= 20 lukow custom_arc_*, znaleziono ${arcs.length}`);
  for (const arc of arcs) {
    const poly = arc.polygon;
    const half = poly.length / 2;
    for (let i = 1; i < half - 1; i++) {
      const oPt = poly[i];
      const iPt = poly[poly.length - 1 - i];
      const mx = (oPt.x + iPt.x) * 0.5;
      const my = (oPt.y + iPt.y) * 0.5;
      let nx = oPt.x - iPt.x;
      let ny = oPt.y - iPt.y;
      const len = Math.hypot(nx, ny);
      if (len < 1) continue;
      nx /= len;
      ny /= len;

      for (const sign of [1, -1]) {
        for (const spd of [TURBO_FLIGHT_CONFIG.TURBO_MAX_SPEED, 20.0, 27.2]) {
          const sx = mx + nx * sign * 12 - PW * 0.5;
          const sy = my + ny * sign * 12 - PH * 0.5;
          if (sy + PH > GROUND_Y) continue;
          if (pointInPolygon(sx + PW * 0.5, sy + PH * 0.5, poly)) continue;
          let blockedStart = false;
          for (const other of ARENA_PLATFORMS) {
            if (other === arc || other.solid === false) continue;
            if (isPointInsideSolidPlatform(sx + PW * 0.5, sy + PH * 0.5, other, GROUND_Y)) {
              blockedStart = true;
              break;
            }
          }
          if (blockedStart) continue;

          const p = makeTurboActor(sx, sy, -nx * sign * spd, -ny * sign * spd);
          const startSide = (p.x + PW * 0.5 - mx) * nx + (p.y + PH * 0.5 - my) * ny;
          stepFrames(p, 1);
          assertFinite(p, `${arc.id} seg=${i} sign=${sign} spd=${spd}`);
          assert.equal(
            pointInPolygon(p.x + PW * 0.5, p.y + PH * 0.5, poly),
            false,
            `${arc.id} seg=${i} sign=${sign} spd=${spd}: srodek postaci wewnatrz luku`
          );
          const endSide = (p.x + PW * 0.5 - mx) * nx + (p.y + PH * 0.5 - my) * ny;
          if (Math.abs(endSide) > 6 && Math.hypot(p.x + PW * 0.5 - mx, p.y + PH * 0.5 - my) < 60) {
            assert.equal(
              Math.sign(endSide),
              Math.sign(startSide),
              `${arc.id} seg=${i} sign=${sign} spd=${spd}: przebicie luku (startSide=${startSide.toFixed(1)}, endSide=${endSide.toFixed(1)})`
            );
          }
        }
      }
    }
  }
}

// 4. Plynny przejazd przez szwy prostych scian rur z lukami kolanek (w obie strony, Turbo + jetpack + chod)
{
  const seamCases = [
    // [label, startX, startY, thrustVx, thrustVy, frames, axis, seam, dir, onGround]
    // TUNNEL_DW_H1_TOP_R <-> custom_arc_1 (x=823, 4 px prog sufitu)
    ['DW_H1_TOP_R -> arc_1 (under, turbo)', 760, 689, 10, -2, 35, 'x', 823, 1, false],
    ['arc_1 -> DW_H1_TOP_R (under, turbo)', 860, 686, -10, -2, 35, 'x', 823, -1, false],
    ['arc_1 -> DW_H1_TOP_R (under, walk)', 860, 686, -4, -2, 45, 'x', 823, -1, false],
    ['DW_H1_TOP_R -> arc_1 (top, turbo)', 760, 673 - PH, 10, 1, 35, 'x', 823, 1, true],
    ['arc_1 -> DW_H1_TOP_R (top, turbo)', 860, 673 - PH, -10, 1, 35, 'x', 823, -1, true],
    // TUNNEL_DW_V1_RIGHT_T <-> custom_arc_1 (y=968, 6 px end-cap z zewnatrz)
    ['DW_V1_RIGHT_T -> arc_1 (outside up, turbo)', 1171, 1020, -2, -10, 35, 'y', 968, -1, false],
    ['DW_V1_RIGHT_T -> arc_1 (outside up, turboMax)', 1171, 1020, -2, -TURBO_FLIGHT_CONFIG.TURBO_MAX_SPEED, 35, 'y', 968, -1, false],
    ['DW_V1_RIGHT_T -> arc_1 (outside up, walk)', 1171, 1020, -2, -4, 45, 'y', 968, -1, false],
    ['arc_1 -> DW_V1_RIGHT_T (outside down, turbo)', 1177, 920, -2, 10, 35, 'y', 968, 1, false],
    // TUNNEL_DW_H1_BOT <-> custom_arc_2 (x=825, 4 px prog sufitu)
    ['DW_H1_BOT -> arc_2 (top, turbo)', 760, 864 - PH, 10, 2, 35, 'x', 825, 1, true],
    ['arc_2 -> DW_H1_BOT (top, turbo)', 870, 862 - PH, -10, 2, 35, 'x', 825, -1, true],
    ['DW_H1_BOT -> arc_2 (under, turbo)', 760, 880, 10, -2, 35, 'x', 825, 1, false],
    ['arc_2 -> DW_H1_BOT (under, turbo)', 860, 876, -10, -2, 35, 'x', 825, -1, false],
    ['arc_2 -> DW_H1_BOT (under, walk)', 860, 876, -4, -2, 45, 'x', 825, -1, false],
    // TUNNEL_DW_V1_LEFT <-> custom_arc_2 (y=968, 6 px end-cap z zewnatrz)
    ['DW_V1_LEFT -> arc_2 (outside up, turbo)', 960 - PW, 1020, 2, -10, 35, 'y', 968, -1, false],
    ['DW_V1_LEFT -> arc_2 (outside up, walk)', 960 - PW, 1020, 2, -4, 45, 'y', 968, -1, false],
    ['arc_2 -> DW_V1_LEFT (outside down, turbo)', 954 - PW, 920, 2, 10, 35, 'y', 968, 1, false],
    // TUNNEL_DSW_V1_LEFT <-> custom_arc_6 (y=2008, 2 px prog)
    ['DSW_V1_LEFT -> arc_6 (outside down, turbo)', 220 - PW, 1950, 2, 10, 35, 'y', 2008, 1, false],
    ['arc_6 -> DSW_V1_LEFT (outside up, turbo)', 222 - PW, 2040, 2, -10, 35, 'y', 2008, -1, false],
    ['arc_6 -> DSW_V1_LEFT (outside up, walk)', 220 - PW, 2024, 2, -4, 45, 'y', 2008, -1, false],
    ['DSW_V1_LEFT -> arc_6 (inside down, turbo)', 236, 1950, -2, 10, 35, 'y', 2008, 1, false],
    ['arc_6 -> DSW_V1_LEFT (inside up, turbo)', 234, 2040, -2, -10, 35, 'y', 2008, -1, false],
    // TUNNEL_DSW_V1_RIGHT_B <-> custom_arc_5 (y=2002..2007, 2 px prog)
    ['DSW_V1_RIGHT_B -> arc_5 (left down, turbo)', 404 - PW, 1950, 2, 10, 35, 'y', 2007, 1, false],
    ['arc_5 -> DSW_V1_RIGHT_B (left up, turbo)', 406 - PW, 2040, 2, -10, 35, 'y', 2002, -1, false],
    ['arc_5 -> DSW_V1_RIGHT_B (left up, walk)', 404 - PW, 2024, 2, -4, 45, 'y', 2002, -1, false],
    // TUNNEL_DSW_H1_TOP_L <-> custom_arc_5 (x=560, 4 px prog sufitu)
    ['arc_5 -> DSW_H1_TOP_L (under left, turbo)', 610, 2130, -10, -2, 35, 'x', 560, -1, false],
    ['DSW_H1_TOP_L -> arc_5 (under right, turbo)', 510, 2134, 10, -2, 35, 'x', 560, 1, false],
    ['DSW_H1_TOP_L -> arc_5 (under right, walk)', 510, 2134, 4, -2, 45, 'x', 560, 1, false],
    // TUNNEL_DW_H2_BOT <-> custom_arc_10 (x=1322, 4 px prog)
    ['DW_H2_BOT -> arc_10 (under left, turbo)', 1380, 1800, -10, -2, 35, 'x', 1322, -1, false],
    ['arc_10 -> DW_H2_BOT (under right, turbo)', 1250, 1796, 10, -2, 35, 'x', 1322, 1, false],
    ['arc_10 -> DW_H2_BOT (under right, walk)', 1250, 1796, 4, -2, 45, 'x', 1322, 1, false],
    // TUNNEL_DW_V1_RIGHT_B <-> custom_arc_11 (y=1497..1504, 2 px prog)
    ['DW_V1_RIGHT_B -> arc_11 (inside down, turbo)', 1155 - PW, 1450, 2, 10, 35, 'y', 1504, 1, false],
    ['arc_11 -> DW_V1_RIGHT_B (inside up, turbo)', 1157 - PW, 1530, 2, -10, 35, 'y', 1497, -1, false],
    ['arc_11 -> DW_V1_RIGHT_B (inside up, walk)', 1155 - PW, 1520, 2, -4, 45, 'y', 1497, -1, false],
    // TUNNEL_DC_V1_LEFT_T <-> custom_arc_27 (y=1564..1567, 3 px end-cap)
    ['DC_V1_LEFT_T -> arc_27 (outside up, turbo)', 2679 - PW, 1610, 2, -10, 35, 'y', 1564, -1, false],
    ['DC_V1_LEFT_T -> arc_27 (outside up, walk)', 2679 - PW, 1610, 2, -4, 45, 'y', 1564, -1, false],
    ['arc_27 -> DC_V1_LEFT_T (outside down, turbo)', 2676 - PW, 1510, 2, 10, 35, 'y', 1564, 1, false],
    // TUNNEL_DC_H2_BOT_L <-> custom_arc_28 (x=2993, 5 px prog)
    ['DC_H2_BOT_L -> arc_28 (under left, turbo)', 3050, 1435, -10, -2, 35, 'x', 2993, -1, false],
    ['arc_28 -> DC_H2_BOT_L (under right, turbo)', 2940, 1430, 10, -2, 35, 'x', 2993, 1, false],
    ['arc_28 -> DC_H2_BOT_L (under right, walk)', 2940, 1430, 4, -2, 45, 'x', 2993, 1, false],
    // TUNNEL_DC_V1_RIGHT <-> custom_arc_7 (y=1987, 4 px prog)
    ['DC_V1_RIGHT -> arc_7 (outside down, turbo)', 2880, 1930, -2, 10, 35, 'y', 1987, 1, false],
    ['arc_7 -> DC_V1_RIGHT (outside up, turbo)', 2876, 2040, -2, -10, 35, 'y', 1987, -1, false],
    ['arc_7 -> DC_V1_RIGHT (outside up, walk)', 2880, 2010, -2, -4, 45, 'y', 1987, -1, false],
    // TUNNEL_DE_H2_TOP_L <-> custom_arc_23 (x=2919, 4 px prog)
    ['DE_H2_TOP_L -> arc_23 (under left, turbo)', 2970, 756, -10, -2, 35, 'x', 2919, -1, false],
    ['arc_23 -> DE_H2_TOP_L (under right, turbo)', 2880, 752, 10, -2, 35, 'x', 2919, 1, false],
    // PIPE_01_H2 / PIPE_01_V1 <-> custom_arc_4 (grube kolanko rury, 3 px / 6 px naroznik)
    ['PIPE_01_H2 -> arc_4 (under right, turbo)', 1370, 299, 10, -2, 35, 'x', 1426, 1, false],
    ['arc_4 -> PIPE_01_H2 (under left, turbo)', 1460, 302, -10, -2, 35, 'x', 1426, -1, false],
    ['PIPE_01_V1 -> arc_4 (left up, turbo)', 1487 - PW, 390, 2, -10, 35, 'y', 340, -1, false],
    ['arc_4 -> PIPE_01_V1 (left down, turbo)', 1481 - PW, 290, 2, 10, 35, 'y', 340, 1, false]
  ];

  for (const [label, sx, sy, tvx, tvy, frames, axis, seam, dir, onGround] of seamCases) {
    const p = makeTurboActor(sx, sy, tvx, tvy);
    p.onGround = onGround;
    p.isJumping = !onGround;
    let crossed = false;

    for (let f = 0; f < frames; f++) {
      p.vx = tvx;
      p.vy = tvy;
      p.x += p.vx;
      p.y += p.vy;
      checkPlayerPlatformLanding(p, GROUND_Y);
      assertFinite(p, `seam ${label} f=${f}`);

      const probeX = p.x + PW * 0.5;
      const probeY = p.y + PH * 0.5;
      for (const pl of ARENA_PLATFORMS) {
        if (!pl || pl.solid === false || pl.oneWay) continue;
        assert.equal(
          isPointInsideSolidPlatform(probeX, probeY, pl, GROUND_Y),
          false,
          `seam ${label} f=${f}: przebicie przez ${pl.id} (${probeX.toFixed(1)}, ${probeY.toFixed(1)})`
        );
      }

      const val = axis === 'x' ? (dir > 0 ? p.x + PW : p.x) : (dir > 0 ? p.y + PH : p.y);
      if ((val - seam) * dir >= 10) {
        crossed = true;
      }
    }

    assert.ok(
      crossed,
      `seam ${label}: postac zablokowala sie przed szwem ${seam} (end=(${p.x.toFixed(1)}, ${p.y.toFixed(1)}), v=(${p.vx.toFixed(1)}, ${p.vy.toFixed(1)}))`
    );
  }
}

console.log('[PASS] test-arena2-turbo-collision: 0 przebic cienkich scianek tuneli (~16 px) oraz lukow custom_arc_* na pelnej predkosci 360 deg Turbo (1x i 2x krok), plynny przejazd przez szwy w obie strony, 0 NaN.');
