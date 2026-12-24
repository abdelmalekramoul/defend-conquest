import { INK, type Ink } from './palette.ts';

export type V3 = [number, number, number];
/** One moving piece of a model. */
export interface Part {
  name: string; pivot: V3;
  /** Turns all the time around an axis, in radians per second. */
  spin?: [0 | 1 | 2, number];
  pos: number[]; nrm: number[]; col: number[]; mat: number[]; ext: number[]; idx: number[]; ao?: Uint8Array;
}
export interface Lamp { at: V3; c: number; s: number; blink?: number }
export interface Puff { at: V3; s: number; kind: 'steam' | 'smoke' | 'dark' }
interface BoxOpt { b?: number; tx?: number; tz?: number; sx?: number; sz?: number; ry?: number; rx?: number; rz?: number }

/**
 * A small modelling kit. Every unit and building is put together here from solid shapes with cut edges,
 * the way a modeller would do it: x is forward, y is up, z is to the right side. One unit is one cell of the map.
 */
export class Model {
  parts: Part[] = []; lamps: Lamp[] = []; puffs: Puff[] = [];
  private p!: Part; private m: number[] = [1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0]; private flip = false; private n = 0; private grid = 0.42;

  constructor(grid = 0.42) { this.grid = grid; this.part('body'); }

  part(name: string, pivot: V3 = [0, 0, 0], spin?: Part['spin']) {
    const old = this.parts.find(q => q.name === name); if (old) { this.p = old; return this; }
    this.p = { name, pivot, spin, pos: [], nrm: [], col: [], mat: [], ext: [], idx: [] }; this.parts.push(this.p); return this;
  }
  lamp(x: number, y: number, z: number, c: number, s = 0.5, blink = 0) { this.lamps.push({ at: this.at([x, y, z]), c, s, blink }); return this; }
  puff(x: number, y: number, z: number, s = 1, kind: Puff['kind'] = 'steam') { this.puffs.push({ at: this.at([x, y, z]), s, kind }); return this; }

  // ---------------------------------------------------------------- moving the pencil
  private at(v: V3): V3 { const m = this.m; return [m[0] * v[0] + m[1] * v[1] + m[2] * v[2] + m[9], m[3] * v[0] + m[4] * v[1] + m[5] * v[2] + m[10], m[6] * v[0] + m[7] * v[1] + m[8] * v[2] + m[11]]; }
  /** Draws f moved, turned around the upright axis, and resized. */
  group(x: number, y: number, z: number, ry: number, f: () => void, s = 1, rx = 0, rz = 0) { this.with(turn(ry, rx, rz, s), [x, y, z], false, f); return this; }
  /** Draws f twice, the second time mirrored to the other side. */
  twin(axis: 'x' | 'z', f: (side: number) => void) { f(1); this.with(axis === 'x' ? [-1, 0, 0, 0, 1, 0, 0, 0, 1] : [1, 0, 0, 0, 1, 0, 0, 0, -1], [0, 0, 0], true, () => f(-1)); return this; }
  private with(r: number[], t: V3, mirror: boolean, f: () => void) {
    const o = this.m, fl = this.flip, a = o, T = this.at(t);
    this.m = [a[0] * r[0] + a[1] * r[3] + a[2] * r[6], a[0] * r[1] + a[1] * r[4] + a[2] * r[7], a[0] * r[2] + a[1] * r[5] + a[2] * r[8], a[3] * r[0] + a[4] * r[3] + a[5] * r[6], a[3] * r[1] + a[4] * r[4] + a[5] * r[7], a[3] * r[2] + a[4] * r[5] + a[5] * r[8], a[6] * r[0] + a[7] * r[3] + a[8] * r[6], a[6] * r[1] + a[7] * r[4] + a[8] * r[7], a[6] * r[2] + a[7] * r[5] + a[8] * r[8], ...T];
    if (mirror) this.flip = !this.flip; f(); this.m = o; this.flip = fl;
  }

