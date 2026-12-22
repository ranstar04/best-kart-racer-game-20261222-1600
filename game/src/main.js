// main.js — Ember Cove Karts game orchestration: race state machine, input
// (keyboard + mouse), camera, pickups, effects wiring and screenshot staging.

import { BOOST_PADS, SAMPLE_COUNT, makeItemCrates, makeScenery, pointAt } from './track-data.js';
import { aiControls, collideKarts, makeRacers, rankRacers, updateKart } from './kart-physics.js';
import { ITEM_DEFS, rollItem, updateProjectiles, updateSlicks, useItem } from './items.js';
import { drawWorld } from './render-world.js';
import {
  drawKart, drawParticles, drawProjectiles, makeParticles, spawnParticle, updateParticles,
} from './render-karts.js';
import {
  drawCenterBanner, drawHud, drawResults, drawTitle, ordinal,
} from './hud.js';
import { KartAudio } from './audio.js';

const VIEW = { w: 1280, h: 720 };
const TOTAL_LAPS = 3;
const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const audio = new KartAudio();
const scenery = makeScenery();
const params = new URLSearchParams(location.search);
const shot = params.get('shot');

const state = {
  phase: 'title', // title | countdown | racing | results
  paused: false,
  time: 0,
  raceTime: 0,
  countdown: 3.6,
  lastCountBeep: 4,
  racers: makeRacers(),
  crates: makeItemCrates(),
  projectiles: [],
  slicks: [],
  particles: makeParticles(),
  ranked: [],
  cam: { x: 0, y: 0 },
  banner: null, // { text, sub, color, until }
  finishAt: null,
  totalLaps: TOTAL_LAPS,
};
state.ranked = rankRacers(state.racers);
const player = () => state.racers[0];

const keys = new Set();
const pointer = { down: false, x: 0, y: 0 };

function showBanner(text, sub = '', color = '#ffd94d', seconds = 1.8) {
  state.banner = { text, sub, color, until: state.time + seconds };
}

const world = {
  racers: state.racers,
  projectiles: state.projectiles,
  slicks: state.slicks,
  get raceTime() { return state.raceTime; },
  totalLaps: TOTAL_LAPS,
  spawnTrail(x, y, color) {
    spawnParticle(state.particles, x, y, { color, size: 6, life: 0.4, grow: -4 });
  },
  onBoost(racer) {
    if (racer.isPlayer) audio.boost();
    for (let i = 0; i < 16; i++) {
      spawnParticle(state.particles,
        racer.x - Math.cos(racer.angle) * 34, racer.y - Math.sin(racer.angle) * 34,
        { color: i % 2 ? '#ffb02f' : '#ff7a2f', size: 8, life: 0.45 });
    }
  },
  onShield(racer) { if (racer.isPlayer) audio.shield(); },
  onLaunch(racer) { if (racer.isPlayer) audio.launch(); },
  onDriftTier(racer, tier) { if (racer.isPlayer) audio.driftReady(tier); },
  onDriftBoost(racer) { if (racer.isPlayer) audio.boost(); },
  onBump(a, b) { if (a.isPlayer || b.isPlayer) audio.bump(); },
  onLap(racer) {
    if (!racer.isPlayer) return;
    audio.lap();
    if (racer.lap === TOTAL_LAPS) showBanner('FINAL LAP!', 'Bring it home!', '#ff8a5c', 2.0);
    else showBanner(`LAP ${racer.lap}`, '', '#ffffff', 1.5);
  },
  onFinish(racer) {
    if (racer.isPlayer) {
      audio.fanfare();
      state.finishAt = state.time;
      showBanner('FINISH!', `You crossed first — ${ordinal(racer.position)} place`, '#ffd94d', 3.2);
      if (racer.position !== 1) {
        state.banner.sub = `You finished ${ordinal(racer.position)}`;
      }
      for (let i = 0; i < 130; i++) {
        spawnParticle(state.particles, racer.x + (Math.random() - 0.5) * 260,
          racer.y - 60 - Math.random() * 160, {
            color: ['#ff4757', '#ffd94d', '#2fb7ff', '#37d67a', '#c86bff'][i % 5],
            size: 5, life: 1.8, grow: -1, gravity: 260,
            vx: (Math.random() - 0.5) * 160, vy: Math.random() * 60,
          });
      }
    }
  },
  hitRacer(racer, attacker) {
    if (racer.spinTimer > 0 || racer.finished) return;
    if (racer.surgeTimer > 0) return;
    if (racer.shieldTimer > 0) {
      racer.shieldTimer = 0;
      if (racer.isPlayer) showBanner('SHIELD BLOCKED IT!', '', '#39c6e8', 1.3);
      return;
    }
    racer.spinTimer = 1.25;
    racer.boostTimer = 0;
    racer.drifting = false;
    racer.driftCharge = 0;
    if (racer.isPlayer) {
      audio.spin();
      showBanner('SPUN OUT!', attacker ? `${attacker.name} got you` : '', '#ff8a5c', 1.4);
    } else if (attacker && attacker.isPlayer) {
      showBanner(`GOT ${racer.name}!`, '', '#c86bff', 1.2);
    }
    for (let i = 0; i < 18; i++) {
      spawnParticle(state.particles, racer.x, racer.y,
        { color: '#ffd94d', size: 5, life: 0.7 });
    }
  },
};

