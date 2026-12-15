import { create } from 'zustand';

/** Once set, the welcome popup never shows again on this browser. */
const SEEN_KEY = 'shiffy-tour-seen';

type Phase = 'idle' | 'welcome' | 'tour';

interface TourState {
  phase: Phase;
  index: number;
  /** Show the welcome popup, but only if this browser hasn't seen it before. */
  offerWelcome: () => void;
  /** Start (or restart) the step-by-step tour from the first step. */
  start: () => void;
  go: (index: number) => void;
  /** Skip, close or finish — all remember that the tour has been seen. */
  end: () => void;
}

export function hasSeenTour(): boolean {
  try {
    return localStorage.getItem(SEEN_KEY) === '1';
  } catch {
    return false;
  }
}

function markSeen() {
  try {
    localStorage.setItem(SEEN_KEY, '1');
  } catch {
    /* private mode etc. — the tour may show again, which is harmless */
  }
}

export const useTourStore = create<TourState>()((set, get) => ({
  phase: 'idle',
  index: 0,
  offerWelcome: () => {
    if (get().phase === 'idle' && !hasSeenTour()) set({ phase: 'welcome' });
  },
  start: () => set({ phase: 'tour', index: 0 }),
  go: (index) => set({ index }),
  end: () => {
    markSeen();
    set({ phase: 'idle', index: 0 });
  },
}));
