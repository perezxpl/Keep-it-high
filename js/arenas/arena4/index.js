// =========================================================================
// ARENAS/ARENA4/INDEX.JS - OBSIDIAN CALDERA (ORCHESTRATOR & LIFECYCLE)
// Wtyczka Areny 4: Wulkaniczny Krater Magmowy
// =========================================================================

import {
  ARENA_4_WIDTH,
  ARENA_4_HEIGHT,
  ARENA_4_DEATH_Y,
  ARENA_4_MAIN_DECK_Y,
  CALDERA_SPAWN_POINTS,
  CALDERA_GEYSERS,
  CALDERA_PLATFORMS,
  createMagmaCrusts,
  killByHazard
} from './state.js';

import {
  renderCalderaStructures
} from './geometry.js';

import {
  renderCalderaBackgroundBuffer,
  drawCalderaBackground,
  drawCalderaForeground
} from './renderer.js';
import {
  initCalderaMagmaBuffers,
  updateCalderaAtmosphere
} from './magma.js';

const MAX_EMBERS = 72;
const MAX_SPLASHES = 72;
const EMBER_COLORS = ['#FFD15C', '#FF7A18', '#EA580C', '#FFF5C0'];
const SPLASH_COLORS = ['#FFF5C0', '#FFD15C', '#FF6A00', '#DC2626'];

function createParticlePool(size) {
  const pool = [];
  for (let i = 0; i < size; i++) {
    pool.push({
      active: false,
      x: 0,
      y: 0,
      vx: 0,
      vy: 0,
      size: 2,
      alpha: 0,
      life: 0,
      maxLife: 1,
      color: '#FF7A18'
    });
  }
  return pool;
}

import { triggerScreenShake } from '../../camera.js';
import { addDynamicLight } from '../../lighting/state.js';
import { spawnPowderSmoke } from '../../particles.js';

export class Arena4Caldera {
  constructor() {
    this.id = 'arena-4';
    this.alias = 'OBSIDIAN_CALDERA';
    this.mapId = 'obsidian_caldera_01';
    this.name = 'OBSIDIAN CALDERA';
    this.width = ARENA_4_WIDTH;
    this.height = ARENA_4_HEIGHT;
    this.mainDeckY = ARENA_4_MAIN_DECK_Y;
    this.deathY = ARENA_4_DEATH_Y;
    this.gravityMultiplier = 1.0;
    this.animTime = 0;

    // Punkty odrodzenia graczy i botów
    this.spawnPoints = CALDERA_SPAWN_POINTS;
    this.spawns = this.spawnPoints;

    // Fizyczna lista platform i osłon
    this.platforms = CALDERA_PLATFORMS;

    // Aktywne gejzery termiczne
    this.geysers = CALDERA_GEYSERS;

    // Pływające kry bazaltowe
    this.crusts = createMagmaCrusts();

    // Stale pre-alokowane pule czasteczek (ZERO alokacji / GC w petli)
    this.embers = createParticlePool(MAX_EMBERS);
    this._emberCursor = 0;
    this.magmaSplashes = createParticlePool(MAX_SPLASHES);
    this._splashCursor = 0;

    // Bufory OffscreenCanvas
    this.bgCanvas = null;
    this.calderaCanvas = null;
    this.buffersReady = false;

    if (typeof window !== 'undefined') {
      window.arena4 = this;
      window.spawnMagmaSplash = (x, y, count = 16, isGeyser = false) => {
        this.spawnMagmaSplash(x, y, count, isGeyser);
      };
      window.spawnOceanSplash = window.spawnMagmaSplash;
    }
  }

  /**
   * Inicjalizacja buforów OffscreenCanvas
   */
  initBuffers() {
    if (typeof document === 'undefined') return;

    const isTouchMobile = (typeof window !== 'undefined') &&
      ((window.innerWidth <= 1024) && (('ontouchstart' in window) || (navigator && navigator.maxTouchPoints > 0)));

    // Na urzadzeniach mobilnych (iOS Safari, Android Mali GPU) skalujemy bufor o 50% (1900x750)
    // co redukuje zuzycie pamieci VRAM z 46 MB do 11 MB, eliminujac zawieszanie WebKit i dlawienie GPU
    const scale = isTouchMobile ? 0.5 : 1.0;
    const bufW = Math.round(this.width * scale);
    const bufH = Math.round(this.height * scale);

    // 1. Bufory tla paralaksy oraz gradientow magmy/erupcji (0.5x VRAM na mobile)
    renderCalderaBackgroundBuffer(null, scale);
    initCalderaMagmaBuffers();
    this.bgCanvas = null;

    // 2. Bufor architektury (filar, rampy, pomosty, oslony)
    this.calderaCanvas = document.createElement('canvas');
    this.calderaCanvas.width = bufW;
    this.calderaCanvas.height = bufH;
    const calderaCtx = this.calderaCanvas.getContext('2d');
    if (calderaCtx) {
      if (scale !== 1.0) calderaCtx.scale(scale, scale);
      renderCalderaStructures(calderaCtx);
    }

    this.buffersReady = true;
  }

