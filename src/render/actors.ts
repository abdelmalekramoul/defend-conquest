import * as THREE from 'three';
import { clamp, dist, lerp, lerpAngle, smooth, wrap } from '../core/math.ts';
import { COLORS, DEFS, TICKS, isWall } from '../data/rules.ts';
import { SEA } from '../sim/field.ts';
import { visible } from '../sim/fight.ts';
import type { Ent } from '../sim/state.ts';
import type { World } from '../sim/world.ts';
import { type Contact, foot } from './contact.ts';
import type { Fx } from './fx.ts';
import { DUST, FIRE, FLAT, GLOW, RING, SMOKE } from './fx.ts';
import type { Ground } from './ground.ts';
import type { Herd } from './herd.ts';
import type { Stage } from './stage.ts';
import { model } from './stock.ts';

export const TEAM = COLORS.map(c => new THREE.Color(c.hex).multiplyScalar(0.82)); export const GREY = new THREE.Color(0x9a9a92);
/** What the picture remembers about a unit from one frame to the next. */
interface Anim { x: number; y: number; walk: number; roll: number; kick: number; shot: number; nx: number; nz: number; bank: number; a: number; mark: number; fume: number; swing: number; seen: number; h: number }
const M = new THREE.Matrix4(), P = new THREE.Matrix4(), R = new THREE.Matrix4(), V = new THREE.Vector3(), AX = [new THREE.Vector3(1, 0, 0), new THREE.Vector3(0, 1, 0), new THREE.Vector3(0, 0, 1)], X = new THREE.Vector3(), Y = new THREE.Vector3(), Z = new THREE.Vector3();
const tall = new Map<string, number>();
/** Height of a moving door, so that it slides just out of sight. */
const doorHeight = (t: string) => { let h = tall.get(t); if (h === undefined) { const p = model(t).parts.find(q => q.name === 'door')!; let a = 9, b = -9; for (let i = 1; i < p.pos.length; i += 3) { a = Math.min(a, p.pos[i]); b = Math.max(b, p.pos[i]); } tall.set(t, h = b - a); } return h; };
/** Widths of the marks that tracks and wheels leave. */
const RUTS: Record<string, [number, number]> = { lynx: [0.76, 0.8], bison: [0.82, 0.9], behemoth: [1.15, 1], phantom: [0.76, 0.7], helios: [0.72, 0.7], rail: [0.79, 0.8], tempest: [0.86, 0.9], demo: [0.62, 0.5], mender: [0.66, 0.55], d_hauler: [0.86, 0.9], c_hauler: [0.79, 0.55], thunder: [0.6, 0.5], falcon: [0.62, 0.45], flaktrack: [0.62, 0.6], c_mhq: [1.03, 0.7], d_mhq: [1.11, 1] };

/** Draws units and buildings between two ticks of the simulation. */
export class Actors {
  anim = new Map<number, Anim>(); private frame = 0; private tree: string;
  constructor(theme: string) { this.tree = theme === 'snow' ? 'firsnow2' : theme === 'desert' ? 'palm' : 'oak2'; }
  get(e: Ent): Anim { let a = this.anim.get(e.id); if (!a) this.anim.set(e.id, a = { x: e.x, y: e.y, walk: e.id * 0.7, roll: 0, kick: 0, shot: e.shotAt, nx: 0, nz: 0, bank: 0, a: e.a, mark: 0, fume: Math.random(), swing: 0, seen: 0, h: 0 }); return a; }
  /** Can the player see this one at all? */
  static shown(w: World, me: number, e: Ent) { if (e.prey || e.gone) return false; if (me < 0) return true; const p = w.players[me], own = e.o >= 0 && w.players[e.o].team === p.team; if (own) return true; const c = w.field.cell(e.x, e.y); if (!p.seen[c] || (e.cx === undefined && p.vis && !p.vis[c])) return false; return e.hide && e.t !== 'phantom' ? visible(w, me, e) : true; }

