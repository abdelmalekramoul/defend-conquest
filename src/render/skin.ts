import * as THREE from 'three';
import type { Part } from '../art/kit.ts';

/** Values that every material shares. */
export const shared = {
  uN: { value: null as THREE.Texture | null }, uFog: { value: null as THREE.Texture | null }, uFogK: { value: new THREE.Vector2(0, 0) }, uT: { value: 0 },
};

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

// pieces rise out of the ground one after the other while a building unfolds
const VERT_HEAD = `attribute vec4 aCol; attribute vec4 aMat; attribute vec2 aExt; attribute vec3 iTeam; attribute vec4 iState;
varying vec3 vObj; varying vec3 vObjN; varying vec4 vCol; flat varying vec4 vMat; varying vec2 vWp; flat varying vec4 vTeam; flat varying vec4 vState;`;
const RISE = 'if (iState.x < 1.) { float g = clamp((iState.x * 1.45 - aExt.y) / .45, 0., 1.); transformed.y -= (1. - g) * (1. - g) * 3.4; }';

const PAINT = `
vec3 an = abs(vObjN); vec2 q = an.y > .72 ? vObj.xz : (an.x > an.z ? vObj.zy : vObj.xy); float up = step(.72, vObjN.y), px = max(fwidth(q.x), fwidth(q.y));
vec4 n1 = texture2D(uN, q * .31), n2 = texture2D(uN, q * 1.7);
vec3 c = pow(vCol.rgb, vec3(2.2)); if (vTeam.w > .5) c *= vTeam.rgb;
float ro = vMat.y, me = vMat.z, ao = vCol.a, dmg = vState.y; vec3 em = vec3(0.); int pat = int(vMat.x * 255. + .5);
if (pat == 1) { vec2 k = q * 3.1 + .13, f = abs(fract(k) - .5); float l = smoothstep(.5 - max(.028, px * 2.2), .5, max(f.x, f.y)) * clamp(1.4 - px * 14., 0., 1.); c *= (1. - .42 * l) * (.93 + .14 * fract(sin(dot(floor(k), vec2(12.9, 78.2))) * 43758.5)); }
else if (pat == 2) { vec2 f = abs(fract(q * 1.) - .5); c *= (.8 + .36 * n2.r) * (1. - .3 * smoothstep(.485, .5, max(f.x, f.y)) * up); c *= 1. - .22 * smoothstep(.55, .75, n1.a); }
else if (pat == 3) { float s = sin((an.y > .72 ? q.x : q.x) * 78.); c *= mix(1., .8 + .28 * s, clamp(1.6 - px * 26., 0., 1.)); }
else if (pat == 4) { if (up < .5) { vec2 k = q / vec2(.235, .3) + vec2(.5, .12), f = fract(k), id = floor(k); float w = step(.2, f.x) * step(f.x, .8) * step(.28, f.y) * step(f.y, .8), h = fract(sin(dot(id, vec2(41.3, 289.1))) * 43758.5); vec3 g = mix(vec3(.02, .05, .085), vec3(.16, .26, .34), smoothstep(.3, .9, f.y + f.x * .4)); c = mix(c * (.88 + .2 * n2.r), g, w); ro = mix(ro, .12, w); em += w * step(.66, h) * vec3(1., .66, .28) * .75; } else c *= .85 + .3 * n2.r; }
else if (pat == 5) { vec2 k = q / vec2(.17, .075); k.x += .5 * mod(floor(k.y), 2.); vec2 f = abs(fract(k) - .5); float l = max(smoothstep(.42, .5, f.x), smoothstep(.36, .5, f.y)) * clamp(1.5 - px * 20., 0., 1.); c = mix(c * (.78 + .5 * fract(sin(dot(floor(k), vec2(12.9, 78.2))) * 43758.5)), vec3(.3, .27, .24), l * .5) * (.8 + .3 * n2.r); }
else if (pat == 6) { c = mix(vec3(.02), c, step(.5, fract((q.x + q.y) * 3.6))) * (.8 + .3 * n2.r); }
else if (pat == 7) { c *= mix(.7, .4 + .95 * step(.45, fract((an.y > .72 ? q.x : q.y) * 13.)), clamp(1.5 - px * 16., 0., 1.)); }
else if (pat == 8) { float s = fract(vObj.x * 8.5 + vObj.y * 4. - vState.z); c *= .45 + .85 * smoothstep(.2, .4, s) * smoothstep(1., .8, s); }
else if (pat == 9) { em += c * vMat.w * 1.35 * (vState.w == 2. ? .06 : 1.); c *= .5; }
else if (pat == 10) { float g = smoothstep(-.2, 1.1, vObj.y * .8 + vObj.x * .5 + n1.r * .3); c = c * .6 + vec3(.25, .42, .55) * g * .45; }
else if (pat == 11) { c *= mix(.62, 1.12, smoothstep(.47, .53, n1.r)); }
else if (pat == 12) { vec2 k = q / vec2(.13, .1); k.x += .5 * mod(floor(k.y), 2.); vec2 f = fract(k); c *= (.62 + .5 * f.y) * (.85 + .3 * fract(sin(dot(floor(k), vec2(12.9, 78.2))) * 43758.5)); }
else if (pat == 13) { float l = texture2D(uN, q * 1.1 + .3).g, b = texture2D(uN, q * 3.3).g; c *= .35 + .75 * smoothstep(.25, .75, l) + .55 * smoothstep(.5, .8, b); }
else if (pat == 14) { float l = texture2D(uN, q * vec2(.5, 1.4)).b; c *= (.55 + .6 * smoothstep(.0, .35, l)) * (.7 + .55 * n2.r); }
else if (pat == 15) { vec2 f = abs(fract(q * 5.) - .5); c = c * (.7 + .8 * n1.r) + vec3(.35, .4, .5) * smoothstep(.44, .5, max(f.x, f.y)) * .5; }
else if (pat == 16) { c *= .75 + .45 * n2.g; }
else if (pat == 17) { float l = texture2D(uN, vec2(q.x * .35, q.y * 3.)).g; c *= .6 + .7 * l; }
// age: dirt on the walls, streaks below edges, soot when damaged
if (pat != 9 && pat != 13) { c *= mix(.8, 1.1, n1.r); if (up < .5) c *= 1. - .16 * smoothstep(.45, .8, texture2D(uN, vec2(q.x * 1.3, q.y * .13)).g); }
if (dmg > 0.) { float s = smoothstep(.72 - dmg * .55, .82 - dmg * .5, n1.a * .55 + n2.r * .5); c = mix(c, vec3(.022, .02, .018), s * .92); em *= 1. - s; ro = mix(ro, .95, s); me *= 1. - s; if (dmg > .5) em += vec3(1.4, .32, .05) * smoothstep(.55, .75, n2.g) * s * (dmg - .5) * (.6 + .4 * sin(uT * 5. + vObj.x * 9.)); }
c *= mix(.3, 1., ao);
if (vState.w == 1.) { float p = .5 + .5 * sin(uT * 5. + (vWp.x + vWp.y) * 3.); c = mix(c, vec3(.05, .01, .012), .82); em = vec3(.75, .05, .03) * (.25 + .5 * p); me = .9; ro = .25; }
else if (vState.w == 3.) { float p = .5 + .5 * sin(uT * 3. + vObj.y * 14.); c = mix(c, vec3(.3, .7, .75), .45); em += vec3(.05, .3, .35) * p; }
else if (vState.w == 4.) em += vec3(.9, .9, 1.);`;

