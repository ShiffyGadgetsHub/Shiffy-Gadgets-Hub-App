import { useEffect, useRef, useState } from 'react';
import { Clock } from 'lucide-react';
import { useAuthStore } from '../../store/authStore';
import Button from '../ui/Button';

/** Admins are signed out after this many minutes with no activity. */
export const ADMIN_IDLE_MINUTES = 10;
/** A warning with a countdown shows for this long before signing out. */
const WARNING_SECONDS = 60;

const IDLE_MS = ADMIN_IDLE_MINUTES * 60_000;
const WARNING_MS = WARNING_SECONDS * 1000;
// Shared by every open admin tab, so working in one tab keeps the others in.
const STORAGE_KEY = 'shiffy-admin-last-activity';
const ACTIVITY_EVENTS = ['pointerdown', 'pointermove', 'keydown', 'wheel', 'touchstart', 'scroll'] as const;

function readLastActivity(): number {
  const stored = Number(localStorage.getItem(STORAGE_KEY));
  return Number.isFinite(stored) && stored > 0 ? stored : Date.now();
}

/**
 * Signs an admin out after ADMIN_IDLE_MINUTES without mouse, keyboard,
 * touch or scroll activity in any admin tab. A minute before, a dialog
 * counts down with a "Stay signed in" button. Also catches a laptop that
 * slept past the limit: on waking, the time check signs out straight away.
 */
export default function IdleLogout() {
  const logoutForInactivity = useAuthStore((s) => s.logoutForInactivity);
  const [secondsLeft, setSecondsLeft] = useState<number | null>(null);
  const lastWrite = useRef(0);
  const signingOut = useRef(false);

  useEffect(() => {
    function markActive() {
      const now = Date.now();
      // Writing on every mouse move is wasteful; once a second is plenty.
      if (now - lastWrite.current < 1000) return;
      lastWrite.current = now;
      localStorage.setItem(STORAGE_KEY, String(now));
    }

    function check() {
      if (signingOut.current) return;
      const idle = Date.now() - readLastActivity();
      if (idle >= IDLE_MS) {
        signingOut.current = true;
        setSecondsLeft(null);
        localStorage.removeItem(STORAGE_KEY);
        void logoutForInactivity(ADMIN_IDLE_MINUTES);
      } else if (idle >= IDLE_MS - WARNING_MS) {
        setSecondsLeft(Math.ceil((IDLE_MS - idle) / 1000));
      } else {
        setSecondsLeft(null);
      }
    }

    // A fresh sign-in starts the clock now, not from an old timestamp.
    lastWrite.current = 0;
    markActive();

    ACTIVITY_EVENTS.forEach((e) => window.addEventListener(e, markActive, { passive: true, capture: true }));
    document.addEventListener('visibilitychange', check);
    const timer = window.setInterval(check, 1000);
    return () => {
      ACTIVITY_EVENTS.forEach((e) => window.removeEventListener(e, markActive, { capture: true }));
      document.removeEventListener('visibilitychange', check);
      window.clearInterval(timer);
    };
  }, [logoutForInactivity]);

  if (secondsLeft === null) return null;

  return (
    <div className="fixed inset-0 z-[90] flex items-center justify-center p-4" role="alertdialog" aria-labelledby="idle-title">
      <div className="absolute inset-0 bg-black/50 backdrop-blur-[2px]" />
      <div className="relative z-10 w-full max-w-sm rounded-2xl border border-line bg-surface-raised p-6 text-center shadow-popover">
        <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-full bg-amber-50 text-amber-600 dark:bg-amber-500/10">
          <Clock size={24} />
        </div>
        <h2 id="idle-title" className="text-base font-semibold text-ink">Still there?</h2>
        <p className="mt-2 text-sm text-ink-soft">
          For security, you'll be signed out in{' '}
          <span className="font-semibold tabular-nums text-ink">
            {Math.floor(secondsLeft / 60)}:{String(secondsLeft % 60).padStart(2, '0')}
          </span>{' '}
          because there's been no activity.
        </p>
        <Button className="mt-5 w-full" onClick={() => localStorage.setItem(STORAGE_KEY, String(Date.now()))}>
          Stay signed in
        </Button>
      </div>
    </div>
  );
}
