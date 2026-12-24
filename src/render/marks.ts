import { clamp, lerp } from '../core/math.ts';
import { DEFS, isHauler, isWall } from '../data/rules.ts';
import { SEA } from '../sim/field.ts';
import { cellFree, nearBase } from '../sim/base.ts';
import { room } from '../sim/units.ts';
import { POWER_SIZE } from '../sim/powers.ts';
import type { Ent } from '../sim/state.ts';
import type { World } from '../sim/world.ts';
import { Actors } from './actors.ts';
import type { View } from './view.ts';
import type { PowerId } from '../data/rules.ts';

/** What the player is doing with the mouse, as far as it can be seen. */
export interface Hand {
  sel: Ent[]; over: Ent | null; groups: Map<number, number>; box: [number, number, number, number] | null; pings: { x: number; y: number; t: number; c: string }[];
  /** Lines from units to where they were just sent. */
  lines: { t: number; c: string; x: number; y: number; ids: number[]; to: number }; aim: { k: PowerId; x: number; y: number } | null;
}
const FONT = '"Saira Condensed", "Arial Narrow", sans-serif';

/** Lines, bars and signs over the picture. */
export class Marks {
  c: CanvasRenderingContext2D; canvas: HTMLCanvasElement; private k = 1;
  constructor(canvas: HTMLCanvasElement) { this.canvas = canvas; this.c = canvas.getContext('2d')!; }
  resize(w: number, h: number) { this.k = Math.min(2, devicePixelRatio || 1); this.canvas.width = Math.round(w * this.k); this.canvas.height = Math.round(h * this.k); this.canvas.style.width = w + 'px'; this.canvas.style.height = h + 'px'; }

  clear() { this.c.setTransform(1, 0, 0, 1, 0, 0); this.c.clearRect(0, 0, this.canvas.width, this.canvas.height); }

