// High graphics only. The scene is drawn to a buffer, light beams are marched
// through the sun's shadow map at low resolution, and one last pass adds the beams,
// the motion blur and the tone curve.
import * as THREE from 'three'
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js'
import { surfaceMap } from './shapes'

const BEAM_SCALE = 0.25
// 32 bits per pixel instead of 64: smoothing a 64-bit buffer cost 12 ms on Intel Iris Xe
const HDR = { format: THREE.RGBFormat, type: THREE.UnsignedInt101111Type }
const vertexShader = 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }'
// per-pixel jitter that hides the small number of samples
const JITTER = 'float jitter() { return fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))); }'

export function createPost(renderer, scene, camera, sun) {
    const target = new THREE.WebGLRenderTarget(1, 1, { ...HDR, samples: 2 })
    target.depthTexture = new THREE.DepthTexture(1, 1)
    const beams = new THREE.WebGLRenderTarget(1, 1, { ...HDR, depthBuffer: false })
    const viewProjection = new THREE.Matrix4()
    const previous = new THREE.Matrix4()
    const inverse = new THREE.Matrix4()
    let fresh = true

    const beamPass = new FullScreenQuad(new THREE.ShaderMaterial({
        vertexShader, depthTest: false, depthWrite: false,
        uniforms: {
            tDepth: { value: target.depthTexture }, tShadow: { value: null }, tNoise: { value: surfaceMap },
            uInverse: { value: inverse }, uShadow: { value: sun.shadow.matrix }, uEye: { value: camera.position },
            uSun: { value: new THREE.Vector3() }, uColor: { value: new THREE.Color() }, uTime: { value: 0 },
        },
        fragmentShader: `
            varying vec2 vUv;
            uniform sampler2D tDepth, tNoise;
            uniform highp sampler2DShadow tShadow;
            uniform mat4 uInverse, uShadow;
            uniform vec3 uEye, uSun, uColor;
            uniform float uTime;
            ${JITTER}
            const int STEPS = 9;
            void main() {
                vec4 end = uInverse * vec4(vec3(vUv, texture2D(tDepth, vUv).x) * 2.0 - 1.0, 1.0);
                vec3 path = end.xyz / end.w - uEye;
                float far = min(length(path), 42.0);
                vec3 dir = normalize(path);
                float light = 0.0;
                for (int i = 0; i < STEPS; i++) {
                    vec3 p = uEye + dir * far * (float(i) + jitter()) / float(STEPS);
                    vec3 s = (uShadow * vec4(p, 1.0)).xyz;
                    float lit = all(lessThan(abs(s - 0.5), vec3(0.5))) ? texture(tShadow, s) : 1.0;
                    light += lit * exp(-max(p.y, 0.0) * 0.1);
                }
                // air glows most when looking toward the sun
                float toward = 0.25 + pow(max(dot(dir, uSun), 0.0), 4.0);
                // shafts fan out around the sun: noise by angle, slowly changing
                vec3 side = normalize(cross(uSun, vec3(0.0, 1.0, 0.0)));
                float turn = atan(dot(dir, cross(side, uSun)), dot(dir, side)) / 6.2831853;
                float gap = textureLod(tNoise, vec2(turn * 7.0, uTime * 0.006), 1.0).g;
                toward *= 0.1 + 0.8 * smoothstep(0.95, 0.6, gap);
                gl_FragColor = vec4(uColor * light / float(STEPS) * far / 42.0 * toward, 1.0);
            }`,
    }))

    const finalPass = new FullScreenQuad(new THREE.ShaderMaterial({
        vertexShader, depthTest: false, depthWrite: false,
        uniforms: {
            tScene: { value: target.texture }, tDepth: { value: target.depthTexture }, tBeams: { value: beams.texture },
            uInverse: { value: inverse }, uPrevious: { value: previous }, uTexel: { value: new THREE.Vector2() },
            uBlur: { value: 0 }, uPush: { value: new THREE.Vector3() },
        },
        fragmentShader: `
            varying vec2 vUv;
            uniform sampler2D tScene, tDepth, tBeams;
            uniform mat4 uInverse, uPrevious;
            uniform vec2 uTexel;
            uniform float uBlur;
            uniform vec3 uPush; // screen centre of the shockwave and its strength
            ${JITTER}
            void main() {
                vec3 color = texture2D(tScene, vUv).rgb;
                if (uBlur > 0.0 || uPush.z > 0.0) {
                    // where was this point one frame ago?
                    vec4 world = uInverse * vec4(vec3(vUv, texture2D(tDepth, vUv).x) * 2.0 - 1.0, 1.0);
                    vec4 old = uPrevious * vec4(world.xyz / world.w, 1.0);
                    vec2 smear = (vUv - (old.xy / old.w * 0.5 + 0.5)) * uBlur + (vUv - uPush.xy) * uPush.z;
                    smear *= min(1.0, 0.05 / max(length(smear), 1e-5));
                    if (length(smear) > 0.0008) {
                        color = vec3(0.0);
                        for (int i = 0; i < 8; i++) color += texture2D(tScene, vUv + smear * ((float(i) + jitter()) / 8.0 - 0.5)).rgb;
                        color /= 8.0;
                    }
                }
                vec3 beam = vec3(0.0);
                for (int i = 0; i < 4; i++) beam += texture2D(tBeams, vUv + (vec2(i & 1, i >> 1) * 2.0 - 1.0) * uTexel).rgb;
                gl_FragColor = vec4(color + beam * 0.25, 1.0);
                #include <tonemapping_fragment>
                #include <colorspace_fragment>
            }`,
    }))

    return {
        reset() { fresh = true },
        setSize(w, h) {
            target.setSize(w, h)
            beams.setSize(Math.ceil(w * BEAM_SCALE), Math.ceil(h * BEAM_SCALE))
            finalPass.material.uniforms.uTexel.value.set(1 / beams.width, 1 / beams.height)
        },
        // sunAt: where the visible sun is. blur: how much of the camera's movement smears. push: Vector3, see uPush
        render({ time, beamStrength, sunAt, blur, push }) {
            viewProjection.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse)
            inverse.copy(viewProjection).invert()
            if (fresh) previous.copy(viewProjection)
            fresh = false

            renderer.setRenderTarget(target)
            renderer.render(scene, camera)

            const u = beamPass.material.uniforms
            u.tShadow.value = sun.shadow.map.depthTexture
            u.uSun.value.fromArray(sunAt).normalize()
            u.uColor.value.copy(sun.color).multiplyScalar(beamStrength)
            u.uTime.value = time
            renderer.setRenderTarget(beams)
            beamPass.render(renderer)

            finalPass.material.uniforms.uBlur.value = blur
            finalPass.material.uniforms.uPush.value.copy(push)
            renderer.setRenderTarget(null)
            finalPass.render(renderer)
            previous.copy(viewProjection)
        },
    }
}
