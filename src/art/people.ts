import { Model } from './kit.ts';
import type { Ink } from './palette.ts';

interface Look { coat: Ink; vest: Ink; legs: Ink; hat: 'helmet' | 'round' | 'hard' | 'beret' | 'fedora' | 'visor'; hatInk?: Ink; pack?: Ink; wide?: number; arms?: 'gun' | 'down' | 'out' }

/** A soldier, a bit thicker than life so that he reads well from far above. The legs are their own pieces and walk. */
function man(o: Look, extra: (m: Model) => void) {
  const m = new Model(0.5), w = o.wide ?? 1;
  m.box(0, 0.235, 0, 0.115 * w, 0.15, 0.17 * w, o.coat, { b: 0.018, tz: 1.12 }); m.box(0.006, 0.262, 0, 0.13 * w, 0.115, 0.15 * w, o.vest, { b: 0.014 }); m.box(0, 0.225, 0, 0.125 * w, 0.028, 0.18 * w, 'boot', { b: 0 });
  m.twin('z', () => { m.box(0, 0.345, 0.1 * w, 0.1 * w, 0.05, 0.075 * w, 'teamp', { b: 0.012, tx: 0.7, tz: 0.7 }); });
  if (o.arms !== 'out') m.twin('z', s => { const down = o.arms === 'down'; m.tube([[0, 0.36, 0.105 * w], [down ? 0.01 : 0.03, 0.27, 0.125 * w], [down ? 0.03 : 0.11, down ? 0.2 : 0.275, down ? 0.125 * w : s > 0 ? 0.05 : 0.085]], 0.026 * w, o.coat, 6); m.ball(down ? 0.034 : 0.12, down ? 0.185 : 0.275, down ? 0.125 * w : s > 0 ? 0.045 : 0.08, 0.026, 'skin'); });
  m.cyl(0, 0.375, 0, 0.032, 0.03, 'skin', { seg: 7 }); m.ball(0.006, 0.435, 0, 0.052, 'skin'); const h = o.hatInk ?? 'teamp';
  if (o.hat === 'helmet') { m.ball(-0.002, 0.445, 0, 0.066, h, 0.95, true); m.cyl(-0.002, 0.437, 0, 0.069, 0.016, h, { seg: 12 }); m.box(0.05, 0.455, 0, 0.025, 0.026, 0.07, 'gls', { b: 0 }); m.box(-0.045, 0.41, 0, 0.03, 0.05, 0.09, h, { b: 0 }); }
  if (o.hat === 'round') { m.ball(0, 0.44, 0, 0.064, h, 1, true); m.cyl(0, 0.433, 0, 0.074, 0.012, h, { seg: 14 }); m.box(0.058, 0.462, 0, 0.012, 0.022, 0.022, 'brs', { b: 0 }); }
  if (o.hat === 'hard') { m.ball(0, 0.447, 0, 0.062, h, 0.9, true); m.cyl(0.012, 0.44, 0, 0.076, 0.012, h, { seg: 14 }); m.box(0, 0.495, 0, 0.1, 0.014, 0.02, h, { b: 0 }); m.box(0.066, 0.462, 0, 0.02, 0.024, 0.026, 'whl', { b: 0 }); }
  if (o.hat === 'beret') { m.ball(-0.012, 0.445, 0, 0.056, 'hair'); m.group(-0.005, 0.465, 0.008, 0, () => m.ball(0, 0, 0, 0.068, h, 0.5), 1, 0.25, 0); m.box(0.045, 0.475, -0.02, 0.012, 0.025, 0.022, 'brs', { b: 0 }); }
  if (o.hat === 'fedora') { m.cyl(0, 0.462, 0, 0.09, 0.012, h, { seg: 16 }); m.cyl(0, 0.47, 0, 0.055, 0.055, h, { r2: 0.046, seg: 12 }); m.cyl(0, 0.472, 0, 0.057, 0.016, 'teamp', { seg: 12 }); }
  if (o.hat === 'visor') { m.ball(0, 0.44, 0, 0.072, h); m.box(0.045, 0.425, 0, 0.045, 0.032, 0.095, 'cyn', { b: 0 }); m.cyl(0, 0.38, 0, 0.055, 0.03, 'gun', { seg: 10 }); }
  if (o.pack) { m.box(-0.095 * w, 0.255, 0, 0.075, 0.13, 0.14, o.pack, { b: 0.014 }); m.cyl(-0.095 * w, 0.4, 0, 0.026, 0.15, o.pack, { axis: 'z', seg: 7 }); }
  extra(m);
  for (const s of [1, -1]) { m.part(s > 0 ? 'legL' : 'legR', [0, 0.23, s * 0.05 * w]); m.box(0, 0.05, s * 0.05 * w, 0.072 * w, 0.19, 0.072 * w, o.legs, { b: 0.01, tx: 1.15, tz: 1.1 }); m.box(0.014, 0, s * 0.05 * w, 0.11 * w, 0.065, 0.075 * w, 'boot', { b: 0.012 }); }
  return m.finish();
}
const rifle = (m: Model, l = 0.3, z = 0.05, y = 0.285) => { m.box(0.16, y - 0.018, z, l * 0.6, 0.036, 0.028, 'drk', { b: 0 }); m.cyl(0.16 + l * 0.45, y + 0.004, z, 0.0095, l * 0.5, 'blk', { axis: 'x', seg: 6 }); m.box(0.15, y - 0.06, z, 0.03, 0.05, 0.02, 'blk', { b: 0, rz: 0.2 }); m.box(0.03, y - 0.03, z, 0.09, 0.04, 0.022, 'wood', { b: 0 }); };

