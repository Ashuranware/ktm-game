import type { CameraMode, ControlInput, GameMode, TelemetrySnapshot, TimeOfDay, WeatherMode } from '../sim/types';
import { MAX_RPM, REDLINE_RPM } from '../sim/physics';
import {
  Camera,
  CloudRain,
  Gamepad2,
  Pause,
  RotateCcw,
  Sun,
  Sunset,
  Moon,
  Volume2,
  VolumeX,
  Power,
  ChevronUp,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
} from 'lucide-react';
import { MiniMap } from './MiniMap';

interface RacingHudProps {
  telemetry: TelemetrySnapshot;
  gameMode: GameMode;
  cameraMode: CameraMode;
  timeOfDay: TimeOfDay;
  weather: WeatherMode;
  muted: boolean;
  touchControlsVisible: boolean;
  onCycleCamera: () => void;
  onCycleTimeOfDay: () => void;
  onToggleWeather: () => void;
  onToggleMute: () => void;
  onToggleTouchControls: () => void;
  onResetBike: () => void;
  onTogglePause: () => void;
  onToggleEngine: () => void;
  onShiftUp: () => void;
  onShiftDown: () => void;
  onTouchInput: (patch: Partial<ControlInput>) => void;
}

const CAMERA_LABELS: Record<CameraMode, string> = {
  chase: 'Chase',
  first_person: 'First-Person',
  side: 'Side',
  front: 'Front',
  cinematic: 'Cinematic',
};

const MODE_LABELS: Record<GameMode, string> = {
  free: 'Free Ride',
  highway: 'Highway',
  city: 'City Ride',
  timetrial: 'Time Trial',
};

function formatTime(seconds: number): string {
  const s = Math.max(0, seconds);
  const mins = Math.floor(s / 60);
  const rem = (s % 60).toFixed(1).padStart(4, '0');
  return `${mins}:${rem}`;
}

