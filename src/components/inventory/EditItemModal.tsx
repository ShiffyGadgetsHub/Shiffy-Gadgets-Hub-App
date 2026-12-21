import { useEffect, useState } from 'react';
import Modal from '../ui/Modal';
import Button from '../ui/Button';
import { FieldWrap, Input, NumberInput, Select, Textarea, SegmentedToggle, UppercaseInput } from '../ui/Field';
import { useInventoryStore } from '../../store/inventoryStore';
import { useCatalogStore } from '../../store/catalogStore';
import { useAuthStore } from '../../store/authStore';
import { useSettingsStore } from '../../store/settingsStore';
import { formatNumberInput, parseNumberInput } from '../../lib/format';
import ColorCombobox from '../ui/ColorCombobox';
import type { Condition, InventoryItem, SimType } from '../../types';

export default function EditItemModal({ item, onClose }: { item: InventoryItem | null; onClose: () => void }) {
  const updateItem = useInventoryStore((s) => s.updateItem);
  const user = useAuthStore((s) => s.currentUser());
  const categories = useCatalogStore((s) => s.categories);
  const brandsFor = useCatalogStore((s) => s.brandsFor);
  const currencySymbol = useSettingsStore((s) => s.settings.currencySymbol);

  const [form, setForm] = useState<InventoryItem | null>(null);
  const [codeError, setCodeError] = useState(false);

  useEffect(() => {
    setForm(item);
    setCodeError(false);
  }, [item]);

  if (!form) return null;

  function set<K extends keyof InventoryItem>(key: K, value: InventoryItem[K]) {
    setForm((f) => (f ? { ...f, [key]: value } : f));
  }

  function submit() {
    if (!form || !item) return;
    // Every unit needs a serial number or an IMEI (or both).
    if (!form.serialNumber.trim() && !(form.imei ?? '').trim()) {
      setCodeError(true);
      return;
    }
    updateItem(
      item.id,
      {
        name: form.name,
        category: form.category,
        brand: form.brand,
        condition: form.condition,
        simType: form.category === 'Phones' ? form.simType ?? 'eSIM' : undefined,
        color: form.color,
        costPrice: form.costPrice,
        sellingPrice: form.sellingPrice,
        supplier: form.supplier,
        serialNumber: form.serialNumber.trim().toUpperCase(),
        imei: form.imei?.toUpperCase(),
        notes: form.notes,
      },
      user?.name ?? 'Staff'
    );
    onClose();
  }

  return (
    <Modal open={!!item} onClose={onClose} title={`Edit — ${item?.name}`} size="lg" footer={
      <>
        <Button variant="outline" onClick={onClose}>Cancel</Button>
        <Button onClick={submit}>Save Changes</Button>
      </>
    }>
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <FieldWrap label="Item name" required>
          <Input value={form.name} onChange={(e) => set('name', e.target.value)} />
        </FieldWrap>
        <FieldWrap label="Condition" required>
          <SegmentedToggle options={[{ label: 'Used', value: 'Used' }, { label: 'New', value: 'New' }]} value={form.condition} onChange={(v) => set('condition', v as Condition)} />
        </FieldWrap>
        {form.category === 'Phones' && (
          <FieldWrap label="SIM Type" required>
            <SegmentedToggle
              options={[{ label: 'eSIM', value: 'eSIM' }, { label: 'PS', value: 'PS' }]}
              value={form.simType ?? 'eSIM'}
              onChange={(v) => set('simType', v as SimType)}
            />
          </FieldWrap>
        )}
        <FieldWrap label="Category" required>
          <Select value={form.category} onChange={(e) => set('category', e.target.value)}>
            {categories.map((c) => (
              <option key={c.id} value={c.name}>{c.name}</option>
            ))}
          </Select>
        </FieldWrap>
        <FieldWrap label="Brand" required>
          <Select value={form.brand} onChange={(e) => set('brand', e.target.value)}>
            {brandsFor(form.category).map((b) => (
              <option key={b} value={b}>{b}</option>
            ))}
            {!brandsFor(form.category).includes(form.brand) && <option value={form.brand}>{form.brand}</option>}
          </Select>
        </FieldWrap>
        <FieldWrap label="Serial number" hint="Serial number or IMEI required.">
          <UppercaseInput
            value={form.serialNumber}
            onChange={(e) => {
              set('serialNumber', e.target.value);
              setCodeError(false);
            }}
            className={codeError ? '!border-rose-400' : ''}
          />
        </FieldWrap>
        <FieldWrap label="IMEI number" hint="Serial number or IMEI required.">
          <UppercaseInput
            value={form.imei ?? ''}
            onChange={(e) => {
              set('imei', e.target.value);
              setCodeError(false);
            }}
            className={codeError ? '!border-rose-400' : ''}
          />
        </FieldWrap>
        {codeError && (
          <p className="rounded-lg bg-rose-50 px-3 py-2 text-sm text-rose-600 sm:col-span-2 dark:bg-rose-500/10">
            Enter a serial number or an IMEI. An item can't be saved without at least one of them.
          </p>
        )}
        <FieldWrap label="Cost price" required>
          <NumberInput prefix={currencySymbol} value={String(form.costPrice.toLocaleString())} onValueChange={(v) => set('costPrice', parseNumberInput(formatNumberInput(v)))} />
        </FieldWrap>
        <FieldWrap label="Sales price (optional)" hint="Leave blank if there's no fixed price.">
          <NumberInput
            prefix={currencySymbol}
            value={form.sellingPrice > 0 ? form.sellingPrice.toLocaleString() : ''}
            onValueChange={(v) => set('sellingPrice', parseNumberInput(formatNumberInput(v)))}
            placeholder="No set price"
          />
        </FieldWrap>
        <FieldWrap label="Supplier">
          <Input value={form.supplier} onChange={(e) => set('supplier', e.target.value)} />
        </FieldWrap>
        <FieldWrap label="Color">
          <ColorCombobox value={form.color} onChange={(c) => set('color', c)} />
        </FieldWrap>
        <div className="sm:col-span-2">
          <FieldWrap label="Note (optional)">
            <Textarea rows={2} value={form.notes ?? ''} onChange={(e) => set('notes', e.target.value)} />
          </FieldWrap>
        </div>
      </div>
    </Modal>
  );
}
