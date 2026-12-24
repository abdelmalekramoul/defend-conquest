import { DEFS, TICKS, type PowerId } from '../data/rules.ts';
import { dist } from '../core/math.ts';
import type { Player } from './state.ts';
import { halt } from './units.ts';
import type { World } from './world.ts';

export const chargeTicks = (k: PowerId) => (k === 'nuke' || k === 'lance' ? 480 : 240) * TICKS;
/** The building that gives this power. */
const source = (w: World, p: Player, k: PowerId) => w.blds[p.id + 1].find(q => (DEFS[q.t].super === k || DEFS[q.t].aid === k) && !q.up && !q.sell);
/** Who jumps out of the plane. */
const PARAS = { coalition: ['ranger', 'ranger', 'ranger', 'medic', 'ranger', 'ranger', 'ranger'], dominion: ['trooper', 'trooper', 'trooper', 'pyro', 'trooper', 'trooper', 'flaktrooper', 'trooper', 'trooper'] };
/** How far each superweapon reaches around its point, in cells. */
export const POWER_SIZE: Record<PowerId, number> = { nuke: 6.5, lance: 3.6, gate: 2.3, veil: 2.3, drop: 2.6 };

export function tickPowers(w: World, p: Player) {
  if (w.tick % 40 === 0 && !p.swarm) for (const b of w.blds[p.id + 1]) if (DEFS[b.t].aid && !b.up) p.sw[DEFS[b.t].aid!] ??= 0;
  for (const k of Object.keys(p.sw) as PowerId[]) {
    const b = source(w, p, k); if (!b) { delete p.sw[k]; continue; }
    const full = chargeTicks(k); if (p.sw[k]! >= full || !w.powered(p)) continue;
    if (++p.sw[k]! >= full) w.say(p.id, `ready_${k}`);
  }
}
export const isReady = (p: Player, k: PowerId) => (p.sw[k] ?? 0) >= chargeTicks(k);

/** Fires a superweapon. The phase gate needs a second point: where to send the vehicles. */
export function launch(w: World, p: Player, k: PowerId, x: number, y: number, x2 = x, y2 = y): boolean {
  if (!isReady(p, k)) return false;
  const b = source(w, p, k); if (!b) return false; p.sw[k] = 0;
  w.strikes.push({ k, o: p.id, x, y, x2, y2, t: 0, sx: b.x, sy: b.y }); w.ev.push({ k: 'strike', s: k, o: p.id, x: b.x, y: b.y, x2: x, y2: y, step: 0 }); b.busy = 80;
  for (const q of w.players) if (q.human) w.say(q.id, `launch_${k}`, q.team === p.team || k === 'gate' || k === 'veil' || k === 'drop' ? undefined : x, y);
  return true;
}

/** Where the beam of the orbital lance touches the ground after t ticks. */
export const lanceAt = (s: { x: number; y: number; t: number }) => { const a = s.t * 0.075, r = 2.3 * Math.min(1, Math.max(0, s.t - 44) / 60); return [s.x + Math.cos(a) * r, s.y + Math.sin(a) * r]; };
export const LANCE_FROM = 44, LANCE_TO = 170, NUKE_HIT = 130, DROP_AT = 100;
/** Where the transport plane is after t ticks, and where it flies to. */
export const planeAt = (s: { x: number; y: number; sx: number; sy: number }, t: number) => { const a = Math.atan2(s.y - s.sy, s.x - s.sx || 0.01), q = (t - DROP_AT) * 0.3; return [s.x + Math.cos(a) * q, s.y + Math.sin(a) * q, a]; };

