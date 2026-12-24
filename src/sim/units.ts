import { DEFS, TICKS, bulk, isHauler, isWall, type Def } from '../data/rules.ts';
import { clamp, dist, turnTo, wrap } from '../core/math.ts';
import type { Ent, Order } from './state.ts';
import { acquire, aim, fire, flying, groundGun, reach, visible, weaponFor } from './fight.ts';
import { capture, haul, infiltrate, JET_PADS } from './base.ts';
import { gapTo, type World } from './world.ts';

// ---------------------------------------------------------------- finding the way
/** Sends a unit somewhere. The way itself is worked out a little later, when it is its turn. */
export function go(w: World, e: Ent, x: number, y: number) {
  e.gx = x; e.gy = y; e.stuck = 0; e.near = undefined;
  if (DEFS[e.t].fly) { e.path = [x, y]; e.pi = 0; return; }
  if (e.t === 'phaser' && leap(w, e, x, y)) return;
  if (!e.ask) { e.ask = true; if (e.o >= 0 && w.players[e.o].human) w.asks.unshift(e.id); else w.asks.push(e.id); }
}
/** Phase troopers do not walk: they are there at once, but need a moment to become solid again. */
function leap(w: World, e: Ent, x: number, y: number): boolean {
  const far = dist(e.x, e.y, x, y); if (e.leave || far < 2.4 || (e.wait ?? 0) > 0 || (far > 11 && w.players[e.o]?.brain)) return false;
  const X = clamp(x, 0.5, w.n - 0.5), Y = clamp(y, 0.5, w.n - 0.5), c = w.paths.nearest(X, Y, w.areaL, w.areaL[w.field.cell(X, Y)] || w.mainArea(), w.crowd); if (c < 0) return false;
  w.ev.push({ k: 'fx', f: 'phase', x: e.x, y: e.y }); if (w.field.cell(X, Y) === c) { e.x = X; e.y = Y; } else { e.x = (c % w.n) + 0.5; e.y = Math.floor(c / w.n) + 0.5; }
  e.px = e.x; e.py = e.y; e.wait = Math.round(Math.min(60, 8 + far * 1.7)); halt(e); e.v = 0; w.ev.push({ k: 'fx', f: 'phase', x: e.x, y: e.y }); return true;
}
export function halt(e: Ent) { e.path = []; e.pi = 0; e.gx = e.x; e.gy = e.y; e.ask = false; }
const moving = (e: Ent) => e.ask || e.pi < e.path.length;

