import { DEFS, TICKS, isHauler, isWall, type Role } from '../data/rules.ts';
import { clamp, dist, wrap } from '../core/math.ts';
import type { Ent, Player, Squad } from './state.ts';
import { canBuild, canPlace, nearBase, order, place } from './base.ts';
import { canEnter, deploy, setOrder, spread } from './units.ts';
import { isReady, launch } from './powers.ts';
import type { World } from './world.ts';

/** The computer commander. It plays by the same rules as you; the level changes its speed, its income and its courage. */
const MIN = 60 * TICKS;
const LEVEL = [
  { first: 8.5, gap: 4.2, worth: 1500, more: 700, max: 16, haulers: 2, guns: 0.5, pace: 1.9 },
  { first: 6.5, gap: 3.2, worth: 2600, more: 1300, max: 30, haulers: 4, guns: 1, pace: 1.25 },
  { first: 5, gap: 2.5, worth: 3600, more: 2100, max: 46, haulers: 6, guns: 1.4, pace: 1 },
  { first: 4, gap: 1.9, worth: 4500, more: 3200, max: 64, haulers: 8, guns: 1.8, pace: 0.8 },
];
const MIX: Record<string, [string, number][]> = {
  coalition: [['ranger', 5], ['hound', 0.8], ['medic', 0.5], ['marksman', 1.6], ['skyranger', 1.4], ['spy', 0.4], ['phaser', 0.9], ['agent', 1], ['lynx', 5.5], ['falcon', 2.3], ['mender', 0.5], ['rail', 2.6], ['wasp', 1.6], ['phantom', 2.2], ['helios', 3.6], ['destroyer', 3], ['cruiser', 1], ['carrier', 1.6]],
  dominion: [['trooper', 6], ['flaktrooper', 1.8], ['pyro', 1.8], ['medic', 0.4], ['shock', 2.6], ['hound', 0.6], ['psion', 0.8], ['major', 1], ['bison', 5.5], ['flaktrack', 1.8], ['mender', 0.4], ['ripper', 1.3], ['thunder', 1.7], ['tempest', 2.4], ['vulture', 1.3], ['demo', 0.5], ['behemoth', 3.6], ['airship', 1.1], ['hydra', 1.6], ['sub', 3], ['dread', 2]],
};
const worth = (e: Ent) => DEFS[e.t].cost || 300;
/** Goes along with the army. */
const fights = (e: Ent) => !!(DEFS[e.t].gun || DEFS[e.t].mends) && !isHauler(e.t);

export function think(w: World, p: Player) {
  const t = w.tick + p.id * 4; if (t % 10) return;
  const b = p.brain!, L = LEVEL[p.lvl], mine = w.units[p.id + 1], base = w.blds[p.id + 1];
  if (p.swarm) { if (t % 40 === 0) squads(w, p); return; }
  if (!b.at) b.at = L.first * 0.9 * MIN * (0.9 + w.rng.next() * 0.25);
  const hq = base.find(e => DEFS[e.t].role === 'hq');
  if (!hq) { const m = mine.find(e => e.t.endsWith('_mhq')); if (m) { if (m.ord.k === 'guard') { const h = base[0]; if (h && dist(h.x, h.y, m.x, m.y) > 12) setOrder(w, m, { k: 'move', x: h.x + 4, y: h.y + 4 }); else deploy(w, m); } } else if (canBuild(w, p, `${p.side[0]}_mhq`) && !p.lines.veh.q.length) order(w, p, `${p.side[0]}_mhq`); }
  if (hq && t % 20 === 0) build(w, p, hq);
  train(w, p, mine, base);
  if (t % 40 === 0) { army(w, p, mine); squads(w, p); }
  if (t % 100 === 0) chores(w, p, mine, base);
}

