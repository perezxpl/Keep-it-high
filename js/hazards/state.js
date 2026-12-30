// =========================================================================
// HAZARDS/STATE.JS - STAN, TYPY I ROZMIESZCZENIE ZAGROŻEŃ NA ARENACH
// Odpowiada za rejestr wybuchowych i toksycznych beczek oraz kałuż kwasu.
// Standard: Zero emojis, strict module safety, natywne moduły ES.
// =========================================================================

import {
  ARENA_1_WATERFALL,
  ARENA_1_CONFIG,
  samplePolylineY
} from '../arenas/arena1/layout.js';
import {
  WALKABLE_POLYGON_NY_THRESHOLD,
  getPolygonEdgeOutwardNormal,
  resolveAABBvsClosedPolygon,
  getActivePolygonPlatforms,
  getActivePolygonCovers,
  hasActiveClosedPolygons,
  getActivePolygonArenaId
} from '../obstacles/polygonCollision.js';

export const BARREL_TYPES = {
  EXPLOSIVE: {
    id: 'EXPLOSIVE',
    name: 'Beczka Paliwowa',
    color: '#dc2626',       // Karminowa czerwień
    rimColor: '#18181b',    // Ciemnostalowe obręcze
    hazardSign: 'FIRE',     // Piktogram płomienia
    maxHp: 25,
    radius: 155,            // Promień rażenia wybuchu (px)
    maxDamage: 95,          // Maksymalne obrażenia w epicentrum
    knockbackForce: 16.0,   // Siła odrzutu fali uderzeniowej
    screenShake: 18,
    soundType: 'EXPLOSION',
    glowColor: '#ef4444'
  },
  TOXIC: {
    id: 'TOXIC',
    name: 'Beczka Toksyczna',
    color: '#16a34a',       // Trucizna / zielony kwas
    rimColor: '#14532d',    // Ciemnozielone żebra
    hazardSign: 'SKULL',    // Piktogram czaszki / biohazard
    maxHp: 25,
    radius: 130,            // Promień fali uderzeniowej
    maxDamage: 45,          // Niższe obrażenia bezpośrednie, ale zostawia kałużę
    knockbackForce: 11.0,
    screenShake: 12,
    soundType: 'ACID_SPLASH',
    glowColor: '#22c55e',
    poolDuration: 8.0,      // Czas trwania kałuży kwasu (sekundy)
    poolRadius: 65,         // Szerokość rozlanej plamy (px)
    poolDps: 14.0           // Obrażenia na sekundę w kałuży
  },
  CRYO: {
    id: 'CRYO',
    name: 'Beczka Kriogeniczna',
    color: '#0284c7',
    rimColor: '#082f49',
    hazardSign: 'FROST',
    maxHp: 25,
    radius: 140,
    maxDamage: 55,
    knockbackForce: 13.0,
    screenShake: 14,
    soundType: 'CRYO_BURST',
    glowColor: '#38bdf8'
  },
  ORDNANCE: {
    id: 'ORDNANCE',
    name: 'Beczka Wojskowa HE',
    color: '#3f3f46',
    rimColor: '#18181b',
    hazardSign: 'BOMB',
    maxHp: 30,
    radius: 175,
    maxDamage: 110,
    knockbackForce: 18.0,
    screenShake: 22,
    soundType: 'EXPLOSION',
    glowColor: '#f59e0b'
  }
};

export const BARREL_CONFIG = {
  WIDTH: 26,
  HEIGHT: 38,
  AIRDROP_INTERVAL_MIN: 25.0, // Minimalny odstęp między rzadkimi zrzutami (sekundy)
  AIRDROP_INTERVAL_MAX: 30.0, // Maksymalny odstęp między rzadkimi zrzutami (sekundy)
  MIN_BARREL_DISTANCE: 140,   // Minimalny dystans między beczkami (px)
  KICK_IMPULSE_X: 14.5,       // Prędkość pozioma po Spartan Kicku [E]
  KICK_IMPULSE_Y: -4.8,       // Lekkie uniesienie w powietrze przy wykopie
  BOUNCE_RESTITUTION: 0.38,   // Sprężystość odbić od ścian i podłoża
  FRICTION: 0.94              // Tarcie toczącej się beczki
};

/**
 * Zwraca najblizsza chodzona krawedz wielokata (ny < -0.62) pod lub na wysokosci refY.
 * Uzywane dla fizyki beczek na ARENA_1 zamiast prostokatnego AABB gory.
 */
