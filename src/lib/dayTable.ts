import { dayKey, formatDay, todayKey } from './activity';

/**
 * Shared pieces for tables split into days (Inventory, Transactions,
 * Outstanding): the table scrolls inside its own box so the column titles
 * and the current day's header stay pinned at the top while scrolling.
 */

/** The scrolling box around the table. */
export const DAY_TABLE_BOX = 'max-h-[calc(100vh-12rem)] min-h-[16rem] overflow-auto rounded-2xl';
/** The <table> itself (separate borders, so sticky cells keep their lines). */
export const DAY_TABLE = 'w-full border-separate border-spacing-0 text-left text-sm';
/** A pinned column title. */
export const DAY_TH = 'sticky top-0 z-20 h-10 whitespace-nowrap border-b-2 border-line bg-surface font-semibold';
/** The pinned Action column on the right (add the cell background per row). */
export const ACTION_STICKY = 'sticky right-0 shadow-[-6px_0_8px_-6px_rgba(0,0,0,0.15)]';

/** "Today · Sat, Jan 2, 2027", "Yesterday · …", or just the date. */
export function dayLabel(day: string): string {
  const y = new Date();
  y.setDate(y.getDate() - 1);
  const date = formatDay(day);
  if (day === todayKey()) return `Today · ${date}`;
  if (day === dayKey(y.toISOString())) return `Yesterday · ${date}`;
  return date;
}

/** For row `index` of `days` (each row's YYYY-MM-DD): is it the first of its day, and how many rows that day has. */
export function dayStart(days: string[], index: number): { isNew: boolean; count: number } {
  const isNew = index === 0 || days[index - 1] !== days[index];
  return { isNew, count: isNew ? days.filter((d) => d === days[index]).length : 0 };
}