  draw(w: World, me: number, k: number, dt: number, time: number, stage: Stage, herd: Herd, dark: Contact, fx: Fx, ground: Ground) {
    this.frame++; const f = w.field, strong = w.players.map(p => w.powered(p)), snow = f.spec.theme;
    for (const e of w.ents) {
      if (e.gone || e.prey) continue; const b = e.cx !== undefined, x = b ? e.x : lerp(e.px, e.x, k), y = b ? e.y : lerp(e.py, e.y, k);
      if (!stage.sees(x, y, b ? 5.5 : 3.5) || !Actors.shown(w, me, e)) { const q = this.anim.get(e.id); if (q) { q.x = x; q.y = y; } continue; }
      const q = this.get(e), team = e.o >= 0 ? TEAM[w.players[e.o].color] : GREY, left = e.hp / e.max, dmg = left < 0.6 ? (DEFS[e.t].kind === 'inf' ? 0.32 : 1) * (0.14 + 0.56 * smooth(0.6, 0, left)) : 0, mode = e.veil ? 1 : e.fade || (e.t === 'phaser' && e.wait) ? 3 : 0; q.seen = this.frame;
      if (e.shotAt !== q.shot) { q.shot = e.shotAt; q.kick = 1; } q.kick = Math.max(0, q.kick - dt * 5.5);
      if (b) this.building(w, e, q, team, dmg, mode, dt, time, strong, herd, dark, fx); else this.unit(w, e, q, x, y, team, dmg, mode, k, dt, time, me, herd, dark, fx, ground, snow);
    }
    if (this.frame % 200 === 0) for (const [i] of this.anim) if (!w.byId.has(i)) this.anim.delete(i);
  }

  private lamps(name: string, m: THREE.Matrix4, fx: Fx, time: number, k: number) { for (const l of model(name).lamps) { const a = l.blink ? (Math.sin(time * 6.283 * l.blink) > 0.2 ? 1 : 0.12) : 0.8 + 0.1 * Math.sin(time * 9 + l.at[0] * 5); V.set(...l.at).applyMatrix4(m); fx.now(GLOW, V.x, V.y, V.z, l.s * 1.5, l.s * 1.5, 0, l.c, 0.5 * a * k); } }

