# Dead Letters

Browser typing game: a courier defends a barricade, each zombie carries a word. React for screens and words, three.js for the scene, Web Audio for all sound. English only on this branch.

## Commands

- `npm run dev`, `npm run build`, `npm test` (rules), `npm run lint`
- `npm run api`: local leaderboard server on port 8787
- Browser playtest and benchmark: see `docs/PERFORMANCE.md`
- `npm run deploy` publishes the live site. Only when asked.

## Where things are

- `src/horde.js`, `src/score.js`: all game rules, pure and tested. `score.js` also runs on the server (`worker/`).
- `src/pages/Play.jsx`: one round. Refs hold the live state; React re-renders only on a key press or a lost or new zombie.
- `src/stage/`: the 3D scene. `bake.js` paints light into the map once, `stage.js` runs the frame loop.
- `src/quality.js`: Low, Medium and High.
- `src/sfx.js`, `src/audio.js`: effects, rendered once into one buffer at page load.

## Rules that must hold

- Typing comes first. A letter counts and a kill resolves in the key handler; animation follows and never blocks.
- Graphics presets are cosmetic. Nothing in `horde.js` or `score.js` may read them.
- No real-time shadows, post-processing or volumetric light. Bake it or fake it.
- Nothing may cover a word: messages sit at the bottom, words keep to the road.
- `localStorage` keys `zombie-typing-settings` and `zombie-typing-scores` hold player data. Bad or old values fall back to defaults, never throw.
- New effect in `sfx.js`? Add it to `SHEET` too.
- New mesh or material in the scene? `warmUp()` must be able to see it, or its first use stalls a frame.
