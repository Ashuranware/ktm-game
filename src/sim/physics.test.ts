import test from 'node:test';
import assert from 'node:assert/strict';
import {
  CRANK_DURATION,
  IDLE_RPM,
  createInitialBikeState,
  shiftGearDown,
  shiftGearUp,
  stepBikePhysics,
  toggleEngine,
} from './physics';
import {
  createInitialTraffic,
  createTimeTrialCheckpoints,
  generateCityObstacles,
  getSpawnTransform,
  getSurfaceAt,
  resolveWorldCollisions,
  stepTraffic,
} from './worldLogic';
import type { ControlInput } from './types';

const NO_INPUT: ControlInput = {
  throttle: false,
  brake: false,
  emergencyBrake: false,
  steerLeft: false,
  steerRight: false,
  clutch: false,
};

test('engine cranking transitions to running idle RPM', () => {
  let bike = createInitialBikeState();
  assert.equal(bike.engineRunning, false);
  bike = toggleEngine(bike);
  assert.ok(bike.crankingTimer > 0);

  // Advance past crank duration
  for (let i = 0; i < 12; i++) {
    bike = stepBikePhysics(bike, NO_INPUT, 'asphalt', false, 0.04);
  }
  assert.equal(bike.engineRunning, true);
  assert.ok(bike.rpm >= IDLE_RPM - 100);
});

test('shifting gears up and down stays within 0..6 and accelerates bike', () => {
  let bike = createInitialBikeState();
  bike.engineRunning = true;
  bike.rpm = IDLE_RPM;
  bike = shiftGearUp(bike, 1);
  assert.equal(bike.gear, 1);

  const throttleInput: ControlInput = { ...NO_INPUT, throttle: true };
  for (let i = 0; i < 40; i++) {
    bike = stepBikePhysics(bike, throttleInput, 'asphalt', false, 0.05);
  }
  assert.ok(bike.speed > 8, `Expected speed > 8 m/s in 1st gear, got ${bike.speed}`);
  assert.ok(bike.wheelRotation > 0);
  assert.ok(bike.fuel < 100);

  bike = shiftGearUp(bike, 2);
  assert.equal(bike.gear, 2);
  bike = shiftGearDown(bike, 3);
  assert.equal(bike.gear, 1);
});

test('emergency braking decelerates bike faster on dry asphalt than wet rain asphalt', () => {
  const dryBike = createInitialBikeState();
  dryBike.engineRunning = true;
  dryBike.gear = 4;
  dryBike.speed = 30; // 108 km/h

  const wetBike = { ...dryBike };
  const eBrake: ControlInput = { ...NO_INPUT, emergencyBrake: true };

  let bDry = dryBike;
  let bWet = wetBike;
  for (let i = 0; i < 20; i++) {
    bDry = stepBikePhysics(bDry, eBrake, 'asphalt', false, 0.05);
    bWet = stepBikePhysics(bWet, eBrake, 'asphalt', true, 0.05);
  }
  assert.ok(bDry.speed < bWet.speed, 'Dry braking should yield lower speed than wet braking');
  assert.ok(bDry.frontForkCompression > 0.01, 'Front USD fork should dive under braking');
});

test('steering induces motorcycle lean angle and turns heading when moving', () => {
  let bike = createInitialBikeState();
  bike.engineRunning = true;
  bike.gear = 3;
  bike.speed = 20;

  const steerLeft: ControlInput = { ...NO_INPUT, steerLeft: true };
  for (let i = 0; i < 20; i++) {
    bike = stepBikePhysics(bike, steerLeft, 'asphalt', false, 0.05);
  }
  assert.ok(bike.leanAngle > 0.25, `Expected positive left lean angle, got ${bike.leanAngle}`);
  assert.ok(bike.heading > 0.1, `Expected positive yaw heading, got ${bike.heading}`);
});

test('spawn transforms sit cleanly on asphalt and away from building obstacles', () => {
  const obstacles = generateCityObstacles();
  const traffic = createInitialTraffic('free');
  for (const mode of ['free', 'highway', 'city', 'timetrial'] as const) {
    const spawn = getSpawnTransform(mode);
    assert.equal(getSurfaceAt(spawn.x, spawn.z), 'asphalt', `Spawn for ${mode} must be on asphalt`);
    const col = resolveWorldCollisions(spawn.x, spawn.z, traffic, obstacles);
    assert.equal(col.collided, false, `Spawn for ${mode} must not collide with obstacles or traffic`);
  }
});

test('traffic advances smoothly and checkpoints generate around circuit', () => {
  const traffic = createInitialTraffic('highway');
  const startX = traffic[0].x;
  const startZ = traffic[0].z;
  stepTraffic(traffic, 0.5);
  assert.notEqual(traffic[0].x === startX && traffic[0].z === startZ, true);

  const cps = createTimeTrialCheckpoints();
  assert.equal(cps.length, 8);
});
