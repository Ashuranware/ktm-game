import { useCallback, useEffect, useRef, useState } from 'react';
import { LoadingScreen } from './components/LoadingScreen';
import { PauseModal, TimeTrialResultModal } from './components/Modals';
import { OfflineIndicator } from './components/OfflineIndicator';
import { RacingHud } from './components/RacingHud';
import { TitleScreen } from './components/TitleScreen';
import type {
  CameraMode,
  ControlInput,
  GameMode,
  GameState,
  TelemetrySnapshot,
  TimeOfDay,
  WeatherMode,
} from './sim/types';
import { SimulatorCanvas, type SimulatorBridge } from './three/SimulatorCanvas';

const CAMERA_ORDER: CameraMode[] = ['chase', 'first_person', 'side', 'front', 'cinematic'];
const TIME_ORDER: TimeOfDay[] = ['day', 'sunset', 'night'];

const INITIAL_TELEMETRY: TelemetrySnapshot = {
  speedKmh: 0,
  rpm: 0,
  gear: 0,
  fuel: 100,
  engineRunning: false,
  cranking: false,
  clutchPulled: false,
  absActive: false,
  leanDeg: 0,
  surface: 'asphalt',
  distanceKm: 0,
  topSpeedKmh: 0,
  elapsedSec: 0,
  checkpointIndex: 0,
  totalCheckpoints: 8,
  lap: 1,
  bestLapSec: null,
  lastLapSec: null,
  timeRemainingSec: 95,
  x: 138.5,
  z: 30,
  heading: 0,
  trafficPositions: [],
  checkpoints: [],
};

