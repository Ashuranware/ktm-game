interface LoadingScreenProps {
  visible: boolean;
}

export function LoadingScreen({ visible }: LoadingScreenProps) {
  if (!visible) return null;

  return (
    <div
      role="status"
      aria-label="Loading KTM 390 3D Bike Simulator"
      className="fixed inset-0 z-50 flex flex-col items-center justify-center bg-[#0b0d11] text-slate-100 px-6"
    >
      <div className="w-full max-w-sm flex flex-col items-center gap-6">
        <svg viewBox="0 0 260 56" className="w-56 h-auto" aria-hidden="true">
          <rect x="2" y="6" width="12" height="44" fill="#ff5500" transform="skewX(-14)" />
          <text
            x="24"
            y="38"
            fill="#f8fafc"
            fontFamily="Chakra Petch, sans-serif"
            fontWeight="700"
            fontSize="30"
            letterSpacing="2"
          >
            KTM 390
          </text>
          <text
            x="172"
            y="38"
            fill="#ff5500"
            fontFamily="Chakra Petch, sans-serif"
            fontWeight="700"
            fontSize="24"
            letterSpacing="1"
          >
            DUKE
          </text>
        </svg>

        <div className="w-full h-1.5 bg-slate-800 overflow-hidden rounded-sm">
          <div className="h-full w-2/3 bg-[#ff5500] transition-transform duration-500" />
        </div>

        <p className="text-xs tracking-widest uppercase text-slate-400 font-mono-num">
          Initializing 3D Chassis &amp; Physics
        </p>
      </div>
    </div>
  );
}
