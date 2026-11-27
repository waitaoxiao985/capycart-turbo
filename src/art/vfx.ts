import * as THREE from 'three';

/* ------------------------------------------------------------------ */
/*  Pooled Instanced VFX System (zero per-frame allocations)           */
/* ------------------------------------------------------------------ */

type ShapeKind = 'orb' | 'spark' | 'confetti';

interface Particle {
  active: boolean;
  shape: ShapeKind;
  age: number;
  life: number;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  gravity: number;
  drag: number;
  scale0: number;
  scale1: number;
  rx: number;
  ry: number;
  rz: number;
  vrx: number;
  vry: number;
  vrz: number;
  color: THREE.Color;
}

const MAX_ORBS = 180;
const MAX_SPARKS = 180;
const MAX_CONFETTI = 240;

const CONFETTI_COLORS = [
  0xff4f8b,
  0xffc933,
  0x38e8ff,
  0x7ce8b5,
  0xff8a2a,
  0xa47aff,
  0xffffff,
];

const BOOST_COLORS = [0x38e8ff, 0xfff07a, 0xff922b, 0xffffff];
const SPARK_COLORS = [0xffd43b, 0xff8a2a, 0xfff5b0, 0x4df3ff];
const POP_COLORS = [0xffffff, 0xffe4f0, 0xfff2a6, 0x9ef0ff];

export class VFXSystem {
  private readonly group = new THREE.Group();
  private readonly orbMesh: THREE.InstancedMesh;
  private readonly sparkMesh: THREE.InstancedMesh;
  private readonly confettiMesh: THREE.InstancedMesh;

  private readonly orbs: Particle[] = [];
  private readonly sparks: Particle[] = [];
  private readonly confetti: Particle[] = [];

  private orbCursor = 0;
  private sparkCursor = 0;
  private confettiCursor = 0;

  private readonly dummy = new THREE.Object3D();
  private readonly tmpDir = new THREE.Vector3();

