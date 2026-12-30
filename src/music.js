// Original score: a sneaky, plucky night march in A minor, 116 bpm. 32 bars,
// about 66 s, before the form repeats.
export const STEP = 60 / 116 / 4 // one sixteenth note, seconds
const BAR = 16
const FORM = 32

const hz = (midi) => 440 * 2 ** ((midi - 69) / 12)

// one per bar: bass root, then chord notes (MIDI). C and D sections move elsewhere.
const Am = [33, 57, 60, 64]
const F = [29, 57, 60, 65]
const Dm = [26, 57, 62, 65]
const E = [28, 56, 59, 64]
const C = [36, 55, 60, 64]
const Bb = [34, 58, 62, 65]
const CHORDS = [
    [Am, Am, Dm, E, Am, F, Bb, E],
    [Am, Am, Dm, E, Am, F, Bb, E],
    [F, C, Dm, Am, F, C, Bb, E],
    [Dm, Am, Bb, E, Dm, F, E, E],
]

// tune as [step, chord note 0-2, octave]; it rests in section 1 and changes shape after
const TUNES = {
    1: [[[0, 0, 1], [3, 1, 1], [6, 2, 1], [10, 1, 1]], [[0, 2, 1], [6, 1, 1]], [[0, 0, 1], [3, 1, 1], [6, 2, 1], [8, 0, 2], [12, 2, 1]], [[4, 0, 1]]],
    2: [[[2, 2, 1], [4, 1, 1], [8, 0, 1]], [[2, 1, 1], [4, 2, 1], [8, 0, 2]], [[0, 0, 2], [6, 2, 1]], []],
    3: [[[0, 0, 2], [4, 2, 1], [8, 1, 1], [12, 0, 1]], [[0, 0, 1], [8, 2, 1]], [[0, 2, 1], [3, 1, 1], [6, 0, 1], [12, 1, 1]], [[0, 1, 1]]],
}

// mood: always-on atmosphere. beat: drums and bass, faded in during play.
export function scheduleStep(voice, { mood, beat }, step, t) {
    const pos = step % BAR
    const bar = Math.floor(step / BAR) % FORM
    const section = Math.floor(bar / 8)
    const [root, ...notes] = CHORDS[section][bar % 8]

    // soft organ-like bed and a breath of night wind
    if (pos === 0) {
        notes.forEach((note, i) => voice(mood, {
            t, dur: STEP * BAR * 1.7, gain: 0.055, attack: 0.4, slowFade: true, wave: 'triangle', f: hz(note),
            wobble: { rate: 5, depth: 1.5 }, pan: (i - 1) * 0.5, reverb: 0.4,
        }))
        voice(mood, {
            t, dur: STEP * BAR * 1.8, gain: 0.03, attack: STEP * 8, slowFade: true, pan: Math.random() - 0.5,
            filter: { type: 'bandpass', f: 350 + Math.random() * 300, fEnd: 300 + Math.random() * 400, q: 3 },
        })
    }
    // tiptoe plucks on the off-beats
    if (pos % 8 === 4 || (bar % 2 && pos === 14)) {
        notes.forEach((note, i) => voice(mood, {
            t: t + i * 0.012, dur: 0.16, gain: 0.05, wave: 'square', f: hz(note + 12),
            filter: { type: 'lowpass', f: 1500, fEnd: 400 }, pan: -0.25, reverb: 0.25,
        }))
    }
    TUNES[section]?.[bar % 4].forEach(([at, i, octave]) => at === pos && voice(mood, {
        t, dur: 0.55, gain: 0.085, wave: 'triangle', f: hz(notes[i] + octave * 12), pan: 0.2, reverb: 0.35,
    }))

    // walking bass: root, fifth, with a step up at the end of the bar
    const bass = { 0: 0, 4: 7, 8: 12, 11: 7, 14: bar % 2 ? 10 : 0 }[pos]
    if (bass !== undefined) {
        voice(beat, {
            t, dur: STEP * 2.6, gain: 0.24, wave: 'triangle', f: hz(root + 12 + bass),
            filter: { type: 'lowpass', f: 900, fEnd: 200 },
        })
    }
    if (pos === 0 || pos === 8 || (section > 1 && pos === 10)) {
        voice(beat, { t, dur: 0.18, gain: 0.32, wave: 'sine', f: 120, fEnd: 42 })
    }
    if (pos === 4 || pos === 12) {
        voice(beat, { t, dur: 0.11, gain: 0.12, filter: { type: 'bandpass', f: 2100, fEnd: 1100, q: 1 }, reverb: 0.2 })
    }
    if (section > 0 && pos % 2 === 0) {
        voice(beat, { t, dur: 0.03, gain: pos % 4 ? 0.05 : 0.025, filter: { type: 'highpass', f: 7500 }, pan: 0.3 })
    }
}
