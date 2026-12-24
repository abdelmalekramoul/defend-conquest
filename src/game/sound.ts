import { clamp } from '../core/math.ts';
import { DEFS, isWall } from '../data/rules.ts';
import { CALLS, SPEAKER, VOICES } from '../data/voices.ts';
import type { View } from '../render/view.ts';
import { LANCE_FROM } from '../sim/powers.ts';
import type { Ent, Ev } from '../sim/state.ts';
import type { World } from '../sim/world.ts';
import type { Match } from './match.ts';
import { options } from './save.ts';

const any = <T>(l: T[]) => l[Math.floor(Math.random() * l.length)], RIFLE = ['rifle1', 'rifle2', 'rifle3'], MG = ['mg1', 'mg2'], CANNON = ['cannon1', 'cannon2'], HEAVY = ['heavy1', 'heavy2'], FLAK = ['flak1', 'flak2'], ARC = ['arc1', 'arc2'], SMALL = ['boomS1', 'boomS2', 'boomS3'], MID = ['boomM1', 'boomM2', 'boomM3'], LARGE = ['boomL1', 'boomL2'], DIE = ['die1', 'die2', 'die3', 'die4'];
/** Sound of each weapon: names, loudness, speed. */
const GUNS: Record<string, [string[], number, number]> = {
  ranger: [RIFLE, 0.6, 1], ranger2: [MG, 0.6, 1.15], trooper: [RIFLE, 0.6, 0.92], garrison: [RIFLE, 0.6, 1.05], skyranger: [RIFLE, 0.6, 1.25], d_hauler: [MG, 0.6, 1], c_gun: [MG, 0.75, 0.92], d_gun: [MG, 0.75, 1], intercept: [MG, 0.6, 1.3], agent: [['pistol'], 0.8, 1], major: [['pistol'], 0.9, 0.85],
  lynx: [CANNON, 0.8, 1.06], bison: [CANNON, 0.85, 0.9], behemoth: [HEAVY, 0.9, 1], destroyer: [HEAVY, 0.85, 1.05], falcon: [['missile'], 0.6, 1.1], c_sam: [['missile'], 0.75, 1], cruiser: [['missile'], 0.75, 0.95], behemoth2: [['missile'], 0.6, 1.05], kestrel: [['missile'], 0.7, 0.8], thunder: [['rocket'], 0.8, 1.05], dread: [['rocket'], 0.95, 0.85],
  flaktrooper: [FLAK, 0.65, 1.1], flaktrack: [FLAK, 0.75, 1], d_flak: [FLAK, 0.9, 0.82], shock: [ARC, 0.65, 1.1], d_coil: [ARC, 0.95, 0.82], phantom: [['phantom'], 0.7, 1], helios: [['beam1'], 0.75, 1], c_tower: [['beam2'], 0.95, 1], sub: [['torpedo'], 0.8, 1], airship: [['whistle'], 0.7, 1], ripper: [['saw'], 0.6, 1],
  marksman: [['sniper'], 0.85, 1], phaser: [['phantom'], 0.4, 1.5], pyro: [['flame'], 0.6, 1], psion: [['mind'], 0.8, 1], rail: [['rail1'], 0.8, 1], c_cannon: [['rail2'], 0.95, 1], tempest: [ARC, 0.75, 1.25], wasp: [['missile'], 0.55, 1.2], vulture: [['missile'], 0.55, 1.35], hydra: [FLAK, 0.75, 1.15], carrier: [['gnat'], 0.8, 1], d_mortar: [['plasma'], 0.95, 1],
};
const BLAST: Record<string, [string[], number]> = { thunder: [MID, 0.9], dread: [MID, 1], kestrel: [MID, 0.8], airship: [MID, 0.9], behemoth: [SMALL, 0.75], bison: [SMALL, 0.65], lynx: [SMALL, 0.6], destroyer: [SMALL, 0.75], falcon: [SMALL, 0.55], sub: [SMALL, 0.8], phantom: [SMALL, 0.45], helios: [SMALL, 0.45], c_tower: [SMALL, 0.5], c_cannon: [SMALL, 0.75], vulture: [SMALL, 0.5], wasp: [SMALL, 0.45], carrier: [SMALL, 0.8], d_mortar: [MID, 0.8] };
const LOOPS = ['tanks', 'jets', 'props', 'land_green', 'land_snow', 'land_desert'], PIECES = ['march', 'steel', 'frost'];
const URGENT = /attack|taken over|infiltrated|Warning|launch_|Mission|ready_|defeated|start/;

