import * as THREE from 'three';
import {
  PALETTE,
  mk,
  mulberry32,
  skyTexture,
  stripeTexture,
  toyMaterial,
} from './materials';

export { createCartRig, createGhostRig } from './capybaraCart';
export { createCargoMesh } from './cargoModels';
export { buildTrackScene, createTilePreviewMesh } from './trackMeshes';
export { VFXSystem } from './vfx';

/* ------------------------------------------------------------------ */
/*  Cheerful Sky Arena Environment (Sky Dome, Clouds, Islands, Balloons)*/
/* ------------------------------------------------------------------ */

interface CloudItem {
  group: THREE.Group;
  speed: number;
  baseY: number;
  phase: number;
  bound: number;
}

interface FloatItem {
  group: THREE.Group;
  baseY: number;
  amp: number;
  freq: number;
  phase: number;
  spin: number;
}

function createFluffyCloud(rnd: () => number, mat: THREE.Material): THREE.Group {
  const g = new THREE.Group();
  const puffs = 4 + ((rnd() * 3) | 0);
  for (let i = 0; i < puffs; i++) {
    const r = 2.4 + rnd() * 2.6;
    const puff = mk(
      new THREE.IcosahedronGeometry(r, 1),
      mat,
      (i - (puffs - 1) / 2) * (2.6 + rnd() * 0.8),
      (rnd() - 0.35) * 1.4,
      (rnd() - 0.5) * 2.4,
      false,
      false,
    );
    puff.scale.set(1.25, 0.78 + rnd() * 0.2, 1.05);
    g.add(puff);
  }
  return g;
}

function createCandyIsland(rnd: () => number): THREE.Group {
  const g = new THREE.Group();
  const radius = 7 + rnd() * 7;
  const height = 9 + rnd() * 8;

  const topColors = [PALETTE.mint, 0xffb3d1, 0xffe484, 0x99e6ff];
  const rockColors = [0xffcba4, 0xd8b4fe, 0xffb8a8, 0xbde0fe];

  const topMat = toyMaterial(topColors[(rnd() * topColors.length) | 0], {
    roughness: 0.45,
    flatShading: true,
  });
  const rockMat = toyMaterial(rockColors[(rnd() * rockColors.length) | 0], {
    roughness: 0.6,
    flatShading: true,
  });

  // Inverted stylized low-poly floating island cone
  const rock = mk(new THREE.ConeGeometry(radius, height, 7), rockMat, 0, -height / 2, 0, false, false);
  rock.rotation.x = Math.PI;
  g.add(rock);

  // Soft frosting/grass cap on top
  const cap = mk(
    new THREE.CylinderGeometry(radius * 1.04, radius * 0.96, 1.8, 7),
    topMat,
    0,
    0.75,
    0,
    false,
    false,
  );
  g.add(cap);

  // Cute candy lollipop trees on the island!
  const treeCount = 2 + ((rnd() * 3) | 0);
  const trunkMat = toyMaterial(0xfff5e4, { roughness: 0.5 });
  const candyCols = [PALETTE.hotPink, PALETTE.sunny, PALETTE.cyan, 0x7ef29d];

  for (let i = 0; i < treeCount; i++) {
    const a = (i / treeCount) * Math.PI * 2 + rnd() * 0.8;
    const dist = radius * (0.25 + rnd() * 0.42);
    const tx = Math.cos(a) * dist;
    const tz = Math.sin(a) * dist;
    const h = 3.2 + rnd() * 2.8;

    g.add(mk(new THREE.CylinderGeometry(0.28, 0.36, h, 8), trunkMat, tx, 1.5 + h / 2, tz, false, false));

    const crownMat = toyMaterial(candyCols[(i + ((rnd() * 4) | 0)) % candyCols.length], {
      roughness: 0.3,
      clearcoat: 0.4,
    });
    const crown = mk(
      new THREE.IcosahedronGeometry(1.5 + rnd() * 1.1, 1),
      crownMat,
      tx,
      1.5 + h + 0.9,
      tz,
      false,
      false,
    );
    g.add(crown);
  }

  return g;
}

function createHotAirBalloon(c1: number, c2: number): THREE.Group {
  const g = new THREE.Group();
  const envTex = stripeTexture(c1, c2, 5, { repeatX: 1, repeatY: 1 });
  const envMat = toyMaterial(0xffffff, {
    roughness: 0.32,
    clearcoat: 0.45,
    map: envTex,
  });
  const basketMat = toyMaterial(0xc68642, { roughness: 0.65 });
  const ropeMat = toyMaterial(0xfff5e4, { roughness: 0.6 });

  // Plump balloon envelope
  const bulb = mk(new THREE.SphereGeometry(4.2, 18, 14), envMat, 0, 5.8, 0, false, false);
  bulb.scale.set(1, 1.18, 1);
  g.add(bulb);

  const neck = mk(new THREE.CylinderGeometry(2.1, 1.25, 2.2, 14), envMat, 0, 1.6, 0, false, false);
  g.add(neck);

  // Cute wicker gondola basket hanging below
  g.add(mk(new THREE.BoxGeometry(1.8, 1.4, 1.8), basketMat, 0, -1.4, 0, false, false));

  for (const sx of [-0.75, 0.75]) {
    for (const sz of [-0.75, 0.75]) {
      g.add(mk(new THREE.CylinderGeometry(0.05, 0.05, 2.4, 6), ropeMat, sx, 0.1, sz, false, false));
    }
  }

  return g;
}

