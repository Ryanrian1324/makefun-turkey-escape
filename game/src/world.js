// The rules of the run, with no drawing and no browser in it. step() advances one fixed step
// and returns what happened as bit flags. Obstacles live in WORLD coordinates (x = metres of
// ground travelled); the turkey is drawn at a fixed screen column. Every collision converts
// the turkey's box into world coordinates first, so both sides of the test share one space.
// v3 adds: the wobbling table, the rolling pin, the swinging pot, the flour basket's fog,
// cabinet stairs, a double jump unlocked at the Kitchen stage, and the dash with a cooldown.
import {
  CORN, DASH, FARMER, FIELD, FLOUR, GOAL_METERS, KNIFE, METERS_PER_PIXEL,
  OVEN, PLAYER, POT, PUDDLE, POOL_SIZE, ROLLER, SCORE_PER_METER, SPAWN,
  STAGES, STAIRS, STEP, TABLE, TURKEY_SCREEN_X,
} from './config.js';

export const KIND_OVEN = 0;
export const KIND_KNIFE = 1;
export const KIND_PUDDLE = 2;
export const KIND_CORN = 3;
export const KIND_TABLE = 4;
export const KIND_ROLLER = 5;
export const KIND_POT = 6;
export const KIND_FLOUR = 7;
export const KIND_STAIRS = 8;

export const EVENT_HIT = 1;
export const EVENT_CORN = 2;
export const EVENT_CAUGHT = 4;
export const EVENT_ESCAPED = 8;
export const EVENT_STAGE = 16;
export const EVENT_DOOR = 32;
export const EVENT_FOG = 64;
export const EVENT_DASH = 128;

/** The exit door stands 220 world pixels past the goal line, at the end of the run. */
export const DOOR_OFFSET = 220;

/** Vertical span overlap between two boxes, both already in the same coordinate space. */
function overlaps(ax, aw, ay, ah, bx, bw, by, bh) {
  return ax < bx + bw && ax + aw > bx && ay + ah > by && ay < by + bh;
}

/** A hazard's true hitbox, after its forgiving insets are applied. */
function hitbox(item) {
  if (item.kind === KIND_OVEN) {
    return { x: item.x + OVEN.hitInsetX, y: item.y + OVEN.hitTrimTop,
      w: item.width - OVEN.hitInsetX * 2, h: item.height - OVEN.hitTrimTop };
  }
  return { x: item.x, y: item.y, w: item.width, h: item.height };
}

