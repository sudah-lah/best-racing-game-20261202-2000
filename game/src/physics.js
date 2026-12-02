// physics.js — one arcade car model shared by the player and the AI.
// Velocity is a vector; grip pulls it toward the heading, drifting loosens
// that pull, and the track edge + other cars push back. No per-frame
// allocation in the hot path beyond the numbers themselves.

import { PHYSICS } from './config.js';

export function makeCar(spec, x, y, angle) {
  return {
    spec, x, y, angle,
    vx: 0, vy: 0,
    speed: 0,           // forward speed along the heading
    steer: 0,           // smoothed steering input -1..1
    drifting: false,
    nitro: 40,
    nitroOn: false,
    offTrack: false,
    sliding: 0,         // how sideways the car is travelling (for smoke + sound)
    idx: 0,             // nearest centreline sample (hint for next frame)
    lat: 0,             // signed distance from the centreline
    lap: 0,             // laps completed
    gate: 0,            // next sector gate index that must be passed
    totalProgress: 0,   // lap * trackLength + progress, for ranking
    finished: false,
    finishTime: 0,
    lapStart: 0,
    lastLap: 0,
    bestLap: 0,
    wrongWay: false,
    scrape: 0,          // 0..1, how hard the car is scraping the edge
  };
}

export function resetOnGrid(car, track, slot, slots) {
  const back = 30 + Math.floor(slot / 2) * 70;
  const side = slot % 2 === 0 ? -40 : 40;
  const idx = (track.count - Math.round(back / 14)) % track.count;
  const h = track.heading[idx];
  car.x = track.pts[idx][0] - Math.sin(h) * side;
  car.y = track.pts[idx][1] + Math.cos(h) * side;
  car.angle = h;
  car.vx = 0; car.vy = 0; car.speed = 0; car.steer = 0;
  car.drifting = false; car.nitro = 40; car.nitroOn = false;
  car.idx = idx; car.lat = side;
  car.lap = 0; car.gate = 0; car.totalProgress = 0;
  car.finished = false; car.finishTime = 0;
  car.lapStart = 0; car.lastLap = 0; car.bestLap = 0;
  car.wrongWay = false; car.scrape = 0;
}

