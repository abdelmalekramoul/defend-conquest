import assert from 'node:assert/strict';
import test from 'node:test';
import { MAPS, randomMap, type MapSpec } from '../src/data/maps.ts';
import { MISSIONS } from '../src/data/missions.ts';
import { DEFS, TICKS, buildSeconds } from '../src/data/rules.ts';
import { read, write } from '../src/game/save.ts';
import { command } from '../src/game/commands.ts';
import { canPlace, order, place } from '../src/sim/base.ts';
import type { Seat, Setup } from '../src/sim/state.ts';
import { launch } from '../src/sim/powers.ts';
import { canEnter, deploy, setOrder } from '../src/sim/units.ts';
import { newBrain, World } from '../src/sim/world.ts';

const seat = (i: number, human = false, lvl = 1): Seat => ({ side: i % 2 ? 'dominion' : 'coalition', color: i, human, lvl, team: i, name: `Player ${i + 1}` });
const battle = (map: MapSpec, seats: Seat[], d: Partial<Setup> = {}) => new World({ mode: 'conquest', map, seats, credits: 10000, supers: true, crates: true, fog: false, escort: 4, waves: 0, seed: 3, ...d });
const run = (w: World, ticks: number, stop?: () => boolean) => { for (let i = 0; i < ticks && !w.over && !stop?.(); i++) { w.step(); w.ev.length = 0; } };
const minutes = (n: number) => n * 60 * TICKS;
/** What a match looks like, in one line. */
const print = (w: World) => `${w.tick} ${w.players.map(p => Math.round(p.credits)).join()} ${w.ents.map(e => `${e.t}${e.o}:${e.x.toFixed(3)},${e.y.toFixed(3)},${e.hp.toFixed(1)}`).join(' ')}`;
const open = () => { const w = battle(MAPS[0], [seat(0, true), seat(1)]), hq = w.units[1].find(e => e.t === 'c_mhq')!; run(w, 2); deploy(w, hq); run(w, 80); return w; };
/** The first free place for a building close to the headquarters. */
const spot = (w: World, id: string): [number, number] => { const b = w.blds[1][0]; for (let r = 2; r < 12; r++) for (let y = -r; y <= r; y++) for (let x = -r; x <= r; x++) if (canPlace(w, 0, id, Math.floor(b.x) + x, Math.floor(b.y) + y)) return [Math.floor(b.x) + x, Math.floor(b.y) + y]; throw new Error(`no place for ${id}`); };

test('every battlefield joins all bases by land and gives each of them ore', () => {
  const list = [...MAPS, ...[1, 2, 3, 4, 5, 6].map(i => randomMap(i, i % 2 ? 2 : 4, (['green', 'snow', 'desert'] as const)[i % 3], 54 + i * 4))];
  for (const m of list) {
    const w = battle(m, Array.from({ length: m.players }, (_, i) => seat(i))), f = w.field, main = w.mainArea(); assert.equal(f.starts.length, m.players, m.name);
    for (const [x, y] of f.starts) {
      const c = w.paths.nearest(x, y, w.areaL, main); assert.ok(c >= 0 && Math.hypot((c % w.n) - x, Math.floor(c / w.n) - y) < 4, `${m.name}: a base is cut off`);
      let ore = 0; for (let i = 0; i < f.ore.length; i++) if (f.ore[i] && Math.hypot((i % w.n) - x, Math.floor(i / w.n) - y) < 22) ore += f.ore[i]; assert.ok(ore > 200, `${m.name}: only ${ore} ore at a base`);
    }
  }
});

test('a base grows from the Mobile HQ, one building at a time', () => {
  const w = open(), p = w.players[0]; assert.equal(w.blds[1][0].t, 'c_hq'); assert.ok(!order(w, p, 'c_factory'), 'a factory needs a refinery and barracks first');
  const before = p.credits; assert.ok(order(w, p, 'c_power')); run(w, minutes(1), () => p.lines.bld.done); assert.ok(p.lines.bld.done); assert.equal(Math.round(before - p.credits), DEFS.c_power.cost);
  assert.ok(!canPlace(w, 0, 'c_power', 3, 3), 'far from the base'); const [x, y] = spot(w, 'c_power'); assert.ok(place(w, p, 'c_power', x, y)); run(w, 80); assert.equal(p.power, DEFS.c_power.power);
});

