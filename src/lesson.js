// What a round says about the player's typing.
// letters: { a: { hits, misses, time, timed } }, time in ms over `timed` measured presses.
export function lesson(letters, accuracy) {
    const all = Object.entries(letters)
    const missed = all.filter(([, l]) => l.misses > 0)
        .sort(([, a], [, b]) => b.misses - a.misses || a.hits - b.hits)
        .slice(0, 3).map(([letter, l]) => ({ letter, misses: l.misses }))

    const timed = all.reduce((n, [, l]) => n + l.timed, 0)
    const average = all.reduce((sum, [, l]) => sum + l.time, 0) / (timed || 1)
    // two samples at least, and clearly slower than the player's own pace
    const slow = all.filter(([, l]) => l.timed >= 2 && l.time / l.timed > average * 1.3)
        .sort(([, a], [, b]) => b.time / b.timed - a.time / a.timed)
        .slice(0, 3).map(([letter]) => letter)

    const tip = accuracy < 90 ? 'tipAccuracy' : missed.length ? 'tipMissed' : slow.length ? 'tipSlow' : 'tipFaster'
    return { missed, slow, tip }
}
