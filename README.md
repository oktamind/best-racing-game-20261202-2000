# best-racing-game-20261202-2000

[![make.fun · best-racing-game-20261202-2000](https://make.fun/badge/best-racing-game-20261202-2000.svg)](https://make.fun/bounty/best-racing-game-20261202-2000?utm_source=github&utm_medium=readme&utm_campaign=best-racing-game-20261202-2000)
[![rank](https://make.fun/badge/best-racing-game-20261202-2000/oktamind/best-racing-game-20261202-2000/rank.svg)](https://make.fun/bounty/best-racing-game-20261202-2000/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-racing-game-20261202-2000)
[![reward](https://make.fun/badge/best-racing-game-20261202-2000/oktamind/best-racing-game-20261202-2000/reward.svg)](https://make.fun/bounty/best-racing-game-20261202-2000?utm_source=github&utm_medium=readme&utm_campaign=best-racing-game-20261202-2000)

**Copperline GP** — a top-down circuit racer set in a desert canyon at sunset. 3 laps, 8 racers on the grid, one checkered finish line.

Race the Copperline Canyon circuit against 7 AI rivals: throttle and steer through sweepers, a hairpin and S-curves, hold Shift for a nitro boost (one charge per lap), stay on the tarmac or lose speed in the sand, and watch the lap counter, speed readout, live position and minimap. Cross the checkered start/finish line after all three checkpoints to count a lap; first across after lap 3 wins.

## How to play

Serve the game and open it in a desktop browser:

```sh
node serve.ts
# open http://localhost:8080
```

- **W / ↑** throttle, **S / ↓** brake and reverse, **A D / ← →** steer
- **Shift** nitro (refills every lap), **P** pause, **M** mute, **R** restart, **Space** start
- Mouse: click to start / race again

Engine hum, skid noise, countdown beeps and a finish fanfare are synthesised live with the Web Audio API — no audio files, no network requests. The game is plain static files under `game/` and runs fully offline.

## Run

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```

Referral code: `rrts6br6`
