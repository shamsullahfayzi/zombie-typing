// Original cast. Each limb is one merged mesh that turns around its joint, so
// animation is just a few rotations. Models face +z; hanging arms point to -y.
import * as THREE from 'three'
import { ball, box, cone, merge, solidMaterial, tube } from './shapes'

const INK = '#1d2733'

const HEROES = {
    // courier: yellow helmet, teal jacket, satchel, pneumatic stamp gun
    juno: () => ({
        body: { at: [0, 0.82, 0], parts: [
            box('#12908e', 0.56, 0.62, 0.34, [0, 0.33, 0]),
            box('#ffc928', 0.58, 0.09, 0.36, [0, 0.3, 0]),
            box(INK, 0.5, 0.12, 0.32, [0, 0, 0]),
            box('#a4512b', 0.44, 0.36, 0.18, [-0.1, 0.12, -0.27], [0, 0, 0.1]),
            box('#7c3a1d', 0.46, 0.12, 0.2, [-0.1, 0.25, -0.28], [0, 0, 0.1]),
            box('#7c3a1d', 0.09, 0.8, 0.37, [0, 0.33, 0], [0, 0, 0.7]),
        ] },
        head: { at: [0, 1.48, 0], parts: [
            tube('#8d5a3b', 0.1, 0.1, 0.14, [0, 0.02, 0]),
            ball('#8d5a3b', 0.27, [0, 0.28, 0.01]),
            box(INK, 0.07, 0.08, 0.04, [-0.1, 0.28, 0.25]),
            box(INK, 0.07, 0.08, 0.04, [0.1, 0.28, 0.25]),
            box('#6d412a', 0.14, 0.03, 0.04, [0, 0.16, 0.24]),
            tube('#ffc928', 0.17, 0.31, 0.24, [0, 0.47, -0.02], [], 8),
            box('#ffc928', 0.5, 0.05, 0.2, [0, 0.38, 0.26]),
            box('#e8503a', 0.1, 0.27, 0.5, [0, 0.49, -0.02]),
            box('#3b2118', 0.13, 0.55, 0.13, [0, 0.05, -0.27], [0.25, 0, 0]),
            box('#e8503a', 0.16, 0.07, 0.16, [0, -0.17, -0.33], [0.25, 0, 0]),
        ] },
        armR: { at: [0.37, 1.38, 0], parts: [
            box('#12908e', 0.17, 0.45, 0.18, [0, -0.17, 0]),
            box('#8d5a3b', 0.14, 0.2, 0.15, [0, -0.47, 0]),
            box('#e8503a', 0.2, 0.52, 0.24, [0, -0.72, 0.03]),
            tube('#f3f0e6', 0.13, 0.13, 0.36, [0, -0.66, 0.22]),
            tube(INK, 0.09, 0.13, 0.3, [0, -1.08, 0.03]),
        ] },
        armL: { at: [-0.37, 1.38, 0], parts: [
            box('#12908e', 0.17, 0.45, 0.18, [0, -0.17, 0]),
            box('#8d5a3b', 0.14, 0.24, 0.15, [0, -0.49, 0]),
        ] },
        legR: { at: [0.15, 0.8, 0], parts: [box('#2c3f63', 0.2, 0.62, 0.22, [0, -0.31, 0]), box('#e8503a', 0.23, 0.18, 0.36, [0, -0.7, 0.06])] },
        legL: { at: [-0.15, 0.8, 0], parts: [box('#2c3f63', 0.2, 0.62, 0.22, [0, -0.31, 0]), box('#e8503a', 0.23, 0.18, 0.36, [0, -0.7, 0.06])] },
        muzzle: [0, -1.25, 0.03],
    }),
    // retired mail sorter: letterbox mouth, one lens, dish antenna, tube cannon
    otto: () => ({
        body: { at: [0, 0.62, 0], parts: [
            box('#3a6fd8', 0.92, 0.86, 0.62, [0, 0.45, 0]),
            box('#2a52a6', 0.96, 0.14, 0.66, [0, 0.06, 0]),
            box('#f3f0e6', 0.62, 0.34, 0.05, [0, 0.6, 0.31]),
            box(INK, 0.46, 0.07, 0.07, [0, 0.66, 0.32]),
            box('#ffc928', 0.12, 0.08, 0.05, [-0.2, 0.27, 0.32]),
            box('#e8503a', 0.12, 0.08, 0.05, [0, 0.27, 0.32]),
            box('#4fc48a', 0.12, 0.08, 0.05, [0.2, 0.27, 0.32]),
            box('#ffc928', 0.7, 0.5, 0.2, [0, 0.45, -0.38]),
            tube(INK, 0.06, 0.06, 0.56, [0.22, 0.62, -0.5]),
        ] },
        head: { at: [0, 1.5, 0], parts: [
            tube(INK, 0.13, 0.13, 0.14, [0, 0.03, 0]),
            box('#f3f0e6', 0.62, 0.42, 0.48, [0, 0.3, 0]),
            box('#ffc928', 0.66, 0.08, 0.52, [0, 0.53, 0]),
            tube(INK, 0.17, 0.17, 0.1, [0, 0.3, 0.26], [Math.PI / 2, 0, 0], 10),
            tube('#59e0ff', 0.11, 0.11, 0.05, [0, 0.3, 0.32], [Math.PI / 2, 0, 0], 10),
            tube(INK, 0.02, 0.02, 0.34, [0.22, 0.72, 0]),
            ball('#e8503a', 0.07, [0.22, 0.92, 0], 0),
        ] },
        armR: { at: [0.56, 1.32, 0], parts: [
            ball('#ffc928', 0.17, [0, 0, 0]),
            box('#2a52a6', 0.2, 0.42, 0.2, [0, -0.3, 0]),
            tube('#f3f0e6', 0.2, 0.17, 0.5, [0, -0.72, 0], [], 8),
            tube('#59e0ff', 0.21, 0.21, 0.08, [0, -0.72, 0], [], 8),
            tube(INK, 0.12, 0.2, 0.2, [0, -1.05, 0], [], 8),
        ] },
        armL: { at: [-0.56, 1.32, 0], parts: [
            ball('#ffc928', 0.17, [0, 0, 0]),
            box('#2a52a6', 0.2, 0.42, 0.2, [0, -0.3, 0]),
            box(INK, 0.08, 0.24, 0.16, [-0.09, -0.6, 0]),
            box(INK, 0.08, 0.24, 0.16, [0.09, -0.6, 0]),
        ] },
        legR: { at: [0.24, 0.6, 0], parts: [tube(INK, 0.09, 0.09, 0.4, [0, -0.2, 0]), box('#ffc928', 0.32, 0.2, 0.46, [0, -0.49, 0.05])] },
        legL: { at: [-0.24, 0.6, 0], parts: [tube(INK, 0.09, 0.09, 0.4, [0, -0.2, 0]), box('#ffc928', 0.32, 0.2, 0.46, [0, -0.49, 0.05])] },
        muzzle: [0, -1.18, 0],
    }),
}

