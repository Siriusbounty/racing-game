// Track geometry: smooths the control points into a closed Catmull-Rom loop,
// samples it densely, and answers "where am I on the track?" for cars, AI and
// lap logic. All distances are in world px; progress is in px along the loop.

import { TRACK_POINTS, TRACK_WIDTH, GATE_COUNT } from './config.js';

const SAMPLES_PER_SEGMENT = 42;

function catmullRom(p0, p1, p2, p3, t) {
  const t2 = t * t;
  const t3 = t2 * t;
  return [
    0.5 * (2 * p1[0] + (-p0[0] + p2[0]) * t + (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2 + (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3),
    0.5 * (2 * p1[1] + (-p0[1] + p2[1]) * t + (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2 + (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3),
  ];
}

export function buildTrack() {
  const pts = TRACK_POINTS;
  const n = pts.length;
  const samples = [];
  for (let i = 0; i < n; i++) {
    const p0 = pts[(i - 1 + n) % n];
    const p1 = pts[i];
    const p2 = pts[(i + 1) % n];
    const p3 = pts[(i + 2) % n];
    for (let s = 0; s < SAMPLES_PER_SEGMENT; s++) {
      samples.push(catmullRom(p0, p1, p2, p3, s / SAMPLES_PER_SEGMENT));
    }
  }
  // Cumulative distance + heading per sample.
  const count = samples.length;
  const cum = new Float64Array(count + 1);
  const heading = new Float64Array(count);
  for (let i = 0; i < count; i++) {
    const a = samples[i];
    const b = samples[(i + 1) % count];
    const dx = b[0] - a[0];
    const dy = b[1] - a[1];
    const d = Math.hypot(dx, dy);
    cum[i + 1] = cum[i] + d;
    heading[i] = Math.atan2(dy, dx);
  }
  const total = cum[count];
  // Curvature: heading change over a 90px lookahead, for AI braking.
  const curve = new Float64Array(count);
  for (let i = 0; i < count; i++) {
    const ahead = sampleAtDistance(samples, cum, total, cum[i] + 90);
    let d = ahead.heading - heading[i];
    while (d > Math.PI) d -= Math.PI * 2;
    while (d < -Math.PI) d += Math.PI * 2;
    curve[i] = Math.abs(d);
  }
  const gates = [];
  for (let g = 0; g < GATE_COUNT; g++) {
    gates.push((total * (g + 1)) / GATE_COUNT);
  }
  return {
    samples, cum, heading, curve, total, count, gates,
    width: TRACK_WIDTH,
    half: TRACK_WIDTH / 2,
  };
}

function sampleAtDistance(samples, cum, total, dist) {
  const count = samples.length;
  let d = ((dist % total) + total) % total;
  // Binary search on cum.
  let lo = 0;
  let hi = count;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (cum[mid] < d) lo = mid + 1;
    else hi = mid;
  }
  const i = Math.max(0, lo - 1);
  const j = (i + 1) % count;
  const segLen = cum[i + 1] - cum[i] || 1;
  const t = (d - cum[i]) / segLen;
  const x = samples[i][0] + (samples[j][0] - samples[i][0]) * t;
  const y = samples[i][1] + (samples[j][1] - samples[i][1]) * t;
  let h = Math.atan2(samples[j][1] - samples[i][1], samples[j][0] - samples[i][0]);
  return { x, y, heading: h, index: i };
}

export function pointAt(track, dist) {
  return sampleAtDistance(track.samples, track.cum, track.total, dist);
}

// Nearest centerline sample to (x, y), searching locally around hintIndex.
// Cars move < 12px a frame and samples are ~7px apart, so a +-28 window is
// plenty; falls back to a full scan if the hint is stale (teleports, staging).
export function nearestSample(track, x, y, hintIndex) {
  const { samples, count } = track;
  let best = hintIndex | 0;
  let bestD = Infinity;
  const scan = (i) => {
    const s = samples[i];
    const dx = s[0] - x;
    const dy = s[1] - y;
    const d = dx * dx + dy * dy;
    if (d < bestD) {
      bestD = d;
      best = i;
    }
  };
  if (hintIndex == null || hintIndex < 0 || hintIndex >= count) {
    for (let i = 0; i < count; i += 2) scan(i);
  } else {
    for (let k = -28; k <= 28; k++) {
      scan(((hintIndex + k) % count + count) % count);
    }
    // If the local best is far, the hint was stale: full scan once.
    if (bestD > 120 * 120) {
      for (let i = 0; i < count; i += 2) scan(i);
    }
  }
  const s = samples[best];
  const dx = x - s[0];
  const dy = y - s[1];
  const dist = Math.sqrt(bestD);
  // Side: sign of the cross product of heading and offset.
  const h = track.heading[best];
  const side = (Math.cos(h) * dy - Math.sin(h) * dx) >= 0 ? 1 : -1;
  return { index: best, dist, side, progress: track.cum[best] };
}

// Progress (px along the loop) of the sample nearest (x, y).
export function progressOf(track, x, y, hintIndex) {
  return nearestSample(track, x, y, hintIndex);
}
