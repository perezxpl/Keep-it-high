// =========================================================================
// DEV/BOTBLACKBOX.JS - BEZALOKACYJNY REJESTRATOR ZACIĘĆ BOTÓW (BOT BLACKBOX)
// Read-only diagnostyka: WALL_PUSH, OSCILLATION, STALL_LOOP.
// ZERO importów (brak cykli modułów), ZERO kosztu przy OFF, ZERO alokacji
// w gorącej pętli przy ON. Stringi tworzone wyłącznie przy generowaniu raportu.
// =========================================================================

const STORAGE_KEY = 'madops_dev_bot_blackbox';

const MAX_BOTS = 12;
const WIN_LEN = 150;        // ~2.5s @ 60Hz
const SAMPLE_STRIDE = 6;    // co 6 klatek -> 25 próbek (x, y)
const SAMPLE_CAP = 25;
const MAX_INCIDENTS = 32;
const TRAIL_CAP = 6;
const TRAIL_INTERVAL = 30;  // ~0.5s
const CONSOLIDATE_DIST = 180;
const CONSOLIDATE_GAP_FRAMES = 240; // 4.0s

const TYPE_NONE = 0;
const TYPE_WALL_PUSH = 1;
const TYPE_OSCILLATION = 2;
const TYPE_STALL_LOOP = 3;

const TYPE_NAMES = ['NONE', 'WALL_PUSH', 'OSCILLATION', 'STALL_LOOP'];
const STATE_NAMES = ['IDLE', 'PATROL', 'ENGAGE', 'FLANK', 'RECOVER', 'EVADE_HAZARD', 'LOOT', 'TAKE_COVER', 'RETREAT', 'OTHER'];
const MODE_NAMES = ['NONE', 'PATROL', 'PURSUIT', 'FIRE_ESCAPE'];
const EDGE_NAMES = ['WALK', 'DROP', 'JUMP', 'FLY'];

// Bitmaski dla flagsBuf (Uint8Array)
const F_LEFT = 1;
const F_RIGHT = 2;
const F_UP = 4;
const F_DOWN = 8;
const F_LOS = 16;
const F_GROUND = 32;
const F_NAV_ACT = 64;
const F_OV_BLK = 128;

// Bitmaski dla flags2Buf (Uint8Array)
const G_OV_TMR = 1;
const G_FUEL_RST = 2;
const G_UNSTUCK = 4;
const G_DIR_FLIP = 8;
const G_WP_FLIP = 16;
const G_STATE_FLIP = 32;
const G_NAV_FLIP = 64;

function readInitialEnabled() {
  try {
    if (typeof localStorage !== 'undefined' && localStorage && typeof localStorage.getItem === 'function') {
      return localStorage.getItem(STORAGE_KEY) === '1';
    }
  } catch (_) {}
  return false;
}

function encodeState(s) {
  switch (s) {
    case 'IDLE': return 0;
    case 'PATROL': return 1;
    case 'ENGAGE': return 2;
    case 'FLANK': return 3;
    case 'RECOVER': return 4;
    case 'EVADE_HAZARD': return 5;
    case 'LOOT': return 6;
    case 'TAKE_COVER': return 7;
    case 'RETREAT': return 8;
    default: return 9;
  }
}

function createBotSlot() {
  return {
    active: false,
    botIndex: -1,
    teamCode: 0, // 0=?, 1=C, 2=O
    name: '',

    // Ring buffer flag klatkowych (150 klatek)
    flagsBuf: new Uint8Array(WIN_LEN),
    flags2Buf: new Uint8Array(WIN_LEN),
    winCursor: 0,
    winCount: 0,

    // Running sums dla okna 150 klatek (O(1) per tick)
    sumL: 0, sumR: 0, sumU: 0, sumD: 0,
    sumLos: 0, sumGround: 0, sumNavAct: 0, sumOvBlk: 0,
    sumOvTmr: 0, sumFuelRst: 0, sumUnstuck: 0,
    sumDirFlips: 0, sumWpFlips: 0, sumStateFlips: 0, sumNavFlips: 0,

    // Ring buffer pozycji (25 próbek co 6 klatek)
    posXBuf: new Float32Array(SAMPLE_CAP),
    posYBuf: new Float32Array(SAMPLE_CAP),
    sampleCursor: 0,
    sampleCount: 0,
    sampleTick: 0,

    // Poprzednie wartości do wykrywania flipów
    hasPrev: false,
    prevInputDir: 0,
    prevVxSign: 0,
    prevWpCursor: -1,
    prevStateCode: 0,
    prevNavActive: 0,

    // Aktywne wskaźniki na slot incydentu (-1 = brak)
    lastIncidentIdx: -1,
    lastFrameSeen: -1,

    // Statystyki sumaryczne per bot
    totalFrames: 0,
    incidentFrames: 0,
    countW: 0,
    countO: 0,
    countS: 0,
    maxBansSeen: 0,
    mapMinX: Infinity,
    mapMaxX: -Infinity,
    mapMinY: Infinity,
    mapMaxY: -Infinity
  };
}

