import { DEFS, GARRISON, TICKS, VERSUS, isWall, type Def, type Weapon } from '../data/rules.ts';
import { dist, lerp, turnTo, wrap } from '../core/math.ts';
import type { Ent, Shot } from './state.ts';
import { gapTo, type World } from './world.ts';

export const flying = (t: Ent) => t.z > 0.4;
/** Heroes, other psions and headquarters cannot be controlled. */
const firm = (t: Ent) => !!t.lord || t.t === 'psion' || t.t === 'agent' || t.t === 'major' || t.t.endsWith('_mhq');
/** The weapon this one would use on that one, or null when it cannot hurt it. */
export function weaponFor(e: Ent, t: Ent): Weapon | null {
  const d = DEFS[e.t], up = flying(t), td = DEFS[t.t];
  if (d.kind === 'bld' && d.seats) return e.cargo?.length && !up ? GARRISON : null;
  for (const g of e.dug ? [d.gun2] : [d.gun, d.gun2]) if (g && !(g === d.gun2 && d.id === 'ranger' && !e.dug) && (up ? g.air : !g.noGround) && VERSUS[g.wh][up && !t.chute ? 'air' : td.armor] > 0 && !(g.wh === 'mind' && (e.slave || firm(t)))) return g;
  return null;
}
/** The weapon for shooting at the ground. */
export const groundGun = (e: Ent) => { const d = DEFS[e.t], g = e.dug ? d.gun2 : d.gun; return g && !g.noGround && !['bite', 'drone', 'mind', 'phase', 'swarm'].includes(g.wh) && e.t !== 'demo' ? g : null; };
export const reach = (g: Weapon, t: Ent) => (flying(t) ? g.airRange ?? g.range : g.range) + (t.cx !== undefined ? 0.25 : 0);
export const visible = (w: World, o: number, t: Ent) => !t.hide || t.o === o || (o >= 0 && t.o >= 0 && w.players[o].team === w.players[t.o].team) || w.tick - (t.spotted ?? -999) < 40;

/** The best enemy to shoot at from here. `extra` looks further than the weapon reaches. */
export function acquire(w: World, e: Ent, extra: number): Ent | null {
  const d = DEFS[e.t]; let best: Ent | null = null, bs = 1e9;
  if (!d.gun && !d.seats) return null; const g0 = d.gun;
  for (const p of w.players) {
    if (!w.foes(e.o, p.id) || p.dead) continue;
    for (const l of [w.units[p.id + 1], w.blds[p.id + 1]]) for (const t of l) {
      const dx = t.x - e.x, dy = t.y - e.y; if (dx * dx + dy * dy > 400) continue;
      if (t.prey || t.veil || (g0?.wh === 'phase' && t.fade) || !visible(w, e.o, t) || (t.leave && t.cx === undefined)) continue;
      const g = weaponFor(e, t); if (!g) continue;
      const r = reach(g, t), dd = gapTo(e.x, e.y, t); if (dd > r + extra || dd < (g.min ?? 0)) continue;
      const td = DEFS[t.t], v = VERSUS[g.wh][flying(t) ? 'air' : td.armor];
      const s = dd + (dd > r ? 3 : 0) + (1 - Math.min(1, v)) * 5 + (t.cx !== undefined ? (isWall(t.t) ? 40 : td.gun || t.cargo?.length ? 1 : 7) : 0) + (t.st !== undefined ? 1.5 : 0) + (t.id === e.tgt ? -1.5 : 0);
      if (s < bs) { bs = s; best = t; }
    }
  }
  return best;
}

const speedUp = (e: Ent) => (e.vet === 2 ? 0.7 : 1), punch = (e: Ent) => [1, 1.25, 1.5][e.vet];

/** Turns the turret, or the whole body, to a point. True once it points there. */
export function aim(e: Ent, d: Def, x: number, y: number) {
  const want = Math.atan2(y - e.y, x - e.x);
  if (d.kind === 'bld' && !d.turret) return true;
  if (d.turret) { const r = d.kind === 'bld' ? d.turn! : d.id === 'behemoth' ? 2.6 : 4.8; e.ta = turnTo(e.ta, want, r / TICKS); return Math.abs(wrap(want - e.ta)) < 0.14; }
  e.a = turnTo(e.a, want, (d.turn ?? 4) / TICKS); return Math.abs(wrap(want - e.a)) < 0.14;
}

