import { MAPS } from '../data/maps.ts';
import { TICKS } from '../data/rules.ts';
import { dist } from '../core/math.ts';
import { spread, setOrder } from '../sim/units.ts';
import { World } from '../sim/world.ts';
import type { View } from '../render/view.ts';

const ARMY = [['lynx', 'ranger', 'ranger', 'lynx', 'falcon', 'ranger', 'phantom', 'lynx', 'helios', 'ranger', 'skyranger'], ['bison', 'trooper', 'trooper', 'bison', 'flaktrack', 'trooper', 'behemoth', 'shock', 'trooper', 'bison', 'thunder']];

/** The battle behind the main menu: two computer players who never run out of soldiers. */
export class Demo {
  w: World; view: View; private acc = 0; private t = 0; private x: number; private y: number; private turn = 0;
  constructor(view: View) {
    const seat = (side: 'coalition' | 'dominion', color: number) => ({ side, color, human: false, lvl: 1, team: color, name: '' });
    this.w = new World({ mode: 'demo', map: MAPS[0], seats: [seat('coalition', 0), seat('dominion', 1)], credits: 9000, supers: false, crates: false, fog: false, escort: 0, waves: 0, seed: 5 }); this.view = view; view.open(this.w, -1);
    const b = this.w.blds[1][0], c = this.w.n / 2, d = dist(b.x, b.y, c, c); this.x = b.x + ((c - b.x) / d) * 9; this.y = b.y + ((c - b.y) / d) * 9; view.stage.zoom = view.stage.near; view.stage.look(this.x, this.y); this.send(0, 0); this.send(1, 9); for (let i = 0; i < 60; i++) this.w.step(); this.w.ev.length = 0;
  }
  /** A new group walks into the picture. */
  private send(o: number, far: number) {
    const { w } = this, c = w.n / 2, d = dist(this.x, this.y, c, c) || 1, X = this.x + ((c - this.x) / d) * (o ? 9 + far : -5), Y = this.y + ((c - this.y) / d) * (o ? 9 + far : -5), l = ARMY[o].map(t => w.spawn(t, o, X, Y, o ? Math.PI / 4 : -Math.PI * 0.75)), at = spread(w, l, X, Y);
    l.forEach((e, i) => { e.x = e.px = e.hx = at[i][0]; e.y = e.py = e.hy = at[i][1]; }); const to = spread(w, l, this.x, this.y); l.forEach((e, i) => setOrder(w, e, { k: 'hunt', x: to[i][0], y: to[i][1] }));
  }
  frame(dt: number) {
    const { w, view } = this, s = Math.min(dt, 0.1); this.t += s; this.acc += s * TICKS; let n = 0;
    while (this.acc >= 1 && n++ < 3) { this.acc--; w.step(); for (const e of w.ev) view.event(e); w.ev.length = 0; } this.acc = Math.min(this.acc, 1); this.turn += s;
    if (this.turn > 7) { this.turn = 0; for (const o of [0, 1]) { const near = w.units[o + 1].filter(e => dist(e.x, e.y, this.x, this.y) < 16).length; if (near < 7 && w.units[o + 1].length < 60) this.send(o, 9); } }
    view.stage.zoom = view.stage.near; view.stage.look(this.x + Math.sin(this.t * 0.05) * 5, this.y + Math.sin(this.t * 0.037 + 1) * 4); view.frame(this.acc, s);
  }
}
