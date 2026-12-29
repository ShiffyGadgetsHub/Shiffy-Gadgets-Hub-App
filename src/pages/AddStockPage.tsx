import { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowLeft, Plus, CloudCheck, RotateCcw } from 'lucide-react';
import StockLineCard, { type DraftLine } from '../components/inventory/StockLineCard';
import PageHeader from '../components/ui/PageHeader';
import Button from '../components/ui/Button';
import { useInventoryStore } from '../store/inventoryStore';
import { useAuthStore } from '../store/authStore';
import { generateId } from '../lib/id';
import { parseNumberInput } from '../lib/format';
import { useBasePath } from '../lib/useBasePath';
import ConfirmDialog from '../components/ui/ConfirmDialog';
import type { InventoryItem, Transaction } from '../types';
import Modal from '../components/ui/Modal';
import { formatDate } from '../lib/format';
import { useNotificationStore } from '../store/notificationStore';

function emptyLine(): DraftLine {
  return {
    key: generateId('line'),
    category: '',
    brand: '',
    name: '',
    condition: 'New',
    simType: undefined,
    quantity: 1,
    serials: [''],
    imeis: [''],
    colors: [''],
    costPrice: '',
    sellingPrice: '',
    supplier: '',
    notes: '',
  };
}

// ── Autosave ──────────────────────────────────────────────────────────────
// The draft is kept in this browser (per signed-in user) on every change, so
// closing the tab, the browser or the phone app doesn't lose what was typed.
// It's cleared once the stock is saved, or when the user discards it.

const DRAFT_PREFIX = 'shiffy-add-stock-draft:';

function hasContent(line: DraftLine) {
  return Boolean(
    line.category || line.brand || line.name || line.supplier.trim() || line.costPrice || line.sellingPrice ||
      line.notes.trim() || line.quantity > 1 ||
      line.serials.some((s) => s.trim()) || line.imeis.some((s) => s.trim()) || line.colors.some((c) => c)
  );
}

function loadDraft(key: string): { lines: DraftLine[]; savedAt: number } | null {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return null;
    const d = JSON.parse(raw);
    if (!Array.isArray(d?.lines) || d.lines.length === 0) return null;
    return { lines: d.lines.map((l: DraftLine) => ({ ...emptyLine(), ...l })), savedAt: Number(d.savedAt) || Date.now() };
  } catch {
    return null;
  }
}

function saveDraft(key: string, lines: DraftLine[]) {
  try {
    if (lines.some(hasContent)) localStorage.setItem(key, JSON.stringify({ lines, savedAt: Date.now() }));
    else localStorage.removeItem(key);
  } catch {
    /* storage full or unavailable — nothing more we can do */
  }
}

function clearDraft(key: string) {
  try {
    localStorage.removeItem(key);
  } catch {
    /* ignore */
  }
}

/** Each unit must have a serial number, an IMEI, or both. */
function unitHasCode(line: DraftLine, i: number) {
  return Boolean((line.serials[i] ?? '').trim() || (line.imeis[i] ?? '').trim());
}

/** Phones default to eSIM, which is what the SIM toggle shows until changed. */
function simTypeFor(line: DraftLine) {
  return line.category === 'Phones' ? line.simType ?? 'eSIM' : undefined;
}

/** Exactly what's still missing on a line, in the order the fields appear. */
function missingFor(line: DraftLine): string[] {
  const missing: string[] = [];
  if (!line.category) missing.push('Category');
  if (!line.brand) missing.push('Brand');
  if (!line.name) missing.push('Item name');
  if (!(parseNumberInput(line.costPrice) > 0)) missing.push('Cost price');
  if (!line.supplier.trim()) missing.push('Supplier');
  const many = line.quantity > 1;
  for (let i = 0; i < line.quantity; i++) {
    const unit = many ? ` for unit #${i + 1}` : '';
    if (!unitHasCode(line, i)) missing.push(`Serial number or IMEI${unit}`);
    if (!(line.colors[i] ?? '').trim()) missing.push(`Color${unit}`);
  }
  return missing;
}

type CodeKind = 'serial' | 'imei';
/** "<line key>:<unit>:<serial|imei>" -> why that code can't be added. */
type DuplicateMap = Map<string, string>;
const dupKey = (lineKey: string, unit: number, kind: CodeKind) => `${lineKey}:${unit}:${kind}`;
const normCode = (code: string | undefined) => (code ?? '').trim().toUpperCase();

/**
 * Serial numbers and IMEIs must be unique among units still in the store
 * (in stock or out). A sold unit doesn't count, so a phone that was sold and
 * bought back can be stocked again. A code is checked against both the
 * serial and IMEI of existing items, in case it was scanned into the wrong box,
 * and against every other unit on this form.
 */
