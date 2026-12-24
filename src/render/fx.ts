import * as THREE from 'three';
import { Noise, clamp, smooth } from '../core/math.ts';
import { FOG_GLSL, shared } from './skin.ts';

/** Pictures in the atlas. From FLAT on, the picture lies on the ground. */
export const GLOW = 0, SMOKE = 1, FIRE = 4, RING = 6, STAR = 7, SPARK = 8, BEAM = 9, DUST = 10, WAVE = 11, SHAFT = 12, FLAT = 16;
const MAX = 6000, S = 128;

/** A cloud, a spark, a flash: one small picture that flies, grows and fades. */
interface Bit { k: number; x: number; y: number; z: number; vx: number; vy: number; vz: number; t: number; life: number; s0: number; s1: number; c0: number; c1: number; a: number; add: number; rot: number; spin: number; g: number; drag: number; long: number }
export type Opt = Partial<Omit<Bit, 'k' | 'x' | 'y' | 'z' | 't'>>;

/** Everything that glows, burns and smokes, drawn in a single go. */
export class Fx {
  mesh: THREE.InstancedMesh; private bits: Bit[] = []; private A: THREE.InstancedBufferAttribute; private B: THREE.InstancedBufferAttribute; private C: THREE.InstancedBufferAttribute; private n = 0; density: number;
  constructor(density: number) {
    this.density = density; const g = new THREE.PlaneGeometry(1, 1), mk = () => { const a = new THREE.InstancedBufferAttribute(new Float32Array(MAX * 4), 4); a.setUsage(THREE.DynamicDrawUsage); return a; };
    this.A = mk(); this.B = mk(); this.C = mk(); g.setAttribute('iA', this.A); g.setAttribute('iB', this.B); g.setAttribute('iC', this.C);
    this.mesh = new THREE.InstancedMesh(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, uniforms: { ...shared, uAtlas: { value: atlas() } }, vertexShader: VERT, fragmentShader: FRAG }), MAX); this.mesh.frustumCulled = false; this.mesh.renderOrder = 5;
  }
  clear() { this.bits.length = 0; }
  /** y is the height, x and z are the place on the map. */
  add(k: number, x: number, y: number, z: number, o: Opt) { if (this.bits.length < MAX * 0.8) this.bits.push({ k, x, y, z, vx: 0, vy: 0, vz: 0, t: 0, life: 1, s0: 0.3, s1: o.s0 ?? 0.3, c0: 0xffffff, c1: o.c0 ?? 0xffffff, a: 1, add: 0, rot: Math.random() * 6.28, spin: 0, g: 0, drag: 0, long: 1, ...o }); }
  /** Shows a picture for just this frame. */
  now(k: number, x: number, y: number, z: number, w: number, h: number, rot: number, c: number, a: number, add = 1, slope = 0) {
    if (this.n >= MAX || a <= 0) return; const i = this.n++; this.A.setXYZW(i, x, y, z, rot); this.B.setXYZW(i, w, h, k + clamp(add, 0, 0.99), slope); this.C.setXYZW(i, ((c >> 16) & 255) / 255, ((c >> 8) & 255) / 255, (c & 255) / 255, a);
  }
  /** A straight beam between two points in space. */
  line(x: number, y: number, z: number, x2: number, y2: number, z2: number, w: number, c: number, a: number, add = 1, k = BEAM) {
    const dx = x2 - x, dy = y2 - y, dz = z2 - z, r = (dx - dz) * 0.70711, u = -(dx + dz) * 0.35355 + dy * 0.86603, f = (dx + dz) * 0.61237 + dy * 0.5, l = Math.hypot(r, u); this.now(k, (x + x2) / 2, (y + y2) / 2, (z + z2) / 2, l + w * 0.5, w, Math.atan2(u, r), c, a, add, f / Math.max(0.01, l + w * 0.5));
  }
  /** Lightning: a broken line that looks different every time. */
  bolt(x: number, y: number, z: number, x2: number, y2: number, z2: number, w: number, c: number, a: number, wild = 0.16) {
    const L = Math.hypot(x2 - x, y2 - y, z2 - z), n = Math.max(3, Math.min(14, Math.round(L * 2.4))); let px = x, py = y, pz = z;
    for (let i = 1; i <= n; i++) { const t = i / n, j = i === n ? 0 : wild * (0.4 + L * 0.16), qx = x + (x2 - x) * t + (Math.random() - 0.5) * j * 2, qy = y + (y2 - y) * t + (Math.random() - 0.5) * j * 2, qz = z + (z2 - z) * t + (Math.random() - 0.5) * j * 2; this.line(px, py, pz, qx, qy, qz, w * 4.5, c, a * 0.5); this.line(px, py, pz, qx, qy, qz, w, 0xffffff, a); px = qx; py = qy; pz = qz; }
  }
  update(dt: number) {
    let k = 0; const b = this.bits;
    for (let i = 0; i < b.length; i++) {
      const p = b[i]; p.t += dt; if (p.t >= p.life) continue; b[k++] = p; if (p.t < 0) continue;
      const d = Math.max(0, 1 - p.drag * dt); p.vx *= d; p.vy = p.vy * d - p.g * dt; p.vz *= d; p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt; p.rot += p.spin * dt;
      const u = p.t / p.life, s = p.s0 + (p.s1 - p.s0) * (1 - (1 - u) * (1 - u)), a = p.a * smooth(1, 0.35, u) * smooth(0, 0.06, u), m = (q: number) => ((p.c0 >> q) & 255) + (((p.c1 >> q) & 255) - ((p.c0 >> q) & 255)) * u, c = (m(16) << 16) | (m(8) << 8) | m(0);
      if (p.k === SPARK) { const r = (p.vx - p.vz) * 0.707, q = -(p.vx + p.vz) * 0.354 + p.vy * 0.866; this.now(SPARK, p.x, p.y, p.z, s * (1 + Math.hypot(r, q) * 0.5), s * 0.4, Math.atan2(q, r), c, a, p.add); } else this.now(p.k, p.x, p.y, p.z, s * p.long, s, p.rot, c, a, p.add);
    }
    b.length = k; const m = this.mesh; m.count = this.n; for (const q of [this.A, this.B, this.C]) { q.clearUpdateRanges(); q.addUpdateRange(0, this.n * 4); q.needsUpdate = true; } this.n = 0;
  }
}

