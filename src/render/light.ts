import * as THREE from 'three';
import type { Theme } from '../sim/field.ts';
import { noiseTexture, shared } from './skin.ts';
import { leafTexture } from './foliage.ts';
import { signTexture } from './signs.ts';
import { reliefTexture, turfTexture } from './turf.ts';

/** Where the sun stands, seen from the ground. */
export const SUN = new THREE.Vector3(-36, 46, 22).normalize();
/** The weather of each land: the sun, the sky above, the haze at the horizon, the light that the ground throws back, and dust. */
export const WEATHER: Record<Theme, { sun: number; power: number; top: number[]; haze: number[]; land: number[]; dust: number[]; sky: number; expose: number }> = {
  green: { sun: 0xffecd0, power: 5.1, top: [0.2, 0.36, 0.68], haze: [0.82, 0.9, 1], land: [0.16, 0.15, 0.09], dust: [0.27, 0.225, 0.15], sky: 1.0, expose: 0.76 },
  snow: { sun: 0xfff1de, power: 4.1, top: [0.26, 0.42, 0.74], haze: [0.86, 0.93, 1.04], land: [0.5, 0.54, 0.6], dust: [0.6, 0.65, 0.72], sky: 0.8, expose: 0.7 },
  desert: { sun: 0xffe2b8, power: 5.2, top: [0.24, 0.4, 0.7], haze: [1, 0.93, 0.82], land: [0.34, 0.25, 0.15], dust: [0.46, 0.33, 0.19], sky: 0.88, expose: 0.73 },
};
const BOWL = `varying vec3 vD; uniform vec3 uTop; uniform vec3 uHaze; uniform vec3 uLand; uniform vec3 uSun; uniform sampler2D uN;
void main() { vec3 d = normalize(vD); float h = d.y; vec3 c = mix(uHaze, uTop, pow(clamp(h, 0., 1.), .45)); vec2 p = d.xz / (h + .25) * .16; float k = smoothstep(.5, .72, texture2D(uN, p).r) * smoothstep(.02, .2, h); c = mix(c, vec3(1.25, 1.24, 1.2), k * .8);
c = mix(c, mix(uHaze * .35, uLand, smoothstep(.0, -.12, h)), smoothstep(.01, -.02, h)); float s = max(dot(d, uSun), 0.); c += vec3(1., .86, .62) * (pow(s, 900.) * 60. + pow(s, 24.) * .9 + pow(s, 5.) * .18); gl_FragColor = vec4(c, 1.); }`;
/** Makes the sky that lights the shadows and shows in glass and steel. It is worked out once for each land. */
export function sky(r: THREE.WebGLRenderer, theme: Theme): THREE.Texture {
  shared.uN.value ??= noiseTexture(); const w = WEATHER[theme], s = new THREE.Scene(), v = (l: number[]) => ({ value: new THREE.Vector3(...l) }), m = new THREE.Mesh(new THREE.SphereGeometry(50, 48, 32), new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, uniforms: { uN: shared.uN, uTop: v(w.top), uHaze: v(w.haze), uLand: v(w.land), uSun: { value: SUN } }, vertexShader: 'varying vec3 vD; void main() { vD = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }', fragmentShader: BOWL })); s.add(m);
  const p = new THREE.PMREMGenerator(r), t = p.fromScene(s, 0.01).texture; p.dispose(); m.geometry.dispose(); m.material.dispose(); return t;
}
/** Everything that has to be set on a renderer before models look right. */
export function develop(r: THREE.WebGLRenderer) { shared.uN.value ??= noiseTexture(); shared.uSign.value ??= signTexture(); shared.uLeaf.value ??= leafTexture(); shared.uTurf.value ??= turfTexture(); shared.uNd.value ??= reliefTexture(shared.uN.value); r.toneMapping = THREE.ACESFilmicToneMapping; r.toneMappingExposure = WEATHER.green.expose; }
