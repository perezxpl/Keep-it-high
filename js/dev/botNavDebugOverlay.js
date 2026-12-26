// =========================================================================
// DEV/BOTNAVDEBUGOVERLAY.JS - DIAGNOSTIC NAVGRAPH A* & BOT AI OVERLAY
// Renders live A* paths, active waypoint vectors, and compact AI state labels
// in world space ABOVE Arena 2 foreground tunnel covers and BELOW screen HUD.
// ZERO cost when disabled; zero shadowBlur / gradients / per-frame allocations.
// =========================================================================

import { getCachedArenaNavGraph, NAV_MODE } from '../botNavRunner.js';
import { NAV_EDGE_TYPE, NAV_EDGE_TYPE_NAMES } from '../botNavGraph.js';
import { getBotNavHeatmapBuffers } from '../botNavHeatmap.js';

const STORAGE_KEY = 'madops_dev_bot_nav_overlay';

const TEAM_COLORS = {
  CYAN: '#38bdf8',
  ORANGE: '#fb923c',
  DEFAULT: '#a78bfa'
};

const EDGE_COLORS = [
  '#e2e8f0', // 0: WALK
  '#f59e0b', // 1: DROP
  '#34d399', // 2: JUMP
  '#22d3ee'  // 3: FLY
];

const DEFAULT_JET_MAX = 144;
const LOW_FUEL_RED_PCT = 20;
const LOW_FUEL_AMBER_PCT = 40;

const BOT_PALETTE = [
  '#38bdf8',
  '#fb923c',
  '#34d399',
  '#facc15',
  '#f472b6',
  '#a78bfa',
  '#22d3ee',
  '#fb7185'
];

const NAV_MODE_LABELS = {
  [NAV_MODE.NONE]: 'NONE',
  [NAV_MODE.PATROL]: 'PATROL',
  [NAV_MODE.PURSUIT]: 'PURSUIT',
  [NAV_MODE.FIRE_ESCAPE]: 'ESCAPE'
};

function readInitialEnabled() {
  try {
    if (typeof localStorage !== 'undefined' && localStorage && typeof localStorage.getItem === 'function') {
      return localStorage.getItem(STORAGE_KEY) === '1';
    }
  } catch (_) {
    // Ignore storage access errors in restricted environments
  }
  return false;
}

export const botNavOverlayState = {
  enabled: readInitialEnabled()
};

export function isBotNavOverlayEnabled() {
  return botNavOverlayState.enabled;
}

export function setBotNavOverlayEnabled(nextVal) {
  const val = !!nextVal;
  botNavOverlayState.enabled = val;
  try {
    if (typeof localStorage !== 'undefined' && localStorage && typeof localStorage.setItem === 'function') {
      localStorage.setItem(STORAGE_KEY, val ? '1' : '0');
    }
  } catch (_) {
    // Ignore storage access errors in restricted environments
  }
  if (typeof window !== 'undefined' && typeof window.syncDevBotNavOverlayButtonUI === 'function') {
    window.syncDevBotNavOverlayButtonUI();
  }
  return val;
}

export function toggleBotNavOverlay() {
  return setBotNavOverlayEnabled(!botNavOverlayState.enabled);
}

function isFiniteNum(v) {
  return typeof v === 'number' && Number.isFinite(v);
}

function getBotColor(bot, index) {
  if (bot && bot.team && TEAM_COLORS[bot.team]) {
    return TEAM_COLORS[bot.team];
  }
  const idx = (bot && isFiniteNum(bot.botIndex)) ? Math.abs(bot.botIndex | 0) : index;
  return BOT_PALETTE[idx % BOT_PALETTE.length];
}

function getBotLabelId(bot, index) {
  if (bot && isFiniteNum(bot.botIndex)) {
    return 'B' + ((bot.botIndex | 0) + 1);
  }
  return 'B' + (index + 1);
}

