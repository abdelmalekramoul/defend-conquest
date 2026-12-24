/** Small sound workshop: everything here works on plain rows of samples. */
export const SR = 44100;
export type Buf = Float32Array;
let seed = 1; export const reseed = (n: number) => { seed = (n * 2654435761) >>> 0 || 1; };
/** Random number from 0 to 1, always the same row after reseed. */
export const rnd = () => { seed ^= seed << 13; seed >>>= 0; seed ^= seed >>> 17; seed ^= seed << 5; seed >>>= 0; return seed / 4294967296; };
export const between = (a: number, b: number) => a + rnd() * (b - a);
export const white = () => rnd() * 2 - 1;
const TAU = Math.PI * 2;

export const make = (sec: number): Buf => new Float32Array(Math.max(1, Math.round(sec * SR)));
export const fill = (sec: number, f: (t: number, i: number) => number): Buf => { const b = make(sec); for (let i = 0; i < b.length; i++) b[i] = f(i / SR, i); return b; };
export const map = (b: Buf, f: (v: number, t: number, i: number) => number): Buf => { for (let i = 0; i < b.length; i++) b[i] = f(b[i], i / SR, i); return b; };
/** Adds a sound into another one at a time. */
export const mix = (to: Buf, b: Buf, at = 0, g = 1): Buf => { const o = Math.round(at * SR); for (let i = Math.max(0, -o); i < b.length && i + o < to.length; i++) to[i + o] += b[i] * g; return to; };
/** Tone whose pitch follows a curve. */
export const tone = (sec: number, hz: (t: number) => number, shape: (p: number) => number = p => Math.sin(p * TAU)): Buf => { let p = rnd(); return fill(sec, t => { p += hz(t) / SR; if (p >= 1) p -= Math.floor(p); return shape(p); }); };
export const saw = (p: number) => 2 * p - 1, square = (p: number) => (p < 0.5 ? 1 : -1), tri = (p: number) => 1 - 4 * Math.abs(p - 0.5), sine = (p: number) => Math.sin(p * TAU);
export const hiss = (sec: number): Buf => fill(sec, white);
/** Deep noise. */
export const rumble = (sec: number): Buf => { let v = 0; return fill(sec, () => { v = v * 0.985 + white() * 0.17; return v; }); };
export const decay = (t: number, d: number) => Math.exp(-t / d);
/** Rise in a, then fall with time d. */
export const hit = (t: number, a: number, d: number) => (t < a ? t / a : Math.exp(-(t - a) / d));
export const clampv = (v: number, a: number, b: number) => (v < a ? a : v > b ? b : v);
export const ramp = (t: number, t0: number, t1: number, a: number, b: number) => a + (b - a) * clampv((t - t0) / (t1 - t0), 0, 1);
/** From a to b, like the ear hears it. */
export const glide = (t: number, d: number, a: number, b: number) => a * (b / a) ** clampv(t / d, 0, 1);

type Kind = 'lp' | 'hp' | 'bp' | 'peak' | 'low' | 'high';
/** Second order filter. The frequency may move over time. */
export function filter(b: Buf, kind: Kind, hz: number | ((t: number) => number), q = 0.707, db = 0): Buf {
  let b0 = 0, b1 = 0, b2 = 0, a1 = 0, a2 = 0, x1 = 0, x2 = 0, y1 = 0, y2 = 0;
  const set = (f: number) => {
    const w = (TAU * clampv(f, 10, SR * 0.47)) / SR, c = Math.cos(w), s = Math.sin(w), al = s / (2 * q), A = 10 ** (db / 40); let a0: number;
    if (kind === 'lp') { b0 = b2 = (1 - c) / 2; b1 = 1 - c; a0 = 1 + al; a1 = -2 * c; a2 = 1 - al; } else if (kind === 'hp') { b0 = b2 = (1 + c) / 2; b1 = -(1 + c); a0 = 1 + al; a1 = -2 * c; a2 = 1 - al; } else if (kind === 'bp') { b0 = al; b1 = 0; b2 = -al; a0 = 1 + al; a1 = -2 * c; a2 = 1 - al; }
    else if (kind === 'peak') { b0 = 1 + al * A; b1 = -2 * c; b2 = 1 - al * A; a0 = 1 + al / A; a1 = -2 * c; a2 = 1 - al / A; }
    else { const r = 2 * Math.sqrt(A) * al, k = kind === 'low' ? 1 : -1; b0 = A * (A + 1 - k * (A - 1) * c + r); b1 = 2 * k * A * (A - 1 - k * (A + 1) * c); b2 = A * (A + 1 - k * (A - 1) * c - r); a0 = A + 1 + k * (A - 1) * c + r; a1 = -2 * k * (A - 1 + k * (A + 1) * c); a2 = A + 1 + k * (A - 1) * c - r; }
    b0 /= a0; b1 /= a0; b2 /= a0; a1 /= a0; a2 /= a0;
  };
  const move = typeof hz === 'function'; if (!move) set(hz);
  for (let i = 0; i < b.length; i++) { if (move && i % 32 === 0) set(hz(i / SR)); const x = b[i], y = b0 * x + b1 * x1 + b2 * x2 - a1 * y1 - a2 * y2; x2 = x1; x1 = x; y2 = y1; y1 = y; b[i] = y; } return b;
}
export const drive = (b: Buf, k: number): Buf => { const n = Math.tanh(k); return map(b, v => Math.tanh(v * k) / n); };
export const gain = (b: Buf, g: number): Buf => map(b, v => v * g);
export const peak = (b: Buf) => { let m = 0; for (const v of b) m = Math.max(m, Math.abs(v)); return m; };
export const norm = (b: Buf, p = 0.9): Buf => { const m = peak(b); return m > 0 ? gain(b, p / m) : b; };
/** Soft first and last moments, so that nothing clicks. */
export const soft = (b: Buf, a = 0.002, z = 0.02): Buf => { const n = b.length, A = a * SR, Z = z * SR; for (let i = 0; i < A && i < n; i++) b[i] *= i / A; for (let i = 0; i < Z && i < n; i++) b[n - 1 - i] *= i / Z; return b; };

