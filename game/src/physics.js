// Senja GP — physics.js
// One job: the track spline, car movement, lap counting, AI driving
// and collisions. Nothing here draws anything or listens to keys.

import { WORLD, RACE } from "./config.js";
import { clamp, wrapAngle, angleDifference } from "./random.js";

// ---------------------------------------------------------------------------
// Track sampling: a closed Catmull-Rom spline through the control points.
// ---------------------------------------------------------------------------

export function sampleTrack(controlPoints, perSegment) {
  const n = controlPoints.length;
  const points = [];
  for (let i = 0; i < n; i += 1) {
    const p0 = controlPoints[(i - 1 + n) % n];
    const p1 = controlPoints[i];
    const p2 = controlPoints[(i + 1) % n];
    const p3 = controlPoints[(i + 2) % n];
    for (let s = 0; s < perSegment; s += 1) {
      const t = s / perSegment;
      const t2 = t * t;
      const t3 = t2 * t;
      const x =
        0.5 *
        (2 * p1[0] +
          (-p0[0] + p2[0]) * t +
          (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2 +
          (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3);
      const y =
        0.5 *
        (2 * p1[1] +
          (-p0[1] + p2[1]) * t +
          (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2 +
          (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3);
      points.push({ x, y });
    }
  }
  // Tangent angle and cumulative distance for every sample.
  const count = points.length;
  const dist = new Array(count).fill(0);
  let total = 0;
  for (let i = 0; i < count; i += 1) {
    const a = points[i];
    const b = points[(i + 1) % count];
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    a.angle = Math.atan2(dy, dx);
    const seg = Math.sqrt(dx * dx + dy * dy);
    dist[i] = total;
    total += seg;
  }
  return { points, dist, totalLength: total, count };
}

export function nearestSample(track, x, y, hint) {
  const { points, count } = track;
  let best = hint || 0;
  let bestD = Infinity;
  // A full scan is cheap at this sample count and never gets stuck
  // in a local minimum the way a windowed search can on a hairpin.
  for (let i = 0; i < count; i += 1) {
    const dx = points[i].x - x;
    const dy = points[i].y - y;
    const d = dx * dx + dy * dy;
    if (d < bestD) {
      bestD = d;
      best = i;
    }
  }
  return { index: best, distance: Math.sqrt(bestD) };
}

// ---------------------------------------------------------------------------
// Cars
// ---------------------------------------------------------------------------

export function createCar(track, carDef, color, name, isPlayer, gridSlot) {
  const start = track.points[0];
  const angle = track.points[0].angle;
  // Grid: two columns behind the start line, so the field looks like
  // a real start instead of a single-file queue.
  const back = 70 + Math.floor(gridSlot / 2) * 62;
  const side = gridSlot % 2 === 0 ? -42 : 42;
  const px = Math.cos(angle);
  const py = Math.sin(angle);
  const nx = -py;
  const ny = px;
  return {
    x: start.x - px * back + nx * side,
    y: start.y - py * back + ny * side,
    angle,
    speed: 0,
    nitro: 30,
    drifting: false,
    offRoad: false,
    progress: -back,
    lap: 1,
    finished: false,
    finishTime: null,
    bestLap: null,
    lapStartProgress: 0,
    lapStartTime: 0,
    lastSample: 0,
    slip: 0,
    color,
    name,
    isPlayer,
    carDef,
    gridSlot,
    aiSkill: 0.86 + Math.random() * 0.12,
    wobble: Math.random() * Math.PI * 2,
  };
}

function applyLapProgress(car, track, raceTime) {
  const found = nearestSample(track, car.x, car.y, car.lastSample);
  const idx = found.index;
  let delta = idx - car.lastSample;
  if (delta > track.count / 2) delta -= track.count;
  if (delta < -track.count / 2) delta += track.count;
  const step = track.totalLength / track.count;
  car.progress += delta * step;
  car.lastSample = idx;
  car.offRoad = found.distance > WORLD.roadHalfWidth;
  const lapFloat = car.progress / track.totalLength;
  const lap = Math.floor(lapFloat) + 1;
  if (lap !== car.lap) {
    const lapTime = raceTime - car.lapStartTime;
    if (car.lap >= 1 && lapTime > 5) {
      if (car.bestLap === null || lapTime < car.bestLap) {
        car.bestLap = lapTime;
      }
    }
    car.lap = lap;
    car.lapStartTime = raceTime;
    car.lapStartProgress = car.progress;
  }
  if (!car.finished && car.progress >= RACE.laps * track.totalLength) {
    car.finished = true;
    car.finishTime = raceTime;
  }
  return found;
}

export function updateCar(car, track, dt, control, raceTime) {
  const def = car.carDef;
  const speedFactor = clamp(Math.abs(car.speed) / def.topSpeed, 0, 1);

  // Steering: sharper at low speed, steadier at full speed.
  const steerAuthority = def.turnRate * (1 - speedFactor * 0.45);
  const direction = car.speed >= 0 ? 1 : -1;
  car.angle += control.steer * steerAuthority * dt * direction;
  if (control.drift && Math.abs(car.speed) > 240) {
    car.angle += control.steer * 1.1 * dt * direction;
    car.drifting = true;
    car.slip = clamp(car.slip + dt * 2.2, 0, 1);
  } else {
    car.drifting = false;
    car.slip = Math.max(0, car.slip - dt * 3);
  }

  // Throttle, braking and drag.
  if (control.throttle > 0) {
    car.speed += def.accel * control.throttle * dt;
  } else if (control.throttle < 0) {
    if (car.speed > 20) {
      car.speed -= def.accel * 1.5 * dt;
    } else {
      car.speed -= def.accel * 0.5 * dt;
    }
  }
  const usingNitro = control.nitro && car.nitro > 0 && car.speed > 60;
  if (usingNitro) {
    car.speed += RACE.nitroBoostAccel * dt;
    car.nitro = Math.max(0, car.nitro - RACE.nitroDrainPerSecond * dt);
  }
  if (car.drifting) {
    car.nitro = Math.min(
      RACE.nitroMax,
      car.nitro + RACE.nitroGainPerDriftSecond * dt,
    );
    car.speed -= car.speed * 0.12 * dt;
  }
  // Aerodynamic drag and rolling resistance.
  car.speed -= car.speed * 0.35 * dt;
  car.speed -= Math.sign(car.speed) * 26 * dt;
  if (Math.abs(car.speed) < 4 && control.throttle === 0) car.speed = 0;
  const top = usingNitro ? def.topSpeed * 1.28 : def.topSpeed;
  car.speed = clamp(car.speed, -def.reverseSpeed, top);

  // Move along the heading, with a sideways slide while drifting.
  const slide = car.slip * 0.35;
  const moveAngle = car.angle + slide * control.steer * 0.6;
  car.x += Math.cos(moveAngle) * car.speed * dt;
  car.y += Math.sin(moveAngle) * car.speed * dt;

  const found = applyLapProgress(car, track, raceTime);
  if (car.offRoad) {
    car.speed *= 1 - WORLD.offRoadSlowdown * dt * 1.4;
  }
  return found;
}

// ---------------------------------------------------------------------------
// AI driving: chase a point ahead on the centreline, brake for corners,
// drift the hairpins, use nitro on the straights.
// ---------------------------------------------------------------------------

export function aiControl(car, track, raceTime, rank, totalCars) {
  const found = nearestSample(track, car.x, car.y, car.lastSample);
  const lookAhead = 10 + Math.floor(Math.abs(car.speed) / 55);
  const target = track.points[(found.index + lookAhead) % track.count];
  const targetAngle = Math.atan2(target.y - car.y, target.x - car.x);
  const diff = angleDifference(car.angle, targetAngle);
  const steer = clamp(diff * 2.4, -1, 1);

  // Corner ahead: sample further out and brake if the road bends hard.
  const far = track.points[(found.index + 34) % track.count];
  const farAngle = Math.atan2(far.y - car.y, far.x - car.x);
  const farDiff = Math.abs(angleDifference(car.angle, farAngle));
  let throttle = 1;
  if (farDiff > 0.9 && Math.abs(car.speed) > 340) throttle = -0.6;
  else if (farDiff > 0.55 && Math.abs(car.speed) > 460) throttle = 0.25;

  // Rubber-banding: cars behind get a little extra pace, leaders a
  // little less, so the field stays close into lap 3.
  const band = (rank - 1) / Math.max(1, totalCars - 1);
  const pace = (0.94 + band * 0.14) * car.aiSkill;
  const drift = farDiff > 0.8 && Math.abs(car.speed) > 300;
  const nitro =
    car.nitro > 88 && farDiff < 0.25 && Math.abs(car.speed) > 380;
  return {
    steer,
    throttle: throttle * pace,
    drift,
    nitro,
  };
}

// ---------------------------------------------------------------------------
// Collisions: soft circles. A hit shoves both cars apart and scrubs
// speed off both, never a hard stop.
// ---------------------------------------------------------------------------

export function resolveCollisions(cars) {
  for (let i = 0; i < cars.length; i += 1) {
    for (let j = i + 1; j < cars.length; j += 1) {
      const a = cars[i];
      const b = cars[j];
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const dist = Math.sqrt(dx * dx + dy * dy);
      const minDist = (a.carDef.length + b.carDef.length) * 0.52;
      if (dist > 0.01 && dist < minDist) {
        const nx = dx / dist;
        const ny = dy / dist;
        const push = (minDist - dist) / 2;
        a.x -= nx * push;
        a.y -= ny * push;
        b.x += nx * push;
        b.y += ny * push;
        a.speed *= RACE.collisionSlowdown + 0.28;
        b.speed *= RACE.collisionSlowdown + 0.28;
      }
    }
  }
}

export function rankCars(cars) {
  return cars
    .slice()
    .sort((a, b) => {
      if (a.finished && b.finished) return a.finishTime - b.finishTime;
      if (a.finished) return -1;
      if (b.finished) return 1;
      return b.progress - a.progress;
    })
    .map((car, i) => ({ car, rank: i + 1 }));
}

export function formatTime(seconds) {
  if (seconds === null || seconds === undefined || !isFinite(seconds)) {
    return "--:--.---";
  }
  const m = Math.floor(seconds / 60);
  const s = seconds - m * 60;
  const whole = Math.floor(s);
  const ms = Math.floor((s - whole) * 1000);
  return (
    String(m).padStart(2, "0") +
    ":" +
    String(whole).padStart(2, "0") +
    "." +
    String(ms).padStart(3, "0")
  );
}
