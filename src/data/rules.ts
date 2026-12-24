/** Every unit, building and weapon of the game. Change a number here and the whole game follows, computer players included. */
export const TICKS = 20;

export type Side = 'coalition' | 'dominion';
export type Armor = 'inf' | 'light' | 'heavy' | 'bld' | 'def' | 'air' | 'ship';
export type Kind = 'inf' | 'veh' | 'air' | 'sea' | 'bld';
export type Tab = 'bld' | 'def' | 'inf' | 'veh';
export type Role = 'hq' | 'power' | 'refinery' | 'barracks' | 'factory' | 'radar' | 'depot' | 'lab' | 'yard';
export type PowerId = 'lance' | 'nuke' | 'gate' | 'veil' | 'drop';

/** How much of its damage each kind of shot does to each kind of target. */
export const VERSUS = {
  bullet: { inf: 1, light: 0.5, heavy: 0.22, bld: 0.3, def: 0.2, air: 0.8, ship: 0.2 },
  pistol: { inf: 4, light: 0.7, heavy: 0.35, bld: 0.2, def: 0.15, air: 0.8, ship: 0.2 },
  shell: { inf: 0.4, light: 1, heavy: 1, bld: 0.65, def: 0.75, air: 0, ship: 0.8 },
  missile: { inf: 0.4, light: 1.1, heavy: 0.9, bld: 0.55, def: 0.55, air: 1.3, ship: 0.9 },
  flak: { inf: 1.4, light: 0.6, heavy: 0.2, bld: 0.2, def: 0.15, air: 1.5, ship: 0.2 },
  arc: { inf: 2.5, light: 1, heavy: 1, bld: 0.55, def: 0.55, air: 0, ship: 1 },
  beam: { inf: 1.6, light: 1, heavy: 0.85, bld: 1.15, def: 0.95, air: 0, ship: 0.9 },
  rocket: { inf: 1.1, light: 0.7, heavy: 0.5, bld: 1.4, def: 1.25, air: 0, ship: 0.8 },
  bomb: { inf: 1.4, light: 1, heavy: 0.85, bld: 1.3, def: 1.2, air: 0, ship: 1.2 },
  bite: { inf: 10, light: 0, heavy: 0, bld: 0, def: 0, air: 0, ship: 0 },
  drone: { inf: 10, light: 1, heavy: 1, bld: 0, def: 0, air: 0, ship: 0 },
  torpedo: { inf: 0, light: 0, heavy: 0, bld: 0.5, def: 0.5, air: 0, ship: 1.2 },
  sniper: { inf: 6, light: 0.12, heavy: 0.04, bld: 0.03, def: 0.05, air: 1, ship: 0.03 },
  flame: { inf: 2.2, light: 0.8, heavy: 0.42, bld: 1.35, def: 0.9, air: 0, ship: 0.4 },
  rail: { inf: 0.3, light: 1.1, heavy: 1.15, bld: 0.5, def: 0.8, air: 0, ship: 1 },
  pod: { inf: 1.1, light: 1.1, heavy: 0.75, bld: 0.9, def: 0.75, air: 0, ship: 0.8 },
  plasma: { inf: 1.5, light: 1, heavy: 0.8, bld: 1, def: 1, air: 0, ship: 1 },
  swarm: { inf: 1.2, light: 1, heavy: 0.85, bld: 1.2, def: 1.1, air: 0, ship: 1.2 },
  /** Does no damage: it pushes its target out of time until nothing is left of it. */
  phase: { inf: 1, light: 1, heavy: 1, bld: 1, def: 1, air: 0, ship: 1 },
  /** Does no damage: the target changes sides. */
  mind: { inf: 1, light: 1, heavy: 1, bld: 0, def: 0, air: 0, ship: 0 },
  blast: { inf: 2, light: 1, heavy: 0.8, bld: 1, def: 1, air: 0.7, ship: 1 },
} as const;
export type Warhead = keyof typeof VERSUS;

export interface Weapon {
  wh: Warhead; dmg: number;
  /** Seconds between two shots or two bursts. */
  cd: number;
  range: number; min?: number; airRange?: number;
  /** Cells per second. Without it the shot hits at once. */
  speed?: number;
  splash?: number; burst?: number; air?: boolean; noGround?: boolean;
}

