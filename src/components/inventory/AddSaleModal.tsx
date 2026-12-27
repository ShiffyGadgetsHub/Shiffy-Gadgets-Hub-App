import { useMemo, useState, type KeyboardEvent } from 'react';
import { Search, X, ChevronLeft, ChevronRight, Plus, Trash2, Check } from 'lucide-react';
import Modal from '../ui/Modal';
import Button from '../ui/Button';
import Badge, { conditionTone, simTypeTone } from '../ui/Badge';
import ProductIcon from '../ui/ProductIcon';
import { FieldWrap, Input, NumberInput, Textarea } from '../ui/Field';
import CustomerNameCombobox from '../ui/CustomerNameCombobox';
import { useInventoryStore } from '../../store/inventoryStore';
import { useAuthStore } from '../../store/authStore';
import { useSettingsStore } from '../../store/settingsStore';
import { useToastStore } from '../../store/toastStore';
import { formatCurrency, formatNumberInput, formatSalesPrice, parseNumberInput } from '../../lib/format';
import { getItemsInStock } from '../../lib/stats';
import { isEidCode } from '../../lib/scanCodes';
import type { InventoryItem } from '../../types';

/**
 * Sell one or more items to a customer on ONE invoice. Step 1 picks the
 * items (tap or scan as many as needed); step 2 sets each item's price, the
 * customer and what they pay now. Anything unpaid shows as Outstanding.
 */
