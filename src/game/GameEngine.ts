import * as THREE from 'three';
import { DEFAULT_CARGO, FIXED_DT, VOID_Y } from '../constants';
import type {
  BestRecord,
  BuiltTrackVisuals,
  CartRig,
  ChallengePayload,
  EditorUIState,
  GameMode,
  GhostRecording,
  HUDState,
  InputState,
  RankGrade,
  RunResult,
  TileType,
  TrackData,
  UICallbacks,
} from '../types';
import {
  VFXSystem,
  buildTrackScene,
  createCargoMesh,
  createCartRig,
  createEnvironment,
  createGhostRig,
  createTilePreviewMesh,
} from '../art';
import {
  CargoSystem,
  GhostPlayer,
  GhostRecorder,
  VehiclePhysics,
  computeRunResult,
} from '../physics';
import {
  OFFICIAL_TRACKS,
  TrackEditor,
  decodeChallenge,
  encodeChallenge,
  getStartPose,
} from '../levels';
import { SoundEngine } from '../audio';
import { UIManager } from '../ui';

const STORAGE_BEST_RECORDS = 'capycart_best_records_v1';
const STORAGE_BEST_GHOSTS = 'capycart_best_ghosts_v1';
const COUNTDOWN_BEAT_SEC = 0.45;
const GRADE_SCORE: Record<RankGrade, number> = {
  SSS: 5,
  S: 4,
  A: 3,
  B: 2,
  C: 1,
};

export class GameEngine {
  private readonly canvasContainer: HTMLElement;
  private readonly uiContainer: HTMLElement;

  private readonly renderer: THREE.WebGLRenderer;
  private readonly scene: THREE.Scene;
  private readonly camera: THREE.PerspectiveCamera;
  private readonly sunLight: THREE.DirectionalLight;
  private readonly sunOffset = new THREE.Vector3(44, 72, 38);

  private readonly environment: { update(dt: number, time: number): void };
  private readonly vfx: VFXSystem;
  private readonly cartRig: CartRig;
  private readonly ghostRig: {
    root: THREE.Group;
    setVisible(v: boolean): void;
    setPose(x: number, y: number, z: number, yaw: number): void;
  };

  private readonly vehiclePhysics: VehiclePhysics;
  private readonly cargoSystem: CargoSystem;
  private readonly ghostRecorder: GhostRecorder;
  private readonly ghostPlayer: GhostPlayer;
  private readonly sound: SoundEngine;
  private readonly trackEditor: TrackEditor;
  private readonly ui: UIManager;

  private mode: GameMode = 'menu';
  private running = false;
  private rafId = 0;
  private lastPerfTime = 0;
  private accumulator = 0;
  private ambientTime = 0;

  // Track & Race state
  private currentTrack: TrackData = OFFICIAL_TRACKS[0];
  private currentTrackVisuals: BuiltTrackVisuals | null = null;
  private activeChallenge: ChallengePayload | null = null;
  private activeGhost: GhostRecording | null = null;
  private activeGhostTimeMs: number | undefined = undefined;
  private editorDraftTrack: TrackData | undefined = undefined;

  private raceTime = 0;
  private countdownRemaining = 0;
  private lastCountdownStep = -1;
  private goBannerTimer = 0;
  private finishCelebrationTime = 0;

  // Ghost live delta tracking
  private smoothedGhostDeltaMs: number | null = null;
  private ghostDeltaRefreshTimer = 0;
  private latestCargoStress = 0;

  // Results & Share state
  private bestRecords: Record<string, BestRecord> = {};
  private bestGhosts: Record<string, GhostRecording> = {};
  private lastRunResult: RunResult | null = null;
  private lastRecordedGhost: GhostRecording | undefined = undefined;
  private lastChallengePayload: ChallengePayload | null = null;

  // Camera state
  private readonly camPos = new THREE.Vector3(0, 8, 14);
  private readonly camLookAt = new THREE.Vector3(0, 1.5, 0);
  private camFov = 62;
  private camShake = 0;

  // Input state
  private readonly keysDown = new Set<string>();
  private jumpQueued = false;

  // Scratch vectors to avoid per-frame allocations
  private readonly tmpVecA = new THREE.Vector3();
  private readonly tmpVecB = new THREE.Vector3();

  constructor(canvasContainer: HTMLElement, uiContainer: HTMLElement) {
    this.canvasContainer = canvasContainer;
    this.uiContainer = uiContainer;

    // 1. Crisp WebGLRenderer
    this.renderer = new THREE.WebGLRenderer({
      antialias: true,
      powerPreference: 'high-performance',
    });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.setSize(window.innerWidth, window.innerHeight);
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.06;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.canvasContainer.appendChild(this.renderer.domElement);

    // 2. Sunny bright Toy-Box Scene & Lighting
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x6dd5ff);
    this.scene.fog = new THREE.Fog(0x8ce2ff, 150, 460);

    this.camera = new THREE.PerspectiveCamera(
      this.camFov,
      window.innerWidth / Math.max(1, window.innerHeight),
      0.25,
      900
    );

    const hemiLight = new THREE.HemisphereLight(0xfff9eb, 0x5cc4ff, 0.96);
    hemiLight.position.set(0, 80, 0);
    this.scene.add(hemiLight);

    this.sunLight = new THREE.DirectionalLight(0xfff3d4, 1.55);
    this.sunLight.position.copy(this.sunOffset);
    this.sunLight.castShadow = true;
    this.sunLight.shadow.mapSize.set(2048, 2048);
    this.sunLight.shadow.camera.near = 4;
    this.sunLight.shadow.camera.far = 220;
    const shadowExtent = 74;
    this.sunLight.shadow.camera.left = -shadowExtent;
    this.sunLight.shadow.camera.right = shadowExtent;
    this.sunLight.shadow.camera.top = shadowExtent;
    this.sunLight.shadow.camera.bottom = -shadowExtent;
    this.sunLight.shadow.bias = -0.0005;
    this.sunLight.shadow.normalBias = 0.024;
    this.scene.add(this.sunLight);
    this.scene.add(this.sunLight.target);

