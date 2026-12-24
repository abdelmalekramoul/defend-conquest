import { DEFS, TICKS, VERSUS, isBuilding, isWall, lineOf, type Def, type LineId, type PowerId, type Role, type Warhead } from '../data/rules.ts';
import { Rng, clamp, dist } from '../core/math.ts';
import { Field, ORE_MAX, SEA } from './field.ts';
import { Paths } from './paths.ts';
import type { Brain, Ent, Ev, Line, Player, Setup, Shot, Strike } from './state.ts';
import { runLines, tickBuilding } from './base.ts';
import { tickShots } from './fight.ts';
import { tickPowers, tickStrikes } from './powers.ts';
import { halt, solvePaths, tickUnit } from './units.ts';
import { think } from './brain.ts';
import { startMode, tickMode, type ModeState } from './modes.ts';

/** One whole match. It knows nothing about screens or sound: it only counts ticks, 20 per second. */
export class World {
  setup: Setup; field: Field; n: number; rng: Rng; paths: Paths;
  tick = 0; nextId = 1;
  ents: Ent[] = []; byId = new Map<number, Ent>(); players: Player[] = [];
  shots: Shot[] = []; strikes: Strike[] = []; fuses: { id: number; at: number; src: number; o: number }[] = [];
  /** Radioactive ground and boxes to pick up. */
  rads: { x: number; y: number; r: number; t: number }[] = []; crates: { x: number; y: number }[] = [];
  ev: Ev[] = []; asks: number[] = [];
  over: { win: boolean; at: number } | null = null;
  mode: ModeState = { wave: 0, at: 0, left: 0, goals: [], step: 0 };
  /** Units and buildings by owner; place 0 is for things that belong to nobody. */
  units: Ent[][] = []; blds: Ent[][] = [];
  // the grid: who is built where, where ground units and ships may go
  bld: Int32Array; walk: Uint8Array; sail: Uint8Array; toll: Uint8Array; crowd: Uint8Array;
  areaL: Uint16Array; areaS: Uint16Array; mainL = 0; mainS = 0; dirty = true;
  /** Where hover craft go: land, water and the beach between them. */
  glide: Uint8Array; areaG: Uint16Array; mainG = 0; private beach: Uint8Array;
  private heads: Int32Array; private after: number[] = [];

  constructor(setup: Setup, fresh = true) {
    this.setup = setup; this.field = new Field(setup.map); this.rng = new Rng(setup.seed);
    const n = this.n = this.field.n, c = n * n;
    this.paths = new Paths(n);
    this.bld = new Int32Array(c); this.walk = Uint8Array.from(this.field.land); this.sail = Uint8Array.from(this.field.water); this.toll = new Uint8Array(c); this.crowd = new Uint8Array(c);
    this.areaL = new Uint16Array(c); this.areaS = new Uint16Array(c); this.heads = new Int32Array(c); this.glide = new Uint8Array(c); this.areaG = new Uint16Array(c); this.beach = shore(this.field);
    for (const [x, y] of this.field.drills) this.walk[y * n + x] = 0;
    for (let i = 0; i < c; i++) this.glide[i] = this.walk[i] | this.sail[i] | this.beach[i];
    setup.seats.forEach((s, i) => this.players.push(newPlayer(i, s.name, s.side, s.color, s.team, s.human, s.lvl, setup.credits, c)));
    for (let i = 0; i <= this.players.length; i++) { this.units.push([]); this.blds.push([]); }
    if (fresh) { for (const s of this.field.sites) this.raise(s.t, -1, s.x, s.y, true); startMode(this); this.census(); this.reveal(); }
  }

  get me() { return this.players.findIndex(p => p.human); }
  foes(a: number, b: number) { return a !== b && a >= 0 && b >= 0 && this.players[a].team !== this.players[b].team; }
  say(o: number, s: string, x?: number, y?: number, n?: string, every = 0) {
    if (o < 0 || !this.players[o]?.human) return;
    const p = this.players[o]; if (every && this.tick - (p.said[s] ?? -1e9) < every * TICKS) return;
    p.said[s] = this.tick; this.ev.push({ k: 'say', o, s, x, y, n });
  }