export function solvePaths(w: World) {
  w.paths.spent = 0;
  while (w.asks.length && w.paths.spent < 11000) { const e = w.byId.get(w.asks.shift()!); if (e?.ask) { e.ask = false; e.asked = w.tick; route(w, e); } }
}
function route(w: World, e: Ent) {
  const [pass, area] = w.realm(DEFS[e.t]), n = w.n;
  let s = w.field.cell(e.x, e.y), id = area[s];
  if (!id) { for (let r = 1; r < 6 && !id; r++) for (let j = -r; j <= r && !id; j++) for (let i = -r; i <= r; i++) { const c = s + j * n + i; if (area[c]) { id = area[c]; s = c; break; } } if (!id) return; }
  const X = clamp(e.gx, 0.5, n - 0.5), Y = clamp(e.gy, 0.5, n - 0.5); let t = w.field.cell(X, Y); const same = area[t] === id;
  if (!same) t = w.paths.nearest(X, Y, area, id); if (t < 0) return;
  e.path = w.paths.find(s, t, pass, w.toll, w.crowd, Math.min(0.36, DEFS[e.t].r!)); e.pi = 0;
  if (same) { if (e.path.length) { e.path[e.path.length - 2] = X; e.path[e.path.length - 1] = Y; } else e.path = [X, Y]; }
}
/** Gives everybody in a group a place of their own around a point. */
export function spread(w: World, list: Ent[], x: number, y: number): [number, number][] {
  const out: [number, number][] = [], n = w.n, taken = new Set<number>();
  const order = list.map((e, i) => ({ e, i })).sort((a, b) => dist(a.e.x, a.e.y, x, y) - dist(b.e.x, b.e.y, x, y));
  let air = 0;
  for (const { e, i } of order) {
    const d = DEFS[e.t];
    if (d.fly) { const r = Math.sqrt(air) * (d.r! > 0.8 ? 1.9 : 0.8), a = air++ * 2.4; out[i] = [x + Math.cos(a) * r, y + Math.sin(a) * r]; continue; }
    const area = w.realm(d)[1], id = area[w.field.cell(e.x, e.y)] || (d.hover ? w.mainG : d.kind === 'sea' ? w.mainS : w.mainArea()), small = d.kind === 'inf', gap = d.r! > 0.4 ? 1 : 0;
    let done = false;
    const c0 = area[w.field.cell(clamp(x, 0, n - 1), clamp(y, 0, n - 1))] === id ? w.field.cell(x, y) : w.paths.nearest(x, y, area, id), X = c0 % n, Y = Math.floor(c0 / n);
    for (let r = 0; r < 14 && !done; r++) {
      let best = -1, bd = 1e9;
      for (let j = -r; j <= r; j++) for (let k = -r; k <= r; k += Math.abs(j) === r ? 1 : 2 * r || 1) {
        const a = X + k, b = Y + j, c = b * n + a; if (a < 0 || b < 0 || a >= n || b >= n || area[c] !== id || w.toll[c]) continue;
        const free = small ? !taken.has(c * 4) && !taken.has(c * 4 + 1 + ((i * 7) % 3)) : ![0, 1, 2, 3].some(s => taken.has(c * 4 + s)) && (!gap || ![1, -1, n, -n].some(q => taken.has((c + q) * 4)));
        if (!free) continue; const q = dist(a + 0.5, b + 0.5, x, y) + 0.25 * dist(a + 0.5, b + 0.5, e.x, e.y); if (q < bd) { bd = q; best = c; }
      }
      if (best >= 0) {
        done = true; const cx = (best % n) + 0.5, cy = Math.floor(best / n) + 0.5;
        if (small) { let s = 1; while (s < 4 && taken.has(best * 4 + s)) s++; taken.add(best * 4 + s); if (s === 3) taken.add(best * 4); out[i] = [cx + [0, -0.24, 0.24, 0][s], cy + [0, -0.2, -0.2, 0.26][s]]; } else { taken.add(best * 4); out[i] = [cx, cy]; }
      }
    }
    if (!done) out[i] = [x, y];
  }
  return out;
}

/** Drives along the path. True when there is nothing left to drive. */
export function drive(w: World, e: Ent, d: Def): boolean {
  if (e.pi >= e.path.length) { e.v = 0; return !e.ask; }
  const tx = e.path[e.pi], ty = e.path[e.pi + 1], dx = tx - e.x, dy = ty - e.y, dd = Math.sqrt(dx * dx + dy * dy), last = e.pi + 2 >= e.path.length, top = (d.speed! / TICKS) * (e.vet ? 1.15 : 1) * (e.drone ? 0.6 : 1);
  if (last ? dd < Math.max(0.07, e.v * 0.8) : dd < 0.42) { e.pi += 2; e.near = undefined; if (last) { e.v = 0; return true; } return false; }
  const want = Math.atan2(dy, dx), turn = d.turn! / TICKS, soft = d.kind === 'inf'; e.a = turnTo(e.a, want, turn);
  const off = Math.abs(wrap(want - e.a)); let goal = soft ? top : off > 0.9 ? (d.kind === 'sea' || d.kind === 'air' ? top * 0.35 : 0) : top * Math.cos(off);
  if (last && !soft) goal = Math.min(goal, 0.02 + dd * 0.22);
  // pushed back or around in circles by others: not closer to the corner of the way than a moment ago. A corner that is near then counts as reached
  if ((w.tick + e.id) % 16 === 0) { const was = e.near; e.near = dd; if (was !== undefined && goal > top * 0.5 && dd > was - top * 4) { if (!last && dd < 1.5) { e.pi += 2; e.near = undefined; return false; } e.stuck += 12; } }
  const push = d.kind === 'air' || d.kind === 'sea' ? 0.05 : 0.14; e.v += clamp(goal - e.v, -top * 0.3, top * push + (soft ? top : 0));
  const ox = e.x, oy = e.y, m = soft ? want : e.a; w.shift(e, Math.cos(m) * e.v, Math.sin(m) * e.v);
  // when the way is blocked look for another one, and near the goal be happy with what there is
  const went = dist(e.x, e.y, ox, oy);
  if (goal > 0 && went < top * 0.3) e.stuck++; else if (e.stuck > 0 && went > top * 0.7) e.stuck -= 0.5;
  if (e.stuck > 14 && dist(e.x, e.y, e.gx, e.gy) < (d.fly ? 4 : 1.7)) { halt(e); e.v = 0; return true; }
  if (e.stuck > 24 && !d.fly) { if (e.stuck > 90) { halt(e); e.v = 0; return true; } if (w.tick - e.asked > 26) { const s = e.stuck; go(w, e, e.gx, e.gy); e.stuck = s + 6; } }
  return false;
}

