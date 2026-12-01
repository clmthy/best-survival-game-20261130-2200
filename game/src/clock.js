// The day/night cycle for EMBERWILD.
// One day lasts 90 seconds: 60 of daylight, then 30 of night. Dawn and dusk
// are short ramps at the edges, so the light changes instead of snapping.
// The clock only answers questions; the engine owns the elapsed time.

export const DAY_LENGTH = 90;
export const DAYLIGHT = 60;

export function createClock() {
  return { dayLength: DAY_LENGTH, daylight: DAYLIGHT };
}

// elapsed: seconds since the run started. Returns the current day (1-based),
// where we are inside it, and how dark it is (0 = full day, 1 = deep night).
export function clockAt(clock, elapsed) {
  const day = Math.floor(elapsed / clock.dayLength) + 1;
  const inDay = elapsed % clock.dayLength;
  let phase = 'day';
  let darkness = 0;
  if (inDay < clock.daylight - 8) {
    phase = 'day';
    darkness = 0;
  } else if (inDay < clock.daylight) {
    phase = 'dusk';
    darkness = ((inDay - (clock.daylight - 8)) / 8) * 0.55;
  } else if (inDay < clock.dayLength - 8) {
    phase = 'night';
    darkness = 0.88;
  } else {
    phase = 'dawn';
    darkness = 0.88 * (1 - (inDay - (clock.dayLength - 8)) / 8);
  }
  return { day, inDay, phase, darkness, isNight: phase === 'night' || phase === 'dusk' };
}

// One-word label for the HUD clock, so the phase text never drifts from
// the cycle itself.
export function phaseLabel(cs) {
  if (cs.phase === 'day') return cs.inDay < 12 ? 'MORNING' : 'DAY';
  return cs.phase.toUpperCase();
}

// Sky colours for a darkness value, lerped between a pale morning blue and
// a deep night blue. The world is drawn under this wash.
export function skyStops(darkness) {
  const lerp = (a, b) => Math.round(a + (b - a) * darkness);
  const top = `rgb(${lerp(168, 16)},${lerp(206, 22)},${lerp(236, 52)})`;
  const bottom = `rgb(${lerp(226, 52)},${lerp(238, 66)},${lerp(214, 110)})`;
  return [top, bottom];
}

export function paintSky(ctx, w, h, cs) {
  const [top, bottom] = skyStops(cs.darkness);
  const g = ctx.createLinearGradient(0, 0, 0, h);
  g.addColorStop(0, top);
  g.addColorStop(1, bottom);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, w, h);
  // Sun by day, moon by night, sliding across the same arc.
  const frac = cs.inDay / DAY_LENGTH;
  const mx = w * (0.12 + 0.76 * frac);
  const my = h * (0.3 - 0.18 * Math.sin(Math.PI * frac));
  if (cs.phase === 'night' || cs.phase === 'dusk') {
    ctx.fillStyle = '#f4eeda';
    ctx.beginPath();
    ctx.arc(mx, my, 20, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(210,200,170,0.9)';
    ctx.beginPath();
    ctx.arc(mx - 6, my - 4, 4, 0, Math.PI * 2);
    ctx.arc(mx + 7, my + 6, 3, 0, Math.PI * 2);
    ctx.fill();
  } else {
    ctx.fillStyle = '#ffd94d';
    ctx.beginPath();
    ctx.arc(mx, my, 22, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(255,217,77,0.35)';
    ctx.beginPath();
    ctx.arc(mx, my, 32, 0, Math.PI * 2);
    ctx.fill();
  }
  // Stars fade in with the dark.
  if (cs.darkness > 0.25) {
    ctx.fillStyle = `rgba(255,255,255,${(cs.darkness - 0.25) * 0.9})`;
    for (let i = 0; i < 42; i++) {
      const sx = ((i * 173.3) % 1) * w;
      const sy = ((i * 97.7) % 1) * h * 0.55;
      const tw = 0.5 + 0.5 * Math.sin(i * 7.3 + cs.inDay * 2);
      ctx.fillRect(sx, sy, 1.6 * tw + 0.6, 1.6 * tw + 0.6);
    }
  }
}

// Fireflies: fixed seed points that drift on sine paths, visible at night.
export function makeFireflies(rng, count, w, h) {
  const flies = [];
  for (let i = 0; i < count; i++) {
    flies.push({
      x: rng.float(0, w),
      y: rng.float(0, h),
      s1: rng.float(0, 20),
      s2: rng.float(0, 20),
      r: rng.float(1.2, 2.4),
    });
  }
  return flies;
}

export function drawFireflies(ctx, flies, t, darkness) {
  if (darkness < 0.3) return;
  const a = Math.min(1, (darkness - 0.3) * 1.6);
  for (const f of flies) {
    const x = f.x + Math.sin(t * 0.6 + f.s1) * 14;
    const y = f.y + Math.cos(t * 0.45 + f.s2) * 10;
    const glow = 0.35 + 0.65 * Math.abs(Math.sin(t * 2 + f.s1));
    ctx.fillStyle = `rgba(190,255,120,${(a * glow).toFixed(3)})`;
    ctx.beginPath();
    ctx.arc(x, y, f.r, 0, Math.PI * 2);
    ctx.fill();
  }
}
