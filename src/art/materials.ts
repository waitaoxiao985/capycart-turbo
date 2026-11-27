import * as THREE from 'three';

/* ------------------------------------------------------------------ */
/*  Random / misc                                                      */
/* ------------------------------------------------------------------ */

export function mulberry32(seed: number): () => number {
  let s = seed | 0;
  return () => {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export const PALETTE = {
  capy: 0xb97a45,
  capyLight: 0xd9a469,
  capyDark: 0x8a5530,
  cartTeal: 0x1fc8d8,
  cartDeep: 0x0f9aae,
  sunny: 0xffc933,
  hotPink: 0xff4f8b,
  candyRed: 0xff3d5a,
  white: 0xfff8ef,
  cream: 0xffeccf,
  road: 0x8b7cf6,
  roadDark: 0x5d4fc9,
  mint: 0x7ce8b5,
  sky: 0x59b8ff,
  cyan: 0x38e8ff,
  gold: 0xffc83d,
  magenta: 0xff2fb0,
  violet: 0x9b6bff,
  orange: 0xff8a2a,
} as const;

/* ------------------------------------------------------------------ */
/*  Canvas textures                                                    */
/* ------------------------------------------------------------------ */

export interface CanvasTexOpts {
  repeatX?: number;
  repeatY?: number;
  wrap?: boolean;
  srgb?: boolean;
  owned?: boolean;
}

export function canvasTexture(
  w: number,
  h: number,
  draw: (ctx: CanvasRenderingContext2D, w: number, h: number) => void,
  opts: CanvasTexOpts = {},
): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d')!;
  draw(ctx, w, h);
  const t = new THREE.CanvasTexture(c);
  if (opts.srgb !== false) t.colorSpace = THREE.SRGBColorSpace;
  if (opts.wrap) {
    t.wrapS = THREE.RepeatWrapping;
    t.wrapT = THREE.RepeatWrapping;
  }
  t.repeat.set(opts.repeatX ?? 1, opts.repeatY ?? 1);
  t.anisotropy = 8;
  if (opts.owned) t.userData.owned = true;
  return t;
}

export function css(c: THREE.ColorRepresentation): string {
  return '#' + new THREE.Color(c).getHexString();
}

export function roundRectPath(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number): void {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

/** Seamless chunky stripes along U (optionally diagonal / barber-pole). */
export function stripeTexture(
  c1: THREE.ColorRepresentation,
  c2: THREE.ColorRepresentation,
  pairs: number,
  opts: { diagonal?: boolean; repeatX?: number; repeatY?: number; owned?: boolean } = {},
): THREE.CanvasTexture {
  return canvasTexture(
    256,
    256,
    (ctx, w, h) => {
      ctx.fillStyle = css(c1);
      ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = css(c2);
      const P = w / pairs;
      for (let i = -2; i <= pairs + 1; i++) {
        const x0 = i * P;
        ctx.beginPath();
        if (opts.diagonal) {
          ctx.moveTo(x0, 0);
          ctx.lineTo(x0 + P / 2, 0);
          ctx.lineTo(x0 + P / 2 + P, h);
          ctx.lineTo(x0 + P, h);
        } else {
          ctx.moveTo(x0, 0);
          ctx.lineTo(x0 + P / 2, 0);
          ctx.lineTo(x0 + P / 2, h);
          ctx.lineTo(x0, h);
        }
        ctx.closePath();
        ctx.fill();
      }
      // soft clay highlight band
      const g = ctx.createLinearGradient(0, 0, 0, h);
      g.addColorStop(0, 'rgba(255,255,255,0.0)');
      g.addColorStop(1, 'rgba(0,0,0,0.0)');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, w, h);
    },
    { wrap: true, repeatX: opts.repeatX, repeatY: opts.repeatY, owned: opts.owned },
  );
}

export function checkerTexture(
  cols: number,
  rows: number,
  c1: THREE.ColorRepresentation = 0xffffff,
  c2: THREE.ColorRepresentation = 0x1b1b2f,
  owned = false,
): THREE.CanvasTexture {
  const cell = 32;
  const t = canvasTexture(
    cols * cell,
    rows * cell,
    (ctx) => {
      for (let y = 0; y < rows; y++) {
        for (let x = 0; x < cols; x++) {
          ctx.fillStyle = (x + y) % 2 === 0 ? css(c1) : css(c2);
          ctx.fillRect(x * cell, y * cell, cell, cell);
        }
      }
    },
    { owned },
  );
  t.magFilter = THREE.NearestFilter;
  return t;
}

/** Banner with big chunky text and checkered borders. */
export function bannerTexture(text: string, bg: THREE.ColorRepresentation, fg: THREE.ColorRepresentation, accent: THREE.ColorRepresentation): THREE.CanvasTexture {
  return canvasTexture(
    1024,
    200,
    (ctx, w, h) => {
      const g = ctx.createLinearGradient(0, 0, 0, h);
      g.addColorStop(0, css(new THREE.Color(bg).offsetHSL(0, 0, 0.08)));
      g.addColorStop(1, css(bg));
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, w, h);
      const cs = 25;
      for (let i = 0; i < w / cs; i++) {
        for (let j = 0; j < 2; j++) {
          ctx.fillStyle = (i + j) % 2 === 0 ? '#ffffff' : '#1b1b2f';
          ctx.fillRect(i * cs, j * cs, cs, cs);
          ctx.fillStyle = (i + j) % 2 === 0 ? '#1b1b2f' : '#ffffff';
          ctx.fillRect(i * cs, h - cs * 2 + j * cs, cs, cs);
        }
      }
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.font = '900 118px "Arial Rounded MT Bold", "Trebuchet MS", "Microsoft YaHei", sans-serif';
      ctx.lineJoin = 'round';
      ctx.lineWidth = 22;
      ctx.strokeStyle = css(accent);
      ctx.strokeText(text, w / 2, h / 2 + 4);
      ctx.fillStyle = css(fg);
      ctx.fillText(text, w / 2, h / 2 + 4);
    },
    { owned: true },
  );
}