export interface Def {
  id: string; name: string; side: Side | 'any' | 'civil'; kind: Kind; tab?: Tab; order: number;
  cost: number; hp: number; armor: Armor; sight: number; needs: Role[]; text: string;
  speed?: number; turn?: number; r?: number; turret?: boolean; gun?: Weapon; gun2?: Weapon;
  /** Where shots leave: how far in front, and how high. */
  muzzle?: [number, number];
  /** Flying height. */
  fly?: number;
  crusher?: boolean; tough?: boolean; limit?: number; heals?: number;
  /** How many soldiers fit inside. A vehicle takes the room of three. */
  seats?: number;
  /** Drives over land and water. */
  hover?: boolean;
  /** Heals soldiers or repairs vehicles around it. */
  mends?: 'inf' | 'veh';
  /** Size of the energy dome that takes the damage for what stands inside. */
  shield?: number;
  role?: Role; w?: number; h?: number; power?: number; pads?: number;
  /** Cells of the footprint that can be driven on. */
  open?: [number, number][]; super?: PowerId; charge?: number;
  /** Gives a support power, also when superweapons are turned off. */
  aid?: PowerId;
}

export const DEFS: Record<string, Def> = {};
let order = 0;
const add = (id: string, name: string, side: Def['side'], kind: Kind, d: Partial<Def>) => { DEFS[id] = { id, name, side, kind, order: order++, cost: 0, hp: 100, armor: 'bld', sight: 5, needs: [], text: '', ...d }; };

// ---------------------------------------------------------------- weapons
const W: Record<string, Weapon> = {
  carbine: { wh: 'bullet', dmg: 20, cd: 0.8, range: 4.6 },
  carbineDug: { wh: 'bullet', dmg: 27, cd: 0.55, range: 6.2 },
  rifle: { wh: 'bullet', dmg: 14, cd: 0.95, range: 4.2 },
  jet: { wh: 'bullet', dmg: 22, cd: 0.7, range: 4.8, airRange: 6, air: true },
  pistols: { wh: 'pistol', dmg: 60, cd: 0.45, range: 6 },
  heroGun: { wh: 'pistol', dmg: 72, cd: 0.55, range: 6 },
  bite: { wh: 'bite', dmg: 60, cd: 0.8, range: 1 },
  flakRifle: { wh: 'flak', dmg: 22, cd: 1.1, range: 5.2, airRange: 7.5, splash: 0.7, speed: 16, air: true },
  shock: { wh: 'arc', dmg: 52, cd: 2.6, range: 4 },
  lynx: { wh: 'shell', dmg: 72, cd: 2.5, range: 5.5, speed: 20 },
  bison: { wh: 'shell', dmg: 92, cd: 3, range: 5.8, speed: 20 },
  falcon: { wh: 'missile', dmg: 26, cd: 2, range: 6.4, airRange: 8.5, speed: 11, burst: 2, air: true },
  phantom: { wh: 'beam', dmg: 95, cd: 2.8, range: 7, speed: 24 },
  helios: { wh: 'beam', dmg: 105, cd: 3.4, range: 10, splash: 1.8 },
  flakTrack: { wh: 'flak', dmg: 26, cd: 0.9, range: 5.6, airRange: 9, splash: 0.9, speed: 18, air: true },
  thunder: { wh: 'rocket', dmg: 210, cd: 8, range: 14, min: 4, splash: 1.5, speed: 6.5 },
  drone: { wh: 'drone', dmg: 45, cd: 0.8, range: 0.95 },
  behemoth: { wh: 'shell', dmg: 105, cd: 3.4, range: 6, speed: 20, burst: 2 },
  behemothAir: { wh: 'missile', dmg: 45, cd: 2.4, range: 0, airRange: 8, speed: 12, burst: 2, air: true, noGround: true },
  minerGun: { wh: 'bullet', dmg: 28, cd: 0.7, range: 5 },
  strike: { wh: 'bomb', dmg: 190, cd: 0.6, range: 5, speed: 10, splash: 0.8 },
  bombs: { wh: 'bomb', dmg: 260, cd: 1.3, range: 0.9, speed: 5, splash: 1.6 },
  destroyer: { wh: 'shell', dmg: 85, cd: 2.4, range: 8.5, speed: 20 },
  aegis: { wh: 'missile', dmg: 50, cd: 1.2, range: 0, airRange: 12, speed: 15, burst: 2, air: true, noGround: true },
  torpedo: { wh: 'torpedo', dmg: 120, cd: 3.4, range: 7, speed: 7 },
  dread: { wh: 'rocket', dmg: 260, cd: 9, range: 17, min: 5, splash: 1.8, speed: 7, burst: 2 },
  bunkerGun: { wh: 'bullet', dmg: 40, cd: 0.45, range: 6.5 },
  sentry: { wh: 'bullet', dmg: 34, cd: 0.35, range: 6 },
  sam: { wh: 'missile', dmg: 62, cd: 1.6, range: 0, airRange: 12, speed: 15, burst: 2, air: true, noGround: true },
  flakGun: { wh: 'flak', dmg: 46, cd: 0.8, range: 0, airRange: 11, speed: 22, splash: 1.3, air: true, noGround: true },
  tower: { wh: 'beam', dmg: 130, cd: 2.6, range: 8.5 },
  coil: { wh: 'arc', dmg: 190, cd: 3.4, range: 7.8 },
  sniper: { wh: 'sniper', dmg: 125, cd: 1.9, range: 10.5 },
  phaser: { wh: 'phase', dmg: 42, cd: 0.3, range: 5.5 },
  flame: { wh: 'flame', dmg: 19, cd: 0.2, range: 3.2, splash: 0.6 },
  mind: { wh: 'mind', dmg: 1, cd: 2.5, range: 7 },
  railgun: { wh: 'rail', dmg: 130, cd: 3.7, range: 7.7 },
  tempest: { wh: 'arc', dmg: 88, cd: 2.2, range: 5.4, splash: 1.5 },
  demo: { wh: 'blast', dmg: 480, cd: 1, range: 1, splash: 3.4 },
  wasp: { wh: 'missile', dmg: 30, cd: 1.8, range: 6.2, airRange: 7.5, speed: 12, burst: 2, air: true },
  pods: { wh: 'pod', dmg: 26, cd: 3.2, range: 6, speed: 12, burst: 6, splash: 0.8 },
  gnats: { wh: 'swarm', dmg: 95, cd: 7, range: 15, speed: 5.5, burst: 3, splash: 0.8 },
  hydra: { wh: 'flak', dmg: 30, cd: 0.7, range: 5.8, airRange: 10, speed: 18, splash: 0.9, air: true },
  railCannon: { wh: 'rail', dmg: 190, cd: 3.8, range: 14, min: 2.5, splash: 1 },
  mortar: { wh: 'plasma', dmg: 150, cd: 4.5, range: 13, min: 3, speed: 8, splash: 1.7 },
  garrison: { wh: 'bullet', dmg: 19, cd: 0.8, range: 6.4 },
};

