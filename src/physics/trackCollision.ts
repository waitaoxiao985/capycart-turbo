import { ELEVATION_STEP, TILE_SIZE } from '../constants';
import type { TilePlacement, TrackData } from '../types';

export interface SurfaceSample {
  grounded: boolean;
  surfaceY: number;
  normalX: number;
  normalY: number;
  normalZ: number;
  tile: TilePlacement | null;
  localX: number;
  localZ: number;
  onBoostPad: boolean;
  onBouncePad: boolean;
  onFinish: boolean;
}

export interface CurbResolution {
  x: number;
  z: number;
  vx: number;
  vz: number;
  hitCurb: boolean;
  impactStrength: number;
}

export interface HazardHit {
  hit: boolean;
  kind: 'hammer' | 'roller' | null;
  impulseX: number;
  impulseY: number;
  impulseZ: number;
  tileKey: string;
}

const HALF_TILE = TILE_SIZE * 0.5; // 6
const RAMP_NORMAL_LEN = Math.hypot(TILE_SIZE, ELEVATION_STEP);
const RAMP_NY = TILE_SIZE / RAMP_NORMAL_LEN;
const RAMP_NZ = ELEVATION_STEP / RAMP_NORMAL_LEN;

const ROAD_HALF_X = 4.75;
const CURB_X = 4.55;
const CURVE_INNER_R = 1.3;
const CURVE_OUTER_R = 10.7;
const CURVE_INNER_CURB_R = 1.45;
const CURVE_OUTER_CURB_R = 10.55;

/**
 * Transform a world-space point (x, z) into a tile's local (lx, lz) space.
 * Matches Three.js mesh.rotation.y = -rot * Math.PI / 2.
 */
export function worldToTileLocal(
  x: number,
  z: number,
  tile: TilePlacement
): { lx: number; lz: number } {
  const dx = x - tile.gx * TILE_SIZE;
  const dz = z - tile.gz * TILE_SIZE;
  switch (tile.rot) {
    case 0:
      return { lx: dx, lz: dz };
    case 1:
      return { lx: dz, lz: -dx };
    case 2:
      return { lx: -dx, lz: -dz };
    case 3:
      return { lx: -dz, lz: dx };
  }
}

/**
 * Transform a tile-local 2D vector (vlx, vlz) back to world-space (vwx, vwz).
 */
export function tileLocalToWorldVec(
  vlx: number,
  vlz: number,
  rot: 0 | 1 | 2 | 3
): { wx: number; wz: number } {
  switch (rot) {
    case 0:
      return { wx: vlx, wz: vlz };
    case 1:
      return { wx: -vlz, wz: vlx };
    case 2:
      return { wx: -vlx, wz: -vlz };
    case 3:
      return { wx: vlz, wz: -vlx };
  }
}

function clamp(v: number, min: number, max: number): number {
  return v < min ? min : v > max ? max : v;
}

/**
 * Evaluate road height and local normal for a single tile at local (lx, lz).
 * Returns null if (lx, lz) is off the drivable road surface of this tile.
 */
function evaluateTileSurface(
  tile: TilePlacement,
  lx: number,
  lz: number
): { surfaceY: number; nlx: number; nly: number; nlz: number } | null {
  const wy = tile.gy * ELEVATION_STEP;

  switch (tile.type) {
    case 'ramp': {
      if (Math.abs(lx) <= ROAD_HALF_X && lz >= -6.1 && lz <= 6.1) {
        const t = clamp((HALF_TILE - lz) / TILE_SIZE, 0, 1);
        return {
          surfaceY: wy + t * ELEVATION_STEP,
          nlx: 0,
          nly: RAMP_NY,
          nlz: RAMP_NZ,
        };
      }
      return null;
    }

    case 'curveL': {
      if (lx >= -6.1 && lx <= 6.1 && lz >= -6.1 && lz <= 6.1) {
        const r = Math.hypot(lx + HALF_TILE, lz - HALF_TILE);
        if (r >= CURVE_INNER_R && r <= CURVE_OUTER_R) {
          return { surfaceY: wy, nlx: 0, nly: 1, nlz: 0 };
        }
      }
      return null;
    }

    case 'curveR': {
      if (lx >= -6.1 && lx <= 6.1 && lz >= -6.1 && lz <= 6.1) {
        const r = Math.hypot(lx - HALF_TILE, lz - HALF_TILE);
        if (r >= CURVE_INNER_R && r <= CURVE_OUTER_R) {
          return { surfaceY: wy, nlx: 0, nly: 1, nlz: 0 };
        }
      }
      return null;
    }

    default: {
      // 'straight' | 'start' | 'finish' | 'boost' | 'hammer' | 'bounce' | 'roller'
      if (Math.abs(lx) <= ROAD_HALF_X && Math.abs(lz) <= 6.05) {
        return { surfaceY: wy, nlx: 0, nly: 1, nlz: 0 };
      }
      return null;
    }
  }
}

