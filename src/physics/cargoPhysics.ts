import type * as THREE from 'three';
import { DEFAULT_CARGO, VOID_Y } from '../constants';
import type { CargoKind, CargoStepResult, VehicleState } from '../types';

interface CargoSlot {
  kind: CargoKind;
  mesh: THREE.Group;
  intact: boolean;
  // Local spring state relative to cart basket
  swayX: number;
  swayZ: number;
  velX: number;
  velZ: number;
  bounceY: number;
  bounceVy: number;
  // Detached world ballistic physics
  wx: number;
  wy: number;
  wz: number;
  wvx: number;
  wvy: number;
  wvz: number;
  rx: number;
  ry: number;
  rz: number;
  avx: number;
  avy: number;
  avz: number;
  floorY: number;
}

const BASE_Y_OFFSET = 0.95;
const STACK_STEP_Y = 0.5;
const POP_COOLDOWN_SEC = 0.6;
const DETACHED_GRAVITY = 28;

function clamp(v: number, min: number, max: number): number {
  return v < min ? min : v > max ? max : v;
}

function wrapAngleDelta(a: number): number {
  let d = a;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  return d;
}

/**
 * Tethered Spring-Stack Cargo Physics for CapyCart Turbo.
 * Keeps 5 blind-box cargo items hilariously wobbling in a tall stack driven by
 * drift G-force, acceleration pitch, and landings. Pops the top item into full
 * tumbling parabolic physics only on major shocks or sustained drift overload.
 */
export class CargoSystem {
  private readonly scene: THREE.Scene;
  private readonly createCargoMesh: (kind: CargoKind) => THREE.Group;

  private slots: CargoSlot[] = [];
  private wobbleStress = 0;
  private popCooldown = 0;

  private hasPrevVehicle = false;
  private prevVx = 0;
  private prevVy = 0;
  private prevVz = 0;
  private prevYaw = 0;

  constructor(
    scene: THREE.Scene,
    createCargoMesh: (kind: CargoKind) => THREE.Group
  ) {
    this.scene = scene;
    this.createCargoMesh = createCargoMesh;
  }

  public reset(
    cartPos: { x: number; y: number; z: number },
    cartYaw: number,
    items: CargoKind[] = DEFAULT_CARGO
  ): void {
    this.clearMeshes();

    this.wobbleStress = 0;
    this.popCooldown = 0;
    this.hasPrevVehicle = false;
    this.prevVx = 0;
    this.prevVy = 0;
    this.prevVz = 0;
    this.prevYaw = cartYaw;

    this.slots = items.map((kind, i) => {
      const mesh = this.createCargoMesh(kind);
      const y = cartPos.y + BASE_Y_OFFSET + i * STACK_STEP_Y;
      mesh.position.set(cartPos.x, y, cartPos.z);
      mesh.rotation.set(0, cartYaw, 0);
      mesh.visible = true;
      this.scene.add(mesh);

      return {
        kind,
        mesh,
        intact: true,
        swayX: 0,
        swayZ: 0,
        velX: 0,
        velZ: 0,
        bounceY: 0,
        bounceVy: 0,
        wx: cartPos.x,
        wy: y,
        wz: cartPos.z,
        wvx: 0,
        wvy: 0,
        wvz: 0,
        rx: 0,
        ry: cartYaw,
        rz: 0,
        avx: 0,
        avy: 0,
        avz: 0,
        floorY: cartPos.y,
      };
    });
  }

