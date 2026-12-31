// The sky is one picture on the inside of half a dome (no screen ever looks back),
// painted once per map. The sun or moon is its own small mesh, so its edge is sharp.
import * as THREE from 'three'
import { fbm, noise } from './noise'

const WIDTH = 640
const HEIGHT = 224
const TOP = 0.62 // how far up the dome reaches, as a share of a right angle
const BELOW = 0.06
const cache = new Map()

export const skyGeometry = () => new THREE.SphereGeometry(
    120, 24, 10, Math.PI, Math.PI, (1 - TOP) * Math.PI / 2, (TOP + BELOW) * Math.PI / 2,
)

export function createSky(name, { sky, disc, clouds, stars }) {
    if (cache.has(name)) return cache.get(name)
    const [horizon, zenith, cloudColor, discColor] = [...sky, clouds.color, disc.color].map(c => new THREE.Color(c))
    const sun = new THREE.Vector3(...disc.at).normalize()
    const canvas = document.createElement('canvas')
    canvas.width = WIDTH
    canvas.height = HEIGHT
    const ctx = canvas.getContext('2d')
    const image = ctx.createImageData(WIDTH, HEIGHT)
    const dir = new THREE.Vector3()
    const color = new THREE.Color()
    for (let j = 0; j < HEIGHT; j++) {
        const theta = ((1 - TOP) + (TOP + BELOW) * (j + 0.5) / HEIGHT) * Math.PI / 2
        const up = Math.cos(theta)
        for (let i = 0; i < WIDTH; i++) {
            // same angles as SphereGeometry
            const phi = Math.PI + (i + 0.5) / WIDTH * Math.PI
            dir.set(-Math.cos(phi) * Math.sin(theta), up, Math.sin(phi) * Math.sin(theta))
            color.lerpColors(horizon, zenith, THREE.MathUtils.smoothstep(up, 0, 0.62))
            if (up > 0) {
                const u = i / WIDTH
                if (stars && up > 0.12 && noise(i, j, 1024) > 0.992) color.addScalar(stars * up)
                const cover = THREE.MathUtils.smoothstep(fbm(u * 9, up * 9, 64, 4), clouds.from, clouds.from + 0.2) * Math.min(1, up * 9)
                color.lerp(cloudColor, cover * 0.6)
                const glow = Math.max(0, dir.dot(sun)) ** 24 * 0.55 * Math.min(1, up * 7) // air lit up around the sun
                color.lerp(discColor, glow)
            }
            color.convertLinearToSRGB()
            const at = (j * WIDTH + i) * 4
            image.data[at] = color.r * 255
            image.data[at + 1] = color.g * 255
            image.data[at + 2] = color.b * 255
            image.data[at + 3] = 255
        }
    }
    ctx.putImageData(image, 0, 0)
    const texture = new THREE.CanvasTexture(canvas)
    texture.colorSpace = THREE.SRGBColorSpace
    texture.generateMipmaps = false
    texture.minFilter = THREE.LinearFilter
    cache.set(name, texture)
    return texture
}
