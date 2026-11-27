import type { CheckpointNode, GameMode, ObstacleBox, SurfaceType, TrafficVehicle } from './types';

// Highway oval / stadium circuit dimensions (meters)
export const LOOP_STRAIGHT_HALF = 220; // straight half-length along Z
export const LOOP_CURVE_RADIUS = 135;  // semicircle radius at north/south ends
export const ROAD_HALF_WIDTH = 9.5;    // 2 lanes each direction + center median
export const SHOULDER_WIDTH = 2.5;

// City cross-avenues inside the central district (X in [-105, 105], Z in [-180, 180])
export const CITY_AVENUES_Z = [-110, 0, 110] as const;
export const CITY_STREET_X = 0;
export const CITY_ROAD_HALF_WIDTH = 7.0;

export const WORLD_BOUND_RADIUS = 430;

export function getSpawnTransform(mode: GameMode): { x: number; z: number; heading: number } {
  if (mode === 'city') {
    // Spawn on central city boulevard facing north (-Z) with clear vista
    return { x: 2.8, z: 75, heading: 0 };
  }
  if (mode === 'highway' || mode === 'timetrial') {
    // Spawn on right-hand straight of the main expressway facing north (-Z)
    return { x: LOOP_CURVE_RADIUS + 3.5, z: 60, heading: 0 };
  }
  // Free Ride: start on main east straight with city skyline to the left & mountains ahead
  return { x: LOOP_CURVE_RADIUS + 3.5, z: 30, heading: 0 };
}

/**
 * Signed distance from any (x, z) point to the center of the main highway oval loop.
 */
export function distanceToMainLoop(x: number, z: number): number {
  const absX = Math.abs(x);
  const absZ = Math.abs(z);

  if (absZ <= LOOP_STRAIGHT_HALF) {
    return Math.abs(absX - LOOP_CURVE_RADIUS);
  }
  const dz = absZ - LOOP_STRAIGHT_HALF;
  const radial = Math.hypot(x, dz);
  return Math.abs(radial - LOOP_CURVE_RADIUS);
}

/**
 * Evaluates world surface type at (x, z) across highway loop and city avenues.
 */
export function getSurfaceAt(x: number, z: number): SurfaceType {
  const loopDist = distanceToMainLoop(x, z);
  if (loopDist <= ROAD_HALF_WIDTH) return 'asphalt';

  // Inner city north-south boulevard (runs between south & north curves)
  if (Math.abs(z) <= LOOP_STRAIGHT_HALF + LOOP_CURVE_RADIUS) {
    const distCenterAve = Math.abs(x - CITY_STREET_X);
    if (distCenterAve <= CITY_ROAD_HALF_WIDTH) return 'asphalt';
    if (distCenterAve <= CITY_ROAD_HALF_WIDTH + 1.8) return 'shoulder';
  }

  // Inner city east-west cross avenues connecting west straight to east straight
  if (Math.abs(x) <= LOOP_CURVE_RADIUS) {
    for (const cz of CITY_AVENUES_Z) {
      const distCross = Math.abs(z - cz);
      if (distCross <= CITY_ROAD_HALF_WIDTH) return 'asphalt';
      if (distCross <= CITY_ROAD_HALF_WIDTH + 1.8) return 'shoulder';
    }
  }

  if (loopDist <= ROAD_HALF_WIDTH + SHOULDER_WIDTH) return 'shoulder';
  return 'offroad';
}

/**
 * Computes position & forward heading along the main oval loop at normalized progress [0, 1).
 * Progress moves clockwise or counter-clockwise depending on lane.
 */
