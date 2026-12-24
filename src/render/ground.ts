import * as THREE from 'three';
import { Noise, clamp, lerp, smooth } from '../core/math.ts';
import { HILL, ORE_MAX, SEA, type Field, type Theme } from '../sim/field.ts';
import { BUMP_GLSL, FOG_GLSL, lite, shared } from './skin.ts';

const K = 3, EDGE = 7, SIDE = 16; // pieces per cell, cells drawn past the border, cells per tile of the mesh
const c3 = (h: number) => new THREE.Color(h);
/** Colours of the ground: two of the plants, one for dry spots, dirt, rock, shore, and shallow and deep water. */
const LOOK: Record<Theme, number[]> = {
  green: [0x3a4722, 0x4f5c2d, 0x776f42, 0x6a5641, 0x7a7367, 0x94845f, 0x2f6a6a, 0x0b2a3c],
  snow: [0xbcc6d3, 0xdbe2ea, 0xa9b4c2, 0x6c5f54, 0x707174, 0x8d939c, 0x2d6f86, 0x0b2c4a],
  desert: [0xa27c53, 0xb99566, 0x957049, 0x836141, 0x96684a, 0xc0a277, 0x2f8480, 0x0c3f50],
};

const VERT = 'attribute vec4 aG; varying vec3 vP; varying vec3 vNo; varying vec4 vG;';
const HEAD = `uniform sampler2D uN; uniform sampler2D uNd; uniform sampler2D uTurf; uniform sampler2D uCell; uniform sampler2D uSoil; uniform sampler2D uStain; uniform vec3 uLook[6]; uniform vec3 uMap; uniform float uT; ${FOG_GLSL}
varying vec3 vP; varying vec3 vNo; varying vec4 vG;
${BUMP_GLSL}
// which way the noise goes up: relief from it stays smooth from close by
vec2 gr(vec2 u) { return (texture2D(uNd, u).rg - .502) * 32.; }
vec2 gb(vec2 u) { return (texture2D(uNd, u).ba - .502) * 64.; }`;
const PAINT = `
vec2 p = vP.xz; float h = vP.y, slope = 1. - vNo.y, ro = .96; const mat2 A = mat2(.77, .64, -.64, .77);
vec4 a = texture2D(uN, p * .023), b = texture2D(uN, p * .091 + .37), d = texture2D(uN, p * .43), g = texture2D(uN, A * p * .97 + .11);
// two layers of the close-up picture in different sizes, so that nobody sees it repeat
vec2 s = vec2(p.x - p.y, (p.x + p.y) * .5); vec3 turf = texture2D(uTurf, s * .19).rgb; vec2 dh = vec2(0.);
#ifndef LITE
turf = mix(turf, texture2D(uTurf, s * .137 + .43).rgb, smoothstep(.35, .65, b.g * .4 + a.a * .6)); dh = gr(p * .43) * .43;
#endif
vec3 c = mix(uLook[0], uLook[1], smoothstep(.36, .66, a.r * .55 + b.r * .45));
#if THEME == 0
c = mix(c, uLook[2], smoothstep(.5, .7, b.a * .6 + d.a * .4) * .75); c *= .3 + 1.12 * turf.r + .3 * d.r; dh *= .03;
c = mix(c, uLook[3] * (.4 + .75 * turf.g + .3 * g.r), smoothstep(.6, .72, d.r * .5 + b.a * .5 + (turf.r - .45) * .3) * .8);
#elif THEME == 1
c = mix(c, uLook[2], smoothstep(.54, .74, b.a) * .5); c *= .9 + .1 * d.r + .1 * turf.b; c = mix(c, uLook[2] * .8, smoothstep(.63, .72, d.a * .6 + b.r * .4) * .5); dh *= .08;
#else
c = mix(c, uLook[2], smoothstep(.54, .74, b.a) * .6); float rip = sin(dot(p, vec2(9.2, 4.6)) + b.r * 11. + d.r * 2.) * .5 + .5; c *= .7 + .12 * rip * smoothstep(.42, .62, a.a) + .4 * turf.b + .12 * d.r; dh *= .045; c = mix(c, uLook[4] * (.4 + .5 * turf.g + .4 * g.r), smoothstep(.66, .74, d.r * .5 + b.r * .5 + (g.r - .5) * .1) * .6);
#endif
// dirt: tracks, building ground, ore fields. Its edge is ragged, with small stones in it
vec4 soil = texture2D(uSoil, p * shared_n); float rag = (d.r - .5) * .7 + (g.r - .5) * .34 + (turf.r - .45) * .2, t = smoothstep(.36, .58, vG.x * .95 + rag + (b.r - .5) * .4); t = max(t, smoothstep(.38, .6, soil.g + rag) * .9);
vec3 dirt = uLook[3] * (.2 + .95 * turf.g + .36 * d.r + .2 * a.a); dirt *= 1. - .3 * smoothstep(.07, .0, d.b) * smoothstep(.5, .62, a.a); c = mix(c, dirt, t * .94); dh *= mix(1., 1.5, t);
c = mix(c, mix(uLook[3], vec3(.27, .17, .055), .6) * (.15 + .95 * turf.g + .5 * d.r), smoothstep(.12, .7, soil.r + (d.r - .5) * .35) * .85);
// shore and sea floor
float wet = smoothstep(.34, .1, h - (${SEA.toFixed(2)}) + (d.r - .5) * .22); c = mix(c, uLook[5] * (.6 + .5 * turf.b + .2 * d.g), wet); c *= 1. - .42 * smoothstep(.09, -.05, h - (${SEA.toFixed(2)}));
vec3 nW = vNo - vec3(dh.x, 0., dh.y);
// rock on steep ground
float k = smoothstep(.1, .17, slope + (d.r - .5) * .07) * (1. - wet * .7);
if (k > 0.) {
  vec3 w = vNo * vNo; float wx = w.x / max(.0001, w.x + w.z); vec2 qx = vec2(p.y, h), qz = vec2(p.x, h);
  vec2 wob = vec2(d.r - .5, b.r - .5) * .55; qx += wob; qz += wob; const vec2 L = vec2(.07, .62), C = vec2(.21, .075), H = vec2(.4, .3);
  float layer = mix(texture2D(uN, qz * L).r, texture2D(uN, qx * L).r, wx), crack = mix(texture2D(uN, qz * C).b, texture2D(uN, qx * C).b, wx), chip = mix(texture2D(uN, qz * H).b, texture2D(uN, qx * H).b, wx), grit = mix(texture2D(uN, qz * .9).r, texture2D(uN, qx * .9).r, wx), dust = mix(texture2D(uTurf, qz * .4).g, texture2D(uTurf, qx * .4).g, wx);
  float cr = .35 + .65 * smoothstep(.0, .22, crack), ch = .72 + .28 * smoothstep(.0, .2, chip); vec3 r = uLook[4] * (.34 + 1.05 * layer) * cr * ch * (.62 + .46 * grit + .3 * dust); r *= .72 + .42 * smoothstep(0., 1.4, mod(h + .05, ${HILL.toFixed(2)}));
#if THEME == 1
  r = mix(r, uLook[1], smoothstep(.56, .66, layer * .6 + grit * .4) * .75);
#endif
  vec3 rn = vNo;
#ifndef LITE
  float ic = .5 * smoothstep(.24, .16, crack), ih = .16 * smoothstep(.22, .14, chip); vec2 gz = gr(qz * L) * L * .26 + gb(qz * C) * C * ic + gb(qz * H) * H * ih + gr(qz * .9) * .06, gx = gr(qx * L) * L * .26 + gb(qx * C) * C * ic + gb(qx * H) * H * ih + gr(qx * .9) * .06;
  rn -= mix(vec3(gz, 0.), vec3(0., gx.y, gx.x), wx);
#endif
  c = mix(c, r, k); nW = mix(nW, rn, k); ro = mix(ro, .85, k);
}
// streets
vec4 cell = texture2D(uCell, p * shared_n); int kind = int(cell.r * 255. + .5);
if (kind > 0) {
  vec2 f = fract(p); int e = int(cell.g * 255. + .5); float kerb = 1.;
  if ((e & 1) != 0) kerb = min(kerb, f.x); if ((e & 2) != 0) kerb = min(kerb, 1. - f.x); if ((e & 4) != 0) kerb = min(kerb, f.y); if ((e & 8) != 0) kerb = min(kerb, 1. - f.y);
  vec3 as = vec3(.085, .088, .095) * (.72 + .3 * d.r + .4 * turf.b); float crackR = smoothstep(.05, .0, texture2D(uN, p * .19).b); as *= 1. - .45 * crackR;
  float line = 0.; if ((e & 12) == 0 && kind == 1) line = step(abs(f.y - .5), .045) * step(.45, fract(p.x * .5)); if ((e & 3) == 0 && kind == 2) line = step(abs(f.x - .5), .045) * step(.45, fract(p.y * .5)); as = mix(as, vec3(.6, .58, .5) * (.7 + .4 * d.g), line * .8);
  if (kerb < .2) as = vec3(.33, .32, .3) * (.8 + .4 * d.g) * (kerb > .17 ? .55 : 1.); c = as; nW = vNo; ro = .85;
}
// what the war left behind
vec4 st = texture2D(uStain, vec2(p.x - p.y, p.x + p.y - uMap.x) / (2. * uMap.y) + .5);
c *= 1. - .4 * st.g; c = mix(c, vec3(.028, .025, .022) * (.6 + .9 * d.g), min(1., st.r * (.75 + .5 * d.r)) * .92);`;

