import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { X } from 'lucide-react';
import { useTourStore } from './tourStore';
import { TOUR_STEPS, type TourStep } from './tourSteps';
import { useSettingsStore } from '../store/settingsStore';
import { useUIStore } from '../store/uiStore';
import { useIsStaffView } from '../lib/useBasePath';
import logoMark from '../assets/logo-mark.png';
import { isInstalled } from '../lib/appManifest';

const MARGIN = 12; // keep the bubble this far from the screen edges
const GAP = 14; // space between the highlight and the bubble
const PAD = 6; // highlight padding around the target

type Rect = { top: number; left: number; width: number; height: number };
type Placement = { top: number; left: number; side: 'top' | 'bottom' | 'left' | 'right' | 'center'; arrowX?: number; width?: number };

function isDesktop() {
  return window.matchMedia('(min-width: 1024px)').matches;
}

/** The first element marked with this target that is actually on screen (not display:none). */
function findTarget(id: string): HTMLElement | null {
  const els = document.querySelectorAll<HTMLElement>(`[data-tour="${id}"]`);
  for (const el of els) {
    const r = el.getBoundingClientRect();
    if (r.width > 0 && r.height > 0) return el;
  }
  return null;
}

function padded(el: HTMLElement): Rect {
  const r = el.getBoundingClientRect();
  return { top: r.top - PAD, left: r.left - PAD, width: r.width + PAD * 2, height: r.height + PAD * 2 };
}

function place(rect: Rect | null, bw: number, bh: number): Placement {
  const vw = window.innerWidth;
  const vh = window.innerHeight;
  const clampX = (x: number) => Math.min(Math.max(x, MARGIN), Math.max(MARGIN, vw - bw - MARGIN));
  const clampY = (y: number) => Math.min(Math.max(y, MARGIN), Math.max(MARGIN, vh - bh - MARGIN));

  if (!rect) return { side: 'center', top: clampY((vh - bh) / 2), left: clampX((vw - bw) / 2) };

  const cx = rect.left + rect.width / 2;
  const cy = rect.top + rect.height / 2;
  const bottom = rect.top + rect.height;
  const right = rect.left + rect.width;

  if (vh - bottom >= bh + GAP + MARGIN) {
    const left = clampX(cx - bw / 2);
    return { side: 'bottom', top: bottom + GAP, left, arrowX: cx - left };
  }
  if (rect.top >= bh + GAP + MARGIN) {
    const left = clampX(cx - bw / 2);
    return { side: 'top', top: rect.top - GAP - bh, left, arrowX: cx - left };
  }
  if (vw - right >= bw + GAP + MARGIN) return { side: 'right', top: clampY(cy - bh / 2), left: right + GAP };
  if (rect.left >= bw + GAP + MARGIN) return { side: 'left', top: clampY(cy - bh / 2), left: rect.left - GAP - bw };

  // Target fills most of a small screen: dock the bubble at whichever edge
  // covers less of it.
  const top = cy > vh / 2 ? MARGIN : vh - bh - MARGIN;
  return { side: 'center', top: clampY(top), left: clampX((vw - bw) / 2) };
}

export default function WelcomeTour() {
  const phase = useTourStore((s) => s.phase);
  if (phase === 'welcome') return <WelcomePopup />;
  if (phase === 'tour') return <TourOverlay />;
  // Closed: render nothing and run no listeners, so the page isn't slowed down.
  return null;
}

