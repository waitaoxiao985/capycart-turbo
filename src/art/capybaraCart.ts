import * as THREE from 'three';
import type { CartRig, VehicleVisualState } from '../types';
import {
  PALETTE,
  basicMaterial,
  canvasTexture,
  mk,
  rodGeo,
  setShadows,
  toyMaterial,
} from './materials';

/* ------------------------------------------------------------------ */
/*  Shared textures & materials for the Capybara Cart                  */
/* ------------------------------------------------------------------ */

let _capyFaceTex: THREE.CanvasTexture | null = null;
function getCapySnoutTex(): THREE.CanvasTexture {
  if (_capyFaceTex) return _capyFaceTex;
  _capyFaceTex = canvasTexture(256, 256, (ctx, w, h) => {
    ctx.fillStyle = '#c98d55';
    ctx.fillRect(0, 0, w, h);
    // Darker soft fur nose bridge
    const g = ctx.createRadialGradient(w * 0.5, h * 0.44, 10, w * 0.5, h * 0.48, 105);
    g.addColorStop(0, '#9c6238');
    g.addColorStop(1, 'rgba(201,141,85,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
    // Cute Y-mouth
    ctx.strokeStyle = '#4a2b17';
    ctx.lineWidth = 8;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(w * 0.5, h * 0.54);
    ctx.lineTo(w * 0.5, h * 0.67);
    ctx.moveTo(w * 0.5, h * 0.67);
    ctx.quadraticCurveTo(w * 0.42, h * 0.74, w * 0.36, h * 0.69);
    ctx.moveTo(w * 0.5, h * 0.67);
    ctx.quadraticCurveTo(w * 0.58, h * 0.74, w * 0.64, h * 0.69);
    ctx.stroke();
    // Rosy cheeks
    ctx.fillStyle = 'rgba(255, 130, 145, 0.38)';
    ctx.beginPath();
    ctx.ellipse(w * 0.24, h * 0.64, 24, 15, 0, 0, Math.PI * 2);
    ctx.ellipse(w * 0.76, h * 0.64, 24, 15, 0, 0, Math.PI * 2);
    ctx.fill();
  });
  return _capyFaceTex;
}

let _wheelHubTex: THREE.CanvasTexture | null = null;
function getWheelHubTex(): THREE.CanvasTexture {
  if (_wheelHubTex) return _wheelHubTex;
  _wheelHubTex = canvasTexture(128, 128, (ctx, w, h) => {
    ctx.fillStyle = '#ffe566';
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = '#ff4f8b';
    ctx.lineWidth = 10;
    ctx.beginPath();
    ctx.arc(w / 2, h / 2, w * 0.38, 0, Math.PI * 2);
    ctx.stroke();
    // 4 spokes so spin is super readable
    ctx.strokeStyle = '#1fc8d8';
    ctx.lineWidth = 14;
    ctx.beginPath();
    ctx.moveTo(w / 2, 12);
    ctx.lineTo(w / 2, h - 12);
    ctx.moveTo(12, h / 2);
    ctx.lineTo(w - 12, h / 2);
    ctx.stroke();
    ctx.fillStyle = '#fff8ef';
    ctx.beginPath();
    ctx.arc(w / 2, h / 2, 16, 0, Math.PI * 2);
    ctx.fill();
  });
  return _wheelHubTex;
}

let _flameTex: THREE.CanvasTexture | null = null;
function getFlameTex(): THREE.CanvasTexture {
  if (_flameTex) return _flameTex;
  _flameTex = canvasTexture(128, 256, (ctx, w, h) => {
    const g = ctx.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0.0, 'rgba(255,255,255,0.0)');
    g.addColorStop(0.25, 'rgba(255,150,40,0.85)');
    g.addColorStop(0.65, 'rgba(255,235,90,0.98)');
    g.addColorStop(1.0, 'rgba(130,245,255,1.0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
  });
  return _flameTex;
}

/* ------------------------------------------------------------------ */
/*  Wheel builder                                                      */
/* ------------------------------------------------------------------ */

function createChunkyWheel(radius = 0.3, width = 0.24): THREE.Group {
  const wheel = new THREE.Group();
  const tireMat = toyMaterial(0x28263a, { roughness: 0.65 });
  const rimMat = toyMaterial(0xffffff, {
    roughness: 0.25,
    clearcoat: 0.5,
    map: getWheelHubTex(),
  });
  const treadMat = toyMaterial(0x3a3752, { roughness: 0.7 });

  const tire = mk(
    new THREE.CylinderGeometry(radius, radius, width, 18),
    tireMat,
    0,
    0,
    0,
  );
  tire.rotation.z = Math.PI / 2;
  wheel.add(tire);

  // Rounded rubber sidewall bevels
  const sideRingGeo = new THREE.TorusGeometry(radius * 0.72, 0.055, 10, 18);
  const leftRing = mk(sideRingGeo, tireMat, -width * 0.45, 0, 0);
  leftRing.rotation.y = Math.PI / 2;
  const rightRing = mk(sideRingGeo, tireMat, width * 0.45, 0, 0);
  rightRing.rotation.y = Math.PI / 2;
  wheel.add(leftRing, rightRing);

  // Colorful hubcaps on both sides so spin reads crisply
  const hubGeo = new THREE.CylinderGeometry(radius * 0.62, radius * 0.62, width + 0.03, 16);
  const hub = mk(hubGeo, rimMat, 0, 0, 0);
  hub.rotation.z = Math.PI / 2;
  wheel.add(hub);

  // Chunky tread lugs (6 around circumference)
  const lugGeo = new THREE.BoxGeometry(width * 0.85, 0.045, 0.07);
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    const lug = mk(
      lugGeo,
      treadMat,
      0,
      Math.cos(a) * radius,
      Math.sin(a) * radius,
      false,
      false,
    );
    lug.rotation.x = a;
    wheel.add(lug);
  }

  return wheel;
}

