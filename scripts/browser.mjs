// Shared by bench.mjs and playtest.mjs. Playwright is not a dependency of the game:
// point PLAYWRIGHT at any installed copy, e.g. file:///C:/.../node_modules/playwright/index.mjs
const { chromium } = await import(process.env.PLAYWRIGHT ?? 'playwright')

// a test that fails or hangs must not leave a browser behind
const running = new Set()
const quit = async (error) => {
    console.error(error)
    await Promise.allSettled([...running].map(browser => browser.close()))
    process.exit(1)
}
process.on('uncaughtException', quit)
process.on('unhandledRejection', quit)
export const limit = (seconds) => setTimeout(() => quit(`gave up after ${seconds} s`), seconds * 1000).unref()

export async function open(url, { settings = {}, cpu = 1, software = false, size = [1280, 720], seed = 7, reducedMotion = 'no-preference', path = '/play', blank = false, fixedRandom = null } = {}) {
    const browser = await chromium.launch({
        channel: 'chrome',
        args: software ? ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--disable-gpu-rasterization'] : ['--use-angle=d3d11', '--ignore-gpu-blocklist'],
    })
    running.add(browser)
    browser.on('disconnected', () => running.delete(browser))
    const page = await browser.newPage({ viewport: { width: size[0], height: size[1] }, reducedMotion })
    const errors = []
    page.on('pageerror', e => errors.push(String(e)))
    page.on('console', m => m.type() === 'error' && !/api\/scores|Failed to load resource/.test(m.text() + m.location().url) && errors.push(m.text()))
    if (!blank) await page.addInitScript(({ settings, seed, fixedRandom }) => {
        // same words, lanes and cosmetics every run
        Math.random = () => { seed = (seed + 0x6D2B79F5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296 }
        if (fixedRandom) Math.random = () => fixedRandom
        // what the tests count: draws and audio contexts
        window.draws = 0
        for (const name of ['drawArrays', 'drawElements']) {
            const draw = WebGL2RenderingContext.prototype[name]
            WebGL2RenderingContext.prototype[name] = function (...args) { window.draws++; return draw.apply(this, args) }
        }
        window.audioContexts = 0
        window.AudioContext = class extends AudioContext { constructor(...args) { super(...args); window.audioContexts++ } }
        if (settings && !sessionStorage.getItem('seeded')) {
            sessionStorage.setItem('seeded', '1')
            localStorage.setItem('zombie-typing-settings', JSON.stringify(settings))
        }
    }, { settings: settings && { tutorialDone: true, online: false, ...settings }, seed, fixedRandom })
    const cdp = await page.context().newCDPSession(page)
    await page.goto(url + path)
    if (blank) return { browser, page }
    await page.waitForSelector('main')
    if (cpu > 1) await cdp.send('Emulation.setCPUThrottlingRate', { rate: cpu })
    return { browser, page, cdp, errors }
}

// Runs inside the page: types like a player and records frames and key latency.
export const pageBot = ({ wpm, seconds, warmup, typo = 0 }) => new Promise(resolve => {
    const frames = [], keys = [], channel = new MessageChannel()
    const start = performance.now() + warmup * 1000
    let last = 0, waiting = null, done = false, typed = 0, missed = 0, crowd = 0, allFrames = 0
    const tags = () => [...document.querySelectorAll('.label')].filter(l => l.style.visibility !== 'hidden')
    const state = () => { const t = document.querySelector('.targeted'); return `${t?.closest('.label').dataset.id}:${t?.querySelector('s')?.textContent.length}` }
    channel.port1.onmessage = ({ data }) => { if (data.t0 > start) keys.push(performance.now() - data.t0) }
    const frame = (now) => {
        if (last > start) frames.push(now - last)
        last = now
        allFrames++
        crowd = Math.max(crowd, tags().length)
        // the first frame that holds the new state; the message lands after it is painted
        if (waiting && state() !== waiting.before) { channel.port2.postMessage(waiting); waiting = null }
        if (!done) requestAnimationFrame(frame)
    }
    requestAnimationFrame(frame)
    const next = () => {
        const el = document.querySelector('.targeted')?.closest('.label') ?? tags()[0]
        const tag = el?.querySelector('.tag')
        return tag && tag.textContent[tag.querySelector('s')?.textContent.length ?? 0]
    }
    const gap = 60000 / (wpm * 5)
    let due = performance.now()
    const type = () => {
        if (done) return
        due = Math.max(due + gap, performance.now() - 100)
        const key = next()
        if (key) {
            const wrong = typo && typed % typo === typo - 1
            const before = state()
            if (!wrong && !waiting) waiting = { t0: performance.now(), before }
            window.dispatchEvent(new KeyboardEvent('keydown', { key: wrong ? '#' : key, code: '', bubbles: true, cancelable: true }))
            typed++
            if (wrong) missed++
        }
        setTimeout(type, Math.max(0, due - performance.now()))
    }
    type()
    setTimeout(() => {
        done = true
        const p = (list, q) => { const s = [...list].sort((a, b) => a - b); return +(s[Math.floor(s.length * q)] ?? NaN).toFixed(1) }
        const total = frames.reduce((a, b) => a + b, 0)
        const canvas = document.querySelector('canvas')
        resolve({
            fps: +(frames.length / total * 1000).toFixed(1), p50: p(frames, 0.5), p95: p(frames, 0.95), max: p(frames, 0.9999), stalls: frames.filter(f => f > 100).length,
            keyP50: p(keys, 0.5), keyP95: p(keys, 0.95), keys: keys.length, allFrames, typed, missed, crowd, canvas: `${canvas.width}x${canvas.height}`,
        })
    }, (warmup + seconds) * 1000)
})