// ---------------------------------------------------------------- building the base
/** Minutes on the clock of this commander. */
const hour = (w: World, p: Player) => w.tick * 1.35 / MIN / LEVEL[p.lvl].pace;
/** A long battle is decided by a superweapon: saves its money until there is one. */
const saving = (w: World, p: Player) => { const sup = p.side === 'coalition' ? 'c_lance' : 'd_silo'; return w.setup.supers && p.lvl > 0 && !!p.roles.lab && !p.count[sup] && hour(w, p) > 13 && !p.lines.def.q.includes(sup) && canBuild(w, p, sup); };
function build(w: World, p: Player, hq: Ent) {
  const L = LEVEL[p.lvl], s = p.side[0], b = p.brain!, min = hour(w, p), save = saving(w, p), own = w.blds[p.id + 1], have = (r: Role) => own.filter(e => DEFS[e.t].role === r).length, rich = p.credits > 3500;
  for (const l of [p.lines.bld, p.lines.def]) if (l.done) {
    const id = l.q[0], at = site(w, p, id, hq);
    if (at) place(w, p, id, at[0], at[1]); else { p.credits += Math.round(l.paid); l.q.shift(); l.done = false; l.t = l.paid = 0; b.plan = w.tick + 30 * TICKS; }
  }
  if (!p.lines.bld.q.length && w.tick > b.plan) {
    const list: [string, boolean][] = [
      [`${s}_power`, !have('power')], [`${s}_refinery`, have('refinery') < 1], [`${s}_barracks`, !have('barracks')], [`${s}_factory`, !have('factory')],
      [`${s}_refinery`, have('refinery') < 2 && min > 2], [s === 'c' ? 'c_air' : 'd_radar', !have('radar') && min > 3.5],
      [`${s}_yard`, w.field.naval && !have('yard') && min > 5 && p.lvl > 0], [`${s}_depot`, !have('depot') && min > 6 && p.lvl > 0], [`${s}_lab`, !have('lab') && min > 6.5],
      [`${s}_factory`, have('factory') < 2 && min > 8 && p.lvl > 0 && p.credits > 2000], [`${s}_refinery`, have('refinery') < Math.min(4, 2 + p.lvl) && min > 8],
      ['c_air', have('radar') < 2 && s === 'c' && min > 12 && p.lvl > 1 && rich], [s === 'c' ? 'c_purifier' : 'd_plant', min > 11 && p.lvl > 0 && rich], ['d_nuke', p.drain > 500 && p.power < p.drain + 300 && p.credits > 1500], [`${s}_barracks`, have('barracks') < 2 && min > 10 && rich],
    ];
    const next = list.find(([id, need]) => need && canBuild(w, p, id));
    if (next) { const d = DEFS[next[0]], use = Math.max(0, -(d.power ?? 0)); if (use && p.power - p.drain < use + 5 && canBuild(w, p, `${s}_power`)) order(w, p, `${s}_power`); else order(w, p, next[0]); }
    else if (p.power - p.drain < (save ? 215 : 60) && canBuild(w, p, `${s}_power`)) order(w, p, `${s}_power`);
  }
  if (!p.lines.def.q.length && have('factory') && min > 3 && p.credits > 700) {
    const n = (id: string) => own.filter(e => e.t === id).length, wings = w.players.some(q => w.foes(p.id, q.id) && ((q.count.kestrel ?? 0) + (q.count.skyranger ?? 0) + (q.count.wasp ?? 0) + (q.count.vulture ?? 0) + (q.count.airship ?? 0) > 1)), big = s === 'c' ? 'c_tower' : 'd_coil', aa = s === 'c' ? 'c_sam' : 'd_flak', far = s === 'c' ? 'c_cannon' : 'd_mortar', sup = s === 'c' ? 'c_lance' : 'd_silo';
    const spare = p.power - p.drain;
    if (save && p.credits > 2500) { if (spare > 210) order(w, p, sup); }
    else if (s === 'd' && w.setup.supers && p.lvl > 1 && have('lab') && !n('d_veil') && min > 11 && rich && spare > 210 && canBuild(w, p, 'd_veil')) order(w, p, 'd_veil');
    else if (s === 'c' && p.lvl > 0 && have('lab') && n('c_shield') < (min > 16 ? 2 : 1) && spare > 110 && canBuild(w, p, 'c_shield')) order(w, p, 'c_shield');
    else if (s === 'd' && n('d_bunker') < 1 && min > 6 && canBuild(w, p, 'd_bunker')) order(w, p, 'd_bunker');
    else if (n(`${s}_gun`) < clamp(min / 3 * L.guns, 1, 4)) order(w, p, `${s}_gun`);
    else if (n(aa) < (wings ? 2 + p.lvl : min > 9 ? 1 : 0) * L.guns && spare > 55) order(w, p, aa);
    else if (n(far) < clamp((min - 9) / 5 * L.guns, 0, 2) && spare > 110 && canBuild(w, p, far)) order(w, p, far);
    else if (n(big) < clamp((min - 4) / 2.6 * L.guns, 0, save ? 3 : min > 24 ? 2 : 6) && spare > 80 && canBuild(w, p, big)) order(w, p, big);
  }
}
/** A good free place for a building: near the middle, with lanes between the houses; guns stand towards the enemy. */
export function site(w: World, p: Player, id: string, hq: { x: number; y: number }, free = false): [number, number] | null {
  const d = DEFS[id], W = d.w!, H = d.h!, X = Math.floor(hq.x), Y = Math.floor(hq.y), R = d.role === 'yard' ? 20 : 17, f = w.field, n = w.n; let best: [number, number] | null = null, bs = 1e9;
  const foe = enemyBase(w, p), face = Math.atan2(foe[1] - hq.y, foe[0] - hq.x), guns = d.tab === 'def' && !d.super ? w.blds[p.id + 1].filter(b => DEFS[b.t].tab === 'def') : [];
  let ore: [number, number] | null = null; if (d.role === 'refinery') { let bd = 1e9; const others = w.blds[p.id + 1].filter(b => DEFS[b.t].role === 'refinery'); for (const [x, y] of f.drills) { const q = dist(x, y, hq.x, hq.y) + others.filter(o => dist(o.x, o.y, x, y) < 13).length * 9; if (q < bd) { bd = q; ore = [x, y]; } } }
  for (let y = Y - R; y <= Y + R; y++) for (let x = X - R; x <= X + R; x++) {
    if (x < 1 || y < 1 || x + W >= n || y + H >= n) continue;
    const cx = x + W / 2, cy = y + H / 2, r = dist(cx, cy, hq.x, hq.y); if (r > R) continue;
    let s = r + w.rng.next() * 1.5;
    if (guns.length || (d.tab === 'def' && !d.super)) { s = Math.abs(r - 9) * 0.8 + Math.abs(wrap(Math.atan2(cy - hq.y, cx - hq.x) - face)) * (d.gun?.noGround ? 0.8 : 3.2) + w.rng.next(); for (const g of guns) { const q = dist(g.x, g.y, cx, cy); if (q < 3) s += (3 - q) * (g.t === id ? 2.4 : 1.2); } }
    if (ore) s = dist(cx + 1, cy, ore[0], ore[1]) * 1.5 + r * 0.5 + w.rng.next();
    if (s >= bs) continue;
    if (!canSite(w, p.id, id, x, y, free)) continue;
    // keep one lane around everything, two in front of a factory
    let lane = true; for (let j = -1; j <= H + (d.role === 'factory' ? 1 : 0) && lane; j++) for (let i = -1; i <= W; i++) { const c = (y + j) * n + x + i; if (w.bld[c] || (d.role === 'refinery' && i === W && !f.land[c])) { lane = false; break; } }
    if (!lane) continue; bs = s; best = [x, y];
  }
  return best;
}
const canSite = (w: World, o: number, id: string, x: number, y: number, free: boolean) => { if (!free) return canPlace(w, o, id, x, y); const d = DEFS[id], f = w.field; for (let j = 0; j < d.h!; j++) for (let i = 0; i < d.w!; i++) { const c = (y + j) * w.n + x + i; if (!f.ok(x + i, y + j) || w.bld[c] || (d.role === 'yard' ? !f.water[c] : !f.flat[c] || f.ore[c] || !w.walk[c])) return false; } return true; };

