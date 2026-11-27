import type { TelemetrySnapshot } from '../sim/types';

interface PauseModalProps {
  visible: boolean;
  telemetry: TelemetrySnapshot;
  onResume: () => void;
  onRestart: () => void;
  onExitToTitle: () => void;
}

export function PauseModal({ visible, telemetry, onResume, onRestart, onExitToTitle }: PauseModalProps) {
  if (!visible) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Simulation Paused"
      className="fixed inset-0 z-30 flex items-center justify-center bg-black/70 p-4"
    >
      <div className="w-full max-w-sm bg-[#0f131c] border border-white/15 rounded-lg p-6 shadow-2xl text-slate-100">
        <h2 className="font-display font-bold text-2xl tracking-wide uppercase text-white">
          Simulation Paused
        </h2>
        <p className="text-xs text-slate-400 mt-1">KTM 390 Duke · Ready to resume</p>

        <div className="grid grid-cols-3 gap-2 my-5 bg-[#151b26] border border-white/10 rounded p-3 text-center">
          <div>
            <div className="text-[10px] uppercase text-slate-400">Distance</div>
            <div className="font-mono-num font-bold text-sm mt-0.5">{telemetry.distanceKm.toFixed(2)} km</div>
          </div>
          <div>
            <div className="text-[10px] uppercase text-slate-400">Top Speed</div>
            <div className="font-mono-num font-bold text-sm mt-0.5">{telemetry.topSpeedKmh} km/h</div>
          </div>
          <div>
            <div className="text-[10px] uppercase text-slate-400">Fuel</div>
            <div className="font-mono-num font-bold text-sm mt-0.5">{telemetry.fuel}%</div>
          </div>
        </div>

        <div className="space-y-2.5">
          <button
            type="button"
            onClick={onResume}
            className="w-full py-3 px-4 rounded bg-[#ff5500] hover:bg-[#ff6a1a] text-white font-display font-bold text-sm uppercase tracking-wider cursor-pointer transition-colors"
          >
            Resume Ride
          </button>
          <button
            type="button"
            onClick={onRestart}
            className="w-full py-2.5 px-4 rounded bg-[#181f2c] hover:bg-[#222b3d] border border-white/10 text-slate-100 font-medium text-sm cursor-pointer transition-colors"
          >
            Reset Bike
          </button>
          <button
            type="button"
            onClick={onExitToTitle}
            className="w-full py-2.5 px-4 rounded bg-transparent hover:bg-white/5 text-slate-400 hover:text-white font-medium text-sm cursor-pointer transition-colors"
          >
            Main Menu
          </button>
        </div>
      </div>
    </div>
  );
}

interface TimeTrialResultModalProps {
  visible: boolean;
  success: boolean;
  telemetry: TelemetrySnapshot;
  onRetry: () => void;
  onExitToTitle: () => void;
}

export function TimeTrialResultModal({
  visible,
  success,
  telemetry,
  onRetry,
  onExitToTitle,
}: TimeTrialResultModalProps) {
  if (!visible) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Time Trial Results"
      className="fixed inset-0 z-30 flex items-center justify-center bg-black/75 p-4"
    >
      <div className="w-full max-w-sm bg-[#0f131c] border border-white/15 rounded-lg p-6 shadow-2xl text-slate-100">
        <h2 className="font-display font-bold text-2xl tracking-wide uppercase text-white">
          {success ? 'Circuit Complete' : 'Time Expired'}
        </h2>
        <p className="text-xs text-slate-400 mt-1">
          {success
            ? 'All 8 alpine expressway gates cleared.'
            : `Reached gate ${telemetry.checkpointIndex} of ${telemetry.totalCheckpoints}.`}
        </p>

        <div className="grid grid-cols-3 gap-2 my-5 bg-[#151b26] border border-white/10 rounded p-3 text-center">
          <div>
            <div className="text-[10px] uppercase text-slate-400">Run Time</div>
            <div className="font-mono-num font-bold text-sm mt-0.5">
              {telemetry.elapsedSec.toFixed(1)}s
            </div>
          </div>
          <div>
            <div className="text-[10px] uppercase text-slate-400">Top Speed</div>
            <div className="font-mono-num font-bold text-sm mt-0.5">{telemetry.topSpeedKmh} km/h</div>
          </div>
          <div>
            <div className="text-[10px] uppercase text-slate-400">Best Lap</div>
            <div className="font-mono-num font-bold text-sm mt-0.5">
              {telemetry.bestLapSec !== null ? `${telemetry.bestLapSec.toFixed(1)}s` : '—'}
            </div>
          </div>
        </div>

        <div className="space-y-2.5">
          <button
            type="button"
            data-start="true"
            onClick={onRetry}
            className="w-full py-3 px-4 rounded bg-[#ff5500] hover:bg-[#ff6a1a] text-white font-display font-bold text-sm uppercase tracking-wider cursor-pointer transition-colors"
          >
            Ride Again
          </button>
          <button
            type="button"
            onClick={onExitToTitle}
            className="w-full py-2.5 px-4 rounded bg-[#181f2c] hover:bg-[#222b3d] border border-white/10 text-slate-200 font-medium text-sm cursor-pointer transition-colors"
          >
            Main Menu
          </button>
        </div>
      </div>
    </div>
  );
}
