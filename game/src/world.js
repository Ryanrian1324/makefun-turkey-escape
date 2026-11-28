// The game's rules and state, with no drawing and no browser in it. The turkey runs right at a
// fixed screen position while the camera scrolls; the farmer chases from behind and closes the gap.
// step() advances one fixed step and returns what happened as bit flags, so the caller can react
// without the world knowing about screens or sound. Nothing here allocates after createWorld.
import {
  CORN, FARMER, FIELD, GOAL_METERS, KNIFE, METERS_PER_PIXEL, OVEN, PLAYER,
  PUDDLE, POOL_SIZE, SCORE_PER_METER, SPAWN, STAGES, STEP, TURKEY_SCREEN_X,
} from './config.js';

export const KIND_OVEN = 0;
export const KIND_KNIFE = 1;
export const KIND_PUDDLE = 2;
export const KIND_CORN = 3;

export const EVENT_HIT = 1;
export const EVENT_CORN = 2;
export const EVENT_CAUGHT = 4;
export const EVENT_ESCAPED = 8;
export const EVENT_STAGE = 16;

/** Vertical span an object occupies, for jump and slide collisions. */
function spans(item, turkey) {
  return turkey.x < item.x + item.width && turkey.x + turkey.width > item.x
    && turkey.y + turkey.height > item.y && turkey.y < item.y + item.height;
}

