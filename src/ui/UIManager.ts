import type {
  GameMode,
  HUDState,
  EditorUIState,
  TrackData,
  BestRecord,
  RunResult,
  UICallbacks,
  InputState,
  CargoKind,
  TileType,
} from '../types';
import './styles.css';

const CARGO_ICONS: Record<CargoKind, string> = {
  pizza: '🍕',
  boba: '🧋',
  watermelon: '🍉',
  goldbox: '🎁',
};

const PALETTE_TILES: Array<{ type: TileType; icon: string; label: string }> = [
  { type: 'start', icon: '🏁', label: '起点' },
  { type: 'finish', icon: '🎯', label: '终点' },
  { type: 'straight', icon: '🛣️', label: '直道' },
  { type: 'curveL', icon: '↩️', label: '左弯' },
  { type: 'curveR', icon: '↪️', label: '右弯' },
  { type: 'ramp', icon: '📐', label: '斜坡' },
  { type: 'boost', icon: '⚡', label: '加速带' },
  { type: 'hammer', icon: '🔨', label: '大摆锤' },
  { type: 'bounce', icon: '🟢', label: '弹簧垫' },
  { type: 'roller', icon: '🌀', label: '滚筒' },
];

export class UIManager {
  private container: HTMLElement;
  private callbacks: UICallbacks;

  // Screens
  private screenMenu!: HTMLElement;
  private screenHud!: HTMLElement;
  private screenFinished!: HTMLElement;
  private screenEditor!: HTMLElement;

  // Modals & Overlays
  private shareModalOverlay!: HTMLElement;
  private challengeModalOverlay!: HTMLElement;
  private toastContainer!: HTMLElement;

  // Menu Elements
  private trackGrid!: HTMLElement;
  private audioBtnMenuMute!: HTMLButtonElement;
  private audioBtnMenuBgm!: HTMLButtonElement;

  // HUD Elements
  private hudTrackName!: HTMLElement;
  private hudTimerDigits!: HTMLElement;
  private ghostDeltaPill!: HTMLElement;
  private cargoSlotsRow!: HTMLElement;
  private cargoTitleCount!: HTMLElement;
  private wobbleBarWrap!: HTMLElement;
  private wobbleFill!: HTMLElement;
  private wobbleStatusText!: HTMLElement;
  private speedValue!: HTMLElement;
  private nitroFill!: HTMLElement;
  private countdownEl!: HTMLElement;
  private editorValidateBanner!: HTMLElement;
  private audioBtnHudMute!: HTMLButtonElement;
  private audioBtnHudBgm!: HTMLButtonElement;

  // Editor Elements
  private editorTileCount!: HTMLElement;
  private editorWarningPill!: HTMLElement;
  private paletteButtons: Map<TileType, HTMLButtonElement> = new Map();
  private rotBtn!: HTMLButtonElement;
  private elevLabel!: HTMLElement;

  // Finished Elements
  private finishGradeStamp!: HTMLElement;
  private finishTitle!: HTMLElement;
  private finishTimeVal!: HTMLElement;
  private finishCargoVal!: HTMLElement;
  private finishGhostVal!: HTMLElement;
  private finishNextBtn!: HTMLButtonElement;

  // Mobile Controls
  private mobileControlsEl!: HTMLElement;
  private touchState: Partial<InputState> = {
    steer: 0,
    throttle: 1,
    brake: 0,
    boost: false,
    jump: false,
  };
  private touchSteerLeft = false;
  private touchSteerRight = false;
  private mobileControlsVisible = false;

  // Audio State Cache
  private isMuted = false;
  private isBgmMuted = false;

  constructor(container: HTMLElement, callbacks: UICallbacks) {
    this.container = container;
    this.callbacks = callbacks;

    this.buildDOM();
    this.bindEvents();

    // Check touch capability (only auto-enable on genuine coarse-pointer mobile screens to avoid false positives on Windows desktop touch monitors)
    if (
      typeof window !== 'undefined' &&
      window.matchMedia &&
      window.matchMedia('(pointer: coarse)').matches &&
      window.innerWidth <= 960
    ) {
      this.setMobileControlsVisible(true);
    }
  }