function resetRace() {
  state.racers = makeRacers();
  state.crates = makeItemCrates();
  state.projectiles = [];
  state.slicks = [];
  state.particles = makeParticles();
  state.raceTime = 0;
  state.finishAt = null;
  state.banner = null;
  state.paused = false;
  world.racers = state.racers;
  world.projectiles = state.projectiles;
  world.slicks = state.slicks;
  state.ranked = rankRacers(state.racers);
  const p = player();
  state.cam.x = p.x + 130;
  state.cam.y = p.y - 30;
}

function startCountdown() {
  audio.ensureStarted();
  resetRace();
  state.phase = 'countdown';
  state.countdown = 3.6;
  state.lastCountBeep = 4;
}

function playerControls() {
  let steer = 0;
  if (keys.has('arrowleft') || keys.has('a')) steer -= 1;
  if (keys.has('arrowright') || keys.has('d')) steer += 1;
  const p = player();
  if (pointer.down && state.phase === 'racing') {
    // Holding the mouse steers toward the pointer, kart-shooter style.
    const rect = canvas.getBoundingClientRect();
    const sx = (pointer.x - rect.left) / rect.width * VIEW.w;
    const sy = (pointer.y - rect.top) / rect.height * VIEW.h;
    const want = Math.atan2(sy - VIEW.h / 2, sx - VIEW.w / 2);
    let d = want - p.angle;
    while (d > Math.PI) d -= Math.PI * 2;
    while (d < -Math.PI) d += Math.PI * 2;
    steer = Math.max(-1, Math.min(1, d * 1.8));
  }
  return {
    steer,
    throttle: (keys.has('arrowup') || keys.has('w') || pointer.down) ? 1 : 0,
    brake: keys.has('arrowdown') || keys.has('s'),
    drift: keys.has('shift'),
  };
}

function updatePickups(dt) {
  for (const crate of state.crates) {
    if (!crate.active) {
      crate.respawn -= dt;
      if (crate.respawn <= 0) crate.active = true;
      continue;
    }
    for (const racer of state.racers) {
      if (racer.finished || racer.item) continue;
      if (Math.hypot(racer.x - crate.x, racer.y - crate.y) < 44) {
        crate.active = false;
        crate.respawn = 6;
        racer.item = rollItem(racer.position, state.racers.length);
        racer.itemCharges = racer.item === 'triple' ? 3 : 1;
        if (racer.isPlayer) {
          audio.pickup();
          showBanner(ITEM_DEFS[racer.item].icon + ' ' + ITEM_DEFS[racer.item].name,
            'Press SPACE to use it', '#ffe98a', 1.25);
        }
        for (let i = 0; i < 12; i++) {
          spawnParticle(state.particles, crate.x, crate.y,
            { color: '#ffd94d', size: 5, life: 0.5 });
        }
        break;
      }
    }
  }
  for (const pad of BOOST_PADS) {
    for (const racer of state.racers) {
      if (Math.hypot(racer.x - pad.x, racer.y - pad.y) < 56) {
        if (racer.boostTimer < 0.9) {
          racer.boostTimer = 1.0;
          if (racer.isPlayer) audio.boost();
        }
      }
    }
  }
}

