import { create } from 'zustand';
import { friendlyError, supabase } from '../lib/supabaseClient';
import { useToastStore } from './toastStore';
import { useNotificationStore } from './notificationStore';
import { useSettingsStore } from './settingsStore';
import { useAuthStore } from './authStore';
import { ordinal } from '../lib/ordinal';
import { allocatePayment, compareLines, getInvoiceLines } from '../lib/invoice';
import type { Condition, InventoryItem, ItemStatus, PaymentRecord, PaymentStatus, SimType, Transaction, TransactionStatus } from '../types';

/** Edit/delete are admin-only — also enforced by the database (migration 0018). */
function isAdmin() {
  const user = useAuthStore.getState().currentUser();
  return user?.role === 'admin' && user.active !== false;
}

// ─────────────────────────────────────────────────────────────────────────
// DB row <-> app type mapping (DB is snake_case, app types are camelCase)
// ─────────────────────────────────────────────────────────────────────────

interface ItemRow {
  id: string;
  name: string;
  category: string;
  brand: string;
  condition: Condition;
  sim_type: SimType | null;
  imei: string | null;
  serial_number: string;
  color: string;
  cost_price: number;
  selling_price: number;
  supplier: string;
  status: ItemStatus;
  notes: string | null;
  posted_by: string;
  date_added: string;
  edited_by: string | null;
  edited_date: string | null;
}

function mapItem(r: ItemRow): InventoryItem {
  return {
    id: r.id,
    name: r.name,
    category: r.category,
    brand: r.brand,
    condition: r.condition,
    simType: r.sim_type ?? undefined,
    imei: r.imei ?? undefined,
    serialNumber: r.serial_number,
    color: r.color,
    costPrice: Number(r.cost_price),
    sellingPrice: Number(r.selling_price),
    supplier: r.supplier,
    status: r.status,
    notes: r.notes ?? undefined,
    postedBy: r.posted_by,
    dateAdded: r.date_added,
    editedBy: r.edited_by ?? undefined,
    editedDate: r.edited_date ?? undefined,
  };
}

interface PaymentRow {
  id: string;
  transaction_id: string;
  amount: number;
  date: string;
  recorded_by: string;
}

function mapPayment(r: PaymentRow): PaymentRecord {
  return { id: r.id, amount: Number(r.amount), date: r.date, recordedBy: r.recorded_by };
}

interface TxnRow {
  id: string;
  item_id: string;
  item_name: string;
  item_category: string;
  item_brand: string;
  item_condition: Condition;
  item_sim_type: SimType | null;
  item_color: string;
  customer_name: string;
  customer_phone: string | null;
  total_amount: number;
  amount_paid: number;
  payment_status: PaymentStatus;
  status: TransactionStatus;
  taken_date: string;
  returned_date: string | null;
  completed_date: string | null;
  notes: string | null;
  staff_name: string;
  receipt_no: string;
  order_id?: string | null;
  payments?: PaymentRow[];
}

function mapTxn(r: TxnRow): Transaction {
  return {
    id: r.id,
    itemId: r.item_id,
    itemName: r.item_name,
    itemCategory: r.item_category,
    itemBrand: r.item_brand,
    itemCondition: r.item_condition,
    itemSimType: r.item_sim_type ?? undefined,
    itemColor: r.item_color,
    customerName: r.customer_name,
    customerPhone: r.customer_phone ?? undefined,
    totalAmount: Number(r.total_amount),
    amountPaid: Number(r.amount_paid),
    paymentStatus: r.payment_status,
    status: r.status,
    takenDate: r.taken_date,
    returnedDate: r.returned_date ?? undefined,
    completedDate: r.completed_date ?? undefined,
    payments: (r.payments ?? []).map(mapPayment).sort((a, b) => a.date.localeCompare(b.date)),
    notes: r.notes ?? undefined,
    staffName: r.staff_name,
    receiptNo: r.receipt_no,
    orderId: r.order_id ?? undefined,
  };
}

function fmtMoney(amount: number): string {
  const symbol = useSettingsStore.getState().settings.currencySymbol;
  return `${symbol}${amount.toLocaleString()}`;
}

function logActivity(subject: string, body: string, from: string) {
  useNotificationStore.getState().logActivity(subject, body, from);
}

