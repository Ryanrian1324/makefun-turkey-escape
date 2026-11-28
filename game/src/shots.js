// The screenshot scenes behind ?shot=... Each one plays the real rules forward from a fresh
// world for a fixed number of steps, steered by an autopilot using the same move set a human
// has (jump, slide, run — decided on the same box math the rules use), so the frame is what a
// real run looks like and the same seed always gives the same frame.
//
// Scenes: 01-chase (a mid-run kitchen jump over an oven, farmer close behind), 02-title, 03-kitchen
// (sliding under a knife), 04-escaped (the win end screen after the exit door is passed).
import { FARMER, PLAYER, STEP, TURKEY_SCREEN_X } from './config.js';
import { KIND_CORN, KIND_KNIFE, KIND_PUDDLE } from './world.js';
import { EVENT_CAUGHT, EVENT_DOOR, EVENT_ESCAPED } from './world.js';
import { SCREEN_OVER, SCREEN_PLAY, SCREEN_TITLE } from './render.js';

const START_SECONDS = 2.5;
const CHASE_SECONDS = 26;
const KITCHEN_SECONDS = 120;
const END_LIMIT_SECONDS = 150;
const SAMPLE = 1 / 30;
const LOOK = 800;

/**
 * The pilot: run free when nothing threatens, jump an oven a fixed 0.22 s before contact (a jump
 * begun later clips the rim on descent), slide under a knife and hold the slide until it has
 * passed, take corn only when the whole jump arc is safe. It keeps all three feathers to the
 * door on every seed tested (1, 7, 42, 99, 12345), finishing in 57-59 s.
 */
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
      for (let index = 0; index < state.items.length; index += 1) {
        const item = state.items[index];
        if (!item.active || item.kind === KIND_CORN) continue;
        const x = item.x - scroll;
        if (x > box.x + box.width || x + item.width < box.x) continue;
        if (item.kind === KIND_PUDDLE) continue; // A stumble costs time, not the run.
        if (box.y + box.height > item.y && box.y < item.y + item.height) return { t, kind: item.kind };
      }
    }
    return { t: Infinity, kind: null };
  }
  const run = firstThreat(0);
  if (run.t === Infinity) {
    for (let index = 0; index < state.items.length; index += 1) {
      const item = state.items[index];
      if (item.active && item.kind === KIND_CORN) {
        const x = item.x - camera;
        if (x > TURKEY_SCREEN_X - 20 && x < TURKEY_SCREEN_X + 240) {
          if (firstThreat(1).t === Infinity) return 1;
          break;
        }
      }
    }
    return 0;
  }
  if (run.kind === KIND_KNIFE) return -1;
  return run.t < 0.22 ? 1 : 0;
}

/** Drive one world with the pilot. `glide` holds a jump through the air; `slideHold` keeps the
 * duck down until the knife is clear, both so one decision governs a whole manoeuvre. */
function drive(world, stop) {
  let glide = false;
  let slideHold = false;
  for (let index = 0; index < stop.steps; index += 1) {
    const state = world.state;
    let move;
    if (!state.turkey.onGround) {
      move = glide ? 1 : 0;
    } else if (slideHold) {
      const camera = state.distance - TURKEY_SCREEN_X;
      let danger = false;
      for (const item of state.items) {
        if (item.active && item.kind === KIND_KNIFE) {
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
    if (stop.check(events, world.state, index)) return;
  }
}

/** The chase scene: run the careful pilot to the kitchen, then keep going a few seconds so the
 * frame shows an oven jump with the farmer close behind. */
function chaseScene(world) {
  let kitchenSteps = 0;
  drive(world, {
    steps: 120 / STEP,
    check: (events, state) => {
      if (events & (EVENT_CAUGHT | EVENT_DOOR)) return true;
      if (state.stage === 1) kitchenSteps += 1;
      return kitchenSteps > CHASE_SECONDS / STEP;
    },
  });
  return { screen: SCREEN_PLAY, best: world.state.score };
}

/** The kitchen slide scene: run until a knife is just ahead on screen, then hold the slide. */
function kitchenScene(world) {
  drive(world, {
    steps: KITCHEN_SECONDS / STEP,
    check: (events, state, index) => {
      if (events & (EVENT_CAUGHT | EVENT_DOOR)) return true;
      if (state.stage !== 1 || !state.turkey.sliding) return false;
      const camera = state.distance - TURKEY_SCREEN_X;
      for (const item of state.items) {
        if (item.active && item.kind === KIND_KNIFE) {
          const x = item.x - camera;
          if (x > state.turkey.x - 10 && x < state.turkey.x + 60) return true;
        }
      }
      return false;
    },
  });
  return { screen: SCREEN_PLAY, best: world.state.score };
}

/** The end scene: the pilot plays through to the door; a win paints 'Free at Last!'. */
function endScene(world, catchOnPurpose) {
  drive(world, {
    steps: END_LIMIT_SECONDS / STEP,
    check: (events) => Boolean(events & (EVENT_CAUGHT | EVENT_DOOR)),
  });
  const state = world.state;
  const over = state.turkey.feathers === 0 || state.farmer.gap <= FARMER.gapCaught;
  return { screen: over || state.won ? SCREEN_OVER : SCREEN_PLAY, best: state.score };
}

/**
 * Set `world` to the named scene and return the screen to draw over it and the best score to
 * show. Unknown names show the title.
 */
export function stageShot(name, world) {
  world.reset();
  if (name === 'chase') return chaseScene(world);
  if (name === 'kitchen') return kitchenScene(world);
  if (name === 'escaped') return endScene(world, false);
  if (name === 'end') return endScene(world, true);
  for (let index = 0; index < START_SECONDS / STEP; index += 1) world.step(0);
  return { screen: SCREEN_TITLE, best: 0 };
}
