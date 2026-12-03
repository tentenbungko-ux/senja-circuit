// main.js — Senja Circuit's spine: the game loop, the race state machine
// (title → countdown → racing → finished), the camera, and the screenshot
// poses (?shot=start|race|finish) that freeze a moment for the camera.

import { TRACK } from './track.js';
import { createCar, placeOnGrid, stepCar, resolveCarCollisions } from './car.js';
import { createRivals, rivalDrive, playerDrive } from './ai.js';
import { createInput } from './input.js';
import { createAudio } from './audio.js';
import { createFx } from './fx.js';
import { createCamera, drawWorld, drawMinimap } from './render.js';
import { drawHud, drawCountdown, drawTitle, drawResults, rankCars } from './hud.js';

const TOTAL_LAPS = 3;

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const statusEl = document.getElementById('status');
const input = createInput(canvas);
const audio = createAudio();
const fx = createFx();

const state = {
  mode: 'title',
  time: 0,
  raceTime: 0,
  totalLaps: TOTAL_LAPS,
  cars: [],
  camera: null,
  viewW: 1280,
  viewH: 720,
  lights: 0,
  countdownT: 0,
  lastBeep: -1,
  resultsShownAt: 0,
  frozen: false, // a ?shot= pose never advances on its own
  fx,
};

/** Fresh field: the player last on the grid, rivals ahead. */
function resetRace() {
  const player = createCar({ name: 'You', color: '#ff6b35', stripe: '#fff3e0', isPlayer: true });
  const rivals = createRivals();
  state.cars = [player, ...rivals];
  placeOnGrid(player, 3);
  placeOnGrid(rivals[0], 0);
  placeOnGrid(rivals[1], 1);
  placeOnGrid(rivals[2], 2);
  for (const car of state.cars) {
    car.lapStart = 0;
    car.lastLap = 0;
    car.bestLap = 0;
    car.finishTime = 0;
  }
  state.raceTime = 0;
  state.lights = 0;
  state.countdownT = 0;
  state.lastBeep = -1;
  state.resultsShownAt = 0;
}

/** The player is the orange car. */
function player() {
  return state.cars.find((c) => c.isPlayer);
}

function resize() {
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  state.viewW = window.innerWidth;
  state.viewH = window.innerHeight;
  canvas.width = Math.round(state.viewW * dpr);
  canvas.height = Math.round(state.viewH * dpr);
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  if (state.camera) state.camera.resize(state.viewW, state.viewH);
  else state.camera = createCamera(state.viewW, state.viewH);
}

function startCountdown() {
  resetRace();
  state.mode = 'countdown';
  audio.ensure();
}

function startRace() {
  state.mode = 'racing';
}

/** Finish bookkeeping for a car that just crossed the line on its last lap. */
function checkFinish(car) {
  if (!car.finished && car.lap > TOTAL_LAPS) {
    car.finished = true;
    car.finishTime = state.raceTime;
    if (car.isPlayer) audio.fanfare();
    if (state.cars.every((c) => c.finished)) {
      state.mode = 'finished';
      state.resultsShownAt = state.time;
    }
  }
}

