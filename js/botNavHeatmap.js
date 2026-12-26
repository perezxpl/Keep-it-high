// =========================================================================
// BOTNAVHEATMAP.JS - ZERO-ALLOCATION LEARNING NAVGRAPH HEATMAP
// Pure leaf module: 0 imports from js/, 0 cycles, ZERO EMOJIS.
// Tracks deaths, heavy damage (>= 25 HP), and active hazards per node in
// preallocated Float32Array buffers. Provides soft A* traversal penalties
// so bots learn to avoid active death zones and flank via alternate routes.
// =========================================================================

const DECAY_INTERVAL_FRAMES = 30; // ~0.5 s at 60 FPS
const DANGER_DECAY_FACTOR = 0.986; // ~25 s half-life
const COMBAT_DECAY_FACTOR = 0.945; // ~6 s half-life
const MIN_HEAT_EPSILON = 0.005;
const COMBAT_COST_MIX = 0.65;
const MAX_NODE_STATE = 1.0;
const MAX_COST_VALUE = 1.5;
const NEIGHBOR_FALLOFF = 0.45;
const HEAVY_DAMAGE_THRESHOLD = 25;
const DEATH_DANGER_STAMP = 0.75;
const DEATH_COMBAT_STAMP = 0.45;
const DAMAGE_DANGER_STAMP = 0.28;
const DAMAGE_COMBAT_STAMP = 0.30;
const HAZARD_COMBAT_STAMP = 0.22;
const MAX_TRACKED_ENTITIES = 32;

// Tactical role penalty weights (soft cost scaled against world-pixel edge costs)
export const HEATMAP_WEIGHT_FLANK = 560;
export const HEATMAP_WEIGHT_PATROL = 260;
export const HEATMAP_WEIGHT_ENGAGE = 60;

// Preallocated heatmap buffer pool (resized only on arena build / capacity growth)
const _hmState = {
  capacity: 0,
  nodeCount: 0,
  arenaId: '',
  lastTickFrame: -999999,
  lastDecayFrame: -999999,
  lastHazardFrame: -999999,
  hasAnyHeat: false,
  dangerT0: new Float32Array(0),
  dangerT1: new Float32Array(0),
  dangerFFA: new Float32Array(0),
  combatHeat: new Float32Array(0),
  costT0: new Float32Array(0),
  costT1: new Float32Array(0),
  costFFA: new Float32Array(0)
};

// Preallocated entity state tracker (0 object/Map allocations in hot loop)
const _slotRefs = new Array(MAX_TRACKED_ENTITIES);
const _prevHp = new Float32Array(MAX_TRACKED_ENTITIES);
const _prevDead = new Uint8Array(MAX_TRACKED_ENTITIES);
const _slotSeenTick = new Int32Array(MAX_TRACKED_ENTITIES);
let _slotCount = 0;

// Preallocated stats snapshot (read-only consumers)
const _statsScratch = {
  arenaId: '',
  capacity: 0,
  nodeCount: 0,
  hasAnyHeat: false,
  maxCostT0: 0,
  maxCostT1: 0,
  maxCostFFA: 0,
  maxCombat: 0,
  hotNodes: 0
};

function clearEntityTracker() {
  for (let i = 0; i < MAX_TRACKED_ENTITIES; i++) {
    _slotRefs[i] = null;
    _prevHp[i] = 0;
    _prevDead[i] = 0;
    _slotSeenTick[i] = 0;
  }
  _slotCount = 0;
}

function clamp01(v) {
  return v <= 0 ? 0 : (v >= MAX_NODE_STATE ? MAX_NODE_STATE : v);
}