export function enemyBase(w: World, p: Player): [number, number] {
  let best: [number, number] = [w.n / 2, w.n / 2], bd = 1e9; const me = w.blds[p.id + 1][0] ?? w.units[p.id + 1][0]; if (!me) return best;
  for (const q of w.players) if (w.foes(p.id, q.id) && !q.dead) { const b = w.blds[q.id + 1][0] ?? w.units[q.id + 1][0]; if (!b) continue; const d = dist(b.x, b.y, me.x, me.y); if (d < bd) { bd = d; best = [b.x, b.y]; } }
  return best;
}

// ---------------------------------------------------------------- training
function train(w: World, p: Player, mine: Ent[], base: Ent[]) {
  const L = LEVEL[p.lvl], s = p.side[0], b = p.brain!, haulers = mine.filter(e => isHauler(e.t)).length, want = Math.min(p.roles.refinery * 2, L.haulers), army = mine.filter(fights), rest = saving(w, p) && army.length > L.max * 0.3 ? 2600 : 0;
  if (!p.lines.veh.q.length && p.roles.factory) {
    if (haulers < want && p.roles.refinery) order(w, p, `${s}_hauler`);
    else if (army.length < L.max && p.credits > Math.max(rest, p.lines.bld.q.length ? 900 : 350)) pick(w, p, 'veh');
  }
  if (!p.lines.inf.q.length && p.roles.barracks) {
    const oil = w.blds[0].find(e => (e.t === 'n_derrick' || e.t === 'n_clinic') && base[0] && dist(e.x, e.y, base[0].x, base[0].y) < 48);
    if (oil && p.lvl > 0 && b.eng < w.tick && !mine.some(e => e.t === 'engineer') && p.credits > 900 && p.roles.factory) { order(w, p, 'engineer'); b.eng = w.tick + 75 * TICKS; }
    else if (army.length < L.max && mine.filter(e => DEFS[e.t].kind === 'inf').length < L.max * 0.55 && p.credits > Math.max(rest, p.lines.bld.q.length ? 700 : 200)) pick(w, p, 'inf');
  }
  if (!p.lines.air.q.length && p.lvl > 0 && p.credits > Math.max(rest, 1800)) order(w, p, 'kestrel');
  if (!p.lines.sea.q.length && p.roles.yard && mine.filter(e => DEFS[e.t].kind === 'sea').length < 2 + p.lvl * 2 && p.credits > Math.max(rest, 1300)) pick(w, p, 'sea');
}
function pick(w: World, p: Player, kind: 'inf' | 'veh' | 'sea') {
  const wings = w.players.some(q => w.foes(p.id, q.id) && ((q.count.airship ?? 0) * 3 + (q.count.kestrel ?? 0) + (q.count.skyranger ?? 0) + (q.count.wasp ?? 0) + (q.count.vulture ?? 0) > 2));
  const l = MIX[p.side].filter(([id]) => (DEFS[id].kind === kind || (kind === 'veh' && DEFS[id].kind === 'air')) && (p.lvl > 1 || (id !== 'spy' && id !== 'psion' && id !== 'demo')) && canBuild(w, p, id) && p.credits > DEFS[id].cost * 0.4).map(([id, k]) => [id, k * (wings && (DEFS[id].gun?.air || DEFS[id].gun2?.air) ? 2.5 : 1)] as const);
  let r = w.rng.next() * l.reduce((a, q) => a + q[1], 0); for (const [id, k] of l) if ((r -= k) <= 0) { order(w, p, id); return; }
}

