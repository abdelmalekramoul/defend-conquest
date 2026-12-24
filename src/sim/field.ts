import { Noise, Rng, clamp, dist, lerp, smooth } from '../core/math.ts';
import type { MapSpec } from '../data/maps.ts';

export type Theme = 'green' | 'snow' | 'desert';
/** Something that only stands there: trees, rocks, lamps, wrecks. */
export interface Prop { t: string; x: number; y: number; s: number; a: number }
export interface Site { t: string; x: number; y: number }
type P = [number, number];

/** Height of one cliff, and of the water. */
export const HILL = 1.5, SEA = -0.32;
export const ORE_MAX = 12;

/**
 * The battlefield. Cells form a square grid that is seen from its corner, so on screen the grid stands on its tip.
 * Only the part of the grid that forms an upright rectangle on screen is used, like on an old isometric map.
 */
export class Field {
  spec: MapSpec; n: number;
  /** Height at the corners of the cells. */
  h: Float32Array;
  inside: Uint8Array; land: Uint8Array; water: Uint8Array; flat: Uint8Array; tree: Uint8Array;
  ore: Uint8Array; gem: Uint8Array;
  /** Dirt tracks (0 to 1 at the corners) and paved streets (1 along x, 2 along y, 3 crossing or square). */
  track: Float32Array; pave: Uint8Array;
  starts: P[] = []; drills: P[] = []; props: Prop[] = []; sites: Site[] = [];
  /** True when ships can sail between the bases. */
  naval = false;

  constructor(spec: MapSpec) {
    this.spec = spec;
    const n = this.n = spec.m * 2, c = n * n, k = (n + 1) * (n + 1);
    this.h = new Float32Array(k); this.track = new Float32Array(k);
    this.inside = new Uint8Array(c); this.land = new Uint8Array(c); this.water = new Uint8Array(c); this.flat = new Uint8Array(c); this.tree = new Uint8Array(c);
    this.ore = new Uint8Array(c); this.gem = new Uint8Array(c); this.pave = new Uint8Array(c);
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (this.within(x + 0.5, y + 0.5, 0)) this.inside[y * n + x] = 1;
    for (let t = 0; t < 8; t++) if (this.generate(spec.seed + t * 1009, t)) break;
  }

  /** True when the point is on the map, at least `edge` tiles from its border. */
  within(x: number, y: number, edge: number) { const m = this.spec.m - edge; return Math.abs(x - y) <= m && Math.abs(x + y - this.n) <= m; }
  cell(x: number, y: number) { return Math.floor(y) * this.n + Math.floor(x); }
  ok(x: number, y: number) { return x >= 0 && y >= 0 && x < this.n && y < this.n && this.inside[Math.floor(y) * this.n + Math.floor(x)] === 1; }
  /** Height of the ground at any point. */
  z(x: number, y: number) {
    const n = this.n, X = clamp(Math.floor(x), 0, n - 1), Y = clamp(Math.floor(y), 0, n - 1), u = clamp(x - X), v = clamp(y - Y), i = Y * (n + 1) + X, h = this.h;
    return lerp(lerp(h[i], h[i + 1], u), lerp(h[i + n + 1], h[i + n + 2], u), v);
  }

