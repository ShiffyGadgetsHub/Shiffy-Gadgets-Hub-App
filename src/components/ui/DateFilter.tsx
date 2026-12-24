import { useState } from 'react';
import { CalendarDays, X } from 'lucide-react';
import { todayKey } from '../../lib/activity';

/**
 * Pick one day to see only what happened that day. Empty means all dates.
 * Uses the phone's / browser's own date picker.
 */
export default function DateFilter({ value, onChange }: { value: string; onChange: (day: string) => void }) {
  const [focused, setFocused] = useState(false);
  const showPlaceholder = !value && !focused;

  return (
    <div className="flex items-center gap-1">
      <div className="relative">
        <CalendarDays size={15} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-ink-faint" />
        <input
          type="date"
          value={value}
          max={todayKey()}
          onChange={(e) => onChange(e.target.value)}
          onFocus={() => setFocused(true)}
          onBlur={() => setFocused(false)}
          aria-label="Filter by date"
          title="Show only what happened on this day"
          className={`h-10 w-[11.5rem] rounded-lg border bg-surface-soft py-2 pl-9 pr-2 text-sm font-medium outline-none focus:border-brand-400 dark:[color-scheme:dark] ${
            value ? 'border-brand-400 text-ink' : 'border-line'
          } ${showPlaceholder ? 'text-transparent' : 'text-ink'}`}
        />
        {showPlaceholder && (
          <span className="pointer-events-none absolute left-9 top-1/2 -translate-y-1/2 text-sm font-medium text-ink">All dates</span>
        )}
      </div>
      {value ? (
        <button
          type="button"
          onClick={() => onChange('')}
          aria-label="Clear date filter"
          className="flex h-10 w-9 items-center justify-center rounded-lg text-ink-faint hover:bg-surface-soft hover:text-ink"
        >
          <X size={15} />
        </button>
      ) : (
        <button
          type="button"
          onClick={() => onChange(todayKey())}
          className="h-10 rounded-lg px-2.5 text-xs font-semibold text-brand-500 hover:bg-surface-soft"
        >
          Today
        </button>
      )}
    </div>
  );
}
