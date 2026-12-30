import * as THREE from 'three'
import { ball, box, cone, merge, slab, tube } from './shapes'
import { bakeOcclusion } from './noise'

// small seeded generator: a map looks the same every time it is built
const seeded = (seed) => () => {
    seed = (seed * 16807) % 2147483647
    return seed / 2147483647
}

const road = (ground, asphalt, line) => [
    slab(ground, 160, 130, 2.6, [0, -0.03, -35]),
    slab(asphalt, 9.6, 130, 1.2, [0, 0, -35]),
    ...Array.from({ length: 14 }, (_, i) => box(line, 0.22, 0.02, 1.8, [0, 0.01, 4 - i * 4.4])),
]

// what the hero defends: crates, sandbags and a post box across the road
const barricade = () => [
    ...[-4.2, -3.1, -0.9, 0.2, 1.3, 3.5, 4.4].map((x, i) => box(i % 2 ? '#b98a56' : '#a87846', 1.08, 0.42, 0.6, [x, 0.21, -1.2], [0, (i % 3 - 1) * 0.12, 0])),
    ...[-3.6, 0.7, 3.9].map((x, i) => box('#c79a66', 1.0, 0.36, 0.52, [x, 0.6, -1.2], [0, i * 0.2 - 0.2, 0])),
    box('#7d5636', 0.95, 0.85, 0.85, [2.4, 0.42, -1.1], [0, 0.3, 0]),
    box('#5f3f27', 0.98, 0.1, 0.88, [2.4, 0.42, -1.1], [0, 0.3, 0]),
    box('#e8503a', 0.62, 0.95, 0.5, [-5.6, 0.75, -0.9]),
    tube('#e8503a', 0.31, 0.31, 0.5, [-5.6, 1.22, -0.9], [Math.PI / 2, 0, 0], 12),
    box('#fdf6d8', 0.42, 0.07, 0.04, [-5.6, 1.1, -0.64]),
    box('#1d2733', 0.16, 0.4, 0.16, [-5.6, 0.18, -0.9]),
]

const roundTree = (x, z, s, leaf) => [
    tube('#6d4630', 0.13 * s, 0.2 * s, 1.5 * s, [x, 0.7 * s, z]),
    ball(leaf, 1.05 * s, [x, 2.1 * s, z]),
    ball(leaf, 0.7 * s, [x + 0.7 * s, 1.7 * s, z + 0.2]),
]

function mapleRow(rand, floor, solid, glow) {
    floor.push(...road('#7f9a3f', '#6a5f6b', '#f7dfa0'))
    const walls = ['#f0b678', '#d96f56', '#6fa8a0', '#f3dcae', '#a86f8f']
    const roofs = ['#7b3a4a', '#4a4668', '#8a4632']
    const leaves = ['#e07a2c', '#d4532f', '#f0a93a', '#b9862e']
    for (let i = 0; i < 6; i++) {
        for (const side of [-1, 1]) {
            const z = 1 - i * 8.5 - (side > 0 ? 3 : 0)
            const x = side * (11 + rand() * 1.5)
            const wide = 4 + rand()
            const tall = 2.8 + rand() * 1.6
            solid.push(
                box(walls[(i * 2 + (side > 0)) % 5], wide, tall, 4.6, [x, tall / 2, z]),
                cone(roofs[i % 3], wide * 0.86, 2, [x, tall + 0.98, z], [0, Math.PI / 4, 0], 4),
                box('#5b3a33', 0.1, 1.5, 0.85, [x - side * wide / 2, 0.75, z + 0.9]),
                box('#8b5a4a', 0.5, 1.5, 0.5, [x + side * 0.6, tall + 1.6, z - 0.8]),
            )
            glow.push(box(i % 2 ? '#ffd873' : '#ffb84f', 0.1, 0.8, 1, [x - side * wide / 2, 1.5, z - 0.8]))
            solid.push(...roundTree(side * (7.4 + rand()), z - 4.2, 0.8 + rand() * 0.5, leaves[(i + (side > 0)) % 4]))
        }
    }
    for (const side of [-1, 1]) {
        solid.push(box('#fff3dc', 0.06, 0.08, 52, [side * 6.1, 0.45, -24]), box('#fff3dc', 0.06, 0.08, 52, [side * 6.1, 0.75, -24]))
        for (let i = 0; i < 40; i++) solid.push(box('#fff3dc', 0.08, 0.95, 0.24, [side * 6.1, 0.47, 1 - i * 1.3]))
        for (let i = 0; i < 4; i++) {
            const z = -5 - i * 11
            solid.push(tube('#3b3f52', 0.06, 0.09, 4, [side * 5.4, 2, z]), box('#3b3f52', 0.9, 0.08, 0.1, [side * 5.05, 3.95, z]))
            glow.push(box('#ffe6a0', 0.4, 0.12, 0.24, [side * 4.75, 3.87, z]))
        }
    }
    for (let i = 0; i < 9; i++) solid.push(ball('#b0683f', 9 + rand() * 6, [-52 + i * 13, -4, -72], 1))
}

