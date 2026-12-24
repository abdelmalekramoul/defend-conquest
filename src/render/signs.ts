import * as THREE from 'three';
import { SIGN } from '../art/signs.ts';

const S = 128;
/** Signs and numbers that are painted on hulls, walls and floors: white on black, eight in a row. */
export function signTexture(): THREE.Texture {
  const c = document.createElement('canvas'); c.width = S * 8; c.height = S * 4; const g = c.getContext('2d')!; g.fillStyle = '#000'; g.fillRect(0, 0, c.width, c.height); g.fillStyle = g.strokeStyle = '#fff'; g.textAlign = 'center'; g.textBaseline = 'middle';
  const at = (k: number, f: () => void) => { g.save(); g.beginPath(); g.rect((k % 8) * S, Math.floor(k / 8) * S, S, S); g.clip(); g.translate((k % 8) * S + S / 2, Math.floor(k / 8) * S + S / 2); f(); g.restore(); };
  const text = (s: string, px: number, w = 116) => { g.font = `700 ${px}px "Saira Stencil One", "Saira Condensed", Impact, sans-serif`; g.fillText(s, 0, px * 0.05, w); }, path = (l: number[]) => { g.beginPath(); for (let i = 0; i < l.length; i += 2) if (i) g.lineTo(l[i], l[i + 1]); else g.moveTo(l[0], l[1]); g.closePath(); g.fill(); }, disc = (r: number, black = false) => { g.fillStyle = black ? '#000' : '#fff'; g.beginPath(); g.arc(0, 0, r, 0, 7); g.fill(); g.fillStyle = '#fff'; };
  at(SIGN.wing, () => { for (const s of [1, -1]) for (let i = 0; i < 3; i++) path([s * 6, 30 - i * 26, s * (58 - i * 6), 2 - i * 22, s * (58 - i * 6), -12 - i * 18, s * 6, 14 - i * 26]); });
  at(SIGN.gear, () => { for (let i = 0; i < 8; i++) { g.save(); g.rotate(i * Math.PI / 4); g.fillRect(-11, -60, 22, 30); g.restore(); } disc(46); disc(28, true); path([-6, -22, 8, -22, 2, -4, 12, -4, -6, 22, -2, 3, -11, 3]); });
  at(SIGN.h, () => { g.fillRect(-34, -44, 17, 88); g.fillRect(17, -44, 17, 88); g.fillRect(-20, -8, 40, 16); });
  at(SIGN.ring, () => { disc(60); disc(53, true); });
  at(SIGN.arrow, () => path([-9, 56, 9, 56, 9, -14, 28, -14, 0, -56, -28, -14, -9, -14])); at(SIGN.bolt, () => path([-8, -56, 26, -56, 6, -10, 30, -10, -20, 58, -4, 8, -28, 8]));
  at(SIGN.atom, () => { for (let i = 0; i < 3; i++) { g.beginPath(); g.moveTo(0, 0); g.arc(0, 0, 56, i * 2.094 - 0.52, i * 2.094 + 0.52); g.fill(); } disc(17, true); disc(11); });
  at(SIGN.cross, () => { g.fillRect(-15, -46, 30, 92); g.fillRect(-46, -15, 92, 30); });
  ['07', '12', '24', '31', '45', '58', '66', '83'].forEach((s, i) => at(SIGN.n07 + i, () => text(s, 92))); ['1', '2', '3', '4'].forEach((s, i) => at(SIGN.a1 + i, () => text(s, 112)));
  at(SIGN.step, () => { g.fillRect(-58, -26, 116, 3); g.fillRect(-58, 23, 116, 3); text('NO STEP', 32); }); at(SIGN.fuel, () => text('FUEL', 46)); at(SIGN.lift, () => { text('LIFT', 40); path([-14, -34, 14, -34, 0, -56]); });
  at(SIGN.danger, () => { g.fillRect(-60, -30, 120, 60); g.fillStyle = '#000'; text('DANGER', 32, 108); }); at(SIGN.warn, () => { path([0, -52, 58, 48, -58, 48]); g.fillStyle = '#000'; path([0, -30, 38, 37, -38, 37]); g.fillStyle = '#fff'; path([-6, -14, 6, -14, 3, 14, -3, 14]); g.fillRect(-4, 20, 8, 8); });
  at(SIGN.star, () => { const l: number[] = []; for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + (i * Math.PI) / 5, r = i % 2 ? 23 : 58; l.push(Math.cos(a) * r, Math.sin(a) * r); } path(l); }); at(SIGN.bars, () => { for (let i = 0; i < 4; i++) g.fillRect(-56 + i * 30, -56, 15, 112); });
  at(SIGN.dash, () => g.fillRect(-60, -5, 120, 10)); at(SIGN.box, () => { g.lineWidth = 7; g.strokeRect(-56, -56, 112, 112); }); at(SIGN.d01, () => text('D-01', 48)); at(SIGN.d02, () => text('D-02', 48)); at(SIGN.shop, () => text('MARKET', 34));
  const t = new THREE.CanvasTexture(c); t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 4; return t;
}