function announceSale(itemName: string, customerName: string, transactions: Transaction[], count = 1) {
  const todayKey = new Date().toDateString();
  const salesToday = transactions.filter(
    (t) => t.status === 'completed' && t.completedDate && new Date(t.completedDate).toDateString() === todayKey
  ).length;
  useToastStore.getState().push({
    title: 'Sale completed 🎉',
    message:
      count > 1
        ? `${count} items sold to ${customerName} — ${salesToday} items sold today.`
        : `${itemName} sold to ${customerName} — the ${ordinal(salesToday)} sale today.`,
  });
}

/** "iPhone 15", or "iPhone 15, Galaxy S24 and 1 more" for several items. */
function itemList(names: string[]): string {
  if (names.length <= 2) return names.map((n) => `"${n}"`).join(' and ');
  return `"${names[0]}", "${names[1]}" and ${names.length - 2} more`;
}

/** Next free invoice number, from the highest one in use. */
function nextReceiptNo(transactions: Transaction[], bump = 0): string {
  const highest = transactions.reduce((max, t) => {
    const n = Number(/(\d+)$/.exec(t.receiptNo)?.[1] ?? 0);
    return n > max ? n : max;
  }, 0);
  return `RCT-${String(highest + 1 + bump).padStart(5, '0')}`;
}

function announceError(message: string) {
  useToastStore.getState().push({ title: 'Something went wrong', message: friendlyError(message), tone: 'warning' });
}

export interface AddStockLine {
  category: string;
  brand: string;
  name: string;
  condition: Condition;
  simType?: SimType;
  costPrice: number;
  sellingPrice: number;
  supplier: string;
  quantity: number;
  serials: string[];
  imeis: string[];
  colors: string[];
  notes?: string;
}

interface TakeOutInput {
  itemId: string;
  customerName: string;
  customerPhone?: string;
  totalAmount: number;
  amountPaid: number;
  staffName: string;
  notes?: string;
}

export interface SaleLine {
  itemId: string;
  /** Agreed price for this one item. */
  price: number;
}

export interface SellInput {
  lines: SaleLine[];
  customerName: string;
  customerPhone?: string;
  /** Paid now, for the whole invoice. */
  amountPaid: number;
  staffName: string;
  notes?: string;
}

interface LineUpdate {
  txn: Transaction;
  amountPaid: number;
  paymentStatus: PaymentStatus;
  fullyPaid: boolean;
}

function computePaymentStatus(totalAmount: number, amountPaid: number): PaymentStatus {
  if (amountPaid <= 0) return 'unpaid';
  if (amountPaid >= totalAmount) return 'paid';
  return 'partial';
}

/**
 * Keeps every signed-in client (admin and staff, on any device/tab) in
 * sync live — without this, a release/sale/return/payment made by one
 * person only shows up for everyone else after a manual page refresh.
 */
let inventoryRealtimeSubscribed = false;

function subscribeToInventoryRealtime(set: (fn: (state: InventoryState) => Partial<InventoryState>) => void) {
  if (inventoryRealtimeSubscribed) return;
  inventoryRealtimeSubscribed = true;

  supabase
    .channel('inventory_items_changes')
    .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'inventory_items' }, (payload) => {
      const row = mapItem(payload.new as ItemRow);
      set((state) => (state.items.some((i) => i.id === row.id) ? state : { items: [row, ...state.items] }));
    })
    .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'inventory_items' }, (payload) => {
      const row = mapItem(payload.new as ItemRow);
      set((state) => ({ items: state.items.map((i) => (i.id === row.id ? row : i)) }));
    })
    .on('postgres_changes', { event: 'DELETE', schema: 'public', table: 'inventory_items' }, (payload) => {
      const oldId = (payload.old as { id: string }).id;
      set((state) => ({ items: state.items.filter((i) => i.id !== oldId) }));
    })
    .subscribe();

  supabase
    .channel('transactions_changes')
    .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'transactions' }, (payload) => {
      const row = mapTxn(payload.new as TxnRow);
      set((state) => (state.transactions.some((t) => t.id === row.id) ? state : { transactions: [row, ...state.transactions] }));
    })
    .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'transactions' }, (payload) => {
      const row = mapTxn(payload.new as TxnRow);
      set((state) => ({
        transactions: state.transactions.map((t) => (t.id === row.id ? { ...row, payments: t.payments } : t)),
      }));
    })
    .subscribe();

  supabase
    .channel('payments_changes')
    .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'payments' }, (payload) => {
      const paymentRow = payload.new as PaymentRow;
      const payment = mapPayment(paymentRow);
      set((state) => ({
        transactions: state.transactions.map((t) =>
          t.id === paymentRow.transaction_id && !t.payments.some((p) => p.id === payment.id)
            ? { ...t, payments: [...t.payments, payment].sort((a, b) => a.date.localeCompare(b.date)) }
            : t
        ),
      }));
    })
    .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'payments' }, (payload) => {
      // A returned item's payment record moved to another item, or shrank.
      const paymentRow = payload.new as PaymentRow;
      const payment = mapPayment(paymentRow);
      set((state) => ({
        transactions: state.transactions.map((t) => {
          const without = t.payments.filter((p) => p.id !== payment.id);
          if (t.id === paymentRow.transaction_id) return { ...t, payments: [...without, payment].sort((a, b) => a.date.localeCompare(b.date)) };
          return without.length === t.payments.length ? t : { ...t, payments: without };
        }),
      }));
    })
    .subscribe();
}

