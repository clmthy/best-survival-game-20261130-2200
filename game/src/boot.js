// Boot: read the URL, build the game, start it.
//   ?seed=1            world seed (default 1)
//   ?shot=start|play|end   stage a frozen screenshot frame instead of playing
// No shot parameter means the title screen, waiting for Enter or a click.

import { createGame } from './engine.js';

const params = new URLSearchParams(window.location.search);
const seedRaw = Number.parseInt(params.get('seed') || '1', 10);
const seed = Number.isFinite(seedRaw) ? seedRaw : 1;
const shot = params.get('shot');
const validShots = ['start', 'play', 'end'];
const shotName = validShots.includes(shot) ? shot : null;

// Screenshot frames fill the whole viewport: hide the page chrome so the
// capture is the game itself, edge to edge.
if (shotName) document.body.classList.add('shot');

const canvas = document.getElementById('game');
const game = createGame(canvas, { seed, shot: shotName });

// Keep the page title in sync with the run, so a screenshot's tab is honest.
document.title = shotName ? `EMBERWILD — ${shotName}` : 'EMBERWILD — Wren against the Gloomhounds';

// A failed module load should say so on the page, not fail silently.
window.addEventListener('error', (e) => {
  const el = document.querySelector('.hint');
  if (el) el.textContent = 'EMBERWILD failed to start: ' + (e.message || 'unknown error');
});

game.start();
// Paint one frame synchronously, so a screenshot taken right after load
// never catches an empty canvas before the first animation frame.
game.render();

// A tiny hook for the maker: window.__ember exposes the live state for
// debugging in the console. It changes nothing in the game itself.
window.__ember = game;
