// Seeded random numbers for EMBERWILD.
// A small xorshift128 generator seeded with a splitmix-style mixer, so the
// same seed always grows the same forest. No library, no Math.random here:
// every random choice in the game flows through one of these streams.

export function makeRng(seed) {
  let s = (seed >>> 0) || 1;
  const mix = (v) => {
    v = (v ^ (v >>> 16)) >>> 0;
    v = Math.imul(v, 0x45d9f3b) >>> 0;
    v = (v ^ (v >>> 16)) >>> 0;
    v = Math.imul(v, 0x45d9f3b) >>> 0;
    v = (v ^ (v >>> 16)) >>> 0;
    return v >>> 0;
  };
  let a = mix(s ^ 0x9e3779b9) || 1;
  let b = mix(s ^ 0x85ebca6b) || 2;
  let c = mix(s ^ 0x27d4eb2f) || 3;
  let d = mix(s ^ 0xc2b2ae35) || 4;

  function next() {
    // xorshift128: four-word state, one word out per step.
    let t = d;
    const u = a;
    d = c;
    c = b;
    b = u;
    t ^= t << 11;
    t ^= t >>> 8;
    a = (t ^ u ^ (u >>> 19)) >>> 0;
    return a / 4294967296;
  }

  return {
    next,
    float(min, max) {
      return min + next() * (max - min);
    },
    int(min, max) {
      // Inclusive on both ends, so int(0, 2) can return 0, 1 or 2.
      return min + Math.floor(next() * (max - min + 1));
    },
    pick(list) {
      return list[Math.floor(next() * list.length)];
    },
    chance(p) {
      return next() < p;
    },
    // A fresh stream derived from this one, so a subsystem (particles,
    // ambient critters) can draw without disturbing the world's sequence.
    fork() {
      return makeRng(Math.floor(next() * 2147483647) + 1);
    },
    shuffle(list) {
      const out = list.slice();
      for (let i = out.length - 1; i > 0; i--) {
        const j = Math.floor(next() * (i + 1));
        const tmp = out[i];
        out[i] = out[j];
        out[j] = tmp;
      }
      return out;
    },
  };
}

// A cheap deterministic wobble for ambient motion (fireflies, grass sway):
// same (seed, t) always gives the same offset, so staged screenshots are stable.
export function wobble(seed, t, amp) {
  return Math.sin(t * 1.7 + seed * 2.39996) * amp + Math.sin(t * 0.83 + seed * 1.31) * amp * 0.5;
}
