import * as THREE from 'three';
import { SEA, type Field } from '../sim/field.ts';
import type { World } from '../sim/world.ts';
import { Contact } from './contact.ts';
import { Herd } from './herd.ts';
import type { Stage } from './stage.ts';

const hash = (i: number, k = 1) => { const s = Math.sin(i * 12.9898 + k * 78.233) * 43758.5453; return s - Math.floor(s); };
const UP = new THREE.Vector3(0, 1, 0), WHITE = new THREE.Color(1, 1, 1), PAINT = [0xc8281e, 0x2a5fb0, 0xd9d9d4, 0xe0a81c, 0x2f7d46].map(c => new THREE.Color(c));
const place = (x: number, h: number, y: number, a: number, s: number, sy = s) => new THREE.Matrix4().compose(new THREE.Vector3(x, h, y), new THREE.Quaternion().setFromAxisAngle(UP, -a), new THREE.Vector3(s, sy, s));

/** How far the crowns of trees and the foot of stones keep the light of the sky away. */
const SHADE: Record<string, [number, number]> = { oak: [0.85, 0.5], oak2: [0.72, 0.5], birch: [0.52, 0.45], fir: [0.72, 0.55], firsnow: [0.72, 0.5], firsnow2: [0.58, 0.5], palm: [0.4, 0.35], bare: [0.22, 0.4], cactus: [0.24, 0.5], rock: [0.62, 0.55], rock2: [0.56, 0.55], drill: [0.75, 0.55], bush: [0.4, 0.4] };
/** Trees, stones, ore: things that do not move. They are only sorted out again when the view moves. */
export class Stills {
  group = new THREE.Group(); private herd = new Herd(); private contact = new Contact(2500); private list: { t: string; x: number; y: number; m: THREE.Matrix4; c: THREE.Color; small: boolean; burnt: number }[] = []; private key = ''; private at = -9; private ore: number[] = []; private orem = new Map<number, THREE.Matrix4>(); private field: Field;
  constructor(f: Field) {
    this.group.add(this.contact.mesh, this.herd.group); this.field = f; const small = new Set(['tuft', 'tuftdry', 'flower', 'pebble', 'bush']);
    f.props.forEach((p, i) => { const z = f.z(p.x, p.y); if (small.has(p.t) && (z < SEA + 0.1 || f.pave[f.cell(p.x, p.y)])) return; this.list.push({ t: p.t, x: p.x, y: p.y, m: place(p.x, z, p.y, p.a, p.s, p.s * (0.92 + 0.16 * hash(i))), c: PAINT[i % PAINT.length], small: small.has(p.t), burnt: 0 }); });
    for (const [x, y] of f.drills) this.list.push({ t: 'drill', x: x + 0.5, y: y + 0.5, m: place(x + 0.5, f.z(x + 0.5, y + 0.5), y + 0.5, 0, 1.05), c: WHITE, small: false, burnt: 0 });
  }
  /** Leaves black trunks where a big blast was. */
  burn(x: number, y: number, r: number) { for (const p of this.list) { const d = Math.hypot(p.x - x, p.y - y); if (d < r) p.burnt = Math.max(p.burnt, 1 - (d / r) ** 3); } this.key = ''; }
  draw(w: World, s: Stage, time: number, seen: Uint8Array | null) {
    const key = `${s.x.toFixed(2)} ${s.y.toFixed(2)} ${s.ppu.toFixed(2)} ${s.w} ${s.h}`; const { n } = w;
    if (time - this.at > 0.6) { this.at = time; this.key = ''; this.ore.length = 0; const o = this.field.ore; for (let i = 0; i < o.length; i++) if (o[i] && !w.bld[i]) this.ore.push(i); }
    if (key === this.key) return; this.key = key; const h = this.herd, dark = this.contact; h.begin(); dark.begin();
    const near = s.ppu < 34; // from far away nobody sees the grass
    for (const p of this.list) { if (p.small && near || !s.sees(p.x, p.y, 3)) continue; const c = Math.floor(p.y) * n + Math.floor(p.x); if (seen && !seen[c] || p.small && w.bld[c]) continue; for (let i = p.t === 'drill' ? 1 : 0; i >= 0; i--) h.add(p.t, i, p.m, p.c, 1, p.burnt * 0.95); const q = SHADE[p.t]; if (q) dark.add(p.m, 0, 0, q[0], q[0], q[1]); }
    for (const i of this.ore) {
      const x = i % n + 0.5, y = Math.floor(i / n) + 0.5; if (!s.sees(x, y, 1) || seen && !seen[i]) continue;
      let m = this.orem.get(i); if (!m) { const a = hash(i) * 6.28; m = place(x + (hash(i, 2) - 0.5) * 0.3, this.field.z(x, y) - 0.015, y + (hash(i, 3) - 0.5) * 0.3, a, 1); this.orem.set(i, m); }
      const k = 0.62 + 0.45 * Math.min(1, this.field.ore[i] / 9), q = m.clone(); q.scale(new THREE.Vector3(k, k, k)); h.add((this.field.gem[i] ? 'gem' : 'ore') + (i * 7 + Math.floor(i / n)) % 3, 0, q, WHITE);
    }
    h.end(); dark.end();
  }
  dispose() { this.herd.dispose(); this.contact.dispose(); }
}
