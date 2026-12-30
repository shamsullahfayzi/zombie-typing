// High dynamic range skies painted in code: a panorama in linear light where the
// sun is many times brighter than white. It is both the backdrop and the ambient light.
import * as THREE from 'three'
import { fbm, noise } from './noise'

const WIDTH = 1024
const HEIGHT = 512
const cache = new Map()

export function createSky(name, { sky, disc, clouds, stars }) {
    if (cache.has(name)) return cache.get(name)
    const [horizon, zenith, cloudColor, discColor] = [...sky, clouds.color, disc.color].map(c => new THREE.Color(c))
    const sun = new THREE.Vector3(...disc.at).normalize()
    const data = new Uint16Array(WIDTH * HEIGHT * 4)
    const half = THREE.DataUtils.toHalfFloat
    const dir = new THREE.Vector3()
    const color = new THREE.Color()
    for (let j = 0; j < HEIGHT; j++) {
        const up = Math.sin(((j + 0.5) / HEIGHT - 0.5) * Math.PI)
        const flat = Math.sqrt(1 - up * up)
        for (let i = 0; i < WIDTH; i++) {
            const u = (i + 0.5) / WIDTH
            const angle = (u - 0.5) * Math.PI * 2
            dir.set(Math.cos(angle) * flat, up, Math.sin(angle) * flat)
            color.lerpColors(horizon, zenith, THREE.MathUtils.smoothstep(up, 0, 0.75))
            const facing = Math.max(0, dir.dot(sun))
            if (up > 0) {
                const v = up * 5
                if (stars && noise(u * 512, j, 512) > 0.985) color.addScalar(stars * Math.min(1, up * 4))
                const cover = THREE.MathUtils.smoothstep(fbm(u * 12, v * 2.2, 12, 5), clouds.from, clouds.from + 0.22) * Math.min(1, up * 9)
                color.lerp(cloudColor, cover * 0.75)
                // light bleeding through the air and the clouds around the sun
                color.r += discColor.r * (facing ** 60 * 0.5 + facing ** 900 * 2)
                color.g += discColor.g * (facing ** 60 * 0.5 + facing ** 900 * 2)
                color.b += discColor.b * (facing ** 60 * 0.5 + facing ** 900 * 2)
            }
            if (facing > Math.cos(disc.size)) color.copy(discColor).multiplyScalar(disc.power)
            data.set([half(color.r), half(color.g), half(color.b), half(1)], (j * WIDTH + i) * 4)
        }
    }
    const texture = new THREE.DataTexture(data, WIDTH, HEIGHT, THREE.RGBAFormat, THREE.HalfFloatType)
    texture.mapping = THREE.EquirectangularReflectionMapping
    texture.magFilter = texture.minFilter = THREE.LinearFilter
    texture.wrapS = THREE.RepeatWrapping
    texture.needsUpdate = true
    cache.set(name, texture)
    return texture
}
