import { MAPS, randomMap, type MapSpec } from '../data/maps.ts';
import { MISSIONS } from '../data/missions.ts';
import { COLORS, type Side } from '../data/rules.ts';
import type { Theme } from '../sim/field.ts';
import type { Seat, Setup } from '../sim/state.ts';
import { World } from '../sim/world.ts';
import { photos, type Sheet } from '../render/icons.ts';
import { Marks } from '../render/marks.ts';
import type { Quality } from '../render/stage.ts';
import { loadLight } from '../render/stock.ts';
import { View } from '../render/view.ts';
import { Demo } from './demo.ts';
import { Match } from './match.ts';
import { keep, loadFrom, options, saveTo } from './save.ts';
import { Sound } from './sound.ts';

export type Screen = 'boot' | 'title' | 'conquest' | 'defend' | 'missions' | 'load' | 'save' | 'settings' | 'help' | 'loading' | 'play' | 'pause' | 'end';
export interface Foe { side: Side | 'random'; lvl: number; team: number }
/** What is chosen on the screens before a match. */
export interface Plan { map: string; theme: Theme; size: number; players: number; seed: number; side: Side; color: number; foes: Foe[]; credits: number; supers: boolean; crates: boolean; sight: 'dark' | 'fog' | 'open'; escort: number; rush: number; waves: number; lvl: number }
export const FIRST: Plan = { map: 'valley', theme: 'green', size: 64, players: 2, seed: 1, side: 'coalition', color: 0, foes: [{ side: 'dominion', lvl: 0, team: 1 }, { side: 'random', lvl: 0, team: 2 }, { side: 'random', lvl: 0, team: 3 }], credits: 10000, supers: true, crates: true, sight: 'dark', escort: 6, rush: 1, waves: 15, lvl: 1 };
export const mapOf = (p: Plan): MapSpec => (p.map === 'random' ? randomMap(p.seed, p.players, p.theme, p.size) : MAPS.find(m => m.id === p.map) ?? MAPS[0]);
export const LEVELS = ['Easy', 'Medium', 'Hard', 'Brutal'];
const NAMES: Record<Side, string[]> = { coalition: ['General Hale', 'Colonel Brandt', 'Commander Osei'], dominion: ['Marshal Drozd', 'General Kessler', 'Colonel Markova'] };
/** Width of the panel on the right side. */
export const BAR = 244;

/** Holds everything together: which screen is open, the battle in it, and what is kept between matches. */
export class Game {
  view: View; marks: Marks; sound = new Sound(); match: Match | null = null; demo: Demo | null = null; screen: Screen = 'boot'; from: Screen = 'title'; sheet: Sheet | null = null; title = ''; map: MapSpec | null = null; onChange = () => {}; plan: Plan; failed = '';
  private last = 0; private sheets = new Map<string, Sheet>(); private again: (() => World) | null = null;

  constructor(canvas: HTMLCanvasElement, over: HTMLCanvasElement) {
    this.view = new View(canvas, options.quality as Quality); this.marks = new Marks(over); this.plan = { ...FIRST, ...(options.last as Partial<Plan> | undefined) }; if (this.plan.foes.length < 3) this.plan.foes = FIRST.foes;
    addEventListener('resize', () => this.resize()); this.resize(); void this.boot();
  }
  private async boot() { await Promise.all([loadLight(), this.sound.load(), document.fonts?.load('700 16px "Saira Condensed"').catch(() => 0)]); this.go('title'); }
  resize() { const w = Math.max(200, innerWidth - Math.round(BAR * options.ui)), h = innerHeight; document.documentElement.style.setProperty('--ui', String(options.ui)); this.view.stage.resize(w, h); this.marks.resize(w, h); if (this.match) this.view.stage.look(this.view.stage.x, this.view.stage.y); }
  /** The colours of the panels follow the side that is played. */
  get side(): Side { return this.match ? this.match.w.players[this.match.me]?.side ?? 'coalition' : this.plan.side; }

  go(s: Screen) {
    if (['settings', 'help', 'load', 'save'].includes(s) && !['settings', 'help', 'load', 'save'].includes(this.screen)) this.from = this.screen;
    this.screen = s; if (s === 'play' && this.match) this.match.paused = false; if (s === 'pause' && this.match) this.match.paused = true; if (!this.match && !this.demo && s !== 'loading' && s !== 'boot') this.demo = new Demo(this.view); this.sound.scene(this.match ? 'battle' : 'menu'); this.onChange();
  }
  back() { this.go(this.match ? (this.from === 'end' ? 'end' : 'pause') : this.from === 'boot' ? 'title' : this.from); }

