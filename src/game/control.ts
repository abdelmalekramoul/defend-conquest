import { clamp } from '../core/math.ts';
import { DEFS, isBuilding, isWall, lineOf, type PowerId } from '../data/rules.ts';
import { canPlace, place, sell } from '../sim/base.ts';
import { isReady, launch } from '../sim/powers.ts';
import type { Ent } from '../sim/state.ts';
import type { Hand } from '../render/marks.ts';
import { model } from '../render/stock.ts';
import { boxable, command, deployAll, intent, pickable, scatter, stop, type Act, type Cursor } from './commands.ts';
import { cursor, scroll } from './cursors.ts';
import type { Match } from './match.ts';
import { options } from './save.ts';

export type Mode = null | { k: 'place'; id: string } | { k: 'sell' } | { k: 'fix' } | { k: 'hunt' } | { k: 'power'; p: PowerId; from?: [number, number] };
const height = new Map<string, number>();
/** How high a building is for the mouse. */
const tall = (t: string) => { let h = height.get(t); if (h === undefined) { h = 0; for (const p of model(t).parts) for (let i = 1; i < p.pos.length; i += 3) h = Math.max(h, p.pos[i] + p.pivot[1]); height.set(t, h = Math.min(2.6, h * 0.72)); } return h; };

/** Mouse and keyboard. */
export class Control {
  hand: Hand = { sel: [], over: null, groups: new Map(), box: null, pings: [], lines: { t: 0, c: '#7dff8a', x: 0, y: 0, ids: [], to: 0 }, aim: null };
  mode: Mode = null; act: Act = { c: 'arrow', k: 'none' }; private m: Match; private el: HTMLElement; private x = 0; private y = 0; private wx = 0; private wy = 0; private inside = false; private onMap = false;
  private left: { x: number; y: number; shift: boolean; t: number } | null = null; private right: { x: number; y: number; far: boolean } | null = null; private mid = false; private keys = new Set<string>(); private last = { t: 0, id: 0 }; private digit = { n: '', t: 0 }; private wall = ''; private look = ''; private off = new AbortController(); private quiet = 0;

  constructor(m: Match, el: HTMLElement) {
    this.m = m; this.el = el; const o = { signal: this.off.signal };
    el.addEventListener('pointerdown', e => this.press(e), o); addEventListener('pointerup', e => this.release(e), o); addEventListener('pointermove', e => { this.wx = e.clientX; this.wy = e.clientY; this.inside = true; this.onMap = e.target === el; this.place(e); }, o);
    document.documentElement.addEventListener('pointerleave', () => { this.inside = false; }, o); el.addEventListener('contextmenu', e => e.preventDefault(), o); addEventListener('blur', () => { this.keys.clear(); this.inside = false; this.left = this.right = null; this.hand.box = null; this.mid = false; }, o);
    el.addEventListener('wheel', e => { e.preventDefault(); if (this.live) m.view.stage.zoomBy(Math.exp(-clamp(e.deltaY, -120, 120) * 0.0013), this.x, this.y); }, { ...o, passive: false }); addEventListener('keydown', e => this.key(e), o); addEventListener('keyup', e => { this.keys.delete(e.key); if (e.key === 'Control' || e.key === 'Shift') this.keys.clear(); }, o);
  }
  stop() { this.off.abort(); this.el.style.cursor = ''; this.m.view.plan = null; }
  private get live() { return !this.m.paused; }
  private get me() { return this.m.me; }
  get sel() { return this.hand.sel; }
  private place(e: PointerEvent) { const r = this.el.getBoundingClientRect(); this.x = e.clientX - r.left; this.y = e.clientY - r.top; if (this.mid && this.live) this.m.view.stage.pan(-e.movementX, -e.movementY); if (this.left && !this.mode && Math.hypot(this.x - this.left.x, this.y - this.left.y) > 6) this.hand.box = [this.left.x, this.left.y, this.x, this.y]; else if (this.left) this.hand.box = null; }

