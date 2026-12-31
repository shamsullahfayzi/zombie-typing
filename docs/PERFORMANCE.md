# Performance

Measured 2026-12-30: Intel i7-1185G7, Iris Xe (integrated), 16 GB, Chrome, 1280x720, endless waves on Medium, a bot at 60 wpm, 7-8 s after a 3 s warm-up. Other programs were using 18-39% of the processor. **No old laptop was tested: throttling is a stand-in.**

| Case | | FPS | Frame p95 | Key to picture p95 | Main thread per frame |
| --- | --- | --- | --- | --- | --- |
| Low, processor slowed 4x, final build, 3 runs | after | 52-56 | 34.8, 34.8, 41.6 ms | 45, 50, 52 ms | 4.0-4.2 ms |
| Original, same hour, 4 runs | before | 39-43 | 48.6-55.6 ms | 79-89 ms | 5.5-5.7 ms |
| High | before | 92 | 16.4 ms | 28 ms | 5.4 ms |
| | after | 142 | 7.2 ms | 12 ms | 3.7 ms |
| Medium | after | 143 | 7.3 ms | 14 ms | 3.8 ms |
| No graphics card at all (software) | before | 4.8 | 292 ms | 275 ms | |
| | after | 5.5 | 549 ms | 733 ms | |

The High, Medium and software rows are from a build before the last three small changes (one shadow draw call, whole-pixel words, layout containment).

The laptop itself drifts. Earlier the same day an earlier build ran the 4x case at 62-64 FPS (frame p95 27.8 ms, key p95 45-48 ms) and the original at 41-57. Later that earlier build fell to 45-49 FPS (frame p95 34.8-41.7 ms, key p95 45-74 ms over thirteen runs), which is why the trims above were made. Only compare runs taken together. A run holds about 42 key presses, so its key p95 rests on the two or three slowest.

| Target | Result |
| --- | --- |
| Frame p95 below 40 ms on Low | **Borderline** at 4x slowdown: 34.8 ms in two runs, 41.6 ms in one. An earlier build missed it at 6x (83 ms); not repeated since |
| Key to picture p95 below 50 ms | **Borderline** at 4x slowdown: 45, 50 and 52 ms. Met without slowdown (12-14 ms) |
| Download below 10 MB | 0.25 MB compressed (before: 0.25 MB) |
| No memory growth | 6.9 to 7.6 MB over eleven rounds, level for the last three |
| No work in the background | Nothing is drawn while paused; hidden tabs stop |
| Playable without a graphics card | **Not met**, about 5 FPS |

Short runs on a busy machine: trust the comparison more than the absolute numbers.

## What made the difference

- Real-time shadows, light beams, HDR and motion blur are gone, replaced by light painted once per map.
- All effects are rendered at page load. Before, each shot built more than ten audio nodes.
- Every shader and model is drawn once, unseen, during loading, so the first kill no longer stalls.
- A letter re-renders one word, not all of them, and cannot make the browser lay out the rest of the screen.
- One draw call holds all the shadows under feet, and words move in whole pixels, so one that has not moved costs nothing.

## Presets

| | Low (default) | Medium | High |
| --- | --- | --- | --- |
| Most pixels drawn | 1280x720 | 1600x900 | 1920x1080 |
| Particles alive | 24 | 186 | 400 |
| Mist strips | 1, still | 3 | 4 |
| Camera shake | none | half | full |
| Surface grain | no | yes | yes |
| Sun rays | no | no | yes |

If frames stay over 28 ms for about two seconds the game steps down a preset, then lowers resolution to 60% at most. The saved choice is kept.

## Run it yourself

Needs Chrome and any installed Playwright. In PowerShell:

    npm run build
    npm run preview
    $env:PLAYWRIGHT = 'file:///C:/path/to/node_modules/playwright/index.mjs'
    node scripts/playtest.mjs http://localhost:4173
    node scripts/bench.mjs http://localhost:4173 '{"name":"low","cpu":4,"wpm":60,"settings":{"graphics":"low"}}'

`playtest.mjs` takes part of a test's name as a second argument. On a busy machine run tests one by one, and raise `LIMIT` (seconds, default 75).