  draw(v: View, w: World, me: number, h: Hand, k: number, dt: number) {
    const { c } = this, s = v.stage, f = w.field; c.setTransform(this.k, 0, 0, this.k, 0, 0); c.clearRect(0, 0, s.w, s.h); c.lineJoin = 'round'; c.lineCap = 'round';
    const X = (x: number, y: number) => s.px(x, y), Y = (x: number, y: number, z = f.z(x, y)) => s.py(x, y, z), z = s.zoom, chosen = new Set(h.sel);
    // ---- where things were sent
    const l = h.lines; if (l.t > 0) { l.t -= dt; const to = l.to ? w.byId.get(l.to) : undefined, tx = to ? to.x : l.x, ty = to ? to.y : l.y; c.globalAlpha = clamp(l.t * 1.6); c.strokeStyle = l.c; c.lineWidth = 1; c.beginPath(); let n = 0; for (const id of l.ids) { const e = w.byId.get(id); if (e && n++ < 24) { c.moveTo(X(e.x, e.y), Y(e.x, e.y, f.z(e.x, e.y) + e.z)); c.lineTo(X(tx, ty), Y(tx, ty)); } } c.stroke(); c.globalAlpha = 1; }
    for (const e of h.sel) { // the way that still lies ahead, and the meeting point of a factory
      if (e.o !== me) continue; const q = e.cx !== undefined ? (e.rally ? [e.rally] : []) : e.next.length ? [[e.gx, e.gy], ...e.next.map(o => ('x' in o && o.x !== undefined ? [o.x, o.y!] : [w.byId.get((o as { id: number }).id)?.x ?? e.gx, w.byId.get((o as { id: number }).id)?.y ?? e.gy]))] : [];
      if (!q.length) continue; c.strokeStyle = '#7dff8a'; c.setLineDash([5, 5]); c.lineDashOffset = -v.time * 18; c.lineWidth = 1.2; c.beginPath(); c.moveTo(X(e.x, e.y), Y(e.x, e.y)); for (const p of q) c.lineTo(X(p[0], p[1]), Y(p[0], p[1])); c.stroke(); c.setLineDash([]); const p = q[q.length - 1], x = X(p[0], p[1]), y = Y(p[0], p[1]); c.fillStyle = '#7dff8a'; c.fillRect(x - 1, y - 18, 2, 18); c.beginPath(); c.moveTo(x + 1, y - 18); c.lineTo(x + 13, y - 14); c.lineTo(x + 1, y - 10); c.fill();
    }
    if (v.plan) this.grid(v, w, me, v.plan.t, v.plan.cx, v.plan.cy);
    if (h.aim) { const { x, y } = h.aim, r = POWER_SIZE[h.aim.k] * s.ppu, a = X(x, y), b = Y(x, y); c.strokeStyle = h.aim.k === 'gate' ? '#5ab8ff' : '#ff4a36'; c.lineWidth = 2; c.setLineDash([10, 7]); c.lineDashOffset = -v.time * 40; c.beginPath(); c.ellipse(a, b, r, r / 2, 0, 0, 7); c.stroke(); c.setLineDash([]); c.beginPath(); c.ellipse(a, b, r * 0.2, r * 0.1, 0, 0, 7); c.stroke(); }

    for (const e of w.ents) {
      const b = e.cx !== undefined, sel = chosen.has(e), over = h.over === e; if (e.gone || e.prey || (!sel && !over && !e.vet && !e.fix && !(b && e.o === me && !e.up) && !h.groups.has(e.id))) continue;
      const x0 = b ? e.x : lerp(e.px, e.x, k), y0 = b ? e.y : lerp(e.py, e.y, k); if (!s.sees(x0, y0, 3) || !Actors.shown(w, me, e) || (e.hide && e.o !== me && !over)) continue;
      const d = DEFS[e.t], x = X(x0, y0), g = Math.max(d.kind === 'sea' ? SEA : -9, f.z(x0, y0)) + (b ? 0 : lerp(e.pz, e.z, k)), y = s.py(x0, y0, g);
      if (b) { this.house(v, w, me, e, x, y, g, sel, over); continue; }
      const r = Math.max(7, d.r! * s.ppu * 1.15), top = y - (d.kind === 'inf' ? 0.52 : d.id === 'airship' ? 1.5 : 0.72) * s.ppu * 0.87 - 5;
      if (sel || over) {
        if (sel) { c.strokeStyle = e.o === me ? 'rgba(235,255,235,.95)' : '#ff8a70'; c.lineWidth = 1.5; const q = r * 1.1, e2 = r * 0.35, lo = y + r * 0.42, hi = top + 7; c.beginPath(); for (const a of [-1, 1]) for (const [yy, dd] of [[lo, -1], [hi, 1]]) { c.moveTo(x + a * q, yy + dd * e2); c.lineTo(x + a * q, yy); c.lineTo(x + a * (q - e2), yy); } c.stroke(); }
        this.bar(x, top, clamp(r * 2.1, 18, 60), e.hp / e.max, d.kind === 'inf' ? 5 : 8); let py = top - 6;
        if (e.cargo && (d.seats ?? 0) > 0 && e.o === me) { this.pips(x, py, d.seats!, d.seats! - room(e), '#7dff8a'); py -= 6; } if (isHauler(e.t) && e.bales !== undefined && e.o === me) this.pips(x, py, 5, Math.round((e.bales / 28) * 5), '#ffd23c');
        if (e.t === 'kestrel' && e.o === me) this.pips(x, py, 2, e.ammo ?? 0, '#7ac8ff');
      }
      if (e.vet) { c.strokeStyle = '#000'; c.fillStyle = '#ffd23c'; c.lineWidth = 2.5; for (let i = 0; i < e.vet; i++) { const a = x + r * 0.75, q = y + r * 0.3 - i * 5; c.beginPath(); c.moveTo(a - 5, q); c.lineTo(a, q - 4); c.lineTo(a + 5, q); c.lineTo(a + 5, q + 2.5); c.lineTo(a, q - 1.5); c.lineTo(a - 5, q + 2.5); c.closePath(); c.stroke(); c.fill(); } }
      const no = h.groups.get(e.id); if (no !== undefined && (sel || over)) this.text(String(no), x - r - 3, y + r * 0.42, 12, '#7dff8a', 'right');
    }
    for (const p of h.pings) { p.t += dt * 2.2; const x = X(p.x, p.y), y = Y(p.x, p.y), q = 1 - p.t; if (q <= 0) continue; c.strokeStyle = p.c; c.lineWidth = 2; c.globalAlpha = q; for (const o of [0, 0.35]) { const r = Math.max(0, 22 * z * (q - o)); c.beginPath(); c.ellipse(x, y, r, r / 2, 0, 0, 7); c.stroke(); } c.globalAlpha = 1; } h.pings = h.pings.filter(p => p.t < 1);
    for (const n of v.battle.notes) { c.globalAlpha = clamp(3 - n.t * 1.9); this.text(n.text, X(n.x, n.y), s.py(n.x, n.y, n.h) - n.t * 26, 17, n.c, 'center'); c.globalAlpha = 1; }
    if (h.box) { const [a, b, x, y] = h.box; c.strokeStyle = '#fff'; c.lineWidth = 1; c.fillStyle = 'rgba(160,255,170,.08)'; c.fillRect(a, b, x - a, y - b); c.strokeRect(a + 0.5, b + 0.5, x - a, y - b); }
    if (v.battle.white > 0) { c.fillStyle = `rgba(255,250,235,${clamp(v.battle.white)})`; c.fillRect(0, 0, s.w, s.h); }
  }
  private text(t: string, x: number, y: number, size: number, col: string, al: CanvasTextAlign) { const { c } = this; c.font = `700 ${size}px ${FONT}`; c.textAlign = al; c.lineWidth = 3; c.strokeStyle = 'rgba(0,0,0,.85)'; c.strokeText(t, x, y); c.fillStyle = col; c.fillText(t, x, y); }
  private bar(x: number, y: number, w: number, q: number, n: number) { const { c } = this, h = 4; c.fillStyle = 'rgba(0,0,0,.8)'; c.fillRect(x - w / 2 - 1, y - 1, w + 2, h + 2); c.fillStyle = q > 0.6 ? '#4be04f' : q > 0.3 ? '#ffd23c' : '#ff4a36'; c.fillRect(x - w / 2, y, w * clamp(q), h); c.fillStyle = 'rgba(0,0,0,.55)'; for (let i = 1; i < n; i++) c.fillRect(x - w / 2 + (w * i) / n - 0.5, y, 1, h); }
  private pips(x: number, y: number, n: number, on: number, col: string) { const { c } = this; for (let i = 0; i < n; i++) { c.fillStyle = 'rgba(0,0,0,.8)'; c.fillRect(x - n * 3 + i * 6, y - 1, 6, 5); c.fillStyle = i < on ? col : '#3a3d40'; c.fillRect(x - n * 3 + i * 6 + 1, y, 4, 3); } }

