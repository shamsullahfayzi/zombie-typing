// Scoring, shared by the game and the leaderboard server. The server gets only the
// raw counts and works out speed and points itself.
const MAX_WPM = 300

export function summarize({ chars, mistakes, seconds, difficulty }) {
    const wpm = seconds > 0 ? Math.round((chars / 5) / (seconds / 60)) : 0
    const strokes = chars + mistakes
    const accuracy = strokes > 0 ? Math.round((chars / strokes) * 100) : 100
    return { wpm, accuracy, score: Math.round(chars * difficulty * (accuracy / 100) * (1 + wpm / 100)) }
}

// Typing time between two key presses, in seconds. Looking for the next zombie counts,
// standing around does not, so a long gap is cut short.
const IDLE = 2.5
export const typingTime = (last, now) => (last === null ? 0 : Math.min(IDLE, Math.max(0, now - last) / 1000))

const whole = (v, min, max) => Number.isInteger(v) && v >= min && v <= max

// A clean leaderboard entry from an untrusted request, or null.
// shortcut: this rejects impossible numbers, not careful cheating; replaying the
// keystrokes on the server is the next step if fake scores show up.
export function checkEntry(raw) {
    if (!raw || typeof raw !== 'object' || typeof raw.name !== 'string') return null
    // \p{C}: control and invisible characters, which can hide or reorder text
    const name = [...raw.name.replace(/\p{C}/gu, '').replace(/\s+/g, ' ').trim()].slice(0, 22).join('')
    const { mode, result, difficulty, chars, mistakes, seconds, kills, wave } = raw
    if (!name || !['round', 'waves'].includes(mode) || !['won', 'lost'].includes(result)) return null
    if (!whole(difficulty, 1, 3) || !whole(chars, 1, 200000) || !whole(mistakes, 0, 200000)) return null
    if (!whole(kills, 0, Math.floor(chars / 2)) || !whole(wave, 1, 1000)) return null
    if (typeof seconds !== 'number' || !(seconds > 0 && seconds < 86400)) return null
    const summary = summarize({ chars, mistakes, seconds, difficulty })
    if (summary.wpm > MAX_WPM) return null
    return { name, mode, result, difficulty, kills, wave, ...summary }
}
