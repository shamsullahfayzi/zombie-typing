// node scripts/playtest.mjs <url>  Plays the built game with real key presses.
// Each test has its own browser; two run at a time.
import assert from 'node:assert/strict'
import { wordList } from 'random-words'
import { limit, open } from './browser.mjs'

const [url, only] = process.argv.slice(2)
const shots = process.env.SHOTS
limit(Number(process.env.LIMIT ?? 75))

const hud = (page) => page.evaluate(() => Object.fromEntries([...document.querySelectorAll('.readout > div')].map(d => [d.querySelector('dt').textContent, d.querySelector('dd').textContent])))
const next = (page) => page.evaluate(() => {
    const seen = [...document.querySelectorAll('.label')].filter(l => l.style.visibility === 'visible')
    const tag = (document.querySelector('.targeted')?.closest('.label') ?? seen[0])?.querySelector('.tag')
    return tag?.textContent[tag.querySelector('s').textContent.length] ?? null
})
const over = (page) => page.locator('.veil.result').count()
const target = (page) => page.evaluate(() => { const t = document.querySelector('.targeted'); return t && { id: t.closest('.label').dataset.id, done: t.querySelector('s').textContent } })
const word = async (page) => { await page.waitForFunction(() => [...document.querySelectorAll('.label')].some(l => l.style.visibility === 'visible')) }

// types perfectly until the round ends; returns the number of keys sent
async function clear(page, wpm) {
    const gap = 12000 / wpm
    let keys = 0
    for (let due = Date.now(); !(await over(page)); due += gap) {
        const key = await next(page)
        if (key) { await page.keyboard.press(key === ' ' ? 'Space' : key); keys++ }
        await page.waitForTimeout(Math.max(0, due + gap - Date.now()))
    }
    return keys
}