  // ---------------------------------------------------------------- making and removing
  private blank(t: string, o: number, x: number, y: number): Ent {
    const hp = DEFS[t].hp;
    return { id: this.nextId++, t, o, x, y, z: 0, px: x, py: y, pz: 0, a: 0, pa: 0, ta: 0, pta: 0, v: 0, hp, max: hp, ord: { k: 'guard' }, next: [], path: [], pi: 0, gx: x, gy: y, ask: false, asked: -99, hx: x, hy: y, tgt: 0, cool: 0, cool2: 0, burst: 0, burst2: 0, xp: 0, vet: 0, still: 0, stuck: 0, shotAt: -999, hitAt: -999 };
  }
  join(e: Ent) { this.ents.push(e); this.byId.set(e.id, e); (isBuilding(e.t) ? this.blds : this.units)[e.o + 1].push(e); }
  spawn(t: string, o: number, x: number, y: number, a = 0) {
    const e = this.blank(t, o, x, y), d = DEFS[t]; e.a = e.pa = e.ta = e.pta = a;
    if (d.fly && t !== 'kestrel') e.z = e.pz = d.fly;
    if (t === 'kestrel') e.ammo = 2;
    if (t === 'c_hauler' || t === 'd_hauler') { e.ord = { k: 'mine' }; e.st = 0; e.load = 0; e.bales = 0; }
    if (d.seats) e.cargo = [];
    this.join(e); return e;
  }
  /** Puts up a building. Without `ready` it first unfolds. */
  raise(t: string, o: number, cx: number, cy: number, ready = false) {
    const d = DEFS[t], e = this.blank(t, o, cx + d.w! / 2, cy + d.h! / 2); e.cx = cx; e.cy = cy;
    e.a = e.ta = e.pa = e.pta = Math.PI / 4; if (d.seats) e.cargo = []; if (!ready) e.up = isWall(t) ? 8 : 34;
    this.occupy(e); this.join(e); return e;
  }
  /** Marks the ground under a building as taken. */
  occupy(e: Ent) {
    const d = DEFS[e.t], cx = e.cx!, cy = e.cy!;
    for (let y = cy; y < cy + d.h!; y++) for (let x = cx; x < cx + d.w!; x++) { const i = y * this.n + x; this.bld[i] = e.id; this.walk[i] = 0; this.sail[i] = 0; this.glide[i] = 0; }
    for (const [x, y] of d.open ?? []) { const i = (cy + y) * this.n + cx + x; this.walk[i] = this.glide[i] = this.field.land[i]; this.toll[i] = 5; }
    this.dirty = true;
  }
  /** Frees the ground under a building. */
  private clear(e: Ent) {
    const d = DEFS[e.t];
    for (let y = e.cy!; y < e.cy! + d.h!; y++) for (let x = e.cx!; x < e.cx! + d.w!; x++) { const i = y * this.n + x; this.bld[i] = 0; this.walk[i] = this.field.land[i]; this.sail[i] = this.field.water[i]; this.glide[i] = this.walk[i] | this.sail[i] | this.beach[i]; this.toll[i] = 0; }
    this.dirty = true;
  }
  /** Takes something off the field without any noise. */
  drop(e: Ent) {
    if (e.gone) return; if (e.slave) this.free(e); if (e.lord) { const l = this.byId.get(e.lord); if (l) l.slave = 0; e.lord = 0; } e.gone = true; e.hp = Math.min(e.hp, 0);
    this.byId.delete(e.id); const l = (isBuilding(e.t) ? this.blds : this.units)[e.o + 1], i = l.indexOf(e); if (i >= 0) l.splice(i, 1);
    if (isBuilding(e.t)) this.clear(e);
  }
  give(e: Ent, o: number) {
    const l = (isBuilding(e.t) ? this.blds : this.units), i = l[e.o + 1].indexOf(e); if (i >= 0) l[e.o + 1].splice(i, 1);
    e.o = o; l[o + 1].push(e); e.tgt = 0; e.ord = { k: 'guard' }; e.next = []; e.fix = false; if (e.dock) e.dock = 0;
  }

  /** A psion takes over somebody else's unit, for as long as he lives. */
  charm(e: Ent, t: Ent) { this.free(e); this.say(t.o, 'Unit taken over', t.x, t.y, undefined, 5); t.was = t.o; t.lord = e.id; e.slave = t.id; this.give(t, e.o); halt(t); t.hx = t.x; t.hy = t.y; this.ev.push({ k: 'fx', f: 'mind', x: t.x, y: t.y }); }
  free(e: Ent) { const t = e.slave ? this.byId.get(e.slave) : undefined; e.slave = 0; if (!t || t.lord !== e.id) return; t.lord = 0; if (this.players[t.was!].dead) this.kill(t); else { this.give(t, t.was!); halt(t); t.hx = t.x; t.hy = t.y; } }

