import * as THREE from 'three';
import type { Part } from '../art/kit.ts';

/** Values that every material shares. */
export const shared = {
  uN: { value: null as THREE.DataTexture | null }, uSign: { value: null as THREE.Texture | null }, uLeaf: { value: null as THREE.Texture | null }, uTurf: { value: null as THREE.Texture | null }, uNd: { value: null as THREE.Texture | null }, uFog: { value: null as THREE.Texture | null }, uFogK: { value: new THREE.Vector2(0, 0) }, uT: { value: 0 },
  /** Colour of the dust that settles on everything. */
  uDust: { value: new THREE.Color(0.3, 0.25, 0.17) },
  /** How much snow lies on everything: 0 or 1. */
  uSnow: { value: 0 },
};

/** For slow computers: the same picture with less relief and fewer marks of use. */
export const lite = { on: false };

/** Four kinds of noise in the channels of one picture that repeats without a seam. */
export function noiseTexture(size = 256): THREE.DataTexture {
  const d = new Uint8Array(size * size * 4), h = (x: number, y: number, s: number) => { let n = Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(s, 1274126177); n = Math.imul(n ^ (n >>> 13), 1274126177); return ((n ^ (n >>> 16)) >>> 0) / 4294967296; };
  const val = (x: number, y: number, c: number, s: number) => { const X = Math.floor(x), Y = Math.floor(y), u = x - X, v = y - Y, U = u * u * (3 - 2 * u), V = v * v * (3 - 2 * v), g = (i: number, j: number) => h((X + i) % c, (Y + j) % c, s); return (g(0, 0) * (1 - U) + g(1, 0) * U) * (1 - V) + (g(0, 1) * (1 - U) + g(1, 1) * U) * V; };
  const fbm = (x: number, y: number, c: number, s: number) => { let t = 0, a = 0.5, k = c; for (let i = 0; i < 5 && k <= size; i++) { t += a * val((x * k) / size, (y * k) / size, k, s + i); a *= 0.55; k *= 2; } return t / 1.03; };
  const cell = (x: number, y: number, c: number, s: number) => { const px = (x * c) / size, py = (y * c) / size, X = Math.floor(px), Y = Math.floor(py); let a = 9, b = 9; for (let j = -1; j < 2; j++) for (let i = -1; i < 2; i++) { const cx = (X + i + c) % c, cy = (Y + j + c) % c, dx = X + i + h(cx, cy, s) - px, dy = Y + j + h(cx, cy, s + 9) - py, q = dx * dx + dy * dy; if (q < a) { b = a; a = q; } else if (q < b) b = q; } return Math.min(1, (Math.sqrt(b) - Math.sqrt(a)) * 1.6); };
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) { const i = (y * size + x) * 4; d[i] = fbm(x, y, 4, 1) * 255; d[i + 1] = (fbm(x, y, 32, 21) * 0.6 + h(x, y, 5) * 0.4) * 255; d[i + 2] = cell(x, y, 14, 40) * 255; d[i + 3] = fbm(x + 77, y + 31, 7, 60) * 255; }
  const t = new THREE.DataTexture(d, size, size, THREE.RGBAFormat); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 4; t.needsUpdate = true; return t;
}

/** The dark of unexplored ground, the same for everything that is drawn. */
export const FOG_GLSL = 'uniform sampler2D uFog; uniform vec2 uFogK; float shroud(vec2 p) { return uFogK.x > 0. ? texture2D(uFog, p * uFogK.x).r : 1.; }';
/** Tilts the surface by a height, so that bolts, seams and bark catch the light. */
export const BUMP_GLSL = 'vec3 bumped(vec3 pos, vec3 n, float h) { vec3 sx = dFdx(pos), sy = dFdy(pos), r1 = cross(sy, n), r2 = cross(n, sx); float det = dot(sx, r1); return normalize(abs(det) * n - sign(det) * (dFdx(h) * r1 + dFdy(h) * r2)); }';

