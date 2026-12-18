// =============================================================================
// KEEP IT HIGH - UI MANAGER & STATE OVERLAY SYSTEM (FASADA / KOORDYNATOR)
// Zarządza Menu Głównym, Oknem Ustawień, Kreatorem Postaci oraz Panelem Pauzy
// =============================================================================

import {
  playUiClick,
  playUiHover,
  playUiPause,
  playUiResume,
  playTestTone
} from './audio/index.js';
import {
  DEFAULT_GENDER_APPEARANCES,
  createInitialUiState,
  bindQuickTap,
  shouldStartOnboarding,
  hasAutoStartUrlParams
} from './ui/uiState.js';
import {
  updateMenuRankDisplay,
  openRanksModal,
  closeRanksModal,
  switchRanksTab,
  renderRanksModal,
  bindRanksDOM
} from './ui/ranksUI.js';
import {
  loadSettings,
  saveSettings,
  applySettings,
  syncFormControls,
  initSettingsChips,
  syncSettingsChips,
  switchTab,
  bindSettingsDOM
} from './ui/settingsUI.js';
import {
  updateMpArenaUI,
  updateArenaSelectUI,
  syncBriefingUI,
  switchBriefingTab,
  selectBriefingOperator,
  updateMainMenuOperatorPreview,
  syncBotCountUI,
  syncBotDiffUI,
  syncBotActiveUI,
  syncDeathmatchUI,
  bindBriefingDOM
} from './ui/briefingUI.js';
import {
  initCreatorHairUI,
  syncCreatorHairSelectionUI,
  renderCreatorHairTiles,
  initCreatorBeardUI,
  syncCreatorBeardSelectionUI,
  renderCreatorBeardTiles,
  initCreatorHeadgearUI,
  syncCreatorHeadgearSelectionUI,
  renderCreatorHeadgearTiles,
  initCreatorMaskUI,
  syncCreatorMaskSelectionUI,
  renderCreatorMaskTiles,
  initCreatorNeckUI,
  syncCreatorNeckSelectionUI,
  renderCreatorNeckTiles,
  initCreatorTorsoUI,
  syncCreatorTorsoSelectionUI,
  renderCreatorTorsoTiles,
  initCreatorPantsUI,
  syncCreatorPantsSelectionUI,
  renderCreatorPantsTiles,
  initCreatorShoesUI,
  syncCreatorShoesSelectionUI,
  renderCreatorShoesTiles,
  initCreatorJetpackUI,
  syncCreatorJetpackSelectionUI,
  renderCreatorJetpackTiles,
  initAllCreatorTiles,
  syncAllCreatorSelectionsUI,
  renderAllCreatorTiles
} from './ui/creatorTiles.js';
import {
  loadAppearance,
  saveAppearance,
  applyAppearance,
  applyAppearanceForGender,
  applyAppearanceForClass,
  selectGender,
  updatePersonalGearTabUI,
  openCreatorGenderEditor,
  syncCreatorOnboardingModeUI,
  completeOnboarding,
  switchCreatorGender,
  renderCurrentCreatorTabTiles,
  switchCreatorTab,
  startCreatorPreview,
  stopCreatorPreview,
  drawCreatorPreviewFrame,
  bindCreatorDOM
} from './ui/creatorUI.js';
import {
  syncUI,
  syncMainMenuOnboardingUI,
  bindMenuAndPauseDOM,
  bindArmoryDOM
} from './ui/screenRouter.js';
import {
  initLobbyHub,
  syncLobbyHubUI,
  openLobbyTab,
  isRoomSessionActive
} from './ui/lobbyHub.js';
import { getBotDifficulty, getBotCount, isBotEnabled } from './bot.js';

export {
  DEFAULT_GENDER_APPEARANCES,
  playUiClick,
  playUiHover,
  playUiPause,
  playUiResume,
  playTestTone,
  bindQuickTap
};

