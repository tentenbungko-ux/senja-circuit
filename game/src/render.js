// render.js — everything the eye sees: the sunset coast (sea, beach, palms, grass),
// the asphalt with its curbs and checkered start line, the cars, the effects, and
// the minimap. One camera follows the player; the whole track almost fits the
// screen, so the circuit's shape reads at a glance.

import { TRACK, WORLD_W, WORLD_H } from './track.js';
import { drawCar } from './car.js';

// Fixed decoration, placed once so the world never changes between runs.
const PALMS = [];
const BUSHES = [];
const UMBRELLAS = [];
(function scatterDecor() {
  // A small seeded shuffle so the palms land in the same spots every load.
  let seed = 20261203;
  const rnd = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };
  const onTrack = (x, y) => {
    for (let i = 0; i < TRACK.samples.length; i += 6) {
      const s = TRACK.samples[i];
      if (Math.hypot(s.x - x, s.y - y) < TRACK.width / 2 + 55) return true;
    }
    return false;
  };
  for (let i = 0; i < 90; i++) {
    const x = 60 + rnd() * (WORLD_W - 120);
    const y = 60 + rnd() * (WORLD_H - 120);
    if (x > 2080) continue; // the sea keeps the east edge
    if (onTrack(x, y)) continue;
    if (rnd() < 0.45) PALMS.push({ x, y, r: 15 + rnd() * 9, lean: (rnd() - 0.5) * 0.5 });
    else BUSHES.push({ x, y, r: 9 + rnd() * 12 });
  }
  // Beach umbrellas in a row on the sand between the loop and the sea.
  for (let i = 0; i < 5; i++) {
    UMBRELLAS.push({ x: i % 2 === 0 ? 2110 : 2070, y: 240 + i * 240, hue: ['#ff5d73', '#ffd23c', '#37c6e0', '#ff8a3c', '#b07cff'][i] });
  }
})();

/** The camera: follows a point, zoomed so most of the track is on screen. */
export function createCamera(viewW, viewH) {
  return {
    x: WORLD_W / 2, y: WORLD_H / 2,
    scale: Math.min(viewW / 1950, viewH / 1280),
    viewW, viewH,
    follow(px, py, dt) {
      const k = 1 - Math.pow(0.0015, dt); // smooth chase
      this.x += (px - this.x) * k;
      this.y += (py - this.y) * k;
      const vw = this.viewW / this.scale / 2;
      const vh = this.viewH / this.scale / 2;
      this.x = Math.max(vw, Math.min(WORLD_W - vw, this.x));
      this.y = Math.max(vh, Math.min(WORLD_H - vh, this.y));
    },
    resize(viewW, viewH) {
      this.viewW = viewW;
      this.viewH = viewH;
      this.scale = Math.min(viewW / 1950, viewH / 1280);
    },
  };
}

function drawSeaAndSand(ctx, time) {
  // Sea: deep blue to teal, with slow wave lines rolling in. It starts east
  // of the loop's far edge (x 2140), so no asphalt ever sits in the water.
  const sea = ctx.createLinearGradient(2140, 0, WORLD_W, 0);
  sea.addColorStop(0, '#1b6f8f');
  sea.addColorStop(1, '#0e4a6e');
  ctx.fillStyle = sea;
  ctx.fillRect(2140, 0, WORLD_W - 2140, WORLD_H);
  ctx.strokeStyle = 'rgba(255,255,255,0.28)';
  ctx.lineWidth = 2;
  for (let i = 0; i < 7; i++) {
    const y = ((i * 240 + time * 26) % (WORLD_H + 120)) - 60;
    ctx.beginPath();
    for (let x = 2150; x <= WORLD_W; x += 24) {
      const yy = y + Math.sin(x * 0.02 + time * 1.4 + i) * 7;
      if (x === 2150) ctx.moveTo(x, yy); else ctx.lineTo(x, yy);
    }
    ctx.stroke();
  }
  // Wet sand strip where the sea meets the beach.
  ctx.fillStyle = '#e8c98f';
  ctx.fillRect(2080, 0, 60, WORLD_H);
  ctx.fillStyle = 'rgba(255,255,255,0.5)';
  for (let i = 0; i < 12; i++) {
    const y = ((i * 150 + time * 30) % (WORLD_H + 80)) - 40;
    ctx.fillRect(2076, y, 10, 26);
  }
}