export function getPolygonBarrelSurfaceY(poly, px, refY) {
  if (!Array.isArray(poly) || poly.length < 3) return Infinity;
  let bestY = Infinity;
  const n = poly.length;
  const p0 = poly[0];
  let area2;
  if (poly._sa2Len === n && poly._sa2X0 === p0.x && poly._sa2Y0 === p0.y) {
    area2 = poly._sa2Val;
  } else {
    area2 = 0;
    for (let i = 0; i < n; i++) {
      const a = poly[i];
      const b = poly[(i + 1) % n];
      area2 += (b.x - a.x) * (b.y + a.y);
    }
    poly._sa2Len = n;
    poly._sa2X0 = p0.x;
    poly._sa2Y0 = p0.y;
    poly._sa2Val = area2;
  }
  const sign = area2 <= 0 ? 1 : -1;
  for (let i = 0; i < n; i++) {
    const a = poly[i];
    const c = poly[(i + 1) % n];
    const minEx = a.x < c.x ? a.x : c.x;
    const maxEx = a.x > c.x ? a.x : c.x;
    if (px < minEx - 1 || px > maxEx + 1) continue;
    const dx = c.x - a.x;
    if (Math.abs(dx) <= 1e-5) continue;
    const dy = c.y - a.y;
    const len = Math.hypot(dx, dy);
    if (len <= 1e-5) continue;
    const ny = (-dx / len) * sign;
    if (ny >= WALKABLE_POLYGON_NY_THRESHOLD) continue;
    let t = (px - a.x) / dx;
    if (t < 0) t = 0;
    else if (t > 1) t = 1;
    const edgeY = a.y + t * dy;
    if (refY <= edgeY + 18 && edgeY < bestY) {
      bestY = edgeY;
    }
  }
  return bestY;
}

/**
 * Rozwiazuje kolizje AABB beczki z zamknietym wielokatem gory (ARENA_1).
 * Zwraca: 'detonate' (twarde uderzenie w pionowa sciane >= 7.5 px/f), 'hit' lub 'none'.
 */
export function resolveBarrelVsPolygon(b, plat) {
  if (!b || !plat || !Array.isArray(plat.polygon) || plat.polygon.length < 3) return 'none';
  const res = resolveAABBvsClosedPolygon(b.x, b.y, b.w, b.h, plat.polygon, plat._polyBounds || null);
  if (!res || !res.hit) return 'none';

  // Kontakt z chodzona powierzchnia (podloze/skos): wypchniecie w gore bez falszywej detonacji o sciane
  if (res.ny < WALKABLE_POLYGON_NY_THRESHOLD) {
    b.y += res.dy;
    if (b.vy > 0) b.vy = 0;
    return 'hit';
  }

  // Kontakt z sufitem / nawisem od spodu
  if (res.ny > 0.55) {
    b.y += res.dy;
    if (b.vy < 0) b.vy = Math.abs(b.vy) * 0.3;
    return 'hit';
  }

  // Twarde uderzenie boczne w pionowa sciane skaly
  const impactSpeed = Math.abs(b.vx);
  if (impactSpeed >= 7.5) {
    return 'detonate';
  }
  b.x += res.dx;
  b.y += res.dy;
  b.vx = -b.vx * BARREL_CONFIG.BOUNCE_RESTITUTION;
  b.rotVel = -b.rotVel * 0.5;
  return 'hit';
}

const ARENA_1_BARREL_ANCHORS = [
  { id: 'a1_barrel_north_west',   type: 'EXPLOSIVE', mountainId: 'a1_north_peak_west', cx: 865 },
  { id: 'a1_barrel_north_east',   type: 'EXPLOSIVE', mountainId: 'a1_north_peak_east', cx: 1775 },
  { id: 'a1_barrel_east_cliff',   type: 'ORDNANCE',  mountainId: 'a1_east_cliff_left', cx: 2950 },
  { id: 'a1_barrel_west_bastion', type: 'EXPLOSIVE', mountainId: 'a1_west_bastion',    cx: 1445 },
  { id: 'a1_barrel_torn_upper',   type: 'EXPLOSIVE', mountainId: 'a1_torn_upper',      cx: 3395 },
  { id: 'a1_barrel_torn_lower',   type: 'ORDNANCE',  mountainId: 'a1_torn_lower',      cx: 2225 },
  { id: 'a1_barrel_lower_roots',  type: 'EXPLOSIVE', mountainId: 'a1_lower_roots',     cx: 1525 },
  { id: 'a1_barrel_se_massif',    type: 'TOXIC',     mountainId: 'a1_se_massif',       cx: 3165 }
];

