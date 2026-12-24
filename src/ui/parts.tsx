import type { ComponentChildren } from 'preact';
import { useEffect, useRef, useState } from 'preact/hooks';
import type { MapSpec } from '../data/maps.ts';
import { COLORS, type Side } from '../data/rules.ts';
import { Field } from '../sim/field.ts';
import { landPicture } from '../render/radar.ts';

export const hex = (i: number) => `#${COLORS[i].hex.toString(16).padStart(6, '0')}`;
export const clock = (s: number) => { const t = Math.max(0, Math.ceil(s)); return `${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}`; };

/** Small signs for buttons, drawn on a 24 by 24 field. */
const SIGNS = {
  bld: 'M3 21V11l5-3v3l5-3v3l5-3 3 2v11zm3-3h3v-3H6zm5 0h3v-3h-3zm5 0h3v-3h-3zM5 3h3v4L5 9z', def: 'M12 2l8 3v6c0 5-3.4 9-8 11-4.6-2-8-6-8-11V5zm0 3.2L7 7v4c0 3.4 2 6.2 5 7.8z', inf: 'M4 13c0-5 3.4-9 8-9s8 4 8 9l1 2H3zm3 4h10l-1 4H8zM11 2h2v3h-2z', veh: 'M7 6h7l1.5 2H22v2h-6l-1 2H6zM3 13h17l2 3-3 4H5l-3-4zm4 2.2a1.4 1.4 0 100 2.8 1.4 1.4 0 000-2.8zm5 0a1.4 1.4 0 100 2.8 1.4 1.4 0 000-2.8zm5 0a1.4 1.4 0 100 2.8 1.4 1.4 0 000-2.8z',
  fix: 'M21 6.5a5.5 5.5 0 01-7.3 5.2L7.4 18A2.4 2.4 0 014 14.6l6.3-6.3A5.5 5.5 0 0117.500 3l-3.2 3.200.4 3 3 .4L21 6.500z', sell: 'M11 2h2v2.200c2.600.4 4.200 2 4.400 4.300h-2.700c-.2-1.300-1.100-2-2.700-2-1.700 0-2.700.7-2.700 1.800 0 1 .8 1.500 3.200 2 3.300.7 5.300 1.800 5.300 4.600 0 2.600-1.900 4.200-4.800 4.600V22h-2v-2.400c-3-.4-4.800-2.200-4.900-4.900h2.800c.1 1.600 1.200 2.500 3.200 2.500 1.800 0 2.900-.7 2.900-1.900 0-1.100-.8-1.600-3.500-2.200-3.100-.6-4.900-1.800-4.900-4.400 0-2.400 1.700-4 4.400-4.500z', menu: 'M3 5h18v3H3zm0 5.500h18v3H3zM3 16h18v3H3z',
  stop: 'M8 3h8l5 5v8l-5 5H8l-5-5V8zm1 6v6h6V9z', deploy: 'M12 2v9h4l-4 5-4-5h0zM3 17h3v2h12v-2h3v5H3zM10.500 2h3v10h-3z', hunt: 'M11 1h2v4.100A7 7 0 0118.900 11H23v2h-4.100A7 7 0 0113 18.900V23h-2v-4.100A7 7 0 015.100 13H1v-2h4.100A7 7 0 0111 5.100zm1 6a5 5 0 100 10 5 5 0 000-10zm0 3.200a1.800 1.800 0 110 3.600 1.800 1.800 0 010-3.600z', scatter: 'M3 3h7L7.500 5.500l3 3-2 2-3-3L3 10zm18 0v7l-2.500-2.500-3 3-2-2 3-3L14 3zM3 21v-7l2.500 2.500 3-3 2 2-3 3L10 21zm18 0h-7l2.500-2.500-3-3 2-2 3 3L21 14z',
  type: 'M3 4h8v8H3zm10 0h8v8h-8zM3 14h8v7H3zm10 0h8v7h-8zM5 6v4h4V6zm10 0v4h4V6z', army: 'M12 2l2.200 5 5.300.5-4 3.600 1.200 5.300L12 13.600l-4.700 2.800 1.200-5.300-4-3.600 5.300-.5zM4 18h16v3H4z', sound: 'M3 9h4l5-4v14l-5-4H3zm11-1.500c2.600 1.600 2.600 7.400 0 9v-2c1-1.300 1-3.700 0-5zm2.500-3.500c5 3 5 13 0 16v-2.200c3.400-2.800 3.400-8.800 0-11.600z', slow: 'M12 4v16L2 12zm10 0v16L12 12z', fast: 'M12 4v16l10-8zM2 4v16l10-8z', lock: 'M7 10V7a5 5 0 0110 0v3h2v11H5V10zm2.500 0h5V7a2.500 2.500 0 00-5 0z', close: 'M5 3l7 7 7-7 2 2-7 7 7 7-2 2-7-7-7 7-2-2 7-7-7-7z', dice: 'M4 3h16l1 1v16l-1 1H4l-1-1V4zm3.500 3A1.500 1.500 0 106 7.500 1.500 1.500 0 007.500 6zM12 10.500a1.500 1.500 0 101.500 1.500 1.500 1.500 0 00-1.500-1.500zm4.500 4.500a1.500 1.500 0 101.500 1.500 1.500 1.500 0 00-1.500-1.500z', check: 'M9 20L2 13l3-3 4 4L19 4l3 3z', full: 'M3 3h7v3H6v4H3zm11 0h7v7h-3V6h-4zM3 14h3v4h4v3H3zm15 0h3v7h-7v-3h4z', power: 'M13 1L4 14h6l-1 9 10-14h-7z', clock: 'M12 2a10 10 0 110 20 10 10 0 010-20zm0 3a7 7 0 100 14 7 7 0 000-14zm-1.200 2h2.400v4.500l3.400 2-1.200 2-4.600-2.700z',
} as const;
export type SignName = keyof typeof SIGNS;
export const Sign = ({ n, s = 20 }: { n: SignName; s?: number }) => <svg class="sign" width={s} height={s} viewBox="0 0 24 24" aria-hidden="true"><path d={SIGNS[n]} fill="currentColor" fill-rule="evenodd" /></svg>;