function refreshCostAt(idx) {
  const c = _hmState.combatHeat[idx] * COMBAT_COST_MIX;
  let v0 = _hmState.dangerT0[idx] + c;
  let v1 = _hmState.dangerT1[idx] + c;
  let vf = _hmState.dangerFFA[idx] + c;
  if (v0 > MAX_COST_VALUE) v0 = MAX_COST_VALUE;
  if (v1 > MAX_COST_VALUE) v1 = MAX_COST_VALUE;
  if (vf > MAX_COST_VALUE) vf = MAX_COST_VALUE;
  _hmState.costT0[idx] = v0;
  _hmState.costT1[idx] = v1;
  _hmState.costFFA[idx] = vf;
}

export function ensureHeatmapCapacity(nodeCount) {
  const req = nodeCount > 0 ? (nodeCount | 0) : 0;
  if (req > _hmState.capacity) {
    let nextCap = _hmState.capacity > 0 ? _hmState.capacity : 256;
    while (nextCap < req) nextCap <<= 1;
    _hmState.capacity = nextCap;
    _hmState.dangerT0 = new Float32Array(nextCap);
    _hmState.dangerT1 = new Float32Array(nextCap);
    _hmState.dangerFFA = new Float32Array(nextCap);
    _hmState.combatHeat = new Float32Array(nextCap);
    _hmState.costT0 = new Float32Array(nextCap);
    _hmState.costT1 = new Float32Array(nextCap);
    _hmState.costFFA = new Float32Array(nextCap);
  }
  _hmState.nodeCount = req;
  return _hmState.capacity;
}

export function resetBotNavHeatmap(arenaId = '', nodeCount = -1) {
  if (nodeCount >= 0) {
    ensureHeatmapCapacity(nodeCount);
  }
  _hmState.dangerT0.fill(0);
  _hmState.dangerT1.fill(0);
  _hmState.dangerFFA.fill(0);
  _hmState.combatHeat.fill(0);
  _hmState.costT0.fill(0);
  _hmState.costT1.fill(0);
  _hmState.costFFA.fill(0);
  if (arenaId) _hmState.arenaId = arenaId;
  _hmState.lastTickFrame = -999999;
  _hmState.lastDecayFrame = -999999;
  _hmState.lastHazardFrame = -999999;
  _hmState.hasAnyHeat = false;
  clearEntityTracker();
}

export function resolveHeatmapTeamIndex(team, isTeamMode) {
  if (!isTeamMode) return -1;
  if (team === 0 || team === 'CYAN') return 0;
  if (team === 1 || team === 'ORANGE') return 1;
  return -1;
}

export function findClosestHeatmapNode(graph, x, y) {
  if (!graph || graph.nodeCount <= 0 || !graph.nodeX || !graph.nodeY) return -1;
  const n = graph.nodeCount;
  const nodeX = graph.nodeX;
  const nodeY = graph.nodeY;
  const nodeType = graph.nodeType;
  let bestIdx = -1;
  let bestScore = Infinity;
  for (let i = 0; i < n; i++) {
    const dx = nodeX[i] - x;
    const dy = nodeY[i] - y;
    // Slight preference for surface/slope nodes over floating air portals (type 3)
    const dSq = dx * dx + dy * dy + ((nodeType && nodeType[i] === 3) ? 1600 : 0);
    if (dSq < bestScore) {
      bestScore = dSq;
      bestIdx = i;
    }
  }
  return bestIdx;
}

function addHeatScalar(idx, teamIndex, amount, isCombat) {
  if (isCombat) {
    _hmState.combatHeat[idx] = clamp01(_hmState.combatHeat[idx] + amount);
  } else if (teamIndex === 0) {
    _hmState.dangerT0[idx] = clamp01(_hmState.dangerT0[idx] + amount);
  } else if (teamIndex === 1) {
    _hmState.dangerT1[idx] = clamp01(_hmState.dangerT1[idx] + amount);
  } else {
    _hmState.dangerFFA[idx] = clamp01(_hmState.dangerFFA[idx] + amount);
  }
  refreshCostAt(idx);
}