function buildArena1BarrelSpawns(targetArr = []) {
  const halfW = BARREL_CONFIG.WIDTH * 0.5;
  const h = BARREL_CONFIG.HEIGHT;
  const result = targetArr;
  result.length = 0;

  if (!hasActiveClosedPolygons()) return result;
  const polyPlats = getActivePolygonPlatforms();
  const covers = getActivePolygonCovers();
  const aid = getActivePolygonArenaId();
  const isA1Active = aid === 'ARENA_1' || aid === 'arena-1' || aid === 'HALLELUJAH_MOUNTAINS';

  for (let i = 0; i < ARENA_1_BARREL_ANCHORS.length; i++) {
    const def = ARENA_1_BARREL_ANCHORS[i];
    const mtn = polyPlats.find((m) => m.id === def.mountainId);
    if (!mtn || !Array.isArray(mtn.surfacePoints) || mtn.surfacePoints.length < 2) continue;

    const yL = samplePolylineY(mtn.surfacePoints, def.cx - halfW);
    const yM = samplePolylineY(mtn.surfacePoints, def.cx);
    const yR = samplePolylineY(mtn.surfacePoints, def.cx + halfW);
    const baseY = Math.max(yL, yM, yR) + 1;
    const rawAngle = Math.atan2(yR - yL, BARREL_CONFIG.WIDTH);
    const angle = Math.max(-0.24, Math.min(0.24, rawAngle));

    const bx = Math.round(def.cx - halfW);
    const by = Math.round(baseY - h);

    // Ochrona przed kolizja z glazami i oslonami aktywnej areny (min 28px odstepu)
    let blocked = false;
    for (let c = 0; c < covers.length; c++) {
      const cov = covers[c];
      if (bx + BARREL_CONFIG.WIDTH + 28 > cov.x && bx - 28 < cov.x + (cov.w ?? cov.width ?? 40) &&
          by + h + 28 > cov.y && by - 28 < cov.y + (cov.h ?? cov.height ?? 20)) {
        blocked = true;
        break;
      }
    }
    if (blocked) continue;

    // Ochrona przed wodospadem Wschodniego Klifu (wylacznie gdy aktywna jest ARENA_1)
    if (isA1Active && ARENA_1_WATERFALL &&
        bx + BARREL_CONFIG.WIDTH + 28 > ARENA_1_WATERFALL.x &&
        bx - 28 < ARENA_1_WATERFALL.x + ARENA_1_WATERFALL.w &&
        by + h > ARENA_1_WATERFALL.topY - 40) {
      continue;
    }

    // Ochrona przed punktami spawnu graczy/botow (min 60px)
    const spawns = ARENA_1_CONFIG?.spawns || [];
    for (let s = 0; s < spawns.length; s++) {
      if (Math.hypot(spawns[s].x - def.cx, (spawns[s].y + 70) - baseY) < 60) {
        blocked = true;
        break;
      }
    }
    if (blocked) continue;

    result.push({
      id: def.id,
      type: def.type,
      mountainId: def.mountainId,
      cx: def.cx,
      x: bx,
      y: by,
      angle
    });
  }
  return result;
}

/**
 * Predefiniowane taktyczne punkty spawnu beczek dla każdej areny
 * (Zasada: wąskie gardła, skraje pomostów, miejsca podwyższone - zero losowego chaosu)
 * Arena 5 (Tetris) ma pustą tablicę: beczki pojawiają się tam wyłącznie dynamicznie na klockach wieży!
 */