export default function AddSaleModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  const items = useInventoryStore((s) => s.items);
  const sellItems = useInventoryStore((s) => s.sellItems);
  const user = useAuthStore((s) => s.currentUser());
  const currencySymbol = useSettingsStore((s) => s.settings.currencySymbol);

  const [step, setStep] = useState<'pick' | 'details'>('pick');
  const [search, setSearch] = useState('');
  const [cart, setCart] = useState<InventoryItem[]>([]);
  const [prices, setPrices] = useState<Record<string, string>>({});
  const [customerName, setCustomerName] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');
  const [amountPaid, setAmountPaid] = useState('0');
  const [notes, setNotes] = useState('');
  const [saving, setSaving] = useState(false);

  const inCart = useMemo(() => new Set(cart.map((i) => i.id)), [cart]);

  const results = useMemo(() => {
    const q = search.trim().toLowerCase();
    const inStock = getItemsInStock(items).filter((i) => !inCart.has(i.id));
    if (!q) return inStock.slice(0, 30);
    return inStock.filter(
      (i) => i.name.toLowerCase().includes(q) || i.serialNumber.toLowerCase().includes(q) || (i.imei ?? '').toLowerCase().includes(q)
    );
  }, [items, search, inCart]);

  const priceOf = (item: InventoryItem) => parseNumberInput(prices[item.id] ?? '');
  const total = cart.reduce((sum, i) => sum + priceOf(i), 0);
  const missingPrice = cart.filter((i) => !(priceOf(i) > 0));
  const paid = Math.min(parseNumberInput(amountPaid), total);
  const balance = total - paid;
  const canSave = cart.length > 0 && missingPrice.length === 0 && !!customerName.trim() && !saving;

  function addItem(item: InventoryItem) {
    if (inCart.has(item.id)) return;
    setCart((c) => [...c, item]);
    setPrices((p) => ({ ...p, [item.id]: item.sellingPrice > 0 ? item.sellingPrice.toLocaleString() : '' }));
  }

  function removeItem(id: string) {
    setCart((c) => c.filter((i) => i.id !== id));
    setPrices((p) => {
      const next = { ...p };
      delete next[id];
      return next;
    });
  }

  function handleSearchKeyDown(e: KeyboardEvent<HTMLInputElement>) {
    if (e.key !== 'Enter') return;
    e.preventDefault();
    const q = search.trim().toLowerCase();
    if (!q) return;
    if (isEidCode(q)) {
      useToastStore.getState().push({
        tone: 'warning',
        title: 'Wrong barcode scanned',
        message: 'That looks like an EID number, not a serial number or IMEI. Scan the item’s serial number or IMEI barcode instead.',
      });
      setSearch('');
      return;
    }
    const exact = results.find((i) => i.serialNumber.toLowerCase() === q || (i.imei ?? '').toLowerCase() === q);
    const match = exact ?? (results.length === 1 ? results[0] : undefined);
    if (match) {
      // Scanning adds the item and clears the box, ready for the next scan.
      addItem(match);
      setSearch('');
    }
  }

  function reset() {
    setStep('pick');
    setSearch('');
    setCart([]);
    setPrices({});
    setCustomerName('');
    setCustomerPhone('');
    setAmountPaid('0');
    setNotes('');
    setSaving(false);
  }

  function handleClose() {
    reset();
    onClose();
  }

  async function submit() {
    if (!canSave) return;
    setSaving(true);
    const ok = await sellItems({
      lines: cart.map((i) => ({ itemId: i.id, price: priceOf(i) })),
      customerName,
      customerPhone,
      amountPaid: paid,
      staffName: user?.name ?? 'Staff',
      notes,
    });
    if (ok) handleClose();
    else setSaving(false);
  }

  const title = step === 'pick' ? 'Add Sale — pick items' : `Add Sale — ${cart.length} ${cart.length === 1 ? 'item' : 'items'}`;

  return (
    <Modal open={open} onClose={handleClose} title={title} size="lg">
      {step === 'pick' ? (
        <div className="space-y-3">
          <div className="relative">
            <Search size={15} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-ink-faint" />
            <input
              autoFocus
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              onKeyDown={handleSearchKeyDown}
              placeholder="Search or scan items by name, serial number or IMEI…"
              className="h-10 w-full rounded-lg border border-line bg-surface-soft pl-9 pr-3 text-sm text-ink outline-none focus:border-brand-400"
            />
          </div>
          <p className="text-xs text-ink-faint">Tap or scan every item the customer is buying — they all go on one invoice.</p>

          {cart.length > 0 && (
            <div className="rounded-lg border border-brand-200 bg-brand-50/60 p-2.5 dark:border-brand-500/30 dark:bg-brand-500/10">
              <p className="mb-1.5 px-1 text-xs font-semibold text-brand-700 dark:text-brand-300">
                In this sale ({cart.length})
              </p>
              <div className="flex flex-wrap gap-1.5">
                {cart.map((i) => (
                  <span key={i.id} className="inline-flex max-w-full items-center gap-1 rounded-full bg-surface-raised py-1 pl-2.5 pr-1 text-xs text-ink shadow-sm">
                    <span className="truncate">{i.name}</span>
                    <button
                      type="button"
                      onClick={() => removeItem(i.id)}
                      aria-label={`Remove ${i.name}`}
                      className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-ink-faint hover:bg-surface hover:text-rose-600"
                    >
                      <X size={12} />
                    </button>
                  </span>
                ))}
              </div>
            </div>
          )}

          <div className="max-h-72 divide-y divide-line overflow-y-auto rounded-lg border border-line">
            {results.length === 0 && <p className="px-3 py-8 text-center text-sm text-ink-faint">No in-stock items match your search.</p>}
            {results.map((item) => (
              <button
                key={item.id}
                onClick={() => addItem(item)}
                className="flex w-full items-center gap-3 px-3.5 py-2.5 text-left hover:bg-surface"
              >
                <ProductIcon category={item.category} size="sm" />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium text-ink">{item.name}</p>
                  <p className="truncate font-mono text-xs text-ink-faint">
                    S/N: {item.serialNumber || '—'}
                    {item.imei && <> · IMEI: {item.imei}</>}
                  </p>
                </div>
                <Badge tone={conditionTone(item.condition)}>{item.condition}</Badge>
                {item.simType && <Badge tone={simTypeTone(item.simType)}>{item.simType}</Badge>}
                <span className="shrink-0 text-sm font-semibold text-ink">{formatSalesPrice(item.sellingPrice, currencySymbol)}</span>
                <Plus size={16} className="shrink-0 text-brand-500" />
              </button>
            ))}
          </div>

          <div className="flex justify-end gap-2 border-t border-line pt-4">
            <Button variant="outline" icon={<X size={15} />} onClick={handleClose}>
              Cancel
            </Button>
            <Button onClick={() => setStep('details')} disabled={cart.length === 0}>
              Continue{cart.length > 0 && ` with ${cart.length} ${cart.length === 1 ? 'item' : 'items'}`} <ChevronRight size={15} />
            </Button>
          </div>
        </div>
      ) : (
        <div className="space-y-4">
          <div className="rounded-xl border border-line">
            <div className="flex items-center justify-between border-b border-line px-3 py-2">
              <button onClick={() => setStep('pick')} className="flex items-center gap-1 text-xs font-medium text-ink-soft hover:text-ink">
                <ChevronLeft size={14} /> Back
              </button>
              <button onClick={() => setStep('pick')} className="flex items-center gap-1 text-xs font-semibold text-brand-500 hover:underline">
                <Plus size={13} /> Add more items
              </button>
            </div>
            <div className="max-h-64 divide-y divide-line overflow-y-auto">
              {cart.map((item) => {
                const noPrice = !(priceOf(item) > 0);
                return (
                  <div key={item.id} className="flex items-center gap-3 px-3 py-2.5">
                    <ProductIcon category={item.category} size="sm" />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-medium text-ink">{item.name}</p>
                      <p className="truncate font-mono text-[11px] text-ink-faint">S/N: {item.serialNumber || item.imei || '—'}</p>
                    </div>
                    <div className="w-36 shrink-0">
                      <NumberInput
                        prefix={currencySymbol}
                        value={prices[item.id] ?? ''}
                        onValueChange={(v) => setPrices((p) => ({ ...p, [item.id]: formatNumberInput(v) }))}
                        placeholder="Price"
                        aria-label={`Price for ${item.name}`}
                        aria-invalid={noPrice}
                        className={noPrice ? '!border-rose-400' : undefined}
                      />
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        removeItem(item.id);
                        if (cart.length === 1) setStep('pick');
                      }}
                      aria-label={`Remove ${item.name}`}
                      className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-ink-faint hover:bg-surface hover:text-rose-600"
                    >
                      <Trash2 size={15} />
                    </button>
                  </div>
                );
              })}
            </div>
            <div className="flex items-center justify-between rounded-b-xl bg-surface px-3 py-2.5 text-sm">
              <span className="text-ink-soft">
                Total for {cart.length} {cart.length === 1 ? 'item' : 'items'}
              </span>
              <span className="font-bold text-ink">{formatCurrency(total, currencySymbol)}</span>
            </div>
          </div>
          {missingPrice.length > 0 && (
            <p className="-mt-2 text-xs font-medium text-rose-600">
              Type the agreed price for {missingPrice.length === 1 ? `"${missingPrice[0].name}"` : `${missingPrice.length} items`} (no set price).
            </p>
          )}

          <FieldWrap label="Customer name" required hint="Type a returning customer's name to auto-fill their phone number.">
            <CustomerNameCombobox
              value={customerName}
              onTextChange={setCustomerName}
              onSelect={(c) => {
                setCustomerName(c.name);
                setCustomerPhone(c.phone);
              }}
            />
          </FieldWrap>
          <FieldWrap label="Customer phone (WhatsApp)">
            <Input value={customerPhone} onChange={(e) => setCustomerPhone(e.target.value)} placeholder="08012345678" />
          </FieldWrap>
          <FieldWrap label="Amount paid now" hint="For the whole sale. Leave at 0 if the customer is taking everything on credit.">
            <div className="flex items-center gap-2">
              <div className="flex-1">
                <NumberInput prefix={currencySymbol} value={amountPaid} onValueChange={(v) => setAmountPaid(formatNumberInput(v))} />
              </div>
              <Button
                variant="outline"
                size="sm"
                icon={<Check size={13} />}
                onClick={() => setAmountPaid(total.toLocaleString())}
                disabled={!(total > 0)}
                className="h-10"
              >
                Paid in full
              </Button>
            </div>
          </FieldWrap>
          {total > 0 && (
            <p className={`-mt-2 text-xs font-medium ${balance > 0 ? 'text-amber-600' : 'text-emerald-600'}`}>
              {balance > 0 ? `${formatCurrency(balance, currencySymbol)} will show as Outstanding until paid.` : 'Paid in full.'}
            </p>
          )}
          <FieldWrap label="Notes (optional)">
            <Textarea rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} />
          </FieldWrap>

          <div className="flex justify-end gap-2 border-t border-line pt-4">
            <Button variant="outline" icon={<X size={15} />} onClick={handleClose}>
              Cancel
            </Button>
            <Button onClick={submit} disabled={!canSave}>
              {saving ? 'Saving…' : `Record Sale${cart.length > 1 ? ` (${cart.length} items)` : ''}`}
            </Button>
          </div>
        </div>
      )}
    </Modal>
  );
}