  // ---------------------------------------------------------------- damage
  /** Phase weapons do not hurt: they hold their target still and erase it bit by bit. */
  fade(t: Ent, n: number, src: Ent | undefined, o: number) {
    if (t.gone || t.veil) return; t.fade = (t.fade ?? 0) + n * (DEFS[t.t].kind === 'bld' ? 0.8 : 1); t.fadeAt = t.hitAt = this.tick;
    if (this.foes(t.o, o) && t.cx !== undefined) { this.players[t.o].alarm = { x: t.x, y: t.y, at: this.tick }; this.say(t.o, 'Our base is under attack', t.x, t.y, undefined, 25); }
    if (t.fade >= t.max) this.kill(t, src, o, 'phase');
  }
  /** Shield generators take the damage for what stands under their dome. Returns what is left of it. */
  private screen(t: Ent, dmg: number, src: Ent | undefined) {
    for (const b of this.blds[t.o + 1]) {
      const R = DEFS[b.t].shield; if (!R || b.up || b.fade || !(b.charged! > 0) || !this.powered(this.players[b.o]) || gapTo(b.x, b.y, t) > R || (src && dist(src.x, src.y, b.x, b.y) < R)) continue;
      const k = Math.min(dmg, b.charged!); b.charged! -= k; dmg -= k; if (this.tick !== b.shotAt) this.ev.push({ k: 'fx', f: 'shield', x: b.x, y: b.y, n: b.charged! > 0 ? 1 : 0, x2: src?.x ?? t.x, y2: src?.y ?? t.y }); b.shotAt = this.tick; if (b.charged! <= 0) b.wait = 12 * TICKS; if (dmg <= 0) return 0;
    }
    return dmg;
  }
  hurt(t: Ent, raw: number, wh: Warhead, src: Ent | undefined, o: number) {
    if (t.gone || t.hp <= 0) return;
    const d = DEFS[t.t]; if (t.veil && t.veil > 0) return;
    let dmg = raw * VERSUS[wh][d.kind === 'air' || (d.fly && t.z > 0.4) ? 'air' : d.armor];
    if (dmg > 0 && t.o >= 0 && this.players[t.o].count.c_shield && wh !== 'bite' && wh !== 'drone') dmg = this.screen(t, dmg, src);
    if (t.dug) dmg *= 0.5; if (t.vet) dmg /= t.vet === 1 ? 1.25 : 1.5;
    if (dmg <= 0) return;
    t.hp -= dmg; t.hitAt = this.tick;
    const p = t.o >= 0 ? this.players[t.o] : null;
    if (p && this.foes(t.o, o)) {
      if (d.kind === 'bld' || t.st !== undefined) { p.alarm = { x: t.x, y: t.y, at: this.tick }; this.say(t.o, d.kind === 'bld' ? 'Our base is under attack' : 'Ore hauler under attack', t.x, t.y, undefined, 25); }
      if (src && d.gun && !t.tgt && t.ord.k === 'guard' && !src.gone) t.tgt = src.id;
    }
    if (t.hp <= 0) this.kill(t, src, o, wh);
  }
  kill(t: Ent, src?: Ent, o = -1, how: string = 'blast') {
    if (t.gone) return;
    const d = DEFS[t.t], b = d.kind === 'bld', p = t.o >= 0 ? this.players[t.o] : null;
    if (p) { if (b) p.stats.lostB++; else p.stats.lost++; }
    if (o >= 0 && this.foes(o, t.o)) {
      const s = this.players[o].stats; if (b) s.razed++; else s.kills++;
      if (src && !src.gone && DEFS[src.t].kind !== 'bld') { src.kills = (src.kills ?? 0) + 1; src.xp += d.cost || 300; const c = DEFS[src.t].cost, v = src.xp >= c * 6 ? 2 : src.xp >= c * 2.5 ? 1 : 0; if (v > src.vet) { src.vet = v; this.ev.push({ k: 'fx', f: 'levelup', x: src.x, y: src.y, z: src.z, o: src.o }); this.say(src.o, 'Unit promoted', src.x, src.y, undefined, 4); } }
    }
    this.ev.push({ k: 'die', t: t.t, o: t.o, x: t.x, y: t.y, z: t.z, a: t.a, id: t.id, how });
    // who sits inside gets out, unless the transport sinks or is gone from time
    const riders = how === 'phase' || (d.hover && !this.walk[this.field.cell(t.x, t.y)]) ? [] : t.cargo ?? []; t.cargo = undefined;
    this.drop(t);
    riders.forEach((r, i) => { const a = i * 2.4; this.unpack(r, t.o >= 0 ? t.o : r.o, t.x + Math.cos(a) * 0.6, t.y + Math.sin(a) * 0.6); r.hp = Math.max(1, r.hp * 0.55); });
    if (p && !b) this.say(t.o, d.kind === 'inf' ? 'Soldier lost' : 'Unit lost', t.x, t.y, undefined, 8);
    if (b && !isWall(t.t)) {
      if (p) this.say(t.o, 'Building destroyed', t.x, t.y, undefined, 5);
      if (how === 'phase') return;
      if (t.t === 'd_nuke') this.wave(t.x, t.y, 5, 420, 'blast', undefined, -1, true);
      else if (p && !t.up && this.rng.chance(0.4)) this.spawn(p.side === 'coalition' ? 'ranger' : 'trooper', t.o, t.x, t.y);
    }
    if (t.t === 'airship') this.wave(t.x, t.y, 1.8, 160, 'blast', undefined, -1, true);
    if (t.t === 'demo' && how !== 'phase') { const g = d.gun!; this.wave(t.x, t.y, g.splash!, g.dmg * [1, 1.25, 1.5][t.vet], g.wh, undefined, t.o, true); this.rads.push({ x: t.x, y: t.y, r: 1.8, t: 7 * TICKS }); }
  }
  /** Damage around a point. `all` also hurts friends. */
  wave(x: number, y: number, r: number, dmg: number, wh: Warhead, src: Ent | undefined, o: number, all = false, skip = 0, high = false) {
    for (let i = this.ents.length - 1; i >= 0; i--) {
      const t = this.ents[i]; if (t.gone || t.id === skip || t.prey) continue;
      if ((t.z > 0.4) !== high && !(all && t.z < 2.2)) continue;
      if (!all && !this.foes(o, t.o)) continue;
      const g = gapTo(x, y, t); if (g < r) this.hurt(t, dmg * (1 - 0.7 * (g / r)), wh, src, o);
    }
  }
  unpack(r: Ent, o: number, x: number, y: number) {
    const c = this.paths.nearest(x, y, this.areaL, this.areaL[this.field.cell(clamp(x, 0, this.n - 1), clamp(y, 0, this.n - 1))] || this.mainArea());
    if (c >= 0 && this.areaL[c] !== this.areaL[Math.floor(y) * this.n + Math.floor(x)]) { x = (c % this.n) + 0.5; y = Math.floor(c / this.n) + 0.5; }
    Object.assign(r, { gone: false, o, x, y, px: x, py: y, hx: x, hy: y, tgt: 0, path: [], ask: false, v: 0, ord: { k: 'guard' }, next: [] }); r.hp = Math.max(r.hp, 1);
    this.join(r); return r;
  }
  /** Works out again which cells can reach each other, and which land and which sea is the largest. */
  areas() { this.dirty = false; this.mainL = this.paths.label(this.walk, this.areaL); this.mainS = this.paths.label(this.sail, this.areaS); this.mainG = this.paths.label(this.glide, this.areaG); }
  /** The cells a kind of unit may use, and their areas. */
  realm(d: Def): [Uint8Array, Uint16Array] { return d.hover ? [this.glide, this.areaG] : d.kind === 'sea' ? [this.sail, this.areaS] : [this.walk, this.areaL]; }
  mainArea() { return this.mainL; }