// ---------------------------------------------------------------- orders
export function setOrder(w: World, e: Ent, o: Order, add = false) {
  if (e.prey) return;
  if (add && e.ord.k !== 'guard') { if (e.next.length < 20) e.next.push(o); return; }
  e.next = []; begin(w, e, o);
}
function begin(w: World, e: Ent, o: Order) {
  if (e.dug && o.k !== 'attack' && o.k !== 'shell' && o.k !== 'guard') e.dug = false;
  if (o.k === 'guard' && e.st !== undefined) e.st = 0;
  e.ord = o; e.tgt = 0; e.stuck = 0;
  if (o.k === 'move' || o.k === 'hunt') go(w, e, o.x, o.y); else if (!e.leave) halt(e);
  if (o.k === 'mine') { e.st = (e.bales ?? 0) > 0 && o.x === undefined ? 2 : 0; }
}
function finish(w: World, e: Ent) { const n = e.next.shift(); if (n) begin(w, e, n); else { e.ord = { k: 'guard' }; e.tgt = 0; e.hx = e.x; e.hy = e.y; if (!e.leave) halt(e); } }

/** Goes near enough and shoots. False when this target makes no sense any more. */
function engage(w: World, e: Ent, d: Def, t: Ent, leash: number): boolean {
  const g = weaponFor(e, t); if (!g || !visible(w, e.o, t) || t.prey) return false;
  const dd = gapTo(e.x, e.y, t), r = reach(g, t), min = g.min ?? 0;
  if (dd <= r && dd >= min) {
    if (moving(e)) halt(e); e.v *= d.kind === 'air' || d.kind === 'sea' ? 0.9 : 0.5;
    if (g.wh === 'drone' && DEFS[t.t].kind !== 'inf') { if (!t.drone) { e.prey = t.id; t.drone = e.id; w.ev.push({ k: 'fx', f: 'bite', x: t.x, y: t.y }); return true; } return false; }
    if (aim(e, d, t.x, t.y)) fire(w, e, g, t, t.x, t.y);
    return true;
  }
  if (e.dug || leash <= 0) return false;
  if (dist(t.x, t.y, e.hx, e.hy) > leash) return false;
  if (d.turret) aim(e, d, t.x, t.y);
  if (dd < min) { if (!moving(e)) { const a = Math.atan2(e.y - t.y, e.x - t.x); go(w, e, e.x + Math.cos(a) * (min + 1.5 - dd), e.y + Math.sin(a) * (min + 1.5 - dd)); } }
  else if (e.t === 'phaser' && !moving(e) && dd > 2) { const a = Math.atan2(e.y - t.y, e.x - t.x), s = r * 0.7 + (t.cx !== undefined ? DEFS[t.t].w! / 2 : 0); go(w, e, t.x + Math.cos(a) * s, t.y + Math.sin(a) * s); }
  else if (!moving(e) || (dist(e.gx, e.gy, t.x, t.y) > (t.cx !== undefined ? 3 : 1.6) && w.tick - e.asked > 12)) go(w, e, t.x, t.y);
  drive(w, e, d); return true;
}
/** Shoots at whatever is in reach, without changing where the unit goes. */
function snipe(w: World, e: Ent, d: Def) {
  if (!d.turret || !d.gun) return;
  let t = e.tgt ? w.byId.get(e.tgt) : undefined;
  if (!t || gapTo(e.x, e.y, t) > reach(weaponFor(e, t) ?? d.gun, t)) { t = undefined; e.tgt = 0; if ((w.tick + e.id) % 7 === 0) { t = acquire(w, e, 0) ?? undefined; e.tgt = t?.id ?? 0; } }
  const g = t && weaponFor(e, t); if (t && g) { if (aim(e, d, t.x, t.y)) fire(w, e, g, t, t.x, t.y); } else e.ta = turnTo(e.ta, e.a, 3 / TICKS);
}

