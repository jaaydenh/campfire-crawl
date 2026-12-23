# Campfire Crawl

A top-down, pixel-art dungeon crawler for 1-4 players who pass one keyboard and
mouse between turns, or play together in co-op, each on their own browser. See [GAME_DESIGN.md](GAME_DESIGN.md) for the full design.

Built with [Phaser 3](https://phaser.io/), [TypeScript](https://www.typescriptlang.org/) and [Vite](https://vitejs.dev/), with [PeerJS](https://peerjs.com/) for browser-to-browser co-op. The game generates its audio and most art in code. Whispering Woods and the Bandit Cave also use painted scenery.

Built so far: the hub, map 1 (Whispering Woods into the Bandit Cave), map 2 (the Drowned Mire into the
Sunken Temple), map 3 (Hollow Graves, a graveyard into the crypt under it), map 4 (Stormwatch Pass,
a mountain pass into the fortress that shuts it, with the first full boss) and map 5 (the Scoured Waste,
a desert of glass into the mausoleum of mirrors, where shots rebound and your reflection walks), each on three difficulty
tiers, and the first hidden place, the Sunken Bell (a drowned harbour town crossed by skiff). Clearing a map opens the next; pick the map on the camp's world map (drag to scroll, wheel to
zoom), then its tier. Places past the next map are hidden until the party gets there, and a few are
hidden until they are earned.

## Run it

Requires Node.js 20.19+ or 22.12+ (the minimum for Vite 8).

```bash
npm install
npm run dev
```

Then open http://localhost:5183.

For a temporary solo run in Whispering Woods, open [the stream crossing](http://localhost:5183/?woods&weather=breeze) on the dev server. Walk east under the broad oak, then south at the fork to cross the bridge. Use `?woods=1` through `?woods=5` to start at a later campfire, including [the bandit trail](http://localhost:5183/?woods=2&weather=breeze) and [the upper cave](http://localhost:5183/?woods=3). These shortcuts leave save slots alone and start with fresh equipment and unsolved puzzles. Refresh to start over.

Open [the merchant camp](http://localhost:5183/?woods=2&camp) to try shopping and trading with two temporary heroes. Rowan and River start with different gear and gold. Change the number to visit another campfire. The merchant visits fires 2 and 4.

Preview [a fallen hero](http://localhost:5183/?woods=death), [game over](http://localhost:5183/?woods=gameover), or [victory](http://localhost:5183/?woods=victory) with the same temporary party. After a fall, continue as River and head east from campfire 2 to rescue Rowan’s life.

On `localhost` the game starts with music and sound off on every load, so testing stays quiet.
To hear it, open http://localhost:5183/?sound, or press a music button in the game.

http://localhost:5183/music.html plays any place's music on its own, its old loop or its new version, in each of its
moods. The hub is always calm and the boss is always a fight, whichever mood is picked there. Adding `?oldmusic` to
the game's address plays the old loops in the game itself.

## Controls

| Input | Action |
|---|---|
| W A S D | Move |
| Mouse | Aim |
| Left click / Right click / Space | Use slots 1, 2, 3 |
| E | Interact |
| Tab or I | Pack |
| M | Map |
| Esc | Pause |

Each hero can switch to **facing aim** in their settings (at the camp, or from the
pause menu): abilities go the way the hero faces, with aim assist, and slots 1 and 2
move to J and K.

## Project layout

- `src/data/` - items, monsters, upgrades and maps. `map1.ts`, `map2.ts`, `map3.ts`, `map4.ts` and `map5.ts` are each a whole map, and `bell.ts` is the Sunken Bell. `chatter.ts` holds what monsters say to each other. `camp.ts` holds what the campfire remarks on and how near the cat comes.
- `src/world/mapdef.ts` - the map format and the builder maps are authored with.
- `src/game/` - the world scene, monster behaviour (`priest.ts` is map 2's boss, `sexton.ts` map 3's, `warden.ts` map 4's, `regent.ts` map 5's, `toll.ts` the Sunken Bell's, `glass.ts` map 5's rebounds, sunbeams and reflections, `glassfolk.ts` how map 5's monsters fight, `chatter.ts` monsters talking among themselves, `critters.ts` frogs, moths, the owl and drips) and puzzle state.
- `src/ui/` - menus and HUD (plain DOM over the canvas).
- `src/art/`, `src/audio/` - pixel art and sound. `src/art/woods/` holds the painted banks, forest and cave materials, sunlight and water. In `src/data/crossing.ts`, `TREES` places solid trunks in the opening and `VERGE_TREES` places crowns over existing forest edges. `src/audio/scape.ts` holds the music that is not a loop, and `voices.ts` the instruments it is played on. `src/art/mire.ts` holds map 2's art, `src/art/graves.ts` map 3's, `src/art/storm.ts` map 4's, `src/art/glass.ts` map 5's, `src/art/sea.ts` the Sunken Bell's.
- `src/run.ts`, `src/save.ts` - run rules and save files.

## Scripts

| Script | What it does |
|---|---|
| `npm run dev` | Start the Vite dev server on http://localhost:5183. |
| `npm run build` | Type-check then build the production bundle with Vite. |
| `npm run preview` | Preview the production build locally. |
| `npm run typecheck` | Run the TypeScript compiler with `--noEmit`. |
| `npm run validate` | Verify every map is completable (each gate gates, each secret needs its trick). |
| `npm run check` | Type-check, validate maps, and run the rule checks. Run this before opening a PR. |