function updateAiItems(dt) {
  for (const racer of state.racers) {
    if (racer.isPlayer || !racer.item || racer.finished) continue;
    racer.aiItemTimer -= dt;
    if (racer.aiItemTimer > 0) continue;
    racer.aiItemTimer = 1.6 + Math.random() * 2.6;
    const curve = Math.abs(racer.drifting ? 1 : 0);
    if ((racer.item === 'boost' || racer.item === 'triple') && curve) return;
    useItem(racer, world);
  }
}

function emitKartFx(racer, dt) {
  const back = {
    x: racer.x - Math.cos(racer.angle) * 26,
    y: racer.y - Math.sin(racer.angle) * 26,
  };
  if (racer.drifting && Math.random() < dt * 55) {
    spawnParticle(state.particles, back.x, back.y, {
      color: 'rgba(240,240,245,0.75)', size: 9, life: 0.65, grow: 26,
      vx: -racer.vx * 0.18, vy: -racer.vy * 0.18,
    });
  }
  if ((racer.surface === 'grass' || racer.surface === 'sand') &&
      racer.speed > 180 && Math.random() < dt * 40) {
    spawnParticle(state.particles, back.x, back.y, {
      color: racer.surface === 'sand' ? 'rgba(236,201,135,0.85)' : 'rgba(120,190,90,0.8)',
      size: 8, life: 0.55, grow: 18,
    });
  }
  if (racer.boostTimer > 0 && Math.random() < dt * 70) {
    spawnParticle(state.particles, back.x, back.y, {
      color: Math.random() < 0.5 ? '#ffb02f' : '#ff7a2f',
      size: 7, life: 0.34, grow: -6,
      vx: -Math.cos(racer.angle) * 190, vy: -Math.sin(racer.angle) * 190,
    });
  }
}

function stepRace(dt) {
  state.raceTime += dt;
  const p = player();
  for (const racer of state.racers) {
    const controls = racer.isPlayer
      ? playerControls()
      : aiControls(racer, p.progress, state.raceTime);
    updateKart(racer, controls, dt, world);
    emitKartFx(racer, dt);
  }
  collideKarts(state.racers, world);
  updatePickups(dt);
  updateAiItems(dt);
  world.projectiles = state.projectiles;
  world.slicks = state.slicks;
  updateProjectiles(world, dt);
  updateSlicks(world, dt);
  state.projectiles = world.projectiles;
  state.slicks = world.slicks;
  state.ranked = rankRacers(state.racers);
  audio.setEngine(Math.min(1, Math.abs(p.forwardSpeed || 0) / 560), p.drifting);
  if (p.finished && state.finishAt !== null && state.time - state.finishAt > 2.6) {
    state.phase = 'results';
  }
}

function updateCamera(dt) {
  const p = player();
  const lookX = p.x + p.vx * 0.34;
  const lookY = p.y + p.vy * 0.34;
  const k = state.phase === 'title' ? 0.02 : Math.min(1, dt * 4.2);
  state.cam.x += (lookX - state.cam.x) * k;
  state.cam.y += (lookY - state.cam.y) * k;
}

