// Every effect is layered and slightly re-pitched, so repeats never sound identical.
const jitter = (amount) => 1 + (Math.random() * 2 - 1) * amount
const pick = (list) => list[Math.floor(Math.random() * list.length)]

// Throat sound: one buzzing source heard through two vowel-shaped filters.
const groan = (play, { t, dur, gain, f, fEnd, vowel, rate = 24, reverb = 0.3 }) => {
    vowel.forEach((formant, i) => play({
        t, dur, attack: dur * 0.2, wave: 'sawtooth', f, fEnd, reverb,
        gain: gain * (i ? 0.6 : 1),
        filter: { type: 'bandpass', f: formant, fEnd: formant * 0.75, q: 4 },
        wobble: { rate: 6, depth: f * 0.05 },
        growl: { rate, depth: 0.4 },
    }))
}

export const SFX = {
    // stamp gun: crack, blast, chest thump, bolt clack
    fireBurst(play, t) {
        const k = jitter(0.07)
        play({ t, dur: 0.03, gain: 0.5, attack: 0.001, filter: { type: 'highpass', f: 2600 * k } })
        play({ t, dur: 0.13, gain: 0.55, attack: 0.001, drive: true, reverb: 0.25, filter: { type: 'lowpass', f: 3800 * k, fEnd: 350 } })
        play({ t, dur: 0.13, gain: 0.7, wave: 'sine', f: 170 * k, fEnd: 45 })
        play({ t: t + 0.055, dur: 0.03, gain: 0.22, filter: { type: 'bandpass', f: 3300 * k, q: 5 } })
    },
    // tube cannon: falling zap, electric fizz, thump
    firePulse(play, t) {
        const k = jitter(0.07)
        play({ t, dur: 0.16, gain: 0.3, wave: 'sawtooth', f: 1500 * k, fEnd: 140, drive: true, reverb: 0.3, filter: { type: 'lowpass', f: 5000, fEnd: 500, q: 3 } })
        play({ t, dur: 0.1, gain: 0.14, wave: 'square', f: 2300 * k, fEnd: 420, wobble: { rate: 90, depth: 300 } })
        play({ t, dur: 0.07, gain: 0.3, attack: 0.001, filter: { type: 'highpass', f: 4000 * k } })
        play({ t, dur: 0.14, gain: 0.6, wave: 'sine', f: 130 * k, fEnd: 42 })
    },
    // wet hit, dying groan, body landing as the fall animation ends
    kill(play, t) {
        const k = jitter(0.12)
        play({ t, dur: 0.18, gain: 0.8, attack: 0.001, filter: { type: 'lowpass', f: 1900 * k, fEnd: 160, q: 4 }, growl: { rate: 38, depth: 0.45 } })
        play({ t, dur: 0.16, gain: 0.6, wave: 'sine', f: 120 * k, fEnd: 38 })
        groan(play, { t: t + 0.04, dur: 0.55, gain: 1.1, f: 135 * k, fEnd: 58, vowel: pick([[620, 1050], [430, 850], [700, 1250]]) })
        play({ t: t + 0.48, dur: 0.2, gain: 0.5, wave: 'sine', f: 85 * k, fEnd: 34, reverb: 0.3 })
        play({ t: t + 0.48, dur: 0.1, gain: 0.3, filter: { type: 'lowpass', f: 700, fEnd: 150 } })
    },
    // a zombie reached the player: snarl, crunch, heavy blow
    hurt(play, t) {
        const k = jitter(0.08)
        groan(play, { t, dur: 0.7, gain: 0.64, f: 82 * k, fEnd: 120 * k, vowel: [520, 1400], rate: 31, reverb: 0.4 })
        play({ t: t + 0.05, dur: 0.12, gain: 0.28, drive: true, filter: { type: 'bandpass', f: 1500, fEnd: 500, q: 2 }, growl: { rate: 55, depth: 0.5 } })
        play({ t: t + 0.05, dur: 0.35, gain: 0.32, wave: 'sine', f: 95, fEnd: 30, reverb: 0.3 })
    },
    // shockwave: deep boom, rushing air, rising ring
    blast(play, t) {
        play({ t, dur: 0.9, gain: 0.8, wave: 'sine', f: 130, fEnd: 28, reverb: 0.5 })
        play({ t, dur: 0.7, gain: 0.5, attack: 0.01, filter: { type: 'lowpass', f: 3200, fEnd: 120 }, reverb: 0.4 })
        play({ t, dur: 0.6, gain: 0.14, attack: 0.02, wave: 'triangle', f: 330, fEnd: 990, reverb: 0.5 })
    },
    // wrong letter: dry-fire click, short on purpose
    wrong(play, t) {
        play({ t, dur: 0.02, gain: 1.25, attack: 0.001, filter: { type: 'bandpass', f: 2400, q: 4 } })
        play({ t: t + 0.045, dur: 0.03, gain: 1.12, attack: 0.001, filter: { type: 'bandpass', f: 1500, q: 4 } })
        play({ t, dur: 0.1, gain: 0.4, wave: 'square', f: 105, fEnd: 82, filter: { type: 'lowpass', f: 700 } })
    },
    // somewhere on the road: a low, lonely moan
    growl(play, t) {
        const k = jitter(0.2)
        groan(play, { t, dur: 1.1, gain: 0.3, f: 78 * k, fEnd: 62 * k, vowel: pick([[480, 900], [560, 1150]]), rate: 19, reverb: 0.6 })
    },
    // one is close: two dull heartbeats
    danger(play, t) {
        for (const [at, gain] of [[0, 0.5], [0.17, 0.36]]) play({ t: t + at, dur: 0.16, gain, wave: 'sine', f: 88, fEnd: 40 })
    },
    // next wave: a hand-cranked siren, far away
    wave(play, t) {
        play({ t, dur: 1.5, gain: 0.1, attack: 0.5, slowFade: true, wave: 'sawtooth', f: 210, fEnd: 392, filter: { type: 'lowpass', f: 900 }, reverb: 0.6 })
        play({ t, dur: 0.3, gain: 0.4, wave: 'sine', f: 96, fEnd: 40 })
    },
    // every 25 letters without a mistake: a counter bell
    combo(play, t) {
        ;[1, 2.76].forEach((partial, i) => play({ t, dur: 0.5 / (i + 1), gain: 0.16 / (i + 1), wave: 'sine', f: 1320 * partial, reverb: 0.2 }))
    },
    // menus: rubber stamp on paper
    click(play, t) {
        play({ t, dur: 0.05, gain: 0.35, attack: 0.001, filter: { type: 'lowpass', f: 1300, fEnd: 300 } })
        play({ t, dur: 0.06, gain: 0.25, wave: 'sine', f: 150, fEnd: 70 })
    },
    // funeral bell over a sinking drone
    lost(play, t) {
        ;[0, 0.95].forEach((at, n) => [1, 2.02, 2.76, 4.07].forEach((partial, i) => play({
            t: t + at, dur: 2.2 / (i + 1), gain: 0.15 / (i + 1), wave: 'sine', f: (n ? 138.6 : 146.8) * partial, reverb: 0.5,
        })))
        play({ t, dur: 2.8, gain: 0.15, attack: 0.05, wave: 'sawtooth', f: 73.4, fEnd: 36.7, filter: { type: 'lowpass', f: 600, fEnd: 90 }, reverb: 0.3 })
    },
    // minor climb that lands on a major chord
    won(play, t) {
        ;[293.7, 349.2, 440].forEach((f, i) => play({
            t: t + i * 0.13, dur: 0.35, gain: 0.1, wave: 'triangle', f, reverb: 0.4,
        }))
        ;[146.8, 293.7, 370, 440, 587.3].forEach((f, i) => play({
            t: t + 0.42, dur: 1.7, gain: 0.08, attack: 0.02, wave: i ? 'triangle' : 'sawtooth', f, reverb: 0.5,
            filter: { type: 'lowpass', f: 2600, fEnd: 500 },
        }))
    },
}

// [seconds including the echo, versions to prepare, rank]. When too many play at once
// the lowest rank gives way first.
export const SHEET = {
    fireBurst: [0.5, 4, 0], firePulse: [0.5, 4, 0], growl: [1.8, 2, 0], click: [0.15, 1, 0],
    combo: [0.8, 1, 1], wrong: [0.2, 1, 1], kill: [1, 3, 1], danger: [0.45, 1, 2],
    hurt: [1.2, 2, 2], blast: [1.6, 1, 2], wave: [2.2, 1, 2], lost: [4, 1, 3], won: [2.8, 1, 3],
}
