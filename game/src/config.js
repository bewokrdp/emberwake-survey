// Emberwake — Survey of the Shattered Belt.
// Every tuning number, colour and world definition in one place. The playfield is a fixed
// 1280x720 logical area; the renderer scales it to the window, so no rule below depends on
// the screen size. All art is drawn in code: no image, sound or font files ship with the game.

export const FIELD = { width: 1280, height: 720 };

/** The simulation's fixed step, in seconds: 60 updates a second whatever the display's rate. */
export const STEP = 1 / 60;

/** Seconds of mission window: survey all 12 sites before it runs out. */
export const WINDOW_SECONDS = 240;

export const SHIP = {
  radius: 13,
  /** Acceleration while thrusting, pixels per second squared. */
  thrust: 330,
  maxSpeed: 340,
  /** Exponential velocity damping per second: the drift you can see and feel. */
  drag: 0.45,
  /** Fuel burned per second of thrust. */
  fuelBurn: 8,
};

export const SCAN = {
  range: 100,
  /** Seconds a scan takes while you hold still inside range. */
  seconds: 2.5,
  secondsUpgraded: 1.2,
};

export const FUEL = { start: 100, maxStart: 100, tankBonus: 50 };
export const HULL = { start: 100, asteroidHit: 12 };

export const ECONOMY = {
  /** Credits earned per unit of survey data when sold at Wayfarer-9. */
  dataPrice: 2,
  /** Credits per unit of fuel bought at Wayfarer-9. */
  fuelPrice: 1 / 2,
  tankCost: 40,
  scannerCost: 30,
  engineCost: 35,
  /** What a rescue costs when you are stranded, and what it gives back. */
  rescueCost: 20,
  rescueFuel: 40,
  rescueHull: 60,
  rescueTimeCost: 20,
};

/** The survey sites, grouped by the body they belong to. Twelve in all. */
export const BODIES = [
  {
    id: 'emberline', name: 'Emberline', kind: 'star', x: 640, y: 350, r: 46,
    color: '#ffb347', glow: '#ff7a18', detail: 'corona',
    sites: [{ id: 'corona', name: 'Corona Siphon', data: 14, credits: 8, blurb: 'Ionised hydrogen, singing at 40 kHz.' }],
  },
  {
    id: 'cinder', name: 'Cinder', kind: 'planet', x: 255, y: 175, r: 34,
    color: '#e5534b', glow: '#ff9a3c', detail: 'lava',
    sites: [
      { id: 'basalt', name: 'Basalt Flats', data: 10, credits: 6, blurb: 'Glass fields from an old impact.' },
      { id: 'vents', name: 'Magma Vents', data: 12, credits: 7, blurb: 'Sulphur plumes, hot enough to forge in.' },
    ],
  },
  {
    id: 'mire', name: 'Mire', kind: 'planet', x: 1015, y: 165, r: 30,
    color: '#3fa7a0', glow: '#7fe0d4', detail: 'ocean',
    sites: [{ id: 'tides', name: 'Tide Pools', data: 10, credits: 6, blurb: 'Tidal pools full of drifting light.' }],
  },
  {
    id: 'halcyon', name: 'Halcyon', kind: 'planet', x: 1085, y: 545, r: 36,
    color: '#7bc96f', glow: '#c8f7a5', detail: 'garden',
    sites: [
      { id: 'meadows', name: 'Spore Meadows', data: 11, credits: 6, blurb: 'Spores that glow when the wind turns.' },
      { id: 'grove', name: 'Old Grove', data: 13, credits: 8, blurb: 'Trees older than the Belt itself.' },
    ],
  },
  {
    id: 'veyl', name: 'Veyl', kind: 'planet', x: 205, y: 545, r: 30,
    color: '#bcd6f7', glow: '#eef6ff', detail: 'ice',
    sites: [{ id: 'caves', name: 'Frost Caves', data: 11, credits: 7, blurb: 'Blue ice, and something frozen in it.' }],
  },
  {
    id: 'tarsis', name: 'Tarsis', kind: 'planet', x: 640, y: 118, r: 26,
    color: '#d9a05b', glow: '#f2d09a', detail: 'dunes',
    sites: [{ id: 'dunes', name: 'Dune Sea', data: 9, credits: 5, blurb: 'Sand that sings under the wheels of wind.' }],
  },
  {
    id: 'wayfarer', name: 'Wayfarer-9', kind: 'station', x: 640, y: 612, r: 22,
    color: '#9aa7bd', glow: '#dfe8f5', detail: 'station',
    sites: [{ id: 'manifest', name: 'Wayfarer-9 Manifest', data: 8, credits: 5, blurb: 'A derelict dock, still warm, still logged.' }],
  },
  {
    id: 'kettle', name: 'Kettle Rock', kind: 'rock', x: 430, y: 440, r: 18,
    color: '#8b93a3', glow: '#c9cfdb', detail: 'rock',
    sites: [{ id: 'claim', name: 'Kettle Claim', data: 10, credits: 9, blurb: 'A miner’s claim, rich in pale ore.' }],
  },
  {
    id: 'choir', name: 'The Choir', kind: 'anomaly', x: 890, y: 395, r: 16,
    color: '#c792ea', glow: '#e9c6ff', detail: 'anomaly',
    sites: [{ id: 'signal', name: 'Choir Signal', data: 16, credits: 10, blurb: 'A chord, repeating, in no known key.' }],
  },
];

/** The comet drifts around Emberline; its site moves with it. */
export const COMET = {
  id: 'longtail', name: 'Longtail', kind: 'comet', orbitRadius: 300, orbitSpeed: 0.045, r: 14,
  color: '#a8d8ff', glow: '#d6ecff',
  site: { id: 'tail', name: 'Comet Tail Sample', data: 12, credits: 7, blurb: 'Ice dust, older than Emberline’s light.' },
};

/** Drifting hazard rocks: slow, and they hurt when they catch the hull. */
export const HAZARDS = [
  { x: 480, y: 250, r: 13, vx: 14, vy: 9 },
  { x: 820, y: 220, r: 11, vx: -11, vy: 13 },
  { x: 330, y: 330, r: 15, vx: 9, vy: -14 },
  { x: 950, y: 480, r: 12, vx: -13, vy: -8 },
  { x: 760, y: 560, r: 10, vx: 12, vy: -11 },
];

/** How many sites the survey holds, counted from the definitions above. */
export const SITE_COUNT = BODIES.reduce((n, b) => n + b.sites.length, 0) + 1;

export const PALETTE = {
  backdrop: '#070a14',
  deep: '#0b1024',
  star: '#ffffff',
  ship: '#ffd166',
  shipDark: '#e8a93c',
  flame: '#ff9f43',
  trail: 'rgba(255, 209, 102, 0.35)',
  panel: 'rgba(13, 20, 40, 0.88)',
  panelEdge: '#2c3d63',
  text: '#eef1f5',
  muted: '#93a0b8',
  gold: '#f2c94c',
  fuel: '#4fc3f7',
  hull: '#7bc96f',
  danger: '#e5534b',
  scan: '#7fe0d4',
  site: '#ffd166',
  log: '#b9c4d6',
};

export const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';

/** Where the best survey score is kept between visits (this browser only). */
export const BEST_KEY = 'emberwake.best';