  /**
   * Główna pętla aktualizacji fizyki i cyklu areny
   */
  update(dt, combatants, ballObj) {
    const safeDt = Math.min(dt || 0.016, 0.05);
    this.animTime += safeDt;

    const targets = Array.isArray(combatants) ? combatants : [];
    const ball = ballObj || (typeof window !== 'undefined' ? window.ball : null);

    // 1. Dryf kier bazaltowych na powierzchni magmy
    for (let i = 0; i < this.crusts.length; i++) {
      const c = this.crusts[i];
      c.x += c.driftSpeed;
      if (c.x > this.width + 60) {
        c.x = -60;
      }
    }

    // 2. Cykl maszyny stanów gejzerów termicznych
    for (let gi = 0; gi < this.geysers.length; gi++) {
      const g = this.geysers[gi];
      g.timer -= safeDt;

      if (g.state === 'DORMANT') {
        const isClient = (typeof window !== 'undefined' && typeof window.isMatchClient === 'function' && window.isMatchClient());
        if (!isClient && g.timer <= 0) {
          g.state = 'TELEGRAPH';
          g.timer = g.telegraphTime; // 1.5s
          this.broadcastGeyserState(gi, g.state, g.timer);
        }
      } else if (g.state === 'TELEGRAPH') {
        if (Math.random() < 0.40) {
          spawnPowderSmoke(g.x + (Math.random() - 0.5) * 30, g.y - 10, 3);
        }
        if (Math.random() < 0.35) {
          this.spawnEmber(g.x + (Math.random() - 0.5) * 20, g.y - 15, true);
        }
        addDynamicLight({
          x: g.x,
          y: g.y - 30,
          radius: 240,
          color: '#ff6600',
          intensity: 0.85,
          duration: 0.20
        });

        if (g.timer <= 0) {
          g.state = 'ERUPTING';
          g.timer = g.eruptTime; // 1.2s
          triggerScreenShake(2.5);
          this.spawnMagmaSplash(g.x, g.y, 22, true);
          this.broadcastGeyserState(gi, g.state, g.timer);
        }
      } else if (g.state === 'ERUPTING') {
        addDynamicLight({
          x: g.x,
          y: g.y - 200,
          radius: 460,
          color: '#ff4400',
          intensity: 1.2,
          duration: 0.15
        });

        for (let i = 0; i < 2; i++) {
          this.spawnEmber(g.x + (Math.random() - 0.5) * 40, g.y - Math.random() * 300, true);
        }

        // Impuls pionowy i obrażenia dla combatantów
        for (let i = 0; i < targets.length; i++) {
          const p = targets[i];
          if (!p || p.isDead) continue;
          const centerX = (p.x || 0) + (p.w || 24) * 0.5;
          const feetY = (p.y || 0) + (p.h || 70);

          const inGeyserX = Math.abs(centerX - g.x) <= 36;
          const inGeyserY = feetY >= (g.y - g.height) && (p.y <= g.y + 10);

          if (inGeyserX && inGeyserY) {
            p.vy = Math.min(p.vy || 0, -17);
            p.onGround = false;
            p.currentPlatform = null;
            p.isJumping = true;

            p.hp = Math.max(0, (p.hp || 100) - 18 * safeDt * 60);
            if (p.hp <= 0 && !p.isDead) {
              killByHazard(p, "GEJZER LAWY // ERUPCJA TERMICZNA");
            }
          }
        }

        // Impuls dla piłki
        if (ball && ball.active !== false) {
          const inBallX = Math.abs(ball.x - g.x) <= 38;
          const inBallY = ball.y >= (g.y - g.height) && (ball.y <= g.y + 20);
          if (inBallX && inBallY) {
            ball.vy = -18;
            ball.vx += (Math.random() - 0.5) * 6;
            ball.spin += (Math.random() > 0.5 ? 2.2 : -2.2);
            ball.isLevitating = false;
          }
        }

        // Detonacja granatów i rakiet w kontakcie ze strumieniem
        if (typeof window !== 'undefined') {
          if (Array.isArray(window.activeGrenades)) {
            for (let gri = window.activeGrenades.length - 1; gri >= 0; gri--) {
              const gr = window.activeGrenades[gri];
              if (gr && Math.abs(gr.x - g.x) <= 38 && gr.y >= (g.y - g.height) && gr.y <= g.y) {
                if (typeof gr.detonate === 'function') {
                  gr.detonate(this.deathY, this.platforms, this.platforms, targets, ball);
                }
              }
            }
          }
          if (Array.isArray(window.activeProjectiles)) {
            for (let pi = window.activeProjectiles.length - 1; pi >= 0; pi--) {
              const pr = window.activeProjectiles[pi];
              if (pr && Math.abs(pr.x - g.x) <= 38 && pr.y >= (g.y - g.height) && pr.y <= g.y) {
                if (typeof pr.detonate === 'function') {
                  pr.detonate(this.deathY, this.platforms, this.platforms, targets, ball);
                  window.activeProjectiles.splice(pi, 1);
                }
              }
            }
          }
        }

        if (g.timer <= 0) {
          g.state = 'DORMANT';
          g.timer = g.dormantTime + (Math.random() * 4.0 - 2.0); // 8-12s
          this.broadcastGeyserState(gi, g.state, g.timer);
        }
      }
    }

    // 3. Sprawdzanie śmiertelnej strefy jeziora magmy na dnie (Y > 1400)
    for (let i = 0; i < targets.length; i++) {
      const entity = targets[i];
      if (!entity) continue;
      const centerX = (entity.x || 0) + (entity.w || 24) * 0.5;

      if (entity.y > this.deathY && !entity.isDead) {
        killByHazard(entity, "KRATER WULKANICZNY // JEZIORO MAGMY");
        this.spawnMagmaSplash(centerX, 1400, 26, true);
        spawnPowderSmoke(centerX, 1390, 8);
      }
    }

    // 4. Okresowe drobiny żaru i popiołu
    if (Math.random() < 0.40) {
      this.spawnEmber(Math.random() * this.width, 1400 + Math.random() * 50);
    }

    // 5. Aktualizacja puli babli magmy, popiolu i czasteczek
    updateCalderaAtmosphere(safeDt);
    this.updateEmbers(safeDt);
    this.updateSplashes(safeDt);
  }

