import { summarize } from './score'

// Scores on this device, best first, capped.
const KEY = 'zombie-typing-scores'
const MAX = 100

// scores saved before points existed: rebuild an estimate from what they kept
const upgrade = (s) => (s.score !== undefined ? s : {
    ...s, mode: 'round', wave: 1,
    score: Math.round((s.kills ?? 0) * 5 * (s.difficulty ?? 1) * ((s.accuracy ?? 0) / 100) * (1 + (s.wpm ?? 0) / 100)),
})

export function getScores() {
    try {
        const arr = JSON.parse(localStorage.getItem(KEY))
        return Array.isArray(arr) ? arr.map(upgrade).sort((a, b) => b.score - a.score) : []
    } catch {
        return []
    }
}

// record: { name, mode, result, difficulty, chars, mistakes, seconds, kills, wave }
export function saveScore(record) {
    const entry = {
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        date: new Date().toISOString(),
        ...record,
        ...summarize(record),
    }
    const scores = [...getScores(), entry].sort((a, b) => b.score - a.score).slice(0, MAX)
    try {
        localStorage.setItem(KEY, JSON.stringify(scores))
    } catch { /* storage full / blocked */ }
    return entry
}

export function clearScores() {
    try {
        localStorage.removeItem(KEY)
    } catch { /* ignore */ }
}

async function request(url, options) {
    const response = await fetch(url, { signal: AbortSignal.timeout(8000), ...options })
    if (!response.ok) throw new Error(`Leaderboard answered ${response.status}`)
    return response.json()
}

export const getOnlineScores = (mode) => request(`/api/scores?mode=${mode}`)

// resolves to the new row's id, rejects when offline or refused
export const postScore = async (record) => (await request('/api/scores', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(record),
})).id
