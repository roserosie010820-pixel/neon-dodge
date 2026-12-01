// The screenshot scenes behind ?shot=cover|wave3|risk|over. Each one plays the real rules
// forward from a fresh world for a fixed number of steps, steered by a simple autopilot
// (look ahead each way the ship could move, keep clear of hazards, chase the nearest orb
// when that is safe), so the frame is what a real game looks like and the same seed always
// gives the same frame. The autopilot is also exported for the balance test, so the same
// pilot that stages the shots is the one the difficulty curve is measured with.
import { FIELD, SHIP, STEP } from './config.js';
import { EVENT_OVER } from './world.js';
import { SCREEN_OVER, SCREEN_PLAY, SCREEN_TITLE } from './render.js';

const COVER_SECONDS = 26; // wave 2 (waves last 20 s): cover shows WAVE 2 in play
const WAVE3_SECONDS = 46; // into wave 3, a different wave number from the cover
const RISK_SECONDS = 30;
const END_LIMIT_SECONDS = 600;
/**
 * How far ahead, in seconds, the autopilot checks each way it could move: the play scenes'
 * pilot looks well ahead and keeps all its lives; the end scene's looks only a moment ahead,
 * so it is caught out once the hazards speed up, as a hurried player is.
 */
const HORIZON_PLAY = 0.7;
const HORIZON_END = 0.08;
const SAMPLE = 1 / 30;
/** Extra room, each side, it keeps between the ship and a hazard. */
const MARGIN = 12;

const DIRS = [
  { x: 0, y: 0 },
  { x: -1, y: 0 },
  { x: 1, y: 0 },
  { x: 0, y: -1 },
  { x: 0, y: 1 },
  { x: -0.7071, y: -0.7071 },
  { x: 0.7071, y: -0.7071 },
  { x: -0.7071, y: 0.7071 },
  { x: 0.7071, y: 0.7071 },
];

/** Seconds until moving in `dir` runs the ship into a hazard; Infinity when it never does. */
function timeToHit(state, dir, horizon) {
  const ship = state.ship;
  for (let t = SAMPLE; t <= horizon; t += SAMPLE) {
    const x = Math.min(FIELD.width - ship.r, Math.max(ship.r, ship.x + dir.x * SHIP.speed * t));
    const y = Math.min(FIELD.height - ship.r, Math.max(ship.r, ship.y + dir.y * SHIP.speed * t));
    for (let index = 0; index < state.hazards.length; index += 1) {
      const item = state.hazards[index];
      if (!item.active) continue;
      const ix = item.x + item.vx * t;
      const iy = item.y + item.vy * t;
      const nx = Math.max(ix, Math.min(x, ix + item.w));
      const ny = Math.max(iy, Math.min(y, iy + item.h));
      const dx = x - nx;
      const dy = y - ny;
      const reach = ship.r + MARGIN;
      if (dx * dx + dy * dy < reach * reach) return t;
    }
  }
  return Infinity;
}

/** Of the safe ways to move, the one toward the nearest orb (or the centre); else the one that is hit last. */
export function autopilot(state, horizon) {
  const ship = state.ship;
  let orb = null;
  for (let index = 0; index < state.orbs.length; index += 1) {
    const item = state.orbs[index];
    if (item.active && (orb === null || item.y > orb.y)) orb = item;
  }
  const targetX = orb === null ? FIELD.width / 2 : orb.x;
  const targetY = orb === null ? FIELD.height / 2 : orb.y;
  const dx = targetX - ship.x;
  const dy = targetY - ship.y;
  const dist = Math.hypot(dx, dy);
  let wanted = DIRS[0];
  if (dist > 12) {
    const nx = dx / dist;
    const ny = dy / dist;
    let bestDot = -2;
    for (const dir of DIRS) {
      const dot = dir.x * nx + dir.y * ny;
      if (dot > bestDot) {
        bestDot = dot;
        wanted = dir;
      }
    }
  }
  let best = wanted;
  let bestTime = timeToHit(state, wanted, horizon);
  for (const dir of DIRS) {
    if (dir === best) continue;
    if (bestTime === Infinity) break;
    const time = timeToHit(state, dir, horizon);
    if (time > bestTime) {
      bestTime = time;
      best = dir;
    }
  }
  return best;
}

/**
 * Set `world` to the named scene (cover, wave3, risk, over; any other name is the title
 * backdrop) and return the screen to draw over it and the best score to show.
 */
export function stageShot(name, world) {
  world.reset();
  if (name !== 'cover' && name !== 'wave3' && name !== 'risk' && name !== 'over') {
    for (let index = 0; index < 5 / STEP; index += 1) world.step(STEP, { x: 0, y: 0 }, true);
    return { screen: SCREEN_TITLE, best: 0 };
  }
  if (name === 'over') {
    for (let index = 0; index < END_LIMIT_SECONDS / STEP; index += 1) {
      if (world.step(STEP, autopilot(world.state, HORIZON_END), false) & EVENT_OVER) break;
    }
    return { screen: world.state.lives === 0 ? SCREEN_OVER : SCREEN_PLAY, best: world.state.score };
  }
  const seconds = name === 'cover' ? COVER_SECONDS : name === 'wave3' ? WAVE3_SECONDS : RISK_SECONDS;
  for (let index = 0; index < seconds / STEP; index += 1) {
    const events = world.step(STEP, autopilot(world.state, HORIZON_PLAY), false);
    if (events & EVENT_OVER) break;
    // The risk shot wants a graze on the books: keep flying until one has happened.
    if (name === 'risk' && world.state.grazes >= 2 && world.state.combo >= 2) break;
  }
  // If the risk shot never grazed in its window, run on a little longer (still capped).
  if (name === 'risk' && world.state.grazes < 2) {
    for (let index = 0; index < 15 / STEP; index += 1) {
      if (world.step(STEP, autopilot(world.state, HORIZON_PLAY), false) & EVENT_OVER) break;
      if (world.state.grazes >= 2) break;
    }
  }
  const over = world.state.lives === 0;
  return { screen: over ? SCREEN_OVER : SCREEN_PLAY, best: world.state.score };
}
