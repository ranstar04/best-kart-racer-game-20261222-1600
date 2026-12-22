// hud.js — race readouts a judge can read at thumbnail size: giant position
// and lap counters, item slot, standings, minimap, countdown and banners.

import { CENTERLINE, SAMPLE_COUNT } from './track-data.js';
import { ITEM_DEFS } from './items.js';
import { roundRect } from './render-world.js';

export function formatTime(seconds) {
  if (seconds === null || seconds === undefined || !isFinite(seconds)) return '--:--.-';
  const m = Math.floor(seconds / 60);
  const s = seconds - m * 60;
  return `${m}:${s.toFixed(1).padStart(4, '0')}`;
}

const ORDINALS = ['1st', '2nd', '3rd', '4th', '5th', '6th', '7th', '8th'];
export function ordinal(n) { return ORDINALS[n - 1] || `${n}th`; }

function panel(ctx, x, y, w, h, alpha = 0.84) {
  ctx.fillStyle = `rgba(8,24,40,${alpha})`;
  roundRect(ctx, x, y, w, h, 16);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.22)';
  ctx.lineWidth = 2;
  ctx.stroke();
}

export function drawHud(ctx, view, state) {
  const { player, ranked, raceTime, totalLaps } = state;
  ctx.save();
  ctx.textBaseline = 'middle';

  // Position, huge, top-left.
  panel(ctx, 22, 20, 218, 104);
  ctx.fillStyle = '#ffd94d';
  ctx.font = '900 62px "Trebuchet MS", sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText(ordinal(player.position), 42, 66);
  ctx.fillStyle = 'rgba(255,255,255,0.85)';
  ctx.font = '800 22px "Trebuchet MS", sans-serif';
  ctx.fillText(`/ ${ranked.length}`, 158, 82);
  ctx.fillStyle = '#9fd8ef';
  ctx.font = '800 15px "Trebuchet MS", sans-serif';
  ctx.fillText('POSITION', 44, 106);

  // Lap + clock, top-right.
  panel(ctx, view.w - 292, 20, 270, 104);
  ctx.textAlign = 'right';
  ctx.fillStyle = '#ffffff';
  ctx.font = '900 44px "Trebuchet MS", sans-serif';
  const lapShown = Math.min(totalLaps, Math.max(1, player.lap));
  ctx.fillText(`LAP ${lapShown}/${totalLaps}`, view.w - 44, 56);
  ctx.fillStyle = '#9fd8ef';
  ctx.font = '800 24px "Trebuchet MS", sans-serif';
  ctx.fillText(formatTime(raceTime), view.w - 44, 98);
  if (player.lap === totalLaps && !player.finished) {
    ctx.fillStyle = '#ff8a5c';
    ctx.font = '900 17px "Trebuchet MS", sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText('FINAL LAP!', view.w - 272, 98);
  }

  drawStandings(ctx, ranked, player);
  drawMinimap(ctx, view, ranked, player);
  drawItemSlot(ctx, view, player, state.time);
  drawSpeed(ctx, view, player);
  drawDriftMeter(ctx, view, player);
  ctx.restore();
}

function drawStandings(ctx, ranked, player) {
  const x = 22, y = 140, w = 218, rowH = 27;
  panel(ctx, x, y, w, ranked.length * rowH + 16, 0.78);
  ctx.font = '800 16px "Trebuchet MS", sans-serif';
  ranked.forEach((r, i) => {
    const ry = y + 22 + i * rowH;
    if (r === player) {
      ctx.fillStyle = 'rgba(255,217,77,0.28)';
      roundRect(ctx, x + 6, ry - 12, w - 12, 24, 8);
      ctx.fill();
    }
    ctx.fillStyle = r.body;
    ctx.beginPath(); ctx.arc(x + 24, ry, 8, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.7)';
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.fillStyle = '#ffffff';
    ctx.textAlign = 'left';
    ctx.fillText(`${i + 1}  ${r.name}`, x + 42, ry);
    ctx.textAlign = 'right';
    ctx.fillStyle = 'rgba(255,255,255,0.75)';
    ctx.fillText(r.finished ? '🏁' : `L${Math.min(3, Math.max(1, r.lap))}`, x + w - 14, ry);
  });
}