    const rimLight = new THREE.DirectionalLight(0x8be8ff, 0.42);
    rimLight.position.set(-36, 30, -32);
    this.scene.add(rimLight);

    // 3. 3D Art & VFX
    this.environment = createEnvironment(this.scene);
    this.vfx = new VFXSystem(this.scene);
    this.cartRig = createCartRig();
    this.scene.add(this.cartRig.root);

    this.ghostRig = createGhostRig();
    this.ghostRig.setVisible(false);
    this.scene.add(this.ghostRig.root);

    // 4. Physics, Cargo, Ghost, Audio
    this.vehiclePhysics = new VehiclePhysics();
    this.cargoSystem = new CargoSystem(this.scene, createCargoMesh);
    this.ghostRecorder = new GhostRecorder();
    this.ghostPlayer = new GhostPlayer();
    this.sound = new SoundEngine();

    // 5. UI & 3D Track Editor
    const callbacks: UICallbacks = {
      onSelectTrack: (track, challenge) => {
        this.sound.unlock();
        this.startRace(track, { challenge, isValidation: false, quickRestart: false });
      },
      onOpenEditor: () => {
        this.sound.unlock();
        this.enterEditor();
      },
      onImportChallenge: (raw) => {
        this.sound.unlock();
        this.importChallenge(raw);
      },
      onRestart: () => {
        this.sound.unlock();
        this.instantRestart();
      },
      onBackToMenu: () => {
        this.sound.unlock();
        this.enterMenu();
      },
      onNextTrack: () => {
        this.sound.unlock();
        this.startNextTrack();
      },
      onToggleMute: () => {
        this.sound.unlock();
        const nextMuted = !this.sound.isMuted();
        this.sound.setMuted(nextMuted);
        this.ui.updateAudioButtons(this.sound.isMuted(), !this.sound.isBgmEnabled());
      },
      onToggleBgm: () => {
        this.sound.unlock();
        const nextBgm = !this.sound.isBgmEnabled();
        this.sound.setBgmEnabled(nextBgm);
        this.ui.updateAudioButtons(this.sound.isMuted(), !this.sound.isBgmEnabled());
      },
      onShareRun: () => {
        this.openShareForLastRun();
      },
      onEditorSelectTile: (t: TileType) => {
        this.trackEditor.setSelectedType(t);
      },
      onEditorRotate: (dir) => {
        this.trackEditor.rotateSelected(dir);
      },
      onEditorElevation: (delta) => {
        this.trackEditor.changeElevation(delta);
      },
      onEditorUndo: () => {
        this.trackEditor.undo();
      },
      onEditorClear: () => {
        this.trackEditor.clear();
      },
      onEditorTestAndPublish: () => {
        this.sound.unlock();
        this.startEditorValidation();
      },
      onEditorBackToEdit: () => {
        this.sound.unlock();
        this.enterEditor(this.editorDraftTrack);
      },
    };

    this.ui = new UIManager(this.uiContainer, callbacks);
    this.trackEditor = new TrackEditor(
      this.scene,
      this.camera,
      this.renderer.domElement,
      createTilePreviewMesh,
      buildTrackScene,
      (editorState: EditorUIState) => {
        this.ui.updateEditorUI(editorState);
      }
    );

    this.loadSavedData();
    this.ui.refreshTrackList(this.getMenuTracks(), this.bestRecords);
    this.ui.updateAudioButtons(this.sound.isMuted(), !this.sound.isBgmEnabled());

