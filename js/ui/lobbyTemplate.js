// =============================================================================
// JS/UI/LOBBYTEMPLATE.JS - STALE AREN, DOM SZABLON LOBBY HUB I POMOCNIKI
// Czysty modul lisciowy (0 importow, 0 cycles w js/ui/)
// =============================================================================

export const ROOM_VISIBILITY_KEY = 'kih_lobby_room_visibility_v1';
export const QUICK_ARENA_KEY = 'kih_lobby_quick_arena_v1';

export function loadSavedQuickArenaId() {
  try {
    const val = String(localStorage.getItem(QUICK_ARENA_KEY) || '').trim().toUpperCase();
    if (!val || val === 'RANDOM') return 'RANDOM';
    return normalizeLobbyArenaId(val);
  } catch (_) {
    return 'RANDOM';
  }
}

export const ACTIVE_LOBBY_ARENAS = [
  {
    id: 'ARENA_1',
    key: 'arena-1',
    sector: 'SEKTOR 01',
    name: 'PODNIEBNE SZCZYTY',
    shortDesc: 'Wiszace szczyty ponad chmurami i skosne liany',
    img: './assets/arena1_preview.webp?v=v671_webp_previews'
  },
  {
    id: 'ARENA_2',
    key: 'arena-2',
    sector: 'SEKTOR 02',
    name: 'TOKSYCZNY LABIRYNT',
    shortDesc: 'Kanaly sciekowe, wielokatowe bastiony i zrzuty kwasu',
    img: './assets/arena2_preview.webp?v=clean_no_hud'
  },
  {
    id: 'ARENA_3',
    key: 'arena-3',
    sector: 'SEKTOR 03',
    name: 'TAJEMNICZA DZUNGLA',
    shortDesc: 'Mosty linowe, klify i nocna dzungla',
    img: './assets/arena3_preview.webp?v=v671_webp_previews'
  },
  {
    id: 'ARENA_4',
    key: 'arena-4',
    sector: 'SEKTOR 04',
    name: 'PAS ORBITALNY',
    shortDesc: '3 obracajace sie planetoidy z kanalami, strumienie przelotu i dziala orbitalne',
    img: './assets/arena4_preview.webp?v=v685_orbital_belt'
  },
  {
    id: 'ARENA_5',
    key: 'arena-5',
    sector: 'SEKTOR 05',
    name: 'PREFABRYKATOR ORBITALNY',
    shortDesc: 'Rosnaca wieza kontenerow i utylizator',
    img: './assets/arena5_preview.webp?v=v671_webp_previews'
  }
];

export function loadSavedVisibility() {
  try {
    const val = localStorage.getItem(ROOM_VISIBILITY_KEY);
    return val === 'public' ? 'public' : 'private';
  } catch (_) {
    return 'private';
  }
}

export function normalizeLobbyArenaId(arenaId) {
  const key = String(arenaId || 'ARENA_2').trim().toUpperCase();
  if (key === 'ARENA_5' || key === 'ARENA-5' || key === '5' || key === 'PREFAB_TOWER') return 'ARENA_5';
  if (key === 'ARENA_4' || key === 'ARENA-4' || key === '4' || key === 'ARENA_6' || key === 'ARENA-6' || key === '6' || key === 'ORBITAL_BELT' || key === 'PAS_ORBITALNY' || key === 'ARENA_4_ORBITAL_BELT' || key === 'CANYON_DAM' || key === 'ZAPORA_KANIONU' || key === 'ARENA_4_CANYON_DAM' || key === 'ARENA_6_CANYON_DAM' || key === 'ARENA_4_TILTED_WRECK' || key === 'TILTED_WRECK' || key === 'PRZECHYLONY_WRAK' || key === 'WRAK') return 'ARENA_4';
  if (key === 'ARENA_3' || key === 'ARENA-3' || key === '3' || key === 'ARENA_FOUNDRY') return 'ARENA_3';
  if (key === 'ARENA_1' || key === 'ARENA-1' || key === '1' || key === 'HALLELUJAH' || key === 'HALLELUJAH_MOUNTAINS' || key === 'GORY_ALLELUJA' || key === 'PODNIEBNE_SZCZYTY') return 'ARENA_1';
  return 'ARENA_2';
}

