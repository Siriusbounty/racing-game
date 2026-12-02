// Bootstrap + main loop. Parses ?seed= (deterministic RNG), ?shot= (staging
// for screenshots) and ?sim= (autopilot drives the player car). Fixed-step
// loop, clamped dt, so a headless virtual-time run advances the race.

import { CANVAS_W, CANVAS_H } from './config.js';
import { mulberry32, hashSeed } from './random.js';
import { buildTrack } from './track.js';
import { makeGame, update } from './game.js';
import { render, prerenderTrack } from './render.js';
import { makeInput } from './input.js';
import { makeAudio } from './audio.js';
import { stageShot } from './shots.js';

const params = new URLSearchParams(location.search);
const seedStr = params.get('seed') || '7';
const shot = params.get('shot') || '';
const sim = params.get('sim') === '1';

const canvas = document.getElementById('game');
canvas.width = CANVAS_W;
canvas.height = CANVAS_H;
const ctx = canvas.getContext('2d');

const track = buildTrack();
const game = makeGame(track, seedStr);
game.autopilot = sim;
game.trackCanvas = prerenderTrack(track, mulberry32(hashSeed(seedStr + '-track')));
// Deterministic gameplay RNG for this session.
game.rng = mulberry32(hashSeed(seedStr));

const input = makeInput();
const audio = makeAudio();

if (shot) {
  stageShot(game, shot);
}

window.__game = game;

let last = performance.now();
function frame(now) {
  const dt = Math.min(0.05, Math.max(0.0001, (now - last) / 1000));
  last = now;
  update(game, dt, input, audio);
  render(ctx, game, dt);
  input.endFrame();
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