export function createWorld(random) {
  const turkey = {
    x: TURKEY_SCREEN_X, y: 0, width: PLAYER.width, height: PLAYER.standHeight,
    velocity: 0, onGround: true, sliding: false, slideTimer: 0,
    feathers: PLAYER.feathers, stumble: 0, invulnerable: 0,
  };
  const farmer = { gap: FARMER.gapStart, pitchforkRaised: 0 };
  const items = [];
  for (let index = 0; index < POOL_SIZE; index += 1) {
    items.push({ active: false, kind: KIND_OVEN, x: 0, y: 0, width: 0, height: 0 });
  }
  const state = {
    turkey, farmer, items, distance: 0, score: 0, stage: 0, metersRun: 0,
    cornTimer: 0, spawnGap: SPAWN.maxGap, nextSpawnX: SPAWN.maxGap,
    cornChain: 0, elapsed: 0,
  };

  function reset() {
    turkey.y = groundTop() - turkey.height;
    turkey.velocity = 0;
    turkey.onGround = true;
    turkey.sliding = false;
    turkey.slideTimer = 0;
    turkey.feathers = PLAYER.feathers;
    turkey.stumble = 0;
    turkey.invulnerable = 0;
    farmer.gap = FARMER.gapStart;
    farmer.pitchforkRaised = 0;
    for (const item of items) item.active = false;
    state.distance = 0;
    state.score = 0;
    state.stage = 0;
    state.metersRun = 0;
    state.spawnGap = SPAWN.maxGap;
    state.nextSpawnX = SPAWN.maxGap;
    state.cornChain = 0;
    state.elapsed = 0;
  }

  function groundTop() {
    return FIELD.groundY - 14;
  }

  function freeItem() {
    for (let index = 0; index < items.length; index += 1) if (!items[index].active) return items[index];
    return null;
  }

  /** World x the camera has reached, minus the turkey's fixed screen position. */
  function cameraX() {
    return state.distance - TURKEY_SCREEN_X;
  }

  function spawnAt(kind, worldX) {
    const item = freeItem();
    if (item === null) return;
    item.active = true;
    item.kind = kind;
    item.x = worldX;
    if (kind === KIND_OVEN) {
      item.width = OVEN.width;
      item.height = OVEN.height;
      item.y = groundTop() - OVEN.height;
    } else if (kind === KIND_KNIFE) {
      item.width = KNIFE.width;
      item.height = KNIFE.height;
      item.y = groundTop() - KNIFE.bottomClearance - KNIFE.height - PLAYER.slideHeight;
    } else if (kind === KIND_PUDDLE) {
      item.width = PUDDLE.width;
      item.height = PUDDLE.height;
      item.y = groundTop() - PUDDLE.height;
    } else {
      item.width = CORN.size;
      item.height = CORN.size;
      item.y = groundTop() - CORN.size - 96;
    }
  }

  /**
   * One fixed step. `move` is -1 (duck), 0 (run) or 1 (jump); the turkey is on a fixed x, so
   * vertical movement is the whole of the player's control. Nothing moves while the farmer's
   * pitchfork is down unless the turkey is free of him.
   */
  function step(move) {
    let events = 0;
    state.elapsed += STEP;
    if (turkey.stumble > 0) {
      turkey.stumble = Math.max(0, turkey.stumble - STEP);
      if (turkey.stumble === 0 && farmer.gap > FARMER.gapCaught + 40) farmer.gap = Math.max(farmer.gap, FARMER.gapCaught + 60);
    }
    if (turkey.invulnerable > 0) turkey.invulnerable = Math.max(0, turkey.invulnerable - STEP);

    // The run: distance grows, slower while stumbling in gravy.
    const speedFactor = turkey.stumble > 0 ? PLAYER.stumbleSpeed : PLAYER.speed;
    const scroll = speedFactor * STEP;
    state.distance += scroll;
    state.metersRun = state.distance * METERS_PER_PIXEL;
    state.score = Math.max(state.score, Math.floor(state.metersRun * SCORE_PER_METER));

    // Stage changes.
    let stageIndex = STAGES.findIndex((s) => state.metersRun < s.untilMeters);
    if (stageIndex === -1) stageIndex = STAGES.length - 1;
    const nextStage = stageIndex;
    if (nextStage !== state.stage) {
      state.stage = nextStage;
      events |= EVENT_STAGE;
    }

    // Jump and slide.
    if (move === 1 && turkey.onGround && turkey.stumble === 0) {
      turkey.velocity = PLAYER.jumpVelocity;
      turkey.onGround = false;
      turkey.sliding = false;
    }
    if (!turkey.onGround) {
      turkey.velocity += PLAYER.gravity * STEP;
      turkey.y += turkey.velocity * STEP;
      const rest = groundTop() - turkey.height;
      if (turkey.y >= rest) {
        turkey.y = rest;
        turkey.velocity = 0;
        turkey.onGround = true;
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
    turkey.y = turkey.onGround ? groundTop() - turkey.height : turkey.y;

    // The farmer closes in; he loses ground for a moment after each stumble escape.
    const stageRate = FARMER.chaseRate + FARMER.chaseRatePerStage * state.stage;
    const recover = turkey.stumble === 0 && turkey.invulnerable === 0 ? FARMER.recoverRate : 0;
    farmer.gap = Math.min(FARMER.gapStart, Math.max(FARMER.gapCaught, farmer.gap - stageRate * STEP + recover * STEP));
    if (farmer.gap <= FARMER.gapCaught) {
      events |= EVENT_CAUGHT;
      return events;
    }

    // Spawning ahead of the camera.
    const gapScale = state.stage === 1 ? SPAWN.kitchenGapScale : 1;
    while (state.nextSpawnX < cameraX() + FIELD.width + SPAWN.maxGap) {
      const roll = random();
      if (roll < SPAWN.cornChance) {
        for (let arc = 0; arc < SPAWN.cornArc; arc += 1) {
          spawnAt(KIND_CORN, state.nextSpawnX + arc * CORN.size * 1.6);
        }
      } else {
        const kinds = [KIND_OVEN, KIND_KNIFE, KIND_PUDDLE];
        spawnAt(kinds[Math.floor(random() * kinds.length)], state.nextSpawnX);
      }
      state.nextSpawnX += SPAWN.minGap + random() * (SPAWN.maxGap - SPAWN.minGap) * gapScale;
    }

    // Collisions and cleanup.
    for (let index = 0; index < items.length; index += 1) {
      const item = items[index];
      if (!item.active) continue;
      if (item.x + item.width < cameraX() - 200) {
        item.active = false;
        continue;
      }
      if (turkey.invulnerable > 0 || turkey.stumble > 0) continue;
      if (item.kind === KIND_CORN) {
        if (spans(item, turkey)) {
          item.active = false;
          state.score += CORN.points;
          state.cornChain += 1;
          farmer.gap = Math.min(FARMER.gapStart, farmer.gap + 60);
          events |= EVENT_CORN;
        }
      } else if (spans(item, turkey)) {
        if (item.kind === KIND_PUDDLE) {
          turkey.stumble = PLAYER.stumbleSeconds;
          farmer.gap = Math.max(FARMER.gapCaught, farmer.gap - FARMER.stumbleGapLoss);
          turkey.invulnerable = PLAYER.invulnerable;
          events |= EVENT_HIT;
        } else {
          turkey.feathers -= 1;
          turkey.invulnerable = PLAYER.invulnerable;
          farmer.gap = Math.max(FARMER.gapCaught, farmer.gap - FARMER.stumbleGapLoss);
          events |= EVENT_HIT;
          if (turkey.feathers === 0) {
            events |= EVENT_CAUGHT;
            return events;
          }
        }
      }
    }

    if (state.metersRun >= GOAL_METERS) events |= EVENT_ESCAPED;
    return events;
  }

  reset();
  return { state, reset, step };
}
