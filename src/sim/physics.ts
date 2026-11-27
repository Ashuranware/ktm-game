import type { BikeState, ControlInput, SurfaceType } from './types';

// KTM 390 Duke mechanical constants (373.2cc single-cylinder, 6-speed)
export const IDLE_RPM = 1450;
export const MAX_RPM = 10800;
export const REDLINE_RPM = 9600;
export const CRANK_DURATION = 0.32;

// Overall gear ratios calibrated so 6th gear @ 10,000 RPM ≈ 168 km/h (46.7 m/s)
// Speed (m/s) = (RPM / 60) * 2 * PI * WHEEL_RADIUS / (PRIMARY_DRIVE * GEAR_RATIO * FINAL_DRIVE)
export const WHEEL_RADIUS = 0.305; // 17" rim + 110/70 & 150/60 tyres
export const PRIMARY_DRIVE = 2.26;
export const FINAL_DRIVE = 3.0;
export const GEAR_RATIOS: readonly number[] = [
  0,    // Neutral
  2.67, // 1st (~56 km/h @ 9.5k)
  1.94, // 2nd (~78 km/h @ 9.5k)
  1.47, // 3rd (~102 km/h @ 9.5k)
  1.20, // 4th (~126 km/h @ 9.5k)
  1.04, // 5th (~145 km/h @ 9.5k)
  0.94, // 6th (~168 km/h @ 10k)
];

const BIKE_MASS_KG = 235; // 165 kg wet bike + 70 kg rider
const GRAVITY = 9.81;
const AIR_DENSITY = 1.225;
const CDA = 0.34; // naked streetfighter drag area
const ROLLING_COEFF = 0.014;

export function createInitialBikeState(x = 0, z = 0, heading = 0): BikeState {
  return {
    x,
    y: 0,
    z,
    heading,
    speed: 0,
    steerAngle: 0,
    leanAngle: 0,
    engineRunning: false,
    crankingTimer: 0,
    gear: 0,
    rpm: 0,
    clutchEngaged: 1,
    fuel: 100,
    frontForkCompression: 0,
    frontForkVelocity: 0,
    rearShockCompression: 0,
    rearShockVelocity: 0,
    wheelRotation: 0,
    pitchAngle: 0,
    surface: 'asphalt',
    absActive: false,
    brakingLight: false,
    distanceMeters: 0,
    topSpeedKmh: 0,
    collisionTrauma: 0,
    lastShiftTime: 0,
  };
}

/**
 * Realistic 373cc DOHC single-cylinder torque curve (Nm) as a function of RPM.
 */
export function getEngineTorqueNm(rpm: number): number {
  if (rpm < 1000) return 10;
  if (rpm > MAX_RPM) return 0;
  // Smooth bell-shaped curve peaking around 7,200 RPM (~37 Nm)
  const norm = (rpm - 7200) / 4200;
  const peak = 37.5;
  const torque = peak * Math.exp(-0.55 * norm * norm);
  // Soft rev limiter taper above redline
  if (rpm > REDLINE_RPM) {
    const t = Math.max(0, 1 - (rpm - REDLINE_RPM) / (MAX_RPM - REDLINE_RPM));
    return torque * t;
  }
  return Math.max(12, torque);
}

export function getSurfaceGrip(surface: SurfaceType, isRaining: boolean): number {
  const wetFactor = isRaining ? 0.8 : 1.0;
  if (surface === 'asphalt') return 1.05 * wetFactor;
  if (surface === 'shoulder') return 0.72 * wetFactor;
  return 0.56 * wetFactor;
}

export function toggleEngine(bike: BikeState): BikeState {
  if (bike.engineRunning || bike.crankingTimer > 0) {
    return {
      ...bike,
      engineRunning: false,
      crankingTimer: 0,
    };
  }
  if (bike.fuel <= 0.1) {
    return bike;
  }
  return {
    ...bike,
    crankingTimer: CRANK_DURATION,
  };
}

export function shiftGearUp(bike: BikeState, nowSec: number): BikeState {
  const nextGear = Math.min(6, bike.gear + 1);
  if (nextGear === bike.gear) return bike;
  return {
    ...bike,
    gear: nextGear,
    lastShiftTime: nowSec,
  };
}

export function shiftGearDown(bike: BikeState, nowSec: number): BikeState {
  const nextGear = Math.max(0, bike.gear - 1);
  if (nextGear === bike.gear) return bike;
  // Slight rev-match blip when downshifting while moving
  const blip = bike.engineRunning && bike.speed > 4 ? Math.min(MAX_RPM, bike.rpm + 900) : bike.rpm;
  return {
    ...bike,
    gear: nextGear,
    rpm: blip,
    lastShiftTime: nowSec,
  };
}

function damp(current: number, target: number, lambda: number, dt: number): number {
  return current + (target - current) * (1 - Math.exp(-lambda * dt));
}

/**
 * Advances KTM 390 Duke longitudinal, lateral, drivetrain, and suspension physics by dt seconds.
 */