  // ---------------------------------------------------------------- faces
  private vert(v: V3, n: V3, ink: Ink, shade: number) {
    const p = this.p, m = this.m, k = INK[ink], w = this.at(v), pv = p.pivot;
    let nx = m[0] * n[0] + m[1] * n[1] + m[2] * n[2], ny = m[3] * n[0] + m[4] * n[1] + m[5] * n[2], nz = m[6] * n[0] + m[7] * n[1] + m[8] * n[2]; const l = Math.hypot(nx, ny, nz) || 1; nx /= l; ny /= l; nz /= l;
    p.pos.push(w[0] - pv[0], w[1] - pv[1], w[2] - pv[2]); p.nrm.push(nx, ny, nz);
    const c = (s: number) => Math.min(255, Math.round(((k.c >> s) & 255) * shade)); p.col.push(c(16), c(8), c(0));
    p.mat.push(k.p, Math.round(k.r * 255), Math.round(k.m * 255), Math.round(((k as { glow?: number }).glow ?? 0) * 255)); p.ext.push((k as { team?: boolean }).team ? 255 : 0, this.n);
    return p.pos.length / 3 - 1;
  }
  private tri(a: number, b: number, c: number) { this.p.idx.push(a, this.flip ? c : b, this.flip ? b : c); }
  /** Flat face through the points, in order against the clock. */
  private face(v: V3[], ink: Ink, shade = 1) {
    const n = normal(v[0], v[1], v[2]), i = v.map(q => this.vert(q, n, ink, shade)); for (let k = 2; k < i.length; k++) this.tri(i[0], i[k - 1], i[k]);
  }
  /** Curved or flat sheet from a function on a grid. */
  private sheet(nu: number, nv: number, f: (u: number, v: number) => V3, ink: Ink, shade = 1, smooth?: (u: number, v: number) => V3) {
    const g: V3[][] = []; for (let j = 0; j <= nv; j++) { g.push([]); for (let i = 0; i <= nu; i++) g[j].push(f(i / nu, j / nv)); }
    const flat = smooth ? null : normal(g[0][0], g[0][nu], g[nv][nu], g[nv][0]), id: number[][] = g.map((r, j) => r.map((q, i) => this.vert(q, flat ?? smooth!(i / nu, j / nv), ink, shade)));
    for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { this.tri(id[j][i], id[j][i + 1], id[j + 1][i + 1]); this.tri(id[j][i], id[j + 1][i + 1], id[j + 1][i]); }
  }
  private cuts(l: number) { return Math.max(1, Math.min(8, Math.ceil(l / this.grid))); }