function createIncidentSlot() {
  return {
    used: false,
    type: TYPE_NONE,
    botSlotIdx: -1,
    botIndex: -1,
    teamCode: 0,
    botName: '',

    startFrame: 0,
    endFrame: 0,
    durationFrames: 0,

    centerX: 0,
    centerY: 0,
    spanX: 0,
    spanY: 0,
    pathLen: 0,
    netDisp: 0,

    stateCode: 0,
    dirFlips: 0,
    wpFlips: 0,
    stateFlips: 0,
    navFlips: 0,

    navActivePct: 0,
    navMode: 0,
    navEdgeType: -1,
    edgeFrom: -1,
    edgeTo: -1,
    wpCursor: 0,
    wpLen: 0,
    wpX: 0,
    wpY: 0,
    goalX: 0,
    goalY: 0,
    maxBans: 0,
    maxEdgeStall: 0,

    losPct: 0,
    groundPct: 0,
    fuelPct: 0,
    fuelRestPct: 0,
    ovBlockedPct: 0,
    ovTimerPct: 0,
    dropExitDir: 0,
    unstuckPct: 0,

    keyLPct: 0,
    keyRPct: 0,
    keyUPct: 0,
    keyDPct: 0,

    trailX: new Float32Array(TRAIL_CAP),
    trailY: new Float32Array(TRAIL_CAP),
    trailCount: 0,
    lastTrailFrame: -9999
  };
}

const bbState = {
  enabled: readInitialEnabled(),
  arenaId: '',
  startFrame: -1,
  lastFrame: -1,
  recordedFrames: 0,
  incidentCount: 0,
  bots: new Array(MAX_BOTS),
  incidents: new Array(MAX_INCIDENTS)
};

for (let i = 0; i < MAX_BOTS; i++) bbState.bots[i] = createBotSlot();
for (let i = 0; i < MAX_INCIDENTS; i++) bbState.incidents[i] = createIncidentSlot();

function resetBotSlot(slot) {
  slot.active = false;
  slot.botIndex = -1;
  slot.teamCode = 0;
  slot.name = '';
  slot.flagsBuf.fill(0);
  slot.flags2Buf.fill(0);
  slot.winCursor = 0;
  slot.winCount = 0;
  slot.sumL = 0; slot.sumR = 0; slot.sumU = 0; slot.sumD = 0;
  slot.sumLos = 0; slot.sumGround = 0; slot.sumNavAct = 0; slot.sumOvBlk = 0;
  slot.sumOvTmr = 0; slot.sumFuelRst = 0; slot.sumUnstuck = 0;
  slot.sumDirFlips = 0; slot.sumWpFlips = 0; slot.sumStateFlips = 0; slot.sumNavFlips = 0;
  slot.posXBuf.fill(0);
  slot.posYBuf.fill(0);
  slot.sampleCursor = 0;
  slot.sampleCount = 0;
  slot.sampleTick = 0;
  slot.hasPrev = false;
  slot.prevInputDir = 0;
  slot.prevVxSign = 0;
  slot.prevWpCursor = -1;
  slot.prevStateCode = 0;
  slot.prevNavActive = 0;
  slot.lastIncidentIdx = -1;
  slot.lastFrameSeen = -1;
  slot.totalFrames = 0;
  slot.incidentFrames = 0;
  slot.countW = 0;
  slot.countO = 0;
  slot.countS = 0;
  slot.maxBansSeen = 0;
  slot.mapMinX = Infinity;
  slot.mapMaxX = -Infinity;
  slot.mapMinY = Infinity;
  slot.mapMaxY = -Infinity;
}

function resetIncidentSlot(inc) {
  inc.used = false;
  inc.type = TYPE_NONE;
  inc.botSlotIdx = -1;
  inc.botIndex = -1;
  inc.teamCode = 0;
  inc.botName = '';
  inc.startFrame = 0;
  inc.endFrame = 0;
  inc.durationFrames = 0;
  inc.centerX = 0; inc.centerY = 0;
  inc.spanX = 0; inc.spanY = 0;
  inc.pathLen = 0; inc.netDisp = 0;
  inc.stateCode = 0;
  inc.dirFlips = 0; inc.wpFlips = 0; inc.stateFlips = 0; inc.navFlips = 0;
  inc.navActivePct = 0; inc.navMode = 0; inc.navEdgeType = -1;
  inc.edgeFrom = -1; inc.edgeTo = -1;
  inc.wpCursor = 0; inc.wpLen = 0;
  inc.wpX = 0; inc.wpY = 0;
  inc.goalX = 0; inc.goalY = 0;
  inc.maxBans = 0; inc.maxEdgeStall = 0;
  inc.losPct = 0; inc.groundPct = 0; inc.fuelPct = 0; inc.fuelRestPct = 0;
  inc.ovBlockedPct = 0; inc.ovTimerPct = 0; inc.dropExitDir = 0; inc.unstuckPct = 0;
  inc.keyLPct = 0; inc.keyRPct = 0; inc.keyUPct = 0; inc.keyDPct = 0;
  inc.trailCount = 0;
  inc.lastTrailFrame = -9999;
}