function WelcomePopup() {
  const storeName = useSettingsStore((s) => s.settings.storeName);
  const start = useTourStore((s) => s.start);
  const end = useTourStore((s) => s.end);
  const startRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    startRef.current?.focus({ preventScroll: true });
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && end();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [end]);

  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center p-4" role="dialog" aria-modal="true" aria-labelledby="tour-welcome-title">
      <div className="tour-fade absolute inset-0 bg-black/55 backdrop-blur-[2px]" />
      <div className="tour-pop relative w-full max-w-sm overflow-hidden rounded-2xl border border-line bg-surface-raised text-center shadow-popover">
        <div className="bg-gradient-to-br from-brand-600 to-brand-700 px-6 pb-6 pt-7">
          <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl bg-white p-2 shadow-lg">
            <img src={logoMark} alt="" className="h-full w-full object-contain" />
          </div>
          <h2 id="tour-welcome-title" className="mt-3 text-lg font-bold text-white">
            Welcome to {storeName}
          </h2>
          <p className="mt-1 text-sm text-white/85">Inventory, sales and customer balances for your gadget shop, all in one place.</p>
        </div>
        <div className="px-6 py-5">
          <p className="text-sm leading-relaxed text-ink-soft">
            Track every phone and gadget by serial number or IMEI, record sales in seconds and always know who still owes you money.
            No more notebooks or guesswork: your stock and takings stay up to date for the whole team.
          </p>
          <button
            ref={startRef}
            onClick={start}
            className="mt-5 inline-flex h-11 w-full items-center justify-center rounded-lg bg-brand-500 text-sm font-semibold text-white shadow-sm shadow-brand-500/20 transition-colors hover:bg-brand-600 focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-300"
          >
            Show me around
          </button>
          <button onClick={end} className="mt-3 text-sm font-medium text-ink-faint underline-offset-2 hover:text-ink hover:underline">
            Skip, I'll explore myself
          </button>
        </div>
      </div>
    </div>
  );
}

