import * as THREE from 'three';
import { ELEVATION_STEP, ROAD_HALF_WIDTH, ROAD_WIDTH, TILE_SIZE } from '../constants';
import type { BuiltTrackVisuals, TilePlacement, TileType, TrackData } from '../types';
import {
  PALETTE,
  bannerTexture,
  basicMaterial,
  canvasTexture,
  checkerTexture,
  disposeObject,
  mk,
  roadTexture,
  setShadows,
  stripeTexture,
  toyMaterial,
} from './materials';

/* ------------------------------------------------------------------ */
/*  Shared textures & materials for track tiles                        */
/* ------------------------------------------------------------------ */

let _curbTex: THREE.CanvasTexture | null = null;
function getCurbTex(): THREE.CanvasTexture {
  if (_curbTex) return _curbTex;
  _curbTex = stripeTexture(PALETTE.candyRed, 0xffffff, 4, { repeatX: 2, repeatY: 1 });
  return _curbTex;
}

let _rollerTex: THREE.CanvasTexture | null = null;
function getRollerTex(): THREE.CanvasTexture {
  if (_rollerTex) return _rollerTex;
  _rollerTex = stripeTexture(PALETTE.hotPink, 0xfff3b0, 4, { diagonal: true, repeatX: 2, repeatY: 1 });
  return _rollerTex;
}

let _hammerHeadTex: THREE.CanvasTexture | null = null;
function getHammerHeadTex(): THREE.CanvasTexture {
  if (_hammerHeadTex) return _hammerHeadTex;
  _hammerHeadTex = stripeTexture(PALETTE.candyRed, PALETTE.sunny, 3, { repeatX: 1, repeatY: 1 });
  return _hammerHeadTex;
}

let _rampDecalTex: THREE.CanvasTexture | null = null;
function getRampDecalTex(): THREE.CanvasTexture {
  if (_rampDecalTex) return _rampDecalTex;
  _rampDecalTex = canvasTexture(256, 512, (ctx, w, h) => {
    ctx.clearRect(0, 0, w, h);
    // 3 bold upward chevrons
    for (let i = 0; i < 3; i++) {
      const cy = h * (0.2 + i * 0.3);
      ctx.fillStyle = i % 2 === 0 ? '#ffe03d' : '#4df3ff';
      ctx.beginPath();
      ctx.moveTo(w * 0.5, cy - 54);
      ctx.lineTo(w * 0.88, cy + 16);
      ctx.lineTo(w * 0.74, cy + 44);
      ctx.lineTo(w * 0.5, cy - 2);
      ctx.lineTo(w * 0.26, cy + 44);
      ctx.lineTo(w * 0.12, cy + 16);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 6;
      ctx.stroke();
    }
  });
  return _rampDecalTex;
}

let _bouncePadTex: THREE.CanvasTexture | null = null;
function getBouncePadTex(): THREE.CanvasTexture {
  if (_bouncePadTex) return _bouncePadTex;
  _bouncePadTex = canvasTexture(256, 256, (ctx, w, h) => {
    const cx = w / 2;
    const cy = h / 2;
    ctx.fillStyle = '#ff4f8b';
    ctx.fillRect(0, 0, w, h);
    const rings: Array<[number, string]> = [
      [118, '#ff4f8b'],
      [92, '#ffd43b'],
      [66, '#ff6ba3'],
      [42, '#fff5b0'],
    ];
    for (const [r, col] of rings) {
      ctx.fillStyle = col;
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.fill();
    }
    // Star in center
    ctx.fillStyle = '#ff3d7f';
    ctx.beginPath();
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * Math.PI * 2 - Math.PI / 2;
      const rad = i % 2 === 0 ? 30 : 14;
      const px = cx + Math.cos(a) * rad;
      const py = cy + Math.sin(a) * rad;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.fill();
  });
  return _bouncePadTex;
}

let _chevronSignTex: THREE.CanvasTexture | null = null;
function getChevronSignTex(): THREE.CanvasTexture {
  if (_chevronSignTex) return _chevronSignTex;
  _chevronSignTex = canvasTexture(128, 128, (ctx, w, h) => {
    ctx.fillStyle = '#ffc933';
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = '#1b1b2f';
    ctx.lineWidth = 10;
    ctx.strokeRect(5, 5, w - 10, h - 10);
    ctx.fillStyle = '#ff3d5a';
    ctx.beginPath();
    ctx.moveTo(w * 0.25, h * 0.2);
    ctx.lineTo(w * 0.72, h * 0.5);
    ctx.lineTo(w * 0.25, h * 0.8);
    ctx.lineTo(w * 0.42, h * 0.5);
    ctx.closePath();
    ctx.fill();
  });
  return _chevronSignTex;
}

interface SharedMats {
  road: THREE.MeshStandardMaterial;
  roadSide: THREE.MeshStandardMaterial;
  curb: THREE.MeshStandardMaterial;
  laneLine: THREE.MeshBasicMaterial;
  sunny: THREE.MeshStandardMaterial;
  pink: THREE.MeshStandardMaterial;
  red: THREE.MeshStandardMaterial;
  cyan: THREE.MeshStandardMaterial;
  mint: THREE.MeshStandardMaterial;
  gold: THREE.MeshStandardMaterial;
  white: THREE.MeshStandardMaterial;
  dark: THREE.MeshStandardMaterial;
  checker: THREE.MeshStandardMaterial;
}