// ---------------------------------------------------------------- fighting
function army(w: World, p: Player, mine: Ent[]) {
  const b = p.brain!, L = LEVEL[p.lvl], hq = w.blds[p.id + 1][0]; if (!hq) { for (const e of mine) if (fights(e) && e.ord.k === 'guard') { const f = enemyBase(w, p); setOrder(w, e, { k: 'hunt', x: f[0], y: f[1] }); } return; }
  const inSquad = new Set(b.squads.flatMap(s => s.ids)), free = mine.filter(e => fights(e) && !e.lord && !inSquad.has(e.id) && !e.leave && DEFS[e.t].kind !== 'sea' && e.t !== 'kestrel');
  if (!b.gx || w.tick % (30 * TICKS) < 40) { const f = enemyBase(w, p), a = Math.atan2(f[1] - hq.y, f[0] - hq.x); let r = 11; while (r > 5 && !w.passable(hq, hq.x + Math.cos(a) * r, hq.y + Math.sin(a) * r)) r--; const c = w.paths.nearest(hq.x + Math.cos(a) * r, hq.y + Math.sin(a) * r, w.areaL, w.mainArea()); if (c >= 0) { b.gx = (c % w.n) + 0.5; b.gy = Math.floor(c / w.n) + 0.5; } }
  const call = w.tick - p.alarm.at < 9 * TICKS && dist(p.alarm.x, p.alarm.y, hq.x, hq.y) < 34;
  if (call) for (const e of free) { if (e.ord.k === 'guard' && !e.tgt && dist(e.x, e.y, p.alarm.x, p.alarm.y) > 5) setOrder(w, e, { k: 'hunt', x: p.alarm.x, y: p.alarm.y }); }
  else for (const e of free) if (e.ord.k === 'guard' && !e.tgt && dist(e.x, e.y, b.gx, b.gy) > 7 && e.still > 40) { const [q] = spread(w, [e], b.gx + (e.id % 7) - 3, b.gy + (e.id % 5) - 2); setOrder(w, e, { k: 'hunt', x: q[0], y: q[1] }); }
  // time to attack?
  const val = free.reduce((a, e) => a + worth(e), 0), need = L.worth + L.more * b.wave;
  if (w.tick > b.at && (val > Math.min(need, 26000) || (w.tick > b.at + (1.6 + Math.min(1.6, b.wave * 0.2)) * MIN && val > need * 0.5) || free.length >= L.max * 0.8)) {
    const team = free.filter(() => w.rng.chance(0.9)), foes = w.players.filter(q => w.foes(p.id, q.id) && !q.dead); if (!foes.length || !team.length) return;
    foes.sort((a, c) => away(w, a, hq) - away(w, c, hq)); const foe = foes[w.rng.chance(0.75) ? 0 : w.rng.int(foes.length)], goal = target(w, foe, hq.x, hq.y, b.wave); if (!goal) return;
    const s = w.paths.find(w.field.cell(b.gx, b.gy), w.paths.nearest(goal.x, goal.y, w.areaL, w.mainArea()), w.walk, w.toll, w.crowd, 0.3); let gx = b.gx, gy = b.gy;
    if (s.length > 2) { let L2 = 0, x = b.gx, y = b.gy; for (let i = 0; i < s.length; i += 2) { L2 += dist(x, y, s[i], s[i + 1]); x = s[i]; y = s[i + 1]; } let run = L2 - 20; x = b.gx; y = b.gy; for (let i = 0; i < s.length && run > 0; i += 2) { const q = dist(x, y, s[i], s[i + 1]), k = Math.min(1, run / q); gx = x + (s[i] - x) * k; gy = y + (s[i + 1] - y) * k; run -= q; x = s[i]; y = s[i + 1]; } }
    const sq: Squad = { ids: team.map(e => e.id), x: goal.x, y: goal.y, gx, gy, at: w.tick, phase: 0, worth: team.reduce((a, e) => a + worth(e), 0), foe: foe.id }; b.squads.push(sq);
    const pos = spread(w, team, gx, gy); team.forEach((e, i) => setOrder(w, e, { k: 'hunt', x: pos[i][0], y: pos[i][1] }));
    b.wave++; b.at = w.tick + L.gap * MIN * (0.85 + w.rng.next() * 0.3);
  }
  // jets strike together
  const jets = mine.filter(e => e.t === 'kestrel'), full = jets.filter(e => e.ammo === 2 && e.z < 0.1);
  if (full.length >= Math.min(3, jets.length) && full.length && w.tick > b.jets) { const f = w.players.filter(q => w.foes(p.id, q.id) && !q.dead); if (f.length) { const q = w.rng.pick(f), l = [...w.units[q.id + 1].filter(e => isHauler(e.t) || worth(e) >= 1200), ...w.blds[q.id + 1].filter(e => !isWall(e.t) && DEFS[e.t].cost >= 800)].filter(e => e.z < 0.4 && !e.prey); if (l.length) { const t = w.rng.pick(l); for (const e of full) setOrder(w, e, { k: 'attack', id: t.id }); } } b.jets = w.tick + 70 * TICKS; }
  // ships look for a fight on their own
  const ships = mine.filter(e => DEFS[e.t].kind === 'sea' && e.ord.k === 'guard' && !e.tgt && e.still > 40);
  if (ships.length >= 2 && w.tick % 400 < 40) { const f = w.players.filter(q => w.foes(p.id, q.id) && !q.dead); if (f.length) { const q = w.rng.pick(f), t = w.blds[q.id + 1].find(e => DEFS[e.t].role === 'yard') ?? w.blds[q.id + 1][0]; if (t) { const c = w.paths.nearest(t.x, t.y, w.areaS, w.mainS); if (c >= 0) { const pos = spread(w, ships, (c % w.n) + 0.5, Math.floor(c / w.n) + 0.5); ships.forEach((e, i) => setOrder(w, e, { k: 'hunt', x: pos[i][0], y: pos[i][1] })); } } } }
}
const away = (w: World, q: Player, hq: Ent) => { const b = w.blds[q.id + 1][0]; return b ? dist(b.x, b.y, hq.x, hq.y) : 1e6; };
/** What to go for: at first whatever is near, later what hurts most. */
function target(w: World, foe: Player, x: number, y: number, wave: number): Ent | null {
  const l = w.blds[foe.id + 1].filter(b => !isWall(b.t) && DEFS[b.t].side !== 'civil'); if (!l.length) return w.units[foe.id + 1].find(e => !e.prey) ?? null;
  const like: Partial<Record<Role, number>> = { refinery: 14, power: 9, factory: 12, hq: 8 }; let best: Ent | null = null, bs = 1e9;
  for (const b of l) { const d = DEFS[b.t], s = dist(b.x, b.y, x, y) - (wave > 1 ? (like[d.role!] ?? 0) + (d.super ? 22 : 0) : 0) + w.rng.next() * 8; if (s < bs) { bs = s; best = b; } } return best;
}
/** Groups on the attack: gather, go in, look for the next thing to break, and give up when little is left. */
export function squads(w: World, p: Player) {
  const b = p.brain!;
  b.squads = b.squads.filter(s => {
    const l = s.ids.map(i => w.byId.get(i)).filter((e): e is Ent => !!e && e.o === p.id && !e.prey); s.ids = l.map(e => e.id); if (!l.length) return false;
    const val = l.reduce((a, e) => a + worth(e), 0), cx = l.reduce((a, e) => a + e.x, 0) / l.length, cy = l.reduce((a, e) => a + e.y, 0) / l.length;
    if (s.phase === 0) { const here = l.filter(e => dist(e.x, e.y, s.gx, s.gy) < 7).length; if (here > l.length * 0.7 || w.tick - s.at > 55 * TICKS) { s.phase = 1; s.at = w.tick; const pos = spread(w, l, s.x, s.y); l.forEach((e, i) => setOrder(w, e, { k: 'hunt', x: pos[i][0], y: pos[i][1] })); veil(w, p, l); } return true; }
    if (!p.swarm && val < s.worth * 0.22 && p.lvl > 0) { for (const e of l) setOrder(w, e, { k: 'move', x: b.gx, y: b.gy }); return false; }
    const idle = l.filter(e => e.ord.k === 'guard' && !e.tgt && !e.leave);
    if (idle.length) {
      let foe: Player | undefined = w.players[s.foe]; if (!foe || foe.dead) foe = w.players.find(q => w.foes(p.id, q.id) && !q.dead); if (!foe) return false; s.foe = foe.id;
      const t = target(w, foe, cx, cy, 0); if (t) { s.x = t.x; s.y = t.y; const pos = spread(w, idle, t.x, t.y); idle.forEach((e, i) => setOrder(w, e, weaponless(e, t) ? { k: 'move', x: pos[i][0], y: pos[i][1] } : { k: 'hunt', x: pos[i][0], y: pos[i][1] })); }
    }
    return true;
  });
}
const weaponless = (e: Ent, t: Ent) => !!DEFS[e.t].gun?.noGround && t.z < 0.4;
function veil(w: World, p: Player, l: Ent[]) { if (!isReady(p, 'veil')) return; const v = l.filter(e => DEFS[e.t].kind === 'veh'); if (v.length < 3) return; let best = v[0], bn = 0; for (const e of v) { const n = v.filter(q => dist(q.x, q.y, e.x, e.y) < 2.3).length; if (n > bn) { bn = n; best = e; } } launch(w, p, 'veil', best.x, best.y); }

