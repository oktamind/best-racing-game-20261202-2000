// The Copperline Canyon circuit: a closed Catmull-Rom spline through the control
// points, sampled into a dense centreline with a heading, a cumulative distance and
// a curvature at every sample. Cars measure progress by their nearest sample, so a
// lap, a position and an AI racing line all come from this one table.

import { CONTROL_POINTS, TRACK } from './config.js';

// Centripetal Catmull-Rom (parameterised by chord length): unlike the uniform form it
// cannot loop or overshoot when control points are unevenly spaced, so the circuit
// stays drivable through every corner.
function catmullRom(p0, p1, p2, p3, t) {
  const t0 = 0;
  const t1 = t0 + Math.pow(Math.hypot(p1[0] - p0[0], p1[1] - p0[1]), 0.5);
  const t2 = t1 + Math.pow(Math.hypot(p2[0] - p1[0], p2[1] - p1[1]), 0.5);
  const t3 = t2 + Math.pow(Math.hypot(p3[0] - p2[0], p3[1] - p2[1]), 0.5);
  const tt = t1 + (t2 - t1) * t;
  const lerp = (a, b, ta, tb, x) => {
    const f = (x - ta) / Math.max(1e-6, tb - ta);
    return [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f];
  };
  const a1 = lerp(p0, p1, t0, t1, tt);
  const a2 = lerp(p1, p2, t1, t2, tt);
  const a3 = lerp(p2, p3, t2, t3, tt);
  const b1 = lerp(a1, a2, t0, t2, tt);
  const b2 = lerp(a2, a3, t1, t3, tt);
  return lerp(b1, b2, t1, t2, tt);
}

export function buildTrack() {
  const points = CONTROL_POINTS;
  const count = points.length;
  const perSegment = Math.max(4, Math.floor(TRACK.samples / count));
  const raw = [];
  for (let i = 0; i < count; i += 1) {
    const p0 = points[(i - 1 + count) % count];
    const p1 = points[i];
    const p2 = points[(i + 1) % count];
    const p3 = points[(i + 2) % count];
    for (let j = 0; j < perSegment; j += 1) {
      raw.push(catmullRom(p0, p1, p2, p3, j / perSegment));
    }
  }
  // Resample to even spacing so "nearest sample" means even progress around the lap.
  const total = raw.length;
  const cum = [0];
  for (let i = 1; i <= total; i += 1) {
    const a = raw[i - 1];
    const b = raw[i % total];
    cum.push(cum[i - 1] + Math.hypot(b[0] - a[0], b[1] - a[1]));
  }
  const length = cum[total];
  const step = length / TRACK.samples;
  const samples = [];
  let seg = 0;
  for (let s = 0; s < TRACK.samples; s += 1) {
    const d = s * step;
    while (seg < total - 1 && cum[seg + 1] < d) seg += 1;
    const a = raw[seg % total];
    const b = raw[(seg + 1) % total];
    const span = Math.max(1e-6, cum[seg + 1] - cum[seg]);
    const f = Math.min(1, Math.max(0, (d - cum[seg]) / span));
    samples.push({ x: a[0] + (b[0] - a[0]) * f, y: a[1] + (b[1] - a[1]) * f, dist: d, angle: 0, curve: 0 });
  }
  for (let s = 0; s < TRACK.samples; s += 1) {
    const prev = samples[(s - 1 + TRACK.samples) % TRACK.samples];
    const next = samples[(s + 1) % TRACK.samples];
    samples[s].angle = Math.atan2(next.y - prev.y, next.x - prev.x);
  }
  // Curvature in its own pass: it reads the finished headings, never half-written ones.
  for (let s = 0; s < TRACK.samples; s += 1) {
    let turn = samples[(s + 1) % TRACK.samples].angle - samples[(s - 1 + TRACK.samples) % TRACK.samples].angle;
    while (turn > Math.PI) turn -= Math.PI * 2;
    while (turn < -Math.PI) turn += Math.PI * 2;
    samples[s].curve = Math.abs(turn);
  }
  return { samples, length, count: TRACK.samples };
}

/** Nearest centreline sample to (x, y), searched in a window around `hint` so a car
 *  can never teleport its progress to the other side of the circuit. */
export function nearestSample(track, x, y, hint) {
  const n = track.count;
  const window = 48;
  let best = hint;
  let bestD = Infinity;
  for (let k = -window; k <= window; k += 1) {
    const i = (hint + k + n) % n;
    const s = track.samples[i];
    const dx = s.x - x;
    const dy = s.y - y;
    const d = dx * dx + dy * dy;
    if (d < bestD) {
      bestD = d;
      best = i;
    }
  }
  return { index: best, dist: Math.sqrt(bestD) };
}

/** Progress of a sample index within its lap, 0..1. */
export function sampleProgress(track, index) {
  return index / track.count;
}
