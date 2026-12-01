// The HUD and the screens: health hearts, hunger, the day clock, the pack,
// the craft bar, the minimap, messages, and the title / game-over panels.
// Everything is drawn in screen space, in the same wood-and-ember palette
// as the world, so the HUD reads as part of the game, not pasted on it.

import { RECIPES, costText } from './crafting.js';
import { phaseLabel } from './clock.js';
import { WORLD_W, WORLD_H } from './terrain.js';

function heartPath(ctx, x, y, s) {
  ctx.beginPath();
  ctx.moveTo(x, y + s * 0.9);
  ctx.bezierCurveTo(x - s * 1.3, y, x - s * 0.7, y - s, x, y - s * 0.35);
  ctx.bezierCurveTo(x + s * 0.7, y - s, x + s * 1.3, y, x, y + s * 0.9);
  ctx.closePath();
}

function bar(ctx, x, y, w, h, frac, fill, bg) {
  ctx.fillStyle = bg;
  ctx.fillRect(x, y, w, h);
  ctx.fillStyle = fill;
  ctx.fillRect(x + 1, y + 1, Math.max(0, (w - 2) * Math.min(1, Math.max(0, frac))), h - 2);
  ctx.strokeStyle = 'rgba(0,0,0,0.45)';
  ctx.lineWidth = 1;
  ctx.strokeRect(x + 0.5, y + 0.5, w, h);
}

function panel(ctx, x, y, w, h) {
  ctx.fillStyle = 'rgba(24,20,14,0.82)';
  ctx.fillRect(x, y, w, h);
  ctx.strokeStyle = '#c9a86a';
  ctx.lineWidth = 2;
  ctx.strokeRect(x + 1, y + 1, w - 2, h - 2);
}

