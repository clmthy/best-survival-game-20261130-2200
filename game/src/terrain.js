// The forest clearing: a 2400x1800 world of pines, rocks, berry bushes and
// a stream, grown once from the run's seed. Terrain owns placement and
// drawing; the hero and the engine mutate node health through the objects
// returned here, never through a second copy of the layout.

export const WORLD_W = 2400;
export const WORLD_H = 1800;
export const SPAWN = { x: 1200, y: 900 };

function dist(ax, ay, bx, by) {
  return Math.hypot(ax - bx, ay - by);
}

export function buildTerrain(rng) {
  const pines = [];
  const rocks = [];
  const bushes = [];
  const patches = [];
  const placed = [{ x: SPAWN.x, y: SPAWN.y, r: 300 }];

  // The stream winds from the top edge to the right edge.
  const stream = [];
  for (let y = -40; y <= WORLD_H * 0.62 + 40; y += 60) {
    stream.push({ x: 300 + Math.sin(y * 0.004) * 130 + rng.float(-24, 24), y });
  }

  const clearOf = (x, y, r) => {
    if (x < 70 || x > WORLD_W - 70 || y < 70 || y > WORLD_H - 70) return false;
    for (const p of placed) {
      if (dist(x, y, p.x, p.y) < r + p.r) return false;
    }
    for (const s of stream) {
      if (dist(x, y, s.x, s.y) < 95) return false;
    }
    return true;
  };
  const scatter = (list, count, r, make) => {
    let tries = 0;
    while (list.length < count && tries < count * 40) {
      tries++;
      const x = rng.float(90, WORLD_W - 90);
      const y = rng.float(90, WORLD_H - 90);
      if (!clearOf(x, y, r)) continue;
      placed.push({ x, y, r });
      list.push(make(x, y));
    }
  };

  scatter(pines, 74, 46, (x, y) => ({
    kind: 'pine', x, y, size: rng.float(0.85, 1.35), hp: 3, maxHp: 3,
    shake: 0, hue: rng.float(-8, 8),
  }));
  scatter(rocks, 26, 40, (x, y) => ({
    kind: 'rock', x, y, size: rng.float(0.8, 1.4), hp: 3, maxHp: 3,
    shake: 0, rot: rng.float(0, Math.PI * 2),
  }));
  scatter(bushes, 24, 40, (x, y) => ({
    kind: 'bush', x, y, size: rng.float(0.9, 1.25), berries: 3, maxBerries: 3,
    regrow: 0, shake: 0,
  }));
  for (let i = 0; i < 90; i++) {
    patches.push({
      x: rng.float(0, WORLD_W), y: rng.float(0, WORLD_H),
      r: rng.float(26, 90), tone: rng.pick(['#5d7a3c', '#6b8a42', '#547636', '#7a9a4a']),
    });
  }
  return { pines, rocks, bushes, patches, stream };
}

// Nearest harvestable node of any kind within maxDist of (x, y).
// Returns { node, d } or null. Bushes with no berries left are skipped.
export function nearestNode(terrain, x, y, maxDist) {
  let best = null;
  let bestD = maxDist;
  const consider = (node) => {
    if (node.kind === 'bush' && node.berries <= 0) return;
    const d = dist(x, y, node.x, node.y);
    if (d < bestD) {
      bestD = d;
      best = node;
    }
  };
  for (const n of terrain.pines) consider(n);
  for (const n of terrain.rocks) consider(n);
  for (const n of terrain.bushes) consider(n);
  return best ? { node: best, d: bestD } : null;
}

// True when (x, y) lies in the stream band, so nothing is ever placed or
// staged standing in the water.
export function isWater(terrain, x, y) {
  for (const s of terrain.stream) {
    if (dist(x, y, s.x, s.y) < 30) return true;
  }
  return false;
}

export function countStanding(terrain) {
  return {
    pines: terrain.pines.filter((p) => p.hp > 0).length,
    rocks: terrain.rocks.filter((p) => p.hp > 0).length,
    bushes: terrain.bushes.filter((p) => p.berries > 0).length,
  };
}