export const GARRISON = W.garrison;

// ---------------------------------------------------------------- buildings
const bld = (id: string, name: string, side: Def['side'], w: number, h: number, d: Partial<Def>) => add(id, name, side, 'bld', { w, h, tab: 'bld', ...d });
const FRONT: [number, number][] = [[0, 3], [1, 3], [2, 3], [3, 3]], SIDE: [number, number][] = [[3, 0], [3, 1], [3, 2]];
const PAD: [number, number][] = [[0, 0], [1, 0], [2, 0], [0, 1], [1, 1], [2, 1], [0, 2], [1, 2], [2, 2]];

bld('c_hq', 'Headquarters', 'coalition', 4, 4, { role: 'hq', cost: 3000, hp: 1500, sight: 9, text: 'Builds every other building. Protect it.', tab: undefined });
bld('d_hq', 'Headquarters', 'dominion', 4, 4, { role: 'hq', cost: 3000, hp: 1500, sight: 9, text: 'Builds every other building. Protect it.', tab: undefined });
bld('c_power', 'Power Plant', 'coalition', 2, 2, { role: 'power', cost: 800, hp: 750, power: 200, needs: ['hq'], text: 'Gives power to your base.' });
bld('d_power', 'Arc Reactor', 'dominion', 2, 2, { role: 'power', cost: 600, hp: 750, power: 150, needs: ['hq'], text: 'Gives power to your base.' });
for (const [s, side] of [['c', 'coalition'], ['d', 'dominion']] as const) {
  bld(`${s}_refinery`, 'Ore Refinery', side, 4, 3, { role: 'refinery', cost: 2000, hp: 1000, power: -50, needs: ['power'], open: SIDE, text: 'Turns ore into credits. Comes with an ore hauler.' });
  bld(`${s}_barracks`, 'Barracks', side, 3, 2, { role: 'barracks', cost: 500, hp: 600, power: -10, needs: ['power'], text: 'Trains soldiers.' });
  bld(`${s}_factory`, 'War Factory', side, 4, 4, { role: 'factory', cost: 2000, hp: 1100, power: -25, needs: ['refinery', 'barracks'], open: FRONT, text: 'Builds vehicles.' });
}
bld('c_air', 'Airbase', 'coalition', 4, 3, { role: 'radar', cost: 1000, hp: 700, power: -50, needs: ['refinery'], pads: 4, sight: 9, aid: 'drop', text: 'Turns the radar on. Builds and rearms four strike jets, and sends paratroopers.' });
bld('d_radar', 'Radar Tower', 'dominion', 2, 2, { role: 'radar', cost: 1000, hp: 800, power: -50, needs: ['refinery'], sight: 10, aid: 'drop', text: 'Turns the radar on and calls paratroopers.' });
for (const [s, side] of [['c', 'coalition'], ['d', 'dominion']] as const) {
  bld(`${s}_yard`, 'Shipyard', side, 4, 4, { role: 'yard', cost: 1000, hp: 1200, power: -20, needs: ['refinery'], text: 'Builds ships. Must stand on water near your base.' });
  bld(`${s}_depot`, 'Service Depot', side, 3, 3, { role: 'depot', cost: 800, hp: 1000, power: -25, needs: ['factory'], open: PAD, text: 'Repairs vehicles parked on it.' });
}
bld('c_lab', 'Optics Lab', 'coalition', 3, 3, { role: 'lab', cost: 2000, hp: 700, power: -100, needs: ['factory', 'radar'], text: 'Opens the most advanced weapons.' });
bld('d_lab', 'War Lab', 'dominion', 3, 3, { role: 'lab', cost: 2000, hp: 700, power: -100, needs: ['factory', 'radar'], text: 'Opens the most advanced weapons.' });
bld('c_purifier', 'Ore Purifier', 'coalition', 3, 3, { cost: 2500, hp: 900, power: -200, needs: ['lab'], limit: 1, text: 'All your ore is worth 25% more.' });
bld('d_plant', 'Foundry', 'dominion', 3, 3, { cost: 2500, hp: 900, power: -200, needs: ['lab'], limit: 1, text: 'All your vehicles cost 25% less.' });
bld('d_nuke', 'Nuclear Plant', 'dominion', 3, 3, { cost: 1000, hp: 1000, power: 1200, needs: ['lab'], text: 'A huge amount of power. Explodes when destroyed.' });
bld('c_uplink', 'Sky Uplink', 'coalition', 2, 2, { cost: 1500, hp: 700, power: -100, needs: ['lab'], limit: 1, text: 'Shows you the whole battlefield.' });