  private building(w: World, e: Ent, q: Anim, team: THREE.Color, dmg: number, mode: number, dt: number, time: number, strong: boolean[], herd: Herd, dark: Contact, fx: Fx) {
    const d = DEFS[e.t], m = model(e.t), sea = d.role === 'yard', h = sea ? SEA : w.field.z(e.x, e.y), on = !(d.power && d.power < 0) || e.o < 0 || strong[e.o], rise = e.up ? 1 - e.up / (isWall(e.t) ? 8 : 34) : e.sell ? e.sell / 26 : 1, md = mode || (on ? 0 : 2);
    M.makeTranslation(e.x, h, e.y); if (!sea) dark.add(M, 0, 0, d.w! / 2 + (isWall(e.t) ? 0.1 : 0.4), d.h! / 2 + (isWall(e.t) ? 0.1 : 0.4), 0.62 * rise);
    if (isWall(e.t)) { // walls reach out to their neighbours
      herd.add(e.t, 0, M, team, rise, dmg, 0, md); const n = w.n;
      for (const [dx, dy, a] of [[1, 0, 0], [0, 1, 1], [-1, 0, 2], [0, -1, 3]] as const) { const o = w.byId.get(w.bld[(e.cy! + dy) * n + e.cx! + dx]); if (o && isWall(o.t) && o.o === e.o) { R.makeRotationY(-a * Math.PI / 2); P.multiplyMatrices(M, R); herd.add(e.t + '2', 0, P, team, rise, dmg, 0, md); } } return;
    }
    const p = e.o >= 0 ? w.players[e.o] : null, live = on && rise === 1;
    m.parts.forEach((part, i) => {
      if (part.name === 'body') { herd.add(e.t, i, M, team, rise, dmg, 0, md); return; }
      const v = part.pivot; let rot = 0, axis = 1, up = 0, back = 0;
      if (part.spin) { axis = part.spin[0]; if (live) q.swing += dt; rot = q.swing * part.spin[1] * (d.super && p && live ? 1 + 2.5 * ((p.sw[d.super] ?? 0) / (d.charge! * TICKS)) ** 3 : 1); }
      else if (part.name === 'turret') rot = -e.ta; else if (part.name === 'barrel') { rot = -e.ta; back = -0.1 * q.kick; }
      else if (part.name === 'crane') { const busy = p && [p.lines.bld, p.lines.def].some(l => l.q.length && !l.hold && !l.done); if (busy) q.walk += dt; rot = Math.sin(q.walk * 0.7) * 0.9 - 0.3; }
      else if (part.name === 'door') { const t = e.door ?? 0; up = smooth(0, 9, t) * smooth(46, 38, t) * doorHeight(e.t) * 0.93; }
      else if (part.name === 'pump') { axis = 2; rot = Math.sin(time * 2.1 + e.id) * 0.2; }
      R.makeRotationAxis(AX[axis], rot); R.setPosition(v[0], v[1] + up, v[2]); P.multiplyMatrices(M, R); if (back) { V.set(back, 0, 0).applyMatrix4(R.setPosition(0, 0, 0)); P.elements[12] += V.x; P.elements[14] += V.z; }
      herd.add(e.t, i, P, team, rise, dmg, 0, md);
    });
    if (rise < 1) { if (Math.random() < dt * 26) { const a = Math.random() * 6.28, r = Math.max(d.w!, d.h!) * 0.55; fx.add(DUST, e.x + Math.cos(a) * r, h + 0.15, e.y + Math.sin(a) * r, { life: 1, s0: 0.5, s1: 1.3, c0: 0xb8ab96, a: 0.5, vy: 0.4, vx: Math.cos(a) * 0.5, vz: Math.sin(a) * 0.5 }); } return; }
    if (e.fade) fx.now(GLOW, e.x, h + 0.6, e.y, d.w! * 2.4, d.w! * 2.4, 0, 0x50c0ff, 0.25 + 0.6 * Math.min(1, e.fade / e.max));
    if (live && !dmg) this.lamps(e.t, M, fx, time, 1); else if (live) this.lamps(e.t, M, fx, time * 1.7, 0.6);
    // steam and smoke from the chimneys, then smoke and fire from the damage
    q.fume += dt; if (q.fume > 0.17) {
      q.fume = 0; const den = fx.density;
      if (live) for (const s of m.puffs) if (Math.random() < 0.62 * den) fx.add(SMOKE + Math.floor(Math.random() * 3), e.x + s.at[0], h + s.at[1], e.y + s.at[2], { life: 2.4 + Math.random(), s0: 0.16 * s.s, s1: 0.85 * s.s, c0: { steam: 0xf2f4f6, smoke: 0xb9b6b0, dark: 0x4a4540 }[s.kind], c1: { steam: 0xffffff, smoke: 0xd0ccc6, dark: 0x77716a }[s.kind], a: s.kind === 'dark' ? 0.5 : 0.4, vy: 0.55, vx: 0.16, vz: -0.14, spin: 0.3 });
      const left = e.hp / e.max; if (left < 0.5) for (let i = 0; i < (d.w! * d.h! > 6 ? 2 : 1); i++) { const s = Math.sin(e.id * 7.1 + i * 3.3), c = Math.cos(e.id * 3.7 + i * 5.1), x = e.x + s * d.w! * 0.28, y = e.y + c * d.h! * 0.28, z = h + 0.55 + 0.25 * d.w! * 0.3; if (left < 0.28) { fx.add(FIRE + (Math.random() < 0.5 ? 0 : 1), x + (Math.random() - 0.5) * 0.3, z, y + (Math.random() - 0.5) * 0.3, { life: 0.55, s0: 0.5, s1: 0.22, c0: 0xffc050, c1: 0xd03808, add: 0.75, a: 0.95, vy: 1.1 }); fx.now(GLOW, x, z + 0.3, y, 2, 2, 0, 0xff7020, 0.3); } if (Math.random() < den) fx.add(SMOKE + Math.floor(Math.random() * 3), x, z + 0.3, y, { life: 2.2, s0: 0.35, s1: 1.25, c0: 0x2a2725, c1: 0x55504a, a: 0.6, vy: 0.85, vx: 0.2, vz: -0.17, spin: 0.4 }); }
    }
  }