export function tickUnit(w: World, e: Ent) {
  const d = DEFS[e.t], o = e.ord;
  if (e.chute) { e.z = Math.max(0, e.z - 0.05); if (!e.z) { e.chute = false; e.hx = e.x; e.hy = e.y; } return; }
  if (e.fade) { if (w.tick - e.fadeAt! > 9) e.fade = 0; else { e.v = 0; return; } }
  if (e.veil) e.veil--; if (e.cool > 0) e.cool--; if (e.cool2 > 0) e.cool2--;
  if (e.hp < e.max && w.tick % 20 === e.id % 20) { let h = (d.heals ?? 0) + (e.vet === 2 ? e.max * 0.01 : 0); if (d.heals && d.kind === 'veh' && e.hp > e.max / 2) h = e.vet === 2 ? h : 0; if (d.kind === 'inf' && e.o >= 0 && w.players[e.o].count.n_clinic) h += 3; e.hp = Math.min(e.max, e.hp + h); }
  if (e.prey) { ride(w, e); return; }
  if (e.drone && !w.byId.has(e.drone)) e.drone = 0;
  if (d.id === 'kestrel') { tickJet(w, e, d); return; }
  if (d.fly && !e.leave) e.z += clamp(d.fly - e.z, -0.06, d.id === 'airship' ? 0.035 : 0.07);
  if (e.leave) { // out of the building, straight through its door
    const [x, y] = e.leave, dd = dist(e.x, e.y, x, y), s = Math.min(dd, d.speed! / TICKS); e.a = turnTo(e.a, Math.atan2(y - e.y, x - e.x), 0.4); if (d.turret) e.ta = e.a; e.v = s;
    if (dd < 0.08) { e.leave = undefined; e.v = 0; } else { e.x += (x - e.x) / dd * s; e.y += (y - e.y) / dd * s; } return;
  }
  // hidden: a Phantom that stands still, a submarine that keeps quiet
  if (d.id === 'phantom' || d.id === 'sub' || d.id === 'spy') {
    e.hide = w.tick - e.shotAt > 50 && w.tick - e.hitAt > 40 && (d.id !== 'phantom' || e.still > 24);
    if (e.hide && w.tick % 10 === e.id % 10) for (const q of w.players) if (w.foes(q.id, e.o)) for (const u of w.units[q.id + 1]) if (dist(u.x, u.y, e.x, e.y) < (u.t === 'destroyer' && d.id === 'sub' ? 7 : u.t === 'hound' ? 5 : d.id === 'spy' ? 0.9 : 2.4)) { e.spotted = w.tick; break; }
  }
  if (e.t === 'phaser' && e.wait) { e.wait--; e.v = 0; settle(e); return; }
  if (d.mends && w.tick % 10 === e.id % 10) mend(w, e, d);
  if (isHauler(e.t) && (o.k === 'mine' || o.k === 'dock')) { snipe(w, e, d); haul(w, e, d); settle(e); return; }
  switch (o.k) {
    case 'move': snipe(w, e, d); if (drive(w, e, d)) finish(w, e); break;
    case 'hunt': {
      let t = e.tgt ? w.byId.get(e.tgt) : undefined;
      if ((w.tick + e.id) % (t ? 24 : 6) === 0) { const s = acquire(w, e, d.gun?.noGround ? 3 : Math.max(1.5, d.sight - (d.gun?.range ?? 9) + 1)); if (s && s.id !== e.tgt) { t = s; e.tgt = s.id; e.hx = e.x; e.hy = e.y; } }
      if (t && engage(w, e, d, t, 14)) break;
      if (e.tgt) { e.tgt = 0; go(w, e, o.x, o.y); }
      if (!moving(e) && dist(e.x, e.y, e.gx, e.gy) > 2) go(w, e, o.x, o.y);
      if (d.turret) e.ta = turnTo(e.ta, e.a, 3 / TICKS);
      if (drive(w, e, d)) finish(w, e); break;
    }
    case 'attack': { const t = w.byId.get(o.id); e.hx = e.x; e.hy = e.y; if (!t || (!d.gun && !e.cargo) || !engage(w, e, d, t, 1e9)) finish(w, e); break; }
    case 'shell': {
      const g = groundGun(e); if (!g) { finish(w, e); break; }
      const dd = dist(e.x, e.y, o.x, o.y);
      if (dd <= g.range && dd >= (g.min ?? 0)) { if (moving(e)) halt(e); e.v *= 0.5; if (aim(e, d, o.x, o.y)) fire(w, e, g, null, o.x, o.y); } else { if (!moving(e)) go(w, e, o.x, o.y); if (drive(w, e, d) && dd > g.range) finish(w, e); }
      break;
    }
    case 'enter': { const t = w.byId.get(o.id); if (!t || !enter(w, e, d, t)) finish(w, e); break; }
    case 'deploy': deploy(w, e); if (e.ord.k === 'deploy') finish(w, e); break;
    default: {
      // stands inside a building, because its way out was closed: go to the next free place
      if (!d.fly && !moving(e) && (w.tick + e.id) % 20 === 0 && !w.passable(e, e.x, e.y)) { const [, area] = w.realm(d), c = w.paths.nearest(e.x, e.y, area, d.hover ? w.mainG : d.kind === 'sea' ? w.mainS : w.mainArea()); if (c >= 0) { e.dug = false; e.hx = (c % w.n) + 0.5; e.hy = Math.floor(c / w.n) + 0.5; go(w, e, e.hx, e.hy); } }
      if (d.mends) { tend(w, e, d); break; }
      if (!d.gun || d.id === 'demo') { if (moving(e)) drive(w, e, d); else e.v = 0; break; }
      let t = e.tgt ? w.byId.get(e.tgt) : undefined;
      if (!t && (w.tick + e.id) % 8 === 0) { t = acquire(w, e, e.dug || d.speed! < 0.1 || w.players[e.o]?.human === false ? 0.5 : 1) ?? undefined; if (t) e.tgt = t.id; }
      if (t && engage(w, e, d, t, 9)) break;
      e.tgt = 0;
      if (!e.dug && !moving(e) && dist(e.x, e.y, e.hx, e.hy) > 1.6 && e.still > 30) { go(w, e, e.hx, e.hy); }
      if (moving(e)) drive(w, e, d); else e.v = 0;
      if (d.turret) e.ta = turnTo(e.ta, e.a, 2 / TICKS);
    }
  }
  settle(e);
}
const settle = (e: Ent) => { if (dist(e.x, e.y, e.px, e.py) < 0.004) e.still++; else e.still = 0; };

