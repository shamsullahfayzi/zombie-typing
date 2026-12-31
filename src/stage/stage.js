// The one 3D scene behind every screen. React never renders into it: screens call
// the few methods returned here, and game rules stay in horde.js.
import * as THREE from 'three'
import { DANGER_X, REACH_X } from '../horde'
import { QUALITY, createGovernor } from '../quality'
import { box, figureMaterial, flashMaterial, floorMaterial, glowMaterial, merge, sceneryMaterial, setGrain } from './shapes'
import { MAPS, buildMap } from './maps'
import { mistStrip, softSpot } from './bake'
import { HEIGHT, createRig, everyZombie, shadowGeometry, shadowMaterial } from './rigs'
import { createSky, skyGeometry } from './sky'
import { createParticles } from './particles'

const FAR_Z = -25
const LINE_Z = -2 // where zombies reach the barricade
const HERO_SPOT = [-2.3, 0, 1.1]
const MAX_BITS = QUALITY.high.bits
const MAX_SHADOWS = 48 // more figures than ever fit on the road
const SHOTS = 6 // tracers in flight; each lives a tenth of a second

const zOf = (x) => FAR_Z + (x / REACH_X) * (LINE_Z - FAR_Z)
const DANGER_Z = zOf(DANGER_X)
const rand = (spread) => (Math.random() - 0.5) * spread
const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)')

const VIEWS = {
    heroes: { eye: [0, 1.9, 8.6], look: [0, 1.25, 0] },
    map: { eye: [-4.5, 5.6, 9], look: [2.5, 1.2, -9] },
    play: { eye: [0, 5.2, 7.8], look: [0, 0.9, -8] },
    scores: { eye: [0, 9, 9], look: [0, 3, -14] },
}

const TITLE = {
    D: '11110 10001 10001 10001 11110', E: '11111 10000 11110 10000 11111', A: '01110 10001 11111 10001 10001',
    L: '10000 10000 10000 10000 11111', T: '11111 00100 00100 00100 00100', R: '11110 10001 11110 10010 10001',
    S: '01111 10000 01110 00001 11110',
}

function titleGeometry() {
    const cubes = []
    ;['DEAD', 'LETTERS'].forEach((word, line) => [...word].forEach((letter, i) => {
        TITLE[letter].split(' ').forEach((row, r) => [...row].forEach((on, c) => {
            if (on === '1') cubes.push(box(line ? '#d8442f' : '#f0e6cc', 0.98, 0.98, 1.4, [i * 6 + c - word.length * 3 + 1, 6 - line * 6.4 - r, 0]))
        }))
    }))
    return merge(cubes).scale(0.22, 0.22, 0.22)
}

const glowing = (options) => new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, ...options })

