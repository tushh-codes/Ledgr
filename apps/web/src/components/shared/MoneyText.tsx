import type { TxnDirection } from '@ledgr/shared';
import { ArrowDownLeft, ArrowUpRight } from 'lucide-react';
import { formatPaise } from '@/lib/money';
import { cn } from '@/lib/utils';

export interface MoneyTextProps {
  paise: number;
  direction?: TxnDirection;
  showSign?: boolean;
  hideDecimalsIfWhole?: boolean;
  className?: string;
}

/**
 * Displays formatted INR currency in tabular numerals.
 * Pairs color with directional arrow icons so meaning is never color-only.
 */
export function MoneyText({
  paise,
  direction,
  showSign = false,
  hideDecimalsIfWhole = false,
  className,
}: MoneyTextProps) {
  const formatted = formatPaise(paise, { showSign, hideDecimalsIfWhole });

  if (!direction) {
    return (
      <span
        className={cn(
          'tabular-nums font-semibold',
          paise < 0 ? 'text-[var(--out)]' : 'text-[var(--text)]',
          className,
        )}
      >
        {formatted}
      </span>
    );
  }

  const isMoneyIn = direction === 'in';
  const Icon = isMoneyIn ? ArrowUpRight : ArrowDownLeft;

  return (
    <span
      className={cn(
        'inline-flex items-center gap-1 tabular-nums font-semibold',
        isMoneyIn ? 'text-[var(--in)]' : 'text-[var(--out)]',
        className,
      )}
    >
      <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
      <span>{formatted}</span>
    </span>
  );
}
