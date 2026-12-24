import type { Model } from './kit.ts';
import * as C from './coalition.ts';
import * as D from './dominion.ts';
import * as V from './vehicles.ts';
import * as F from './fleet.ts';
import * as P from './people.ts';
import * as T from './town.ts';
import * as A from './arsenal.ts';
import * as N from './nature.ts';
const { yard, depot, ...rest } = C, { mhq, rocketBody: _, ...wheels } = V;
/** Every model of the game by name. The names of units and buildings are the ones in data/rules.ts. */
export const MODELS: Record<string, () => Model> = { ...rest, ...D, c_yard: () => yard(false), d_yard: () => yard(true), c_depot: () => depot(false), d_depot: () => depot(true), ...wheels, ...A, c_mhq: () => mhq(false), d_mhq: () => mhq(true), ...F, ...P, ...T, ...N };
