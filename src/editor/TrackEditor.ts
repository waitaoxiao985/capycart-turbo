import * as THREE from 'three';
import { ELEVATION_STEP, TILE_SIZE } from '../constants';
import type {
  BuiltTrackVisuals,
  EditorUIState,
  TilePlacement,
  TileType,
  TrackData,
} from '../types';

const GRID_CELLS = 26;
const MAX_COORD = 40;
const MIN_ELEVATION = 0;
const MAX_ELEVATION = 5;
const QUICK_TILE_KEYS: readonly TileType[] = [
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

export class TrackEditor {
  private readonly scene: THREE.Scene;
  private readonly camera: THREE.PerspectiveCamera;
  private readonly domElement: HTMLElement;
  private readonly createTilePreviewMesh: (t: TileType) => THREE.Group;
  private readonly buildTrackScene: (track: TrackData) => BuiltTrackVisuals;
  private readonly onStateChange: (state: EditorUIState) => void;

  private active = false;
  private initializedOnce = false;
  private trackId = 'custom-track';
  private trackName = '我的乐高赛道';
  private tiles: TilePlacement[] = [];
  private undoStack: TilePlacement[][] = [];

  private selectedType: TileType = 'straight';
  private rot: 0 | 1 | 2 | 3 = 0;
  private elevation = 0;
  private validationMsg: string | null = null;

  private hoverGx = 0;
  private hoverGz = 0;
  private hasHover = false;

  private readonly editorGroup = new THREE.Group();
  private gridHelper: THREE.GridHelper | null = null;
  private hoverOutline: THREE.LineLoop | null = null;
  private previewContainer = new THREE.Group();
  private previewMesh: THREE.Group | null = null;
  private previewType: TileType | null = null;
  private trackVisuals: BuiltTrackVisuals | null = null;

  // Orbit & pan camera state
  private readonly orbitTarget = new THREE.Vector3(0, 0, -12);
  private orbitYaw = 0.55;
  private orbitPitch = 0.78;
  private orbitDist = 58;

  // Pointer & keyboard input tracking
  private readonly raycaster = new THREE.Raycaster();
  private readonly groundPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
  private readonly keysDown = new Set<string>();
  private dragButton = -1;
  private dragMoved = false;
  private downX = 0;
  private downY = 0;
  private lastX = 0;
  private lastY = 0;

  constructor(
    scene: THREE.Scene,
    camera: THREE.PerspectiveCamera,
    domElement: HTMLElement,
    createTilePreviewMesh: (t: TileType) => THREE.Group,
    buildTrackScene: (track: TrackData) => BuiltTrackVisuals,
    onStateChange: (state: EditorUIState) => void
  ) {
    this.scene = scene;
    this.camera = camera;
    this.domElement = domElement;
    this.createTilePreviewMesh = createTilePreviewMesh;
    this.buildTrackScene = buildTrackScene;
    this.onStateChange = onStateChange;

    this.editorGroup.name = 'track-editor-root';
    this.editorGroup.add(this.previewContainer);
    this.buildGridAndCursor();
  }

  enter(initialTrack?: TrackData): void {
    if (initialTrack) {
      this.trackId = initialTrack.id || `custom-${Date.now().toString(36)}`;
      this.trackName = initialTrack.name || '我的乐高赛道';
      this.tiles = initialTrack.tiles.map((t) => ({ ...t }));
      this.undoStack = [];
      this.initializedOnce = true;
    } else if (!this.initializedOnce) {
      this.trackId = `custom-${Date.now().toString(36)}`;
      this.trackName = '我的乐高赛道';
      this.tiles = [{ gx: 0, gy: 0, gz: 0, type: 'start', rot: 0 }];
      this.undoStack = [];
      this.initializedOnce = true;
    }

    this.validationMsg = null;
    if (!this.active) {
      this.active = true;
      this.scene.add(this.editorGroup);
      this.bindEvents();
    }

    this.focusCameraOnTrack();
    this.syncGridElevation();
    this.ensurePreviewMesh();
    this.rebuildTrackVisuals();
    this.updateCameraTransform();
    this.emitState();
  }

  exit(): void {
    if (!this.active) return;
    this.active = false;
    this.keysDown.clear();
    this.dragButton = -1;
    this.unbindEvents();
    this.disposeTrackVisuals();
    this.scene.remove(this.editorGroup);
  }

  setSelectedType(t: TileType): void {
    this.selectedType = t;
    this.validationMsg = null;
    this.ensurePreviewMesh();
    this.emitState();
  }

  rotateSelected(dir: 1 | -1): void {
    this.rot = ((this.rot + (dir === 1 ? 1 : 3)) % 4) as 0 | 1 | 2 | 3;
    this.updatePreviewTransform(0);
    this.emitState();
  }

  changeElevation(delta: 1 | -1): void {
    const next = Math.max(MIN_ELEVATION, Math.min(MAX_ELEVATION, this.elevation + delta));
    if (next === this.elevation) return;
    this.elevation = next;
    this.orbitTarget.y = this.elevation * ELEVATION_STEP;
    this.syncGridElevation();
    this.updatePreviewTransform(0);
    this.emitState();
  }

  undo(): void {
    const prev = this.undoStack.pop();
    if (!prev) return;
    this.tiles = prev;
    this.validationMsg = null;
    this.rebuildTrackVisuals();
    this.emitState();
  }

  clear(): void {
    if (this.tiles.length === 0) return;
    this.pushUndo();
    this.tiles = [];
    this.validationMsg = null;
    this.rebuildTrackVisuals();
    this.emitState();
  }

  getTrack(): TrackData {
    const count = Math.max(1, this.tiles.length);
    const goldTimeMs = Math.max(8000, count * 1400);
    return {
      id: this.trackId,
      name: this.trackName,
      subtitle: '玩家自制 3D 乐高赛道',
      tiles: this.tiles.map((t) => ({ ...t })),
      goldTimeMs,
      silverTimeMs: Math.round(goldTimeMs * 1.35),
      bronzeTimeMs: Math.round(goldTimeMs * 1.85),
      isCustom: true,
    };
  }

  validateStructure(): { ok: boolean; error?: string } {
    let error: string | undefined;
    if (this.tiles.length < 3) {
      error = '至少需要放置 3 块赛道组件才能试跑哦！';
    } else if (!this.tiles.some((t) => t.type === 'start')) {
      error = '缺少【起点】组件，请先放置一个起点！';
    } else if (!this.tiles.some((t) => t.type === 'finish')) {
      error = '缺少【终点】组件，请先放置一个终点！';
    }

    this.validationMsg = error ?? null;
    this.emitState();
    return error ? { ok: false, error } : { ok: true };
  }

  update(dt: number, time: number): void {
    if (!this.active) return;

    // Keyboard WASD / Arrow camera pan relative to camera horizontal facing
    let forwardInput = 0;
    let rightInput = 0;
    if (this.keysDown.has('KeyW') || this.keysDown.has('ArrowUp')) forwardInput += 1;
    if (this.keysDown.has('KeyS') || this.keysDown.has('ArrowDown')) forwardInput -= 1;
    if (this.keysDown.has('KeyD') || this.keysDown.has('ArrowRight')) rightInput += 1;
    if (this.keysDown.has('KeyA') || this.keysDown.has('ArrowLeft')) rightInput -= 1;

    if (forwardInput !== 0 || rightInput !== 0) {
      const panSpeed = Math.max(24, this.orbitDist * 0.65) * Math.min(dt, 0.05);
      const fwdX = -Math.sin(this.orbitYaw);
      const fwdZ = -Math.cos(this.orbitYaw);
      const rgtX = Math.cos(this.orbitYaw);
      const rgtZ = -Math.sin(this.orbitYaw);

      this.orbitTarget.x += (fwdX * forwardInput + rgtX * rightInput) * panSpeed;
      this.orbitTarget.z += (fwdZ * forwardInput + rgtZ * rightInput) * panSpeed;
      this.clampOrbitTarget();
      this.syncGridSnapToTarget();
    }

    this.updateCameraTransform();
    this.updatePreviewTransform(time);
    this.trackVisuals?.update(time);
  }

  private buildGridAndCursor(): void {
    const size = GRID_CELLS * TILE_SIZE;
    this.gridHelper = new THREE.GridHelper(size, GRID_CELLS, 0x38bdf8, 0x94a3b8);
    const mats = Array.isArray(this.gridHelper.material)
      ? this.gridHelper.material
      : [this.gridHelper.material];
    for (const mat of mats) {
      mat.transparent = true;
      mat.opacity = 0.45;
      mat.depthWrite = false;
    }
    this.editorGroup.add(this.gridHelper);

    const half = TILE_SIZE * 0.5;
    const pts = [
      new THREE.Vector3(-half, 0, -half),
      new THREE.Vector3(half, 0, -half),
      new THREE.Vector3(half, 0, half),
      new THREE.Vector3(-half, 0, half),
    ];
    const geo = new THREE.BufferGeometry().setFromPoints(pts);
    const lineMat = new THREE.LineBasicMaterial({ color: 0xfacc15 });
    this.hoverOutline = new THREE.LineLoop(geo, lineMat);
    this.hoverOutline.visible = false;
    this.editorGroup.add(this.hoverOutline);
  }

  private syncGridElevation(): void {
    const y = this.elevation * ELEVATION_STEP;
    this.groundPlane.constant = -y;
    if (this.gridHelper) {
      this.gridHelper.position.y = y + 0.03;
      this.syncGridSnapToTarget();
    }
    if (this.hoverOutline) {
      this.hoverOutline.position.y = y + 0.06;
    }
  }

  private syncGridSnapToTarget(): void {
    if (!this.gridHelper) return;
    // Shift by TILE_SIZE/2 so grid lines fall cleanly on tile edges (±6, ±18, ...)
    const snapX = Math.round(this.orbitTarget.x / TILE_SIZE) * TILE_SIZE + TILE_SIZE * 0.5;
    const snapZ = Math.round(this.orbitTarget.z / TILE_SIZE) * TILE_SIZE + TILE_SIZE * 0.5;
    this.gridHelper.position.x = snapX;
    this.gridHelper.position.z = snapZ;
  }

  private ensurePreviewMesh(): void {
    if (this.previewType === this.selectedType && this.previewMesh) return;
    if (this.previewMesh) {
      this.previewContainer.remove(this.previewMesh);
      this.disposeObject3D(this.previewMesh);
      this.previewMesh = null;
    }
    this.previewType = this.selectedType;
    this.previewMesh = this.createTilePreviewMesh(this.selectedType);
    this.previewContainer.add(this.previewMesh);
    this.updatePreviewTransform(0);
  }

  private updatePreviewTransform(time: number): void {
    const y = this.elevation * ELEVATION_STEP;
    const wx = this.hoverGx * TILE_SIZE;
    const wz = this.hoverGz * TILE_SIZE;

    this.previewContainer.visible = this.hasHover;
    this.previewContainer.position.set(wx, y + 0.08 + Math.sin(time * 4) * 0.08, wz);
    this.previewContainer.rotation.y = -this.rot * (Math.PI / 2);

    if (this.hoverOutline) {
      this.hoverOutline.visible = this.hasHover;
      this.hoverOutline.position.set(wx, y + 0.06, wz);
    }
  }

  private focusCameraOnTrack(): void {
    if (this.tiles.length === 0) {
      this.orbitTarget.set(0, this.elevation * ELEVATION_STEP, 0);
      return;
    }
    let sumX = 0;
    let sumZ = 0;
    for (const t of this.tiles) {
      sumX += t.gx * TILE_SIZE;
      sumZ += t.gz * TILE_SIZE;
    }
    this.orbitTarget.set(
      sumX / this.tiles.length,
      this.elevation * ELEVATION_STEP,
      sumZ / this.tiles.length
    );
  }

  private clampOrbitTarget(): void {
    const limit = MAX_COORD * TILE_SIZE;
    this.orbitTarget.x = Math.max(-limit, Math.min(limit, this.orbitTarget.x));
    this.orbitTarget.z = Math.max(-limit, Math.min(limit, this.orbitTarget.z));
  }

  private updateCameraTransform(): void {
    const cosPitch = Math.cos(this.orbitPitch);
    const camX = this.orbitTarget.x + Math.sin(this.orbitYaw) * cosPitch * this.orbitDist;
    const camY = this.orbitTarget.y + Math.sin(this.orbitPitch) * this.orbitDist;
    const camZ = this.orbitTarget.z + Math.cos(this.orbitYaw) * cosPitch * this.orbitDist;

    this.camera.position.set(camX, camY, camZ);
    this.camera.lookAt(this.orbitTarget);
  }

  private pushUndo(): void {
    this.undoStack.push(this.tiles.map((t) => ({ ...t })));
    if (this.undoStack.length > 60) {
      this.undoStack.shift();
    }
  }

  private placeTileAtHover(): void {
    this.pushUndo();

    // Enforce single 'start' tile by removing any previous start tile
    if (this.selectedType === 'start') {
      this.tiles = this.tiles.filter((t) => t.type !== 'start');
    }

    const existingIdx = this.tiles.findIndex(
      (t) => t.gx === this.hoverGx && t.gy === this.elevation && t.gz === this.hoverGz
    );
    const placed: TilePlacement = {
      gx: this.hoverGx,
      gy: this.elevation,
      gz: this.hoverGz,
      type: this.selectedType,
      rot: this.rot,
    };

    if (existingIdx >= 0) {
      this.tiles[existingIdx] = placed;
    } else {
      this.tiles.push(placed);
    }

    this.validationMsg = null;
    this.rebuildTrackVisuals();
    this.emitState();
  }

  private deleteTileAtHover(): void {
    const idx = this.tiles.findIndex(
      (t) => t.gx === this.hoverGx && t.gy === this.elevation && t.gz === this.hoverGz
    );
    if (idx < 0) return;

    this.pushUndo();
    this.tiles.splice(idx, 1);
    this.validationMsg = null;
    this.rebuildTrackVisuals();
    this.emitState();
  }

  private rebuildTrackVisuals(): void {
    this.disposeTrackVisuals();
    if (this.tiles.length === 0) return;
    this.trackVisuals = this.buildTrackScene(this.getTrack());
    this.editorGroup.add(this.trackVisuals.group);
  }

  private disposeTrackVisuals(): void {
    if (!this.trackVisuals) return;
    this.editorGroup.remove(this.trackVisuals.group);
    this.trackVisuals.dispose();
    this.trackVisuals = null;
  }

  private disposeObject3D(obj: THREE.Object3D): void {
    obj.traverse((child) => {
      if ((child as THREE.Mesh).isMesh) {
        const mesh = child as THREE.Mesh;
        mesh.geometry?.dispose();
        if (Array.isArray(mesh.material)) {
          mesh.material.forEach((m) => m.dispose());
        } else {
          mesh.material?.dispose();
        }
      }
    });
  }

  private updateHoverFromPointer(clientX: number, clientY: number): void {
    const rect = this.domElement.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;

    const ndc = new THREE.Vector2(
      ((clientX - rect.left) / rect.width) * 2 - 1,
      -((clientY - rect.top) / rect.height) * 2 + 1
    );
    this.raycaster.setFromCamera(ndc, this.camera);
    const hit = new THREE.Vector3();
    if (this.raycaster.ray.intersectPlane(this.groundPlane, hit)) {
      const gx = Math.round(hit.x / TILE_SIZE);
      const gz = Math.round(hit.z / TILE_SIZE);
      this.hoverGx = Math.max(-MAX_COORD, Math.min(MAX_COORD, gx));
      this.hoverGz = Math.max(-MAX_COORD, Math.min(MAX_COORD, gz));
      this.hasHover = true;
    } else {
      this.hasHover = false;
    }
  }

  private emitState(): void {
    this.onStateChange({
      selectedType: this.selectedType,
      rot: this.rot,
      elevation: this.elevation,
      tileCount: this.tiles.length,
      validationMsg: this.validationMsg,
    });
  }

  private readonly onPointerDown = (e: PointerEvent): void => {
    if (!this.active) return;
    this.dragButton = e.button;
    this.dragMoved = false;
    this.downX = e.clientX;
    this.downY = e.clientY;
    this.lastX = e.clientX;
    this.lastY = e.clientY;
    this.updateHoverFromPointer(e.clientX, e.clientY);
  };

  private readonly onPointerMove = (e: PointerEvent): void => {
    if (!this.active) return;
    const dx = e.clientX - this.lastX;
    const dy = e.clientY - this.lastY;
    this.lastX = e.clientX;
    this.lastY = e.clientY;

    if (this.dragButton !== -1) {
      if (Math.hypot(e.clientX - this.downX, e.clientY - this.downY) > 5) {
        this.dragMoved = true;
      }

      if (this.dragMoved && (this.dragButton === 2 || (this.dragButton === 0 && e.altKey))) {
        // Right-drag (or Alt+left-drag) orbits camera
        this.orbitYaw -= dx * 0.007;
        this.orbitPitch = Math.max(0.24, Math.min(1.42, this.orbitPitch + dy * 0.006));
        this.updateCameraTransform();
        return;
      }

      if (this.dragMoved && this.dragButton === 1) {
        // Middle-drag pans camera horizontally
        const panScale = this.orbitDist * 0.0018;
        const fwdX = -Math.sin(this.orbitYaw);
        const fwdZ = -Math.cos(this.orbitYaw);
        const rgtX = Math.cos(this.orbitYaw);
        const rgtZ = -Math.sin(this.orbitYaw);

        this.orbitTarget.x += (-rgtX * dx + fwdX * dy) * panScale;
        this.orbitTarget.z += (-rgtZ * dx + fwdZ * dy) * panScale;
        this.clampOrbitTarget();
        this.syncGridSnapToTarget();
        this.updateCameraTransform();
        return;
      }
    }

    this.updateHoverFromPointer(e.clientX, e.clientY);
  };

  private readonly onPointerUp = (e: PointerEvent): void => {
    if (!this.active) return;
    const wasClick = !this.dragMoved && e.button === this.dragButton;
    const button = this.dragButton;
    this.dragButton = -1;

    if (!wasClick) return;
    this.updateHoverFromPointer(e.clientX, e.clientY);
    if (!this.hasHover) return;

    if (button === 2 || (button === 0 && e.shiftKey)) {
      this.deleteTileAtHover();
    } else if (button === 0 && !e.altKey) {
      this.placeTileAtHover();
    }
  };

  private readonly onWheel = (e: WheelEvent): void => {
    if (!this.active) return;
    e.preventDefault();
    const factor = e.deltaY > 0 ? 1.1 : 0.91;
    this.orbitDist = Math.max(16, Math.min(160, this.orbitDist * factor));
    this.updateCameraTransform();
  };

  private readonly onContextMenu = (e: MouseEvent): void => {
    if (!this.active) return;
    e.preventDefault();
  };

  private readonly onKeyDown = (e: KeyboardEvent): void => {
    if (!this.active) return;
    const target = e.target as HTMLElement | null;
    if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA')) {
      return;
    }

    this.keysDown.add(e.code);

    if (e.code === 'KeyQ') {
      this.rotateSelected(-1);
    } else if (e.code === 'KeyE') {
      this.rotateSelected(1);
    } else if (e.code === 'BracketLeft' || e.code === 'PageDown') {
      e.preventDefault();
      this.changeElevation(-1);
    } else if (e.code === 'BracketRight' || e.code === 'PageUp') {
      e.preventDefault();
      this.changeElevation(1);
    } else if (e.code === 'KeyZ' && (!e.shiftKey || e.ctrlKey || e.metaKey)) {
      e.preventDefault();
      this.undo();
    } else if ((e.code === 'Delete' || e.code === 'Backspace') && this.hasHover) {
      e.preventDefault();
      this.deleteTileAtHover();
    } else if (e.code.startsWith('Digit')) {
      const n = Number(e.code.slice(5));
      const idx = n === 0 ? 9 : n - 1;
      if (idx >= 0 && idx < QUICK_TILE_KEYS.length) {
        this.setSelectedType(QUICK_TILE_KEYS[idx]);
      }
    }
  };

  private readonly onKeyUp = (e: KeyboardEvent): void => {
    this.keysDown.delete(e.code);
  };

  private bindEvents(): void {
    this.domElement.addEventListener('pointerdown', this.onPointerDown);
    window.addEventListener('pointermove', this.onPointerMove);
    window.addEventListener('pointerup', this.onPointerUp);
    this.domElement.addEventListener('wheel', this.onWheel, { passive: false });
    this.domElement.addEventListener('contextmenu', this.onContextMenu);
    window.addEventListener('keydown', this.onKeyDown);
    window.addEventListener('keyup', this.onKeyUp);
  }

  private unbindEvents(): void {
    this.domElement.removeEventListener('pointerdown', this.onPointerDown);
    window.removeEventListener('pointermove', this.onPointerMove);
    window.removeEventListener('pointerup', this.onPointerUp);
    this.domElement.removeEventListener('wheel', this.onWheel);
    this.domElement.removeEventListener('contextmenu', this.onContextMenu);
    window.removeEventListener('keydown', this.onKeyDown);
    window.removeEventListener('keyup', this.onKeyUp);
  }
}
