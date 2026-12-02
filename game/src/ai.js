// ai.js — the rival drivers. Each one chases a point on the racing line,
// brakes for the corner ahead, and runs a touch faster when it falls behind
// the player and a touch slower when it pulls away, so the field stays
// close for the whole race instead of spreading out and vanishing.

export function makeDriver(skill, lane) {
  return {
    skill,              // 0..1, scales top speed and corner courage
    lane,               // preferred lateral offset from the racing line
    wobble: 0,          // phase for a little human-looking wander
    targetSpeed: 0,
  };
}

export function driveAI(car, driver, track, playerProgress, dt, time) {
  const spec = car.spec;
  const aheadNear = 10, aheadFar = 42;
  const [tx, ty] = track.racePoint(car.idx, aheadNear, driver.lane);
  const dx = tx - car.x, dy = ty - car.y;
  const wantAngle = Math.atan2(dy, dx);
  let dAngle = wantAngle - car.angle;
  while (dAngle > Math.PI) dAngle -= 2 * Math.PI;
  while (dAngle < -Math.PI) dAngle += 2 * Math.PI;

  // Corner speed: brake late — the braking model says how fast the car may
  // still be going now and still make the corner ahead.
  const corner = track.brakingSpeed(car.idx, spec.topSpeed);
  const courage = 0.88 + driver.skill * 0.12;
  let target = corner * courage;
  // Rubber-banding: chase the player when behind, ease off when ahead.
  const gap = playerProgress - car.totalProgress;
  if (gap > 300) target *= 1.06;
  else if (gap < -600) target *= 0.94;
  target = Math.min(target, spec.topSpeed * (0.9 + driver.skill * 0.1));
  driver.targetSpeed = target;

  // A little wander so rivals do not drive in a perfect single file.
  driver.wobble += dt;
  const wander = Math.sin(driver.wobble * 0.9 + driver.lane) * 0.08;

  const input = { throttle: 0, brake: 0, steer: 0, drift: false, nitro: false };
  const speed = Math.abs(car.speed);
  if (speed < target - 12) input.throttle = 1;
  else if (speed > target + 26) input.brake = 1;
  else input.throttle = 0.35;
  input.steer = Math.max(-1, Math.min(1, dAngle * 2.4 + wander));
  // Drift the hairpins: only the braver drivers, only when really turning.
  input.drift = driver.skill > 0.55 && Math.abs(dAngle) > 0.55 && speed > 320;
  // Save the nitro for the straight after the last corner of the lap.
  const aheadCurve = Math.abs(track.curve[(car.idx + 30) % track.count]);
  input.nitro = car.nitro > 60 && aheadCurve < 0.0004 && speed > 300;
  return input;
}

// The scripted player used by the screenshot setups: the same driver, so a
// still frame shows a real race instead of a parked car.
export function driveScripted(car, track, dt, time) {
  const driver = { skill: 0.8, lane: -14, wobble: time, targetSpeed: 0 };
  return driveAI(car, driver, track, car.totalProgress, dt, time);
}
