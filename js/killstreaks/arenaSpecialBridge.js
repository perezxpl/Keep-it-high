// =========================================================================
// JS/KILLSTREAKS/ARENASPECIALBRIDGE.JS - MOSTEK BEZ CYKLI DLA KILLSTREAKOW ARENOWYCH
// Czysty modul-lisc (0 importow, 0 cykli DAG). ZERO EMOJIS.
// Laczy js/arenas/arena4/* z js/killstreaks/*, js/input/*, js/network/* i js/main.js.
// =========================================================================

let _arena4OrbitalHandler = null;
let _engineHooks = null;
let _onOrbitalExitListener = null;
let _localThrowableModeResetter = null;

export function registerArena4OrbitalHandler(handler) {
  _arena4OrbitalHandler = handler || null;
}

export function getArena4OrbitalHandler() {
  return _arena4OrbitalHandler;
}

export function registerOrbitalEngineHooks(hooks) {
  _engineHooks = hooks || null;
}

export function getOrbitalEngineHooks() {
  return _engineHooks;
}

export function setOrbitalExitListener(fn) {
  _onOrbitalExitListener = (typeof fn === 'function') ? fn : null;
}

export function notifyOrbitalControlExited(owner, reason = 'manual') {
  if (_onOrbitalExitListener) {
    _onOrbitalExitListener(owner, reason);
  }
}

export function setLocalThrowableModeResetter(fn) {
  _localThrowableModeResetter = (typeof fn === 'function') ? fn : null;
}

export function resetLocalThrowableArmedMode(owner = null) {
  if (!owner || owner.isBot || owner.isRemote) return false;
  if (_localThrowableModeResetter) {
    _localThrowableModeResetter(owner);
    return true;
  }
  return false;
}

export function isOrbitalControlActive(entity = null) {
  if (!_arena4OrbitalHandler || typeof _arena4OrbitalHandler.isControlActive !== 'function') {
    return false;
  }
  return !!_arena4OrbitalHandler.isControlActive(entity);
}

export function getOrbitalControlState() {
  if (!_arena4OrbitalHandler || typeof _arena4OrbitalHandler.getControlState !== 'function') {
    return null;
  }
  return _arena4OrbitalHandler.getControlState();
}

export function getOrbitalTerminalPrompt(entity) {
  if (!_arena4OrbitalHandler || typeof _arena4OrbitalHandler.getTerminalPrompt !== 'function') {
    return null;
  }
  return _arena4OrbitalHandler.getTerminalPrompt(entity);
}

export function hasOrbitalCoreModule(entity = null) {
  if (!_arena4OrbitalHandler || typeof _arena4OrbitalHandler.hasCoreModule !== 'function') {
    return false;
  }
  return !!_arena4OrbitalHandler.hasCoreModule(entity);
}

export function tryActivateOrbitalControl(owner, options = null) {
  if (!_arena4OrbitalHandler || typeof _arena4OrbitalHandler.tryActivate !== 'function') {
    return false;
  }
  return !!_arena4OrbitalHandler.tryActivate(owner, options || {});
}

export function deactivateOrbitalControl(reason = 'manual') {
  if (!_arena4OrbitalHandler || typeof _arena4OrbitalHandler.deactivate !== 'function') {
    return false;
  }
  return !!_arena4OrbitalHandler.deactivate(reason);
}

export function feedOrbitalControlInput(rotateAxis, aimMode, aimX, aimY, firing) {
  if (!_arena4OrbitalHandler || typeof _arena4OrbitalHandler.feedInput !== 'function') {
    return false;
  }
  return !!_arena4OrbitalHandler.feedInput(rotateAxis, aimMode, aimX, aimY, firing);
}

export function getOrbitalActiveStatus(owner = null) {
  if (!_arena4OrbitalHandler || typeof _arena4OrbitalHandler.getActiveStatus !== 'function') {
    return null;
  }
  return _arena4OrbitalHandler.getActiveStatus(owner);
}

export function handleRemoteOrbitalKillstreakEvent(data, owner) {
  if (!_arena4OrbitalHandler || typeof _arena4OrbitalHandler.handleRemoteEvent !== 'function') {
    return false;
  }
  return !!_arena4OrbitalHandler.handleRemoteEvent(data, owner);
}

export function resetOrbitalKillstreakBridge() {
  if (_arena4OrbitalHandler && typeof _arena4OrbitalHandler.reset === 'function') {
    _arena4OrbitalHandler.reset();
  }
}
