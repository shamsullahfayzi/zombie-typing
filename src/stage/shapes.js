// Everything is built from a few primitives with the colour baked into the
// vertices, then merged: a whole map or limb is one draw call.
import * as THREE from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { fbm, noise } from './noise'

const TILE = 2.4 // world units covered by one repeat of the surface textures

function tiledTexture(size, texel) {
    const data = new Uint8Array(size * size * 4)
    for (let i = 0; i < size * size; i++) {
        const [r, g, b] = texel((i % size) / size, Math.floor(i / size) / size)
        data.set([r * 255, g * 255, b * 255, 255], i * 4)
    }
    const texture = new THREE.DataTexture(data, size, size)
    texture.wrapS = texture.wrapT = THREE.RepeatWrapping
    texture.magFilter = THREE.LinearFilter
    texture.minFilter = THREE.LinearMipmapLinearFilter
    texture.generateMipmaps = true
    texture.anisotropy = 4
    texture.needsUpdate = true
    return texture
}

// red: ambient occlusion in the dents (also the bump height), green: roughness
export const surfaceMap = tiledTexture(256, (u, v) => {
    const height = fbm(u * 10, v * 10, 10, 4)
    const wear = fbm(u * 5 + 40, v * 5 + 40, 5, 4)
    return [0.72 + 0.28 * THREE.MathUtils.smoothstep(height, 0.25, 0.6), 0.45 + 0.55 * THREE.MathUtils.smoothstep(wear, 0.3, 0.65), 0]
})
const grainMap = tiledTexture(256, (u, v) => {
    const tone = 0.9 + 0.1 * THREE.MathUtils.smoothstep(fbm(u * 14 + 9, v * 14 + 9, 14, 4), 0.25, 0.7)
    return [tone, tone, tone]
})
grainMap.colorSpace = THREE.SRGBColorSpace

const detail = { vertexColors: true, map: grainMap, roughnessMap: surfaceMap, bumpMap: surfaceMap, metalness: 0 }
// high graphics use the textured materials, low graphics the plain ones
export const solidMaterial = new THREE.MeshStandardMaterial({ ...detail, aoMap: surfaceMap, bumpScale: 1.5 })
export const plainMaterial = new THREE.MeshLambertMaterial({ vertexColors: true })
export const floorMaterial = new THREE.MeshStandardMaterial({ ...detail, bumpScale: 2 })
export const floorPlainMaterial = new THREE.MeshLambertMaterial({ vertexColors: true })
export const glowMaterial = new THREE.MeshBasicMaterial({ vertexColors: true })

const euler = new THREE.Euler()
const quaternion = new THREE.Quaternion()
const matrix = new THREE.Matrix4()
const tint = new THREE.Color()

function part(source, color, [x = 0, y = 0, z = 0] = [], [rx = 0, ry = 0, rz = 0] = []) {
    const geometry = source.index ? source.toNonIndexed() : source
    matrix.compose(
        new THREE.Vector3(x, y, z),
        quaternion.setFromEuler(euler.set(rx, ry, rz)),
        new THREE.Vector3(1, 1, 1)
    )
    geometry.applyMatrix4(matrix)
    geometry.computeVertexNormals() // per-face normals give the faceted look
    tint.set(color)
    const { position, normal } = geometry.attributes
    const colors = new Float32Array(position.count * 3)
    const uv = new Float32Array(position.count * 2)
    for (let i = 0; i < position.count; i++) {
        tint.toArray(colors, i * 3)
        // project the texture along the axis each face points at
        const [nx, ny, nz] = [Math.abs(normal.getX(i)), Math.abs(normal.getY(i)), Math.abs(normal.getZ(i))]
        const [px, py, pz] = [position.getX(i), position.getY(i), position.getZ(i)]
        uv.set(ny >= nx && ny >= nz ? [px / TILE, pz / TILE] : nx > nz ? [pz / TILE, py / TILE] : [px / TILE, py / TILE], i * 2)
    }
    geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3))
    geometry.setAttribute('uv', new THREE.BufferAttribute(uv, 2))
    return geometry
}

export const box = (color, w, h, d, at, turn) => part(new THREE.BoxGeometry(w, h, d), color, at, turn)
export const tube = (color, top, bottom, h, at, turn, sides = 7) => part(new THREE.CylinderGeometry(top, bottom, h, sides), color, at, turn)
export const cone = (color, r, h, at, turn, sides = 7) => part(new THREE.ConeGeometry(r, h, sides), color, at, turn)
export const ball = (color, r, at, detail = 1) => part(new THREE.IcosahedronGeometry(r, detail), color, at)

// ground: split into cells so large patches of noise can stain it
export function slab(color, w, d, cell, at) {
    const geometry = part(new THREE.PlaneGeometry(w, d, Math.round(w / cell), Math.round(d / cell)).rotateX(-Math.PI / 2), color, at)
    const { position, color: shade } = geometry.attributes
    for (let i = 0; i < position.count; i++) {
        const k = 0.8 + 0.4 * noise(position.getX(i) * 0.31 + 90, position.getZ(i) * 0.31 + 90)
        shade.setXYZ(i, shade.getX(i) * k, shade.getY(i) * k, shade.getZ(i) * k)
    }
    return geometry
}

export const merge = (parts) => mergeGeometries(parts)