function findDuplicates(lines: DraftLine[], items: InventoryItem[]): DuplicateMap {
  const existing = new Map<string, InventoryItem>();
  for (const item of items) {
    if (item.status === 'sold') continue;
    for (const code of [normCode(item.serialNumber), normCode(item.imei)]) {
      if (code && !existing.has(code)) existing.set(code, item);
    }
  }
  const result: DuplicateMap = new Map();
  const seenOnForm = new Map<string, string>();
  lines.forEach((line, li) => {
    for (let i = 0; i < line.quantity; i++) {
      for (const kind of ['serial', 'imei'] as const) {
        const code = normCode(kind === 'serial' ? line.serials[i] : line.imeis[i]);
        if (!code) continue;
        const where = `${lines.length > 1 ? `line ${li + 1}, ` : ''}unit #${i + 1}`;
        const found = existing.get(code);
        if (found) {
          const status = found.status === 'out' ? 'out with a customer' : 'in stock';
          result.set(dupKey(line.key, i, kind), `${code} is already in inventory: ${found.name} (${status})`);
        } else if (seenOnForm.has(code)) {
          result.set(dupKey(line.key, i, kind), `${code} is entered twice (also on ${seenOnForm.get(code)})`);
        } else {
          seenOnForm.set(code, where);
        }
      }
    }
  });
  return result;
}

/** "<line key>:<unit>" -> who this unit's serial/IMEI was sold to before. */
type SoldBeforeMap = Map<string, string>;
const unitKey = (lineKey: string, unit: number) => `${lineKey}:${unit}`;

/**
 * Units whose serial number or IMEI matches a unit that was already SOLD.
 * Adding them is allowed (a phone can be bought back), but staff are warned,
 * in case it's a typo or the sale should have been a return instead.
 */
function findSoldBefore(lines: DraftLine[], items: InventoryItem[], transactions: Transaction[], duplicates: DuplicateMap): SoldBeforeMap {
  const soldByCode = new Map<string, InventoryItem>();
  for (const item of items) {
    if (item.status !== 'sold') continue;
    for (const code of [normCode(item.serialNumber), normCode(item.imei)]) {
      if (!code) continue;
      const prev = soldByCode.get(code);
      if (!prev || item.dateAdded > prev.dateAdded) soldByCode.set(code, item);
    }
  }
  const result: SoldBeforeMap = new Map();
  if (soldByCode.size === 0) return result;
  lines.forEach((line, li) => {
    for (let i = 0; i < line.quantity; i++) {
      if (duplicates.has(dupKey(line.key, i, 'serial')) || duplicates.has(dupKey(line.key, i, 'imei'))) continue;
      const code = [normCode(line.serials[i]), normCode(line.imeis[i])].find((c) => c && soldByCode.has(c));
      if (!code) continue;
      const item = soldByCode.get(code)!;
      const sale = transactions
        .filter((t) => t.itemId === item.id && t.status === 'completed')
        .sort((a, b) => (b.completedDate ?? b.takenDate).localeCompare(a.completedDate ?? a.takenDate))[0];
      const where = lines.length > 1 || line.quantity > 1 ? `${lines.length > 1 ? `Line ${li + 1}, unit` : 'Unit'} #${i + 1}: ` : '';
      const soldText = sale
        ? `sold to ${sale.customerName} on ${formatDate(sale.completedDate ?? sale.takenDate)}${sale.receiptNo ? ` (${sale.receiptNo})` : ''}`
        : 'listed in sold items';
      result.set(unitKey(line.key, i), `${where}${code} was sold before: ${item.name}, ${soldText}.`);
    }
  });
  return result;
}

