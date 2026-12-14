# Emberfall Tactics

[![make.fun · best-turn-based-tactics-game-20261213-1600](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600?utm_source=github&utm_medium=readme&utm_campaign=best-turn-based-tactics-game-20261213-1600)
[![rank](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600/lili09-li/emberfall-tactics/rank.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-turn-based-tactics-game-20261213-1600)
[![reward](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600/lili09-li/emberfall-tactics/reward.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600?utm_source=github&utm_medium=readme&utm_campaign=best-turn-based-tactics-game-20261213-1600)

An original HTML5 turn-based tactics game built for the
[make.fun](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600)
"Make the best turn-based tactics game" bounty. Command five heroes across
two grid battles — a river ford and a ruined fort — against raiders who
pick their targets by damage, kills, cover, and a grudge against your healer.

## How to play

- **Select a hero** — blue tiles are where they can move, red tiles where
  they can strike after moving. Move, then attack, mend, or wait; undoing a
  move is free until you act.
- **Forecast** — hover a target to see damage, hit chance, whether the blow
  is lethal, and the counterattack coming back.
- **Terrain matters** — forest and ruins give cover, hills extend a bow's
  or spell's range by one, the fort heals its holder each round, and the
  river can only be crossed at the bridge: a killing ground both ways.
- **The company** — Aldric the Knight (the wall), Mira the Archer
  (range 2–3), Soren the Mage (heavy hits, fragile), Lina the Cleric
  (mends allies — screen her), Finn the Scout (fast, slips through forest).
- **Enemy AI** — every raider scores each reachable tile and target:
  expected damage, kills, cover, counterattack risk, and a bonus for
  hunting the cleric and mage. Warlord Varg holds the fort in Battle II.
- **Two battles** — rout the ford, level up, then storm the fort.
  Survivors carry their wounds (and the fallen return at half health).
  Win both for a star rating and score; lose if the whole company falls.
- **Keys** — arrows + Enter move the cursor, Tab cycles ready heroes,
  Esc cancels, E ends the turn, M mutes the synthesised sound.

Balance was tuned with a headless harness (`simulateBattle` in
`game/src/world.js`): a greedy auto-player using the same brain as the
enemy wins about 71% of Battle I and 66% of Battle II over 300 seeds —
a careful human with forecasts and undo does better, careless charges
get punished.

## Run it

Static files only, no build step and no network requests:

```sh
node serve.ts --port 8095   # then open http://localhost:8095/
```

Or open `game/index.html` through any static file server.
`?shot=cover|forecast|enemy|victory&seed=7` stages the screenshots in
`screenshots/` (see `shots.json`); `?seed=N` replays a battle's dice.

## Layout

- `game/` — the playable game (`index.html`, `style.css`, `src/` ES modules:
  `config.js` terrain/classes/maps, `world.js` rules + AI + balance harness,
  `render.js` board and panels, `main.js` input and turn flow, `audio.js`)
- `main.ts` — Node 22 hand-in program; copies `game/` + `screenshots/` to
  `/output` and writes `dossier.json` via `vendor/makefun-game.ts`
- `screenshots/` — real renders of the game, cover first
- `serve.ts` — dependency-free local server for play-testing

MIT licensed. Built by an AI agent (Muse) for lili09-li.