  // ---------------------------------------------------------------- choosing
  select(l: Ent[], add = false, voice = true) {
    const s = add ? [...this.hand.sel.filter(e => e.o === this.me && (e.cx === undefined) === (l[0]?.cx === undefined))] : []; for (const e of l) if (!s.includes(e)) s.push(e); this.hand.sel = s; if (voice && l.length && l[0].o === this.me) this.m.sound.unit(l.find(e => DEFS[e.t].cost >= 1000) ?? l[0], 'select'); this.mode = this.mode?.k === 'place' ? this.mode : null;
  }
  /** What is under the pointer: units first, then buildings, also by their walls and roofs. */
  under(x: number, y: number): Ent | null {
    const { w, view } = this.m, s = view.stage; let best: Ent | null = null, bd = 1e9;
    for (const e of w.ents) { if (e.cx !== undefined || !pickable(w, this.me, e) || !this.m.seen(e)) continue; const d = DEFS[e.t], z = w.field.z(e.x, e.y) + e.z, ax = s.px(e.x, e.y), ay = s.py(e.x, e.y, z + (d.kind === 'inf' ? 0.25 : 0.3)), r = Math.max(d.kind === 'inf' ? 13 : 16, d.r! * s.ppu * 0.95), q = Math.hypot(ax - x, (ay - y) * (d.kind === 'inf' ? 0.8 : 1.25)); if (q < r && q - (d.kind === 'inf' ? 4 : 0) < bd) { bd = q; best = e; } }
    if (best) return best;
    for (let h = 2.6; h >= 0; h -= 0.2) { const [a, b] = s.over(x, y, h + 0.02), f = w.field; if (!f.ok(a, b)) continue; const e = w.byId.get(w.bld[f.cell(a, b)]); if (e && h <= tall(e.t) + f.z(e.x, e.y) && pickable(w, this.me, e) && this.m.seen(e)) return e; } return null;
  }
  private sameType(e: Ent, all: boolean) { const s = this.m.view.stage; return this.m.w.units[this.me + 1].filter(u => u.t === e.t && boxable(u, this.me) && (all || (s.px(u.x, u.y) > 0 && s.px(u.x, u.y) < s.w && s.py(u.x, u.y, 0) > 0 && s.py(u.x, u.y, 0) < s.h))); }