/* ------------------------------------------------------------------ */
/*  Adorable Chill Sunglasses Capybara                                 */
/* ------------------------------------------------------------------ */

function createCapybara(): { group: THREE.Group; head: THREE.Group } {
  const group = new THREE.Group();

  const furMat = toyMaterial(PALETTE.capy, { roughness: 0.58, clearcoat: 0.12 });
  const furLightMat = toyMaterial(PALETTE.capyLight, { roughness: 0.58 });
  const furDarkMat = toyMaterial(PALETTE.capyDark, { roughness: 0.62 });
  const snoutMat = toyMaterial(0xffffff, { roughness: 0.55, map: getCapySnoutTex() });
  const noseMat = toyMaterial(0x2d1a12, { roughness: 0.25, clearcoat: 0.6 });
  const shadesMat = toyMaterial(0x141422, { roughness: 0.08, metalness: 0.35, clearcoat: 1.0, clearcoatRoughness: 0.05 });
  const shineMat = basicMaterial(0xffffff, { opacity: 0.85 });
  const frameGoldMat = toyMaterial(PALETTE.sunny, { roughness: 0.22, metalness: 0.6 });
  const orangeMat = toyMaterial(0xff8c1a, { roughness: 0.32, clearcoat: 0.65 });
  const leafMat = toyMaterial(0x4ad66d, { roughness: 0.42 });

  // Chubby pear-shaped clay body
  const body = mk(new THREE.SphereGeometry(0.42, 20, 16), furMat, 0, 0.38, 0.02);
  body.scale.set(0.96, 1.06, 1.12);
  group.add(body);

  // Soft lighter belly patch
  const belly = mk(new THREE.SphereGeometry(0.32, 16, 12), furLightMat, 0, 0.34, -0.14);
  belly.scale.set(0.85, 0.92, 0.72);
  group.add(belly);

  // Cute chunky stubby hind legs seated on the driver perch
  for (const sx of [-1, 1]) {
    const leg = mk(new THREE.CapsuleGeometry(0.11, 0.18, 6, 10), furDarkMat, sx * 0.25, 0.14, -0.12);
    leg.rotation.x = Math.PI * 0.42;
    group.add(leg);
  }

  // Front paws reaching forward to grip the cart push-handle!
  for (const sx of [-1, 1]) {
    const arm = mk(new THREE.CapsuleGeometry(0.085, 0.26, 6, 10), furMat, sx * 0.28, 0.56, -0.26);
    arm.rotation.x = Math.PI * 0.38;
    arm.rotation.z = sx * 0.16;
    group.add(arm);

    const paw = mk(new THREE.SphereGeometry(0.095, 12, 10), furDarkMat, sx * 0.31, 0.62, -0.42);
    paw.scale.set(1.0, 0.85, 1.15);
    group.add(paw);
  }

  // Head pivot group (for chill head bob & steering look)
  const head = new THREE.Group();
  head.position.set(0, 0.82, -0.04);
  group.add(head);

  // Classic boxy-round capybara head
  const cranium = mk(new THREE.SphereGeometry(0.33, 20, 16), furMat, 0, 0.1, 0.04);
  cranium.scale.set(0.95, 0.88, 1.08);
  head.add(cranium);

  // Big iconic rectangular-round capybara snout facing -Z
  const snout = mk(new THREE.SphereGeometry(0.24, 18, 14), snoutMat, 0, 0.04, -0.25);
  snout.scale.set(0.92, 0.82, 1.05);
  // Rotate so textured face aims toward -Z
  snout.rotation.y = Math.PI / 2;
  head.add(snout);

  // Glossy dark button nose at the very front of snout
  const nose = mk(new THREE.SphereGeometry(0.075, 14, 10), noseMat, 0, 0.1, -0.48);
  nose.scale.set(1.35, 0.72, 0.65);
  head.add(nose);

  // Cute dark nostrils
  for (const sx of [-1, 1]) {
    const nostril = mk(new THREE.SphereGeometry(0.022, 8, 8), noseMat, sx * 0.048, 0.07, -0.49);
    head.add(nostril);
  }

  // Little round capybara ears on top-back of head
  for (const sx of [-1, 1]) {
    const ear = mk(new THREE.SphereGeometry(0.09, 12, 10), furDarkMat, sx * 0.24, 0.32, 0.12);
    ear.scale.set(0.65, 1.0, 0.85);
    ear.rotation.z = -sx * 0.35;
    head.add(ear);

    const innerEar = mk(new THREE.SphereGeometry(0.055, 10, 8), furLightMat, sx * 0.24, 0.31, 0.08);
    innerEar.scale.set(0.5, 0.8, 0.5);
    head.add(innerEar);
  }

  // Sleepy half-closed chill eyes peeking right behind the shades
  for (const sx of [-1, 1]) {
    const eye = mk(new THREE.SphereGeometry(0.045, 10, 8), noseMat, sx * 0.16, 0.17, -0.23);
    eye.scale.set(1.1, 0.5, 0.7);
    head.add(eye);
  }

  // Sleek glossy black sunglasses (Wayfarer/cyber arcade style!)
  const shades = new THREE.Group();
  shades.position.set(0, 0.17, -0.27);
  head.add(shades);

  // Bridge
  shades.add(mk(new THREE.BoxGeometry(0.11, 0.04, 0.04), frameGoldMat, 0, 0.03, -0.02, false, false));

  for (const sx of [-1, 1]) {
    // Lens
    const lens = mk(new THREE.BoxGeometry(0.19, 0.115, 0.05), shadesMat, sx * 0.135, 0, -0.02);
    lens.rotation.y = sx * 0.16;
    shades.add(lens);

    // Subtle gold rim accent on top brow
    const brow = mk(new THREE.BoxGeometry(0.205, 0.025, 0.055), frameGoldMat, sx * 0.135, 0.06, -0.02, false, false);
    brow.rotation.y = sx * 0.16;
    shades.add(brow);

    // Crisp diagonal anime gloss reflection stripe
    const gloss = mk(new THREE.PlaneGeometry(0.045, 0.085), shineMat, sx * 0.135 - 0.03, 0.005, -0.048, false, false);
    gloss.rotation.y = Math.PI + sx * 0.16;
    gloss.rotation.z = 0.45;
    shades.add(gloss);

    // Temple arm going back over ear
    const temple = mk(new THREE.BoxGeometry(0.025, 0.03, 0.34), shadesMat, sx * 0.24, 0.03, 0.14, false, false);
    shades.add(temple);
  }

  // Iconic chill mini mandarin orange balanced on top of Capybara's head!
  const yuzu = new THREE.Group();
  yuzu.position.set(0, 0.44, 0.04);
  const fruit = mk(new THREE.SphereGeometry(0.11, 14, 12), orangeMat, 0, 0, 0);
  fruit.scale.set(1.12, 0.88, 1.12);
  yuzu.add(fruit);
  const stem = mk(new THREE.CylinderGeometry(0.012, 0.015, 0.06, 6), furDarkMat, 0, 0.1, 0, false, false);
  yuzu.add(stem);
  const leaf = mk(new THREE.SphereGeometry(0.055, 10, 8), leafMat, 0.045, 0.11, 0, false, false);
  leaf.scale.set(1.2, 0.35, 0.7);
  leaf.rotation.z = -0.35;
  yuzu.add(leaf);
  head.add(yuzu);

  return { group, head };
}