function step(dt) {
  state.time += dt;
  if (state.mode === 'racing') {
    state.raceTime += dt;
    const p = player();
    stepCar(p, playerDrive(input), dt, state.raceTime);
    for (const car of state.cars) {
      if (car.isPlayer) continue;
      stepCar(car, rivalDrive(car, dt, p.progress, state.cars), dt, state.raceTime);
    }
    resolveCarCollisions(state.cars);
    for (const car of state.cars) checkFinish(car);

    // Effects: sparks and skid lines while drifting, dust on gravel.
    for (const car of state.cars) {
      if (car.drifting) {
        const bx = car.x - Math.cos(car.angle) * 18;
        const by = car.y - Math.sin(car.angle) * 18;
        fx.addSpark(bx, by, car.angle);
        fx.addSkid(
          bx - Math.sin(car.angle) * 8, by + Math.cos(car.angle) * 8,
          bx - Math.sin(car.angle) * 8 - Math.cos(car.angle) * car.speed * dt,
          by + Math.cos(car.angle) * 8 - Math.sin(car.angle) * car.speed * dt,
        );
      }
      if (car.offTrack && Math.abs(car.speed) > 120 && Math.random() < 0.5) {
        fx.addDust(car.x - Math.cos(car.angle) * 16, car.y - Math.sin(car.angle) * 16);
      }
    }
    fx.update(dt);
    audio.engine(Math.min(1, Math.abs(p.speed) / 620), p.drifting, true);
    state.camera.follow(p.x, p.y, dt);
  } else if (state.mode === 'countdown') {
    state.countdownT += dt;
    const stepIndex = Math.floor(state.countdownT / 0.7);
    if (stepIndex !== state.lastBeep && stepIndex <= 3) {
      state.lastBeep = stepIndex;
      state.lights = Math.min(3, stepIndex + 1); // a light with every beep
      audio.beep(stepIndex === 3);
      if (stepIndex === 3) startRace();
    }
    // Rivals hold the line, engines idling.
    audio.engine(0.06, false, false);
    state.camera.follow(player().x, player().y, dt);
  } else if (state.mode === 'title') {
    // Slow drift over the whole circuit while the title is up.
    const t = state.time * 0.02;
    state.camera.x = 1200 + Math.sin(t) * 260;
    state.camera.y = 800 + Math.cos(t * 0.8) * 160;
    audio.engine(0, false, false);
  } else if (state.mode === 'finished') {
    fx.update(dt);
    audio.engine(0, false, false);
  }
}

function render() {
  ctx.clearRect(0, 0, state.viewW, state.viewH);
  drawWorld(ctx, state, state.camera);

  if (state.mode === 'title') {
    drawTitle(ctx, state);
  } else {
    drawHud(ctx, state, state.viewW);
    // Minimap, bottom-right, clear of the road.
    drawMinimap(ctx, state, state.viewW - 224, state.viewH - 156, 210, 142);
    if (state.mode === 'countdown') drawCountdown(ctx, state);
    if (state.mode === 'finished') drawResults(ctx, state);
  }

  // Screen-reader status, updated rarely.
  const p = player();
  if (p) {
    const rank = rankCars(state.cars).indexOf(p) + 1;
    const line = `Senja Circuit, lap ${Math.min(p.lap, TOTAL_LAPS)} of ${TOTAL_LAPS}, position ${rank} of 4, ${Math.round(Math.abs(p.speed) * 0.45)} kilometres per hour.`;
    if (statusEl.textContent !== line) statusEl.textContent = line;
  }
}

let last = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  if (!state.frozen) step(dt);
  render();
  requestAnimationFrame(frame);
}

function handleMenus() {
  if (input.pressed('KeyM')) {
    audio.ensure();
    audio.toggleMute();
  }
  if (state.mode === 'title') {
    if (input.pressed('Enter') || input.consumeClick()) {
      audio.ensure();
      startCountdown();
    }
  } else if (state.mode === 'finished') {
    if (input.pressed('KeyR') || input.consumeClick()) {
      audio.ensure();
      startCountdown();
    }
  } else if (state.mode === 'racing' || state.mode === 'countdown') {
    if (input.pressed('KeyR')) startCountdown();
  }
}

/**
 * Screenshot poses, for the entry's own screenshots: ?shot=start puts the cars
 * on the grid under green lights; ?shot=race freezes a mid-race drift in the
 * S-curves with the rivals close; ?shot=finish freezes the player crossing the
 * line on the last lap. The pose never advances: the frame is stable.
 */
