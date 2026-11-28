// Turkeysday Runaway: every tuning number and colour in one place. The playfield is a fixed
// 1280x720 logical area; the renderer scales it to the window, so no rule below depends on the
// screen size. The turkey runs right at a fixed screen position while the world scrolls past;
// all distances in the rules are world pixels.

export const FIELD = { width: 1280, height: 720, groundY: 600 };

/** The simulation's fixed step, in seconds: 60 updates a second whatever the display's rate. */
export const STEP = 1 / 60;

/** Where the turkey holds on screen, and how far the camera has run. */
export const TURKEY_SCREEN_X = 340;

export const PLAYER = {
  width: 64,
  standHeight: 52,
  slideHeight: 26,
  speed: 330,
  jumpVelocity: -820,
  gravity: 2050,
  maxSlideSeconds: 0.7,
  feathers: 3,
  stumbleSeconds: 0.55,
  stumbleSpeed: 90,
  invulnerable: 1.2,
};

/** The farmer: how far behind he starts, how fast he gains ground, and when he catches the turkey. */
export const FARMER = {
  gapStart: 360,
  gapCaught: 60,
  chaseRate: 2.4,
  chaseRatePerStage: 2,
  stumbleGapLoss: 130,
  recoverRate: 26,
};

// Two stages: the farmyard teaches jump, then slide, then both; the kitchen mixes everything.
// The whole escape is one 45-60 second run: 460 metres at 8.25 metres a second is about 56 s.
export const STAGES = [
  { name: 'The Farmyard', untilMeters: 230 },
  { name: 'The Kitchen', untilMeters: 460 },
];
export const GOAL_METERS = 460;
export const METERS_PER_PIXEL = 1 / 40;

export const OVEN = { width: 88, height: 72, hitInsetX: 16, hitTrimTop: 12 };
/** A carving knife hanging from a hook: its tip sits 6 px below a running turkey's head, so a
 * runner is hit and a slider (26 px tall) clears it by 14 px. */
export const KNIFE = { width: 30, height: 46, headGap: 40 };
export const PUDDLE = { width: 110, height: 18, slowFactor: 0.45 };
export const CORN = { size: 26, points: 25 };

/** Stage-1 movement mechanics: a second wing-flap mid-air, and a burst dash. */
export const MOVE = {
  // Double jump: the second flap is Kitchen-only, resets the fall to jumpVelocity * flapScale.
  flapScale: 0.82,
  flapTimer: 0.9, // seconds of air time a flap stays available; landing refills it
  // Dash: +80% speed for 0.6 s, 3 s cooldown, drawn as a cooldown meter in the HUD.
  dashBoost: 0.8,
  dashSeconds: 0.6,
  dashCooldown: 3,
};

/** How many world objects can exist at once; the pool is allocated once, at boot. */
export const POOL_SIZE = 96;

// Spawning: the gap between hazards, in world pixels, and how much corn appears. The first two
// hazards are taught, not rolled: an oven to jump, then a knife to slide under, so the run
// teaches jump and slide one at a time before the kitchen mixes them.
export const SPAWN = {
  minGap: 380,
  maxGap: 560,
  kitchenGapScale: 0.8,
  cornChance: 0.62,
  cornArc: 3,
  taughtHazardCount: 2,
};

export const SCORE_PER_METER = 1;

/** Colours for the farmyard and the kitchen stages, one storybook palette each: a golden late
 * afternoon outside, a dark blue-green kitchen lit by orange oven glow. */
export const THEMES = [
  {
    name: 'farmyard',
    sky: '#f0a84e',
    skyTop: '#ffd98a',
    far: '#d98a3f',
    mid: '#b5652f',
    ground: '#8a9a46',
    groundDark: '#74823a',
    prop: '#9c5a28',
    propRoof: '#6e3c1c',
    panel: '#402518',
  },
  {
    name: 'kitchen',
    sky: '#16302c',
    skyTop: '#0d211f',
    far: '#12322f',
    mid: '#0c2623',
    ground: '#1d3d38',
    groundDark: '#163029',
    prop: '#14302b',
    propRoof: '#091b18',
    panel: '#0c211e',
  },
];

/** Stage-1 obstacle geometry and timing. The tipped table rocks and falls; the cabinet stairs
 * climb to a high shelf and back down; the flour basket bursts into a blinding fog. */
export const TABLE = {
  width: 150, height: 26, // plank thickness when drawn tilted
  tiltSeconds: 0.5,       // wobble time from first stand to tipping over
  fallSeconds: 0.7,       // the plank falls flat to the ground after the wobble
  standInset: 6,          // forgiving landing: trimmed off each side of the walkable top
};
export const STAIRS = {
  width: 130, height: 150, // total climb: the top platform sits this far above the ground
  steps: 5,
  platformWidth: 110,      // walkable top length
};
export const FLOUR = {
  width: 60, height: 54,
  fogSeconds: 2,           // how long the burst blinds the turkey
};

export const PALETTE = {
  backdrop: '#1b120d',
  text: '#fff3df',
  muted: '#d9b48f',
  turkey: '#8a5230',
  tail: ['#a0522d', '#d2691e', '#e8a33c'],
  head: '#c9d2e3',
  wattle: '#e5534b',
  beak: '#e8a33c',
  leg: '#e8a33c',
  farmerCoat: '#4a6b3a',
  farmerOveralls: '#3d5d8f',
  farmerSkin: '#e3b18b',
  farmerHat: '#c9a44a',
  pitchfork: '#9aa2ad',
  oven: '#3d3d45',
  ovenDoor: '#20202a',
  ovenGlow: '#ff9d4a',
  knife: '#c9ced6',
  knifeHandle: '#7a4a26',
  gravy: '#6b3d1f',
  corn: '#f2c94c',
  table: '#a8712f',
  tableLeg: '#7a4a26',
  stair: '#8a5a30',
  flour: '#fff3df',
  flourFog: 'rgba(255,243,223,0.94)',
  meter: '#f2c94c',
  meterEmpty: 'rgba(255,243,223,0.25)',
  feather: '#e8a33c',
  featherLost: '#5a4636',
  panel: '#402518',
  door: '#7a4a26',
  doorGlow: '#ffd98a',
  danger: '#e5534b',
};

export const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';

/** The exit door stands this many world pixels past the goal line (mirrors world.js export). */
export const DOOR_OFFSET = 220;

/** Where the best score is kept between visits (this browser only). */
export const BEST_KEY = 'turkeysday-runaway.best';
