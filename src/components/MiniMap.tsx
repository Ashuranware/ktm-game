import { useEffect, useRef } from 'react';
import { CITY_AVENUES_Z, LOOP_CURVE_RADIUS, LOOP_STRAIGHT_HALF } from '../sim/worldLogic';
import type { GameMode, TelemetrySnapshot } from '../sim/types';

interface MiniMapProps {
  telemetry: TelemetrySnapshot;
  gameMode: GameMode;
}

export function MiniMap({ telemetry, gameMode }: MiniMapProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const w = canvas.width;
    const h = canvas.height;
    ctx.clearRect(0, 0, w, h);

    // Background circle/frame
    ctx.fillStyle = '#0c1018';
    ctx.fillRect(0, 0, w, h);

    // Map world [-400..400] Z and [-240..240] X into 124x124 px
    const scale = 0.145;
    const cx = w * 0.5;
    const cy = h * 0.5;
    const toPx = (wx: number, wz: number): [number, number] => [cx + wx * scale, cy + wz * scale];

    // Draw main highway oval loop
    ctx.strokeStyle = '#475569';
    ctx.lineWidth = 4.5;
    ctx.beginPath();
    const r = LOOP_CURVE_RADIUS * scale;
    const s = LOOP_STRAIGHT_HALF * scale;
    ctx.moveTo(cx + r, cy - s);
    ctx.arc(cx, cy - s, r, 0, Math.PI, true);
    ctx.lineTo(cx - r, cy + s);
    ctx.arc(cx, cy + s, r, Math.PI, 0, true);
    ctx.closePath();
    ctx.stroke();

    // Inner city avenues
    ctx.strokeStyle = '#334155';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(cx, cy - s - r * 0.85);
    ctx.lineTo(cx, cy + s + r * 0.85);
    for (const cz of CITY_AVENUES_Z) {
      const py = cy + cz * scale;
      ctx.moveTo(cx - r, py);
      ctx.lineTo(cx + r, py);
    }
    ctx.stroke();

    // Checkpoints in Time Trial mode
    if (gameMode === 'timetrial') {
      telemetry.checkpoints.forEach((cp, idx) => {
        const [px, py] = toPx(cp.x, cp.z);
        const isCurrent = idx === telemetry.checkpointIndex;
        ctx.fillStyle = cp.reached ? '#22c55e' : isCurrent ? '#ff5500' : '#94a3b8';
        ctx.beginPath();
        ctx.arc(px, py, isCurrent ? 4 : 2.3, 0, Math.PI * 2);
        ctx.fill();
      });
    }

    // Traffic blips
    ctx.fillStyle = '#cbd5e1';
    for (const tv of telemetry.trafficPositions) {
      const [px, py] = toPx(tv.x, tv.z);
      ctx.fillRect(px - 1.5, py - 1.5, 3, 3);
    }

    // Player KTM 390 arrow
    const [bx, by] = toPx(telemetry.x, telemetry.z);
    ctx.save();
    ctx.translate(bx, by);
    // In world, heading 0 = -Z (up on minimap), +heading turns left (-X) -> rotate CCW
    ctx.rotate(-telemetry.heading);
    ctx.fillStyle = '#ff5500';
    ctx.beginPath();
    ctx.moveTo(0, -6);
    ctx.lineTo(4.5, 4.5);
    ctx.lineTo(0, 2);
    ctx.lineTo(-4.5, 4.5);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }, [telemetry, gameMode]);

  return (
    <div className="border border-white/15 rounded overflow-hidden bg-[#0c1018] shadow-lg">
      <canvas ref={canvasRef} width={116} height={132} className="block w-[104px] h-[118px] sm:w-[116px] sm:h-[132px]" />
    </div>
  );
}