  /**
   * Przechwycenie trafienia pocisku w unikalne elementy areny
   */
  onBulletHit(bullet) {
    if (!bullet) return false;
    // Kolizja z taflą magmy na dnie krateru (y >= 1390)
    if (bullet.y >= 1390) {
      this.spawnMagmaSplash(bullet.x, 1400, 10);
      spawnPowderSmoke(bullet.x, 1390, 4);
      return true;
    }
    // Kolizja z aktywnym gejzerem w trakcie erupcji
    for (let gi = 0; gi < this.geysers.length; gi++) {
      const g = this.geysers[gi];
      if (g.state === 'ERUPTING') {
        if (Math.abs(bullet.x - g.x) <= 38 && bullet.y >= (g.y - g.height) && bullet.y <= g.y) {
          this.spawnMagmaSplash(bullet.x, bullet.y, 14, true);
          return true;
        }
      }
    }
    return false;
  }

  /**
   * Pobiera slot ze stalej puli iskier (zero alokacji)
   */
  spawnEmber(x, y, fast = false) {
    const e = this.embers[this._emberCursor];
    this._emberCursor = (this._emberCursor + 1) % MAX_EMBERS;
    e.active = true;
    e.x = x;
    e.y = y;
    e.vx = (Math.random() - 0.5) * (fast ? 2.5 : 1.2);
    e.vy = -(Math.random() * (fast ? 7.5 : 2.2) + (fast ? 4.0 : 0.8));
    e.size = Math.random() * 2.8 + 1.4;
    e.alpha = 0.95;
    e.life = 0;
    e.maxLife = fast ? (35 + Math.random() * 25) : (60 + Math.random() * 50);
    e.color = EMBER_COLORS[(this._emberCursor * 3) & 3];
  }

  /**
   * Pobiera sloty ze stalej puli rozbryzgow magmy (zero alokacji)
   */
  spawnMagmaSplash(x, y, count = 14, isGeyser = false) {
    const num = isGeyser ? Math.round(count * 1.6) : count;
    for (let i = 0; i < num; i++) {
      const p = this.magmaSplashes[this._splashCursor];
      this._splashCursor = (this._splashCursor + 1) % MAX_SPLASHES;
      p.active = true;
      p.x = x + (Math.random() - 0.5) * (isGeyser ? 46 : 18);
      p.y = y + (Math.random() - 0.5) * 6;
      p.vx = (Math.random() - 0.5) * (isGeyser ? 8.5 : 4.0);
      p.vy = isGeyser ? (-Math.random() * 12.0 - 5.0) : (-Math.random() * 6.0 - 2.5);
      p.size = isGeyser ? (3.2 + Math.random() * 4.0) : (2.0 + Math.random() * 2.8);
      p.alpha = 0.95;
      p.life = 0;
      p.maxLife = isGeyser ? (40 + Math.random() * 25) : (25 + Math.random() * 20);
      p.color = SPLASH_COLORS[(this._splashCursor + i) & 3];
    }
  }

