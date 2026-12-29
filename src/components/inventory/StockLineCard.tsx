import { useRef, useState } from 'react';
import { Trash2 } from 'lucide-react';
import { useCatalogStore } from '../../store/catalogStore';
import { useSettingsStore } from '../../store/settingsStore';
import { useToastStore } from '../../store/toastStore';
import { FieldWrap, Input, NumberInput, Select, SegmentedToggle, Textarea, UppercaseInput } from '../ui/Field';
import ItemNameCombobox from '../ui/ItemNameCombobox';
import SupplierCombobox from '../ui/SupplierCombobox';
import ColorCombobox from '../ui/ColorCombobox';
import { isImeiCode, isEidCode, isSerialCode } from '../../lib/scanCodes';
import type { Condition, SimType } from '../../types';

export interface DraftLine {
  key: string;
  category: string;
  brand: string;
  name: string;
  condition: Condition;
  simType?: SimType;
  quantity: number;
  serials: string[];
  imeis: string[];
  colors: string[];
  costPrice: string;
  sellingPrice: string;
  supplier: string;
  notes: string;
}

const MAX_QUANTITY = 200;

export default function StockLineCard({
  line,
  index,
  canRemove,
  showErrors = false,
  duplicateFor,
  soldBeforeFor,
  onChange,
  onRemove,
}: {
  line: DraftLine;
  index: number;
  canRemove: boolean;
  /** After a save attempt: highlight units that have neither a serial nor an IMEI. */
  showErrors?: boolean;
  /** Why a unit's serial or IMEI can't be added (already in inventory / typed twice), shown right away. */
  duplicateFor?: (unit: number, kind: 'serial' | 'imei') => string | null;
  /** A warning (not an error) when this unit's code belongs to a unit sold before. */
  soldBeforeFor?: (unit: number) => string | null;
  onChange: (next: DraftLine) => void;
  onRemove: () => void;
}) {
  const categories = useCatalogStore((s) => s.categories);
  const brandsFor = useCatalogStore((s) => s.brandsFor);
  const itemNamesFor = useCatalogStore((s) => s.itemNamesFor);
  const currencySymbol = useSettingsStore((s) => s.settings.currencySymbol);

  function set<K extends keyof DraftLine>(key: K, value: DraftLine[K]) {
    onChange({ ...line, [key]: value });
  }

  // Kept as text while typing so the box can be cleared and retyped
  // (e.g. delete "1" and type "12") without snapping back to 1.
  const [quantityText, setQuantityText] = useState(String(line.quantity));

  function setQuantity(q: number) {
    const quantity = Math.min(MAX_QUANTITY, Math.max(1, q));
    const serials = Array.from({ length: quantity }).map((_, i) => line.serials[i] ?? '');
    const imeis = Array.from({ length: quantity }).map((_, i) => line.imeis[i] ?? '');
    const colors = Array.from({ length: quantity }).map((_, i) => line.colors[i] ?? '');
    onChange({ ...line, quantity, serials, imeis, colors });
  }

  const brandOptions = brandsFor(line.category);
  const itemOptions = itemNamesFor(line.category, line.brand);

  const serialRefs = useRef<Array<HTMLInputElement | null>>([]);
  const imeiRefs = useRef<Array<HTMLInputElement | null>>([]);

  function focusSerial(i: number) {
    serialRefs.current[i]?.focus();
    serialRefs.current[i]?.select();
  }
  function focusImei(i: number) {
    imeiRefs.current[i]?.focus();
    imeiRefs.current[i]?.select();
  }

  const missingCode = (i: number) => showErrors && !(line.serials[i] ?? '').trim() && !(line.imeis[i] ?? '').trim();

  function warnWrongCode(message: string) {
    useToastStore.getState().push({ tone: 'warning', title: 'Wrong barcode scanned', message });
  }

  // Returns true if the serial field at i holds an acceptable code (clears it and warns otherwise).
  function validateSerial(i: number): boolean {
    const value = (line.serials[i] ?? '').trim();
    if (!value || isSerialCode(value)) return true;
    const kind = isImeiCode(value) ? 'an IMEI number' : 'an EID number';
    warnWrongCode(`That looks like ${kind}, not a serial number. Scan the Serial Number barcode instead.`);
    const serials = [...line.serials];
    serials[i] = '';
    set('serials', serials);
    return false;
  }

  // Returns true if the IMEI field at i holds an acceptable code (clears it and warns otherwise). Empty is fine — IMEI is optional.
  function validateImei(i: number): boolean {
    const value = (line.imeis[i] ?? '').trim();
    if (!value || isImeiCode(value)) return true;
    const kind = isEidCode(value) ? 'an EID number' : 'a serial number';
    warnWrongCode(`That looks like ${kind}, not an IMEI. Scan the IMEI barcode instead (15 digits).`);
    const imeis = [...line.imeis];
    imeis[i] = '';
    set('imeis', imeis);
    return false;
  }

  return (
    <div className="rounded-2xl border border-line bg-surface-raised p-5">
      <div className="mb-4 flex items-center justify-between">
        <div className="flex items-center gap-2 text-sm font-semibold text-ink">
          <span className="flex h-6 w-6 items-center justify-center rounded-full bg-brand-50 text-xs text-brand-600 dark:bg-brand-500/10 dark:text-brand-400">
            {index + 1}
          </span>
          Stock Information
        </div>
        {canRemove && (
          <button type="button" onClick={onRemove} className="flex items-center gap-1.5 text-xs font-medium text-rose-500 hover:underline">
            <Trash2 size={14} /> Remove
          </button>
        )}
      </div>

      <div className="mb-4">
        <FieldWrap label="Quick search item name" hint="Search any item — picking one fills category and brand automatically.">
          <ItemNameCombobox
            value={line.name}
            onTextChange={(text) => set('name', text)}
            onSelect={(record) =>
              onChange({
                ...line,
                category: record.category,
                brand: record.brand,
                name: record.name,
                // Same as picking the category by hand: phones start on eSIM.
                simType: record.category === 'Phones' ? line.simType ?? 'eSIM' : undefined,
              })
            }
          />
        </FieldWrap>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <FieldWrap label="Category" required>
          <Select
            value={line.category}
            onChange={(e) =>
              onChange({
                ...line,
                category: e.target.value,
                brand: '',
                name: line.name,
                simType: e.target.value === 'Phones' ? line.simType ?? 'eSIM' : undefined,
              })
            }
          >
            <option value="">Select</option>
            {categories.map((c) => (
              <option key={c.id} value={c.name}>{c.name}</option>
            ))}
          </Select>
        </FieldWrap>
        <FieldWrap label="Brand Name" required>
          <Select value={line.brand} onChange={(e) => set('brand', e.target.value)} disabled={!line.category}>
            <option value="">Select</option>
            {brandOptions.map((b) => (
              <option key={b} value={b}>{b}</option>
            ))}
          </Select>
        </FieldWrap>

        <FieldWrap label="Item Name" required>
          <Select value={line.name} onChange={(e) => set('name', e.target.value)} disabled={!line.brand}>
            <option value="">Select</option>
            {itemOptions.map((n) => (
              <option key={n} value={n}>{n}</option>
            ))}
            {line.name && !itemOptions.includes(line.name) && <option value={line.name}>{line.name}</option>}
          </Select>
        </FieldWrap>
        <FieldWrap label="Condition" required>
          <SegmentedToggle
            options={[{ label: 'Used', value: 'Used' }, { label: 'New', value: 'New' }]}
            value={line.condition}
            onChange={(v) => set('condition', v as Condition)}
          />
        </FieldWrap>
        {line.category === 'Phones' && (
          <FieldWrap label="SIM Type" required>
            <SegmentedToggle
              options={[{ label: 'eSIM', value: 'eSIM' }, { label: 'PS', value: 'PS' }]}
              value={line.simType ?? 'eSIM'}
              onChange={(v) => set('simType', v as SimType)}
            />
          </FieldWrap>
        )}

        <FieldWrap label="Quantity" required hint="Add more than one identical unit at once.">
          <Input
            type="text"
            inputMode="numeric"
            pattern="[0-9]*"
            value={quantityText}
            onFocus={(e) => e.target.select()}
            onChange={(e) => {
              const digits = e.target.value.replace(/\D/g, '').slice(0, 3);
              setQuantityText(digits);
              if (digits && Number(digits) >= 1) setQuantity(Number(digits));
            }}
            onBlur={() => {
              const q = Math.min(MAX_QUANTITY, Math.max(1, Number(quantityText) || 1));
              setQuantityText(String(q));
              if (q !== line.quantity) setQuantity(q);
            }}
          />
        </FieldWrap>
        <FieldWrap label="Cost Price" required>
          <NumberInput prefix={currencySymbol} value={line.costPrice} onValueChange={(v) => set('costPrice', v)} placeholder="0" />
        </FieldWrap>

        <FieldWrap label="Sales Price (optional)" hint="Leave blank if there's no fixed price. You'll type the price when you sell.">
          <NumberInput prefix={currencySymbol} value={line.sellingPrice} onValueChange={(v) => set('sellingPrice', v)} placeholder="No set price" />
        </FieldWrap>
        <FieldWrap label="Supplier" required>
          <SupplierCombobox value={line.supplier} onChange={(v) => set('supplier', v)} />
        </FieldWrap>
      </div>

      <div className="mt-4 rounded-xl bg-surface p-4">
        <p className="mb-1 text-xs font-semibold uppercase tracking-wide text-ink-faint">
          Serial number{line.quantity > 1 ? 's' : ''}, IMEI & Color {line.quantity > 1 ? `(${line.quantity} units)` : ''}
        </p>
        <p className="mb-1 text-[11px] font-medium text-ink-soft">
          Each unit needs a serial number or an IMEI (or both).
        </p>
        <p className="mb-3 text-[11px] text-ink-faint">
          Click into a Serial Number field, then scan with a barcode scanner. Each scan fills the field and jumps to that unit's IMEI, then to the next unit's serial number.
        </p>
        <div className="space-y-2.5">
          {Array.from({ length: line.quantity }).map((_, i) => {
            const serialDup = duplicateFor?.(i, 'serial') ?? null;
            const imeiDup = duplicateFor?.(i, 'imei') ?? null;
            return (
            <div key={i}>
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
              <UppercaseInput
                ref={(el) => {
                  serialRefs.current[i] = el;
                }}
                value={line.serials[i] ?? ''}
                onChange={(e) => {
                  const serials = [...line.serials];
                  serials[i] = e.target.value;
                  set('serials', serials);
                }}
                onKeyDown={(e) => {
                  if (e.key !== 'Enter') return;
                  e.preventDefault();
                  if (!validateSerial(i)) {
                    focusSerial(i);
                    return;
                  }
                  // Same unit's IMEI next, then on to the next unit's serial.
                  focusImei(i);
                }}
                onBlur={() => validateSerial(i)}
                placeholder={`Serial number${line.quantity > 1 ? ` #${i + 1}` : ''}`}
                aria-invalid={Boolean(serialDup) || undefined}
                className={missingCode(i) || serialDup ? '!border-rose-400' : ''}
              />
              <UppercaseInput
                ref={(el) => {
                  imeiRefs.current[i] = el;
                }}
                value={line.imeis[i] ?? ''}
                onChange={(e) => {
                  const imeis = [...line.imeis];
                  imeis[i] = e.target.value;
                  set('imeis', imeis);
                }}
                onKeyDown={(e) => {
                  if (e.key !== 'Enter') return;
                  e.preventDefault();
                  if (!validateImei(i)) {
                    focusImei(i);
                    return;
                  }
                  if (i + 1 < line.quantity) focusSerial(i + 1);
                }}
                onBlur={() => validateImei(i)}
                placeholder={`IMEI number${line.quantity > 1 ? ` #${i + 1}` : ''}`}
                aria-invalid={Boolean(imeiDup) || undefined}
                className={missingCode(i) || imeiDup ? '!border-rose-400' : ''}
              />
              <ColorCombobox
                value={line.colors[i] ?? ''}
                onChange={(color) => {
                  const next = [...line.colors];
                  next[i] = color;
                  set('colors', next);
                }}
                placeholder={`Color${line.quantity > 1 ? ` #${i + 1}` : ''}`}
                invalid={showErrors && !line.colors[i]}
              />
            </div>
            {[serialDup, imeiDup].filter(Boolean).map((msg) => (
              <p key={msg} className="mt-1 text-xs font-medium text-rose-600 dark:text-rose-400">
                {msg}
              </p>
            ))}
            {(() => {
              const sold = soldBeforeFor?.(i);
              return sold ? (
                <p className="mt-1 rounded-md bg-amber-50 px-2.5 py-1.5 text-xs font-medium text-amber-700 dark:bg-amber-500/10 dark:text-amber-300">
                  ⚠ {sold}
                </p>
              ) : null;
            })()}
            </div>
            );
          })}
        </div>
      </div>

      <div className="mt-4">
        <FieldWrap label="Note (optional)">
          <Textarea rows={2} value={line.notes} onChange={(e) => set('notes', e.target.value)} placeholder="Any information" />
        </FieldWrap>
      </div>
    </div>
  );
}