export async function copyTextSafely(text) {
  const value = String(text || '');
  if (!value) return false;
  if (typeof navigator !== 'undefined' && navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
    try {
      await navigator.clipboard.writeText(value);
      return true;
    } catch (_) {}
  }
  try {
    const ta = document.createElement('textarea');
    ta.value = value;
    ta.setAttribute('readonly', '');
    ta.contentEditable = 'true';
    ta.style.position = 'fixed';
    ta.style.left = '-9999px';
    document.body.appendChild(ta);
    ta.focus();
    ta.select();
    ta.setSelectionRange(0, value.length);
    const ok = document.execCommand('copy');
    document.body.removeChild(ta);
    return !!ok;
  } catch (_) {
    return false;
  }
}

export function getEffectivePlayerNick() {
  const nickInput = document.getElementById('operator-nick-input');
  const raw = (nickInput && nickInput.value)
    || (typeof window !== 'undefined' && window.player?.name)
    || (typeof localStorage !== 'undefined' && (localStorage.getItem('kih_operator_nick') || localStorage.getItem('kih_player_nick')))
    || 'OPERATOR';
  return String(raw).trim() || 'OPERATOR';
}

export function ensureLobbyHubDOM() {
  if (typeof document === 'undefined' || typeof document.getElementById !== 'function') return;
  const shell = document.getElementById('screen-arena-select');
  if (!shell || !shell.tagName || typeof shell.querySelector !== 'function') return;
  if (shell.querySelector('#lobby-tabs-nav')) return;

  shell.innerHTML = `
    <header class="lobby-top-bar">
      <nav class="lobby-tabs-nav" id="lobby-tabs-nav" aria-label="Nawigacja Lobby">
        <button type="button" class="lobby-tab-btn active" data-lobby-tab="quick" id="lobby-tab-btn-quick">SZYBKI MECZ</button>
        <button type="button" class="lobby-tab-btn" data-lobby-tab="room" id="lobby-tab-btn-room">
          <span>STWÓRZ POKÓJ</span>
          <span class="lobby-tab-room-dot" id="lobby-tab-room-dot"></span>
        </button>
      </nav>
      <div class="lobby-top-tools">
        <button type="button" class="lobby-tool-btn" id="btn-arena-back" title="Powrót do ekranu startowego">MENU</button>
      </div>
    </header>
    <div class="lobby-main-body">
      <div class="lobby-split-layout" id="lobby-split-layout">
        <aside class="lobby-hero-col" id="lobby-hero-col">
          <div class="lobby-hero-stage" id="lobby-hero-stage" role="button" tabindex="0" title="Kliknij, aby edytować postać w Kreatorze">
            <canvas id="lobby-hero-preview-canvas" width="220" height="230"></canvas>
          </div>
          <div class="lobby-hero-profile">
            <div class="lobby-hero-name-row">
              <span class="lobby-hero-nick" id="lobby-hero-nick">OPERATOR</span>
              <span class="lobby-hero-rank-wrap">
                <span class="rank-badge-sprite lobby-hero-badge rank-sprite-SZEREGOWY" id="lobby-hero-badge" aria-hidden="true"></span>
                <span class="lobby-hero-rank" id="lobby-hero-rank">SZEREGOWY</span>
              </span>
            </div>
            <div class="lobby-hero-loadout-grid" id="lobby-hero-loadout-grid" role="button" tabindex="0" title="Kliknij, aby przejść do Zbrojowni">
              <div class="lobby-loadout-cell">
                <span class="lobby-loadout-val" id="lobby-hero-weapon">AK-47</span>
              </div>
              <div class="lobby-loadout-cell">
                <span class="lobby-loadout-val" id="lobby-hero-secondary">GLOCK 17</span>
              </div>
              <div class="lobby-loadout-cell">
                <span class="lobby-loadout-val" id="lobby-hero-throwable">GRANAT</span>
              </div>
              <div class="lobby-loadout-cell">
                <span class="lobby-loadout-val" id="lobby-hero-gadget">JETPACK</span>
              </div>
            </div>
          </div>
        </aside>
        <section class="lobby-action-col">
          <div class="lobby-tab-pane active" id="lobby-pane-quick">
            <div class="lobby-pane-scroll">
              <div class="lobby-rotation-banner">
                <div class="lobby-rotation-left">
                  <span class="lobby-section-label" style="margin: 0;">WYBIERZ MAPĘ</span>
                  <button type="button" class="lobby-seg-btn active" id="lobby-quick-random-btn" data-quick-arena="RANDOM">LOSOWA</button>
                </div>
                <span class="lobby-rotation-tag" id="lobby-quick-arena-tag">ROTACJA: SEKTOR 01 / 02 / 03 / 04 / 05</span>
              </div>
              <div class="lobby-arena-grid" id="lobby-quick-arenas-grid"></div>
              <div class="lobby-mode-cards-grid" id="lobby-quick-modes-grid">
                <button type="button" class="lobby-mode-card active" data-quick-mode="TDM">
                  <div class="lobby-mode-card-top"><span class="lobby-mode-title">TEAM DEATHMATCH</span><span class="lobby-mode-badge">TDM</span></div>
                  <div class="lobby-mode-desc">Starcie drużynowe Alpha vs Beta z punktacją za eliminacje.</div>
                </button>
                <button type="button" class="lobby-mode-card" data-quick-mode="FFA">
                  <div class="lobby-mode-card-top"><span class="lobby-mode-title">FREE-FOR-ALL</span><span class="lobby-mode-badge">FFA</span></div>
                  <div class="lobby-mode-desc">Każdy na każdego bez sojuszy, liczy się indywidualny wynik.</div>
                </button>
                <button type="button" class="lobby-mode-card" data-quick-mode="CTF">
                  <div class="lobby-mode-card-top"><span class="lobby-mode-title">CAPTURE THE FLAG</span><span class="lobby-mode-badge">CTF 5v5</span></div>
                  <div class="lobby-mode-desc">Przechwyć flagę wroga 10 razy. Format 5v5 z uzupełnianiem botami.</div>
                </button>
              </div>
              <div class="lobby-quick-controls-grid">
                <div class="lobby-control-box">
                  <span class="lobby-control-label">ROZGRYWKA</span>
                  <div class="lobby-seg-group" id="lobby-quick-source-group">
                    <button type="button" class="lobby-seg-btn active" data-quick-source="online">ONLINE</button>
                    <button type="button" class="lobby-seg-btn" data-quick-source="bots">TYLKO BOTY</button>
                  </div>
                </div>
                <div class="lobby-control-box" id="lobby-quick-team-box">
                  <span class="lobby-control-label">DRUŻYNA</span>
                  <div class="lobby-seg-group dm-team-toggle-group" id="dm-team-toggle-group">
                    <button type="button" class="lobby-seg-btn team-cyan active" data-dm-team="CYAN">NIEBIESCY</button>
                    <button type="button" class="lobby-seg-btn team-orange" data-dm-team="ORANGE">POMARAŃCZOWI</button>
                  </div>
                </div>
                <div class="lobby-control-box" id="lobby-quick-bots-diff-box" style="display: none;">
                  <span class="lobby-control-label">POZIOM BOTÓW</span>
                  <div class="lobby-seg-group dm-diff-toggle-group" id="dm-diff-toggle-group">
                    <button type="button" class="lobby-seg-btn" data-bot-diff="easy">ŁATWE</button>
                    <button type="button" class="lobby-seg-btn active" data-bot-diff="medium">ŚREDNIE</button>
                    <button type="button" class="lobby-seg-btn" data-bot-diff="hard">TRUDNE</button>
                  </div>
                </div>
              </div>
            </div>
            <div class="lobby-pane-footer">
              <div class="lobby-footer-status-wrap">
                <span class="mp-status-dot dot-green" id="briefing-mp-status-dot"></span>
                <span id="briefing-mp-status-text" class="briefing-mp-status-text">SERWER GOTOWY</span>
                <span id="briefing-mp-ping-tag" class="mp-ping-tag" style="display: none;">0 ms</span>
                <span id="briefing-matchmake-status" class="briefing-footer-status"></span>
              </div>
              <button id="btn-arena-launch" class="ui-btn ui-btn-primary lobby-primary-cta" type="button">
                <span class="btn-text">SZUKAJ MECZU</span>
              </button>
            </div>
          </div>
          <div class="lobby-tab-pane" id="lobby-pane-room">
            <div class="lobby-room-subnav" id="lobby-room-subnav">
              <div class="lobby-submode-switch">
                <button type="button" class="lobby-submode-btn active" data-room-submode="create" id="lobby-room-subtab-create">STWÓRZ</button>
                <button type="button" class="lobby-submode-btn" data-room-submode="join" id="lobby-room-subtab-join">DOŁĄCZ KODEM</button>
              </div>
              <span class="lobby-rotation-tag">WŁASNY MECZ / ZE ZNAJOMYMI</span>
            </div>
            <div class="lobby-pane-scroll" id="lobby-room-setup-view">
              <div id="lobby-room-create-pane" style="display: flex; flex-direction: column; gap: 8px; flex: 1 0 auto; justify-content: space-between;">
                <div style="display: flex; flex-direction: column; gap: 8px;">
                  <div class="lobby-section-label">WYBIERZ MAPĘ (5 AREN)</div>
                  <div class="lobby-arena-grid" id="lobby-room-arenas-grid"></div>
                  <div class="lobby-quick-controls-grid">
                    <div class="lobby-control-box">
                      <span class="lobby-control-label">TRYB</span>
                      <div class="lobby-seg-group">
                        <button type="button" class="lobby-seg-btn active" data-room-mode="TDM">TDM</button>
                        <button type="button" class="lobby-seg-btn" data-room-mode="FFA">FFA</button>
                        <button type="button" class="lobby-seg-btn" data-room-mode="CTF">CTF 5v5</button>
                      </div>
                    </div>
                    <div class="lobby-control-box">
                      <span class="lobby-control-label">WIDOCZNOŚĆ</span>
                      <div class="lobby-seg-group">
                        <button type="button" class="lobby-seg-btn active" data-room-visibility="private">PRYWATNY</button>
                        <button type="button" class="lobby-seg-btn vis-public" data-room-visibility="public">OTWARTY</button>
                      </div>
                    </div>
                  </div>
                  <div class="lobby-quick-controls-grid">
                    <div class="lobby-control-box" id="lobby-room-team-box">
                      <span class="lobby-control-label">DRUŻYNA (TDM / CTF)</span>
                      <div class="lobby-seg-group">
                        <button type="button" class="lobby-seg-btn team-cyan active" data-room-team="CYAN">NIEBIESCY</button>
                        <button type="button" class="lobby-seg-btn team-orange" data-room-team="ORANGE">CZERWONI</button>
                      </div>
                    </div>
                    <div class="lobby-control-box" id="lobby-room-win-cond-box">
                      <span class="lobby-control-label">WARUNEK WYGRANEJ</span>
                      <div class="lobby-seg-group">
                        <button type="button" class="lobby-seg-btn active" data-room-win-cond="BOTH">CZAS / FRAGI</button>
                        <button type="button" class="lobby-seg-btn" data-room-win-cond="FRAGS">FRAGI</button>
                        <button type="button" class="lobby-seg-btn" data-room-win-cond="TIME">CZAS</button>
                      </div>
                    </div>
                  </div>
                  <div class="lobby-quick-controls-grid">
                    <div class="lobby-control-box" id="lobby-room-frag-box">
                      <span class="lobby-control-label">LIMIT FRAGÓW</span>
                      <div class="lobby-seg-group">
                        <button type="button" class="lobby-seg-btn" data-room-frag-limit="10">10</button>
                        <button type="button" class="lobby-seg-btn" data-room-frag-limit="15">15</button>
                        <button type="button" class="lobby-seg-btn" data-room-frag-limit="20">20</button>
                        <button type="button" class="lobby-seg-btn active" data-room-frag-limit="25">25</button>
                        <button type="button" class="lobby-seg-btn" data-room-frag-limit="30">30</button>
                        <button type="button" class="lobby-seg-btn" data-room-frag-limit="40">40</button>
                        <button type="button" class="lobby-seg-btn" data-room-frag-limit="50">50</button>
                      </div>
                    </div>
                    <div class="lobby-control-box" id="lobby-room-duration-box">
                      <span class="lobby-control-label">CZAS BITWY</span>
                      <div class="lobby-seg-group">
                        <button type="button" class="lobby-seg-btn" data-room-duration="180">3M</button>
                        <button type="button" class="lobby-seg-btn active" data-room-duration="300">5M</button>
                        <button type="button" class="lobby-seg-btn" data-room-duration="420">7M</button>
                        <button type="button" class="lobby-seg-btn" data-room-duration="600">10M</button>
                        <button type="button" class="lobby-seg-btn" data-room-duration="900">15M</button>
                      </div>
                    </div>
                  </div>
                  <div class="lobby-control-box">
                    <span class="lobby-control-label">BOTY AI</span>
                    <div class="lobby-seg-group">
                      <button type="button" class="lobby-seg-btn active" data-room-bot-enabled="on">WŁ</button>
                      <button type="button" class="lobby-seg-btn" data-room-bot-enabled="off">WYŁ</button>
                      <button type="button" class="lobby-seg-btn" data-room-bot-count="0">0</button>
                      <button type="button" class="lobby-seg-btn" data-room-bot-count="2">2</button>
                      <button type="button" class="lobby-seg-btn" data-room-bot-count="4">4</button>
                      <button type="button" class="lobby-seg-btn" data-room-bot-count="5">5</button>
                      <button type="button" class="lobby-seg-btn" data-room-bot-count="9">9 (5v5)</button>
                    </div>
                  </div>
                  <div class="lobby-control-box" id="lobby-room-bot-diff-box">
                    <span class="lobby-control-label">POZIOM TRUDNOSCI BOTOW</span>
                    <div class="lobby-seg-group" id="lobby-room-bot-diff-group">
                      <button type="button" class="lobby-seg-btn" data-room-bot-diff="easy">1 - LATWE</button>
                      <button type="button" class="lobby-seg-btn active" data-room-bot-diff="medium">2 - SREDNIE</button>
                      <button type="button" class="lobby-seg-btn" data-room-bot-diff="hard">3 - TRUDNE</button>
                    </div>
                  </div>
                </div>
                <div class="lobby-pane-footer">
                  <span class="lobby-mode-desc">Prywatny pokój na kod/link lub otwarty pokój pod Etap 2.</span>
                  <button type="button" class="ui-btn ui-btn-primary lobby-primary-cta" id="lobby-room-create-btn">STWÓRZ POKÓJ</button>
                </div>
              </div>
              <div id="lobby-room-join-pane" class="lobby-room-join-box" style="display: none;">
                <div class="lobby-section-label">DOŁĄCZ DO POKOJU KODEM LUB LINKIEM</div>
                <div class="lobby-join-input-row">
                  <input type="text" id="lobby-room-join-input" class="lobby-code-input" placeholder="Wpisz kod pokoju (np. kih-ab12)..." autocomplete="off" spellcheck="false" />
                  <button type="button" id="lobby-room-join-btn" class="ui-btn ui-btn-primary lobby-primary-cta" style="min-width: 140px;">DOŁĄCZ</button>
                </div>
                <div id="lobby-room-join-status" class="lobby-mode-desc">Wpisz kod od znajomego lub otwórz link z parametrem ?room=KOD.</div>
              </div>
            </div>
            <div class="lobby-pane-scroll" id="lobby-room-active-view" style="display: none;">
              <div class="lobby-room-waiting-card">
                <div class="lobby-room-code-bar">
                  <div class="lobby-room-code-display">
                    <span style="color:#94a3b8; font-size:10px;">KOD POKOJU:</span>
                    <span id="lobby-room-code-val">------</span>
                  </div>
                  <div class="lobby-seg-group">
                    <button type="button" class="lobby-seg-btn" id="lobby-room-copy-code-btn">KOPIUJ KOD</button>
                    <button type="button" class="lobby-seg-btn active" id="lobby-room-copy-link-btn">KOPIUJ LINK</button>
                    <button type="button" class="lobby-seg-btn" id="lobby-room-goto-armory-btn">ZBROJOWNIA</button>
                  </div>
                </div>
                <div class="lobby-room-meta-strip" id="lobby-room-meta-strip"></div>
                <div class="lobby-section-label">GRACZE W POKOJU</div>
                <div class="lobby-room-players-list" id="lobby-room-players-list"></div>
              </div>
              <div class="lobby-pane-footer">
                <button type="button" class="ui-btn ui-btn-danger-outline" id="lobby-room-leave-btn">OPUŚĆ POKÓJ</button>
                <button type="button" class="ui-btn ui-btn-primary lobby-primary-cta" id="lobby-room-start-btn">START MECZU</button>
              </div>
            </div>
          </div>
        </section>
      </div>
      <div class="lobby-full-pane" id="lobby-pane-armory">
        <div class="lobby-embed-toolbar" id="lobby-armory-toolbar">
          <span class="lobby-control-label">ZBROJOWNIA // UZBROJENIE I SERIE ZABÓJSTW</span>
          <div id="lobby-armory-room-banner" style="display: none; align-items: center; gap: 8px;">
            <span class="lobby-rotation-tag">AKTYWNY POKÓJ</span>
            <button type="button" class="lobby-seg-btn active" id="lobby-armory-return-room-btn">WRÓĆ DO POKOJU</button>
          </div>
        </div>
        <div class="lobby-embed-mount" id="lobby-armory-mount"></div>
      </div>
      <div class="lobby-full-pane" id="lobby-pane-creator">
        <div class="lobby-embed-toolbar" id="lobby-creator-toolbar">
          <span class="lobby-control-label">PERSONALIZACJA WYGLĄDU OPERATORA // ZAPIS AUTOMATYCZNY</span>
          <button type="button" class="lobby-seg-btn active" id="lobby-creator-return-room-btn" style="display: none;">WRÓĆ DO POKOJU</button>
        </div>
        <div class="lobby-embed-mount" id="lobby-creator-mount"></div>
      </div>
    </div>
  `;
}