/** Radial soft glow sprite texture (white, alpha falloff). */
let _glow: THREE.CanvasTexture | null = null;
export function glowTexture(): THREE.CanvasTexture {
  if (_glow) return _glow;
  _glow = canvasTexture(
    128,
    128,
    (ctx, w, h) => {
      const g = ctx.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, w / 2);
      g.addColorStop(0, 'rgba(255,255,255,1)');
      g.addColorStop(0.35, 'rgba(255,255,255,0.55)');
      g.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, w, h);
    },
    {},
  );
  return _glow;
}

/** Road: soft lavender quilt, seamless over 4 world units. */
let _road: THREE.CanvasTexture | null = null;
export function roadTexture(): THREE.CanvasTexture {
  if (_road) return _road;
  const rnd = mulberry32(7);
  _road = canvasTexture(
    256,
    256,
    (ctx, w, h) => {
      ctx.fillStyle = css(PALETTE.road);
      ctx.fillRect(0, 0, w, h);
      // quilt diamonds
      const n = 2;
      const s = w / n;
      for (let i = 0; i < n; i++) {
        for (let j = 0; j < n; j++) {
          const cx = i * s + s / 2;
          const cy = j * s + s / 2;
          ctx.fillStyle = (i + j) % 2 === 0 ? 'rgba(255,255,255,0.10)' : 'rgba(40,20,120,0.10)';
          ctx.beginPath();
          ctx.moveTo(cx, cy - s / 2);
          ctx.lineTo(cx + s / 2, cy);
          ctx.lineTo(cx, cy + s / 2);
          ctx.lineTo(cx - s / 2, cy);
          ctx.closePath();
          ctx.fill();
        }
      }
      ctx.strokeStyle = 'rgba(255,255,255,0.16)';
      ctx.lineWidth = 3;
      ctx.strokeRect(0, 0, w, h);
      // clay specks
      for (let i = 0; i < 260; i++) {
        ctx.fillStyle = rnd() > 0.5 ? 'rgba(255,255,255,0.10)' : 'rgba(30,10,90,0.10)';
        const r = 1 + rnd() * 2.2;
        ctx.beginPath();
        ctx.arc(rnd() * w, rnd() * h, r, 0, Math.PI * 2);
        ctx.fill();
      }
    },
    { wrap: true, repeatX: 0.25, repeatY: 0.25 },
  );
  return _road;
}

/* ------------------------------------------------------------------ */
/*  Sky                                                                */
/* ------------------------------------------------------------------ */

