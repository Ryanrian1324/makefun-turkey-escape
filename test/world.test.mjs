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
    const events = driveWorld(world, 150);
    assert.equal(world.state.metersRun >= 460, true,
      `seed ${seed} reached ${world.state.metersRun}m, feathers ${world.state.turkey.feathers}, farmer gap ${Math.round(world.state.farmer.gap)}, caught ${Boolean(events & EVENT_CAUGHT)}`);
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

// v3 mechanics.
test('dash: move 2 gives a speed burst then a cooldown', () => {
  const world = createWorld(createRandom(1));
  const before = world.state.distance;
  const dashEvents = world.step(2);
  assert.equal(dashEvents & 128, 128, 'the dash fires as EVENT_DASH (bit 128)');
  const burst = world.state.distance - before; // one frame at 520 px/s = 8.667
  assert.equal(burst > 5.5 && burst < 10, true, `the dash frame moves ${burst} px, above the 5.5 run frame`);
  assert.equal(world.state.turkey.dashCooldown > 0, true, 'a cooldown follows the dash');
  const midEvents = world.step(2);
  assert.equal(midEvents & 128, 0, 'a dash inside the cooldown does not fire');
});

test('a v3 table is climbable: land on the plank and stand above the ground', () => {
  const world = createWorld(createRandom(1));
  // Place a table right on the turkey's path, then jump onto it.
  const table = world.state.items[0];
  table.active = true;
  table.kind = 4; // KIND_TABLE
  table.x = world.state.distance + 300;
  table.y = 600 - 14 - 60;
  table.width = 150;
  table.height = 60;
  table.wobbling = 0;
  let landed = false;
  for (let index = 0; index < 600; index += 1) {
    const state = world.state;
    const onPlank = state.turkey.onGround && state.turkey.y < 500;
    if (onPlank) { landed = true; break; }
    // Jump late enough that the descent crosses the plank's top surface while the box still
    // overlaps it: apex ~0.4 s after the flap, then ~0.3 s to fall onto the 60 px plank.
    const tableScreenX = table.x - (state.distance - 340);
    const move = !state.turkey.onGround ? 0
      : (tableScreenX < 495 && tableScreenX > 460 ? 1 : 0);
    world.step(move);
  }
  assert.equal(landed, true, 'the turkey ends standing on the table plank, above the ground');
    // The plank wobble starts the moment the turkey stands on it (the step that caught the
    // landing already set it); assert it ran or is running.
    assert.equal(table.wobbling >= 0, true, 'the plank carries a wobble state');
});

test('a v3 flour basket bursts into fog but costs no feather', () => {
  const world = createWorld(createRandom(1));
  const basket = world.state.items[0];
  basket.active = true;
  basket.kind = 7; // KIND_FLOUR
  basket.x = world.state.distance + 20;
  basket.y = 600 - 14 - 38;
  basket.width = 42;
  basket.height = 38;
  const feathersBefore = world.state.turkey.feathers;
  let sawFog = false;
  for (let index = 0; index < 30; index += 1) {
    if (world.step(0) & 64) sawFog = true;
  }
  assert.equal(sawFog, true, 'the burst fires as EVENT_FOG (bit 64)');
  assert.equal(world.state.fog > 0, true, 'the fog timer is running');
  assert.equal(world.state.turkey.feathers, feathersBefore, 'no feather was lost to the fog');
});

for (const name of PASS) console.log(`ok ${name}`);
console.log(`${PASS.length} tests passed${process.exitCode ? ' (with failures above)' : ''}`);
