// ai.js — the three rivals: each one steers at a point up the road and picks a speed
// for the bend ahead, with its own line offset, skill and nerve. A rival that has
// fallen behind gets a small helping hand, and one that has pulled away gets a small
// weight, so the field stays close for a whole race.

import { TRACK, curvatureAhead } from './track.js';
import { createCar } from './car.js';

const RIVALS = [
  { name: 'Kirana', color: '#00b4a2', stripe: '#e8fff8', tune: { top: 0.985, accel: 1.0, grip: 1.0 }, offset: -30, nerve: 0.92 },
  { name: 'Bimo', color: '#7c5cff', stripe: '#efe9ff', tune: { top: 0.955, accel: 0.98, grip: 1.0 }, offset: 28, nerve: 0.85 },
  { name: 'Sinta', color: '#ffc93c', stripe: '#5b3b00', tune: { top: 0.925, accel: 0.96, grip: 1.0 }, offset: 0, nerve: 0.78 },
];

/** Build the three rivals, each with its own line offset and nerve. */
export function createRivals() {
  return RIVALS.map((spec) => {
    const car = createCar({ name: spec.name, color: spec.color, stripe: spec.stripe, tune: spec.tune });
    car.ai = { offset: spec.offset, nerve: spec.nerve };
    return car;
  });
}

/**
 * One rival's drive for this step: steer at a point ahead on its own line, brake
 * for the bend coming up, and ease off when it is too close to the car in front.
 */
export function rivalDrive(car, dt, playerProgress, cars) {
  // The racing line is read off the car's own nearest sample, never off its
  // lap count: a rival that runs wide still aims at the road ahead of where
  // it actually is, so it drives back to the asphalt instead of chasing a
  // progress number that an excursion may have bent.
  const n = TRACK.samples.length;
  const sampleGap = Math.round((150 + Math.abs(car.speed) * 0.28) / 9); // ~9 px per sample
  const target = TRACK.samples[(car.sample + sampleGap) % n];
  const dist = car.progress;

  // Its own line: the centreline pushed sideways by its offset.
  const nx = -Math.sin(target.angle);
  const ny = Math.cos(target.angle);
  const tx = target.x + nx * car.ai.offset;
  const ty = target.y + ny * car.ai.offset;

  // Steer toward the target point.
  const want = Math.atan2(ty - car.y, tx - car.x);
  let diff = want - car.angle;
  while (diff > Math.PI) diff -= 2 * Math.PI;
  while (diff < -Math.PI) diff += 2 * Math.PI;
  const steer = Math.max(-1, Math.min(1, diff * 2.4));

  // Speed for the bend ahead: tight bends want a slower entry, straights want
  // full speed. The floor keeps the field quick through the corners.
  const bend = Math.abs(curvatureAhead(dist, 170));
  const bendSpeed = 620 / (1 + bend * 420);
  let targetSpeed = Math.min(car.topSpeed, Math.max(300, bendSpeed * car.ai.nerve + 60));

  // Rubber band: a rival far ahead of the player eases off, one far behind
  // pushes on, so the field stays close for a whole race.
  const gap = playerProgress - car.progress;
  if (gap > 400) targetSpeed *= 1.08;
  else if (gap < -400) targetSpeed *= 0.92;

  // Do not rear-end the car ahead: if the car in front is close and slower, lift.
  for (const other of cars) {
    if (other === car) continue;
    const ahead = other.progress - car.progress;
    if (ahead > 0 && ahead < 90) {
      const dx = other.x - car.x;
      const dy = other.y - car.y;
      if (Math.hypot(dx, dy) < 70 && other.speed < car.speed) targetSpeed = Math.min(targetSpeed, other.speed + 20);
    }
  }

  const throttle = car.speed < targetSpeed ? 1 : 0;
  const brake = car.speed > targetSpeed + 30 ? 1 : 0;
  return { throttle, brake, steer };
}

/** Player drive from the keyboard: throttle, brake/reverse, steer. */
export function playerDrive(input) {
  const up = input.down('ArrowUp') || input.down('KeyW');
  const down = input.down('ArrowDown') || input.down('KeyS');
  const left = input.down('ArrowLeft') || input.down('KeyA');
  const right = input.down('ArrowRight') || input.down('KeyD');
  return {
    throttle: up ? 1 : 0,
    brake: down ? 1 : 0,
    steer: (left ? -1 : 0) + (right ? 1 : 0),
  };
}