/** Fires at a target or at a point if the gun is ready. */
export function fire(w: World, e: Ent, g: Weapon, t: Ent | null, x: number, y: number) {
  const d = DEFS[e.t], second = g === d.gun2 && !e.dug; if ((second ? e.cool2 : e.cool) > 0) return false;
  const n = g.burst ?? 1; let left = second ? e.burst2 : e.burst; if (left <= 0) left = n; left--;
  const wait = left > 0 ? 5 : Math.round(g.cd * TICKS * speedUp(e) * (0.95 + w.rng.next() * 0.1)); if (second) { e.burst2 = left; e.cool2 = wait; } else { e.burst = left; e.cool = wait; }
  e.shotAt = w.tick; let dmg = g.dmg * punch(e);
  if (e.t === 'demo') { w.kill(e, undefined, e.o); return true; }
  if (g === GARRISON) dmg *= 0.6 + 0.5 * (e.cargo?.length ?? 1);
  if (e.t === 'd_coil' && e.charged && e.charged > 0) dmg *= 1.5;
  if (e.t === 'c_tower') { let k = 0; for (const b of w.blds[e.o + 1]) if (b.t === 'c_tower' && b !== e && !b.up && k < 3 && b.cool < 20 && dist(b.x, b.y, e.x, e.y) < 7) { k++; b.cool = Math.max(b.cool, 30); w.ev.push({ k: 'fx', f: 'link', x: b.x, y: b.y, z: 2.05, x2: e.x, y2: e.y }); } dmg *= 1 + 0.45 * k; }
  const a = d.turret ? e.ta : d.kind === 'bld' ? 0 : e.a, m = d.muzzle ?? [0, 0.5], side = n > 1 && d.kind !== 'inf' ? (left % 2 ? 0.14 : -0.14) : 0;
  const base = w.field.z(e.x, e.y), sx = e.x + Math.cos(a) * m[0] - Math.sin(a) * side, sy = e.y + Math.sin(a) * m[0] + Math.cos(a) * side, sz = base + e.z + (g === GARRISON ? 0.8 : m[1]);
  const tz = t ? w.field.z(t.x, t.y) + t.z + (t.cx !== undefined ? 0.5 : 0.28) : w.field.z(x, y);
  // soldiers and buildings are hit where they stand, large buildings somewhere on their walls
  let tx = t ? t.x : x, ty = t ? t.y : y; if (t?.cx !== undefined) { const td = DEFS[t.t]; tx += (w.rng.next() - 0.5) * td.w! * 0.5; ty += (w.rng.next() - 0.5) * td.h! * 0.5; }
  const key = gunName(e, g); w.ev.push({ k: 'shot', g: key, id: e.id, x: sx, y: sy, z: sz, tx, ty, tz, o: e.o });
  if (g.wh === 'mind') { if (t && !t.gone) w.charm(e, t); return true; }
  if (!g.speed) { land(w, key, g, tx, ty, tz, t, dmg, e, e.o); return true; }
  const L = Math.max(0.3, dist(sx, sy, tx, ty)), s: Shot = { g: key, w: g, o: e.o, src: e.id, tid: t && !['rocket', 'bomb', 'plasma', 'pod'].includes(g.wh) ? t.id : 0, x: sx, y: sy, z: sz, px: sx, py: sy, pz: sz, sx, sy, sz, tx, ty, tz, dmg, age: 0, len: Math.max(2, Math.round((g.wh === 'bomb' && e.t === 'airship' ? 0.7 : L / g.speed) * TICKS)), id: w.nextId++ };
  if (g.wh === 'rocket') { s.hp = 2; s.len += 16; } else if (g.wh === 'swarm') { s.hp = 2; s.len += 10 + left * 5; }
  w.shots.push(s); return true;
}
const names = new Map<Weapon, string>();
const gunName = (e: Ent, g: Weapon) => { let n = names.get(g); if (!n) { const d = DEFS[e.t]; n = g === GARRISON ? 'garrison' : g === d.gun2 ? e.t + '2' : e.t; names.set(g, n); } return n; };

function land(w: World, key: string, g: Weapon, x: number, y: number, z: number, t: Ent | null, dmg: number, src: Ent | undefined, o: number) {
  const up = !!t && flying(t); w.ev.push({ k: 'hit', g: key, x, y, z, big: g.splash ?? 0, air: up });
  if (g.wh === 'phase') { if (t) w.fade(t, dmg, src, o); return; }
  if (g.wh === 'rail' && src) through(w, g, src.x, src.y, x, y, dmg * 0.4, t, src, o);
  if (t && !t.gone) w.hurt(t, dmg, g.wh, src, o);
  if (g.splash) {
    if (g.wh === 'beam' || g.wh === 'arc') { // the light breaks and jumps on to what stands near
      let k = 0; for (const p of w.players) if (w.foes(o, p.id)) for (const l of [w.units[p.id + 1], w.blds[p.id + 1]]) for (const q of [...l]) if (k < 4 && q !== t && !q.gone && !flying(q) && gapTo(x, y, q) < g.splash * 1.4) { k++; w.ev.push({ k: 'fx', f: 'link', x, y, z: 0.5, x2: q.x, y2: q.y, n: g.wh === 'arc' ? 1 : 0 }); w.hurt(q, dmg * (g.wh === 'arc' ? 0.55 : 0.4), g.wh, src, o); }
    } else w.wave(x, y, g.splash, dmg * 0.75, g.wh, src, o, false, t?.id ?? 0, up);
  }
}