// pieces rise out of the ground one after the other while a building unfolds
const RISE = 'if (iState.x < 1.) { float g = clamp((iState.x * 1.45 - aExt.y) / .45, 0., 1.); transformed.y -= (1. - g) * (1. - g) * 3.4; }';
/** Bunches of leaves always face whoever looks at them, be it the camera or the sun. Leaves, branches and grass move in the wind. */
const GROW = (flip: string) => `float kind = floor(aMat.x * 255. + .5);
if (kind == 30.) { mat3 im = mat3(instanceMatrix); vec3 iv = 1. / vec3(dot(im[0], im[0]), dot(im[1], im[1]), dot(im[2], im[2])), rw = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]), uw = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]); transformed += (rw * im) * iv * aFace.x * ${flip}16. + (uw * im) * iv * aFace.y * 16.; }
if (kind == 28. || kind >= 30.) { float w = instanceMatrix[3][0] * .7 + instanceMatrix[3][2] * .4; transformed.xz += vec2(sin(uT * 1.3 + w), cos(uT * 1.1 + w)) * .014 * position.y * position.y; }`;
/** Leaves, needles and painted signs are cut out of flat pieces. Above 0 there is something. */
const CUT_GLSL = `uniform sampler2D uLeaf;
vec4 foliage(int pat, vec4 f) {
  if (pat == 30) { float a = f.z * 1.7; vec2 p = mat2(cos(a), sin(a), -sin(a), cos(a)) * f.xy / f.w * .98; return texture2D(uLeaf, vec2(.125 + p.x * .125 + mod(floor(f.z + .5), 2.) * .25, .25 + p.y * .25)); }
  return texture2D(uLeaf, vec2((f.x / f.z + (pat == 32 ? 1. : 0.)) * .5, .75 + clamp(f.y / f.w, -1., 1.) * .245));
}
float cutout(int pat, vec4 f) {
  if (pat > 32) return 1.;
  if (pat > 29) return foliage(pat, f).r - .4;
  return texture2D(uSign, (vec2(mod(floor(f.z), 8.), 3. - floor(f.z / 8.)) + .03 + f.xy * .94) / vec2(8., 4.)).r - .5;
}`;

const VERT_HEAD = `uniform float uT; attribute vec4 aCol; attribute vec4 aMat; attribute vec4 aExt; attribute vec4 aFace; attribute vec3 iTeam; attribute vec4 iState;
varying vec3 vObj; varying vec3 vObjN; varying vec4 vCol; flat varying vec4 vMat; varying vec2 vWp; flat varying vec4 vTeam; flat varying vec4 vState; varying vec4 vFc; varying float vUp;`;
const FRAG_HEAD = `uniform sampler2D uN; uniform sampler2D uSign; uniform float uT; uniform vec3 uDust; uniform float uSnow; ${FOG_GLSL}
varying vec3 vObj; varying vec3 vObjN; varying vec4 vCol; flat varying vec4 vMat; varying vec2 vWp; flat varying vec4 vTeam; flat varying vec4 vState; varying vec4 vFc; varying float vUp;
${BUMP_GLSL}
${CUT_GLSL}
float rnd(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
// a line of half width w at the distance d: when it gets too thin for the screen it fades instead of flickering
float seam(float d, float w, float px) { return clamp((w - d) / px + .5, 0., 1.) * min(1., 2. * w / px); }`;

