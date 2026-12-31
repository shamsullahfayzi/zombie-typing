import { ball, box, cone, merge, slab, tube } from './shapes'
import { bakeGround, bakeScenery } from './bake'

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

// What the hero defends: crates, planks and a post box across the road. damage 0-2:
// boxes tip over, split and go missing as the horde gets through.
function barricade(damage) {
    const low = [-4.2, -3.1, -0.9, 0.2, 1.3, 3.5, 4.4].filter((_, i) => damage < 2 || i % 3 !== 1)
    const high = [-3.6, 0.7, 3.9].slice(0, 3 - damage)
    const tip = damage * 0.16
    const parts = [
        ...low.map((x, i) => box(i % 2 ? '#b98a56' : '#a87846', 1.08, 0.42, 0.6, [x, 0.21, -1.2 + tip * (i % 2)], [0, (i % 3 - 1) * (0.12 + tip), 0])),
        ...low.map((x, i) => box('#6f4b2c', 0.1, 0.44, 0.62, [x + 0.3, 0.22, -1.2 + tip * (i % 2)], [0, (i % 3 - 1) * (0.12 + tip), 0])),
        ...high.map((x, i) => box('#c79a66', 1.0, 0.36, 0.52, [x, 0.6, -1.2], [0, i * 0.2 - 0.2 + tip, tip])),
        box('#7d5636', 0.95, 0.85, 0.85, [2.4, 0.42, -1.1], [0, 0.3 + tip, 0]),
        box('#5f3f27', 0.98, 0.1, 0.88, [2.4, 0.42, -1.1], [0, 0.3 + tip, 0]),
        box('#e8dcc0', 0.42, 0.26, 0.02, [2.27, 0.55, -0.66], [0, 0.3 + tip, 0]),
        // sharpened stakes, pointing at them
        ...[-3.7, -2.5, -0.3, 1.0, 3.1, 4.2].filter((_, i) => i % 3 >= damage).map((x, i) => tube('#8f6a43', 0.02, 0.07, 1.5, [x, 0.55, -1.75], [-0.95, 0, (i % 3 - 1) * 0.25], 5)),
    ]
    for (let i = 0; i < damage * 7; i++) parts.push(box(i % 2 ? '#8f6a43' : '#6f4b2c', 0.7, 0.05, 0.12, [-4.4 + (i * 2.63) % 9, 0.05, -2.4 + (i * 0.71) % 2.2], [0, i * 1.9, 0]))
    return parts
}

const postBox = () => [
    box('#c8402e', 0.62, 0.95, 0.5, [-5.6, 0.75, -0.9]),
    tube('#c8402e', 0.31, 0.31, 0.5, [-5.6, 1.22, -0.9], [Math.PI / 2, 0, 0], 12),
    box('#fdf6d8', 0.42, 0.07, 0.04, [-5.6, 1.1, -0.64]),
    box('#1d2733', 0.16, 0.4, 0.16, [-5.6, 0.18, -0.9]),
]

// turns and moves a whole group of parts
const place = (parts, [x, z], turn, lean = 0) => parts.map(part => part.rotateZ(lean).rotateY(turn).translate(x, 0, z))

// the mail van that never finished its round
const mailVan = (snow) => [
    box('#d9d2bd', 1.9, 1.75, 2.7, [0, 1.35, -0.5]),
    box('#c8402e', 1.94, 0.34, 2.74, [0, 1.15, -0.5]),
    box('#d9d2bd', 1.8, 0.9, 1.2, [0, 0.9, 1.4]),
    box('#d9d2bd', 1.7, 0.6, 0.9, [0, 1.6, 1.15]),
    box('#1b2430', 1.5, 0.52, 0.06, [0, 1.62, 1.62], [-0.2, 0, 0]),
    box('#1b2430', 1.74, 0.4, 0.6, [0, 1.64, 1.15]),
    box('#2a2f3a', 1.94, 0.22, 4, [0, 0.42, 0.05]),
    box('#fdf6d8', 0.9, 0.5, 0.03, [0, 1.7, -1.87]),
    // back doors left open
    box('#cfc7b0', 0.06, 1.5, 0.9, [0.98, 1.35, -2.25], [0, 0.35, 0]),
    box('#cfc7b0', 0.06, 1.5, 0.9, [-0.98, 1.35, -2.25], [0, -0.7, 0]),
    box('#10141c', 1.6, 1.4, 0.05, [0, 1.3, -1.87]),
    ...[[-0.92, 1.35], [0.92, 1.35], [-0.92, -1.2], [0.92, -1.2]].map(([x, z]) => tube('#15181f', 0.4, 0.4, 0.26, [x, 0.4, z], [0, 0, Math.PI / 2], 10)),
    ...(snow ? [box('#f4fbff', 1.96, 0.16, 2.76, [0, 2.28, -0.5]), box('#f4fbff', 1.7, 0.1, 0.9, [0, 1.4, 1.5])] : []),
]