  // ---------------------------------------------------------------- solids
  /** Box with cut edges standing on (x, y, z). tx and tz make the top narrower, sx and sz push it aside. */
  box(x: number, y: number, z: number, w: number, h: number, d: number, ink: Ink, o: BoxOpt = {}) {
    this.n++; const b = o.b ?? (Math.min(w, h, d) > 0.11 ? Math.min(0.03, Math.min(w, h, d) * 0.16) : 0), W = w / 2, D = d / 2, tx = o.tx ?? 1, tz = o.tz ?? 1, sx = o.sx ?? 0, sz = o.sz ?? 0;
    const q = (a: number, e: number, c: number): V3 => { const t = e / h; return [a * (1 + (tx - 1) * t) + sx * t, e, c * (1 + (tz - 1) * t) + sz * t]; };
    this.with(turn(o.ry ?? 0, o.rx ?? 0, o.rz ?? 0, 1), [x, y, z], false, () => {
      const wx = W - b, wz = D - b, y0 = b, y1 = h - b, nx = this.cuts(w), ny = this.cuts(h), nz = this.cuts(d), L = (a: number, c: number, t: number) => a + (c - a) * t;
      this.sheet(nz, ny, (u, v) => q(W, L(y0, y1, v), L(wz, -wz, u)), ink); this.sheet(nz, ny, (u, v) => q(-W, L(y0, y1, v), L(-wz, wz, u)), ink);
      this.sheet(nx, ny, (u, v) => q(L(-wx, wx, u), L(y0, y1, v), D), ink); this.sheet(nx, ny, (u, v) => q(L(wx, -wx, u), L(y0, y1, v), -D), ink);
      this.sheet(nx, nz, (u, v) => q(L(-wx, wx, u), h, L(wz, -wz, v)), ink); if (y > 0.05) this.sheet(1, 1, (u, v) => q(L(-wx, wx, u), 0, L(-wz, wz, v)), ink, 0.8);
      if (!b) return;
      const e = 1.22; // light catches the edges
      this.sheet(nx, 1, (u, v) => q(L(-wx, wx, u), L(y1, h, v), L(D, wz, v)), ink, e); this.sheet(nx, 1, (u, v) => q(L(wx, -wx, u), L(y1, h, v), L(-D, -wz, v)), ink, e);
      this.sheet(nz, 1, (u, v) => q(L(W, wx, v), L(y1, h, v), L(wz, -wz, u)), ink, e); this.sheet(nz, 1, (u, v) => q(L(-W, -wx, v), L(y1, h, v), L(-wz, wz, u)), ink, e);
      for (const [a, c] of [[1, 1], [1, -1], [-1, -1], [-1, 1]] as const) {
        const s = a * c > 0; this.sheet(1, ny, (u, v) => (s ? q(L(a * wx, a * W, u), L(y0, y1, v), L(c * D, c * wz, u)) : q(L(a * W, a * wx, u), L(y0, y1, v), L(c * wz, c * D, u))), ink, 1.12);
        const t = [q(a * W, y1, c * wz), q(a * wx, y1, c * D), q(a * wx, h, c * wz)] as V3[]; if (s) t.reverse(); this.face([t[0], t[1], t[2]], ink, e);
      }
    }); return this;
  }
  /** Round post. axis y stands on the point, the others are centred on it. r2 is the radius at the far end. */
  cyl(x: number, y: number, z: number, r: number, h: number, ink: Ink, o: { r2?: number; seg?: number; axis?: 'x' | 'y' | 'z'; cap?: Ink; open?: boolean; ry?: number; rz?: number; flat?: boolean } = {}) {
    this.n++; const r2 = o.r2 ?? r, seg = o.seg ?? (r > 0.5 ? 28 : r > 0.16 ? 18 : r > 0.06 ? 12 : 7), b = Math.min(0.022, h * 0.2, Math.min(r, r2) * 0.3), sl = (r - r2) / h;
    const rot = o.axis === 'x' ? turn(0, 0, -Math.PI / 2, 1) : o.axis === 'z' ? turn(0, Math.PI / 2, 0, 1) : turn(o.ry ?? 0, 0, o.rz ?? 0, 1);
    this.with(rot, [x, y, z], false, () => {
      const lift = o.axis && o.axis !== 'y' ? -h / 2 : 0, ny = this.cuts(h * 0.8), P = (u: number, R: number, Y: number): V3 => [Math.cos(-u * 6.283185) * R, Y + lift, Math.sin(-u * 6.283185) * R], N = (u: number, k: number): V3 => [Math.cos(-u * 6.283185), k, Math.sin(-u * 6.283185)];
      if (o.flat) for (let i = 0; i < seg; i++) this.sheet(1, ny, (u, v) => { const t = v * (h - b); return P((i + u) / seg, r - sl * t, t); }, ink); else this.sheet(seg, ny, (u, v) => { const t = v * (h - b); return P(u, r - sl * t, t); }, ink, 1, u => N(u, sl));
      this.sheet(seg, 1, (u, v) => P(u, r2 + sl * b * (1 - v) - b * v, h - b + b * v), ink, 1.2, u => N(u, 1)); if (o.open) return;
      const cap = o.cap ?? ink, top = this.vert([0, h + lift, 0], [0, 1, 0], cap, 1), ring = Array.from({ length: seg + 1 }, (_, i) => this.vert(P(i / seg, r2 - b, h), [0, 1, 0], cap, 1)); for (let i = 0; i < seg; i++) this.tri(top, ring[i], ring[i + 1]);
      if (lift || y > 0.05) { const bt = this.vert([0, lift, 0], [0, -1, 0], cap, 0.8), rg = Array.from({ length: seg + 1 }, (_, i) => this.vert(P(i / seg, r, 0), [0, -1, 0], cap, 0.8)); for (let i = 0; i < seg; i++) this.tri(bt, rg[i + 1], rg[i]); }
    }); return this;
  }
  /** Turns a profile of [radius, height] points around the upright axis: domes, tanks, cooling towers. */
  lathe(x: number, y: number, z: number, prof: [number, number][], ink: Ink, o: { seg?: number; hard?: boolean; from?: number; to?: number } = {}) {
    this.n++; const R = Math.max(...prof.map(p => p[0])), seg = o.seg ?? (R > 0.5 ? 30 : 18), f0 = o.from ?? 0, f1 = o.to ?? 1;
    this.with(turn(0, 0, 0, 1), [x, y, z], false, () => {
      const nn = prof.map((_, i) => { const a = prof[Math.max(0, i - 1)], b = prof[Math.min(prof.length - 1, i + 1)], dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy) || 1; return [dy / l, -dx / l]; });
      for (let i = 0; i + 1 < prof.length; i++) {
        const a = prof[i], b = prof[i + 1], dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy) || 1, na = o.hard ? [dy / l, -dx / l] : nn[i], nb = o.hard ? na : nn[i + 1], A = (u: number) => -(f0 + (f1 - f0) * u) * 6.283185;
        this.sheet(seg, 1, (u, v) => { const r = a[0] + dx * v; return [Math.cos(A(u)) * r, a[1] + dy * v, Math.sin(A(u)) * r]; }, ink, 1, (u, v) => { const k = v ? nb : na; return [Math.cos(A(u)) * k[0], k[1], Math.sin(A(u)) * k[0]]; });
      }
    }); return this;
  }
  ball(x: number, y: number, z: number, r: number, ink: Ink, sy = 1, half = false) {
    const k = r > 0.3 ? 10 : 6, p: [number, number][] = []; for (let i = 0; i <= k; i++) { const a = half ? (i / k) * Math.PI / 2 : -Math.PI / 2 + (i / k) * Math.PI; p.push([Math.max(0.0001, Math.cos(a) * r), Math.sin(a) * r * sy]); }
    return this.lathe(x, y, z, p, ink, { seg: r > 0.3 ? 24 : r > 0.08 ? 14 : 8 });
  }
  /** Cuts a side view out of a thick plate: points are [forward, up], against the clock; it gets this wide, with cut edges. */
  plate(x: number, y: number, z: number, poly: [number, number][], wide: number, ink: Ink, o: { b?: number; ry?: number; axis?: 'z' | 'y'; top?: number } = {}) {
    this.n++; const b = o.b ?? Math.min(0.025, wide * 0.2), k = poly.length, W = wide / 2, t = o.top ?? 1; // `top` narrows the higher points, like sloped armour
    const ys = poly.map(p => p[1]), lo = Math.min(...ys), hi = Math.max(...ys), zw = (p: [number, number], s: number) => s * (1 + (t - 1) * ((p[1] - lo) / (hi - lo || 1)));
    const inner = poly.map((p, i) => { const a = poly[(i + k - 1) % k], c = poly[(i + 1) % k], n1 = unit(p[1] - a[1], a[0] - p[0]), n2 = unit(c[1] - p[1], p[0] - c[0]), d = Math.max(0.4, 1 + n1[0] * n2[0] + n1[1] * n2[1]); return [p[0] - (n1[0] + n2[0]) / d * b, p[1] - (n1[1] + n2[1]) / d * b] as [number, number]; });
    this.with(o.axis === 'y' ? turn(o.ry ?? 0, -Math.PI / 2, 0, 1) : turn(o.ry ?? 0, 0, 0, 1), [x, y, z], false, () => {
      for (let i = 0; i < k; i++) { const p = poly[i], q = poly[(i + 1) % k], l = Math.hypot(q[0] - p[0], q[1] - p[1]), nu = this.cuts(l), nw = this.cuts(wide), L = (s: number): [number, number] => [p[0] + (q[0] - p[0]) * s, p[1] + (q[1] - p[1]) * s];
        this.sheet(nw, nu, (u, v) => { const e = L(v); return [e[0], e[1], zw(e, (W - b) * (1 - 2 * u))]; }, ink);
        if (b) { const pi = inner[i], qi = inner[(i + 1) % k]; this.face([[p[0], p[1], zw(p, W - b)], [q[0], q[1], zw(q, W - b)], [qi[0], qi[1], zw(qi, W)], [pi[0], pi[1], zw(pi, W)]] as V3[], ink, 1.18); this.face([[p[0], p[1], zw(p, b - W)], [q[0], q[1], zw(q, b - W)], [qi[0], qi[1], zw(qi, -W)], [pi[0], pi[1], zw(pi, -W)]].reverse() as V3[], ink, 1.18); } }
      const ring = b ? inner : poly, ears = triangulate(ring), n1 = t === 1 ? null : 1;
      for (const s of [1, -1]) { const nz: V3 = n1 ? unit3([0, (1 - t) * W / (hi - lo || 1), s]) : [0, 0, s], id = ring.map(p => this.vert([p[0], p[1], zw(p, W * s)], nz, ink, 1)); for (const [a, c, d] of ears) if (s > 0) this.tri(id[a], id[c], id[d]); else this.tri(id[a], id[d], id[c]); }
    }); return this;
  }
  /** Pipe or cable through points. */
  tube(pts: V3[], r: number, ink: Ink, seg = 8) {
    this.n++; let side: V3 = [0, 0, 1]; const rings: number[][] = [];
    pts.forEach((p, i) => { const a = pts[Math.max(0, i - 1)], b = pts[Math.min(pts.length - 1, i + 1)], t = unit3([b[0] - a[0], b[1] - a[1], b[2] - a[2]]); if (Math.abs(dot(t, side)) > 0.9) side = Math.abs(t[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0]; const u = unit3(cross(t, side)), v = cross(t, u); side = unit3(cross(u, t)); rings.push(Array.from({ length: seg + 1 }, (_, k) => { const g = (k / seg) * 6.283185, n: V3 = [u[0] * Math.cos(g) + v[0] * Math.sin(g), u[1] * Math.cos(g) + v[1] * Math.sin(g), u[2] * Math.cos(g) + v[2] * Math.sin(g)]; return this.vert([p[0] + n[0] * r, p[1] + n[1] * r, p[2] + n[2] * r], n, ink, 1); })); });
    for (let i = 0; i + 1 < rings.length; i++) for (let k = 0; k < seg; k++) { this.tri(rings[i][k], rings[i + 1][k + 1], rings[i][k + 1]); this.tri(rings[i][k], rings[i + 1][k], rings[i + 1][k + 1]); } return this;
  }
  /** Lumpy round thing: tree tops, rocks. `hard` gives it edges. */
  lump(x: number, y: number, z: number, r: number, ink: Ink, seed: number, o: { sy?: number; rough?: number; hard?: boolean; seg?: number; shade?: number } = {}) {
    this.n++; const k = o.seg ?? 9, w = Math.round(k * 1.6), R = (u: number, v: number) => { const a = u * 6.283185, b = (v - 0.5) * Math.PI, s = seed * 7.3; return r * (1 + (o.rough ?? 0.22) * (Math.sin(a * 3 + s) * Math.cos(b * 4 + s * 1.7) + 0.6 * Math.sin(a * 5 - s * 2.1 + b * 6) * Math.cos(b))); };
    const P = (u: number, v: number): V3 => { const a = -u * 6.283185, b = (v - 0.5) * Math.PI, q = R(u % 1, v); return [x + Math.cos(a) * Math.cos(b) * q, y + Math.sin(b) * q * (o.sy ?? 1), z + Math.sin(a) * Math.cos(b) * q]; }, sh = o.shade ?? 1;
    if (o.hard) { for (let j = 0; j < k; j++) for (let i = 0; i < w; i++) { const a = P(i / w, j / k), b = P((i + 1) / w, j / k), c = P((i + 1) / w, (j + 1) / k), d = P(i / w, (j + 1) / k); if (j) this.face([a, b, c], ink, sh); if (j < k - 1) this.face([a, c, d], ink, sh); } return this; }
    this.sheet(w, k, P, ink, sh, (u, v) => { const e = 0.02, a = P((u + 1 - e) % 1, v), b = P((u + e) % 1, v), c = P(u, Math.max(0.02, v - e)), d = P(u, Math.min(0.98, v + e)), n = unit3(cross([b[0] - a[0], b[1] - a[1], b[2] - a[2]], [d[0] - c[0], d[1] - c[1], d[2] - c[2]])), q = P(u, v), out: V3 = [q[0] - x, q[1] - y, q[2] - z]; return v < 0.03 ? [0, -1, 0] : v > 0.97 ? [0, 1, 0] : dot(n, out) < 0 ? [-n[0], -n[1], -n[2]] : n; }); return this;
  }
  /** Thin leaf or flag: seen from both sides. */
  blade(pts: V3[], ink: Ink, shade = 1) { this.n++; this.face(pts, ink, shade); this.face([...pts].reverse(), ink, shade * 0.85); return this; }

  /** Puts the pieces in order for the building animation: low things first. */
  finish() { const top = Math.max(1, this.n); for (const p of this.parts) for (let i = 1; i < p.ext.length; i += 2) p.ext[i] = Math.round((p.ext[i] / top) * 255); return this; }
}