const pine = (x, z, s) => [
    tube('#5b4032', 0.14 * s, 0.18 * s, 0.8 * s, [x, 0.4 * s, z]),
    cone('#2f7a6b', 1.2 * s, 1.7 * s, [x, 1.4 * s, z]),
    cone('#3a917e', 0.95 * s, 1.5 * s, [x, 2.3 * s, z]),
    cone('#f4fbff', 0.66 * s, 1.2 * s, [x, 3.2 * s, z]),
]

function pinePass(rand, floor, solid, glow) {
    floor.push(...road('#e6f2f8', '#8ea6b8', '#ffd24a'))
    for (let i = 0; i < 46; i++) {
        const side = i % 2 ? 1 : -1
        solid.push(...pine(side * (7.6 + rand() * 13), 3 - rand() * 56, 0.8 + rand() * 0.9))
    }
    for (let i = 0; i < 26; i++) solid.push(ball(i % 3 ? '#ffffff' : '#d6e8f2', 0.7 + rand() * 0.6, [(i % 2 ? 1 : -1) * (5.7 + rand() * 0.6), 0, 3 - i * 2]))
    for (const [x, z] of [[-10, -7], [10.5, -16], [-10.5, -29]]) {
        const inward = -Math.sign(x)
        solid.push(
            box('#a5562f', 4.4, 2.4, 4, [x, 1.2, z]),
            box('#f8fdff', 3.6, 0.3, 4.6, [x - 1.25, 2.95, z], [0, 0, 0.62]),
            box('#f8fdff', 3.6, 0.3, 4.6, [x + 1.25, 2.95, z], [0, 0, -0.62]),
            box('#a5562f', 2.2, 1.1, 3.9, [x, 2.7, z]),
            box('#77808c', 0.6, 1.8, 0.6, [x + 1, 3.4, z - 0.6]),
        )
        glow.push(box('#ffc45e', 0.08, 0.8, 0.9, [x + inward * 2.22, 1.3, z]))
    }
    // avalanche poles
    for (let i = 0; i < 10; i++) for (const side of [-1, 1]) solid.push(tube('#e8503a', 0.07, 0.07, 1.5, [side * 5, 0.75, -2 - i * 5]), tube('#ffffff', 0.075, 0.075, 0.3, [side * 5, 1.1, -2 - i * 5]))
    for (let i = 0; i < 7; i++) {
        const h = 24 + rand() * 14
        const x = -60 + i * 20
        solid.push(cone('#7fa3bd', 15, h, [x, h / 2 - 3, -78], [0, rand(), 0], 5), cone('#f8fdff', 5.6, h * 0.37, [x, h * 0.82 - 3, -77.6], [0, rand(), 0], 5))
    }
}

