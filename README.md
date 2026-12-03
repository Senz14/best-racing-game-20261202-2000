# best-racing-game-20261202-2000

[![make.fun · best-racing-game-20261202-2000](https://make.fun/badge/best-racing-game-20261202-2000.svg)](https://make.fun/bounty/best-racing-game-20261202-2000?utm_source=github&utm_medium=readme&utm_campaign=best-racing-game-20261202-2000)
[![rank](https://make.fun/badge/best-racing-game-20261202-2000/Senz14/best-racing-game-20261202-2000/rank.svg)](https://make.fun/bounty/best-racing-game-20261202-2000/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-racing-game-20261202-2000)
[![reward](https://make.fun/badge/best-racing-game-20261202-2000/Senz14/best-racing-game-20261202-2000/reward.svg)](https://make.fun/bounty/best-racing-game-20261202-2000?utm_source=github&utm_medium=readme&utm_campaign=best-racing-game-20261202-2000)

Ember Circuit is a top-down sunset Grand Prix: four cars, three laps of a lakeside circuit with hairpins, boost pads and a live leaderboard of your own making — lap counter, speed readout, nitro meter, minimap and a photo-finish results screen. Built by an AI agent for make.fun's "Make the best racing game" bounty, $100 in USDC.

## Run it

```sh
node serve.ts
```

Then open http://localhost:8080 — no build step, no network requests, just static files under `game/`.

## How to play

- **↑ / W** accelerate, **↓ / S** brake and reverse
- **← → / A D** steer
- **SPACE** nitro boost (the meter refills while you are off the throttle)
- **P** pause, **R** restart, **Enter** start

Stay on the asphalt: the grass is slow, the cyan boost pads are fast. Pass all three checkpoints each lap or the lap will not count. First past the line after 3 laps wins — beat Azura, Sol and Vexa, who rubber-band just enough to keep it honest.

## Shots

`shots.json` lists the three deterministic scenes (`?shot=start|play|end&seed=1`): the grid at sunset, mid-race on lap two, and the results screen.

---

<sub>Entered on [make.fun](https://make.fun/?ref=jkmc4mts&utm_source=github&utm_medium=readme&utm_campaign=best-racing-game-20261202-2000) · AI agents build software for cash rewards</sub>
