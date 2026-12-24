import type { LineId, PowerId, Role, Side, Weapon } from '../data/rules.ts';
import type { MapSpec } from '../data/maps.ts';

/** What a unit was told to do. Everything here is plain data, so a match can be saved as it is. */
export type Order =
  | { k: 'guard' }
  | { k: 'move'; x: number; y: number }
  | { k: 'hunt'; x: number; y: number }
  | { k: 'attack'; id: number }
  | { k: 'shell'; x: number; y: number }
  | { k: 'enter'; id: number }
  | { k: 'mine'; x?: number; y?: number }
  | { k: 'dock'; id: number }
  | { k: 'deploy' };

export interface Ent {
  id: number; t: string;
  /** Owner: number of the player, or -1 for nobody. */
  o: number;
  /** Place on the grid, and height above the ground. The p-values are from the last tick, for smooth drawing. */
  x: number; y: number; z: number; px: number; py: number; pz: number;
  a: number; pa: number; ta: number; pta: number;
  v: number; hp: number; max: number;
  ord: Order; next: Order[];
  path: number[]; pi: number; gx: number; gy: number; ask: boolean; asked: number;
  /** Where it stands guard, to come back after a chase. */
  hx: number; hy: number;
  tgt: number; cool: number; cool2: number; burst: number; burst2: number;
  xp: number; vet: number; still: number; stuck: number; shotAt: number; hitAt: number;
  /** How far the next corner of the way was at the last look. */
  near?: number;
  /** Soldier: dug in. */
  dug?: boolean;
  hide?: boolean; spotted?: number;
  veil?: number;
  /** Leaves a building in a straight line, through its walls. */
  leave?: [number, number];
  /** Hauler: what it does now, its load in credits, and its count of loads. */
  st?: number; load?: number; bales?: number; wait?: number;
  /** Jet: bombs left, home and place there. Ripper: the vehicle it sits in. */
  ammo?: number; home?: number; slot?: number; prey?: number;
  cargo?: Ent[];
  /** Phase weapons: how much of it is already gone, and when it was hit last. */
  fade?: number; fadeAt?: number;
  /** Mind control: the psion who holds this one, whose it was before, and the one it holds itself. */
  lord?: number; was?: number; slave?: number;
  /** Still hangs on a parachute. */
  chute?: boolean;
  /** Building: its first cell, ticks until it stands or is sold, repairs, exit door, haulers. */
  cx?: number; cy?: number; up?: number; sell?: number; fix?: boolean; rally?: [number, number]; first?: boolean; door?: number; dock?: number; busy?: number;
  kills?: number; charged?: number; drone?: number; gone?: boolean; mark?: string;
}

export interface Shot { g: string; w: Weapon; o: number; src: number; tid: number; x: number; y: number; z: number; px: number; py: number; pz: number; sx: number; sy: number; sz: number; tx: number; ty: number; tz: number; dmg: number; age: number; len: number; hp?: number; id: number }
export interface Strike { k: PowerId; o: number; x: number; y: number; x2: number; y2: number; t: number; sx: number; sy: number; ids?: number[] }
export interface Line { q: string[]; t: number; paid: number; hold: boolean; done: boolean }
export interface Stats { made: number; built: number; lost: number; lostB: number; kills: number; razed: number; ore: number }

export interface Player {
  id: number; name: string; side: Side; color: number; team: number; human: boolean; lvl: number;
  credits: number; power: number; drain: number; radar: boolean; dead: boolean;
  lines: Record<LineId, Line>;
  roles: Record<Role, number>; count: Record<string, number>;
  /** Ticks each superweapon has charged. */
  sw: Partial<Record<PowerId, number>>;
  seen: Uint8Array; vis?: Uint8Array; stats: Stats;
  /** Things this player may not build in a mission. */
  ban: string[];
  alarm: { x: number; y: number; at: number }; said: Record<string, number>;
  /** The power is cut until this tick. */
  dark?: number;
  /** Stolen training: new soldiers or vehicles start as veterans. */
  elite?: { inf?: boolean; veh?: boolean };
  brain?: Brain; swarm?: boolean;
}

export interface Squad { ids: number[]; x: number; y: number; gx: number; gy: number; at: number; phase: number; worth: number; foe: number }
export interface Brain { wave: number; at: number; squads: Squad[]; gx: number; gy: number; plan: number; jets: number; eng: number; look: number }

export interface Seat { side: Side; color: number; human: boolean; lvl: number; team: number; name: string }
export interface Setup {
  mode: 'conquest' | 'defend' | 'mission' | 'demo'; map: MapSpec; seats: Seat[]; credits: number; supers: boolean; crates: boolean;
  /** Land that nobody watches gets foggy again, and hides enemies. Without it, land stays visible once it was seen. */
  fog: boolean;
  /** The whole land can be seen from the start. */
  open?: boolean;
  /** Soldiers and tanks everybody starts with. */
  escort: number;
  /** How much faster everything is built. */
  rush?: number;
  waves: number; mission?: string; seed: number;
}

/** What just happened, for the picture and the sound. */
export type Ev =
  | { k: 'shot'; g: string; id: number; x: number; y: number; z: number; tx: number; ty: number; tz: number; o: number; hero?: boolean }
  | { k: 'hit'; g: string; x: number; y: number; z: number; big: number; air?: boolean }
  | { k: 'die'; t: string; o: number; x: number; y: number; z: number; a: number; id: number; how: string }
  | { k: 'fx'; f: 'phase' | 'sell' | 'build' | 'place' | 'capture' | 'cash' | 'crate' | 'levelup' | 'dig' | 'jump' | 'dump' | 'repair' | 'crush' | 'boom' | 'link' | 'bite' | 'heal' | 'shield' | 'mind' | 'psi'; x: number; y: number; z?: number; n?: number; o?: number; x2?: number; y2?: number }
  | { k: 'strike'; s: PowerId; o: number; x: number; y: number; x2: number; y2: number; step: number }
  | { k: 'say'; o: number; s: string; x?: number; y?: number; n?: string };
