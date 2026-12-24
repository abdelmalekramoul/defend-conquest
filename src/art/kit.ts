import { INK, type Ink } from './palette.ts';

export type V3 = [number, number, number];
export type V2 = [number, number];
type F4 = [number, number, number, number];
/** One moving piece of a model. */
export interface Part {
  name: string; pivot: V3;
  /** Turns all the time around an axis, in radians per second. */
  spin?: [0 | 1 | 2, number];
  pos: number[]; nrm: number[]; col: number[]; mat: number[]; ext: number[];
  /** Where a point lies on its face, and how far away the edges are. The shader uses it for seams, bolts and worn edges. */
  face: number[]; idx: number[]; ao?: Uint8Array;
}
export interface Lamp { at: V3; c: number; s: number; blink?: number }
export interface Puff { at: V3; s: number; kind: 'steam' | 'smoke' | 'dark' }
interface BoxOpt { b?: number; tx?: number; tz?: number; sx?: number; sz?: number; ry?: number; rx?: number; rz?: number }
interface SolidOpt { b?: number; shade?: number; sharp?: (i: number, j: number) => boolean }

/** Stands for "no edge near". */
const FAR = 15, TAU = Math.PI * 2;

/**
 * A small modelling kit. Every unit and building is put together here from solid shapes,
 * the way a modeller would do it: x is forward, y is up, z is to the right side. One unit is one cell of the map.
 * Edges are cut and shaded round, so that they catch the light like real steel, and long faces are divided to hold soft shadows.
 */
export class Model {
  parts: Part[] = []; lamps: Lamp[] = []; puffs: Puff[] = [];
  /** Things that never touch the ground get no mud: this lifts them for the shader only. */
  lift = 0;
  private p!: Part; private m: number[] = [1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0]; private k: number[] = [1, 0, 0, 0, 1, 0, 0, 0, 1]; private flip = false; private n = 0; private grid = 0.3;

  constructor(grid = 0.3) { this.grid = grid; this.part('body'); }

  part(name: string, pivot: V3 = [0, 0, 0], spin?: Part['spin']) {
    const old = this.parts.find(q => q.name === name); if (old) { this.p = old; return this; }
    this.p = { name, pivot, spin, pos: [], nrm: [], col: [], mat: [], ext: [], face: [], idx: [] }; this.parts.push(this.p); return this;
  }
  lamp(x: number, y: number, z: number, c: number, s = 0.5, blink = 0) { this.lamps.push({ at: this.at([x, y, z]), c, s, blink }); return this; }
  puff(x: number, y: number, z: number, s = 1, kind: Puff['kind'] = 'steam') { this.puffs.push({ at: this.at([x, y, z]), s, kind }); return this; }

  // ---------------------------------------------------------------- moving the pencil
  private at(v: V3): V3 { const m = this.m; return [m[0] * v[0] + m[1] * v[1] + m[2] * v[2] + m[9], m[3] * v[0] + m[4] * v[1] + m[5] * v[2] + m[10], m[6] * v[0] + m[7] * v[1] + m[8] * v[2] + m[11]]; }
  /** Draws f moved, turned around the upright axis, and resized, in all directions or in each one differently. */
  group(x: number, y: number, z: number, ry: number, f: () => void, s: number | V3 = 1, rx = 0, rz = 0) { this.with(turn(ry, rx, rz, s), [x, y, z], false, f); return this; }
  /** Draws f twice, the second time mirrored to the other side. */
  twin(axis: 'x' | 'z', f: (side: number) => void) { f(1); this.with(axis === 'x' ? [-1, 0, 0, 0, 1, 0, 0, 0, 1] : [1, 0, 0, 0, 1, 0, 0, 0, -1], [0, 0, 0], true, () => f(-1)); return this; }
  private with(r: number[], t: V3, mirror: boolean, f: () => void) {
    const o = this.m, k = this.k, fl = this.flip, a = o, T = this.at(t);
    const m = [a[0] * r[0] + a[1] * r[3] + a[2] * r[6], a[0] * r[1] + a[1] * r[4] + a[2] * r[7], a[0] * r[2] + a[1] * r[5] + a[2] * r[8], a[3] * r[0] + a[4] * r[3] + a[5] * r[6], a[3] * r[1] + a[4] * r[4] + a[5] * r[7], a[3] * r[2] + a[4] * r[5] + a[5] * r[8], a[6] * r[0] + a[7] * r[3] + a[8] * r[6], a[6] * r[1] + a[7] * r[4] + a[8] * r[7], a[6] * r[2] + a[7] * r[5] + a[8] * r[8]];
    if (mirror) this.flip = !this.flip; const s = this.flip ? -1 : 1, [A, B, C, D, E, F, G, H, I] = m; // directions need their own table, or squeezed shapes get wrong light
    this.k = [E * I - F * H, F * G - D * I, D * H - E * G, C * H - B * I, A * I - C * G, B * G - A * H, B * F - C * E, C * D - A * F, A * E - B * D].map(v => v * s);
    this.m = [...m, ...T]; f(); this.m = o; this.k = k; this.flip = fl;
  }

