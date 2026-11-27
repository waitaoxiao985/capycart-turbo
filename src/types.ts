import type * as THREE from 'three';

export type TileType =
  | 'start'
  | 'finish'
  | 'straight'
  | 'curveL'
  | 'curveR'
  | 'ramp'
  | 'boost'
  | 'hammer'
  | 'bounce'
  | 'roller';

export type CargoKind = 'pizza' | 'boba' | 'watermelon' | 'goldbox';

export type RankGrade = 'SSS' | 'S' | 'A' | 'B' | 'C';

export type GameMode = 'menu' | 'playing' | 'finished' | 'editor' | 'editor_validate';

export interface TilePlacement {
  gx: number;
  gy: number;
  gz: number;
  type: TileType;
  rot: 0 | 1 | 2 | 3;
}

export interface TrackData {
  id: string;
  name: string;
  subtitle?: string;
  tiles: TilePlacement[];
  goldTimeMs: number;
  silverTimeMs: number;
  bronzeTimeMs: number;
  isCustom?: boolean;
}

export interface InputState {
  throttle: number;
  brake: number;
  steer: number;
  boost: boolean;
  jump: boolean;
  drift: boolean;
}

export interface VehicleState {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  yaw: number;
  pitch: number;
  roll: number;
  speed: number;
  nitro: number;
  grounded: boolean;
  drifting: boolean;
  boosting: boolean;
  airTime: number;
  finished: boolean;
  fellOut: boolean;
}

export interface VehicleVisualState {
  speed: number;
  steer: number;
  nitro: number;
  drifting: boolean;
  boosting: boolean;
  grounded: boolean;
  pitch: number;
  roll: number;
  wobbleStress: number;
}

export interface VehicleStepResult {
  state: VehicleState;
  impactForce: number;
  hitBoostPad: boolean;
  hitBouncePad: boolean;
  hitHazard: boolean;
  jumped: boolean;
  crossedFinish: boolean;
}

export interface CargoStepResult {
  remaining: number;
  total: number;
  maxStress: number;
  poppedPositions: Array<{ x: number; y: number; z: number }>;
}

export interface GhostPose {
  x: number;
  y: number;
  z: number;
  yaw: number;
}

export interface GhostRecording {
  hz: number;
  frames: number[];
}

export interface ChallengePayload {
  track: TrackData;
  authorName: string;
  authorTimeMs: number;
  authorCargo: number;
  ghost?: GhostRecording;
}

export interface RunResult {
  trackId: string;
  trackName: string;
  timeMs: number;
  cargoLeft: number;
  cargoTotal: number;
  grade: RankGrade;
  title: string;
  ghostTimeMs?: number;
  beatGhost?: boolean;
  isNewBest: boolean;
}

export interface BestRecord {
  timeMs: number;
  cargoLeft: number;
  grade: RankGrade;
}

export interface HUDState {
  speedKmh: number;
  nitro: number;
  cargoLeft: number;
  cargoTotal: number;
  cargoItems: Array<{ kind: CargoKind; intact: boolean }>;
  wobbleStress: number;
  timeMs: number;
  countdownText: string;
  ghostDeltaMs: number | null;
  trackName: string;
  isEditorValidation: boolean;
  hasGhost: boolean;
}

export interface EditorUIState {
  selectedType: TileType;
  rot: 0 | 1 | 2 | 3;
  elevation: number;
  tileCount: number;
  validationMsg: string | null;
}

export interface CartRig {
  root: THREE.Group;
  bodyTiltGroup: THREE.Group;
  wheels: THREE.Object3D[];
  flames: THREE.Mesh[];
  capybaraHead: THREE.Object3D;
  updateVisuals(state: VehicleVisualState, dt: number): void;
}

export interface BuiltTrackVisuals {
  group: THREE.Group;
  update(time: number): void;
  dispose(): void;
}

export interface UICallbacks {
  onSelectTrack(track: TrackData, challenge?: ChallengePayload): void;
  onOpenEditor(): void;
  onImportChallenge(raw: string): void;
  onRestart(): void;
  onBackToMenu(): void;
  onNextTrack(): void;
  onToggleMute(): void;
  onToggleBgm(): void;
  onShareRun(): void;
  onEditorSelectTile(t: TileType): void;
  onEditorRotate(dir: 1 | -1): void;
  onEditorElevation(delta: 1 | -1): void;
  onEditorUndo(): void;
  onEditorClear(): void;
  onEditorTestAndPublish(): void;
  onEditorBackToEdit(): void;
}
