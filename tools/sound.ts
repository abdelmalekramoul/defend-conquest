// Makes dist/assets/sound.bin (effects and voices) and dist/assets/music. Needs ffmpeg, and pico2wave (package libttspico-utils) for the voices.
import { spawn } from 'node:child_process';
import { mkdirSync, statSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { SR, type Buf } from './dsp.ts';

const out = fileURLToPath(new URL('../dist/assets/', import.meta.url)), bytes = (b: Buf) => Buffer.from(b.buffer, b.byteOffset, b.byteLength);
const encode = (pcm: Buffer, channels: number, kbit: number, rate = SR) => new Promise<Buffer>((ok, no) => { const p = spawn('ffmpeg', ['-v', 'error', '-f', 'f32le', '-ar', String(rate), '-ac', String(channels), '-i', '-', '-c:a', 'libopus', '-b:a', `${kbit}k`, '-map_metadata', '-1', '-f', 'ogg', '-'], { stdio: ['pipe', 'pipe', 'inherit'] }), got: Buffer[] = []; p.stdout.on('data', d => got.push(d as Buffer)); p.on('error', no); p.on('close', c => (c ? no(new Error(`ffmpeg ${c}`)) : ok(Buffer.concat(got)))); p.stdin.end(pcm); });

const [, , what, name] = process.argv; mkdirSync(`${out}music`, { recursive: true });
if (what === 'music' && name) {
  const { piece } = await import('./music.ts'), [L, R] = piece(name), b = new Float32Array(L.length * 2); for (let i = 0; i < L.length; i++) { b[i * 2] = L[i]; b[i * 2 + 1] = R[i]; }
  const f = await encode(bytes(b), 2, 72); writeFileSync(`${out}music/${name}.ogg`, f); console.log(`${name}: ${(L.length / SR).toFixed(0)} s, ${(f.length / 1024).toFixed(0)} KB`);
} else {
  const { PIECES } = await import('./music.ts'), jobs = what === 'effects' ? [] : Object.keys(PIECES).map(n => new Promise<void>((ok, no) => { spawn(process.execPath, [fileURLToPath(import.meta.url), 'music', n], { stdio: 'inherit' }).on('close', c => (c ? no(new Error(n)) : ok())); }));
  if (what !== 'music') {
    const { EFFECTS, effect } = await import('./effects.ts'), { LINES, line } = await import('./voices.ts'), clips = new Map<string, Buffer>(), todo: (() => Promise<void>)[] = [];
    for (const k of Object.keys(EFFECTS)) todo.push(async () => { clips.set(k, await encode(bytes(effect(k)), 1, k.startsWith('land_') ? 40 : 56)); }); for (const [k] of LINES) todo.push(async () => { clips.set(k, await encode(bytes(await line(k)), 1, k[1] === ':' ? 32 : 24)); });
    let i = 0; await Promise.all(Array.from({ length: 4 }, async () => { while (i < todo.length) await todo[i++](); }));
    const head: Record<string, [number, number]> = {}, names = [...Object.keys(EFFECTS), ...LINES.map(l => l[0])]; let at = 0; for (const k of names) { head[k] = [at, clips.get(k)!.length]; at += clips.get(k)!.length; } const h = Buffer.from(JSON.stringify(head)), n = Buffer.alloc(4); n.writeUInt32LE(h.length); writeFileSync(`${out}sound.bin`, Buffer.concat([n, h, ...names.map(k => clips.get(k)!)])); console.log(`${names.length} sounds, ${(statSync(`${out}sound.bin`).size / 1024).toFixed(0)} KB`);
  }
  await Promise.all(jobs);
}
