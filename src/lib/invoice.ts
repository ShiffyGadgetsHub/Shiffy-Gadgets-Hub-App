import type { Transaction } from '../types';

/**
 * A sale can hold several items on one invoice. Each item is still its own
 * Transaction; items sold together share an orderId (older sales have none,
 * so each is its own one-item invoice).
 */
export function invoiceKey(t: Transaction): string {
  return t.orderId ?? t.id;
}

const byName = new Intl.Collator(undefined, { numeric: true, sensitivity: 'base' });

/** Fixed line order for an invoice: by item name, then id. */
export function compareLines(a: Transaction, b: Transaction): number {
  return byName.compare(a.itemName, b.itemName) || a.id.localeCompare(b.id);
}

/** Every item on the same invoice as `t` (including `t`), in line order. */
export function getInvoiceLines(transactions: Transaction[], t: Transaction): Transaction[] {
  const key = invoiceKey(t);
  return transactions.filter((x) => invoiceKey(x) === key).sort(compareLines);
}

export interface Invoice {
  key: string;
  receiptNo: string;
  /** All items, returned ones included. */
  lines: Transaction[];
  /** Items not returned: these make up the bill. */
  active: Transaction[];
  /** Items still with the customer and not fully paid. */
  open: Transaction[];
  customerName: string;
  customerPhone?: string;
  staffName: string;
  takenDate: string;
  total: number;
  paid: number;
  balance: number;
  status: 'paid' | 'partial' | 'unpaid' | 'returned';
}

export function buildInvoice(lines: Transaction[]): Invoice {
  const sorted = [...lines].sort(compareLines);
  const first = sorted[0];
  const active = sorted.filter((t) => t.status !== 'returned');
  const open = sorted.filter((t) => t.status === 'with_customer');
  const total = active.reduce((s, t) => s + t.totalAmount, 0);
  const paid = active.reduce((s, t) => s + t.amountPaid, 0);
  const balance = open.reduce((s, t) => s + (t.totalAmount - t.amountPaid), 0);
  const status: Invoice['status'] =
    active.length === 0 ? 'returned' : open.length === 0 ? 'paid' : paid > 0 ? 'partial' : 'unpaid';
  return {
    key: invoiceKey(first),
    receiptNo: first.receiptNo,
    lines: sorted,
    active,
    open,
    customerName: first.customerName,
    customerPhone: first.customerPhone,
    staffName: first.staffName,
    takenDate: sorted.reduce((d, t) => (t.takenDate < d ? t.takenDate : d), first.takenDate),
    total,
    paid,
    balance,
    status,
  };
}

/** Group transactions into invoices (order of first appearance kept). */
export function groupInvoices(transactions: Transaction[]): Invoice[] {
  const groups = new Map<string, Transaction[]>();
  for (const t of transactions) {
    const k = invoiceKey(t);
    const g = groups.get(k);
    if (g) g.push(t);
    else groups.set(k, [t]);
  }
  return [...groups.values()].map(buildInvoice);
}

/**
 * Splits a payment across an invoice's unpaid items in proportion to what is
 * owed on each, so every item moves forward together and none is paid off
 * before the whole invoice is. Only a payment that clears the invoice pays
 * every item in full. Returns how much goes to each item (only > 0).
 */
export function allocatePayment(open: { id: string; balance: number }[], amount: number): Map<string, number> {
  const out = new Map<string, number>();
  const lines = open.filter((l) => l.balance > 0);
  const owed = lines.reduce((s, l) => s + l.balance, 0);
  if (amount <= 0 || owed <= 0) return out;
  if (amount >= owed) {
    for (const l of lines) out.set(l.id, l.balance);
    return out;
  }
  // Whole-unit shares first, then hand out what rounding left over, one
  // unit at a time, to items that still have room below their full price.
  const shares = lines.map((l) => Math.min(Math.floor((l.balance * amount) / owed), Math.max(l.balance - 1, 0)));
  let left = amount - shares.reduce((s, v) => s + v, 0);
  while (left > 0) {
    let gave = false;
    for (let i = 0; i < lines.length && left > 0; i++) {
      const room = lines[i].balance - shares[i] - 1;
      if (room <= 0) continue;
      const step = Math.min(left, room, 1);
      shares[i] += step;
      left -= step;
      gave = true;
    }
    if (!gave) break;
  }
  if (left > 0) {
    // Only possible with tiny balances: put the rest wherever it fits.
    for (let i = 0; i < lines.length && left > 0; i++) {
      const step = Math.min(left, lines[i].balance - shares[i]);
      shares[i] += step;
      left -= step;
    }
  }
  lines.forEach((l, i) => {
    if (shares[i] > 0) out.set(l.id, shares[i]);
  });
  return out;
}

/** Confirmation text for returning one item, noting money that will move to the other items. */
export function returnMessage(transactions: Transaction[], t: Transaction | null | undefined, symbol: string): string {
  if (!t) return '';
  const base = `Are you sure ${t.customerName} is returning "${t.itemName}"?`;
  if (t.amountPaid <= 0) return base;
  const others = getInvoiceLines(transactions, t).filter((x) => x.id !== t.id && x.status === 'with_customer');
  const owing = others.reduce((s, x) => s + (x.totalAmount - x.amountPaid), 0);
  const moved = Math.min(t.amountPaid, owing);
  if (moved <= 0) return base;
  return `${base} ${symbol}${moved.toLocaleString()} already paid for it will move to the other items on invoice ${t.receiptNo}.`;
}