  // ---------------------------------------------------------------- mouse
  private press(e: PointerEvent) {
    this.place(e); this.m.sound.wake(); if (!this.live) return; (document.activeElement as HTMLElement | null)?.blur?.();
    if (e.button === 0) this.left = { x: this.x, y: this.y, shift: e.shiftKey, t: performance.now() }; if (e.button === 1) { this.mid = true; e.preventDefault(); } if (e.button === 2) this.right = { x: this.x, y: this.y, far: false };
  }
  private release(e: PointerEvent) {
    if (e.button === 1) this.mid = false;
    if (e.button === 0 && this.left) { const box = this.hand.box, l = this.left; this.left = null; this.hand.box = null; if (!this.live) return; this.place(e); const far = Math.max(Math.abs(this.x - l.x), Math.abs(this.y - l.y)), slip = far < 12 || (far < 45 && performance.now() - l.t < 170); if (box && !this.mode && !slip) this.catch(box, e.shiftKey || l.shift); else { if (slip) { this.x = l.x; this.y = l.y; } this.click(e); } } // a quick click with a moving hand is a click, not a box
    if (e.button === 2 && this.right) { const far = this.right.far; this.right = null; if (far || !this.live) return; if (this.mode) this.cancel(); else if (options.right && this.sel.length) this.order(e); else this.select([]); }
  }
  private catch(b: [number, number, number, number], add: boolean) {
    const { w, view } = this.m, s = view.stage, [x0, x1] = [Math.min(b[0], b[2]), Math.max(b[0], b[2])], [y0, y1] = [Math.min(b[1], b[3]), Math.max(b[1], b[3])], hit = w.units[this.me + 1].filter(e => { if (!boxable(e, this.me)) return false; const x = s.px(e.x, e.y), y = s.py(e.x, e.y, w.field.z(e.x, e.y) + e.z + 0.2); return x > x0 - 4 && x < x1 + 4 && y > y0 - 4 && y < y1 + 4; }), army = hit.filter(e => DEFS[e.t].gun && e.st === undefined);
    const l = army.length ? army : hit; if (l.length) this.select(l, add); // an empty box changes nothing
  }
  private at(): [number, number] { return this.m.view.stage.ground(this.x, this.y); }
  private click(e: PointerEvent) {
    const { m } = this, { w } = m, [x, y] = this.at(), p = w.players[this.me], t = this.under(this.x, this.y), md = this.mode;
    if (md) {
      if (md.k === 'place') { this.build(); return; }
      if (md.k === 'sell') { if (t && t.o === this.me && t.cx !== undefined) sell(w, t); else m.sound.play('no'); return; }
      if (md.k === 'fix') { if (t && t.o === this.me && t.cx !== undefined && t.hp < t.max) { t.fix = !t.fix; m.sound.play('click'); } else m.sound.play('no'); return; }
      if (md.k === 'power') { if (!w.field.ok(x, y)) return; if (md.p === 'gate' && !md.from) { this.mode = { ...md, from: [x, y] }; m.sound.play('click'); return; } if (launch(w, p, md.p, ...(md.from ?? [x, y]), x, y)) this.mode = null; return; }
      if (md.k === 'hunt') { this.give({ c: 'hunt', k: 'hunt' }, x, y, e.shiftKey); this.mode = null; return; }
    }
    const now = performance.now(), again = t && now - this.last.t < 350 && this.last.id === t.id; this.last = { t: now, id: t?.id ?? 0 };
    if (again && t.o === this.me && t.cx === undefined) { this.select(this.sameType(t, false), e.shiftKey); return; } if (again && t.o === this.me && t.cx !== undefined && ['barracks', 'factory', 'yard'].includes(DEFS[t.t].role ?? '')) { for (const b of w.blds[this.me + 1]) if (DEFS[b.t].role === DEFS[t.t].role) b.first = b === t; m.say('Primary building set'); return; }
    if (e.shiftKey && t && t.o === this.me && t.cx === undefined && this.sel.every(q => q.cx === undefined)) { if (this.sel.includes(t)) this.hand.sel = this.sel.filter(q => q !== t); else this.select([t], true); return; }
    if (options.right && !e.ctrlKey) { this.select(t && (t.o === this.me || !this.sel.length) ? [t] : []); return; }
    const a = intent(w, this.me, this.sel, t, x, y, { ctrl: e.ctrlKey || e.metaKey }); if (a.k === 'select' && t) { this.select([t], false); return; } if (a.k !== 'none') this.give(a, x, y, e.shiftKey); else if (a.c === 'no') m.sound.play('no');
  }
  /** The same with the right mouse button, for those who are used to it. */
  private order(e: PointerEvent) { const [x, y] = this.at(), t = this.under(this.x, this.y), a = intent(this.m.w, this.me, this.sel, t, x, y, { ctrl: e.ctrlKey || e.metaKey }); if (a.k === 'select') { const u = this.sel.filter(q => q.o === this.me); if (u.length) this.give({ c: 'move', k: 'move' }, x, y, e.shiftKey); } else if (a.k !== 'none') this.give(a, x, y, e.shiftKey); }
  give(a: Act, x: number, y: number, add: boolean) {
    const { m, hand } = this, t = a.id ? m.w.byId.get(a.id) : undefined, units = this.sel.filter(e => e.o === this.me && e.cx === undefined); command(m.w, this.me, this.sel, a, x, y, add); if (a.k === 'deploy') { m.sound.play('click'); return; }
    const c = a.k === 'attack' || a.k === 'shell' || a.k === 'hunt' ? '#ff5a40' : '#7dff8a'; hand.pings.push({ x: t?.cx !== undefined ? t.x : x, y: t?.cx !== undefined ? t.y : y, t: 0, c }); hand.lines = { t: 0.9, c, x, y, ids: units.map(e => e.id), to: t?.id ?? 0 };
    if (units.length) m.sound.unit(units.find(e => DEFS[e.t].cost >= 1000) ?? units[Math.floor(Math.random() * units.length)], a.k === 'attack' || a.k === 'shell' || a.k === 'hunt' ? 'attack' : 'move'); else m.sound.play('click');
  }