export function sampleOvalPoint(progress: number, lateralOffset: number): { x: number; z: number; heading: number } {
  const p = ((progress % 1) + 1) % 1;
  const straightLen = LOOP_STRAIGHT_HALF * 2;
  const curveLen = Math.PI * LOOP_CURVE_RADIUS;
  const perimeter = 2 * straightLen + 2 * curveLen;
  let d = p * perimeter;

  // Segment 1: East straight going North (-Z), x = +R + lateral
  if (d < straightLen) {
    const z = LOOP_STRAIGHT_HALF - d;
    return { x: LOOP_CURVE_RADIUS + lateralOffset, z, heading: 0 };
  }
  d -= straightLen;

  // Segment 2: North curve (turning West around z = -LOOP_STRAIGHT_HALF)
  if (d < curveLen) {
    const theta = (d / curveLen) * Math.PI; // 0 -> PI
    const r = LOOP_CURVE_RADIUS + lateralOffset;
    const x = Math.cos(theta) * r;
    const z = -LOOP_STRAIGHT_HALF - Math.sin(theta) * r;
    return { x, z, heading: theta };
  }
  d -= curveLen;

  // Segment 3: West straight going South (+Z), x = -R - lateral
  if (d < straightLen) {
    const z = -LOOP_STRAIGHT_HALF + d;
    return { x: -(LOOP_CURVE_RADIUS + lateralOffset), z, heading: Math.PI };
  }
  d -= straightLen;

  // Segment 4: South curve (turning East around z = +LOOP_STRAIGHT_HALF)
  const theta = (d / curveLen) * Math.PI; // 0 -> PI
  const r = LOOP_CURVE_RADIUS + lateralOffset;
  const x = -Math.cos(theta) * r;
  const z = LOOP_STRAIGHT_HALF + Math.sin(theta) * r;
  return { x, z, heading: Math.PI + theta };
}

export function createTimeTrialCheckpoints(): CheckpointNode[] {
  const count = 8;
  const nodes: CheckpointNode[] = [];
  for (let i = 0; i < count; i++) {
    // Start first checkpoint ahead of spawn
    const progress = ((i + 1) / count) % 1;
    const pt = sampleOvalPoint(progress, 0);
    nodes.push({
      x: pt.x,
      z: pt.z,
      heading: pt.heading,
      radius: 13.5,
    });
  }
  return nodes;
}

export function createInitialTraffic(mode: GameMode): TrafficVehicle[] {
  const count = mode === 'timetrial' ? 8 : mode === 'highway' ? 14 : 12;
  const types: TrafficVehicle['type'][] = ['sedan', 'suv', 'coupe', 'truck'];
  const colors = [0x334155, 0x991b1b, 0x1e40af, 0xe2e8f0, 0x0f766e, 0xd97706, 0x475569];
  const vehicles: TrafficVehicle[] = [];

  for (let i = 0; i < count; i++) {
    const lane: TrafficVehicle['lane'] = i % 2 === 0 ? 'outer' : 'inner';
    const type = types[i % types.length];
    // Keep spawn zone around progress ~0.08..0.18 clear initially
    const baseProgress = ((i / count) + 0.24) % 1;
    const lateral = lane === 'outer' ? 4.4 : -4.4;
    const p = lane === 'outer' ? baseProgress : (1 - baseProgress + 1) % 1;
    const sample = sampleOvalPoint(p, lateral);
    const heading = lane === 'outer' ? sample.heading : sample.heading + Math.PI;

    const targetSpeed = type === 'truck' ? 15 : type === 'coupe' ? 23 : 19;
    vehicles.push({
      id: i,
      type,
      lane,
      progress: baseProgress,
      speed: targetSpeed,
      targetSpeed,
      x: sample.x,
      z: sample.z,
      heading,
      halfWidth: type === 'truck' ? 1.25 : 1.0,
      halfLength: type === 'truck' ? 3.2 : 2.2,
      colorHex: colors[i % colors.length],
    });
  }
  return vehicles;
}

export function stepTraffic(vehicles: TrafficVehicle[], dt: number): void {
  const straightLen = LOOP_STRAIGHT_HALF * 2;
  const curveLen = Math.PI * LOOP_CURVE_RADIUS;
  const perimeter = 2 * straightLen + 2 * curveLen;

  for (const v of vehicles) {
    // Advance progress along loop
    const deltaProgress = (v.speed * dt) / perimeter;
    if (v.lane === 'outer') {
      v.progress = (v.progress + deltaProgress) % 1;
      const sample = sampleOvalPoint(v.progress, 4.4);
      v.x = sample.x;
      v.z = sample.z;
      v.heading = sample.heading;
    } else {
      v.progress = (v.progress + deltaProgress) % 1;
      const sample = sampleOvalPoint((1 - v.progress + 1) % 1, -4.4);
      v.x = sample.x;
      v.z = sample.z;
      v.heading = sample.heading + Math.PI;
    }
  }
}

/**
 * Generates deterministic static building AABB obstacles placed cleanly inside city blocks
 * (never overlapping any road or shoulder).
 */
