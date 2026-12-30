// Pure game rules: no React, no 3D. x is how far a zombie has walked, in % of the
// original screen width; it is on the road from 0 and at the barricade at REACH_X.
export const REACH_X = 80
export const CHARGE_FULL = 25 // correct letters needed for a shockwave
const BLAST_PUSH = 28

export const TYPES = {
    walker: { speed: 1, damage: 1 },
    runner: { speed: 1.45, damage: 0.6 }, // short word, little time
    brute: { speed: 0.75, damage: 1.5 }, // long word, hits hard
}
const LANES = [-3.3, 1.7, -1.6, 3.4, 0]

export const typeAt = (i) => (i % 5 === 4 ? 'brute' : i % 4 === 2 ? 'runner' : 'walker')

// makeWord(type) returns a random word. Neighbours get different first letters
// when possible, so the letter you type picks the zombie you mean.
export function createHorde(count, difficulty, makeWord) {
    const base = (4 + difficulty * 3) * (REACH_X / 100)
    const horde = []
    for (let i = 0; i < count; i++) {
        const type = typeAt(i)
        const taken = horde.slice(-6).map(z => z.text[0])
        let text = makeWord(type).toLowerCase()
        for (let tries = 0; tries < 12 && taken.includes(text[0]); tries++) text = makeWord(type).toLowerCase()
        horde.push({
            id: i + 1, type, text, progress: 0,
            x: -(i + 1) * 12,
            lane: LANES[i % LANES.length],
            velocity: base * TYPES[type].speed,
        })
    }
    return horde
}

export function advance(zombies, dt) {
    const moved = zombies.map(z => ({ ...z, x: z.x + z.velocity * dt }))
    return {
        alive: moved.filter(z => z.x < REACH_X),
        escaped: moved.filter(z => z.x >= REACH_X),
    }
}

export const isVisible = (z) => z.x > 0

// Closest zombie on the road whose next letter is the one typed.
export function findTarget(zombies, letter) {
    return zombies
        .filter(z => isVisible(z) && z.text[z.progress] === letter)
        .sort((a, b) => b.x - a.x)[0]
}

// Shockwave: everything on the road is thrown back, never off it.
export const pushBack = (zombies) => zombies.map(z => (isVisible(z) ? { ...z, x: Math.max(1, z.x - BLAST_PUSH) } : z))

export function escapeDamage(count, difficulty, type) {
    return Math.floor((50 / count ** 0.6) * (0.75 + difficulty) * TYPES[type].damage)
}

// Labels sit in screen space, so far zombies bunch up. Nearest first, each label
// that would cover a closer one moves up above it. Input: { x, y, w } in px.
export function stackLabels(labels, height) {
    const placed = []
    for (const label of labels) {
        const spot = { ...label }
        for (let i = 0; i < placed.length; i++) {
            const hit = placed.find(p => Math.abs(p.x - spot.x) < (p.w + spot.w) / 2 + 4 && Math.abs(p.y - spot.y) < height)
            if (!hit) break
            spot.y = hit.y - height
        }
        placed.push(spot)
    }
    return placed
}

// Letter for a keydown, or null if it is not a typing key. Words are English, so
// on a Persian/Pashto keyboard layout fall back to the physical key.
export function letterFromKey(e) {
    if (e.ctrlKey || e.metaKey || e.altKey || e.repeat || e.key.length !== 1) return null
    if (e.key.charCodeAt(0) > 127 && /^Key[A-Z]$/.test(e.code)) return e.code[3].toLowerCase()
    return e.key.toLowerCase()
}