function render() {
  drawWorld(ctx, state.cam, VIEW, scenery, state.crates, state.slicks, state.time);
  drawParticles(ctx, state.cam, VIEW, state.particles);
  const byY = [...state.racers].sort((a, b) => a.y - b.y);
  for (const racer of byY) drawKart(ctx, state.cam, VIEW, racer, state.time);
  drawProjectiles(ctx, state.cam, VIEW, state.projectiles, state.time);

  if (state.phase === 'title') {
    drawTitle(ctx, VIEW, state.time);
    return;
  }
  drawHud(ctx, VIEW, {
    player: player(), ranked: state.ranked,
    raceTime: state.raceTime, totalLaps: TOTAL_LAPS, time: state.time,
  });

  if (state.phase === 'countdown') {
    const n = Math.ceil(state.countdown - 0.6);
    if (state.countdown > 0.6) {
      drawCenterBanner(ctx, VIEW, String(Math.max(1, n)), 'Get ready…', '#ffffff', 1.25);
    } else {
      drawCenterBanner(ctx, VIEW, 'GO!', '', '#37d67a', 1.25);
    }
  } else if (state.banner && state.time < state.banner.until) {
    drawCenterBanner(ctx, VIEW, state.banner.text, state.banner.sub, state.banner.color, 0.72);
  }

  const p = player();
  if (state.phase === 'racing' && !p.finished && p.speed > 150) {
    const trackAngle = pointAt(p.sampleIndex, 0).angle;
    let d = p.angle - trackAngle;
    while (d > Math.PI) d -= Math.PI * 2;
    while (d < -Math.PI) d += Math.PI * 2;
    if (Math.abs(d) > 2.25) drawCenterBanner(ctx, VIEW, '⚠ WRONG WAY!', '', '#ff4757', 0.6);
  }

  if (state.paused) {
    ctx.fillStyle = 'rgba(4,26,42,0.55)';
    ctx.fillRect(0, 0, VIEW.w, VIEW.h);
    drawCenterBanner(ctx, VIEW, 'PAUSED', 'P to resume · R to restart', '#ffffff', 0.9);
  }
  if (state.phase === 'results') drawResults(ctx, VIEW, state.ranked, p);
}

// ---- Screenshot staging: real game state, posed at the moments the brief
// asks to see. Physics is frozen so the frame is stable to capture.
function placeRacer(racer, sample, lateral, extra = {}) {
  const p = pointAt(sample, lateral);
  racer.x = p.x; racer.y = p.y;
  racer.angle = p.angle + (extra.angleOffset || 0);
  racer.sampleIndex = ((Math.round(sample) % SAMPLE_COUNT) + SAMPLE_COUNT) % SAMPLE_COUNT;
  racer.progress = extra.progress ?? sample;
  racer.lap = extra.lap ?? 2;
  racer.vx = Math.cos(racer.angle) * (extra.speed ?? 400);
  racer.vy = Math.sin(racer.angle) * (extra.speed ?? 400);
  racer.forwardSpeed = extra.speed ?? 400;
  racer.speed = Math.abs(extra.speed ?? 400);
  Object.assign(racer, extra.fields || {});
}

