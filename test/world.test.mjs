// Headless gameplay tests, run with `node game/test/world.test.mjs` (Node 22, no DOM needed:
// world.js, random.js and the pilot below import nothing browser-side). Exits non-zero on any
// failure.
import { createRandom } from '../src/random.js';
import { createWorld, EVENT_CAUGHT, EVENT_DOOR } from '../src/world.js';
import { FARMER, KNIFE, PLAYER } from '../src/config.js';

let failures = 0;
function check(name, ok, detail) {
  console.log(`${ok ? 'PASS' : 'FAIL'} ${name}${detail ? ` — ${detail}` : ''}`);
  if (!ok) failures += 1;
}

function run(seed, moveFor, maxSeconds = 180) {
  const world = createWorld(createRandom(seed));
  let events = 0;
  for (let i = 0; i < maxSeconds * 60; i += 1) {
    events = world.step(moveFor(world.state, i));
    if (events & (EVENT_CAUGHT | EVENT_DOOR)) break;
  }
  return { world, events };
}

// 1. A stationary player MUST be caught on seeds 1, 7, 42 — proves turkey and obstacles share
//    one coordinate space (obstacles in world coordinates, turkey converted) and the farmer
//    closes in when the player does nothing.
for (const seed of [1, 7, 42]) {
  const { events } = run(seed, () => 0, 90);
  check(`idle player caught on seed ${seed}`, Boolean(events & EVENT_CAUGHT));
}

// 2. Knife geometry: the tip hangs KNIFE.headGap below a running head's top and stays above a
//    slider's back, so running is hit and sliding passes (screen y grows downward).
const groundTop = 600 - 14;
const knifeTipY = groundTop - PLAYER.standHeight - KNIFE.headGap;
check('knife tip clears slider', knifeTipY + KNIFE.height < groundTop - PLAYER.slideHeight,
  `tipBottom=${knifeTipY + KNIFE.height} slideTop=${groundTop - PLAYER.slideHeight}`);
check('knife tip strikes runner', knifeTipY < groundTop - PLAYER.standHeight + 6);