  // ---------------------------------------------------------------- one tick
  step() {
    this.tick++;
    if (this.ev.length > 4000) this.ev.length = 0;
    const es = this.ents;
    for (const e of es) { e.px = e.x; e.py = e.y; e.pz = e.z; e.pa = e.a; e.pta = e.ta; }
    if (this.dirty) this.areas();
    this.sort();
    if (this.tick % 5 === 0) this.census();
    for (const p of this.players) { if (p.dead) continue; runLines(this, p); tickPowers(this, p); if (p.brain && !this.over) think(this, p); }
    solvePaths(this);
    for (let i = 0, k = es.length; i < k; i++) { const e = es[i]; if (e.gone) continue; if (e.cx !== undefined) tickBuilding(this, e); else tickUnit(this, e); }
    this.jostle();
    tickShots(this); tickStrikes(this); tickMode(this);
    if (this.tick % 6 === 0) this.reveal();
    this.grow();
    if (es.some(e => e.gone)) this.ents = es.filter(e => !e.gone);
    if (this.tick % 20 === 0) this.judge();
  }

  /** Files the units by cell, to find neighbours quickly. */
  private sort() {
    this.heads.fill(-1); this.crowd.fill(0); this.after.length = this.ents.length;
    for (let i = 0; i < this.ents.length; i++) {
      const e = this.ents[i]; if (e.gone || e.cx !== undefined || e.z > 0.4 || e.prey) continue;
      const c = this.field.cell(e.x, e.y); this.after[i] = this.heads[c]; this.heads[c] = i;
      if (e.still > 6 && !e.leave) this.crowd[c] = 1;
    }
  }
  /** Calls f for every ground unit near a point. */
  near(x: number, y: number, r: number, f: (e: Ent) => void) {
    const n = this.n, X = Math.floor(x), Y = Math.floor(y), k = Math.ceil(r);
    for (let j = Math.max(0, Y - k); j <= Math.min(n - 1, Y + k); j++) for (let i = Math.max(0, X - k); i <= Math.min(n - 1, X + k); i++) for (let q = this.heads[j * n + i]; q >= 0; q = this.after[q]) { const e = this.ents[q]; if (!e.gone && dist(x, y, e.x, e.y) <= r) f(e); }
  }

