// Copperline GP — every tuning number and colour in one place.
// The world is a fixed 3600x2400 desert canyon; the camera follows the player car
// and the renderer scales the 1280x720 logical view to the window, so no rule below
// depends on the screen size.

export const VIEW = { width: 1280, height: 720 };
export const WORLD = { width: 3600, height: 2400 };

/** The simulation's fixed step, in seconds: 60 updates a second whatever the display's rate. */
export const STEP = 1 / 60;

/** A 3-lap race, 8 cars on the grid. */
export const RACE = { laps: 3, cars: 8, countdown: 3 };

export const CAR = {
  length: 46,
  width: 24,
  /** Top speed on tarmac, px/s (~ 250 km/h on the HUD scale). */
  topSpeed: 640,
  /** Top speed with nitro held. */
  nitroTopSpeed: 780,
  accel: 520,
  brake: 900,
  reverseTop: 180,
  /** Steering rate at full lock, rad/s at moderate speed; falls off at very high speed. */
  steerRate: 2.2,
  /** How fast sideways velocity is scrubbed (grip). Lower = more drift. */
  grip: 7.5,
  /** Extra drag multiplier while off the tarmac. */
  offTrackDrag: 2.0,
  /** Top speed while off the tarmac. */
  offTrackTop: 360,
  nitroSeconds: 3,
};

export const TRACK = {
  /** Half-width of the asphalt, px. */
  halfWidth: 62,
  /** Samples along the centreline spline. */
  samples: 720,
  /** Kerb segments are drawn where the centreline turns hardest. */
  kerbEvery: 3,
};

/** The centreline control points of the Copperline Canyon circuit, in world px.
 *  Start/finish sits on the long bottom straight; the lap runs clockwise. */
export const CONTROL_POINTS = [
  [620, 1900], [1150, 1925], [1750, 1915], [2350, 1860], [2820, 1680],
  [3080, 1380], [3120, 1020], [2960, 700], [2620, 520], [2180, 470],
  [1780, 560], [1420, 430], [1020, 470], [700, 680], [480, 1000],
  [420, 1380], [470, 1680], [560, 1850],
];

export const DRIVERS = [
  { name: 'OKTA', colour: '#ffcf3f', stripe: '#1c1c22', player: true },
  { name: 'VEX', colour: '#e5484d', stripe: '#ffffff' },
  { name: 'NOVA', colour: '#4fc3f7', stripe: '#0b2239' },
  { name: 'ORLA', colour: '#7ee081', stripe: '#12351a' },
  { name: 'KIP', colour: '#ff8a3d', stripe: '#3a1c00' },
  { name: 'SABLE', colour: '#b388ff', stripe: '#241640' },
  { name: 'JUNO', colour: '#f472b6', stripe: '#3d0a24' },
  { name: 'DUNE', colour: '#e8e8e8', stripe: '#333333' },
];

export const PALETTE = {
  sand: '#d9a066',
  sandDark: '#c98d54',
  dune: '#e0aa6e',
  asphalt: '#3b4048',
  asphaltEdge: '#2e323a',
  line: '#f5f2e8',
  kerbRed: '#d63c2f',
  kerbWhite: '#f5f2e8',
  grass: '#8a9a5b',
  rock: '#8d6b52',
  cactus: '#4e7d4a',
  water: '#3f7f8c',
  panel: 'rgba(16, 18, 26, 0.88)',
  panelEdge: '#ffcf3f',
  text: '#f5f2e8',
  muted: '#b9b2a4',
  gold: '#ffcf3f',
  red: '#e5484d',
  green: '#7ee081',
};

export const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';

/** Where the best total race time is kept between visits (this browser only). */
export const BEST_KEY = 'copperline-gp.best-ms';
