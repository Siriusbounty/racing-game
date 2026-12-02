// Game state machine + race logic: title → countdown → racing → results,
// plus pause. Lap/position bookkeeping lives here (unwrapped progress, so
// the start-line wrap can never lose a lap). One frame of racing is
// advanceRace(), shared by live play and by shots.js pre-runs.

import { LAPS, CARS, BOOST_PADS, BEST_KEY, PHYSICS } from './config.js';
import { mulberry32, clamp, fmtTime } from './random.js';
import { pointAt } from './track.js';
import { makeCar, stepCar, collideCars } from './car.js';
import { driveAI } from './ai.js';
import { spawnSmoke, spawnSpark, spawnDust } from './render.js';

export function makeGame(track, seedStr) {
  const game = {
    track,
    seedStr,
    rng: mulberry32(0),
    state: 'title',
    prevState: 'title',
    cars: [],
    particles: [],
    marks: [],
    cam: { x: 1200, y: 800 },
    trackCanvas: null,
    raceMs: 0,
    lapStartMs: 0,
    countdownMs: 0,
    countdownStep: 0,
    lastBeepStep: 0,
    titleMs: 0,
    message: '',
    messageColor: '#ffd21f',
    messageUntil: 0,
    positions: [],
    results: [],
    finishDelayMs: 0,
    bestLapMs: null,
    autopilot: false,
  };
  try {
    const saved = Number(localStorage.getItem(BEST_KEY));
    if (saved > 0) game.bestLapMs = saved;
  } catch { /* no storage on some hosts */ }
  track.boostPads = BOOST_PADS.map((p) => ({
    at: p.at * track.total,
    off: p.off,
  }));
  resetRace(game);
  return game;
}

function gridSpot(track, i) {
  const row = Math.floor(i / 2);
  const col = i % 2;
  const progress = -52 - row * 44;
  const lateral = col === 0 ? -30 : 30;
  const p = pointAt(track, progress);
  const nx = -Math.sin(p.heading);
  const ny = Math.cos(p.heading);
  return {
    x: p.x + nx * lateral,
    y: p.y + ny * lateral,
    angle: p.heading,
    progress,
  };
}

export function resetRace(game) {
  game.rng = mulberry32(game.seedStr.split('').reduce((a, c) => ((a * 31 + c.charCodeAt(0)) >>> 0), 7));
  game.cars = CARS.map((def, i) => {
    const spot = gridSpot(game.track, i);
    const car = makeCar(def, spot.x, spot.y, spot.angle);
    car.unwrapped = spot.progress; // negative: behind the start line
    car.prevProgress = game.track.total + spot.progress;
    car.sampleIndex = 0;
    return car;
  });
  game.particles = [];
  game.marks = [];
  game.raceMs = 0;
  game.lapStartMs = 0;
  game.countdownMs = 0;
  game.countdownStep = 0;
  game.lastBeepStep = 0;
  game.message = '';
  game.results = [];
  game.finishDelayMs = 0;
  game.positions = game.cars.map((_, i) => i + 1);
  game.cam.x = 1200;
  game.cam.y = 800;
  game.state = 'title';
}

export function startCountdown(game, audio) {
  game.state = 'countdown';
  game.countdownMs = 0;
  game.countdownStep = 0;
  game.lastBeepStep = 0;
  if (audio) audio.unlock();
}

function setMessage(game, text, color, durMs) {
  game.message = text;
  game.messageColor = color || '#ffd21f';
  game.messageUntil = game.raceMs + durMs;
}

function updatePositions(game) {
  const order = [...game.cars]
    .map((car, i) => ({ i, prog: car.finished ? 1e12 - car.finishMs : car.unwrapped }))
    .sort((a, b) => b.prog - a.prog);
  const pos = new Array(game.cars.length);
  order.forEach((o, rank) => { pos[o.i] = rank + 1; });
  game.positions = pos;
}

function recordLap(game, car) {
  const lapMs = game.raceMs - car.lapStartMs;
  car.lapTimes.push(lapMs);
  car.lapStartMs = game.raceMs;
  if (car.player) {
    if (!game.bestLapMs || lapMs < game.bestLapMs) {
      game.bestLapMs = lapMs;
      try { localStorage.setItem(BEST_KEY, String(lapMs)); } catch { /* ignore */ }
    }
    if (car.lap === LAPS) setMessage(game, 'FINAL LAP', '#ffd21f', 2200);
  }
}