  passable(e: Ent, x: number, y: number) {
    if (x < 0 || y < 0 || x >= this.n || y >= this.n) return false;
    const c = Math.floor(y) * this.n + Math.floor(x); return this.realm(DEFS[e.t])[0][c] === 1;
  }
  shift(e: Ent, dx: number, dy: number) {
    if (e.z > 0.4) { const f = this.field, { x, y } = e; if (f.within(x + dx, y + dy, 0)) { e.x += dx; e.y += dy; } else if (f.within(x + dx, y, 0)) e.x += dx; else if (f.within(x, y + dy, 0)) e.y += dy; return; } // slides along the edge of the map
    const inside = this.passable(e, e.x, e.y);
    if (!inside || this.passable(e, e.x + dx, e.y)) e.x = clamp(e.x + dx, 0.5, this.n - 0.5);
    if (!inside || this.passable(e, e.x, e.y + dy)) e.y = clamp(e.y + dy, 0.5, this.n - 0.5);
  }
  /** Units push each other aside instead of overlapping. Tanks roll over enemy soldiers. */
  private jostle() {
    const { ents, n } = this, wide = this.field.naval ? 2 : 1;
    for (let i = 0; i < ents.length; i++) {
      const a = ents[i]; if (a.gone || a.cx !== undefined || a.leave || a.prey) continue;
      const da = DEFS[a.t];
      if (a.z > 0.4) { if (a.t === 'kestrel') continue; for (let q = i + 1; q < ents.length; q++) { const b = ents[q]; if (b.gone || b.z <= 0.4 || b.t === 'kestrel' || b.cx !== undefined || Math.abs(a.z - b.z) > 1) continue; this.part(a, b, da, DEFS[b.t]); } continue; }
      const X = Math.floor(a.x), Y = Math.floor(a.y);
      for (let y = Math.max(0, Y - wide); y <= Math.min(n - 1, Y + wide); y++) for (let x = Math.max(0, X - wide); x <= Math.min(n - 1, X + wide); x++) for (let q = this.heads[y * n + x]; q >= 0; q = this.after[q]) {
        const b = ents[q]; if (q <= i || b.gone || b.leave || b.z > 0.4 || b.prey) continue; this.part(a, b, da, DEFS[b.t]);
      }
    }
  }
  private part(a: Ent, b: Ent, da: Def, db: Def) {
    const rr = (da.r! + db.r!) * 0.94, dx = b.x - a.x, dy = b.y - a.y, d2 = dx * dx + dy * dy; if (d2 >= rr * rr) return;
    if (this.foes(a.o, b.o)) for (const [t, i, dt, di] of [[a, b, da, db], [b, a, db, da]] as const) if (dt.crusher && di.kind === 'inf' && !di.tough && !di.fly && t.v > 0.02) { this.ev.push({ k: 'fx', f: 'crush', x: i.x, y: i.y }); this.kill(i, t, t.o, 'crush'); return; }
    const d = Math.sqrt(d2) || 0.01, nx = dx / d || 1, ny = dy / d, ov = rr - d, ma = a.v > 0.01, mb = b.v > 0.01;
    // the heavier and the busier one moves less
    const fix = (e: Ent) => (e.dug || (e.st === 3 && e.ord.k === 'mine') ? 0.02 : 1), ia = fix(a) / (da.r! * da.r!), ib = fix(b) / (db.r! * db.r!), s = Math.min(ov, 0.12) / (ia + ib) * 0.8;
    const side = 0.45; // keep right, so that two columns pass each other
    this.shift(a, (-nx + (ma ? -ny * side : 0)) * s * ia, (-ny + (ma ? nx * side : 0)) * s * ia);
    this.shift(b, (nx + (mb ? ny * side : 0)) * s * ib, (ny + (mb ? -nx * side : 0)) * s * ib);
  }

