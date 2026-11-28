// Node test harness for the world rules: fixed-seed runs assert the game is winnable, losable,
// and that the double jump behaves. Run: node test/world.test.mjs
import assert from 'node:assert/strict';
import { createRandom } from '../game/src/random.js';
import { createWorld, EVENT_CAUGHT, EVENT_ESCAPED } from '../game/src/world.js';
import { PLAYER, TURKEY_SCREEN_X } from '../game/src/config.js';

const PASS = [];
function test(name, fn) {
  try {
    fn();
    PASS.push(name);
  } catch (error) {
    console.error(`FAIL ${name}:`, error.message);
    process.exitCode = 1;
  }
}

function runUntil(world, move, seconds, stopFlags) {
  let events = 0;
  for (let index = 0; index < seconds * 60; index += 1) {
    events = world.step(typeof move === 'function' ? move(index) : move);
    if (stopFlags && events & stopFlags) break;
  }
  return events;
}

/** The careful pilot, the same rule the screenshot autopilot uses: jump ovens a beat before
 * contact, slide knives and hold until they pass, take corn when the arc is free. */
function pilot(state) {
  const camera = state.distance - TURKEY_SCREEN_X;
  function turkeyAt(t, move) {
    const height = move === -1 ? PLAYER.slideHeight : PLAYER.standHeight;
    let y = state.turkey.y;
    if (move === 1) y = state.turkey.y + PLAYER.jumpVelocity * t + 0.5 * PLAYER.gravity * t * t;
    return { x: state.turkey.x, y, height, width: state.turkey.width };
  }
  function firstThreat(move) {
    for (let t = 1 / 30; t <= 800 / PLAYER.speed; t += 1 / 30) {
      const box = turkeyAt(t, move);
      const scroll = camera + PLAYER.speed * t;
      for (const item of state.items) {
        if (!item.active || item.kind === 3) continue;
        const x = item.x - scroll;
        if (x > box.x + box.width || x + item.width < box.x) continue;
        if (item.kind === 2) continue; // A stumble costs time, not the run.
        if (box.y + box.height > item.y && box.y < item.y + item.height) return { t, kind: item.kind };
      }
    }
    return { t: Infinity, kind: null };
  }
  const run = firstThreat(0);
  if (run.t === Infinity) {
    for (const item of state.items) {
      if (item.active && item.kind === 3) {
        const x = item.x - camera;
        if (x > TURKEY_SCREEN_X - 20 && x < TURKEY_SCREEN_X + 240) {
          if (firstThreat(1).t === Infinity) return 1;
          break;
        }
      }
    }
    return 0;
  }
  if (run.kind === 1) return -1;
  return run.t < 0.22 ? 1 : 0;
}

/** Drive one world with the pilot, holding jumps and slides through whole manoeuvres. */
function driveWorld(world, seconds) {
  let glide = false;
  let slideHold = false;
  let events = 0;
  for (let index = 0; index < seconds * 60; index += 1) {
    const state = world.state;
    let move;
    if (!state.turkey.onGround) move = glide ? 1 : 0;
    else if (slideHold) {
      const camera = state.distance - TURKEY_SCREEN_X;
      let danger = false;
      for (const item of state.items) {
        if (item.active && item.kind === 1) {
          const x = item.x - camera;
          if (x < state.turkey.x + state.turkey.width + 80 && x + item.width > state.turkey.x - 30) danger = true;
        }
      }
      if (danger) move = -1;
      else { slideHold = false; move = pilot(state); }
    } else {
      move = pilot(state);
      glide = move === 1;
      slideHold = move === -1;
    }
    events = world.step(move);
    if (events & (EVENT_CAUGHT | EVENT_ESCAPED)) break;
  }
  return events;
}

test('seeds 1, 7, 42 are all winnable with a careful pilot', () => {
  for (const seed of [1, 7, 42]) {
    const world = createWorld(createRandom(seed));
    driveWorld(world, 150);
    assert.equal(world.state.metersRun >= 460, true, `seed ${seed} reached ${world.state.metersRun}m`);
  }
});

test('a motionless turkey is caught by the run', () => {
  let caughtAny = false;
  for (const seed of [1, 7, 42]) {
    const world = createWorld(createRandom(seed));
    runUntil(world, 0, 300, EVENT_CAUGHT | EVENT_ESCAPED);
    if (world.state.turkey.feathers === 0 || world.state.farmer.gap <= 60) caughtAny = true;
  }
  assert.equal(caughtAny, true, 'an idle turkey eventually loses to the run');
});

test('double jump: the second press mid-air re-flaps in the kitchen, gravity-only in the farmyard', () => {
  const world = createWorld(createRandom(1));
  // Farmyard: one jump, then a second press must not re-launch (pure gravity drift).
  world.step(1);
  assert.equal(world.state.turkey.onGround, false);
  world.step(1);
  const afterGravity = world.state.turkey.velocity;
  world.step(1);
  assert.equal(Math.abs(world.state.turkey.velocity - (afterGravity + PLAYER.gravity / 60)) < 1e-6,
    true, 'no re-flap in the farmyard: velocity only gains gravity');
  // Kitchen: the wing-flap resets velocity upward on the second press.
  while (world.state.stage === 0) world.step(0);
  world.step(0); // land
  world.step(1);
  world.step(1);
  assert.equal(world.state.turkey.velocity < -500, true, 'second press re-launches upward');
});

test('a motionless run never escapes (the door is never reached by idling)', () => {
  const world = createWorld(createRandom(1));
  let doorEvents = 0;
  for (let index = 0; index < 240 * 60; index += 1) {
    doorEvents = world.step(0);
    if (doorEvents & (EVENT_CAUGHT | EVENT_ESCAPED)) break;
  }
  assert.equal(doorEvents & EVENT_ESCAPED, 0, 'a motionless run never escapes');
});

for (const name of PASS) console.log(`ok ${name}`);
console.log(`${PASS.length} tests passed${process.exitCode ? ' (with failures above)' : ''}`);
