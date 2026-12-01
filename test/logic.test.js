// NEON DODGE logic tests — pure rules, no browser. Run: node test/logic.test.js (exit 0 = all pass).
import assert from 'node:assert/strict';
import { createRandom } from '../game/src/random.js';
import { createWorld, EVENT_GRAZE, EVENT_HIT, EVENT_ORB, EVENT_OVER, EVENT_WAVE, KIND_BOLT, waveSpec } from '../game/src/world.js';
import { STEP } from '../game/src/config.js';

let passed = 0;
function check(name, fn) {
  fn();
  passed += 1;
  console.log('ok -', name);
}

const STILL = { x: 0, y: 0 };

function runSteps(world, seconds, steer = STILL) {
  let events = 0;
  const n = Math.round(seconds / STEP);
  for (let i = 0; i < n; i += 1) events |= world.step(STEP, steer, false);
  return events;
}

check('determinism: same seed + same steering = same game', () => {
  const mk = () => createWorld(createRandom(7));
  const a = mk();
  const b = mk();
  for (let i = 0; i < 3600; i += 1) {
    const steer = { x: Math.sin(i / 30), y: Math.cos(i / 47) };
    a.step(STEP, steer, false);
    b.step(STEP, steer, false);
  }
  assert.equal(a.state.score, b.state.score);
  assert.equal(a.state.lives, b.state.lives);
  assert.equal(a.state.wave, b.state.wave);
  assert.equal(a.state.ship.x, b.state.ship.x);
  assert.equal(a.state.ship.y, b.state.ship.y);
});

check('waves advance every 20 s and pay a wave bonus', () => {
  const world = createWorld(createRandom(11));
  runSteps(world, 19);
  assert.equal(world.state.wave, 1);
  const before = world.state.score;
  runSteps(world, 2);
  assert.equal(world.state.wave, 2);
  assert.ok(world.state.score >= before + 100, `wave 2 bonus 100, got ${world.state.score - before}`);
  runSteps(world, 20);
  assert.equal(world.state.wave, 3);
});

check('waveSpec unlocks kinds per wave', () => {
  assert.equal(waveSpec(1).sweeper, Infinity);
  assert.equal(waveSpec(1).mine, Infinity);
  assert.equal(waveSpec(1).zigzag, Infinity);
  assert.ok(Number.isFinite(waveSpec(2).sweeper));
  assert.equal(waveSpec(2).mine, Infinity);
  assert.ok(Number.isFinite(waveSpec(3).mine));
  assert.equal(waveSpec(3).zigzag, Infinity);
  assert.ok(Number.isFinite(waveSpec(4).zigzag));
  assert.ok(waveSpec(4).bolt < waveSpec(1).bolt, 'bolts get faster per wave');
});

check('graze: hazard passing close without touching pays +5 once', () => {
  const world = createWorld(createRandom(3));
  const s = world.state;
  // Park a bolt 40 px right of the ship centre: inside graze reach (16+34=50), outside hit reach (16).
  const bolt = s.hazards.find((h) => !h.active);
  bolt.active = true;
  bolt.kind = KIND_BOLT;
  bolt.w = 26;
  bolt.h = 64;
  bolt.x = s.ship.x + 40;
  bolt.y = s.ship.y - 200;
  bolt.vx = 0;
  bolt.vy = 60;
  bolt.grazed = false;
  const before = s.score;
  let events = 0;
  for (let i = 0; i < 600 && s.grazes === 0; i += 1) events |= world.step(STEP, STILL, false);
  assert.equal(s.grazes, 1);
  assert.equal(s.score, before + 5);
  assert.ok(events & EVENT_GRAZE);
  assert.equal(s.lives, 3, 'a graze is not a hit');
});