export function stampHeatmapAtNode(graph, nodeId, teamIndex, amount, isCombat = false) {
  if (!graph || graph.nodeCount <= 0 || amount <= 0) return;
  const n = graph.nodeCount;
  if (nodeId < 0 || nodeId >= n) return;
  if (_hmState.capacity < n || _hmState.nodeCount !== n) {
    ensureHeatmapCapacity(n);
  }

  addHeatScalar(nodeId, teamIndex, amount, isCombat);
  const falloffAmt = amount * NEIGHBOR_FALLOFF;
  if (falloffAmt > 0 && graph.edgeOffset && graph.edgeTo) {
    const startE = graph.edgeOffset[nodeId];
    const endE = graph.edgeOffset[nodeId + 1];
    const edgeTo = graph.edgeTo;
    for (let e = startE; e < endE; e++) {
      const nbr = edgeTo[e];
      if (nbr >= 0 && nbr < n && nbr !== nodeId) {
        addHeatScalar(nbr, teamIndex, falloffAmt, isCombat);
      }
    }
  }
  _hmState.hasAnyHeat = true;
}

function stampHeatmapAtWorldPos(graph, x, y, teamIndex, amount, isCombat) {
  const nodeId = findClosestHeatmapNode(graph, x, y);
  if (nodeId >= 0) {
    stampHeatmapAtNode(graph, nodeId, teamIndex, amount, isCombat);
  }
}

function observeEntityForHeatmap(graph, entity, isTeamMode, frameTick) {
  if (!entity || entity.active === false) return;
  const hp = (typeof entity.hp === 'number' && Number.isFinite(entity.hp)) ? entity.hp : 0;
  const dead = (entity.isDead || entity.isAcidDying || (entity.acidDeath && entity.acidDeath.active)) ? 1 : 0;

  let slot = -1;
  let oldestSlot = 0;
  let oldestTick = 0x7fffffff;
  for (let i = 0; i < _slotCount; i++) {
    if (_slotRefs[i] === entity) {
      slot = i;
      break;
    }
    if (_slotSeenTick[i] < oldestTick) {
      oldestTick = _slotSeenTick[i];
      oldestSlot = i;
    }
  }

  if (slot === -1) {
    if (_slotCount < MAX_TRACKED_ENTITIES) {
      slot = _slotCount++;
    } else {
      slot = oldestSlot;
    }
    _slotRefs[slot] = entity;
    _prevHp[slot] = hp;
    _prevDead[slot] = dead;
    _slotSeenTick[slot] = frameTick;
    return;
  }

  const prevHp = _prevHp[slot];
  const prevDead = _prevDead[slot];
  _prevHp[slot] = hp;
  _prevDead[slot] = dead;
  _slotSeenTick[slot] = frameTick;

  const teamIdx = resolveHeatmapTeamIndex(entity.team, isTeamMode);
  const cx = (entity.x || 0) + (entity.w || 24) * 0.5;
  const feetY = (entity.y || 0) + (entity.h || 70);

  if (prevDead === 0 && dead === 1) {
    const nodeId = findClosestHeatmapNode(graph, cx, feetY);
    if (nodeId >= 0) {
      stampHeatmapAtNode(graph, nodeId, teamIdx, DEATH_DANGER_STAMP, false);
      stampHeatmapAtNode(graph, nodeId, teamIdx, DEATH_COMBAT_STAMP, true);
    }
  } else if (dead === 0 && prevDead === 0 && (prevHp - hp) >= HEAVY_DAMAGE_THRESHOLD) {
    const nodeId = findClosestHeatmapNode(graph, cx, feetY);
    if (nodeId >= 0) {
      stampHeatmapAtNode(graph, nodeId, teamIdx, DAMAGE_DANGER_STAMP, false);
      stampHeatmapAtNode(graph, nodeId, teamIdx, DAMAGE_COMBAT_STAMP, true);
    }
  }
}