const def = (id: string, name: string, side: Side, w: number, h: number, d: Partial<Def>) => bld(id, name, side, w, h, { tab: 'def', armor: 'def', ...d });
def('c_wall', 'Concrete Wall', 'coalition', 1, 1, { cost: 100, hp: 350, needs: ['barracks'], sight: 1, text: 'Stops ground units. Click again in line to fill the gap.' });
def('d_wall', 'Steel Wall', 'dominion', 1, 1, { cost: 100, hp: 350, needs: ['barracks'], sight: 1, text: 'Stops ground units. Click again in line to fill the gap.' });
def('c_gun', 'Pillbox', 'coalition', 1, 1, { cost: 500, hp: 550, needs: ['barracks'], sight: 7, turret: true, turn: 6, gun: W.bunkerGun, muzzle: [0.62, 0.4], text: 'Machine gun against soldiers.' });
def('d_gun', 'Sentry Gun', 'dominion', 1, 1, { cost: 500, hp: 550, needs: ['barracks'], sight: 7, turret: true, turn: 6, gun: W.sentry, muzzle: [0.74, 0.43], text: 'Machine gun against soldiers.' });
def('c_sam', 'Sky Shield', 'coalition', 1, 1, { cost: 1000, hp: 800, power: -50, needs: ['barracks'], sight: 9, turret: true, turn: 5, gun: W.sam, muzzle: [0.36, 0.79], text: 'Missiles against aircraft only.' });
def('d_flak', 'Flak Cannon', 'dominion', 1, 1, { cost: 1000, hp: 800, power: -50, needs: ['barracks'], sight: 9, turret: true, turn: 5, gun: W.flakGun, muzzle: [0.62, 1.14], text: 'Shells against aircraft only.' });
def('c_tower', 'Helios Tower', 'coalition', 1, 1, { cost: 1500, hp: 700, power: -75, needs: ['radar'], sight: 9, gun: W.tower, muzzle: [0, 1.74], text: 'Strong light beam. Towers close together add their light.' });
def('d_coil', 'Storm Coil', 'dominion', 1, 1, { cost: 1500, hp: 700, power: -75, needs: ['radar'], sight: 9, gun: W.coil, muzzle: [0, 1.92], text: 'Lightning. Shock troopers next to it keep it charged and stronger.' });
def('c_cannon', 'Rail Cannon', 'coalition', 2, 2, { cost: 2000, hp: 900, power: -100, needs: ['radar'], sight: 10, turret: true, turn: 1.7, gun: W.railCannon, muzzle: [1.35, 0.92], text: 'Electric cannon with a very long range. Its shot goes through several targets.' });
def('c_shield', 'Shield Generator', 'coalition', 2, 2, { cost: 1500, hp: 700, power: -100, needs: ['lab'], sight: 6, shield: 5.4, text: 'A dome of energy that takes the damage for everything inside it.' });
def('d_bunker', 'Battle Bunker', 'dominion', 2, 2, { cost: 500, hp: 1100, needs: ['barracks'], sight: 7, seats: 6, text: 'Send up to six soldiers inside. They shoot from it and are safe.' });
def('d_mortar', 'Plasma Mortar', 'dominion', 2, 2, { cost: 1800, hp: 900, power: -100, needs: ['radar'], sight: 10, turret: true, turn: 2, gun: W.mortar, muzzle: [0.62, 1.22], text: 'Throws balls of plasma very far. Weak against what stands right next to it.' });
def('c_gate', 'Phase Gate', 'coalition', 3, 3, { cost: 2500, hp: 900, armor: 'bld', power: -200, needs: ['lab'], limit: 1, super: 'gate', charge: 240, text: 'Moves a group of vehicles anywhere on the map.' });
def('d_veil', 'Iron Veil', 'dominion', 3, 3, { cost: 2500, hp: 900, armor: 'bld', power: -200, needs: ['lab'], limit: 1, super: 'veil', charge: 240, text: 'Makes a group of vehicles or buildings unbreakable for a while.' });
def('c_lance', 'Orbital Lance', 'coalition', 3, 3, { cost: 5000, hp: 1100, armor: 'bld', power: -200, needs: ['lab'], limit: 1, super: 'lance', charge: 480, text: 'A beam from space that burns everything it touches.' });
def('d_silo', 'Missile Silo', 'dominion', 3, 3, { cost: 5000, hp: 1100, armor: 'bld', power: -200, needs: ['lab'], limit: 1, super: 'nuke', charge: 480, text: 'A nuclear missile.' });

