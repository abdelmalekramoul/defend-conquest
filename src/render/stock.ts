import type { Model } from '../art/kit.ts';
import { MODELS } from '../art/models.ts';

const made = new Map<string, Model>(); let light: { at: Map<string, number[][]>; data: Uint8Array } | null = null;
/** Reads the light that was worked out before by tools/bake.ts. */
export async function loadLight(url = 'assets/light.bin') {
  try {
    const b = new Uint8Array(await (await fetch(url)).arrayBuffer()), n = new DataView(b.buffer).getUint32(0, true), head = JSON.parse(new TextDecoder().decode(b.subarray(4, 4 + n))) as Record<string, [string, ...number[]]>, at = new Map<string, number[][]>(); let o = 4 + n;
    for (const [k, [, ...l]] of Object.entries(head)) at.set(k, l.map(c => { const r = [o, c]; o += c; return r; })); light = { at, data: b };
  } catch { light = null; }
}
/** A finished model by name, with its light. */
export function model(name: string): Model {
  let m = made.get(name); if (m) return m;
  const make = MODELS[name] ?? MODELS.c_power; m = make(); const l = light?.at.get(name);
  m.parts.forEach((p, i) => { const r = l?.[i]; if (r && r[1] === p.pos.length / 3) p.ao = light!.data.subarray(r[0], r[0] + r[1]); }); made.set(name, m); return m;
}