let _shared: SharedMats | null = null;
function mats(): SharedMats {
  if (_shared) return _shared;
  const roadTex = roadTexture();
  roadTex.repeat.set(2.5, 3);
  _shared = {
    road: toyMaterial(0xffffff, { roughness: 0.52, map: roadTex }),
    roadSide: toyMaterial(0x5b4bc4, { roughness: 0.48, clearcoat: 0.25 }),
    curb: toyMaterial(0xffffff, { roughness: 0.35, clearcoat: 0.4, map: getCurbTex() }),
    laneLine: basicMaterial(0xffffff, { opacity: 0.85, polygonOffset: true }),
    sunny: toyMaterial(PALETTE.sunny, { roughness: 0.32, clearcoat: 0.45 }),
    pink: toyMaterial(PALETTE.hotPink, { roughness: 0.3, clearcoat: 0.5 }),
    red: toyMaterial(PALETTE.candyRed, { roughness: 0.3, clearcoat: 0.5 }),
    cyan: toyMaterial(PALETTE.cartTeal, { roughness: 0.3, clearcoat: 0.5 }),
    mint: toyMaterial(PALETTE.mint, { roughness: 0.38, clearcoat: 0.35 }),
    gold: toyMaterial(PALETTE.gold, { roughness: 0.22, metalness: 0.65, clearcoat: 0.7 }),
    white: toyMaterial(PALETTE.white, { roughness: 0.38, clearcoat: 0.3 }),
    dark: toyMaterial(0x252240, { roughness: 0.45 }),
    checker: toyMaterial(0xffffff, { roughness: 0.42, map: checkerTexture(12, 2) }),
  };
  return _shared;
}

/* ------------------------------------------------------------------ */
/*  Custom geometries: Arc Prism (for CurveL/CurveR) & Ramp Wedge      */
/* ------------------------------------------------------------------ */

const SLAB_THICK = 1.1;
const CURB_W = 0.65;
const CURB_H = 0.36;

/**
 * Creates a smooth 90-degree curved prism geometry for CurveL (center (-6, +6))
 * or CurveR (center (+6, +6)) with verified outward normals & road-following UVs.
 */
