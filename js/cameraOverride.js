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
  minZoomFloor: 0.42
};

export function setCameraOverride(active, x = 0, y = 0, zoomMult = 0.78, hasTarget = true) {
  _cameraOverrideState.active = !!active;
  _cameraOverrideState.hasTarget = !!active && !!hasTarget && Number.isFinite(x) && Number.isFinite(y);
  if (Number.isFinite(x)) _cameraOverrideState.x = x;
  if (Number.isFinite(y)) _cameraOverrideState.y = y;
  _cameraOverrideState.zoomMult = (typeof zoomMult === 'number' && Number.isFinite(zoomMult) && zoomMult > 0.2 && zoomMult <= 1.5)
    ? zoomMult
    : 0.78;
}

export function clearCameraOverride() {
  _cameraOverrideState.active = false;
  _cameraOverrideState.hasTarget = false;
  _cameraOverrideState.zoomMult = 1.0;
}

export function getCameraOverride() {
  return _cameraOverrideState;
}
