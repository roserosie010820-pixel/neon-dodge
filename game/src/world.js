// NEON DODGE — the game's rules and state, with no drawing and no browser in it: the
// free-flying ship, the hazard pools and orb pool, wave spawning, collisions, graze / combo /
// low-life risk scoring, lives and death causes. step() advances one fixed step and returns
// what happened as bit flags, so the caller can react without the world knowing about screens
// or sound. Nothing here allocates after createWorld returns.
import { BOLT, FIELD, LIVES, MINE, ORB, POOL_HAZARDS, POOL_ORBS, SCORE, SHIP, SWEEPER, WAVE_MAX, WAVE_SECONDS, ZIGZAG } from './config.js';

export const KIND_BOLT = 0;
export const KIND_SWEEPER = 1;
export const KIND_MINE = 2;
export const KIND_ZIGZAG = 3;
export const KIND_ORB = 4;

export const EVENT_HIT = 1;
export const EVENT_ORB = 2;
export const EVENT_OVER = 4;
export const EVENT_GRAZE = 8;
export const EVENT_WAVE = 16;

export const CAUSE_NAME = {
  [KIND_BOLT]: 'A BOLT',
  [KIND_SWEEPER]: 'A SWEEPER',
  [KIND_MINE]: 'A MINE',
  [KIND_ZIGZAG]: 'A ZIGZAG',
};

/** Spawn pacing per wave. Wave 1 is rain only; sweepers join at wave 2, mines at 3, zigzags at 4. */
export function waveSpec(wave) {
  const w = wave - 1;
  const scale = (base, factor, min) => Math.max(min, base * factor ** w);
  return {
    bolt: scale(BOLT.interval, BOLT.intervalScale, BOLT.minInterval),
    sweeper: wave >= 2 ? scale(SWEEPER.interval, SWEEPER.intervalScale, SWEEPER.minInterval) : Infinity,
    mine: wave >= 3 ? scale(MINE.interval, MINE.intervalScale, MINE.minInterval) : Infinity,
    zigzag: wave >= 4 ? scale(ZIGZAG.interval, ZIGZAG.intervalScale, ZIGZAG.minInterval) : Infinity,
    speedMul: 1 + 0.08 * w,
  };
}

function circleHitsRect(cx, cy, r, rx, ry, rw, rh) {
  const nx = Math.max(rx, Math.min(cx, rx + rw));
  const ny = Math.max(ry, Math.min(cy, ry + rh));
  const dx = cx - nx;
  const dy = cy - ny;
  return dx * dx + dy * dy < r * r;
}

function circleNearRect(cx, cy, r, dist, rx, ry, rw, rh) {
  const nx = Math.max(rx, Math.min(cx, rx + rw));
  const ny = Math.max(ry, Math.min(cy, ry + rh));
  const dx = cx - nx;
  const dy = cy - ny;
  const d = r + dist;
  return dx * dx + dy * dy < d * d;
}