function nightFair(rand, floor, solid, glow) {
    floor.push(...road('#2f5d62', '#574a78', '#f2b8d8'))
    const canvas = ['#e8503a', '#ffc928', '#25b0a6', '#f07fb2']
    const bulbs = ['#ffe08a', '#ff8fb8', '#8ff0e4']
    for (let i = 0; i < 6; i++) {
        for (const side of [-1, 1]) {
            const x = side * (9.6 + rand() * 1.6)
            const z = -1 - i * 8 - (side > 0 ? 3.4 : 0)
            const color = canvas[(i + (side > 0 ? 2 : 0)) % 4]
            if (i % 2) {
                // stall with a striped awning
                solid.push(box('#7a5a86', 2.6, 1.1, 3.6, [x, 0.55, z]), box('#4a3560', 2.4, 2.8, 3.4, [x + side * 0.6, 1.4, z]))
                for (let s = 0; s < 6; s++) solid.push(box(s % 2 ? '#fff3e2' : color, 2.4, 0.12, 0.62, [x - side * 0.7, 2.75, z - 1.55 + s * 0.62], [0, 0, side * 0.3]))
                glow.push(box('#ffd98a', 0.1, 0.9, 3, [x - side * 0.62, 1.8, z]))
            } else {
                // round tent
                for (let s = 0; s < 8; s++) {
                    const a = (s / 8) * Math.PI * 2
                    solid.push(box(s % 2 ? '#fff3e2' : color, 1.75, 2.3, 0.14, [x + Math.sin(a) * 2, 1.15, z + Math.cos(a) * 2], [0, a, 0]))
                }
                solid.push(cone(color, 2.8, 2, [x, 3.25, z], [], 8), tube('#fff3e2', 0.04, 0.04, 1, [x, 4.6, z]), box('#ffc928', 0.6, 0.3, 0.04, [x + 0.3, 4.95, z]))
            }
        }
    }
    // strings of bulbs over the road
    for (let i = 0; i < 5; i++) {
        const z = -5 - i * 8.5
        for (const side of [-1, 1]) solid.push(tube('#2b2342', 0.08, 0.1, 5.4, [side * 5.9, 2.7, z]))
        for (let b = 0; b <= 14; b++) {
            const u = b / 14 - 0.5
            glow.push(ball(bulbs[(b + i) % 3], 0.12, [u * 11.8, 4.2 + u * u * 4.4, z], 0))
        }
    }
    // big wheel on the horizon
    for (let s = 0; s < 16; s++) {
        const a = (s / 16) * Math.PI * 2
        const [x, y] = [15 + Math.cos(a) * 9, 11 + Math.sin(a) * 9]
        solid.push(box('#8d78c4', 0.25, 9, 0.25, [15 + Math.cos(a) * 4.5, 11 + Math.sin(a) * 4.5, -50], [0, 0, a - Math.PI / 2]))
        solid.push(box(canvas[s % 4], 1.4, 1.2, 1.2, [x, y - 0.9, -50]))
        glow.push(ball(bulbs[s % 3], 0.32, [x, y, -49.6], 0))
    }
    solid.push(box('#8d78c4', 0.5, 13, 0.5, [12.5, 5.5, -50.6], [0, 0, -0.42]), box('#8d78c4', 0.5, 13, 0.5, [17.5, 5.5, -50.6], [0, 0, 0.42]))
    for (let i = 0; i < 40; i++) glow.push(ball('#f4ecff', 0.12 + rand() * 0.12, [-60 + rand() * 120, 18 + rand() * 26, -76], 0))
}