function stampActiveHazards(graph, hazardCtx) {
  if (!hazardCtx) return;

  const fires = hazardCtx.activeSurfaceFires;
  if (Array.isArray(fires) && fires.length > 0) {
    const lim = fires.length < 16 ? fires.length : 16;
    for (let i = 0; i < lim; i++) {
      const f = fires[i];
      if (!f || f.dead || f.life <= 0) continue;
      stampHeatmapAtWorldPos(graph, f.x || 0, f.y || 0, -1, HAZARD_COMBAT_STAMP, true);
    }
  }

  const barrels = hazardCtx.barrels;
  if (Array.isArray(barrels) && barrels.length > 0) {
    for (let i = 0; i < barrels.length; i++) {
      const b = barrels[i];
      if (!b || b.isDead || b.isExploding || !(b.fuseTimer > 0)) continue;
      stampHeatmapAtWorldPos(graph, (b.x || 0) + (b.w || 26) * 0.5, (b.y || 0) + (b.h || 38), -1, HAZARD_COMBAT_STAMP, true);
    }
  }

  const acidY = hazardCtx.acidY;
  if (typeof acidY === 'number' && Number.isFinite(acidY) && acidY < 2340 && graph.nodeY) {
    const n = graph.nodeCount;
    const nodeY = graph.nodeY;
    for (let i = 0; i < n; i++) {
      if (nodeY[i] >= acidY - 40) {
        addHeatScalar(i, -1, HAZARD_COMBAT_STAMP, true);
        _hmState.hasAnyHeat = true;
      }
    }
  }
}

export function decayBotNavHeatmap(nodeCount = _hmState.nodeCount) {
  const n = nodeCount < _hmState.capacity ? nodeCount : _hmState.capacity;
  if (n <= 0 || !_hmState.hasAnyHeat) return;
  const d0 = _hmState.dangerT0;
  const d1 = _hmState.dangerT1;
  const df = _hmState.dangerFFA;
  const ch = _hmState.combatHeat;
  const c0 = _hmState.costT0;
  const c1 = _hmState.costT1;
  const cf = _hmState.costFFA;
  let anyActive = false;

  for (let i = 0; i < n; i++) {
    let v0 = d0[i] * DANGER_DECAY_FACTOR;
    let v1 = d1[i] * DANGER_DECAY_FACTOR;
    let vf = df[i] * DANGER_DECAY_FACTOR;
    let vc = ch[i] * COMBAT_DECAY_FACTOR;

    if (v0 < MIN_HEAT_EPSILON) v0 = 0;
    if (v1 < MIN_HEAT_EPSILON) v1 = 0;
    if (vf < MIN_HEAT_EPSILON) vf = 0;
    if (vc < MIN_HEAT_EPSILON) vc = 0;

    d0[i] = v0;
    d1[i] = v1;
    df[i] = vf;
    ch[i] = vc;

    const cMix = vc * COMBAT_COST_MIX;
    let s0 = v0 + cMix;
    let s1 = v1 + cMix;
    let sf = vf + cMix;
    if (s0 > MAX_COST_VALUE) s0 = MAX_COST_VALUE;
    if (s1 > MAX_COST_VALUE) s1 = MAX_COST_VALUE;
    if (sf > MAX_COST_VALUE) sf = MAX_COST_VALUE;
    c0[i] = s0;
    c1[i] = s1;
    cf[i] = sf;

    if (s0 > 0 || s1 > 0 || sf > 0) anyActive = true;
  }
  _hmState.hasAnyHeat = anyActive;
}