export function createWorld(random) {
  const ship = { x: FIELD.width / 2, y: FIELD.height - 160, r: SHIP.radius, invulnerable: 0 };
  const hazards = [];
  for (let index = 0; index < POOL_HAZARDS; index += 1) {
    hazards.push({ active: false, kind: KIND_BOLT, x: 0, y: 0, w: 0, h: 0, vx: 0, vy: 0, phase: 0, grazed: false });
  }
  const orbs = [];
  for (let index = 0; index < POOL_ORBS; index += 1) {
    orbs.push({ active: false, x: 0, y: 0, r: ORB.radius, speed: 0 });
  }
  const state = {
    ship, hazards, orbs,
    score: 0, lives: LIVES, wave: 1, elapsed: 0,
    combo: 0, comboTimer: 0, grazes: 0, orbsCollected: 0, maxCombo: 0,
    deathCause: '', waveBanner: 0,
    boltTimer: 0, sweeperTimer: 0, mineTimer: 0, zigzagTimer: 0, orbTimer: 0,
  };

  function reset() {
    ship.x = FIELD.width / 2;
    ship.y = FIELD.height - 160;
    ship.invulnerable = 0;
    for (const item of hazards) item.active = false;
    for (const orb of orbs) orb.active = false;
    state.score = 0;
    state.lives = LIVES;
    state.wave = 1;
    state.elapsed = 0;
    state.combo = 0;
    state.comboTimer = 0;
    state.grazes = 0;
    state.orbsCollected = 0;
    state.maxCombo = 0;
    state.deathCause = '';
    state.waveBanner = 0;
    state.boltTimer = BOLT.interval;
    state.sweeperTimer = SWEEPER.interval;
    state.mineTimer = MINE.interval;
    state.zigzagTimer = ZIGZAG.interval;
    state.orbTimer = ORB.interval;
  }

  function freeHazard() {
    for (let index = 0; index < hazards.length; index += 1) if (!hazards[index].active) return hazards[index];
    return null;
  }

  function freeOrb() {
    for (let index = 0; index < orbs.length; index += 1) if (!orbs[index].active) return orbs[index];
    return null;
  }

  function spawnBolt(spec) {
    const item = freeHazard();
    if (item === null) return;
    item.active = true;
    item.kind = KIND_BOLT;
    item.w = BOLT.width;
    item.h = BOLT.height;
    // The cabinet aims at you: some bolts drop near the ship, so standing still is fatal.
    if (random() < BOLT.aimChance) {
      item.x = Math.min(FIELD.width - item.w, Math.max(0, ship.x + (random() - 0.5) * BOLT.aimSpread - item.w / 2));
    } else {
      item.x = random() * (FIELD.width - item.w);
    }
    item.y = -item.h;
    item.vx = 0;
    item.vy = (BOLT.speed + BOLT.speedPerWave * (state.wave - 1)) * spec.speedMul;
    item.grazed = false;
  }

  function spawnSweeper(spec) {
    const item = freeHazard();
    if (item === null) return;
    item.active = true;
    item.kind = KIND_SWEEPER;
    item.w = SWEEPER.width;
    item.h = SWEEPER.height;
    item.y = 80 + random() * (FIELD.height - 160 - item.h);
    const fromLeft = random() < 0.5;
    item.x = fromLeft ? -item.w : FIELD.width;
    item.vx = (fromLeft ? 1 : -1) * (SWEEPER.speed + SWEEPER.speedPerWave * (state.wave - 1)) * spec.speedMul;
    item.vy = 0;
    item.grazed = false;
  }

  function spawnMine(spec) {
    const item = freeHazard();
    if (item === null) return;
    item.active = true;
    item.kind = KIND_MINE;
    item.w = MINE.radius * 2;
    item.h = MINE.radius * 2;
    item.x = random() * (FIELD.width - item.w);
    item.y = -item.h;
    item.vx = (random() - 0.5) * 60;
    item.vy = (MINE.speed + MINE.speedPerWave * (state.wave - 1)) * spec.speedMul;
    item.phase = random() * Math.PI * 2;
    item.grazed = false;
  }

  function spawnZigzag(spec) {
    const item = freeHazard();
    if (item === null) return;
    item.active = true;
    item.kind = KIND_ZIGZAG;
    item.w = ZIGZAG.width;
    item.h = ZIGZAG.height;
    item.x = random() * (FIELD.width - item.w);
    item.y = -item.h;
    item.vx = 0;
    item.vy = (ZIGZAG.speed + ZIGZAG.speedPerWave * (state.wave - 1)) * spec.speedMul;
    item.phase = random() * Math.PI * 2;
    item.grazed = false;
  }

  function spawnOrb(spec) {
    const orb = freeOrb();
    if (orb === null) return;
    orb.active = true;
    orb.x = ORB.radius + random() * (FIELD.width - ORB.radius * 2);
    orb.y = -orb.r;
    orb.speed = (ORB.speed + ORB.speedPerWave * (state.wave - 1)) * spec.speedMul;
  }

  /**
   * One fixed step. `steer` is { x, y } in -1..1 (keys, or toward the pointer). With
   * `harmless` set (the title screen's backdrop) things fall but nothing touches the ship
   * and nothing scores.
   */
  function step(dt, steer, harmless) {
    let events = 0;
    state.elapsed += dt;
    const wave = Math.min(WAVE_MAX, 1 + Math.floor(state.elapsed / WAVE_SECONDS));
    if (wave !== state.wave) {
      state.wave = wave;
      state.waveBanner = 1.6;
      if (!harmless) {
        state.score += SCORE.waveBonus * wave;
        events |= EVENT_WAVE;
      }
    }
    if (state.waveBanner > 0) state.waveBanner = Math.max(0, state.waveBanner - dt);
    if (state.comboTimer > 0) {
      state.comboTimer = Math.max(0, state.comboTimer - dt);
      if (state.comboTimer === 0) state.combo = 0;
    }

    // Ship: steer, then clamp inside the field.
    ship.x = Math.min(FIELD.width - ship.r, Math.max(ship.r, ship.x + steer.x * SHIP.speed * dt));
    ship.y = Math.min(FIELD.height - ship.r, Math.max(ship.r, ship.y + steer.y * SHIP.speed * dt));
    if (ship.invulnerable > 0) ship.invulnerable = Math.max(0, ship.invulnerable - dt);

    const spec = waveSpec(state.wave);
    state.boltTimer -= dt;
    if (state.boltTimer <= 0) {
      spawnBolt(spec);
      state.boltTimer += spec.bolt;
    }
    // Locked kinds keep their timer parked at the base interval: a timer left to run
    // negative while locked would pay back a burst of spawns the moment the wave unlocks.
    state.sweeperTimer = spec.sweeper === Infinity ? SWEEPER.interval : state.sweeperTimer - dt;
    if (state.sweeperTimer <= 0) {
      spawnSweeper(spec);
      state.sweeperTimer += spec.sweeper;
    }
    state.mineTimer = spec.mine === Infinity ? MINE.interval : state.mineTimer - dt;
    if (state.mineTimer <= 0) {
      spawnMine(spec);
      state.mineTimer += spec.mine;
    }
    state.zigzagTimer = spec.zigzag === Infinity ? ZIGZAG.interval : state.zigzagTimer - dt;
    if (state.zigzagTimer <= 0) {
      spawnZigzag(spec);
      state.zigzagTimer += spec.zigzag;
    }
    state.orbTimer -= dt;
    if (state.orbTimer <= 0) {
      spawnOrb(spec);
      state.orbTimer += ORB.interval + random() * ORB.intervalJitter;
    }

    for (let index = 0; index < hazards.length; index += 1) {
      const item = hazards[index];
      if (!item.active) continue;
      if (item.kind === KIND_ZIGZAG) {
        item.phase += Math.PI * 2 * ZIGZAG.swayHz * dt;
        item.x += Math.sin(item.phase) * ZIGZAG.sway * dt;
      } else if (item.kind === KIND_MINE) {
        item.phase += dt * 2;
        item.x += item.vx * dt + Math.sin(item.phase) * 12 * dt;
      } else {
        item.x += item.vx * dt;
      }
      item.y += item.vy * dt;
      if (item.y > FIELD.height + 120 || item.x < -220 || item.x > FIELD.width + 220) {
        item.active = false;
        continue;
      }
      if (harmless) continue;
      if (circleHitsRect(ship.x, ship.y, ship.r, item.x, item.y, item.w, item.h)) {
        if (ship.invulnerable === 0) {
          item.active = false;
          state.lives -= 1;
          state.deathCause = CAUSE_NAME[item.kind];
          ship.invulnerable = SHIP.invulnerable;
          state.combo = 0;
          state.comboTimer = 0;
          events |= EVENT_HIT;
          if (state.lives === 0) {
            events |= EVENT_OVER;
            return events;
          }
        }
        continue;
      }
      // Graze: close enough to feel it, far enough to live — pays +5, once per hazard.
      if (!item.grazed && ship.invulnerable === 0 && circleNearRect(ship.x, ship.y, ship.r, SCORE.grazeDist, item.x, item.y, item.w, item.h)) {
        item.grazed = true;
        state.grazes += 1;
        state.score += SCORE.graze;
        events |= EVENT_GRAZE;
      }
    }

    for (let index = 0; index < orbs.length; index += 1) {
      const orb = orbs[index];
      if (!orb.active) continue;
      orb.y += orb.speed * dt;
      if (orb.y > FIELD.height + orb.r) {
        orb.active = false;
        continue;
      }
      if (harmless) continue;
      const dx = ship.x - orb.x;
      const dy = ship.y - orb.y;
      const reach = ship.r + orb.r + 4;
      if (dx * dx + dy * dy < reach * reach) {
        orb.active = false;
        state.orbsCollected += 1;
        state.combo = state.comboTimer > 0 ? Math.min(SCORE.comboMax, state.combo + 1) : 1;
        state.comboTimer = SCORE.comboWindow;
        if (state.combo > state.maxCombo) state.maxCombo = state.combo;
        const mult = state.lives === 1 ? SCORE.lowLifeMult : 1;
        state.score += ORB.points * state.combo * mult;
        events |= EVENT_ORB;
      }
    }
    return events;
  }

  reset();
  return { state, reset, step };
}