export function skyTexture(sunDir: THREE.Vector3): THREE.CanvasTexture {
  const t = canvasTexture(
    2048,
    1024,
    (ctx, w, h) => {
      const g = ctx.createLinearGradient(0, 0, 0, h);
      g.addColorStop(0.0, '#2f8cf0');
      g.addColorStop(0.22, '#55b0ff');
      g.addColorStop(0.42, '#9ad8ff');
      g.addColorStop(0.5, '#ffeccb');
      g.addColorStop(0.56, '#ffd9d9');
      g.addColorStop(0.75, '#dcc8ff');
      g.addColorStop(1.0, '#b6a2f2');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, w, h);

      // sun glow
      const u = Math.atan2(sunDir.z, sunDir.x) / (Math.PI * 2) + 0.5;
      const v = 0.5 - Math.asin(THREE.MathUtils.clamp(sunDir.y, -1, 1)) / Math.PI;
      const sx = u * w;
      const sy = v * h;
      for (const dx of [-w, 0, w]) {
        const rg = ctx.createRadialGradient(sx + dx, sy, 0, sx + dx, sy, 260);
        rg.addColorStop(0, 'rgba(255,252,230,1)');
        rg.addColorStop(0.1, 'rgba(255,244,200,0.95)');
        rg.addColorStop(0.3, 'rgba(255,230,170,0.35)');
        rg.addColorStop(1, 'rgba(255,230,170,0)');
        ctx.fillStyle = rg;
        ctx.fillRect(0, 0, w, h);
      }

      // soft painted cloud banks near horizon
      const rnd = mulberry32(99);
      for (let i = 0; i < 70; i++) {
        const cx = rnd() * w;
        const cy = h * (0.44 + rnd() * 0.1);
        const cw = 80 + rnd() * 200;
        const ch = 16 + rnd() * 30;
        for (const dx of [-w, 0, w]) {
          const rg = ctx.createRadialGradient(cx + dx, cy, 0, cx + dx, cy, cw);
          rg.addColorStop(0, 'rgba(255,255,255,0.75)');
          rg.addColorStop(1, 'rgba(255,255,255,0)');
          ctx.save();
          ctx.translate(cx + dx, cy);
          ctx.scale(1, ch / cw);
          ctx.translate(-(cx + dx), -cy);
          ctx.fillStyle = rg;
          ctx.fillRect(cx + dx - cw, cy - cw, cw * 2, cw * 2);
          ctx.restore();
        }
      }
    },
    {},
  );
  t.mapping = THREE.EquirectangularReflectionMapping;
  t.wrapS = THREE.RepeatWrapping;
  t.minFilter = THREE.LinearFilter;
  t.generateMipmaps = false;
  return t;
}

/* ------------------------------------------------------------------ */
/*  Materials                                                          */
/* ------------------------------------------------------------------ */

export interface ToyMatOpts {
  roughness?: number;
  metalness?: number;
  clearcoat?: number;
  clearcoatRoughness?: number;
  map?: THREE.Texture | null;
  emissive?: THREE.ColorRepresentation;
  emissiveIntensity?: number;
  transparent?: boolean;
  opacity?: number;
  vertexColors?: boolean;
  envMapIntensity?: number;
  side?: THREE.Side;
  flatShading?: boolean;
  owned?: boolean;
}

/** Soft glossy clay / vinyl toy material. */
export function toyMaterial(color: THREE.ColorRepresentation, o: ToyMatOpts = {}): THREE.MeshStandardMaterial {
  const params: THREE.MeshPhysicalMaterialParameters = {
    color,
    roughness: o.roughness ?? 0.5,
    metalness: o.metalness ?? 0,
    map: o.map ?? null,
    transparent: o.transparent ?? false,
    opacity: o.opacity ?? 1,
    vertexColors: o.vertexColors ?? false,
    envMapIntensity: o.envMapIntensity ?? 0.55,
    side: o.side ?? THREE.FrontSide,
    flatShading: o.flatShading ?? false,
  };
  if (o.emissive !== undefined) {
    params.emissive = new THREE.Color(o.emissive);
    params.emissiveIntensity = o.emissiveIntensity ?? 1;
  }
  let m: THREE.MeshStandardMaterial;
  if (o.clearcoat) {
    params.clearcoat = o.clearcoat;
    params.clearcoatRoughness = o.clearcoatRoughness ?? 0.18;
    m = new THREE.MeshPhysicalMaterial(params);
  } else {
    m = new THREE.MeshStandardMaterial(params);
  }
  if (o.owned) m.userData.owned = true;
  return m;
}

export function basicMaterial(
  color: THREE.ColorRepresentation,
  o: { opacity?: number; additive?: boolean; map?: THREE.Texture | null; side?: THREE.Side; owned?: boolean; depthWrite?: boolean; polygonOffset?: boolean } = {},
): THREE.MeshBasicMaterial {
  const m = new THREE.MeshBasicMaterial({
    color,
    map: o.map ?? null,
    transparent: o.opacity !== undefined || !!o.additive,
    opacity: o.opacity ?? 1,
    blending: o.additive ? THREE.AdditiveBlending : THREE.NormalBlending,
    side: o.side ?? THREE.FrontSide,
    depthWrite: o.depthWrite ?? !o.additive,
    fog: true,
  });
  if (o.polygonOffset) {
    m.polygonOffset = true;
    m.polygonOffsetFactor = -2;
    m.polygonOffsetUnits = -2;
  }
  if (o.owned) m.userData.owned = true;
  return m;
}

