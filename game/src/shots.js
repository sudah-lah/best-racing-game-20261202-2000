// shots.js — scripted, deterministic setups for the three screenshots.
// ?shot=start  grid + countdown lights, before the green
// ?shot=play   mid-race: the pack bunched through a corner, HUD live
// ?shot=end    the results card after a full 3-lap race
// Each setup fast-forwards the same simulation the player plays (fixed
// 1/60 steps, seeded RNG, AI driving every car including the player's),
// then renders one frame — so every screenshot is a real render of the
// game's own code, never a mock-up.

import { driveScripted } from './ai.js';
import { stepCar, collideCars } from './physics.js';

export function shotParams() {
  const q = new URLSearchParams(window.location.search);
  const shot = q.get('shot');
  if (!shot) return null;
  return { shot, seed: Number(q.get('seed') || '1') };
}

function simulateRace(state, seconds, drivePlayer) {
  const dt = 1 / 60;
  const steps = Math.round(seconds / dt);
  for (let s = 0; s < steps; s++) {
    state.raceTime += dt;
    for (let i = 0; i < state.cars.length; i++) {
      const car = state.cars[i];
      if (car.finished) continue;
      const input = i === 0 && !drivePlayer
        ? driveScripted(car, state.track, dt, state.raceTime)
        : state.drivers[i](car, state.track, dt, state.raceTime);
      stepCar(car, input, state.track, dt, state.raceTime);
      if (car.lap >= 3 && !car.finished) {
        car.finished = true;
        car.finishTime = state.raceTime;
      }
    }
    for (let i = 0; i < state.cars.length; i++) {
      for (let j = i + 1; j < state.cars.length; j++) collideCars(state.cars[i], state.cars[j]);
    }
    state.effects.update(dt);
    if (state.cars.every((c) => c.finished)) break;
  }
  state.positions = [...state.cars].sort((a, b) => b.totalProgress - a.totalProgress);
}

export function applyShot(state, params) {
  const { shot } = params;
  if (shot === 'start') {
    state.mode = 'countdown';
    state.countdownT = 2.05; // two red lights lit, third about to light
    state.countdownLit = 2;
    state.camera.x = state.playerCar.x;
    state.camera.y = state.playerCar.y;
    state.camera.zoom = 0.6;
    return true;
  }
  if (shot === 'play') {
    state.mode = 'racing';
    // 42 seconds in: lap 2, the field still fighting through the corners.
    simulateRace(state, 42, false);
    state.camera.x = state.playerCar.x + state.playerCar.vx * 0.35;
    state.camera.y = state.playerCar.y + state.playerCar.vy * 0.35;
    state.camera.zoom = 0.55;
    state.flash = null;
    return true;
  }
  if (shot === 'end') {
    state.mode = 'finished';
    simulateRace(state, 400, false);
    // Results in finishing order: finishers by their time, then anyone
    // still racing by how far they got — never by raw progress alone.
    const done = state.cars.filter((c) => c.finished).sort((a, b) => a.finishTime - b.finishTime);
    const racing = state.cars.filter((c) => !c.finished).sort((a, b) => b.totalProgress - a.totalProgress);
    state.results = [...done, ...racing].map((car) => ({
      name: car.name,
      color: car.spec.body,
      time: car.finished ? car.finishTime : 0,
      isPlayer: car === state.playerCar,
    }));
    state.camera.x = state.playerCar.x;
    state.camera.y = state.playerCar.y;
    state.camera.zoom = 0.6;
    return true;
  }
  return false;
}