  /** Counts what every player owns. */
  census() {
    for (const p of this.players) {
      const roles: Record<Role, number> = { hq: 0, power: 0, refinery: 0, barracks: 0, factory: 0, radar: 0, depot: 0, lab: 0, yard: 0 }, count: Record<string, number> = {}; let power = 0, drain = 0;
      for (const b of this.blds[p.id + 1]) { const d = DEFS[b.t]; if (b.up || b.sell) continue; count[b.t] = (count[b.t] ?? 0) + 1; if (d.role) roles[d.role]++; if (d.power) { if (d.power > 0) power += d.power * (0.4 + 0.6 * b.hp / b.max); else drain -= d.power; } }
      if ((p.dark ?? 0) > this.tick) power = 0;
      for (const u of this.units[p.id + 1]) { count[u.t] = (count[u.t] ?? 0) + 1; for (const c of u.cargo ?? []) count[c.t] = (count[c.t] ?? 0) + 1; }
      const low = p.drain > p.power, radar = p.radar;
      Object.assign(p, { roles, count, power: Math.round(power), drain }); p.radar = roles.radar > 0 && drain <= power;
      if (p.human) { if (drain > power && !low) this.say(p.id, 'Low power', undefined, undefined, undefined, 20); if (p.radar && !radar) this.say(p.id, 'Radar online'); if (!p.radar && radar) this.say(p.id, 'Radar offline'); }
    }
  }
  /** 1 with enough power, down to 0.5 without. */
  watt(p: Player) { return p.drain <= p.power ? 1 : clamp(p.power / p.drain, 0.5, 0.9); }
  powered(p: Player) { return p.drain <= p.power; }

  /** Lifts the shroud around the units of the people who play. */
  reveal() {
    for (const p of this.players) {
      if (!p.human) continue;
      const fog = this.setup.fog; if (fog) (p.vis ??= new Uint8Array(this.n * this.n)).fill(0); if (this.setup.open) p.seen.fill(1);
      if (p.count.c_uplink && this.powered(p)) { p.seen.fill(1); if (fog) p.vis!.fill(1); }
      for (const q of this.players) if (q.team === p.team) for (const l of [this.units[q.id + 1], this.blds[q.id + 1]]) for (const e of l) if (fog || e.still < 12 || this.tick < 40 || e.up || this.tick % 60 === 0) this.look(p, e.x, e.y, DEFS[e.t].sight + (e.cx !== undefined ? 1 : 0.4));
    }
  }
  look(p: Player, x: number, y: number, r: number) {
    const n = this.n, X = Math.floor(x), Y = Math.floor(y), k = Math.ceil(r), r2 = r * r;
    for (let j = Math.max(0, Y - k); j <= Math.min(n - 1, Y + k); j++) for (let i = Math.max(0, X - k); i <= Math.min(n - 1, X + k); i++) if ((i + 0.5 - x) ** 2 + (j + 0.5 - y) ** 2 <= r2) { p.seen[j * n + i] = 1; if (p.vis) p.vis[j * n + i] = 1; }
  }

