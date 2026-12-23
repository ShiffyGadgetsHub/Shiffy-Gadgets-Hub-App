import { useEffect, useRef, useState } from 'react';
import { Search } from 'lucide-react';
import { useCatalogStore } from '../../store/catalogStore';
import { inputClass } from './Field';
import type { ItemNameRecord } from '../../types';

/**
 * Lower-cases and drops inch marks, apostrophes and hyphens, so that
 * "macbook air 13' m5" finds 'MacBook Air 13" M5 …' and "wifi" finds "Wi-Fi".
 */
function normalize(text: string) {
  return text
    .toLowerCase()
    .replace(/["'\u2018\u2019\u201c\u201d\u2032\u2033-]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

const naturalOrder = new Intl.Collator(undefined, { numeric: true, sensitivity: 'base' });

/** Sort key that writes TB sizes in GB, so 1TB comes after 512GB, not before 64GB. */
function sortKey(name: string) {
  return name.replace(/(\d+)\s*TB\b/gi, (_m, n: string) => `${Number(n) * 1024}GB`);
}

export default function ItemNameCombobox({
  value,
  category,
  brand,
  onSelect,
  onTextChange,
}: {
  value: string;
  category?: string;
  brand?: string;
  onSelect: (record: ItemNameRecord) => void;
  onTextChange: (text: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const wrapRef = useRef<HTMLDivElement>(null);
  const itemNames = useCatalogStore((s) => s.itemNames);

  useEffect(() => {
    function onClick(e: MouseEvent) {
      if (wrapRef.current && !wrapRef.current.contains(e.target as Node)) setOpen(false);
    }
    document.addEventListener('mousedown', onClick);
    return () => document.removeEventListener('mousedown', onClick);
  }, []);

  // Every match is listed (no cap). Each word typed must appear somewhere in
  // the name, in any order: "iphone 15 256" finds "iPhone 15 Pro Max 256GB".
  const query = normalize(value);
  const words = query ? query.split(' ') : [];
  const matches = words.length
    ? itemNames
        .filter((n) => {
          if (category && n.category !== category) return false;
          if (brand && n.brand !== brand) return false;
          const name = normalize(n.name);
          return words.every((w) => name.includes(w));
        })
        .map((n) => ({ record: n, starts: normalize(n.name).startsWith(query) }))
        // Names that start with what was typed first, then in natural order
        // (iPhone 9 before iPhone 10, 64GB before 128GB).
        .sort((a, b) => Number(b.starts) - Number(a.starts) || naturalOrder.compare(sortKey(a.record.name), sortKey(b.record.name)))
        .map((m) => m.record)
    : [];

  return (
    <div className="relative" ref={wrapRef}>
      <div className="relative">
        <Search size={15} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-ink-faint" />
        <input
          value={value}
          onChange={(e) => {
            onTextChange(e.target.value);
            setOpen(true);
          }}
          onFocus={() => setOpen(true)}
          placeholder="Search item name, e.g. iPhone 15 Pro Max 256GB"
          className={`${inputClass} pl-9`}
        />
      </div>
      {open && words.length > 0 && matches.length === 0 && (
        <div className="absolute z-20 mt-1.5 w-full rounded-lg border border-line bg-surface-raised px-3.5 py-2.5 text-xs text-ink-faint shadow-popover">
          No item names match “{value.trim()}”.
        </div>
      )}
      {open && matches.length > 0 && (
        <div className="absolute z-20 mt-1.5 max-h-72 w-full overflow-y-auto rounded-lg border border-line bg-surface-raised pb-1 shadow-popover">
          <p className="sticky top-0 border-b border-line bg-surface-raised px-3.5 py-1.5 text-[11px] font-medium text-ink-faint">
            {matches.length} {matches.length === 1 ? 'match' : 'matches'}
          </p>
          {matches.map((m) => (
            <button
              type="button"
              key={m.id}
              onClick={() => {
                onSelect(m);
                setOpen(false);
              }}
              className="flex w-full flex-col items-start px-3.5 py-2 text-left hover:bg-surface"
            >
              <span className="text-sm text-ink">{m.name}</span>
              <span className="text-xs text-ink-faint">
                {m.category} · {m.brand}
              </span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
