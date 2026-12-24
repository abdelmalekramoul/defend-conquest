// Works out how much light reaches every corner of every model (soft shadows in the gaps) and stores it in dist/assets/light.bin.
// Run "npm run bake" after changing a model. Without a fresh file the game still works, the models only look flatter.
import { createHash } from 'node:crypto';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { availableParallelism } from 'node:os';
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';
import { MODELS } from '../src/art/models.ts';
import type { Model } from '../src/art/kit.ts';

const RAYS = 72, dirs: [number, number, number][] = [];
for (let i = 0; i < RAYS; i++) { const u = (i + 0.5) / RAYS, a = i * 2.399963, r = Math.sqrt(u); dirs.push([Math.cos(a) * r, Math.sqrt(1 - u), Math.sin(a) * r]); }

function bake(m: Model, far: number) {
  const T: number[] = [], solid = (p: Model['parts'][0], i: number) => p.mat[i * 4] < 28 || (p.mat[i * 4] > 32 && p.mat[i * 4] < 37); // all triangles of the model in its resting pose; leaves, grass and painted signs let the light through
  for (const p of m.parts) for (const i of p.idx) if (solid(p, i)) T.push(p.pos[i * 3] + p.pivot[0], p.pos[i * 3 + 1] + p.pivot[1], p.pos[i * 3 + 2] + p.pivot[2]);
  const n = T.length / 9, ord = Array.from({ length: n }, (_, i) => i), cen = ord.map(i => [0, 1, 2].map(k => (T[i * 9 + k] + T[i * 9 + 3 + k] + T[i * 9 + 6 + k]) / 3));
  type Node = { b: number[]; l?: Node; r?: Node; a: number; e: number };
  const make = (a: number, e: number): Node => {
    const b = [1e9, 1e9, 1e9, -1e9, -1e9, -1e9]; for (let q = a; q < e; q++) for (let v = 0; v < 9; v++) { const c = T[ord[q] * 9 + v], k = v % 3; if (c < b[k]) b[k] = c; if (c > b[k + 3]) b[k + 3] = c; }
    if (e - a <= 6) return { b, a, e }; const s = [b[3] - b[0], b[4] - b[1], b[5] - b[2]], k = s[0] > s[1] ? (s[0] > s[2] ? 0 : 2) : s[1] > s[2] ? 1 : 2;
    const part = ord.slice(a, e).sort((x, y) => cen[x][k] - cen[y][k]); for (let i = 0; i < part.length; i++) ord[a + i] = part[i]; const mid = (a + e) >> 1; return { b, l: make(a, mid), r: make(mid, e), a, e };
  };
  const root = make(0, n), stack: Node[] = []; let back = false;
  const hit = (ox: number, oy: number, oz: number, dx: number, dy: number, dz: number) => {
    let t = dy < -1e-6 && oy > 0 ? Math.min(far, -oy / dy) : far; back = false; const ix = 1 / (dx || 1e-9), iy = 1 / (dy || 1e-9), iz = 1 / (dz || 1e-9); stack.length = 0; stack.push(root);
    while (stack.length) {
      const q = stack.pop()!, b = q.b, x0 = (b[0] - ox) * ix, x1 = (b[3] - ox) * ix, y0 = (b[1] - oy) * iy, y1 = (b[4] - oy) * iy, z0 = (b[2] - oz) * iz, z1 = (b[5] - oz) * iz;
      if (Math.max(Math.min(x0, x1), Math.min(y0, y1), Math.min(z0, z1), 0) > Math.min(Math.max(x0, x1), Math.max(y0, y1), Math.max(z0, z1), t)) continue;
      if (q.l) { stack.push(q.l, q.r!); continue; }
      for (let j = q.a; j < q.e; j++) {
        const i = ord[j] * 9, e1x = T[i + 3] - T[i], e1y = T[i + 4] - T[i + 1], e1z = T[i + 5] - T[i + 2], e2x = T[i + 6] - T[i], e2y = T[i + 7] - T[i + 1], e2z = T[i + 8] - T[i + 2];
        const px = dy * e2z - dz * e2y, py = dz * e2x - dx * e2z, pz = dx * e2y - dy * e2x, det = e1x * px + e1y * py + e1z * pz; if (Math.abs(det) < 1e-10) continue;
        const f = 1 / det, sx = ox - T[i], sy = oy - T[i + 1], sz = oz - T[i + 2], u = f * (sx * px + sy * py + sz * pz); if (u < 0 || u > 1) continue;
        const qx = sy * e1z - sz * e1y, qy = sz * e1x - sx * e1z, qz = sx * e1y - sy * e1x, v = f * (dx * qx + dy * qy + dz * qz); if (v < 0 || u + v > 1) continue;
        const d = f * (e2x * qx + e2y * qy + e2z * qz); if (d > 0.002 && d < t) { t = d; back = det < 0; }
      }
    }
    return t;
  };
  return m.parts.map(p => {
    const N = p.pos.length / 3, out = new Uint8Array(N), memo = new Map<string, number>(), hid = new Uint8Array(N);
    for (let i = 0; i < N; i++) {
      if (!solid(p, i)) { out[i] = 255; continue; }
      const nx = p.nrm[i * 3], ny = p.nrm[i * 3 + 1], nz = p.nrm[i * 3 + 2], ox = p.pos[i * 3] + p.pivot[0] + nx * 0.012, oy = Math.max(0.003, p.pos[i * 3 + 1] + p.pivot[1] + ny * 0.012), oz = p.pos[i * 3 + 2] + p.pivot[2] + nz * 0.012;
      const key = `${ox.toFixed(3)},${oy.toFixed(3)},${oz.toFixed(3)}`, old = memo.get(key); if (old !== undefined) { out[i] = old & 255; hid[i] = old >> 8; continue; }
      const s = Math.abs(ny) < 0.95 ? [nz, 0, -nx] : [0, -nz, ny], l = Math.hypot(s[0], s[1], s[2]) || 1, tx = s[0] / l, ty = s[1] / l, tz = s[2] / l, bx = ny * tz - nz * ty, by = nz * tx - nx * tz, bz = nx * ty - ny * tx; let sum = 0, inside = 0;
      for (const d of dirs) { const t = hit(ox, oy, oz, tx * d[0] + nx * d[1] + bx * d[2], ty * d[0] + ny * d[1] + by * d[2], tz * d[0] + nz * d[1] + bz * d[2]); sum += (t / far) ** 0.7; if (back) inside++; }
      out[i] = Math.round(255 * Math.min(1, (sum / RAYS) * 1.12)); hid[i] = inside > RAYS * 0.45 ? 1 : 0; memo.set(key, out[i] + hid[i] * 256);
    }
    // a corner that is buried in another piece takes over the light around it, or its darkness would spread over the whole face
    for (let pass = 0; pass < 2; pass++) { const sum = new Float32Array(N), c = new Uint8Array(N); for (let i = 0; i < p.idx.length; i += 3) for (let k = 0; k < 3; k++) { const a = p.idx[i + k]; if (!hid[a]) continue; for (const j of [1, 2]) { const b = p.idx[i + ((k + j) % 3)]; if (!hid[b] && c[a] < 255) { sum[a] += out[b]; c[a]++; } } } for (let i = 0; i < N; i++) if (c[i]) { out[i] = (sum[i] / c[i]) * 0.8; hid[i] = 0; } }
    return out;
  });
}

