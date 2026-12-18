// =============================================================================
// JS/UI/LOBBYTEMPLATE.JS - STALE AREN, DOM SZABLON LOBBY HUB I POMOCNIKI
// Czysty modul lisciowy (0 importow, 0 cycles w js/ui/)
// =============================================================================

export const ROOM_VISIBILITY_KEY = 'kih_lobby_room_visibility_v1';

function getGenderIconSvg(genderId, size = 16) {
  const s = Number(size) > 0 ? Math.round(Number(size)) : 16;
  if (String(genderId || '').toLowerCase() === 'female') {
    return `<svg class="gender-icon" viewBox="0 0 24 24" width="${s}" height="${s}" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="9" r="5"></circle><line x1="12" y1="14" x2="12" y2="21"></line><line x1="8.5" y1="18" x2="15.5" y2="18"></line></svg>`;
  }
  return `<svg class="gender-icon" viewBox="0 0 24 24" width="${s}" height="${s}" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="10" cy="14" r="5"></circle><line x1="13.8" y1="10.2" x2="20" y2="4"></line><polyline points="15 4 20 4 20 9"></polyline></svg>`;
}

export const ACTIVE_LOBBY_ARENAS = [
  {
    id: 'ARENA_1',
    key: 'arena-1',
    sector: 'SEKTOR 01',
    name: 'GORY ALLELUJA',
    shortDesc: 'Wiszace szczyty ponad chmurami i skosne liany',
    img: './assets/arena1_preview.svg?v=v561_arena1_stage1'
  },
  {
    id: 'ARENA_2',
    key: 'arena-2',
    sector: 'SEKTOR 02',
    name: 'TOKSYCZNE SCIEKI',
    shortDesc: 'Kanaly sciekowe, wielokatowe bastiony i zrzuty kwasu',
    img: './assets/arena2_preview.webp?v=clean_no_hud'
  },
  {
    id: 'ARENA_3',
    key: 'arena-3',
    sector: 'SEKTOR 03',
    name: 'TAJEMNICZA DZUNGLA',
    shortDesc: 'Mosty linowe, klify i nocna dzungla',
    img: './assets/arena3_preview.svg?v=v221_nocturnal_jungle_preview'
  },
  {
    id: 'ARENA_4',
    key: 'arena-4',
    sector: 'SEKTOR 04',
    name: 'OBSIDIAN CALDERA',
    shortDesc: 'Wulkaniczny krater, gejzery i magma',
    img: './assets/arena4_preview.svg?v=v410_obsidian_caldera'
  },
  {
    id: 'ARENA_5',
    key: 'arena-5',
    sector: 'SEKTOR 05',
    name: 'PREFABRYKATOR ORBITALNY',
    shortDesc: 'Rosnaca wieza kontenerow i utylizator',
    img: './assets/arena5_preview.svg?v=v1_prefab_tower'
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
  if (key === 'ARENA_4' || key === 'ARENA-4' || key === '4' || key === 'OBSIDIAN_CALDERA' || key === 'CALDERA') return 'ARENA_4';
  if (key === 'ARENA_3' || key === 'ARENA-3' || key === '3' || key === 'ARENA_FOUNDRY') return 'ARENA_3';
  if (key === 'ARENA_1' || key === 'ARENA-1' || key === '1' || key === 'HALLELUJAH' || key === 'HALLELUJAH_MOUNTAINS' || key === 'GORY_ALLELUJA') return 'ARENA_1';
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
        <button type="button" class="lobby-tab-btn" data-lobby-tab="armory" id="lobby-tab-btn-armory">ZBROJOWNIA</button>
        <button type="button" class="lobby-tab-btn" data-lobby-tab="creator" id="lobby-tab-btn-creator">KREATOR POSTACI</button>
      </nav>
      <div class="lobby-top-tools">
        <div class="lobby-ping-pill tier-offline" id="lobby-topbar-ping" title="Opoznienie do serwera (RTT WebSocket)">
          <span class="lobby-ping-dot"></span>
          <span class="lobby-ping-val" id="lobby-topbar-ping-val">OFFLINE</span>
        </div>
        <button type="button" class="lobby-player-pill" id="lobby-player-pill" title="Pokaż stopnie wojskowe i statystyki">
          <div class="rank-badge-sprite lobby-topbar-badge rank-sprite-SZEREGOWY" id="lobby-topbar-badge"></div>
          <div class="lobby-topbar-id-col">
            <span class="lobby-topbar-nick" id="lobby-topbar-nick">OPERATOR</span>
            <span class="lobby-topbar-rank" id="lobby-topbar-rank">SZEREGOWY</span>
          </div>
        </button>
        <button type="button" class="lobby-tool-btn" id="lobby-btn-settings" title="Ustawienia gry">
          <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
            <circle cx="12" cy="12" r="3"></circle>
            <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9c.26.6.85 1 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"></path>
          </svg>
          <span>USTAWIENIA</span>
        </button>
        <button type="button" class="lobby-tool-btn" id="lobby-btn-fullscreen" title="Przełącz tryb pełnoekranowy">
          <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
            <polyline points="15 3 21 3 21 9"></polyline>
            <polyline points="9 21 3 21 3 15"></polyline>
            <line x1="21" y1="3" x2="14" y2="10"></line>
            <line x1="3" y1="21" x2="10" y2="14"></line>
          </svg>
          <span data-fs-label>PEŁNY EKRAN</span>
        </button>
        <button type="button" class="lobby-tool-btn" id="btn-arena-back" title="Powrót do ekranu startowego">START</button>
      </div>
    </header>
    <div class="lobby-main-body">
      <div class="lobby-split-layout" id="lobby-split-layout">
        <aside class="lobby-hero-col" id="lobby-hero-col">
          <div class="lobby-hero-stage">
            <canvas id="lobby-hero-preview-canvas" width="220" height="230"></canvas>
          </div>
          <div class="lobby-hero-profile">
            <div class="lobby-hero-name-row">
              <span class="lobby-hero-nick" id="lobby-hero-nick">OPERATOR</span>
              <span class="lobby-hero-rank" id="lobby-hero-rank">SZEREGOWY</span>
            </div>
            <div class="lobby-hero-loadout-meta">
              <span id="lobby-hero-class">100 HP</span>
              <span id="lobby-hero-weapon">AK-47</span>
            </div>
            <div class="lobby-hero-class-pills" id="lobby-hero-class-pills">
              <button type="button" class="lobby-op-chip active" data-op-gender="male" aria-label="Profil meski" title="Profil meski">${getGenderIconSvg('male', 16)}</button>
              <button type="button" class="lobby-op-chip" data-op-gender="female" aria-label="Profil zenski" title="Profil zenski">${getGenderIconSvg('female', 16)}</button>
            </div>
          </div>
        </aside>
        <section class="lobby-action-col">
          <div class="lobby-tab-pane active" id="lobby-pane-quick">
            <div class="lobby-pane-scroll">
              <div class="lobby-rotation-banner">
                <div class="lobby-rotation-left">
                  <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="#38bdf8" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                    <polyline points="23 4 23 10 17 10"></polyline>
                    <polyline points="1 20 1 14 7 14"></polyline>
                    <path d="M3.51 9a9 9 0 0 1 14.85-3.36L23 10M1 14l4.64 4.36A9 9 0 0 0 20.49 15"></path>
                  </svg>
                  <span>Arena: <strong>rotacja losowa</strong></span>
                </div>
                <span class="lobby-rotation-tag">SEKTOR 01 / 02 / 03 / 04 / 05</span>
              </div>
              <div class="lobby-section-label">WYBIERZ TRYB GRY</div>
              <div class="lobby-mode-cards-grid" id="lobby-quick-modes-grid">
                <button type="button" class="lobby-mode-card active" data-quick-mode="TDM">
                  <div class="lobby-mode-card-top"><span class="lobby-mode-title">TEAM DEATHMATCH</span><span class="lobby-mode-badge">TDM</span></div>
                  <div class="lobby-mode-desc">Starcie druzynowe Alpha vs Beta z punktacja za eliminacje.</div>
                </button>
                <button type="button" class="lobby-mode-card" data-quick-mode="FFA">
                  <div class="lobby-mode-card-top"><span class="lobby-mode-title">FREE-FOR-ALL</span><span class="lobby-mode-badge">FFA</span></div>
                  <div class="lobby-mode-desc">Kazdy na kazdego bez sojuszy, liczy sie indywidualny wynik.</div>
                </button>
              </div>
              <div class="lobby-quick-controls-grid">
                <div class="lobby-control-box">
                  <span class="lobby-control-label">TRYB GRY</span>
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
              <div id="lobby-room-create-pane" style="display: flex; flex-direction: column; gap: 8px; height: 100%; justify-content: space-between;">
                <div style="display: flex; flex-direction: column; gap: 8px;">
                  <div class="lobby-section-label">WYBIERZ MAPĘ (5 AREN)</div>
                  <div class="lobby-arena-grid" id="lobby-room-arenas-grid"></div>
                  <div class="lobby-quick-controls-grid">
                    <div class="lobby-control-box">
                      <span class="lobby-control-label">TRYB</span>
                      <div class="lobby-seg-group">
                        <button type="button" class="lobby-seg-btn active" data-room-mode="TDM">TDM</button>
                        <button type="button" class="lobby-seg-btn" data-room-mode="FFA">FFA</button>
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
                  <div class="lobby-control-box">
                    <span class="lobby-control-label">BOTY AI</span>
                    <div class="lobby-seg-group">
                      <button type="button" class="lobby-seg-btn active" data-room-bot-enabled="on">WŁ</button>
                      <button type="button" class="lobby-seg-btn" data-room-bot-enabled="off">WYŁ</button>
                      <button type="button" class="lobby-seg-btn" data-room-bot-count="0">0</button>
                      <button type="button" class="lobby-seg-btn" data-room-bot-count="2">2</button>
                      <button type="button" class="lobby-seg-btn" data-room-bot-count="4">4</button>
                      <button type="button" class="lobby-seg-btn" data-room-bot-count="5">5</button>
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
          <div class="lobby-seg-group">
            <button type="button" class="lobby-seg-btn lobby-op-chip active" data-op-gender="male" aria-label="Profil meski" title="Profil meski">${getGenderIconSvg('male', 15)}</button>
            <button type="button" class="lobby-seg-btn lobby-op-chip" data-op-gender="female" aria-label="Profil zenski" title="Profil zenski">${getGenderIconSvg('female', 15)}</button>
          </div>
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
