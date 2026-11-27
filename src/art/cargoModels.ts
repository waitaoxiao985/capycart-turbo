import * as THREE from 'three';
import type { CargoKind } from '../types';
import {
  PALETTE,
  canvasTexture,
  mk,
  roundRectPath,
  setShadows,
  stripeTexture,
  toyMaterial,
} from './materials';

/* ------------------------------------------------------------------ */
/*  Cached procedural canvas textures for cargo items                  */
/* ------------------------------------------------------------------ */

let _pizzaLidTex: THREE.CanvasTexture | null = null;
function getPizzaLidTex(): THREE.CanvasTexture {
  if (_pizzaLidTex) return _pizzaLidTex;
  _pizzaLidTex = canvasTexture(256, 256, (ctx, w, h) => {
    // Warm cardboard cream
    ctx.fillStyle = '#fff5e4';
    ctx.fillRect(0, 0, w, h);

    // Italian red-white-green frame border
    ctx.strokeStyle = '#e63946';
    ctx.lineWidth = 16;
    ctx.strokeRect(12, 12, w - 24, h - 24);
    ctx.strokeStyle = '#2a9d5c';
    ctx.lineWidth = 6;
    ctx.strokeRect(24, 24, w - 48, h - 48);

    // Red circle emblem
    ctx.fillStyle = '#ff4252';
    ctx.beginPath();
    ctx.arc(w / 2, h / 2, 74, 0, Math.PI * 2);
    ctx.fill();

    // Cute cheese pizza pie icon inside emblem
    ctx.fillStyle = '#ffd15c';
    ctx.beginPath();
    ctx.arc(w / 2, h / 2, 54, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#e08b36';
    ctx.lineWidth = 10;
    ctx.stroke();

    // Pepperoni dots
    ctx.fillStyle = '#d62828';
    const peps = [
      [-20, -14],
      [18, -18],
      [0, 4],
      [-18, 22],
      [20, 18],
    ];
    for (const [px, py] of peps) {
      ctx.beginPath();
      ctx.arc(w / 2 + px, h / 2 + py, 10, 0, Math.PI * 2);
      ctx.fill();
    }

    // Crisp PIZZA banner text
    ctx.fillStyle = '#1f1a2e';
    ctx.font = '900 28px "Arial Rounded MT Bold", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('CAPY PIZZA', w / 2, 42);
  });
  return _pizzaLidTex;
}

let _pizzaSideTex: THREE.CanvasTexture | null = null;
function getPizzaSideTex(): THREE.CanvasTexture {
  if (_pizzaSideTex) return _pizzaSideTex;
  _pizzaSideTex = canvasTexture(256, 64, (ctx, w, h) => {
    ctx.fillStyle = '#fff5e4';
    ctx.fillRect(0, 0, w, h);
    const sq = 16;
    for (let x = 0; x < w; x += sq) {
      ctx.fillStyle = (x / sq) % 2 === 0 ? '#e63946' : '#ffffff';
      ctx.fillRect(x, 0, sq, h * 0.45);
      ctx.fillStyle = (x / sq) % 2 === 0 ? '#ffffff' : '#2a9d5c';
      ctx.fillRect(x, h * 0.55, sq, h * 0.45);
    }
  });
  return _pizzaSideTex;
}

let _bobaLabelTex: THREE.CanvasTexture | null = null;
function getBobaLabelTex(): THREE.CanvasTexture {
  if (_bobaLabelTex) return _bobaLabelTex;
  _bobaLabelTex = canvasTexture(256, 256, (ctx, w, h) => {
    // Creamy milk tea gradient
    const g = ctx.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0.0, '#ffe8d6');
    g.addColorStop(0.55, '#f4c29f');
    g.addColorStop(1.0, '#d9996b');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);

    // Cute pastel pink wrapper band
    ctx.fillStyle = '#ff7eb6';
    roundRectPath(ctx, 20, 72, w - 40, 92, 22);
    ctx.fill();
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 6;
    ctx.stroke();

    // Cute capy-boba badge text
    ctx.fillStyle = '#ffffff';
    ctx.font = '900 34px "Arial Rounded MT Bold", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('BOBA ♥', w / 2, 118);

    // Painted tapioca pearls along bottom
    ctx.fillStyle = '#2d1c16';
    for (let i = 0; i < 14; i++) {
      const px = 14 + ((i * 29) % (w - 28));
      const py = h - 22 - (i % 3) * 16;
      ctx.beginPath();
      ctx.arc(px, py, 12, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.45)';
      ctx.beginPath();
      ctx.arc(px - 3, py - 4, 3.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#2d1c16';
    }
  });
  return _bobaLabelTex;
}

let _strawTex: THREE.CanvasTexture | null = null;
function getStrawTex(): THREE.CanvasTexture {
  if (_strawTex) return _strawTex;
  _strawTex = stripeTexture(0xff4f8b, 0xffffff, 4, { diagonal: true, repeatX: 1, repeatY: 2 });
  return _strawTex;
}

