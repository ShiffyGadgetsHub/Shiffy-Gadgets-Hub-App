import { useEffect, useMemo, useRef, useState } from 'react';
import { Truck } from 'lucide-react';
import { useInventoryStore } from '../../store/inventoryStore';
import { inputClass } from './Field';

const MAX_SHOWN = 8;

/**
 * Supplier text box with suggestions from suppliers already used in stock,
 * most-used first. Typing narrows the list (names starting with the text
 * come first); a brand-new supplier can still be typed freely. Picking a
 * suggestion uses its exact spelling, so the same supplier isn't saved
 * under several spellings.
 */
export default function SupplierCombobox({
  value,
  onChange,
  placeholder = 'e.g. Lagos Mega Supplies',
}: {
  value: string;
  onChange: (supplier: string) => void;
  placeholder?: string;
}) {
  const items = useInventoryStore((s) => s.items);
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);
  const wrapRef = useRef<HTMLDivElement>(null);

  // One entry per supplier (ignoring case and extra spaces), with how many units came from them.
  const suppliers = useMemo(() => {
    const byKey = new Map<string, { name: string; count: number }>();
    for (const item of items) {
      const name = item.supplier.trim().replace(/\s+/g, ' ');
      if (!name) continue;
      const key = name.toLowerCase();
      const entry = byKey.get(key);
      if (entry) entry.count += 1;
      else byKey.set(key, { name, count: 1 });
    }
    return [...byKey.values()].sort((a, b) => b.count - a.count || a.name.localeCompare(b.name));
  }, [items]);

  const query = value.trim().replace(/\s+/g, ' ').toLowerCase();
  const matches = useMemo(() => {
    if (!query) return suppliers.slice(0, MAX_SHOWN);
    const starts = suppliers.filter((s) => s.name.toLowerCase().startsWith(query));
    const contains = suppliers.filter((s) => !s.name.toLowerCase().startsWith(query) && s.name.toLowerCase().includes(query));
    return [...starts, ...contains].slice(0, MAX_SHOWN);
  }, [suppliers, query]);
  // Nothing to suggest once the box already holds exactly that supplier.
  const shown = matches.length === 1 && matches[0].name.toLowerCase() === query ? [] : matches;

  useEffect(() => {
    if (!open) return;
    function onDown(e: MouseEvent | TouchEvent) {
      if (wrapRef.current && !wrapRef.current.contains(e.target as Node)) setOpen(false);
    }
    document.addEventListener('mousedown', onDown);
    document.addEventListener('touchstart', onDown);
    return () => {
      document.removeEventListener('mousedown', onDown);
      document.removeEventListener('touchstart', onDown);
    };
  }, [open]);

  function pick(name: string) {
    onChange(name);
    setOpen(false);
    setActive(-1);
  }

  return (
    <div className="relative" ref={wrapRef}>
      <input
        value={value}
        onChange={(e) => {
          onChange(e.target.value);
          setOpen(true);
          setActive(-1);
        }}
        onFocus={() => setOpen(true)}
        onKeyDown={(e) => {
          if (!open || shown.length === 0) return;
          if (e.key === 'ArrowDown') {
            e.preventDefault();
            setActive((a) => Math.min(a + 1, shown.length - 1));
          } else if (e.key === 'ArrowUp') {
            e.preventDefault();
            setActive((a) => Math.max(a - 1, 0));
          } else if (e.key === 'Enter' && active >= 0) {
            e.preventDefault();
            pick(shown[active].name);
          } else if (e.key === 'Escape') {
            e.stopPropagation();
            setOpen(false);
          } else if (e.key === 'Tab') {
            setOpen(false);
          }
        }}
        placeholder={placeholder}
        autoComplete="off"
        role="combobox"
        aria-expanded={open && shown.length > 0}
        aria-autocomplete="list"
        className={inputClass}
      />
      {open && shown.length > 0 && (
        <div
          role="listbox"
          className="absolute z-30 mt-1.5 max-h-64 w-full overflow-y-auto rounded-lg border border-line bg-surface-raised py-1 shadow-popover"
        >
          {!query && <p className="px-3.5 pb-1 pt-1.5 text-[11px] font-semibold uppercase tracking-wide text-ink-faint">Suppliers you've used</p>}
          {shown.map((s, i) => (
            <button
              type="button"
              role="option"
              aria-selected={i === active}
              key={s.name.toLowerCase()}
              // mousedown, not click: picks before the input loses focus.
              onMouseDown={(e) => {
                e.preventDefault();
                pick(s.name);
              }}
              onMouseEnter={() => setActive(i)}
              className={`flex w-full items-center gap-2.5 px-3.5 py-2 text-left ${i === active ? 'bg-surface' : ''}`}
            >
              <Truck size={14} className="shrink-0 text-ink-faint" />
              <span className="min-w-0 flex-1 truncate text-sm text-ink">{s.name}</span>
              <span className="shrink-0 text-xs text-ink-faint">
                {s.count} {s.count === 1 ? 'unit' : 'units'}
              </span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
