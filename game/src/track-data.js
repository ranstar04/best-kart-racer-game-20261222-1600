// track-data.js — the Lantern Coast circuit: centerline spline, shortcut,
// boost pads, item rows and deterministic scenery placement.

export const TRACK_WIDTH = 236;
export const SAMPLE_COUNT = 720;

// Control points of one closed lap, clockwise from the start straight.
// The east side folds into a hairpin that the sandy shortcut cuts across.
const CONTROL_POINTS = [
  [-920, 640], [-430, 730], [180, 715], [720, 575], [985, 270],
  [770, 25], [985, -285], [835, -625], [390, -765], [-70, -615],
  [-415, -825], [-885, -655], [-1030, -255], [-765, 45], [-1025, 370],
];

function catmullRom(p0, p1, p2, p3, t) {
  const t2 = t * t, t3 = t2 * t;
  return [
    0.5 * ((2 * p1[0]) + (-p0[0] + p2[0]) * t + (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2 + (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3),
    0.5 * ((2 * p1[1]) + (-p0[1] + p2[1]) * t + (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2 + (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3),
  ];
}

function buildCenterline() {
  const pts = [];
  const n = CONTROL_POINTS.length;
  const per = SAMPLE_COUNT / n;
  for (let i = 0; i < n; i++) {
    const p0 = CONTROL_POINTS[(i - 1 + n) % n];
    const p1 = CONTROL_POINTS[i];
    const p2 = CONTROL_POINTS[(i + 1) % n];
    const p3 = CONTROL_POINTS[(i + 2) % n];
    for (let j = 0; j < per; j++) {
      const [x, y] = catmullRom(p0, p1, p2, p3, j / per);
      pts.push({ x, y, angle: 0, curve: 0 });
    }
  }
  for (let i = 0; i < SAMPLE_COUNT; i++) {
    const a = pts[(i - 1 + SAMPLE_COUNT) % SAMPLE_COUNT];
    const b = pts[(i + 1) % SAMPLE_COUNT];
    pts[i].angle = Math.atan2(b.y - a.y, b.x - a.x);
  }
  for (let i = 0; i < SAMPLE_COUNT; i++) {
    const a = pts[(i - 14 + SAMPLE_COUNT) % SAMPLE_COUNT].angle;
    const b = pts[(i + 14) % SAMPLE_COUNT].angle;
    let d = b - a;
    while (d > Math.PI) d -= Math.PI * 2;
    while (d < -Math.PI) d += Math.PI * 2;
    pts[i].curve = d;
  }
  return pts;
}

export const CENTERLINE = buildCenterline();

// The shortcut: a sandy lane slicing the east hairpin. Shorter, but the
// sand drags, so it only pays with a boost or a clean drift entry.
export const SHORTCUT = [
  { x: 742, y: 92 }, { x: 618, y: -120 }, { x: 590, y: -360 }, { x: 706, y: -585 },
];
export const SHORTCUT_WIDTH = 118;

function nearestOnPolyline(points, x, y) {
  let best = { dist: Infinity, t: 0, x: points[0].x, y: points[0].y };
  let walked = 0, total = 0;
  const lengths = [];
  for (let i = 0; i < points.length - 1; i++) {
    const l = Math.hypot(points[i + 1].x - points[i].x, points[i + 1].y - points[i].y);
    lengths.push(l); total += l;
  }
  for (let i = 0; i < points.length - 1; i++) {
    const a = points[i], b = points[i + 1];
    const vx = b.x - a.x, vy = b.y - a.y;
    const len2 = vx * vx + vy * vy;
    const t = Math.max(0, Math.min(1, ((x - a.x) * vx + (y - a.y) * vy) / len2));
    const px = a.x + vx * t, py = a.y + vy * t;
    const dist = Math.hypot(x - px, y - py);
    if (dist < best.dist) best = { dist, t: (walked + lengths[i] * t) / total, x: px, y: py };
    walked += lengths[i];
  }
  return best;
}

// Sample indices where the shortcut leaves and rejoins the main circuit.
function nearestSampleIndex(x, y) {
  let best = 0, bestD = Infinity;
  for (let i = 0; i < SAMPLE_COUNT; i++) {
    const d = (CENTERLINE[i].x - x) ** 2 + (CENTERLINE[i].y - y) ** 2;
    if (d < bestD) { bestD = d; best = i; }
  }
  return best;
}
export const SHORTCUT_ENTRY = nearestSampleIndex(SHORTCUT[0].x, SHORTCUT[0].y);
export const SHORTCUT_EXIT = nearestSampleIndex(
  SHORTCUT[SHORTCUT.length - 1].x, SHORTCUT[SHORTCUT.length - 1].y);

// What surface is under a point, and how far along the lap it sits.
// hintIndex keeps the search local so parallel straights never snap.
export function surfaceAt(x, y, hintIndex) {
  let best = hintIndex, bestD = Infinity;
  for (let k = -70; k <= 70; k++) {
    const i = (hintIndex + k + SAMPLE_COUNT) % SAMPLE_COUNT;
    const d = (CENTERLINE[i].x - x) ** 2 + (CENTERLINE[i].y - y) ** 2;
    if (d < bestD) { bestD = d; best = i; }
  }
  const roadDist = Math.sqrt(bestD);
  const cut = nearestOnPolyline(SHORTCUT, x, y);
  if (cut.dist < SHORTCUT_WIDTH / 2 && cut.dist < roadDist) {
    const span = (SHORTCUT_EXIT - SHORTCUT_ENTRY + SAMPLE_COUNT) % SAMPLE_COUNT;
    return {
      kind: 'sand', index: Math.round(SHORTCUT_ENTRY + span * cut.t) % SAMPLE_COUNT,
      dist: cut.dist, shortcutT: cut.t,
    };
  }
  const kind = roadDist <= TRACK_WIDTH / 2 ? 'road'
    : roadDist <= TRACK_WIDTH / 2 + 34 ? 'kerb' : 'grass';
  return { kind, index: best, dist: roadDist, shortcutT: -1 };
}

export function pointAt(index, lateral = 0) {
  const i = ((Math.round(index) % SAMPLE_COUNT) + SAMPLE_COUNT) % SAMPLE_COUNT;
  const p = CENTERLINE[i];
  const nx = -Math.sin(p.angle), ny = Math.cos(p.angle);
  return { x: p.x + nx * lateral, y: p.y + ny * lateral, angle: p.angle };
}

// Boost pads sit on corner exits, where a good line is rewarded.
export const BOOST_PADS = [0.045, 0.30, 0.52, 0.74, 0.90].map((f, i) => {
  const p = pointAt(f * SAMPLE_COUNT, [0, -52, 44, -40, 30][i]);
  return { ...p, index: Math.round(f * SAMPLE_COUNT) };
});

// Item rows: five rows of four glowing crates across the road.
export const ITEM_ROWS = [0.16, 0.385, 0.60, 0.815, 0.065];
export function makeItemCrates() {
  const crates = [];
  for (const f of ITEM_ROWS) {
    for (const lateral of [-78, -26, 26, 78]) {
      const p = pointAt(f * SAMPLE_COUNT, lateral);
      crates.push({ x: p.x, y: p.y, active: true, respawn: 0, bob: Math.random() * 6.28 });
    }
  }
  return crates;
}

// Deterministic scenery: palms, lanterns, rocks and beach umbrellas placed
// off the racing surface so every run of the game looks the same.
function seededRandom(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

export function makeScenery() {
  const rand = seededRandom(20261222);
  const items = [];
  for (let i = 0; i < 340; i++) {
    const x = -1500 + rand() * 3000;
    const y = -1180 + rand() * 2360;
    const near = surfaceAt(x, y, nearestSampleIndex(x, y));
    if (near.dist < TRACK_WIDTH / 2 + 58) continue;
    if (nearestOnPolyline(SHORTCUT, x, y).dist < SHORTCUT_WIDTH / 2 + 46) continue;
    const roll = rand();
    const kind = roll < 0.42 ? 'palm' : roll < 0.62 ? 'lantern' : roll < 0.82 ? 'rock' : 'umbrella';
    items.push({ kind, x, y, scale: 0.75 + rand() * 0.7, hue: rand(), lean: (rand() - 0.5) * 0.5 });
  }
  // Lanterns also line the start straight and the shortcut mouth.
  for (let k = 0; k < 6; k++) {
    for (const side of [-1, 1]) {
      const p = pointAt(676 + k * 15, side * (TRACK_WIDTH / 2 + 34));
      items.push({ kind: 'lantern', x: p.x, y: p.y, scale: 0.85, hue: k / 6, lean: 0 });
    }
  }
  return items.sort((a, b) => a.y - b.y);
}