function createArcPrismGeo(
  innerR: number,
  outerR: number,
  yBot: number,
  yTop: number,
  segs: number,
  isRight: boolean,
  uvScaleU = 0.35,
  uvScaleV = 0.35,
): THREE.BufferGeometry {
  const pos: number[] = [];
  const uvs: number[] = [];
  const cx = isRight ? TILE_SIZE / 2 : -TILE_SIZE / 2;
  const cz = TILE_SIZE / 2;
  const sign = isRight ? -1 : 1;

  const pt = (r: number, a: number, y: number): [number, number, number] => [
    cx + sign * r * Math.cos(a),
    y,
    cz - r * Math.sin(a),
  ];

  const pushTri = (
    p0: [number, number, number],
    p1: [number, number, number],
    p2: [number, number, number],
    uv0: [number, number],
    uv1: [number, number],
    uv2: [number, number],
  ) => {
    if (isRight) {
      // Flip winding on mirror so outward normals stay positive
      pos.push(...p0, ...p2, ...p1);
      uvs.push(...uv0, ...uv2, ...uv1);
    } else {
      pos.push(...p0, ...p1, ...p2);
      uvs.push(...uv0, ...uv1, ...uv2);
    }
  };

  const midR = (innerR + outerR) * 0.5;
  const arcLen = midR * (Math.PI / 2);

  for (let i = 0; i < segs; i++) {
    const t0 = i / segs;
    const t1 = (i + 1) / segs;
    const a0 = t0 * (Math.PI / 2);
    const a1 = t1 * (Math.PI / 2);

    const tIn0 = pt(innerR, a0, yTop);
    const tOut0 = pt(outerR, a0, yTop);
    const tIn1 = pt(innerR, a1, yTop);
    const tOut1 = pt(outerR, a1, yTop);

    const bIn0 = pt(innerR, a0, yBot);
    const bOut0 = pt(outerR, a0, yBot);
    const bIn1 = pt(innerR, a1, yBot);
    const bOut1 = pt(outerR, a1, yBot);

    const v0 = t0 * arcLen * uvScaleV;
    const v1 = t1 * arcLen * uvScaleV;
    const u0 = 0;
    const u1 = (outerR - innerR) * uvScaleU;

    // Top face (+Y)
    pushTri(tIn0, tOut0, tOut1, [u0, v0], [u1, v0], [u1, v1]);
    pushTri(tIn0, tOut1, tIn1, [u0, v0], [u1, v1], [u0, v1]);

    // Bottom face (-Y)
    pushTri(bIn0, bOut1, bOut0, [u0, v0], [u1, v1], [u1, v0]);
    pushTri(bIn0, bIn1, bOut1, [u0, v0], [u0, v1], [u1, v1]);

    // Outer wall (pointing away from center)
    pushTri(bOut0, tOut1, tOut0, [v0, 0], [v1, 1], [v0, 1]);
    pushTri(bOut0, bOut1, tOut1, [v0, 0], [v1, 0], [v1, 1]);

    // Inner wall (pointing toward center)
    pushTri(bIn0, tIn0, tIn1, [v0, 0], [v0, 1], [v1, 1]);
    pushTri(bIn0, tIn1, bIn1, [v0, 0], [v1, 1], [v1, 0]);
  }

  // Entry end cap (a = 0)
  {
    const tIn = pt(innerR, 0, yTop);
    const tOut = pt(outerR, 0, yTop);
    const bIn = pt(innerR, 0, yBot);
    const bOut = pt(outerR, 0, yBot);
    pushTri(bIn, bOut, tOut, [0, 0], [1, 0], [1, 1]);
    pushTri(bIn, tOut, tIn, [0, 0], [1, 1], [0, 1]);
  }
  // Exit end cap (a = PI/2)
  {
    const a = Math.PI / 2;
    const tIn = pt(innerR, a, yTop);
    const tOut = pt(outerR, a, yTop);
    const bIn = pt(innerR, a, yBot);
    const bOut = pt(outerR, a, yBot);
    pushTri(bIn, tOut, bOut, [0, 0], [1, 1], [1, 0]);
    pushTri(bIn, tIn, tOut, [0, 0], [0, 1], [1, 1]);
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.computeVertexNormals();
  return geo;
}

/**
 * Exact sloped box rising from y0 at z=+6 to y1 at z=-6, extruded downward by thickness.
 */
function createSlopedSlabGeo(
  xMin: number,
  xMax: number,
  zFront: number,
  zBack: number,
  yFrontTop: number,
  yBackTop: number,
  thickness: number,
): THREE.BufferGeometry {
  const pos: number[] = [];
  const uvs: number[] = [];

  const pushQuad = (
    a: [number, number, number],
    b: [number, number, number],
    c: [number, number, number],
    d: [number, number, number],
    uMax = 1,
    vMax = 1,
  ) => {
    pos.push(...a, ...b, ...c, ...a, ...c, ...d);
    uvs.push(0, 0, uMax, 0, uMax, vMax, 0, 0, uMax, vMax, 0, vMax);
  };

  const ftl: [number, number, number] = [xMin, yFrontTop, zFront];
  const ftr: [number, number, number] = [xMax, yFrontTop, zFront];
  const btl: [number, number, number] = [xMin, yBackTop, zBack];
  const btr: [number, number, number] = [xMax, yBackTop, zBack];

  const fbl: [number, number, number] = [xMin, yFrontTop - thickness, zFront];
  const fbr: [number, number, number] = [xMax, yFrontTop - thickness, zFront];
  const bbl: [number, number, number] = [xMin, yBackTop - thickness, zBack];
  const bbr: [number, number, number] = [xMax, yBackTop - thickness, zBack];

  const w = xMax - xMin;
  const len = Math.hypot(zFront - zBack, yBackTop - yFrontTop);

  // Top (+Y normal)
  pushQuad(ftl, ftr, btr, btl, w * 0.25, len * 0.25);
  // Bottom (-Y normal)
  pushQuad(fbr, fbl, bbl, bbr, 1, 1);
  // Front (+Z normal)
  pushQuad(fbl, fbr, ftr, ftl, 1, 1);
  // Back (-Z normal)
  pushQuad(bbr, bbl, btl, btr, 1, 1);
  // Left (-X normal)
  pushQuad(bbl, fbl, ftl, btl, len * 0.25, 1);
  // Right (+X normal)
  pushQuad(fbr, bbr, btr, ftr, len * 0.25, 1);

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.computeVertexNormals();
  return geo;
}

/* ------------------------------------------------------------------ */
/*  Reusable Straight Road Deck Base                                   */
/* ------------------------------------------------------------------ */

function buildFlatBase(group: THREE.Group, includeCenterDashes = true): void {
  const m = mats();

  // Main road slab: top exactly at y=0, bottom at y=-SLAB_THICK
  const deckGeo = new THREE.BoxGeometry(ROAD_WIDTH, SLAB_THICK, TILE_SIZE);
  const deckMats = [m.roadSide, m.roadSide, m.road, m.roadSide, m.roadSide, m.roadSide];
  group.add(mk(deckGeo, deckMats, 0, -SLAB_THICK / 2, 0));

  // Cheerful chunky toy underside accent trim
  group.add(mk(new THREE.BoxGeometry(ROAD_WIDTH + 0.3, 0.26, TILE_SIZE - 0.12), m.sunny, 0, -SLAB_THICK - 0.08, 0));

  // Candy-striped raised side curbs at x = ±4.6..±5.25
  const curbGeo = new THREE.BoxGeometry(CURB_W, CURB_H + 0.55, TILE_SIZE);
  for (const sx of [-1, 1]) {
    group.add(
      mk(
        curbGeo,
        m.curb,
        sx * (ROAD_HALF_WIDTH + CURB_W / 2),
        CURB_H - (CURB_H + 0.55) / 2,
        0,
      ),
    );
  }

  // Crisp dashed center lane markings
  if (includeCenterDashes) {
    const dashGeo = new THREE.PlaneGeometry(0.28, 2.2);
    dashGeo.rotateX(-Math.PI / 2);
    for (const z of [-3.6, 0, 3.6]) {
      group.add(mk(dashGeo, m.laneLine, 0, 0.015, z, false, false));
    }
  }
}

/* ------------------------------------------------------------------ */
/*  Tile Builders                                                      */
/* ------------------------------------------------------------------ */

type TileAnimFn = (time: number) => void;

function buildStartTile(group: THREE.Group, anims: TileAnimFn[]): void {
  const m = mats();
  buildFlatBase(group, false);

  // Starting grid checkered strip + starting box brackets
  const stripGeo = new THREE.PlaneGeometry(ROAD_WIDTH - 0.2, 1.8);
  stripGeo.rotateX(-Math.PI / 2);
  group.add(mk(stripGeo, m.checker, 0, 0.015, -3.4, false, true));

  // Inflatable candy-striped START arch gate spanning x=±5.15
  const archZ = -3.4;
  const pillarGeo = new THREE.CylinderGeometry(0.55, 0.65, 6.2, 14);
  for (const sx of [-1, 1]) {
    group.add(mk(pillarGeo, m.curb, sx * 5.15, 3.1, archZ));
    group.add(mk(new THREE.CylinderGeometry(0.76, 0.84, 0.7, 14), m.cyan, sx * 5.15, 0.35, archZ));
    group.add(mk(new THREE.SphereGeometry(0.68, 14, 12), m.sunny, sx * 5.15, 6.25, archZ));
  }

  // Top inflatable arch beam
  const topBeam = mk(new THREE.CapsuleGeometry(0.5, 9.6, 8, 14), m.cyan, 0, 6.25, archZ);
  topBeam.rotation.z = Math.PI / 2;
  group.add(topBeam);

  // Crisp START banner board
  const startBannerMat = toyMaterial(0xffffff, {
    roughness: 0.3,
    map: bannerTexture('START · 出发!', PALETTE.cartTeal, 0xffffff, 0x1b1b2f),
    owned: true,
  });
  const banner = mk(new THREE.BoxGeometry(8.8, 1.55, 0.24), startBannerMat, 0, 5.4, archZ);
  group.add(banner);

  // Floating colorful glossy balloons bobbing above both arch corners
  const balloonColors = [PALETTE.hotPink, PALETTE.sunny, PALETTE.cyan, PALETTE.mint];
  const balloons: Array<{ obj: THREE.Group; baseY: number; phase: number }> = [];
  for (const sx of [-1, 1]) {
    for (let i = 0; i < 3; i++) {
      const bGroup = new THREE.Group();
      const bx = sx * (5.15 + (i - 1) * 0.65);
      const by = 7.7 + (i % 2) * 0.65;
      const bz = archZ + (i - 1) * 0.45;
      bGroup.position.set(bx, by, bz);

      const bMat = toyMaterial(balloonColors[(i + (sx > 0 ? 1 : 0)) % balloonColors.length], {
        roughness: 0.16,
        clearcoat: 0.9,
      });
      const bulb = mk(new THREE.SphereGeometry(0.52, 14, 12), bMat, 0, 0, 0);
      bulb.scale.set(0.92, 1.12, 0.92);
      bGroup.add(bulb);

      const string = mk(new THREE.CylinderGeometry(0.02, 0.02, 1.2, 6), m.white, 0, -0.9, 0, false, false);
      bGroup.add(string);

      group.add(bGroup);
      balloons.push({ obj: bGroup, baseY: by, phase: i * 1.4 + sx });
    }
  }

  anims.push((time: number) => {
    for (const b of balloons) {
      b.obj.position.y = b.baseY + Math.sin(time * 2.2 + b.phase) * 0.24;
      b.obj.rotation.z = Math.sin(time * 1.7 + b.phase) * 0.08;
    }
  });
}

function buildFinishTile(group: THREE.Group, anims: TileAnimFn[]): void {
  const m = mats();
  buildFlatBase(group, false);

  // Wide checkered finish line strip across center
  const stripGeo = new THREE.PlaneGeometry(ROAD_WIDTH - 0.1, 2.4);
  stripGeo.rotateX(-Math.PI / 2);
  group.add(mk(stripGeo, m.checker, 0, 0.018, 0, false, true));

  // Grand golden FINISH trophy arch at z=0
  const pillarGeo = new THREE.CylinderGeometry(0.55, 0.72, 6.8, 16);
  const flags: Array<{ mesh: THREE.Mesh; phase: number }> = [];
  const flagGeo = new THREE.BoxGeometry(1.4, 0.72, 0.08);
  flagGeo.translate(0.7, 0, 0);

  for (const sx of [-1, 1]) {
    group.add(mk(pillarGeo, m.gold, sx * 5.2, 3.4, 0));
    group.add(mk(new THREE.CylinderGeometry(0.86, 0.96, 0.8, 16), m.pink, sx * 5.2, 0.4, 0));
    // Crown ring near top
    const ring = mk(new THREE.TorusGeometry(0.72, 0.14, 10, 18), m.pink, sx * 5.2, 6.75, 0);
    ring.rotation.x = Math.PI / 2;
    group.add(ring);
    // Spinning star finial
    const finial = mk(new THREE.OctahedronGeometry(0.62, 0), m.sunny, sx * 5.2, 7.6, 0);
    group.add(finial);
    anims.push((time: number) => {
      finial.rotation.y = time * 2.2 * sx;
      finial.position.y = 7.6 + Math.sin(time * 3 + sx) * 0.14;
    });

    // Waving pennant flag on top outside of each tower
    const flag = mk(flagGeo, sx > 0 ? m.pink : m.cyan, sx * 5.2, 6.3, 0);
    flag.rotation.y = sx > 0 ? 0 : Math.PI;
    group.add(flag);
    flags.push({ mesh: flag, phase: sx * 1.5 });
  }

  // Grand golden arched beam
  const topBeam = mk(new THREE.CapsuleGeometry(0.52, 9.8, 8, 14), m.gold, 0, 6.65, 0);
  topBeam.rotation.z = Math.PI / 2;
  group.add(topBeam);

  // FINISH banner board
  const finishBannerMat = toyMaterial(0xffffff, {
    roughness: 0.25,
    map: bannerTexture('FINISH · 终点!', PALETTE.sunny, 0x1b1b2f, 0xffffff),
    owned: true,
  });
  group.add(mk(new THREE.BoxGeometry(9.0, 1.65, 0.26), finishBannerMat, 0, 5.75, 0));

  // Garland of mini pennants hanging below banner
  const garlandCols = [m.pink, m.cyan, m.mint, m.red, m.sunny];
  for (let i = -3; i <= 3; i++) {
    const p = mk(
      new THREE.ConeGeometry(0.32, 0.68, 3),
      garlandCols[(i + 7) % garlandCols.length],
      i * 1.18,
      4.55,
      0,
    );
    p.rotation.x = Math.PI;
    group.add(p);
  }

  anims.push((time: number) => {
    for (const f of flags) {
      f.mesh.rotation.z = Math.sin(time * 5.5 + f.phase) * 0.16;
    }
  });
}

function buildCurveTile(group: THREE.Group, isRight: boolean): void {
  const m = mats();
  const innerR = TILE_SIZE / 2 - ROAD_HALF_WIDTH; // 1.4
  const outerR = TILE_SIZE / 2 + ROAD_HALF_WIDTH; // 10.6
  const segs = 24;

  // Main curved road deck
  const deckGeo = createArcPrismGeo(innerR, outerR, -SLAB_THICK, 0, segs, isRight, 0.25, 0.25);
  group.add(mk(deckGeo, m.road, 0, 0, 0));

  // Underside yellow Lego trim band
  const underGeo = createArcPrismGeo(innerR - 0.1, outerR + 0.1, -SLAB_THICK - 0.22, -SLAB_THICK, segs, isRight);
  group.add(mk(underGeo, m.sunny, 0, 0, 0));

  // Inner & outer candy-striped curbs
  const innerCurbGeo = createArcPrismGeo(
    Math.max(0.45, innerR - CURB_W),
    innerR,
    -0.55,
    CURB_H,
    segs,
    isRight,
    0.5,
    0.5,
  );
  group.add(mk(innerCurbGeo, m.curb, 0, 0, 0));

  const outerCurbGeo = createArcPrismGeo(
    outerR,
    outerR + CURB_W,
    -0.55,
    CURB_H,
    segs,
    isRight,
    0.5,
    0.5,
  );
  group.add(mk(outerCurbGeo, m.curb, 0, 0, 0));

  // Smooth center dashed lane arc at r = 6
  const cx = isRight ? TILE_SIZE / 2 : -TILE_SIZE / 2;
  const cz = TILE_SIZE / 2;
  const sign = isRight ? -1 : 1;
  const dashGeo = new THREE.PlaneGeometry(0.28, 1.85);
  dashGeo.rotateX(-Math.PI / 2);

  for (let i = 0; i < 4; i++) {
    const a = ((i + 0.5) / 4) * (Math.PI / 2);
    const dx = cx + sign * 6 * Math.cos(a);
    const dz = cz - 6 * Math.sin(a);
    const dash = mk(dashGeo, m.laneLine, dx, 0.015, dz, false, false);
    dash.rotation.y = isRight ? -a : a;
    group.add(dash);
  }

  // Cheerful outer curve chevron arrow guideposts so players read upcoming turns!
  const signMat = toyMaterial(0xffffff, { roughness: 0.35, map: getChevronSignTex() });
  for (const frac of [0.28, 0.5, 0.72]) {
    const a = frac * (Math.PI / 2);
    const r = outerR + CURB_W * 0.55;
    const sx = cx + sign * r * Math.cos(a);
    const sz = cz - r * Math.sin(a);
    const post = new THREE.Group();
    post.position.set(sx, CURB_H, sz);
    post.lookAt(cx, CURB_H, cz);

    post.add(mk(new THREE.CylinderGeometry(0.08, 0.08, 1.15, 8), m.white, 0, 0.58, 0));
    const board = mk(new THREE.BoxGeometry(1.15, 0.9, 0.14), signMat, 0, 1.28, 0);
    if (!isRight) board.scale.x = -1;
    post.add(board);
    group.add(post);
  }
}

function buildRampTile(group: THREE.Group): void {
  const m = mats();

  // Exact sloped deck from y=0 at z=+6 to y=+4 at z=-6
  const slabGeo = createSlopedSlabGeo(
    -ROAD_HALF_WIDTH,
    ROAD_HALF_WIDTH,
    TILE_SIZE / 2,
    -TILE_SIZE / 2,
    0,
    ELEVATION_STEP,
    SLAB_THICK,
  );
  group.add(mk(slabGeo, m.road, 0, 0, 0));

  // Matching sloped candy-striped side curbs
  for (const sx of [-1, 1]) {
    const x0 = sx < 0 ? -ROAD_HALF_WIDTH - CURB_W : ROAD_HALF_WIDTH;
    const x1 = sx < 0 ? -ROAD_HALF_WIDTH : ROAD_HALF_WIDTH + CURB_W;
    const curbGeo = createSlopedSlabGeo(
      x0,
      x1,
      TILE_SIZE / 2,
      -TILE_SIZE / 2,
      CURB_H,
      ELEVATION_STEP + CURB_H,
      CURB_H + 0.55,
    );
    group.add(mk(curbGeo, m.curb, 0, 0, 0));
  }

  // Cheerful toy structural support pillars at the elevated (-Z) end
  for (const sx of [-1, 1]) {
    group.add(mk(new THREE.CylinderGeometry(0.42, 0.52, ELEVATION_STEP, 12), m.sunny, sx * 4.2, ELEVATION_STEP / 2 - SLAB_THICK / 2, -4.8));
    group.add(mk(new THREE.CylinderGeometry(0.32, 0.4, ELEVATION_STEP * 0.5, 10), m.cyan, sx * 4.2, ELEVATION_STEP * 0.25 - SLAB_THICK / 2, 0));
  }

  // Bold chevron decal lying flush on the sloped surface
  const slopeLen = Math.hypot(TILE_SIZE, ELEVATION_STEP);
  const slopeAngle = Math.atan2(ELEVATION_STEP, TILE_SIZE);
  const decalMat = basicMaterial(0xffffff, {
    opacity: 0.94,
    map: getRampDecalTex(),
    polygonOffset: true,
  });
  const decalGeo = new THREE.PlaneGeometry(4.4, slopeLen * 0.86);
  decalGeo.rotateX(-Math.PI / 2);
  const decal = mk(decalGeo, decalMat, 0, ELEVATION_STEP * 0.5 + 0.03, 0, false, false);
  decal.rotation.x = slopeAngle;
  group.add(decal);
}

function buildBoostTile(group: THREE.Group, anims: TileAnimFn[]): void {
  const m = mats();
  buildFlatBase(group, false);

  // Sleek dark-navy recessed speed pad frame
  group.add(mk(new THREE.BoxGeometry(5.6, 0.08, 10.6), m.dark, 0, 0.02, 0, false, true));

  // Glowing cyan side light strips
  const railGlowMat = toyMaterial(0x38e8ff, {
    roughness: 0.15,
    emissive: 0x38e8ff,
    emissiveIntensity: 1.5,
  });
  for (const sx of [-1, 1]) {
    group.add(mk(new THREE.BoxGeometry(0.24, 0.14, 10.4), railGlowMat, sx * 2.85, 0.07, 0, false, false));
  }

  // 4 glowing animated forward chevron bars (-Z direction!)
  const chevronShape = new THREE.Shape();
  chevronShape.moveTo(0, 1.05);
  chevronShape.lineTo(1.85, -0.35);
  chevronShape.lineTo(1.35, -0.85);
  chevronShape.lineTo(0, 0.18);
  chevronShape.lineTo(-1.35, -0.85);
  chevronShape.lineTo(-1.85, -0.35);
  chevronShape.closePath();

  const chevronGeo = new THREE.ExtrudeGeometry(chevronShape, { depth: 0.07, bevelEnabled: false });
  chevronGeo.rotateX(-Math.PI / 2);

  const chevMats: THREE.MeshStandardMaterial[] = [];
  const zSlots = [3.6, 1.2, -1.2, -3.6];
  for (let i = 0; i < zSlots.length; i++) {
    const cm = toyMaterial(0x38e8ff, {
      roughness: 0.15,
      emissive: 0x38e8ff,
      emissiveIntensity: 1.4,
      owned: true,
    });
    chevMats.push(cm);
    group.add(mk(chevronGeo, cm, 0, 0.05, zSlots[i], false, false));
  }

  const colCyan = new THREE.Color(0x38e8ff);
  const colGold = new THREE.Color(0xffdc40);

  anims.push((time: number) => {
    for (let i = 0; i < chevMats.length; i++) {
      // Forward scrolling wave from z=+3.6 (i=0) to z=-3.6 (i=3)
      const wave = 0.5 + 0.5 * Math.sin(time * 9.5 - i * 1.45);
      chevMats[i].color.copy(colCyan).lerp(colGold, wave);
      chevMats[i].emissive.copy(chevMats[i].color);
      chevMats[i].emissiveIntensity = 0.85 + wave * 1.65;
    }
  });
}

function buildHammerTile(group: THREE.Group, tile: TilePlacement, anims: TileAnimFn[]): void {
  const m = mats();
  buildFlatBase(group, true);

  // Giant toy-box overhead gantry frame at z=0, pivot height y=6.5
  const pivotY = 6.5;
  for (const sx of [-1, 1]) {
    group.add(mk(new THREE.CylinderGeometry(0.46, 0.56, pivotY + 0.4, 14), m.sunny, sx * 5.2, (pivotY + 0.4) / 2, 0));
    group.add(mk(new THREE.BoxGeometry(1.15, 0.9, 1.45), m.red, sx * 5.2, 0.45, 0));
    group.add(mk(new THREE.SphereGeometry(0.62, 12, 10), m.red, sx * 5.2, pivotY + 0.35, 0));
  }

  // Overhead horizontal gantry axle bar
  const axle = mk(new THREE.CylinderGeometry(0.42, 0.42, 10.6, 14), m.sunny, 0, pivotY + 0.35, 0);
  axle.rotation.z = Math.PI / 2;
  group.add(axle);

  // Center pivot hub housing
  const hub = mk(new THREE.CylinderGeometry(0.68, 0.68, 1.15, 16), m.dark, 0, pivotY, 0);
  hub.rotation.x = Math.PI / 2;
  group.add(hub);

  // Swinging Hammer pivoting around (0, 6.5, 0) in X-Y plane!
  const hammerPivot = new THREE.Group();
  hammerPivot.position.set(0, pivotY, 0);
  group.add(hammerPivot);

  // Chunky white/yellow shaft hanging down from pivot (0,0,0) to y = -5.4
  hammerPivot.add(mk(new THREE.CylinderGeometry(0.24, 0.28, 5.3, 12), m.white, 0, -2.65, 0));
  hammerPivot.add(mk(new THREE.CylinderGeometry(0.32, 0.32, 0.55, 12), m.sunny, 0, -3.6, 0));

  // Big padded candy-red & sunny-yellow barrel hammer head centered at y = -5.4 (exact physics L=5.4!)
  const headMat = toyMaterial(0xffffff, {
    roughness: 0.32,
    clearcoat: 0.55,
    map: getHammerHeadTex(),
  });
  const head = mk(new THREE.CylinderGeometry(1.08, 1.08, 2.5, 20), headMat, 0, -5.4, 0);
  head.rotation.z = Math.PI / 2;
  hammerPivot.add(head);

  // Soft glossy white rounded bumper end caps
  for (const sx of [-1, 1]) {
    const cap = mk(new THREE.SphereGeometry(1.06, 16, 12), m.white, sx * 1.24, -5.4, 0);
    cap.scale.set(0.32, 1.0, 1.0);
    hammerPivot.add(cap);
  }

  // CRITICAL EXACT PHYSICS SYNC
  const phase = tile.gx * 1.7 + tile.gz * 2.3;
  anims.push((time: number) => {
    hammerPivot.rotation.z = Math.sin(time * 2.4 + phase) * 1.15;
  });
}

function buildBounceTile(group: THREE.Group, tile: TilePlacement, anims: TileAnimFn[]): void {
  const m = mats();
  buildFlatBase(group, false);

  const radius = 3.2;

  // Base metallic collar ring on road
  group.add(mk(new THREE.CylinderGeometry(radius + 0.25, radius + 0.4, 0.16, 28), m.dark, 0, 0.08, 0));

  // Coiled yellow springs arranged under the pad
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    const sx = Math.cos(a) * (radius * 0.68);
    const sz = Math.sin(a) * (radius * 0.68);
    group.add(mk(new THREE.CylinderGeometry(0.26, 0.26, 0.42, 10), m.sunny, sx, 0.25, sz));
  }

  // Springy pink/yellow bullseye trampoline cushion (pulses visually!)
  const padGroup = new THREE.Group();
  padGroup.position.set(0, 0.42, 0);
  group.add(padGroup);

  const padTopMat = toyMaterial(0xffffff, {
    roughness: 0.25,
    clearcoat: 0.65,
    map: getBouncePadTex(),
  });
  const padSideMat = toyMaterial(PALETTE.hotPink, {
    roughness: 0.28,
    clearcoat: 0.55,
  });
  const cushion = mk(
    new THREE.CylinderGeometry(radius, radius * 1.04, 0.34, 32),
    [padSideMat, padTopMat, padSideMat],
    0,
    0,
    0,
  );
  padGroup.add(cushion);

  // Soft glossy yellow bumper torus rim around trampoline
  const rim = mk(new THREE.TorusGeometry(radius, 0.22, 12, 32), m.sunny, 0, 0.05, 0);
  rim.rotation.x = Math.PI / 2;
  padGroup.add(rim);

  // Glowing halo ring hovering just above pad
  const haloMat = basicMaterial(0xff80c0, {
    opacity: 0.65,
    additive: true,
    side: THREE.DoubleSide,
    depthWrite: false,
    owned: true,
  });
  const halo = mk(new THREE.RingGeometry(radius * 0.72, radius * 0.96, 32), haloMat, 0, 0.3, 0, false, false);
  halo.rotation.x = -Math.PI / 2;
  padGroup.add(halo);

  const phase = tile.gx * 1.1 + tile.gz * 1.7;
  anims.push((time: number) => {
    const pulse = Math.sin(time * 4.5 + phase);
    padGroup.position.y = 0.42 + pulse * 0.09;
    padGroup.scale.set(1 + pulse * 0.035, 1 - pulse * 0.06, 1 + pulse * 0.035);
    halo.position.y = 0.28 + Math.max(0, pulse) * 0.32;
    haloMat.opacity = 0.35 + (0.5 + 0.5 * pulse) * 0.45;
  });
}

