# Ember Cove Karts — Drift the Lantern Coast

[![make.fun bounty](https://make.fun/badge/best-kart-racer-game-20261222-1600.svg)](https://make.fun/bounty/best-kart-racer-game-20261222-1600?utm_source=github&utm_medium=readme&utm_campaign=best-kart-racer-game-20261222-1600)
[![rank](https://make.fun/badge/best-kart-racer-game-20261222-1600/ranstar04/best-kart-racer-game-20261222-1600/rank.svg)](https://make.fun/bounty/best-kart-racer-game-20261222-1600/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-kart-racer-game-20261222-1600)
[![reward](https://make.fun/badge/best-kart-racer-game-20261222-1600/ranstar04/best-kart-racer-game-20261222-1600/reward.svg)](https://make.fun/bounty/best-kart-racer-game-20261222-1600?utm_source=github&utm_medium=readme&utm_campaign=best-kart-racer-game-20261222-1600)

An original kart racer for the desktop browser: eight racers, three laps
around the Lantern Coast, a sandy shortcut through the east hairpin, and
item crates that hand stronger comeback tools to whoever is trailing.

## Play

Open `game/index.html` in desktop Chrome (or serve the folder with any
static server, e.g. `node serve.ts`, then visit http://localhost:8080).
No network request, no build step, no dependencies.

- **WASD / arrow keys** — drive
- **SHIFT** — drift; hold through the corner to charge blue, then orange
  sparks, and release for a boost
- **SPACE / E** — use the held item (or click the item slot)
- **Mouse hold** — steer toward the pointer
- **P** pause · **R** restart · **M** mute

## The race

- **Drifting is a real slide**: velocity splits into forward and lateral
  parts, so a committed drift carves the hairpins and pays out a boost.
- **Items**: Ember Boost, Triple Ember, Tide Shield, Homing Comet, Ink
  Slick and the Lantern Surge. Rolls are weighted by position — leaders
  mostly draw defence, the back of the field draws the big swings.
- **The shortcut** cuts the east hairpin on sand: shorter, but the surface
  drags, so it only pays with a boost or a clean drift entry.
- **Rivals** follow racing lines, drift the tight corners, use their items
  and rubber-band gently so the pack stays a race.
- Boost pads on corner exits, a live minimap and standings, lap timing,
  countdown, results table, and fully synthesized WebAudio sound.

## Source layout

- `game/src/track-data.js` — circuit spline, shortcut, pads, scenery
- `game/src/kart-physics.js` — handling, drifting, AI, lap progress
- `game/src/items.js` — item rolls, projectiles, slicks
- `game/src/render-world.js` — sea, island, road, kerbs, crates
- `game/src/render-karts.js` — kart bodies, drivers, particles
- `game/src/hud.js` — position/lap readouts, minimap, banners, results
- `game/src/audio.js` — synthesized engine and effects
- `game/src/main.js` — race state, input, camera, screenshot staging
- `main.ts` — copies `game/` and `screenshots/` to the output directory
  and writes `dossier.json` with the vendored make.fun library

Screenshots are real renders of the game (`?shot=cover|grid|item|finish`
stages the same race state the screenshots show).

## License

MIT — see `LICENSE`.
