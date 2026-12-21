import { useState } from 'react';
import { Smartphone, X } from 'lucide-react';
import InstallAppModal from './InstallAppModal';
import { useInstallApp, isInstallBannerDismissed, dismissInstallBanner } from '../../lib/appManifest';

/** Dashboard nudge to install the app. Hidden once installed or closed on this device. */
export default function InstallAppBanner() {
  const { installed, install, helpOpen, closeHelp } = useInstallApp();
  const [dismissed, setDismissed] = useState(isInstallBannerDismissed);

  if (installed || dismissed) return <InstallAppModal open={helpOpen} onClose={closeHelp} />;

  function close() {
    dismissInstallBanner();
    setDismissed(true);
  }

  return (
    <>
      <div
        data-tour="install-app"
        className="flex items-center gap-3 rounded-2xl border border-brand-200 bg-brand-50 px-4 py-3 dark:border-brand-500/30 dark:bg-brand-500/10"
      >
        <span className="hidden h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-brand-500 text-white sm:flex">
          <Smartphone size={17} />
        </span>
        <p className="min-w-0 flex-1 text-sm text-ink">
          <span className="font-semibold">Install Shiffy on this device</span>
          <span className="hidden text-ink-soft sm:inline">: open it from your home screen, just like an app.</span>
        </p>
        <button
          onClick={install}
          className="h-9 shrink-0 rounded-lg bg-brand-500 px-4 text-sm font-semibold text-white shadow-sm shadow-brand-500/20 hover:bg-brand-600"
        >
          Install
        </button>
        <button onClick={close} aria-label="Dismiss" className="-mr-1 shrink-0 rounded-lg p-1.5 text-ink-faint hover:bg-white/60 hover:text-ink dark:hover:bg-white/5">
          <X size={16} />
        </button>
      </div>
      <InstallAppModal open={helpOpen} onClose={closeHelp} />
    </>
  );
}