  /** Drills press new ore out of the ground. */
  /** New ore comes up around the drills, so that a long battle never runs dry. */
  private grow() {
    if (this.tick % 14) return; const { field: f, n } = this, turn = this.tick / 14;
    f.drills.forEach(([x, y], q) => {
      if ((turn + q) % 2) return;
      for (let k = 0; k < 6; k++) {
        const a = this.rng.range(0, 6.2832), r = this.rng.range(1, 5), i = Math.floor(y + 0.5 + Math.sin(a) * r) * n + Math.floor(x + 0.5 + Math.cos(a) * r);
        if (f.land[i] && f.inside[i] && !this.bld[i] && this.walk[i] && f.ore[i] < ORE_MAX && !f.pave[i]) { f.ore[i]++; break; }
      }
    });
  }

  private judge() {
    if (this.over || this.setup.mode === 'demo') return;
    for (const p of this.players) {
      if (p.dead || p.swarm) continue;
      const alive = this.blds[p.id + 1].some(b => !isWall(b.t) && DEFS[b.t].side !== 'civil') || this.units[p.id + 1].some(u => u.t.endsWith('_mhq'));
      if (alive || (this.setup.mode === 'mission' && this.units[p.id + 1].length > 0 && !p.brain)) continue;
      p.dead = true; for (const e of [...this.units[p.id + 1]]) this.kill(e); for (const b of [...this.blds[p.id + 1]]) if (DEFS[b.t].side === 'civil') this.give(b, -1); else this.kill(b);
      for (const q of this.players) if (q.human && q !== p) this.say(q.id, 'Enemy defeated', undefined, undefined, p.name);
    }
    if (this.setup.mode === 'mission' || this.setup.mode === 'defend') { const me = this.players[this.me]; if (me?.dead) this.end(false); return; }
    const teams = new Set(this.players.filter(p => !p.dead).map(p => p.team)), me = this.players[this.me];
    if (me ? me.dead || teams.size < 2 : teams.size < 2) this.end(me ? !me.dead : true);
  }
  end(win: boolean) { if (this.over) return; this.over = { win, at: this.tick }; this.say(this.me, win ? 'Mission accomplished' : 'Mission failed'); }
}

const line = (): Line => ({ q: [], t: 0, paid: 0, hold: false, done: false });
export function newPlayer(id: number, name: string, side: Player['side'], color: number, team: number, human: boolean, lvl: number, credits: number, cells: number): Player {
  return { id, name, side, color, team, human, lvl, credits, power: 0, drain: 0, radar: false, dead: false, lines: { bld: line(), def: line(), inf: line(), veh: line(), air: line(), sea: line() },
    roles: { hq: 0, power: 0, refinery: 0, barracks: 0, factory: 0, radar: 0, depot: 0, lab: 0, yard: 0 }, count: {}, sw: {}, seen: new Uint8Array(cells), ban: [], alarm: { x: 0, y: 0, at: -9999 }, said: {},
    stats: { made: 0, built: 0, lost: 0, lostB: 0, kills: 0, razed: 0, ore: 0 }, brain: human ? undefined : newBrain() };
}
export const newBrain = (): Brain => ({ wave: 0, at: 0, squads: [], gx: 0, gy: 0, plan: 0, jets: 0, eng: 0, look: 0 });

/** Cells between land and water that are flat enough for a hover craft. */
function shore(f: Field) {
  const { n, h } = f, N = n + 1, out = new Uint8Array(n * n);
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const i = y * n + x; if (!f.inside[i] || f.land[i] || f.water[i] || f.tree[i]) continue; const q = [h[y * N + x], h[y * N + x + 1], h[(y + 1) * N + x], h[(y + 1) * N + x + 1]], lo = Math.min(...q), hi = Math.max(...q); if (lo < SEA + 0.05 && hi < SEA + 0.85) out[i] = 1; }
  return out;
}

/** Distance from a point to the edge of a building, or to the middle of a unit. */
export function gapTo(x: number, y: number, t: Ent) {
  if (t.cx === undefined) return dist(x, y, t.x, t.y);
  const d = DEFS[t.t], dx = Math.max(t.cx - x, 0, x - t.cx - d.w!), dy = Math.max(t.cy! - y, 0, y - t.cy! - d.h!); return Math.sqrt(dx * dx + dy * dy);
}
export const queued = (p: Player, id: string) => { const l = p.lines[lineOf(DEFS[id]) as LineId]; return l.q.filter(q => q === id).length; };
export type { PowerId };
