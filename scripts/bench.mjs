// node scripts/bench.mjs <url> <name:json-settings[:cpu][:software]> ...
// One seeded, busy round per case, run one after another so they never share the GPU.
import { cpus } from 'node:os'
import { limit, open, pageBot } from './browser.mjs'

const cpuTimes = () => cpus().reduce((sum, { times }) => ({ idle: sum.idle + times.idle, all: sum.all + Object.values(times).reduce((a, b) => a + b) }), { idle: 0, all: 0 })
// share of the whole processor in use while nothing of ours runs
async function load() {
    const a = cpuTimes()
    await new Promise(resolve => setTimeout(resolve, 1500))
    const b = cpuTimes()
    return Math.round(100 - (b.idle - a.idle) / (b.all - a.all) * 100)
}

const [url, ...cases] = process.argv.slice(2)
const seconds = Number(process.env.SECONDS_PER_CASE ?? 15)
limit(cases.length * (seconds + 20))

// p95 frame of an empty page: anything well above 17 ms means the machine itself was busy
async function control() {
    const { browser, page } = await open('about:blank', { path: '', blank: true })
    const p95 = await page.evaluate(() => new Promise(resolve => {
        const frames = []
        let last = performance.now()
        const tick = (now) => { frames.push(now - last); last = now; if (frames.length < 90) requestAnimationFrame(tick); else resolve(frames.sort((a, b) => a - b)[85]) }
        requestAnimationFrame(tick)
    }))
    await browser.close()
    return +p95.toFixed(1)
}

for (const text of cases) {
    const { name, settings, ...options } = JSON.parse(text)
    const others = await load()
    const idle = await control()
    const { browser, page, cdp, errors } = await open(url, { ...options, settings: { mode: 'waves', difficulty: 3, ...settings } })
    const renderer = await page.evaluate(() => { const gl = document.createElement('canvas').getContext('webgl'); return gl.getParameter(gl.getExtension('WEBGL_debug_renderer_info')?.UNMASKED_RENDERER_WEBGL ?? gl.RENDERER) })
    const hung = new Promise(resolve => setTimeout(resolve, (seconds + 3) * 3000, null).unref())
    // processor time of the page's main thread, which other programs hardly influence
    await cdp.send('Performance.enable', { timeDomain: 'threadTicks' })
    const metric = async (key) => (await cdp.send('Performance.getMetrics')).metrics.find(m => m.name === key).value
    const before = await metric('TaskDuration')
    const result = await Promise.race([page.evaluate(pageBot, { wpm: options.wpm ?? 60, seconds, warmup: 3 }), hung])
    if (!result) { console.log(JSON.stringify({ name, othersCpu: others, idleP95: idle, error: 'timed out', errors })); await browser.close(); continue }
    const work = (await metric('TaskDuration') - before) * 1000 / (result.allFrames)
    await cdp.send('HeapProfiler.collectGarbage')
    const heap = await metric('JSHeapUsedSize') / 1e6
    console.log(JSON.stringify({ name, othersCpu: others, idleP95: idle, cpuMsPerFrame: +work.toFixed(2), ...result, heapMB: +heap.toFixed(1), gpu: renderer.slice(0, 60), errors }))
    if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/${name}.png` })
    await browser.close()
}
