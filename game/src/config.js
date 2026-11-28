// Turkeysday Runaway: the single source of every tuning number. The play area is a logical
// 1280x720 rectangle; the renderer stretches it over the whole window with a cover fit, so
// nothing below cares about the real screen size and no letterbox strip can ever appear.
// The turkey holds a fixed screen column while the world scrolls; distances are world pixels.

export const FIELD = { width: 1280, height: 720, groundY: 600 };

/** Fixed simulation step: sixty updates every second, whatever the display does. */
export const STEP = 1 / 60;

/** The turkey's fixed column on screen. */
export const TURKEY_SCREEN_X = 340;

export const PLAYER = {
  width: 64,
  standHeight: 52,
  slideHeight: 26,
  speed: 330,
  jumpVelocity: -820,
  doubleJumpVelocity: -760, // second wing flap; only once the Kitchen stage has begun
  gravity: 2050,
  maxSlideSeconds: 1.2,
  feathers: 3,
  stumbleSeconds: 0.55,
  stumbleSpeed: 90,
  invulnerable: 1.2,
};

/** Sprint (dash): a short burst of speed with a long cooldown, mapped to KeyD or Shift twice.
 * The burst runs at speed * 1.8 (+80%), lasts 0.6 s, then charges for 3 s. */
export const DASH = {
  boost: 1.8, // +80% over PLAYER.speed
  seconds: 0.6,
  cooldown: 3,
};

/** The farmer: where he starts, how fast he gains, and when the run ends. */
export const FARMER = {
  gapStart: 360,
  gapCaught: 60,
  chaseRate: 2.4,
  chaseRatePerStage: 2,
  stumbleGapLoss: 130,
  recoverRate: 26,
};

// Two stages: the farmyard teaches jump then slide; the kitchen mixes everything and unlocks
// the second wing flap. One escape is a 45-60 second run: 460 m at 8.25 m/s is about 56 s.
export const STAGES = [
  { name: 'The Farmyard', untilMeters: 230 },
  { name: 'The Kitchen', untilMeters: 460 },
];
export const GOAL_METERS = 460;
export const METERS_PER_PIXEL = 1 / 40;

export const OVEN = { width: 88, height: 72, hitInsetX: 16, hitTrimTop: 12 };
/** A carving knife on a hook: the tip sits headGap px below a runner's head, so a runner is
 * struck and a slider (26 px shorter) clears it by 14 px. */
export const KNIFE = { width: 30, height: 46, headGap: 40 };
export const PUDDLE = { width: 110, height: 18, slowFactor: 0.45 };
export const CORN = { size: 26, points: 25 };

// v3 hazards, all authored this revision.
/** A toppled dining table you can hop onto; the plank wobbles while you stand on it. */
export const TABLE = { width: 150, height: 60, wobbleSeconds: 0.9 };
/** A rolling pin rolling along the floor toward the turkey; jump timing shifts with its speed. */
export const ROLLER = { width: 56, height: 30, speed: 120 };
/** A hanging pot swinging on its hook: slide under during the moving low window. */
export const POT = { width: 44, height: 52, swingSeconds: 2.4, lowSeconds: 0.8 };
/** A flour basket: bursting it blinds the run for fogSeconds but costs no feather. */
export const FLOUR = { width: 42, height: 38, fogSeconds: 2.0, fogAlpha: 0.92 };
/** Cabinet stairs: four steps up to a raised plank run, then down again. */
export const STAIRS = { stepWidth: 34, stepHeight: 18, steps: 4 };

/** How many world objects the pool holds; allocated once at boot, never after. */
export const POOL_SIZE = 128;

// Spawning: gaps between hazards in world pixels. The first two hazards are taught in order
// (oven to jump, knife to slide) before anything rolls. The kitchen packs tighter, and from
// v3 the roll can also deal tables, rollers, pots and flour baskets.
export const SPAWN = {
  minGap: 380,
  maxGap: 560,
  kitchenGapScale: 0.8,
  cornChance: 0.62,
  cornArc: 3,
  taughtHazardCount: 2,
  newHazardChance: 0.3,
};

export const SCORE_PER_METER = 1;

/** One storybook palette per stage: golden late afternoon outside, dark teal kitchen lit by
 * pulsing oven glow inside. */
export const THEMES = [
  {
    name: 'farmyard',
    sky: '#e8a44c',
    skyTop: '#ffd98a',
    skyLow: '#63a8a0', // the teal the golden evening settles into at the horizon
    far: '#c9772f',
    mid: '#b5652f',
    ground: '#8a9a46',
    groundDark: '#74823a',
    soil: '#6b4a2c', // the turned earth strip under the grass
    soilDark: '#583c22',
    prop: '#9c5a28',
    propRoof: '#6e3c1c',
    panel: '#402518',
  },
  {
    name: 'kitchen',
    sky: '#16302c',
    skyTop: '#0d211f',
    skyLow: '#0d211f',
    far: '#12322f',
    mid: '#0c2623',
    ground: '#2a4642', // glazed tile
    groundDark: '#1d3a36',
    tile: '#315049',
    tileShine: 'rgba(210,240,235,0.13)',
    soil: '#1d3a36',
    soilDark: '#163029',
    prop: '#14302b',
    propRoof: '#091b18',
    panel: '#0c211e',
  },
];

export const PALETTE = {
  backdrop: '#1b120d',
  text: '#fff3df',
  muted: '#d9b48f',
  turkey: '#8a5230',
  tail: ['#a0522d', '#d2691e', '#e8a33c'],
  tailDark: ['#6e3c1c', '#8a5230', '#a0522d'],
  head: '#c9d2e3',
  wattle: '#e5534b',
  beak: '#e8a33c',
  leg: '#e8a33c',
  farmerCoat: '#4a6b3a',
  farmerOveralls: '#3d5d8f',
  farmerSkin: '#e3b18b',
  farmerHat: '#c9a44a',
  farmerBand: '#8a5a2a',
  farmerPants: '#5a4a3a',
  pitchfork: '#9aa2ad',
  oven: '#3d3d45',
  ovenDoor: '#20202a',
  ovenGlow: '#ff9d4a',
  knife: '#c9ced6',
  knifeHandle: '#7a4a26',
  gravy: '#6b3d1f',
  corn: '#f2c94c',
  feather: '#e8a33c',
  featherLost: '#5a4636',
  panel: '#402518',
  door: '#7a4a26',
  doorGlow: '#ffd98a',
  danger: '#e5534b',
  wood: '#9a6a3c',
  woodDark: '#6e4a28',
  flour: '#f2ede2',
  steam: 'rgba(255,255,255,0.25)',
};

export const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';

/** The exit door stands this many world pixels past the goal line (mirrors world.js export). */
export const DOOR_OFFSET = 220;

/** Where the best score is kept between visits (this browser only). */
export const BEST_KEY = 'turkeysday-runaway.best';
