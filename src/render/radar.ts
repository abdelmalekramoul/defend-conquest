import { COLORS, DEFS, isWall } from '../data/rules.ts';
import { SEA, HILL, type Field } from '../sim/field.ts';
import type { World } from '../sim/world.ts';
import { Actors } from './actors.ts';
import type { Stage } from './stage.ts';

const css = (h: number) => `#${h.toString(16).padStart(6, '0')}`, BASE = { green: [90, 104, 52], snow: [196, 208, 220], desert: [186, 146, 92] } as const, WOOD = { green: [46, 64, 32], snow: [66, 96, 84], desert: [120, 118, 62] } as const;
/** Paints the land as seen from high above, one dot for about each cell. */
export function landPicture(f: Field, w: number, h: number): HTMLCanvasElement {
  const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d')!, d = g.createImageData(w, h), { m } = f.spec, t = f.spec.theme;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const u = ((x + 0.5) / w * 2 - 1) * m, v = ((y + 0.5) / h * 2 - 1) * m, X = (u + v + f.n) / 2, Y = (v - u + f.n) / 2, i = (y * w + x) * 4; if (!f.ok(X, Y)) { d.data[i + 3] = 255; continue; }
    const q = f.cell(X, Y), z = f.z(X, Y); let p: readonly number[] = BASE[t], k = 0.86 + (z / HILL) * 0.16 + (f.z(X + 0.6, Y + 0.6) - z) * -0.55; if (z < SEA) { p = [36, 84, 122]; k = 1; } else if (f.pave[q]) p = [96, 96, 98]; else if (f.tree[q]) p = WOOD[t]; else if (f.track[Math.floor(Y) * (f.n + 1) + Math.floor(X)] > 0.5) p = [142, 116, 82];
    for (let j = 0; j < 3; j++) d.data[i + j] = p[j] * k; d.data[i + 3] = 255;
  }
  g.putImageData(d, 0, 0); return c;
}

/** The small map in the corner. */
export class Radar {
  private land: HTMLCanvasElement; private dark: HTMLCanvasElement; private c: CanvasRenderingContext2D; canvas: HTMLCanvasElement; private at = -1; pings: { x: number; y: number; t: number; c: string }[] = []; private w: number; private h: number;
  constructor(canvas: HTMLCanvasElement, world: World) { this.canvas = canvas; this.w = canvas.width; this.h = canvas.height; this.c = canvas.getContext('2d')!; this.land = landPicture(world.field, this.w, this.h); this.dark = document.createElement('canvas'); this.dark.width = this.w >> 1; this.dark.height = this.h >> 1; }
  /** From map to small map and back. */
  to(f: Field, x: number, y: number): [number, number] { const { m } = f.spec; return [((x - y) / m + 1) / 2 * this.w, ((x + y - f.n) / m + 1) / 2 * this.h]; }
  from(f: Field, px: number, py: number): [number, number] { const { m } = f.spec, u = (px * 2 - 1) * m, v = (py * 2 - 1) * m; return [(u + v + f.n) / 2, (v - u + f.n) / 2]; }
  draw(w: World, me: number, s: Stage, time: number, on: boolean) {
    const { c, w: W, h: H } = this, f = w.field; if (time - this.at < 0.09 && time >= this.at) return; this.at = time;
    if (!on) { const d = c.createImageData(W, H); for (let i = 0; i < d.data.length; i += 4) { const v = Math.random() * 38; d.data[i] = v * 0.8; d.data[i + 1] = v; d.data[i + 2] = v * 1.1; d.data[i + 3] = 255; } c.putImageData(d, 0, 0); return; }
    c.drawImage(this.land, 0, 0); const p = me >= 0 ? w.players[me] : null;
    for (let i = 0; i < f.ore.length; i += 1) if (f.ore[i] > 1 && (!p || p.seen[i])) { const [a, b] = this.to(f, i % f.n + 0.5, Math.floor(i / f.n) + 0.5); c.fillStyle = f.gem[i] ? '#c86af0' : '#e8b428'; c.fillRect(a, b, 1.6, 1.4); }
    for (const pass of [0, 1]) for (const e of w.ents) { if ((e.cx === undefined ? 1 : 0) !== pass || !Actors.shown(w, me, e) || (e.hide && e.o !== me)) continue; const [a, b] = this.to(f, e.x, e.y), k = e.cx !== undefined ? (isWall(e.t) ? 1.5 : Math.max(3, DEFS[e.t].w! * 1.25)) : 2.4; c.fillStyle = e.o < 0 ? '#c8c8c0' : css(COLORS[w.players[e.o].color].hex); if (e.o >= 0 && w.tick - e.hitAt < 12 && w.tick % 8 < 4) c.fillStyle = '#fff'; c.fillRect(a - k / 2, b - k / 2, k, k * (pass ? 1 : 0.8)); }
    if (p && !p.seen.every(q => q === 1)) { // what nobody has seen yet stays black
      const g = this.dark.getContext('2d')!, a = this.dark.width, b = this.dark.height, d = g.createImageData(a, b); for (let y = 0; y < b; y++) for (let x = 0; x < a; x++) { const [X, Y] = this.from(f, (x + 0.5) / a, (y + 0.5) / b); d.data[(y * a + x) * 4 + 3] = f.ok(X, Y) && p.seen[f.cell(X, Y)] ? 0 : 255; } g.putImageData(d, 0, 0); c.imageSmoothingEnabled = true; c.drawImage(this.dark, 0, 0, W, H);
    }
    const [x, y] = this.to(f, s.x, s.y), q = (s.w / s.ppu) * Math.SQRT2 / f.spec.m / 2 * W, r = (s.h / s.ppu) * Math.SQRT2 * 2 / f.spec.m / 2 * H; c.strokeStyle = '#fff'; c.lineWidth = 1.2; c.strokeRect(x - q / 2, y - r / 2, q, r);
    this.pings = this.pings.filter(k => { k.t += 0.03; const [a, b] = this.to(f, k.x, k.y), z = Math.max(2, 26 * (1 - k.t * 2.2)); c.strokeStyle = k.c; c.lineWidth = 1.6; c.strokeRect(a - z / 2, b - z / 2, z, z); return k.t < 1; });
  }
}
