// =========================================================================
// JS/CAMERAOVERRIDE.JS - LEKKI MODUL-LISC NADPISANIA KAMERY (0 IMPORTOW)
// Pozwala killstreakom arenowym (np. Arena 4 Pas Orbitalny) plynnie oddalic
// zoom i zakotwiczyc kadr na sterowanym obiekcie bez tworzenia cykli DAG.
// ZERO EMOJIS.
// =========================================================================

const _cameraOverrideState = {
  active: false,
  hasTarget: false,
  x: 0,
  y: 0,
  zoomMult: 1.0,
  minZoomFloor: 0.42,
  absoluteZoom: null,
  fitBounds: null
};

export function computeFitBoundsCamera(fitBounds, viewW, viewH) {
  if (!fitBounds || !(viewW > 0) || !(viewH > 0)) return null;
  const w = Math.max(1, fitBounds.maxX - fitBounds.minX);
  const h = Math.max(1, fitBounds.maxY - fitBounds.minY);
  const padX = w * (typeof fitBounds.padXRatio === 'number' ? fitBounds.padXRatio : 0.06);
  const padY = h * (typeof fitBounds.padYRatio === 'number' ? fitBounds.padYRatio : 0.08);
  const spanW = w + padX * 2;
  const spanH = h + padY * 2;
  const hudTop = (typeof fitBounds.hudTopPx === 'number') ? fitBounds.hudTopPx : 0;
  const hudBottom = (typeof fitBounds.hudBottomPx === 'number') ? fitBounds.hudBottomPx : 0;
  const availH = Math.max(1, viewH - Math.min(viewH * 0.25, hudTop + hudBottom));
  const floor = (typeof fitBounds.minZoomFloor === 'number' && fitBounds.minZoomFloor > 0)
    ? fitBounds.minZoomFloor
    : 0.08;
  const zoom = Math.max(floor, Math.min(viewW / spanW, availH / spanH));
  const cx = (fitBounds.minX + fitBounds.maxX) * 0.5;
  const cy = (fitBounds.minY + fitBounds.maxY) * 0.5 + (hudBottom - hudTop) * 0.5 / zoom;
  const worldVW = viewW / zoom;
  const worldVH = viewH / zoom;
  return { zoom, cx, cy, camX: cx - worldVW * 0.5, camY: cy - worldVH * 0.5, spanW, spanH, worldVW, worldVH, minZoomFloor: floor };
}

export function setCameraOverride(active, x = 0, y = 0, zoomMult = 0.78, hasTarget = true, extra = null) {
  _cameraOverrideState.active = !!active;
  _cameraOverrideState.hasTarget = !!active && !!hasTarget && Number.isFinite(x) && Number.isFinite(y);
  if (Number.isFinite(x)) _cameraOverrideState.x = x;
  if (Number.isFinite(y)) _cameraOverrideState.y = y;
  _cameraOverrideState.zoomMult = (typeof zoomMult === 'number' && Number.isFinite(zoomMult) && zoomMult >= 0.05 && zoomMult <= 1.5)
    ? zoomMult
    : 0.78;
  if (extra && typeof extra === 'object') {
    _cameraOverrideState.absoluteZoom = (typeof extra.absoluteZoom === 'number' && Number.isFinite(extra.absoluteZoom) && extra.absoluteZoom > 0)
      ? extra.absoluteZoom
      : null;
    _cameraOverrideState.minZoomFloor = (typeof extra.minZoomFloor === 'number' && Number.isFinite(extra.minZoomFloor) && extra.minZoomFloor > 0)
      ? extra.minZoomFloor
      : 0.42;
    _cameraOverrideState.fitBounds = (extra.fitBounds && typeof extra.fitBounds === 'object')
      ? extra.fitBounds
      : null;
  } else {
    _cameraOverrideState.absoluteZoom = null;
    _cameraOverrideState.minZoomFloor = 0.42;
    _cameraOverrideState.fitBounds = null;
  }
}

export function clearCameraOverride() {
  _cameraOverrideState.active = false;
  _cameraOverrideState.hasTarget = false;
  _cameraOverrideState.zoomMult = 1.0;
  _cameraOverrideState.minZoomFloor = 0.42;
  _cameraOverrideState.absoluteZoom = null;
  _cameraOverrideState.fitBounds = null;
}

export function getCameraOverride() {
  return _cameraOverrideState;
}
