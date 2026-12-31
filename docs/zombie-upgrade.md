# Upgrade checklist

2026-12-30, on top of `be33b62`. "Playtest" means `scripts/playtest.mjs`; all twelve tests pass on the final build. The typing-speed test failed once when run beside another (7 of 8 kills, no mistakes), then passed three times alone. The test bot stalls under load, and a separate check at 4x slowdown lost none of 38 keys.

| Skill | Problems found | Done | Files | Verified by | Still open |
| --- | --- | --- | --- | --- | --- |
| game-director | Menu still said "Zombie Typing"; three screens before playing | New title, start from the first screen, hints below the action | stage, Characters, text | First-launch playtest | Fun needs people |
| game-audit | Wave banner covered words; Hard unwinnable at 60 wpm; WPM inflated | All fixed | Play, horde, score | Screenshots, simulation, unit tests | |
| game-feel | A shared first letter could lock the wrong word; held Enter fired | Prefix switching, repeat ignored, muzzle flash, hit flash, turn on hit | horde, Play, stage | Burst, typo and held-key playtests | |
| art-director | Cheerful and flat, no story | Dusk palettes, van, letters, damage, baked light | maps, bake, sky, stage | Before and after images | |
| game-ui | Rounded teal cards; no quick restart; stray letters reached the name field | Stationery look, retry on Enter, next letter underlined, settings in pause | App.css, Play, Options | Defeat, pause and resize playtests | Only Chrome checked |
| animation-director | One walker, one walk, no attack | 3 walkers, 4 walks, barricade attack, 3 deaths, steps follow distance | rigs, stage | Screenshots | |
| vfx-artist | Hundreds of particles, constant shake | Budgets per preset, 24 on Low, no shake on Low | quality, particles, stage | Code limits, screenshots | Particle count not measured live |
| sound-designer | Mute only stopped music; no limit on sounds at once | Real mute, 6 to 14 voices, moan, danger, siren, bell, click | sfx, audio, synth | Levels and tails measured, mute survives reload | **Nobody has listened to the mix** |
| level-designer | Words could leave the screen | Kept inside, string to the zombie, urgent threats marked | horde, Play | 7 words at 1024x600 for 19 s, no overlap | |
| game-balance | Hard jumped from 0% to 100% between 60 and 80 wpm | Room grows with word length | horde | Simulation, see GAME_DESIGN | Old Hard scores were harder to earn |
| game-architect | Scoring clock ran on a timer | Time comes from key presses | useGameStats, score | 30 against 60 fps unit test | |
| game-performance | Heavy High preset, stalls on first kill | See PERFORMANCE | stage, bake, audio | Benchmarks | Both 4x-slowdown targets borderline; software rendering about 5 FPS |
| playtester | No browser tests | Twelve tests with real keys | scripts | All pass, one after a failed run | Speed test can fail on a busy machine |
| release-engineer | | Production build equals the tested one | dist | 25 unit tests, file comparison | 3 lint errors from before |

## Before and after

| Before | After |
| --- | --- |
| ![](images/before-low.webp) Low | ![](images/after-low.webp) Low |
| ![](images/before-high.webp) High, Maple Row | ![](images/after-high.webp) High, Night Fair |

More: [Pine Pass](images/after-pass.webp), [menu](images/after-home.webp), [defeat](images/after-defeat.webp), [crowd at 1024x600](images/after-1024x600.webp).

## Differences from the brief

- The game was already real 3D, not 2D or 2.5D. three.js stays: rewriting it as sprites would have thrown away working art, and with baked light it runs clearly faster than before (PERFORMANCE.md).
- Low is the default, so players who had "Auto" start on Low. Other saved settings and all scores are kept.

## Undo

`git revert` the version 1.0.0 commit, then `npm run deploy`.