bld('n_derrick', 'Oil Derrick', 'civil', 2, 2, { hp: 1500, sight: 6, tab: undefined, text: 'Capture it with an engineer: it pays you all the time.' });
bld('n_clinic', 'Field Hospital', 'civil', 3, 2, { hp: 900, sight: 6, tab: undefined, text: 'Capture it with an engineer: your soldiers heal by themselves.' });
bld('n_house', 'House', 'civil', 2, 2, { hp: 600, sight: 6, tab: undefined, seats: 4, text: 'Your soldiers can go inside and shoot from it.' });
bld('n_shop', 'Shop', 'civil', 3, 2, { hp: 700, sight: 6, tab: undefined, seats: 5, text: 'Your soldiers can go inside and shoot from it.' });
bld('n_block', 'Apartments', 'civil', 3, 3, { hp: 1100, sight: 7, tab: undefined, seats: 8, text: 'Your soldiers can go inside and shoot from it.' });

// ---------------------------------------------------------------- soldiers
const inf = (id: string, name: string, side: Def['side'], d: Partial<Def>) => add(id, name, side, 'inf', { tab: 'inf', armor: 'inf', r: 0.17, turn: 14, muzzle: [0.3, 0.36], ...d });
inf('ranger', 'Ranger', 'coalition', { cost: 200, hp: 145, speed: 1.35, sight: 6, needs: ['barracks'], gun: W.carbine, gun2: W.carbineDug, text: 'Basic soldier. Deploy (D) to dig in: longer range, takes less damage.' });
inf('trooper', 'Trooper', 'dominion', { cost: 100, hp: 110, speed: 1.35, sight: 6, needs: ['barracks'], gun: W.rifle, text: 'Basic soldier. Cheap and quick to train.' });
inf('hound', 'War Hound', 'any', { cost: 200, hp: 100, speed: 2.9, sight: 8, needs: ['barracks'], gun: W.bite, muzzle: [0.3, 0.2], text: 'Fast. Kills any soldier in one bite, but cannot hurt anything else.' });
inf('engineer', 'Engineer', 'any', { cost: 500, hp: 75, speed: 1.35, sight: 5, needs: ['barracks'], text: 'Captures buildings, or repairs yours at once.' });
inf('medic', 'Medic', 'any', { cost: 300, hp: 110, speed: 1.45, sight: 6, needs: ['barracks'], mends: 'inf', text: 'Heals your soldiers around it by itself. Has no weapon.' });
inf('pyro', 'Flame Trooper', 'dominion', { cost: 300, hp: 200, speed: 1.3, sight: 6, needs: ['barracks'], gun: W.flame, muzzle: [0.42, 0.3], text: 'Burns soldiers and buildings from a short distance.' });
inf('flaktrooper', 'Flak Trooper', 'dominion', { cost: 300, hp: 110, speed: 1.35, sight: 7, needs: ['barracks'], gun: W.flakRifle, text: 'Good against aircraft and soldiers.' });
inf('skyranger', 'Sky Ranger', 'coalition', { cost: 600, hp: 140, speed: 3, sight: 8, fly: 1.7, needs: ['barracks', 'radar'], gun: W.jet, muzzle: [0.3, 0.3], text: 'Flies over everything. Shoots at ground and air.' });
inf('shock', 'Shock Trooper', 'dominion', { cost: 500, hp: 150, speed: 1.1, sight: 6, tough: true, needs: ['barracks', 'radar'], gun: W.shock, text: 'Lightning against soldiers and tanks. Cannot be run over.' });
inf('marksman', 'Sharpshooter', 'coalition', { cost: 500, hp: 110, speed: 1.3, sight: 10, needs: ['barracks', 'radar'], gun: W.sniper, muzzle: [0.5, 0.36], text: 'Kills any soldier with one shot from very far. Useless against armour.' });
inf('spy', 'Infiltrator', 'coalition', { cost: 800, hp: 100, speed: 1.6, sight: 8, needs: ['barracks', 'radar'], text: 'Invisible, only dogs smell him. Send him into an enemy building: refinery steals credits, power plant cuts the power, barracks and factory train your army.' });
inf('phaser', 'Phase Trooper', 'coalition', { cost: 1500, hp: 210, speed: 1.2, sight: 8, tough: true, needs: ['barracks', 'lab'], gun: W.phaser, muzzle: [0.42, 0.36], text: 'Jumps anywhere at once. His beam freezes the target and then erases it, whatever it is.' });
inf('psion', 'Psion', 'dominion', { cost: 1200, hp: 150, speed: 1.25, sight: 9, needs: ['barracks', 'lab'], gun: W.mind, muzzle: [0.1, 0.52], text: 'Takes over the mind of one soldier or vehicle. Deploy (D): a mind blast that kills soldiers around him.' });
inf('agent', 'Agent Vesper', 'coalition', { cost: 1200, hp: 220, speed: 1.9, sight: 9, tough: true, heals: 4, limit: 1, needs: ['barracks', 'lab'], gun: W.pistols, text: 'Kills soldiers at once and blows up buildings by walking up to them. Only one.' });
inf('major', 'Major Rurik', 'dominion', { cost: 1200, hp: 260, speed: 1.7, sight: 9, tough: true, heals: 4, limit: 1, needs: ['barracks', 'lab'], gun: W.heroGun, text: 'Kills soldiers at once and blows up buildings by walking up to them. Only one.' });

