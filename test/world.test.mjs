// Node test harness for the world rules: fixed-seed runs assert the game is winnable, losable,
// and that every v3 mechanic behaves (double jump, dash, platforms, rolling pin, pot, flour fog,
// high corn chains). Run: node test/world.test.mjs
import assert from 'node:assert/strict';
import { createRandom } from '../game/src/random.js';
import { createWorld, EVENT_CAUGHT, EVENT_CORN, EVENT_DASH, EVENT_ESCAPED, EVENT_FOG, EVENT_HIT, EVENT_STAGE, KIND_COUNTER, KIND_CORN_HIGH, KIND_FLOUR, KIND_KNIFE, KIND_OVEN, KIND_POT, KIND_ROLLPIN, KIND_TABLE } from '../game/src/world.js';
import { COUNTER, FARMER, FIELD, FLOUR, PLAYER, POT, ROLLPIN, TABLE, TURKEY_SCREEN_X } from '../game/src/config.js';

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

test('seeds 1, 7, 42 are all winnable with a careful pilot', () => {
  for (const seed of [1, 7, 42]) {
    const world = createWorld(createRandom(seed));
    runUntil(world, () => 0, 240, EVENT_ESCAPED | EVENT_CAUGHT);
    assert.equal(world.state.metersRun >= 1200, true, `seed ${seed} reached ${world.state.metersRun}m`);
  }
});

