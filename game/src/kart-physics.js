// kart-physics.js — arcade kart handling: velocity split into forward and
// lateral parts so drifting is a real slide, AI rivals that follow racing
// lines, lap progress tracking and kart-to-kart bumps.

import { CENTERLINE, SAMPLE_COUNT, TRACK_WIDTH, pointAt, surfaceAt } from './track-data.js';

export const RACER_DEFS = [
  { name: 'YOU',   driver: 'Pip',    body: '#ff4757', accent: '#ffd94d', skill: 1.0 },
  { name: 'MIRA',  driver: 'Mira',   body: '#2fb7ff', accent: '#ffffff', skill: 0.985 },
  { name: 'JUNO',  driver: 'Juno',   body: '#ffb02f', accent: '#5b3413', skill: 0.975 },
  { name: 'KAI',   driver: 'Kai',    body: '#37d67a', accent: '#0c4d2c', skill: 0.965 },
  { name: 'VEX',   driver: 'Vex',    body: '#c86bff', accent: '#2c1145', skill: 0.955 },
  { name: 'SOL',   driver: 'Sol',    body: '#ff7ac8', accent: '#5e1140', skill: 0.945 },
  { name: 'BRAM',  driver: 'Bram',   body: '#4dd8d0', accent: '#084f4b', skill: 0.935 },
  { name: 'OTTO',  driver: 'Otto',   body: '#f4f1e6', accent: '#31435c', skill: 0.925 },
];

// Tuned so a clean lap runs about eighteen seconds: fast enough to feel
// like a kart, slow enough that the hairpins still demand a drift.
const BASE_TOP_SPEED = 372;
const BOOST_TOP_SPEED = 528;

export function makeRacers() {
  return RACER_DEFS.map((def, i) => {
    // Two-wide starting grid behind the line, player in the second row.
    const row = Math.floor(i / 2);
    const side = i % 2 === 0 ? -54 : 54;
    const slot = pointAt(SAMPLE_COUNT - 16 - row * 15, side);
    return {
      ...def, index: i, isPlayer: i === 0,
      x: slot.x, y: slot.y, angle: slot.angle,
      vx: 0, vy: 0, steerVis: 0,
      sampleIndex: (SAMPLE_COUNT - 16 - row * 15) % SAMPLE_COUNT,
      progress: -16 - row * 15, lap: 1, lapStart: 0, bestLap: null,
      position: i + 1, finished: false, finishTime: null,
      item: null, itemCharges: 0,
      boostTimer: 0, shieldTimer: 0, surgeTimer: 0, spinTimer: 0,
      drifting: false, driftDir: 0, driftCharge: 0, driftTier: 0,
      surface: 'road', offroadTimer: 0, aiLane: (i % 3 - 1) * 46,
      aiItemTimer: 2 + i * 0.7, wobble: i * 1.37,
    };
  });
}

function angleDelta(a, b) {
  let d = a - b;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  return d;
}

// AI: aim at a point up the racing line, brake for curvature, drift the
// hairpins, and rubber-band gently so the pack stays a race, not a parade.
export function aiControls(racer, playerProgress, time) {
  const lookAhead = 26 + Math.hypot(racer.vx, racer.vy) * 0.045;
  const lane = racer.aiLane + Math.sin(time * 0.35 + racer.wobble) * 34;
  const target = pointAt(racer.sampleIndex + lookAhead, lane);
  const want = Math.atan2(target.y - racer.y, target.x - racer.x);
  const diff = angleDelta(want, racer.angle);
  const curveAhead = Math.abs(CENTERLINE[(racer.sampleIndex + 30) % SAMPLE_COUNT].curve);
  const gap = playerProgress - racer.progress;
  const rubber = Math.max(-0.045, Math.min(0.06, gap * 0.00012));
  return {
    steer: Math.max(-1, Math.min(1, diff * 2.4)),
    throttle: curveAhead > 0.85 && Math.hypot(racer.vx, racer.vy) > 285 ? 0.25 : 1,
    brake: curveAhead > 1.25 && Math.hypot(racer.vx, racer.vy) > 325,
    drift: Math.abs(diff) > 0.62 && Math.hypot(racer.vx, racer.vy) > 260,
    speedScale: racer.skill + rubber,
  };
}

