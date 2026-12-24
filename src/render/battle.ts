import * as THREE from 'three';
import { lerp, smooth } from '../core/math.ts';
import { DEFS, TICKS } from '../data/rules.ts';
import { SEA } from '../sim/field.ts';
import { SHIELD } from '../sim/base.ts';
import { DROP_AT, LANCE_FROM, LANCE_TO, NUKE_HIT, POWER_SIZE, lanceAt, planeAt } from '../sim/powers.ts';
import type { Ev } from '../sim/state.ts';
import type { World } from '../sim/world.ts';
import { GREY, TEAM, type Actors } from './actors.ts';
import type { Domes } from './dome.ts';
import { DUST, FIRE, FLAT, GLOW, RING, SHAFT, SMOKE, SPARK, STAR, WAVE, type Fx } from './fx.ts';
import type { Ground } from './ground.ts';
import type { Herd } from './herd.ts';
import type { Stage } from './stage.ts';
import type { Stills } from './stills.ts';
import { model } from './stock.ts';

interface Scrap { name: string; part: number; x: number; h: number; y: number; vx: number; vh: number; vy: number; rx: number; ry: number; wx: number; wy: number; t: number; life: number; c: THREE.Color; s: number; smoke: boolean }
interface Body { t: string; x: number; y: number; h: number; a: number; age: number; c: THREE.Color; how: string }
interface Ruin { t: string; x: number; y: number; h: number; age: number; c: THREE.Color }
/** Light that stays for a moment: beams, lightning, tracers. */
interface Ray { k: 'beam' | 'bolt' | 'line' | 'link'; a: number[]; t: number; life: number; c: number; w: number }
export interface Note { x: number; y: number; h: number; text: string; t: number; c: string }

const rnd = (a: number, b: number) => a + Math.random() * (b - a), puff = () => SMOKE + Math.floor(Math.random() * 3), fire = () => FIRE + (Math.random() < 0.5 ? 0 : 1);
const M = new THREE.Matrix4(), R = new THREE.Matrix4(), P = new THREE.Matrix4(), E = new THREE.Euler(), WHITE = new THREE.Color(1, 1, 1);
/** What a hit of light and lightning looks like: colour, and how wide the flash is. */
const LIGHT: Record<string, [number, number]> = { rail: [0x70d8ff, 1], c_cannon: [0x70d8ff, 1.5], marksman: [0x90e4ff, 0.45], phaser: [0x50c0ff, 0.6], tempest: [0x9a80ff, 1.1] };
const BULLETS = new Set(['ranger', 'ranger2', 'trooper', 'skyranger', 'd_hauler', 'c_gun', 'd_gun', 'garrison', 'agent', 'major', 'intercept']);

/** Turns what happens in the simulation into fire, light and smoke. */
export class Battle {
  private scraps: Scrap[] = []; private bodies: Body[] = []; private ruins: Ruin[] = []; private rays: Ray[] = []; notes: Note[] = []; white = 0; private later: { t: number; f: () => void }[] = [];
  private stage: Stage; private fx: Fx; private ground: Ground; private stills: Stills; private actors: Actors;
  constructor(stage: Stage, fx: Fx, ground: Ground, stills: Stills, actors: Actors) { this.stage = stage; this.fx = fx; this.ground = ground; this.stills = stills; this.actors = actors; }
  /** Where each shield was hit last, and when. */
  private hits = new Map<string, [number, number, number]>();
  private after(t: number, f: () => void) { this.later.push({ t, f }); }

  // ---------------------------------------------------------------- explosions
  /** s is about how wide it gets, in cells. */
  boom(x: number, h: number, y: number, s: number, o: { ground?: boolean; dark?: boolean; light?: boolean } = {}) {
    const { fx } = this, den = fx.density, n = Math.round((3 + s * 4) * (0.5 + 0.5 * den));
    fx.add(STAR, x, h, y, { life: 0.13, s0: s * 1.5, s1: s * 2.6, c0: 0xfff4d0, add: 1 }); fx.add(GLOW, x, h, y, { life: 0.35 + s * 0.1, s0: s * 4, s1: s * 2, c0: 0xff9a40, c1: 0xff5010, a: 0.75, add: 1 });
    for (let i = 0; i < n; i++) { const a = Math.random() * 6.28, v = rnd(0.4, 1.5) * Math.sqrt(s), l = rnd(0.35, 0.65) * (0.7 + s * 0.25); fx.add(fire(), x + Math.cos(a) * s * 0.16, h + rnd(0, 0.25) * s, y + Math.sin(a) * s * 0.16, { life: l, s0: s * rnd(0.35, 0.6), s1: s * rnd(0.8, 1.25), c0: 0xffd070, c1: 0xa82804, add: 0.6, a: 1, vx: Math.cos(a) * v, vz: Math.sin(a) * v, vy: rnd(0.3, 1.8) * Math.sqrt(s), drag: 2.6, spin: rnd(-1.5, 1.5) }); }
    for (let i = 0; i < n * 0.8 * den; i++) { const a = Math.random() * 6.28, v = rnd(0.2, 0.9) * Math.sqrt(s); fx.add(puff(), x + Math.cos(a) * s * 0.2, h + rnd(0.1, 0.5) * s, y + Math.sin(a) * s * 0.2, { life: rnd(0.9, 1.8) * (0.7 + s * 0.3), s0: s * 0.4, s1: s * rnd(1, 1.6), c0: o.dark ? 0x1f1c1a : 0x4c4540, c1: 0x7d766e, a: 0.62, vx: Math.cos(a) * v + 0.15, vz: Math.sin(a) * v - 0.12, vy: rnd(0.5, 1.4) * Math.sqrt(s), drag: 1.3, spin: rnd(-0.8, 0.8) }); }
    for (let i = 0; i < (4 + s * 7) * den; i++) { const a = Math.random() * 6.28, v = rnd(2, 5.5) * Math.sqrt(s); fx.add(SPARK, x, h, y, { life: rnd(0.25, 0.7), s0: 0.16, s1: 0.05, c0: 0xffe090, c1: 0xff6010, add: 1, vx: Math.cos(a) * v, vz: Math.sin(a) * v, vy: rnd(1.5, 6) * Math.sqrt(s), g: 11 }); }
    if (o.ground !== false) { if (s > 0.9) fx.add(FLAT + WAVE, x, h + 0.05, y, { life: 0.35 + s * 0.06, s0: s * 0.6, s1: s * 3.4, c0: 0xffe2b0, a: 0.55, add: 0.8, rot: 0 }); this.ground.stamp(s > 1.1 ? 2 : 0, x, y, s * 1.7, 0, Math.min(1, 0.5 + s * 0.28)); for (let i = 0; i < 3 * s * den; i++) { const a = Math.random() * 6.28; fx.add(DUST, x + Math.cos(a) * s * 0.4, h + 0.1, y + Math.sin(a) * s * 0.4, { life: rnd(0.6, 1.2), s0: s * 0.4, s1: s * 1.2, c0: 0xa09078, a: 0.4, vx: Math.cos(a) * 1.4, vz: Math.sin(a) * 1.4, vy: 0.3, drag: 2 }); } }
    if (s > 0.55 || o.light) this.stage.flash(x, y, h + 0.7, 0xffa050, 10 + s * 16, 0.25 + s * 0.13);
  }
  private scrap(name: string, part: number, x: number, h: number, y: number, c: THREE.Color, force: number, s = 1, smoke = false) { if (this.scraps.length < 160) { const a = Math.random() * 6.28, v = rnd(0.6, 2.4) * force; this.scraps.push({ name, part, x, h, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, vh: rnd(2.5, 5.5) * force, rx: Math.random() * 6, ry: Math.random() * 6, wx: rnd(-9, 9), wy: rnd(-9, 9), t: 0, life: rnd(1.6, 3), c, s, smoke }); } }
  private splash(x: number, y: number, s: number) { for (let i = 0; i < 7; i++) { const a = Math.random() * 6.28; this.fx.add(DUST, x, SEA + 0.1, y, { life: rnd(0.5, 0.9), s0: 0.2 * s, s1: 0.8 * s, c0: 0xeaf6ff, a: 0.75, vx: Math.cos(a) * 0.9 * s, vz: Math.sin(a) * 0.9 * s, vy: rnd(1.5, 3.6) * s, g: 6 }); } this.fx.add(FLAT + RING, x, SEA + 0.04, y, { life: 0.9, s0: 0.4 * s, s1: 2.4 * s, c0: 0xffffff, a: 0.34 }); }