function getTeamTag(bot) {
  if (!bot || !bot.team) return '';
  if (bot.team === 'CYAN') return 'C';
  if (bot.team === 'ORANGE') return 'O';
  return '';
}

function findEdgeTypeInGraph(graph, fromNode, toNode) {
  if (!graph || !graph.edgeOffset || !graph.edgeTo || !graph.edgeType) return -1;
  const nodeCount = graph.nodeCount | 0;
  if (fromNode < 0 || fromNode >= nodeCount || toNode < 0 || toNode >= nodeCount) return -1;
  const start = graph.edgeOffset[fromNode] | 0;
  const end = graph.edgeOffset[fromNode + 1] | 0;
  const edgeTo = graph.edgeTo;
  const edgeType = graph.edgeType;
  for (let e = start; e < end; e++) {
    if ((edgeTo[e] | 0) === toNode) {
      return edgeType[e] | 0;
    }
  }
  return -1;
}

function resolveActiveEdgeType(graph, brain, pathNodes, pathLen, pathCursor) {
  if (!brain) return -1;
  if (brain.navActive && isFiniteNum(brain.navEdgeType)) {
    const t = brain.navEdgeType | 0;
    if (t >= 0 && t < NAV_EDGE_TYPE_NAMES.length) return t;
  }
  if (graph && pathNodes && pathLen > 0) {
    const cursor = Math.max(0, Math.min(pathLen - 1, pathCursor | 0));
    if (cursor > 0) {
      const found = findEdgeTypeInGraph(graph, pathNodes[cursor - 1] | 0, pathNodes[cursor] | 0);
      if (found >= 0 && found < NAV_EDGE_TYPE_NAMES.length) return found;
    }
    return NAV_EDGE_TYPE.WALK;
  }
  return -1;
}

function computeFuelPct(bot) {
  if (!bot || !isFiniteNum(bot.jetFuel)) return -1;
  const maxFuel = (isFiniteNum(bot.jetMax) && bot.jetMax > 0) ? bot.jetMax : DEFAULT_JET_MAX;
  const ratio = bot.jetFuel / maxFuel;
  if (!isFiniteNum(ratio)) return -1;
  const clamped = ratio < 0 ? 0 : (ratio > 1 ? 1 : ratio);
  return Math.round(clamped * 100);
}

function getLabelTextColor(brain, fuelPct) {
  if (brain && (brain.navFuelRest || (fuelPct >= 0 && fuelPct < LOW_FUEL_RED_PCT))) {
    return '#f87171';
  }
  if (fuelPct >= 0 && fuelPct < LOW_FUEL_AMBER_PCT) {
    return '#fbbf24';
  }
  return '#f8fafc';
}

function buildStatusLabel(bot, index, brain, pathLen, pathCursor, edgeType, fuelPct) {
  const idStr = getBotLabelId(bot, index);
  const teamTag = getTeamTag(bot);
  const header = teamTag ? `${idStr}/${teamTag}` : idStr;

  if (!brain) {
    return `${header} [REMOTE]`;
  }

  const stateStr = (typeof brain.state === 'string' && brain.state.length > 0)
    ? brain.state
    : (NAV_MODE_LABELS[brain.navMode | 0] || 'IDLE');

  let text = `${header} [${stateStr}]`;
  if (pathLen > 0) {
    const shownCursor = Math.min(pathLen, Math.max(1, (pathCursor | 0) + 1));
    text += ` wp ${shownCursor}/${pathLen}`;
  } else {
    text += ' wp -';
  }

  const edgeLabel = (edgeType >= 0 && edgeType < NAV_EDGE_TYPE_NAMES.length)
    ? NAV_EDGE_TYPE_NAMES[edgeType]
    : '-';
  text += ` ${edgeLabel}`;

  if (fuelPct >= 0) {
    text += ` F:${fuelPct}%`;
  } else {
    text += ' F:-';
  }

  const stuckFrames = brain.navWaypointStuckFrames || 0;
  const patrolStall = brain.navPatrolStallFrames || brain.patrolWaypointStallFrames || 0;
  if (stuckFrames > 15 || patrolStall > 25) text += ' STALL';
  if (brain.navFuelRest) text += ' FUEL';
  if (brain.hasLos) text += ' LOS';
  if (bot.isTurboFlying || brain.navWantsTurbo) text += ' TURBO';

  return text;
}

