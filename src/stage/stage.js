// The one 3D scene behind every screen. React never renders into it: screens call
// the few methods returned here, and game rules stay in horde.js.
import * as THREE from 'three'
import { REACH_X } from '../horde'
import { box, floorMaterial, floorPlainMaterial, glowMaterial, merge, plainMaterial, solidMaterial } from './shapes'
import { MAPS, buildMap } from './maps'
import { HEIGHT, createRig } from './rigs'
import { createSky } from './sky'
import { createParticles } from './particles'
import { createPost } from './post'

const FAR_Z = -25
const LINE_Z = -2 // where zombies reach the barricade
const HERO_SPOT = [-2.3, 0, 1.1]
const MAX_BITS = 140
const MAX_RATIO = 1.5
const MIN_RATIO = 0.6
const HIGH_PIXELS = 1.2e6 // high graphics never draw more than this, about 1460 x 820

const zOf = (x) => FAR_Z + (x / REACH_X) * (LINE_Z - FAR_Z)
const rand = (spread) => (Math.random() - 0.5) * spread
const reducedMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches

const VIEWS = {
    heroes: { eye: [0, 1.9, 8.6], look: [0, 1.25, 0] },
    map: { eye: [-4.5, 5.6, 9], look: [2.5, 1.2, -9] },
    play: { eye: [0, 5.2, 7.8], look: [0, 0.9, -8] },
    scores: { eye: [0, 9, 9], look: [0, 3, -14] },
}

const TITLE = {
    Z: '11111 00010 00100 01000 11111', O: '01110 10001 10001 10001 01110', M: '10001 11011 10101 10001 10001',
    B: '11110 10001 11110 10001 11110', I: '11111 00100 00100 00100 11111', E: '11111 10000 11110 10000 11111',
    T: '11111 00100 00100 00100 00100', Y: '10001 01010 00100 00100 00100', P: '11110 10001 11110 10000 10000',
    N: '10001 11001 10101 10011 10001', G: '01111 10000 10011 10001 01111',
}

function titleGeometry() {
    const cubes = []
    ;['ZOMBIE', 'TYPING'].forEach((word, line) => [...word].forEach((letter, i) => {
        TITLE[letter].split(' ').forEach((row, r) => [...row].forEach((on, c) => {
            if (on === '1') cubes.push(box(line ? '#ffc928' : '#0e3a40', 0.98, 0.98, 1.4, [i * 6 + c - 17, 6 - line * 6.4 - r, 0]))
        }))
    }))
    return merge(cubes).scale(0.26, 0.26, 0.26)
}