/** The ground with everything that is painted on it, and the water. */
export class Ground {
  group = new THREE.Group(); private field: Field; private cell: THREE.DataTexture; private soil: THREE.DataTexture; private soilBuf: Uint8Array; private fogBuf: Uint8Array; private fogTex: THREE.DataTexture; private fogNow: Float32Array;
  private stain: THREE.WebGLRenderTarget; private marks: number[] = []; private stampMesh: THREE.InstancedMesh; private stampCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1); private fade: THREE.Mesh; private fadeAt = 0; private fresh = true;
  private chunks: { m: THREE.Mesh; x: number; y: number }[] = [];

  constructor(f: Field, detail: number) {
    this.field = f; const n = f.n, t0 = f.spec.theme, look = LOOK[t0].map(c3);
    // ---- small pictures with one dot for each cell
    const tex = (buf: Uint8Array, linear: boolean, fmt: THREE.PixelFormat = THREE.RGBAFormat) => { const t = new THREE.DataTexture(buf, n, n, fmt); t.magFilter = t.minFilter = linear ? THREE.LinearFilter : THREE.NearestFilter; t.unpackAlignment = 1; t.needsUpdate = true; return t; };
    const cb = new Uint8Array(n * n * 4); for (let i = 0; i < n * n; i++) if (f.pave[i]) { cb[i * 4] = f.pave[i]; cb[i * 4 + 1] = (f.pave[i - 1] ? 0 : 1) | (f.pave[i + 1] ? 0 : 2) | (f.pave[i - n] ? 0 : 4) | (f.pave[i + n] ? 0 : 8); }
    this.cell = tex(cb, false); this.soilBuf = new Uint8Array(n * n * 4); this.soil = tex(this.soilBuf, true); this.fogBuf = new Uint8Array(n * n); this.fogNow = new Float32Array(n * n); this.fogTex = tex(this.fogBuf, true, THREE.RedFormat);
    shared.uFog.value = this.fogTex;
    const size = detail > 0 ? 2048 : 1024; this.stain = new THREE.WebGLRenderTarget(size, size, { depthBuffer: false, magFilter: THREE.LinearFilter, minFilter: THREE.LinearFilter });

    // ---- the shape
    const G = (n + 2 * EDGE) * K + 1, H = new Float32Array(G * G), W = new Float32Array(G * G), hz = f.h, N = n + 1, at = (x: number, y: number) => hz[clamp(y, 0, n) * N + clamp(x, 0, n)], noise = new Noise(f.spec.seed + 99);
    const land = (x: number, y: number) => { const X = clamp(x, 0, n - 1), Y = clamp(y, 0, n - 1); return f.land[Y * n + X] || f.tree[Y * n + X] || !f.inside[Y * n + X] && Math.max(at(X, Y), at(X + 1, Y), at(X, Y + 1), at(X + 1, Y + 1)) - Math.min(at(X, Y), at(X + 1, Y), at(X, Y + 1), at(X + 1, Y + 1)) < 0.46 ? 1 : 0; };
    const rough = (x: number, y: number) => (land(x, y) || land(x - 1, y) || land(x, y - 1) || land(x - 1, y - 1) ? 0 : 1), cub = (a: number, b: number, c: number, d: number, t: number) => b + 0.5 * t * (c - a + t * (2 * a - 5 * b + 4 * c - d + t * (3 * (b - c) + d - a)));
    for (let Y = -EDGE; Y < n + EDGE; Y++) for (let X = -EDGE; X < n + EDGE; X++) {
      const r = [rough(X, Y), rough(X + 1, Y), rough(X, Y + 1), rough(X + 1, Y + 1)], curved = r[0] + r[1] + r[2] + r[3] > 0, a = at(X, Y), b = at(X + 1, Y), c = at(X, Y + 1), d = at(X + 1, Y + 1);
      const rows = curved ? [-1, 0, 1, 2].map(j => [-1, 0, 1, 2].map(i => at(X + i, Y + j))) : null;
      for (let j = 0; j <= K; j++) for (let i = 0; i <= K; i++) {
        const u = i / K, v = j / K, g = ((Y + EDGE) * K + j) * G + (X + EDGE) * K + i; let z = lerp(lerp(a, b, u), lerp(c, d, u), v);
        if (rows) { const w = lerp(lerp(r[0], r[1], u), lerp(r[2], r[3], u), v), q = cub(cub(rows[0][0], rows[0][1], rows[0][2], rows[0][3], u), cub(rows[1][0], rows[1][1], rows[1][2], rows[1][3], u), cub(rows[2][0], rows[2][1], rows[2][2], rows[2][3], u), cub(rows[3][0], rows[3][1], rows[3][2], rows[3][3], u), v), px = X + u, py = Y + v; z = lerp(z, q + (0.2 * noise.at(px * 1.7, py * 1.7) + 0.12 * noise.at(px * 3.9, py * 3.9)) * smooth(SEA - 0.5, SEA + 0.4, q), w); W[g] = w; }
        H[g] = z;
      }
    }
    const nm = new Int8Array(G * G * 4); for (let y = 0; y < G; y++) for (let x = 0; x < G; x++) { const i = y * G + x, dx = (H[y * G + Math.min(G - 1, x + 1)] - H[y * G + Math.max(0, x - 1)]) * K / 2, dy = (H[Math.min(G - 1, y + 1) * G + x] - H[Math.max(0, y - 1) * G + x]) * K / 2, l = 127 / Math.sqrt(1 + dx * dx + dy * dy); nm[i * 4] = -dx * l; nm[i * 4 + 1] = l; nm[i * 4 + 2] = -dy * l; }

    // ---- the picture on it
    const uniforms = { ...shared, uCell: { value: this.cell }, uSoil: { value: this.soil }, uStain: { value: this.stain.texture }, uLook: { value: look.slice(0, 6) }, uMap: { value: new THREE.Vector3(n, f.spec.m, 0) } }, one = `(1. / ${n.toFixed(1)})`;
    const mat = new THREE.MeshStandardMaterial({ envMapIntensity: 0.9, metalness: 0 }); mat.defines = { ...mat.defines, THEME: ['green', 'snow', 'desert'].indexOf(t0) }; mat.customProgramCacheKey = () => 'ground' + t0 + n;
    mat.onBeforeCompile = s => {
      Object.assign(s.uniforms, uniforms);
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\n' + VERT).replace('#include <begin_vertex>', '#include <begin_vertex>\nvP = position; vNo = normal; vG = aG;');
      s.fragmentShader = (lite.on ? '#define LITE\n' : '') + s.fragmentShader.replace('#include <common>', '#include <common>\n' + HEAD).replace('#include <color_fragment>', PAINT.replaceAll('shared_n', one) + '\ndiffuseColor.rgb = c;').replace('#include <roughnessmap_fragment>', 'float roughnessFactor = ro;')
        .replace('#include <normal_fragment_maps>', 'normal = normalize((viewMatrix * vec4(normalize(nW), 0.)).xyz); if (st.b > 0.) normal = bumped(-vViewPosition, normal, st.b * -.12);')
        .replace('#include <opaque_fragment>', 'outgoingLight *= shroud(p) * smoothstep(-3.2, .4, uMap.y - max(abs(p.x - p.y), abs(p.x + p.y - uMap.x)));\n#include <opaque_fragment>');
    };
    const water = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { ...uniforms, uWa: { value: look[6] }, uWb: { value: look[7] } }, vertexShader: 'attribute float aD; varying vec3 vP; varying float vD; void main() { vP = position; vD = aD; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }', fragmentShader: WATER });
    const wPos: number[] = [], wD: number[] = [], wIdx: number[] = [], wId = new Int32Array(G * G).fill(-1);
    for (let CY = -EDGE; CY < n + EDGE; CY += SIDE) for (let CX = -EDGE; CX < n + EDGE; CX += SIDE) {
      const w = Math.min(SIDE, n + EDGE - CX), h = Math.min(SIDE, n + EDGE - CY), gw = w * K + 1, gh = h * K + 1, idx: number[] = [];
      for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
        if (!f.within(CX + x + 0.5, CY + y + 0.5, -EDGE + 1)) continue;
        for (let j = 0; j < K; j++) for (let i = 0; i < K; i++) {
          const q = (y * K + j) * gw + x * K + i, g = ((CY + y + EDGE) * K + j) * G + (CX + x + EDGE) * K + i;
          if (Math.abs(H[g] - H[g + G + 1]) < Math.abs(H[g + 1] - H[g + G])) idx.push(q, q + gw, q + gw + 1, q, q + gw + 1, q + 1); else idx.push(q, q + gw, q + 1, q + 1, q + gw, q + gw + 1);
          if (Math.min(H[g], H[g + 1], H[g + G], H[g + G + 1]) < SEA + 0.02) { const v = [g, g + G, g + G + 1, g + 1].map(k => { if (wId[k] < 0) { wId[k] = wD.length; wPos.push((k % G) / K - EDGE, SEA, Math.floor(k / G) / K - EDGE); wD.push(SEA - H[k]); } return wId[k]; }); wIdx.push(v[0], v[1], v[2], v[0], v[2], v[3]); }
        }
      }
      if (!idx.length) continue;
      const pos = new Float32Array(gw * gh * 3), nrm = new Int8Array(gw * gh * 4), aG = new Uint8Array(gw * gh * 4); let lo = 9, hi = -9;
      for (let j = 0; j < gh; j++) for (let i = 0; i < gw; i++) {
        const q = j * gw + i, g = ((CY + EDGE) * K + j) * G + (CX + EDGE) * K + i, X = CX + i / K, Y = CY + j / K, X0 = clamp(Math.floor(X), 0, n - 1), Y0 = clamp(Math.floor(Y), 0, n - 1), u = clamp(X - X0), v = clamp(Y - Y0), tr = f.track, o = Y0 * N + X0;
        pos[q * 3] = X; pos[q * 3 + 1] = H[g]; pos[q * 3 + 2] = Y; lo = Math.min(lo, H[g]); hi = Math.max(hi, H[g]); for (let k = 0; k < 3; k++) nrm[q * 4 + k] = nm[g * 4 + k];
        aG[q * 4] = 255 * lerp(lerp(tr[o], tr[o + 1], u), lerp(tr[o + N], tr[o + N + 1], u), v); aG[q * 4 + 1] = 255 * W[g];
      }
      const ge = new THREE.BufferGeometry(); ge.setAttribute('position', new THREE.BufferAttribute(pos, 3)); ge.setAttribute('normal', new THREE.BufferAttribute(nrm, 4, true)); ge.setAttribute('aG', new THREE.BufferAttribute(aG, 4, true)); ge.setIndex(idx);
      ge.boundingSphere = new THREE.Sphere(new THREE.Vector3(CX + w / 2, (lo + hi) / 2, CY + h / 2), Math.hypot(w, h) / 2 + (hi - lo) / 2);
      const m = new THREE.Mesh(ge, mat); m.receiveShadow = true; m.castShadow = hi - lo > 0.5; m.renderOrder = 1; /* after everything that stands on it, so that hidden ground costs nothing */ this.group.add(m); this.chunks.push({ m, x: CX + w / 2, y: CY + h / 2 });
    }
    if (wIdx.length) { const ge = new THREE.BufferGeometry(); ge.setAttribute('position', new THREE.Float32BufferAttribute(wPos, 3)); ge.setAttribute('aD', new THREE.Float32BufferAttribute(wD, 1)); ge.setIndex(wIdx); const m = new THREE.Mesh(ge, water); m.renderOrder = 1; m.frustumCulled = false; this.group.add(m); }

    // ---- stamps for soot, craters and the marks of tracks
    const quad = new THREE.PlaneGeometry(1, 1); quad.setAttribute('iS', new THREE.InstancedBufferAttribute(new Float32Array(256 * 4), 4).setUsage(THREE.DynamicDrawUsage)); quad.setAttribute('iK', new THREE.InstancedBufferAttribute(new Float32Array(256 * 2), 2).setUsage(THREE.DynamicDrawUsage));
    this.stampMesh = new THREE.InstancedMesh(quad, new THREE.ShaderMaterial({ transparent: true, depthTest: false, depthWrite: false, blending: THREE.CustomBlending, blendEquation: THREE.MaxEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, uniforms: { uN: shared.uN, uMap: { value: new THREE.Vector2(n, f.spec.m) } }, vertexShader: STAMP_V, fragmentShader: STAMP_F }), 256); this.stampMesh.frustumCulled = false;
    this.fade = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({ transparent: true, depthTest: false, depthWrite: false, blending: THREE.CustomBlending, blendEquation: THREE.ReverseSubtractEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, vertexShader: 'void main() { gl_Position = vec4(position.xy, 0., 1.); }', fragmentShader: 'void main() { gl_FragColor = vec4(.0, 1. / 255., .0, 0.); }' })); this.fade.frustumCulled = false;
    this.soak(true);
  }

  /** Leaves a mark on the ground. kind: 0 soot, 1 tracks, 2 crater. */
  stamp(kind: number, x: number, y: number, size: number, a = 0, k = 1, len = size) { if (this.marks.length < 256 * 7) this.marks.push(x, y, size, a, kind, k, len); }
  private soils = 0;
  /** Paints ore fields and building ground again when they change. `bld` has the building of each cell. */
  soak(all = false, bld?: Int32Array, walls?: (id: number) => boolean) {
    const { n, ore } = this.field, b = this.soilBuf; let ch = all; this.soils++;
    for (let i = 0; i < n * n; i++) { const r = ore[i] ? 90 + (165 * Math.min(ORE_MAX, ore[i])) / ORE_MAX : 0, g = bld && bld[i] && !walls?.(bld[i]) ? 255 : b[i * 4 + 1] > 0 && bld ? Math.max(150, b[i * 4 + 1] - 4) : b[i * 4 + 1]; if (b[i * 4] !== r || b[i * 4 + 1] !== g) { b[i * 4] = r; b[i * 4 + 1] = g; ch = true; } }
    if (ch) this.soil.needsUpdate = true;
  }
  /** Moves the shroud a bit towards what the player has seen. */
  fog(seen: Uint8Array | null, vis: Uint8Array | null, k: number) {
    if (!seen) { shared.uFogK.value.set(0, 0); return; }
    shared.uFogK.value.set(1 / this.field.n, 0); let ch = false; const c = this.fogNow, b = this.fogBuf;
    for (let i = 0; i < c.length; i++) { const t = seen[i] ? (vis && !vis[i] ? 0.46 : 1) : 0, d = t - c[i]; if (d === 0) continue; c[i] = Math.abs(d) < 0.02 ? t : c[i] + d * k; b[i] = c[i] * 255; ch = true; }
    if (ch) this.fogTex.needsUpdate = true;
  }
  /** Prints the waiting stamps into the big picture. */
  print(r: THREE.WebGLRenderer, dt: number) {
    this.fadeAt += dt; const old = r.getRenderTarget(), auto = r.autoClear; r.autoClear = false;
    if (this.fresh) { this.fresh = false; r.setRenderTarget(this.stain); r.setClearColor(0, 0); r.clear(); }
    if (this.fadeAt > 0.7) { this.fadeAt = 0; r.setRenderTarget(this.stain); r.render(this.fade, this.stampCam); }
    const c = Math.min(256, this.marks.length / 7);
    if (c) {
      const g = this.stampMesh.geometry, s = g.getAttribute('iS') as THREE.InstancedBufferAttribute, k = g.getAttribute('iK') as THREE.InstancedBufferAttribute, q = this.marks;
      for (let i = 0; i < c; i++) { const o = i * 7; s.setXYZW(i, q[o], q[o + 1], q[o + 2], q[o + 3]); k.setXY(i, q[o + 4] + Math.min(0.99, q[o + 5]) * 0.99, q[o + 6]); }
      s.needsUpdate = k.needsUpdate = true; this.stampMesh.count = c; q.length = 0; r.setRenderTarget(this.stain); r.render(this.stampMesh, this.stampCam);
    }
    r.setRenderTarget(old); r.autoClear = auto;
  }
  dispose() { this.group.traverse(o => { if (o instanceof THREE.Mesh) { o.geometry.dispose(); (o.material as THREE.Material).dispose(); } }); for (const t of [this.cell, this.soil, this.fogTex, this.stain]) t.dispose(); this.stampMesh.geometry.dispose(); this.stampMesh.dispose(); }
}