export const ranger = () => man({ coat: 'clob', vest: 'teamc', legs: 'clob', hat: 'helmet', pack: 'pack' }, m => rifle(m, 0.34));
export const trooper = () => man({ coat: 'clor', vest: 'teamc', legs: 'pack', hat: 'round' }, m => { rifle(m, 0.27); m.cyl(0.17, 0.225, 0.05, 0.038, 0.03, 'gun', { axis: 'x', seg: 10 }); m.box(0, 0.16, 0, 0.13, 0.08, 0.185, 'clor', { b: 0.01, tx: 0.92, tz: 0.92 }); });
export const engineer = () => man({ coat: 'teamc', vest: 'yel', legs: 'teamc', hat: 'hard', hatInk: 'yel', arms: 'down' }, m => { m.box(0.05, 0.1, 0.13, 0.15, 0.08, 0.05, 'redl', { b: 0.008 }); m.box(0.05, 0.18, 0.13, 0.06, 0.02, 0.014, 'drk', { b: 0 }); m.box(0.05, 0.13, -0.135, 0.02, 0.1, 0.02, 'chr', { b: 0 }); m.box(-0.03, 0.31, 0, 0.1, 0.02, 0.17, 'whl', { b: 0 }); });
export const flaktrooper = () => man({ coat: 'clor', vest: 'teamc', legs: 'clor', hat: 'round', pack: 'ird', wide: 1.06 }, m => { m.group(0.03, 0.4, 0.1, 0, () => { m.cyl(0, 0, 0, 0.036, 0.42, 'irn', { axis: 'x', seg: 10 }); m.cyl(0.22, 0, 0, 0.05, 0.06, 'ird', { axis: 'x', seg: 10, cap: 'blk' }); m.cyl(-0.2, 0, 0, 0.046, 0.06, 'ird', { axis: 'x', seg: 10, cap: 'blk' }); m.box(0.06, 0.03, 0, 0.08, 0.04, 0.03, 'teamp', { b: 0 }); }, 1, 0, 0.12); });
export const agent = () => man({ coat: 'blk', vest: 'drk', legs: 'blk', hat: 'fedora', hatInk: 'drk', arms: 'down' }, m => { m.box(0.066, 0.27, 0, 0.012, 0.1, 0.05, 'whp', { b: 0, tz: 1.5 }); m.box(0.072, 0.27, 0, 0.012, 0.09, 0.016, 'teamp', { b: 0 }); m.box(0.03, 0.075, 0.13, 0.17, 0.11, 0.04, 'wood', { b: 0.008 }); m.box(0.03, 0.12, 0.152, 0.03, 0.02, 0.006, 'brs', { b: 0 }); });
export const major = () => man({ coat: 'teamc', vest: 'drk', legs: 'olv', hat: 'beret', wide: 1.08 }, m => { rifle(m, 0.42, 0.055); m.box(0.2, 0.31, 0.055, 0.1, 0.03, 0.026, 'gls', { b: 0 }); m.box(0.17, 0.2, 0.055, 0.05, 0.08, 0.03, 'brs', { b: 0 }); m.tube([[-0.05, 0.37, 0.02], [-0.11, 0.33, 0.035], [-0.16, 0.25, 0.01], [-0.19, 0.2, 0.04]], 0.022, 'teamp', 6); m.lamp(0, 0.3, 0, 0xffe0a0, 0.25); });
export const shock = () => man({ coat: 'ird', vest: 'team', legs: 'ird', hat: 'visor', hatInk: 'teamp', wide: 1.34, arms: 'out' }, m => {
  m.box(-0.12, 0.23, 0, 0.1, 0.2, 0.2, 'irn'); m.twin('z', () => { m.cyl(-0.125, 0.42, 0.07, 0.03, 0.12, 'cop', { seg: 9 }); m.ball(-0.125, 0.56, 0.07, 0.036, 'chr'); m.tube([[0, 0.36, 0.14], [0.05, 0.27, 0.18], [0.14, 0.25, 0.14]], 0.036, 'ird', 7); m.box(0.17, 0.215, 0.135, 0.12, 0.07, 0.075, 'team', { b: 0.012 }); m.cyl(0.24, 0.25, 0.135, 0.03, 0.05, 'cop', { axis: 'x', seg: 9 }); m.ball(0.275, 0.25, 0.135, 0.024, 'arc'); }); m.lamp(0.28, 0.25, 0, 0x7ea0ff, 0.5); m.lamp(-0.12, 0.58, 0, 0x7ea0ff, 0.35);
});
export const skyranger = () => man({ coat: 'wht', vest: 'team', legs: 'nav', hat: 'visor', hatInk: 'wht', wide: 1.08 }, m => {
  rifle(m, 0.34); m.box(-0.1, 0.27, 0, 0.09, 0.13, 0.13, 'gun'); m.twin('z', () => { m.cyl(-0.115, 0.2, 0.09, 0.042, 0.22, 'team', { r2: 0.03, seg: 10 }); m.cyl(-0.115, 0.17, 0.09, 0.034, 0.04, 'fire', { r2: 0.04, seg: 10 }); m.plate(-0.12, 0.33, 0.1, [[-0.05, 0], [0.08, 0], [-0.02, 0.24], [-0.07, 0.24]], 0.016, 'teamp', { axis: 'y', b: 0 }); }); m.lamp(-0.115, 0.14, 0, 0xffa040, 0.7);
});
export function hound() {
  const m = new Model(0.5); m.tube([[-0.17, 0.215, 0], [-0.05, 0.23, 0], [0.1, 0.235, 0], [0.16, 0.25, 0]], 0.062, 'fur', 9); m.ball(-0.17, 0.215, 0, 0.062, 'fur'); m.ball(0.12, 0.225, 0, 0.074, 'furl'); m.box(-0.02, 0.215, 0, 0.17, 0.082, 0.135, 'teamc', { b: 0.012 }); m.tube([[0.13, 0.25, 0], [0.2, 0.33, 0]], 0.044, 'fur', 8); m.box(0.18, 0.285, 0, 0.03, 0.03, 0.1, 'brs', { b: 0, rz: -0.6 });
  m.ball(0.225, 0.345, 0, 0.055, 'fur'); m.box(0.285, 0.31, 0, 0.09, 0.042, 0.05, 'furl', { b: 0.008, tx: 0.8 }); m.box(0.33, 0.335, 0, 0.018, 0.018, 0.026, 'blk', { b: 0 }); m.twin('z', () => { m.box(0.2, 0.38, 0.032, 0.035, 0.06, 0.026, 'fur', { b: 0, tx: 0.3, tz: 0.4 }); m.box(0.262, 0.355, 0.03, 0.014, 0.012, 0.012, 'blk', { b: 0 }); }); m.tube([[-0.21, 0.24, 0], [-0.28, 0.3, 0], [-0.31, 0.36, 0]], 0.02, 'fur', 6);
  const leg = (x: number, z: number) => { m.box(x, 0.03, z, 0.034, 0.17, 0.034, 'fur', { b: 0, tx: 1.5, tz: 1.3 }); m.box(x + 0.012, 0, z, 0.056, 0.03, 0.04, 'furl', { b: 0 }); };
  m.part('legL', [0, 0.2, 0]); leg(0.12, 0.045); leg(-0.17, -0.045); m.part('legR', [0, 0.2, 0]); leg(0.12, -0.045); leg(-0.17, 0.045); return m.finish();
}
/** Sandbags around a soldier who has dug in. */
export function f_bags() {
  const m = new Model(0.5); for (let j = 0; j < 2; j++) for (let i = 0; i < 9 - j; i++) { const a = -2.2 + (i + j * 0.5) * 0.55, r = 0.3 - j * 0.02; m.group(Math.cos(a) * r, 0.005 + j * 0.07, Math.sin(a) * r, -a + 1.57, () => m.box(0, 0, 0, 0.16, 0.075, 0.1, 'furl', { b: 0.022 })); } return m.finish();
}