  // ==========================================
  // DOM Construction
  // ==========================================
  private buildDOM(): void {
    this.container.innerHTML = '';

    // 1. Main Menu Screen
    this.screenMenu = document.createElement('div');
    this.screenMenu.className = 'ui-screen screen-menu active';
    this.screenMenu.innerHTML = `
      <div class="menu-audio-controls">
        <button class="toy-btn toy-btn-icon toy-btn-sm" id="btn-menu-mute" title="音效开关">🔊</button>
        <button class="toy-btn toy-btn-icon toy-btn-sm" id="btn-menu-bgm" title="音乐开关">🎵</button>
      </div>

      <div class="menu-header">
        <div class="menu-badge">CAPYCART TURBO</div>
        <h1 class="menu-title">🚗 卡皮巴拉火箭车 🚀</h1>
        <div class="menu-tagline">飙最野的车 · 护最脆的奶茶 🧋✨</div>
      </div>

      <div class="menu-top-actions">
        <button class="toy-btn toy-btn-primary toy-btn-lg" id="btn-menu-editor">
          🛠️ 3D 乐高赛道工坊
        </button>
        <button class="toy-btn toy-btn-cyan toy-btn-lg" id="btn-menu-import">
          🔗 粘贴好友挑战链接 / 口令 PK
        </button>
      </div>

      <div class="track-grid-container">
        <div class="track-grid-header">
          <span>🏁 官方锦标赛道 & 自定义挑战</span>
        </div>
        <div class="track-grid" id="menu-track-grid"></div>
      </div>

      <div class="menu-footer-legend">
        <span>🎮 驾驶: <b>W A S D / 方向键</b></span>
        <span>🔥 氮气: <b>Shift</b></span>
        <span>⬆️ 跳跃: <b>空格</b></span>
        <span>⚡ 瞬时重开: <b>R (0.1秒)</b></span>
      </div>
    `;

    // 2. In-Game HUD Screen
    this.screenHud = document.createElement('div');
    this.screenHud.className = 'ui-screen screen-hud';
    this.screenHud.innerHTML = `
      <!-- Top Left -->
      <div class="hud-top-left">
        <div class="hud-track-row">
          <div class="hud-track-pill" id="hud-track-name">🏁 阳光初试</div>
          <button class="toy-btn toy-btn-sm" id="btn-hud-menu">🏠 菜单</button>
          <button class="toy-btn toy-btn-sm toy-btn-primary" id="btn-hud-restart">⚡ 重来 (R)</button>
          <button class="toy-btn toy-btn-icon toy-btn-sm" id="btn-hud-mute">🔊</button>
          <button class="toy-btn toy-btn-icon toy-btn-sm" id="btn-hud-bgm">🎵</button>
        </div>

        <div class="editor-validate-banner" id="editor-validate-banner" style="display: none;">
          <span>🧪 自证通关模式：冲过终点即可生成含你残影的分享链接！</span>
          <button class="toy-btn toy-btn-sm toy-btn-accent" id="btn-hud-back-edit">↩ 返回编辑</button>
        </div>
      </div>

      <!-- Top Center -->
      <div class="hud-top-center">
        <div class="hud-timer-card">
          <span style="font-size: 20px;">⏱️</span>
          <span class="hud-timer-digits" id="hud-timer-digits">00:00.00</span>
        </div>
        <div class="ghost-delta-pill" id="ghost-delta-pill">👻 领先 -0.00s</div>
      </div>

      <!-- Top Right: Cargo & Wobble -->
      <div class="hud-top-right">
        <div class="cargo-panel">
          <div class="cargo-panel-header">
            <span>📦 货物清单</span>
            <span id="cargo-count-text">5 / 5</span>
          </div>
          <div class="cargo-slots-row" id="cargo-slots-row"></div>

          <div class="wobble-bar-wrap" id="wobble-bar-wrap">
            <div class="wobble-bar-label-row">
              <span>⚠️ 晃动危险度</span>
              <span id="wobble-status-text">平稳</span>
            </div>
            <div class="wobble-track">
              <div class="wobble-fill" id="wobble-fill"></div>
            </div>
          </div>
        </div>
      </div>

      <!-- Bottom Right: Speedometer & Nitro -->
      <div class="hud-bottom-right">
        <div class="speedometer-card">
          <span class="speed-value" id="hud-speed-value">0</span>
          <span class="speed-unit">KM/H</span>
        </div>

        <div class="nitro-card">
          <div class="nitro-header">
            <span>🚀 NITRO 火箭氮气</span>
            <span id="nitro-status-text">READY</span>
          </div>
          <div class="nitro-track">
            <div class="nitro-fill" id="nitro-fill"></div>
          </div>
        </div>
      </div>

      <!-- Center Countdown -->
      <div class="hud-countdown" id="hud-countdown">3</div>

      <!-- Mobile Touch Controls -->
      <div class="mobile-controls" id="mobile-controls">
        <div class="mobile-dock-left">
          <button class="mobile-btn" id="m-btn-left">◀</button>
          <button class="mobile-btn" id="m-btn-right">▶</button>
        </div>
        <div class="mobile-dock-right">
          <button class="mobile-btn mobile-btn-jump" id="m-btn-jump">⬆</button>
          <button class="mobile-btn mobile-btn-boost" id="m-btn-boost">🔥</button>
        </div>
      </div>

      <button class="toy-btn toy-btn-sm mobile-toggle-btn" id="btn-toggle-mobile">📱 虚拟按键</button>
    `;

    // 3. Finish Result Modal
    this.screenFinished = document.createElement('div');
    this.screenFinished.className = 'screen-finished';
    this.screenFinished.innerHTML = `
      <div class="finish-card">
        <div class="grade-stamp grade-SSS" id="finish-grade-stamp">SSS</div>
        <h2 class="finish-title" id="finish-title">传说秋名豚神 🏆</h2>

        <div class="finish-stats-box">
          <div class="finish-stat-row">
            <span>⏱️ 最终成绩</span>
            <span class="finish-stat-val" id="finish-time-val">00:15.82</span>
          </div>
          <div class="finish-stat-row">
            <span>📦 货物留存</span>
            <span class="finish-stat-val" id="finish-cargo-val">5 / 5 (100%)</span>
          </div>
          <div class="finish-ghost-result" id="finish-ghost-val">
            🏆 官方金牌挑战成功！
          </div>
        </div>

        <div class="finish-actions">
          <div class="finish-actions-row">
            <button class="toy-btn toy-btn-primary toy-btn-lg" id="btn-finish-restart">⚡ 再来一局 (R)</button>
            <button class="toy-btn toy-btn-mint toy-btn-lg" id="btn-finish-next">➡️ 下一关</button>
          </div>
          <button class="toy-btn toy-btn-cyan toy-btn-lg" id="btn-finish-share">
            🔗 复制挑战链接 (含我的残影)
          </button>
          <button class="toy-btn toy-btn-sm" id="btn-finish-menu">🏠 返回主页</button>
        </div>
      </div>
    `;

    // 4. 3D Lego Track Editor HUD
    this.screenEditor = document.createElement('div');
    this.screenEditor.className = 'ui-screen screen-editor';
    this.screenEditor.innerHTML = `
      <div class="editor-top-bar">
        <div class="editor-title-group">
          <span class="editor-title">🛠️ 3D 乐高赛道工坊</span>
          <span class="editor-tip">左键放置 · 右键删除 · 拖拽旋转视角 · 滚轮缩放 · Q/E旋转</span>
        </div>

        <div class="editor-top-actions">
          <span class="editor-tile-count" id="editor-tile-count">已放置: 0 块</span>
          <button class="toy-btn toy-btn-sm" id="btn-editor-undo">↩ 撤销</button>
          <button class="toy-btn toy-btn-sm toy-btn-accent" id="btn-editor-clear">🗑️ 清空</button>
          <button class="toy-btn toy-btn-primary toy-btn-lg" id="btn-editor-test-publish">
            🚀 试跑自证发布
          </button>
          <button class="toy-btn toy-btn-sm" id="btn-editor-exit">🏠 退出</button>
        </div>
      </div>

      <div class="editor-warning-pill" id="editor-warning-pill" style="display: none;">
        ⚠️ 赛道必须包含起点与终点且连通！
      </div>

      <div class="editor-bottom-palette">
        <div class="palette-tiles-row" id="palette-tiles-row"></div>

        <div class="editor-controls-dock">
          <button class="toy-btn toy-btn-sm" id="btn-editor-rot">🔄 旋转: 0° (Q/E)</button>
          <div style="display: flex; align-items: center; gap: 4px;">
            <span style="font-size: 13px; font-weight: 800;" id="editor-elev-label">Y: 0</span>
            <button class="toy-btn toy-btn-sm toy-btn-icon" id="btn-editor-elev-up">▲</button>
            <button class="toy-btn toy-btn-sm toy-btn-icon" id="btn-editor-elev-down">▼</button>
          </div>
        </div>
      </div>
    `;

    // 5. Modals & Toasts
    this.shareModalOverlay = document.createElement('div');
    this.shareModalOverlay.className = 'modal-overlay';
    this.shareModalOverlay.innerHTML = `
      <div class="modal-card">
        <h3 class="modal-title">🎉 赛道挑战链接生成成功！</h3>
        <div class="modal-input-group">
          <label class="modal-input-label">完整网页挑战链接 (点击复制发给好友):</label>
          <div class="modal-input-row">
            <input type="text" class="modal-input" id="share-input-url" readonly />
            <button class="toy-btn toy-btn-primary" id="btn-copy-url">复制链接</button>
          </div>
        </div>
        <div class="modal-input-group">
          <label class="modal-input-label">赛道精简口令 (可直接在主页输入挑战):</label>
          <div class="modal-input-row">
            <input type="text" class="modal-input" id="share-input-code" readonly />
            <button class="toy-btn toy-btn-mint" id="btn-copy-code">复制口令</button>
          </div>
        </div>
        <div class="modal-tips">
          💡 好友打开链接或在主界面粘贴口令，即可与你的【实时驾驶残影】同台竞速，角逐秋名山豚神！
        </div>
        <button class="toy-btn toy-btn-lg" id="btn-close-share">太棒了，完成！</button>
      </div>
    `;

    this.challengeModalOverlay = document.createElement('div');
    this.challengeModalOverlay.className = 'modal-overlay';
    this.challengeModalOverlay.innerHTML = `
      <div class="modal-card">
        <h3 class="modal-title">🔗 导入好友赛道挑战</h3>
        <div class="modal-input-group">
          <label class="modal-input-label">请粘贴完整的挑战链接 或 CAPY- 开头的口令代码:</label>
          <textarea class="modal-input" id="import-input-raw" rows="3" placeholder="例如: http://...#c=... 或 CAPY-..."></textarea>
        </div>
        <div class="modal-tips">
          💡 包含好友赛道地图与作者最佳通关残影，准备好超越他们了吗？
        </div>
        <div class="finish-actions-row">
          <button class="toy-btn toy-btn-primary toy-btn-lg" id="btn-confirm-import">🚀 立即挑战</button>
          <button class="toy-btn toy-btn-sm" id="btn-cancel-import">取消</button>
        </div>
      </div>
    `;

    this.toastContainer = document.createElement('div');
    this.toastContainer.className = 'toast-container';

    // Mount to container
    this.container.appendChild(this.screenMenu);
    this.container.appendChild(this.screenHud);
    this.container.appendChild(this.screenFinished);
    this.container.appendChild(this.screenEditor);
    this.container.appendChild(this.shareModalOverlay);
    this.container.appendChild(this.challengeModalOverlay);
    this.container.appendChild(this.toastContainer);

    this.cacheElementRefs();
    this.populatePalette();
  }

