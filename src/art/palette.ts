/** Paints of the 3D models. The pattern is drawn on the surface by the shader (render/skin.ts), so no picture files are needed. */
export const PAT = {
  // painted steel: chips off at the edges, gets dusty and rusty
  plain: 0, panel: 1, armour: 2, ribbed: 3, camo: 4, hazard: 5, vent: 6, track: 7, wheel: 8, mesh: 9,
  // everything else
  metal: 10, tyre: 11, concrete: 12, brick: 13, tiles: 14, plaster: 15, windows: 16, wood: 17, gravel: 18, rock: 19, ore: 20, cloth: 21, fatigue: 22, skin: 23, fur: 24, glass: 25, glow: 26, solar: 27, grass: 28,
  // cut out of flat pieces
  sign: 29, leaf: 30, needle: 31, palm: 32,
} as const;
/** c colour, p pattern, r how rough, m how metallic, w how worn it is (for lights: how bright). */
export interface Paint { c: number; p: number; r: number; m: number; w: number; team?: boolean }
const P = (c: number, p: keyof typeof PAT = 'plain', r = 0.7, m = 0, w = 0.5, team = false): Paint => ({ c, p: PAT[p], r, m, w, team });

export const INK = {
  // stone
  con: P(0x9f9a8e, 'concrete', 0.92), cond: P(0x6f6b63, 'concrete', 0.92, 0, 0.8), slab: P(0x8b867b, 'concrete', 0.92, 0, 0.6), asph: P(0x55565a, 'gravel', 0.95), grav: P(0x928e86, 'gravel', 0.95),
  // steel
  stl: P(0x9a9ea2, 'metal', 0.5, 0.85), gun: P(0x484c50, 'panel', 0.55, 0.3, 0.4), drk: P(0x2c2f32, 'plain', 0.55, 0.4, 0.3), blk: P(0x101113, 'plain', 0.9, 0, 0), chr: P(0xc9cdd1, 'metal', 0.22, 1, 0.1), cop: P(0xa9693f, 'metal', 0.42, 0.9, 0.6), brs: P(0xb1924e, 'metal', 0.4, 0.9, 0.4),
  ven: P(0x4a4e51, 'vent', 0.65, 0.4), msh: P(0x8a8d88, 'mesh', 0.6, 0.5), haz: P(0xc79a24, 'hazard', 0.65, 0, 0.8), rib: P(0x969a9c, 'ribbed', 0.5, 0.55), ribd: P(0x66574a, 'ribbed', 0.7, 0.35, 0.95), yel: P(0xc48f26, 'panel', 0.55, 0, 0.8),
  trk: P(0x57504a, 'track', 0.62, 0.6), rub: P(0x2a2a2b, 'tyre', 0.92), tarp: P(0x6c6a4e, 'cloth', 0.95), tarpd: P(0x4a4633, 'cloth', 0.95), red: P(0x9a2a1e, 'plain', 0.55, 0, 0.5),
  // coalition: grey-green vehicles, pale concrete and steel
  cv: P(0x868b7a, 'camo', 0.62, 0, 0.45), cva: P(0x868b7a, 'armour', 0.62, 0, 0.45), cvp: P(0x7e8373, 'panel', 0.6, 0, 0.45), cvd: P(0x555a50, 'panel', 0.6, 0.1, 0.45), cvw: P(0x757a6a, 'wheel', 0.7, 0, 0.5), cvt: P(0x6c7163, 'wheel', 0.7, 1, 0.5),
  wht: P(0xb4b6b0, 'panel', 0.6, 0, 0.3), whp: P(0xc6c8c4, 'plain', 0.55, 0, 0.3), nav: P(0x4d5a66, 'panel', 0.5, 0.2, 0.35), cwin: P(0xb0afa6, 'windows', 0.85, 0, 0.35), gls: P(0x35454f, 'glass', 0.07, 0.6, 0.2), sol: P(0x1c2c4c, 'solar', 0.18, 0.5, 0.2),
  // dominion: olive drab, brick, rust and iron
  dv: P(0x5a5c41, 'camo', 0.7, 0, 0.75), dva: P(0x5a5c41, 'armour', 0.72, 0, 0.75), dvp: P(0x54553d, 'panel', 0.68, 0, 0.75), dvd: P(0x3b3b30, 'panel', 0.65, 0.15, 0.75), dvw: P(0x4e503a, 'wheel', 0.75, 0, 0.8), dvt: P(0x47483a, 'wheel', 0.75, 1, 0.8),
  brk: P(0x86503f, 'brick', 0.92, 0, 0.6), brd: P(0x633f35, 'brick', 0.92, 0, 0.8), rst: P(0x74523f, 'panel', 0.8, 0.2, 1), irn: P(0x64605b, 'panel', 0.6, 0.35, 0.8), dwin: P(0x8a6857, 'windows', 0.9, 0, 0.7), ird: P(0x45413d, 'panel', 0.6, 0.35, 0.8), tan: P(0xa3916d, 'cloth', 0.92), olv: P(0x62613f, 'panel', 0.7, 0, 0.8),
  // aircraft and ships
  air: P(0x8f979c, 'panel', 0.5, 0.1, 0.35), aird: P(0x5f686f, 'panel', 0.5, 0.15, 0.35), sea: P(0x8d969b, 'panel', 0.62, 0.05, 0.5), sead: P(0x54595b, 'gravel', 0.95), seb: P(0x63665f, 'panel', 0.68, 0.1, 0.9), sebd: P(0x7a6650, 'wood', 0.9), hulr: P(0x5f2a22, 'panel', 0.75, 0, 0.8), subh: P(0x34383a, 'panel', 0.6, 0.1, 0.4), fab: P(0x5a5a49, 'panel', 0.82, 0, 0.35), fabd: P(0x4a4a3f, 'cloth', 0.9),
  // the colour of the player
  team: P(0xf2f2f2, 'panel', 0.55, 0, 0.6, true), teamp: P(0xf2f2f2, 'plain', 0.55, 0, 0.6, true), teama: P(0xf2f2f2, 'armour', 0.58, 0, 0.6, true), teamc: P(0xf2f2f2, 'cloth', 0.92, 0, 0.4, true), teamr: P(0xf2f2f2, 'ribbed', 0.55, 0.1, 0.7, true), teams: P(0xf2f2f2, 'sign', 0.7, 0, 0.5, true),
  // light
  warm: P(0xffc27a, 'glow', 0.5, 0, 0.55), whl: P(0xcfd0c4, 'glow', 0.25, 0, 0.22), cyn: P(0x8fdcf2, 'glow', 0.5, 0, 0.6), redl: P(0xff3a20, 'glow', 0.5, 0, 0.6), grn: P(0x5fd873, 'glow', 0.5, 0, 0.6), arc: P(0x9db8ff, 'glow', 0.4, 0, 1), tox: P(0xa6d84a, 'glow', 0.5, 0, 0.5), sun: P(0xfff0b8, 'glow', 0.4, 0, 1), fire: P(0xff7a22, 'glow', 0.5, 0, 0.85),
  // signs
  sgw: P(0xd8d6cc, 'sign', 0.75), sgk: P(0x1c1c1b, 'sign', 0.8), sgy: P(0xc79a24, 'sign', 0.75), sgr: P(0xa33022, 'sign', 0.75), sgg: P(0x2f8a4a, 'sign', 0.75),
  // soldiers
  skin: P(0xb98a68, 'skin', 0.65), clo: P(0x767a62, 'fatigue', 0.95), clob: P(0x7b8070, 'fatigue', 0.95), clor: P(0x5f5a40, 'fatigue', 0.95), vst: P(0x4b4f42, 'cloth', 0.95), vsd: P(0x3f3a2c, 'cloth', 0.95), boot: P(0x2b2620, 'plain', 0.75, 0, 0), pack: P(0x5a553f, 'cloth', 0.95), fur: P(0x4a3626, 'fur', 0.95), furl: P(0x8a6a45, 'fur', 0.95), hair: P(0x3a2a1c, 'fur', 0.85), sand: P(0x9c8a66, 'cloth', 0.95),
  // town
  wal: P(0xb9ae98, 'plaster', 0.95), walw: P(0xb5aa94, 'windows', 0.93, 0, 0.6), waly: P(0xab9a76, 'windows', 0.93, 0, 0.6), walr: P(0x8f5e4b, 'windows', 0.93, 0, 0.7), roof: P(0x84503f, 'tiles', 0.9), roofb: P(0x565c63, 'tiles', 0.85), woo: P(0x8a7052, 'wood', 0.9), wood: P(0x5a4634, 'wood', 0.93), cloth: P(0x8e3a2e, 'cloth', 0.92), clow: P(0xbfb8a4, 'cloth', 0.92),
  // nature
  lf1: P(0x58682f, 'leaf', 0.75), lf2: P(0x5e6c34, 'leaf', 0.75), lf3: P(0x4f6030, 'leaf', 0.75), fir: P(0x4a5f3c, 'needle', 0.85), firs: P(0xdde4ea, 'needle', 0.8), pal: P(0x73813f, 'palm', 0.6), pald: P(0x8c7a48, 'palm', 0.8), grs: P(0x76803f, 'grass', 0.9), dry: P(0xa8935c, 'grass', 0.92), cac: P(0x62774c, 'ribbed', 0.85, 0, 0), barkw: P(0xb9b4a6, 'wood', 0.95), bark: P(0x66564a, 'wood', 0.95), rok: P(0x8c857a, 'rock', 0.94), roks: P(0xa9835e, 'rock', 0.94), petal: P(0xd9b93c, 'grass', 0.9), petb: P(0xb95f78, 'grass', 0.9),
  core: P(0x2b361c, 'plain', 1, 0, 0), gold: P(0x8d6a33, 'ore', 0.8, 0, 0.8), gema: P(0x3c7a6e, 'glass', 0.08, 0.1, 0.9), gemb: P(0x65507a, 'glass', 0.08, 0.1, 0.9), gemc: P(0x4a6c8e, 'glass', 0.08, 0.1, 0.9),
} satisfies Record<string, Paint>;
export type Ink = keyof typeof INK;