// The dead have been in the ground a while: seedlings and flowers grow on them.
const sprout = (y) => [
    tube('#3f8f3a', 0.02, 0.03, 0.22, [0.04, y + 0.1, 0]),
    cone('#6ecb4f', 0.09, 0.22, [-0.05, y + 0.22, 0], [0, 0, 0.9], 4),
    cone('#6ecb4f', 0.09, 0.22, [0.14, y + 0.24, 0], [0, 0, -0.9], 4),
]
const eyes = (y, z, gap = 0.1) => [
    ball('#fdf6d8', 0.075, [-gap, y, z], 0),
    ball('#fdf6d8', 0.055, [gap, y - 0.02, z], 0),
    box(INK, 0.035, 0.035, 0.03, [-gap, y, z + 0.07]),
    box(INK, 0.03, 0.03, 0.03, [gap, y - 0.02, z + 0.05]),
]

const ZOMBIES = {
    walker: () => ({
        body: { at: [0, 0.8, 0], parts: [
            box('#d9784a', 0.56, 0.6, 0.32, [0, 0.32, 0]),
            box('#86ad72', 0.2, 0.2, 0.34, [0.14, 0.2, 0]),
            box('#6b4a3a', 0.54, 0.14, 0.33, [0, 0, 0]),
            box('#b85d36', 0.12, 0.5, 0.34, [-0.16, 0.34, 0]),
        ] },
        head: { at: [0, 1.45, 0.06], parts: [
            box('#86ad72', 0.44, 0.44, 0.42, [0, 0.24, 0]),
            box('#6c9159', 0.46, 0.12, 0.44, [0, 0.42, -0.02]),
            box('#5c2f2f', 0.24, 0.1, 0.04, [0.02, 0.09, 0.2]),
            box('#fdf6d8', 0.06, 0.05, 0.05, [-0.04, 0.12, 0.21]),
            ...eyes(0.28, 0.2), ...sprout(0.46),
        ] },
        armR: { at: [0.36, 1.34, 0], parts: [box('#d9784a', 0.17, 0.3, 0.17, [0, -0.12, 0]), box('#86ad72', 0.14, 0.42, 0.14, [0, -0.42, 0]), box('#6c9159', 0.18, 0.14, 0.1, [0, -0.67, 0])] },
        armL: { at: [-0.36, 1.34, 0], parts: [box('#d9784a', 0.17, 0.2, 0.17, [0, -0.08, 0]), box('#86ad72', 0.14, 0.5, 0.14, [0, -0.38, 0]), box('#6c9159', 0.18, 0.14, 0.1, [0, -0.67, 0])] },
        legR: { at: [0.15, 0.78, 0], parts: [box('#4d5a78', 0.21, 0.6, 0.22, [0, -0.3, 0]), box('#3b2c28', 0.22, 0.16, 0.36, [0, -0.7, 0.06])] },
        legL: { at: [-0.15, 0.78, 0], parts: [box('#4d5a78', 0.21, 0.4, 0.22, [0, -0.2, 0]), box('#86ad72', 0.16, 0.36, 0.17, [0, -0.52, 0]), box('#6c9159', 0.18, 0.1, 0.3, [0, -0.73, 0.06])] },
    }),
    // lean and tilted forward, headband, one lost sleeve
    runner: () => ({
        body: { at: [0, 0.82, 0], parts: [
            box('#e94f7c', 0.42, 0.56, 0.26, [0, 0.28, 0.06], [0.25, 0, 0]),
            box('#fdf6d8', 0.44, 0.08, 0.28, [0, 0.3, 0.07], [0.25, 0, 0]),
            box('#2b3350', 0.42, 0.16, 0.28, [0, 0, 0]),
        ] },
        head: { at: [0, 1.36, 0.2], parts: [
            box('#a3b85c', 0.34, 0.4, 0.36, [0, 0.2, 0]),
            box('#fdf6d8', 0.37, 0.09, 0.39, [0, 0.33, 0]),
            cone('#e94f7c', 0.1, 0.3, [0.02, 0.5, -0.02], [-0.5, 0, 0], 4),
            cone('#e94f7c', 0.1, 0.3, [0.02, 0.44, -0.17], [-1.1, 0, 0], 4),
            box('#5c2f2f', 0.18, 0.12, 0.04, [0, 0.06, 0.17]),
            ...eyes(0.2, 0.17, 0.08),
        ] },
        armR: { at: [0.28, 1.26, 0.12], parts: [box('#a3b85c', 0.11, 0.62, 0.12, [0, -0.28, 0]), box('#899c49', 0.14, 0.13, 0.09, [0, -0.62, 0])] },
        armL: { at: [-0.28, 1.26, 0.12], parts: [box('#e94f7c', 0.14, 0.24, 0.15, [0, -0.1, 0]), box('#a3b85c', 0.11, 0.42, 0.12, [0, -0.38, 0]), box('#899c49', 0.14, 0.13, 0.09, [0, -0.62, 0])] },
        legR: { at: [0.12, 0.82, 0], parts: [box('#a3b85c', 0.14, 0.66, 0.15, [0, -0.36, 0]), box('#fdf6d8', 0.17, 0.14, 0.34, [0, -0.74, 0.06])] },
        legL: { at: [-0.12, 0.82, 0], parts: [box('#a3b85c', 0.14, 0.66, 0.15, [0, -0.36, 0]), box('#fdf6d8', 0.17, 0.14, 0.34, [0, -0.74, 0.06])] },
    }),
    // road worker the size of a van, still wearing the sign he was holding
    brute: () => ({
        body: { at: [0, 0.95, 0], parts: [
            box('#5f8f86', 1.3, 1.05, 0.8, [0, 0.62, 0]),
            box('#ff8a1f', 1.34, 0.72, 0.84, [0, 0.72, 0]),
            box('#fdf0a8', 1.37, 0.12, 0.87, [0, 0.62, 0]),
            box('#5f8f86', 0.34, 0.8, 0.86, [0, 0.72, 0.01]),
            box('#3c4a5e', 1.1, 0.3, 0.72, [0, 0, 0]),
            tube('#8b929c', 0.05, 0.05, 1.9, [-0.35, 1.2, -0.5], [0, 0, 0.35]),
            box('#ffc928', 0.72, 0.72, 0.06, [-0.72, 2.05, -0.5], [0, 0, 0.35 + Math.PI / 4]),
            box(INK, 0.3, 0.12, 0.08, [-0.72, 2.05, -0.5], [0, 0, 0.35]),
            ...sprout(1.12),
        ] },
        head: { at: [0.1, 2.02, 0.26], parts: [
            box('#5f8f86', 0.46, 0.4, 0.44, [0, 0.14, 0]),
            tube('#fdf0a8', 0.2, 0.3, 0.2, [0, 0.42, 0], [], 8),
            box('#fdf0a8', 0.62, 0.05, 0.64, [0, 0.33, 0.03]),
            box('#3b2630', 0.32, 0.12, 0.05, [0, 0.02, 0.21]),
            box('#fdf6d8', 0.07, 0.12, 0.06, [-0.11, 0.07, 0.23]),
            box('#fdf6d8', 0.07, 0.12, 0.06, [0.11, 0.07, 0.23]),
            ...eyes(0.2, 0.22, 0.12),
        ] },
        armR: { at: [0.82, 1.9, 0], parts: [box('#5f8f86', 0.38, 0.9, 0.4, [0, -0.35, 0]), box('#4b746c', 0.48, 0.5, 0.5, [0, -0.98, 0])] },
        armL: { at: [-0.82, 1.9, 0], parts: [box('#5f8f86', 0.38, 0.9, 0.4, [0, -0.35, 0]), box('#4b746c', 0.48, 0.5, 0.5, [0, -0.98, 0])] },
        legR: { at: [0.32, 0.9, 0], parts: [box('#3c4a5e', 0.42, 0.7, 0.44, [0, -0.35, 0]), box('#3b2c28', 0.46, 0.22, 0.62, [0, -0.79, 0.07])] },
        legL: { at: [-0.32, 0.9, 0], parts: [box('#3c4a5e', 0.42, 0.7, 0.44, [0, -0.35, 0]), box('#3b2c28', 0.46, 0.22, 0.62, [0, -0.79, 0.07])] },
    }),
}