test('haulers bring ore by themselves', () => {
  const w = open(), p = w.players[0]; for (const id of ['c_power', 'c_refinery']) { order(w, p, id); run(w, minutes(1), () => p.lines.bld.done); place(w, p, id, ...spot(w, id)); run(w, 80); }
  run(w, minutes(3)); assert.ok(p.stats.ore > 1000, `only ${p.stats.ore}`);
});

test('tanks fight, soldiers capture, and the dead are removed', () => {
  const w = battle(MAPS[0], [seat(0, true), seat(1, true)], { escort: 0 }), [x, y] = [w.n / 2, w.n / 2], at = (dx: number, dy: number): [number, number] => { const c = w.paths.nearest(x + dx, y + dy, w.areaL, w.mainArea()); return [(c % w.n) + 0.5, Math.floor(c / w.n) + 0.5]; };
  const mine = [0, 1, 2].map(i => w.spawn('lynx', 0, ...at(i * 1.5, 0), 0)), foe = w.spawn('bison', 1, ...at(4, 5), 0); for (const e of mine) setOrder(w, e, { k: 'attack', id: foe.id });
  run(w, minutes(1), () => !w.byId.has(foe.id)); assert.ok(!w.byId.has(foe.id)); assert.equal(w.players[0].stats.kills, 1); assert.equal(w.players[1].stats.lost, 1);
  const oil = w.blds[0].find(b => b.t === 'n_derrick'); if (!oil) return; const c = w.paths.nearest(oil.x + 3, oil.y + 3, w.areaL, w.mainArea()), eng = w.spawn('engineer', 0, (c % w.n) + 0.5, Math.floor(c / w.n) + 0.5, 0); setOrder(w, eng, { k: 'enter', id: oil.id }); run(w, minutes(1), () => oil.o === 0); assert.equal(oil.o, 0);
});

test('the same start gives the same battle', () => {
  const [a, b] = [0, 1].map(() => { const w = battle(MAPS[3], [seat(0), seat(1)]); run(w, minutes(6)); return print(w); }); assert.equal(a, b);
});

test('a saved battle goes on where it was', () => {
  const w = battle(MAPS[1], [seat(0, false, 2), seat(1, false, 2)]); run(w, minutes(8)); const v = read(write(w, 'Test')), who = (q: World) => q.ents.map(e => `${e.id} ${e.t} ${e.o}`).join(); assert.equal(who(v), who(w));
  v.ents.forEach((e, i) => { const q = w.ents[i]; assert.ok(Math.abs(e.x - q.x) + Math.abs(e.y - q.y) + Math.abs(e.hp - q.hp) < 0.01, e.t); }); assert.deepEqual(v.players.map(p => [p.power, p.drain, Math.round(p.credits)]), w.players.map(p => [p.power, p.drain, Math.round(p.credits)])); assert.deepEqual(v.field.ore, w.field.ore);
  run(v, minutes(4)); assert.ok(v.over || v.tick >= w.tick + minutes(4)); assert.ok(v.ents.every(e => Number.isFinite(e.x + e.y + e.hp)));
});

test('two computers fight until one of them has won', () => {
  const w = battle(MAPS[0], [seat(0), seat(1)], { seed: 1 }); run(w, minutes(45)); assert.ok(w.over, 'no winner after 45 minutes'); assert.equal(w.players.filter(p => !p.dead).length, 1); assert.ok(w.players.every(p => p.stats.ore > 10000));
});

test('in defend mode the waves come, and grow', () => {
  const w = battle(MAPS[0], [seat(0, true, 2), seat(1)], { mode: 'defend', waves: 3 }); let first = 0; w.players[0].brain = newBrain(); run(w, minutes(20), () => { if (w.mode.wave === 1 && !first) first = w.units[2].length; return false; }); assert.ok(first > 2); assert.ok(w.over || w.mode.wave >= 3);
});

for (const m of MISSIONS) test(`mission: ${m.name}`, () => {
  const w = new World({ mode: 'mission', credits: 5000, supers: true, crates: false, fog: false, escort: 0, waves: 0, seed: 77, ...m.setup, mission: m.id, seats: m.seats }), main = w.mainArea(); assert.ok(w.mode.goals.length > 0); assert.ok(w.units[1].length > 0);
  const c = w.units[1].find(e => DEFS[e.t].gun && DEFS[e.t].kind !== 'sea')!; for (const b of w.blds[2]) assert.ok(w.paths.nearest(b.x, b.y, w.areaL, main) >= 0, `${b.t} cannot be reached`); assert.equal(w.areaL[w.field.cell(c.x, c.y)], main);
  run(w, minutes(2)); assert.ok(!w.over, 'over after two minutes of doing nothing');
});