  public step(
    dt: number,
    vehicleState: VehicleState,
    impactForce: number,
    time: number
  ): CargoStepResult {
    const safeDt = clamp(dt, 0.001, 0.05);
    this.popCooldown = Math.max(0, this.popCooldown - safeDt);

    // Cart local heading axes (yaw = 0 => forward -Z, right +X)
    const fx = -Math.sin(vehicleState.yaw);
    const fz = -Math.cos(vehicleState.yaw);
    const rx = Math.cos(vehicleState.yaw);
    const rz = -Math.sin(vehicleState.yaw);

    // Estimate linear & turning accelerations from velocity deltas
    let latAccel = 0;
    let fwdAccel = 0;
    let vertShock = 0;

    if (this.hasPrevVehicle) {
      const ax = (vehicleState.vx - this.prevVx) / safeDt;
      const az = (vehicleState.vz - this.prevVz) / safeDt;
      const ay = (vehicleState.vy - this.prevVy) / safeDt;
      const yawRate = wrapAngleDelta(vehicleState.yaw - this.prevYaw) / safeDt;

      // Clamp spikes so instant boosts feel punchy without numerical explosion
      latAccel = clamp(ax * rx + az * rz - vehicleState.speed * yawRate * 0.55, -65, 65);
      fwdAccel = clamp(ax * fx + az * fz, -65, 65);
      vertShock = clamp(ay, -50, 50);
    }

    this.hasPrevVehicle = true;
    this.prevVx = vehicleState.vx;
    this.prevVy = vehicleState.vy;
    this.prevVz = vehicleState.vz;
    this.prevYaw = vehicleState.yaw;

    // Apply impact kick to intact stack
    if (impactForce > 0.15) {
      const kickSign = Math.sin(time * 37.3) >= 0 ? 1 : -1;
      for (let i = 0; i < this.slots.length; i++) {
        const slot = this.slots[i];
        if (!slot.intact) continue;
        const amp = 1 + i * 0.42;
        slot.velX += kickSign * impactForce * 3.2 * amp;
        slot.velZ += -impactForce * 2.1 * amp;
        slot.bounceVy += impactForce * (1.8 + i * 0.45);
      }
    }

    // Update intact spring-stack and accumulate max sway ratio
    let maxSwayRatio = 0;
    let stackIndex = 0;
    let parentSwayX = 0;
    let parentSwayZ = 0;
    let topIntactIdx = -1;

    for (let i = 0; i < this.slots.length; i++) {
      const slot = this.slots[i];
      if (!slot.intact) {
        this.stepDetached(slot, safeDt);
        continue;
      }

      topIntactIdx = i;
      const amp = 1 + stackIndex * 0.48;
      const stiffness = Math.max(18, 36 - stackIndex * 2.8);
      const damping = Math.max(3.6, 6.2 - stackIndex * 0.35);
      const maxSway = 0.48 + stackIndex * 0.16;

      // Subtle playful idle bobbing while moving fast
      const roadFlutter =
        vehicleState.grounded && vehicleState.speed > 4
          ? Math.sin(time * (11 + stackIndex * 2.3) + stackIndex * 1.4) *
            0.35 *
            clamp(vehicleState.speed / 28, 0, 1.3)
          : 0;

      // Inertia pushes opposite to cart acceleration
      const driveX = -latAccel * 0.036 * amp + roadFlutter;
      const driveZ = fwdAccel * 0.024 * amp;

      const accX = driveX - stiffness * slot.swayX - damping * slot.velX;
      const accZ = driveZ - stiffness * slot.swayZ - damping * slot.velZ;

      slot.velX += accX * safeDt;
      slot.velZ += accZ * safeDt;
      slot.swayX += slot.velX * safeDt;
      slot.swayZ += slot.velZ * safeDt;

      // Soft tether clamp so tower bends comically instead of teleporting
      const swayMag = Math.hypot(slot.swayX, slot.swayZ);
      if (swayMag > maxSway) {
        const scale = maxSway / swayMag;
        slot.swayX *= scale;
        slot.swayZ *= scale;
        slot.velX *= 0.65;
        slot.velZ *= 0.65;
      }

      // Vertical spring bounce on jumps/landings
      const bounceDrive = clamp(-vertShock * 0.008 * amp, -2.5, 2.5);
      slot.bounceVy += (bounceDrive - 48 * slot.bounceY - 7.5 * slot.bounceVy) * safeDt;
      slot.bounceY = clamp(slot.bounceY + slot.bounceVy * safeDt, -0.06, 0.42);

      // Accumulate leaning tower offset from lower items
      const localX = slot.swayX + parentSwayX * 0.58;
      const localZ = slot.swayZ + parentSwayZ * 0.58;
      const localY = BASE_Y_OFFSET + stackIndex * STACK_STEP_Y + slot.bounceY;

      parentSwayX = localX;
      parentSwayZ = localZ;

      const swayRatio = Math.hypot(slot.swayX, slot.swayZ) / maxSway;
      if (swayRatio > maxSwayRatio) {
        maxSwayRatio = swayRatio;
      }

      // Transform basket-local offset into world space
      const wx = vehicleState.x + rx * localX - fx * localZ;
      const wz = vehicleState.z + rz * localX - fz * localZ;
      const wy = vehicleState.y + localY;

      slot.wx = wx;
      slot.wy = wy;
      slot.wz = wz;
      slot.mesh.position.set(wx, wy, wz);

      // Expressive lean + cart pitch/roll
      const tiltGain = 0.58 + stackIndex * 0.14;
      slot.mesh.rotation.order = 'YXZ';
      slot.mesh.rotation.y = vehicleState.yaw;
      slot.mesh.rotation.x = clamp(vehicleState.pitch + localZ * tiltGain, -0.75, 0.75);
      slot.mesh.rotation.z = clamp(vehicleState.roll - localX * tiltGain, -0.75, 0.75);

      stackIndex++;
    }

    // Update wobbleStress (0..1+)
    if (topIntactIdx >= 0) {
      // Sustained extreme drift/sway gradually builds stress
      if (maxSwayRatio > 0.62) {
        const overload = (maxSwayRatio - 0.62) / 0.38;
        const driftMult = vehicleState.drifting ? 0.52 : 0.32;
        this.wobbleStress += overload * driftMult * safeDt;
      } else {
        // Steady driving smoothly calms the tower down
        this.wobbleStress = Math.max(0, this.wobbleStress - 0.48 * safeDt);
      }

      // Shocks add instant stress
      if (impactForce >= 1.05) {
        // Major hazard bonk (hammer / roller)
        this.wobbleStress += 0.95;
      } else if (impactForce >= 0.7) {
        // Hard landing
        this.wobbleStress += impactForce * 0.65;
      } else if (impactForce > 0.15) {
        // Mild bump or curb tap -> comedic wobble without instant drop
        this.wobbleStress += impactForce * 0.25;
      }
    } else {
      this.wobbleStress = 0;
    }

    // Pop ONLY the top remaining item on major shock or stress overload
    const poppedPositions: Array<{ x: number; y: number; z: number }> = [];
    const shouldPop =
      topIntactIdx >= 0 &&
      this.popCooldown <= 0 &&
      (this.wobbleStress >= 1.0 || impactForce >= 1.05);

    if (shouldPop) {
      const popped = this.slots[topIntactIdx];
      popped.intact = false;
      popped.floorY = vehicleState.y;

      // Launch outward in sway direction with comical tumbling spin
      const swayDirX = Math.abs(popped.swayX) > 0.04 ? Math.sign(popped.swayX) : Math.sin(time * 13.7) >= 0 ? 1 : -1;
      const lateralBurst = swayDirX * (5.5 + Math.min(4.5, impactForce * 3.2));
      const backBurst = -3.5 - Math.min(3.5, impactForce * 2.0);

      popped.wvx = vehicleState.vx * 0.65 + rx * lateralBurst + fx * backBurst;
      popped.wvz = vehicleState.vz * 0.65 + rz * lateralBurst + fz * backBurst;
      popped.wvy = Math.max(vehicleState.vy * 0.4, 0) + 8.5 + Math.min(4.0, impactForce * 2.5);

      popped.rx = popped.mesh.rotation.x;
      popped.ry = popped.mesh.rotation.y;
      popped.rz = popped.mesh.rotation.z;
      popped.avx = (swayDirX > 0 ? 1 : -1) * 6.5;
      popped.avy = 4.2;
      popped.avz = -swayDirX * 8.5;

      poppedPositions.push({ x: popped.wx, y: popped.wy, z: popped.wz });

      // Relief & brief grace period so one bump never dumps the whole stack at once
      this.wobbleStress = 0.34;
      this.popCooldown = POP_COOLDOWN_SEC;
    }

    const displayStress = clamp(Math.max(this.wobbleStress, maxSwayRatio * 0.65), 0, 1);

    return {
      remaining: this.getRemainingCount(),
      total: this.slots.length,
      maxStress: displayStress,
      poppedPositions,
    };
  }

