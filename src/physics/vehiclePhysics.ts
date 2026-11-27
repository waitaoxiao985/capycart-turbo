import { VOID_Y } from '../constants';
import type { InputState, TrackData, VehicleState, VehicleStepResult } from '../types';
import { checkHazards, resolveSideCurbs, sampleTrackSurface } from './trackCollision';

const NORMAL_MAX_SPEED = 28; // ~100 km/h display
const BOOST_MAX_SPEED = 46; // ~165 km/h display
const REVERSE_MAX_SPEED = 11;

const BASE_ACCEL = 35;
const BOOST_ACCEL = 72;
const BRAKE_DECEL = 44;
const COAST_DECEL = 11;

const GRAVITY = 32;
const JUMP_VY = 13.5;
const BOUNCE_VY = 20.0;

const COYOTE_TIME = 0.12;
const JUMP_BUFFER_TIME = 0.12;

const BASE_TURN_RATE = 2.35;
const DRIFT_TURN_BONUS = 0.85;

const NITRO_MAX = 100;
const NITRO_PASSIVE_REGEN = 7.5;
const NITRO_DRIFT_REGEN = 28;
const NITRO_DRAIN = 36;
const BOOST_PAD_REFILL = 34;
const BOOST_PAD_DURATION = 0.72;

function clamp(v: number, min: number, max: number): number {
  return v < min ? min : v > max ? max : v;
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * clamp(t, 0, 1);
}

/**
 * Arcade Mario-Kart inspired vehicle physics for CapyCart Turbo.
 * Steering convention: input.steer in [-1, 1] where -1 = Left, +1 = Right.
 * Heading convention: yaw = 0 faces -Z; forward = (-sin(yaw), -cos(yaw)).
 */
export class VehiclePhysics {
  private state: VehicleState;

  private coyoteTimer = 0;
  private jumpBufferTimer = 0;
  private prevJumpPressed = false;
  private padBoostTimer = 0;
  private boostPadCooldown = 0;
  private bouncePadCooldown = 0;
  private hazardCooldown = 0;
  private smoothedSteer = 0;

  constructor() {
    this.state = this.createInitialState({ x: 0, y: 0.1, z: 0 }, 0);
  }

  private createInitialState(
    pos: { x: number; y: number; z: number },
    yaw: number
  ): VehicleState {
    return {
      x: pos.x,
      y: pos.y,
      z: pos.z,
      vx: 0,
      vy: 0,
      vz: 0,
      yaw,
      pitch: 0,
      roll: 0,
      speed: 0,
      nitro: 50,
      grounded: true,
      drifting: false,
      boosting: false,
      airTime: 0,
      finished: false,
      fellOut: false,
    };
  }

  public reset(pos: { x: number; y: number; z: number }, yaw: number): void {
    this.state = this.createInitialState(pos, yaw);
    this.coyoteTimer = COYOTE_TIME;
    this.jumpBufferTimer = 0;
    this.prevJumpPressed = false;
    this.padBoostTimer = 0;
    this.boostPadCooldown = 0;
    this.bouncePadCooldown = 0;
    this.hazardCooldown = 0;
    this.smoothedSteer = 0;
  }

  public getState(): VehicleState {
    return { ...this.state };
  }

