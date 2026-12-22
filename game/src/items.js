// items.js — the pickup economy: position-weighted item rolls so trailing
// racers get comeback tools, plus comet projectiles and oil slicks.

export const ITEM_DEFS = {
  boost:  { name: 'Ember Boost',   icon: '🔥', color: '#ff7a2f' },
  triple: { name: 'Triple Ember',  icon: '🔥', color: '#ffb02f' },
  shield: { name: 'Tide Shield',   icon: '🫧', color: '#39c6e8' },
  comet:  { name: 'Homing Comet',  icon: '☄️', color: '#c86bff' },
  slick:  { name: 'Ink Slick',     icon: '🖤', color: '#3a3f52' },
  surge:  { name: 'Lantern Surge', icon: '🏮', color: '#ffd94d' },
};

// Leaders mostly defend; the back of the field gets the big swings.
export function rollItem(position, fieldSize) {
  const backness = fieldSize <= 1 ? 0 : (position - 1) / (fieldSize - 1);
  const table = [
    ['shield', 26 - backness * 14],
    ['slick', 20 - backness * 8],
    ['comet', 14 + backness * 16],
    ['boost', 24 + backness * 6],
    ['triple', 6 + backness * 20],
    ['surge', Math.max(0, backness - 0.55) * 34],
  ];
  let total = 0;
  for (const [, w] of table) total += Math.max(0, w);
  let roll = Math.random() * total;
  for (const [id, w] of table) {
    roll -= Math.max(0, w);
    if (roll <= 0) return id;
  }
  return 'boost';
}

// Fire the held item. `world` carries racers, projectiles, slicks, fx hooks.
export function useItem(racer, world) {
  if (!racer.item || racer.spinTimer > 0 || racer.finished) return false;
  const id = racer.item;
  if (id === 'triple') {
    racer.boostTimer = Math.max(racer.boostTimer, 1.15);
    racer.itemCharges -= 1;
    if (racer.itemCharges <= 0) racer.item = null;
    world.onBoost(racer);
    return true;
  }
  racer.item = null;
  switch (id) {
    case 'boost':
      racer.boostTimer = Math.max(racer.boostTimer, 1.5);
      world.onBoost(racer);
      break;
    case 'surge':
      racer.surgeTimer = 5.5;
      racer.boostTimer = Math.max(racer.boostTimer, 5.5);
      world.onBoost(racer);
      break;
    case 'shield':
      racer.shieldTimer = 9;
      world.onShield(racer);
      break;
    case 'comet': {
      const target = world.racers
        .filter((r) => r !== racer && !r.finished && r.progress > racer.progress)
        .sort((a, b) => a.progress - b.progress)[0] || null;
      world.projectiles.push({
        x: racer.x + Math.cos(racer.angle) * 44,
        y: racer.y + Math.sin(racer.angle) * 44,
        angle: racer.angle, speed: 620, owner: racer, target, life: 6,
      });
      world.onLaunch(racer);
      break;
    }
    case 'slick':
      world.slicks.push({
        x: racer.x - Math.cos(racer.angle) * 52,
        y: racer.y - Math.sin(racer.angle) * 52,
        owner: racer, age: 0, life: 26,
      });
      break;
  }
  return true;
}

export function updateProjectiles(world, dt) {
  for (const p of world.projectiles) {
    p.life -= dt;
    if (p.target && !p.target.finished) {
      const want = Math.atan2(p.target.y - p.y, p.target.x - p.x);
      let d = want - p.angle;
      while (d > Math.PI) d -= Math.PI * 2;
      while (d < -Math.PI) d += Math.PI * 2;
      p.angle += Math.max(-3.4 * dt, Math.min(3.4 * dt, d));
    }
    p.x += Math.cos(p.angle) * p.speed * dt;
    p.y += Math.sin(p.angle) * p.speed * dt;
    world.spawnTrail(p.x, p.y, '#c86bff');
    for (const r of world.racers) {
      if (r === p.owner || r.finished || p.life <= 0) continue;
      if (Math.hypot(r.x - p.x, r.y - p.y) < 40) {
        p.life = 0;
        world.hitRacer(r, p.owner);
      }
    }
  }
  world.projectiles = world.projectiles.filter((p) => p.life > 0);
}

export function updateSlicks(world, dt) {
  for (const s of world.slicks) {
    s.age += dt;
    if (s.age < 0.8) continue;
    for (const r of world.racers) {
      if (r.finished || r.spinTimer > 0) continue;
      if (Math.hypot(r.x - s.x, r.y - s.y) < 34) {
        s.life = 0;
        world.hitRacer(r, s.owner);
      }
    }
  }
  world.slicks = world.slicks.filter((s) => s.age < s.life);
}
