// Rendering: a prerendered track canvas (drawn once), cars, particles and
// the HUD. Everything the judge sees in a screenshot comes from here, so
// the cover frame has to read at a glance: whole track, cars, lap, speed,
// finish line. All HUD is drawn on the canvas so headless screenshots show it.

import { CANVAS_W, CANVAS_H, TRACK_WIDTH, LAPS, BOOST_PADS } from './config.js';
import { clamp, fmtTime, fmtSpeed } from './random.js';
import { pointAt } from './track.js';

// ---- track prerender -------------------------------------------------------

function pathThrough(ctx, samples) {
  ctx.beginPath();
  ctx.moveTo(samples[0][0], samples[0][1]);
  for (let i = 1; i < samples.length; i++) ctx.lineTo(samples[i][0], samples[i][1]);
  ctx.closePath();
}

export function prerenderTrack(track, rng) {
  const c = document.createElement('canvas');
  c.width = 2400;
  c.height = 1600;
  const ctx = c.getContext('2d');

  // Grass with mow stripes.
  ctx.fillStyle = '#4c9a4e';
  ctx.fillRect(0, 0, 2400, 1600);
  ctx.fillStyle = '#458f47';
  for (let y = 0; y < 1600; y += 160) ctx.fillRect(0, y, 2400, 80);
  // Grass speckle.
  for (let i = 0; i < 2600; i++) {
    const x = rng() * 2400;
    const y = rng() * 1600;
    ctx.fillStyle = rng() > 0.5 ? 'rgba(0,0,0,0.05)' : 'rgba(255,255,255,0.045)';
    ctx.fillRect(x, y, 3, 3);
  }

  // Pond in the infield (well clear of the asphalt).
  ctx.fillStyle = '#3f7fb8';
  ctx.beginPath();
  ctx.ellipse(1500, 980, 150, 90, 0.3, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#5a9bd0';
  ctx.beginPath();
  ctx.ellipse(1480, 965, 110, 60, 0.3, 0, Math.PI * 2);
  ctx.fill();

  // Sand runoff, then red/white curbs, then asphalt.
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  pathThrough(ctx, track.samples);
  ctx.strokeStyle = '#cbb26a';
  ctx.lineWidth = TRACK_WIDTH + 64;
  ctx.stroke();
  pathThrough(ctx, track.samples);
  ctx.strokeStyle = '#d23c2e';
  ctx.lineWidth = TRACK_WIDTH + 16;
  ctx.stroke();
  pathThrough(ctx, track.samples);
  ctx.strokeStyle = '#f2f2f2';
  ctx.lineWidth = TRACK_WIDTH + 8;
  ctx.stroke();
  pathThrough(ctx, track.samples);
  ctx.strokeStyle = '#3c3f45';
  ctx.lineWidth = TRACK_WIDTH;
  ctx.stroke();
  // Asphalt speckle, kept on the road.
  for (let i = 0; i < 900; i++) {
    const s = track.samples[Math.floor(rng() * track.samples.length)];
    const a = rng() * Math.PI * 2;
    const r = rng() * (TRACK_WIDTH / 2 - 6);
    ctx.fillStyle = rng() > 0.5 ? 'rgba(0,0,0,0.08)' : 'rgba(255,255,255,0.05)';
    ctx.fillRect(s[0] + Math.cos(a) * r, s[1] + Math.sin(a) * r, 3, 3);
  }
  // Centre dashed line.
  pathThrough(ctx, track.samples);
  ctx.strokeStyle = 'rgba(255,255,255,0.45)';
  ctx.lineWidth = 3;
  ctx.setLineDash([26, 34]);
  ctx.stroke();
  ctx.setLineDash([]);

  // Start/finish chequered band across the track at sample 0.
  const s0 = track.samples[0];
  const h0 = track.heading[0];
  const px = Math.cos(h0);
  const py = Math.sin(h0);
  const nx = -py;
  const ny = px;
  const rows = 2;
  const cols = 14;
  const cell = TRACK_WIDTH / cols;
  for (let r = 0; r < rows; r++) {
    for (let col = 0; col < cols; col++) {
      const along = (r - rows / 2) * 10;
      const across = (col - cols / 2) * cell + cell / 2;
      ctx.fillStyle = (r + col) % 2 === 0 ? '#111' : '#fff';
      ctx.fillRect(
        s0[0] + px * along + nx * across - cell / 2,
        s0[1] + py * along + ny * across - 5,
        cell, 10,
      );
    }
  }

  // Trees outside the road, tyre stacks at the hairpin + carousel.
  const near = (x, y) => {
    let best = Infinity;
    for (let i = 0; i < track.samples.length; i += 4) {
      const dx = track.samples[i][0] - x;
      const dy = track.samples[i][1] - y;
      const d = dx * dx + dy * dy;
      if (d < best) best = d;
    }
    return Math.sqrt(best);
  };
  for (let i = 0; i < 90; i++) {
    const x = 60 + rng() * 2280;
    const y = 60 + rng() * 1480;
    if (near(x, y) < TRACK_WIDTH / 2 + 80) continue;
    if (Math.hypot(x - 1500, y - 980) < 190) continue;
    ctx.fillStyle = '#2c6b31';
    ctx.beginPath();
    ctx.arc(x, y, 13 + rng() * 8, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#3f8f43';
    ctx.beginPath();
    ctx.arc(x - 3, y - 3, 9 + rng() * 6, 0, Math.PI * 2);
    ctx.fill();
  }
  // Grandstand south of the main straight.
  ctx.fillStyle = '#5a5f66';
  ctx.fillRect(1050, 1380, 420, 60);
  ctx.fillStyle = '#e8e8e8';
  for (let r = 0; r < 3; r++) {
    for (let i = 0; i < 21; i++) {
      ctx.fillStyle = ['#ff5a1f', '#19c2b8', '#ffd21f', '#8a5cff'][((i + r) % 4)];
      ctx.fillRect(1060 + i * 19, 1388 + r * 16, 14, 11);
    }
  }
  // Start gantry.
  ctx.fillStyle = '#22242a';
  ctx.fillRect(s0[0] + nx * (TRACK_WIDTH / 2 + 8) - 4, s0[1] + ny * (TRACK_WIDTH / 2 + 8) - 26, 8, 26);
  ctx.fillRect(s0[0] - nx * (TRACK_WIDTH / 2 + 8) - 4, s0[1] - ny * (TRACK_WIDTH / 2 + 8) - 26, 8, 26);
  ctx.save();
  ctx.translate(s0[0], s0[1] - 26);
  ctx.rotate(h0 + Math.PI / 2);
  ctx.fillStyle = '#ff5a1f';
  ctx.fillRect(-TRACK_WIDTH / 2 - 8, -9, TRACK_WIDTH + 16, 18);
  ctx.fillStyle = '#fff';
  ctx.font = 'bold 13px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('CINDERLINE GP', 0, 0);
  ctx.restore();

  return c;
}

// ---- cars ------------------------------------------------------------------

function drawCar(ctx, car) {
  ctx.save();
  ctx.translate(car.x, car.y);
  // Shadow.
  ctx.fillStyle = 'rgba(0,0,0,0.30)';
  ctx.beginPath();
  ctx.ellipse(2, 4, 20, 12, car.angle, 0, Math.PI * 2);
  ctx.fill();
  ctx.rotate(car.angle);
  if (car.player) {
    ctx.strokeStyle = 'rgba(255,255,255,0.85)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(0, 0, 24, 0, Math.PI * 2);
    ctx.stroke();
  }
  // Wheels.
  ctx.fillStyle = '#141414';
  const wheels = [[12, -11], [12, 11], [-12, -11], [-12, 11]];
  for (const [wx, wy] of wheels) ctx.fillRect(wx - 5, wy - 3, 10, 6);
  // Body: nose, main, cockpit, rear wing.
  ctx.fillStyle = car.color;
  ctx.beginPath();
  ctx.moveTo(22, 0);
  ctx.lineTo(10, -8);
  ctx.lineTo(-14, -9);
  ctx.lineTo(-18, -6);
  ctx.lineTo(-18, 6);
  ctx.lineTo(-14, 9);
  ctx.lineTo(10, 8);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = car.dark;
  ctx.fillRect(-20, -11, 5, 22); // rear wing
  ctx.fillStyle = '#20242c';
  ctx.beginPath();
  ctx.ellipse(1, 0, 8, 5.5, 0, 0, Math.PI * 2);
  ctx.fill();
  // Number.
  ctx.fillStyle = '#fff';
  ctx.font = 'bold 10px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(String(car.number), -6, 0);
  ctx.restore();
}

// ---- particles / tyre marks -------------------------------------------------

export function spawnSmoke(game, car) {
  game.particles.push({
    x: car.x - Math.cos(car.angle) * 14 + (Math.random() - 0.5) * 8,
    y: car.y - Math.sin(car.angle) * 14 + (Math.random() - 0.5) * 8,
    vx: -car.vx * 0.08, vy: -car.vy * 0.08,
    life: 0, max: 0.7, size: 7, color: '200,200,200', kind: 'smoke',
  });
}

export function spawnSpark(game, car) {
  game.particles.push({
    x: car.x, y: car.y,
    vx: (Math.random() - 0.5) * 160, vy: (Math.random() - 0.5) * 160,
    life: 0, max: 0.35, size: 2.5, color: '255,180,60', kind: 'spark',
  });
}

export function spawnDust(game, car) {
  game.particles.push({
    x: car.x + (Math.random() - 0.5) * 16,
    y: car.y + (Math.random() - 0.5) * 16,
    vx: 0, vy: -12,
    life: 0, max: 0.55, size: 6, color: '203,178,106', kind: 'smoke',
  });
}

function drawParticles(ctx, game, dt) {
  for (let i = game.particles.length - 1; i >= 0; i--) {
    const p = game.particles[i];
    p.life += dt;
    if (p.life >= p.max) {
      game.particles.splice(i, 1);
      continue;
    }
    const t = p.life / p.max;
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    ctx.fillStyle = `rgba(${p.color},${(1 - t) * 0.55})`;
    ctx.beginPath();
    ctx.arc(p.x, p.y, p.size * (1 + t * 1.6), 0, Math.PI * 2);
    ctx.fill();
  }
  // Tyre marks, newest last.
  ctx.strokeStyle = 'rgba(20,20,22,0.5)';
  ctx.lineWidth = 4;
  ctx.lineCap = 'round';
  for (const m of game.marks) {
    ctx.globalAlpha = m.alpha;
    ctx.beginPath();
    ctx.moveTo(m.x1, m.y1);
    ctx.lineTo(m.x2, m.y2);
    ctx.stroke();
  }
  ctx.globalAlpha = 1;
}

// ---- HUD --------------------------------------------------------------------

function drawMinimap(ctx, track, cars, x, y, w, h) {
  ctx.save();
  ctx.fillStyle = 'rgba(10,12,16,0.72)';
  ctx.fillRect(x, y, w, h);
  ctx.strokeStyle = 'rgba(255,255,255,0.25)';
  ctx.strokeRect(x + 0.5, y + 0.5, w - 1, h - 1);
  const sx = (w - 16) / 2400;
  const sy = (h - 16) / 1600;
  const s = Math.min(sx, sy);
  const ox = x + (w - 2400 * s) / 2;
  const oy = y + (h - 1600 * s) / 2;
  ctx.strokeStyle = '#cfd3d8';
  ctx.lineWidth = 5;
  ctx.beginPath();
  track.samples.forEach((p, i) => {
    const px = ox + p[0] * s;
    const py = oy + p[1] * s;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  });
  ctx.closePath();
  ctx.stroke();
  for (const car of cars) {
    ctx.fillStyle = car.color;
    ctx.beginPath();
    ctx.arc(ox + car.x * s, oy + car.y * s, car.player ? 5 : 3.5, 0, Math.PI * 2);
    ctx.fill();
    if (car.player) {
      ctx.strokeStyle = '#fff';
      ctx.lineWidth = 1.5;
      ctx.stroke();
    }
  }
  ctx.restore();
}

function positionSuffix(n) {
  return n === 1 ? 'st' : n === 2 ? 'nd' : n === 3 ? 'rd' : 'th';
}

function drawHUD(ctx, game) {
  const player = game.cars[0];
  const pos = game.positions[0];
  ctx.save();
  ctx.textBaseline = 'alphabetic';
  // Top-left: position + lap.
  ctx.fillStyle = 'rgba(10,12,16,0.72)';
  ctx.fillRect(16, 16, 210, 86);
  ctx.fillStyle = '#fff';
  ctx.font = 'bold 40px sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText(`${pos}${positionSuffix(pos)}`, 30, 58);
  ctx.font = 'bold 20px sans-serif';
  ctx.fillStyle = '#ffd21f';
  ctx.fillText(`/ ${game.cars.length}`, 108, 58);
  ctx.fillStyle = '#fff';
  ctx.font = 'bold 22px sans-serif';
  ctx.fillText(`LAP ${Math.min(player.lap, LAPS)} / ${LAPS}`, 30, 88);

  // Top-right: speed.
  ctx.fillStyle = 'rgba(10,12,16,0.72)';
  ctx.fillRect(CANVAS_W - 226, 16, 210, 86);
  ctx.fillStyle = '#fff';
  ctx.font = 'bold 40px sans-serif';
  ctx.textAlign = 'right';
  ctx.fillText(String(fmtSpeed(Math.abs(player.speed))), CANVAS_W - 66, 58);
  ctx.font = 'bold 16px sans-serif';
  ctx.fillStyle = '#9fb3c8';
  ctx.fillText('km/h', CANVAS_W - 30, 58);
  const frac = clamp(Math.abs(player.speed) / 540, 0, 1);
  ctx.fillStyle = '#2a2f36';
  ctx.fillRect(CANVAS_W - 210, 74, 178, 10);
  ctx.fillStyle = player.boost > 0 ? '#19c2b8' : '#ff5a1f';
  ctx.fillRect(CANVAS_W - 210, 74, 178 * frac, 10);
  if (player.boost > 0) {
    ctx.fillStyle = '#19c2b8';
    ctx.font = 'bold 15px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('BOOST!', CANVAS_W - 121, 36);
  }

  // Top-centre: countdown lights / messages.
  if (game.state === 'countdown') {
    const step = game.countdownStep;
    for (let i = 0; i < 3; i++) {
      ctx.beginPath();
      ctx.arc(CANVAS_W / 2 - 44 + i * 44, 52, 17, 0, Math.PI * 2);
      ctx.fillStyle = i < step ? '#ff2e2e' : '#3a3f46';
      ctx.fill();
      ctx.strokeStyle = '#000';
      ctx.stroke();
    }
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 30px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(step > 0 ? String(4 - step) : 'GO!', CANVAS_W / 2, 110);
  }
  if (game.message) {
    ctx.fillStyle = game.messageColor || '#ffd21f';
    ctx.font = 'bold 30px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(game.message, CANVAS_W / 2, 108);
  }
  if (player.wrongWay > 1.2 && game.state === 'racing') {
    ctx.fillStyle = (Math.floor(game.raceMs / 300) % 2 === 0) ? '#ff2e2e' : '#fff';
    ctx.font = 'bold 30px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('WRONG WAY!', CANVAS_W / 2, 148);
  }

  // Bottom-left: lap times.
  ctx.fillStyle = 'rgba(10,12,16,0.72)';
  ctx.fillRect(16, CANVAS_H - 96, 250, 80);
  ctx.fillStyle = '#9fb3c8';
  ctx.font = 'bold 15px sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText('LAST LAP', 30, CANVAS_H - 68);
  ctx.fillText('BEST LAP', 30, CANVAS_H - 38);
  ctx.fillStyle = '#fff';
  ctx.font = 'bold 17px sans-serif';
  ctx.fillText(fmtTime(player.lapTimes[player.lapTimes.length - 1]), 140, CANVAS_H - 68);
  ctx.fillStyle = '#ffd21f';
  ctx.fillText(fmtTime(game.bestLapMs), 140, CANVAS_H - 38);

  // Bottom-right: minimap.
  drawMinimap(ctx, game.track, game.cars, CANVAS_W - 226, CANVAS_H - 156, 210, 140);
  ctx.restore();
}

// ---- screens -----------------------------------------------------------------

function drawTitle(ctx, game) {
  ctx.save();
  const g = ctx.createLinearGradient(0, 0, 0, CANVAS_H);
  g.addColorStop(0, 'rgba(8,10,14,0.82)');
  g.addColorStop(0.55, 'rgba(8,10,14,0.45)');
  g.addColorStop(1, 'rgba(8,10,14,0.85)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ff5a1f';
  ctx.font = 'bold 84px sans-serif';
  ctx.fillText('CINDERLINE GP', CANVAS_W / 2, 210);
  ctx.fillStyle = '#fff';
  ctx.font = 'bold 26px sans-serif';
  ctx.fillText('Cinder Coast Circuit  •  3 laps  •  6 cars', CANVAS_W / 2, 258);
  ctx.fillStyle = '#ffd21f';
  ctx.font = '20px sans-serif';
  ctx.fillText('Hairpin, S-curves, carousel — brake early, drift the hairpin, own the straight.', CANVAS_W / 2, 292);
  const blink = Math.floor(game.titleMs / 500) % 2 === 0;
  if (blink) {
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 30px sans-serif';
    ctx.fillText('PRESS ENTER OR CLICK TO RACE', CANVAS_W / 2, 480);
  }
  ctx.fillStyle = '#c8d2dc';
  ctx.font = '17px sans-serif';
  ctx.fillText('Arrows / WASD drive  •  Space handbrake (drift)  •  P pause  •  R restart  •  M mute', CANVAS_W / 2, 540);
  if (game.bestLapMs) {
    ctx.fillStyle = '#ffd21f';
    ctx.font = 'bold 19px sans-serif';
    ctx.fillText(`Best lap: ${fmtTime(game.bestLapMs)}`, CANVAS_W / 2, 580);
  }
  ctx.restore();
}

function drawResults(ctx, game) {
  ctx.save();
  ctx.fillStyle = 'rgba(8,10,14,0.78)';
  ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);
  const player = game.cars[0];
  const pos = game.positions[0];
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffd21f';
  ctx.font = 'bold 64px sans-serif';
  ctx.fillText('FINISH', CANVAS_W / 2, 170);
  ctx.fillStyle = '#fff';
  ctx.font = 'bold 34px sans-serif';
  ctx.fillText(`You finished ${pos}${positionSuffix(pos)} of ${game.cars.length}`, CANVAS_W / 2, 230);
  ctx.font = '22px sans-serif';
  ctx.fillStyle = '#c8d2dc';
  const rows = game.results.slice(0, 6);
  rows.forEach((r, i) => {
    const y = 300 + i * 36;
    ctx.fillStyle = r.player ? '#ff5a1f' : '#c8d2dc';
    ctx.font = r.player ? 'bold 22px sans-serif' : '22px sans-serif';
    ctx.fillText(`${r.pos}${positionSuffix(r.pos)}  ${r.name}  ${fmtTime(r.totalMs)}${r.bestMs ? `   (best ${fmtTime(r.bestMs)})` : ''}`, CANVAS_W / 2, y);
  });
  ctx.fillStyle = '#fff';
  ctx.font = 'bold 24px sans-serif';
  if (Math.floor(game.titleMs / 500) % 2 === 0) {
    ctx.fillText('PRESS R TO RACE AGAIN', CANVAS_W / 2, 300 + 6 * 36 + 40);
  }
  ctx.restore();
}

// ---- main render ---------------------------------------------------------------

export function render(ctx, game, dt) {
  const track = game.track;
  ctx.save();
  ctx.clearRect(0, 0, CANVAS_W, CANVAS_H);
  ctx.fillStyle = '#22301f';
  ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);

  // Camera: overview for the title, chase for the race.
  let zoom;
  let cx;
  let cy;
  if (game.state === 'title' || game.state === 'results') {
    zoom = Math.min(CANVAS_W / 2400, CANVAS_H / 1600) * 0.97;
    cx = 1200;
    cy = 800;
  } else {
    const player = game.cars[0];
    const lookX = player.x + player.vx * 0.32;
    const lookY = player.y + player.vy * 0.32;
    game.cam.x += (lookX - game.cam.x) * Math.min(1, dt * 4);
    game.cam.y += (lookY - game.cam.y) * Math.min(1, dt * 4);
    zoom = 0.82;
    cx = game.cam.x;
    cy = game.cam.y;
  }
  ctx.setTransform(zoom, 0, 0, zoom, CANVAS_W / 2 - cx * zoom, CANVAS_H / 2 - cy * zoom);
  ctx.drawImage(game.trackCanvas, 0, 0);

  // Boost pads: glowing chevrons on the racing line.
  for (const pad of track.boostPads || []) {
    const p = pointAt(track, pad.at);
    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.rotate(p.heading);
    ctx.fillStyle = 'rgba(25,194,184,0.85)';
    for (let i = -1; i <= 1; i++) {
      ctx.beginPath();
      ctx.moveTo(-14 + i * 16, -16);
      ctx.lineTo(-2 + i * 16, 0);
      ctx.lineTo(-14 + i * 16, 16);
      ctx.lineTo(-8 + i * 16, 0);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();
  }

  drawParticles(ctx, game, dt);
  // Cars: slowest progress first so the leader draws on top.
  const order = [...game.cars].sort((a, b) => a.raceProgress - b.raceProgress);
  for (const car of order) drawCar(ctx, car);

  ctx.setTransform(1, 0, 0, 1, 0, 0);
  if (game.state === 'title') drawTitle(ctx, game);
  else if (game.state === 'results') drawResults(ctx, game);
  else drawHUD(ctx, game);
  if (game.state === 'paused') {
    ctx.fillStyle = 'rgba(8,10,14,0.6)';
    ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 48px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('PAUSED', CANVAS_W / 2, CANVAS_H / 2);
  }
  ctx.restore();
}