// ---------------------------------------------------------------- medics and repair rigs
const helps = (w: World, e: Ent, d: Def, u: Ent) => u !== e && u.o >= 0 && !w.foes(e.o, u.o) && u.hp < u.max && !u.prey && !u.leave && (d.mends === 'inf' ? DEFS[u.t].kind === 'inf' : DEFS[u.t].kind === 'veh' || DEFS[u.t].kind === 'sea');
/** Helps whoever needs it most within arm's reach. */
function mend(w: World, e: Ent, d: Def) {
  let best: Ent | null = null, bs = 1; w.near(e.x, e.y, 3, u => { if (helps(w, e, d, u) && u.hp / u.max < bs) { bs = u.hp / u.max; best = u; } }); const t = best as Ent | null; if (!t) { e.tgt = 0; return; }
  t.hp = Math.min(t.max, t.hp + (d.mends === 'inf' ? 9 : 7 + t.max * 0.012) * [1, 1.3, 1.6][e.vet]); if (d.mends === 'veh') t.drone = 0; e.tgt = t.id; e.shotAt = w.tick; w.ev.push({ k: 'fx', f: 'heal', x: e.x, y: e.y, x2: t.x, y2: t.y, n: d.mends === 'inf' ? 0 : 1 });
}
/** Goes to the wounded nearby when nobody else gives an order, and comes back afterwards. */
function tend(w: World, e: Ent, d: Def) {
  if (moving(e)) { drive(w, e, d); return; } e.v = 0; if (e.tgt || (w.tick + e.id) % 20) return;
  let best: Ent | null = null, bd = 9; w.near(e.hx, e.hy, 8, u => { if (helps(w, e, d, u) && u.hp < u.max * 0.92) { const q = dist(u.x, u.y, e.x, e.y); if (q < bd) { bd = q; best = u; } } }); const t = best as Ent | null;
  if (t) go(w, e, t.x, t.y); else if (dist(e.x, e.y, e.hx, e.hy) > 1.6 && e.still > 30) go(w, e, e.hx, e.hy);
}

