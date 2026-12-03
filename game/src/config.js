// Ember Circuit — every tuning number and colour in one place.
// The world is a fixed 2560x1600 circuit; the camera follows the player car and the
// renderer scales the 1280x720 logical view to the window, so no rule below depends
// on the screen size.

export const VIEW = { width: 1280, height: 720 };

/** The simulation's fixed step, in seconds: 60 updates a second whatever the display rate. */
export const STEP = 1 / 60;

/** A race is this many laps of the circuit. */
export const LAPS = 3;

/** Half the drivable asphalt width, in world pixels. */
export const HALF_WIDTH = 52;

export const CAR = {
  length: 44,
  width: 22,
  /** Top speed on asphalt, px/s. */
  topSpeed: 620,
  /** Top speed when the car is off the asphalt. */
  offroadTop: 260,
  /** Forward acceleration, px/s^2. */
  accel: 520,
  /** Braking (and reversing) strength, px/s^2. */
  brake: 760,
  /** How fast the car turns at full lock, rad/s, scaled by speed below. */
  steerRate: 2.9,
  /** Drag that always pulls speed toward zero. */
  drag: 0.55,
  /** How much sideways slide the tyres keep (1 = full slide, 0 = glued to the heading). */
  slide: 0.14,
  /** Nitro: seconds of boost in a full tank, and the extra top speed it gives. */
  nitroMax: 2.6,
  nitroBoost: 260,
  nitroRefill: 0.22,
};

export const RIVAL = {
  count: 3,
  /** Base cruise speed of each rival, px/s; rubber-banding adjusts it at runtime. */
  cruise: [468, 492, 516],
  /** How far ahead of the player a rival may sit before it eases off, in metres of track. */
  leashAhead: 420,
  leashBehind: 520,
};

export const BOOST_PAD = {
  /** Extra speed a pad gives, px/s, and how long it lasts. */
  kick: 300,
  seconds: 1.1,
};

/** Seconds between countdown beeps, and the length of the 3-2-1-GO start. */
export const COUNTDOWN = { step: 0.8 };

/** Where the best race time is kept between visits (this browser only). */
export const BEST_KEY = 'ember-circuit.best-ms';

export const PALETTE = {
  grass: '#3d7a34',
  grassDark: '#356e2d',
  grassLight: '#478a3c',
  sand: '#c9a86a',
  asphalt: '#33373d',
  asphaltEdge: '#e8e8e8',
  curbRed: '#d8402e',
  curbWhite: '#f2f2f2',
  line: '#f5d90a',
  startWhite: '#ffffff',
  startBlack: '#141414',
  boost: '#27e0ff',
  tree: '#1e5c22',
  treeLight: '#2a7a2e',
  stand: '#8a5a2b',
  standRoof: '#b8452e',
  water: '#2f6fb2',
  player: '#ff5a1f',
  playerDark: '#c23c0e',
  rivals: ['#2f7bff', '#f2c200', '#b04dff'],
  rivalsDark: ['#1d56c4', '#b89300', '#7d2fd0'],
  hudPanel: 'rgba(12, 16, 22, 0.72)',
  hudText: '#f4f6f8',
  hudDim: '#9aa7b4',
  hudGold: '#ffd23f',
  title: '#ffb347',
};

export const FONT = 'system-ui, -apple-system, "Segoe UI", Roboto, sans-serif';
export const FONT_DISPLAY = '"Arial Black", "Segoe UI", system-ui, sans-serif';
