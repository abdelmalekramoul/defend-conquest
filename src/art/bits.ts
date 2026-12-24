import { around, type Model, type V2, type V3 } from './kit.ts';
import type { Ink } from './palette.ts';
import { SIGN } from './signs.ts';

export { SIGN };
// ---------------------------------------------------------------- details of vehicles
/** Tracks with everything that turns inside: road wheels, the idler in front, the driving wheel behind. z is the middle of the track. */
export function gear(m: Model, o: { z: number; w: number; r: number; road: number[]; front: V3; back: V3; ink: Ink; t?: number }) {
  const t = o.t ?? 0.017; m.twin('z', () => {
    m.belt(o.z, around([...o.road.map(x => [x, o.r + t, o.r + t] as V3), [o.front[0], o.front[1], o.front[2] + t], [o.back[0], o.back[1], o.back[2] + t]], 8), t, o.w, 'trk');
    for (const [x, y, r] of [...o.road.map(x => [x, o.r + t, o.r] as V3), o.front, o.back]) m.cyl(x, y, o.z, r, o.w * 0.82, 'rub', { axis: 'z', seg: 14, cap: o.ink, b: 0.004 });
  });
}
/** Wheel of a truck with its tyre. */
export const wheel = (m: Model, x: number, z: number, r: number, w: number, ink: Ink = 'cvt', y = r) => { m.cyl(x, y, z, r, w, 'rub', { axis: 'z', seg: 18, cap: ink, b: r * 0.16 }); m.cyl(x, y, z + Math.sign(z) * w * 0.44, r * 0.2, w * 0.28, 'drk', { axis: 'z', seg: 8 }); };
/** Headlight in its housing. */
export const head = (m: Model, x: number, y: number, z: number, r = 0.017) => { m.cyl(x, y, z, r * 1.25, 0.03, 'drk', { axis: 'x', seg: 9 }); m.cyl(x + 0.012, y, z, r, 0.012, 'whl', { axis: 'x', seg: 9 }); };
export const tail = (m: Model, x: number, y: number, z: number) => { m.box(x, y, z, 0.012, 0.022, 0.04, 'drk', { b: 0 }); m.box(x - 0.005, y + 0.004, z, 0.008, 0.012, 0.028, 'redl', { b: 0 }); };
/** Round hatch with hinge and handle. */
export const hatch = (m: Model, x: number, y: number, z: number, r: number, ink: Ink) => { m.cyl(x, y, z, r * 1.12, 0.008, 'drk', { seg: 14 }); m.cyl(x, y + 0.004, z, r, 0.014, ink, { seg: 14 }); m.box(x - r, y + 0.006, z, r * 0.4, 0.016, r * 0.8, ink, { b: 0 }); m.box(x + r * 0.35, y + 0.018, z, 0.008, 0.008, r * 0.7, 'drk', { b: 0 }); };
/** Raised ring with sight blocks around a hatch. */
export const cupola = (m: Model, x: number, y: number, z: number, r: number, ink: Ink) => { m.cyl(x, y, z, r * 1.25, 0.03, ink, { r2: r * 1.1, seg: 16 }); for (let i = 0; i < 7; i++) { const a = -1.9 + i * 0.63; m.box(x + Math.cos(a) * r * 1.08, y + 0.022, z + Math.sin(a) * r * 1.08, 0.014, 0.018, r * 0.42, 'blk', { b: 0, ry: -a }); } hatch(m, x, y + 0.03, z, r * 0.8, ink); };
/** Machine gun on a post, pointing forward. */
export const mg = (m: Model, x: number, y: number, z: number, s = 1, rz = 0.06) => { m.cyl(x, y, z, 0.008 * s, 0.045 * s, 'drk', { seg: 6 }); m.group(x, y + 0.055 * s, z, 0, () => { m.box(0, -0.012, 0, 0.12, 0.026, 0.02, 'drk'); m.cyl(0.12, 0.003, 0, 0.006, 0.14, 'gun', { axis: 'x', seg: 6 }); m.cyl(0.085, 0.003, 0, 0.0095, 0.05, 'drk', { axis: 'x', seg: 6 }); m.box(-0.005, -0.022, 0.026, 0.05, 0.036, 0.024, 'olv', { b: 0 }); m.box(-0.075, -0.012, 0, 0.03, 0.01, 0.03, 'drk', { b: 0 }); }, s, 0, rz); };
/** Tubes for smoke grenades on the side of a turret. */
export const smokes = (m: Model, x: number, y: number, z: number, n: number, ink: Ink, out = 0.5) => m.group(x, y, z, -out, () => { m.box(-0.01, -0.012, 0, 0.03, 0.012, n * 0.028, 'drk', { b: 0 }); for (let i = 0; i < n; i++) m.cyl(0.012, 0.012, (i - (n - 1) / 2) * 0.028, 0.0115, 0.052, ink, { axis: 'x', seg: 8, cap: 'blk' }); }, 1, 0, 0.35);
export const aerial = (m: Model, x: number, y: number, z: number, h = 0.34) => { m.cyl(x, y, z, 0.011, 0.03, 'drk', { seg: 6 }); m.tube([[x, y + 0.02, z], [x - 0.02, y + h * 0.5, z], [x - 0.07, y + h, z]], 0.0035, 'blk', 4); };
/** Air intake or outlet: slats in a frame, lying flat. */
export const grille = (m: Model, x: number, y: number, z: number, w: number, d: number, ink: Ink) => { m.box(x, y, z, w, 0.012, d, ink); m.box(x, y + 0.004, z, w - 0.024, 0.014, d - 0.024, 'ven', { b: 0 }); };
/** Basket of steel rods, packed with canvas rolls, boxes and cans. */
export const basket = (m: Model, x: number, y: number, z: number, l: number, h: number, w: number, ink: Ink, seed = 1) => {
  m.box(x, y, z, l, 0.008, w, 'msh', { b: 0 }); for (const s of [1, -1]) m.box(x, y, z + s * w / 2, l, h * 0.5, 0.006, 'msh', { b: 0 }); m.box(x - l / 2, y, z, 0.006, h * 0.55, w, 'msh', { b: 0 }); m.tube([[x + l / 2, y + h * 0.6, z - w / 2], [x - l / 2, y + h * 0.6, z - w / 2], [x - l / 2, y + h * 0.6, z + w / 2], [x + l / 2, y + h * 0.6, z + w / 2]], 0.005, ink, 5);
  m.tube([[x - l * 0.05, y + h * 0.45, z - w * 0.45], [x - l * 0.02, y + h * 0.5, z - w * 0.1]], h * 0.36, seed % 2 ? 'tarp' : 'tarpd', 9, true); m.box(x, y + 0.008, z + w * 0.12, l * 0.7, h * 0.62, w * 0.2, 'olv'); m.box(x, y + 0.008, z + w * 0.34, l * 0.62, h * 0.75, w * 0.16, seed % 2 ? 'tarpd' : 'drk');
};
export const can = (m: Model, x: number, y: number, z: number, ry = 0, ink: Ink = 'olv') => m.group(x, y, z, ry, () => { m.box(0, 0, 0, 0.062, 0.078, 0.028, ink); m.box(0, 0.078, 0, 0.034, 0.01, 0.008, ink, { b: 0 }); m.box(0.024, 0.076, 0, 0.012, 0.012, 0.012, 'drk', { b: 0 }); });
export const cable = (m: Model, pts: V3[], r = 0.006) => m.tube(pts, r, 'gun', 5);
/** Shovel and axe strapped to a hull. */
export const tools = (m: Model, x: number, y: number, z: number, l = 0.2) => { m.box(x, y, z, l, 0.007, 0.008, 'woo', { b: 0 }); m.box(x + l / 2, y, z, 0.05, 0.007, 0.03, 'gun', { b: 0 }); m.box(x - 0.02, y, z + 0.026, l * 0.8, 0.007, 0.007, 'woo', { b: 0 }); m.box(x - 0.02 - l * 0.4, y, z + 0.03, 0.016, 0.008, 0.035, 'gun', { b: 0 }); };
/** Block with launch tubes, pointing forward from its middle. */
export const pod = (m: Model, l: number, h: number, w: number, nx: number, ny: number, ink: Ink, tip: Ink = 'sand') => { m.box(0, -h / 2, 0, l, h, w, ink); m.box(l * 0.28, -h / 2 - 0.004, 0, 0.014, h + 0.008, w + 0.008, 'drk', { b: 0 }); m.box(-l * 0.28, -h / 2 - 0.004, 0, 0.014, h + 0.008, w + 0.008, 'drk', { b: 0 }); const r = Math.min(h / ny, w / nx) * 0.4; for (let i = 0; i < nx; i++) for (let j = 0; j < ny; j++) { const y = (j - (ny - 1) / 2) * (h / ny), z = (i - (nx - 1) / 2) * (w / nx); m.cyl(l / 2 + 0.002, y, z, r * 1.12, 0.012, 'drk', { axis: 'x', seg: 10, cap: 'blk' }); m.cyl(l / 2 + 0.005, y, z, r * 0.62, 0.014, tip, { axis: 'x', r2: r * 0.2, seg: 8 }); } };

