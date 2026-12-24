import type { Theme } from '../sim/field.ts';

/** How a battlefield is built. The same numbers always give the same battlefield. */
export interface MapSpec {
  id: string; name: string; text: string; seed: number; theme: Theme;
  /** Half the width and height of the map, in tiles. */
  m: number;
  players: number;
  /** All from 0 to 1. */
  hills: number; water: number; lake: number; trees: number; town: number; gems: number;
}

const map = (id: string, name: string, players: number, theme: Theme, m: number, seed: number, d: Partial<MapSpec>, text: string): MapSpec =>
  ({ id, name, players, theme, m, seed, text, hills: 0.5, water: 0.3, lake: 0, trees: 0.5, town: 0, gems: 0, ...d });

export const MAPS: MapSpec[] = [
  map('valley', 'Green Valley', 2, 'green', 54, 11, { trees: 0.7, gems: 0.5 }, 'Small. Two bases, wooded hills, one way through the middle and two around it.'),
  map('lake', 'Lake Sentinel', 2, 'green', 66, 5, { lake: 1, water: 0.1, hills: 0.4, gems: 0 }, 'Medium. A wide lake between the bases. Ships decide this one.'),
  map('pass', 'Frozen Pass', 2, 'snow', 62, 23, { hills: 0.9, water: 0.2, gems: 0.7, trees: 0.6 }, 'Medium. High snowy plateaus with narrow ramps.'),
  map('dust', 'Dust Bowl', 2, 'desert', 60, 42, { hills: 0.35, water: 0, trees: 0.25, gems: 1, town: 1 }, 'Medium. Open desert around a small town. Good for tanks.'),
  map('cross', 'Crossroads', 4, 'green', 78, 7, { hills: 0.45, town: 1, trees: 0.6, gems: 0.4 }, 'Large. Four corners and a town in the middle worth fighting for.'),
  map('canyon', 'Red Canyon', 4, 'desert', 82, 31, { hills: 0.95, water: 0.15, trees: 0.2, gems: 1 }, 'Large. Deep canyons, high ground and rich gems.'),
  map('harbor', 'Winter Harbor', 4, 'snow', 82, 19, { lake: 1, hills: 0.4, water: 0.1, trees: 0.7, gems: 0 }, 'Large. Four bases around one frozen sea.'),
];

export const randomMap = (seed: number, players: number, theme: Theme, size: number): MapSpec => {
  const r = (k: number) => { const s = Math.sin(seed * 12.9898 + k * 78.233) * 43758.5453; return s - Math.floor(s); };
  return map('random', `Random ${seed}`, players, theme, size, seed, { hills: 0.3 + r(1) * 0.65, water: theme === 'desert' ? r(2) * 0.15 : r(2) * 0.6, lake: r(3) > 0.7 ? 1 : 0, trees: theme === 'desert' ? 0.25 : 0.3 + r(4) * 0.5, town: r(5) > 0.5 ? 1 : 0, gems: r(6) }, 'A new battlefield every time.');
};
