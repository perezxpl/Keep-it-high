// =========================================================================
// ARENAS/ARENA2/VISUALPROPS.JS - DANE UKLADU KITBASHINGU ARENY 2 (V8C)
// Czysta tablica ARENA2_VISUAL_PROPS gotowa na eksport z panelu DEV (EDYTOR RUR),
// z zapisem wersji roboczej w localStorage i ukrywaniem starych rur.
// =========================================================================

import { getKitbashSpriteDef } from './kitbashCatalog.js';

export const ARENA2_KITBASH_DRAFT_KEY = 'arena2_kitbash_draft_v2';
const LEGACY_DRAFT_KEY = 'arena2_kitbash_draft_v1';

export const ARENA2_VISUAL_PROPS = [
  { id: 'prop_1', name: 'P1 Miedz Prosta', sprite: 'cu_pipe', layer: 'plan1', x: -14, y: 234, w: 465, h: 69, rot: 180, flipX: false },
  { id: 'prop_8', name: 'P1 Spaw Miedz', sprite: 'cu_weld_ring', layer: 'foreground', x: 440, y: 232, w: 16, h: 70, rot: 180, flipX: false },
  { id: 'prop_10', name: 'P1 Miedz Peknieta', sprite: 'cu_rupture_end', layer: 'plan1', x: 445, y: 234, w: 169, h: 69, rot: 180, flipX: true },
  { id: 'prop_11', name: 'P1 Miedz Peknieta', sprite: 'cu_rupture_end', layer: 'plan1', x: 745, y: 237, w: 232, h: 67, rot: 0, flipX: true },
  { id: 'prop_12', name: 'P1 Miedz Kolanko', sprite: 'cu_elbow', layer: 'plan1', x: 1426, y: 237, w: 115, h: 109, rot: 0, flipX: false },
  { id: 'prop_13', name: 'P1 Miedz Prosta', sprite: 'cu_pipe', layer: 'plan1', x: 965, y: 237, w: 464, h: 66, rot: 0, flipX: false },
  { id: 'prop_14', name: 'P1 Mufa Miedz', sprite: 'cu_collar_riveted', layer: 'plan1', x: 941, y: 235, w: 50, h: 69, rot: 0, flipX: false },
  { id: 'prop_15', name: 'P1 Spaw Miedz', sprite: 'cu_weld_ring', layer: 'plan1', x: 1418, y: 235, w: 16, h: 70, rot: 180, flipX: false },
  { id: 'prop_16', name: 'P1 Miedz Prosta', sprite: 'cu_pipe', layer: 'plan1', x: 1477, y: 339, w: 64, h: 201, rot: 90, flipX: false },
  { id: 'prop_17', name: 'P1 Miedz Kolanko', sprite: 'cu_elbow', layer: 'plan1', x: 1477, y: 527, w: 106, h: 113, rot: 270, flipX: true },
  { id: 'prop_18', name: 'P1 Miedz Peknieta', sprite: 'cu_rupture_end', layer: 'plan1', x: 1576, y: 577, w: 277, h: 63, rot: 0, flipX: false },
  { id: 'prop_19', name: 'P1 Spaw Miedz', sprite: 'cu_weld_ring', layer: 'plan1', x: 1566, y: 576, w: 18, h: 65, rot: 0, flipX: false },
  { id: 'prop_20', name: 'P1 Spaw Miedz (kopia)', sprite: 'cu_weld_ring', layer: 'plan1', x: 1475, y: 520, w: 69, h: 18, rot: 90, flipX: false },
  { id: 'prop_21', name: 'P1 Spaw Miedz (kopia)', sprite: 'cu_weld_ring', layer: 'plan1', x: 1475, y: 331, w: 68, h: 18, rot: 90, flipX: false },
  { id: 'prop_24', name: 'P1 Miedz Kolanko', sprite: 'cu_elbow', layer: 'foreground', x: 764, y: 666, w: 415, h: 350, rot: 0, flipX: false },
  { id: 'prop_30', name: 'P1 Miedz Dziura Gora (kopia)', sprite: 'cu_breach_top', layer: 'foreground', x: 950, y: 1009, w: 248, h: 474, rot: 90, flipX: false },
  { id: 'prop_33', name: 'P1 Miedz Kolanko (kopia)', sprite: 'cu_elbow', layer: 'foreground', x: 949, y: 1454, w: 414, h: 358, rot: 180, flipX: false },
  { id: 'prop_38', name: 'P1 Mufa Miedz (kopia) (kopia)', sprite: 'cu_collar_riveted', layer: 'foreground', x: 945, y: 961, w: 241, h: 86, rot: 90, flipX: false },
  { id: 'prop_39', name: 'P1 Mufa Miedz (kopia) (kopia) (kopia)', sprite: 'cu_collar_riveted', layer: 'foreground', x: 946, y: 1431, w: 241, h: 86, rot: 90, flipX: false },
  { id: 'prop_41', name: 'P1 Mufa Miedz (kopia) (kopia) (kopia) (kopia)', sprite: 'cu_collar_riveted', layer: 'foreground', x: 1313, y: 1584, w: 91, h: 233, rot: 180, flipX: false },
  { id: 'prop_42', name: 'P1 Miedz Prosta', sprite: 'cu_pipe', layer: 'plan1', x: 128, y: 1089, w: 607, h: 86, rot: 0, flipX: false },
  { id: 'prop_43', name: 'P1 Miedz Prosta', sprite: 'cu_pipe', layer: 'plan1', x: 671, y: 1368, w: 302, h: 80, rot: 0, flipX: false },
  { id: 'prop_44', name: 'P1 Miedz Prosta', sprite: 'cu_pipe', layer: 'plan1', x: 400, y: 1606, w: 226, h: 81, rot: 0, flipX: false },
  { id: 'prop_45', name: 'P1 Miedz Prosta (kopia)', sprite: 'cu_pipe', layer: 'plan1', x: 770, y: 1608, w: 243, h: 80, rot: 0, flipX: false },
  { id: 'prop_49', name: 'P1 Miedz Kolanko', sprite: 'cu_elbow', layer: 'foreground', x: 212, y: 1973, w: 396, h: 361, rot: 180, flipX: false },
  { id: 'prop_51', name: 'P1 Miedz Prosta (kopia)', sprite: 'cu_pipe', layer: 'plan1', x: 452, y: 1873, w: 523, h: 73, rot: 0, flipX: false },
  { id: 'prop_54', name: 'P1 Miedz Dziura Gora', sprite: 'breach_top_3', layer: 'foreground', x: 584, y: 2090, w: 499, h: 258, rot: 0, flipX: false },
  { id: 'prop_55', name: 'P1 Miedz Prosta', sprite: 'breach_win_3', layer: 'foreground', x: 1057, y: 2102, w: 570, h: 238, rot: 0, flipX: false },
  { id: 'prop_59', name: 'P1 Mufa Miedz (kopia) (kopia)', sprite: 'cu_collar_riveted', layer: 'foreground', x: 551, y: 2098, w: 107, h: 238, rot: 180, flipX: false },
  { id: 'prop_61', name: 'P1 Miedz Prosta', sprite: 'cu_pipe', layer: 'plan1', x: 1316, y: 1275, w: 447, h: 64, rot: 0, flipX: false },
  { id: 'prop_62', name: 'P1 Miedz Kolanko', sprite: 'cu_elbow', layer: 'plan1', x: 1759, y: 1276, w: 125, h: 106, rot: 0, flipX: false },
  { id: 'prop_63', name: 'P1 Miedz Kolanko (kopia)', sprite: 'cu_elbow', layer: 'plan1', x: 1815, y: 1535, w: 125, h: 106, rot: 180, flipX: false },
  { id: 'prop_64', name: 'P1 Miedz Prosta', sprite: 'cu_pipe', layer: 'plan1', x: 1815, y: 1373, w: 69, h: 171, rot: 270, flipX: false },
  { id: 'prop_67', name: 'P1 Miedz Prosta (kopia)', sprite: 'cu_pipe', layer: 'plan1', x: 1935, y: 1583, w: 201, h: 59, rot: 0, flipX: false },
  { id: 'prop_68', name: 'P1 Miedz Kolanko', sprite: 'cu_elbow', layer: 'plan1', x: 2196, y: 1276, w: 116, h: 127, rot: 270, flipX: false },
  { id: 'prop_69', name: 'P1 Miedz Prosta', sprite: 'cu_pipe', layer: 'plan1', x: 2306, y: 1276, w: 195, h: 70, rot: 0, flipX: false },
  { id: 'prop_70', name: 'P1 Miedz Prosta', sprite: 'cu_pipe', layer: 'plan1', x: 2196, y: 1396, w: 71, h: 288, rot: 90, flipX: false },
  { id: 'prop_71', name: 'P1 Miedz Kolanko', sprite: 'cu_elbow', layer: 'plan1', x: 2197, y: 1669, w: 129, h: 115, rot: 180, flipX: false },
  { id: 'prop_72', name: 'P1 Miedz Prosta (kopia)', sprite: 'cu_pipe', layer: 'plan1', x: 2313, y: 1714, w: 269, h: 70, rot: 0, flipX: false },
  { id: 'prop_73', name: 'P1 Spaw Miedz', sprite: 'cu_weld_ring', layer: 'plan1', x: 1747, y: 1273, w: 20, h: 71, rot: 0, flipX: false },
  { id: 'prop_74', name: 'P1 Spaw Miedz (kopia)', sprite: 'cu_weld_ring', layer: 'plan1', x: 1815, y: 1361, w: 71, h: 20, rot: 90, flipX: false },
  { id: 'prop_75', name: 'P1 Spaw Miedz (kopia) (kopia)', sprite: 'cu_weld_ring', layer: 'plan1', x: 1813, y: 1533, w: 75, h: 20, rot: 90, flipX: false },
  { id: 'prop_76', name: 'P1 Spaw Miedz (kopia) (kopia) (kopia)', sprite: 'cu_weld_ring', layer: 'plan1', x: 1925, y: 1576, w: 16, h: 69, rot: 0, flipX: false },
  { id: 'prop_78', name: 'P1 Spaw Miedz (kopia) (kopia) (kopia) (kopia)', sprite: 'cu_weld_ring', layer: 'plan1', x: 2304, y: 1712, w: 18, h: 74, rot: 0, flipX: false },
  { id: 'prop_79', name: 'P1 Spaw Miedz (kopia) (kopia) (kopia) (kopia) (kopia)', sprite: 'cu_weld_ring', layer: 'plan1', x: 2194, y: 1659, w: 77, h: 18, rot: 90, flipX: false },
  { id: 'prop_80', name: 'P1 Spaw Miedz (kopia) (kopia) (kopia) (kopia) (kopia) (kopia)', sprite: 'cu_weld_ring', layer: 'plan1', x: 2193, y: 1390, w: 77, h: 18, rot: 90, flipX: false },
  { id: 'prop_81', name: 'P1 Spaw Miedz (kopia) (kopia) (kopia) (kopia) (kopia) (kopia) (kopia)', sprite: 'cu_weld_ring', layer: 'plan1', x: 2295, y: 1273, w: 18, h: 75, rot: 0, flipX: false },
  { id: 'prop_82', name: 'P1 Miedz Prosta', sprite: 'cu_pipe', layer: 'plan1', x: 1226, y: 915, w: 594, h: 67, rot: 0, flipX: false },
  { id: 'prop_83', name: 'P1 Miedz Prosta (kopia)', sprite: 'cu_pipe', layer: 'plan1', x: 1971, y: 914, w: 540, h: 69, rot: 0, flipX: false },
  { id: 'prop_84', name: 'P1 Miedz Kolanko', sprite: 'cu_elbow', layer: 'plan1', x: 2405, y: 175, w: 116, h: 101, rot: 0, flipX: false },
  { id: 'prop_85', name: 'P1 Miedz Prosta', sprite: 'cu_pipe', layer: 'plan1', x: 2074, y: 174, w: 335, h: 67, rot: 0, flipX: false },
  { id: 'prop_86', name: 'P1 Miedz Prosta', sprite: 'cu_pipe', layer: 'plan1', x: 2457, y: 274, w: 63, h: 72, rot: 90, flipX: false },
  { id: 'prop_88', name: 'P1 Spaw Miedz', sprite: 'cu_weld_ring', layer: 'plan1', x: 2394, y: 174, w: 17, h: 67, rot: 0, flipX: false },
  { id: 'prop_89', name: 'P1 Spaw Miedz (kopia)', sprite: 'cu_weld_ring', layer: 'plan1', x: 2456, y: 264, w: 67, h: 17, rot: 90, flipX: false },
  { id: 'prop_91', name: 'P1 Miedz Dziura Dol', sprite: 'cu_breach_bot', layer: 'foreground', x: 1965, y: 336, w: 483, h: 223, rot: 0, flipX: false },
  { id: 'prop_92', name: 'P1 Miedz Peknieta', sprite: 'cu_rupture_end', layer: 'foreground', x: 1821, y: 336, w: 202, h: 205, rot: 0, flipX: true },
  { id: 'prop_93', name: 'P1 Mufa Miedz', sprite: 'cu_collar_riveted', layer: 'foreground', x: 1968, y: 331, w: 68, h: 216, rot: 0, flipX: false },
  { id: 'prop_94', name: 'P1 Miedz Kolanko', sprite: 'cu_elbow', layer: 'foreground', x: 2390, y: 337, w: 400, h: 333, rot: 0, flipX: false },
  { id: 'prop_95', name: 'P1 Miedz Kolanko (kopia)', sprite: 'cu_elbow', layer: 'foreground', x: 2568, y: 606, w: 400, h: 333, rot: 180, flipX: false },
  { id: 'prop_96', name: 'P1 Miedz Dziura Gora', sprite: 'cu_breach_top', layer: 'foreground', x: 2965, y: 722, w: 533, h: 224, rot: 0, flipX: false },
  { id: 'prop_100', name: 'P1 Mufa Miedz (kopia)', sprite: 'cu_collar_riveted', layer: 'foreground', x: 2924, y: 731, w: 78, h: 221, rot: 0, flipX: false },
  { id: 'prop_101', name: 'P1 Mufa Miedz (kopia) (kopia)', sprite: 'cu_collar_riveted', layer: 'foreground', x: 2564, y: 592, w: 229, h: 68, rot: 90, flipX: false },
  { id: 'prop_102', name: 'P1 Mufa Miedz (kopia) (kopia) (kopia)', sprite: 'cu_collar_riveted', layer: 'foreground', x: 2418, y: 335, w: 62, h: 207, rot: 180, flipX: false },
  { id: 'prop_103', name: 'P1 Miedz Prosta', sprite: 'cu_pipe', layer: 'plan1', x: 2872, y: 335, w: 471, h: 65, rot: 0, flipX: false },
  { id: 'prop_104', name: 'P1 Miedz Kolanko', sprite: 'cu_elbow', layer: 'plan1', x: 3731, y: 339, w: 108, h: 103, rot: 0, flipX: false },
  { id: 'prop_105', name: 'P1 Miedz Prosta', sprite: 'cu_pipe', layer: 'plan1', x: 3494, y: 338, w: 246, h: 64, rot: 0, flipX: false },
  { id: 'prop_106', name: 'P1 Miedz Prosta (kopia)', sprite: 'cu_pipe', layer: 'plan1', x: 3779, y: 431, w: 59, h: 270, rot: 90, flipX: false },
  { id: 'prop_107', name: 'P1 Miedz Prosta', sprite: 'cu_pipe', layer: 'plan1', x: 3069, y: 1054, w: 719, h: 69, rot: 180, flipX: false },
  { id: 'prop_109', name: 'P1 Miedz Dziura Dol', sprite: 'cu_breach_bot', layer: 'foreground', x: 3036, y: 1236, w: 537, h: 228, rot: 0, flipX: false },
  { id: 'prop_110', name: 'P1 Miedz Kolanko', sprite: 'cu_elbow', layer: 'foreground', x: 2683, y: 1238, w: 330, h: 369, rot: 270, flipX: false },
  { id: 'prop_112', name: 'P1 Miedz Dziura Gora', sprite: 'breach_top_4', layer: 'foreground', x: 2660, y: 1571, w: 226, h: 415, rot: 270, flipX: false },
  { id: 'prop_113', name: 'P1 Miedz Kolanko', sprite: 'cu_elbow', layer: 'foreground', x: 2547, y: 1951, w: 337, h: 382, rot: 90, flipX: false },
  { id: 'prop_114', name: 'P1 Miedz Dziura Dol', sprite: 'cu_breach_bot', layer: 'foreground', x: 2011, y: 2099, w: 588, h: 234, rot: 180, flipX: false },
  { id: 'prop_115', name: 'P1 Miedz Peknieta', sprite: 'endcap_torn_1', layer: 'foreground', x: 1851, y: 2106, w: 258, h: 244, rot: 180, flipX: false },
  { id: 'prop_116', name: 'P1 Mufa Miedz', sprite: 'cu_collar_riveted', layer: 'foreground', x: 2049, y: 2114, w: 66, h: 218, rot: 0, flipX: false },
  { id: 'prop_117', name: 'P1 Mufa Miedz (kopia)', sprite: 'cu_collar_riveted', layer: 'foreground', x: 2543, y: 2112, w: 66, h: 224, rot: 0, flipX: false },
  { id: 'prop_118', name: 'P1 Mufa Miedz (kopia) (kopia)', sprite: 'cu_collar_riveted', layer: 'foreground', x: 2673, y: 1930, w: 217, h: 69, rot: 90, flipX: false },
  { id: 'prop_119', name: 'P1 Mufa Miedz (kopia) (kopia) (kopia)', sprite: 'cu_collar_riveted', layer: 'foreground', x: 2676, y: 1553, w: 213, h: 67, rot: 90, flipX: false },
  { id: 'prop_120', name: 'P1 Mufa Miedz (kopia) (kopia) (kopia) (kopia)', sprite: 'cu_collar_riveted', layer: 'foreground', x: 2991, y: 1233, w: 67, h: 213, rot: 180, flipX: false },
  { id: 'prop_121', name: 'P1 Spaw Miedz', sprite: 'cu_weld_ring', layer: 'plan1', x: 3727, y: 337, w: 16, h: 65, rot: 0, flipX: false },
  { id: 'prop_122', name: 'P1 Spaw Miedz (kopia)', sprite: 'cu_weld_ring', layer: 'plan1', x: 3779, y: 426, w: 59, h: 16, rot: 90, flipX: false },
  { id: 'prop_124', name: 'P2 Stal Prosta', sprite: 'st_pipe', layer: 'plan2', x: 678, y: 1114, w: 57, h: 289, rot: 90, flipX: false },
  { id: 'prop_125', name: 'P2 Stal Prosta', sprite: 'st_pipe', layer: 'plan2', x: 639, y: 1496, w: 118, h: 54, rot: 0, flipX: false },
  { id: 'prop_126', name: 'P2 Stal Kolanko', sprite: 'st_elbow', layer: 'plan2', x: 738, y: 1496, w: 89, h: 89, rot: 0, flipX: false },
  { id: 'prop_128', name: 'P2 Stal Kolanko (kopia)', sprite: 'st_elbow', layer: 'plan2', x: 567, y: 1496, w: 89, h: 89, rot: 0, flipX: true },
  { id: 'prop_129', name: 'P2 Stal Prosta (kopia)', sprite: 'st_pipe', layer: 'plan2', x: 567, y: 1579, w: 50, h: 46, rot: 270, flipX: false },
  { id: 'prop_131', name: 'P2 Stal Prosta (kopia) (kopia)', sprite: 'st_pipe', layer: 'plan2', x: 777, y: 1580, w: 50, h: 46, rot: 90, flipX: false },
  { id: 'prop_132', name: 'P2 Stal Prosta', sprite: 'st_pipe', layer: 'plan2', x: 462, y: 1919, w: 50, h: 211, rot: 90, flipX: false },
  { id: 'prop_133', name: 'P2 Stal Prosta (kopia)', sprite: 'st_pipe', layer: 'plan2', x: 915, y: 1928, w: 50, h: 211, rot: 270, flipX: true },
  { id: 'prop_134', name: 'P2 Spaw Stal', sprite: 'st_weld_ring', layer: 'plan2', x: 728, y: 1496, w: 18, h: 54, rot: 0, flipX: false },
  { id: 'prop_135', name: 'P2 Spaw Stal (kopia)', sprite: 'st_weld_ring', layer: 'plan2', x: 646, y: 1496, w: 18, h: 54, rot: 0, flipX: true },
  { id: 'prop_136', name: 'P2 Spaw Stal (kopia) (kopia)', sprite: 'st_weld_ring', layer: 'plan2', x: 566, y: 1571, w: 52, h: 17, rot: 270, flipX: true },
  { id: 'prop_138', name: 'P2 Spaw Stal (kopia) (kopia) (kopia)', sprite: 'st_weld_ring', layer: 'plan2', x: 775, y: 1570, w: 52, h: 17, rot: 270, flipX: true },
  { id: 'prop_144', name: 'P2 Stal Kolanko', sprite: 'st_elbow', layer: 'plan2', x: 727, y: 91, w: 89, h: 88, rot: 0, flipX: false },
  { id: 'prop_145', name: 'P2 Stal Kolanko (kopia)', sprite: 'st_elbow', layer: 'plan2', x: 534, y: 91, w: 89, h: 88, rot: 0, flipX: true },
  { id: 'prop_146', name: 'P2 Stal Prosta', sprite: 'st_pipe', layer: 'plan2', x: 618, y: 91, w: 114, h: 53, rot: 0, flipX: false },
  { id: 'prop_147', name: 'P2 Stal Prosta (kopia)', sprite: 'st_pipe', layer: 'plan2', x: 534, y: 166, w: 50, h: 73, rot: 270, flipX: false },
  { id: 'prop_148', name: 'P2 Stal Prosta (kopia) (kopia)', sprite: 'st_pipe', layer: 'plan2', x: 766, y: 171, w: 50, h: 73, rot: 90, flipX: true },
  { id: 'prop_149', name: 'P2 Spaw Stal', sprite: 'st_weld_ring', layer: 'plan2', x: 609, y: 91, w: 16, h: 54, rot: 0, flipX: false },
  { id: 'prop_150', name: 'P2 Spaw Stal (kopia)', sprite: 'st_weld_ring', layer: 'plan2', x: 724, y: 91, w: 16, h: 54, rot: 0, flipX: true },
  { id: 'prop_151', name: 'P2 Spaw Stal (kopia) (kopia)', sprite: 'st_weld_ring', layer: 'plan2', x: 764, y: 164, w: 54, h: 16, rot: 90, flipX: false },
  { id: 'prop_152', name: 'P2 Spaw Stal (kopia) (kopia) (kopia)', sprite: 'st_weld_ring', layer: 'plan2', x: 532, y: 160, w: 54, h: 16, rot: 90, flipX: false },
  { id: 'prop_153', name: 'P2 Stal Prosta', sprite: 'st_pipe', layer: 'plan2', x: 2097, y: 1620, w: 55, h: 566, rot: 90, flipX: false },
  { id: 'prop_154', name: 'P2 Stal Prosta', sprite: 'st_pipe', layer: 'plan2', x: 2531, y: 1723, w: 270, h: 51, rot: 0, flipX: false },
  { id: 'prop_155', name: 'P1 Miedz Kolanko', sprite: 'cu_elbow', layer: 'plan1', x: 3421, y: 1675, w: 118, h: 106, rot: 0, flipX: false },
  { id: 'prop_156', name: 'P1 Miedz Prosta', sprite: 'cu_pipe', layer: 'plan1', x: 2958, y: 1676, w: 137, h: 65, rot: 0, flipX: false },
  { id: 'prop_157', name: 'P1 Miedz Trojnik', sprite: 'cu_tee', layer: 'plan1', x: 3075, y: 1675, w: 257, h: 107, rot: 0, flipX: false },
  { id: 'prop_158', name: 'P1 Miedz Prosta (kopia)', sprite: 'cu_pipe', layer: 'plan1', x: 3324, y: 1675, w: 102, h: 65, rot: 0, flipX: false },
  { id: 'prop_159', name: 'P1 Miedz Prosta', sprite: 'cu_pipe', layer: 'plan1', x: 3474, y: 1773, w: 64, h: 212, rot: 90, flipX: false },
  { id: 'prop_160', name: 'P1 Miedz Kolanko', sprite: 'cu_elbow', layer: 'plan1', x: 3475, y: 1966, w: 106, h: 114, rot: 270, flipX: true },
  { id: 'prop_161', name: 'P1 Miedz Prosta', sprite: 'cu_pipe', layer: 'plan1', x: 3573, y: 2016, w: 264, h: 64, rot: 0, flipX: false },
  { id: 'prop_162', name: 'P1 Spaw Miedz', sprite: 'cu_weld_ring', layer: 'plan1', x: 3065, y: 1672, w: 18, h: 72, rot: 0, flipX: false },
  { id: 'prop_163', name: 'P1 Spaw Miedz (kopia)', sprite: 'cu_weld_ring', layer: 'plan1', x: 3315, y: 1673, w: 16, h: 69, rot: 0, flipX: false },
  { id: 'prop_164', name: 'P1 Spaw Miedz (kopia) (kopia)', sprite: 'cu_weld_ring', layer: 'plan1', x: 3414, y: 1673, w: 16, h: 69, rot: 0, flipX: false },
  { id: 'prop_165', name: 'P1 Spaw Miedz (kopia) (kopia) (kopia)', sprite: 'cu_weld_ring', layer: 'plan1', x: 3472, y: 1767, w: 69, h: 16, rot: 90, flipX: false },
  { id: 'prop_166', name: 'P1 Spaw Miedz (kopia) (kopia) (kopia) (kopia)', sprite: 'cu_weld_ring', layer: 'plan1', x: 3473, y: 1960, w: 69, h: 16, rot: 90, flipX: false },
  { id: 'prop_167', name: 'P1 Spaw Miedz (kopia) (kopia) (kopia) (kopia) (kopia)', sprite: 'cu_weld_ring', layer: 'plan1', x: 3566, y: 2014, w: 16, h: 69, rot: 0, flipX: false },
  { id: 'prop_168', name: 'P1 Miedz Prosta', sprite: 'cu_pipe', layer: 'plan1', x: 2953, y: 2017, w: 378, h: 63, rot: 0, flipX: false },
  { id: 'prop_169', name: 'P2 Stal Trojnik', sprite: 'st_tee', layer: 'plan2', x: 1758, y: 696, w: 92, h: 184, rot: 270, flipX: false },
  { id: 'prop_170', name: 'P2 Stal Prosta', sprite: 'st_pipe', layer: 'plan2', x: 1758, y: 633, w: 56, h: 74, rot: 270, flipX: false },
  { id: 'prop_172', name: 'P2 Stal Prosta (kopia)', sprite: 'st_pipe', layer: 'plan2', x: 1758, y: 876, w: 56, h: 74, rot: 270, flipX: false },
  { id: 'prop_173', name: 'P2 Stal Prosta (kopia) (kopia)', sprite: 'st_pipe', layer: 'plan2', x: 1845, y: 761, w: 94, h: 53, rot: 180, flipX: false },
  { id: 'prop_174', name: 'P2 Stal Kolanko', sprite: 'st_elbow', layer: 'plan2', x: 1933, y: 761, w: 98, h: 87, rot: 0, flipX: false },
  { id: 'prop_175', name: 'P2 Stal Prosta (kopia) (kopia)', sprite: 'st_pipe', layer: 'plan2', x: 1976, y: 843, w: 56, h: 74, rot: 270, flipX: false },
  { id: 'prop_177', name: 'P2 Spaw Stal', sprite: 'st_weld_ring', layer: 'plan2', x: 1757, y: 870, w: 60, h: 18, rot: 90, flipX: false },
  { id: 'prop_178', name: 'P2 Spaw Stal (kopia)', sprite: 'st_weld_ring', layer: 'plan2', x: 1756, y: 695, w: 60, h: 18, rot: 90, flipX: false },
  { id: 'prop_179', name: 'P2 Spaw Stal (kopia) (kopia)', sprite: 'st_weld_ring', layer: 'plan2', x: 1836, y: 758, w: 17, h: 59, rot: 180, flipX: false },
  { id: 'prop_180', name: 'P2 Spaw Stal (kopia) (kopia) (kopia)', sprite: 'st_weld_ring', layer: 'plan2', x: 1925, y: 758, w: 17, h: 59, rot: 180, flipX: true },
  { id: 'prop_181', name: 'P2 Spaw Stal (kopia) (kopia) (kopia) (kopia)', sprite: 'st_weld_ring', layer: 'plan2', x: 1974, y: 835, w: 59, h: 17, rot: 270, flipX: true },
  { id: 'prop_183', name: 'P2 Stal Prosta (kopia)', sprite: 'st_pipe', layer: 'plan2', x: 1232, y: 276, w: 58, h: 528, rot: 90, flipX: false },
  { id: 'prop_184', name: 'P2 Stal Prosta (kopia) (kopia)', sprite: 'st_pipe', layer: 'plan2', x: 1232, y: 791, w: 58, h: 643, rot: 90, flipX: false },
  { id: 'prop_186', name: 'P2 Zaslepka Stal', sprite: 'st_end_cap', layer: 'plan2', x: 1228, y: 1418, w: 65, h: 48, rot: 90, flipX: false },
  { id: 'prop_187', name: 'P2 Spaw Stal', sprite: 'st_weld_ring', layer: 'plan2', x: 1229, y: 789, w: 63, h: 18, rot: 90, flipX: false },
  { id: 'prop_188', name: 'P1 Miedz Prosta', sprite: 'cu_pipe', layer: 'plan1', x: -82, y: 2316, w: 1376, h: 86, rot: 0, flipX: false },
  { id: 'prop_189', name: 'P1 Miedz Prosta (kopia)', sprite: 'cu_pipe', layer: 'plan1', x: 1265, y: 2324, w: 1376, h: 86, rot: 0, flipX: false },
  { id: 'prop_190', name: 'P1 Miedz Prosta (kopia) (kopia)', sprite: 'cu_pipe', layer: 'plan1', x: 2596, y: 2319, w: 1436, h: 85, rot: 0, flipX: false },
  { id: 'prop_191', name: 'P1 Spaw Miedz', sprite: 'cu_weld_ring', layer: 'plan1', x: 2598, y: 2308, w: 26, h: 106, rot: 0, flipX: false },
  { id: 'prop_192', name: 'P1 Spaw Miedz (kopia)', sprite: 'cu_weld_ring', layer: 'plan1', x: 1261, y: 2324, w: 27, h: 85, rot: 0, flipX: false },
  { id: 'prop_193', name: 'P2 Stal Prosta', sprite: 'st_pipe', layer: 'plan2', x: 3783, y: 684, w: 47, h: 414, rot: 90, flipX: false },
  { id: 'prop_194', name: 'P2 Stal Prosta (kopia)', sprite: 'st_pipe', layer: 'plan2', x: 3784, y: 1090, w: 47, h: 414, rot: 90, flipX: false },
  { id: 'prop_195', name: 'P2 Stal Prosta (kopia) (kopia)', sprite: 'st_pipe', layer: 'plan2', x: 3784, y: 1471, w: 47, h: 414, rot: 90, flipX: false },
  { id: 'prop_196', name: 'P2 Stal Prosta (kopia) (kopia) (kopia)', sprite: 'st_pipe', layer: 'plan2', x: 3784, y: 1877, w: 46, h: 456, rot: 90, flipX: false },
  { id: 'prop_198', name: 'P2 Spaw Stal', sprite: 'st_weld_ring', layer: 'plan2', x: 3782, y: 1870, w: 50, h: 16, rot: 90, flipX: false },
  { id: 'prop_199', name: 'P2 Spaw Stal (kopia)', sprite: 'st_weld_ring', layer: 'plan2', x: 3783, y: 1467, w: 50, h: 16, rot: 90, flipX: false },
  { id: 'prop_201', name: 'P2 Stal Prosta', sprite: 'st_pipe', layer: 'plan2', x: 3273, y: 2025, w: 541, h: 47, rot: 0, flipX: false },
  { id: 'prop_202', name: 'P1 Flansza Miedz', sprite: 'cu_flange', layer: 'plan1', x: 2945, y: 2011, w: 56, h: 77, rot: 180, flipX: false },
  { id: 'prop_203', name: 'P1 Spaw Miedz', sprite: 'cu_weld_ring', layer: 'plan1', x: 2992, y: 2015, w: 16, h: 66, rot: 180, flipX: false },
  { id: 'prop_204', name: 'P2 Stal Prosta (kopia)', sprite: 'st_pipe', layer: 'plan2', x: 2961, y: 1425, w: 51, h: 302, rot: 90, flipX: false },
  { id: 'prop_205', name: 'P2 Stal Prosta (kopia) (kopia)', sprite: 'st_pipe', layer: 'plan2', x: 3009, y: 1086, w: 50, h: 176, rot: 90, flipX: false },
  { id: 'prop_206', name: 'P1 Flansza Miedz', sprite: 'cu_flange', layer: 'plan1', x: 2462, y: 906, w: 48, h: 84, rot: 0, flipX: false },
  { id: 'prop_207', name: 'P1 Spaw Miedz', sprite: 'cu_weld_ring', layer: 'plan1', x: 2451, y: 913, w: 16, h: 72, rot: 0, flipX: false },
  { id: 'prop_208', name: 'P2 Stal Prosta', sprite: 'st_pipe', layer: 'plan2', x: 3368, y: 173, w: 97, h: 45, rot: 0, flipX: false },
  { id: 'prop_210', name: 'P2 Stal Prosta (kopia) (kopia)', sprite: 'st_pipe', layer: 'plan2', x: 3288, y: 253, w: 48, h: 95, rot: 270, flipX: false },
  { id: 'prop_212', name: 'P2 Stal Kolanko (kopia)', sprite: 'st_elbow', layer: 'plan2', x: 3288, y: 172, w: 81, h: 85, rot: 270, flipX: false },
  { id: 'prop_213', name: 'P2 Stal Prosta (kopia) (kopia) (kopia)', sprite: 'st_pipe', layer: 'plan2', x: 3497, y: 248, w: 48, h: 95, rot: 90, flipX: true },
  { id: 'prop_214', name: 'P2 Stal Kolanko (kopia) (kopia)', sprite: 'st_elbow', layer: 'plan2', x: 3464, y: 172, w: 81, h: 85, rot: 90, flipX: true },
  { id: 'prop_215', name: 'P2 Spaw Stal', sprite: 'st_weld_ring', layer: 'plan2', x: 3356, y: 171, w: 16, h: 50, rot: 0, flipX: false },
  { id: 'prop_216', name: 'P2 Spaw Stal (kopia)', sprite: 'st_weld_ring', layer: 'plan2', x: 3452, y: 172, w: 16, h: 48, rot: 0, flipX: false },
  { id: 'prop_218', name: 'P2 Spaw Stal (kopia) (kopia)', sprite: 'st_weld_ring', layer: 'plan2', x: 3495, y: 245, w: 52, h: 16, rot: 90, flipX: false },
  { id: 'prop_219', name: 'P2 Spaw Stal (kopia) (kopia) (kopia)', sprite: 'st_weld_ring', layer: 'plan2', x: 3286, y: 244, w: 52, h: 16, rot: 90, flipX: false },
  { id: 'prop_220', name: 'P2 Stal Prosta (kopia) (kopia)', sprite: 'st_pipe', layer: 'plan2', x: 2445, y: 955, w: 42, h: 339, rot: 90, flipX: false },
  { id: 'prop_221', name: 'P2 Stal Prosta (kopia) (kopia)', sprite: 'st_pipe', layer: 'plan2', x: 138, y: 599, w: 58, h: 528, rot: 90, flipX: false },
  { id: 'prop_222', name: 'P2 Stal Prosta (kopia) (kopia) (kopia)', sprite: 'st_pipe', layer: 'plan2', x: 139, y: 253, w: 57, h: 383, rot: 90, flipX: false },
  { id: 'prop_225', name: 'P2 Spaw Stal', sprite: 'st_weld_ring', layer: 'plan2', x: 137, y: 619, w: 60, h: 21, rot: 90, flipX: false },
  { id: 'prop_229', name: 'P1 Koncowka Cienka', sprite: 'endcap_thin_torn', layer: 'foreground', x: 194, y: 655, w: 227, h: 229, rot: 180, flipX: false },
  { id: 'prop_230', name: 'FG Wyrwa Gora 2', sprite: 'breach_top_2', layer: 'foreground', x: 363, y: 647, w: 482, h: 241, rot: 0, flipX: false },
  { id: 'prop_234', name: 'P1 Mufa Miedz (kopia) (kopia) (kopia)', sprite: 'cu_collar_riveted', layer: 'foreground', x: 788, y: 656, w: 91, h: 231, rot: 180, flipX: false },
  { id: 'prop_235', name: 'P1 Mufa Miedz (kopia) (kopia) (kopia) (kopia)', sprite: 'cu_collar_riveted', layer: 'foreground', x: 329, y: 652, w: 91, h: 231, rot: 180, flipX: false },
  { id: 'prop_237', name: 'P1 Koncowka Kolnierz', sprite: 'endcap_flange', layer: 'foreground', x: 1393, y: 1560, w: 356, h: 283, rot: 0, flipX: false },
  { id: 'prop_238', name: 'P1 Miedz Peknieta (kopia)', sprite: 'endcap_torn_1', layer: 'foreground', x: 1571, y: 2104, w: 218, h: 232, rot: 0, flipX: false },
  { id: 'prop_239', name: 'P1 Koncowka Wgnieciona', sprite: 'endcap_crushed', layer: 'foreground', x: 3555, y: 1230, w: 208, h: 223, rot: 0, flipX: false },
  { id: 'prop_240', name: 'P1 Mech Gora 3', sprite: 'decal_moss_top_3', layer: 'foreground', x: 3495, y: 1230, w: 90, h: 230, rot: 90, flipX: false },
  { id: 'prop_241', name: 'P1 Pnacza Zwis 2', sprite: 'decal_moss_hang_2', layer: 'foreground', x: 3308, y: 1232, w: 337, h: 185, rot: 0, flipX: false },
  { id: 'prop_242', name: 'P1 Oplot Pnacza', sprite: 'decal_vine_wrap_1', layer: 'foreground', x: 3005, y: 1227, w: 92, h: 236, rot: 0, flipX: false },
  { id: 'prop_243', name: 'P1 Lata Mchu 2', sprite: 'decal_moss_patch_2', layer: 'foreground', x: 2656, y: 1910, w: 159, h: 395, rot: 90, flipX: false },
  { id: 'prop_244', name: 'P1 Mech Gora 1', sprite: 'decal_moss_top_1', layer: 'foreground', x: 1912, y: 2088, w: 316, h: 189, rot: 0, flipX: false },
  { id: 'prop_245', name: 'P1 Grynszpan 1', sprite: 'decal_patina_1', layer: 'foreground', x: 2685, y: 1383, w: 200, h: 232, rot: 0, flipX: false },
  { id: 'prop_247', name: 'P1 Mech Gora 1', sprite: 'decal_moss_top_1', layer: 'foreground', x: 1208, y: 1577, w: 440, h: 124, rot: 0, flipX: false },
  { id: 'prop_248', name: 'P1 Grynszpan 2', sprite: 'decal_patina_2', layer: 'foreground', x: 1359, y: 1647, w: 175, h: 175, rot: 0, flipX: false },
  { id: 'prop_249', name: 'P1 Pnacza Zwis 2', sprite: 'decal_moss_hang_2', layer: 'plan1', x: 133, y: 1087, w: 606, h: 150, rot: 0, flipX: false },
  { id: 'prop_256', name: 'P1 Lata Mchu 2', sprite: 'decal_moss_patch_2', layer: 'foreground', x: 944, y: 757, w: 251, h: 443, rot: 90, flipX: false },
  { id: 'prop_257', name: 'P1 Zwis Prosty 1', sprite: 'decal_moss_flat_1', layer: 'foreground', x: 705, y: 667, w: 234, h: 245, rot: 0, flipX: false },
  { id: 'prop_258', name: 'P1 Grynszpan 2', sprite: 'decal_patina_2', layer: 'foreground', x: 256, y: 661, w: 104, h: 172, rot: 0, flipX: false },
  { id: 'prop_259', name: 'P1 Grynszpan 2 (kopia)', sprite: 'decal_patina_2', layer: 'foreground', x: 373, y: 709, w: 104, h: 172, rot: 180, flipX: false },
  { id: 'prop_260', name: 'P1 Lata Mchu 1', sprite: 'decal_moss_patch_1', layer: 'foreground', x: 977, y: 1455, w: 224, h: 319, rot: 90, flipX: false },
  { id: 'prop_261', name: 'P1 Koncowka Kolnierz', sprite: 'endcap_flange', layer: 'foreground', x: 187, y: 1453, w: 271, h: 241, rot: 270, flipX: false },
  { id: 'prop_266', name: 'P1 Grynszpan 1', sprite: 'decal_patina_1', layer: 'foreground', x: 207, y: 1887, w: 159, h: 290, rot: 0, flipX: false },
  { id: 'prop_267', name: 'P1 Mech Gora 3', sprite: 'decal_moss_top_3', layer: 'foreground', x: 1387, y: 2094, w: 442, h: 137, rot: 0, flipX: false },
  { id: 'prop_269', name: 'P1 Lata Mchu 2', sprite: 'decal_moss_patch_2', layer: 'foreground', x: 1000, y: 2094, w: 268, h: 86, rot: 180, flipX: false },
  { id: 'prop_270', name: 'P1 Grynszpan 2', sprite: 'decal_patina_2', layer: 'foreground', x: 544, y: 2119, w: 75, h: 100, rot: 90, flipX: false },
  { id: 'prop_271', name: 'P1 Grynszpan 2 (kopia)', sprite: 'decal_patina_1', layer: 'foreground', x: 574, y: 2225, w: 84, h: 108, rot: 180, flipX: false },
  { id: 'prop_275', name: 'P1 Lata Mchu 2', sprite: 'decal_moss_patch_2', layer: 'foreground', x: 257, y: 1985, w: 199, h: 269, rot: 0, flipX: true },
  { id: 'prop_276', name: 'P1 Koncowka Cienka', sprite: 'endcap_thin_torn', layer: 'foreground', x: 3511, y: 727, w: 237, h: 230, rot: 0, flipX: false },
  { id: 'prop_277', name: 'P1 Mufa Miedz (kopia)', sprite: 'cu_collar_riveted', layer: 'foreground', x: 3463, y: 730, w: 78, h: 221, rot: 0, flipX: false },
  { id: 'prop_279', name: 'P1 Lata Mchu 1', sprite: 'decal_moss_patch_1', layer: 'plan1', x: 2862, y: 328, w: 433, h: 95, rot: 0, flipX: true },
  { id: 'prop_280', name: 'P1 Mech Gora 3', sprite: 'decal_moss_top_3', layer: 'plan1', x: 3495, y: 335, w: 258, h: 109, rot: 0, flipX: false },
  { id: 'prop_281', name: 'P1 Mech Gora 1', sprite: 'decal_moss_top_1', layer: 'plan1', x: 3752, y: 539, w: 100, h: 165, rot: 90, flipX: false },
  { id: 'prop_282', name: 'P1 Zwis Prosty 2', sprite: 'decal_moss_flat_2', layer: 'foreground', x: 3343, y: 732, w: 281, h: 261, rot: 0, flipX: false },
  { id: 'prop_283', name: 'P1 Zwis Prosty 2 (kopia)', sprite: 'decal_moss_flat_2', layer: 'foreground', x: 2894, y: 735, w: 281, h: 261, rot: 0, flipX: false },
  { id: 'prop_284', name: 'P1 Zwis Prosty 2 (kopia) (kopia)', sprite: 'decal_moss_flat_2', layer: 'foreground', x: 2710, y: 733, w: 281, h: 261, rot: 0, flipX: false },
  { id: 'prop_286', name: 'P1 Grynszpan 1', sprite: 'decal_patina_1', layer: 'foreground', x: 2580, y: 599, w: 157, h: 236, rot: 0, flipX: false },
  { id: 'prop_287', name: 'P1 Lata Mchu 1 (kopia)', sprite: 'decal_moss_patch_1', layer: 'foreground', x: 2644, y: 559, w: 165, h: 237, rot: 90, flipX: false },
  { id: 'prop_288', name: 'P1 Pnacza Zwis 3', sprite: 'decal_moss_hang_3', layer: 'plan1', x: 2663, y: 529, w: 197, h: 135, rot: 0, flipX: false },
  { id: 'prop_289', name: 'P1 Zwis Prosty 2', sprite: 'decal_moss_flat_2', layer: 'foreground', x: 1862, y: 336, w: 602, h: 248, rot: 0, flipX: false },
  { id: 'prop_291', name: 'P1 Grynszpan 2', sprite: 'decal_patina_2', layer: 'foreground', x: 2472, y: 340, w: 173, h: 224, rot: 0, flipX: false },
  { id: 'prop_292', name: 'P1 Mech Gora 2', sprite: 'decal_moss_top_2', layer: 'plan1', x: 2007, y: 166, w: 313, h: 83, rot: 0, flipX: false },
  { id: 'prop_293', name: 'P1 Koncowka Kratka', sprite: 'endcap_grille', layer: 'plan1', x: 1999, y: 162, w: 98, h: 89, rot: 0, flipX: true },
  { id: 'prop_294', name: 'P1 Mech Gora 2 (kopia)', sprite: 'decal_moss_top_2', layer: 'plan1', x: 2199, y: 168, w: 313, h: 83, rot: 0, flipX: true },
  { id: 'prop_295', name: 'P1 Mech Gora 3 (kopia)', sprite: 'decal_moss_top_3', layer: 'foreground', x: 401, y: 2098, w: 442, h: 137, rot: 0, flipX: false },
  { id: 'prop_296', name: 'P1 Grynszpan 2 (kopia) (kopia)', sprite: 'decal_patina_1', layer: 'foreground', x: 971, y: 2175, w: 140, h: 174, rot: 0, flipX: false },
  { id: 'prop_298', name: 'P1 Mech Gora 3', sprite: 'decal_moss_top_3', layer: 'foreground', x: 191, y: 1480, w: 253, h: 101, rot: 0, flipX: false },
  { id: 'prop_299', name: 'P1 Miedz Dziura Gora (kopia)', sprite: 'cu_breach_top', layer: 'foreground', x: 214, y: 1571, w: 233, h: 483, rot: 90, flipX: false },
  { id: 'prop_300', name: 'P1 Mufa Miedz (kopia) (kopia)', sprite: 'cu_collar_riveted', layer: 'foreground', x: 218, y: 1982, w: 219, h: 91, rot: 90, flipX: false },
  { id: 'prop_301', name: 'P1 Mufa Miedz (kopia) (kopia) (kopia)', sprite: 'cu_collar_riveted', layer: 'foreground', x: 208, y: 1540, w: 226, h: 96, rot: 90, flipX: false },
  { id: 'prop_304', name: 'P1 Pnacza Zwis 1 (kopia) (kopia)', sprite: 'decal_moss_hang_1', layer: 'foreground', x: 193, y: 1500, w: 265, h: 218, rot: 0, flipX: false },
  { id: 'prop_306', name: 'P1 Koncowka Kratka', sprite: 'endcap_grille', layer: 'plan1', x: 3155, y: 1747, w: 97, h: 68, rot: 90, flipX: false },
  { id: 'prop_307', name: 'P1 Spaw Miedz (kopia)', sprite: 'cu_weld_ring', layer: 'plan1', x: 3165, y: 1739, w: 79, h: 21, rot: 90, flipX: false },
  { id: 'prop_308', name: 'P1 Zwis Prosty 1', sprite: 'decal_moss_flat_1', layer: 'foreground', x: 2993, y: 2019, w: 332, h: 108, rot: 0, flipX: false },
  { id: 'prop_309', name: 'P1 Zwis Prosty 1 (kopia)', sprite: 'decal_moss_flat_1', layer: 'foreground', x: 3544, y: 2017, w: 293, h: 110, rot: 0, flipX: false },
  { id: 'prop_310', name: 'P1 Mech Gora 3', sprite: 'decal_moss_top_3', layer: 'plan1', x: 3478, y: 1753, w: 61, h: 215, rot: 90, flipX: false },
  { id: 'prop_311', name: 'P1 Mech Gora 3 (kopia)', sprite: 'decal_moss_top_3', layer: 'plan1', x: 2958, y: 1671, w: 218, h: 52, rot: 0, flipX: false },
  { id: 'prop_312', name: 'P1 Oplot Pnacza', sprite: 'decal_vine_wrap_1', layer: 'plan1', x: 1810, y: 1324, w: 76, h: 278, rot: 0, flipX: false },
  { id: 'prop_313', name: 'P1 Mech Gora 2', sprite: 'decal_moss_top_2', layer: 'plan1', x: 1802, y: 1288, w: 70, h: 86, rot: 0, flipX: false },
  { id: 'prop_314', name: 'P1 Mech Gora 2 (kopia)', sprite: 'decal_moss_top_2', layer: 'foreground', x: 1750, y: 1264, w: 74, h: 115, rot: 0, flipX: false },
  { id: 'prop_315', name: 'P1 Mech Gora 2 (kopia) (kopia)', sprite: 'decal_moss_top_2', layer: 'foreground', x: 1632, y: 1262, w: 155, h: 146, rot: 0, flipX: false },
  { id: 'prop_316', name: 'P1 Mech Gora 2 (kopia) (kopia) (kopia)', sprite: 'decal_moss_top_2', layer: 'foreground', x: 1309, y: 1266, w: 353, h: 133, rot: 0, flipX: true },
  { id: 'prop_318', name: 'P1 Mech Gora 3 (kopia)', sprite: 'decal_moss_top_3', layer: 'foreground', x: 2048, y: 1572, w: 85, h: 97, rot: 0, flipX: false },
  { id: 'prop_319', name: 'P1 Mech Gora 3 (kopia) (kopia)', sprite: 'decal_moss_top_3', layer: 'foreground', x: 1900, y: 1568, w: 167, h: 146, rot: 0, flipX: false },
  { id: 'prop_321', name: 'P1 Zwis Prosty 1', sprite: 'decal_moss_flat_1', layer: 'foreground', x: 2279, y: 1276, w: 214, h: 126, rot: 0, flipX: false },
  { id: 'prop_325', name: 'P1 Manometr Rozbity', sprite: 'decal_gauge_broken', layer: 'plan1', x: 2512, y: 251, w: 52, h: 72, rot: 0, flipX: false },
  { id: 'prop_326', name: 'P1 Mech Gora 1', sprite: 'decal_moss_top_1', layer: 'plan1', x: 1234, y: 907, w: 483, h: 122, rot: 0, flipX: false },
  { id: 'prop_327', name: 'P1 Mech Gora 1 (kopia)', sprite: 'decal_moss_top_1', layer: 'plan1', x: 1977, y: 899, w: 483, h: 122, rot: 0, flipX: false },
  { id: 'prop_328', name: 'P1 Oplot Pnacza', sprite: 'decal_vine_wrap_1', layer: 'plan1', x: 1514, y: 572, w: 316, h: 74, rot: 90, flipX: false },
  { id: 'prop_329', name: 'P1 Oplot Pnacza', sprite: 'decal_vine_wrap_1', layer: 'plan1', x: 1471, y: 426, w: 76, h: 175, rot: 0, flipX: false },
  { id: 'prop_330', name: 'P1 Oplot Pnacza (kopia)', sprite: 'decal_vine_wrap_1', layer: 'plan1', x: 1469, y: 281, w: 76, h: 175, rot: 180, flipX: true },
  { id: 'prop_331', name: 'P1 Oplot Pnacza (kopia) (kopia)', sprite: 'decal_vine_wrap_1', layer: 'plan1', x: 1352, y: 235, w: 175, h: 76, rot: 270, flipX: true },
  { id: 'prop_335', name: 'P1 Zwis Prosty 2', sprite: 'decal_moss_flat_2', layer: 'foreground', x: 760, y: 238, w: 224, h: 125, rot: 0, flipX: false },
  { id: 'prop_336', name: 'P1 Zwis Prosty 2 (kopia)', sprite: 'decal_moss_flat_2', layer: 'foreground', x: 936, y: 237, w: 224, h: 125, rot: 0, flipX: false },
  { id: 'prop_337', name: 'P1 Zwis Prosty 2 (kopia) (kopia)', sprite: 'decal_moss_flat_2', layer: 'foreground', x: 384, y: 237, w: 224, h: 125, rot: 0, flipX: false },
  { id: 'prop_338', name: 'P1 Zwis Prosty 2 (kopia) (kopia) (kopia)', sprite: 'decal_moss_flat_2', layer: 'foreground', x: 195, y: 237, w: 224, h: 125, rot: 0, flipX: false },
  { id: 'prop_339', name: 'P1 Zwis Prosty 2 (kopia) (kopia) (kopia) (kopia)', sprite: 'decal_moss_flat_2', layer: 'foreground', x: 12, y: 237, w: 224, h: 125, rot: 0, flipX: false },
  { id: 'prop_340', name: 'P1 Grynszpan 1', sprite: 'decal_patina_1', layer: 'plan1', x: 1100, y: 263, w: 79, h: 43, rot: 0, flipX: false },
  { id: 'prop_341', name: 'P1 Grynszpan 1 (kopia)', sprite: 'decal_patina_1', layer: 'plan1', x: 1174, y: 241, w: 136, h: 45, rot: 0, flipX: false },
  { id: 'prop_342', name: 'P1 Mech Gora 2', sprite: 'decal_moss_top_2', layer: 'plan1', x: 1315, y: 231, w: 191, h: 72, rot: 0, flipX: false },
  { id: 'prop_343', name: 'P1 Zwis Prosty 1', sprite: 'decal_moss_flat_1', layer: 'foreground', x: 2263, y: 1715, w: 321, h: 154, rot: 0, flipX: true },
  { id: 'prop_345', name: 'P1 Oplot Pnacza (kopia)', sprite: 'decal_vine_wrap_1', layer: 'plan1', x: 2197, y: 1465, w: 76, h: 278, rot: 0, flipX: false },
  { id: 'prop_346', name: 'P1 Mech Gora 2 (kopia)', sprite: 'decal_moss_top_2', layer: 'plan1', x: 2210, y: 1312, w: 61, h: 275, rot: 90, flipX: false },
  { id: 'prop_347', name: 'P1 Mech Gora 1 (kopia)', sprite: 'decal_moss_top_2', layer: 'foreground', x: 2404, y: 2089, w: 316, h: 189, rot: 0, flipX: false },
  { id: 'prop_348', name: 'P1 Mech Gora 3 (kopia) (kopia)', sprite: 'decal_moss_top_3', layer: 'plan1', x: 3122, y: 1671, w: 218, h: 52, rot: 0, flipX: false },
  { id: 'prop_349', name: 'P1 Mech Gora 3 (kopia) (kopia) (kopia)', sprite: 'decal_moss_top_3', layer: 'plan1', x: 3283, y: 1667, w: 202, h: 55, rot: 0, flipX: false },
  { id: 'prop_350', name: 'P1 Manometr Rozbity (kopia)', sprite: 'decal_gauge_broken', layer: 'plan1', x: 3238, y: 1721, w: 53, h: 70, rot: 0, flipX: false },
  { id: 'prop_351', name: 'P1 Mech Gora 3', sprite: 'decal_moss_top_3', layer: 'plan1', x: 3002, y: 1052, w: 218, h: 52, rot: 0, flipX: false },
  { id: 'prop_352', name: 'P1 Mech Gora 3 (kopia)', sprite: 'decal_moss_top_3', layer: 'plan1', x: 3148, y: 1056, w: 218, h: 52, rot: 0, flipX: false },
  { id: 'prop_353', name: 'P1 Mech Gora 3 (kopia) (kopia)', sprite: 'decal_moss_top_3', layer: 'plan1', x: 3230, y: 1057, w: 218, h: 52, rot: 0, flipX: true },
  { id: 'prop_354', name: 'P1 Mech Gora 3 (kopia) (kopia) (kopia)', sprite: 'decal_moss_top_3', layer: 'plan1', x: 3446, y: 1053, w: 388, h: 71, rot: 0, flipX: false },
  { id: 'prop_355', name: 'P1 Koncowka Zaslepka', sprite: 'endcap_blind', layer: 'plan1', x: 2447, y: 1271, w: 64, h: 82, rot: 0, flipX: false },
  { id: 'prop_356', name: 'P1 Koncowka Kratka', sprite: 'endcap_grille', layer: 'plan1', x: 2527, y: 1709, w: 64, h: 88, rot: 0, flipX: false },
  { id: 'prop_357', name: 'P1 Koncowka Wgnieciona', sprite: 'endcap_crushed', layer: 'plan1', x: 1291, y: 1272, w: 111, h: 67, rot: 180, flipX: false },
  { id: 'prop_358', name: 'P1 Koncowka Cienka', sprite: 'endcap_thin_torn', layer: 'plan1', x: 2119, y: 1584, w: 41, h: 61, rot: 0, flipX: false },
  { id: 'prop_359', name: 'P1 Koncowka Zaslepka', sprite: 'endcap_blind', layer: 'plan1', x: 1766, y: 906, w: 62, h: 84, rot: 0, flipX: false },
  { id: 'prop_360', name: 'P1 Koncowka Zaslepka (kopia)', sprite: 'endcap_blind', layer: 'plan1', x: 1223, y: 906, w: 62, h: 84, rot: 0, flipX: true },
  { id: 'prop_361', name: 'P1 Spaw Miedz', sprite: 'cu_weld_ring', layer: 'plan1', x: 1275, y: 913, w: 16, h: 71, rot: 0, flipX: false },
  { id: 'prop_362', name: 'P1 Spaw Miedz (kopia)', sprite: 'cu_weld_ring', layer: 'plan1', x: 1779, y: 914, w: 16, h: 64, rot: 0, flipX: false },
  { id: 'prop_363', name: 'P1 Flansza Miedz (kopia)', sprite: 'cu_flange', layer: 'plan1', x: 1959, y: 906, w: 48, h: 84, rot: 0, flipX: true },
  { id: 'prop_364', name: 'P1 Spaw Miedz (kopia) (kopia)', sprite: 'cu_weld_ring', layer: 'plan1', x: 2001, y: 913, w: 16, h: 70, rot: 0, flipX: true },
  { id: 'prop_365', name: 'P1 Flansza Miedz (kopia)', sprite: 'cu_flange', layer: 'plan1', x: 3290, y: 2014, w: 44, h: 73, rot: 180, flipX: true },
  { id: 'prop_366', name: 'P1 Spaw Miedz', sprite: 'cu_weld_ring', layer: 'plan1', x: 3282, y: 2023, w: 16, h: 59, rot: 0, flipX: false },
  { id: 'prop_367', name: 'P1 Koncowka Zaslepka', sprite: 'endcap_blind', layer: 'plan1', x: 2950, y: 1669, w: 63, h: 80, rot: 180, flipX: false },
  { id: 'prop_368', name: 'P1 Spaw Miedz', sprite: 'cu_weld_ring', layer: 'plan1', x: 3002, y: 1682, w: 16, h: 61, rot: 0, flipX: false },
  { id: 'prop_369', name: 'P1 Koncowka Zaslepka (kopia)', sprite: 'endcap_blind', layer: 'plan1', x: 3784, y: 2008, w: 63, h: 80, rot: 0, flipX: false },
  { id: 'prop_370', name: 'P1 Spaw Miedz', sprite: 'cu_weld_ring', layer: 'plan1', x: 3777, y: 2015, w: 16, h: 66, rot: 0, flipX: false },
  { id: 'prop_371', name: 'P1 Koncowka Wgnieciona', sprite: 'endcap_crushed', layer: 'plan1', x: 2998, y: 1051, w: 92, h: 76, rot: 180, flipX: false },
  { id: 'prop_372', name: 'P1 Spaw Miedz', sprite: 'cu_weld_ring', layer: 'plan1', x: 3081, y: 1054, w: 16, h: 73, rot: 0, flipX: false },
  { id: 'prop_373', name: 'P1 Koncowka Kratka', sprite: 'endcap_grille', layer: 'plan1', x: 3758, y: 1043, w: 84, h: 91, rot: 0, flipX: false },
  { id: 'prop_374', name: 'P1 Grynszpan 2', sprite: 'decal_patina_2', layer: 'plan1', x: 3704, y: 1051, w: 100, h: 78, rot: 0, flipX: false },
  { id: 'prop_376', name: 'P1 Koncowka Kolnierz', sprite: 'endcap_flange', layer: 'plan1', x: 2870, y: 326, w: 142, h: 84, rot: 180, flipX: false },
  { id: 'prop_378', name: 'P1 Lata Mchu 1', sprite: 'decal_moss_patch_1', layer: 'plan1', x: 472, y: 1642, w: 157, h: 55, rot: 0, flipX: false },
  { id: 'prop_379', name: 'P1 Lata Mchu 1 (kopia)', sprite: 'decal_moss_patch_1', layer: 'plan1', x: 774, y: 1612, w: 157, h: 55, rot: 0, flipX: false },
  { id: 'prop_380', name: 'P1 Koncowka Zaslepka', sprite: 'endcap_blind', layer: 'plan1', x: 640, y: 1079, w: 97, h: 106, rot: 0, flipX: false },
  { id: 'prop_381', name: 'P1 Koncowka Zaslepka (kopia)', sprite: 'endcap_blind', layer: 'plan1', x: 664, y: 1359, w: 93, h: 98, rot: 0, flipX: true },
  { id: 'prop_382', name: 'P1 Mech Gora 1', sprite: 'decal_moss_top_1', layer: 'plan1', x: 683, y: 1360, w: 220, h: 88, rot: 0, flipX: false },
  { id: 'prop_383', name: 'P1 Koncowka Cienka', sprite: 'endcap_thin_torn', layer: 'plan1', x: 570, y: 1604, w: 59, h: 88, rot: 0, flipX: false },
  { id: 'prop_384', name: 'P1 Koncowka Cienka (kopia)', sprite: 'endcap_thin_torn', layer: 'plan1', x: 767, y: 1604, w: 59, h: 88, rot: 0, flipX: true },
  { id: 'prop_385', name: 'P1 Koncowka Kratka', sprite: 'endcap_grille', layer: 'plan1', x: 125, y: 1084, w: 73, h: 103, rot: 0, flipX: true },
  { id: 'prop_386', name: 'P1 Koncowka Poszarpana', sprite: 'endcap_torn_1', layer: 'plan1', x: 914, y: 1869, w: 92, h: 81, rot: 0, flipX: false },
  { id: 'prop_387', name: 'P1 Koncowka Zaslepka', sprite: 'endcap_blind', layer: 'plan1', x: 446, y: 1863, w: 89, h: 92, rot: 0, flipX: true },
  { id: 'prop_388', name: 'P1 Grynszpan 2', sprite: 'decal_patina_2', layer: 'plan1', x: 491, y: 1874, w: 146, h: 71, rot: 0, flipX: false },
  { id: 'prop_389', name: 'P1 Grynszpan 2 (kopia)', sprite: 'decal_patina_1', layer: 'plan1', x: 797, y: 1879, w: 146, h: 71, rot: 0, flipX: false },
  { id: 'prop_390', name: 'P1 Zwis Prosty 2', sprite: 'decal_moss_flat_2', layer: 'plan1', x: 559, y: 1873, w: 312, h: 151, rot: 0, flipX: false },
  { id: 'prop_391', name: 'P1 Lata Mchu 1', sprite: 'decal_moss_patch_1', layer: 'foreground', x: 1464, y: 2234, w: 188, h: 90, rot: 180, flipX: false },
  { id: 'prop_392', name: 'P1 Lata Mchu 1 (kopia)', sprite: 'decal_moss_patch_2', layer: 'foreground', x: 2102, y: 2245, w: 214, h: 90, rot: 180, flipX: false },
  { id: 'prop_393', name: 'P1 Lata Mchu 1 (kopia) (kopia)', sprite: 'decal_moss_patch_2', layer: 'foreground', x: 2271, y: 2251, w: 214, h: 90, rot: 0, flipX: false }
];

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
