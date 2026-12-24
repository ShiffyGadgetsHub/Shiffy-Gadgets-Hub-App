import type { InventoryItem, Transaction } from '../types';

/**
 * Everything that happened to an item or a sale, with when it happened.
 * Used to sort lists newest-first and to filter them to one day.
 */
export interface ActivityEvent {
  date: string;
  label: string;
}

/** Events closer together than this count as one (e.g. a sale and its payment). */
const SAME_MOMENT_MS = 60_000;

function close(a: string, b: string) {
  return Math.abs(new Date(a).getTime() - new Date(b).getTime()) < SAME_MOMENT_MS;
}

export function transactionEvents(t: Transaction): ActivityEvent[] {
  const soldAtOnce = t.status === 'completed' && !!t.completedDate && close(t.completedDate, t.takenDate);
  const events: ActivityEvent[] = [{ date: t.takenDate, label: soldAtOnce ? 'Sold' : 'Taken out' }];
  for (const p of t.payments ?? []) {
    // A payment made while taking the item out is part of that, not separate.
    if (!close(p.date, t.takenDate)) events.push({ date: p.date, label: 'Payment' });
  }
  if (t.completedDate && !soldAtOnce) events.push({ date: t.completedDate, label: 'Sold' });
  if (t.returnedDate) events.push({ date: t.returnedDate, label: 'Returned' });
  return events;
}

export function itemEvents(item: InventoryItem, itemTransactions: Transaction[]): ActivityEvent[] {
  return [{ date: item.dateAdded, label: 'Added' }, ...itemTransactions.flatMap(transactionEvents)];
}

export function latestEvent(events: ActivityEvent[]): ActivityEvent {
  return events.reduce((a, b) => (b.date > a.date ? b : a));
}

/** Local calendar day of a timestamp, as YYYY-MM-DD (same format as <input type="date">). */
export function dayKey(iso: string): string {
  const d = new Date(iso);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

export function todayKey(): string {
  return dayKey(new Date().toISOString());
}

export function eventsOnDay(events: ActivityEvent[], day: string): ActivityEvent[] {
  return events.filter((e) => dayKey(e.date) === day).sort((a, b) => a.date.localeCompare(b.date));
}

/** "Thu, Dec 24, 2026" for a YYYY-MM-DD day. */
export function formatDay(day: string): string {
  const [y, m, d] = day.split('-').map(Number);
  return new Date(y, m - 1, d).toLocaleDateString(undefined, { weekday: 'short', year: 'numeric', month: 'short', day: 'numeric' });
}

export function formatTime(iso: string): string {
  return new Date(iso).toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' });
}

/** "Added 9:15 AM · Sold 2:40 PM" — what happened on the chosen day. */
export function describeDay(events: ActivityEvent[]): string {
  return events.map((e) => `${e.label} ${formatTime(e.date)}`).join(' · ');
}

/** Group transactions by item id once, so per-item lookups stay fast. */
export function transactionsByItem(transactions: Transaction[]): Map<string, Transaction[]> {
  const map = new Map<string, Transaction[]>();
  for (const t of transactions) {
    const list = map.get(t.itemId);
    if (list) list.push(t);
    else map.set(t.itemId, [t]);
  }
  return map;
}
