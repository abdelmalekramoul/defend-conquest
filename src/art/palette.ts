/** Paints of the 3D models. `p` picks a pattern that the shader draws on the surface, so no picture files are needed. */
export const PAT = { plain: 0, panel: 1, concrete: 2, ribbed: 3, windows: 4, brick: 5, hazard: 6, vent: 7, track: 8, glow: 9, glass: 10, camo: 11, tiles: 12, leaf: 13, rock: 14, solar: 15, cloth: 16, wood: 17 } as const;
export interface Paint { c: number; p: number; r: number; m: number; team?: boolean; glow?: number }
const P = (c: number, p: keyof typeof PAT = 'plain', r = 0.7, m = 0, x: Partial<Paint> = {}): Paint => ({ c, p: PAT[p], r, m, ...x });

export const INK = {
  // stone and metal
  con: P(0xb4b0a6, 'concrete', 0.95), cond: P(0x77746e, 'concrete', 0.95), slab: P(0x96938b, 'concrete', 0.95), asph: P(0x4a4b4e, 'concrete', 0.95),
  stl: P(0x9aa1a9, 'panel', 0.42, 0.55), gun: P(0x5b626a, 'panel', 0.45, 0.55), drk: P(0x363b42, 'plain', 0.55, 0.5), blk: P(0x1b1d21, 'plain', 0.7, 0.2), rub: P(0x232326, 'plain', 0.95), trk: P(0x3d3b39, 'track', 0.8, 0.3),
  chr: P(0xd2d6db, 'plain', 0.22, 0.9), cop: P(0xc47a41, 'plain', 0.35, 0.85), brs: P(0xd0a548, 'plain', 0.35, 0.85), ven: P(0x4a4f56, 'vent', 0.7, 0.4), haz: P(0xf0bd22, 'hazard', 0.6), rib: P(0x9da2a6, 'ribbed', 0.55, 0.4), ribd: P(0x5c5650, 'ribbed', 0.65, 0.4), yel: P(0xe0aa28, 'panel', 0.5, 0.2),
  // coalition: pale panels, glass, clean edges
  wht: P(0xd9dee2, 'panel', 0.5, 0.12), whp: P(0xe4e8ea, 'plain', 0.5, 0.1), nav: P(0x47607f, 'panel', 0.45, 0.35), cwin: P(0xcfd6db, 'windows', 0.5, 0.1), gls: P(0x1d4a6e, 'glass', 0.08, 0.35), sol: P(0x1c3d73, 'solar', 0.25, 0.4),
  // dominion: brick, rust, iron, copper
  brk: P(0x9a4b38, 'brick', 0.9), brd: P(0x6d3a30, 'brick', 0.9), rst: P(0x7e5844, 'panel', 0.65, 0.35), irn: P(0x64615f, 'panel', 0.55, 0.5), dwin: P(0x8c6a58, 'windows', 0.8, 0.05), ird: P(0x46413f, 'panel', 0.6, 0.5), tan: P(0xa8946c, 'panel', 0.65, 0.15), olv: P(0x6f6b45, 'camo', 0.7, 0.15),
  // the colour of the player
  team: P(0xffffff, 'panel', 0.45, 0.12, { team: true }), teamp: P(0xffffff, 'plain', 0.45, 0.1, { team: true }), teamc: P(0xffffff, 'cloth', 0.85, 0, { team: true }), teamr: P(0xffffff, 'ribbed', 0.5, 0.2, { team: true }), teamg: P(0xffffff, 'glow', 0.5, 0, { team: true, glow: 0.8 }),
  // light
  warm: P(0xffd08a, 'glow', 0.5, 0, { glow: 0.75 }), whl: P(0xeaf4ff, 'glow', 0.5, 0, { glow: 0.9 }), cyn: P(0x5fdcff, 'glow', 0.5, 0, { glow: 1 }), redl: P(0xff4630, 'glow', 0.5, 0, { glow: 0.9 }), grn: P(0x6cff7a, 'glow', 0.5, 0, { glow: 0.8 }), arc: P(0x86a8ff, 'glow', 0.4, 0, { glow: 1 }), tox: P(0xb8ff4a, 'glow', 0.5, 0, { glow: 0.7 }), sun: P(0xfff0b8, 'glow', 0.4, 0, { glow: 1 }), fire: P(0xff8a2a, 'glow', 0.5, 0, { glow: 0.9 }),
  // soldiers
  skin: P(0xd6a17c, 'plain', 0.8), clo: P(0x6e7a62, 'cloth', 0.95), clob: P(0x55657c, 'cloth', 0.95), clor: P(0x7c5548, 'cloth', 0.95), boot: P(0x2f2a26, 'plain', 0.9), pack: P(0x5b4c38, 'cloth', 0.95), fur: P(0x5a4334, 'leaf', 0.95), furl: P(0xb08a5e, 'leaf', 0.95), hair: P(0x5a2d1a, 'plain', 0.8),
  // town and nature
  wal: P(0xd8cdb4, 'concrete', 0.95), walw: P(0xcabfa8, 'windows', 0.9), waly: P(0xcfae78, 'windows', 0.9), walr: P(0xb06a50, 'windows', 0.9), roof: P(0x9c4a36, 'tiles', 0.9), roofb: P(0x4d5a68, 'tiles', 0.9), woo: P(0x8a6442, 'wood', 0.9), wood: P(0x5d4430, 'wood', 0.95), cloth: P(0xc23b2e, 'cloth', 0.9), clow: P(0xe8e2d2, 'cloth', 0.9),
  lf1: P(0x4f8a2e, 'leaf', 0.95), lf2: P(0x6ba138, 'leaf', 0.95), lf3: P(0x39702c, 'leaf', 0.95), fir: P(0x2f6138, 'leaf', 0.95), firs: P(0xdfe8ee, 'leaf', 0.8), dry: P(0xb49a5a, 'leaf', 0.95), cac: P(0x5b8a47, 'ribbed', 0.9), barkw: P(0xd6d2c8, 'wood', 0.95), bark: P(0x6b4e38, 'wood', 0.95), rok: P(0x8d8478, 'rock', 0.95), roks: P(0xb98a5e, 'rock', 0.95), petal: P(0xf2d34a, 'plain', 0.9), petb: P(0xe9718c, 'plain', 0.9),
  gold: P(0xf2b21c, 'plain', 0.25, 0.75), gema: P(0x37d6c0, 'glass', 0.1, 0.2), gemb: P(0xd64be0, 'glass', 0.1, 0.2), gemc: P(0x57a6ff, 'glass', 0.1, 0.2),
} satisfies Record<string, Paint>;
export type Ink = keyof typeof INK;