/** A railgun does not stop at the first one it hits. */
function through(w: World, g: Weapon, x: number, y: number, x2: number, y2: number, dmg: number, t: Ent | null, src: Ent, o: number) {
  const L = Math.max(0.1, dist(x, y, x2, y2)), ux = (x2 - x) / L, uy = (y2 - y) / L, far = L + 2.2;
  for (const p of w.players) if (w.foes(o, p.id)) for (const q of [...w.units[p.id + 1]]) { if (q === t || q.gone || flying(q)) continue; const dx = q.x - x, dy = q.y - y, a = dx * ux + dy * uy; if (a > 0.4 && a < far && Math.abs(dx * uy - dy * ux) < 0.35 + DEFS[q.t].r! * 0.5) w.hurt(q, dmg, g.wh, src, o); }
}

export function tickShots(w: World) {
  let k = 0;
  for (const s of w.shots) {
    s.px = s.x; s.py = s.y; s.pz = s.z; s.age++;
    const t = s.tid ? w.byId.get(s.tid) : undefined;
    if (t) { if (t.cx === undefined) { s.tx = t.x; s.ty = t.y; } s.tz = w.field.z(t.x, t.y) + t.z + (t.cx !== undefined ? 0.5 : 0.28); }
    const q = Math.min(1, s.age / s.len), L = dist(s.sx, s.sy, s.tx, s.ty);
    s.x = lerp(s.sx, s.tx, q); s.y = lerp(s.sy, s.ty, q);
    const arc = s.w.wh === 'rocket' ? L * 0.42 : s.w.wh === 'shell' ? L * 0.05 : s.w.wh === 'missile' ? L * 0.08 : s.w.wh === 'plasma' ? L * 0.36 : 0;
    s.z = s.w.wh === 'swarm' ? lerp(lerp(s.sz, s.tz, q), 2.1 + Math.max(0, w.field.z(s.x, s.y)), Math.min(1, q * 5, (1 - q) * 5)) : lerp(s.sz, s.tz, s.w.wh === 'bomb' ? q * q : q) + Math.sin(q * Math.PI) * arc;
    if (s.hp !== undefined && s.age % 5 === 0) shootDown(w, s);
    if (s.hp !== undefined && s.hp <= 0) { w.ev.push({ k: 'hit', g: s.g, x: s.x, y: s.y, z: s.z, big: 0.5, air: true }); continue; }
    if (q >= 1 && s.w.wh === 'swarm') { // the drone drops its bomb and flies home
      if (!s.dmg) continue; land(w, s.g, s.w, s.tx, s.ty, s.tz, t ?? null, s.dmg, w.byId.get(s.src), s.o); const m = w.byId.get(s.src); if (!m) continue;
      Object.assign(s, { dmg: 0, tid: m.id, sx: s.x, sy: s.y, sz: s.z, tx: m.x, ty: m.y, age: 0, len: Math.max(2, Math.round(dist(s.x, s.y, m.x, m.y) / s.w.speed! * TICKS)) }); w.shots[k++] = s; continue;
    }
    if (q >= 1) land(w, s.g, s.w, s.tx, s.ty, s.tz, t ?? null, s.dmg, w.byId.get(s.src), s.o); else w.shots[k++] = s;
  }
  w.shots.length = k;
}
/** Anti-aircraft guns also catch heavy rockets. */
function shootDown(w: World, s: Shot) {
  for (const p of w.players) if (w.foes(s.o, p.id)) for (const l of [w.blds[p.id + 1], w.units[p.id + 1]]) for (const e of l) {
    const d = DEFS[e.t], g = d.gun?.air ? d.gun : d.gun2?.air ? d.gun2 : null; if (!g || !g.airRange || e.up || (d.kind === 'bld' && !w.powered(p)) || dist(e.x, e.y, s.x, s.y) > g.airRange * 0.7) continue;
    const second = g === d.gun2; if ((second ? e.cool2 : e.cool) > 0) continue;
    if (second) e.cool2 = 18; else e.cool = 18; if (d.turret) e.ta = Math.atan2(s.y - e.y, s.x - e.x);
    w.ev.push({ k: 'shot', g: 'intercept', id: e.id, x: e.x, y: e.y, z: w.field.z(e.x, e.y) + e.z + (d.muzzle?.[1] ?? 0.5), tx: s.x, ty: s.y, tz: s.z, o: e.o });
    if (w.rng.chance(0.55) && --s.hp! <= 0) return;
  }
}