  // ---------------------------------------------------------------- events
  event(w: World, e: Ev, me: number) {
    const { stage } = this; if (e.k === 'say') return;
    if (e.k === 'strike') { this.strike(w, e); return; }
    if (me >= 0 && !w.players[me].seen[w.field.cell(e.x, e.y)] || !stage.sees(e.x, e.y, 9)) { if (e.k === 'die' && DEFS[e.t].kind === 'bld') this.ground.stamp(0, e.x, e.y, DEFS[e.t].w! * 1.5, 0, 0.8); return; }
    if (e.k === 'shot') this.shot(w, e); else if (e.k === 'hit') this.hit(w, e); else if (e.k === 'die') this.die(w, e); else this.sign(w, e);
  }
  private shot(w: World, e: Extract<Ev, { k: 'shot' }>) {
    const { fx } = this, g = e.g, a = Math.atan2(e.ty - e.y, e.tx - e.x), u = w.byId.get(e.id); let { x, y, z: h } = e;
    if (BULLETS.has(g)) {
      if (g === 'garrison' && u) { const d = DEFS[u.t], s = Math.max(Math.abs(Math.cos(a)) / d.w!, Math.abs(Math.sin(a)) / d.h!), r = 0.46 / s; x = u.x + Math.cos(a) * r; y = u.y + Math.sin(a) * r; h = w.field.z(x, y) + rnd(0.35, 0.9); }
      const big = g === 'c_gun' || g === 'd_gun' || g === 'd_hauler' || g === 'intercept', off = 0.18, tx = e.tx + rnd(-off, off), ty = e.ty + rnd(-off, off); fx.add(STAR, x, h, y, { life: 0.07, s0: big ? 0.42 : 0.26, c0: 0xffe28a, add: 1 }); fx.add(GLOW, x, h, y, { life: 0.09, s0: big ? 1.1 : 0.7, c0: 0xffa040, a: 0.6, add: 1 });
      this.rays.push({ k: 'line', a: [x, h, y, tx, e.tz + rnd(-0.08, 0.12), ty], t: 0, life: 0.1, c: 0xffe9a8, w: big ? 0.05 : 0.036 }); if (g === 'intercept') this.boom(e.tx, e.tz, e.ty, 0.3, { ground: false }); return;
    }
    if (g === 'shock' || g === 'd_coil') { const s = g === 'shock' ? 0.022 : 0.034; for (let i = 0; i < (g === 'shock' ? 2 : 3); i++) this.rays.push({ k: 'bolt', a: [x, h, y, e.tx, e.tz, e.ty], t: 0, life: 0.34, c: 0x5a86ff, w: s }); fx.add(GLOW, x, h, y, { life: 0.35, s0: g === 'shock' ? 1.4 : 2.6, c0: 0x6f9aff, add: 1 }); this.stage.flash(e.tx, e.ty, e.tz + 0.5, 0x6a90ff, 26, 0.35); return; }
    if (g === 'helios' || g === 'c_tower' || g === 'phantom') { this.rays.push({ k: 'beam', a: [x, h, y, e.tx, e.tz, e.ty], t: 0, life: g === 'phantom' ? 0.22 : 0.42, c: g === 'phantom' ? 0x4ff0d0 : 0xffd890, w: g === 'c_tower' ? 0.2 : g === 'helios' ? 0.16 : 0.1 }); fx.add(GLOW, x, h, y, { life: 0.4, s0: 1.7, c0: g === 'phantom' ? 0x60ffd8 : 0xffe6a8, add: 1 }); fx.add(STAR, x, h, y, { life: 0.18, s0: 0.9, c0: 0xffffff, add: 1 }); return; }
    if (g === 'hound' || g === 'ripper' || g === 'sub' || g === 'kestrel' || g === 'airship') { if (g === 'sub') this.splash(x, y, 0.5); return; }
    if (g === 'tempest') { for (let i = 0; i < 2; i++) this.rays.push({ k: 'bolt', a: [x, h, y, e.tx, e.tz, e.ty], t: 0, life: 0.32, c: 0x8a70ff, w: 0.028 }); fx.add(GLOW, x, h, y, { life: 0.3, s0: 1.8, c0: 0x9a80ff, add: 1 }); return; }
    if (g === 'rail' || g === 'c_cannon' || g === 'marksman') { // a thread of light that hangs in the air, with rings around it
      const s = g === 'rail' ? 1 : g === 'c_cannon' ? 1.7 : 0.4, L = Math.max(0.1, Math.hypot(e.tx - x, e.ty - y)), on = g === 'marksman' ? 0 : 2.2 / L, x2 = e.tx + (e.tx - x) * on, y2 = e.ty + (e.ty - y) * on; this.rays.push({ k: 'beam', a: [x, h, y, x2, e.tz, y2], t: 0, life: 0.3 + 0.2 * s, c: 0x50c8ff, w: 0.075 * s }); fx.add(STAR, x, h, y, { life: 0.12, s0: 0.9 * s, c0: 0xe8fbff, add: 1 }); fx.add(GLOW, x, h, y, { life: 0.35, s0: 2.4 * s, c0: 0x50c8ff, add: 1 });
      for (let q = 0.3; q < L && s >= 1; q += 0.34 / fx.density) { const t = q / L, r = q * 5; fx.add(SPARK, x + (e.tx - x) * t, h + (e.tz - h) * t + Math.sin(r) * 0.1 * s, y + (e.ty - y) * t, { life: 0.3 + t * 0.3, s0: 0.13 * s, s1: 0.02, c0: 0xc8f4ff, c1: 0x3090ff, add: 1, vx: -Math.sin(a) * Math.cos(r) * 0.5, vz: Math.cos(a) * Math.cos(r) * 0.5, vy: Math.sin(r) * 0.5 }); } if (s >= 1) this.stage.flash(x, y, h + 0.3, 0x60c8ff, 14 * s, 0.25); return;
    }
    if (g === 'phaser') { this.rays.push({ k: 'beam', a: [x, h, y, e.tx, e.tz, e.ty], t: 0, life: 0.34, c: 0x40b0ff, w: 0.07 }, { k: 'bolt', a: [x, h, y, e.tx, e.tz, e.ty], t: 0, life: 0.3, c: 0x60d0ff, w: 0.012 }); fx.add(GLOW, x, h, y, { life: 0.3, s0: 0.9, c0: 0x60d0ff, add: 1 }); return; }
    if (g === 'psion') { this.rays.push({ k: 'link', a: [x, h, y, e.tx, e.tz + 0.3, e.ty], t: 0, life: 0.7, c: 0xa050ff, w: 0.05 }); for (let i = 0; i < 3; i++) this.after(i * 0.09, () => fx.add(RING, x, h, y, { life: 0.4, s0: 0.2, s1: 1.1, c0: 0xc080ff, a: 0.7, add: 1 })); return; }
    if (g === 'pyro') { const L = Math.hypot(e.tx - x, e.ty - y), T = 0.34; for (let i = 0; i < 7; i++) { const q = rnd(0.75, 1.1), b = a + rnd(-0.13, 0.13); fx.add(fire(), x, h, y, { life: rnd(0.32, 0.5), s0: 0.1, s1: rnd(0.45, 0.85), c0: 0xffd070, c1: 0xc03006, add: 0.8, a: 0.9, vx: Math.cos(b) * L / T * q, vz: Math.sin(b) * L / T * q, vy: (e.tz - h) / T + rnd(0, 0.5), drag: 0.8, spin: rnd(-3, 3) }); } fx.add(GLOW, x + Math.cos(a) * L * 0.5, h, y + Math.sin(a) * L * 0.5, { life: 0.22, s0: 1.8, c0: 0xff8030, a: 0.6, add: 1 }); return; }
    if (g === 'demo') return; if (g === 'carrier') { fx.add(GLOW, x, h + 0.2, y, { life: 0.4, s0: 1.4, c0: 0x60d0ff, add: 1 }); for (let i = 0; i < 5; i++) fx.add(puff(), x, h, y, { life: 0.8, s0: 0.15, s1: 0.6, c0: 0xf0f4f8, a: 0.4, vx: rnd(-0.5, 0.5), vz: rnd(-0.5, 0.5), vy: 0.8 }); return; }
    if (g === 'd_mortar') { fx.add(STAR, x, h, y, { life: 0.14, s0: 1.6, c0: 0xffc080, add: 1 }); fx.add(GLOW, x, h, y, { life: 0.4, s0: 3, c0: 0xff6420, add: 1 }); for (let i = 0; i < 8; i++) fx.add(fire(), x, h, y, { life: rnd(0.3, 0.6), s0: 0.3, s1: 0.9, c0: 0xffb060, c1: 0xc03008, add: 0.8, vx: Math.cos(a) * rnd(0.4, 2), vz: Math.sin(a) * rnd(0.4, 2), vy: rnd(0.8, 2), drag: 2 }); this.stage.flash(x, y, h, 0xff7030, 22, 0.3); return; }
    // cannons and launchers
    const s = { lynx: 0.62, bison: 0.72, behemoth: 0.85, destroyer: 0.8, flaktrooper: 0.36, flaktrack: 0.45, hydra: 0.45, d_flak: 0.6, wasp: 0.36, vulture: 0.4, thunder: 0.9, dread: 1 }[g] ?? 0.45, rocket = g === 'thunder' || g === 'dread';
    fx.add(STAR, x, h, y, { life: 0.09, s0: s, s1: s * 1.5, c0: 0xffeeb0, add: 1 }); fx.add(GLOW, x, h, y, { life: 0.16, s0: s * 2.6, c0: 0xffa040, a: 0.7, add: 1 });
    for (let i = 0; i < (rocket ? 14 : 6) * fx.density; i++) { const v = rocket ? -rnd(0.5, 2.6) : rnd(0.4, 1.8), b = a + rnd(-0.35, 0.35) * (rocket ? 3 : 1); fx.add(rocket ? puff() : DUST, x + Math.cos(a) * 0.1, h, y + Math.sin(a) * 0.1, { life: rnd(0.5, 1.1), s0: s * 0.3, s1: s * 1.1, c0: 0xcfc8bd, c1: 0xe4e0da, a: rocket ? 0.5 : 0.34, vx: Math.cos(b) * v, vz: Math.sin(b) * v, vy: rnd(0.1, 0.6), drag: 3 }); }
  }
  private hit(w: World, e: Extract<Ev, { k: 'hit' }>) {
    const { fx } = this, { g, x, y, z: h } = e, wet = !e.air && w.field.water[w.field.cell(x, y)] === 1 && h < 0;
    if (g === 'hound' || g === 'ripper') { for (let i = 0; i < 4; i++) fx.add(DUST, x, h, y, { life: 0.35, s0: 0.1, s1: 0.3, c0: g === 'hound' ? 0x8a1c14 : 0xffa030, a: 0.7, vx: rnd(-1, 1), vz: rnd(-1, 1), vy: 1 }); return; }
    if (BULLETS.has(g)) { if (Math.random() < 0.75) fx.add(SPARK, x + rnd(-0.12, 0.12), h, y + rnd(-0.12, 0.12), { life: 0.2, s0: 0.14, s1: 0.04, c0: 0xffe090, add: 1, vx: rnd(-2, 2), vz: rnd(-2, 2), vy: rnd(1, 3), g: 9 }); if (Math.random() < 0.6 * fx.density) fx.add(DUST, x, h - 0.1, y, { life: 0.5, s0: 0.12, s1: 0.42, c0: 0xb0a48c, a: 0.5, vy: 0.5 }); return; }
    if (g === 'shock' || g === 'd_coil') { fx.add(GLOW, x, h, y, { life: 0.3, s0: 1.6, c0: 0x7aa0ff, add: 1 }); for (let i = 0; i < 8 * fx.density; i++) fx.add(SPARK, x, h, y, { life: rnd(0.2, 0.5), s0: 0.13, s1: 0.03, c0: 0xc8d8ff, c1: 0x4060ff, add: 1, vx: rnd(-3, 3), vz: rnd(-3, 3), vy: rnd(1, 4), g: 9 }); this.ground.stamp(0, x, y, 0.7, 0, 0.45); return; }
    if (g === 'helios' || g === 'c_tower' || g === 'phantom') { const c = g === 'phantom' ? 0x5affd8 : 0xffd080; fx.add(GLOW, x, h, y, { life: 0.35, s0: 2, s1: 1, c0: c, add: 1 }); fx.add(fire(), x, h, y, { life: 0.35, s0: 0.35, s1: 0.8, c0: c, c1: 0xff5010, add: 0.8 }); for (let i = 0; i < 5; i++) fx.add(SPARK, x, h, y, { life: 0.35, s0: 0.14, s1: 0.04, c0: 0xffffff, c1: c, add: 1, vx: rnd(-3, 3), vz: rnd(-3, 3), vy: rnd(1, 4), g: 8 }); this.ground.stamp(0, x, y, 0.9, 0, 0.55); this.stage.flash(x, y, h + 0.5, c, 16, 0.3); return; }
    if (g === 'psion' || g === 'demo') return; const li = LIGHT[g]; if (li) { const [c, s] = li; if (g === 'phaser') { fx.add(GLOW, x, h, y, { life: 0.3, s0: 1.1, c0: c, add: 1 }); fx.add(RING, x, h, y, { life: 0.3, s0: 0.9, s1: 0.2, c0: c, a: 0.8, add: 1 }); return; } fx.add(GLOW, x, h, y, { life: 0.35, s0: 2 * s, c0: c, add: 1 }); fx.add(STAR, x, h, y, { life: 0.12, s0: 1.2 * s, c0: 0xffffff, add: 1 }); for (let i = 0; i < 12 * s * fx.density; i++) fx.add(SPARK, x, h, y, { life: rnd(0.2, 0.55), s0: 0.15, s1: 0.03, c0: 0xffffff, c1: c, add: 1, vx: rnd(-4, 4) * s, vz: rnd(-4, 4) * s, vy: rnd(1, 5) * s, g: 9 }); if (g === 'c_cannon') this.boom(x, h, y, 0.7); if (s >= 1) { this.ground.stamp(0, x, y, 0.8 * s, 0, 0.5); this.stage.flash(x, y, h + 0.5, c, 20 * s, 0.3); } return; }
    if (g === 'pyro') { fx.add(fire(), x + rnd(-0.25, 0.25), h, y + rnd(-0.25, 0.25), { life: rnd(0.4, 0.8), s0: 0.3, s1: 0.8, c0: 0xffc060, c1: 0xa02804, add: 0.7, vy: rnd(0.6, 1.4) }); if (Math.random() < 0.3) { fx.add(puff(), x, h + 0.3, y, { life: 1.4, s0: 0.3, s1: 1.1, c0: 0x2a2624, c1: 0x5a544e, a: 0.45, vy: 0.9 }); this.ground.stamp(0, x, y, 0.8, 0, 0.3); } return; }
    if (g === 'd_mortar') { fx.add(GLOW, x, h, y, { life: 0.8, s0: 6, s1: 2, c0: 0xff6420, add: 1 }); fx.add(FLAT + WAVE, x, h + 0.06, y, { life: 0.5, s0: 0.8, s1: 4.4, c0: 0xff9050, a: 0.8, add: 1 }); this.boom(x, h, y, 1.35); return; }
    if (wet) { this.splash(x, y, g === 'dread' || g === 'thunder' || g === 'sub' ? 1.3 : 0.7); if (g !== 'sub') return; }
    if (g === 'flaktrooper' || g === 'flaktrack' || g === 'd_flak' || g === 'hydra') { if (e.air) { for (let i = 0; i < 4; i++) fx.add(puff(), x + rnd(-0.3, 0.3), h + rnd(-0.2, 0.3), y + rnd(-0.3, 0.3), { life: rnd(0.5, 1), s0: 0.2, s1: 0.65, c0: 0x24211f, c1: 0x57524d, a: 0.75 }); fx.add(STAR, x, h, y, { life: 0.09, s0: 0.7, c0: 0xffd080, add: 1 }); } else this.boom(x, h, y, 0.42); return; }
    const s = { thunder: 1.7, dread: 2, kestrel: 1.25, airship: 1.9, behemoth: 0.72, bison: 0.66, lynx: 0.58, destroyer: 0.72, sub: 0.9, carrier: 0.85, vulture: 0.62 }[g] ?? 0.5; this.boom(x, h, y, s, { ground: !e.air }); if (s > 1.2) this.stage.shake = Math.min(1, this.stage.shake + (this.stage.sees(x, y, 0) ? 0.18 : 0));
  }