/** Everything that can be heard. The sounds come out of one file and are unpacked when they are needed. */
export class Sound {
  private ctx: AudioContext | null = null; private main!: GainNode; private fx!: GainNode; private talk!: GainNode; private data: Uint8Array | null = null; private head: Record<string, [number, number]> = {}; private base = 0; private clips = new Map<string, AudioBuffer | null>(); private live = 0; private last = new Map<string, number>();
  private loops = new Map<string, GainNode>(); private queue: { k: string; at: number }[] = []; private until = 0; private unitNode: AudioBufferSourceNode | null = null; private lastLine = ''; private song: HTMLAudioElement | null = null; private songName = ''; private where: 'menu' | 'battle' | '' = ''; private vol = 0; private hush = 0; private order: string[] = []; private muted = false; private side = 'c'; private slow = 0; private off = false;

  async load() {
    addEventListener('pointerdown', () => this.wake(), { capture: true }); addEventListener('keydown', () => this.wake(), { capture: true });
    document.getElementById('ui')?.addEventListener('click', e => { if ((e.target as Element).closest('.menu button, .stage button')) this.play('click'); });
    try { const b = new Uint8Array(await (await fetch('assets/sound.bin')).arrayBuffer()), n = new DataView(b.buffer).getUint32(0, true); this.head = JSON.parse(new TextDecoder().decode(b.subarray(4, 4 + n))); this.base = 4 + n; this.data = b; } catch { this.data = null; }
  }
  /** Browsers only allow sound after the first click. */
  wake() {
    if (this.ctx) { if (this.ctx.state === 'suspended' && !this.off) void this.ctx.resume(); if (this.song?.paused && !this.off && !this.hush) void this.song.play().catch(() => 0); return; }
    if (typeof AudioContext === 'undefined') return; const c = this.ctx = new AudioContext({ latencyHint: 'interactive' }), g = (to: AudioNode) => { const n = c.createGain(); n.connect(to); return n; }, press = c.createDynamicsCompressor(); press.threshold.value = -14; press.ratio.value = 5; press.attack.value = 0.004; press.release.value = 0.16; press.connect(c.destination); this.main = g(press); this.fx = g(this.main); this.talk = g(this.main); this.levels();
    void (async () => { for (const k of Object.keys(this.head)) if (!k.includes(':')) await this.clip(k); for (const k of LOOPS) { const b = this.clips.get(k); if (!b) continue; const s = c.createBufferSource(), v = g(this.fx); s.buffer = b; s.loop = true; v.gain.value = 0; s.connect(v); s.start(); this.loops.set(k, v); } })(); this.music();
  }
  levels() { if (this.ctx) { const t = this.ctx.currentTime; this.main.gain.setTargetAtTime(this.muted ? 0 : 1, t, 0.03); this.fx.gain.setTargetAtTime(options.sound ** 1.5, t, 0.03); this.talk.gain.setTargetAtTime(options.voice ** 1.5 * 1.1, t, 0.03); } }
  toggle() { this.muted = !this.muted; this.levels(); }
  suspend(on: boolean) { this.off = on; if (on) { void this.ctx?.suspend(); this.song?.pause(); } else { void this.ctx?.resume(); if (this.ctx) void this.song?.play().catch(() => 0); } }
  private async clip(k: string): Promise<AudioBuffer | null> { const had = this.clips.get(k); if (had !== undefined || !this.ctx || !this.data) return had ?? null; const h = this.head[k]; this.clips.set(k, null); if (!h) return null; try { const b = await this.ctx.decodeAudioData(this.data.slice(this.base + h[0], this.base + h[0] + h[1]).buffer); this.clips.set(k, b); return b; } catch { return null; } }
  private emit(b: AudioBuffer, to: AudioNode, g: number, pan = 0, rate = 1, wait = 0) { const c = this.ctx!, s = c.createBufferSource(), v = c.createGain(); s.buffer = b; s.playbackRate.value = rate; v.gain.value = g; s.connect(v); if (pan) { const p = c.createStereoPanner(); p.pan.value = pan; v.connect(p); p.connect(to); } else v.connect(to); this.live++; s.onended = () => { this.live--; }; s.start(c.currentTime + wait); return s; }
  /** Plays an effect. The same one never starts twice at nearly the same moment. */
  play(k: string, g = 1, pan = 0, rate = 1, wait = 0) { const b = this.clips.get(k); if (!b || !this.ctx || this.live > 40 || g < 0.02) return; const t = performance.now(), l = this.last.get(k) ?? 0; if (t - l < 45 && !wait) return; this.last.set(k, t); this.emit(b, this.fx, g, pan, rate, wait); }