const PAINT = `
int pat = int(vMat.x * 255. + .5); float cover = 1.;
if (pat == 37 && fract(vObj.y * 24. - uT * .35) < .4) discard;
if (pat >= 29 && pat < 33) { cover = cutout(pat, vFc); cover = clamp(cover / max(fwidth(cover), pat > 29 ? .22 : .0001) + .5, 0., 1.); if (cover < .3) discard; }
vec3 nn = normalize(vObjN), an = abs(nn); vec2 q = an.y > .72 ? vObj.xz : (an.x > an.z ? vObj.zy : vObj.xy), f = vFc.xy;
bool rim = vFc.z >= 0. && vFc.z < .0005; float e = vFc.z < 0. ? vFc.w : min(vFc.z - abs(f.x), vFc.w - abs(f.y)), px = max(.0004, max(fwidth(f.x), fwidth(f.y))), up = smoothstep(.55, .95, nn.y), side = 1. - smoothstep(.3, .8, an.y);
vec4 n1 = texture2D(uN, q * .31), n2 = texture2D(uN, q * 1.7 + .31);
#ifdef LITE
vec4 n3 = n2.gbra;
#else
vec4 n3 = texture2D(uN, q * 6.3 + .7);
#endif
vec3 c = pow(vCol.rgb, vec3(2.2)); if (vTeam.w > .5) { vec3 t = vTeam.rgb; c *= mix(vec3(dot(t, vec3(.3, .59, .11))), t, .77) * .66; }
float ro = vMat.y, me = vMat.z, wear = vMat.w, ao = vCol.a, dmg = vState.y, bh = 0., k = 0., l = 0.; vec3 em = vec3(0.);
if (pat < 10) {
  if (rim) {}
  else if (pat == 1) { // sheets with seams and screws along them
    vec2 s = vec2(.36, .28), g = f / s + .5, d = (.5 - abs(fract(g) - .5)) * s; float m = min(d.x, d.y); l = seam(m, .0032, px) * step(.03, e); float t = d.x < d.y ? f.y : f.x; k = length(vec2((fract(t / .05) - .5) * .05, m - .015)); k = clamp((.0055 - k) / px + .5, 0., 1.) * min(1., .011 / px) * step(.012, e);
    c *= (1. - .55 * l) * (.95 + .1 * rnd(floor(g))) * (1. + .15 * k); bh += k * .003 - l * .005;
  }
  else if (pat == 2) { l = seam(abs(e - .011), .004, px); c *= 1. - .14 * l; bh += (n3.g - .5) * .005 + (n3.r - .5) * .004 + l * .003; } // rolled and cast armour with welds
  else if (pat == 3) { k = cos(f.x / .062 * 6.28318); float a = clamp(1.5 - px / .022, 0., 1.); l = seam(abs(fract(f.x / .496) - .5) * .496, .003, px); c *= (1. - .16 * (.5 - .5 * k) * a) * (1. - .4 * l); bh += k * .0065 * a; }
  else if (pat == 5) { k = (f.x + f.y) / .17; float w = fwidth(k) + .02; k = abs(fract(k) - .5) * 2.; c = mix(vec3(.014), c, smoothstep(.5 - w, .5 + w, k)); }
  else if (pat == 6) { k = fract(f.y / .04); float a = clamp(1.5 - px / .016, 0., 1.) * smoothstep(.006, .012, e); c *= mix(mix(1., .55, step(.012, e)), .1 + 1.05 * smoothstep(.2, .7, k), a); bh += k * .014 * a; }
  else if (pat == 7) { // links of a track; vState.z moves them
    float a = clamp(1.6 - px / .024, 0., 1.), t = abs(f.y) / max(vFc.w, .01); k = fract(f.x * 17. - vState.z * 2.); l = smoothstep(.0, .1, k) * smoothstep(1., .9, k); float g = smoothstep(.36, .44, k) * smoothstep(.66, .58, k) * step(t, .82);
    c *= mix(.75, .22 + .8 * l, a); c = mix(c, vec3(.27, .26, .25), g * a * .75); me = mix(me, .9, g * a); bh += (l * .006 + g * .008) * a; c = mix(c, uDust * .5, .5 * n2.r * (1. - g * a));
  }
  else if (pat == 8) { // wheels: rubber, rim, holes and bolts; they roll
    float r = length(f), R = r + vFc.w, t = r / R, T = mix(.83, .64, vMat.z), a = atan(f.y, f.x) + (vObjN.z > 0. ? 1. : -1.) * vState.z / (8.5 * R), w = px / R; me = 0.;
    float hole = 1. - smoothstep(.075, .075 + w, length(vec2((abs(fract(a * .95493) - .5)) * 1.0472 * .44, t - .44))), bolt = 1. - smoothstep(.03, .03 + w, length(vec2((abs(fract(a * 1.2732) - .5)) * .7854 * .22, t - .22)));
    if (t > T) { c = vec3(.021, .02, .019) * (.8 + .5 * n2.r); ro = .95; bh = -abs(t - (T + 1.) * .5) * .03; } else { c *= (.8 + .25 * smoothstep(.17, .12, t)) * (1. - .85 * hole) * (1. + .3 * bolt); bh = .012 * smoothstep(.16, .12, t) + .012 * smoothstep(T - .12, T, t) - .01 * hole + .004 * bolt; } l = smoothstep(.03 + w, .0, abs(t - T)); c *= 1. - .7 * l;
  }
  else if (pat == 9) { vec2 g = abs(fract(f / .036) - .5); float a = clamp(1.5 - px / .02, 0., 1.); k = smoothstep(.36, .3, max(g.x, g.y)); c *= mix(.45, 1. - .9 * k, a); bh -= k * .004 * a; }
  if (pat == 4) { // three colours sprayed on with soft edges
    float z = texture2D(uN, q * .47 + .13).r + (n2.r - .5) * .1, y = texture2D(uN, q * .39 + .63).r + (n2.a - .5) * .1; c = mix(c, c * vec3(1.35, 1.24, 1.02), smoothstep(.54, .57, y)); c = mix(c, c * vec3(.42, .45, .42), smoothstep(.52, .55, z)); l = rim ? 0. : seam(abs(e - .011), .004, px); c *= 1. - .14 * l; bh += (n3.g - .5) * .004 + l * .003;
  }
}
else if (pat == 10) { c *= .72 + .42 * n2.r + .16 * (n3.g - .5); ro = clamp(ro + (n2.a - .5) * .5, .12, .9); k = smoothstep(.6, .8, n1.a * .5 + n2.r * .5 + wear * .12) * wear; c = mix(c, vec3(.16, .085, .045), k * .8); me *= 1. - k * .8; }
else if (pat == 11) { k = fract(f.x / .05 + abs(f.y) / max(vFc.w, .01) * .6); float a = clamp(1.6 - px / .02, 0., 1.); l = smoothstep(.0, .12, k) * smoothstep(.62, .5, k); c *= mix(.9, .55 + .7 * l, a) * (.85 + .4 * n2.r); bh += l * .009 * a; }
else if (pat == 12) { // concrete: joints, cracks, stains
  c *= .8 + .3 * n2.r + .16 * (n3.g - .5); vec2 d = .5 - abs(fract(q) - .5); l = seam(min(d.x, d.y), .007, px) * up; if (side > .5 && !rim) l = max(l, seam(abs(fract(f.y / .34) - .5) * .34, .003, px) * .5); c *= 1. - .5 * l; bh -= .006 * l;
  k = smoothstep(.05, .0, texture2D(uN, q * .37 + n2.ra * .05).b) * smoothstep(.48, .62, n1.a); c *= 1. - .5 * k; bh -= .004 * k; c *= 1. - .4 * up * smoothstep(.55, .72, texture2D(uN, q * .55 + .2).a) * wear; bh += n3.g * .0025; c *= 1. + .12 * smoothstep(.02, .0, e);
}
else if (pat == 13) { vec2 B = vec2(.076, .028), g = f / B; g.x += .5 * mod(floor(g.y), 2.); vec2 d = (.5 - abs(fract(g) - .5)) * B; float a = clamp(1.7 - px / .017, 0., 1.); l = rim ? 0. : (1. - smoothstep(.002, .0035 + px * .5, min(d.x, d.y))) * a; float r = rnd(floor(g)); c *= mix(.95, .66 + .5 * r, a) * (.8 + .34 * n2.r); c = mix(c, c * vec3(.5, .48, .5), step(.9, r) * a); c = mix(c, vec3(.25, .225, .19), l * .75); bh -= l * .005; }
else if (pat == 14) { vec2 B = vec2(.07, .08), g = f / B; g.x += .5 * mod(floor(g.y), 2.); vec2 d = fract(g); float a = clamp(1.6 - px / .03, 0., 1.); c *= mix(.92, (.68 + .5 * rnd(floor(g))) * (.55 + .5 * smoothstep(.0, .3, d.y)), a) * (.78 + .4 * n2.r); bh += (.012 * (1. - d.y) + .006 * sqrt(max(0., 1. - pow(d.x * 2. - 1., 2.)))) * a; c = mix(c, vec3(.075, .08, .04), .55 * smoothstep(.55, .72, n1.a)); }
else if (pat == 15 || pat == 16) { // painted walls, with rows of windows if asked for
  c *= .84 + .26 * n2.r + .1 * (n3.g - .5); bh += n3.g * .002; k = smoothstep(.64, .67, n1.a * .62 + n2.r * .38) * wear; vec2 b = q / vec2(.076, .028); b.x += .5 * mod(floor(b.y), 2.); c = mix(c, vec3(.16, .075, .05) * (.6 + .6 * rnd(floor(b))), k); bh -= k * .004;
  if (pat == 16 && up < .5 && !rim) {
    vec2 S = vFc.zw * 2., N = max(vec2(1.), floor(S / vec2(.26, .3) + .15)), C = S / N, g = (f / S + .5) * N, id = floor(g) + floor(vObj.xz * 2.) * .13, p = (fract(g) - .5) * C, H = min(vec2(.066, .088), C * .36); p.y -= .008; vec2 d = H - abs(p); float in1 = min(d.x, d.y), r = rnd(floor(g) + floor(vFc.zw * 4. + .3) * 7.);
    float glass = smoothstep(.009 - px * .5, .009 + px * .5, in1) * (1. - seam(abs(p.x), .004, px)) * (1. - seam(abs(p.y - H.y * .3), .004, px)), frame = smoothstep(-px * .5, px * .5, in1);
    float sill = smoothstep(px, .0, abs(p.y + H.y + .01) - .01) * step(abs(p.x), H.x + .016); c = mix(c, c * .55, smoothstep(.0, -.09, p.y + H.y) * smoothstep(.02, .0, abs(p.x) - H.x) * step(p.y, -H.y) * .5 * n2.g * 1.6); c = mix(c, vec3(.42, .4, .36), sill * .7); bh += sill * .012 - frame * .012;
    c = mix(c, vec3(.2, .19, .17), frame); vec3 v = mix(vec3(.012, .016, .02), vec3(.14, .19, .24), smoothstep(-.1, .16, p.y + p.x * .5 + (r - .5) * .1)); if (r > .55) v = mix(v, vec3(.3, .28, .24) * (.6 + .4 * step(.5, fract(p.y * 90.))), step(H.y * (1.6 * r - 1.3), p.y) * .75); v *= .35 + .65 * smoothstep(.0, .05, H.y - p.y) * smoothstep(-.0, .03, H.x + p.x);
    c = mix(c, v, glass); ro = mix(ro, .09, glass); me = mix(0., .35, glass); em += glass * step(.93, fract(r * 7.7)) * vec3(1., .6, .26) * .5; wear *= 1. - frame;
  }
}
else if (pat == 17) { k = f.y / .06; l = rim ? 0. : seam((.5 - abs(fract(k) - .5)) * .06, .003, px); c *= (.58 + .75 * texture2D(uN, vec2(q.x * .6, q.y * 6.)).g) * (.82 + .3 * rnd(vec2(floor(k), 3.))) * (1. - .6 * l); bh -= l * .005; bh += texture2D(uN, vec2(f.x * .8, f.y * 7.)).g * .005; }
else if (pat == 18) { c *= .55 + .55 * n3.g + .4 * n2.r; bh += n3.g * .005; k = smoothstep(.045, .0, texture2D(uN, q * .28 + n2.ra * .03).b); c *= 1. - .5 * k; c *= 1. - .3 * smoothstep(.55, .7, n1.a); }
else if (pat == 19) { l = texture2D(uN, vec2(q.x * .45, q.y * .9) + n2.ra * .1).b; k = smoothstep(.0, .13, l); c *= (.55 + .5 * k) * (.55 + .75 * n2.r) * (.8 + .4 * n3.g); bh += k * .01 + n2.r * .035 + n3.r * .01; c = mix(c, vec3(.1, .11, .05), up * smoothstep(.5, .68, n1.r) * .45); c *= 1. + .2 * up; }
else if (pat == 20) { l = n2.b; k = smoothstep(.0, .15, l); c *= (.5 + .55 * k) * (.6 + .7 * n2.r); float g = smoothstep(.56, .64, n3.r * .55 + n2.a * .5) * wear; c = mix(c, vec3(.78, .5, .13) * (.6 + .5 * n3.g), g); me = mix(0., .8, g); ro = mix(.9, .38, g); bh += k * .008 + n2.r * .02 + g * .006; }
else if (pat == 21) { c *= .74 + .3 * n2.r + .2 * n3.g; bh += n2.r * .014 + n3.g * .002; }
else if (pat == 22) { float z = texture2D(uN, q * 2.1 + .2).r, y = texture2D(uN, q * 2.7 + .6).r; c = mix(c, c * vec3(1.5, 1.36, 1.1), smoothstep(.54, .58, y)); c = mix(c, c * vec3(.4, .4, .36), smoothstep(.53, .57, z)); c *= .85 + .3 * n3.g; bh += n2.r * .012; }
else if (pat == 23) c *= .9 + .2 * n2.r;
else if (pat == 24) { k = texture2D(uN, vec2(q.x * 1.6, q.y * 5.)).g; c *= .5 + .95 * k; bh += k * .008; }
else if (pat == 25) { c *= .55 + .9 * smoothstep(-.6, .7, nn.y + (n1.r - .5) * .8); if (wear > .5) { c *= .4 + 1.3 * smoothstep(.02, .34, vUp); em += c * .16; } }
else if (pat == 26) { em += c * wear * 1.7 * (vState.w == 2. ? .05 : 1.); c *= .6; }
else if (pat == 27) { vec2 g = .5 - abs(fract(f / .075) - .5); l = seam(min(g.x, g.y) * .075, .0025, px); c = mix(c * (.7 + .6 * rnd(floor(f / .075))), vec3(.45), l * .6); }
else if (pat == 28) c *= .6 + .6 * n2.g + .5 * smoothstep(.0, .2, vUp);
else if (pat == 29) c *= .8 + .3 * n2.r;
else if (pat > 32) { // high technology
  float on = vState.w == 2. ? .06 : 1., big = step(.05, min(vFc.z, vFc.w)); vec3 hot = vMat.w > .5 ? vec3(1., .2, .03) : vec3(.08, .56, 1.); wear = 0.;
  if (pat == 33) { // plates of different sizes, some with a narrow light
    vec2 s = vec2(.46, .32), g = f / s + .5; g.x += .37 * mod(floor(g.y), 3.); vec2 d = (.5 - abs(fract(g) - .5)) * s; float r = rnd(floor(g) + floor(vFc.zw * 5.)); l = rim ? 0. : seam(min(d.x, d.y), .0036, px) * step(.02, e); c *= (.88 + .2 * r) * (1. - .55 * l) * (.93 + .1 * n2.r + .06 * n1.a); bh -= l * .006; ro = clamp(ro + (n2.a - .5) * .16, .12, .9);
    k = rim ? 0. : big * step(.7, r) * seam(abs(fract(g.y) - .5) * s.y, .0075, px) * step(abs(fract(g.x) - .5), .27) * step(.02, e); c = mix(c, vec3(.01), k); em += hot * k * 1.1 * on;
  } else if (pat == 34) { // cells of an energy panel
    vec2 h = f / .085, R = vec2(1., 1.7320508), a = mod(h, R) - R * .5, b = mod(h - R * .5, R) - R * .5, v = dot(a, a) < dot(b, b) ? a : b, id = h - v; float t = max(dot(abs(v), vec2(.5, .8660254)), abs(v.x)); l = seam((.5 - t) * .085, .0036, px); float r = rnd(floor(id * 3.1)); c *= .7 + .6 * r; em += hot * (.5 * l + .5 * step(.62, r) * (.35 + .65 * pow(.5 + .5 * sin(uT * 1.3 + r * 40.), 3.)) * (1. - l)) * on;
  } else if (pat == 35) { // narrow windows, storey over storey
    float H = .15, y = f.y / H + .5, row = floor(y), Y = abs(fract(y) - .5) * H, x = f.x / .17 + row * .37, r = rnd(vec2(floor(x), row) + floor(vFc.zw * 6.)); k = rim ? 0. : side * seam(Y, .021, px) * smoothstep(.0, .012, e - .02) * smoothstep(.02, .05, .5 - abs(fract(x) - .5)); c = mix(c * (.93 + .1 * n2.r), vec3(.012, .016, .022), k); ro = mix(ro, .08, k); me = mix(me, .5, k); em += k * step(.45, r) * mix(vec3(1., .72, .4), hot, .55) * (.25 + .5 * r) * on; l = rim ? 0. : seam(abs(Y - .034), .003, px) * side; c *= 1. - .5 * l;
  } else if (pat == 36) { em += c * (.7 + 1.5 * pow(.5 + .5 * sin((vObj.x + vObj.y * 1.3 + vObj.z) * 7. - uT * 4.), 6.)) * on; c *= .4; }
  else { em += c * (.8 + .25 * sin(uT * 11.)) * on; c = vec3(0.); }
}
else { // leaves and needles, lighter towards the ends of the branches
  vec4 t = foliage(pat, vFc); t.gb /= max(t.r, .2); float v = rnd(floor(vWp * 1.3)); c *= (.36 + .86 * t.g) * mix(vec3(1.12, 1., .8), vec3(.9, 1., 1.05), clamp(v * .6 + t.b * .4, 0., 1.)); if (pat == 31) c *= .6 + .6 * smoothstep(.1, .9, f.x / vFc.z);
}
// time leaves its marks: chipped edges, rust, rain, dust, and dirt where nobody cleans
if (pat < 10) {
  float n = n3.r * .42 + n2.g * .3 + n1.a * .42 - .07, rusty = smoothstep(.5, 1., wear) * (.35 + .65 * n2.a), chip = smoothstep(-px * .5 - .001, px * .5 + .001, wear * .05 * smoothstep(.62 - .2 * wear, .8, n) - max(e, 0.) - .0015); chip = max(chip * .9, smoothstep(.8, .84, n3.g * .5 + n2.a * .62) * wear * .7); if (pat > 6) chip *= .3;
  c *= .84 + .3 * n1.r; c = mix(c, mix(vec3(.19, .185, .18), vec3(.13, .055, .024), rusty), chip); me = mix(me, .75 * (1. - rusty), chip); ro = mix(ro, .42 + .45 * rusty, chip); bh -= chip * .0015;
#ifndef LITE
  if (!rim) { float s = texture2D(uN, vec2(q.x * 2.3 + .2, q.y * .22)).g; c = mix(c, vec3(.075, .05, .03), side * smoothstep(.5, .78, s) * wear * .6 * (.35 + .65 * exp(-max(0., min(vFc.w, 9.) - f.y) * 6.))); }
#endif
}
#ifndef LITE
else if (pat > 11 && pat < 20) { float s = texture2D(uN, vec2(q.x * 1.7 + .2, q.y * .17)).g; c *= 1. - side * smoothstep(.5, .8, s) * (.2 + .4 * wear); }
#endif
if (pat < 25 || pat == 33 || pat == 35) {
  float low = smoothstep(.34, .03, vUp + (n2.r - .5) * .2); k = low * smoothstep(.3, .62, n1.r * .45 + n2.r * .55) * (pat < 12 ? .75 : pat > 32 ? .22 : .4); c = mix(c, uDust * .62, k); me *= 1. - k; ro = mix(ro, .96, k); bh *= 1. - k * .5;
  c = mix(c, uDust, up * (.03 + .11 * n1.a)); c = mix(c, vec3(.05, .042, .033), (1. - ao) * (1. - ao) * .5);
}
if (uSnow > 0. && pat != 20 && pat != 26 && pat != 7 && pat != 8) { k = pat == 28 ? .85 * smoothstep(.02, .1, vUp + n2.r * .1) : pat < 25 || pat == 33 || pat == 35 ? smoothstep(.5, .57, n1.r * .5 + n2.r * .38 + .12 * n3.g + (vTeam.w > .5 ? -.05 : .02)) * smoothstep(.45, .8, nn.y) * .9 : 0.; c = mix(c, vec3(.74, .79, .86), k); ro = mix(ro, .9, k); me *= 1. - k; }
if (dmg > 0. && pat != 29) { float s = smoothstep(.72 - dmg * .55, .82 - dmg * .5, n1.a * .55 + n2.r * .5); c = mix(c, vec3(.022, .02, .018), s * .92); em *= 1. - s; ro = mix(ro, .95, s); me *= 1. - s; if (dmg > .5) em += vec3(1.4, .32, .05) * smoothstep(.55, .75, n2.g) * s * (dmg - .5) * (.6 + .4 * sin(uT * 5. + vObj.x * 9.)); }
c *= mix(.76, 1., ao);
if (vState.w == 1.) { float p = .5 + .5 * sin(uT * 5. + (vWp.x + vWp.y) * 3.); c = mix(c, vec3(.05, .01, .012), .82); em = vec3(.75, .05, .03) * (.25 + .5 * p); me = .9; ro = .25; }
else if (vState.w == 3.) { float p = .5 + .5 * sin(uT * 3. + vObj.y * 14.); c = mix(c, vec3(.3, .7, .75), .45); em += vec3(.05, .3, .35) * p; }
else if (vState.w == 4.) em += vec3(.9, .9, 1.);`;