const roadblock = () => [
    ...[-0.8, 0.8].flatMap(x => [box('#6f4b2c', 0.08, 1.2, 0.08, [x, 0.55, 0.22], [0.36, 0, 0]), box('#6f4b2c', 0.08, 1.2, 0.08, [x, 0.55, -0.22], [-0.36, 0, 0])]),
    ...Array.from({ length: 6 }, (_, i) => box(i % 2 ? '#c8402e' : '#f0e6cc', 0.34, 0.3, 0.06, [-0.85 + i * 0.34, 0.98, 0])),
]

const crow = (x, y, z, turn) => place([
    ball('#14161f', 0.15, [0, 0, 0], 0), ball('#14161f', 0.1, [0, 0.14, 0.12], 0),
    cone('#3a3a40', 0.035, 0.12, [0, 0.13, 0.25], [Math.PI / 2, 0, 0], 4), box('#14161f', 0.12, 0.03, 0.26, [0, 0, -0.2], [-0.3, 0, 0]),
], [x, z], turn).map(part => part.translate(0, y, 0))

// The same story on every map: the van crashed, the letters got out, somebody tried
// to close the road.
function aftermath(rand, solid, { van, turn, snow }) {
    solid.push(...place(mailVan(snow), van, turn, 0.05), ...place(roadblock(), [-4, -17], 0.35), ...place(roadblock(), [3.9, -25.5], -0.5, 0.1), ...postBox())
    for (let i = 0; i < 44; i++) {
        // thickest near the van, thinning out along the road
        const near = i < 26
        const x = near ? van[0] - 0.8 - rand() * 5 : -5.6 + rand() * 11
        const z = near ? van[1] - 4 + rand() * 7 : -3 - rand() * 30
        solid.push(box(i % 5 ? '#f0e8d2' : '#d9b98a', 0.36, 0.02, 0.25, [x, 0.02 + rand() * 0.03, z], [0, rand() * 6, 0]))
    }
}

const roundTree = (x, z, s, leaf) => [
    tube('#6d4630', 0.13 * s, 0.2 * s, 1.5 * s, [x, 0.7 * s, z]),
    ball(leaf, 1.05 * s, [x, 2.1 * s, z]),
    ball(leaf, 0.7 * s, [x + 0.7 * s, 1.7 * s, z + 0.2]),
]

function mapleRow(rand, floor, solid, glow, pools) {
    floor.push(...road('#7d8f4a', '#77707c', '#f7dfa0'))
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
            const front = x - side * wide / 2
            if ((i + (side > 0)) % 3) {
                // nobody home: dark glass behind nailed boards
                solid.push(box('#161a26', 0.1, 0.8, 1, [front, 1.5, z - 0.8]))
                for (const [y, lean] of [[1.3, 0.12], [1.66, -0.2]]) solid.push(box('#8f6a43', 0.16, 0.18, 1.35, [front, y, z - 0.8], [lean, 0, 0]))
            } else {
                glow.push(box('#ffc45e', 0.1, 0.8, 1, [front, 1.5, z - 0.8]))
                pools.push([front - side * 1.6, z - 0.8, 2.6, '#ffb050'])
            }
            solid.push(...roundTree(side * (7.4 + rand()), z - 4.2, 0.8 + rand() * 0.5, leaves[(i + (side > 0)) % 4]))
        }
    }
    for (const side of [-1, 1]) {
        for (const [length, z] of [[7, -2.4], [38, -31]]) for (const y of [0.45, 0.75]) solid.push(box('#e6d9bd', 0.06, 0.08, length, [side * 6.1, y, z]))
        for (let i = 0; i < 40; i++) if (rand() > 0.13) solid.push(box('#e6d9bd', 0.08, 0.95, 0.24, [side * 6.1, 0.47, 1 - i * 1.3], [side * rand() * 0.16, 0, (rand() - 0.5) * 0.3]))
        for (let i = 0; i < 4; i++) {
            const z = -5 - i * 11
            solid.push(tube('#3b3f52', 0.06, 0.09, 4, [side * 5.4, 2, z]), box('#3b3f52', 0.9, 0.08, 0.1, [side * 5.05, 3.95, z]))
            // every other lamp still works
            if ((i + (side > 0)) % 2) {
                glow.push(box('#ffe6a0', 0.4, 0.12, 0.24, [side * 4.75, 3.87, z]))
                pools.push([side * 4.2, z, 4.6, '#ffb860'])
            } else solid.push(box('#23252f', 0.4, 0.12, 0.24, [side * 4.75, 3.87, z]), ...crow(side * 5.1, 4.12, z, side * 1.2))
        }
    }
    aftermath(rand, solid, { van: [6.7, -9.6], turn: -0.75 })
    for (let i = 0; i < 9; i++) solid.push(ball('#7a4a44', 9 + rand() * 6, [-52 + i * 13, -4, -72], 1))
}