// sky: horizon and zenith; fog matches the horizon so distance dissolves into it.
// light: sky tint, ground tint, strength. sun: colour, strength, direction. disc: the
// sun or moon you see, power is how many times brighter than white it is.
export const MAPS = {
    maple: {
        build: mapleRow, sky: ['#ffb46a', '#5f86c9'], light: ['#ffe9cf', '#8a6f4a', 2.1], sun: ['#ffca8a', 5, [-10, 13, -5]],
        disc: { color: '#ffdf9a', at: [-20, 10, -80], size: 0.06, power: 14 }, clouds: { color: '#ffd9b0', from: 0.5 },
        ambient: 0.7, roughness: 0.95, beams: 1.5,
        weather: { colors: ['#e07a2c', '#d4532f', '#f0b43a'], fall: 0.7, size: 0.2, leaf: 1, glow: 1, share: 0.35 },
    },
    pass: {
        build: pinePass, sky: ['#cfe6f4', '#3f8fd0'], light: ['#eef8ff', '#a9c3d4', 2.2], sun: ['#fff0d2', 4, [10, 13, -5]],
        disc: { color: '#fff6dd', at: [26, 26, -80], size: 0.04, power: 20 }, clouds: { color: '#ffffff', from: 0.48 },
        ambient: 0.6, roughness: 0.7, beams: 0.8,
        weather: { colors: ['#ffffff', '#ffffff', '#e4f2fb'], fall: 0.9, size: 0.13, leaf: 0, glow: 1.3, share: 1 },
    },
    fair: {
        build: nightFair, sky: ['#7a4d92', '#1c2150'], light: ['#b9a8ff', '#4a3a6a', 2.4], sun: ['#d6d0ff', 4, [-9, 13, -4]],
        disc: { color: '#f4ecff', at: [-26, 24, -80], size: 0.05, power: 5 }, clouds: { color: '#8a5aa6', from: 0.52 }, stars: 1.6,
        ambient: 1.6, roughness: 0.85, beams: 0.9,
        weather: { colors: ['#ffd98a', '#ff9ec4', '#8ff0e4'], fall: -0.35, size: 0.1, leaf: 0, glow: 2.2, share: 0.4 },
    },
}

// the patch of ground covered by the baked occlusion map, in world units
const AO = { x: -16, z: -57, width: 32, depth: 64, cells: 4 }

function occlusionMap(solid, floor) {
    const boxes = solid.map(part => {
        part.computeBoundingBox()
        return part.boundingBox
    }).filter(({ min, max }) => min.y < 0.5 && max.y > 0.15 && max.x - min.x < 12).map(({ min, max }) => ({
        x0: (min.x - AO.x) * AO.cells, x1: (max.x - AO.x) * AO.cells, z0: (min.z - AO.z) * AO.cells, z1: (max.z - AO.z) * AO.cells,
    }))
    const [w, d] = [AO.width * AO.cells, AO.depth * AO.cells]
    const open = bakeOcclusion(boxes, w, d)
    const data = new Uint8Array(w * d * 4)
    for (let i = 0; i < w * d; i++) {
        // the rim stays white because everything outside the patch repeats it
        const rim = i % w === 0 || i % w === w - 1 || i < w || i >= w * (d - 1)
        data.fill(rim ? 255 : 255 * open[i], i * 4, i * 4 + 4)
    }
    const texture = new THREE.DataTexture(data, w, d)
    texture.magFilter = texture.minFilter = THREE.LinearFilter
    texture.channel = 1
    texture.needsUpdate = true

    const { position } = floor.attributes
    const uv = new Float32Array(position.count * 2)
    for (let i = 0; i < position.count; i++) uv.set([(position.getX(i) - AO.x) / AO.width, (position.getZ(i) - AO.z) / AO.depth], i * 2)
    floor.setAttribute('uv1', new THREE.BufferAttribute(uv, 2))
    return texture
}

export function buildMap(name) {
    const floorParts = []
    const solid = barricade()
    const glow = []
    MAPS[name].build(seeded(name.length * 977 + 11), floorParts, solid, glow)
    const floor = merge(floorParts)
    return { floor, occlusion: occlusionMap(solid, floor), solid: merge(solid), glow: merge(glow) }
}