/* ------------------------------------------------------------------ */
/*  Geometry helpers                                                   */
/* ------------------------------------------------------------------ */

export function mk(
  geo: THREE.BufferGeometry,
  mat: THREE.Material | THREE.Material[],
  x = 0,
  y = 0,
  z = 0,
  cast = true,
  receive = true,
): THREE.Mesh {
  const m = new THREE.Mesh(geo, mat);
  m.position.set(x, y, z);
  m.castShadow = cast;
  m.receiveShadow = receive;
  return m;
}

export function colorize(geo: THREE.BufferGeometry, color: THREE.ColorRepresentation): THREE.BufferGeometry {
  const n = geo.attributes.position.count;
  const c = new THREE.Color(color);
  const arr = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) {
    arr[i * 3] = c.r;
    arr[i * 3 + 1] = c.g;
    arr[i * 3 + 2] = c.b;
  }
  geo.setAttribute('color', new THREE.BufferAttribute(arr, 3));
  return geo;
}

/** Merge geometries (position/normal/uv/optional color) into one non-indexed geometry. */
export function mergeGeos(list: THREE.BufferGeometry[]): THREE.BufferGeometry {
  const ngeos = list.map((g) => (g.index ? g.toNonIndexed() : g));
  const hasColor = ngeos.some((g) => !!g.attributes.color);
  let total = 0;
  for (const g of ngeos) total += g.attributes.position.count;
  const pos = new Float32Array(total * 3);
  const nor = new Float32Array(total * 3);
  const uv = new Float32Array(total * 2);
  const col = hasColor ? new Float32Array(total * 3).fill(1) : null;
  let o = 0;
  for (const g of ngeos) {
    const n = g.attributes.position.count;
    pos.set(g.attributes.position.array as ArrayLike<number>, o * 3);
    if (g.attributes.normal) nor.set(g.attributes.normal.array as ArrayLike<number>, o * 3);
    if (g.attributes.uv) uv.set(g.attributes.uv.array as ArrayLike<number>, o * 2);
    if (col && g.attributes.color) col.set(g.attributes.color.array as ArrayLike<number>, o * 3);
    o += n;
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  out.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  out.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  if (col) out.setAttribute('color', new THREE.BufferAttribute(col, 3));
  for (let i = 0; i < list.length; i++) if (ngeos[i] !== list[i]) ngeos[i].dispose();
  for (const g of list) g.dispose();
  return out;
}

/** Cylinder rod from a to b. */
export function rodGeo(a: THREE.Vector3, b: THREE.Vector3, r: number, seg = 8): THREE.BufferGeometry {
  const dir = new THREE.Vector3().subVectors(b, a);
  const len = dir.length();
  const g = new THREE.CylinderGeometry(r, r, len, seg, 1);
  const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize());
  const mid = new THREE.Vector3().addVectors(a, b).multiplyScalar(0.5);
  g.applyMatrix4(new THREE.Matrix4().compose(mid, q, new THREE.Vector3(1, 1, 1)));
  return g;
}

export function transformed(geo: THREE.BufferGeometry, pos: THREE.Vector3, rot?: THREE.Euler, scale?: THREE.Vector3): THREE.BufferGeometry {
  const q = new THREE.Quaternion();
  if (rot) q.setFromEuler(rot);
  geo.applyMatrix4(new THREE.Matrix4().compose(pos, q, scale ?? new THREE.Vector3(1, 1, 1)));
  return geo;
}

/** Dispose geometries (unless shared) and materials flagged `userData.owned`. */
export function disposeObject(root: THREE.Object3D): void {
  root.traverse((o) => {
    const m = o as THREE.Mesh;
    if (m.geometry && !m.geometry.userData.shared) m.geometry.dispose();
    const mat = m.material as THREE.Material | THREE.Material[] | undefined;
    if (!mat) return;
    const arr = Array.isArray(mat) ? mat : [mat];
    for (const mm of arr) {
      if (!mm.userData.owned) continue;
      const any = mm as THREE.MeshBasicMaterial;
      if (any.map && any.map.userData.owned) any.map.dispose();
      mm.dispose();
    }
  });
}

export function setShadows(root: THREE.Object3D, cast: boolean, receive: boolean): void {
  root.traverse((o) => {
    if ((o as THREE.Mesh).isMesh) {
      o.castShadow = cast;
      o.receiveShadow = receive;
    }
  });
}
