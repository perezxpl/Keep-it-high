// =============================================================================
// JS/CALLOUTS/STATE.JS - KONFIGURACJA I STAN DYMKÓW MEDALI BOJOWYCH
// Obsługa komunikatów wielobójstw ("1 strzał = 2/3 trupy", podwójne/potrójne
// zabójstwo do 2s między zgonami) oraz "Zemsty" (ważnej do kolejnego zgonu).
// =============================================================================

export const CALLOUT_CONFIG = {
  MULTI_KILL_WINDOW_MS: 2000,   // Maks. 2s między kolejnymi zabójstwami w serii
  SAME_BURST_MERGE_MS: 110,     // Łączenie jednoczesnych zgonów (np. granat, RPG) w jeden dymek
  BULLET_TRACK_TTL_MS: 4000,    // Czas życia śledzenia pojedynczego pocisku (penetracja)
  DEDUPE_WINDOW_MS: 750,        // Ochrona przed podwójnym zliczeniem w sieci
  MIN_CALLOUT_INTERVAL_MS: 800, // Minimalny odstęp między kolejnymi dymkami na ekranie
  MAX_PENDING_QUEUE: 8,         // Bezpieczny limit oczekujących dymków w kolejce
  MAX_ACTIVE_BUBBLES: 6,
  BUBBLE_LIFETIME_SEC: 1.95,
  MIN_VERTICAL_GAP_PX: 16,      // Minimalny pionowy odstęp między widocznymi dymkami
  ESTIMATED_SINGLE_ROW_H: 46,
  ESTIMATED_TWO_ROW_H: 70,
  XP_BADGE_TOP_PAD_PX: 12,
  XP_BONUSES: {
    ONE_SHOT_2: 30,
    ONE_SHOT_3: 45,
    ONE_SHOT_4_PLUS: 60,
    DOUBLE_KILL: 15,
    TRIPLE_KILL: 25,
    QUAD_KILL: 35,
    PENTA_KILL: 45,
    MULTI_KILL: 55,
    REVENGE: 15,
    HEADSHOT: 10
  }
};

export const calloutState = {
  bubbles: [],
  pendingQueue: [],            // Kolejka oczekujących dymków (pacing 800ms)
  releaseCooldownMs: 0,        // Pozostały czas do wypuszczenia kolejnego dymka
  lastReleaseAtMs: 0,
  multiKillCount: 0,
  lastKillAtMs: 0,
  lastMultiKillBubbleId: null,
  lastMultiKillSpawnAtMs: 0,
  revengeTarget: null,         // { ref, id, peerId, name, diedAtMs }
  bulletKills: new Map(),      // bulletId -> { count, xSum, ySum, bubbleId, xpAwarded, lastTime }
  recentVictimKills: new Map(),// victimKey -> timestampMs
  nextBubbleId: 1
};