/** Two players and an empty field, with places that can be walked on around the middle. */
const field = (map = MAPS[0]) => { const w = battle(map, [seat(0, true), seat(1, true)], { escort: 0, crates: false }), at = (dx: number, dy: number): [number, number] => { const c = w.paths.nearest(w.n / 2 + dx, w.n / 2 + dy, w.areaL, w.mainArea()); return [(c % w.n) + 0.5, Math.floor(c / w.n) + 0.5]; }; return { w, at }; };
/** Raises a building on flat ground near the middle. */
const raise = (w: World, id: string, o: number, dx = 0, dy = 0) => { const d = DEFS[id], c = w.n / 2; for (let r = 0; r < 26; r++) for (let y = -r; y <= r; y++) for (let x = -r; x <= r; x++) { const X = Math.floor(c + dx + x), Y = Math.floor(c + dy + y); let ok = true; for (let j = -1; j <= d.h! && ok; j++) for (let i = -1; i <= d.w! && ok; i++) { const q = (Y + j) * w.n + X + i; if (!w.field.ok(X + i, Y + j) || w.bld[q] || !w.field.flat[q] || !w.walk[q]) ok = false; } if (ok) { const b = w.raise(id, o, X, Y, true); w.areas(); w.census(); return b; } } throw new Error(id); };

test('everything is built within half a minute', () => { for (const d of Object.values(DEFS)) if (d.tab) assert.ok(buildSeconds(d) <= 28 && buildSeconds(d) > 0, d.id); });

test('a psion takes over a tank and loses it when he dies', () => {
  const { w, at } = field(), t = w.spawn('lynx', 0, ...at(0, 0)), e = w.spawn('psion', 1, ...at(3, 0)); setOrder(w, e, { k: 'attack', id: t.id }); run(w, 100, () => t.o === 1); assert.equal(t.o, 1); w.kill(e); assert.equal(t.o, 0); assert.ok(w.units[1].includes(t));
});

test('a phase trooper jumps to his target and erases it', () => {
  const { w, at } = field(), t = w.spawn('bison', 1, ...at(6, 6)), e = w.spawn('phaser', 0, ...at(-6, -6)); w.players[1].human = true; t.ord = { k: 'guard' }; setOrder(w, e, { k: 'attack', id: t.id }); run(w, minutes(1), () => !w.byId.has(t.id)); assert.ok(!w.byId.has(t.id)); assert.ok(w.byId.has(e.id));
});

test('medics heal soldiers and repair rigs repair tanks', () => {
  const { w, at } = field(), [x, y] = at(0, 0), s = w.spawn('ranger', 0, x, y), t = w.spawn('lynx', 0, ...at(2, 0)); s.hp = 20; t.hp = 50; w.spawn('medic', 0, ...at(0, 2)); w.spawn('mender', 0, ...at(3, 2)); run(w, minutes(0.5)); assert.ok(s.hp > 140, `${s.hp}`); assert.ok(t.hp > 300, `${t.hp}`);
});

test('an infiltrator steals credits and cuts the power', () => {
  const { w } = field(), r = raise(w, 'd_refinery', 1), p = raise(w, 'd_power', 1, 8), before = w.players[0].credits; for (const b of [r, p]) { const c = w.paths.nearest(b.x + 4, b.y + 4, w.areaL, w.mainArea()), e = w.spawn('spy', 0, (c % w.n) + 0.5, Math.floor(c / w.n) + 0.5); assert.ok(canEnter(w, e, b)); setOrder(w, e, { k: 'enter', id: b.id }); run(w, minutes(1), () => !w.byId.has(e.id)); }
  assert.ok(w.players[0].credits > before + 3000); w.census(); assert.equal(w.players[1].power, 0);
});

test('a shield generator takes the damage for its neighbours', () => {
  const { w } = field(), b = raise(w, 'c_shield', 0), n = raise(w, 'c_barracks', 0, 3), far = raise(w, 'c_power', 0, -9); run(w, minutes(1)); assert.ok(far.hp > 0); w.hurt(n, 300, 'blast', undefined, 1); assert.equal(n.hp, n.max); w.hurt(n, 3000, 'blast', undefined, 1); assert.ok(n.hp < n.max); assert.equal(b.charged, 0);
});