function drawGround(ctx) {
  // Sunset ground: warm sand fading into dry grass toward the west.
  const g = ctx.createLinearGradient(0, 0, WORLD_W, 0);
  g.addColorStop(0, '#c98f4e');
  g.addColorStop(0.45, '#d9a860');
  g.addColorStop(0.8, '#e3bd7d');
  g.addColorStop(1, '#eccf96');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, WORLD_W, WORLD_H);
  // Grass infield patches, soft and low contrast so the road stays the star.
  ctx.fillStyle = 'rgba(122, 158, 74, 0.35)';
  for (const b of BUSHES) {
    ctx.beginPath();
    ctx.arc(b.x, b.y, b.r * 2.1, 0, Math.PI * 2);
    ctx.fill();
  }
  // Low sun glow in the west, painted onto the ground.
  const sun = ctx.createRadialGradient(150, 700, 40, 150, 700, 900);
  sun.addColorStop(0, 'rgba(255, 176, 92, 0.30)');
  sun.addColorStop(1, 'rgba(255, 176, 92, 0)');
  ctx.fillStyle = sun;
  ctx.fillRect(0, 0, 1100, WORLD_H);
}

function drawTrack(ctx) {
  const s = TRACK.samples;
  const n = s.length;
  const half = TRACK.width / 2;

  // Asphalt: one thick stroke along the centreline.
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(s[0].x, s[0].y);
  for (let i = 1; i <= n; i++) ctx.lineTo(s[i % n].x, s[i % n].y);
  ctx.strokeStyle = '#33313d';
  ctx.lineWidth = TRACK.width;
  ctx.stroke();
  // Gravel shoulder just outside the asphalt.
  ctx.strokeStyle = '#b99a68';
  ctx.lineWidth = TRACK.width + 26;
  ctx.globalAlpha = 0.55;
  ctx.stroke();
  ctx.globalAlpha = 1;
  ctx.strokeStyle = '#33313d';
  ctx.lineWidth = TRACK.width;
  ctx.stroke();

  // Edge lines.
  for (const side of [-1, 1]) {
    ctx.beginPath();
    for (let i = 0; i <= n; i++) {
      const p = s[i % n];
      const nx = -Math.sin(p.angle) * side;
      const ny = Math.cos(p.angle) * side;
      const x = p.x + nx * (half - 5);
      const y = p.y + ny * (half - 5);
      if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    }
    ctx.strokeStyle = 'rgba(255,255,255,0.75)';
    ctx.lineWidth = 3;
    ctx.stroke();
  }

  // Centre dashes.
  ctx.setLineDash([26, 34]);
  ctx.beginPath();
  ctx.moveTo(s[0].x, s[0].y);
  for (let i = 1; i <= n; i++) ctx.lineTo(s[i % n].x, s[i % n].y);
  ctx.strokeStyle = 'rgba(255, 214, 90, 0.85)';
  ctx.lineWidth = 4;
  ctx.stroke();
  ctx.setLineDash([]);

  // Red/white curbs on the tight corners: where the road bends hardest.
  for (let i = 0; i < n; i += 2) {
    const a = s[i];
    const b = s[(i + 8) % n];
    let turn = b.angle - a.angle;
    while (turn > Math.PI) turn -= 2 * Math.PI;
    while (turn < -Math.PI) turn += 2 * Math.PI;
    if (Math.abs(turn) < 0.055) continue;
    const side = turn > 0 ? 1 : -1; // curbs on the outside of the bend
    const nx = -Math.sin(a.angle) * side;
    const ny = Math.cos(a.angle) * side;
    // Each block is turned to sit square on the road, so the curb reads as a
    // line of blocks instead of a scatter of squares.
    ctx.save();
    ctx.translate(a.x + nx * (half - 2), a.y + ny * (half - 2));
    ctx.rotate(a.angle);
    ctx.fillStyle = (Math.floor(i / 2) % 2 === 0) ? '#e23b3b' : '#f5f0e6';
    ctx.fillRect(-4, -4, 8, 8);
    ctx.restore();
  }

  // Checkered start/finish line across the road at sample 0.
  const p0 = s[0];
  const nx = -Math.sin(p0.angle);
  const ny = Math.cos(p0.angle);
  const cell = 9;
  for (let row = -1; row <= 1; row++) {
    for (let col = 0; col < Math.floor(TRACK.width / cell); col++) {
      const off = -half + col * cell;
      const along = row * cell;
      ctx.fillStyle = (row + col) % 2 === 0 ? '#111' : '#f8f8f8';
      ctx.fillRect(
        p0.x + nx * off + Math.cos(p0.angle) * along - cell / 2,
        p0.y + ny * off + Math.sin(p0.angle) * along - cell / 2,
        cell, cell,
      );
    }
  }
}