/* ------------------------------------------------------------------ */
/*  Main Capybara Rocket Shopping Cart Rig                             */
/* ------------------------------------------------------------------ */

export function createCartRig(): CartRig {
  const root = new THREE.Group();
  const bodyTiltGroup = new THREE.Group();
  root.add(bodyTiltGroup);

  // Materials
  const chromeMat = toyMaterial(0xf5f9ff, { roughness: 0.18, metalness: 0.72, clearcoat: 0.6 });
  const tealMat = toyMaterial(PALETTE.cartTeal, { roughness: 0.3, clearcoat: 0.55 });
  const deepTealMat = toyMaterial(PALETTE.cartDeep, { roughness: 0.38, clearcoat: 0.4 });
  const sunnyMat = toyMaterial(PALETTE.sunny, { roughness: 0.3, clearcoat: 0.55 });
  const redMat = toyMaterial(PALETTE.candyRed, { roughness: 0.28, clearcoat: 0.65 });
  const darkBaseMat = toyMaterial(0x302b4b, { roughness: 0.55 });
  const headlightMat = toyMaterial(0xfffbe0, {
    roughness: 0.1,
    emissive: 0xfff3a0,
    emissiveIntensity: 1.2,
  });
  const taillightMat = toyMaterial(0xff2a55, {
    roughness: 0.15,
    emissive: 0xff2a55,
    emissiveIntensity: 1.0,
  });
  const nozzleGlowMat = toyMaterial(0x38e8ff, {
    roughness: 0.2,
    emissive: 0x38e8ff,
    emissiveIntensity: 1.4,
  });

  // ---- 1. Wheels (4 chunky caster wheels touching y=0) ----
  const wheels: THREE.Object3D[] = [];
  const frontSteerPivots: THREE.Group[] = [];
  const wheelCoords: Array<{ x: number; z: number; front: boolean }> = [
    { x: -0.82, z: -0.86, front: true },
    { x: 0.82, z: -0.86, front: true },
    { x: -0.82, z: 0.86, front: false },
    { x: 0.82, z: 0.86, front: false },
  ];

  for (const wc of wheelCoords) {
    const pivot = new THREE.Group();
    pivot.position.set(wc.x, 0.3, wc.z);
    const wheel = createChunkyWheel(0.3, 0.24);
    pivot.add(wheel);

    // Caster fork bracket
    const fork = mk(new THREE.CylinderGeometry(0.06, 0.08, 0.26, 10), chromeMat, 0, 0.22, 0);
    pivot.add(fork);

    root.add(pivot);
    wheels.push(wheel);
    if (wc.front) frontSteerPivots.push(pivot);
  }

  // ---- 2. Chassis & Chunky Toy Bumper ----
  // Under-deck chassis plate
  const chassis = mk(new THREE.BoxGeometry(1.68, 0.18, 2.25), darkBaseMat, 0, 0.5, 0.02);
  bodyTiltGroup.add(chassis);

  // Rounded colorful teal side skirts & front/rear bumpers
  const frontBumper = mk(new THREE.CapsuleGeometry(0.14, 1.48, 8, 12), sunnyMat, 0, 0.48, -1.16);
  frontBumper.rotation.z = Math.PI / 2;
  bodyTiltGroup.add(frontBumper);

  const rearBumper = mk(new THREE.CapsuleGeometry(0.13, 1.52, 8, 12), tealMat, 0, 0.5, 1.18);
  rearBumper.rotation.z = Math.PI / 2;
  bodyTiltGroup.add(rearBumper);

  for (const sx of [-1, 1]) {
    const sideRail = mk(new THREE.CapsuleGeometry(0.11, 2.05, 8, 12), tealMat, sx * 0.84, 0.49, 0.0);
    sideRail.rotation.x = Math.PI / 2;
    bodyTiltGroup.add(sideRail);

    // Cute glowing front headlights
    const lamp = mk(new THREE.SphereGeometry(0.11, 12, 10), headlightMat, sx * 0.55, 0.56, -1.2, false, false);
    lamp.scale.set(1.1, 0.85, 0.65);
    bodyTiltGroup.add(lamp);

    // Glowing brake lights
    const tail = mk(new THREE.BoxGeometry(0.24, 0.09, 0.07), taillightMat, sx * 0.52, 0.52, 1.28, false, false);
    bodyTiltGroup.add(tail);
  }

  // ---- 3. Stylized Shopping Cart Wire/Slat Basket (1.6w x 1.0h x 2.0l interior) ----
  // Basket occupies x ∈ [-0.82, 0.82], z ∈ [-1.05, 0.95], floor y = 0.60, rim y = 1.54
  const basketFloor = mk(new THREE.BoxGeometry(1.64, 0.08, 2.02), deepTealMat, 0, 0.62, -0.05);
  bodyTiltGroup.add(basketFloor);

  // Crisp sunny-yellow inner floor mat so cargo contrasts brightly
  const floorMat = mk(new THREE.BoxGeometry(1.5, 0.03, 1.88), sunnyMat, 0, 0.67, -0.05, false, true);
  bodyTiltGroup.add(floorMat);

  // 4 corner chrome uprights (slightly flared outward at top like a real shopping cart!)
  const bMinX = -0.82;
  const bMaxX = 0.82;
  const bFrontZ = -1.04;
  const bBackZ = 0.94;
  const yBot = 0.64;
  const yTop = 1.54;
  const flare = 0.09;

  const cornersBot = [
    new THREE.Vector3(bMinX, yBot, bFrontZ),
    new THREE.Vector3(bMaxX, yBot, bFrontZ),
    new THREE.Vector3(bMaxX, yBot, bBackZ),
    new THREE.Vector3(bMinX, yBot, bBackZ),
  ];
  const cornersTop = [
    new THREE.Vector3(bMinX - flare, yTop, bFrontZ - flare),
    new THREE.Vector3(bMaxX + flare, yTop, bFrontZ - flare),
    new THREE.Vector3(bMaxX + flare, yTop, bBackZ + flare * 0.4),
    new THREE.Vector3(bMinX - flare, yTop, bBackZ + flare * 0.4),
  ];

  // Corner posts + top colorful rim bars
  for (let i = 0; i < 4; i++) {
    const post = new THREE.Mesh(rodGeo(cornersBot[i], cornersTop[i], 0.048, 10), chromeMat);
    post.castShadow = true;
    bodyTiltGroup.add(post);

    const next = (i + 1) % 4;
    const topBar = new THREE.Mesh(rodGeo(cornersTop[i], cornersTop[next], 0.058, 10), redMat);
    topBar.castShadow = true;
    bodyTiltGroup.add(topBar);

    // Corner ball caps for toy-box roundness
    bodyTiltGroup.add(mk(new THREE.SphereGeometry(0.072, 10, 8), sunnyMat, cornersTop[i].x, cornersTop[i].y, cornersTop[i].z));
  }

  // Horizontal wire slats around basket (2 mid-height bands)
  for (const frac of [0.34, 0.68]) {
    for (let i = 0; i < 4; i++) {
      const next = (i + 1) % 4;
      const a = new THREE.Vector3().lerpVectors(cornersBot[i], cornersTop[i], frac);
      const b = new THREE.Vector3().lerpVectors(cornersBot[next], cornersTop[next], frac);
      const slat = new THREE.Mesh(rodGeo(a, b, 0.028, 8), chromeMat);
      slat.castShadow = true;
      bodyTiltGroup.add(slat);
    }
  }

  // Vertical side ribs (3 per side, 3 front, 2 back)
  for (const side of [0, 2]) {
    // front (0->1) and back (2->3)
    const i0 = side;
    const i1 = (side + 1) % 4;
    for (const t of [0.25, 0.5, 0.75]) {
      const a = new THREE.Vector3().lerpVectors(cornersBot[i0], cornersBot[i1], t);
      const b = new THREE.Vector3().lerpVectors(cornersTop[i0], cornersTop[i1], t);
      bodyTiltGroup.add(new THREE.Mesh(rodGeo(a, b, 0.024, 6), chromeMat));
    }
  }
  for (const side of [1, 3]) {
    // right (1->2) and left (3->0)
    const i0 = side;
    const i1 = (side + 1) % 4;
    for (const t of [0.2, 0.4, 0.6, 0.8]) {
      const a = new THREE.Vector3().lerpVectors(cornersBot[i0], cornersBot[i1], t);
      const b = new THREE.Vector3().lerpVectors(cornersTop[i0], cornersTop[i1], t);
      bodyTiltGroup.add(new THREE.Mesh(rodGeo(a, b, 0.024, 6), chromeMat));
    }
  }

  // Stylized push-handle curving back from rear top corners for Capybara to grip!
  const handleY = 1.66;
  const handleZ = 1.18;
  for (const sx of [-1, 1]) {
    const startPt = new THREE.Vector3(sx * (bMaxX + flare), yTop, bBackZ + flare * 0.4);
    const endPt = new THREE.Vector3(sx * 0.72, handleY, handleZ);
    bodyTiltGroup.add(new THREE.Mesh(rodGeo(startPt, endPt, 0.045, 10), chromeMat));
  }
  const handleBar = mk(new THREE.CapsuleGeometry(0.055, 1.38, 8, 12), sunnyMat, 0, handleY, handleZ);
  handleBar.rotation.z = Math.PI / 2;
  bodyTiltGroup.add(handleBar);

  // Cute rear driver step-pad behind the basket so Capybara rides heroically in view!
  const driverDeck = mk(new THREE.BoxGeometry(1.12, 0.12, 0.72), tealMat, 0, 0.62, 1.26);
  bodyTiltGroup.add(driverDeck);

  // ---- 4. Adorable Chill Capybara Driver ----
  const capy = createCapybara();
  // Positioned on the rear driver perch, paws gripping handleBar at z=1.18, y=1.66!
  capy.group.position.set(0, 0.96, 1.56);
  // Slight chill lean forward
  capy.group.rotation.x = -0.1;
  bodyTiltGroup.add(capy.group);

  // ---- 5. Dual Rear Turbo Rocket Thrusters + Animated Exhaust Flames ----
  const flames: THREE.Mesh[] = [];
  const innerFlameMat = basicMaterial(0xffffff, {
    opacity: 0.92,
    additive: true,
    side: THREE.DoubleSide,
    depthWrite: false,
    owned: true,
  });
  const outerFlameMat = basicMaterial(0xff9922, {
    opacity: 0.85,
    additive: true,
    map: getFlameTex(),
    side: THREE.DoubleSide,
    depthWrite: false,
    owned: true,
  });

  for (const sx of [-1, 1]) {
    const pod = new THREE.Group();
    pod.position.set(sx * 0.92, 0.84, 1.02);
    // Slight splay outward for sporty silhouette
    pod.rotation.y = sx * 0.06;
    bodyTiltGroup.add(pod);

    // Strut attaching rocket pod to cart frame
    const strut = mk(new THREE.BoxGeometry(0.32, 0.14, 0.36), chromeMat, -sx * 0.18, -0.05, -0.1);
    pod.add(strut);

    // Main candy-red rocket barrel
    const barrel = mk(new THREE.CylinderGeometry(0.24, 0.28, 0.95, 16), redMat, 0, 0, 0);
    barrel.rotation.x = Math.PI / 2;
    pod.add(barrel);

    // Nosecone cap facing -Z
    const noseCap = mk(new THREE.SphereGeometry(0.24, 14, 12), sunnyMat, 0, 0, -0.47);
    noseCap.scale.set(1, 1, 1.25);
    pod.add(noseCap);

    // Sunny-yellow racing stripe ring around barrel
    const band = mk(new THREE.CylinderGeometry(0.268, 0.278, 0.18, 16), sunnyMat, 0, 0, -0.08);
    band.rotation.x = Math.PI / 2;
    pod.add(band);

    // Flared exhaust nozzle facing +Z
    const nozzle = mk(new THREE.CylinderGeometry(0.22, 0.31, 0.24, 16), darkBaseMat, 0, 0, 0.54);
    nozzle.rotation.x = Math.PI / 2;
    pod.add(nozzle);

    // Glowing plasma core inside nozzle
    const core = mk(new THREE.CircleGeometry(0.22, 14), nozzleGlowMat, 0, 0, 0.665, false, false);
    pod.add(core);

    // Outer animated exhaust flame cone (pivot at nozzle exit z = 0.65, pointing +Z)
    const outerGeo = new THREE.ConeGeometry(0.26, 1.35, 14, 1, true);
    outerGeo.translate(0, 0.675, 0);
    outerGeo.rotateX(Math.PI / 2);
    const outerFlame = new THREE.Mesh(outerGeo, outerFlameMat);
    outerFlame.position.set(0, 0, 0.65);
    outerFlame.castShadow = false;
    outerFlame.receiveShadow = false;
    pod.add(outerFlame);
    flames.push(outerFlame);

    // Inner bright core flame cone
    const innerGeo = new THREE.ConeGeometry(0.14, 0.9, 12, 1, true);
    innerGeo.translate(0, 0.45, 0);
    innerGeo.rotateX(Math.PI / 2);
    const innerFlame = new THREE.Mesh(innerGeo, innerFlameMat);
    innerFlame.position.set(0, 0, 0.65);
    innerFlame.castShadow = false;
    innerFlame.receiveShadow = false;
    pod.add(innerFlame);
    flames.push(innerFlame);
  }

  setShadows(root, true, true);
  for (const f of flames) {
    f.castShadow = false;
    f.receiveShadow = false;
  }

  // ---- 6. Visual animation state ----
  let wheelSpin = 0;
  let animTime = 0;
  let smoothRoll = 0;
  let smoothPitch = 0;
  let smoothSteer = 0;
  let smoothFlame = 0.15;

  function updateVisuals(state: VehicleVisualState, dt: number): void {
    const safeDt = Math.min(Math.max(dt, 0), 0.1);
    animTime += safeDt;

    // 1. Spin & steer wheels
    wheelSpin -= (state.speed * safeDt) / 0.3;
    smoothSteer += (state.steer - smoothSteer) * Math.min(1, safeDt * 14);
    for (const w of wheels) {
      w.rotation.x = wheelSpin;
    }
    for (const p of frontSteerPivots) {
      p.rotation.y = -smoothSteer * 0.46;
    }

    // 2. Cart body lean (pitch, roll, drift kick, subtle bounce)
    const driftRoll = state.drifting ? -state.steer * 0.18 : -state.steer * 0.08;
    const targetRoll = THREE.MathUtils.clamp(state.roll + driftRoll, -0.38, 0.38);
    const boostWheelie = state.boosting ? 0.11 : 0;
    const targetPitch = THREE.MathUtils.clamp(state.pitch + boostWheelie, -0.45, 0.45);
    const lerpRate = Math.min(1, safeDt * 12);
    smoothRoll += (targetRoll - smoothRoll) * lerpRate;
    smoothPitch += (targetPitch - smoothPitch) * lerpRate;

    bodyTiltGroup.rotation.z = smoothRoll;
    bodyTiltGroup.rotation.x = smoothPitch;

    // Subtle cheerful engine/road suspension bounce
    const speedNorm = Math.min(1, Math.abs(state.speed) / 30);
    const bounceAmp = state.grounded ? 0.015 + speedNorm * 0.025 : 0;
    bodyTiltGroup.position.y = Math.sin(animTime * (14 + speedNorm * 14)) * bounceAmp;

    // 3. Rocket exhaust flames (pilot flame while driving, roaring turbo plasma when boosting!)
    const targetFlame = state.boosting
      ? 1.55
      : Math.abs(state.speed) > 1.5
        ? 0.25 + speedNorm * 0.45
        : 0.08;
    smoothFlame += (targetFlame - smoothFlame) * Math.min(1, safeDt * 16);

    // Shift outer flame color toward electric cyan-gold when boosting
    if (state.boosting) {
      outerFlameMat.color.setHex(0x4ff6ff);
      outerFlameMat.opacity = 0.95;
      innerFlameMat.color.setHex(0xfff5b0);
    } else {
      outerFlameMat.color.setHex(0xff8c24);
      outerFlameMat.opacity = 0.72;
      innerFlameMat.color.setHex(0xffffff);
    }

    for (let i = 0; i < flames.length; i++) {
      const f = flames[i];
      const flicker = 0.84 + Math.sin(animTime * 46 + i * 2.1) * 0.18 + Math.cos(animTime * 71 + i) * 0.08;
      const lenScale = Math.max(0.05, smoothFlame * flicker);
      const radScale = 0.65 + smoothFlame * 0.38 * (0.9 + Math.sin(animTime * 38 + i) * 0.1);
      f.scale.set(radScale, radScale, lenScale);
      f.visible = lenScale > 0.06;
    }

    // 4. Chill Capybara head bob & subtle turn-look
    const bobSpeed = state.boosting ? 11 : 4.2 + speedNorm * 3.0;
    const bobAmp = state.boosting ? 0.05 : 0.035;
    capy.head.rotation.x = -0.05 + Math.sin(animTime * bobSpeed) * bobAmp - (state.boosting ? 0.12 : 0);
    capy.head.rotation.y = -smoothSteer * 0.32 + Math.sin(animTime * 2.1) * 0.04;
    const stressJitter = state.wobbleStress > 0.65 ? Math.sin(animTime * 28) * 0.04 * state.wobbleStress : 0;
    capy.head.rotation.z = smoothRoll * 0.4 + stressJitter;
  }

  return {
    root,
    bodyTiltGroup,
    wheels,
    flames,
    capybaraHead: capy.head,
    updateVisuals,
  };
}

