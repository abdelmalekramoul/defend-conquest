export const TAU = Math.PI * 2;
export const clamp = (v: number, a = 0, b = 1) => (v < a ? a : v > b ? b : v);
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
export const smooth = (a: number, b: number, x: number) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
export const dist = (ax: number, ay: number, bx: number, by: number) => Math.sqrt((ax - bx) * (ax - bx) + (ay - by) * (ay - by));
/** Any angle, brought between -PI and PI. */
export const wrap = (a: number) => { a = (a + Math.PI) % TAU; return a < 0 ? a + Math.PI : a - Math.PI; };
/** Turns from angle a to angle b, by at most max. */
export const turnTo = (a: number, b: number, max: number) => { const d = wrap(b - a); return Math.abs(d) <= max ? b : wrap(a + Math.sign(d) * max); };
export const lerpAngle = (a: number, b: number, t: number) => a + wrap(b - a) * t;

/** Random numbers that repeat for the same seed, so a match can be saved and replayed. */
export class Rng {
  s: number;
  constructor(seed: number) { this.s = seed >>> 0; }
  next() { let t = (this.s = (this.s + 0x6d2b79f5) >>> 0); t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }
  range(a: number, b: number) { return a + (b - a) * this.next(); }
  int(n: number) { return Math.floor(this.next() * n); }
  pick<X>(list: readonly X[]): X { return list[this.int(list.length)]; }
  chance(p: number) { return this.next() < p; }
}

/** Smooth 2D noise between -1 and 1. */
export class Noise {
  private p = new Uint8Array(512);
  constructor(seed: number) {
    const r = new Rng(seed), t = Array.from({ length: 256 }, (_, i) => i);
    for (let i = 255; i > 0; i--) { const j = r.int(i + 1); [t[i], t[j]] = [t[j], t[i]]; }
    for (let i = 0; i < 512; i++) this.p[i] = t[i & 255];
  }
  at(x: number, y: number) {
    const X = Math.floor(x), Y = Math.floor(y), fx = x - X, fy = y - Y, p = this.p;
    const g = (ix: number, iy: number, dx: number, dy: number) => { const h = p[p[ix & 255] + (iy & 255)] * 0.0245436926; return Math.cos(h) * dx + Math.sin(h) * dy; };
    const u = fx * fx * fx * (fx * (fx * 6 - 15) + 10), v = fy * fy * fy * (fy * (fy * 6 - 15) + 10);
    return 1.5 * lerp(lerp(g(X, Y, fx, fy), g(X + 1, Y, fx - 1, fy), u), lerp(g(X, Y + 1, fx, fy - 1), g(X + 1, Y + 1, fx - 1, fy - 1), u), v);
  }
  fbm(x: number, y: number, octaves = 4) { let s = 0, a = 0.5, f = 1; for (let i = 0; i < octaves; i++) { s += a * this.at(x * f, y * f); a *= 0.5; f *= 2.03; } return s; }
}
