// =========================================================================
// JS/CTF/STATE.JS - STAN TRYBU CAPTURE THE FLAG (PRZECHWYC FLAGE) 5v5
// Czysty modul lisciowy (0 importow). ZERO export let, ZERO EMOJIS.
// =========================================================================

export const CTF_SCORE_LIMIT = 10;
export const CTF_RETURN_TIMEOUT = 15.0;
export const CTF_PICKUP_RADIUS = 40;
export const CTF_CAPTURE_RADIUS = 48;
export const CTF_DROP_REGRAB_COOLDOWN = 0.45;
export const CTF_MATCH_PARTICIPANTS = 10; // 5v5 (5 Niebieskich vs 5 Czerwonych)
export const CTF_CARRIER_FUEL_REGEN_MULT = 0.75; // -25% regeneracji paliwa z flaga

export const CTF_FLAG_STATES = Object.freeze({
  AT_BASE: 'at_base',
  CARRIED: 'carried',
  DROPPED: 'dropped'
});

/**
 * Bazowe, bezpieczne pozycje baz flag dla wszystkich aktywnych aren.
 * Przy starcie meczu kazda baza jest dodatkowo dociskana do realnej powierzchni podloza/platformy.
 */
export const CTF_ARENA_BASES = Object.freeze({
  ARENA_1: Object.freeze({
    blue: Object.freeze({ x: 1040, y: 1960 }),
    red: Object.freeze({ x: 2780, y: 2040 })
  }),
  ARENA_2: Object.freeze({
    blue: Object.freeze({ x: 260, y: 240 }),
    red: Object.freeze({ x: 3520, y: 740 })
  }),
  ARENA_3: Object.freeze({
    blue: Object.freeze({ x: 420, y: 1200 }),
    red: Object.freeze({ x: 3980, y: 1200 })
  }),
  ARENA_4: Object.freeze({
    blue: Object.freeze({ x: 1520, y: 1286 }),
    red: Object.freeze({ x: 3825, y: 1178 })
  }),
  ARENA_5: Object.freeze({
    blue: Object.freeze({ x: 220, y: 1200 }),
    red: Object.freeze({ x: 1380, y: 1200 })
  })
});

function createFlagSlot(key, team) {
  return {
    key,               // 'blue' | 'red'
    team,              // 'CYAN' | 'ORANGE'
    state: CTF_FLAG_STATES.AT_BASE,
    baseX: 400,
    baseY: 1200,
    x: 400,
    y: 1200,
    vx: 0,
    vy: 0,
    grounded: true,
    carrierId: null,
    carrierRef: null,
    returnTimer: 0,
    dropCooldown: 0,
    droppedById: null,
    animTime: 0
  };
}

export const ctfState = {
  active: false,
  arenaKey: 'ARENA_2',
  scoreLimit: CTF_SCORE_LIMIT,
  scores: {
    CYAN: 0,
    ORANGE: 0
  },
  flags: {
    blue: createFlagSlot('blue', 'CYAN'),
    red: createFlagSlot('red', 'ORANGE')
  },
  botRoles: {},
  roleRefreshTimer: 0,
  syncTimer: 0,
  dirtySync: false,
  animTime: 0,
  mobileDropBtn: {
    visible: false,
    x: 0,
    y: 0,
    w: 0,
    h: 0
  }
};

export function normalizeCtfArenaKey(arenaId) {
  const s = String(arenaId || 'ARENA_2').trim().toUpperCase();
  if (s.includes('ARENA_1') || s === 'ARENA-1' || s === '1' || s.includes('HALLELUJAH') || s.includes('ALLELUJA')) return 'ARENA_1';
  if (s.includes('ARENA_3') || s === 'ARENA-3' || s === '3' || s.includes('JUNGLE') || s.includes('FOUNDRY')) return 'ARENA_3';
  if (s.includes('ARENA_4') || s === 'ARENA-4' || s === '4' || s.includes('ARENA_6') || s === 'ARENA-6' || s === '6' || s.includes('ORBITAL_BELT') || s.includes('PAS_ORBITALNY') || s.includes('CANYON') || s.includes('ZAPORA') || s.includes('WRECK') || s.includes('WRAK')) return 'ARENA_4';
  if (s.includes('ARENA_5') || s === 'ARENA-5' || s === '5' || s.includes('PREFAB') || s.includes('TOWER')) return 'ARENA_5';
  return 'ARENA_2';
}

