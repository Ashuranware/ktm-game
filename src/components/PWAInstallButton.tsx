import { useState } from 'react';
import { Download, Smartphone, X } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';

export function PWAInstallButton() {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showGuide, setShowGuide] = useState(false);

  if (isInstalled) {
    return null;
  }

  const handleClick = async () => {
    if (isInstallable) {
      await install();
    } else {
      setShowGuide(true);
    }
  };

  return (
    <>
      <button
        type="button"
        onClick={handleClick}
        className="w-full py-2.5 px-4 rounded bg-[#141923] hover:bg-[#1c2331] border border-white/15 text-slate-100 text-xs font-medium flex items-center justify-center gap-2 transition-colors cursor-pointer"
      >
        {isInstallable ? <Download className="w-4 h-4 text-[#ff5500]" /> : <Smartphone className="w-4 h-4 text-[#ff5500]" />}
        <span>{isInstallable ? 'Install Android / Mobile App' : 'Install on Android / Mobile'}</span>
      </button>

      {showGuide && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Install Mobile App"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 pointer-events-auto"
        >
          <div className="w-full max-w-sm bg-[#0f131c] border border-white/15 rounded-lg p-6 shadow-2xl text-slate-100">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h3 className="font-display font-bold text-lg uppercase tracking-wide text-white">
                  Install KTM 390 App
                </h3>
                <p className="text-xs text-slate-400 mt-0.5">
                  Play full-screen and offline on your phone
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowGuide(false)}
                aria-label="Close install instructions"
                className="p-1.5 rounded bg-white/5 hover:bg-white/15 text-slate-300 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {isIOS ? (
              <ol className="mt-4 space-y-2 text-xs text-slate-300 list-decimal list-inside leading-relaxed">
                <li>Open this page in Safari on your iPhone or iPad.</li>
                <li>Tap the <strong>Share</strong> button in the browser bar.</li>
                <li>Scroll down and tap <strong>Add to Home Screen</strong>.</li>
              </ol>
            ) : (
              <ol className="mt-4 space-y-2 text-xs text-slate-300 list-decimal list-inside leading-relaxed">
                <li>Open the Shared App URL directly in <strong>Chrome on Android</strong> (outside embedded previews).</li>
                <li>Tap the Chrome menu (<strong>⋮</strong>) in the top right.</li>
                <li>Tap <strong>Install app</strong> or <strong>Add to Home screen</strong> to download the app icon and offline cache.</li>
              </ol>
            )}

            <button
              type="button"
              onClick={() => setShowGuide(false)}
              className="mt-5 w-full py-2.5 px-4 rounded bg-[#ff5500] hover:bg-[#ff6a1a] text-white font-display font-bold text-xs uppercase tracking-wider cursor-pointer transition-colors"
            >
              Got It
            </button>
          </div>
        </div>
      )}
    </>
  );
}