function TourOverlay() {
  const isStaff = useIsStaffView();
  const index = useTourStore((s) => s.index);
  const go = useTourStore((s) => s.go);
  const end = useTourStore((s) => s.end);
  const setMobileNavOpen = useUIStore((s) => s.setMobileNavOpen);

  const steps = useMemo<TourStep[]>(
    () =>
      TOUR_STEPS.filter(
        (s) => (!s.only || s.only === (isStaff ? 'staff' : 'admin')) && !(s.skipIfInstalled && isInstalled())
      ),
    [isStaff]
  );
  const step = steps[Math.min(index, steps.length - 1)];
  const isLast = index >= steps.length - 1;

  const [target, setTarget] = useState<HTMLElement | null>(null);
  const [rect, setRect] = useState<Rect | null>(null);
  const [pos, setPos] = useState<Placement | null>(null);
  const bubbleRef = useRef<HTMLDivElement>(null);
  const nextRef = useRef<HTMLButtonElement>(null);
  const drawerOpenedByTour = useRef(false);

  const next = useCallback(() => (isLast ? end() : go(index + 1)), [isLast, end, go, index]);
  const back = useCallback(() => index > 0 && go(index - 1), [go, index]);

  // Close the phone menu drawer again if the tour opened it.
  useEffect(
    () => () => {
      if (drawerOpenedByTour.current) setMobileNavOpen(false);
    },
    [setMobileNavOpen]
  );

  // Find this step's target (opening the phone menu first if needed),
  // scrolling it into view when it's off screen.
  useEffect(() => {
    let cancelled = false;
    let frame = 0;
    let tries = 0;

    if (step.nav && !isDesktop()) {
      drawerOpenedByTour.current = true;
      setMobileNavOpen(true);
    } else if (drawerOpenedByTour.current) {
      drawerOpenedByTour.current = false;
      setMobileNavOpen(false);
    }

    const look = () => {
      if (cancelled) return;
      const el = findTarget(step.target) ?? (step.fallback && tries >= 3 ? findTarget(step.fallback) : null);
      // Give the page a few frames to render (e.g. the drawer opening, or
      // the dashboard mounting after "?" was pressed on another page).
      if (!el && tries++ < 20) {
        frame = requestAnimationFrame(look);
        return;
      }
      setTarget(el);
      if (el) {
        const r = el.getBoundingClientRect();
        const offScreen = r.top < 72 || r.bottom > window.innerHeight - MARGIN || r.left < 0 || r.right > window.innerWidth;
        if (offScreen) el.scrollIntoView({ behavior: 'smooth', block: 'center', inline: 'nearest' });
        setRect(padded(el));
      } else {
        setRect(null);
      }
    };
    frame = requestAnimationFrame(look);

    return () => {
      cancelled = true;
      cancelAnimationFrame(frame);
    };
  }, [step, setMobileNavOpen]);

  // Follow the target while the page scrolls or resizes — only while the
  // tour is open, and at most once per frame.
  useEffect(() => {
    if (!target) return;
    let frame = 0;
    const update = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => setRect(padded(target)));
    };
    window.addEventListener('resize', update);
    window.addEventListener('scroll', update, true);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener('resize', update);
      window.removeEventListener('scroll', update, true);
    };
  }, [target]);

  // Re-centre a target-less bubble when the window size changes.
  const [viewportTick, setViewportTick] = useState(0);
  useEffect(() => {
    if (target) return;
    const onResize = () => setViewportTick((n) => n + 1);
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, [target]);

  // Position the bubble next to the highlight, kept inside the screen.
  useLayoutEffect(() => {
    const b = bubbleRef.current;
    if (!b) return;
    const p = { ...place(rect, b.offsetWidth, b.offsetHeight), width: b.offsetWidth };
    setPos((old) =>
      old && old.top === p.top && old.left === p.left && old.side === p.side && old.arrowX === p.arrowX && old.width === p.width
        ? old
        : p
    );
  }, [rect, index, viewportTick]);

  useEffect(() => {
    nextRef.current?.focus({ preventScroll: true });
  }, [index]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') end();
      else if (e.key === 'ArrowRight') next();
      else if (e.key === 'ArrowLeft') back();
      else return;
      e.preventDefault();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [end, next, back]);

  const spot = rect ?? { top: window.innerHeight / 2, left: window.innerWidth / 2, width: 0, height: 0 };

  return (
    <div className="fixed inset-0 z-[60]" role="dialog" aria-modal="true" aria-labelledby="tour-step-title">
      {/* Blocks clicks on the page underneath while the tour is open. */}
      <div className="absolute inset-0" />

      {/* The highlight: a clear hole whose huge shadow darkens everything else. */}
      <div
        className="tour-fade tour-spot pointer-events-none fixed rounded-xl"
        style={{
          top: spot.top,
          left: spot.left,
          width: spot.width,
          height: spot.height,
          boxShadow: '0 0 0 9999px rgba(8, 10, 20, 0.6)',
          outline: rect ? '2px solid rgb(59 140 255 / 0.9)' : 'none',
          outlineOffset: 0,
        }}
      />

      <div
        ref={bubbleRef}
        key={index}
        className="tour-pop fixed w-[min(340px,calc(100vw-24px))] rounded-2xl border border-line bg-surface-raised p-4 shadow-popover"
        style={{
          top: pos?.top ?? -9999,
          left: pos?.left ?? -9999,
          visibility: pos ? 'visible' : 'hidden',
        }}
      >
        {pos?.arrowX !== undefined && (pos.side === 'top' || pos.side === 'bottom') && (
          <span
            className="absolute h-3 w-3 rotate-45 border-line bg-surface-raised"
            style={{
              left: Math.min(Math.max(pos.arrowX - 6, 16), (pos.width ?? 340) - 28),
              ...(pos.side === 'bottom'
                ? { top: -7, borderLeftWidth: 1, borderTopWidth: 1 }
                : { bottom: -7, borderRightWidth: 1, borderBottomWidth: 1 }),
            }}
          />
        )}

        <div className="flex items-center justify-between">
          <span className="rounded-full bg-brand-50 px-2 py-0.5 text-[11px] font-semibold text-brand-600 dark:bg-brand-500/10 dark:text-brand-400">
            {index + 1} of {steps.length}
          </span>
          <button onClick={end} aria-label="Close tour" className="-mr-1.5 rounded-lg p-1.5 text-ink-faint hover:bg-surface hover:text-ink">
            <X size={16} />
          </button>
        </div>
        <h3 id="tour-step-title" className="mt-2 text-[15px] font-semibold text-ink">
          {step.title}
        </h3>
        <p className="mt-1 text-sm leading-relaxed text-ink-soft">{step.text}</p>

        <div className="mt-4 flex items-center justify-between gap-2">
          <span className="text-[11px] text-ink-faint">
            <span className="hidden sm:inline">Use ← → keys</span>
          </span>
          <div className="flex shrink-0 gap-2">
            <button
              onClick={back}
              disabled={index === 0}
              className="h-9 rounded-lg border border-line px-3 text-sm font-medium text-ink hover:bg-surface disabled:cursor-not-allowed disabled:opacity-40"
            >
              Back
            </button>
            <button
              ref={nextRef}
              onClick={next}
              className="h-9 rounded-lg bg-brand-500 px-4 text-sm font-semibold text-white shadow-sm shadow-brand-500/20 hover:bg-brand-600 focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-300"
            >
              {isLast ? 'Done' : 'Next'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
