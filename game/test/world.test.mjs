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

process.exit(failures === 0 ? 0 : 1);
