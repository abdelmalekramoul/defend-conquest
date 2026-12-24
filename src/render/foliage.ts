import * as THREE from 'three';

/**
 * Leaves, fir branches and palm leaves, painted once when the game starts. Red says where something is, green how bright it is,
 * blue differs from leaf to leaf. Upper half: two bunches of leaves (256 wide each). Lower half: a fir branch and a palm leaf (512 wide each).
 */
export function leafTexture(): THREE.Texture {
  const c = document.createElement('canvas'); c.width = 1024; c.height = 512; const g = c.getContext('2d')!; g.fillStyle = '#000'; g.fillRect(0, 0, 1024, 512); g.lineCap = 'round';
  let s = 7; const rnd = () => { s = Math.imul(s ^ (s >>> 15), 0x2c1b3c6d) + 0x6d2b79f5; const t = Math.imul(s ^ (s >>> 13), 0x297a2d39); return ((t ^ (t >>> 16)) >>> 0) / 4294967296; };
  const ink = (light: number, hue: number) => `rgb(255,${Math.round(Math.min(1, light) * 255)},${Math.round(hue * 255)})`;
  const leaf = (x: number, y: number, a: number, l: number, w: number, light: number, hue: number) => {
    g.save(); g.translate(x, y); g.rotate(a); const half = (k: number, W: number, L = l) => { g.beginPath(); g.moveTo(0, 0); g.quadraticCurveTo(L * 0.42, W * k, L, 0); g.closePath(); g.fill(); };
    g.globalCompositeOperation = 'multiply'; for (const [k, v] of [[1.9, 215], [1.45, 170]]) { g.fillStyle = `rgb(255,${v},255)`; half(k, w, l * 1.12); half(-k, w, l * 1.12); }
    g.globalCompositeOperation = 'source-over'; g.fillStyle = ink(light, hue); half(1, w); g.fillStyle = ink(light * 0.74, hue); half(-1, w); g.restore();
  };
  for (let k = 0; k < 2; k++) {
    const X = 128 + k * 256, Y = 128; g.strokeStyle = ink(0.22, 0.5); g.lineWidth = 2; for (let i = 0; i < 7; i++) { const a = i * 0.9 + k; g.beginPath(); g.moveTo(X, Y); g.lineTo(X + Math.cos(a) * 84, Y + Math.sin(a) * 84); g.stroke(); }
    for (let i = 0; i < 230; i++) { const t = 1 - i / 230, a = i * 2.39996 + rnd() * 0.5, r = 104 * Math.sqrt(t) * (0.7 + 0.42 * rnd()) * (0.76 + 0.24 * Math.sin(a * 3 + k * 2) * Math.cos(a * 2 - k)), l = 16 + rnd() * 9; leaf(X + Math.cos(a) * (r - 6), Y + Math.sin(a) * (r - 6), a + (rnd() - 0.5) * 3.4, l, l * 0.45, 0.5 + rnd() * 0.42 + (1 - t) * 0.08, rnd()); }
  }
  // fir: twigs that point forward on both sides of the branch, needles all around them
  const needles = (x: number, y: number, a: number, l: number, n: number) => { for (let i = 0; i < l; i += 3) for (const e of [1, -1]) { const b = a + e * (0.55 + rnd() * 0.35), q = n * (0.7 + rnd() * 0.4) * Math.min(1, 0.45 + (l - i) / 22), X = x + Math.cos(a) * i, Y = y + Math.sin(a) * i; g.strokeStyle = ink(0.42 + rnd() * 0.5, rnd()); g.lineWidth = 2.2; g.beginPath(); g.moveTo(X, Y); g.lineTo(X + Math.cos(b) * q, Y + Math.sin(b) * q); g.stroke(); } };
  for (let i = 0; i < 27; i++) for (const e of [1, -1]) { const x = 10 + i * 16.4 + rnd() * 6, a = 0.92 + (rnd() - 0.5) * 0.24, room = (505 - x) / Math.cos(a) - 9, l = Math.min(room, (112 / Math.sin(a)) * (0.72 + rnd() * 0.28)); if (l > 6) needles(x, 384, e * a, l, 12); }
  needles(6, 384, 0, 494, 12); g.strokeStyle = ink(0.24, 0.5); g.lineWidth = 4; g.beginPath(); g.moveTo(0, 384); g.lineTo(440, 384); g.stroke();
  // palm: long narrow leaflets
  for (let i = 0; i < 46; i++) for (const e of [1, -1]) { const x = 526 + i * 10.2 + rnd() * 3, a = e * (0.86 + (rnd() - 0.5) * 0.16 - i * 0.006), l = Math.min((1016 - x) / Math.cos(a), (118 / Math.sin(Math.abs(a))) * (0.84 + rnd() * 0.16)); if (l > 8) leaf(x, 384, a, l, 7.4, 0.55 + rnd() * 0.42, rnd()); }
  g.strokeStyle = ink(0.95, 0.9); g.lineWidth = 4.5; g.beginPath(); g.moveTo(512, 384); g.lineTo(990, 384); g.stroke();
  const t = new THREE.CanvasTexture(c); t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 4; t.flipY = false; return t;
}