function patch(m: THREE.MeshStandardMaterial, extra = '') {
  m.onBeforeCompile = s => {
    Object.assign(s.uniforms, shared);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\n' + VERT_HEAD)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
vObj = position; vObjN = normal; vCol = aCol; vMat = aMat; vState = iState; vTeam = vec4(iTeam, aExt.x); vFc = aFace * 16.; vUp = aExt.z * 3.1875; ${GROW('')} ${RISE}`)
      .replace('#include <project_vertex>', '#include <project_vertex>\nvec4 wp4 = vec4(transformed, 1.);\n#ifdef USE_INSTANCING\nwp4 = instanceMatrix * wp4;\n#endif\nvWp = (modelMatrix * wp4).xz;');
    s.fragmentShader = (lite.on ? '#define LITE\n' : '') + s.fragmentShader.replace('#include <common>', '#include <common>\n' + FRAG_HEAD)
      .replace('#include <color_fragment>', PAINT + '\ndiffuseColor.rgb = c;')
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = ro;').replace('#include <metalnessmap_fragment>', 'float metalnessFactor = me;')
      .replace('#include <normal_fragment_maps>', '#ifndef LITE\nif (pat < 25 || pat > 32) normal = bumped(-vViewPosition, normal, bh); else\n#endif\nif (pat == 30) normal = normalize(normal + vec3(vFc.xy / vFc.w * .35, .2));')
      .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance += em;')
      .replace('#include <aomap_fragment>', 'reflectedLight.indirectDiffuse *= mix(.22, 1., ao); reflectedLight.indirectSpecular *= ao * ao;')
      .replace('#include <opaque_fragment>', `outgoingLight *= shroud(vWp); ${extra}\n#include <opaque_fragment>\ngl_FragColor.a *= cover;`);
  };
  return m;
}
export const skin = () => patch(new THREE.MeshStandardMaterial({ alphaToCoverage: true, fog: false }));
/** The see-through picture of a building that is being placed. */
export const ghost = () => { const m = patch(new THREE.MeshStandardMaterial({ transparent: true, opacity: 0.62, depthWrite: true }), 'diffuseColor.a = opacity; outgoingLight = outgoingLight * .7 + vTeam.rgb * .12;'); m.customProgramCacheKey = () => 'ghost'; return m; };
export const shade = () => {
  const m = new THREE.MeshDepthMaterial(); m.onBeforeCompile = s => {
    Object.assign(s.uniforms, shared); s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform float uT; attribute vec4 aMat; attribute vec4 aExt; attribute vec4 aFace; attribute vec4 iState; flat varying float vKind; varying vec4 vFc;').replace('#include <begin_vertex>', `#include <begin_vertex>\nvKind = aMat.x; vFc = aFace * 16.; ${GROW('-')} ${RISE}`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nuniform sampler2D uN; uniform sampler2D uSign; flat varying float vKind; varying vec4 vFc;\n${CUT_GLSL}`).replace('void main() {', 'void main() { int pat = int(vKind * 255. + .5); if (pat == 29 || pat > 29 && cutout(pat, vFc) < 0.) discard;');
  }; return m;
};

