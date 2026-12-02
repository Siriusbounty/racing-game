// Car physics: one arcade model shared by the player and the AI rivals.
// Top-down, velocity split into forward + lateral so drifting is a real
// choice: handbrake (or hard steering at speed) hangs the tail out, keeps
// momentum through a corner, and costs grip on exit.

import { PHYSICS } from './config.js';
import { clamp, angleDiff } from './random.js';
import { nearestSample, pointAt } from './track.js';

export function makeCar(def, x, y, angle) {
  return {
    name: def.name,
    color: def.color,
    dark: def.dark,
    number: def.number,
    skill: def.skill || 1,
    player: !!def.player,
    x, y, angle,
    vx: 0, vy: 0,
    speed: 0,            // forward speed (signed px/s)
    steer: 0,            // -1..1 smoothed steering
    drifting: false,
    offTrack: false,
    wallHit: 0,          // cooldown timer after a wall scrape
    boost: 0,            // boost seconds remaining
    boostCooldown: 0,
    sampleIndex: 0,
    progress: 0,         // px along the loop (nearest sample)
    lap: 1,
    nextGate: 0,
    raceProgress: 0,     // lap-1 * total + progress, for ranking
    finished: false,
    finishMs: null,
    lapStartMs: 0,
    lapTimes: [],
    wrongWay: 0,         // seconds spent heading away from the next gate
    smoke: 0,            // particle spawn accumulator
  };
}

// input: {throttle 0..1, brake 0..1, steer -1..1, handbrake bool}
// dt in seconds; nowMs is race clock ms; track is the built track.
export function stepCar(car, input, dt, track, nowMs) {
  const P = PHYSICS;
  const fwdX = Math.cos(car.angle);
  const fwdY = Math.sin(car.angle);

  // Current forward / lateral velocity split.
  let fwdSpeed = car.vx * fwdX + car.vy * fwdY;
  let latSpeed = -car.vx * fwdY + car.vy * fwdX;

  // Steering: less lock at high speed, more while drifting.
  const speedAbs = Math.abs(fwdSpeed);
  const speedFactor = clamp(1 - speedAbs / (P.maxSpeed * 1.6), 0.35, 1);
  const targetSteer = clamp(input.steer, -1, 1);
  car.steer += (targetSteer - car.steer) * Math.min(1, dt * 11);
  const wantDrift = input.handbrake || (Math.abs(car.steer) > 0.92 && speedAbs > P.maxSpeed * 0.55);
  car.drifting = wantDrift && speedAbs > 90;
  const turn = car.steer * P.steerRate * speedFactor * (car.drifting ? 1.5 : 1);
  car.angle += turn * dt * (fwdSpeed >= 0 ? 1 : -1);

  // Engine / brake / drag.
  const boostMult = car.boost > 0 ? 1.28 : 1;
  const maxSpeed = P.maxSpeed * (car.offTrack ? P.offTrackMax : 1) * boostMult * car.skill;
  if (input.throttle > 0) {
    fwdSpeed += P.accel * input.throttle * dt * (fwdSpeed < maxSpeed ? 1 : 0.25);
  }
  if (input.brake > 0) {
    if (fwdSpeed > 30) fwdSpeed -= P.brake * input.brake * dt;
    else fwdSpeed -= P.accel * 0.6 * input.brake * dt; // reverse
  }
  if (input.throttle <= 0 && input.brake <= 0) {
    fwdSpeed -= fwdSpeed * 0.35 * dt; // coast
  }
  const drag = car.offTrack ? P.offTrackDrag : P.drag;
  fwdSpeed -= fwdSpeed * drag * dt;
  if (car.drifting) fwdSpeed *= Math.pow(P.driftSpeedKeep, dt * 60);
  fwdSpeed = clamp(fwdSpeed, -P.reverseMax, maxSpeed * 1.06);

  // Lateral grip: drifting keeps the slide, normal driving kills it.
  const grip = car.drifting ? P.driftGrip : (car.offTrack ? P.grip * 0.55 : P.grip);
  latSpeed *= Math.exp(-grip * dt);

  // Recompose velocity in the (possibly new) heading frame.
  const nx = Math.cos(car.angle);
  const ny = Math.sin(car.angle);
  car.vx = nx * fwdSpeed - ny * latSpeed;
  car.vy = ny * fwdSpeed + nx * latSpeed;
  car.speed = fwdSpeed;
  car.x += car.vx * dt;
  car.y += car.vy * dt;

  // Track position + off-track + wall.
  const near = nearestSample(track, car.x, car.y, car.sampleIndex);
  car.sampleIndex = near.index;
  car.progress = track.cum[near.index];
  car.offTrack = near.dist > track.half + 4;
  const wallDist = track.half + 120;
  if (near.dist > wallDist) {
    // Bounce off the outer barrier back toward the centerline.
    const s = track.samples[near.index];
    const dx = s[0] - car.x;
    const dy = s[1] - car.y;
    const d = Math.hypot(dx, dy) || 1;
    car.x = s[0] - (dx / d) * wallDist;
    car.y = s[1] - (dy / d) * wallDist;
    const dot = car.vx * (dx / d) + car.vy * (dy / d);
    if (dot < 0) {
      car.vx -= (1 + P.wallBounce) * dot * (dx / d);
      car.vy -= (1 + P.wallBounce) * dot * (dy / d);
    }
    car.speed *= 0.55;
    if (car.wallHit <= 0) car.wallHit = 0.5;
  }
  if (car.wallHit > 0) car.wallHit -= dt;
  if (car.boost > 0) car.boost -= dt;
  if (car.boostCooldown > 0) car.boostCooldown -= dt;

  // Boost pads: crossing a pad's progress window arms a boost.
  for (const pad of track.boostPads || []) {
    const d = Math.abs(((car.progress - pad.at + track.total / 2) % track.total) - track.total / 2);
    if (d < 26 && car.boostCooldown <= 0 && Math.abs(near.side * near.dist - pad.off) < 60) {
      car.boost = 1.1;
      car.boostCooldown = 2.5;
    }
  }

  // Wrong-way detection: velocity pointing away from the road ahead.
  const ahead = pointAt(track, car.progress + 300);
  const toAheadX = ahead.x - car.x;
  const toAheadY = ahead.y - car.y;
  const aheadDist = Math.hypot(toAheadX, toAheadY) || 1;
  const along = (car.vx * toAheadX + car.vy * toAheadY) / aheadDist;
  if (along < -40 && speedAbs > 60) car.wrongWay += dt;
  else car.wrongWay = Math.max(0, car.wrongWay - dt * 2);

  // Lap bookkeeping lives in game.js (unwrapped progress, so the start-line
  // wrap can never lose a lap); this file only moves the car.
  return car;
}

// Circle push-apart between two cars; returns true if they touched.
export function collideCars(a, b) {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const d = Math.hypot(dx, dy);
  const min = 34;
  if (d >= min || d === 0) return false;
  const push = (min - d) / 2;
  const nx = dx / d;
  const ny = dy / d;
  a.x -= nx * push;
  a.y -= ny * push;
  b.x += nx * push;
  b.y += ny * push;
  const rel = (b.vx - a.vx) * nx + (b.vy - a.vy) * ny;
  if (rel < 0) {
    const imp = -rel * 0.4;
    a.vx -= nx * imp;
    a.vy -= ny * imp;
    b.vx += nx * imp;
    b.vy += ny * imp;
  }
  return true;
}

export { angleDiff };