const round = { mode: 'round', difficulty: 1, count: 6 }
const tests = {
    async 'first launch: tutorial, low graphics, then the real game'() {
        const run = await open(url, { settings: null, path: '/' })
        const { page } = run
        await page.keyboard.press('Enter') // the start button has the focus
        await page.waitForSelector('.lesson')
        assert.equal(await page.evaluate(() => document.querySelector('canvas').dataset.quality), 'low')
        for (let i = 0; i < 80 && await page.locator('.lesson').count(); i++) { const key = await next(page); if (key) await page.keyboard.press(key); await page.waitForTimeout(60) }
        await page.waitForFunction(() => document.querySelector('.readout'))
        return run
    },
    async 'every key counts at 100 and 160 wpm'() {
        const run = await open(url, { settings: { ...round, count: 8 } })
        for (const wpm of [100, 160]) {
            await clear(run.page, wpm)
            const end = await hud(run.page)
            assert.deepEqual([end.Kills, end.Accuracy, end.Mistakes], ['8/8', '100%', '0'], `${wpm} wpm`)
            console.log(`   asked for ${wpm} wpm, the game measured ${end.WPM}`)
            await run.page.waitForFunction(() => document.activeElement?.textContent === 'Try again')
            await run.page.keyboard.press('Enter')
            await run.page.waitForSelector('.veil.result', { state: 'detached' })
        }
        return run
    },
    async 'a burst of keys in one frame is not lost'() {
        const run = await open(url, { settings: round })
        await word(run.page)
        const done = await run.page.evaluate(async () => {
            const tag = [...document.querySelectorAll('.label')].find(l => l.style.visibility === 'visible').querySelector('.tag')
            const text = tag.textContent
            for (const key of text) window.dispatchEvent(new KeyboardEvent('keydown', { key, cancelable: true }))
            await new Promise(resolve => setTimeout(resolve, 100))
            return !tag.isConnected
        })
        assert.ok(done, 'the word fell to keys sent in the same instant')
        assert.equal((await hud(run.page)).Accuracy, '100%')
        return run
    },
    async 'typos, held keys, shortcuts and backspace'() {
        const run = await open(url, { settings: round })
        const { page } = run
        await word(page)
        await page.keyboard.press(await next(page))
        const locked = await target(page)
        await page.keyboard.press('#')
        assert.deepEqual(await target(page), locked, 'a typo neither moves nor drops the target')
        const second = await next(page)
        await page.keyboard.press(`Control+${second}`)
        assert.deepEqual(await target(page), locked, 'shortcuts do not type')
        await page.keyboard.down(second)
        for (let i = 0; i < 5; i++) await page.keyboard.down(second) // auto-repeat
        await page.keyboard.up(second)
        assert.equal((await target(page)).done.length, 2, 'a held key counts once')
        assert.equal((await hud(page)).Accuracy, '67%')
        await page.keyboard.press('Backspace')
        assert.equal(await target(page), null)
        return run
    },
    async 'identical words: the nearest is taken, one at a time'() {
        const run = await open(url, { settings: { ...round, types: ['walker'] }, fixedRandom: (wordList.indexOf('sand') + 0.5) / wordList.length })
        const { page } = run
        await page.waitForFunction(() => [...document.querySelectorAll('.label')].filter(l => l.style.visibility === 'visible').length > 1)
        const texts = await page.locator('.tag').allTextContents()
        assert.equal(new Set(texts).size, 1)
        await page.keyboard.press(await next(page))
        assert.equal(await page.locator('.targeted').count(), 1)
        assert.equal((await target(page)).id, '1')
        await clear(page, 200)
        assert.equal((await hud(page)).Accuracy, '100%')
        return run
    },
    async 'crowded wave: labels never overlap or leave the screen'() {
        const run = await open(url, { settings: { mode: 'round', count: 50, difficulty: 1, lengths: [3, 7], types: ['walker'] }, size: [1024, 600] })
        const { page } = run
        const worst = await page.evaluate(() => new Promise(resolve => {
            const end = performance.now() + 19000
            let overlaps = 0, outside = 0, most = 0
            const check = () => {
                const boxes = [...document.querySelectorAll('.label')].filter(l => l.style.visibility === 'visible').map(l => l.getBoundingClientRect())
                most = Math.max(most, boxes.length)
                boxes.forEach((a, i) => {
                    if (a.left < 0 || a.right > innerWidth || a.top < 0) outside++
                    boxes.slice(i + 1).forEach(b => { if (a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom) overlaps++ })
                })
                performance.now() < end ? requestAnimationFrame(check) : resolve({ overlaps, outside, most })
            }
            check()
        }))
        console.log('  ', JSON.stringify(worst))
        assert.deepEqual([worst.overlaps, worst.outside], [0, 0])
        assert.ok(worst.most >= 6, 'really crowded')
        if (shots) await page.screenshot({ path: `${shots}/crowd-1024x600.png` })
        return run
    },
    async 'defeat: stray letters press nothing, then Enter restarts'() {
        const run = await open(url, { settings: { ...round, difficulty: 3, count: 3 } })
        const { page } = run
        await page.waitForSelector('.veil.result', { timeout: 60000 })
        await page.keyboard.type('abc')
        assert.equal(await page.inputValue('#player-name'), '')
        if (shots) await page.screenshot({ path: `${shots}/defeat.png` })
        await page.waitForFunction(() => document.activeElement?.textContent === 'Try again')
        await page.keyboard.press('Enter')
        await page.waitForSelector('.veil.result', { state: 'detached' })
        assert.equal((await hud(page)).Points, '0')
        return run
    },
    async 'ten restarts: one key, one effect, no growth'() {
        const run = await open(url, { settings: { ...round, count: 3 } })
        const { page, cdp } = run
        const heap = []
        for (let i = 0; i < 11; i++) {
            const keys = await clear(page, 260)
            const end = await hud(page)
            assert.deepEqual([end.Kills, end.Accuracy], ['3/3', '100%'], `restart ${i}`)
            assert.equal(Number(end['Best streak']), keys, 'every key had exactly one effect')
            await cdp.send('HeapProfiler.collectGarbage')
            heap.push((await cdp.send('Runtime.getHeapUsage')).usedSize / 1e6)
            await page.waitForFunction(() => document.activeElement?.textContent === 'Try again')
            await page.keyboard.press('Enter')
            await page.waitForSelector('.veil.result', { state: 'detached' })
        }
        console.log('   heap MB after each round:', heap.map(h => h.toFixed(1)).join(' '))
        assert.ok(heap.at(-1) - heap[2] < 1, 'memory stays level')
        assert.equal(await page.evaluate(() => window.audioContexts), 1)
        return run
    },
    async 'losing focus pauses, drawing stops, keyboard resumes'() {
        const run = await open(url, { settings: round })
        const { page } = run
        await word(page)
        await page.evaluate(() => window.dispatchEvent(new Event('blur')))
        await page.waitForSelector('.veil')
        await page.waitForTimeout(200)
        const place = () => page.evaluate(() => [...document.querySelectorAll('.label')].map(l => l.style.transform).join())
        const [before, drawn] = [await place(), await page.evaluate(() => window.draws)]
        await page.waitForTimeout(1200)
        assert.equal(await place(), before, 'nobody moves')
        assert.equal(await page.evaluate(() => window.draws), drawn, 'nothing is drawn while paused')
        if (shots) await page.screenshot({ path: `${shots}/pause.png` })
        for (let i = 0; i < 3; i++) await page.keyboard.press('Tab') // reaches the sound choice and sliders
        assert.ok(await page.evaluate(() => document.activeElement.closest('.veil') !== null))
        await page.keyboard.press('Escape')
        await page.waitForSelector('.veil', { state: 'detached' })
        await page.waitForTimeout(300)
        assert.notEqual(await place(), before)
        await page.keyboard.press('Escape')
        await page.keyboard.press('Enter') // resume button; must not fire a shockwave too
        await page.waitForSelector('.veil', { state: 'detached' })
        return run
    },
    async 'resizing keeps words on screen; mute and graphics survive a reload'() {
        const run = await open(url, { settings: { ...round, graphics: 'high' }, path: '/gameSettings' })
        const { page } = run
        await page.getByText('Options', { exact: true }).click()
        await page.getByText('Off', { exact: true }).click()
        await page.getByText('Medium', { exact: true }).click()
        if (shots) await page.screenshot({ path: `${shots}/options.png` })
        await page.reload()
        const saved = await page.evaluate(() => JSON.parse(localStorage.getItem('zombie-typing-settings')))
        assert.deepEqual([saved.muted, saved.graphics], [true, 'medium'])
        await page.goto(`${url}/play`)
        await word(page)
        for (const [width, height] of [[1366, 768], [800, 600], [1920, 1080], [1024, 768]]) {
            await page.setViewportSize({ width, height })
            await page.waitForTimeout(250)
            const inside = await page.evaluate(() => [...document.querySelectorAll('.label')].filter(l => l.style.visibility === 'visible').every(l => { const b = l.getBoundingClientRect(); return b.left >= 0 && b.right <= innerWidth && b.top >= 0 && b.bottom <= innerHeight }))
            assert.ok(inside, `${width}x${height}`)
        }
        const [w, h] = await page.evaluate(() => [document.querySelector('canvas').width, document.querySelector('canvas').height])
        assert.ok(w * h <= 1600 * 900)
        return run
    },
    async 'graphics never touch the rules'() {
        const seen = []
        let run
        for (const graphics of ['low', 'high']) {
            await run?.browser.close()
            run = await open(url, { settings: { ...round, difficulty: 2, count: 12, graphics } })
            seen.push(await run.page.locator('.tag').allTextContents())
        }
        assert.deepEqual(seen[0], seen[1], 'same words in the same order')
        return run
    },
    async 'reduced motion'() {
        const run = await open(url, { settings: round, reducedMotion: 'reduce' })
        await clear(run.page, 200)
        assert.equal((await hud(run.page)).Kills, '6/6')
        return run
    },
}

const queue = Object.entries(tests).filter(([name]) => !only || name.includes(only))
let failed = 0
await Promise.all(Array.from({ length: 2 }, async () => {
    for (let job; (job = queue.shift());) {
        const [name, test] = job
        try {
            const { browser, errors } = await test()
            assert.deepEqual(errors, [], 'console errors')
            await browser.close()
            console.log(`ok   ${name}`)
        } catch (error) {
            failed++
            console.log(`FAIL ${name}\n     ${String(error.message).slice(0, 500)}`)
        }
    }
}))
console.log(failed ? `${failed} failed` : 'all passed')
process.exit(failed ? 1 : 0)