export function tickBotNavHeatmap(graph, entities, isTeamMode, frameTick, extraEntity = null, hazardCtx = null) {
  if (!graph || graph.nodeCount <= 0) return;
  const tick = frameTick | 0;
  const arenaId = graph.arenaId || '';

  if (arenaId !== _hmState.arenaId || graph.nodeCount !== _hmState.nodeCount || graph.nodeCount > _hmState.capacity) {
    resetBotNavHeatmap(arenaId, graph.nodeCount);
  }

  // Guard: execute at most once per game tick even with 5-8 active bots
  if (_hmState.lastTickFrame === tick) return;
  _hmState.lastTickFrame = tick;

  if (extraEntity) {
    observeEntityForHeatmap(graph, extraEntity, isTeamMode, tick);
  }
  if (Array.isArray(entities)) {
    for (let i = 0; i < entities.length; i++) {
      const ent = entities[i];
      if (ent && ent !== extraEntity) {
        observeEntityForHeatmap(graph, ent, isTeamMode, tick);
      }
    }
  }

  const shouldDecay = (_hmState.lastDecayFrame < -99990) || (tick < _hmState.lastDecayFrame) || ((tick - _hmState.lastDecayFrame) >= DECAY_INTERVAL_FRAMES);
  if (shouldDecay) {
    _hmState.lastDecayFrame = tick;
    decayBotNavHeatmap(graph.nodeCount);
  }

  if (hazardCtx) {
    const shouldStampHazards = (_hmState.lastHazardFrame < -99990) || (tick < _hmState.lastHazardFrame) || ((tick - _hmState.lastHazardFrame) >= DECAY_INTERVAL_FRAMES);
    if (shouldStampHazards) {
      _hmState.lastHazardFrame = tick;
      stampActiveHazards(graph, hazardCtx);
    }
  }
}

export function getBotHeatmapQuery(teamIndex, isTeamMode, botState, hpRatio, combatRole, outBrain) {
  let buf = _hmState.costFFA;
  if (isTeamMode) {
    if (teamIndex === 0) buf = _hmState.costT0;
    else if (teamIndex === 1) buf = _hmState.costT1;
  }

  let weight = HEATMAP_WEIGHT_PATROL;
  if (botState === 'FLANK' || botState === 'RETREAT' || hpRatio < 0.45) {
    weight = HEATMAP_WEIGHT_FLANK;
  } else if (botState === 'ENGAGE' || botState === 'EVADE_HAZARD') {
    weight = HEATMAP_WEIGHT_ENGAGE;
  } else if (botState === 'PATROL' || botState === 'PURSUIT' || botState === 'LOOT') {
    weight = HEATMAP_WEIGHT_PATROL;
  }

  if (combatRole === 'RECON') weight *= 1.15;
  else if (combatRole === 'BREACHER') weight *= 0.85;

  if (outBrain) {
    outBrain._navHeatBuf = _hmState.hasAnyHeat ? buf : null;
    outBrain._navHeatWeight = _hmState.hasAnyHeat ? weight : 0;
  }
  return weight;
}

export function getBotNavHeatmapBuffers() {
  return _hmState;
}

export function getBotNavHeatmapStats() {
  const n = _hmState.nodeCount < _hmState.capacity ? _hmState.nodeCount : _hmState.capacity;
  let max0 = 0, max1 = 0, maxF = 0, maxC = 0, hot = 0;
  const c0 = _hmState.costT0, c1 = _hmState.costT1, cf = _hmState.costFFA, ch = _hmState.combatHeat;
  for (let i = 0; i < n; i++) {
    if (c0[i] > max0) max0 = c0[i];
    if (c1[i] > max1) max1 = c1[i];
    if (cf[i] > maxF) maxF = cf[i];
    if (ch[i] > maxC) maxC = ch[i];
    if (c0[i] > 0.1 || c1[i] > 0.1 || cf[i] > 0.1) hot++;
  }
  _statsScratch.arenaId = _hmState.arenaId;
  _statsScratch.capacity = _hmState.capacity;
  _statsScratch.nodeCount = _hmState.nodeCount;
  _statsScratch.hasAnyHeat = _hmState.hasAnyHeat;
  _statsScratch.maxCostT0 = max0;
  _statsScratch.maxCostT1 = max1;
  _statsScratch.maxCostFFA = maxF;
  _statsScratch.maxCombat = maxC;
  _statsScratch.hotNodes = hot;
  return _statsScratch;
}