export function getCtfBaseDefaults(arenaId) {
  const key = normalizeCtfArenaKey(arenaId);
  return CTF_ARENA_BASES[key] || CTF_ARENA_BASES.ARENA_2;
}

export function getTeamFlagKey(team) {
  return (team === 'ORANGE') ? 'red' : 'blue';
}

export function getEnemyFlagKey(team) {
  return (team === 'ORANGE') ? 'blue' : 'red';
}

export function getCombatantCtfId(entity) {
  if (!entity) return null;
  if (entity.peerId) return String(entity.peerId);
  if (entity.id) return String(entity.id);
  if (!entity.isBot && !entity.isRemote) return 'player';
  return entity.name ? String(entity.name) : null;
}

export function isEntityCarryingFlag(entity) {
  if (!entity || !ctfState.active) return false;
  if (entity.carryingFlagTeam === 'CYAN' || entity.carryingFlagTeam === 'ORANGE') return true;
  const cid = getCombatantCtfId(entity);
  if (!cid) return false;
  return (
    (ctfState.flags.blue.state === CTF_FLAG_STATES.CARRIED && (ctfState.flags.blue.carrierRef === entity || ctfState.flags.blue.carrierId === cid)) ||
    (ctfState.flags.red.state === CTF_FLAG_STATES.CARRIED && (ctfState.flags.red.carrierRef === entity || ctfState.flags.red.carrierId === cid))
  );
}

export function getCarriedFlagForEntity(entity) {
  if (!entity || !ctfState.active) return null;
  const cid = getCombatantCtfId(entity);
  const fBlue = ctfState.flags.blue;
  if (fBlue.state === CTF_FLAG_STATES.CARRIED && (fBlue.carrierRef === entity || (cid && fBlue.carrierId === cid))) {
    return fBlue;
  }
  const fRed = ctfState.flags.red;
  if (fRed.state === CTF_FLAG_STATES.CARRIED && (fRed.carrierRef === entity || (cid && fRed.carrierId === cid))) {
    return fRed;
  }
  return null;
}

export function resetCtfState(arenaId = 'ARENA_2') {
  const key = normalizeCtfArenaKey(arenaId);
  const bases = getCtfBaseDefaults(key);
  ctfState.active = false;
  ctfState.arenaKey = key;
  ctfState.scoreLimit = CTF_SCORE_LIMIT;
  ctfState.scores.CYAN = 0;
  ctfState.scores.ORANGE = 0;
  ctfState.roleRefreshTimer = 0;
  ctfState.syncTimer = 0;
  ctfState.dirtySync = false;
  ctfState.animTime = 0;
  ctfState.mobileDropBtn.visible = false;

  const keys = Object.keys(ctfState.botRoles);
  for (let i = 0; i < keys.length; i++) {
    delete ctfState.botRoles[keys[i]];
  }

  const fb = ctfState.flags.blue;
  fb.state = CTF_FLAG_STATES.AT_BASE;
  fb.baseX = bases.blue.x;
  fb.baseY = bases.blue.y;
  fb.x = bases.blue.x;
  fb.y = bases.blue.y;
  fb.vx = 0;
  fb.vy = 0;
  fb.grounded = true;
  fb.carrierId = null;
  fb.carrierRef = null;
  fb.returnTimer = 0;
  fb.dropCooldown = 0;
  fb.droppedById = null;

  const fr = ctfState.flags.red;
  fr.state = CTF_FLAG_STATES.AT_BASE;
  fr.baseX = bases.red.x;
  fr.baseY = bases.red.y;
  fr.x = bases.red.x;
  fr.y = bases.red.y;
  fr.vx = 0;
  fr.vy = 0;
  fr.grounded = true;
  fr.carrierId = null;
  fr.carrierRef = null;
  fr.returnTimer = 0;
  fr.dropCooldown = 0;
  fr.droppedById = null;
}

if (typeof window !== 'undefined') {
  window.ctfState = ctfState;
}
