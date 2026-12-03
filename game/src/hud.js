// hud.js — the interface, drawn on the canvas so it stays off the road: the top
// bar (lap, position, times), the big speed readout, the start lights, the title
// screen and the results. Nothing here covers the asphalt.

import { TRACK } from './track.js';

function fmtTime(t) {
  if (!t || t <= 0) return '--:--.---';
  const m = Math.floor(t / 60);
  const s = Math.floor(t % 60);
  const ms = Math.floor((t * 1000) % 1000);
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}.${String(ms).padStart(3, '0')}`;
}

function panel(ctx, x, y, w, h) {
  ctx.fillStyle = 'rgba(12, 10, 24, 0.72)';
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, 12);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.16)';
  ctx.lineWidth = 1;
  ctx.stroke();
}

function text(ctx, str, x, y, size, color, align = 'left', bold = true) {
  ctx.font = `${bold ? '700' : '400'} ${size}px "Trebuchet MS", Verdana, sans-serif`;
  ctx.fillStyle = color;
  ctx.textAlign = align;
  ctx.textBaseline = 'middle';
  ctx.fillText(str, x, y);
}

/** Rank of every car by progress, best first. */
export function rankCars(cars) {
  return [...cars].sort((a, b) => b.progress - a.progress);
}

/** The top bar: lap, position, race time, best and last lap. */
export function drawHud(ctx, state, viewW) {
  const player = state.cars.find((c) => c.isPlayer);
  const rank = rankCars(state.cars).indexOf(player) + 1;
  const kmh = Math.round(Math.abs(player.speed) * 0.45);

  // Top-left: lap and position.
  panel(ctx, 14, 12, 250, 64);
  text(ctx, `LAP ${Math.min(player.lap, state.totalLaps)}/${state.totalLaps}`, 30, 34, 24, '#ffd23c');
  text(ctx, `POS ${rank}/4`, 150, 34, 24, rank === 1 ? '#7dffa8' : '#ffffff');
  text(ctx, fmtTime(state.raceTime), 30, 60, 15, '#cfc8e8', 'left', false);

  // Top-right: best and last lap.
  panel(ctx, viewW - 264, 12, 250, 64);
  text(ctx, 'BEST', viewW - 248, 30, 13, '#9d94c4');
  text(ctx, fmtTime(player.bestLap), viewW - 248, 52, 18, '#ffffff');
  text(ctx, 'LAST', viewW - 140, 30, 13, '#9d94c4');
  text(ctx, fmtTime(player.lastLap), viewW - 140, 52, 18, '#ffffff');

  // Bottom-left: speed.
  panel(ctx, 14, state.viewH - 86, 190, 72);
  text(ctx, String(kmh), 30, state.viewH - 56, 44, '#ffffff');
  text(ctx, 'km/h', 118, state.viewH - 42, 16, '#ffd23c');
  const speed01 = Math.min(1, Math.abs(player.speed) / 620);
  ctx.fillStyle = 'rgba(255,255,255,0.18)';
  ctx.fillRect(30, state.viewH - 30, 158, 6);
  ctx.fillStyle = speed01 > 0.85 ? '#ff5d73' : '#ffd23c';
  ctx.fillRect(30, state.viewH - 30, 158 * speed01, 6);

  // Off-track warning.
  if (player.offTrack && state.mode === 'racing') {
    text(ctx, 'GRAVEL — SLOW!', state.viewW / 2, state.viewH - 110, 22, '#ffb03c', 'center');
  }
}

/** Three red lights, then green: the start of the race. */
export function drawCountdown(ctx, state) {
  const cx = state.viewW / 2;
  const cy = state.viewH * 0.32;
  panel(ctx, cx - 150, cy - 46, 300, 92);
  for (let i = 0; i < 3; i++) {
    const lit = state.lights > i;
    const gx = cx - 84 + i * 84;
    ctx.beginPath();
    ctx.arc(gx, cy, 26, 0, Math.PI * 2);
    ctx.fillStyle = lit ? '#ff2e47' : 'rgba(255,255,255,0.14)';
    ctx.fill();
    if (lit) {
      ctx.fillStyle = 'rgba(255,46,71,0.35)';
      ctx.beginPath();
      ctx.arc(gx, cy, 33, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  if (state.lights >= 3) {
    text(ctx, 'GO!', cx, cy + 78, 44, '#7dffa8', 'center');
  }
}

/** Title screen over the track: name, what to do, and how to drive. */
export function drawTitle(ctx, state) {
  const cx = state.viewW / 2;
  const cy = state.viewH / 2;
  ctx.fillStyle = 'rgba(10, 6, 24, 0.45)';
  ctx.fillRect(0, 0, state.viewW, state.viewH);
  text(ctx, 'SENJA CIRCUIT', cx, cy - 120, 64, '#ffd23c', 'center');
  text(ctx, 'a sunset race on the coast — 3 laps, 4 cars, 1 loop of trouble', cx, cy - 72, 20, '#ffffff', 'center', false);
  panel(ctx, cx - 260, cy - 38, 520, 118);
  text(ctx, 'DRIVE', cx - 240, cy - 8, 15, '#9d94c4');
  text(ctx, 'Arrow keys or WASD — Up to accelerate, Down to brake and reverse', cx - 240, cy + 16, 17, '#ffffff', 'left', false);
  text(ctx, 'M — mute the engine · R — race again after the finish', cx - 240, cy + 44, 17, '#ffffff', 'left', false);
  text(ctx, 'Stay on the asphalt: gravel slows you down, corners reward braking early.', cx, cy + 108, 16, '#ffd9a0', 'center', false);
  const pulse = 0.65 + 0.35 * Math.sin(state.time * 3);
  ctx.globalAlpha = pulse;
  text(ctx, 'CLICK OR PRESS ENTER TO START', cx, cy + 158, 22, '#7dffa8', 'center');
  ctx.globalAlpha = 1;
  text(ctx, 'You are the orange car, starting last. Kirana, Bimo and Sinta are ahead of you.', cx, cy + 196, 15, '#cfc8e8', 'center', false);
}

/** Results after the finish: the field in order, with times. */
export function drawResults(ctx, state) {
  const cx = state.viewW / 2;
  const cy = state.viewH / 2;
  const ranked = rankCars(state.cars);
  ctx.fillStyle = 'rgba(10, 6, 24, 0.55)';
  ctx.fillRect(0, 0, state.viewW, state.viewH);
  panel(ctx, cx - 280, cy - 190, 560, 380);
  text(ctx, 'FINISH', cx, cy - 152, 40, '#ffd23c', 'center');
  const player = state.cars.find((c) => c.isPlayer);
  const pos = ranked.indexOf(player) + 1;
  text(ctx, pos === 1 ? 'You won the sunset!' : `You finished ${pos}${pos === 2 ? 'nd' : pos === 3 ? 'rd' : 'th'} of 4`, cx, cy - 108, 20, '#ffffff', 'center', false);
  ranked.forEach((car, i) => {
    const y = cy - 58 + i * 44;
    ctx.fillStyle = car.color;
    ctx.beginPath();
    ctx.arc(cx - 220, y, 10, 0, Math.PI * 2);
    ctx.fill();
    text(ctx, `${i + 1}. ${car.name}`, cx - 200, y, 20, '#ffffff');
    text(ctx, car.finished ? fmtTime(car.finishTime) : '—', cx + 220, y, 18, '#cfc8e8', 'right', false);
  });
  text(ctx, `Your best lap ${fmtTime(player.bestLap)}`, cx, cy + 128, 17, '#ffd9a0', 'center', false);
  const pulse = 0.65 + 0.35 * Math.sin(state.time * 3);
  ctx.globalAlpha = pulse;
  text(ctx, 'PRESS R OR CLICK TO RACE AGAIN', cx, cy + 162, 18, '#7dffa8', 'center');
  ctx.globalAlpha = 1;
}

export { fmtTime };