export function isBotBlackboxEnabled() {
  return bbState.enabled;
}

export function setBotBlackboxEnabled(val) {
  const nextVal = Boolean(val);
  bbState.enabled = nextVal;
  try {
    if (typeof localStorage !== 'undefined' && localStorage && typeof localStorage.setItem === 'function') {
      localStorage.setItem(STORAGE_KEY, nextVal ? '1' : '0');
    }
  } catch (_) {}
  if (typeof window !== 'undefined' && typeof window.syncDevBotBlackboxButtonUI === 'function') {
    window.syncDevBotBlackboxButtonUI();
  }
  return nextVal;
}

export function toggleBotBlackbox() {
  return setBotBlackboxEnabled(!bbState.enabled);
}

export function resetBotBlackbox() {
  bbState.startFrame = -1;
  bbState.lastFrame = -1;
  bbState.recordedFrames = 0;
  bbState.incidentCount = 0;
  for (let i = 0; i < MAX_BOTS; i++) resetBotSlot(bbState.bots[i]);
  for (let i = 0; i < MAX_INCIDENTS; i++) resetIncidentSlot(bbState.incidents[i]);
  if (typeof window !== 'undefined' && typeof window.syncDevBotBlackboxButtonUI === 'function') {
    window.syncDevBotBlackboxButtonUI();
  }
}

export function getBotBlackboxStats() {
  let activeInc = 0;
  let w = 0, o = 0, s = 0;
  for (let i = 0; i < MAX_INCIDENTS; i++) {
    const inc = bbState.incidents[i];
    if (!inc.used) continue;
    activeInc++;
    if (inc.type === TYPE_WALL_PUSH) w++;
    else if (inc.type === TYPE_OSCILLATION) o++;
    else if (inc.type === TYPE_STALL_LOOP) s++;
  }
  return {
    enabled: bbState.enabled,
    arenaId: bbState.arenaId,
    recordedFrames: bbState.recordedFrames,
    incidentCount: activeInc,
    wallPush: w,
    oscillation: o,
    stallLoop: s
  };
}

function getOrAllocBotSlot(bot) {
  const bIdx = (typeof bot.botIndex === 'number' && Number.isFinite(bot.botIndex)) ? (bot.botIndex | 0) : -1;
  if (bIdx >= 0 && bIdx < MAX_BOTS) {
    const slot = bbState.bots[bIdx];
    if (!slot.active || slot.botIndex === bIdx) {
      if (!slot.active) {
        slot.active = true;
        slot.botIndex = bIdx;
      }
      return bIdx;
    }
  }
  for (let i = 0; i < MAX_BOTS; i++) {
    const s = bbState.bots[i];
    if (s.active && s.botIndex === bIdx) return i;
  }
  for (let i = 0; i < MAX_BOTS; i++) {
    const s = bbState.bots[i];
    if (!s.active) {
      s.active = true;
      s.botIndex = bIdx;
      return i;
    }
  }
  return -1;
}

function countActiveBans(brain, frameCounter) {
  const until = brain.navBanUntil;
  if (!until || !until.length) return 0;
  const fc = frameCounter | 0;
  let cnt = 0;
  for (let i = 0; i < until.length; i++) {
    if ((until[i] | 0) > fc) cnt++;
  }
  return cnt;
}

function allocateIncidentSlot(newDuration) {
  for (let i = 0; i < MAX_INCIDENTS; i++) {
    if (!bbState.incidents[i].used) return i;
  }
  // Nadpisz najkrótszy istniejący incydent
  let weakestIdx = 0;
  let weakestDur = bbState.incidents[0].durationFrames;
  for (let i = 1; i < MAX_INCIDENTS; i++) {
    const d = bbState.incidents[i].durationFrames;
    if (d < weakestDur) {
      weakestDur = d;
      weakestIdx = i;
    }
  }
  if (newDuration >= weakestDur) {
    return weakestIdx;
  }
  return -1;
}

function appendTrailPoint(inc, x, y, frame) {
  if (frame - inc.lastTrailFrame < TRAIL_INTERVAL && inc.trailCount > 0) return;
  inc.lastTrailFrame = frame;
  if (inc.trailCount < TRAIL_CAP) {
    const idx = inc.trailCount++;
    inc.trailX[idx] = x;
    inc.trailY[idx] = y;
  } else {
    for (let i = 0; i < TRAIL_CAP - 1; i++) {
      inc.trailX[i] = inc.trailX[i + 1];
      inc.trailY[i] = inc.trailY[i + 1];
    }
    inc.trailX[TRAIL_CAP - 1] = x;
    inc.trailY[TRAIL_CAP - 1] = y;
  }
}

function safeNum(v, fallback) {
  return (typeof v === 'number' && Number.isFinite(v)) ? v : fallback;
}

