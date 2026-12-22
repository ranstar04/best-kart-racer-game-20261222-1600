// render-world.js — painting the Lantern Coast: sea, island, asphalt with
// red-white kerbs, the sandy shortcut, boost pads, item crates and scenery.

import {
  BOOST_PADS, CENTERLINE, SAMPLE_COUNT, SHORTCUT, SHORTCUT_WIDTH, TRACK_WIDTH, pointAt,
} from './track-data.js';

function traceCenterline(ctx, cam, step = 3) {
  ctx.beginPath();
  for (let i = 0; i <= SAMPLE_COUNT; i += step) {
    const p = CENTERLINE[i % SAMPLE_COUNT];
    const x = p.x - cam.x, y = p.y - cam.y;
    if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
  }
  ctx.closePath();
}

function strokePath(ctx, width, style, dash = null) {
  ctx.save();
  ctx.lineWidth = width;
  ctx.strokeStyle = style;
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  if (dash) ctx.setLineDash(dash);
  ctx.stroke();
  ctx.restore();
}

export function drawWorld(ctx, cam, view, scenery, crates, slicks, time) {
  // Sea with slow-moving light bands.
  const sea = ctx.createLinearGradient(0, 0, 0, view.h);
  sea.addColorStop(0, '#0e7d9b');
  sea.addColorStop(0.55, '#0a5f83');
  sea.addColorStop(1, '#074a6e');
  ctx.fillStyle = sea;
  ctx.fillRect(0, 0, view.w, view.h);
  ctx.save();
  ctx.strokeStyle = 'rgba(255,255,255,0.10)';
  ctx.lineWidth = 3;
  for (let i = 0; i < 9; i++) {
    const y = ((i * 173 + time * 14) % (view.h + 120)) - 60;
    ctx.beginPath();
    for (let x = -20; x <= view.w + 20; x += 46) {
      const yy = y + Math.sin(x * 0.012 + i * 2.1 + time * 0.7) * 7;
      if (x === -20) ctx.moveTo(x, yy); else ctx.lineTo(x, yy);
    }
    ctx.stroke();
  }
  ctx.restore();

  ctx.save();
  ctx.translate(view.w / 2, view.h / 2);

  // The island: sand rim, then grass with mowing stripes.
  ctx.beginPath();
  ctx.ellipse(-cam.x, -cam.y, 1520, 1160, -0.04, 0, Math.PI * 2);
  ctx.fillStyle = '#f2d492';
  ctx.fill();
  ctx.beginPath();
  ctx.ellipse(-cam.x, -cam.y, 1440, 1085, -0.04, 0, Math.PI * 2);
  const grass = ctx.createRadialGradient(-cam.x, -cam.y, 200, -cam.x, -cam.y, 1450);
  grass.addColorStop(0, '#57b84e');
  grass.addColorStop(0.7, '#3f9e46');
  grass.addColorStop(1, '#2f843c');
  ctx.fillStyle = grass;
  ctx.fill();
  ctx.save();
  ctx.clip();
  ctx.fillStyle = 'rgba(255,255,255,0.055)';
  for (let i = -16; i < 16; i++) {
    if (i % 2 === 0) continue;
    ctx.fillRect(-cam.x + i * 120, -cam.y - 1150, 120, 2300);
  }
  ctx.restore();

  // Sandy shortcut lane, drawn under the main road so its mouths tuck in.
  ctx.beginPath();
  SHORTCUT.forEach((p, i) => {
    const x = p.x - cam.x, y = p.y - cam.y;
    if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
  });
  strokePath(ctx, SHORTCUT_WIDTH + 16, '#d9b26a');
  ctx.beginPath();
  SHORTCUT.forEach((p, i) => {
    const x = p.x - cam.x, y = p.y - cam.y;
    if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
  });
  strokePath(ctx, SHORTCUT_WIDTH, '#ecc987');
  // Shortcut chevrons point the way through.
  ctx.save();
  ctx.fillStyle = 'rgba(146,96,32,0.75)';
  for (let i = 0; i < 7; i++) {
    const t = 0.1 + i * 0.13;
    const seg = Math.min(SHORTCUT.length - 2, Math.floor(t * (SHORTCUT.length - 1)));
    const local = t * (SHORTCUT.length - 1) - seg;
    const a = SHORTCUT[seg], b = SHORTCUT[seg + 1];
    const x = a.x + (b.x - a.x) * local - cam.x;
    const y = a.y + (b.y - a.y) * local - cam.y;
    const ang = Math.atan2(b.y - a.y, b.x - a.x);
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(ang);
    ctx.beginPath();
    ctx.moveTo(20, 0); ctx.lineTo(-12, -17); ctx.lineTo(-4, 0); ctx.lineTo(-12, 17);
    ctx.closePath(); ctx.fill();
    ctx.restore();
  }
  ctx.restore();
  drawShortcutSign(ctx, cam);

  // Kerbs first (red, then white dashes over), then asphalt, then edge lines.
  traceCenterline(ctx, cam);
  strokePath(ctx, TRACK_WIDTH + 34, '#e8453c');
  traceCenterline(ctx, cam);
  strokePath(ctx, TRACK_WIDTH + 34, '#f7f3e8', [64, 64]);
  traceCenterline(ctx, cam);
  const asphalt = ctx.createLinearGradient(0, -view.h / 2, 0, view.h / 2);
  asphalt.addColorStop(0, '#4a4f5e');
  asphalt.addColorStop(1, '#383d4b');
  strokePath(ctx, TRACK_WIDTH, asphalt);
  traceCenterline(ctx, cam);
  strokePath(ctx, TRACK_WIDTH - 14, 'rgba(255,255,255,0.16)');
  traceCenterline(ctx, cam);
  strokePath(ctx, 5, 'rgba(255,235,170,0.55)', [46, 54]);

  drawStartLine(ctx, cam);
  drawBoostPads(ctx, cam, time);
  drawSlicks(ctx, cam, slicks);
  drawItemCrates(ctx, cam, crates, time);
  for (const item of scenery) drawSceneryItem(ctx, cam, item, time);

  ctx.restore();
}

