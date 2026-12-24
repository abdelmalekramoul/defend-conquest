import type { ComponentChildren, JSX } from 'preact';
import { useEffect, useRef, useState } from 'preact/hooks';
import { DEFS, LIST, POWERS, TICKS, VERSUS, buildSeconds, isBuilding, isHauler, lineOf, type Def, type PowerId, type Tab } from '../data/rules.ts';
import { canDeploy, deployAll, scatter, stop } from '../game/commands.ts';
import type { Game } from '../game/game.ts';
import type { Match } from '../game/match.ts';
import { SPEEDS, keep, options } from '../game/save.ts';
import { POWER_PICTURE } from '../render/icons.ts';
import { Radar } from '../render/radar.ts';
import { allowed, price } from '../sim/base.ts';
import { chargeTicks, isReady, launch } from '../sim/powers.ts';
import type { Ent, Player } from '../sim/state.ts';
import { room } from '../sim/units.ts';
import { Sign, clock, hex, type SignName } from './parts.tsx';

const TABS: [Tab, string, SignName][] = [['bld', 'Buildings (Q)', 'bld'], ['def', 'Defences and superweapons (W)', 'def'], ['inf', 'Soldiers (E)', 'inf'], ['veh', 'Vehicles, aircraft and ships (R)', 'veh']];
const ROLE: Record<string, string> = { hq: 'Headquarters', power: 'power plant', refinery: 'Ore Refinery', barracks: 'Barracks', factory: 'War Factory', radar: 'radar', depot: 'Service Depot', lab: 'lab', yard: 'Shipyard' };
/**
 * A press counts the moment the mouse button goes down. The panels are drawn again ten times a second,
 * and a click that waits for the button to come up can get lost between two drawings.
 */
const tap = (f: (e: MouseEvent) => void) => ({
  onPointerDown: (e: PointerEvent) => { if (e.button === 0 && e.pointerType !== 'touch') f(e); }, onMouseDown: (e: MouseEvent) => e.preventDefault(),
  onClick: (e: MouseEvent) => { if (!e.detail || (e as PointerEvent).pointerType === 'touch') f(e); },
});
/** A photo out of the big sheet. */
const photo = (g: Game, id: string): Record<string, string> => { const s = g.sheet, at = s?.at[id]; return s && at ? { backgroundImage: `url(${s.url})`, backgroundSize: `${s.cols * 100}% ${s.rows * 100}%`, backgroundPosition: `${(at[0] / (s.cols - 1)) * 100}% ${(at[1] / (s.rows - 1)) * 100}%` } : {}; };

