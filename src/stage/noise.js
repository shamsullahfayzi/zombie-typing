// Value noise that repeats every `period` cells, so textures tile and the sky
// closes on itself. Returns 0..1.
const hash = (x, y) => {
    const h = Math.sin(x * 127.1 + y * 311.7) * 43758.5453
    return h - Math.floor(h)
}
const wrap = (n, period) => ((n % period) + period) % period
const smooth = (t) => t * t * (3 - 2 * t)

export function noise(x, y, period = 256) {
    const [x0, y0] = [Math.floor(x), Math.floor(y)]
    const [u, v] = [smooth(x - x0), smooth(y - y0)]
    const at = (i, j) => hash(wrap(x0 + i, period), wrap(y0 + j, period))
    const top = at(0, 0) + (at(1, 0) - at(0, 0)) * u
    const low = at(0, 1) + (at(1, 1) - at(0, 1)) * u
    return top + (low - top) * v
}

// several octaves of noise added together
export function fbm(x, y, period, octaves = 4) {
    let [sum, total, gain] = [0, 0, 1]
    for (let i = 0; i < octaves; i++) {
        const scale = 2 ** i
        sum += noise(x * scale, y * scale, period * scale) * gain
        total += gain
        gain /= 2
    }
    return sum / total
}

// Ambient occlusion seen from above: dark where something stands on the ground,
// fading out around it. boxes: { x0, x1, z0, z1 } in cells. Returns 0..1 per cell.
export function bakeOcclusion(boxes, width, depth) {
    let cells = new Float32Array(width * depth)
    for (const b of boxes) {
        for (let z = Math.max(0, Math.floor(b.z0)); z < Math.min(depth, Math.ceil(b.z1)); z++) {
            for (let x = Math.max(0, Math.floor(b.x0)); x < Math.min(width, Math.ceil(b.x1)); x++) cells[z * width + x] = 1
        }
    }
    for (const [dx, dz] of [[1, 0], [0, 1], [1, 0], [0, 1]]) {
        const next = new Float32Array(cells.length)
        for (let z = 0; z < depth; z++) for (let x = 0; x < width; x++) {
            let sum = 0
            for (let k = -2; k <= 2; k++) {
                const [cx, cz] = [x + k * dx, z + k * dz]
                if (cx >= 0 && cz >= 0 && cx < width && cz < depth) sum += cells[cz * width + cx]
            }
            next[z * width + x] = sum / 5
        }
        cells = next
    }
    return cells.map(c => 1 - c)
}