    this.bindGlobalEvents();
  }

  public start(): void {
    if (this.running) return;
    this.running = true;

    // Auto-load URL `#c=...` challenge if present on startup
    const hash = window.location.hash;
    if (hash && (hash.includes('c=') || hash.includes('CAPY-'))) {
      const challenge = decodeChallenge(hash);
      if (challenge) {
        this.startRace(challenge.track, {
          challenge,
          isValidation: false,
          quickRestart: false,
        });
        this.ui.showToast(
          `🎯 已载入挑战赛道：《${challenge.track.name}》！冲刺击败残影吧！`,
          'success'
        );
      } else {
        this.enterMenu();
        this.ui.showToast('⚠️ 挑战链接解析失败，已返回主菜单', 'warning');
      }
    } else {
      this.enterMenu();
    }

    this.lastPerfTime = performance.now();
    const tick = (now: number) => {
      if (!this.running) return;
      this.rafId = requestAnimationFrame(tick);

      const rawDt = (now - this.lastPerfTime) / 1000;
      this.lastPerfTime = now;
      const dt = Math.min(Math.max(rawDt, 0.0005), 0.1);

      this.updateFrame(dt);
      this.renderer.render(this.scene, this.camera);
    };
    this.rafId = requestAnimationFrame(tick);
  }

  // ==========================================
  // Mode Transitions
  // ==========================================

  private enterMenu(): void {
    this.trackEditor.exit();
    this.mode = 'menu';
    this.activeChallenge = null;
    this.activeGhost = null;
    this.ghostRig.setVisible(false);
    this.cartRig.root.visible = true;
    this.silenceKartEngine();

    // Showcase Track 1 in the live 3D background
    const showcaseTrack = OFFICIAL_TRACKS[0];
    this.setTrackVisuals(showcaseTrack);
    const startPose = getStartPose(showcaseTrack);
    this.vehiclePhysics.reset(startPose, startPose.yaw);
    this.cargoSystem.reset(startPose, startPose.yaw, DEFAULT_CARGO);
    this.syncCartTransform(startPose.x, startPose.y, startPose.z, startPose.yaw, 0);
    this.vfx.clear();

    this.ui.refreshTrackList(this.getMenuTracks(), this.bestRecords);
    this.ui.setMode('menu');
  }

  private enterEditor(initialTrack?: TrackData): void {
    this.disposeCurrentTrackVisuals();
    this.vfx.clear();
    this.cargoSystem.dispose();
    this.cartRig.root.visible = false;
    this.ghostRig.setVisible(false);
    this.silenceKartEngine();

    this.mode = 'editor';
    this.ui.setMode('editor');
    this.resetCameraFov(60);
    this.trackEditor.enter(initialTrack ?? this.editorDraftTrack);
  }

  private startEditorValidation(): void {
    const check = this.trackEditor.validateStructure();
    if (!check.ok) {
      this.ui.showToast(check.error || '请先放置至少 1 个起点、1 个终点且不少于 3 块积木！', 'warning');
      return;
    }
    this.editorDraftTrack = this.trackEditor.getTrack();
    this.trackEditor.exit();
    this.ui.showToast('🧪 试跑开始！成功冲过终点即可生成分享挑战链接！', 'info');
    this.startRace(this.editorDraftTrack, {
      isValidation: true,
      quickRestart: false,
    });
  }

  private importChallenge(raw: string): void {
    const challenge = decodeChallenge(raw);
    if (!challenge) {
      this.ui.showToast('❌ 无法识别该挑战链接或口令，请检查是否完整复制！', 'error');
      return;
    }
    try {
      const code = encodeChallenge(challenge);
      const token = code.startsWith('CAPY-') ? code.slice(5) : code;
      window.history.replaceState(null, '', `#c=${token}`);
    } catch {
      // Ignore history errors in restricted contexts
    }
    this.ui.showToast(
      `🔥 成功导入《${challenge.track.name}》！目标成绩 ${(challenge.authorTimeMs / 1000).toFixed(2)}s`,
      'success'
    );
    this.startRace(challenge.track, {
      challenge,
      isValidation: false,
      quickRestart: false,
    });
  }

  private startNextTrack(): void {
    const idx = OFFICIAL_TRACKS.findIndex((t) => t.id === this.currentTrack.id);
    const nextTrack =
      idx >= 0
        ? OFFICIAL_TRACKS[(idx + 1) % OFFICIAL_TRACKS.length]
        : OFFICIAL_TRACKS[0];
    this.startRace(nextTrack, { isValidation: false, quickRestart: false });
  }

  public instantRestart(): void {
    if (this.mode !== 'playing' && this.mode !== 'editor_validate' && this.mode !== 'finished') {
      return;
    }
    const isValidation =
      this.mode === 'editor_validate' ||
      (this.mode === 'finished' && this.editorDraftTrack?.id === this.currentTrack.id && !this.activeChallenge);
    this.startRace(this.currentTrack, {
      challenge: this.activeChallenge ?? undefined,
      isValidation,
      quickRestart: true,
    });
  }

  private startRace(
    track: TrackData,
    opts: {
      challenge?: ChallengePayload;
      isValidation?: boolean;
      quickRestart?: boolean;
    }
  ): void {
    this.trackEditor.exit();

    const isValidation = Boolean(opts.isValidation);
    const quickRestart = Boolean(opts.quickRestart);

    this.mode = isValidation ? 'editor_validate' : 'playing';
    this.activeChallenge = opts.challenge ?? null;

    // Keep existing track meshes on 0.1s quick restart of same track!
    if (!this.currentTrackVisuals || this.currentTrack !== track) {
      this.setTrackVisuals(track);
    }

    const startPose = getStartPose(track);
    this.cartRig.root.visible = true;
    this.vehiclePhysics.reset(startPose, startPose.yaw);
    this.cargoSystem.reset(startPose, startPose.yaw, DEFAULT_CARGO);
    this.syncCartTransform(startPose.x, startPose.y, startPose.z, startPose.yaw, 0);
    this.vfx.clear();

    // Reset deterministic race simulation clock
    this.raceTime = 0;
    this.accumulator = 0;
    this.jumpQueued = false;
    this.camShake = 0;
    this.smoothedGhostDeltaMs = 0;
    this.ghostDeltaRefreshTimer = 0;
    this.latestCargoStress = 0;
    this.currentTrackVisuals?.update(0);

    // Setup Ghost Recorder & Ghost Player
    this.ghostRecorder.reset();
    this.ghostRecorder.record(0, startPose);

    if (isValidation) {
      this.activeGhost = null;
      this.activeGhostTimeMs = undefined;
    } else if (this.activeChallenge?.ghost && this.activeChallenge.ghost.frames.length >= 4) {
      this.activeGhost = this.activeChallenge.ghost;
      this.activeGhostTimeMs = this.activeChallenge.authorTimeMs;
    } else if (this.bestGhosts[track.id] && this.bestGhosts[track.id].frames.length >= 4) {
      this.activeGhost = this.bestGhosts[track.id];
      this.activeGhostTimeMs = this.bestRecords[track.id]?.timeMs;
    } else {
      this.activeGhost = null;
      this.activeGhostTimeMs = this.activeChallenge?.authorTimeMs;
    }

    if (this.activeGhost) {
      this.ghostPlayer.load(this.activeGhost);
      const gPose = this.ghostPlayer.sample(0);
      if (gPose) {
        this.ghostRig.setPose(gPose.x, gPose.y, gPose.z, gPose.yaw);
      } else {
        this.ghostRig.setPose(startPose.x, startPose.y, startPose.z, startPose.yaw);
      }
      this.ghostRig.setVisible(true);
    } else {
      this.ghostPlayer.clear();
      this.ghostRig.setVisible(false);
    }

    // Position chase camera cleanly behind start pose on fresh load
    const fwdX = -Math.sin(startPose.yaw);
    const fwdZ = -Math.cos(startPose.yaw);
    if (!quickRestart) {
      this.camPos.set(
        startPose.x - fwdX * 11.5 + fwdZ * 2.4,
        startPose.y + 5.6,
        startPose.z - fwdZ * 11.5 - fwdX * 2.4
      );
    } else {
      this.camPos.set(
        startPose.x - fwdX * 9.2,
        startPose.y + 4.6,
        startPose.z - fwdZ * 9.2
      );
    }
    this.camLookAt.set(
      startPose.x + fwdX * 3.5,
      startPose.y + 1.5,
      startPose.z + fwdZ * 3.5
    );
    this.camera.position.copy(this.camPos);
    this.camera.lookAt(this.camLookAt);
    this.updateSunShadowTarget(startPose.x, startPose.y, startPose.z);

    // Countdown setup: 0.45s per beat on normal start, instant GO on R quick-restart!
    if (quickRestart) {
      this.countdownRemaining = 0;
      this.lastCountdownStep = 0;
      this.goBannerTimer = 0.48;
      this.sound.playCountdown(true);
    } else {
      this.countdownRemaining = COUNTDOWN_BEAT_SEC * 3;
      this.lastCountdownStep = 3;
      this.goBannerTimer = 0;
      this.sound.playCountdown(false);
    }

    this.ui.setMode(this.mode);
    this.ensureGhostPillVisibleState(Boolean(this.activeGhost));
    this.pushHUDState();
  }

  // ==========================================
  // Main Frame Loop
  // ==========================================

  private updateFrame(dt: number): void {
    this.ambientTime += dt;
    this.environment.update(dt, this.ambientTime);

    if (this.mode === 'editor') {
      this.trackEditor.update(dt, this.ambientTime);
      this.updateSunShadowTarget(this.camera.position.x * 0.3, 0, this.camera.position.z * 0.3);
      return;
    }

    if (this.mode === 'menu') {
      this.currentTrackVisuals?.update(this.ambientTime);
      this.updateMenuShowcaseCamera(dt);
      this.cartRig.updateVisuals(
        {
          speed: 0,
          steer: Math.sin(this.ambientTime * 1.2) * 0.2,
          nitro: 1,
          drifting: false,
          boosting: false,
          grounded: true,
          pitch: 0,
          roll: 0,
          wobbleStress: 0,
        },
        dt
      );
      return;
    }

    if (this.mode === 'finished') {
      this.finishCelebrationTime += dt;
      this.currentTrackVisuals?.update(this.raceTime + this.finishCelebrationTime * 0.4);
      this.vfx.update(dt);
      this.updateFinishCamera(dt);
      return;
    }

    // Mode is 'playing' or 'editor_validate'
    if (this.countdownRemaining > 0) {
      this.countdownRemaining = Math.max(0, this.countdownRemaining - dt);
      if (this.countdownRemaining > 0) {
        const beat = Math.ceil(this.countdownRemaining / COUNTDOWN_BEAT_SEC);
        if (beat !== this.lastCountdownStep && beat >= 1 && beat <= 3) {
          this.lastCountdownStep = beat;
          this.sound.playCountdown(false);
        }
      } else {
        this.lastCountdownStep = 0;
        this.goBannerTimer = 0.55;
        this.sound.playCountdown(true);
      }

      // Idle rev animation during countdown
      const vState = this.vehiclePhysics.getState();
      this.currentTrackVisuals?.update(0);
      this.cartRig.updateVisuals(
        {
          speed: 0,
          steer: this.readMergedInput().steer,
          nitro: this.normalizeNitro(vState.nitro),
          drifting: false,
          boosting: false,
          grounded: true,
          pitch: 0,
          roll: 0,
          wobbleStress: 0,
        },
        dt
      );
      this.sound.updateEngine(0.05, false, false, true);
      this.updateChaseCamera(dt, vState, 0);
      this.vfx.update(dt);
      this.pushHUDState();
      return;
    }

    if (this.goBannerTimer > 0) {
      this.goBannerTimer = Math.max(0, this.goBannerTimer - dt);
    }

    // Fixed-timestep simulation
    this.accumulator = Math.min(this.accumulator + dt, FIXED_DT * 5);
    let currentInput = this.readMergedInput();

    while (this.accumulator >= FIXED_DT) {
      this.accumulator -= FIXED_DT;
      this.raceTime += FIXED_DT;

      const stepInput: InputState = {
        ...currentInput,
        jump: currentInput.jump || this.jumpQueued,
      };
      this.jumpQueued = false;

      const stepRes = this.vehiclePhysics.step(
        FIXED_DT,
        stepInput,
        this.currentTrack,
        this.raceTime
      );
      const vState = stepRes.state;

      const cargoRes = this.cargoSystem.step(
        FIXED_DT,
        vState,
        stepRes.impactForce,
        this.raceTime
      );
      this.latestCargoStress = cargoRes.maxStress;

      this.ghostRecorder.record(this.raceTime, vState);

      // Audio & VFX triggers
      if (stepRes.jumped) {
        this.sound.playJump();
      }
      if (stepRes.hitBoostPad) {
        this.sound.playBoostPad();
        this.addCameraShake(0.24);
        this.emitCartBoostVfx(vState);
      }
      if (stepRes.hitBouncePad) {
        this.sound.playBounce();
        this.addCameraShake(0.32);
      }
      if (stepRes.hitHazard) {
        this.sound.playHit();
        this.addCameraShake(0.55);
      } else if (stepRes.impactForce > 7) {
        this.addCameraShake(Math.min(0.42, stepRes.impactForce * 0.028));
      }

      if (cargoRes.poppedPositions.length > 0) {
        for (const p of cargoRes.poppedPositions) {
          this.sound.playCargoPop();
          this.vfx.emitCargoPop(this.tmpVecA.set(p.x, p.y, p.z));
        }
        this.addCameraShake(0.34);
      }

      if (vState.boosting) {
        this.emitCartBoostVfx(vState);
      }
      if (vState.drifting && vState.grounded && Math.abs(vState.speed) > 9) {
        const rearX = vState.x + Math.sin(vState.yaw) * 1.1;
        const rearZ = vState.z + Math.cos(vState.yaw) * 1.1;
        this.vfx.emitDriftSparks(
          this.tmpVecA.set(rearX, vState.y + 0.15, rearZ),
          Math.min(1, Math.abs(vState.speed) / 30)
        );
      }

      // Check void fall -> instant quick restart!
      if (vState.fellOut || vState.y < VOID_Y) {
        this.sound.playHit();
        this.ui.showToast('💦 豚豚飞出跑道啦！已 0.1s 闪电重开 ⚡', 'warning');
        this.instantRestart();
        return;
      }

      // Check finish line!
      if (stepRes.crossedFinish || vState.finished) {
        this.syncCartTransform(vState.x, vState.y, vState.z, vState.yaw, 0);
        this.handleFinishRun();
        return;
      }

      currentInput = this.readMergedInput();
    }

    // Visual sync after physics ticks
    const vState = this.vehiclePhysics.getState();
    this.currentTrackVisuals?.update(this.raceTime);
    this.syncCartTransform(vState.x, vState.y, vState.z, vState.yaw, 0);
    this.cartRig.updateVisuals(
      {
        speed: vState.speed,
        steer: currentInput.steer,
        nitro: this.normalizeNitro(vState.nitro),
        drifting: vState.drifting,
        boosting: vState.boosting,
        grounded: vState.grounded,
        pitch: vState.pitch,
        roll: vState.roll,
        wobbleStress: Math.max(this.latestCargoStress, this.cargoSystem.getMaxStress()),
      },
      dt
    );

    // Ghost playback & live delta
    if (this.activeGhost) {
      const gPose = this.ghostPlayer.sample(this.raceTime);
      if (gPose) {
        this.ghostRig.setVisible(true);
        this.ghostRig.setPose(gPose.x, gPose.y, gPose.z, gPose.yaw);
      }
      this.ghostDeltaRefreshTimer -= dt;
      if (this.ghostDeltaRefreshTimer <= 0) {
        this.ghostDeltaRefreshTimer = 0.1;
        this.updateLiveGhostDelta(vState.x, vState.y, vState.z);
      }
    }

    const speedRatio = Math.abs(vState.speed) / 34;
    this.sound.updateEngine(speedRatio, vState.drifting, vState.boosting, vState.grounded);
    this.updateChaseCamera(dt, vState, currentInput.steer);
    this.updateSunShadowTarget(vState.x, vState.y, vState.z);
    this.vfx.update(dt);
    this.pushHUDState();
  }

  // ==========================================
  // Finish & Viral Challenge Sharing
  // ==========================================

  private handleFinishRun(): void {
    const wasValidation = this.mode === 'editor_validate';
    const timeMs = Math.max(10, Math.round(this.raceTime * 1000));
    const cargoLeft = this.cargoSystem.getRemainingCount();
    const cargoTotal = this.cargoSystem.getTotalCount();

    const finalState = this.vehiclePhysics.getState();
    this.ghostRecorder.recordFinal(finalState);
    const recordedGhost = this.ghostRecorder.getRecording();
    this.lastRecordedGhost = recordedGhost;

    const computed = computeRunResult(
      this.currentTrack,
      timeMs,
      cargoLeft,
      cargoTotal,
      this.activeGhostTimeMs
    );

    const isNewBest = this.checkAndSaveBestRecord(
      this.currentTrack.id,
      timeMs,
      cargoLeft,
      computed.grade,
      recordedGhost
    );

    const result: RunResult = {
      ...computed,
      isNewBest,
    };
    this.lastRunResult = result;

    this.lastChallengePayload = {
      track: this.currentTrack,
      authorName: wasValidation ? '乐高造图豚师' : '秋名山豚神',
      authorTimeMs: timeMs,
      authorCargo: cargoLeft,
      ghost: recordedGhost,
    };

    // Celebratory effects!
    this.silenceKartEngine();
    this.sound.playFinish(result.grade);
    this.vfx.emitConfetti(
      this.tmpVecA.set(finalState.x, finalState.y + 2.4, finalState.z)
    );
    this.finishCelebrationTime = 0;
    this.mode = 'finished';

    this.ui.refreshTrackList(this.getMenuTracks(), this.bestRecords);
    this.ui.showFinishModal(result);

    // Editor test-to-publish flow: auto-open share modal with author's Ghost!
    if (wasValidation) {
      this.openShareForLastRun();
      this.ui.showToast('🎉 自证通关成功！挑战链接（含你的残影）已生成！', 'success');
    }
  }

  private openShareForLastRun(): void {
    if (!this.lastChallengePayload) {
      this.ui.showToast('请先完成一次冲线以生成含残影的挑战链接！', 'warning');
      return;
    }

    const code = encodeChallenge(this.lastChallengePayload);
    const token = code.startsWith('CAPY-') ? code.slice(5) : code;
    const baseUrl = window.location.href.split('#')[0];
    const shareUrl = `${baseUrl}#c=${token}`;

    try {
      window.history.replaceState(null, '', `#c=${token}`);
    } catch {
      // Ignore history restrictions
    }

    this.ui.showShareModal(shareUrl, code);
  }

  // ==========================================
  // Camera Systems
  // ==========================================

  private updateChaseCamera(
    dt: number,
    vState: {
      x: number;
      y: number;
      z: number;
      vx: number;
      vz: number;
      yaw: number;
      speed: number;
      boosting: boolean;
      drifting: boolean;
    },
    steer: number
  ): void {
    const fwdX = -Math.sin(vState.yaw);
    const fwdZ = -Math.cos(vState.yaw);

    // Blend heading slightly toward horizontal velocity for silky drift framing
    const horizSpeed = Math.hypot(vState.vx, vState.vz);
    let dirX = fwdX;
    let dirZ = fwdZ;
    if (horizSpeed > 4) {
      const velDirX = vState.vx / horizSpeed;
      const velDirZ = vState.vz / horizSpeed;
      dirX = fwdX * 0.72 + velDirX * 0.28;
      dirZ = fwdZ * 0.72 + velDirZ * 0.28;
      const len = Math.hypot(dirX, dirZ) || 1;
      dirX /= len;
      dirZ /= len;
    }

    const boostPullback = vState.boosting ? 1.4 : 0;
    const speedPullback = Math.min(1.6, Math.abs(vState.speed) * 0.035);
    const dist = 8.8 + boostPullback + speedPullback;
    const height = 4.45 + (vState.boosting ? 0.25 : 0);

    const desiredPos = this.tmpVecA.set(
      vState.x - dirX * dist,
      vState.y + height,
      vState.z - dirZ * dist
    );
    const desiredLook = this.tmpVecB.set(
      vState.x + fwdX * 4.4,
      vState.y + 1.55,
      vState.z + fwdZ * 4.4
    );

    const posAlpha = 1 - Math.exp(-10.5 * dt);
    const lookAlpha = 1 - Math.exp(-14.0 * dt);
    this.camPos.lerp(desiredPos, posAlpha);
    this.camLookAt.lerp(desiredLook, lookAlpha);

    // Impact camera shake
    let shakeX = 0;
    let shakeY = 0;
    if (this.camShake > 0.001) {
      const mag = this.camShake * this.camShake * 0.65;
      shakeX = Math.sin(this.ambientTime * 53.0) * mag;
      shakeY = Math.cos(this.ambientTime * 67.0) * mag;
      this.camShake = Math.max(0, this.camShake - dt * 2.4);
    }

    this.camera.position.set(
      this.camPos.x + shakeX,
      this.camPos.y + shakeY,
      this.camPos.z
    );
    this.camera.lookAt(this.camLookAt);

    // Subtle arcade banking on high-speed turn/drift
    if (Math.abs(vState.speed) > 8) {
      const bank = -steer * (vState.drifting ? 0.035 : 0.018);
      this.camera.rotateZ(bank);
    }

    // Dynamic FOV boost
    const targetFov =
      62 +
      Math.min(8, Math.abs(vState.speed) * 0.2) +
      (vState.boosting ? 8.5 : 0);
    this.camFov += (targetFov - this.camFov) * (1 - Math.exp(-8 * dt));
    if (Math.abs(this.camera.fov - this.camFov) > 0.04) {
      this.camera.fov = this.camFov;
      this.camera.updateProjectionMatrix();
    }
  }

  private updateMenuShowcaseCamera(dt: number): void {
    const startPose = getStartPose(this.currentTrack);
    const angle = startPose.yaw + 0.55 + Math.sin(this.ambientTime * 0.35) * 0.65;
    const radius = 9.2;
    const targetPos = this.tmpVecA.set(
      startPose.x + Math.sin(angle) * radius,
      startPose.y + 4.1 + Math.sin(this.ambientTime * 0.7) * 0.35,
      startPose.z + Math.cos(angle) * radius
    );
    const lookTarget = this.tmpVecB.set(startPose.x, startPose.y + 1.5, startPose.z - 1.5);

    this.camPos.lerp(targetPos, 1 - Math.exp(-4 * dt));
    this.camLookAt.lerp(lookTarget, 1 - Math.exp(-6 * dt));
    this.camera.position.copy(this.camPos);
    this.camera.lookAt(this.camLookAt);
    this.resetCameraFov(58);
    this.updateSunShadowTarget(startPose.x, startPose.y, startPose.z);
  }

  private updateFinishCamera(dt: number): void {
    const vState = this.vehiclePhysics.getState();
    const orbitAngle = vState.yaw + Math.PI * 0.72 + this.finishCelebrationTime * 0.55;
    const radius = 7.6;
    const desiredPos = this.tmpVecA.set(
      vState.x + Math.sin(orbitAngle) * radius,
      vState.y + 3.4,
      vState.z + Math.cos(orbitAngle) * radius
    );
    const desiredLook = this.tmpVecB.set(vState.x, vState.y + 1.4, vState.z);

    this.camPos.lerp(desiredPos, 1 - Math.exp(-5 * dt));
    this.camLookAt.lerp(desiredLook, 1 - Math.exp(-8 * dt));
    this.camera.position.copy(this.camPos);
    this.camera.lookAt(this.camLookAt);
    this.resetCameraFov(60);
  }

  private resetCameraFov(fov: number): void {
    this.camFov = fov;
    if (Math.abs(this.camera.fov - fov) > 0.05) {
      this.camera.fov = fov;
      this.camera.updateProjectionMatrix();
    }
  }

  private addCameraShake(amount: number): void {
    this.camShake = Math.min(1.0, Math.max(this.camShake, amount));
  }

  private updateSunShadowTarget(x: number, y: number, z: number): void {
    // Snap shadow camera center to 2-unit increments to eliminate shadow texel shimmering
    const sx = Math.round(x * 0.5) * 2;
    const sy = Math.round(y * 0.5) * 2;
    const sz = Math.round(z * 0.5) * 2;
    this.sunLight.target.position.set(sx, sy, sz);
    this.sunLight.position.set(
      sx + this.sunOffset.x,
      sy + this.sunOffset.y,
      sz + this.sunOffset.z
    );
    this.sunLight.target.updateMatrixWorld();
  }

  // ==========================================
  // HUD, Ghost Delta & Input Merging
  // ==========================================

  private pushHUDState(): void {
    const vState = this.vehiclePhysics.getState();
    const speedKmh = Math.abs(vState.speed) * 3.6;

    let countdownText = '';
    if (this.countdownRemaining > 0) {
      const step = Math.ceil(this.countdownRemaining / COUNTDOWN_BEAT_SEC);
      countdownText = String(Math.max(1, Math.min(3, step)));
    } else if (this.goBannerTimer > 0) {
      countdownText = 'GO!';
    }

    const hud: HUDState = {
      speedKmh,
      nitro: this.normalizeNitro(vState.nitro),
      cargoLeft: this.cargoSystem.getRemainingCount(),
      cargoTotal: this.cargoSystem.getTotalCount(),
      cargoItems: this.cargoSystem.getCargoItemsStatus(),
      wobbleStress: Math.max(this.latestCargoStress, this.cargoSystem.getMaxStress()),
      timeMs: Math.round(this.raceTime * 1000),
      countdownText,
      ghostDeltaMs: this.activeGhost ? (this.smoothedGhostDeltaMs ?? 0) : null,
      trackName: this.currentTrack.name,
      isEditorValidation: this.mode === 'editor_validate',
      hasGhost: Boolean(this.activeGhost),
    };

    this.ui.updateHUD(hud);
  }

  private updateLiveGhostDelta(px: number, py: number, pz: number): void {
    if (!this.activeGhost || this.activeGhost.frames.length < 4) {
      this.smoothedGhostDeltaMs = null;
      return;
    }

    const hz = this.activeGhost.hz || 10;
    const frames = this.activeGhost.frames;
    const totalSamples = Math.floor(frames.length / 4);

    // Search window around current race time (+/- 8 seconds) so crossing tracks don't false-match
    const centerIdx = Math.round(this.raceTime * hz);
    const windowRadius = Math.max(25, Math.round(8 * hz));
    const minIdx = Math.max(0, centerIdx - windowRadius);
    const maxIdx = Math.min(totalSamples - 1, centerIdx + windowRadius);

    let bestDistSq = Infinity;
    let bestIdx = -1;

    for (let i = minIdx; i <= maxIdx; i++) {
      const base = i * 4;
      const gx = frames[base] * 0.1;
      const gy = frames[base + 1] * 0.1;
      const gz = frames[base + 2] * 0.1;
      const dx = px - gx;
      const dy = (py - gy) * 1.5;
      const dz = pz - gz;
      const dSq = dx * dx + dy * dy + dz * dz;
      if (dSq < bestDistSq) {
        bestDistSq = dSq;
        bestIdx = i;
      }
    }

    if (bestIdx >= 0 && bestDistSq < 28 * 28) {
      const ghostTimeSec = bestIdx / hz;
      const rawDeltaMs = (this.raceTime - ghostTimeSec) * 1000;
      if (this.smoothedGhostDeltaMs === null) {
        this.smoothedGhostDeltaMs = Math.round(rawDeltaMs);
      } else {
        this.smoothedGhostDeltaMs = Math.round(
          this.smoothedGhostDeltaMs * 0.65 + rawDeltaMs * 0.35
        );
      }
    }
  }

  private ensureGhostPillVisibleState(hasGhost: boolean): void {
    const pill = document.getElementById('ghost-delta-pill');
    if (pill) {
      pill.style.display = hasGhost ? '' : 'none';
    }
  }

  private readMergedInput(): InputState {
    let kbThrottle = 0;
    let kbBrake = 0;
    let kbSteer = 0;

    if (this.keysDown.has('KeyW') || this.keysDown.has('ArrowUp')) kbThrottle = 1;
    if (this.keysDown.has('KeyS') || this.keysDown.has('ArrowDown')) kbBrake = 1;
    if (this.keysDown.has('KeyA') || this.keysDown.has('ArrowLeft')) kbSteer -= 1;
    if (this.keysDown.has('KeyD') || this.keysDown.has('ArrowRight')) kbSteer += 1;

    const kbBoost =
      this.keysDown.has('ShiftLeft') ||
      this.keysDown.has('ShiftRight') ||
      this.keysDown.has('KeyK');
    const kbJump = this.keysDown.has('Space') || this.keysDown.has('KeyJ');
    const kbDrift =
      this.keysDown.has('ControlLeft') ||
      this.keysDown.has('ControlRight') ||
      this.keysDown.has('KeyC');

    // Merge mobile controls ONLY when virtual touch HUD is visible or actively touched
    const mobileEl = document.getElementById('mobile-controls');
    const mobileVisible = Boolean(mobileEl && mobileEl.classList.contains('visible'));
    const mobile = this.ui.getMobileInput();
    const mobileTouched = Boolean(
      (mobile.steer && Math.abs(mobile.steer) > 0.01) || mobile.boost || mobile.jump
    );

    if (mobileVisible || mobileTouched) {
      const mThrottle = mobileVisible && kbBrake === 0 ? (mobile.throttle ?? 1) : 0;
      return {
        throttle: Math.max(kbThrottle, mThrottle),
        brake: Math.max(kbBrake, mobile.brake ?? 0),
        steer: Math.abs(kbSteer) > 0.01 ? kbSteer : (mobile.steer ?? 0),
        boost: kbBoost || Boolean(mobile.boost),
        jump: kbJump || Boolean(mobile.jump),
        drift: kbDrift || Boolean(mobile.drift),
      };
    }

    return {
      throttle: kbThrottle,
      brake: kbBrake,
      steer: kbSteer,
      boost: kbBoost,
      jump: kbJump,
      drift: kbDrift,
    };
  }

  // ==========================================
  // Scene Helpers & Persistence
  // ==========================================

  private setTrackVisuals(track: TrackData): void {
    this.disposeCurrentTrackVisuals();
    this.currentTrack = track;
    this.currentTrackVisuals = buildTrackScene(track);
    this.scene.add(this.currentTrackVisuals.group);
  }

  private disposeCurrentTrackVisuals(): void {
    if (!this.currentTrackVisuals) return;
    this.scene.remove(this.currentTrackVisuals.group);
    this.currentTrackVisuals.dispose();
    this.currentTrackVisuals = null;
  }

  private syncCartTransform(
    x: number,
    y: number,
    z: number,
    yaw: number,
    rollOffset: number
  ): void {
    this.cartRig.root.position.set(x, y, z);
    this.cartRig.root.rotation.set(0, yaw, rollOffset);
  }

  private emitCartBoostVfx(vState: { x: number; y: number; z: number; yaw: number }): void {
    const backX = Math.sin(vState.yaw);
    const backZ = Math.cos(vState.yaw);
    this.tmpVecA.set(vState.x + backX * 1.35, vState.y + 0.72, vState.z + backZ * 1.35);
    this.tmpVecB.set(backX, 0.08, backZ).normalize();
    this.vfx.emitBoost(this.tmpVecA, this.tmpVecB);
  }

  private normalizeNitro(rawNitro: number): number {
    if (rawNitro > 1.001) {
      return Math.max(0, Math.min(1, rawNitro / 100));
    }
    return Math.max(0, Math.min(1, rawNitro));
  }

  private silenceKartEngine(): void {
    // Temporarily mute engine synth nodes cleanly while keeping BGM/SFX intact
    const wasMuted = this.sound.isMuted();
    if (!wasMuted) {
      this.sound.setMuted(true);
      this.sound.updateEngine(0, false, false, false);
      this.sound.setMuted(false);
    } else {
      this.sound.updateEngine(0, false, false, false);
    }
  }

  private getMenuTracks(): TrackData[] {
    if (this.editorDraftTrack && this.editorDraftTrack.tiles.length >= 3) {
      return [...OFFICIAL_TRACKS, this.editorDraftTrack];
    }
    return OFFICIAL_TRACKS;
  }

  private loadSavedData(): void {
    try {
      const rawBest = localStorage.getItem(STORAGE_BEST_RECORDS);
      if (rawBest) {
        const parsed = JSON.parse(rawBest) as Record<string, BestRecord>;
        if (parsed && typeof parsed === 'object') {
          this.bestRecords = parsed;
        }
      }
    } catch {
      this.bestRecords = {};
    }

    try {
      const rawGhosts = localStorage.getItem(STORAGE_BEST_GHOSTS);
      if (rawGhosts) {
        const parsed = JSON.parse(rawGhosts) as Record<string, GhostRecording>;
        if (parsed && typeof parsed === 'object') {
          this.bestGhosts = parsed;
        }
      }
    } catch {
      this.bestGhosts = {};
    }
  }

  private checkAndSaveBestRecord(
    trackId: string,
    timeMs: number,
    cargoLeft: number,
    grade: RankGrade,
    ghost?: GhostRecording
  ): boolean {
    const prev = this.bestRecords[trackId];
    const isBetter =
      !prev ||
      GRADE_SCORE[grade] > GRADE_SCORE[prev.grade] ||
      (GRADE_SCORE[grade] === GRADE_SCORE[prev.grade] && timeMs < prev.timeMs);

    if (!isBetter) return false;

    this.bestRecords[trackId] = { timeMs, cargoLeft, grade };
    try {
      localStorage.setItem(STORAGE_BEST_RECORDS, JSON.stringify(this.bestRecords));
    } catch {
      // Ignore storage quota errors
    }

    if (ghost && ghost.frames.length >= 4) {
      this.bestGhosts[trackId] = ghost;
      try {
        localStorage.setItem(STORAGE_BEST_GHOSTS, JSON.stringify(this.bestGhosts));
      } catch {
        // Ignore storage quota errors
      }
    }

    return true;
  }

  private bindGlobalEvents(): void {
    window.addEventListener('resize', () => {
      const w = Math.max(1, window.innerWidth);
      const h = Math.max(1, window.innerHeight);
      this.camera.aspect = w / h;
      this.camera.updateProjectionMatrix();
      this.renderer.setSize(w, h);
    });

    window.addEventListener('blur', () => {
      this.keysDown.clear();
      this.jumpQueued = false;
    });

    window.addEventListener('hashchange', () => {
      const hash = window.location.hash;
      if (!hash || (!hash.includes('c=') && !hash.includes('CAPY-'))) return;
      const challenge = decodeChallenge(hash);
      if (challenge && challenge.track.id !== this.activeChallenge?.track.id) {
        this.startRace(challenge.track, {
          challenge,
          isValidation: false,
          quickRestart: false,
        });
        this.ui.showToast(`🎯 已切换至挑战赛道：《${challenge.track.name}》`, 'info');
      }
    });

    window.addEventListener('keydown', (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.isContentEditable)
      ) {
        return;
      }

      this.keysDown.add(e.code);

      if (
        (e.code === 'Space' || e.code === 'ArrowUp' || e.code === 'ArrowDown') &&
        (this.mode === 'playing' || this.mode === 'editor_validate')
      ) {
        e.preventDefault();
      }

      if ((e.code === 'Space' || e.code === 'KeyJ') && !e.repeat) {
        if (this.mode === 'playing' || this.mode === 'editor_validate') {
          this.jumpQueued = true;
        }
      }

      // 0.1s Instant Quick Restart on R!
      if (e.code === 'KeyR' && !e.repeat) {
        if (
          this.mode === 'playing' ||
          this.mode === 'editor_validate' ||
          this.mode === 'finished'
        ) {
          e.preventDefault();
          this.sound.unlock();
          this.instantRestart();
        }
      }

      if (e.code === 'Escape' && !e.repeat) {
        if (this.mode === 'editor_validate') {
          this.enterEditor(this.editorDraftTrack);
        } else if (this.mode === 'playing') {
          this.enterMenu();
        }
      }
    });

    window.addEventListener('keyup', (e: KeyboardEvent) => {
      this.keysDown.delete(e.code);
    });
  }
}