export default function AddStockPage() {
  const navigate = useNavigate();
  const base = useBasePath();
  const addStock = useInventoryStore((s) => s.addStock);
  const items = useInventoryStore((s) => s.items);
  const transactions = useInventoryStore((s) => s.transactions);
  const logActivity = useNotificationStore((s) => s.logActivity);
  const [confirmSoldBefore, setConfirmSoldBefore] = useState(false);
  const user = useAuthStore((s) => s.currentUser());
  const draftKey = DRAFT_PREFIX + (user?.id ?? 'anon');
  const [restored] = useState(() => loadDraft(draftKey));
  const [lines, setLines] = useState<DraftLine[]>(() => restored?.lines ?? [emptyLine()]);
  const [showRestored, setShowRestored] = useState(Boolean(restored));
  const [savedAt, setSavedAt] = useState<number | null>(restored?.savedAt ?? null);
  const [attempted, setAttempted] = useState(false);
  const [saving, setSaving] = useState(false);
  const [confirmDiscard, setConfirmDiscard] = useState<null | 'cancel' | 'restart'>(null);
  const skipSave = useRef(false);

  // Save shortly after each change, and immediately if the tab is closed or hidden.
  const latest = useRef(lines);
  useEffect(() => {
    latest.current = lines;
  }, [lines]);
  useEffect(() => {
    if (skipSave.current) return;
    const t = window.setTimeout(() => {
      saveDraft(draftKey, lines);
      setSavedAt(lines.some(hasContent) ? Date.now() : null);
    }, 400);
    return () => window.clearTimeout(t);
  }, [lines, draftKey]);
  useEffect(() => {
    const flush = () => {
      if (!skipSave.current) saveDraft(draftKey, latest.current);
    };
    const onVisibility = () => document.visibilityState === 'hidden' && flush();
    window.addEventListener('pagehide', flush);
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      flush(); // leaving the page inside the app
      window.removeEventListener('pagehide', flush);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [draftKey]);

  const missingByLine = lines.map(missingFor);
  const duplicates = useMemo(() => findDuplicates(lines, items), [lines, items]);
  const allValid = missingByLine.every((m) => m.length === 0) && duplicates.size === 0;
  const soldBefore = useMemo(() => findSoldBefore(lines, items, transactions, duplicates), [lines, items, transactions, duplicates]);
  const dirty = lines.some(hasContent);

  function discardAndLeave() {
    skipSave.current = true;
    clearDraft(draftKey);
    navigate(-1);
  }

  function startOver() {
    clearDraft(draftKey);
    setLines([emptyLine()]);
    setShowRestored(false);
    setSavedAt(null);
    setAttempted(false);
  }

  async function submit(soldBeforeConfirmed = false) {
    setAttempted(true);
    if (!allValid) {
      // Bring the "please fill in" list into view (it can be off-screen on phones).
      window.setTimeout(() => document.getElementById('add-stock-missing')?.scrollIntoView({ behavior: 'smooth', block: 'center' }), 0);
      return;
    }
    if (saving) return;
    if (soldBefore.size > 0 && !soldBeforeConfirmed) {
      setConfirmSoldBefore(true);
      return;
    }
    const restocked = [...soldBefore.values()];
    setSaving(true);
    const ok = await addStock(
      lines.map((l) => ({
        category: l.category,
        brand: l.brand,
        name: l.name,
        condition: l.condition,
        simType: simTypeFor(l),
        costPrice: parseNumberInput(l.costPrice),
        sellingPrice: parseNumberInput(l.sellingPrice),
        supplier: l.supplier,
        quantity: l.quantity,
        serials: l.serials,
        imeis: l.imeis,
        colors: l.colors,
        notes: l.notes,
      })),
      user?.name ?? 'Staff'
    );
    setSaving(false);
    // On failure the error is shown and the draft is kept, so nothing is lost.
    if (!ok) return;
    if (restocked.length) {
      const staff = user?.name ?? 'Staff';
      logActivity(
        'Sold item added back',
        `${staff} added ${restocked.length === 1 ? 'a unit' : `${restocked.length} units`} back to stock that ${restocked.length === 1 ? 'was' : 'were'} sold before — ${restocked.join(' ')}`,
        staff
      );
    }
    skipSave.current = true;
    clearDraft(draftKey);
    navigate(`${base}/inventory`);
  }

  return (
    <div className="space-y-5">
      <PageHeader
        title="Add Stock"
        subtitle="Add one or several items to your inventory at once."
        actions={
          <Button variant="outline" icon={<ArrowLeft size={15} />} onClick={() => navigate(-1)}>
            Back
          </Button>
        }
      />

      {showRestored && (
        <div className="flex flex-wrap items-center gap-3 rounded-2xl border border-brand-200 bg-brand-50 px-4 py-3 text-sm dark:border-brand-500/30 dark:bg-brand-500/10">
          <RotateCcw size={16} className="shrink-0 text-brand-600 dark:text-brand-400" />
          <p className="min-w-0 flex-1 text-ink">
            <span className="font-semibold">Welcome back. Your unsaved stock was restored</span>
            <span className="text-ink-soft"> (last saved {restored ? new Date(restored.savedAt).toLocaleString() : ''}).</span>
          </p>
          <button onClick={() => setConfirmDiscard('restart')} className="font-medium text-rose-600 hover:underline">
            Start over
          </button>
          <button onClick={() => setShowRestored(false)} className="font-medium text-brand-600 hover:underline dark:text-brand-400">
            Keep going
          </button>
        </div>
      )}

      <div className="space-y-5">
        {lines.map((line, i) => (
          <StockLineCard
            key={line.key}
            line={line}
            index={i}
            canRemove={lines.length > 1}
            showErrors={attempted}
            duplicateFor={(unit, kind) => duplicates.get(dupKey(line.key, unit, kind)) ?? null}
            soldBeforeFor={(unit) => soldBefore.get(unitKey(line.key, unit)) ?? null}
            onChange={(next) => setLines((ls) => ls.map((l) => (l.key === next.key ? next : l)))}
            onRemove={() => setLines((ls) => ls.filter((l) => l.key !== line.key))}
          />
        ))}

        <button
          type="button"
          onClick={() => setLines((ls) => [...ls, emptyLine()])}
          className="flex w-full items-center justify-center gap-2 rounded-2xl border-2 border-dashed border-line py-4 text-sm font-medium text-ink-soft transition-colors hover:border-brand-300 hover:text-brand-500"
        >
          <Plus size={16} /> Add New Item Line
        </button>

        {attempted && !allValid && (
          <div id="add-stock-missing" role="alert" className="rounded-lg bg-rose-50 px-4 py-3 text-sm text-rose-700 dark:bg-rose-500/10 dark:text-rose-300">
            {missingByLine.some((m) => m.length > 0) && (
              <>
                <p className="font-semibold">Not added yet. Please fill in:</p>
                <ul className="mt-1.5 space-y-1">
                  {missingByLine.map((missing, i) =>
                    missing.length === 0 ? null : (
                      <li key={lines[i].key}>
                        {lines.length > 1 && <span className="font-medium">Item line {i + 1}: </span>}
                        {missing.join(', ')}
                      </li>
                    )
                  )}
                </ul>
              </>
            )}
            {duplicates.size > 0 && (
              <>
                <p className={`font-semibold ${missingByLine.some((m) => m.length > 0) ? 'mt-3' : ''}`}>
                  Not added: duplicate serial number / IMEI. Remove or fix:
                </p>
                <ul className="mt-1.5 list-disc space-y-1 pl-5">
                  {[...duplicates.values()].map((msg) => (
                    <li key={msg}>{msg}</li>
                  ))}
                </ul>
              </>
            )}
          </div>
        )}
      </div>

      <div className="sticky bottom-0 -mx-4 -mb-6 mt-2 border-t border-line bg-surface-raised px-4 py-3 sm:-mx-6 sm:px-6">
        <div className="flex items-center justify-end gap-2">
          {savedAt && (
            <span className="mr-auto flex items-center gap-1.5 text-xs text-ink-faint">
              <CloudCheck size={14} className="text-emerald-500" />
              <span className="hidden sm:inline">Draft saved on this device</span>
              <span className="sm:hidden">Saved</span>
            </span>
          )}
          <Button variant="outline" onClick={() => (dirty ? setConfirmDiscard('cancel') : navigate(-1))}>
            Cancel
          </Button>
          <Button variant="dark" onClick={() => submit()} disabled={saving}>
            {saving ? 'Saving…' : 'Add to Stock'}
          </Button>
        </div>
      </div>

      <Modal
        open={confirmSoldBefore}
        onClose={() => setConfirmSoldBefore(false)}
        title={soldBefore.size === 1 ? 'This item was sold before' : `${soldBefore.size} items were sold before`}
        size="sm"
        footer={
          <>
            <Button variant="outline" onClick={() => setConfirmSoldBefore(false)}>
              No, go back
            </Button>
            <Button
              onClick={() => {
                setConfirmSoldBefore(false);
                void submit(true);
              }}
            >
              Yes, add to stock
            </Button>
          </>
        }
      >
        <div className="space-y-3 text-sm text-ink-soft">
          <p>
            {soldBefore.size === 1 ? 'This serial number / IMEI matches a unit' : 'These serial numbers / IMEIs match units'} already listed in sold
            items:
          </p>
          <ul className="list-disc space-y-1 rounded-lg bg-amber-50 py-2.5 pl-8 pr-3 text-amber-800 dark:bg-amber-500/10 dark:text-amber-200">
            {[...soldBefore.values()].map((msg) => (
              <li key={msg}>{msg}</li>
            ))}
          </ul>
          <p>
            Only continue if the customer sold or traded it back to you, and check the code wasn't mistyped. The old sale stays in your records. Are you sure
            you want to add {soldBefore.size === 1 ? 'it' : 'them'} back to stock?
          </p>
        </div>
      </Modal>

      <ConfirmDialog
        open={confirmDiscard !== null}
        title={confirmDiscard === 'restart' ? 'Start over?' : 'Discard this stock?'}
        message={
          confirmDiscard === 'restart'
            ? 'This clears the restored stock so you can start a fresh one. It cannot be undone.'
            : "What you've entered hasn't been added to stock yet. Discard it and leave? It cannot be undone."
        }
        confirmLabel={confirmDiscard === 'restart' ? 'Start over' : 'Discard'}
        cancelLabel="Keep editing"
        danger
        onCancel={() => setConfirmDiscard(null)}
        onConfirm={() => {
          const which = confirmDiscard;
          setConfirmDiscard(null);
          if (which === 'restart') startOver();
          else discardAndLeave();
        }}
      />
    </div>
  );
}