/**
 * Sample the highest valid track surface beneath/at (x, y, z) without snapping
 * through elevated tracks above (max surfaceY <= y + 1.6).
 */
export function sampleTrackSurface(
  x: number,
  y: number,
  z: number,
  track: TrackData
): SurfaceSample {
  let bestTile: TilePlacement | null = null;
  let bestY = -Infinity;
  let bestDistSq = Infinity;
  let bestLocalX = 0;
  let bestLocalZ = 0;
  let bestNLX = 0;
  let bestNLY = 1;
  let bestNLZ = 0;
  let onFinish = false;

  for (let i = 0; i < track.tiles.length; i++) {
    const tile = track.tiles[i];
    const wx = tile.gx * TILE_SIZE;
    const wz = tile.gz * TILE_SIZE;

    if (Math.abs(x - wx) > 6.5 || Math.abs(z - wz) > 6.5) {
      continue;
    }

    const { lx, lz } = worldToTileLocal(x, z, tile);
    const wy = tile.gy * ELEVATION_STEP;

    // Finish gate can be crossed even while hopping over the line
    if (
      tile.type === 'finish' &&
      Math.abs(lx) <= 5.0 &&
      Math.abs(lz) <= 2.5 &&
      y >= wy - 1.0 &&
      y <= wy + 5.0
    ) {
      onFinish = true;
    }

    const hit = evaluateTileSurface(tile, lx, lz);
    if (!hit) continue;

    // Multi-level safety: never snap upward to an overpass ceiling
    if (hit.surfaceY > y + 1.6) continue;

    const distSq = lx * lx + lz * lz;
    if (
      hit.surfaceY > bestY + 0.001 ||
      (Math.abs(hit.surfaceY - bestY) <= 0.001 && distSq < bestDistSq)
    ) {
      bestY = hit.surfaceY;
      bestDistSq = distSq;
      bestTile = tile;
      bestLocalX = lx;
      bestLocalZ = lz;
      bestNLX = hit.nlx;
      bestNLY = hit.nly;
      bestNLZ = hit.nlz;
    }
  }

  if (!bestTile) {
    return {
      grounded: false,
      surfaceY: -Infinity,
      normalX: 0,
      normalY: 1,
      normalZ: 0,
      tile: null,
      localX: 0,
      localZ: 0,
      onBoostPad: false,
      onBouncePad: false,
      onFinish,
    };
  }

  const worldNormalXZ = tileLocalToWorldVec(bestNLX, bestNLZ, bestTile.rot);
  const onBoostPad =
    bestTile.type === 'boost' &&
    Math.abs(bestLocalX) <= 3.5 &&
    Math.abs(bestLocalZ) <= 4.5;
  const onBouncePad =
    bestTile.type === 'bounce' && Math.hypot(bestLocalX, bestLocalZ) <= 3.3;

  return {
    grounded: true,
    surfaceY: bestY,
    normalX: worldNormalXZ.wx,
    normalY: bestNLY,
    normalZ: worldNormalXZ.wz,
    tile: bestTile,
    localX: bestLocalX,
    localZ: bestLocalZ,
    onBoostPad,
    onBouncePad,
    onFinish,
  };
}