export const HEIGHT = { walker: 2.35, runner: 2.15, brute: 3.0 }

// low graphics: a flat disc instead of a real shadow
const shadowGeometry = new THREE.CircleGeometry(0.62, 14).rotateX(-Math.PI / 2)
const shadowMaterial = new THREE.MeshBasicMaterial({ color: 0x0b1220, transparent: true, opacity: 0.3, depthWrite: false })

const cache = new Map()
function model(kind) {
    if (!cache.has(kind)) {
        const { muzzle, ...limbs } = (HEROES[kind] ?? ZOMBIES[kind])()
        cache.set(kind, {
            muzzle,
            limbs: Object.entries(limbs).map(([name, { at, parts }]) => ({ name, at, geometry: merge(parts) })),
        })
    }
    return cache.get(kind)
}

export function createRig(kind) {
    const { limbs, muzzle } = model(kind)
    const rig = { kind, group: new THREE.Group(), limbs: [], muzzle }
    const shadow = new THREE.Mesh(shadowGeometry, shadowMaterial)
    shadow.name = 'blob'
    shadow.position.y = 0.03
    shadow.scale.setScalar(kind === 'brute' ? 1.8 : 1)
    rig.group.add(shadow)
    for (const { name, at, geometry } of limbs) {
        const mesh = new THREE.Mesh(geometry, solidMaterial)
        mesh.position.set(...at)
        rig[name] = mesh
        rig.limbs.push(mesh)
        rig.group.add(mesh)
    }
    return rig
}
