// Gloomhounds: shadow hounds that stalk by day and hunt at night.
// By day they circle at a wary distance. At night they close in, faster
// and bolder — but firelight holds them back, and a swung axe drives them
// off. A hound that reaches Wren bites; a hound that is beaten flees.

import { WORLD_W, WORLD_H } from './terrain.js';

export function createHound(rng, heroX, heroY) {
  // Spawn at the treeline: far from the hero, inside the world.
  const ang = rng.float(0, Math.PI * 2);
  const d = rng.float(420, 620);
  return {
    x: Math.max(50, Math.min(WORLD_W - 50, heroX + Math.cos(ang) * d)),
    y: Math.max(50, Math.min(WORLD_H - 50, heroY + Math.sin(ang) * d)),
    hp: 3, maxHp: 3, flash: 0, fled: false, gone: false,
    state: 'stalk', angle: ang, speed: 62,
    biteCd: 0, circleDir: rng.chance(0.5) ? 1 : -1,
    wanderT: rng.float(1, 3), tx: 0, ty: 0,
  };
}

function inLight(x, y, lights) {
  for (const l of lights) {
    if (Math.hypot(x - l.x, y - l.y) < l.r) return true;
  }
  return false;
}

export function stepHounds(state, dt) {
  const hero = state.hero;
  const lights = state.lights;
  const isNight = state.clockState.isNight;
  for (const h of state.hounds) {
    if (h.gone) continue;
    h.flash = Math.max(0, h.flash - dt);
    h.biteCd = Math.max(0, h.biteCd - dt);
    const dx = hero.x - h.x;
    const dy = hero.y - h.y;
    const d = Math.hypot(dx, dy) || 1;
    const ux = dx / d;
    const uy = dy / d;

    if (h.fled) {
      // Run for the nearest edge, then vanish.
      const ex = h.x < WORLD_W / 2 ? -60 : WORLD_W + 60;
      const ey = h.y < WORLD_H / 2 ? -60 : WORLD_H + 60;
      const exx = ex - h.x;
      const eyy = ey - h.y;
      const ed = Math.hypot(exx, eyy) || 1;
      h.x += (exx / ed) * 240 * dt;
      h.y += (eyy / ed) * 240 * dt;
      if (h.x < 0 || h.x > WORLD_W || h.y < 0 || h.y > WORLD_H) h.gone = true;
      continue;
    }

    const lit = inLight(h.x, h.y, lights);
    const speed = (isNight ? 118 : 66) * (lit ? 0.45 : 1);
    if (isNight) {
      // Hunt: close in, but stop at the edge of the firelight.
      if (d > 150 || !lit) {
        h.x += ux * speed * dt;
        h.y += uy * speed * dt;
        h.state = 'hunt';
      } else {
        // Prowl the rim of the light, looking for an opening.
        h.angle += h.circleDir * dt * 0.9;
        h.x = hero.x + Math.cos(h.angle) * 150;
        h.y = hero.y + Math.sin(h.angle) * 150;
        h.state = 'prowl';
      }
      if (d < 30 && h.biteCd <= 0) {
        h.biteCd = 1.1;
        hero.hp = Math.max(0, hero.hp - 9);
        hero.chopFlash = 0.25;
        state.events.push({ kind: 'msg', text: 'A Gloomhound bit you!  -9 health' });
        state.particles.push({ x: hero.x, y: hero.y - 10, vx: 0, vy: -40, life: 0.4, max: 0.4, color: '#ff5a5a', size: 5 });
      }
    } else {
      // Day: keep a wary distance, circling slowly.
      h.angle += h.circleDir * dt * 0.35;
      const want = 250;
      const tx = hero.x + Math.cos(h.angle) * want;
      const ty = hero.y + Math.sin(h.angle) * want;
      h.x += (tx - h.x) * Math.min(1, dt * 1.4);
      h.y += (ty - h.y) * Math.min(1, dt * 1.4);
      h.state = 'stalk';
    }
    // Walls block hounds: push them out of a wall's circle.
    for (const w of state.walls) {
      const wd = Math.hypot(h.x - w.x, h.y - w.y);
      if (wd < 34 && wd > 0.01) {
        h.x = w.x + ((h.x - w.x) / wd) * 34;
        h.y = w.y + ((h.y - w.y) / wd) * 34;
      }
    }
    h.x = Math.max(20, Math.min(WORLD_W - 20, h.x));
    h.y = Math.max(20, Math.min(WORLD_H - 20, h.y));
  }
  // Cull the gone, keep the pack at the night's size.
  state.hounds = state.hounds.filter((h) => !h.gone);
  const want = isNight ? 3 : 1;
  while (state.hounds.length < want) {
    state.hounds.push(createHound(state.rng, hero.x, hero.y));
  }
}

// A hound drawn as a low dark shape with glowing eyes — readable as a threat
// even in the dark, and clearly not the hero. The head turns toward Wren,
// so the hound always looks like it is watching her.
export function drawHounds(ctx, hounds, t, hero) {
  for (const h of hounds) {
    if (h.gone) continue;
    const run = h.state === 'hunt' ? Math.sin(t * 14) * 2 : Math.sin(t * 4) * 1;
    const face = hero ? Math.sign(hero.x - h.x) || 1 : 1;
    ctx.save();
    ctx.translate(h.x, h.y + run * 0.2);
    ctx.scale(face, 1);
    ctx.fillStyle = 'rgba(0,0,0,0.3)';
    ctx.beginPath();
    ctx.ellipse(0, 8, 18, 5, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = h.flash > 0 ? '#e8e8f0' : '#1d1d2b';
    // Body, low and long.
    ctx.beginPath();
    ctx.ellipse(0, 0, 20, 9, 0, 0, Math.PI * 2);
    ctx.fill();
    // Ears (flipped with the facing, so they stay on the head's far side).
    ctx.beginPath();
    ctx.moveTo(-14, -6);
    ctx.lineTo(-18, -16);
    ctx.lineTo(-10, -8);
    ctx.closePath();
    ctx.moveTo(-4, -8);
    ctx.lineTo(-6, -18);
    ctx.lineTo(0, -9);
    ctx.closePath();
    ctx.fill();
    // Tail.
    ctx.strokeStyle = h.flash > 0 ? '#e8e8f0' : '#1d1d2b';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(18, -2);
    ctx.quadraticCurveTo(28, -8, 26, -16);
    ctx.stroke();
    // Glowing eyes — the readable threat cue at night.
    ctx.fillStyle = h.state === 'hunt' ? '#ff5a3c' : '#ffb13c';
    ctx.beginPath();
    ctx.arc(-12, -4, 2.4, 0, Math.PI * 2);
    ctx.arc(-5, -4, 2.4, 0, Math.PI * 2);
    ctx.fill();
    // Health pips when hurt.
    if (h.hp < h.maxHp) {
      ctx.fillStyle = 'rgba(0,0,0,0.5)';
      ctx.fillRect(-14, -28, 28, 4);
      ctx.fillStyle = '#ff5a5a';
      ctx.fillRect(-14, -28, 28 * (h.hp / h.maxHp), 4);
    }
    ctx.restore();
  }
}