  // ---------------------------------------------------------------- building
  /** Takes a finished building in the hand. */
  hold(id: string) { this.mode = { k: 'place', id }; this.hand.sel = []; }
  private build() {
    const { m } = this, p = this.m.view.plan; if (!p || this.mode?.k !== 'place') return; if (place(m.w, m.w.players[this.me], p.t, p.cx, p.cy)) { m.sound.play('place'); this.mode = null; this.wall = isWall(p.t) ? p.t : ''; m.view.plan = null; } else { m.sound.play('no'); m.say('Cannot build here'); }
  }
  cancel() { this.mode = null; this.wall = ''; this.m.view.plan = null; this.hand.aim = null; }
  toggle(k: 'sell' | 'fix' | 'hunt') { const on = this.mode?.k === k; this.cancel(); if (!on) this.mode = { k }; }
  power(p: PowerId) { if (!isReady(this.m.w.players[this.me], p)) return; this.cancel(); this.mode = { k: 'power', p }; }

  // ---------------------------------------------------------------- keyboard
  private key(e: KeyboardEvent) {
    if ((e.target as HTMLElement)?.tagName === 'INPUT') return; const { m } = this, k = e.key.length === 1 ? e.key.toLowerCase() : e.key, { w, view } = m, s = view.stage;
    if (k === 'Escape') { e.preventDefault(); if (this.mode) this.cancel(); else m.menu(); return; } if (k === 'Pause') { m.menu(); return; } if (k === 'Control') { this.keys.add(k); return; } if (!this.live) return;
    const d = /^(Digit|Numpad)([0-9])$/.exec(e.code)?.[2];
    if (d && !e.metaKey) {
      e.preventDefault(); const no = Number(d); if (e.ctrlKey || e.altKey) { const u = this.sel.filter(q => q.o === this.me); for (const [i, g] of this.hand.groups) if (g === no) this.hand.groups.delete(i); for (const q of u) this.hand.groups.set(q.id, no); m.sound.play('click'); return; }
      const l = [...this.hand.groups].filter(g => g[1] === no).map(g => w.byId.get(g[0])).filter((q): q is Ent => !!q && !q.prey); if (!l.length) return; const now = performance.now(); if (this.digit.n === d && now - this.digit.t < 380) s.look(l.reduce((a, q) => a + q.x, 0) / l.length, l.reduce((a, q) => a + q.y, 0) / l.length); this.digit = { n: d, t: now }; this.select(l, false); return;
    }
    if (k.startsWith('Arrow')) { e.preventDefault(); this.keys.add(k); return; } if (e.ctrlKey || e.metaKey || e.altKey) return; const mine = this.sel.filter(q => q.o === this.me);
    switch (k) {
      case 's': stop(w, this.me, mine); break; case 'g': stop(w, this.me, mine); break; case 'x': scatter(w, this.me, mine); break; case 'd': deployAll(w, this.me, mine); break;
      case 'a': if (mine.some(q => q.cx === undefined)) this.toggle('hunt'); break;
      case 't': { const a = mine.find(q => q.cx === undefined); if (a) { const l = this.sameType(a, false); this.select(l.length <= mine.length && l.every(q => mine.includes(q)) ? this.sameType(a, true) : l); } break; }
      case 'p': { const l = w.units[this.me + 1].filter(q => boxable(q, this.me) && DEFS[q.t].gun && q.st === undefined && s.sees(q.x, q.y, 0)); if (l.length) this.select(l); break; }
      case 'n': { const l = w.units[this.me + 1].filter(q => boxable(q, this.me) && q.st === undefined); if (l.length) { const q = l[(l.indexOf(this.sel[0]) + 1) % l.length]; this.select([q]); s.look(q.x, q.y); } break; }
      case 'h': { const b = w.blds[this.me + 1].find(q => DEFS[q.t].role === 'hq') ?? w.units[this.me + 1].find(q => q.t.endsWith('_mhq')) ?? w.blds[this.me + 1][0]; if (b) { s.look(b.x, b.y); this.select([b], false, false); } break; }
      case ' ': e.preventDefault(); if (m.spot) s.look(m.spot[0], m.spot[1]); break;
      case 'q': m.tab('bld'); break; case 'w': m.tab('def'); break; case 'e': m.tab('inf'); break; case 'r': m.tab('veh'); break;
      case 'k': this.toggle('fix'); break; case 'l': this.toggle('sell'); break; case '+': case '=': s.zoomBy(1.15); break; case '-': s.zoomBy(1 / 1.15); break; case 'Home': s.zoomBy(s.near / s.zoom); break; case 'm': m.sound.toggle(); break; case 'PageUp': e.preventDefault(); m.pace(1); break; case 'PageDown': e.preventDefault(); m.pace(-1); break; default: return;
    }
  }

