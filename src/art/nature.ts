import { Model, type V3 } from './kit.ts';
import { shrub } from './bits.ts';
import type { Ink } from './palette.ts';

const rnd = (i: number, k = 1) => { const s = Math.sin(i * 127.1 + k * 311.7) * 43758.5453; return s - Math.floor(s); }, unit = (x: number, y: number, z: number): V3 => { const l = Math.hypot(x, y, z) || 1; return [x / l, y / l, z / l]; };
/** Tree with a round crown: a trunk that splits, and bunches of leaves on a few clouds around the branches. */
function broad(seed: number, h: number, r: number, bark: Ink, inks: [Ink, Ink, Ink], clouds = 9, tall = 0.95) {
  const m = new Model(2), k = h / 1.9, lean = (rnd(seed, 8) - 0.5) * 0.2, cy = h - r * tall * 0.92, top: V3 = [lean, cy - r * 0.15, -lean * 0.6]; m.tube([[0, -0.1, 0], [0, 0.06, 0], [lean * 0.3, h * 0.24, 0], top], [0.115 * k, 0.075 * k, 0.056 * k, 0.034 * k], bark, 7);
  m.lump(lean, cy, 0, r * 0.52, 'core', seed, { sy: tall * 0.9, seg: 5, cuts: 0 });
  for (let i = 0; i < clouds; i++) {
    const v = -0.34 + (1.28 * (i + 0.5)) / clouds, a = i * 2.4 + seed, q = Math.sqrt(Math.max(0, 1 - v * v)), o = r * (0.5 + rnd(i, seed + 5) * 0.22), c: V3 = [lean + Math.cos(a) * q * o, cy + v * r * 0.64 * tall, Math.sin(a) * q * o], R = r * (0.35 + rnd(i, seed) * 0.2); if (i < 4) m.tube([[lean * 0.6, h * 0.36, 0], [(c[0] + lean) * 0.45, (h * 0.36 + c[1]) * 0.52, c[2] * 0.45], c], [0.034 * k, 0.026 * k, 0.012 * k], bark, 4);
    for (let j = 0; j < 17; j++) { const y = 0.97 - (1.5 * (j + 0.5)) / 17, b = j * 2.4 + i, w = Math.sqrt(1 - y * y), d: V3 = [Math.cos(b) * w, y, Math.sin(b) * w]; if (d[0] * Math.cos(a) * q + d[2] * Math.sin(a) * q + d[1] * v < -0.28) continue; const g = 0.78 + rnd(j, i + seed) * 0.34, p: V3 = [c[0] + d[0] * R * g, c[1] + d[1] * R * g * 0.86, c[2] + d[2] * R * g], up = Math.max(0, Math.min(1, (p[1] - cy) / (r * tall * 1.9) + 0.5)), t = rnd(j + i * 17, seed + 3); m.leaves(p[0], p[1], p[2], r * (0.2 + 0.085 * rnd(j, i)), unit(d[0] * 0.75 + p[0] - c[0] + Math.cos(a) * q * 0.5, d[1] * 0.75 + v * 0.35 + 0.45, d[2] * 0.75 + Math.sin(a) * q * 0.5), t > 0.72 ? inks[2] : t > 0.36 ? inks[1] : inks[0], j + i * 5, (0.62 + 0.5 * up) * (0.95 + 0.1 * rnd(j, i + 9)) * (y < -0.2 ? 0.85 : 1)); }
  }
  return m.finish();
}
export const oak = () => broad(1, 1.95, 0.74, 'bark', ['lf3', 'lf1', 'lf2'], 10);
export const oak2 = () => broad(4, 1.65, 0.63, 'bark', ['lf1', 'lf3', 'lf2'], 9);
export const birch = () => broad(7, 1.9, 0.47, 'barkw', ['lf1', 'lf2', 'lf2'], 9, 1.45);
export const bush = () => { const m = new Model(2); shrub(m, 0, 0, 0, 0.24, 3); shrub(m, 0.2, 0, 0.12, 0.17, 8, 'lf2'); shrub(m, -0.14, 0, 0.18, 0.15, 5); return m.finish(); };
/** Fir: rings of branches that hang a little, longer at the bottom. */
function conifer(h: number, r: number, snow: boolean, seed: number) {
  const m = new Model(2), T = 10; m.cyl(0, -0.1, 0, 0.06 * h / 2.2, h * 0.94, 'bark', { r2: 0.012, seg: 6 }); m.cyl(0, h * 0.2, 0, r * 0.26, h * 0.62, 'core', { r2: 0.015, seg: 6 });
  for (let i = 0; i < T; i++) { const t = i / T, R = r * (Math.pow(1 - t, 0.9) * 0.95 + 0.08), y = h * (0.14 + t * 0.79), K = Math.round(9 - t * 4); for (let j = 0; j < K; j++) { const a = ((j + (i % 2) * 0.5) / K) * 6.283 + seed + (rnd(j, i + seed) - 0.5) * 0.5, l = R * (0.84 + rnd(j + 5, i + seed) * 0.3), c = Math.cos(a), s = Math.sin(a), hang = 0.2 + 0.18 * (1 - t) + rnd(j, i) * 0.08, pts: V3[] = [[c * 0.02, y + l * 0.24, s * 0.02], [c * l * 0.55, y + l * 0.08, s * l * 0.55], [c * l, y - l * hang, s * l]], w = [R * 0.2, R * 0.38 + 0.02, R * 0.2], n = unit(c * 0.7, 0.8, s * 0.7), e = (0.7 + t * 0.45) * (0.86 + rnd(j, i + 3) * 0.28); m.frond(pts, w, 'fir', n, 0.3, e); if (snow) m.frond(pts.map((p, z) => [p[0] * 0.97, p[1] + [0.03, 0.03, 0.02][z], p[2] * 0.97] as V3), w.map(q => q * 0.8), 'firs', n, 0.26, 0.95 + rnd(j, i) * 0.1, true); } }
  for (let j = 0; j < 3; j++) { const a = j * 2.094 + seed; m.frond([[0, h * 0.86, 0], [Math.cos(a) * 0.03, h * 0.94, Math.sin(a) * 0.03], [0, h * 1.02, 0]], [0.03, 0.045, 0.005], snow ? 'firs' : 'fir', unit(Math.cos(a), 0.6, Math.sin(a)), 0.1, 1.1); } return m.finish();
}
export const fir = () => conifer(2.25, 0.62, false, 0.3);
export const firsnow = () => conifer(2.25, 0.62, true, 0.3);
export const firsnow2 = () => conifer(1.7, 0.5, true, 1.1);
export function bare() {
  const m = new Model(2), grow = (p: V3, a: number, up: number, l: number, r: number, d: number, s: number) => { const q: V3 = [p[0] + Math.cos(a) * l * (1 - up), p[1] + l * up, p[2] + Math.sin(a) * l * (1 - up)], c: V3 = [(p[0] + q[0]) / 2 + (rnd(s, 7) - 0.5) * l * 0.16, (p[1] + q[1]) / 2, (p[2] + q[2]) / 2 + (rnd(s, 9) - 0.5) * l * 0.16]; m.tube([p, c, q], [r, r * 0.82, r * 0.64], 'bark', d > 2 ? 7 : d > 0 ? 5 : 3); if (d) for (let i = 0; i < 3; i++) grow(i ? q : c, a + (i - 1) * 1.7 + rnd(s, i) * 1.2, 0.5 + rnd(s + i, 3) * 0.32, l * (0.56 + rnd(s + i, 5) * 0.16), r * 0.56, d - 1, s * 3 + i + 1); };
  grow([0, -0.1, 0], 1, 0.94, 0.85, 0.068, 3, 1); return m.finish();
}
/** Date palm: a bent trunk, a crown of long leaves, and a few dry ones that hang. */
export function palm() {
  const m = new Model(2), t: V3[] = [], w: number[] = []; for (let i = 0; i <= 8; i++) { const k = i / 8; t.push([k * k * 0.4, -0.1 + k * 1.85, k * 0.08]); w.push(0.062 - k * 0.02 + (i % 2) * 0.006 + (i === 1 ? 0.012 : 0)); } m.tube(t, w, 'bark', 8); const c = t[8]; m.lump(c[0], c[1] + 0.02, c[2], 0.075, 'bark', 3, { seg: 4 }); for (let i = 0; i < 7; i++) { const a = i * 0.9; m.ball(c[0] + Math.cos(a) * 0.085, c[1] - 0.05 - (i % 2) * 0.05, c[2] + Math.sin(a) * 0.085, 0.034, i % 3 ? 'woo' : 'gold'); }
  for (let i = 0; i < 19; i++) { const dry = i > 14, a = i * 2.4 + 0.2, rise = dry ? -0.5 : 0.9 - (i / 15) * 0.85, L = (dry ? 0.5 : 0.92) + rnd(i) * 0.22, cs = Math.cos(a), sn = Math.sin(a), p: V3[] = [], q: number[] = []; for (let j = 0; j <= 4; j++) { const k = j / 4, x = L * k * (1 - Math.max(0, rise) * 0.22 * k); p.push([c[0] + cs * x, c[1] + 0.03 + L * (rise * 0.75 * k - k * k * (dry ? 0.5 : 0.72)), c[2] + sn * x]); q.push([0.02, 0.13, 0.17, 0.13, 0.02][j] * (dry ? 0.6 : 1)); } m.frond(p, q, dry ? 'pald' : 'pal', unit(cs * 0.3, 1, sn * 0.3), 0.5, dry ? 0.8 : 0.74 + rnd(i, 4) * 0.4); } return m.finish();
}
export function cactus() {
  const m = new Model(2), trunk = (pts: V3[], r: number) => { m.tube(pts, r, 'cac', 10, true); for (let i = 0; i < 6; i++) { const a = i * 1.047; m.tube(pts.map(p => [p[0] + Math.cos(a) * r, p[1], p[2] + Math.sin(a) * r] as V3), 0.012, 'cac', 3); } }; trunk([[0, -0.05, 0], [0, 0.5, 0], [0, 0.98, 0]], 0.095); for (const [s, y, h] of [[1, 0.36, 0.46], [-1, 0.5, 0.32]] as const) { m.tube([[0, y, 0], [s * 0.17, y + 0.02, s * 0.05], [s * 0.225, y + 0.09, s * 0.07], [s * 0.235, y + h, s * 0.075]], [0.06, 0.062, 0.062, 0.056], 'cac', 9, true); } for (let i = 0; i < 3; i++) m.ball(Math.cos(i * 2) * 0.04, 1.06, Math.sin(i * 2) * 0.04, 0.02, 'petb'); return m.finish();
}
const stones = (list: [number, number, number, number][], ink: Ink) => { const m = new Model(2); list.forEach(([x, z, r, s], i) => m.lump(x, r * 0.28, z, r, ink, i + s, { sy: 0.74, rough: 0.3, cuts: r > 0.2 ? 9 : 5, seg: r > 0.3 ? 10 : r > 0.2 ? 7 : r > 0.1 ? 5 : 3 })); return m.finish(); };
export const rock = () => stones([[0, 0, 0.42, 2], [0.4, 0.2, 0.22, 5], [-0.33, 0.33, 0.16, 1], [0.2, 0.44, 0.08, 7], [-0.46, 0.05, 0.07, 9]], 'rok');
export const rock2 = () => stones([[0, 0, 0.36, 7], [-0.37, -0.12, 0.26, 3], [0.33, 0.3, 0.13, 4], [-0.1, 0.42, 0.07, 6]], 'roks');
export const pebble = () => stones([[0, 0, 0.085, 2], [0.16, 0.06, 0.055, 5], [-0.08, 0.15, 0.045, 1], [0.05, -0.13, 0.035, 3]], 'rok');
const grass = (ink: Ink, n: number, h: number, extra?: (m: Model) => void) => { const m = new Model(2); for (let i = 0; i < n; i++) { const a = i * 2.4, d = 0.02 + rnd(i) * 0.12, x = Math.cos(a) * d, z = Math.sin(a) * d, H = h * (0.6 + rnd(i, 2) * 0.7), l = 0.05 + rnd(i, 6) * 0.07, w = 0.013; m.blade([[x - Math.sin(a) * w, 0, z + Math.cos(a) * w], [x + Math.sin(a) * w, 0, z - Math.cos(a) * w], [x + Math.cos(a) * l, H, z + Math.sin(a) * l]], ink, 0.75 + rnd(i, 5) * 0.4, unit(Math.cos(a) * 0.4, 1, Math.sin(a) * 0.4)); } extra?.(m); return m.finish(); };
export const tuft = () => grass('grs', 20, 0.17);
export const tuftdry = () => grass('dry', 20, 0.19);
export const flower = () => grass('grs', 12, 0.12, m => { for (let i = 0; i < 6; i++) { const a = i * 1.1; m.ball(Math.cos(a) * 0.12, 0.11 + rnd(i) * 0.05, Math.sin(a) * 0.12, 0.014, i % 3 ? 'petal' : 'petb', 0.7); } });
/** Ore on the ground: broken rock with gold in it for one cell, three different heaps. */
const nuggets = (seed: number) => { const m = new Model(2); for (let i = 0; i < 12; i++) { const a = rnd(i, seed) * 6.283, d = 0.45 * Math.sqrt(rnd(i, seed + 9)), r = 0.04 + rnd(i, seed + 4) ** 2 * 0.095; m.lump(Math.cos(a) * d, r * 0.3, Math.sin(a) * d, r, 'gold', i + seed, { seg: r > 0.08 ? 5 : 3, rough: 0.38, cuts: 5, shade: 0.75 + rnd(i, seed + 2) * 0.4 }); } return m.finish(); };
export const ore0 = () => nuggets(1), ore1 = () => nuggets(23), ore2 = () => nuggets(51);
const crystals = (seed: number) => { const m = new Model(2); for (let k = 0; k < 2; k++) { const A = seed + k * 3.4, X = Math.cos(A) * 0.2, Z = Math.sin(A) * 0.2, ink = (['gema', 'gemb', 'gemc'] as const)[(k + seed) % 3]; m.lump(X, 0.02, Z, 0.13, 'rok', seed + k, { sy: 0.5, seg: 4, cuts: 4 }); for (let i = 0; i < 6; i++) { const a = i * 1.047 + rnd(i, seed + k), t = i ? 0.32 + rnd(i, seed + 3) * 0.42 : 0.08, h = (i ? 0.15 : 0.3) + rnd(i, seed + 4 + k) * 0.12, r = 0.024 + rnd(i, seed + 6) * 0.022; m.group(X + Math.cos(a) * 0.045, 0.02, Z + Math.sin(a) * 0.045, -a, () => m.group(0, 0, 0, 0, () => { m.cyl(0, -0.03, 0, r * 0.8, h, ink, { r2: r, seg: 6, flat: true, b: 0 }); m.cyl(0, h - 0.03, 0, r, r * 1.7, ink, { r2: 0.003, seg: 6, flat: true, b: 0 }); }, 1, 0, -t)); } } return m.finish(); };
export const gem0 = () => crystals(2), gem1 = () => crystals(31), gem2 = () => crystals(77);
