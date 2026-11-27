import { useEffect } from 'react';
import type { GameMode, TimeOfDay, WeatherMode } from '../sim/types';
import { PWAInstallButton } from './PWAInstallButton';

interface TitleScreenProps {
  gameMode: GameMode;
  timeOfDay: TimeOfDay;
  weather: WeatherMode;
  onSelectMode: (mode: GameMode) => void;
  onSelectTimeOfDay: (tod: TimeOfDay) => void;
  onToggleWeather: () => void;
  onStart: () => void;
}

const MODES: Array<{ id: GameMode; label: string; detail: string }> = [
  { id: 'free', label: 'Free Ride', detail: 'Open valley, city & expressway' },
  { id: 'highway', label: 'Highway', detail: 'High-speed dual-lane traffic loop' },
  { id: 'city', label: 'City Ride', detail: 'Urban avenues & intersections' },
  { id: 'timetrial', label: 'Time Trial', detail: '8-gate timed circuit run' },
];

const TIMES: Array<{ id: TimeOfDay; label: string }> = [
  { id: 'day', label: 'Day' },
  { id: 'sunset', label: 'Sunset' },
  { id: 'night', label: 'Night' },
];

export function TitleScreen({
  gameMode,
  timeOfDay,
  weather,
  onSelectMode,
  onSelectTimeOfDay,
  onToggleWeather,
  onStart,
}: TitleScreenProps) {
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.code === 'Enter' || e.code === 'Space') {
        e.preventDefault();
        onStart();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onStart]);

  return (
    <div className="fixed inset-0 z-20 pointer-events-none flex flex-col justify-between p-5 sm:p-8 lg:p-12">
      {/* Asymmetric left-column lockup over calm scrim while 3D KTM 390 rotates right-center */}
      <div className="pointer-events-auto max-w-md w-full bg-[#0d1017]/90 border border-white/10 rounded-lg p-6 sm:p-7 shadow-2xl">
        <div className="mb-5">
          <svg viewBox="0 0 320 74" className="w-64 sm:w-72 h-auto" aria-label="KTM 390 Ultimate 3D Bike Simulator">
            <polygon points="8,8 22,8 14,64 0,64" fill="#ff5500" />
            <text
              x="30"
              y="36"
              fill="#f8fafc"
              fontFamily="Chakra Petch, sans-serif"
              fontWeight="700"
              fontSize="34"
              letterSpacing="1.5"
            >
              KTM 390
            </text>
            <text
              x="184"
              y="36"
              fill="#ff5500"
              fontFamily="Chakra Petch, sans-serif"
              fontWeight="700"
              fontSize="26"
              letterSpacing="1"
            >
              DUKE
            </text>
            <text
              x="30"
              y="60"
              fill="#94a3b8"
              fontFamily="Plus Jakarta Sans, sans-serif"
              fontWeight="600"
              fontSize="13"
              letterSpacing="1.8"
            >
              ULTIMATE 3D BIKE SIMULATOR
            </text>
          </svg>
        </div>

        <div className="space-y-4">
          <div>
            <p className="text-xs font-medium text-slate-400 mb-2">Select Mode</p>
            <div className="grid grid-cols-2 gap-2">
              {MODES.map((m) => {
                const active = gameMode === m.id;
                return (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => onSelectMode(m.id)}
                    className={`text-left px-3 py-2.5 rounded border transition-colors cursor-pointer ${
                      active
                        ? 'bg-[#ff5500]/15 border-[#ff5500] text-white'
                        : 'bg-[#141923] border-white/10 text-slate-300 hover:border-white/25'
                    }`}
                  >
                    <div className="font-display font-bold text-sm tracking-wide whitespace-nowrap">
                      {m.label}
                    </div>
                    <div className="text-[11px] text-slate-400 leading-tight mt-0.5">{m.detail}</div>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="flex items-center justify-between gap-3 pt-1">
            <div className="flex items-center gap-1 bg-[#141923] p-1 rounded border border-white/10">
              {TIMES.map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => onSelectTimeOfDay(t.id)}
                  className={`px-2.5 py-1.5 text-xs font-medium rounded transition-colors cursor-pointer whitespace-nowrap ${
                    timeOfDay === t.id
                      ? 'bg-[#ff5500] text-white'
                      : 'text-slate-300 hover:text-white'
                  }`}
                >
                  {t.label}
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={onToggleWeather}
              aria-pressed={weather === 'rain'}
              className={`px-3 py-2 text-xs font-medium rounded border transition-colors cursor-pointer whitespace-nowrap ${
                weather === 'rain'
                  ? 'bg-sky-500/20 border-sky-400 text-sky-200'
                  : 'bg-[#141923] border-white/10 text-slate-300 hover:border-white/25'
              }`}
            >
              {weather === 'rain' ? 'Weather: Rain' : 'Weather: Clear'}
            </button>
          </div>

          <button
            type="button"
            data-start="true"
            onClick={onStart}
            className="w-full py-3.5 px-6 rounded bg-[#ff5500] hover:bg-[#ff6a1a] active:bg-[#e04b00] text-white font-display font-bold text-base tracking-wider uppercase transition-colors cursor-pointer"
          >
            Start Ride
          </button>

          <PWAInstallButton />
        </div>
      </div>

      {/* Single flat borderless control-hint line in bottom safe margin */}
      <div className="hidden sm:flex items-center gap-3 text-xs text-slate-300 hud-text-shadow">
        <span>W / Up Accelerate</span>
        <span aria-hidden="true">·</span>
        <span>S / Down Brake</span>
        <span aria-hidden="true">·</span>
        <span>A / D Steer</span>
        <span aria-hidden="true">·</span>
        <span>Shift / Ctrl Gear</span>
        <span aria-hidden="true">·</span>
        <span>Space E-Brake</span>
        <span aria-hidden="true">·</span>
        <span>E Engine</span>
        <span aria-hidden="true">·</span>
        <span>C Camera</span>
      </div>
    </div>
  );
}
