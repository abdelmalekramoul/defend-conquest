import { execFile } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { promisify } from 'node:util';
import { CALLS, VOICES } from '../src/data/voices.ts';
import { SR, drive, filter, hiss, hit, make, map, mix, norm, reseed, soft, tone, wet, type Buf } from './dsp.ts';

const run = promisify(execFile), dir = mkdtempSync(join(tmpdir(), 'voices-')); process.on('exit', () => rmSync(dir, { recursive: true, force: true }));
/** How one speaker sounds: language of the voice, size of the throat, how fast, the radio in between, and the height of the voice in percent. */
interface Speaker { lang: 'en-US' | 'en-GB'; pitch: number; speed: number; radio: number; ring?: number; big?: number; low?: number }
const S = (lang: Speaker['lang'], pitch: number, speed: number, radio: number, o: Partial<Speaker> = {}): Speaker => ({ lang, pitch, speed, radio, ...o });
export const SPEAKERS: Record<string, Speaker> = {
  c: S('en-GB', 1, 1.06, 0), d: S('en-US', 0.9, 1.02, 0, { ring: 0.08, big: 1, low: 86 }),
  ranger: S('en-US', 0.76, 1.12, 0.7), trooper: S('en-GB', 0.76, 1.04, 0.6, { big: 1, low: 84 }), engineer: S('en-US', 0.83, 1.1, 0.5), flak: S('en-GB', 0.76, 1.1, 0.7), shock: S('en-US', 0.76, 0.98, 0.6, { ring: 0.16, low: 74 }), sky: S('en-US', 0.82, 1.14, 0.9), agent: S('en-GB', 0.97, 1.02, 0.35), major: S('en-US', 0.745, 0.94, 0.3, { big: 1, low: 68 }),
  lynx: S('en-US', 0.79, 1.12, 0.8), bison: S('en-GB', 0.755, 0.98, 0.6, { big: 1, low: 74 }), helios: S('en-GB', 0.84, 1.06, 0.8), behemoth: S('en-US', 0.74, 0.92, 0.5, { big: 1, low: 60 }), hauler: S('en-US', 0.77, 1, 0.5, { low: 82 }), hq: S('en-GB', 0.8, 1.02, 0.5), jet: S('en-US', 0.82, 1.14, 0.9), medic: S('en-US', 0.95, 1.08, 0.5), pyro: S('en-GB', 0.75, 1, 0.8, { big: 1, low: 72 }), psion: S('en-GB', 0.8, 0.86, 0.1, { ring: 0.3, low: 70 }), marksman: S('en-US', 0.77, 0.92, 0.6, { low: 80 }), spy: S('en-GB', 0.84, 0.98, 0.2), phaser: S('en-US', 0.8, 1, 0.5, { ring: 0.28 }), gunship: S('en-US', 0.8, 1.12, 1), rig: S('en-GB', 0.9, 1.08, 0.5), demo: S('en-US', 0.86, 1.18, 0.5), airship: S('en-GB', 0.76, 0.94, 0.5, { big: 1, low: 66 }), ship: S('en-GB', 0.77, 1.04, 0.6, { low: 88 }), sub: S('en-US', 0.76, 0.94, 0.6, { big: 1, low: 76 }),
};

async function speak(text: string, s: Speaker, id: string): Promise<Buf> {
  const wav = join(dir, `${id}.wav`), raw = join(dir, `${id}.f32`); await run('pico2wave', ['-l', s.lang, '-w', wav, s.low ? `<pitch level="${s.low}">${text}</pitch>` : text]);
  await run('ffmpeg', ['-y', '-v', 'error', '-i', wav, '-af', `silenceremove=start_periods=1:start_threshold=-50dB,asetrate=${Math.round(16000 * s.pitch)},aresample=${SR}:resampler=soxr:precision=24,atempo=${(s.speed / s.pitch).toFixed(3)}`, '-f', 'f32le', '-ac', '1', '-ar', String(SR), raw]).catch(() => run('ffmpeg', ['-y', '-v', 'error', '-i', wav, '-af', `silenceremove=start_periods=1:start_threshold=-50dB,asetrate=${Math.round(16000 * s.pitch)},aresample=${SR},atempo=${(s.speed / s.pitch).toFixed(3)}`, '-f', 'f32le', '-ac', '1', '-ar', String(SR), raw]));
  const f = readFileSync(raw), b = new Float32Array(f.buffer.slice(f.byteOffset, f.byteOffset + f.length)); let n = b.length; while (n > 0 && Math.abs(b[n - 1]) < 0.004) n--; return b.slice(0, Math.min(b.length, n + 1500));
}
/** Evens out loud and quiet parts. */
const level = (b: Buf, k: number): Buf => { let e = 0; const A = Math.exp(-1 / (0.004 * SR)), Z = Math.exp(-1 / (0.09 * SR)); return map(b, v => { const a = Math.abs(v); e = a > e ? a + (e - a) * A : a + (e - a) * Z; return v * Math.min(9, (0.32 / Math.max(e, 0.02)) ** k); }); };

function treat(v: Buf, s: Speaker): Buf {
  norm(v, 0.7); if (s.big) { filter(v, 'low', 190, 0.8, 5); } filter(v, 'peak', 3000, 0.9, 4); if (s.ring) { const r = tone(v.length / SR, () => 74); map(v, (x, _, i) => x * (1 - s.ring! + s.ring! * r[i] * 1.6)); }
  if (!s.radio) { // loudspeaker of the headquarters: clear, with a small hall
    filter(v, 'hp', 130); level(v, 0.55); const l = v.length, b = make(l / SR + 0.02); mix(b, v); mix(b, v, 0.013, 0.32); return norm(soft(wet(b, 0.55, 0.2, 0.7), 0.004, 0.05), 0.86);
  }
  const lo = 230 + 130 * s.radio, hi = 4700 - 1300 * Math.min(1.2, s.radio); filter(v, 'hp', lo); filter(v, 'hp', lo); level(v, 0.75); drive(v, 1.6 + s.radio * 2.2); filter(v, 'lp', hi); filter(v, 'lp', hi);
  const pre = 0.07, b = make(v.length / SR + pre + 0.11), bed = filter(hiss(b.length / SR), 'bp', 2100, 0.7), end = b.length / SR; norm(v, 0.8); mix(b, map(bed, (x, t) => x * 0.03 * s.radio * Math.min(1, t * 60, (end - t) * 60))); mix(b, v, pre);
  const click = map(filter(hiss(0.07), 'bp', 2400, 0.8), (x, t) => x * hit(t, 0.002, 0.016)); mix(b, click, 0.004, 0.5 * s.radio); mix(b, map(filter(hiss(0.1), 'bp', 1900, 0.8), (x, t) => x * hit(t, 0.004, 0.03)), end - 0.105, 0.42 * s.radio); return norm(soft(b, 0.001, 0.01), 0.82);
}

/** All spoken lines by name, like "c:Low power" or "ranger:move:1". */
export const LINES: [string, string, string][] = [...['c', 'd'].flatMap(k => Object.entries(CALLS).map(([n, t]): [string, string, string] => [`${k}:${n}`, k, t])), ...Object.entries(VOICES).flatMap(([k, v]) => (['select', 'move', 'attack'] as const).flatMap(m => v[m].map((t, i): [string, string, string] => [`${k}:${m}:${i}`, k, t])))];
let count = 0;
export async function line(name: string): Promise<Buf> { const [, who, text] = LINES.find(l => l[0] === name)!, s = SPEAKERS[who]; const v = await speak(text, s, String(count++)); reseed(name.length * 31 + name.charCodeAt(name.length - 1)); return treat(v, s); }
