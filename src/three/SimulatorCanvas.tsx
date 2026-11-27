import { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { EngineAudioSynthesizer } from '../audio/engineAudio';
import {
  createInitialBikeState,
  shiftGearDown,
  shiftGearUp,
  stepBikePhysics,
  toggleEngine,
} from '../sim/physics';
import type {
  BikeState,
  CameraMode,
  ControlInput,
  GameMode,
  GameState,
  TelemetrySnapshot,
  TimeOfDay,
  WeatherMode,
} from '../sim/types';
import {
  createInitialTraffic,
  createTimeTrialCheckpoints,
  generateCityObstacles,
  getSpawnTransform,
  getSurfaceAt,
  resolveWorldCollisions,
  stepTraffic,
} from '../sim/worldLogic';
import { buildKTM390Model } from './bikeModel';
import { createProceduralTextures } from './textures';
import { buildWorldEnvironment } from './worldBuilder';

export interface SimulatorBridge {
  resetBike: () => void;
  toggleEngine: () => void;
  shiftUp: () => void;
  shiftDown: () => void;
  setTouchInput: (patch: Partial<ControlInput>) => void;
  unlockAudio: () => void;
  setMuted: (muted: boolean) => void;
}

interface SimulatorCanvasProps {
  gameState: GameState;
  gameMode: GameMode;
  cameraMode: CameraMode;
  timeOfDay: TimeOfDay;
  weather: WeatherMode;
  muted: boolean;
  onTelemetry: (snapshot: TelemetrySnapshot) => void;
  onCycleCamera: () => void;
  onTogglePause: () => void;
  onToggleMute: () => void;
  onTimeTrialFinish: (snapshot: TelemetrySnapshot, success: boolean) => void;
  onReady: () => void;
  onContextLost: (lost: boolean) => void;
  bridgeRef: React.MutableRefObject<SimulatorBridge | null>;
}

// Pre-allocated math helpers (Zero-GC in animation loop)
const _camDesiredPos = new THREE.Vector3();
const _camDesiredLook = new THREE.Vector3();
const _camLookCurrent = new THREE.Vector3();
const _fpWorldPos = new THREE.Vector3();
const _forward = new THREE.Vector3();
const _right = new THREE.Vector3();

export function SimulatorCanvas({
  gameState,
  gameMode,
  cameraMode,
  timeOfDay,
  weather,
  muted,
  onTelemetry,
  onCycleCamera,
  onTogglePause,
  onToggleMute,
  onTimeTrialFinish,
  onReady,
  onContextLost,
  bridgeRef,
}: SimulatorCanvasProps) {
  const mountRef = useRef<HTMLDivElement | null>(null);

  // Store reactive props in refs so WebGLRenderer mounts once and never resets on HUD updates
  const stateRef = useRef({
    gameState,
    gameMode,
    cameraMode,
    timeOfDay,
    weather,
    muted,
  });
  stateRef.current = {
    gameState,
    gameMode,
    cameraMode,
    timeOfDay,
    weather,
    muted,
  };

  const callbacksRef = useRef({
    onTelemetry,
    onCycleCamera,
    onTogglePause,
    onToggleMute,
    onTimeTrialFinish,
    onReady,
    onContextLost,
  });
  callbacksRef.current = {
    onTelemetry,
    onCycleCamera,
    onTogglePause,
    onToggleMute,
    onTimeTrialFinish,
    onReady,
    onContextLost,
  };

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    // Detect Software WebGL (SwiftShader / llvmpipe / WARP) from GPU renderer string
    const isSoftwareGl = (() => {
      try {
        const probe = document.createElement('canvas');
        const gl = probe.getContext('webgl2');
        if (!gl) return true;
        const ext = gl.getExtension('WEBGL_debug_renderer_info');
        const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
        const gpu = String(gl.getParameter(param) ?? '');
        gl.getExtension('WEBGL_lose_context')?.loseContext();
        return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
      } catch {
        return true;
      }
    })();

    const renderer = new THREE.WebGLRenderer({
      antialias: !isSoftwareGl,
      powerPreference: 'high-performance',
      preserveDrawingBuffer: isSoftwareGl,
    });
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.12;
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2));
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.setSize(container.clientWidth || window.innerWidth, container.clientHeight || window.innerHeight);

    container.innerHTML = '';
    container.appendChild(renderer.domElement);
    renderer.domElement.style.display = 'block';
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';

    const handleContextLost = (e: Event) => {
      e.preventDefault();
      callbacksRef.current.onContextLost(true);
    };
    const handleContextRestored = () => {
      callbacksRef.current.onContextLost(false);
    };
    renderer.domElement.addEventListener('webglcontextlost', handleContextLost);
    renderer.domElement.addEventListener('webglcontextrestored', handleContextRestored);

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(
      62,
      (container.clientWidth || window.innerWidth) / (container.clientHeight || window.innerHeight),
      0.15,
      1100
    );

    // Mandatory procedural RoomEnvironment IBL for PBR metallics & clearcoat reflections
    const pmremGenerator = new THREE.PMREMGenerator(renderer);
    const roomEnv = new RoomEnvironment();
    const envTarget = pmremGenerator.fromScene(roomEnv, 0.04);
    scene.environment = envTarget.texture;
    roomEnv.dispose();
    pmremGenerator.dispose();

    const maxAniso = isSoftwareGl ? 1 : Math.min(8, renderer.capabilities.getMaxAnisotropy());
    const textures = createProceduralTextures(maxAniso);

    const obstacles = generateCityObstacles();
    let traffic = createInitialTraffic(stateRef.current.gameMode);
    const checkpoints = createTimeTrialCheckpoints();

    const bikeRig = buildKTM390Model(textures, isSoftwareGl);
    scene.add(bikeRig.root);

    const world = buildWorldEnvironment(scene, textures, obstacles, traffic, checkpoints, isSoftwareGl);
    world.updateEnvironment(stateRef.current.timeOfDay, stateRef.current.weather);

    // Simulation mutable state
    const spawn = getSpawnTransform(stateRef.current.gameMode);
    let bike: BikeState = createInitialBikeState(spawn.x, spawn.z, spawn.heading);
    let simTimeSec = 0;
    let runElapsedSec = 0;
    let timeRemainingSec = 95;
    let checkpointIdx = 0;
    let lap = 1;
    let bestLapSec: number | null = null;
    let lastLapSec: number | null = null;
    let prevGameMode = stateRef.current.gameMode;
    let prevGameState = stateRef.current.gameState;
    let prevTimeOfDay = stateRef.current.timeOfDay;
    let prevWeather = stateRef.current.weather;
    let prevCameraMode = stateRef.current.cameraMode;
    let cinematicOrbitAngle = 0.55;
    let lastHudEmitMs = 0;

    // Audio Synthesizer
    const audio = new EngineAudioSynthesizer();
    audio.setMuted(stateRef.current.muted);

    // Input Tracking (Keyboard + Touch)
    const keysDown = new Set<string>();
    const touchInput: ControlInput = {
      throttle: false,
      brake: false,
      emergencyBrake: false,
      steerLeft: false,
      steerRight: false,
      clutch: false,
    };

    const resetSession = (mode: GameMode, startRunning: boolean) => {
      const sp = getSpawnTransform(mode);
      bike = createInitialBikeState(sp.x, sp.z, sp.heading);
      if (startRunning) {
        bike.engineRunning = true;
        bike.gear = 1;
        bike.rpm = 1550;
      }
      runElapsedSec = 0;
      timeRemainingSec = 95;
      checkpointIdx = 0;
      lap = 1;
      traffic = createInitialTraffic(mode);
      // Reset camera cleanly behind spawn
      const fx = -Math.sin(sp.heading);
      const fz = -Math.cos(sp.heading);
      camera.position.set(sp.x - fx * 4.4, 2.05, sp.z - fz * 4.4);
      _camLookCurrent.set(sp.x + fx * 3, 1.05, sp.z + fz * 3);
      camera.lookAt(_camLookCurrent);
    };

    resetSession(stateRef.current.gameMode, stateRef.current.gameState === 'playing');

    const handleEngineToggle = () => {
      audio.unlock();
      if (!bike.engineRunning && bike.crankingTimer <= 0) {
        audio.playStarterBeep();
      }
      bike = toggleEngine(bike);
    };

    const handleShiftUp = () => {
      audio.unlock();
      const prevG = bike.gear;
      bike = shiftGearUp(bike, simTimeSec);
      if (bike.gear !== prevG) audio.playShiftClick();
    };

    const handleShiftDown = () => {
      audio.unlock();
      const prevG = bike.gear;
      bike = shiftGearDown(bike, simTimeSec);
      if (bike.gear !== prevG) audio.playShiftClick();
    };

    bridgeRef.current = {
      resetBike: () => {
        audio.unlock();
        resetSession(stateRef.current.gameMode, true);
      },
      toggleEngine: handleEngineToggle,
      shiftUp: handleShiftUp,
      shiftDown: handleShiftDown,
      setTouchInput: (patch) => {
        audio.unlock();
        Object.assign(touchInput, patch);
      },
      unlockAudio: () => audio.unlock(),
      setMuted: (m) => audio.setMuted(m),
    };

    // Keyboard Controls on window
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.repeat) return;
      const code = e.code;

      if (stateRef.current.gameState === 'playing' || stateRef.current.gameState === 'paused') {
        if (code === 'Escape' || code === 'KeyP') {
          e.preventDefault();
          callbacksRef.current.onTogglePause();
          return;
        }
      }

      if (stateRef.current.gameState !== 'playing') return;

      audio.unlock();
      keysDown.add(code);

      if (code === 'ShiftLeft' || code === 'ShiftRight') {
        e.preventDefault();
        handleShiftUp();
      } else if (code === 'ControlLeft' || code === 'ControlRight') {
        e.preventDefault();
        handleShiftDown();
      } else if (code === 'KeyE') {
        e.preventDefault();
        handleEngineToggle();
      } else if (code === 'KeyC') {
        e.preventDefault();
        callbacksRef.current.onCycleCamera();
      } else if (code === 'KeyR') {
        e.preventDefault();
        resetSession(stateRef.current.gameMode, true);
      } else if (code === 'KeyM') {
        e.preventDefault();
        callbacksRef.current.onToggleMute();
      } else if (code === 'Space' || code === 'ArrowUp' || code === 'ArrowDown' || code === 'ArrowLeft' || code === 'ArrowRight') {
        e.preventDefault();
      }
    };

    const onKeyUp = (e: KeyboardEvent) => {
      keysDown.delete(e.code);
    };

    const clearInputs = () => {
      keysDown.clear();
      touchInput.throttle = false;
      touchInput.brake = false;
      touchInput.emergencyBrake = false;
      touchInput.steerLeft = false;
      touchInput.steerRight = false;
      touchInput.clutch = false;
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', clearInputs);
    const onVisChange = () => {
      if (document.hidden) clearInputs();
    };
    document.addEventListener('visibilitychange', onVisChange);

    // ResizeObserver for crisp viewport sizing + immediate redraw so buffer is never blank
    const resizeObserver = new ResizeObserver(() => {
      const w = container.clientWidth || window.innerWidth;
      const h = container.clientHeight || window.innerHeight;
      if (w > 0 && h > 0) {
        camera.aspect = w / h;
        camera.updateProjectionMatrix();
        renderer.setSize(w, h);
        renderer.render(scene, camera);
      }
    });
    resizeObserver.observe(container);

    // Pre-warm shaders on GPU
    if (!isSoftwareGl) {
      renderer.compile(scene, camera);
    }

    const buildSnapshot = (): TelemetrySnapshot => ({
      speedKmh: Math.round(Math.abs(bike.speed) * 3.6),
      rpm: Math.round(bike.rpm),
      gear: bike.gear,
      fuel: Math.round(bike.fuel),
      engineRunning: bike.engineRunning,
      cranking: bike.crankingTimer > 0,
      clutchPulled: bike.clutchEngaged < 0.8,
      absActive: bike.absActive,
      leanDeg: Math.round(THREE.MathUtils.radToDeg(Math.abs(bike.leanAngle))),
      surface: bike.surface,
      distanceKm: Number((bike.distanceMeters / 1000).toFixed(2)),
      topSpeedKmh: Math.round(bike.topSpeedKmh),
      elapsedSec: runElapsedSec,
      checkpointIndex: checkpointIdx,
      totalCheckpoints: checkpoints.length,
      lap,
      bestLapSec,
      lastLapSec,
      timeRemainingSec: Math.max(0, timeRemainingSec),
      x: bike.x,
      z: bike.z,
      heading: bike.heading,
      trafficPositions: traffic.map((t) => ({ x: t.x, z: t.z, heading: t.heading })),
      checkpoints: checkpoints.map((cp, idx) => ({
        x: cp.x,
        z: cp.z,
        reached: idx < checkpointIdx,
      })),
    });

    // Position camera & render first frame synchronously before revealing UI
    if (stateRef.current.gameState === 'title') {
      camera.fov = 48;
      camera.updateProjectionMatrix();
      camera.position.set(
        bike.x + Math.sin(cinematicOrbitAngle) * 3.95,
        1.38,
        bike.z + Math.cos(cinematicOrbitAngle) * 3.95
      );
      _camLookCurrent.set(bike.x - 0.65, 0.85, bike.z);
      camera.lookAt(_camLookCurrent);
    }
    bikeRig.updateFromSim({
      x: bike.x,
      y: bike.y,
      z: bike.z,
      heading: bike.heading,
      leanAngle: bike.leanAngle,
      pitchAngle: bike.pitchAngle,
      steerAngle: bike.steerAngle,
      frontCompression: bike.frontForkCompression,
      rearCompression: bike.rearShockCompression,
      wheelRotation: bike.wheelRotation,
      braking: bike.brakingLight,
      headlightOn: true,
      firstPerson: false,
    });
    renderer.render(scene, camera);

    // Notify React that 3D scene is ready
    callbacksRef.current.onTelemetry(buildSnapshot());
    callbacksRef.current.onReady();

    // Main loop with Software-WebGL afterDraw pacing
    let disposed = false;
    let frameId = 0;
    let lastTimeMs = performance.now();

    function afterDraw(cb: () => void) {
      const gl = renderer.getContext() as WebGL2RenderingContext;
      const sync = gl.fenceSync?.(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      if (!sync) {
        frameId = window.setTimeout(cb, 80);
        return;
      }
      const poll = () => {
        if (disposed) {
          gl.deleteSync(sync);
          return;
        }
        const status = gl.getSyncParameter(sync, gl.SYNC_STATUS);
        if (status === gl.UNSIGNALED) {
          frameId = window.setTimeout(poll, 5);
        } else {
          gl.deleteSync(sync);
          frameId = window.setTimeout(cb, 80);
        }
      };
      frameId = window.setTimeout(poll, 5);
    }

    const tick = () => {
      if (disposed) return;

      const nowMs = performance.now();
      const rawDt = (nowMs - lastTimeMs) / 1000;
      lastTimeMs = nowMs;
      const dt = Math.min(Math.max(rawDt, 0.001), 0.05);

      const {
        gameState: curState,
        gameMode: curMode,
        cameraMode: curCam,
        timeOfDay: curTod,
        weather: curWeather,
        muted: curMuted,
      } = stateRef.current;

      audio.setMuted(curMuted);

      // Sync environment changes
      if (curTod !== prevTimeOfDay || curWeather !== prevWeather) {
        prevTimeOfDay = curTod;
        prevWeather = curWeather;
        world.updateEnvironment(curTod, curWeather);
      }

      // Sync mode change or title -> playing transition
      if (curMode !== prevGameMode) {
        prevGameMode = curMode;
        resetSession(curMode, curState === 'playing');
      }
      if (curState !== prevGameState) {
        if (curState === 'playing' && prevGameState === 'title') {
          resetSession(curMode, true);
          audio.unlock();
        } else if (curState === 'playing' && prevGameState === 'gameover') {
          resetSession(curMode, true);
          audio.unlock();
        } else if (curState === 'paused' || curState === 'gameover' || curState === 'title') {
          clearInputs();
          audio.silence();
        }
        prevGameState = curState;
      }

      // 1. Physics & World Update
      if (curState === 'playing') {
        simTimeSec += dt;
        runElapsedSec += dt;

        const input: ControlInput = {
          throttle: keysDown.has('KeyW') || keysDown.has('ArrowUp') || touchInput.throttle,
          brake: keysDown.has('KeyS') || keysDown.has('ArrowDown') || touchInput.brake,
          emergencyBrake: keysDown.has('Space') || touchInput.emergencyBrake,
          steerLeft: keysDown.has('KeyA') || keysDown.has('ArrowLeft') || touchInput.steerLeft,
          steerRight: keysDown.has('KeyD') || keysDown.has('ArrowRight') || touchInput.steerRight,
          clutch: keysDown.has('KeyQ') || touchInput.clutch,
        };

        const surface = getSurfaceAt(bike.x, bike.z);
        bike = stepBikePhysics(bike, input, surface, curWeather === 'rain', dt);

        // Traffic & collisions
        stepTraffic(traffic, dt);
        const col = resolveWorldCollisions(bike.x, bike.z, traffic, obstacles);
        if (col.collided) {
          const hitImpact = Math.abs(bike.speed) / 25;
          bike.x += col.pushX;
          bike.z += col.pushZ;
          bike.speed *= col.speedScale;
          bike.collisionTrauma = Math.min(1, Math.max(bike.collisionTrauma, col.trauma));
          if (hitImpact > 0.12) {
            audio.playCollisionImpact(hitImpact);
          }
        }

        // Time Trial progression
        if (curMode === 'timetrial') {
          timeRemainingSec -= dt;
          const targetCp = checkpoints[checkpointIdx];
          if (targetCp) {
            const distToCp = Math.hypot(bike.x - targetCp.x, bike.z - targetCp.z);
            if (distToCp <= targetCp.radius) {
              checkpointIdx++;
              timeRemainingSec += 11;
              audio.playStarterBeep();
              if (checkpointIdx >= checkpoints.length) {
                lastLapSec = runElapsedSec;
                if (bestLapSec === null || runElapsedSec < bestLapSec) {
                  bestLapSec = runElapsedSec;
                }
                const snap = buildSnapshot();
                callbacksRef.current.onTelemetry(snap);
                callbacksRef.current.onTimeTrialFinish(snap, true);
              }
            }
          }
          if (timeRemainingSec <= 0 && checkpointIdx < checkpoints.length) {
            timeRemainingSec = 0;
            const snap = buildSnapshot();
            callbacksRef.current.onTelemetry(snap);
            callbacksRef.current.onTimeTrialFinish(snap, false);
          }
        }

        audio.update({
          rpm: bike.rpm,
          speedKmh: Math.abs(bike.speed) * 3.6,
          engineRunning: bike.engineRunning,
          cranking: bike.crankingTimer > 0,
          throttle: input.throttle,
          absActive: bike.absActive,
          braking: bike.brakingLight,
        });
      } else if (curState === 'title') {
        // Gentle idle engine pulse & slow background traffic on Title showcase
        simTimeSec += dt;
        stepTraffic(traffic, dt * 0.65);
        bike.rpm = 1450 + Math.sin(simTimeSec * 9) * 40;
      }

      const headlightOn = curTod === 'night' || curTod === 'sunset' || curWeather === 'rain';

      bikeRig.updateFromSim({
        x: bike.x,
        y: bike.y,
        z: bike.z,
        heading: bike.heading,
        leanAngle: bike.leanAngle,
        pitchAngle: bike.pitchAngle,
        steerAngle: bike.steerAngle,
        frontCompression: bike.frontForkCompression,
        rearCompression: bike.rearShockCompression,
        wheelRotation: bike.wheelRotation,
        braking: bike.brakingLight,
        headlightOn,
        firstPerson: curState === 'playing' && curCam === 'first_person',
      });

      world.updateDynamicWorld({
        dt: curState === 'paused' ? 0 : dt,
        bikeX: bike.x,
        bikeZ: bike.z,
        traffic,
        checkpoints,
        activeCheckpoint: checkpointIdx,
        showCheckpoints: curMode === 'timetrial' && curState !== 'title',
        weather: curWeather,
        timeOfDay: curTod,
      });

      // 2. Camera Choreography (5 Modes + Showcase Orbit + Speed FOV + Trauma Shake)
      _forward.set(-Math.sin(bike.heading), 0, -Math.cos(bike.heading));
      _right.set(Math.cos(bike.heading), 0, -Math.sin(bike.heading));

      const kmh = Math.abs(bike.speed) * 3.6;
      const targetFov = curState === 'title' ? 48 : curCam === 'first_person' ? 70 + (kmh / 170) * 14 : 60 + (kmh / 170) * 16;
      camera.fov = THREE.MathUtils.damp(camera.fov, targetFov, 5, dt);
      camera.updateProjectionMatrix();

      if (curState === 'title') {
        // Hero showcase framing bike in right-center while keeping left 35% open for Title Lockup
        cinematicOrbitAngle += dt * 0.24;
        const r = 3.95;
        _camDesiredPos.set(
          bike.x + Math.sin(cinematicOrbitAngle) * r,
          1.38 + Math.sin(cinematicOrbitAngle * 0.6) * 0.14,
          bike.z + Math.cos(cinematicOrbitAngle) * r
        );
        _camDesiredLook.set(bike.x - 0.65, 0.85, bike.z);
        camera.position.lerp(_camDesiredPos, 1 - Math.exp(-6 * dt));
        _camLookCurrent.lerp(_camDesiredLook, 1 - Math.exp(-6 * dt));
        camera.lookAt(_camLookCurrent);
      } else {
        const snapCamera = curCam !== prevCameraMode;
        prevCameraMode = curCam;

        if (curCam === 'first_person') {
          bikeRig.firstPersonAnchor.getWorldPosition(_fpWorldPos);
          _camDesiredPos.copy(_fpWorldPos);
          _camDesiredLook
            .copy(_fpWorldPos)
            .addScaledVector(_forward, 12)
            .addScaledVector(_right, -bike.leanAngle * 2.4);
          _camDesiredLook.y -= 1.05;
          camera.position.copy(_camDesiredPos);
          _camLookCurrent.copy(_camDesiredLook);
          camera.lookAt(_camLookCurrent);
          // Subtle cockpit roll following bike lean
          camera.rotateZ(bike.leanAngle * 0.35);
        } else if (curCam === 'chase') {
          const distBack = 3.9 + (kmh / 170) * 0.7;
          _camDesiredPos
            .set(bike.x, 1.82, bike.z)
            .addScaledVector(_forward, -distBack)
            .addScaledVector(_right, bike.leanAngle * 0.65);
          _camDesiredLook.set(bike.x, 1.05, bike.z).addScaledVector(_forward, 6.5);
          if (snapCamera) {
            camera.position.copy(_camDesiredPos);
            _camLookCurrent.copy(_camDesiredLook);
          } else {
            const alpha = 1 - Math.exp(-9.5 * dt);
            camera.position.lerp(_camDesiredPos, alpha);
            _camLookCurrent.lerp(_camDesiredLook, alpha);
          }
          camera.lookAt(_camLookCurrent);
        } else if (curCam === 'side') {
          _camDesiredPos
            .set(bike.x, 1.15, bike.z)
            .addScaledVector(_right, 3.6)
            .addScaledVector(_forward, -0.4);
          _camDesiredLook.set(bike.x, 0.85, bike.z).addScaledVector(_forward, 0.5);
          if (snapCamera) {
            camera.position.copy(_camDesiredPos);
            _camLookCurrent.copy(_camDesiredLook);
          } else {
            const alpha = 1 - Math.exp(-10 * dt);
            camera.position.lerp(_camDesiredPos, alpha);
            _camLookCurrent.lerp(_camDesiredLook, alpha);
          }
          camera.lookAt(_camLookCurrent);
        } else if (curCam === 'front') {
          _camDesiredPos
            .set(bike.x, 1.25, bike.z)
            .addScaledVector(_forward, 4.3)
            .addScaledVector(_right, 0.7);
          _camDesiredLook.set(bike.x, 0.92, bike.z);
          if (snapCamera) {
            camera.position.copy(_camDesiredPos);
            _camLookCurrent.copy(_camDesiredLook);
          } else {
            const alpha = 1 - Math.exp(-10 * dt);
            camera.position.lerp(_camDesiredPos, alpha);
            _camLookCurrent.lerp(_camDesiredLook, alpha);
          }
          camera.lookAt(_camLookCurrent);
        } else {
          // Cinematic rotating orbit around bike
          cinematicOrbitAngle += dt * 0.55;
          const r = 4.4;
          _camDesiredPos.set(
            bike.x + Math.sin(cinematicOrbitAngle) * r,
            1.75 + Math.sin(cinematicOrbitAngle * 1.3) * 0.35,
            bike.z + Math.cos(cinematicOrbitAngle) * r
          );
          _camDesiredLook.set(bike.x, 0.92, bike.z);
          if (snapCamera) {
            camera.position.copy(_camDesiredPos);
            _camLookCurrent.copy(_camDesiredLook);
          } else {
            const alpha = 1 - Math.exp(-8 * dt);
            camera.position.lerp(_camDesiredPos, alpha);
            _camLookCurrent.lerp(_camDesiredLook, alpha);
          }
          camera.lookAt(_camLookCurrent);
        }

        // Trauma shake on collisions
        if (bike.collisionTrauma > 0.01) {
          const mag = bike.collisionTrauma * bike.collisionTrauma * 0.22;
          camera.position.x += (Math.random() - 0.5) * mag;
          camera.position.y += (Math.random() - 0.5) * mag;
        }
      }

      renderer.render(scene, camera);

      // Throttled HUD telemetry updates (~12Hz)
      if (nowMs - lastHudEmitMs >= 80) {
        lastHudEmitMs = nowMs;
        callbacksRef.current.onTelemetry(buildSnapshot());
      }

      if (isSoftwareGl) {
        afterDraw(tick);
      } else {
        frameId = requestAnimationFrame(tick);
      }
    };

    if (isSoftwareGl) {
      frameId = window.setTimeout(tick, 16);
    } else {
      frameId = requestAnimationFrame(tick);
    }

    return () => {
      disposed = true;
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);
      resizeObserver.disconnect();
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', clearInputs);
      document.removeEventListener('visibilitychange', onVisChange);
      renderer.domElement.removeEventListener('webglcontextlost', handleContextLost);
      renderer.domElement.removeEventListener('webglcontextrestored', handleContextRestored);

      audio.dispose();
      bikeRig.dispose();
      world.dispose();
      textures.dispose();
      envTarget.dispose();
      renderer.dispose();
      bridgeRef.current = null;
    };
  }, []);

  return <div ref={mountRef} data-testid="sim-viewport" className="fixed inset-0 w-full h-full bg-[#0b0d11]" />;
}