// ---------------------------------------------------------------- vehicles
const veh = (id: string, name: string, side: Def['side'], d: Partial<Def>) => add(id, name, side, 'veh', { tab: 'veh', armor: 'heavy', r: 0.62, turn: 3.4, muzzle: [0.7, 0.5], ...d });
veh('c_hauler', 'Phase Hauler', 'coalition', { cost: 1400, hp: 1000, speed: 2.3, turn: 3, sight: 4, r: 0.55, crusher: true, needs: ['factory', 'refinery'], text: 'Digs ore, then jumps straight back to the refinery.' });
veh('d_hauler', 'Armed Hauler', 'dominion', { cost: 1400, hp: 1100, speed: 2.3, turn: 3, sight: 5, r: 0.55, crusher: true, turret: true, gun: W.minerGun, muzzle: [0.66, 0.59], needs: ['factory', 'refinery'], text: 'Digs ore and defends itself with a machine gun.' });
veh('lynx', 'Lynx Tank', 'coalition', { cost: 700, hp: 335, speed: 2.4, sight: 7, turret: true, crusher: true, gun: W.lynx, muzzle: [0.98, 0.35], needs: ['factory'], text: 'Fast battle tank.' });
veh('bison', 'Bison Tank', 'dominion', { cost: 900, hp: 430, speed: 2.0, turn: 3, sight: 7, turret: true, crusher: true, gun: W.bison, muzzle: [1.05, 0.35], needs: ['factory'], text: 'Heavy battle tank.' });
veh('falcon', 'Falcon', 'coalition', { cost: 600, hp: 220, armor: 'light', speed: 3.2, turn: 5, sight: 9, r: 0.56, turret: true, seats: 4, gun: W.falcon, muzzle: [0.1, 0.52], needs: ['factory'], text: 'Fast missile car against aircraft and light vehicles. Carries four soldiers.' });
veh('flaktrack', 'Flak Track', 'dominion', { cost: 500, hp: 200, armor: 'light', speed: 3, turn: 5, sight: 8, r: 0.56, turret: true, seats: 5, gun: W.flakTrack, muzzle: [0.3, 0.64], needs: ['factory'], text: 'Against aircraft and soldiers. Carries five soldiers.' });
veh('mender', 'Repair Rig', 'any', { cost: 800, hp: 280, armor: 'light', speed: 2.5, turn: 3.6, sight: 6, r: 0.56, needs: ['factory'], mends: 'veh', text: 'Repairs your vehicles around it by itself. Has no weapon.' });
veh('ripper', 'Ripper Drone', 'dominion', { cost: 500, hp: 120, armor: 'light', speed: 4, turn: 9, sight: 7, r: 0.26, gun: W.drone, muzzle: [0.3, 0.1], needs: ['factory', 'radar'], text: 'Jumps into a vehicle and tears it apart from inside.' });
veh('thunder', 'Thunder Launcher', 'dominion', { cost: 800, hp: 160, armor: 'light', speed: 1.8, turn: 3, sight: 8, gun: W.thunder, muzzle: [0.35, 0.65], needs: ['factory', 'radar'], text: 'Heavy rocket with a very long range. Best against buildings.' });
veh('rail', 'Longbow', 'coalition', { cost: 1000, hp: 300, speed: 2.1, turn: 3, sight: 9, gun: W.railgun, turret: true, crusher: true, muzzle: [1.25, 0.42], needs: ['factory', 'radar'], text: 'Railgun tank. Destroys tanks from far, and its shot goes through the whole line.' });
veh('tempest', 'Tempest Tank', 'dominion', { cost: 1100, hp: 380, speed: 2.1, turn: 3, sight: 7, gun: W.tempest, turret: true, crusher: true, muzzle: [0.5, 0.72], needs: ['factory', 'radar'], text: 'Lightning that jumps from one target to the next. Needs no shells.' });
veh('demo', 'Demolition Truck', 'dominion', { cost: 1200, hp: 190, armor: 'light', speed: 2.7, turn: 4, sight: 6, r: 0.56, gun: W.demo, muzzle: [0.3, 0.4], needs: ['factory', 'lab'], text: 'A bomb on wheels. It blows itself up next to its target, or where it stands when you deploy it (D).' });
veh('phantom', 'Phantom Tank', 'coalition', { cost: 1000, hp: 260, speed: 2.4, sight: 8, gun: W.phantom, turret: true, crusher: true, muzzle: [0.85, 0.32], needs: ['factory', 'lab'], text: 'Looks like a tree to the enemy when it stands still.' });
veh('helios', 'Helios Tank', 'coalition', { cost: 1200, hp: 200, armor: 'light', speed: 1.7, sight: 10, gun: W.helios, turret: true, muzzle: [0.2, 0.56], needs: ['factory', 'lab'], text: 'Light beam with a long range that jumps to targets nearby.' });
veh('behemoth', 'Behemoth', 'dominion', { cost: 1750, hp: 900, speed: 1.45, turn: 2, sight: 7, r: 0.7, turret: true, crusher: true, heals: 3, gun: W.behemoth, gun2: W.behemothAir, muzzle: [1.16, 0.49], needs: ['factory', 'lab'], text: 'Two heavy cannons and missiles against aircraft. Repairs itself.' });
for (const [s, side] of [['c', 'coalition'], ['d', 'dominion']] as const)
  veh(`${s}_mhq`, 'Mobile HQ', side, { cost: 3000, hp: 1100, speed: 1.3, turn: 2, sight: 7, r: 0.7, crusher: true, needs: ['factory', 'depot'], text: 'Deploy it (D) to open a new headquarters.' });