function stageShot(name) {
  resetRace();
  state.phase = 'racing';
  state.raceTime = 83.4;
  const [you, mira, juno, kai, vex, sol, bram, otto] = state.racers;
  if (name === 'grid') {
    state.phase = 'countdown';
    state.countdown = 3.2;
    state.raceTime = 0;
    state.cam.x = you.x + 150;
    state.cam.y = you.y - 20;
    you.item = null;
  } else if (name === 'item') {
    placeRacer(you, 274, -30, { lap: 2, progress: SAMPLE_COUNT + 274, fields: { item: 'triple', itemCharges: 2, boostTimer: 1.2, shieldTimer: 6 } });
    placeRacer(mira, 292, 44, { lap: 2, progress: SAMPLE_COUNT + 292, fields: { spinTimer: 0.9 } });
    placeRacer(juno, 286, -72, { lap: 2, progress: SAMPLE_COUNT + 286 });
    placeRacer(kai, 258, 58, { lap: 2, progress: SAMPLE_COUNT + 258 });
    placeRacer(vex, 246, -58, { lap: 2, progress: SAMPLE_COUNT + 246 });
    placeRacer(sol, 232, 30, { lap: 2, progress: SAMPLE_COUNT + 232 });
    placeRacer(bram, 218, -36, { lap: 2, progress: SAMPLE_COUNT + 218 });
    placeRacer(otto, 204, 52, { lap: 2, progress: SAMPLE_COUNT + 204 });
    state.projectiles = [{
      x: you.x + Math.cos(you.angle) * 150, y: you.y + Math.sin(you.angle) * 150,
      angle: you.angle, speed: 620, owner: you, target: mira, life: 4,
    }];
    world.projectiles = state.projectiles;
    state.cam.x = you.x + Math.cos(you.angle) * 90;
    state.cam.y = you.y + Math.sin(you.angle) * 90;
    for (let i = 0; i < 26; i++) emitKartFx(you, 0.5);
  } else if (name === 'finish') {
    state.raceTime = 147.8;
    placeRacer(you, 24, -18, { lap: 3, progress: TOTAL_LAPS * SAMPLE_COUNT + 24, fields: { finished: true, finishTime: 147.8, bestLap: 47.9, boostTimer: 0.8 } });
    placeRacer(mira, SAMPLE_COUNT - 26, 52, { lap: 3, progress: TOTAL_LAPS * SAMPLE_COUNT - 26 });
    placeRacer(juno, SAMPLE_COUNT - 44, -58, { lap: 3, progress: TOTAL_LAPS * SAMPLE_COUNT - 44 });
    placeRacer(kai, SAMPLE_COUNT - 66, 24, { lap: 3, progress: TOTAL_LAPS * SAMPLE_COUNT - 66 });
    placeRacer(vex, SAMPLE_COUNT - 88, -30, { lap: 3, progress: TOTAL_LAPS * SAMPLE_COUNT - 88 });
    placeRacer(sol, SAMPLE_COUNT - 110, 60, { lap: 3, progress: TOTAL_LAPS * SAMPLE_COUNT - 110 });
    placeRacer(bram, SAMPLE_COUNT - 132, -52, { lap: 3, progress: TOTAL_LAPS * SAMPLE_COUNT - 132 });
    placeRacer(otto, SAMPLE_COUNT - 154, 10, { lap: 3, progress: TOTAL_LAPS * SAMPLE_COUNT - 154 });
    state.cam.x = you.x - 110;
    state.cam.y = you.y - 64;
    showBanner('FINISH!', 'You crossed first — 1st place', '#ffd94d', 999);
    for (let i = 0; i < 110; i++) {
      spawnParticle(state.particles, you.x + (Math.random() - 0.5) * 520,
        you.y - 40 - Math.random() * 240, {
          color: ['#ff4757', '#ffd94d', '#2fb7ff', '#37d67a', '#c86bff'][i % 5],
          size: 5, life: 9, grow: 0,
        });
    }
  } else { // cover: mid-drift, rival alongside, item row dead ahead
    placeRacer(you, 100, 26, {
      lap: 2, progress: SAMPLE_COUNT + 100, angleOffset: 0.5,
      fields: { drifting: true, driftDir: 1, driftCharge: 1.9, driftTier: 2, steerVis: 0.9, item: 'comet', itemCharges: 1 },
    });
    placeRacer(mira, 107, -58, { lap: 2, progress: SAMPLE_COUNT + 107, angleOffset: 0.34, fields: { drifting: true, driftDir: 1, driftCharge: 1.1, driftTier: 1, steerVis: 0.8 } });
    placeRacer(juno, 92, -66, { lap: 2, progress: SAMPLE_COUNT + 92, angleOffset: 0.28, fields: { drifting: true, driftDir: 1, driftCharge: 0.9, driftTier: 1, steerVis: 0.7 } });
    placeRacer(kai, 88, 64, { lap: 2, progress: SAMPLE_COUNT + 88 });
    placeRacer(vex, 84, -40, { lap: 2, progress: SAMPLE_COUNT + 84 });
    placeRacer(sol, 80, 46, { lap: 2, progress: SAMPLE_COUNT + 80 });
    placeRacer(bram, 76, -62, { lap: 2, progress: SAMPLE_COUNT + 76 });
    placeRacer(otto, 72, 28, { lap: 2, progress: SAMPLE_COUNT + 72 });
    state.cam.x = you.x + Math.cos(you.angle) * 34;
    state.cam.y = you.y + Math.sin(you.angle) * 34;
    for (let i = 0; i < 30; i++) {
      spawnParticle(state.particles,
        you.x - Math.cos(you.angle) * (34 + Math.random() * 110) + (Math.random() - 0.5) * 44,
        you.y - Math.sin(you.angle) * (34 + Math.random() * 110) + (Math.random() - 0.5) * 44,
        { color: 'rgba(240,240,245,0.62)', size: 7 + Math.random() * 8, life: 9, grow: 0 });
    }
  }
  state.ranked = rankRacers(state.racers);
}

