import type { Model, V2, V3 } from './kit.ts';
import type { Ink } from './palette.ts';

/** The materials of one army: bright and dark plates, narrow windows, energy panels, running light, plain light, holograms. */
export interface Style { dom: boolean; hull: Ink; mid: Ink; dark: Ink; team: Ink; slit: Ink; hex: Ink; flow: Ink; glow: Ink; holo: Ink; lamp: number }
export const COA: Style = { dom: false, hull: 'hul', mid: 'hub', dark: 'hug', team: 'teamh', slit: 'slc', hex: 'hxc', flow: 'flc', glow: 'cya', holo: 'hoc', lamp: 0x4fc4ff };
export const DOM: Style = { dom: true, hull: 'iro', mid: 'bro', dark: 'obs', team: 'teamd', slit: 'slr', hex: 'hxd', flow: 'flr', glow: 'lav', holo: 'hod', lamp: 0xff6426 };

// ---------------------------------------------------------------- outlines, seen from above
/** Rectangle with cut corners. */
export const oct = (w: number, d: number, c: number): V2[] => { const a = w / 2, b = d / 2; return [[a, b - c], [a, -b + c], [a - c, -b], [-a + c, -b], [-a, -b + c], [-a, b - c], [-a + c, b], [a - c, b]]; };
export const ngon = (r: number, n: number, rot = Math.PI / n): V2[] => Array.from({ length: n }, (_, i) => [Math.cos(rot - (i * 2 * Math.PI) / n) * r, Math.sin(rot - (i * 2 * Math.PI) / n) * r]);
const round = (n: number, f: (a: number, i: number) => void, from = 0) => { for (let i = 0; i < n; i++) f(from + (i * 2 * Math.PI) / n, i); };