function drawStartLine(ctx, cam) {
  const p = pointAt(0, 0);
  ctx.save();
  ctx.translate(p.x - cam.x, p.y - cam.y);
  ctx.rotate(p.angle);
  const rows = 2, cols = 12, cell = TRACK_WIDTH / cols;
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      ctx.fillStyle = (r + c) % 2 === 0 ? '#15181f' : '#f7f3e8';
      ctx.fillRect(-cell / 2 + r * cell, -TRACK_WIDTH / 2 + c * cell, cell, cell);
    }
  }
  // Start gantry posts with a banner.
  ctx.fillStyle = '#243447';
  ctx.fillRect(-10, -TRACK_WIDTH / 2 - 46, 20, 34);
  ctx.fillRect(-10, TRACK_WIDTH / 2 + 12, 20, 34);
  ctx.restore();
  ctx.save();
  ctx.translate(p.x - cam.x, p.y - cam.y);
  ctx.rotate(p.angle + Math.PI / 2);
  ctx.fillStyle = '#ff4757';
  roundRect(ctx, -TRACK_WIDTH / 2 - 26, -17, TRACK_WIDTH + 52, 34, 9);
  ctx.fill();
  ctx.fillStyle = '#fff7df';
  ctx.font = '900 21px "Trebuchet MS", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('★ EMBER COVE ★', 0, 1);
  ctx.restore();
}

function drawBoostPads(ctx, cam, time) {
  for (const pad of BOOST_PADS) {
    ctx.save();
    ctx.translate(pad.x - cam.x, pad.y - cam.y);
    ctx.rotate(pad.angle);
    const pulse = 0.75 + Math.sin(time * 6 + pad.index) * 0.25;
    ctx.fillStyle = `rgba(255,122,47,${0.34 * pulse})`;
    roundRect(ctx, -52, -42, 104, 84, 14);
    ctx.fill();
    ctx.fillStyle = '#ff8a2f';
    for (let i = 0; i < 3; i++) {
      const x = -34 + i * 30;
      ctx.beginPath();
      ctx.moveTo(x + 20, 0); ctx.lineTo(x - 8, -26); ctx.lineTo(x, 0); ctx.lineTo(x - 8, 26);
      ctx.closePath(); ctx.fill();
    }
    ctx.restore();
  }
}