export function RacingHud({
  telemetry,
  gameMode,
  cameraMode,
  timeOfDay,
  weather,
  muted,
  touchControlsVisible,
  onCycleCamera,
  onCycleTimeOfDay,
  onToggleWeather,
  onToggleMute,
  onToggleTouchControls,
  onResetBike,
  onTogglePause,
  onToggleEngine,
  onShiftUp,
  onShiftDown,
  onTouchInput,
}: RacingHudProps) {
  const rpmSegments = 22;
  const filledSegments = Math.round((telemetry.rpm / MAX_RPM) * rpmSegments);
  const speedNorm = Math.max(0, Math.min(1, (telemetry.speedKmh - 95) / 75));

  const gearLabel = telemetry.gear === 0 ? 'N' : String(telemetry.gear);

  const holdTouch = (field: keyof ControlInput) => ({
    onPointerDown: (e: React.PointerEvent) => {
      e.preventDefault();
      onTouchInput({ [field]: true });
    },
    onPointerUp: () => onTouchInput({ [field]: false }),
    onPointerCancel: () => onTouchInput({ [field]: false }),
    onPointerLeave: () => onTouchInput({ [field]: false }),
  });

  return (
    <div className="fixed inset-0 z-10 pointer-events-none select-none overflow-hidden">
      {/* High-speed peripheral motion-blur / tunnel vignette above 95 km/h */}
      {speedNorm > 0.02 && (
        <div
          aria-hidden="true"
          className="fixed inset-0 pointer-events-none transition-opacity duration-150"
          style={{
            opacity: speedNorm * 0.65,
            background:
              'radial-gradient(ellipse at center, rgba(0,0,0,0) 56%, rgba(15,23,42,0.45) 85%, rgba(255,85,0,0.16) 100%)',
          }}
        />
      )}

      {/* TOP BAR CORNERS */}
      <div className="flex items-start justify-between p-2 sm:p-5 gap-2">
        {/* Top-Left Cluster: Mini-map + Telemetry Stats + Environment Switches */}
        <div className="pointer-events-auto flex items-start gap-2 sm:gap-3 min-w-0">
          <div className="hidden sm:block">
            <MiniMap telemetry={telemetry} gameMode={gameMode} />
          </div>

          <div className="bg-[#0c1018]/90 border border-white/12 rounded px-2.5 py-2 sm:px-3 sm:py-2.5 text-slate-100 min-w-[126px] sm:min-w-[146px]">
            <div className="flex items-center justify-between gap-2 sm:gap-3">
              <span className="font-display font-bold text-[11px] sm:text-xs tracking-wider uppercase text-[#ff5500] whitespace-nowrap">
                {MODE_LABELS[gameMode]}
              </span>
              <span className="text-[10px] sm:text-[11px] font-mono-num text-slate-400 whitespace-nowrap">
                {CAMERA_LABELS[cameraMode]}
              </span>
            </div>

            <div className="mt-1.5 sm:mt-2 grid grid-cols-2 gap-x-2 sm:gap-x-3 gap-y-1 text-[11px] sm:text-xs">
              <div>
                <div className="text-[9px] sm:text-[10px] uppercase text-slate-400">Dist</div>
                <div className="font-mono-num font-bold text-slate-100 whitespace-nowrap">
                  {telemetry.distanceKm.toFixed(2)} km
                </div>
              </div>
              <div>
                <div className="text-[9px] sm:text-[10px] uppercase text-slate-400">Top</div>
                <div className="font-mono-num font-bold text-slate-100 whitespace-nowrap">
                  {telemetry.topSpeedKmh} km/h
                </div>
              </div>
            </div>

            {gameMode === 'timetrial' && (
              <div className="mt-1.5 pt-1.5 border-t border-white/10 flex items-center justify-between text-[11px] sm:text-xs font-mono-num">
                <span className="text-amber-400 font-bold">{formatTime(telemetry.timeRemainingSec)}</span>
                <span className="text-slate-300">
                  Gate {telemetry.checkpointIndex}/{telemetry.totalCheckpoints}
                </span>
              </div>
            )}

            <div className="mt-1.5 pt-1.5 border-t border-white/10 flex items-center gap-1">
              <button
                type="button"
                tabIndex={-1}
                onClick={(e) => {
                  e.currentTarget.blur();
                  onCycleTimeOfDay();
                }}
                aria-label={`Time of day: ${timeOfDay}. Click to switch`}
                className="flex items-center gap-1 px-1.5 sm:px-2 py-1 rounded bg-white/5 hover:bg-white/12 text-[10px] sm:text-[11px] text-slate-200 transition-colors cursor-pointer whitespace-nowrap"
              >
                {timeOfDay === 'day' ? (
                  <Sun className="w-3 h-3 sm:w-3.5 sm:h-3.5 text-amber-300" />
                ) : timeOfDay === 'sunset' ? (
                  <Sunset className="w-3 h-3 sm:w-3.5 sm:h-3.5 text-orange-400" />
                ) : (
                  <Moon className="w-3 h-3 sm:w-3.5 sm:h-3.5 text-sky-300" />
                )}
                <span className="capitalize">{timeOfDay}</span>
              </button>

              <button
                type="button"
                tabIndex={-1}
                onClick={(e) => {
                  e.currentTarget.blur();
                  onToggleWeather();
                }}
                aria-label={`Weather: ${weather}. Click to toggle rain`}
                className={`flex items-center gap-1 px-1.5 sm:px-2 py-1 rounded text-[10px] sm:text-[11px] transition-colors cursor-pointer whitespace-nowrap ${
                  weather === 'rain'
                    ? 'bg-sky-500/25 text-sky-200 border border-sky-400/40'
                    : 'bg-white/5 hover:bg-white/12 text-slate-300'
                }`}
              >
                <CloudRain className="w-3 h-3 sm:w-3.5 sm:h-3.5" />
                <span>{weather === 'rain' ? 'Rain' : 'Clear'}</span>
              </button>
            </div>
          </div>
        </div>

        {/* Top-Right Cluster: Compact Action Buttons */}
        <div className="pointer-events-auto flex items-center gap-1 sm:gap-1.5 bg-[#0c1018]/90 border border-white/12 rounded p-1 sm:p-1.5 shrink-0">
          <button
            type="button"
            tabIndex={-1}
            onClick={(e) => {
              e.currentTarget.blur();
              onCycleCamera();
            }}
            aria-label="Switch Camera View (C)"
            title="Switch Camera (C)"
            className="flex items-center gap-1.5 px-2 sm:px-2.5 py-2 rounded bg-white/5 hover:bg-[#ff5500] text-slate-100 text-xs font-medium transition-colors cursor-pointer whitespace-nowrap"
          >
            <Camera className="w-4 h-4" />
            <span className="hidden md:inline">{CAMERA_LABELS[cameraMode]}</span>
          </button>

          <button
            type="button"
            tabIndex={-1}
            onClick={(e) => {
              e.currentTarget.blur();
              onToggleTouchControls();
            }}
            aria-label="Toggle On-Screen Touch Controls"
            title="Touch Controls"
            className={`p-2 rounded transition-colors cursor-pointer ${
              touchControlsVisible
                ? 'bg-[#ff5500] text-white'
                : 'bg-white/5 hover:bg-white/15 text-slate-200'
            }`}
          >
            <Gamepad2 className="w-4 h-4" />
          </button>

          <button
            type="button"
            tabIndex={-1}
            onClick={(e) => {
              e.currentTarget.blur();
              onToggleMute();
            }}
            aria-label={muted ? 'Unmute Engine Audio (M)' : 'Mute Engine Audio (M)'}
            title="Mute / Unmute (M)"
            className="p-2 rounded bg-white/5 hover:bg-white/15 text-slate-200 transition-colors cursor-pointer"
          >
            {muted ? <VolumeX className="w-4 h-4 text-rose-400" /> : <Volume2 className="w-4 h-4" />}
          </button>

          <button
            type="button"
            tabIndex={-1}
            onClick={(e) => {
              e.currentTarget.blur();
              onResetBike();
            }}
            aria-label="Reset Bike (R)"
            title="Reset Bike (R)"
            className="p-2 rounded bg-white/5 hover:bg-white/15 text-slate-200 transition-colors cursor-pointer"
          >
            <RotateCcw className="w-4 h-4" />
          </button>

          <button
            type="button"
            tabIndex={-1}
            onClick={(e) => {
              e.currentTarget.blur();
              onTogglePause();
            }}
            aria-label="Pause Simulation (P)"
            title="Pause (P / Esc)"
            className="p-2 rounded bg-white/5 hover:bg-white/15 text-slate-200 transition-colors cursor-pointer"
          >
            <Pause className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* TOUCH CONTROLS OVERLAY (Mobile & Optional Desktop Click/Touch) */}
      {touchControlsVisible && (
        <div className="fixed inset-x-0 bottom-28 sm:bottom-32 px-4 flex items-end justify-between pointer-events-none z-20">
          {/* Left: Steer Left / Right */}
          <div className="pointer-events-auto flex items-center gap-2.5">
            <button
              type="button"
              tabIndex={-1}
              aria-label="Turn Left"
              {...holdTouch('steerLeft')}
              className="w-14 h-14 rounded-lg bg-[#0c1018]/90 border border-white/20 active:bg-[#ff5500] text-white flex items-center justify-center cursor-pointer"
            >
              <ChevronLeft className="w-7 h-7" />
            </button>
            <button
              type="button"
              tabIndex={-1}
              aria-label="Turn Right"
              {...holdTouch('steerRight')}
              className="w-14 h-14 rounded-lg bg-[#0c1018]/90 border border-white/20 active:bg-[#ff5500] text-white flex items-center justify-center cursor-pointer"
            >
              <ChevronRight className="w-7 h-7" />
            </button>
          </div>

          {/* Right: Brake, E-Brake, Throttle */}
          <div className="pointer-events-auto flex items-end gap-2">
            <button
              type="button"
              tabIndex={-1}
              aria-label="Emergency Brake"
              {...holdTouch('emergencyBrake')}
              className="h-12 px-3 rounded-lg bg-[#0c1018]/90 border border-rose-500/50 active:bg-rose-600 text-rose-200 font-display font-bold text-xs uppercase cursor-pointer"
            >
              ABS
            </button>
            <button
              type="button"
              tabIndex={-1}
              aria-label="Brake"
              {...holdTouch('brake')}
              className="w-14 h-14 rounded-lg bg-[#0c1018]/90 border border-white/20 active:bg-rose-600 text-white font-display font-bold text-xs uppercase cursor-pointer"
            >
              BRK
            </button>
            <button
              type="button"
              tabIndex={-1}
              aria-label="Accelerate"
              {...holdTouch('throttle')}
              className="w-16 h-16 rounded-lg bg-[#ff5500]/90 border border-orange-300/40 active:bg-[#ff7733] text-white font-display font-bold text-xs uppercase cursor-pointer"
            >
              GAS
            </button>
          </div>
        </div>
      )}

      {/* BOTTOM-CENTER: KTM 390 TFT RACING DIGITAL DASHBOARD */}
      <div className="fixed bottom-3 sm:bottom-5 left-1/2 -translate-x-1/2 w-[min(560px,96vw)] pointer-events-auto">
        <div className="bg-[#0c1018]/92 border border-white/15 rounded-lg px-4 py-3 shadow-2xl">
          {/* Segmented RPM Tachometer Bar */}
          <div className="flex items-center gap-1 mb-2.5" aria-label={`RPM ${telemetry.rpm}`}>
            {Array.from({ length: rpmSegments }).map((_, idx) => {
              const active = idx < filledSegments;
              const segRpm = ((idx + 1) / rpmSegments) * MAX_RPM;
              let colorClass = 'bg-slate-800';
              if (active) {
                if (segRpm >= REDLINE_RPM) colorClass = 'bg-rose-500';
                else if (segRpm >= 6500) colorClass = 'bg-[#ff5500]';
                else colorClass = 'bg-slate-200';
              }
              return <div key={idx} className={`h-2 flex-1 rounded-[1px] ${colorClass}`} />;
            })}
          </div>

          <div className="flex items-center justify-between gap-3">
            {/* Left: Engine Ignition + Fuel + Lean */}
            <div className="flex items-center gap-3">
              <button
                type="button"
                tabIndex={-1}
                onClick={(e) => {
                  e.currentTarget.blur();
                  onToggleEngine();
                }}
                aria-label={telemetry.engineRunning ? 'Stop Engine (E)' : 'Start Engine (E)'}
                className={`flex items-center gap-1.5 px-2.5 py-2 rounded border text-xs font-display font-bold uppercase transition-colors cursor-pointer whitespace-nowrap ${
                  telemetry.engineRunning
                    ? 'bg-emerald-500/20 border-emerald-400/60 text-emerald-300'
                    : telemetry.cranking
                    ? 'bg-amber-500/20 border-amber-400 text-amber-200'
                    : 'bg-white/5 border-white/15 text-slate-300 hover:border-[#ff5500]'
                }`}
              >
                <Power className="w-3.5 h-3.5" />
                <span>{telemetry.engineRunning ? 'Run' : telemetry.cranking ? 'Crank' : 'Off'}</span>
              </button>

              <div className="hidden sm:block w-24">
                <div className="flex items-center justify-between text-[10px] uppercase text-slate-400 mb-1">
                  <span>Fuel</span>
                  <span className="font-mono-num text-slate-200">{telemetry.fuel}%</span>
                </div>
                <div className="h-1.5 w-full bg-slate-800 rounded-sm overflow-hidden">
                  <div
                    className={`h-full transition-all duration-200 ${
                      telemetry.fuel < 20 ? 'bg-rose-500' : 'bg-[#ff5500]'
                    }`}
                    style={{ width: `${telemetry.fuel}%` }}
                  />
                </div>
              </div>
            </div>

            {/* Center: Large Digital KM/H Speedometer & RPM */}
            <div className="flex items-baseline gap-2.5">
              <div className="text-right">
                <div
                  data-testid="hud-speed"
                  className="font-mono-num font-bold text-3xl sm:text-4xl leading-none text-white tracking-tight"
                >
                  {telemetry.speedKmh}
                </div>
                <div className="text-[10px] uppercase tracking-widest text-slate-400 mt-0.5">KM/H</div>
              </div>

              <div className="hidden xs:block sm:block border-l border-white/10 pl-2.5 text-left">
                <div
                  data-testid="hud-rpm"
                  className={`font-mono-num font-bold text-sm leading-none ${
                    telemetry.rpm >= REDLINE_RPM ? 'text-rose-400' : 'text-slate-200'
                  }`}
                >
                  {telemetry.rpm}
                </div>
                <div className="text-[10px] uppercase text-slate-400 mt-0.5">RPM</div>
              </div>
            </div>

            {/* Right: Gear Indicator + Shift Up/Down + Lean/ABS */}
            <div className="flex items-center gap-2">
              <div className="hidden sm:flex flex-col items-end text-[10px] font-mono-num text-slate-400 mr-1">
                <span>LEAN {telemetry.leanDeg}°</span>
                <span className={telemetry.absActive ? 'text-amber-400 font-bold' : 'text-slate-500'}>
                  {telemetry.absActive ? 'ABS ACTIVE' : telemetry.surface.toUpperCase()}
                </span>
              </div>

              <div className="flex items-center gap-1">
                <button
                  type="button"
                  tabIndex={-1}
                  onClick={(e) => {
                    e.currentTarget.blur();
                    onShiftDown();
                  }}
                  aria-label="Shift Gear Down (Ctrl)"
                  className="w-8 h-9 rounded bg-white/5 hover:bg-white/15 border border-white/10 text-slate-200 flex items-center justify-center cursor-pointer"
                >
                  <ChevronDown className="w-4 h-4" />
                </button>

                <div
                  data-testid="hud-gear"
                  className={`w-10 h-9 rounded border flex items-center justify-center font-display font-bold text-xl ${
                    telemetry.gear === 0
                      ? 'bg-emerald-500/15 border-emerald-400/50 text-emerald-300'
                      : 'bg-[#ff5500]/15 border-[#ff5500] text-[#ff5500]'
                  }`}
                >
                  {gearLabel}
                </div>

                <button
                  type="button"
                  tabIndex={-1}
                  onClick={(e) => {
                    e.currentTarget.blur();
                    onShiftUp();
                  }}
                  aria-label="Shift Gear Up (Shift)"
                  className="w-8 h-9 rounded bg-white/5 hover:bg-white/15 border border-white/10 text-slate-200 flex items-center justify-center cursor-pointer"
                >
                  <ChevronUp className="w-4 h-4" />
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
