// main.js — Senja GP's loop and state machine: menu → countdown → racing
// → finished, plus pause/restart, the camera, the effects triggers and the
// scripted screenshot path. The race itself lives in physics.js / ai.js /
// track.js; this file only wires them together and draws the frames.

import { CARS, TRACKS, RIVAL_LIVERIES, RIVAL_NAMES, LAPS, RACERS, WORLD_W, WORLD_H, COUNTDOWN_MS, FINISH_FREEZE_MS, VIEW_W, VIEW_H } from './config.js';
import { Track } from './track.js';
import { makeCar, resetOnGrid, stepCar, collideCars } from './physics.js';
import { makeDriver, driveAI } from './ai.js';
import { Effects } from './particles.js';
import { AudioEngine } from './audio.js';
import { Input } from './input.js';
import { Renderer, formatTime } from './render.js';
import { shotParams, applyShot } from './shots.js';
import { mulberry32, shuffle, range } from './rng.js';

const canvas = document.getElementById('game');
const renderer = new Renderer(canvas);
const input = new Input(canvas);
const audio = new AudioEngine();
const effects = new Effects();

const state = {
  mode: 'menu',
  trackDefs: TRACKS,
  carDefs: CARS,
  selectedTrack: 0,
  selectedCar: 1, // Garuda, the balanced car, is the default pick
  track: null,
  cars: [],
  drivers: [],
  playerCar: null,
  positions: [],
  raceTime: 0,
  countdownT: 0,
  countdownLit: 0,
  lastLit: -1,
  camera: { x: WORLD_W / 2, y: WORLD_H / 2, zoom: 0.6 },
  effects,
  flash: null,
  flashT: 0,
  finishTimer: 0,
  results: null,
  paused: false,
  muted: false,
  seed: 20261202,
};

function buildRace() {
  const trackDef = TRACKS[state.selectedTrack];
  state.track = new Track(trackDef, WORLD_W, WORLD_H);
  const rng = mulberry32(state.seed + state.selectedTrack * 101 + state.selectedCar * 7);
  const playerSpec = CARS[state.selectedCar];
  const liveries = shuffle(rng, RIVAL_LIVERIES);
  const names = shuffle(rng, RIVAL_NAMES);
  const specs = [];
  for (let i = 0; i < RACERS; i++) {
    if (i === 0) specs.push({ ...playerSpec });
    else {
      const liv = liveries[i - 1];
      const base = CARS[i % CARS.length];
      specs.push({ ...base, ...liv, topSpeed: base.topSpeed * range(rng, 0.94, 1.02) });
    }
  }
  // Grid order is shuffled; the player starts mid-pack so the first
  // corners are a fight instead of a parade.
  const order = shuffle(rng, specs.map((s, i) => i));
  state.cars = [];
  state.drivers = [];
  for (let slot = 0; slot < RACERS; slot++) {
    const specIdx = order[slot];
    const car = makeCar(specs[specIdx], 0, 0, 0);
    car.name = specIdx === 0 ? 'KAMU' : names[specIdx - 1];
    car.isPlayer = specIdx === 0;
    resetOnGrid(car, state.track, slot, RACERS);
    state.cars.push(car);
    const skill = specIdx === 0 ? 0 : range(rng, 0.45, 0.95);
    const lane = range(rng, -46, 46);
    const driver = makeDriver(skill, lane);
    state.drivers.push((c, track, dt, time) => driveAI(c, driver, track, state.playerCar.totalProgress, dt, time));
    if (car.isPlayer) state.playerCar = car;
  }
  state.positions = [...state.cars].sort((a, b) => b.totalProgress - a.totalProgress);
  state.raceTime = 0;
  state.flash = null;
  state.flashT = 0;
  state.finishTimer = 0;
  state.results = null;
  state.paused = false;
  state.camera.x = state.playerCar.x;
  state.camera.y = state.playerCar.y;
  state.camera.zoom = 0.6;
  // The player is not necessarily cars[0]; keep the array in grid order
  // and let positions carry the ranking.
}

function startRace() {
  buildRace();
  state.mode = 'countdown';
  state.countdownT = COUNTDOWN_MS / 1000;
  state.countdownLit = 0;
  state.lastLit = -1;
}