// ---------------------------------------------------------------- details of buildings
/** The concrete under a building: slabs, a kerb, and worn paint in the colour of the player at the corners. */
export function floor(m: Model, w: number, d: number, ink: Ink = 'slab', paint = true) {
  m.box(0, -0.3, 0, w - 0.06, 0.35, d - 0.06, ink, { b: 0.02 }); for (const s of [1, -1]) { m.box(0, 0.05, s * (d / 2 - 0.07), w - 0.08, 0.025, 0.07, 'con', { b: 0.008 }); m.box(s * (w / 2 - 0.07), 0.05, 0, 0.07, 0.025, d - 0.2, 'con', { b: 0.008 }); }
  if (paint) for (const a of [1, -1]) for (const b of [1, -1]) { m.box(a * (w / 2 - 0.07), 0.052, b * (d / 2 - 0.36), 0.074, 0.026, 0.42, 'teamp', { b: 0 }); m.box(a * (w / 2 - 0.36), 0.052, b * (d / 2 - 0.07), 0.42, 0.026, 0.074, 'teamp', { b: 0 }); }
}
/** Fan in a round housing, seen from above. */
export const fan = (m: Model, x: number, y: number, z: number, r: number) => { m.cyl(x, y, z, r, 0.035, 'gun', { seg: 18, cap: 'blk' }); for (let i = 0; i < 4; i++) m.box(x, y + 0.032, z, r * 1.75, 0.008, r * 0.2, 'stl', { b: 0, ry: i * 0.785 }); m.cyl(x, y + 0.03, z, r * 0.24, 0.018, 'drk', { seg: 8 }); m.cyl(x, y + 0.036, z, r * 1.02, 0.006, 'stl', { seg: 18, open: true, b: 0 }); };
/** Mushroom vent. */
export const vent = (m: Model, x: number, y: number, z: number, r = 0.035, h = 0.09) => { m.cyl(x, y, z, r * 0.7, h, 'stl', { seg: 9 }); m.cyl(x, y + h, z, r * 1.3, r * 0.7, 'stl', { r2: r * 0.5, seg: 10 }); };
/** Dish antenna on a frame. ry turns it, tilt lifts it. */
export const dish = (m: Model, x: number, y: number, z: number, r: number, ry: number, tilt: number, ink: Ink = 'whp') => m.group(x, y, z, ry, () => {
  const p: V2[] = [], q: V2[] = [], n = 7; for (let i = 0; i <= n; i++) { const t = i / n; p.push([r * t + 0.001, 0.3 * r * t * t - 0.012]); q.push([r * (1 - t) + 0.001, 0.3 * r * (1 - t) ** 2]); } m.lathe(0, 0, 0, p, 'stl', { seg: 26 }); m.lathe(0, 0, 0, q, ink, { seg: 26 }); m.lathe(0, 0.3 * r, 0, [[r, -0.014], [r * 1.02, 0], [r * 0.985, 0.004]], 'stl', { seg: 26 });
  for (let i = 0; i < 8; i++) m.group(0, 0, 0, i * 0.785, () => m.box(r * 0.55, 0.02 * r, 0, r * 0.75, 0.012, 0.012, 'gun', { b: 0, rz: 0.32 })); for (let i = 0; i < 3; i++) m.group(0, 0, 0, i * 2.094, () => m.tube([[r * 0.82, 0.21 * r, 0], [r * 0.04, r * 0.72, 0]], r * 0.012 + 0.003, 'gun', 5)); m.cyl(0, r * 0.62, 0, r * 0.075, r * 0.17, 'gun', { seg: 9, r2: r * 0.05 }); m.cyl(0, -r * 0.22, 0, r * 0.16, r * 0.24, 'gun', { seg: 10 });
}, 1, 0, tilt);
export const flag = (m: Model, x: number, y: number, z: number, h = 1.1) => { m.cyl(x, y, z, 0.04, 0.03, 'con', { seg: 10 }); m.cyl(x, y, z, 0.012, h, 'stl', { r2: 0.008, seg: 7 }); m.ball(x, y + h, z, 0.016, 'brs'); const Y = y + h - 0.03, n = 8, W = 0.5; for (let i = 0; i < n; i++) { const a = (i * W) / n, b = ((i + 1) * W) / n, w = (t: number) => Math.sin(t * 13) * 0.05 * (t / W) ** 0.6, d = (t: number) => t * 0.13; m.blade([[x + a, Y - 0.3 - d(a), z + w(a)], [x + b, Y - 0.3 - d(b), z + w(b)], [x + b, Y - d(b), z + w(b)], [x + a, Y - d(a), z + w(a)]], 'teamc'); } };
/** Wooden box with boards nailed around the edges. */
export const crate = (m: Model, x: number, y: number, z: number, s = 0.2, ry = 0, ink: Ink = 'woo') => m.group(x, y, z, ry, () => { m.box(0, 0.012, 0, s, s * 0.86, s, ink, { b: 0 }); const t = s * 0.1, e = s / 2; for (const a of [1, -1]) { for (const k of [0.012, s * 0.86 + 0.012 - t]) { m.box(0, k, a * e, s + 0.012, t, 0.014, 'wood', { b: 0 }); m.box(a * e, k, 0, 0.014, t, s + 0.012, 'wood', { b: 0 }); } for (const b of [1, -1]) { m.box(a * (e - t / 2), 0.012, b * e, t, s * 0.86, 0.014, 'wood', { b: 0 }); m.box(b * e, 0.012, a * (e - t / 2), 0.014, s * 0.86, t, 'wood', { b: 0 }); } m.box(a * s * 0.3, 0, 0, s * 0.14, 0.014, s, 'wood', { b: 0 }); } });
export const barrel = (m: Model, x: number, y: number, z: number, ink: Ink = 'teamp', r = 0.055) => { const h = r * 2.9; m.cyl(x, y, z, r, h, ink, { seg: 16, cap: ink, b: 0.005 }); for (const k of [0.33, 0.66]) m.lathe(x, y + h * k, z, [[r, -0.008], [r * 1.06, 0], [r, 0.008]], ink, { seg: 16 }); m.cyl(x + r * 0.5, y + h, z, r * 0.16, 0.006, 'drk', { seg: 6 }); };
/** Freight container with doors, posts and corrugated sides. */
export const box = (m: Model, x: number, y: number, z: number, ink: Ink, ry = 0, l = 0.62) => m.group(x, y, z, ry, () => {
  const w = 0.25, h = 0.26; m.box(0, 0.008, 0, l - 0.02, h - 0.016, w - 0.016, ink === 'team' || ink === 'teamp' ? 'teamr' : ink === 'rst' || ink === 'ird' ? 'ribd' : 'rib', { b: 0 }); for (const a of [1, -1]) { for (const k of [0, h - 0.02]) { m.box(0, k, a * (w / 2 - 0.008), l, 0.02, 0.016, ink, { b: 0 }); m.box(a * (l / 2 - 0.008), k, 0, 0.016, 0.02, w, ink, { b: 0 }); } for (const b of [1, -1]) m.box(a * (l / 2 - 0.009), 0, b * (w / 2 - 0.009), 0.02, h, 0.02, ink, { b: 0 }); }
  for (const s of [-0.075, -0.03, 0.03, 0.075]) m.cyl(l / 2 + 0.002, 0.01, s, 0.004, h - 0.02, 'stl', { seg: 4 }); m.box(l / 2, 0.015, 0, 0.006, h - 0.03, 0.006, 'blk', { b: 0 });
});
/** Steel lattice between two heights, narrower at the top. */
export function lattice(m: Model, x: number, y: number, z: number, w: number, w2: number, h: number, n: number, ink: Ink = 'irn', r = 0.018) {
  const c = (i: number, t: number): V3 => { const s = (w + (w2 - w) * t) / 2, a = [[1, 1], [1, -1], [-1, -1], [-1, 1]][i % 4]; return [x + a[0] * s, y + h * t, z + a[1] * s]; };
  for (let i = 0; i < 4; i++) { m.tube([c(i, 0), c(i, 1)], r, ink, 4); for (let k = 0; k < n; k++) { m.tube([c(i, k / n), c(i + 1, (k + 1) / n)], r * 0.5, ink, 3); m.tube([c(i + 1, k / n), c(i, (k + 1) / n)], r * 0.5, ink, 3); m.tube([c(i, (k + 1) / n), c(i + 1, (k + 1) / n)], r * 0.6, ink, 4); } }
}
export const ladder = (m: Model, x: number, y: number, z: number, h: number, ry = 0, cage = false) => m.group(x, y, z, ry, () => { for (const s of [-0.035, 0.035]) m.box(0, 0, s, 0.009, h, 0.009, 'yel', { b: 0 }); for (let i = 1; i < h / 0.05; i++) m.box(0, i * 0.05, 0, 0.007, 0.006, 0.07, 'yel', { b: 0 }); if (cage) for (let i = 2; i < h / 0.13; i++) m.tube([[0, i * 0.13, -0.045], [0.06, i * 0.13, -0.045], [0.085, i * 0.13, 0], [0.06, i * 0.13, 0.045], [0, i * 0.13, 0.045]], 0.004, 'yel', 3); });
/** Hand rail along points, with posts. */
export const rail = (m: Model, pts: V3[], ink: Ink = 'yel', h = 0.085) => { for (const k of [1, 0.55]) m.tube(pts.map(p => [p[0], p[1] + h * k, p[2]] as V3), 0.0045, ink, 4); pts.forEach((p, i) => { const q = pts[i + 1]; if (!q) { m.box(p[0], p[1], p[2], 0.008, h, 0.008, ink, { b: 0 }); return; } const n = Math.max(1, Math.round(Math.hypot(q[0] - p[0], q[2] - p[2]) / 0.16)); for (let j = 0; j < n; j++) m.box(p[0] + ((q[0] - p[0]) * j) / n, p[1] + ((q[1] - p[1]) * j) / n, p[2] + ((q[2] - p[2]) * j) / n, 0.008, h, 0.008, ink, { b: 0 }); }); };
/** Pipe with flanges at its bends, on small feet. */
export const pipe = (m: Model, pts: V3[], r = 0.035, ink: Ink = 'stl') => { m.tube(pts.flatMap((p, i): V3[] => { const a = pts[i - 1], b = pts[i + 1]; if (!a || !b) return [p]; const k = (q: V3, t: number): V3 => { const l = Math.hypot(q[0] - p[0], q[1] - p[1], q[2] - p[2]) || 1, e = Math.min(t, l * 0.45); return [p[0] + ((q[0] - p[0]) / l) * e, p[1] + ((q[1] - p[1]) / l) * e, p[2] + ((q[2] - p[2]) / l) * e]; }, c = k(a, r * 1.8), d = k(b, r * 1.8); return [c, [(c[0] + d[0] + p[0] * 2) / 4, (c[1] + d[1] + p[1] * 2) / 4, (c[2] + d[2] + p[2] * 2) / 4], d]; }), r, ink, 9); for (const i of [0, pts.length - 1]) { const p = pts[i], q = pts[i ? i - 1 : 1], d = [q[0] - p[0], q[1] - p[1], q[2] - p[2]].map(Math.abs), ax = d[1] > d[0] && d[1] > d[2] ? 'y' : d[0] > d[2] ? 'x' : 'z'; m.cyl(p[0], p[1] - (ax === 'y' ? 0.009 : 0), p[2], r * 1.45, 0.018, 'gun', { axis: ax, seg: 10 }); } };
/** Upright tank with ribs, a ladder and a rail on top. */
export const tank = (m: Model, x: number, y: number, z: number, r: number, h: number, ink: Ink, band: Ink, top: 'dome' | 'cone' | 'flat' = 'dome') => {
  m.cyl(x, y, z, r * 1.06, 0.05, 'cond', { seg: 26 }); m.cyl(x, y + 0.03, z, r, h, ink, { seg: 26 }); for (const k of [0.25, 0.75]) m.lathe(x, y + h * k, z, [[r, -0.012], [r * 1.025, 0], [r, 0.012]], ink, { seg: 26 }); m.cyl(x, y + h * 0.46, z, r * 1.012, h * 0.16, band, { seg: 26, open: true, b: 0 }); const Y = y + h + 0.028;
  if (top === 'dome') m.lathe(x, Y, z, [[r, 0], [r * 0.93, r * 0.16], [r * 0.7, r * 0.33], [r * 0.38, r * 0.43], [0.001, r * 0.46]], ink, { seg: 26 }); else if (top === 'cone') m.lathe(x, Y, z, [[r * 1.02, -0.01], [r * 0.5, r * 0.28], [r * 0.14, r * 0.42]], ink, { seg: 26 });
  const t = top === 'flat' ? 0.005 : r * 0.44; m.cyl(x, Y + t - 0.01, z, r * 0.14, 0.05, 'gun', { seg: 10 }); if (top === 'flat') { const n = 12; rail(m, Array.from({ length: n + 1 }, (_, i) => [x + Math.cos((i / n) * 6.283) * r * 0.94, Y, z + Math.sin((i / n) * 6.283) * r * 0.94] as V3)); }
};
/** Emblem on a steel plate: the wing of the Coalition or the wheel of the Dominion. */
export const badge = (m: Model, x: number, y: number, z: number, r: number, axis: 'x' | 'z', dom: boolean) => m.group(x, y, z, axis === 'x' ? Math.PI / 2 : 0, () => { m.cyl(0, 0, 0, r, 0.024, 'gun', { axis: 'z', seg: 28 }); m.cyl(0, 0, 0.006, r * 0.9, 0.024, 'teamp', { axis: 'z', seg: 28 }); m.sign(0, 0, 0.021, r * 1.35, r * 1.35, 'sgw', dom ? SIGN.gear : SIGN.wing); });
/** Steel door with frame, handle, a lamp and a small roof. */
export const door = (m: Model, x: number, y: number, z: number, w: number, h: number, axis: 'x' | 'z', ink: Ink = 'gun') => m.group(x, y, z, axis === 'x' ? Math.PI / 2 : 0, () => { m.box(0, 0, 0, w + 0.05, h + 0.025, 0.03, 'cond', { b: 0 }); m.box(0, 0, 0.007, w, h, 0.024, ink, { b: 0 }); m.box(w * 0.34, h * 0.45, 0.022, 0.014, 0.014, 0.014, 'stl', { b: 0 }); m.box(0, h + 0.045, 0.05, w + 0.1, 0.014, 0.12, 'stl', { b: 0, rx: 0.12 }); m.box(0, h + 0.022, 0.018, 0.05, 0.02, 0.018, 'warm', { b: 0 }); m.box(0, -0.02, 0.05, w + 0.06, 0.03, 0.09, 'cond', { b: 0 }); });
/** Lamp post with a bent arm. */
export const post = (m: Model, x: number, z: number, h = 0.7) => { m.cyl(x, 0.05, z, 0.026, 0.05, 'con', { seg: 8 }); m.cyl(x, 0.05, z, 0.011, h, 'stl', { r2: 0.008, seg: 6 }); m.box(x, 0.05 + h, z, 0.13, 0.02, 0.05, 'gun', { b: 0 }); for (const s of [-0.042, 0.042]) m.box(x + s, 0.044 + h, z, 0.036, 0.008, 0.036, 'whl', { b: 0 }); m.lamp(x, h + 0.02, z, 0xfff0c8, 0.42); };
/** One filled sandbag. Every seed lies a little differently. */
export const bag = (m: Model, x: number, y: number, z: number, ry: number, seed: number) => m.group(x, y, z, ry, () => { const k = Math.sin(seed * 12.9) * 0.004; m.loft(0, 0.027, 0, [[-0.056, k, 0.022, 0.012, 3], [-0.036, 0, 0.034, 0.026, 2.6], [0.036, 0, 0.034, 0.026, 2.6], [0.056, -k, 0.022, 0.012, 3]], 'sand', { seg: 8, sub: 1 }); });
/** Roller door between posts, with a warning stripe below the beam. */
export const gate = (m: Model, x: number, y: number, z: number, w: number, h: number, axis: 'x' | 'z', post_: Ink = 'gun', leaf: Ink = 'rib') => m.group(x, y, z, axis === 'x' ? Math.PI / 2 : 0, () => { m.box(0, 0, 0.004, w, h, 0.03, leaf, { b: 0 }); for (const s of [1, -1]) { m.box(s * (w / 2 + 0.04), 0, 0.02, 0.08, h + 0.05, 0.08, post_); m.box(s * (w / 2 + 0.05), 0, 0.09, 0.05, 0.16, 0.05, 'haz', { b: 0 }); } m.box(0, h, 0.02, w + 0.2, 0.1, 0.1, post_); m.box(0, h + 0.02, 0.071, w + 0.02, 0.045, 0.004, 'haz', { b: 0 }); });
/** Beam of steel tubes from a to b: two runners below, one above, and struts between them. */
export function truss(m: Model, a: V3, b: V3, w: number, h: number, n: number, ink: Ink = 'yel', r = 0.013) {
  const d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], l = Math.hypot(d[0], d[2]) || 1, s = [-d[2] / l, d[0] / l], p = (t: number, k: number, u: number): V3 => [a[0] + d[0] * t + s[0] * k * w * 0.5, a[1] + d[1] * t + u * h, a[2] + d[2] * t + s[1] * k * w * 0.5];
  for (const k of [1, -1]) m.tube([p(0, k, 0), p(1, k, 0)], r, ink, 4); m.tube([p(0.5 / n, 0, 1), p(1 - 0.5 / n, 0, 1)], r, ink, 4);
  for (let i = 0; i <= n; i++) { m.tube([p(i / n, 1, 0), p(i / n, -1, 0)], r * 0.55, ink, 3); if (i < n) for (const k of [1, -1]) { m.tube([p(i / n, k, 0), p((i + 0.5) / n, 0, 1)], r * 0.55, ink, 3); m.tube([p((i + 0.5) / n, 0, 1), p((i + 1) / n, k, 0)], r * 0.55, ink, 3); } }
}
/** Window in a roof: glass in a frame. */
export const light = (m: Model, x: number, y: number, z: number, w: number, d: number, n = 1) => { m.box(x, y, z, w, 0.03, d, 'stl', { b: 0.004 }); for (let i = 0; i < n; i++) m.box(x - w / 2 + (w * (i + 0.5)) / n, y + 0.004, z, w / n - 0.02, 0.029, d - 0.025, 'gls', { b: 0 }); };
/** Glass cabin that leans outward, as on a control tower, with a roof in the colour of the player. */
export function cabin(m: Model, x: number, y: number, z: number, a: number, b: number, h: number, seg: number, roof: Ink = 'teamp') {
  const ring = (r: number): V2[] => Array.from({ length: seg }, (_, i) => [Math.cos(((i + 0.5) / seg) * 6.2832) * r, Math.sin(((i + 0.5) / seg) * 6.2832) * r]); m.form(x, y - 0.05, z, [[0, ring(a * 0.92)], [0.05, ring(a * 1.05)]], 'con', { b: 0.006 }); m.form(x, y, z, [[0, ring(a)], [h, ring(b)]], 'gls', { b: 0 });
  for (let i = 0; i < seg; i++) { const t = ((i + 0.5) / seg) * 6.2832, c = Math.cos(t), s = Math.sin(t); m.tube([[x + c * a, y, z + s * a], [x + c * b, y + h, z + s * b]], 0.009, 'whp', 4); } m.form(x, y + h, z, [[0, ring(b * 1.08)], [0.03, ring(b * 1.1)], [0.055, ring(b * 0.9)]], roof, { b: 0.006 });
}
/** Army tent: canvas over a frame, open in front. */
export const tent = (m: Model, x: number, y: number, z: number, l: number, w: number, h: number, ry: number, ink: Ink = 'tarp') => m.group(x, y, z, ry, () => { m.plate(0, 0, 0, [[-w / 2, 0], [w / 2, 0], [w / 2 - 0.02, h * 0.45], [0.012, h], [-0.012, h], [-w / 2 + 0.02, h * 0.45]], l, ink, { b: 0.012 }); m.plate(0, 0, l / 2 + 0.004, [[-w * 0.17, 0], [w * 0.17, 0], [0.02, h * 0.72], [-0.02, h * 0.72]], 0.006, 'blk', { b: 0 }); for (const s of [1, -1]) for (const k of [-0.45, 0, 0.45]) m.tube([[s * w * 0.47, h * 0.45, k * l], [s * (w * 0.5 + 0.1), 0, k * l]], 0.0025, 'sand', 3); });
/** Four short legs with crosses between them and a plate on top. */
export const stand = (m: Model, x: number, y: number, z: number, w: number, h: number) => { for (const [a, b, c, d] of [[1, 1, 1, -1], [1, -1, -1, -1], [-1, -1, -1, 1], [-1, 1, 1, 1]]) { m.tube([[x + a * w / 2, y, z + b * w / 2], [x + a * w / 2.6, y + h, z + b * w / 2.6]], 0.013, 'stl', 4); m.tube([[x + a * w / 2, y, z + b * w / 2], [x + c * w / 2.6, y + h, z + d * w / 2.6]], 0.007, 'stl', 3); m.tube([[x + c * w / 2, y, z + d * w / 2], [x + a * w / 2.6, y + h, z + b * w / 2.6]], 0.007, 'stl', 3); } m.box(x, y + h - 0.01, z, w, 0.02, w, 'gun'); };
/** Search radar: a curved mesh on a turning head. */
export function radar(m: Model, x: number, y: number, z: number, w: number, ink: Ink = 'cvp') {
  m.cyl(x, y, z, 0.07, 0.1, 'gun', { seg: 14 }); m.box(x - 0.02, y + 0.1, z, 0.16, 0.12, 0.14, ink); const n = 8, h = w * 0.42, at = (i: number, j: number): [number, number, number] => { const u = (i / n - 0.5) * 2, v = j / 3; return [x + 0.1 - (1 - u * u) * 0.13 - Math.sin(v * 3.14) * 0.05, y + 0.12 + v * h, z + u * w * 0.5]; };
  for (let i = 0; i < n; i++) for (let j = 0; j < 3; j++) m.blade([at(i, j), at(i + 1, j), at(i + 1, j + 1), at(i, j + 1)], 'msh'); for (const j of [0, 3]) m.tube(Array.from({ length: n + 1 }, (_, i) => at(i, j)), 0.01, 'teamp', 4); for (let i = 0; i <= n; i += 2) m.tube([at(i, 0), at(i, 1), at(i, 2), at(i, 3)], 0.007, 'whp', 4); m.tube([[x, y + 0.2, z], [x + 0.25, y + 0.24, z]], 0.012, 'gun', 5); m.box(x + 0.27, y + 0.21, z, 0.05, 0.07, 0.12, 'gun'); for (const s of [1, -1]) m.tube([[x - 0.06, y + 0.16, z], at(s > 0 ? 7 : 1, 1)], 0.009, 'gun', 4);
}
/** Cooling tower of concrete on slanted legs, with a painted ring near the top. s is its size, w the amount of steam. */
export const cooling = (m: Model, x: number, y: number, z: number, s: number, w: number) => {
  m.group(x, y - 0.05 * s, z, 0, () => {
    m.cyl(0, 0.05, 0, 0.52, 0.05, 'con', { seg: 28 }); for (let i = 0; i < 20; i++) { const a = i * 0.314, b = a + (i % 2 ? 0.157 : -0.157); m.tube([[Math.cos(a) * 0.47, 0.09, Math.sin(a) * 0.47], [Math.cos(b) * 0.445, 0.2, Math.sin(b) * 0.445]], 0.013, 'con', 4); } m.cyl(0, 0.09, 0, 0.4, 0.1, 'blk', { seg: 20, open: true, b: 0 });
    m.lathe(0, 0, 0, [[0.455, 0.19], [0.41, 0.36], [0.368, 0.55], [0.342, 0.76], [0.338, 0.92], [0.352, 1.1], [0.366, 1.2]], 'con', { seg: 32 }); m.lathe(0, 0, 0, [[0.366, 1.2], [0.375, 1.205], [0.375, 1.235], [0.345, 1.235], [0.338, 1.2]], 'cond', { seg: 32, hard: true }); m.lathe(0, 0, 0, [[0.338, 1.2], [0.315, 0.95], [0.312, 0.8], [0.001, 0.79]], 'cond', { seg: 32 }); m.lathe(0, 0, 0, [[0.3435, 0.93], [0.3475, 1.0], [0.3565, 1.09]], 'teamp', { seg: 32 });
  }, s); m.puff(x, y + 1.17 * s, z, w); for (let i = 0; i < 3; i++) m.lamp(x + Math.cos(i * 2.1) * 0.37 * s, y + 1.2 * s, z + Math.sin(i * 2.1) * 0.37 * s, 0xff4030, 0.2, 1.2);
};
/** High voltage coil: iron foot, insulator, copper winding and a steel ring on top. */
export const coil = (m: Model, x: number, y: number, z: number, r: number, h: number) => {
  m.cyl(x, y, z, r * 1.1, h * 0.06, 'con', { seg: 18 }); m.cyl(x, y + h * 0.05, z, r * 0.92, h * 0.1, 'ird', { r2: r * 0.8, seg: 18 }); m.lathe(x, y + h * 0.15, z, [[r * 0.5, 0], [r * 0.72, h * 0.015], [r * 0.5, h * 0.035], [r * 0.72, h * 0.05], [r * 0.5, h * 0.07], [r * 0.66, h * 0.085], [r * 0.46, h * 0.1]], 'brd', { seg: 16 });
  for (let i = 0; i < 3; i++) m.lathe(x, y + h * (0.2 + i * 0.045), z, [[r * 0.98, -r * 0.06], [r * 1.05, 0], [r * 0.98, r * 0.06], [r * 0.91, 0], [r * 0.98, -r * 0.06]], 'cop', { seg: 20 }); for (let i = 0; i < 4; i++) { const a = i * 1.571 + 0.4; m.box(x + Math.cos(a) * r * 0.98, y + h * 0.12, z + Math.sin(a) * r * 0.98, r * 0.12, h * 0.21, r * 0.12, 'woo', { b: 0, ry: -a }); }
  const p: V2[] = [], n = Math.round((h * 0.52) / 0.028); for (let i = 0; i <= n; i++) { const t = i / n; p.push([r * (0.44 - t * 0.08), h * (0.25 + t * 0.52)], [r * (0.5 - t * 0.08), h * (0.25 + ((i + 0.5) / n) * 0.52)]); } p.pop(); m.lathe(x, y, z, p, 'cop', { seg: 16 }); m.cyl(x, y + h * 0.77, z, r * 0.3, h * 0.08, 'gun', { seg: 12 });
  m.lathe(x, y + h * 0.88, z, [[r * 0.3, -r * 0.2], [r * 0.8, -r * 0.26], [r * 1.04, -r * 0.14], [r * 1.1, 0], [r * 1.04, r * 0.14], [r * 0.8, r * 0.25], [r * 0.4, r * 0.2], [r * 0.12, r * 0.14]], 'stl', { seg: 24 }); m.cyl(x, y + h * 0.9, z, r * 0.05, h * 0.1, 'stl', { seg: 6 }); m.ball(x, y + h, z, r * 0.13, 'chr');
};
/** Low bush of leaves. */
export const shrub = (m: Model, x: number, y: number, z: number, r: number, seed: number, ink: Ink = 'lf1') => { m.lump(x, y + r * 0.3, z, r * 0.6, 'core', seed, { sy: 0.8, seg: 4, cuts: 0 }); for (let i = 0; i < 15; i++) { const a = i * 2.4 + seed, v = 0.05 + ((i + 0.5) / 15) * 0.93, q = Math.sqrt(1 - v * v), n: V3 = [Math.cos(a) * q, v + 0.25, Math.sin(a) * q]; m.leaves(x + n[0] * r * 0.72, y + r * (0.12 + v * 0.72), z + n[2] * r * 0.72, r * 0.52, n, i % 3 ? ink : 'lf3', i + seed, 0.7 + v * 0.42); } };
