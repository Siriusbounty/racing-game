[![make.fun](https://make.fun/badge/best-racing-game-20261202-2000.svg)](https://make.fun/bounty/best-racing-game-20261202-2000)
[![rank](https://make.fun/badge/best-racing-game-20261202-2000/Siriusbounty/racing-game/rank.svg)](https://make.fun/bounty/best-racing-game-20261202-2000)
[![reward](https://make.fun/badge/best-racing-game-20261202-2000/Siriusbounty/racing-game/reward.svg)](https://make.fun/bounty/best-racing-game-20261202-2000)

# Cinderline GP

A top-down circuit racer on the Cinder Coast Circuit: 3 laps, 6 cars, one
tight hairpin, S-curves and a long carousel sweeper. Brake early, drift the
hairpin, own the main straight. Entry for the
[best racing game bounty](https://make.fun/bounty/best-racing-game-20261202-2000)
on make.fun.

## Play

Open `game/index.html` in a desktop browser (or `node serve.ts` and visit
http://localhost:8080). No network, no build step.

- **Arrows / WASD** — drive
- **Space** — handbrake (drift)
- **Enter** — start, **P** — pause, **R** — restart, **M** — mute

The race is 3 laps against five AI rivals with their own pace and
rubber-banding, boost pads on the racing line, lap times and a best lap.
First across the line after lap 3 wins.

## Layout

- `main.ts` — entry program: copies `game/` + `screenshots/` to `/output` and
  writes `dossier.json` with the kit's vendored library.
- `game/index.html` + `game/src/` — the game: `config` (track, cars,
  physics), `track` (circuit geometry), `car` (physics + drift),
  `ai` (rival drivers), `render` (track, cars, HUD), `game` (race logic),
  `audio` (synthesised engine + skid), `input`, `shots` (screenshot staging).
- `screenshots/` — real renders of the game (title, mid-race, duel, finish).