/** A ripper drone sits in its victim until one of them is finished. */
function ride(w: World, e: Ent) {
  const t = w.byId.get(e.prey!);
  if (!t) { e.prey = 0; e.ord = { k: 'guard' }; e.hx = e.x; e.hy = e.y; halt(e); return; }
  e.x = t.x; e.y = t.y; t.drone = e.id;
  const pad = w.byId.get(w.bld[w.field.cell(t.x, t.y)]); if (pad && DEFS[pad.t].role === 'depot' && pad.o >= 0 && !w.foes(pad.o, t.o)) { t.drone = 0; e.prey = 0; w.kill(e, pad, pad.o); return; }
  if (e.cool <= 0) { e.cool = 16; w.ev.push({ k: 'fx', f: 'bite', x: t.x, y: t.y }); w.hurt(t, DEFS.ripper.gun!.dmg, 'drone', e, e.o); }
}

/** What a unit does when it reaches the thing it was sent into. */
function enter(w: World, e: Ent, d: Def, t: Ent): boolean {
  const td = DEFS[t.t], pad = td.role === 'depot' && d.kind === 'veh', near = pad ? dist(e.x, e.y, t.x, t.y) < 0.9 : gapTo(e.x, e.y, t) < (t.cx !== undefined ? 0.75 : td.hover ? 1.7 : 0.9);
  if (!canEnter(w, e, t)) return false;
  if (!near) { if (!moving(e) || (t.cx === undefined && dist(e.gx, e.gy, t.x, t.y) > 1)) { if (e.stuck > 80 && !moving(e)) return false; go(w, e, t.x, t.y); e.stuck += 4; } drive(w, e, d); return true; }
  halt(e); e.v = 0;
  if (pad) return e.hp < e.max || !!e.drone;
  if (e.t === 'engineer') {
    if (t.o === e.o) { t.hp = t.max; w.ev.push({ k: 'fx', f: 'repair', x: t.x, y: t.y }); w.say(e.o, 'Building repaired'); } else capture(w, t, e.o);
    w.drop(e); return true;
  }
  if (e.t === 'spy' && t.cx !== undefined && w.foes(e.o, t.o)) { infiltrate(w, t, e.o); w.drop(e); return true; }
  if (t.cx !== undefined && t.o !== e.o && t.o >= 0 && (e.t === 'agent' || e.t === 'major')) { w.fuses.push({ id: t.id, at: w.tick + 34, src: e.id, o: e.o }); w.ev.push({ k: 'fx', f: 'place', x: t.x, y: t.y }); const a = Math.atan2(e.y - t.y, e.x - t.x); begin(w, e, { k: 'move', x: e.x + Math.cos(a) * 3, y: e.y + Math.sin(a) * 3 }); return true; }
  if (t.cargo && room(t) >= bulk(e.t)) {
    if (t.cx !== undefined && t.o !== e.o) w.give(t, e.o);
    w.drop(e); e.hp = Math.max(1, e.hp); t.cargo.push(e); w.ev.push({ k: 'fx', f: 'place', x: t.x, y: t.y }); return true;
  }
  return false;
}
/** Free places inside. */
export const room = (t: Ent) => (DEFS[t.t].seats ?? 0) - (t.cargo ?? []).reduce((a, c) => a + bulk(c.t), 0);
export function canEnter(w: World, e: Ent, t: Ent): boolean {
  const d = DEFS[e.t], td = DEFS[t.t]; if (t.gone || t.up) return false;
  if (td.role === 'depot') return d.kind === 'veh' && t.o === e.o;
  if (e.t === 'engineer' && t.cx !== undefined && !isWall(t.t)) { if (t.o === e.o && !td.seats) return t.hp < t.max; if (!td.seats) return t.o !== e.o && (t.o < 0 || w.foes(e.o, t.o)); }
  if ((e.t === 'agent' || e.t === 'major') && t.cx !== undefined && w.foes(e.o, t.o) && !isWall(t.t)) return true;
  if (e.t === 'spy' && t.cx !== undefined && w.foes(e.o, t.o)) return !isWall(t.t);
  if ((d.kind !== 'inf' && !(td.hover && d.kind === 'veh')) || d.fly || !td.seats || !t.cargo || room(t) < bulk(e.t) || (e.t === 'hound' && !td.hover)) return false;
  return t.o === e.o || (t.cx !== undefined && t.o < 0 && t.hp > t.max * 0.25 && !!d.gun);
}

