// The screenshot scenes behind ?shot=start|play|end. Each one plays the real rules forward from a
// fresh world for a fixed number of steps, steered by a simple autopilot (jump the ovens, slide
// under the knives, take the gravy puddles as lost feathers and chase the corn arcs), so the
// frame is what a real run looks like and the same seed always gives the same frame.
import { FARMER, FIELD, PLAYER, STEP, TURKEY_SCREEN_X } from './config.js';
import { KIND_CORN, KIND_KNIFE, KIND_OVEN, KIND_PUDDLE } from './world.js';
import { EVENT_CAUGHT, EVENT_ESCAPED } from './world.js';
import { SCREEN_OVER, SCREEN_PLAY, SCREEN_TITLE } from './render.js';

const START_SECONDS = 2.5;
const PLAY_SECONDS = 22;
const END_LIMIT_SECONDS = 240;
const KITCHEN_LIMIT_SECONDS = 150;
/**
 * How far ahead, in world pixels, the autopilot looks: the play scene's pilot looks well ahead
 * and keeps its feathers; the end scene's looks barely ahead, so the farmer closes in, as a
 * hurried player is caught.
 */
const LOOK_PLAY = 620;
const LOOK_END = 150;
const SAMPLE = 1 / 30;

/** The turkey's collision box at a moment `t` ahead, given the move it would then be holding. */
function turkeyAt(state, t, move) {
  const turkey = state.turkey;
  const slide = move === -1;
  const height = slide ? PLAYER.slideHeight : PLAYER.standHeight;
  let y = turkey.y;
  if (!turkey.onGround) {
    y = turkey.y + turkey.velocity * t + 0.5 * PLAYER.gravity * t * t;
  } else if (move === 1 && t > 0) {
    y = turkey.y + PLAYER.jumpVelocity * t + 0.5 * PLAYER.gravity * t * t;
  } else {
    y = turkey.y;
  }
  return { x: turkey.x, y, height, width: turkey.width };
}

/**
 * Seconds until moving `move` (1 jump, -1 slide, 0 run) first touches a solid hazard; Infinity
 * when it never does. Corn is never a reason to refuse a move.
 */
function timeToHit(state, move, look) {
  const camera = state.distance - TURKEY_SCREEN_X + PLAYER.speed * 0;
  for (let t = SAMPLE; t <= look / PLAYER.speed; t += SAMPLE) {
    const box = turkeyAt(state, t, move);
    const scroll = camera + PLAYER.speed * t;
    for (let index = 0; index < state.items.length; index += 1) {
      const item = state.items[index];
      if (!item.active || item.kind === KIND_CORN) continue;
      const x = item.x - scroll;
      if (x > box.x + box.width || x + item.width < box.x) continue;
      if (item.kind === KIND_PUDDLE) continue; // A stumble costs time, not the run: ignored here.
      const bottom = box.y + box.height;
      if (bottom > item.y && box.y < item.y + item.height) return t;
    }
  }
  return Infinity;
}

function autopilot(state, look) {
  // Chase the lowest corn when it is free to take.
  let jump = timeToHit(state, 1, look);
  let run = timeToHit(state, 0, look);
  let slide = timeToHit(state, -1, look);
  const best = Math.max(jump, run, slide);
  if (best === Infinity) {
    // Nothing threatens: take corn ahead if any, else run.
    const camera = state.distance - TURKEY_SCREEN_X;
    for (let index = 0; index < state.items.length; index += 1) {
      const item = state.items[index];
      if (item.active && item.kind === KIND_CORN) {
        const x = item.x - camera;
        if (x > TURKEY_SCREEN_X - 20 && x < TURKEY_SCREEN_X + 260) return state.turkey.onGround ? 1 : 0;
      }
    }
    return 0;
  }
  return jump > run && jump > slide ? 1 : slide > run ? -1 : 0;
}

/**
 * Set `world` to the named scene (start, play or end; any other name is start) and return the
 * screen to draw over it and the best score to show.
 */
export function stageShot(name, world) {
  world.reset();
  if (name === 'kitchen') {
    // Run under the careful pilot until the kitchen stage, then a few more seconds of it.
    let kitchenSteps = 0;
    for (let index = 0; index < KITCHEN_LIMIT_SECONDS / STEP; index += 1) {
      if (world.step(autopilot(world.state, LOOK_PLAY)) & (EVENT_CAUGHT | EVENT_ESCAPED)) break;
      if (world.state.stage === 1) kitchenSteps += 1;
      if (kitchenSteps > 6 / STEP) break;
    }
    return { screen: SCREEN_PLAY, best: world.state.score };
  }
  if (name !== 'play' && name !== 'end') {
    for (let index = 0; index < START_SECONDS / STEP; index += 1) world.step(0);
    return { screen: SCREEN_TITLE, best: 0 };
  }
  const limit = name === 'end' ? END_LIMIT_SECONDS : PLAY_SECONDS;
  const look = name === 'end' ? LOOK_END : LOOK_PLAY;
  for (let index = 0; index < limit / STEP; index += 1) {
    if (world.step(autopilot(world.state, look)) & (EVENT_CAUGHT | EVENT_ESCAPED)) break;
  }
  const state = world.state;
  const over = state.turkey.feathers === 0 || state.farmer.gap <= FARMER.gapCaught;
  return { screen: over ? SCREEN_OVER : SCREEN_PLAY, best: state.score };
}
