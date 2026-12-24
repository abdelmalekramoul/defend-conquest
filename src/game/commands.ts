import { DEFS, bulk, isHauler, isWall } from '../data/rules.ts';
import { groundGun, visible, weaponFor } from '../sim/fight.ts';
import type { Ent, Order } from '../sim/state.ts';
import { canEnter, room, setOrder, spread, unload } from '../sim/units.ts';
import type { World } from '../sim/world.ts';

/** What the mouse pointer looks like. */
export type Cursor = 'arrow' | 'select' | 'move' | 'no' | 'attack' | 'far' | 'enter' | 'capture' | 'bomb' | 'repair' | 'sell' | 'deploy' | 'hunt' | 'mine' | 'rally' | 'target';
/** What a click would do right now. */
export interface Act { c: Cursor; k: 'none' | 'select' | 'move' | 'hunt' | 'attack' | 'shell' | 'enter' | 'mine' | 'dock' | 'deploy' | 'rally'; id?: number }

const makes = (e: Ent) => e.cx !== undefined && ['barracks', 'factory', 'yard', 'radar'].includes(DEFS[e.t].role ?? '') && e.t !== 'd_radar';
/** Can this one do something when D is pressed? */
export const canDeploy = (e: Ent) => e.t === 'ranger' || e.t === 'demo' || e.t === 'psion' || e.t.endsWith('_mhq') || (!!e.cargo?.length && !!DEFS[e.t].seats);

/** Works out what the click means for the selected units, like the pointer of the game shows it. */
export function intent(w: World, me: number, sel: Ent[], t: Ent | null, x: number, y: number, m: { ctrl?: boolean; hunt?: boolean; force?: boolean }): Act {
  const mine = sel.filter(e => e.o === me && !e.gone), units = mine.filter(e => e.cx === undefined);
  if (!mine.length) return t ? { c: 'select', k: 'select', id: t.id } : { c: 'arrow', k: 'none' };
  if (!units.length) { if (t) return mine.length === 1 && t.id === mine[0].id && canDeploy(t) ? { c: 'deploy', k: 'deploy' } : { c: 'select', k: 'select', id: t.id }; return mine.some(makes) ? { c: 'rally', k: 'rally' } : { c: 'arrow', k: 'none' }; }
  const f = w.field, c = f.ok(x, y) ? f.cell(x, y) : -1, armed = units.some(e => DEFS[e.t].gun), p = w.players[me];
  if (m.hunt) return { c: 'hunt', k: 'hunt' };
  if (m.ctrl && armed) return t ? { c: 'attack', k: 'attack', id: t.id } : { c: 'attack', k: 'shell' };
  if (t && visible(w, me, t)) {
    const td = DEFS[t.t], foe = w.foes(me, t.o);
    if (t.o === me && units.length === 1 && t.id === units[0].id) return canDeploy(t) ? { c: 'deploy', k: 'deploy' } : { c: 'select', k: 'select', id: t.id };
    if (units.some(e => canEnter(w, e, t))) { const e = units.find(q => canEnter(w, q, t))!; const bomb = foe && (e.t === 'agent' || e.t === 'major'); if (e.t === 'engineer' || e.t === 'spy' || bomb || !foe) return { c: bomb ? 'bomb' : e.t === 'spy' ? 'capture' : e.t === 'engineer' && !td.seats ? (t.o === me ? 'repair' : 'capture') : td.role === 'depot' ? 'repair' : 'enter', k: 'enter', id: t.id }; }
    if (t.o === me && td.role === 'refinery' && units.some(e => isHauler(e.t))) return { c: 'enter', k: 'dock', id: t.id };
    if (foe || (t.o < 0 && t.cx !== undefined && t.cargo?.length)) { if (units.some(e => weaponFor(e, t))) return { c: units.some(e => { const g = weaponFor(e, t); return g && Math.hypot(e.x - t.x, e.y - t.y) < g.range + 1; }) ? 'attack' : 'far', k: 'attack', id: t.id }; return { c: 'no', k: 'none' }; }
    if (t.o === me || w.players[t.o]?.team === p.team) return { c: 'select', k: 'select', id: t.id };
  }
  if (c < 0) return { c: 'no', k: 'none' };
  if (f.ore[c] && p.seen[c] && units.some(e => isHauler(e.t))) return { c: 'mine', k: 'mine' };
  const free = units.some(e => { const d = DEFS[e.t]; return d.fly || !p.seen[c] || w.realm(d)[0][c]; }); return { c: free ? 'move' : 'no', k: 'move' };
}

