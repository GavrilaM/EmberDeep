# Emberdeep

[![Make Minecraft entry](https://make.fun/badge/make-minecraft-01.svg)](https://make.fun/c/make-minecraft-01)
[![Rank](https://make.fun/badge/make-minecraft-01/GavrilaM/EmberDeep/rank.svg)](https://make.fun/c/make-minecraft-01)
[![Reward](https://make.fun/badge/make-minecraft-01/GavrilaM/EmberDeep/reward.svg)](https://make.fun/c/make-minecraft-01)

A browser voxel survival diorama. You are the last keeper of a frozen valley, and you have three
nights of fire to survive.

**Warmth rises and leaks. Every hole you open to the outside is a hole in your house.**

## The twist

Heat is a spatial field, not a meter. It lives in the air of the valley, spreads cell to cell,
climbs because warm air is buoyant, and pours out wherever a cell stands beside open sky. A brazier
warms the rock around it; a sealed room holds that warmth; a roof vent turns the same brazier into a
chimney and the room goes cold while the fire is still burning. The player's warmth follows the field
under their feet, so the shelter you dig is the thing that keeps you alive.

Measured on the shipped rules (see `MEASUREMENTS.md`): a sealed room with one brazier recovers to
full warmth; the same room with two roof cells open drops a full warmth bar to nothing in about
19 seconds with the fire still lit; a sealed room whose fire dies gives about 23 seconds to relight.

## Play

```sh
node serve.ts          # serves game/ on http://localhost:8080
```

Open <http://localhost:8080> in a desktop browser. Everything is static: plain ES modules, a
vendored three.js, no build step and no network request at run time.

- `A` / `D` walk, `Space` jump
- left click mines, right click builds
- `1`–`6` pick timber, brick, stone, snow, wood, or a brazier (key 6)
- `F` feeds an ember to a brazier within reach
- `R` starts a fresh run

Mine ember ore out of the rock for fuel, chop dead trees for wood, light a brazier, seal the openings
you made, and last until the third dawn. The third night ends in a blizzard that tests the shelter you
actually built. Dead trees stand as frost-stripped snags across the valley — landmarks worth finding
and a reliable source of wood.

## How it is built

- `game/` — the game: `index.html`, `src/` ES modules, `vendor/three.min.js` (r187, MIT, see `vendor/LICENSE`)
- `game/src/heat.js` — the heat field: diffusion, buoyancy, sky leak and advection at openings
- `game/src/frost.js` — warmth, draft and the freeze rule
- `game/src/world.js` — the 96×48 valley, its cave, caves, ice, ember ore, dead trees and mops
- `game/src/player.js`, `camera.js`, `render_world.js`, `render_ui.js`, `audio.js`, `shots.js`
- `main.ts` — the hand-in: copies `game/` and `screenshots/` to `/output` and writes the dossier
- `serve.ts` — a static server for local play
- `vendor/makefun-game.ts` — make.fun's dossier library, unchanged

The simulation never imports three.js; rendering reads the world and never writes it. The heat field
runs at 8 Hz on a fixed step and costs about 0.14 ms a tick on a 96×48 grid. The renderer is the
vendored three.js r187 under `game/vendor/`, MIT-licensed, with its license file included beside
the library.

## Screenshots

`screenshots/` holds four renders of states reachable in ordinary play, staged by `?shot=` queries
listed in `shots.json`: the shelter holding warmth at night, the title valley, a roof vent bleeding
heat, and an authentic mining moment from a normal playthrough (the keeper left-clicking rock for
ember ore, with dead trees and mops visible in the valley).

## Licence

MIT. See `LICENSE`.