check('orb pickup pays 10, chains a combo up to x5', () => {
  const world = createWorld(createRandom(5));
  const s = world.state;
  const putOrbOnShip = () => {
    const orb = s.orbs.find((o) => !o.active);
    orb.active = true;
    orb.x = s.ship.x;
    orb.y = s.ship.y;
    orb.speed = 0;
    return orb;
  };
  putOrbOnShip();
  let events = world.step(STEP, STILL, false);
  assert.ok(events & EVENT_ORB);
  assert.equal(s.score, 10);
  assert.equal(s.combo, 1);
  putOrbOnShip();
  world.step(STEP, STILL, false);
  assert.equal(s.combo, 2);
  assert.equal(s.score, 30, '10 + 10x2');
  putOrbOnShip();
  world.step(STEP, STILL, false);
  assert.equal(s.combo, 3);
  assert.equal(s.score, 60, '30 + 10x3');
});

check('low life pays double (LAST SPARK x2)', () => {
  const world = createWorld(createRandom(5));
  const s = world.state;
  s.lives = 1;
  const orb = s.orbs.find((o) => !o.active);
  orb.active = true;
  orb.x = s.ship.x;
  orb.y = s.ship.y;
  orb.speed = 0;
  world.step(STEP, STILL, false);
  assert.equal(s.score, 20, '10 x 1 combo x 2 low-life');
});

check('hit: loses a life, names the cause, brief invulnerability, then game over', () => {
  const world = createWorld(createRandom(9));
  const s = world.state;
  const putBoltOnShip = () => {
    const bolt = s.hazards.find((h) => !h.active);
    bolt.active = true;
    bolt.kind = KIND_BOLT;
    bolt.w = 26;
    bolt.h = 64;
    bolt.x = s.ship.x - 13;
    bolt.y = s.ship.y - 10;
    bolt.vx = 0;
    bolt.vy = 0;
    bolt.grazed = false;
    return bolt;
  };
  putBoltOnShip();
  let events = world.step(STEP, STILL, false);
  assert.ok(events & EVENT_HIT);
  assert.equal(s.lives, 2);
  assert.equal(s.deathCause, 'A BOLT');
  // Invulnerable: a second bolt on the ship this step does not hit again.
  putBoltOnShip();
  events = world.step(STEP, STILL, false);
  assert.equal(s.lives, 2);
  assert.ok(!(events & EVENT_HIT));
  // Two more real hits end the game.
  s.ship.invulnerable = 0;
  putBoltOnShip();
  world.step(STEP, STILL, false);
  assert.equal(s.lives, 1);
  s.ship.invulnerable = 0;
  putBoltOnShip();
  events = world.step(STEP, STILL, false);
  assert.ok(events & EVENT_OVER);
  assert.equal(s.lives, 0);
});

check('harmless backdrop: nothing scores, nothing hits', () => {
  const world = createWorld(createRandom(2));
  runSteps(world, 30, STILL);
  // Re-run the same 30 s harmless and compare: score must stay 0.
  const w2 = createWorld(createRandom(2));
  for (let i = 0; i < Math.round(30 / STEP); i += 1) w2.step(STEP, STILL, true);
  assert.equal(w2.state.score, 0);
  assert.equal(w2.state.lives, 3);
  assert.ok(w2.state.hazards.some((h) => h.active) || w2.state.orbs.some((o) => o.active), 'things still fall');
});

check('reset restores a fresh game', () => {
  const world = createWorld(createRandom(4));
  runSteps(world, 25);
  world.reset();
  assert.equal(world.state.score, 0);
  assert.equal(world.state.lives, 3);
  assert.equal(world.state.wave, 1);
  assert.equal(world.state.elapsed, 0);
  assert.equal(world.state.combo, 0);
  assert.equal(world.state.grazes, 0);
  assert.equal(world.state.deathCause, '');
});

check('fuzz: 600 s of random steering never produces NaN', () => {
  const world = createWorld(createRandom(99));
  const rnd = createRandom(1234);
  for (let i = 0; i < Math.round(600 / STEP); i += 1) {
    world.step(STEP, { x: rnd() * 2 - 1, y: rnd() * 2 - 1 }, false);
    if (world.state.lives === 0) world.reset();
  }
  assert.ok(Number.isFinite(world.state.ship.x));
  assert.ok(Number.isFinite(world.state.ship.y));
  assert.ok(Number.isFinite(world.state.score));
});

console.log(`\nLOGIC PASSED (${passed} checks).`);
