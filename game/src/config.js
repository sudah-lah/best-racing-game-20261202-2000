// config.js — every tunable number of Senja GP: cars, tracks, race rules.
// No code here reads the network or the filesystem; it is pure data.

export const VIEW_W = 1280;
export const VIEW_H = 720;
export const LAPS = 3;
export const RACERS = 8;
export const WORLD_W = 3600;
export const WORLD_H = 2400;

// World units are roughly metres * 4. Speeds below are world-units/second.
export const PHYSICS = {
  grip: 6.0,          // how fast velocity aligns with the car's heading
  driftGrip: 1.6,     // grip while the handbrake is held
  offTrackGrip: 2.2,
  offTrackDrag: 0.55, // extra drag multiplier off the asphalt
  steerRate: 2.6,     // radians/second at full lock, scaled by speed
  nitroBoost: 260,    // extra speed while nitro burns
  nitroMax: 100,
  nitroGainDrift: 34, // nitro earned per second of drifting
  nitroGainLap: 25,   // nitro topped up when a lap is completed
  wallBounce: 0.35,   // speed kept after scraping the track edge
  bumpPush: 90,       // shove applied when two cars touch
};

// The three cars play differently on purpose: a light dancer, a balanced
// all-rounder and a heavy rocket. Silhouette + colour tell them apart.
export const CARS = [
  {
    id: 'kancil',
    name: 'KANCIL',
    tag: 'Lincah di tikungan',
    body: '#ffd23e', trim: '#1c2733', accent: '#ff5d8f',
    topSpeed: 560, accel: 430, brake: 700, handling: 1.25,
    length: 46, width: 24, shape: 'dart',
  },
  {
    id: 'garuda',
    name: 'GARUDA',
    tag: 'Seimbang di semua trek',
    body: '#e8452c', trim: '#f7f3e8', accent: '#ffd23e',
    topSpeed: 620, accel: 380, brake: 640, handling: 1.0,
    length: 50, width: 25, shape: 'wedge',
  },
  {
    id: 'komodo',
    name: 'KOMODO',
    tag: 'Roket di lurusan',
    body: '#2ec4b6', trim: '#0b1d2a', accent: '#e8452c',
    topSpeed: 700, accel: 310, brake: 560, handling: 0.82,
    length: 54, width: 27, shape: 'brute',
  },
];

// AI rival liveries. The player always drives the car they picked; rivals
// take the other liveries, so the field is easy to tell apart.
export const RIVAL_LIVERIES = [
  { body: '#7b61ff', trim: '#ffffff', accent: '#ffd23e', shape: 'wedge' },
  { body: '#ff8c42', trim: '#1c2733', accent: '#2ec4b6', shape: 'dart' },
  { body: '#3ecf6f', trim: '#0b1d2a', accent: '#ffffff', shape: 'brute' },
  { body: '#ff5d8f', trim: '#ffffff', accent: '#1c2733', shape: 'wedge' },
  { body: '#4cc9f0', trim: '#0b1d2a', accent: '#ff8c42', shape: 'dart' },
  { body: '#f7f3e8', trim: '#e8452c', accent: '#7b61ff', shape: 'brute' },
  { body: '#b08968', trim: '#ffffff', accent: '#3ecf6f', shape: 'wedge' },
];

export const RIVAL_NAMES = [
  'Rara', 'Bimo', 'Sinta', 'Agus', 'Dewi', 'Joko', 'Maya',
];

// A track is a loop of control points. The track builder smooths them into a
// racing line with Catmull-Rom, so each circuit has a memorable shape:
// Teluk Senja sweeps along the bay; Kota Tua is a tight street fight.
export const TRACKS = [
  {
    id: 'teluk-senja',
    name: 'TELUK SENJA',
    sub: 'Sirkuit pesisir · mengalir, cepat',
    width: 170,
    ground: 'sand',
    points: [
      [700, 1750], [1250, 1950], [1950, 1900], [2550, 1650],
      [3000, 1250], [3050, 750], [2650, 450], [2050, 550],
      [1750, 950], [1250, 700], [750, 550], [450, 1000],
      [500, 1450],
    ],
    corners: [
      { at: 0.08, name: 'Tikungan Ombak' },
      { at: 0.30, name: 'S Pantai' },
      { at: 0.52, name: 'Jepit Mercusuar' },
      { at: 0.74, name: 'Hairpin Senja' },
      { at: 0.62, name: 'Lurusan Dermaga' },
    ],
  },
  {
    id: 'kota-tua',
    name: 'KOTA TUA',
    sub: 'Sirkuit jalan raya · sempit, teknis',
    width: 150,
    ground: 'city',
    points: [
      [650, 1800], [1400, 1980], [2150, 1850], [2700, 1900],
      [3100, 1500], [2950, 1050], [3100, 600], [2600, 420],
      [2100, 700], [1900, 1150], [1400, 950], [1150, 450],
      [650, 500], [450, 950], [700, 1300],
    ],
    corners: [
      { at: 0.06, name: 'Simpang Pasar' },
      { at: 0.24, name: 'Chicane Batik' },
      { at: 0.45, name: 'Hairpin Menara' },
      { at: 0.66, name: 'S Gang Sempit' },
      { at: 0.86, name: 'Lurusan Alun-alun' },
    ],
  },
];

export const COUNTDOWN_MS = 3000; // three red lights, then green
export const FINISH_FREEZE_MS = 2600; // slow-mo beat before the results card
