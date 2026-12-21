import { useEffect, useMemo, useRef, useState } from 'react';
import { ChevronDown, Plus, Search } from 'lucide-react';
import { useCatalogStore } from '../../store/catalogStore';
import { COLOR_PALETTE } from '../../data/catalog';
import { inputClass } from './Field';

const HEX = new Map(COLOR_PALETTE.map((c) => [c.name, c.hex]));

/** "dark  bronze" -> "Dark Bronze", so typed colors match the list's style. */
function tidyColor(text: string): string {
  return text
    .trim()
    .replace(/\s+/g, ' ')
    .replace(/(^|[\s(/-])(\p{L})/gu, (_, sep: string, ch: string) => sep + ch.toUpperCase());
}

function Swatch({ name }: { name: string }) {
  const hex = HEX.get(name);
  return (
    <span
      className="h-4 w-4 shrink-0 rounded-full border border-black/10 dark:border-white/20"
      style={{ background: hex ?? 'transparent' }}
    />
  );
}

/**
 * Searchable color picker: type part of a name ("ti", "blue", "pink") to
 * narrow the long list, then tap a color or press Enter. A color that is not
 * on the list can still be used: the last option is "Use “<what you typed>”".
 */
export default function ColorCombobox({
  value,
  onChange,
  placeholder = 'Color',
  invalid = false,
}: {
  value: string;
  onChange: (color: string) => void;
  placeholder?: string;
  invalid?: boolean;
}) {
  const colors = useCatalogStore((s) => s.colors);
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [active, setActive] = useState(0);
  const wrapRef = useRef<HTMLDivElement>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  const matches = useMemo(() => {
    const q = query.trim().replace(/\s+/g, ' ').toLowerCase();
    if (!q) return colors;
    const starts = colors.filter((c) => c.toLowerCase().startsWith(q));
    const words = colors.filter((c) => !starts.includes(c) && c.toLowerCase().split(/[\s()/]+/).some((w) => w.startsWith(q)));
    const rest = colors.filter((c) => !starts.includes(c) && !words.includes(c) && c.toLowerCase().includes(q));
    return [...starts, ...words, ...rest];
  }, [colors, query]);

  // Offer the typed text itself when it isn't already a color on the list.
  const custom = useMemo(() => {
    const typed = tidyColor(query);
    if (!typed) return '';
    return colors.some((c) => c.toLowerCase() === typed.toLowerCase()) ? '' : typed;
  }, [colors, query]);
  const options = custom ? [...matches, custom] : matches;

  useEffect(() => {
    if (!open) return;
    function onDown(e: MouseEvent | TouchEvent) {
      if (wrapRef.current && !wrapRef.current.contains(e.target as Node)) close();
    }
    document.addEventListener('mousedown', onDown);
    document.addEventListener('touchstart', onDown);
    return () => {
      document.removeEventListener('mousedown', onDown);
      document.removeEventListener('touchstart', onDown);
    };
  });

  // Keep the highlighted option in view while arrowing through the list.
  useEffect(() => {
    if (!open) return;
    listRef.current?.querySelector<HTMLElement>(`[data-index="${active}"]`)?.scrollIntoView({ block: 'nearest' });
  }, [active, open]);

  function openList() {
    setQuery('');
    setActive(Math.max(0, colors.indexOf(value)));
    setOpen(true);
  }

  function pick(color: string) {
    onChange(color);
    setOpen(false);
    setQuery('');
  }

  // Leaving the box: accept an exact typed name, otherwise keep the old value.
  function close() {
    const typed = query.trim().toLowerCase();
    const exact = typed ? colors.find((c) => c.toLowerCase() === typed) : undefined;
    if (exact) onChange(exact);
    setOpen(false);
    setQuery('');
  }

  return (
    <div className="relative" ref={wrapRef}>
      <div className="relative">
        <span className="pointer-events-none absolute left-3.5 top-1/2 flex -translate-y-1/2 items-center">
          {open || !value ? <Search size={15} className="text-ink-faint" /> : <Swatch name={value} />}
        </span>
        <input
          ref={inputRef}
          value={open ? query : value}
          onChange={(e) => {
            setQuery(e.target.value);
            setActive(0);
            if (!open) setOpen(true);
          }}
          onFocus={openList}
          onClick={() => !open && openList()}
          onKeyDown={(e) => {
            if (e.key === 'ArrowDown') {
              e.preventDefault();
              if (!open) openList();
              else setActive((a) => Math.min(a + 1, options.length - 1));
            } else if (e.key === 'ArrowUp') {
              e.preventDefault();
              setActive((a) => Math.max(a - 1, 0));
            } else if (e.key === 'Enter') {
              if (!open) return;
              e.preventDefault();
              if (options[active]) pick(options[active]);
            } else if (e.key === 'Escape' && open) {
              e.stopPropagation();
              setOpen(false);
              setQuery('');
            } else if (e.key === 'Tab' && open) {
              close();
            }
          }}
          placeholder={open && value ? value : placeholder}
          autoComplete="off"
          role="combobox"
          aria-expanded={open}
          aria-label={placeholder}
          className={`${inputClass} pl-9 pr-9 ${invalid ? '!border-rose-400' : ''}`}
        />
        <ChevronDown
          size={16}
          className={`pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-ink-faint transition-transform ${open ? 'rotate-180' : ''}`}
        />
      </div>

      {open && (
        <div
          ref={listRef}
          role="listbox"
          className="absolute z-30 mt-1.5 max-h-60 w-full min-w-[220px] overflow-y-auto rounded-lg border border-line bg-surface-raised py-1 shadow-popover"
        >
          {matches.map((c, i) => (
            <button
              type="button"
              key={c}
              data-index={i}
              role="option"
              aria-selected={c === value}
              // mousedown, not click: picks before the input loses focus.
              onMouseDown={(e) => {
                e.preventDefault();
                pick(c);
              }}
              onMouseEnter={() => setActive(i)}
              className={`flex w-full items-center gap-2.5 px-3.5 py-2 text-left text-sm ${
                i === active ? 'bg-surface' : ''
              } ${c === value ? 'font-semibold text-brand-600 dark:text-brand-400' : 'text-ink'}`}
            >
              <Swatch name={c} />
              {c}
            </button>
          ))}
          {custom && (
            <button
              type="button"
              data-index={matches.length}
              role="option"
              aria-selected={false}
              onMouseDown={(e) => {
                e.preventDefault();
                pick(custom);
              }}
              onMouseEnter={() => setActive(matches.length)}
              className={`flex w-full items-center gap-2.5 border-t border-line px-3.5 py-2 text-left text-sm text-brand-600 dark:text-brand-400 ${
                active === matches.length ? 'bg-surface' : ''
              }`}
            >
              <Plus size={15} className="shrink-0" />
              <span className="truncate">
                {matches.length === 0 ? 'Not on the list? ' : ''}Use “{custom}”
              </span>
            </button>
          )}
        </div>
      )}
    </div>
  );
}
