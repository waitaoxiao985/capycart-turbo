import { GameEngine } from './game/GameEngine';

function bootstrap(): void {
  const appEl = document.getElementById('app') ?? document.body;

  let canvasContainer = document.getElementById('canvas-container');
  if (!canvasContainer) {
    canvasContainer = document.createElement('div');
    canvasContainer.id = 'canvas-container';
    appEl.appendChild(canvasContainer);
  }

  let uiContainer = document.getElementById('ui-layer');
  if (!uiContainer) {
    uiContainer = document.createElement('div');
    uiContainer.id = 'ui-layer';
    appEl.appendChild(uiContainer);
  }

  const engine = new GameEngine(canvasContainer, uiContainer);
  engine.start();
}

if (document.readyState === 'loading') {
  window.addEventListener('DOMContentLoaded', bootstrap, { once: true });
} else {
  bootstrap();
}
