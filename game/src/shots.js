// Screenshot staging: puts the game into a deterministic, photogenic state
// for each shot, by pre-running the real race (autopilot on every car) so
// lap times, tyre marks and smoke are genuine, not painted on.
//   ?shot=start  — title screen over the full-track overview (the cover)
//   ?shot=grid   — countdown lights, cars on the grid
//   ?shot=race   — mid-race, lap 2, hairpin exit, player drifting
//   ?shot=duel   — lap 3, player side-by-side with the leader
//   ?shot=finish — results screen after a full race

import { LAPS } from './config.js';
import { driveAI } from './ai.js';
import { advanceRace, startCountdown } from './game.js';

const DT = 1 / 60;

function preRun(game, untilUnwrapped, maxSteps = 24000) {
  // Drive every car with the AI (player included) until the player's
  // unwrapped progress reaches the target, then stop mid-race.
  const player = game.cars[0];
  let steps = 0;
  while (player.unwrapped < untilUnwrapped && steps < maxSteps) {
    game.raceMs += DT * 1000;
    const input = driveAI(player, game.track, DT, player.unwrapped, game.rng);
    advanceRace(game, DT, input);
    steps++;
  }
  return steps;
}

function beginRace(game) {
  // Skip the title + countdown: cars go, race clock runs from 0.
  game.state = 'racing';
  game.raceMs = 0;
  game.lapStartMs = 0;
  for (const car of game.cars) {
    car.lapStartMs = 0;
    car.lapTimes = [];
  }
}

export function stageShot(game, name) {
  const track = game.track;
  if (name === 'start') {
    game.state = 'title';
    return;
  }
  if (name === 'grid') {
    game.state = 'countdown';
    game.countdownMs = 1500;
    game.countdownStep = 2;
    game.lastBeepStep = 2;
    return;
  }
  if (name === 'race') {
    beginRace(game);
    // Lap 2, just past the hairpin exit (progress ~0.44 of lap 2).
    preRun(game, track.total * 1.44);
    return;
  }
  if (name === 'duel') {
    beginRace(game);
    // Lap 3, deep in the race where the rubber-band keeps the pack close.
    preRun(game, track.total * 2.62);
    return;
  }
  if (name === 'finish') {
    beginRace(game);
    // Run the whole race; the player finishes and the results screen shows.
    const player = game.cars[0];
    let steps = 0;
    while (!player.finished && steps < 24000) {
      game.raceMs += DT * 1000;
      const input = driveAI(player, game.track, DT, player.unwrapped, game.rng);
      advanceRace(game, DT, input);
      steps++;
    }
    // Let the finish delay elapse so the results screen is up.
    game.finishDelayMs = 0;
    game.results = game.cars
      .map((car) => {
        let totalMs;
        if (car.finished) totalMs = car.finishMs;
        else {
          const remaining = LAPS * track.total - car.unwrapped;
          const avg = Math.max(150, (car.unwrapped + 250) / Math.max(1, game.raceMs / 1000));
          totalMs = game.raceMs + (remaining / avg) * 1000;
        }
        const bestMs = car.lapTimes.length ? Math.min(...car.lapTimes) : null;
        return { name: car.name, player: car.player, totalMs, bestMs };
      })
      .sort((a, b) => a.totalMs - b.totalMs)
      .map((r, i) => ({ ...r, pos: i + 1 }));
    game.state = 'results';
    game.titleMs = 600; // steady (not blinking) for the shot
    return;
  }
  // Unknown shot: leave the title up.
  game.state = 'title';
}
