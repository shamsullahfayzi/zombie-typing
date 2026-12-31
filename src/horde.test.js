import test from 'node:test'
import assert from 'node:assert/strict'
import { REACH_X, advance, createHorde, escapeDamage, findTarget, letterFromKey, pushBack, resolveLetter, stackLabels, waveRules, wordLengths } from './horde.js'

const z = (id, text, x, progress = 0) => ({ id, text, x, progress, velocity: 10 })

test('horde queues out of sight, mixes types and crosses at the set pace', () => {
    const horde = createHorde(10, 1, type => type)
    assert.deepEqual(horde.slice(0, 2).map(h => h.x), [-12, -24])
    assert.deepEqual([...new Set(horde.map(h => h.type))].sort(), ['brute', 'runner', 'walker'])
    assert.ok(Math.abs(REACH_X / horde[0].velocity - 100 / 7) < 1e-9)
})

test('neighbouring words start with different letters when they can', () => {
    let n = 0
    const horde = createHorde(20, 1, () => 'abcdefgh'[n++ % 8 >> 1] + 'x' + n)
    const letters = createHorde(6, 1, () => 'abcdefghijkl'[n++ % 12]).map(h => h.text[0])
    assert.equal(horde.length, 20) // gives up instead of looping forever
    assert.equal(new Set(letters).size, 6)
})

test('advance splits zombies that reached the player', () => {
    const { alive, escaped } = advance([z(1, 'a', REACH_X - 1), z(2, 'b', 0)], 0.5)
    assert.deepEqual([alive.map(a => a.id), escaped.map(e => e.id)], [[2], [1]])
})

test('findTarget picks the closest visible match on its next letter', () => {
    const horde = [z(1, 'cat', 10), z(2, 'cow', 40), z(3, 'cup', -1), z(4, 'dog', 60, 1)]
    assert.equal(findTarget(horde, 'c').id, 2)
    assert.equal(findTarget(horde, 'o').id, 4)
    assert.equal(findTarget(horde, 'd'), undefined)
})

test('shockwave pushes the road back but leaves the queue alone', () => {
    assert.deepEqual(pushBack([z(1, 'a', 50), z(2, 'b', 5), z(3, 'c', -12)]).map(p => p.x), [22, 1, -12])
})

test('brutes hurt more than walkers, runners less', () => {
    const [w, r, b] = ['walker', 'runner', 'brute'].map(type => escapeDamage(10, 1, type))
    assert.ok(r < w && w < b)
})

test('custom hordes use only the chosen zombies and word lengths', () => {
    const horde = createHorde(12, 1, type => type, { types: ['brute'], firstId: 40 })
    assert.ok(horde.every(h => h.type === 'brute'))
    assert.deepEqual([horde[0].id, horde[11].id], [40, 51])
    for (const custom of [[3, 3], [3, 4], [5, 10]]) for (const type of ['runner', 'walker', 'brute']) {
        const [min, max] = wordLengths(type, 1, custom)
        assert.ok(min <= max && min >= custom[0] && max <= custom[1])
    }
})

test('waves grow but stay within limits', () => {
    assert.ok(waveRules(2).count > waveRules(1).count && waveRules(2).speed > waveRules(1).speed)
    assert.deepEqual(waveRules(500), { count: 24, speed: 2.2 })
})

test('a fast typist never waits: two zombies are on the road until the last one', () => {
    let horde = createHorde(12, 1, type => type)
    while (horde.length > 0) {
        horde = advance(horde, 1 / 60).alive
        const onRoad = horde.filter(h => h.x > 0)
        assert.ok(onRoad.length >= Math.min(2, horde.length))
        assert.ok(onRoad.every(h => h.x < 30), 'nobody jumps close to the player')
        horde = horde.filter(h => h !== onRoad[0]) // killed the moment it shows up
    }
})

test('zombies already on the road are not pushed when others are called up', () => {
    const { alive } = advance([z(1, 'a', 40), z(2, 'b', -30), z(3, 'c', -42)], 0)
    assert.equal(alive[0].x, 40)
    assert.ok(alive[1].x > 0 && alive[2].x < 0)
    assert.ok(Math.abs(alive[1].x - alive[2].x - 12) < 1e-9)
})

test('labels never overlap', () => {
    const out = stackLabels([{ x: 100, y: 200, w: 80 }, { x: 120, y: 195, w: 80 }, { x: 110, y: 190, w: 80 }, { x: 400, y: 200, w: 80 }], 30)
    for (const a of out) for (const b of out) {
        if (a !== b) assert.ok(Math.abs(a.x - b.x) >= 84 || Math.abs(a.y - b.y) >= 30)
    }
    assert.equal(out[3].y, 200)
})

test('letterFromKey handles layouts, shortcuts and repeats', () => {
    assert.equal(letterFromKey({ key: 'A', code: 'KeyA' }), 'a')
    assert.equal(letterFromKey({ key: 'ش', code: 'KeyA' }), 'a')
    assert.equal(letterFromKey({ key: 'a', code: 'KeyA', repeat: true }), null)
    assert.equal(letterFromKey({ key: 'r', code: 'KeyR', ctrlKey: true }), null)
    assert.equal(letterFromKey({ key: 'Shift', code: 'ShiftLeft' }), null)
})

test('letters typed so far can turn out to be another word', () => {
    const horde = [z(1, 'cat', 50, 1), z(2, 'cow', 30), z(3, 'cop', 20), z(4, 'oak', 60)]
    assert.equal(resolveLetter(horde, 1, 'a').target.id, 1)
    const moved = resolveLetter(horde, 1, 'o')
    assert.deepEqual([moved.target.id, moved.target.progress, moved.from.id], [2, 1, 1])
    // a plain typo never lets go of the locked zombie, even if another word starts with it
    assert.equal(resolveLetter([z(1, 'cat', 50, 1), z(4, 'oak', 60)], 1, 'o').target, null)
    assert.equal(resolveLetter(horde, null, 'x').target, null)
    assert.equal(resolveLetter([z(1, 'cat', 10), z(2, 'cat', 40)], null, 'c').target.id, 2)
})

test('long words get more room, so hard hordes stay typable', () => {
    const horde = createHorde(4, 3, () => 'fourteen chars')
    assert.deepEqual(horde.map(h => h.x), [-24, -48, -72, -96])
})

test('labels stay inside the screen', () => {
    const [left, right] = stackLabels([{ x: 5, y: 200, w: 80 }, { x: 395, y: 200, w: 80 }], 30, 400)
    assert.ok(left.x >= 40 && right.x <= 360)
})

test('the same keys at the same moments end the same at 30 and 60 fps', () => {
    const play = (fps) => {
        let horde = createHorde(8, 2, type => type)
        for (let frame = 0; frame < fps * 12; frame++) horde = advance(horde, 1 / fps).alive
        return horde
    }
    const [slow, fast] = [play(30), play(60)]
    assert.deepEqual(slow.map(h => h.id), fast.map(h => h.id))
    slow.forEach((h, i) => assert.ok(Math.abs(h.x - fast[i].x) < 0.5))
})