export const ARENA_BARREL_SPAWNS = {
  // Arena 1 - Gory Alleluja (8 taktycznych kotwic dynamicznie osadzonych na poligonach przy initHazardsForArena)
  'arena-1': [],
  // Arena 2 - Toksyczne Scieki / Sektor X
  'arena-2': [
    { type: 'TOXIC',     x: 750,  y: 922,  id: 'a2_barrel_bastion_a' }, // Bastion Gorny A (Zachod)
    { type: 'TOXIC',     x: 3250, y: 922,  id: 'a2_barrel_bastion_b' }, // Bastion Gorny B (Wschod)
    { type: 'EXPLOSIVE', x: 1740, y: 1282, id: 'a2_barrel_hub_left' },  // Centralny Hub (skraj lewy)
    { type: 'EXPLOSIVE', x: 2260, y: 1282, id: 'a2_barrel_hub_right' }, // Centralny Hub (skraj prawy)
    { type: 'TOXIC',     x: 280,  y: 1722, id: 'a2_barrel_dock_c' }     // Dok Dolny C
  ],
  // Arena 3 - Tajemnicza Dżungla
  // Całkowity zakaz spawnowania w strefie ramp, pali, pylonów, mostu i rzeki (X: 750..3650).
  // Beczki wyłącznie na stałym, płaskim gruncie bazy Alfa (X: 420, 580) i bazy Bravo (X: 3820, 3980).
  'arena-3': [
    { type: 'EXPLOSIVE', x: 420,  y: 1162, id: 'a3_barrel_flat_w1' },  // Płaski grunt zachodni (strefa bazy Alfa)
    { type: 'EXPLOSIVE', x: 580,  y: 1162, id: 'a3_barrel_flat_w2' },  // Płaski grunt zachodni (bezpieczna strefa bazy Alfa)
    { type: 'EXPLOSIVE', x: 3820, y: 1162, id: 'a3_barrel_flat_e1' },  // Płaski grunt wschodni (bezpieczna strefa bazy Bravo)
    { type: 'EXPLOSIVE', x: 3980, y: 1162, id: 'a3_barrel_flat_e2' }   // Płaski grunt wschodni (strefa bazy Bravo)
  ],
  // Arena 5 - Prefabrykator Orbitalny (Tetris): CZYSTY SZYB (Zero stałych platform!)
  'arena-5': [],
  // Arena 4 - Zapora Kanionu (CTF 5v5): symetryczne taktyczne beczki na moscie i dolnych polkach
  'arena-4': [
    { type: 'EXPLOSIVE', x: 1460, y: 682 - 38,  id: 'a4_barrel_bridge_l' },
    { type: 'EXPLOSIVE', x: 2540, y: 682 - 38,  id: 'a4_barrel_bridge_r' },
    { type: 'EXPLOSIVE', x: 1280, y: 1254 - 38, id: 'a4_barrel_ledge_l' },
    { type: 'EXPLOSIVE', x: 2720, y: 1254 - 38, id: 'a4_barrel_ledge_r' }
  ]
};

export function refreshArena1BarrelSpawns() {
  return buildArena1BarrelSpawns(ARENA_BARREL_SPAWNS['arena-1']);
}

export const hazardsState = {
  barrels: [],
  acidPools: [],
  respawnSlots: [],
  airdropTimer: 0,
  currentArenaId: null
};

if (typeof window !== 'undefined') {
  window.hazardsBarrels = hazardsState.barrels;
}

/**
 * Tworzy nową instancję fizycznej beczki
 */
export function createBarrelInstance(spawnDef) {
  const typeDef = BARREL_TYPES[spawnDef.type] || BARREL_TYPES.EXPLOSIVE;
  const instanceId = spawnDef.id || `barrel_${Date.now()}_${Math.floor(Math.random() * 10000)}`;

  return {
    id: instanceId,
    spawnId: spawnDef.id || null,
    type: typeDef.id,
    typeDef: typeDef,
    x: spawnDef.x,
    y: spawnDef.y,
    w: BARREL_CONFIG.WIDTH,
    h: BARREL_CONFIG.HEIGHT,
    vx: 0,
    vy: 0,
    angle: typeof spawnDef.angle === 'number' ? spawnDef.angle : 0,
    rotVel: 0,
    onGround: false,
    hp: typeDef.maxHp,
    maxHp: typeDef.maxHp,
    isDead: false,
    isExploding: false,
    explodeTimer: 0,
    fuseTimer: 0,        // Krótkie syczenie przy zniszczeniu przed detonacją (0.05-0.12s)
    lastAttacker: null,  // Gracz lub bot, który kopnął lub przestrzelił beczkę
    isKicked: false,     // Czy beczka została wykopana jako kinetyczny pocisk
    kickerGraceTimer: 0, // Czas ochronny dla kopiącego gracza
    originX: spawnDef.x,
    originY: spawnDef.y,
    spawnSafeTimer: 30,  // 0.5 s ochrony po spawnie/respawnie (klatki @ 60 Hz)
    spawnFadeTimer: 0,   // Plynne pojawianie po respawnie (klatki @ 60 Hz)
    fallStartY: null,    // Najwyzsze Y podczas biezacego spadku
    peakFallVy: 0,       // Maksymalna predkosc pionowa spadku
    cracked: false,      // Rozszczelniona po srednim upadku (1 strzal detonuje)
    inCoveredTunnel: false,
    respawnSlotIndex: -1
  };
}

if (typeof window !== 'undefined') {
  window.createBarrelInstance = createBarrelInstance;
}

/**
 * Czyści wszystkie aktywne beczki i kałuże
 */
export function resetHazardsState() {
  hazardsState.barrels.length = 0;
  hazardsState.acidPools.length = 0;
  hazardsState.respawnSlots.length = 0;
  hazardsState.airdropTimer = 0;
}
