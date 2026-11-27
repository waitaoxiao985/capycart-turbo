import type { CargoKind, TileType } from './types';

export const TILE_SIZE = 12;
export const ELEVATION_STEP = 4;
export const ROAD_WIDTH = 9.2;
export const ROAD_HALF_WIDTH = ROAD_WIDTH / 2;
export const FIXED_DT = 1 / 60;
export const VOID_Y = -12;

export const DEFAULT_CARGO: CargoKind[] = [
  'pizza',
  'boba',
  'pizza',
  'watermelon',
  'goldbox',
];

export const ALL_TILE_TYPES: TileType[] = [
  'start',
  'finish',
  'straight',
  'curveL',
  'curveR',
  'ramp',
  'boost',
  'hammer',
  'bounce',
  'roller',
];