const VERT = `attribute vec4 iA; attribute vec4 iB; attribute vec4 iC; varying vec2 vU; varying vec4 vC; varying float vK; varying float vAdd; varying vec2 vW;
void main() { float k = floor(iB.z); vAdd = fract(iB.z) * 1.0102; bool flat_ = k >= 16.; vK = flat_ ? k - 16. : k; vU = position.xy + .5; vC = iC; float c = cos(iA.w), s = sin(iA.w); vec2 q = position.xy * iB.xy, r = vec2(q.x * c - q.y * s, q.x * s + q.y * c);
vec3 R = vec3(.70711, 0., -.70711), U = flat_ ? vec3(-.70711, 0., -.70711) : vec3(-.35355, .86603, -.35355), F = vec3(.61237, .5, .61237); vec3 p = iA.xyz + R * r.x + U * r.y; if (!flat_) p += F * (position.x * iB.x * iB.w + (vK == 9. || vK == 12. ? .12 : min(1.6, iB.y * .55) + .1)); else p += F * .22;
vW = iA.xz; gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.); }`;
const FRAG = `uniform sampler2D uAtlas; ${FOG_GLSL} varying vec2 vU; varying vec4 vC; varying float vK; varying float vAdd; varying vec2 vW;
void main() { vec2 c = vec2(mod(vK + .1, 4.), floor((vK + .1) / 4.)); c.x = floor(c.x); vec4 t = texture2D(uAtlas, (c + .008 + vU * .984) / 4.); float a = t.g * vC.a * smoothstep(.05, .5, shroud(vW)); vec3 l = vK > 3.5 && vK < 5.5 ? mix(vec3(.42, .13, .04), vec3(1.3, 1.24, 1.1), t.r * t.r) * (.2 + t.r) : vec3(t.r); gl_FragColor = vec4(vC.rgb * l * a, a * (1. - vAdd)); if (a < .003) discard; }`;

