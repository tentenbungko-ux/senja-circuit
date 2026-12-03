// car.js — one racing car: its body, its arcade physics, and how it is drawn.
// Player and rivals share this; the rival brain lives in ai.js and only feeds it
// throttle / brake / steer inputs, so every car plays by the same rules.

import { TRACK, nearestSample, isOffTrack } from './track.js';

export const CAR_LENGTH = 44;
export const CAR_WIDTH = 22;

const TOP_SPEED = 620; // px/s, about 280 km/h on the HUD's scale
const ACCEL = 430;
const BRAKE = 760;
const REVERSE_TOP = 170;
const STEER_RATE = 2.7; // rad/s at full lock, low speed
const OFFTRACK_TOP = 320;
const OFFTRACK_ACCEL = 240;

/** Build a car. `tune` scales top speed / accel / grip; rivals differ by tune. */
export function createCar({ name, color, stripe, tune = {}, isPlayer = false }) {
  const pose = TRACK.startPose(0);
  return {
    name, color, stripe, isPlayer,
    x: pose.x, y: pose.y, angle: pose.angle,
    speed: 0, // signed, px/s along the heading
    steer: 0,
    lap: 1,
    sample: 0, // nearest centreline sample index
    px: pose.x, py: pose.y, // position at the last step, for progress projection
    progress: 0, // continuous distance along the track; negative behind the line
    finished: false,
    finishTime: 0,
    lapStart: 0,
    lastLap: 0,
    bestLap: 0,
    offTrack: false,
    drifting: false,
    // per-car handling, 1.0 is the baseline
    topSpeed: TOP_SPEED * (tune.top ?? 1),
    accel: ACCEL * (tune.accel ?? 1),
    grip: tune.grip ?? 1,
  };
}

/** Place a car on a grid slot (0 is pole, 3 is last). */
export function placeOnGrid(car, slot) {
  const pose = TRACK.startPose(slot);
  car.x = pose.x;
  car.y = pose.y;
  car.angle = pose.angle;
  car.speed = 0;
  car.sample = 0;
  car.progress = -34 * slot; // slots behind the line start slightly negative
  car.px = car.x;
  car.py = car.y;
  car.lap = 1;
  car.finished = false;
}

/**
 * One physics step. `drive` is { throttle 0..1, brake 0..1, steer -1..1 }.
 * Returns nothing; the car moves, slows on gravel, and its lap is counted here.
 */
export function stepCar(car, drive, dt, raceTime) {
  const near = nearestSample(car.x, car.y, car.sample);
  car.sample = near.index;
  car.offTrack = near.dist > TRACK.width / 2 - 4;

  const top = car.offTrack ? OFFTRACK_TOP : car.topSpeed;
  const accel = car.offTrack ? OFFTRACK_ACCEL : car.accel;

  // Lengthwise: throttle, brake, reverse, and drag.
  if (drive.throttle > 0 && car.speed < top) {
    car.speed += accel * drive.throttle * dt;
  }
  if (drive.brake > 0) {
    if (car.speed > 8) car.speed -= BRAKE * drive.brake * dt;
    else car.speed -= accel * 0.55 * drive.brake * dt; // reverse
    if (car.speed < -REVERSE_TOP) car.speed = -REVERSE_TOP;
  }
  // Drag and rolling resistance; gravel drags harder.
  const drag = car.offTrack ? 1.9 : 0.55;
  car.speed -= car.speed * drag * dt;
  if (Math.abs(car.speed) < 2 && drive.throttle === 0 && drive.brake === 0) car.speed = 0;
  if (car.speed > top) car.speed = Math.max(top, car.speed - 500 * dt);

  // Steering: less lock at speed, and a hard steer at speed breaks the rear loose.
  // Reversing flips the steering, as it does in a real car.
  const speed01 = Math.min(1, Math.abs(car.speed) / car.topSpeed);
  const steerAuthority = 1 - 0.55 * speed01;
  const targetSteer = drive.steer * STEER_RATE * steerAuthority;
  if (car.speed !== 0) car.angle += targetSteer * Math.sign(car.speed) * dt;
  const wantDrift = Math.abs(drive.steer) > 0.72 && Math.abs(car.speed) > 340 && car.speed > 0;
  car.drifting = wantDrift && !car.offTrack;
  if (car.drifting) {
    // Rear steps out: the car keeps some of its old heading while it turns.
    car.angle += drive.steer * 0.55 * dt;
    car.speed -= 26 * dt;
  }

  const vx = Math.cos(car.angle) * car.speed;
  const vy = Math.sin(car.angle) * car.speed;
  car.x += vx * dt;
  car.y += vy * dt;

  // Soft wall: the world edge pushes cars back in, gently, so a car that
  // brushes the edge can slide along it and recover instead of stalling.
  const M = 30;
  if (car.x < M) { car.x = M; car.speed *= 0.9; }
  if (car.x > 2400 - M) { car.x = 2400 - M; car.speed *= 0.9; }
  if (car.y < M) { car.y = M; car.speed *= 0.9; }
  if (car.y > 1600 - M) { car.y = 1600 - M; car.speed *= 0.9; }

  // Keep the heading in (-PI, PI] so it never winds up over a long race.
  if (car.angle > Math.PI) car.angle -= 2 * Math.PI;
  if (car.angle <= -Math.PI) car.angle += 2 * Math.PI;

  // Re-locate the car on the road after moving, then count progress.
  const after = nearestSample(car.x, car.y, car.sample);
  const wasOff = car.offTrack;
  car.sample = after.index;
  car.offTrack = after.dist > TRACK.width / 2 - 4;

  if (!car.offTrack) {
    // On the asphalt: progress is the step's displacement along the road.
    // Driving across the infield moves almost nothing along the road, and
    // off the asphalt the count stands still, so cutting a corner or running
    // wide can never gain or lose a lap the car did not drive.
    const dx = car.x - car.px;
    const dy = car.y - car.py;
    const tangent = TRACK.samples[after.index].angle;
    car.progress += dx * Math.cos(tangent) + dy * Math.sin(tangent);
    if (wasOff) {
      // Rejoining after an excursion: snap forward to the true road position.
      const trueProgress = (car.lap - 1) * TRACK.length + TRACK.samples[after.index].dist;
      if (trueProgress > car.progress) car.progress = trueProgress;
    }
  }
  car.px = car.x;
  car.py = car.y;

  // A lap is done when progress crosses a whole multiple of the track length.
  // Progress is negative behind the line, so the first lap is always lap 1.
  const lap = Math.max(1, Math.floor(car.progress / TRACK.length) + 1);
  if (lap !== car.lap) {
    const lapTime = raceTime - car.lapStart;
    car.lastLap = lapTime;
    if (car.bestLap === 0 || lapTime < car.bestLap) car.bestLap = lapTime;
    car.lap = lap;
    car.lapStart = raceTime;
  }
  return after;
}