  // ---------------------------------------------------------------- faces
  private vert(v: V3, n: V3, ink: Ink, shade: number, f: F4) {
    const p = this.p, m = this.k, k = INK[ink] as { c: number; p: number; r: number; m: number; w: number; team?: boolean }, w = this.at(v), pv = p.pivot;
    const N = unit3([m[0] * n[0] + m[1] * n[1] + m[2] * n[2], m[3] * n[0] + m[4] * n[1] + m[5] * n[2], m[6] * n[0] + m[7] * n[1] + m[8] * n[2]]);
    p.pos.push(w[0] - pv[0], w[1] - pv[1], w[2] - pv[2]); p.nrm.push(N[0], N[1], N[2]);
    const c = (s: number) => Math.min(255, Math.round(((k.c >> s) & 255) * shade)); p.col.push(c(16), c(8), c(0));
    p.mat.push(k.p, Math.round(k.r * 255), Math.round(k.m * 255), Math.round(k.w * 255)); p.ext.push(k.team ? 255 : 0, this.n, Math.max(0, Math.min(255, Math.round((w[1] + this.lift) * 80)))); p.face.push(f[0], f[1], f[2], f[3]);
    return p.pos.length / 3 - 1;
  }
  private tri(a: number, b: number, c: number) { this.p.idx.push(a, this.flip ? c : b, this.flip ? b : c); }
  private cuts(l: number) { return Math.max(1, Math.min(10, Math.round(l / this.grid))); }
  /** Curved sheet from a function on a grid. */
  private sheet(nu: number, nv: number, f: (u: number, v: number) => V3, ink: Ink, shade: number, normal: (u: number, v: number) => V3, face: (u: number, v: number) => F4) {
    const id: number[][] = []; for (let j = 0; j <= nv; j++) { id.push([]); for (let i = 0; i <= nu; i++) id[j].push(this.vert(f(i / nu, j / nv), normal(i / nu, j / nv), ink, shade, face(i / nu, j / nv))); }
    for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { this.tri(id[j][i], id[j][i + 1], id[j + 1][i + 1]); this.tri(id[j][i], id[j + 1][i + 1], id[j + 1][i]); }
  }
  /** Face with four corners, against the clock. It is turned so that patterns stand upright. */
  private quad(p: V3[], n: V3, ink: Ink, shade: number) {
    const flat = Math.abs(n[1]) > 0.9; let s = 0, best = -9;
    for (let i = 0; i < 4; i++) { const a = p[i], b = p[(i + 1) % 4], c = p[(i + 2) % 4], d = p[(i + 3) % 4], r = flat ? (b[0] - a[0] + c[0] - d[0]) / (len(a, b) + len(d, c) || 1) : (d[1] - a[1] + c[1] - b[1]) / (len(a, d) + len(b, c) || 1); if (r > best + 1e-6) { best = r; s = i; } }
    const [a, b, c, d] = [0, 1, 2, 3].map(i => p[(s + i) % 4]), w0 = len(a, b), w1 = len(d, c), h = (len(a, d) + len(b, c)) / 2, nu = this.cuts(Math.max(w0, w1)), nv = this.cuts(h), id: number[][] = [];
    for (let j = 0; j <= nv; j++) { const t = j / nv, L = mix(a, d, t), R = mix(b, c, t), w = w0 + (w1 - w0) * t; id.push([]); for (let i = 0; i <= nu; i++) { const u = i / nu; id[j].push(this.vert(mix(L, R, u), n, ink, shade, [(u - 0.5) * w, (t - 0.5) * h, w / 2, h / 2])); } }
    for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { this.tri(id[j][i], id[j][i + 1], id[j + 1][i + 1]); this.tri(id[j][i], id[j + 1][i + 1], id[j + 1][i]); }
  }
  /** Face with any number of corners, against the clock. */
  private gon(p: V3[], n: V3, ink: Ink, shade: number) {
    const t: V3 = Math.abs(n[1]) > 0.9 ? unit3([1, -n[0] / n[1], 0]) : unit3([n[2], 0, -n[0]]), up = cross(n, t), a = p.map(q => [dot(q, t), dot(q, up)] as V2), xs = a.map(q => q[0]), ys = a.map(q => q[1]), cx = (Math.min(...xs) + Math.max(...xs)) / 2, cy = (Math.min(...ys) + Math.max(...ys)) / 2;
    const base = p[0], lift = (q: V2): V3 => { const x = q[0] - a[0][0], y = q[1] - a[0][1]; return [base[0] + t[0] * x + up[0] * y, base[1] + t[1] * x + up[1] * y, base[2] + t[2] * x + up[2] * y]; };
    let area = 0, round = 0; a.forEach((q, i) => { const r = a[(i + 1) % a.length]; area += q[0] * r[1] - r[0] * q[1]; round += Math.hypot(r[0] - q[0], r[1] - q[1]); }); const rho = area / (round || 1), put = (q: V2, e: number) => this.vert(lift(q), n, ink, shade, [q[0] - cx + 8, q[1] - cy, q[0] - cx + 8 + e, FAR]);
    if (a.length === 3 || rho < 0.02) { const id = a.map(q => put(q, Math.max(0, rho * 0.6))); for (const [i, j, k] of triangulate(a)) this.tri(id[i], id[j], id[k]); return; }
    const q: V2[] = []; a.forEach((s, i) => { const e = a[(i + 1) % a.length], c = Math.min(6, Math.max(1, Math.round(Math.hypot(e[0] - s[0], e[1] - s[1]) / (this.grid * 1.2)))); for (let j = 0; j < c; j++) q.push([s[0] + (e[0] - s[0]) * j / c, s[1] + (e[1] - s[1]) * j / c]); });
    // the inner line may not turn a short side around
    const half = a.map((v, i) => { const u = a[(i + a.length - 1) % a.length], w = a[(i + 1) % a.length], t = Math.atan2(w[1] - v[1], w[0] - v[0]) - Math.atan2(v[1] - u[1], v[0] - u[0]); return Math.tan(Math.atan2(Math.sin(t), Math.cos(t)) / 2); }), room = Math.min(...a.map((v, i) => { const j = (i + 1) % a.length, k = half[i] + half[j]; return k > 0 ? Math.hypot(a[j][0] - v[0], a[j][1] - v[1]) / k : 9; }));
    const d = Math.min(0.05, rho * 0.4, room * 0.8), inner = inset(q, d), o = q.map(v => put(v, 0)), r = inner.map(v => put(v, d)), k = q.length; for (let i = 0; i < k; i++) { const j = (i + 1) % k; this.tri(o[i], o[j], r[j]); this.tri(o[i], r[j], r[i]); }
    for (const [i, j, l] of triangulate(inner)) this.tri(r[i], r[j], r[l]);
  }

