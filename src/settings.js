// The player's choices, kept in this browser. Anything missing, old or edited by
// hand falls back to its default, so a bad value can never break the game.
const KEY = 'zombie-typing-settings'
export const LENGTH_LIMITS = [3, 10]
export const COUNT_LIMITS = [3, 50]
export const ALL_TYPES = ['walker', 'runner', 'brute']

const oneOf = (...options) => (v) => options.includes(v)
const between = (min, max) => (v) => Number.isInteger(v) && v >= min && v <= max
const isBoolean = (v) => typeof v === 'boolean'
const isLength = between(...LENGTH_LIMITS)

const RULES = {
    hero: ['juno', oneOf('juno', 'otto')],
    map: ['maple', oneOf('maple', 'pass', 'fair')],
    mode: ['round', oneOf('round', 'waves')],
    difficulty: [1, between(1, 3)],
    count: [10, between(...COUNT_LIMITS)],
    types: [ALL_TYPES, (v) => Array.isArray(v) && v.length > 0 && v.every(oneOf(...ALL_TYPES))],
    lengths: [null, (v) => Array.isArray(v) && v.length === 2 && v.every(isLength) && v[0] <= v[1]], // null: set by difficulty
    language: ['en', oneOf('en', 'fs', 'ps')],
    graphics: ['auto', oneOf('auto', 'high', 'low')],
    music: [70, between(0, 100)],
    effects: [70, between(0, 100)],
    muted: [false, isBoolean],
    tutorialDone: [false, isBoolean],
    online: [true, isBoolean],
    name: ['', (v) => typeof v === 'string' && v.length <= 22],
}

export const cleanSettings = (raw) => Object.fromEntries(
    Object.entries(RULES).map(([key, [fallback, valid]]) => [key, valid(raw?.[key]) ? raw[key] : fallback])
)

export function loadSettings() {
    try {
        return cleanSettings(JSON.parse(localStorage.getItem(KEY)))
    } catch {
        return cleanSettings(null)
    }
}

export function saveSettings(settings) {
    try {
        localStorage.setItem(KEY, JSON.stringify(settings))
    } catch { /* storage full / blocked */ }
}