export function createWorld(random) {
  const turkey = {
    x: TURKEY_SCREEN_X, y: 0, width: PLAYER.width, height: PLAYER.standHeight,
    velocity: 0, onGround: true, sliding: false, slideTimer: 0,
    feathers: PLAYER.feathers, stumble: 0, invulnerable: 0,
    jumpsUsed: 0,       // 0 = grounded; 1 = one flap spent, the second may still fire
    dashTimer: 0,       // seconds of dash left
    dashCooldown: 0,    // seconds until dash is ready again
  };
  const farmer = { gap: FARMER.gapStart, pitchforkRaised: 0 };
  const items = [];
  for (let index = 0; index < POOL_SIZE; index += 1) {
    items.push({ active: false, kind: KIND_OVEN, x: 0, y: 0, width: 0, height: 0,
      phase: 0, wobbling: 0 });
  }
  const state = {
    turkey, farmer, items, distance: 0, score: 0, stage: 0, metersRun: 0,
    cornTimer: 0, spawnGap: SPAWN.minGap, nextSpawnX: SPAWN.minGap, taught: 0,
    cornChain: 0, elapsed: 0, doorX: 0, doorReached: false, won: false,
    fog: 0,             // seconds of flour fog remaining
    fogX: 0,            // where the fog burst happened (world x)
  };

  function groundTop() {
    return FIELD.groundY - 14;
  }

  function reset() {
    turkey.y = groundTop() - turkey.height;
    turkey.velocity = 0;
    turkey.onGround = true;
    turkey.sliding = false;
    turkey.slideTimer = 0;
    turkey.feathers = PLAYER.feathers;
    turkey.stumble = 0;
    turkey.invulnerable = 0;
    turkey.jumpsUsed = 0;
    turkey.dashTimer = 0;
    turkey.dashCooldown = 0;
    farmer.gap = FARMER.gapStart;
    farmer.pitchforkRaised = 0;
    for (const item of items) { item.active = false; item.wobbling = 0; item.phase = 0; }
    state.distance = 0;
    state.score = 0;
    state.stage = 0;
    state.metersRun = 0;
    state.spawnGap = SPAWN.minGap;
    state.nextSpawnX = SPAWN.minGap;
    state.taught = 0;
    state.cornChain = 0;
    state.elapsed = 0;
    state.doorX = GOAL_METERS / METERS_PER_PIXEL + DOOR_OFFSET;
    state.doorReached = false;
    state.won = false;
    state.fog = 0;
    state.fogX = 0;
  }

  function freeItem() {
    for (let index = 0; index < items.length; index += 1) if (!items[index].active) return items[index];
    return null;
  }

  /** The turkey's box in world coordinates — the space every obstacle is placed in. */
  function turkeyWorldBox() {
    return {
      x: turkey.x + (state.distance - TURKEY_SCREEN_X),
      y: turkey.y,
      width: turkey.width,
      height: turkey.height,
    };
  }

  function cameraX() {
    return state.distance - TURKEY_SCREEN_X;
  }

  function spawnAt(kind, worldX) {
    const item = freeItem();
    if (item === null) return;
    item.active = true;
    item.kind = kind;
    item.x = worldX;
    item.phase = 0;
    item.wobbling = 0;
    if (kind === KIND_OVEN) {
      item.width = OVEN.width;
      item.height = OVEN.height;
      item.y = groundTop() - OVEN.height;
    } else if (kind === KIND_KNIFE) {
      item.width = KNIFE.width;
      item.height = KNIFE.height;
      item.y = groundTop() - PLAYER.standHeight - KNIFE.headGap;
    } else if (kind === KIND_PUDDLE) {
      item.width = PUDDLE.width;
      item.height = PUDDLE.height;
      item.y = groundTop() - PUDDLE.height;
    } else if (kind === KIND_TABLE) {
      item.width = TABLE.width;
      item.height = TABLE.height;
      item.y = groundTop() - TABLE.height;
    } else if (kind === KIND_ROLLER) {
      item.width = ROLLER.width;
      item.height = ROLLER.height;
      item.y = groundTop() - ROLLER.height;
    } else if (kind === KIND_POT) {
      item.width = POT.width;
      item.height = POT.height;
      item.y = groundTop() - 150; // hangs high; the swing decides how low it dips
    } else if (kind === KIND_FLOUR) {
      item.width = FLOUR.width;
      item.height = FLOUR.height;
      item.y = groundTop() - FLOUR.height;
    } else if (kind === KIND_STAIRS) {
      item.width = STAIRS.stepWidth * (STAIRS.steps * 2);
      item.height = STAIRS.stepHeight * STAIRS.steps;
      item.y = groundTop() - item.height;
    } else {
      item.width = CORN.size;
      item.height = CORN.size;
      item.y = groundTop() - CORN.size - 96;
    }
  }

  /** The top surface of a climbable item (table or stairs) at the turkey's world x, or null. */
  function platformUnder(box) {
    for (const item of items) {
      if (!item.active) continue;
      if (item.kind !== KIND_TABLE && item.kind !== KIND_STAIRS) continue;
      const top = item.y;
      const bottom = item.y + item.height;
      if (box.x + box.width <= item.x || box.x >= item.x + item.width) continue;
      // Landing on the platform: falling from above its top surface.
      if (turkey.velocity >= 0 && box.y + box.height >= top - 16 && box.y + box.height <= bottom + 4) return top;
    }
    return null;
  }

  /** The pot's dip below its hang point, and whether its low window is open right now. */
  function potDip(item) {
    const cycle = (state.elapsed + item.phase) % POT.swingSeconds;
    const half = POT.swingSeconds / 2;
    const low = Math.max(0, 1 - Math.abs(cycle - half) / (POT.lowSeconds / 2));
    return low * (PLAYER.standHeight - PLAYER.slideHeight + 20);
  }

  /**
   * One fixed step. `move` is -1 (duck), 0 (run), 1 (jump / double jump) or 2 (dash).
   */
  function step(move) {
    let events = 0;
    state.elapsed += STEP;
    if (turkey.stumble > 0) {
      turkey.stumble = Math.max(0, turkey.stumble - STEP);
      if (turkey.stumble === 0 && farmer.gap > FARMER.gapCaught + 40) farmer.gap = Math.max(farmer.gap, FARMER.gapCaught + 60);
    }
    if (turkey.invulnerable > 0) turkey.invulnerable = Math.max(0, turkey.invulnerable - STEP);
    if (state.fog > 0) state.fog = Math.max(0, state.fog - STEP);
    if (turkey.dashCooldown > 0) turkey.dashCooldown = Math.max(0, turkey.dashCooldown - STEP);

    // The dash: a burst of speed (+80% for 0.6 s), then a 3 s cooldown before the next one.
    if (move === 2 && turkey.dashCooldown === 0 && turkey.stumble === 0) {
      turkey.dashTimer = DASH.seconds;
      turkey.dashCooldown = DASH.seconds + DASH.cooldown;
      events |= EVENT_DASH;
    }
    if (turkey.dashTimer > 0) turkey.dashTimer = Math.max(0, turkey.dashTimer - STEP);

    const speedFactor = turkey.stumble > 0 ? PLAYER.stumbleSpeed
      : (turkey.dashTimer > 0 ? PLAYER.speed * DASH.boost : PLAYER.speed);
    const scroll = speedFactor * STEP;
    state.distance += scroll;
    state.metersRun = state.distance * METERS_PER_PIXEL;
    state.score = Math.max(state.score, Math.floor(state.metersRun * SCORE_PER_METER));

    // Stage changes; the Kitchen unlocks the second wing flap.
    let stageIndex = STAGES.findIndex((s) => state.metersRun < s.untilMeters);
    if (stageIndex === -1) stageIndex = STAGES.length - 1;
    if (stageIndex !== state.stage) {
      state.stage = stageIndex;
      events |= EVENT_STAGE;
    }

    // Jumping: the first flap from the ground; a second flap mid-air, but only from the
    // Kitchen stage on, and only one of them.
    if (move === 1 && turkey.stumble === 0) {
      if (turkey.onGround) {
        turkey.velocity = PLAYER.jumpVelocity;
        turkey.onGround = false;
        turkey.sliding = false;
        turkey.jumpsUsed = 1;
      } else if (turkey.jumpsUsed === 1 && state.stage >= 1) {
        turkey.velocity = PLAYER.doubleJumpVelocity;
        turkey.jumpsUsed = 2;
      }
    }
    if (!turkey.onGround) {
      turkey.velocity += PLAYER.gravity * STEP;
      turkey.y += turkey.velocity * STEP;
      // Climbable tops (table planks, stair steps) catch a landing from above.
      const box = turkeyWorldBox();
      const plat = platformUnder(box);
      const rest = plat !== null ? plat - turkey.height : groundTop() - turkey.height;
      if (turkey.y >= rest) {
        turkey.y = rest;
        turkey.velocity = 0;
        turkey.onGround = true;
        turkey.jumpsUsed = 0;
        // Remember the SURFACE the turkey stands on (its top line, not the body's rest y),
        // so a slide re-anchors the shorter body onto that same surface.
        turkey.restY = plat !== null ? plat : groundTop();
      }
    }
    const wantSlide = move === -1;
    if (wantSlide && turkey.onGround && turkey.sliding === false) {
      turkey.sliding = true;
      turkey.slideTimer = 0;
    }
    if (turkey.sliding) {
      turkey.slideTimer += STEP;
      if (!wantSlide || turkey.slideTimer > PLAYER.maxSlideSeconds || !turkey.onGround) turkey.sliding = false;
    }
    turkey.height = turkey.sliding ? PLAYER.slideHeight : PLAYER.standHeight;
    // Re-anchor a grounded turkey to its remembered surface (the plain ground or a plank
    // top): a slide drops the shorter body onto that same surface.
    if (turkey.onGround) turkey.y = (turkey.restY ?? groundTop()) - turkey.height;

    // The farmer closes in; he loses ground for a moment after each stumble escape.
    const stageRate = FARMER.chaseRate + FARMER.chaseRatePerStage * state.stage;
    const recover = turkey.stumble === 0 && turkey.invulnerable === 0 ? FARMER.recoverRate : 0;
    farmer.gap = Math.min(FARMER.gapStart, Math.max(FARMER.gapCaught, farmer.gap - stageRate * STEP + recover * STEP));
    if (farmer.gap <= FARMER.gapCaught) {
      events |= EVENT_CAUGHT;
      return events;
    }

    // Spawning ahead of the camera. The first two hazards are taught in order; after them the
    // roll deals ovens, knives, puddles and — since v3 — tables, rollers, pots and flour.
    const gapScale = state.stage === 1 ? SPAWN.kitchenGapScale : 1;
    while (state.nextSpawnX < cameraX() + FIELD.width + SPAWN.maxGap) {
      if (state.taught < SPAWN.taughtHazardCount) {
        spawnAt(state.taught === 0 ? KIND_OVEN : KIND_KNIFE, state.nextSpawnX);
        state.taught += 1;
        state.nextSpawnX += SPAWN.minGap + 120;
      } else {
        const roll = random();
        if (roll < SPAWN.cornChance) {
          for (let arc = 0; arc < SPAWN.cornArc; arc += 1) {
            spawnAt(KIND_CORN, state.nextSpawnX + arc * CORN.size * 1.6);
          }
        } else if (roll < SPAWN.cornChance + SPAWN.newHazardChance) {
          const kinds = [KIND_TABLE, KIND_ROLLER, KIND_POT, KIND_FLOUR];
          spawnAt(kinds[Math.floor(random() * kinds.length)], state.nextSpawnX);
        } else {
          const kinds = [KIND_OVEN, KIND_KNIFE, KIND_PUDDLE];
          spawnAt(kinds[Math.floor(random() * kinds.length)], state.nextSpawnX);
        }
        state.nextSpawnX += SPAWN.minGap + random() * (SPAWN.maxGap - SPAWN.minGap) * gapScale;
      }
    }

    // Collisions and cleanup, all in world coordinates.
    const box = turkeyWorldBox();
    for (let index = 0; index < items.length; index += 1) {
      const item = items[index];
      if (!item.active) continue;
      if (item.x + item.width < cameraX() - 200) {
        item.active = false;
        continue;
      }
      // The rolling pin rolls toward the runner.
      if (item.kind === KIND_ROLLER) item.x -= ROLLER.speed * STEP;
      // The hanging pot swings; its collision box moves with the dip.
      if (item.kind === KIND_POT) item.y = groundTop() - 150 + potDip(item);
      // A wobbling table shakes while stood on, then settles.
      if (item.wobbling > 0) item.wobbling = Math.max(0, item.wobbling - STEP);

      if (turkey.invulnerable > 0 || turkey.stumble > 0) continue;
      if (item.kind === KIND_CORN) {
        if (overlaps(box.x, box.width, box.y, box.height, item.x, item.width, item.y, item.height)) {
          item.active = false;
          state.score += CORN.points;
          state.cornChain += 1;
          farmer.gap = Math.min(FARMER.gapStart, farmer.gap + 60);
          events |= EVENT_CORN;
        }
        continue;
      }
      // The flour basket: bursting it blinds but does not wound.
      if (item.kind === KIND_FLOUR) {
        if (overlaps(box.x, box.width, box.y, box.height, item.x, item.width, item.y, item.height)
          && state.fog === 0) {
          item.active = false;
          state.fog = FLOUR.fogSeconds;
          state.fogX = box.x;
          events |= EVENT_FOG;
        }
        continue;
      }
      // A table you landed on does not hurt you from the top; only its front edge can clip.
      if (item.kind === KIND_TABLE && turkey.onGround && box.y + box.height <= item.y + 4) continue;
      const hb = hitbox(item);
      if (overlaps(box.x, box.width, box.y, box.height, hb.x, hb.w, hb.y, hb.h)) {
        if (item.kind === KIND_PUDDLE) {
          turkey.stumble = PLAYER.stumbleSeconds;
          farmer.gap = Math.max(FARMER.gapCaught, farmer.gap - FARMER.stumbleGapLoss);
          turkey.invulnerable = PLAYER.invulnerable;
          events |= EVENT_HIT;
        } else {
          turkey.feathers -= 1;
          turkey.invulnerable = PLAYER.invulnerable;
          farmer.gap = Math.max(FARMER.gapCaught, farmer.gap - FARMER.stumbleGapLoss);
          // Standing on a table plank starts its wobble.
          if (item.kind === KIND_TABLE) item.wobbling = TABLE.wobbleSeconds;
          events |= EVENT_HIT;
          if (turkey.feathers === 0) {
            events |= EVENT_CAUGHT;
            return events;
          }
        }
      }
    }

    // The goal line starts the escape; the exit door finishes it.
    if (!state.doorReached && state.metersRun >= GOAL_METERS) {
      state.doorReached = true;
      events |= EVENT_ESCAPED;
    }
    if (state.doorReached && !state.won) {
      if (state.distance >= state.doorX) {
        state.won = true;
        events |= EVENT_DOOR;
        farmer.gap = FARMER.gapStart;
      }
    }
    return events;
  }

  reset();
  return { state, reset, step };
}