  // ---------------------------------------------------------------- the battle
  private spot(v: View, x: number, y: number): [number, number] { const s = v.stage, dx = (s.px(x, y) - s.w / 2) / (s.w / 2), dy = (s.py(x, y, 0) - s.h / 2) / (s.h / 2), d = Math.max(Math.abs(dx), Math.abs(dy)); return [(d < 1 ? 1 : Math.max(0, 1 - (d - 1) / 1.1) ** 1.6) * clamp(0.55 + 0.45 * s.zoom, 0.6, 1.15), clamp(dx * 0.65, -0.8, 0.8)]; }
  event(e: Ev, w: World, v: View, me: number) {
    if (!this.ctx || e.k === 'say') return; if (e.k === 'strike') { this.strike(e, v); return; } if (me >= 0 && !w.players[me].seen[w.field.cell(e.x, e.y)]) return; const [g, pan] = this.spot(v, e.x, e.y); if (g < 0.02) return; const r = 0.95 + Math.random() * 0.1, go = (l: string[], k = 1, rate = 1) => this.play(any(l), g * k, pan, r * rate);
    if (e.k === 'shot') { const s = GUNS[e.g]; if (s) go(s[0], s[1], s[2]); else if (e.g === 'hound') go(['bark1', 'bark2'], 0.5); } else if (e.k === 'hit') { if (!e.air && e.z < 0 && w.field.water[w.field.cell(e.x, e.y)] === 1) go(['splash'], 0.6); if (e.air && FLAKS.has(e.g)) go(['pop'], 0.7); else { const b = BLAST[e.g]; if (b) go(b[0], b[1]); else if (e.g === 'hound') go(['bite'], 0.6); else if (FLAKS.has(e.g)) go(['pop'], 0.5); } }
    else if (e.k === 'die') { const d = DEFS[e.t]; if (e.how === 'phase') go(['phase'], 0.8, 0.8); else if (e.t === 'demo') { go(LARGE); go(['psi'], 0.6, 0.7); } else if (d.kind === 'inf') { if (e.how === 'crush') go(['squish'], 0.7); else if (e.t !== 'hound') go(DIE, 0.42, e.t === 'agent' ? 1.6 : 1); else go(['bark2'], 0.4, 1.5); } else if (d.kind === 'bld') go(isWall(e.t) ? SMALL : ['collapse'], isWall(e.t) ? 0.6 : 1); else go(d.kind === 'sea' || d.cost >= 1700 ? LARGE : MID, d.kind === 'sea' || d.cost >= 1700 ? 1 : 0.85); }
    else { const own = e.o === me; switch (e.f) { case 'phase': go(['phase'], 0.8); break; case 'build': go(['place'], 0.8); break; case 'sell': go(['sell'], 0.8); break; case 'capture': go(['capture'], 0.9); break; case 'cash': if (own) go(['cash'], 0.7); break; case 'crate': go(['crate'], 0.9); break; case 'levelup': if (own) go(['levelup'], 0.6); break; case 'dump': if (own) go(['dump'], 0.5); break; case 'repair': go(['weld'], 0.5); break; case 'heal': go([e.n ? 'weld' : 'heal'], e.n ? 0.35 : 0.4); break; case 'shield': go(['shield'], e.n ? 0.6 : 0.9, e.n ? 1 : 0.55); break; case 'mind': go(['mind'], 0.7, 0.8); break; case 'psi': go(['psi']); break; case 'crush': go(['squish'], 0.5); break; case 'bite': go(['saw'], 0.5); break; default: } }
  }
  private strike(e: Extract<Ev, { k: 'strike' }>, v: View) { const [g, pan] = this.spot(v, e.step ? e.x : e.x2, e.step ? e.y : e.y2), [h, q] = this.spot(v, e.x, e.y); if (e.s === 'nuke') { if (e.step) this.play('nuke', Math.max(0.55, g), pan); else { this.play('siren', 0.7); this.play('launch', Math.max(0.12, h), q); } } else if (e.s === 'lance') { if (!e.step) { this.play('charge', Math.max(0.3, g), pan); this.play('lance', Math.max(0.35, g), pan, 1, LANCE_FROM / 20 / options.speed); } } else if (!e.step) this.play(e.s, Math.max(0.3, g), pan); }