test('a hover transport brings a tank over the water', () => {
  const m = MAPS.find(q => q.lake > 0)!, { w } = field(m), n = w.n; let from = -1, to = -1; for (let c = 0; c < n * n; c++) if (w.areaL[c] === w.mainL && w.areaG[c] === w.mainG) { const beach = [1, -1, n, -n].some(d => w.areaG[c + d] && !w.areaL[c + d]); if (beach && from < 0) from = c; if (beach) to = c; }
  assert.ok(from >= 0, 'no beach'); const p = (c: number): [number, number] => [(c % n) + 0.5, Math.floor(c / n) + 0.5], h = w.spawn('hover', 0, ...p(from)), t = w.spawn('lynx', 0, ...p(w.paths.nearest(...p(from), w.areaL, w.mainL))); setOrder(w, t, { k: 'enter', id: h.id }); run(w, minutes(0.5), () => !!h.cargo!.length); assert.equal(h.cargo!.length, 1);
  let wet = false; setOrder(w, h, { k: 'move', x: p(to)[0], y: p(to)[1] }); for (let i = 0; i < 2400 && h.ord.k !== 'guard'; i++) { w.step(); if (w.field.water[w.field.cell(h.x, h.y)]) wet = true; } assert.ok(wet, 'never on the water'); assert.ok(Math.hypot(h.x - p(to)[0], h.y - p(to)[1]) < 2.5, 'did not arrive'); deploy(w, h); assert.equal(h.cargo!.length, 0); assert.ok(w.byId.has(t.id));
});

test('paratroopers land where they were called', () => {
  const { w, at } = field(); raise(w, 'd_radar', 1); const p = w.players[1], [x, y] = at(6, 6); run(w, 50); p.sw.drop = 1e9; assert.ok(launch(w, p, 'drop', x, y)); run(w, 260); const l = w.units[2].filter(e => DEFS[e.t].kind === 'inf'); assert.ok(l.length >= 8, `${l.length}`); for (const e of l) assert.ok(e.z === 0 && Math.hypot(e.x - x, e.y - y) < 9, `${e.t} ${e.z} ${e.x - x} ${e.y - y}`);
});

test('drones of a carrier fly out, hit and come back', () => {
  const m = MAPS.find(q => q.lake > 0)!, { w } = field(m), n = w.n, sea = [...w.areaS.keys()].filter(c => w.areaS[c] === w.mainS), p = (c: number): [number, number] => [(c % n) + 0.5, Math.floor(c / n) + 0.5];
  const beach = [...w.areaL.keys()].find(c => w.areaL[c] === w.mainL && sea.some(q => { const [a, b] = p(q), [x, y] = p(c), d = Math.hypot(a - x, b - y); return d > 6 && d < 13; }))!, [x, y] = p(beach), s = w.spawn('carrier', 0, ...p(sea.find(q => { const [a, b] = p(q), d = Math.hypot(a - x, b - y); return d > 6 && d < 13; })!)), t = w.spawn('behemoth', 1, x, y);
  setOrder(w, s, { k: 'attack', id: t.id }); run(w, 200, () => w.shots.length > 0); assert.ok(w.shots.length > 0); run(w, minutes(1), () => t.hp < t.max); assert.ok(t.hp < t.max); assert.ok(w.shots.some(q => q.dmg === 0));
});

test('a group in the air arrives and stops, also next to the edge of the map', () => {
  for (const [map, id, x, y, X, Y] of [['cross', 'skyranger', 69.5, 79.5, 137.5, 59.5], ['harbor', 'airship', 30.5, 81.5, 67.5, 148.5]] as const) {
    const w = battle(MAPS.find(m => m.id === map)!, [seat(0, true), { ...seat(1, true), team: 0 }], { mode: 'demo', escort: 0, crates: false }), l = [0, 1, 2].map(i => w.spawn(id, 0, x + i * 0.3 - 0.3, y + i * 0.2, 0)); command(w, 0, l, { c: 'move', k: 'move' }, X, Y);
    run(w, minutes(3), () => l.every(e => e.ord.k === 'guard')); for (const e of l) { assert.equal(e.ord.k, 'guard', id); assert.ok(Math.hypot(e.x - X, e.y - Y) < 5, id); }
  }
});
