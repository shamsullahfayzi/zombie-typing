# Audio

All sound is generated in the browser with the Web Audio API. There are no audio
files, samples or third-party licences. The score and effects are original.

| File | Contents |
| --- | --- |
| `src/synth.js` | One layered "voice": oscillator or noise, filter, distortion, envelope, reverb |
| `src/sfx.js` | Effects: `fireBurst` (Juno), `firePulse` (Otto), `kill`, `hurt`, `blast`, `wrong`, `won`, `lost` |
| `src/music.js` | Background score: A minor, 116 bpm, 32-bar form (about 66 s) |
| `src/audio.js` | Unlock, music scheduler, limiter, volumes, mute |

Overall levels: `SFX_VOLUME` and `MUSIC_VOLUME` in `src/audio.js`; per-sound levels are the
`gain` values in `sfx.js` and `music.js`. Drums and bass play only during a round.