/** Badge of each side. */
export function Emblem({ side, s = 96 }: { side: Side; s?: number }) {
  const id = `m-${side}`, c = side === 'coalition' ? ['#e8f6ff', '#6fa6cc', '#1f4a70', '#0e2236'] : ['#ffe9c4', '#e09a3c', '#7c1d14', '#2b0906'];
  const star = Array.from({ length: 10 }, (_, i) => { const a = (i * Math.PI) / 5 - Math.PI / 2, r = i % 2 ? 9.5 : 24; return `${(50 + Math.cos(a) * r).toFixed(1)},${(side === 'coalition' ? 43 : 50) + +(Math.sin(a) * r).toFixed(1)}`; }).join(' ');
  return <svg width={s} height={s} viewBox="0 0 100 100" class="emblem" aria-hidden="true">
    <defs><linearGradient id={`${id}a`} x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color={c[0]} /><stop offset="0.5" stop-color={c[1]} /><stop offset="1" stop-color={c[2]} /></linearGradient><linearGradient id={`${id}b`} x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color={c[2]} /><stop offset="1" stop-color={c[3]} /></linearGradient></defs>
    {side === 'coalition' ? <>
      <path d="M50 4L88 15V48C88 72 72 88 50 97 28 88 12 72 12 48V15Z" fill={`url(#${id}a)`} /><path d="M50 10L82 19.500V48C82 68 69 82 50 90.500 31 82 18 68 18 48V19.500Z" fill={`url(#${id}b)`} />
      <polygon points={star} fill={`url(#${id}a)`} /><path d="M22 60L46 70V78L27 68ZM78 60L54 70V78L73 68Z" fill={`url(#${id}a)`} />
    </> : <>
      <path d={Array.from({ length: 12 }, (_, i) => { const a = (i * Math.PI) / 6, p = (r: number, d: number) => `${(50 + Math.cos(a + d) * r).toFixed(1)} ${(50 + Math.sin(a + d) * r).toFixed(1)}`; return `${i ? 'L' : 'M'}${p(38, -0.17)}L${p(47, -0.1)}L${p(47, 0.1)}L${p(38, 0.17)}`; }).join('') + 'Z'} fill={`url(#${id}a)`} />
      <circle cx="50" cy="50" r="33" fill={`url(#${id}b)`} /><polygon points={star} fill={`url(#${id}a)`} />
    </>}
  </svg>;
}

