// Wren, the forager. Movement, sprint stamina, gathering, the axe swing
// and eating all live here. The hero never imports the world: the engine
// hands it the shared state, and the hero mutates the nodes, the pack and
// the hounds through that state.

import { WORLD_W, WORLD_H, nearestNode } from './terrain.js';

export function createHero(x, y) {
  return {
    x, y, vx: 0, vy: 0, dir: 1, moving: false,
    hp: 100, maxHp: 100, hunger: 100, maxHunger: 100,
    stamina: 100, sprinting: false,
    swingT: 0, swingCd: 0, swingDir: 0, gatherT: 0, gatherCd: 0,
    chopFlash: 0, walkPhase: 0, hasAxe: false, hasTorch: false,
  };
}

const SPEED = 165;
const SPRINT_MULT = 1.55;

export function stepHero(hero, input, dt, state) {
  // --- movement ---
  let mx = 0;
  let my = 0;
  if (input.left) mx -= 1;
  if (input.right) mx += 1;
  if (input.up) my -= 1;
  if (input.down) my += 1;
  const len = Math.hypot(mx, my) || 1;
  mx /= len;
  my /= len;
  hero.moving = mx !== 0 || my !== 0;
  const wantSprint = input.sprint && hero.stamina > 4 && hero.moving;
  hero.sprinting = wantSprint;
  const speed = SPEED * (wantSprint ? SPRINT_MULT : 1);
  hero.x += mx * speed * dt;
  hero.y += my * speed * dt;
  hero.x = Math.max(30, Math.min(WORLD_W - 30, hero.x));
  hero.y = Math.max(30, Math.min(WORLD_H - 30, hero.y));
  if (mx !== 0) hero.dir = mx > 0 ? 1 : -1;
  if (hero.moving) hero.walkPhase += dt * (wantSprint ? 13 : 9);
  // Sprinting kicks up dust, so the extra speed reads on screen.
  if (wantSprint && state.rng.chance(dt * 9)) {
    state.particles.push({
      x: hero.x - hero.dir * 8, y: hero.y + 10,
      vx: -hero.dir * 20, vy: -12, life: 0.4, max: 0.4,
      color: '#c9bd9a', size: 3,
    });
  }

  // Sprint burns stamina and hunger; walking restores stamina.
  if (wantSprint) {
    hero.stamina = Math.max(0, hero.stamina - 26 * dt);
    hero.hunger = Math.max(0, hero.hunger - 1.1 * dt);
  } else {
    hero.stamina = Math.min(100, hero.stamina + 14 * dt);
  }

  // Hunger always ticks down; starving drains health.
  hero.hunger = Math.max(0, hero.hunger - 0.55 * dt);
  if (hero.hunger <= 0) hero.hp = Math.max(0, hero.hp - 2.2 * dt);

  hero.swingCd = Math.max(0, hero.swingCd - dt);
  hero.gatherCd = Math.max(0, hero.gatherCd - dt);
  hero.swingT = Math.max(0, hero.swingT - dt);
  hero.gatherT = Math.max(0, hero.gatherT - dt);
  hero.chopFlash = Math.max(0, hero.chopFlash - dt);

  // --- axe swing: Space or a click. Hits hounds in front, reads instantly. ---
  if ((input.swing || input.clicked) && hero.swingCd <= 0) {
    hero.swingCd = 0.34;
    hero.swingT = 0.22;
    hero.swingDir = input.clicked ? Math.atan2(input.mouseY - hero.y, input.mouseX - hero.x) : (hero.dir > 0 ? 0 : Math.PI);
    if (input.clicked) input.clicked = false;
    let hitAny = false;
    for (const h of state.hounds) {
      if (h.hp <= 0 || h.fled) continue;
      const d = Math.hypot(h.x - hero.x, h.y - hero.y);
      if (d > 86) continue;
      const ang = Math.atan2(h.y - hero.y, h.x - hero.x);
      let diff = Math.abs(ang - hero.swingDir);
      if (diff > Math.PI) diff = Math.PI * 2 - diff;
      if (diff > 1.25) continue;
      hitAny = true;
      h.hp -= hero.hasAxe ? 2 : 1;
      h.flash = 0.18;
      const kb = 260;
      h.x += Math.cos(ang) * kb * dt * 3;
      h.y += Math.sin(ang) * kb * dt * 3;
      state.particles.push({ x: h.x, y: h.y - 10, vx: Math.cos(ang) * 120, vy: -60, life: 0.35, max: 0.35, color: '#ffd94d', size: 4 });
      if (h.hp <= 0) {
        h.fled = true;
        state.drivenOff += 1;
        state.events.push({ kind: 'drive', text: 'Gloomhound driven off! +' + 25 });
      }
    }
    if (hitAny) state.events.push({ kind: 'hit', text: '' });
    else state.events.push({ kind: 'swing', text: '' });
  }

  // --- gather: E works the nearest node in reach. ---
  if (input.gather && hero.gatherCd <= 0) {
    const found = nearestNode(state.terrain, hero.x, hero.y, 64);
    if (found) {
      const node = found.node;
      hero.gatherCd = 0.42;
      hero.gatherT = 0.3;
      hero.chopFlash = 0.12;
      node.shake = 1;
      const power = hero.hasAxe ? 2 : 1;
      if (node.kind === 'pine') {
        node.hp -= power;
        state.pack.wood += 1;
        state.gathered += 1;
        chipBurst(state, node.x, node.y - 20, '#8a6a3b');
        if (node.hp <= 0) state.events.push({ kind: 'msg', text: 'Pine felled  +2 wood' });
      } else if (node.kind === 'rock') {
        node.hp -= power;
        state.pack.stone += 1;
        state.gathered += 1;
        chipBurst(state, node.x, node.y - 10, '#b9b9c0');
        if (node.hp <= 0) state.events.push({ kind: 'msg', text: 'Rock mined  +2 stone' });
      } else if (node.kind === 'bush') {
        node.berries -= 1;
        state.pack.berry += 2;
        state.gathered += 1;
        chipBurst(state, node.x, node.y - 8, '#d6455a');
        if (node.berries <= 0) {
          node.regrow = 25;
          state.events.push({ kind: 'msg', text: 'Bush picked clean — it will regrow' });
        }
      }
      if (node.hp <= 0 && node.kind !== 'bush') {
        if (node.kind === 'pine') state.pack.wood += 1;
        if (node.kind === 'rock') state.pack.stone += 1;
      }
    } else {
      hero.gatherCd = 0.25;
    }
    input.gather = false;
  }

  // --- eat: C eats berries first, then meat. ---
  if (input.eat) {
    input.eat = false;
    if (state.pack.berry > 0) {
      state.pack.berry -= 1;
      hero.hunger = Math.min(hero.maxHunger, hero.hunger + 22);
      hero.hp = Math.min(hero.maxHp, hero.hp + 4);
      state.events.push({ kind: 'msg', text: 'Ate berries  +22 hunger' });
    } else if (state.pack.meat > 0) {
      state.pack.meat -= 1;
      hero.hunger = Math.min(hero.maxHunger, hero.hunger + 45);
      hero.hp = Math.min(hero.maxHp, hero.hp + 10);
      state.events.push({ kind: 'msg', text: 'Ate roast rabbit  +45 hunger' });
    } else {
      state.events.push({ kind: 'msg', text: 'Nothing to eat — gather berries first' });
    }
  }
}