  private stepDetached(slot: CargoSlot, dt: number): void {
    if (!slot.mesh.visible) return;

    slot.wvy -= DETACHED_GRAVITY * dt;
    slot.wx += slot.wvx * dt;
    slot.wy += slot.wvy * dt;
    slot.wz += slot.wvz * dt;

    // Playful bounce on approximate road elevation before tumbling off
    if (slot.wy < slot.floorY + 0.25 && slot.wvy < 0 && slot.wy > VOID_Y) {
      slot.wy = slot.floorY + 0.25;
      slot.wvy = -slot.wvy * 0.48;
      slot.wvx *= 0.78;
      slot.wvz *= 0.78;
      slot.avx *= 0.75;
      slot.avz *= 0.75;
      if (Math.abs(slot.wvy) < 1.2) {
        slot.wvy = 0;
        slot.avx *= 0.5;
        slot.avy *= 0.5;
        slot.avz *= 0.5;
      }
    }

    slot.rx += slot.avx * dt;
    slot.ry += slot.avy * dt;
    slot.rz += slot.avz * dt;

    slot.mesh.position.set(slot.wx, slot.wy, slot.wz);
    slot.mesh.rotation.set(slot.rx, slot.ry, slot.rz);

    if (slot.wy < VOID_Y - 12) {
      slot.mesh.visible = false;
    }
  }

  public getRemainingCount(): number {
    let count = 0;
    for (let i = 0; i < this.slots.length; i++) {
      if (this.slots[i].intact) count++;
    }
    return count;
  }

  public getTotalCount(): number {
    return this.slots.length;
  }

  public getMaxStress(): number {
    return clamp(this.wobbleStress, 0, 1);
  }

  public getCargoItemsStatus(): Array<{ kind: CargoKind; intact: boolean }> {
    return this.slots.map((s) => ({ kind: s.kind, intact: s.intact }));
  }

  public dispose(): void {
    this.clearMeshes();
  }

  private clearMeshes(): void {
    for (let i = 0; i < this.slots.length; i++) {
      const mesh = this.slots[i].mesh;
      this.scene.remove(mesh);
    }
    this.slots = [];
  }
}