const air = (id: string, name: string, side: Side, d: Partial<Def>) => add(id, name, side, 'air', { tab: 'veh', armor: 'air', r: 0.5, turn: 3, ...d });
air('kestrel', 'Kestrel Jet', 'coalition', { cost: 1200, hp: 170, speed: 6.5, turn: 2.6, sight: 7, fly: 3.4, needs: ['radar'], gun: W.strike, muzzle: [0.4, 0], text: 'Strikes one target with two bombs, then flies home to rearm.' });
air('wasp', 'Wasp Gunship', 'coalition', { cost: 1200, hp: 260, speed: 3.6, turn: 3.4, sight: 9, r: 0.55, fly: 2.4, needs: ['factory', 'radar'], gun: W.wasp, muzzle: [0.3, 0.05], text: 'Flies over everything and shoots missiles at ground and air.' });
air('vulture', 'Vulture Gunship', 'dominion', { cost: 1300, hp: 380, speed: 3, turn: 2.8, sight: 8, r: 0.6, fly: 2.4, needs: ['factory', 'radar'], gun: W.pods, muzzle: [0.35, 0], text: 'Heavy gunship. Empties its rocket pods on ground targets.' });
air('airship', 'Titan Airship', 'dominion', { cost: 2000, hp: 2200, speed: 1.05, turn: 0.9, sight: 8, r: 1, fly: 3.8, needs: ['factory', 'lab'], gun: W.bombs, muzzle: [0, -0.3], text: 'Slow and very strong. Drops heavy bombs on what is below it.' });

