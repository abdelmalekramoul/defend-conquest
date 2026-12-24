/** Finds the way over the cell grid (A*), then straightens it so that units drive like units and not like chess pieces. */
export class Paths {
  private n: number;
  private g: Float32Array; private from: Int32Array; private mark: Uint32Array; private shut: Uint32Array; private run = 0;
  private hk: Float32Array; private hv: Int32Array; private hn = 0;
  /** Cells looked at since the last reset; keeps the work per tick small. */
  spent = 0;

  constructor(n: number) {
    this.n = n; const c = n * n;
    this.g = new Float32Array(c); this.from = new Int32Array(c); this.mark = new Uint32Array(c); this.shut = new Uint32Array(c);
    this.hk = new Float32Array(c * 4); this.hv = new Int32Array(c * 4);
  }

  /** Numbers every connected area: two cells with the same number can reach each other. Returns the number of the largest one. */
  label(pass: Uint8Array, out: Uint16Array) {
    const { n } = this, q = this.hv; let id = 0, best = 0, most = 0; out.fill(0);
    for (let s = 0; s < n * n; s++) {
      if (!pass[s] || out[s]) continue;
      let a = 0, b = 0; q[b++] = s; out[s] = ++id;
      while (a < b) { const c = q[a++]; for (let k = 0; k < 4; k++) { const e = c + (k === 0 ? 1 : k === 1 ? -1 : k === 2 ? n : -n); if (e >= 0 && e < n * n && pass[e] && !out[e]) { out[e] = id; q[b++] = e; } } }
      if (b > most) { most = b; best = id; }
    }
    return best;
  }

  /** The cell nearest to (x, y) that belongs to the area. */
  nearest(x: number, y: number, region: Uint16Array, id: number, free?: Uint8Array) {
    const { n } = this, X = Math.floor(x), Y = Math.floor(y); let best = -1, bd = 1e9;
    for (let r = 0; r < n; r++) {
      if (best >= 0 && r * r > bd) break;
      for (let j = -r; j <= r; j++) for (let i = -r; i <= r; i += Math.abs(j) === r ? 1 : 2 * r || 1) {
        const a = X + i, b = Y + j; if (a < 0 || b < 0 || a >= n || b >= n) continue;
        const c = b * n + a; if (region[c] !== id || (free && free[c])) continue;
        const d = (a + 0.5 - x) ** 2 + (b + 0.5 - y) ** 2; if (d < bd) { bd = d; best = c; }
      }
    }
    return best;
  }

  private push(k: number, v: number) {
    const { hk, hv } = this; let i = this.hn++;
    while (i > 0) { const p = (i - 1) >> 1; if (hk[p] <= k) break; hk[i] = hk[p]; hv[i] = hv[p]; i = p; }
    hk[i] = k; hv[i] = v;
  }
  private pop() {
    const { hk, hv } = this, top = hv[0], n = --this.hn, k = hk[n], v = hv[n]; let i = 0;
    for (;;) { let c = 2 * i + 1; if (c >= n) break; if (c + 1 < n && hk[c + 1] < hk[c]) c++; if (hk[c] >= k) break; hk[i] = hk[c]; hv[i] = hv[c]; i = c; }
    hk[i] = k; hv[i] = v; return top;
  }

  /** Points to drive through, from cell to cell, or an empty list when already there. `toll` makes cells less attractive. */
  find(s: number, t: number, pass: Uint8Array, toll: Uint8Array, crowd: Uint8Array, wide: number): number[] {
    if (s === t) return [];
    const { n, g, from, mark, shut } = this, run = ++this.run, tx = t % n, ty = (t / n) | 0;
    const guess = (c: number) => { const dx = Math.abs((c % n) - tx), dy = Math.abs(((c / n) | 0) - ty); return (dx > dy ? dx + 0.4142 * dy : dy + 0.4142 * dx) * 1.12; };
    this.hn = 0; g[s] = 0; mark[s] = run; from[s] = -1; this.push(guess(s), s);
    let found = false, cap = n * n * 4 - 16;
    while (this.hn > 0) {
      const c = this.pop(); if (shut[c] === run) continue; shut[c] = run; this.spent++;
      if (c === t) { found = true; break; }
      const x = c % n, gc = g[c];
      const e = x + 1 < n && pass[c + 1], w = x > 0 && pass[c - 1], S = c + n < n * n && pass[c + n], N = c - n >= 0 && pass[c - n];
      for (let k = 0; k < 8; k++) {
        let d: number, l = 1;
        switch (k) {
          case 0: if (!e) continue; d = c + 1; break;
          case 1: if (!w) continue; d = c - 1; break;
          case 2: if (!S) continue; d = c + n; break;
          case 3: if (!N) continue; d = c - n; break;
          case 4: if (!e || !S || !pass[c + n + 1]) continue; d = c + n + 1; l = 1.4142; break;
          case 5: if (!w || !S || !pass[c + n - 1]) continue; d = c + n - 1; l = 1.4142; break;
          case 6: if (!e || !N || !pass[c - n + 1]) continue; d = c - n + 1; l = 1.4142; break;
          default: if (!w || !N || !pass[c - n - 1]) continue; d = c - n - 1; l = 1.4142;
        }
        if (shut[d] === run) continue;
        const v = gc + l + toll[d] + (crowd[d] ? 1.6 : 0);
        if (mark[d] !== run || v < g[d] - 1e-4) { mark[d] = run; g[d] = v; from[d] = c; if (this.hn < cap) this.push(v + guess(d), d); }
      }
    }
    if (!found) return [];
    const cells: number[] = []; for (let c = t; c !== -1; c = from[c]) cells.push(c); cells.reverse();
    const out: number[] = []; let i = 0;
    while (i < cells.length - 1) {
      let j = i + 1;
      while (j + 1 < cells.length && j - i < 28 && this.clear(cells[i], cells[j + 1], pass, toll, crowd, wide)) j++;
      out.push((cells[j] % n) + 0.5, ((cells[j] / n) | 0) + 0.5); i = j;
    }
    return out;
  }

  /** Can something this wide drive straight from cell a to cell b? */
  private clear(a: number, b: number, pass: Uint8Array, toll: Uint8Array, crowd: Uint8Array, r: number) {
    const { n } = this, ax = (a % n) + 0.5, ay = ((a / n) | 0) + 0.5, bx = (b % n) + 0.5, by = ((b / n) | 0) + 0.5, dx = bx - ax, dy = by - ay, L = Math.sqrt(dx * dx + dy * dy), steps = Math.ceil(L * 2.5);
    for (let s = 1; s < steps; s++) {
      const x = ax + (dx * s) / steps, y = ay + (dy * s) / steps;
      for (let k = 0; k < 4; k++) { const c = Math.floor(y + (k & 1 ? r : -r)) * n + Math.floor(x + (k & 2 ? r : -r)); if (!pass[c] || toll[c] || (crowd[c] && c !== a && c !== b)) return false; }
    }
    return true;
  }
}