  private generate(seed: number, attempt: number) {
    const { spec, n } = this, { m } = spec, N = n + 1, mid = n / 2, k = spec.players > 2 ? 4 : 2, rng = new Rng(seed);
    const nA = new Noise(seed * 7 + 1), nB = new Noise(seed * 7 + 2), nC = new Noise(seed * 7 + 3), nD = new Noise(seed * 7 + 4);
    const spin = (p: P): P => (k === 2 ? [n - p[0], n - p[1]] : [n - p[1], p[0]]);
    const orbit = (p: P): P[] => { const o = [p]; for (let i = 1; i < k; i++) o.push(spin(o[i - 1])); return o; };
    const from = (u: number, v: number): P => [(u + v + n) / 2, (v - u + n) / 2];
    // the same noise seen from every base, so nobody gets a better place
    const fair = (f: Noise, x: number, y: number, s: number, o = 3) => { let t = 0, p: P = [x, y]; for (let i = 0; i < k; i++) { t += f.fbm(p[0] * s, p[1] * s, o); p = spin(p); } return t / Math.sqrt(k); };

    // ---- where the important things are
    const lay = k === 4 ? (spec.lake ? [0.56, 0.56] : [0.64, 0.64]) : spec.lake ? [0.68, 0.06] : rng.pick([[0.62, 0.6], [0.62, -0.6], [0.68, 0.1]]);
    const base = from(lay[0] * m, lay[1] * m), bases = orbit(base), hubs: P[] = [];
    const aim = Math.atan2(mid - base[1], mid - base[0]);
    const spot = (d: number, a0: number, edge: number): P => { for (let i = 0; i < 40; i++) { const a = aim + a0 + (i % 2 ? 1 : -1) * i * 0.09, p: P = [base[0] + Math.cos(a) * d, base[1] + Math.sin(a) * d]; if (this.within(p[0], p[1], edge * 1.42)) return p; } return [base[0] + Math.cos(aim) * d, base[1] + Math.sin(aim) * d]; };
    const side = rng.chance(0.5) ? 1 : -1;
    const near = spot(12.5, side * 1.05, 5), far = spot(k === 4 ? 24 : 25, -side * (spec.lake ? 1.15 : 0.95), 6);
    const oreSpots: [P, number, boolean][] = [];
    for (const p of orbit(near)) oreSpots.push([p, 4.7, false]);
    for (const p of orbit(far)) oreSpots.push([p, 5.6, false]);
    const lakeR = spec.lake ? (k === 4 ? m * 0.37 : m * 0.28) : 0;
    if (spec.gems > 0 && !lakeR) { const a = aim + Math.PI / 2; for (const p of orbit([mid + Math.cos(a) * m * 0.24, mid + Math.sin(a) * m * 0.24])) oreSpots.push([p, 2.2 + spec.gems * 1.8, true]); }

    // ---- ways that always stay open
    const near2 = new Float32Array(N * N).fill(99), track = this.track.fill(0);
    const walk = (a: P, b: P, bend: number, road: boolean) => {
      const L = dist(a[0], a[1], b[0], b[1]), px = -(b[1] - a[1]) / L, py = (b[0] - a[0]) / L, ph = rng.range(0, 99);
      const line: P[] = [];
      for (let i = 0; i <= L * 2; i++) { const t = i / (L * 2), w = Math.sin(t * Math.PI), o = w * bend + w * 3.2 * nC.at(t * L * 0.09 + ph, 7.7); line.push([lerp(a[0], b[0], t) + px * o, lerp(a[1], b[1], t) + py * o]); }
      for (let s = 0; s < k; s++) {
        for (const p of line) for (let y = Math.max(0, Math.floor(p[1] - 6)); y <= Math.min(n, p[1] + 6); y++) for (let x = Math.max(0, Math.floor(p[0] - 6)); x <= Math.min(n, p[0] + 6); x++) {
          const d = dist(x, y, p[0], p[1]), i = y * N + x;
          if (d < near2[i]) near2[i] = d;
          if (road) track[i] = Math.max(track[i], smooth(1.9, 0.7, d + 0.5 * nD.at(x * 0.6, y * 0.6)));
        }
        line.forEach((p, i) => (line[i] = spin(p)));
      }
    };
    const next = spin(base);
    if (lakeR) {
      const a = Math.atan2(base[1] - mid, base[0] - mid), r = Math.min(m * 0.5, lakeR + 9);
      if (k === 2) for (const s of [1, -1]) { const p: P = [mid + Math.cos(a + s * Math.PI / 2) * r, mid + Math.sin(a + s * Math.PI / 2) * r]; hubs.push(p); walk(base, p, -s * 5, true); }
      else walk(base, next, outward(base, next, mid) * 7, true);
    } else {
      hubs.push([mid, mid]);
      walk(base, [mid, mid], rng.range(-6, 6), true);
      if (k === 4) walk(base, next, rng.range(-4, 2), false);
      else { const q = far; walk(q, spin(base), rng.range(-8, 0) * side, false); }
    }
    walk(base, near, 0, false); walk(base, far, rng.range(-2, 2), true);
    for (const [p, , g] of oreSpots) if (g) walk(p, [mid, mid], 0, false);

    // ---- shape of the ground
    const dBase = (x: number, y: number) => { let d = 99; for (const b of bases) d = Math.min(d, dist(x, y, b[0], b[1])); return d; };
    const dOre = (x: number, y: number) => { let d = 99; for (const [p, r] of oreSpots) d = Math.min(d, dist(x, y, p[0], p[1]) - r); return d; };
    const high = !lakeR && rng.chance(0.3 + spec.hills * 0.3) ? 1 : 0, soft = 1 + attempt * 0.4;
    const plat = new Float32Array(N * N), top = new Float32Array(N * N), wet = new Float32Array(N * N), db = new Float32Array(N * N), hz = this.h;
    const tw = lerp(0.62, 0.12, spec.water), tp = lerp(0.42, 0.02, spec.hills), f = 2.9 / m;
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
      const i = y * N + x, b = db[i] = dBase(x, y), o = dOre(x, y), r = dist(x, y, mid, mid);
      let w = spec.water > 0.02 || lakeR ? fair(nB, x, y, f * 1.1) - tw : -1;
      if (lakeR) w = Math.max(w - 0.2, (lakeR + 7 * fair(nD, x, y, 0.06, 2) - r) * 0.12);
      wet[i] = w - 2.2 * smooth(16, 9, b) * (lakeR ? smooth(lakeR - 3, lakeR + 2, r) : 1) - 2 * smooth(3.5, 0, o) - 2 * smooth(4.4 * soft, 2, near2[i]);
      const raw = fair(nA, x, y, f) - tp - 1.4 * smooth(-0.35, 0, wet[i]) - (lakeR ? smooth(lakeR + 7, lakeR + 2, r) : 0);
      plat[i] = raw + (high ? 1.6 : -1.6) * smooth(17, 11, b); top[i] = raw - 0.42 - 1.6 * smooth(20, 13, b);
    }
    // the slope of the noise tells how far the nearest edge is
    const edge = (a: Float32Array, x: number, y: number) => { const X = clamp(x, 1, N - 2), Y = clamp(y, 1, N - 2), i = Y * N + X, gx = (a[i + 1] - a[i - 1]) / 2, gy = (a[i + N] - a[i - N]) / 2; return a[i] / Math.max(0.03, Math.sqrt(gx * gx + gy * gy)); };
    const steep = new Float32Array(N * N);
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) steep[y * N + x] = HILL * (smooth(-0.75, 0.75, edge(plat, x, y)) + (spec.hills > 0.6 ? smooth(-0.75, 0.75, edge(top, x, y)) : 0));
    const gentle = blur(blur(steep, N, 4), N, 4);
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
      const i = y * N + x, way = Math.max(smooth(4.6 * soft, 2.4 * soft, near2[i]), smooth(3.5, 1, dOre(x, y)));
      let z = lerp(steep[i], gentle[i], way);
      z = lerp(z, high * HILL, smooth(13.5, 10.5, db[i]));
      const calm = smooth(9, 14, db[i]) * (1 - way * 0.6);
      z += 0.16 * nD.fbm(x * 0.13, y * 0.13, 3) * calm;
      const w = smooth(-1.6, 1.8, edge(wet, x, y));
      hz[i] = lerp(z, -1.15, w);
    }

    // ---- what can be done on each cell
    const { inside, land, water, flat, tree, ore, gem, pave } = this;
    for (const a of [land, water, flat, tree, ore, gem, pave]) a.fill(0);
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
      const i = y * n + x; if (!inside[i]) continue;
      const a = hz[y * N + x], b = hz[y * N + x + 1], c = hz[(y + 1) * N + x], d = hz[(y + 1) * N + x + 1], lo = Math.min(a, b, c, d), hi = Math.max(a, b, c, d), av = (a + b + c + d) / 4;
      if (av < SEA - 0.12) { if (hi < SEA + 0.1) water[i] = 1; } else if (hi - lo < 0.46) { land[i] = 1; if (hi - lo < 0.2 && lo > SEA + 0.1) flat[i] = 1; }
    }

    // ---- ore, drills
    this.drills = [];
    for (const [p, r, g] of oreSpots) {
      const dx = Math.floor(p[0]), dy = Math.floor(p[1]);
      if (!g) this.drills.push([dx, dy]);
      for (let y = Math.floor(p[1] - r - 1); y <= p[1] + r + 1; y++) for (let x = Math.floor(p[0] - r - 1); x <= p[0] + r + 1; x++) {
        if (!this.ok(x, y) || (x === dx && y === dy && !g)) continue;
        const i = y * n + x, d = dist(x + 0.5, y + 0.5, p[0], p[1]) + 1.3 * nC.at(x * 0.7, y * 0.7);
        if (d < r && land[i]) { ore[i] = clamp(Math.round(lerp(ORE_MAX, 4, d / r)), 1, ORE_MAX); gem[i] = g ? 1 : 0; }
      }
    }

    // ---- town, neutral buildings
    this.sites = []; this.props = [];
    const taken = new Uint8Array(n * n);
    const fits = (x: number, y: number, w: number, h: number, gap = 0) => { for (let j = y - gap; j < y + h + gap; j++) for (let i = x - gap; i < x + w + gap; i++) { const c = j * n + i; if (!this.ok(i, j) || !flat[c] || ore[c] || taken[c]) return false; } return true; };
    const place = (t: string, x: number, y: number, w: number, h: number) => { if (!fits(x, y, w, h)) return false; this.sites.push({ t, x, y }); for (let j = y - 1; j <= y + h; j++) for (let i = x - 1; i <= x + w; i++) taken[j * n + i] = 1; return true; };
    for (const d of this.drills) for (let j = -1; j < 2; j++) for (let i = -1; i < 2; i++) taken[(d[1] + j) * n + d[0] + i] = 1;
    if (spec.town > 0) {
      const cx = Math.floor(mid), cy = Math.floor(mid), R = 11;
      for (let i = -R; i <= R; i++) for (let w = -1; w <= 1; w++) for (const [x, y, t] of [[cx + i, cy + w, 1], [cx + w, cy + i, 2]] as const) if (this.ok(x, y) && land[y * n + x] && !ore[y * n + x]) { const c = y * n + x; pave[c] = Math.abs(i) <= 1 ? 3 : t; taken[c] = 1; }
      const kinds = [['n_block', 3, 3], ['n_house', 2, 2], ['n_shop', 3, 2], ['n_house', 2, 2]] as const;
      for (const [sx, sy] of [[1, 1], [-1, 1], [-1, -1], [1, -1]]) {
        let e = 2, i = 0;
        for (const [t, w, h] of kinds) { const x = sx > 0 ? cx + e : cx - e - w + 1, y = sy > 0 ? cy + 2 : cy - 1 - h; if (i++ < 2) { place(t, x, y, w, h); e += w + 1; } }
        const [t, w, h] = kinds[2], x = sx > 0 ? cx + 2 : cx - 1 - w, y = sy > 0 ? cy + 6 : cy - 5 - h; place(t, x, y, w, h);
        this.props.push({ t: 'lamp', x: cx + sx * 1.9, y: cy + sy * 1.9, s: 1, a: Math.atan2(-sy, -sx) }, { t: 'car', x: cx + sx * (4 + rng.next() * 3), y: cy + sy * 1.05, s: 1, a: sx * sy > 0 ? 0 : Math.PI });
      }
    }
    // each base gets the same oil derrick, and houses on the way
    const around = (t: string, w: number, h: number, c: P, r0: number, r1: number) => {
      for (let i = 0; i < 160; i++) {
        const a = rng.range(0, Math.PI * 2), r = rng.range(r0, r1), p: P = [c[0] + Math.cos(a) * r, c[1] + Math.sin(a) * r];
        const all = orbit(p).map(q => [Math.floor(q[0] - w / 2), Math.floor(q[1] - h / 2)] as P);
        if (all.every(q => fits(q[0], q[1], w, h, 1)) && all.every(q => dBase(q[0], q[1]) > 13)) { for (const q of all) place(t, q[0], q[1], w, h); return; }
      }
    };
    around('n_derrick', 2, 2, far, 6, 11);
    if (n > 110) around('n_derrick', 2, 2, lerpP(base, [mid, mid], 0.6), 3, 12);
    around('n_house', 2, 2, lerpP(base, [mid, mid], 0.55), 2, 10);
    around('n_shop', 3, 2, far, 7, 13);
    if (!spec.town && !lakeR) { place('n_clinic', Math.floor(mid) + 3, Math.floor(mid) + 3, 3, 2); place('n_clinic', Math.floor(mid) - 6, Math.floor(mid) - 5, 3, 2); } else around('n_clinic', 3, 2, lerpP(base, next, 0.5), 0, 12);

    // ---- trees and rocks
    const kinds = spec.theme === 'snow' ? ['firsnow', 'firsnow', 'firsnow2', 'bare'] : spec.theme === 'desert' ? ['palm', 'palm', 'cactus', 'bare'] : ['oak', 'oak2', 'fir', 'oak', 'birch'];
    const tt = lerp(0.5, 0.06, spec.trees) + attempt * 0.05;
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
      const i = y * n + x; if (!inside[i] || !land[i] || ore[i] || taken[i] || pave[i]) continue;
      const g = near2[y * N + x], wood = fair(nC, x + 0.5, y + 0.5, 0.075, 2), z = hz[y * N + x];
      if (g > 3 && db[y * N + x] > 11.5 && dOre(x, y) > 2 && z > SEA + 0.25) {
        const p = wood > tt ? 0.62 : wood > tt - 0.22 ? 0.09 : 0.014;
        if (rng.chance(p)) { tree[i] = 1; land[i] = flat[i] = 0; this.props.push({ t: rng.pick(kinds), x: x + rng.range(0.3, 0.7), y: y + rng.range(0.3, 0.7), s: rng.range(0.82, 1.2), a: rng.range(0, 6.28) }); continue; }
        if (rng.chance(0.012)) { tree[i] = 1; land[i] = flat[i] = 0; this.props.push({ t: rng.pick(['rock', 'rock2']), x: x + 0.5, y: y + 0.5, s: rng.range(0.7, 1.2), a: rng.range(0, 6.28) }); continue; }
      }
      // small plants and stones that nobody notices driving over
      if (rng.chance(spec.theme === 'green' ? 0.3 : 0.12) && z > SEA + 0.15) this.props.push({ t: rng.pick(spec.theme === 'green' ? ['tuft', 'tuft', 'tuft', 'flower', 'pebble', 'bush'] : spec.theme === 'snow' ? ['pebble', 'tuftdry', 'pebble'] : ['pebble', 'tuftdry', 'tuftdry']), x: x + rng.next(), y: y + rng.next(), s: rng.range(0.7, 1.25), a: rng.range(0, 6.28) });
    }
    this.starts = bases.map(b => [Math.floor(b[0]) + 0.5, Math.floor(b[1]) + 0.5]);
    return this.connected(oreSpots.map(o => o[0]));
  }

  /** Every base and ore field must be reachable by land. Also finds out if there is a sea worth a navy. */
  private connected(spots: P[]) {
    const { n, land, water } = this, seen = new Uint8Array(n * n), s = this.starts[0], q = [this.cell(s[0], s[1])]; seen[q[0]] = 1;
    while (q.length) { const c = q.pop()!; for (const d of [1, -1, n, -n]) { const e = c + d; if (e >= 0 && e < n * n && !seen[e] && land[e]) { seen[e] = 1; q.push(e); } } }
    const near = (p: P, a: Uint8Array, r: number) => { for (let y = -r; y <= r; y++) for (let x = -r; x <= r; x++) if (this.ok(p[0] + x, p[1] + y) && a[this.cell(p[0] + x, p[1] + y)]) return true; return false; };
    // the largest water that touches all bases
    const wet = new Uint8Array(n * n); let best = 0; this.naval = false;
    for (let i = 0; i < n * n; i++) if (water[i] && !wet[i]) {
      const mark = new Uint8Array(n * n), st = [i]; let size = 0; wet[i] = mark[i] = 1;
      while (st.length) { const c = st.pop()!; size++; for (const d of [1, -1, n, -n]) { const e = c + d; if (e >= 0 && e < n * n && water[e] && !wet[e]) { wet[e] = mark[e] = 1; st.push(e); } } }
      if (size > best) { best = size; this.naval = size > 350 && this.starts.every(p => near(p, mark, 17)); }
    }
    return this.starts.every(p => seen[this.cell(p[0], p[1])]) && spots.every(p => near(p, seen, 2));
  }
}

