// All scenery light is worked out once, when a map is built: into the vertex colours
// of everything that stands, and into one painted texture for the ground. At run time
// the map is unlit, which is what lets old integrated graphics keep up.
import * as THREE from 'three'
import { bakeOcclusion } from './noise'

const { smoothstep } = THREE.MathUtils
const color = (value) => new THREE.Color(value)

// the patch of ground covered by the painted texture, in world units
const PATCH = { x: -16, z: -57, width: 32, depth: 64 }
const AO_CELLS = 4
const PX = 16 // texture pixels per unit
const BLEND = 0.34 // how far scenery is pulled to grey, so zombies and words stand out

function sources({ light, sun }) {
    const [sky, ground, fill] = light
    return {
        sky: color(sky).multiplyScalar(fill / Math.PI),
        ground: color(ground).multiplyScalar(fill / Math.PI),
        sun: color(sun[0]).multiplyScalar(sun[1] / Math.PI),
        dir: new THREE.Vector3(...sun[2]).normalize(),
    }
}

export function bakeScenery(geometry, map) {
    const { sky, ground, sun, dir } = sources(map)
    const { position, normal, color: tint } = geometry.attributes
    const n = new THREE.Vector3()
    const c = new THREE.Color()
    const light = new THREE.Color()
    for (let i = 0; i < position.count; i++) {
        n.fromBufferAttribute(normal, i)
        c.fromBufferAttribute(tint, i)
        const grey = c.r * 0.3 + c.g * 0.59 + c.b * 0.11
        light.lerpColors(ground, sky, n.y * 0.5 + 0.5)
        const facing = Math.max(0, n.dot(dir))
        light.r += sun.r * facing
        light.g += sun.g * facing
        light.b += sun.b * facing
        const contact = 0.62 + 0.38 * smoothstep(position.getY(i), 0, 1.4) // darker toward the ground
        for (const k of ['r', 'g', 'b']) c[k] = (c[k] + (grey - c[k]) * BLEND) * light[k] * contact
        tint.setXYZ(i, c.r, c.g, c.b)
    }
    return geometry
}

function layer(width, height) {
    const canvas = document.createElement('canvas')
    canvas.width = width
    canvas.height = height
    return [canvas, canvas.getContext('2d')]
}

// Every triangle of the scenery, slid along the sunlight onto the ground.
function castShadows(ctx, parts, dir) {
    ctx.beginPath()
    for (const { attributes: { position: p } } of parts) {
        for (let i = 0; i < p.count; i += 3) {
            const at = [0, 1, 2].map(k => {
                const y = Math.max(0, p.getY(i + k)) / dir.y
                return [p.getX(i + k) - dir.x * y - PATCH.x, p.getZ(i + k) - dir.z * y - PATCH.z]
            })
            if (at.every(([x, z]) => x < 0 || z < 0 || x > PATCH.width || z > PATCH.depth)) continue
            const [a, b, c] = at
            // one winding for all, otherwise overlapping triangles cancel out
            const order = (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]) < 0 ? [a, c, b] : [a, b, c]
            order.forEach(([x, z], k) => ctx[k ? 'lineTo' : 'moveTo'](x, z))
            ctx.closePath()
        }
    }
    ctx.fill()
}

// what the first days did to the road: tyre marks, cracks, stains
function paintDamage(ctx, rand) {
    ctx.lineCap = 'round'
    const skid = (x, z, bend) => {
        for (const track of [0, 0.95]) {
            ctx.beginPath()
            ctx.moveTo(x + track, z)
            ctx.bezierCurveTo(x + track, z + 5, x + track + bend * 0.4, z + 8, x + track + bend, z + 13)
            ctx.stroke()
        }
    }
    ctx.strokeStyle = 'rgba(16, 12, 22, 0.42)'
    ctx.lineWidth = 0.24
    skid(16 - 2.6, 26, 5.6)
    skid(16 + 0.8, 40, -2.4)
    ctx.strokeStyle = 'rgba(12, 10, 18, 0.5)'
    for (let i = 0; i < 15; i++) {
        let [x, z] = [11.5 + rand() * 9, 14 + rand() * 40]
        ctx.lineWidth = 0.05 + rand() * 0.05
        ctx.beginPath()
        ctx.moveTo(x, z)
        for (let k = 0; k < 6; k++) ctx.lineTo(x += (rand() - 0.5) * 1.5, z += rand() * 0.9)
        ctx.stroke()
    }
    for (let i = 0; i < 9; i++) {
        const [x, z, r] = [12 + rand() * 8, 16 + rand() * 38, 0.35 + rand() * 0.7]
        ctx.fillStyle = i % 3 ? 'rgba(14, 14, 24, 0.3)' : 'rgba(46, 74, 24, 0.5)'
        for (let k = 0; k < 7; k++) {
            ctx.beginPath()
            ctx.ellipse(x + (rand() - 0.5) * r * 2, z + (rand() - 0.5) * r * 1.6, r * (0.2 + rand() * 0.6), r * (0.15 + rand() * 0.4), rand() * 3, 0, 7)
            ctx.fill()
        }
    }
}

