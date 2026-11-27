import type {
  GhostPose,
  GhostRecording,
  RankGrade,
  RunResult,
  TrackData,
} from '../types';

const DEFAULT_HZ = 10;
const MAX_DURATION_SEC = 60;
const FLOATS_PER_FRAME = 4;

function shortestAngleLerp(a: number, b: number, t: number): number {
  let diff = (b - a) % (Math.PI * 2);
  if (diff > Math.PI) diff -= Math.PI * 2;
  if (diff < -Math.PI) diff += Math.PI * 2;
  return a + diff * t;
}

/**
 * Records compact 10Hz quantized ghost trajectories capped at 60 seconds (600 frames)
 * so encoded share URLs remain short and snappy.
 */
export class GhostRecorder {
  private readonly hz: number;
  private readonly maxFrames: number;
  private frames: number[] = [];
  private nextSampleTime = 0;

  constructor(hz = DEFAULT_HZ, maxDurationSec = MAX_DURATION_SEC) {
    this.hz = hz;
    this.maxFrames = Math.floor(hz * maxDurationSec);
  }

  public reset(): void {
    this.frames = [];
    this.nextSampleTime = 0;
  }

  public record(timeSec: number, pose: GhostPose): void {
    if (this.frames.length / FLOATS_PER_FRAME >= this.maxFrames) {
      return;
    }
    if (timeSec + 1e-6 < this.nextSampleTime) {
      return;
    }

    this.pushFrame(pose);
    const interval = 1 / this.hz;
    this.nextSampleTime = Math.max(this.nextSampleTime + interval, timeSec + interval * 0.5);
  }

  /** Alias for record() */
  public sample(timeSec: number, pose: GhostPose): void {
    this.record(timeSec, pose);
  }

  /** Force-record the final crossing frame if under cap */
  public recordFinal(pose: GhostPose): void {
    if (this.frames.length / FLOATS_PER_FRAME >= this.maxFrames) {
      return;
    }
    this.pushFrame(pose);
  }

  private pushFrame(pose: GhostPose): void {
    this.frames.push(
      Math.round(pose.x * 10),
      Math.round(pose.y * 10),
      Math.round(pose.z * 10),
      Math.round(pose.yaw * 100)
    );
  }

  public getFrameCount(): number {
    return this.frames.length / FLOATS_PER_FRAME;
  }

  public getRecording(): GhostRecording {
    return {
      hz: this.hz,
      frames: this.frames.slice(),
    };
  }

  /** Alias for getRecording() */
  public export(): GhostRecording {
    return this.getRecording();
  }
}

/**
 * Plays back a quantized GhostRecording with smooth linear position interpolation
 * and shortest-arc yaw interpolation.
 */
export class GhostPlayer {
  private hz = DEFAULT_HZ;
  private frames: number[] = [];

  constructor(recording?: GhostRecording | null) {
    if (recording) {
      this.load(recording);
    }
  }

  public load(recording: GhostRecording | null | undefined): void {
    if (!recording || !Array.isArray(recording.frames) || recording.frames.length < FLOATS_PER_FRAME) {
      this.hz = DEFAULT_HZ;
      this.frames = [];
      return;
    }
    this.hz = recording.hz > 0 ? recording.hz : DEFAULT_HZ;
    this.frames = recording.frames;
  }

  public clear(): void {
    this.frames = [];
  }

  public hasGhost(): boolean {
    return this.frames.length >= FLOATS_PER_FRAME;
  }

  public getDurationSec(): number {
    const count = Math.floor(this.frames.length / FLOATS_PER_FRAME);
    if (count <= 1) return 0;
    return (count - 1) / this.hz;
  }

  public sample(timeSec: number): GhostPose | null {
    const count = Math.floor(this.frames.length / FLOATS_PER_FRAME);
    if (count === 0) return null;

    if (count === 1 || timeSec <= 0) {
      return this.decodeFrame(0);
    }

    const exactIdx = timeSec * this.hz;
    if (exactIdx >= count - 1) {
      return this.decodeFrame(count - 1);
    }

    const idx0 = Math.floor(exactIdx);
    const idx1 = Math.min(idx0 + 1, count - 1);
    const t = exactIdx - idx0;

    const p0 = this.decodeFrame(idx0);
    const p1 = this.decodeFrame(idx1);

    return {
      x: p0.x + (p1.x - p0.x) * t,
      y: p0.y + (p1.y - p0.y) * t,
      z: p0.z + (p1.z - p0.z) * t,
      yaw: shortestAngleLerp(p0.yaw, p1.yaw, t),
    };
  }

  /** Alias for sample() */
  public getPoseAt(timeSec: number): GhostPose | null {
    return this.sample(timeSec);
  }

  private decodeFrame(frameIndex: number): GhostPose {
    const base = frameIndex * FLOATS_PER_FRAME;
    return {
      x: this.frames[base] / 10,
      y: this.frames[base + 1] / 10,
      z: this.frames[base + 2] / 10,
      yaw: this.frames[base + 3] / 100,
    };
  }
}

/**
 * Compute final delivery rank, comedic Chinese title, and Ghost PK outcome.
 */
export function computeRunResult(
  track: TrackData,
  timeMs: number,
  cargoLeft: number,
  cargoTotal: number,
  ghostTimeMs?: number,
  isNewBest = false
): RunResult {
  let grade: RankGrade;
  let title: string;

  if (cargoLeft === cargoTotal && timeMs <= track.goldTimeMs) {
    grade = 'SSS';
    title = '传说秋名豚神';
  } else if (
    (cargoLeft >= cargoTotal - 1 && timeMs <= track.silverTimeMs) ||
    (cargoLeft === cargoTotal && timeMs <= track.bronzeTimeMs)
  ) {
    grade = 'S';
    title = '王牌极速骑手';
  } else if (cargoLeft >= Math.ceil(cargoTotal * 0.6)) {
    grade = 'A';
    title = '稳健派送大师';
  } else if (cargoLeft >= 1) {
    grade = 'B';
    title = '洒了一半勉强好评';
  } else {
    grade = 'C';
    title = '寂寞飙车党（货呢？！）';
  }

  const result: RunResult = {
    trackId: track.id,
    trackName: track.name,
    timeMs,
    cargoLeft,
    cargoTotal,
    grade,
    title,
    isNewBest,
  };

  if (ghostTimeMs !== undefined) {
    result.ghostTimeMs = ghostTimeMs;
    result.beatGhost = timeMs < ghostTimeMs;
  }

  return result;
}
