import type { Cursor } from './commands.ts';
import { options } from './save.ts';

const G = '#6dff7c', R = '#ff4030', Y = '#ffd640', B = '#0a0d10';
/** Draws every line twice, first thick and dark, so that it can be seen on any ground. */
const ink = (d: string, c: string, w = 2.6, fill = 'none') => `<path d='${d}' fill='${fill}' stroke='${B}' stroke-width='${w + 2.6}' stroke-linejoin='round' stroke-linecap='round'/><path d='${d}' fill='${fill}' stroke='${c}' stroke-width='${w}' stroke-linejoin='round' stroke-linecap='round'/>`;
const solid = (d: string, c: string) => `<path d='${d}' fill='${c}' stroke='${B}' stroke-width='1.8' stroke-linejoin='round'/>`;
const spin = (a: number, s: string) => `<g transform='rotate(${a} 20 20)'>${s}</g>`, four = (s: string, o = 0) => [0, 90, 180, 270].map(a => spin(a + o, s)).join('');
type Look = [body: string, x: number, y: number];
/** All pointers are drawn on a field of 40 by 40, with the point that clicks. */
const make = (body: string, x = 20, y = 20): Look => [body, x, y];
const css = ([body, x, y]: Look, k: number) => { const s = Math.round(40 * k); return `url("data:image/svg+xml,${encodeURIComponent(`<svg xmlns='http://www.w3.org/2000/svg' width='${s}' height='${s}' viewBox='0 0 40 40'>${body}</svg>`)}") ${Math.round(x * k)} ${Math.round(y * k)}, auto`; };
const cross = (c: string, w = 2.6) => ink('M20 8a12 12 0 1 0 .01 0', c, w) + four(ink('M20 3v9', c, w)), flag = (c: string) => ink('M13 35V7', '#f2f2f2', 2.4) + solid('M14 7l17 5-17 7z', c), arrow = solid('M4 3l22 20-9.5 1L22 36l-5 2-5.5-12L4 33z', '#dfe8ee');

const CURSORS: Record<Cursor, Look> = {
  arrow: make(arrow, 5, 4), select: make(four(ink('M8 14V8h6', G))), move: make(four(ink('M15 6l5 5 5-5', G, 3)) + `<circle cx='20' cy='20' r='2.4' fill='${G}' stroke='${B}'/>`), no: make(ink('M20 8a12 12 0 1 0 .01 0M12 12l16 16', R, 3)),
  attack: make(cross(R) + `<circle cx='20' cy='20' r='2.4' fill='${R}' stroke='${B}'/>`), far: make(cross('#ff9a80', 1.6)), hunt: make(cross(Y) + solid('M20 14l6 9h-12z', Y)), target: make(cross(R, 3) + four(solid('M20 14l3-5h-6z', R), 45)),
  enter: make(ink('M8 33h24', G, 3) + solid('M20 28l-9-10h5V6h8v12h5z', G)), capture: make(flag('#6dff7c')), rally: make(flag(Y), 13, 35), deploy: make(four(solid('M20 3l6 8h-4v5h-4v-5h-4z', G))),
  bomb: make(ink('M24 12q4-7 9-4', '#f2f2f2', 2) + `<circle cx='18' cy='23' r='10' fill='#2a2f35' stroke='${R}' stroke-width='2.6'/>` + solid('M33 8l2-5 1 5 4 1-4 2-1 4-2-4-4-1z', Y)),
  repair: make(solid('M27 5a8 8 0 0 0-9 11L5 29a4 4 0 0 0 6 6l13-13a8 8 0 0 0 11-9l-5 5-6-2-2-6z', '#e4ebf0'), 24, 16), sell: make(`<circle cx='20' cy='20' r='14' fill='#1f6b2c' stroke='${B}' stroke-width='2'/><text x='20' y='28' font-family='Arial' font-weight='bold' font-size='23' fill='#fff' text-anchor='middle'>$</text>`),
  mine: make(ink('M12 32L28 14', '#c89058', 4) + solid('M12 9q14-4 22 12q-9-8-14-8t-8-4z', '#dfe8ee'), 16, 28),
};
/** Arrows at the border of the screen, by direction: 0 is right, then clockwise. */
const SCROLL = Array.from({ length: 8 }, (_, i) => make(spin(i * 45, solid('M36 20L22 8v7H6v10h16v7z', '#dfe8ee'))));
const made = new Map<string, string>(), sized = (name: string, l: Look) => { const id = `${name}${options.pointer}`; let c = made.get(id); if (!c) made.set(id, c = css(l, options.pointer)); return c; };
/** The pointer in the size from the settings. */
export const cursor = (c: Cursor) => sized(c, CURSORS[c]), scroll = (way: number) => sized(`scroll${way}`, SCROLL[way]);