// Light falling on the ground, as a texture. pools: [x, z, radius, colour] of lamp light.
// Returns the texture and how much to brighten it (a canvas cannot hold more than 1).
export function bakeGround(parts, floor, map, pools, rand) {
    const { sky, sun, dir } = sources(map)
    const lit = sky.clone().add(sun.clone().multiplyScalar(dir.y))
    const strength = Math.max(lit.r, lit.g, lit.b) * 1.25 // headroom for the lamps
    const css = (c) => c.clone().multiplyScalar(1 / strength).getStyle()

    const [canvas, ctx] = layer(PATCH.width * PX, PATCH.depth * PX)
    ctx.fillStyle = css(lit)
    ctx.fillRect(0, 0, canvas.width, canvas.height)

    // drawn small and scaled up, which gives the soft edge
    const [shade, sctx] = layer(canvas.width / 2, canvas.height / 2)
    sctx.scale(PX / 2, PX / 2)
    sctx.fillStyle = css(sky)
    castShadows(sctx, parts, dir)
    ctx.globalAlpha = 0.85
    ctx.drawImage(shade, 0, 0, canvas.width, canvas.height)
    ctx.globalAlpha = 1

    const footprints = parts.map(part => {
        part.computeBoundingBox()
        return part.boundingBox
    }).filter(({ min, max }) => min.y < 0.5 && max.y > 0.15 && max.x - min.x < 12).map(({ min, max }) => ({
        x0: (min.x - PATCH.x) * AO_CELLS, x1: (max.x - PATCH.x) * AO_CELLS, z0: (min.z - PATCH.z) * AO_CELLS, z1: (max.z - PATCH.z) * AO_CELLS,
    }))
    const [w, d] = [PATCH.width * AO_CELLS, PATCH.depth * AO_CELLS]
    const open = bakeOcclusion(footprints, w, d)
    const [contact, cctx] = layer(w, d)
    const pixels = cctx.createImageData(w, d)
    open.forEach((value, i) => { pixels.data[i * 4 + 3] = (1 - value) * 150 })
    cctx.putImageData(pixels, 0, 0)
    ctx.drawImage(contact, 0, 0, canvas.width, canvas.height)

    ctx.save()
    ctx.scale(PX, PX)
    paintDamage(ctx, rand)
    ctx.globalCompositeOperation = 'lighter'
    for (const [x, z, r, tint] of pools) {
        const glow = ctx.createRadialGradient(x - PATCH.x, z - PATCH.z, 0, x - PATCH.x, z - PATCH.z, r)
        const { r: red, g, b } = color(tint).multiplyScalar(255 * 0.4).convertLinearToSRGB()
        const rgb = [red, g, b].map(v => Math.round(Math.min(255, v))).join()
        glow.addColorStop(0, `rgba(${rgb}, 0.5)`)
        glow.addColorStop(1, `rgba(${rgb}, 0)`)
        ctx.fillStyle = glow
        ctx.fillRect(x - PATCH.x - r, z - PATCH.z - r, r * 2, r * 2)
    }
    ctx.restore()
    // the rim is plain daylight, because everything outside the patch repeats it
    ctx.strokeStyle = css(lit)
    ctx.lineWidth = 6
    ctx.strokeRect(0, 0, canvas.width, canvas.height)

    const texture = new THREE.CanvasTexture(canvas)
    texture.flipY = false
    texture.colorSpace = THREE.SRGBColorSpace
    texture.channel = 1
    texture.anisotropy = 4

    const { position } = floor.attributes
    const uv = new Float32Array(position.count * 2)
    for (let i = 0; i < position.count; i++) uv.set([(position.getX(i) - PATCH.x) / PATCH.width, (position.getZ(i) - PATCH.z) / PATCH.depth], i * 2)
    floor.setAttribute('uv1', new THREE.BufferAttribute(uv, 2))
    return { texture, strength }
}

// one soft round spot, shared by shadows under feet, the sun's halo and smoke
export const softSpot = () => {
    const [canvas, ctx] = layer(64, 64)
    const fade = ctx.createRadialGradient(32, 32, 0, 32, 32, 32)
    ;[[0, 1], [0.35, 0.72], [0.7, 0.2], [1, 0]].forEach(([at, alpha]) => fade.addColorStop(at, `rgba(255, 255, 255, ${alpha})`))
    ctx.fillStyle = fade
    ctx.fillRect(0, 0, 64, 64)
    return new THREE.CanvasTexture(canvas)
}

// a strip of ground mist: uneven along its length, soft at the top and bottom
export const mistStrip = () => {
    const [canvas, ctx] = layer(256, 64)
    for (const shift of [-256, 0, 256]) { // drawn three times so it tiles sideways
        for (let i = 0; i < 26; i++) {
            const [x, y, r] = [(i * 97) % 256 + shift, 40 + ((i * 31) % 17) - 8, 14 + ((i * 13) % 11)]
            const fade = ctx.createRadialGradient(x, y, 0, x, y, r)
            fade.addColorStop(0, 'rgba(255, 255, 255, 0.34)')
            fade.addColorStop(1, 'rgba(255, 255, 255, 0)')
            ctx.fillStyle = fade
            ctx.fillRect(x - r, y - r, r * 2, r * 2)
        }
    }
    const texture = new THREE.CanvasTexture(canvas)
    texture.wrapS = THREE.RepeatWrapping
    return texture
}