  private die(w: World, e: Extract<Ev, { k: 'die' }>) {
    const { fx, stage } = this, d = DEFS[e.t], c = e.o >= 0 ? TEAM[w.players[e.o].color] : GREY, wet = d.kind === 'sea' && !(d.hover && w.field.z(e.x, e.y) > SEA), h = (wet || d.role === 'yard' ? SEA : w.field.z(e.x, e.y)) + e.z, q = this.actors.anim.get(e.id);
    if (e.how === 'phase') { this.swirl(e.x, h, e.y, d.kind === 'inf' ? 0.7 : d.kind === 'bld' ? Math.max(d.w!, d.h!) * 0.6 : 1.1, 0x50b8ff); return; }
    if (d.kind === 'inf') {
      if (e.how === 'crush') { this.ground.stamp(0, e.x, e.y, 0.4, 0, 0.3); return; } this.bodies.push({ t: e.t, x: e.x, y: e.y, h, a: e.a, age: 0, c, how: e.how });
      if (e.how === 'arc') this.rays.push({ k: 'bolt', a: [e.x, h, e.y, e.x, h + 0.7, e.y], t: 0, life: 0.4, c: 0x6a90ff, w: 0.02 }); else if (e.how !== 'bullet' && e.how !== 'bite') for (let i = 0; i < 3; i++) fx.add(DUST, e.x, h + 0.2, e.y, { life: 0.6, s0: 0.2, s1: 0.6, c0: 0x6a5a4a, a: 0.5, vx: rnd(-0.8, 0.8), vz: rnd(-0.8, 0.8), vy: 0.6 }); return;
    }
    if (d.kind === 'bld') {
      const W = d.w!, H = d.h!, s = Math.max(W, H); if (e.t.endsWith('_wall')) { this.boom(e.x, h + 0.3, e.y, 0.5); for (let i = 0; i < 5; i++) this.scrap('f_brick', 0, e.x, h + 0.4, e.y, c, 0.7, 1.2); return; }
      this.ruins.push({ t: e.t, x: e.x, y: e.y, h, age: 0, c }); this.boom(e.x, h + 0.6, e.y, 0.9 + s * 0.42); stage.shake = Math.min(1, stage.shake + 0.1 * s); const den = fx.density;
      for (let i = 0; i < W * H; i++) this.after(rnd(0.04, 0.75), () => { const x = e.x + rnd(-0.45, 0.45) * W, y = e.y + rnd(-0.45, 0.45) * H; this.boom(x, h + rnd(0.2, 0.9), y, rnd(0.5, 1), { light: false }); for (let k = 0; k < 2; k++) this.scrap(Math.random() < 0.6 ? 'f_brick' : 'f_chunk', 0, x, h + 0.6, y, c, 1, rnd(0.9, 1.9)); });
      for (let i = 0; i < (8 + W * H * 1.6) * den; i++) this.after(rnd(0.1, 0.9), () => { const a = Math.random() * 6.28; fx.add(puff(), e.x + Math.cos(a) * W * 0.4, h + 0.3, e.y + Math.sin(a) * H * 0.4, { life: rnd(1.6, 3.2), s0: 0.7, s1: rnd(1.8, 2.9), c0: 0x6b635a, c1: 0xa39a8e, a: 0.6, vx: Math.cos(a) * 1.1 + 0.15, vz: Math.sin(a) * 1.1 - 0.12, vy: rnd(0.3, 1.1), drag: 1.2, spin: rnd(-0.5, 0.5) }); });
      this.ground.stamp(2, e.x, e.y, s * 1.9, 0, 0.95); if (e.t === 'd_nuke') { this.blast(e.x, e.y, h, 0.6); } return;
    }
    // vehicles, aircraft and ships burst, and their turret flies off
    const big = { behemoth: 1.5, airship: 2.6, dread: 1.9, cruiser: 1.7, destroyer: 1.6, sub: 1.4, carrier: 2.1, demo: 2.5, hover: 1.4, vulture: 1.3, c_mhq: 1.7, d_mhq: 1.7, ripper: 0.55 }[e.t] ?? 1.05; this.boom(e.x, h + 0.3, e.y, big, { ground: d.kind === 'veh', dark: true }); stage.shake = Math.min(1, stage.shake + big * 0.06);
    if (e.t === 'demo') { fx.add(GLOW, e.x, h + 0.6, e.y, { life: 0.9, s0: 12, s1: 4, c0: 0xa0ff50, add: 1 }); fx.add(FLAT + WAVE, e.x, h + 0.08, e.y, { life: 0.7, s0: 1, s1: 9, c0: 0xc0ff80, a: 0.8, add: 1 }); this.ground.stamp(2, e.x, e.y, 5.5, 0, 1); stage.flash(e.x, e.y, h + 1.5, 0xa0ff60, 130, 0.8); stage.shake = Math.min(1.2, stage.shake + 0.5); }
    if (wet) { this.splash(e.x, e.y, 1.6); for (let i = 0; i < 4; i++) this.after(rnd(0.1, 0.7), () => this.boom(e.x + rnd(-0.9, 0.9), h + 0.3, e.y + rnd(-0.9, 0.9), rnd(0.5, 0.9), { ground: false })); }
    if (e.t === 'airship') for (let i = 0; i < 9; i++) this.after(i * 0.07, () => this.boom(e.x + rnd(-1.3, 1.3), h + 0.7 - i * 0.25, e.y + rnd(-1.3, 1.3), rnd(0.9, 1.6), { ground: false, dark: true }));
    const t = model(e.t).parts.findIndex(p => p.name === 'turret'); if (t >= 0) { this.scrap(e.t, t, e.x, h + 0.4, e.y, c, 0.75, 1, true); if (q) this.scraps[this.scraps.length - 1].ry = -e.a; } for (let i = 0; i < 4 + big * 4; i++) this.scrap('f_chunk', 0, e.x, h + 0.3, e.y, c, 0.9, rnd(0.8, 1.5), i < 2);
  }