  private cacheElementRefs(): void {
    // Menu
    this.trackGrid = this.screenMenu.querySelector('#menu-track-grid') as HTMLElement;
    this.audioBtnMenuMute = this.screenMenu.querySelector('#btn-menu-mute') as HTMLButtonElement;
    this.audioBtnMenuBgm = this.screenMenu.querySelector('#btn-menu-bgm') as HTMLButtonElement;

    // HUD
    this.hudTrackName = this.screenHud.querySelector('#hud-track-name') as HTMLElement;
    this.hudTimerDigits = this.screenHud.querySelector('#hud-timer-digits') as HTMLElement;
    this.ghostDeltaPill = this.screenHud.querySelector('#ghost-delta-pill') as HTMLElement;
    this.cargoSlotsRow = this.screenHud.querySelector('#cargo-slots-row') as HTMLElement;
    this.cargoTitleCount = this.screenHud.querySelector('#cargo-count-text') as HTMLElement;
    this.wobbleBarWrap = this.screenHud.querySelector('#wobble-bar-wrap') as HTMLElement;
    this.wobbleFill = this.screenHud.querySelector('#wobble-fill') as HTMLElement;
    this.wobbleStatusText = this.screenHud.querySelector('#wobble-status-text') as HTMLElement;
    this.speedValue = this.screenHud.querySelector('#hud-speed-value') as HTMLElement;
    this.nitroFill = this.screenHud.querySelector('#nitro-fill') as HTMLElement;
    this.countdownEl = this.screenHud.querySelector('#hud-countdown') as HTMLElement;
    this.editorValidateBanner = this.screenHud.querySelector('#editor-validate-banner') as HTMLElement;
    this.audioBtnHudMute = this.screenHud.querySelector('#btn-hud-mute') as HTMLButtonElement;
    this.audioBtnHudBgm = this.screenHud.querySelector('#btn-hud-bgm') as HTMLButtonElement;

    // Editor
    this.editorTileCount = this.screenEditor.querySelector('#editor-tile-count') as HTMLElement;
    this.editorWarningPill = this.screenEditor.querySelector('#editor-warning-pill') as HTMLElement;
    this.rotBtn = this.screenEditor.querySelector('#btn-editor-rot') as HTMLButtonElement;
    this.elevLabel = this.screenEditor.querySelector('#editor-elev-label') as HTMLElement;

    // Finished
    this.finishGradeStamp = this.screenFinished.querySelector('#finish-grade-stamp') as HTMLElement;
    this.finishTitle = this.screenFinished.querySelector('#finish-title') as HTMLElement;
    this.finishTimeVal = this.screenFinished.querySelector('#finish-time-val') as HTMLElement;
    this.finishCargoVal = this.screenFinished.querySelector('#finish-cargo-val') as HTMLElement;
    this.finishGhostVal = this.screenFinished.querySelector('#finish-ghost-val') as HTMLElement;
    this.finishNextBtn = this.screenFinished.querySelector('#btn-finish-next') as HTMLButtonElement;

    // Mobile
    this.mobileControlsEl = this.screenHud.querySelector('#mobile-controls') as HTMLElement;
  }

