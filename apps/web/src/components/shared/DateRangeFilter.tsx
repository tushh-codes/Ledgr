import { DATE_RANGE_PRESETS, type DateRangePreset } from '@ledgr/shared';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { formatDisplayDate, resolveDateRangePreset, shiftIsoDate } from '@/lib/date';
import { cn } from '@/lib/utils';

export interface DateRangeFilterProps {
  preset: DateRangePreset;
  from: string;
  to: string;
  fyStartMonth: number;
  presets?: readonly DateRangePreset[];
  allowClear?: boolean;
  onChange: (next: { preset: DateRangePreset; from: string; to: string }) => void;
  onClear?: () => void;
  variant?: 'muted' | 'bordered';
}

export function DateRangeFilter({
  preset,
  from,
  to,
  fyStartMonth,
  presets = DATE_RANGE_PRESETS,
  allowClear = false,
  onChange,
  onClear,
  variant = 'muted',
}: DateRangeFilterProps) {
  const { t } = useTranslation();

  function selectPreset(nextPreset: DateRangePreset) {
    if (nextPreset === 'custom') {
      onChange({ preset: 'custom', from, to });
      return;
    }
    if (nextPreset === 'single_day') {
      const targetDate =
        from && from === to ? from : resolveDateRangePreset('today', fyStartMonth).from;
      onChange({ preset: 'single_day', from: targetDate, to: targetDate });
      return;
    }
    const resolved = resolveDateRangePreset(nextPreset, fyStartMonth);
    onChange({ preset: nextPreset, from: resolved.from, to: resolved.to });
  }

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-1.5">
        {allowClear && onClear ? (
          <button
            type="button"
            onClick={onClear}
            className={cn(
              'rounded-lg px-2.5 py-1.5 text-xs font-medium transition-colors',
              !from && !to
                ? 'bg-[var(--accent)] text-[var(--accent-foreground)]'
                : variant === 'bordered'
                  ? 'border border-[var(--border)] bg-[var(--surface)] text-[var(--text-muted)] hover:text-[var(--text)]'
                  : 'bg-[var(--surface-muted)] text-[var(--text-muted)] hover:text-[var(--text)]',
            )}
          >
            {t('audit.dateFilterAll')}
          </button>
        ) : null}

        {presets.map((item) => {
          const isActive = (!allowClear || Boolean(from || to)) && preset === item;
          return (
            <button
              key={item}
              type="button"
              onClick={() => selectPreset(item)}
              className={cn(
                'rounded-lg px-2.5 py-1.5 text-xs font-medium transition-colors',
                isActive
                  ? 'bg-[var(--accent)] text-[var(--accent-foreground)]'
                  : variant === 'bordered'
                    ? 'border border-[var(--border)] bg-[var(--surface)] text-[var(--text-muted)] hover:text-[var(--text)]'
                    : 'bg-[var(--surface-muted)] text-[var(--text-muted)] hover:text-[var(--text)]',
              )}
            >
              {t(`datePresets.${item}`)}
            </button>
          );
        })}
      </div>

      {preset === 'single_day' && (!allowClear || Boolean(from)) ? (
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1 rounded-xl border border-[var(--border)] bg-[var(--surface)] p-1">
            <Button
              type="button"
              variant="ghost"
              size="icon"
              onClick={() => {
                const next = shiftIsoDate(from, -1);
                onChange({ preset: 'single_day', from: next, to: next });
              }}
              aria-label={t('datePresets.prevDay')}
            >
              <ChevronLeft className="h-4 w-4" aria-hidden="true" />
            </Button>
            <Input
              type="date"
              aria-label={t('datePresets.singleDateLabel')}
              containerClassName="w-40"
              value={from}
              onChange={(e) => {
                if (!e.target.value) return;
                onChange({ preset: 'single_day', from: e.target.value, to: e.target.value });
              }}
              className="h-8 border-0 bg-transparent px-2 text-xs font-medium"
            />
            <Button
              type="button"
              variant="ghost"
              size="icon"
              onClick={() => {
                const next = shiftIsoDate(from, 1);
                onChange({ preset: 'single_day', from: next, to: next });
              }}
              aria-label={t('datePresets.nextDay')}
            >
              <ChevronRight className="h-4 w-4" aria-hidden="true" />
            </Button>
          </div>
          {from ? (
            <span className="text-xs font-medium text-[var(--text-muted)]">
              {formatDisplayDate(from, 'EEE, dd MMM yyyy')}
            </span>
          ) : null}
        </div>
      ) : null}

      {preset === 'custom' && (!allowClear || Boolean(from || to)) ? (
        <div className="grid gap-3 sm:grid-cols-2">
          <div className="space-y-1">
            <label className="block text-xs font-medium text-[var(--text-muted)]">
              {t('datePresets.fromDateLabel')}
            </label>
            <Input
              type="date"
              aria-label={t('datePresets.fromDateLabel')}
              value={from}
              onChange={(e) => {
                const nextFrom = e.target.value;
                if (!nextFrom) return;
                onChange({
                  preset: 'custom',
                  from: nextFrom,
                  to: to && nextFrom > to ? nextFrom : to,
                });
              }}
            />
          </div>
          <div className="space-y-1">
            <label className="block text-xs font-medium text-[var(--text-muted)]">
              {t('datePresets.toDateLabel')}
            </label>
            <Input
              type="date"
              aria-label={t('datePresets.toDateLabel')}
              value={to}
              onChange={(e) => {
                const nextTo = e.target.value;
                if (!nextTo) return;
                onChange({
                  preset: 'custom',
                  from: from && nextTo < from ? nextTo : from,
                  to: nextTo,
                });
              }}
            />
          </div>
        </div>
      ) : null}
    </div>
  );
}