  private note(x: number, h: number, y: number, text: string, c: string) { this.notes.push({ x, y, h, text, t: 0, c }); if (this.notes.length > 30) this.notes.shift(); }
  private sign(w: World, e: Extract<Ev, { k: 'fx' }>) {
    const { fx } = this, h = Math.max(SEA, w.field.z(e.x, e.y)) + (e.z ?? 0);
    switch (e.f) {
      case 'phase': this.swirl(e.x, h, e.y, 1, 0x58b8ff); break;
      case 'link': if (e.n === 1) { this.rays.push({ k: 'bolt', a: [e.x, h + (e.z ? 0 : 0.5), e.y, e.x2!, w.field.z(e.x2!, e.y2!) + 0.4, e.y2!], t: 0, life: 0.3, c: 0x8a70ff, w: 0.018 }); break; } this.rays.push({ k: 'link', a: [e.x, w.field.z(e.x, e.y) + (e.z ?? 0.5), e.y, e.x2!, w.field.z(e.x2!, e.y2!) + (e.z === 2.05 ? 2.05 : 0.4), e.y2!], t: 0, life: 0.38, c: 0xffd890, w: 0.09 }); break;
      case 'levelup': this.note(e.x, h + 0.9, e.y, '★', '#ffd84a'); for (let i = 0; i < 8; i++) fx.add(SPARK, e.x, h + 0.4, e.y, { life: 0.7, s0: 0.15, s1: 0.04, c0: 0xffe680, add: 1, vx: rnd(-1.4, 1.4), vz: rnd(-1.4, 1.4), vy: rnd(1.5, 3), g: 4 }); break;
      case 'cash': this.note(e.x, h + 1.4, e.y, `+${e.n}`, '#ffe25a'); break;
      case 'repair': for (let i = 0; i < 4; i++) fx.add(SPARK, e.x + rnd(-0.4, 0.4), h + rnd(0.3, 0.8), e.y + rnd(-0.4, 0.4), { life: rnd(0.3, 0.6), s0: 0.13, s1: 0.03, c0: 0xc8f0ff, c1: 0x50a0ff, add: 1, vx: rnd(-1, 1), vz: rnd(-1, 1), vy: rnd(0.5, 2), g: 6 }); fx.add(GLOW, e.x, h + 0.5, e.y, { life: 0.2, s0: 0.8, c0: 0xa0dcff, add: 1 }); break;
      case 'capture': for (let i = 0; i < 24; i++) { const a = i * 0.262; fx.add(SPARK, e.x + Math.cos(a) * 1.3, h + 0.2, e.y + Math.sin(a) * 1.3, { life: 0.9, s0: 0.18, s1: 0.04, c0: 0xffffff, c1: 0xffd040, add: 1, vy: rnd(1.5, 3) }); } this.note(e.x, h + 1.8, e.y, '⚑', '#ffffff'); break;
      case 'heal': { const x = e.x2!, y = e.y2!, g = w.field.z(x, y), c = e.n ? 0xffc050 : 0x58f0a0; this.rays.push({ k: 'link', a: [e.x, h + (e.n ? 0.7 : 0.36), e.y, x, g + 0.3, y], t: 0, life: 0.45, c, w: 0.022 }); fx.add(GLOW, x, g + 0.3, y, { life: 0.4, s0: e.n ? 1.4 : 0.8, c0: c, a: 0.7, add: 1 }); for (let i = 0; i < 5; i++) fx.add(SPARK, x + rnd(-0.25, 0.25), g + rnd(0.1, 0.5), y + rnd(-0.25, 0.25), { life: rnd(0.4, 0.8), s0: 0.13, s1: 0.03, c0: 0xffffff, c1: c, add: 1, vx: rnd(-0.5, 0.5), vz: rnd(-0.5, 0.5), vy: rnd(0.8, 1.8) }); break; }
      case 'shield': this.hits.set(`${e.x},${e.y}`, [this.clock, e.x2! - e.x, e.y2! - e.y]); if (!e.n) { fx.add(FLAT + RING, e.x, h + 0.1, e.y, { life: 0.8, s0: 11, s1: 2, c0: 0x60d0ff, add: 1 }); for (let i = 0; i < 30; i++) { const a = i * 0.21, r = 5; fx.add(SPARK, e.x + Math.cos(a) * r, h + rnd(0.2, 2.6), e.y + Math.sin(a) * r, { life: rnd(0.4, 0.9), s0: 0.24, s1: 0.04, c0: 0xffffff, c1: 0x40a0ff, add: 1, vx: rnd(-1, 1), vz: rnd(-1, 1), vy: rnd(-1, 1.5), g: 3 }); } } break;
      case 'mind': this.swirl(e.x, h, e.y, 0.8, 0xb060ff); break;
      case 'psi': for (let i = 0; i < 3; i++) this.after(i * 0.1, () => fx.add(FLAT + WAVE, e.x, h + 0.1, e.y, { life: 0.55, s0: 0.6, s1: 7, c0: 0xb060ff, a: 0.8, add: 1 })); fx.add(GLOW, e.x, h + 0.5, e.y, { life: 0.6, s0: 6, c0: 0xa050ff, add: 1 }); this.stage.flash(e.x, e.y, h + 1, 0xa050ff, 50, 0.5); break;
      case 'crate': fx.add(FLAT + RING, e.x, h + 0.05, e.y, { life: 0.6, s0: 0.3, s1: 3, c0: 0xffd860, add: 1 }); for (let i = 0; i < 16; i++) fx.add(SPARK, e.x, h + 0.3, e.y, { life: rnd(0.4, 0.9), s0: 0.16, s1: 0.04, c0: 0xffec90, add: 1, vx: rnd(-2, 2), vz: rnd(-2, 2), vy: rnd(2, 4.5), g: 7 }); break;
      case 'bite': for (let i = 0; i < 5; i++) fx.add(SPARK, e.x, h + 0.35, e.y, { life: 0.4, s0: 0.14, s1: 0.03, c0: 0xffc060, add: 1, vx: rnd(-2, 2), vz: rnd(-2, 2), vy: rnd(1, 3), g: 8 }); break;
      case 'crush': this.ground.stamp(0, e.x, e.y, 0.5, 0, 0.35); for (let i = 0; i < 3; i++) fx.add(DUST, e.x, h + 0.1, e.y, { life: 0.4, s0: 0.15, s1: 0.4, c0: 0x702018, a: 0.6, vx: rnd(-1, 1), vz: rnd(-1, 1), vy: 0.6 }); break;
      case 'dump': fx.add(DUST, e.x, h + 0.7, e.y, { life: 0.6, s0: 0.2, s1: 0.6, c0: 0xe0b040, a: 0.6, vy: 0.5 }); break;
      case 'build': case 'sell': for (let i = 0; i < 14 * fx.density; i++) { const a = Math.random() * 6.28, r = (e.n ?? 3) * 0.55; fx.add(DUST, e.x + Math.cos(a) * r, h + 0.1, e.y + Math.sin(a) * r, { life: rnd(0.7, 1.3), s0: 0.5, s1: 1.4, c0: 0xb9ad98, a: 0.5, vx: Math.cos(a) * 0.9, vz: Math.sin(a) * 0.9, vy: 0.4, drag: 1.4 }); } break;
      case 'dig': fx.add(DUST, e.x, h + 0.1, e.y, { life: 0.6, s0: 0.2, s1: 0.6, c0: 0xa89470, a: 0.35, vy: 0.4 }); break;
      default:
    }
  }
  private swirl(x: number, h: number, y: number, s: number, c: number) { const { fx } = this; fx.add(GLOW, x, h + 0.4, y, { life: 0.6, s0: 3 * s, s1: s, c0: c, add: 1 }); fx.add(FLAT + RING, x, h + 0.06, y, { life: 0.6, s0: 2.6 * s, s1: 0.3 * s, c0: c, add: 1 }); for (let i = 0; i < 18; i++) { const a = i * 0.35, r = 0.9 * s; fx.add(SPARK, x + Math.cos(a) * r, h + rnd(0, 0.8), y + Math.sin(a) * r, { life: rnd(0.3, 0.7), s0: 0.2, s1: 0.04, c0: 0xffffff, c1: c, add: 1, vx: -Math.sin(a) * 2.4, vz: Math.cos(a) * 2.4, vy: rnd(0.5, 2.5) }); } this.stage.flash(x, y, h + 0.6, c, 22, 0.5); }

