import { DEFS, LIST, TICKS, buildSeconds, isHauler, isWall, lineOf, maker, type Def, type LineId } from '../data/rules.ts';
import { dist, turnTo } from '../core/math.ts';
import type { Ent, Line, Player } from './state.ts';
import { acquire, aim, fire, flying, weaponFor } from './fight.ts';
import { go, halt, makeRoom, setOrder, spread, drive as step } from './units.ts';
import { gapTo, queued, type World } from './world.ts';

/** Where the jets stand on an airbase. */
export const JET_PADS = [[1.55, 0.8], [3.2, 0.8], [1.55, 2.2], [3.2, 2.2]] as const;
/** Damage that a full energy dome can take. */
export const SHIELD = 1100;
export const BALE = { c_hauler: 28, d_hauler: 38 } as Record<string, number>;

// ---------------------------------------------------------------- what can be built
const roleOk = (p: Player, d: Def) => d.needs.every(r => p.roles[r] > 0);
/** The building that would make this, on the right side: a captured enemy factory builds enemy tanks. */
export function makers(w: World, p: Player, d: Def): Ent[] {
  const role = d.kind === 'bld' ? 'hq' : maker(d);
  return w.blds[p.id + 1].filter(b => { const k = DEFS[b.t]; return !b.up && !b.sell && k.role === role && (d.side === 'any' || k.side === d.side); });
}
export function allowed(w: World, p: Player, id: string) {
  const d = DEFS[id]; if (!d.tab || p.ban.includes(id) || (d.super && !w.setup.supers)) return false;
  if (id === 'c_yard' || id === 'd_yard') { if (!w.field.water.some(c => c === 1)) return false; }
  return makers(w, p, d).length > 0 && roleOk(p, d);
}
export const canBuild = (w: World, p: Player, id: string) => { const d = DEFS[id]; return allowed(w, p, id) && (!d.limit || (p.count[id] ?? 0) + queued(p, id) < d.limit) && (id !== 'kestrel' || (p.count.kestrel ?? 0) + queued(p, id) < (p.count.c_air ?? 0) * 4); };
export const price = (p: Player, d: Def) => Math.round(d.cost * (d.kind === 'veh' && p.count.d_plant ? 0.75 : 1));
/** Everything this player can see in the sidebar right now. */
export const menu = (w: World, p: Player) => LIST.filter(d => d.tab && allowed(w, p, d.id));

/** Starts building, or adds one more to the line. */
export function order(w: World, p: Player, id: string, n = 1): boolean {
  const d = DEFS[id], l = p.lines[lineOf(d)]; let ok = false;
  for (let i = 0; i < n; i++) {
    if (l.q[0] === id && l.hold) { l.hold = false; return true; }
    if (!canBuild(w, p, id)) break;
    if (l.q.length >= (d.kind === 'bld' ? 6 : 30)) break;
    l.q.push(id); ok = true;
  }
  if (ok && l.q.length <= n) w.say(p.id, d.kind === 'bld' ? 'Building' : 'Training', undefined, undefined, undefined, 1);
  return ok;
}
/** First pause, then cancel. */
export function cancel(w: World, p: Player, id: string, all = false) {
  const l = p.lines[lineOf(DEFS[id])], first = l.q[0] === id, n = l.q.filter(q => q === id).length; if (!n) return;
  if (first && n === 1 && !l.hold && !l.done && !all) { l.hold = true; w.say(p.id, 'On hold'); return; }
  if (all) l.q = l.q.filter((q, i) => i === 0 || q !== id);
  if (l.q[0] === id && (all || n === 1)) { p.credits += Math.round(l.paid); l.q.shift(); reset(l); } else l.q.splice(l.q.lastIndexOf(id), 1);
  w.say(p.id, 'Canceled');
}
const reset = (l: Line) => { l.t = 0; l.paid = 0; l.hold = false; l.done = false; };