// ---------------------------------------------------------------- the panel on the right
function Item({ g, m, p, d, locked }: { g: Game; m: Match; p: Player; d: Def; locked: boolean }) {
  const l = p.lines[lineOf(d)], first = l.q[0] === d.id, n = l.q.filter(q => q === d.id).length, full = !!d.limit && (p.count[d.id] ?? 0) >= d.limit, ready = first && l.done, held = m.control.mode?.k === 'place' && m.control.mode.id === d.id;
  return <button class={`cam${locked ? ' locked' : ''}${full ? ' busy' : ''}${ready ? ' ready' : ''}${held ? ' held' : ''}`} style={photo(g, d.id)} data-def={d.id} aria-label={d.name} {...tap(e => m.pick(d.id, false, e.shiftKey))} onContextMenu={e => { e.preventDefault(); if (!locked) m.pick(d.id, true, e.shiftKey); }}>
    {first && !l.done && <i class={`wipe${l.hold ? ' hold' : ''}`} style={{ '--p': `${l.t * 360}deg` }} />}{locked && <Sign n="lock" s={18} />}{ready && <em>Ready</em>}{first && l.hold && <em class="hold">On hold</em>}{n > (d.kind === 'bld' && first ? 1 : 0) && <b class="count">{n}</b>}<span>{d.name}</span>
  </button>;
}
function Grid({ g, m, p }: { g: Game; m: Match; p: Player }) {
  const own = LIST.filter(d => d.tab === m.tabNow && !p.ban.includes(d.id) && (!d.super || m.w.setup.supers) && !(d.role === 'yard' && !m.w.field.water.some(c => c === 1)) && !(d.kind === 'sea' && !m.w.field.water.some(c => c === 1))), can = own.filter(d => allowed(m.w, p, d.id)), later = own.filter(d => !can.includes(d) && (d.side === p.side || d.side === 'any'));
  return <div class="grid" onContextMenu={e => e.preventDefault()}>{can.map(d => <Item key={d.id} g={g} m={m} p={p} d={d} locked={false} />)}{later.map(d => <Item key={d.id} g={g} m={m} p={p} d={d} locked />)}</div>;
}
function Money({ p }: { p: Player }) { const shown = useRef(p.credits), s = shown.current, d = p.credits - s; shown.current = Math.abs(d) < 3 ? p.credits : s + d * 0.35; return <div class="money" data-tip="Your credits"><i /><b>{Math.floor(shown.current).toLocaleString('en')}</b></div>; }
function RadarBox({ m, on }: { m: Match; on: boolean }) {
  const el = useRef<HTMLCanvasElement>(null), down = useRef(false); useEffect(() => { m.radar = new Radar(el.current!, m.w); return () => { m.radar = null; }; }, [m]);
  const at = (e: PointerEvent) => { const r = el.current!.getBoundingClientRect(); return m.radar!.from(m.w.field, (e.clientX - r.left) / r.width, (e.clientY - r.top) / r.height); }, look = (e: PointerEvent) => { if (!on) return; const [x, y] = at(e); m.view.stage.look(x, y); };
  return <div class={`radar${on ? '' : ' off'}`}><canvas ref={el} width={424} height={212} onContextMenu={e => e.preventDefault()} onPointerDown={e => { if (m.paused || !on) return; const [x, y] = at(e), md = m.control.mode; if (md?.k === 'power') { if (md.p === 'gate' && !md.from) m.control.mode = { ...md, from: [x, y] }; else if (launch(m.w, m.w.players[m.me], md.p, ...(md.from ?? [x, y]), x, y)) m.control.mode = null; return; } if (md?.k === 'hunt') { m.control.give({ c: 'hunt', k: 'hunt' }, x, y, e.shiftKey); m.control.mode = null; return; } if (e.button === 2) { if (m.control.sel.some(q => q.o === m.me && q.cx === undefined)) m.control.give({ c: 'move', k: 'move' }, x, y, e.shiftKey); return; } down.current = true; (e.target as HTMLElement).setPointerCapture(e.pointerId); look(e); }} onPointerMove={e => { if (down.current) look(e); }} onPointerUp={() => { down.current = false; }} />{!on && <span>{m.w.players[m.me].roles.radar ? 'No power' : 'Radar offline'}</span>}</div>;
}
/** Slower and faster, always in reach. */
const Pace = ({ m }: { m: Match }) => <div class="pace"><button class="icon" aria-label="Slower" data-tip="Slower (Page Down)" disabled={options.speed <= SPEEDS[0]} {...tap(() => m.pace(-1))}><Sign n="slow" s={14} /></button><b data-tip="Game speed">{options.speed}×</b><button class="icon" aria-label="Faster" data-tip="Faster (Page Up)" disabled={options.speed >= SPEEDS[SPEEDS.length - 1]} {...tap(() => m.pace(1))}><Sign n="fast" s={14} /></button></div>;
export function Sidebar({ g, m }: { g: Game; m: Match }) {
  const p = m.w.players[m.me], mode = m.control.mode, max = Math.max(200, p.power, p.drain) * 1.08, low = p.drain > p.power, wake = (t: Tab) => (['bld', 'def'].includes(t) ? p.lines[t as 'bld' | 'def'].done : false), work = (t: Tab) => (t === 'veh' ? ['veh', 'air', 'sea'] as const : [t]).some(k => p.lines[k].q.length > 0);
  return <aside class="bar play"><div class="top"><button class="icon" data-tip="Menu (Esc)" onClick={() => m.menu()}><Sign n="menu" /></button><Money p={p} /></div><RadarBox m={m} on={p.radar || !!m.w.over} />
    <div class="tools"><button class={`icon${mode?.k === 'fix' ? ' on' : ''}`} data-tip="Repair buildings (K)" {...tap(() => m.control.toggle('fix'))}><Sign n="fix" /></button><button class={`icon${mode?.k === 'sell' ? ' on' : ''}`} data-tip="Sell buildings (L)" {...tap(() => m.control.toggle('sell'))}><Sign n="sell" /></button><Pace m={m} /><span data-tip="Time played">{clock(m.w.tick / TICKS)}</span></div>
    <div class="tabs">{TABS.map(([t, tip, n]) => <button key={t} class={`${m.tabNow === t ? 'on' : ''}${wake(t) ? ' wake' : ''}${work(t) ? ' work' : ''}`} data-tip={tip} aria-label={tip} {...tap(() => m.tab(t))}><Sign n={n} s={24} /></button>)}</div>
    <div class="store"><div class={`power${low ? ' low' : p.power < p.drain * 1.25 ? ' tight' : ''}`} data-tip={`Power: ${p.power} made, ${p.drain} used${low ? '. Too little: everything slows down' : ''}`}><i style={{ height: `${(p.power / max) * 100}%` }} /><u style={{ bottom: `${(p.drain / max) * 100}%` }} /></div><Grid g={g} m={m} p={p} /></div></aside>;
}