export function updateKart(racer, controls, dt, world) {
  const speed = Math.hypot(racer.vx, racer.vy);
  const fx = Math.cos(racer.angle), fy = Math.sin(racer.angle);
  let forward = racer.vx * fx + racer.vy * fy;
  let lateral = -racer.vx * fy + racer.vy * fx;

  racer.boostTimer = Math.max(0, racer.boostTimer - dt);
  racer.shieldTimer = Math.max(0, racer.shieldTimer - dt);
  racer.surgeTimer = Math.max(0, racer.surgeTimer - dt);

  if (racer.spinTimer > 0) {
    racer.spinTimer -= dt;
    racer.angle += 11 * dt;
    forward *= Math.pow(0.12, dt);
    lateral *= Math.pow(0.12, dt);
    racer.drifting = false;
    racer.driftCharge = 0;
  } else {
    // Drift starts with a committed steer and holds until released;
    // charge tiers turn into a boost the moment the drift ends.
    const wantDrift = controls.drift && forward > 190 && Math.abs(controls.steer) > 0.25;
    if (wantDrift && !racer.drifting) {
      racer.drifting = true;
      racer.driftDir = Math.sign(controls.steer);
      racer.driftCharge = 0;
      racer.driftTier = 0;
    }
    if (racer.drifting) {
      if (!controls.drift || forward < 130) {
        if (racer.driftTier > 0) {
          racer.boostTimer = Math.max(racer.boostTimer, 0.55 + racer.driftTier * 0.5);
          world.onDriftBoost(racer, racer.driftTier);
        }
        racer.drifting = false;
        racer.driftCharge = 0;
        racer.driftTier = 0;
      } else {
        racer.driftCharge += dt * (0.75 + Math.abs(controls.steer) * 0.55);
        const tier = racer.driftCharge > 1.7 ? 2 : racer.driftCharge > 0.8 ? 1 : 0;
        if (tier > racer.driftTier) {
          racer.driftTier = tier;
          world.onDriftTier(racer, tier);
        }
      }
    }

    const steerRate = racer.drifting ? 2.55 : 1.95;
    const steerAuthority = Math.min(1, Math.abs(forward) / 190) * Math.sign(forward || 1);
    racer.angle += controls.steer * steerRate * steerAuthority * dt;
    if (racer.drifting) racer.angle += racer.driftDir * 0.55 * dt;
    racer.steerVis += (controls.steer - racer.steerVis) * Math.min(1, dt * 10);

    const surf = surfaceAt(racer.x, racer.y, racer.sampleIndex);
    racer.surface = surf.kind;
    const surfaceDrag = surf.kind === 'grass' ? 0.52 : surf.kind === 'sand' ? 0.8 : 1;
    const boosting = racer.boostTimer > 0;
    let top = (boosting ? BOOST_TOP_SPEED : BASE_TOP_SPEED) * surfaceDrag;
    if (!racer.isPlayer) top *= controls.speedScale || 1;
    if (racer.surgeTimer > 0) top = Math.max(top, 510);

    if (controls.throttle > 0) {
      const accel = boosting ? 500 : 340;
      forward += accel * controls.throttle * dt * Math.max(0, 1 - forward / (top * 1.12));
    }
    if (controls.brake) {
      forward -= (forward > 12 ? 620 : 240) * dt;
      forward = Math.max(forward, -128);
    }
    // Rolling drag pulls speed back toward the surface's top speed.
    forward -= forward * (surf.kind === 'road' || surf.kind === 'kerb' ? 0.16 : 0.85) * dt;
    if (forward > top) forward -= (forward - top) * 2.4 * dt;

    const grip = racer.drifting ? 2.1 : surf.kind === 'sand' ? 4.2 : 8.5;
    lateral *= Math.exp(-grip * dt);
    if (racer.drifting) lateral += racer.driftDir * 130 * dt;
  }

  const nfx = Math.cos(racer.angle), nfy = Math.sin(racer.angle);
  racer.vx = nfx * forward - nfy * lateral;
  racer.vy = nfy * forward + nfx * lateral;
  racer.x += racer.vx * dt;
  racer.y += racer.vy * dt;
  racer.speed = Math.hypot(racer.vx, racer.vy);
  racer.forwardSpeed = forward;

  updateProgress(racer, world);
}

function updateProgress(racer, world) {
  const surf = surfaceAt(racer.x, racer.y, racer.sampleIndex);
  let delta = surf.index - racer.sampleIndex;
  if (delta > SAMPLE_COUNT / 2) delta -= SAMPLE_COUNT;
  if (delta < -SAMPLE_COUNT / 2) delta += SAMPLE_COUNT;
  // Clamp wild snaps; the shortcut legitimately gains a few samples a tick.
  delta = Math.max(-26, Math.min(26, delta));
  const before = racer.progress;
  racer.progress += delta;
  racer.sampleIndex = surf.index;
  racer.surface = surf.kind;

  const lapBefore = Math.floor(Math.max(0, before) / SAMPLE_COUNT);
  const lapAfter = Math.floor(Math.max(0, racer.progress) / SAMPLE_COUNT);
  if (lapAfter > lapBefore && racer.progress > 0) {
    const lapTime = world.raceTime - racer.lapStart;
    if (racer.lapStart > 0 && (racer.bestLap === null || lapTime < racer.bestLap)) {
      racer.bestLap = lapTime;
    }
    racer.lapStart = world.raceTime;
    racer.lap = lapAfter + 1;
    if (racer.progress >= world.totalLaps * SAMPLE_COUNT && !racer.finished) {
      racer.finished = true;
      racer.finishTime = world.raceTime;
      world.onFinish(racer);
    } else {
      world.onLap(racer);
    }
  }
}

// Soft circular bumps: karts shove each other instead of ghosting through.
export function collideKarts(racers, world) {
  for (let i = 0; i < racers.length; i++) {
    for (let j = i + 1; j < racers.length; j++) {
      const a = racers[i], b = racers[j];
      const dx = b.x - a.x, dy = b.y - a.y;
      const dist = Math.hypot(dx, dy);
      const min = 46;
      if (dist > 0.01 && dist < min) {
        const push = (min - dist) / 2;
        const nx = dx / dist, ny = dy / dist;
        a.x -= nx * push; a.y -= ny * push;
        b.x += nx * push; b.y += ny * push;
        const rel = (b.vx - a.vx) * nx + (b.vy - a.vy) * ny;
        if (rel < 0) {
          a.vx += nx * rel * 0.42; a.vy += ny * rel * 0.42;
          b.vx -= nx * rel * 0.42; b.vy -= ny * rel * 0.42;
          if (Math.abs(rel) > 90) world.onBump(a, b);
        }
      }
    }
  }
}

export function rankRacers(racers) {
  const sorted = [...racers].sort((a, b) => {
    if (a.finished && b.finished) return a.finishTime - b.finishTime;
    if (a.finished) return -1;
    if (b.finished) return 1;
    return b.progress - a.progress;
  });
  sorted.forEach((r, i) => { r.position = i + 1; });
  return sorted;
}

export { TRACK_WIDTH };