  // ---------------------------------------------------------------- superweapons
  /** The big one: a white flash, a ring of dust and a cloud on a stalk. */
  private blast(x: number, y: number, h: number, k: number) {
    const { fx, stage } = this; this.white = Math.max(this.white, k * (stage.sees(x, y, 8) ? 1 : 0.35)); stage.shake = Math.min(1.6, stage.shake + 1.4 * k); this.ground.stamp(2, x, y, 13 * k, 0, 1); this.ground.stamp(0, x, y, 17 * k, 0, 0.8); this.stills.burn(x, y, 7.5 * k);
    fx.add(GLOW, x, h + 1, y, { life: 1.6, s0: 24 * k, s1: 10 * k, c0: 0xfff0c0, c1: 0xff7020, add: 1 }); for (let i = 0; i < 3; i++) this.after(i * 0.13, () => fx.add(FLAT + WAVE, x, h + 0.1, y, { life: 1.1, s0: 2 * k, s1: 26 * k, c0: 0xffe0b0, a: 0.7, add: 0.7 })); stage.flash(x, y, h + 3, 0xffb060, 420 * k, 1.6);
    const n = 120 * k * (0.4 + 0.6 * fx.density);
    for (let i = 0; i < n; i++) { const a = Math.random() * 6.28, r = rnd(0.3, 1), v = rnd(4, 8.5) * k; fx.add(puff(), x + Math.cos(a) * r, h + 0.25, y + Math.sin(a) * r, { life: rnd(1.4, 2.8), s0: 0.9 * k, s1: rnd(2, 3.6) * k, c0: 0xc9a67c, c1: 0x8b8176, a: 0.6, vx: Math.cos(a) * v, vz: Math.sin(a) * v, vy: rnd(0.1, 0.5), drag: 1.7, spin: rnd(-1, 1) }); }
    for (let i = 0; i < n * 0.7; i++) this.after(i * 0.012, () => { const a = Math.random() * 6.28; fx.add(Math.random() < 0.55 ? fire() : puff(), x + Math.cos(a) * 0.5 * k, h + 0.3, y + Math.sin(a) * 0.5 * k, { life: rnd(1.7, 2.8), s0: 1.1 * k, s1: 2.3 * k, c0: 0xffb050, c1: 0x3b322c, a: 0.92, add: 0.12, vy: rnd(2.6, 4.2) * k, vx: Math.cos(a) * 0.25, vz: Math.sin(a) * 0.25, drag: 0.25, spin: rnd(-1, 1) }); });
    for (let i = 0; i < n * 0.9; i++) this.after(0.45 + i * 0.008, () => { const a = Math.random() * 6.28, r = Math.sqrt(Math.random()) * 1.6 * k, t = 1 - r / (1.7 * k); fx.add(Math.random() < 0.5 ? fire() : puff(), x + Math.cos(a) * r, h + (2.4 + 2.2 * Math.random() + t) * k, y + Math.sin(a) * r, { life: rnd(2.4, 4.2), s0: 1.5 * k, s1: rnd(2.8, 4) * k, c0: 0xff9a40, c1: 0x4b413a, a: 0.95, add: 0.1, vy: rnd(0.9, 1.7) * k, vx: Math.cos(a) * 1.3 * k, vz: Math.sin(a) * 1.3 * k, drag: 0.55, spin: rnd(-0.7, 0.7) }); });
  }
  private strike(w: World, e: Extract<Ev, { k: 'strike' }>) {
    const h = w.field.z(e.x, e.y); if (e.s === 'nuke' && e.step === 1) this.blast(e.x, e.y, h, 1);
    if (e.s === 'nuke' && e.step === 0) for (let i = 0; i < 40; i++) this.after(i * 0.03, () => { const a = Math.random() * 6.28; this.fx.add(puff(), e.x, h + 0.4, e.y, { life: rnd(1.2, 2.4), s0: 0.6, s1: 2, c0: 0xe8e2d8, c1: 0xb8b2a8, a: 0.7, vx: Math.cos(a) * 2, vz: Math.sin(a) * 2, vy: 0.4, drag: 1.4 }); });
    if (e.s === 'gate' && e.step === 1) { this.swirl(e.x, h, e.y, 2.6, 0x50b0ff); this.swirl(e.x2, w.field.z(e.x2, e.y2), e.y2, 2.6, 0x50b0ff); }
    if (e.s === 'veil' && e.step === 1) { this.swirl(e.x, h, e.y, 2.4, 0xff4030); this.white = 0.12; }
  }