export default function App() {
  const autostart =
    typeof window !== 'undefined' && new URLSearchParams(window.location.search).get('autostart') === '1';

  const [ready, setReady] = useState(false);
  const [gameState, setGameState] = useState<GameState>(autostart ? 'playing' : 'title');
  const [gameMode, setGameMode] = useState<GameMode>('free');
  const [cameraMode, setCameraMode] = useState<CameraMode>('chase');
  const [timeOfDay, setTimeOfDay] = useState<TimeOfDay>('day');
  const [weather, setWeather] = useState<WeatherMode>('clear');
  const [muted, setMuted] = useState(false);
  const [contextLost, setContextLost] = useState(false);
  const [trialSuccess, setTrialSuccess] = useState(false);
  const [telemetry, setTelemetry] = useState<TelemetrySnapshot>(INITIAL_TELEMETRY);
  const [touchControlsVisible, setTouchControlsVisible] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    return window.innerWidth < 768 || window.matchMedia?.('(pointer: coarse)').matches === true;
  });

  const bridgeRef = useRef<SimulatorBridge | null>(null);

  // Sync body[data-state] for accessibility & testing
  useEffect(() => {
    document.body.dataset.state = ready ? gameState : 'loading';
  }, [ready, gameState]);

  // Auto-show touch controls when viewport is narrow mobile size
  useEffect(() => {
    const onResize = () => {
      if (window.innerWidth < 768) {
        setTouchControlsVisible(true);
      }
    };
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  const handleReady = useCallback(() => {
    setReady(true);
  }, []);

  const handleStart = useCallback(() => {
    bridgeRef.current?.unlockAudio();
    if (document.activeElement instanceof HTMLElement) {
      document.activeElement.blur();
    }
    setGameState('playing');
  }, []);

  const handleCycleCamera = useCallback(() => {
    setCameraMode((prev) => {
      const idx = CAMERA_ORDER.indexOf(prev);
      return CAMERA_ORDER[(idx + 1) % CAMERA_ORDER.length];
    });
  }, []);

  const handleCycleTimeOfDay = useCallback(() => {
    setTimeOfDay((prev) => {
      const idx = TIME_ORDER.indexOf(prev);
      return TIME_ORDER[(idx + 1) % TIME_ORDER.length];
    });
  }, []);

  const handleToggleWeather = useCallback(() => {
    setWeather((prev) => (prev === 'clear' ? 'rain' : 'clear'));
  }, []);

  const handleToggleMute = useCallback(() => {
    setMuted((prev) => {
      const next = !prev;
      bridgeRef.current?.setMuted(next);
      return next;
    });
  }, []);

  const handleTogglePause = useCallback(() => {
    setGameState((prev) => (prev === 'playing' ? 'paused' : prev === 'paused' ? 'playing' : prev));
  }, []);

  const handleResetBike = useCallback(() => {
    bridgeRef.current?.resetBike();
    setGameState('playing');
  }, []);

  const handleTimeTrialFinish = useCallback((snapshot: TelemetrySnapshot, success: boolean) => {
    setTelemetry(snapshot);
    setTrialSuccess(success);
    setGameState('gameover');
  }, []);

  const handleTouchInput = useCallback((patch: Partial<ControlInput>) => {
    bridgeRef.current?.setTouchInput(patch);
  }, []);

  return (
    <main className="relative w-full h-full overflow-hidden bg-[#0b0d11]">
      <SimulatorCanvas
        gameState={gameState}
        gameMode={gameMode}
        cameraMode={cameraMode}
        timeOfDay={timeOfDay}
        weather={weather}
        muted={muted}
        onTelemetry={setTelemetry}
        onCycleCamera={handleCycleCamera}
        onTogglePause={handleTogglePause}
        onToggleMute={handleToggleMute}
        onTimeTrialFinish={handleTimeTrialFinish}
        onReady={handleReady}
        onContextLost={setContextLost}
        bridgeRef={bridgeRef}
      />

      <LoadingScreen visible={!ready} />
      <OfflineIndicator />

      {ready && gameState === 'title' && (
        <TitleScreen
          gameMode={gameMode}
          timeOfDay={timeOfDay}
          weather={weather}
          onSelectMode={setGameMode}
          onSelectTimeOfDay={setTimeOfDay}
          onToggleWeather={handleToggleWeather}
          onStart={handleStart}
        />
      )}

      {ready && (gameState === 'playing' || gameState === 'paused') && (
        <RacingHud
          telemetry={telemetry}
          gameMode={gameMode}
          cameraMode={cameraMode}
          timeOfDay={timeOfDay}
          weather={weather}
          muted={muted}
          touchControlsVisible={touchControlsVisible}
          onCycleCamera={handleCycleCamera}
          onCycleTimeOfDay={handleCycleTimeOfDay}
          onToggleWeather={handleToggleWeather}
          onToggleMute={handleToggleMute}
          onToggleTouchControls={() => setTouchControlsVisible((v) => !v)}
          onResetBike={handleResetBike}
          onTogglePause={handleTogglePause}
          onToggleEngine={() => bridgeRef.current?.toggleEngine()}
          onShiftUp={() => bridgeRef.current?.shiftUp()}
          onShiftDown={() => bridgeRef.current?.shiftDown()}
          onTouchInput={handleTouchInput}
        />
      )}

      <PauseModal
        visible={ready && gameState === 'paused'}
        telemetry={telemetry}
        onResume={() => setGameState('playing')}
        onRestart={handleResetBike}
        onExitToTitle={() => setGameState('title')}
      />

      <TimeTrialResultModal
        visible={ready && gameState === 'gameover'}
        success={trialSuccess}
        telemetry={telemetry}
        onRetry={handleResetBike}
        onExitToTitle={() => setGameState('title')}
      />

      {contextLost && (
        <div
          role="alert"
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#0b0d11]/95 text-slate-100 p-6 text-center"
        >
          <div className="max-w-sm space-y-3">
            <h2 className="font-display font-bold text-xl text-[#ff5500]">Graphics Context Interrupted</h2>
            <p className="text-sm text-slate-300">
              Your browser temporarily suspended the 3D WebGL viewport. Reload or wait for automatic restoration.
            </p>
          </div>
        </div>
      )}
    </main>
  );
}
