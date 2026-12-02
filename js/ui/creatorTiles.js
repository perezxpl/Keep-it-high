// =============================================================================
// JS/UI/CREATORTILES.JS - Kafelki i palety kolorów zakładek Kreatora Postaci
// =============================================================================

import { playUiClick, playUiHover } from '../audio/index.js';
import {
  drawHeadHairPreview,
  drawHeadBeardPreview,
  drawHeadHeadgearPreview,
  drawHeadMaskPreview,
  drawHeadNeckPreview,
  HAIR_STYLE_LIST,
  HAIR_COLOR_LIST,
  BEARD_STYLE_LIST,
  BEARD_COLOR_LIST,
  HEADGEAR_STYLE_LIST,
  HEADGEAR_COLOR_LIST,
  MASK_STYLE_LIST,
  MASK_COLOR_LIST,
  NECK_STYLE_LIST,
  doesMaskSupportColor,
  TORSO_STYLE_LIST,
  TORSO_COLOR_LIST,
  doesTorsoSupportColor,
  drawTorsoPreview,
  PANTS_STYLE_LIST,
  PANTS_COLOR_LIST,
  doesPantsSupportColor,
  drawPantsPreview,
  SHOES_STYLE_LIST,
  SHOES_COLOR_LIST,
  drawShoesPreview,
  JETPACK_STYLE_LIST,
  JETPACK_COLOR_LIST,
  JETPACK_COLOR_NAMES,
  drawPersonalGearPreview
} from '../player/renderer.js';

function createTileButton(styleDatasetKey, styleId, isActive, onClick) {
  const tileBtn = document.createElement('button');
  tileBtn.type = 'button';
  tileBtn.className = 'creator-hair-tile';
  tileBtn.dataset[styleDatasetKey] = styleId;
  if (isActive) tileBtn.classList.add('active');

  const cvs = document.createElement('canvas');
  cvs.width = 68;
  cvs.height = 68;
  tileBtn.appendChild(cvs);

  tileBtn.addEventListener('mouseenter', () => playUiHover());
  tileBtn.addEventListener('click', onClick);
  return tileBtn;
}

function createColorSwatch(colorDatasetKey, hexCol, isActive, title, onClick) {
  const swatchBtn = document.createElement('button');
  swatchBtn.type = 'button';
  swatchBtn.className = 'creator-color-swatch';
  swatchBtn.dataset[colorDatasetKey] = hexCol;
  swatchBtn.style.backgroundColor = hexCol;
  if (title) swatchBtn.title = title;
  if (isActive) swatchBtn.classList.add('active');

  swatchBtn.addEventListener('mouseenter', () => playUiHover());
  swatchBtn.addEventListener('click', onClick);
  return swatchBtn;
}

function syncTileSelection(ui, cfg) {
  const curStyle = ui.appearance[cfg.styleKey] || cfg.defaultStyle;
  document.querySelectorAll(`#${cfg.gridId} .creator-hair-tile`).forEach((btn) => {
    btn.classList.toggle('active', btn.dataset[cfg.styleKey] === curStyle);
  });

  if (cfg.colorsId && cfg.colorKey) {
    const activeCol = (cfg.getActiveColor ? cfg.getActiveColor(ui.appearance) : (ui.appearance[cfg.colorKey] || cfg.defaultColor)).toLowerCase();
    document.querySelectorAll(`#${cfg.colorsId} .creator-color-swatch`).forEach((btn) => {
      btn.classList.toggle('active', String(btn.dataset[cfg.colorKey]).toLowerCase() === activeCol);
    });
    if (cfg.supportsColor) {
      const colorsEl = document.getElementById(cfg.colorsId);
      if (colorsEl) {
        colorsEl.style.display = cfg.supportsColor(curStyle) ? 'flex' : 'none';
      }
    }
  }
}