  // ---------------------------------------------------------------- solids
  /** A solid with flat faces. Each face lists its corners against the clock, seen from outside. Edges are cut by b and shaded round. */
  solid(P: V3[], F: number[][], ink: Ink | ((face: number) => Ink), o: SolidOpt = {}) {
    this.n++; const b = o.b ?? 0.012, shade = o.shade ?? 1, at = F.map(() => new Map<number, V3>()), nrm = F.map(l => newell(l.map(c => P[c]))), paint = (i: number) => (typeof ink === 'string' ? ink : ink(i)), next = new Map<string, number>(), key = (i: number, j: number) => i * 1000 + '_' + j;
    F.forEach((l, i) => l.forEach((c, j) => next.set(key(c, l[(j + 1) % l.length]), i))); const cut = (i: number, j: number) => (!b || o.sharp?.(i, j) || !next.has(key(j, i)) ? 0 : b);
    F.forEach((l, i) => {
      const k = l.length, v = l.map(c => P[c]), n = nrm[i], put = v.map((p, j) => {
        const h = (j + k - 1) % k, g = (j + 1) % k, a = cross(n, unit3(sub(p, v[h]))), c = cross(n, unit3(sub(v[g], p))), B1 = cut(l[h], l[j]), B2 = cut(l[j], l[g]); if (!B1 && !B2) return p;
        const q = dot(a, c), w = 1 - q * q, x = w < 0.05 ? B1 : (B1 - B2 * q) / w, y = w < 0.05 ? 0 : (B2 - B1 * q) / w; return [p[0] + a[0] * x + c[0] * y, p[1] + a[1] * x + c[1] * y, p[2] + a[2] * x + c[2] * y] as V3;
      });
      if (k === 4) this.quad(put, n, paint(i), shade); else this.gon(put, n, paint(i), shade); l.forEach((c, j) => at[i].set(c, put[j]));
    });
    if (!b) return this; const made = new Map<string, number>(), rim = (f: number, c: number) => { const k = key(f, c); let v = made.get(k); if (v === undefined) made.set(k, v = this.vert(at[f].get(c)!, nrm[f], paint(f), shade, [0, 0, 0, FAR])); return v; };
    F.forEach((l, i) => l.forEach((c, j) => { const d = l[(j + 1) % l.length], q = next.get(key(d, c)); if (q === undefined || i > q || !cut(c, d)) return; this.tri(rim(i, d), rim(i, c), rim(q, c)); this.tri(rim(i, d), rim(q, c), rim(q, d)); }));
    P.forEach((_, c) => {
      const s = F.findIndex(l => l.includes(c)); if (s < 0) return; const r: number[] = []; let f = s, g = 0;
      do { r.push(rim(f, c)); const l = F[f], q = next.get(key(l[(l.indexOf(c) + 1) % l.length], c)); if (q === undefined) return; f = q; } while (f !== s && g++ < 12); r.reverse(); for (let i = 2; i < r.length; i++) this.tri(r[0], r[i - 1], r[i]);
    }); return this;
  }
  /** Box standing on (x, y, z). tx and tz make the top narrower, sx and sz push it aside. */
  box(x: number, y: number, z: number, w: number, h: number, d: number, ink: Ink, o: BoxOpt = {}) {
    const m = Math.min(w, h, d), tx = o.tx ?? 1, tz = o.tz ?? 1, b = Math.min(o.b ?? (m > 0.05 ? Math.min(0.016, m * 0.14) : 0), h * 0.45, w * Math.min(1, tx) * 0.45, d * Math.min(1, tz) * 0.45), W = w / 2, D = d / 2, sx = o.sx ?? 0, sz = o.sz ?? 0, ring = (Y: number, a: number, c: number, X: number, Z: number): V3[] => [[X - a, Y, Z + c], [X + a, Y, Z + c], [X + a, Y, Z - c], [X - a, Y, Z - c]];
    const F = [[0, 1, 5, 4], [1, 2, 6, 5], [2, 3, 7, 6], [3, 0, 4, 7], [4, 5, 6, 7]]; if (y > 0.04) F.push([3, 2, 1, 0]);
    this.with(turn(o.ry ?? 0, o.rx ?? 0, o.rz ?? 0, 1), [x, y, z], false, () => { this.solid([...ring(0, W, D, 0, 0), ...ring(h, W * tx, D * tz, sx, sz)], F, ink, { b, sharp: (i, j) => i < 4 && j < 4 }); }); return this;
  }
  /** Solid from outlines seen from above, one on top of the other: [height, [[x, z], ...]]. With `half` only the right side is given and mirrored. */
  form(x: number, y: number, z: number, rings: [number, V2[]][], ink: Ink | ((face: number) => Ink), o: SolidOpt & { half?: boolean; ry?: number; rx?: number; rz?: number } = {}) {
    const R = rings.map(([h, l]) => { let q = o.half ? [...l, ...[...l].reverse().filter(p => Math.abs(p[1]) > 1e-6).map(p => [p[0], -p[1]] as V2)] : [...l]; return [h, q] as const; }), k = R[0][1].length; let area = 0; R.forEach(([, l]) => l.forEach((a, i) => { const c = l[(i + 1) % l.length]; area += a[1] * c[0] - a[0] * c[1]; })); if (area < 0) R.forEach(([, l]) => l.reverse());
    const P: V3[] = R.flatMap(([h, l]) => l.map(p => [p[0], h, p[1]] as V3)), F: number[][] = []; for (let r = 0; r + 1 < R.length; r++) for (let i = 0; i < k; i++) { const j = (i + 1) % k; F.push([r * k + i, r * k + j, (r + 1) * k + j, (r + 1) * k + i]); }
    F.push(Array.from({ length: k }, (_, i) => (R.length - 1) * k + i), Array.from({ length: k }, (_, i) => k - 1 - i));
    this.with(turn(o.ry ?? 0, o.rx ?? 0, o.rz ?? 0, 1), [x, y, z], false, () => { this.solid(P, F, ink, { b: o.b ?? 0.012, shade: o.shade, sharp: o.sharp ?? ((i, j) => i < k && j < k) }); }); return this;
  }
  /** Cuts a side view out of a thick plate: points are [forward, up], against the clock; it gets this wide. `top` narrows the higher points, like sloped armour. */
  plate(x: number, y: number, z: number, poly: V2[], wide: number, ink: Ink, o: { b?: number; ry?: number; rx?: number; axis?: 'z' | 'y'; top?: number } = {}) {
    const b = o.b ?? Math.min(0.012, wide * 0.2), k = poly.length, W = wide / 2, t = o.top ?? 1, ys = poly.map(p => p[1]), lo = Math.min(...ys), hi = Math.max(...ys), P: V3[] = [], F: number[][] = [];
    for (const p of poly) { const w = W * (1 + (t - 1) * ((p[1] - lo) / (hi - lo || 1))); P.push([p[0], p[1], w], [p[0], p[1], -w]); }
    for (let i = 0; i < k; i++) { const j = (i + 1) % k; F.push([i * 2, i * 2 + 1, j * 2 + 1, j * 2]); } F.push(poly.map((_, i) => i * 2), poly.map((_, i) => (k - 1 - i) * 2 + 1));
    this.with(o.axis === 'y' ? turn(o.ry ?? 0, -Math.PI / 2, 0, 1) : turn(o.ry ?? 0, o.rx ?? 0, 0, 1), [x, y, z], false, () => { this.solid(P, F, ink, { b }); }); return this;
  }
  private disc(y: number, r: number, seg: number, ink: Ink, up: number) {
    const n: V3 = [0, up, 0], mid = this.vert([0, y, 0], n, ink, 1, [0, 0, -1, r]), id = Array.from({ length: seg + 1 }, (_, i) => { const a = -i / seg * TAU, x = Math.cos(a) * r, z = Math.sin(a) * r; return this.vert([x, y, z], n, ink, 1, [x, -z * up, -1, 0]); }); for (let i = 0; i < seg; i++) if (up > 0) this.tri(mid, id[i], id[i + 1]); else this.tri(mid, id[i + 1], id[i]);
  }
  /** Round post. axis y stands on the point, the others are centred on it. r2 is the radius at the far end. */
  cyl(x: number, y: number, z: number, r: number, h: number, ink: Ink, o: { r2?: number; seg?: number; axis?: 'x' | 'y' | 'z'; cap?: Ink; open?: boolean; ry?: number; rz?: number; rx?: number; flat?: boolean; b?: number } = {}) {
    const r2 = o.r2 ?? r, seg = o.seg ?? (r > 0.5 ? 32 : r > 0.16 ? 22 : r > 0.06 ? 14 : r > 0.025 ? 9 : 6), mid = o.axis && o.axis !== 'y', lift = mid ? -h / 2 : 0, rot = o.axis === 'x' ? turn(0, 0, -Math.PI / 2, 1) : o.axis === 'z' ? turn(0, Math.PI / 2, 0, 1) : turn(o.ry ?? 0, o.rx ?? 0, o.rz ?? 0, 1);
    if (o.flat) { const ring = (R: number): V2[] => Array.from({ length: seg }, (_, i) => [Math.cos(i / seg * TAU) * R, Math.sin(i / seg * TAU) * R]); this.with(rot, [x, y, z], false, () => { this.form(0, lift, 0, [[0, ring(r)], [h, ring(Math.max(0.002, r2))]], ink, { b: o.b ?? Math.min(0.014, r2 * 0.12, h * 0.2) }); }); return this; }
    this.n++; const b = o.b ?? Math.min(0.014, h * 0.2, Math.min(r, r2) * 0.25), sl = (r - r2) / h;
    this.with(rot, [x, y, z], false, () => {
      const ny = this.cuts(h * 0.8), P = (u: number, R: number, Y: number): V3 => [Math.cos(-u * TAU) * R, Y + lift, Math.sin(-u * TAU) * R], N = (u: number, k: number): V3 => [Math.cos(-u * TAU), k, Math.sin(-u * TAU)], H = h - b;
      this.sheet(seg, ny, (u, v) => P(u, r - sl * v * H, v * H), ink, 1, u => N(u, sl), (u, v) => [(u - 0.5) * TAU * r, (v - 0.5) * h, FAR, h / 2]);
      if (b > 0.0005 && r2 > b) this.sheet(seg, 1, (u, v) => P(u, r2 - b * v, H + b * v), ink, 1, (u, v) => (v ? [0, 1, 0] : N(u, sl)), u => [(u - 0.5) * TAU * r2, h / 2, FAR, h / 2]);
      if (o.open) return; this.disc(h + lift, Math.max(0.0005, r2 - b), seg, o.cap ?? ink, 1); if (mid || y > 0.04) this.disc(lift, r, seg, o.cap ?? ink, -1);
    }); return this;
  }
  /** Turns a profile of [radius, height] points around the upright axis: domes, tanks, cooling towers. */
  lathe(x: number, y: number, z: number, prof: V2[], ink: Ink, o: { seg?: number; hard?: boolean } = {}) {
    this.n++; const R = Math.max(...prof.map(p => p[0])), seg = o.seg ?? (R > 0.5 ? 32 : R > 0.12 ? 20 : 12); let run = 0;
    this.with([1, 0, 0, 0, 1, 0, 0, 0, 1], [x, y, z], false, () => {
      const nn = prof.map((_, i) => { const a = prof[Math.max(0, i - 1)], b = prof[Math.min(prof.length - 1, i + 1)], dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy) || 1; return [dy / l, -dx / l]; });
      for (let i = 0; i + 1 < prof.length; i++) {
        const a = prof[i], b = prof[i + 1], dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy) || 1, na = o.hard ? [dy / l, -dx / l] : nn[i], nb = o.hard ? na : nn[i + 1], A = (u: number) => -u * TAU, s = run; run += l;
        this.sheet(seg, 1, (u, v) => { const r = a[0] + dx * v; return [Math.cos(A(u)) * r, a[1] + dy * v, Math.sin(A(u)) * r]; }, ink, 1, (u, v) => { const k = v ? nb : na; return [Math.cos(A(u)) * k[0], k[1], Math.sin(A(u)) * k[0]]; }, (u, v) => [(u - 0.5) * TAU * R, o.hard ? (v - 0.5) * l : s + l * v, FAR, o.hard ? l / 2 : FAR]);
      }
    }); return this;
  }
  /** The same, lying on its side: a profile of [radius, forward] points for gun barrels, engines and hulls. */
  rod(x: number, y: number, z: number, prof: V2[], ink: Ink, o: { seg?: number; hard?: boolean; end?: Ink } = {}) { return this.group(x, y, z, 0, () => { const R = Math.max(...prof.map(p => p[0])), seg = o.seg ?? (R > 0.12 ? 20 : R > 0.05 ? 14 : 10), a = prof[0], e = prof[prof.length - 1]; this.lathe(0, 0, 0, prof, ink, { seg, hard: o.hard }); if (a[0] > 0.004) this.disc(a[1], a[0], seg, o.end ?? ink, -1); if (e[0] > 0.004) this.disc(e[1], e[0], seg, o.end ?? ink, 1); }, 1, 0, -Math.PI / 2); }
  ball(x: number, y: number, z: number, r: number, ink: Ink, sy = 1, half = false) {
    const k = r > 0.3 ? 12 : r > 0.1 ? 8 : 6, p: V2[] = []; for (let i = 0; i <= k; i++) { const a = half ? (i / k) * Math.PI / 2 : -Math.PI / 2 + (i / k) * Math.PI; p.push([Math.max(0.0001, Math.cos(a) * r), Math.sin(a) * r * sy]); }
    return this.lathe(x, y, z, p, ink, { seg: r > 0.3 ? 28 : r > 0.08 ? 16 : 9 });
  }
  /** Pipe, cable or limb through points, with one thickness or one for each point. `round` closes the ends. */
  tube(pts: V3[], r: number | number[], ink: Ink, seg = 8, round = false) {
    this.n++; let side: V3 = [0, 0, 1], run = 0; const rad = (i: number) => (typeof r === 'number' ? r : r[i]), rings: number[][] = [], R: { c: V3; r: number; tilt: number; t: V3 }[] = [], end = pts.length - 1;
    pts.forEach((p, i) => { const t = unit3(sub(pts[Math.min(end, i + 1)], pts[Math.max(0, i - 1)])); if (round && !i) for (const a of [1.5, 0.75]) R.push({ c: add(p, t, -Math.sin(a) * rad(0)), r: Math.cos(a) * rad(0), tilt: -Math.tan(a), t }); R.push({ c: p, r: rad(i), tilt: 0, t }); if (round && i === end) for (const a of [0.75, 1.5]) R.push({ c: add(p, t, Math.sin(a) * rad(i)), r: Math.cos(a) * rad(i), tilt: Math.tan(a), t }); });
    R.forEach(({ c, r: w, tilt, t }, i) => {
      if (i) run += len(c, R[i - 1].c); if (Math.abs(dot(t, side)) > 0.9) side = Math.abs(t[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0]; const u = unit3(cross(t, side)), v = cross(t, u); side = unit3(cross(u, t));
      rings.push(Array.from({ length: seg + 1 }, (_, k) => { const g = (k / seg) * TAU, n: V3 = [u[0] * Math.cos(g) + v[0] * Math.sin(g), u[1] * Math.cos(g) + v[1] * Math.sin(g), u[2] * Math.cos(g) + v[2] * Math.sin(g)]; return this.vert([c[0] + n[0] * w, c[1] + n[1] * w, c[2] + n[2] * w], add(n, t, tilt), ink, 1, [run, (k / seg - 0.5) * TAU * w, FAR, FAR]); }));
    });
    for (let i = 0; i + 1 < rings.length; i++) for (let k = 0; k < seg; k++) { this.tri(rings[i][k], rings[i + 1][k + 1], rings[i][k + 1]); this.tri(rings[i][k], rings[i + 1][k], rings[i + 1][k + 1]); } return this;
  }
  /** Smooth body from cross-sections along x: [x, height of the middle, half width, half height, 2 for round to 5 for boxy]. */
  loft(x: number, y: number, z: number, S: [number, number, number, number, number?][], ink: Ink, o: { seg?: number; sub?: number; end?: Ink } = {}) {
    this.n++; const n = S.length - 1, seg = o.seg ?? 16, nv = n * (o.sub ?? 3), curve = (a: number, b: number, c: number, d: number, t: number) => b + 0.5 * t * (c - a + t * (2 * a - 5 * b + 4 * c - d + t * (3 * (b - c) + d - a)));
    const at = (v: number) => { const t = Math.max(0, Math.min(1, v)) * n, i = Math.min(n - 1, Math.floor(t)), f = t - i, q = [S[Math.max(0, i - 1)], S[i], S[i + 1], S[Math.min(n, i + 2)]]; return [q[1][0] + (q[2][0] - q[1][0]) * f, ...[1, 2, 3, 4].map(k => curve(q[0][k] ?? 2, q[1][k] ?? 2, q[2][k] ?? 2, q[3][k] ?? 2, f))]; }, pw = (c: number, p: number) => Math.sign(c) * Math.abs(c) ** (2 / Math.max(1, p));
    const P = (u: number, v: number): V3 => { const [X, Y, w, h, p] = at(v), a = -u * TAU; return [X, Y + pw(Math.sin(a), p) * Math.max(0.0005, h), pw(Math.cos(a), p) * Math.max(0.0005, w)]; };
    this.with([1, 0, 0, 0, 1, 0, 0, 0, 1], [x, y, z], false, () => {
      this.sheet(seg, nv, P, ink, 1, (u, v) => { const e = 0.01, a = sub(P(u + e, v), P(u - e, v)), b = sub(P(u, Math.min(1, v + e)), P(u, Math.max(0, v - e))), c = cross(a, b); return Math.hypot(...c) < 1e-12 ? [v > 0.5 ? 1 : -1, 0, 0] : c; }, (u, v) => { const q = at(v); return [q[0], (u - 0.5) * 3 * (q[2] + q[3]), FAR, FAR]; });
      for (const v of [0, 1]) { const q = at(v); if (q[2] < 0.012 || q[3] < 0.012) continue; const N: V3 = [v ? 1 : -1, 0, 0], k = o.end ?? ink, mid = this.vert([q[0], q[1], 0], N, k, 1, [8, 0, 8, FAR]), id = Array.from({ length: seg + 1 }, (_, i) => this.vert(P(i / seg, v), N, k, 1, [8, 0, 8, FAR])); for (let i = 0; i < seg; i++) if (v) this.tri(mid, id[i], id[i + 1]); else this.tri(mid, id[i + 1], id[i]); }
    }); return this;
  }
  /** A band that runs around a closed outline of [forward, up] points against the clock: the track of a tank. */
  belt(z: number, line: V2[], thick: number, wide: number, ink: Ink) {
    this.n++; const k = line.length, W = wide / 2, inn = inset(line, thick), nrm = line.map((p, i) => { const a = line[(i + k - 1) % k], b = line[(i + 1) % k], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; return [(b[1] - a[1]) / l, (a[0] - b[0]) / l]; }), run = [0]; line.forEach((p, i) => { const q = line[(i + 1) % k]; run.push(run[i] + Math.hypot(q[0] - p[0], q[1] - p[1])); });
    const total = run[k], cut = Math.round(total * 17) / 17 / total; // whole links all the way round
    this.with([1, 0, 0, 0, 1, 0, 0, 0, 1], [0, 0, z], false, () => {
      const row = (l: V2[], w: number, n: (i: number) => V3, v: number) => Array.from({ length: k + 1 }, (_, i) => this.vert([l[i % k][0], l[i % k][1], w], n(i % k), ink, 1, [run[i] * cut, v, FAR, W]));
      const wall = (a: number[], b: number[]) => { for (let i = 0; i < k; i++) { this.tri(a[i], b[i], b[i + 1]); this.tri(a[i], b[i + 1], a[i + 1]); } }, out = (i: number): V3 => [nrm[i][0], nrm[i][1], 0], back = (i: number): V3 => [-nrm[i][0], -nrm[i][1], 0];
      wall(row(line, W, out, W), row(line, -W, out, -W)); wall(row(inn, -W, back, -W), row(inn, W, back, W)); wall(row(line, -W, () => [0, 0, -1], W * 0.8), row(inn, -W, () => [0, 0, -1], W * 0.8)); wall(row(inn, W, () => [0, 0, 1], W * 0.8), row(line, W, () => [0, 0, 1], W * 0.8));
    }); return this;
  }

  // ---------------------------------------------------------------- nature
  /** Boulder: a ball with pieces broken off, worn by the weather. */
  lump(x: number, y: number, z: number, r: number, ink: Ink, seed: number, o: { sy?: number; rough?: number; cuts?: number; seg?: number; shade?: number } = {}) {
    this.n++; const k = o.seg ?? 9, w = Math.round(k * 1.7), H = (i: number) => { const s = Math.sin(seed * 57.3 + i * 91.17) * 43758.5; return s - Math.floor(s); }, planes = Array.from({ length: o.cuts ?? 9 }, (_, i) => { const a = H(i) * TAU, b = Math.asin(H(i + 50) * 1.7 - 0.7), d = 0.62 + H(i + 90) * 0.3; return [Math.cos(a) * Math.cos(b), Math.sin(b), Math.sin(a) * Math.cos(b), d]; });
    const S = (u: number, v: number): V3 => { const a = -u * TAU, b = (v - 0.5) * Math.PI; let p: V3 = [Math.cos(a) * Math.cos(b), Math.sin(b), Math.sin(a) * Math.cos(b)]; const q = 1 + (o.rough ?? 0.2) * (noise3(p[0] * 1.6 + seed * 3.1, p[1] * 1.6, p[2] * 1.6) * 1.2 + noise3(p[0] * 4 + seed, p[1] * 4 + 7, p[2] * 4) * 0.5); p = [p[0] * q, p[1] * q, p[2] * q]; for (const n of planes) { const t = p[0] * n[0] + p[1] * n[1] + p[2] * n[2] - n[3]; if (t > 0) p = [p[0] - n[0] * t * 0.93, p[1] - n[1] * t * 0.93, p[2] - n[2] * t * 0.93]; } return [x + p[0] * r, y + p[1] * r * (o.sy ?? 1), z + p[2] * r]; };
    this.sheet(w, k, (u, v) => S(u % 1, v), ink, o.shade ?? 1, (u, v) => { if (v < 0.02) return [0, -1, 0]; if (v > 0.98) return [0, 1, 0]; const e = 0.012, n = unit3(cross(sub(S(u + e, v), S(u - e, v)), sub(S(u, Math.min(0.999, v + e)), S(u, Math.max(0.001, v - e))))); return n; }, (u, v) => [(u - 0.5) * TAU * r, (v - 0.5) * Math.PI * r, FAR, FAR]); return this;
  }
  /** A bunch of leaves: a small picture that always faces the camera and takes its light from the direction n. */
  leaves(x: number, y: number, z: number, s: number, n: V3, ink: Ink, seed: number, shade = 1) { const id = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([a, b]) => this.vert([x, y, z], n, ink, shade, [a * s, b * s, seed % 7, s])); this.p.idx.push(id[0], id[1], id[2], id[0], id[2], id[3]); return this; }
  /** Thin flat thing: seen from both sides. With n it takes its light from there. */
  blade(pts: V3[], ink: Ink, shade = 1, n?: V3) {
    this.n++; const N = n ?? newell(pts), w = pts.length > 3 ? len(pts[0], pts[1]) / 2 : 0.05, h = pts.length > 3 ? len(pts[1], pts[2]) / 2 : 0.05, uv = [[-w, -h], [w, -h], [w, h], [-w, h]], put = (l: V3[], k: V3, s: number, back: boolean) => { const id = l.map((p, i) => { const q = uv[(back ? l.length - 1 - i : i) % 4]; return this.vert(p, k, ink, s, [q[0], q[1], w, h]); }); for (let i = 2; i < id.length; i++) this.tri(id[0], id[i - 1], id[i]); };
    put(pts, N, shade, false); put([...pts].reverse(), n ?? [-N[0], -N[1], -N[2]], n ? shade : shade * 0.9, true); return this;
  }
  /** Branch or palm leaf that follows points. w is its half width at each point; the shader cuts needles or leaflets out of it. */
  frond(pts: V3[], w: number[], ink: Ink, n: V3, fold = 0.35, shade = 1, one = false) {
    this.n++; let run = 0; const at = pts.map((p, i) => { if (i) run += len(p, pts[i - 1]); return run; }), side = pts.map((_, i) => unit3(cross([0, 1, 0], sub(pts[Math.min(pts.length - 1, i + 1)], pts[Math.max(0, i - 1)]))));
    for (const s of [1, -1]) for (const back of one ? [true] : [false, true]) {
      const id = pts.map((p, i) => { const q = side[i], l = w[i]; return [this.vert(p, n, ink, shade, [at[i], 0, run, l]), this.vert([p[0] + q[0] * l * s, p[1] - l * fold, p[2] + q[2] * l * s], unit3([n[0] + q[0] * s * 0.5, n[1], n[2] + q[2] * s * 0.5]), ink, shade, [at[i], l * s, run, l])]; });
      for (let i = 0; i + 1 < id.length; i++) { const [a, b] = id[i], [c, d] = id[i + 1]; if ((s > 0) !== back) { this.tri(a, b, d); this.tri(a, d, c); } else { this.tri(a, d, b); this.tri(a, c, d); } }
    } return this;
  }
  /** Painted sign on a surface: number `cell` of the pictures in render/signs.ts. It faces +z before it is turned. */
  sign(x: number, y: number, z: number, w: number, h: number, ink: Ink, cell: number, o: { ry?: number; rx?: number; rz?: number } = {}) {
    this.n++; this.with(turn(o.ry ?? 0, o.rx ?? 0, o.rz ?? 0, 1), [x, y, z], false, () => { const flip = this.flip, id = [[0, 0], [1, 0], [1, 1], [0, 1]].map(([u, v]) => this.vert([(u - 0.5) * w, (v - 0.5) * h, 0], [0, 0, 1], ink, 1, [flip ? 1 - u : u, v, cell + 0.5, 0])); this.tri(id[0], id[1], id[2]); this.tri(id[0], id[2], id[3]); }); return this;
  }

  /** Puts the pieces in order for the building animation: low things first. */
  finish() { const top = Math.max(1, this.n); for (const p of this.parts) for (let i = 1; i < p.ext.length; i += 3) p.ext[i] = Math.round((p.ext[i] / top) * 255); return this; }
}

