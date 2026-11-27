import LZString from 'lz-string';
import type { ChallengePayload, GhostRecording, TilePlacement, TileType, TrackData } from '../types';

const TILE_TYPES: readonly TileType[] = [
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

const SHARE_PREFIX = 'CAPY-';
const CODEC_VERSION = 1;

type CompactTile = [number, number, number, number, number];
type CompactGhost = [number, number[]];
type CompactPayload = [
  number,            // 0: version
  string,            // 1: track.id
  string,            // 2: track.name
  number,            // 3: goldTimeMs
  number,            // 4: silverTimeMs
  number,            // 5: bronzeTimeMs
  string,            // 6: authorName
  number,            // 7: authorTimeMs
  number,            // 8: authorCargo
  CompactTile[],     // 9: tiles
  CompactGhost | null // 10: delta-encoded ghost
];

function encodeGhost(ghost?: GhostRecording): CompactGhost | null {
  if (!ghost || !Array.isArray(ghost.frames) || ghost.frames.length < 4) {
    return null;
  }
  const usableLen = ghost.frames.length - (ghost.frames.length % 4);
  const deltas: number[] = new Array(usableLen);
  for (let i = 0; i < usableLen; i++) {
    const cur = Math.round(ghost.frames[i]);
    if (i < 4) {
      deltas[i] = cur;
    } else {
      deltas[i] = cur - Math.round(ghost.frames[i - 4]);
    }
  }
  return [Math.round(ghost.hz || 10), deltas];
}

function decodeGhost(raw: unknown): GhostRecording | undefined {
  if (!Array.isArray(raw) || raw.length !== 2) return undefined;
  const hz = Number(raw[0]);
  const deltas = raw[1];
  if (!Number.isFinite(hz) || hz < 1 || hz > 120) return undefined;
  if (!Array.isArray(deltas) || deltas.length < 4 || deltas.length % 4 !== 0 || deltas.length > 4000) {
    return undefined;
  }
  const frames: number[] = new Array(deltas.length);
  for (let i = 0; i < deltas.length; i++) {
    const d = Number(deltas[i]);
    if (!Number.isFinite(d)) return undefined;
    frames[i] = i < 4 ? Math.round(d) : frames[i - 4] + Math.round(d);
  }
  return { hz, frames };
}

export function encodeChallenge(payload: ChallengePayload): string {
  const tiles: CompactTile[] = payload.track.tiles.map((t) => {
    const typeIdx = TILE_TYPES.indexOf(t.type);
    return [
      Math.round(t.gx),
      Math.round(t.gy),
      Math.round(t.gz),
      typeIdx >= 0 ? typeIdx : 2,
      t.rot & 3,
    ];
  });

  const compact: CompactPayload = [
    CODEC_VERSION,
    payload.track.id,
    payload.track.name,
    Math.round(payload.track.goldTimeMs),
    Math.round(payload.track.silverTimeMs),
    Math.round(payload.track.bronzeTimeMs),
    payload.authorName,
    Math.round(payload.authorTimeMs),
    Math.round(payload.authorCargo),
    tiles,
    encodeGhost(payload.ghost),
  ];

  const compressed = LZString.compressToEncodedURIComponent(JSON.stringify(compact));
  return `${SHARE_PREFIX}${compressed}`;
}

function extractToken(raw: string): string {
  let token = raw.trim();
  if (!token) return '';

  const hashIdx = token.indexOf('#c=');
  if (hashIdx >= 0) {
    token = token.slice(hashIdx + 3);
  } else {
    const queryIdx = token.search(/[?&]c=/);
    if (queryIdx >= 0) {
      token = token.slice(queryIdx + 3);
    } else if (token.startsWith('c=')) {
      token = token.slice(2);
    }
  }

  const ampIdx = token.indexOf('&');
  if (ampIdx >= 0) {
    token = token.slice(0, ampIdx);
  }

  try {
    token = decodeURIComponent(token);
  } catch {
    // Keep raw token if already decoded or contains literal %
  }

  token = token.trim().replace(/ /g, '+');
  if (token.toUpperCase().startsWith(SHARE_PREFIX)) {
    token = token.slice(SHARE_PREFIX.length);
  }
  return token;
}

export function decodeChallenge(raw: string): ChallengePayload | null {
  try {
    const token = extractToken(raw);
    if (!token) return null;

    let jsonStr = LZString.decompressFromEncodedURIComponent(token);
    if (!jsonStr) {
      return null;
    }

    const parsed: unknown = JSON.parse(jsonStr);
    if (!Array.isArray(parsed) || parsed.length < 10) return null;
    if (parsed[0] !== CODEC_VERSION) return null;

    const id = typeof parsed[1] === 'string' && parsed[1].trim() ? parsed[1].slice(0, 64) : 'custom-shared';
    const name = typeof parsed[2] === 'string' && parsed[2].trim() ? parsed[2].slice(0, 48) : '好友挑战赛道';
    const goldTimeMs = Number(parsed[3]);
    const silverTimeMs = Number(parsed[4]);
    const bronzeTimeMs = Number(parsed[5]);
    const authorName = typeof parsed[6] === 'string' && parsed[6].trim() ? parsed[6].slice(0, 32) : '神秘豚骑手';
    const authorTimeMs = Number(parsed[7]);
    const authorCargo = Number(parsed[8]);
    const rawTiles = parsed[9];

    if (
      !Number.isFinite(goldTimeMs) || goldTimeMs <= 0 ||
      !Number.isFinite(silverTimeMs) || silverTimeMs <= 0 ||
      !Number.isFinite(bronzeTimeMs) || bronzeTimeMs <= 0 ||
      !Number.isFinite(authorTimeMs) || authorTimeMs < 0 ||
      !Number.isFinite(authorCargo) || authorCargo < 0 || authorCargo > 20 ||
      !Array.isArray(rawTiles) || rawTiles.length < 1 || rawTiles.length > 500
    ) {
      return null;
    }

    const tiles: TilePlacement[] = [];
    for (const item of rawTiles) {
      if (!Array.isArray(item) || item.length !== 5) return null;
      const gx = Number(item[0]);
      const gy = Number(item[1]);
      const gz = Number(item[2]);
      const typeIdx = Number(item[3]);
      const rot = Number(item[4]);

      if (
        !Number.isInteger(gx) || gx < -200 || gx > 200 ||
        !Number.isInteger(gy) || gy < -10 || gy > 30 ||
        !Number.isInteger(gz) || gz < -200 || gz > 200 ||
        !Number.isInteger(typeIdx) || typeIdx < 0 || typeIdx >= TILE_TYPES.length ||
        !Number.isInteger(rot) || rot < 0 || rot > 3
      ) {
        return null;
      }

      tiles.push({
        gx,
        gy,
        gz,
        type: TILE_TYPES[typeIdx],
        rot: rot as 0 | 1 | 2 | 3,
      });
    }

    const track: TrackData = {
      id,
      name,
      subtitle: `${authorName} 的挑战`,
      tiles,
      goldTimeMs,
      silverTimeMs,
      bronzeTimeMs,
      isCustom: !/^track-[1-5]$/.test(id),
    };

    const ghost = decodeGhost(parsed[10]);

    return {
      track,
      authorName,
      authorTimeMs,
      authorCargo,
      ...(ghost ? { ghost } : {}),
    };
  } catch {
    return null;
  }
}