// input: { throttle: 0..1, brake: 0..1, steer: -1..1, drift: bool, nitro: bool }
export function stepCar(car, input, track, dt, raceTime) {
  const spec = car.spec;
  const top = spec.topSpeed + (car.nitroOn && car.nitro > 0 ? PHYSICS.nitroBoost : 0);
  // Steering: less bite at very low speed, less twitch at very high speed.
  const speedAbs = Math.abs(car.speed);
  const steerAuthority = Math.min(1, speedAbs / 120) * (1 / (1 + speedAbs / 900));
  const targetSteer = input.steer * spec.handling;
  car.steer += (targetSteer - car.steer) * Math.min(1, dt * 10);
  car.angle += car.steer * PHYSICS.steerRate * steerAuthority * dt * (car.speed < 0 ? -1 : 1);

  // Longitudinal: throttle, brake/reverse, drag, off-track drag.
  const fwdX = Math.cos(car.angle), fwdY = Math.sin(car.angle);
  let accel = 0;
  if (input.throttle > 0) accel += spec.accel * input.throttle;
  if (input.brake > 0) {
    accel -= car.speed > 30 ? spec.brake * input.brake : spec.accel * 0.55 * input.brake;
  }
  car.speed += accel * dt;
  const drag = car.offTrack ? PHYSICS.offTrackDrag : 0.12;
  car.speed -= car.speed * drag * dt;
  if (car.speed > top) car.speed = top;
  if (car.speed < -180) car.speed = -180;

  // Nitro burns only while held and moving; drifting refills it.
  car.nitroOn = input.nitro && car.nitro > 0 && car.speed > 200;
  if (car.nitroOn) car.nitro = Math.max(0, car.nitro - 42 * dt);
  car.drifting = input.drift && speedAbs > 220 && Math.abs(car.steer) > 0.25;
  if (car.drifting) car.nitro = Math.min(PHYSICS.nitroMax, car.nitro + PHYSICS.nitroGainDrift * dt);

  // Velocity follows the heading with grip; drifting lets the tail hang out.
  // NOTE: car.speed stays the integrated longitudinal speed. It must NOT be
  // overwritten from the velocity projection here: velocity chases the
  // heading at a finite rate, so writing speed back from it would divide
  // every acceleration by that lag and the car would never reach its pace.
  const grip = car.offTrack ? PHYSICS.offTrackGrip : (car.drifting ? PHYSICS.driftGrip : PHYSICS.grip);
  const wantVx = fwdX * car.speed, wantVy = fwdY * car.speed;
  const k = Math.min(1, grip * dt);
  car.vx += (wantVx - car.vx) * k;
  car.vy += (wantVy - car.vy) * k;
  car.x += car.vx * dt;
  car.y += car.vy * dt;
  const latSpeed = -car.vx * Math.sin(car.angle) + car.vy * Math.cos(car.angle);
  car.sliding = Math.abs(latSpeed) / Math.max(120, Math.abs(car.speed) + 60);

  // Track limits: nearest sample + lateral offset; soft wall with a scrape.
  car.idx = track.nearest(car.x, car.y, car.idx);
  car.lat = track.lateral(car.x, car.y, car.idx);
  car.offTrack = Math.abs(car.lat) > track.halfWidth;
  car.scrape = 0;
  const limit = track.halfWidth + 26;
  if (Math.abs(car.lat) > limit) {
    const h = track.heading[car.idx];
    const nx = -Math.sin(h), ny = Math.cos(h);
    const over = Math.abs(car.lat) - limit;
    const side = Math.sign(car.lat);
    car.x -= nx * side * over;
    car.y -= ny * side * over;
    const intoWall = car.vx * nx * side + car.vy * ny * side;
    if (intoWall > 0) {
      // Slide along the rail: take the outward velocity out (plus a small
      // bounce) so the car can keep moving and steer back onto the road.
      // Only a hard hit costs speed; a gentle scrape just costs time.
      car.vx -= nx * side * intoWall * (1 + PHYSICS.wallBounce);
      car.vy -= ny * side * intoWall * (1 + PHYSICS.wallBounce);
      car.scrape = Math.min(1, intoWall / 300);
      if (intoWall > 150) car.speed *= 0.85;
    }
    car.idx = track.nearest(car.x, car.y, car.idx);
    car.lat = track.lateral(car.x, car.y, car.idx);
  }

  // Lap + sector bookkeeping, from the centreline progress.
  const prog = track.progressOf(car.idx);
  const prevTotal = car.totalProgress;
  car.totalProgress = car.lap * track.length + prog;
  // Wrong way: progress dropped sharply while the car is moving forward.
  car.wrongWay = car.totalProgress < prevTotal - 60 && car.speed > 60;
  // Sector gates: the car must cross each gate in order before the lap counts.
  if (car.gate < track.gates.length && car.idx >= track.gates[car.gate] &&
      car.idx < track.gates[car.gate] + 40) {
    car.gate++;
  }
  // Crossing the start line with every gate passed completes a lap.
  // progPrev is where the car was last frame: it must have been near the
  // end of the lap, so the start-line wrap is a lap, not a wrong-way jump.
  if (car.gate >= track.gates.length && car.idx < 12 && prevTotal > 0) {
    const progPrev = prevTotal - car.lap * track.length;
    if (progPrev > track.length - 600) {
      car.lap++;
      car.gate = 0;
      car.wrongWay = false;
      car.totalProgress = car.lap * track.length + prog;
      const lapTime = raceTime - car.lapStart;
      car.lapStart = raceTime;
      if (lapTime > 5) {
        car.lastLap = lapTime;
        if (car.bestLap === 0 || lapTime < car.bestLap) car.bestLap = lapTime;
        car.nitro = Math.min(PHYSICS.nitroMax, car.nitro + PHYSICS.nitroGainLap);
      }
    }
  }
}

// Soft car-car collision: push both apart along the line between them and
// trade a little speed, so the pack can rub without anyone getting stuck.
export function collideCars(a, b) {
  const dx = b.x - a.x, dy = b.y - a.y;
  const dist = Math.hypot(dx, dy) || 1;
  const min = (a.spec.length + b.spec.length) * 0.52;
  if (dist >= min) return;
  const nx = dx / dist, ny = dy / dist;
  const overlap = (min - dist) / 2;
  a.x -= nx * overlap; a.y -= ny * overlap;
  b.x += nx * overlap; b.y += ny * overlap;
  const rel = (b.vx - a.vx) * nx + (b.vy - a.vy) * ny;
  if (rel < 0) {
    const push = -rel * 0.5 + PHYSICS.bumpPush * 0.12;
    a.vx -= nx * push; a.vy -= ny * push;
    b.vx += nx * push; b.vy += ny * push;
  }
}