/** All the small pictures are worked out here once, at the start. Red is brightness, green is how solid it is. */
function atlas() {
  const W = S * 4, d = new Uint8Array(W * W * 4), n1 = new Noise(5), n2 = new Noise(17), put = (k: number, f: (x: number, y: number, r: number) => [number, number]) => { const ox = (k % 4) * S, oy = Math.floor(k / 4) * S; for (let j = 0; j < S; j++) for (let i = 0; i < S; i++) { const x = (i + 0.5) / S * 2 - 1, y = (j + 0.5) / S * 2 - 1, r = Math.hypot(x, y), [b, a] = f(x, y, r), o = ((oy + j) * W + ox + i) * 4; d[o] = clamp(b) * 255; d[o + 1] = clamp(a) * 255; d[o + 3] = 255; } };
  put(GLOW, (_x, _y, r) => [1, Math.max(0, 1 - r) ** 2.4]);
  // smoke and fire are thick where the noise is thick; the side that has less smoke towards the upper left is the bright one
  for (let k = 0; k < 5; k++) {
    const q = k * 9.7, thick = (x: number, y: number) => { const u = x + 0.34 * n1.fbm(x * 1.7 + q, y * 1.7, 3), v = y + 0.34 * n2.fbm(x * 1.7, y * 1.7 + q, 3), r = Math.hypot(u, v); return 1.02 - 1.25 * r ** 1.35 + 0.62 * n1.fbm(u * 2.6 + q, v * 2.6, 5); };
    put(SMOKE + k, (x, y, r) => { const D = thick(x, y), e = smooth(1, 0.8, r); if (D <= 0 || e <= 0) return [0.5, 0]; const l = 0.6 + 1.15 * (D - thick(x - 0.075, y + 0.075)) + 0.4 * (D - thick(x - 0.24, y + 0.24)) + 0.1 * y; return k < 3 ? [clamp(l, 0.16, 1), smooth(0, 0.62, D) * e] : [clamp(0.12 + 0.95 * D * D + 0.5 * (l - 0.6)), smooth(0.02, 0.42, D) * e]; });
  }
  put(RING, (x, y, r) => { const n = n1.fbm(x * 4.5, y * 4.5, 4), q = r + n * 0.09; return [1, smooth(0.58, 0.84, q) * smooth(0.98, 0.86, q) * clamp(0.75 + n * 1.3)]; });
  put(STAR, (x, y, r) => { const a = Math.atan2(y, x), p = 0.24 + 0.8 * Math.abs(Math.sin(a * 3.5 + 1) * Math.cos(a * 2 + 0.6)) ** 2.6; return [1, (clamp(1.3 - r / p) ** 1.5 + Math.max(0, 1 - r * 2.2)) * smooth(1, 0.6, r)]; });
  put(SPARK, (x, y) => [1, Math.max(0, 1 - Math.abs(y) * 1.4) ** 2 * Math.max(0, 1 - Math.abs(x)) ** 0.8]);
  put(BEAM, (x, y) => [1, Math.max(0, 1 - Math.abs(y)) ** 2 * smooth(1, 0.94, Math.abs(x))]);
  put(DUST, (x, y, r) => [0.75 + 0.35 * n1.fbm(x * 3, y * 3, 3) + 0.2 * y, smooth(1, 0.15, r + 0.35 * n2.fbm(x * 2.2, y * 2.2, 4))]);
  put(WAVE, (_x, _y, r) => [1, smooth(0.1, 0.93, r) ** 3 * smooth(0.995, 0.95, r)]);
  put(SHAFT, (x, y) => [1, Math.max(0, 1 - Math.abs(y)) ** 2 * smooth(1, 0.88, Math.abs(x))]);
  const t = new THREE.DataTexture(d, W, W, THREE.RGBAFormat); t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.needsUpdate = true; return t;
}