function chores(w: World, p: Player, mine: Ent[], base: Ent[]) {
  for (const b of base) if (!b.fix && b.hp < b.max * 0.75 && p.credits > 250 && DEFS[b.t].tab !== undefined) b.fix = true;
  for (const e of mine) if (e.t === 'engineer' && e.ord.k === 'guard') { let best: Ent | null = null, bd = 60; for (const q of w.blds[0]) if ((q.t === 'n_derrick' || q.t === 'n_clinic') && canEnter(w, e, q)) { const d = dist(q.x, q.y, e.x, e.y); if (d < bd) { bd = d; best = q; } } if (best) setOrder(w, e, { k: 'enter', id: best.id }); }
  // spies look for the richest door, soldiers fill the bunkers, stolen units go straight at their old friends
  for (const e of mine) if (e.t === 'spy' && e.ord.k === 'guard' && !e.leave) { const l = w.players.filter(q => w.foes(p.id, q.id) && !q.dead).flatMap(q => w.blds[q.id + 1].filter(t => ['refinery', 'power', 'barracks', 'factory'].includes(DEFS[t.t].role ?? '') || DEFS[t.t].super)); if (l.length) setOrder(w, e, { k: 'enter', id: w.rng.pick(l).id }); }
  for (const b of base) if (b.t === 'd_bunker' && !b.up && (b.cargo?.length ?? 0) < 3) { const e = mine.find(u => (u.t === 'trooper' || u.t === 'flaktrooper') && u.ord.k === 'guard' && !u.tgt && !p.brain!.squads.some(s => s.ids.includes(u.id)) && dist(u.x, u.y, b.x, b.y) < 24); if (e) setOrder(w, e, { k: 'enter', id: b.id }); }
  for (const e of mine) if (e.lord && e.ord.k === 'guard' && !e.tgt && DEFS[e.t].gun) { const f = enemyBase(w, p); setOrder(w, e, { k: 'hunt', x: f[0], y: f[1] }); }
  if (isReady(p, 'drop') && p.lvl > 0) { const l = w.players.filter(q => w.foes(p.id, q.id) && !q.dead).flatMap(q => w.blds[q.id + 1].filter(t => !isWall(t.t) && DEFS[t.t].side !== 'civil')); if (l.length) { let best = l[0], bs = 1e9; for (const t of l) { const g = l.filter(o => (DEFS[o.t].gun || DEFS[o.t].seats) && dist(o.x, o.y, t.x, t.y) < 9).length, s = g * 3 + w.rng.next() * 5 - (DEFS[t.t].role === 'refinery' ? 4 : 0); if (s < bs) { bs = s; best = t; } } launch(w, p, 'drop', best.x + 2, best.y + 3); } }
  // tired vehicles go to the depot
  const pad = base.find(b => DEFS[b.t].role === 'depot' && !b.up); if (pad && p.lvl > 0) for (const e of mine) if (DEFS[e.t].kind === 'veh' && e.hp < e.max * 0.45 && e.ord.k === 'guard' && !e.tgt) { setOrder(w, e, { k: 'enter', id: pad.id }); break; }
  for (const k of ['nuke', 'lance'] as const) if (isReady(p, k)) {
    let best: Ent | null = null, bs = 3000;
    for (const q of w.players) if (w.foes(p.id, q.id) && !q.dead) { const l = [...w.blds[q.id + 1], ...w.units[q.id + 1]]; for (const c of w.blds[q.id + 1]) { let s = 0; for (const e of l) if (dist(e.x, e.y, c.x, c.y) < (k === 'nuke' ? 5 : 3.5)) s += worth(e); s *= 0.8 + w.rng.next() * 0.4; if (s > bs) { bs = s; best = c; } } }
    if (best) launch(w, p, k, best.x, best.y);
  }
}
export { nearBase };