/**
 * Bezalokacyjny zapis jednej klatki żywego bota.
 * Wywoływane z js/bot.js; natychmiastowy powrót gdy OFF.
 */
export function recordBotBlackboxTick(bot, brain, bKeys, arenaId, frameCounter) {
  if (!bbState.enabled) return;
  if (!bot || !brain || !bKeys || bot.isDead) return;

  const fc = (typeof frameCounter === 'number' && Number.isFinite(frameCounter)) ? (frameCounter | 0) : (bbState.lastFrame + 1);
  const aId = (typeof arenaId === 'string') ? arenaId : '';

  // Auto-reset przy zmianie areny lub cofnięciu licznika czasu rundy
  if (aId && bbState.arenaId && aId !== bbState.arenaId) {
    resetBotBlackbox();
  } else if (bbState.lastFrame >= 0 && fc < bbState.lastFrame - 30) {
    resetBotBlackbox();
  }
  if (aId) bbState.arenaId = aId;
  if (bbState.startFrame < 0) bbState.startFrame = fc;
  if (fc !== bbState.lastFrame) {
    bbState.lastFrame = fc;
    bbState.recordedFrames++;
  }

  const slotIdx = getOrAllocBotSlot(bot);
  if (slotIdx < 0) return;
  const s = bbState.bots[slotIdx];

  // Unikaj podwójnego zliczania w tej samej klatce dla tego samego bota
  if (s.lastFrameSeen === fc) return;
  s.lastFrameSeen = fc;
  s.totalFrames++;

  const tStr = bot.team;
  s.teamCode = tStr === 'CYAN' ? 1 : (tStr === 'ORANGE' ? 2 : 0);
  if (bot.name && !s.name) s.name = bot.name;

  const bx = safeNum(bot.x, 0);
  const by = safeNum(bot.y, 0);
  const vx = safeNum(bot.vx, 0);

  if (bx < s.mapMinX) s.mapMinX = bx;
  if (bx > s.mapMaxX) s.mapMaxX = bx;
  if (by < s.mapMinY) s.mapMinY = by;
  if (by > s.mapMaxY) s.mapMaxY = by;

  // Wyliczenie bitów dla bieżącej klatki
  const kL = bKeys.left ? 1 : 0;
  const kR = bKeys.right ? 1 : 0;
  const kU = bKeys.up ? 1 : 0;
  const kD = bKeys.down ? 1 : 0;
  const hasLos = brain.hasLos ? 1 : 0;
  const onGround = bot.onGround ? 1 : 0;
  const navActive = brain.navActive ? 1 : 0;
  const ovBlocked = brain.overheadBlocked ? 1 : 0;
  const ovTimer = (safeNum(brain.navOvTimer, 0) > 0) ? 1 : 0;
  const fuelRest = brain.navFuelRest ? 1 : 0;
  const unstuck = (
    safeNum(brain.unstuckActionTimer, 0) > 0 ||
    !!brain.verticalEscapeActive ||
    safeNum(brain.borderBounceTimer, 0) > 0
  ) ? 1 : 0;

  const inputDir = kR ? 1 : (kL ? -1 : 0);
  const vxSign = vx > 0.35 ? 1 : (vx < -0.35 ? -1 : 0);
  const wpCursor = safeNum(brain.navPathCursor, -1) | 0;
  const stateCode = encodeState(brain.state);

  let dirFlip = 0;
  let wpFlip = 0;
  let stateFlip = 0;
  let navFlip = 0;
  if (s.hasPrev) {
    if ((inputDir !== 0 && s.prevInputDir !== 0 && inputDir !== s.prevInputDir) ||
        (vxSign !== 0 && s.prevVxSign !== 0 && vxSign !== s.prevVxSign)) {
      dirFlip = 1;
    }
    if (wpCursor !== s.prevWpCursor && s.prevWpCursor >= 0 && wpCursor >= 0) {
      wpFlip = 1;
    }
    if (stateCode !== s.prevStateCode) stateFlip = 1;
    if (navActive !== s.prevNavActive) navFlip = 1;
  } else {
    s.hasPrev = true;
  }
  s.prevInputDir = inputDir !== 0 ? inputDir : s.prevInputDir;
  s.prevVxSign = vxSign !== 0 ? vxSign : s.prevVxSign;
  s.prevWpCursor = wpCursor;
  s.prevStateCode = stateCode;
  s.prevNavActive = navActive;

  const f1 = (kL ? F_LEFT : 0) | (kR ? F_RIGHT : 0) | (kU ? F_UP : 0) | (kD ? F_DOWN : 0) |
             (hasLos ? F_LOS : 0) | (onGround ? F_GROUND : 0) | (navActive ? F_NAV_ACT : 0) | (ovBlocked ? F_OV_BLK : 0);
  const f2 = (ovTimer ? G_OV_TMR : 0) | (fuelRest ? G_FUEL_RST : 0) | (unstuck ? G_UNSTUCK : 0) |
             (dirFlip ? G_DIR_FLIP : 0) | (wpFlip ? G_WP_FLIP : 0) | (stateFlip ? G_STATE_FLIP : 0) | (navFlip ? G_NAV_FLIP : 0);

  // Odejmij usuwaną próbkę z okna jeśli bufor jest pełny
  const wc = s.winCursor;
  if (s.winCount === WIN_LEN) {
    const o1 = s.flagsBuf[wc];
    const o2 = s.flags2Buf[wc];
    if (o1 & F_LEFT) s.sumL--;
    if (o1 & F_RIGHT) s.sumR--;
    if (o1 & F_UP) s.sumU--;
    if (o1 & F_DOWN) s.sumD--;
    if (o1 & F_LOS) s.sumLos--;
    if (o1 & F_GROUND) s.sumGround--;
    if (o1 & F_NAV_ACT) s.sumNavAct--;
    if (o1 & F_OV_BLK) s.sumOvBlk--;
    if (o2 & G_OV_TMR) s.sumOvTmr--;
    if (o2 & G_FUEL_RST) s.sumFuelRst--;
    if (o2 & G_UNSTUCK) s.sumUnstuck--;
    if (o2 & G_DIR_FLIP) s.sumDirFlips--;
    if (o2 & G_WP_FLIP) s.sumWpFlips--;
    if (o2 & G_STATE_FLIP) s.sumStateFlips--;
    if (o2 & G_NAV_FLIP) s.sumNavFlips--;
  } else {
    s.winCount++;
  }

  s.flagsBuf[wc] = f1;
  s.flags2Buf[wc] = f2;
  if (kL) s.sumL++;
  if (kR) s.sumR++;
  if (kU) s.sumU++;
  if (kD) s.sumD++;
  if (hasLos) s.sumLos++;
  if (onGround) s.sumGround++;
  if (navActive) s.sumNavAct++;
  if (ovBlocked) s.sumOvBlk++;
  if (ovTimer) s.sumOvTmr++;
  if (fuelRest) s.sumFuelRst++;
  if (unstuck) s.sumUnstuck++;
  if (dirFlip) s.sumDirFlips++;
  if (wpFlip) s.sumWpFlips++;
  if (stateFlip) s.sumStateFlips++;
  if (navFlip) s.sumNavFlips++;

  s.winCursor = wc + 1;
  if (s.winCursor >= WIN_LEN) s.winCursor = 0;

  // Próbkowanie pozycji co SAMPLE_STRIDE klatek
  if (s.sampleTick === 0) {
    s.posXBuf[s.sampleCursor] = bx;
    s.posYBuf[s.sampleCursor] = by;
    s.sampleCursor++;
    if (s.sampleCursor >= SAMPLE_CAP) s.sampleCursor = 0;
    if (s.sampleCount < SAMPLE_CAP) s.sampleCount++;
  }
  s.sampleTick++;
  if (s.sampleTick >= SAMPLE_STRIDE) s.sampleTick = 0;

  const activeBans = countActiveBans(brain, fc);
  if (activeBans > s.maxBansSeen) s.maxBansSeen = activeBans;

  // Minimalna liczba klatek zanim zaczniemy oceniać okno
  const cnt = s.winCount;
  if (cnt < 90 || s.sampleCount < 8) return;

  // Oblicz bounding box, pathLen i netDisp po próbkach pozycji (zero alokacji)
  const sc = s.sampleCount;
  const startIdx = (s.sampleCount === SAMPLE_CAP) ? s.sampleCursor : 0;
  let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
  let pathLen = 0;
  let prevSX = 0, prevSY = 0;
  let firstSX = 0, firstSY = 0, lastSX = 0, lastSY = 0;

  for (let i = 0; i < sc; i++) {
    let idx = startIdx + i;
    if (idx >= SAMPLE_CAP) idx -= SAMPLE_CAP;
    const px = s.posXBuf[idx];
    const py = s.posYBuf[idx];
    if (px < minX) minX = px;
    if (px > maxX) maxX = px;
    if (py < minY) minY = py;
    if (py > maxY) maxY = py;
    if (i === 0) {
      firstSX = px; firstSY = py;
    } else {
      const dx = px - prevSX;
      const dy = py - prevSY;
      pathLen += Math.sqrt(dx * dx + dy * dy);
    }
    prevSX = px; prevSY = py;
    lastSX = px; lastSY = py;
  }

  const spanX = maxX - minX;
  const spanY = maxY - minY;
  const ndx = lastSX - firstSX;
  const ndy = lastSY - firstSY;
  const netDisp = Math.sqrt(ndx * ndx + ndy * ndy);
  const losPct = (s.sumLos * 100) / cnt;
  const edgeStall = safeNum(brain.navEdgeStallFrames, 0) | 0;

  // Detekcja typów incydentów (kolejność priorytetów)
  let detectedType = TYPE_NONE;
  const holdL = (s.sumL * 100) / cnt;
  const holdR = (s.sumR * 100) / cnt;
  const fuelRestPctWin = (s.sumFuelRst * 100) / cnt;
  const vertYoYo = (cnt >= 120 && losPct < 40 && fuelRestPctWin < 50 && spanX < 180 && spanY >= 140 && netDisp < 140 && pathLen >= 350);

  if ((holdL >= 75 || holdR >= 75) && spanX < 32 && spanY < 55 && losPct < 40) {
    detectedType = TYPE_WALL_PUSH;
  } else if (losPct < 50 && spanX < 180 && spanY < 180 && netDisp < 120 &&
             (edgeStall >= 75 || activeBans >= 2 || (!navActive && spanX < 100 && spanY < 100 && cnt >= 120))) {
    detectedType = TYPE_STALL_LOOP;
  } else if (vertYoYo || (cnt >= 120 && spanX < 140 && spanY < 140 && netDisp < 85 && losPct < 50 &&
             (pathLen >= 130 || s.sumDirFlips >= 4 || s.sumWpFlips >= 3 || s.sumStateFlips >= 3))) {
    detectedType = TYPE_OSCILLATION;
  }

  if (detectedType === TYPE_NONE) return;

  s.incidentFrames++;
  const centerX = (minX + maxX) * 0.5;
  const centerY = (minY + maxY) * 0.5;

  // Konsolidacja z istniejącym incydentem tego samego bota w tym samym rejonie
  let incIdx = s.lastIncidentIdx;
  let inc = (incIdx >= 0 && incIdx < MAX_INCIDENTS) ? bbState.incidents[incIdx] : null;
  const canExtend = (
    inc &&
    inc.used &&
    inc.botSlotIdx === slotIdx &&
    inc.type === detectedType &&
    (fc - inc.endFrame) <= CONSOLIDATE_GAP_FRAMES &&
    Math.abs(inc.centerX - centerX) <= CONSOLIDATE_DIST &&
    Math.abs(inc.centerY - centerY) <= CONSOLIDATE_DIST
  );

  if (!canExtend) {
    incIdx = allocateIncidentSlot(cnt);
    if (incIdx < 0) return;
    inc = bbState.incidents[incIdx];
    const wasUsed = inc.used;
    resetIncidentSlot(inc);
    inc.used = true;
    inc.type = detectedType;
    inc.botSlotIdx = slotIdx;
    inc.botIndex = s.botIndex;
    inc.teamCode = s.teamCode;
    inc.botName = s.name;
    inc.startFrame = fc - cnt;
    if (inc.startFrame < bbState.startFrame) inc.startFrame = bbState.startFrame;
    inc.endFrame = fc;
    inc.durationFrames = fc - inc.startFrame;
    if (!wasUsed) bbState.incidentCount++;
    if (detectedType === TYPE_WALL_PUSH) s.countW++;
    else if (detectedType === TYPE_OSCILLATION) s.countO++;
    else if (detectedType === TYPE_STALL_LOOP) s.countS++;
    s.lastIncidentIdx = incIdx;
  } else {
    inc.endFrame = fc;
    inc.durationFrames = inc.endFrame - inc.startFrame;
  }

  // Aktualizacja metryk i snapshotu
  inc.centerX = centerX;
  inc.centerY = centerY;
  inc.spanX = spanX;
  inc.spanY = spanY;
  inc.pathLen = pathLen;
  inc.netDisp = netDisp;

  inc.stateCode = stateCode;
  if (s.sumDirFlips > inc.dirFlips) inc.dirFlips = s.sumDirFlips;
  if (s.sumWpFlips > inc.wpFlips) inc.wpFlips = s.sumWpFlips;
  if (s.sumStateFlips > inc.stateFlips) inc.stateFlips = s.sumStateFlips;
  if (s.sumNavFlips > inc.navFlips) inc.navFlips = s.sumNavFlips;

  inc.navActivePct = Math.round((s.sumNavAct * 100) / cnt);
  inc.navMode = safeNum(brain.navMode, 0) | 0;
  inc.navEdgeType = safeNum(brain.navEdgeType, -1) | 0;
  inc.edgeFrom = safeNum(brain.navEdgeStallFrom, -1) | 0;
  inc.edgeTo = safeNum(brain.navEdgeStallTo, -1) | 0;
  inc.wpCursor = wpCursor >= 0 ? wpCursor : 0;
  inc.wpLen = safeNum(brain.navPathLen, 0) | 0;
  inc.wpX = safeNum(brain.navWaypointX, bx);
  inc.wpY = safeNum(brain.navWaypointY, by);
  inc.goalX = safeNum(brain.navGoalX, bx);
  inc.goalY = safeNum(brain.navGoalY, by);
  if (activeBans > inc.maxBans) inc.maxBans = activeBans;
  if (edgeStall > inc.maxEdgeStall) inc.maxEdgeStall = edgeStall;

  const jetMax = safeNum(bot.jetMax, 144);
  const jetFuel = safeNum(bot.jetFuel, 0);
  inc.losPct = Math.round(losPct);
  inc.groundPct = Math.round((s.sumGround * 100) / cnt);
  inc.fuelPct = jetMax > 0 ? Math.max(0, Math.min(100, Math.round((jetFuel * 100) / jetMax))) : 0;
  inc.fuelRestPct = Math.round((s.sumFuelRst * 100) / cnt);
  inc.ovBlockedPct = Math.round((s.sumOvBlk * 100) / cnt);
  inc.ovTimerPct = Math.round((s.sumOvTmr * 100) / cnt);
  inc.dropExitDir = safeNum(brain.navDropExitDir, 0) | 0;
  inc.unstuckPct = Math.round((s.sumUnstuck * 100) / cnt);

  inc.keyLPct = Math.round(holdL);
  inc.keyRPct = Math.round(holdR);
  inc.keyUPct = Math.round((s.sumU * 100) / cnt);
  inc.keyDPct = Math.round((s.sumD * 100) / cnt);

  appendTrailPoint(inc, bx, by, fc);
}

