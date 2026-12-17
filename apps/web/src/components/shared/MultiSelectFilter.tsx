import { ChevronDown, Search, X } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Badge, type BadgeProps } from '@/components/ui/badge';
import { cn } from '@/lib/utils';

export interface MultiSelectOption {
  value: string;
  label: string;
  badgeText?: string;
  badgeVariant?: BadgeProps['variant'];
}

export interface MultiSelectFilterProps {
  label: string;
  allLabel: string;
  selectedSummaryLabel: string;
  options: readonly MultiSelectOption[];
  selectedValues: readonly string[];
  onChange: (nextValues: string[]) => void;
  searchPlaceholder: string;
  selectAllLabel: string;
  clearLabel: string;
  emptyLabel: string;
  containerClassName?: string;
}

export function MultiSelectFilter({
  label,
  allLabel,
  selectedSummaryLabel,
  options,
  selectedValues,
  onChange,
  searchPlaceholder,
  selectAllLabel,
  clearLabel,
  emptyLabel,
  containerClassName,
}: MultiSelectFilterProps) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const rootRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!open) {
      return undefined;
    }

    function handlePointerDown(event: MouseEvent) {
      if (rootRef.current && !rootRef.current.contains(event.target as Node)) {
        setOpen(false);
      }
    }

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        setOpen(false);
      }
    }

    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [open]);

  const selectedSet = useMemo(() => new Set(selectedValues), [selectedValues]);

  const filteredOptions = useMemo(() => {
    const term = query.trim().toLowerCase();
    if (!term) {
      return options;
    }
    return options.filter(
      (opt) =>
        opt.label.toLowerCase().includes(term) ||
        (opt.badgeText ? opt.badgeText.toLowerCase().includes(term) : false),
    );
  }, [options, query]);

  const triggerText = useMemo(() => {
    if (selectedValues.length === 0) {
      return `${label}: ${allLabel}`;
    }
    if (selectedValues.length === 1) {
      const match = options.find((opt) => opt.value === selectedValues[0]);
      if (match) {
        return `${label}: ${match.label}`;
      }
    }
    return selectedSummaryLabel;
  }, [allLabel, label, options, selectedSummaryLabel, selectedValues]);

  function toggleOption(value: string) {
    if (selectedSet.has(value)) {
      onChange(selectedValues.filter((item) => item !== value));
    } else {
      onChange([...selectedValues, value]);
    }
  }

  return (
    <div ref={rootRef} className={cn('relative w-full', containerClassName)}>
      <div className="relative flex items-center">
        <button
          type="button"
          aria-label={label}
          aria-expanded={open}
          aria-haspopup="listbox"
          onClick={() => {
            setOpen((prev) => !prev);
            if (open) setQuery('');
          }}
          className={cn(
            'flex h-10 w-full cursor-pointer items-center justify-between gap-2 rounded-xl border border-[var(--border)] bg-[var(--surface)] pl-3 py-2 text-left text-sm text-[var(--text)] transition-colors hover:bg-[var(--surface-muted)]/40',
            selectedValues.length > 0 ? 'pr-14 border-[var(--accent)]/50' : 'pr-9',
          )}
        >
          <span className="truncate">{triggerText}</span>
        </button>

        {selectedValues.length > 0 ? (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onChange([]);
            }}
            aria-label={clearLabel}
            className="absolute right-8 flex h-5 w-5 cursor-pointer items-center justify-center rounded-md text-[var(--text-muted)] hover:bg-[var(--surface-muted)] hover:text-[var(--text)]"
          >
            <X className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        ) : null}

        <ChevronDown
          className={cn(
            'pointer-events-none absolute right-3 h-4 w-4 text-[var(--text-muted)] transition-transform',
            open && 'rotate-180',
          )}
          aria-hidden="true"
        />
      </div>

      {open ? (
        <div
          role="listbox"
          aria-multiselectable="true"
          aria-label={label}
          className="absolute right-0 left-0 z-30 mt-1.5 min-w-64 rounded-xl border border-[var(--border)] bg-[var(--surface)] p-2 shadow-lg"
        >
          <div className="mb-2 flex items-center gap-2 border-b border-[var(--border)] pb-2">
            <div className="relative flex-1">
              <Search
                className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-[var(--text-muted)]"
                aria-hidden="true"
              />
              <input
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder={searchPlaceholder}
                aria-label={searchPlaceholder}
                className="h-8 w-full rounded-lg border border-[var(--border)] bg-[var(--bg)] pl-8 pr-2.5 text-xs text-[var(--text)] placeholder:text-[var(--text-muted)] focus:outline-none"
              />
            </div>
          </div>

          {options.length > 0 ? (
            <div className="mb-1.5 flex items-center justify-between px-1 text-xs">
              <button
                type="button"
                onClick={() => onChange(options.map((opt) => opt.value))}
                className="cursor-pointer font-medium text-[var(--accent)] hover:underline"
              >
                {selectAllLabel}
              </button>
              <button
                type="button"
                onClick={() => onChange([])}
                disabled={selectedValues.length === 0}
                className="cursor-pointer font-medium text-[var(--text-muted)] hover:text-[var(--text)] hover:underline disabled:opacity-40"
              >
                {clearLabel}
              </button>
            </div>
          ) : null}

          <div className="max-h-56 space-y-0.5 overflow-y-auto pr-0.5">
            {filteredOptions.length === 0 ? (
              <p className="px-2 py-3 text-center text-xs text-[var(--text-muted)]">{emptyLabel}</p>
            ) : (
              filteredOptions.map((option) => {
                const checked = selectedSet.has(option.value);
                return (
                  <label
                    key={option.value}
                    className={cn(
                      'flex cursor-pointer items-center justify-between gap-2 rounded-lg px-2 py-1.5 text-xs transition-colors select-none',
                      checked
                        ? 'bg-[var(--accent)]/10 text-[var(--text)]'
                        : 'text-[var(--text)] hover:bg-[var(--surface-muted)]',
                    )}
                  >
                    <span className="flex min-w-0 items-center gap-2">
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => toggleOption(option.value)}
                        className="h-3.5 w-3.5 shrink-0 rounded border-[var(--border)] accent-[var(--accent)]"
                      />
                      <span className="truncate font-medium">{option.label}</span>
                    </span>
                    {option.badgeText ? (
                      <Badge variant={option.badgeVariant ?? 'neutral'} className="shrink-0">
                        {option.badgeText}
                      </Badge>
                    ) : null}
                  </label>
                );
              })
            )}
          </div>
        </div>
      ) : null}
    </div>
  );
}