function buildRollerTile(group: THREE.Group, tile: TilePlacement, anims: TileAnimFn[]): void {
  const m = mats();
  buildFlatBase(group, true);

  // Sleek side slide rails along x = ±4.45 spanning z ∈ [-4.2, +4.2]
  for (const sx of [-1, 1]) {
    group.add(mk(new THREE.BoxGeometry(0.28, 0.26, 8.6), m.dark, sx * 4.45, 0.13, 0));
    group.add(mk(new THREE.CylinderGeometry(0.1, 0.1, 8.4, 10), m.sunny, sx * 4.45, 0.34, 0));
    // End bumper stoppers
    for (const sz of [-4.2, 4.2]) {
      group.add(mk(new THREE.BoxGeometry(0.45, 0.55, 0.45), m.red, sx * 4.45, 0.28, sz));
    }
  }

  // Sliding & spinning candy-striped obstacle roller at y = 0.95, radius = 0.9, spanning X = ±4.2!
  const rollerGroup = new THREE.Group();
  rollerGroup.position.set(0, 0.95, 0);
  group.add(rollerGroup);

  const rollerMat = toyMaterial(0xffffff, {
    roughness: 0.26,
    clearcoat: 0.65,
    map: getRollerTex(),
  });
  const cyl = mk(new THREE.CylinderGeometry(0.9, 0.9, 8.4, 24), rollerMat, 0, 0, 0);
  cyl.rotation.z = Math.PI / 2;
  rollerGroup.add(cyl);

  // End cap hubs + sliding carrier brackets
  for (const sx of [-1, 1]) {
    const cap = mk(new THREE.CylinderGeometry(0.95, 0.95, 0.22, 20), m.sunny, sx * 4.22, 0, 0);
    cap.rotation.z = Math.PI / 2;
    rollerGroup.add(cap);
    rollerGroup.add(mk(new THREE.BoxGeometry(0.32, 0.95, 0.72), m.cyan, sx * 4.45, -0.35, 0));
  }

  // CRITICAL EXACT PHYSICS SYNC:
  // zOffset = Math.sin(time * 2.2 + (gx*1.3 + gz*1.9)) * 3.0
  const phase = tile.gx * 1.3 + tile.gz * 1.9;
  anims.push((time: number) => {
    rollerGroup.position.z = Math.sin(time * 2.2 + phase) * 3.0;
    cyl.rotation.x = time * 4.5;
  });
}