/** On which side of the line from a to b the border of the map lies. */
const outward = (a: P, b: P, mid: number) => ((-(b[1] - a[1])) * ((a[0] + b[0]) / 2 - mid) + (b[0] - a[0]) * ((a[1] + b[1]) / 2 - mid) > 0 ? 1 : -1);
const lerpP = (a: P, b: P, t: number): P => [lerp(a[0], b[0], t), lerp(a[1], b[1], t)];
/** Box blur of a square array. */
function blur(a: Float32Array, N: number, r: number) {
  const t = new Float32Array(N * N), o = new Float32Array(N * N), w = 2 * r + 1;
  for (let y = 0; y < N; y++) { let s = 0; for (let x = -r; x <= r; x++) s += a[y * N + clamp(x, 0, N - 1)]; for (let x = 0; x < N; x++) { t[y * N + x] = s / w; s += a[y * N + clamp(x + r + 1, 0, N - 1)] - a[y * N + clamp(x - r, 0, N - 1)]; } }
  for (let x = 0; x < N; x++) { let s = 0; for (let y = -r; y <= r; y++) s += t[clamp(y, 0, N - 1) * N + x]; for (let y = 0; y < N; y++) { o[y * N + x] = s / w; s += t[clamp(y + r + 1, 0, N - 1) * N + x] - t[clamp(y - r, 0, N - 1) * N + x]; } }
  return o;
}
