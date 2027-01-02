import { dayLabel } from '../../lib/dayTable';

/** The pinned day header row, placed above the first row of each day. */
export default function DayHeaderRow({ day, count, colSpan, noun = 'item' }: { day: string; count: number; colSpan: number; noun?: string }) {
  return (
    <tr>
      <td colSpan={colSpan} className="sticky top-10 z-10 border-b border-l-4 border-line border-l-brand-500 bg-surface px-3 py-2">
        <span className="sticky left-3 text-xs font-semibold text-brand-600 dark:text-brand-400">
          {dayLabel(day)}
          <span className="ml-2 font-normal text-ink-faint">
            {count} {count === 1 ? noun : `${noun}s`}
          </span>
        </span>
      </td>
    </tr>
  );
}