function initTileSection(ui, cfg) {
  const gridEl = document.getElementById(cfg.gridId);
  const colorsEl = cfg.colorsId ? document.getElementById(cfg.colorsId) : null;
  if (!gridEl || (cfg.colorsId && !colorsEl)) return;

  gridEl.innerHTML = '';
  if (colorsEl) colorsEl.innerHTML = '';

  const currentStyle = cfg.useStrictStyleDefault
    ? ui.appearance[cfg.styleKey]
    : (ui.appearance[cfg.styleKey] || cfg.defaultStyle);

  cfg.styleList.forEach((styleId) => {
    const tileBtn = createTileButton(cfg.styleKey, styleId, currentStyle === styleId, () => {
      playUiClick();
      ui.appearance[cfg.styleKey] = styleId;
      ui.saveAppearance();
      ui.applyAppearance();
      syncTileSelection(ui, cfg);
      cfg.onStyleChange(ui);
    });
    gridEl.appendChild(tileBtn);
  });

  if (colorsEl && cfg.colorList && cfg.colorKey) {
    const activeCol = (cfg.getActiveColor ? cfg.getActiveColor(ui.appearance) : (ui.appearance[cfg.colorKey] || cfg.defaultColor)).toLowerCase();
    cfg.colorList.forEach((hexCol) => {
      const title = cfg.getSwatchTitle ? cfg.getSwatchTitle(hexCol) : '';
      const swatchBtn = createColorSwatch(cfg.colorKey, hexCol, activeCol === hexCol.toLowerCase(), title, () => {
        playUiClick();
        ui.appearance[cfg.colorKey] = hexCol;
        ui.saveAppearance();
        ui.applyAppearance();
        syncTileSelection(ui, cfg);
        cfg.onColorChange(ui);
      });
      colorsEl.appendChild(swatchBtn);
    });
  }

  if (cfg.syncOnInit) syncTileSelection(ui, cfg);
  cfg.renderTiles(ui);
}

function renderGridTiles(gridId, styleDatasetKey, defaultStyle, drawFn) {
  document.querySelectorAll(`#${gridId} .creator-hair-tile`).forEach((btn) => {
    const styleId = btn.dataset[styleDatasetKey] || defaultStyle;
    const cvs = btn.querySelector('canvas');
    if (cvs) {
      drawFn(cvs.getContext('2d'), cvs.width, cvs.height, styleId);
    }
  });
}

const HAIR_CFG = {
  gridId: 'creator-hair-grid',
  colorsId: 'creator-hair-colors',
  styleKey: 'hairStyle',
  defaultStyle: 'buzzcut',
  useStrictStyleDefault: true,
  styleList: HAIR_STYLE_LIST,
  colorKey: 'hairColor',
  defaultColor: '#18181b',
  colorList: HAIR_COLOR_LIST,
  syncOnInit: false,
  renderTiles: (ui) => renderCreatorHairTiles(ui),
  onStyleChange: (ui) => {
    renderCreatorBeardTiles(ui);
    renderCreatorHeadgearTiles(ui);
    renderCreatorMaskTiles(ui);
  },
  onColorChange: (ui) => {
    renderCreatorHairTiles(ui);
    renderCreatorBeardTiles(ui);
    renderCreatorHeadgearTiles(ui);
    renderCreatorMaskTiles(ui);
  }
};

const BEARD_CFG = {
  gridId: 'creator-beard-grid',
  colorsId: 'creator-beard-colors',
  styleKey: 'beardStyle',
  defaultStyle: 'clean',
  useStrictStyleDefault: true,
  styleList: BEARD_STYLE_LIST,
  colorKey: 'beardColor',
  defaultColor: '#18181b',
  getActiveColor: (app) => app.beardColor || app.hairColor || '#18181b',
  colorList: BEARD_COLOR_LIST,
  syncOnInit: false,
  renderTiles: (ui) => renderCreatorBeardTiles(ui),
  onStyleChange: (ui) => {
    renderCreatorBeardTiles(ui);
    renderCreatorHeadgearTiles(ui);
    renderCreatorMaskTiles(ui);
  },
  onColorChange: (ui) => {
    renderCreatorBeardTiles(ui);
    renderCreatorHeadgearTiles(ui);
    renderCreatorMaskTiles(ui);
  }
};

const HEADGEAR_CFG = {
  gridId: 'creator-headgear-grid',
  colorsId: 'creator-headgear-colors',
  styleKey: 'headgearStyle',
  defaultStyle: 'none',
  styleList: HEADGEAR_STYLE_LIST,
  colorKey: 'headgearColor',
  defaultColor: '#18181b',
  colorList: HEADGEAR_COLOR_LIST,
  syncOnInit: false,
  renderTiles: (ui) => renderCreatorHeadgearTiles(ui),
  onStyleChange: (ui) => {
    renderCreatorHeadgearTiles(ui);
    renderCreatorMaskTiles(ui);
    renderCreatorNeckTiles(ui);
  },
  onColorChange: (ui) => {
    renderCreatorHeadgearTiles(ui);
    renderCreatorMaskTiles(ui);
    renderCreatorNeckTiles(ui);
  }
};