export function createEnvironment(scene: THREE.Scene): {
  update(dt: number, time: number): void;
} {
  // 1. Vibrant Sunny Toy Sky Background & Soft Horizon Fog
  const sunDir = new THREE.Vector3(0.52, 0.62, 0.45).normalize();
  scene.background = skyTexture(sunDir);
  if (!scene.fog) {
    scene.fog = new THREE.Fog(0xbae3ff, 150, 440);
  }

  const envGroup = new THREE.Group();
  envGroup.name = 'capy-sky-arena-env';
  scene.add(envGroup);

  const rnd = mulberry32(2026);
  const clouds: CloudItem[] = [];
  const floaters: FloatItem[] = [];

  // 2. Fluffy Stylized Low-Poly Drifting Clouds
  const cloudMat = toyMaterial(0xffffff, {
    roughness: 0.75,
    emissive: 0xdff4ff,
    emissiveIntensity: 0.22,
    flatShading: true,
  });

  const cloudBound = 240;
  for (let i = 0; i < 34; i++) {
    const cloud = createFluffyCloud(rnd, cloudMat);
    const scale = 1.2 + rnd() * 2.2;
    cloud.scale.setScalar(scale);

    // Keep immediate track center clear while filling the sky dome generously
    const angle = rnd() * Math.PI * 2;
    const dist = 65 + rnd() * 175;
    const cx = Math.cos(angle) * dist;
    const cz = Math.sin(angle) * dist;
    const cy = -18 + rnd() * 78;
    cloud.position.set(cx, cy, cz);
    cloud.rotation.y = rnd() * Math.PI * 2;
    envGroup.add(cloud);

    clouds.push({
      group: cloud,
      speed: 1.4 + rnd() * 2.4,
      baseY: cy,
      phase: rnd() * Math.PI * 2,
      bound: cloudBound,
    });
  }

  // 3. Distant Floating Candy Islands encircling the Sky Arena
  for (let i = 0; i < 12; i++) {
    const island = createCandyIsland(rnd);
    const a = (i / 12) * Math.PI * 2 + (rnd() - 0.5) * 0.25;
    const dist = 125 + rnd() * 85;
    const iy = -26 + rnd() * 38;
    island.position.set(Math.cos(a) * dist, iy, Math.sin(a) * dist);
    island.rotation.y = rnd() * Math.PI * 2;
    envGroup.add(island);

    floaters.push({
      group: island,
      baseY: iy,
      amp: 1.1 + rnd() * 1.4,
      freq: 0.45 + rnd() * 0.35,
      phase: rnd() * Math.PI * 2,
      spin: (rnd() - 0.5) * 0.04,
    });
  }

  // 4. Cheerful Striped Hot-Air Balloons floating in the distance
  const balloonPalettes: Array<[number, number]> = [
    [PALETTE.hotPink, 0xffffff],
    [PALETTE.sunny, PALETTE.cyan],
    [PALETTE.candyRed, PALETTE.sunny],
    [PALETTE.violet, 0xffffff],
    [PALETTE.mint, PALETTE.hotPink],
    [PALETTE.orange, 0xfff8ef],
  ];

  for (let i = 0; i < 9; i++) {
    const [c1, c2] = balloonPalettes[i % balloonPalettes.length];
    const balloon = createHotAirBalloon(c1, c2);
    const a = (i / 9) * Math.PI * 2 + 0.35;
    const dist = 95 + rnd() * 90;
    const by = 18 + rnd() * 42;
    const sc = 0.85 + rnd() * 0.65;
    balloon.scale.setScalar(sc);
    balloon.position.set(Math.cos(a) * dist, by, Math.sin(a) * dist);
    envGroup.add(balloon);

    floaters.push({
      group: balloon,
      baseY: by,
      amp: 2.2 + rnd() * 1.8,
      freq: 0.55 + rnd() * 0.3,
      phase: rnd() * Math.PI * 2,
      spin: 0.08 * (i % 2 === 0 ? 1 : -1),
    });
  }

  // 5. Giant distant joyful pastel rainbow arch way out on the horizon!
  const rainbowGroup = new THREE.Group();
  rainbowGroup.position.set(0, -24, -220);
  const rbCols = [0xff5c8a, 0xff9f43, 0xffe047, 0x6ce5b1, 0x54d2ff, 0xa87cff];
  for (let i = 0; i < rbCols.length; i++) {
    const r = 135 - i * 4.2;
    const arcGeo = new THREE.TorusGeometry(r, 2.2, 8, 48, Math.PI);
    const arcMat = new THREE.MeshBasicMaterial({
      color: rbCols[i],
      transparent: true,
      opacity: 0.42,
      fog: true,
    });
    rainbowGroup.add(new THREE.Mesh(arcGeo, arcMat));
  }
  envGroup.add(rainbowGroup);

  return {
    update(dt: number, time: number) {
      const safeDt = Math.min(Math.max(dt, 0), 0.1);
      for (let i = 0; i < clouds.length; i++) {
        const c = clouds[i];
        c.group.position.x += c.speed * safeDt;
        if (c.group.position.x > c.bound) {
          c.group.position.x = -c.bound;
        }
        c.group.position.y = c.baseY + Math.sin(time * 0.6 + c.phase) * 0.8;
      }
      for (let i = 0; i < floaters.length; i++) {
        const f = floaters[i];
        f.group.position.y = f.baseY + Math.sin(time * f.freq + f.phase) * f.amp;
        f.group.rotation.y += f.spin * safeDt;
      }
    },
  };
}
