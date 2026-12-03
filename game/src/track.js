// track.js — Senja Circuit's shape: a closed loop of asphalt drawn as a Catmull-Rom
// spline through hand-placed control points, sampled into a dense centreline.
// The world is 2400 x 1600 px. The sea runs down the east edge; the start straight
// runs up the west side; a hairpin crowns the north, S-curves cut the middle, and a
// near-full loop curls around the south-east before the long straight home.

export const WORLD_W = 2400;
export const WORLD_H = 1600;
export const TRACK_WIDTH = 120;

// Control points, in driving order. The start/finish line sits on the west straight
// at control point 0, cars heading north (-y).
const CONTROL_POINTS = [
  [480, 1320], // 0 start/finish, heading north
  [462, 920],
  [470, 520],
  [620, 330], // hairpin entry
  [900, 300], // hairpin crown
  [1120, 420], // hairpin exit
  [1180, 700], // S-curve dip
  [980, 880], // S left
  [1250, 1020], // S right
  [1560, 980], // loop approach
  [1800, 900], // loop top
  [2050, 1080], // loop east, beside the sea
  [1980, 1380], // loop south
  [1680, 1430], // loop west
  [1450, 1280], // loop exit
  [1100, 1400], // south straight
  [480, 1400], // south straight, home — square with the start straight, so the
  // grid sits on asphalt and the start line's tangent points straight north
];

/** One Catmull-Rom segment between p1 and p2, with p0 and p3 as neighbours. */
function catmullRom(p0, p1, p2, p3, t) {
  const t2 = t * t;
  const t3 = t2 * t;
  return 0.5 * (
    (2 * p1) +
    (-p0 + p2) * t +
    (2 * p0 - 5 * p1 + 4 * p2 - p3) * t2 +
    (-p0 + 3 * p1 - 3 * p2 + p3) * t3
  );
}

/** Sample the closed spline into a dense centreline with distance and heading. */
function sampleCentreline() {
  const pts = CONTROL_POINTS;
  const n = pts.length;
  const raw = [];
  const STEPS_PER_SEGMENT = 36;
  for (let i = 0; i < n; i++) {
    const p0 = pts[(i - 1 + n) % n];
    const p1 = pts[i];
    const p2 = pts[(i + 1) % n];
    const p3 = pts[(i + 2) % n];
    for (let s = 0; s < STEPS_PER_SEGMENT; s++) {
      const t = s / STEPS_PER_SEGMENT;
      raw.push({
        x: catmullRom(p0[0], p1[0], p2[0], p3[0], t),
        y: catmullRom(p0[1], p1[1], p2[1], p3[1], t),
      });
    }
  }
  // Cumulative distance and heading per sample.
  let dist = 0;
  for (let i = 0; i < raw.length; i++) {
    const a = raw[i];
    const b = raw[(i + 1) % raw.length];
    a.angle = Math.atan2(b.y - a.y, b.x - a.x);
    a.dist = dist;
    dist += Math.hypot(b.x - a.x, b.y - a.y);
  }
  return { samples: raw, length: dist };
}

const { samples, length } = sampleCentreline();

/** Distance from a point to the centreline sample, plus signed lateral offset. */
function lateralOf(x, y, i) {
  const s = samples[i];
  const dx = x - s.x;
  const dy = y - s.y;
  const nx = -Math.sin(s.angle);
  const ny = Math.cos(s.angle);
  return { along: dx * Math.cos(s.angle) + dy * Math.sin(s.angle), side: dx * nx + dy * ny };
}

/**
 * Nearest centreline sample to (x, y), searching a window around a hint index so a
 * car never snaps to the far side of the loop. Returns { index, dist, side }.
 */
export function nearestSample(x, y, hint = 0) {
  const n = samples.length;
  const WINDOW = 60;
  let best = hint;
  let bestD = Infinity;
  for (let k = -WINDOW; k <= WINDOW; k++) {
    const i = (((hint + k) % n) + n) % n;
    const s = samples[i];
    const d = (s.x - x) * (s.x - x) + (s.y - y) * (s.y - y);
    if (d < bestD) { bestD = d; best = i; }
  }
  const lat = lateralOf(x, y, best);
  return { index: best, dist: Math.sqrt(bestD), side: lat.side };
}

/** Distance along the track (0..length) for a sample index. */
export function distanceAt(index) {
  return samples[((index % samples.length) + samples.length) % samples.length].dist;
}

/** Centreline point at a distance along the track (wraps). */
export function pointAt(distance) {
  const d = (((distance % length) + length) % length);
  // Binary search the samples by their cumulative distance.
  let lo = 0;
  let hi = samples.length - 1;
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1;
    if (samples[mid].dist <= d) lo = mid; else hi = mid - 1;
  }
  return samples[lo];
}

/** Signed curvature (rad per px) a short way ahead of a distance: how hard the road bends. */
export function curvatureAhead(distance, ahead = 120) {
  const a = pointAt(distance);
  const b = pointAt(distance + ahead);
  let turn = b.angle - a.angle;
  while (turn > Math.PI) turn -= 2 * Math.PI;
  while (turn < -Math.PI) turn += 2 * Math.PI;
  return turn / ahead;
}

/** True when a point is off the asphalt (outside half the track width, with a margin). */
export function isOffTrack(x, y, hint) {
  return nearestSample(x, y, hint).dist > TRACK_WIDTH / 2 - 4;
}

export const TRACK = {
  samples,
  length,
  width: TRACK_WIDTH,
  /** Start/finish sample index (control point 0 is the first sample). */
  startIndex: 0,
  /** Pose of a car sitting on the grid: { x, y, angle }. */
  startPose(slot) {
    const s = samples[0];
    const back = 34 * slot; // grid slots trail behind the line, tight enough to stay on the road
    const side = (slot % 2 === 0 ? -1 : 1) * 22; // staggered left/right
    const nx = -Math.sin(s.angle);
    const ny = Math.cos(s.angle);
    return {
      x: s.x - Math.cos(s.angle) * back + nx * side,
      y: s.y - Math.sin(s.angle) * back + ny * side,
      angle: s.angle,
    };
  },
};
