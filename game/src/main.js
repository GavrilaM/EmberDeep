// The entry point: build the game, and stage a screenshot scene when the URL asks for one.
// `?shot=shelter|start|vent|blizzard|dawn&seed=7` is what the capture script uses.

import { CONFIG } from './config.js';
import { Game } from './game.js';
import { applyShot } from './shots.js';

function reportError(message) {
  document.title = `error: ${message}`;
  const tag = document.getElementById('shotTag');
  if (tag) {
    tag.classList.remove('hidden');
    tag.textContent = `ERROR ${message}`;
    tag.style.color = '#ff8080';
    tag.style.fontSize = '14px';
    tag.style.maxWidth = '90vw';
    tag.style.whiteSpace = 'pre-wrap';
    tag.style.zIndex = '99';
  }
}

window.addEventListener('error', (event) => {
  const stack = event.error && event.error.stack ? event.error.stack.split('\n').slice(0, 4).join(' | ') : '';
  reportError(`${event.message} ${stack}`);
});
window.addEventListener('unhandledrejection', (event) => reportError(String(event.reason)));

const canvas = document.getElementById('scene');
const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number(params.get('seed'));
const seed = Number.isFinite(seedParam) && seedParam > 0 ? seedParam : CONFIG.world.seed;
const zoomParam = Number(params.get('zoom'));
if (Number.isFinite(zoomParam) && zoomParam > 2) CONFIG.render.viewHeight = zoomParam;

const game = new Game(canvas);
window.__emberdeep = game;

if (shot) {
  game.shotName = shot;
  game.newRun(seed);
  applyShot(game, shot, seed);
  game.paused = true;
  document.title = `Emberdeep — ${shot}`;
}

// Shots wait a few frames so textures, snow and the heat haze are all on screen before capture.
let frames = 0;
function announce() {
  frames++;
  if (frames === 4) {
    window.__shotReady = true;
    if (shot) document.title = `ready:${shot}`;
    return;
  }
  if (frames < 4) requestAnimationFrame(announce);
}
requestAnimationFrame(announce);
