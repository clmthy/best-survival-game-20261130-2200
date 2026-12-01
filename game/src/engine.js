// The engine: state, the fixed-step loop, input, the camera and rendering.
// It wires the modules together and owns nothing they own: terrain builds
// the world, the hero moves Wren, the hounds hunt, crafting builds things,
// the HUD draws the chrome. A shot (?shot=...) freezes a staged frame so
// the same seed always renders the same screenshot.

import { makeRng } from './rng.js';
import { createClock, clockAt, paintSky, makeFireflies, drawFireflies } from './clock.js';
import { buildTerrain, drawTerrain, SPAWN, WORLD_W, WORLD_H } from './terrain.js';
import { createHero, stepHero, drawHero } from './hero.js';
import { createHound, stepHounds, drawHounds } from './creatures.js';
import { createPack, tryCraft, placeCampfire, lightSources, stepBuilt, drawBuilt, recipeByKey } from './crafting.js';
import { drawHUD, drawTitle, drawGameOver, drawPaused } from './hud.js';

const VIEW_W = 960;
const VIEW_H = 540;
const STEP = 1 / 60;

function freshState(seed) {
  const rng = makeRng(seed);
  const clock = createClock();
  const state = {
    seed, rng, clock, elapsed: 0,
    clockState: clockAt(clock, 0),
    terrain: buildTerrain(rng),
    hero: createHero(SPAWN.x, SPAWN.y),
    pack: createPack(),
    hounds: [], campfires: [], walls: [], snares: [],
    particles: [], events: [], messages: [],
    gathered: 0, crafts: 0, drivenOff: 0, score: 0,
    mode: 'title', paused: false, shot: null, shotFrozen: false,
    cam: { x: 0, y: 0 }, camShift: { x: 0, y: 0 }, animT: 0, dayNoted: 1, lights: [],
    fireflies: makeFireflies(rng, 42, VIEW_W, VIEW_H),
    input: {
      left: false, right: false, up: false, down: false, sprint: false,
      swing: false, gather: false, eat: false, clicked: false,
      mouseX: 0, mouseY: 0,
    },
    nightCanvas: null,
  };
  state.hounds.push(createHound(rng, SPAWN.x, SPAWN.y));
  return state;
}

export function scoreOf(state) {
  return (state.clockState.day - 1) * 100 + state.crafts * 15 + state.drivenOff * 25 + state.gathered * 2;
}

function nearestHound(state) {
  let best = null;
  let bestD = Infinity;
  for (const h of state.hounds) {
    if (h.gone) continue;
    const d = Math.hypot(h.x - state.hero.x, h.y - state.hero.y);
    if (d < bestD) {
      bestD = d;
      best = h;
    }
  }
  return best ? { hound: best, d: bestD } : null;
}

