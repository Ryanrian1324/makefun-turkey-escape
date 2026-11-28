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
  jumpVelocity: -780,
  gravity: 2200,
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
  stumbleGapLoss: 110,
  recoverRate: 26,
};

/** Two stages: the farmyard, then the kitchen. `untilMeters` is where the next one begins. */
export const STAGES = [
  { name: 'The Farmyard', untilMeters: 600 },
  { name: 'The Kitchen', untilMeters: 1200 },
];
export const GOAL_METERS = 1200;
export const METERS_PER_PIXEL = 1 / 40;

export const OVEN = { width: 88, height: 72 };
/** A carving knife hanging from a hook: its bottom sits just above a sliding turkey's back. */
export const KNIFE = { width: 30, height: 46, bottomClearance: 32 };
export const PUDDLE = { width: 110, height: 18, slowFactor: 0.45 };
export const CORN = { size: 26, points: 25 };

/** How many world objects can exist at once; the pool is allocated once, at boot. */
export const POOL_SIZE = 96;

/** Spawning: the gap between hazards, in world pixels, and how much corn appears. */
export const SPAWN = {
  minGap: 330,
  maxGap: 540,
  kitchenGapScale: 0.82,
  cornChance: 0.62,
  cornArc: 3,
};

export const SCORE_PER_METER = 1;

/** Colours for the farmyard and the kitchen stages, one autumn palette each. */
export const THEMES = [
  {
    name: 'farmyard',
    sky: '#f2b04a',
    skyTop: '#f7cf7e',
    far: '#c97f3e',
    mid: '#a35a2c',
    ground: '#7d8f3f',
    groundDark: '#66742f',
    prop: '#8c4620',
    propRoof: '#5e2f16',
    panel: '#402518',
  },
  {
    name: 'kitchen',
    sky: '#4a2a24',
    skyTop: '#5e352c',
    far: '#33201c',
    mid: '#2a1815',
    ground: '#6e4a3a',
    groundDark: '#573a2e',
    prop: '#3d2822',
    propRoof: '#241713',
    panel: '#2c1712',
  },
];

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
  feather: '#e8a33c',
  featherLost: '#5a4636',
  danger: '#e5534b',
};

export const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';

/** Where the best score is kept between visits (this browser only). */
export const BEST_KEY = 'turkeysday-runaway.best';