export const uiManager = {
  ...createInitialUiState(),

  init(callbacks) {
    if (this.isInitialized) return;
    this.callbacks = callbacks;
    this.loadSettings();
    this.loadAppearance();
    this.bindDOM();
    this.applySettings();
    this.applyAppearance();
    this.updateMenuRankDisplay();
    this.updateMainMenuOperatorPreview();
    this.syncMainMenuOnboardingUI();
    this.isInitialized = true;
  },

  // Rangi i karta gracza
  updateMenuRankDisplay() { return updateMenuRankDisplay(); },
  openRanksModal() { return openRanksModal(); },
  closeRanksModal() { return closeRanksModal(); },
  switchRanksTab(tabId) { return switchRanksTab(tabId); },
  renderRanksModal() { return renderRanksModal(); },

  // Wygląd i personalizacja postaci
  loadAppearance() { return loadAppearance(this); },
  saveAppearance() { return saveAppearance(this); },
  applyAppearance(genderId = this.activeCreatorGender) { return applyAppearance(this, genderId); },
  applyAppearanceForGender(genderId, targetPlayer = (typeof window !== 'undefined' ? window.player : null)) {
    return applyAppearanceForGender(this, genderId, targetPlayer);
  },
  // Adapter wsteczny dla starego kodu przekazujacego classId (patrz creatorUI.applyAppearanceForClass)
  applyAppearanceForClass(classId, targetPlayer = (typeof window !== 'undefined' ? window.player : null)) {
    return applyAppearanceForClass(this, classId, targetPlayer);
  },

  // Konfiguracja i ustawienia
  loadSettings() { return loadSettings(this); },
  saveSettings() { return saveSettings(this); },
  applySettings() { return applySettings(this); },
  syncFormControls() { return syncFormControls(this); },
  initSettingsChips() { return initSettingsChips(); },
  syncSettingsChips() { return syncSettingsChips(); },
  switchTab(tabName) { return switchTab(tabName); },

  // Plec, areny i odprawa taktyczna
  selectGender(genderId) { return selectGender(this, genderId); },
  updateMpArenaUI(arenaId) { return updateMpArenaUI(arenaId); },
  updateArenaSelectUI(arenaId) { return updateArenaSelectUI(this, arenaId); },
  syncBriefingUI() { return syncBriefingUI(this); },
  switchBriefingTab(tabId = 'match') { return switchBriefingTab(tabId); },
  selectBriefingOperator(genderId) { return selectBriefingOperator(this, genderId); },
  updateMainMenuOperatorPreview() { return updateMainMenuOperatorPreview(this); },
  syncBotCountUI(count = getBotCount()) { return syncBotCountUI(count); },
  syncBotDiffUI(diff = getBotDifficulty()) { return syncBotDiffUI(diff); },
  syncBotActiveUI(isActive = isBotEnabled()) { return syncBotActiveUI(isActive); },
  syncDeathmatchUI() { return syncDeathmatchUI(this); },

  // Routing widoków UI i podpinanie DOM
  syncUI(gameState) { return syncUI(this, gameState); },
  syncMainMenuOnboardingUI() { return syncMainMenuOnboardingUI(this); },
  shouldStartOnboarding(search) { return shouldStartOnboarding(this, search); },
  hasAutoStartUrlParams(search) { return hasAutoStartUrlParams(search); },
  completeOnboarding(opts) { return completeOnboarding(this, opts); },
  syncCreatorOnboardingModeUI() { return syncCreatorOnboardingModeUI(this); },
  openLobbyTab(tabId = 'quick', options = {}) { return openLobbyTab(tabId, options); },
  syncLobbyHubUI() { return syncLobbyHubUI(this); },
  isRoomSessionActive() { return isRoomSessionActive(); },
  bindDOM() {
    bindRanksDOM();
    bindBriefingDOM(this);
    bindMenuAndPauseDOM(this);
    bindCreatorDOM(this);
    bindArmoryDOM(this);
    bindSettingsDOM(this);
    initAllCreatorTiles(this);
    this.initSettingsChips();
    initLobbyHub(this);
  },

  // Kafelki i edytor Kreatora Postaci
  initCreatorHairUI() { return initCreatorHairUI(this); },
  syncCreatorHairSelectionUI() { return syncCreatorHairSelectionUI(this); },
  renderCreatorHairTiles() { return renderCreatorHairTiles(this); },
  initCreatorBeardUI() { return initCreatorBeardUI(this); },
  syncCreatorBeardSelectionUI() { return syncCreatorBeardSelectionUI(this); },
  renderCreatorBeardTiles() { return renderCreatorBeardTiles(this); },
  initCreatorHeadgearUI() { return initCreatorHeadgearUI(this); },
  syncCreatorHeadgearSelectionUI() { return syncCreatorHeadgearSelectionUI(this); },
  renderCreatorHeadgearTiles() { return renderCreatorHeadgearTiles(this); },
  initCreatorMaskUI() { return initCreatorMaskUI(this); },
  syncCreatorMaskSelectionUI() { return syncCreatorMaskSelectionUI(this); },
  renderCreatorMaskTiles() { return renderCreatorMaskTiles(this); },
  initCreatorNeckUI() { return initCreatorNeckUI(this); },
  syncCreatorNeckSelectionUI() { return syncCreatorNeckSelectionUI(this); },
  renderCreatorNeckTiles() { return renderCreatorNeckTiles(this); },
  initCreatorTorsoUI() { return initCreatorTorsoUI(this); },
  syncCreatorTorsoSelectionUI() { return syncCreatorTorsoSelectionUI(this); },
  renderCreatorTorsoTiles() { return renderCreatorTorsoTiles(this); },
  initCreatorPantsUI() { return initCreatorPantsUI(this); },
  syncCreatorPantsSelectionUI() { return syncCreatorPantsSelectionUI(this); },
  renderCreatorPantsTiles() { return renderCreatorPantsTiles(this); },
  initCreatorShoesUI() { return initCreatorShoesUI(this); },
  syncCreatorShoesSelectionUI() { return syncCreatorShoesSelectionUI(this); },
  renderCreatorShoesTiles() { return renderCreatorShoesTiles(this); },
  initCreatorJetpackUI() { return initCreatorJetpackUI(this); },
  syncCreatorJetpackSelectionUI() { return syncCreatorJetpackSelectionUI(this); },
  renderCreatorJetpackTiles() { return renderCreatorJetpackTiles(this); },
  updatePersonalGearTabUI() { return updatePersonalGearTabUI(this); },
  openCreatorGenderEditor(genderId = 'male') { return openCreatorGenderEditor(this, genderId); },
  switchCreatorGender(genderId = 'male', playSound = true) { return switchCreatorGender(this, genderId, playSound); },
  syncAllCreatorSelectionsUI() { return syncAllCreatorSelectionsUI(this); },
  renderCurrentCreatorTabTiles() { return renderCurrentCreatorTabTiles(this); },
  renderAllCreatorTiles() { return renderAllCreatorTiles(this); },
  switchCreatorTab(tabId = 'hair') { return switchCreatorTab(this, tabId); },
  startCreatorPreview() { return startCreatorPreview(this); },
  stopCreatorPreview() { return stopCreatorPreview(this); },
  drawCreatorPreviewFrame() { return drawCreatorPreviewFrame(this); }
};

if (typeof window !== 'undefined') {
  window.uiManager = uiManager;
}