function formatTeamTag(teamCode) {
  if (teamCode === 1) return 'C';
  if (teamCode === 2) return 'O';
  return '-';
}

function formatSec(frames, baseFrame) {
  const rel = Math.max(0, frames - baseFrame);
  return (rel / 60).toFixed(1);
}

/**
 * Generuje tekstowy raport diagnostyczny (alokacje stringów tylko tutaj).
 */
export function buildBotBlackboxReport() {
  const nowStr = new Date().toLocaleString('pl-PL');
  const arena = bbState.arenaId || ((typeof window !== 'undefined' && window.activeArenaId) ? window.activeArenaId : 'unknown');
  const baseF = bbState.startFrame >= 0 ? bbState.startFrame : 0;
  const durSec = (bbState.recordedFrames / 60).toFixed(1);

  const used = [];
  let totalW = 0, totalO = 0, totalS = 0;
  for (let i = 0; i < MAX_INCIDENTS; i++) {
    const inc = bbState.incidents[i];
    if (!inc.used) continue;
    used.push(inc);
    if (inc.type === TYPE_WALL_PUSH) totalW++;
    else if (inc.type === TYPE_OSCILLATION) totalO++;
    else if (inc.type === TYPE_STALL_LOOP) totalS++;
  }
  used.sort((a, b) => b.durationFrames - a.durationFrames);

  const lines = [];
  lines.push('========================================================================');
  lines.push('RAPORT DIAGNOSTYKI AI // KEEP-IT-HIGH (BOT BLACKBOX)');
  lines.push('========================================================================');
  lines.push(`Data testu: ${nowStr}`);
  lines.push(`Aktywna arena: ${arena}`);
  lines.push(`Czas zapisu: ${durSec}s (${bbState.recordedFrames} klatek)`);
  lines.push(`Incydenty: ${used.length} (WALL_PUSH=${totalW}, OSCILLATION=${totalO}, STALL_LOOP=${totalS})`);
  lines.push('');

  lines.push('------------------------------------------------------------------------');
  lines.push('PODSUMOWANIE PER BOT:');
  lines.push('------------------------------------------------------------------------');
  let activeBots = 0;
  for (let i = 0; i < MAX_BOTS; i++) {
    const s = bbState.bots[i];
    if (!s.active || s.totalFrames === 0) continue;
    activeBots++;
    const pct = ((s.incidentFrames * 100) / s.totalFrames).toFixed(1);
    const idLabel = `B${s.botIndex >= 0 ? s.botIndex + 1 : i + 1}/${formatTeamTag(s.teamCode)}`;
    const nameStr = s.name ? ` (${s.name})` : '';
    const mapSpanX = Number.isFinite(s.mapMaxX - s.mapMinX) ? Math.round(s.mapMaxX - s.mapMinX) : 0;
    const mapSpanY = Number.isFinite(s.mapMaxY - s.mapMinY) ? Math.round(s.mapMaxY - s.mapMinY) : 0;
    lines.push(`${idLabel}${nameStr} | incydent=${pct}% | W/O/S=${s.countW}/${s.countO}/${s.countS} | maxBans=${s.maxBansSeen} | mapSpan=${mapSpanX}x${mapSpanY}px`);
  }
  if (activeBots === 0) {
    lines.push('(Brak zarejestrowanych klatek botow. Wlacz BOT BLACKBOX przed meczem.)');
  }
  lines.push('');

  if (used.length === 0) {
    lines.push('[STATUS]: BRAK ZAREJESTROWANYCH ZACIĘĆ BOTOW.');
  } else {
    lines.push('------------------------------------------------------------------------');
    lines.push('TOP 15 NAJCIEZSZYCH INCYDENTOW (SORTOWANE WG CZASU TRWANIA):');
    lines.push('------------------------------------------------------------------------');
    const limit = Math.min(15, used.length);
    for (let i = 0; i < limit; i++) {
      const inc = used[i];
      const tName = TYPE_NAMES[inc.type] || 'UNKNOWN';
      const sName = STATE_NAMES[inc.stateCode] || 'OTHER';
      const mName = MODE_NAMES[inc.navMode] || 'NONE';
      const eName = (inc.navEdgeType >= 0 && inc.navEdgeType < EDGE_NAMES.length) ? EDGE_NAMES[inc.navEdgeType] : '-';
      const idLabel = `B${inc.botIndex >= 0 ? inc.botIndex + 1 : inc.botSlotIdx + 1}/${formatTeamTag(inc.teamCode)}`;
      const nameStr = inc.botName ? ` (${inc.botName})` : '';
      const dur = (inc.durationFrames / 60).toFixed(1);
      const t0 = formatSec(inc.startFrame, baseF);
      const t1 = formatSec(inc.endFrame, baseF);

      lines.push('');
      lines.push(`[#${i + 1}] Typ: ${tName} | Czas: ${t0}s -> ${t1}s (${dur}s) | Bot: ${idLabel}${nameStr}`);
      lines.push(`     Obszar: srodek (${Math.round(inc.centerX)}, ${Math.round(inc.centerY)}) | Box: ${Math.round(inc.spanX)}x${Math.round(inc.spanY)}px | PathLen: ${Math.round(inc.pathLen)}px | NetDisp: ${Math.round(inc.netDisp)}px`);
      lines.push(`     Stany/Flipy: state=${sName} (flips: state=${inc.stateFlips}, dir=${inc.dirFlips}, wp=${inc.wpFlips}, nav=${inc.navFlips})`);
      const wpShown = inc.wpLen > 0 ? `${Math.min(inc.wpLen, inc.wpCursor + 1)}/${inc.wpLen}` : '-';
      lines.push(`     Nawigacja: navActive=${inc.navActivePct}% | mode=${mName} | edge=${eName} (from=${inc.edgeFrom}->to=${inc.edgeTo}, wp ${wpShown}) | wp=(${Math.round(inc.wpX)},${Math.round(inc.wpY)}) | goal=(${Math.round(inc.goalX)},${Math.round(inc.goalY)}) | bans=${inc.maxBans} | edgeStallMax=${inc.maxEdgeStall}`);
      lines.push(`     Sygnaly: LOS=${inc.losPct}% | ground=${inc.groundPct}% | fuel=${inc.fuelPct}% (rest=${inc.fuelRestPct}%) | ovBlocked=${inc.ovBlockedPct}% | ovTimer=${inc.ovTimerPct}% | dropExit=${inc.dropExitDir} | unstuck=${inc.unstuckPct}%`);
      lines.push(`     Klawisze: L=${inc.keyLPct}% R=${inc.keyRPct}% U=${inc.keyUPct}% D=${inc.keyDPct}%`);

      if (inc.trailCount > 0) {
        const pts = [];
        for (let k = 0; k < inc.trailCount; k++) {
          pts.push(`(${Math.round(inc.trailX[k])},${Math.round(inc.trailY[k])})`);
        }
        lines.push(`     Slad (x,y): ${pts.join('->')}`);
      } else {
        lines.push('     Slad (x,y): -');
      }
    }
  }

  lines.push('');
  lines.push('========================================================================');
  lines.push('KONIEC RAPORTU');
  lines.push('========================================================================');
  return lines.join('\n');
}