export function stepBikePhysics(
  bike: BikeState,
  input: ControlInput,
  surface: SurfaceType,
  isRaining: boolean,
  dtRaw: number
): BikeState {
  const dt = Math.min(Math.max(dtRaw, 0), 0.05);
  if (dt === 0) return bike;

  const next: BikeState = { ...bike, surface };
  next.collisionTrauma = Math.max(0, next.collisionTrauma - dt * 1.4);

  // 1. Starter cranking & fuel cutoff
  if (next.crankingTimer > 0) {
    next.crankingTimer -= dt;
    next.rpm = 650 + Math.sin(next.crankingTimer * 40) * 120;
    if (next.crankingTimer <= 0) {
      next.crankingTimer = 0;
      next.engineRunning = next.fuel > 0.1;
      next.rpm = next.engineRunning ? IDLE_RPM + 350 : 0;
    }
  }

  if (next.fuel <= 0) {
    next.fuel = 0;
    next.engineRunning = false;
  }

  const grip = getSurfaceGrip(surface, isRaining);
  const wheelCircumference = 2 * Math.PI * WHEEL_RADIUS;
  const throttleAmount = input.throttle && next.engineRunning ? 1 : 0;

  // 2. Clutch & Drivetrain
  const manualClutchPulled = input.clutch;
  const gearRatio = GEAR_RATIOS[next.gear] ?? 0;
  const totalRatio = gearRatio * PRIMARY_DRIVE * FINAL_DRIVE;

  let driveForceN = 0;

  if (next.gear === 0 || manualClutchPulled) {
    next.clutchEngaged = damp(next.clutchEngaged, 0, 14, dt);
    if (next.engineRunning) {
      const targetFreeRpm = throttleAmount > 0 ? MAX_RPM - 350 : IDLE_RPM;
      const rate = throttleAmount > 0 ? 5.8 : 4.2;
      next.rpm = damp(next.rpm, targetFreeRpm, rate, dt);
    } else if (next.crankingTimer <= 0) {
      next.rpm = damp(next.rpm, 0, 6, dt);
    }
  } else {
    // Gear 1..6 with automatic launch clutch slip below 12 km/h (3.3 m/s)
    const wheelRps = Math.max(0, next.speed) / wheelCircumference;
    const coupledRpm = wheelRps * 60 * totalRatio;

    if (next.engineRunning) {
      // Launch assist: slip clutch smoothly when accelerating from low speed
      const slipSpeedThreshold = next.gear === 1 ? 4.8 : 3.0;
      if (next.speed < slipSpeedThreshold && throttleAmount > 0) {
        const slipTargetRpm = Math.max(coupledRpm, 3400 + throttleAmount * 2200);
        next.rpm = damp(next.rpm, slipTargetRpm, 8.5, dt);
        next.clutchEngaged = damp(next.clutchEngaged, 0.45 + 0.55 * (next.speed / slipSpeedThreshold), 8, dt);
      } else {
        const minIdleCoupled = Math.max(IDLE_RPM, coupledRpm);
        next.rpm = damp(next.rpm, Math.min(MAX_RPM, minIdleCoupled), 14, dt);
        next.clutchEngaged = damp(next.clutchEngaged, 1.0, 12, dt);
      }

      if (throttleAmount > 0) {
        const torqueNm = getEngineTorqueNm(next.rpm);
        // Multiply by drivetrain efficiency (0.91) and effective ratio
        const wheelTorqueNm = torqueNm * totalRatio * 0.91 * (0.65 + 0.35 * next.clutchEngaged);
        driveForceN = wheelTorqueNm / WHEEL_RADIUS;
      } else if (next.speed > 1.2) {
        // Engine braking
        driveForceN = -(110 + next.rpm * 0.025) * (gearRatio / 1.5);
      }
    } else {
      // Engine off in gear: mild compression drag
      next.rpm = damp(next.rpm, Math.min(MAX_RPM, coupledRpm * 0.6), 6, dt);
      if (next.speed > 0.2) {
        driveForceN = -180 * (gearRatio / 1.5);
      }
    }
  }

  // Fuel consumption when engine running
  if (next.engineRunning) {
    const loadFactor = 0.2 + 0.8 * throttleAmount + (next.rpm / MAX_RPM) * 0.5;
    next.fuel = Math.max(0, next.fuel - dt * 0.085 * loadFactor);
  }

  // 3. Longitudinal Forces: Drag, Rolling Resistance, Hydraulic + Emergency Brakes
  const v = next.speed;
  const aeroDragN = 0.5 * AIR_DENSITY * CDA * v * Math.abs(v);
  const rollingDragN =
    Math.abs(v) > 0.05
      ? Math.sign(v) * BIKE_MASS_KG * GRAVITY * (ROLLING_COEFF + (surface === 'offroad' ? 0.045 : 0))
      : 0;

  let brakeForceN = 0;
  const brakingRequested = input.brake || input.emergencyBrake;
  next.brakingLight = brakingRequested;
  next.absActive = false;

  if (brakingRequested) {
    if (v > 0.15) {
      const maxTireBrakeN = BIKE_MASS_KG * GRAVITY * grip;
      const requestedDecel = input.emergencyBrake ? maxTireBrakeN * 1.02 : maxTireBrakeN * 0.78;
      // Simulate subtle ABS pulse when emergency braking at high speed or on wet/loose surfaces
      if (input.emergencyBrake && v > 5) {
        next.absActive = true;
      }
      brakeForceN = -Math.min(requestedDecel, maxTireBrakeN);
    } else if (input.brake && !input.throttle) {
      // Gentle foot walk-back reverse at parking speed
      brakeForceN = -BIKE_MASS_KG * 1.4;
    }
  }

  // Traction cap on drive force
  const maxDriveGripN = BIKE_MASS_KG * GRAVITY * grip * 0.92;
  const clampedDriveN = Math.min(driveForceN, maxDriveGripN);

  const netForceN = clampedDriveN - aeroDragN - rollingDragN + brakeForceN;
  const accelMs2 = netForceN / BIKE_MASS_KG;

  const prevSpeed = next.speed;
  next.speed += accelMs2 * dt;

  // Prevent reverse acceleration faster than walking pace (-2.2 m/s)
  if (next.speed < -2.2) next.speed = -2.2;
  if (!input.brake && !input.throttle && Math.abs(next.speed) < 0.08) {
    next.speed = 0;
  }

  const actualAccelMs2 = (next.speed - prevSpeed) / dt;

  // 4. Speed-Dependent Steering & Lean Physics
  const steerInput = (input.steerLeft ? 1 : 0) - (input.steerRight ? 1 : 0);
  const absSpeed = Math.abs(next.speed);

  // Max lean angle scales up with speed, peaking around 42 deg (~0.73 rad)
  const speedNorm = Math.min(1, absSpeed / 14);
  const maxLeanRad = 0.73 * speedNorm * Math.min(1, grip / 0.85);
  const targetLean = steerInput * maxLeanRad;
  next.leanAngle = damp(next.leanAngle, targetLean, 7.5, dt);

  // Handlebar visual angle: tight at parking speed, subtle counter-steer feel at high speed
  const lowSpeedSteer = steerInput * 0.42 * (1 - speedNorm * 0.78);
  const highSpeedCounter = -steerInput * 0.06 * speedNorm;
  next.steerAngle = damp(next.steerAngle, lowSpeedSteer + highSpeedCounter, 11, dt);

  // Yaw rate derived from bicycle geometry / centripetal balance
  if (absSpeed > 0.15) {
    const dirSign = next.speed >= 0 ? 1 : -1;
    // At low speed steering dominates; at high speed lean angle drives turn radius smoothly
    const lowSpeedTurn = steerInput * 1.85 * Math.min(1, absSpeed / 4.5) * (1 - speedNorm * 0.65);
    const leanTurn = Math.tan(next.leanAngle) * (GRAVITY / Math.max(absSpeed, 7.5));
    const yawRate = (lowSpeedTurn + leanTurn * speedNorm) * dirSign;
    next.heading += yawRate * dt;
  }

  // Integrate world position (heading 0 = -Z, +heading turns left -> -X)
  const forwardX = -Math.sin(next.heading);
  const forwardZ = -Math.cos(next.heading);
  next.x += forwardX * next.speed * dt;
  next.z += forwardZ * next.speed * dt;

  // Distance & wheel rotation
  const stepDist = Math.abs(next.speed) * dt;
  next.distanceMeters += stepDist;
  next.wheelRotation += (next.speed * dt) / WHEEL_RADIUS;

  const kmh = Math.abs(next.speed) * 3.6;
  if (kmh > next.topSpeedKmh) {
    next.topSpeedKmh = kmh;
  }

  // 5. Front & Rear Suspension Spring-Damper Kinematics
  // Braking transfers weight forward (compressing front fork, extending rear)
  // Acceleration squats rear shock and unloads front fork
  const roadChatter =
    surface === 'offroad' && absSpeed > 1
      ? Math.sin(next.distanceMeters * 5.2) * 0.018
      : surface === 'shoulder' && absSpeed > 2
      ? Math.sin(next.distanceMeters * 6.0) * 0.006
      : 0;

  const targetFront = Math.max(-0.055, Math.min(0.075, -actualAccelMs2 * 0.0055 + roadChatter));
  const targetRear = Math.max(-0.045, Math.min(0.065, actualAccelMs2 * 0.0045 + roadChatter));

  // Second-order spring-damper integration
  const kSpring = 140;
  const cDamper = 18;

  const frontForce = kSpring * (targetFront - next.frontForkCompression) - cDamper * next.frontForkVelocity;
  next.frontForkVelocity += frontForce * dt;
  next.frontForkCompression += next.frontForkVelocity * dt;

  const rearForce = kSpring * (targetRear - next.rearShockCompression) - cDamper * next.rearShockVelocity;
  next.rearShockVelocity += rearForce * dt;
  next.rearShockCompression += next.rearShockVelocity * dt;

  // Chassis pitch from front/rear suspension delta
  next.pitchAngle = (next.rearShockCompression - next.frontForkCompression) * 0.85;

  return next;
}