export function tickStrikes(w: World) {
  let k = 0;
  for (const s of w.strikes) {
    s.t++; let live = true;
    if (s.k === 'nuke') {
      if (s.t === NUKE_HIT) { w.ev.push({ k: 'strike', s: 'nuke', o: s.o, x: s.x, y: s.y, x2: s.x, y2: s.y, step: 1 }); w.wave(s.x, s.y, POWER_SIZE.nuke, 1250, 'blast', undefined, s.o, true); w.rads.push({ x: s.x, y: s.y, r: 4.6, t: 22 * TICKS }); }
      live = s.t < NUKE_HIT + 4;
    } else if (s.k === 'lance') {
      if (s.t >= LANCE_FROM) { const [x, y] = lanceAt(s); w.wave(x, y, 1.7, 26, 'blast', undefined, s.o, true); }
      live = s.t < LANCE_TO;
    } else if (s.k === 'drop') {
      const l = PARAS[w.players[s.o].side], i = Math.round((s.t - DROP_AT) / 3 + l.length / 2);
      if (s.t % 3 === DROP_AT % 3 && i >= 0 && i < l.length) { const [x, y, a] = planeAt(s, s.t), side = i % 2 ? 0.5 : -0.5, X = Math.min(w.n - 1, Math.max(1, x - Math.sin(a) * side)), Y = Math.min(w.n - 1, Math.max(1, y + Math.cos(a) * side)), c = w.paths.nearest(X, Y, w.areaL, w.areaL[w.field.cell(X, Y)] || w.mainArea()); if (c >= 0) { const here = w.field.cell(X, Y) === c, e = w.spawn(l[i], s.o, here ? X : (c % w.n) + 0.5, here ? Y : Math.floor(c / w.n) + 0.5, a); e.z = e.pz = 3.4; e.chute = true; if (w.players[s.o].elite?.inf) e.vet = 1; } }
      live = s.t < DROP_AT * 2;
    } else if (s.k === 'gate') {
      if (s.t === 1) s.ids = w.units[s.o + 1].filter(u => DEFS[u.t].kind === 'veh' && !u.prey && !u.leave && dist(u.x, u.y, s.x, s.y) < POWER_SIZE.gate).map(u => u.id);
      if (s.t === 26) {
        const taken = new Uint8Array(w.n * w.n);
        for (const id of s.ids ?? []) { const u = w.byId.get(id); if (!u) continue; const c = w.paths.nearest(s.x2 + u.x - s.x, s.y2 + u.y - s.y, w.areaL, w.areaL[w.field.cell(s.x2, s.y2)] || w.mainArea(), taken); if (c < 0) continue; taken[c] = 1; u.x = u.px = u.hx = (c % w.n) + 0.5; u.y = u.py = u.hy = Math.floor(c / w.n) + 0.5; halt(u); u.ord = { k: 'guard' }; u.next = []; }
        w.ev.push({ k: 'strike', s: 'gate', o: s.o, x: s.x, y: s.y, x2: s.x2, y2: s.y2, step: 1 });
      }
      live = s.t < 40;
    } else {
      if (s.t === 12) { for (const l of [w.units[s.o + 1], w.blds[s.o + 1]]) for (const e of l) if (DEFS[e.t].kind !== 'inf' && dist(e.x, e.y, s.x, s.y) < POWER_SIZE.veil + (e.cx !== undefined ? 0.6 : 0)) e.veil = 28 * TICKS; w.ev.push({ k: 'strike', s: 'veil', o: s.o, x: s.x, y: s.y, x2: s.x, y2: s.y, step: 1 }); }
      live = s.t < 20;
    }
    if (live) w.strikes[k++] = s;
  }
  w.strikes.length = k;
  // timed charges of the heroes
  if (w.fuses.length) w.fuses = w.fuses.filter(f => { if (w.tick < f.at) return true; const b = w.byId.get(f.id); if (b && b.o !== f.o) { b.veil = 0; w.kill(b, w.byId.get(f.src), f.o); } return false; });
  if (w.rads.length && w.tick % 10 === 0) { for (const r of w.rads) { r.t -= 10; w.near(r.x, r.y, r.r, e => w.hurt(e, DEFS[e.t].kind === 'inf' ? 11 : 7, 'blast', undefined, -1)); } w.rads = w.rads.filter(r => r.t > 0); }
}
