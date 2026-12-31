// Pure game rules: no React, no 3D. x is how far a zombie has walked, in % of the
// original screen width; it is on the road from 0 and at the barricade at REACH_X.
export const REACH_X = 80
export const CHARGE_FULL = 25 // correct letters needed for a shockwave
const BLAST_PUSH = 28
export const DANGER_X = 56 // from here on a zombie is shown as an urgent threat
const GAP = 12 // between neighbours, for a word of up to seven letters

export const TYPES = {
    walker: { speed: 1, damage: 1 },
    runner: { speed: 1.45, damage: 0.6 }, // short word, little time
    brute: { speed: 0.75, damage: 1.5 }, // long word, hits hard
}
const LANES = [-3.3, 1.7, -1.6, 3.4, 0]

const ALL = Object.keys(TYPES)
export function typeAt(i, types = ALL) {
    const type = i % 5 === 4 ? 'brute' : i % 4 === 2 ? 'runner' : 'walker'
    return types.includes(type) ? type : types[i % types.length]
}

// Endless mode: every wave is bigger and faster, up to a pace that stays typable.
export const waveRules = (wave) => ({ count: Math.min(3 + wave * 2, 24), speed: Math.min(1 + (wave - 1) * 0.07, 2.2) })

// [min, max] letters for a zombie's word. custom: the player's own range; runners take
// its short half and brutes its long half.
export function wordLengths(type, difficulty, custom) {
    if (custom) {
        const [min, max] = custom
        const middle = (min + max) / 2
        return { runner: [min, Math.floor(middle)], walker: [min, max], brute: [Math.ceil(middle), max] }[type]
    }
    return { runner: [3, 4], walker: [difficulty + 2, difficulty === 1 ? 5 : 6], brute: [7, 9] }[type]
}

// makeWord(type) returns a random word. Neighbours get different first letters
// when possible, so the letter you type picks the zombie you mean.
export function createHorde(count, difficulty, makeWord, { types, speed = 1, firstId = 1 } = {}) {
    const base = (4 + difficulty * 3) * (REACH_X / 100) * speed
    const horde = []
    let x = 0
    for (let i = 0; i < count; i++) {
        const type = typeAt(i, types)
        const taken = horde.slice(-6).map(z => z.text[0])
        let text = makeWord(type).toLowerCase()
        for (let tries = 0; tries < 12 && taken.includes(text[0]); tries++) text = makeWord(type).toLowerCase()
        // long words get room in front of them, or two-word hordes outrun everyone below 80 wpm
        x -= GAP * Math.max(1, text.length / 7)
        horde.push({
            id: firstId + i, type, text, progress: 0,
            x,
            lane: LANES[i % LANES.length],
            velocity: base * TYPES[type].speed,
        })
    }
    return horde
}

export const isVisible = (z) => z.x > 0

// Fast typists never face an empty road: while fewer than this many zombies are on
// it, everyone still in the fog moves up together, so their spacing stays the same.
const MIN_ON_ROAD = 2
function fillRoad(zombies) {
    const waiting = zombies.filter(z => !isVisible(z)).sort((a, b) => b.x - a.x)
    const missing = Math.min(MIN_ON_ROAD - (zombies.length - waiting.length), waiting.length)
    if (missing <= 0) return zombies
    const shift = 0.1 - waiting[missing - 1].x
    return zombies.map(z => (isVisible(z) ? z : { ...z, x: z.x + shift }))
}

export function advance(zombies, dt) {
    const moved = zombies.map(z => ({ ...z, x: z.x + z.velocity * dt }))
    return {
        alive: fillRoad(moved.filter(z => z.x < REACH_X)),
        escaped: moved.filter(z => z.x >= REACH_X),
    }
}

// Closest zombie on the road whose next letter is the one typed.
export function findTarget(zombies, letter) {
    return zombies
        .filter(z => isVisible(z) && z.text[z.progress] === letter)
        .sort((a, b) => b.x - a.x)[0]
}

// What a typed letter does, given the locked zombie. Returns { target, from }:
// target is null for a mistake; from is set when the letters typed so far turn out to
// spell another zombie's word (cat -> cow), so its progress moves over to that one.
export function resolveLetter(zombies, lockedId, letter) {
    const locked = zombies.find(z => z.id === lockedId)
    if (!locked) return { target: findTarget(zombies, letter) ?? null }
    if (locked.text[locked.progress] === letter) return { target: locked }
    const typed = locked.text.slice(0, locked.progress) + letter
    const other = zombies
        .filter(z => z !== locked && isVisible(z) && z.progress === 0 && z.text.startsWith(typed))
        .sort((a, b) => b.x - a.x)[0]
    return other ? { target: { ...other, progress: locked.progress }, from: locked } : { target: null }
}

// Shockwave: everything on the road is thrown back, never off it.
export const pushBack = (zombies) => zombies.map(z => (isVisible(z) ? { ...z, x: Math.max(1, z.x - BLAST_PUSH) } : z))

export function escapeDamage(count, difficulty, type) {
    return Math.floor((50 / count ** 0.6) * (0.75 + difficulty) * TYPES[type].damage)
}

// Labels sit in screen space, so far zombies bunch up. Nearest first, each label
// that would cover a closer one moves up above it. Input: { x, y, w } in px, y is the
// bottom edge. width: labels are kept inside this many px.
export function stackLabels(labels, height, width = Infinity) {
    const placed = []
    for (const label of labels) {
        const half = label.w / 2 + 6
        const spot = { ...label, x: Math.max(half, Math.min(width - half, label.x)) }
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
