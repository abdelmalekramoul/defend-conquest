import { DEFS, TICKS, type Side } from '../data/rules.ts';
import { dist } from '../core/math.ts';
import { MISSIONS } from '../data/missions.ts';
import type { Ent, Player } from './state.ts';
import { setOrder, spread } from './units.ts';
import { site, squads } from './brain.ts';
import type { World } from './world.ts';

/** Things to do in a mission. `n` counts up to `of`. */
export interface Goal { text: string; done: boolean; n?: number; of?: number; bonus?: boolean; lost?: boolean }
export interface ModeState { wave: number; at: number; left: number; goals: Goal[]; step: number; data?: Record<string, number> }

/** Seats sit opposite each other when there are fewer players than corners. */
export const seatOrder = (w: World) => { const k = w.field.starts.length, o = k > 2 ? [0, 2, 1, 3] : [0, 1], r = w.setup.mode === 'conquest' ? w.setup.seed % k : 0; return o.map(i => (i + r) % k); };
export const startOf = (w: World, seat: number) => w.field.starts[seatOrder(w)[seat]];

export function startMode(w: World) {
  const { mode } = w.setup; w.areas();
  if (mode === 'mission') { MISSIONS.find(m => m.id === w.setup.mission)!.start(w); return; }
  w.players.forEach((p, i) => {
    if (mode === 'defend' && !p.human) { p.swarm = true; return; }
    if (mode === 'demo') { settleBase(w, p, i, ['hq', 'power', 'refinery', 'barracks', 'factory', p.side === 'coalition' ? 'c_air' : 'd_radar', 'power', 'power', 'lab', p.side === 'coalition' ? 'c_tower' : 'd_coil', p.side === 'coalition' ? 'c_gun' : 'd_gun', 'depot', 'refinery']); return; }
    const [x, y] = startOf(w, i), a = Math.atan2(w.n / 2 - y, w.n / 2 - x); w.spawn(`${p.side[0]}_mhq`, p.id, x, y, a); troops(w, p, x, y, escort(p.side, w.setup.escort), a);
  });
  if (mode === 'defend') { w.mode.at = (w.players[w.me].lvl > 1 ? 3 : 4) * 60 * TICKS; w.mode.goals = [{ text: 'Survive all waves', done: false, n: 0, of: w.setup.waves }]; }
}
const escort = (s: Side, n: number): string[] => { const out: string[] = []; for (let i = 0; i < n; i++) out.push(s === 'coalition' ? ['ranger', 'ranger', 'lynx', 'ranger', 'falcon', 'lynx'][i % 6] : ['trooper', 'trooper', 'bison', 'trooper', 'flaktrack', 'trooper'][i % 6]); return out; };
export function troops(w: World, p: Player, x: number, y: number, list: string[], a = Math.PI / 4): Ent[] {
  const l = list.map(t => w.spawn(t, p.id, x, y, a)), pos = spread(w, l, x + 2.5, y + 2.5); l.forEach((e, i) => { e.x = e.px = e.hx = pos[i][0]; e.y = e.py = e.hy = pos[i][1]; }); return l;
}
/** A ready base. Names without a side ("power") take the side of the player. */
export function settleBase(w: World, p: Player, seat: number, list: string[], at?: [number, number]) {
  const [x, y] = at ?? startOf(w, seat), s = p.side[0];
  for (const t of list) { const id = DEFS[t] ? t : `${s}_${t}`, c = { x, y }, q = t === 'hq' ? site(w, p, id, c, true) : site(w, p, id, c, true); if (q) { const b = w.raise(id, p.id, q[0], q[1], true); if (DEFS[id].role === 'refinery') w.spawn(`${s}_hauler`, p.id, b.cx! + 4.8, b.cy! + 1.5); if (DEFS[id].super) p.sw[DEFS[id].super!] = 0; if (DEFS[id].shield) b.charged = 0; } }
  w.areas(); w.census();
}

/** Who comes in which wave. Later waves bring heavier things, every fifth one something big. */
const LADDER: Record<Side, [string, number][]> = {
  coalition: [['ranger', 1], ['hound', 2], ['lynx', 2], ['falcon', 4], ['marksman', 5], ['skyranger', 6], ['rail', 7], ['wasp', 8], ['phantom', 8], ['helios', 9], ['phaser', 11]],
  dominion: [['trooper', 1], ['flaktrooper', 2], ['bison', 2], ['pyro', 3], ['flaktrack', 4], ['ripper', 5], ['shock', 6], ['tempest', 7], ['thunder', 7], ['vulture', 8], ['behemoth', 9], ['demo', 10], ['psion', 11], ['airship', 11]],
};
export function sendWave(w: World, p: Player, n: number, value: number, from: [number, number]) {
  const kinds = LADDER[p.side].filter(k => k[1] <= n), list: string[] = []; let left = value;
  if (n % 5 === 0) { const boss = p.side === 'coalition' ? (n > 5 ? 'helios' : 'phantom') : n > 5 ? 'airship' : 'behemoth'; for (let i = 0; i < Math.ceil(n / 7); i++) { list.push(boss); left -= DEFS[boss].cost * 0.6; } }
  while (left > 0 && list.length < 70) { const k = w.rng.chance(0.6) ? kinds[Math.max(0, kinds.length - 1 - w.rng.int(3))] : w.rng.pick(kinds); list.push(k[0]); left -= DEFS[k[0]].cost; }
  const l = troops(w, p, from[0] - 2.5, from[1] - 2.5, list), foe = w.players.find(q => w.foes(p.id, q.id) && !q.dead); if (!foe) return;
  const t = w.blds[foe.id + 1][0] ?? w.units[foe.id + 1][0]; if (!t) return;
  p.brain!.squads.push({ ids: l.map(e => e.id), x: t.x, y: t.y, gx: from[0], gy: from[1], at: w.tick, phase: 1, worth: value, foe: foe.id });
  const pos = spread(w, l, t.x, t.y); l.forEach((e, i) => setOrder(w, e, { k: 'hunt', x: pos[i][0], y: pos[i][1] })); w.ev.push({ k: 'fx', f: 'phase', x: from[0], y: from[1] });
}

