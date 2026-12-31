import test from 'node:test'
import assert from 'node:assert/strict'
import { cleanSettings } from './settings.js'
import { checkEntry, summarize, typingTime } from './score.js'
import { createGovernor } from './quality.js'
import { lesson } from './lesson.js'

test('settings keep good values and replace bad ones', () => {
    const s = cleanSettings({ hero: 'otto', count: 500, types: [], lengths: [8, 4], music: 0, extra: 1 })
    assert.deepEqual([s.hero, s.count, s.types.length, s.lengths, s.music, s.extra], ['otto', 10, 3, null, 0, undefined])
    assert.equal(cleanSettings(null).difficulty, 1)
})

const entry = { name: 'Ana', mode: 'waves', result: 'lost', difficulty: 2, chars: 300, mistakes: 0, seconds: 60, kills: 60, wave: 4 }

test('points follow letters, speed, accuracy and difficulty', () => {
    assert.deepEqual(summarize(entry), { wpm: 60, accuracy: 100, score: 960 })
    assert.ok(summarize({ ...entry, mistakes: 50 }).score < 960)
})

test('server ignores claimed points and rejects impossible entries', () => {
    assert.equal(checkEntry({ ...entry, score: 999999, wpm: 999 }).score, 960)
    for (const bad of [{ seconds: 1 }, { seconds: 0 }, { seconds: NaN }, { kills: 500 }, { chars: 1.5 }, { chars: '300' }, { difficulty: 4 }, { mode: 'x' }, { name: ' \u200b ' }, { name: 5 }]) {
        assert.equal(checkEntry({ ...entry, ...bad }), null, JSON.stringify(bad))
    }
    assert.equal(checkEntry(null), null)
    assert.equal(checkEntry({ ...entry, name: '  a\u202eb \n c' + 'x'.repeat(40) }).name.length, 22)
})

test('lesson names missed and slow letters', () => {
    const l = (hits, misses, time, timed) => ({ hits, misses, time, timed })
    const out = lesson({ a: l(9, 0, 900, 9), q: l(3, 1, 1200, 3), r: l(5, 4, 500, 5), z: l(1, 0, 900, 1) }, 95)
    assert.deepEqual(out, { missed: [{ letter: 'r', misses: 4 }, { letter: 'q', misses: 1 }], slow: ['q'], tip: 'tipMissed' })
    assert.equal(lesson({}, 100).tip, 'tipFaster')
    assert.equal(lesson({ a: l(1, 5, 0, 0) }, 40).tip, 'tipAccuracy')
})

test('old graphics setting falls back to low and keeps the rest', () => {
    const s = cleanSettings({ graphics: 'auto', hero: 'otto', name: 'Ana' })
    assert.deepEqual([s.graphics, s.hero, s.name], ['low', 'otto', 'Ana'])
    assert.equal(cleanSettings({ graphics: 'high' }).graphics, 'high')
})

test('typing time counts short gaps and cuts idle ones', () => {
    assert.equal(typingTime(null, 5000), 0)
    assert.equal(typingTime(1000, 1200), 0.2)
    assert.equal(typingTime(1000, 60000), 2.5)
})

test('graphics step down only when frames stay slow', () => {
    const steps = []
    const governor = createGovernor('medium', (...step) => steps.push(step))
    for (let i = 0; i < 600; i++) governor.frame(i % 10 ? 17 : 60) // hiccups are fine
    governor.frame(5000) // so is a sleeping tab
    assert.equal(steps.length, 0)
    for (let i = 0; i < 2000; i++) governor.frame(50)
    assert.deepEqual(steps[0], ['low', 1])
    assert.ok(steps.every(([, scale]) => scale >= 0.6) && steps.at(-1)[1] === 0.6)
})