function drawPalmsAndProps(ctx, time) {
  // Bushes.
  for (const b of BUSHES) {
    ctx.fillStyle = '#5d7d33';
    ctx.beginPath();
    ctx.arc(b.x, b.y, b.r, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#6f9440';
    ctx.beginPath();
    ctx.arc(b.x - b.r * 0.3, b.y - b.r * 0.3, b.r * 0.6, 0, Math.PI * 2);
    ctx.fill();
  }
  // Palm trees: trunk, then five fronds that sway a little.
  for (const p of PALMS) {
    const sway = Math.sin(time * 0.9 + p.x * 0.01) * 0.06;
    ctx.strokeStyle = '#7a5230';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(p.x, p.y);
    ctx.lineTo(p.x + Math.sin(p.lean) * 14, p.y - 26);
    ctx.stroke();
    const topX = p.x + Math.sin(p.lean) * 14;
    const topY = p.y - 26;
    ctx.strokeStyle = '#3f7a34';
    ctx.lineWidth = 4;
    for (let f = 0; f < 5; f++) {
      const a = (f / 5) * Math.PI * 2 + sway;
      ctx.beginPath();
      ctx.moveTo(topX, topY);
      ctx.quadraticCurveTo(
        topX + Math.cos(a) * p.r * 0.7, topY + Math.sin(a) * p.r * 0.7 - 4,
        topX + Math.cos(a) * p.r, topY + Math.sin(a) * p.r + 5,
      );
      ctx.stroke();
    }
    ctx.fillStyle = '#5b3d20';
    ctx.beginPath();
    ctx.arc(topX, topY, 3, 0, Math.PI * 2);
    ctx.fill();
  }
  // Beach umbrellas and a sun lounger or two.
  for (const u of UMBRELLAS) {
    ctx.strokeStyle = '#8a6b45';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(u.x, u.y);
    ctx.lineTo(u.x, u.y - 26);
    ctx.stroke();
    ctx.fillStyle = u.hue;
    ctx.beginPath();
    ctx.moveTo(u.x, u.y - 26);
    ctx.arc(u.x, u.y - 26, 24, Math.PI, 0);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.55)';
    ctx.beginPath();
    ctx.moveTo(u.x, u.y - 26);
    ctx.arc(u.x, u.y - 26, 24, Math.PI * 1.25, Math.PI * 1.75);
    ctx.closePath();
    ctx.fill();
  }
}

/** The whole world, in world coordinates, under the camera transform. */
export function drawWorld(ctx, state, camera) {
  const time = state.time;
  ctx.save();
  ctx.translate(camera.viewW / 2, camera.viewH / 2);
  ctx.scale(camera.scale, camera.scale);
  ctx.translate(-camera.x, -camera.y);

  drawGround(ctx); // the sand and grass first, so the sea paints over them
  drawSeaAndSand(ctx, time);
  drawTrack(ctx);
  state.fx.draw(ctx); // skid lines and dust lie on the road, under the cars
  for (const car of state.cars) drawCar(ctx, car);
  drawPalmsAndProps(ctx, time);
  ctx.restore();
}

/** Minimap: the whole circuit as a thin line, with one dot per car. */
export function drawMinimap(ctx, state, x, y, w, h) {
  const pad = 8;
  const scale = Math.min((w - pad * 2) / WORLD_W, (h - pad * 2) / WORLD_H);
  const ox = x + (w - WORLD_W * scale) / 2;
  const oy = y + (h - WORLD_H * scale) / 2;
  ctx.save();
  ctx.fillStyle = 'rgba(12, 10, 24, 0.72)';
  roundRectPath(ctx, x, y, w, h, 10);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.25)';
  ctx.lineWidth = 1;
  ctx.stroke();
  ctx.beginPath();
  for (let i = 0; i <= TRACK.samples.length; i++) {
    const s = TRACK.samples[i % TRACK.samples.length];
    const px = ox + s.x * scale;
    const py = oy + s.y * scale;
    if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
  }
  ctx.strokeStyle = '#e8e2d4';
  ctx.lineWidth = 2.5;
  ctx.stroke();
  // Start line tick.
  const s0 = TRACK.samples[0];
  ctx.fillStyle = '#fff';
  ctx.fillRect(ox + s0.x * scale - 3, oy + s0.y * scale - 3, 6, 6);
  for (const car of state.cars) {
    ctx.fillStyle = car.color;
    ctx.beginPath();
    ctx.arc(ox + car.x * scale, oy + car.y * scale, car.isPlayer ? 5 : 4, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(0,0,0,0.6)';
    ctx.lineWidth = 1;
    ctx.stroke();
  }
  ctx.restore();
}

function roundRectPath(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}
