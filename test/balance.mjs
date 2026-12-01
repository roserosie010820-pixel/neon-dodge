// NEON DODGE balance check — autopilot vs idle stick, same seed.
// Run: node test/balance.mjs (exit 0 = curve holds).
// Bar: the autopilot survives wave 1 (20 s) alive; the idle ship dies inside wave 1.
import { createRandom } from '../game/src/random.js';
import { createWorld, EVENT_OVER } from '../game/src/world.js';
import { autopilot } from '../game/src/shots.js';
import { STEP } from '../game/src/config.js';

const SEED = 7;
const STILL = { x: 0, y: 0 };

function run(seed, pilot, seconds) {
  const world = createWorld(createRandom(seed));
  let diedAt = null;
  let events = 0;
  for (let i = 0; i < Math.round(seconds / STEP); i += 1) {
    const steer = pilot ? autopilot(world.state, 0.7) : STILL;
    events = world.step(STEP, steer, false);
    if (events & EVENT_OVER) {
      diedAt = world.state.elapsed;
      break;
    }
  }
  return { score: world.state.score, lives: world.state.lives, wave: world.state.wave, diedAt, grazes: world.state.grazes, orbs: world.state.orbsCollected };
}

const auto = run(SEED, true, 60);
const idle = run(SEED, false, 60);
console.log(`autopilot 60 s: score=${auto.score} lives=${auto.lives} wave=${auto.wave} diedAt=${auto.diedAt ?? 'alive'} grazes=${auto.grazes} orbs=${auto.orbs}`);
console.log(`idle      60 s: score=${idle.score} lives=${idle.lives} wave=${idle.wave} diedAt=${idle.diedAt ?? 'alive'} grazes=${idle.grazes} orbs=${idle.orbs}`);

const failures = [];
if (auto.diedAt !== null && auto.diedAt < 20) failures.push(`autopilot died in wave 1 at ${auto.diedAt.toFixed(1)}s`);
if (idle.diedAt === null || idle.diedAt >= 20) failures.push(`idle ship survived wave 1 (diedAt=${idle.diedAt})`);
if (auto.score <= 0) failures.push('autopilot scored 0 in 60 s');
if (auto.grazes === 0) failures.push('autopilot never grazed in 60 s (risk scoring unproven)');

if (failures.length) {
  console.log(`\nBALANCE FAILURES: ${failures.join('; ')}`);
  process.exit(1);
}
console.log('\nBALANCE PASSED.');