function buildSingleTile(tile: TilePlacement, anims: TileAnimFn[]): THREE.Group {
  const g = new THREE.Group();
  switch (tile.type) {
    case 'straight':
      buildFlatBase(g, true);
      break;
    case 'start':
      buildStartTile(g, anims);
      break;
    case 'finish':
      buildFinishTile(g, anims);
      break;
    case 'curveL':
      buildCurveTile(g, false);
      break;
    case 'curveR':
      buildCurveTile(g, true);
      break;
    case 'ramp':
      buildRampTile(g);
      break;
    case 'boost':
      buildBoostTile(g, anims);
      break;
    case 'hammer':
      buildHammerTile(g, tile, anims);
      break;
    case 'bounce':
      buildBounceTile(g, tile, anims);
      break;
    case 'roller':
      buildRollerTile(g, tile, anims);
      break;
  }
  return g;
}

/* ------------------------------------------------------------------ */
/*  Public Exports                                                     */
/* ------------------------------------------------------------------ */

export function buildTrackScene(track: TrackData): BuiltTrackVisuals {
  const group = new THREE.Group();
  group.name = `track-${track.id}`;
  const anims: TileAnimFn[] = [];

  for (const tile of track.tiles) {
    const tileObj = buildSingleTile(tile, anims);
    tileObj.position.set(
      tile.gx * TILE_SIZE,
      tile.gy * ELEVATION_STEP,
      tile.gz * TILE_SIZE,
    );
    tileObj.rotation.y = -tile.rot * (Math.PI / 2);
    group.add(tileObj);
  }

  return {
    group,
    update(time: number) {
      for (let i = 0; i < anims.length; i++) {
        anims[i](time);
      }
    },
    dispose() {
      disposeObject(group);
      group.clear();
    },
  };
}