  /** Everything that lives longer than one event. */
  private clock = 0;
  draw(w: World, me: number, k: number, dt: number, time: number, herd: Herd, domes: Domes) {
    this.clock = time; const { fx, stage } = this, f = w.field; for (const p of w.players) for (const b of w.blds[p.id + 1]) if (b.t === 'c_shield' && !b.up && !b.sell && !b.fade && b.charged! > 0 && w.powered(p) && stage.sees(b.x, b.y, DEFS.c_shield.shield! + 1) && (me < 0 || w.players[me].seen[f.cell(b.x, b.y)])) { const q = this.hits.get(`${b.x},${b.y}`), hit = q ? Math.max(0, 1 - (time - q[0]) / 0.7) : 0; domes.add(b.x, f.z(b.x, b.y) - 0.1, b.y, DEFS.c_shield.shield!, b.charged! / SHIELD, hit, q?.[1] ?? 0, q?.[2] ?? 1); }
    this.white = Math.max(0, this.white - dt * (this.white > 0.5 ? 0.55 : 1.4));
    let n = 0; for (const l of this.later) { l.t -= dt; if (l.t <= 0) l.f(); else this.later[n++] = l; } this.later.length = n;
    const lit = (x: number, y: number) => me < 0 || w.players[me].seen[f.cell(Math.min(f.n - 1, Math.max(0, x)), Math.min(f.n - 1, Math.max(0, y)))];
    // ---- shots in the air
    for (const s of w.shots) {
      const x = lerp(s.px, s.x, k), y = lerp(s.py, s.y, k), h = lerp(s.pz, s.z, k); if (!stage.sees(x, y, 8) || !lit(x, y)) continue; const wh = s.w.wh, dx = s.x - s.px, dy = s.y - s.py, dh = s.z - s.pz, fl = Math.hypot(dx, dy), c = s.o >= 0 ? TEAM[w.players[s.o].color] : WHITE;
      if (wh === 'shell' || wh === 'flak') { const q = 0.32 / Math.max(0.01, Math.hypot(fl, dh)); fx.line(x - dx * q, h - dh * q, y - dy * q, x, h, y, wh === 'shell' ? 0.075 : 0.05, 0xffdf90, 0.95); fx.now(GLOW, x, h, y, 0.5, 0.5, 0, 0xffa040, 0.55); continue; }
      if (wh === 'beam') { const q = 0.9 / Math.max(0.01, fl); fx.line(x - dx * q, h - dh * q, y - dy * q, x, h, y, 0.14, 0x60ffdc, 0.9); fx.now(GLOW, x, h, y, 0.9, 0.9, 0, 0x50ffd8, 0.7); continue; }
      if (wh === 'plasma') { fx.now(GLOW, x, h, y, 2.6, 2.6, 0, 0xff5a18, 0.9); fx.now(GLOW, x, h, y, 0.9, 0.9, 0, 0xfff0c0, 1); if (Math.random() < dt * 60) fx.add(fire(), x + rnd(-0.1, 0.1), h, y + rnd(-0.1, 0.1), { life: rnd(0.3, 0.6), s0: 0.45, s1: 0.12, c0: 0xffb050, c1: 0xc03008, add: 0.9 }); continue; }
      if (wh === 'swarm') { M.makeRotationFromEuler(E.set(Math.sin(time * 3 + s.id) * 0.25, -Math.atan2(dy, dx), 0, 'YXZ')); M.setPosition(x, h, y); herd.add('f_gnat', 0, M, c); fx.now(GLOW, x - dx / Math.max(0.01, fl) * 0.16, h + 0.04, y - dy / Math.max(0.01, fl) * 0.16, 0.45, 0.45, 0, 0x60d0ff, 0.9); if (Math.random() < dt * 14) fx.add(SMOKE + 1, x, h, y, { life: 0.6, s0: 0.05, s1: 0.2, c0: 0xd8f0ff, a: 0.35 }); continue; }
      const name = wh === 'rocket' ? 'f_rocket' : wh === 'bomb' ? 'f_bomb' : wh === 'torpedo' ? 'f_torpedo' : 'f_missile'; M.makeRotationFromEuler(E.set(0, -Math.atan2(dy, dx), wh === 'bomb' ? 0 : Math.atan2(dh, fl), 'YZX')); M.setPosition(x, wh === 'torpedo' ? SEA - 0.08 : h, y); herd.add(name, 0, M, c);
      if (wh === 'torpedo') { if (Math.random() < dt * 26) fx.add(FLAT + DUST, x, SEA + 0.03, y, { life: 0.9, s0: 0.12, s1: 0.4, c0: 0xffffff, a: 0.55 }); continue; } if (wh === 'bomb') continue;
      const big = wh === 'rocket' ? 1 : 0.42, L = Math.max(0.01, Math.hypot(fl, dh)), bx = x - dx / L * 0.5 * big, by = y - dy / L * 0.5 * big, bh = h - dh / L * 0.5 * big; fx.now(GLOW, bx - dx / L * 0.12 * big, bh - dh / L * 0.12 * big, by - dy / L * 0.12 * big, 0.85 * big, 0.85 * big, 0, 0xffa040, 0.95);
      for (let i = 0; i < 2; i++) if (Math.random() < dt * 38 * fx.density) { const q = Math.random(); fx.add(puff(), bx - dx * q, bh - dh * q, by - dy * q, { life: rnd(0.5, 1) * (0.6 + big), s0: 0.16 * big + 0.04, s1: 0.62 * big + 0.05, c0: 0xf2eee8, c1: 0xbfbab4, a: 0.62, vy: 0.12 }); }
    }
    // ---- light
    n = 0; for (const r of this.rays) { r.t += dt; const u = 1 - r.t / r.life; if (u <= 0) continue; this.rays[n++] = r; const [x, h, y, x2, h2, y2] = r.a; if (r.k === 'bolt') fx.bolt(x, h, y, x2, h2, y2, r.w, r.c, Math.min(1, u * 1.6)); else if (r.k === 'line') { const q = Math.min(1, (1 - u) * 1.3), p = Math.max(0, q - 0.55); fx.line(lerp(x, x2, p), lerp(h, h2, p), lerp(y, y2, p), lerp(x, x2, Math.max(q, 0.3)), lerp(h, h2, Math.max(q, 0.3)), lerp(y, y2, Math.max(q, 0.3)), r.w, r.c, 0.95); } else { const q = u * u; fx.line(x, h, y, x2, h2, y2, r.w * 4.2 * (0.4 + 0.6 * q), r.c, 0.5 * q); fx.line(x, h, y, x2, h2, y2, r.w * (0.3 + 0.7 * u), 0xffffff, Math.min(1, u * 1.7)); fx.now(GLOW, x2, h2, y2, r.w * 9 * u, r.w * 9 * u, 0, r.c, u); } } this.rays.length = n;
    // ---- flying pieces
    n = 0; for (const s of this.scraps) {
      s.t += dt; if (s.t > s.life) continue; this.scraps[n++] = s; s.vh -= 12 * dt; s.x += s.vx * dt; s.y += s.vy * dt; s.h += s.vh * dt; const g = f.z(s.x, s.y) + 0.05, wet = g < SEA; if (wet && s.h < SEA) { this.splash(s.x, s.y, 0.35); s.t = s.life; continue; }
      if (s.h < g) { s.h = g; if (s.vh < -2.2) { s.vh *= -0.34; s.vx *= 0.6; s.vy *= 0.6; s.wx *= 0.5; s.wy *= 0.5; } else { s.vh = 0; s.vx *= 1 - 6 * dt; s.vy *= 1 - 6 * dt; s.wx *= 1 - 8 * dt; s.wy *= 1 - 8 * dt; } } s.rx += s.wx * dt; s.ry += s.wy * dt; if (s.smoke && s.t < 0.9 && Math.random() < dt * 24) fx.add(puff(), s.x, s.h, s.y, { life: 0.8, s0: 0.14, s1: 0.5, c0: 0x3a3532, c1: 0x7a746c, a: 0.6 });
      const z = s.s * smooth(s.life, s.life - 0.5, s.t); M.makeRotationFromEuler(E.set(s.rx, s.ry, 0, 'YXZ')); M.scale(new THREE.Vector3(z, z, z)); M.setPosition(s.x, s.h, s.y); herd.add(s.name, s.part, M, s.c, 1, s.name[0] === 'f' && s.name[1] === '_' ? 0.3 : 0.75);
    } this.scraps.length = n;
    // ---- the fallen
    n = 0; for (const b of this.bodies) {
      b.age += dt; if (b.age > 4.2) continue; this.bodies[n++] = b; if (!stage.sees(b.x, b.y, 2)) continue; const fall = smooth(0.05, 0.45, b.age), sink = smooth(3, 4.2, b.age) * 0.3, zap = b.how === 'arc' && b.age < 0.35; b.h += (Math.max(f.z(b.x, b.y), SEA) - b.h) * Math.min(1, dt * 7);
      M.makeRotationFromEuler(E.set(0, -b.a, zap ? 0 : fall * 1.5, 'YXZ')); M.setPosition(b.x, b.h + 0.05 * fall - sink, b.y); model(b.t).parts.forEach((p, i) => { R.makeRotationZ(p.name === 'legL' ? 0.35 * fall : p.name === 'legR' ? -0.25 * fall : 0); R.setPosition(...p.pivot); P.multiplyMatrices(M, R); herd.add(b.t, i, P, b.c, 1, b.how === 'arc' || b.how === 'beam' || b.how === 'blast' ? 0.95 : 0.15, 0, zap && Math.random() < 0.5 ? 4 : 0); });
    } this.bodies.length = n;
    n = 0; for (const r of this.ruins) { r.age += dt; if (r.age > 0.95) continue; this.ruins[n++] = r; const q = r.age / 0.95; M.makeTranslation(r.x + rnd(-0.03, 0.03), r.h, r.y + rnd(-0.03, 0.03)); model(r.t).parts.forEach((p, i) => { if (p.name === 'door') return; R.makeTranslation(...p.pivot); P.multiplyMatrices(M, R); herd.add(r.t, i, P, r.c, 1 - q * q, 1); }); } this.ruins.length = n;
    n = 0; for (const t of this.notes) { t.t += dt; if (t.t < 1.6) this.notes[n++] = t; } this.notes.length = n;

    for (const c of w.crates) if (stage.sees(c.x, c.y, 1) && lit(c.x, c.y)) { M.makeRotationY(0.4); M.setPosition(c.x, f.z(c.x, c.y), c.y); herd.add('bonus', 0, M, WHITE); fx.now(GLOW, c.x, f.z(c.x, c.y) + 0.35, c.y, 1.6, 1.6, 0, 0xffc850, 0.35 + 0.2 * Math.sin(time * 4)); }
    for (const r of w.rads) if (stage.sees(r.x, r.y, r.r) && Math.random() < dt * 16) { const a = Math.random() * 6.28, q = Math.sqrt(Math.random()) * r.r, x = r.x + Math.cos(a) * q, y = r.y + Math.sin(a) * q; fx.add(DUST, x, f.z(x, y) + 0.1, y, { life: 1.8, s0: 0.5, s1: 1.7, c0: 0x9be04a, a: 0.3, vy: 0.35, add: 0.5 }); fx.add(FLAT + GLOW, x, f.z(x, y) + 0.05, y, { life: 1.4, s0: 2.1, c0: 0x6cd838, a: 0.2, add: 1 }); }
    for (const s of w.strikes) {
      const h = f.z(s.x, s.y), t = s.t + k; if (s.k === 'nuke') {
        const c = TEAM[w.players[s.o].color], up = t / TICKS; if (t < 70) { const H = f.z(s.sx, s.sy) + 0.4 + 4.6 * up * up; M.makeRotationZ(Math.PI / 2); M.setPosition(s.sx, H, s.sy); herd.add('f_nuke', 0, M, c); fx.now(GLOW, s.sx, H - 0.9, s.sy, 4, 4, 0, 0xffa040, 1); if (Math.random() < dt * 60) fx.add(puff(), s.sx, H - 1, s.sy, { life: 2, s0: 0.5, s1: 1.7, c0: 0xf4efe6, c1: 0xb8b2aa, a: 0.75, vy: -1, drag: 1 }); for (let i = 0; i < 2; i++) fx.add(fire(), s.sx + rnd(-0.1, 0.1), H - 0.9, s.sy + rnd(-0.1, 0.1), { life: 0.3, s0: 0.6, s1: 0.2, c0: 0xffe090, c1: 0xff5010, add: 0.9, vy: -3 }); }
        if (t > NUKE_HIT - 34) { const H = h + (NUKE_HIT - t) * 0.62; M.makeRotationZ(-Math.PI / 2); M.setPosition(s.x, H, s.y); if (t < NUKE_HIT) { herd.add('f_nuke', 0, M, c); fx.now(GLOW, s.x, H + 1, s.y, 3, 3, 0, 0xffa040, 0.9); if (Math.random() < dt * 60) fx.add(puff(), s.x, H + 1.1, s.y, { life: 1.6, s0: 0.4, s1: 1.3, c0: 0xf4efe6, a: 0.7 }); } }
        const q = 1 + 0.12 * Math.sin(time * 8); if (t < NUKE_HIT) fx.now(FLAT + RING, s.x, h + 0.08, s.y, POWER_SIZE.nuke * 2 * q, POWER_SIZE.nuke * 2 * q, 0, 0xff3020, 0.55);
      } else if (s.k === 'lance') {
        if (t < LANCE_FROM) { const u = t / LANCE_FROM; fx.now(FLAT + RING, s.x, h + 0.08, s.y, lerp(16, 5, u), lerp(16, 5, u), 0, 0x60d0ff, 0.6 * u); for (let i = 0; i < 6; i++) { const a = i * 1.047 + time * 2, r = lerp(7, 2.2, u); fx.line(s.x + Math.cos(a) * r, h, s.y + Math.sin(a) * r, s.x + Math.cos(a) * r, h + 24, s.y + Math.sin(a) * r, 0.12, 0x80dcff, 0.5 * u); } }
        else if (t < LANCE_TO) { const [x, y] = lanceAt({ ...s, t }), g = f.z(x, y), q = smooth(LANCE_FROM, LANCE_FROM + 6, t) * smooth(LANCE_TO, LANCE_TO - 10, t), j = 0.9 + 0.2 * Math.random(); fx.line(x, g - 1.6, y, x, g + 30, y, 3.4 * q * j, 0x3aa0ff, 0.65, 1, SHAFT); fx.line(x, g - 1, y, x, g + 30, y, 1.5 * q * j, 0x9ae0ff, 0.95, 1, SHAFT); fx.line(x, g - 0.6, y, x, g + 30, y, 0.6 * q, 0xffffff, 1, 1, SHAFT); fx.now(GLOW, x, g + 0.4, y, 6.5 * q * j, 6.5 * q * j, 0, 0x80d0ff, 1); fx.now(FLAT + GLOW, x, g + 0.05, y, 7 * q, 7 * q, 0, 0xffffff, 0.8); stage.shake = Math.max(stage.shake, stage.sees(x, y, 2) ? 0.32 : 0); if (Math.random() < dt * 24) { stage.flash(x, y, g + 1.2, 0x80c8ff, 70, 0.3); this.ground.stamp(2, x, y, 3.4, 0, 0.95); this.stills.burn(x, y, 2.4); } if (Math.random() < dt * 40) { const a = Math.random() * 6.28; fx.add(fire(), x + Math.cos(a) * 0.8, g + 0.2, y + Math.sin(a) * 0.8, { life: 0.8, s0: 0.6, s1: 1.4, c0: 0xffd080, c1: 0xb03008, add: 0.6, vx: Math.cos(a) * 1.8, vz: Math.sin(a) * 1.8, vy: 1.4, drag: 1.5 }); fx.add(puff(), x, g + 0.4, y, { life: 1.8, s0: 0.6, s1: 2.1, c0: 0x3a3531, c1: 0x8a8278, a: 0.55, vx: Math.cos(a), vz: Math.sin(a), vy: 1.4 }); } }
      } else if (s.k === 'drop') {
        const c = TEAM[w.players[s.o].color], [x, y, a] = planeAt(s, t), H = Math.max(0, f.z(s.x, s.y)) + 3.7; if (stage.sees(x, y, 5)) { M.makeRotationFromEuler(E.set(Math.sin(time * 0.8) * 0.04, -a, 0, 'YXZ')); M.setPosition(x, H, y); herd.add('f_plane', 0, M, c); for (const [u, v] of [[-0.12, 0.55], [-0.26, 1.02], [-0.12, -0.55], [-0.26, -1.02]]) fx.now(GLOW, x + Math.cos(a) * u - Math.sin(a) * v, H + 0.36, y + Math.sin(a) * u + Math.cos(a) * v, 0.7, 0.7, 0, 0x60c8ff, 0.8); }
        if (me < 0 || w.players[s.o].team === w.players[me].team) { const u = Math.min(1, t / 20) * smooth(DROP_AT + 30, DROP_AT, t); fx.now(FLAT + RING, s.x, h + 0.08, s.y, POWER_SIZE.drop * 2, POWER_SIZE.drop * 2, 0, 0x70ff90, 0.7 * u); }
      } else { const c = s.k === 'gate' ? 0x50b0ff : 0xff4030, u = Math.min(1, t / 24), r = POWER_SIZE[s.k]; for (const [x, y] of s.k === 'gate' ? [[s.x, s.y], [s.x2, s.y2]] : [[s.x, s.y]]) { const g = f.z(x, y); fx.now(FLAT + RING, x, g + 0.08, y, r * 2 * (1.5 - 0.5 * u), r * 2 * (1.5 - 0.5 * u), 0, c, 0.9 * u); for (let i = 0; i < 9; i++) { const a = i * 0.698 + time * 5, q = r * (1 - 0.3 * u); fx.line(x + Math.cos(a) * q, g, y + Math.sin(a) * q, x + Math.cos(a + 0.5) * q * 0.7, g + 2.4 * u, y + Math.sin(a + 0.5) * q * 0.7, 0.12, c, 0.7 * u); } fx.now(GLOW, x, g + 0.7, y, r * 2.6 * u, r * 2.6 * u, 0, c, 0.6 * u); } }
    }
  }
}