type StoreSet = (partial: Partial<InventoryState>) => void;
type StoreGet = () => InventoryState;

/**
 * Records `amount` against an invoice's open items, shared across them in
 * proportion to what each still owes. Items are marked sold only when the
 * whole invoice is paid.
 * Returns the per-item changes, or null if nothing could be saved.
 */
async function applyPayment(open: Transaction[], amount: number, recordedBy: string, set: StoreSet, get: StoreGet): Promise<LineUpdate[] | null> {
  const lines = [...open].sort(compareLines);
  const alloc = allocatePayment(
    lines.map((t) => ({ id: t.id, balance: t.totalAmount - t.amountPaid })),
    amount
  );
  if (alloc.size === 0) return null;
  const now = new Date().toISOString();

  const { data: payData, error: payErr } = await supabase
    .from('payments')
    .insert([...alloc].map(([id, part]) => ({ transaction_id: id, amount: part, date: now, recorded_by: recordedBy })))
    .select();
  if (payErr || !payData) {
    announceError(payErr?.message ?? 'Could not record payment');
    return null;
  }

  const added = new Map<string, PaymentRecord[]>();
  for (const p of payData as PaymentRow[]) added.set(p.transaction_id, [...(added.get(p.transaction_id) ?? []), mapPayment(p)]);
  return saveLineTotals(lines, alloc, set, get, (t) => {
    const extra = (added.get(t.id) ?? []).filter((p) => !t.payments.some((x) => x.id === p.id));
    return extra.length ? [...t.payments, ...extra] : t.payments;
  });
}

/**
 * Adds `alloc` (money per item) to each item's amount paid. `lines` must be
 * ALL of the invoice's open items: nothing is marked sold until the whole
 * invoice is paid, and then every item on it completes together. `payments`
 * gives each changed item's new payment history for the local state.
 */
async function saveLineTotals(
  lines: Transaction[],
  alloc: Map<string, number>,
  set: StoreSet,
  get: StoreGet,
  payments: (t: Transaction) => PaymentRecord[]
): Promise<LineUpdate[]> {
  const now = new Date().toISOString();
  const newPaid = new Map(lines.map((t) => [t.id, t.amountPaid + (alloc.get(t.id) ?? 0)]));
  const invoiceDone = lines.length > 0 && lines.every((t) => (newPaid.get(t.id) ?? 0) >= t.totalAmount);
  const updates: LineUpdate[] = [];
  for (const t of lines) {
    const part = alloc.get(t.id) ?? 0;
    const finishing = invoiceDone && t.status === 'with_customer';
    if (!part && !finishing) continue;
    const amountPaid = newPaid.get(t.id) ?? t.amountPaid;
    const paymentStatus = computePaymentStatus(t.totalAmount, amountPaid);
    const fullyPaid = finishing;
    const { error } = await supabase
      .from('transactions')
      .update({
        amount_paid: amountPaid,
        payment_status: paymentStatus,
        status: fullyPaid ? 'completed' : t.status,
        completed_date: fullyPaid ? now : t.completedDate ?? null,
      })
      .eq('id', t.id);
    if (error) {
      announceError(error.message);
      continue;
    }
    updates.push({ txn: t, amountPaid, paymentStatus, fullyPaid });
  }

  const soldItemIds = updates.filter((u) => u.fullyPaid).map((u) => u.txn.itemId);
  if (soldItemIds.length) {
    const { error: itemErr } = await supabase.from('inventory_items').update({ status: 'sold' }).in('id', soldItemIds);
    if (itemErr) announceError(itemErr.message);
  }

  set({
    transactions: get().transactions.map((t) => {
      const u = updates.find((x) => x.txn.id === t.id);
      if (!u) return t;
      return {
        ...t,
        amountPaid: u.amountPaid,
        paymentStatus: u.paymentStatus,
        status: u.fullyPaid ? 'completed' : t.status,
        completedDate: u.fullyPaid ? now : t.completedDate,
        payments: payments(t),
      };
    }),
    items: soldItemIds.length ? get().items.map((i) => (soldItemIds.includes(i.id) ? { ...i, status: 'sold' } : i)) : get().items,
  });
  return updates;
}