function patch(m: THREE.MeshStandardMaterial, extra = '') {
  m.onBeforeCompile = s => {
    Object.assign(s.uniforms, shared);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform float uT;\n' + VERT_HEAD)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
vObj = position; vObjN = normal; vCol = aCol; vMat = aMat; vState = iState; vTeam = vec4(iTeam, aExt.x); ${RISE}
if (abs(aMat.x * 255. - 13.) < .5) { float w = instanceMatrix[3][0] * .7 + instanceMatrix[3][2] * .4; transformed.xz += vec2(sin(uT * 1.3 + w), cos(uT * 1.1 + w)) * .018 * position.y * position.y; }`)
      .replace('#include <project_vertex>', '#include <project_vertex>\nvec4 wp4 = vec4(transformed, 1.);\n#ifdef USE_INSTANCING\nwp4 = instanceMatrix * wp4;\n#endif\nvWp = (modelMatrix * wp4).xz;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nuniform sampler2D uN; uniform float uT; ${FOG_GLSL}\nvarying vec3 vObj; varying vec3 vObjN; varying vec4 vCol; flat varying vec4 vMat; varying vec2 vWp; flat varying vec4 vTeam; flat varying vec4 vState;`)
      .replace('#include <color_fragment>', PAINT + '\ndiffuseColor.rgb = c;')
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = ro;').replace('#include <metalnessmap_fragment>', 'float metalnessFactor = me;')
      .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance += em;')
      .replace('#include <opaque_fragment>', `outgoingLight *= shroud(vWp); ${extra}\n#include <opaque_fragment>`);
  };
  return m;
}
export const skin = () => patch(new THREE.MeshStandardMaterial({ envMapIntensity: 0.55 }));
/** The see-through picture of a building that is being placed. */
export const ghost = () => { const m = patch(new THREE.MeshStandardMaterial({ transparent: true, opacity: 0.62, depthWrite: true }), 'diffuseColor.a = opacity; outgoingLight = outgoingLight * .7 + vTeam.rgb * .12;'); m.customProgramCacheKey = () => 'ghost'; return m; };
export const shade = () => { const m = new THREE.MeshDepthMaterial(); m.onBeforeCompile = s => { s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec2 aExt; attribute vec4 iState;').replace('#include <begin_vertex>', `#include <begin_vertex>\n${RISE}`); }; return m; };

/** Turns a part from the modelling kit into something the graphics card can draw. */
export function geometry(p: Part): THREE.BufferGeometry {
  const g = new THREE.BufferGeometry(), n = p.pos.length / 3, col = new Uint8Array(n * 4), nrm = new Int8Array(n * 4);
  for (let i = 0; i < n; i++) { for (let k = 0; k < 3; k++) { col[i * 4 + k] = p.col[i * 3 + k]; nrm[i * 4 + k] = Math.round(p.nrm[i * 3 + k] * 127); } col[i * 4 + 3] = p.ao ? p.ao[i] : 255; }
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(p.pos), 3)); g.setAttribute('normal', new THREE.BufferAttribute(nrm, 4, true));
  g.setAttribute('aCol', new THREE.BufferAttribute(col, 4, true)); g.setAttribute('aMat', new THREE.BufferAttribute(new Uint8Array(p.mat), 4, true)); g.setAttribute('aExt', new THREE.BufferAttribute(new Uint8Array(p.ext), 2, true));
  g.setIndex(new THREE.BufferAttribute(n > 65535 ? new Uint32Array(p.idx) : new Uint16Array(p.idx), 1)); return g;
}