/**
 * Gently clamp and deflect the cart inward from side curbs when near road height
 * so players do not accidentally clip off straightaways or curves.
 */
export function resolveSideCurbs(
  x: number,
  y: number,
  z: number,
  vx: number,
  vz: number,
  track: TrackData
): CurbResolution {
  let outX = x;
  let outZ = z;
  let outVx = vx;
  let outVz = vz;
  let hitCurb = false;
  let impactStrength = 0;

  for (let i = 0; i < track.tiles.length; i++) {
    const tile = track.tiles[i];
    const wx = tile.gx * TILE_SIZE;
    const wz = tile.gz * TILE_SIZE;

    if (Math.abs(outX - wx) > 6.5 || Math.abs(outZ - wz) > 6.5) {
      continue;
    }

    const { lx, lz } = worldToTileLocal(outX, outZ, tile);
    const wy = tile.gy * ELEVATION_STEP;

    if (tile.type === 'curveL' || tile.type === 'curveR') {
      if (lx < -6.05 || lx > 6.05 || lz < -6.05 || lz > 6.05) continue;
      if (y < wy - 0.5 || y > wy + 1.2) continue;

      const cx = tile.type === 'curveL' ? -HALF_TILE : HALF_TILE;
      const cz = HALF_TILE;
      const dxC = lx - cx;
      const dzC = lz - cz;
      const r = Math.hypot(dxC, dzC);
      if (r < 0.001) continue;

      let pushLocalX = 0;
      let pushLocalZ = 0;
      let nLocalX = 0;
      let nLocalZ = 0;

      if (r > CURVE_OUTER_CURB_R && r <= 11.45) {
        const pen = r - CURVE_OUTER_CURB_R;
        nLocalX = -dxC / r;
        nLocalZ = -dzC / r;
        pushLocalX = nLocalX * pen;
        pushLocalZ = nLocalZ * pen;
      } else if (r < CURVE_INNER_CURB_R && r >= 0.55) {
        const pen = CURVE_INNER_CURB_R - r;
        nLocalX = dxC / r;
        nLocalZ = dzC / r;
        pushLocalX = nLocalX * pen;
        pushLocalZ = nLocalZ * pen;
      } else {
        continue;
      }

      const pushW = tileLocalToWorldVec(pushLocalX, pushLocalZ, tile.rot);
      const normW = tileLocalToWorldVec(nLocalX, nLocalZ, tile.rot);
      outX += pushW.wx;
      outZ += pushW.wz;

      const vn = outVx * normW.wx + outVz * normW.wz;
      if (vn < 0) {
        // Softly bounce/slide along the curb without killing forward flow
        const restitution = 0.28;
        outVx -= (1 + restitution) * vn * normW.wx;
        outVz -= (1 + restitution) * vn * normW.wz;
        outVx *= 0.96;
        outVz *= 0.96;
        impactStrength = Math.max(impactStrength, clamp(-vn / 24, 0, 0.7));
      }
      hitCurb = true;
    } else {
      // Straight, ramp, start, finish, boost, hammer, bounce, roller
      if (Math.abs(lz) > 6.02) continue;
      if (Math.abs(lx) <= CURB_X || Math.abs(lx) > 5.35) continue;

      const surfaceY =
        tile.type === 'ramp'
          ? wy + clamp((HALF_TILE - lz) / TILE_SIZE, 0, 1) * ELEVATION_STEP
          : wy;

      if (y < surfaceY - 0.5 || y > surfaceY + 1.2) continue;

      const sign = lx > 0 ? 1 : -1;
      const pen = Math.abs(lx) - CURB_X;
      const nLocalX = -sign;
      const pushW = tileLocalToWorldVec(nLocalX * pen, 0, tile.rot);
      const normW = tileLocalToWorldVec(nLocalX, 0, tile.rot);

      outX += pushW.wx;
      outZ += pushW.wz;

      const vn = outVx * normW.wx + outVz * normW.wz;
      if (vn < 0) {
        const restitution = 0.28;
        outVx -= (1 + restitution) * vn * normW.wx;
        outVz -= (1 + restitution) * vn * normW.wz;
        outVx *= 0.96;
        outVz *= 0.96;
        impactStrength = Math.max(impactStrength, clamp(-vn / 24, 0, 0.7));
      }
      hitCurb = true;
    }
  }

  return {
    x: outX,
    z: outZ,
    vx: outVx,
    vz: outVz,
    hitCurb,
    impactStrength,
  };
}