const MASK_CFG = {
  gridId: 'creator-mask-grid',
  colorsId: 'creator-mask-colors',
  styleKey: 'maskStyle',
  defaultStyle: 'none',
  styleList: MASK_STYLE_LIST,
  colorKey: 'maskColor',
  defaultColor: '#18181b',
  colorList: MASK_COLOR_LIST,
  supportsColor: doesMaskSupportColor,
  syncOnInit: true,
  renderTiles: (ui) => renderCreatorMaskTiles(ui),
  onStyleChange: (ui) => {
    renderCreatorMaskTiles(ui);
    renderCreatorNeckTiles(ui);
  },
  onColorChange: (ui) => {
    renderCreatorMaskTiles(ui);
    renderCreatorNeckTiles(ui);
  }
};

const NECK_CFG = {
  gridId: 'creator-neck-grid',
  colorsId: null,
  styleKey: 'neckStyle',
  defaultStyle: 'none',
  styleList: NECK_STYLE_LIST,
  syncOnInit: true,
  renderTiles: (ui) => renderCreatorNeckTiles(ui),
  onStyleChange: (ui) => renderCreatorNeckTiles(ui),
  onColorChange: () => {}
};

const TORSO_CFG = {
  gridId: 'creator-torso-grid',
  colorsId: 'creator-torso-colors',
  styleKey: 'torsoStyle',
  defaultStyle: 'short_sleeve',
  styleList: TORSO_STYLE_LIST,
  colorKey: 'torsoColor',
  defaultColor: '#18181b',
  colorList: TORSO_COLOR_LIST,
  supportsColor: doesTorsoSupportColor,
  syncOnInit: true,
  renderTiles: (ui) => renderCreatorTorsoTiles(ui),
  onStyleChange: (ui) => {
    renderCreatorTorsoTiles(ui);
    renderCreatorNeckTiles(ui);
    renderCreatorPantsTiles(ui);
  },
  onColorChange: (ui) => {
    renderCreatorTorsoTiles(ui);
    renderCreatorNeckTiles(ui);
    renderCreatorPantsTiles(ui);
  }
};

const PANTS_CFG = {
  gridId: 'creator-pants-grid',
  colorsId: 'creator-pants-colors',
  styleKey: 'pantsStyle',
  defaultStyle: 'cargo_long',
  styleList: PANTS_STYLE_LIST,
  colorKey: 'pantsColor',
  defaultColor: '#18181b',
  colorList: PANTS_COLOR_LIST,
  supportsColor: doesPantsSupportColor,
  syncOnInit: true,
  renderTiles: (ui) => renderCreatorPantsTiles(ui),
  onStyleChange: (ui) => renderCreatorPantsTiles(ui),
  onColorChange: (ui) => renderCreatorPantsTiles(ui)
};

const SHOES_CFG = {
  gridId: 'creator-shoes-grid',
  colorsId: 'creator-shoes-colors',
  styleKey: 'shoesStyle',
  defaultStyle: 'combat_boots',
  styleList: SHOES_STYLE_LIST,
  colorKey: 'shoesColor',
  defaultColor: '#18181b',
  colorList: SHOES_COLOR_LIST,
  syncOnInit: true,
  renderTiles: (ui) => renderCreatorShoesTiles(ui),
  onStyleChange: (ui) => renderCreatorShoesTiles(ui),
  onColorChange: (ui) => renderCreatorShoesTiles(ui)
};

const JETPACK_CFG = {
  gridId: 'creator-jetpack-grid',
  colorsId: 'creator-jetpack-colors',
  styleKey: 'jetpackStyle',
  defaultStyle: 'classic',
  styleList: JETPACK_STYLE_LIST,
  colorKey: 'jetpackColor',
  defaultColor: '#00e5ff',
  colorList: JETPACK_COLOR_LIST,
  getSwatchTitle: (hexCol) => (JETPACK_COLOR_NAMES && JETPACK_COLOR_NAMES[hexCol]) || hexCol,
  syncOnInit: true,
  renderTiles: (ui) => renderCreatorJetpackTiles(ui),
  onStyleChange: (ui) => renderCreatorJetpackTiles(ui),
  onColorChange: (ui) => renderCreatorJetpackTiles(ui)
};