  /**
   * Aktualizuje stale pule czasteczek bez splice()/shift()
   */
  updateEmbers(_dt) {
    for (let i = 0; i < this.embers.length; i++) {
      const e = this.embers[i];
      if (!e.active) continue;
      e.life++;
      e.x += e.vx + Math.sin(this.animTime * 3 + e.y * 0.02) * 0.4;
      e.y += e.vy;
      e.size *= 0.995;
      e.alpha = 0.95 * (1.0 - e.life / e.maxLife);
      if (e.life >= e.maxLife || e.alpha <= 0.01) {
        e.active = false;
      }
    }
  }

  updateSplashes(_dt) {
    for (let i = 0; i < this.magmaSplashes.length; i++) {
      const p = this.magmaSplashes[i];
      if (!p.active) continue;
      p.life++;
      p.x += p.vx;
      p.y += p.vy;
      p.vy += 0.45;
      p.vx *= 0.98;
      p.alpha = 0.95 * (1.0 - p.life / p.maxLife);
      if (p.life >= p.maxLife || p.alpha <= 0.01) {
        p.active = false;
      }
    }
  }

  /**
   * Rysuje panoramiczne tło areny i strukturę w skali 1:1
   */
  drawBackground(ctx, camera) {
    if (!this.buffersReady) {
      this.initBuffers();
    }
    drawCalderaBackground(ctx, camera, this.bgCanvas, this.calderaCanvas, this.animTime);
  }

  /**
   * Rysuje elementy pierwszego planu (po postaciach)
   */
  draw(ctx, camera) {
    this.render(ctx, camera);
  }

  render(ctx, camera) {
    drawCalderaForeground(ctx, camera, this.animTime, this.geysers, this.crusts, this.embers, this.magmaSplashes);
  }

  broadcastGeyserState(geyserIdx, state, timer) {
    if (typeof window !== 'undefined' && typeof window.isMatchHost === 'function' && window.isMatchHost() &&
        typeof window.isMatchActive === 'function' && window.isMatchActive() &&
        typeof window.broadcastNetworkPacket === 'function') {
      window.broadcastNetworkPacket({
        type: 'a4_geyser_sync',
        geyserIdx,
        state,
        timer: Math.round(timer * 10) / 10
      });
    }
  }

  syncAllGeysers() {
    if (Array.isArray(this.geysers)) {
      this.geysers.forEach((g, idx) => {
        this.broadcastGeyserState(idx, g.state, g.timer);
      });
    }
  }

  reset() {
    this.animTime = 0;
    for (let i = 0; i < this.embers.length; i++) this.embers[i].active = false;
    for (let i = 0; i < this.magmaSplashes.length; i++) this.magmaSplashes[i].active = false;
  }
}

export const arena4 = new Arena4Caldera();
export default arena4;

export const Arena4Titan = Arena4Caldera;
export const ARENA_TITAN = arena4;
export const ARENA_CALDERA = arena4;
export const ARENA_OBSIDIAN_CALDERA = arena4;

export function serializeArena4State() {
  if (arena4 && Array.isArray(arena4.geysers)) {
    return arena4.geysers.map(g => ({ state: g.state, timer: Math.round(g.timer * 10) / 10 }));
  }
  return null;
}

export function applyArena4StateSnapshot(snapshot) {
  if (!snapshot || !arena4 || !Array.isArray(arena4.geysers) || !Array.isArray(snapshot)) return;
  snapshot.forEach((gData, idx) => {
    const g = arena4.geysers[idx];
    if (g && gData) {
      g.state = gData.state;
      if (typeof gData.timer === 'number') g.timer = gData.timer;
    }
  });
}

if (typeof window !== 'undefined') {
  window.arena4 = arena4;
  window.syncArena4Geysers = () => arena4.syncAllGeysers();
  window.serializeArena4State = serializeArena4State;
  window.applyArena4StateSnapshot = applyArena4StateSnapshot;
}

export function spawnMagmaSplash(x, y, count = 16, isGeyser = false) {
  if (arena4) arena4.spawnMagmaSplash(x, y, count, isGeyser);
}

export function spawnOceanSplash(x, y, count = 16, isGeyser = false) {
  spawnMagmaSplash(x, y, count, isGeyser);
}

export {
  ARENA_4_WIDTH,
  ARENA_4_HEIGHT,
  ARENA_4_DEATH_Y,
  ARENA_4_MAIN_DECK_Y,
  CALDERA_SPAWN_POINTS,
  CALDERA_GEYSERS,
  CALDERA_PLATFORMS,
  killByHazard
} from './state.js';

