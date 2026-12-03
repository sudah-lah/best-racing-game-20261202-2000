// Senja GP — config.js
// One job: every number that defines the two tracks, the three cars,
// the race format and the look of the game. No logic lives here.

export const WORLD = {
  width: 4200,
  height: 3000,
  roadHalfWidth: 92,
  offRoadSlowdown: 0.45,
};

export const RACE = {
  laps: 3,
  aiCount: 7,
  countdownStepMs: 800,
  nitroMax: 100,
  nitroDrainPerSecond: 55,
  nitroGainPerDriftSecond: 34,
  nitroBoostAccel: 520,
  collisionSlowdown: 0.62,
};

// ---------------------------------------------------------------------------
// Tracks. Each track is a closed loop of control points in world
// coordinates. The physics module samples a smooth Catmull-Rom spline
// through them, so a track is recognisable from its shape alone.
// ---------------------------------------------------------------------------

export const TRACKS = [
  {
    id: "teluk-senja",
    name: "Teluk Senja",
    tagline: "Loop pantai cepat — straight panjang, satu braking zone keras",
    sky: "#2b1e4f",
    ground: "#3d7a4e",
    sand: "#d9b380",
    asphalt: "#3a3f4a",
    asphaltEdge: "#f2ede2",
    curbA: "#e8452c",
    curbB: "#f5f0e6",
    startLine: "#f5f0e6",
    description:
      "A fast coastal loop. The long back straight rewards top speed, " +
      "the hairpin at the end of it rewards braking early.",
    controlPoints: [
      [700, 1500],
      [950, 900],
      [1600, 620],
      [2400, 560],
      [3200, 700],
      [3650, 1150],
      [3550, 1750],
      [3100, 2150],
      [2350, 2350],
      [1650, 2250],
      [1050, 2000],
      [750, 1750],
    ],
    scenery: [
      { kind: "palm", x: 1250, y: 1050 },
      { kind: "palm", x: 2900, y: 1050 },
      { kind: "palm", x: 3300, y: 1500 },
      { kind: "palm", x: 1500, y: 1950 },
      { kind: "palm", x: 2100, y: 900 },
      { kind: "palm", x: 900, y: 1350 },
      { kind: "house", x: 1800, y: 1150 },
      { kind: "house", x: 2600, y: 1850 },
      { kind: "house", x: 1150, y: 1650 },
      { kind: "rock", x: 3500, y: 900 },
      { kind: "rock", x: 850, y: 2100 },
    ],
  },
  {
    id: "kota-tua",
    name: "Kota Tua",
    tagline: "Sirkuit jalanan sempit — hairpin dan chicane beruntun",
    sky: "#1d2b4f",
    ground: "#4a4a52",
    sand: "#8a7a5e",
    asphalt: "#33363e",
    asphaltEdge: "#ffd166",
    curbA: "#ffd166",
    curbB: "#2b2d33",
    startLine: "#f5f0e6",
    description:
      "A narrow street circuit. Two hairpins and a chicane punish " +
      "late braking; the walls are close and there is no run-off.",
    controlPoints: [
      [900, 1400],
      [1100, 850],
      [1750, 700],
      [2300, 950],
      [2050, 1350],
      [2600, 1500],
      [3200, 1250],
      [3550, 1700],
      [3100, 2100],
      [2400, 1950],
      [2600, 2400],
      [1750, 2450],
      [1250, 2100],
      [850, 1800],
    ],
    scenery: [
      { kind: "house", x: 1500, y: 1000 },
      { kind: "house", x: 2900, y: 1000 },
      { kind: "house", x: 3300, y: 1900 },
      { kind: "house", x: 2000, y: 2200 },
      { kind: "house", x: 1100, y: 1150 },
      { kind: "house", x: 2700, y: 1750 },
      { kind: "lamp", x: 1900, y: 800 },
      { kind: "lamp", x: 2400, y: 2200 },
      { kind: "lamp", x: 1400, y: 2400 },
      { kind: "rock", x: 3400, y: 1450 },
    ],
  },
];

// ---------------------------------------------------------------------------
// Cars. Three silhouettes, three ways to drive the same track.
// ---------------------------------------------------------------------------

export const CARS = [
  {
    id: "kancil",
    name: "Kancil",
    tagline: "Lincah — akselerasi tinggi, top speed rendah",
    color: "#2fd08c",
    dark: "#1d8f5e",
    accel: 430,
    topSpeed: 615,
    reverseSpeed: 170,
    turnRate: 3.45,
    grip: 0.94,
    length: 46,
    width: 24,
  },
  {
    id: "garuda",
    name: "Garuda",
    tagline: "Seimbang — tidak ada kelemahan, tidak ada keunggulan",
    color: "#e8452c",
    dark: "#9e2b1a",
    accel: 365,
    topSpeed: 685,
    reverseSpeed: 170,
    turnRate: 3.1,
    grip: 0.9,
    length: 50,
    width: 26,
  },
  {
    id: "komodo",
    name: "Komodo",
    tagline: "Berat — top speed tinggi, akselerasi lambat",
    color: "#3a6fe0",
    dark: "#244a9e",
    accel: 300,
    topSpeed: 765,
    reverseSpeed: 160,
    turnRate: 2.75,
    grip: 0.86,
    length: 54,
    width: 28,
  },
];

export const AI_DRIVERS = [
  { name: "Sari", color: "#f2a541", car: 1 },
  { name: "Bima", color: "#9b5de5", car: 2 },
  { name: "Laras", color: "#00b4d8", car: 0 },
  { name: "Dedi", color: "#ef476f", car: 2 },
  { name: "Maya", color: "#06d6a0", car: 1 },
  { name: "Raka", color: "#ffbe0b", car: 0 },
  { name: "Nina", color: "#ff7b00", car: 2 },
];

export const UI = {
  canvasWidth: 1280,
  canvasHeight: 800,
  minimapWidth: 220,
  minimapHeight: 160,
  hudFont: "bold 20px system-ui, sans-serif",
  bigFont: "bold 44px system-ui, sans-serif",
  titleFont: "bold 64px system-ui, sans-serif",
};
