import { createSynth } from './synth'
import { SFX } from './sfx'
import { STEP, scheduleStep } from './music'

const SFX_VOLUME = 0.65
const MUSIC_VOLUME = 0.4 // keeps the score well under the gunshots
const AHEAD = 0.5 // seconds of music queued, so a slow frame cannot cause a gap

let engine = null // built on the first key or click: browsers block audio before that
let musicMuted = false
let volume = { music: 1, effects: 1 }
let inGame = false

export function createEngine(ctx) {
    const synth = createSynth(ctx)
    const limiter = ctx.createDynamicsCompressor()
    limiter.threshold.value = -8
    limiter.knee.value = 4
    limiter.ratio.value = 12
    limiter.attack.value = 0.002
    limiter.release.value = 0.12
    limiter.connect(ctx.destination)

    const music = ctx.createGain()
    music.connect(limiter)
    return {
        ctx,
        voice: synth.voice,
        music,
        sfx: synth.createBus(limiter, SFX_VOLUME),
        mood: synth.createBus(music),
        beat: synth.createBus(music, 0),
    }
}

const fade = (param, value) => param.setTargetAtTime(value, engine.ctx.currentTime, 0.3)

function applyMusicState() {
    if (!engine) return
    fade(engine.music.gain, musicMuted ? 0 : MUSIC_VOLUME * volume.music)
    fade(engine.sfx.input.gain, SFX_VOLUME * volume.effects)
    fade(engine.beat.input.gain, inGame ? 1 : 0)
}

function startMusic() {
    let step = 0
    let next = engine.ctx.currentTime + 0.1
    setInterval(() => {
        const { ctx, voice } = engine
        if (next < ctx.currentTime) next = ctx.currentTime + 0.05 // fell behind: skip, don't pile up
        while (next < ctx.currentTime + AHEAD) {
            if (!musicMuted) scheduleStep(voice, engine, step, next)
            step++
            next += STEP
        }
    }, 100)
}

export function play(name) {
    // A context still waking up holds its clock, so the very first shot plays late, not never.
    if (!engine || document.hidden) return
    SFX[name](options => engine.voice(engine.sfx, options), engine.ctx.currentTime)
}

export function setMusicMuted(muted) {
    musicMuted = muted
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
    window.addEventListener('keydown', unlock, true)
    window.addEventListener('pointerdown', unlock, true)
    document.addEventListener('visibilitychange', onVisibility)
    return () => {
        window.removeEventListener('keydown', unlock, true)
        window.removeEventListener('pointerdown', unlock, true)
        document.removeEventListener('visibilitychange', onVisibility)
    }
}