// ---- Input wiring.
window.addEventListener('keydown', (e) => {
  const key = e.key.toLowerCase();
  if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' '].includes(key)) e.preventDefault();
  if (e.repeat) return;
  keys.add(key === ' ' ? 'space' : key);
  audio.ensureStarted();
  if (state.phase === 'title' && (key === 'enter' || key === ' ')) startCountdown();
  else if (key === 'r' && state.phase !== 'title') startCountdown();
  else if (key === 'p' || key === 'escape') {
    if (state.phase === 'racing') state.paused = !state.paused;
  } else if (key === 'm') {
    showBanner(audio.toggleMute() ? 'MUTED' : 'SOUND ON', '', '#ffffff', 1.0);
  } else if ((key === ' ' || key === 'e') && state.phase === 'racing' && !state.paused) {
    useItem(player(), world);
  }
});
window.addEventListener('keyup', (e) => {
  const key = e.key.toLowerCase();
  keys.delete(key === ' ' ? 'space' : key);
});
canvas.addEventListener('pointerdown', (e) => {
  audio.ensureStarted();
  pointer.down = true;
  pointer.x = e.clientX;
  pointer.y = e.clientY;
  const rect = canvas.getBoundingClientRect();
  const sx = (e.clientX - rect.left) / rect.width * VIEW.w;
  const sy = (e.clientY - rect.top) / rect.height * VIEW.h;
  if (state.phase === 'title') { startCountdown(); return; }
  if (state.phase === 'results') { startCountdown(); return; }
  // Clicking the item slot fires the item; holding elsewhere steers.
  if (sx < 150 && sy > VIEW.h - 150 && state.phase === 'racing') useItem(player(), world);
});
window.addEventListener('pointermove', (e) => { pointer.x = e.clientX; pointer.y = e.clientY; });
window.addEventListener('pointerup', () => { pointer.down = false; });

// ---- Main loop with fixed-step physics for stable handling.
resetRace();
if (shot) stageShot(shot);
let last = performance.now();
let accumulator = 0;
function frame(now) {
  requestAnimationFrame(frame);
  let dt = Math.min(0.1, (now - last) / 1000);
  last = now;
  state.time += dt;
  if (!state.paused && !shot) {
    if (state.phase === 'countdown') {
      state.countdown -= dt;
      const n = Math.ceil(state.countdown - 0.6);
      if (n !== state.lastCountBeep && n >= 0) {
        state.lastCountBeep = n;
        audio.countdown(n === 0);
      }
      if (state.countdown <= 0) {
        state.phase = 'racing';
        showBanner('GO!', '', '#37d67a', 0.9);
        for (const r of state.racers) r.lapStart = 0;
      }
      updateCamera(dt);
    } else if (state.phase === 'racing' || state.phase === 'results') {
      accumulator += dt;
      const step = 1 / 120;
      while (accumulator >= step) {
        stepRace(step);
        accumulator -= step;
      }
      updateCamera(dt);
    } else {
      updateCamera(dt);
    }
    updateParticles(state.particles, dt);
  } else if (shot) {
    // Gentle particle drift keeps staged frames alive without moving karts.
    for (const p of state.particles) { p.x += p.vx * dt * 0.2; p.y += p.vy * dt * 0.2; }
  }
  render();
}
requestAnimationFrame(frame);