/* ------------------------------------------------------------------ */
/*  Holographic Ghost Cart Rig                                         */
/* ------------------------------------------------------------------ */

export function createGhostRig(): {
  root: THREE.Group;
  setVisible(v: boolean): void;
  setPose(x: number, y: number, z: number, yaw: number): void;
} {
  const root = new THREE.Group();

  const holoCyan = basicMaterial(0x44f2ff, {
    opacity: 0.34,
    additive: true,
    side: THREE.DoubleSide,
    depthWrite: false,
    owned: true,
  });
  const holoGold = basicMaterial(0xffdc55, {
    opacity: 0.55,
    additive: true,
    depthWrite: false,
    owned: true,
  });
  const wireCyan = new THREE.MeshBasicMaterial({
    color: 0x80ffff,
    wireframe: true,
    transparent: true,
    opacity: 0.32,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  wireCyan.userData.owned = true;

  const model = new THREE.Group();
  root.add(model);

  // Cart silhouette
  const basket = new THREE.Mesh(new THREE.BoxGeometry(1.75, 0.95, 2.05), holoCyan);
  basket.position.set(0, 1.05, -0.05);
  model.add(basket);

  const basketWire = new THREE.Mesh(new THREE.BoxGeometry(1.78, 0.98, 2.08, 2, 2, 2), wireCyan);
  basketWire.position.copy(basket.position);
  model.add(basketWire);

  // Wheels
  const wGeo = new THREE.CylinderGeometry(0.28, 0.28, 0.22, 12);
  wGeo.rotateZ(Math.PI / 2);
  for (const [wx, wz] of [
    [-0.8, -0.84],
    [0.8, -0.84],
    [-0.8, 0.84],
    [0.8, 0.84],
  ]) {
    const w = new THREE.Mesh(wGeo, holoCyan);
    w.position.set(wx, 0.28, wz);
    model.add(w);
  }

  // Dual thruster cones
  const podGeo = new THREE.CylinderGeometry(0.22, 0.26, 0.9, 12);
  podGeo.rotateX(Math.PI / 2);
  for (const sx of [-1, 1]) {
    const pod = new THREE.Mesh(podGeo, holoGold);
    pod.position.set(sx * 0.9, 0.82, 1.0);
    model.add(pod);
  }

  // Holographic Capybara silhouette
  const cBody = new THREE.Mesh(new THREE.SphereGeometry(0.42, 14, 12), holoCyan);
  cBody.position.set(0, 1.32, 1.48);
  cBody.scale.set(0.95, 1.05, 1.1);
  model.add(cBody);

  const cHead = new THREE.Mesh(new THREE.SphereGeometry(0.32, 14, 12), holoCyan);
  cHead.position.set(0, 1.85, 1.42);
  cHead.scale.set(0.95, 0.86, 1.15);
  model.add(cHead);

  // Glowing gold sunglasses & yuzu highlight so the ghost reads immediately as Capybara!
  const shades = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.11, 0.08), holoGold);
  shades.position.set(0, 1.9, 1.12);
  model.add(shades);

  const yuzu = new THREE.Mesh(new THREE.SphereGeometry(0.11, 10, 8), holoGold);
  yuzu.position.set(0, 2.22, 1.44);
  model.add(yuzu);

  // Glowing ground ring halo beneath ghost
  const halo = new THREE.Mesh(new THREE.RingGeometry(0.95, 1.32, 24), holoGold);
  halo.rotation.x = -Math.PI / 2;
  halo.position.y = 0.06;
  model.add(halo);

  setShadows(root, false, false);
  root.visible = false;

  return {
    root,
    setVisible(v: boolean) {
      root.visible = v;
    },
    setPose(x: number, y: number, z: number, yaw: number) {
      root.position.set(x, y, z);
      root.rotation.y = yaw;
    },
  };
}