  // ---------------------------------------------------------------- starting
  private seat(human: boolean, side: Side, color: number, lvl: number, team: number, name: string): Seat { return { human, side, color, lvl, team, name }; }
  setup(mode: 'conquest' | 'defend'): Setup {
    const p = this.plan, map = mapOf(p), free = COLORS.map((_, i) => i).filter(i => i !== p.color), used: Record<Side, number> = { coalition: 0, dominion: 0 }, seats = [this.seat(true, p.side, p.color, p.lvl, 0, 'You')]; const seed = (Math.random() * 1e9) | 0;
    if (mode === 'defend') { const s: Side = p.side === 'coalition' ? 'dominion' : 'coalition'; seats.push(this.seat(false, s, p.color === 1 ? 0 : 1, p.lvl, 1, s === 'dominion' ? 'Dominion army' : 'Coalition army')); return { mode, map, seats, credits: p.credits, supers: p.supers, crates: p.crates, fog: p.sight === 'fog', open: p.sight === 'open', escort: Math.max(6, p.escort), rush: p.rush, waves: p.waves, seed }; }
    for (let i = 0; i < map.players - 1; i++) { const f = p.foes[i], side = f.side === 'random' ? (Math.random() < 0.5 ? 'coalition' : 'dominion') : f.side, want = side === 'dominion' ? 1 : 0, at = Math.max(0, free.indexOf(want)); seats.push(this.seat(false, side, free.splice(at, 1)[0], f.lvl, f.team, NAMES[side][used[side]++ % 3])); }
    return { mode, map, seats, credits: p.credits, supers: p.supers, crates: p.crates, fog: p.sight === 'fog', open: p.sight === 'open', escort: p.escort, rush: p.rush, waves: 0, seed };
  }
  start(mode: 'conquest' | 'defend') { options.last = this.plan as unknown as Record<string, unknown>; keep(); const s = this.setup(mode); void this.open(`${mode === 'defend' ? 'Defend' : 'Conquest'}: ${s.map.name}`, s.map, () => new World(s)); }
  mission(id: string) { const m = MISSIONS.find(q => q.id === id); if (!m) return; const s: Setup = { mode: 'mission', credits: 5000, supers: true, crates: false, fog: false, escort: 0, waves: 0, seed: 77, ...m.setup, mission: id, seats: m.seats }; void this.open(m.name, s.map, () => new World(s)); }
  load(i: number | string) { let w: World | null = null; try { w = loadFrom(i); } catch (e) { console.error(e); } if (!w) return false; const text = localStorage.getItem(`defend-conquest-save-${i}`)!; void this.open((JSON.parse(text) as { name: string }).name, w.setup.map, () => { const q = w ?? loadFrom(i)!; w = null; return q; }); return true; }
  save(i: number | string) { return this.match ? saveTo(i, this.match.w, this.match.title) : false; }
  restart() { if (this.again) void this.open(this.title, this.map!, this.again); }

  private async open(title: string, map: MapSpec, make: () => World) {
    this.title = title; this.map = map; this.again = make; this.leave(); this.demo = null; this.screen = 'loading'; this.onChange(); const t0 = performance.now(), wait = (ms: number) => new Promise(r => setTimeout(r, ms)); await wait(60);
    try {
      const w = make(), p = w.players[w.me], key = `${p.color}`; await wait(10); if (!this.sheets.has(key)) { this.sheets.set(key, await photos(this.view.stage, p.color)); } this.sheet = this.sheets.get(key)!;
      const m = new Match(this.view, this.marks, this.sound, w, title); m.paused = true; this.view.frame(1, 0.02); this.view.stage.r.compile(this.view.stage.scene, this.view.stage.cam); await wait(Math.max(30, 1100 - (performance.now() - t0)));
      m.onHud = () => this.onChange(); m.onMenu = () => this.go(m.paused ? 'pause' : 'play'); m.onEnd = () => this.finish(); this.match = m; this.last = 0; this.go('play'); if (w.tick < 40) this.sound.say('start');
    } catch (e) { console.error(e); this.failed = String((e as Error)?.message ?? e); this.go('title'); }
  }
  private finish() { const m = this.match!, { w } = m; if (w.setup.mission && w.over?.win && !options.done.includes(w.setup.mission)) { options.done.push(w.setup.mission); keep(); } this.go('end'); }
  private leave() { this.match?.stop(); this.match = null; this.marks.clear(); }
  quit() { this.leave(); this.go('title'); }
  /** Another picture quality needs a fresh canvas. */
  quality(q: Quality) {
    options.quality = q; keep(); const old = this.view, c = old.stage.r.domElement, n = c.cloneNode() as HTMLCanvasElement, at = [old.stage.x, old.stage.y, old.stage.zoom], w = old.world; c.replaceWith(n); old.close(); old.stage.r.dispose(); old.stage.r.forceContextLoss(); this.view = new View(n, q); this.resize();
    if (this.match && w) { this.view.open(w, this.match.me); this.match.view = this.view; this.view.stage.zoom = at[2]; this.view.stage.look(at[0], at[1]); } else if (this.demo) { this.demo.view = this.view; this.view.open(this.demo.w, -1); } this.onChange();
  }

  frame(t: number) { const dt = Math.min(0.25, (t - (this.last || t)) / 1000); this.last = t; if (this.match) this.match.frame(dt); else if (this.demo) { this.demo.frame(dt); this.sound.frame(null, dt); } }
}