function chipBurst(state, x, y, color) {
  for (let i = 0; i < 6; i++) {
    const a = state.rng.float(0, Math.PI * 2);
    const sp = state.rng.float(40, 130);
    state.particles.push({
      x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 50,
      life: 0.5, max: 0.5, color, size: state.rng.float(2, 4.5),
    });
  }
}

// Wren drawn as a small hooded forager: cloak, hood, satchel, axe when owned.
export function drawHero(ctx, hero, t) {
  const bob = hero.moving ? Math.sin(hero.walkPhase) * 2.5 : Math.sin(t * 2) * 0.8;
  ctx.save();
  ctx.translate(hero.x, hero.y + bob * 0.3);
  ctx.fillStyle = 'rgba(0,0,0,0.25)';
  ctx.beginPath();
  ctx.ellipse(0, 12, 13, 4.5, 0, 0, Math.PI * 2);
  ctx.fill();
  // Cloak.
  ctx.fillStyle = '#7a5a2e';
  ctx.beginPath();
  ctx.moveTo(0, -22);
  ctx.lineTo(-11, 10);
  ctx.lineTo(11, 10);
  ctx.closePath();
  ctx.fill();
  // Hood + face.
  ctx.fillStyle = '#5d4423';
  ctx.beginPath();
  ctx.arc(0, -20, 8.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#f2c89b';
  ctx.beginPath();
  ctx.arc(hero.dir * 2, -19, 5, 0, Math.PI * 2);
  ctx.fill();
  // Satchel strap.
  ctx.strokeStyle = '#4a3419';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(-8, -14);
  ctx.lineTo(8, 4);
  ctx.stroke();
  // Axe in hand when owned, torch glow when carrying one.
  if (hero.hasAxe) {
    ctx.strokeStyle = '#6b4a2b';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(hero.dir * 10, -6);
    ctx.lineTo(hero.dir * 18, -16);
    ctx.stroke();
    ctx.fillStyle = '#b9b9c0';
    ctx.beginPath();
    ctx.arc(hero.dir * 19, -17, 4, 0, Math.PI * 2);
    ctx.fill();
  }
  // Swing arc while the axe is moving.
  if (hero.swingT > 0) {
    ctx.strokeStyle = `rgba(255,255,255,${(hero.swingT / 0.22).toFixed(2)})`;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(0, -6, 30, hero.swingDir - 0.9, hero.swingDir + 0.9);
    ctx.stroke();
  }
  ctx.restore();
}