  constructor(scene: THREE.Scene) {
    // 1. Orbs (boost puffs, cargo pop clouds)
    const orbGeo = new THREE.IcosahedronGeometry(0.28, 1);
    const orbMat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.92,
      depthWrite: false,
    });
    this.orbMesh = new THREE.InstancedMesh(orbGeo, orbMat, MAX_ORBS);
    this.orbMesh.frustumCulled = false;
    this.orbMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);

    // 2. Sparks (additive glowing streaks for drift & boost)
    const sparkGeo = new THREE.BoxGeometry(0.08, 0.08, 0.42);
    const sparkMat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.95,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this.sparkMesh = new THREE.InstancedMesh(sparkGeo, sparkMat, MAX_SPARKS);
    this.sparkMesh.frustumCulled = false;
    this.sparkMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);

    // 3. Confetti ribbons (colorful double-sided celebration pieces)
    const confGeo = new THREE.PlaneGeometry(0.24, 0.14);
    const confMat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      side: THREE.DoubleSide,
    });
    this.confettiMesh = new THREE.InstancedMesh(confGeo, confMat, MAX_CONFETTI);
    this.confettiMesh.frustumCulled = false;
    this.confettiMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);

    this.group.add(this.orbMesh, this.sparkMesh, this.confettiMesh);
    scene.add(this.group);

    this.initPool(this.orbs, MAX_ORBS, 'orb');
    this.initPool(this.sparks, MAX_SPARKS, 'spark');
    this.initPool(this.confetti, MAX_CONFETTI, 'confetti');

    this.clear();
  }

  private initPool(arr: Particle[], count: number, shape: ShapeKind): void {
    for (let i = 0; i < count; i++) {
      arr.push({
        active: false,
        shape,
        age: 0,
        life: 1,
        x: 0,
        y: -999,
        z: 0,
        vx: 0,
        vy: 0,
        vz: 0,
        gravity: 0,
        drag: 1,
        scale0: 1,
        scale1: 0,
        rx: 0,
        ry: 0,
        rz: 0,
        vrx: 0,
        vry: 0,
        vrz: 0,
        color: new THREE.Color(0xffffff),
      });
    }
  }

  private nextOrb(): Particle {
    const p = this.orbs[this.orbCursor];
    this.orbCursor = (this.orbCursor + 1) % MAX_ORBS;
    return p;
  }

  private nextSpark(): Particle {
    const p = this.sparks[this.sparkCursor];
    this.sparkCursor = (this.sparkCursor + 1) % MAX_SPARKS;
    return p;
  }

  private nextConfetti(): Particle {
    const p = this.confetti[this.confettiCursor];
    this.confettiCursor = (this.confettiCursor + 1) % MAX_CONFETTI;
    return p;
  }

  emitBoost(pos: THREE.Vector3, dir: THREE.Vector3): void {
    this.tmpDir.copy(dir);
    if (this.tmpDir.lengthSq() < 1e-4) this.tmpDir.set(0, 0, -1);
    else this.tmpDir.normalize();

    // Fiery cyan/gold orbs trailing opposite to forward dir
    for (let i = 0; i < 4; i++) {
      const p = this.nextOrb();
      p.active = true;
      p.age = 0;
      p.life = 0.24 + Math.random() * 0.2;
      p.x = pos.x + (Math.random() - 0.5) * 0.55;
      p.y = pos.y + (Math.random() - 0.5) * 0.25;
      p.z = pos.z + (Math.random() - 0.5) * 0.55;
      const spd = 6 + Math.random() * 7;
      p.vx = -this.tmpDir.x * spd + (Math.random() - 0.5) * 2.4;
      p.vy = -this.tmpDir.y * spd + 0.8 + Math.random() * 1.6;
      p.vz = -this.tmpDir.z * spd + (Math.random() - 0.5) * 2.4;
      p.gravity = -1.5;
      p.drag = 0.92;
      p.scale0 = 0.9 + Math.random() * 0.65;
      p.scale1 = 0.04;
      p.rx = Math.random() * 6;
      p.ry = Math.random() * 6;
      p.rz = 0;
      p.vrx = 4;
      p.vry = 5;
      p.vrz = 0;
      p.color.setHex(BOOST_COLORS[(Math.random() * BOOST_COLORS.length) | 0]);
    }

    // Bright plasma streaks
    for (let i = 0; i < 3; i++) {
      const s = this.nextSpark();
      s.active = true;
      s.age = 0;
      s.life = 0.18 + Math.random() * 0.14;
      s.x = pos.x + (Math.random() - 0.5) * 0.5;
      s.y = pos.y + (Math.random() - 0.5) * 0.2;
      s.z = pos.z + (Math.random() - 0.5) * 0.5;
      const spd = 12 + Math.random() * 8;
      s.vx = -this.tmpDir.x * spd + (Math.random() - 0.5) * 3;
      s.vy = 0.5 + Math.random() * 2;
      s.vz = -this.tmpDir.z * spd + (Math.random() - 0.5) * 3;
      s.gravity = 0;
      s.drag = 0.95;
      s.scale0 = 1.2;
      s.scale1 = 0.1;
      s.rx = 0;
      s.ry = Math.atan2(s.vx, s.vz);
      s.rz = 0;
      s.vrx = 0;
      s.vry = 0;
      s.vrz = 0;
      s.color.setHex(i === 0 ? 0x38e8ff : 0xffe066);
    }
  }

  emitDriftSparks(pos: THREE.Vector3, intensity: number): void {
    const count = Math.max(1, Math.min(8, Math.round(2 + intensity * 5)));
    for (let i = 0; i < count; i++) {
      const s = this.nextSpark();
      s.active = true;
      s.age = 0;
      s.life = 0.22 + Math.random() * 0.22;
      s.x = pos.x + (Math.random() - 0.5) * 0.7;
      s.y = pos.y + 0.08 + Math.random() * 0.15;
      s.z = pos.z + (Math.random() - 0.5) * 0.7;
      const angle = Math.random() * Math.PI * 2;
      const spd = (3.5 + Math.random() * 6.5) * (0.6 + intensity * 0.7);
      s.vx = Math.cos(angle) * spd;
      s.vy = 2.4 + Math.random() * 3.8 * (0.6 + intensity * 0.5);
      s.vz = Math.sin(angle) * spd;
      s.gravity = 16;
      s.drag = 0.96;
      s.scale0 = 0.75 + Math.random() * 0.6;
      s.scale1 = 0.05;
      s.rx = 0;
      s.ry = Math.atan2(s.vx, s.vz);
      s.rz = 0;
      s.vrx = 0;
      s.vry = 0;
      s.vrz = 0;
      s.color.setHex(SPARK_COLORS[(Math.random() * SPARK_COLORS.length) | 0]);
    }
  }

  emitCargoPop(pos: THREE.Vector3): void {
    // Cartoon puffy impact cloud
    for (let i = 0; i < 14; i++) {
      const p = this.nextOrb();
      p.active = true;
      p.age = 0;
      p.life = 0.42 + Math.random() * 0.3;
      const a = (i / 14) * Math.PI * 2 + Math.random() * 0.3;
      const spd = 2.5 + Math.random() * 4.5;
      p.x = pos.x;
      p.y = pos.y;
      p.z = pos.z;
      p.vx = Math.cos(a) * spd;
      p.vy = 2.2 + Math.random() * 4.2;
      p.vz = Math.sin(a) * spd;
      p.gravity = 5.5;
      p.drag = 0.92;
      p.scale0 = 1.2 + Math.random() * 0.7;
      p.scale1 = 0.05;
      p.rx = Math.random() * 6;
      p.ry = Math.random() * 6;
      p.rz = 0;
      p.vrx = 3;
      p.vry = 3;
      p.vrz = 2;
      p.color.setHex(POP_COLORS[i % POP_COLORS.length]);
    }

    // Comic spark burst
    for (let i = 0; i < 12; i++) {
      const s = this.nextSpark();
      s.active = true;
      s.age = 0;
      s.life = 0.35 + Math.random() * 0.25;
      const a = Math.random() * Math.PI * 2;
      const spd = 5 + Math.random() * 6;
      s.x = pos.x;
      s.y = pos.y;
      s.z = pos.z;
      s.vx = Math.cos(a) * spd;
      s.vy = 3 + Math.random() * 5;
      s.vz = Math.sin(a) * spd;
      s.gravity = 14;
      s.drag = 0.95;
      s.scale0 = 1.3;
      s.scale1 = 0.08;
      s.rx = 0;
      s.ry = Math.atan2(s.vx, s.vz);
      s.rz = 0;
      s.vrx = 0;
      s.vry = 0;
      s.vrz = 0;
      s.color.setHex(i % 2 === 0 ? 0xff4f8b : 0xffd43b);
    }
  }

  emitConfetti(pos: THREE.Vector3): void {
    for (let i = 0; i < 110; i++) {
      const c = this.nextConfetti();
      c.active = true;
      c.age = 0;
      c.life = 2.2 + Math.random() * 1.8;
      const a = Math.random() * Math.PI * 2;
      const r = Math.random() * 1.2;
      const spd = 2.5 + Math.random() * 8.5;
      c.x = pos.x + Math.cos(a) * r;
      c.y = pos.y + 0.8 + Math.random() * 1.5;
      c.z = pos.z + Math.sin(a) * r;
      c.vx = Math.cos(a) * spd;
      c.vy = 7.5 + Math.random() * 8.5;
      c.vz = Math.sin(a) * spd;
      c.gravity = 6.2;
      c.drag = 0.965;
      c.scale0 = 1.1 + Math.random() * 0.8;
      c.scale1 = 0.85;
      c.rx = Math.random() * Math.PI * 2;
      c.ry = Math.random() * Math.PI * 2;
      c.rz = Math.random() * Math.PI * 2;
      c.vrx = (Math.random() - 0.5) * 11;
      c.vry = (Math.random() - 0.5) * 11;
      c.vrz = (Math.random() - 0.5) * 11;
      c.color.setHex(CONFETTI_COLORS[i % CONFETTI_COLORS.length]);
    }
  }

  private stepPool(pool: Particle[], mesh: THREE.InstancedMesh, dt: number): void {
    const dummy = this.dummy;
    const dragPow = dt * 60;
    let activeCount = 0;

    for (let i = 0; i < pool.length; i++) {
      const p = pool[i];
      if (!p.active) continue;

      p.age += dt;
      if (p.age >= p.life) {
        p.active = false;
        continue;
      }

      const d = Math.pow(p.drag, dragPow);
      p.vx *= d;
      p.vz *= d;
      p.vy = p.vy * d - p.gravity * dt;

      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.z += p.vz * dt;

      if (p.shape === 'spark') {
        p.ry = Math.atan2(p.vx, p.vz);
        p.rx = -Math.atan2(p.vy, Math.hypot(p.vx, p.vz) + 0.001);
      } else {
        p.rx += p.vrx * dt;
        p.ry += p.vry * dt;
        p.rz += p.vrz * dt;
      }

      const t = p.age / p.life;
      const sc = p.scale0 + (p.scale1 - p.scale0) * t;

      dummy.position.set(p.x, p.y, p.z);
      dummy.rotation.set(p.rx, p.ry, p.rz);
      dummy.scale.setScalar(sc);
      dummy.updateMatrix();
      mesh.setMatrixAt(activeCount, dummy.matrix);
      mesh.setColorAt(activeCount, p.color);
      activeCount++;
    }

    mesh.count = activeCount;
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  }

  update(dt: number): void {
    const safeDt = Math.min(Math.max(dt, 0), 0.1);
    this.stepPool(this.orbs, this.orbMesh, safeDt);
    this.stepPool(this.sparks, this.sparkMesh, safeDt);
    this.stepPool(this.confetti, this.confettiMesh, safeDt);
  }

  clear(): void {
    for (const p of this.orbs) p.active = false;
    for (const p of this.sparks) p.active = false;
    for (const p of this.confetti) p.active = false;
    this.orbMesh.count = 0;
    this.sparkMesh.count = 0;
    this.confettiMesh.count = 0;
    this.orbMesh.instanceMatrix.needsUpdate = true;
    this.sparkMesh.instanceMatrix.needsUpdate = true;
    this.confettiMesh.instanceMatrix.needsUpdate = true;
  }
}