  private populatePalette(): void {
    const paletteRow = this.screenEditor.querySelector('#palette-tiles-row') as HTMLElement;
    paletteRow.innerHTML = '';
    this.paletteButtons.clear();

    PALETTE_TILES.forEach((item) => {
      const btn = document.createElement('button');
      btn.className = `palette-btn ${item.type === 'straight' ? 'selected' : ''}`;
      btn.innerHTML = `
        <span class="palette-icon">${item.icon}</span>
        <span class="palette-label">${item.label}</span>
      `;
      btn.addEventListener('click', () => {
        this.paletteButtons.forEach((b) => b.classList.remove('selected'));
        btn.classList.add('selected');
        this.callbacks.onEditorSelectTile(item.type);
      });
      paletteRow.appendChild(btn);
      this.paletteButtons.set(item.type, btn);
    });
  }

  // ==========================================
  // Event Binding
  // ==========================================
  private bindEvents(): void {
    // Menu Buttons
    this.screenMenu.querySelector('#btn-menu-editor')?.addEventListener('click', () => {
      this.callbacks.onOpenEditor();
    });

    this.screenMenu.querySelector('#btn-menu-import')?.addEventListener('click', () => {
      this.challengeModalOverlay.classList.add('active');
      const input = this.challengeModalOverlay.querySelector('#import-input-raw') as HTMLTextAreaElement;
      if (input) {
        input.value = '';
        input.focus();
      }
    });

    this.audioBtnMenuMute.addEventListener('click', () => this.callbacks.onToggleMute());
    this.audioBtnMenuBgm.addEventListener('click', () => this.callbacks.onToggleBgm());

    // In-game HUD Buttons
    this.screenHud.querySelector('#btn-hud-menu')?.addEventListener('click', () => {
      this.callbacks.onBackToMenu();
    });
    this.screenHud.querySelector('#btn-hud-restart')?.addEventListener('click', () => {
      this.callbacks.onRestart();
    });
    this.screenHud.querySelector('#btn-hud-back-edit')?.addEventListener('click', () => {
      this.callbacks.onEditorBackToEdit();
    });
    this.audioBtnHudMute.addEventListener('click', () => this.callbacks.onToggleMute());
    this.audioBtnHudBgm.addEventListener('click', () => this.callbacks.onToggleBgm());

    // Mobile Toggle Button
    this.screenHud.querySelector('#btn-toggle-mobile')?.addEventListener('click', () => {
      this.setMobileControlsVisible(!this.mobileControlsVisible);
    });

    // Finished Screen Buttons
    this.screenFinished.querySelector('#btn-finish-restart')?.addEventListener('click', () => {
      this.callbacks.onRestart();
    });
    this.finishNextBtn.addEventListener('click', () => {
      this.callbacks.onNextTrack();
    });
    this.screenFinished.querySelector('#btn-finish-share')?.addEventListener('click', () => {
      this.callbacks.onShareRun();
    });
    this.screenFinished.querySelector('#btn-finish-menu')?.addEventListener('click', () => {
      this.callbacks.onBackToMenu();
    });

    // Editor Buttons
    this.screenEditor.querySelector('#btn-editor-undo')?.addEventListener('click', () => {
      this.callbacks.onEditorUndo();
    });
    this.screenEditor.querySelector('#btn-editor-clear')?.addEventListener('click', () => {
      this.callbacks.onEditorClear();
    });
    this.screenEditor.querySelector('#btn-editor-test-publish')?.addEventListener('click', () => {
      this.callbacks.onEditorTestAndPublish();
    });
    this.screenEditor.querySelector('#btn-editor-exit')?.addEventListener('click', () => {
      this.callbacks.onBackToMenu();
    });
    this.rotBtn.addEventListener('click', () => {
      this.callbacks.onEditorRotate(1);
    });
    this.screenEditor.querySelector('#btn-editor-elev-up')?.addEventListener('click', () => {
      this.callbacks.onEditorElevation(1);
    });
    this.screenEditor.querySelector('#btn-editor-elev-down')?.addEventListener('click', () => {
      this.callbacks.onEditorElevation(-1);
    });

    // Modals
    this.shareModalOverlay.querySelector('#btn-close-share')?.addEventListener('click', () => {
      this.shareModalOverlay.classList.remove('active');
    });

    this.shareModalOverlay.querySelector('#btn-copy-url')?.addEventListener('click', () => {
      const input = this.shareModalOverlay.querySelector('#share-input-url') as HTMLInputElement;
      if (input && input.value) {
        navigator.clipboard.writeText(input.value).then(() => {
          this.showToast('✅ 挑战链接已复制到剪贴板！', 'success');
        });
      }
    });

    this.shareModalOverlay.querySelector('#btn-copy-code')?.addEventListener('click', () => {
      const input = this.shareModalOverlay.querySelector('#share-input-code') as HTMLInputElement;
      if (input && input.value) {
        navigator.clipboard.writeText(input.value).then(() => {
          this.showToast('✅ 赛道口令已复制到剪贴板！', 'success');
        });
      }
    });

    this.challengeModalOverlay.querySelector('#btn-cancel-import')?.addEventListener('click', () => {
      this.challengeModalOverlay.classList.remove('active');
    });

    this.challengeModalOverlay.querySelector('#btn-confirm-import')?.addEventListener('click', () => {
      const input = this.challengeModalOverlay.querySelector('#import-input-raw') as HTMLTextAreaElement;
      const val = input.value.trim();
      if (!val) {
        this.showToast('请输入有效的挑战链接或口令！', 'warning');
        return;
      }
      this.challengeModalOverlay.classList.remove('active');
      this.callbacks.onImportChallenge(val);
    });

    // Setup Mobile Touch Buttons
    this.bindTouchControls();
  }