function fallbackCopyText(text) {
  if (typeof document === 'undefined') return;
  try {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.style.position = 'fixed';
    ta.style.left = '-9999px';
    ta.style.top = '0';
    ta.style.opacity = '0';
    ta.setAttribute('readonly', '');
    document.body.appendChild(ta);
    ta.focus();
    ta.select();
    ta.setSelectionRange(0, 999999);
    document.execCommand('copy');
    document.body.removeChild(ta);
  } catch (_) {}
}

export function copyBotBlackboxReportToClipboard(btn) {
  const report = buildBotBlackboxReport();
  const onSuccess = () => {
    if (!btn) return;
    const origText = 'KOPIUJ RAPORT BOTOW';
    btn.textContent = 'SKOPIOWANO!';
    btn.style.borderColor = '#22c55e';
    btn.style.color = '#4ade80';
    btn.style.boxShadow = '0 0 12px rgba(34, 197, 94, 0.55)';
    setTimeout(() => {
      if (!btn) return;
      btn.textContent = origText;
      btn.style.borderColor = 'rgba(251, 146, 60, 0.55)';
      btn.style.color = '#fdba74';
      btn.style.boxShadow = '';
    }, 2000);
  };

  if (typeof navigator !== 'undefined' && navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
    navigator.clipboard.writeText(report).then(onSuccess).catch(() => {
      fallbackCopyText(report);
      onSuccess();
    });
  } else {
    fallbackCopyText(report);
    onSuccess();
  }
  return report;
}

if (typeof window !== 'undefined') {
  window.botBlackbox = {
    isBotBlackboxEnabled,
    setBotBlackboxEnabled,
    toggleBotBlackbox,
    resetBotBlackbox,
    buildBotBlackboxReport,
    getBotBlackboxStats,
    copyBotBlackboxReportToClipboard
  };
}