export function tickMode(w: World) {
  const { mode, setup } = w;
  if (setup.crates && w.tick % (28 * TICKS) === 0 && w.crates.length < 6) dropCrate(w);
  if (w.crates.length) pickCrates(w);
  if (setup.mode === 'demo') { if (w.tick % 1200 === 0) for (const p of w.players) p.credits = Math.max(p.credits, 6000); return; }
  if (setup.mode === 'mission') { if (w.tick % 10 === 0 && !w.over) MISSIONS.find(m => m.id === setup.mission)!.tick(w); return; }
  if (setup.mode !== 'defend' || w.over) return;
  const foe = w.players.find(p => p.swarm)!, me = w.players[w.me]; if (!foe || !me) return;
  mode.left = w.units[foe.id + 1].length;
  if (w.tick === mode.at - 30 * TICKS) w.say(me.id, 'Enemy wave approaching');
  if (w.tick >= mode.at && mode.wave < setup.waves) {
    mode.wave++; const hard = [0.6, 0.9, 1.25, 1.7][foe.lvl], starts = w.field.starts.filter((_, i) => i !== seatOrder(w)[0]), v = (500 + mode.wave * 620 + mode.wave ** 2 * 34) * hard, k = mode.wave > 6 && starts.length > 1 ? 2 : 1;
    for (let i = 0; i < k; i++) sendWave(w, foe, mode.wave, v / k, starts[(mode.wave + i) % starts.length]);
    mode.at = w.tick + Math.round((80 - Math.min(25, mode.wave)) * TICKS); w.say(me.id, 'Wave', undefined, undefined, String(mode.wave)); me.credits += 150 + mode.wave * 50;
  }
  mode.goals[0].n = Math.max(0, mode.wave - (mode.left > 0 ? 1 : 0));
  if (mode.wave >= setup.waves && mode.left === 0) { mode.goals[0].done = true; w.end(true); }
  // a base without buildings is lost, whoever is still standing
}

// ---------------------------------------------------------------- crates
function dropCrate(w: World) { for (let i = 0; i < 30; i++) { const x = w.rng.int(w.n), y = w.rng.int(w.n), c = y * w.n + x; if (w.field.ok(x, y) && w.areaL[c] === w.mainArea() && w.walk[c] && !w.bld[c] && !w.field.ore[c]) { w.crates.push({ x: x + 0.5, y: y + 0.5 }); return; } } }
function pickCrates(w: World) {
  w.crates = w.crates.filter(c => {
    let who: Ent | undefined; w.near(c.x, c.y, 0.75, e => { if (e.o >= 0 && !w.players[e.o].swarm) who = e; }); if (!who) return true;
    const e = who, p = w.players[e.o], r = w.rng.int(6); let s = '';
    if (r < 2) { const n = 1000 + w.rng.int(3) * 500; p.credits += n; s = `+${n} credits`; w.ev.push({ k: 'fx', f: 'cash', x: c.x, y: c.y, n, o: e.o }); }
    else if (r === 2) { for (const u of w.units[e.o + 1]) u.hp = u.max; s = 'All units repaired'; }
    else if (r === 3) { w.near(c.x, c.y, 4, u => { if (u.o === e.o && u.vet < 2 && DEFS[u.t].gun) { u.vet++; u.xp = Math.max(u.xp, DEFS[u.t].cost * (u.vet === 1 ? 2.5 : 6)); w.ev.push({ k: 'fx', f: 'levelup', x: u.x, y: u.y, o: u.o }); } }); s = 'Units promoted'; }
    else if (r === 4) { w.spawn(p.side === 'coalition' ? 'lynx' : 'bison', e.o, c.x, c.y); s = 'A new tank'; }
    else { if (p.human) w.look(p, c.x, c.y, 26); s = 'Area revealed'; }
    w.ev.push({ k: 'fx', f: 'crate', x: c.x, y: c.y, o: e.o }); w.say(e.o, 'Crate', c.x, c.y, s); return false;
  });
}
export { dist, squads };