let _watermelonTex: THREE.CanvasTexture | null = null;
function getWatermelonTex(): THREE.CanvasTexture {
  if (_watermelonTex) return _watermelonTex;
  _watermelonTex = canvasTexture(256, 128, (ctx, w, h) => {
    ctx.fillStyle = '#4ad66d';
    ctx.fillRect(0, 0, w, h);
    // Wavy dark-green watermelon stripes
    const stripeCount = 10;
    const step = w / stripeCount;
    for (let i = 0; i < stripeCount; i++) {
      const bx = i * step + step * 0.5;
      ctx.fillStyle = '#186a3b';
      ctx.beginPath();
      for (let y = 0; y <= h; y += 8) {
        const wave = Math.sin((y / h) * Math.PI * 6 + i) * 5;
        const x = bx - 6 + wave;
        if (y === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      for (let y = h; y >= 0; y -= 8) {
        const wave = Math.sin((y / h) * Math.PI * 6 + i + 1.2) * 5;
        const x = bx + 6 + wave;
        ctx.lineTo(x, y);
      }
      ctx.closePath();
      ctx.fill();
    }
  }, { wrap: true });
  return _watermelonTex;
}

/* ------------------------------------------------------------------ */
/*  Individual blind-box cargo builders (centered around y = 0..0.7)   */
/* ------------------------------------------------------------------ */

function buildPizza(): THREE.Group {
  const g = new THREE.Group();
  const topMat = toyMaterial(0xffffff, { roughness: 0.45, map: getPizzaLidTex() });
  const sideMat = toyMaterial(0xffffff, { roughness: 0.5, map: getPizzaSideTex() });
  const botMat = toyMaterial(0xffe8c8, { roughness: 0.65 });
  const boxMats = [sideMat, sideMat, topMat, botMat, sideMat, sideMat];

  // Stack of 2 juicy pizza boxes, slightly rotated for playful charm
  const boxGeo = new THREE.BoxGeometry(0.98, 0.24, 0.98);
  const b1 = mk(boxGeo, boxMats, 0, 0.12, 0);
  g.add(b1);

  const b2 = mk(boxGeo, boxMats, 0.02, 0.36, -0.01);
  b2.rotation.y = 0.14;
  g.add(b2);

  // Cute chunky 3D mini pizza-slice seal/magnet on top lid
  const crustMat = toyMaterial(0xe5963e, { roughness: 0.55 });
  const cheeseMat = toyMaterial(0xffd24c, { roughness: 0.35, clearcoat: 0.35 });
  const pepMat = toyMaterial(0xe63946, { roughness: 0.35 });

  const slice = new THREE.Group();
  slice.position.set(0.02, 0.5, -0.01);
  slice.rotation.y = 0.14;

  const wedge = mk(new THREE.CylinderGeometry(0.24, 0.26, 0.05, 3), cheeseMat, 0, 0, 0);
  slice.add(wedge);
  const crust = mk(new THREE.CapsuleGeometry(0.038, 0.36, 4, 8), crustMat, 0, 0.01, -0.13);
  crust.rotation.z = Math.PI / 2;
  slice.add(crust);
  slice.add(mk(new THREE.CylinderGeometry(0.055, 0.055, 0.025, 10), pepMat, -0.06, 0.032, 0.0));
  slice.add(mk(new THREE.CylinderGeometry(0.05, 0.05, 0.025, 10), pepMat, 0.07, 0.032, 0.02));
  slice.add(mk(new THREE.CylinderGeometry(0.045, 0.045, 0.025, 10), pepMat, 0.0, 0.032, 0.11));
  g.add(slice);

  return g;
}

function buildBoba(): THREE.Group {
  const g = new THREE.Group();

  const cupMat = toyMaterial(0xffffff, {
    roughness: 0.22,
    clearcoat: 0.8,
    map: getBobaLabelTex(),
  });
  const rimMat = toyMaterial(0xfff8ef, { roughness: 0.25, clearcoat: 0.5 });
  const domeMat = toyMaterial(0xe8f9ff, {
    roughness: 0.08,
    clearcoat: 1.0,
    transparent: true,
    opacity: 0.52,
  });
  const strawMat = toyMaterial(0xffffff, {
    roughness: 0.3,
    clearcoat: 0.4,
    map: getStrawTex(),
  });
  const pearlMat = toyMaterial(0x231614, { roughness: 0.15, clearcoat: 0.9 });

  // Tapered jumbo boba cup
  const cup = mk(new THREE.CylinderGeometry(0.37, 0.26, 0.56, 20), cupMat, 0, 0.28, 0);
  g.add(cup);

  // Chunky white lip rim
  const rim = mk(new THREE.TorusGeometry(0.37, 0.035, 10, 22), rimMat, 0, 0.56, 0);
  rim.rotation.x = Math.PI / 2;
  g.add(rim);

  // Glossy translucent dome lid
  const dome = mk(
    new THREE.SphereGeometry(0.36, 18, 12, 0, Math.PI * 2, 0, Math.PI * 0.5),
    domeMat,
    0,
    0.56,
    0,
  );
  dome.scale.set(1, 0.72, 1);
  g.add(dome);

  // Decorative 3D tapioca pearls peeking around base
  const pearlGeo = new THREE.SphereGeometry(0.055, 10, 8);
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    g.add(mk(pearlGeo, pearlMat, Math.cos(a) * 0.23, 0.07 + (i % 2) * 0.05, Math.sin(a) * 0.23));
  }

  // Chunky candy-striped boba straw sticking out playfully
  const straw = mk(new THREE.CylinderGeometry(0.058, 0.058, 0.42, 12), strawMat, 0.07, 0.74, 0.03);
  straw.rotation.z = -0.22;
  straw.rotation.x = 0.08;
  g.add(straw);

  return g;
}

function buildWatermelon(): THREE.Group {
  const g = new THREE.Group();

  const melonMat = toyMaterial(0xffffff, {
    roughness: 0.2,
    clearcoat: 0.85,
    map: getWatermelonTex(),
  });
  const stemMat = toyMaterial(0x6c4a2a, { roughness: 0.75 });
  const leafMat = toyMaterial(0x3fd664, { roughness: 0.42 });
  const crateMat = toyMaterial(0xe3a857, { roughness: 0.65 });

  // Small wooden base ring/cradle so watermelon sits firmly in stack
  const cradle = mk(new THREE.TorusGeometry(0.32, 0.055, 8, 16), crateMat, 0, 0.055, 0);
  cradle.rotation.x = Math.PI / 2;
  g.add(cradle);

  // Plump glossy striped watermelon
  const melon = mk(new THREE.SphereGeometry(0.38, 22, 16), melonMat, 0, 0.38, 0);
  melon.scale.set(1.12, 0.94, 1.0);
  g.add(melon);

  // Curly little stem + vibrant green leaf on top
  const stem = mk(new THREE.CylinderGeometry(0.025, 0.038, 0.14, 8), stemMat, 0, 0.76, 0);
  stem.rotation.z = 0.28;
  g.add(stem);

  const leaf = mk(new THREE.SphereGeometry(0.11, 10, 8), leafMat, 0.11, 0.76, 0.02);
  leaf.scale.set(1.35, 0.28, 0.75);
  leaf.rotation.z = -0.25;
  g.add(leaf);

  return g;
}

function buildGoldBox(): THREE.Group {
  const g = new THREE.Group();

  const goldMat = toyMaterial(PALETTE.gold, {
    roughness: 0.22,
    metalness: 0.72,
    clearcoat: 0.75,
    emissive: 0x664400,
    emissiveIntensity: 0.18,
  });
  const ribbonMat = toyMaterial(PALETTE.magenta, {
    roughness: 0.28,
    clearcoat: 0.65,
    emissive: 0x550030,
    emissiveIntensity: 0.2,
  });
  const lidTrimMat = toyMaterial(0xffe066, {
    roughness: 0.18,
    metalness: 0.8,
  });

  // Main luxury golden parcel cube
  const box = mk(new THREE.BoxGeometry(0.84, 0.56, 0.84), goldMat, 0, 0.28, 0);
  g.add(box);

  // Slightly overhanging lid cap
  const lid = mk(new THREE.BoxGeometry(0.9, 0.12, 0.9), lidTrimMat, 0, 0.54, 0);
  g.add(lid);

  // Vibrant magenta cross-ribbons wrapping around box & lid
  g.add(mk(new THREE.BoxGeometry(0.93, 0.62, 0.16), ribbonMat, 0, 0.31, 0));
  g.add(mk(new THREE.BoxGeometry(0.16, 0.62, 0.93), ribbonMat, 0, 0.31, 0));

  // Sculpted 3D puffy bow on top
  const bow = new THREE.Group();
  bow.position.set(0, 0.66, 0);
  g.add(bow);

  const loopGeo = new THREE.TorusGeometry(0.14, 0.055, 10, 16);
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2 + Math.PI / 4;
    const loop = mk(loopGeo, ribbonMat, Math.cos(a) * 0.13, 0.03, Math.sin(a) * 0.13);
    loop.rotation.y = -a;
    loop.rotation.x = 0.5;
    loop.scale.set(1.15, 0.8, 0.9);
    bow.add(loop);
  }
  bow.add(mk(new THREE.SphereGeometry(0.085, 12, 10), ribbonMat, 0, 0.04, 0));

  return g;
}

/* ------------------------------------------------------------------ */
/*  Public Factory                                                     */
/* ------------------------------------------------------------------ */

export function createCargoMesh(kind: CargoKind): THREE.Group {
  let g: THREE.Group;
  switch (kind) {
    case 'pizza':
      g = buildPizza();
      break;
    case 'boba':
      g = buildBoba();
      break;
    case 'watermelon':
      g = buildWatermelon();
      break;
    case 'goldbox':
      g = buildGoldBox();
      break;
  }
  setShadows(g, true, true);
  return g;
}