/** Turns a part from the modelling kit into something the graphics card can draw. */
export function geometry(p: Part): THREE.BufferGeometry {
  const g = new THREE.BufferGeometry(), n = p.pos.length / 3, col = new Uint8Array(n * 4), nrm = new Int8Array(n * 4), ext = new Uint8Array(n * 4), face = new Int16Array(n * 4);
  for (let i = 0; i < n; i++) { for (let k = 0; k < 3; k++) { col[i * 4 + k] = p.col[i * 3 + k]; nrm[i * 4 + k] = Math.round(p.nrm[i * 3 + k] * 127); ext[i * 4 + k] = p.ext[i * 3 + k]; } col[i * 4 + 3] = p.ao ? p.ao[i] : 255; for (let k = 0; k < 4; k++) face[i * 4 + k] = Math.round(p.face[i * 4 + k] * 2047.9375); }
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(p.pos), 3)); g.setAttribute('normal', new THREE.BufferAttribute(nrm, 4, true));
  g.setAttribute('aCol', new THREE.BufferAttribute(col, 4, true)); g.setAttribute('aMat', new THREE.BufferAttribute(new Uint8Array(p.mat), 4, true)); g.setAttribute('aExt', new THREE.BufferAttribute(ext, 4, true)); g.setAttribute('aFace', new THREE.BufferAttribute(face, 4, true));
  g.setIndex(new THREE.BufferAttribute(n > 65535 ? new Uint32Array(p.idx) : new Uint16Array(p.idx), 1)); return g;
}
