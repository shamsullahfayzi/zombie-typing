import test from 'node:test'
import assert from 'node:assert/strict'
import { bakeOcclusion, fbm } from './noise.js'

test('noise tiles without a seam and stays in 0..1', () => {
    for (let i = 0; i < 40; i++) {
        const y = i * 0.37
        assert.ok(Math.abs(fbm(0, y, 8) - fbm(8, y, 8)) < 1e-9)
        const n = fbm(i * 0.71, y, 8)
        assert.ok(n >= 0 && n <= 1)
    }
})

test('occlusion is darkest under an object and gone far away', () => {
    const ao = bakeOcclusion([{ x0: 6, x1: 18, z0: 6, z1: 18 }], 32, 32)
    const at = (x, z) => ao[z * 32 + x]
    assert.ok(at(12, 12) < 0.01)
    assert.ok(at(19, 12) > at(12, 12) && at(19, 12) < 1)
    assert.equal(at(28, 28), 1)
})