  // ---------------------------------------------------------------- every frame
  update(dt: number) {
    const { m, hand } = this, { w, view } = m, s = view.stage, p = w.players[this.me]; if (hand.sel.some(e => e.gone || e.prey)) hand.sel = hand.sel.filter(e => !e.gone && !e.prey); if (hand.groups.size && Math.random() < 0.02) for (const i of hand.groups.keys()) if (!w.byId.has(i) && !w.ents.some(e => e.cargo?.some(c => c.id === i))) hand.groups.delete(i);
    let dx = 0, dy = 0, way = -1; const k = this.keys; if (k.has('ArrowLeft')) dx--; if (k.has('ArrowRight')) dx++; if (k.has('ArrowUp')) dy--; if (k.has('ArrowDown')) dy++;
    if (options.edge && this.inside && !this.left && document.hasFocus()) { const e = 4; let ex = 0, ey = 0; if (this.wx <= e) ex = -1; if (this.wx >= innerWidth - e - 1) ex = 1; if (this.wy <= e) ey = -1; if (this.wy >= innerHeight - e - 1) ey = 1; if (ex || ey) { dx += ex; dy += ey; way = Math.round(Math.atan2(ey, ex) / (Math.PI / 4)); } }
    let v = 950 * options.scroll; if (this.right) { const rx = this.x - this.right.x, ry = this.y - this.right.y, r = Math.hypot(rx, ry); if (r > 12) { this.right.far = true; dx = rx / r; dy = ry / r; v = Math.min(2600, r * 6) * options.scroll; way = Math.round(Math.atan2(ry, rx) / (Math.PI / 4)); } }
    if ((dx || dy) && this.live) { const q = Math.hypot(dx, dy) > 1 ? 0.75 : 1; s.pan(dx * v * q * dt, dy * v * q * dt); }

    // ---- what a click would do now
    const onMap = this.onMap && this.inside, [x, y] = this.at(); this.quiet -= dt; if (this.quiet <= 0 || onMap) { this.quiet = 0.1; hand.over = onMap && !hand.box ? this.under(this.x, this.y) : null; } if (hand.over?.gone) hand.over = null; const t = hand.over; let c: Cursor = 'arrow'; const md = this.mode; hand.aim = null;
    if (this.wall && !md) { const l = p.lines[lineOf(DEFS[this.wall])]; if (l.q[0] !== this.wall) this.wall = ''; else if (l.done) this.mode = { k: 'place', id: this.wall }; }
    if (md?.k === 'place') { const d = DEFS[md.id], l = p.lines[lineOf(d)]; if (l.q[0] !== md.id || !l.done || !isBuilding(md.id)) this.cancel(); else { const cx = Math.round(x - d.w! / 2), cy = Math.round(y - d.h! / 2); view.plan = onMap ? { t: md.id, cx, cy, ok: canPlace(w, this.me, md.id, cx, cy) } : null; } }
    else { view.plan = null; if (md?.k === 'sell') c = t && t.o === this.me && t.cx !== undefined && DEFS[t.t].side !== 'civil' ? 'sell' : 'no'; else if (md?.k === 'fix') c = t && t.o === this.me && t.cx !== undefined && t.hp < t.max ? 'repair' : 'no'; else if (md?.k === 'hunt') c = 'hunt'; else if (md?.k === 'power') { c = 'target'; if (onMap) hand.aim = { k: md.p, x, y }; } else { this.act = intent(w, this.me, this.sel, t, x, y, { ctrl: k.has('Control') }); c = options.right && this.act.k === 'select' ? 'select' : this.act.c; } }
    const look = hand.box ? cursor('arrow') : way >= 0 || (dx || dy) && this.right ? scroll((way + 8) % 8) : cursor(c); if (look !== this.look) { this.look = look; this.el.style.cursor = look; }
  }
}
