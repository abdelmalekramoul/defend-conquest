import { Model, type V3 } from './kit.ts';
import type { Ink } from './palette.ts';

const rnd = (i: number, k = 1) => { const s = Math.sin(i * 127.1 + k * 311.7) * 43758.5453; return s - Math.floor(s); };
/** Round tree: a trunk that splits, and clouds of leaves that get lighter to the top. */
function round(seed: number, h: number, r: number, bark: Ink, low: Ink, high: Ink, n = 7) {
  const m = new Model(2); m.cyl(0, -0.1, 0, 0.085 * h * 0.6, h * 0.55, bark, { r2: 0.045 * h * 0.6, seg: 7 }); for (let i = 0; i < 3; i++) { const a = i * 2.1 + seed; m.tube([[0, h * 0.38, 0], [Math.cos(a) * r * 0.45, h * 0.6, Math.sin(a) * r * 0.45]], 0.03, bark, 5); }
  for (let i = 0; i < n; i++) { const a = i * 2.4 + seed, t = i / (n - 1), d = r * 0.55 * (1 - t * 0.85); m.lump(Math.cos(a) * d, h * (0.52 + t * 0.3), Math.sin(a) * d, r * (0.6 - t * 0.1) * (0.9 + rnd(i, seed) * 0.25), t > 0.55 ? high : low, i + seed * 3, { sy: 0.82, rough: 0.16, seg: 7, shade: 0.86 + t * 0.2 }); } return m.finish();
}
export const oak = () => round(1, 1.9, 0.72, 'bark', 'lf3', 'lf1', 8);
export const oak2 = () => round(4, 1.6, 0.62, 'bark', 'lf1', 'lf2', 7);
export const birch = () => round(7, 1.85, 0.46, 'barkw', 'lf1', 'lf2', 7);
export const bush = () => { const m = new Model(2); for (let i = 0; i < 4; i++) m.lump(Math.cos(i * 1.9) * 0.16, 0.12 + (i % 2) * 0.05, Math.sin(i * 1.9) * 0.16, 0.18, i % 2 ? 'lf1' : 'lf3', i, { sy: 0.8, seg: 6 }); return m.finish(); };
function conifer(h: number, r: number, snow: boolean, seed: number) {
  const m = new Model(2); m.cyl(0, -0.1, 0, 0.07, h * 0.4, 'bark', { seg: 6 }); const n = 5;
  const star = (R: number, y: number, H: number, o: number, i: number, ink: Ink, e: number) => { const k = 9; for (let j = 0; j < k; j++) { const a = (j / k) * 6.283 + o, w = 3.1416 / k, s = R * (0.86 + rnd(j, i + seed) * 0.26), top: V3 = [0, y + H, 0], tip: V3 = [Math.cos(a) * s, y - 0.05, Math.sin(a) * s], q = (g: number): V3 => [Math.cos(g) * R * 0.52, y + 0.09, Math.sin(g) * R * 0.52]; m.blade([q(a + w), tip, top], ink, e * 0.92); m.blade([tip, q(a - w), top], ink, e * 1.1); } };
  for (let i = 0; i < n; i++) { const t = i / n, R = r * (1 - t * 0.8), y = h * (0.16 + t * 0.66), H = h * 0.27, o = seed + i * 0.35; star(R, y, H, o, i, 'fir', 0.85 + t * 0.3); if (snow) star(R * 0.76, y + 0.045, H, o + 0.12, i, 'firs', 1); }
  return m.finish();
}
export const fir = () => conifer(2.2, 0.62, false, 0.3);
export const firsnow = () => conifer(2.25, 0.62, true, 0.3);
export const firsnow2 = () => conifer(1.7, 0.5, true, 1.1);
export function bare() {
  const m = new Model(2), grow = (p: V3, a: number, up: number, l: number, r: number, d: number, s: number) => { const q: V3 = [p[0] + Math.cos(a) * l * (1 - up), p[1] + l * up, p[2] + Math.sin(a) * l * (1 - up)]; m.tube([p, q], r, 'wood', d > 1 ? 6 : 4); if (d) for (let i = 0; i < 3; i++) grow(q, a + (i - 1) * 1.5 + rnd(s, i), 0.55 + rnd(s + i, 3) * 0.3, l * 0.62, r * 0.6, d - 1, s * 3 + i); };
  grow([0, -0.1, 0], 1, 0.95, 0.75, 0.06, 3, 1); return m.finish();
}
export function palm() {
  const m = new Model(2), t: V3[] = []; for (let i = 0; i <= 6; i++) { const k = i / 6; t.push([k * k * 0.42, -0.1 + k * 1.85, k * 0.08]); } m.tube(t, 0.055, 'bark', 7); const c = t[6]; for (let i = 0; i < 3; i++) m.ball(c[0] + Math.cos(i * 2.1) * 0.07, c[1] - 0.06, c[2] + Math.sin(i * 2.1) * 0.07, 0.05, 'wood');
  for (let i = 0; i < 9; i++) { const a = i * 0.698 + 0.2, L = 0.85 + rnd(i) * 0.25, ink: Ink = i % 2 ? 'lf1' : 'lf2'; let p = c, w = 0.03; for (let j = 1; j <= 5; j++) { const k = j / 5, q: V3 = [c[0] + Math.cos(a) * L * k, c[1] + 0.26 * Math.sin(k * 2.2) - k * k * 0.5, c[2] + Math.sin(a) * L * k], w2 = 0.15 * Math.sin(Math.min(1, k * 1.05) * 2.9) + 0.012, s = -Math.sin(a), d = Math.cos(a); for (const z of [1, -1]) m.blade([p, q, [q[0] + s * w2 * z, q[1] - w2 * 0.55, q[2] + d * w2 * z], [p[0] + s * w * z, p[1] - w * 0.55, p[2] + d * w * z]], ink, z > 0 ? 1.05 : 0.85); p = q; w = w2; } } return m.finish();
}
export function cactus() { const m = new Model(2); m.cyl(0, -0.05, 0, 0.12, 0.95, 'cac', { seg: 9 }); m.ball(0, 0.9, 0, 0.12, 'cac', 1, true); for (const [s, y, h] of [[1, 0.35, 0.4], [-1, 0.5, 0.28]] as const) { m.tube([[0, y, 0], [s * 0.2, y + 0.02, s * 0.06], [s * 0.26, y + 0.1, s * 0.08], [s * 0.26, y + h, s * 0.08]], 0.07, 'cac', 8); m.ball(s * 0.26, y + h, s * 0.08, 0.07, 'cac', 1, true); } m.ball(0.02, 1.01, 0, 0.04, 'petb'); return m.finish(); }
const stones = (list: [number, number, number, number][], ink: Ink) => { const m = new Model(2); list.forEach(([x, z, r, s], i) => m.lump(x, r * 0.3, z, r, ink, i + s, { hard: true, sy: 0.72, rough: 0.24, seg: r > 0.2 ? 6 : 4 })); return m.finish(); };
export const rock = () => stones([[0, 0, 0.42, 2], [0.36, 0.2, 0.22, 5], [-0.3, 0.3, 0.16, 1]], 'rok');
export const rock2 = () => stones([[0, 0, 0.36, 7], [-0.34, -0.12, 0.26, 3], [0.3, 0.3, 0.13, 4]], 'roks');
export const pebble = () => stones([[0, 0, 0.09, 2], [0.16, 0.06, 0.06, 5], [-0.08, 0.15, 0.05, 1]], 'rok');
const grass = (ink: Ink, n: number, h: number, extra?: (m: Model) => void) => { const m = new Model(2); for (let i = 0; i < n; i++) { const a = i * 2.4, d = 0.03 + rnd(i) * 0.12, x = Math.cos(a) * d, z = Math.sin(a) * d, H = h * (0.7 + rnd(i, 2) * 0.6), l = 0.09, w = 0.022; m.blade([[x - Math.sin(a) * w, 0, z + Math.cos(a) * w], [x + Math.sin(a) * w, 0, z - Math.cos(a) * w], [x + Math.cos(a) * l, H, z + Math.sin(a) * l]], ink, 0.9 + rnd(i, 5) * 0.3); } extra?.(m); return m.finish(); };
export const tuft = () => grass('lf2', 11, 0.2);
export const tuftdry = () => grass('dry', 11, 0.22);
export const flower = () => grass('lf1', 7, 0.13, m => { for (let i = 0; i < 6; i++) { const a = i * 1.1; m.ball(Math.cos(a) * 0.12, 0.13 + rnd(i) * 0.05, Math.sin(a) * 0.12, 0.024, i % 3 ? 'petal' : 'petb', 0.7); } });
/** Ore on the ground: nuggets for one cell, three different heaps. */
const nuggets = (seed: number) => { const m = new Model(2); for (let i = 0; i < 9; i++) { const a = rnd(i, seed) * 6.283, d = 0.44 * Math.sqrt(rnd(i, seed + 9)), r = 0.055 + rnd(i, seed + 4) * 0.075; m.lump(Math.cos(a) * d, r * 0.35, Math.sin(a) * d, r, 'gold', i + seed, { hard: true, seg: 4, rough: 0.3, shade: 0.8 + rnd(i, seed + 2) * 0.35 }); } return m.finish(); };
export const ore0 = () => nuggets(1), ore1 = () => nuggets(23), ore2 = () => nuggets(51);
const crystals = (seed: number) => { const m = new Model(2); for (let i = 0; i < 7; i++) { const a = rnd(i, seed) * 6.283, d = 0.4 * Math.sqrt(rnd(i, seed + 9)), h = 0.14 + rnd(i, seed + 4) * 0.2, r = 0.04 + rnd(i, seed + 6) * 0.03, ink = (['gema', 'gemb', 'gemc'] as const)[(i + seed) % 3]; m.group(Math.cos(a) * d, 0, Math.sin(a) * d, a, () => { m.cyl(0, -0.03, 0, r, h, ink, { seg: 6, flat: true }); m.cyl(0, h - 0.035, 0, r, r * 1.3, ink, { r2: 0.004, seg: 6, flat: true }); }, 1, (rnd(i, 3) - 0.5) * 0.9, (rnd(i, 7) - 0.5) * 0.9); } return m.finish(); };
export const gem0 = () => crystals(2), gem1 = () => crystals(31), gem2 = () => crystals(77);