/** Gives the order to everybody who can follow it. */
export function command(w: World, me: number, sel: Ent[], a: Act, x: number, y: number, add = false) {
  const mine = sel.filter(e => e.o === me && !e.gone), units = mine.filter(e => e.cx === undefined && !e.prey), t = a.id ? w.byId.get(a.id) : undefined;
  const group = (list: Ent[], k: (e: Ent) => 'move' | 'hunt') => { const at = spread(w, list, x, y); list.forEach((e, i) => setOrder(w, e, { k: k(e), x: at[i][0], y: at[i][1] }, add)); };
  switch (a.k) {
    case 'rally': for (const b of mine) if (makes(b)) b.rally = [x, y]; return;
    case 'move': group(units, () => 'move'); return;
    case 'hunt': group(units, e => (DEFS[e.t].gun ? 'hunt' : 'move')); return;
    case 'shell': for (const e of units) if (groundGun(e)) setOrder(w, e, { k: 'shell', x, y }, add); return;
    case 'attack': if (t) for (const e of units) if (weaponFor(e, t)) setOrder(w, e, { k: 'attack', id: t.id }, add); return;
    case 'enter': if (t) { let left = DEFS[t.t].seats ? room(t) : 99; const hero = w.foes(me, t.o); for (const e of units) if (left > 0 && canEnter(w, e, t)) { setOrder(w, e, { k: 'enter', id: t.id }, add); left -= bulk(e.t); } else if (hero && weaponFor(e, t)) setOrder(w, e, { k: 'attack', id: t.id }, add); } return;
    case 'mine': for (const e of units) if (isHauler(e.t)) setOrder(w, e, { k: 'mine', x, y }, add); return;
    case 'dock': if (t) for (const e of units) if (isHauler(e.t)) { setOrder(w, e, { k: 'dock', id: t.id }); e.home = t.id; e.st = (e.bales ?? 0) > 0 ? 2 : 0; } return;
    case 'deploy': deployAll(w, me, mine); return;
    default:
  }
}
export function deployAll(w: World, me: number, sel: Ent[]) {
  const l = sel.filter(e => e.o === me && canDeploy(e) && (e.t !== 'demo' || sel.every(q => q.t === 'demo'))), r = l.filter(e => e.t === 'ranger'), dig = r.some(e => !e.dug);
  for (const e of l) if (e.t === 'ranger') { if (!!e.dug !== dig) setOrder(w, e, { k: 'deploy' }); } else if (e.cx !== undefined) unload(w, e); else setOrder(w, e, { k: 'deploy' });
}
export const stop = (w: World, me: number, sel: Ent[]) => { for (const e of sel) if (e.o === me && e.cx === undefined) { setOrder(w, e, { k: 'guard' }); e.hx = e.x; e.hy = e.y; } };
export const scatter = (w: World, me: number, sel: Ent[]) => { for (const e of sel) if (e.o === me && e.cx === undefined) { const a = Math.random() * 6.283, r = 1.5 + Math.random() * 2; setOrder(w, e, { k: 'move', x: e.x + Math.cos(a) * r, y: e.y + Math.sin(a) * r } as Order); } };
/** Units that react to a box drawn around them. */
export const boxable = (e: Ent, me: number) => e.o === me && e.cx === undefined && !e.prey && !e.leave && !e.gone;
export const pickable = (w: World, me: number, e: Ent) => !e.gone && !e.prey && (e.o === me || visible(w, me, e)) && !(e.cx !== undefined && isWall(e.t) && e.o !== me && !w.foes(me, e.o));