/**
 * Returning an item from a multi-item invoice: moves up to `amount` of the
 * money paid for it to the invoice's other unpaid items by RE-POINTING its
 * existing payment records (newest first), splitting a record in two when
 * only part of it moves. Every item's payment history then still adds up
 * to what it shows as paid, with the real payment dates.
 * Returns how much was moved.
 */
async function movePaymentsToOthers(from: Transaction, others: Transaction[], amount: number, set: StoreSet, get: StoreGet): Promise<number> {
  const lines = [...others].sort(compareLines);
  const queue = [
    ...allocatePayment(
      lines.map((t) => ({ id: t.id, balance: t.totalAmount - t.amountPaid })),
      amount
    ),
  ].map(([id, need]) => ({ id, need }));

  // New payment history per item, built up as records move.
  const history = new Map<string, PaymentRecord[]>(get().transactions.map((t) => [t.id, [...t.payments]]));
  const moveTo = (id: string, p: PaymentRecord) => history.set(id, [...(history.get(id) ?? []), p].sort((a, b) => a.date.localeCompare(b.date)));
  const alloc = new Map<string, number>();
  let qi = 0;

  for (const row of [...from.payments].sort((a, b) => b.date.localeCompare(a.date))) {
    let remaining = row.amount;
    while (remaining > 0 && qi < queue.length) {
      const target = queue[qi];
      const part = Math.min(remaining, target.need);
      if (part === remaining) {
        // What is left of this record moves whole: re-point it.
        const { error } = await supabase.from('payments').update({ transaction_id: target.id, amount: part }).eq('id', row.id);
        if (error) {
          announceError(error.message);
          return [...alloc.values()].reduce((s, v) => s + v, 0);
        }
        history.set(from.id, (history.get(from.id) ?? []).filter((p) => p.id !== row.id));
        moveTo(target.id, { ...row, amount: part });
      } else {
        // Only part moves: the moved part becomes a new record with the same
        // date and person; the original keeps the rest.
        const { data, error } = await supabase
          .from('payments')
          .insert({ transaction_id: target.id, amount: part, date: row.date, recorded_by: row.recordedBy })
          .select()
          .single();
        if (error || !data) {
          announceError(error?.message ?? 'Could not move the payment');
          return [...alloc.values()].reduce((s, v) => s + v, 0);
        }
        const { error: cutErr } = await supabase.from('payments').update({ amount: remaining - part }).eq('id', row.id);
        if (cutErr) announceError(cutErr.message);
        history.set(from.id, (history.get(from.id) ?? []).map((p) => (p.id === row.id ? { ...p, amount: remaining - part } : p)));
        moveTo(target.id, mapPayment(data as PaymentRow));
      }
      remaining -= part;
      target.need -= part;
      alloc.set(target.id, (alloc.get(target.id) ?? 0) + part);
      if (target.need <= 0) qi++;
    }
    if (qi >= queue.length) break;
  }

  const moved = [...alloc.values()].reduce((s, v) => s + v, 0);
  if (moved <= 0) return 0;

  const fromPaid = from.amountPaid - moved;
  const { error: fromErr } = await supabase
    .from('transactions')
    .update({ amount_paid: fromPaid, payment_status: computePaymentStatus(from.totalAmount, fromPaid) })
    .eq('id', from.id);
  if (fromErr) announceError(fromErr.message);
  set({
    transactions: get().transactions.map((t) =>
      t.id === from.id ? { ...t, amountPaid: fromPaid, paymentStatus: computePaymentStatus(from.totalAmount, fromPaid), payments: history.get(from.id) ?? [] } : t
    ),
  });

  await saveLineTotals(lines, alloc, set, get, (t) => history.get(t.id) ?? t.payments);
  return moved;
}