function drawSlicks(ctx, cam, slicks) {
  for (const s of slicks) {
    ctx.save();
    ctx.translate(s.x - cam.x, s.y - cam.y);
    ctx.fillStyle = 'rgba(18,20,32,0.88)';
    ctx.beginPath();
    ctx.ellipse(0, 0, 34, 25, s.age, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(140,170,255,0.35)';
    ctx.beginPath();
    ctx.ellipse(-9, -7, 13, 6, -0.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
}

function drawItemCrates(ctx, cam, crates, time) {
  for (const crate of crates) {
    if (!crate.active) continue;
    const bob = Math.sin(time * 3.2 + crate.bob) * 5;
    ctx.save();
    ctx.translate(crate.x - cam.x, crate.y - cam.y + bob);
    ctx.fillStyle = 'rgba(0,0,0,0.25)';
    ctx.beginPath();
    ctx.ellipse(0, 26 - bob, 24, 8, 0, 0, Math.PI * 2);
    ctx.fill();
    const glow = ctx.createRadialGradient(0, 0, 4, 0, 0, 46);
    glow.addColorStop(0, 'rgba(255,217,77,0.65)');
    glow.addColorStop(1, 'rgba(255,217,77,0)');
    ctx.fillStyle = glow;
    ctx.beginPath(); ctx.arc(0, 0, 46, 0, Math.PI * 2); ctx.fill();
    ctx.rotate(Math.sin(time * 2 + crate.bob) * 0.12);
    const grad = ctx.createLinearGradient(-24, -24, 24, 24);
    grad.addColorStop(0, '#ffe98a');
    grad.addColorStop(0.55, '#ffb02f');
    grad.addColorStop(1, '#ff7a2f');
    ctx.fillStyle = grad;
    roundRect(ctx, -24, -24, 48, 48, 10);
    ctx.fill();
    ctx.strokeStyle = '#fff3c4';
    ctx.lineWidth = 3;
    ctx.stroke();
    ctx.fillStyle = '#7a3c00';
    ctx.font = '900 34px "Trebuchet MS", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('?', 0, 2);
    ctx.restore();
  }
}

function drawShortcutSign(ctx, cam) {
  const mouth = SHORTCUT[0];
  ctx.save();
  ctx.translate(mouth.x - 92 - cam.x, mouth.y - 66 - cam.y);
  ctx.rotate(-0.1);
  ctx.fillStyle = '#6b4423';
  ctx.fillRect(-4, 8, 8, 34);
  ctx.fillStyle = '#8a5a2b';
  roundRect(ctx, -74, -24, 148, 38, 8);
  ctx.fill();
  ctx.strokeStyle = '#5e3c17';
  ctx.lineWidth = 3;
  ctx.stroke();
  ctx.fillStyle = '#fff3c4';
  ctx.font = '900 19px "Trebuchet MS", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('SHORTCUT →', 0, -4);
  ctx.restore();
}

function drawSceneryItem(ctx, cam, item, time) {
  const x = item.x - cam.x, y = item.y - cam.y;
  if (x < -760 || x > 760 || y < -500 || y > 500) return;
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(item.scale, item.scale);
  if (item.kind === 'palm') {
    ctx.fillStyle = 'rgba(0,0,0,0.18)';
    ctx.beginPath(); ctx.ellipse(12, 10, 30, 10, 0.4, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#8a5a2b';
    ctx.lineWidth = 9;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(0, 8);
    ctx.quadraticCurveTo(item.lean * 30, -26, item.lean * 46, -52);
    ctx.stroke();
    const topX = item.lean * 46, topY = -52;
    for (let i = 0; i < 7; i++) {
      const a = (i / 7) * Math.PI * 2 + item.hue * 2 + Math.sin(time * 1.3 + item.x) * 0.04;
      ctx.strokeStyle = i % 2 ? '#2f9e4f' : '#3cb85c';
      ctx.lineWidth = 7;
      ctx.beginPath();
      ctx.moveTo(topX, topY);
      ctx.quadraticCurveTo(
        topX + Math.cos(a) * 34, topY + Math.sin(a) * 20 - 12,
        topX + Math.cos(a) * 54, topY + Math.sin(a) * 34 + 8);
      ctx.stroke();
    }
    ctx.fillStyle = '#6b4423';
    ctx.beginPath(); ctx.arc(topX - 5, topY + 4, 6, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(topX + 6, topY + 5, 5, 0, Math.PI * 2); ctx.fill();
  } else if (item.kind === 'lantern') {
    ctx.fillStyle = '#3a2c1c';
    ctx.fillRect(-3, -34, 6, 42);
    const flicker = 0.8 + Math.sin(time * 7 + item.x * 0.1) * 0.2;
    const glow = ctx.createRadialGradient(0, -44, 2, 0, -44, 44);
    glow.addColorStop(0, `rgba(255,190,80,${0.75 * flicker})`);
    glow.addColorStop(1, 'rgba(255,150,40,0)');
    ctx.fillStyle = glow;
    ctx.beginPath(); ctx.arc(0, -44, 44, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#ff9d2e';
    roundRect(ctx, -11, -58, 22, 28, 8);
    ctx.fill();
    ctx.fillStyle = '#ffe9a8';
    roundRect(ctx, -6, -52, 12, 16, 5);
    ctx.fill();
    ctx.fillStyle = '#243447';
    ctx.fillRect(-13, -63, 26, 6);
  } else if (item.kind === 'rock') {
    ctx.fillStyle = 'rgba(0,0,0,0.16)';
    ctx.beginPath(); ctx.ellipse(6, 8, 28, 9, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#8d97a5';
    ctx.beginPath();
    ctx.moveTo(-26, 8); ctx.lineTo(-14, -16); ctx.lineTo(6, -24);
    ctx.lineTo(24, -6); ctx.lineTo(26, 8); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#aeb8c4';
    ctx.beginPath();
    ctx.moveTo(-14, -16); ctx.lineTo(6, -24); ctx.lineTo(10, -4); ctx.lineTo(-6, 2);
    ctx.closePath(); ctx.fill();
  } else {
    ctx.fillStyle = 'rgba(0,0,0,0.16)';
    ctx.beginPath(); ctx.ellipse(8, 12, 34, 10, 0, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#6b4423';
    ctx.lineWidth = 4;
    ctx.beginPath(); ctx.moveTo(0, 14); ctx.lineTo(0, -22); ctx.stroke();
    const colors = ['#ff4757', '#2fb7ff', '#ffb02f', '#c86bff'];
    for (let i = 0; i < 8; i++) {
      ctx.fillStyle = i % 2 ? '#fff7df' : colors[Math.floor(item.hue * 4) % 4];
      ctx.beginPath();
      ctx.moveTo(0, -30);
      const a1 = Math.PI + (i / 8) * Math.PI;
      const a2 = Math.PI + ((i + 1) / 8) * Math.PI;
      ctx.lineTo(Math.cos(a1) * 42, -22 + Math.sin(a1) * 20);
      ctx.lineTo(Math.cos(a2) * 42, -22 + Math.sin(a2) * 20);
      ctx.closePath(); ctx.fill();
    }
  }
  ctx.restore();
}

export function roundRect(ctx, x, y, w, h, r) {
  const rr = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rr, y);
  ctx.arcTo(x + w, y, x + w, y + h, rr);
  ctx.arcTo(x + w, y + h, x, y + h, rr);
  ctx.arcTo(x, y + h, x, y, rr);
  ctx.arcTo(x, y, x + w, y, rr);
  ctx.closePath();
}