const FILE = 'dist/assets/light.bin', big = (n: string) => /^[cdn]_/.test(n) && !/hauler|mhq/.test(n);
/** A model that did not change keeps its old light. */
const print = (m: Model) => { const h = createHash('md5'); for (const p of m.parts) h.update(p.name + p.pivot.join() + p.idx.length).update(new Float32Array(p.pos)); return h.digest('hex').slice(0, 10); };

if (!isMainThread) for (const name of workerData as string[]) parentPort!.postMessage([name, bake(MODELS[name](), big(name) ? 1.5 : 0.7)]);
else {
  const t0 = Date.now(), names = Object.keys(MODELS), id: Record<string, string> = {}, size: Record<string, number> = {}, done = new Map<string, Uint8Array[]>(), old = new Map<string, Uint8Array[]>();
  try { const b = readFileSync(FILE), n = b.readUInt32LE(0), head = JSON.parse(b.subarray(4, 4 + n).toString()) as Record<string, [string, ...number[]]>; let o = 4 + n; for (const [k, [h, ...l]] of Object.entries(head)) old.set(k + h, l.map(c => b.subarray(o, (o += c)))); } catch { /* first time */ }
  for (const n of names) { const m = MODELS[n](); id[n] = print(m); size[n] = m.parts.reduce((a, p) => a + p.pos.length, 0); const o = old.get(n + id[n]); if (o) done.set(n, o); }
  const todo = names.filter(n => !done.has(n)).sort((a, b) => size[b] - size[a]), k = Math.max(1, Math.min(availableParallelism(), todo.length)), piles: string[][] = Array.from({ length: k }, () => []), load = piles.map(() => 0);
  for (const n of todo) { const i = load.indexOf(Math.min(...load)); piles[i].push(n); load[i] += size[n]; }
  await Promise.all(piles.filter(p => p.length).map(p => new Promise<void>((ok, bad) => { const w = new Worker(new URL(import.meta.url), { workerData: p }); w.on('message', ([n, l]) => done.set(n, l)); w.on('error', bad); w.on('exit', () => ok()); })));
  const head: Record<string, unknown[]> = {}, data: Uint8Array[] = []; for (const n of names) { const l = done.get(n)!; head[n] = [id[n], ...l.map(a => a.length)]; data.push(...l); }
  const h = Buffer.from(JSON.stringify(head)), len = Buffer.alloc(4); len.writeUInt32LE(h.length); mkdirSync('dist/assets', { recursive: true }); writeFileSync(FILE, Buffer.concat([len, h, ...data]));
  console.log(`${names.length} models, ${todo.length} new, ${data.reduce((a, d) => a + d.length, 0)} corners, ${((Date.now() - t0) / 1000).toFixed(1)} s`);
}
