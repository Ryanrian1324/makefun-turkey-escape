// Uji jalan Stage-1 (Turkeysday Runaway): satu run otomatis penuh sampai pintu keluar,
// memakai mekanik baru secara eksplisit — dash (move 2) di jalur aman, dan double jump
// (release satu frame, lalu press lagi) saat melayang di stage Kitchen.
// Jalankan: node game/test/run.sim.mjs
import { createRandom } from '../src/random.js';
import {
  createWorld, EVENT_CAUGHT, EVENT_DASH, EVENT_ESCAPED, EVENT_FOG, EVENT_HIT,
} from '../src/world.js';
import { PLAYER, TURKEY_SCREEN_X } from '../src/config.js';

const SAMPLE = 1 / 30;
const LOOK = 800;

/** The proven pilot: jump 0.22 s before a hit, slide under a knife, take safe corn. */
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
        if (!item.active || item.kind === 3) continue; // corn is a prize, not a threat
        const x = item.x - scroll;
        if (x > box.x + box.width || x + item.width < box.x) continue;
        if (item.kind === 2) continue; // a gravy puddle costs time, not a feather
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

/** Is the ground path clear of everything that costs a feather, out to `look` px? */
function groundClear(state, look) {
  const camera = state.distance - TURKEY_SCREEN_X;
  const top = state.turkey.y + PLAYER.standHeight;
  for (let t = SAMPLE; t <= look / PLAYER.speed; t += SAMPLE) {
    const scroll = camera + PLAYER.speed * t;
    for (const item of state.items) {
      if (!item.active || item.kind === 3 || item.kind === 2) continue;
      const x = item.x - scroll;
      if (x > state.turkey.x + state.turkey.width || x + item.width < state.turkey.x) continue;
      if (top > item.y && state.turkey.y < item.y + item.height) return false;
    }
  }
  return true;
}

/** One run. Returns the event flags of the final step plus a tally of mechanics used. */
function drive(world, stats) {
  let glide = false;
  let slideHold = false;
  let flapState = 0; // 0 = none queued, 1 = release next frame, 2 = press after the release

  for (let index = 0; index < 150 * 60; index += 1) {
    const state = world.state;
    const turkey = state.turkey;
    let move;

    if (!turkey.onGround) {
      if (flapState === 1 && state.stage >= 1 && turkey.jumpsUsed === 1) {
        move = 0; // the button comes up for exactly one frame: a fresh press needs release
        flapState = 2;
      } else if (flapState === 2) {
        move = 1; // the second wing flap
        flapState = 0;
        stats.flaps += 1;
      } else {
        move = glide ? 1 : 0;
      }
    } else {
      flapState = 0;
      glide = false;
      if (slideHold) {
        const camera = state.distance - TURKEY_SCREEN_X;
        let danger = false;
        for (const item of state.items) {
          if (item.active && item.kind === 1) {
            const x = item.x - camera;
            if (x < turkey.x + turkey.width + 80 && x + item.width > turkey.x - 30) danger = true;
          }
        }
        if (danger) move = -1;
        else { slideHold = false; move = pilot(state); }
      } else {
        move = pilot(state);
        glide = move === 1;
        slideHold = move === -1;
        // Queue the double jump: this jump starts in the Kitchen, so a second flap is unlocked.
        if (move === 1 && state.stage >= 1) flapState = 1;
      }
      // Dash: a clear stretch and a charged cooldown — +80% speed for 0.6 s, 3 s to recharge.
      if (move === 0 && turkey.dashCooldown === 0 && groundClear(state, 700)) {
        move = 2;
        stats.dashes += 1;
      }
    }

    const events = world.step(move);
    if (events & EVENT_DASH) stats.dashEvents += 1;
    if (events & EVENT_FOG) stats.fogBursts += 1;
    if (events & EVENT_HIT) stats.hits += 1;
    stats.frames += 1;
    if (events & (EVENT_CAUGHT | EVENT_ESCAPED)) return events;
  }
  return 0;
}

for (const seed of [1, 7, 42]) {
  const stats = { flaps: 0, dashes: 0, dashEvents: 0, fogBursts: 0, hits: 0, frames: 0 };
  const world = createWorld(createRandom(seed));
  const events = drive(world, stats);
  const s = world.state;
  const won = Boolean(events & EVENT_ESCAPED) && s.metersRun >= 460;
  console.log(
    `seed ${seed}: ${won ? 'WON lewat pintu' : 'CAUGHT'} | ${s.elapsed.toFixed(1)}s`
    + ` | ${s.metersRun.toFixed(0)} m | feathers=${s.turkey.feathers}`
    + ` | doubleJump=${stats.flaps} dash=${stats.dashEvents} hits=${stats.hits}`,
  );
  if (!won) process.exitCode = 1;
}