  // ---------------------------------------------------------------- voices
  /** The headquarters speaks. Lines wait for each other, and old news is dropped. */
  say(s: string, n?: string) { const k = n && CALLS[`${s}:${n}`] ? `${s}:${n}` : s; if (s === 'Radar online' || s === 'Satellite online') this.play('on'); else if (s === 'Radar offline' || s === 'Low power') this.play('off'); if (!CALLS[k] || !this.ctx || this.queue.some(q => q.k === k)) return; void this.clip(`${this.side}:${k}`); if (URGENT.test(k)) this.queue.unshift({ k, at: performance.now() }); else this.queue.push({ k, at: performance.now() }); }
  private speak() { const c = this.ctx; if (!c || c.currentTime < this.until || !this.queue.length) return; const now = performance.now(); this.queue = this.queue.filter(q => now - q.at < (URGENT.test(q.k) ? 12000 : 4500)); const q = this.queue[0]; if (!q) return; const b = this.clips.get(`${this.side}:${q.k}`); if (!b) return; this.queue.shift(); this.emit(b, this.talk, 0.95); this.until = c.currentTime + b.duration + 0.22; }
  /** A unit answers. */
  unit(e: Ent, k: 'select' | 'move' | 'attack') {
    if (!this.ctx) return; if (e.cx !== undefined) { this.play('click'); return; } if (e.t === 'hound') { this.play(any(['bark1', 'bark2']), 0.7); return; } if (e.t === 'ripper') { this.play('drone', 0.8); return; }
    const who = SPEAKER[e.t], l = who && VOICES[who][k]; if (!l) return; let i = Math.floor(Math.random() * l.length); if (`${who}:${k}:${i}` === this.lastLine) i = (i + 1) % l.length; const n = this.lastLine = `${who}:${k}:${i}`; void this.clip(n).then(b => { if (!b || this.lastLine !== n) return; try { this.unitNode?.stop(); } catch { /* it was over */ } this.unitNode = this.emit(b, this.talk, 0.8); });
  }

  // ---------------------------------------------------------------- music
  scene(s: 'menu' | 'battle') { if (s === this.where) return; this.where = s; this.queue = []; this.hush = 0; if (this.ctx) this.music(); }
  private music(next = false) { const want = this.where === 'menu' ? 'command' : this.where === 'battle' ? (this.order.length ? this.order.shift()! : (this.order = [...PIECES].sort(() => Math.random() - 0.5)).shift()!) : ''; if (!want || (want === this.songName && !next)) return; const old = this.song; if (old) { const t = setInterval(() => { old.volume = Math.max(0, old.volume - 0.04); if (old.volume <= 0) { old.pause(); old.removeAttribute('src'); clearInterval(t); } }, 40); } const a = this.song = new Audio(`assets/music/${want}.ogg`); this.songName = want; this.vol = 0; a.volume = 0; a.onended = () => setTimeout(() => { if (this.song === a) this.music(true); }, 1600); if (!this.off) void a.play().catch(() => 0); }
  end(win: boolean) { this.queue = this.queue.filter(q => /Mission/.test(q.k)); this.hush = 8; this.play(win ? 'win' : 'loss', 0.9, 0, 1, 0.25); }
  quiet() { for (const g of this.loops.values()) g.gain.value = 0; this.queue = []; }

  frame(m: Match | null, dt: number) {
    const c = this.ctx; if (!c) return; this.speak(); const speaking = c.currentTime < this.until; if (this.hush > 0) this.hush -= dt; const want = this.muted || this.hush > 0 ? 0 : options.music ** 1.5 * 0.75 * (speaking ? 0.55 : 1) * (m?.paused ? 0.5 : 1); this.vol += (want - this.vol) * Math.min(1, dt * (speaking ? 6 : 1.6)); if (this.song) this.song.volume = clamp(this.vol);
    this.slow -= dt; if (this.slow > 0 || !m) return; this.slow = 0.15; const { w, view } = m, s = view.stage; this.side = w.players[m.me]?.side === 'dominion' ? 'd' : 'c'; let tanks = 0, jets = 0, props = 0; if (!m.paused) for (const l of w.units) for (const e of l) { const d = DEFS[e.t]; if (d.kind === 'inf' || (e.v < 0.02 && d.kind !== 'air') || !s.sees(e.x, e.y, 1)) continue; if (e.t === 'airship') props++; else if (e.t === 'wasp' || e.t === 'vulture') props += 0.4; else if (d.kind === 'air') { if (e.z > 0.5) jets++; } else tanks += d.kind === 'sea' ? 0.7 : 1; }
    const set = (k: string, v: number) => this.loops.get(k)?.gain.setTargetAtTime(v, c.currentTime, 0.25); set('tanks', Math.min(0.5, Math.sqrt(tanks) * 0.13)); set('jets', Math.min(0.6, jets * 0.25)); set('props', Math.min(0.6, props * 0.35)); for (const t of ['green', 'snow', 'desert']) set(`land_${t}`, w.field.spec.theme === t && !m.paused ? 0.8 : 0);
  }
}
const FLAKS = new Set(['flaktrooper', 'flaktrack', 'd_flak', 'hydra']);
