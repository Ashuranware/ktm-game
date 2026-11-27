export type GameState = 'loading' | 'title' | 'playing' | 'paused' | 'gameover';

export type GameMode = 'free' | 'highway' | 'city' | 'timetrial';

export type CameraMode = 'chase' | 'first_person' | 'side' | 'front' | 'cinematic';

export type TimeOfDay = 'day' | 'sunset' | 'night';

export type WeatherMode = 'clear' | 'rain';

export type SurfaceType = 'asphalt' | 'shoulder' | 'offroad';

export interface ControlInput {
  throttle: boolean;
  brake: boolean;
  emergencyBrake: boolean;
  steerLeft: boolean;
  steerRight: boolean;
  clutch: boolean;
}

export interface BikeState {
  // Position & orientation in world (meters, radians)
  x: number;
  y: number;
  z: number;
  heading: number; // yaw around +Y (0 = facing -Z)
  speed: number; // forward speed m/s (signed, >= -2 for slow walkback)
  steerAngle: number; // handlebar visual angle (radians)
  leanAngle: number; // chassis roll angle (radians, + = leaning left, - = leaning right)

  // Drivetrain
  engineRunning: boolean;
  crankingTimer: number; // >0 while starter motor cranks
  gear: number; // 0 = Neutral, 1..6 = Gears
  rpm: number; // 0..11000
  clutchEngaged: number; // 0 = disengaged (slipped/pulled), 1 = locked
  fuel: number; // 0..100 %

  // Suspension & wheels
  frontForkCompression: number; // meters (-0.06..+0.08)
  frontForkVelocity: number;
  rearShockCompression: number; // meters (-0.05..+0.07)
  rearShockVelocity: number;
  wheelRotation: number; // cumulative radians
  pitchAngle: number; // chassis pitch from suspension dive/squat

  // Telemetry & stats
  surface: SurfaceType;
  absActive: boolean;
  brakingLight: boolean;
  distanceMeters: number;
  topSpeedKmh: number;
  collisionTrauma: number; // 0..1 for camera shake
  lastShiftTime: number;
}

export interface TelemetrySnapshot {
  speedKmh: number;
  rpm: number;
  gear: number;
  fuel: number;
  engineRunning: boolean;
  cranking: boolean;
  clutchPulled: boolean;
  absActive: boolean;
  leanDeg: number;
  surface: SurfaceType;
  distanceKm: number;
  topSpeedKmh: number;
  elapsedSec: number;
  checkpointIndex: number;
  totalCheckpoints: number;
  lap: number;
  bestLapSec: number | null;
  lastLapSec: number | null;
  timeRemainingSec: number;
  x: number;
  z: number;
  heading: number;
  trafficPositions: Array<{ x: number; z: number; heading: number }>;
  checkpoints: Array<{ x: number; z: number; reached: boolean }>;
}

export interface TrafficVehicle {
  id: number;
  type: 'sedan' | 'suv' | 'coupe' | 'truck';
  lane: 'outer' | 'inner';
  progress: number; // 0..1 around highway loop
  speed: number; // m/s
  targetSpeed: number; // m/s
  x: number;
  z: number;
  heading: number;
  halfWidth: number;
  halfLength: number;
  colorHex: number;
}

export interface ObstacleBox {
  x: number;
  z: number;
  halfW: number;
  halfD: number;
  height: number;
}

export interface CheckpointNode {
  x: number;
  z: number;
  heading: number;
  radius: number;
}