export function generateCityObstacles(): ObstacleBox[] {
  const obstacles: ObstacleBox[] = [];
  // 4 inner city blocks created by X=0 and Z=-110, 0, 110 inside [-100, 100] x [-165, 165]
  const xBlocks = [-58, 58];
  const zBlocks = [-165, -55, 55, 165];

  let idx = 0;
  for (const bx of xBlocks) {
    for (const bz of zBlocks) {
      // Two buildings per block with varied footprints and heights
      const h1 = 16 + ((idx * 11) % 26);
      const h2 = 12 + ((idx * 17) % 22);
      obstacles.push({
        x: bx - 16,
        z: bz - 14,
        halfW: 11,
        halfD: 11,
        height: h1,
      });
      obstacles.push({
        x: bx + 16,
        z: bz + 14,
        halfW: 10,
        halfD: 12,
        height: h2,
      });
      idx++;
    }
  }
  return obstacles;
}

export interface CollisionResolution {
  collided: boolean;
  pushX: number;
  pushZ: number;
  speedScale: number;
  trauma: number;
}

/**
 * Resolves bike circle collision against traffic vehicles, buildings, and outer valley boundary.
 */
export function resolveWorldCollisions(
  bikeX: number,
  bikeZ: number,
  traffic: TrafficVehicle[],
  obstacles: ObstacleBox[]
): CollisionResolution {
  const bikeRadius = 0.85;
  let pushX = 0;
  let pushZ = 0;
  let collided = false;
  let speedScale = 1;
  let trauma = 0;

  // 1. Traffic vehicles (oriented bounding approx via local transform)
  for (const tv of traffic) {
    const dx = bikeX - tv.x;
    const dz = bikeZ - tv.z;
    const maxReach = tv.halfLength + bikeRadius + 1.2;
    if (Math.abs(dx) > maxReach || Math.abs(dz) > maxReach) continue;

    const cos = Math.cos(tv.heading);
    const sin = Math.sin(tv.heading);
    // Transform delta into vehicle local space (forward = -Z, right = +X)
    const localX = dx * cos - dz * sin;
    const localZ = dx * sin + dz * cos;

    const clampedX = Math.max(-tv.halfWidth, Math.min(tv.halfWidth, localX));
    const clampedZ = Math.max(-tv.halfLength, Math.min(tv.halfLength, localZ));

    const diffX = localX - clampedX;
    const diffZ = localZ - clampedZ;
    const distSq = diffX * diffX + diffZ * diffZ;

    if (distSq < bikeRadius * bikeRadius) {
      collided = true;
      const dist = Math.sqrt(distSq) || 0.001;
      const overlap = bikeRadius - dist + 0.12;
      const nlx = distSq > 0.0001 ? diffX / dist : 1;
      const nlz = distSq > 0.0001 ? diffZ / dist : 0;

      // Rotate push back to world space
      pushX += (nlx * cos + nlz * sin) * overlap;
      pushZ += (-nlx * sin + nlz * cos) * overlap;
      speedScale = Math.min(speedScale, 0.35);
      trauma = Math.max(trauma, 0.85);
    }
  }

  // 2. City building AABBs
  for (const ob of obstacles) {
    const clampedX = Math.max(ob.x - ob.halfW, Math.min(ob.x + ob.halfW, bikeX));
    const clampedZ = Math.max(ob.z - ob.halfD, Math.min(ob.z + ob.halfD, bikeZ));
    const diffX = bikeX - clampedX;
    const diffZ = bikeZ - clampedZ;
    const distSq = diffX * diffX + diffZ * diffZ;

    if (distSq < bikeRadius * bikeRadius) {
      collided = true;
      const dist = Math.sqrt(distSq) || 0.001;
      const overlap = bikeRadius - dist + 0.1;
      pushX += (diffX / dist) * overlap;
      pushZ += (diffZ / dist) * overlap;
      speedScale = Math.min(speedScale, 0.25);
      trauma = Math.max(trauma, 0.75);
    }
  }

  // 3. Outer valley mountain perimeter containment
  const radialDist = Math.hypot(bikeX, bikeZ);
  if (radialDist > WORLD_BOUND_RADIUS) {
    collided = true;
    const excess = radialDist - WORLD_BOUND_RADIUS;
    pushX -= (bikeX / radialDist) * excess;
    pushZ -= (bikeZ / radialDist) * excess;
    speedScale = Math.min(speedScale, 0.5);
    trauma = Math.max(trauma, 0.4);
  }

  return { collided, pushX, pushZ, speedScale, trauma };
}