export function createStage(canvas) {
    const renderer = new THREE.WebGLRenderer({ canvas, antialias: true })
    renderer.toneMapping = THREE.NeutralToneMapping // keeps the palette, tames the HDR sun
    renderer.shadowMap.enabled = true
    const scene = new THREE.Scene()
    scene.fog = new THREE.Fog(0xffffff, 26, 78)
    const camera = new THREE.PerspectiveCamera(48, 1, 0.3, 140)
    const hemi = new THREE.HemisphereLight()
    const sun = new THREE.DirectionalLight()
    sun.target.position.set(0, 0, -11)
    sun.shadow.mapSize.set(1024, 1024)
    sun.shadow.radius = 2.5
    sun.shadow.bias = -0.0006
    sun.shadow.normalBias = 0.05
    Object.assign(sun.shadow.camera, { left: -20, right: 20, top: 17, bottom: -17, near: 1, far: 75 })
    scene.add(hemi, sun, sun.target)

    const floor = new THREE.Mesh(new THREE.BufferGeometry(), floorMaterial)
    const land = new THREE.Mesh(new THREE.BufferGeometry(), solidMaterial)
    const lights = new THREE.Mesh(new THREE.BufferGeometry(), glowMaterial)
    const title = new THREE.Mesh(titleGeometry(), solidMaterial)
    title.position.set(0, 3.9, -6)
    const particles = createParticles()
    scene.add(floor, land, lights, title, particles.group)

    const heroes = { juno: createRig('juno'), otto: createRig('otto') }
    Object.values(heroes).forEach(rig => scene.add(rig.group))

    // one instanced mesh holds every flying scrap
    const bits = new THREE.InstancedMesh(new THREE.BoxGeometry(0.12, 0.12, 0.12), new THREE.MeshBasicMaterial(), MAX_BITS)
    bits.frustumCulled = false
    const bitState = Array.from({ length: MAX_BITS }, () => ({ life: 0, p: new THREE.Vector3(), v: new THREE.Vector3() }))
    let nextBit = 0
    const dummy = new THREE.Object3D()
    const color = new THREE.Color()
    dummy.scale.setScalar(0)
    dummy.updateMatrix()
    for (let i = 0; i < MAX_BITS; i++) { bits.setMatrixAt(i, dummy.matrix); bits.setColorAt(i, color) }
    scene.add(bits)

    const shotGeometry = new THREE.BoxGeometry(0.1, 0.1, 1.5)
    const shotMaterials = { juno: new THREE.MeshBasicMaterial({ color: 0xffe066 }), otto: new THREE.MeshBasicMaterial({ color: 0x7ff0ff }) }
    const ring = new THREE.Mesh(
        new THREE.RingGeometry(0.86, 1, 40).rotateX(-Math.PI / 2),
        new THREE.MeshBasicMaterial({ color: 0xffd84a, transparent: true, depthWrite: false })
    )
    ring.visible = false
    scene.add(ring)

    const zombies = new Map() // id -> rig
    let dying = []
    let shots = []
    let view = 'heroes'
    let hero = 'juno'
    let mapName = null
    let mood = 'idle' // idle | won | lost
    let frozen = false
    let dust = '#ffffff'
    let onTick = null
    let time = 0
    let shake = 0
    let kick = 0
    let ringAge = 1
    let aim = Math.PI
    const eye = new THREE.Vector3(...VIEWS.heroes.eye)
    const look = new THREE.Vector3(...VIEWS.heroes.look)
    const goal = new THREE.Vector3()
    const from = new THREE.Vector3()
    const to = new THREE.Vector3()
    const point = new THREE.Vector3()

    const post = createPost(renderer, scene, camera, sun)
    const push = new THREE.Vector3()
    let quality = 'auto' // auto starts high and drops to low when frames are slow
    let high = true

    // picks textured or plain materials, and real or painted shadows
    function dress(object) {
        object.traverse(o => {
            if (o.name === 'blob') { o.visible = !high; return }
            if (o === floor) {
                o.material = high ? floorMaterial : floorPlainMaterial
                o.receiveShadow = true
            } else if (o.material === solidMaterial || o.material === plainMaterial) {
                o.material = high ? solidMaterial : plainMaterial
                o.castShadow = o.receiveShadow = true
            }
        })
    }
    const lightScene = () => {
        const map = MAPS[mapName]
        if (!map) return
        // plain materials ignore the sky's light, so the simple fill light does all the work
        hemi.intensity = map.light[2] * (high ? 0.25 : 1)
        scene.environment = high ? scene.background : null
        scene.environmentIntensity = map.ambient
        particles.setWeather(map.weather, high ? 1 : 0.5)
    }
    const setHigh = (value) => {
        high = value
        sun.castShadow = high
        dress(scene)
        lightScene()
        post.reset()
        resize()
    }

    let ratio = Math.min(window.devicePixelRatio, MAX_RATIO)
    let slowFrames = 0
    const resize = () => {
        const [w, h] = [window.innerWidth, window.innerHeight]
        renderer.setPixelRatio(high ? Math.min(ratio, Math.sqrt(HIGH_PIXELS / (w * h))) : ratio)
        renderer.setSize(w, h, false)
        if (high) post.setSize(canvas.width, canvas.height)
        camera.aspect = w / h
        // keep the whole road in view on narrow windows
        camera.fov = Math.min(80, camera.aspect > 1.5 ? 48 : 2 * Math.atan(Math.tan(0.4189) * 1.5 / camera.aspect) * 57.3)
        camera.updateProjectionMatrix()
    }
    window.addEventListener('resize', resize)
    setHigh(true)

    function burst(at, count, colors, power) {
        for (let i = 0; i < count; i++) {
            const bit = bitState[nextBit]
            bit.life = 0.5 + Math.random() * 0.4
            bit.p.copy(at)
            bit.v.set(rand(power), power * (0.3 + Math.random() * 0.6), rand(power))
            bits.setColorAt(nextBit, color.set(colors[i % colors.length]))
            nextBit = (nextBit + 1) % MAX_BITS
        }
        bits.instanceColor.needsUpdate = true
    }

    const middle = (rig, out) => out.copy(rig.group.position).setY(HEIGHT[rig.kind] * 0.55)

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
            rig.group.position.x -= Math.sin(aim) * kick * 0.25
            rig.group.position.z -= Math.cos(aim) * kick * 0.25
            rig.armR.rotation.x = -1.5 - kick * 0.5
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

    function animateZombie(rig, dt) {
        const { kind, phase } = rig
        const pace = kind === 'runner' ? 11 : kind === 'brute' ? 3.6 : 5.4
        const stride = kind === 'runner' ? 0.95 : 0.55
        const s = Math.sin(time * pace + phase)
        const foot = Math.sign(s)
        if (foot !== rig.foot && rig.group.position.z > -20) {
            // each step kicks up a little dust
            particles.puff(point.copy(rig.group.position).setY(0.1), kind === 'brute' ? 3 : 1, dust, { size: kind === 'brute' ? 0.8 : 0.45, speed: 0.5, rise: 0.3 })
        }
        rig.foot = foot
        rig.hit = Math.max(0, rig.hit - dt * 7)
        rig.legR.rotation.x = s * stride
        rig.legL.rotation.x = -s * stride
        rig.group.position.y = Math.abs(s) * (kind === 'brute' ? 0.09 : 0.05)
        rig.group.rotation.z = s * (kind === 'brute' ? 0.05 : 0.08)
        rig.group.rotation.x = -rig.hit * 0.3
        rig.head.rotation.set(-rig.hit * 0.6, Math.sin(time * 1.3 + phase) * 0.25, s * 0.12)
        const reach = kind === 'brute' ? -0.5 : -1.45
        rig.armR.rotation.x = kind === 'runner' ? -s * 1.2 - 0.5 : reach + s * 0.2
        rig.armL.rotation.x = kind === 'runner' ? s * 1.2 - 0.5 : reach - s * 0.25
    }

    // limbs fly apart, drop to the ground and shrink away
    function animateDying(rig, dt) {
        rig.age += dt
        rig.limbs.forEach((limb, i) => {
            const v = rig.velocity[i]
            v.y -= 13 * dt
            limb.position.addScaledVector(v, dt)
            if (limb.position.y < 0.15) { limb.position.y = 0.15; v.set(v.x * 0.5, -v.y * 0.3, v.z * 0.5) }
            limb.rotation.x += v.z * dt * 3
            limb.rotation.z += v.x * dt * 3
            limb.scale.setScalar(Math.max(0.001, Math.min(1, (1.1 - rig.age) * 3)))
        })
        if (rig.age > 1.1) scene.remove(rig.group)
        return rig.age <= 1.1
    }

    function updateBits(dt) {
        if (!bitState.some(bit => bit.life > 0)) { bits.visible = false; return }
        bits.visible = true
        bitState.forEach((bit, i) => {
            bit.life = Math.max(0, bit.life - dt)
            bit.v.y -= 11 * dt
            bit.p.addScaledVector(bit.v, dt)
            if (bit.p.y < 0.05) bit.p.y = 0.05
            dummy.position.copy(bit.p)
            dummy.rotation.set(bit.p.x * 4, bit.p.y * 5, 0)
            dummy.scale.setScalar(Math.min(1, bit.life * 3))
            dummy.updateMatrix()
            bits.setMatrixAt(i, dummy.matrix)
        })
        bits.instanceMatrix.needsUpdate = true
    }

    function updateCamera(dt) {
        const target = VIEWS[view]
        const still = reducedMotion()
        const ease = still ? 1 : 1 - Math.exp(-dt * 4)
        eye.lerp(goal.set(...target.eye), ease)
        look.lerp(goal.set(...target.look), ease)
        camera.position.copy(eye)
        if (!still) {
            if (view === 'map' || view === 'scores') camera.position.x += Math.sin(time * 0.25) * 1.2
            shake = Math.max(0, shake - dt * 2.4)
            camera.position.x += Math.sin(time * 61) * shake * shake * 0.35
            camera.position.y += Math.sin(time * 47) * shake * shake * 0.25
        }
        camera.lookAt(look)
        camera.updateMatrixWorld()
    }

    // Too slow for a second and a half? Drop the effects (auto only), then draw fewer pixels.
    function adaptResolution(ms) {
        if (ms > 200) return // background tab, not a slow GPU
        slowFrames = ms > 24 ? slowFrames + 1 : Math.max(0, slowFrames - 2)
        if (slowFrames > 60 && high && quality === 'auto') {
            slowFrames = 0
            setHigh(false)
        } else if (slowFrames > 60 && ratio > MIN_RATIO) {
            ratio = Math.max(MIN_RATIO, ratio * 0.8)
            slowFrames = 0
            resize()
        }
    }

    let last = performance.now()
    renderer.setAnimationLoop(() => {
        const now = performance.now()
        adaptResolution(now - last)
        // clamped so a stalled tab cannot teleport the horde
        const dt = frozen ? 0 : Math.min(Math.max(now - last, 0) / 1000, 0.1)
        last = now
        time += dt
        kick = Math.max(0, kick - dt * 9)

        updateCamera(dt)
        if (!frozen) onTick?.(dt)
        Object.values(heroes).forEach(rig => animateHero(rig, dt))
        zombies.forEach(rig => animateZombie(rig, dt))
        dying = dying.filter(rig => animateDying(rig, dt))
        shots = shots.filter(shot => {
            shot.age += dt / 0.11
            shot.mesh.position.lerpVectors(shot.from, shot.to, Math.min(1, shot.age))
            if (shot.age >= 1) scene.remove(shot.mesh)
            return shot.age < 1
        })
        ringAge = Math.min(1, ringAge + dt / 0.7)
        ring.visible = ringAge < 1
        ring.scale.setScalar(1 + ringAge * 26)
        ring.material.opacity = (1 - ringAge) * 0.8
        updateBits(dt)
        particles.update(time, canvas.height / (2 * Math.tan(camera.fov / 114.6)))
        if (!high) { renderer.render(scene, camera); return }
        const calm = reducedMotion() || frozen
        push.copy(ring.position).project(camera)
        push.set((push.x + 1) / 2, (push.y + 1) / 2, calm ? 0 : Math.max(0, 0.45 - ringAge) * 0.16)
        const map = MAPS[mapName]
        if (!map) return
        post.render({ time, beamStrength: map.beams, sunAt: map.disc.at, blur: calm ? 0 : 0.6, push })
    })

    const drop = (id) => {
        const rig = zombies.get(id)
        zombies.delete(id)
        return rig
    }

    const api = {
        renderer,
        setTick(fn) { onTick = fn },
        setFrozen(value) { frozen = value },
        // auto | high | low
        setQuality(value) {
            quality = value
            slowFrames = 0
            if (high !== (value !== 'low')) setHigh(value !== 'low')
        },
        setMood(value) { mood = value },
        show(nextView, nextHero, nextMap) {
            view = nextView
            hero = nextHero
            title.visible = view === 'heroes'
            if (view !== 'play') api.sync([])
            if (nextMap === mapName) return
            mapName = nextMap
            const map = MAPS[mapName]
            land.geometry.dispose()
            floor.geometry.dispose()
            floorMaterial.aoMap?.dispose()
            lights.geometry.dispose()
            const built = buildMap(mapName)
            land.geometry = built.solid
            floor.geometry = built.floor
            for (const material of [floorMaterial, floorPlainMaterial]) {
                material.aoMap = built.occlusion
                material.needsUpdate = true
            }
            floorMaterial.roughness = map.roughness
            lights.geometry = built.glow
            scene.fog.color.set(map.sky[0])
            scene.background = createSky(mapName, map)
            dust = map.light[1]
            hemi.color.set(map.light[0])
            hemi.groundColor.set(map.light[1])
            sun.color.set(map.sun[0])
            sun.intensity = map.sun[1]
            sun.position.set(...map.sun[2]).normalize().multiplyScalar(38).add(sun.target.position)
            lightScene()
            post.reset()
        },
        // place one rig per zombie; ids that vanished without kill() are just removed
        sync(list) {
            const alive = new Set(list.map(z => z.id))
            zombies.forEach((rig, id) => { if (!alive.has(id)) scene.remove(drop(id).group) })
            for (const z of list) {
                let rig = zombies.get(z.id)
                if (!rig) {
                    if (z.x < -20) continue // still deep in the fog
                    rig = createRig(z.type)
                    rig.phase = z.id * 1.7
                    rig.hit = 0
                    dress(rig.group)
                    zombies.set(z.id, rig)
                    scene.add(rig.group)
                }
                rig.group.position.x = z.lane
                rig.group.position.z = zOf(z.x)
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
            const mesh = new THREE.Mesh(shotGeometry, shotMaterials[hero])
            mesh.position.copy(from)
            mesh.lookAt(to)
            scene.add(mesh)
            shots.push({ mesh, from: from.clone(), to: to.clone(), age: 0 })
            burst(from, 3, ['#fff3b0'], 1.6)
            particles.puff(from, 2, '#e8edf0', { size: 0.4, life: 0.45, speed: 0.6 })
            if (killed) particles.puff(to, 9, '#9fc27a', { size: 1.3, life: 0.9, speed: 2.2 })
            burst(to, killed ? 22 : 5, ['#6ecb4f', '#fdf6d8', '#e94f7c'], killed ? 5.5 : 2.6)
            if (!killed) { rig.hit = 1; return }
            drop(id)
            rig.age = 0
            rig.velocity = rig.limbs.map(() => new THREE.Vector3(rand(5), 3 + Math.random() * 3, -1.5 - Math.random() * 3))
            dying.push(rig)
            shake = Math.max(shake, 0.4)
        },
        hurt(id) {
            const rig = drop(id)
            if (rig) {
                burst(middle(rig, to), 16, ['#b98a56', '#e8503a'], 4.5)
                scene.remove(rig.group)
            }
            shake = 1
        },
        blast() {
            ring.position.set(HERO_SPOT[0], 0.12, HERO_SPOT[2])
            ringAge = 0
            particles.puff(ring.position, 30, dust, { size: 1.6, life: 1.1, speed: 13, rise: 1.4 })
            shake = 0.8
            zombies.forEach(rig => { rig.hit = 1.6; burst(middle(rig, to), 4, ['#ffd84a'], 3) })
        },
        // screen position above a zombie's head, in CSS pixels
        labelPoint(id) {
            const rig = zombies.get(id)
            if (!rig) return null
            point.copy(rig.group.position).setY(HEIGHT[rig.kind] + 0.15).project(camera)
            return { x: (point.x + 1) / 2 * window.innerWidth, y: (1 - point.y) / 2 * window.innerHeight }
        },
    }
    return api
}