export function initCreatorHairUI(ui) { initTileSection(ui, HAIR_CFG); }
export function syncCreatorHairSelectionUI(ui) { syncTileSelection(ui, HAIR_CFG); }
export function renderCreatorHairTiles(ui) {
  const curColor = ui.appearance.hairColor || '#18181b';
  renderGridTiles('creator-hair-grid', 'hairStyle', 'buzzcut', (ctx, w, h, styleId) => {
    drawHeadHairPreview(ctx, w, h, styleId, curColor);
  });
}

export function initCreatorBeardUI(ui) { initTileSection(ui, BEARD_CFG); }
export function syncCreatorBeardSelectionUI(ui) { syncTileSelection(ui, BEARD_CFG); }
export function renderCreatorBeardTiles(ui) {
  const curBeardColor = ui.appearance.beardColor || ui.appearance.hairColor || '#18181b';
  const curHairStyle = ui.appearance.hairStyle || 'buzzcut';
  const curHairColor = ui.appearance.hairColor || '#18181b';
  renderGridTiles('creator-beard-grid', 'beardStyle', 'clean', (ctx, w, h, styleId) => {
    drawHeadBeardPreview(ctx, w, h, styleId, curBeardColor, curHairStyle, curHairColor);
  });
}

export function initCreatorHeadgearUI(ui) { initTileSection(ui, HEADGEAR_CFG); }
export function syncCreatorHeadgearSelectionUI(ui) { syncTileSelection(ui, HEADGEAR_CFG); }
export function renderCreatorHeadgearTiles(ui) {
  const curHeadgearColor = ui.appearance.headgearColor || '#18181b';
  const curHairStyle = ui.appearance.hairStyle || 'buzzcut';
  const curHairColor = ui.appearance.hairColor || '#18181b';
  const curBeardStyle = ui.appearance.beardStyle || 'clean';
  const curBeardColor = ui.appearance.beardColor || '#18181b';
  renderGridTiles('creator-headgear-grid', 'headgearStyle', 'none', (ctx, w, h, styleId) => {
    drawHeadHeadgearPreview(ctx, w, h, styleId, curHeadgearColor, curHairStyle, curHairColor, curBeardStyle, curBeardColor);
  });
}

export function initCreatorMaskUI(ui) { initTileSection(ui, MASK_CFG); }
export function syncCreatorMaskSelectionUI(ui) { syncTileSelection(ui, MASK_CFG); }
export function renderCreatorMaskTiles(ui) {
  const curMaskColor = ui.appearance.maskColor || '#18181b';
  const curHeadgearStyle = ui.appearance.headgearStyle || 'none';
  const curHeadgearColor = ui.appearance.headgearColor || '#18181b';
  const curHairStyle = ui.appearance.hairStyle || 'buzzcut';
  const curHairColor = ui.appearance.hairColor || '#18181b';
  const curBeardStyle = ui.appearance.beardStyle || 'clean';
  const curBeardColor = ui.appearance.beardColor || '#18181b';
  renderGridTiles('creator-mask-grid', 'maskStyle', 'none', (ctx, w, h, styleId) => {
    drawHeadMaskPreview(
      ctx, w, h, styleId, curMaskColor,
      curHeadgearStyle, curHeadgearColor,
      curHairStyle, curHairColor,
      curBeardStyle, curBeardColor
    );
  });
}

export function initCreatorNeckUI(ui) { initTileSection(ui, NECK_CFG); }
export function syncCreatorNeckSelectionUI(ui) { syncTileSelection(ui, NECK_CFG); }
export function renderCreatorNeckTiles(ui) {
  const curHeadgearStyle = ui.appearance.headgearStyle || 'none';
  const curHeadgearColor = ui.appearance.headgearColor || '#18181b';
  const curMaskStyle = ui.appearance.maskStyle || 'none';
  const curMaskColor = ui.appearance.maskColor || '#18181b';
  const curHairStyle = ui.appearance.hairStyle || 'buzzcut';
  const curHairColor = ui.appearance.hairColor || '#18181b';
  const curBeardStyle = ui.appearance.beardStyle || 'clean';
  const curBeardColor = ui.appearance.beardColor || '#18181b';
  renderGridTiles('creator-neck-grid', 'neckStyle', 'none', (ctx, w, h, styleId) => {
    drawHeadNeckPreview(
      ctx, w, h, styleId,
      curHeadgearStyle, curHeadgearColor,
      curMaskStyle, curMaskColor,
      curHairStyle, curHairColor,
      curBeardStyle, curBeardColor
    );
  });
}