const STAMP_V = `attribute vec4 iS; attribute vec2 iK; varying vec2 vU; varying vec2 vK; varying vec2 vW; uniform vec2 uMap;
void main() { vU = position.xy; vK = vec2(floor(iK.x), fract(iK.x)); float c = cos(iS.w), s = sin(iS.w); vec2 q = vec2(position.x * iK.y, position.y * iS.z), w = iS.xy + vec2(q.x * c - q.y * s, q.x * s + q.y * c); vW = w; gl_Position = vec4(vec2(w.x - w.y, w.x + w.y - uMap.x) / uMap.y, 0., 1.); }`;
const STAMP_F = `uniform sampler2D uN; varying vec2 vU; varying vec2 vK; varying vec2 vW;
void main() { float r = length(vU) * 2.; vec4 n = texture2D(uN, vW * .31), m = texture2D(uN, vW * 1.1);
if (vK.x < .5) gl_FragColor = vec4(smoothstep(1., .25, r + (n.r - .5) * .9 + (m.r - .5) * .5) * vK.y, 0., 0., 0.);
else if (vK.x < 1.5) { float t = smoothstep(.48, .42, abs(vU.y)) * smoothstep(.24, .3, abs(vU.y)); gl_FragColor = vec4(0., t * smoothstep(.5, .3, abs(vU.x)) * vK.y * (.7 + .5 * m.g), 0., 0.); }
else gl_FragColor = vec4(smoothstep(1., .1, r + (n.r - .5) * .8) * vK.y, 0., smoothstep(.75, .2, r) * vK.y, 0.); }`;
const WATER = `uniform sampler2D uN; uniform float uT; uniform vec3 uWa; uniform vec3 uWb; uniform vec3 uMap; ${FOG_GLSL} varying vec3 vP; varying float vD;
float swell(vec2 p, float t) { float a = texture2D(uN, p * .07 + t * vec2(.008, .005)).r, b = texture2D(uN, p * .2 + a * .05 - t * vec2(.015, -.011)).r, c = texture2D(uN, p * .49 + b * .06 + t * vec2(.021, .024)).r, e = texture2D(uN, p * 1.21 + c * .05 - t * vec2(.034, .029)).r; return a * .32 + b * .32 + c * .22 + e * .14; }
void main() {
  vec2 p = vP.xz, s2 = vec2(p.x - p.y, (p.x + p.y) * .62); float t = uT, w = swell(s2, t), wx = swell(s2 + vec2(.045, 0.), t) - w, wy = swell(s2 + vec2(0., .045), t) - w; vec4 a = texture2D(uN, p * .05 + t * vec2(.006, .004)), c = texture2D(uN, p * .33 + t * vec2(-.013, .02)), g = texture2D(uN, p * .017);
  vec3 n = normalize(vec3(-(wx + wy) * 4.2, 1., -(wy - wx) * 4.2)); float deep = smoothstep(.05, .85, vD + (a.r - .5) * .25), crest = smoothstep(.62, .74, w + (c.r - .5) * .12);
  vec3 col = mix(uWa, uWb, deep) * (.66 + .5 * w + .3 * g.r), v = vec3(.612, .5, .612), l = normalize(vec3(-.58, .74, .35)); float fre = pow(1. - max(0., dot(n, v)), 3.), sp = pow(max(0., dot(n, normalize(v + l))), 220.);
  col += fre * vec3(.26, .36, .44) + crest * vec3(.03, .045, .052) * deep + sp * vec3(1., .94, .8) * .5;
  float edge = vD + (w - .5) * .16, wave = sin(vD * 26. - t * 1.5 + a.r * 9.) * .5 + .5, foam = smoothstep(.1, .02, edge) + smoothstep(.34, .08, edge) * smoothstep(.72, .95, wave) * smoothstep(.35, .6, c.r) * .8; col = mix(col, vec3(.86, .93, .97), clamp(foam, 0., 1.) * .75);
  float al = mix(.55, .94, deep) * smoothstep(-.03, .05, vD); al = max(al, clamp(foam, 0., 1.) * .8 * smoothstep(-.03, .02, vD));
  float s = shroud(p) * smoothstep(-3.2, .4, uMap.y - max(abs(p.x - p.y), abs(p.x + p.y - uMap.x)));
  gl_FragColor = vec4(col * s, al);
  #include <colorspace_fragment>
}`;