  private bindTouchControls(): void {
    const bindBtn = (
      btnId: string,
      onDown: () => void,
      onUp: () => void
    ) => {
      const btn = this.screenHud.querySelector(btnId) as HTMLElement;
      if (!btn) return;

      const handleDown = (e: Event) => {
        e.preventDefault();
        btn.classList.add('active');
        onDown();
      };
      const handleUp = (e: Event) => {
        e.preventDefault();
        btn.classList.remove('active');
        onUp();
      };

      btn.addEventListener('touchstart', handleDown, { passive: false });
      btn.addEventListener('touchend', handleUp, { passive: false });
      btn.addEventListener('touchcancel', handleUp, { passive: false });
      btn.addEventListener('mousedown', handleDown);
      btn.addEventListener('mouseup', handleUp);
      btn.addEventListener('mouseleave', handleUp);
    };

    const updateSteer = () => {
      let steer = 0;
      if (this.touchSteerLeft && !this.touchSteerRight) steer = -1;
      else if (this.touchSteerRight && !this.touchSteerLeft) steer = 1;
      this.touchState.steer = steer;
    };

    bindBtn(
      '#m-btn-left',
      () => {
        this.touchSteerLeft = true;
        updateSteer();
      },
      () => {
        this.touchSteerLeft = false;
        updateSteer();
      }
    );

    bindBtn(
      '#m-btn-right',
      () => {
        this.touchSteerRight = true;
        updateSteer();
      },
      () => {
        this.touchSteerRight = false;
        updateSteer();
      }
    );

    bindBtn(
      '#m-btn-boost',
      () => {
        this.touchState.boost = true;
      },
      () => {
        this.touchState.boost = false;
      }
    );

    bindBtn(
      '#m-btn-jump',
      () => {
        this.touchState.jump = true;
      },
      () => {
        this.touchState.jump = false;
      }
    );
  }