export function createStage(canvas) {
    // smooth edges are free on any graphics chip, but not when the processor has to draw
    const probe = document.createElement('canvas').getContext('webgl2', { failIfMajorPerformanceCaveat: true })
    probe?.getExtension('WEBGL_lose_context')?.loseContext()
    const renderer = new THREE.WebGLRenderer({ canvas, antialias: probe !== null, powerPreference: 'high-performance' })
    renderer.toneMapping = THREE.NeutralToneMapping
    renderer.debug.checkShaderErrors = import.meta.env.DEV // asking for errors makes the browser wait
    const scene = new THREE.Scene()
    scene.fog = new THREE.Fog(0xffffff, 20, 74)
    const camera = new THREE.PerspectiveCamera(48, 1, 0.3, 140)
    // these light the characters only: the scenery brings its own (bake.js)
    const hemi = new THREE.HemisphereLight()
    const sun = new THREE.DirectionalLight()
    const key = new THREE.DirectionalLight()
    key.position.set(-3, 6, 10)
    scene.add(hemi, sun, key)

    const still = (geometry, material) => {
        const mesh = new THREE.Mesh(geometry, material)
        mesh.matrixAutoUpdate = false
        scene.add(mesh)
        return mesh
    }
    const floor = still(new THREE.BufferGeometry(), floorMaterial)
    const land = still(new THREE.BufferGeometry(), sceneryMaterial)
    const lights = still(new THREE.BufferGeometry(), glowMaterial)
    const wall = still(new THREE.BufferGeometry(), sceneryMaterial)
    const skyMaterial = new THREE.MeshBasicMaterial({ side: THREE.BackSide, fog: false, depthWrite: false, toneMapped: false })
    const sky = still(skyGeometry(), skyMaterial)
    sky.renderOrder = -3
    const spot = softSpot()
    const disc = new THREE.Mesh(new THREE.CircleGeometry(1, 40), glowing({ fog: false, toneMapped: false }))
    const halo = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), glowing({ map: spot, fog: false, opacity: 0.6, toneMapped: false }))
    disc.renderOrder = -1
    halo.renderOrder = -2
    scene.add(disc, halo)

    // painted mist between the layers of the scene; the far strip is on every preset
    // because it is what lifts the zombies off the houses behind them
    const mistTexture = mistStrip()
    const mist = [[-31, 7, 0.55], [-15, 4.5, 0.22], [-23, 5.5, 0.32], [-7, 3.4, 0.14]].map(([z, height, opacity], i) => {
        const map = mistTexture.clone()
        map.repeat.x = 2
        const card = new THREE.Mesh(new THREE.PlaneGeometry(70, height), glowing({ map, opacity, fog: false }))
        card.position.set(0, height * 0.32, z)
        card.userData.speed = 0.006 + i * 0.003
        scene.add(card)
        return card
    })
    const rays = [-0.5, -0.22, 0.12].map((lean, i) => {
        const ray = new THREE.Mesh(new THREE.PlaneGeometry(3 + i, 40), glowing({ map: spot, opacity: 0.12, fog: false, blending: THREE.AdditiveBlending }))
        ray.userData.lean = lean
        scene.add(ray)
        return ray
    })

    const title = new THREE.Mesh(titleGeometry(), figureMaterial)
    title.position.set(0, 4.55, -6)
    const particles = createParticles()
    scene.add(title, particles.group)

    const heroes = { juno: createRig('juno'), otto: createRig('otto') }
    Object.values(heroes).forEach(rig => scene.add(rig.group))

    // one instanced mesh holds every flying scrap: torn paper, mostly
    const bits = new THREE.InstancedMesh(new THREE.BoxGeometry(0.17, 0.03, 0.12), new THREE.MeshBasicMaterial(), MAX_BITS)
    bits.frustumCulled = false
    const bitState = Array.from({ length: MAX_BITS }, () => ({ life: 0, p: new THREE.Vector3(), v: new THREE.Vector3() }))
    let nextBit = 0
    let liveBits = false
    const dummy = new THREE.Object3D()
    const color = new THREE.Color()
    for (let i = 0; i < MAX_BITS; i++) bits.setColorAt(i, color)
    scene.add(bits)

    // the spots under everybody's feet, one draw call for all of them
    const shadows = new THREE.InstancedMesh(shadowGeometry, shadowMaterial, MAX_SHADOWS)
    shadows.frustumCulled = false
    scene.add(shadows)

    const shotGeometry = new THREE.BoxGeometry(0.07, 0.07, 1.7)
    const shotMaterials = { juno: new THREE.MeshBasicMaterial({ color: 0xffe9a0 }), otto: new THREE.MeshBasicMaterial({ color: 0x7ff0ff }) }
    const shots = Array.from({ length: SHOTS }, () => {
        const mesh = new THREE.Mesh(shotGeometry, shotMaterials.juno)
        mesh.visible = false
        scene.add(mesh)
        return { mesh, from: new THREE.Vector3(), to: new THREE.Vector3(), age: 1 }
    })
    let nextShot = 0

    const muzzle = new THREE.Mesh(merge([0, 1, 2].map(i => box('#ffffff', 0.13, 0.95, 0.03, [0, 0, 0], [0, 0, i * Math.PI / 3]))), glowing({ color: 0xffdf80 }))
    muzzle.visible = false
    const flat = (inner, tint, sides) => new THREE.Mesh(new THREE.RingGeometry(inner, 1, sides).rotateX(-Math.PI / 2), glowing({ color: tint, fog: false }))
    const ring = flat(0.86, 0xffd84a, 40)
    ring.visible = false
    // brackets on the ground around the locked zombie
    const reticle = new THREE.Mesh(
        merge([0, 1, 2, 3].map(i => box('#ffc928', 0.5, 0.03, 0.12, [0, 0, 0.95]).rotateY(i * Math.PI / 2 + Math.PI / 4))),
        new THREE.MeshBasicMaterial({ vertexColors: true, fog: false }),
    )
    reticle.visible = false
    scene.add(muzzle, ring, reticle)

    const zombies = new Map() // id -> rig
    let leaving = [] // dying or attacking; the game has already forgotten them
    let barricades = []
    let view = 'heroes'
    let hero = 'juno'
    let mapName = null
    let mood = 'idle' // idle | won | lost
    let frozen = false
    let dirty = true // something changed while frozen, draw one more frame
    let dust = '#ffffff'
    let onTick = null
    let time = 0
    let shake = 0
    let kick = 0
    let muzzleAge = 1
    let ringAge = 1
    let aim = Math.PI
    let targetId = null
    const eye = new THREE.Vector3(...VIEWS.heroes.eye)
    const look = new THREE.Vector3(...VIEWS.heroes.look)
    const goal = new THREE.Vector3()
    const from = new THREE.Vector3()
    const to = new THREE.Vector3()
    const point = new THREE.Vector3()

    let q = QUALITY.low
    let scale = 1
    let governor = null
    let onReduced = null
    let size = [1, 1]

    const resize = () => {
        const [w, h] = size = [window.innerWidth, window.innerHeight]
        renderer.setPixelRatio(Math.min(window.devicePixelRatio, q.ratio, Math.sqrt(q.pixels / (w * h))) * scale)
        renderer.setSize(w, h, false)
        camera.aspect = w / h
        // keep the whole road in view on narrow windows
        camera.fov = Math.min(80, camera.aspect > 1.5 ? 48 : 2 * Math.atan(Math.tan(0.4189) * 1.5 / camera.aspect) * 57.3)
        camera.updateProjectionMatrix()
        dirty = true
    }
    window.addEventListener('resize', resize)

    function applyQuality(name, nextScale = 1) {
        const grain = q.grain
        q = QUALITY[name]
        scale = nextScale
        if (q.grain !== grain) {
            setGrain(q.grain)
            if (mapName) warmUp()
        }
        mist.forEach((card, i) => { card.visible = i < q.fog })
        rays.forEach(ray => { ray.visible = q.rays })
        particles.setLimits(q.drift, q.puffs)
        nextBit = 0
        bitState.forEach(bit => { bit.life = 0 })
        bits.count = q.bits
        canvas.dataset.quality = name
        resize()
    }

    function burst(at, count, colors, power) {
        for (let i = 0; i < Math.min(count, q.bits); i++) {
            const bit = bitState[nextBit]
            bit.life = 0.45 + Math.random() * 0.4
            bit.p.copy(at)
            bit.v.set(rand(power), power * (0.3 + Math.random() * 0.6), rand(power))
            bits.setColorAt(nextBit, color.set(colors[i % colors.length]))
            nextBit = (nextBit + 1) % q.bits
        }
        bits.instanceColor.needsUpdate = true
        liveBits = true
    }

    const middle = (rig, out) => out.copy(rig.group.position).setY(HEIGHT[rig.kind] * 0.55)
    const paint = (rig, material) => rig.limbs.forEach(limb => { limb.material = material })

    function animateHero(rig, dt) {
        const active = rig === heroes[hero]
        const s = Math.sin(time * 2.2 + (active ? 0 : 1.5))
        rig.head.rotation.set(0, 0, 0)
        rig.armR.rotation.set(0, 0, 0)
        rig.armL.rotation.set(0, 0, 0)
        rig.group.rotation.set(0, 0, 0)
        if (view === 'play') {
            rig.group.visible = active
            rig.group.position.set(...HERO_SPOT)
            if (mood === 'lost') {
                rig.group.rotation.set(-1.45, Math.PI, 0)
                rig.group.position.y = 0.3
                return
            }
            if (mood === 'won') {
                rig.group.rotation.y = Math.sin(time * 1.5) * 0.4
                rig.group.position.y = Math.abs(Math.sin(time * 6)) * 0.45
                rig.armR.rotation.x = rig.armL.rotation.x = -2.9
                return
            }
            rig.group.rotation.y += aim
            rig.group.position.x -= Math.sin(aim) * kick * 0.22
            rig.group.position.z -= Math.cos(aim) * kick * 0.22
            rig.armR.rotation.x = -1.5 - kick * 0.45
            rig.armL.rotation.set(-1.35, 0, 0.55)
            rig.head.rotation.x = 0.05 + s * 0.02
            rig.body.rotation.x = kick * -0.12
            return
        }
        // menu: the chosen hero steps forward and gets ready, the other waits
        rig.group.visible = view === 'heroes' || active
        const side = rig === heroes.juno ? -1 : 1
        const menu = view === 'heroes'
        const targetZ = menu ? (active ? 2.1 : 0.5) : HERO_SPOT[2]
        rig.group.position.x = menu ? side * 1.75 : HERO_SPOT[0]
        rig.group.position.z += (targetZ - rig.group.position.z) * Math.min(1, dt * 8)
        rig.group.position.y = active && menu ? Math.abs(s) * 0.04 : 0
        rig.group.rotation.y = menu ? -side * 0.35 : 2.6
        rig.body.rotation.x = 0
        rig.armR.rotation.x = active ? -1.1 + s * 0.05 : -0.1
        rig.armL.rotation.z = -0.12 - s * 0.04
        rig.head.rotation.set(0, s * 0.12, active ? 0 : 0.08)
    }

    // The game sets rig.home; everything here is a cosmetic offset from it. Steps follow
    // the ground covered, so feet do not slide when a wave speeds up.
    function animateZombie(rig, dt) {
        const { kind, id, phase, group, home } = rig
        const brute = kind === 'brute'
        const runner = kind === 'runner'
        const style = id % 4 // 0 shuffle, 1 limp, 2 sway, 3 lurch
        const s = Math.sin(home.z * (runner ? 2.9 : brute ? 2.6 : 3.6) + phase)
        const foot = Math.sign(s)
        if (foot !== rig.foot && home.z > -20) {
            // each step kicks up a little dust
            particles.puff(point.copy(home).setY(0.1), brute ? 3 : 1, dust, { size: brute ? 0.8 : 0.45, speed: 0.5, rise: 0.3 })
            rig.foot = foot
        }
        rig.hit = Math.max(0, rig.hit - dt * 6)
        if (rig.flash > 0 && (rig.flash -= dt) <= 0) paint(rig, figureMaterial)
        const stagger = rig.hit * (brute ? 0.4 : 1)
        const near = Math.max(0, Math.min(1, (home.z - DANGER_Z) / 3)) // arms come up at the end

        const stride = runner ? 0.95 : 0.55
        const limp = style === 1 && !brute && !runner
        rig.legR.rotation.x = s * stride
        rig.legL.rotation.x = -s * stride * (limp ? 0.25 : 1)
        group.position.set(home.x, Math.abs(s) * (brute ? 0.09 : 0.05), home.z - stagger * 0.22)
        const roll = brute ? 0.05 : style === 2 ? 0.16 : 0.07
        group.rotation.set((style === 3 ? 0.12 : 0.04) - stagger * 0.28, rig.side * stagger * 0.45, s * roll + (limp ? 0.09 : 0))
        rig.head.rotation.set(-stagger * 0.5, Math.sin(time * 1.3 + phase) * 0.25 + rig.side * stagger * 0.5, s * 0.12 + (style === 2 ? 0.3 : 0))
        const reach = brute ? -0.5 - near * 1.6 : -1.2 - near * 0.5
        rig.armR.rotation.x = runner ? -s * 1.2 - 0.5 - near : reach + s * 0.2 + stagger * 0.5
        rig.armL.rotation.x = runner ? s * 1.2 - 0.5 - near : (style === 1 && !near ? -0.2 : reach) - s * 0.25 + stagger * 0.7
    }

    // Kills and attacks finish here, long after the rules have moved on.
    function animateLeaving(rig, dt) {
        rig.age += dt
        const { group, age } = rig
        if (rig.flash > 0 && (rig.flash -= dt) <= 0) paint(rig, figureMaterial)
        let length = 0.8
        if (rig.exit === 'attack') {
            // up, down on the barricade, then over the edge of the picture
            const slam = Math.min(1, age / 0.2)
            const fall = Math.max(0, age - 0.3) / 0.35
            rig.armR.rotation.x = rig.armL.rotation.x = -2.7 + slam * slam * 2
            group.rotation.x = 0.15 + slam * 0.35
            group.position.set(rig.home.x, -fall * fall * 2.6, rig.home.z + slam * 0.5)
            length = 0.65
        } else if (rig.exit === 'topple') {
            const fall = Math.min(1, age / 0.32)
            group.rotation.set(-fall * fall * 1.5, rig.side * 0.4 * fall, 0)
            group.position.y = Math.max(0, 0.25 * fall - Math.max(0, age - 0.45) * 3)
            if (age > 0.45) group.position.y -= (age - 0.45) * 1.4
            rig.armR.rotation.x = rig.armL.rotation.x = -2.6 * fall
        } else if (rig.exit === 'crumple') {
            const fall = Math.min(1, age / 0.3)
            group.scale.set(1 + fall * 0.25, 1 - fall * 0.82, 1 + fall * 0.25)
            group.rotation.z = rig.side * fall * 0.35
            if (age > 0.45) group.position.y -= dt * 1.6
        } else {
            // limbs fly apart, drop to the ground and shrink away
            length = 1.1
            rig.limbs.forEach((limb, i) => {
                const v = rig.velocity[i]
                v.y -= 13 * dt
                limb.position.addScaledVector(v, dt)
                if (limb.position.y < 0.15) { limb.position.y = 0.15; v.set(v.x * 0.5, -v.y * 0.3, v.z * 0.5) }
                limb.rotation.x += v.z * dt * 3
                limb.rotation.z += v.x * dt * 3
                limb.scale.setScalar(Math.max(0.001, Math.min(1, (1.1 - age) * 3)))
            })
        }
        if (age > length) scene.remove(group)
        return age <= length
    }

    function updateBits(dt) {
        bits.visible = liveBits
        if (!liveBits) return
        liveBits = false
        for (let i = 0; i < q.bits; i++) {
            const bit = bitState[i]
            bit.life = Math.max(0, bit.life - dt)
            if (bit.life > 0) {
                liveBits = true
                bit.v.y -= 9 * dt
                bit.p.addScaledVector(bit.v, dt)
                if (bit.p.y < 0.05) bit.p.y = 0.05
            }
            dummy.position.copy(bit.p)
            dummy.rotation.set(bit.p.x * 4, bit.p.y * 5, 0)
            dummy.scale.setScalar(Math.min(1, bit.life * 4))
            dummy.updateMatrix()
            bits.setMatrixAt(i, dummy.matrix)
        }
        bits.instanceMatrix.needsUpdate = true
    }

    function updateShadows() {
        let count = 0
        const under = ({ kind }, { x, z }, size = 1) => {
            if (count === MAX_SHADOWS) return
            dummy.position.set(x + 0.12, 0.03, z + 0.1)
            dummy.rotation.set(0, 0, 0)
            dummy.scale.setScalar(size * (kind === 'brute' ? 1.8 : 1))
            dummy.updateMatrix()
            shadows.setMatrixAt(count++, dummy.matrix)
        }
        for (const name in heroes) if (heroes[name].group.visible) under(heroes[name], heroes[name].group.position)
        zombies.forEach(rig => under(rig, rig.home))
        for (const rig of leaving) under(rig, rig.home, Math.max(0, 1 - rig.age))
        shadows.count = count
        shadows.instanceMatrix.needsUpdate = true
    }

    function updateCamera(dt) {
        const target = VIEWS[view]
        const calm = reducedMotion.matches
        const ease = calm ? 1 : 1 - Math.exp(-dt * 4)
        eye.lerp(goal.set(...target.eye), ease)
        look.lerp(goal.set(...target.look), ease)
        camera.position.copy(eye)
        shake = Math.max(0, shake - dt * 3)
        if (!calm) {
            if (q.sway && (view === 'map' || view === 'scores')) camera.position.x += Math.sin(time * 0.25) * 1.2
            const jolt = shake * shake * q.shake
            camera.position.x += Math.sin(time * 61) * jolt * 0.16
            camera.position.y += Math.sin(time * 47) * jolt * 0.12
        }
        camera.lookAt(look)
        camera.updateMatrixWorld()
    }

    function updateEffects(dt) {
        for (const shot of shots) {
            if (shot.age >= 1) continue
            shot.age += dt / 0.09
            shot.mesh.position.lerpVectors(shot.from, shot.to, Math.min(1, shot.age))
            shot.mesh.visible = shot.age < 1
        }
        muzzleAge += dt / 0.06
        muzzle.visible = muzzleAge < 1
        if (muzzle.visible) muzzle.scale.setScalar(1 - muzzleAge * 0.5)
        ringAge = Math.min(1, ringAge + dt / 0.7)
        ring.visible = ringAge < 1
        ring.scale.setScalar(1 + ringAge * 26)
        ring.material.opacity = (1 - ringAge) * 0.8
        const locked = zombies.get(targetId)
        reticle.visible = locked !== undefined
        if (locked) {
            reticle.position.set(locked.home.x, 0.06, locked.home.z)
            reticle.scale.setScalar(locked.kind === 'brute' ? 1.35 : 0.9)
            if (!reducedMotion.matches) reticle.rotation.y = time * 1.4
        }
        if (q.sway && !reducedMotion.matches) for (const card of mist) card.material.map.offset.x = time * card.userData.speed
    }

    // Draws every model and effect once, unseen, while a map loads. Otherwise the first
    // hit and the first kill of a round would each stall on a shader being built.
    function warmUp() {
        const cast = [...everyZombie().map(rig => rig.group), new THREE.Mesh(shotGeometry, flashMaterial)]
        cast.forEach(object => { object.position.set(0, 0, -4); scene.add(object) })
        const hidden = []
        scene.traverse(object => { if (!object.visible) { hidden.push(object); object.visible = true } })
        updateCamera(0)
        renderer.render(scene, camera)
        hidden.forEach(object => { object.visible = false })
        cast.forEach(object => scene.remove(object))
    }

    let last = performance.now()
    renderer.setAnimationLoop(() => {
        const now = performance.now()
        const ms = Math.max(now - last, 0)
        last = now
        if (frozen && !dirty) return // paused: the last picture stays up for free
        if (!frozen) governor?.frame(ms)
        dirty = false
        // clamped so a stalled tab cannot teleport the horde
        const dt = frozen ? 0 : Math.min(ms / 1000, 0.1)
        time += dt
        kick = Math.max(0, kick - dt * 9)

        updateCamera(dt)
        if (!frozen) onTick?.(dt)
        for (const name in heroes) animateHero(heroes[name], dt)
        zombies.forEach(rig => animateZombie(rig, dt))
        if (leaving.length) leaving = leaving.filter(rig => animateLeaving(rig, dt))
        updateShadows()
        updateEffects(dt)
        updateBits(dt)
        particles.update(time, canvas.height / (2 * Math.tan(camera.fov / 114.6)))
        renderer.render(scene, camera)
    })

    const drop = (id) => {
        const rig = zombies.get(id)
        zombies.delete(id)
        return rig
    }
    const leave = (rig, exit) => {
        rig.exit = exit
        rig.age = 0
        leaving.push(rig)
    }

    const api = {
        setTick(fn) { onTick = fn },
        setFrozen(value) { frozen = value; dirty = true },
        // low | medium | high; steps down by itself while frames stay slow
        setQuality(preset, whenReduced) {
            onReduced = whenReduced
            governor = createGovernor(preset, (name, nextScale) => {
                applyQuality(name, nextScale)
                onReduced?.(name)
            })
            applyQuality(preset)
        },
        setMood(value) { mood = value },
        setTarget(id) { targetId = id },
        // 0 whole, 1 battered, 2 nearly gone
        setDamage(level) { if (barricades[level]) wall.geometry = barricades[level] },
        show(nextView, nextHero, nextMap) {
            view = nextView
            hero = nextHero
            title.visible = view === 'heroes'
            dirty = true
            api.sync([]) // a new round reuses ids, so nobody may stay behind
            if (nextMap === mapName) return
            mapName = nextMap
            const map = MAPS[mapName]
            for (const mesh of [land, floor, lights]) mesh.geometry.dispose()
            barricades.forEach(geometry => geometry.dispose())
            floorMaterial.lightMap?.dispose()
            const built = buildMap(mapName)
            land.geometry = built.solid
            floor.geometry = built.floor
            lights.geometry = built.glow
            barricades = built.barricades
            wall.geometry = barricades[0]
            floorMaterial.lightMap = built.light
            floorMaterial.lightMapIntensity = Math.PI * built.strength // the shader divides by pi
            floorMaterial.needsUpdate = true

            scene.fog.color.set(map.sky[0])
            ;[scene.fog.near, scene.fog.far] = map.fog
            skyMaterial.map = createSky(mapName, map)
            skyMaterial.needsUpdate = true
            const [far, radius] = [point.set(...map.disc.at).length(), map.disc.size]
            for (const mesh of [disc, halo]) {
                mesh.position.set(...map.disc.at)
                mesh.lookAt(0, 4, 0)
                mesh.material.color.set(map.disc.color)
                mesh.scale.setScalar(far * radius * (mesh === halo ? 9 : 1))
            }
            for (const ray of rays) {
                ray.position.set(map.disc.at[0] * 0.55 - ray.userData.lean * 26, 4, -34)
                ray.rotation.z = ray.userData.lean - Math.sign(map.disc.at[0]) * 0.35
                ray.material.color.set(map.disc.color)
            }
            mist.forEach(card => card.material.color.set(map.sky[0]))

            dust = map.light[1]
            hemi.color.set(map.light[0])
            hemi.groundColor.set(map.light[1])
            hemi.intensity = map.light[2]
            sun.color.set(map.sun[0])
            sun.intensity = map.sun[1]
            sun.position.set(...map.sun[2])
            key.color.set(map.key[0])
            key.intensity = map.key[1]
            particles.setWeather(map.weather)
            warmUp()
        },
        // place one rig per zombie; ids that vanished without kill() are just removed
        sync(list) {
            zombies.forEach((rig, id) => { if (!list.some(z => z.id === id)) scene.remove(drop(id).group) })
            for (const z of list) {
                let rig = zombies.get(z.id)
                if (!rig) {
                    if (z.x < -20) continue // still deep in the fog
                    rig = createRig(z.type, z.id)
                    zombies.set(z.id, rig)
                    scene.add(rig.group)
                }
                rig.home.set(z.lane, 0, zOf(z.x))
            }
        },
        fire(id, killed) {
            const rig = zombies.get(id)
            if (!rig) return
            const shooter = heroes[hero]
            middle(rig, to)
            aim = Math.atan2(to.x - HERO_SPOT[0], to.z - HERO_SPOT[2])
            kick = 1
            animateHero(shooter, 0)
            shooter.group.updateMatrixWorld(true)
            shooter.armR.localToWorld(from.set(...shooter.muzzle))
            const shot = shots[nextShot]
            nextShot = (nextShot + 1) % SHOTS
            shot.age = 0
            shot.from.copy(from)
            shot.to.copy(to)
            shot.mesh.material = shotMaterials[hero]
            shot.mesh.position.copy(from)
            shot.mesh.lookAt(to)
            muzzle.position.copy(from)
            muzzle.material.color.copy(shotMaterials[hero].color)
            muzzle.rotation.z = Math.random() * 3
            muzzleAge = 0
            particles.puff(from, 1, '#cfd3d8', { size: 0.4, life: 0.4, speed: 0.5 })
            burst(to, killed ? 20 : 3, ['#f0e8d2', '#8fbf5a', '#f0e8d2', '#c8402e'], killed ? 5 : 2.4)
            rig.hit = 1
            rig.flash = 0.05
            rig.side = to.x > HERO_SPOT[0] ? 1 : -1 // turned by the shot, away from the shooter
            paint(rig, flashMaterial)
            if (!killed) return
            particles.puff(to, 7, '#8ea27a', { size: 1.2, life: 0.8, speed: 2 })
            drop(id)
            // cheap falls on low, limbs flying on the richer presets
            const exits = q.sway ? ['topple', 'apart', 'crumple', 'apart'] : ['topple', 'crumple']
            const exit = exits[id % exits.length]
            if (exit === 'apart') rig.velocity = rig.limbs.map(() => new THREE.Vector3(rand(5), 3 + Math.random() * 3, -1.5 - Math.random() * 3))
            leave(rig, exit)
            shake = Math.max(shake, 0.35)
        },
        hurt(id) {
            const rig = drop(id)
            if (rig) {
                burst(to.set(rig.home.x, 0.8, LINE_Z + 0.6), 16, ['#b98a56', '#6f4b2c', '#f0e8d2'], 4.5)
                leave(rig, 'attack')
            }
            shake = 1
        },
        blast() {
            ring.position.set(HERO_SPOT[0], 0.12, HERO_SPOT[2])
            ringAge = 0
            particles.puff(ring.position, 24, dust, { size: 1.6, life: 1.1, speed: 13, rise: 1.4 })
            shake = 0.8
            zombies.forEach(rig => { rig.hit = 1.6 })
        },
        // screen position above a zombie's head, in CSS pixels; steady while the body sways
        labelPoint(id) {
            const rig = zombies.get(id)
            if (!rig) return null
            point.copy(rig.home).setY(HEIGHT[rig.kind] + 0.15).project(camera)
            return { x: (point.x + 1) / 2 * size[0], y: (1 - point.y) / 2 * size[1] }
        },
    }
    applyQuality('low')
    return api
}