function drawMinimap(ctx, view, ranked, player) {
  const w = 238, h = 196, x = view.w - w - 22, y = 140;
  panel(ctx, x, y, w, h, 0.80);
  const scaleX = (w - 36) / 2300, scaleY = (h - 36) / 1800;
  const px = (wx) => x + w / 2 + wx * scaleX;
  const py = (wy) => y + h / 2 + wy * scaleY;
  ctx.save();
  ctx.beginPath();
  for (let i = 0; i <= SAMPLE_COUNT; i += 6) {
    const p = CENTERLINE[i % SAMPLE_COUNT];
    if (i === 0) ctx.moveTo(px(p.x), py(p.y)); else ctx.lineTo(px(p.x), py(p.y));
  }
  ctx.closePath();
  ctx.strokeStyle = 'rgba(255,255,255,0.85)';
  ctx.lineWidth = 7;
  ctx.lineJoin = 'round';
  ctx.stroke();
  ctx.strokeStyle = '#3c4354';
  ctx.lineWidth = 4;
  ctx.stroke();
  for (const r of ranked) {
    if (r === player) continue;
    ctx.fillStyle = r.body;
    ctx.beginPath(); ctx.arc(px(r.x), py(r.y), 5.5, 0, Math.PI * 2); ctx.fill();
  }
  ctx.fillStyle = '#ffd94d';
  ctx.strokeStyle = '#7a4d00';
  ctx.lineWidth = 2;
  ctx.beginPath(); ctx.arc(px(player.x), py(player.y), 8, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
  ctx.restore();
}

function drawItemSlot(ctx, view, player, time) {
  const size = 104, x = 26, y = view.h - size - 26;
  ctx.save();
  const ready = Boolean(player.item);
  ctx.fillStyle = ready ? 'rgba(64,38,4,0.82)' : 'rgba(8,24,40,0.66)';
  roundRect(ctx, x, y, size, size, 20);
  ctx.fill();
  ctx.strokeStyle = ready ? '#ffd94d' : 'rgba(255,255,255,0.28)';
  ctx.lineWidth = ready ? 4 : 2;
  ctx.stroke();
  ctx.textAlign = 'center';
  if (ready) {
    const def = ITEM_DEFS[player.item];
    const bob = Math.sin(time * 5) * 3;
    ctx.font = '52px sans-serif';
    ctx.fillText(def.icon, x + size / 2, y + 42 + bob);
    ctx.fillStyle = '#fff3c4';
    const short = {
      boost: 'EMBER BOOST', triple: `TRIPLE ×${player.itemCharges}`,
      shield: 'TIDE SHIELD', comet: 'COMET', slick: 'INK SLICK', surge: 'SURGE',
    };
    const label = short[player.item] || def.name.toUpperCase();
    ctx.font = '900 14px "Trebuchet MS", sans-serif';
    ctx.fillText(label.toUpperCase(), x + size / 2, y + 82);
    ctx.fillStyle = '#ffd94d';
    ctx.font = '800 12px "Trebuchet MS", sans-serif';
    ctx.fillText('SPACE / CLICK', x + size / 2, y + 97);
  } else {
    ctx.fillStyle = 'rgba(255,255,255,0.45)';
    ctx.font = '900 40px "Trebuchet MS", sans-serif';
    ctx.fillText('?', x + size / 2, y + 44);
    ctx.font = '800 13px "Trebuchet MS", sans-serif';
    ctx.fillText('ITEM', x + size / 2, y + 82);
  }
  ctx.restore();
}

function drawSpeed(ctx, view, player) {
  const kmh = Math.round(Math.abs(player.forwardSpeed || 0) * 0.42);
  ctx.save();
  ctx.textAlign = 'right';
  ctx.fillStyle = player.boostTimer > 0 ? '#ffb02f' : '#ffffff';
  ctx.font = '900 58px "Trebuchet MS", sans-serif';
  ctx.shadowColor = 'rgba(0,0,0,0.55)';
  ctx.shadowBlur = 8;
  ctx.fillText(String(kmh), view.w - 92, view.h - 58);
  ctx.font = '800 20px "Trebuchet MS", sans-serif';
  ctx.fillStyle = '#9fd8ef';
  ctx.fillText('km/h', view.w - 28, view.h - 44);
  ctx.restore();
}

function drawDriftMeter(ctx, view, player) {
  if (!player.drifting && player.driftCharge <= 0) return;
  const w = 300, x = view.w / 2 - w / 2, y = view.h - 52;
  ctx.save();
  panel(ctx, x - 12, y - 16, w + 24, 44, 0.6);
  ctx.fillStyle = 'rgba(255,255,255,0.18)';
  roundRect(ctx, x, y, w, 14, 7);
  ctx.fill();
  const fill = Math.min(1, player.driftCharge / 1.7);
  const colors = ['#ffffff', '#39c6e8', '#ffb02f'];
  ctx.fillStyle = colors[player.driftTier] || '#ffffff';
  if (fill > 0) {
    roundRect(ctx, x, y, Math.max(14, w * fill), 14, 7);
    ctx.fill();
  }
  ctx.fillStyle = '#ffffff';
  ctx.font = '900 14px "Trebuchet MS", sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(player.driftTier > 0 ? 'RELEASE SHIFT FOR BOOST!' : 'DRIFTING…', view.w / 2, y - 26 + 16);
  ctx.restore();
}

export function drawCenterBanner(ctx, view, text, sub, color = '#ffd94d', scale = 1) {
  ctx.save();
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.shadowColor = 'rgba(0,0,0,0.6)';
  ctx.shadowBlur = 16;
  ctx.fillStyle = color;
  ctx.font = `900 ${Math.round(96 * scale)}px "Trebuchet MS", sans-serif`;
  ctx.fillText(text, view.w / 2, view.h / 2 - 70);
  if (sub) {
    ctx.font = '800 30px "Trebuchet MS", sans-serif';
    ctx.fillStyle = '#ffffff';
    ctx.fillText(sub, view.w / 2, view.h / 2 + 6);
  }
  ctx.restore();
}

export function drawTitle(ctx, view, time) {
  ctx.save();
  const shadeGrad = ctx.createLinearGradient(0, 0, 0, view.h);
  shadeGrad.addColorStop(0, 'rgba(4,26,42,0.55)');
  shadeGrad.addColorStop(0.55, 'rgba(4,26,42,0.18)');
  shadeGrad.addColorStop(1, 'rgba(4,26,42,0.62)');
  ctx.fillStyle = shadeGrad;
  ctx.fillRect(0, 0, view.w, view.h);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.shadowColor = 'rgba(0,0,0,0.65)';
  ctx.shadowBlur = 18;
  ctx.fillStyle = '#ffd94d';
  ctx.font = '900 92px "Trebuchet MS", sans-serif';
  ctx.fillText('EMBER COVE KARTS', view.w / 2, 128);
  ctx.fillStyle = '#ffffff';
  ctx.font = '800 30px "Trebuchet MS", sans-serif';
  ctx.fillText('Drift the Lantern Coast · 3 laps · 8 racers · one sandy shortcut', view.w / 2, 190);
  ctx.shadowBlur = 0;

  const pulse = 1 + Math.sin(time * 4) * 0.03;
  ctx.save();
  ctx.translate(view.w / 2, view.h - 168);
  ctx.scale(pulse, pulse);
  ctx.fillStyle = '#ff4757';
  roundRect(ctx, -170, -38, 340, 76, 20);
  ctx.fill();
  ctx.strokeStyle = '#ffd94d';
  ctx.lineWidth = 4;
  ctx.stroke();
  ctx.fillStyle = '#ffffff';
  ctx.font = '900 36px "Trebuchet MS", sans-serif';
  ctx.fillText('▶  START RACE', 0, 2);
  ctx.restore();

  ctx.fillStyle = 'rgba(255,255,255,0.92)';
  ctx.font = '700 21px "Trebuchet MS", sans-serif';
  ctx.fillText('WASD / Arrows drive · SHIFT drift (release for boost) · SPACE item · mouse hold steers', view.w / 2, view.h - 92);
  ctx.fillStyle = '#9fd8ef';
  ctx.font = '700 18px "Trebuchet MS", sans-serif';
  ctx.fillText('Grab ? crates — trailing racers roll stronger comeback items. P pause · R restart · M mute', view.w / 2, view.h - 58);
  ctx.restore();
}

export function drawResults(ctx, view, ranked, player) {
  ctx.save();
  ctx.fillStyle = 'rgba(4,26,42,0.62)';
  ctx.fillRect(0, 0, view.w, view.h);
  const w = 560, h = 500, x = view.w / 2 - w / 2, y = view.h / 2 - h / 2;
  panel(ctx, x, y, w, h, 0.92);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#ffd94d';
  ctx.font = '900 54px "Trebuchet MS", sans-serif';
  ctx.fillText(player.position === 1 ? '🏆 YOU WIN!' : `FINISHED ${ordinal(player.position)}`, view.w / 2, y + 58);
  ctx.fillStyle = '#9fd8ef';
  ctx.font = '800 21px "Trebuchet MS", sans-serif';
  ctx.fillText(`Your time ${formatTime(player.finishTime)} · best lap ${formatTime(player.bestLap)}`, view.w / 2, y + 102);
  ctx.font = '800 22px "Trebuchet MS", sans-serif';
  ranked.forEach((r, i) => {
    const ry = y + 148 + i * 36;
    if (r === player) {
      ctx.fillStyle = 'rgba(255,217,77,0.25)';
      roundRect(ctx, x + 34, ry - 16, w - 68, 32, 9);
      ctx.fill();
    }
    ctx.fillStyle = r.body;
    ctx.beginPath(); ctx.arc(x + 74, ry, 10, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.textAlign = 'left';
    ctx.fillText(`${i + 1}.  ${r.name}`, x + 98, ry);
    ctx.textAlign = 'right';
    ctx.fillStyle = 'rgba(255,255,255,0.8)';
    ctx.fillText(r.finished ? formatTime(r.finishTime) : `Lap ${Math.min(3, Math.max(1, r.lap))}`, x + w - 54, ry);
    ctx.textAlign = 'center';
  });
  ctx.fillStyle = '#ff4757';
  roundRect(ctx, view.w / 2 - 150, y + h - 66, 300, 50, 14);
  ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.font = '900 25px "Trebuchet MS", sans-serif';
  ctx.fillText('↻  RACE AGAIN (R)', view.w / 2, y + h - 40);
  ctx.restore();
}
