import { Model } from './kit.ts';
import { barrel, chimney, crate, door, fan, flag, floor, lattice, mast } from './bits.ts';
import type { Ink } from './palette.ts';

const gable = (m: Model, x: number, y: number, z: number, w: number, d: number, h: number, wall: Ink, roof: Ink) => {
  m.plate(x, y, z, [[-w / 2 + 0.03, 0], [w / 2 - 0.03, 0], [0, h - 0.03]], d - 0.12, wall, { ry: Math.PI / 2, b: 0 });
  for (const s of [1, -1]) { const l = Math.hypot(w / 2 + 0.08, h * 1.12), a = Math.atan2(h, w / 2); m.group(x, y + h, z, 0, () => m.box(0, -0.02, s * (l / 2) - s * 0.01, d + 0.06, 0.05, l, roof, { b: 0.01 }), 1, s * a, 0); }
};
const awning = (m: Model, x: number, y: number, z: number, w: number, ink: Ink) => m.group(x, y, z, 0, () => { const n = Math.round(w / 0.12); for (let i = 0; i < n; i++) m.box(-w / 2 + (i + 0.5) * (w / n), 0, 0.13, w / n, 0.025, 0.28, i % 2 ? 'clow' : ink, { b: 0 }); }, 1, 0.35, 0);
const ac = (m: Model, x: number, y: number, z: number) => { m.box(x, y, z, 0.3, 0.16, 0.26, 'stl'); fan(m, x, y + 0.16, z, 0.1); };