/** D: dig in, unfold the headquarters, or let everybody out. */
export function deploy(w: World, e: Ent) {
  if (e.t === 'ranger') { e.dug = !e.dug; e.hx = e.x; e.hy = e.y; halt(e); e.v = 0; w.ev.push({ k: 'fx', f: 'dig', x: e.x, y: e.y }); }
  else if (e.t.endsWith('_mhq')) {
    const id = `${e.t[0]}_hq`, cx = Math.round(e.x - 2), cy = Math.round(e.y - 2);
    const spot = hqSpot(w, e, cx, cy); if (!spot) { w.say(e.o, 'Cannot deploy here', undefined, undefined, undefined, 2); return; }
    if (dist(spot[0] + 2, spot[1] + 2, e.x, e.y) > 1.8) { begin(w, e, { k: 'move', x: spot[0] + 2, y: spot[1] + 2 }); e.next = [{ k: 'deploy' }]; return; }
    const hp = e.hp / e.max, xp = e.o; w.drop(e); const b = w.raise(id, xp, spot[0], spot[1]); b.hp = b.max * hp; w.ev.push({ k: 'fx', f: 'build', x: b.x, y: b.y, n: 4 });
  } else if (e.t === 'demo') w.kill(e, undefined, e.o);
  else if (e.t === 'psion') { // a wave of pain through every head around
    if (e.cool2 > 0) return; e.cool2 = 7 * TICKS; e.shotAt = w.tick; w.ev.push({ k: 'fx', f: 'psi', x: e.x, y: e.y });
    const l: Ent[] = []; w.near(e.x, e.y, 3, u => { if (w.foes(e.o, u.o) && DEFS[u.t].kind === 'inf') l.push(u); }); for (const u of l) w.hurt(u, 135, 'blast', e, e.o);
  } else if (e.cargo?.length) {
    if (DEFS[e.t].hover) { const c = w.paths.nearest(e.x, e.y, w.areaL, w.areaL[w.field.cell(e.x, e.y)] || w.mainArea()); if (c < 0 || dist((c % w.n) + 0.5, Math.floor(c / w.n) + 0.5, e.x, e.y) > 2.6) { w.say(e.o, 'Cannot deploy here', undefined, undefined, undefined, 2); return; } }
    unload(w, e);
  }
}
export function hqSpot(w: World, e: Ent, cx: number, cy: number): [number, number] | null {
  for (let r = 0; r < 5; r++) for (let j = -r; j <= r; j++) for (let i = -r; i <= r; i++) {
    if (Math.max(Math.abs(i), Math.abs(j)) !== r) continue; let ok = true;
    for (let y = 0; y < 4 && ok; y++) for (let x = 0; x < 4; x++) { const X = cx + i + x, Y = cy + j + y, c = Y * w.n + X; if (!w.field.ok(X, Y) || !w.field.flat[c] || w.bld[c] || w.field.ore[c]) { ok = false; break; } }
    if (ok) { w.near(cx + i + 2, cy + j + 2, 3, u => { if (u !== e && u.x > cx + i - 0.2 && u.x < cx + i + 4.2 && u.y > cy + j - 0.2 && u.y < cy + j + 4.2) makeRoom(w, u, cx + i, cy + j, 4, 4); }); return [cx + i, cy + j]; }
  }
  return null;
}
/** Sends a unit off a place where something will be built. */
export function makeRoom(w: World, u: Ent, cx: number, cy: number, W: number, H: number) {
  const a = Math.atan2(u.y - cy - H / 2, u.x - cx - W / 2), r = Math.max(W, H) * 0.75 + 1; begin(w, u, { k: 'move', x: cx + W / 2 + Math.cos(a) * r, y: cy + H / 2 + Math.sin(a) * r });
}
export function unload(w: World, t: Ent) {
  const l = t.cargo ?? []; t.cargo = [];
  l.forEach((r, i) => { const a = Math.PI / 4 + i * 1.3, k = t.cx !== undefined ? DEFS[t.t].w! / 2 + 0.6 : DEFS[t.t].hover ? 1.3 : 0.8; w.unpack(r, t.o, t.x + Math.cos(a) * k, t.y + Math.sin(a) * k); });
  if (t.cx !== undefined && DEFS[t.t].side === 'civil') w.give(t, -1);
}