function applyShot(shot) {
  resetRace();
  const p = player();
  const [r1, r2, r3] = state.cars.slice(1);
  if (shot === 'start') {
    state.mode = 'racing';
    state.raceTime = 2.1;
    p.speed = 150;
    r1.speed = 170; r2.speed = 150; r3.speed = 130;
    state.camera.follow(p.x, p.y, 1);
  } else if (shot === 'race') {
    // Lap 2, S-curves: the player mid-drift, Kirana alongside, Bimo just ahead.
    state.mode = 'racing';
    state.raceTime = 74.6;
    const mid = TRACK.samples[Math.floor(TRACK.samples.length * 0.42)];
    const place = (car, along, side) => {
      const s = TRACK.samples[(Math.floor(TRACK.samples.length * 0.42) + along) % TRACK.samples.length];
      const nx = -Math.sin(s.angle);
      const ny = Math.cos(s.angle);
      car.x = s.x + nx * side;
      car.y = s.y + ny * side;
      car.angle = s.angle + (side === 0 ? 0.22 : 0);
      car.sample = (Math.floor(TRACK.samples.length * 0.42) + along) % TRACK.samples.length;
      car.lap = 2;
      car.progress = TRACK.length + s.dist;
      car.speed = 430;
      car.drifting = car.isPlayer;
    };
    place(p, 0, 0);
    place(r1, 26, -34);
    place(r2, -30, 30);
    place(r3, -95, -10);
    p.lapStart = 38.2;
    p.bestLap = 36.4;
    p.lastLap = 38.2;
    // A skid trail that follows the road behind the player, two wheel lines,
    // and a burst of sparks at the rear wheels: the drift, frozen mid-corner.
    const baseIdx = Math.floor(TRACK.samples.length * 0.42);
    for (let i = 0; i < 22; i++) {
      const s = TRACK.samples[(baseIdx - i * 2 + TRACK.samples.length * 2) % TRACK.samples.length];
      const nx = -Math.sin(s.angle);
      const ny = Math.cos(s.angle);
      const s2 = TRACK.samples[(baseIdx - (i + 1) * 2 + TRACK.samples.length * 2) % TRACK.samples.length];
      fx.addSkid(s.x + nx * 8, s.y + ny * 8, s2.x + nx * 8, s2.y + ny * 8);
      fx.addSkid(s.x - nx * 8, s.y - ny * 8, s2.x - nx * 8, s2.y - ny * 8);
    }
    for (let i = 0; i < 14; i++) {
      fx.addSpark(p.x - Math.cos(p.angle) * (16 + i * 4), p.y - Math.sin(p.angle) * (16 + i * 4), p.angle, 2.2);
    }
    state.camera.follow(p.x, p.y, 1);
  } else if (shot === 'finish') {
    // Last lap: the player takes the chequered flag, rivals a breath behind.
    state.mode = 'racing';
    state.raceTime = 118.9;
    const place = (car, back, side, lap) => {
      const s = TRACK.samples[(TRACK.samples.length - back) % TRACK.samples.length];
      const nx = -Math.sin(s.angle);
      const ny = Math.cos(s.angle);
      car.x = s.x + nx * side;
      car.y = s.y + ny * side;
      car.angle = s.angle;
      car.sample = (TRACK.samples.length - back) % TRACK.samples.length;
      car.lap = lap;
      car.progress = (lap - 1) * TRACK.length + s.dist;
      car.speed = 560;
    };
    place(p, 4, -8, 3);
    place(r1, 26, 22, 3);
    place(r2, 52, -26, 3);
    place(r3, 90, 14, 3);
    p.lapStart = 82.1;
    p.bestLap = 35.8;
    p.lastLap = 36.9;
    state.camera.follow(p.x, p.y, 1);
  }
  state.frozen = true;
  render();
}

window.addEventListener('resize', resize);
window.addEventListener('keydown', (e) => {
  if (e.code === 'Enter' && state.mode === 'title') audio.ensure();
});

// Main loop also polls the menus every frame (pressed() is edge-triggered).
const menuPoll = setInterval(handleMenus, 16);

resize();
resetRace();
// Debug handle for playtests: the live state and the track, nothing else.
window.__senja = { state, TRACK };
const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
if (shot === 'start' || shot === 'race' || shot === 'finish') {
  applyShot(shot);
} else {
  requestAnimationFrame(frame);
}
