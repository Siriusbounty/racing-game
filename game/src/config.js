// CINDERLINE GP — configuration: track, cars, physics, race rules.
// One job: every tunable number lives here so balance changes touch one file.

export const CANVAS_W = 1280;
export const CANVAS_H = 800;

export const WORLD_W = 2400;
export const WORLD_H = 1600;

// Cinder Coast Circuit: closed loop, clockwise. Long main straight, a tight
// hairpin (brake early), S-curves, a long carousel sweeper, a double-apex.
// Points are Catmull-Rom control points; track.js smooths them.
export const TRACK_POINTS = [
  [300, 1250], [900, 1250], [1500, 1250], [1980, 1210], [2180, 1060],
  [2130, 860], [1930, 790], [1760, 640], [1520, 690], [1330, 540],
  [1120, 360], [860, 300], [610, 370], [460, 540], [360, 760],
  [260, 1010], [280, 1200],
];

export const TRACK_WIDTH = 116;
export const TRACK_HALF = TRACK_WIDTH / 2;
export const LAPS = 3;
export const GATE_COUNT = 8;

// Car physics (arcade, px + seconds). Display speed is px/s * 0.38 km/h.
export const PHYSICS = {
  maxSpeed: 540,        // ~205 km/h on the straight
  accel: 330,
  brake: 620,
  reverseMax: 130,
  drag: 0.22,           // 1/s at full speed
  offTrackDrag: 1.15,
  offTrackMax: 0.55,    // off-track top speed factor
  steerRate: 2.55,      // rad/s at full lock, scaled by speed
  grip: 9.0,            // lateral velocity damping 1/s
  driftGrip: 2.2,       // while drifting the tail hangs out
  driftSpeedKeep: 0.985,
  wallBounce: 0.45,
  carRadius: 17,
};

// Six cars: player + five rivals. Silhouette differs by nose/tail + number.
export const CARS = [
  { name: 'YOU',     color: '#ff5a1f', dark: '#b93a0c', number: 7,  skill: 1.0,  player: true },
  { name: 'VEX',     color: '#19c2b8', dark: '#0e7a74', number: 12, skill: 0.965 },
  { name: 'MIRA',    color: '#ffd21f', dark: '#b8930a', number: 23, skill: 0.95 },
  { name: 'ORIN',    color: '#8a5cff', dark: '#5a32b8', number: 41, skill: 0.935 },
  { name: 'JUNO',    color: '#2f7bff', dark: '#1c4fb0', number: 88, skill: 0.92 },
  { name: 'KESS',    color: '#ff4d8d', dark: '#b32a5e', number: 5,  skill: 0.905 },
];

export const AI_LOOKAHEAD = 150;   // px ahead on the racing line
export const AI_BRAKE_CURVE = 0.55; // rad of heading change over lookahead that triggers braking

export const BOOST_PADS = [
  // {progress fraction, lateral offset px} — pads sit on the racing line.
  { at: 0.30, off: 0 },
  { at: 0.72, off: 0 },
];
export const BOOST_MULT = 1.28;
export const BOOST_TIME = 1.1;

export const COUNTDOWN = [3, 2, 1];
export const BEST_KEY = 'cinderline-gp-best-ms';