  // ==========================================
  // Public Screen & Mode Management
  // ==========================================
  public setMode(mode: GameMode): void {
    this.screenMenu.classList.remove('active');
    this.screenHud.classList.remove('active');
    this.screenFinished.classList.remove('active');
    this.screenEditor.classList.remove('active');

    switch (mode) {
      case 'menu':
        this.screenMenu.classList.add('active');
        break;
      case 'playing':
        this.screenHud.classList.add('active');
        this.editorValidateBanner.style.display = 'none';
        break;
      case 'editor_validate':
        this.screenHud.classList.add('active');
        this.editorValidateBanner.style.display = 'flex';
        break;
      case 'finished':
        this.screenHud.classList.add('active');
        this.screenFinished.classList.add('active');
        break;
      case 'editor':
        this.screenEditor.classList.add('active');
        break;
    }
  }

  /**
   * Refreshes the track cards on the main menu grid.
   */
  public refreshTrackList(tracks: TrackData[], bestRecords: Record<string, BestRecord>): void {
    if (!this.trackGrid) return;
    this.trackGrid.innerHTML = '';

    tracks.forEach((track, index) => {
      const card = document.createElement('div');
      card.className = `track-card ${track.isCustom ? 'custom-card' : ''}`;

      const best = bestRecords[track.id];
      const bestText = best
        ? `${this.formatTime(best.timeMs)} (${best.cargoLeft}/5)`
        : '尚未通关';
      const grade = best ? best.grade : 'C';

      card.innerHTML = `
        <div class="track-card-header">
          <span class="track-num">${track.isCustom ? 'DIY' : `TRACK 0${index + 1}`}</span>
          ${
            best
              ? `<span class="grade-badge-mini grade-${grade}">${grade}</span>`
              : `<span style="font-size: 11px; color: #95a5a6; font-weight:700;">NEW</span>`
          }
        </div>
        <div class="track-name">${track.name}</div>
        <div class="track-sub">${track.subtitle || '挑战极限冲刺'}</div>
        <div class="track-gold-time">🥇 目标: ${(track.goldTimeMs / 1000).toFixed(1)}s</div>
        <div class="track-best-row">
          <span style="font-size: 11px; font-weight: 700; color: #7f8c8d;">最佳记录:</span>
          <span class="track-best-time">${bestText}</span>
        </div>
      `;

      card.addEventListener('click', () => {
        this.callbacks.onSelectTrack(track);
      });

      this.trackGrid.appendChild(card);
    });
  }