// One physics + bookkeeping step for all cars. playerInput is the player
// car's input for this frame (AI drives it when game.autopilot).
export function advanceRace(game, dt, playerInput) {
  const track = game.track;
  const player = game.cars[0];
  for (let i = 0; i < game.cars.length; i++) {
    const car = game.cars[i];
    if (car.finished) continue;
    const input = car.player
      ? playerInput
      : driveAI(car, track, dt, player.unwrapped, game.rng);
    const prevProgress = car.progress;
    stepCar(car, input, dt, track, game.raceMs);
    // Unwrap progress across the start line.
    let d = car.progress - prevProgress;
    if (d < -track.total / 2) d += track.total;
    else if (d > track.total / 2) d -= track.total;
    car.unwrapped += d;
    car.raceProgress = car.unwrapped;
    const lap = clamp(Math.floor(car.unwrapped / track.total) + 1, 1, LAPS + 1);
    if (lap > car.lap && car.lap <= LAPS) {
      car.lap = lap;
      if (lap <= LAPS) recordLap(game, car);
    }
    if (car.unwrapped >= LAPS * track.total && !car.finished) {
      car.finished = true;
      car.finishMs = game.raceMs;
      car.lap = LAPS + 1;
      // The final lap counts too: push its time (no FINAL LAP message here).
      const finalLapMs = game.raceMs - car.lapStartMs;
      car.lapTimes.push(finalLapMs);
      if (car.player && (!game.bestLapMs || finalLapMs < game.bestLapMs)) {
        game.bestLapMs = finalLapMs;
        try { localStorage.setItem(BEST_KEY, String(finalLapMs)); } catch { /* ignore */ }
      }
    }
    // Particles + tyre marks.
    if (car.drifting && Math.abs(car.speed) > 120) {
      spawnSmoke(game, car);
      if (game.marks.length < 900) {
        const bx = car.x - Math.cos(car.angle) * 12;
        const by = car.y - Math.sin(car.angle) * 12;
        game.marks.push({
          x1: bx - Math.cos(car.angle) * 6, y1: by - Math.sin(car.angle) * 6,
          x2: bx + Math.cos(car.angle) * 6, y2: by + Math.sin(car.angle) * 6,
          alpha: 0.5,
        });
      }
    } else if (car.offTrack && Math.abs(car.speed) > 150) {
      if (game.rng() < 0.5) spawnDust(game, car);
    }
    if (car.wallHit > 0.35 && game.rng() < 0.6) spawnSpark(game, car);
  }
  // Car-car collisions.
  for (let i = 0; i < game.cars.length; i++) {
    for (let j = i + 1; j < game.cars.length; j++) {
      collideCars(game.cars[i], game.cars[j]);
    }
  }
  updatePositions(game);
}

function computeResults(game) {
  const track = game.track;
  const rows = game.cars.map((car, i) => {
    let totalMs;
    if (car.finished) totalMs = car.finishMs;
    else {
      const remaining = LAPS * track.total - car.unwrapped;
      const avgSpeed = clamp((car.unwrapped + 250) / Math.max(1, game.raceMs / 1000), 150, 480);
      totalMs = game.raceMs + (remaining / avgSpeed) * 1000;
    }
    const bestMs = car.lapTimes.length ? Math.min(...car.lapTimes) : null;
    return { name: car.name, player: car.player, totalMs, bestMs, index: i };
  });
  rows.sort((a, b) => a.totalMs - b.totalMs);
  rows.forEach((r, i) => { r.pos = i + 1; });
  return rows;
}

export function update(game, dt, input, audio) {
  // Global keys.
  if (input.consume('mute') && audio) {
    audio.setMuted(!audio.isMuted());
  }
  if (game.state === 'title') {
    game.titleMs += dt * 1000;
    if (input.consume('enter') || input.consumeClick()) {
      startCountdown(game, audio);
    }
    return;
  }
  if (game.state === 'countdown') {
    game.countdownMs += dt * 1000;
    const step = Math.min(3, Math.floor(game.countdownMs / 750) + 1);
    if (step !== game.lastBeepStep && step <= 3) {
      game.lastBeepStep = step;
      game.countdownStep = step;
      if (audio) audio.count(false);
    }
    if (game.countdownMs >= 2250) {
      game.state = 'racing';
      game.raceMs = 0;
      game.lapStartMs = 0;
      for (const car of game.cars) {
        car.lapStartMs = 0;
        car.lapTimes = [];
      }
      game.countdownStep = 0;
      setMessage(game, 'GO!', '#19c2b8', 900);
      if (audio) audio.count(true);
    }
    return;
  }
  if (game.state === 'racing') {
    if (input.consume('pause')) {
      game.prevState = 'racing';
      game.state = 'paused';
      return;
    }
    if (input.consume('restart')) {
      resetRace(game);
      startCountdown(game, audio);
      return;
    }
    game.raceMs += dt * 1000;
    if (game.message && game.raceMs > game.messageUntil) game.message = '';
    const player = game.cars[0];
    const playerInput = game.autopilot
      ? driveAI(player, game.track, dt, player.unwrapped, game.rng)
      : input.drive();
    advanceRace(game, dt, playerInput);
    if (audio) {
      audio.update(Math.abs(player.speed), PHYSICS.maxSpeed, player.drifting, player.offTrack, true);
    }
    if (player.finished && game.finishDelayMs === 0) {
      game.finishDelayMs = 1500;
      if (audio) audio.fanfare();
    }
    if (game.finishDelayMs > 0) {
      game.finishDelayMs -= dt * 1000;
      if (game.finishDelayMs <= 0) {
        game.results = computeResults(game);
        game.state = 'results';
        game.titleMs = 0;
      }
    }
    return;
  }
  if (game.state === 'paused') {
    if (input.consume('pause')) {
      game.state = game.prevState;
      return;
    }
    if (input.consume('restart')) {
      resetRace(game);
      startCountdown(game, audio);
    }
    return;
  }
  if (game.state === 'results') {
    game.titleMs += dt * 1000;
    if (input.consume('restart') || input.consume('enter')) {
      resetRace(game);
      startCountdown(game, audio);
    }
  }
}

export { fmtTime };