interface InventoryState {
  items: InventoryItem[];
  transactions: Transaction[];
  loaded: boolean;

  loadAll: () => Promise<void>;
  /** Resolves true once the stock is saved. */
  addStock: (lines: AddStockLine[], postedBy: string) => Promise<boolean>;
  updateItem: (id: string, patch: Partial<InventoryItem>, editedBy: string) => Promise<void>;
  deleteItem: (id: string, deletedBy: string) => Promise<void>;

  takeOutItem: (input: TakeOutInput) => Promise<void>;
  /** Sell or release one or more items on one invoice. Resolves true when saved. */
  sellItems: (input: SellInput) => Promise<boolean>;
  /** A payment toward the whole invoice `transactionId` is on. */
  addPayment: (transactionId: string, amount: number, recordedBy: string) => Promise<void>;
  returnItem: (transactionId: string, returnedBy: string) => Promise<void>;
  /** Saves a customer's phone number on the given sale lines. */
  setCustomerPhone: (transactionIds: string[], phone: string) => Promise<boolean>;
}

/**
 * Supabase returns at most 1,000 rows per request. Fetch every page so a
 * store with more than 1,000 units or sales still sees all of them.
 */
async function fetchAllPages<T>(
  table: 'inventory_items' | 'transactions',
  select: string,
  orderBy: string
): Promise<{ data: T[] | null; error: { message: string } | null }> {
  const PAGE = 1000;
  const rows: T[] = [];
  for (let from = 0; ; from += PAGE) {
    const { data, error } = await supabase
      .from(table)
      .select(select)
      .order(orderBy, { ascending: false })
      .order('id', { ascending: true })
      .range(from, from + PAGE - 1);
    if (error) return { data: null, error };
    rows.push(...(data as unknown as T[]));
    if (data.length < PAGE) return { data: rows, error: null };
  }
}