export function initCreatorTorsoUI(ui) { initTileSection(ui, TORSO_CFG); }
export function syncCreatorTorsoSelectionUI(ui) { syncTileSelection(ui, TORSO_CFG); }
export function renderCreatorTorsoTiles(ui) {
  const curColor = ui.appearance.torsoColor || '#18181b';
  const visuals = { ...ui.appearance };
  renderGridTiles('creator-torso-grid', 'torsoStyle', 'short_sleeve', (ctx, w, h, styleId) => {
    drawTorsoPreview(ctx, w, h, styleId, curColor, visuals);
  });
}

export function initCreatorPantsUI(ui) { initTileSection(ui, PANTS_CFG); }
export function syncCreatorPantsSelectionUI(ui) { syncTileSelection(ui, PANTS_CFG); }
export function renderCreatorPantsTiles(ui) {
  const curColor = ui.appearance.pantsColor || '#18181b';
  const visuals = { ...ui.appearance };
  renderGridTiles('creator-pants-grid', 'pantsStyle', 'cargo_long', (ctx, w, h, styleId) => {
    drawPantsPreview(ctx, w, h, styleId, curColor, visuals);
  });
}

export function initCreatorShoesUI(ui) { initTileSection(ui, SHOES_CFG); }
export function syncCreatorShoesSelectionUI(ui) { syncTileSelection(ui, SHOES_CFG); }
export function renderCreatorShoesTiles(ui) {
  const curColor = ui.appearance.shoesColor || '#18181b';
  const visuals = { ...ui.appearance };
  renderGridTiles('creator-shoes-grid', 'shoesStyle', 'combat_boots', (ctx, w, h, styleId) => {
    drawShoesPreview(ctx, w, h, styleId, curColor, visuals);
  });
}

export function initCreatorJetpackUI(ui) { initTileSection(ui, JETPACK_CFG); }
export function syncCreatorJetpackSelectionUI(ui) { syncTileSelection(ui, JETPACK_CFG); }
export function renderCreatorJetpackTiles(ui) {
  const curColor = ui.appearance.jetpackColor || '#00e5ff';
  const visuals = { ...ui.appearance };
  const classId = ui.activeCreatorClass || 'RAPTOR';
  renderGridTiles('creator-jetpack-grid', 'jetpackStyle', 'classic', (ctx, w, h, styleId) => {
    drawPersonalGearPreview(ctx, w, h, classId, styleId, curColor, visuals);
  });
}

export function initAllCreatorTiles(ui) {
  initCreatorHairUI(ui);
  initCreatorBeardUI(ui);
  initCreatorHeadgearUI(ui);
  initCreatorMaskUI(ui);
  initCreatorNeckUI(ui);
  initCreatorTorsoUI(ui);
  initCreatorPantsUI(ui);
  initCreatorShoesUI(ui);
  initCreatorJetpackUI(ui);
}

export function syncAllCreatorSelectionsUI(ui) {
  syncCreatorHairSelectionUI(ui);
  syncCreatorBeardSelectionUI(ui);
  syncCreatorHeadgearSelectionUI(ui);
  syncCreatorMaskSelectionUI(ui);
  syncCreatorNeckSelectionUI(ui);
  syncCreatorTorsoSelectionUI(ui);
  syncCreatorPantsSelectionUI(ui);
  syncCreatorShoesSelectionUI(ui);
  syncCreatorJetpackSelectionUI(ui);
}

export function renderAllCreatorTiles(ui) {
  renderCreatorHairTiles(ui);
  renderCreatorBeardTiles(ui);
  renderCreatorHeadgearTiles(ui);
  renderCreatorMaskTiles(ui);
  renderCreatorNeckTiles(ui);
  renderCreatorTorsoTiles(ui);
  renderCreatorPantsTiles(ui);
  renderCreatorShoesTiles(ui);
  renderCreatorJetpackTiles(ui);
}