const sea = (id: string, name: string, side: Side, d: Partial<Def>) => add(id, name, side, 'sea', { tab: 'veh', armor: 'ship', r: 0.7, turn: 1.6, needs: ['yard'], ...d });
sea('hover', 'Hover Transport', 'coalition', { side: 'any', cost: 800, hp: 500, armor: 'light', speed: 2.8, turn: 2.6, sight: 6, r: 0.66, seats: 12, hover: true, text: 'Drives over water and land. Carries twelve soldiers, or four vehicles.' });
sea('hydra', 'Hydra Boat', 'dominion', { cost: 700, hp: 420, speed: 3, turn: 2.6, sight: 8, r: 0.5, turret: true, gun: W.hydra, muzzle: [0.5, 0.5], text: 'Fast flak boat against aircraft and soldiers near the coast.' });
sea('destroyer', 'Destroyer', 'coalition', { cost: 1000, hp: 700, speed: 2.1, sight: 9, turret: true, gun: W.destroyer, muzzle: [1.12, 0.33], text: 'Strong gun against ships, tanks and coast buildings.' });
sea('cruiser', 'Aegis Cruiser', 'coalition', { cost: 1200, hp: 850, speed: 1.8, sight: 10, turret: true, gun: W.aegis, muzzle: [-0.3, 0.55], needs: ['yard', 'radar'], text: 'Clears the sky with missiles.' });
sea('sub', 'Shark Submarine', 'dominion', { cost: 1000, hp: 600, speed: 2.1, sight: 7, gun: W.torpedo, muzzle: [0.9, 0], text: 'Hidden under water until it fires its torpedoes.' });
sea('dread', 'Missile Cruiser', 'dominion', { cost: 2000, hp: 900, speed: 1.5, sight: 9, gun: W.dread, muzzle: [0.5, 0.7], needs: ['yard', 'lab'], text: 'Two big rockets that reach far inland.' });

sea('carrier', 'Drone Carrier', 'coalition', { cost: 2200, hp: 1100, speed: 1.4, turn: 1.1, sight: 10, r: 0.85, gun: W.gnats, muzzle: [0.6, 0.55], needs: ['yard', 'lab'], text: 'Sends three attack drones very far over sea and land. They can be shot down.' });

export const LIST = Object.values(DEFS);
export const isBuilding = (id: string) => DEFS[id].kind === 'bld';
export const isWall = (id: string) => id === 'c_wall' || id === 'd_wall';
export const isHauler = (id: string) => id === 'c_hauler' || id === 'd_hauler';
/** Which building makes this unit. */
export const maker = (d: Def): Role => (d.kind === 'inf' ? 'barracks' : d.kind === 'sea' ? 'yard' : d.id === 'kestrel' ? 'radar' : 'factory');
/** Units and buildings are built in separate lines; ships, jets and vehicles do not wait for each other. */
export type LineId = 'bld' | 'def' | 'inf' | 'veh' | 'air' | 'sea';
export const lineOf = (d: Def): LineId => (d.kind === 'bld' ? (d.tab as 'bld' | 'def') : d.kind === 'air' && d.id !== 'kestrel' ? 'veh' : d.kind);
export const buildSeconds = (d: Def) => (isWall(d.id) ? 0.8 : Math.min(28, Math.max(1.8, d.cost * 0.0115)));
/** How much room something takes in a transport. */
export const bulk = (id: string) => (DEFS[id].kind === 'inf' ? 1 : 3);

export const POWERS: Record<PowerId, { name: string; ready: string }> = {
  lance: { name: 'Orbital Lance', ready: 'Orbital lance ready' },
  nuke: { name: 'Nuclear Missile', ready: 'Nuclear missile ready' },
  gate: { name: 'Phase Gate', ready: 'Phase gate ready' },
  veil: { name: 'Iron Veil', ready: 'Iron veil ready' },
  drop: { name: 'Paratroopers', ready: 'Paratroopers ready' },
};

export const COLORS = [
  { name: 'Blue', hex: 0x2f6bff }, { name: 'Red', hex: 0xd8231c }, { name: 'Green', hex: 0x2fae3b }, { name: 'Gold', hex: 0xe8b61c },
  { name: 'Orange', hex: 0xf07818 }, { name: 'Purple', hex: 0x8a3fd6 }, { name: 'Cyan', hex: 0x25bfd4 }, { name: 'Pink', hex: 0xee6fae },
];