function buildResults() {
  const done = state.cars.filter((c) => c.finished).sort((a, b) => a.finishTime - b.finishTime);
  const racing = state.cars.filter((c) => !c.finished).sort((a, b) => b.totalProgress - a.totalProgress);
  state.results = [...done, ...racing].map((car) => ({
    name: car.isPlayer ? 'KAMU' : car.name,
    color: car.spec.body,
    time: car.finished ? car.finishTime : 0,
    isPlayer: car.isPlayer,
  }));
}

// Rear-wheel world positions, for skid marks and smoke.
function rearWheels(car) {
  const bx = Math.cos(car.angle), by = Math.sin(car.angle);
  const px = -Math.sin(car.angle), py = Math.cos(car.angle);
  const back = car.spec.length * 0.3;
  const half = car.spec.width / 2 + 2;
  return [
    [car.x - bx * back - px * half, car.y - by * back - py * half],
    [car.x - bx * back + px * half, car.y - by * back + py * half],
  ];
}

const prevWheels = new Map();

function spawnCarEffects(car, dt) {
  const prev = prevWheels.get(car) || rearWheels(car);
  const now = rearWheels(car);
  const sliding = car.sliding > 0.35 && Math.abs(car.speed) > 200;
  if (sliding || car.offTrack) {
    for (let w = 0; w < 2; w++) {
      if (sliding) effects.addSkid(prev[w][0], prev[w][1], now[w][0], now[w][1]);
      const kind = car.offTrack ? 'dust' : 'smoke';
      effects.addPuff(now[w][0], now[w][1], -car.vx * 0.08, -car.vy * 0.08, kind);
    }
  }
  if (car.scrape > 0.2) {
    const [sx, sy] = now[Math.random() < 0.5 ? 0 : 1];
    effects.addPuff(sx, sy, (Math.random() - 0.5) * 120, (Math.random() - 0.5) * 120, 'spark');
  }
  prevWheels.set(car, now);
}

function updateCamera(dt) {
  const p = state.playerCar;
  const tx = p.x + p.vx * 0.32;
  const ty = p.y + p.vy * 0.32;
  const k = Math.min(1, dt * 3.2);
  state.camera.x += (tx - state.camera.x) * k;
  state.camera.y += (ty - state.camera.y) * k;
  const speedRatio = Math.min(1, Math.abs(p.speed) / 700);
  const targetZoom = 0.64 - speedRatio * 0.13;
  state.camera.zoom += (targetZoom - state.camera.zoom) * Math.min(1, dt * 2);
}

function stepRace(dt) {
  state.raceTime += dt;
  const p = state.playerCar;
  for (let i = 0; i < state.cars.length; i++) {
    const car = state.cars[i];
    if (car.finished) continue;
    const inputCmd = car.isPlayer ? input.driving() : state.drivers[i](car, state.track, dt, state.raceTime);
    const prevLap = car.lap;
    stepCar(car, inputCmd, state.track, dt, state.raceTime);
    if (car.lap >= LAPS && !car.finished) {
      car.finished = true;
      car.finishTime = state.raceTime;
      if (car.isPlayer) {
        audio.finishJingle();
        state.flash = 'FINISH!';
        state.flashT = 2.6;
        state.finishTimer = FINISH_FREEZE_MS / 1000;
      }
    } else if (car.isPlayer && car.lap !== prevLap) {
      state.flash = car.lap === LAPS - 1 ? 'FINAL LAP!' : `LAP ${car.lap + 1}/${LAPS}`;
      state.flashT = 2.2;
      audio.beep(660, 0.15);
    }
    spawnCarEffects(car, dt);
  }
  for (let i = 0; i < state.cars.length; i++) {
    for (let j = i + 1; j < state.cars.length; j++) collideCars(state.cars[i], state.cars[j]);
  }
  state.positions = [...state.cars].sort((a, b) => b.totalProgress - a.totalProgress);
  // Speed lines at the screen edges when the player is flat out.
  if (Math.abs(p.speed) > 560 && Math.random() < 0.6) {
    const edge = Math.floor(Math.random() * 4);
    const x = edge === 0 ? -20 : edge === 1 ? VIEW_W + 20 : Math.random() * VIEW_W;
    const y = edge === 2 ? -20 : edge === 3 ? VIEW_H + 20 : Math.random() * VIEW_H;
    effects.addSpeedLine(x, y, p.angle, 60 + Math.random() * 90);
  }
  effects.update(dt);
  updateCamera(dt);
  if (state.flashT > 0) {
    state.flashT -= dt;
    if (state.flashT <= 0) state.flash = null;
  }
  if (state.finishTimer > 0) {
    state.finishTimer -= dt;
    if (state.finishTimer <= 0 && state.mode === 'racing') {
      buildResults();
      state.mode = 'finished';
    }
  }
  audio.updateEngine(
    Math.min(1, Math.abs(p.speed) / 700),
    p.sliding, p.scrape > 0.2, state.mode === 'racing',
  );
}