// ---------------------------------------------------------------- pieces
/** The platform under a building: dark plates with a line of light around them and the colour of the player at the corners. Vehicles can drive on it. */
export function deck(m: Model, w: number, d: number, S: Style, c = 0.34) {
  m.form(0, -0.3, 0, [[0, oct(w - 0.08, d - 0.08, c)], [0.325, oct(w - 0.08, d - 0.08, c)], [0.345, oct(w - 0.12, d - 0.12, c)]], S.dark); m.form(0, 0.03, 0, [[0, oct(w - 0.3, d - 0.3, c * 0.86)], [0.021, oct(w - 0.3, d - 0.3, c * 0.86)]], S.flow, { b: 0 }); m.form(0, 0.03, 0, [[0, oct(w - 0.36, d - 0.36, c * 0.82)], [0.03, oct(w - 0.37, d - 0.37, c * 0.82)]], S.mid);
  for (const a of [1, -1]) for (const b of [1, -1]) m.group(a * (w / 2 - c / 2 - 0.13), 0.04, b * (d / 2 - c / 2 - 0.13), a * b * Math.PI / 4, () => { m.box(0, 0, 0, c * 0.95, 0.045, 0.13, S.team, { b: 0.01 }); m.box(0, 0.045, 0, c * 0.5, 0.006, 0.03, S.glow, { b: 0 }); });
}
/** A house body with cut corners: a dark foot, two storeys with a line of light between them, a sunken roof. */
export function hall(m: Model, x: number, y: number, z: number, w: number, h: number, d: number, S: Style, o: { a?: Ink; b?: Ink; c?: number; lean?: number; at?: number } = {}) {
  const c = o.c ?? Math.min(w, d) * 0.2, k = o.lean ?? 0.08, q = h * (o.at ?? 0.48), T = w - k * 2, U = d - k * 2;
  m.form(x, y, z, [[0, oct(w + 0.08, d + 0.08, c)], [0.05, oct(w + 0.08, d + 0.08, c)], [0.09, oct(w + 0.01, d + 0.01, c)]], S.dark); m.form(x, y + 0.08, z, [[0, oct(w, d, c)], [q - 0.08, oct(w - k * 0.6, d - k * 0.6, c)]], o.a ?? S.hull);
  m.form(x, y + q, z, [[0, oct(w - 0.07 - k * 0.6, d - 0.07 - k * 0.6, c)], [0.04, oct(w - 0.07 - k * 0.6, d - 0.07 - k * 0.6, c)]], S.flow, { b: 0 }); m.form(x, y + q + 0.035, z, [[0, oct(w - k * 0.4, d - k * 0.4, c)], [h - q - 0.085, oct(T, U, c)], [h - q - 0.035, oct(T - 0.07, U - 0.07, c)]], o.b ?? S.hull);
  m.form(x, y + h - 0.012, z, [[0, oct(T - 0.2, U - 0.2, c * 0.8)], [0.02, oct(T - 0.2, U - 0.2, c * 0.8)]], S.dark, { b: 0.004 });
}
/** Round tower from a profile of [radius, height], with a ring of windows if asked for. */
export const shaft = (m: Model, x: number, y: number, z: number, prof: V2[], ink: Ink, seg = 28) => m.lathe(x, y, z, prof, ink, { seg });
/** Ring that floats: a dark tube with light on the inside. */
export const halo = (m: Model, x: number, y: number, z: number, R: number, t: number, S: Style, ink: Ink = S.hull) => { const p: V2[] = [[R - t, -t * 0.5], [R - t * 0.4, -t], [R + t * 0.5, -t], [R + t, -t * 0.4], [R + t, t * 0.4], [R + t * 0.5, t], [R - t * 0.4, t], [R - t, t * 0.5]]; m.lathe(x, y, z, p, ink, { seg: 44, hard: true }); m.lathe(x, y, z, [[R - t * 0.98, t * 0.52], [R - t * 1.05, 0], [R - t * 0.98, -t * 0.52]], S.flow, { seg: 44 }); m.lathe(x, y, z, [[R + t * 0.99, -t * 0.2], [R + t * 1.03, 0], [R + t * 0.99, t * 0.2]], S.glow, { seg: 44 }); };
/** Column of energy between two heads, held by blades. */
export function core(m: Model, x: number, y: number, z: number, r: number, h: number, S: Style, o: { n?: number; glow?: Ink; flow?: Ink; lamp?: number; cage?: Ink } = {}) {
  m.cyl(x, y, z, r * 1.45, h * 0.12, S.dark, { seg: 24 }); m.cyl(x, y + h * 0.12, z, r * 1.2, h * 0.06, S.mid, { r2: r, seg: 24 }); m.cyl(x, y + h * 0.16, z, r * 0.62, h * 0.7, o.glow ?? S.glow, { seg: 18, b: 0 }); for (const k of [0.3, 0.5, 0.7]) m.lathe(x, y + h * k, z, [[r * 0.64, -h * 0.03], [r * 0.9, 0], [r * 0.64, h * 0.03]], o.flow ?? S.flow, { seg: 22 });
  m.lathe(x, y + h * 0.84, z, [[r * 0.6, 0], [r * 1.2, h * 0.03], [r * 1.25, h * 0.08], [r * 0.9, h * 0.14], [r * 0.3, h * 0.17], [0.001, h * 0.17]], o.cage ?? S.hull, { seg: 24 }); round(o.n ?? 4, a => m.group(x, y, z, -a, () => m.plate(r * 1.12, 0, 0, [[-0.02, h * 0.06], [r * 0.45, h * 0.06], [r * 0.5, h * 0.4], [r * 0.16, h * 0.92], [-r * 0.1, h * 0.92], [r * 0.12, h * 0.45]], r * 0.22, o.cage ?? S.hull, { b: 0.005 })), 0.785); m.lamp(x, y + h * 0.5, z, o.lamp ?? S.lamp, r * 4.2);
}
/** Blade that leans inwards, with light along its edge. ry turns its front. */
export const blade = (m: Model, x: number, y: number, z: number, h: number, ry: number, S: Style, ink: Ink = S.hull, s = 1) => m.group(x, y, z, ry, () => { m.plate(0, 0, 0, [[-0.13 * s, 0], [0.16 * s, 0], [0.15 * s, h * 0.35], [-0.02 * s, h * 0.86], [-0.16 * s, h], [-0.14 * s, h * 0.6]], 0.1 * s, ink, { b: 0.012, top: 0.6 }); m.tube([[0.162 * s, h * 0.06, 0], [0.153 * s, h * 0.35, 0], [-0.015 * s, h * 0.85, 0], [-0.15 * s, h * 0.985, 0]], 0.011 * s, S.glow, 5); });
/** Needle with rings and a light on top. */
export const spire = (m: Model, x: number, y: number, z: number, h: number, S: Style, blink = 1) => { m.lathe(x, y, z, [[0.075, 0], [0.06, 0.05], [0.032, 0.09], [0.022, h * 0.6], [0.006, h]], S.dark, { seg: 10 }); for (const [k, r] of [[0.42, 0.07], [0.58, 0.05], [0.74, 0.035]]) m.lathe(x, y + h * k, z, [[0.012, -0.012], [r, -0.004], [r, 0.004], [0.012, 0.012]], S.hull, { seg: 14 }); m.ball(x, y + h, z, 0.02, S.glow); m.lamp(x, y + h, z, S.lamp, 0.32, blink); };
/** Rows of cooling ribs over a glowing bed. l runs along x before it is turned. */
export const ribs = (m: Model, x: number, y: number, z: number, l: number, w: number, S: Style, ry = 0, h = 0.07) => m.group(x, y, z, ry, () => { m.box(0, 0, 0, l + 0.05, 0.025, w + 0.05, S.dark, { b: 0.005 }); m.box(0, 0.02, 0, l - 0.01, 0.012, w - 0.02, S.glow, { b: 0 }); const n = Math.max(3, Math.round(l / 0.055)); for (let i = 0; i < n; i++) m.box(-l / 2 + (l * (i + 0.5)) / n, 0.015, 0, (l / n) * 0.5, h, w, S.mid, { b: 0 }); });
/** Cable duct with running light on top. */
export const duct = (m: Model, pts: V3[], S: Style, r = 0.04, ink: Ink = S.flow) => { m.tube(pts, r, S.dark, 8); m.tube(pts.map(p => [p[0], p[1] + r * 0.62, p[2]] as V3), r * 0.55, ink, 6); for (const p of [pts[0], pts[pts.length - 1]]) m.ball(p[0], p[1], p[2], r * 1.45, S.mid); };
/** Projector with a slow picture of light over it. */
export function holo(m: Model, x: number, y: number, z: number, s: number, S: Style, k: 'globe' | 'crystal' | 'tower' = 'globe') {
  m.cyl(x, y, z, s * 0.72, s * 0.16, S.dark, { r2: s * 0.6, seg: 18 }); m.cyl(x, y + s * 0.16, z, s * 0.46, s * 0.03, S.glow, { seg: 18, b: 0 }); const Y = y + s * 1.25;
  if (k === 'globe') { m.ball(x, Y, z, s * 0.62, S.holo); m.lathe(x, Y, z, [[s * 0.92, -0.004], [s * 0.96, 0], [s * 0.92, 0.004]], S.holo, { seg: 24 }); } else if (k === 'crystal') m.form(x, Y - s * 0.8, z, [[0, ngon(s * 0.08, 6)], [s * 0.6, ngon(s * 0.46, 6)], [s * 1.0, ngon(s * 0.46, 6)], [s * 1.6, ngon(s * 0.06, 6)]], S.holo, { b: 0 }); else { m.box(x, Y - s * 0.8, z, s * 0.8, s * 0.5, s * 0.8, S.holo, { b: 0 }); m.box(x, Y - s * 0.3, z, s * 0.42, s * 0.9, s * 0.42, S.holo, { b: 0 }); } m.lamp(x, Y, z, S.lamp, s * 2);
}
/** Doorway with a frame that leans, a lit edge and a dark leaf. It faces +z, or +x. */
export const portal = (m: Model, x: number, y: number, z: number, w: number, h: number, axis: 'x' | 'z', S: Style, leaf = true) => m.group(x, y, z, axis === 'x' ? Math.PI / 2 : 0, () => { const W = w / 2; for (const s of [1, -1]) { m.form(s * (W + 0.05), 0, 0.02, [[0, [[0.06, 0.07], [0.06, -0.05], [-0.06, -0.05], [-0.06, 0.07]]], [h, [[0.045, 0.045], [0.045, -0.05], [-0.06, -0.05], [-0.06, 0.045]]]], S.dark); m.box(s * (W - 0.008), 0.02, 0.066, 0.016, h - 0.05, 0.012, S.glow, { b: 0 }); } m.box(0, h - 0.02, 0.02, w + 0.24, 0.1, 0.16, S.team, { b: 0.02 }); m.box(0, h - 0.032, 0.066, w, 0.014, 0.014, S.glow, { b: 0 }); if (leaf) { m.box(0, 0, 0, w, h, 0.05, 'blk', { b: 0 }); m.box(0, 0, 0.022, w * 0.94, h * 0.96, 0.02, S.hex, { b: 0 }); } });
/** Cell with stored energy, as big as a barrel. */
export const cell = (m: Model, x: number, y: number, z: number, S: Style, s = 1, glow: Ink = S.glow) => { m.cyl(x, y, z, 0.075 * s, 0.05 * s, S.dark, { seg: 14 }); m.cyl(x, y + 0.05 * s, z, 0.05 * s, 0.13 * s, glow, { seg: 12, b: 0 }); m.cyl(x, y + 0.18 * s, z, 0.075 * s, 0.045 * s, S.team, { r2: 0.055 * s, seg: 14 }); };
/** Container with cut edges and a lit label. */
export const chest = (m: Model, x: number, y: number, z: number, l: number, S: Style, ry = 0, ink: Ink = S.team) => m.group(x, y, z, ry, () => { m.plate(0, 0, 0, [[-l / 2 + 0.03, 0], [l / 2 - 0.03, 0], [l / 2, 0.03], [l / 2, 0.17], [l / 2 - 0.03, 0.2], [-l / 2 + 0.03, 0.2], [-l / 2, 0.17], [-l / 2, 0.03]], 0.2, ink); m.box(0, 0.2, 0, l * 0.6, 0.008, 0.08, S.dark, { b: 0 }); m.box(0, 0.085, 0.1, l * 0.5, 0.016, 0.006, S.glow, { b: 0 }); });
/** Lamp on a thin post that bends. */
export const lampPost = (m: Model, x: number, z: number, S: Style, h = 0.62) => { m.tube([[x, 0.05, z], [x, h * 0.75, z], [x - 0.03, h, z], [x - 0.1, h + 0.04, z]], 0.012, S.dark, 6); m.box(x - 0.12, h + 0.03, z, 0.09, 0.014, 0.04, S.glow, { b: 0 }); m.lamp(x - 0.12, h, z, S.lamp, 0.42); };
/** Glass dome on a ring, with ribs. */
export function dome(m: Model, x: number, y: number, z: number, r: number, S: Style, ink: Ink = 'gls', n = 6, k = 1) {
  m.lathe(x, y, z, [[r * 1.12, 0], [r * 1.12, r * 0.09], [r * 1.02, r * 0.16]], S.dark, { seg: 32 }); m.lathe(x, y + r * 0.1, z, [[r * 1.09, 0], [r * 1.1, r * 0.03], [r * 1.09, r * 0.06]], S.glow, { seg: 32 }); m.ball(x, y + r * 0.1, z, r, ink, k, true);
  round(n, a => m.tube(Array.from({ length: 7 }, (_, i): V3 => { const q = (i / 6) * 1.5; return [x + Math.cos(a) * Math.cos(q) * r * 1.012, y + r * 0.1 + Math.sin(q) * r * 1.012 * k, z + Math.sin(a) * Math.cos(q) * r * 1.012]; }), r * 0.028, S.hull, 5)); m.cyl(x, y + r * (0.08 + k), z, r * 0.17, r * 0.07, S.dark, { seg: 14 });
}
/** Small things repeated around a middle: f draws one of them, pointing outwards along x. */
export const around = (m: Model, x: number, y: number, z: number, n: number, f: (i: number) => void, from = 0) => round(n, (a, i) => m.group(x, y, z, -a, () => f(i)), from);