const pine = (x, z, s) => [
    tube('#5b4032', 0.14 * s, 0.18 * s, 0.8 * s, [x, 0.4 * s, z]),
    cone('#2f7a6b', 1.2 * s, 1.7 * s, [x, 1.4 * s, z]),
    cone('#3a917e', 0.95 * s, 1.5 * s, [x, 2.3 * s, z]),
    cone('#f4fbff', 0.66 * s, 1.2 * s, [x, 3.2 * s, z]),
]

function pinePass(rand, floor, solid, glow, pools) {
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
        pools.push([x + inward * 3.8, z, 3.6, '#ffa648'])
    }
    aftermath(rand, solid, { van: [-6.6, -11], turn: 0.7, snow: true })
    // avalanche poles
    for (let i = 0; i < 10; i++) for (const side of [-1, 1]) solid.push(tube('#e8503a', 0.07, 0.07, 1.5, [side * 5, 0.75, -2 - i * 5]), tube('#ffffff', 0.075, 0.075, 0.3, [side * 5, 1.1, -2 - i * 5]))
    for (let i = 0; i < 7; i++) {
        const h = 24 + rand() * 14
        const x = -60 + i * 20
        solid.push(cone('#7fa3bd', 15, h, [x, h / 2 - 3, -78], [0, rand(), 0], 5), cone('#f8fdff', 5.6, h * 0.37, [x, h * 0.82 - 3, -77.6], [0, rand(), 0], 5))
    }
}

function nightFair(rand, floor, solid, glow, pools) {
    floor.push(...road('#3f5f60', '#6b6678', '#f2c8d8'))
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
                pools.push([x - side * 2.4, z, 4, '#ffb35c'])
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
    aftermath(rand, solid, { van: [6.9, -8.4], turn: -2.2 })
    // strings of bulbs over the road
    for (let i = 0; i < 5; i++) {
        const z = -5 - i * 8.5
        pools.push([-2.5, z, 4, '#ff8a6a'], [2.6, z, 4, '#ff9ec4'])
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
// light: sky tint, ground tint, strength. sun: colour, strength, direction. key: the
// soft light on the characters' near side. disc: the sun or moon you see.
export const MAPS = {
    maple: {
        build: mapleRow, sky: ['#d9764e', '#2c3666'], light: ['#b9b0cc', '#7a6260', 2.1], sun: ['#ff9d5c', 3.4, [-10, 9, -7]], key: ['#ffd9b8', 2.4],
        disc: { color: '#ffd9a0', at: [-20, 9, -80], size: 0.055 }, clouds: { color: '#8a4a5c', from: 0.46 }, fog: [20, 74],
        weather: { colors: ['#e07a2c', '#c4482f', '#e0a03a'], fall: 0.7, size: 0.2, leaf: 1, glow: 1 },
    },
    pass: {
        build: pinePass, sky: ['#9fb9d2', '#23406f'], light: ['#a8c4ea', '#7488a8', 1.9], sun: ['#ffd8ae', 2.4, [10, 11, -7]], key: ['#e6efff', 1.9],
        disc: { color: '#fff0d0', at: [26, 17, -80], size: 0.04 }, clouds: { color: '#d3deec', from: 0.46 }, fog: [16, 66],
        weather: { colors: ['#ffffff', '#ffffff', '#e4f2fb'], fall: 0.9, size: 0.13, leaf: 0, glow: 1.2 },
    },
    fair: {
        build: nightFair, sky: ['#6a3f82', '#11153a'], light: ['#aaa6cc', '#6a5c80', 2.3], sun: ['#b8b4ff', 2.2, [-9, 12, -6]], key: ['#e4d2ff', 2.4],
        disc: { color: '#f4ecff', at: [-26, 21, -80], size: 0.05 }, clouds: { color: '#53307a', from: 0.5 }, stars: 1.6, fog: [22, 76],
        weather: { colors: ['#ffd98a', '#ff9ec4', '#8ff0e4'], fall: -0.35, size: 0.1, leaf: 0, glow: 1.6 },
    },
}

export function buildMap(name) {
    const map = MAPS[name]
    const rand = seeded(name.length * 977 + 11)
    const [floorParts, solid, glow, pools] = [[], [], [], []]
    map.build(rand, floorParts, solid, glow, pools)
    const floor = merge(floorParts)
    const { texture, strength } = bakeGround([...solid, ...barricade(0)], floor, map, pools, rand)
    return {
        floor, light: texture, strength,
        solid: bakeScenery(merge(solid), map),
        glow: merge(glow),
        barricades: [0, 1, 2].map(damage => bakeScenery(merge(barricade(damage)), map)),
    }
}