export function buildDynamicQuickArenasGrid(selectedArenaId = 'RANDOM') {
  const grid = document.getElementById('lobby-quick-arenas-grid');
  if (!grid || !grid.children || grid.children.length > 0 || typeof document.createElement !== 'function') return;

  for (const arena of ACTIVE_LOBBY_ARENAS) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = `lobby-arena-card${arena.id === selectedArenaId ? ' active' : ''}`;
    btn.dataset.quickArena = arena.id;
    btn.innerHTML = `
      <div class="lobby-arena-thumb">
        <img src="${arena.img}" alt="${arena.name}" loading="lazy">
      </div>
      <div class="lobby-arena-card-title">${arena.name}</div>
      <div class="lobby-arena-card-sub">${arena.sector} · ${arena.shortDesc}</div>
    `;
    grid.appendChild(btn);
  }
}

export function buildDynamicRoomArenasGrid(selectedArenaId = 'ARENA_2') {
  const grid = document.getElementById('lobby-room-arenas-grid');
  if (!grid || !grid.children || grid.children.length > 0 || typeof document.createElement !== 'function') return;

  for (const arena of ACTIVE_LOBBY_ARENAS) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = `lobby-arena-card${arena.id === selectedArenaId ? ' active' : ''}`;
    btn.dataset.roomArena = arena.id;
    btn.innerHTML = `
      <div class="lobby-arena-thumb">
        <img src="${arena.img}" alt="${arena.name}" loading="lazy">
      </div>
      <div class="lobby-arena-card-title">${arena.name}</div>
      <div class="lobby-arena-card-sub">${arena.sector} · ${arena.shortDesc}</div>
    `;
    grid.appendChild(btn);
  }
}
