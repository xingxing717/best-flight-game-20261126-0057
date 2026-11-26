// Aurora Ridge — Ring Run: every tunable number for the game lives here, so the
// flight feel, the course and the scoring can be changed in one place.
export const GAME_TITLE = 'AURORA RIDGE';
export const GAME_SUBTITLE = 'Ring Run';
export const GAME_TAGLINE = 'Thread eight glowing rings through the dawn valley, then bring her home.';

export const COURSE_SEED = 20261126;
export const RING_COUNT = 8;
export const RING_RADIUS = 14;
export const RING_SPACING = 380;
export const PAR_TIME_SECONDS = 150;

export const FUEL_MAX = 100;
export const FUEL_DRAIN_PER_SECOND = 0.85;

export const PLANE = {
  maxSpeed: 92, // m/s at full throttle, level flight
  taxiSpeed: 38, // m/s top speed rolling on a runway
  minSpeed: 24, // below this the wing stops flying and she sinks
  accel: 16, // m/s^2 toward the throttle's target speed
  maxBankDeg: 55,
  maxPitchDeg: 26,
  rotateSpeed: 30, // m/s at which pulling up lifts off the runway
  landingMaxSpeed: 58, // touching down faster than this is a crash
  landingMaxSink: 7, // m/s of descent allowed at touchdown
};

export const SCORING = {
  ringBase: 100,
  ringTimeBonusPerSecond: 5, // up to 20 s after the previous ring
  ringTimeBonusWindow: 20,
  landBase: 500,
  landQualityMax: 300,
  fuelBonusPerUnit: 2,
};

export const WORLD = {
  terrainHalfX: 2100,
  terrainNearZ: 260,
  terrainFarZ: -3800,
  stripLength: 280,
  stripWidth: 26,
  treeCount: 520,
  cloudCount: 22,
};

export const COLORS = {
  skyTop: '#2e4a7a',
  skyMid: '#7fa8d8',
  skyLow: '#f7c489',
  sunGlow: '#ffd9a0',
  grassLow: '#4f7d3c',
  grassHigh: '#7a9a52',
  rock: '#8a8378',
  snow: '#eef2f5',
  sand: '#c9b078',
  river: '#3a7bd5',
  ringActive: '#ff9a2a',
  ringNext: '#ffb85c',
  ringPassed: '#37d67a',
  ringIdle: '#5b7a99',
  runway: '#2f3338',
  planeCream: '#f2e6c9',
  planeTeal: '#1f7a6d',
  planeRed: '#c0392b',
};
