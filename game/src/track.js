// The circuit: a closed Catmull-Rom loop through hand-placed control points, sampled
// into a dense centreline. Everything else — the asphalt band, the kerbs, the start
// line, the boost pads, the trees and grandstands — hangs off that centreline, so the
// track a screenshot shows is always the same track the car drives.

import { HALF_WIDTH } from './config.js';
import { range } from './random.js';

/** The circuit's control points, in world pixels (world is 2560 x 1600). The list
 * starts on the long top straight, so the start line and the grid sit on straight
 * asphalt and a car holding the throttle goes somewhere worth going. */
export const CONTROL = [
  [760, 300],
  [1280, 250],
  [1820, 330],
  [2160, 620],
  [2080, 1020],
  [1680, 1300],
  [1120, 1240],
  [720, 1380],
  [380, 1120],
  [280, 820],
  [420, 560],
];

const SAMPLES_PER_SPAN = 26;

/** One Catmull-Rom point between p1 and p2, with p0 and p3 as neighbours. */
function splinePoint(p0, p1, p2, p3, t) {
  const t2 = t * t;
  const t3 = t2 * t;
  return [
    0.5 * (2 * p1[0] + (p2[0] - p0[0]) * t + (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2 + (3 * p1[0] - p0[0] - 3 * p2[0] + p3[0]) * t3),
    0.5 * (2 * p1[1] + (p2[1] - p0[1]) * t + (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2 + (3 * p1[1] - p0[1] - 3 * p2[1] + p3[1]) * t3),
  ];
}

function distance(a, b) {
  return Math.hypot(a[0] - b[0], a[1] - b[1]);
}

/**
 * Build the sampled centreline and everything that hangs off it. `random` dresses the
 * infield and the outside of the circuit; the asphalt itself never changes with the seed.
 */
export function buildTrack(random) {
  const points = [];
  const n = CONTROL.length;
  for (let span = 0; span < n; span += 1) {
    const p0 = CONTROL[(span - 1 + n) % n];
    const p1 = CONTROL[span];
    const p2 = CONTROL[(span + 1) % n];
    const p3 = CONTROL[(span + 2) % n];
    for (let step = 0; step < SAMPLES_PER_SPAN; step += 1) {
      points.push(splinePoint(p0, p1, p2, p3, step / SAMPLES_PER_SPAN));
    }
  }

  const count = points.length;
  const cum = new Array(count + 1);
  cum[0] = 0;
  for (let i = 0; i < count; i += 1) cum[i + 1] = cum[i] + distance(points[i], points[(i + 1) % count]);
  const length = cum[count];

  // Tangents, normals and curvature at every sample, from its neighbours.
  const tangent = [];
  const normal = [];
  const curve = [];
  for (let i = 0; i < count; i += 1) {
    const a = points[(i - 1 + count) % count];
    const b = points[(i + 1) % count];
    const dx = b[0] - a[0];
    const dy = b[1] - a[1];
    const len = Math.hypot(dx, dy) || 1;
    tangent.push([dx / len, dy / len]);
    normal.push([-dy / len, dx / len]);
  }
  for (let i = 0; i < count; i += 1) {
    const prev = tangent[(i - 1 + count) % count];
    const next = tangent[(i + 1) % count];
    const dAng = Math.atan2(next[1], next[0]) - Math.atan2(prev[1], prev[0]);
    const wrapped = Math.atan2(Math.sin(dAng), Math.cos(dAng));
    curve.push(wrapped / (cum[i + 1] - cum[i] || 1));
  }

  /** World position of a distance `s` along the centreline, plus its tangent and normal. */
  function at(s) {
    let wrapped = ((s % length) + length) % length;
    let lo = 0;
    let hi = count;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (cum[mid + 1] < wrapped) lo = mid + 1;
      else hi = mid;
    }
    const i = Math.min(lo, count - 1);
    const span = cum[i + 1] - cum[i] || 1;
    const f = (wrapped - cum[i]) / span;
    const a = points[i];
    const b = points[(i + 1) % count];
    return {
      x: a[0] + (b[0] - a[0]) * f,
      y: a[1] + (b[1] - a[1]) * f,
      tx: tangent[i][0],
      ty: tangent[i][1],
      nx: normal[i][0],
      ny: normal[i][1],
      index: i,
    };
  }

  /**
   * The nearest centreline sample to (x, y). The search starts at `hint` and walks a
   * window around it, so it stays cheap and never jumps to the far side of the loop.
   * Returns { index, s, lateral, dist } where lateral is signed: positive is left of
   * the driving direction.
   */
  function nearest(x, y, hint) {
    const WINDOW = 90;
    let best = -1;
    let bestD2 = Infinity;
    for (let k = -WINDOW; k <= WINDOW; k += 1) {
      const i = (((hint + k) % count) + count) % count;
      const dx = points[i][0] - x;
      const dy = points[i][1] - y;
      const d2 = dx * dx + dy * dy;
      if (d2 < bestD2) {
        bestD2 = d2;
        best = i;
      }
    }
    const p = points[best];
    const tx = tangent[best][0];
    const ty = tangent[best][1];
    const nx = normal[best][0];
    const ny = normal[best][1];
    return {
      index: best,
      s: cum[best],
      lateral: (x - p[0]) * nx + (y - p[1]) * ny,
      along: (x - p[0]) * tx + (y - p[1]) * ty,
      dist: Math.sqrt(bestD2),
    };
  }

  // Boost pads: two cyan strips on the two long straights.
  const boostPads = [0.16, 0.62].map((fraction) => {
    const s = fraction * length;
    const pose = at(s);
    return { s, x: pose.x, y: pose.y, angle: Math.atan2(pose.ty, pose.tx) };
  });

  // Trees: seeded, kept clear of the asphalt by a margin on both sides.
  const trees = [];
  for (let attempt = 0; attempt < 900 && trees.length < 150; attempt += 1) {
    const x = range(random, 60, 2500);
    const y = range(random, 60, 1540);
    const near = nearest(x, y, 0);
    if (near.dist < HALF_WIDTH + 90) continue;
    trees.push({ x, y, r: range(random, 13, 22), shade: random() });
  }

  // A lake in the infield and grandstands outside the two hairpins.
  const stands = [
    { x: 1290, y: 430, w: 260, h: 54, angle: 0.06 },
    { x: 1150, y: 1080, w: 240, h: 54, angle: -0.05 },
  ];
  const lake = { x: 1280, y: 800, rx: 210, ry: 130 };

  return {
    points,
    count,
    cum,
    length,
    tangent,
    normal,
    curve,
    at,
    nearest,
    boostPads,
    trees,
    stands,
    lake,
    start: at(0),
  };
}
