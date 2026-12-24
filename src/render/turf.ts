import * as THREE from 'three';

const S = 512;
/**
 * Grass and soil from close by, painted once when the game starts. Red is grass: thousands of blades that stand upright on the screen.
 * Green is soil with small stones in the light of the sun. Blue is fine grain. All of it repeats without a seam.
 */
export function turfTexture(): THREE.Texture {
  let s = 11; const rnd = () => { s = Math.imul(s ^ (s >>> 15), 0x2c1b3c6d) + 0x6d2b79f5; const t = Math.imul(s ^ (s >>> 13), 0x297a2d39); return ((t ^ (t >>> 16)) >>> 0) / 4294967296; };
  const paint = (base: number, f: (g: CanvasRenderingContext2D, grey: (v: number, a?: number) => string) => void) => { const c = document.createElement('canvas'); c.width = c.height = S; const g = c.getContext('2d', { willReadFrequently: true })!, grey = (v: number, a = 1) => { const k = Math.round(Math.max(0, Math.min(1, v)) * 255); return `rgba(${k},${k},${k},${a})`; }; g.fillStyle = grey(base); g.fillRect(0, 0, S, S); g.lineCap = 'round'; f(g, grey); return g.getImageData(0, 0, S, S).data; };
  /** Draws something again on the other side when it reaches over the edge. */
  const wrap = (x: number, y: number, r: number, f: (x: number, y: number) => void) => { for (const dx of [0, S, -S]) for (const dy of [0, S, -S]) if (x + dx > -r && x + dx < S + r && y + dy > -r && y + dy < S + r) f(x + dx, y + dy); };
  const grass = paint(0.3, (g, grey) => {
    for (let i = 0; i < 90; i++) { const r = 14 + rnd() * 30; wrap(rnd() * S, rnd() * S, r, (x, y) => { const q = g.createRadialGradient(x, y, 0, x, y, r); q.addColorStop(0, grey(i % 2 ? 0.55 : 0.1, 0.4)); q.addColorStop(1, grey(i % 2 ? 0.55 : 0.1, 0)); g.fillStyle = q; g.fillRect(x - r, y - r, 2 * r, 2 * r); }); }
    const N = 14; for (let k = 0; k < N * 2; k++) { const light = 0.2 + 0.72 * ((k % N) / N); g.strokeStyle = grey(light * (k < N ? 0.8 : 1)); g.lineWidth = 1 + rnd() * 0.7; g.beginPath(); for (let i = 0; i < 620; i++) { const l = 4.5 + rnd() * 7, lean = (rnd() - 0.5) * 6; wrap(rnd() * S, rnd() * S, 12, (x, y) => { g.moveTo(x, y); g.quadraticCurveTo(x + lean * 0.2, y - l * 0.6, x + lean, y - l); }); } g.stroke(); }
  });
  const soil = paint(0.5, (g, grey) => {
    for (let i = 0; i < 240; i++) { const r = 8 + rnd() * 34, v = rnd() < 0.5 ? 0.34 : 0.62; wrap(rnd() * S, rnd() * S, r, (x, y) => { const q = g.createRadialGradient(x, y, 0, x, y, r); q.addColorStop(0, grey(v, 0.35)); q.addColorStop(1, grey(v, 0)); g.fillStyle = q; g.fillRect(x - r, y - r, 2 * r, 2 * r); }); }
    for (let k = 0; k < 10; k++) { g.fillStyle = grey(0.24 + k * 0.055, 0.55); g.beginPath(); for (let i = 0; i < 900; i++) { const x = rnd() * S, y = rnd() * S, r = 0.6 + rnd() * 1.1; g.moveTo(x + r, y); g.arc(x, y, r, 0, 7); } g.fill(); }
    for (let i = 0; i < 520; i++) { const r = 1.3 + rnd() ** 3 * 5, a = rnd() * 3, v = 0.42 + rnd() * 0.3, e = 0.55 + rnd() * 0.3; wrap(rnd() * S, rnd() * S, 9, (x, y) => { const spot = (dx: number, dy: number, k: number, c: string) => { g.fillStyle = c; g.beginPath(); g.ellipse(x + dx, y + dy, r * k, r * k * e, a, 0, 7); g.fill(); }; spot(r * 0.45, r * 0.35, 1.05, grey(0.1, 0.6)); spot(0, 0, 1, grey(v)); spot(-r * 0.22, -r * 0.2, 0.62, grey(v + 0.2, 0.75)); }); }
  });
  const grain = paint(0.5, (g, grey) => { for (let k = 0; k < 12; k++) { g.fillStyle = grey(0.2 + k * 0.055, 0.5); g.beginPath(); for (let i = 0; i < 1500; i++) { const x = rnd() * S, y = rnd() * S, r = 0.7 + rnd() * 1.4; g.moveTo(x + r, y); g.arc(x, y, r, 0, 7); } g.fill(); } });
  const d = new Uint8Array(S * S * 4); for (let i = 0; i < d.length; i += 4) { d[i] = grass[i]; d[i + 1] = soil[i]; d[i + 2] = grain[i]; d[i + 3] = 255; }
  const t = new THREE.DataTexture(d, S, S, THREE.RGBAFormat); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 4; t.needsUpdate = true; return t;
}

/** Which way the noise goes up, for relief that stays smooth from close by: red and green for its first channel, blue and alpha for its third. */
export function reliefTexture(noise: THREE.DataTexture): THREE.DataTexture {
  const { width: n, data } = noise.image as { width: number; data: Uint8Array }, d = new Uint8Array(n * n * 4), at = (x: number, y: number, c: number) => data[(((y + n) % n) * n + ((x + n) % n)) * 4 + c] / 255, put = (v: number) => Math.max(0, Math.min(255, Math.round(128 + v * 127)));
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const i = (y * n + x) * 4; for (const [k, c, s] of [[0, 0, 8], [2, 2, 4]]) { const g = (X: number, Y: number) => (at(x + X, y + Y, c) - at(x - X, y - Y, c)) * 0.5; d[i + k] = put((g(1, 0) * 2 + (at(x + 1, y + 1, c) - at(x - 1, y + 1, c)) * 0.5 + (at(x + 1, y - 1, c) - at(x - 1, y - 1, c)) * 0.5) * 0.25 * s * 2); d[i + k + 1] = put((g(0, 1) * 2 + (at(x + 1, y + 1, c) - at(x + 1, y - 1, c)) * 0.5 + (at(x - 1, y + 1, c) - at(x - 1, y - 1, c)) * 0.5) * 0.25 * s * 2); } }
  const t = new THREE.DataTexture(d, n, n, THREE.RGBAFormat); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.needsUpdate = true; return t;
}