// ---------------------------------------------------------------- over the picture
function Powers({ g, m }: { g: Game; m: Match }) {
  const { w } = m, p = w.players[m.me], mine = Object.keys(p.sw) as PowerId[]; return <div class="powers">{mine.map(k => { const full = chargeTicks(k), t = p.sw[k]!, ok = isReady(p, k), md = m.control.mode, on = md?.k === 'power' && md.p === k; return <button key={k} class={`cam${ok ? ' ready' : ''}${on ? ' held' : ''}`} style={photo(g, POWER_PICTURE[k])} data-tip={ok ? `${POWERS[k].name}: click, then choose the target` : `${POWERS[k].name} is charging`} {...tap(() => { if (ok) m.control.power(k); else m.sound.play('no'); })}>{!ok && <i class={`wipe${w.powered(p) ? '' : ' hold'}`} style={{ '--p': `${(t / full) * 360}deg` }} />}{ok ? <em>Ready</em> : <em class="time">{clock((full - t) / TICKS)}</em>}<span>{POWERS[k].name}</span></button>; })}
    {w.players.filter(q => q !== p && w.foes(q.id, p.id) && !q.dead).flatMap(q => (Object.keys(q.sw) as PowerId[]).filter(k => k !== 'drop').map(k => <div key={`${q.id}${k}`} class="threat" style={{ color: hex(q.color) }}><b>{POWERS[k].name}</b> {isReady(q, k) ? 'ready' : clock((chargeTicks(k) - q.sw[k]!) / TICKS)}</div>))}</div>;
}
function Lines({ m }: { m: Match }) { const now = performance.now(); return <div class="lines" aria-live="polite">{m.lines.map(l => ({ l, left: 6500 + l.text.length * 55 - now + l.t })).filter(q => q.left > 0).map(({ l, left }) => <p key={l.t + l.text} style={{ color: l.c, opacity: Math.min(1, left / 900) }}>{l.text}</p>)}</div>; }
function Goals({ m }: { m: Match }) { const { mode, setup, tick } = m.w; if (!mode.goals.length) return null; const next = setup.mode === 'defend' && mode.wave < setup.waves ? Math.max(0, mode.at - tick) / TICKS : 0; return <div class="goalbox"><ul class="goals">{mode.goals.map(q => <li key={q.text} class={q.done ? 'done' : q.lost ? 'lost' : q.bonus ? 'bonus' : ''}>{q.text}{q.of ? <b> {Math.min(q.n ?? 0, q.of)} / {q.of}</b> : null}</li>)}</ul>{setup.mode === 'defend' && <p>{mode.wave < setup.waves ? <>Wave {mode.wave + 1} in <b>{clock(next)}</b></> : 'Last wave'}{mode.left > 0 && <>, {mode.left} attackers left</>}</p>}{mode.data?.clock !== undefined && mode.data.clock > tick && <p>Time left <b>{clock((mode.data.clock - tick) / TICKS)}</b></p>}</div>; }