// 3. The proven pilot (the shots.js autopilot, same math) keeps its feathers and wins through
//    the door on every tested seed, in 45-60 s, having truly passed the door's world x.
function makePilot() {
  const SAMPLE = 1 / 30;
  const LOOK = 800;
  const TURKEY_SCREEN_X = 340;
  function pilot(state) {
    const camera = state.distance - TURKEY_SCREEN_X;
    function turkeyAt(t, move) {
      const height = move === -1 ? PLAYER.slideHeight : PLAYER.standHeight;
      let y = state.turkey.y;
      if (move === 1) y = state.turkey.y + PLAYER.jumpVelocity * t + 0.5 * PLAYER.gravity * t * t;
      return { x: state.turkey.x, y, height, width: state.turkey.width };
    }
    function firstThreat(move) {
      for (let t = SAMPLE; t <= LOOK / PLAYER.speed; t += SAMPLE) {
        const box = turkeyAt(t, move);
        const scroll = camera + PLAYER.speed * t;
        for (const item of state.items) {
          if (!item.active || item.kind === 3) continue;
          const x = item.x - scroll;
          if (x > box.x + box.width || x + item.width < box.x) continue;
          if (item.kind === 2) continue;
          if (box.y + box.height > item.y && box.y < item.y + item.height) return { t, kind: item.kind };
        }
      }
      return { t: Infinity, kind: null };
    }
    const runT = firstThreat(0);
    if (runT.t === Infinity) {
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
    if (runT.kind === 1) return -1;
    return runT.t < 0.22 ? 1 : 0;
  }
  return function drive(world) {
    let glide = false;
    let slideHold = false;
    for (let index = 0; index < 120 * 60; index += 1) {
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
      const events = world.step(move);
      if (events & (EVENT_CAUGHT | EVENT_DOOR)) return events;
    }
    return 0;
  };
}

const drive = makePilot();
let inWindow = 0;
for (const seed of [1, 7, 42, 99, 12345, 2026, 777]) {
  const world = createWorld(createRandom(seed));
  const events = drive(world);
  const state = world.state;
  const won = Boolean(events & EVENT_DOOR) && state.won && state.distance >= state.doorX;
  check(`pilot wins seed ${seed} through the door`, won,
    `${state.elapsed.toFixed(1)}s feathers=${state.turkey.feathers} meters=${state.metersRun.toFixed(0)}`);
  if (won && state.elapsed >= 45 && state.elapsed <= 62) inWindow += 1;
}
check('run length is 45-60 s on most seeds', inWindow >= 5, `${inWindow}/7 in window`);

// 4. Reset restores everything a restart needs: score, feathers, farmer position, distance, door.
{
  const world = createWorld(createRandom(1));
  for (let i = 0; i < 600; i += 1) world.step(1);
  world.reset();
  const after = world.state;
  check('reset restores score/feathers/farmer/distance/door',
    after.score === 0 && after.turkey.feathers === 3 && after.farmer.gap === FARMER.gapStart
    && after.distance === 0 && after.doorReached === false && after.won === false && after.taught === 0);
}

// 5. Stage-1 mechanics: double jump, dash, wobbly table, cabinet stairs, flour fog.
import { MOVE, TABLE, FLOUR, STAIRS } from '../src/config.js';
import { EVENT_FLAP, EVENT_FLOUR, EVENT_TIP, KIND_TABLE, KIND_STAIRS, KIND_FLOUR } from '../src/world.js';

// 5a. Double jump ONLY in the Kitchen: in the farmyard a mid-air press does nothing.
{
  const world = createWorld(createRandom(1));
  world.step(1); // jump in the farmyard
  const velAfterJump = world.state.turkey.velocity;
  world.step(0); // release
  world.step(1); // fresh mid-air press
  check('double jump is off in the farmyard',
    world.state.turkey.velocity > velAfterJump,
    `vel ${velAfterJump.toFixed(0)} -> ${world.state.turkey.velocity.toFixed(0)} (gravity only)`);
}
{
  // In the kitchen, run to stage 1, jump, release, press again: velocity resets upward.
  const world = createWorld(createRandom(1));
  while (world.state.stage === 0) world.step(0);
  world.step(1);
  world.step(0);
  world.step(1);
  check('double jump fires in the kitchen', world.state.turkey.velocity < -500,
    `vel=${world.state.turkey.velocity.toFixed(0)} (flap = jumpVelocity*${MOVE.flapScale})`);
  // And only once per jump: a third press does nothing (3 frames of gravity only: two
  // released frames plus the re-press frame itself).
  const velAfterFlap = world.state.turkey.velocity;
  world.step(0);
  world.step(1);
  check('double jump is once per jump', Math.abs(world.state.turkey.velocity - (velAfterFlap + 2 * PLAYER.gravity / 60)) < 1e-6,
    `vel=${world.state.turkey.velocity.toFixed(1)} expected ${(velAfterFlap + 2 * PLAYER.gravity / 60).toFixed(1)}`);
}

// 5b. Dash: move 2 gives +80% speed for 0.6 s, then a 3 s cooldown; a second dash in cooldown fails.
{
  const world = createWorld(createRandom(1));
  world.step(2);
  check('dash engages on request', world.state.turkey.dashTimer > 0 && world.state.turkey.dashCooldown === MOVE.dashCooldown);
  const dashDistance = world.state.distance;
  world.step(2); // request while cooling down
  check('dash respects cooldown', world.state.turkey.dashTimer <= MOVE.dashSeconds && world.state.turkey.dashCooldown > 0
    && world.state.turkey.dashCooldown < MOVE.dashCooldown);
  // Speed: with no stumble, a dashing step covers speed*1.8*STEP.
  world.state.turkey.dashTimer = 0.3;
  const before = world.state.distance;
  world.step(0);
  const gained = world.state.distance - before;
  check('dash boosts speed +80%', Math.abs(gained - PLAYER.speed * (1 + MOVE.dashBoost) / 60) < 0.01,
    `per-step ${gained.toFixed(2)} px`);
}

// 5c. Wobbly table: land on the plank, it wobbles TABLE.tiltSeconds, then tips (EVENT_TIP) and
//     drops the turkey; the fallen plank no longer holds anything up.
{
  const world = createWorld(createRandom(1));
  // Stage a table ahead of the turkey's landing arc: the plank's walkable top spans
  // x+6..x+144, and the jump from a standstill descends through its top around x≈215-260.
  const table = world.state.items.find((it) => !it.active);
  table.active = true;
  table.kind = KIND_TABLE;
  table.x = 216;
  table.width = TABLE.width;
  table.height = TABLE.height;
  table.y = 600 - 14 - 96;
  table.phase = 0;
  table.timer = 0;
  // Walk onto it: jump then fall onto the plank.
  world.step(1);
  let tipped = false;
  let stoodOnTop = false;
  for (let i = 0; i < 240; i += 1) {
    const ev = world.step(0);
    if (world.state.turkey.platform && world.state.turkey.platform.item === table) stoodOnTop = true;
    if (ev & EVENT_TIP) { tipped = true; break; }
  }
  check('table wobbles then tips under the turkey', tipped && stoodOnTop);
  check('fallen table is not standable', world.state.turkey.platform === null || world.state.turkey.platform.item !== table);
}

// 5d. Cabinet stairs: the top shelf is a real platform the turkey can stand on.
{
  const world = createWorld(createRandom(1));
  // Stage the cabinet ahead: the jump from a standstill reaches the top shelf (y≈436) around
  // x≈150-260, so place the shelf top under that part of the arc.
  const stairs = world.state.items.find((it) => !it.active);
  stairs.active = true;
  stairs.kind = KIND_STAIRS;
  stairs.x = 180;
  stairs.width = STAIRS.width;
  stairs.height = STAIRS.height;
  stairs.y = 600 - 14 - STAIRS.height;
  stairs.phase = 0;
  stairs.timer = 0;
  // Jump up and land on the shelf: the turkey must rest at shelf height, not the ground.
  world.step(1);
  let onShelf = false;
  for (let i = 0; i < 240; i += 1) {
    world.step(0);
    const t = world.state.turkey;
    if (t.onGround && t.platform && t.platform.item === stairs
      && Math.abs(t.y + t.height - stairs.y) < 2) { onShelf = true; break; }
  }
  check('cabinet stairs hold the turkey on the high shelf', onShelf,
    onShelf ? `shelf y=${world.state.turkey.y.toFixed(0)}` : 'never landed on shelf');
}

// 5e. Flour basket: bursting sets a ~2 s fog, and the fog decays to zero without any feather lost.
{
  const world = createWorld(createRandom(1));
  const basket = world.state.items.find((it) => !it.active);
  basket.active = true;
  basket.kind = KIND_FLOUR;
  basket.x = world.state.distance - 340 + 340 + 40;
  basket.width = FLOUR.width;
  basket.height = FLOUR.height;
  basket.y = 600 - 14 - FLOUR.height;
  basket.phase = 0;
  basket.timer = 0;
  let burst = false;
  const feathersBefore = world.state.turkey.feathers;
  for (let i = 0; i < 60 && !burst; i += 1) {
    burst = Boolean(world.step(0) & EVENT_FLOUR);
  }
  check('flour basket bursts into fog', burst && world.state.turkey.flourFog > 0);
  check('flour burst costs no feathers', world.state.turkey.feathers === feathersBefore);
  const duration = world.state.turkey.flourFog;
  let frames = 0;
  while (world.state.turkey.flourFog > 0 && frames < 600) { world.step(0); frames += 1; }
  check('flour fog lasts about 2 s', Math.abs(duration - FLOUR.fogSeconds) < 0.1 && frames >= 100,
    `${duration.toFixed(2)}s (${frames} frames)`);
}

process.exit(failures === 0 ? 0 : 1);
