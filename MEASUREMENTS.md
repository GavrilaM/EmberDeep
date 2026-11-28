# Measurements

These are runs of the shipped rules, not estimates. The scenario runs drive `game/src/world.js`,
`heat.js`, `player.js` and `frost.js` directly in Node 22.19 (no renderer) at a fixed 60 Hz with the
heat field stepped at 8 Hz. The cost rows were measured twice: once in Node and once inside Chrome
on the same laptop, with the game running.

## Heat rule results

The player starts at 100 warmth, stands on the floor of the cave the valley begins with, and does
not move. "Sealed" means the cave mouth is closed with timber. The shipped rules use
`emberSeconds = 48`, `start.embers = 10`, `drainDay = 0.3`, and a refuel that fills a brazier to a
full ember when it drops below 40% (a blind F press at the "fading" hint uses one ember and buys 48
s more).

| Scenario | What happened | Frozen |
| --- | --- | --- |
| Sealed room, brazier lit | warmth dipped to 47 while the rock warmed, then recovered to 100 by 40 s and stayed there; room heat settled around 0.43 at the player | never |
| Sealed room, brazier lit, then two roof cells opened above the player | warmth fell from 100 to 0 without a pause even though the fire kept burning; heat at the player never passed 0.14 | 19.3 s |
| Sealed room, four-block shaft dug down from the floor | indistinguishable from the sealed room (heat down the shaft mouth 0.15, room 0.45) | never |
| Natural cave, mouth left open, brazier lit | dipped to 41.5 and recovered; the mouth is four blocks from the fire, and the cold stays at that end | never |
| Sealed room, fire dies at 10 s | warmth held near 100 for a few seconds, then fell steadily | 32.8 s (≈23 s after the fire died) |
| No fire, standing on the open shelf at night | fell steadily from 100 | 19.3 s |
| Sealed room, one lit brazier, full three-night run (playtest, hint-followed F) | fire stayed lit the whole way; warmth stayed at 100 after the first recovery; the run reached the third dawn with 0 embers left | never |

What this means for the design, stated plainly:

- A hole **above** you is the lethal one, and it is lethal while the fire is still burning. That is
  the twist working: warmth climbs and leaves through the ceiling.
- A **blind** shaft downwards costs almost nothing. It is a cold pocket, not a chimney, and the
  measurement says so. The shelter rule is about openings to the outside, not about digging itself,
  which leaves digging for ember ore free of a heat penalty.
- An **open mouth** far from the fire is survivable; standing near it is not. Cold is spatial, and
  the room has a cold end and a warm end.
- With the shipped economy a sealed shelter and one lit brazier carry the keeper through all three
  nights, including the blizzard, on the starting embers alone; mining ember ore is the margin, not
  the requirement.

## Cost on this laptop

| Measurement | Node 22.19 | Chrome, same machine |
| --- | --- | --- |
| One heat tick on the 96×48 grid | 0.141 ms | 0.155 ms median, 0.23 ms p95, 0.24 ms max |
| Heat per second at 8 Hz | 1.13 ms | 1.24 ms |

The field is 4,608 cells and moves about 18,400 exchanges per tick. At 8 Hz that is a small
periodic cost, well inside a 16.7 ms frame.

## How to reproduce

```sh
node serve.ts                       # then open http://localhost:8080
```

The scenario harness lives outside the entry (`Emberdeep/.tmp/balance.mjs` during development) and is
not shipped; it imports the same modules the game runs.
