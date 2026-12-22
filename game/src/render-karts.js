// render-karts.js — drawing the karts themselves: chunky top-down bodies
// with drivers, spinning wheels, drift sparks, boost flames, shield
// bubbles, name tags and the particle layer they throw up.

import { roundRect } from './render-world.js';

export function makeParticles() {
  return [];
}

export function spawnParticle(particles, x, y, opts = {}) {
  if (particles.length > 420) particles.splice(0, particles.length - 420);
  particles.push({
    x, y,
    vx: opts.vx ?? (Math.random() - 0.5) * 90,
    vy: opts.vy ?? (Math.random() - 0.5) * 90,
    life: opts.life ?? 0.55,
    maxLife: opts.life ?? 0.55,
    size: opts.size ?? 7,
    color: opts.color ?? 'rgba(255,255,255,0.8)',
    grow: opts.grow ?? 14,
    gravity: opts.gravity ?? 0,
  });
}

export function updateParticles(particles, dt) {
  for (const p of particles) {
    p.life -= dt;
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.vy += p.gravity * dt;
    p.size += p.grow * dt;
  }
  for (let i = particles.length - 1; i >= 0; i--) {
    if (particles[i].life <= 0) particles.splice(i, 1);
  }
}

export function drawParticles(ctx, cam, view, particles) {
  ctx.save();
  ctx.translate(view.w / 2, view.h / 2);
  for (const p of particles) {
    const alpha = Math.max(0, p.life / p.maxLife);
    ctx.globalAlpha = alpha;
    ctx.fillStyle = p.color;
    ctx.beginPath();
    ctx.arc(p.x - cam.x, p.y - cam.y, Math.max(1, p.size), 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
  ctx.globalAlpha = 1;
}

export function drawProjectiles(ctx, cam, view, projectiles, time) {
  ctx.save();
  ctx.translate(view.w / 2, view.h / 2);
  for (const p of projectiles) {
    ctx.save();
    ctx.translate(p.x - cam.x, p.y - cam.y);
    ctx.rotate(p.angle);
    const glow = ctx.createRadialGradient(0, 0, 2, 0, 0, 40);
    glow.addColorStop(0, 'rgba(230,170,255,0.95)');
    glow.addColorStop(0.4, 'rgba(200,107,255,0.55)');
    glow.addColorStop(1, 'rgba(200,107,255,0)');
    ctx.fillStyle = glow;
    ctx.beginPath(); ctx.arc(0, 0, 40, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#f3d9ff';
    ctx.beginPath(); ctx.arc(0, 0, 13, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#8e3fd6';
    ctx.beginPath();
    ctx.moveTo(-8, 0); ctx.lineTo(-42 - Math.sin(time * 30) * 8, -9); ctx.lineTo(-34, 0);
    ctx.lineTo(-42 - Math.cos(time * 30) * 8, 9);
    ctx.closePath(); ctx.fill();
    ctx.restore();
  }
  ctx.restore();
}

export function drawKart(ctx, cam, view, racer, time) {
  const x = racer.x - cam.x + view.w / 2;
  const y = racer.y - cam.y + view.h / 2;
  if (x < -120 || x > view.w + 120 || y < -120 || y > view.h + 120) return;

  ctx.save();
  ctx.translate(x, y);

  // Ground shadow stays unrotated so the kart feels lifted off the road.
  ctx.fillStyle = 'rgba(10,14,24,0.32)';
  ctx.beginPath();
  ctx.ellipse(5, 13, 34, 17, 0, 0, Math.PI * 2);
  ctx.fill();

  ctx.rotate(racer.angle);
  const surge = racer.surgeTimer > 0;
  const body = surge && Math.floor(time * 14) % 2 === 0 ? '#ffd94d' : racer.body;

  // Boost flames behind the exhausts.
  if (racer.boostTimer > 0) {
    for (const side of [-11, 11]) {
      const len = 44 + Math.sin(time * 42 + side) * 13;
      const flame = ctx.createLinearGradient(-26, side, -26 - len, side);
      flame.addColorStop(0, 'rgba(255,240,170,0.95)');
      flame.addColorStop(0.45, 'rgba(255,140,47,0.9)');
      flame.addColorStop(1, 'rgba(255,71,87,0)');
      ctx.fillStyle = flame;
      ctx.beginPath();
      ctx.moveTo(-25, side - 8);
      ctx.lineTo(-26 - len, side);
      ctx.lineTo(-25, side + 8);
      ctx.closePath(); ctx.fill();
    }
  }

  // Wheels, front pair visibly steering.
  ctx.fillStyle = '#171a21';
  const wheel = (wx, wy, steer) => {
    ctx.save();
    ctx.translate(wx, wy);
    ctx.rotate(steer * 0.42);
    roundRect(ctx, -11, -7, 22, 14, 5);
    ctx.fill();
    ctx.fillStyle = '#39404f';
    roundRect(ctx, -6, -4, 12, 8, 3);
    ctx.fill();
    ctx.fillStyle = '#171a21';
    ctx.restore();
  };
  wheel(20, -23, racer.steerVis);
  wheel(20, 23, racer.steerVis);
  wheel(-19, -24, 0);
  wheel(-19, 24, 0);

  // Body: nose cone, side pods, seat and rear wing.
  ctx.fillStyle = shade(body, -34);
  roundRect(ctx, -30, -21, 58, 42, 15);
  ctx.fill();
  ctx.fillStyle = body;
  roundRect(ctx, -29, -19, 56, 38, 14);
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(27, -13);
  ctx.quadraticCurveTo(46, 0, 27, 13);
  ctx.quadraticCurveTo(33, 0, 27, -13);
  ctx.fill();
  ctx.fillStyle = racer.accent;
  roundRect(ctx, 8, -19, 15, 38, 6);
  ctx.fill();
  ctx.fillStyle = shade(body, -18);
  roundRect(ctx, -34, -27, 12, 54, 5);
  ctx.fill();
  ctx.fillStyle = racer.accent;
  ctx.font = '900 13px "Trebuchet MS", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.save();
  ctx.translate(-28, 0);
  ctx.rotate(Math.PI / 2);
  ctx.fillText(String(racer.index + 1), 0, 1);
  ctx.restore();

  // Driver: suit, arms to the wheel, helmet with visor stripe.
  ctx.fillStyle = shade(racer.accent, -10);
  ctx.beginPath(); ctx.arc(-4, 0, 13, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = shade(racer.accent, -26);
  ctx.lineWidth = 6;
  ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(-2, -9); ctx.lineTo(11, -8); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(-2, 9); ctx.lineTo(11, 8); ctx.stroke();
  ctx.strokeStyle = '#232733';
  ctx.lineWidth = 4;
  ctx.beginPath(); ctx.arc(13, 0, 8, -1.2, 1.2); ctx.stroke();
  const helmet = ctx.createRadialGradient(-8, -5, 2, -4, 0, 15);
  helmet.addColorStop(0, '#ffffff');
  helmet.addColorStop(0.35, body);
  helmet.addColorStop(1, shade(body, -42));
  ctx.fillStyle = helmet;
  ctx.beginPath(); ctx.arc(-4, 0, 12.5, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = 'rgba(20,28,44,0.94)';
  roundRect(ctx, 0, -9, 9, 18, 5);
  ctx.fill();
  ctx.fillStyle = 'rgba(160,220,255,0.75)';
  roundRect(ctx, 5, -7, 3, 6, 2);
  ctx.fill();
  ctx.fillStyle = racer.accent;
  roundRect(ctx, -16, -3, 10, 6, 3);
  ctx.fill();

  // Drift sparks at the rear wheels, colour-coded by charge tier.
  if (racer.drifting) {
    const colors = ['#ffffff', '#39c6e8', '#ffb02f'];
    ctx.fillStyle = colors[racer.driftTier] || '#ffffff';
    for (let i = 0; i < 7; i++) {
      const a = Math.PI + (Math.random() - 0.5) * 1.5;
      const d = 24 + Math.random() * 26;
      ctx.beginPath();
      ctx.arc(-20 + Math.cos(a) * d, (i % 2 ? -22 : 22) + Math.sin(a) * d * 0.5,
        2.4 + Math.random() * 2.6, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.restore();

  // Shield bubble and spin stars live in screen space, unrotated.
  if (racer.shieldTimer > 0) {
    ctx.save();
    ctx.translate(x, y);
    const bubble = ctx.createRadialGradient(-14, -16, 6, 0, 0, 52);
    bubble.addColorStop(0, 'rgba(190,240,255,0.5)');
    bubble.addColorStop(0.75, 'rgba(57,198,232,0.20)');
    bubble.addColorStop(1, 'rgba(57,198,232,0.45)');
    ctx.fillStyle = bubble;
    ctx.beginPath(); ctx.arc(0, 0, 50, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = 'rgba(190,240,255,0.85)';
    ctx.lineWidth = 2.5;
    ctx.stroke();
    ctx.restore();
  }
  if (racer.spinTimer > 0) {
    ctx.save();
    ctx.translate(x, y - 40);
    ctx.fillStyle = '#ffd94d';
    ctx.font = '20px sans-serif';
    ctx.textAlign = 'center';
    for (let i = 0; i < 3; i++) {
      const a = time * 7 + (i / 3) * Math.PI * 2;
      ctx.fillText('★', Math.cos(a) * 24, Math.sin(a) * 8);
    }
    ctx.restore();
  }

  // Name tag: rivals labelled, the player gets a bouncing marker instead.
  ctx.save();
  ctx.translate(x, y - 52);
  if (racer.isPlayer) {
    const bounce = Math.sin(time * 5) * 4;
    ctx.fillStyle = '#ffd94d';
    ctx.strokeStyle = 'rgba(90,50,0,0.8)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(0, -2 + bounce);
    ctx.lineTo(-11, -20 + bounce);
    ctx.lineTo(11, -20 + bounce);
    ctx.closePath(); ctx.fill(); ctx.stroke();
  } else {
    ctx.font = '800 13px "Trebuchet MS", sans-serif';
    const w = ctx.measureText(racer.name).width + 16;
    ctx.fillStyle = 'rgba(10,22,36,0.62)';
    roundRect(ctx, -w / 2, -12, w, 22, 11);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(racer.name, 0, 0);
  }
  ctx.restore();
}

function shade(hex, amount) {
  const n = parseInt(hex.slice(1), 16);
  const clamp = (v) => Math.max(0, Math.min(255, v));
  const r = clamp((n >> 16) + amount);
  const g = clamp(((n >> 8) & 0xff) + amount);
  const b = clamp((n & 0xff) + amount);
  return `rgb(${r},${g},${b})`;
}