function Chosen({ g, m }: { g: Game; m: Match }) {
  const l = m.control.sel; if (!l.length) return null; const e = l[0], d = DEFS[e.t], kinds = new Map<string, Ent[]>(); for (const q of l) { const k = kinds.get(q.t); if (k) k.push(q); else kinds.set(q.t, [q]); }
  if (kinds.size > 1) return <div class="chosen">{[...kinds].slice(0, 9).map(([t, q]) => <button key={t} class="cam mini" style={photo(g, t)} data-tip={`Only ${DEFS[t].name}`} {...tap(() => m.control.select(q))}><b class="count">{q.length}</b></button>)}</div>;
  const hp = l.reduce((a, q) => a + q.hp, 0) / l.reduce((a, q) => a + q.max, 0), mine = e.o === m.me, owner = e.o >= 0 && !mine ? m.w.players[e.o].name : e.o < 0 ? 'Nobody' : '', more = l.length > 1 ? '' : isHauler(e.t) && mine ? `Load: ${Math.round(e.load ?? 0)} credits` : d.seats && e.cargo ? `Inside: ${d.seats - room(e)} of ${d.seats}` : e.vet ? (e.vet > 1 ? 'Elite' : 'Veteran') : d.power && mine ? `Power ${d.power > 0 ? '+' : ''}${d.power}` : e.kills ? `Kills: ${e.kills}` : '';
  return <div class="chosen one">{g.sheet?.at[e.t] && <i class="cam mini" style={photo(g, e.t)} />}<div><b>{d.name}{l.length > 1 ? ` ×${l.length}` : ''}</b><span class={`life${hp < 0.3 ? ' bad' : hp < 0.6 ? ' mid' : ''}`}><i style={{ width: `${hp * 100}%` }} /></span><small>{owner || more || `${Math.ceil(e.hp)} / ${e.max}`}</small></div></div>;
}
const Order = ({ n, tip, on, off, act }: { n: SignName; tip: string; on?: boolean; off?: boolean; act: () => void }): JSX.Element => <button class={`icon${on ? ' on' : ''}`} disabled={off} data-tip={tip} aria-label={tip} {...tap(() => { if (!off) act(); })}><Sign n={n} s={18} /></button>;
function Commands({ g, m }: { g: Game; m: Match }) {
  const c = m.control, mine = c.sel.filter(e => e.o === m.me), units = mine.filter(e => e.cx === undefined), groups = new Map<number, number>(); for (const [i, n] of c.hand.groups) if (m.w.byId.has(i)) groups.set(n, (groups.get(n) ?? 0) + 1);
  return <div class="command"><Chosen g={g} m={m} /><div class="orders"><Order n="stop" tip="Stop and stand guard (S)" off={!units.length} act={() => stop(m.w, m.me, mine)} /><Order n="hunt" tip="Attack everything on the way (A)" on={c.mode?.k === 'hunt'} off={!units.length} act={() => c.toggle('hunt')} /><Order n="deploy" tip="Deploy, dig in or unload (D)" off={!mine.some(canDeploy)} act={() => deployAll(m.w, m.me, mine)} /><Order n="scatter" tip="Scatter (X)" off={!units.length} act={() => scatter(m.w, m.me, mine)} /><Order n="type" tip="All of the same kind in view (T)" off={!units.length} act={() => dispatchEvent(new KeyboardEvent('keydown', { key: 't', code: 'KeyT' }))} /><Order n="army" tip="All fighters in view (P)" act={() => dispatchEvent(new KeyboardEvent('keydown', { key: 'p', code: 'KeyP' }))} /></div>
    {groups.size > 0 && <div class="groups">{[...groups].sort((a, b) => ((a[0] + 9) % 10) - ((b[0] + 9) % 10)).map(([n, k]) => <button key={n} data-tip={`Group ${n}: ${k} units`} {...tap(() => dispatchEvent(new KeyboardEvent('keydown', { key: String(n), code: `Digit${n}` })))}>{n}</button>)}</div>}</div>;
}

/** Tells beginners what to do next, by looking at what they have. */
function advice(m: Match): string {
  const { w } = m, p = w.players[m.me], r = p.roles, l = p.lines.bld, u = w.units[m.me + 1], fight = u.filter(e => DEFS[e.t].gun && e.st === undefined).length, name = (id: string) => DEFS[id].name, s = p.side[0];
  if (w.setup.mode === 'mission' || w.over) return ''; if (!r.hq) { const h = u.find(e => e.t.endsWith('_mhq')); return h ? (m.control.sel.includes(h) ? 'Click the Mobile HQ once more, or press D. It opens into your headquarters.' : 'Click your Mobile HQ, the big truck in the middle of the screen, to select it.') : ''; }
  if (l.done) return m.control.mode?.k === 'place' ? 'Move the mouse to a green place near your base and click.' : `${name(l.q[0])} is ready. Click its picture, then choose where it should stand.`;
  if (l.q.length) return l.hold ? `${name(l.q[0])} is on hold. Click its picture to go on.` : r.radar ? '' : `${name(l.q[0])} is being built. ${r.barracks ? 'Meanwhile, train soldiers on the third page of the sidebar.' : 'You can already send your soldiers to look around.'}`;
  if (p.drain > p.power) return 'Your base needs more power. Build another power plant.';
  if (!r.power) return `Now click ${name(`${s}_power`)} in the sidebar. Every base starts with power.`; if (!r.refinery) return 'Build an Ore Refinery close to the golden ore. It brings its own hauler.'; if (!r.barracks) return 'Build Barracks to train soldiers.'; if (!r.factory) return 'Build a War Factory to make tanks.';
  if (fight < 10) return 'Train more soldiers and tanks. Shift + click orders five at once.'; if (!r.radar) return `Build ${name(p.side === 'coalition' ? 'c_air' : 'd_radar')} to see the small map.`; if (r.refinery < 2) return 'A second refinery doubles your income.';
  return p.stats.kills + p.stats.razed < 15 ? 'Drag a box around your army, press A and click far away: they attack everything on the way. Find the enemy base!' : '';
}
function Tips({ m }: { m: Match }) { if (!options.tips) return null; const t = advice(m); return t ? <div class="advice"><b>Advice</b><p>{t}</p><button aria-label="No more advice" data-tip="No more advice" {...tap(() => { options.tips = false; keep(); m.onHud(); })}><Sign n="close" s={12} /></button></div> : null; }
export const Hud = ({ g, m }: { g: Game; m: Match }) => <><div class="over"><Lines m={m} /><Goals m={m} /><Powers g={g} m={m} /><Tips m={m} /><Commands g={g} m={m} />{m.w.over && <div class={`banner ${m.w.over.win ? 'win' : 'loss'}`}>{m.w.over.win ? 'Mission accomplished' : 'Mission failed'}</div>}</div><Sidebar g={g} m={m} /></>;