// ---------------------------------------------------------------- jets
function tickJet(w: World, e: Ent, d: Def) {
  const home = e.home ? w.byId.get(e.home) : undefined, o = e.ord, top = d.speed! / TICKS;
  const seat = home ? [home.cx! + JET_PADS[e.slot!][0], home.cy! + JET_PADS[e.slot!][1]] : null;
  if (!home) { // look for another airbase with a free place
    for (const b of w.blds[e.o + 1]) if (b.t === 'c_air' && !b.up) { const used = new Set(w.units[e.o + 1].filter(u => u.home === b.id).map(u => u.slot)); for (let s = 0; s < 4; s++) if (!used.has(s)) { e.home = b.id; e.slot = s; return; } }
  }
  if (seat && e.z < 0.05 && dist(e.x, e.y, seat[0], seat[1]) < 0.2) { // parked
    e.v = 0; e.still++; if (e.ammo! < 2 && ++e.cool2 > 70) { e.ammo!++; e.cool2 = 0; } if (e.hp < e.max && w.tick % 10 === 0) e.hp = Math.min(e.max, e.hp + 3);
    if (o.k === 'guard' || e.ammo! < 1 || o.k === 'enter') { if (o.k === 'enter' || o.k === 'move') e.ord = { k: 'guard' }; return; }
    e.cool2 = 0; e.z = 0.06; e.still = 0;
  }
  let t: Ent | undefined, x: number, y: number, back = false;
  if (o.k === 'attack') t = w.byId.get(o.id);
  if (o.k === 'hunt' && !t) { const s = (w.tick + e.id) % 6 === 0 ? acquire(w, e, 4) : null; if (s) e.ord = { k: 'attack', id: s.id }; }
  const g = d.gun!;
  if (e.ammo! > 0 && t && !t.gone && weaponFor(e, t) && visible(w, e.o, t)) { x = t.x; y = t.y; }
  else if (e.ammo! > 0 && (o.k === 'move' || o.k === 'hunt' || o.k === 'shell')) { x = o.x; y = o.y; if (o.k !== 'shell' && dist(e.x, e.y, x, y) < 1.5) { e.ord = e.next.shift() ?? { k: 'guard' }; } }
  else { back = true; if (o.k !== 'guard') e.ord = { k: 'guard' }; if (seat) { x = seat[0]; y = seat[1]; } else { const b = w.blds[e.o + 1][0]; const a = w.tick * 0.02 + e.id; x = (b?.x ?? e.hx) + Math.cos(a) * 5; y = (b?.y ?? e.hy) + Math.sin(a) * 5; } }
  const dd = dist(e.x, e.y, x, y), want = Math.atan2(y - e.y, x - e.x), near = back && !!seat && dd < 3.2;
  if (near) { // come down onto the pad
    e.v = Math.max(0.05, Math.min(e.v, dd * 0.09)); e.a = turnTo(e.a, dd > 0.4 ? want : Math.PI / 2, 0.22); e.z = Math.max(0, Math.min(e.z, dd * 1.1));
    if (dd < 0.12) { e.x = seat![0]; e.y = seat![1]; e.z = 0; e.a = turnTo(e.a, Math.PI / 2, 9); return; }
    e.x += Math.cos(want) * Math.min(e.v, dd); e.y += Math.sin(want) * Math.min(e.v, dd); return;
  }
  e.z += clamp(d.fly! - e.z, -0.1, 0.12); e.v += clamp(top - e.v, -0.03, 0.02); e.a = turnTo(e.a, want, d.turn! / TICKS * (dd < 3 && !back ? 0.4 : 1));
  e.x = clamp(e.x + Math.cos(e.a) * e.v, 1, w.n - 1); e.y = clamp(e.y + Math.sin(e.a) * e.v, 1, w.n - 1);
  if (!back && (t || o.k === 'shell') && dd < g.range && Math.abs(wrap(want - e.a)) < 0.5 && e.cool <= 0 && e.ammo! > 0) { e.burst = 0; if (fire(w, e, g, t ?? null, x, y)) { e.ammo!--; e.cool = 10; if (e.ammo === 0) e.ord = { k: 'guard' }; } }
}
export { flying };
