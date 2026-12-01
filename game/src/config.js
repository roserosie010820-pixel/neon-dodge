// NEON DODGE — every tuning number and colour in one place. The playfield is a fixed
// 1280x720 logical area; the renderer scales it to the window, so no rule below depends on
// the screen size. One screen, one rule: dodge the neon hazards, grab the orbs, and the
// closer you fly to danger the more it pays.

export const FIELD = { width: 1280, height: 720 };

/** The simulation's fixed step, in seconds: 60 updates a second whatever the display's rate. */
export const STEP = 1 / 60;

export const SHIP = {
  radius: 16,
  speed: 520,
  invulnerable: 1.5,
};

export const LIVES = 3;

/** Seconds of play per wave; wave N starts at (N-1) * WAVE_SECONDS. */
export const WAVE_SECONDS = 20;
export const WAVE_MAX = 12;

/** Hazard tuning. Speeds grow with the wave through waveSpec() in world.js. */
export const BOLT = { width: 32, height: 64, speed: 260, speedPerWave: 26, interval: 0.55, intervalScale: 0.92, minInterval: 0.28, aimChance: 0.35, aimSpread: 200 };
export const SWEEPER = { width: 150, height: 22, speed: 300, speedPerWave: 22, interval: 2.6, intervalScale: 0.9, minInterval: 1.1 };
export const MINE = { radius: 20, speed: 70, speedPerWave: 6, interval: 4.5, intervalScale: 0.9, minInterval: 2.2 };
export const ZIGZAG = { width: 24, height: 54, speed: 300, speedPerWave: 24, interval: 2.2, intervalScale: 0.9, minInterval: 1.0, sway: 130, swayHz: 2.2 };

export const ORB = {
  radius: 13,
  speed: 120,
  speedPerWave: 8,
  interval: 1.15,
  intervalJitter: 0.7,
  points: 10,
};

/** Risk scoring. */
export const SCORE = {
  graze: 5, // a hazard passing within GRAZE_DIST without touching the ship
  grazeDist: 34,
  comboWindow: 2.5, // seconds between pickups to keep the chain alive
  comboMax: 5, // orb value x combo, combo 1..5
  lowLifeMult: 2, // at 1 life left every orb is worth double (LAST SPARK)
  waveBonus: 50, // surviving into wave N pays 50 x N
};

/** How many hazards / orbs can exist at once; the pools are allocated once, at boot. */
export const POOL_HAZARDS = 96;
export const POOL_ORBS = 32;

export const PALETTE = {
  backdrop: '#05060a',
  field: '#0a0d16',
  grid: '#141a2c',
  scanline: 'rgba(0,0,0,0.22)',
  ship: '#ffe14d',
  shipGlow: '#ff9d00',
  bolt: '#ff2e4d',
  sweeper: '#ff2e4d',
  mine: '#ff2e4d',
  zigzag: '#ff5c8a',
  orb: '#2ee6ff',
  orbCore: '#e8feff',
  score: '#ffe14d',
  lives: '#ff2e4d',
  wave: '#2ee6ff',
  panel: '#0d1120',
  panelEdge: '#2ee6ff',
  text: '#f2f6ff',
  muted: '#8b93a3',
  danger: '#ff2e4d',
};

export const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';

/** Where the best score is kept between visits (this browser only). */
export const BEST_KEY = 'neon-dodge.best';