  public step(
    dt: number,
    input: InputState,
    track: TrackData,
    time: number
  ): VehicleStepResult {
    const safeDt = clamp(dt, 0.001, 0.05);
    const s = this.state;

    let impactForce = 0;
    let hitBoostPad = false;
    let hitBouncePad = false;
    let hitHazard = false;
    let jumped = false;
    let crossedFinish = false;

    // Update cooldown timers
    this.padBoostTimer = Math.max(0, this.padBoostTimer - safeDt);
    this.boostPadCooldown = Math.max(0, this.boostPadCooldown - safeDt);
    this.bouncePadCooldown = Math.max(0, this.bouncePadCooldown - safeDt);
    this.hazardCooldown = Math.max(0, this.hazardCooldown - safeDt);

    // Jump input buffer (rising edge) + coyote time
    const jumpRising = input.jump && !this.prevJumpPressed;
    this.prevJumpPressed = input.jump;
    if (jumpRising) {
      this.jumpBufferTimer = JUMP_BUFFER_TIME;
    } else {
      this.jumpBufferTimer = Math.max(0, this.jumpBufferTimer - safeDt);
    }

    if (s.grounded) {
      this.coyoteTimer = COYOTE_TIME;
    } else {
      this.coyoteTimer = Math.max(0, this.coyoteTimer - safeDt);
    }

    // Smooth steering for responsive yet crisp arcade feel
    const targetSteer = clamp(input.steer, -1, 1);
    const steerBlend = 1 - Math.exp(-16 * safeDt);
    this.smoothedSteer = lerp(this.smoothedSteer, targetSteer, steerBlend);

    // Current heading basis vectors (yaw = 0 => forward -Z, right +X)
    const fx0 = -Math.sin(s.yaw);
    const fz0 = -Math.cos(s.yaw);
    const rx0 = Math.cos(s.yaw);
    const rz0 = -Math.sin(s.yaw);

    let forwardVel = s.vx * fx0 + s.vz * fz0;
    let lateralVel = s.vx * rx0 + s.vz * rz0;
    const horizSpeed = Math.hypot(s.vx, s.vz);

    // Drift state: engaging drift key or hard cornering at speed while grounded
    const wantsDrift =
      s.grounded &&
      forwardVel > 13 &&
      Math.abs(this.smoothedSteer) > 0.25 &&
      (input.drift || (Math.abs(this.smoothedSteer) > 0.78 && forwardVel > 21));
    s.drifting = wantsDrift;

    // Nitro boost logic (manual Shift or active boost pad surge)
    const manualBoost = input.boost && s.nitro > 1.5;
    const padBoosting = this.padBoostTimer > 0;
    s.boosting = manualBoost || padBoosting;

    if (manualBoost && !padBoosting) {
      s.nitro = Math.max(0, s.nitro - NITRO_DRAIN * safeDt);
    } else {
      const regen =
        NITRO_PASSIVE_REGEN + (s.drifting ? NITRO_DRIFT_REGEN : 0);
      s.nitro = Math.min(NITRO_MAX, s.nitro + regen * safeDt);
    }

    // Steering yaw update
    const speedSteerFactor =
      horizSpeed < 0.8 ? 0 : clamp(horizSpeed / 6.5, 0.35, 1.0);
    const reverseSign = forwardVel < -0.6 ? -1 : 1;
    const turnRate =
      (BASE_TURN_RATE + (s.drifting ? DRIFT_TURN_BONUS : 0)) *
      (s.grounded ? 1.0 : 0.45);

    // steer = -1 turns left (+yaw), steer = +1 turns right (-yaw)
    s.yaw -= this.smoothedSteer * turnRate * speedSteerFactor * reverseSign * safeDt;

    // Recompute basis after yaw update, then re-project existing velocity
    const fx = -Math.sin(s.yaw);
    const fz = -Math.cos(s.yaw);
    const rx = Math.cos(s.yaw);
    const rz = -Math.sin(s.yaw);

    // Rotate forward momentum partially with heading for arcade grip (fuller when not drifting)
    if (s.grounded) {
      const gripRedirect = s.drifting ? 0.58 : 0.92;
      const newFwd = s.vx * fx + s.vz * fz;
      const newLat = s.vx * rx + s.vz * rz;
      forwardVel = lerp(newFwd, forwardVel, gripRedirect);
      lateralVel = lerp(newLat, lateralVel * 0.85, gripRedirect);
    } else {
      forwardVel = s.vx * fx + s.vz * fz;
      lateralVel = s.vx * rx + s.vz * rz;
    }

    // Throttle, brake & boost acceleration
    const throttle = clamp(input.throttle, 0, 1);
    const brake = clamp(input.brake, 0, 1);
    const maxSpeed = s.boosting ? BOOST_MAX_SPEED : NORMAL_MAX_SPEED;

    if (s.boosting) {
      forwardVel += BOOST_ACCEL * safeDt;
      if (forwardVel > maxSpeed) {
        forwardVel = lerp(forwardVel, maxSpeed, 1 - Math.exp(-8 * safeDt));
      }
    } else if (throttle > 0.01) {
      if (forwardVel < 0) {
        forwardVel += BRAKE_DECEL * throttle * safeDt;
      } else if (forwardVel < maxSpeed) {
        const accelScale = s.grounded ? 1.0 : 0.35;
        forwardVel = Math.min(
          maxSpeed,
          forwardVel + BASE_ACCEL * throttle * accelScale * safeDt
        );
      } else {
        // Smooth bleed-down after boost ends so speed feels exhilarating
        forwardVel = lerp(forwardVel, maxSpeed, 1 - Math.exp(-2.6 * safeDt));
      }
    } else if (brake > 0.01) {
      if (forwardVel > 0.5) {
        forwardVel = Math.max(0, forwardVel - BRAKE_DECEL * brake * safeDt);
      } else {
        forwardVel = Math.max(
          -REVERSE_MAX_SPEED,
          forwardVel - BASE_ACCEL * 0.65 * brake * safeDt
        );
      }
    } else if (s.grounded) {
      // Gentle rolling resistance
      if (Math.abs(forwardVel) < COAST_DECEL * safeDt) {
        forwardVel = 0;
      } else {
        forwardVel -= Math.sign(forwardVel) * COAST_DECEL * safeDt;
      }
    }

    // Lateral damping (tight grip normally, playful powerslide in drift)
    if (s.grounded) {
      const latDamp = s.drifting ? 4.2 : 12.5;
      lateralVel *= Math.exp(-latDamp * safeDt);
      if (s.drifting) {
        // Subtle outward tail kick feel
        lateralVel += this.smoothedSteer * 5.2 * safeDt;
      }
    } else {
      lateralVel *= Math.exp(-0.9 * safeDt);
    }

    // Reconstruct horizontal world velocity
    s.vx = fx * forwardVel + rx * lateralVel;
    s.vz = fz * forwardVel + rz * lateralVel;

    // Execute buffered jump with coyote time
    if (this.jumpBufferTimer > 0 && this.coyoteTimer > 0) {
      s.vy = JUMP_VY;
      s.grounded = false;
      this.coyoteTimer = 0;
      this.jumpBufferTimer = 0;
      jumped = true;
    }

    // Apply gravity
    if (!s.grounded) {
      s.vy -= GRAVITY * safeDt;
      s.vy = Math.max(s.vy, -48);
    }

    // Integrate position
    const prevY = s.y;
    const wasGrounded = s.grounded;
    s.x += s.vx * safeDt;
    s.y += s.vy * safeDt;
    s.z += s.vz * safeDt;

    // Resolve side curbs so players smoothly hug rails instead of clipping off
    const curb = resolveSideCurbs(s.x, s.y, s.z, s.vx, s.vz, track);
    if (curb.hitCurb) {
      s.x = curb.x;
      s.z = curb.z;
      s.vx = curb.vx;
      s.vz = curb.vz;
      impactForce = Math.max(impactForce, curb.impactStrength * 0.45);
    }

    // Sample track surface after motion
    const surf = sampleTrackSurface(s.x, s.y, s.z, track);

    if (surf.onFinish) {
      crossedFinish = true;
      s.finished = true;
    }

    if (surf.grounded) {
      const heightDiff = s.y - surf.surfaceY;

      if (wasGrounded && !jumped && heightDiff <= 0.7 && s.vy <= 4.0) {
        // Smoothly stay glued to road & ramps (including ramp crests)
        s.y = surf.surfaceY;
        s.vy = 0;
        s.grounded = true;
        s.airTime = 0;
      } else if (
        !wasGrounded &&
        s.vy <= 0 &&
        prevY >= surf.surfaceY - 0.55 &&
        s.y <= surf.surfaceY + 0.14
      ) {
        // Landed from air!
        const landingSpeed = -s.vy;
        s.y = surf.surfaceY;
        s.vy = 0;
        s.grounded = true;
        s.airTime = 0;

        if (landingSpeed > 10.5) {
          impactForce = Math.max(
            impactForce,
            clamp((landingSpeed - 10.5) / 17.5, 0, 1.35)
          );
        }
      } else if (s.y < surf.surfaceY && prevY >= surf.surfaceY - 0.65) {
        // Catch slight penetration into a ramp while moving fast horizontally
        s.y = surf.surfaceY;
        s.vy = Math.max(0, s.vy);
        s.grounded = true;
        s.airTime = 0;
      } else {
        s.grounded = false;
        s.airTime += safeDt;
      }
    } else {
      s.grounded = false;
      s.airTime += safeDt;
    }

    // Trigger special tiles when grounded
    if (s.grounded && surf.tile) {
      if (surf.onBoostPad && this.boostPadCooldown <= 0) {
        hitBoostPad = true;
        this.boostPadCooldown = 0.35;
        this.padBoostTimer = BOOST_PAD_DURATION;
        s.nitro = Math.min(NITRO_MAX, s.nitro + BOOST_PAD_REFILL);
        s.boosting = true;

        // Instant burst along heading
        const curFwd = s.vx * fx + s.vz * fz;
        const boostedFwd = Math.max(curFwd + 10, 38);
        const curLat = s.vx * rx + s.vz * rz;
        s.vx = fx * Math.min(boostedFwd, BOOST_MAX_SPEED) + rx * curLat * 0.6;
        s.vz = fz * Math.min(boostedFwd, BOOST_MAX_SPEED) + rz * curLat * 0.6;
      }

      if (surf.onBouncePad && this.bouncePadCooldown <= 0) {
        hitBouncePad = true;
        this.bouncePadCooldown = 0.32;
        s.vy = BOUNCE_VY;
        s.grounded = false;
        this.coyoteTimer = 0;
        s.y = surf.surfaceY + 0.15;
      }
    }

    // Check dynamic hazards (swinging hammer & sliding roller)
    if (this.hazardCooldown <= 0) {
      const hazard = checkHazards(s.x, s.y, s.z, track, time);
      if (hazard.hit) {
        hitHazard = true;
        this.hazardCooldown = 0.55;
        s.vx = s.vx * 0.25 + hazard.impulseX;
        s.vz = s.vz * 0.25 + hazard.impulseZ;
        s.vy = Math.max(s.vy, hazard.impulseY);
        s.grounded = false;
        this.coyoteTimer = 0;
        impactForce = Math.max(impactForce, 1.35);
      }
    }

    // Compute pitch and roll for expressive visual tilt
    let targetPitch = 0;
    if (s.grounded && surf.tile) {
      const slopeDot = fx * surf.normalX + fz * surf.normalZ;
      targetPitch = Math.asin(clamp(-slopeDot, -0.55, 0.55));
      // Add subtle rocket wheelie tilt when boosting on flat road
      if (s.boosting) {
        targetPitch += 0.06;
      }
    } else {
      targetPitch = clamp(s.vy * 0.022, -0.34, 0.34);
    }

    const speedRatio = clamp(Math.hypot(s.vx, s.vz) / NORMAL_MAX_SPEED, 0, 1.3);
    const targetRoll = clamp(
      this.smoothedSteer * speedRatio * (s.drifting ? 0.24 : 0.13),
      -0.28,
      0.28
    );

    const orientBlend = 1 - Math.exp(-12 * safeDt);
    s.pitch = lerp(s.pitch, targetPitch, orientBlend);
    s.roll = lerp(s.roll, targetRoll, orientBlend);

    // Update scalar horizontal speed & void check
    s.speed = Math.hypot(s.vx, s.vz);
    if (s.y < VOID_Y) {
      s.fellOut = true;
    }

    return {
      state: { ...s },
      impactForce,
      hitBoostPad,
      hitBouncePad,
      hitHazard,
      jumped,
      crossedFinish,
    };
  }
}