export function createTilePreviewMesh(type: TileType): THREE.Group {
  const dummyAnims: TileAnimFn[] = [];
  const sampleTile: TilePlacement = { gx: 0, gy: 0, gz: 0, type, rot: 0 };
  const preview = buildSingleTile(sampleTile, dummyAnims);

  // Convert all meshes to a glowing semi-transparent cyan-mint preview hologram
  const holoMat = new THREE.MeshStandardMaterial({
    color: 0x52f2ff,
    emissive: 0x1fc8d8,
    emissiveIntensity: 0.65,
    roughness: 0.25,
    transparent: true,
    opacity: 0.58,
    depthWrite: false,
  });
  holoMat.userData.owned = true;

  preview.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (mesh.isMesh) {
      // Dispose any owned per-tile material created during preview construction
      const prevMat = mesh.material as THREE.Material | THREE.Material[];
      const arr = Array.isArray(prevMat) ? prevMat : [prevMat];
      for (const pm of arr) {
        if (pm.userData.owned) {
          const anyM = pm as THREE.MeshBasicMaterial;
          if (anyM.map && anyM.map.userData.owned) anyM.map.dispose();
          pm.dispose();
        }
      }
      mesh.material = holoMat;
      mesh.castShadow = false;
      mesh.receiveShadow = false;
    }
  });

  // Crisp glowing footprint outline box around the 12x12 tile cell
  const half = TILE_SIZE / 2;
  const ringPts = [
    new THREE.Vector3(-half, 0.08, -half),
    new THREE.Vector3(half, 0.08, -half),
    new THREE.Vector3(half, 0.08, half),
    new THREE.Vector3(-half, 0.08, half),
    new THREE.Vector3(-half, 0.08, -half),
  ];
  const borderGeo = new THREE.BufferGeometry().setFromPoints(ringPts);
  const borderMat = new THREE.LineBasicMaterial({ color: 0xffe066 });
  borderMat.userData.owned = true;
  preview.add(new THREE.Line(borderGeo, borderMat));

  // Clear glowing forward direction arrow pointing toward -Z (rot=0 forward)
  const arrowShape = new THREE.Shape();
  arrowShape.moveTo(0, 1.8);
  arrowShape.lineTo(1.2, 0.3);
  arrowShape.lineTo(0.48, 0.3);
  arrowShape.lineTo(0.48, -1.4);
  arrowShape.lineTo(-0.48, -1.4);
  arrowShape.lineTo(-0.48, 0.3);
  arrowShape.lineTo(-1.2, 0.3);
  arrowShape.closePath();

  const arrowGeo = new THREE.ShapeGeometry(arrowShape);
  arrowGeo.rotateX(-Math.PI / 2);
  const arrowMat = basicMaterial(0xffe066, {
    opacity: 0.9,
    side: THREE.DoubleSide,
    depthWrite: false,
    owned: true,
  });
  const arrow = new THREE.Mesh(arrowGeo, arrowMat);
  arrow.position.set(0, type === 'ramp' ? 2.4 : 0.45, 0);
  preview.add(arrow);

  setShadows(preview, false, false);
  return preview;
}