  private unit(w: World, e: Ent, q: Anim, x: number, y: number, team: THREE.Color, dmg: number, mode: number, k: number, dt: number, time: number, me: number, herd: Herd, dark: Contact, fx: Fx, ground: Ground, theme: string) {
    const d = DEFS[e.t], f = w.field, sea = d.kind === 'sea' && !(d.hover && f.z(x, y) > SEA + 0.02), air = !!d.fly, z = lerp(e.pz, e.z, k), a = lerpAngle(e.pa, e.a, k), ta = lerpAngle(e.pta, e.ta, k), step = Math.min(0.5, dist(x, y, q.x, q.y)); let h = sea ? SEA : f.z(x, y) + z;
    const own = me < 0 || (e.o >= 0 && w.players[e.o].team === w.players[me].team), veiled = !!e.hide;
    if (e.t === 'phantom' && veiled && !own && !visible(w, me, e)) { M.makeRotationY(e.id); M.setPosition(x, h, y); herd.add(this.tree, 0, M, team); return; }
    if ((e.t === 'phantom' || e.t === 'spy') && veiled && !mode) mode = 3; const by = d.kind === 'inf';
    // which way is up: vehicles lean with the ground, jets lean into the turn, ships roll in the waves
    let nx = 0, nz = 0; if (!by && !sea && z < 0.4) { const r = 0.32; nx = -(f.z(x + r, y) - f.z(x - r, y)) / (2 * r); nz = -(f.z(x, y + r) - f.z(x, y - r)) / (2 * r); } if (sea) { nx = Math.sin(time * 1.1 + e.id) * 0.02; nz = Math.cos(time * 0.9 + e.id) * 0.02; h += Math.sin(time * 1.3 + e.id) * 0.02 - (e.t === 'sub' ? (veiled ? 0.3 : 0.12) : 0); }
    if ((e.t === 'wasp' || e.t === 'vulture') && z > 0.4 && dt > 0) { const v = Math.min(0.2, step / dt * 0.055); nx = Math.cos(a) * v; nz = Math.sin(a) * v; }
    const g = Math.min(1, dt * 9); q.nx += (nx - q.nx) * g; q.nz += (nz - q.nz) * g; const wa = clamp(wrap(a - q.a) / Math.max(dt, 0.001), -3, 3); q.a = a; q.bank += ((air && !by ? wa * (e.t === 'airship' ? 0.12 : 0.34) : 0) - q.bank) * Math.min(1, dt * 5);
    Y.set(q.nx, 1, q.nz).normalize(); X.set(Math.cos(a), 0, Math.sin(a)); X.addScaledVector(Y, -X.dot(Y)).normalize(); Z.crossVectors(X, Y); if (q.bank) { Y.addScaledVector(Z, q.bank).normalize(); Z.crossVectors(X, Y); }
    if (air && z > 0.4) { h += Math.sin(time * 1.7 + e.id) * (e.t === 'airship' ? 0.05 : 0.04); } q.h = h;
    if (by) { q.walk += step * (e.t === 'hound' ? 7.5 : 10.5); if (z < 0.4 && step > 0.0004) h += Math.abs(Math.cos(q.walk)) * 0.022; }
    if (e.dug) { M.makeRotationY(-a); M.setPosition(x, h, y); herd.add('f_bags', 0, M, team); h -= 0.07; }
    M.makeBasis(X, Y, Z); if (q.kick && !by && d.gun && !sea) { h += 0; x -= Math.cos(ta) * 0.035 * q.kick; y -= Math.sin(ta) * 0.035 * q.kick; } M.setPosition(x, h, y); if (!sea && z < 0.4) { if (by) dark.add(M, 0, 0, 0.17, 0.17, 0.6); else { const u = foot(e.t); dark.add(M, u[0], u[1], u[2] + 0.13, u[3] + 0.13, 0.8); } }
    if (step < 0.4) q.roll += step * 8.5 * (e.v < 0 ? -1 : 1); if (q.roll > 1000) q.roll -= 1000;
    if (e.chute && z > 0.12) { M.setPosition(x, h, y); herd.add('f_chute', 0, M, team); }
    const m = model(e.t), sw = by && step > 0.0004 && z < 0.4 ? Math.sin(q.walk) * 0.62 : 0;
    m.parts.forEach((part, i) => {
      if (part.name === 'body') { herd.add(e.t, i, M, team, 1, dmg, q.roll, mode); return; }
      const v = part.pivot, n = part.name; let ry = 0, rz = 0, dx = 0, dy = 0, dz = 0;
      if (n === 'turret') ry = -(ta - a); else if (n === 'barrel') { ry = -(ta - a); dx = -0.13 * q.kick * q.kick; }
      else if (n === 'rocket') { if (e.cool > (e.t === 'dread' ? 60 : 50) || w.tick - e.shotAt < 6) return; ry = -(ta - a) * (d.turret ? 1 : 0); }
      else if (n === 'legL' || n === 'legR') { const s = n === 'legL' ? 1 : -1; if (e.t === 'ripper') ry = Math.sin(q.walk) * 0.28 * s; else rz = z > 0.4 ? -0.45 - 0.12 * s : sw * s; }
      else if (n === 'load') { const b = e.bales ?? 0; if (!b) return; dy = -0.2 * (1 - b / 28); }
      if (part.spin) R.makeRotationAxis(AX[part.spin[0]], time * part.spin[1]); else if (rz) R.makeRotationZ(rz); else R.makeRotationY(ry);
      if (dx) { V.set(dx, 0, 0).applyMatrix4(R); dx = V.x; dz = V.z; } R.setPosition(v[0] + dx, v[1] + dy, v[2] + dz); P.multiplyMatrices(M, R); herd.add(e.t, i, P, team, 1, dmg, q.roll, mode);
    });
    if (e.t === 'ripper') q.walk += step * 14; if (m.lamps.length && !(veiled && !own)) this.lamps(e.t, M, fx, time, e.t === 'thunder' ? 1 : 0.8);

    // ---- what they leave behind
    const den = fx.density; q.mark += step; q.fume += dt;
    if (d.kind === 'veh' && z < 0.1 && !e.leave) {
      const c = f.cell(x, y), rut = RUTS[e.t]; if (rut && q.mark > 0.2 && !f.pave[c]) { ground.stamp(1, x, y, rut[0], a, rut[1] * 0.8, 0.42); q.mark = 0; }
      if (step > 0.002 && q.fume > 0.13) { q.fume = 0; if (Math.random() < den * 0.7 && !f.pave[c]) { const s = theme === 'snow' ? 0xe8eef4 : theme === 'desert' ? 0xd8ab74 : f.track[Math.floor(y) * (f.n + 1) + Math.floor(x)] > 0.4 || f.ore[c] ? 0xb09878 : 0x8c8a66; fx.add(DUST, x - Math.cos(a) * d.r!, h + 0.08, y - Math.sin(a) * d.r!, { life: 0.8, s0: 0.22, s1: 0.75, c0: s, a: 0.34, vy: 0.25, vx: -Math.cos(a) * 0.3, vz: -Math.sin(a) * 0.3 }); } }
    }
    if (sea && step > 0.002 && q.mark > 0.16 && !(veiled && !own)) { q.mark = 0; for (const s of [1, -1]) fx.add(FLAT + DUST, x + Math.cos(a) * d.r! * 0.6 - Math.sin(a) * 0.2 * s, SEA + 0.03, y + Math.sin(a) * d.r! * 0.6 + Math.cos(a) * 0.2 * s, { life: 1.9, s0: 0.3, s1: 0.85, c0: 0xe8f6ff, a: veiled ? 0.18 : 0.5, vx: -Math.sin(a) * 0.35 * s, vz: Math.cos(a) * 0.35 * s }); }
    if (e.t === 'skyranger' && z > 0.1 && q.fume > 0.05) { q.fume = 0; fx.add(FIRE, x - Math.cos(a) * 0.11, h + 0.14, y - Math.sin(a) * 0.11, { life: 0.22, s0: 0.17, s1: 0.05, c0: 0xffd080, c1: 0xff5010, add: 0.95, vy: -1.6 }); if (Math.random() < 0.4 * den) fx.add(SMOKE, x - Math.cos(a) * 0.12, h, y - Math.sin(a) * 0.12, { life: 0.7, s0: 0.1, s1: 0.35, c0: 0xd8d8d8, a: 0.28, vy: -0.7 }); }
    if (e.slave) { const t = w.byId.get(e.slave); if (t && dist(t.x, t.y, x, y) < 40) { const th = f.z(t.x, t.y) + t.z + 0.75; fx.now(FLAT + RING, t.x, f.z(t.x, t.y) + 0.06, t.y, 1.25, 1.25, 0, 0xb060ff, 0.6 + 0.2 * Math.sin(time * 5)); fx.now(GLOW, t.x, th, t.y, 0.9, 0.9, 0, 0xb060ff, 0.5); fx.line(x, h + 0.6, y, t.x, th, t.y, 0.05, 0xa060ff, 0.22 + 0.1 * Math.sin(time * 7)); } }
    if (e.fade) { const s = Math.min(1, e.fade / e.max); fx.now(GLOW, x, h + 0.25, y, 1.6 + s, 1.6 + s, 0, 0x50c0ff, 0.35 + 0.5 * s); }
    if (e.t === 'kestrel' && z > 0.3) { fx.now(GLOW, x - Math.cos(a) * 0.68, h + 0.2, y - Math.sin(a) * 0.68, 0.7, 0.7, 0, 0xff9a40, 0.85); if (q.mark > 0.3) { q.mark = 0; for (const s of [1, -1]) fx.add(SMOKE + 1, x - Math.cos(a) * 0.4 - Math.sin(a) * 0.68 * s, h + 0.2, y - Math.sin(a) * 0.4 + Math.cos(a) * 0.68 * s, { life: 0.9, s0: 0.07, s1: 0.2, c0: 0xffffff, a: 0.3 }); } }
    const left = e.hp / e.max; if (left < 0.42 && !by && !(veiled && !own) && Math.random() < dt * 9 * den) fx.add(SMOKE + Math.floor(Math.random() * 3), x + (Math.random() - 0.5) * 0.3, h + 0.35 + (e.t === 'airship' ? 0.8 : 0), y + (Math.random() - 0.5) * 0.3, { life: 1.3, s0: 0.2, s1: 0.75, c0: left < 0.2 ? 0x1c1a19 : 0x55524e, c1: 0x6a6660, a: 0.55, vy: 0.9, vx: 0.15, vz: -0.12, spin: 0.5 });
    if (left < 0.2 && !by && Math.random() < dt * 8) fx.add(FIRE, x + (Math.random() - 0.5) * 0.25, h + 0.35, y + (Math.random() - 0.5) * 0.25, { life: 0.4, s0: 0.3, s1: 0.1, c0: 0xffc050, c1: 0xd04010, add: 0.8, vy: 0.9 });
    if (e.drone && Math.random() < dt * 14) fx.bolt(x + (Math.random() - 0.5) * 0.4, h + 0.3, y + (Math.random() - 0.5) * 0.4, x + (Math.random() - 0.5) * 0.7, h + 0.5, y + (Math.random() - 0.5) * 0.7, 0.02, 0xffa040, 0.9, 0.05);
    if (e.st === 1 && Math.random() < dt * 9) fx.add(DUST, x + Math.cos(a) * 0.7, h + 0.1, y + Math.sin(a) * 0.7, { life: 0.7, s0: 0.2, s1: 0.6, c0: 0xc9a050, a: 0.45, vy: 0.5 });
    q.x = lerp(e.px, e.x, k); q.y = lerp(e.py, e.y, k);
  }
}