export function Button({ children, onClick, sign, big, off, tip, quiet }: { children?: ComponentChildren; onClick: () => void; sign?: SignName; big?: boolean; off?: boolean; tip?: string; quiet?: boolean }) { return <button class={`btn${big ? ' big' : ''}${quiet ? ' quiet' : ''}`} disabled={off} onClick={onClick} data-tip={tip}>{sign && <Sign n={sign} s={18} />}<span>{children}</span></button>; }

export function Choice<T extends string | number | boolean>({ label, value, list, onPick }: { label?: string; value: T; list: [T, ComponentChildren, string?][]; onPick: (v: T) => void }) {
  return <div class="field">{label && <span class="label">{label}</span>}<div class="choice" role="group" aria-label={label}>{list.map(([v, text, tip]) => <button key={String(v)} class={v === value ? 'on' : ''} aria-pressed={v === value} data-tip={tip} onClick={() => onPick(v)}>{text}</button>)}</div></div>;
}
export function Slider({ label, value, min, max, step, show, onPick }: { label: string; value: number; min: number; max: number; step: number; show?: (v: number) => string; onPick: (v: number) => void }) {
  return <label class="field"><span class="label">{label}</span><input type="range" min={min} max={max} step={step} value={value} style={{ '--at': `${((value - min) / (max - min)) * 100}%` }} onInput={e => onPick(Number((e.target as HTMLInputElement).value))} /><b class="value">{show ? show(value) : `${Math.round(value * 100)}%`}</b></label>;
}
export const Colors = ({ value, onPick, taken }: { value: number; onPick: (i: number) => void; taken?: number[] }) => <div class="colors">{COLORS.map((c, i) => <button key={i} class={i === value ? 'on' : ''} disabled={taken?.includes(i)} style={{ background: hex(i) }} aria-label={c.name} data-tip={c.name} onClick={() => onPick(i)} />)}</div>;

const pictures = new Map<string, { c: HTMLCanvasElement; starts: [number, number][] }>(); const waiting = new Set<() => void>(); let queue = Promise.resolve();
const picture = (m: MapSpec) => { const f = new Field(m), k = m.m, at = f.starts.map(([x, y]): [number, number] => [((x - y) / k + 1) / 2, ((x + y - f.n) / k + 1) / 2]), r = { c: landPicture(f, 300, 150), starts: at }; const g = r.c.getContext('2d')!; for (let i = 0; i < f.ore.length; i++) if (f.ore[i] > 1) { const x = (i % f.n) + 0.5, y = Math.floor(i / f.n) + 0.5; g.fillStyle = f.gem[i] ? '#c86af0' : '#e8b428'; g.fillRect(((x - y) / k + 1) * 150, ((x + y - f.n) / k + 1) * 75, 2, 1.6); } return r; };
/** The battlefield as a small picture, with the places where the players start. */
export function MapPicture({ map, dots = true }: { map: MapSpec; dots?: boolean }) {
  const key = `${map.id}-${map.seed}-${map.theme}-${map.m}-${map.players}`, el = useRef<HTMLCanvasElement>(null), [, set] = useState(0);
  useEffect(() => {
    let live = true; const up = () => set(n => n + 1); waiting.add(up); if (!pictures.has(key)) queue = queue.then(() => new Promise<void>(ok => setTimeout(() => { if (live && !pictures.has(key)) { if (pictures.size > 24) pictures.delete([...pictures.keys()].pop()!); pictures.set(key, picture(map)); for (const f of waiting) f(); } ok(); }, 30))); return () => { live = false; waiting.delete(up); };
  }, [key]);
  const p = pictures.get(key); useEffect(() => { const c = el.current; if (!c || !p) return; const g = c.getContext('2d')!; g.drawImage(p.c, 0, 0); if (dots) p.starts.slice(0, map.players).forEach(([x, y], i) => { g.beginPath(); g.arc(x * 300, y * 150, 8, 0, 7); g.fillStyle = 'rgba(0,0,0,.75)'; g.fill(); g.lineWidth = 2; g.strokeStyle = '#fff'; g.stroke(); g.fillStyle = '#fff'; g.font = '700 11px "Saira Condensed", sans-serif'; g.textAlign = 'center'; g.fillText(String(i + 1), x * 300, y * 150 + 4); }); }, [p, key]);
  return <canvas ref={el} class={`map${p ? '' : ' wait'}`} width={300} height={150} />;
}
