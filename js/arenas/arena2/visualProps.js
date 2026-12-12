// =========================================================================
// ARENAS/ARENA2/VISUALPROPS.JS - DANE UKLADU KITBASHINGU ARENY 2 (V8C)
// Czysta tablica ARENA2_VISUAL_PROPS gotowa na eksport z panelu DEV (EDYTOR RUR),
// z zapisem wersji roboczej w localStorage i ukrywaniem starych rur.
// =========================================================================

import { getKitbashSpriteDef } from './kitbashCatalog.js';

export const ARENA2_KITBASH_DRAFT_KEY = 'arena2_kitbash_draft_v2';
const LEGACY_DRAFT_KEY = 'arena2_kitbash_draft_v1';

export const ARENA2_VISUAL_PROPS = [];

export const arena2KitbashState = {
  draftProps: null,
  hideLegacyPipes: true,
  editorActive: false,
  testPropsOverride: null,
  testHideLegacy: null
};

export function normalizeKitbashLayer(layer) {
  if (layer === 'plan2' || layer === 'plan1' || layer === 'foreground') return layer;
  return 'plan1';
}

export function normalizeKitbashRot(rot) {
  const r = ((Math.round(Number(rot) || 0) % 360) + 360) % 360;
  return (r === 90 || r === 180 || r === 270) ? r : 0;
}

export function normalizeVisualProp(raw, fallbackId = 'prop_1') {
  if (!raw || typeof raw !== 'object') return null;
  const sprite = typeof raw.sprite === 'string' ? raw.sprite : '';
  const def = getKitbashSpriteDef(sprite);
  if (!def) return null;

  const rot = normalizeKitbashRot(raw.rot);
  const wVal = Number.isFinite(Number(raw.w)) ? Math.round(Number(raw.w)) : ((rot === 90 || rot === 270) ? def.defaultH : def.defaultW);
  const hVal = Number.isFinite(Number(raw.h)) ? Math.round(Number(raw.h)) : ((rot === 90 || rot === 270) ? def.defaultW : def.defaultH);
  const id = (typeof raw.id === 'string' && raw.id.trim()) ? raw.id.trim() : fallbackId;
  const rawName = (typeof raw.name === 'string' && raw.name.trim()) ? raw.name.trim() : '';
  const name = rawName || `${def.label} (${id})`;

  return {
    id,
    name,
    sprite,
    layer: normalizeKitbashLayer(raw.layer || def.defaultLayer || 'plan1'),
    x: Number.isFinite(Number(raw.x)) ? Math.round(Number(raw.x)) : 0,
    y: Number.isFinite(Number(raw.y)) ? Math.round(Number(raw.y)) : 0,
    w: Math.max(16, wVal),
    h: Math.max(16, hVal),
    rot,
    flipX: Boolean(raw.flipX)
  };
}

export function cloneVisualPropsList(list) {
  if (!Array.isArray(list)) return [];
  const out = [];
  for (let i = 0; i < list.length; i++) {
    const norm = normalizeVisualProp(list[i], `prop_${i + 1}`);
    if (norm) out.push(norm);
  }
  return out;
}

export function getActiveArena2VisualProps() {
  if (Array.isArray(arena2KitbashState.testPropsOverride)) {
    return arena2KitbashState.testPropsOverride;
  }
  if (Array.isArray(arena2KitbashState.draftProps)) {
    return arena2KitbashState.draftProps;
  }
  return ARENA2_VISUAL_PROPS;
}

export function shouldHideLegacyArena2Pipes() {
  if (typeof arena2KitbashState.testHideLegacy === 'boolean') {
    return arena2KitbashState.testHideLegacy;
  }
  if (arena2KitbashState.editorActive) {
    return Boolean(arena2KitbashState.hideLegacyPipes);
  }
  if (arena2KitbashState.hideLegacyPipes) return true;
  const active = getActiveArena2VisualProps();
  return Array.isArray(active) && active.length > 0;
}