/** Push overlapping cars apart so the field cannot drive through itself. */
export function resolveCarCollisions(cars) {
  for (let i = 0; i < cars.length; i++) {
    for (let j = i + 1; j < cars.length; j++) {
      const a = cars[i];
      const b = cars[j];
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const d = Math.hypot(dx, dy);
      const min = CAR_LENGTH * 0.82;
      if (d > 0.01 && d < min) {
        const push = (min - d) / 2;
        const nx = dx / d;
        const ny = dy / d;
        a.x -= nx * push;
        a.y -= ny * push;
        b.x += nx * push;
        b.y += ny * push;
        const swap = a.speed;
        a.speed = a.speed * 0.6 + b.speed * 0.25;
        b.speed = b.speed * 0.6 + swap * 0.25;
      }
    }
  }
}

/** A car's silhouette: rounded body, cabin, nose stripe, number roundel. */
export function drawCar(ctx, car) {
  ctx.save();
  ctx.translate(car.x, car.y);
  ctx.rotate(car.angle);
  // Shadow.
  ctx.fillStyle = 'rgba(20, 8, 30, 0.35)';
  roundRect(ctx, -CAR_LENGTH / 2 + 3, -CAR_WIDTH / 2 + 4, CAR_LENGTH, CAR_WIDTH, 8);
  ctx.fill();
  // Body.
  ctx.fillStyle = car.color;
  roundRect(ctx, -CAR_LENGTH / 2, -CAR_WIDTH / 2, CAR_LENGTH, CAR_WIDTH, 8);
  ctx.fill();
  // Nose stripe.
  ctx.fillStyle = car.stripe;
  ctx.fillRect(-2, -CAR_WIDTH / 2 + 2, 6, CAR_WIDTH - 4);
  // Cabin and windshield.
  ctx.fillStyle = 'rgba(16, 20, 34, 0.92)';
  roundRect(ctx, -8, -CAR_WIDTH / 2 + 4, 16, CAR_WIDTH - 8, 5);
  ctx.fill();
  ctx.fillStyle = 'rgba(150, 210, 255, 0.85)';
  ctx.fillRect(4, -CAR_WIDTH / 2 + 5, 4, CAR_WIDTH - 10);
  // Rear wing.
  ctx.fillStyle = 'rgba(16, 20, 34, 0.9)';
  ctx.fillRect(-CAR_LENGTH / 2 - 2, -CAR_WIDTH / 2, 4, CAR_WIDTH);
  // Headlights.
  ctx.fillStyle = '#fff7c0';
  ctx.fillRect(CAR_LENGTH / 2 - 2, -CAR_WIDTH / 2 + 3, 2, 4);
  ctx.fillRect(CAR_LENGTH / 2 - 2, CAR_WIDTH / 2 - 7, 2, 4);
  ctx.restore();
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}
