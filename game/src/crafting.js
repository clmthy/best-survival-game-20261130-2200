// Crafting: the pack, the four recipes, and the things Wren builds in the
// world — campfires, walls and snares. Every recipe spends one resource to
// buy safety from another threat, which is the game's central trade-off.

export const RECIPES = [
  { key: '1', id: 'torch', name: 'Torch', cost: { wood: 2 }, desc: 'Light that hounds fear' },
  { key: '2', id: 'axe', name: 'Axe', cost: { wood: 3, stone: 2 }, desc: 'Chop twice as fast' },
  { key: '3', id: 'snare', name: 'Snare', cost: { wood: 2, berry: 1 }, desc: 'Catches rabbits at night' },
  { key: '4', id: 'wall', name: 'Wall', cost: { wood: 4 }, desc: 'Blocks the hounds' },
];

export const CAMPFIRE_COST = 5; // wood, placed with F
export const CAMPFIRE_LIGHT = 175;
export const TORCH_LIGHT = 95;

export function createPack() {
  return { wood: 0, stone: 0, berry: 0, meat: 0, torch: 0, axe: 0, snare: 0, wall: 0 };
}

export function recipeByKey(key) {
  return RECIPES.find((r) => r.key === key) || null;
}

export function canAfford(pack, cost) {
  for (const [k, v] of Object.entries(cost)) {
    if ((pack[k] || 0) < v) return false;
  }
  return true;
}

export function payCost(pack, cost) {
  for (const [k, v] of Object.entries(cost)) pack[k] -= v;
}

// Craft by recipe id. Returns a message for the HUD, or null when it fails.
export function tryCraft(state, id) {
  const recipe = RECIPES.find((r) => r.id === id);
  if (!recipe) return null;
  if (!canAfford(state.pack, recipe.cost)) {
    return `Need ${costText(recipe.cost)} for a ${recipe.name}`;
  }
  payCost(state.pack, recipe.cost);
  state.crafts += 1;
  if (id === 'axe') {
    state.pack.axe = 1;
    state.hero.hasAxe = true;
    return 'Axe crafted — chopping is twice as fast';
  }
  if (id === 'torch') {
    state.pack.torch = 1;
    state.hero.hasTorch = true;
    return 'Torch lit — hounds keep their distance';
  }
  if (id === 'snare') {
    state.snares.push({ x: state.hero.x + 40, y: state.hero.y + 26, caught: false, timer: 0 });
    return 'Snare set — check it after dark';
  }
  if (id === 'wall') {
    state.walls.push({ x: state.hero.x + 46, y: state.hero.y, hp: 3 });
    return 'Wooden wall raised';
  }
  return null;
}

export function costText(cost) {
  return Object.entries(cost).map(([k, v]) => `${v} ${k}`).join(' + ');
}

// F places a campfire in front of Wren. Its light is the night's safe zone.
export function placeCampfire(state) {
  if (!canAfford(state.pack, { wood: CAMPFIRE_COST })) {
    return `Need ${CAMPFIRE_COST} wood for a campfire`;
  }
  payCost(state.pack, { wood: CAMPFIRE_COST });
  state.crafts += 1;
  const fire = {
    x: state.hero.x + 56 * state.hero.dir, y: state.hero.y + 18,
    fuel: 100, r: CAMPFIRE_LIGHT,
  };
  state.campfires.push(fire);
  return 'Campfire lit — its light holds the night back';
}

// All light sources right now, for hound fear and the night overlay.
export function lightSources(state) {
  const lights = state.campfires.map((f) => ({ x: f.x, y: f.y, r: f.r }));
  if (state.hero.hasTorch) lights.push({ x: state.hero.x, y: state.hero.y, r: TORCH_LIGHT });
  return lights;
}

// Snares catch a rabbit after some night time; walls lose hp when a hound
// pushes on them (handled in the engine step).
export function stepBuilt(state, dt) {
  for (const f of state.campfires) {
    f.fuel = Math.max(0, f.fuel - dt * 0.55);
    f.r = CAMPFIRE_LIGHT * (0.55 + 0.45 * (f.fuel / 100));
  }
  state.campfires = state.campfires.filter((f) => f.fuel > 0);
  for (const s of state.snares) {
    if (s.caught) continue;
    s.timer += dt;
    if (s.timer > 14 && state.clockState.isNight && state.rng.chance(dt * 0.09)) {
      s.caught = true;
      state.pack.meat += 2;
      state.events.push({ kind: 'msg', text: 'Your snare caught a rabbit!  +2 meat' });
    }
  }
}

export function drawBuilt(ctx, state, t) {
  // Walls: short log palisades.
  for (const w of state.walls) {
    ctx.save();
    ctx.translate(w.x, w.y);
    ctx.fillStyle = 'rgba(0,0,0,0.2)';
    ctx.beginPath();
    ctx.ellipse(0, 8, 26, 6, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#7a5a35';
    for (let i = -2; i <= 2; i++) {
      ctx.fillRect(i * 10 - 4, -22 - Math.abs(i) * 2, 8, 30);
    }
    ctx.fillStyle = '#5d4423';
    ctx.fillRect(-26, -24, 52, 5);
    ctx.restore();
  }
  // Snares: a small loop of rope on the ground.
  for (const s of state.snares) {
    ctx.save();
    ctx.translate(s.x, s.y);
    ctx.strokeStyle = s.caught ? '#c9a86a' : '#8a7a52';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(0, 0, 9, 0, Math.PI * 2);
    ctx.stroke();
    if (s.caught) {
      ctx.fillStyle = '#b09a7a';
      ctx.beginPath();
      ctx.ellipse(0, 0, 7, 5, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }
  // Campfires: stone ring, logs, flame, glow.
  for (const f of state.campfires) {
    const flick = 1 + Math.sin(t * 11 + f.x) * 0.12 + Math.sin(t * 23 + f.y) * 0.06;
    ctx.save();
    ctx.translate(f.x, f.y);
    ctx.fillStyle = 'rgba(0,0,0,0.2)';
    ctx.beginPath();
    ctx.ellipse(0, 8, 26, 8, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#8d8d94';
    for (let i = 0; i < 7; i++) {
      const a = (i / 7) * Math.PI * 2;
      ctx.beginPath();
      ctx.arc(Math.cos(a) * 16, Math.sin(a) * 6, 4, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.strokeStyle = '#6b4a2b';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(-12, 4);
    ctx.lineTo(12, -2);
    ctx.moveTo(12, 4);
    ctx.lineTo(-12, -2);
    ctx.stroke();
    const fl = 16 * flick * (0.6 + 0.4 * (f.fuel / 100));
    ctx.fillStyle = '#ff7a2e';
    ctx.beginPath();
    ctx.moveTo(0, -6 - fl);
    ctx.quadraticCurveTo(10, -6, 6, 4);
    ctx.quadraticCurveTo(0, 8, -6, 4);
    ctx.quadraticCurveTo(-10, -6, 0, -6 - fl);
    ctx.fill();
    ctx.fillStyle = '#ffd94d';
    ctx.beginPath();
    ctx.moveTo(0, -4 - fl * 0.55);
    ctx.quadraticCurveTo(6, -4, 3, 3);
    ctx.quadraticCurveTo(0, 6, -3, 3);
    ctx.quadraticCurveTo(-6, -4, 0, -4 - fl * 0.55);
    ctx.fill();
    ctx.restore();
  }
}