const turn = (ry: number, rx: number, rz: number, s: number) => { const a = Math.cos(ry), b = Math.sin(ry), c = Math.cos(rx), d = Math.sin(rx), e = Math.cos(rz), f = Math.sin(rz); return [a * e + b * d * f, -a * f + b * d * e, b * c, c * f, c * e, -d, -b * e + a * d * f, b * f + a * d * e, a * c].map(v => v * s); };
const unit = (x: number, y: number) => { const l = Math.hypot(x, y) || 1; return [x / l, y / l]; };
const unit3 = (v: V3): V3 => { const l = Math.hypot(...v) || 1; return [v[0] / l, v[1] / l, v[2] / l]; };
const dot = (a: V3, b: V3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
function normal(a: V3, b: V3, c: V3, d?: V3): V3 { const e: V3 = d ? [c[0] - a[0], c[1] - a[1], c[2] - a[2]] : [b[0] - a[0], b[1] - a[1], b[2] - a[2]], f: V3 = d ? [d[0] - b[0], d[1] - b[1], d[2] - b[2]] : [c[0] - a[0], c[1] - a[1], c[2] - a[2]]; return unit3(cross(e, f)); }
/** Ear clipping for simple outlines. */
function triangulate(p: [number, number][]) {
  const i = p.map((_, k) => k), out: [number, number, number][] = [], area = (a: number, b: number, c: number) => (p[b][0] - p[a][0]) * (p[c][1] - p[a][1]) - (p[b][1] - p[a][1]) * (p[c][0] - p[a][0]);
  for (let guard = 0; i.length > 3 && guard < 500; guard++) for (let k = 0; k < i.length; k++) { const a = i[(k + i.length - 1) % i.length], b = i[k], c = i[(k + 1) % i.length]; if (area(a, b, c) <= 1e-9) continue; if (i.some(q => q !== a && q !== b && q !== c && area(a, b, q) >= 0 && area(b, c, q) >= 0 && area(c, a, q) >= 0)) continue; out.push([a, b, c]); i.splice(k, 1); break; }
  if (i.length === 3) out.push([i[0], i[1], i[2]]); return out;
}
