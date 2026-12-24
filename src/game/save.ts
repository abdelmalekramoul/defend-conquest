import type { Ent, Player, Setup, Shot, Strike } from '../sim/state.ts';
import type { ModeState } from '../sim/modes.ts';
import { World } from '../sim/world.ts';
import { DEFS } from '../data/rules.ts';

/** Long rows of small numbers, written as "value*count". */
const pack = (a: Uint8Array) => { let s = ''; for (let i = 0; i < a.length;) { let k = i; while (k < a.length && a[k] === a[i]) k++; s += `${a[i].toString(36)}*${(k - i).toString(36)},`; i = k; } return s; };
const unpack = (s: string, a: Uint8Array) => { let i = 0; for (const p of s.split(',')) { if (!p) continue; const [v, n] = p.split('*'), k = parseInt(n, 36); a.fill(parseInt(v, 36), i, i + k); i += k; } };

interface Data {
  v: 1; at: number; name: string; setup: Setup; tick: number; nextId: number; s: number; ents: Ent[]; players: (Omit<Player, 'seen' | 'vis'> & { seen: string })[]; shots: Shot[]; strikes: Strike[]; fuses: World['fuses']; rads: World['rads']; crates: World['crates']; mode: ModeState; over: World['over']; ore: string; gem: string;
}
export function write(w: World, name: string): string {
  const d: Data = { v: 1, at: Date.now(), name, setup: w.setup, tick: w.tick, nextId: w.nextId, s: w.rng.s, ents: w.ents.filter(e => !e.gone), players: w.players.map(p => ({ ...p, seen: pack(p.seen), vis: undefined })), shots: w.shots, strikes: w.strikes, fuses: w.fuses, rads: w.rads, crates: w.crates, mode: w.mode, over: w.over, ore: pack(w.field.ore), gem: pack(w.field.gem) };
  return JSON.stringify(d, (_, v) => (typeof v === 'number' && !Number.isInteger(v) ? Math.round(v * 1e5) / 1e5 : v));
}
export function read(text: string): World {
  const d = JSON.parse(text) as Data; if (d.v !== 1) throw new Error('unknown version');
  const w = new World(d.setup, false); Object.assign(w, { tick: d.tick, nextId: d.nextId, shots: d.shots, strikes: d.strikes, fuses: d.fuses, rads: d.rads, crates: d.crates, mode: d.mode, over: d.over }); w.rng.s = d.s;
  d.players.forEach((p, i) => { const q = w.players[i], seen = q.seen; Object.assign(q, p); q.seen = seen; q.vis = undefined; unpack(p.seen, seen); }); unpack(d.ore, w.field.ore); unpack(d.gem, w.field.gem);
  // a path is worked out again from where the unit stands
  for (const e of d.ents) { w.join(e); if (e.cx !== undefined) w.occupy(e); else if (e.ask) w.asks.push(e.id); else if (e.pi < e.path.length && !DEFS[e.t].fly) { e.ask = true; w.asks.push(e.id); } }
  w.census(); w.reveal(); return w;
}

const KEY = 'defend-conquest', slot = (i: number | string) => `${KEY}-save-${i}`;
export const saveTo = (i: number | string, w: World, name: string) => { try { localStorage.setItem(slot(i), write(w, name)); return true; } catch { return false; } };
export const loadFrom = (i: number | string) => { const t = localStorage.getItem(slot(i)); return t ? read(t) : null; };
export const drop = (i: number | string) => localStorage.removeItem(slot(i));
/** Names and dates of what is saved, newest first. */
export const saves = () => ['auto', 1, 2, 3, 4, 5].map(i => { const t = localStorage.getItem(slot(i)); if (!t) return { i, name: '', at: 0, tick: 0 }; const at = Number(/"at":(\d+)/.exec(t)?.[1] ?? 0), name = JSON.parse(/"name":("(?:[^"\\]|\\.)*")/.exec(t)?.[1] ?? '""') as string, tick = Number(/"tick":(\d+)/.exec(t)?.[1] ?? 0); return { i, name, at, tick }; });

/** How fast the clock of the game can run. */
export const SPEEDS = [0.5, 0.75, 1, 1.25, 1.5, 2, 3, 4];
/** Settings and progress stay in the browser. */
export interface Options { sound: number; music: number; voice: number; speed: number; pointer: number; scroll: number; quality: number; right: boolean; edge: boolean; ui: number; tips: boolean; done: string[]; last?: Partial<Record<string, unknown>> }
const FIRST: Options = { sound: 0.8, music: 0.55, voice: 0.9, speed: 1, pointer: 0.6, scroll: 1, quality: 1, right: false, edge: true, ui: Math.min(1.5, Math.max(1, Math.round((globalThis.innerHeight ?? 720) / 90) / 10)), tips: true, done: [] };
export const options: Options = (() => { try { return { ...FIRST, ...JSON.parse(localStorage.getItem(KEY) ?? '{}') }; } catch { return { ...FIRST }; } })();
export const keep = () => { try { localStorage.setItem(KEY, JSON.stringify(options)); } catch { /* private window */ } };