export function drawHUD(ctx, state, W, H) {
  const hero = state.hero;
  const pack = state.pack;
  ctx.save();
  ctx.textBaseline = 'middle';

  // --- top-left: hearts, hunger, stamina ---
  const hearts = Math.ceil(hero.hp / 20);
  for (let i = 0; i < 5; i++) {
    ctx.fillStyle = i < hearts ? '#e8455a' : 'rgba(60,40,40,0.85)';
    heartPath(ctx, 26 + i * 26, 26, 9);
    ctx.fill();
    ctx.strokeStyle = 'rgba(0,0,0,0.4)';
    ctx.lineWidth = 1;
    ctx.stroke();
  }
  ctx.fillStyle = '#fff';
  ctx.font = 'bold 12px sans-serif';
  // A starving hero's hunger bar pulses red, so the danger reads at a glance.
  const starving = hero.hunger < 25;
  const hungerFill = starving && Math.sin(state.animT * 6) > 0 ? '#ff5a5a' : '#e8a33c';
  ctx.fillText(starving ? 'HUNGER — EAT!' : 'HUNGER', 14, 52);
  bar(ctx, 14, 60, 130, 10, hero.hunger / hero.maxHunger, hungerFill, 'rgba(0,0,0,0.55)');
  ctx.fillText('STAMINA', 14, 82);
  bar(ctx, 14, 90, 130, 8, hero.stamina / 100, '#7fb8d8', 'rgba(0,0,0,0.55)');

  // --- top-centre: day clock ---
  const cs = state.clockState;
  const cx = W / 2;
  ctx.fillStyle = 'rgba(24,20,14,0.75)';
  ctx.beginPath();
  ctx.arc(cx, 34, 26, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#c9a86a';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(cx, 34, 26, 0, Math.PI * 2);
  ctx.stroke();
  const ang = -Math.PI / 2 + (cs.inDay / 90) * Math.PI * 2;
  ctx.strokeStyle = cs.isNight ? '#8fa8d8' : '#ffd94d';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(cx, 34);
  ctx.lineTo(cx + Math.cos(ang) * 20, 34 + Math.sin(ang) * 20);
  ctx.stroke();
  ctx.fillStyle = '#ffd94d';
  ctx.beginPath();
  ctx.arc(cx + Math.cos(ang) * 20, 34 + Math.sin(ang) * 20, 4, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#fff';
  ctx.font = 'bold 14px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(`DAY ${cs.day}`, cx, 72);
  ctx.font = '12px sans-serif';
  ctx.fillStyle = cs.isNight ? '#aebfe0' : '#ffe9a8';
  ctx.fillText(phaseLabel(cs), cx, 88);
  ctx.textAlign = 'left';

  // --- top-right: minimap ---
  const mw = 150;
  const mh = 112;
  const mx = W - mw - 14;
  const my = 12;
  ctx.fillStyle = 'rgba(24,20,14,0.75)';
  ctx.fillRect(mx - 4, my - 4, mw + 8, mh + 8);
  ctx.fillStyle = '#4a6a30';
  ctx.fillRect(mx, my, mw, mh);
  const sx = mw / WORLD_W;
  const sy = mh / WORLD_H;
  ctx.strokeStyle = '#4d8fb5';
  ctx.lineWidth = 3;
  ctx.beginPath();
  state.terrain.stream.forEach((pt, i) => {
    const px = mx + pt.x * sx;
    const py = my + pt.y * sy;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  });
  ctx.stroke();
  ctx.fillStyle = '#ff7a2e';
  for (const f of state.campfires) {
    ctx.beginPath();
    ctx.arc(mx + f.x * sx, my + f.y * sy, 3, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.fillStyle = '#ff5a3c';
  for (const h of state.hounds) {
    ctx.beginPath();
    ctx.arc(mx + h.x * sx, my + h.y * sy, 2.6, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.fillStyle = '#fff';
  ctx.beginPath();
  ctx.arc(mx + hero.x * sx, my + hero.y * sy, 3.2, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.7)';
  ctx.lineWidth = 1;
  ctx.strokeRect(mx + state.cam.x * sx, my + state.cam.y * sy, 960 * sx, 540 * sy);

  // --- messages under the clock ---
  ctx.textAlign = 'center';
  ctx.font = 'bold 13px sans-serif';
  let msgY = 108;
  for (const m of state.messages.slice(-3)) {
    ctx.strokeStyle = `rgba(0,0,0,${(m.alpha * 0.85).toFixed(2)})`;
    ctx.lineWidth = 3;
    ctx.strokeText(m.text, W / 2, msgY);
    ctx.fillStyle = `rgba(255,240,200,${m.alpha.toFixed(2)})`;
    ctx.fillText(m.text, W / 2, msgY);
    msgY += 18;
  }
  ctx.textAlign = 'left';

  // --- bottom-left: the pack ---
  const items = [
    ['WOOD', pack.wood, '#a9803e'],
    ['STONE', pack.stone, '#b9b9c0'],
    ['BERRY', pack.berry, '#d6455a'],
    ['MEAT', pack.meat, '#c98a5a'],
  ];
  // The pack panel must end before the craft bar begins (x 257), and each
  // item's number must clear the next item's dot.
  ctx.font = 'bold 10px sans-serif';
  let ix = 14;
  const iy = H - 34;
  ctx.fillStyle = 'rgba(24,20,14,0.7)';
  ctx.fillRect(8, iy - 16, 242, 40);
  for (const [label, n, color] of items) {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(ix + 8, iy + 4, 6, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#fff';
    ctx.fillText(`${label} ${n}`, ix + 18, iy + 4);
    ix += 58;
  }

  // --- bottom-centre: the craft bar ---
  const bw = 430;
  const bx = (W - bw) / 2;
  const by = H - 52;
  ctx.fillStyle = 'rgba(24,20,14,0.7)';
  ctx.fillRect(bx - 8, by - 8, bw + 16, 44);
  ctx.font = 'bold 12px sans-serif';
  let cx2 = bx;
  for (const r of RECIPES) {
    const afford = state.pack.wood >= (r.cost.wood || 0) && state.pack.stone >= (r.cost.stone || 0) && state.pack.berry >= (r.cost.berry || 0);
    ctx.fillStyle = afford ? '#ffd94d' : '#8a8a8a';
    ctx.fillText(`[${r.key}]`, cx2, by + 4);
    ctx.fillStyle = '#fff';
    ctx.fillText(r.name, cx2 + 24, by + 4);
    ctx.fillStyle = '#c9c9c9';
    ctx.font = '11px sans-serif';
    ctx.fillText(costText(r.cost), cx2 + 24, by + 20);
    ctx.font = 'bold 12px sans-serif';
    cx2 += 108;
  }

  // --- bottom-right: score + controls hint ---
  ctx.textAlign = 'right';
  ctx.fillStyle = '#fff';
  ctx.font = 'bold 14px sans-serif';
  ctx.fillText(`SCORE ${state.score}`, W - 14, H - 44);
  ctx.font = '11px sans-serif';
  ctx.fillStyle = '#d8d8c8';
  ctx.fillText('WASD move · E gather · Space swing', W - 14, H - 26);
  ctx.fillText('1-4 craft · F campfire · C eat · P pause', W - 14, H - 12);
  ctx.textAlign = 'left';
  ctx.restore();
}

export function drawTitle(ctx, state, W, H) {
  ctx.save();
  ctx.textAlign = 'center';
  panel(ctx, W / 2 - 250, H / 2 - 118, 500, 236);
  ctx.fillStyle = '#ffd94d';
  ctx.font = 'bold 52px Georgia, serif';
  ctx.fillText('EMBERWILD', W / 2, H / 2 - 58);
  ctx.fillStyle = '#ffe9a8';
  ctx.font = 'italic 17px Georgia, serif';
  ctx.fillText('Wren against the Gloomhounds', W / 2, H / 2 - 22);
  ctx.fillStyle = '#eee6d2';
  ctx.font = '14px sans-serif';
  ctx.fillText('Gather wood, stone and berries by day. Craft torches,', W / 2, H / 2 + 12);
  ctx.fillText('axes, snares and walls. When night falls, keep the fire lit —', W / 2, H / 2 + 32);
  ctx.fillText('the Gloomhounds hunt in the dark.', W / 2, H / 2 + 52);
  ctx.fillStyle = '#ffd94d';
  ctx.font = 'bold 16px sans-serif';
  const blink = 0.65 + 0.35 * Math.sin(state.animT * 3);
  ctx.globalAlpha = blink;
  ctx.fillText('Press ENTER or click to begin', W / 2, H / 2 + 88);
  ctx.globalAlpha = 1;
  ctx.restore();
}

export function drawGameOver(ctx, state, W, H) {
  ctx.save();
  ctx.textAlign = 'center';
  panel(ctx, W / 2 - 240, H / 2 - 132, 480, 264);
  ctx.fillStyle = '#ff8a6a';
  ctx.font = 'bold 40px Georgia, serif';
  ctx.fillText('THE EMBER FADES', W / 2, H / 2 - 82);
  ctx.fillStyle = '#eee6d2';
  ctx.font = '15px sans-serif';
  const rows = [
    `Days survived: ${state.clockState.day}`,
    `Gathered: ${state.gathered}  ·  Crafted: ${state.crafts}`,
    `Gloomhounds driven off: ${state.drivenOff}`,
    `Score: ${state.score}`,
  ];
  rows.forEach((row, i) => ctx.fillText(row, W / 2, H / 2 - 44 + i * 26));
  ctx.fillStyle = '#ffd94d';
  ctx.font = 'bold 15px sans-serif';
  ctx.fillText('Press R to try again', W / 2, H / 2 + 96);
  ctx.restore();
}

export function drawPaused(ctx, W, H) {
  ctx.save();
  ctx.fillStyle = 'rgba(0,0,0,0.45)';
  ctx.fillRect(0, 0, W, H);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#fff';
  ctx.font = 'bold 34px Georgia, serif';
  ctx.fillText('PAUSED', W / 2, H / 2);
  ctx.font = '14px sans-serif';
  ctx.fillText('Press P to resume', W / 2, H / 2 + 30);
  ctx.restore();
}