export function createGame(canvas, opts = {}) {
  const ctx = canvas.getContext('2d');
  const seed = opts.seed ?? 1;
  let state = freshState(seed);
  if (opts.shot) stageShot(state, opts.shot);

  const night = document.createElement('canvas');
  night.width = VIEW_W;
  night.height = VIEW_H;
  state.nightCanvas = night;

  function step(dt) {
    state.elapsed += dt;
    state.clockState = clockAt(state.clock, state.elapsed);
    state.animT += dt;
    state.lights = lightSources(state);

    // A new day dawns: a little health back, and a warning.
    if (state.clockState.day > state.dayNoted) {
      state.dayNoted = state.clockState.day;
      state.hero.hp = Math.min(state.hero.maxHp, state.hero.hp + 8);
      state.messages.push({ text: `Day ${state.clockState.day} — the hounds grow bolder`, ttl: 4, alpha: 1 });
    }

    stepHero(state.hero, state.input, dt, state);
    stepHounds(state, dt);
    stepBuilt(state, dt);

    // Berry bushes regrow.
    for (const b of state.terrain.bushes) {
      if (b.berries <= 0 && b.regrow > 0) {
        b.regrow -= dt;
        if (b.regrow <= 0) b.berries = b.maxBerries;
      }
      b.shake = Math.max(0, b.shake - dt * 3);
    }
    for (const n of [...state.terrain.pines, ...state.terrain.rocks]) {
      n.shake = Math.max(0, n.shake - dt * 3);
    }

    // Particles: drift, fall, fade.
    for (const p of state.particles) {
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vy += 190 * dt;
      p.life -= dt;
    }
    state.particles = state.particles.filter((p) => p.life > 0);

    // Events become floating messages.
    for (const e of state.events) {
      if (e.kind === 'msg' && e.text) state.messages.push({ text: e.text, ttl: 4, alpha: 1 });
    }
    state.events.length = 0;
    for (const m of state.messages) {
      m.ttl -= dt;
      m.alpha = Math.max(0, Math.min(1, m.ttl));
    }
    state.messages = state.messages.filter((m) => m.ttl > 0);

    state.score = scoreOf(state);
    if (state.hero.hp <= 0 && state.mode === 'play') {
      state.mode = 'over';
      state.messages.push({ text: 'Wren has fallen…', ttl: 5, alpha: 1 });
    }
  }

  function updateCamera() {
    const hero = state.hero;
    let tx = hero.x - VIEW_W / 2;
    let ty = hero.y - VIEW_H / 2;
    // Lead the camera toward the nearest hound, so the danger is on screen
    // before it arrives.
    const near = nearestHound(state);
    if (near && near.d < 520) {
      const k = 0.32 * (1 - near.d / 520);
      tx += (near.hound.x - hero.x) * k;
      ty += (near.hound.y - hero.y) * k;
    }
    // camShift lets a staged shot put the hero off-centre (beside a panel).
    state.cam.x = Math.max(0, Math.min(WORLD_W - VIEW_W, tx + state.camShift.x));
    state.cam.y = Math.max(0, Math.min(WORLD_H - VIEW_H, ty + state.camShift.y));
  }

  function render() {
    const cs = state.clockState;
    ctx.clearRect(0, 0, VIEW_W, VIEW_H);
    paintSky(ctx, VIEW_W, VIEW_H, cs);
    updateCamera();
    ctx.save();
    ctx.translate(-state.cam.x, -state.cam.y);
    drawTerrain(ctx, state.terrain, state.cam, VIEW_W, VIEW_H, state.animT);
    drawBuilt(ctx, state, state.animT);
    drawHounds(ctx, state.hounds, state.animT, state.hero);
    drawHero(ctx, state.hero, state.animT);
    for (const p of state.particles) {
      ctx.globalAlpha = Math.max(0, p.life / p.max);
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
    ctx.restore();

    // Night: a dark wash with holes punched where the firelight falls.
    if (cs.darkness > 0.05) {
      const nctx = night.getContext('2d');
      nctx.clearRect(0, 0, VIEW_W, VIEW_H);
      nctx.globalCompositeOperation = 'source-over';
      nctx.fillStyle = `rgba(8,12,40,${(cs.darkness * 0.62).toFixed(3)})`;
      nctx.fillRect(0, 0, VIEW_W, VIEW_H);
      nctx.globalCompositeOperation = 'destination-out';
      for (const l of state.lights) {
        const sx = l.x - state.cam.x;
        const sy = l.y - state.cam.y;
        const g = nctx.createRadialGradient(sx, sy, 10, sx, sy, l.r);
        g.addColorStop(0, 'rgba(0,0,0,1)');
        g.addColorStop(0.7, 'rgba(0,0,0,0.85)');
        g.addColorStop(1, 'rgba(0,0,0,0)');
        nctx.fillStyle = g;
        nctx.beginPath();
        nctx.arc(sx, sy, l.r, 0, Math.PI * 2);
        nctx.fill();
      }
      const hx = state.hero.x - state.cam.x;
      const hy = state.hero.y - state.cam.y;
      const hg = nctx.createRadialGradient(hx, hy, 5, hx, hy, 70);
      hg.addColorStop(0, 'rgba(0,0,0,0.7)');
      hg.addColorStop(1, 'rgba(0,0,0,0)');
      nctx.fillStyle = hg;
      nctx.beginPath();
      nctx.arc(hx, hy, 70, 0, Math.PI * 2);
      nctx.fill();
      ctx.drawImage(night, 0, 0);
    }

    drawFireflies(ctx, state.fireflies, state.animT, cs.darkness);

    if (state.mode === 'title') drawTitle(ctx, state, VIEW_W, VIEW_H);
    else {
      drawHUD(ctx, state, VIEW_W, VIEW_H);
      if (state.mode === 'over') drawGameOver(ctx, state, VIEW_W, VIEW_H);
      if (state.paused) drawPaused(ctx, VIEW_W, VIEW_H);
    }
  }

  let raf = 0;
  let last = 0;
  let acc = 0;
  function frame(ts) {
    raf = requestAnimationFrame(frame);
    const now = ts / 1000;
    let dt = last ? now - last : 0;
    last = now;
    if (dt > 0.25) dt = 0.25;
    if (!state.shotFrozen) {
      if (state.mode === 'play' && !state.paused) {
        acc += dt;
        while (acc >= STEP) {
          step(STEP);
          acc -= STEP;
        }
      } else {
        // Title and game-over screens still breathe: fire flickers.
        state.animT += dt;
      }
    }
    render();
  }

  function keyHandler(e, down) {
    const k = e.key.toLowerCase();
    const input = state.input;
    if (k === 'arrowleft' || k === 'a') input.left = down;
    else if (k === 'arrowright' || k === 'd') input.right = down;
    else if (k === 'arrowup' || k === 'w') input.up = down;
    else if (k === 'arrowdown' || k === 's') input.down = down;
    else if (k === 'shift') input.sprint = down;
    else if (k === ' ') {
      input.swing = down;
      e.preventDefault();
    }
    if (['arrowleft', 'arrowright', 'arrowup', 'arrowdown', ' '].includes(k)) e.preventDefault();
    if (!down) return;
    if (k === 'e') input.gather = true;
    else if (k === 'c') input.eat = true;
    else if (k === 'f') {
      const msg = placeCampfire(state);
      if (msg) state.messages.push({ text: msg, ttl: 4, alpha: 1 });
    } else if (k === 'p' && state.mode === 'play') state.paused = !state.paused;
    else if (k === 'r') restart();
    else if (k === 'enter' && state.mode === 'title') state.mode = 'play';
    else if (['1', '2', '3', '4'].includes(k)) {
      const recipe = recipeByKey(k);
      const msg = recipe ? tryCraft(state, recipe.id) : null;
      if (msg) state.messages.push({ text: msg, ttl: 4, alpha: 1 });
    }
  }

  function restart() {
    const shot = state.shot;
    state = freshState(seed);
    state.nightCanvas = night;
    if (shot) stageShot(state, shot);
    else state.mode = 'play';
  }

  function clickHandler(e) {
    const rect = canvas.getBoundingClientRect();
    const sx = ((e.clientX - rect.left) / rect.width) * VIEW_W;
    const sy = ((e.clientY - rect.top) / rect.height) * VIEW_H;
    if (state.mode === 'title') {
      state.mode = 'play';
      return;
    }
    state.input.mouseX = sx + state.cam.x;
    state.input.mouseY = sy + state.cam.y;
    state.input.clicked = true;
  }

  function start() {
    window.addEventListener('keydown', (e) => keyHandler(e, true));
    window.addEventListener('keyup', (e) => keyHandler(e, false));
    canvas.addEventListener('click', clickHandler);
    // Losing the window mid-hunt pauses instead of letting Wren starve
    // while nobody is looking.
    window.addEventListener('blur', () => {
      if (state.mode === 'play') state.paused = true;
    });
    raf = requestAnimationFrame(frame);
  }

  function stop() {
    cancelAnimationFrame(raf);
  }

  return { get state() { return state; }, start, stop, restart, render, step };
}

// Stage a deterministic screenshot frame. The staged state is frozen: the
// loop renders it but never steps it, so the same seed gives the same frame.
export function stageShot(state, shot) {
  state.shot = shot;
  state.shotFrozen = true;
  state.animT = 1.2;
  if (shot === 'start') {
    state.mode = 'title';
    state.elapsed = 2;
    state.clockState = clockAt(state.clock, 2);
    // Wren and her campfire stand left of the title panel, not behind it.
    state.camShift = { x: 280, y: 0 };
    state.campfires.push({ x: SPAWN.x - 60, y: SPAWN.y + 150, fuel: 100, r: 175 });
    state.hero.x = SPAWN.x + 30;
    state.hero.y = SPAWN.y + 90;
    state.hounds = [createHound(state.rng, SPAWN.x, SPAWN.y)];
    state.hounds[0].x = SPAWN.x + 330;
    state.hounds[0].y = SPAWN.y - 130;
    state.lights = lightSources(state);
    state.score = scoreOf(state);
  } else if (shot === 'play') {
    state.mode = 'play';
    state.elapsed = 90 + 32;
    state.clockState = clockAt(state.clock, state.elapsed);
    state.dayNoted = 2;
    // Wren beside a pine, mid-chop, chips in the air.
    const pine = state.terrain.pines.find((p) => p.hp > 0 && Math.hypot(p.x - SPAWN.x, p.y - SPAWN.y) < 420) || state.terrain.pines[0];
    pine.hp = 1;
    pine.shake = 1;
    state.hero.x = pine.x + 52;
    state.hero.y = pine.y + 34;
    state.hero.dir = -1;
    state.hero.gatherT = 0.28;
    state.hero.swingT = 0.14;
    state.hero.swingDir = Math.PI;
    state.hero.hasAxe = true;
    state.hero.hasTorch = true;
    state.pack = { wood: 8, stone: 5, berry: 4, meat: 1, torch: 1, axe: 1, snare: 0, wall: 1 };
    state.gathered = 14;
    state.crafts = 3;
    state.drivenOff = 1;
    state.campfires.push({ x: state.hero.x + 74, y: state.hero.y + 46, fuel: 92, r: 175 });
    state.walls.push({ x: state.hero.x + 118, y: state.hero.y - 14, hp: 3 });
    state.hounds = [createHound(state.rng, state.hero.x, state.hero.y)];
    state.hounds[0].x = state.hero.x + 300;
    state.hounds[0].y = state.hero.y - 96;
    for (let i = 0; i < 7; i++) {
      state.particles.push({
        x: pine.x - 10 + i * 4, y: pine.y - 30 - i * 3,
        vx: -40 - i * 12, vy: -30 - i * 8, life: 0.4, max: 0.4,
        color: '#8a6a3b', size: 3.5,
      });
    }
    state.messages = [{ text: 'Day 2 — keep the fire lit', ttl: 4, alpha: 1 }];
    state.lights = lightSources(state);
    state.score = scoreOf(state);
  } else if (shot === 'end') {
    state.mode = 'over';
    state.elapsed = 3 * 90 + 75;
    state.clockState = clockAt(state.clock, state.elapsed);
    state.dayNoted = 4;
    state.hero.x = SPAWN.x + 20;
    state.hero.y = SPAWN.y + 70;
    state.hero.hp = 0;
    state.pack = { wood: 3, stone: 2, berry: 1, meat: 0, torch: 1, axe: 1, snare: 0, wall: 2 };
    state.gathered = 41;
    state.crafts = 7;
    state.drivenOff = 4;
    // The campfire burns left of the tally panel, its flame in view.
    state.campfires.push({ x: SPAWN.x - 230, y: SPAWN.y + 150, fuel: 64, r: 175 });
    state.hounds = [createHound(state.rng, SPAWN.x, SPAWN.y)];
    state.hounds[0].x = SPAWN.x + 300;
    state.hounds[0].y = SPAWN.y - 110;
    state.hounds[0].state = 'hunt';
    state.lights = lightSources(state);
    state.score = scoreOf(state);
  }
  return state;
}
