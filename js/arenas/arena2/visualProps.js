// =========================================================================
// ARENAS/ARENA2/VISUALPROPS.JS - DANE UKLADU KITBASHINGU ARENY 2 (V8C)
// Uklad rur, tuneli, lacznikow i zaworow dopasowany do schematu kolizji
// z js/arenas/arena2/layout.js wraz z czytelnymi nazwami w panelu DEV.
// =========================================================================

import { getKitbashSpriteDef } from './kitbashCatalog.js';

export const ARENA2_KITBASH_DRAFT_KEY = 'arena2_kitbash_draft_v1';

export const ARENA2_VISUAL_PROPS = [
  { id: 'BG-01_VL', name: 'Plan 2: Luk BG-01 Lewy Pion', sprite: 'p2_pipe_v', layer: 'plan2', x: 559, y: 194, w: 66, h: 74, rot: 0, flipX: false },
  { id: 'BG-01_VR', name: 'Plan 2: Luk BG-01 Prawy Pion', sprite: 'p2_pipe_v', layer: 'plan2', x: 727, y: 194, w: 66, h: 74, rot: 0, flipX: false },
  { id: 'BG-01_EL', name: 'Plan 2: Kolanko BG-01 Lewe', sprite: 'p2_elbow_open', layer: 'plan2', x: 559, y: 111, w: 86, h: 86, rot: 0, flipX: false },
  { id: 'BG-01_ER', name: 'Plan 2: Kolanko BG-01 Prawe', sprite: 'p2_elbow_open', layer: 'plan2', x: 707, y: 111, w: 86, h: 86, rot: 0, flipX: true },
  { id: 'BG-01_TOP', name: 'Plan 2: Przeslo BG-01', sprite: 'p2_pipe_h', layer: 'plan2', x: 632, y: 111, w: 88, h: 66, rot: 0, flipX: false },
  { id: 'BG-02_V1', name: 'Plan 2: Szyb BG-02 (1/2)', sprite: 'p2_pipe_v', layer: 'plan2', x: 1775, y: 636, w: 66, h: 156, rot: 0, flipX: false },
  { id: 'BG-02_V2', name: 'Plan 2: Szyb BG-02 (2/2)', sprite: 'p2_pipe_v', layer: 'plan2', x: 1775, y: 792, w: 66, h: 156, rot: 0, flipX: false },
  { id: 'BG-03_V1', name: 'Plan 2: Szyb BG-03 (1/4)', sprite: 'p2_pipe_v', layer: 'plan2', x: 135, y: 296, w: 66, h: 209, rot: 0, flipX: false },
  { id: 'BG-03_V2', name: 'Plan 2: Szyb BG-03 (2/4)', sprite: 'p2_pipe_v', layer: 'plan2', x: 135, y: 505, w: 66, h: 209, rot: 0, flipX: false },
  { id: 'BG-03_V3', name: 'Plan 2: Szyb BG-03 (3/4)', sprite: 'p2_pipe_v', layer: 'plan2', x: 135, y: 714, w: 66, h: 209, rot: 0, flipX: false },
  { id: 'BG-03_V4', name: 'Plan 2: Szyb BG-03 (4/4)', sprite: 'p2_pipe_v', layer: 'plan2', x: 135, y: 923, w: 66, h: 209, rot: 0, flipX: false },
  { id: 'BG-04_V1', name: 'Plan 2: Szyb BG-04', sprite: 'p2_pipe_v', layer: 'plan2', x: 679, y: 1132, w: 66, h: 276, rot: 0, flipX: false },
  { id: 'BG-05_V1', name: 'Plan 2: Szyb BG-05 (1/5)', sprite: 'p2_pipe_v', layer: 'plan2', x: 1235, y: 296, w: 66, h: 202, rot: 0, flipX: false },
  { id: 'BG-05_V2', name: 'Plan 2: Szyb BG-05 (2/5)', sprite: 'p2_pipe_v', layer: 'plan2', x: 1235, y: 498, w: 66, h: 203, rot: 0, flipX: false },
  { id: 'BG-05_V3', name: 'Plan 2: Szyb BG-05 (3/5)', sprite: 'p2_pipe_v', layer: 'plan2', x: 1235, y: 701, w: 66, h: 202, rot: 0, flipX: false },
  { id: 'BG-05_V4', name: 'Plan 2: Szyb BG-05 (4/5)', sprite: 'p2_pipe_v', layer: 'plan2', x: 1235, y: 903, w: 66, h: 203, rot: 0, flipX: false },
  { id: 'BG-05_V5', name: 'Plan 2: Szyb BG-05 (5/5)', sprite: 'p2_pipe_v', layer: 'plan2', x: 1235, y: 1106, w: 66, h: 202, rot: 0, flipX: false },
  { id: 'BG-06_VL', name: 'Plan 2: Luk BG-06 Lewy Pion', sprite: 'p2_pipe_v', layer: 'plan2', x: 1779, y: 874, w: 66, h: 74, rot: 0, flipX: false },
  { id: 'BG-06_VR', name: 'Plan 2: Luk BG-06 Prawy Pion', sprite: 'p2_pipe_v', layer: 'plan2', x: 1947, y: 874, w: 66, h: 74, rot: 0, flipX: false },
  { id: 'BG-06_EL', name: 'Plan 2: Kolanko BG-06 Lewe', sprite: 'p2_elbow_open', layer: 'plan2', x: 1779, y: 791, w: 86, h: 86, rot: 0, flipX: false },
  { id: 'BG-06_ER', name: 'Plan 2: Kolanko BG-06 Prawe', sprite: 'p2_elbow_open', layer: 'plan2', x: 1927, y: 791, w: 86, h: 86, rot: 0, flipX: true },
  { id: 'BG-06_TOP', name: 'Plan 2: Przeslo BG-06', sprite: 'p2_pipe_h', layer: 'plan2', x: 1852, y: 791, w: 88, h: 66, rot: 0, flipX: false },
  { id: 'BG-07_V1', name: 'Plan 2: Szyb BG-07 (1/2)', sprite: 'p2_pipe_v', layer: 'plan2', x: 2435, y: 976, w: 66, h: 168, rot: 0, flipX: false },
  { id: 'BG-07_V2', name: 'Plan 2: Szyb BG-07 (2/2)', sprite: 'p2_pipe_v', layer: 'plan2', x: 2435, y: 1144, w: 66, h: 168, rot: 0, flipX: false },
  { id: 'BG-08_V1', name: 'Plan 2: Szyb BG-08 (1/2)', sprite: 'p2_pipe_v', layer: 'plan2', x: 2095, y: 1636, w: 66, h: 242, rot: 0, flipX: false },
  { id: 'BG-08_V2', name: 'Plan 2: Szyb BG-08 (2/2)', sprite: 'p2_pipe_v', layer: 'plan2', x: 2095, y: 1878, w: 66, h: 242, rot: 0, flipX: false },
  { id: 'BG-09_H', name: 'Plan 2: Rura BG-09', sprite: 'p2_pipe_h', layer: 'plan2', x: 2548, y: 1715, w: 132, h: 66, rot: 0, flipX: false },
  { id: 'BG-10_V1', name: 'Plan 2: Szyb BG-10 (1/2)', sprite: 'p2_pipe_v', layer: 'plan2', x: 2875, y: 0, w: 66, h: 170, rot: 0, flipX: false },
  { id: 'BG-10_V2', name: 'Plan 2: Szyb BG-10 (2/2)', sprite: 'p2_pipe_v', layer: 'plan2', x: 2875, y: 170, w: 66, h: 170, rot: 0, flipX: false },
  { id: 'BG-11_VL', name: 'Plan 2: Luk BG-11 Lewy Pion', sprite: 'p2_pipe_v', layer: 'plan2', x: 3299, y: 294, w: 66, h: 74, rot: 0, flipX: false },
  { id: 'BG-11_VR', name: 'Plan 2: Luk BG-11 Prawy Pion', sprite: 'p2_pipe_v', layer: 'plan2', x: 3467, y: 294, w: 66, h: 74, rot: 0, flipX: false },
  { id: 'BG-11_EL', name: 'Plan 2: Kolanko BG-11 Lewe', sprite: 'p2_elbow_open', layer: 'plan2', x: 3299, y: 211, w: 86, h: 86, rot: 0, flipX: false },
  { id: 'BG-11_ER', name: 'Plan 2: Kolanko BG-11 Prawe', sprite: 'p2_elbow_open', layer: 'plan2', x: 3447, y: 211, w: 86, h: 86, rot: 0, flipX: true },
  { id: 'BG-11_TOP', name: 'Plan 2: Przeslo BG-11', sprite: 'p2_pipe_h', layer: 'plan2', x: 3372, y: 211, w: 88, h: 66, rot: 0, flipX: false },
  { id: 'BG-12_V1', name: 'Plan 2: Szyb BG-12 (1/8)', sprite: 'p2_pipe_v', layer: 'plan2', x: 3775, y: 696, w: 66, h: 203, rot: 0, flipX: false },
  { id: 'BG-12_V2', name: 'Plan 2: Szyb BG-12 (2/8)', sprite: 'p2_pipe_v', layer: 'plan2', x: 3775, y: 899, w: 66, h: 203, rot: 0, flipX: false },
  { id: 'BG-12_V3', name: 'Plan 2: Szyb BG-12 (3/8)', sprite: 'p2_pipe_v', layer: 'plan2', x: 3775, y: 1102, w: 66, h: 203, rot: 0, flipX: false },
  { id: 'BG-12_V4', name: 'Plan 2: Szyb BG-12 (4/8)', sprite: 'p2_pipe_v', layer: 'plan2', x: 3775, y: 1305, w: 66, h: 203, rot: 0, flipX: false },
  { id: 'BG-12_V5', name: 'Plan 2: Szyb BG-12 (5/8)', sprite: 'p2_pipe_v', layer: 'plan2', x: 3775, y: 1508, w: 66, h: 203, rot: 0, flipX: false },
  { id: 'BG-12_V6', name: 'Plan 2: Szyb BG-12 (6/8)', sprite: 'p2_pipe_v', layer: 'plan2', x: 3775, y: 1711, w: 66, h: 203, rot: 0, flipX: false },
  { id: 'BG-12_V7', name: 'Plan 2: Szyb BG-12 (7/8)', sprite: 'p2_pipe_v', layer: 'plan2', x: 3775, y: 1914, w: 66, h: 203, rot: 0, flipX: false },
  { id: 'BG-12_V8', name: 'Plan 2: Szyb BG-12 (8/8)', sprite: 'p2_pipe_v', layer: 'plan2', x: 3775, y: 2117, w: 66, h: 203, rot: 0, flipX: false },
  { id: 'BG-13_V1', name: 'Plan 2: Szyb BG-13', sprite: 'p2_pipe_v', layer: 'plan2', x: 2999, y: 1116, w: 66, h: 124, rot: 0, flipX: false },
  { id: 'BG-14_V1', name: 'Plan 2: Szyb BG-14', sprite: 'p2_pipe_v', layer: 'plan2', x: 2955, y: 1440, w: 66, h: 240, rot: 0, flipX: false },
  { id: 'BG-15_H', name: 'Plan 2: Rura BG-15', sprite: 'p2_pipe_h', layer: 'plan2', x: 3292, y: 2015, w: 216, h: 66, rot: 0, flipX: false },
  { id: 'BG-16_V1', name: 'Plan 2: Szyb BG-16', sprite: 'p2_pipe_v', layer: 'plan2', x: 2955, y: 2076, w: 66, h: 244, rot: 0, flipX: false },
  { id: 'BG-17_VL', name: 'Plan 2: Luk BG-17 Lewy Pion', sprite: 'p2_pipe_v', layer: 'plan2', x: 579, y: 1590, w: 66, h: 58, rot: 0, flipX: false },
  { id: 'BG-17_VR', name: 'Plan 2: Luk BG-17 Prawy Pion', sprite: 'p2_pipe_v', layer: 'plan2', x: 747, y: 1590, w: 66, h: 58, rot: 0, flipX: false },
  { id: 'BG-17_EL', name: 'Plan 2: Kolanko BG-17 Lewe', sprite: 'p2_elbow_open', layer: 'plan2', x: 579, y: 1507, w: 86, h: 86, rot: 0, flipX: false },
  { id: 'BG-17_ER', name: 'Plan 2: Kolanko BG-17 Prawe', sprite: 'p2_elbow_open', layer: 'plan2', x: 727, y: 1507, w: 86, h: 86, rot: 0, flipX: true },
  { id: 'BG-17_TOP', name: 'Plan 2: Przeslo BG-17', sprite: 'p2_pipe_h', layer: 'plan2', x: 652, y: 1507, w: 88, h: 66, rot: 0, flipX: false },
  { id: 'BG-18_V1', name: 'Plan 2: Szyb BG-18', sprite: 'p2_pipe_v', layer: 'plan2', x: 459, y: 1936, w: 66, h: 184, rot: 0, flipX: false },
  { id: 'BG-19_V1', name: 'Plan 2: Szyb BG-19', sprite: 'p2_pipe_v', layer: 'plan2', x: 895, y: 1936, w: 66, h: 184, rot: 0, flipX: false },
  { id: 'BG-20_V1', name: 'Plan 2: Szyb BG-20', sprite: 'p2_pipe_v', layer: 'plan2', x: 1999, y: 0, w: 66, h: 180, rot: 0, flipX: false },
  { id: 'FLOOR_1', name: 'Podloga: Segment 1/8', sprite: 't_pipe_h', layer: 'plan1', x: 0, y: 2310, w: 500, h: 96, rot: 0, flipX: false },
  { id: 'FLOOR_2', name: 'Podloga: Segment 2/8', sprite: 't_pipe_h', layer: 'plan1', x: 500, y: 2310, w: 500, h: 96, rot: 0, flipX: false },
  { id: 'FLOOR_3', name: 'Podloga: Segment 3/8', sprite: 't_pipe_h', layer: 'plan1', x: 1000, y: 2310, w: 500, h: 96, rot: 0, flipX: false },
  { id: 'FLOOR_4', name: 'Podloga: Segment 4/8', sprite: 't_pipe_h', layer: 'plan1', x: 1500, y: 2310, w: 500, h: 96, rot: 0, flipX: false },
  { id: 'FLOOR_5', name: 'Podloga: Segment 5/8', sprite: 't_pipe_h', layer: 'plan1', x: 2000, y: 2310, w: 500, h: 96, rot: 0, flipX: false },
  { id: 'FLOOR_6', name: 'Podloga: Segment 6/8', sprite: 't_pipe_h', layer: 'plan1', x: 2500, y: 2310, w: 500, h: 96, rot: 0, flipX: false },
  { id: 'FLOOR_7', name: 'Podloga: Segment 7/8', sprite: 't_pipe_h', layer: 'plan1', x: 3000, y: 2310, w: 500, h: 96, rot: 0, flipX: false },
  { id: 'FLOOR_8', name: 'Podloga: Segment 8/8', sprite: 't_pipe_h', layer: 'plan1', x: 3500, y: 2310, w: 500, h: 96, rot: 0, flipX: false },
  { id: 'P01-H1_1', name: 'Plan 1: Rura P01-H1 (1/2)', sprite: 'p1_pipe_h', layer: 'plan1', x: 0, y: 226, w: 270, h: 84, rot: 0, flipX: false },
  { id: 'P01-H1_2', name: 'Plan 1: Rura P01-H1 (2/2)', sprite: 'p1_pipe_h', layer: 'plan1', x: 270, y: 226, w: 270, h: 84, rot: 0, flipX: false },
  { id: 'P01-H2_1', name: 'Plan 1: Rura P01-H2 (1/3)', sprite: 'p1_pipe_h', layer: 'plan1', x: 812, y: 226, w: 223, h: 84, rot: 0, flipX: false },
  { id: 'P01-H2_2', name: 'Plan 1: Rura P01-H2 (2/3)', sprite: 'p1_pipe_h', layer: 'plan1', x: 1035, y: 226, w: 222, h: 84, rot: 0, flipX: false },
  { id: 'P01-H2_3', name: 'Plan 1: Rura P01-H2 (3/3)', sprite: 'p1_pipe_h', layer: 'plan1', x: 1257, y: 226, w: 223, h: 84, rot: 0, flipX: false },
  { id: 'P01-V1_1', name: 'Plan 1: Pion P01-V1', sprite: 'p1_pipe_v', layer: 'plan1', x: 1466, y: 296, w: 84, h: 284, rot: 0, flipX: false },
  { id: 'P01-H3_1', name: 'Plan 1: Rura P01-H3', sprite: 'p1_pipe_h', layer: 'plan1', x: 1536, y: 566, w: 244, h: 84, rot: 0, flipX: false },
  { id: 'P02-H1_1', name: 'Plan 1: Rura P02-H1 (1/2)', sprite: 'p1_pipe_h', layer: 'plan1', x: 196, y: 1090, w: 232, h: 84, rot: 0, flipX: false },
  { id: 'P02-H1_2', name: 'Plan 1: Rura P02-H1 (2/2)', sprite: 'p1_pipe_h', layer: 'plan1', x: 428, y: 1090, w: 232, h: 84, rot: 0, flipX: false },
  { id: 'P02-H2_1', name: 'Plan 1: Rura P02-H2', sprite: 'p1_pipe_h', layer: 'plan1', x: 740, y: 1366, w: 220, h: 84, rot: 0, flipX: false },
  { id: 'P03-H1_1', name: 'Plan 1: Rura P03-H1 (1/2)', sprite: 'p1_pipe_h', layer: 'plan1', x: 1296, y: 906, w: 232, h: 84, rot: 0, flipX: false },
  { id: 'P03-H1_2', name: 'Plan 1: Rura P03-H1 (2/2)', sprite: 'p1_pipe_h', layer: 'plan1', x: 1528, y: 906, w: 232, h: 84, rot: 0, flipX: false },
  { id: 'P03-H2_1', name: 'Plan 1: Rura P03-H2 (1/2)', sprite: 'p1_pipe_h', layer: 'plan1', x: 2032, y: 906, w: 204, h: 84, rot: 0, flipX: false },
  { id: 'P03-H2_2', name: 'Plan 1: Rura P03-H2 (2/2)', sprite: 'p1_pipe_h', layer: 'plan1', x: 2236, y: 906, w: 204, h: 84, rot: 0, flipX: false },
  { id: 'P04-H1_1', name: 'Plan 1: Rura P04-H1 (1/2)', sprite: 'p1_pipe_h', layer: 'plan1', x: 1376, y: 1266, w: 222, h: 84, rot: 0, flipX: false },
  { id: 'P04-H1_2', name: 'Plan 1: Rura P04-H1 (2/2)', sprite: 'p1_pipe_h', layer: 'plan1', x: 1598, y: 1266, w: 222, h: 84, rot: 0, flipX: false },
  { id: 'P04-V1_1', name: 'Plan 1: Pion P04-V1', sprite: 'p1_pipe_v', layer: 'plan1', x: 1806, y: 1336, w: 84, h: 244, rot: 0, flipX: false },
  { id: 'P04-H2_1', name: 'Plan 1: Rura P04-H2', sprite: 'p1_pipe_h', layer: 'plan1', x: 1876, y: 1566, w: 224, h: 84, rot: 0, flipX: false },
  { id: 'P05-H1_1', name: 'Plan 1: Rura P05-H1', sprite: 'p1_pipe_h', layer: 'plan1', x: 2260, y: 1270, w: 180, h: 84, rot: 0, flipX: false },
  { id: 'P05-V1_1', name: 'Plan 1: Pion P05-V1 (1/2)', sprite: 'p1_pipe_v', layer: 'plan1', x: 2190, y: 1340, w: 84, h: 190, rot: 0, flipX: false },
  { id: 'P05-V1_2', name: 'Plan 1: Pion P05-V1 (2/2)', sprite: 'p1_pipe_v', layer: 'plan1', x: 2190, y: 1530, w: 84, h: 190, rot: 0, flipX: false },
  { id: 'P05-H2_1', name: 'Plan 1: Rura P05-H2', sprite: 'p1_pipe_h', layer: 'plan1', x: 2260, y: 1706, w: 260, h: 84, rot: 0, flipX: false },
  { id: 'P06-H1_1', name: 'Plan 1: Rura P06-H1 (1/2)', sprite: 'p1_pipe_h', layer: 'plan1', x: 2936, y: 326, w: 172, h: 84, rot: 0, flipX: false },
  { id: 'P06-H1_2', name: 'Plan 1: Rura P06-H1 (2/2)', sprite: 'p1_pipe_h', layer: 'plan1', x: 3108, y: 326, w: 172, h: 84, rot: 0, flipX: false },
  { id: 'P06-H2_1', name: 'Plan 1: Rura P06-H2', sprite: 'p1_pipe_h', layer: 'plan1', x: 3552, y: 326, w: 228, h: 84, rot: 0, flipX: false },
  { id: 'P06-V1_1', name: 'Plan 1: Pion P06-V1', sprite: 'p1_pipe_v', layer: 'plan1', x: 3766, y: 396, w: 84, h: 244, rot: 0, flipX: false },
  { id: 'P07-H1_1', name: 'Plan 1: Rura P07-H1 (1/3)', sprite: 'p1_pipe_h', layer: 'plan1', x: 3060, y: 1046, w: 240, h: 84, rot: 0, flipX: false },
  { id: 'P07-H1_2', name: 'Plan 1: Rura P07-H1 (2/3)', sprite: 'p1_pipe_h', layer: 'plan1', x: 3300, y: 1046, w: 240, h: 84, rot: 0, flipX: false },
  { id: 'P07-H1_3', name: 'Plan 1: Rura P07-H1 (3/3)', sprite: 'p1_pipe_h', layer: 'plan1', x: 3540, y: 1046, w: 240, h: 84, rot: 0, flipX: false },
  { id: 'P08-H1_1', name: 'Plan 1: Rura P08-H1 (1/2)', sprite: 'p1_pipe_h', layer: 'plan1', x: 3016, y: 1666, w: 232, h: 84, rot: 0, flipX: false },
  { id: 'P08-H1_2', name: 'Plan 1: Rura P08-H1 (2/2)', sprite: 'p1_pipe_h', layer: 'plan1', x: 3248, y: 1666, w: 232, h: 84, rot: 0, flipX: false },
  { id: 'P08-V1_1', name: 'Plan 1: Pion P08-V1', sprite: 'p1_pipe_v', layer: 'plan1', x: 3466, y: 1736, w: 84, h: 284, rot: 0, flipX: false },
  { id: 'P08-H2_1', name: 'Plan 1: Rura P08-H2', sprite: 'p1_pipe_h', layer: 'plan1', x: 3536, y: 2006, w: 244, h: 84, rot: 0, flipX: false },
  { id: 'P08-H3_1', name: 'Plan 1: Rura P08-H3', sprite: 'p1_pipe_h', layer: 'plan1', x: 3016, y: 2006, w: 248, h: 84, rot: 0, flipX: false },
  { id: 'P09-H1_1', name: 'Plan 1: Rura P09-H1', sprite: 'p1_pipe_h', layer: 'plan1', x: 420, y: 1606, w: 140, h: 84, rot: 0, flipX: false },
  { id: 'P09-H2_1', name: 'Plan 1: Rura P09-H2', sprite: 'p1_pipe_h', layer: 'plan1', x: 832, y: 1606, w: 128, h: 84, rot: 0, flipX: false },
  { id: 'P09-H3_1', name: 'Plan 1: Rura P09-H3 (1/2)', sprite: 'p1_pipe_h', layer: 'plan1', x: 520, y: 1866, w: 190, h: 84, rot: 0, flipX: false },
  { id: 'P09-H3_2', name: 'Plan 1: Rura P09-H3 (2/2)', sprite: 'p1_pipe_h', layer: 'plan1', x: 710, y: 1866, w: 190, h: 84, rot: 0, flipX: false },
  { id: 'P10-H1_1', name: 'Plan 1: Rura P10-H1 (1/2)', sprite: 'p1_pipe_h', layer: 'plan1', x: 2060, y: 166, w: 200, h: 84, rot: 0, flipX: false },
  { id: 'P10-H1_2', name: 'Plan 1: Rura P10-H1 (2/2)', sprite: 'p1_pipe_h', layer: 'plan1', x: 2260, y: 166, w: 200, h: 84, rot: 0, flipX: false },
  { id: 'P10-V1_1', name: 'Plan 1: Pion P10-V1', sprite: 'p1_pipe_v', layer: 'plan1', x: 2446, y: 236, w: 84, h: 104, rot: 0, flipX: false },
  { id: 'D-01A', name: 'Kolanko w Glab: D-01A (P1->P2)', sprite: 'p1_depth_steep', layer: 'plan1', x: 532, y: 226, w: 114, h: 86, rot: 0, flipX: false },
  { id: 'D-01B', name: 'Kolanko w Glab: D-01B (P2<-P1)', sprite: 'p1_depth_steep', layer: 'plan1', x: 706, y: 226, w: 114, h: 86, rot: 0, flipX: true },
  { id: 'E-01A', name: 'Kolanko 90: E-01A (TR)', sprite: 'p1_elbow', layer: 'plan1', x: 1462, y: 222, w: 96, h: 94, rot: 0, flipX: true },
  { id: 'E-01B', name: 'Kolanko 90: E-01B (BL)', sprite: 'p1_elbow', layer: 'plan1', x: 1462, y: 562, w: 96, h: 94, rot: 270, flipX: false },
  { id: 'D-01C', name: 'Kolanko w Glab: D-01C (P1->P2)', sprite: 'p1_depth_steep', layer: 'plan1', x: 1772, y: 566, w: 114, h: 86, rot: 0, flipX: false },
  { id: 'D-02A', name: 'Kolanko w Glab: D-02A (P2<-P1)', sprite: 'p1_depth_steep', layer: 'plan1', x: 90, y: 1090, w: 114, h: 86, rot: 0, flipX: true },
  { id: 'D-02B', name: 'Kolanko w Glab: D-02B (P1->P2)', sprite: 'p1_depth_steep', layer: 'plan1', x: 652, y: 1090, w: 114, h: 86, rot: 0, flipX: false },
  { id: 'D-02C', name: 'Kolanko w Glab: D-02C (P2<-P1)', sprite: 'p1_depth_steep', layer: 'plan1', x: 634, y: 1366, w: 114, h: 86, rot: 0, flipX: true },
  { id: 'D-03A', name: 'Kolanko w Glab: D-03A (P2<-P1)', sprite: 'p1_depth_steep', layer: 'plan1', x: 1190, y: 906, w: 114, h: 86, rot: 0, flipX: true },
  { id: 'D-03B', name: 'Kolanko w Glab: D-03B (P1->P2)', sprite: 'p1_depth_steep', layer: 'plan1', x: 1752, y: 906, w: 114, h: 86, rot: 0, flipX: false },
  { id: 'D-03C', name: 'Kolanko w Glab: D-03C (P2<-P1)', sprite: 'p1_depth_steep', layer: 'plan1', x: 1926, y: 906, w: 114, h: 86, rot: 0, flipX: true },
  { id: 'D-03D', name: 'Kolanko w Glab: D-03D (P1->P2)', sprite: 'p1_depth_steep', layer: 'plan1', x: 2432, y: 906, w: 114, h: 86, rot: 0, flipX: false },
  { id: 'D-04A', name: 'Kolanko w Glab: D-04A (P2<-P1)', sprite: 'p1_depth_steep', layer: 'plan1', x: 1270, y: 1266, w: 114, h: 86, rot: 0, flipX: true },
  { id: 'E-04A', name: 'Kolanko 90: E-04A (TR)', sprite: 'p1_elbow', layer: 'plan1', x: 1802, y: 1262, w: 96, h: 94, rot: 0, flipX: true },
  { id: 'E-04B', name: 'Kolanko 90: E-04B (BL)', sprite: 'p1_elbow', layer: 'plan1', x: 1802, y: 1562, w: 96, h: 94, rot: 270, flipX: false },
  { id: 'D-04B', name: 'Kolanko w Glab: D-04B (P1->P2)', sprite: 'p1_depth_steep', layer: 'plan1', x: 2092, y: 1566, w: 114, h: 86, rot: 0, flipX: false },
  { id: 'D-05A', name: 'Kolanko w Glab: D-05A (P1->P2)', sprite: 'p1_depth_steep', layer: 'plan1', x: 2432, y: 1270, w: 114, h: 86, rot: 0, flipX: false },
  { id: 'E-05A', name: 'Kolanko 90: E-05A (TL)', sprite: 'p1_elbow', layer: 'plan1', x: 2186, y: 1266, w: 96, h: 94, rot: 0, flipX: false },
  { id: 'E-05B', name: 'Kolanko 90: E-05B (BR)', sprite: 'p1_elbow', layer: 'plan1', x: 2186, y: 1702, w: 96, h: 94, rot: 180, flipX: false },
  { id: 'D-05B', name: 'Kolanko w Glab: D-05B (P1->P2)', sprite: 'p1_depth_steep', layer: 'plan1', x: 2512, y: 1706, w: 114, h: 86, rot: 0, flipX: false },
  { id: 'D-06A', name: 'Kolanko w Glab: D-06A (P2<-P1)', sprite: 'p1_depth_steep', layer: 'plan1', x: 2830, y: 326, w: 114, h: 86, rot: 0, flipX: true },
  { id: 'D-06B', name: 'Kolanko w Glab: D-06B (P1->P2)', sprite: 'p1_depth_steep', layer: 'plan1', x: 3272, y: 326, w: 114, h: 86, rot: 0, flipX: false },
  { id: 'D-06C', name: 'Kolanko w Glab: D-06C (P2<-P1)', sprite: 'p1_depth_steep', layer: 'plan1', x: 3446, y: 326, w: 114, h: 86, rot: 0, flipX: true },
  { id: 'E-06A', name: 'Kolanko 90: E-06A (TR)', sprite: 'p1_elbow', layer: 'plan1', x: 3762, y: 322, w: 96, h: 94, rot: 0, flipX: true },
  { id: 'D-06D', name: 'Kolanko w Glab Pion: D-06D', sprite: 'p1_depth_steep', layer: 'plan1', x: 3766, y: 632, w: 86, h: 114, rot: 90, flipX: false },
  { id: 'D-07A', name: 'Kolanko w Glab: D-07A (P1->P2)', sprite: 'p1_depth_steep', layer: 'plan1', x: 3772, y: 1046, w: 114, h: 86, rot: 0, flipX: false },
  { id: 'D-07B', name: 'Kolanko w Glab: D-07B (P2<-P1)', sprite: 'p1_depth_steep', layer: 'plan1', x: 2954, y: 1046, w: 114, h: 86, rot: 0, flipX: true },
  { id: 'D-08A', name: 'Kolanko w Glab: D-08A (P2<-P1)', sprite: 'p1_depth_steep', layer: 'plan1', x: 2910, y: 1666, w: 114, h: 86, rot: 0, flipX: true },
  { id: 'E-08A', name: 'Kolanko 90: E-08A (TR)', sprite: 'p1_elbow', layer: 'plan1', x: 3462, y: 1662, w: 96, h: 94, rot: 0, flipX: true },
  { id: 'E-08B', name: 'Kolanko 90: E-08B (BL)', sprite: 'p1_elbow', layer: 'plan1', x: 3462, y: 2002, w: 96, h: 94, rot: 270, flipX: false },
  { id: 'D-08B', name: 'Kolanko w Glab: D-08B (P1->P2)', sprite: 'p1_depth_steep', layer: 'plan1', x: 3772, y: 2006, w: 114, h: 86, rot: 0, flipX: false },
  { id: 'D-08C', name: 'Kolanko w Glab: D-08C (P2<-P1)', sprite: 'p1_depth_steep', layer: 'plan1', x: 2910, y: 2006, w: 114, h: 86, rot: 0, flipX: true },
  { id: 'D-08D', name: 'Kolanko w Glab: D-08D (P1->P2)', sprite: 'p1_depth_steep', layer: 'plan1', x: 3256, y: 2006, w: 114, h: 86, rot: 0, flipX: false },
  { id: 'D-09A', name: 'Kolanko w Glab: D-09A (P1->P2)', sprite: 'p1_depth_steep', layer: 'plan1', x: 552, y: 1606, w: 114, h: 86, rot: 0, flipX: false },
  { id: 'D-09B', name: 'Kolanko w Glab: D-09B (P2<-P1)', sprite: 'p1_depth_steep', layer: 'plan1', x: 726, y: 1606, w: 114, h: 86, rot: 0, flipX: true },
  { id: 'D-09C', name: 'Kolanko w Glab: D-09C (P2<-P1)', sprite: 'p1_depth_steep', layer: 'plan1', x: 414, y: 1866, w: 114, h: 86, rot: 0, flipX: true },
  { id: 'D-09D', name: 'Kolanko w Glab: D-09D (P1->P2)', sprite: 'p1_depth_steep', layer: 'plan1', x: 892, y: 1866, w: 114, h: 86, rot: 0, flipX: false },
  { id: 'D-10A', name: 'Kolanko w Glab: D-10A (P2<-P1)', sprite: 'p1_depth_steep', layer: 'plan1', x: 1954, y: 166, w: 114, h: 86, rot: 0, flipX: true },
  { id: 'E-10A', name: 'Kolanko 90: E-10A (TR)', sprite: 'p1_elbow', layer: 'plan1', x: 2442, y: 162, w: 96, h: 94, rot: 0, flipX: true },
  { id: 'BR-01_L', name: 'Wylom BR-01: Krawedz Lewa', sprite: 'p1_ruptured', layer: 'plan1', x: 516, y: 226, w: 80, h: 84, rot: 0, flipX: false },
  { id: 'BR-01_R', name: 'Wylom BR-01: Krawedz Prawa', sprite: 'p1_ruptured', layer: 'plan1', x: 756, y: 226, w: 80, h: 84, rot: 0, flipX: true },
  { id: 'BR-02_L', name: 'Wylom BR-02: Krawedz Lewa', sprite: 'p1_ruptured', layer: 'plan1', x: 636, y: 1090, w: 80, h: 84, rot: 0, flipX: false },
  { id: 'BR-02_R', name: 'Wylom BR-02: Krawedz Prawa', sprite: 'p1_ruptured', layer: 'plan1', x: 960, y: 1090, w: 80, h: 84, rot: 0, flipX: true },
  { id: 'BR-03_L', name: 'Wylom BR-03: Krawedz Lewa', sprite: 'p1_ruptured', layer: 'plan1', x: 1736, y: 906, w: 80, h: 84, rot: 0, flipX: false },
  { id: 'BR-03_R', name: 'Wylom BR-03: Krawedz Prawa', sprite: 'p1_ruptured', layer: 'plan1', x: 1976, y: 906, w: 80, h: 84, rot: 0, flipX: true },
  { id: 'BR-04_L', name: 'Wylom BR-04: Krawedz Lewa', sprite: 'p1_ruptured', layer: 'plan1', x: 3256, y: 326, w: 80, h: 84, rot: 0, flipX: false },
  { id: 'BR-04_R', name: 'Wylom BR-04: Krawedz Prawa', sprite: 'p1_ruptured', layer: 'plan1', x: 3496, y: 326, w: 80, h: 84, rot: 0, flipX: true },
  { id: 'BR-05_L', name: 'Wylom BR-05: Krawedz Lewa', sprite: 'p1_ruptured', layer: 'plan1', x: 3240, y: 2006, w: 80, h: 84, rot: 0, flipX: false },
  { id: 'BR-05_R', name: 'Wylom BR-05: Krawedz Prawa', sprite: 'p1_ruptured', layer: 'plan1', x: 3480, y: 2006, w: 80, h: 84, rot: 0, flipX: true },
  { id: 'BR-06_L', name: 'Wylom BR-06: Krawedz Lewa', sprite: 'p1_ruptured', layer: 'plan1', x: 536, y: 1606, w: 80, h: 84, rot: 0, flipX: false },
  { id: 'BR-06_R', name: 'Wylom BR-06: Krawedz Prawa', sprite: 'p1_ruptured', layer: 'plan1', x: 776, y: 1606, w: 80, h: 84, rot: 0, flipX: true },
  { id: 'VALVE_V1', name: 'Zawor V1 (Ciag DW-H2)', sprite: 'p1_valve_off', layer: 'plan1', x: 1480, y: 1186, w: 88, h: 94, rot: 0, flipX: false },
  { id: 'VALVE_V2', name: 'Zawor V2 (Zrzut Kwasu Zachod)', sprite: 'p1_valve_off', layer: 'plan1', x: 520, y: 1010, w: 88, h: 94, rot: 0, flipX: false },
  { id: 'VALVE_V3', name: 'Zawor V3 (Winda Komin DC-V1)', sprite: 'p1_valve_off', layer: 'plan1', x: 2300, y: 1190, w: 88, h: 94, rot: 0, flipX: false },
  { id: 'VALVE_V4', name: 'Zawor V4 (Ciag DE-H1)', sprite: 'p1_valve_off', layer: 'plan1', x: 2220, y: 86, w: 88, h: 94, rot: 0, flipX: false },
  { id: 'VALVE_V5', name: 'Zawor V5 (Zrzut Kwasu Wschod)', sprite: 'p1_valve_off', layer: 'plan1', x: 3160, y: 1586, w: 88, h: 94, rot: 0, flipX: false },
  { id: 'DW-H1_L', name: 'Tunel Poziomy: DW-H1 Lewy', sprite: 't_pipe_h', layer: 'foreground', x: 220, y: 658, w: 300, h: 244, rot: 0, flipX: false },
  { id: 'DW-H1_HATCH', name: 'Wlaz Tunelu: DW-H1 (top)', sprite: 't_hatch', layer: 'foreground', x: 492, y: 662, w: 216, h: 92, rot: 0, flipX: false },
  { id: 'DW-H1_R', name: 'Tunel Poziomy: DW-H1 Prawy', sprite: 't_pipe_h', layer: 'foreground', x: 680, y: 658, w: 280, h: 244, rot: 0, flipX: false },
  { id: 'DW-H1_CAP_L', name: 'Zerwany Wlot: DW-H1', sprite: 't_ruptured', layer: 'foreground', x: 50, y: 658, w: 180, h: 244, rot: 0, flipX: true },
  { id: 'DW-E1', name: 'Tunel Kolanko: DW-E1 (TR)', sprite: 't_elbow', layer: 'foreground', x: 938, y: 658, w: 244, h: 244, rot: 0, flipX: true },
  { id: 'DW-V1_T', name: 'Tunel Pionowy: DW-V1 Gorny', sprite: 't_pipe_v', layer: 'foreground', x: 938, y: 880, w: 244, h: 300, rot: 0, flipX: false },
  { id: 'DW-V1_HATCH', name: 'Wlaz Tunelu: DW-V1 (right)', sprite: 't_hatch', layer: 'foreground', x: 1088, y: 1152, w: 92, h: 216, rot: 90, flipX: false },
  { id: 'DW-V1_B', name: 'Tunel Pionowy: DW-V1 Dolny', sprite: 't_pipe_v', layer: 'foreground', x: 938, y: 1340, w: 244, h: 260, rot: 0, flipX: false },
  { id: 'DW-E2', name: 'Tunel Kolanko: DW-E2 (BL)', sprite: 't_elbow', layer: 'foreground', x: 938, y: 1578, w: 244, h: 244, rot: 270, flipX: false },
  { id: 'DW-H2_1', name: 'Tunel Poziomy: DW-H2', sprite: 't_pipe_h', layer: 'foreground', x: 1160, y: 1578, w: 560, h: 244, rot: 0, flipX: false },
  { id: 'DW-H2_CAP_R', name: 'Flansza Wylotu: DW-H2', sprite: 't_flange', layer: 'foreground', x: 1670, y: 1578, w: 120, h: 244, rot: 0, flipX: false },
  { id: 'DSW-V1_T', name: 'Tunel Pionowy: DSW-V1 Gorny', sprite: 't_pipe_v', layer: 'foreground', x: 198, y: 1460, w: 244, h: 280, rot: 0, flipX: false },
  { id: 'DSW-V1_HATCH', name: 'Wlaz Tunelu: DSW-V1 (right)', sprite: 't_hatch', layer: 'foreground', x: 348, y: 1712, w: 92, h: 216, rot: 90, flipX: false },
  { id: 'DSW-V1_B', name: 'Tunel Pionowy: DSW-V1 Dolny', sprite: 't_pipe_v', layer: 'foreground', x: 198, y: 1900, w: 244, h: 220, rot: 0, flipX: false },
  { id: 'DSW-V1_CAP_T', name: 'Flansza Gorna: DSW-V1', sprite: 't_flange', layer: 'foreground', x: 198, y: 1390, w: 244, h: 120, rot: 90, flipX: false },
  { id: 'DSW-E1', name: 'Tunel Kolanko: DSW-E1 (BL)', sprite: 't_elbow', layer: 'foreground', x: 198, y: 2098, w: 244, h: 244, rot: 270, flipX: false },
  { id: 'DSW-H1_L', name: 'Tunel Poziomy: DSW-H1 Lewy', sprite: 't_pipe_h', layer: 'foreground', x: 420, y: 2098, w: 340, h: 244, rot: 0, flipX: false },
  { id: 'DSW-H1_HATCH', name: 'Wlaz Tunelu: DSW-H1 (top)', sprite: 't_hatch', layer: 'foreground', x: 732, y: 2102, w: 216, h: 92, rot: 0, flipX: false },
  { id: 'DSW-H1_R', name: 'Tunel Poziomy: DSW-H1 Prawy', sprite: 't_pipe_h', layer: 'foreground', x: 920, y: 2098, w: 360, h: 244, rot: 0, flipX: false },
  { id: 'DSW-H1_CAP_R', name: 'Zerwany Wylot: DSW-H1', sprite: 't_ruptured', layer: 'foreground', x: 1270, y: 2098, w: 180, h: 244, rot: 0, flipX: false },
  { id: 'DC-H1_L', name: 'Tunel Poziomy: DC-H1 Lewy', sprite: 't_pipe_h', layer: 'foreground', x: 1920, y: 2098, w: 300, h: 244, rot: 0, flipX: false },
  { id: 'DC-H1_HATCH', name: 'Wlaz Tunelu: DC-H1 (top)', sprite: 't_hatch', layer: 'foreground', x: 2192, y: 2102, w: 216, h: 92, rot: 0, flipX: false },
  { id: 'DC-H1_R', name: 'Tunel Poziomy: DC-H1 Prawy', sprite: 't_pipe_h', layer: 'foreground', x: 2380, y: 2098, w: 300, h: 244, rot: 0, flipX: false },
  { id: 'DC-H1_CAP_L', name: 'Flansza Wlotu: DC-H1', sprite: 't_flange', layer: 'foreground', x: 1850, y: 2098, w: 120, h: 244, rot: 0, flipX: true },
  { id: 'DC-E1', name: 'Tunel Kolanko: DC-E1 (BR)', sprite: 't_elbow', layer: 'foreground', x: 2658, y: 2098, w: 244, h: 244, rot: 180, flipX: false },
  { id: 'DC-V1_T', name: 'Tunel Pionowy: DC-V1 Gorny', sprite: 't_pipe_v', layer: 'foreground', x: 2658, y: 1440, w: 244, h: 260, rot: 0, flipX: false },
  { id: 'DC-V1_HATCH', name: 'Wlaz Tunelu: DC-V1 (left)', sprite: 't_hatch', layer: 'foreground', x: 2662, y: 1672, w: 92, h: 216, rot: 90, flipX: false },
  { id: 'DC-V1_B', name: 'Tunel Pionowy: DC-V1 Dolny', sprite: 't_pipe_v', layer: 'foreground', x: 2658, y: 1860, w: 244, h: 260, rot: 0, flipX: false },
  { id: 'DC-E2', name: 'Tunel Kolanko: DC-E2 (TL)', sprite: 't_elbow', layer: 'foreground', x: 2658, y: 1218, w: 244, h: 244, rot: 0, flipX: false },
  { id: 'DC-H2_L', name: 'Tunel Poziomy: DC-H2 Lewy', sprite: 't_pipe_h', layer: 'foreground', x: 2880, y: 1218, w: 360, h: 244, rot: 0, flipX: false },
  { id: 'DC-H2_HATCH', name: 'Wlaz Tunelu: DC-H2 (bottom)', sprite: 't_hatch', layer: 'foreground', x: 3212, y: 1368, w: 216, h: 92, rot: 0, flipX: false },
  { id: 'DC-H2_R', name: 'Tunel Poziomy: DC-H2 Prawy', sprite: 't_pipe_h', layer: 'foreground', x: 3400, y: 1218, w: 340, h: 244, rot: 0, flipX: false },
  { id: 'DC-H2_CAP_R', name: 'Zerwany Wylot: DC-H2', sprite: 't_ruptured', layer: 'foreground', x: 3730, y: 1218, w: 180, h: 244, rot: 0, flipX: false },
  { id: 'DE-H1_L', name: 'Tunel Poziomy: DE-H1 Lewy', sprite: 't_pipe_h', layer: 'foreground', x: 1840, y: 318, w: 300, h: 244, rot: 0, flipX: false },
  { id: 'DE-H1_HATCH', name: 'Wlaz Tunelu: DE-H1 (bottom)', sprite: 't_hatch', layer: 'foreground', x: 2112, y: 468, w: 216, h: 92, rot: 0, flipX: false },
  { id: 'DE-H1_R', name: 'Tunel Poziomy: DE-H1 Prawy', sprite: 't_pipe_h', layer: 'foreground', x: 2300, y: 318, w: 280, h: 244, rot: 0, flipX: false },
  { id: 'DE-H1_CAP_L', name: 'Zerwany Wlot: DE-H1', sprite: 't_ruptured', layer: 'foreground', x: 1670, y: 318, w: 180, h: 244, rot: 0, flipX: true },
  { id: 'DE-E1', name: 'Tunel Kolanko: DE-E1 (TR)', sprite: 't_elbow', layer: 'foreground', x: 2558, y: 318, w: 244, h: 244, rot: 0, flipX: true },
  { id: 'DE-V1_1', name: 'Tunel Pionowy: DE-V1', sprite: 't_pipe_v', layer: 'foreground', x: 2558, y: 540, w: 244, h: 200, rot: 0, flipX: false },
  { id: 'DE-E2', name: 'Tunel Kolanko: DE-E2 (BL)', sprite: 't_elbow', layer: 'foreground', x: 2558, y: 718, w: 244, h: 244, rot: 270, flipX: false },
  { id: 'DE-H2_L', name: 'Tunel Poziomy: DE-H2 Lewy', sprite: 't_pipe_h', layer: 'foreground', x: 2780, y: 718, w: 380, h: 244, rot: 0, flipX: false },
  { id: 'DE-H2_HATCH', name: 'Wlaz Tunelu: DE-H2 (top)', sprite: 't_hatch', layer: 'foreground', x: 3132, y: 722, w: 216, h: 92, rot: 0, flipX: false },
  { id: 'DE-H2_R', name: 'Tunel Poziomy: DE-H2 Prawy', sprite: 't_pipe_h', layer: 'foreground', x: 3320, y: 718, w: 400, h: 244, rot: 0, flipX: false },
  { id: 'DE-H2_CAP_R', name: 'Flansza Wylotu: DE-H2', sprite: 't_flange', layer: 'foreground', x: 3670, y: 718, w: 120, h: 244, rot: 0, flipX: false }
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
  const defW = def ? def.defaultW : 120;
  const defH = def ? def.defaultH : 120;

  const rot = normalizeKitbashRot(raw.rot);
  const wVal = Number.isFinite(Number(raw.w)) ? Math.round(Number(raw.w)) : ((rot === 90 || rot === 270) ? defH : defW);
  const hVal = Number.isFinite(Number(raw.h)) ? Math.round(Number(raw.h)) : ((rot === 90 || rot === 270) ? defW : defH);
  const id = (typeof raw.id === 'string' && raw.id.trim()) ? raw.id.trim() : fallbackId;
  const rawName = (typeof raw.name === 'string' && raw.name.trim()) ? raw.name.trim() : '';
  const name = rawName || (def ? `${def.label} (${id})` : id);

  return {
    id,
    name,
    sprite,
    layer: normalizeKitbashLayer(raw.layer || (def ? def.defaultLayer : 'plan1')),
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
    const raw = localStorage.getItem(ARENA2_KITBASH_DRAFT_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed)) {
      const list = cloneVisualPropsList(parsed);
      return { props: list, hideLegacyPipes: list.length > 0 };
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
      version: 1,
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
  arena2KitbashState.hideLegacyPipes = false;
  if (typeof localStorage !== 'undefined' && typeof localStorage.removeItem === 'function') {
    try { localStorage.removeItem(ARENA2_KITBASH_DRAFT_KEY); } catch (_) {}
  }
}

export function applySavedArena2DraftIfPresent() {
  const draft = loadArena2KitbashDraft();
  if (!draft) return false;
  if (draft.props.length > 0 || draft.hideLegacyPipes) {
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