  /**
   * Updates in-game race HUD state (speed, timer, cargo icons, wobble danger bar, ghost delta, nitro).
   */
  public updateHUD(state: HUDState): void {
    // 1. Track Name
    if (this.hudTrackName.textContent !== state.trackName) {
      this.hudTrackName.textContent = `🏁 ${state.trackName}`;
    }

    // 2. Timer
    this.hudTimerDigits.textContent = this.formatTime(state.timeMs);

    // 3. Ghost Delta Pill
    if (state.hasGhost && state.ghostDeltaMs !== null) {
      const deltaSec = state.ghostDeltaMs / 1000;
      if (deltaSec <= 0) {
        this.ghostDeltaPill.className = 'ghost-delta-pill ahead';
        this.ghostDeltaPill.textContent = `👻 领先 ${Math.abs(deltaSec).toFixed(2)}s`;
      } else {
        this.ghostDeltaPill.className = 'ghost-delta-pill behind';
        this.ghostDeltaPill.textContent = `👻 落后 +${deltaSec.toFixed(2)}s`;
      }
    } else {
      this.ghostDeltaPill.style.display = 'none';
    }

    // 4. Cargo Stack Panel
    this.cargoTitleCount.textContent = `${state.cargoLeft} / ${state.cargoTotal}`;
    if (this.cargoSlotsRow.children.length !== state.cargoItems.length) {
      this.cargoSlotsRow.innerHTML = '';
      state.cargoItems.forEach((item) => {
        const slot = document.createElement('div');
        slot.className = `cargo-slot ${item.intact ? 'intact' : 'lost'}`;
        slot.textContent = CARGO_ICONS[item.kind] || '📦';
        this.cargoSlotsRow.appendChild(slot);
      });
    } else {
      state.cargoItems.forEach((item, idx) => {
        const slot = this.cargoSlotsRow.children[idx] as HTMLElement;
        if (slot) {
          const wasLost = slot.classList.contains('lost');
          if (!item.intact && !wasLost) {
            slot.className = 'cargo-slot lost pop-anim';
          } else if (item.intact && wasLost) {
            slot.className = 'cargo-slot intact';
          }
        }
      });
    }

    // 5. Wobble Danger Bar
    const wobblePct = Math.min(100, Math.max(0, state.wobbleStress * 100));
    this.wobbleFill.style.width = `${wobblePct}%`;

    if (state.wobbleStress > 0.65) {
      this.wobbleBarWrap.classList.add('danger');
      this.wobbleStatusText.textContent = '🚨 即将散架！';
    } else if (state.wobbleStress > 0.35) {
      this.wobbleBarWrap.classList.remove('danger');
      this.wobbleStatusText.textContent = '摇晃中';
    } else {
      this.wobbleBarWrap.classList.remove('danger');
      this.wobbleStatusText.textContent = '平稳';
    }

    // 6. Speedometer & Nitro
    this.speedValue.textContent = Math.round(state.speedKmh).toString();

    const nitroPct = Math.min(100, Math.max(0, state.nitro * 100));
    this.nitroFill.style.width = `${nitroPct}%`;
    const nitroStatus = this.screenHud.querySelector('#nitro-status-text');
    if (nitroStatus) {
      if (nitroPct >= 99) {
        this.nitroFill.classList.add('full');
        nitroStatus.textContent = '🔥 READY!';
      } else {
        this.nitroFill.classList.remove('full');
        nitroStatus.textContent = `${Math.round(nitroPct)}%`;
      }
    }

    // 7. Center Countdown
    if (state.countdownText && state.countdownText.trim() !== '') {
      if (this.countdownEl.textContent !== state.countdownText) {
        this.countdownEl.textContent = state.countdownText;
        this.countdownEl.classList.remove('pop-anim');
        // trigger reflow
        void this.countdownEl.offsetWidth;
        this.countdownEl.classList.add('pop-anim');
      }
      this.countdownEl.style.display = 'block';
    } else {
      this.countdownEl.style.display = 'none';
    }
  }

  /**
   * Updates 3D editor status (selected tile, rot, elevation, count, warnings).
   */
  public updateEditorUI(state: EditorUIState): void {
    this.editorTileCount.textContent = `已放置: ${state.tileCount} 块`;

    // Highlight selected tile button
    this.paletteButtons.forEach((btn, type) => {
      if (type === state.selectedType) {
        btn.classList.add('selected');
      } else {
        btn.classList.remove('selected');
      }
    });

    // Rotation
    const deg = state.rot * 90;
    this.rotBtn.textContent = `🔄 旋转: ${deg}° (Q/E)`;

    // Elevation
    this.elevLabel.textContent = `Y: ${state.elevation}`;

    // Validation warning
    if (state.validationMsg) {
      this.editorWarningPill.style.display = 'block';
      this.editorWarningPill.textContent = `⚠️ ${state.validationMsg}`;
    } else {
      this.editorWarningPill.style.display = 'none';
    }
  }