export const useInventoryStore = create<InventoryState>()((set, get) => ({
  items: [],
  transactions: [],
  loaded: false,

  loadAll: async () => {
    const [itemsRes, txnsRes] = await Promise.all([
      fetchAllPages<ItemRow>('inventory_items', '*', 'date_added'),
      fetchAllPages<TxnRow>('transactions', '*, payments(*)', 'taken_date'),
    ]);
    if (itemsRes.error) {
      announceError(itemsRes.error.message);
      return;
    }
    if (txnsRes.error) {
      announceError(txnsRes.error.message);
      return;
    }
    set({
      items: itemsRes.data!.map(mapItem),
      transactions: txnsRes.data!.map(mapTxn),
      loaded: true,
    });
    subscribeToInventoryRealtime(set);
  },

  addStock: async (lines, postedBy) => {
    const now = new Date().toISOString();
    const rows: Array<Omit<ItemRow, 'id'>> = [];
    for (const line of lines) {
      const count = Math.max(1, line.quantity);
      for (let i = 0; i < count; i++) {
        rows.push({
          name: line.name.trim(),
          category: line.category,
          brand: line.brand.trim(),
          condition: line.condition,
          sim_type: line.simType ?? null,
          serial_number: (line.serials[i] ?? '').trim().toUpperCase(),
          imei: line.imeis[i]?.trim().toUpperCase() || null,
          color: line.colors[i] ?? '',
          cost_price: line.costPrice,
          selling_price: line.sellingPrice,
          supplier: line.supplier.trim(),
          status: 'in_stock',
          notes: line.notes?.trim() || null,
          posted_by: postedBy,
          date_added: now,
          edited_by: null,
          edited_date: null,
        });
      }
    }

    const { data, error } = await supabase.from('inventory_items').insert(rows).select();
    if (error || !data) {
      // 23505 = the database's no-duplicate rule (another device may have
      // just added the same unit).
      announceError(
        error?.code === '23505'
          ? 'Not added: a serial number or IMEI on this form is already in inventory. Nothing was saved, so check the codes and try again.'
          : error?.message ?? 'Could not add stock'
      );
      return false;
    }

    const newItems = (data as ItemRow[]).map(mapItem);
    set({ items: [...newItems, ...get().items] });

    const names = Array.from(new Set(newItems.map((i) => i.name)));
    logActivity(
      'Stock added',
      `${postedBy} added ${newItems.length} unit${newItems.length === 1 ? '' : 's'} of ${names.join(', ')}.`,
      postedBy
    );
    return true;
  },

  updateItem: async (id, patch, editedBy) => {
    if (!isAdmin()) {
      announceError('Only an admin can edit items.');
      return;
    }
    const item = get().items.find((i) => i.id === id);
    const editedDate = new Date().toISOString();

    const dbPatch: Record<string, unknown> = { edited_by: editedBy, edited_date: editedDate };
    if (patch.name !== undefined) dbPatch.name = patch.name;
    if (patch.category !== undefined) dbPatch.category = patch.category;
    if (patch.brand !== undefined) dbPatch.brand = patch.brand;
    if (patch.condition !== undefined) dbPatch.condition = patch.condition;
    if (patch.simType !== undefined) dbPatch.sim_type = patch.simType || null;
    if (patch.imei !== undefined) dbPatch.imei = patch.imei || null;
    if (patch.serialNumber !== undefined) dbPatch.serial_number = patch.serialNumber;
    if (patch.color !== undefined) dbPatch.color = patch.color;
    if (patch.costPrice !== undefined) dbPatch.cost_price = patch.costPrice;
    if (patch.sellingPrice !== undefined) dbPatch.selling_price = patch.sellingPrice;
    if (patch.supplier !== undefined) dbPatch.supplier = patch.supplier;
    if (patch.status !== undefined) dbPatch.status = patch.status;
    if (patch.notes !== undefined) dbPatch.notes = patch.notes || null;

    const { error } = await supabase.from('inventory_items').update(dbPatch).eq('id', id);
    if (error) {
      announceError(error.message);
      return;
    }

    set({
      items: get().items.map((i) => (i.id === id ? { ...i, ...patch, editedBy, editedDate } : i)),
    });
    if (item) logActivity('Item edited', `${editedBy} edited "${item.name}"${item.serialNumber ? ` (S/N ${item.serialNumber})` : ''}.`, editedBy);
  },

  deleteItem: async (id, deletedBy) => {
    if (!isAdmin()) {
      announceError('Only an admin can delete items.');
      return;
    }
    const item = get().items.find((i) => i.id === id);
    if (item?.status === 'out') {
      announceError(`"${item.name}" is currently with a customer — return it or complete the sale before deleting it.`);
      return;
    }
    if (item?.status === 'sold') {
      announceError(`"${item.name}" has been sold and is kept for your sales records — it can't be deleted.`);
      return;
    }
    const { error } = await supabase.from('inventory_items').delete().eq('id', id);
    if (error) {
      announceError(error.message);
      return;
    }
    set({ items: get().items.filter((i) => i.id !== id) });
    if (item) logActivity('Item deleted', `${deletedBy} deleted "${item.name}"${item.serialNumber ? ` (S/N ${item.serialNumber})` : ''} from inventory.`, deletedBy);
  },

  takeOutItem: async ({ itemId, customerName, customerPhone, totalAmount, amountPaid, staffName, notes }) => {
    await get().sellItems({ lines: [{ itemId, price: totalAmount }], customerName, customerPhone, amountPaid, staffName, notes });
  },

  sellItems: async ({ lines, customerName, customerPhone, amountPaid, staffName, notes }) => {
    const chosen = lines
      .map((l) => ({ line: l, item: get().items.find((i) => i.id === l.itemId) }))
      .filter((x): x is { line: SaleLine; item: InventoryItem } => !!x.item);
    if (chosen.length === 0 || chosen.length !== lines.length) {
      announceError('One of the items could not be found. Refresh and try again.');
      return false;
    }
    const taken = chosen.find((x) => x.item.status !== 'in_stock');
    if (taken) {
      announceError(`"${taken.item.name}" is no longer in stock — remove it from the sale and try again.`);
      return false;
    }

    // Same line order as the invoice shows; the payment is shared across all items.
    chosen.sort((a, b) => a.item.name.localeCompare(b.item.name, undefined, { numeric: true }) || a.item.id.localeCompare(b.item.id));
    const alloc = allocatePayment(
      chosen.map((x) => ({ id: x.item.id, balance: x.line.price })),
      amountPaid
    );

    const now = new Date().toISOString();
    const orderId = crypto.randomUUID();
    // Items on one invoice are only sold once the WHOLE invoice is paid.
    const invoicePaid = amountPaid >= chosen.reduce((sum, x) => sum + x.line.price, 0);
    const buildRows = (receiptNo: string) =>
      chosen.map(({ line, item }) => {
        const paid = alloc.get(item.id) ?? 0;
        const paymentStatus = computePaymentStatus(line.price, paid);
        const fullyPaid = invoicePaid;
        return {
          item_id: item.id,
          item_name: item.name,
          item_category: item.category,
          item_brand: item.brand,
          item_condition: item.condition,
          item_sim_type: item.simType ?? null,
          item_color: item.color,
          customer_name: customerName.trim(),
          customer_phone: customerPhone?.trim() || null,
          total_amount: line.price,
          amount_paid: paid,
          payment_status: paymentStatus,
          status: fullyPaid ? 'completed' : 'with_customer',
          taken_date: now,
          completed_date: fullyPaid ? now : null,
          notes: notes?.trim() || null,
          staff_name: staffName,
          receipt_no: receiptNo,
          order_id: orderId,
        };
      });

    // Another device may take the same invoice number at the same moment:
    // the database refuses it (23505), so try the next number.
    let txnRows: TxnRow[] | null = null;
    let lastError = '';
    for (let attempt = 0; attempt < 4 && !txnRows; attempt++) {
      const { data, error } = await supabase.from('transactions').insert(buildRows(nextReceiptNo(get().transactions, attempt))).select();
      if (!error && data) txnRows = data as TxnRow[];
      else {
        lastError = error?.message ?? 'Could not record the sale';
        if (error?.code !== '23505') break;
      }
    }
    if (!txnRows) {
      announceError(lastError);
      return false;
    }

    const paymentRows = txnRows
      .filter((r) => Number(r.amount_paid) > 0)
      .map((r) => ({ transaction_id: r.id, amount: Number(r.amount_paid), date: now, recorded_by: staffName }));
    const paymentsByTxn = new Map<string, PaymentRecord[]>();
    if (paymentRows.length) {
      const { data: payData, error: payErr } = await supabase.from('payments').insert(paymentRows).select();
      if (payErr) announceError(payErr.message);
      for (const p of (payData ?? []) as PaymentRow[]) paymentsByTxn.set(p.transaction_id, [mapPayment(p)]);
    }

    const soldIds = txnRows.filter((r) => r.status === 'completed').map((r) => r.item_id);
    const outIds = txnRows.filter((r) => r.status !== 'completed').map((r) => r.item_id);
    for (const [ids, status] of [
      [soldIds, 'sold'],
      [outIds, 'out'],
    ] as const) {
      if (!ids.length) continue;
      const { error: itemErr } = await supabase.from('inventory_items').update({ status }).in('id', ids);
      if (itemErr) announceError(itemErr.message);
    }

    const newTxns = txnRows.map((r) => ({ ...mapTxn(r), payments: paymentsByTxn.get(r.id) ?? [] }));
    set({
      items: get().items.map((i) =>
        soldIds.includes(i.id) ? { ...i, status: 'sold' as const } : outIds.includes(i.id) ? { ...i, status: 'out' as const } : i
      ),
      transactions: [...newTxns, ...get().transactions.filter((t) => !newTxns.some((n) => n.id === t.id))],
    });

    const total = chosen.reduce((sum, x) => sum + x.line.price, 0);
    const owing = total - Math.min(amountPaid, total);
    const names = chosen.map((x) => x.item.name);
    const customer = customerName.trim();
    const receiptNo = newTxns[0].receiptNo;
    logActivity(
      owing <= 0 ? 'Sale recorded' : 'Item released',
      `${staffName} ${owing <= 0 ? 'sold' : 'released'} ${itemList(names)} to ${customer} on invoice ${receiptNo}${
        owing <= 0 ? ' (paid in full).' : ` — ${fmtMoney(owing)} still owing.`
      }`,
      staffName
    );
    if (soldIds.length) announceSale(names[0], customer, get().transactions, soldIds.length);
    return true;
  },

  addPayment: async (transactionId, amount, recordedBy) => {
    const txn = get().transactions.find((t) => t.id === transactionId);
    if (!txn || amount <= 0) return;
    const open = getInvoiceLines(get().transactions, txn).filter((t) => t.status === 'with_customer');
    if (open.length === 0) return;

    const balance = open.reduce((sum, t) => sum + (t.totalAmount - t.amountPaid), 0);
    const pay = Math.min(amount, balance);
    const updates = await applyPayment(open, pay, recordedBy, set, get);
    if (!updates) return;

    const newlySold = updates.filter((u) => u.fullyPaid);
    const left = balance - pay;
    const lineLabel = open.length > 1 ? `invoice ${txn.receiptNo}` : `"${txn.itemName}"`;
    logActivity(
      'Payment recorded',
      `${recordedBy} recorded ${fmtMoney(pay)} from ${txn.customerName} for ${lineLabel}${
        left <= 0 ? ' — balance now fully paid.' : ` — ${fmtMoney(left)} still owing.`
      }`,
      recordedBy
    );
    if (newlySold.length) announceSale(newlySold[0].txn.itemName, txn.customerName, get().transactions, newlySold.length);
  },

  setCustomerPhone: async (transactionIds, phone) => {
    const value = phone.trim();
    if (!value || transactionIds.length === 0) return false;
    const { error } = await supabase.from('transactions').update({ customer_phone: value }).in('id', transactionIds);
    if (error) {
      announceError(error.message);
      return false;
    }
    set({ transactions: get().transactions.map((t) => (transactionIds.includes(t.id) ? { ...t, customerPhone: value } : t)) });
    return true;
  },

  returnItem: async (transactionId, returnedBy) => {
    const txn = get().transactions.find((t) => t.id === transactionId);
    if (!txn || txn.status !== 'with_customer') return;
    const now = new Date().toISOString();

    const { error: txnErr } = await supabase
      .from('transactions')
      .update({ status: 'returned', returned_date: now })
      .eq('id', transactionId);
    if (txnErr) {
      announceError(txnErr.message);
      return;
    }
    const { error: itemErr } = await supabase.from('inventory_items').update({ status: 'in_stock' }).eq('id', txn.itemId);
    if (itemErr) {
      announceError(itemErr.message);
      return;
    }

    set({
      transactions: get().transactions.map((t) => (t.id === transactionId ? { ...t, status: 'returned', returnedDate: now } : t)),
      items: get().items.map((i) => (i.id === txn.itemId ? { ...i, status: 'in_stock' } : i)),
    });

    // On a multi-item invoice, money already paid toward the returned item
    // moves to the invoice's other unpaid items instead of being lost.
    let moved = 0;
    if (txn.amountPaid > 0) {
      const others = getInvoiceLines(get().transactions, txn).filter((t) => t.id !== txn.id && t.status === 'with_customer');
      const othersBalance = others.reduce((sum, t) => sum + (t.totalAmount - t.amountPaid), 0);
      const toMove = Math.min(txn.amountPaid, othersBalance);
      if (toMove > 0) {
        const fresh = get().transactions.find((t) => t.id === txn.id) ?? txn;
        moved = await movePaymentsToOthers(fresh, others, toMove, set, get);
      }
    }
    // With the returned item gone, the rest of the invoice may now be fully
    // paid: complete those items (does nothing if money is still owed).
    const stillOpen = getInvoiceLines(get().transactions, txn).filter((t) => t.id !== txn.id && t.status === 'with_customer');
    if (stillOpen.length) {
      const finished = await saveLineTotals(stillOpen, new Map(), set, get, (t) => t.payments);
      if (finished.length) announceSale(finished[0].txn.itemName, txn.customerName, get().transactions, finished.length);
    }

    logActivity(
      'Item returned',
      `${returnedBy} marked "${txn.itemName}" as returned by ${txn.customerName}${
        moved > 0 ? ` — ${fmtMoney(moved)} already paid for it was moved to the other items on invoice ${txn.receiptNo}.` : '.'
      }`,
      returnedBy
    );
  },
}));