// ---------------------------------------------------------------- the note next to the mouse
const good = (d: Def) => { const g = d.gun; if (!g) return ''; const v = VERSUS[g.wh], o: string[] = []; if (!g.noGround) { if (v.inf >= 1) o.push('soldiers'); if (Math.max(v.light, v.heavy * 1.15) >= 0.9) o.push('vehicles'); if (v.bld >= 0.65) o.push('buildings'); } if (g.air) o.push('aircraft'); if (d.kind === 'sea' && !g.noGround) o.push('ships'); return o.join(', '); };
function Card({ g, id }: { g: Game; id: string }): ComponentChildren {
  const m = g.match; if (!m) return null; const p = m.w.players[m.me], d = DEFS[id], cost = price(p, d), miss = d.needs.filter(r => !p.roles[r]), best = good(d); if (!isBuilding(id) && !miss.length && !allowed(m.w, p, id)) miss.push(d.kind === 'inf' ? 'barracks' : 'factory');
  return <><h4>{d.name}</h4><p class="cost"><span class={p.credits < cost ? 'bad' : ''}><Sign n="sell" s={13} />{cost.toLocaleString('en')}</span><span><Sign n="clock" s={13} />{clock(buildSeconds(d))}</span>{d.power ? <span class={d.power < 0 && p.power + d.power < p.drain ? 'bad' : ''}><Sign n="power" s={13} />{d.power > 0 ? '+' : ''}{d.power}</span> : null}</p><p>{d.text}</p>{best && <p class="good">Good against {best}</p>}{miss.length > 0 && <p class="bad">Needs {miss.map(r => ROLE[r]).join(' and ')}</p>}{d.limit === 1 && <p class="dim">Only one at a time</p>}</>;
}
export function Hint({ g }: { g: Game }) {
  const [at, set] = useState<{ x: number; y: number; w: number; tip?: string; def?: string } | null>(null); useEffect(() => { const ui = document.getElementById('ui')!, f = (e: Event) => { const q = (e.target as Element).closest?.<HTMLElement>('[data-tip],[data-def]'); if (!q) { set(null); return; } const r = q.getBoundingClientRect(), z = options.ui; set({ x: r.left / z, y: (r.top + r.height / 2) / z, w: r.width / z, tip: q.dataset.tip, def: q.dataset.def }); }, off = () => set(null); ui.addEventListener('pointerover', f); document.addEventListener('pointerleave', off); document.getElementById('view')?.parentElement?.addEventListener('pointerdown', off); return () => { ui.removeEventListener('pointerover', f); document.removeEventListener('pointerleave', off); }; }, []);
  if (!at) return null; const W = innerWidth / options.ui, H = innerHeight / options.ui, side = at.x > W - 260, low = at.y > H - 130; return <div class={`hint${at.def ? ' card' : ''}`} style={side ? { right: `${W - at.x + 10}px`, top: `${Math.min(Math.max(at.y, 60), H - 90)}px`, transform: 'translateY(-50%)' } : low ? { left: `${at.x + at.w / 2}px`, bottom: `${H - at.y + 24}px`, transform: 'translateX(-50%)' } : { left: `${at.x + at.w / 2}px`, top: `${at.y + 26}px`, transform: 'translateX(-50%)' }}>{at.def ? <Card g={g} id={at.def} /> : at.tip}</div>;
}
