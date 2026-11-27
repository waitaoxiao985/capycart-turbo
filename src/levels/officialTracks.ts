import { ELEVATION_STEP, TILE_SIZE } from '../constants';
import type { TilePlacement, TileType, TrackData } from '../types';

type Rot = 0 | 1 | 2 | 3;

const DIR_DELTA: ReadonlyArray<{ dx: number; dz: number }> = [
  { dx: 0, dz: -1 }, // rot = 0: North (-Z)
  { dx: 1, dz: 0 },  // rot = 1: East (+X)
  { dx: 0, dz: 1 },  // rot = 2: South (+Z)
  { dx: -1, dz: 0 }, // rot = 3: West (-X)
];

/**
 * Stateful cursor builder guaranteeing 100% seamless tile-to-tile connectivity
 * across straights, curves, ramps, hazards, and intentional jump gaps.
 */
class TrackBuilder {
  private gx = 0;
  private gy = 0;
  private gz = 0;
  private heading: Rot = 0;
  private readonly tiles: TilePlacement[] = [];

  place(type: TileType): this {
    this.tiles.push({
      gx: this.gx,
      gy: this.gy,
      gz: this.gz,
      type,
      rot: this.heading,
    });

    if (type === 'ramp') {
      this.gy += 1;
    } else if (type === 'curveL') {
      this.heading = ((this.heading + 3) % 4) as Rot;
    } else if (type === 'curveR') {
      this.heading = ((this.heading + 1) % 4) as Rot;
    }

    const delta = DIR_DELTA[this.heading];
    this.gx += delta.dx;
    this.gz += delta.dz;
    return this;
  }

  seq(...types: TileType[]): this {
    for (const type of types) {
      this.place(type);
    }
    return this;
  }

  gap(cells = 1, deltaGy = 0): this {
    const delta = DIR_DELTA[this.heading];
    this.gx += delta.dx * cells;
    this.gz += delta.dz * cells;
    this.gy += deltaGy;
    return this;
  }

  build(): TilePlacement[] {
    return this.tiles;
  }
}

export function getStartPose(track: TrackData): { x: number; y: number; z: number; yaw: number } {
  const startTile = track.tiles.find((t) => t.type === 'start') ?? track.tiles[0];
  if (!startTile) {
    return { x: 0, y: 0.1, z: 0, yaw: 0 };
  }
  return {
    x: startTile.gx * TILE_SIZE,
    y: startTile.gy * ELEVATION_STEP + 0.1,
    z: startTile.gz * TILE_SIZE,
    yaw: -startTile.rot * (Math.PI / 2),
  };
}

export const OFFICIAL_TRACKS: TrackData[] = [
  {
    id: 'track-1',
    name: '阳光配送第一单',
    subtitle: '新手热身 · 加速跳台初体验',
    goldTimeMs: 12000,
    silverTimeMs: 16000,
    bronzeTimeMs: 22000,
    tiles: new TrackBuilder()
      .seq('start', 'straight', 'straight', 'boost', 'ramp', 'boost', 'straight')
      .gap(1, -1)
      .seq('straight', 'straight', 'boost', 'finish')
      .build(),
  },
  {
    id: 'track-2',
    name: '秋名山奶茶弯',
    subtitle: '丝滑漂移 · 连续 S 弯氮气秀',
    goldTimeMs: 16500,
    silverTimeMs: 22000,
    bronzeTimeMs: 30000,
    tiles: new TrackBuilder()
      .seq(
        'start',
        'boost',
        'curveR',
        'straight',
        'straight',
        'curveL',
        'boost',
        'straight',
        'curveL',
        'straight',
        'curveR',
        'boost',
        'finish'
      )
      .build(),
  },
  {
    id: 'track-3',
    name: '大摆锤狂想曲',
    subtitle: '小心脑壳 · 巨型糖果锤阵',
    goldTimeMs: 18000,
    silverTimeMs: 24000,
    bronzeTimeMs: 32000,
    tiles: new TrackBuilder()
      .seq(
        'start',
        'straight',
        'hammer',
        'straight',
        'hammer',
        'straight',
        'curveR',
        'boost',
        'hammer',
        'straight',
        'hammer',
        'curveL',
        'boost',
        'straight',
        'finish'
      )
      .build(),
  },
  {
    id: 'track-4',
    name: '弹簧蹦迪断桥',
    subtitle: '空中飞豚 · 弹跳垫与滚筒障碍',
    goldTimeMs: 20000,
    silverTimeMs: 27000,
    bronzeTimeMs: 36000,
    tiles: new TrackBuilder()
      .seq('start', 'straight', 'roller', 'boost', 'bounce')
      .gap(1, 1)
      .seq(
        'straight',
        'straight',
        'straight',
        'curveL',
        'straight',
        'roller',
        'ramp',
        'boost',
        'bounce',
        'straight',
        'straight',
        'finish'
      )
      .build(),
  },
  {
    id: 'track-5',
    name: '卡皮巴拉终极魔鬼城',
    subtitle: '全机关融合 · 猪突猛进冲SSS',
    goldTimeMs: 26000,
    silverTimeMs: 34000,
    bronzeTimeMs: 45000,
    tiles: new TrackBuilder()
      .seq('start', 'boost', 'ramp', 'hammer', 'curveR', 'roller', 'boost', 'bounce')
      .gap(1, 1)
      .seq(
        'straight',
        'straight',
        'straight',
        'curveL',
        'hammer',
        'curveL',
        'boost',
        'roller',
        'curveR',
        'boost',
        'hammer',
        'boost',
        'straight',
        'finish'
      )
      .build(),
  },
];
