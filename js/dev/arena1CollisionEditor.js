// =========================================================================
// DEV/ARENA1COLLISIONEDITOR.JS - CIENKI RE-EKSPORT DLA WSTECZNEJ KOMPATYBILNOSCI
// Calosc logiki podgladu i edycji kolizji znajduje sie w ./collisionEditor.js
// =========================================================================

export {
  collisionEditorState as arena1CollisionEditorState,
  isCollisionEditorEnabled as isArena1CollisionEditorEnabled,
  setCollisionEditorEnabled as setArena1CollisionEditorEnabled,
  toggleCollisionEditor as toggleArena1CollisionEditor,
  setCollisionEditorMode as setArena1CollisionEditorMode,
  setCollisionEditorFreeCamera as setArena1CollisionEditorFreeCamera,
  registerCollisionEditorSync as registerArena1CollisionEditorSync,
  recomputePolygonBounds as recomputeMountainGeometry,
  recomputeVineChain,
  moveMountainVertex,
  insertMountainVertex,
  deleteMountainVertex,
  moveVineHandle,
  undoCollisionEdit as undoArena1CollisionEdit,
  exportModifiedCoords,
  drawCollisionEditorHandles as drawArena1CollisionEditor
} from './collisionEditor.js';