function drawPine(ctx, p, t) {
  const s = p.size;
  const sh = p.shake > 0 ? Math.sin(t * 40) * p.shake * 3 : 0;
  ctx.save();
  ctx.translate(p.x + sh, p.y);
  ctx.fillStyle = 'rgba(0,0,0,0.18)';
  ctx.beginPath();
  ctx.ellipse(0, 6, 26 * s, 8 * s, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#6b4a2b';
  ctx.fillRect(-4 * s, -6 * s, 8 * s, 16 * s);
  const greens = ['#2e5d33', '#37703c', '#2a5230'];
  for (let i = 0; i < 3; i++) {
    const w = (44 - i * 11) * s;
    const y = (-8 - i * 20) * s;
    ctx.fillStyle = greens[i];
    ctx.beginPath();
    ctx.moveTo(0, y - 22 * s);
    ctx.lineTo(-w / 2, y + 6 * s);
    ctx.lineTo(w / 2, y + 6 * s);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();
}

function drawRock(ctx, r) {
  ctx.save();
  ctx.translate(r.x, r.y);
  ctx.rotate(r.rot);
  const s = r.size;
  ctx.fillStyle = 'rgba(0,0,0,0.18)';
  ctx.beginPath();
  ctx.ellipse(0, 8 * s, 24 * s, 7 * s, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#8d8d94';
  ctx.beginPath();
  ctx.moveTo(-20 * s, 6 * s);
  ctx.lineTo(-14 * s, -14 * s);
  ctx.lineTo(4 * s, -20 * s);
  ctx.lineTo(20 * s, -4 * s);
  ctx.lineTo(14 * s, 8 * s);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#a9a9b0';
  ctx.beginPath();
  ctx.moveTo(-14 * s, -14 * s);
  ctx.lineTo(4 * s, -20 * s);
  ctx.lineTo(12 * s, -8 * s);
  ctx.lineTo(-4 * s, -6 * s);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

function drawBush(ctx, b) {
  const s = b.size;
  ctx.save();
  ctx.translate(b.x, b.y);
  ctx.fillStyle = 'rgba(0,0,0,0.16)';
  ctx.beginPath();
  ctx.ellipse(0, 6, 24 * s, 7 * s, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#3f7031';
  ctx.beginPath();
  ctx.arc(-10 * s, 0, 12 * s, 0, Math.PI * 2);
  ctx.arc(8 * s, -4 * s, 13 * s, 0, Math.PI * 2);
  ctx.arc(0, -10 * s, 11 * s, 0, Math.PI * 2);
  ctx.fill();
  if (b.berries > 0) {
    ctx.fillStyle = '#d6455a';
    const spots = [[-12, -2], [6, -8], [12, 2], [-2, -12], [2, 4]];
    for (let i = 0; i < Math.min(b.berries, spots.length); i++) {
      ctx.beginPath();
      ctx.arc(spots[i][0] * s, spots[i][1] * s, 3.4 * s, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.restore();
}

// Draws the ground, stream and resources inside the camera view.
// cam: {x, y} top-left of the view in world coordinates.
export function drawTerrain(ctx, terrain, cam, vw, vh, t) {
  // Grass base.
  ctx.fillStyle = '#668844';
  ctx.fillRect(cam.x - 20, cam.y - 20, vw + 40, vh + 40);
  for (const p of terrain.patches) {
    if (p.x < cam.x - 100 || p.x > cam.x + vw + 100 || p.y < cam.y - 100 || p.y > cam.y + vh + 100) continue;
    ctx.fillStyle = p.tone;
    ctx.globalAlpha = 0.35;
    ctx.beginPath();
    ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
  // Trampled clearing around the spawn.
  ctx.fillStyle = '#8a7a52';
  ctx.globalAlpha = 0.5;
  ctx.beginPath();
  ctx.ellipse(SPAWN.x, SPAWN.y, 240, 170, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.globalAlpha = 1;
  // Stream: a blue band with a lighter centre line.
  ctx.strokeStyle = '#4d8fb5';
  ctx.lineWidth = 46;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.beginPath();
  terrain.stream.forEach((pt, i) => (i === 0 ? ctx.moveTo(pt.x, pt.y) : ctx.lineTo(pt.x, pt.y)));
  ctx.stroke();
  ctx.strokeStyle = '#7fb8d8';
  ctx.lineWidth = 18;
  ctx.beginPath();
  terrain.stream.forEach((pt, i) => (i === 0 ? ctx.moveTo(pt.x, pt.y) : ctx.lineTo(pt.x, pt.y)));
  ctx.stroke();

  const inView = (n) => n.x > cam.x - 90 && n.x < cam.x + vw + 90 && n.y > cam.y - 110 && n.y < cam.y + vh + 90;
  for (const r of terrain.rocks) if (r.hp > 0 && inView(r)) drawRock(ctx, r);
  for (const b of terrain.bushes) if (inView(b)) drawBush(ctx, b);
  // Pines last so their canopies overlap what stands behind them.
  const pines = terrain.pines.filter((p) => p.hp > 0 && inView(p)).sort((a, b) => a.y - b.y);
  for (const p of pines) drawPine(ctx, p, t);
  // Stumps where a pine was felled.
  ctx.fillStyle = '#7a5a35';
  for (const p of terrain.pines) {
    if (p.hp > 0 || !inView(p)) continue;
    ctx.beginPath();
    ctx.ellipse(p.x, p.y + 4, 12 * p.size, 5 * p.size, 0, 0, Math.PI * 2);
    ctx.fill();
  }
}