export function runLines(w: World, p: Player) {
  const watt = w.watt(p), ai = (p.brain ? [0.7, 0.95, 1.15, 1.45][p.lvl] : 1) * (w.setup.rush ?? 1);
  for (const k of ['bld', 'def', 'inf', 'veh', 'air', 'sea'] as LineId[]) {
    const l = p.lines[k]; if (!l.q.length || l.hold || l.done) continue;
    const d = DEFS[l.q[0]], from = makers(w, p, d);
    if (!from.length || (w.tick % 20 === 0 && !allowed(w, p, d.id))) { p.credits += Math.round(l.paid); l.q.shift(); reset(l); continue; }
    const cost = price(p, d), step = Math.min(1 - l.t, (watt * ai / (buildSeconds(d) * TICKS)) / 0.8 ** Math.min(3, from.length - 1)), pay = cost * step;
    if (p.credits < pay) { w.say(p.id, 'Insufficient funds', undefined, undefined, undefined, 25); continue; }
    p.credits -= pay; l.paid += pay; l.t += step;
    if (l.t < 1 - 1e-9) continue;
    if (d.kind === 'bld') { l.done = true; w.say(p.id, 'Construction complete'); } else if (deliver(w, p, d, from)) { l.q.shift(); reset(l); p.stats.made++; w.say(p.id, d.kind === 'inf' ? 'Soldier ready' : 'Unit ready', undefined, undefined, undefined, 1); } else l.t = 0.999;
  }
}
function deliver(w: World, p: Player, d: Def, from: Ent[]): boolean {
  const b = from.find(q => q.first) ?? from[0]; let e: Ent;
  if (d.id === 'kestrel') {
    for (const a of w.blds[p.id + 1]) if (a.t === 'c_air' && !a.up) { const used = new Set(w.units[p.id + 1].filter(u => u.home === a.id).map(u => u.slot)); for (let s = 0; s < 4; s++) if (!used.has(s)) { e = w.spawn(d.id, p.id, a.cx! + JET_PADS[s][0], a.cy! + JET_PADS[s][1], Math.PI / 2); e.home = a.id; e.slot = s; return true; } }
    return false;
  }
  if (d.kind === 'sea') { const c = w.paths.nearest(b.x + 2.6, b.y + 2.6, w.areaS, w.mainS); if (c < 0) return false; e = w.spawn(d.id, p.id, (c % w.n) + 0.5, Math.floor(c / w.n) + 0.5, Math.PI / 4); e.hx = e.x; e.hy = e.y; if (b.rally) setOrder(w, e, { k: 'move', x: b.rally[0], y: b.rally[1] }); return true; }
  const door = d.kind === 'inf' ? [b.cx! + 1.5, b.cy! + 1.6, b.cy! + 2.5] : [b.cx! + 2, b.cy! + 1.9, b.cy! + 4.5];
  e = w.spawn(d.id, p.id, door[0], door[1], Math.PI / 2); if (d.kind === 'inf' ? p.elite?.inf : p.elite?.veh) e.vet = 1; e.leave = [door[0], door[2]]; if (d.fly) { e.z = e.pz = 0.05; } b.door = 46;
  const r = b.rally ?? [door[0] + (e.id % 3 - 1) * 1.2, door[2] + 1.6 + (e.id % 2)], [q] = spread(w, [e], r[0], r[1]);
  if (isHauler(d.id)) e.ord = { k: 'mine' }; else { e.ord = { k: 'move', x: q[0], y: q[1] }; go(w, e, q[0], q[1]); }
  return true;
}