  /** Frame and bar of a building. */
  private house(v: View, w: World, me: number, e: Ent, x: number, y: number, g: number, sel: boolean, over: boolean) {
    const { c } = this, s = v.stage, d = DEFS[e.t], W = d.w!, H = d.h!, own = e.o === me, x0 = e.cx!, y0 = e.cy!, tall = isWall(e.t) ? 0.5 : d.tab === 'def' && W === 1 ? 1.3 : 1.2 + 0.18 * Math.max(W, H), P = (a: number, b: number, h: number) => [s.px(a, b), s.py(a, b, g + h)] as const;
    if (sel) { // corners of a box around it, like a cage with only its edges left
      c.strokeStyle = own ? 'rgba(240,255,240,.95)' : e.o < 0 ? '#ffe9a0' : '#ff8a70'; c.lineWidth = 1.6; c.beginPath(); const t = 0.24, edge = (a: readonly [number, number, number], b: readonly [number, number, number]) => { for (const [p, q] of [[a, b], [b, a]]) { const m = P(...p), n = P(p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t, p[2] + (q[2] - p[2]) * t); c.moveTo(m[0], m[1]); c.lineTo(n[0], n[1]); } };
      const a = [x0, y0 + H, 0] as const, b = [x0 + W, y0 + H, 0] as const, q = [x0 + W, y0, 0] as const, o = [x0, y0, 0] as const, up = (p: readonly [number, number, number]) => [p[0], p[1], tall] as const; edge(a, b); edge(b, q); edge(up(a), up(b)); edge(up(b), up(q)); edge(up(q), up(o)); edge(up(o), up(a)); edge(a, up(a)); edge(b, up(b)); edge(q, up(q)); c.stroke();
    }
    const top = P(x0, y0, tall)[1] - 8; if (sel || over) { this.bar(x, top, clamp(W * 24 * s.zoom, 26, 130), e.hp / e.max, W * 4); if (e.cargo && d.seats && (own || e.cargo.length)) this.pips(x, top - 7, d.seats, e.cargo.length, '#7dff8a'); if (over && !sel) this.text(d.name, x, top - 12, 14, '#fff', 'center'); }
    if (e.fix && Math.sin(v.time * 8) > -0.3) this.icon('fix', x, y - tall * 0.5 * s.ppu); if (own && !e.up && d.power && d.power < 0 && !w.powered(w.players[me]) && Math.sin(v.time * 5) > 0) this.icon('dark', x, y - tall * 0.55 * s.ppu); if (e.first && sel) this.text('PRIMARY', x, y + 4, 13, '#ffd23c', 'center');
  }
  private icon(k: 'fix' | 'dark', x: number, y: number) { const { c } = this; c.save(); c.translate(x, y); c.lineWidth = 3; c.strokeStyle = 'rgba(0,0,0,.8)'; if (k === 'dark') { c.fillStyle = '#ffd23c'; c.beginPath(); c.moveTo(3, -14); c.lineTo(-7, 2); c.lineTo(-1, 2); c.lineTo(-3, 14); c.lineTo(8, -3); c.lineTo(1, -3); c.closePath(); c.stroke(); c.fill(); } else { c.rotate(0.78 + Math.sin(performance.now() / 160) * 0.25); c.fillStyle = '#e8edf2'; c.beginPath(); c.arc(0, -8, 7, 0.9, 2.25, true); c.lineTo(-2.6, 13); c.lineTo(2.6, 13); c.closePath(); c.stroke(); c.fill(); } c.restore(); }
  /** Green and red tiles under a building that is being placed. */
  private grid(v: View, w: World, me: number, t: string, cx: number, cy: number) {
    const { c } = this, s = v.stage, d = DEFS[t], f = w.field, near = nearBase(w, me, d, cx, cy); c.lineWidth = 1;
    for (let y = cy; y < cy + d.h!; y++) for (let x = cx; x < cx + d.w!; x++) { const ok = near && cellFree(w, me, d, x, y), P = (a: number, b: number) => [s.px(a, b), s.py(a, b, Math.max(SEA, f.z(a, b)) + 0.02)] as const, q = [P(x + 0.04, y + 0.04), P(x + 0.96, y + 0.04), P(x + 0.96, y + 0.96), P(x + 0.04, y + 0.96)]; c.beginPath(); q.forEach((p, i) => (i ? c.lineTo(p[0], p[1]) : c.moveTo(p[0], p[1]))); c.closePath(); c.fillStyle = ok ? 'rgba(80,255,110,.34)' : 'rgba(255,60,40,.42)'; c.strokeStyle = ok ? 'rgba(150,255,170,.8)' : 'rgba(255,120,100,.85)'; c.fill(); c.stroke(); }
  }
}