/**
 * Draws active NavGraph A* paths, current waypoint target vectors, and compact
 * AI state labels for all living bots directly in world space.
 * @param {CanvasRenderingContext2D} ctx
 * @param {Array<Object>} bots
 * @param {Object|null} camera
 */
export function drawBotNavDebugOverlay(ctx, bots, camera) {
  if (!botNavOverlayState.enabled) return;
  if (!ctx || !Array.isArray(bots) || bots.length === 0) return;

  const graph = (typeof getCachedArenaNavGraph === 'function') ? getCachedArenaNavGraph() : null;
  const hasGraph = !!(
    graph &&
    isFiniteNum(graph.nodeCount) &&
    graph.nodeCount > 0 &&
    graph.nodeX &&
    graph.nodeY
  );
  const nodeCount = hasGraph ? graph.nodeCount : 0;
  const nodeX = hasGraph ? graph.nodeX : null;
  const nodeY = hasGraph ? graph.nodeY : null;

  const zoom = (camera && isFiniteNum(camera.zoom) && camera.zoom > 0) ? camera.zoom : 1;
  const lineScale = 1 / Math.max(0.5, Math.min(2.5, zoom));

  ctx.save();
  ctx.globalAlpha = 1.0;
  ctx.globalCompositeOperation = 'source-over';
  ctx.font = 'bold 11px monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  const hm = hasGraph ? getBotNavHeatmapBuffers() : null;
  if (hm && hm.hasAnyHeat && hm.nodeCount === nodeCount) {
    const c0 = hm.costT0, c1 = hm.costT1, cf = hm.costFFA;
    ctx.fillStyle = 'rgba(255, 80, 30, 1)';
    for (let n = 0; n < nodeCount; n++) {
      let h = c0[n];
      if (c1[n] > h) h = c1[n];
      if (cf[n] > h) h = cf[n];
      if (h <= 0.1) continue;
      const nx = nodeX[n], ny = nodeY[n];
      if (!isFiniteNum(nx) || !isFiniteNum(ny)) continue;
      ctx.globalAlpha = h > 1 ? 0.36 : (0.08 + h * 0.28);
      ctx.beginPath();
      ctx.arc(nx, ny, (14 + h * 26) * lineScale, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1.0;
  }

  for (let i = 0; i < bots.length; i++) {
    const b = bots[i];
    if (!b || b.active === false || b.isDead) continue;

    const bw = isFiniteNum(b.w) ? b.w : 24;
    const bh = isFiniteNum(b.h) ? b.h : 54;
    const bx = b.x;
    const by = b.y;
    if (!isFiniteNum(bx) || !isFiniteNum(by)) continue;

    const cx = bx + bw * 0.5;
    const cy = by + bh * 0.5;
    const brain = b._brain || null;
    const color = getBotColor(b, i);

    const pathNodes = brain ? brain.navPathNodes : null;
    const rawLen = brain ? (brain.navPathLen | 0) : 0;
    const pathLen = (pathNodes && rawLen > 0) ? Math.min(rawLen, pathNodes.length) : 0;
    const pathCursor = brain ? (brain.navPathCursor | 0) : 0;
    const activeEdgeType = resolveActiveEdgeType(hasGraph ? graph : null, brain, pathNodes, pathLen, pathCursor);
    const fuelPct = brain ? computeFuelPct(b) : -1;

    // 1. Active NavGraph A* polyline + node dots
    if (hasGraph && pathLen > 0) {
      ctx.strokeStyle = color;
      ctx.lineWidth = 2.0 * lineScale;
      ctx.globalAlpha = 0.85;
      ctx.beginPath();
      let started = false;
      for (let p = 0; p < pathLen; p++) {
        const nodeIdx = pathNodes[p] | 0;
        if (nodeIdx < 0 || nodeIdx >= nodeCount) continue;
        const nx = nodeX[nodeIdx];
        const ny = nodeY[nodeIdx];
        if (!isFiniteNum(nx) || !isFiniteNum(ny)) continue;
        if (!started) {
          ctx.moveTo(nx, ny);
          started = true;
        } else {
          ctx.lineTo(nx, ny);
        }
      }
      if (started) ctx.stroke();

      ctx.fillStyle = color;
      ctx.globalAlpha = 0.9;
      const dotR = 2.8 * lineScale;
      for (let p = 0; p < pathLen; p++) {
        const nodeIdx = pathNodes[p] | 0;
        if (nodeIdx < 0 || nodeIdx >= nodeCount) continue;
        const nx = nodeX[nodeIdx];
        const ny = nodeY[nodeIdx];
        if (!isFiniteNum(nx) || !isFiniteNum(ny)) continue;
        ctx.beginPath();
        ctx.arc(nx, ny, dotR, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // 2. Active waypoint marker (ring + crosshair) + vector from bot center
    let wpX = NaN;
    let wpY = NaN;
    if (brain) {
      if (isFiniteNum(brain.navWaypointX) && isFiniteNum(brain.navWaypointY) && (brain.navActive || pathLen > 0)) {
        wpX = brain.navWaypointX;
        wpY = brain.navWaypointY;
      } else if (hasGraph && pathLen > 0) {
        const clampedIdx = Math.max(0, Math.min(pathLen - 1, pathCursor));
        const nodeIdx = pathNodes[clampedIdx] | 0;
        if (nodeIdx >= 0 && nodeIdx < nodeCount) {
          wpX = nodeX[nodeIdx];
          wpY = nodeY[nodeIdx];
        }
      }
    }

    if (isFiniteNum(wpX) && isFiniteNum(wpY)) {
      const ringR = 7.5 * lineScale;
      const cross = 4.5 * lineScale;

      ctx.globalAlpha = 0.95;
      ctx.strokeStyle = (activeEdgeType >= 0 && activeEdgeType < EDGE_COLORS.length)
        ? EDGE_COLORS[activeEdgeType]
        : '#ffffff';
      ctx.lineWidth = 1.9 * lineScale;
      ctx.beginPath();
      ctx.moveTo(cx, cy);
      ctx.lineTo(wpX, wpY);
      ctx.stroke();

      ctx.strokeStyle = color;
      ctx.lineWidth = 2.0 * lineScale;
      ctx.beginPath();
      ctx.arc(wpX, wpY, ringR, 0, Math.PI * 2);
      ctx.moveTo(wpX - cross, wpY);
      ctx.lineTo(wpX + cross, wpY);
      ctx.moveTo(wpX, wpY - cross);
      ctx.lineTo(wpX, wpY + cross);
      ctx.stroke();
    }

    // 3. Compact status label above bot head
    const label = buildStatusLabel(b, i, brain, pathLen, pathCursor, activeEdgeType, fuelPct);
    const labelX = cx;
    const labelY = by - 26;
    const estWidth = Math.max(60, label.length * 6.8 + 10);
    const boxH = 16;

    ctx.globalAlpha = 0.78;
    ctx.fillStyle = '#090d16';
    ctx.fillRect(labelX - estWidth * 0.5, labelY - boxH * 0.5, estWidth, boxH);

    ctx.globalAlpha = 0.95;
    ctx.strokeStyle = color;
    ctx.lineWidth = 1.0 * lineScale;
    ctx.strokeRect(labelX - estWidth * 0.5, labelY - boxH * 0.5, estWidth, boxH);

    ctx.fillStyle = getLabelTextColor(brain, fuelPct);
    ctx.fillText(label, labelX, labelY);
  }

  ctx.restore();
}