const turn = (ry: number, rx: number, rz: number, s: number | V3) => { const a = Math.cos(ry), b = Math.sin(ry), c = Math.cos(rx), d = Math.sin(rx), e = Math.cos(rz), f = Math.sin(rz), S = typeof s === 'number' ? [s, s, s] : s; return [a * e + b * d * f, -a * f + b * d * e, b * c, c * f, c * e, -d, -b * e + a * d * f, b * f + a * d * e, a * c].map((v, i) => v * S[i % 3]); };
const unit3 = (v: V3): V3 => { const l = Math.hypot(v[0], v[1], v[2]) || 1; return [v[0] / l, v[1] / l, v[2] / l]; };
const dot = (a: V3, b: V3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const sub = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const add = (a: V3, b: V3, k: number): V3 => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];
const len = (a: V3, b: V3) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
const mix = (a: V3, b: V3, t: number): V3 => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
/** Direction that a face looks to, also when its corners are not quite on one plane. */
const newell = (v: V3[]): V3 => { const n: V3 = [0, 0, 0]; v.forEach((a, i) => { const b = v[(i + 1) % v.length]; n[0] += (a[1] - b[1]) * (a[2] + b[2]); n[1] += (a[2] - b[2]) * (a[0] + b[0]); n[2] += (a[0] - b[0]) * (a[1] + b[1]); }); return unit3(n); };
/** Smooth noise in space, from -1 to 1. */
export function noise3(x: number, y: number, z: number) {
  const X = Math.floor(x), Y = Math.floor(y), Z = Math.floor(z), f = (t: number) => t * t * (3 - 2 * t), u = f(x - X), v = f(y - Y), w = f(z - Z), h = (i: number, j: number, k: number) => { const s = Math.sin((X + i) * 127.1 + (Y + j) * 311.7 + (Z + k) * 74.7) * 43758.5453; return (s - Math.floor(s)) * 2 - 1; }, l = (a: number, b: number, t: number) => a + (b - a) * t;
  return l(l(l(h(0, 0, 0), h(1, 0, 0), u), l(h(0, 1, 0), h(1, 1, 0), u), v), l(l(h(0, 0, 1), h(1, 0, 1), u), l(h(0, 1, 1), h(1, 1, 1), u), v), w);
}
/** The same outline, smaller by d on all sides. */
function inset(p: V2[], d: number): V2[] {
  const k = p.length, dir = (a: V2, b: V2): V2 => { const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; return [-(b[1] - a[1]) / l, (b[0] - a[0]) / l]; };
  return p.map((q, i) => { const a = dir(p[(i + k - 1) % k], q), b = dir(q, p[(i + 1) % k]), s = d / Math.max(0.35, 1 + a[0] * b[0] + a[1] * b[1]); return [q[0] + (a[0] + b[0]) * s, q[1] + (a[1] + b[1]) * s]; });
}
/** The tight line around a row of wheels: [forward, up, radius]. */
export function around(c: [number, number, number][], n = 10): V2[] {
  const q: V2[] = c.flatMap(([x, y, r]) => Array.from({ length: n * 2 }, (_, i) => [x + Math.cos(i / n * Math.PI) * r, y + Math.sin(i / n * Math.PI) * r] as V2)).sort((a, b) => a[0] - b[0] || a[1] - b[1]), half = (l: V2[]) => { const h: V2[] = []; for (const p of l) { while (h.length > 1 && (h[h.length - 1][0] - h[h.length - 2][0]) * (p[1] - h[h.length - 2][1]) - (h[h.length - 1][1] - h[h.length - 2][1]) * (p[0] - h[h.length - 2][0]) <= 1e-9) h.pop(); h.push(p); } h.pop(); return h; };
  return [...half(q), ...half([...q].reverse())];
}
/** Ear clipping for simple outlines. */
function triangulate(p: V2[]) {
  const i = p.map((_, k) => k), out: [number, number, number][] = [], area = (a: number, b: number, c: number) => (p[b][0] - p[a][0]) * (p[c][1] - p[a][1]) - (p[b][1] - p[a][1]) * (p[c][0] - p[a][0]);
  for (let guard = 0; i.length > 3 && guard < 500; guard++) for (let k = 0; k < i.length; k++) { const a = i[(k + i.length - 1) % i.length], b = i[k], c = i[(k + 1) % i.length]; if (area(a, b, c) <= 1e-9) continue; if (i.some(q => q !== a && q !== b && q !== c && area(a, b, q) >= 0 && area(b, c, q) >= 0 && area(c, a, q) >= 0)) continue; out.push([a, b, c]); i.splice(k, 1); break; }
  if (i.length === 3) out.push([i[0], i[1], i[2]]); return out;
}
