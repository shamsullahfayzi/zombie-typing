import { createSynth } from './synth'
import { SFX, SHEET } from './sfx'
import { STEP, scheduleStep } from './music'

const SFX_VOLUME = 0.65
const MUSIC_VOLUME = 0.4 // keeps the score well under the gunshots
const AHEAD = 0.5 // seconds of music queued, so a slow frame cannot cause a gap

let engine = null // built on the first key or click: browsers block audio before that
let muted = false
let volume = { music: 1, effects: 1 }
let inGame = false
let sheet = null // every effect, rendered once: { buffer, slots: name -> [offset, ...] }
let rendering = null
let playing = [] // { source, end, rank }
let maxVoices = 6
const SHEET_RATE = 32000

export function createEngine(ctx) {
    const synth = createSynth(ctx)
    const limiter = ctx.createDynamicsCompressor()
    limiter.threshold.value = -8
    limiter.knee.value = 4
    limiter.ratio.value = 12
    limiter.attack.value = 0.002
    limiter.release.value = 0.12
    limiter.connect(ctx.destination)

    const gain = (destination, value) => {
        const node = ctx.createGain()
        node.gain.value = value
        node.connect(destination)
        return node
    }
    const music = gain(limiter, 1)
    const send = synth.createReverb(music) // shared by the whole score
    return {
        ctx,
        voice: synth.voice,
        music,
        sfx: gain(limiter, SFX_VOLUME),
        mood: { input: music, send },
        beat: { input: gain(music, 0), send },
    }
}

const fade = (param, value) => param.setTargetAtTime(value, engine.ctx.currentTime, 0.3)

function applyMusicState() {
    if (!engine) return
    fade(engine.music.gain, muted ? 0 : MUSIC_VOLUME * volume.music)
    fade(engine.sfx.gain, muted ? 0 : SFX_VOLUME * volume.effects)
    fade(engine.beat.input.gain, inGame ? 1 : 0)
}

function startMusic() {
    let step = 0
    let next = engine.ctx.currentTime + 0.1
    setInterval(() => {
        const { ctx, voice } = engine
        if (next < ctx.currentTime) next = ctx.currentTime + 0.05 // fell behind: skip, don't pile up
        while (next < ctx.currentTime + AHEAD) {
            if (!muted && volume.music > 0) scheduleStep(voice, engine, step, next)
            step++
            next += STEP
        }
    }, 100)
}

// A shot is four synth voices with filters and an echo. Building that for every letter
// is a lot for an old laptop, so all effects are rendered once, one after another,
// into a single buffer. This needs no key press, so it happens while the menu is up.
async function renderSheet() {
    const slots = {}
    let length = 0
    for (const [name, [seconds, versions]] of Object.entries(SHEET)) {
        slots[name] = Array.from({ length: versions }, () => { const at = length; length += seconds + 0.02; return at })
    }
    const ctx = new OfflineAudioContext(1, Math.ceil(length * SHEET_RATE), SHEET_RATE)
    const synth = createSynth(ctx)
    const bus = { input: ctx.destination, send: synth.createReverb(ctx.destination) }
    for (const [name, offsets] of Object.entries(slots)) {
        offsets.forEach(at => SFX[name](options => synth.voice(bus, options), at))
        await new Promise(resolve => setTimeout(resolve)) // let frames and keys through
    }
    sheet = { buffer: await ctx.startRendering(), slots }
}

// pan: -1 left to 1 right, where on the road it happens
export function play(name, pan = 0) {
    // A context still waking up holds its clock, so the very first shot plays late, not never.
    if (!engine || !sheet || document.hidden || muted || volume.effects === 0) return
    const { ctx, sfx } = engine

    const [seconds, , rank] = SHEET[name]
    playing = playing.filter(p => p.end > ctx.currentTime)
    if (playing.length >= maxVoices) {
        const weakest = playing.reduce((a, b) => (b.rank < a.rank ? b : a)) // the oldest of the lowest rank
        if (weakest.rank > rank) return
        weakest.source.stop()
        playing = playing.filter(p => p !== weakest)
    }
    const offsets = sheet.slots[name]
    const source = ctx.createBufferSource()
    source.buffer = sheet.buffer
    source.playbackRate.value = 0.96 + Math.random() * 0.08
    const panner = ctx.createStereoPanner()
    panner.pan.value = pan
    source.connect(panner).connect(sfx)
    source.start(0, offsets[Math.floor(Math.random() * offsets.length)], seconds)
    playing.push({ source, end: ctx.currentTime + seconds, rank })
}

export const setMaxVoices = (count) => { maxVoices = count }

export function setMuted(value) {
    muted = value
    applyMusicState()
}

// 0-100, where 70 is the normal mix
export function setVolume(music, effects) {
    volume = { music: music / 70, effects: effects / 70 }
    applyMusicState()
}

// Drums and bass join only while the horde is walking.
export function setInGame(value) {
    inGame = value
    applyMusicState()
}

export function installUnlockHandlers() {
    rendering ??= renderSheet().catch(console.error) // without it the game is silent but playable
    // capture: runs before the game's own key handler, so the first shot is heard.
    // Kept for every press because phones suspend audio again after a call.
    const unlock = () => {
        if (!engine) {
            engine = createEngine(new AudioContext())
            engine.music.gain.value = 0
            applyMusicState()
            startMusic()
        }
        if (engine.ctx.state !== 'running') engine.ctx.resume().catch(() => {})
    }
    const onVisibility = () => {
        if (!engine) return
        if (document.hidden) engine.ctx.suspend()
        else engine.ctx.resume().catch(() => {})
    }
    const onClick = (e) => { if (e.target.closest?.('button, input[type=radio], input[type=checkbox]')) play('click') }
    document.addEventListener('click', onClick)
    window.addEventListener('keydown', unlock, true)
    window.addEventListener('pointerdown', unlock, true)
    document.addEventListener('visibilitychange', onVisibility)
    return () => {
        document.removeEventListener('click', onClick)
        window.removeEventListener('keydown', unlock, true)
        window.removeEventListener('pointerdown', unlock, true)
        document.removeEventListener('visibilitychange', onVisibility)
    }
}