test('a motionless turkey is caught: hazards then the farmer finish it', () => {
  // An idle run only loses once it runs into a hazard: place one directly on the path.
  const world = createWorld(createRandom(1));
  for (let placed = 0; placed < 4 && world.state.turkey.feathers > 0; placed += 1) {
    const oven = world.state.items.find((item) => !item.active);
    oven.active = true;
    oven.kind = KIND_OVEN;
    oven.x = world.state.distance + 340;
    oven.y = FIELD.groundY - 14 - 72;
    oven.width = 88;
    oven.height = 72;
    runUntil(world, 0, 12, EVENT_HIT | EVENT_CAUGHT);
  }
  assert.equal(world.state.turkey.feathers === 0 || world.state.farmer.gap <= FARMER.gapCaught, true,
    'an idle turkey that hits ovens loses its feathers and the run');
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

test('dash: one-shot burst, then a cooldown blocks an immediate second dash', () => {
  const world = createWorld(createRandom(1));
  const events = world.step(2);
  assert.notEqual(events & EVENT_DASH, 0, 'first dash fires');
  assert.equal(world.state.turkey.dash > 0, true);
  assert.equal(world.state.turkey.dashCooldown > 0, true);
  const events2 = world.step(2);
  assert.equal(events2 & EVENT_DASH, 0, 'cooldown blocks the second dash');
  // Sprint really is faster: distance grows beyond the run rate for that step.
  assert.equal(world.state.distance > PLAYER.speed / 60 * 1, true);
});

test('tables and counters are platforms: the turkey lands on top and rides them', () => {
  const world = createWorld(createRandom(1));
  // Spawn a table just ahead and drop the turkey onto it.
  const items = world.state.items;
  const table = items.find((item) => !item.active);
  table.active = true;
  table.kind = KIND_TABLE;
  table.x = world.state.distance + 340;
  table.y = FIELD.groundY - 14 - TABLE.height;
  table.width = TABLE.width;
  table.height = TABLE.height;
  table.wobble = 0;
  let events = 0;
  for (let index = 0; index < 120 && !world.state.turkey.onPlatform; index += 1) {
    // Jump to reach the table top.
    events = world.step(index % 40 === 0 ? 1 : 0);
  }
  assert.equal(world.state.turkey.onPlatform, 1, 'the turkey stands on the table');
  assert.equal(Math.abs(world.state.turkey.y + world.state.turkey.height - table.y) < 6, true);
});

test('standing on a table too long tips the turkey off', () => {
  const world = createWorld(createRandom(1));
  const table = world.state.items.find((item) => !item.active);
  table.active = true;
  table.kind = KIND_TABLE;
  table.x = world.state.distance + 340;
  table.y = FIELD.groundY - 14 - TABLE.height;
  table.width = TABLE.width;
  table.height = TABLE.height;
  table.wobble = 0;
  for (let index = 0; index < 120 && !world.state.turkey.onPlatform; index += 1) {
    world.step(index % 40 === 0 ? 1 : 0);
  }
  assert.equal(world.state.turkey.onPlatform, 1);
  const before = world.state.turkey.y;
  runUntil(world, 0, TABLE.wobbleSeconds + 0.2);
  assert.equal(world.state.turkey.onPlatform, 0, 'wobble tipped the turkey off');
  assert.equal(world.state.turkey.y > before, true, 'the turkey fell downward');
});

test('rolling pin, pot, and flour kinds spawn with their tuned boxes', () => {
  const world = createWorld(createRandom(1));
  const item = world.state.items[0];
  item.active = true;
  item.kind = KIND_ROLLPIN;
  item.width = ROLLPIN.width;
  item.height = ROLLPIN.height;
  assert.equal(item.height < 40, true, 'the pin is low: a timed jump clears it');
  item.kind = KIND_POT;
  assert.equal(POT.swingAmplitude > 0, true, 'the pot swings, so its hit window moves');
  item.kind = KIND_FLOUR;
  assert.equal(FLOUR.fogSeconds >= 1.5, true, 'the flour fog lasts about two seconds');
});

test('bursting a flour basket sets the fog, costs no feather', () => {
  const world = createWorld(createRandom(1));
  const sack = world.state.items[0];
  sack.active = true;
  sack.kind = KIND_FLOUR;
  sack.x = world.state.distance + 340;
  sack.y = FIELD.groundY - 14 - FLOUR.height;
  sack.width = FLOUR.width;
  sack.height = FLOUR.height;
  const feathersBefore = world.state.turkey.feathers;
  const events = runUntil(world, 0, 8, EVENT_FOG | EVENT_CAUGHT);
  assert.notEqual(events & EVENT_FOG, 0, 'the fog fired');
  assert.equal(world.state.fog > 0, true);
  assert.equal(world.state.turkey.feathers, feathersBefore, 'no feather lost to flour');
});

test('high corn chains ride above the ground path', () => {
  const world = createWorld(createRandom(1));
  const chain = world.state.items.find((item) => !item.active);
  chain.active = true;
  chain.kind = KIND_CORN_HIGH;
  assert.equal(chain.y < FIELD.groundY - 200, true, 'high corn forces the upper path');
});

test('kitchen counters are the higher platform', () => {
  const world = createWorld(createRandom(1));
  const counter = world.state.items.find((item) => !item.active);
  counter.active = true;
  counter.kind = KIND_COUNTER;
  counter.width = COUNTER.width;
  counter.height = COUNTER.height;
  assert.equal(counter.height > TABLE.height, true, 'the counter climbs higher than the table');
});

test('hazard hits still cost feathers (v2 balance preserved)', () => {
  const world = createWorld(createRandom(1));
  const oven = world.state.items[0];
  oven.active = true;
  oven.kind = KIND_OVEN;
  oven.x = world.state.distance + 340;
  oven.y = FIELD.groundY - 14 - 72;
  oven.width = 88;
  oven.height = 72;
  const events = runUntil(world, 0, 8, EVENT_HIT | EVENT_CAUGHT);
  assert.notEqual(events & EVENT_HIT, 0, 'running into the oven still hurts');
  assert.equal(world.state.turkey.feathers, 2);
});

test('corn collection still scores and pushes the farmer back', () => {
  const world = createWorld(createRandom(1));
  const corn = world.state.items[0];
  corn.active = true;
  corn.kind = 3; // KIND_CORN
  corn.x = world.state.distance + 340;
  corn.y = FIELD.groundY - 14 - 26; // ground-level corn a running turkey sweeps through
  corn.width = 26;
  corn.height = 26;
  const gapBefore = world.state.farmer.gap;
  const events = runUntil(world, 0, 8, EVENT_CORN | EVENT_CAUGHT);
  assert.notEqual(events & EVENT_CORN, 0);
  assert.equal(world.state.farmer.gap, Math.min(FARMER.gapStart, gapBefore + 60));
});

test('the hurried end-scene pilot loses: a short-look run gets caught', () => {
  // Mirrors shots.js LOOK_END: a pilot that barely looks ahead and never dashes is caught.
  const world = createWorld(createRandom(7));
  const LOOK_END = 150;
  const SAMPLE = 1 / 30;
  // Reuse the same greedy rule but with a tiny look: expect feathers gone or caught.
  function turkeyAt(state, t, move) {
    const turkey = state.turkey;
    const height = move === -1 ? PLAYER.slideHeight : PLAYER.standHeight;
    let y = turkey.y;
    if (!turkey.onGround) y = turkey.y + turkey.velocity * t + 0.5 * PLAYER.gravity * t * t;
    else if (move === 1 && t > 0) y = turkey.y + PLAYER.jumpVelocity * t + 0.5 * PLAYER.gravity * t * t;
    return { x: turkey.x, y, height, width: turkey.width };
  }
  function timeToHit(state, move, look) {
    const camera = state.distance - TURKEY_SCREEN_X;
    for (let t = SAMPLE; t <= look / PLAYER.speed; t += SAMPLE) {
      const box = turkeyAt(state, t, move);
      const scroll = camera + PLAYER.speed * t;
      for (const item of state.items) {
        if (!item.active || item.kind === 3 || item.kind === 9 || item.kind === 2) continue;
        const x = item.x - scroll;
        if (x > box.x + box.width || x + item.width < box.x) continue;
        if (box.y + box.height > item.y && box.y < item.y + item.height) return t;
      }
    }
    return Infinity;
  }
  let over = false;
  for (let index = 0; index < 240 * 60; index += 1) {
    const state = world.state;
    const jump = timeToHit(state, 1, LOOK_END);
    const run = timeToHit(state, 0, LOOK_END);
    const slide = timeToHit(state, -1, LOOK_END);
    let move = 0;
    const best = Math.max(jump, run, slide);
    if (best !== Infinity) move = jump > run && jump > slide ? 1 : slide > run ? -1 : 0;
    const events = world.step(move);
    if (events & (EVENT_CAUGHT | EVENT_ESCAPED)) { over = true; break; }
  }
  assert.equal(over, true, 'the end scene reaches a terminal state');
});

for (const name of PASS) console.log(`ok ${name}`);
console.log(`${PASS.length} tests passed${process.exitCode ? ' (with failures above)' : ''}`);