function render() {
  if (state.mode === 'menu') {
    renderer.drawMenu(state, input);
    return;
  }
  renderer.drawWorld(state);
  if (state.mode === 'countdown') {
    renderer.drawHUD(state);
    renderer.drawCountdown(state);
  } else renderer.drawHUD(state);
  if (state.mode === 'finished' && state.results) renderer.drawResults(state);
  if (state.paused) renderer.drawPaused();
}

// ---- input handling per mode -----------------------------------------
function handleMenuInput() {
  const clicked = renderer.menuClick(input);
  if (clicked) {
    audio.ensure();
    if (clicked.startsWith('track:')) state.selectedTrack = Number(clicked.slice(6));
    else if (clicked.startsWith('car:')) state.selectedCar = Number(clicked.slice(4));
    else if (clicked === 'start') startRace();
  }
  if (input.pressed.confirm) { audio.ensure(); startRace(); }
  if (input.pressed.left) state.selectedTrack = (state.selectedTrack + TRACKS.length - 1) % TRACKS.length;
  if (input.pressed.right) state.selectedTrack = (state.selectedTrack + 1) % TRACKS.length;
  if (input.pressed.up) state.selectedCar = (state.selectedCar + CARS.length - 1) % CARS.length;
  if (input.pressed.down) state.selectedCar = (state.selectedCar + 1) % CARS.length;
}

function handleGlobalKeys() {
  if (input.pressed.mute) {
    state.muted = !state.muted;
    audio.setMuted(state.muted);
  }
  if (input.pressed.restart && (state.mode === 'racing' || state.mode === 'finished' || state.paused)) {
    startRace();
  }
  if (input.pressed.pause) {
    if (state.mode === 'racing') state.paused = !state.paused;
    else if (state.mode === 'finished' || state.paused) { state.mode = 'menu'; state.paused = false; }
  }
  if (input.pressed.confirm && state.mode === 'finished') {
    state.mode = 'menu';
  }
}

let last = performance.now();

function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  if (input.pressed.confirm || input.mouse.clicked) audio.ensure();
  handleGlobalKeys();
  if (state.mode === 'menu') {
    handleMenuInput();
  } else if (state.mode === 'countdown') {
    state.countdownT -= dt;
    const elapsed = COUNTDOWN_MS / 1000 - state.countdownT;
    state.countdownLit = state.countdownT <= 0 ? 4 : Math.min(3, Math.floor(elapsed) + 1);
    if (state.countdownLit !== state.lastLit) {
      state.lastLit = state.countdownLit;
      audio.countdownTick(state.countdownLit === 4);
      if (state.countdownLit === 4) {
        state.mode = 'racing';
        for (const car of state.cars) car.lapStart = 0;
      }
    }
    updateCamera(dt);
    effects.update(dt);
  } else if (state.mode === 'racing' && !state.paused) {
    stepRace(dt);
  } else if (state.mode === 'finished') {
    effects.update(dt);
    updateCamera(dt);
  }
  render();
  input.endFrame();
  requestAnimationFrame(frame);
}

// ---- boot ------------------------------------------------------------
// Debug hook: lets a playtest read the race state from the console.
window.__senja = state;

const shot = shotParams();
if (shot) {
  // Scripted screenshot: build the race, fast-forward it, render once.
  state.selectedTrack = 0;
  state.selectedCar = 1;
  buildRace();
  if (applyShot(state, shot)) {
    render();
  } else {
    requestAnimationFrame(frame);
  }
} else {
  requestAnimationFrame(frame);
}