// ---------------------------------------------------------------- placing
export function cellFree(w: World, o: number, d: Def, x: number, y: number) {
  const f = w.field, c = y * w.n + x, p = w.players[o];
  if (!f.ok(x, y) || w.bld[c] || (p?.human && !p.seen[c])) return false;
  if (d.role === 'yard') return f.water[c] === 1;
  if (!f.flat[c] || f.ore[c] || !w.walk[c]) return false;
  return !w.crates.some(k => Math.floor(k.x) === x && Math.floor(k.y) === y);
}
/** Close enough to the base? */
export function nearBase(w: World, o: number, d: Def, cx: number, cy: number) {
  const far = d.role === 'yard' ? 11 : isWall(d.id) ? 4 : 5;
  for (const b of w.blds[o + 1]) { const k = DEFS[b.t]; if (k.side === 'civil' || isWall(b.t)) continue; const dx = Math.max(b.cx! - cx - d.w!, cx - b.cx! - k.w!, 0), dy = Math.max(b.cy! - cy - d.h!, cy - b.cy! - k.h!, 0); if (Math.max(dx, dy) < far) return true; }
  return false;
}
export function canPlace(w: World, o: number, id: string, cx: number, cy: number) {
  const d = DEFS[id]; for (let y = 0; y < d.h!; y++) for (let x = 0; x < d.w!; x++) if (!cellFree(w, o, d, cx + x, cy + y)) return false;
  let ok = nearBase(w, o, d, cx, cy);
  if (ok) w.near(cx + d.w! / 2, cy + d.h! / 2, Math.max(d.w!, d.h!) * 0.75 + 0.5, u => { if (u.x > cx - 0.1 && u.x < cx + d.w! + 0.1 && u.y > cy - 0.1 && u.y < cy + d.h! + 0.1 && (w.foes(o, u.o) || u.dug)) ok = false; });
  return ok;
}
/** Puts the finished building on the map. */
export function place(w: World, p: Player, id: string, cx: number, cy: number): boolean {
  const d = DEFS[id], l = p.lines[lineOf(d)]; if (l.q[0] !== id || !l.done || !canPlace(w, p.id, id, cx, cy)) return false;
  const put = (x: number, y: number) => { w.near(x + d.w! / 2, y + d.h! / 2, Math.max(d.w!, d.h!) * 0.75 + 0.6, u => { if (u.x > x - 0.3 && u.x < x + d.w! + 0.3 && u.y > y - 0.3 && u.y < y + d.h! + 0.3) makeRoom(w, u, x, y, d.w!, d.h!); }); const b = w.raise(id, p.id, x, y); p.stats.built++; return b; };
  if (isWall(id)) { // fill the gap to the next piece of wall in line
    for (const [sx, sy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) for (let k = 1; k <= 6; k++) {
      const X = cx + sx * k, Y = cy + sy * k; if (!w.field.ok(X, Y)) break; const b = w.byId.get(w.bld[Y * w.n + X]);
      if (b) { if (b.t === id && b.o === p.id) for (let q = 1; q < k; q++) if (p.credits >= d.cost && canPlace(w, p.id, id, cx + sx * q, cy + sy * q)) { p.credits -= d.cost; put(cx + sx * q, cy + sy * q); } break; }
    }
  }
  const b = put(cx, cy); w.ev.push({ k: 'fx', f: 'build', x: b.x, y: b.y, n: Math.max(d.w!, d.h!) });
  l.q.shift(); reset(l);
  if (isWall(id) && p.human && !l.q.length && canBuild(w, p, id)) l.q.push(id);
  return true;
}
export function sell(w: World, b: Ent) { if (b.up || b.sell || DEFS[b.t].side === 'civil') return; b.sell = 26; b.fix = false; w.ev.push({ k: 'fx', f: 'sell', x: b.x, y: b.y }); }

export function capture(w: World, b: Ent, o: number) {
  if (b.o >= 0) w.say(b.o, 'Building lost to an engineer', b.x, b.y);
  if (b.cargo?.length) b.cargo = [];
  w.give(b, o); w.say(o, 'Building captured', b.x, b.y); w.ev.push({ k: 'fx', f: 'capture', x: b.x, y: b.y, o });
  if (b.t === 'n_derrick' && !b.charged) { b.charged = 1; w.players[o].credits += 1000; w.ev.push({ k: 'fx', f: 'cash', x: b.x, y: b.y, n: 1000, o }); }
}

/** What an infiltrator does inside an enemy building. */
export function infiltrate(w: World, b: Ent, o: number) {
  const p = w.players[b.o], q = w.players[o], d = DEFS[b.t]; let what = 'We see their whole base now';
  if (d.role === 'refinery') { const n = Math.round(Math.min(p.credits * 0.5, 6000)); p.credits -= n; q.credits += n; w.ev.push({ k: 'fx', f: 'cash', x: b.x, y: b.y, n, o }); what = `We stole ${n} credits`; }
  else if ((d.power ?? 0) > 0) { p.dark = w.tick + 45 * TICKS; what = 'Their power is out for 45 seconds'; }
  else if (d.super) { p.sw[d.super] = 0; what = 'Their superweapon starts from zero'; }
  else if (d.role === 'barracks') { q.elite = { ...q.elite, inf: true }; what = 'Our new soldiers start as veterans'; }
  else if (d.role === 'factory' || d.role === 'yard' || d.role === 'lab') { q.elite = { ...q.elite, veh: true }; what = 'Our new vehicles start as veterans'; }
  else if (d.role === 'radar' && p.human && !w.setup.open) { p.seen.fill(0); w.reveal(); what = 'Their maps are gone'; }
  for (const l of w.blds[b.o + 1]) w.look(q, l.x, l.y, 4);
  w.say(b.o, 'Building infiltrated', b.x, b.y); w.say(o, 'Infiltration successful', b.x, b.y, what); w.ev.push({ k: 'fx', f: 'capture', x: b.x, y: b.y, o });
}

// ---------------------------------------------------------------- buildings at work
export function tickBuilding(w: World, b: Ent) {
  const d = DEFS[b.t], p = b.o >= 0 ? w.players[b.o] : null;
  if (b.up) { if (--b.up === 0 && p) ready(w, p, b, d); return; }
  if (b.sell) { if (--b.sell === 0) { if (p) { const back = Math.round(d.cost * 0.5 * (0.5 + 0.5 * b.hp / b.max)); p.credits += back; w.ev.push({ k: 'fx', f: 'cash', x: b.x, y: b.y, n: back, o: b.o }); if (d.cost >= 800) for (let i = 0; i < Math.min(3, d.cost / 1000); i++) w.spawn(p.side === 'coalition' ? 'ranger' : 'trooper', b.o, b.x + i * 0.4 - 0.4, b.y); } w.drop(b); } return; }
  if (b.cool > 0) b.cool--; if (b.veil) b.veil--; if (b.door) b.door--; if (b.busy) b.busy--;
  if (!p) return;
  if (b.fade) { if (w.tick - b.fadeAt! > 9) b.fade = 0; else return; }
  if (d.shield) { if (b.wait) { if (--b.wait === 0) b.charged = SHIELD * 0.35; } else if (w.powered(p)) b.charged = Math.min(SHIELD, (b.charged ?? 0) + 1.6); }
  if (b.fix && w.tick % 6 === 0) { const c = Math.max(1, d.cost * 0.2 * 0.012); if (b.hp >= b.max) b.fix = false; else if (p.credits >= c) { p.credits -= c; b.hp = Math.min(b.max, b.hp + b.max * 0.012); } }
  if (d.gun || (d.seats && b.cargo?.length)) {
    if (b.t === 'd_coil' && w.tick % 10 === b.id % 10) { b.charged = 0; w.near(b.x, b.y, 1.8, u => { if (u.t === 'shock' && u.o === b.o) b.charged = (b.charged ?? 0) + 1; }); }
    if (!(d.power && !w.powered(p)) || (b.charged ?? 0) > 1) {
      let t = b.tgt ? w.byId.get(b.tgt) : undefined; if ((w.tick + b.id) % 9 === 0 || !t) { t = (w.tick + b.id) % 3 === 0 ? acquire(w, b, 0) ?? undefined : t; b.tgt = t?.id ?? 0; }
      const g = d.gun; if (t && !t.gone && (g || b.cargo?.length)) { const k = d.seats ? 6.6 : (flying(t) ? g!.airRange ?? g!.range : g!.range) + 0.4; if (gapTo(b.x, b.y, t) <= k) { if (aim(b, d, t.x, t.y)) shoot(w, b, t); } else b.tgt = 0; } else if (d.turret && w.tick % 4 === 0) b.ta = turnTo(b.ta, Math.PI / 4 + Math.sin((w.tick + b.id * 37) * 0.008) * 0.9, 0.05);
    }
  }
  if (d.role === 'depot' && w.tick % 5 === 0) w.near(b.x, b.y, 1.75, u => { if (u.o === b.o && DEFS[u.t].kind === 'veh' && u.still > 2) { u.drone = 0; if (u.hp < u.max) { const c = DEFS[u.t].cost * 0.15 * 0.02; if (p.credits >= c) { p.credits -= c; u.hp = Math.min(u.max, u.hp + u.max * 0.02); b.busy = 12; if (w.tick % 15 === 0) w.ev.push({ k: 'fx', f: 'repair', x: u.x, y: u.y }); if (u.hp >= u.max) w.say(b.o, 'Unit repaired', u.x, u.y, undefined, 3); } } } });
  if (b.t === 'n_derrick' && w.tick % 60 === b.id % 60) p.credits += 25;
  if (b.dock) { const h = w.byId.get(b.dock); if (!h || h.ord.k !== 'mine' || h.st! < 2) b.dock = 0; }
}
const shoot = (w: World, b: Ent, t: Ent) => { const g = weaponFor(b, t); if (g) fire(w, b, g, t, t.x, t.y); };

function ready(w: World, p: Player, b: Ent, d: Def) {
  w.census();
  if (d.role === 'refinery') { const h = w.spawn(p.side === 'coalition' ? 'c_hauler' : 'd_hauler', p.id, b.cx! + 3.5, b.cy! + 1.5, 0); h.ord = { k: 'mine' }; }
  if (d.super) { p.sw[d.super] = p.sw[d.super] ?? 0; for (const q of w.players) if (q.human) w.say(q.id, q === p ? 'New superweapon' : 'Warning, enemy superweapon', q === p ? b.x : undefined, b.y, d.name); }
  if (d.aid) p.sw[d.aid] ??= 0;
  if (d.id === 'c_uplink') w.say(p.id, 'Satellite online');
}

// ---------------------------------------------------------------- ore
/** st: 0 look for ore, 1 dig, 2 go home, 3 unload. */
export function haul(w: World, e: Ent, d: Def) {
  const f = w.field, n = w.n, full = BALE[e.t], c = f.cell(e.x, e.y);
  if (e.leave) return;
  switch (e.st) {
    case 0: {
      const o = e.ord.k === 'mine' ? e.ord : { k: 'mine' as const, x: undefined, y: undefined };
      if (e.path.length === 0 && !e.ask) {
        if ((e.wait ?? 0) > 0) { e.wait!--; return; }
        const spot = findOre(w, e, o.x ?? e.x, o.y ?? e.y); if (spot < 0) { e.wait = 60; if ((e.bales ?? 0) > 0) e.st = 2; else w.say(e.o, 'No more ore', e.x, e.y, undefined, 60); return; }
        go(w, e, (spot % n) + 0.5, Math.floor(spot / n) + 0.5);
      }
      if (f.ore[c] && (dist(e.x, e.y, e.gx, e.gy) < 0.35 || (e.stuck > 6 && f.ore[c] > 2)) && !e.ask) { halt(e); e.st = 1; e.v = 0; return; }
      if (step(w, e, d)) { if (f.ore[c]) { e.st = 1; } else { e.path = []; e.wait = 4; } }
      return;
    }
    case 1: {
      e.v = 0; if (e.ord.k === 'mine') { e.ord.x = undefined; e.ord.y = undefined; }
      if (w.tick % 4 !== e.id % 4) return;
      if ((e.bales ?? 0) >= full) { e.st = 2; halt(e); return; }
      if (!f.ore[c]) { e.st = 0; halt(e); return; }
      f.ore[c]--; e.bales = (e.bales ?? 0) + 1; e.load = (e.load ?? 0) + (f.gem[c] ? 50 : 25); if (w.tick % 8 < 4) w.ev.push({ k: 'fx', f: 'dig', x: e.x, y: e.y }); return;
    }
    case 2: {
      let best: Ent | null = null, bs = 1e9; if (e.ord.k === 'mine' && (w.tick % 20 === e.id % 20 || !e.home)) { for (const b of w.blds[e.o + 1]) if (DEFS[b.t].role === 'refinery' && !b.up && !b.sell) { const q = dist(b.x, b.y, e.x, e.y) + (b.dock && b.dock !== e.id ? 9 : 0) + (b.id === e.home ? -3 : 0); if (q < bs) { bs = q; best = b; } } e.home = best?.id ?? 0; }
      const r = w.byId.get(e.home!); if (!r) { e.home = 0; e.v = 0; return; }
      const dx = r.cx! + 3.5, dy = r.cy! + 1.5, dd = dist(e.x, e.y, dx, dy);
      if (e.t === 'c_hauler' && dd > 9 && (e.bales ?? 0) > full * 0.6) { // the phase drive brings it home at once
        const q = w.paths.nearest(dx + 2.5, dy + (e.id % 3 - 1) * 1.2, w.areaL, w.areaL[c] || w.mainArea(), w.crowd);
        if (q >= 0) { w.ev.push({ k: 'fx', f: 'phase', x: e.x, y: e.y }); e.x = e.px = (q % n) + 0.5; e.y = e.py = Math.floor(q / n) + 0.5; halt(e); w.ev.push({ k: 'fx', f: 'phase', x: e.x, y: e.y }); return; }
      }
      if (r.dock && r.dock !== e.id) { // wait for the other one
        const [wx, wy] = [r.cx! + 5.2 + (e.id % 2), r.cy! + 0.3 + (e.id % 3) * 1.3]; if (dist(e.x, e.y, wx, wy) > 1.6) { if (!e.path.length && !e.ask) go(w, e, wx, wy); step(w, e, d); } else { halt(e); e.v = 0; } return;
      }
      if (dd < 5.5) r.dock = e.id;
      if (dd < 0.3) { e.x = dx; e.y = dy; e.v = 0; halt(e); e.a = turnTo(e.a, 0, 0.12); if (Math.abs(e.a) < 0.05) { e.st = 3; } return; }
      if (dist(e.gx, e.gy, dx, dy) > 0.1 || (!e.path.length && !e.ask)) go(w, e, dx, dy); step(w, e, d); return;
    }
    default: {
      const r = w.byId.get(e.home!); if (!r || r.gone || !(e.bales! > 0)) { e.bales = 0; e.load = 0; e.st = 0; halt(e); if (r) r.dock = 0; return; }
      e.v = 0; if (w.tick % 3 === 0) return;
      const p = w.players[e.o], part = e.load! / e.bales!, gain = part * (p.count.c_purifier ? 1.25 : 1) * (p.brain ? [0.8, 1, 1.3, 1.8][p.lvl] : 1);
      e.bales!--; e.load! -= part; p.credits += gain; p.stats.ore += gain; r.busy = 14; if (w.tick % 8 === 0) w.ev.push({ k: 'fx', f: 'dump', x: r.cx! + 2.4, y: r.cy! + 1.5, o: e.o });
    }
  }
}
/** The best ore for this hauler: near to it, near to home, and not where another one is going. */
function findOre(w: World, e: Ent, x: number, y: number) {
  const f = w.field, n = w.n, id = w.areaL[f.cell(e.x, e.y)] || w.mainArea(), busy = new Set<number>(); let best = -1, bs = 1e9, home: Ent | null = null, hd = 1e9;
  for (const b of w.blds[e.o + 1]) if (DEFS[b.t].role === 'refinery') { const q = dist(b.x, b.y, x, y); if (q < hd) { hd = q; home = b; } }
  for (const u of w.units[e.o + 1]) if (u !== e && u.st !== undefined && u.st < 2) busy.add(f.cell(u.st === 0 ? u.gx : u.x, u.st === 0 ? u.gy : u.y));
  const told = e.ord.k === 'mine' && e.ord.x !== undefined;
  for (let c = 0; c < f.ore.length; c++) {
    if (f.ore[c] < 2 || w.areaL[c] !== id || busy.has(c) || w.bld[c]) continue; const X = (c % n) + 0.5, Y = Math.floor(c / n) + 0.5;
    if (e.o >= 0 && w.players[e.o].human && !w.players[e.o].seen[c]) continue;
    const q = dist(X, Y, x, y) + (home && !told ? dist(X, Y, home.x, home.y) * 0.9 : 0) - (f.gem[c] ? 6 : 0) - f.ore[c] * 0.12; if (q < bs) { bs = q; best = c; }
  }
  return best;
}
