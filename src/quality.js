// Graphics presets. Everything here is cosmetic: nothing in horde.js or score.js may
// read it, so speed, spawns and points are the same on every preset.
import { PRESETS } from './settings.js'

// pixels: most the scene is drawn at. bits, puffs, drift: live particles.
export const QUALITY = {
    low: { pixels: 1280 * 720, ratio: 1, bits: 14, puffs: 0, drift: 10, fog: 1, rays: false, grain: false, shake: 0, sway: false, voices: 6 },
    medium: { pixels: 1600 * 900, ratio: 1, bits: 56, puffs: 40, drift: 90, fog: 3, rays: false, grain: true, shake: 0.5, sway: true, voices: 9 },
    high: { pixels: 1920 * 1080, ratio: 1.5, bits: 120, puffs: 110, drift: 170, fog: 4, rays: true, grain: true, shake: 1, sway: true, voices: 14 },
}

const SLOW = 28 // ms
const HOPELESS = 400 // a hidden tab or a sleeping laptop, not a slow graphics card
export const MIN_SCALE = 0.6

// Feed it every frame's length. When about two seconds' worth of frames were slow it
// steps down: first the preset, then on low the resolution. It never steps back up
// by itself, so the picture cannot flicker between two looks.
export function createGovernor(preset, onChange) {
    let level = PRESETS.indexOf(preset)
    let scale = 1
    let debt = 0
    return {
        frame(ms) {
            if (ms > HOPELESS) return
            debt = ms > SLOW ? debt + ms : Math.max(0, debt - ms * 2)
            if (debt < 2000) return
            debt = 0
            if (level > 0) level--
            else if (scale > MIN_SCALE) scale = Math.max(MIN_SCALE, scale * 0.8)
            else return
            onChange(PRESETS[level], scale)
        },
    }
}
