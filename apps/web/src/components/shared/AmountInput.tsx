import { useId, useState, type ChangeEvent } from 'react';
import { CURRENCY_SYMBOL } from '@/config/constants';
import {
  evaluateRupeeExpression,
  formatPaise,
  formatTypingRupees,
  paiseToRupeeInputString,
  parseRupeesToPaise,
} from '@/lib/money';
import { cn } from '@/lib/utils';

export interface AmountInputProps {
  label: string;
  valuePaise: number | null;
  onPaiseChange: (paise: number | null) => void;
  placeholder?: string;
  hint?: string;
  error?: string;
  autoFocus?: boolean;
  disabled?: boolean;
  className?: string;
}

/**
 * Large, mobile-friendly INR currency input that converts formatted rupee strings
 * and quick + / - arithmetic expressions into exact integer paise without floats.
 */
export function AmountInput({
  label,
  valuePaise,
  onPaiseChange,
  placeholder = '0.00',
  hint,
  error,
  autoFocus = false,
  disabled = false,
  className,
}: AmountInputProps) {
  const inputId = useId();
  const errorId = useId();
  const [displayValue, setDisplayValue] = useState<string>(() =>
    valuePaise !== null ? paiseToRupeeInputString(valuePaise) : '',
  );

  const isExpression = /[+-]/.test(displayValue);

  function handleChange(event: ChangeEvent<HTMLInputElement>) {
    const raw = event.target.value;
    if (raw.trim() === '') {
      setDisplayValue('');
      onPaiseChange(null);
      return;
    }

    if (/[+-]/.test(raw)) {
      const sanitizedExpr = raw.replace(/[^\d.,+\-\s]/g, '');
      setDisplayValue(sanitizedExpr);
      onPaiseChange(evaluateRupeeExpression(sanitizedExpr));
      return;
    }

    const formatted = formatTypingRupees(raw);
    setDisplayValue(formatted);
    onPaiseChange(parseRupeesToPaise(formatted));
  }

  function handleBlur() {
    if (isExpression) {
      const resolved = evaluateRupeeExpression(displayValue);
      if (resolved !== null) {
        setDisplayValue(paiseToRupeeInputString(resolved));
        onPaiseChange(resolved);
      }
    }
  }

  return (
    <div className={cn('space-y-1.5', className)}>
      <div className="flex items-center justify-between gap-2">
        <label htmlFor={inputId} className="block text-sm font-medium text-[var(--text)]">
          {label}
        </label>
        {isExpression && valuePaise !== null ? (
          <span className="rounded-md bg-[var(--accent)]/12 px-2 py-0.5 text-xs font-semibold tabular-nums text-[var(--accent)]">
            {`= ${formatPaise(valuePaise)}`}
          </span>
        ) : hint ? (
          <span className="text-[11px] text-[var(--text-muted)]">{hint}</span>
        ) : null}
      </div>
      <div
        className={cn(
          'flex items-center rounded-xl border bg-[var(--surface)] px-3.5 transition-colors focus-within:ring-2 focus-within:ring-[var(--ring)]',
          error ? 'border-[var(--out)]' : 'border-[var(--border)]',
        )}
      >
        <span aria-hidden="true" className="mr-2 text-xl font-semibold text-[var(--text-muted)]">
          {CURRENCY_SYMBOL}
        </span>
        <input
          id={inputId}
          type="text"
          inputMode="text"
          autoFocus={autoFocus}
          disabled={disabled}
          value={displayValue}
          onChange={handleChange}
          onBlur={handleBlur}
          placeholder={placeholder}
          aria-invalid={Boolean(error)}
          aria-describedby={error ? errorId : undefined}
          className="h-14 w-full bg-transparent text-2xl font-bold tracking-tight tabular-nums text-[var(--text)] placeholder:text-[var(--text-muted)]/60 focus:outline-none"
        />
      </div>
      {error ? (
        <p id={errorId} className="text-xs font-medium text-[var(--out)]">
          {error}
        </p>
      ) : null}
    </div>
  );
}