  /**
   * Displays the celebratory Finish Result modal.
   */
  public showFinishModal(result: RunResult): void {
    // 1. Grade Stamp
    this.finishGradeStamp.className = `grade-stamp grade-${result.grade}`;
    this.finishGradeStamp.textContent = result.grade;

    // 2. Title
    this.finishTitle.textContent = result.title || '秋名山新星豚神 🚗';

    // 3. Time
    this.finishTimeVal.textContent = `${this.formatTime(result.timeMs)} ${
      result.isNewBest ? '🔥 新纪录!' : ''
    }`;

    // 4. Cargo
    const cargoPct = Math.round((result.cargoLeft / result.cargoTotal) * 100);
    this.finishCargoVal.textContent = `${result.cargoLeft} / ${result.cargoTotal} (${cargoPct}% 完好送达)`;

    // 5. Ghost Result
    if (result.ghostTimeMs !== undefined) {
      const beat = result.beatGhost;
      const diffSec = Math.abs((result.timeMs - result.ghostTimeMs) / 1000).toFixed(2);
      if (beat) {
        this.finishGhostVal.className = 'finish-ghost-result win';
        this.finishGhostVal.textContent = `🏆 成功击败好友残影！(领先 -${diffSec}s)`;
      } else {
        this.finishGhostVal.className = 'finish-ghost-result loss';
        this.finishGhostVal.textContent = `👻 差一点追上残影！(落后 +${diffSec}s)`;
      }
    } else {
      this.finishGhostVal.className = 'finish-ghost-result win';
      this.finishGhostVal.textContent = '🥇 官方挑战通关！速度超绝！';
    }

    this.setMode('finished');
  }

  /**
   * Displays the share modal containing challenge URL and short code.
   */
  public showShareModal(url: string, code: string): void {
    const urlInput = this.shareModalOverlay.querySelector('#share-input-url') as HTMLInputElement;
    const codeInput = this.shareModalOverlay.querySelector('#share-input-code') as HTMLInputElement;
    if (urlInput) urlInput.value = url;
    if (codeInput) codeInput.value = code;

    this.shareModalOverlay.classList.add('active');
  }

  /**
   * Shows a bouncy pill toast notification at the top center.
   */
  public showToast(
    msg: string,
    type: 'info' | 'success' | 'warning' | 'error' = 'info'
  ): void {
    const toast = document.createElement('div');
    toast.className = `toast-pill ${type}`;
    toast.textContent = msg;

    this.toastContainer.appendChild(toast);

    setTimeout(() => {
      toast.style.transition = 'opacity 0.3s ease, transform 0.3s ease';
      toast.style.opacity = '0';
      toast.style.transform = 'translateY(-20px)';
      setTimeout(() => {
        toast.remove();
      }, 350);
    }, 2500);
  }

  /**
   * Returns touch input state for mobile gameplay.
   */
  public getMobileInput(): Partial<InputState> {
    return this.touchState;
  }

  public setMobileControlsVisible(visible: boolean): void {
    this.mobileControlsVisible = visible;
    if (visible) {
      this.mobileControlsEl.classList.add('visible');
    } else {
      this.mobileControlsEl.classList.remove('visible');
    }
  }

  /**
   * Syncs audio buttons on HUD and Main Menu.
   */
  public updateAudioButtons(muted: boolean, bgmMuted: boolean): void {
    this.isMuted = muted;
    this.isBgmMuted = bgmMuted;

    const muteIcon = muted ? '🔇' : '🔊';
    const bgmIcon = bgmMuted ? '🔇' : '🎵';

    this.audioBtnMenuMute.textContent = muteIcon;
    this.audioBtnHudMute.textContent = muteIcon;

    this.audioBtnMenuBgm.textContent = bgmIcon;
    this.audioBtnHudBgm.textContent = bgmIcon;
  }

  // ==========================================
  // Helper Utilities
  // ==========================================
  private formatTime(ms: number): string {
    const totalHundredths = Math.floor(ms / 10);
    const hundredths = totalHundredths % 100;
    const totalSeconds = Math.floor(ms / 1000);
    const seconds = totalSeconds % 60;
    const minutes = Math.floor(totalSeconds / 60);

    const pad = (n: number) => (n < 10 ? `0${n}` : `${n}`);
    return `${pad(minutes)}:${pad(seconds)}.${pad(hundredths)}`;
  }

  public destroy(): void {
    this.container.innerHTML = '';
  }
}