export function setArena2KitbashHideLegacy(flag) {
  arena2KitbashState.hideLegacyPipes = Boolean(flag);
}

export function loadArena2KitbashDraft() {
  if (typeof localStorage === 'undefined' || typeof localStorage.getItem !== 'function') {
    return null;
  }
  try {
    if (typeof localStorage.removeItem === 'function') {
      localStorage.removeItem(LEGACY_DRAFT_KEY);
    }
    const raw = localStorage.getItem(ARENA2_KITBASH_DRAFT_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed)) {
      const list = cloneVisualPropsList(parsed);
      return { props: list, hideLegacyPipes: true };
    }
    if (parsed && typeof parsed === 'object' && Array.isArray(parsed.props)) {
      const list = cloneVisualPropsList(parsed.props);
      return { props: list, hideLegacyPipes: Boolean(parsed.hideLegacyPipes) };
    }
  } catch (_) {
    return null;
  }
  return null;
}

export function saveArena2KitbashDraft(props = getActiveArena2VisualProps(), hideLegacyPipes = arena2KitbashState.hideLegacyPipes) {
  const cleanProps = cloneVisualPropsList(props);
  arena2KitbashState.draftProps = cleanProps;
  arena2KitbashState.hideLegacyPipes = Boolean(hideLegacyPipes);
  if (typeof localStorage === 'undefined' || typeof localStorage.setItem !== 'function') {
    return false;
  }
  try {
    localStorage.setItem(ARENA2_KITBASH_DRAFT_KEY, JSON.stringify({
      version: 2,
      hideLegacyPipes: arena2KitbashState.hideLegacyPipes,
      props: cleanProps
    }));
    return true;
  } catch (_) {
    return false;
  }
}

export function clearArena2KitbashDraft() {
  arena2KitbashState.draftProps = null;
  arena2KitbashState.hideLegacyPipes = true;
  if (typeof localStorage !== 'undefined' && typeof localStorage.removeItem === 'function') {
    try {
      localStorage.removeItem(ARENA2_KITBASH_DRAFT_KEY);
      localStorage.removeItem(LEGACY_DRAFT_KEY);
    } catch (_) {}
  }
}

export function applySavedArena2DraftIfPresent() {
  const draft = loadArena2KitbashDraft();
  if (!draft) return false;
  if (draft.props.length > 0 || typeof draft.hideLegacyPipes === 'boolean') {
    arena2KitbashState.draftProps = draft.props;
    arena2KitbashState.hideLegacyPipes = draft.hideLegacyPipes;
    return true;
  }
  return false;
}

export function exportArena2VisualPropsCode(props = getActiveArena2VisualProps()) {
  const clean = cloneVisualPropsList(props);
  if (clean.length === 0) {
    return 'export const ARENA2_VISUAL_PROPS = [];';
  }
  const lines = ['export const ARENA2_VISUAL_PROPS = ['];
  for (let i = 0; i < clean.length; i++) {
    const p = clean[i];
    const comma = i < clean.length - 1 ? ',' : '';
    const safeName = String(p.name || p.id).replace(/'/g, '');
    lines.push(
      `  { id: '${p.id}', name: '${safeName}', sprite: '${p.sprite}', layer: '${p.layer}', x: ${p.x}, y: ${p.y}, w: ${p.w}, h: ${p.h}, rot: ${p.rot}, flipX: ${p.flipX ? 'true' : 'false'} }${comma}`
    );
  }
  lines.push('];');
  return lines.join('\n');
}

export function setArena2VisualPropsForTest(props, hideLegacy = null) {
  if (props === null) {
    arena2KitbashState.testPropsOverride = null;
    arena2KitbashState.testHideLegacy = null;
    return;
  }
  arena2KitbashState.testPropsOverride = cloneVisualPropsList(props);
  arena2KitbashState.testHideLegacy = typeof hideLegacy === 'boolean' ? hideLegacy : null;
}

if (typeof window !== 'undefined' && ARENA2_VISUAL_PROPS.length === 0) {
  applySavedArena2DraftIfPresent();
}
