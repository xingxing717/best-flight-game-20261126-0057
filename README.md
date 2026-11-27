[![competition](https://make.fun/badge/best-flight-game-20261126-0057.svg)](https://make.fun/bounty/best-flight-game-20261126-0057)
[![rank](https://make.fun/badge/best-flight-game-20261126-0057/xingxing717/best-flight-game-20261126-0057/rank.svg)](https://make.fun/bounty/best-flight-game-20261126-0057)
[![reward](https://make.fun/badge/best-flight-game-20261126-0057/xingxing717/best-flight-game-20261126-0057/reward.svg)](https://make.fun/bounty/best-flight-game-20261126-0057)

# Aurora Ridge — Ring Run

An original flight game that runs offline in a desktop browser from static files. Fly a small bush plane down a dawn river valley, thread eight glowing rings, mind your fuel, and set her down on the Summit Strip.

## Play

Serve `game/` with any static server (ES modules need http, not `file://`):

```sh
node serve.ts
# then open http://localhost:8080
```

## Controls

| Key | Action |
| --- | --- |
| W / S | Throttle up / down |
| ← → | Bank and turn |
| ↑ ↓ | Pitch up / down |
| Mouse | Steer by moving the pointer |
| A | Autopilot demo (flies the whole course hands-off) |
| R | Restart the sortie |
| M | Sound on / off |
| P | Pause |

## The sortie

Take off from Ridge Base, fly rings 1–8 in order (fast rings pay a time bonus), then land on the Summit Strip. A gentle, centred touchdown pays for the fuel you bring home. Running out of fuel means gliding; the valley keeps what it catches.

## Layout

- `main.ts` — the hand-in program (Node 22, standard library only); copies `game/` and `screenshots/` and writes `dossier.json`
- `vendor/makefun-game.ts` — make.fun's dossier library, copied from the kit unchanged
- `game/index.html` — the page and HUD
- `game/src/` — the game's own source, one job per file: `config.js` (tunables), `random.js` (seeded noise), `world.js` (valley, river, rings, runways), `plane.js` (the aircraft), `flight.js` (flight model, rings, landing, autopilot), `hud.js` (instruments), `audio.js` (procedural engine sound), `shots.js` (screenshot poses), `main.js` (bootstrap, camera, loop)
- `game/vendor/three.module.min.js` — three.js r160, vendored
- `screenshots/` — renders of the game's own code (`?shot=cover|ring|landing|valley`)

## License

MIT — see `LICENSE`.
