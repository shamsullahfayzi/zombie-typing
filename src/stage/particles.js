// Two particle systems, both moved by the graphics card: weather that drifts
// forever, and short puffs of dust and smoke.
import * as THREE from 'three'

const DRIFT = 170
const PUFFS = 110
const AREA = new THREE.Vector3(26, 9, 34)

const attribute = (count, size, value = () => 0) => new THREE.BufferAttribute(Float32Array.from({ length: count * size }, value), size)
const ending = '#include <tonemapping_fragment>\n#include <colorspace_fragment>'

export function createParticles() {
    const shared = { uTime: { value: 0 }, uScale: { value: 1 } }

    const driftGeometry = new THREE.BufferGeometry()
    driftGeometry.setAttribute('position', attribute(DRIFT, 3, Math.random))
    driftGeometry.setAttribute('seed', attribute(DRIFT, 1, Math.random))
    const drift = new THREE.Points(driftGeometry, new THREE.ShaderMaterial({
        transparent: true, depthWrite: false,
        uniforms: {
            ...shared, uArea: { value: AREA }, uFall: { value: 1 }, uSize: { value: 0.1 }, uLeaf: { value: 0 },
            uGlow: { value: 1 }, uColors: { value: [new THREE.Color(), new THREE.Color(), new THREE.Color()] },
        },
        vertexShader: `
            attribute float seed;
            uniform float uTime, uScale, uFall, uSize, uLeaf;
            uniform vec3 uArea, uColors[3];
            varying vec3 vColor; varying float vSpin, vFade;
            void main() {
                float t = uTime * (0.7 + seed * 0.6);
                vec3 p = position * uArea;
                p.x += sin(t * 0.9 + seed * 40.0) * 0.9 + t * 0.35;
                p.y -= t * uFall;
                p.z += cos(t * 0.7 + seed * 23.0) * 0.6;
                p = mod(p, uArea) - vec3(uArea.x * 0.5, 0.0, uArea.z - 5.0);
                vColor = seed < 0.4 ? uColors[0] : seed < 0.75 ? uColors[1] : uColors[2];
                vSpin = t * 2.5 + seed * 6.0;
                vec4 view = viewMatrix * vec4(p, 1.0);
                // no hard popping at the ceiling, and nothing right in the player's face
                vFade = smoothstep(0.0, 1.0, uArea.y - p.y) * smoothstep(0.0, 0.4, p.y) * smoothstep(2.5, 5.0, -view.z);
                gl_PointSize = uSize * (0.6 + seed * 0.8) * uScale / -view.z;
                gl_Position = projectionMatrix * view;
            }`,
        fragmentShader: `
            uniform float uLeaf, uGlow, uTime;
            varying vec3 vColor; varying float vSpin, vFade;
            void main() {
                vec2 q = gl_PointCoord - 0.5;
                float c = cos(vSpin), s = sin(vSpin);
                vec2 leaf = mat2(c, -s, s, c) * q;
                leaf.y *= 2.0 + sin(vSpin * 1.3);
                float dot0 = smoothstep(0.5, 0.05, length(q));
                float alpha = mix(dot0, smoothstep(0.5, 0.42, length(leaf)), uLeaf) * vFade;
                if (alpha < 0.02) discard;
                gl_FragColor = vec4(vColor * uGlow, alpha);
                ${ending}
            }`,
    }))

    const puffGeometry = new THREE.BufferGeometry()
    puffGeometry.setAttribute('position', attribute(PUFFS, 3))
    puffGeometry.setAttribute('velocity', attribute(PUFFS, 3))
    puffGeometry.setAttribute('tint', attribute(PUFFS, 3))
    puffGeometry.setAttribute('timing', attribute(PUFFS, 3, () => -99)) // birth, life, size
    const puffs = new THREE.Points(puffGeometry, new THREE.ShaderMaterial({
        transparent: true, depthWrite: false, uniforms: shared,
        vertexShader: `
            attribute vec3 velocity, tint, timing;
            uniform float uTime, uScale;
            varying vec4 vTint;
            void main() {
                float age = (uTime - timing.x) / max(timing.y, 0.01);
                vec3 p = position + velocity * timing.y * (1.0 - exp(-3.0 * age)) / 3.0;
                vec4 view = viewMatrix * vec4(p, 1.0);
                vTint = vec4(tint, (1.0 - age) * 0.5 * step(0.0, age));
                gl_PointSize = age < 0.0 || age > 1.0 ? 0.0 : timing.z * (0.5 + age) * uScale / -view.z;
                gl_Position = age < 0.0 || age > 1.0 ? vec4(2.0, 2.0, 2.0, 1.0) : projectionMatrix * view;
            }`,
        fragmentShader: `
            varying vec4 vTint;
            void main() {
                float alpha = smoothstep(0.5, 0.0, length(gl_PointCoord - 0.5)) * vTint.a;
                if (alpha < 0.01) discard;
                gl_FragColor = vec4(vTint.rgb, alpha);
                ${ending}
            }`,
    }))
    const group = new THREE.Group()
    group.add(drift, puffs)
    for (const points of [drift, puffs]) points.frustumCulled = false

    let next = 0
    let puffLimit = PUFFS
    const color = new THREE.Color()
    return {
        group,
        update(time, scale) { shared.uTime.value = time; shared.uScale.value = scale },
        // most pieces of weather and puffs alive at once
        setLimits(driftLimit, limit) {
            driftGeometry.setDrawRange(0, driftLimit)
            puffLimit = limit
            puffs.visible = limit > 0
            next = 0
        },
        setWeather({ colors, fall, size, leaf, glow }) {
            const u = drift.material.uniforms
            colors.forEach((c, i) => u.uColors.value[i].set(c))
            u.uFall.value = fall
            u.uSize.value = size
            u.uLeaf.value = leaf
            u.uGlow.value = glow
        },
        puff(at, count, tint, { size = 0.7, life = 0.8, speed = 1.5, rise = 0.6 } = {}) {
            if (puffLimit === 0) return
            const { position, velocity, tint: tints, timing } = puffGeometry.attributes
            color.set(tint)
            for (let i = 0; i < count; i++) {
                const angle = Math.random() * Math.PI * 2
                const push = speed * (0.5 + Math.random() * 0.5)
                position.setXYZ(next, at.x, at.y, at.z)
                velocity.setXYZ(next, Math.cos(angle) * push, rise * (0.5 + Math.random()), Math.sin(angle) * push)
                tints.setXYZ(next, color.r, color.g, color.b)
                timing.setXYZ(next, shared.uTime.value, life * (0.7 + Math.random() * 0.6), size * (0.7 + Math.random() * 0.6))
                next = (next + 1) % puffLimit
            }
            for (const a of [position, velocity, tints, timing]) a.needsUpdate = true
        },
    }
}
