// Drawing only: the world's state and the current screen in, pixels out. The 1280x720
// playfield is scaled to fit the window and centred, the margin filled with the backdrop
// colour. Neon glow (shadowBlur), a grid floor, scanlines, and canvas text for the HUD and
// the panels. Text that holds a number is rebuilt only when the number changes, so a frame
// allocates nothing.
import { FIELD, FONT, LIVES, PALETTE } from './config.js';
import { KIND_BOLT, KIND_MINE, KIND_ORB, KIND_SWEEPER, KIND_ZIGZAG } from './world.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_OVER = 'over';

const PANEL = { width: 640, top: 150, line: 36, bottom: 76 };
const LIFE_SIZE = 22;
const LIFE_GAP = 10;

function cachedLabel(prefix) {
  let value = -1;
  let text = '';
  return function label(next) {
    if (next !== value) {
      value = next;
      text = prefix + next;
    }
    return text;
  };
}

export function createRenderer(canvas) {
  const context = canvas.getContext('2d');
  const view = { scale: 1, x: 0, y: 0 };
  const scoreLabel = cachedLabel('');
  const waveLabel = cachedLabel('WAVE ');
  const finalLabel = cachedLabel('');
  const bestLabel = cachedLabel('BEST ');
  const waveReachedLabel = cachedLabel('WAVE ');
  const comboLabel = cachedLabel('COMBO x');

  function resize() {
    const ratio = window.devicePixelRatio || 1;
    const width = Math.round(window.innerWidth * ratio);
    const height = Math.round(window.innerHeight * ratio);
    canvas.width = width;
    canvas.height = height;
    view.scale = Math.min(width / FIELD.width, height / FIELD.height);
    view.x = (width - FIELD.width * view.scale) / 2;
    view.y = (height - FIELD.height * view.scale) / 2;
  }

  const fonts = new Map();
  function fontFor(size, weight) {
    const key = `${weight}:${size}`;
    if (!fonts.has(key)) fonts.set(key, `${weight} ${size}px ${FONT}`);
    return fonts.get(key);
  }

  function text(value, x, y, size, color, align, weight) {
    context.font = fontFor(size, weight || '700');
    context.fillStyle = color;
    context.textAlign = align;
    context.fillText(value, x, y);
  }

  /** Big number with a 1px dark outline, so it stays readable over the neon field. */
  function bigText(value, x, y, size, color, align) {
    context.font = fontFor(size, '800');
    context.textAlign = align;
    context.fillStyle = '#05060a';
    context.fillText(value, x - 1, y);
    context.fillText(value, x + 1, y);
    context.fillText(value, x, y - 1);
    context.fillText(value, x, y + 1);
    context.fillStyle = color;
    context.fillText(value, x, y);
  }

  function drawGrid() {
    context.fillStyle = PALETTE.field;
    context.fillRect(0, 0, FIELD.width, FIELD.height);
    context.strokeStyle = PALETTE.grid;
    context.lineWidth = 1;
    context.beginPath();
    for (let x = 0; x <= FIELD.width; x += 80) {
      context.moveTo(x + 0.5, 0);
      context.lineTo(x + 0.5, FIELD.height);
    }
    for (let y = 0; y <= FIELD.height; y += 80) {
      context.moveTo(0, y + 0.5);
      context.lineTo(FIELD.width, y + 0.5);
    }
    context.stroke();
    // Cabinet frame: neon edge around the whole field.
    context.strokeStyle = PALETTE.wave;
    context.globalAlpha = 0.35;
    context.lineWidth = 3;
    context.strokeRect(1.5, 1.5, FIELD.width - 3, FIELD.height - 3);
    context.globalAlpha = 1;
  }

  function drawScanlines() {
    context.fillStyle = PALETTE.scanline;
    for (let y = 0; y < FIELD.height; y += 4) context.fillRect(0, y, FIELD.width, 1);
  }

  function glow(color, blur) {
    context.shadowColor = color;
    context.shadowBlur = blur;
  }

  function drawOrb(orb, t) {
    const pulse = 1 + Math.sin(t * 6 + orb.x) * 0.12;
    glow(PALETTE.orb, 18);
    context.fillStyle = PALETTE.orb;
    context.beginPath();
    context.arc(orb.x, orb.y, orb.r * pulse, 0, Math.PI * 2);
    context.fill();
    context.shadowBlur = 0;
    context.fillStyle = PALETTE.orbCore;
    context.beginPath();
    context.arc(orb.x, orb.y, orb.r * 0.45, 0, Math.PI * 2);
    context.fill();
  }

  function drawHazard(item, t) {
    if (item.kind === KIND_BOLT || item.kind === KIND_ZIGZAG) {
      const color = item.kind === KIND_BOLT ? PALETTE.bolt : PALETTE.zigzag;
      glow(color, 16);
      context.fillStyle = color;
      context.fillRect(item.x, item.y, item.w, item.h);
      context.shadowBlur = 0;
      context.fillStyle = '#ffffff';
      context.globalAlpha = 0.85;
      context.fillRect(item.x + item.w / 2 - 2, item.y + 4, 4, item.h - 8);
      context.globalAlpha = 1;
    } else if (item.kind === KIND_SWEEPER) {
      glow(PALETTE.sweeper, 16);
      context.fillStyle = PALETTE.sweeper;
      context.fillRect(item.x, item.y, item.w, item.h);
      context.shadowBlur = 0;
      context.fillStyle = '#ffffff';
      context.globalAlpha = 0.85;
      context.fillRect(item.x + 4, item.y + item.h / 2 - 2, item.w - 8, 4);
      context.globalAlpha = 1;
    } else if (item.kind === KIND_MINE) {
      const pulse = 1 + Math.sin(t * 5 + item.phase) * 0.15;
      const cx = item.x + item.w / 2;
      const cy = item.y + item.h / 2;
      const r = (item.w / 2) * pulse;
      glow(PALETTE.mine, 18);
      context.fillStyle = PALETTE.mine;
      context.beginPath();
      context.moveTo(cx, cy - r);
      context.lineTo(cx + r, cy);
      context.lineTo(cx, cy + r);
      context.lineTo(cx - r, cy);
      context.closePath();
      context.fill();
      context.shadowBlur = 0;
      context.fillStyle = '#ffffff';
      context.beginPath();
      context.arc(cx, cy, 4, 0, Math.PI * 2);
      context.fill();
    }
  }

  function drawShip(ship, t) {
    // Blink while invulnerable after a hit: hidden on every other tenth of a second.
    if (ship.invulnerable > 0 && Math.floor(ship.invulnerable * 10) % 2 === 0) return;
    const r = ship.r;
    const bob = Math.sin(t * 3) * 1.5;
    glow(PALETTE.shipGlow, 22);
    context.fillStyle = PALETTE.ship;
    context.beginPath();
    context.moveTo(ship.x, ship.y - r - bob);
    context.lineTo(ship.x + r * 0.85, ship.y + r * 0.75);
    context.lineTo(ship.x, ship.y + r * 0.35);
    context.lineTo(ship.x - r * 0.85, ship.y + r * 0.75);
    context.closePath();
    context.fill();
    context.shadowBlur = 0;
    context.fillStyle = '#05060a';
    context.beginPath();
    context.arc(ship.x, ship.y, 4, 0, Math.PI * 2);
    context.fill();
  }

  function drawHud(state) {
    context.textBaseline = 'top';
    // Score: top centre, biggest thing on screen, neon yellow.
    text('SCORE', FIELD.width / 2, 14, 15, PALETTE.muted, 'center', '700');
    bigText(scoreLabel(state.score), FIELD.width / 2, 66, 46, PALETTE.score, 'center');
    // Combo / low-life tags under the score (below the big number, never overlapping it).
    if (state.combo >= 2) {
      text(comboLabel(state.combo), FIELD.width / 2, 118, 20, PALETTE.wave, 'center', '800');
    } else if (state.lives === 1) {
      text('LAST SPARK x2', FIELD.width / 2, 118, 20, PALETTE.lives, 'center', '800');
    }
    // Wave: top left, cyan badge.
    text(waveLabel(state.wave), 24, 18, 28, PALETTE.wave, 'left', '800');
    // Lives: top right, red diamonds, countable.
    const firstLife = FIELD.width - 24 - LIVES * (LIFE_SIZE + LIFE_GAP) + LIFE_GAP;
    text('LIVES', firstLife - 14, 20, 20, PALETTE.muted, 'right', '700');
    for (let life = 0; life < LIVES; life += 1) {
      const cx = firstLife + life * (LIFE_SIZE + LIFE_GAP) + LIFE_SIZE / 2;
      const cy = 30 + LIFE_SIZE / 2;
      context.beginPath();
      context.moveTo(cx, cy - LIFE_SIZE / 2);
      context.lineTo(cx + LIFE_SIZE / 2, cy);
      context.lineTo(cx, cy + LIFE_SIZE / 2);
      context.lineTo(cx - LIFE_SIZE / 2, cy);
      context.closePath();
      if (life < state.lives) {
        glow(PALETTE.lives, 12);
        context.fillStyle = PALETTE.lives;
        context.fill();
        context.shadowBlur = 0;
      } else {
        context.strokeStyle = PALETTE.muted;
        context.lineWidth = 2;
        context.stroke();
      }
    }
  }

  function drawWaveBanner(state) {
    if (state.waveBanner <= 0) return;
    const alpha = Math.min(1, state.waveBanner / 0.6);
    context.globalAlpha = alpha;
    bigText(`WAVE ${state.wave}`, FIELD.width / 2, FIELD.height / 2 - 20, 72, PALETTE.wave, 'center');
    context.globalAlpha = 1;
  }

  function drawPanel(title, lines, prompt, titleColor) {
    const height = PANEL.top + lines.length * PANEL.line + PANEL.bottom;
    const x = (FIELD.width - PANEL.width) / 2;
    const y = (FIELD.height - height) / 2;
    context.fillStyle = PANEL_BG;
    context.fillRect(x, y, PANEL.width, height);
    context.strokeStyle = PALETTE.panelEdge;
    context.globalAlpha = 0.6;
    context.lineWidth = 2;
    context.strokeRect(x + 1, y + 1, PANEL.width - 2, height - 2);
    context.globalAlpha = 1;
    context.textBaseline = 'alphabetic';
    bigText(title, FIELD.width / 2, y + 82, 52, titleColor || PALETTE.text, 'center');
    for (let index = 0; index < lines.length; index += 1) {
      text(lines[index], FIELD.width / 2, y + PANEL.top + index * PANEL.line, 22, PALETTE.muted, 'center', '600');
    }
    text(prompt, FIELD.width / 2, y + height - 42, 24, PALETTE.score, 'center', '700');
  }

  const PANEL_BG = PALETTE.panel;
  const TITLE_LINES = ['Dodge the neon hazards. Grab the orbs.', 'Fly close to danger: graze +5, chain orbs x5,', 'one life left pays double. Arrows / WASD / mouse.', ''];
  const PAUSED_LINES = ['The hazards will wait for you.'];

  /** Paint one frame: the field, then the HUD or a panel for the screen the game is on. */
  function draw(state, screen, best, fx) {
    const t = state.elapsed;
    context.setTransform(1, 0, 0, 1, 0, 0);
    context.fillStyle = PALETTE.backdrop;
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.setTransform(view.scale, 0, 0, view.scale, view.x, view.y);
    drawGrid();
    for (let index = 0; index < state.orbs.length; index += 1) {
      const orb = state.orbs[index];
      if (orb.active) drawOrb(orb, t);
    }
    for (let index = 0; index < state.hazards.length; index += 1) {
      const item = state.hazards[index];
      if (item.active) drawHazard(item, t);
    }
    drawShip(state.ship, t);
    drawScanlines();
    if (screen === SCREEN_TITLE) {
      TITLE_LINES[3] = best > 0 ? bestLabel(best) : 'No best yet — set one.';
      drawPanel('NEON DODGE', TITLE_LINES, 'Press Space or click to start');
      return;
    }
    drawHud(state);
    drawWaveBanner(state);
    // Death flash: full-screen red, fading.
    if (fx && fx.flash > 0) {
      context.fillStyle = PALETTE.danger;
      context.globalAlpha = fx.flash * 0.35;
      context.fillRect(0, 0, FIELD.width, FIELD.height);
      context.globalAlpha = 1;
    }
    if (screen === SCREEN_PAUSED) drawPanel('Paused', PAUSED_LINES, 'Press P to resume');
    else if (screen === SCREEN_OVER) {
      const overLines = [
        `FINAL  ${finalLabel(state.score)}`,
        waveReachedLabel(state.wave),
        bestLabel(best),
        `GRAZE ${state.grazes}  ·  ORBS ${state.orbsCollected}  ·  MAX COMBO x${state.maxCombo}`,
        state.deathCause ? `SLAMMED BY ${state.deathCause}` : '',
      ];
      drawPanel('GAME OVER', overLines, 'Press Space or click to play again', PALETTE.danger);
    }
  }

  resize();
  window.addEventListener('resize', resize);
  return { draw };
}
