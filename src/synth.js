// Smallest building block for every sound: one oscillator or noise burst through
// an optional filter and distortion, with a volume envelope and reverb send.
// Works on a live AudioContext and on an OfflineAudioContext.
const SILENT = 0.0001

export function createSynth(ctx) {
    const noise = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate)
    const samples = noise.getChannelData(0)
    for (let i = 0; i < samples.length; i++) samples[i] = Math.random() * 2 - 1

    // dark 1.6 s room, made from decaying low-passed noise
    const room = ctx.createBuffer(2, Math.floor(ctx.sampleRate * 1.6), ctx.sampleRate)
    for (let ch = 0; ch < 2; ch++) {
        const data = room.getChannelData(ch)
        let smooth = 0
        for (let i = 0; i < data.length; i++) {
            smooth += 0.25 * (Math.random() * 2 - 1 - smooth)
            data[i] = smooth * (1 - i / data.length) ** 3
        }
    }

    const curve = Float32Array.from({ length: 257 }, (_, i) => Math.tanh(((i - 128) / 128) * 4))

    // A reverb per output, so muting music also mutes its echo.
    const createBus = (destination, volume = 1) => {
        const input = ctx.createGain()
        input.gain.value = volume
        input.connect(destination)
        const send = ctx.createConvolver()
        send.buffer = room
        send.connect(input)
        return { input, send }
    }

    // wave: oscillator type, or omit for noise. f -> fEnd: pitch slide in Hz.
    // slowFade: long even fade for pads, instead of a percussive drop.
// filter: { type, f, fEnd, q }. wobble: pitch vibrato. growl: volume flutter.
    const voice = (bus, {
        t, dur, gain, attack = 0.002, wave, f = 440, fEnd = f,
        filter, drive, reverb = 0, pan = 0, slowFade = false, wobble, growl,
    }) => {
        const end = t + dur
        let source
        if (wave) {
            source = ctx.createOscillator()
            source.type = wave
            source.frequency.setValueAtTime(f, t)
            source.frequency.exponentialRampToValueAtTime(fEnd, end)
        } else {
            source = ctx.createBufferSource()
            source.buffer = noise
            source.loop = true
        }

        const lfo = (rate, depth, param) => {
            const osc = ctx.createOscillator()
            const amount = ctx.createGain()
            osc.frequency.value = rate
            amount.gain.value = depth
            osc.connect(amount).connect(param)
            osc.start(t)
            osc.stop(end)
        }

        let node = source
        if (wobble && wave) lfo(wobble.rate, wobble.depth, source.frequency)
        if (filter) {
            const biquad = ctx.createBiquadFilter()
            biquad.type = filter.type
            biquad.Q.value = filter.q ?? 0.7
            biquad.frequency.setValueAtTime(filter.f, t)
            biquad.frequency.exponentialRampToValueAtTime(filter.fEnd ?? filter.f, end)
            node = node.connect(biquad)
        }
        if (drive) {
            const shaper = ctx.createWaveShaper()
            shaper.curve = curve
            node = node.connect(shaper)
        }
        if (growl) {
            const flutter = ctx.createGain()
            flutter.gain.value = 1 - growl.depth
            lfo(growl.rate, growl.depth, flutter.gain)
            node = node.connect(flutter)
        }
        const envelope = ctx.createGain()
        envelope.gain.setValueAtTime(SILENT, t)
        envelope.gain.exponentialRampToValueAtTime(gain, t + attack)
        envelope.gain[slowFade ? 'linearRampToValueAtTime' : 'exponentialRampToValueAtTime'](SILENT, end)
        node = node.connect(envelope)
        if (pan) {
            const panner = ctx.createStereoPanner()
            panner.pan.value = pan
            node = node.connect(panner)
        }
        node.connect(bus.input)
        if (reverb) {
            const amount = ctx.createGain()
            amount.gain.value = reverb
            node.connect(amount).connect(bus.send)
        }
        source.start(t, wave ? undefined : Math.random() * 1.5)
        source.stop(end)
    }

    return { createBus, voice }
}
