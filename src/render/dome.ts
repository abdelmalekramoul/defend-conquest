import * as THREE from 'three';
import { FOG_GLSL, shared } from './skin.ts';

const MAX = 24;
/** The energy domes of the shield generators. Hits run over them as rings of light. */
export class Domes {
  mesh: THREE.InstancedMesh; private a: THREE.InstancedBufferAttribute; private b: THREE.InstancedBufferAttribute; private n = 0;
  constructor() {
    const g = new THREE.SphereGeometry(1, 48, 20, 0, Math.PI * 2, 0, Math.PI / 2), mk = () => { const a = new THREE.InstancedBufferAttribute(new Float32Array(MAX * 4), 4); a.setUsage(THREE.DynamicDrawUsage); return a; };
    this.a = mk(); this.b = mk(); g.setAttribute('iA', this.a); g.setAttribute('iB', this.b);
    this.mesh = new THREE.InstancedMesh(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, uniforms: { ...shared }, vertexShader: VERT, fragmentShader: FRAG }), MAX); this.mesh.frustumCulled = false; this.mesh.renderOrder = 4;
  }
  begin() { this.n = 0; }
  /** k: how full it is, 0 to 1. hit: 1 right after a hit, 0 when nothing happens; (hx, hy, hz) is where it was hit, as a direction. */
  add(x: number, y: number, z: number, r: number, k: number, hit: number, hx: number, hz: number) { if (this.n >= MAX) return; const i = this.n++; this.a.setXYZW(i, x, y, z, r); this.b.setXYZW(i, k, hit, hx, hz); }
  end() { this.mesh.count = this.n; this.mesh.visible = this.n > 0; if (this.n) { this.a.needsUpdate = true; this.b.needsUpdate = true; } }
}
const VERT = `attribute vec4 iA; attribute vec4 iB; varying vec3 vN; varying vec4 vB; varying vec2 vW;
void main() { vN = position; vB = iB; vec3 p = iA.xyz + position * vec3(iA.w, iA.w * .74, iA.w); vW = p.xz; gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.); }`;
const FRAG = `uniform float uT; ${FOG_GLSL} varying vec3 vN; varying vec4 vB; varying vec2 vW;
float cells(vec2 p) { p *= vec2(1., 1.1547); vec2 a = mod(p, vec2(1., 2.)) - vec2(.5, 1.), b = mod(p - vec2(.5, 1.), vec2(1., 2.)) - vec2(.5, 1.); vec2 g = dot(a, a) < dot(b, b) ? a : b; g = abs(g); return max(g.x, dot(g, normalize(vec2(1., 1.7)) * vec2(1., .866))); }
void main() {
  vec3 n = normalize(vN), v = vec3(.61237, .5, .61237); float f = 1. - abs(dot(normalize(vec3(n.x, n.y * 1.35, n.z)), v)), rim = pow(f, 3.2), foot = smoothstep(.09, 0., n.y);
  float u = atan(n.z, n.x) * 5.1, line = smoothstep(.43, .5, cells(vec2(u, asin(clamp(n.y, 0., 1.)) * 7.)));
  vec3 h = normalize(vec3(vB.z, .5, vB.w)); float d = acos(clamp(dot(n, h), -1., 1.)), q = 1. - vB.y, ring = vB.y * smoothstep(.22, 0., abs(d - q * 2.1)), near = vB.y * smoothstep(1.1, 0., d);
  float scan = .5 + .5 * sin(n.y * 34. - uT * 2.6), a = (rim * .5 + line * (.09 + .16 * rim) + foot * .8 + .024 + .04 * scan * rim) * (.45 + .55 * vB.x) + ring * (.35 + .5 * line) + near * (.2 + .7 * line);
  a *= smoothstep(.05, .5, shroud(vW)); if (a < .003) discard; gl_FragColor = vec4(mix(vec3(.14, .6, 1.), vec3(.8, .96, 1.), clamp(ring + near * .6, 0., 1.)) * a, a);
}`;