export function n_house() {
  const m = new Model(0.4); floor(m, 2, 2, 'slab', null); m.box(0, 0.05, 0, 1.88, 0.03, 1.88, 'lf2', { b: 0 }); m.box(0.1, 0.07, 0.75, 0.3, 0.02, 0.42, 'con', { b: 0 });
  m.box(-0.08, 0.07, -0.1, 1.3, 0.86, 1.2, 'walw'); m.box(-0.08, 0.07, -0.1, 1.36, 0.14, 1.26, 'cond'); gable(m, -0.08, 0.92, -0.1, 1.3, 1.36, 0.52, 'wal', 'roof'); door(m, 0.1, 0.08, 0.52, 0.24, 0.42, 'z', 'wood'); m.box(0.1, 0.52, 0.62, 0.44, 0.04, 0.26, 'roof', { b: 0 }); chimney(m, -0.42, 1.0, -0.38, 0.09, 0.62, 'brk', 'cond', 0.35, 'smoke');
  m.lump(0.72, 0.18, 0.62, 0.17, 'lf1', 3); m.lump(0.76, 0.16, 0.3, 0.14, 'lf3', 5); m.lump(-0.76, 0.18, 0.7, 0.16, 'lf1', 8); for (let i = 0; i < 6; i++) m.box(0.9, 0.07, -0.8 + i * 0.16, 0.03, 0.2, 0.1, 'clow', { b: 0 }); m.box(0.9, 0.18, -0.4, 0.02, 0.03, 0.96, 'clow', { b: 0 }); m.lamp(0.1, 0.5, 0.7, 0xffd090, 0.5); return m.finish();
}
export function n_shop() {
  const m = new Model(0.42); floor(m, 3, 2, 'slab', null); m.box(-0.1, 0.07, -0.18, 2.6, 0.95, 1.45, 'walr'); m.box(-0.1, 1.02, -0.18, 2.7, 0.1, 1.55, 'wal'); m.box(-0.1, 1.06, -0.18, 2.5, 0.07, 1.35, 'cond', { b: 0 });
  m.box(-0.1, 0.12, 0.555, 2.1, 0.4, 0.03, 'gls', { b: 0 }); for (let i = 0; i < 5; i++) m.box(-1.15 + i * 0.525, 0.1, 0.57, 0.04, 0.44, 0.03, 'wood', { b: 0 }); awning(m, -0.1, 0.66, 0.54, 2.2, 'cloth'); m.box(-0.1, 0.72, 0.56, 1.5, 0.22, 0.05, 'nav', { b: 0.01 }); for (let i = 0; i < 6; i++) m.box(-0.62 + i * 0.2, 0.77, 0.59, 0.11, 0.12, 0.02, 'warm', { b: 0 });
  ac(m, -0.8, 1.1, -0.4); ac(m, 0.0, 1.1, -0.5); m.cyl(0.8, 1.1, -0.45, 0.2, 0.42, 'woo', { seg: 16, cap: 'wood' }); m.cyl(0.8, 1.52, -0.45, 0.24, 0.16, 'roofb', { r2: 0.02, seg: 16 }); crate(m, 1.2, 0.07, 0.78, 0.2, 0.3); crate(m, 1.02, 0.07, 0.82, 0.16, 0.9); barrel(m, -1.32, 0.07, 0.72, 'woo', 0.08); m.lamp(-0.1, 0.8, 0.8, 0xffd890, 1.1); return m.finish();
}
export function n_block() {
  const m = new Model(0.45); floor(m, 3, 3, 'slab', null); m.box(-0.1, 0.07, -0.1, 2.35, 0.5, 2.35, 'cond'); m.box(-0.1, 0.5, -0.1, 2.25, 1.55, 2.25, 'waly'); m.box(-0.1, 1.02, -0.1, 2.32, 0.05, 2.32, 'wal', { b: 0 }); m.box(-0.1, 1.54, -0.1, 2.32, 0.05, 2.32, 'wal', { b: 0 }); m.box(-0.1, 2.05, -0.1, 2.42, 0.13, 2.42, 'wal'); m.box(-0.1, 2.1, -0.1, 2.2, 0.09, 2.2, 'cond', { b: 0 });
  m.box(-0.1, 0.12, 1.08, 1.8, 0.32, 0.03, 'gls', { b: 0 }); door(m, 0.5, 0.07, 1.09, 0.34, 0.4, 'z', 'wood'); awning(m, -0.42, 0.52, 1.08, 1.1, 'cloth'); for (let k = 0; k < 2; k++) for (const x of [-0.7, 0.1]) { m.box(x, 0.72 + k * 0.52, 1.14, 0.42, 0.03, 0.2, 'con', { b: 0 }); for (let i = 0; i < 5; i++) m.box(x - 0.18 + i * 0.09, 0.75 + k * 0.52, 1.23, 0.012, 0.12, 0.012, 'drk', { b: 0 }); m.box(x, 0.87 + k * 0.52, 1.23, 0.42, 0.015, 0.02, 'drk', { b: 0 }); }
  m.box(-0.5, 2.18, -0.5, 0.7, 0.42, 0.6, 'walr'); m.box(-0.5, 2.6, -0.5, 0.78, 0.05, 0.68, 'cond'); ac(m, 0.45, 2.18, -0.55); ac(m, 0.5, 2.18, 0.1); mast(m, -0.7, 2.64, -0.6, 0.6); m.cyl(-0.55, 2.18, 0.4, 0.19, 0.36, 'woo', { seg: 14, cap: 'wood' }); m.cyl(-0.55, 2.54, 0.4, 0.22, 0.14, 'roofb', { r2: 0.02, seg: 14 }); m.lamp(0.5, 0.5, 1.4, 0xffd890, 0.8); m.lump(1.28, 0.2, 1.24, 0.17, 'lf1', 2); m.lump(-1.28, 0.2, 1.26, 0.16, 'lf2', 9); return m.finish();
}
export function n_clinic() {
  const m = new Model(0.42); floor(m, 3, 2); m.box(-0.3, 0.07, -0.12, 2.1, 0.62, 1.4, 'cwin'); m.box(-0.3, 0.68, -0.12, 2.2, 0.09, 1.5, 'team'); m.box(-0.55, 0.76, -0.2, 1.2, 0.5, 1.05, 'cwin'); m.box(-0.55, 1.25, -0.2, 1.28, 0.08, 1.12, 'team'); m.box(-0.55, 1.33, -0.2, 0.9, 0.02, 0.9, 'asph', { b: 0 });
  for (const s of [-0.16, 0.16]) m.box(-0.55 + s, 1.35, -0.2, 0.08, 0.01, 0.46, 'whl', { b: 0 }); m.box(-0.55, 1.35, -0.2, 0.26, 0.01, 0.08, 'whl', { b: 0 }); m.box(1.02, 0.07, 0.1, 0.64, 0.46, 0.9, 'wht'); m.box(1.02, 0.53, 0.1, 0.72, 0.07, 1.0, 'team'); door(m, 1.36, 0.07, 0.1, 0.44, 0.36, 'x', 'gls');
  m.group(0.35, 0.86, 0.36, 0, () => { m.box(0, 0, 0, 0.5, 0.5, 0.06, 'whp', { b: 0.02 }); m.box(0, 0.08, 0.02, 0.12, 0.34, 0.06, 'grn', { b: 0 }); m.box(0, 0.19, 0.02, 0.34, 0.12, 0.06, 'grn', { b: 0 }); }); m.box(0.35, 0.76, 0.34, 0.06, 0.12, 0.05, 'gun', { b: 0 }); ac(m, 0.35, 0.77, -0.5); flag(m, 1.3, 0.05, 0.8, 1.0); m.lump(-1.25, 0.2, 0.78, 0.16, 'lf1', 4); m.lump(-0.95, 0.18, 0.8, 0.13, 'lf2', 6); m.lamp(0.35, 1.1, 0.5, 0x70ff90, 0.9); return m.finish();
}
export function n_derrick() {
  const m = new Model(0.4); floor(m, 2, 2, 'cond'); m.box(-0.35, 0.06, -0.35, 0.95, 0.1, 0.95, 'wood'); lattice(m, -0.35, 0.14, -0.35, 0.8, 0.2, 1.9, 5, 'irn', 0.026); m.box(-0.35, 2.02, -0.35, 0.34, 0.06, 0.34, 'team'); m.cyl(-0.35, 2.08, -0.35, 0.05, 0.16, 'gun', { seg: 8 }); m.cyl(-0.35, 0.14, -0.35, 0.05, 1.85, 'drk', { seg: 8 }); m.lamp(-0.35, 2.28, -0.35, 0xff5030, 0.6, 1.1); m.box(-0.35, 0.95, -0.35, 0.6, 0.04, 0.6, 'team', { b: 0 });
  m.cyl(0.62, 0.06, -0.55, 0.24, 0.5, 'rst', { seg: 18, cap: 'ird' }); m.cyl(0.62, 0.42, -0.55, 0.25, 0.07, 'team', { seg: 18 }); m.tube([[0.62, 0.2, -0.32], [0.62, 0.14, 0.1], [0.4, 0.14, 0.3]], 0.03, 'cop', 7); m.box(0.12, 0.06, 0.56, 0.9, 0.08, 0.34, 'ird'); m.plate(0.12, 0.12, 0.56, [[-0.14, 0], [0.14, 0], [0.03, 0.5], [-0.03, 0.5]], 0.14, 'irn', { b: 0.01 }); m.box(-0.22, 0.13, 0.56, 0.2, 0.2, 0.26, 'ribd'); m.cyl(0.6, 0.06, 0.56, 0.05, 0.16, 'cop', { seg: 9 }); barrel(m, 0.8, 0.06, 0.8, 'rst'); barrel(m, -0.78, 0.06, 0.78, 'ird');
  m.part('pump', [0.12, 0.62, 0.56]); m.box(0.14, 0.6, 0.56, 0.86, 0.07, 0.07, 'team', { b: 0.012 }); m.plate(0.56, 0.62, 0.56, [[-0.06, -0.14], [0.06, -0.1], [0.08, 0.04], [0.02, 0.14], [-0.06, 0.12]], 0.09, 'yel', { b: 0.012 }); m.cyl(0.63, 0.3, 0.56, 0.01, 0.28, 'blk', { seg: 5 }); m.box(-0.26, 0.5, 0.56, 0.16, 0.2, 0.14, 'ird'); return m.finish();
}
export function lamp() { const m = new Model(1); m.cyl(0, 0, 0, 0.045, 0.1, 'drk', { seg: 8 }); m.cyl(0, 0, 0, 0.02, 1.15, 'gun', { r2: 0.015, seg: 6 }); m.tube([[0, 1.14, 0], [0.06, 1.22, 0], [0.24, 1.23, 0]], 0.014, 'gun', 5); m.box(0.26, 1.19, 0, 0.16, 0.035, 0.06, 'gun', { b: 0 }); m.box(0.27, 1.182, 0, 0.12, 0.012, 0.045, 'warm', { b: 0 }); m.lamp(0.27, 1.17, 0, 0xffd490, 0.6); return m.finish(); }
export function car() {
  const m = new Model(0.5); m.twin('z', () => { for (const x of [-0.2, 0.22]) { m.cyl(x, 0.065, 0.14, 0.065, 0.05, 'rub', { axis: 'z', seg: 10 }); m.cyl(x, 0.065, 0.155, 0.035, 0.05, 'chr', { axis: 'z', seg: 7 }); } m.box(0.36, 0.13, 0.09, 0.03, 0.035, 0.05, 'whl', { b: 0 }); m.box(-0.37, 0.13, 0.09, 0.02, 0.035, 0.05, 'redl', { b: 0 }); });
  m.plate(0, 0.05, 0, [[-0.37, 0], [0.36, 0], [0.38, 0.09], [0.16, 0.14], [-0.36, 0.14]], 0.31, 'teamp', { b: 0.018 }); m.plate(-0.04, 0.18, 0, [[-0.24, 0], [0.18, 0], [0.08, 0.12], [-0.17, 0.12]], 0.27, 'gls', { top: 0.82, b: 0.01 }); m.box(-0.085, 0.295, 0, 0.24, 0.02, 0.21, 'teamp', { b: 0 }); return m.finish();
}
/** The machine that brings ore up to the surface. */
export function drill() {
  const m = new Model(0.4); m.cyl(0, -0.05, 0, 0.42, 0.13, 'cond', { seg: 8, flat: true }); for (let i = 0; i < 3; i++) { const a = i * 2.094 + 0.5; m.tube([[Math.cos(a) * 0.36, 0.06, Math.sin(a) * 0.36], [Math.cos(a) * 0.1, 0.98, Math.sin(a) * 0.1]], 0.035, 'yel', 6); } m.cyl(0, 0.92, 0, 0.16, 0.18, 'gun', { seg: 12 }); m.cyl(0, 1.1, 0, 0.09, 0.08, 'redl', { seg: 10 }); m.lamp(0, 1.16, 0, 0xffb040, 0.5, 1); m.box(0.26, 0.05, 0.22, 0.2, 0.18, 0.16, 'rst');
  m.part('spin', [0, 0, 0], [1, 5]); m.cyl(0, 0.1, 0, 0.05, 0.84, 'stl', { seg: 8, flat: true }); for (let i = 0; i < 4; i++) m.cyl(0, 0.08 + i * 0.09, 0, 0.09 + i * 0.022, 0.03, 'cop', { seg: 7, flat: true }); m.box(0, 0.75, 0, 0.26, 0.05, 0.05, 'haz', { b: 0 }); for (let i = 0; i < 7; i++) m.lump(Math.cos(i * 0.9) * 0.28, 0.06, Math.sin(i * 0.9) * 0.28, 0.07, 'gold', i, { hard: true, seg: 4 }); return m.finish();
}
/** The box with a surprise in it. */
export function bonus() { const m = new Model(1); m.box(0, 0, 0, 0.44, 0.4, 0.44, 'woo', { b: 0.02 }); m.box(0, 0.17, 0, 0.46, 0.07, 0.46, 'yel', { b: 0 }); m.box(0, 0.02, 0, 0.08, 0.4, 0.46, 'yel', { b: 0 }); m.box(0, 0.02, 0, 0.46, 0.4, 0.08, 'yel', { b: 0 }); m.box(0, 0.405, 0, 0.16, 0.02, 0.16, 'warm', { b: 0 }); m.lamp(0, 0.5, 0, 0xffd060, 0.9); return m.finish(); }
