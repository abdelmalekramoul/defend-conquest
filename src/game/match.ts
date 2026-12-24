import { DEFS, POWERS, TICKS, lineOf, type Tab } from '../data/rules.ts';
import { cancel, order } from '../sim/base.ts';
import type { Ent, Ev, Setup } from '../sim/state.ts';
import { World } from '../sim/world.ts';
import { startOf } from '../sim/modes.ts';
import { Actors } from '../render/actors.ts';
import type { Marks } from '../render/marks.ts';
import { Radar } from '../render/radar.ts';
import type { View } from '../render/view.ts';
import { Control } from './control.ts';
import { options, saveTo } from './save.ts';
import type { Sound } from './sound.ts';

export interface Line { text: string; c: string; t: number }
/** Lines that are only spoken, not written. */
const SILENT = new Set(['Building', 'Training', 'Canceled', 'On hold', 'Soldier ready', 'Unit ready', 'Construction complete', 'Unit repaired', 'Unit promoted', 'Soldier lost']), BAD = /attack|lost|destroyed|Low power|offline|failed|enemy|Enemy wave|launch_/i, PING = /attack|destroyed|captured|engineer|superweapon|Crate|Unit lost|launch_/i;

/** One match with its picture, its sound and the hand of the player. */
export class Match {
  w: World; view: View; marks: Marks; sound: Sound; me: number; control: Control; radar: Radar | null = null; paused = false; lines: Line[] = []; spot: [number, number] | null = null; tabNow: Tab = 'bld';
  /** Set by the user interface. */
  onHud = () => {}; onMenu = () => {}; onEnd = () => {}; title = ''; ended = 0;
  private acc = 0; private hudAt = 0; private savedAt = 0; private slow = { n: 0, t: 0, k: 1 };

  constructor(view: View, marks: Marks, sound: Sound, w: World, title: string) {
    this.view = view; this.marks = marks; this.sound = sound; this.w = w; this.me = w.me; this.title = title; view.open(w, this.me); this.control = new Control(this, marks.canvas); this.savedAt = w.tick;
    const e = w.blds[this.me + 1].find(b => DEFS[b.t].role === 'hq') ?? w.units[this.me + 1].find(u => u.t.endsWith('_mhq')) ?? w.units[this.me + 1][0], at = e ? [e.x, e.y] : startOf(w, this.me); view.stage.zoom = view.stage.near; view.stage.look(at[0], at[1]);
  }
  static fresh(setup: Setup) { return new World(setup); }
  stop() { this.control.stop(); this.view.close(); this.sound.quiet(); }
  seen(e: Ent) { return Actors.shown(this.w, this.me, e); }
  menu() { this.paused = !this.paused; this.onMenu(); }
  tab(t: Tab) { this.tabNow = t; this.sound.play('click'); this.onHud(); }
  say(text: string, c = '#ffffff') { this.lines.push({ text, c, t: performance.now() }); if (this.lines.length > 7) this.lines.shift(); this.onHud(); }

  /** A click on a picture in the sidebar. */
  pick(id: string, right: boolean, many: boolean) {
    const p = this.w.players[this.me], d = DEFS[id], l = p.lines[lineOf(d)]; if (right) { if (this.control.mode?.k === 'place' && this.control.mode.id === id) { this.control.cancel(); return; } cancel(this.w, p, id, many); this.sound.play('click'); this.onHud(); return; }
    if (d.kind === 'bld' && l.q[0] === id && l.done) { if (this.control.mode?.k === 'place') this.control.cancel(); else this.control.hold(id); this.sound.play('click'); return; }
    if (d.kind === 'bld' && l.q.length && !(l.q[0] === id && l.hold)) { this.sound.play('no'); this.sound.say('busy'); return; } this.sound.play(order(this.w, p, id, many ? 5 : 1) ? 'click' : 'no'); this.onHud();
  }

  private event(e: Ev) {
    this.view.event(e); this.sound.event(e, this.w, this.view, this.me); if (e.k !== 'say' || e.o !== this.me) return;
    const { s } = e; if (e.x !== undefined && e.y !== undefined && PING.test(s)) { this.spot = [e.x, e.y]; this.radar?.pings.push({ x: e.x, y: e.y, t: 0, c: BAD.test(s) ? '#ff4030' : '#7dff8a' }); }
    this.sound.say(s, e.n); if (SILENT.has(s)) return; let text = s; const pw = /^(ready|launch)_(\w+)$/.exec(s); if (pw) text = pw[1] === 'ready' ? POWERS[pw[2] as keyof typeof POWERS].ready : `Warning: ${POWERS[pw[2] as keyof typeof POWERS].name} launched`;
    if (s === 'Note') text = e.n!; else if (s === 'Crate') text = `Crate: ${e.n}`; else if (s === 'Wave') text = `Wave ${e.n}`; else if (e.n) text = `${s}: ${e.n}`; this.say(text, s === 'Note' ? '#ffe9b0' : BAD.test(s) ? '#ff8a72' : /ready|complete|captured|online|accomplished|Crate/i.test(s) ? '#9dff9a' : '#ffffff');
  }

  /** Runs the simulation up to now and draws it. */
  frame(dt: number) {
    const { w, view } = this, step = Math.min(dt, 0.12); if (!this.paused) {
      this.acc += step * TICKS * options.speed; let n = 0; const t0 = performance.now(); while (this.acc >= 1) { this.acc--; w.step(); for (const e of w.ev) this.event(e); w.ev.length = 0; if (++n > 7 || performance.now() - t0 > 60) { this.acc = Math.min(this.acc, 1); break; } }
      if (w.over && !this.ended) { this.ended = performance.now(); this.sound.end(w.over.win); this.onHud(); } if (this.ended && performance.now() - this.ended > 5200) { this.paused = true; this.onEnd(); }
      if (w.tick - this.savedAt > 150 * TICKS && !w.over) { this.savedAt = w.tick; const go = () => saveTo('auto', w, this.title); if ('requestIdleCallback' in window) requestIdleCallback(go, { timeout: 4000 }); else go(); }
    }
    this.pace(dt); this.control.update(step); view.frame(Math.min(1, this.acc), this.paused ? 0 : step, !this.paused); this.marks.draw(view, w, this.me, this.control.hand, Math.min(1, this.acc), step); const p = w.players[this.me]; this.radar?.draw(w, this.me, view.stage, view.time, !p || p.radar || !!w.over);
    this.sound.frame(this, step); this.hudAt += step; if (this.hudAt > 0.11) { this.hudAt = 0; this.onHud(); }
  }
  /** Slower computers get a coarser picture instead of a slow game. This empties the canvas, so it has to happen before the drawing. */
  private pace(dt: number) { const s = this.slow; s.n++; s.t += dt; if (s.t < 2.5) return; const f = s.n / s.t; s.n = s.t = 0; if (document.hidden) return; if (f < 33 && s.k > 0.62) { s.k -= 0.16; this.view.stage.scaleTo(this.view.stage.full * s.k); } else if (f > 57 && s.k < 1) { s.k = Math.min(1, s.k + 0.08); this.view.stage.scaleTo(this.view.stage.full * s.k); } }
}