/**
 * Check active dynamic hazards (swinging hammer & sliding roller) using the
 * exact deterministic animation formulas shared with src/art/trackMeshes.ts.
 */
export function checkHazards(
  x: number,
  y: number,
  z: number,
  track: TrackData,
  time: number
): HazardHit {
  const cartCenterY = y + 0.8;

  for (let i = 0; i < track.tiles.length; i++) {
    const tile = track.tiles[i];
    if (tile.type !== 'hammer' && tile.type !== 'roller') continue;

    const wx = tile.gx * TILE_SIZE;
    const wz = tile.gz * TILE_SIZE;
    if (Math.abs(x - wx) > 6.5 || Math.abs(z - wz) > 6.5) continue;

    const wy = tile.gy * ELEVATION_STEP;
    const { lx, lz } = worldToTileLocal(x, z, tile);
    const tileKey = `${tile.gx},${tile.gy},${tile.gz}`;

    if (tile.type === 'hammer') {
      if (Math.abs(lz) > 2.6 || Math.abs(lx) > 6.2) continue;

      const phase = tile.gx * 1.7 + tile.gz * 2.3;
      const angle = Math.sin(time * 2.4 + phase) * 1.15;
      const angularVel = Math.cos(time * 2.4 + phase) * 1.15 * 2.4;

      const hx = Math.sin(angle) * 5.4;
      const hy = wy + 6.5 - Math.cos(angle) * 5.4;
      const hz = 0;

      const dx = lx - hx;
      const dy = cartCenterY - hy;
      const dz = lz - hz;
      const dist = Math.hypot(dx, dy, dz);

      // Hammer head radius ~1.5 + cart effective radius ~0.6
      if (dist < 2.1) {
        const swingDir = angularVel >= 0 ? 1 : -1;
        const pushLocalX =
          swingDir * 14.5 + (Math.abs(dx) > 0.05 ? Math.sign(dx) * 4.5 : 0);
        const pushLocalZ = Math.abs(dz) > 0.05 ? Math.sign(dz) * 5.5 : 4.0;
        const pushW = tileLocalToWorldVec(pushLocalX, pushLocalZ, tile.rot);

        return {
          hit: true,
          kind: 'hammer',
          impulseX: pushW.wx,
          impulseY: 8.5,
          impulseZ: pushW.wz,
          tileKey,
        };
      }
    } else if (tile.type === 'roller') {
      if (Math.abs(lx) > 4.45 || Math.abs(lz) > 6.0) continue;

      const lzBar = Math.sin(time * 2.2 + (tile.gx * 1.3 + tile.gz * 1.9)) * 3.0;
      if (y < wy + 1.55 && y > wy - 1.2 && Math.abs(lz - lzBar) < 1.35) {
        const barVel = Math.cos(time * 2.2 + (tile.gx * 1.3 + tile.gz * 1.9)) * 3.0 * 2.2;
        const dirZ = lz >= lzBar ? 1 : -1;
        const pushLocalZ = dirZ * 15.5 + barVel * 0.45;
        const pushLocalX = (lx >= 0 ? 1 : -1) * 2.0;
        const pushW = tileLocalToWorldVec(pushLocalX, pushLocalZ, tile.rot);

        return {
          hit: true,
          kind: 'roller',
          impulseX: pushW.wx,
          impulseY: 7.0,
          impulseZ: pushW.wz,
          tileKey,
        };
      }
    }
  }

  return {
    hit: false,
    kind: null,
    impulseX: 0,
    impulseY: 0,
    impulseZ: 0,
    tileKey: '',
  };
}