// ---------------------------------------------------------------- rooms
function fft(re: Float64Array, im: Float64Array, inv: boolean) {
  const n = re.length; for (let i = 1, j = 0; i < n; i++) { let b = n >> 1; for (; j & b; b >>= 1) j ^= b; j ^= b; if (i < j) { let t = re[i]; re[i] = re[j]; re[j] = t; t = im[i]; im[i] = im[j]; im[j] = t; } }
  for (let len = 2; len <= n; len <<= 1) { const a = (TAU / len) * (inv ? -1 : 1), h = len >> 1, wr = new Float64Array(h), wi = new Float64Array(h); for (let k = 0; k < h; k++) { wr[k] = Math.cos(a * k); wi[k] = -Math.sin(a * k); } for (let i = 0; i < n; i += len) for (let k = 0; k < h; k++) { const p = i + k, q = p + h, xr = re[q] * wr[k] - im[q] * wi[k], xi = re[q] * wi[k] + im[q] * wr[k]; re[q] = re[p] - xr; im[q] = im[p] - xi; re[p] += xr; im[p] += xi; } } if (inv) for (let i = 0; i < n; i++) { re[i] /= n; im[i] /= n; }
}
/** Plays a sound inside a room that is given by its echo. */
export function convolve(b: Buf, echo: Buf): Buf {
  const L = echo.length; let n = 1; while (n < L * 2) n <<= 1; const step = n - L + 1, er = new Float64Array(n), ei = new Float64Array(n); for (let i = 0; i < L; i++) er[i] = echo[i]; fft(er, ei, false); const out = new Float32Array(b.length + L);
  for (let o = 0; o < b.length; o += step) { const r = new Float64Array(n), q = new Float64Array(n); for (let i = 0; i < step && o + i < b.length; i++) r[i] = b[o + i]; fft(r, q, false); for (let i = 0; i < n; i++) { const x = r[i] * er[i] - q[i] * ei[i]; q[i] = r[i] * ei[i] + q[i] * er[i]; r[i] = x; } fft(r, q, true); for (let i = 0; i < n && o + i < out.length; i++) out[o + i] += r[i]; } return out;
}
/** Echo of a room: the longer it lasts, the darker it gets. */
export const room = (sec: number, dark: number, pre = 0.012): Buf => { const b = make(sec + pre), n = b.length; let lp = 0, e = 0; for (let i = Math.round(pre * SR); i < n; i++) { const t = i / SR - pre, k = clampv(dark * Math.exp(-t * 1.6), 0.02, 1); lp += (white() * Math.exp((-6.9 * t) / sec) - lp) * k; b[i] = lp; e += lp * lp; } return gain(b, 1 / Math.sqrt(e || 1)); };
/** Adds an echo; the sound gets longer. */
export const wet = (b: Buf, sec: number, k: number, dark = 0.35): Buf => { const w = convolve(b, room(sec, dark)); for (let i = 0; i < b.length; i++) w[i] = w[i] * k + b[i]; return w; };
